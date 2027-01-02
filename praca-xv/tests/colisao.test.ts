// À prova de falha: com o mapa real e a colisão tirada da arte, o jogador nunca pode entrar
// dentro de nada (tronco, grade, estátua, banco, prédio, escada) e tem de ser barrado ao
// andar ou correr de encontro a cada tipo de obstáculo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import RAPIER from '@dimforge/rapier3d-compat';
import { Mesh, Vector3, type Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { construirMundo } from '../src/mundo/construir.ts';
import { malhaDeColisao } from '../src/mundo/colisao.ts';
import { Jogador } from '../src/jogador/jogador.ts';
import { fabricaProcedural } from '../src/humanos/humanoide.ts';
import { GRUPO, grupos } from '../src/motor/fisica.ts';
import type { Mapa } from '../src/mundo/tipos.ts';
import type { EstadoEntrada } from '../src/motor/entrada.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);
const CENARIO = new URL('../gerado/cenario/', import.meta.url);

// o mundo desenha texturas num canvas; no Node basta um canvas que aceita tudo
const nada: unknown = new Proxy(() => nada, { get: (_, k) => (k === 'width' || k === 'height' ? 64 : nada), apply: () => nada });
(globalThis as Record<string, unknown>).document ??= { createElement: () => nada };

const E = (o: Partial<EstadoEntrada>): EstadoEntrada => ({ mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0, ...o });

test('mapa real: jogador não atravessa tronco, grade, estátua, banco, prédio nem escada', { skip: !existsSync(MAPA) && 'rode o preparar-mapa antes', timeout: 240000 }, async () => {
  await RAPIER.init();
  await MeshoptDecoder.ready;
  const R = RAPIER;
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const fisica = new R.World({ x: 0, y: -9.81, z: 0 });
  fisica.timestep = 1 / 60;
  construirMundo(mapa, R as never, fisica, true);
  const fixo = fisica.createRigidBody(R.RigidBodyDesc.fixed());
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // pontos de cada tipo de obstáculo, na altura do corpo (0,3 a 1,6 m do chão)
  const alvos: Record<string, [number, number, number][]> = { tronco: [], ferro_verde: [], bronze: [], madeira: [], granito: [] };
  for (const nome of mapa.blocos!.lista) {
    const buf = readFileSync(new URL(`${nome}.glb`, CENARIO));
    const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
    const g = gltf.scene as Group;
    const { vertices, indices } = malhaDeColisao(g);
    fisica.createCollider(R.ColliderDesc.trimesh(vertices, indices, R.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)), fixo);
    g.traverse((o) => {
      const tipo = (o as Mesh).isMesh ? o.name.replace(/__.*$/, '') : '';
      if (!(tipo in alvos)) return;
      const p = (o as Mesh).geometry.getAttribute('position');
      const todos: Vector3[] = [];
      for (let i = 0; i < p.count; i++) todos.push(new Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      for (let i = 0; i < todos.length; i += 97) {
        const q = todos[i];
        if (q.y < 0.35 || Math.abs(q.x) > 300 || Math.abs(q.z) > 290) continue;
        // mira no centro da peça (média dos vértices a até 60 cm): mirar na borda só raspa
        let cx = 0, cz = 0, n = 0;
        for (const w of todos) if (Math.abs(w.x - q.x) < 0.6 && Math.abs(w.z - q.z) < 0.6) { cx += w.x; cz += w.z; n++; }
        // troncos e estátuas são verticais: o ponto vale na altura do corpo (até 1,2 m)
        alvos[tipo].push([cx / n, Math.min(q.y, 1.2), cz / n]);
      }
    });
  }
  fisica.step();
  // um pouco menor que o do jogador (e mais alto no pé, onde a borda de um meio-fio pode raspar): só acusa se entrar de verdade
  const corpo = new R.Capsule(0.55, 0.24);
  const dentro = (j: Jogador) => {
    let bateu = false;
    const t = j.corpo.translation();
    fisica.intersectionsWithShape(t, { x: 0, y: 0, z: 0, w: 1 }, corpo, (c) => { bateu = true; if (process.env.DEPURAR) console.log('colisor', c.shape.type, JSON.stringify(c.translation()), JSON.stringify((c.shape as never as { halfExtents?: unknown }).halfExtents ?? null)); return false; }, undefined, grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO), j.colisor, j.corpo);
    return bateu;
  };
  const livre = (x: number, y: number, z: number) => {
    let bateu = false;
    fisica.intersectionsWithShape({ x, y: y + 0.95, z }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.6, 0.32), () => { bateu = true; return false; }, undefined, grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO));
    return !bateu;
  };
  const chao = (x: number, z: number) => {
    const h = fisica.castRay(new R.Ray({ x, y: 40, z }, { x: 0, y: -1, z: 0 }), 60, true, undefined, grupos(GRUPO.PESSOA, GRUPO.CHAO | GRUPO.PREDIO));
    return h ? 40 - h.timeOfImpact : null;
  };
  const relatorio: string[] = [];
  for (const [tipo, pts] of Object.entries(alvos)) {
    assert.ok(pts.length > 0, `nenhum ${tipo} no mapa`);
    let testados = 0, barrados = 0;
    for (let k = 0; k < pts.length && testados < 12; k += Math.max(1, Math.floor(pts.length / 40))) {
      const [tx, ty, tz] = pts[k];
      // começa a 3 m do alvo, num lugar livre e com chão perto da altura do alvo
      let inicio: [number, number, number] | null = null;
      for (let a = 0; a < 16 && !inicio; a++) {
        const ang = (a / 16) * Math.PI * 2 + k;
        const sx = tx + Math.sin(ang) * 3, sz = tz + Math.cos(ang) * 3, sy = chao(sx, sz);
        if (sy !== null && ty - sy > 0.3 && ty - sy < 1.6 && livre(sx, sy, sz)) inicio = [sx, sy, sz];
      }
      if (!inicio) continue;
      testados++;
      const j = new Jogador(R as never, fisica, fabricaProcedural(), inicio[0], inicio[2]);
      j.corpo.setTranslation({ x: inicio[0], y: inicio[1] + 0.94, z: inicio[2] }, true);
      fisica.step();
      const dx = tx - inicio[0], dz = tz - inicio[2], l = Math.hypot(dx, dz);
      const frente: [number, number] = [dx / l, dz / l];
      for (let i = 0; i < 150; i++) {
        j.andar(1 / 60, E({ my: 1, correr: i % 2 === 0 }), frente);
        fisica.step();
        if (process.env.DEPURAR === tipo && i % 6 === 0 && Math.abs(tx + 136.5) < 1) { const t = j.corpo.translation(); console.log('traj', i, t.x.toFixed(2), t.y.toFixed(2), t.z.toFixed(2), 'alvo', tx.toFixed(2), tz.toFixed(2), 'inicio', inicio.map((n) => n.toFixed(2)).join(',')); }
        if (process.env.DEPURAR && dentro(j)) { const t = j.corpo.translation(); console.log(tipo, i, t.x.toFixed(2), t.y.toFixed(2), t.z.toFixed(2), 'inicio', inicio.map((n) => n.toFixed(2)).join(','), 'alvo', tx.toFixed(2), ty.toFixed(2), tz.toFixed(2)); }
        assert.ok(!dentro(j), `${tipo} em (${tx.toFixed(1)}, ${tz.toFixed(1)}): o jogador entrou no obstáculo`);
      }
      const t = j.corpo.translation();
      const avancou = ((t.x - inicio[0]) * dx + (t.z - inicio[2]) * dz) / l;
      const desvio = Math.abs(((t.x - inicio[0]) * dz - (t.z - inicio[2]) * dx) / l);
      // barrado, contornou deslizando (como gente de verdade) ou subiu por cima de algo baixo; atravessar em linha reta, nunca
      if (avancou < l + 0.2 || desvio > 0.3 || t.y - 0.94 > ty - 0.1) barrados++;
      else relatorio.push(`${tipo} (${tx.toFixed(1)}, ${ty.toFixed(1)}, ${tz.toFixed(1)}): passou ${avancou.toFixed(1)} m em linha reta, pé em ${(t.y - 0.94).toFixed(2)}`);
      fisica.removeRigidBody(j.corpo);
    }
    assert.ok(testados >= Math.min(4, pts.length), `poucos ${tipo} testados: ${testados}`);
    assert.equal(barrados, testados, `atravessou ${tipo}:\n${relatorio.join('\n')}`);
  }
});
