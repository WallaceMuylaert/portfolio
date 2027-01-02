// Batida só quando há impacto: carro encostado, apoiado no meio-fio ou parado não "bate" sozinho.
// (antes, a força do próprio peso virava batida a cada passo e espantava quem passava perto)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { FisicaCarro, modeloPorNome } from '../src/veiculos/fisicaCarro.ts';
import { VisualCarro } from '../src/veiculos/visualCarro.ts';
import { DetectorBatidas } from '../src/veiculos/batidas.ts';
import type { Carro } from '../src/veiculos/trafego.ts';
import { GRUPO, grupos, type Rapier } from '../src/motor/fisica.ts';

const R = RAPIER as unknown as Rapier;
const DT = 1 / 60;

async function cena() {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT;
  const f = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  // parede e meio-fio
  w.createCollider(R.ColliderDesc.cuboid(20, 2, 0.5).setTranslation(0, 2, 30).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), f);
  w.createCollider(R.ColliderDesc.cuboid(0.5, 0.08, 20).setTranslation(-8, 0.08, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  const carros: Carro[] = [];
  const novo = (nome: string, x: number, z: number) => {
    const m = modeloPorNome(nome)!;
    const fisica = new FisicaCarro(R, w, m, x, z, 0);
    const c: Carro = { id: carros.length, fisica, visual: new VisualCarro(m, m.cores[0]), ia: null, estacionado: true, freando: false };
    carros.push(c);
    return c;
  };
  return { w, carros, novo };
}

function rodar(w: InstanceType<Rapier['World']>, carros: Carro[], passos: number) {
  const fila = new R.EventQueue(true), det = new DetectorBatidas();
  const porColisor = new Map(carros.map((c) => [c.fisica.colisor.handle, c]));
  let batidas = 0, contatos = 0;
  for (let i = 0; i < passos; i++) {
    det.marcar(carros);
    for (const c of carros) c.fisica.passo(DT);
    w.step(fila);
    fila.drainContactForceEvents((ev) => {
      for (const c of [porColisor.get(ev.collider1()), porColisor.get(ev.collider2())]) {
        if (!c) continue;
        contatos++;
        if (det.avaliar(c)) batidas++;
      }
    });
  }
  return { batidas, contatos };
}

test('carros parados, encostados um no outro, na parede e em cima do meio-fio: nenhuma batida', async () => {
  const { w, carros, novo } = await cena();
  const parede = novo('Guanabara', 0, 0);
  parede.fisica.corpo.setTranslation({ x: 0, y: 1, z: 29.5 - parede.fisica.modelo.meio[2] }, true); // encostado na parede
  const a = novo('Pulga', 5, 0);
  const m = a.fisica.modelo;
  novo('Táxi carioca', 5, m.meio[2] * 2 + 0.02); // encostado atrás do Pulga
  novo('Circular', -8, 0); // ônibus com as rodas de um lado no meio-fio
  novo('Corisco', 10, 10);
  novo('Magrela', 12, 10);
  const { batidas } = rodar(w, carros, 60 * 8);
  assert.equal(batidas, 0);
});

test('bater de frente na parede a 40 km/h conta como batida, com força alta', async () => {
  const { w, carros, novo } = await cena();
  const c = novo('Guanabara', 0, 10);
  rodar(w, carros, 30);
  c.fisica.corpo.setLinvel({ x: 0, y: 0, z: 11 }, true);
  const det = new DetectorBatidas(), fila = new R.EventQueue(true);
  let maior = 0;
  for (let i = 0; i < 120; i++) {
    det.marcar(carros); c.fisica.passo(DT); w.step(fila);
    fila.drainContactForceEvents(() => { const b = det.avaliar(c); if (b) maior = Math.max(maior, b.forca); });
  }
  assert.ok(maior > 0.5, `força da batida ${maior.toFixed(2)}`);
});

test('raspão de manobra (carro a 5 km/h encostando na parede) não conta como batida', async () => {
  const { w, carros, novo } = await cena();
  const c = novo('Guanabara', 0, 29.5 - 3.2);
  rodar(w, carros, 30);
  c.fisica.corpo.setLinvel({ x: 0, y: 0, z: 1.4 }, true);
  const det = new DetectorBatidas(), fila = new R.EventQueue(true);
  let n = 0;
  for (let i = 0; i < 120; i++) { det.marcar(carros); c.fisica.passo(DT); w.step(fila); fila.drainContactForceEvents(() => { if (det.avaliar(c)) n++; }); }
  assert.equal(n, 0);
});
