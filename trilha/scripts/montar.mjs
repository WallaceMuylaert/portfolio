#!/usr/bin/env node
// Monta a Trilha em dist/trilha depois do build do portfólio (script "postbuild").
// Junta as aulas e questões de trilha/conteudo em dados.js e empacota o login (src/conta.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const conteudo = path.join(raiz, 'conteudo');
const destino = process.argv[2] || path.join(raiz, '..', 'dist', 'trilha');
const ler = (...p) => fs.readFileSync(path.join(conteudo, ...p), 'utf8');
const exigir = (ok, msg) => { if (!ok) { console.error('Trilha: ' + msg); process.exit(1); } };

const base = JSON.parse(ler('base.json'));
const ids = new Set(base.capitulos.map((c) => c.id));

// linhas "capitulo|C ou E|frase|explicação"
const linhas = (arq) => ler(arq).split('\n').filter(Boolean).map((l) => {
  const p = l.split('|');
  exigir(p.length === 4 && ids.has(p[0]) && 'CE'.includes(p[1]), `linha inválida em ${arq}: ${l}`);
  return { id: p[0], g: p[1], s: p[2], w: p[3] };
});
const desafios = linhas('desafios.tsv');
const questoes = [...linhas('questoes-1.tsv'), ...linhas('questoes-2.tsv')];

// aulas curtas: "@capitulo", "# título", texto e, no fim, "? pergunta | resposta"
const so = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '');
const fora = new Set(['ana1|Validar', 'des1|Seleção', 'red7|P95 = 2 s', 'red7|ping']);
const curta = {};
for (const arq of fs.readdirSync(path.join(conteudo, 'aulas')).sort()) {
  for (const bloco of ler('aulas', arq).split(/^@/m).slice(1)) {
    const n = bloco.indexOf('\n'), id = bloco.slice(0, n), texto = bloco.slice(n + 1).trim();
    const corte = texto.lastIndexOf('\n? ');
    const c = texto.slice(0, corte).split(/^# /m).slice(1).map((x) => { const i = x.indexOf('\n'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
    const j = [];
    for (const [, corpo] of c) for (const m of corpo.matchAll(/^- \*([^*]+)\*(?: \([^)]*\))?: ([^\n]+)$/gm)) {
      const a = m[1], b = m[2].split('. ')[0].replace(/[.;]+$/, '').replaceAll('*', '');
      if (!fora.has(id + '|' + a) && b.length <= 62 && a.length <= 28 && !so(b).includes(so(a).slice(0, 5)) && !j.some((q) => q[0] === a || q[1] === b)) j.push([a, b]);
    }
    const d = desafios.filter((q) => q.id === id).map((q) => [q.s, q.g, q.w]);
    exigir(ids.has(id) && !curta[id] && c.length === 4 && d.length === 2, `capítulo ${id} incompleto`);
    curta[id] = { c, q: texto.slice(corte + 3).split(' | '), d, j: j.length >= 3 ? j : [] };
  }
}

const item = (q) => ({ s: q.s, o: ['Certo', 'Errado'], a: q.g === 'C' ? 0 : 1, w: q.w, ce: 1 });
const q = {};
for (const { id } of base.capitulos) {
  q[id] = [...questoes, ...desafios].filter((x) => x.id === id).map(item);
  exigir(curta[id] && q[id].length === 6, `capítulo ${id} precisa de aula e 6 questões`);
}

// simulados: 40 itens sorteados sempre do mesmo jeito, sem repetir, no peso de cada matéria em 2022
let semente = 2022;
const sorteio = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
const embaralha = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(sorteio() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const banco = Object.fromEntries(base.materias.map((m) => [m.id, embaralha(base.capitulos.filter((c) => c.s === m.id).flatMap((c) => q[c.id].map((x) => ({ ...x, m: m.id, t: c.id }))))]));
const total = base.materias.reduce((a, m) => a + m.w, 0);
const cota = base.materias.map((m) => ({ id: m.id, n: Math.floor((40 * m.w) / total), r: ((40 * m.w) / total) % 1 }));
for (const m of [...cota].sort((a, b) => b.r - a.r).slice(0, 40 - cota.reduce((a, m) => a + m.n, 0))) m.n++;
const sims = ['Primeiro ensaio', 'Meio do caminho', 'Reta final'].map((t, i) => {
  const id = 's' + (i + 1);
  q[id] = cota.flatMap((m) => banco[m.id].splice(0, m.n));
  exigir(q[id].length === 40, `simulado ${id} com ${q[id].length} itens`);
  return { id, t: t + ', 40 itens', k: 'ce', n: 40 };
});

const meta = {
  subj: base.materias,
  top: base.capitulos.map((c) => ({ ...c, h: [], q: q[c.id].length })),
  trail: base.etapas.map((t, i) => ({ t, sim: { 4: 's1', 8: 's2', 12: 's3' }[i] || null })),
  did: base.resumos, video: base.videos, vid: base.videosPorMateria, sims, curta, q,
};

fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(path.join(raiz, 'app'), destino, { recursive: true });
fs.writeFileSync(path.join(destino, 'dados.js'), 'window.TRILHA=' + JSON.stringify(meta) + ';\n');
await build({ entryPoints: [path.join(raiz, 'src', 'conta.js')], outfile: path.join(destino, 'conta.js'), bundle: true, format: 'esm', target: 'es2021', minify: true, legalComments: 'none', logLevel: 'error' });
console.log(`Trilha montada: ${meta.top.length} capítulos, ${meta.top.reduce((a, t) => a + t.q, 0)} questões, ${sims.length} simulados`);
