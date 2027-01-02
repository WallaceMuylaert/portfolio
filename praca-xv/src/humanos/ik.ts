// Cinemática inversa de duas juntas (ombro-cotovelo-mão, quadril-joelho-tornozelo): dado
// onde a mão ou o pé tem que estar, acha os giros do braço/coxa e do antebraço/canela.
// Fórmula fechada (lei dos cossenos), sem iteração: barato para rodar todo quadro. O `polo`
// diz para onde o cotovelo ou o joelho aponta (sem ele a junta pode dobrar ao contrário).
// Tudo é aplicado por cima do que a animação pôs no quadro: como o misturador de animação
// reescreve os ossos a cada atualização, nada se acumula de um quadro para o outro.
// Sem alocação por quadro: só vetores temporários do módulo.
import { Quaternion, Vector3, type Object3D } from 'three';

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _p = new Vector3(), _nb = new Vector3();
const _u = new Vector3(), _w = new Vector3(), _de = new Vector3(), _para = new Vector3();
const _q = new Quaternion(), _qPai = new Quaternion(), _qd = new Quaternion();

/** gira o osso `b` por `delta` dado no espaço do mundo, por cima do que a animação já pôs */
export function girarNoMundo(b: Object3D, delta: Quaternion) {
  b.parent!.getWorldQuaternion(_qPai);
  // local' = pai⁻¹ · delta · pai · local
  _q.copy(_qPai).invert().multiply(delta).multiply(_qPai);
  b.quaternion.premultiply(_q);
}

/** gira `osso` (no mundo) para que a direção `de` passe a apontar para `para` */
export function alinhar(osso: Object3D, de: Vector3, para: Vector3) {
  _u.copy(de).normalize(); _w.copy(para).normalize();
  if (_u.dot(_w) > 0.999999) return;
  girarNoMundo(osso, _qd.setFromUnitVectors(_u, _w));
  osso.updateMatrixWorld(true);
}

/** gira `osso` para que o ponto `filho` (um osso abaixo dele) fique na direção de `alvo` */
export function apontar(osso: Object3D, filho: Object3D, alvo: Vector3) {
  osso.getWorldPosition(_a); filho.getWorldPosition(_b);
  alinhar(osso, _de.copy(_b).sub(_a), _para.copy(alvo).sub(_a));
}

/**
 * Leva a ponta (`ponta`, filho de `meio`, que é filho de `raiz`) até `alvo` (no mundo). `polo`:
 * direção no mundo para onde a junta do meio deve dobrar. Devolve a distância que sobrou
 * (0 quando alcançou; > 0 quando o alvo está longe demais e o membro fica esticado).
 */
export function ikDuasJuntas(raiz: Object3D, meio: Object3D, ponta: Object3D, alvo: Vector3, polo: Vector3): number {
  raiz.updateMatrixWorld(true);
  raiz.getWorldPosition(_a); meio.getWorldPosition(_b); ponta.getWorldPosition(_c);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
  _d.copy(alvo).sub(_a);
  const dist = _d.length();
  const d = Math.min(Math.max(dist, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-4);
  _d.normalize();
  // ângulo no ombro/quadril pela lei dos cossenos
  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  // direção do polo sem a parte ao longo do membro
  _p.copy(polo).addScaledVector(_d, -polo.dot(_d));
  if (_p.lengthSq() < 1e-8) _p.set(0, 1, 0).addScaledVector(_d, -_d.y);
  _p.normalize();
  // onde o cotovelo/joelho tem que ficar
  _nb.copy(_a).addScaledVector(_d, l1 * cosA).addScaledVector(_p, l1 * sinA);
  alinhar(raiz, _de.copy(_b).sub(_a), _para.copy(_nb).sub(_a));
  meio.getWorldPosition(_b); ponta.getWorldPosition(_c);
  alinhar(meio, _de.copy(_c).sub(_b), _para.copy(alvo).sub(_b));
  ponta.getWorldPosition(_c);
  return _c.distanceTo(alvo);
}

/**
 * Camada de pose por cima da animação. O misturador de animação do three só reescreve um
 * osso quando o valor da animação mudou desde o último quadro: um osso com trilha parada (ou o
 * mesmo instante tocado duas vezes) fica com o que a camada pôs no quadro anterior, e a
 * correção se somaria quadro a quadro. A camada guarda, para cada osso que mexe, a pose que a
 * animação deu (antes) e a que ela deixou (depois); no começo do quadro, osso que ainda está
 * igual ao "depois" volta ao "antes". Assim cada quadro parte sempre da animação pura.
 */
export class CamadaPose {
  private antes = new Map<Object3D, Quaternion>();
  private depois = new Map<Object3D, Quaternion>();

  /** chame antes de mexer nos ossos (depois de atualizar a animação) */
  comecar(ossos: Iterable<Object3D>) {
    for (const b of ossos) {
      const d = this.depois.get(b), a = this.antes.get(b);
      if (d && a && b.quaternion.equals(d)) b.quaternion.copy(a);
      if (a) a.copy(b.quaternion); else this.antes.set(b, b.quaternion.clone());
    }
  }

  /** chame depois de mexer nos ossos */
  terminar() {
    for (const b of this.antes.keys()) {
      const d = this.depois.get(b);
      if (d) d.copy(b.quaternion); else this.depois.set(b, b.quaternion.clone());
    }
  }

  /** devolve os ossos à pose da animação (ao descer do veículo, antes de a animação seguinte tocar) */
  soltar() {
    for (const [b, a] of this.antes) { const d = this.depois.get(b); if (d && b.quaternion.equals(d)) b.quaternion.copy(a); }
    this.antes.clear(); this.depois.clear();
  }
}
