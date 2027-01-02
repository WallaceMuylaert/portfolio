// Quem cai e é ajudado levanta onde o corpo ficou, e não aparece em outro lugar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Vector3, PerspectiveCamera } from 'three';
import { lerHumanos, PASTA } from './humanos-node.ts';
import { montarFabrica } from '../src/humanos/modelo.ts';
import { Multidao, type PessoaVisivel } from '../src/humanos/multidao.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Posicao, Visual, Necess, Mente, Queda, Vida, type Contexto } from '../src/npc/populacao.ts';
import { Acao } from '../src/npc/mente.ts';
import { hasComponent } from 'bitecs';

for (const [nome, saude] of [['de saúde boa', 1], ['machucada (uma senhora)', 0.15]] as const)
test(`derrubada e ajudada, ${nome}: levanta onde o corpo caiu e segue dali, sem pular de lugar nem sumir`, { skip: !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos', timeout: 120000 }, async () => {
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  const { GRUPO, grupos } = await import('../src/motor/fisica.ts');
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const mundo = new R.World({ x: 0, y: -9.81, z: 0 }); mundo.timestep = 1 / 60;
  mundo.createCollider(R.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), mundo.createRigidBody(R.RigidBodyDesc.fixed()));
  const { arq } = await lerHumanos();
  const m = new Multidao(montarFabrica(arq), 8, 10);
  m.fisica = { R: R as never, mundo };
  const nav = montarNavegacao(ESBOCO, montarRede(ESBOCO));
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 20);
  const ctx: Contexto = { hora: 12, jogador: { x: 1000, z: 1000, vx: 0, vz: 0, aPe: true }, carros: [] };
  const vitima = pop.nascer(0, -30);
  for (let i = 0; i < 4; i++) { const e = pop.nascer(3 + i, -30); Necess.medo[e] = 0; }
  const cam = new PerspectiveCamera(); cam.position.set(0, 3, -38);
  const pessoas: PessoaVisivel[] = [];
  const v = new Vector3();
  const dt = 1 / 60;
  const passo = () => {
    pop.passo(dt, ctx);
    pessoas.length = 0;
    for (const e of pop.vivos) pessoas.push({ eid: e, queda: pop.impulsoQueda(e), x: Posicao.x[e], z: Posicao.z[e], y: Visual.y[e], rumo: Posicao.rumo[e], anim: Visual.anim[e], ritmo: Visual.ritmo[e], inclinacao: Visual.inclinacao[e], aparencia: pop.aparencias[e] });
    m.atualizar(dt, pessoas, cam, 800);
    for (const [e, p] of m.posicoes) pop.posicionar(e, p.x, p.z, p.rumo);
    mundo.step();
  };
  for (let i = 0; i < 10; i++) passo();
  Vida.saude[vitima] = saude;
  pop.atropelar(vitima, 0, 5);
  const ap = pop.aparencias[vitima];
  let ajudada = false, ultimoQuadril: { x: number; z: number } | null = null;
  let antes: Vector3 | null = null, maiorPulo = 0, ondeLevantou: Vector3 | null = null;
  for (let i = 0; i < 60 * 40; i++) {
    passo();
    for (const e of pop.vivos) if (Mente.acao[e] === Acao.Ajudar) ajudada = true;
    const caida = hasComponent(pop.mundo, vitima, Queda);
    if (caida && Visual.anim[vitima] === 'caido') { const p = m.posicoes.get(vitima); if (p) ultimoQuadril = { x: p.x, z: p.z }; }
    assert.ok(pop.vivos.includes(vitima) && pop.aparencias[vitima] === ap, 'sumiu depois de levantar');
    if (!m.cabeca(vitima, v)) continue;
    if (Visual.anim[vitima] !== 'caido') {
      if (!ondeLevantou) ondeLevantou = v.clone();
      if (antes) maiorPulo = Math.max(maiorPulo, Math.hypot(v.x - antes.x, v.z - antes.z));
      antes = v.clone();
    }
    if (!caida && ondeLevantou && i % 60 === 0 && antes && Visual.anim[vitima] !== 'levantar') break;
  }
  assert.ok(ajudada, 'alguém foi ajudar');
  assert.ok(ultimoQuadril && ondeLevantou, 'caiu como corpo mole e levantou');
  const d = Math.hypot(ondeLevantou!.x - ultimoQuadril!.x, ondeLevantou!.z - ultimoQuadril!.z);
  assert.ok(d < 0.6, `levantou a ${d.toFixed(2)} m do corpo`);
  assert.ok(maiorPulo < 0.3, `pulou ${maiorPulo.toFixed(2)} m de um quadro para o outro`);
});
