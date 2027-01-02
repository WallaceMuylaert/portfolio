import test from 'node:test';
import assert from 'node:assert/strict';
import { acaoDoLance, carrega, inicial, joga, pontua, possivel, salva } from '../src/porco/motor.ts';

const partida = (...nomes) => joga(nomes.reduce((e, nome) => joga(e, { tipo: 'adicionar', nome }), inicial()), { tipo: 'iniciar' });
const seguidas = (e, ...acoes) => acoes.reduce(joga, e);

test('só começa com dois jogadores ou mais', () => {
  const um = joga(inicial(), { tipo: 'adicionar', nome: '  Ana  ' });
  assert.equal(joga(um, { tipo: 'iniciar' }).tela, 'preparo');
  assert.equal(um.jogadores[0].nome, 'Ana');
  assert.equal(joga(um, { tipo: 'adicionar', nome: '   ' }).jogadores.length, 1);
  assert.equal(partida('Ana', 'Bia').tela, 'jogo');
});

test('os pontos da rodada só entram no total quando a pessoa para', () => {
  const e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 10 }, { tipo: 'somar', pontos: 5 });
  assert.equal(e.rodada, 15);
  assert.equal(e.jogadores[0].total, 0);
  assert.equal(possivel(e), 15);
  const parou = joga(e, { tipo: 'parar' });
  assert.deepEqual([parou.jogadores[0].total, parou.vez, parou.rodada], [15, 1, 0]);
});

test('Pig Out perde a rodada e Makin Bacon zera o total', () => {
  let e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 20 }, { tipo: 'parar' }, { tipo: 'somar', pontos: 40 }, { tipo: 'pigOut' });
  assert.deepEqual(e.jogadores.map((j) => j.total), [20, 0]);
  assert.equal(e.vez, 0);
  e = seguidas(e, { tipo: 'somar', pontos: 5 }, { tipo: 'makinBacon' });
  assert.deepEqual([e.jogadores[0].total, e.vez], [0, 1]);
});

test('chegar a 100 no meio da rodada já dá a vitória', () => {
  const e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 60 }, { tipo: 'parar' }, { tipo: 'pigOut' }, { tipo: 'somar', pontos: 40 });
  assert.equal(e.ativo, false);
  assert.deepEqual(e.fim, { vencedor: 'Ana', pontos: 100, acumulado: 60, rodada: 40, porWO: false });
  assert.deepEqual([e.rodada, possivel(e), e.jogadores[0].total], [0, 100, 100]);
  assert.equal(joga(e, { tipo: 'somar', pontos: 5 }), e, 'com o jogo encerrado, ponto não entra');
});

test('desfazer volta a jogada, até a que deu a vitória', () => {
  const antes = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 60 }, { tipo: 'parar' }, { tipo: 'pigOut' });
  const venceu = joga(antes, { tipo: 'somar', pontos: 60 });
  const volta = joga(venceu, { tipo: 'desfazer' });
  assert.deepEqual({ ...volta, historico: [] }, { ...antes, historico: [] });
  assert.equal(volta.ativo, true);
  assert.equal(joga(inicial(), { tipo: 'desfazer' }).tela, 'preparo');
});

test('WO tira quem está na vez, e o último que sobra vence', () => {
  let e = seguidas(partida('Ana', 'Bia', 'Caio'), { tipo: 'parar' }, { tipo: 'parar' }, { tipo: 'wo' });
  assert.deepEqual(e.jogadores.map((j) => j.nome), ['Ana', 'Bia']);
  assert.equal(e.vez, 0);
  e = joga(e, { tipo: 'wo' });
  assert.equal(e.fim?.vencedor, 'Bia');
  assert.equal(e.fim?.porWO, true);
  const mais = joga(e, { tipo: 'maisJogadores' });
  assert.deepEqual([mais.tela, mais.jogadores.length], ['preparo', 1]);
});

test('nova rodada zera os pontos e mantém os jogadores', () => {
  const e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 60 }, { tipo: 'somar', pontos: 60 }, { tipo: 'novaRodada' });
  assert.deepEqual(e.jogadores.map((j) => j.total), [0, 0]);
  assert.deepEqual([e.ativo, e.fim, e.historico.length], [true, null, 0]);
});

test('a partida guardada volta igual, e lixo vira partida nova', () => {
  const e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 15 });
  const volta = carrega(salva(e));
  assert.deepEqual({ ...volta, historico: [] }, { ...e, historico: [] });
  assert.equal(volta.historico.length, 1);
  for (const lixo of [null, '', '{', '{"v":9}', '{"v":1,"jogadores":[{"nome":1}]}']) assert.deepEqual(carrega(lixo), inicial());
});

test('a pontuação pelas quedas segue a tabela', () => {
  const p = (a, b, enc) => { const l = pontua(a, b, enc); return l.tipo === 'pontos' ? l.pontos : l.tipo; };
  assert.equal(p('ladoPinta', 'ladoPinta'), 1);
  assert.equal(p('ladoLiso', 'ladoLiso'), 1);
  assert.equal(p('ladoPinta', 'ladoLiso'), 'pigOut');
  assert.equal(p('ladoLiso', 'trotter'), 5);
  assert.equal(p('razorback', 'ladoPinta'), 5);
  assert.equal(p('snouter', 'ladoLiso'), 10);
  assert.equal(p('ladoPinta', 'jowler'), 15);
  assert.equal(p('trotter', 'trotter'), 20);
  assert.equal(p('razorback', 'razorback'), 20);
  assert.equal(p('snouter', 'snouter'), 40);
  assert.equal(p('jowler', 'jowler'), 60);
  assert.equal(p('trotter', 'razorback'), 10, 'posições diferentes somam');
  assert.equal(p('snouter', 'jowler'), 25);
  assert.equal(p('trotter', 'snouter', true), 'makinBacon');
  assert.deepEqual(acaoDoLance(pontua('jowler', 'jowler')), { tipo: 'somar', pontos: 60 });
  assert.deepEqual(acaoDoLance(pontua('ladoPinta', 'ladoLiso')), { tipo: 'pigOut' });
});

test('quem entra pela sala vira jogador uma vez só, e no meio da partida só assiste', async () => {
  const { placarPara } = await import('../src/porco/sala.ts');
  let e = joga(inicial(), { tipo: 'adicionar', nome: 'Ana' });
  e = joga(e, { tipo: 'adicionar', nome: 'Bia', id: 'aparelho-bia' });
  e = joga(e, { tipo: 'adicionar', nome: 'Bianca', id: 'aparelho-bia' });
  assert.deepEqual(e.jogadores.map((j) => j.nome), ['Ana', 'Bianca']);
  e = joga(e, { tipo: 'iniciar' });
  assert.equal(joga(e, { tipo: 'adicionar', nome: 'Caio', id: 'aparelho-caio' }).jogadores.length, 2);
  assert.equal(placarPara(e, 'aparelho-bia').voce, 1);
  assert.equal(placarPara(e, 'aparelho-caio').voce, -1);
  assert.equal(placarPara(e, undefined).voce, -1);
  assert.ok(!('id' in placarPara(e, 'x').jogadores[1]), 'o id de um aparelho não vai para os outros');
  const volta = carrega(salva(e));
  assert.equal(volta.jogadores[1].id, 'aparelho-bia');
});

test('a sala só aceita mensagens no formato combinado', async () => {
  const { leMensagem, codigoValido, novoCodigo } = await import('../src/porco/sala.ts');
  assert.deepEqual(leMensagem({ t: 'entrar', id: 'abc-123456', nome: 'Carla' }), { t: 'entrar', id: 'abc-123456', nome: 'Carla' });
  assert.equal(leMensagem({ t: 'entrar', id: 'abc-123456', nome: '   ' }), null);
  assert.equal(leMensagem({ t: 'entrar', id: '<script>', nome: 'x' }), null);
  assert.equal(leMensagem({ t: 'apagar', id: 'abc-123456' }), null);
  assert.equal(leMensagem('oi'), null);
  assert.equal(leMensagem({ t: 'entrar', id: 'abc-123456', nome: 'x'.repeat(99) }).nome.length, 24);
  assert.ok(codigoValido(novoCodigo()));
  assert.ok(!codigoValido('AB0O'));
});

test('cada passo do tour aponta para uma parte que existe na página', async () => {
  const fs = await import('node:fs');
  const fonte = ['src/pages/Porco.tsx'].map((f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  const tourTs = fs.readFileSync(new URL('../src/porco/Tour.tsx', import.meta.url), 'utf8');
  const alvos = [...tourTs.matchAll(/alvo: '([\w-]+)'/g)].map((m) => m[1]);
  assert.ok(alvos.length >= 8);
  for (const a of alvos) assert.ok(fonte.includes(`data-tour="${a}"`), `falta data-tour="${a}" na página`);
});
