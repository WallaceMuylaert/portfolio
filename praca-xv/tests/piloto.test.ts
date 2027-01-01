// Quem pilota: quadril no selim, mãos nas pegas, pés nos pedais girando (bicicleta), nas
// pedaleiras (moto) ou nos pedais (carro); parado, um pé no chão; e nada se acumula de um
// quadro para o outro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { lerHumanos, PASTA } from './humanos-node.ts';
import { montarFabrica } from '../src/humanos/modelo.ts';
import { APARENCIA_JOGADOR } from '../src/jogador/jogador.ts';
import { VisualCarro } from '../src/veiculos/visualCarro.ts';
import { MODELOS, centroRodaParada } from '../src/veiculos/fisicaCarro.ts';
import { pilotar, pontoDaPalma, soltarPiloto } from '../src/humanos/piloto.ts';

const sem = !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos';

test('bicicleta, moto e carro: mãos nas pegas, pés nos pedais, quadril no assento', { skip: sem, timeout: 60000 }, async () => {
  const { arq } = await lerHumanos();
  const h = montarFabrica(arq).criar();
  h.vestir(APARENCIA_JOGADOR);
  const ossos = h.partesVivas!().ossos;
  const w = (o: { getWorldPosition(v: Vector3): Vector3 }) => o.getWorldPosition(new Vector3());
  for (const estilo of ['bike', 'moto', 'seda'] as const) {
    const m = MODELOS.find((x) => x.estilo === estilo)!;
    const v = new VisualCarro(m, '#3366aa');
    if (!m.duasRodas) v.mostrarMotorista(true);
    v.raiz.position.set(5, 0.64, 3); v.raiz.rotation.y = 0.7;
    const y = centroRodaParada(m.meio[1]);
    const rodas = (i: number): [number, number, number] => m.duasRodas ? [0, y, i === 0 ? m.entreEixos : -m.entreEixos] : [i % 2 ? -0.7 : 0.7, y, i < 2 ? m.entreEixos : -m.entreEixos];
    h.tocar('dirigir', 0);
    const angulos = new Set<number>();
    for (const [vel, est, lat] of [[3, 0, 0], [3, 0.4, 0], [5, -0.3, 4]] as const) {
      for (let k = 0; k < 12; k++) {
        v.atualizar(1 / 60, vel, est, m.rodaRaio, rodas, false, lat, 0);
        v.raiz.updateMatrixWorld(true);
        h.atualizar(1 / 60);
        pilotar(h.raiz, ossos, v.pontos!);
        h.raiz.updateMatrixWorld(true);
        angulos.add(Math.round(v.anguloPedal * 10));
        const tol = estilo === 'bike' ? 0.09 : 0.06;
        for (const [lado, i] of [['l', 0], ['r', 1]] as const) {
          const d = pontoDaPalma(ossos, lado).distanceTo(w(v.pontos!.pegas[i]));
          assert.ok(d < tol, `${estilo}: mão ${lado} a ${d.toFixed(3)} m da pega (vel ${vel}, esterço ${est})`);
          const p = w(ossos.get(`ball_${lado}`)!).distanceTo(w(v.pontos!.pes[i]));
          assert.ok(p < 0.04, `${estilo}: pé ${lado} a ${p.toFixed(3)} m do pedal`);
        }
        const q = w(ossos.get('pelvis')!).distanceTo(w(v.pontos!.assento));
        assert.ok(q < 0.02, `${estilo}: quadril a ${q.toFixed(3)} m do assento`);
        // joelho para a frente do quadril (não dobra ao contrário)
        const fr = new Vector3(0, 0, 1).applyQuaternion(v.raiz.quaternion);
        assert.ok(w(ossos.get('calf_l')!).sub(w(ossos.get('thigh_l')!)).dot(fr) > 0, `${estilo}: joelho dobrou para trás`);
      }
    }
    if (estilo === 'bike') assert.ok(angulos.size > 5, 'o pedivela girou');
    // mesmo quadro duas vezes: mesma pose (nada acumula)
    const antes = ossos.get('upperarm_l')!.quaternion.clone();
    h.atualizar(0); pilotar(h.raiz, ossos, v.pontos!);
    h.atualizar(0); pilotar(h.raiz, ossos, v.pontos!);
    const depois = ossos.get('upperarm_l')!.quaternion;
    assert.ok(Math.abs(antes.dot(depois)) > 0.999, `${estilo}: a pose acumulou de um quadro para o outro`);
    // parado, a bicicleta e a moto põem um pé no chão
    if (m.duasRodas) {
      for (let k = 0; k < 120; k++) { v.atualizar(1 / 60, 0, 0, m.rodaRaio, rodas, false, 0, 0); v.raiz.updateMatrixWorld(true); h.atualizar(1 / 60); pilotar(h.raiz, ossos, v.pontos!); }
      h.raiz.updateMatrixWorld(true);
      const pe = w(ossos.get('ball_l')!), chao = w(v.pontos!.chao!);
      assert.ok(pe.distanceTo(chao) < 0.12, `${estilo}: parado, o pé esquerdo ficou a ${pe.distanceTo(chao).toFixed(2)} m do chão`);
    }
    soltarPiloto(ossos);
    void Quaternion;
  }
});
