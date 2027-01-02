// Testes com o mapa de verdade (do Detetive Cidadão), quando ele está no repositório.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { detetiveParaMapa, recortarLinha } from '../src/mundo/detetive.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Posicao, type Contexto } from '../src/npc/populacao.ts';

const arquivo = new URL('../mapa/mapa.json', import.meta.url);
const tem = fs.existsSync(arquivo);

test('recortarLinha corta no retângulo e põe o ponto da borda', () => {
  const p = recortarLinha([[-20, 0], [20, 0], [20, 30]], [-10, -10, 10, 10]);
  assert.deepEqual(p, [[[-10, 0], [10, 0]]]);
});

test('mapa real: recorte, rede de ruas, navegação e 150 pessoas', { skip: !tem && 'sem mapa/mapa.json' }, () => {
  const bruto = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const mapa = detetiveParaMapa(bruto, { limites: [-340, -320, 340, 320], margemBlocos: 260 }, ['t_0_0', 't_-1_0', 't_9_9']);
  assert.deepEqual(mapa.blocos!.lista, ['t_0_0', 't_-1_0']);
  const nomes = mapa.lugares.filter((l) => l.tipo === 'historico' || l.tipo === 'barca').map((l) => l.nome);
  for (const n of ['Paço Imperial', 'Arco do Teles', 'Estação das Barcas', 'Antiga Sé']) assert.ok(nomes.includes(n), n);
  const t0 = performance.now();
  const rede = montarRede(mapa);
  const nav = montarNavegacao(mapa, rede);
  const tMontar = performance.now() - t0;
  assert.ok(rede.entradas.length > 5, `entradas ${rede.entradas.length}`);
  assert.ok(rede.faixas.length > 100);
  // o mar não é andável, a praça é
  assert.equal(nav.grade.andavel(320, -200), false, 'baía');
  assert.equal(nav.grade.andavel(20, -30), true, 'praça');
  const eventos = new Eventos();
  const pop = new Populacao(nav.grade, nav.destinos, eventos, 160);
  const t1 = performance.now();
  let campos = 0;
  while (pop.prepararCampos()) campos++;
  const tCampos = performance.now() - t1;
  const ctx: Contexto = { hora: 9, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(150, { ...ctx, jogador: { x: 60, z: -60, vx: 0, vz: 0, aPe: true } });
  const t2 = performance.now();
  for (let i = 0; i < 30 * 120; i++) { pop.passo(1 / 30, ctx); eventos.passo(1 / 30); }
  const tSim = performance.now() - t2;
  for (const e of pop.vivos) assert.ok(nav.grade.andavel(Posicao.x[e], Posicao.z[e]));
  console.log(`prédios ${mapa.predios.length}, vias ${mapa.vias.length}, faixas ${rede.faixas.length}, destinos ${nav.destinos.length}; montar ${tMontar.toFixed(0)} ms, ${campos} campos ${tCampos.toFixed(0)} ms, 2 min com ${pop.vivos.length} pessoas ${tSim.toFixed(0)} ms`);
});
