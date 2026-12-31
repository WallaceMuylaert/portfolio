// Gente espalhada: ninguém dentro de ninguém, e nada de bolo de gente no mesmo ponto
// (nem na chuva, quando todo mundo corre para as coberturas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

async function medir(chuva: number) {
  const { montarRede } = await import('../src/mundo/rede.ts');
  const { montarNavegacao } = await import('../src/mundo/navegacao.ts');
  const { Populacao, Posicao } = await import('../src/npc/populacao.ts');
  const { Eventos } = await import('../src/motor/eventos.ts');
  const mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 170);
  const c = mapa.lugares.find((l: { nome?: string }) => /chafariz/i.test(l.nome ?? ''));
  const ctx = { hora: 12, jogador: { x: c.x, z: c.z, vx: 0, vz: 0, aPe: true }, carros: [] };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(170, ctx, 90);
  pop.chuva = chuva;
  // um vendedor guiado de fora (como os ambulantes) indo e vindo no meio do povo
  const vend = pop.nascerControlado(c.x, c.z);
  const ida = [[c.x - 25, c.z], [c.x + 25, c.z]].filter(([x, z]) => nav.grade.andavel(x, z));
  let alvo = 0;
  let soma = 0, n = 0, pior = 0, sobrepostos = 0;
  for (let i = 0; i < 30 * 150; i++) {
    if (ida.length) {
      const [tx, tz] = ida[alvo % ida.length], ex = tx - Posicao.x[vend], ez = tz - Posicao.z[vend], l = Math.hypot(ex, ez);
      if (l < 2) alvo++; else pop.guiar(vend, ex / l, ez / l, 1, 1 / 30, 'andar');
    }
    pop.passo(1 / 30, ctx); pop.prepararCampos(); pop.trabalharCampos();
    if (i > 30 * 60 && i % 30 === 0) {
      const v = pop.vivos.filter((e) => !pop.caida(e));
      for (const a of v) {
        let viz = 0;
        for (const b of v) if (a !== b) { const d = Math.hypot(Posicao.x[a] - Posicao.x[b], Posicao.z[a] - Posicao.z[b]); if (d < 1.5) viz++; if (d < 0.5 && a < b) sobrepostos++; }
        soma += viz; n++; pior = Math.max(pior, viz);
      }
    }
  }
  return { media: soma / n, pior, sobrepostos };
}

test('dia normal: ninguém dentro de ninguém e sem bolos', { skip: !existsSync(MAPA) && 'sem o mapa', timeout: 240000 }, async () => {
  const m = await medir(0);
  assert.equal(m.sobrepostos, 0, `${m.sobrepostos} pares um dentro do outro`);
  assert.ok(m.pior <= 6, `bolo de ${m.pior + 1} pessoas em 1,5 m`);
});

test('chuva: as coberturas enchem sem empilhar gente (antes eram 19 num ponto)', { skip: !existsSync(MAPA) && 'sem o mapa', timeout: 240000 }, async () => {
  const m = await medir(0.9);
  assert.equal(m.sobrepostos, 0, `${m.sobrepostos} pares um dentro do outro`);
  assert.ok(m.media < 2.2, `em média ${m.media.toFixed(2)} vizinhos a menos de 1,5 m`);
  assert.ok(m.pior <= 7, `bolo de ${m.pior + 1} pessoas em 1,5 m`);
});
