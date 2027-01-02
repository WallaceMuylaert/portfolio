// Gente de longe: cada pessoa tem a sua vaga fixa nas instâncias (a cor não pula de uma para
// outra), anda pelos quadros do ciclo de andar, e quem está na beira do raio não fica trocando
// de corpo a cada quadro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Color, PerspectiveCamera, Vector3 } from 'three';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { Multidao, type PessoaVisivel } from '../src/humanos/multidao.ts';
import { TOPOS, BAIXOS, PELES } from '../src/humanos/aparencia.ts';

const ap = (i: number) => ({ forma: i % 4, escala: 1, pele: i % PELES.length, cabelo: 0, topo: i % TOPOS.length, baixo: (i * 3) % BAIXOS.length, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 });

test('longe: cada um com a sua cor em todos os quadros, mesmo com gente entrando e saindo', () => {
  const m = new Multidao(fabricaProcedural(), 4, 100, 20);
  const cam = new PerspectiveCamera(); cam.position.set(0, 2, 0);
  const gente: PessoaVisivel[] = Array.from({ length: 40 }, (_, i) => ({ eid: i + 1, x: 60 + (i % 8) * 3, y: 0, z: -20 + Math.floor(i / 8) * 4, rumo: 0, anim: 'andar', ritmo: 1.3, inclinacao: 0, aparencia: ap(i) }));
  const c = new Color(), esperado = new Color();
  for (let f = 0; f < 120; f++) {
    // a cada quadro alguns saem e voltam (vão para longe demais e voltam)
    const visiveis = gente.filter((p) => (p.eid + Math.floor(f / 7)) % 5 !== 0);
    for (const p of gente) p.z += 0.02;
    m.atualizar(1 / 60, visiveis, cam, 800);
    for (const p of visiveis) {
      assert.ok(m.corLonge(p.eid, 0, c), `pessoa ${p.eid} sem vaga`);
      assert.equal(c.getHexString(), esperado.set(TOPOS[p.aparencia.topo]).getHexString(), `roupa de cima trocada na pessoa ${p.eid} no quadro ${f}`);
      m.corLonge(p.eid, 1, c);
      assert.equal(c.getHexString(), esperado.set(BAIXOS[p.aparencia.baixo]).getHexString(), `roupa de baixo trocada na pessoa ${p.eid} no quadro ${f}`);
    }
    for (const p of gente.filter((q) => !visiveis.includes(q))) assert.equal(m.corLonge(p.eid, 0, c), false);
  }
});

test('longe: quem anda passa pelos quadros do ciclo; quem está parado fica no quadro parado', () => {
  const andando = { eid: 7, x: 0, y: 0, z: 0, rumo: 0, anim: 'andar', ritmo: 1.4, inclinacao: 0, aparencia: ap(1) } as PessoaVisivel;
  const vistos = new Set<number>();
  for (let t = 0; t < 2; t += 1 / 30) vistos.add(Multidao.quadroLonge(andando, t));
  assert.ok(vistos.size >= 4, `só ${vistos.size} quadros do andar`);
  assert.ok(![...vistos].includes(4));
  assert.equal(Multidao.quadroLonge({ ...andando, anim: "parado", ritmo: 0 }, 1), 4);
});

test('na beira do raio de perto, ninguém fica trocando de corpo a cada quadro', () => {
  const m = new Multidao(fabricaProcedural(), 2, 100, 20);
  const cam = new PerspectiveCamera(); cam.position.set(0, 2, 0);
  // três pessoas quase à mesma distância e o pool só tem dois corpos
  const gente: PessoaVisivel[] = [1, 2, 3].map((e) => ({ eid: e, x: 10, y: 0, z: e * 0.3, rumo: 0, anim: 'parado', ritmo: 0, inclinacao: 0, aparencia: ap(e) }));
  const v = new Vector3();
  let trocas = 0, antes = '';
  for (let f = 0; f < 120; f++) {
    // balançam um pouco (andando no lugar): a ordem por distância muda o tempo todo
    gente.forEach((p, i) => { p.x = 10 + Math.sin(f * 0.7 + i * 2.1) * 0.5; });
    m.atualizar(1 / 60, gente, cam, 800);
    const perto = gente.filter((p) => m.cabeca(p.eid, v)).map((p) => p.eid).join(',');
    if (antes && perto !== antes) trocas++;
    antes = perto;
  }
  assert.ok(trocas <= 1, `${trocas} trocas de corpo em 2 segundos`);
});

test('cada malha da multidão cabe no limite de buffers de vértice da placa (8 no WebGPU)', () => {
  const m = new Multidao(fabricaProcedural(), 2, 50, 20);
  m.grupo.traverse((o) => {
    const malha = o as unknown as { isMesh?: boolean; isInstancedMesh?: boolean; geometry: { attributes: Record<string, { data?: object; array: object }> } };
    if (!malha.isMesh) return;
    const buffers = new Set<object>();
    for (const a of Object.values(malha.geometry.attributes)) buffers.add(a.data ?? a.array);
    const total = buffers.size + (malha.isInstancedMesh ? 2 : 0) + 2; // matriz e cor da instância, folga para pele/ossos
    assert.ok(total <= 8, `${(o as { name?: string }).name || 'malha'} usa ${total} buffers de vértice`);
  });
});
