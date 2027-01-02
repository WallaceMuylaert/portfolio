import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAS, gerarCorpo, REGIAO } from '../src/humanos/corpo.ts';

test('todas as formas de corpo têm a mesma topologia', () => {
  const base = gerarCorpo(FORMAS[0]);
  for (const f of FORMAS) {
    const m = gerarCorpo(f);
    assert.equal(m.posicao.length, base.posicao.length);
    assert.deepEqual(m.indice, base.indice);
  }
  assert.ok(base.posicao.length / 3 < 4000, `${base.posicao.length / 3} vértices`);
});

test('pesos somam 1 e os triângulos do tronco apontam para fora', () => {
  const m = gerarCorpo(FORMAS[2]);
  const n = m.posicao.length / 3;
  for (let i = 0; i < n; i++) {
    const s = m.pesos[i * 4] + m.pesos[i * 4 + 1] + m.pesos[i * 4 + 2] + m.pesos[i * 4 + 3];
    assert.ok(Math.abs(s - 1) < 1e-4);
  }
  let fora = 0, total = 0;
  const P = (i: number) => [m.posicao[i * 3], m.posicao[i * 3 + 1], m.posicao[i * 3 + 2]];
  for (let t = 0; t < m.indice.length; t += 3) {
    const [a, b, c] = [P(m.indice[t]), P(m.indice[t + 1]), P(m.indice[t + 2])];
    if (m.regiao[m.indice[t]] !== REGIAO.TRONCO) continue;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1], nz = u[0] * v[1] - u[1] * v[0];
    const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[2] + b[2] + c[2]) / 3 + 0.01;
    total++;
    if (nx * cx + nz * cz > 0) fora++;
  }
  assert.ok(fora / total > 0.9, `${fora}/${total}`);
});

test('altura do corpo ~1,75 m e pés no chão', () => {
  const m = gerarCorpo(FORMAS[0]);
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 1; i < m.posicao.length; i += 3) { ymin = Math.min(ymin, m.posicao[i]); ymax = Math.max(ymax, m.posicao[i]); }
  assert.ok(ymin > -0.01 && ymin < 0.03, `pé ${ymin}`);
  assert.ok(ymax > 1.74 && ymax < 1.82, `topo ${ymax}`);
});

test('todas as partes (braços, pernas, cabeça, sapatos, tampas) com faces para fora', async () => {
  const { JUNTA, PAI } = await import('../src/humanos/esqueleto.ts');
  const m = gerarCorpo({ feminino: false, porte: 1, cabeloLongo: true });
  const segs: number[][][] = [];
  for (let i = 1; i < JUNTA.length; i++) segs.push([JUNTA[PAI[i]], JUNTA[i]]);
  segs.push([[0.24, 0.915, 0], [0.25, 0.74, 0]], [[-0.24, 0.915, 0], [-0.25, 0.74, 0]]); // mãos
  segs.push([[0.1, 0.05, -0.05], [0.1, 0.04, 0.17]], [[-0.1, 0.05, -0.05], [-0.1, 0.04, 0.17]]); // pés
  segs.push([[0, 1.6, 0], [0, 1.72, 0]]); // cabeça
  const perto = (p: number[]) => {
    let melhor = [0, 0, 0], d = Infinity;
    for (const [a, b] of segs) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2));
      const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
      const dd = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (dd < d) { d = dd; melhor = q; }
    }
    return melhor;
  };
  const P = (i: number) => [m.posicao[i * 3], m.posicao[i * 3 + 1], m.posicao[i * 3 + 2]];
  const porRegiao = new Map<number, [number, number]>();
  for (let t = 0; t < m.indice.length; t += 3) {
    const [a, b, c] = [P(m.indice[t]), P(m.indice[t + 1]), P(m.indice[t + 2])];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-9) continue;
    const ct = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const q = perto(ct);
    const r = m.regiao[m.indice[t]];
    const [ok, tot] = porRegiao.get(r) ?? [0, 0];
    porRegiao.set(r, [ok + ((ct[0] - q[0]) * n[0] + (ct[1] - q[1]) * n[1] + (ct[2] - q[2]) * n[2] > 0 ? 1 : 0), tot + 1]);
  }
  for (const [r, [ok, tot]] of porRegiao) {
    if (r === REGIAO.OLHO || r === REGIAO.CABELO_LONGO || r === REGIAO.TRONCO || r === REGIAO.QUADRIL) continue; // fora do eixo de um osso só (o tronco tem teste próprio)
    assert.ok(ok / tot > 0.8, `região ${r}: ${ok}/${tot}`);
  }
});
