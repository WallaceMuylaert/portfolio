// Esqueleto humano: 19 ossos com proporções de um adulto de 1,75 m.
// As medidas seguem tabelas de antropometria (a cabeça tem 1/7,5 da altura, o quadril fica
// na metade do corpo, o cotovelo na altura da cintura). A pose de repouso é a "pose A":
// braços um pouco abertos, o que deixa as animações e a pele mais naturais nos ombros.
export const OSSOS = [
  'quadril', 'coluna', 'peito', 'pescoco', 'cabeca',
  'ombroE', 'bracoE', 'antebracoE', 'maoE',
  'ombroD', 'bracoD', 'antebracoD', 'maoD',
  'coxaE', 'canelaE', 'peE',
  'coxaD', 'canelaD', 'peD',
] as const;
export type Osso = (typeof OSSOS)[number];
export const O = Object.fromEntries(OSSOS.map((n, i) => [n, i])) as Record<Osso, number>;

export const PAI: number[] = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17];

/** Posição de cada junta no corpo em pé (metros). x+ é a esquerda da pessoa, z+ é a frente. */
export const JUNTA: [number, number, number][] = [
  [0, 0.95, 0], [0, 1.08, -0.01], [0, 1.3, -0.01], [0, 1.49, -0.015], [0, 1.575, 0],
  [0.035, 1.455, 0], [0.185, 1.44, -0.01], [0.215, 1.155, -0.02], [0.24, 0.915, 0],
  [-0.035, 1.455, 0], [-0.185, 1.44, -0.01], [-0.215, 1.155, -0.02], [-0.24, 0.915, 0],
  [0.092, 0.92, 0], [0.097, 0.495, 0.012], [0.1, 0.085, -0.01],
  [-0.092, 0.92, 0], [-0.097, 0.495, 0.012], [-0.1, 0.085, -0.01],
];

/** Posição local de cada osso em relação ao pai. */
export function posicaoLocal(i: number): [number, number, number] {
  const p = PAI[i];
  if (p < 0) return JUNTA[i].slice() as [number, number, number];
  return [JUNTA[i][0] - JUNTA[p][0], JUNTA[i][1] - JUNTA[p][1], JUNTA[i][2] - JUNTA[p][2]];
}
