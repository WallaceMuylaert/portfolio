import test from 'node:test';
import assert from 'node:assert/strict';
import pt from '../src/idiomas/pt.ts';
import en from '../src/idiomas/en.ts';
import es from '../src/idiomas/es.ts';
import { COMUNS_EN, COMUNS_ES, EXEMPLOS_EN, EXEMPLOS_ES } from '../src/idiomas/exemplos.ts';
import { classifica, treina } from '../src/lib/classificador.ts';

const forma = (v) => (Array.isArray(v) ? v.map(forma) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, forma(v[k])])) : typeof v);

test('inglês e espanhol têm as mesmas partes do português', () => {
  assert.deepEqual(forma(en), forma(pt));
  assert.deepEqual(forma(es), forma(pt));
});

test('títulos e descrições cabem no resultado do Google', () => {
  for (const { seo, publicos } of [pt, en, es]) {
    const p = Object.values(publicos);
    for (const t of [seo.titulo, seo.casosTitulo, ...p.map((x) => x.seoTitulo)]) assert.ok(t.length <= 60, `${t.length}: ${t}`);
    for (const d of [seo.descricao, seo.casosDescricao, ...p.map((x) => x.seoDescricao)]) assert.ok(d.length >= 110 && d.length <= 170, `${d.length}: ${d}`);
  }
});

// A quarta mensagem é dúbia de propósito, para mostrar que a dúvida vai para uma pessoa.
test('a fila da triagem vai para os lugares certos nos três idiomas', () => {
  const certo = ['saude', 'tributos', 'cidade', 'pessoa', 'servidor', 'contratos'];
  const modelos = [[pt, treina()], [en, treina(EXEMPLOS_EN, new Set(COMUNS_EN))], [es, treina(EXEMPLOS_ES, new Set(COMUNS_ES))]];
  for (const [t, m] of modelos) {
    const r = t.triagem.fila.map((f) => classifica(f, m));
    assert.deepEqual(r.map((x) => (x.duvida ? 'pessoa' : x.ordem[0].id)), certo, JSON.stringify(r.map((x) => [x.ordem[0], x.ordem[1]])));
  }
});
