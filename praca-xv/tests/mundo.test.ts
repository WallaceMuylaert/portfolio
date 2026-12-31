import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projetar, simplificar, deslocar, areaComSinal, pontoNaLinha } from '../src/mundo/geo.ts';
import { Grade } from '../src/mundo/grade.ts';
import { montarRede, proximaFaixa } from '../src/mundo/rede.ts';
import { fecharCosta, osmParaMapa } from '../src/mundo/osm.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';

test('projeção: 0,001° de latitude ao norte vira ~111 m para -z', () => {
  const [x, z] = projetar({ lat: -22.9, lon: -43.17 }, -22.899, -43.17);
  assert.equal(x, 0);
  assert.ok(Math.abs(z + 111.3) < 0.5, `z=${z}`);
});

test('simplificar tira pontos alinhados e mantém as quinas', () => {
  const p = simplificar([[0, 0], [5, 0.01], [10, 0], [10, 10]], 0.1);
  assert.deepEqual(p, [[0, 0], [10, 0], [10, 10]]);
});

test('deslocar para a direita de quem anda para o leste vai para o sul (+z)', () => {
  const p = deslocar([[0, 0], [10, 0]], 2);
  assert.deepEqual(p, [[0, 2], [10, 2]]);
});

test('pontoNaLinha anda pela linha', () => {
  const r = pontoNaLinha([[0, 0], [10, 0], [10, 10]], 15);
  assert.equal(r.x, 10);
  assert.equal(r.z, 5);
});

test('campo de fluxo contorna a parede', () => {
  const g = new Grade(0, 0, 20, 20, 1, 1);
  // parede vertical em x=10 com passagem só em cima (z<3)
  g.pintarPoligono([[9.5, 3], [10.5, 3], [10.5, 20], [9.5, 20]], 0);
  const campo = g.campo('alvo', 18, 15);
  const d: [number, number] = [0, 0];
  g.direcao(campo, 5, 15, d);
  // de (5,15) o caminho certo é subir (z negativo) para passar pela abertura
  assert.ok(d[1] < -0.3, `direção ${d}`);
  assert.ok(Number.isFinite(campo[g.celula(5, 15)]));
  assert.ok(campo[g.celula(5, 15)] > 20, 'distância maior que a reta, porque precisa contornar');
});

test('a rede do esboço tem cruzamentos, entradas na borda e nenhuma faixa vazia', () => {
  const r = montarRede(ESBOCO);
  assert.ok(r.nos.filter((n) => n.grau >= 3).length >= 4, 'cruzamentos');
  assert.ok(r.entradas.length >= 4, 'entradas');
  for (const f of r.faixas) assert.ok(f.comprimento > 1 && f.pontos.length >= 2);
  // mão única: a Sete de Setembro só tem faixa saindo do cruzamento com a Primeiro de Março
  const sete = r.faixas.filter((f) => f.nomeVia === 'Rua Sete de Setembro');
  assert.equal(sete.length, 1);
  // um carro consegue rodar várias faixas sem travar
  let f = r.entradas[0];
  for (let i = 0; i < 20 && f; i++) f = proximaFaixa(r, f, (i * 0.37) % 1)!;
});

test('mão dupla: carros andam do lado direito da rua', () => {
  const r = montarRede(ESBOCO);
  const norte = r.faixas.find((f) => f.nomeVia === 'Rua Primeiro de Março' && f.pontos[f.pontos.length - 1][1] < f.pontos[0][1])!;
  // quem anda para o norte (z diminuindo) fica a leste do eixo (x > -85)
  assert.ok(norte.pontos[0][0] > -85, `x=${norte.pontos[0][0]}`);
});

test('costa: o mar fica à direita de quem anda pela linha', () => {
  // linha da costa subindo (para o norte) no meio da caixa: mar a leste
  const agua = fecharCosta([[0, 50], [0, -50]], [-50, -50, 50, 50])!;
  assert.ok(agua.some(([x]) => x === 50));
  assert.ok(!agua.some(([x]) => x === -50));
  assert.ok(Math.abs(Math.abs(areaComSinal(agua)) - 5000) < 1);
});

test('conversão do OSM lê prédio, rua de mão única, praça e ponto histórico', () => {
  const caixa = { sul: -22.905, oeste: -43.177, norte: -22.901, leste: -43.172 };
  const quad = (la: number, lo: number, d: number) => [[la, lo], [la, lo + d], [la + d, lo + d], [la + d, lo], [la, lo]].map(([lat, lon]) => ({ lat, lon }));
  const m = osmParaMapa({
    elements: [
      { type: 'way', id: 1, tags: { building: 'yes', 'building:levels': '3', name: 'Paço' }, geometry: quad(-22.903, -43.175, 0.0003) },
      { type: 'way', id: 2, tags: { highway: 'secondary', oneway: 'yes', name: 'Rua X' }, geometry: [{ lat: -22.904, lon: -43.176 }, { lat: -22.902, lon: -43.176 }] },
      { type: 'way', id: 3, tags: { place: 'square' }, geometry: quad(-22.9035, -43.174, 0.0005) },
      { type: 'node', id: 4, lat: -22.903, lon: -43.174, tags: { historic: 'monument', name: 'Chafariz' } },
    ],
  }, caixa);
  assert.equal(m.predios.length, 1);
  assert.equal(m.predios[0].altura, 3 * 3.4 + 1);
  assert.ok(areaComSinal(m.predios[0].pontos) > 0, 'contorno no sentido horário');
  assert.equal(m.vias[0].maoUnica, true);
  assert.equal(m.areas[0].tipo, 'praca');
  assert.equal(m.lugares[0].nome, 'Chafariz');
  assert.match(m.atribuicao, /OpenStreetMap/);
});
