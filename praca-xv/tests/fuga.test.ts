// Ninguém sai correndo à toa: andar ou trotar pelo meio do povo, com o trânsito buzinando em
// volta, nunca faz alguém fugir. Só susto de verdade (derrubar alguém, batida) faz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESBOCO } from '../src/mundo/esboco.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import { Eventos } from '../src/motor/eventos.ts';
import { Populacao, Posicao, Mente, TROMBADA, type Contexto } from '../src/npc/populacao.ts';
import { Acao } from '../src/npc/mente.ts';

function praca() {
  const rede = montarRede(ESBOCO);
  const nav = montarNavegacao(ESBOCO, rede);
  const eventos = new Eventos();
  const pop = new Populacao(nav.grade, nav.destinos, eventos, 120, 7);
  while (pop.prepararCampos()) { /* todos os campos */ }
  return { pop, eventos };
}

/** o jogador dá voltas pelo meio do povo a `vel` m/s por `segundos`; devolve quantos fugiram */
function passear(vel: number, segundos: number, buzinas: boolean) {
  const { pop, eventos } = praca();
  const ctx: Contexto = { hora: 12, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(100, ctx, 40);
  const dt = 1 / 30;
  const fugiram = new Set<number>();
  for (let i = 0; i < segundos / dt; i++) {
    const t = i * dt, ang = (t * vel) / 18;
    ctx.jogador.x = Math.sin(ang) * 18; ctx.jogador.z = Math.cos(ang) * 18;
    ctx.jogador.vx = Math.cos(ang) * vel; ctx.jogador.vz = -Math.sin(ang) * vel;
    // como no jogo: a cápsula de quem está colado no jogador avisa a trombada
    for (const eid of pop.vivos) {
      const dx = Posicao.x[eid] - ctx.jogador.x, dz = Posicao.z[eid] - ctx.jogador.z;
      if (Math.hypot(dx, dz) < 0.6) pop.trombar(eid, ctx.jogador.vx / vel, ctx.jogador.vz / vel, vel);
    }
    // o trânsito buzina perto, como faz o tempo todo no jogo
    if (buzinas && i % 45 === 0) eventos.emitir('buzina', ctx.jogador.x + 8, ctx.jogador.z, 0.35, 18, -1);
    pop.passo(dt, ctx);
    eventos.passo(dt);
    for (const eid of pop.vivos) if (Mente.acao[eid] === Acao.Fugir) fugiram.add(eid);
  }
  return fugiram.size;
}

test('andando no meio do povo, com buzinas em volta, ninguém foge', () => {
  assert.equal(passear(1.4, 60, true), 0);
});

test('trotando (joystick todo, sem o botão Correr) no meio do povo, ninguém foge', () => {
  assert.ok(3.3 < TROMBADA.tropeca);
  assert.equal(passear(3.3, 60, true), 0);
});

test('derrubar alguém assusta: a pessoa derrubada se afasta de quem a derrubou depois de levantar', () => {
  const { pop } = praca();
  const ctx: Contexto = { hora: 12, jogador: { x: 0, z: 0, vx: 0, vz: 0, aPe: true }, carros: [] };
  pop.povoar(30, ctx, 20);
  const eid = pop.vivos[0];
  const x0 = Posicao.x[eid], z0 = Posicao.z[eid];
  // o jogador vem de -x em disparada
  pop.trombar(eid, 1, 0, 6.2);
  ctx.jogador.x = x0 - 1; ctx.jogador.z = z0;
  let fugiu = false, xFuga = 0;
  for (let i = 0; i < 30 * 25; i++) {
    pop.passo(1 / 30, ctx);
    if (!pop.caida(eid) && Mente.acao[eid] === Acao.Fugir) { fugiu = true; xFuga = Posicao.x[eid]; }
  }
  assert.ok(fugiu, 'depois de levantar ficou com medo');
  assert.ok(xFuga > x0 - 0.5, 'fugiu para longe de quem derrubou');
});
