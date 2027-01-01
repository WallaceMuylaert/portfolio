// Revisão (caça de bugs): cada teste aqui reproduz um bug achado na revisão e FALHA hoje.
// Estão marcados com `todo` para não quebrar a suíte: quando o bug for corrigido, o teste passa
// e o `todo` pode sair (o node mostra "# TODO" e se passou ou não).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { BufferGeometry, Group, Material } from 'three';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Populacao, Posicao, Movimento, Mente, Visual, type Contexto, type CarroVisto } from '../src/npc/populacao.ts';
import { Acao } from '../src/npc/mente.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Policia } from '../src/justica/policia.ts';
import { Trafego, type Carro } from '../src/veiculos/trafego.ts';
import { FisicaCarro, MODELOS } from '../src/veiculos/fisicaCarro.ts';
import { VisualCarro } from '../src/veiculos/visualCarro.ts';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos, type Rapier } from '../src/motor/fisica.ts';
import type { Mapa } from '../src/mundo/tipos.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);
const SEM_MAPA = !existsSync(MAPA) && 'sem o mapa';
const R = RAPIER as unknown as Rapier;
const E = (o: object) => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, olharX: 0, olharY: 0, ...o });

let cache: { mapa: Mapa; nav: ReturnType<typeof montarNavegacao> } | null = null;
const real = () => {
  if (cache) return cache;
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  return (cache = { mapa, nav: montarNavegacao(mapa, montarRede(mapa)) });
};
const chafariz = (mapa: Mapa) => mapa.lugares.find((l) => /chafariz/i.test(l.nome ?? ''))!;

/** população do jeito que o main.ts roda (campos pedidos e calculados aos poucos, orçamento do celular) */
function populacaoDoJogo(n: number) {
  const { mapa, nav } = real();
  const eventos = new Eventos();
  const pop = new Populacao(nav.grade, nav.destinos, eventos, n);
  pop.pelaAgenda = true;
  const c = chafariz(mapa);
  const ctx: Contexto = { hora: 12, jogador: { x: c.x - 12, z: c.z + 6, vx: 0, vz: 0, aPe: true }, carros: [] };
  for (let i = 0; i < 6 && pop.prepararCampos(); i++) { /* como no main: 6 campos antes de começar */ }
  pop.povoar(Math.round(n * 0.6), ctx);
  const passo = () => { pop.passo(1 / 30, ctx); eventos.passo(1 / 30); pop.prepararCampos(false); pop.trabalharCampos(6000); };
  return { pop, ctx, passo, nav, mapa };
}

/** componentes ligados do chão andável (4 vizinhos); devolve o rótulo de cada célula e o maior */
function componentes(g: ReturnType<typeof real>['nav']['grade']) {
  const L = g.larg, A = g.alt, comp = new Int32Array(L * A).fill(-1), tam: number[] = [];
  for (let s = 0; s < L * A; s++) {
    if (!g.custo[s] || comp[s] >= 0) continue;
    const id = tam.length, pilha = [s]; comp[s] = id; let t = 0;
    while (pilha.length) {
      const c = pilha.pop()!; t++;
      const i = c % L, j = (c - i) / L;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= L || nj >= A) continue;
        const v = nj * L + ni;
        if (g.custo[v] && comp[v] < 0) { comp[v] = id; pilha.push(v); }
      }
    }
    tam.push(t);
  }
  return { comp, principal: tam.indexOf(Math.max(...tam)) };
}

// ---------------------------------------------------------------- pessoas congeladas

test('ilhas: todo destino (saída, mirante...) fica no chão ligado ao resto da praça', { skip: SEM_MAPA }, () => {
  const { nav } = real();
  const { comp, principal } = componentes(nav.grade);
  const fora = nav.destinos.filter((d) => comp[nav.grade.maisProximaAndavel(d.x, d.z)] !== principal).map((d) => d.id);
  assert.deepEqual(fora, [], `${fora.length} destinos numa ilha: ${fora.join(', ')}`);
});

test('ninguém fica preso indo para um lugar aonde não dá para chegar (15 min de jogo)', { skip: SEM_MAPA, timeout: 240000 }, () => {
  const { pop, passo, nav } = populacaoDoJogo(90);
  for (let i = 0; i < 30 * 60 * 15; i++) passo();
  let presos = 0;
  for (const e of pop.vivos) {
    const d = Mente.destino[e];
    if (d < 0 || Mente.chegou[e] || pop.caida(e)) continue;
    const L = nav.destinos[d];
    if (!nav.grade.temCampo(L.id)) continue;
    const campo = nav.grade.pedirCampo(L.id, L.x, L.z)!;
    if (!Number.isFinite(campo[nav.grade.celula(Posicao.x[e], Posicao.z[e])])) presos++;
  }
  assert.ok(presos <= 2, `${presos} de ${pop.vivos.length} pessoas presas (campo infinito onde estão)`);
});

test('quem decide sentar chega ao banco e senta (mapa real, 10 min)', { skip: SEM_MAPA, timeout: 240000, todo: 'o campo zera na célula de 2 m e a pessoa para a ~2 m do banco: ir reto até o banco fez bolos de gente; falta um jeito de sentar sem amontoar' }, () => {
  const { pop, passo, nav } = populacaoDoJogo(90);
  const ep = new Map<number, { d: number; sentou: boolean; parado: number; px: number; pz: number }>();
  let sentaram = 0, emPe = 0;
  for (let i = 0; i < 30 * 60 * 10; i++) {
    passo();
    for (const e of pop.vivos) {
      const q = ep.get(e);
      if (Mente.acao[e] === Acao.Sentar && Mente.destino[e] >= 0) {
        if (!q || q.d !== Mente.destino[e]) ep.set(e, { d: Mente.destino[e], sentou: false, parado: 0, px: Posicao.x[e], pz: Posicao.z[e] });
        const s = ep.get(e)!, b = nav.destinos[s.d];
        if (Visual.anim[e] === 'sentado' && !s.sentou) { s.sentou = true; sentaram++; }
        s.parado = Math.hypot(Posicao.x[e] - s.px, Posicao.z[e] - s.pz) < 0.05 ? s.parado + 1 / 30 : 0;
        s.px = Posicao.x[e]; s.pz = Posicao.z[e];
        if (!s.sentou && s.parado > 8 && Math.hypot(b.x - Posicao.x[e], b.z - Posicao.z[e]) < 3) { emPe++; ep.delete(e); }
      } else if (q) ep.delete(e);
    }
  }
  assert.ok(sentaram > emPe * 2, `sentaram ${sentaram}, ficaram em pé parados do lado do banco ${emPe}`);
});

test('destinos: a célula onde o campo zera fica dentro do raio de chegada (senão a pessoa para antes e não "chega")', { skip: SEM_MAPA, todo: 'chafariz (8,6 m), Paço (4 m), PGE (3,1 m) e os 28 bancos: a pessoa para na célula do destino e fica plantada' }, () => {
  const { nav } = real();
  const g = nav.grade;
  const raio: Record<string, number> = { banco: 0.6, comida: 1.5, saida: 2.5, barca: 2.5, abrigo: 3, parada: 3 };
  const ruins: string[] = [];
  for (const d of nav.destinos) {
    const [cx, cz] = g.centro(g.maisProximaAndavel(d.x, d.z));
    // pior caso: entra na célula pelo canto mais longe do ponto
    const pior = Math.hypot(cx - d.x, cz - d.z) + g.tam * Math.SQRT1_2;
    if (pior > (raio[d.tipo] ?? 2.2)) ruins.push(`${d.id} (${pior.toFixed(1)} m)`);
  }
  assert.deepEqual(ruins, [], `${ruins.length} destinos onde dá para parar fora do raio: ${ruins.slice(0, 8).join(', ')}...`);
});

// ---------------------------------------------------------------- atravessando

test('quem está caído no chão continua visível para carros e bonde (hash espacial)', { skip: SEM_MAPA, todo: 'separarCorpos refaz o hash sem os caídos; trafego.passo e o bonde (main.ts) usam esse hash e passam por cima de quem está no chão' }, () => {
  const { pop, ctx, passo } = populacaoDoJogo(60);
  for (let i = 0; i < 30; i++) passo();
  const e = pop.vivos[0];
  pop.atropelar(e, 6, 0);
  for (let i = 0; i < 10; i++) pop.passo(1 / 30, ctx);
  assert.ok(pop.caida(e), 'devia continuar caída');
  // é o que o main.ts faz em pedestreNoCaminho (o carro freia) e no bonde
  let achou = false;
  pop.hash.vizinhos(Posicao.x[e], Posicao.z[e], 1.6, (o) => { if (o === e) achou = true; });
  assert.ok(achou, 'a pessoa caída sumiu do hash: o carro não freia para ela');
});

test('pessoas não atravessam um carro parado no caminho (largado pelo jogador, parado no sinal)', { skip: SEM_MAPA, timeout: 60000, todo: 'mover() só olha carros andando (para atravessar a rua); separarCorpos ignora carros: 16 pessoas passam por dentro de 12 carros em 12 s' }, () => {
  const { nav, mapa } = real();
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 120);
  while (pop.prepararCampos()) { /* */ }
  const c = chafariz(mapa);
  const ctx: Contexto = { hora: 12, jogador: { x: 9999, z: 9999, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(100, { ...ctx, jogador: { x: c.x, z: c.z, vx: 0, vz: 0, aPe: true } });
  for (let i = 0; i < 30 * 20; i++) pop.passo(1 / 30, ctx);
  const alvos = pop.vivos.filter((e) => Math.hypot(Movimento.vx[e], Movimento.vz[e]) > 0.9 && !pop.caida(e)).slice(0, 12);
  const carros: CarroVisto[] = alvos.map((e) => {
    const v = Math.hypot(Movimento.vx[e], Movimento.vz[e]), dx = Movimento.vx[e] / v, dz = Movimento.vz[e] / v;
    return { x: Posicao.x[e] + dx * 3, z: Posicao.z[e] + dz * 3, vx: 0, vz: 0, rumo: Math.atan2(-dz, dx), meioX: 0.9, meioZ: 2.2, id: 100 + e };
  });
  ctx.carros = carros;
  const dentro = new Set<number>();
  for (let i = 0; i < 30 * 12; i++) {
    pop.passo(1 / 30, ctx);
    for (const k of carros) for (const e of pop.vivos) {
      const rx = Posicao.x[e] - k.x, rz = Posicao.z[e] - k.z, s = Math.sin(k.rumo), co = Math.cos(k.rumo);
      if (Math.abs(rx * s + rz * co) < k.meioZ - 0.1 && Math.abs(rx * co - rz * s) < k.meioX - 0.1) dentro.add(e);
    }
  }
  assert.equal(dentro.size, 0, `${dentro.size} pessoas passaram por dentro da lataria`);
});

test('sair do carro encostado numa parede não põe o jogador dentro da parede', { todo: 'Jogador.sair() desce sempre a meio metro da porta esquerda sem testar se cabe; o controle de personagem anda livre por dentro do colisor' }, async () => {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  const f = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  const m = MODELOS.find((x) => !x.duasRodas)!;
  // rumo 0: o lado do motorista (esquerdo) é +x; parede a 40 cm da lataria
  const parede = { de: m.meio[0] + 0.4, ate: m.meio[0] + 1.4 };
  w.createCollider(R.ColliderDesc.cuboid(0.5, 3, 10).setTranslation(parede.de + 0.5, 3, 0).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), f);
  const fisica = new FisicaCarro(R, w, m, 0, 0, 0);
  const c: Carro = { id: 1, fisica, visual: new VisualCarro(m, m.cores[0]), ia: null, estacionado: true, freando: false };
  for (let i = 0; i < 60; i++) { fisica.passo(1 / 60); w.step(); }
  const j = new Jogador(R, w, fabricaProcedural(), -5, 0);
  j.entrar(c); j.sair(); w.step();
  for (let i = 0; i < 60; i++) { j.andar(1 / 60, E({ my: 1 }), [0, -1]); w.step(); }
  assert.ok(!(j.x > parede.de - 0.25 && j.x < parede.ate + 0.25), `jogador em x=${j.x.toFixed(2)}, dentro da parede (${parede.de.toFixed(2)} a ${parede.ate.toFixed(2)})`);
});

// ---------------------------------------------------------------- vazamento e laço

test('carro que sai do trânsito libera geometrias e materiais (memória da placa de vídeo)', async () => {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 });
  const rede = montarRede(ESBOCO);
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 0);
  let geos = 0, mats = 0;
  const gd = BufferGeometry.prototype.dispose, md = Material.prototype.dispose;
  BufferGeometry.prototype.dispose = function () { geos++; return gd.call(this); };
  Material.prototype.dispose = function () { mats++; return md.call(this); };
  try {
    const c = t.criar(0, 0, 0, null, MODELOS[1]);
    let n = 0; c.visual.raiz.traverse((o) => { if ((o as { geometry?: unknown }).geometry) n++; });
    t.remover(c);
    assert.ok(geos >= n && mats >= 1, `${n} malhas no carro; geometrias liberadas ${geos}, materiais ${mats}`);
  } finally { BufferGeometry.prototype.dispose = gd; Material.prototype.dispose = md; }
});

test('com o jogo pausado (diálogo, processo) o trânsito não some nem dá ré sozinho', { skip: SEM_MAPA, timeout: 60000, todo: 'main.ts pausa só a física (acumulado = 0); o bloco de 30 Hz continua chamando trafego.passo, que conta "preso" e remove carros' }, async () => {
  await RAPIER.init();
  const { mapa } = real();
  const rede = montarRede(mapa);
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  w.createCollider(R.ColliderDesc.cuboid(900, 0.5, 900).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), w.createRigidBody(R.RigidBodyDesc.fixed()));
  const t = new Trafego(R, w, rede, new Group(), new Eventos(), 12);
  const c = chafariz(mapa), jog = { x: c.x, z: c.z };
  for (let i = 0; i < 12; i++) t.nascerIa(jog, true);
  for (let i = 0; i < 120; i++) { for (const k of t.carros) k.fisica.passo(1 / 60); w.step(); if (i % 2) t.passo(1 / 30, () => false, jog, null); }
  const antes = new Set(t.carros);
  t.quantidadeIa = 0; // não nasce ninguém: só conta quem some
  // 10 s com a tela de diálogo aberta: o main.ts não dá passo de física, mas chama trafego.passo
  for (let i = 0; i < 300; i++) t.passo(1 / 30, () => false, jog, null);
  const sumiram = [...antes].filter((k) => !t.carros.includes(k)).length;
  const deRe = t.carros.filter((k) => k.ia && k.ia.re > 0).length;
  assert.equal(sumiram + deRe, 0, `${sumiram} carros sumiram e ${deRe} entraram em ré durante a pausa`);
});

test('polícia perseguindo: recalcular o caminho até o jogador não trava o quadro', { skip: SEM_MAPA, timeout: 60000 }, () => {
  const { nav, mapa } = real();
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 60);
  const c = chafariz(mapa);
  const pol = new Policia(pop, nav.grade);
  pol.comecar(3, c.x + 40, c.z + 40);
  let pior = 0;
  for (let i = 0; i < 30 * 20; i++) {
    const j = { x: c.x + (i / 30) * 4, z: c.z, noCarro: true, velocidade: 4 }; // anda 4 m/s
    const t0 = performance.now();
    pol.passo(1 / 30, j);
    pior = Math.max(pior, performance.now() - t0);
  }
  // folga para a suíte rodando em paralelo; antes passava de 11 ms sozinho
  assert.ok(pior < 8, `passo da polícia levou ${pior.toFixed(1)} ms (meta da simulação inteira: ~2 ms)`);
});

test('feira de sábado: ninguém anda por dentro das barracas', { skip: SEM_MAPA, timeout: 120000, todo: 'a grade marca a barraca com um círculo de 1,2 m em células de 2 m: 48% do colisor (2,3 x 1,2 m) fica andável e o povo passa por dentro' }, () => {
  const { nav, mapa } = real();
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 150);
  while (pop.prepararCampos()) { /* */ }
  pop.feiraAtiva = true;
  const c = chafariz(mapa);
  const ctx: Contexto = { hora: 11, jogador: { x: 9999, z: 9999, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(140, { ...ctx, jogador: { x: c.x + 20, z: c.z, vx: 0, vz: 0, aPe: true } }, 50);
  const dentro = new Set<number>();
  for (let i = 0; i < 30 * 120; i++) {
    pop.passo(1 / 30, ctx);
    if (i % 10) continue;
    for (const b of nav.barracas) for (const e of pop.vivos) {
      const r = b.rumo ?? 0, bx = b.x + Math.sin(r) * 0.15, bz = b.z + Math.cos(r) * 0.15;
      const rx = Posicao.x[e] - bx, rz = Posicao.z[e] - bz;
      // colisor da barraca: 1,15 x 0,6 m de meia-largura, girado pelo rumo (como no main.ts)
      const u = rx * Math.cos(r) - rz * Math.sin(r), v = rx * Math.sin(r) + rz * Math.cos(r);
      if (Math.abs(u) < 1.0 && Math.abs(v) < 0.45) dentro.add(e);
    }
  }
  assert.equal(dentro.size, 0, `${dentro.size} pessoas passaram por dentro de uma barraca em 2 min de feira`);
});

test('derrubado por um carro e entra num carro parado: ao sair, não cai de novo nem escorrega', async () => {
  await RAPIER.init();
  const w = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = 1 / 60;
  const f = w.createRigidBody(R.RigidBodyDesc.fixed());
  w.createCollider(R.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.5, 0).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), f);
  const m = MODELOS.find((x) => !x.duasRodas)!;
  const fisica = new FisicaCarro(R, w, m, 0, 0, 0);
  const c: Carro = { id: 1, fisica, visual: new VisualCarro(m, m.cores[0]), ia: null, estacionado: true, freando: false };
  const j = new Jogador(R, w, fabricaProcedural(), -(m.meio[0] + 0.8), 0);
  for (let i = 0; i < 10; i++) { j.andar(1 / 60, E({}), [0, 1]); w.step(); }
  assert.ok(j.derrubar(6, 0), 'derrubou');
  j.andar(1 / 60, E({}), [0, 1]); w.step();
  j.entrar(c); // o main.ts aceita o "usar" mesmo caído
  for (let i = 0; i < 300; i++) { j.dirigir(1 / 60, E({})); fisica.passo(1 / 60); w.step(); }
  j.sair(); w.step();
  const x0 = j.x;
  for (let i = 0; i < 30; i++) { j.andar(1 / 60, E({}), [0, 1]); w.step(); }
  assert.ok(j.caido <= 0 && Math.abs(j.x - x0) < 0.2, `5 s depois de entrar no carro: caido=${j.caido.toFixed(2)} s, escorregou ${(j.x - x0).toFixed(2)} m ao sair`);
});
