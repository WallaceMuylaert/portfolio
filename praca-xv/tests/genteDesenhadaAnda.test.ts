// Pedestres "congelados": a simulação andava, mas o que era DESENHADO ficava parado (instâncias
// de longe lidas fora do vetor de matrizes, e animação do dono anterior tocando por baixo no
// corpo reaproveitado). Este teste roda minutos de jogo com a câmera seguindo um jogador que
// anda pelo mapa e confere o que vai para a tela, não só a simulação.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

test('depois de minutos de jogo, quem anda é desenhado andando (perto e longe)', { skip: !existsSync(MAPA) && 'sem mapa gerado', timeout: 240000 }, async () => {
  const { montarRede } = await import('../src/mundo/rede.ts');
  const { montarNavegacao } = await import('../src/mundo/navegacao.ts');
  const { Populacao, Posicao, Visual } = await import('../src/npc/populacao.ts');
  const { PosesGente } = await import('../src/npc/posesGente.ts');
  const { Eventos } = await import('../src/motor/eventos.ts');
  const { Semaforos } = await import('../src/veiculos/semaforos.ts');
  const { Multidao } = await import('../src/humanos/multidao.ts');
  const { fabricaProcedural } = await import('../src/humanos/humanoide.ts');
  const mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const rede = montarRede(mapa);
  const nav = montarNavegacao(mapa, rede);
  const sem = new Semaforos(rede);
  const pop = new Populacao(nav.grade, nav.destinos, new Eventos(), 170);
  const c = mapa.lugares.find((l: { nome?: string }) => /chafariz/i.test(l.nome ?? ''));
  const jog = { x: c.x, z: c.z, vx: 0, vz: 0, aPe: true };
  const ctx = { hora: 11, jogador: jog, carros: [], podeAtravessar: (x: number, z: number, dx: number, dz: number) => sem.pedestrePode(x, z, dx, dz) };
  while (pop.prepararCampos()) { /* */ }
  pop.povoar(170, ctx, 90);
  const multidao = new Multidao(fabricaProcedural(), 12, 400, 30);
  const cam = new PerspectiveCamera();
  const poses = new PosesGente();
  const onde = { x: 0, z: 0 };
  const FPS = 30, MIN = 4;
  let tSim = 0, ang = 0;
  const desenhadoEm = (eid: number): [number, number] | null => {
    const r = multidao.raizPerto(eid);
    if (r) return [r.x, r.z];
    const d = multidao.desenhoLonge(eid);
    return d ? [d.x, d.z] : null;
  };
  let janela = new Map<number, [number, number]>();
  let andandoTotal = 0, andandoParado = 0, quadrosVistos = new Set<number>(), maxAcoes = 0;
  for (let q = 0; q < FPS * 60 * MIN; q++) {
    const dtTela = 1 / FPS;
    // o jogador dá voltas grandes pela praça (a câmera vai junto)
    ang += dtTela * 0.05;
    jog.x = c.x + Math.cos(ang) * 60; jog.z = c.z + Math.sin(ang) * 60;
    poses.avancar(dtTela);
    tSim += dtTela;
    if (tSim >= 1 / 30 - 1e-6) {
      const dt = tSim; tSim = 0;
      ctx.hora += dt / 60; sem.passo(dt);
      poses.antesDoPasso(pop.vivos, dt);
      pop.passo(dt, ctx); pop.prepararCampos(false); pop.trabalharCampos(6000);
    }
    const pessoas = pop.vivos.map((eid) => {
      const { x, z } = poses.posicao(eid, onde);
      return { eid, x, z, y: 0, rumo: Posicao.rumo[eid], anim: Visual.anim[eid], ritmo: Visual.ritmo[eid], inclinacao: Visual.inclinacao[eid], aparencia: pop.aparencias[eid] };
    });
    cam.position.set(jog.x, 3, jog.z);
    multidao.atualizar(dtTela, pessoas, cam, 800);
    // a cada 2 s, a partir do terceiro minuto: quem está andando foi desenhado se movendo?
    if (q % (FPS * 2) === 0) {
      const agora = new Map<number, [number, number]>();
      for (const eid of pop.vivos) { const p = desenhadoEm(eid); if (p) agora.set(eid, p); }
      if (q > FPS * 60 * 2) {
        for (const [eid, [x, z]] of agora) {
          const a = janela.get(eid);
          if (!a || Visual.anim[eid] !== 'andar' || Visual.ritmo[eid] < 0.5) continue;
          andandoTotal++;
          if (Math.hypot(x - a[0], z - a[1]) < 0.4) andandoParado++;
        }
        for (const eid of pop.vivos) { const d = multidao.desenhoLonge(eid); if (d && Visual.anim[eid] === 'andar') quadrosVistos.add(d.quadro); }
        // cada corpo de perto toca no máximo a animação atual e a que está saindo
        for (const eid of pop.vivos) {
          const h = multidao.corpoPerto(eid) as unknown as { mixer?: { _actions: { isRunning(): boolean }[] } } | null;
          if (h?.mixer) maxAcoes = Math.max(maxAcoes, h.mixer._actions.filter((x) => x.isRunning()).length);
        }
      }
      janela = agora;
    }
  }
  assert.ok(andandoTotal > 300, `pouca gente andando vista: ${andandoTotal}`);
  assert.ok(andandoParado / andandoTotal < 0.1, `${andandoParado} de ${andandoTotal} desenhados parados enquanto andavam`);
  assert.ok(quadrosVistos.size >= 3, `de longe só ${quadrosVistos.size} quadros do andar`);
  assert.ok(maxAcoes <= 2, `um corpo de perto tocava ${maxAcoes} animações ao mesmo tempo`);
});
