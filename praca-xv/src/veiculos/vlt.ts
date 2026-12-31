// Bonde elétrico (VLT): dois carros que andam no trilho do mapa, da borda até o ponto final
// da Praça XV, param, abrem as portas e voltam. Quem manda sair é a agenda da praça.
//
// O bonde é cinemático: a física não empurra o bonde, o bonde segue o trilho. Por isso ele
// mesmo olha à frente e para (tocando o sino) quando tem gente ou o jogador no caminho.
// Visual próprio do jogo (creme com faixa verde-água), sem marca de nenhuma operadora.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { RigidBody, World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import type { Ponto } from '../mundo/tipos.ts';
import { comprimento, pontoNaLinha } from '../mundo/geo.ts';

export const VLT = {
  /** meio comprimento de cada carro (m) */
  meioCarro: 7.4,
  largura: 2.65,
  altura: 3.4,
  /** velocidade de cruzeiro (m/s, ~22 km/h, como bonde no centro da cidade) */
  velocidade: 6,
  /** segundos parado no ponto final */
  parado: 25,
};

export type EstadoVlt = 'fora' | 'chegando' | 'parado' | 'saindo';

/** onde fica a frente do bonde (s) e para que lado anda (+1 chegando, -1 saindo) */
export class Vlt {
  readonly raiz = new Group();
  estado: EstadoVlt = 'fora';
  /** posição da frente no trilho (m a partir da borda) */
  s = 0;
  vel = 0;
  /** tocou o sino agora (para som e para as pessoas saírem do trilho) */
  sino = false;
  /** quanto tempo falta parado no ponto */
  private espera = 0;
  private corpos: RigidBody[] = [];
  /** colisores dos carros do bonde (para saber quando bateram nele) */
  readonly colisores: number[] = [];
  private carros: Group[] = [];
  readonly trilho: Ponto[];
  readonly total: number;
  /** nomes para onde ele vai (para o letreiro e o cartão do ponto) */
  readonly destinos: string[];

  constructor(R: Rapier, mundo: World, trilho: Ponto[], destinos: string[]) {
    this.trilho = trilho;
    this.total = comprimento(trilho);
    this.destinos = destinos;
    const creme = new MeshStandardMaterial({ color: '#efe7d2', roughness: 0.5 });
    const faixa = new MeshStandardMaterial({ color: '#178f8a', roughness: 0.4 });
    const vidro = new MeshStandardMaterial({ color: '#1d2a33', roughness: 0.1, metalness: 0.4 });
    const preto = new MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.8 });
    const { meioCarro: m, largura: L, altura: A } = VLT;
    for (let i = 0; i < 2; i++) {
      const g = new Group();
      const caixa = (sx: number, sy: number, sz: number, x: number, y: number, z: number, mat: MeshStandardMaterial) => {
        const malha = new Mesh(new BoxGeometry(sx, sy, sz), mat);
        malha.position.set(x, y, z); malha.castShadow = true; g.add(malha);
      };
      caixa(L, A - 0.5, m * 2, 0, 0.35 + (A - 0.5) / 2, 0, creme);
      caixa(L + 0.02, 0.9, m * 2 - 0.6, 0, 2.05, 0, vidro);
      caixa(L + 0.03, 0.22, m * 2, 0, 1.35, 0, faixa);
      caixa(L * 0.9, 0.35, m * 2 - 1, 0, 0.18, 0, preto);
      // cabine na ponta de fora de cada carro: para-brisa e letreiro
      const ponta = i === 0 ? m : -m;
      caixa(L * 0.86, 1.2, 0.05, 0, 2.1, ponta + Math.sign(ponta) * 0.02, vidro);
      this.carros.push(g);
      this.raiz.add(g);
      const corpo = mundo.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
      this.colisores.push(mundo.createCollider(R.ColliderDesc.cuboid(L / 2, A / 2, m).setTranslation(0, A / 2 + 0.1, 0)
        .setCollisionGroups(grupos(GRUPO.CARRO, GRUPO.PESSOA | GRUPO.CARRO | GRUPO.BONECO)), corpo).handle);
      this.corpos.push(corpo);
    }
    this.raiz.visible = false;
  }

  /** a agenda chama: o bonde entra pela borda */
  partir() {
    if (this.estado !== 'fora') return false;
    this.estado = 'chegando'; this.s = 0; this.vel = VLT.velocidade;
    this.raiz.visible = true;
    return true;
  }

  /**
   * Um passo. `bloqueado(x, z, raio)` diz se tem alguém no trilho nesse ponto.
   * Devolve 'chegou' no quadro em que para no ponto e 'partiu' quando sai dele.
   */
  passo(dt: number, bloqueado: (x: number, z: number, raio: number) => boolean): 'chegou' | 'partiu' | null {
    this.sino = false;
    if (this.estado === 'fora') return null;
    let evento: 'chegou' | 'partiu' | null = null;
    const comp = VLT.meioCarro * 4 + 0.6;
    if (this.estado === 'parado') {
      this.espera -= dt;
      if (this.espera <= 0) { this.estado = 'saindo'; evento = 'partiu'; }
    } else {
      const sentido = this.estado === 'chegando' ? 1 : -1;
      // a frente de quem anda: chegando é a ponta s; saindo é a traseira (s - comp)
      const frente = this.estado === 'chegando' ? this.s : this.s - comp;
      let livre = true;
      for (const olhar of [3, 7, 11]) {
        const p = pontoNaLinha(this.trilho, Math.max(0, Math.min(this.total, frente + sentido * olhar)));
        if (bloqueado(p.x, p.z, VLT.largura * 0.7)) { livre = false; break; }
      }
      // desacelera chegando ao ponto final
      const falta = this.estado === 'chegando' ? this.total - 2 - this.s : this.s - comp;
      const alvo = !livre ? 0 : Math.min(VLT.velocidade, Math.max(1.2, Math.sqrt(2 * 0.9 * Math.max(0, falta))));
      if (!livre && this.vel > 0.5) this.sino = true;
      this.vel += Math.max(-2.5 * dt, Math.min(1.1 * dt, alvo - this.vel));
      this.s += sentido * this.vel * dt;
      if (this.estado === 'chegando' && this.s >= this.total - 2) { this.s = this.total - 2; this.vel = 0; this.estado = 'parado'; this.espera = VLT.parado; evento = 'chegou'; }
      if (this.estado === 'saindo' && this.s - comp <= 0) { this.estado = 'fora'; this.raiz.visible = false; for (const c of this.corpos) c.setNextKinematicTranslation({ x: 0, y: -50, z: 0 }); return null; }
    }
    // cada carro no seu pedaço do trilho, virado pela tangente
    for (let i = 0; i < 2; i++) {
      const centro = this.s - VLT.meioCarro - i * (VLT.meioCarro * 2 + 0.6);
      const p = pontoNaLinha(this.trilho, Math.max(0, Math.min(this.total, centro)));
      const rumo = Math.atan2(p.dx, p.dz);
      this.carros[i].position.set(p.x, 0, p.z);
      this.carros[i].rotation.y = rumo;
      this.corpos[i].setNextKinematicTranslation({ x: p.x, y: 0, z: p.z });
      this.corpos[i].setNextKinematicRotation({ x: 0, y: Math.sin(rumo / 2), z: 0, w: Math.cos(rumo / 2) });
    }
    return evento;
  }

  /** onde o bonde está (para câmera, som e quem está perto) */
  posicao() { return pontoNaLinha(this.trilho, Math.max(0, Math.min(this.total, this.s - VLT.meioCarro))); }
}

/** a linha que termina num ponto final dentro da área (onde o bonde para e volta) */
export function linhaComPontoFinal(vlt: { linhas: { destinos: string[]; pts: Ponto[] }[]; paradas: { nome: string; x: number; z: number }[] } | undefined) {
  if (!vlt) return null;
  for (const l of vlt.linhas) {
    const fim = l.pts[l.pts.length - 1];
    const ponto = vlt.paradas.find((p) => Math.hypot(p.x - fim[0], p.z - fim[1]) < 25);
    if (ponto) return { ...l, ponto };
  }
  return null;
}
