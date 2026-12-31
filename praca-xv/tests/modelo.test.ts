import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { lerHumanos, PASTA } from './humanos-node.ts';
import { montarFabrica } from '../src/humanos/modelo.ts';
import { Multidao } from '../src/humanos/multidao.ts';

test('gente: homem e mulher animam, trocam de roupa e de cabelo, caem e levantam', { skip: !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos' }, async () => {
  const { arq } = await lerHumanos();
  const fab = montarFabrica(arq);
  assert.ok(fab.quedaAnimada);
  const h = fab.criar();
  const v = new Vector3();
  const caixa = () => {
    h.raiz.updateMatrixWorld(true);
    const c = new Box3();
    for (const { malha } of h.malhas()) {
      const p = malha.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p as never, i); malha.applyBoneTransform(i, v); v.applyMatrix4(malha.matrixWorld); c.expandByPoint(v); }
    }
    return c;
  };
  for (const forma of [2, 7]) {
    h.vestir({ forma, escala: 1, pele: 2, cabelo: 3, topo: 4, baixo: 1, sapato: 0, mangaLonga: false, pernaDeFora: true, careca: false, idade: 40 });
    for (const anim of ['parado', 'andar', 'correr', 'sentado', 'conversar', 'ajudar', 'pular', 'dirigir', 'assustado', 'comer', 'acenar', 'tropecar']) {
      h.tocar(anim, 0); h.atualizar(0.4);
      const c = caixa();
      assert.ok(c.max.y > 0.9 && c.max.y < 2.1, `${forma}/${anim}: topo em ${c.max.y.toFixed(2)}`);
      // no pulo as pernas pendem abaixo da raiz: o corpo está no ar
      if (anim !== 'pular') assert.ok(c.min.y > -0.15, `${forma}/${anim}: pé afunda ${c.min.y.toFixed(2)}`);
    }
    // em pé tem altura de gente
    h.tocar('parado', 0); h.atualizar(0.1);
    const alt = caixa().max.y;
    assert.ok(alt > 1.55 && alt < 1.95, `altura ${alt.toFixed(2)}`);
    h.tocar('caido', 0); for (let i = 0; i < 40; i++) h.atualizar(0.1);
    assert.ok(caixa().max.y < 0.8, 'deitado no chão depois de cair');
    h.tocar('levantar', 0); for (let i = 0; i < 40; i++) h.atualizar(0.1);
    assert.ok(caixa().max.y > 1.4, 'de pé depois de levantar');
  }
  // a multidão monta as poses de longe a partir do modelo
  const m = new Multidao(fab, 4, 20);
  assert.ok(m.grupo.children.length > 4);
});

test('corpo mole: quem é derrubado cai pela física, assenta no chão e levanta onde caiu', { skip: !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos' }, async () => {
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  const { GRUPO, grupos } = await import('../src/motor/fisica.ts');
  const { PerspectiveCamera } = await import('three');
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const mundo = new R.World({ x: 0, y: -9.81, z: 0 }); mundo.timestep = 1 / 60;
  mundo.createCollider(R.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), mundo.createRigidBody(R.RigidBodyDesc.fixed()));
  const { arq } = await lerHumanos();
  const m = new Multidao(montarFabrica(arq), 4, 10);
  m.fisica = { R: R as never, mundo };
  const cam = new PerspectiveCamera(); cam.position.set(0, 2, -6);
  const ap = { forma: 2, escala: 1, pele: 2, cabelo: 3, topo: 4, baixo: 1, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 40 };
  const pessoa = { eid: 1, x: 0, y: 0, z: 0, rumo: Math.PI, anim: 'parado', ritmo: 0, inclinacao: 0, aparencia: ap } as Parameters<Multidao['atualizar']>[1][number];
  m.atualizar(1 / 60, [pessoa], cam, 800);
  // derrubada para +z a 6 m/s
  pessoa.anim = 'caido'; pessoa.queda = [0, 2, 6];
  let x = 0, z = 0, maxY = 0;
  for (let i = 0; i < 240; i++) {
    if (i > 10) pessoa.queda = undefined;
    m.atualizar(1 / 60, [pessoa], cam, 800);
    mundo.step();
    const p = m.posicoes.get(1);
    if (p) { x = p.x; z = p.z; assert.ok(Number.isFinite(x) && Number.isFinite(z)); }
  }
  assert.ok(z > 1, `foi jogada para a frente: z ${z.toFixed(2)}`);
  // levanta: a pessoa fica de pé perto de onde o corpo estava
  pessoa.anim = 'levantar'; pessoa.x = x; pessoa.z = z;
  let pe: { x: number; z: number } | undefined;
  for (let i = 0; i < 60; i++) { m.atualizar(1 / 60, [pessoa], cam, 800); pe = m.posicoes.get(1) ?? pe; }
  assert.ok(pe && Math.hypot(pe.x - x, pe.z - z) < 0.6, 'levantou longe de onde caiu');
  for (let i = 0; i < 90; i++) m.atualizar(1 / 60, [pessoa], cam, 800);
  // de pé no fim: a cabeça (ponto do balão) está na altura de gente
  const v = new (await import('three')).Vector3();
  m.cabeca(1, v); maxY = v.y;
  assert.ok(maxY > 1.5, `ficou de pé: ${maxY.toFixed(2)}`);
});

test('corpo mole violento não estica ninguém: depois de cair, levantar e sentar, todo osso fica perto do pai', { skip: !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos' }, async () => {
  const RAPIER = (await import('@dimforge/rapier3d-compat')).default;
  const { GRUPO, grupos } = await import('../src/motor/fisica.ts');
  const { PerspectiveCamera, Box3: Caixa } = await import('three');
  await RAPIER.init();
  const R = RAPIER as never as typeof RAPIER;
  const mundo = new R.World({ x: 0, y: -9.81, z: 0 }); mundo.timestep = 1 / 60;
  const fixo = mundo.createRigidBody(R.RigidBodyDesc.fixed());
  mundo.createCollider(R.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), fixo);
  // parede logo atrás: o corpo bate nela a 25 m/s
  mundo.createCollider(R.ColliderDesc.cuboid(5, 3, 0.3).setTranslation(0, 3, 2).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), fixo);
  const { arq } = await lerHumanos();
  const m = new Multidao(montarFabrica(arq), 2, 10);
  m.fisica = { R: R as never, mundo };
  const cam = new PerspectiveCamera(); cam.position.set(0, 2, -6);
  const ap = { forma: 2, escala: 1, pele: 2, cabelo: 3, topo: 4, baixo: 1, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 40 };
  const pessoa = { eid: 1, x: 0, y: 0, z: 0, rumo: 0, anim: 'parado', ritmo: 0, inclinacao: 0, aparencia: ap } as Parameters<Multidao['atualizar']>[1][number];
  const v = new Vector3();
  // tamanho do corpo pela malha deformada (o que aparece na tela)
  const tamanho = () => {
    const c = new Caixa();
    m.grupo.updateMatrixWorld(true);
    m.grupo.traverse((o) => {
      const malha = o as never as { isSkinnedMesh?: boolean; visible: boolean; geometry: { getAttribute(n: string): { count: number } }; applyBoneTransform(i: number, v: Vector3): void; matrixWorld: never; parent: { visible: boolean } };
      if (!malha.isSkinnedMesh) return;
      let vis = true; for (let p = o as never as { visible: boolean; parent: unknown } | null; p; p = p.parent as never) if (!p.visible) vis = false;
      if (!vis) return;
      const pos = malha.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 11) { v.fromBufferAttribute(pos as never, i); malha.applyBoneTransform(i, v); v.applyMatrix4(malha.matrixWorld); c.expandByPoint(v); }
    });
    return c.getSize(new Vector3());
  };
  m.atualizar(1 / 60, [pessoa], cam, 800);
  for (let rodada = 0; rodada < 3; rodada++) {
    pessoa.anim = 'caido'; pessoa.queda = [0, 6, 25];
    let x = 0, z = 0;
    for (let i = 0; i < 300; i++) {
      if (i > 5) pessoa.queda = undefined;
      m.atualizar(1 / 60, [pessoa], cam, 800);
      mundo.step();
      const p = m.posicoes.get(1); if (p) { x = p.x; z = p.z; }
      if (i % 20 === 0) { const t = tamanho(); assert.ok(Math.max(t.x, t.y, t.z) < 2.6, `rodada ${rodada}, caindo: corpo com ${t.x.toFixed(1)} x ${t.y.toFixed(1)} x ${t.z.toFixed(1)} m`); }
    }
    pessoa.anim = 'levantar'; pessoa.x = x; pessoa.z = z;
    for (let i = 0; i < 150; i++) m.atualizar(1 / 60, [pessoa], cam, 800);
    for (const anim of ['parado', 'sentado', 'andar']) {
      pessoa.anim = anim;
      for (let i = 0; i < 40; i++) m.atualizar(1 / 60, [pessoa], cam, 800);
      const t = tamanho();
      assert.ok(t.y < 2.1 && t.x < 2.1 && t.z < 2.1, `rodada ${rodada}, ${anim} depois de cair: ${t.x.toFixed(1)} x ${t.y.toFixed(1)} x ${t.z.toFixed(1)} m`);
    }
  }
});
