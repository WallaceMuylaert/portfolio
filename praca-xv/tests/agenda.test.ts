// Agenda viva: barca, bonde, feira de sábado e hora do rush, testados no mapa real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { Agenda, Relogio } from '../src/motor/agenda.ts';
import { Vlt, linhaComPontoFinal, VLT } from '../src/veiculos/vlt.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Interacoes } from '../src/motor/interacoes.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Mente, Posicao, type Contexto } from '../src/npc/populacao.ts';
import { pontoNaLinha } from '../src/mundo/geo.ts';
import type { Mapa } from '../src/mundo/tipos.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);
const semMapa = !existsSync(MAPA) && 'sem o mapa';

test('agenda: a barca chega de 2 em 2 horas, a feira só no sábado e o rush só em dia útil', () => {
  const a = new Agenda();
  const r = new Relogio(6, 0); // sábado, meia-noite
  const conta: Record<string, number> = {};
  const abertas = new Set<string>();
  a.aoComecar = (c) => { conta[c.id] = (conta[c.id] ?? 0) + 1; if (c.janela) abertas.add(c.id); };
  a.aoTerminar = (c) => abertas.delete(c.id);
  let feiraAberta = 0;
  for (let m = 0; m < 24 * 60 * 2; m++) { r.andar(1); a.passo(r.tempo); if (a.ativo('feira')) feiraAberta++; }
  assert.equal(conta.barca, 18, 'nove barcas por dia (6h às 22h), dois dias');
  assert.equal(conta.feira, 1, 'feira só no sábado');
  assert.equal(feiraAberta, 8 * 60, 'feira das 9h às 17h');
  assert.equal(conta.pico ?? 0, 0, 'sábado e domingo sem rush');
  assert.equal(r.dia, 1, 'virou segunda');
  assert.equal(a.proximo('vlt', { dia: 1, hora: 5 }), 60, 'primeiro bonde às 6h');
  assert.equal(a.proximo('barca', { dia: 1, hora: 23.6 }), Infinity);
});

test('bonde: entra pela borda, para no ponto da Praça XV, para quem está no trilho e volta', { skip: semMapa }, async () => {
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const linha = linhaComPontoFinal(mapa.vlt)!;
  assert.ok(linha, 'achou a linha que termina na Praça XV');
  assert.ok(linha.destinos.length >= 1);
  const w = new R.World({ x: 0, y: -9.81, z: 0 });
  const v = new Vlt(R as never, w, linha.pts, linha.destinos);
  assert.ok(v.partir());
  assert.equal(v.partir(), false, 'não sai dois de uma vez');
  // alguém no meio do trilho: o bonde para antes, tocando o sino
  const meio = pontoNaLinha(linha.pts, v.total / 2);
  let gente = true, tocou = false, parouAntes = false, eventos: string[] = [];
  for (let i = 0; i < 60 * 400 && v.estado !== 'fora'; i++) {
    const e = v.passo(1 / 60, (x, z, r) => gente && Math.hypot(x - meio.x, z - meio.z) < r);
    if (e) eventos.push(e);
    if (v.sino) tocou = true;
    if (gente && v.vel === 0 && v.estado === 'chegando') { parouAntes = v.s < v.total / 2; if (i % 600 === 0) gente = false; }
    w.step();
  }
  assert.ok(tocou && parouAntes, 'parou antes da pessoa tocando o sino');
  assert.deepEqual(eventos, ['chegou', 'partiu']);
  assert.equal(v.estado, 'fora');
  assert.ok(VLT.parado > 10);
});

test('pessoas vão esperar no ponto e embarcam quando o bonde para; sábado tem feira cheia', { skip: semMapa, timeout: 180000 }, () => {
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const parada = nav.destinos.find((d) => d.tipo === 'parada' && /praça xv/i.test(d.nome ?? ''))!;
  assert.ok(parada, 'ponto da Praça XV no mapa');
  assert.equal(nav.barracas.length, 10, 'dez barracas na feira');
  for (const b of nav.barracas) for (const o of nav.barracas) if (b !== o) assert.ok(Math.hypot(b.x - o.x, b.z - o.z) > 3, 'barracas encavaladas');
  for (const b of nav.barracas) assert.ok(!mapa.lugares.some((l) => (l.tipo === 'banco' || l.tipo === 'arvore') && Math.hypot(l.x - b.x, l.z - b.z) < 3), `${b.id} em cima de banco ou árvore`);
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 170);
  const it = new Interacoes([...mapa.lugares, ...nav.barracas]);
  pop.interacoes = it; pop.pelaAgenda = true; pop.feiraAtiva = true;
  const ctx: Contexto = { hora: 12, jogador: { x: parada.x, z: parada.z, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(170, ctx, 120);
  const chamados = pop.chamarParaParada(6, parada.id);
  assert.ok(chamados >= 3, `só ${chamados} foram para o ponto`);
  let noPonto = 0, naFeira = 0;
  for (let i = 0; i < 30 * 150; i++) {
    pop.passo(1 / 30, ctx); pop.prepararCampos();
    if (i % 30 === 0) naFeira = Math.max(naFeira, it.itens.filter((x) => x.lugar.tipo === 'barraca' && x.ocupante.some((o) => o >= 0)).length);
  }
  for (const e of pop.vivos) if (pop.esperandoBonde(e) && Mente.chegou[e] && Math.hypot(Posicao.x[e] - parada.x, Posicao.z[e] - parada.z) < 4) noPonto++;
  assert.ok(noPonto >= 2, `só ${noPonto} esperando no ponto`);
  const { subiram, desceram } = pop.embarcarEDesembarcar(parada.x, parada.z, 12, 5);
  assert.ok(subiram >= noPonto, 'quem esperava embarcou');
  assert.ok(desceram > 0, 'desceu gente do bonde');
  assert.ok(!pop.vivos.some((e) => pop.esperandoBonde(e) && Math.hypot(Posicao.x[e] - parada.x, Posicao.z[e] - parada.z) < 12), 'ninguém ficou para trás no ponto');
  assert.ok(naFeira >= 2, `só ${naFeira} barracas com gente`);
});
