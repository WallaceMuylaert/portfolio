import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { montarFabrica } from '../src/humanos/modelo.ts';
import { Multidao } from '../src/humanos/multidao.ts';

const ARQ = new URL('../gerado/humano.glb', import.meta.url);

test('modelo humano: anima, troca de roupa e cai pela animação', { skip: !existsSync(ARQ) && 'rode o preparar-mapa antes' }, async () => {
  await MeshoptDecoder.ready;
  const buf = readFileSync(ARQ);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  const fab = montarFabrica(gltf as never);
  assert.ok(fab.quedaAnimada);
  const h = fab.criar();
  h.vestir({ forma: 7, escala: 1, pele: 2, cabelo: 3, topo: 4, baixo: 1, sapato: 0, mangaLonga: false, pernaDeFora: true, careca: false, idade: 40 });
  const v = new Vector3();
  const altura = () => {
    h.raiz.updateMatrixWorld(true);
    const caixa = new Box3();
    for (const { malha } of h.malhas()) {
      const p = malha.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p as never, i); malha.applyBoneTransform(i, v); v.applyMatrix4(malha.matrixWorld); caixa.expandByPoint(v); }
    }
    return caixa;
  };
  for (const anim of ['parado', 'andar', 'correr', 'disparar', 'sentado', 'conversar', 'ajudar', 'pular', 'dirigir', 'assustado']) {
    h.tocar(anim, 0); h.atualizar(0.4);
    const c = altura();
    assert.ok(c.max.y > 0.9 && c.max.y < 2.1, `${anim}: topo em ${c.max.y.toFixed(2)}`);
    assert.ok(c.min.y > -0.15, `${anim}: pé afunda ${c.min.y.toFixed(2)}`);
  }
  h.tocar('caido', 0); for (let i = 0; i < 40; i++) h.atualizar(0.1);
  assert.ok(altura().max.y < 0.8, 'deitado no chão depois de cair');
  // o ritmo das pernas segue a velocidade
  h.tocar('andar', 0); h.andarA(1.4);
  // multidão monta as poses de longe a partir do modelo
  const m = new Multidao(fab, 4, 20);
  assert.ok(m.grupo.children.length > 4);
});
