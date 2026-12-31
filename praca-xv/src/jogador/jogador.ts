// O jogador: anda com um controlador de personagem cinemático do Rapier (desliza nas paredes,
// sobe degraus, gruda no chão) e usa o mesmo corpo humano e as mesmas animações dos NPCs.
// Perto de um carro livre, pode entrar e dirigir; ao sair, desce pela porta do motorista.
import type { World, KinematicCharacterController, Collider, RigidBody } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import { Humanoide, type BaseHumana } from '../humanos/humanoide.ts';
import type { Aparencia } from '../humanos/aparencia.ts';
import type { Carro } from '../veiculos/trafego.ts';
import type { EstadoEntrada } from '../motor/entrada.ts';
import { suavizarAngulo } from '../npc/populacao.ts';

const RAIO = 0.3, MEIA = 0.6;

export const APARENCIA_JOGADOR: Aparencia = { forma: 3, escala: 1, pele: 4, cabelo: 0, topo: 2, baixo: 1, sapato: 1, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 };

export class Jogador {
  readonly humano: Humanoide;
  readonly corpo: RigidBody;
  readonly colisor: Collider;
  private kcc: KinematicCharacterController;
  x = 0; z = 0; y = 0;
  vx = 0; vz = 0; vy = 0;
  rumo = 0;
  carro: Carro | null = null;
  noChao = true;

  constructor(R: Rapier, fisica: World, base: BaseHumana, x: number, z: number) {
    this.humano = new Humanoide(base);
    this.humano.vestir(APARENCIA_JOGADOR);
    this.humano.tocar('parado', 0);
    this.x = x; this.z = z;
    this.corpo = fisica.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, MEIA + RAIO, z));
    this.colisor = fisica.createCollider(R.ColliderDesc.capsule(MEIA, RAIO).setCollisionGroups(grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO)), this.corpo);
    this.kcc = fisica.createCharacterController(0.02);
    this.kcc.enableAutostep(0.45, 0.2, false);
    this.kcc.enableSnapToGround(0.4);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
  }

  /** movimento a pé, relativo à câmera (frente = para onde a câmera olha) */
  andar(dt: number, e: EstadoEntrada, frente: [number, number]) {
    const [fx, fz] = frente;
    const rx = -fz, rz = fx; // direita da câmera
    let dx = fx * e.my - rx * e.mx, dz = fz * e.my - rz * e.mx;
    const l = Math.hypot(dx, dz);
    if (l > 1) { dx /= l; dz /= l; }
    const vel = e.correr ? 5.2 : 1.75;
    const acel = Math.min(1, dt * 10);
    this.vx += (dx * vel - this.vx) * acel;
    this.vz += (dz * vel - this.vz) * acel;
    if (this.noChao && e.pular && this.vy <= 0) this.vy = 4.6;
    this.vy -= 9.81 * dt;
    this.kcc.computeColliderMovement(this.colisor, { x: this.vx * dt, y: this.vy * dt, z: this.vz * dt });
    const mv = this.kcc.computedMovement();
    this.noChao = this.kcc.computedGrounded();
    if (this.noChao && this.vy < 0) this.vy = 0;
    const t = this.corpo.translation();
    const nx = t.x + mv.x, ny = t.y + mv.y, nz = t.z + mv.z;
    this.corpo.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    // velocidade real (depois de bater em parede)
    this.vx = mv.x / dt; this.vz = mv.z / dt;
    this.x = nx; this.y = ny - MEIA - RAIO; this.z = nz;
    const v = Math.hypot(this.vx, this.vz);
    if (v > 0.2) this.rumo = suavizarAngulo(this.rumo, Math.atan2(this.vx, this.vz), dt * 10);
    const h = this.humano;
    const anim = !this.noChao && this.y > 0.3 ? 'correr' : v > 3 ? 'correr' : v > 0.25 ? 'andar' : 'parado';
    h.tocar(anim, 0.2);
    h.ritmo(anim === 'andar' ? v / 1.42 : anim === 'correr' ? Math.max(0.8, v / 4.1) : 1);
    h.raiz.position.set(this.x, Math.max(0, this.y), this.z);
    h.raiz.rotation.y = this.rumo;
    h.atualizar(dt);
  }

  entrar(c: Carro) {
    this.carro = c;
    c.ia = null;
    c.estacionado = false;
    this.humano.raiz.visible = false;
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
    this.humano.raiz.visible = true;
    this.rumo = rumo;
    this.vx = this.vz = this.vy = 0;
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
