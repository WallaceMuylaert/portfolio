// Semáforos: os dois grupos de um cruzamento nunca ficam verdes juntos; carro para no
// vermelho e atravessa o amarelo se não dá para parar; pedestre atravessa com o verde certo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Semaforos, CICLO } from '../src/veiculos/semaforos.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { ESBOCO } from '../src/mundo/esboco.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

test('nunca dois verdes ao mesmo tempo, e cada grupo tem a sua vez no ciclo', () => {
  const rede = existsSync(MAPA) ? montarRede(JSON.parse(readFileSync(MAPA, 'utf8'))) : montarRede(ESBOCO);
  const s = new Semaforos(rede);
  assert.ok(s.cruzamentos.size > 0, 'há cruzamentos com sinal');
  for (const c of s.cruzamentos.values()) {
    const viuVerde = [false, false];
    for (s.t = 0; s.t < CICLO; s.t += 0.25) {
      const a = s.luzGrupo(c, 0).luz, b = s.luzGrupo(c, 1).luz;
      assert.ok(!(a !== 'vermelho' && b !== 'vermelho'), `cruzamento ${c.no} com os dois grupos abertos em t=${s.t}`);
      if (a === 'verde') viuVerde[0] = true;
      if (b === 'verde') viuVerde[1] = true;
    }
    assert.deepEqual(viuVerde, [true, true]);
  }
});

test('motorista: para no vermelho; no amarelo para se dá, passa se está em cima', () => {
  assert.equal(Semaforos.deveParar('vermelho', 20, 10), true);
  assert.equal(Semaforos.deveParar('verde', 5, 10), false);
  assert.equal(Semaforos.deveParar('amarelo', 40, 10), true);
  assert.equal(Semaforos.deveParar('amarelo', 3, 12), false);
  assert.equal(Semaforos.deveParar('vermelho', -2, 5), false, 'já dentro do cruzamento: sai dele');
});

test('pedestre: atravessa junto com o verde da direção em que anda, espera no contrário', () => {
  const rede = montarRede(existsSync(MAPA) ? JSON.parse(readFileSync(MAPA, 'utf8')) : ESBOCO);
  const s = new Semaforos(rede);
  const c = [...s.cruzamentos.values()][0];
  const dx = Math.sin(c.eixo), dz = Math.cos(c.eixo); // anda alinhado com o grupo 0
  s.t = (CICLO - c.fase + 1) % CICLO; // começo do verde do grupo 0
  assert.equal(s.luzGrupo(c, 0).luz, 'verde');
  assert.equal(s.pedestrePode(c.x + 6, c.z, dx, dz), true);
  assert.equal(s.pedestrePode(c.x + 6, c.z, dz, -dx), false, 'atravessando na frente dos carros que estão no verde');
});

test('sinais só em cruzamentos de verdade, com o poste na calçada e não no meio da rua (mapa real)', { skip: !existsSync(new URL('../gerado/mapa-jogo.json', import.meta.url)) && 'sem o mapa' }, async () => {
  const { readFileSync } = await import('node:fs');
  const mapa = JSON.parse(readFileSync(new URL('../gerado/mapa-jogo.json', import.meta.url), 'utf8'));
  const rede = montarRede(mapa);
  const s = new Semaforos(rede);
  const cruz = [...s.cruzamentos.values()];
  const postes = cruz.flatMap((c) => c.chegadas.filter((ch) => ch.poste).map((ch) => ch.poste!));
  // nada de dois cruzamentos com sinal colados
  for (const a of cruz) for (const b of cruz) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 25, 'dois sinais na mesma esquina');
  // poste fora do asfalto de qualquer rua
  const distSeg = (px: number, pz: number, a: number[], b: number[]) => {
    const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / l2));
    return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
  };
  let noAsfalto = 0;
  for (const p of postes) {
    const dentro = rede.trechos.some((t) => t.pontos.some((q, i) => i > 0 && distSeg(p.x, p.z, t.pontos[i - 1], q) < t.largura / 2 - 0.2));
    if (dentro) noAsfalto++;
  }
  assert.ok(noAsfalto / postes.length < 0.1, `${noAsfalto} de ${postes.length} postes no asfalto`);
  assert.ok(cruz.length > 3, `só ${cruz.length} cruzamentos com sinal`);
  console.log(`cruzamentos com sinal: ${cruz.length}, postes: ${postes.length}, no asfalto: ${noAsfalto}`);
});

test('estado da luz: diz quanto falta para mudar; sem sinal, verde sem fim; freada do motorista no amarelo', () => {
  const rede = montarRede(existsSync(MAPA) ? JSON.parse(readFileSync(MAPA, 'utf8')) : ESBOCO);
  const s = new Semaforos(rede);
  const c = [...s.cruzamentos.values()][0];
  const dx = Math.sin(c.eixo), dz = Math.cos(c.eixo);
  s.t = (CICLO - c.fase + 1) % CICLO; // 1 s de verde do grupo 0
  const e = s.estado(c.no, dx, dz);
  assert.equal(e.luz, 'verde');
  assert.ok(Math.abs(e.resta - 14) < 0.01, `resta ${e.resta}`);
  assert.equal(s.estado(c.no, dx, dz).luz, s.luz(c.no, dx, dz));
  const semSinal = rede.nos.find((n) => !s.cruzamentos.has(n.id))!;
  assert.deepEqual(s.estado(semSinal.id, 1, 0), { luz: 'verde', resta: Infinity });
  // quem freia mais macio (b menor) passa no amarelo numa distância em que o outro para
  assert.equal(Semaforos.deveParar('amarelo', 20, 11, 3.5), true);
  assert.equal(Semaforos.deveParar('amarelo', 20, 11, 2.5), false);
});
