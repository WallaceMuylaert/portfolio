import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desempenho, engasgo } from '../src/veiculos/motorDano.ts';

test('motor com dano: fumaça preta não passa de 40 km/h e pegando fogo para', () => {
  const vmax = 37; // o sedã: 133 km/h novo
  const kmh = (d: number) => desempenho(d, vmax).velMax * 3.6;
  assert.ok(Math.abs(kmh(0) - 133.2) < 0.1);
  assert.ok(kmh(0.3) > 110, 'batidinha quase não muda');
  assert.ok(kmh(0.6) < 90, 'fumaça branca já pesa');
  assert.ok(kmh(0.75) <= 40.01, `fumaça preta: ${kmh(0.75)}`);
  assert.ok(kmh(0.9) < 30);
  assert.equal(desempenho(0.96, vmax).forca, 0);
  // nunca aumenta com mais dano
  let antes = Infinity;
  for (let d = 0; d <= 0.95; d += 0.01) { const v = kmh(d); assert.ok(v <= antes + 1e-9, `subiu em ${d}`); antes = v; }
});

test('motor com fumaça preta engasga parte do tempo, e inteiro nunca', () => {
  const frac = (d: number) => { let on = 0; for (let i = 0; i < 1200; i++) on += engasgo(d, i * 0.05); return on / 1200; };
  assert.equal(frac(0.5), 1);
  assert.ok(frac(0.76) < 0.98 && frac(0.76) > 0.7, String(frac(0.76)));
  assert.ok(frac(0.94) < frac(0.76));
});
