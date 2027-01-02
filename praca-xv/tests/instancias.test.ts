// Instâncias que variam (chuva, fumaça, pombos): o `count` da malha nunca encolhe (no WebGPU o
// vetor de matrizes é do tamanho que `count` tinha quando o shader foi montado; começar em 0
// desenhava todo mundo no lugar do primeiro) e quem sobra some com escala zero.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { Instancias } from '../src/motor/instancias.ts';
import { VisualChuva } from '../src/mundo/visualChuva.ts';

test('count fica no máximo e quem não é usado some', () => {
  const m = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 50);
  const inst = new Instancias(m);
  assert.equal(m.count, 50);
  const mat = new Matrix4(), s = new Vector3();
  m.getMatrixAt(10, mat); s.setFromMatrixScale(mat);
  assert.equal(s.length(), 0, 'sem uso começa invisível');
  for (let i = 0; i < 30; i++) m.setMatrixAt(i, new Matrix4().makeTranslation(i, 0, 0));
  inst.usar(30);
  for (let i = 0; i < 10; i++) m.setMatrixAt(i, new Matrix4().makeTranslation(i, 0, 0));
  inst.usar(10);
  assert.equal(m.count, 50);
  m.getMatrixAt(20, mat); s.setFromMatrixScale(mat);
  assert.equal(s.length(), 0, 'a que saiu de uso some');
  m.getMatrixAt(5, mat); s.setFromMatrixScale(mat);
  assert.ok(s.length() > 0);
});

test('chuva: começa sem gotas mas a malha já nasce com todas as vagas', () => {
  const c = new VisualChuva(300);
  assert.equal(c.malha.count, 300);
  c.atualizar(1 / 60, 1, 0, 2, 0);
  assert.equal(c.malha.count, 300);
  assert.ok(c.malha.visible);
  c.atualizar(1 / 60, 0, 0, 2, 0);
  assert.equal(c.malha.count, 300);
  assert.equal(c.malha.visible, false);
});
