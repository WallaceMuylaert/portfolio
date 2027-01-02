// Desenho dos veículos (sem placa de vídeo): cada modelo monta, cabe no orçamento de
// triângulos e chamadas de desenho, tem a lataria do tamanho da física e com as faces para
// fora, divide malhas e materiais com os carros iguais e libera tudo só quando o último sai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BufferGeometry, Material, Vector3, type Mesh, type Object3D } from 'three';
import { MODELOS, centroRodaParada, type ModeloCarro } from '../src/veiculos/fisicaCarro.ts';
import { VisualCarro, geometriaCompartilhada } from '../src/veiculos/visualCarro.ts';
import { definirVerniz, lanternaAcesa, lanternaApagada, vidro, vidroClaro } from '../src/veiculos/pinturaCarro.ts';
import { geometriaRoda } from '../src/veiculos/formasCarro.ts';

const VIATURA: ModeloCarro = { ...MODELOS.find((m) => m.estilo === 'seda')!, nome: 'Patrulha', tipo: 'viatura da polícia', trafego: 0 };
const TODOS = [...MODELOS, VIATURA];
const carros = TODOS.filter((m) => !m.duasRodas);

const malhas = (o: Object3D) => { const out: Mesh[] = []; o.traverse((x) => { if ((x as Mesh).isMesh) out.push(x as Mesh); }); return out; };
const triangulos = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const porNome = (v: VisualCarro, nome: string) => v.carroceria.children.find((o) => o.name === nome) as Mesh | undefined;
/** rodas paradas no lugar da física (sem simular) */
const assentar = (v: VisualCarro, m: ModeloCarro, freando = false) => {
  const [mx, my] = m.meio, y = centroRodaParada(my);
  v.atualizar(1 / 60, 0, 0, m.rodaRaio, (i) => (m.duasRodas ? [0, y, i === 0 ? m.entreEixos : -m.entreEixos] : [i % 2 ? -(mx - 0.12) : mx - 0.12, y, i < 2 ? m.entreEixos : -m.entreEixos]), freando);
  v.raiz.updateMatrixWorld(true);
};

for (const m of TODOS) {
  test(`${m.nome} (${m.tipo}): monta, cabe no orçamento e as malhas são aceitas pela WebGPU`, () => {
    const v = new VisualCarro(m, m.cores[0], 11);
    assentar(v, m);
    const ms = malhas(v.raiz);
    const tris = ms.reduce((s, x) => s + triangulos(x.geometry), 0);
    assert.ok(tris <= 5000, `${tris} triângulos`);
    assert.ok(ms.length <= 18, `${ms.length} chamadas de desenho`);
    for (const x of ms) {
      const g = x.geometry;
      // no máximo 8 vetores de vértice por desenho na WebGPU: aqui nunca passa de 4
      assert.ok(Object.keys(g.attributes).length <= 4, `${x.name}: ${Object.keys(g.attributes).join(',')}`);
      const mat = x.material as Material & { vertexColors?: boolean };
      if (mat.vertexColors) assert.ok(g.getAttribute('color'), `${x.name}: material usa cor de vértice e a malha não tem`);
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), `${x.name}: vértice inválido`);
      const n = g.getAttribute('normal');
      if (n) for (let i = 0; i < n.count; i += 7) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.02, `${x.name}: normal sem tamanho`);
    }
    v.descartar();
  });
}

for (const m of carros) {
  test(`${m.nome}: lataria do tamanho da física, faces para fora e rodas à mostra`, () => {
    const v = new VisualCarro(m, m.cores[0], 5);
    assentar(v, m);
    const [W, my, L] = m.meio;
    const corpo = porNome(v, 'pintura')!;
    assert.ok(corpo, 'tem lataria pintada');
    const b = new Box3().setFromObject(corpo);
    assert.ok(b.max.x <= W + 0.02 && b.max.x >= W - 0.03 && b.min.x >= -W - 0.02, `largura ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)} (física ±${W})`);
    assert.ok(Math.abs(b.max.z - L) < 0.03 && Math.abs(b.min.z + L) < 0.03, `comprimento ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)} (física ±${L})`);
    assert.ok(b.max.y > my * 0.55 && b.max.y < my * 1.75, `altura do teto ${b.max.y.toFixed(2)}`);
    // o fundo da lataria fica acima do centro da roda: a roda aparece inteira por baixo
    const yc = centroRodaParada(my);
    for (const o of v.carroceria.children) if ((o as Mesh).isMesh) assert.ok(new Box3().setFromObject(o).min.y > yc + 0.2 * m.rodaRaio, `${o.name} desce demais`);
    // normais para fora: do centro da caixa para o vértice
    const g = corpo.geometry, pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const c = new Vector3(0, (b.min.y + b.max.y) / 2, 0);
    let fora = 0, conta = 0;
    for (let i = 0; i < pos.count; i++) {
      // a caçamba da picape é côncava de propósito (assoalho e paredes de dentro)
      if (m.estilo === 'picape' && pos.getZ(i) < -0.14 * L) continue;
      conta++;
      if (nor.getX(i) * pos.getX(i) + nor.getY(i) * (pos.getY(i) - c.y) + nor.getZ(i) * pos.getZ(i) > 0) fora++;
    }
    assert.ok(fora / conta > 0.95, `${((fora / conta) * 100).toFixed(1)}% das normais para fora`);
    // a casca é fechada e tem volume positivo (faces no sentido certo)
    let vol = 0;
    const a = new Vector3(), bb = new Vector3(), cc = new Vector3();
    const tudo = ['pintura', 'vidro', 'vidroFundo', 'faixa'].map((k) => porNome(v, k)).filter(Boolean) as Mesh[];
    for (const x of tudo) {
      const p = x.geometry.getAttribute('position'), idx = x.geometry.index!;
      for (let i = 0; i < idx.count; i += 3) { a.fromBufferAttribute(p, idx.getX(i)); bb.fromBufferAttribute(p, idx.getX(i + 1)); cc.fromBufferAttribute(p, idx.getX(i + 2)); vol += a.dot(bb.cross(cc)) / 6; }
    }
    assert.ok(vol > W * L * my * 1.2, `volume ${vol.toFixed(2)} m³`);
    v.descartar();
  });
}

test('roda: pneu e aro numa malha, faces no mesmo sentido das normais, aro para fora dos dois lados', () => {
  for (const lado of [1, -1] as const) {
    const g = geometriaRoda(0.33, 0.24, lado);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), idx = g.index!;
    assert.ok(g.getAttribute('uv'), 'tem coordenadas de textura (atlas)');
    let certo = 0;
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i)); b.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
      const f = b.sub(a).cross(c.sub(a));
      if (f.lengthSq() < 1e-14) { certo++; continue; }
      n.fromBufferAttribute(nor, idx.getX(i)).add(new Vector3().fromBufferAttribute(nor, idx.getX(i + 1))).add(new Vector3().fromBufferAttribute(nor, idx.getX(i + 2)));
      if (f.dot(n) > 0) certo++;
    }
    assert.ok(certo / (idx.count / 3) > 0.98, `lado ${lado}: ${certo} de ${idx.count / 3} faces batem com as normais`);
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    // o aro (com raios e calota) fica na face de fora
    assert.ok(lado > 0 ? bb.max.x > 0.115 && bb.min.x > -0.125 : bb.min.x < -0.115 && bb.max.x < 0.125);
    assert.ok(Math.abs(bb.max.y - 0.33) < 0.005, 'raio do pneu igual ao da física');
  }
});

test('dois carros do mesmo modelo dividem malhas e materiais; cada um guarda só o que é dele', () => {
  const m = MODELOS.find((x) => x.estilo === 'seda')!;
  const a = new VisualCarro(m, '#1e3f73', 42), b = new VisualCarro(m, '#1e3f73', 42);
  const ma = malhas(a.raiz), mb = malhas(b.raiz);
  assert.equal(ma.length, mb.length);
  for (let i = 0; i < ma.length; i++) {
    assert.equal(ma[i].material, mb[i].material, `${ma[i].name}: material dividido`);
    assert.equal(ma[i].geometry, mb[i].geometry, `${ma[i].name}: malha dividida`);
    assert.ok(geometriaCompartilhada(ma[i].geometry));
  }
  // as 4 rodas usam 2 malhas (esquerda e direita) e o mesmo material
  const rodas = a.rodas.map((r) => r.children[0].children[0] as Mesh);
  assert.equal(new Set(rodas.map((r) => r.geometry)).size, 2);
  assert.equal(new Set(rodas.map((r) => r.material)).size, 1);
  // cor diferente: o vidro, o plástico e as malhas continuam divididos
  const c = new VisualCarro(m, '#8b1e22', 42);
  assert.notEqual(porNome(c, 'pintura')!.material, porNome(a, 'pintura')!.material);
  assert.equal(porNome(c, 'vidro')!.material, porNome(a, 'vidro')!.material);
  assert.equal(porNome(c, 'plastico')!.material, porNome(a, 'plastico')!.material);
  for (const v of [a, b, c]) v.descartar();
});

test('amassar copia a malha dividida: o outro carro igual fica inteiro', () => {
  const m = MODELOS.find((x) => x.estilo === 'hatch')!;
  const a = new VisualCarro(m, '#d9462b', 3), b = new VisualCarro(m, '#d9462b', 3);
  const corpoB = porNome(b, 'pintura')!.geometry, antes = (corpoB.getAttribute('position').array as Float32Array).slice();
  const portaAntes = (a.porta!.children[0] as Mesh).geometry;
  a.amassar(0.3, 1, 0.9);
  const corpoA = porNome(a, 'pintura')!.geometry;
  assert.notEqual(corpoA, corpoB, 'o carro batido ganhou a própria malha');
  assert.ok(!geometriaCompartilhada(corpoA));
  assert.deepEqual(corpoB.getAttribute('position').array, antes, 'o outro carro não amassou');
  let moveu = 0;
  const pa = corpoA.getAttribute('position');
  for (let i = 0; i < pa.count; i++) moveu = Math.max(moveu, Math.hypot(pa.getX(i) - antes[i * 3], pa.getY(i) - antes[i * 3 + 1], pa.getZ(i) - antes[i * 3 + 2]));
  assert.ok(moveu > 0.1 && moveu <= 0.41, `amassou ${moveu.toFixed(3)} m`);
  // a lateral de trás (longe da batida) não mexe
  for (let i = 0; i < pa.count; i++) if (antes[i * 3 + 2] < -m.meio[2] * 0.3) assert.equal(pa.getZ(i), antes[i * 3 + 2]);
  // a porta também amassa quando a batida é do lado dela (e a do outro carro fica inteira)
  a.amassar(1, 0, 1);
  const portaDepois = (a.porta!.children[0] as Mesh).geometry;
  assert.notEqual(portaDepois, portaAntes, 'a porta amassou numa batida de lado');
  assert.equal((b.porta!.children[0] as Mesh).geometry, portaAntes);
  const pp = portaDepois.getAttribute('position'), p0 = portaAntes.getAttribute('position');
  let mexeu = 0;
  for (let i = 0; i < pp.count; i++) mexeu = Math.max(mexeu, Math.abs(pp.getX(i) - p0.getX(i)));
  assert.ok(mexeu > 0.05, `porta afundou ${mexeu.toFixed(3)} m`);
  a.descartar(); b.descartar();
});

test('descartar: o que é dividido só é liberado quando o último carro igual sai', () => {
  const m = MODELOS.find((x) => x.estilo === 'van')!;
  const liberadas = new Set<BufferGeometry>(), mats = new Set<Material>();
  const gd = BufferGeometry.prototype.dispose, md = Material.prototype.dispose;
  BufferGeometry.prototype.dispose = function () { liberadas.add(this); return gd.call(this); };
  Material.prototype.dispose = function () { mats.add(this); return md.call(this); };
  try {
    const a = new VisualCarro(m, '#3a6ea5', 9), b = new VisualCarro(m, '#3a6ea5', 9);
    a.mostrarMotorista(true); // interior é só do carro a
    a.amassar(0, 1, 1); // malhas copiadas também
    const proprias = malhas(a.raiz).map((x) => x.geometry).filter((g) => !geometriaCompartilhada(g));
    assert.ok(proprias.length >= 2, 'o carro a tem interior e lataria amassada');
    a.descartar();
    for (const g of proprias) assert.ok(liberadas.has(g), 'o que era só do carro a foi liberado');
    for (const x of malhas(b.raiz)) assert.ok(!liberadas.has(x.geometry), `${x.name}: ainda em uso pelo carro b e foi liberada`);
    assert.ok(!mats.has(porNome(b, 'pintura')!.material as Material), 'a pintura dividida continua');
    a.descartar(); // duas vezes não conta de novo
    for (const x of malhas(b.raiz)) assert.ok(!liberadas.has(x.geometry));
    b.descartar();
    for (const x of malhas(b.raiz)) assert.ok(liberadas.has(x.geometry), `${x.name}: o último carro saiu e não liberou`);
    assert.ok(mats.has(porNome(b, 'pintura')!.material as Material), 'a pintura saiu da placa de vídeo');
    // um carro novo do mesmo modelo reaproveita as malhas guardadas (a placa de vídeo recebe de novo)
    const c = new VisualCarro(m, '#3a6ea5', 9);
    assert.equal(porNome(c, 'pintura')!.geometry, porNome(b, 'pintura')!.geometry);
    c.descartar();
  } finally { BufferGeometry.prototype.dispose = gd; Material.prototype.dispose = md; }
});

test('motorista à mostra: vidro claro, interior e pontos; esconder volta ao normal', () => {
  for (const m of carros) {
    const v = new VisualCarro(m, m.cores[0], 2);
    // lido por função: o TypeScript não sabe que mostrarMotorista muda os pontos
    const pontos = () => v.pontos;
    assert.equal(pontos(), null);
    v.mostrarMotorista(true);
    const pm = pontos();
    assert.ok(pm && pm.assento && pm.pegas.length === 2 && pm.pes.length === 2, `${m.nome}: pontos do motorista`);
    assert.equal(porNome(v, 'vidro')!.material, vidroClaro, `${m.nome}: para-brisa claro`);
    const fundo = porNome(v, 'vidroFundo');
    if (fundo) assert.equal(fundo.material, vidro, `${m.nome}: janelas dos passageiros continuam escuras`);
    // assento e volante dentro da lataria
    v.raiz.updateMatrixWorld(true);
    const caixa = new Box3().setFromObject(porNome(v, 'pintura')!);
    const p = pm.assento.getWorldPosition(new Vector3());
    assert.ok(caixa.containsPoint(p), `${m.nome}: assento fora do carro`);
    v.mostrarMotorista(false);
    assert.equal(pontos(), null);
    assert.equal(porNome(v, 'vidro')!.material, vidro);
    v.descartar();
  }
});

test('porta do motorista abre para fora pela dobradiça da frente e fecha de novo', () => {
  for (const m of carros.filter((x) => x.estilo !== 'onibus')) {
    const v = new VisualCarro(m, m.cores[0], 4);
    assert.ok(v.porta && v.macaneta, `${m.nome}: tem porta`);
    v.raiz.updateMatrixWorld(true);
    const fechada = v.macaneta!.getWorldPosition(new Vector3());
    assert.ok(fechada.x > m.meio[0] - 0.02, `${m.nome}: maçaneta na lateral esquerda (${fechada.x.toFixed(2)})`);
    v.abrirPorta(1);
    v.raiz.updateMatrixWorld(true);
    const aberta = v.macaneta!.getWorldPosition(new Vector3());
    assert.ok(aberta.x > fechada.x + 0.4, `${m.nome}: a porta abriu para fora (${aberta.x.toFixed(2)})`);
    v.abrirPorta(0);
    v.raiz.updateMatrixWorld(true);
    assert.ok(v.macaneta!.getWorldPosition(new Vector3()).distanceTo(fechada) < 1e-6);
    v.descartar();
  }
  assert.equal(new VisualCarro(MODELOS.find((x) => x.estilo === 'onibus')!, '#2f6fb2').porta, null, 'ônibus não tem essa porta');
});

test('lanternas acendem na freada (material dividido trocado, sem cópia por carro)', () => {
  const m = MODELOS[0];
  const v = new VisualCarro(m, m.cores[0], 1);
  const lant = porNome(v, 'lanterna')!;
  assentar(v, m, false);
  assert.equal(lant.material, lanternaApagada);
  assentar(v, m, true);
  assert.equal(lant.material, lanternaAcesa);
  assert.equal(v.lanternas, lanternaAcesa);
  assert.ok(lanternaAcesa.emissiveIntensity > lanternaApagada.emissiveIntensity * 3);
  assentar(v, m, false);
  assert.equal(lant.material, lanternaApagada);
  v.descartar();
});

test('batido: a pintura perde o brilho só neste carro', () => {
  const m = MODELOS[1];
  const a = new VisualCarro(m, '#c9ccd1', 8), b = new VisualCarro(m, '#c9ccd1', 8);
  const dividida = porNome(a, 'pintura')!.material;
  a.danificar(0.8);
  const propria = porNome(a, 'pintura')!.material as Material & { roughness: number; clearcoat: number };
  assert.notEqual(propria, dividida);
  assert.equal(porNome(b, 'pintura')!.material, dividida, 'o outro carro segue brilhando');
  assert.equal((a.porta!.children.find((o) => o.name === 'portaChapa') as Mesh).material, propria, 'a porta fica igual à lataria');
  assert.ok(propria.roughness > 0.7 && propria.clearcoat < 0.5);
  a.danificar(0.9);
  assert.equal(porNome(a, 'pintura')!.material, propria, 'não copia de novo');
  a.descartar(); b.descartar();
});

test('variedade: a cor varia um pouco e uns carros andam sujos de barro', () => {
  const m = MODELOS[1];
  const cores = new Set<string>();
  let sujos = 0;
  for (let s = 1; s <= 30; s++) {
    const v = new VisualCarro(m, '#f4f4f4', s * 7919);
    const corpo = porNome(v, 'pintura')!;
    cores.add((corpo.material as Material & { color: { getHexString(): string } }).color.getHexString());
    const cor = corpo.geometry.getAttribute('color');
    let min = 1;
    for (let i = 0; i < cor.count; i++) min = Math.min(min, cor.getX(i));
    if (min < 0.8) sujos++;
    v.descartar();
  }
  assert.ok(cores.size >= 2, `${cores.size} tons da mesma cor`);
  assert.ok(sujos >= 5 && sujos <= 25, `${sujos} de 30 sujos`);
});

test('táxi com faixa e luminoso; viatura com giroflex que cobre a caixa do main.ts', () => {
  const taxi = new VisualCarro(MODELOS.find((x) => x.estilo === 'taxi')!, '#f2c318', 1);
  assert.ok(porNome(taxi, 'faixa') && porNome(taxi, 'sinalBranco'));
  const v = new VisualCarro(VIATURA, '#f2f2f2', 1);
  const verm = porNome(v, 'sinalVermelho')!, azul = porNome(v, 'sinalAzul')!;
  assert.ok(verm && azul);
  const barra = new Box3().setFromObject(verm).union(new Box3().setFromObject(azul));
  // a caixa que o main.ts põe no teto: 1,1 x 0,12 x 0,25 m
  const [, my, mz] = VIATURA.meio, cy = my * 0.6 + my * 0.95 + 0.1, cz = -mz * 0.08;
  assert.ok(barra.min.x <= -0.55 && barra.max.x >= 0.55 && barra.max.y >= cy + 0.06 && barra.min.z <= cz - 0.125 && barra.max.z >= cz + 0.125);
  // e o teto fica embaixo da barra
  assert.ok(new Box3().setFromObject(porNome(v, 'pintura')!).max.y < cy - 0.03);
  taxi.descartar(); v.descartar();
});

test('gráfico leve: o verniz das pinturas desliga e volta', () => {
  const m = MODELOS[0];
  const v = new VisualCarro(m, '#4aa3c7', 21);
  const p = porNome(v, 'pintura')!.material as Material & { clearcoat: number };
  assert.equal(p.clearcoat, 1);
  definirVerniz(false);
  assert.equal(p.clearcoat, 0);
  const w = new VisualCarro(m, '#2d5a3c', 21);
  assert.equal((porNome(w, 'pintura')!.material as Material & { clearcoat: number }).clearcoat, 0, 'as novas já vêm sem verniz');
  definirVerniz(true);
  assert.equal(p.clearcoat, 1);
  v.descartar(); w.descartar();
});
