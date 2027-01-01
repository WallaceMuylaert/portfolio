// Roubo de carro em etapas, lataria que amassa onde bate e fumaça/fogo pelo dano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3, type BufferAttribute } from 'three';
import { RouboCarro, portaDoMotorista, TEMPOS_ROUBO } from '../src/jogador/roubo.ts';
import { VisualCarro } from '../src/veiculos/visualCarro.ts';
import { MODELOS } from '../src/veiculos/fisicaCarro.ts';
import { Fumaca, emissao } from '../src/veiculos/fumaca.ts';

test('roubo: chega na porta, abre, puxa o motorista e entra, nessa ordem', () => {
  const r = new RouboCarro();
  const eventos: string[] = [];
  let porta = 0;
  for (let i = 0; i < 600 && !r.acabou; i++) {
    const ev = r.passo(1 / 60, i > 30);
    if (ev) eventos.push(ev);
    porta = Math.max(porta, r.porta);
  }
  assert.deepEqual(eventos, ['abriu', 'puxou', 'entrou']);
  assert.equal(porta, 1, 'a porta chegou a abrir toda');
  assert.equal(r.porta, 0, 'e fechou quando entrou');
});

test('roubo: se não chega na porta, a cena segue depois do tempo máximo', () => {
  const r = new RouboCarro();
  let t = 0;
  while (r.fase === 'ir') { r.passo(1 / 60, false); t += 1 / 60; }
  assert.ok(Math.abs(t - TEMPOS_ROUBO.ir) < 0.05);
});

test('porta do motorista fica do lado esquerdo, fora do carro', () => {
  // carro apontando para +z (rumo 0): esquerda é +x
  const p = portaDoMotorista({ x: 10, z: 5, rumo: 0, mx: 0.9, mz: 2.2 });
  assert.ok(p.x > 10 + 0.9, 'do lado de fora da lataria');
  assert.ok(Math.abs(p.z - 5) < 1, 'perto do meio, não na traseira');
  assert.ok(p.dentroX > 10 && p.dentroX < p.x, 'o motorista sai de dentro para a porta');
  // virado para dentro do carro
  assert.ok(Math.abs(Math.sin(p.olhar) + 1) < 1e-6);
});

const pontos = (v: VisualCarro) => {
  const out: Vector3[] = [];
  v.carroceria.updateMatrixWorld(true);
  for (const o of v.carroceria.children) {
    const m = o as Mesh;
    if (!m.isMesh) continue;
    const pos = m.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < pos.count; i++) out.push(new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  return out;
};

test('batida na frente amassa a frente e deixa a traseira inteira', () => {
  const m = MODELOS.find((x) => x.estilo === 'seda')!;
  const v = new VisualCarro(m, '#3366aa');
  assert.ok(v.porta, 'carro tem porta do motorista');
  const antes = pontos(v);
  v.amassar(0, 1, 0.8);
  const depois = pontos(v);
  let frente = 0, tras = 0;
  for (let i = 0; i < antes.length; i++) {
    const d = antes[i].distanceTo(depois[i]);
    if (antes[i].z > m.meio[2] * 0.5) frente = Math.max(frente, d);
    if (antes[i].z < -m.meio[2] * 0.3) tras = Math.max(tras, d);
  }
  assert.ok(frente > 0.05, `frente afundou ${frente.toFixed(3)} m`);
  assert.equal(tras, 0, 'traseira não mexe');
  // amassar muitas vezes tem limite
  for (let k = 0; k < 40; k++) v.amassar(0, 1, 1);
  const fim = pontos(v);
  let max = 0;
  for (let i = 0; i < antes.length; i++) max = Math.max(max, antes[i].distanceTo(fim[i]));
  assert.ok(max <= 0.33, `nada afunda mais que o limite (${max.toFixed(3)})`);
});

test('fumaça: nada inteiro, clara machucado, escura muito batido, fogo acabado', () => {
  assert.deepEqual(emissao(0.2), { clara: 0, escura: 0, fogo: 0 });
  const m = emissao(0.55), e = emissao(0.85), f = emissao(0.97);
  assert.ok(m.clara > 0 && m.escura === 0 && m.fogo === 0);
  assert.ok(e.escura > 0 && e.fogo === 0);
  assert.ok(f.escura > 0 && f.fogo > 0);
});

test('fumaça cabe no orçamento: com vários carros pegando fogo, nunca passa do máximo', () => {
  const fu = new Fumaca(120);
  for (let k = 0; k < 600; k++) {
    for (let c = 0; c < 6; c++) fu.emitir(c, 1, c * 5, 1, 0, 1 / 60);
    fu.passo(1 / 60);
    assert.ok(fu.vivas <= 120);
  }
  assert.ok(fu.vivas > 40, 'com fogo há bastante partícula');
  assert.ok(fu.desenhadas.fogo > 0 && fu.desenhadas.fumaca > 0);
  // o vetor de matrizes da placa de vídeo é montado com `count`: ele nunca pode encolher
  assert.equal(fu.fumaca.count, 120); assert.equal(fu.fogo.count, 40);
  // apagou: tudo some sozinho
  for (let k = 0; k < 300; k++) fu.passo(1 / 60);
  assert.equal(fu.vivas, 0);
});
