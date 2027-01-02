// Trânsito com física de verdade em ruas de teste: para para quem está na frente e segue quando
// a pessoa sai; contorna carro quebrado e o carro largado do jogador (buzinando); ninguém fica
// preso para sempre; para na linha no vermelho sem entrar no cruzamento; cada motorista com o
// seu jeito, sempre o mesmo para a mesma semente; e o custo por quadro cabe no orçamento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { Trafego, retanguloDe, type Carro, type Motorista } from '../src/veiculos/trafego.ts';
import { Semaforos, CICLO } from '../src/veiculos/semaforos.ts';
import { sobreposicao } from '../src/veiculos/espaco.ts';
import { MODELOS } from '../src/veiculos/fisicaCarro.ts';
import { HashEspacial } from '../src/motor/espacial.ts';
import { GRUPO, grupos, type Rapier } from '../src/motor/fisica.ts';
import { montarRede, type Faixa, type Rede } from '../src/mundo/rede.ts';
import { pontoNaLinha } from '../src/mundo/geo.ts';
import { Eventos } from '../src/motor/eventos.ts';
import type { Mapa, Via } from '../src/mundo/tipos.ts';

const R = RAPIER as unknown as Rapier;
const GUANABARA = MODELOS.find((m) => m.nome === 'Guanabara')!;

const via = (id: string, pontos: [number, number][], o: Partial<Via> = {}): Via => ({ id, tipo: 'carro', largura: 7, faixas: 1, maoUnica: false, limite: 11, pontos, ...o });
const mapa = (vias: Via[], L = 310): Mapa => ({ fonte: 'esboco', atribuicao: '', origem: { lat: 0, lon: 0 }, limites: [-L, -L, L, L], vias, predios: [], areas: [], lugares: [] });

async function mundo(m: Mapa) {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  const f = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(700, 0.5, 700).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  const rede = montarRede(m);
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 0);
  t.raioVida = 1e9; // as ruas de teste são compridas: ninguém some por estar longe
  return { w, rede, t };
}

/** faixa que anda no sentido (dx, dz) */
const faixaNoSentido = (rede: Rede, dx: number, dz: number, filtro: (f: Faixa) => boolean = () => true) =>
  rede.faixas.find((f) => { const p = pontoNaLinha(f.pontos, f.comprimento / 2); return p.dx * dx + p.dz * dz > 0.9 && filtro(f); })!;

const motorista = (faixa: Faixa, s: number): Motorista => ({ faixa, proxima: undefined, s, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 });

function poeNaFaixa(t: Trafego, faixa: Faixa, s: number, ia = true, modelo = GUANABARA): Carro {
  const p = pontoNaLinha(faixa.pontos, s);
  return t.criar(p.x, p.z, Math.atan2(p.dx, p.dz), ia ? motorista(faixa, s) : null, modelo);
}

/** o jogo: controle a 30 Hz, física a 60 Hz */
function rodar(t: Trafego, w: InstanceType<Rapier['World']>, segundos: number, jogador: { x: number; z: number }, cada?: (i: number) => void, carroDoJogador: Carro | null = null, pedestre: (x: number, z: number, r: number) => boolean = () => false) {
  for (let i = 0; i < segundos * 60; i++) {
    if (i % 2 === 0) t.passo(1 / 30, pedestre, jogador, carroDoJogador);
    for (const c of t.carros) c.fisica.passo(1 / 60);
    w.step();
    cada?.(i);
  }
}

/** para-choque dianteiro até o ponto (ao longo do rumo), e quanto o ponto está para o lado */
function frenteAte(c: Carro, x: number, z: number) {
  const p = c.fisica.corpo.translation(), r = c.fisica.rumo();
  const rx = x - p.x, rz = z - p.z;
  return { frente: rx * Math.sin(r) + rz * Math.cos(r) - c.fisica.modelo.meio[2], lado: rx * -Math.cos(r) + rz * Math.sin(r) };
}

test('pessoa parada na faixa: o carro para antes dela, espera e segue quando ela sai (e com o jogador a pé também)', { timeout: 60000 }, async () => {
  const { w, rede, t } = await mundo(mapa([via('reta', [[-300, 0], [300, 0]])]));
  const faixa = faixaNoSentido(rede, 1, 0);
  const c = poeNaFaixa(t, faixa, 30);
  const pessoa = pontoNaLinha(faixa.pontos, 110);
  const gente: { x: number; z: number; vx: number; vz: number }[] = [{ x: pessoa.x, z: pessoa.z, vx: 0, vz: 0 }];
  t.pessoas = (x, z, r, visitar) => { for (const g of gente) if (Math.hypot(g.x - x, g.z - z) <= r) visitar(g.x, g.z, g.vx, g.vz); };
  const longe = { x: pessoa.x, z: pessoa.z + 60 };
  let vMax = 0, menor = Infinity;
  rodar(t, w, 25, longe, () => { vMax = Math.max(vMax, c.fisica.velocidade()); if (gente.length) menor = Math.min(menor, frenteAte(c, pessoa.x, pessoa.z).frente); });
  assert.ok(vMax > 6, `nem andou: ${vMax.toFixed(1)} m/s`);
  assert.ok(Math.abs(c.fisica.velocidade()) < 0.3, `não parou: ${c.fisica.velocidade().toFixed(1)} m/s`);
  assert.ok(menor > 0.6, `chegou a ${menor.toFixed(2)} m da pessoa (para-choque)`);
  assert.equal(c.ia!.motivo, 'pedestre');
  // a pessoa sai da rua: o carro volta a andar
  gente.length = 0;
  let voltou = 0;
  rodar(t, w, 8, longe, () => { voltou = Math.max(voltou, c.fisica.velocidade()); });
  assert.ok(voltou > 4, `não voltou a andar: ${voltou.toFixed(1)} m/s`);

  // agora o jogador a pé parado na faixa (sem carro): conta como gente
  const q = pontoNaLinha(faixa.pontos, c.ia!.s + 110);
  const j = { x: q.x, z: q.z };
  let menorJ = Infinity;
  rodar(t, w, 45, j, () => { menorJ = Math.min(menorJ, frenteAte(c, j.x, j.z).frente); });
  assert.ok(Math.abs(c.fisica.velocidade()) < 0.3 && menorJ > 0.6, `jogador: v ${c.fisica.velocidade().toFixed(1)}, chegou a ${menorJ.toFixed(2)} m`);
});

test('pessoa atravessando: o carro dá a vez e não passa por cima; sem posições (callback antigo) também para', { timeout: 60000 }, async () => {
  const { w, rede, t } = await mundo(mapa([via('reta', [[-300, 0], [300, 0]])]));
  const faixa = faixaNoSentido(rede, 1, 0);
  const c = poeNaFaixa(t, faixa, 30);
  rodar(t, w, 6, { x: 0, z: 500 }); // pega velocidade
  // alguém começa a atravessar 30 m à frente, vindo da calçada (5 m para o lado), a 1,3 m/s
  const p = c.fisica.corpo.translation(), r = c.fisica.rumo();
  const fx = Math.sin(r), fz = Math.cos(r), dx = -fz, dz = fx; // (dx, dz): para a direita
  const g = { x: p.x + fx * 30 + dx * 5, z: p.z + fz * 30 + dz * 5, vx: -dx * 1.3, vz: -dz * 1.3 };
  t.pessoas = (x, z, raio, visitar) => { if (Math.hypot(g.x - x, g.z - z) <= raio) visitar(g.x, g.z, g.vx, g.vz); };
  let encostou = 0, vMin = Infinity;
  rodar(t, w, 14, { x: 0, z: 500 }, () => {
    g.x += g.vx / 60; g.z += g.vz / 60;
    const k = frenteAte(c, g.x, g.z);
    if (k.frente > -c.fisica.modelo.meio[2] * 2 && k.frente < 0.3 && Math.abs(k.lado) < c.fisica.modelo.meio[0] + 0.3) encostou++;
    vMin = Math.min(vMin, c.fisica.velocidade());
  });
  assert.equal(encostou, 0, 'passou por cima de quem atravessava');
  assert.ok(vMin < 3, `nem diminuiu: ${vMin.toFixed(1)} m/s`);
  assert.ok(c.fisica.velocidade() > 3, 'depois que a pessoa passou, devia seguir');

  // o jogo antigo (só "tem gente aqui?"): para também
  t.pessoas = null;
  const q = c.fisica.corpo.translation(), rr = c.fisica.rumo();
  const px = q.x + Math.sin(rr) * 40, pz = q.z + Math.cos(rr) * 40;
  let menor = Infinity;
  rodar(t, w, 15, { x: 0, z: 500 }, () => { menor = Math.min(menor, frenteAte(c, px, pz).frente); }, null, (x, z, raio) => Math.hypot(x - px, z - pz) < raio);
  assert.ok(menor > 0.3 && Math.abs(c.fisica.velocidade()) < 0.3, `callback antigo: chegou a ${menor.toFixed(2)} m, v ${c.fisica.velocidade().toFixed(1)}`);
});

test('carro quebrado na faixa: quem vem atrás espera, buzina e contorna pela contramão livre (sem bater)', { timeout: 60000 }, async () => {
  const { w, rede, t } = await mundo(mapa([via('reta', [[-300, 0], [300, 0]])]));
  const faixa = faixaNoSentido(rede, 1, 0), contramao = faixaNoSentido(rede, -1, 0);
  const quebrado = poeNaFaixa(t, faixa, 120);
  quebrado.fisica.dano = 1;
  const c = poeNaFaixa(t, faixa, 50);
  // um carro vindo na contramão: tem de esperar ele passar antes de sair para o lado
  const vindo = poeNaFaixa(t, contramao, contramao.comprimento - 250);
  const buzinas: number[] = [];
  t.aoBuzinar = (k) => buzinas.push(k.id);
  // o jogador olhando a cena de perto (ninguém pode simplesmente sumir)
  const q = pontoNaLinha(faixa.pontos, 120);
  t.vista = { x: q.x, z: q.z + 40, dx: 0, dz: -1 };
  const jog = { x: q.x, z: q.z + 40 };
  let bateu = 0, passou = -1, antesDoVindo = false;
  rodar(t, w, 60, jog, (i) => {
    if (!t.carros.includes(c)) return;
    if (sobreposicao(retanguloDe(c), retanguloDe(quebrado)).prof > 0.05) bateu++;
    const k = frenteAte(quebrado, c.fisica.corpo.translation().x, c.fisica.corpo.translation().z);
    if (passou < 0 && k.frente > quebrado.fisica.modelo.meio[2] + 1) {
      passou = i / 60;
      // quando passou, o que vinha na contramão já tinha cruzado com ele
      antesDoVindo = t.carros.includes(vindo) && frenteAte(c, vindo.fisica.corpo.translation().x, vindo.fisica.corpo.translation().z).frente > 0;
    }
  });
  assert.ok(t.carros.includes(c), 'sumiu em vez de contornar (o jogador estava vendo)');
  assert.equal(bateu, 0, 'bateu no quebrado');
  assert.ok(passou > 0, `não passou do quebrado em 60 s (motivo ${c.ia?.motivo}, bloqueado ${c.ia?.bloqueadoHa?.toFixed(1)} s)`);
  assert.ok(!antesDoVindo, 'saiu para a contramão com carro vindo');
  assert.ok(buzinas.includes(c.id), 'não buzinou para o quebrado');
  assert.ok(t.contagem.contornos >= 1);
  // voltou para a faixa dele depois de passar
  const p = c.fisica.corpo.translation(), s = pontoNaLinha(faixa.pontos, c.ia!.s);
  assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 1, `ficou fora da faixa: ${Math.hypot(p.x - s.x, p.z - s.z).toFixed(2)} m`);
});

test('carro do jogador largado no meio da rua: buzinam, contornam; ninguém fica preso para sempre (3 min)', { timeout: 120000 }, async () => {
  // cruz com sinal no meio, trânsito nascendo, o carro do jogador largado numa faixa e um quebrado noutra
  const { w, rede, t } = await mundo(mapa([via('x', [[-300, 0], [0, 0], [300, 0]]), via('z', [[0, -300], [0, 0], [0, 300]])]));
  t.semaforos = new Semaforos(rede);
  const a = faixaNoSentido(rede, 1, 0, (f) => f.comprimento > 100 && pontoNaLinha(f.pontos, 0).x < 0);
  const b = faixaNoSentido(rede, 0, 1, (f) => f.comprimento > 100 && pontoNaLinha(f.pontos, 0).z < 0);
  const doJogador = poeNaFaixa(t, a, a.comprimento - 90, false);
  const quebrado = poeNaFaixa(t, b, b.comprimento - 70);
  quebrado.fisica.dano = 1;
  t.quantidadeIa = 10;
  const jog = { x: 12, z: 12 }; // a pé, na esquina
  // olhando para os dois obstáculos: ninguém perto deles pode simplesmente sumir
  t.vista = { x: -20, z: -20, dx: -1, dz: -1 };
  t.pessoas = () => {};
  const paradoDesde = new Map<Carro, number>();
  let pior = 0, quem = '';
  rodar(t, w, 180, jog, (i) => {
    if (i % 30) return;
    for (const c of t.carros) {
      if (!c.ia || c === quebrado) continue;
      if (Math.abs(c.fisica.velocidade()) > 0.5) { paradoDesde.delete(c); continue; }
      const desde = paradoDesde.get(c) ?? i;
      paradoDesde.set(c, desde);
      const s = (i - desde) / 60;
      if (s > pior) { pior = s; quem = `${c.fisica.modelo.nome} #${c.id} (${c.ia.motivo}, bloqueado ${c.ia.bloqueadoHa?.toFixed(0)} s)`; }
    }
  }, doJogador);
  console.log(`maior tempo parado: ${pior.toFixed(0)} s (${quem}); buzinas ${t.contagem.buzinas}, contornos ${t.contagem.contornos}, rés ${t.contagem.res}, sumiram presos ${t.contagem.sumiuPreso}`);
  // um ciclo inteiro de sinal é ~39 s; preso atrás de carro largado não pode passar de um minuto e meio
  assert.ok(pior < 90, `${quem} ficou ${pior.toFixed(0)} s parado`);
  assert.ok(t.contagem.buzinas > 0, 'ninguém buzinou para o carro largado');
  assert.ok(t.contagem.contornos > 0, 'ninguém contornou');
  assert.ok(t.carros.includes(quebrado), 'o quebrado sumiu com o jogador olhando');
});

test('vermelho: para na linha de retenção (sem avançar nem entrar no cruzamento), em fila; no verde, segue', { timeout: 60000 }, async () => {
  const { w, rede, t } = await mundo(mapa([via('x', [[-300, 0], [0, 0], [300, 0]]), via('z', [[0, -300], [0, 0], [0, 300]])]));
  const sem = new Semaforos(rede);
  t.semaforos = sem;
  const faixa = faixaNoSentido(rede, 1, 0, (f) => pontoNaLinha(f.pontos, 0).x < 0);
  const cruz = sem.cruzamentos.get(faixa.para)!;
  assert.ok(cruz, 'a cruz tem sinal');
  const fim = pontoNaLinha(faixa.pontos, faixa.comprimento);
  const grupo = sem.grupoDe(cruz, fim.dx, fim.dz);
  const meio = CICLO / 2;
  sem.t = ((grupo === 0 ? meio : 0) - cruz.fase + CICLO * 10) % CICLO; // vermelho com tempo de sobra
  const fila = [poeNaFaixa(t, faixa, faixa.comprimento - 120), poeNaFaixa(t, faixa, faixa.comprimento - 135), poeNaFaixa(t, faixa, faixa.comprimento - 150)];
  // linha de retenção: 1,5 m antes do fim da faixa
  const linha = pontoNaLinha(faixa.pontos, faixa.comprimento - 1.5);
  const longe = { x: 5000, z: 0 };
  t.raioVida = 1e9;
  let passouDaLinha = 0;
  rodar(t, w, 30, longe, () => {
    sem.t -= 1 / 60; // segura o vermelho
    const k = frenteAte(fila[0], linha.x, linha.z);
    if (k.frente < -0.1) passouDaLinha++;
  });
  const p = fila[0].fisica.corpo.translation();
  assert.equal(passouDaLinha, 0, 'o para-choque passou da linha no vermelho');
  assert.ok(Math.hypot(p.x - cruz.x, p.z - cruz.z) > cruz.raio + fila[0].fisica.modelo.meio[2], 'entrou no cruzamento');
  const ateLinha = frenteAte(fila[0], linha.x, linha.z).frente;
  assert.ok(ateLinha < 2.5, `parou longe da linha: ${ateLinha.toFixed(2)} m`);
  for (const c of fila) assert.ok(Math.abs(c.fisica.velocidade()) < 0.3, 'a fila devia estar parada');
  for (const c of fila) assert.equal(c.ia!.motivo === 'sinal' || c.ia!.motivo === 'carro', true);
  // fila sem encostar um no outro
  for (let i = 1; i < fila.length; i++) assert.ok(sobreposicao(retanguloDe(fila[i - 1]), retanguloDe(fila[i])).prof < -0.5, 'fila colada');
  // abre: todos saem
  sem.t = ((grupo === 0 ? 0 : meio) - cruz.fase + 1 + CICLO * 10) % CICLO;
  const vMax = fila.map(() => 0);
  rodar(t, w, 12, longe, () => fila.forEach((c, i) => { vMax[i] = Math.max(vMax[i], c.fisica.velocidade()); }));
  for (const v of vMax) assert.ok(v > 3, `não saiu no verde: ${v.toFixed(1)} m/s`);
});

test('curva fechada no cruzamento: chega mais devagar que em frente (e não sai da pista)', { timeout: 60000 }, async () => {
  const { w, rede, t } = await mundo(mapa([via('x', [[-300, 0], [0, 0], [300, 0]]), via('z', [[0, -300], [0, 0], [0, 300]])]));
  const faixa = faixaNoSentido(rede, 1, 0, (f) => pontoNaLinha(f.pontos, 0).x < 0);
  const saidas = rede.saindoDe[faixa.para].filter((g) => g.trecho !== faixa.trecho);
  const reta = saidas.find((g) => pontoNaLinha(g.pontos, 0).dx > 0.9)!;
  const vira = saidas.find((g) => Math.abs(pontoNaLinha(g.pontos, 0).dz) > 0.9)!;
  const velocidadeNaEsquina = async (saida: Faixa) => {
    for (const c of [...t.carros]) t.remover(c);
    const c = poeNaFaixa(t, faixa, faixa.comprimento - 110);
    c.ia!.proxima = saida;
    let v = 0, foraDaPista = 0;
    rodar(t, w, 20, { x: 5000, z: 0 }, () => {
      const p = c.fisica.corpo.translation();
      if (Math.hypot(p.x, p.z) < 6) v = Math.max(v, c.fisica.velocidade());
      // nas duas ruas (7 m de largura): fora delas é calçada
      if (Math.abs(p.z) > 4.5 && Math.abs(p.x) > 4.5) foraDaPista++;
    });
    return { v, foraDaPista, chegou: c.ia?.faixa === saida };
  };
  const emFrente = await velocidadeNaEsquina(reta), virando = await velocidadeNaEsquina(vira);
  assert.ok(emFrente.chegou && virando.chegou, 'não seguiu para a saída escolhida');
  assert.ok(virando.v < emFrente.v - 2, `virando ${virando.v.toFixed(1)} m/s, em frente ${emFrente.v.toFixed(1)} m/s`);
  assert.equal(virando.foraDaPista, 0, 'subiu na calçada na curva');
});

test('perfil do motorista: o mesmo trânsito (mesma semente) dá os mesmos jeitos, e eles variam', { timeout: 30000 }, async () => {
  const m = mapa([via('reta', [[-300, 0], [300, 0]])]);
  const um = await mundo(m), outro = await mundo(m);
  const faixa = faixaNoSentido(um.rede, 1, 0), faixa2 = faixaNoSentido(outro.rede, 1, 0);
  const perfis = (t: Trafego, f: Faixa) => [20, 40, 60, 80, 100].map((s) => poeNaFaixa(t, f, s).ia!.perfil!);
  const a = perfis(um.t, faixa), b = perfis(outro.t, faixa2);
  assert.deepEqual(a, b);
  assert.ok(new Set(a.map((p) => p.T.toFixed(3))).size >= 4, 'todos iguais');
  // e o jeito muda a velocidade de cruzeiro: o mais apressado anda mais rápido na reta
  const { w, t } = um;
  rodar(t, w, 20, { x: 0, z: 500 });
  const vel = t.carros.map((c) => ({ f: c.ia!.perfil!.fatorVelocidade, v: c.fisica.velocidade() }));
  const rapido = vel.reduce((x, y) => (y.f > x.f ? y : x)), lento = vel.reduce((x, y) => (y.f < x.f ? y : x));
  assert.ok(rapido.f - lento.f > 0.05 ? rapido.v >= lento.v - 0.6 : true, `apressado ${rapido.v.toFixed(1)}, calmo ${lento.v.toFixed(1)}`);
});

test('custo: trafego.passo com ~23 carros e 170 pessoas cabe no orçamento (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 120000 }, async () => {
  const real: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const { w, t } = await mundo(real);
  t.semaforos = new Semaforos(t['rede' as never] as Rede);
  const inicio = real.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const jog = { x: inicio.x, z: inicio.z };
  t.quantidadeIa = 23;
  for (let i = 0; i < 23; i++) if (!t.nascerPerto(jog, 15, 160)) t.nascerIa(jog, true);
  // 170 pessoas andando em volta, num hash espacial como o da população
  const hash = new HashEspacial(4, 256);
  let semente = 7;
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const gente = Array.from({ length: 170 }, () => ({ x: jog.x + (rnd() - 0.5) * 240, z: jog.z + (rnd() - 0.5) * 240, vx: (rnd() - 0.5) * 2.6, vz: (rnd() - 0.5) * 2.6 }));
  t.pessoas = (x, z, r, visitar) => hash.vizinhos(x, z, r, (id) => { const g = gente[id]; visitar(g.x, g.z, g.vx, g.vz); });
  const tempos: number[] = [];
  for (let i = 0; i < 60 * 40; i++) {
    if (i % 2 === 0) {
      hash.limpar();
      gente.forEach((g, k) => { g.x += g.vx / 30; g.z += g.vz / 30; hash.inserir(k, g.x, g.z); });
      const t0 = performance.now();
      t.passo(1 / 30, () => false, jog, null);
      if (i > 60 * 5) tempos.push(performance.now() - t0);
    }
    for (const c of t.carros) c.fisica.passo(1 / 60);
    w.step();
  }
  tempos.sort((a, b) => a - b);
  const media = tempos.reduce((s, x) => s + x, 0) / tempos.length, p95 = tempos[Math.floor(tempos.length * 0.95)];
  console.log(`trafego.passo: média ${media.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, ${t.carros.length} carros`);
  assert.ok(t.carros.length >= 15, `só ${t.carros.length} carros`);
  // orçamento do trânsito dentro dos ~1,3 ms da simulação inteira (com folga para a suíte em paralelo)
  assert.ok(media < 0.6, `média ${media.toFixed(3)} ms`);
  assert.ok(p95 < 1.5, `p95 ${p95.toFixed(3)} ms`);
});

test('mapa real com gente atravessando por 2 min: ninguém atropelado de frente, ninguém parado para sempre', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa', timeout: 180000 }, async () => {
  const real: Mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const { w, rede, t } = await mundo(real);
  t.raioVida = 260;
  t.semaforos = new Semaforos(rede);
  const inicio = real.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim')!;
  const jog = { x: inicio.x, z: inicio.z };
  t.quantidadeIa = 20;
  for (let i = 0; i < 20; i++) if (!t.nascerPerto(jog, 15, 160)) t.nascerIa(jog, true);
  // gente que atravessa as ruas (de um lado para o outro, às vezes parando no meio), sem olhar
  const hash = new HashEspacial(4, 256);
  let semente = 11;
  const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const gente = Array.from({ length: 200 }, () => {
    const f = rede.faixas[Math.floor(rnd() * rede.faixas.length)], k = f.pontos[Math.floor(rnd() * f.pontos.length)], a = rnd() * Math.PI * 2;
    return { x: k[0] + Math.cos(a) * 6, z: k[1] + Math.sin(a) * 6, vx: -Math.cos(a) * 1.2, vz: -Math.sin(a) * 1.2, pausa: 0 };
  });
  t.pessoas = (x, z, r, visitar) => hash.vizinhos(x, z, r, (id) => { const g = gente[id]; visitar(g.x, g.z, g.pausa > 0 ? 0 : g.vx, g.pausa > 0 ? 0 : g.vz); });
  let atropelos = 0, pior = 0, soma = 0, n = 0;
  const paradoDesde = new Map<Carro, number>();
  for (let i = 0; i < 60 * 120; i++) {
    if (i % 2 === 0) {
      hash.limpar();
      gente.forEach((g, k) => {
        if (g.pausa > 0) g.pausa -= 1 / 30;
        else { g.x += g.vx / 30; g.z += g.vz / 30; if (rnd() < 0.002) g.pausa = 3; if (rnd() < 0.003) { g.vx = -g.vx; g.vz = -g.vz; } }
        hash.inserir(k, g.x, g.z);
      });
      t.passo(1 / 30, () => false, jog, null);
    }
    for (const c of t.carros) c.fisica.passo(1 / 60);
    w.step();
    if (i % 6) continue;
    for (const c of t.carros) {
      if (!c.ia) continue;
      const v = c.fisica.velocidade();
      soma += Math.abs(v); n++;
      // de frente e rápido: o carro foi para cima de alguém (quem anda para dentro do carro parado ou devagar não conta)
      if (v > 2.5) for (const g of gente) { const k = frenteAte(c, g.x, g.z); if (k.frente < 0.3 && k.frente > -c.fisica.modelo.meio[2] * 0.4 && Math.abs(k.lado) < c.fisica.modelo.meio[0]) atropelos++; }
      if (Math.abs(v) > 0.3) { paradoDesde.delete(c); continue; }
      const desde = paradoDesde.get(c) ?? i;
      paradoDesde.set(c, desde);
      pior = Math.max(pior, (i - desde) / 60);
    }
  }
  console.log(`gente na frente a mais de 2,5 m/s: ${atropelos}; maior tempo parado: ${pior.toFixed(0)} s; velocidade média ${(soma / n).toFixed(1)} m/s; presos que sumiram ${t.contagem.sumiuPreso}, buzinas ${t.contagem.buzinas}`);
  assert.equal(atropelos, 0, 'foi para cima de gente a mais de 2,5 m/s');
  assert.ok(pior < 90, `carro parado ${pior.toFixed(0)} s`);
  assert.ok(soma / n > 1.5, `trânsito quase parado: ${(soma / n).toFixed(1)} m/s`);
});
