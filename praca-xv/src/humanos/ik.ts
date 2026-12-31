// Cinemática inversa de duas juntas (ombro-cotovelo-mão, quadril-joelho-tornozelo): dado
// onde a mão ou o pé tem que estar, acha os giros do braço/coxa e do antebraço/canela.
// Fórmula fechada (lei dos cossenos), sem iteração: barato para rodar todo quadro. O `polo`
// diz para onde o cotovelo ou o joelho aponta (sem ele a junta pode dobrar ao contrário).
import { Quaternion, Vector3, type Bone } from 'three';

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _p = new Vector3(), _nb = new Vector3();
const _u = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _qPai = new Quaternion();

/** gira o osso `b` por `delta` dado no espaço do mundo, por cima do que a animação já pôs */
export function girarNoMundo(b: Bone, delta: Quaternion) {
  b.parent!.getWorldQuaternion(_qPai);
  _q.copy(_qPai).invert().multiply(delta).multiply(_qPai);
  b.quaternion.premultiply(_q);
}

function alinhar(osso: Bone, de: Vector3, para: Vector3) {
  _u.copy(de).normalize(); _w.copy(para).normalize();
  if (_u.dot(_w) > 0.99999) return;
  girarNoMundo(osso, _q.setFromUnitVectors(_u, _w).clone());
  osso.updateMatrixWorld(true);
}

/**
 * Leva a ponta (`ponta`, filho de `meio`, que é filho de `raiz`) até `alvo` (no mundo). `polo`:
 * direção no mundo para onde a junta do meio deve dobrar. Devolve a distância que sobrou
 * (0 quando alcançou; > 0 quando o alvo está longe demais e o membro fica esticado).
 */
export function ikDuasJuntas(raiz: Bone, meio: Bone, ponta: Bone, alvo: Vector3, polo: Vector3): number {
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
  alinhar(raiz, _w.copy(_b).sub(_a).clone(), _u.copy(_nb).sub(_a).clone());
  meio.getWorldPosition(_b); ponta.getWorldPosition(_c);
  alinhar(meio, _w.copy(_c).sub(_b).clone(), _u.copy(alvo).sub(_b).clone());
  ponta.getWorldPosition(_c);
  return _c.distanceTo(alvo);
}
