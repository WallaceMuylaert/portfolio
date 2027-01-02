import test from 'node:test';
import assert from 'node:assert/strict';
import { POSICOES, acaoDoLance, carrega, inicial, joga, pontua, possivel, salva } from '../src/porco/motor.ts';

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
  assert.deepEqual(e.fim, { vencedor: 'Ana', pontos: 100, acumulado: 60, rodada: 40, porWO: false, indice: 0 });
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

test('com menos de dois jogadores, zerar tudo não reabre a partida e ninguém quebra o placar', () => {
  let e = seguidas(partida('Ana', 'Bia'), { tipo: 'wo' });
  assert.equal(e.fim?.vencedor, 'Bia');
  assert.equal(joga(e, { tipo: 'zerarTudo' }), e);
  e = { ...e, ativo: true };
  e = joga(e, { tipo: 'wo' });
  assert.deepEqual([e.jogadores.length, e.ativo], [0, false]);
  for (const a of ['parar', 'pigOut', 'makinBacon']) assert.equal(joga(e, { tipo: a }), e);
  assert.equal(joga(e, { tipo: 'somar', pontos: 5 }), e);
});

test('a lista aceita no máximo 12 jogadores', () => {
  let e = inicial();
  for (let i = 0; i < 20; i++) e = joga(e, { tipo: 'adicionar', nome: 'J' + i, id: 'aparelho-' + i });
  assert.equal(e.jogadores.length, 12);
});

test('um histórico estragado é descartado inteiro, sem derrubar o jogo', () => {
  const e = seguidas(partida('Ana', 'Bia'), { tipo: 'somar', pontos: 15 });
  const d = JSON.parse(salva(e));
  d.historico.push({});
  const volta = carrega(JSON.stringify(d));
  assert.deepEqual([volta.historico.length, volta.rodada, volta.jogadores.length], [0, 15, 2]);
  assert.equal(joga(volta, { tipo: 'desfazer' }), volta);
});

test('o vencedor fica marcado pela posição, mesmo com nomes repetidos', () => {
  const e = seguidas(partida('Ana', 'Ana'), { tipo: 'parar' }, { tipo: 'somar', pontos: 60 }, { tipo: 'somar', pontos: 60 });
  assert.deepEqual([e.fim?.vencedor, e.fim?.indice], ['Ana', 1]);
  assert.equal(carrega(salva(e)).fim?.indice, 1);
});

test('a sala aceita o pedido de aviso e o sinal de página escondida, no formato certo', async () => {
  const { leMensagem } = await import('../src/porco/sala.ts');
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(20) } };
  assert.deepEqual(leMensagem({ t: 'push', id: 'aparelho-1', sub }), { t: 'push', id: 'aparelho-1', sub });
  assert.equal(leMensagem({ t: 'push', id: 'aparelho-1', sub: { ...sub, endpoint: 'http://x' } }), null);
  assert.equal(leMensagem({ t: 'push', id: 'aparelho-1', sub: { endpoint: sub.endpoint } }), null);
  assert.deepEqual(leMensagem({ t: 'visivel', id: 'aparelho-1', v: false }), { t: 'visivel', id: 'aparelho-1', v: false });
  assert.equal(leMensagem({ t: 'visivel', id: 'aparelho-1', v: 'não' }), null);
});

test('o aviso de vez tem limite: um a cada 8 segundos e 150 por dia', async () => {
  const { podeAvisar } = await import('../netlify/functions/porco-api.mts');
  const t0 = Date.UTC(2027, 0, 2, 12);
  const a = podeAvisar(null, t0);
  assert.deepEqual(a, { t: t0, dia: '2027-01-02', n: 1 });
  assert.equal(podeAvisar(a, t0 + 5000), null);
  assert.equal(podeAvisar(a, t0 + 9000).n, 2);
  assert.equal(podeAvisar({ t: t0, dia: '2027-01-02', n: 150 }, t0 + 60000), null);
  assert.equal(podeAvisar({ t: t0, dia: '2027-01-01', n: 150 }, t0 + 60000).n, 1, 'no dia seguinte a conta recomeça');
});

test('o manifesto da sala abre o app direto nela e recusa endereço estranho', async () => {
  const { manifesto } = await import('../netlify/functions/porco-api.mts');
  const r = manifesto(new URLSearchParams({ sala: 'ABCD', aparelho: 'aparelho-123' }));
  const m = await r.json();
  assert.equal(m.start_url, '/porco?sala=ABCD&aparelho=aparelho-123');
  assert.equal(m.scope, '/porco');
  assert.equal(manifesto(new URLSearchParams({ sala: 'AB0O', aparelho: 'aparelho-123' })).status, 400);
  assert.equal(manifesto(new URLSearchParams({ sala: 'ABCD', aparelho: '<script>' })).status, 400);
});

test('pontos digitados: só números inteiros e positivos entram', () => {
  const e = partida('Ana', 'Bia');
  assert.equal(joga(e, { tipo: 'somar', pontos: 25 }).rodada, 25);
  for (const ruim of [0, -5, 2.5, NaN, Infinity]) assert.equal(joga(e, { tipo: 'somar', pontos: ruim }), e);
});

test('os botões de Pontos direto valem o mesmo que as quedas desenhadas neles', () => {
  for (const p of POSICOES) {
    const [a, b = 'ladoPinta'] = p.desenho;
    assert.equal(pontua(a, b).pontos, p.pontos, p.nome);
  }
  assert.equal(new Set(POSICOES.map((p) => p.nome)).size, POSICOES.length);
});
