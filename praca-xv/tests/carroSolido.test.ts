// O jogador não atravessa carro do trânsito: parado bloqueia, devagar empurra, rápido derruba.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import { Trafego } from '../src/veiculos/trafego.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { contatoComCarro } from '../src/veiculos/contatoPessoa.ts';
import type { EstadoEntrada } from '../src/motor/entrada.ts';

const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });

async function cena() {
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  w.createCollider(R.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), w.createRigidBody(R.RigidBodyDesc.fixed()));
  const t = new Trafego(R as never, w, montarRede(ESBOCO), new Group(), new Eventos(), 0);
  return { R, w, t };
}

test('andando e correndo contra um carro do trânsito parado: não atravessa', async () => {
  const { R, w, t } = await cena();
  const c = t.criar(0, 6, Math.PI / 2, { faixa: t['rede'].faixas[0], proxima: undefined, s: 0, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 });
  for (let i = 0; i < 60; i++) { c.fisica.passo(1 / 60); w.step(); }
  const j = new Jogador(R as never, w, fabricaProcedural(), 0, 0);
  for (let i = 0; i < 60 * 4; i++) { j.andar(1 / 60, E({ my: 1, correr: true }), [0, 1]); for (const k of t.carros) k.fisica.passo(1 / 60); w.step(); }
  const p = c.fisica.corpo.translation();
  const [, , mz] = c.fisica.modelo.meio, [mx] = c.fisica.modelo.meio;
  // o carro está de lado (rumo 90°): a largura dele fica no eixo z
  assert.ok(j.z < p.z - mx + 0.05, `entrou no carro: jogador em z=${j.z.toFixed(2)}, lataria começa em ${(p.z - mx).toFixed(2)} (meio comprimento ${mz})`);
});

test('carro devagar empurra para fora; rápido e vindo na direção derruba', () => {
  const carro = { x: 0, z: 0, rumo: 0, mx: 0.9, mz: 2.2, vx: 0, vz: 1 };
  const k1 = contatoComCarro(0.2, 2.3, 0.3, carro);
  assert.equal(k1.tipo, 'empurra');
  if (k1.tipo === 'empurra') assert.ok(k1.dz > 0, 'empurrado para a frente do carro');
  const k2 = contatoComCarro(0.1, 2.3, 0.3, { ...carro, vz: 9 });
  assert.equal(k2.tipo, 'derruba');
  assert.equal(contatoComCarro(3, 0, 0.3, carro).tipo, 'nada');
});

test('derrubado: voa com o carro, cai e levanta sozinho', async () => {
  const { R, w } = await cena();
  const j = new Jogador(R as never, w, fabricaProcedural(), 0, 0);
  for (let i = 0; i < 20; i++) { j.andar(1 / 60, E({}), [0, 1]); w.step(); }
  assert.ok(j.derrubar(0, 8));
  let maxZ = 0, viuCaido = false;
  for (let i = 0; i < 60 * 4; i++) { j.andar(1 / 60, E({ my: 1 }), [0, 1]); w.step(); maxZ = Math.max(maxZ, j.z); if (j.humano.atual === 'caido') viuCaido = true; }
  assert.ok(maxZ > 1, `foi jogado ${maxZ.toFixed(1)} m`);
  assert.ok(viuCaido);
  assert.equal(j.caido <= 0, true, 'levantou');
});
