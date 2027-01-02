import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Carteira, PRECOS } from '../src/jogador/carteira.ts';

test('carteira: ganha, paga só se tiver, guarda e formata', () => {
  const c = new Carteira(10);
  const vistos: number[] = [];
  c.aoMudar = (m) => vistos.push(m.valor);
  assert.equal(c.pagar(PRECOS.lanche, 'lanche'), true);
  assert.equal(c.saldo, 2);
  assert.equal(c.pagar(PRECOS.lanche, 'lanche'), false, 'sem dinheiro não paga');
  assert.equal(c.saldo, 2);
  c.ganhar(40, 'missão');
  assert.deepEqual(vistos, [-8, 40]);
  const mem = new Map<string, string>();
  const g = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  c.salvar(g);
  assert.equal(Carteira.carregar(g).saldo, 42);
  mem.set('pracaViva.carteira', '{lixo');
  assert.equal(Carteira.carregar(g).saldo, 50);
  assert.equal(Carteira.formatar(1234), 'R$ 1.234');
});
