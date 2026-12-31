// Adaptador do mapa do Detetive Cidadão (praca-xv/mapa/mapa.json) para o formato do jogo.
// Aquele mapa cobre o Centro inteiro (o corredor do VLT, vários quilômetros); aqui recortamos
// a área jogável em volta da Praça XV. Os prédios, ruas e árvores viram física e navegação;
// o desenho 3D vem dos blocos .glb do mesmo mapa, carregados por perto do jogador.
import type { Lugar, Mapa, Ponto, Predio, Via } from './tipos.ts';
import { areaComSinal, deslocar } from './geo.ts';

export interface MapaDetetive {
  origem: [number, number];
  terra: Ponto[];
  predios: { id: number; nome?: string; h: number; aneis: Ponto[][] }[];
  ruas: { nome?: string; tipo: string; larg: number; mao_unica: boolean; pts: Ponto[] }[];
  arvores: Ponto[];
  pontos: Record<string, { x: number; z: number; fx?: number; fz?: number; ry?: number }>;
  faixas: { x: number; z: number; rumo: number; larg: number; fase: number }[];
  semaforos: { x: number; z: number; fase: number }[];
  pracaGranito?: { cel: number; x0: number; z0: number; linhas: [number, [number, number][]][] };
  creditos?: string;
  tile: number;
  linhasVlt?: { ref: string; nome: string; de: string; para: string; pts: Ponto[]; paradas: { nome: string; x: number; z: number; s: number }[] }[];
}

const CARRO: Record<string, number> = { trunk: 16, primary: 14, secondary: 12, tertiary: 11, unclassified: 10, residential: 9, living_street: 6, service: 6 };
const PEDESTRE = new Set(['footway', 'pedestrian', 'steps', 'path', 'cycleway']);

const NOMES: Record<string, { nome: string; tipo: Lugar['tipo'] }> = {
  paco: { nome: 'Paço Imperial', tipo: 'historico' },
  arco: { nome: 'Arco do Teles', tipo: 'historico' },
  chafariz: { nome: 'Chafariz do Mestre Valentim', tipo: 'historico' },
  igreja: { nome: 'Antiga Sé', tipo: 'historico' },
  convento: { nome: 'Convento do Carmo', tipo: 'historico' },
  tiradentes: { nome: 'Palácio Tiradentes', tipo: 'historico' },
  barcas: { nome: 'Estação das Barcas', tipo: 'barca' },
  pge: { nome: 'Procuradoria Geral do Estado', tipo: 'historico' },
};

export interface Recorte { limites: [number, number, number, number]; margemBlocos: number }

export function detetiveParaMapa(d: MapaDetetive, recorte: Recorte, blocosExistentes: string[]): Mapa {
  const [x0, z0, x1, z1] = recorte.limites;
  const dentro = (x: number, z: number, m = 0) => x >= x0 - m && x <= x1 + m && z >= z0 - m && z <= z1 + m;
  const vias: Via[] = [];
  const lugares: Lugar[] = [];

  let n = 0;
  for (const r of d.ruas) {
    const carro = CARRO[r.tipo];
    if (!carro && !PEDESTRE.has(r.tipo)) continue;
    for (const pedaco of recortarLinha(r.pts, recorte.limites)) {
      if (pedaco.length < 2) continue;
      if (carro) {
        const faixas = Math.max(1, Math.round(r.larg / (r.mao_unica ? 3.4 : 6.8)));
        vias.push({ id: `r${n++}`, tipo: 'carro', nome: r.nome, largura: Math.max(5, r.larg), faixas: Math.min(3, faixas), maoUnica: r.mao_unica, limite: carro, pontos: pedaco });
      } else {
        vias.push({ id: `r${n++}`, tipo: 'pedestre', nome: r.nome, largura: Math.max(2, Math.min(8, r.larg || 3)), faixas: 1, maoUnica: false, limite: 2, pontos: pedaco });
      }
    }
  }

  const predios: Predio[] = [];
  for (const p of d.predios) {
    const anel = p.aneis[0];
    if (!anel || anel.length < 3 || !anel.some(([x, z]) => dentro(x, z))) continue;
    const pts = anel.length > 3 && anel[0][0] === anel[anel.length - 1][0] && anel[0][1] === anel[anel.length - 1][1] ? anel.slice(0, -1) : anel;
    predios.push({ id: `p${p.id}`, nome: p.nome, altura: p.h, pontos: areaComSinal(pts) < 0 ? pts.slice().reverse() : pts, estilo: p.id % 8 });
  }

  for (const [chave, p] of Object.entries(d.pontos)) {
    const info = NOMES[chave];
    if (!info || !dentro(p.x, p.z)) continue;
    // o ponto da porta (fx, fz) é para onde as pessoas andam
    lugares.push({ id: chave, tipo: info.tipo, nome: info.nome, x: p.fx ?? p.x, z: p.fz ?? p.z });
  }
  d.arvores.forEach(([x, z], i) => { if (dentro(x, z)) lugares.push({ id: `a${i}`, tipo: 'arvore', x, z }); });

  // praça de granito: a máscara vem em linhas de 1 m; vira áreas de praça e lugares de banco e quiosque
  const areas: Mapa['areas'] = [];
  const g = d.pracaGranito;
  if (g) {
    const linhas = g.linhas;
    for (const [j, trechos] of linhas) {
      const z = g.z0 + j * g.cel;
      for (const [a, b] of trechos) areas.push({ tipo: 'praca', pontos: [[g.x0 + a * g.cel, z], [g.x0 + (b + 1) * g.cel, z], [g.x0 + (b + 1) * g.cel, z + g.cel], [g.x0 + a * g.cel, z + g.cel]] });
    }
    // bancos nas bordas da praça, a cada ~18 m, e três quiosques no meio
    let bancos = 0;
    for (let k = 6; k < linhas.length - 6; k += 18) {
      const [j, trechos] = linhas[k];
      const z = g.z0 + (j + 0.5) * g.cel;
      for (const [a, b] of trechos) {
        if (b - a < 14) continue;
        lugares.push({ id: `banco${bancos++}`, tipo: 'banco', x: g.x0 + (a + 4) * g.cel, z });
        lugares.push({ id: `banco${bancos++}`, tipo: 'banco', x: g.x0 + (b - 3) * g.cel, z });
      }
    }
    const meio = linhas[Math.floor(linhas.length / 2)];
    const largos = linhas.filter(([, t]) => t.some(([a, b]) => b - a > 40));
    [0.25, 0.5, 0.75].forEach((f, i) => {
      const [j, t] = largos[Math.floor(largos.length * f)] ?? meio;
      const [a, b] = t.reduce((m, x) => (x[1] - x[0] > m[1] - m[0] ? x : m));
      lugares.push({ id: `quiosque${i}`, tipo: 'comida', nome: 'Quiosque', x: g.x0 + (a + (b - a) * (0.3 + 0.2 * i)) * g.cel, z: g.z0 + j * g.cel });
    });
  }

  // saídas: onde as ruas cruzam a borda do recorte, na calçada do lado direito
  let s = 0;
  for (const v of vias) {
    if (v.tipo !== 'carro') continue;
    for (const ponta of [v.pontos[0], v.pontos[v.pontos.length - 1]]) {
      if (Math.min(ponta[0] - x0, x1 - ponta[0], ponta[1] - z0, z1 - ponta[1]) > 3) continue;
      const lado = deslocar(v.pontos, v.largura / 2 + 2);
      const q = ponta === v.pontos[0] ? lado[0] : lado[lado.length - 1];
      if (dentro(q[0], q[1], -1)) lugares.push({ id: `saida${s++}`, tipo: 'saida', x: q[0], z: q[1] });
    }
  }

  const blocos = blocosNoRecorte(blocosExistentes, d.tile, recorte);

  // bonde: as linhas que saem do ponto final da área (o trecho dentro do recorte, sem repetir trilho)
  const linhasVlt: NonNullable<Mapa['vlt']>['linhas'] = [];
  const paradasVlt = new Map<string, { nome: string; x: number; z: number }>();
  for (const l of d.linhasVlt ?? []) {
    const pedacos = recortarLinha(l.pts, recorte.limites);
    if (!pedacos.length) continue;
    const pts = pedacos.reduce((a, b) => (b.length > a.length ? b : a));
    for (const p of l.paradas) if (dentro(p.x, p.z)) paradasVlt.set(p.nome, { nome: p.nome, x: p.x, z: p.z });
    // mesmo trilho de outra linha (ida e volta, ou duas linhas no mesmo leito): junta os destinos
    const igual = linhasVlt.find((o) => o.pts.length && Math.hypot(o.pts[0][0] - pts[pts.length - 1][0], o.pts[0][1] - pts[pts.length - 1][1]) < 15 || Math.hypot(o.pts[0][0] - pts[0][0], o.pts[0][1] - pts[0][1]) < 15);
    const fim = [l.de, l.para].find((n) => !l.paradas.some((p) => p.nome === n && dentro(p.x, p.z))) ?? l.para;
    if (igual) { if (!igual.destinos.includes(fim)) igual.destinos.push(fim); continue; }
    linhasVlt.push({ destinos: [fim], pts });
  }

  return {
    fonte: 'osm',
    atribuicao: d.creditos ?? '© colaboradores do OpenStreetMap (ODbL)',
    origem: { lat: d.origem[0], lon: d.origem[1] },
    limites: recorte.limites,
    vias,
    predios,
    areas,
    lugares,
    terra: [d.terra],
    ...(linhasVlt.length ? { vlt: { linhas: linhasVlt, paradas: [...paradasVlt.values()] } } : {}),
    semaforos: d.semaforos.filter((p) => dentro(p.x, p.z)),
    faixasPedestre: d.faixas.filter((p) => dentro(p.x, p.z)).map((f) => ({ x: f.x, z: f.z, rumo: f.rumo, largura: f.larg })),
    celula: 2,
    blocos: { tamanho: d.tile, lista: blocos, pasta: 'cenario' },
  };
}

export function blocosNoRecorte(existentes: string[], tile: number, { limites: [x0, z0, x1, z1], margemBlocos }: Recorte): string[] {
  return existentes.filter((nome) => {
    const m = /^t_(-?\d+)_(-?\d+)$/.exec(nome);
    if (!m) return false;
    const bx = +m[1] * tile, bz = +m[2] * tile;
    return bx + tile >= x0 - margemBlocos && bx <= x1 + margemBlocos && bz + tile >= z0 - margemBlocos && bz <= z1 + margemBlocos;
  });
}

/** corta uma linha no retângulo (Liang-Barsky em cada trecho), devolvendo os pedaços de dentro */
export function recortarLinha(p: Ponto[], [x0, z0, x1, z1]: [number, number, number, number]): Ponto[][] {
  const pedacos: Ponto[][] = [];
  let atual: Ponto[] = [];
  const r2 = (v: number) => Math.round(v * 100) / 100;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    let t0 = 0, t1 = 1, ok = true;
    for (const [q, r] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dz, a[1] - z0], [dz, z1 - a[1]]]) {
      if (q === 0) { if (r < 0) ok = false; continue; }
      const t = r / q;
      if (q < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { if (atual.length) { pedacos.push(atual); atual = []; } continue; }
    const ini: Ponto = t0 > 0 ? [r2(a[0] + dx * t0), r2(a[1] + dz * t0)] : a;
    const fim: Ponto = t1 < 1 ? [r2(a[0] + dx * t1), r2(a[1] + dz * t1)] : b;
    if (!atual.length) atual.push(ini);
    atual.push(fim);
    if (t1 < 1) { pedacos.push(atual); atual = []; }
  }
  if (atual.length) pedacos.push(atual);
  return pedacos.filter((x) => x.length >= 2);
}
