import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeValido } from '../../netlify/functions/trilha-api.mts';

test('aceita nomes simples', () => ['ana', 'ana.rio', 'Bia_22'].forEach((n) => assert.ok(nomeValido(n), n)));
test('recusa nomes curtos, longos, com símbolos ou reservados', () =>
  ['', 'ab', 'a'.repeat(21), 'joão', 'a b c', '.ana', '<b>x</b>', 'Admin', 'suporte'].forEach((n) => assert.ok(!nomeValido(n), n)));
