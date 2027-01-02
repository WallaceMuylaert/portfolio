import test from 'node:test';
import assert from 'node:assert/strict';
import { duracao, expande, mostraBoasVindas, NOME, SIGLA } from '../src/lib/boasVindas.ts';
import pt from '../src/idiomas/pt.ts';
import en from '../src/idiomas/en.ts';
import es from '../src/idiomas/es.ts';

test('as iniciais viram o nome, uma letra por vez, sem pular nem voltar', () => {
  const q = expande();
  assert.equal(q[0], SIGLA);
  assert.equal(q.at(-1), NOME);
  assert.deepEqual(q.slice(0, 3), ['WB', 'Wa B', 'Wal B']);
  assert.ok(q.includes('Wallace B') && q.includes('Wallace Ba'));
  for (let i = 2; i < q.length; i++) assert.equal(q[i].length, q[i - 1].length + 1, `${q[i - 1]} -> ${q[i]}`);
});

test('as boas-vindas duram menos de 2 segundos', () => {
  assert.ok(duracao() < 2000, String(duracao()));
});

test('quem vê as boas-vindas', () => {
  const base = { caminho: '/', jaViu: false, quieto: false, demorou: false };
  assert.equal(mostraBoasVindas(base), true);
  assert.equal(mostraBoasVindas({ ...base, caminho: '/casos' }), true);
  assert.equal(mostraBoasVindas({ ...base, caminho: '/para-advogados' }), true);
  assert.equal(mostraBoasVindas({ ...base, jaViu: true }), false, 'uma vez por aba');
  assert.equal(mostraBoasVindas({ ...base, quieto: true }), false, 'menos movimento');
  assert.equal(mostraBoasVindas({ ...base, demorou: true }), false, 'internet lenta já esperou');
  assert.equal(mostraBoasVindas({ ...base, caminho: '/porco' }), false, 'o jogo abre direto');
  assert.equal(mostraBoasVindas({ ...base, caminho: '/admin' }), false, 'o painel abre direto');
  assert.equal(mostraBoasVindas({ ...base, caminho: '/porcos' }), true);
});

test('o recado de boas-vindas existe nos três idiomas', () => {
  for (const t of [pt, en, es]) assert.ok(t.seo.ola.length > 5 && t.seo.ola.length < 40, t.seo.ola);
});
