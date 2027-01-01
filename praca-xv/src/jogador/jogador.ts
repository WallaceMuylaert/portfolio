// O jogador: anda com um controlador de personagem cinemático do Rapier (desliza nas paredes,
// sobe degraus, gruda no chão) e usa o mesmo corpo humano e as mesmas animações dos NPCs.
// Perto de um carro livre, pode entrar e dirigir; ao sair, desce pela porta do motorista.
import { soltarPiloto } from '../humanos/piloto.ts';
import type { World, KinematicCharacterController, Collider, RigidBody } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
/** QueryFilterFlags.EXCLUDE_SENSORS do Rapier (número fixo, para não depender do módulo carregado) */
const QUERY_SEM_SENSORES = 8;
import type { Corpo, FabricaCorpos } from '../humanos/corpos.ts';
import type { Aparencia } from '../humanos/aparencia.ts';
import type { Carro } from '../veiculos/trafego.ts';
import type { EstadoEntrada } from '../motor/entrada.ts';
import { suavizarAngulo } from '../npc/populacao.ts';
import { difAngulo } from '../veiculos/trafego.ts';
import type { TipoInteracao, Vaga } from '../motor/interacoes.ts';

const RAIO = 0.3, MEIA = 0.6, FOLGA = 0.04, DEGRAU = 0.36;
/** o jogador bate em chão, prédios e objetos, carros e nas outras pessoas */
const BATE = grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO | GRUPO.NPC);
/**
 * O corpo do jogador (a cápsula) não tem contato físico com carro: quem bloqueia é o controle
 * de personagem, que enxerga os carros pela consulta BATE. Assim o carro não bate num "muro"
 * invisível quando passa por cima do jogador, e o jogador não atravessa carro nenhum.
 */
const CORPO = grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.NPC);

export const APARENCIA_JOGADOR: Aparencia = { forma: 3, escala: 1, pele: 4, cabelo: 0, topo: 2, baixo: 1, sapato: 1, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 };

export class Jogador {
  readonly humano: Corpo;
  readonly corpo: RigidBody;
  readonly colisor: Collider;
  private kcc: KinematicCharacterController;
  x = 0; z = 0; y = 0;
  vx = 0; vz = 0; vy = 0;
  rumo = 0;
  carro: Carro | null = null;
  noChao = true;

  /** velocidade no chão, na direção para onde o corpo aponta */
  private velChao = 0;
  /** pessoas em que o jogador esbarrou no último passo, com a velocidade e a direção dele */
  readonly esbarroes: { colisor: number; vel: number; dx: number; dz: number }[] = [];
  private noAr = 0;
  private mundo: World;
  private raio: InstanceType<Rapier['Ray']>;

  constructor(R: Rapier, fisica: World, fabrica: FabricaCorpos, x: number, z: number) {
    this.mundo = fisica;
    this.raio = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.humano = fabrica.criar();
    this.humano.vestir(APARENCIA_JOGADOR);
    this.humano.tocar('parado', 0);
    this.x = x; this.z = z;
    this.corpo = fisica.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, MEIA + RAIO, z));
    this.colisor = fisica.createCollider(R.ColliderDesc.capsule(MEIA, RAIO).setCollisionGroups(CORPO), this.corpo);
    this.kcc = fisica.createCharacterController(0.02);
    this.kcc.enableSnapToGround(0.4);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.kcc.setCharacterMass(80);
  }

  /**
   * Movimento a pé, relativo à câmera, no estilo dos jogos de mundo aberto:
   * - o joystick inclinado de leve anda, inclinado todo corre; o botão Correr dispara;
   * - o corpo gira até a direção pedida e anda para onde está virado (faz curva, não "desliza");
   * - acelera e freia com valores fixos (m/s²), o que dá peso sem atrasar o controle;
   * - no ar, controle reduzido; pulo com gravidade mais forte que a real, para não flutuar.
   */
  /** segundos que ainda falta para levantar depois de derrubado por um carro (0 = de pé) */
  caido = 0;
  private quedaVx = 0;
  private quedaVz = 0;
  private empX = 0;
  private empZ = 0;

  /** um carro acertou o jogador: voa um pouco na direção do carro, cai e levanta */
  derrubar(vx: number, vz: number) {
    if (this.caido > 0 || this.carro) return false;
    this.caido = 2.8;
    this.quedaVx = vx; this.quedaVz = vz;
    this.vy = 2.6 + Math.min(3, Math.hypot(vx, vz) * 0.25); this.noChao = false;
    this.rumo = Math.atan2(-vx, -vz); // de frente para o carro, cai de costas
    this.velChao = 0;
    return true;
  }

  /** animação imposta por uma cena (abrir porta, puxar o motorista); null = a do movimento */
  animForcada: string | null = null;

  /** um carro devagar encostou: o jogador é empurrado para fora (pelo controle, sem atravessar parede) */
  empurrar(dx: number, dz: number) { this.empX += dx; this.empZ += dz; }

  andar(dt: number, e: EstadoEntrada, frente: [number, number]) {
    if (this.caido > 0) { this.caido -= dt; e = { ...e, mx: 0, my: 0, pular: false, correr: false }; }
    const [fx, fz] = frente;
    const rx = -fz, rz = fx; // direita da câmera
    let dx = fx * e.my + rx * e.mx, dz = fz * e.my + rz * e.mx;
    const forca = Math.min(1, Math.hypot(dx, dz));
    const comp = Math.hypot(dx, dz);
    if (comp > 0.01) { dx /= comp; dz /= comp; }
    const alvo = forca < 0.05 ? 0 : e.correr ? 6.2 : forca < 0.65 ? 0.9 + forca * 1.4 : 3.3;
    // gira para a direção pedida; parado ou devagar gira mais rápido (dá meia-volta no lugar)
    if (forca > 0.05) {
      const quer = Math.atan2(dx, dz);
      const giro = this.velChao < 2 ? 14 : this.velChao < 4 ? 9 : 6;
      this.rumo = suavizarAngulo(this.rumo, quer, dt * giro);
    }
    const controle = this.noChao ? 1 : 0.3;
    const acel = alvo > this.velChao ? 12 : 18;
    this.velChao += Math.sign(alvo - this.velChao) * Math.min(Math.abs(alvo - this.velChao), acel * dt * controle);
    // só anda para a frente do corpo; numa virada brusca reduz antes de girar
    const alinhado = forca > 0.05 ? Math.max(0, Math.cos(difAngulo(Math.atan2(dx, dz), this.rumo))) : 1;
    const vel = this.velChao * (0.35 + 0.65 * alinhado);
    this.vx = Math.sin(this.rumo) * vel;
    this.vz = Math.cos(this.rumo) * vel;
    if (this.caido > 0) {
      // derrubado: desliza com o empurrão do carro, freando no chão
      const atrito = this.noChao ? Math.exp(-dt * 4) : 1;
      this.quedaVx *= atrito; this.quedaVz *= atrito;
      this.vx = this.quedaVx; this.vz = this.quedaVz; this.velChao = 0;
    }
    if (this.noChao && e.pular) { this.vy = 4.9; this.noChao = false; }
    // O controlador do Rapier cuida das paredes e degraus. A altura do pé vem de um raio
    // para baixo: parado no chão, o controlador sozinho deixava a cápsula afundar devagar.
    const t = this.corpo.translation();
    // no chão, um empurrão mínimo para baixo: o controlador precisa dele para subir degraus
    let dy = -0.02;
    if (!this.noChao) { this.vy -= 18 * dt; dy = this.vy * dt; }
    this.kcc.computeColliderMovement(this.colisor, { x: this.vx * dt + this.empX, y: dy, z: this.vz * dt + this.empZ }, QUERY_SEM_SENSORES, BATE);
    this.empX = this.empZ = 0;
    const mv = this.kcc.computedMovement();
    // em quem esbarrou neste passo (o jogo decide a reação: desviar, tropeçar ou cair)
    this.esbarroes.length = 0;
    for (let i = 0; i < this.kcc.numComputedCollisions(); i++) {
      const c = this.kcc.computedCollision(i);
      if (c?.collider && c.collider.collisionGroups() >>> 16 === GRUPO.NPC) this.esbarroes.push({ colisor: c.collider.handle, vel: this.velChao, dx: Math.sin(this.rumo), dz: Math.cos(this.rumo) });
    }
    let nx = t.x + mv.x, ny = t.y + mv.y, nz = t.z + mv.z;
    const pe = ny - MEIA - RAIO - FOLGA;
    const chao = this.chaoEm(nx, pe + 0.45, nz);
    // só pisa no que está até um degrau acima (36 cm); mais alto que isso é obstáculo, não chão
    if (chao !== null && this.vy <= 0 && chao - pe <= DEGRAU && pe - chao < (this.noChao ? 0.45 : 0.05)) {
      // no chão: a cápsula flutua uma folga acima do chão (o controlador precisa disso para
      // deslizar sem travar) e o corpo desenhado pisa exatamente no chão
      ny = chao + MEIA + RAIO + FOLGA;
      this.noChao = true; this.vy = 0;
    } else {
      this.noChao = false;
      if (this.kcc.computedGrounded() && this.vy < 0) this.vy = 0;
    }
    this.noAr = this.noChao ? 0 : this.noAr + dt;
    let real = Math.hypot(mv.x, mv.z) / dt;
    // travou na frente: se for um degrau ou meio-fio baixo, sobe nele (até 36 cm)
    if (this.noChao && vel > 0.3 && real < vel * 0.5) {
      const ax = nx + Math.sin(this.rumo) * (RAIO + 0.12), az = nz + Math.cos(this.rumo) * (RAIO + 0.12);
      const degrau = this.chaoEm(ax, pe + 0.5, az);
      if (degrau !== null && degrau - pe > 0.03 && degrau - pe <= DEGRAU) { ny = degrau + MEIA + RAIO + FOLGA; real = vel; }
    }
    this.corpo.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    // bateu de frente na parede: perde a velocidade
    if (real < vel * 0.5) this.velChao = Math.max(real, this.velChao * 0.5);
    this.x = nx; this.y = ny - MEIA - RAIO - FOLGA; this.z = nz;
    const h = this.humano;
    const anim = this.animForcada ?? (this.caido > 1.3 ? 'caido' : this.caido > 0 ? 'levantar' : this.noAr > 0.15 ? 'pular' : real > 2.6 ? 'correr' : real > 0.2 ? 'andar' : 'parado');
    h.andarA(real);
    h.tocar(anim, anim === 'pular' ? 0.15 : 0.22);
    h.andarA(real);
    h.raiz.position.set(this.x, this.y, this.z);
    h.raiz.rotation.y = this.rumo;
    if (this.animarNoPasso) h.atualizar(dt);
  }

  /** o jogo desliga para animar no ritmo da tela (com a posição interpolada); os testes deixam ligado */
  animarNoPasso = true;

  /** altura do chão sob (x, z), olhando de `de` para baixo até 1,1 m; null se não houver */
  private chaoEm(x: number, de: number, z: number): number | null {
    this.raio.origin = { x, y: de, z };
    const hit = this.mundo.castRay(this.raio, 1.1, true, QUERY_SEM_SENSORES, grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO), this.colisor, this.corpo);
    return hit ? de - hit.timeOfImpact : null;
  }

  /** interagindo com algo do mundo (sentado no banco, comendo no quiosque) */
  interacao: { id: string; tipo: TipoInteracao; vaga: Vaga; fase: 'entrando' | 'dentro' | 'saindo'; t: number } | null = null;

  /** começa a interagir: vai para a vaga e toca a animação de entrar (o corpo físico sai do caminho) */
  interagir(id: string, tipo: TipoInteracao, vaga: Vaga) {
    this.interacao = { id, tipo, vaga, fase: tipo.entrar ? 'entrando' : 'dentro', t: 0 };
    this.colisor.setEnabled(false);
    this.velChao = 0; this.vx = this.vz = this.vy = 0;
    this.x = vaga.x; this.z = vaga.z; this.rumo = vaga.rumo;
    this.humano.tocar(tipo.entrar ?? tipo.anim, 0.25);
  }

  /**
   * Um passo enquanto interage. Mexer o joystick ou apertar o botão de novo termina;
   * com duração, termina sozinho. Devolve o id do que terminou, ou null.
   */
  passoInteracao(dt: number, e: EstadoEntrada, querSair: boolean): string | null {
    const it = this.interacao!;
    it.t += dt;
    const h = this.humano;
    const mexeu = Math.hypot(e.mx, e.my) > 0.35;
    if (it.fase === 'entrando' && it.t > 1.2) { it.fase = 'dentro'; it.t = 0; h.tocar(it.tipo.anim, 0.3); }
    else if (it.fase === 'dentro' && (mexeu || querSair || (it.tipo.duracao !== undefined && it.t > it.tipo.duracao))) {
      it.fase = 'saindo'; it.t = 0;
      h.tocar(it.tipo.sair ?? 'parado', 0.25);
    } else if (it.fase === 'saindo' && it.t > (it.tipo.sair ? 0.9 : 0.1)) {
      // de pé na frente da vaga, de volta ao corpo físico
      const fx = Math.sin(it.vaga.rumo), fz = Math.cos(it.vaga.rumo);
      this.x = it.vaga.x + fx * 0.45; this.z = it.vaga.z + fz * 0.45;
      const t = this.corpo.translation();
      this.corpo.setTranslation({ x: this.x, y: t.y, z: this.z }, true);
      this.corpo.setNextKinematicTranslation({ x: this.x, y: t.y, z: this.z });
      this.colisor.setEnabled(true);
      const id = it.id;
      this.interacao = null;
      h.tocar('parado', 0.3);
      return id;
    }
    h.raiz.position.set(it.vaga.x, this.y + (it.tipo.anim === 'sentado' ? 0.05 : 0), it.vaga.z);
    h.raiz.rotation.y = it.vaga.rumo;
    h.atualizar(dt);
    return null;
  }

  /** põe o jogador em pé num lugar (depois da prisão, por exemplo) */
  teleportar(x: number, z: number) {
    this.interacao = null;
    this.colisor.setEnabled(true);
    const t = this.corpo.translation();
    this.corpo.setTranslation({ x, y: t.y + 0.5, z }, true);
    this.corpo.setNextKinematicTranslation({ x, y: t.y + 0.5, z });
    this.x = x; this.z = z; this.vx = this.vz = this.vy = 0; this.velChao = 0; this.noChao = false;
  }

  /** velocidade a pé (m/s), para a câmera e o som */
  get velocidadeAPe() { return this.velChao; }

  entrar(c: Carro) {
    this.carro = c;
    // quem estava caído levanta ao entrar: nada da queda (nem o empurrão) fica para quando sair
    this.caido = 0; this.quedaVx = this.quedaVz = 0; this.empX = this.empZ = 0;
    c.ia = null;
    c.estacionado = false;
    // aparece pilotando: no selim/banco da moto e da bicicleta, ao volante (vidro claro) no carro
    this.humano.raiz.visible = true;
    if (!c.fisica.modelo.duasRodas) c.visual.mostrarMotorista(true);
    this.colisor.setEnabled(false);
  }

  sair(): boolean {
    const c = this.carro;
    if (!c) return false;
    const p = c.fisica.corpo.translation();
    const rumo = c.fisica.rumo();
    // desce pela esquerda (porta do motorista), um pouco à frente do meio
    const lx = Math.cos(rumo), lz = -Math.sin(rumo);
    const lado = c.fisica.modelo.meio[0] + 0.7;
    this.x = p.x + lx * lado; this.z = p.z + lz * lado;
    this.corpo.setTranslation({ x: this.x, y: MEIA + RAIO + 0.1, z: this.z }, true);
    this.corpo.setNextKinematicTranslation({ x: this.x, y: MEIA + RAIO + 0.1, z: this.z });
    this.colisor.setEnabled(true);
    c.visual.mostrarMotorista(false);
    const ossos = this.humano.partesVivas?.().ossos;
    if (ossos) soltarPiloto(ossos);
    this.humano.raiz.visible = true;
    this.humano.raiz.quaternion.identity();
    this.rumo = rumo;
    this.vx = this.vz = this.vy = 0;
    this.velChao = 0;
    c.estacionado = true;
    this.carro = null;
    return true;
  }

  dirigir(dt: number, e: EstadoEntrada) {
    const c = this.carro!;
    const v = c.fisica.velocidade();
    // pra trás com o carro andando para frente = freio; parado = ré
    let acel = e.my, freio = 0;
    if (e.my < 0 && v > 1) { acel = 0; freio = -e.my; }
    if (e.my > 0 && v < -1) { acel = 0; freio = e.my; }
    c.fisica.controlar(acel, -e.mx, freio, e.freio, dt);
    c.freando = freio > 0.1 || e.freio;
    const p = c.fisica.corpo.translation();
    this.x = p.x; this.z = p.z; this.y = p.y;
    this.vx = c.fisica.corpo.linvel().x; this.vz = c.fisica.corpo.linvel().z;
    this.rumo = c.fisica.rumo();
    this.corpo.setNextKinematicTranslation({ x: p.x, y: -20, z: p.z });
  }
}
