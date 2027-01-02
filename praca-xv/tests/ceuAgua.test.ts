import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapaNuvens, mapaOndas } from '../src/mundo/ruidoCeu.ts';

test('céu e água: ondas e nuvens ladrilham, variam e saem rápido', () => {
  const t0 = performance.now();
  const o = mapaOndas(256), n = mapaNuvens(256);
  const ms = performance.now() - t0;
  assert.ok(ms < 400, `${ms} ms`);
  // normais: média perto do plano (128,128,255), mas com ondas
  let sx = 0, sy = 0, var_ = 0;
  for (let i = 0; i < o.length; i += 4) { sx += o[i]; sy += o[i + 1]; var_ += Math.abs(o[i] - 128); }
  const k = o.length / 4;
  assert.ok(Math.abs(sx / k - 128) < 4 && Math.abs(sy / k - 128) < 4);
  assert.ok(var_ / k > 3, 'tem ondas');
  // nuvens: de 0 a 255, com parte acima e abaixo do limiar de céu limpo (0,62)
  let acima = 0;
  for (const v of n) if (v > 0.62 * 255) acima++;
  assert.ok(acima > 0.03 * n.length && acima < 0.5 * n.length, String(acima / n.length));
  // ladrilhável: a borda esquerda continua na direita sem degrau grande
  let salto = 0;
  for (let y = 0; y < 256; y++) salto = Math.max(salto, Math.abs(n[y * 256] - n[y * 256 + 255]));
  assert.ok(salto < 40, String(salto));
});
