import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import type { EstadoEntrada } from '../src/motor/entrada.ts';

test('a pé: fica no chão, acelera, para, pula, sobe meio-fio e para na parede', async () => {
  const R = RAPIER as never as typeof RAPIER;
  await R.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  const c = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -0.96, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), c);
  w.createCollider(R.ColliderDesc.cuboid(5, 3, 0.3).setTranslation(0, 3, 40).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), c);
  w.createCollider(R.ColliderDesc.cuboid(5, 0.075, 2).setTranslation(0, 0.115, 20).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), c);
  const j = new Jogador(R as never, w, fabricaProcedural(), 0, 0);
  const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });
  const passo = (e: EstadoEntrada, n: number) => { for (let i = 0; i < n; i++) { j.andar(1 / 60, e, [0, 1]); w.step(); } };
  passo(E({}), 300);
  assert.ok(Math.abs(j.y - 0.04) < 0.01, `parado afundou: y ${j.y}`);
  let t = 0; while (j.velocidadeAPe < 3.2 && t < 200) { passo(E({ my: 1 }), 1); t++; }
  assert.ok(t / 60 < 0.5, 'chega a correr em menos de meio segundo');
  passo(E({ my: 0.4 }), 60);
  assert.ok(j.velocidadeAPe > 1.2 && j.velocidadeAPe < 1.8, 'joystick pela metade anda');
  t = 0; while (j.velocidadeAPe > 0.05 && t < 200) { passo(E({}), 1); t++; }
  assert.ok(t / 60 < 0.3, 'para rápido');
  let topo = 0; passo(E({ pular: true }), 1); for (let i = 0; i < 90; i++) { passo(E({}), 1); topo = Math.max(topo, j.y); }
  assert.ok(topo > 0.5 && topo < 0.9, `pulo de ${topo}`);
  let meioFio = 0;
  for (let i = 0; i < 900; i++) { passo(E({ my: 1 }), 1); if (j.z > 18.5 && j.z < 21.5) meioFio = Math.max(meioFio, j.y); }
  assert.ok(Math.abs(meioFio - 0.19) < 0.02, `subiu no meio-fio: ${meioFio}`);
  assert.ok(j.z > 39 && j.z < 39.5, `parou na parede em z ${j.z}`);
  assert.ok(Math.abs(j.y - 0.04) < 0.01, 'desceu do meio-fio');
});

test('a pé: não atravessa outras pessoas e avisa em quem esbarrou, com a velocidade', async () => {
  const { CorposFisicos } = await import('../src/npc/corposFisicos.ts');
  const R = RAPIER as never as typeof RAPIER;
  await R.init();
  for (const correndo of [false, true]) {
    const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
    const c = w.createRigidBody(R.RigidBodyDesc.fixed());
    w.createCollider(R.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.46, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), c);
    const npcs = new CorposFisicos(R as never, w, 4);
    const j = new Jogador(R as never, w, fabricaProcedural(), 0, 0);
    const pessoa = { eid: 7, x: 0, y: 0.04, z: 8, deitada: false };
    let esbarrou = 0, velNoEsbarrao = 0;
    for (let i = 0; i < 240; i++) {
      npcs.atualizar([pessoa], j.x, j.z);
      j.andar(1 / 60, { mx: 0, my: 1, correr: correndo, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0 }, [0, 1]);
      for (const t of j.esbarroes) if (npcs.pessoa(t.colisor) === 7) { esbarrou++; velNoEsbarrao = Math.max(velNoEsbarrao, t.vel); }
      w.step();
    }
    assert.ok(j.z < 8 - 0.5, `atravessou a pessoa: z ${j.z}`);
    assert.ok(esbarrou > 0, 'não avisou do esbarrão');
    if (correndo) assert.ok(velNoEsbarrao >= 5, `em disparada derruba: ${velNoEsbarrao}`);
    else assert.ok(velNoEsbarrao < 5, 'andando não derruba');
  }
});
