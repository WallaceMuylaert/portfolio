// Corpo mole ("ragdoll"): quando alguém é derrubado, o esqueleto deixa de seguir a animação e
// passa a seguir 11 corpos rígidos do Rapier (quadril, peito, cabeça, braços, antebraços, coxas
// e canelas) ligados por juntas. Cai, rola e bate no chão, nos degraus e nos carros como gente.
// Quando assenta, o jogo põe a pessoa em pé de novo com a animação de levantar do chão,
// misturando a pose em que o corpo parou com a animação (sem "pulo" de pose).
import { Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';
import type { ImpulseJoint, RigidBody, World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';

/** osso, osso onde a peça termina (comprimento e direção), raio da cápsula, pai, massa (kg) */
const PECAS: [string, string | null, number, string | null, number][] = [
  ['pelvis', 'spine_01', 0.13, null, 14],
  ['spine_02', 'neck_01', 0.14, 'pelvis', 18],
  ['Head', null, 0.11, 'spine_02', 5],
  ['upperarm_l', 'lowerarm_l', 0.055, 'spine_02', 2.5],
  ['lowerarm_l', 'hand_l', 0.045, 'upperarm_l', 2],
  ['upperarm_r', 'lowerarm_r', 0.055, 'spine_02', 2.5],
  ['lowerarm_r', 'hand_r', 0.045, 'upperarm_r', 2],
  ['thigh_l', 'calf_l', 0.075, 'pelvis', 8],
  ['calf_l', 'foot_l', 0.06, 'thigh_l', 5],
  ['thigh_r', 'calf_r', 0.075, 'pelvis', 8],
  ['calf_r', 'foot_r', 0.06, 'thigh_r', 5],
];

const v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), m1 = new Matrix4(), m2 = new Matrix4(), escala = new Vector3();
const EIXO_Y = new Vector3(0, 1, 0);

interface Peca { osso: Bone; corpo: RigidBody; escala: Vector3 }

/**
 * Posição de repouso (local) de cada osso, guardada na primeira vez que ele é visto.
 * As animações só giram os ossos (a não ser raiz e quadril), então a posição local de um
 * osso nunca deveria mudar. Se o corpo mole ou a mistura de poses mudar e ninguém devolver,
 * o osso fica longe do pai para sempre e a malha estica (gente de 8 m de altura).
 */
const BASE = new WeakMap<Object3D, Vector3>();
/** ossos que as animações movem de lugar (os outros só giram) */
export const OSSOS_QUE_ANDAM = new Set(['root', 'pelvis']);
export function guardarBase(ossos: Object3D[]) { for (const o of ossos) if (!BASE.has(o)) BASE.set(o, o.position.clone()); }
/** devolve cada osso (menos raiz e quadril) à sua posição de repouso */
export function restaurarBase(ossos: Object3D[]) {
  for (const o of ossos) { const b = BASE.get(o); if (b && !OSSOS_QUE_ANDAM.has(o.name)) o.position.copy(b); }
}

export class Boneco {
  private pecas: Peca[] = [];
  private juntas: ImpulseJoint[] = [];
  private mundo: World;
  private parado = 0;
  private ossos: Bone[];
  /** segundos desde que caiu */
  t = 0;

  /**
   * Monta o corpo mole na pose atual dos ossos e joga com a velocidade (vx, vy, vz) do empurrão.
   * `ossos` são os ossos do esqueleto já posicionados (matrixWorld em dia).
   */
  constructor(R: Rapier, mundo: World, ossos: Bone[], vx: number, vy: number, vz: number) {
    this.mundo = mundo;
    guardarBase(ossos);
    this.ossos = ossos;
    const porNome = new Map(ossos.map((b) => [b.name, b]));
    const pecaPorNome = new Map<string, Peca>();
    let semente = ossos.length;
    const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647) - 0.5;
    for (const [nome, fim, raio, pai, massa] of PECAS) {
      const osso = porNome.get(nome);
      if (!osso) continue;
      osso.updateWorldMatrix(true, false);
      const p = osso.getWorldPosition(new Vector3()), q = osso.getWorldQuaternion(new Quaternion());
      osso.matrixWorld.decompose(v1, q1, escala);
      const corpo = mundo.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q)
        .setLinvel(vx, vy, vz).setAngvel({ x: aleatorio() * 3, y: aleatorio() * 3, z: aleatorio() * 3 })
        .setLinearDamping(0.15).setAngularDamping(1.2).setCcdEnabled(true));
      // a cápsula vai do começo do osso até o começo do osso seguinte, no espaço do osso
      const ossoFim = fim ? porNome.get(fim) : null;
      const d = ossoFim ? ossoFim.getWorldPosition(new Vector3()).sub(p).applyQuaternion(q.clone().invert()) : new Vector3(0, raio * 1.4, 0);
      const comp = Math.max(0.02, d.length() / 2 - raio);
      const giro = new Quaternion().setFromUnitVectors(EIXO_Y, d.clone().normalize());
      const forma = ossoFim ? R.ColliderDesc.capsule(comp, raio) : R.ColliderDesc.ball(raio);
      mundo.createCollider(forma.setTranslation(d.x / 2, d.y / 2, d.z / 2).setRotation(giro).setMass(massa).setFriction(0.8).setRestitution(0.05)
        .setCollisionGroups(grupos(GRUPO.BONECO, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO)), corpo);
      const peca = { osso, corpo, escala: escala.clone() };
      this.pecas.push(peca);
      pecaPorNome.set(nome, peca);
      // junta com a peça mãe, no começo deste osso (ombro, cotovelo, quadril, joelho, pescoço)
      const mae = pai ? pecaPorNome.get(pai) : null;
      if (mae) {
        const tm = mae.corpo.translation(), rm = mae.corpo.rotation();
        const ancora = p.clone().sub(v2.set(tm.x, tm.y, tm.z)).applyQuaternion(new Quaternion(rm.x, rm.y, rm.z, rm.w).invert());
        const junta = mundo.createImpulseJoint(R.JointData.spherical(ancora, { x: 0, y: 0, z: 0 }), mae.corpo, corpo, true);
        this.juntas.push(junta);
      }
    }
  }

  /** o quadril: onde o corpo está */
  quadril(): Vector3 { const t = this.pecas[0].corpo.translation(); return new Vector3(t.x, t.y, t.z); }
  /** a cabeça (para saber para onde o corpo aponta ao levantar) */
  cabeca(): Vector3 { const c = this.pecas.find((p) => p.osso.name === 'Head') ?? this.pecas[0]; const t = c.corpo.translation(); return new Vector3(t.x, t.y, t.z); }
  /** o corpo já assentou no chão (tudo quase parado há meio segundo) */
  get assentou() { return this.parado > 0.5; }

  /** depois de cada passo da física: copia a pose dos corpos rígidos para os ossos */
  atualizar(dt: number) {
    this.t += dt;
    let rapido = false;
    for (const p of this.pecas) {
      const t = p.corpo.translation(), r = p.corpo.rotation(), lv = p.corpo.linvel();
      if (lv.x * lv.x + lv.y * lv.y + lv.z * lv.z > 0.09) rapido = true;
      // pose do mundo → pose local do osso (o pai já foi atualizado: as peças estão em ordem)
      m1.compose(v1.set(t.x, t.y, t.z), q1.set(r.x, r.y, r.z, r.w), p.escala);
      const pai = p.osso.parent as Object3D;
      pai.updateWorldMatrix(true, false);
      m2.copy(pai.matrixWorld).invert().multiply(m1);
      // só o quadril muda de lugar; os outros ossos só giram (a física puxa as juntas, mas o
      // osso fica preso ao pai no lugar de sempre: a malha nunca estica)
      if (OSSOS_QUE_ANDAM.has(p.osso.name)) m2.decompose(p.osso.position, p.osso.quaternion, v2);
      else m2.decompose(v1, p.osso.quaternion, v2);
      p.osso.updateMatrixWorld(true);
    }
    this.parado = rapido ? 0 : this.parado + dt;
  }

  /** um empurrão a mais (outro carro, outro esbarrão) */
  empurrar(vx: number, vy: number, vz: number) {
    for (const p of this.pecas) p.corpo.applyImpulse({ x: vx * p.corpo.mass(), y: vy * p.corpo.mass(), z: vz * p.corpo.mass() }, true);
  }

  remover() {
    for (const j of this.juntas) this.mundo.removeImpulseJoint(j, true);
    for (const p of this.pecas) this.mundo.removeRigidBody(p.corpo);
    this.pecas = []; this.juntas = [];
    restaurarBase(this.ossos);
  }
}
