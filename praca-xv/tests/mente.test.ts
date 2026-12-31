import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Acao, pontuar, escolher, atualizarNecessidades, perceberEvento, aleatorio, type Necessidades, type Tracos, type Percepcao } from '../src/npc/mente.ts';

const calmo = (): Necessidades => ({ energia: 1, fome: 0, social: 0, medo: 0, curiosidade: 0 });
const tracos: Tracos = { sociavel: 0.5, coragem: 0.5, solidario: 0.5, pressa: 0.2 };
const ver = (p: Partial<Percepcao> = {}): Percepcao => ({ hora: 10, restante: 600, bancoLivre: true, comidaPerto: true, parceiroPerto: false, feridoPerto: false, perigo: 0, vaiDeBarca: false, ...p });
const decide = (n: Necessidades, t: Tracos, p: Percepcao, atual: number = Acao.Passear) => escolher(pontuar(n, t, p), atual);

test('cansado e com banco livre: senta', () => {
  assert.equal(decide({ ...calmo(), energia: 0.1 }, tracos, ver()), Acao.Sentar);
});

test('com fome na hora do almoço: vai comer', () => {
  assert.equal(decide({ ...calmo(), fome: 0.9 }, tracos, ver({ hora: 12.5 })), Acao.Comer);
});

test('medo alto: foge, e quem é corajoso foge menos', () => {
  const n = { ...calmo(), medo: 0.9 };
  assert.equal(decide(n, tracos, ver({ perigo: 0.9 })), Acao.Fugir);
  const covarde = pontuar(n, { ...tracos, coragem: 0 }, ver())[Acao.Fugir];
  const corajoso = pontuar(n, { ...tracos, coragem: 1 }, ver())[Acao.Fugir];
  assert.ok(covarde > corajoso);
});

test('alguém caído perto: a pessoa solidária vai ajudar', () => {
  assert.equal(decide(calmo(), { ...tracos, solidario: 1 }, ver({ feridoPerto: true })), Acao.Ajudar);
});

test('tempo na praça acabou: vai embora; quem veio de barca vai para a estação', () => {
  assert.equal(decide(calmo(), tracos, ver({ restante: -120 })), Acao.IrEmbora);
  assert.equal(decide(calmo(), tracos, ver({ restante: -120, vaiDeBarca: true })), Acao.PegarBarca);
});

test('histerese: notas quase iguais não trocam a ação atual', () => {
  const notas = new Float32Array(10);
  notas[Acao.Passear] = 0.3; notas[Acao.Olhar] = 0.33;
  assert.equal(escolher(notas, Acao.Passear), Acao.Passear);
});

test('necessidades: sentar recupera energia, conversar baixa a vontade de conversar, medo passa', () => {
  const n = { ...calmo(), energia: 0.2, social: 0.8, medo: 1 };
  atualizarNecessidades(n, Acao.Sentar, false, 60);
  assert.ok(n.energia > 0.2);
  atualizarNecessidades(n, Acao.Conversar, false, 60);
  assert.ok(n.social < 0.8);
  assert.equal(n.medo, 0);
});

test('evento perto assusta mais que longe', () => {
  const perto = calmo(), longe = calmo();
  perceberEvento(perto, tracos, 1, 2, 30);
  perceberEvento(longe, tracos, 1, 25, 30);
  assert.ok(perto.medo > longe.medo);
});

test('aleatório com semente é repetível', () => {
  const a = aleatorio(42), b = aleatorio(42);
  assert.equal(a(), b());
});
