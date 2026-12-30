import test from 'node:test';
import assert from 'node:assert/strict';
import { ANTES, periodo, roteiro } from '../src/lib/digitacao.ts';
import pt from '../src/idiomas/pt.ts';
import en from '../src/idiomas/en.ts';
import es from '../src/idiomas/es.ts';

const meio = () => 0.5;
const saudacoes = (r) => r.map((p) => p.linhas[0]);

test('o período sai da hora do visitante', () => {
  assert.deepEqual([0, 4, 5, 11, 12, 17, 18, 23].map(periodo), ['madrugada', 'madrugada', 'manha', 'manha', 'tarde', 'tarde', 'noite', 'noite']);
});

test('de manhã digita direto, sem apagar nada', () => {
  const r = roteiro(null, 'Bom dia!', ['Seu trabalho'], meio);
  const s = saudacoes(r);
  assert.ok(s.every((t, i) => i === 0 || t.length >= s[i - 1].length));
  assert.equal(r.at(-1).linhas.join('|'), 'Bom dia!|Seu trabalho');
});

test('de tarde escreve "Bom dia", apaga até "Bo" e corrige para "Boa tarde!"', () => {
  const s = saudacoes(roteiro('Bom dia!', 'Boa tarde!', ['x'], meio));
  assert.ok(s.includes('Bom dia'));
  assert.ok(!s.includes('Bom dia!'), 'o "!" não entra no engano');
  assert.ok(s.includes('Bo'));
  const depois = s.slice(s.indexOf('Bom dia'));
  assert.equal(Math.min(...depois.map((t) => t.length)), 2, 'apaga só até "Bo"');
  assert.equal(s.at(-1), 'Boa tarde!');
});

test('de noite escreve "Boa tarde" e apaga só o "tarde"', () => {
  const s = saudacoes(roteiro('Boa tarde!', 'Boa noite!', ['x'], meio));
  assert.ok(s.includes('Boa tarde'));
  assert.ok(!s.some((t) => t.startsWith('Bom')), 'nada de "Bom dia" de noite');
  const depois = s.slice(s.indexOf('Boa tarde'));
  assert.equal(Math.min(...depois.map((t) => t.length)), 4, 'apaga só até "Boa "');
  assert.equal(s.at(-1), 'Boa noite!');
});

test('a escada: manhã direto, tarde vem da manhã, noite vem da tarde', () => {
  assert.deepEqual(ANTES, { manha: null, tarde: 'manha', noite: 'tarde', madrugada: 'noite' });
  const s = saudacoes(roteiro('Boa noite!', 'Boa madrugada!', ['x'], meio));
  assert.ok(s.includes('Boa noite') && s.includes('Boa ') && s.at(-1) === 'Boa madrugada!');
});

test('inglês e espanhol também corrigem pelo começo igual', () => {
  const menor = (manha, certa) => {
    const s = saudacoes(roteiro(manha, certa, ['x'], meio));
    const engano = manha.replace(/!$/, '');
    return s.slice(s.indexOf(engano)).reduce((a, b) => (b.length < a.length ? b : a));
  };
  assert.equal(menor(en.entrada.tarde, en.entrada.noite), 'Good ');
  assert.equal(menor(en.entrada.manha, en.entrada.tarde), 'Good ');
  assert.equal(menor(es.entrada.manha, es.entrada.tarde), '¡Buen');
  assert.equal(menor(es.entrada.tarde, es.entrada.noite), '¡Buenas ');
});

test('todas as combinações terminam no texto certo, com pausas humanas e a última sem espera', () => {
  for (const { entrada: e } of [pt, en, es]) {
    for (const quando of ['manha', 'tarde', 'noite', 'madrugada']) {
      const certa = e[quando];
      const r = roteiro(ANTES[quando] && e[ANTES[quando]], certa, e.titulo, () => 1); // pior caso: toda tecla no ritmo mais lento
      assert.deepEqual(r.at(-1).linhas, [certa, ...e.titulo]);
      assert.equal(r.at(-1).espera, 0);
      assert.ok(r.slice(0, -1).every((p) => p.espera >= 30 && p.espera <= 1200));
      const total = r.reduce((s, p) => s + p.espera, 0);
      assert.ok(total < 6500, `digitação longa demais: ${total}ms (${quando})`);
    }
  }
});
