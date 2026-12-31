// Testa a física do carro de verdade, com o Rapier rodando no Node (sem navegador).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { FisicaCarro, MODELOS } from '../src/veiculos/fisicaCarro.ts';
import { GRUPO, grupos, type Rapier } from '../src/motor/fisica.ts';

const R = RAPIER as unknown as Rapier;
const DT = 1 / 60;

async function cenario() {
  await R.init();
  const mundo = new R.World({ x: 0, y: -9.81, z: 0 });
  mundo.timestep = DT;
  const chao = mundo.createRigidBody(R.RigidBodyDesc.fixed());
  mundo.createCollider(R.ColliderDesc.cuboid(500, 0.5, 500).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), chao);
  return mundo;
}

function rodar(mundo: InstanceType<Rapier['World']>, carros: FisicaCarro[], segundos: number, ctrl: (c: FisicaCarro) => [number, number, number, boolean]) {
  for (let i = 0; i < segundos / DT; i++) {
    for (const c of carros) { c.controlar(...ctrl(c), DT); c.passo(DT); }
    mundo.step();
  }
}

test('carro parado assenta na suspensão e fica de pé', async () => {
  const mundo = await cenario();
  const c = new FisicaCarro(R, mundo, MODELOS[1], 0, 0, 0);
  rodar(mundo, [c], 3, () => [0, 0, 0, false]);
  const y = c.corpo.translation().y;
  assert.ok(y > 0.4 && y < 1.2, `altura ${y}`);
  assert.equal(c.capotado(), false);
  assert.ok(Math.abs(c.velocidade()) < 0.2);
});

test('acelera para a frente (+z), vira e freia', async () => {
  const mundo = await cenario();
  const c = new FisicaCarro(R, mundo, MODELOS[1], 0, 0, 0);
  rodar(mundo, [c], 1, () => [0, 0, 0, false]);
  rodar(mundo, [c], 4, () => [1, 0, 0, false]);
  const v = c.velocidade(), p = c.corpo.translation();
  assert.ok(v > 8, `velocidade ${v}`);
  assert.ok(p.z > 15 && Math.abs(p.x) < 1.5, `posição ${p.x},${p.z}`);
  const rumo0 = c.rumo();
  rodar(mundo, [c], 1.5, () => [0.5, 1, 0, false]);
  const giro = c.rumo() - rumo0;
  assert.ok(giro > 0.3, `direção 1 vira para a esquerda (rumo aumenta): ${giro}`);
  assert.equal(c.capotado(), false);
  rodar(mundo, [c], 3.5, () => [0, 0, 1, false]);
  assert.ok(Math.abs(c.velocidade()) < 0.6, `parou: ${c.velocidade()}`);
});

test('batida entre dois carros gera força de contato e eles se empurram', async () => {
  const mundo = await cenario();
  const a = new FisicaCarro(R, mundo, MODELOS[1], 0, 0, 0);
  const b = new FisicaCarro(R, mundo, MODELOS[0], 0, 22, 0);
  const fila = new R.EventQueue(true);
  rodar(mundo, [a, b], 1, () => [0, 0, 0, false]);
  let maior = 0;
  for (let i = 0; i < 300; i++) {
    a.controlar(1, 0, 0, false, DT); a.passo(DT);
    b.controlar(0, 0, 0, false, DT); b.passo(DT);
    mundo.step(fila);
    fila.drainContactForceEvents((e) => { maior = Math.max(maior, e.totalForceMagnitude()); });
  }
  assert.ok(maior > 1e4, `força ${maior}`);
  assert.ok(b.corpo.translation().z > 23, 'o carro da frente foi empurrado');
});
