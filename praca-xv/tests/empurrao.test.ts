import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alvoDoEmpurrao, deltaVNoVeiculo, forcaEmpurrando, forcaNaPessoa, Gesto, EMPURRAO, type Alvo } from '../src/jogador/empurrao.ts';
import { TROMBADA } from '../src/npc/populacao.ts';

test('empurrar: pega o mais perto na frente, ignora quem está atrás ou longe', () => {
  const c: Alvo[] = [
    { tipo: 'pessoa', id: 1, x: 0, z: -1 }, // atrás
    { tipo: 'pessoa', id: 2, x: 0, z: 2 }, // longe
    { tipo: 'pessoa', id: 3, x: 0.5, z: 1.1 }, // na frente, meio de lado
    { tipo: 'veiculo', id: 4, x: 0, z: 1.3 }, // na frente, um pouco mais longe
  ];
  assert.equal(alvoDoEmpurrao(0, 0, 0, c)?.id, 3);
  assert.equal(alvoDoEmpurrao(0, 0, Math.PI, c)?.id, 1);
  assert.equal(alvoDoEmpurrao(0, 0, Math.PI / 2, c)?.id, 3, 'de lado ainda acha e vira para ele');
  assert.equal(alvoDoEmpurrao(0, 0, -Math.PI / 2, c), null, 'nada do outro lado');
});

test('empurrar: parado faz tropeçar, correndo derruba; bicicleta anda mais que carro', () => {
  assert.ok(forcaNaPessoa(1) >= TROMBADA.tropeca && forcaNaPessoa(1) < TROMBADA.derruba);
  assert.ok(forcaNaPessoa(5) >= TROMBADA.derruba);
  assert.ok(deltaVNoVeiculo(20) > deltaVNoVeiculo(950) * 5);
  assert.ok(deltaVNoVeiculo(20) <= EMPURRAO.deltaVMax);
});

test('empurrar: o gesto tem contato uma vez e espera antes do próximo', () => {
  const g = new Gesto();
  assert.equal(g.pedir(), true);
  let contatos = 0, picos = 0;
  for (let i = 0; i < 50; i++) { g.passo(1 / 60); if (g.contato(1 / 60)) contatos++; picos = Math.max(picos, g.peso); if (i === 10) assert.equal(g.pedir(), false); }
  assert.equal(contatos, 1);
  assert.ok(picos > 0.95);
  assert.equal(g.pedir(), true);
});

test('empurrar segurando: a força some quando o veículo já anda mais que um passo', () => {
  assert.equal(forcaEmpurrando(0), EMPURRAO.forcaContinua);
  assert.ok(forcaEmpurrando(1) < forcaEmpurrando(0.2));
  assert.equal(forcaEmpurrando(5), 0);
});
