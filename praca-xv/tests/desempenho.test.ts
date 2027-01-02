// Meta de desempenho: o governador ajusta a qualidade, e a simulação no mapa real cabe na meta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import RAPIER from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Medidor, Governador, META, DEGRAUS } from '../src/motor/desempenho.ts';
import { construirMundo } from '../src/mundo/construir.ts';
import { malhaDeColisao } from '../src/mundo/colisao.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import { Trafego } from '../src/veiculos/trafego.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, type Contexto } from '../src/npc/populacao.ts';
import type { Mapa } from '../src/mundo/tipos.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

test('medidor: p95 e travões saem dos quadros, e a meta acusa quando passa', () => {
  const m = new Medidor(100);
  for (let i = 0; i < 95; i++) m.quadro(16, 2);
  for (let i = 0; i < 5; i++) m.quadro(80, 2);
  const r = m.relatorio();
  assert.equal(r.amostras, 100);
  assert.ok(Math.abs(r.p50QuadroMs - 16) < 0.01);
  assert.ok(r.p99QuadroMs >= 80);
  assert.equal(r.travoes, 5);
  const ruim = new Medidor(100);
  for (let i = 0; i < 100; i++) ruim.quadro(45, 9);
  const rr = ruim.relatorio(500);
  assert.equal(rr.dentroDaMeta, false);
  assert.equal(rr.falhas.length, 3, rr.falhas.join('; '));
});

test('governador: desce um degrau depois de 3 s pesados e só sobe depois de 20 s leves', () => {
  const g = new Governador(0);
  const mudancas: number[] = [];
  g.aoMudar = (_d, i) => mudancas.push(i);
  for (let s = 0; s < 2; s++) g.passo(1, 50);
  assert.equal(g.degrau, 0, 'um travão curto não baixa a qualidade');
  g.passo(1, 50);
  assert.equal(g.degrau, 1);
  for (let s = 0; s < 3; s++) g.passo(1, 50);
  assert.equal(g.degrau, 2);
  for (let s = 0; s < 19; s++) g.passo(1, 10);
  assert.equal(g.degrau, 2, 'não sobe antes de 20 s');
  g.passo(1, 10);
  assert.equal(g.degrau, 1);
  for (let s = 0; s < 200; s++) g.passo(1, 500);
  assert.equal(g.degrau, DEGRAUS.length - 1, 'para no degrau mais leve');
  assert.deepEqual(mudancas.slice(0, 3), [1, 2, 1]);
});

test('simulação no mapa real (170 pessoas, 12 carros, física com a arte) cabe na meta por quadro', { skip: !existsSync(MAPA) && 'sem o mapa', timeout: 240000 }, async () => {
  const nada: unknown = new Proxy(() => nada, { get: (_, k) => (k === 'width' || k === 'height' ? 64 : nada), apply: () => nada });
  (globalThis as Record<string, unknown>).document ??= { createElement: () => nada };
  await RAPIER.init(); await MeshoptDecoder.ready;
  const R = RAPIER as never as typeof RAPIER;
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const fisica = new R.World({ x: 0, y: -9.81, z: 0 }); fisica.timestep = 1 / 60;
  const mundo = construirMundo(mapa, R as never, fisica, true);
  const fixo = fisica.createRigidBody(R.RigidBodyDesc.fixed());
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const nome of mapa.blocos!.lista) {
    const buf = readFileSync(new URL(`../gerado/cenario/${nome}.glb`, import.meta.url));
    const g = (await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene as Group;
    const { vertices, indices } = malhaDeColisao(g);
    fisica.createCollider(R.ColliderDesc.trimesh(vertices, indices, R.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), fixo);
  }
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const [jx, jz] = mundo.grade.centro(mundo.grade.maisProximaAndavel(inicio.x - 12, inicio.z + 6, 60));
  const eventos = new Eventos();
  const pop = new Populacao(mundo.grade, mundo.destinos, eventos, 170);
  const t = new Trafego(R as never, fisica, mundo.rede, new Group(), eventos, 12);
  for (let i = 0; i < 12; i++) t.nascerIa({ x: jx, z: jz }, true);
  const ctx: Contexto = { hora: 12, jogador: { x: jx, z: jz, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* campos de fluxo prontos antes de medir */ }
  pop.povoar(170, ctx);
  const passo = () => {
    pop.passo(1 / 60, ctx); eventos.passo(1 / 60);
    t.passo(1 / 60, () => false, ctx.jogador, null);
    for (const c of t.carros) c.fisica.passo(1 / 60);
    fisica.step();
    pop.prepararCampos();
  };
  for (let i = 0; i < 120; i++) passo(); // aquece o JIT
  const m = new Medidor(900);
  for (let i = 0; i < 900; i++) { const t0 = performance.now(); passo(); m.quadro(16, performance.now() - t0); }
  const r = m.relatorio();
  console.log(`simulação: média ${r.simulacaoMs.toFixed(2)} ms, p95 ${r.simulacaoP95Ms.toFixed(2)} ms, ${pop.vivos.length} pessoas, ${t.carros.length} carros`);
  assert.ok(pop.vivos.length > 150);
  assert.ok(r.simulacaoMs < META.simulacaoMs, `média ${r.simulacaoMs.toFixed(2)} ms passou da meta de ${META.simulacaoMs}`);
  assert.ok(r.simulacaoP95Ms < META.p95QuadroMs / 2, `p95 ${r.simulacaoP95Ms.toFixed(2)} ms deixa pouco para o desenho`);
});

test('download da prévia cabe na meta', { skip: !existsSync(new URL('../../dist/praca-xv', import.meta.url)) && 'rode o build antes' }, () => {
  const raiz = new URL('../../dist/praca-xv', import.meta.url).pathname;
  let total = 0, rapier = 0;
  const andar = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) andar(p); else { total += s.size; if (/rapier/i.test(n)) rapier = Math.max(rapier, s.size); } } };
  andar(raiz);
  // só uma das duas versões da física (com ou sem SIMD) é baixada
  const baixado = (total - rapier) / 1048576;
  console.log(`download: ${baixado.toFixed(1)} MB`);
  assert.ok(baixado < META.downloadMB, `${baixado.toFixed(1)} MB passou da meta de ${META.downloadMB}`);
});
