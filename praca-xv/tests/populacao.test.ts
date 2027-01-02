// Simula a praça por alguns minutos sem desenhar nada e confere se a vida acontece.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESBOCO } from '../src/mundo/esboco.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Posicao, Mente, Queda, Necess, type Contexto } from '../src/npc/populacao.ts';
import { Acao } from '../src/npc/mente.ts';
import { hasComponent } from 'bitecs';

test('100 pessoas por 5 minutos: andam, conversam, sentam, ninguém atravessa parede', () => {
  const rede = montarRede(ESBOCO);
  const nav = montarNavegacao(ESBOCO, rede);
  const eventos = new Eventos();
  const pop = new Populacao(nav.grade, nav.destinos, eventos, 120);
  const t0 = performance.now();
  while (pop.prepararCampos()) { /* calcula todos os campos */ }
  const tempoCampos = performance.now() - t0;
  const ctx: Contexto = { hora: 12, jogador: { x: 1000, z: 1000, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(100, { ...ctx, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true } });
  const acoesVistas = new Set<number>();
  const inicio = new Map(pop.vivos.map((e) => [e, [Posicao.x[e], Posicao.z[e]]]));
  const dt = 1 / 30;
  const t1 = performance.now();
  for (let i = 0; i < 30 * 300; i++) {
    pop.passo(dt, ctx);
    eventos.passo(dt);
    if (i % 30 === 0) for (const e of pop.vivos) acoesVistas.add(Mente.acao[e]);
    if (i === 30 * 120) {
      // uma batida no meio da praça
      eventos.emitir('batida', 0, 0, 1, 40);
    }
  }
  const tempoSim = performance.now() - t1;
  let andaram = 0;
  for (const e of pop.vivos) {
    assert.ok(Number.isFinite(Posicao.x[e]) && Number.isFinite(Posicao.z[e]));
    assert.ok(nav.grade.andavel(Posicao.x[e], Posicao.z[e]), `pessoa ${e} dentro de parede em ${Posicao.x[e]},${Posicao.z[e]}`);
    const p0 = inicio.get(e);
    if (p0 && Math.hypot(Posicao.x[e] - p0[0], Posicao.z[e] - p0[1]) > 5) andaram++;
  }
  assert.ok(andaram > 30, `andaram ${andaram}`);
  for (const a of [Acao.Passear, Acao.Sentar, Acao.Conversar]) assert.ok(acoesVistas.has(a), `ação ${a} apareceu`);
  assert.ok(acoesVistas.has(Acao.Fugir) || acoesVistas.has(Acao.Olhar), 'reagiram à batida');
  console.log(`campos ${tempoCampos.toFixed(0)} ms, simulação de 5 min em ${tempoSim.toFixed(0)} ms, ${pop.vivos.length} pessoas, ações ${[...acoesVistas]}`);
});

test('atropelamento: a pessoa cai, alguém ajuda e ela levanta', () => {
  const rede = montarRede(ESBOCO);
  const nav = montarNavegacao(ESBOCO, rede);
  const eventos = new Eventos();
  const pop = new Populacao(nav.grade, nav.destinos, eventos, 60);
  const ctx: Contexto = { hora: 12, jogador: { x: 1000, z: 1000, vx: 0, vz: 0, aPe: true }, carros: [] };
  const vitima = pop.nascer(0, -30);
  for (let i = 0; i < 6; i++) {
    const e = pop.nascer(4 + i, -30);
    Necess.medo[e] = 0;
  }
  pop.atropelar(vitima, 6, 0);
  assert.ok(hasComponent(pop.mundo, vitima, Queda));
  let ajudou = false;
  for (let i = 0; i < 30 * 30; i++) {
    pop.passo(1 / 30, ctx);
    for (const e of pop.vivos) if (Mente.acao[e] === Acao.Ajudar) ajudou = true;
    if (!pop.vivos.includes(vitima) || !hasComponent(pop.mundo, vitima, Queda)) break;
  }
  assert.ok(ajudou, 'alguém foi ajudar');
  assert.ok(!hasComponent(pop.mundo, vitima, Queda), 'levantou');
});

test('quem quer passear anda: ninguém fica plantado sem destino', () => {
  const nav = montarNavegacao(ESBOCO, montarRede(ESBOCO));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 80);
  const ctx: Contexto = { hora: 10.5, jogador: { x: 1000, z: 1000, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(70, { ...ctx, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true } });
  let querem = 0, plantados = 0;
  for (let janela = 0; janela < 40; janela++) {
    const antes = new Map(pop.vivos.map((e) => [e, [Posicao.x[e], Posicao.z[e]]]));
    for (let k = 0; k < 90; k++) { pop.passo(1 / 30, ctx); pop.trabalharCampos(); }
    if (janela < 5) continue;
    for (const e of pop.vivos) {
      const a = antes.get(e);
      if (!a || Mente.chegou[e] || (Mente.acao[e] !== Acao.Passear && Mente.acao[e] !== Acao.IrAoDestino)) continue;
      querem++;
      if (Math.hypot(Posicao.x[e] - a[0], Posicao.z[e] - a[1]) < 0.8) plantados++;
    }
  }
  assert.ok(querem > 100);
  assert.ok(plantados / querem < 0.15, `${((plantados / querem) * 100).toFixed(0)}% de quem queria andar ficou parado 3 s`);
});
