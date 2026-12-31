// Câmera e jogador sem tranco: com a física em passos fixos, o que se desenha tem que andar
// liso em qualquer taxa de tela (60, 90, 120 Hz, quadros irregulares).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Interpolador, simularLaco } from '../src/motor/interpolacao.ts';

const tranco = (xs: number[]) => {
  // variação do deslocamento de um quadro para o outro (andando reto, o ideal é zero)
  let pior = 0;
  for (let i = 10; i < xs.length; i++) pior = Math.max(pior, Math.abs((xs[i] - xs[i - 1]) - (xs[i - 1] - xs[i - 2])));
  return pior;
};

for (const hz of [90, 120, 144]) test(`tela de ${hz} Hz andando a 4 m/s: sem interpolar trepida, interpolando fica liso`, () => {
  const sem = tranco(simularLaco(hz, 3, 4, false)), com = tranco(simularLaco(hz, 3, 4, true));
  assert.ok(sem > 0.05, `sem interpolar o tranco seria ${sem.toFixed(3)} m`);
  assert.ok(com < 0.002, `interpolado ainda dá tranco de ${com.toFixed(4)} m`);
});

test('quadros irregulares (celular): interpolado o tranco cai mais de 5 vezes', () => {
  const sem = tranco(simularLaco(60, 3, 4, false, 0.006)), com = tranco(simularLaco(60, 3, 4, true, 0.006));
  assert.ok(com * 5 < sem, `sem ${sem.toFixed(3)} · com ${com.toFixed(3)}`);
});

test('interpolador: meio caminho entre as poses, e teleporte não arrasta', () => {
  const it = new Interpolador();
  const p = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  it.guardar(1, p);
  const meio = it.desenhar(1, { ...p, x: 1 }, 0.5);
  assert.equal(meio.x, 0.5);
  const longe = it.desenhar(1, { ...p, x: 50 }, 0.5);
  assert.equal(longe.x, 50);
});
