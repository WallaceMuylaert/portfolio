// A cabeça do motorista, decisão por decisão (funções puras, sem física): perfil por semente,
// IDM, curva, amarelo, pessoa no caminho, ultrapassagem, escada do preso, pé e volante suaves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERFIL_PADRAO, curvaturas, decidirPreso, decisaoAmarelo, distanciaMira, idm, perfilDe, pessoaAtrapalha, podeUltrapassar,
  suavizarAceleracao, velocidadeCurva, velocidadeParaChegar, volantePurePursuit, type AcaoPreso,
} from '../src/veiculos/motorista.ts';

test('perfil: a mesma semente dá sempre o mesmo motorista; sementes diferentes, jeitos diferentes', () => {
  assert.deepEqual(perfilDe(42), perfilDe(42));
  assert.deepEqual(perfilDe(0), perfilDe(0));
  assert.notDeepEqual(perfilDe(42), perfilDe(43));
  const todos = Array.from({ length: 400 }, (_, i) => perfilDe(i * 7919 + 1));
  for (const p of todos) {
    assert.ok(p.fatorVelocidade >= 0.86 && p.fatorVelocidade <= 1.12, `fator ${p.fatorVelocidade}`);
    assert.ok(p.T >= 1.05 && p.T <= 1.9, `T ${p.T}`);
    assert.ok(p.a >= 1.2 && p.a <= 2.2 && p.b >= 2.1 && p.b <= 3.1 && p.s0 >= 1.8 && p.s0 <= 2.7);
    assert.ok(p.educacao >= 0 && p.educacao <= 1 && p.paciencia >= 1.6 && p.paciencia <= 5 && p.aLateral >= 1.9 && p.aLateral <= 3);
  }
  // variedade de verdade: nada de todo mundo igual
  const faixa = (k: keyof typeof todos[0]) => Math.max(...todos.map((p) => p[k])) - Math.min(...todos.map((p) => p[k]));
  assert.ok(faixa('fatorVelocidade') > 0.15 && faixa('T') > 0.5 && faixa('paciencia') > 2);
  // coerência: quem quer andar mais rápido também anda mais colado (correlação negativa)
  const mf = todos.reduce((s, p) => s + p.fatorVelocidade, 0) / todos.length, mT = todos.reduce((s, p) => s + p.T, 0) / todos.length;
  const cov = todos.reduce((s, p) => s + (p.fatorVelocidade - mf) * (p.T - mT), 0);
  assert.ok(cov < 0, 'apressado devia andar mais colado');
});

test('IDM: chega num carro parado e para na folga, sem encostar e sem dar ré', () => {
  const p = PERFIL_PADRAO;
  let v = 12, gap = 80, menor = Infinity;
  for (let i = 0; i < 60 * 40; i++) {
    const a = idm(v, 14, gap, 0, p);
    v = Math.max(0, v + a / 60); gap -= v / 60; menor = Math.min(menor, gap);
  }
  assert.ok(menor > p.s0 * 0.8, `chegou a ${menor.toFixed(2)} m`);
  assert.ok(v < 0.1 && gap < p.s0 + 1, `parou a ${gap.toFixed(2)} m, v ${v.toFixed(2)}`);
  // rua livre: acelera até a velocidade desejada e fica nela
  let w = 0;
  for (let i = 0; i < 60 * 30; i++) w += idm(w, 10, Infinity, 0, p) / 60;
  assert.ok(Math.abs(w - 10) < 0.6, `velocidade na rua livre: ${w.toFixed(2)}`);
});

test('curva: quanto mais fechada, mais devagar; quase reta, sem limite', () => {
  assert.equal(velocidadeCurva(0.05, 4, 2.4), Infinity);
  const graus = [20, 45, 70, 90, 120, 150];
  const vs = graus.map((g) => velocidadeCurva((g * Math.PI) / 180, 4, 2.4));
  for (let i = 1; i < vs.length; i++) assert.ok(vs[i] < vs[i - 1], `${graus[i]}° (${vs[i].toFixed(1)}) não é mais lenta que ${graus[i - 1]}° (${vs[i - 1].toFixed(1)})`);
  // esquerda e direita iguais; uma esquina de 90° entre 3 e 6 m/s (11 a 22 km/h)
  assert.equal(velocidadeCurva(-Math.PI / 2, 4, 2.4), velocidadeCurva(Math.PI / 2, 4, 2.4));
  assert.ok(vs[3] > 3 && vs[3] < 6, `90°: ${vs[3].toFixed(1)} m/s`);
  // quem aceita mais aceleração lateral faz a curva mais rápido
  assert.ok(velocidadeCurva(Math.PI / 2, 4, 3) > velocidadeCurva(Math.PI / 2, 4, 2));
  // chega na curva já na velocidade dela: a 0 m pede a própria, longe pede mais
  assert.equal(velocidadeParaChegar(4, 0, 1.5), 4);
  assert.ok(velocidadeParaChegar(4, 30, 1.5) > 9);
  // curvatura de uma linha: reta é zero, arco de raio 20 m dá ~1/20
  const reta = curvaturas(() => ({ dx: 0, dz: 1 }), 40);
  assert.ok(Math.max(...reta) < 1e-6);
  const arco = curvaturas((s) => ({ dx: Math.sin(s / 20), dz: Math.cos(s / 20) }), 40);
  assert.ok(Math.abs(arco[4] - 1 / 20) < 0.005, `curvatura ${arco[4]}`);
});

test('amarelo: para se dá com conforto, passa se está em cima, freia forte se não chega antes do vermelho', () => {
  assert.equal(decisaoAmarelo(40, 10, 3, 2.6), 'parar', 'longe: para macio');
  assert.equal(decisaoAmarelo(4, 12, 3, 2.6), 'seguir', 'em cima da linha: passa');
  assert.equal(decisaoAmarelo(2, 1, 3, 2.6), 'parar', 'devagar perto: para');
  // 14 m a 11 m/s: com conforto (2,6) não para (23 m); chega em 1,3 s, antes do vermelho: segue
  assert.equal(decisaoAmarelo(14, 11, 3, 2.6), 'seguir');
  // mesma situação, mas o amarelo acaba em 0,5 s: não chega a tempo; freando forte (6) para em 10 m: para
  assert.equal(decisaoAmarelo(14, 11, 0.5, 2.6), 'parar');
  assert.equal(decisaoAmarelo(-1, 8, 3, 2.6), 'seguir', 'já dentro do cruzamento');
});

test('pessoa no caminho: dentro do corredor atrapalha; na calçada parada, não; vindo para a frente, sim', () => {
  const meia = 1.3;
  assert.equal(pessoaAtrapalha(0.2, 0, meia, 3), true, 'parada no meio da faixa');
  assert.equal(pessoaAtrapalha(3.5, 0, meia, 1), false, 'parada na calçada esperando');
  assert.equal(pessoaAtrapalha(3.5, 0.3, meia, 2), false, 'se afastando da rua');
  assert.equal(pessoaAtrapalha(3, -1.3, meia, 2), true, 'atravessando, vai entrar antes do carro chegar');
  assert.equal(pessoaAtrapalha(-3, 1.3, meia, 2), true, 'atravessando pelo outro lado');
  assert.equal(pessoaAtrapalha(12, -1.3, meia, 1), false, 'longe, o carro passa antes');
  assert.equal(pessoaAtrapalha(1.2, 1.4, meia, 6), false, 'já saindo do corredor, com folga antes do carro chegar');
  assert.equal(pessoaAtrapalha(-1.2, 1.4, meia, 1), true, 'começando a atravessar bem na frente');
});

test('ultrapassar: só com a contramão livre pelo tempo da manobra', () => {
  const carro = { meiaLargura: 0.9 };
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, []), true);
  // vindo de frente a 10 m/s, a 30 m: não dá; a 150 m: dá
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, [{ frente: 30, lado: -3.5, v: -10, ...carro }]), false);
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, [{ frente: 150, lado: -3.5, v: -10, ...carro }]), true);
  // parado na contramão logo à frente: não dá; na própria faixa (do lado de lá do largado): não conta
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, [{ frente: 10, lado: -2.3, v: 0, ...carro }]), false);
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, [{ frente: 10, lado: 0, v: 0, ...carro }]), true);
  // quem já ficou para trás não conta
  assert.equal(podeUltrapassar(2.3, 14, 4.5, 0.9, [{ frente: -10, lado: -3.5, v: -10, ...carro }]), true);
});

test('preso: espera, buzina, contorna quando dá; sem dar, dá ré e some se ninguém vê (nunca fica para sempre)', () => {
  const base = { paciencia: 3, podeContornar: false, res: 0, visivel: false };
  assert.equal(decidirPreso({ ...base, bloqueadoHa: 1 }), 'esperar');
  assert.equal(decidirPreso({ ...base, bloqueadoHa: 3.2 }), 'buzinar');
  assert.equal(decidirPreso({ ...base, bloqueadoHa: 4, podeContornar: true }), 'contornar');
  assert.equal(decidirPreso({ ...base, bloqueadoHa: 11 }), 're');
  // anda no tempo: a escada sempre termina em contornar ou sumir quando ninguém vê
  const acoes = new Set<AcaoPreso>();
  let res = 0;
  for (let t = 0; t < 120; t += 0.1) {
    const a = decidirPreso({ ...base, bloqueadoHa: t, res });
    acoes.add(a);
    if (a === 're') res++;
    if (a === 'sumir') break;
  }
  assert.ok(acoes.has('sumir') && acoes.has('buzinar') && acoes.has('re'), [...acoes].join(','));
  // vendo: não some (continua tentando), mas contorna assim que abrir
  assert.notEqual(decidirPreso({ ...base, bloqueadoHa: 200, res: 2, visivel: true }), 'sumir');
  assert.equal(decidirPreso({ ...base, bloqueadoHa: 200, res: 2, visivel: true, podeContornar: true }), 'contornar');
});

test('pé e volante: aceleração sem tranco (menos na emergência) e pure pursuit para o lado certo', () => {
  // de 0 para 2 m/s² em 30 Hz: sobe aos poucos
  let a = 0;
  const serie: number[] = [];
  for (let i = 0; i < 30; i++) { a = suavizarAceleracao(a, 2, 1 / 30, false); serie.push(a); }
  assert.ok(serie[0] < 0.1 && serie[29] > 1.9, `${serie[0]} ... ${serie[29]}`);
  // freia mais rápido que acelera; emergência vai direto
  assert.ok(suavizarAceleracao(1, -3, 1 / 30, false) < 1 - 0.25);
  assert.equal(suavizarAceleracao(1, -6, 1 / 30, true), -6);
  // mira mais longe quanto mais rápido (limitado)
  assert.ok(distanciaMira(0) < distanciaMira(10) && distanciaMira(100) <= 18);
  // ponto à esquerda: roda para a esquerda; reto: zero; mais perto (mesmo ângulo): vira mais
  assert.ok(volantePurePursuit(0.3, 8, 2.6) > 0);
  assert.ok(volantePurePursuit(-0.3, 8, 2.6) < 0);
  assert.equal(volantePurePursuit(0, 8, 2.6), 0);
  assert.ok(volantePurePursuit(0.3, 4, 2.6) > volantePurePursuit(0.3, 12, 2.6));
});
