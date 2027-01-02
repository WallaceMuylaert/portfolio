// Sol e sombra: a sombra não "ferve" quando o jogador anda (o mapa de sombra só anda em passos
// de um pixel dele) e o sol nasce a leste, fica alto ao meio-dia e tem cor quente no fim da tarde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, Vector3 } from 'three';
import { alvoDaSombra, corDoSol, eixosDaLuz, solDaHora } from '../src/mundo/luz.ts';

test('o alvo da sombra anda em passos de um pixel do mapa, nos eixos da luz', () => {
  const dir = solDaHora(10).direcao.clone();
  const { direita, cima } = eixosDaLuz(dir);
  const texel = (2 * 45) / 1024;
  const a = alvoDaSombra(new Vector3(10, 0, 5), dir, 45, 1024);
  for (let k = 1; k < 30; k++) {
    const b = alvoDaSombra(new Vector3(10 + k * 0.013, 0, 5 + k * 0.007), dir, 45, 1024);
    for (const eixo of [direita, cima]) {
      const passos = (b.dot(eixo) - a.dot(eixo)) / texel;
      assert.ok(Math.abs(passos - Math.round(passos)) < 1e-6, 'moveu meio pixel');
    }
  }
});

test('sol: alto ao meio-dia, baixo e laranja no fim da tarde', () => {
  assert.ok(solDaHora(12).altura > 0.99);
  assert.ok(Math.abs(solDaHora(12).direcao.length() - 1) < 1e-9);
  assert.ok(solDaHora(17.5).altura < 0.2);
  const meio = corDoSol(1, new Color()), fim = corDoSol(0.05, new Color());
  assert.ok(fim.r > fim.b * 1.5 && meio.b > fim.b, 'fim de tarde mais quente');
});
