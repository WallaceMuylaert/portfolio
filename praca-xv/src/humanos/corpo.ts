// Gera a malha de um corpo humano por código, já com pesos de pele (skinning) para o esqueleto.
//
// Cada parte é um "loft": anéis elípticos ao longo de um osso, com o raio variando como
// o músculo de verdade (coxa grossa em cima, panturrilha, tornozelo fino...).
// Todas as variações (homem/mulher, magro/médio/robusto, cabelo curto/comprido) saem com
// a MESMA topologia (mesmos vértices e triângulos, só em outras posições). Assim um NPC
// troca de corpo só copiando posições, sem criar malha nova, e a cor por região vira
// roupa, pele e cabelo.
// Este arquivo não usa Three.js: devolve arrays tipados, testáveis no Node.
import { JUNTA, O, PAI } from './esqueleto.ts';

export const REGIAO = {
  PELE: 0, CABELO: 1, TRONCO: 2, MANGA: 3, ANTEBRACO: 4, MAO: 5, QUADRIL: 6, COXA: 7, CANELA: 8,
  SAPATO: 9, OLHO: 10, SOBRANCELHA: 11, CABELO_LONGO: 12, BOCA: 13,
} as const;

export interface FormaCorpo {
  feminino: boolean;
  /** 0 magro, 1 médio, 2 robusto */
  porte: 0 | 1 | 2;
  cabeloLongo: boolean;
}

export interface MalhaCorpo {
  posicao: Float32Array;
  indice: Uint16Array;
  ossos: Uint16Array; // 4 por vértice
  pesos: Float32Array; // 4 por vértice
  regiao: Uint8Array;
}

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** perfil: [t (0..1 ao longo), raio lateral, raio frente, raio trás] */
type Perfil = [number, number, number, number?][];
type Peso = [number, number][]; // [osso, peso]

class Construtor {
  pos: number[] = [];
  idx: number[] = [];
  ossos: number[] = [];
  pesos: number[] = [];
  reg: number[] = [];

  vertice(p: V3, pesos: Peso, regiao: number): number {
    const i = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    const ps = pesos.filter(([, w]) => w > 0.001).slice(0, 4);
    const soma = ps.reduce((s, [, w]) => s + w, 0) || 1;
    for (let k = 0; k < 4; k++) {
      this.ossos.push(ps[k]?.[0] ?? 0);
      this.pesos.push(ps[k] ? ps[k][1] / soma : 0);
    }
    this.reg.push(regiao);
    return i;
  }

  /** anel elíptico (superelipse) em volta de `c`, no plano de ex/ez */
  anel(c: V3, ex: V3, ez: V3, rx: number, rzFrente: number, rzTras: number, n: number, expoente: number, pesos: Peso, regiao: (s: number) => number): number {
    const inicio = this.pos.length / 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // superelipse: expoente > 2 deixa o anel mais "quadrado" (tronco), 2 é elipse
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / expoente);
      const sz = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / expoente);
      const rz = sz > 0 ? rzFrente : rzTras;
      this.vertice(add(c, add(mul(ex, rx * sx), mul(ez, rz * sz))), pesos, regiao(sa));
    }
    return inicio;
  }

  ligar(a: number, b: number, n: number) {
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      this.idx.push(a + k, b + k1, a + k1, a + k, b + k, b + k1);
    }
  }

  tampa(anel: number, n: number, polo: number, inverter: boolean) {
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      if (inverter) this.idx.push(anel + k, anel + k1, polo);
      else this.idx.push(anel + k, polo, anel + k1);
    }
  }

  /**
   * Tubo ao longo de uma linha (de `a` até `b`). `pesosEm(t)` diz quanto cada osso puxa
   * o anel naquele ponto, o que faz a pele dobrar suave nas juntas.
   */
  tubo(a: V3, b: V3, perfil: Perfil, n: number, pesosEm: (t: number) => Peso, regiaoEm: (t: number, s: number) => number, opcoes: { lateral?: V3; expoente?: number; tampaInicio?: number; tampaFim?: number; centroEm?: (t: number) => V3 } = {}) {
    const d = norm(sub(b, a));
    const lat = opcoes.lateral ?? [1, 0, 0];
    let ex = sub(lat, mul(d, dot(lat, d)));
    if (Math.hypot(...ex) < 1e-3) ex = [0, 0, 1];
    ex = norm(ex);
    const ez = cross(ex, d);
    const aneis: number[] = [];
    const comp = Math.hypot(...sub(b, a));
    for (const [t, rx, rf, rt] of perfil) {
      const c = opcoes.centroEm ? opcoes.centroEm(t) : add(a, mul(d, t * comp));
      aneis.push(this.anel(c, ex, ez, rx, rf, rt ?? rf, n, opcoes.expoente ?? 2, pesosEm(t), (s) => regiaoEm(t, s)));
    }
    for (let i = 1; i < aneis.length; i++) this.ligar(aneis[i - 1], aneis[i], n);
    if (opcoes.tampaInicio !== undefined) {
      const t0 = perfil[0][0];
      const c = opcoes.centroEm ? opcoes.centroEm(t0) : add(a, mul(d, t0 * comp));
      const polo = this.vertice(add(c, mul(d, -opcoes.tampaInicio)), pesosEm(t0), regiaoEm(t0, 0));
      this.tampa(aneis[0], n, polo, true);
    }
    if (opcoes.tampaFim !== undefined) {
      const t1 = perfil[perfil.length - 1][0];
      const c = opcoes.centroEm ? opcoes.centroEm(t1) : add(a, mul(d, t1 * comp));
      const polo = this.vertice(add(c, mul(d, opcoes.tampaFim)), pesosEm(t1), regiaoEm(t1, 0));
      this.tampa(aneis[aneis.length - 1], n, polo, false);
    }
    return aneis;
  }

  /** elipsoide (olho, orelha), preso a um osso só */
  elipsoide(c: V3, r: V3, osso: number, regiao: number, lat = 8, lon = 10) {
    const aneis: number[] = [];
    for (let i = 1; i < lat; i++) {
      const phi = (i / lat) * Math.PI - Math.PI / 2;
      const y = Math.sin(phi), rr = Math.cos(phi);
      aneis.push(this.anel([c[0], c[1] + y * r[1], c[2]], [1, 0, 0], [0, 0, 1], r[0] * rr, r[2] * rr, r[2] * rr, lon, 2, [[osso, 1]], () => regiao));
    }
    for (let i = 1; i < aneis.length; i++) this.ligar(aneis[i - 1], aneis[i], lon);
    const baixo = this.vertice([c[0], c[1] - r[1], c[2]], [[osso, 1]], regiao);
    const cima = this.vertice([c[0], c[1] + r[1], c[2]], [[osso, 1]], regiao);
    this.tampa(aneis[0], lon, baixo, true);
    this.tampa(aneis[aneis.length - 1], lon, cima, false);
  }
}

/** mistura de pesos entre o osso, o pai (no começo) e o filho (no fim) */
function pesosMembro(osso: number, filho: number | undefined, inicioMistura = 0.18, fimMistura = 0.85): (t: number) => Peso {
  const pai = PAI[osso];
  return (t) => {
    if (t < inicioMistura && pai >= 0) {
      const w = 0.5 + 0.5 * Math.max(0, t) / inicioMistura;
      return [[osso, w], [pai, 1 - w]];
    }
    if (t > fimMistura && filho !== undefined) {
      const w = Math.min(0.5, ((t - fimMistura) / (1 - fimMistura)) * 0.5);
      return [[osso, 1 - w], [filho, w]];
    }
    return [[osso, 1]];
  };
}

const J = (i: number) => JUNTA[i] as V3;

export function gerarCorpo(f: FormaCorpo): MalhaCorpo {
  const c = new Construtor();
  const largura = [0.9, 1, 1.13][f.porte] * (f.feminino ? 0.93 : 1);
  const barriga = f.porte === 2 ? 0.035 : f.porte === 1 ? 0.01 : 0;
  const quadril = f.feminino ? 1.12 : 1;
  const busto = f.feminino ? 0.028 : 0;
  const N_TRONCO = 20, N_MEMBRO = 12;

  // ---------- tronco: anéis em alturas fixas, com largura, frente e costas ----------
  const tronco: [number, number, number, number, Peso][] = [
    // [y, meia largura, frente, costas, pesos]
    [0.8, 0.135 * quadril, 0.085, 0.09, [[O.quadril, 1]]],
    [0.88, 0.165 * quadril, 0.1, 0.11, [[O.quadril, 1]]],
    [0.97, 0.172 * quadril, 0.1 + barriga * 0.6, 0.115, [[O.quadril, 1]]],
    [1.05, (f.feminino ? 0.132 : 0.148), 0.095 + barriga, 0.1, [[O.quadril, 0.4], [O.coluna, 0.6]]],
    [1.14, 0.15, 0.1 + barriga * 0.8, 0.1, [[O.coluna, 0.8], [O.peito, 0.2]]],
    [1.23, 0.158, 0.105 + busto * 0.6 + barriga * 0.3, 0.105, [[O.coluna, 0.4], [O.peito, 0.6]]],
    [1.3, 0.165, 0.11 + busto, 0.11, [[O.peito, 1]]],
    [1.37, 0.18, 0.105 + busto * 0.5, 0.11, [[O.peito, 1]]],
    [1.43, 0.175, 0.085, 0.095, [[O.peito, 1]]],
    [1.475, 0.12, 0.06, 0.07, [[O.peito, 0.7], [O.pescoco, 0.3]]],
  ];
  const regTronco = (y: number) => (y < 0.99 ? REGIAO.QUADRIL : REGIAO.TRONCO);
  const aneisTronco: number[] = [];
  for (const [y, l, fr, tr, p] of tronco) {
    aneisTronco.push(c.anel([0, y, -0.01], [1, 0, 0], [0, 0, 1], l * largura, fr * largura, tr * largura, N_TRONCO, 2.5, p, () => regTronco(y)));
  }
  for (let i = 1; i < aneisTronco.length; i++) c.ligar(aneisTronco[i - 1], aneisTronco[i], N_TRONCO);
  c.tampa(aneisTronco[0], N_TRONCO, c.vertice([0, 0.77, -0.01], [[O.quadril, 1]], REGIAO.QUADRIL), true);
  c.tampa(aneisTronco[aneisTronco.length - 1], N_TRONCO, c.vertice([0, 1.49, -0.015], [[O.pescoco, 0.5], [O.peito, 0.5]], REGIAO.TRONCO), false);

  // ---------- pescoço ----------
  c.tubo([0, 1.44, -0.02], [0, 1.6, 0.0], [[0, 0.055, 0.05], [0.5, 0.05, 0.048], [1, 0.05, 0.048]].map(([t, a, b]) => [t, a * (f.feminino ? 0.88 : 1) * (0.92 + largura * 0.08), b]) as Perfil, 10,
    (t) => (t < 0.3 ? [[O.peito, 0.5], [O.pescoco, 0.5]] : t < 0.8 ? [[O.pescoco, 1]] : [[O.pescoco, 0.5], [O.cabeca, 0.5]]), () => REGIAO.PELE);

  // ---------- cabeça: elipsoide com queixo mais estreito e nariz ----------
  const CY = 1.665, RY = 0.118 * (f.feminino ? 0.96 : 1), RX = 0.077 * (f.feminino ? 0.95 : 1), RZ = 0.098;
  const N_CAB = 16, LAT = 14;
  const aneisCab: number[] = [];
  for (let i = 1; i < LAT; i++) {
    const phi = (i / LAT) * Math.PI - Math.PI / 2;
    const y = CY + Math.sin(phi) * RY;
    const r = Math.cos(phi);
    const abaixo = Math.max(0, -Math.sin(phi));
    const queixo = 1 - 0.32 * Math.pow(abaixo, 1.3); // maxilar afina para baixo
    const cz = 0.008 + 0.012 * abaixo; // queixo um pouco para a frente
    const inicio = c.anel([0, y, cz], [1, 0, 0], [0, 0, 1], RX * r * queixo, RZ * r * (1 - 0.15 * abaixo), RZ * r * 1.04, N_CAB, 2, [[O.cabeca, 1]], (s) => {
      // sobrancelhas: faixa logo acima dos olhos, um pouco para os lados
      if (y > CY + 0.018 && y < CY + 0.04 && s > 0.55 && s < 0.97) return REGIAO.SOBRANCELHA;
      if (y > CY - 0.072 && y < CY - 0.05 && s > 0.93) return REGIAO.BOCA;
      return REGIAO.PELE;
    });
    // nariz: empurra para a frente os vértices do meio do rosto
    for (let k = 0; k < N_CAB; k++) {
      const a = (k / N_CAB) * Math.PI * 2;
      const frente = Math.sin(a);
      const altura = (y - (CY - 0.02)) / 0.035;
      if (frente > 0.92 && Math.abs(altura) < 1) {
        const iz = (inicio + k) * 3 + 2;
        c.pos[iz] += 0.02 * (1 - altura * altura) * ((frente - 0.92) / 0.08);
      }
    }
    aneisCab.push(inicio);
  }
  for (let i = 1; i < aneisCab.length; i++) c.ligar(aneisCab[i - 1], aneisCab[i], N_CAB);
  c.tampa(aneisCab[0], N_CAB, c.vertice([0, CY - RY, 0.025], [[O.cabeca, 1]], REGIAO.PELE), true);
  c.tampa(aneisCab[aneisCab.length - 1], N_CAB, c.vertice([0, CY + RY, 0], [[O.cabeca, 1]], REGIAO.PELE), false);
  // olhos e orelhas
  for (const lado of [1, -1]) {
    c.elipsoide([lado * 0.031, CY + 0.004, RZ * 0.82], [0.012, 0.008, 0.008], O.cabeca, REGIAO.OLHO, 5, 8);
    c.elipsoide([lado * RX * 0.98, CY - 0.002, -0.005], [0.011, 0.028, 0.018], O.cabeca, REGIAO.PELE, 5, 8);
  }

  // ---------- cabelo: casca um pouco maior que a cabeça, recolhida abaixo da linha do cabelo ----------
  const aneisCabelo: number[] = [];
  const LAT_C = 12;
  for (let i = 1; i < LAT_C; i++) {
    const phi = (i / LAT_C) * Math.PI - Math.PI / 2;
    const r = Math.cos(phi);
    const inicio = c.pos.length / 3;
    for (let k = 0; k < N_CAB; k++) {
      const a = (k / N_CAB) * Math.PI * 2;
      const sa = Math.sin(a), ca = Math.cos(a);
      // linha do cabelo: alta na testa, mais baixa na nuca
      const linha = CY + (sa > 0 ? 0.045 * sa : 0.07 * sa) + 0.005;
      let y = CY + Math.sin(phi) * RY * 1.08 + 0.008;
      let esc = 1.07;
      if (y < linha) { y = linha; esc = 0.93; } // abaixo da linha: encosta na cabeça, fica escondido
      c.vertice([ca * RX * r * esc * 1.02, y, 0.004 + sa * RZ * r * esc], [[O.cabeca, 1]], REGIAO.CABELO);
    }
    aneisCabelo.push(inicio);
  }
  for (let i = 1; i < aneisCabelo.length; i++) c.ligar(aneisCabelo[i - 1], aneisCabelo[i], N_CAB);
  c.tampa(aneisCabelo[aneisCabelo.length - 1], N_CAB, c.vertice([0, CY + RY * 1.08 + 0.012, 0], [[O.cabeca, 1]], REGIAO.CABELO), false);

  // cabelo comprido: caimento atrás até os ombros (recolhido dentro da cabeça quando é curto)
  const comprido = f.cabeloLongo;
  c.tubo([0, CY + 0.06, -0.035], [0, 1.4, -0.075], [[0, 0.085, 0.06, 0.075], [0.4, 0.09, 0.04, 0.07], [0.8, 0.085, 0.03, 0.05], [1, 0.07, 0.02, 0.035]].map(([t, a, b, d]) => (comprido ? [t, a, b, d] : [t, 0.001, 0.001, 0.001])) as Perfil, 10,
    (t) => (t < 0.45 ? [[O.cabeca, 1]] : t < 0.8 ? [[O.cabeca, 0.5], [O.pescoco, 0.5]] : [[O.pescoco, 0.4], [O.peito, 0.6]]), () => REGIAO.CABELO_LONGO,
    { lateral: [1, 0, 0], tampaFim: comprido ? 0.02 : 0.0001, centroEm: comprido ? undefined : () => [0, CY, 0] });

  // ---------- braços ----------
  for (const [ombro, braco, ante, mao, lado] of [[O.ombroE, O.bracoE, O.antebracoE, O.maoE, 1], [O.ombroD, O.bracoD, O.antebracoD, O.maoD, -1]] as const) {
    const g = largura * (f.feminino ? 0.88 : 1);
    const ombroPos = add(J(braco), [lado * -0.012, 0.012, 0]);
    // braço: começa um pouco dentro do ombro e termina no cotovelo
    c.tubo(ombroPos, J(ante), [[-0.08, 0.05, 0.052], [0.1, 0.056, 0.055], [0.35, 0.048, 0.047], [0.7, 0.042, 0.043], [1, 0.038, 0.038]].map(([t, a, b]) => [t, a * g, b * g]) as Perfil, N_MEMBRO,
      (t) => (t < 0.05 ? [[braco, 0.6], [ombro, 0.4]] : pesosMembro(braco, ante, 0.05)(t)), (t) => (t < 0.55 ? REGIAO.MANGA : REGIAO.ANTEBRACO), { tampaInicio: 0.035 });
    c.tubo(J(ante), J(mao), [[0, 0.038, 0.038], [0.25, 0.042, 0.039], [0.7, 0.032, 0.028], [1, 0.027, 0.021]].map(([t, a, b]) => [t, a * g, b * g]) as Perfil, N_MEMBRO,
      pesosMembro(ante, mao, 0.1, 0.9), () => REGIAO.ANTEBRACO);
    // mão: achatada, com a palma virada para a coxa
    const ponta = add(J(mao), [lado * 0.012, -0.18, 0.005]);
    c.tubo(J(mao), ponta, [[-0.02, 0.02, 0.027], [0.3, 0.022, 0.045], [0.65, 0.019, 0.044], [1, 0.012, 0.02]].map(([t, a, b]) => [t, a * g, b * g]) as Perfil, 10,
      (t) => (t < 0.1 ? [[mao, 0.7], [ante, 0.3]] : [[mao, 1]]), () => REGIAO.MAO, { tampaFim: 0.012 });
  }

  // ---------- pernas ----------
  for (const [coxa, canela, pe] of [[O.coxaE, O.canelaE, O.peE], [O.coxaD, O.canelaD, O.peD]] as const) {
    const g = largura * (f.feminino ? 0.96 : 1);
    c.tubo(add(J(coxa), [0, 0.05, 0]), J(canela), [[-0.1, 0.08, 0.085], [0.1, 0.088, 0.09], [0.4, 0.078, 0.08], [0.75, 0.062, 0.064], [1, 0.052, 0.055]].map(([t, a, b]) => [t, a * g, b * g]) as Perfil, N_MEMBRO,
      (t) => (t < 0.1 ? [[coxa, 0.65], [O.quadril, 0.35]] : pesosMembro(coxa, canela, 0.1)(t)), () => REGIAO.COXA);
    c.tubo(J(canela), add(J(pe), [0, 0.04, 0]), [[0, 0.052, 0.055], [0.12, 0.05, 0.05], [0.3, 0.054, 0.058, 0.065], [0.65, 0.04, 0.042], [1, 0.032, 0.032]].map(([t, a, b, d]) => [t, a * g, b * g, (d ?? b) * g]) as Perfil, N_MEMBRO,
      pesosMembro(canela, pe, 0.12, 0.9), () => REGIAO.CANELA);
    // sapato: um loft da ponta do calcanhar até o bico
    const ax = J(pe)[0];
    const perfilPe: [number, number, number, number][] = [
      // [z, y centro, meia largura, meia altura]
      [-0.07, 0.055, 0.042, 0.05], [-0.04, 0.058, 0.047, 0.058], [0.04, 0.05, 0.05, 0.05], [0.12, 0.038, 0.052, 0.038], [0.19, 0.03, 0.04, 0.028],
    ];
    const aneisPe: number[] = [];
    for (const [z, y, w, h] of perfilPe) {
      aneisPe.push(c.anel([ax, y, z], [1, 0, 0], [0, -1, 0], w * (f.feminino ? 0.88 : 1), h, h, 10, 2.6, [[pe, 1]], () => REGIAO.SAPATO));
    }
    for (let i = 1; i < aneisPe.length; i++) c.ligar(aneisPe[i - 1], aneisPe[i], 10);
    c.tampa(aneisPe[0], 10, c.vertice([ax, 0.055, -0.085], [[pe, 1]], REGIAO.SAPATO), true);
    c.tampa(aneisPe[aneisPe.length - 1], 10, c.vertice([ax, 0.028, 0.205], [[pe, 1]], REGIAO.SAPATO), false);
  }

  return {
    posicao: new Float32Array(c.pos),
    indice: new Uint16Array(c.idx),
    ossos: new Uint16Array(c.ossos),
    pesos: new Float32Array(c.pesos),
    regiao: new Uint8Array(c.reg),
  };
}

/** Todas as combinações de corpo, na ordem usada pelo índice `forma` dos NPCs. */
export const FORMAS: FormaCorpo[] = [];
for (const feminino of [false, true]) for (const porte of [0, 1, 2] as const) for (const cabeloLongo of [false, true]) FORMAS.push({ feminino, porte, cabeloLongo });

export { lerp };
