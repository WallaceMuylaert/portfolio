// Espaço que cada veículo ocupa no chão, visto de cima: um retângulo girado (caixa orientada,
// "OBB"). Serve para três coisas: achar vaga livre antes de pôr um veículo no mundo, achar quem
// está na frente de quem no trânsito, e desgrudar dois veículos que acabaram um dentro do outro.
// Só contas (sem Rapier, sem Three.js): roda igual nos testes e no jogo.

export interface Retangulo {
  x: number;
  z: number;
  /** para onde a frente aponta (rad, em volta do eixo y; 0 = +z) */
  rumo: number;
  /** meia largura e meio comprimento (m) */
  mx: number;
  mz: number;
}

export interface Sobreposicao {
  /** quanto um entra no outro pelo eixo mais raso (m); <= 0: separados (é a folga entre eles) */
  prof: number;
  /** direção (unitária) para empurrar `b` para fora de `a` */
  nx: number;
  nz: number;
}

/**
 * Teste dos eixos separadores (SAT) para dois retângulos: projeta os dois em cada um dos
 * 4 eixos (frente e lado de cada um); se em algum eixo as sombras não se tocam, estão separados.
 * A menor sobreposição diz por onde é mais curto desgrudar.
 */
export function sobreposicao(a: Retangulo, b: Retangulo): Sobreposicao {
  const dx = b.x - a.x, dz = b.z - a.z;
  const fa = [Math.sin(a.rumo), Math.cos(a.rumo)], fb = [Math.sin(b.rumo), Math.cos(b.rumo)];
  let prof = Infinity, nx = 1, nz = 0;
  for (const [ux, uz] of [fa, [fa[1], -fa[0]], fb, [fb[1], -fb[0]]]) {
    // raio da sombra de cada retângulo no eixo u: meio comprimento × |frente·u| + meia largura × |lado·u|
    const ra = a.mz * Math.abs(fa[0] * ux + fa[1] * uz) + a.mx * Math.abs(fa[1] * ux - fa[0] * uz);
    const rb = b.mz * Math.abs(fb[0] * ux + fb[1] * uz) + b.mx * Math.abs(fb[1] * ux - fb[0] * uz);
    const d = dx * ux + dz * uz;
    const p = ra + rb - Math.abs(d);
    if (p < prof) { prof = p; const s = d < 0 ? -1 : 1; nx = ux * s; nz = uz * s; }
  }
  return { prof, nx, nz };
}

/** raio do círculo que contém o retângulo (para descartar rápido quem está longe) */
export const raioDe = (r: Retangulo) => Math.hypot(r.mx, r.mz);

/** os dois retângulos se encostam (com `folga` metros de margem em volta de `a`)? */
export function encosta(a: Retangulo, b: Retangulo, folga = 0): boolean {
  const lim = raioDe(a) + raioDe(b) + folga;
  if (Math.abs(a.x - b.x) > lim || Math.abs(a.z - b.z) > lim) return false;
  return sobreposicao({ ...a, mx: a.mx + folga, mz: a.mz + folga }, b).prof > 0;
}

/**
 * Onde `b` está em relação a `a`, no referencial de `a`: `frente` (m, ao longo do rumo de `a`,
 * de centro a centro) e `lado` (m, positivo à direita). Para o motorista saber quem está à frente.
 */
export function relativo(a: { x: number; z: number; rumo: number }, bx: number, bz: number) {
  const fx = Math.sin(a.rumo), fz = Math.cos(a.rumo);
  const rx = bx - a.x, rz = bz - a.z;
  return { frente: rx * fx + rz * fz, lado: rx * -fz + rz * fx };
}

/** meio comprimento de `b` visto ao longo da frente de `a` (quanto do corpo dele fica entre os centros) */
export function meioAoLongo(rumoA: number, b: Retangulo): number {
  const c = Math.cos(b.rumo - rumoA);
  return b.mz * Math.abs(c) + b.mx * Math.sqrt(Math.max(0, 1 - c * c));
}
