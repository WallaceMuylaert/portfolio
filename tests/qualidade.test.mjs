import test from 'node:test';
import assert from 'node:assert/strict';
import { NIVEIS, criaRitmo, nivelInicial } from '../src/lib/qualidade.ts';

test('todo aparelho recebe um nível de 3D, do leve ao alto', () => {
  assert.equal(nivelInicial({ lenta: true, toque: false }), 0);
  assert.equal(nivelInicial({ lenta: false, placa: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))', toque: false }), 0);
  assert.equal(nivelInicial({ lenta: false, placa: 'Adreno 610', toque: true, nucleos: 8, memoria: 4 }), 1);
  assert.equal(nivelInicial({ lenta: false, placa: 'NVIDIA GeForce RTX 3060', toque: false, nucleos: 12, memoria: 8 }), 2);
  assert.equal(nivelInicial({ lenta: false, toque: false, nucleos: 2 }), 0);
  assert.deepEqual(NIVEIS.map((n) => n.nome), ['leve', 'medio', 'alto']);
});

test('o ritmo desce um degrau quando os quadros atrasam ou seguram a página', () => {
  const r = criaRitmo(5, 2);
  const roda = (intervalo, custo, fps) => Array.from({ length: 7 }, () => r.mede(intervalo, custo, fps)).filter(Boolean);
  assert.deepEqual(roda(16.7, 3, 60), []);
  assert.deepEqual(roda(40, 3, 60), ['desce']);
  r.zera();
  assert.deepEqual(roda(33, 30, 30), ['desce']); // no prazo, mas segurando a página demais
});
