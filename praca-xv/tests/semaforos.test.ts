// Semáforos: os dois grupos de um cruzamento nunca ficam verdes juntos; carro para no
// vermelho e atravessa o amarelo se não dá para parar; pedestre atravessa com o verde certo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Semaforos, CICLO } from '../src/veiculos/semaforos.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

test('nunca dois verdes ao mesmo tempo, e cada grupo tem a sua vez no ciclo', () => {
  const rede = existsSync(MAPA) ? montarRede(JSON.parse(readFileSync(MAPA, 'utf8'))) : montarRede(ESBOCO);
  const s = new Semaforos(rede);
  assert.ok(s.cruzamentos.size > 0, 'há cruzamentos com sinal');
  for (const c of s.cruzamentos.values()) {
    const viuVerde = [false, false];
    for (s.t = 0; s.t < CICLO; s.t += 0.25) {
      const a = s.luzGrupo(c, 0).luz, b = s.luzGrupo(c, 1).luz;
      assert.ok(!(a !== 'vermelho' && b !== 'vermelho'), `cruzamento ${c.no} com os dois grupos abertos em t=${s.t}`);
      if (a === 'verde') viuVerde[0] = true;
      if (b === 'verde') viuVerde[1] = true;
    }
    assert.deepEqual(viuVerde, [true, true]);
  }
});

test('motorista: para no vermelho; no amarelo para se dá, passa se está em cima', () => {
  assert.equal(Semaforos.deveParar('vermelho', 20, 10), true);
  assert.equal(Semaforos.deveParar('verde', 5, 10), false);
  assert.equal(Semaforos.deveParar('amarelo', 40, 10), true);
  assert.equal(Semaforos.deveParar('amarelo', 3, 12), false);
  assert.equal(Semaforos.deveParar('vermelho', -2, 5), false, 'já dentro do cruzamento: sai dele');
});

test('pedestre: atravessa junto com o verde da direção em que anda, espera no contrário', () => {
  const rede = montarRede(existsSync(MAPA) ? JSON.parse(readFileSync(MAPA, 'utf8')) : ESBOCO);
  const s = new Semaforos(rede);
  const c = [...s.cruzamentos.values()][0];
  const dx = Math.sin(c.eixo), dz = Math.cos(c.eixo); // anda alinhado com o grupo 0
  s.t = (CICLO - c.fase + 1) % CICLO; // começo do verde do grupo 0
  assert.equal(s.luzGrupo(c, 0).luz, 'verde');
  assert.equal(s.pedestrePode(c.x + 6, c.z, dx, dz), true);
  assert.equal(s.pedestrePode(c.x + 6, c.z, dz, -dx), false, 'atravessando na frente dos carros que estão no verde');
});
