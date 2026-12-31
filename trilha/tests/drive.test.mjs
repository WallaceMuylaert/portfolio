import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Monta a Trilha numa pasta temporária e confere o material do Drive
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-'));
execFileSync('node', [path.join(raiz, 'scripts', 'montar.mjs'), destino], { stdio: 'pipe' });
const meta = JSON.parse(fs.readFileSync(path.join(destino, 'dados.js'), 'utf8').replace(/^window\.TRILHA=/, '').replace(/;\n$/, ''));
const banco = (n) => JSON.parse(fs.readFileSync(path.join(destino, 'banco', n + '.json'), 'utf8'));

test('cada capítulo mantém as 6 questões de antes nas mesmas posições e ganha o banco depois delas', () => {
  for (const t of meta.top.filter((x) => !x.x)) {
    assert.equal(meta.q[t.id].length, 6, t.id);
    assert.equal(t.q, 6 + t.qb, t.id);
    assert.ok(t.qb >= 50, `${t.id} com ${t.qb} questões no banco`);
    assert.equal(banco('q-' + t.id).length, t.qb);
  }
});

test('toda aula completa listada tem arquivo e seções', () => {
  for (const t of meta.top.filter((x) => x.l)) {
    const l = banco('l-' + t.id);
    assert.ok(l.html.includes('data-h="0"'), t.id);
    assert.ok(t.h.length > 0, t.id);
  }
});

test('simulados das bancas trazem a matéria de cada questão e não trocam os ids antigos', () => {
  const ids = meta.sims.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 3), ['s1', 's2', 's3']);
  const materias = new Set(meta.subj.map((m) => m.id));
  for (const s of meta.sims.filter((x) => x.ext)) {
    const q = banco('q-' + s.id);
    assert.equal(q.length, s.n);
    assert.ok(q.every((x) => materias.has(x.m) && x.a >= 0 && x.a < x.o.length), s.id);
  }
});
