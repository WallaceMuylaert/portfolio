// Formas dos carros, vans e ônibus desenhadas por código (todas inventadas para o jogo).
//
// A lataria é uma "casca varrida": uma seção transversal (anel) calculada em cada posição ao
// longo do comprimento e ligada à seguinte por quadriláteros. O anel tem fundo, borda de
// baixo arredondada, lateral, ombro (a linha de cintura), lateral da cabine com vidro
// inclinado para dentro (tumblehome), quina do teto e teto abaulado. Onde não há cabine (capô,
// porta-malas) a altura da cabine é zero e o anel vira o capô. Cada quadrilátero é classificado
// (pintura, vidro, coluna preta, faixa...) e vai para a malha do material certo: um carro inteiro
// desenha com poucas chamadas. Os arcos das rodas saem do próprio fundo, que sobe em volta de
// cada roda. As malhas são montadas uma vez por modelo e compartilhadas entre os carros iguais.
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { centroRodaParada, type ModeloCarro } from './fisicaCarro.ts';

export type P2 = [number, number];
export type P3 = [number, number, number];
export type Cor3 = readonly [number, number, number];

/** cor sRGB para o espaço linear das cores de vértice */
export const linear = (hex: string): Cor3 => { const c = new Color(hex); return [c.r, c.g, c.b]; };
export const COR = {
  preto: linear('#121315'),
  grafite: linear('#26282c'),
  borracha: linear('#1b1c1e'),
  cinza: linear('#5d6066'),
  claro: linear('#c9ccd1'),
  placa: linear('#e9e9e4'),
  placaFaixa: linear('#1f3f8f'),
  ambar: linear('#d9871c'),
  re: linear('#e8e8e6'),
  forro: linear('#2a292d'),
};

// ------------------------------------------------------------------ montador de malhas

interface Dados { pos: number[]; cor: number[]; idx: number[]; solda: Map<string, number> }

/**
 * Junta triângulos por chave de material. Vértices na mesma posição (e mesma cor) dentro de um
 * mesmo "escopo" viram um só: a casca fica inteira (as normais ficam suaves e o amassado não
 * rasga), e peças de escopos diferentes não se grudam (caixas ficam com as faces retas).
 */
export class Malhas {
  private d = new Map<string, Dados>();
  private escopo = 0;
  /** começa um escopo novo de solda */
  novo() { this.escopo++; return this; }
  private de(ch: string) {
    let x = this.d.get(ch);
    if (!x) this.d.set(ch, (x = { pos: [], cor: [], idx: [], solda: new Map() }));
    return x;
  }
  v(ch: string, x: number, y: number, z: number, cor: Cor3 = COR.grafite): number {
    const d = this.de(ch);
    const k = `${this.escopo}|${Math.round(x * 1e4)}|${Math.round(y * 1e4)}|${Math.round(z * 1e4)}|${cor[0]},${cor[1]},${cor[2]}`;
    let i = d.solda.get(k);
    if (i !== undefined) return i;
    i = d.pos.length / 3;
    d.pos.push(x, y, z);
    d.cor.push(cor[0], cor[1], cor[2]);
    d.solda.set(k, i);
    return i;
  }
  tri(ch: string, a: number, b: number, c: number) {
    if (a === b || b === c || a === c) return; // degenerado (cabine de altura zero no capô)
    this.de(ch).idx.push(a, b, c);
  }
  quad(ch: string, a: number, b: number, c: number, d: number) { this.tri(ch, a, b, c); this.tri(ch, a, c, d); }
  tem(ch: string) { return (this.d.get(ch)?.idx.length ?? 0) > 0; }
  chaves() { return [...this.d.keys()].filter((k) => this.tem(k)); }
  /** geometria indexada da chave (com cor de vértice se pedido), normais suaves */
  geometria(ch: string, comCor: boolean): BufferGeometry | null {
    const d = this.d.get(ch);
    if (!d || !d.idx.length) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(d.pos), 3));
    if (comCor) g.setAttribute('color', new BufferAttribute(new Float32Array(d.cor), 3));
    const n = d.pos.length / 3;
    g.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(d.idx) : new Uint16Array(d.idx), 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------------ casca varrida

export type Classe = string | [string, Cor3] | null;
type Xf = (x: number, y: number, z: number) => P3;
const ident: Xf = (x, y, z) => [x, y, z];

/**
 * Varre anéis fechados ao longo de z. Cada anel vem no sentido anti-horário visto da frente
 * (de +z): assim as faces apontam para fora. `classe(k, zm, ym, xm)` diz o material do pedaço
 * entre o ponto k e o k+1 (null = não desenha). `tampas`: material da tampa de trás e da frente.
 */
export function varrer(M: Malhas, zs: number[], anel: (z: number) => P2[], classe: (k: number, zm: number, ym: number, xm: number) => Classe,
  tampas: [Classe, Classe], xf: Xf = ident) {
  M.novo();
  const aneis = zs.map((z) => anel(z));
  const n = aneis[0].length;
  // transformação espelhada (determinante negativo) inverte o sentido das faces
  const o = xf(0, 0, 0), ex = xf(1, 0, 0), ey = xf(0, 1, 0), ez = xf(0, 0, 1);
  const a1 = [ex[0] - o[0], ex[1] - o[1], ex[2] - o[2]], a2 = [ey[0] - o[0], ey[1] - o[1], ey[2] - o[2]], a3 = [ez[0] - o[0], ez[1] - o[1], ez[2] - o[2]];
  const inv = a1[0] * (a2[1] * a3[2] - a2[2] * a3[1]) - a1[1] * (a2[0] * a3[2] - a2[2] * a3[0]) + a1[2] * (a2[0] * a3[1] - a2[1] * a3[0]) < 0;
  const quad = (ch: string, a: number, b: number, c: number, d: number) => (inv ? M.quad(ch, a, d, c, b) : M.quad(ch, a, b, c, d));
  const tri = (ch: string, a: number, b: number, c: number) => (inv ? M.tri(ch, a, c, b) : M.tri(ch, a, b, c));
  const vert = (ch: string, cor: Cor3 | undefined, i: number, k: number) => {
    const [x, y] = aneis[i][k % n];
    return M.v(ch, ...xf(x, y, zs[i]), cor);
  };
  const separar = (c: Classe): [string, Cor3 | undefined] | null => (c === null ? null : typeof c === 'string' ? [c, undefined] : c);
  for (let i = 0; i + 1 < zs.length; i++) {
    for (let k = 0; k < n; k++) {
      const a = aneis[i][k], b = aneis[i][(k + 1) % n], c = aneis[i + 1][(k + 1) % n], d = aneis[i + 1][k];
      const xm = (a[0] + b[0] + c[0] + d[0]) / 4, ym = (a[1] + b[1] + c[1] + d[1]) / 4;
      const cl = separar(classe(k, (zs[i] + zs[i + 1]) / 2, ym, xm));
      if (!cl) continue;
      const [ch, cor] = cl;
      quad(ch, vert(ch, cor, i, k), vert(ch, cor, i, k + 1), vert(ch, cor, i + 1, k + 1), vert(ch, cor, i + 1, k));
    }
  }
  // tampas em leque a partir do centro do anel
  for (const [lado, i] of [[0, 0], [1, zs.length - 1]] as const) {
    const cl = separar(tampas[lado]);
    if (!cl) continue;
    const [ch, cor] = cl;
    const r = aneis[i];
    let cx = 0, cy = 0;
    for (const [x, y] of r) { cx += x; cy += y; }
    cx /= n; cy /= n;
    const c = M.v(ch, ...xf(cx, cy, zs[i]), cor);
    for (let k = 0; k < n; k++) {
      const a = vert(ch, cor, i, k), b = vert(ch, cor, i, k + 1);
      if (lado === 1) tri(ch, c, a, b); else tri(ch, c, b, a);
    }
  }
}

/** retângulo de cantos arredondados no sentido anti-horário, começando embaixo no meio */
export function retanguloRedondo(l: number, y0: number, y1: number, r: number, cantos = 2): P2[] {
  r = Math.max(0, Math.min(r, l * 0.98, (y1 - y0) / 2 * 0.98));
  const pts: P2[] = [[0, y0]];
  const arco = (cx: number, cy: number, a0: number) => { for (let j = 0; j <= cantos; j++) { const a = a0 + (j / cantos) * (Math.PI / 2); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arco(l - r, y0 + r, -Math.PI / 2);
  arco(l - r, y1 - r, 0);
  arco(-(l - r), y1 - r, Math.PI / 2);
  arco(-(l - r), y0 + r, Math.PI);
  return pts;
}

/**
 * Bloco de cantos arredondados (peças pequenas: retrovisor, luminoso, giroflex, para-choque).
 * Faz uma casca de seção arredondada de z0 a z1 com as pontas chanfradas.
 */
export function bloco(M: Malhas, ch: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 0.02, cor?: Cor3, xf: Xf = ident, chanfro = true) {
  const cx = (x0 + x1) / 2, l = (x1 - x0) / 2, c = chanfro ? Math.min(r, (z1 - z0) / 3) : 0;
  const zs = chanfro ? [z0, z0 + c, z1 - c, z1] : [z0, z1];
  const anel = (z: number): P2[] => {
    const e = chanfro && (z <= z0 + 1e-9 || z >= z1 - 1e-9) ? c * 0.9 : 0;
    return retanguloRedondo(l - e, y0 + e, y1 - e, r - e * 0.5, 1).map(([x, y]) => [x + cx, y] as P2);
  };
  varrer(M, zs, anel, () => (cor ? [ch, cor] : ch), [cor ? [ch, cor] : ch, cor ? [ch, cor] : ch], xf);
}

// ------------------------------------------------------------------ desenho de cada estilo

/** rótulos dos pedaços do anel (metade esquerda, de baixo para cima) */
export type Rotulo = 'fundo' | 'borda' | 'baixo' | 'faixa' | 'ombro' | 'lado' | 'quina' | 'topo';
const ROT_METADE: Rotulo[] = ['fundo', 'borda', 'borda', 'baixo', 'faixa', 'baixo', 'ombro', 'ombro', 'ombro', 'lado', 'quina', 'quina', 'topo', 'topo', 'topo'];
/** rótulo de cada pedaço do anel inteiro (30 pontos): esquerda subindo, depois a direita descendo */
export const ROTULOS: Rotulo[] = [...ROT_METADE, ...[...ROT_METADE].reverse()];

type Curva = (z: number) => number;
/** curva suave por pontos-chave (z, y), mistura de reta e "smoothstep" */
export const curva = (pts: [number, number][], suave = 0.6): Curva => {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  return (z) => {
    if (z <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) {
      if (z <= p[i][0]) {
        const [z0, y0] = p[i - 1], [z1, y1] = p[i];
        const t = (z - z0) / (z1 - z0 || 1), s = t * t * (3 - 2 * t);
        return y0 + (y1 - y0) * (t + (s - t) * suave);
      }
    }
    return p[p.length - 1][1];
  };
};
const em = (z: number, faixas: readonly (readonly [number, number])[]) => faixas.some(([a, b]) => z > Math.min(a, b) && z < Math.max(a, b));

export interface Forma {
  estilo: ModeloCarro['estilo'];
  /** meia largura, meio comprimento */
  W: number; L: number;
  /** centro da roda parada, raio, entre-eixos, chão, fundo da lataria, raio do arco da roda */
  yc: number; r: number; e: number; chao: number; fundo: number; Ra: number;
  /** raio do arredondado das pontas vistas de cima (frente, trás) */
  RcF: number; RcT: number;
  topo: Curva; cintura: Curva; base: Curva;
  /** raios da borda de baixo, do ombro e da quina do teto; degrau do ombro; tumblehome; abaulado */
  rb: number; rs: number; rr: number; ledge: number; tumble: number; ghRef: number; coroa: number;
  /** alturas da faixa da lateral (friso, faixa do táxi, faixa do ônibus) */
  faixa: [number, number];
  /** distância entre anéis e posições que precisam de anel (bordas de janelas e portas) */
  passo: number; extras: number[];
  /** material de cada pedaço da casca */
  classe: (rot: Rotulo, zm: number, ym: number, xm: number) => Classe;
  /** porta do motorista (esquerda): de zT até a dobradiça em zF; janela até zJ (onde começa a coluna B) */
  porta: { zT: number; zF: number; zJ: number } | null;
  /** onde a altura do chão até a saia (painel de baixo) começa */
  saia: number;
  /** saia e para-choques pintados (senão plástico preto) */
  saiaPintada: boolean;
}

/** meia largura no ponto z (as pontas arredondam vistas de cima) */
export function larguraEm(f: Forma, z: number) {
  const sF = Math.max(0, z - (f.L - f.RcF)), sT = Math.max(0, -z - (f.L - f.RcT));
  const a = sF > 0 ? f.RcF - Math.sqrt(Math.max(0, f.RcF * f.RcF - sF * sF)) : 0;
  const b = sT > 0 ? f.RcT - Math.sqrt(Math.max(0, f.RcT * f.RcT - sT * sT)) : 0;
  return f.W - a - b;
}

/** altura do fundo da lataria: sobe em arco em volta de cada roda */
export function fundoEm(f: Forma, z: number) {
  let y = f.base(z);
  for (const zw of [f.e, -f.e]) {
    const dz = z - zw;
    if (Math.abs(dz) < f.Ra) y = Math.max(y, f.yc + Math.sqrt(f.Ra * f.Ra - dz * dz));
  }
  return y;
}

/** altura do ombro (cintura ou capô) e altura da cabine no ponto z */
export function ombroEm(f: Forma, z: number) {
  const t = f.topo(z), c = f.cintura(z);
  const yS = Math.min(t, c);
  return { yS, gh: Math.max(0, t - yS) };
}

/** metade esquerda do anel (14 pontos, de baixo para cima), mais o ponto de baixo e o de cima no meio */
export function anelCorpo(f: Forma, z: number): P2[] {
  const W = larguraEm(f, z), yb = fundoEm(f, z);
  const { yS, gh } = ombroEm(f, z);
  // raios cabem na altura que sobra (em cima das rodas a lateral é baixa)
  const h = Math.max(0.01, yS - yb);
  let rb = f.rb, rs = f.rs;
  if (rb + rs > h * 0.95) { const k = (h * 0.95) / (rb + rs); rb *= k; rs *= k; }
  const c45 = Math.SQRT1_2;
  const lo = yb + rb, hi = yS - rs;
  const f0 = Math.min(hi, Math.max(lo, f.faixa[0])), f1 = Math.min(hi, Math.max(f0, f.faixa[1]));
  const wB = W - rs - f.ledge;
  const k = Math.min(1, gh / f.ghRef);
  const rrE = Math.min(f.rr, gh * 0.45);
  const wT = wB - f.tumble * k;
  const yTop = yS + gh;
  const xt = Math.max(0.05, wT - rrE);
  const meia: P2[] = [
    [W - rb, yb],
    [W - rb + rb * c45, yb + rb - rb * c45],
    [W, lo],
    [W, f0],
    [W, f1],
    [W, hi],
    [W - rs + rs * c45, hi + rs * c45],
    [W - rs, yS],
    [wB, yS],
    [wT, yTop - rrE],
    [xt + rrE * c45, yTop - rrE + rrE * c45],
    [xt, yTop],
  ];
  const coroa = (x: number) => yTop + f.coroa * (1 - (x / xt) ** 2);
  meia.push([xt * 0.62, coroa(xt * 0.62)], [xt * 0.28, coroa(xt * 0.28)]);
  const espelho = meia.map(([x, y]) => [-x, y] as P2).reverse();
  return [[0, yb], ...meia, [0, yTop + f.coroa], ...espelho];
}

/** anéis: passo uniforme, mais os das pontas arredondadas, dos arcos das rodas e das bordas pedidas */
export function estacoes(f: Forma, z0 = -f.L, z1 = f.L, passo = f.passo, extras = f.extras): number[] {
  const fixos: number[] = [z0, z1];
  for (const ex of extras) if (ex > z0 && ex < z1) fixos.push(ex);
  for (const a of [0, 0.35, 0.62, 0.85, 1]) {
    fixos.push(f.L - f.RcF + f.RcF * Math.sin((a * Math.PI) / 2));
    fixos.push(-(f.L - f.RcT + f.RcT * Math.sin((a * Math.PI) / 2)));
  }
  for (const zw of [f.e, -f.e]) for (const a of [-1, -0.75, -0.4, 0, 0.4, 0.75, 1]) fixos.push(zw + f.Ra * a);
  const todos = fixos.filter((z) => z >= z0 - 1e-9 && z <= z1 + 1e-9).sort((a, b) => a - b);
  // junta os muito perto
  const out: number[] = [];
  for (const z of todos) if (!out.length || z - out[out.length - 1] > 0.025) out.push(z);
  out[out.length - 1] = z1;
  // enche os vãos grandes
  const res: number[] = [out[0]];
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i], n = Math.ceil((b - a) / passo - 1e-6);
    for (let j = 1; j < n; j++) res.push(a + ((b - a) * j) / n);
    res.push(b);
  }
  return res;
}

/** faixa vertical reta da ponta (de frente ou de trás) entre z0 e z1: onde dá para colar farol e lanterna */
export function faixaDaPonta(f: Forma, frente: boolean, prof: number): [number, number] {
  let lo = -Infinity, hi = Infinity;
  prof = Math.max(0.05, Math.min(prof, f.L - f.e - f.Ra - 0.02));
  for (let i = 0; i <= 12; i++) {
    const z = (frente ? 1 : -1) * (f.L - (prof * i) / 12);
    const yb = fundoEm(f, z), { yS } = ombroEm(f, z);
    lo = Math.max(lo, yb + f.rb + 0.01);
    hi = Math.min(hi, yS - f.rs - 0.005);
  }
  return [lo, hi];
}

/**
 * Ponto do contorno das pontas visto de cima: `s` é o comprimento de arco a partir do meio
 * (x = 0), dando a volta no canto arredondado e seguindo pela lateral. Devolve x, z e a normal.
 */
export function contornoPonta(f: Forma, frente: boolean, s: number): { x: number; z: number; nx: number; nz: number } {
  const Rc = frente ? f.RcF : f.RcT, a = f.W - Rc, q = (Math.PI / 2) * Rc, sg = frente ? 1 : -1;
  let x: number, z: number, nx: number, nz: number;
  if (s <= a) { x = s; z = f.L; nx = 0; nz = 1; }
  else if (s <= a + q) { const t = (s - a) / Rc; x = a + Rc * Math.sin(t); z = f.L - Rc + Rc * Math.cos(t); nx = Math.sin(t); nz = Math.cos(t); }
  else { x = f.W; z = f.L - Rc - (s - a - q); nx = 1; nz = 0; }
  return { x, z: z * sg, nx, nz: nz * sg };
}

/**
 * Adesivo na ponta (farol, lanterna, grade, placa): um pedaço de superfície que acompanha o
 * contorno visto de cima, afastado `off` da lataria. De s0 a s1 (comprimento de arco a partir do
 * meio; negativo passa para o lado direito na parte reta), de y0 a y1; `incl` desloca o topo
 * para o lado (farol puxado). `lado` -1 espelha para a direita.
 */
export function adesivoPonta(M: Malhas, ch: string, f: Forma, frente: boolean, s0: number, s1: number, y0: number, y1: number,
  off: number, lado: 1 | -1 = 1, incl = 0, cor?: Cor3, ns = 4) {
  M.novo();
  // divisões: as pedidas na parte reta e pedaços curtos onde o adesivo dobra o canto arredondado
  // (a corda não pode afundar na lataria)
  const Rc = frente ? f.RcF : f.RcT, ca = f.W - Rc, cb = ca + (Math.PI / 2) * Rc;
  const corte = [s0, s1, ...[ca, cb].filter((c) => c > s0 && c < s1)].sort((x, y) => x - y);
  const fr: number[] = [0];
  for (let i = 0; i + 1 < corte.length; i++) {
    const a0 = corte[i], a1 = corte[i + 1], curvo = a1 > ca + 1e-6 && a0 < cb - 1e-6;
    const n = curvo ? Math.max(2, Math.ceil((a1 - a0) / 0.05)) : Math.max(1, Math.round((ns * (a1 - a0)) / (s1 - s0)));
    for (let j = 1; j <= n; j++) fr.push((a0 + ((a1 - a0) * j) / n - s0) / (s1 - s0));
  }
  ns = fr.length - 1;
  const p = (s: number, y: number): P3 => {
    const neg = s < 0;
    const c = contornoPonta(f, frente, Math.abs(s));
    const x = (neg ? -c.x : c.x) + (neg ? -c.nx : c.nx) * off;
    return [x * lado, y, c.z + c.nz * off];
  };
  const inverte = (frente ? 1 : -1) * lado < 0;
  const idx: number[][] = [];
  for (let j = 0; j <= 1; j++) {
    const y = j ? y1 : y0, d = j ? incl : 0, row: number[] = [];
    for (let i = 0; i <= ns; i++) row.push(M.v(ch, ...p(s0 + d + (s1 - s0) * fr[i], y), cor));
    idx.push(row);
  }
  for (let i = 0; i < ns; i++) {
    const a = idx[0][i], b = idx[0][i + 1], c = idx[1][i + 1], d = idx[1][i];
    if (inverte) M.quad(ch, a, d, c, b); else M.quad(ch, a, b, c, d);
  }
}

/** normal (no plano do anel) do ponto k, para fora */
function normalAnel(a: P2[], k: number): P2 {
  const n = a.length, p = a[(k - 1 + n) % n], q = a[(k + 1) % n];
  const tx = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(tx, ty) || 1;
  return [ty / l, -tx / l];
}

/**
 * Pedaço da casca afastado `off` para fora, entre z0 e z1, só dos pontos k0..k1 da metade
 * esquerda do anel (porta, friso). `classe` decide o material de cada quadrilátero.
 */
export function placaCasca(M: Malhas, f: Forma, z0: number, z1: number, k0: number, k1: number, off: number, classe: (k: number, zm: number) => Classe, n = 6, lado: 1 | -1 = 1, verso: Classe = null, espessura = 0.04) {
  M.novo();
  const zs: number[] = [];
  for (let i = 0; i <= n; i++) zs.push(z0 + ((z1 - z0) * i) / n);
  const aneis = zs.map((z) => anelCorpo(f, z));
  const pt = (i: number, k: number, d: number): P3 => {
    const a = aneis[i], [nx, ny] = normalAnel(a, k);
    return [(a[k][0] + nx * d) * lado, a[k][1] + ny * d, zs[i]];
  };
  const faz = (cl: Classe, d: number, dentro: boolean, k: number, i: number) => {
    if (cl === null) return;
    const [ch, cor] = typeof cl === 'string' ? [cl, undefined] : cl;
    const v = (ii: number, kk: number) => M.v(ch, ...pt(ii, kk, d), cor);
    const a = v(i, k), b = v(i, k + 1), c = v(i + 1, k + 1), e = v(i + 1, k);
    const inv = (lado < 0) !== dentro;
    if (inv) M.quad(ch, a, e, c, b); else M.quad(ch, a, b, c, e);
  };
  for (let i = 0; i < n; i++) for (let k = k0; k < k1; k++) faz(classe(k, (zs[i] + zs[i + 1]) / 2), off, false, k, i);
  // o lado de dentro (aparece com a porta aberta): outro escopo, senão as normais se anulam
  if (verso) { M.novo(); for (let i = 0; i < n; i++) for (let k = k0; k < k1; k++) faz(verso, off - espessura, true, k, i); }
}

/** friso fino (vinco de porta, linha do capô): tira estreita em volta do anel, nos pontos k0..k1 */
export function vinco(M: Malhas, ch: string, f: Forma, z: number, k0: number, k1: number, cor: Cor3, larg = 0.008, off = 0.003) {
  M.novo();
  const a0 = anelCorpo(f, z - larg / 2), a1 = anelCorpo(f, z + larg / 2);
  const pt = (a: P2[], k: number, zz: number): P3 => { const [nx, ny] = normalAnel(a, k); return [a[k][0] + nx * off, a[k][1] + ny * off, zz]; };
  for (let k = k0; k < k1; k++) {
    const a = M.v(ch, ...pt(a0, k, z - larg / 2), cor), b = M.v(ch, ...pt(a0, k + 1, z - larg / 2), cor);
    const c = M.v(ch, ...pt(a1, k + 1, z + larg / 2), cor), d = M.v(ch, ...pt(a1, k, z + larg / 2), cor);
    M.quad(ch, a, b, c, d);
  }
}

// ------------------------------------------------------------------ cada estilo

const VIDRO = 'vidro', FUNDO = 'vidroFundo', PINT = 'pintura', PLAST = 'plastico';

/** o desenho (proporções, janelas, portas) de cada estilo, a partir das medidas da física */
export function formaDe(m: ModeloCarro): Forma {
  const [W, my, L] = m.meio, r = m.rodaRaio, e = m.entreEixos;
  // fundo da lataria acima do centro da roda (a roda aparece inteira embaixo mesmo com a mola
  // afundada pelo peso; os pesados afundam mais)
  const yc = centroRodaParada(my), chao = yc - r, fundo = yc + (m.estilo === 'onibus' ? 0.44 : m.estilo === 'picape' || m.estilo === 'van' ? 0.42 : 0.37) * r;
  const base0 = { estilo: m.estilo, W, L, yc, r, e, chao, fundo, Ra: r + 0.05 };
  const baseCurva = (sobeF: number, sobeT: number, cF = 0.3, cT = 0.3) => curva([[-L, fundo + sobeT], [-L + cT, fundo], [L - cF, fundo], [L, fundo + sobeF]]);
  // embaixo é plástico escuro; o resto, pintura
  const comum = (rot: Rotulo): Classe => (rot === 'fundo' ? [PLAST, COR.grafite] : PINT);
  switch (m.estilo) {
    case 'hatch': {
      const zA = 0.51 * L, zP = 0.11 * L, zQ = -0.81 * L, zC = -0.94 * L, teto = 1.69 * my;
      const zB1 = -0.2 * L, zB0 = -0.25 * L, zQ1 = -0.27 * L, zQ0 = -0.55 * L;
      const porta = { zT: -0.225 * L, zF: 0.46 * L, zJ: zB1 };
      return {
        ...base0, RcF: 0.26, RcT: 0.2,
        topo: curva([[-L, 0.643 * my], [zC, 0.69 * my], [zQ, teto - 0.04], [-0.6 * L, teto - 0.005], [zP, teto], [zA, 0.6 * my], [L - 0.3, 0.476 * my], [L, 0.357 * my]]),
        cintura: curva([[-L, 0.714 * my], [0, 0.655 * my], [zA, 0.62 * my], [L, 0.595 * my]]),
        base: baseCurva(0.06, 0.07),
        rb: 0.035, rs: 0.07, rr: 0.09, ledge: 0.02, tumble: 0.13, ghRef: 0.3, coroa: 0.022,
        faixa: [-0.02 * my, 0.2 * my], passo: 0.21,
        extras: [zA, zP, zQ, zC, zB0, zB1, zQ0, zQ1, porta.zT, porta.zF],
        classe: (rot, zm, _ym, xm) => {
          if (rot === 'topo') return em(zm, [[zP, zA], [zC, zQ]]) ? VIDRO : PINT;
          if (rot === 'lado') {
            if (xm > 0 && em(zm, [[porta.zT, porta.zF]])) return null;
            if (em(zm, [[zB1, zA], [zQ0, zQ1]])) return VIDRO;
            if (em(zm, [[zB0, zB1]])) return [PLAST, COR.preto];
            return PINT;
          }
          return comum(rot);
        },
        porta, saia: chao + 0.17, saiaPintada: true,
      };
    }
    case 'picape': {
      const zA = 0.42 * L, zP = 0.18 * L, zQ = -0.092 * L, zC = -0.125 * L, zCab = -0.14 * L, teto = 1.69 * my, yCama = -0.036 * my;
      const zJ = -0.2 / 2.6 * L;
      const porta = { zT: zJ - 0.02, zF: 0.43 * L, zJ };
      return {
        ...base0, RcF: 0.24, RcT: 0.05,
        topo: curva([[-L, yCama], [zCab - 0.06, yCama], [zCab, 0.6 * my], [zC, 0.67 * my], [zQ, teto - 0.03], [zP, teto], [zA, 0.6 * my], [L - 0.4, 0.49 * my], [L, 0.36 * my]]),
        cintura: curva([[-L, 0.618 * my], [zCab, 0.618 * my], [zA, 0.6 * my], [L, 0.58 * my]]),
        base: baseCurva(0.08, 0.04, 0.3, 0.15),
        rb: 0.04, rs: 0.065, rr: 0.1, ledge: 0.015, tumble: 0.12, ghRef: 0.35, coroa: 0.02,
        faixa: [0.0, 0.18 * my], passo: 0.22,
        extras: [zA, zP, zQ, zC, zCab, zCab - 0.06, zJ, porta.zT, porta.zF],
        classe: (rot, zm, _ym, xm) => {
          if (rot === 'topo') return em(zm, [[zP, zA], [zC, zQ]]) ? VIDRO : PINT;
          if (rot === 'lado') {
            if (xm > 0 && em(zm, [[porta.zT, porta.zF]])) return null;
            return em(zm, [[zJ, zA]]) ? VIDRO : PINT;
          }
          return comum(rot);
        },
        porta, saia: chao + 0.26, saiaPintada: false,
      };
    }
    case 'van': {
      const zA = 0.93 * L, zP = 0.63 * L, teto = 1.295 * my;
      const janelas: [number, number][] = [[0.32, 1.3], [-0.72, 0.22], [-1.8, -0.82]].map(([a, b]) => [(a / 2.45) * L, (b / 2.45) * L]);
      const zJ = (1.42 / 2.45) * L, zJ0 = (1.3 / 2.45) * L;
      const porta = { zT: (zJ + zJ0) / 2, zF: (2.1 / 2.45) * L, zJ };
      return {
        ...base0, RcF: 0.3, RcT: 0.12,
        topo: curva([[-L, teto - 0.04], [-L + 0.12, teto], [zP, teto], [zA, 0.55 * my], [L, 0.42 * my]], 0.4),
        cintura: () => 0.47 * my,
        base: baseCurva(0.07, 0.07, 0.35, 0.3),
        rb: 0.045, rs: 0.05, rr: 0.14, ledge: 0.01, tumble: 0.07, ghRef: 0.6, coroa: 0.03,
        faixa: [-0.21 * my, -0.135 * my], passo: 0.24,
        extras: [zA, zP, zJ, zJ0, porta.zT, porta.zF, ...janelas.flat()],
        classe: (rot, zm, _ym, xm) => {
          if (rot === 'topo') return em(zm, [[zP, zA]]) ? VIDRO : PINT;
          if (rot === 'faixa') return [PLAST, COR.borracha];
          if (rot === 'lado') {
            if (xm > 0 && em(zm, [[porta.zT, porta.zF]])) return null;
            if (em(zm, [[zJ, L]])) return VIDRO;
            if (em(zm, janelas)) return FUNDO;
            if (zm > janelas[2][0]) return [PLAST, COR.preto];
            return PINT;
          }
          return comum(rot);
        },
        porta, saia: chao + 0.2, saiaPintada: true,
      };
    }
    case 'onibus': {
      const teto = my;
      // janelas iguais dos dois lados (colunas pretas entre elas); do lado direito, duas portas
      const janelas: [number, number][] = [];
      for (let z = 0.795 * L; z > -0.96 * L; z -= 1.55 / 5.6 * L) janelas.push([Math.max(-0.97 * L, z - 1.45 / 5.6 * L), z]);
      const zMot = 0.812 * L;
      const portas: [number, number][] = [[0.741 * L, 0.955 * L], [-0.116 * L, 0.098 * L]];
      const cint = 0.036 * my;
      const fo: Forma = {
        ...base0, RcF: 0.22, RcT: 0.2,
        topo: curva([[-L, teto - 0.07], [-L + 0.18, teto], [L - 0.18, teto], [L, teto - 0.07]]),
        cintura: () => cint,
        base: baseCurva(0.08, 0.08, 0.35, 0.35),
        rb: 0.05, rs: 0.04, rr: 0.22, ledge: 0, tumble: 0.05, ghRef: 1, coroa: 0.02,
        faixa: [-0.36 * my, -0.23 * my], passo: 0.75,
        extras: [zMot, ...janelas.flat(), ...portas.flat()],
        classe: (rot, zm, ym, xm) => {
          if (xm < 0 && em(zm, portas) && rot !== 'fundo' && rot !== 'quina' && rot !== 'topo' && ym > fundoEm(fo, zm) + 0.08) return FUNDO;
          if (rot === 'faixa') return 'faixa';
          if (rot === 'lado') {
            if (xm > 0 && zm > zMot) return VIDRO;
            if (em(zm, janelas)) return FUNDO;
            return zm > janelas[janelas.length - 1][0] ? [PLAST, COR.preto] : PINT;
          }
          return comum(rot);
        },
        porta: null, saia: chao + 0.3, saiaPintada: false,
      };
      return fo;
    }
    default: { // sedã, táxi (e a viatura, que é um sedã)
      const zA = 0.5 * L, zP = 0.15 * L, zQ = -0.33 * L, zC = -0.63 * L, teto = 1.625 * my;
      const zB1 = -0.02 / 2.3 * L, zB0 = -0.14 / 2.3 * L, zCg = -0.42 * L;
      const porta = { zT: (zB0 + zB1) / 2, zF: 0.435 * L, zJ: zB1 };
      const faixaTaxi = m.estilo === 'taxi';
      return {
        ...base0, RcF: 0.3, RcT: 0.24,
        topo: curva([[-L, 0.59 * my], [-L + 0.25, 0.655 * my], [zC, 0.67 * my], [zQ, teto - 0.015], [zP, teto], [zA, 0.614 * my], [L - 0.3, 0.48 * my], [L, 0.36 * my]]),
        cintura: curva([[-L, 0.68 * my], [0, 0.648 * my], [zA, 0.614 * my], [L, 0.59 * my]]),
        base: baseCurva(0.06, 0.07),
        rb: 0.035, rs: 0.075, rr: 0.1, ledge: 0.02, tumble: 0.14, ghRef: 0.32, coroa: 0.025,
        faixa: [-0.07 * my, 0.23 * my], passo: 0.22,
        extras: [zA, zP, zQ, zC, zB0, zB1, zCg, porta.zT, porta.zF],
        classe: (rot, zm, _ym, xm) => {
          if (rot === 'topo') return em(zm, [[zP, zA], [zC, zQ]]) ? VIDRO : PINT;
          if (rot === 'faixa' && faixaTaxi) return 'faixa';
          if (rot === 'lado') {
            if (xm > 0 && em(zm, [[porta.zT, porta.zF]])) return null;
            if (em(zm, [[zB1, zA], [zCg, zB0]])) return VIDRO;
            if (em(zm, [[zB0, zB1]])) return [PLAST, COR.preto];
            return PINT;
          }
          return comum(rot);
        },
        porta, saia: chao + 0.17, saiaPintada: true,
      };
    }
  }
}

// ------------------------------------------------------------------ o modelo inteiro

export interface PecasForma {
  forma: Forma;
  /** malhas da lataria por chave de material (no espaço da carroceria) */
  geos: Map<string, BufferGeometry>;
  /** saias e para-choques de baixo (ficam num grupo à parte, abaixo do fundo da lataria) */
  chassi: Map<string, BufferGeometry>;
  /** porta do motorista: dobradiça e malhas relativas a ela; maçaneta no espaço da porta */
  porta: { dobradica: P3; geos: Map<string, BufferGeometry>; macaneta: P3 } | null;
  /** cor da faixa (táxi, ônibus) */
  corFaixa: string | null;
}

const COM_COR = new Set(['pintura', 'faixa', 'plastico', 'chassiPintura', 'chassiPlastico', 'portaChapa', 'portaFaixa', 'portaPlastico']);

/** monta todas as malhas de um modelo de carro, van ou ônibus */
export function montarForma(m: ModeloCarro): PecasForma {
  const f = formaDe(m);
  const M = new Malhas();
  const { W, L } = f;
  // --- lataria
  const zs = estacoes(f);
  varrer(M, zs, (z) => anelCorpo(f, z), (k, zm, ym, xm) => f.classe(ROTULOS[k], zm, ym, xm), [PINT, PINT]);
  detalhes(M, f, m);
  const geos = new Map<string, BufferGeometry>();
  for (const ch of M.chaves()) { const g = M.geometria(ch, COM_COR.has(ch)); if (g) geos.set(ch, g); }
  // --- saias e para-choques (abaixo do fundo da lataria, entre e fora das rodas)
  const C = new Malhas();
  const saiaPint = f.saiaPintada ? 'chassiPintura' : 'chassiPlastico';
  // as pontas dos para-choques ficam 6 mm à frente da tampa da lataria (senão as duas brigam na tela)
  const trechos: [number, number, number][] = [[-L - 0.006, -f.e - f.Ra, 1.5], [-f.e + f.Ra, f.e - f.Ra, 3], [f.e + f.Ra, L + 0.006, 1.5]];
  const saiaCl: Classe = saiaPint === 'chassiPlastico' ? ['chassiPlastico', COR.borracha] : saiaPint;
  const baseSaia = (z: number) => f.saia + (z > L - 0.5 ? (z - (L - 0.5)) * 0.08 : 0);
  for (const [z0, z1, k] of trechos) {
    if (z1 - z0 < 0.05) continue;
    const zz = estacoes(f, z0, z1, f.passo * k, []);
    const anel = (z: number): P2[] => retanguloRedondo(larguraEm(f, z) + 0.004, baseSaia(z), fundoEm(f, z) + 0.035, 0.04, 1);
    // a borda de baixo é um lábio de plástico preto; o resto acompanha a lataria
    varrer(C, zz, anel, (_k, zm, ym) => (ym < baseSaia(zm) + 0.03 ? ['chassiPlastico', COR.borracha] : saiaCl), [saiaCl, saiaCl]);
  }
  // placa da frente e entrada de ar no para-choque; escapamento atrás
  const [pl0, pl1] = [f.saia + 0.03, fundoEm(f, L) + 0.03];
  const yPl = Math.max(pl0 + 0.08, (pl0 + pl1) / 2);
  adesivoPonta(C, 'chassiPlastico', f, true, -0.25, 0.25, yPl - 0.03, yPl + 0.05, 0.013, 1, 0, COR.preto, 1);
  placa(C, 'chassiPlastico', f, true, yPl - 0.065, 0.018);
  if (f.estilo !== 'onibus') bloco(C, 'chassiPlastico', W * 0.45, W * 0.45 + 0.07, f.saia + 0.02, f.saia + 0.08, -L - 0.03, -L + 0.2, 0.025, COR.cinza, ident, false);
  const chassi = new Map<string, BufferGeometry>();
  for (const ch of C.chaves()) { const g = C.geometria(ch, true); if (g) chassi.set(ch, g); }
  // --- porta do motorista
  let porta: PecasForma['porta'] = null;
  if (f.porta) {
    const { zT, zF, zJ } = f.porta;
    const P = new Malhas();
    const classe = (k: number, zm: number): Classe => {
      const rot = ROTULOS[k];
      if (rot === 'lado') return zm > zJ ? 'portaJanela' : ['portaPlastico', COR.preto];
      if (rot === 'faixa' && f.estilo === 'taxi') return 'portaFaixa';
      return 'portaChapa';
    };
    placaCasca(P, f, zT, zF, 2, 10, 0.004, classe, 6, 1, null);
    // lado de dentro: forro (aparece com a porta aberta)
    placaCasca(P, f, zT, zF, 2, 9, 0.004, () => null, 6, 1, ['portaPlastico', COR.forro], 0.05);
    // maçaneta
    const zm = zT + 0.14, { yS } = ombroEm(f, zm), ym = yS - 0.1, xm = larguraEm(f, zm);
    bloco(P, 'portaPlastico', xm, xm + 0.025, ym - 0.018, ym + 0.018, zm - 0.08, zm + 0.08, 0.012, COR.cinza);
    const dob: P3 = [larguraEm(f, zF) + 0.004, 0, zF];
    const pg = new Map<string, BufferGeometry>();
    for (const ch of P.chaves()) { const g = P.geometria(ch, COM_COR.has(ch)); if (g) { g.translate(-dob[0], -dob[1], -dob[2]); pg.set(ch, g); } }
    porta = { dobradica: dob, geos: pg, macaneta: [xm + 0.03 - dob[0], ym, zm - dob[2]] };
  }
  const corFaixa = f.estilo === 'taxi' ? '#1f4fa3' : f.estilo === 'onibus' ? '#f0efe9' : null;
  return { forma: f, geos, chassi, porta, corFaixa };
}

/** placa em branco (sem letras): fundo claro e a faixa azul de cima */
function placa(M: Malhas, ch: string, f: Forma, frente: boolean, y0: number, off: number) {
  adesivoPonta(M, ch, f, frente, -0.215, 0.215, y0 - 0.01, y0 + 0.14, off - 0.003, 1, 0, COR.preto, 1);
  adesivoPonta(M, ch, f, frente, -0.2, 0.2, y0, y0 + 0.1, off, 1, 0, COR.placa, 1);
  adesivoPonta(M, ch, f, frente, -0.2, 0.2, y0 + 0.1, y0 + 0.13, off, 1, 0, COR.placaFaixa, 1);
}

/** faróis, lanternas, grade, placas, retrovisores, frisos e o que é só de cada estilo */
function detalhes(M: Malhas, f: Forma, m: ModeloCarro) {
  const { W, L, estilo } = f;
  const [fr0, fr1] = faixaDaPonta(f, true, f.RcF + 0.2);
  const [tr0, tr1] = faixaDaPonta(f, false, f.RcT + 0.15);
  const hF = fr1 - fr0, hT = tr1 - tr0;
  const frF = (a: number) => fr0 + hF * a, frT = (a: number) => tr0 + hT * a;
  const cantoF = W - f.RcF + (Math.PI / 2) * f.RcF, cantoT = W - f.RcT + (Math.PI / 2) * f.RcT;
  const alto = estilo === 'van' || estilo === 'onibus';
  for (const lado of [1, -1] as const) {
    // faróis: caixa escura com a lente acesa por dentro
    if (estilo === 'onibus') {
      adesivoPonta(M, PLAST, f, true, W * 0.55, cantoF - 0.05, frF(0.08), frF(0.24), 0.006, lado, 0, COR.preto);
      adesivoPonta(M, 'farol', f, true, W * 0.58, cantoF - 0.08, frF(0.1), frF(0.22), 0.01, lado);
    } else if (alto) {
      adesivoPonta(M, PLAST, f, true, W * 0.52, cantoF - 0.02, frF(0.58), frF(0.86), 0.006, lado, 0, COR.preto);
      adesivoPonta(M, 'farol', f, true, W * 0.55, cantoF - 0.05, frF(0.61), frF(0.83), 0.01, lado);
    } else {
      const lateral = f.L - f.RcF - (f.e + f.Ra) - 0.04;
      const s0 = W * (estilo === 'picape' ? 0.5 : 0.4), s1 = cantoF + Math.max(-0.05, Math.min(estilo === 'picape' ? 0.0 : 0.06, lateral));
      adesivoPonta(M, PLAST, f, true, s0 - 0.015, s1 + 0.01, frF(0.3), frF(0.98), 0.006, lado, 0.05, COR.preto);
      adesivoPonta(M, 'farol', f, true, s0, s1, frF(0.36), frF(0.92), 0.01, lado, 0.05);
      // pisca âmbar no canto
      adesivoPonta(M, PLAST, f, true, s1 - 0.09, s1 - 0.01, frF(0.38), frF(0.55), 0.013, lado, 0.02, COR.ambar, 2);
    }
    // lanternas (a parte de dentro é a luz de ré, clara)
    if (estilo === 'picape') {
      bloco(M, 'lanterna', lado > 0 ? W - 0.055 : -W + 0.005, lado > 0 ? W - 0.005 : -W + 0.055, 0.0, 0.3, -L - 0.012, -L + 0.03, 0.01, undefined, ident, false);
    } else if (alto) {
      adesivoPonta(M, PLAST, f, false, W - f.RcT - 0.14, cantoT - 0.02, frT(0.12), frT(0.85), 0.006, lado, 0, COR.preto);
      adesivoPonta(M, 'lanterna', f, false, W - f.RcT - 0.12, cantoT - 0.04, frT(0.3), frT(0.82), 0.01, lado);
      adesivoPonta(M, PLAST, f, false, W - f.RcT - 0.12, cantoT - 0.04, frT(0.15), frT(0.29), 0.01, lado, 0, COR.re);
    } else {
      const s0 = W * (estilo === 'hatch' ? 0.58 : 0.48), s1 = cantoT + 0.08;
      adesivoPonta(M, PLAST, f, false, s0 - 0.015, s1 + 0.01, frT(estilo === 'hatch' ? 0.2 : 0.38), frT(0.98), 0.006, lado, 0, COR.preto);
      adesivoPonta(M, 'lanterna', f, false, s0 + 0.05, s1, frT(estilo === 'hatch' ? 0.24 : 0.42), frT(0.94), 0.01, lado);
      adesivoPonta(M, PLAST, f, false, s0, s0 + 0.045, frT(estilo === 'hatch' ? 0.24 : 0.42), frT(0.94), 0.01, lado, 0, COR.re, 1);
    }
    // retrovisor (pé e concha)
    if (estilo === 'onibus') {
      bloco(M, PLAST, 0, 0.04, 0, 0.04, -0.03, 0.2, 0.01, COR.preto, (x, y, z) => [lado * (W + 0.02 + z), 1.0 * f.topo(L) - 0.15 + y, L - 0.25 + x], false);
      bloco(M, PLAST, W + 0.2, W + 0.27, f.topo(L) - 0.55, f.topo(L) - 0.12, L - 0.3, L - 0.18, 0.02, COR.preto, (x, y, z) => [lado * x, y, z]);
    } else {
      const zr = (estilo === 'van' ? 0.88 : 0.42) * L + (estilo === 'hatch' ? 0.04 : 0) - (estilo === 'picape' ? -0.03 * L : 0);
      const { yS } = ombroEm(f, zr), w = larguraEm(f, zr) - f.rs;
      bloco(M, PLAST, w - 0.02, w + 0.1, yS - 0.02, yS + 0.03, zr - 0.08, zr + 0.02, 0.01, COR.preto, (x, y, z) => [lado * x, y, z], false);
      bloco(M, PLAST, w + 0.06, w + 0.2, yS + 0.02, yS + 0.13, zr - 0.06, zr + 0.02, 0.025, COR.preto, (x, y, z) => [lado * x, y, z]);
    }
  }
  // grade do radiador (e barra cromada nos que têm)
  if (estilo === 'onibus') {
    adesivoPonta(M, PLAST, f, true, -W * 0.38, W * 0.38, frF(0.06), frF(0.2), 0.006, 1, 0, COR.preto, 2);
  } else if (alto) {
    adesivoPonta(M, PLAST, f, true, -W * 0.45, W * 0.45, frF(0.62), frF(0.82), 0.006, 1, 0, COR.preto, 2);
  } else {
    const sg = W * (estilo === 'picape' ? 0.46 : 0.34);
    adesivoPonta(M, PLAST, f, true, -sg, sg, frF(estilo === 'picape' ? 0.2 : 0.1), frF(estilo === 'picape' ? 0.95 : 0.62), 0.006, 1, 0, COR.preto, 2);
    if (estilo === 'seda' || estilo === 'taxi' || estilo === 'picape') adesivoPonta(M, 'cromo', f, true, -sg, sg, frF(estilo === 'picape' ? 0.55 : 0.52), frF(estilo === 'picape' ? 0.63 : 0.6), 0.01, 1, 0, undefined, 2);
  }
  // placa de trás
  if (estilo === 'picape') {
    bloco(M, PLAST, -0.2, 0.2, 0.05, 0.18, -L - 0.014, -L - 0.004, 0.005, COR.placa);
  } else {
    placa(M, PLAST, f, false, frT(alto ? 0.02 : 0.08), 0.008);
  }
  // janelas de trás e para-brisa do ônibus (a ponta reta é a tampa da casca)
  if (estilo === 'onibus') {
    const yv0 = -0.36 * f.topo(0), yv1 = f.topo(L) - f.rr - 0.08;
    vidroPonta(M, VIDRO, f, true, yv0, yv1, 0.85);
    adesivoPonta(M, 'sinalAmbar', f, true, -W * 0.55, W * 0.55, yv1 + 0.04, yv1 + 0.17, 0.008, 1, 0, undefined, 2);
    adesivoPonta(M, PLAST, f, true, -W * 0.58, W * 0.58, yv1 + 0.02, yv1 + 0.19, 0.005, 1, 0, COR.preto, 2);
    vidroPonta(M, FUNDO, f, false, 0.42 * f.topo(0), yv1 - 0.05, 0.62);
    adesivoPonta(M, PLAST, f, false, -W * 0.5, W * 0.5, frT(0.15), frT(0.5), 0.006, 1, 0, COR.grafite, 2);
    // ar-condicionado no teto
    bloco(M, PLAST, -0.65, 0.65, f.topo(0) + f.coroa - 0.02, f.topo(0) + 0.2, 0.05 * L, 0.42 * L, 0.06, COR.claro);
  }
  if (estilo === 'van') vidroPonta(M, FUNDO, f, false, f.cintura(0) + 0.06, f.topo(0) - f.rr - 0.05, 0.6);
  // frisos: vãos das portas, capô e tampa do porta-malas
  const vz = (z: number) => vinco(M, PLAST, f, z, 2, 8, COR.preto);
  const vzAmbos = (z: number) => { vz(z); vinco(M, PLAST, f, z, 22, 28, COR.preto); };
  const ofs = (a: number) => a * L;
  switch (estilo) {
    case 'seda': case 'taxi': vzAmbos(ofs(0.435)); vzAmbos(f.porta!.zT); vzAmbos(ofs(-0.43)); vinco(M, PLAST, f, ofs(0.53), 7, 23, COR.preto); vinco(M, PLAST, f, ofs(-0.66), 7, 23, COR.preto); break;
    case 'hatch': vzAmbos(ofs(0.46)); vzAmbos(f.porta!.zT); vinco(M, PLAST, f, ofs(0.55), 7, 23, COR.preto); break;
    case 'picape': vzAmbos(f.porta!.zF); vzAmbos(f.porta!.zT); vinco(M, PLAST, f, ofs(0.45), 7, 23, COR.preto); break;
    case 'van': vzAmbos(f.porta!.zF); vzAmbos(f.porta!.zT); vinco(M, PLAST, f, ofs(0.22 / 2.45), 22, 28, COR.preto); vinco(M, PLAST, f, ofs(1.3 / 2.45), 22, 28, COR.preto); break;
    case 'onibus': for (const z of [0.741, 0.848, 0.955, -0.116, -0.009, 0.098]) vinco(M, PLAST, f, z * L, 20, 28, COR.preto, 0.03); break;
  }
  // cromado na linha da cintura (sedã e táxi)
  if (estilo === 'seda' || estilo === 'taxi') {
    for (const lado of [1, -1] as const) cromoCintura(M, f, -0.42 * L, 0.5 * L, lado);
  }
  // limpadores de para-brisa
  if (estilo !== 'onibus') {
    const zl = estilo === 'van' ? 0.93 * L : estilo === 'picape' ? 0.42 * L : estilo === 'hatch' ? 0.51 * L : 0.5 * L;
    const { yS } = ombroEm(f, zl);
    for (const x of [0.1, -0.45]) bloco(M, PLAST, x * W, x * W + 0.5 * W, yS + 0.01, yS + 0.03, zl - 0.09, zl - 0.06, 0.008, COR.preto, ident, false);
  }
  // estilo próprio
  const policia = /pol[ií]cia|viatura/i.test(m.tipo) || m.nome === 'Patrulha';
  if (estilo === 'taxi') {
    // luminoso no teto, sem letras
    const zs = -0.08 * L, y0 = f.topo(zs) + f.coroa - 0.012;
    bloco(M, PLAST, -0.3, 0.3, y0, y0 + 0.03, zs - 0.11, zs + 0.11, 0.01, COR.preto);
    bloco(M, 'sinalBranco', -0.27, 0.27, y0 + 0.025, y0 + 0.15, zs - 0.09, zs + 0.09, 0.03);
  }
  if (policia) {
    // barra de luzes: vermelho à esquerda, azul à direita (cobre a caixa simples do main.ts)
    const zs = -0.08 * L, y0 = 0.6 * (m.meio[1]) + 0.95 * m.meio[1] + 0.1 - 0.064;
    bloco(M, PLAST, -0.58, 0.58, y0, y0 + 0.04, zs - 0.145, zs + 0.145, 0.012, COR.preto);
    bloco(M, PLAST, -0.035, 0.035, y0 + 0.03, y0 + 0.135, zs - 0.14, zs + 0.14, 0.01, COR.preto);
    bloco(M, 'sinalVermelho', 0.03, 0.58, y0 + 0.03, y0 + 0.135, zs - 0.14, zs + 0.14, 0.012);
    bloco(M, 'sinalAzul', -0.58, -0.03, y0 + 0.03, y0 + 0.135, zs - 0.14, zs + 0.14, 0.012);
  }
  if (estilo === 'picape') {
    // caçamba aberta: laterais e tampa na cor do carro, assoalho com protetor preto
    const yCama = f.topo(-L), topoCama = f.cintura(-L) + 0.01, zCab = -0.14 * L - 0.06;
    for (const lado of [1, -1] as const) {
      bloco(M, PINT, W - 0.055, W - 0.002, yCama - 0.03, topoCama, -L + 0.005, zCab + 0.02, 0.018, undefined, (x, y, z) => [lado * x, y, z]);
    }
    bloco(M, PINT, -W + 0.05, W - 0.05, yCama - 0.03, topoCama - 0.005, -L - 0.004, -L + 0.045, 0.015);
    bloco(M, PLAST, -W + 0.055, W - 0.055, yCama - 0.02, yCama + 0.008, -L + 0.045, zCab, 0.005, COR.borracha, ident, false);
  }
  if (estilo === 'hatch') {
    // aerofólio pequeno no fim do teto
    const z0 = -0.81 * L, y = f.topo(z0 + 0.06) + f.coroa * 0.5;
    bloco(M, PINT, -W * 0.72, W * 0.72, y - 0.03, y + 0.015, z0 - 0.05, z0 + 0.12, 0.02);
  }
}

/** vidro chapado numa ponta reta (para-brisa do ônibus, vidro de trás da van e do ônibus) */
function vidroPonta(M: Malhas, ch: string, f: Forma, frente: boolean, y0: number, y1: number, fr: number) {
  const a = (frente ? f.W - f.RcF : f.W - f.RcT) * fr;
  adesivoPonta(M, PLAST, f, frente, -a - 0.03, a + 0.03, y0 - 0.03, y1 + 0.03, 0.004, 1, 0, COR.preto, 2);
  adesivoPonta(M, ch, f, frente, -a, a, y0, y1, 0.008, 1, 0, undefined, 2);
}

/** filete cromado na base das janelas */
function cromoCintura(M: Malhas, f: Forma, z0: number, z1: number, lado: 1 | -1) {
  M.novo();
  const n = 10, pts: [P3, P3][] = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n, a = anelCorpo(f, z), p = a[9];
    pts.push([[lado * (p[0] + 0.006), p[1] + 0.004, z], [lado * (p[0] + 0.004), p[1] + 0.022, z]]);
  }
  for (let i = 0; i < n; i++) {
    const a = M.v('cromo', ...pts[i][0]), b = M.v('cromo', ...pts[i + 1][0]), c = M.v('cromo', ...pts[i + 1][1]), d = M.v('cromo', ...pts[i][1]);
    if (lado > 0) M.quad('cromo', a, d, c, b); else M.quad('cromo', a, b, c, d);
  }
}

// ------------------------------------------------------------------ rodas

/** u do atlas da roda (colunas): flanco, banda de rodagem, aro, fundo do aro, calota */
export const U_RODA = { flanco: 0.06, flancoLetra: 0.15, banda0: 0.27, banda1: 0.48, aro: 0.6, fundoAro: 0.8, calota: 0.93 };
/** quantas vezes o desenho da banda se repete numa volta */
export const VOLTAS_BANDA = 18;

/**
 * Roda de carro (pneu com banda e flanco, aro de raios e calota) numa só malha com o atlas de
 * textura: uma chamada de desenho por roda. Eixo em x; a face de fora aponta para +x (`lado` -1
 * espelha para a direita). `simetrica`: aro dos dois lados (moto).
 */
export function geometriaRoda(r: number, largura: number, lado: 1 | -1, simetrica = false, nRaios = 5): BufferGeometry {
  const N = 16, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const hw = largura / 2, rimR = r * (simetrica ? 0.72 : 0.64);
  const sx = (x: number) => x * lado;
  /** torno: perfil (a = eixo, ρ = raio, u) girado em volta do eixo x */
  const torno = (perfil: [number, number, number][], repV: number, nSeg = N) => {
    const base = pos.length / 3;
    // normais do perfil por diferença (no plano a-ρ)
    const nrm = perfil.map((_, i) => {
      const p = perfil[Math.max(0, i - 1)], q = perfil[Math.min(perfil.length - 1, i + 1)];
      const ta = q[0] - p[0], tr = q[1] - p[1], l = Math.hypot(ta, tr) || 1;
      return [-tr / l, ta / l] as P2; // perfil indo de -a para +a por fora: normal para fora
    });
    for (let j = 0; j <= nSeg; j++) {
      const t = (j / nSeg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      perfil.forEach(([a, rho, u], i) => {
        pos.push(sx(a), rho * c, rho * s);
        const [na, nr] = nrm[i];
        nor.push(sx(na), nr * c, nr * s);
        uv.push(u, (j / nSeg) * repV);
      });
    }
    const np = perfil.length;
    for (let j = 0; j < nSeg; j++) for (let i = 0; i + 1 < np; i++) {
      const a = base + j * np + i, b = base + j * np + i + 1, c = base + (j + 1) * np + i + 1, d = base + (j + 1) * np + i;
      if (lado > 0) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d);
    }
  };
  // pneu: do talão de dentro, por cima da banda, até o talão de fora
  const { flanco, flancoLetra, banda0, banda1 } = U_RODA;
  torno([
    [-hw + 0.012, rimR, flanco], [-hw, r - 0.05, flancoLetra], [-hw + 0.025, r - 0.006, banda0],
    [0, r, (banda0 + banda1) / 2],
    [hw - 0.025, r - 0.006, banda1], [hw, r - 0.05, flancoLetra], [hw - 0.012, rimR, flanco],
  ], VOLTAS_BANDA);
  const faces: (1 | -1)[] = simetrica ? [1, -1] : [1];
  for (const fa of faces) {
    const lx = (a: number) => a * fa;
    // borda do aro e fundo escuro (vê-se entre os raios)
    const perfilAro: [number, number, number][] = [[lx(hw - 0.012), rimR, U_RODA.aro], [lx(hw - 0.004), rimR * 0.9, U_RODA.aro], [lx(hw - 0.07), rimR * 0.82, U_RODA.fundoAro], [lx(hw - 0.07), 0.001, U_RODA.fundoAro]];
    if (fa < 0) perfilAro.reverse();
    torno(perfilAro, 1, 12);
    // raios: prismas do cubo até a borda, com a face da frente um pouco afastada
    for (let k = 0; k < nRaios; k++) {
      const t = (k / nRaios) * Math.PI * 2 + 0.3;
      const rr0 = rimR * 0.24, rr1 = rimR * 0.88, w0 = rimR * 0.2, w1 = rimR * 0.11;
      const a0 = lx(hw - 0.016), a1 = lx(hw - 0.055);
      const canto = (rho: number, w: number, a: number): P3 => {
        const c = Math.cos(t), s = Math.sin(t);
        return [sx(a), rho * c - w * s, rho * s + w * c];
      };
      const q = [canto(rr0, -w0 / 2, a0), canto(rr1, -w1 / 2, a0), canto(rr1, w1 / 2, a0), canto(rr0, w0 / 2, a0),
        canto(rr0, -w0 / 2, a1), canto(rr1, -w1 / 2, a1), canto(rr1, w1 / 2, a1), canto(rr0, w0 / 2, a1)];
      const quad = (ii: number[], n: P3) => {
        const b = pos.length / 3;
        for (const i of ii) { pos.push(...q[i]); nor.push(...n); uv.push(U_RODA.aro, 0.5); }
        // orientação pelo produto vetorial contra a normal pedida
        const [p0, p1, p2] = [q[ii[0]], q[ii[1]], q[ii[2]]];
        const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
        if (cx * n[0] + cy * n[1] + cz * n[2] > 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3); else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      };
      const c = Math.cos(t), s = Math.sin(t), fx = sx(fa);
      quad([0, 1, 2, 3], [fx, 0, 0]);
      quad([0, 1, 5, 4], [0, s, -c]);
      quad([3, 2, 6, 7], [0, -s, c]);
    }
    // calota
    const bc = pos.length / 3, ac = lx(hw - 0.01);
    pos.push(sx(ac), 0, 0); nor.push(sx(fa), 0, 0); uv.push(U_RODA.calota, 0.5);
    for (let j = 0; j <= 8; j++) {
      const t = (j / 8) * Math.PI * 2;
      pos.push(sx(lx(hw - 0.02)), rimR * 0.2 * Math.cos(t), rimR * 0.2 * Math.sin(t));
      nor.push(sx(fa) * 0.8, 0.6 * Math.cos(t), 0.6 * Math.sin(t)); uv.push(U_RODA.calota, 0.5);
    }
    for (let j = 0; j < 8; j++) { if (lado * fa > 0) idx.push(bc, bc + 1 + j, bc + 2 + j); else idx.push(bc, bc + 2 + j, bc + 1 + j); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
