#!/usr/bin/env node
// Monta a Trilha em dist/trilha depois do build do portfólio (script "postbuild").
// Junta as aulas e questões de trilha/conteudo em dados.js e empacota o login (src/conta.js).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const conteudo = path.join(raiz, 'conteudo');
const destino = process.argv[2] || path.join(raiz, '..', 'dist', 'trilha');
const ler = (...p) => fs.readFileSync(path.join(conteudo, ...p), 'utf8');
const exigir = (ok, msg) => { if (!ok) { console.error('Trilha: ' + msg); process.exit(1); } };

const base = JSON.parse(ler('base.json'));
const ids = new Set(base.capitulos.map((c) => c.id));
const SUBS = new Set(base.materias.map((m) => m.id));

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

// material completo do Drive (pasta Concurso PGE): aula inteira e banco de questões de cada capítulo,
// cadernos extras e simulados das bancas. Fica em arquivos separados, baixados só quando a pessoa abre.
// As 6 questões de cada capítulo continuam nas posições 0 a 5, e o banco vem depois: o progresso salvo não muda.
const drive = path.join(conteudo, 'drive');
const indice = JSON.parse(ler('drive', 'indice.json'));
const gz = (n) => { const f = path.join(drive, n + '.gz'); return fs.existsSync(f) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(f))) : null; };
const tem = (n) => fs.existsSync(path.join(drive, n + '.gz'));
const arquivos = {};
const bancas = (lista) => Object.entries(lista.reduce((a, x) => (x.b && (a[x.b] = (a[x.b] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
const doDrive = (id, h, mais) => {
  const qb = gz('q-' + id) || [];
  if (qb.length) arquivos['q-' + id] = qb;
  for (const l of [id, mais?.id].filter(Boolean)) if (tem('l-' + l)) arquivos['l-' + l] = gz('l-' + l);
  for (const x of qb) exigir(x.s && Array.isArray(x.o) && x.a >= 0 && x.a < x.o.length, `questão inválida em q-${id}`);
  return { h: h || [], qb: qb.length, b: bancas(qb), l: tem('l-' + id) ? 1 : 0, ...(mais && tem('l-' + mais.id) ? { mais } : {}) };
};
const extras = indice.extras.map((x) => { exigir(SUBS.has(x.s), `matéria ${x.s} do extra ${x.id}`); const d = doDrive(x.id, x.h); return { id: x.id, s: x.s, t: x.t, x: 1, ...d, q: d.qb }; });
const simsDrive = indice.simulados.map((x) => {
  const qs = gz('q-' + x.id); exigir(qs?.length, `simulado ${x.id} sem questões`);
  for (const y of qs) exigir(SUBS.has(y.m), `matéria ${y.m} no simulado ${x.id}`);
  arquivos['q-' + x.id] = qs; return { id: x.id, t: x.t, k: x.k, n: qs.length, qb: qs.length, ext: 1 };
});

const meta = {
  subj: base.materias,
  top: [...base.capitulos.map((c) => { const i = indice.capitulos[c.id] || {}, d = doDrive(c.id, i.h, i.mais); return { ...c, ...d, q: q[c.id].length + d.qb }; }), ...extras],
  trail: base.etapas.map((t, i) => ({ t, sim: { 4: 's1', 8: 's2', 12: 's3' }[i] || null })),
  nov: (indice.novidades || []).slice(0, 5).map((n) => ({ ...n, itens: n.itens.filter((x) => extras.some((e) => e.id === x.id) || ids.has(x.id)) })), did: base.resumos, video: base.videos, vid: base.videosPorMateria, sims: [...sims, ...simsDrive], curta, q,
};

fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(path.join(raiz, 'app'), destino, { recursive: true });
fs.mkdirSync(path.join(destino, 'banco'));
for (const [n, v] of Object.entries(arquivos)) fs.writeFileSync(path.join(destino, 'banco', n + '.json'), JSON.stringify(v));
fs.writeFileSync(path.join(destino, 'dados.js'), 'window.TRILHA=' + JSON.stringify(meta) + ';\n');
await build({ entryPoints: [path.join(raiz, 'src', 'conta.js')], outfile: path.join(destino, 'conta.js'), bundle: true, format: 'esm', target: 'es2021', minify: true, legalComments: 'none', logLevel: 'error' });
console.log(`Trilha montada: ${base.capitulos.length} capítulos e ${extras.length} cadernos extras, ${meta.top.reduce((a, t) => a + t.q, 0)} questões, ${meta.sims.length} simulados, ${Object.keys(arquivos).filter((n) => n[0] === 'l').length} aulas completas`);
