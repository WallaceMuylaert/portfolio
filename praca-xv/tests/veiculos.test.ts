// Cada veículo da Praça Viva: entra, anda, vira, freia, não capota à toa e bate na parede.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { FisicaCarro, MODELOS } from '../src/veiculos/fisicaCarro.ts';
import { VisualCarro } from '../src/veiculos/visualCarro.ts';
import { Trafego, estacionarVitrine, larguraDaFaixa, type Carro } from '../src/veiculos/trafego.ts';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos, type Rapier } from '../src/motor/fisica.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Group } from 'three';
import type { EstadoEntrada } from '../src/motor/entrada.ts';
import type { Mapa } from '../src/mundo/tipos.ts';

const R = RAPIER as unknown as Rapier;
const DT = 1 / 60;
const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });

async function mundo() {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT;
  const f = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(600, 0.5, 600).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  return { w, f };
}

test('são 8 veículos diferentes, cada um com nome, tipo e jeito de andar próprios', () => {
  assert.equal(new Set(MODELOS.map((m) => m.nome)).size, MODELOS.length);
  assert.deepEqual(MODELOS.map((m) => m.estilo).sort(), ['bike', 'hatch', 'moto', 'onibus', 'picape', 'seda', 'taxi', 'van']);
  assert.equal(new Set(MODELOS.map((m) => `${m.massa}/${m.forcaMotor}/${m.velocidadeMax}`)).size, MODELOS.length);
});

for (const m of MODELOS) {
  test(`${m.nome} (${m.tipo}): entra, acelera, vira, freia, fica de pé e bate na parede`, async () => {
    const { w, f } = await mundo();
    // parede grossa 40 m à frente
    w.createCollider(R.ColliderDesc.cuboid(30, 3, 0.5).setTranslation(0, 3, 60).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), f);
    const fisica = new FisicaCarro(R, w, m, 0, 0, 0);
    const visual = new VisualCarro(m, m.cores[0]);
    const c: Carro = { id: 1, fisica, visual, ia: null, estacionado: true, freando: false };
    const j = new Jogador(R, w, fabricaProcedural(), -(m.meio[0] + 0.8), 0);
    for (let i = 0; i < 10; i++) { j.andar(DT, E({}), [0, 1]); w.step(); }
    j.entrar(c);
    assert.equal(j.carro, c);
    assert.equal(j.humano.raiz.visible, true, 'quem dirige aparece (no banco da moto e da bicicleta, ao volante no carro)');
    const passo = (e: EstadoEntrada, n: number) => { for (let i = 0; i < n; i++) { j.dirigir(DT, e); fisica.passo(DT); w.step(); } };
    // acelera 3 s em linha reta
    passo(E({ my: 1 }), 180);
    const v = fisica.velocidade();
    assert.ok(v > Math.min(6, m.velocidadeMax * 0.6), `velocidade depois de 3 s: ${v.toFixed(1)} m/s`);
    assert.ok(v <= m.velocidadeMax + 1.5, `passou da máxima: ${v.toFixed(1)}`);
    assert.ok(!fisica.capotado(), 'capotou em linha reta');
    // vira para a esquerda
    const r0 = fisica.rumo();
    passo(E({ my: 0.4, mx: -1 }), 90);
    assert.ok(Math.abs(fisica.rumo() - r0) > 0.3, `quase não virou: ${(fisica.rumo() - r0).toFixed(2)} rad`);
    assert.ok(!fisica.capotado(), 'capotou na curva');
    // freia até parar
    let k = 0; while (fisica.velocidade() > 0.3 && k++ < 600) passo(E({ my: -1 }), 1);
    assert.ok(k < 600, 'não conseguiu parar');
    // volta reto e bate na parede: não atravessa
    fisica.corpo.setTranslation({ x: 0, y: fisica.corpo.translation().y, z: 20 }, true);
    fisica.corpo.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    fisica.corpo.setLinvel({ x: 0, y: 0, z: 0 }, true); fisica.corpo.setAngvel({ x: 0, y: 0, z: 0 }, true);
    let zMax = 0;
    for (let i = 0; i < 60 * 12; i++) { passo(E({ my: 1 }), 1); zMax = Math.max(zMax, fisica.corpo.translation().z); }
    assert.ok(zMax < 59.5 - m.meio[2] + 0.4, `atravessou a parede: z ${zMax.toFixed(2)}`);
    // sai do veículo
    passo(E({ my: -1 }), 120);
    assert.ok(j.sair(), 'não deu para sair');
    assert.ok(j.humano.raiz.visible);
  });
}

test('vitrine: um de cada estacionado perto do começo, sem um em cima do outro (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa' }, async () => {
  const mapa: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const rede = montarRede(mapa);
  const { w } = await mundo();
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 0);
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const postos = estacionarVitrine(rede.faixas, inicio.x - 12, inicio.z + 6, (x, z, a, m) => t.estacionar(x, z, a, m), (f) => larguraDaFaixa(rede, f));
  assert.equal(postos.length, MODELOS.length);
  for (const p of postos) assert.ok(Math.hypot(p.x - inicio.x, p.z - inicio.z) < 150, `${p.m.nome} longe demais`);
  for (const a of postos) for (const b of postos) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.m.meio[2] + b.m.meio[2] - 0.5, `${a.m.nome} em cima de ${b.m.nome}`);
});

test('cada veículo parado: rodas desenhadas encostam no chão e aparecem embaixo da lataria (nada afundado)', async () => {
  const { Box3, Mesh } = await import('three');
  const { w } = await mundo();
  for (const [i, m] of MODELOS.entries()) {
    const f = new FisicaCarro(R, w, m, i * 8, 0, 0);
    const vis = new VisualCarro(m, m.cores[0]);
    for (let k = 0; k < 180; k++) { f.controlar(0, 0, 0.3, true, DT); f.passo(DT); w.step(); }
    const p = f.corpo.translation(), q = f.corpo.rotation(), ve = f.veiculo;
    vis.raiz.position.set(p.x, p.y, p.z); vis.raiz.quaternion.set(q.x, q.y, q.z, q.w);
    vis.atualizar(0, 0, 0, m.rodaRaio, (r) => { const c = ve.wheelChassisConnectionPointCs(r)!; return [c.x, c.y - (ve.wheelSuspensionLength(r) ?? 0.2), c.z]; }, false);
    vis.raiz.updateMatrixWorld(true);
    let fundoLataria = Infinity;
    vis.raiz.traverse((o) => {
      if (!(o as InstanceType<typeof Mesh>).isMesh || vis.rodas.some((r) => r === o || r.getObjectById(o.id))) return;
      if (o.parent !== vis.carroceria) return;
      fundoLataria = Math.min(fundoLataria, new Box3().setFromObject(o).min.y);
    });
    for (const r of vis.rodas) {
      const c = new Box3().setFromObject(r);
      assert.ok(Math.abs(c.min.y) < 0.05, `${m.nome}: roda com fundo em ${c.min.y.toFixed(2)} m (chão em 0)`);
      const alturaRoda = c.max.y - c.min.y;
      if (!m.duasRodas) assert.ok(fundoLataria - c.min.y > alturaRoda * 0.6, `${m.nome}: lataria esconde a roda (fundo ${fundoLataria.toFixed(2)}, roda ${alturaRoda.toFixed(2)})`);
    }
  }
});

test('trânsito perto do jogador e semáforo: carro nasce nas ruas em volta, para no vermelho e segue no verde (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 120000 }, async () => {
  const { Semaforos, CICLO } = await import('../src/veiculos/semaforos.ts');
  const mapa: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const rede = montarRede(mapa);
  const { w } = await mundo();
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 0);
  const sem = new Semaforos(rede);
  t.semaforos = sem;
  // nasce perto de quem joga (entre 70 e 190 m), não só nas pontas do mapa
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  for (let i = 0; i < 6; i++) t.nascerPerto(inicio);
  assert.ok(t.carros.length >= 5);
  for (const c of t.carros) { const p = c.fisica.corpo.translation(); const d = Math.hypot(p.x - inicio.x, p.z - inicio.z); assert.ok(d > 60 && d < 200, `nasceu a ${d.toFixed(0)} m`); }
  for (const c of [...t.carros]) t.remover(c);
  // um carro numa faixa comprida que chega num cruzamento com sinal
  const faixa = rede.faixas.filter((f) => sem.cruzamentos.has(f.para) && f.comprimento > 70).sort((a, b) => b.comprimento - a.comprimento)[0];
  assert.ok(faixa, 'faixa que chega num sinal');
  const cruz = sem.cruzamentos.get(faixa.para)!;
  const { pontoNaLinha } = await import('../src/mundo/geo.ts');
  const ini = pontoNaLinha(faixa.pontos, faixa.comprimento - 60), fim = pontoNaLinha(faixa.pontos, faixa.comprimento);
  const grupo = sem.grupoDe(cruz, fim.dx, fim.dz);
  // vermelho para o grupo do carro, com tempo de sobra
  const meio = CICLO / 2;
  sem.t = ((grupo === 0 ? meio : 0) - cruz.fase + CICLO * 10) % CICLO;
  assert.equal(sem.luzGrupo(cruz, grupo).luz, 'vermelho');
  const c = t.criar(ini.x, ini.z, Math.atan2(ini.dx, ini.dz), { faixa, proxima: undefined, s: faixa.comprimento - 60, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 });
  const longe = { x: ini.x + 5000, z: ini.z };
  t.raioVida = 1e9;
  const congelar = () => { sem.t -= 1 / 60; }; // segura a luz
  for (let i = 0; i < 60 * 14; i++) { t.passo(1 / 60, () => false, longe, null); congelar(); for (const k of t.carros) k.fisica.passo(1 / 60); w.step(); }
  const p = c.fisica.corpo.translation();
  const dNo = Math.hypot(p.x - cruz.x, p.z - cruz.z);
  assert.ok(t.carros.includes(c));
  assert.ok(Math.abs(c.fisica.velocidade()) < 0.6, `não parou: ${c.fisica.velocidade().toFixed(1)} m/s`);
  assert.ok(dNo > cruz.raio, `avançou o sinal: a ${dNo.toFixed(1)} m do centro (raio ${cruz.raio.toFixed(1)})`);
  // abre: segue em frente
  sem.t = (grupo === 0 ? 0 : meio) - cruz.fase + CICLO * 10;
  let vMax = 0;
  for (let i = 0; i < 60 * 8 && t.carros.includes(c); i++) { t.passo(1 / 60, () => false, longe, null); for (const k of t.carros) k.fisica.passo(1 / 60); w.step(); if (t.carros.includes(c)) vMax = Math.max(vMax, c.fisica.velocidade()); }
  assert.ok(vMax > 2, `não saiu no verde: ${vMax.toFixed(1)} m/s`);
});

test('vitrine fica parada: o trânsito não entra na faixa de estacionamento nem empurra os estacionados (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 240000 }, async () => {
  const mapa: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const rede = montarRede(mapa);
  const { w } = await mundo();
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 14);
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const parados = estacionarVitrine(rede.faixas, inicio.x - 12, inicio.z + 6, (x, z, a, m) => t.estacionar(x, z, a, m), (f) => larguraDaFaixa(rede, f));
  for (const p of parados) t.faixasEstacionamento.add(p.faixa);
  const carrosParados = t.carros.slice();
  const antes = carrosParados.map((c) => { const p = c.fisica.corpo.translation(); return [p.x, p.z]; });
  const jog = { x: inicio.x, z: inicio.z };
  for (let i = 0; i < 14; i++) t.nascerPerto(jog, 20, 150);
  let entrou = 0;
  for (let i = 0; i < 60 * 60; i++) {
    t.passo(1 / 60, () => false, jog, null);
    for (const c of t.carros) { c.fisica.passo(1 / 60); if (c.ia && t.faixasEstacionamento.has(c.ia.faixa.id)) entrou++; }
    w.step();
  }
  assert.equal(entrou, 0, 'carro de IA andou numa faixa de estacionamento');
  carrosParados.forEach((c, k) => {
    const p = c.fisica.corpo.translation();
    assert.ok(Math.hypot(p.x - antes[k][0], p.z - antes[k][1]) < 0.5, `${c.fisica.modelo.nome} foi empurrado ${Math.hypot(p.x - antes[k][0], p.z - antes[k][1]).toFixed(1)} m`);
  });
});

test('nada estacionado um dentro do outro: vitrine, viatura e trânsito por 60 s (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 240000 }, async () => {
  const { sobreposicao } = await import('../src/veiculos/espaco.ts');
  const { retanguloDe } = await import('../src/veiculos/trafego.ts');
  const mapa: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const rede = montarRede(mapa);
  const { w } = await mundo();
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 14);
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const parados = estacionarVitrine(rede.faixas, inicio.x - 12, inicio.z + 6, (x, z, a, m) => t.estacionar(x, z, a, m), (f) => larguraDaFaixa(rede, f), { livre: (x, z, a, m) => t.livre(x, z, a, m, 0.8) });
  for (const p of parados) t.faixasEstacionamento.add(p.faixa);
  // a viatura procura vaga livre perto do palácio (antes caía em cima da bicicleta da vitrine)
  const palacio = mapa.lugares.find((l) => /tiradentes/i.test(l.nome ?? ''))!;
  const guanabara = MODELOS.find((m) => m.nome === 'Guanabara')!;
  const vaga = t.vagaLivrePerto(rede.faixas, palacio.x, palacio.z, guanabara);
  assert.ok(vaga, 'achou vaga para a viatura');
  t.estacionar(vaga!.x, vaga!.z, vaga!.angulo, guanabara);
  const jog = { x: inicio.x, z: inicio.z };
  for (let i = 0; i < 9; i++) t.nascerPerto(jog, 20, 150);
  let pior = 0, quem = '';
  for (let i = 0; i < 60 * 60; i++) {
    t.passo(1 / 60, () => false, jog, null);
    for (const c of t.carros) c.fisica.passo(1 / 60);
    w.step();
    if (i % 30 !== 0) continue;
    const cs = t.carros;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const p = sobreposicao(retanguloDe(cs[a]), retanguloDe(cs[b])).prof;
      // um carro andando pode encostar (é batida, a física separa); parado dentro do outro não
      const paradosOs2 = Math.hypot(cs[a].fisica.corpo.linvel().x, cs[a].fisica.corpo.linvel().z) < 0.3 && Math.hypot(cs[b].fisica.corpo.linvel().x, cs[b].fisica.corpo.linvel().z) < 0.3;
      if (paradosOs2 && p > pior) { pior = p; quem = `${cs[a].fisica.modelo.nome} e ${cs[b].fisica.modelo.nome}`; }
    }
  }
  assert.ok(pior < 0.15, `${quem} parados um dentro do outro (${pior.toFixed(2)} m)`);
});
