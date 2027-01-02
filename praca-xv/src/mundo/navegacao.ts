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
  /** barracas da feira de sábado (centro e para onde a frente aponta) */
  barracas: Lugar[];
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
  // pontos do bonde: onde as pessoas esperam (na calçada andável mais perto da parada)
  for (const [i, p] of (mapa.vlt?.paradas ?? []).entries()) {
    const c = grade.maisProximaAndavel(p.x, p.z, 12);
    if (c < 0) continue;
    const [x, z] = grade.centro(c);
    destinos.push({ id: `parada${i}`, tipo: 'parada', nome: p.nome, x, z });
  }
  // feira de sábado: as barracas ficam sempre marcadas no chão da praça (quem passa contorna),
  // e só aparecem e atendem na hora da feira; o destino de quem vai comprar é a frente da barraca
  const barracas = pontosDaFeira(mapa, grade);
  for (const b of barracas) {
    grade.pintarCirculo(b.x, b.z, 1.2, 0);
    destinos.push({ id: b.id, tipo: 'barraca', x: b.x + Math.sin(b.rumo!) * 1.9, z: b.z + Math.cos(b.rumo!) * 1.9 });
  }
  // abrigos da chuva: quiosques, estação das barcas, pontos do bonde e o Arco do Teles
  const cobertos = destinos.filter((d) => d.tipo === 'comida' || d.tipo === 'barca' || d.tipo === 'parada' || /arco do teles/i.test(d.nome ?? ''));
  cobertos.forEach((d, i) => destinos.push({ id: `abrigo${i}`, tipo: 'abrigo', nome: d.nome, x: d.x, z: d.z }));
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
  // destinos numa "ilha" de chão (cercada de prédio, água ou grade): quem ia para lá andava no
  // lugar para sempre. Vão para o ponto da praça mais perto (até 14 m); sem isso, saem da lista.
  const { rotulo, principal } = grade.componentes();
  const alcancaveis: Lugar[] = [];
  for (const d of destinos) {
    const c = grade.maisProximaAndavel(d.x, d.z);
    if (c >= 0 && rotulo[c] === principal) { alcancaveis.push(d); continue; }
    // mirante longe da beira não é mirante: fica de fora
    if (d.tipo === 'mirante') continue;
    const passos = Math.ceil(14 / grade.tam);
    const ci = Math.floor((d.x - grade.x0) / grade.tam), cj = Math.floor((d.z - grade.z0) / grade.tam);
    let melhor = -1, dMin = Infinity;
    for (let dj = -passos; dj <= passos; dj++) for (let di = -passos; di <= passos; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= grade.larg || j >= grade.alt) continue;
      const v = j * grade.larg + i;
      if (rotulo[v] !== principal) continue;
      const dd = di * di + dj * dj;
      if (dd < dMin) { dMin = dd; melhor = v; }
    }
    if (melhor < 0) continue;
    const [x, z] = grade.centro(melhor);
    alcancaveis.push({ ...d, x, z });
  }
  return { grade, destinos: alcancaveis, faixasPedestre, barracas };
}

/**
 * Onde montar as barracas da feira: duas fileiras de frente uma para a outra no largo entre o
 * chafariz e o Paço, só em chão de praça andável e sem encostar em banco, árvore ou poste.
 */
export function pontosDaFeira(mapa: Mapa, grade: Grade, n = 10): Lugar[] {
  const paco = mapa.lugares.find((l) => /paço/i.test(l.nome ?? '')), chafariz = mapa.lugares.find((l) => /chafariz/i.test(l.nome ?? ''));
  if (!paco || !chafariz) return [];
  const cx = (paco.x + chafariz.x) / 2 + 30, cz = (paco.z + chafariz.z) / 2;
  const obstaculos = mapa.lugares.filter((l) => l.tipo === 'banco' || l.tipo === 'arvore' || l.tipo === 'poste' || l.tipo === 'comida');
  const livre = (x: number, z: number) => {
    for (let dx = -1.6; dx <= 1.6; dx += 0.8) for (let dz = -1.6; dz <= 1.6; dz += 0.8) if (!grade.andavel(x + dx, z + dz)) return false;
    return !obstaculos.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2);
  };
  const saida: Lugar[] = [];
  // fileiras ao longo de x, a 4 m do corredor do meio, uma virada para a outra
  for (let passo = 0; passo < 40 && saida.length < n; passo++) {
    const x = cx + (passo % 2 ? 1 : -1) * Math.ceil(passo / 2) * 4.6;
    for (const lado of [-1, 1]) {
      const z = cz + lado * 4;
      if (saida.length < n && livre(x, z)) saida.push({ id: `feira:${saida.length}`, tipo: 'barraca', nome: 'Barraca da feira', x, z, rumo: lado > 0 ? Math.PI : 0 });
    }
  }
  return saida;
}
