import test from 'node:test';
import assert from 'node:assert/strict';
import { periodo, roteiro } from '../src/lib/digitacao.ts';
import pt from '../src/idiomas/pt.ts';
import en from '../src/idiomas/en.ts';
import es from '../src/idiomas/es.ts';

const meio = () => 0.5;
const saudacoes = (r) => r.map((p) => p.linhas[0]);

test('o período sai da hora do visitante', () => {
  assert.deepEqual([4, 5, 11, 12, 17, 18, 23].map(periodo), ['noite', 'manha', 'manha', 'tarde', 'tarde', 'noite', 'noite']);
});

test('de manhã digita direto, sem apagar nada', () => {
  const r = roteiro('Bom dia!', 'Bom dia!', ['Seu trabalho'], meio);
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

test('inglês e espanhol também corrigem pelo começo igual', () => {
  const menor = (manha, certa) => {
    const s = saudacoes(roteiro(manha, certa, ['x'], meio));
    const engano = manha.replace(/!$/, '');
    return s.slice(s.indexOf(engano)).reduce((a, b) => (b.length < a.length ? b : a));
  };
  assert.equal(menor(en.entrada.manha, en.entrada.noite), 'Good ');
  assert.equal(menor(es.entrada.manha, es.entrada.tarde), '¡Buen');
});

test('todas as combinações terminam no texto certo, com pausas humanas e a última sem espera', () => {
  for (const { entrada: e } of [pt, en, es]) {
    for (const certa of [e.manha, e.tarde, e.noite]) {
      const r = roteiro(e.manha, certa, e.titulo);
      assert.deepEqual(r.at(-1).linhas, [certa, ...e.titulo]);
      assert.equal(r.at(-1).espera, 0);
      assert.ok(r.slice(0, -1).every((p) => p.espera >= 30 && p.espera <= 1200));
      const total = r.reduce((s, p) => s + p.espera, 0);
      assert.ok(total < 6000, `digitação longa demais: ${total}ms`);
    }
  }
});
