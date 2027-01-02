// Objetos de usar: mirantes da orla, orelhões e bancas da arte, usados pelo jogador e pelas pessoas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import type { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { objetosDaArte } from '../src/mundo/objetosDaArte.ts';
import { Interacoes, JOGADOR } from '../src/motor/interacoes.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, type Contexto } from '../src/npc/populacao.ts';
import type { Lugar, Mapa } from '../src/mundo/tipos.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);
const semMapa = !existsSync(MAPA) && 'sem o mapa';
const nada: unknown = new Proxy(() => nada, { get: (_, k) => (k === 'width' || k === 'height' ? 64 : nada), apply: () => nada });
(globalThis as Record<string, unknown>).document ??= { createElement: () => nada };

test('mirantes: pontos na beira da baía, onde dá para ficar, virados para a água', { skip: semMapa }, () => {
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const m = nav.destinos.filter((d) => d.tipo === 'mirante');
  assert.ok(m.length > 20, `só ${m.length} mirantes`);
  const terra = mapa.terra![0];
  const naTerra = (x: number, z: number) => { let d = false; for (let i = 0, j = terra.length - 1; i < terra.length; j = i++) { const [xi, zi] = terra[i], [xj, zj] = terra[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) d = !d; } return d; };
  for (const p of m) {
    assert.ok(nav.grade.andavel(p.x, p.z), `mirante ${p.id} fora do andável`);
    assert.ok(naTerra(p.x, p.z), `mirante ${p.id} na água`);
    assert.ok(!naTerra(p.x + Math.sin(p.rumo!) * 3, p.z + Math.cos(p.rumo!) * 3), `mirante ${p.id} não olha para a água`);
  }
});

test('arte: acha orelhões e a banca de jornal como objetos inteiros', { skip: semMapa, timeout: 120000 }, async () => {
  await MeshoptDecoder.ready;
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const achados: Lugar[] = [];
  for (const nome of mapa.blocos!.lista) {
    const buf = readFileSync(new URL(`../gerado/cenario/${nome}.glb`, import.meta.url));
    const g = (await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene as Group;
    achados.push(...objetosDaArte(g, nome));
  }
  const orelhoes = achados.filter((l) => l.tipo === 'orelhao'), bancas = achados.filter((l) => l.tipo === 'banca');
  assert.ok(orelhoes.length >= 5, `${orelhoes.length} orelhões`);
  assert.ok(bancas.length >= 1 && bancas.length <= 2, `${bancas.length} bancas: uma caixa grande não pode virar quatro cantos`);
  for (const l of achados) assert.ok(l.meio![0] < 3 && l.meio![1] < 3, `${l.id} grande demais`);
  // usar: orelhão é de uma pessoa por vez
  const it = new Interacoes(orelhoes.slice(0, 1));
  const o = orelhoes[0];
  assert.ok(it.perto(o.x + 0.9, o.z));
  assert.ok(it.ocupar(o.id, JOGADOR));
  assert.equal(it.perto(o.x - 0.9, o.z), null, 'orelhão ocupado não aparece para mais ninguém');
});

test('pessoas da rua param nos mirantes para olhar a baía', { skip: semMapa, timeout: 180000 }, () => {
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 170);
  const it = new Interacoes([...mapa.lugares, ...nav.destinos.filter((d) => d.tipo === 'mirante')]);
  pop.interacoes = it;
  const ctx: Contexto = { hora: 12, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(170, ctx);
  let maximo = 0;
  for (let i = 0; i < 30 * 240; i++) {
    pop.passo(1 / 30, ctx); pop.prepararCampos();
    if (i % 30 === 0) maximo = Math.max(maximo, it.itens.filter((x) => x.lugar.tipo === 'mirante' && x.ocupante.some((o) => o >= 0)).length);
  }
  console.log('mirantes ocupados no pico:', maximo); assert.ok(maximo >= 2, `só ${maximo} pessoas olhando a baía ao mesmo tempo`);
});
