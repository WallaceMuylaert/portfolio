// Animações feitas por código: cada uma é uma função que, para uma fase de 0 a 1, devolve o
// ângulo de cada osso. Amostramos essas funções e geramos AnimationClips do Three.js, que o
// AnimationMixer mistura (crossfade) quando a pessoa troca de ação.
// O ciclo de caminhada segue a biomecânica básica: perna e braço opostos, quadril sobe e desce
// duas vezes por ciclo, pelve gira com a perna da frente e o peito gira ao contrário.
import { AnimationClip, Euler, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { JUNTA, OSSOS, type Osso } from './esqueleto.ts';

type Rot = [number, number, number]; // graus em x, y, z
export interface Pose { r: Partial<Record<Osso, Rot>>; quadril?: [number, number, number] }

const S = (f: number) => Math.sin(2 * Math.PI * f);
const C = (f: number) => Math.cos(2 * Math.PI * f);
const pos = (v: number) => (v > 0 ? v : 0);

// para cada lado: coxa, canela, pé, braço, antebraço
function pernasEBracos(p: Pose, fase: number, a: { coxa: number; joelho: number; pe: number; braco: number; cotovelo: number; cotoveloBase: number }) {
  for (const [lado, desloc] of [['E', 0], ['D', 0.5]] as const) {
    const f = fase + desloc;
    // sin>0: perna indo/estando à frente
    const frente = S(f);
    // joelho dobra na fase de balanço (perna passando por baixo, indo para a frente)
    const balanco = pos(C(f + 0.06));
    p.r[`coxa${lado}` as Osso] = [-a.coxa * frente - 4, 0, lado === 'E' ? 2 : -2];
    p.r[`canela${lado}` as Osso] = [6 + a.joelho * Math.pow(balanco, 1.6) + 6 * pos(-frente), 0, 0];
    p.r[`pe${lado}` as Osso] = [-a.pe * frente * 0.7 + (a.pe * 0.5) * pos(-S(f + 0.1)), 0, 0];
    // braço oposto à perna do mesmo lado
    p.r[`braco${lado}` as Osso] = [a.braco * frente, 0, lado === 'E' ? 4 : -4];
    p.r[`antebraco${lado}` as Osso] = [-a.cotoveloBase - a.cotovelo * pos(-frente), 0, 0];
  }
}

export const POSES: Record<string, { duracao: number; laco: boolean; f: (fase: number) => Pose }> = {
  parado: {
    duracao: 4, laco: true, f: (t) => ({
      r: {
        peito: [1.2 * S(t * 2), 0, 0], coluna: [1, 0, 0.8 * S(t)], cabeca: [-2, 6 * S(t + 0.2), 0],
        bracoE: [2, 0, 2 + S(t * 2)], bracoD: [2, 0, -2 - S(t * 2)], antebracoE: [-10, 0, 0], antebracoD: [-10, 0, 0],
        coxaE: [-1, 0, 2], coxaD: [1, 0, -2], canelaE: [3, 0, 0], canelaD: [2, 0, 0], quadril: [0, 0, 1.2 * S(t)],
      },
      quadril: [0.006 * S(t), -0.004, 0],
    }),
  },
  andar: {
    duracao: 1.06, laco: true, f: (t) => {
      const p: Pose = { r: {}, quadril: [0.008 * S(t), 0.022 * C(2 * t) - 0.02, 0] };
      pernasEBracos(p, t, { coxa: 23, joelho: 58, pe: 16, braco: 17, cotovelo: 16, cotoveloBase: 12 });
      p.r.quadril = [2, -6 * S(t), 2.5 * S(t)];
      p.r.coluna = [3, 2 * S(t), -1.5 * S(t)];
      p.r.peito = [0, 6 * S(t), -1 * S(t)];
      p.r.cabeca = [-3, -4 * S(t), 0];
      return p;
    },
  },
  correr: {
    duracao: 0.7, laco: true, f: (t) => {
      const p: Pose = { r: {}, quadril: [0.01 * S(t), 0.05 * C(2 * t) - 0.06, 0] };
      pernasEBracos(p, t, { coxa: 42, joelho: 105, pe: 28, braco: 42, cotovelo: 25, cotoveloBase: 78 });
      p.r.quadril = [8, -10 * S(t), 3 * S(t)];
      p.r.coluna = [8, 3 * S(t), 0];
      p.r.peito = [4, 12 * S(t), 0];
      p.r.cabeca = [-10, -6 * S(t), 0];
      return p;
    },
  },
  sentado: {
    duracao: 5, laco: true, f: (t) => ({
      r: {
        quadril: [-4, 0, 0], coluna: [8, 0, 0], peito: [2 + 1.2 * S(t * 2), 0, 0], cabeca: [4, 10 * S(t), 0],
        coxaE: [-86, 0, 4], coxaD: [-86, 0, -4], canelaE: [84, 0, 0], canelaD: [88, 0, 0], peE: [-2, 0, 0], peD: [-4, 0, 0],
        bracoE: [-18, 0, 8], bracoD: [-18, 0, -8], antebracoE: [-55, 0, 0], antebracoD: [-55, 0, 0],
      },
      quadril: [0, -0.48, -0.04],
    }),
  },
  conversar: {
    duracao: 3.2, laco: true, f: (t) => ({
      r: {
        peito: [1, 4 * S(t), 0], cabeca: [-3 + 5 * pos(S(t * 3)), 8 * S(t + 0.3), 3 * S(t * 2)],
        bracoD: [-22 - 18 * pos(S(t * 2)), 0, -10], antebracoD: [-60 - 30 * pos(S(t * 2 + 0.1)), 15, 0], maoD: [0, 0, 20 * S(t * 4)],
        bracoE: [-4 - 10 * pos(S(t * 2 + 0.5)), 0, 6], antebracoE: [-25 - 40 * pos(S(t * 2 + 0.55)), 0, 0],
        coxaE: [-2, 0, 3], coxaD: [2, 0, -3], canelaE: [4, 0, 0],
      },
      quadril: [0.008 * S(t), -0.005, 0],
    }),
  },
  // empurrar: tronco inclinado, braços esticados à frente na altura do peito, um pé atrás fazendo força
  empurrar: {
    duracao: 1.2, laco: true, f: (t) => ({
      r: {
        coluna: [16, 0, 0], peito: [8, 0, 0], cabeca: [-14, 0, 0],
        bracoE: [-78 + 4 * S(t), 0, 10], bracoD: [-78 + 4 * S(t + 0.5), 0, -10], antebracoE: [-18, 0, 0], antebracoD: [-18, 0, 0],
        coxaE: [-28 + 6 * S(t), 0, 4], coxaD: [18 - 6 * S(t), 0, -4], canelaE: [22, 0, 0], canelaD: [12, 0, 0], peE: [8, 0, 0], peD: [-18, 0, 0],
      },
      quadril: [0, -0.05, -0.04],
    }),
  },
  acenar: {
    duracao: 1.2, laco: true, f: (t) => ({
      r: { bracoD: [-10, 0, -150], antebracoD: [0, 0, -25 + 25 * S(t * 2)], cabeca: [-6, -10, 0], peito: [0, -6, -3], bracoE: [2, 0, 4], antebracoE: [-10, 0, 0] },
    }),
  },
  assustado: {
    duracao: 0.8, laco: true, f: (t) => ({
      r: {
        coluna: [10, 0, 0], peito: [8, 3 * S(t), 0], cabeca: [8, 15 * S(t * 0.5), 0],
        bracoE: [-55, -20, 20], bracoD: [-55, 20, -20], antebracoE: [-115, 0, 0], antebracoD: [-115, 0, 0],
        coxaE: [-20, 0, 6], coxaD: [-20, 0, -6], canelaE: [38, 0, 0], canelaD: [38, 0, 0], peE: [-14, 0, 0], peD: [-14, 0, 0],
      },
      quadril: [0, -0.09, -0.02],
    }),
  },
  // deitado de costas: o corpo inteiro é girado pelo código do NPC; aqui só braços e pernas soltos
  caido: {
    duracao: 3, laco: true, f: (t) => ({
      r: {
        bracoE: [-10, 0, 55], bracoD: [-6, 0, -45], antebracoE: [-30, 0, 0], antebracoD: [-15, 0, 0],
        coxaE: [-12, 0, 6], coxaD: [-3, 0, -10], canelaE: [25, 0, 0], canelaD: [8, 0, 0],
        cabeca: [-10, 25 + 2 * S(t), 0], peito: [0.8 * S(t * 3), 0, 0],
      },
    }),
  },
  agachado: {
    duracao: 2, laco: true, f: (t) => ({
      r: {
        coluna: [22, 0, 0], peito: [14, 0, 0], cabeca: [20, 0, 0],
        coxaE: [-95, 0, 10], coxaD: [-70, 0, -12], canelaE: [125, 0, 0], canelaD: [130, 0, 0], peE: [-30, 0, 0], peD: [15, 0, 0],
        bracoE: [-50, 0, 10], bracoD: [-40 + 8 * S(t), 0, -10], antebracoE: [-30, 0, 0], antebracoD: [-35, 0, 0],
      },
      quadril: [0, -0.5, -0.12],
    }),
  },
  comer: {
    duracao: 3, laco: true, f: (t) => {
      const leva = pos(S(t)) ** 0.6; // leva a mão à boca de tempos em tempos
      return {
        r: {
          bracoD: [-30 - 25 * leva, 10, -12], antebracoD: [-80 - 50 * leva, 0, 0], cabeca: [-4 + 6 * leva, 0, 0],
          bracoE: [-15, 0, 8], antebracoE: [-80, 0, 0], peito: [1.2 * S(t * 2), 0, 0],
        },
      };
    },
  },
  olhar: {
    duracao: 4, laco: true, f: (t) => ({
      r: {
        cabeca: [-6, 22 * S(t * 0.5), 0], peito: [-2, 8 * S(t * 0.5), 0],
        bracoD: [-35, 0, -8], antebracoD: [-90, 0, 0], maoD: [0, 0, 0], bracoE: [-12, 0, 6], antebracoE: [-70, 0, 0],
      },
    }),
  },
};

const q = new Quaternion(), e = new Euler();
const RAD = Math.PI / 180;

export function criarClipes(): AnimationClip[] {
  const clipes: AnimationClip[] = [];
  for (const [nome, def] of Object.entries(POSES)) {
    const quadros = Math.max(12, Math.round(def.duracao * 20));
    const tempos = new Float32Array(quadros + 1);
    const rot: Record<string, Float32Array> = {};
    const usados = new Set<Osso>();
    const amostras: Pose[] = [];
    for (let k = 0; k <= quadros; k++) {
      tempos[k] = (k / quadros) * def.duracao;
      const p = def.f(k / quadros);
      amostras.push(p);
      for (const o of Object.keys(p.r) as Osso[]) usados.add(o);
    }
    const trilhas = [];
    // todos os ossos entram em todos os clipes: na mistura, osso sem trilha não volta ao repouso
    for (const o of OSSOS) {
      const arr = (rot[o] = new Float32Array((quadros + 1) * 4));
      amostras.forEach((p, k) => {
        const r = p.r[o] ?? [0, 0, 0];
        q.setFromEuler(e.set(r[0] * RAD, r[1] * RAD, r[2] * RAD, 'YXZ'));
        q.toArray(arr, k * 4);
      });
      trilhas.push(new QuaternionKeyframeTrack(`${o}.quaternion`, tempos, arr));
    }
    const base = JUNTA[0];
    const posQ = new Float32Array((quadros + 1) * 3);
    amostras.forEach((p, k) => {
      const d = p.quadril ?? [0, 0, 0];
      posQ.set([base[0] + d[0], base[1] + d[1], base[2] + d[2]], k * 3);
    });
    trilhas.push(new VectorKeyframeTrack('quadril.position', tempos, posQ));
    clipes.push(new AnimationClip(nome, def.duracao, trilhas));
  }
  return clipes;
}

/** velocidade (m/s) em que a animação de andar e correr fica sem "patinar" no chão, para altura 1 */
export const PASSADA = { andar: 1.42, correr: 4.1 };
