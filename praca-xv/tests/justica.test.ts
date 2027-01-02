// Crime e consequência: a ficha, o processo e quem cobra o prejuízo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ficha, Processo, INFRACOES } from '../src/justica/justica.ts';

const rodar = (p: Processo, escolhas: Record<string, string> = {}) => {
  const vistas: string[] = [];
  let e = p.etapa();
  while (e) { vistas.push(e.id); e = p.escolher(escolhas[e.id] ?? e.opcoes[0].id); }
  return vistas;
};

test('roubo de carro em flagrante: direitos, custódia, denúncia do MP e prisão (sem troca por serviço)', () => {
  const f = new Ficha();
  assert.equal(f.registrar({ tipo: 'roubo_veiculo', quando: 0, x: 0, z: 0, testemunhas: 3 }), 3);
  const p = new Processo(f, true);
  const primeira = p.etapa()!;
  assert.match(primeira.texto, /ficar calado/);
  assert.match(primeira.texto, /Defensoria Pública/);
  assert.deepEqual(rodar(p), ['prisao', 'custodia', 'denuncia', 'sentenca']);
  assert.equal(p.resultado, 'prisao');
  assert.equal(f.antecedentes, 1);
  assert.equal(f.infracoes.length, 0, 'processo encerrado limpa as infrações em aberto');
});

test('sem flagrante e com uma testemunha só: o MP arquiva, ficar calado não pesa contra', () => {
  const f = new Ficha();
  f.registrar({ tipo: 'lesao_transito', quando: 0, x: 0, z: 0, testemunhas: 1 });
  const p = new Processo(f, false);
  assert.deepEqual(rodar(p, { prisao: 'calado' }), ['prisao', 'custodia', 'denuncia']);
  assert.equal(p.resultado, 'absolvicao');
  assert.equal(f.antecedentes, 0);
});

test('falar sem defensor vira prova: a mesma situação acaba em condenação', () => {
  const f = new Ficha();
  f.registrar({ tipo: 'lesao_transito', quando: 0, x: 0, z: 0, testemunhas: 2 });
  const p = new Processo(f, false);
  rodar(p, { prisao: 'falar' });
  assert.equal(p.resultado, 'pena_alternativa', 'sem violência e pena baixa: serviço à comunidade');
});

test('atropelar e fugir do local sobe a procura; prejuízo: Estado pela PGE, Prefeitura pela PGM, particular por conta própria', () => {
  const f = new Ficha();
  f.registrar({ tipo: 'lesao_transito', quando: 0, x: 0, z: 0, testemunhas: 2 });
  assert.equal(f.nivel(), 2);
  f.registrar({ tipo: 'fuga_local', quando: 1, x: 0, z: 0, testemunhas: 2 });
  assert.equal(f.nivel(), 3);
  f.danificar('estado', 'viatura da polícia', 9000);
  f.danificar('municipio', 'banco da praça', 2500);
  f.danificar('particular', 'carro de alguém', 4000);
  const p = new Processo(f, true);
  let e = p.etapa();
  while (e && e.id !== 'prejuizo') e = p.escolher(e.opcoes[0].id);
  assert.ok(e, 'chega na etapa do prejuízo');
  assert.match(e!.texto, /PGE/);
  assert.match(e!.texto, /PGM/);
  assert.match(e!.texto, /dono/);
  p.escolher('acordo');
  assert.ok(f.dividas.every((d) => d.parcelas), 'acordo parcela tudo');
  for (let d = 0; d < 6; d++) f.virarDia();
  assert.equal(f.dividas.length, 0, 'seis dias depois, acordo pago');
});

test('sem acordo a dívida cresce todo dia, e salvar e carregar guarda tudo', () => {
  const f = new Ficha();
  f.danificar('estado', 'viatura', 1000);
  f.virarDia(); f.virarDia();
  assert.ok(f.total() > 1000);
  const g = Ficha.carregar(JSON.parse(JSON.stringify(f.salvar())));
  assert.equal(g.total(), f.total());
});

test('o crime não dá prêmio: nenhuma infração tem recompensa', () => {
  for (const i of Object.values(INFRACOES)) assert.ok(!('recompensa' in i));
});

test('polícia no mapa real: guardas contornam a praça e seguram quem está a pé; de carro dá para fugir', { skip: !(await import('node:fs')).existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 120000 }, async () => {
  const { readFileSync } = await import('node:fs');
  const { montarRede } = await import('../src/mundo/rede.ts');
  const { montarNavegacao } = await import('../src/mundo/navegacao.ts');
  const { Populacao, Posicao } = await import('../src/npc/populacao.ts');
  const { Eventos } = await import('../src/motor/eventos.ts');
  const { Policia, POLICIA } = await import('../src/justica/policia.ts');
  const mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 50);
  const chafariz = mapa.lugares.find((l: { nome?: string }) => /chafariz/i.test(l.nome ?? ''));
  const [jx, jz] = nav.grade.centro(nav.grade.maisProximaAndavel(chafariz.x - 12, chafariz.z + 6, 30));
  const pol = new Policia(pop, nav.grade);
  pol.comecar(2, jx + 45, jz + 30);
  assert.equal(pol.guardas.length, 2);
  let r: string | null = null, t = 0;
  const ctx = { hora: 12, jogador: { x: jx, z: jz, vx: 0, vz: 0, aPe: true }, carros: [] };
  for (; t < 60 && !r; t += 1 / 30) { pop.passo(1 / 30, ctx); r = pol.passo(1 / 30, { x: jx, z: jz, noCarro: false, velocidade: 0 }); }
  assert.equal(r, 'preso', 'os guardas chegaram até o jogador parado');
  assert.ok(t < 40, `demorou ${t.toFixed(0)} s`);
  assert.equal(pop.controlados.size, 2, 'a IA comum não mexe nos guardas');
  // de carro, se afastando a 12 m/s: os guardas perdem de vista e desistem
  pol.parar();
  assert.equal(pop.controlados.size, 0);
  pol.comecar(2, jx + 10, jz);
  let x = jx; r = null;
  for (t = 0; t < 120 && !r; t += 1 / 30) { x -= 12 / 30; pop.passo(1 / 30, ctx); r = pol.passo(1 / 30, { x, z: jz, noCarro: true, velocidade: 12 }); }
  assert.equal(r, 'fugiu');
  assert.ok(t > POLICIA.desiste, 'só desiste depois de um tempo sem ver');
  void Posicao;
});

test('dívida: paga com a carteira, e parcela sem dinheiro atrasa e cresce', async () => {
  const { Ficha } = await import('../src/justica/justica.ts');
  const f = new Ficha();
  f.danificar('municipio', 'banco', 300);
  f.danificar('particular', 'carro', 500);
  assert.equal(f.pagar(350), 350, 'paga o que dá');
  assert.equal(f.total(), 450);
  assert.equal(f.dividas.length, 1, 'a mais antiga foi quitada');
  f.parcelar('particular', 3);
  let saldo = 160;
  const bolso = (v: number) => (saldo >= v ? ((saldo -= v), true) : false);
  f.virarDia(bolso); // paga 150
  assert.equal(saldo, 10);
  const antes = f.total();
  f.virarDia(bolso); // sem dinheiro: atrasa
  assert.ok(f.total() > antes, 'parcela atrasada faz a dívida crescer');
  assert.equal(f.pagar(10_000), Math.round(antes * 1.02));
  assert.equal(f.total(), 0);
});

test('vias de fato é contravenção: sem violência que leve à preventiva', async () => {
  const { INFRACOES } = await import('../src/justica/justica.ts');
  assert.equal(INFRACOES.vias_de_fato.contravencao, true);
  assert.equal(INFRACOES.vias_de_fato.violencia, false);
});
