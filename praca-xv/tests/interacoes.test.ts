// Interações guiadas por dados: sentar no banco e comprar lanche, para o jogador e para as pessoas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Interacoes, JOGADOR, TIPOS } from '../src/motor/interacoes.ts';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Posicao, Mente, type Contexto } from '../src/npc/populacao.ts';
import { Acao } from '../src/npc/mente.ts';
import type { EstadoEntrada } from '../src/motor/entrada.ts';

const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });

test('cadastro: banco e quiosque viram interações com vaga, raio e ocupação', () => {
  const it = new Interacoes([{ id: 'b1', tipo: 'banco', x: 10, z: 0 }, { id: 'q1', tipo: 'comida', x: -10, z: 0 }, { id: 'a1', tipo: 'arvore', x: 0, z: 5 }]);
  assert.equal(it.itens.length, 2);
  const vaga = it.item('b1')!.vagas[0];
  assert.ok(it.perto(vaga.x + 0.5, vaga.z), 'convite aparece perto do banco');
  assert.equal(it.perto(vaga.x + 3, vaga.z), null, 'longe não aparece');
  assert.ok(it.ocupar('b1', 42));
  assert.equal(it.perto(vaga.x + 0.5, vaga.z), null, 'banco ocupado não aparece');
  assert.equal(it.livre('b1'), false);
  it.liberar(42);
  assert.equal(it.livre('b1'), true);
});

test('jogador senta no banco, fica sentado parado e levanta quando mexe o joystick', async () => {
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  w.createCollider(R.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), w.createRigidBody(R.RigidBodyDesc.fixed()));
  const it = new Interacoes([{ id: 'b1', tipo: 'banco', x: 5, z: 5 }]);
  const j = new Jogador(R as never, w, fabricaProcedural(), 4, 4);
  const p = it.perto(4.5, 4.5)!;
  assert.ok(p);
  const vaga = it.ocupar('b1', JOGADOR, p.vaga)!;
  j.interagir('b1', TIPOS.banco!, vaga);
  let terminou: string | null = null;
  for (let i = 0; i < 180; i++) { terminou = j.passoInteracao(1 / 60, E({}), false); w.step(); }
  assert.equal(terminou, null, 'parado continua sentado');
  assert.equal(j.interacao?.fase, 'dentro');
  assert.equal(j.humano.atual, 'sentado');
  for (let i = 0; i < 120 && terminou === null; i++) { terminou = j.passoInteracao(1 / 60, E({ my: 1 }), false); w.step(); }
  assert.equal(terminou, 'b1');
  assert.equal(j.interacao, null);
  assert.ok(j.colisor.isEnabled(), 'voltou a ter corpo físico');
});

test('banco ocupado pelo jogador: nenhuma pessoa senta nele', () => {
  const rede = montarRede(ESBOCO);
  const nav = montarNavegacao(ESBOCO, rede);
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 80);
  const it = new Interacoes(ESBOCO.lugares);
  pop.interacoes = it;
  // o jogador ocupa todos os bancos
  for (const item of it.itens) if (item.lugar.tipo === 'banco') it.ocupar(item.lugar.id, JOGADOR);
  while (pop.prepararCampos()) { /* */ }
  const ctx: Contexto = { hora: 12, jogador: { x: 500, z: 500, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(60, { ...ctx, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true } });
  let sentaram = 0;
  for (let i = 0; i < 30 * 120; i++) {
    pop.passo(1 / 30, ctx);
    for (const e of pop.vivos) if (Mente.acao[e] === Acao.Sentar && Mente.chegou[e]) sentaram++;
  }
  assert.equal(sentaram, 0);
  void Posicao;
});
