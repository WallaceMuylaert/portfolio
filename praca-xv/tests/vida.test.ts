// Vida de perto: a pessoa vira a cabeça para quem está do lado (sem torcer o pescoço além do
// natural), pisca de vez em quando, respira, e nada disso se acumula de um quadro para o outro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { lerHumanos, PASTA } from './humanos-node.ts';
import { montarFabrica } from '../src/humanos/modelo.ts';
import { VidaCorpo } from '../src/humanos/vida.ts';

test('olha para quem chama, pisca, respira e não acumula giro', { skip: !existsSync(new URL('homem.glb', PASTA)) && 'sem assets/humanos', timeout: 60000 }, async () => {
  const { arq } = await lerHumanos();
  const h = montarFabrica(arq).criar();
  h.vestir({ forma: 2, escala: 1, pele: 2, cabelo: 1, topo: 3, baixo: 1, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 40 });
  h.tocar('parado', 0);
  const partes = h.partesVivas!();
  assert.ok(partes.ossos.get('Head') && partes.olhos, 'cabeça e olhos achados');
  const vida = new VidaCorpo(3);
  const cabeca = partes.ossos.get('Head')!;
  // alguém 3 m à esquerda do corpo (o corpo olha para +z; a esquerda dele é +x)
  const alvo = new Vector3(3, 1.6, 0.5);
  const frenteCabeca = () => { const q = new Quaternion(); cabeca.getWorldQuaternion(q); h.raiz.updateMatrixWorld(true); return q; };
  h.atualizar(0); h.raiz.updateMatrixWorld(true);
  const qSem = frenteCabeca().clone();
  let piscou = false;
  for (let i = 0; i < 60 * 8; i++) {
    h.atualizar(1 / 60);
    vida.aplicar(1 / 60, h.raiz, partes, { olhar: alvo, humor: 'calmo', falando: false, esforco: 0 });
    if (!partes.olhos!.visible) piscou = true;
  }
  assert.ok(piscou, 'piscou em 8 segundos');
  assert.ok(vida.direcao.yaw > 0.8 && vida.direcao.yaw <= 1.2, `virou ${vida.direcao.yaw.toFixed(2)} rad para a esquerda`);
  // a cabeça de fato girou em relação à animação pura, e o giro não passou do limite
  const giro = 2 * Math.acos(Math.min(1, Math.abs(frenteCabeca().dot(qSem))));
  assert.ok(giro > 0.5 && giro < 1.6, `cabeça girou ${giro.toFixed(2)} rad`);
  // alvo atrás: não torce o pescoço
  vida.aplicar(1 / 60, h.raiz, partes, { olhar: new Vector3(0, 1.6, -5), humor: 'calmo', falando: false, esforco: 0 });
  for (let i = 0; i < 120; i++) { h.atualizar(1 / 60); vida.aplicar(1 / 60, h.raiz, partes, { olhar: new Vector3(0, 1.6, -5), humor: 'calmo', falando: false, esforco: 0 }); }
  assert.ok(Math.abs(vida.direcao.yaw) < 0.5, `torceu o pescoço para trás: ${vida.direcao.yaw.toFixed(2)}`);
  // sem alvo: volta para a frente (sem acumular de um quadro para o outro)
  for (let i = 0; i < 60 * 3; i++) { h.atualizar(1 / 60); vida.aplicar(1 / 60, h.raiz, partes, { olhar: null, humor: 'calmo', falando: false, esforco: 0 }); }
  assert.ok(Math.abs(vida.direcao.yaw) < 0.9);
  const giroFim = 2 * Math.acos(Math.min(1, Math.abs(frenteCabeca().dot(qSem))));
  assert.ok(giroFim < 1.0, `ficou torto: ${giroFim.toFixed(2)} rad`);
});
