// Missões de descoberta: dá para chegar em cada lugar, e o caminho da pista até a pergunta funciona.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Missoes, MISSOES } from '../src/educativo/missoes.ts';
import { HISTORIA } from '../src/educativo/lugares.ts';
import { montarRede } from '../src/mundo/rede.ts';
import { montarNavegacao } from '../src/mundo/navegacao.ts';
import type { Mapa } from '../src/mundo/tipos.ts';

const MAPA = new URL('../gerado/mapa-jogo.json', import.meta.url);

test('cada missão tem pergunta com 3 opções, a certa existe, e todo lugar tem texto no caderno', () => {
  for (const m of MISSOES) for (const e of m.etapas) {
    assert.equal(e.opcoes.length, 3, `${m.id}/${e.lugar}`);
    assert.ok(e.certa >= 0 && e.certa < e.opcoes.length);
    assert.ok(HISTORIA[e.lugar], `${e.lugar} sem texto no caderno`);
    assert.equal(new Set(e.opcoes).size, 3, 'opções repetidas');
  }
});

test('jogando uma missão: pista, chegada no lugar certo, acerto e erro, fim', () => {
  const ms = new Missoes();
  ms.comecar('agua');
  assert.equal(ms.etapa()!.lugar, 'Chafariz do Mestre Valentim');
  assert.equal(ms.chegou('Paço Imperial'), false, 'lugar errado não conta');
  assert.ok(ms.chegou('Chafariz do Mestre Valentim'));
  assert.equal(ms.responder(0)!.certo, true);
  const errou = ms.responder(2)!;
  assert.equal(errou.certo, false);
  assert.ok(errou.explica.length > 10);
  const fim = ms.responder(0)!;
  assert.ok(fim.fim);
  assert.equal(ms.etapa(), null);
  assert.deepEqual(ms.estado.concluidas, [{ id: 'agua', acertos: 2, total: 3 }]);
  // salvar e carregar
  const de = new Missoes(MISSOES, JSON.parse(JSON.stringify(ms.estado)));
  assert.equal(de.estado.concluidas.length, 1);
});

test('no mapa real, dá para chegar a menos de 14 m de cada lugar das missões (onde a pergunta aparece)', { skip: !existsSync(MAPA) && 'sem o mapa' }, () => {
  const mapa: Mapa = JSON.parse(readFileSync(MAPA, 'utf8'));
  const nav = montarNavegacao(mapa, montarRede(mapa));
  for (const m of MISSOES) for (const e of m.etapas) {
    const l = mapa.lugares.find((x) => x.nome === e.lugar);
    assert.ok(l, `${e.lugar} não está no mapa`);
    const c = nav.grade.maisProximaAndavel(l!.x, l!.z, 14);
    assert.ok(c >= 0, `${e.lugar}: nenhum chão andável a menos de 14 m`);
    const [x, z] = nav.grade.centro(c);
    assert.ok(Math.hypot(x - l!.x, z - l!.z) < 13, `${e.lugar}: o mais perto fica a ${Math.hypot(x - l!.x, z - l!.z).toFixed(1)} m`);
  }
});
