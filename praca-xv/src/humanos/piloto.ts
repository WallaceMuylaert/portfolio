// Quem pilota bicicleta, moto ou carro: senta no selim/banco, segura o guidão ou o volante,
// põe os pés nos pedais (que giram com a velocidade) ou nas pedaleiras, inclina o tronco para
// alcançar o guidão e mantém a cabeça olhando a rua. Parado, apoia o pé esquerdo no chão.
// Roda depois da animação de base ("dirigir"), por cima dela, só no corpo de quem pilota.
// O veículo diz ONDE (pontos que andam com ele: selim, pegas, pedais); aqui se resolve COMO
// o corpo chega lá (cinemática inversa). Nada se acumula: a animação reescreve os ossos.
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { apontar, CamadaPose, girarNoMundo, ikDuasJuntas } from './ik.ts';

export interface PontosDoVeiculo {
  /** onde fica o osso da bacia (o quadril assenta um pouco acima do selim) */
  assento: Object3D;
  /** pegas do guidão ou do volante: [esquerda, direita] */
  pegas: [Object3D, Object3D];
  /** pedais ou pedaleiras: [esquerdo, direito] (no ponto em que a planta do pé pisa) */
  pes: [Object3D, Object3D];
  /** inclinação do tronco para a frente, a partir da vertical do veículo (rad); sem ela fica a da animação */
  tronco?: number;
  /** onde o pé esquerdo pisa no chão quando o veículo para */
  chao?: Object3D;
  /** 0 andando, 1 parado com o pé no chão (o veículo suaviza a passagem) */
  apoio?: number;
  /** quanto os ombros acompanham o guidão virado (rad, para a esquerda positivo) */
  giroTronco?: number;
}

/** a pega fica a 3/4 do caminho do pulso até os nós dos dedos (no meio da palma fechada) */
export const PALMA = 0.75;
/** o tornozelo fica acima e atrás do ponto em que a planta do pé pisa */
const TORNOZELO_CIMA = 0.075, TORNOZELO_ATRAS = 0.14;
/** a cabeça olha um pouco para baixo, para a rua à frente */
const OLHAR_RUA = 0.1;

const _v = new Vector3(), _alvo = new Vector3(), _polo = new Vector3(), _fr = new Vector3(), _lado = new Vector3(), _cima = new Vector3();
const _ombro = new Vector3(), _dir = new Vector3(), _q = new Quaternion(), _qCab = new Quaternion(), _qAgora = new Quaternion(), _eixo = new Vector3();
const _pega = new Vector3(), _pe = new Vector3(), _parte = new Quaternion(), _dedo = new Vector3(), _misto = new Vector3();

/** ossos que a pose de piloto mexe */
const OSSOS_PILOTO = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const camadas = new WeakMap<Map<string, Bone>, { camada: CamadaPose; ossos: Bone[] }>();
function registro(ossos: Map<string, Bone>) {
  let r = camadas.get(ossos);
  if (!r) { r = { camada: new CamadaPose(), ossos: OSSOS_PILOTO.map((n) => ossos.get(n)!).filter(Boolean) }; camadas.set(ossos, r); }
  return r;
}
const camadaDe = (ossos: Map<string, Bone>) => registro(ossos).camada;
const ossosDoPiloto = (ossos: Map<string, Bone>) => registro(ossos).ossos;

/** devolve o corpo à animação pura (quem desce do veículo); chame antes de tocar a animação seguinte */
export function soltarPiloto(ossos: Map<string, Bone>) { camadas.get(ossos)?.camada.soltar(); }

/** ponto da mão que segura (no meio da palma), para conferir nos testes */
export function pontoDaPalma(ossos: Map<string, Bone>, lado: 'l' | 'r', saida = new Vector3()): Vector3 {
  const m = ossos.get(`hand_${lado}`)!, d = ossos.get(`middle_01_${lado}`)!;
  m.getWorldPosition(saida); d.getWorldPosition(_dedo);
  return saida.lerp(_dedo, PALMA);
}

/**
 * Leva a mão `lado` a segurar `alvo` (no mundo), com o cotovelo para `polo`. `peso` de 0 a 1
 * mistura com onde a animação deixou a mão (para pegar e soltar suave). Devolve o erro (m).
 */
export function segurar(ossos: Map<string, Bone>, lado: 'l' | 'r', alvo: Vector3, polo: Vector3, peso = 1): number {
  const braco = ossos.get(`upperarm_${lado}`)!, ante = ossos.get(`lowerarm_${lado}`)!, mao = ossos.get(`hand_${lado}`)!, dedo = ossos.get(`middle_01_${lado}`)!;
  braco.updateMatrixWorld(true);
  const palma = mao.getWorldPosition(_dir).distanceTo(dedo.getWorldPosition(_v)) * PALMA;
  // mistura com a pose da animação
  const alvoMisto = pontoDaPalma(ossos, lado, _misto).lerp(alvo, peso);
  // o pulso fica antes da pega, no caminho do ombro
  braco.getWorldPosition(_ombro);
  _alvo.copy(_ombro).sub(alvoMisto).normalize().multiplyScalar(palma).add(alvoMisto);
  ikDuasJuntas(braco, ante, mao, _alvo, polo);
  apontar(mao, dedo, alvoMisto);
  return pontoDaPalma(ossos, lado, _dir).distanceTo(alvoMisto);
}

/** reparte um giro (no mundo) entre as três vértebras: o tronco fica curvo, e não dobrado num ponto só */
function repartir(o: (n: string) => Bone, q: Quaternion) {
  const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  if (ang < 1e-4) return;
  _eixo.set(q.x, q.y, q.z).normalize();
  if (q.w < 0) _eixo.negate();
  for (const n of ['spine_01', 'spine_02', 'spine_03']) {
    girarNoMundo(o(n), _parte.setFromAxisAngle(_eixo, ang / 3));
    o(n).updateMatrixWorld(true);
  }
}

/**
 * Ajusta o corpo (raiz + ossos) ao veículo. `raiz`: o Object3D do humano (posição e rotação
 * dele são postas aqui). Devolve o maior erro (m) entre palma/planta do pé e o ponto.
 */
export function pilotar(raiz: Object3D, ossos: Map<string, Bone>, p: PontosDoVeiculo): number {
  const o = (n: string) => ossos.get(n)!;
  const camada = camadaDe(ossos);
  camada.comecar(ossosDoPiloto(ossos));
  const pelvis = o('pelvis'), cabeca = o('Head');
  const apoio = p.apoio ?? 0;
  // orientação: a do assento (já inclina junto com o veículo nas curvas)
  p.assento.updateWorldMatrix(true, false);
  p.assento.getWorldQuaternion(raiz.quaternion);
  raiz.updateMatrixWorld(true);
  // quadril no assento: desloca a raiz pelo que falta
  p.assento.getWorldPosition(_alvo);
  pelvis.getWorldPosition(_v);
  raiz.position.add(_alvo.sub(_v));
  raiz.updateMatrixWorld(true);
  _fr.set(0, 0, 1).applyQuaternion(raiz.quaternion); _lado.set(1, 0, 0).applyQuaternion(raiz.quaternion); _cima.set(0, 1, 0).applyQuaternion(raiz.quaternion);
  // a cabeça da animação olha para a frente do veículo: guarda para devolver depois de curvar o tronco
  cabeca.getWorldQuaternion(_qCab);
  // tronco: inclinação absoluta (não importa como a animação deixou), dividida entre as três
  // vértebras para ficar curvo e não dobrado num ponto só
  if (p.tronco !== undefined) {
    const t = p.tronco * (1 - 0.45 * apoio);
    // direção da bacia ao meio dos ombros (é o que leva as mãos ao guidão)
    o('upperarm_l').getWorldPosition(_dir); o('upperarm_r').getWorldPosition(_v);
    _dir.add(_v).multiplyScalar(0.5).sub(pelvis.getWorldPosition(_v)).normalize();
    _alvo.copy(_cima).multiplyScalar(Math.cos(t)).addScaledVector(_fr, Math.sin(t));
    repartir(o, _q.setFromUnitVectors(_dir, _alvo));
    // giro dos ombros: a linha de um ombro ao outro fica de lado (a animação de dirigir torce o
    // tronco como quem vira um volante), e acompanha um pouco o guidão virado
    o('upperarm_l').getWorldPosition(_dir); o('upperarm_r').getWorldPosition(_v);
    _dir.sub(_v);
    _dir.addScaledVector(_alvo, -_dir.dot(_alvo)).normalize();
    _v.copy(_lado).applyAxisAngle(_alvo, p.giroTronco ?? 0);
    _v.addScaledVector(_alvo, -_v.dot(_alvo)).normalize();
    repartir(o, _q.setFromUnitVectors(_dir, _v));
  }
  // cabeça: volta a olhar para onde olhava (a rua), um pouco para baixo
  cabeca.updateMatrixWorld(true);
  cabeca.getWorldQuaternion(_qAgora);
  _q.setFromAxisAngle(_lado, OLHAR_RUA).multiply(_qCab).multiply(_qAgora.invert());
  girarNoMundo(o('neck_01'), _q);
  raiz.updateMatrixWorld(true);
  let erro = 0;
  // braços: cotovelo para fora, para baixo e um pouco para trás
  for (const [lado, i] of [['l', 0], ['r', 1]] as const) {
    p.pegas[i].getWorldPosition(_pega);
    const s = lado === 'l' ? 1 : -1;
    _polo.copy(_lado).multiplyScalar(s * 0.7).addScaledVector(_cima, -0.6).addScaledVector(_fr, -0.4);
    erro = Math.max(erro, segurar(ossos, lado, _pega, _polo));
  }
  // pernas: o tornozelo fica acima e atrás do pedal (a planta do pé pisa nele); joelho para a frente
  for (const [lado, i] of [['l', 0], ['r', 1]] as const) {
    const pe = p.pes[i].getWorldPosition(_pe);
    if (lado === 'l' && p.chao && apoio > 0) pe.lerp(p.chao.getWorldPosition(_v), apoio);
    _alvo.copy(pe).addScaledVector(_cima, TORNOZELO_CIMA).addScaledVector(_fr, -TORNOZELO_ATRAS);
    const s = lado === 'l' ? 1 : -1;
    _polo.copy(_fr).addScaledVector(_cima, 0.3).addScaledVector(_lado, s * (0.12 + (lado === 'l' ? apoio * 0.5 : 0)));
    ikDuasJuntas(o(`thigh_${lado}`), o(`calf_${lado}`), o(`foot_${lado}`), _alvo, _polo);
    // o pé aponta para o pedal (a bola do pé pisa nele)
    apontar(o(`foot_${lado}`), o(`ball_${lado}`), pe);
    erro = Math.max(erro, o(`ball_${lado}`).getWorldPosition(_v).distanceTo(pe));
  }
  camada.terminar();
  return erro;
}
