import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { descreveExpediente, formata, formataHora, gruposDoExpediente, horasDoDia, preenche, proximosDias } from '../src/lib/agenda.ts';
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

test('horário de atendimento: cada dia só oferece horas que terminam até fechar', () => {
  const [segunda, quarta] = [new Date(Date.UTC(2027, 0, 4, 12)), new Date(Date.UTC(2027, 0, 6, 12))];
  assert.deepEqual(horasDoDia(segunda), [9, 10, 11, 14, 15, 16, 17]);
  assert.deepEqual(horasDoDia(quarta), [10, 11, 14, 15, 16, 17, 18]);
  assert.deepEqual(horasDoDia(new Date(Date.UTC(2027, 0, 9, 12))), []); // sábado
});

test('horário de atendimento sai agrupado no idioma da página', () => {
  const t = { faixa: '{abre} às {fecha}', fechado: 'fechado' };
  assert.deepEqual(descreveExpediente('pt-BR', t), ['Segunda, terça e quinta: 9h às 18h', 'Quarta e sexta: 10h às 19h', 'Sábado e domingo: fechado']);
  assert.equal(descreveExpediente('en', { faixa: '{abre} to {fecha}', fechado: 'closed' })[1], 'Wednesday and Friday: 10 AM to 7 PM');
});

test('os dados para o Google no index.html batem com o horário de atendimento', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const pessoa = ld['@graph'].find((n) => n['@type'] === 'Person');
  const NOMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hh = (h) => `${String(h).padStart(2, '0')}:00:00-03:00`;
  const esperado = gruposDoExpediente().filter(([, e]) => e).map(([dias, e]) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: dias.map((d) => NOMES[d]), opens: hh(e[0]), closes: hh(e[1]) }));
  assert.deepEqual(pessoa.contactPoint.hoursAvailable, esperado);
});
