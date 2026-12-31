// Quem pilota bicicleta ou moto: senta no selim/banco, segura o guidão, põe os pés nos pedais
// (que giram com a velocidade) ou nas pedaleiras, e inclina o tronco para alcançar o guidão.
// Roda depois da animação de base ("dirigir"), por cima dela, só no corpo do jogador.
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { ikDuasJuntas, girarNoMundo } from './ik.ts';

export interface PontosDoVeiculo {
  /** onde o quadril assenta (no mundo vem de um Object3D do veículo) */
  assento: Object3D;
  /** pegas do guidão: [esquerda, direita] */
  pegas: [Object3D, Object3D];
  /** pedais ou pedaleiras: [esquerdo, direito] */
  pes: [Object3D, Object3D];
  /** inclinação do tronco para a frente (rad) */
  tronco: number;
}

const _v = new Vector3(), _alvo = new Vector3(), _polo = new Vector3(), _fr = new Vector3(), _lado = new Vector3(), _cima = new Vector3();
const _q = new Quaternion(), _qv = new Quaternion();

/**
 * Ajusta o corpo (raiz + ossos) ao veículo. `raiz`: o Object3D do humano (posição e rotação
 * dele são postas aqui). Devolve o maior erro (m) entre mão/pé e o ponto, para testes.
 */
export function pilotar(raiz: Object3D, ossos: Map<string, Bone>, p: PontosDoVeiculo): number {
  const o = (n: string) => ossos.get(n)!;
  const pelvis = o('pelvis');
  // orientação: a do assento (já inclina junto com o veículo nas curvas)
  p.assento.updateWorldMatrix(true, false);
  p.assento.getWorldQuaternion(raiz.quaternion);
  raiz.updateMatrixWorld(true);
  // quadril no assento: desloca a raiz pelo que falta
  p.assento.getWorldPosition(_alvo);
  pelvis.getWorldPosition(_v);
  raiz.position.add(_alvo.sub(_v));
  raiz.updateMatrixWorld(true);
  _qv.copy(raiz.quaternion);
  _fr.set(0, 0, 1).applyQuaternion(_qv); _lado.set(1, 0, 0).applyQuaternion(_qv); _cima.set(0, 1, 0).applyQuaternion(_qv);
  // tronco para a frente (dividido entre as vértebras, fica curvo e não dobrado num ponto só)
  for (const n of ['spine_01', 'spine_02', 'spine_03']) {
    girarNoMundo(o(n), _q.setFromAxisAngle(_lado, p.tronco / 3));
  }
  // a cabeça compensa, para olhar a rua e não o chão
  girarNoMundo(o('neck_01'), _q.setFromAxisAngle(_lado, -p.tronco * 0.6));
  raiz.updateMatrixWorld(true);
  let erro = 0;
  // braços: cotovelo para fora e um pouco para trás
  for (const [lado, i] of [['l', 0], ['r', 1]] as const) {
    p.pegas[i].getWorldPosition(_alvo);
    const s = lado === 'l' ? 1 : -1;
    _polo.copy(_lado).multiplyScalar(s * 0.8).addScaledVector(_cima, -0.4).addScaledVector(_fr, -0.5);
    erro = Math.max(erro, ikDuasJuntas(o(`upperarm_${lado}`), o(`lowerarm_${lado}`), o(`hand_${lado}`), _alvo, _polo));
  }
  // pernas: o tornozelo fica um pouco acima e atrás do pedal (a planta do pé pisa nele); joelho para a frente
  for (const [lado, i] of [['l', 0], ['r', 1]] as const) {
    p.pes[i].getWorldPosition(_alvo);
    _alvo.addScaledVector(_cima, 0.08).addScaledVector(_fr, -0.09);
    const s = lado === 'l' ? 1 : -1;
    _polo.copy(_fr).addScaledVector(_cima, 0.3).addScaledVector(_lado, s * 0.15);
    erro = Math.max(erro, ikDuasJuntas(o(`thigh_${lado}`), o(`calf_${lado}`), o(`foot_${lado}`), _alvo, _polo));
  }
  return erro;
}
