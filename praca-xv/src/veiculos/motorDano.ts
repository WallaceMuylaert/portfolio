// Quanto o motor ainda entrega conforme o dano (0 a 1). Segue os avisos da tela:
// até 45% o carro anda quase normal; com fumaça branca perde força; com fumaça preta (75%)
// mal passa de 40 km/h e engasga; acima de 95% o motor pegou fogo e parou.
// Só números: a física (fisicaCarro.ts) aplica, os testes conferem.

/** [dano, fração da força, fração da velocidade máxima, teto em km/h] */
const CURVA: [number, number, number, number][] = [
  [0, 1, 1, Infinity],
  [0.45, 0.9, 0.85, Infinity],
  [0.75, 0.45, 0.45, 40],
  [0.95, 0.2, 0.2, 20],
];

export interface Desempenho { forca: number; velMax: number; falhando: boolean }

/** força e velocidade máxima (m/s) de um motor com este dano; `velMaxNova` é a do carro inteiro */
export function desempenho(dano: number, velMaxNova: number): Desempenho {
  if (dano > 0.95) return { forca: 0, velMax: 0, falhando: true };
  let i = 0;
  while (i < CURVA.length - 2 && dano > CURVA[i + 1][0]) i++;
  const [d0, f0, v0, t0] = CURVA[i], [d1, f1, v1, t1] = CURVA[i + 1];
  const k = Math.min(1, Math.max(0, (dano - d0) / (d1 - d0)));
  const forca = f0 + (f1 - f0) * k, frac = v0 + (v1 - v0) * k;
  // teto em km/h: só entra a partir da fumaça branca, descendo até o da fumaça preta
  const teto = !Number.isFinite(t0) ? (Number.isFinite(t1) ? (velMaxNova * 3.6) + (t1 - velMaxNova * 3.6) * k : Infinity) : t0 + (t1 - t0) * k;
  return { forca, velMax: Math.min(velMaxNova * frac, teto / 3.6), falhando: dano >= 0.75 };
}

/**
 * Engasgo do motor com fumaça preta: em parte do tempo a força some (o carro dá trancos).
 * `t` é o relógio do carro em segundos; devolve 0 (engasgou) ou 1.
 */
export function engasgo(dano: number, t: number): number {
  if (dano < 0.75) return 1;
  // pulsos irregulares: soma de dois senos fora de fase; quanto pior o motor, mais tempo apagado
  const s = Math.sin(t * 2.3) + Math.sin(t * 5.1 + 1.7);
  const corte = 1.2 - (dano - 0.75) * 4; // 1.2 (pouco) a 0.4 (muito)
  return s > corte ? 0 : 1;
}
