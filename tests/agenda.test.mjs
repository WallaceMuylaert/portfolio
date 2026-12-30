import test from 'node:test';
import assert from 'node:assert/strict';
import { formata, formataHora, preenche, proximosDias } from '../src/lib/agenda.ts';
import { calcula } from '../src/lib/calculadora.ts';

const iso = (d) => d.toISOString().slice(0, 10);

test('a agenda começa amanhã e pula fim de semana e feriado', () => {
  const dias = proximosDias(new Date('2026-12-30T15:00:00Z')).map(iso);
  assert.deepEqual(dias.slice(0, 3), ['2026-12-31', '2027-01-04', '2027-01-05']);
  assert.equal(dias.length, 10);
});

test('o dia é o do Rio, mesmo quando no relógio mundial já virou', () => {
  // 01:00 em Londres do dia 6 ainda é 22:00 do dia 5 no Rio: amanhã é dia 6.
  assert.equal(iso(proximosDias(new Date('2027-01-06T01:00:00Z'))[0]), '2027-01-06');
});

test('dia e hora saem no idioma certo', () => {
  const d = proximosDias(new Date('2027-01-04T15:00:00Z'))[0];
  assert.equal(formata(d, 'pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), 'terça-feira, 5 de janeiro');
  assert.deepEqual(['pt-BR', 'en', 'es'].map((i) => formataHora(14, i)), ['14h', '2 PM', '14:00']);
  assert.equal(preenche('Meu nome é {nome}.', { nome: '$& Zé' }), 'Meu nome é $& Zé.');
});

test('calculadora: 5 horas por semana, 2 pessoas', () => {
  assert.deepEqual(calcula(5, 2), { total: 480, dias: 60, porPessoa: 30 });
});
