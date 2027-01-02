// Contas de geometria sem Three.js, para rodarem também nos testes e nos scripts.
import type { Ponto } from './tipos.ts';

const RAIO_TERRA = 6378137;

/** Converte latitude/longitude em metros num plano local em volta da origem (projeção equiretangular). */
export function projetar(origem: { lat: number; lon: number }, lat: number, lon: number): Ponto {
  const rad = Math.PI / 180;
  const x = (lon - origem.lon) * rad * RAIO_TERRA * Math.cos(origem.lat * rad);
  const z = -(lat - origem.lat) * rad * RAIO_TERRA;
  return [arred(x), arred(z)];
}

export const arred = (v: number) => Math.round(v * 100) / 100;

/** Área com sinal (positiva = sentido horário com z para baixo, como o mapa visto de cima). */
export function areaComSinal(p: Ponto[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] * p[i][1] - p[i][0] * p[j][1]);
  return a / 2;
}

export function pontoNoPoligono(x: number, z: number, p: Ponto[]): boolean {
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** Distância do ponto (x,z) ao segmento a-b. */
export function distSegmento(x: number, z: number, a: Ponto, b: Ponto): number {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz;
  let t = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
}

/** Simplifica uma linha (Douglas-Peucker), tirando pontos que mudam menos que a tolerância. */
export function simplificar(p: Ponto[], tol: number): Ponto[] {
  if (p.length < 3) return p.slice();
  const manter = new Uint8Array(p.length);
  manter[0] = manter[p.length - 1] = 1;
  const pilha: [number, number][] = [[0, p.length - 1]];
  while (pilha.length) {
    const [i, j] = pilha.pop()!;
    let maior = 0, k = -1;
    for (let m = i + 1; m < j; m++) {
      const d = distSegmento(p[m][0], p[m][1], p[i], p[j]);
      if (d > maior) { maior = d; k = m; }
    }
    if (k >= 0 && maior > tol) { manter[k] = 1; pilha.push([i, k], [k, j]); }
  }
  return p.filter((_, i) => manter[i]);
}

/** Desloca uma linha para o lado direito (de quem anda no sentido dos pontos) em d metros. */
export function deslocar(p: Ponto[], d: number): Ponto[] {
  const n = p.length;
  if (n < 2) return p.slice();
  const saida: Ponto[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[Math.min(n - 1, i + 1)];
    // normal à direita de cada trecho: (−dz, dx) com z para o sul
    const n1 = normalDireita(a, b), n2 = normalDireita(b, c);
    let nx = (i === 0 ? n2[0] : i === n - 1 ? n1[0] : n1[0] + n2[0]);
    let nz = (i === 0 ? n2[1] : i === n - 1 ? n1[1] : n1[1] + n2[1]);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l; nz /= l;
    // na quina, estica para manter a largura (limitado para não explodir em curvas fechadas)
    const cos = i === 0 || i === n - 1 ? 1 : Math.max(0.5, nx * n1[0] + nz * n1[1]);
    saida.push([b[0] + (nx * d) / cos, b[1] + (nz * d) / cos]);
  }
  return saida;
}

function normalDireita(a: Ponto, b: Ponto): Ponto {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l = Math.hypot(dx, dz) || 1;
  // olhando de cima com x para a direita e z para baixo, a direita de quem anda em (dx,dz) é (−dz, dx)
  return [-dz / l, dx / l];
}

export function comprimento(p: Ponto[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
}

/** Ponto e direção a uma distância s ao longo da linha. */
export function pontoNaLinha(p: Ponto[], s: number): { x: number; z: number; dx: number; dz: number } {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l || i === p.length - 1) {
      const t = l ? Math.max(0, Math.min(1, s / l)) : 0;
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (l || 1), dz: (b[1] - a[1]) / (l || 1) };
    }
    s -= l;
  }
  const u = p[p.length - 1];
  return { x: u[0], z: u[1], dx: 0, dz: 1 };
}
