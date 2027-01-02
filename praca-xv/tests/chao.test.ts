// Chão desenhado por código (texturasChao.ts): relevo calculado da altura, ruído e pedras que se
// repetem iguais para a mesma semente e emendam sem costura, cores em faixas realistas, poças lisas
// no asfalto, tempo de geração, e o material (materiais.ts) usando os três mapas e molhando na chuva.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  alturaParaNormal, gerarChao, hash2, MEDIA_CHAO, pedrasEmFileiras, ruidoValor, sorteador, tamanhoChao, type NomeChao,
} from '../src/mundo/texturasChao.ts';
import { Materiais } from '../src/mundo/materiais.ts';

const NOMES: NomeChao[] = ['asfalto', 'pedra', 'granito', 'bloquete', 'meiofio', 'faixa', 'faixa_am', 'grama', 'vlt_leito'];

test('relevo: altura plana dá a normal plana (128, 128, 255)', () => {
  const n = alturaParaNormal(new Float32Array(16 * 16).fill(3.5), 16, 16, 2);
  for (let i = 0; i < n.length; i += 4) assert.deepEqual([n[i], n[i + 1], n[i + 2], n[i + 3]], [128, 128, 255, 255]);
});

test('relevo: rampa subindo em x inclina a normal para -x; subindo em y (v maior), para -y', () => {
  const w = 16, k = 0.5, forca = 1;
  const rx = new Float32Array(w * w), ry = new Float32Array(w * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { rx[y * w + x] = x * k; ry[y * w + x] = y * k; }
  // inclinação esperada: diferença central (2k) × força, normalizada
  const s = 2 * k * forca, esperado = Math.round((-s / Math.hypot(s, 1)) * 127.5 + 127.5), z = Math.round((1 / Math.hypot(s, 1)) * 127.5 + 127.5);
  const nx = alturaParaNormal(rx, w, w, forca), ny = alturaParaNormal(ry, w, w, forca);
  const i = (5 * w + 7) * 4; // pixel do meio (longe da volta da borda)
  assert.ok(Math.abs(nx[i] - esperado) <= 1 && Math.abs(nx[i + 1] - 128) <= 1 && Math.abs(nx[i + 2] - z) <= 1, `rampa em x: ${[...nx.slice(i, i + 3)]}`);
  assert.ok(Math.abs(ny[i + 1] - esperado) <= 1 && Math.abs(ny[i] - 128) <= 1 && Math.abs(ny[i + 2] - z) <= 1, `rampa em y: ${[...ny.slice(i, i + 3)]}`);
  assert.ok(nx[i] < 128 && ny[i + 1] < 128);
});

test('relevo: a normal emenda na borda (altura periódica dá normal contínua de um lado ao outro)', () => {
  const w = 64, alt = new Float32Array(w * w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) alt[y * w + x] = Math.sin((x / w) * Math.PI * 2) * 3;
  const n = alturaParaNormal(alt, w, w, 1);
  const r = (x: number) => n[(10 * w + x) * 4];
  assert.ok(Math.abs(r(0) - r(w - 1)) <= Math.abs(r(1) - r(0)) + 2, 'salto na emenda maior que entre vizinhos');
});

test('acaso: mesma semente, mesmos números; semente diferente, outros', () => {
  const a = sorteador(42), b = sorteador(42), c = sorteador(43);
  const la = Array.from({ length: 8 }, a), lb = Array.from({ length: 8 }, b), lc = Array.from({ length: 8 }, c);
  assert.deepEqual(la, lb);
  assert.notDeepEqual(la, lc);
  assert.ok(la.every((v) => v >= 0 && v < 1));
  assert.equal(hash2(3, -5, 9), hash2(3, -5, 9));
  assert.notEqual(hash2(3, -5, 9), hash2(3, -5, 10));
});

test('ruído: determinístico pela semente, em [0, 1] e sem costura na volta da borda', () => {
  const w = 128, a = ruidoValor(w, w, 16, 16, 5), b = ruidoValor(w, w, 16, 16, 5), c = ruidoValor(w, w, 16, 16, 6);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  let maxVizinho = 0, maxEmenda = 0;
  for (let y = 0; y < w; y++) {
    for (let x = 1; x < w; x++) maxVizinho = Math.max(maxVizinho, Math.abs(a[y * w + x] - a[y * w + x - 1]));
    maxEmenda = Math.max(maxEmenda, Math.abs(a[y * w] - a[y * w + w - 1]));
  }
  for (const v of a) assert.ok(v >= 0 && v <= 1);
  assert.ok(maxEmenda <= maxVizinho + 1e-6, `emenda ${maxEmenda} > vizinho ${maxVizinho}`);
});

test('pedras: determinísticas, todas as pedras aparecem e a distância até a junta faz sentido', () => {
  const a = pedrasEmFileiras(256, 256, 24, 24, 7, 0.5, 0.3, 2), b = pedrasEmFileiras(256, 256, 24, 24, 7, 0.5, 0.3, 2);
  assert.deepEqual(a.id, b.id);
  assert.deepEqual(a.borda, b.borda);
  const vistas = new Set(a.id);
  assert.ok(vistas.size >= 24 * 24 * 0.97, `só ${vistas.size} de ${24 * 24} pedras`);
  for (const id of a.id) assert.ok(id >= 0 && id < 24 * 24);
  // pedra de ~10,7 px: nenhum pixel fica a mais de meia pedra (e um tanto de torto) da junta
  for (const d of a.borda) assert.ok(d >= -2 && d < 9, `borda ${d}`);
  // outra semente, outro assentamento
  const c = pedrasEmFileiras(256, 256, 24, 24, 8, 0.5, 0.3, 2);
  assert.notDeepEqual(a.id, c.id);
});

test('chão: cada mapa sai no tamanho combinado, repete igual pela semente e a cor média bate com a provisória', () => {
  for (const nome of NOMES) {
    const m = gerarChao(nome, 1), t = tamanhoChao(nome, 1);
    assert.deepEqual([m.w, m.h, m.nw, m.nh], [t.w, t.h, t.nw, t.nh], nome);
    assert.equal(m.cor.length, m.w * m.h * 4);
    assert.equal(m.normal.length, m.nw * m.nh * 4);
    assert.equal(m.rug.length, m.nw * m.nh * 4);
    // a cor lisa que aparece enquanto a thread desenha não pode destoar da textura pronta
    const s = [0, 0, 0];
    for (let i = 0; i < m.cor.length; i += 4) for (let k = 0; k < 3; k++) s[k] += m.cor[i + k];
    const px = m.cor.length / 4, med = MEDIA_CHAO[nome].cor;
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(s[k] / px - med[k]) < 8, `${nome}: média ${s.map((v) => Math.round(v / px))} longe de ${med}`);
  }
  assert.deepEqual(gerarChao('bloquete').cor, gerarChao('bloquete').cor);
});

test('chão: no detalhe alto a cor dobra e o relevo do asfalto e da calçada fica na metade', () => {
  assert.deepEqual(tamanhoChao('asfalto', 2), { w: 1024, h: 1024, nw: 512, nh: 512 });
  assert.deepEqual(tamanhoChao('pedra', 2), { w: 1024, h: 1024, nw: 512, nh: 512 });
  assert.deepEqual(tamanhoChao('granito', 2), { w: 512, h: 512, nw: 512, nh: 512 });
  const m = gerarChao('asfalto', 2);
  assert.deepEqual([m.w, m.nw], [1024, 512]);
});

test('cores realistas: asfalto entre #35 e #50, pedra clara longe do branco puro, nada estourado', () => {
  const lum = (m: ReturnType<typeof gerarChao>) => { let s = 0; for (let i = 0; i < m.cor.length; i += 4) s += (m.cor[i] + m.cor[i + 1] + m.cor[i + 2]) / 3; return s / (m.cor.length / 4); };
  const asf = gerarChao('asfalto');
  assert.ok(lum(asf) >= 0x35 && lum(asf) <= 0x50, `asfalto ${lum(asf)}`);
  for (const nome of NOMES) {
    const m = gerarChao(nome), hist = new Uint32Array(256);
    for (let i = 0; i < m.cor.length; i += 4) hist[Math.max(m.cor[i], m.cor[i + 1], m.cor[i + 2])]++;
    // 99,5% dos pixels abaixo de 235 (o branco puro some na luz HDR e vira névoa)
    let acima = 0; for (let v = 235; v < 256; v++) acima += hist[v];
    assert.ok(acima / (m.cor.length / 4) < 0.005, `${nome}: ${acima} pixels quase brancos`);
  }
});

test('asfalto: poças são manchas lisas, mais escuras e de relevo plano', () => {
  const m = gerarChao('asfalto');
  let poca = 0, lumPoca = 0, lumTudo = 0, tiltPoca = 0;
  for (let i = 0; i < m.rug.length; i += 4) {
    const l = (m.cor[i] + m.cor[i + 1] + m.cor[i + 2]) / 3;
    lumTudo += l;
    if (m.rug[i + 1] < 0.26 * 255) { poca++; lumPoca += l; tiltPoca += 255 - m.normal[i + 2]; }
  }
  const px = m.rug.length / 4;
  assert.ok(poca / px > 0.004 && poca / px < 0.1, `fração de poça ${poca / px}`);
  assert.ok(lumPoca / poca < (lumTudo / px) * 0.9, 'poça não é mais escura');
  assert.ok(tiltPoca / poca < 2, 'poça não é plana');
});

test('tempo: todos os chãos do celular geram em tempo razoável (e fora da thread do jogo no navegador)', () => {
  const t0 = performance.now();
  for (const nome of NOMES) gerarChao(nome, 1);
  const frio = performance.now() - t0;
  const t1 = performance.now();
  for (const nome of NOMES) gerarChao(nome, 1);
  const quente = performance.now() - t1;
  console.log(`chão (celular): ${frio.toFixed(0)} ms na primeira vez, ${quente.toFixed(0)} ms aquecido`);
  // folga larga para máquina de teste lenta; o número medido vai no log acima
  assert.ok(quente < 600, `geração aquecida levou ${quente.toFixed(0)} ms`);
});

test('material: chão com cor, relevo e rugosidade; fachada não quebra sem canvas; faixa amarela tem textura', () => {
  const mat = new Materiais();
  const asf = mat.para('asfalto__12');
  assert.ok(asf.map && asf.normalMap && asf.roughnessMap, 'asfalto sem os três mapas');
  assert.equal(asf.roughness, 1);
  assert.equal(asf.map.image.width, 512);
  // sem Worker no Node a geração é na hora: a textura já não é lisa
  const d = asf.map.image.data as Uint8Array;
  assert.ok(d.some((v, i) => i % 4 === 0 && v !== d[0]), 'asfalto continuou liso');
  assert.ok(Math.abs(asf.map.repeat.x - 0.4) < 1e-9, 'asfalto: 4 m de UV por ladrilho de 10 m');
  assert.equal(mat.para('calcada').map!.repeat.x, 1);
  assert.ok(mat.para('faixa_am').map, 'faixa amarela sem textura');
  assert.deepEqual([mat.para('meiofio').map!.repeat.x, mat.para('meiofio').map!.repeat.y], [1, 1]);
  assert.ok(mat.para('col3').map, 'fachada sem textura no Node');
  // nível Máximo: o chão criado depois sai com o dobro de pixels
  const alto = new Materiais();
  alto.nitidez(8);
  assert.equal(alto.para('calcada').map!.image.width, 1024);
  assert.equal(alto.para('calcada').map!.anisotropy, 8);
});

test('chuva: chão escurece, perde rugosidade e relevo, e volta ao secar; material novo já nasce molhado', () => {
  const mat = new Materiais();
  const asf = mat.para('asfalto'), grama = mat.para('grama');
  const cor0 = asf.color.r;
  mat.molhar(1);
  assert.ok(Math.abs(asf.roughness - 0.35) < 1e-6, `rugosidade ${asf.roughness}`);
  assert.ok(asf.normalScale.x < 0.6 && asf.color.r < cor0);
  assert.equal(grama.roughness, 1, 'grama não vira espelho');
  const calcada = mat.para('calcada');
  assert.ok(calcada.roughness < 0.5, 'material criado na chuva nasceu seco');
  mat.molhar(0);
  assert.equal(asf.roughness, 1);
  assert.equal(asf.normalScale.x, 1);
  assert.equal(asf.color.r, cor0);
  assert.equal(calcada.roughness, 1);
});

// ---- thread de fundo: um Worker de mentira (o Node não tem Worker) para testar a troca das texturas

/** outra cópia do módulo (a thread de fundo é decidida uma vez por módulo): a "?" no endereço faz o Node carregar de novo */
const importarDeNovo = (marca: string): Promise<typeof import('../src/mundo/materiais.ts')> => {
  const caminho: string = `../src/mundo/materiais.ts?${marca}`;
  return import(caminho);
};

const espera = async (ok: () => boolean, ms = 4000) => {
  const t0 = Date.now();
  while (!ok()) { if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, 5)); }
  return true;
};

test('thread de fundo: o chão nasce liso na cor média e troca os pixels quando a geração chega', async () => {
  const pedidos: string[] = [];
  class Falso {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(url: URL) { pedidos.push(String(url)); }
    postMessage(p: { id: number; nome: NomeChao; detalhe: 1 | 2 }) {
      setTimeout(() => this.onmessage?.({ data: { id: p.id, mapas: gerarChao(p.nome, p.detalhe) } }), 0);
    }
    terminate() {}
  }
  const g = globalThis as { Worker?: unknown };
  g.Worker = Falso;
  try {
    const { Materiais: M2 } = await importarDeNovo('falso');
    const mat = new M2();
    const asf = mat.para('asfalto');
    const d = asf.map!.image.data as Uint8Array, v0 = asf.map!.version;
    // liso: todo pixel igual à cor média, enquanto a thread trabalha (nada travou a thread do jogo)
    assert.deepEqual([d[0], d[1], d[2]], [...MEDIA_CHAO.asfalto.cor]);
    assert.ok(d.every((v, i) => v === d[i % 4]));
    assert.ok(pedidos.length === 1 && pedidos[0].includes('texturasChao.worker'), `worker ${pedidos}`);
    assert.ok(await espera(() => asf.map!.version > v0), 'a textura não foi trocada');
    assert.ok(d.some((v, i) => i % 4 === 0 && v !== d[0]), 'continuou lisa');
    assert.ok(asf.normalMap!.version > 1 && asf.roughnessMap!.version > 1);
  } finally { delete g.Worker; }
});

test('thread de fundo que falha: o que estava esperando é gerado na thread do jogo', async () => {
  class Quebrado {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    postMessage() { setTimeout(() => this.onerror?.(), 0); }
    terminate() {}
  }
  const g = globalThis as { Worker?: unknown };
  g.Worker = Quebrado;
  try {
    const { Materiais: M3 } = await importarDeNovo('quebrado');
    const cal = new M3().para('calcada');
    const d = cal.map!.image.data as Uint8Array;
    assert.ok(await espera(() => d.some((v, i) => i % 4 === 0 && v !== d[0])), 'calçada ficou lisa depois da falha');
  } finally { delete g.Worker; }
});
