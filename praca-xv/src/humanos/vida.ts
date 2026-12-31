// Vida: uma camada por cima da animação que deixa as pessoas (e o jogador) vivas de perto.
// Piscam, respiram (mais forte depois de correr), viram a cabeça e os olhos para quem está
// perto, para quem fala com elas ou para o que as assustou, dão olhadas em volta quando estão
// à toa, balançam a cabeça falando e mudam a postura e as sobrancelhas pelo humor.
// Roda depois do misturador de animação, só nos corpos de perto (o pool, umas dezenas).
import { Euler, Object3D, Quaternion, Vector3, type Bone } from 'three';

export type Humor = 'calmo' | 'medo' | 'irritado' | 'alegre';

export interface PartesVivas {
  ossos: Map<string, Bone>;
  /** malha dos olhos (some por um instante quando pisca) */
  olhos?: Object3D;
  /** malha das sobrancelhas (sobe no susto, desce na raiva) */
  sobrancelhas?: Object3D;
}

export interface EstadoVida {
  /** ponto do mundo para onde olhar (null: olha em volta sozinho) */
  olhar: Vector3 | null;
  humor: Humor;
  falando: boolean;
  /** 0 parado, 1 andando, 2 correndo */
  esforco: number;
}

const _q = new Quaternion(), _qPai = new Quaternion(), _qRaiz = new Quaternion(), _e = new Euler(0, 0, 0, 'YXZ');
const _v = new Vector3(), _cab = new Vector3();

/** gira o osso `b` por `delta` dado no espaço do mundo (mantendo a animação por baixo) */
function girarNoMundo(b: Bone, delta: Quaternion) {
  b.parent!.getWorldQuaternion(_qPai);
  // local' = pai⁻¹ · delta · pai · local
  _q.copy(_qPai).invert().multiply(delta).multiply(_qPai);
  b.quaternion.premultiply(_q);
}

export class VidaCorpo {
  private piscarEm: number;
  private piscando = 0;
  private yaw = 0;
  private pitch = 0;
  private olhadaAte = 0;
  private olhadaYaw = 0;
  private olhadaPitch = 0;
  private proximaOlhada: number;
  private respiracao: number;
  private cansaco = 0;
  private t = 0;
  private sobrancelhaY = 0;
  private sobrancelhaBase: number | null = null;
  private r: () => number;
  /** onde a cabeça aponta agora (para conferir nos testes) */
  readonly direcao = { yaw: 0, pitch: 0 };

  constructor(semente = 1) {
    let s = (semente * 9301 + 49297) % 233280 || 1;
    this.r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.piscarEm = 1 + this.r() * 4;
    this.proximaOlhada = 2 + this.r() * 5;
    this.respiracao = this.r() * Math.PI * 2;
  }

  aplicar(dt: number, raiz: Object3D, partes: PartesVivas, e: EstadoVida) {
    this.t += dt;
    const o = partes.ossos;
    const cabeca = o.get('Head'), pescoco = o.get('neck_01'), peito = o.get('spine_03'), meio = o.get('spine_02');
    if (!cabeca || !pescoco) return;
    raiz.updateMatrixWorld(true);
    raiz.getWorldQuaternion(_qRaiz);

    // ---------- piscar: a cada 2 a 6 s (mais rápido com medo), 0,12 s de olho fechado ----------
    this.piscarEm -= dt;
    if (this.piscarEm <= 0) { this.piscando = 0.12; this.piscarEm = (e.humor === 'medo' ? 0.8 : 2) + this.r() * 4; if (this.r() < 0.15) this.piscarEm = 0.25; }
    if (this.piscando > 0) this.piscando -= dt;
    if (partes.olhos) partes.olhos.visible = this.piscando <= 0;

    // ---------- para onde olhar ----------
    let yawAlvo = 0, pitchAlvo = 0;
    const frenteYaw = Math.atan2(Math.sin(raiz.rotation.y), Math.cos(raiz.rotation.y));
    if (e.olhar) {
      cabeca.getWorldPosition(_cab);
      _v.copy(e.olhar).sub(_cab);
      const h = Math.hypot(_v.x, _v.z);
      let d = Math.atan2(_v.x, _v.z) - frenteYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // atrás demais: não torce o pescoço (no máximo de lado)
      yawAlvo = Math.max(-1.2, Math.min(1.2, d));
      pitchAlvo = Math.max(-0.45, Math.min(0.45, -Math.atan2(_v.y, h)));
      if (Math.abs(d) > 2.4) { yawAlvo *= 0.3; pitchAlvo = 0; }
    } else {
      // à toa: de vez em quando olha para um lado, segura um pouco e volta
      this.proximaOlhada -= dt;
      if (this.proximaOlhada <= 0) {
        this.proximaOlhada = 3 + this.r() * 6;
        this.olhadaAte = this.t + 0.8 + this.r() * 1.6;
        this.olhadaYaw = (this.r() - 0.5) * 1.6; this.olhadaPitch = (this.r() - 0.6) * 0.3;
      }
      if (this.t < this.olhadaAte && e.esforco < 2) { yawAlvo = this.olhadaYaw * (e.esforco ? 0.5 : 1); pitchAlvo = this.olhadaPitch; }
    }
    // humor na postura: com medo a cabeça recua e sobe um pouco; irritado balança; falando acena
    if (e.humor === 'medo') pitchAlvo -= 0.12;
    if (e.humor === 'irritado') yawAlvo += Math.sin(this.t * 7) * 0.12;
    if (e.falando) pitchAlvo += Math.sin(this.t * 6.5) * 0.06;
    const k = 1 - Math.exp(-dt * (e.olhar ? 7 : 4));
    this.yaw += (yawAlvo - this.yaw) * k;
    this.pitch += (pitchAlvo - this.pitch) * k;
    this.direcao.yaw = this.yaw; this.direcao.pitch = this.pitch;

    // pescoço leva 35% do giro e a cabeça o resto; o giro é no espaço do corpo (raiz)
    for (const [osso, parte] of [[pescoco, 0.35], [cabeca, 0.65]] as const) {
      _e.set(this.pitch * parte, this.yaw * parte, e.humor === 'alegre' ? 0.06 * parte : 0, 'YXZ');
      _q.setFromEuler(_e);
      const delta = new Quaternion().copy(_qRaiz).multiply(_q).multiply(_qRaiz.clone().invert());
      girarNoMundo(osso, delta);
      osso.updateMatrixWorld(true);
    }

    // ---------- respirar: devagar parado, forte e rápido depois de correr ----------
    this.cansaco = Math.max(0, Math.min(1, this.cansaco + (e.esforco >= 2 ? dt * 0.25 : -dt * 0.06)));
    const freq = 0.25 + this.cansaco * 0.55 + (e.humor === 'medo' ? 0.2 : 0);
    this.respiracao += dt * freq * Math.PI * 2;
    const amp = 0.012 + this.cansaco * 0.03;
    const inspira = Math.sin(this.respiracao) * amp;
    for (const [osso, parte] of [[meio, 0.4], [peito, 0.6]] as const) {
      if (!osso) continue;
      _e.set(-inspira * parte, 0, 0, 'YXZ');
      _q.setFromEuler(_e);
      girarNoMundo(osso, new Quaternion().copy(_qRaiz).multiply(_q).multiply(_qRaiz.clone().invert()));
    }
    // ombros: sobem com a respiração e com o medo
    const ombro = inspira * 0.6 + (e.humor === 'medo' ? 0.08 : 0);
    for (const [nome, lado] of [['clavicle_l', 1], ['clavicle_r', -1]] as const) {
      const b = o.get(nome);
      if (!b) continue;
      _e.set(0, 0, ombro * lado, 'YXZ');
      _q.setFromEuler(_e);
      girarNoMundo(b, new Quaternion().copy(_qRaiz).multiply(_q).multiply(_qRaiz.clone().invert()));
    }

    // ---------- sobrancelhas: sobem no susto, descem na raiva ----------
    if (partes.sobrancelhas) {
      if (this.sobrancelhaBase === null) this.sobrancelhaBase = partes.sobrancelhas.position.y;
      const alvo = e.humor === 'medo' ? 0.012 : e.humor === 'irritado' ? -0.008 : e.falando ? Math.max(0, Math.sin(this.t * 3.1)) * 0.005 : 0;
      this.sobrancelhaY += (alvo - this.sobrancelhaY) * (1 - Math.exp(-dt * 10));
      partes.sobrancelhas.position.y = this.sobrancelhaBase + this.sobrancelhaY;
    }
  }
}
