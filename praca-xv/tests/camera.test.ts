// Câmera: não sacode andando por degrau, faixa de piso ou árvore; prédio aproxima a câmera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { CameraSeguir } from '../src/motor/camera.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';

async function cena() {
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const w = new R.World({ x: 0, y: -9.81, z: 0 });
  const fixo = w.createRigidBody(R.RigidBodyDesc.fixed());
  return { R, w, fixo };
}

test('andando sobre piso irregular (2 a 4 cm) a câmera quase não sobe e desce', async () => {
  const { R, w } = await cena();
  const c = new CameraSeguir(R as never, w, 1);
  const ys: number[] = [];
  for (let i = 0; i < 240; i++) {
    const yPe = (i % 10 < 5 ? 0.04 : 0.0) + (i % 3) * 0.01; // faixas de piso e emendas
    c.atualizar(1 / 60, 0, yPe, i * 0.055, 0, 0, 0, false, 3.3);
    if (i > 60) ys.push(c.camera.position.y);
  }
  // sacudida = quanto a altura foge da média dos quadros em volta (a câmera pode subir devagar
  // quando volta para trás do jogador; o que incomoda é o vai e vem rápido)
  let sacudida = 0;
  for (let i = 10; i < ys.length - 10; i++) {
    const media = ys.slice(i - 10, i + 11).reduce((a, b) => a + b, 0) / 21;
    sacudida = Math.max(sacudida, Math.abs(ys[i] - media));
  }
  assert.ok(sacudida < 0.008, `câmera sacudiu ${(sacudida * 100).toFixed(1)} cm`);
});

test('árvore entre o jogador e a câmera não puxa a câmera; parede de prédio puxa', async () => {
  const { R, w, fixo } = await cena();
  const c = new CameraSeguir(R as never, w, 1);
  for (let i = 0; i < 120; i++) { c.atualizar(1 / 60, 0, 0, 0, 0, 0, 0, false, 0); w.step(); }
  const longe = c.camera.position.distanceTo({ x: 0, y: 1.6, z: 0 } as never);
  // tronco de árvore (vem na malha da arte, grupo do chão) bem no caminho da câmera
  const p = c.camera.position;
  w.createCollider(R.ColliderDesc.cylinder(2, 0.25).setTranslation(p.x * 0.5, 1, p.z * 0.5).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), fixo);
  w.step();
  for (let i = 0; i < 60; i++) c.atualizar(1 / 60, 0, 0, 0, 0, 0, 0, false, 0);
  const comArvore = c.camera.position.distanceTo({ x: 0, y: 1.6, z: 0 } as never);
  assert.ok(Math.abs(comArvore - longe) < 0.05, `árvore puxou a câmera de ${longe.toFixed(2)} para ${comArvore.toFixed(2)} m`);
  w.createCollider(R.ColliderDesc.cuboid(5, 5, 0.3).setTranslation(p.x * 0.6, 2, p.z * 0.6).setRotation({ x: 0, y: Math.sin(Math.atan2(p.x, p.z) / 2), z: 0, w: Math.cos(Math.atan2(p.x, p.z) / 2) }).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), fixo);
  w.step();
  for (let i = 0; i < 30; i++) c.atualizar(1 / 60, 0, 0, 0, 0, 0, 0, false, 0);
  const comPredio = c.camera.position.distanceTo({ x: 0, y: 1.6, z: 0 } as never);
  assert.ok(comPredio < longe * 0.75, `prédio não aproximou a câmera (${comPredio.toFixed(2)} m)`);
});
