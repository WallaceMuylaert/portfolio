// Grade de navegação e destinos dos pedestres, montados só com dados do mapa
// (sem Three.js), para rodar igual no jogo, nos testes e num Web Worker no futuro.
import { mirantesDaOrla } from './orla.ts';
import type { Lugar, Mapa } from './tipos.ts';
import { Grade } from './grade.ts';
import type { Rede } from './rede.ts';
import { comprimento, pontoNaLinha } from './geo.ts';

export const CUSTO = { CALCADA: 1, CHAO: 2, BANCO: 3, RUA: 9, FAIXA: 2 } as const;
const naoParede = (c: number) => c !== 0;

export interface Navegacao {
  grade: Grade;
  destinos: Lugar[];
  faixasPedestre: { x: number; z: number; dx: number; dz: number; largura: number }[];
}

export function montarNavegacao(mapa: Mapa, rede: Rede): Navegacao {
  const [x0, z0, x1, z1] = mapa.limites;
  const grade = new Grade(x0, z0, x1, z1, mapa.celula ?? 1.5, mapa.terra ? 0 : CUSTO.CHAO);
  // com contorno da terra: começa tudo como mar e pinta a terra firme
  for (const t of mapa.terra ?? []) grade.pintarPoligono(t, CUSTO.CHAO);
  for (const a of mapa.areas) {
    if (a.tipo === 'agua') grade.pintarPoligono(a.pontos, 0);
    else if (a.tipo === 'praca') grade.pintarPoligono(a.pontos, CUSTO.CALCADA, naoParede);
  }
  for (const v of mapa.vias) {
    if (v.tipo === 'carro') grade.pintarLinha(v.pontos, v.largura + 0.5, CUSTO.RUA, naoParede);
    else grade.pintarLinha(v.pontos, v.largura, CUSTO.CALCADA, naoParede);
  }
  const faixasPedestre: Navegacao['faixasPedestre'] = [];
  for (const f of mapa.faixasPedestre ?? []) {
    // o rumo da faixa é a direção da rua (ângulo em volta de y, como Math.atan2(dx, dz))
    const dx = Math.sin(f.rumo), dz = Math.cos(f.rumo);
    faixasPedestre.push({ x: f.x, z: f.z, dx, dz, largura: f.largura });
    const nx = -dz, nz = dx, w = f.largura * 0.6;
    grade.pintarLinha([[f.x - nx * w, f.z - nz * w], [f.x + nx * w, f.z + nz * w]], 3, CUSTO.FAIXA, naoParede);
  }
  if (!mapa.faixasPedestre) for (const t of rede.trechos) {
    const total = comprimento(t.pontos);
    for (const [ponta, no] of [[0, t.a], [1, t.b]] as const) {
      if (rede.nos[no].grau < 3 || total < 10) continue;
      const p = pontoNaLinha(t.pontos, ponta === 0 ? 2 : total - 2);
      faixasPedestre.push({ x: p.x, z: p.z, dx: p.dx, dz: p.dz, largura: t.largura });
      const nx = -p.dz, nz = p.dx, w = t.largura * 0.6;
      grade.pintarLinha([[p.x - nx * w, p.z - nz * w], [p.x + nx * w, p.z + nz * w]], 2.4, CUSTO.FAIXA, naoParede);
    }
  }
  for (const p of mapa.predios) if (!p.base) grade.pintarPoligono(p.pontos, 0);

  const destinos: Lugar[] = [];
  for (const l of mapa.lugares) {
    switch (l.tipo) {
      case 'arvore': grade.pintarCirculo(l.x, l.z, 0.5, 0); break;
      case 'poste': grade.pintarCirculo(l.x, l.z, 0.3, 0); break;
      case 'banco': grade.pintarCirculo(l.x, l.z, 0.6, CUSTO.BANCO, naoParede); destinos.push(l); break;
      case 'comida': grade.pintarCirculo(l.x, l.z, 1.6, 0); destinos.push({ ...l, z: l.z + 2.6 }); break;
      default:
        if (/chafariz/i.test(l.nome ?? '')) grade.pintarCirculo(l.x, l.z, 4.2, 0);
        else if (/estátua|estatua/i.test(l.nome ?? '')) grade.pintarCirculo(l.x, l.z, 3, 0);
        if (l.tipo === 'historico' || l.tipo === 'barca' || l.tipo === 'saida') destinos.push(l);
    }
  }
  // mirantes na beira da baía: lugar para parar e olhar a água (quem passeia também vai)
  for (const m of mirantesDaOrla(mapa, (x, z) => grade.andavel(x, z))) destinos.push(m);
  // pontos de passeio espalhados pela praça, para quem só está andando à toa
  const pracas = mapa.areas.filter((a) => a.tipo === 'praca');
  if (pracas.length) {
    let xa = Infinity, xb = -Infinity, za = Infinity, zb = -Infinity;
    for (const a of pracas) for (const [x, z] of a.pontos) { xa = Math.min(xa, x); xb = Math.max(xb, x); za = Math.min(za, z); zb = Math.max(zb, z); }
    let n = 0;
    for (let i = 0; i < 400 && n < 14; i++) {
      const x = xa + ((i * 0.618034) % 1) * (xb - xa), z = za + ((i * 0.381966 + 0.13) % 1) * (zb - za);
      if (grade.andavel(x, z) && grade.custo[grade.celula(x, z)] === CUSTO.CALCADA) { destinos.push({ id: `passeio${destinos.length}`, tipo: 'passeio', x, z }); n++; }
    }
  }
  return { grade, destinos, faixasPedestre };
}
