// Pombos e ambulantes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Bando, POMBOS } from '../src/mundo/pombos.ts';

test('pombos: andar perto não espanta; correr espanta, eles voam e pousam de novo perto', () => {
  const b = new Bando(0, 0, 14, 3);
  assert.equal(b.pombos.length, 14);
  for (let i = 0; i < 120; i++) b.passo(1 / 30, [{ x: 1, z: 1, velocidade: 1.3 }]);
  assert.equal(b.estado, 'chao', 'andando do lado não espanta');
  b.passo(1 / 30, [{ x: 1, z: 1, velocidade: 5 }]);
  assert.equal(b.estado, 'voando');
  let alturaMax = 0;
  for (let i = 0; i < 30 * 4; i++) { b.passo(1 / 30, []); alturaMax = Math.max(alturaMax, ...b.pombos.map((p) => p.y)); }
  assert.ok(alturaMax > 3, `subiram só ${alturaMax.toFixed(1)} m`);
  for (let i = 0; i < 30 * 20 && b.estado === 'voando'; i++) b.passo(1 / 30, []);
  assert.equal(b.estado, 'chao', 'pousaram');
  for (const p of b.pombos) assert.ok(Math.hypot(p.x, p.z) < 16, `pombo pousou longe: ${Math.hypot(p.x, p.z).toFixed(1)} m`);
  assert.ok(POMBOS.velSusto > 1.4, 'andar normal (1,4 m/s) nunca espanta');
});

test('pombos são baratos: 80 pombos voando custam bem menos de 1 ms por passo', () => {
  const bandos = [0, 1, 2, 3, 4, 5].map((i) => new Bando(i * 30, 0, 14, i + 1));
  for (const b of bandos) b.espantar({ x: b.cx + 1, z: b.cz });
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) for (const b of bandos) b.passo(1 / 60, []);
  const ms = (performance.now() - t0) / 300;
  assert.ok(ms < 0.5, `${ms.toFixed(3)} ms por passo`);
});

test('ambulantes rodam a praça, anunciam e param para atender quem chega perto', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa' }, async () => {
  const { montarRede } = await import('../src/mundo/rede.ts');
  const { montarNavegacao } = await import('../src/mundo/navegacao.ts');
  const { Populacao, Posicao } = await import('../src/npc/populacao.ts');
  const { Eventos } = await import('../src/motor/eventos.ts');
  const { Ambulantes } = await import('../src/npc/ambulantes.ts');
  const mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 30);
  const falas: string[] = [];
  pop.falar = (_e, t) => falas.push(t);
  const c = mapa.lugares.find((l: { nome?: string }) => /chafariz/i.test(l.nome ?? ''));
  const centro = { x: c.x + 30, z: c.z };
  const rota = nav.destinos.filter((d) => d.tipo === 'passeio' && Math.hypot(d.x - centro.x, d.z - centro.z) < 80)
    .sort((a, b) => Math.atan2(a.z - centro.z, a.x - centro.x) - Math.atan2(b.z - centro.z, b.x - centro.x));
  assert.ok(rota.length >= 3, 'pontos de passeio na praça para a rota');
  const amb = new Ambulantes(pop, nav.grade, rota);
  assert.equal(amb.vendedores.length, 3);
  const v = amb.vendedores[0];
  const x0 = Posicao.x[v.eid], z0 = Posicao.z[v.eid];
  const longe = { x: 9999, z: 9999, aPe: true };
  for (let i = 0; i < 30 * 30; i++) amb.passo(1 / 30, longe);
  assert.ok(Math.hypot(Posicao.x[v.eid] - x0, Posicao.z[v.eid] - z0) > 5, 'o vendedor andou');
  assert.ok(falas.some((f) => /mate|polvilho|pipoca/i.test(f)), 'anunciou o que vende');
  // o jogador chega perto: ele para e atende
  const j = { x: Posicao.x[v.eid] + 1.5, z: Posicao.z[v.eid], aPe: true };
  const xa = Posicao.x[v.eid];
  for (let i = 0; i < 60; i++) amb.passo(1 / 30, j);
  assert.ok(Math.abs(Posicao.x[v.eid] - xa) < 0.05, 'parou para atender');
  assert.equal(amb.pertoDe(j.x, j.z)?.eid, v.eid);
});
