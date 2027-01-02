// Chuva: o tempo muda aos poucos, quem não tem guarda-chuva corre para um abrigo e sai depois.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Clima } from '../src/mundo/clima.ts';

test('clima: chove de vez em quando, engrossa e afina aos poucos', () => {
  const c = new Clima(3);
  let choveu = false, maiorSalto = 0, antes = 0;
  for (let m = 0; m < 3 * 24 * 60; m++) { c.passo(1); choveu ||= c.chovendo; maiorSalto = Math.max(maiorSalto, Math.abs(c.chuva - antes)); antes = c.chuva; }
  assert.ok(choveu, 'em três dias de jogo choveu pelo menos uma vez');
  assert.ok(maiorSalto <= 0.1 + 1e-9, 'a chuva não liga de uma vez');
  const fixa = new Clima(1, 1);
  for (let m = 0; m < 30; m++) fixa.passo(1);
  assert.equal(fixa.chuva, 1);
});

test('chuva no mapa real: quem está sem guarda-chuva corre para os abrigos e sai quando passa', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 180000 }, async () => {
  const { montarRede } = await import('../src/mundo/rede.ts');
  const { montarNavegacao } = await import('../src/mundo/navegacao.ts');
  const { Populacao, Mente, Posicao } = await import('../src/npc/populacao.ts');
  const { Eventos } = await import('../src/motor/eventos.ts');
  const mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  assert.ok(nav.destinos.filter((d) => d.tipo === 'abrigo').length >= 4, 'abrigos no mapa');
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 120);
  const c = mapa.lugares.find((l: { nome?: string }) => /chafariz/i.test(l.nome ?? ''));
  const ctx = { hora: 12, jogador: { x: c.x, z: c.z, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(120, ctx, 90);
  pop.chuva = 0.9;
  for (let i = 0; i < 30 * 50; i++) { pop.passo(1 / 30, ctx); pop.prepararCampos(); }
  const semGuarda = pop.vivos.filter((e) => !pop.temGuardaChuva(e));
  const abrigando = semGuarda.filter((e) => pop.seAbrigando(e));
  const chegaram = abrigando.filter((e) => { const d = nav.destinos[Mente.destino[e]]; return d && Math.hypot(d.x - Posicao.x[e], d.z - Posicao.z[e]) < 3; });
  assert.ok(abrigando.length > semGuarda.length * 0.5, `só ${abrigando.length} de ${semGuarda.length} foram se abrigar`);
  assert.ok(chegaram.length >= 5, `só ${chegaram.length} chegaram no abrigo`);
  assert.ok(!pop.vivos.some((e) => pop.temGuardaChuva(e) && pop.seAbrigando(e)), 'quem tem guarda-chuva continua o que fazia');
  pop.chuva = 0;
  for (let i = 0; i < 30 * 5; i++) pop.passo(1 / 30, ctx);
  assert.equal(pop.vivos.filter((e) => pop.seAbrigando(e)).length, 0, 'parou de chover: ninguém fica preso no abrigo');
});

test('chuva visível: com chuva forte as gotas e os respingos aparecem em volta da câmera; sem chuva, nada', async () => {
  const { VisualChuva } = await import('../src/mundo/visualChuva.ts');
  const { Matrix4, Vector3 } = await import('three');
  const v = new VisualChuva(1000);
  v.atualizar(0.016, 0, 10, 2, 10);
  assert.equal(v.malha.visible, false);
  v.atualizar(0.016, 1, 10, 2, 10, 0);
  assert.equal(v.malha.count, 1000);
  assert.ok(v.respingos.count > 100);
  const m = new Matrix4(), p = new Vector3();
  let perto = 0;
  for (let i = 0; i < v.malha.count; i++) { v.malha.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.abs(p.x - 10) <= 13.1 && Math.abs(p.z - 10) <= 13.1 && p.y > -6 && p.y < 12) perto++; }
  assert.equal(perto, 1000, `só ${perto} gotas perto da câmera`);
});
