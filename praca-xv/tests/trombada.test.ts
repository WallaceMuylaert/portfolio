// Derrubar uma pessoa não derruba quem vem atrás: a cápsula física que trocou de dono
// não pode deixar um "fantasma" no lugar de quem caiu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { CorposFisicos, type PessoaFisica } from '../src/npc/corposFisicos.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import type { EstadoEntrada } from '../src/motor/entrada.ts';

const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });

test('correndo em fila: derruba o da frente e o de trás (4 m depois) não é tocado', async () => {
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  w.createCollider(R.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), w.createRigidBody(R.RigidBodyDesc.fixed()));
  // uma cápsula só: força a troca de dono assim que o da frente cai
  const corpos = new CorposFisicos(R as never, w, 1);
  const j = new Jogador(R as never, w, fabricaProcedural(), 0, 0);
  const pessoas: PessoaFisica[] = [{ eid: 1, x: 0, y: 0, z: 2.2, deitada: false }, { eid: 2, x: 0, y: 0, z: 9, deitada: false }];
  const atingidos: number[] = [];
  for (let i = 0; i < 150; i++) {
    corpos.atualizar(pessoas, j.x, j.z);
    j.andar(1 / 60, E({ my: 1, correr: true }), [0, 1]);
    for (const t of j.esbarroes) {
      const eid = corpos.pessoa(t.colisor);
      if (eid < 0 || atingidos.includes(eid)) continue;
      atingidos.push(eid);
      const p = pessoas.find((q) => q.eid === eid)!;
      assert.ok(Math.hypot(p.x - j.x, p.z - j.z) < 1, `pessoa ${eid} "atingida" a ${Math.hypot(p.x - j.x, p.z - j.z).toFixed(1)} m de distância`);
      p.deitada = true; // caiu: sai da lista de cápsulas
    }
    w.step();
    if (j.z > 7.5) break; // para antes de chegar no de trás
  }
  assert.deepEqual(atingidos, [1]);
});
