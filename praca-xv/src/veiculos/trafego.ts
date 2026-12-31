// Trânsito: carros com IA que seguem as faixas da rede viária usando a mesma física do carro
// do jogador. O "motorista" é um controlador simples:
// - direção por "pure pursuit": mira num ponto à frente na faixa e vira o volante para ele;
// - velocidade: respeita o limite, freia antes das curvas, de carros e de pedestres à frente;
// - cruzamentos: quem chega primeiro passa, os outros esperam;
// - buzina quando alguém fica parado na frente, e dá ré quando fica preso.
// Carros nascem e somem nas pontas do mapa, longe do jogador (como em jogos de mundo aberto).
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { FisicaCarro, MODELOS, type ModeloCarro } from './fisicaCarro.ts';
import { VisualCarro } from './visualCarro.ts';
import type { Faixa, Rede } from '../mundo/rede.ts';
import { proximaFaixa } from '../mundo/rede.ts';
import { deslocar, pontoNaLinha } from '../mundo/geo.ts';
import { aleatorio } from '../npc/mente.ts';
import type { Eventos } from '../motor/eventos.ts';
import type { Group } from 'three';
import { Semaforos, type Luz } from './semaforos.ts';

export interface Carro {
  id: number;
  fisica: FisicaCarro;
  visual: VisualCarro;
  /** null = carro do jogador ou estacionado (sem motorista de IA) */
  ia: Motorista | null;
  estacionado: boolean;
  freando: boolean;
  /** alguém está tirando o motorista à força: o carro fica parado, freado */
  roubando?: boolean;
}

interface Motorista {
  faixa: Faixa;
  proxima: Faixa | undefined;
  s: number;
  parado: number;
  re: number;
  buzinou: number;
  esperandoNo: number;
  /** quanto andou na faixa da última vez que avançou, e há quanto tempo não avança querendo andar */
  marca?: number;
  semAvancar?: number;
  /** a luz do semáforo à frente, da última vez que olhou */
  luz?: Luz;
}

/** segundos querendo andar sem avançar 1 m na faixa até desistir (some longe do jogador ou dá ré) */
export const TEMPO_PRESO = 6;

const LARGURA_CORREDOR = 1.6;

export class Trafego {
  readonly carros: Carro[] = [];
  private r = aleatorio(777);
  private ocupacaoNo = new Map<number, { carro: number; t: number }>();
  private seq = 0;
  private R: Rapier;
  private fisica: World;
  private rede: Rede;
  private cena: Group;
  private eventos: Eventos;
  quantidadeIa: number;

  constructor(R: Rapier, fisica: World, rede: Rede, cena: Group, eventos: Eventos, quantidadeIa: number) {
    this.R = R; this.fisica = fisica; this.rede = rede; this.cena = cena; this.eventos = eventos; this.quantidadeIa = quantidadeIa;
  }

  /** sorteia um modelo para o trânsito, pelo peso de cada um (moto e bicicleta só estacionadas) */
  private sortear(): ModeloCarro {
    const total = MODELOS.reduce((s, m) => s + m.trafego, 0);
    let k = this.r() * total;
    for (const m of MODELOS) if ((k -= m.trafego) < 0) return m;
    return MODELOS[0];
  }

  criar(x: number, z: number, angulo: number, ia: Motorista | null, modelo = this.sortear(), cor?: string): Carro {
    const fisica = new FisicaCarro(this.R, this.fisica, modelo, x, z, angulo);
    const visual = new VisualCarro(modelo, cor ?? modelo.cores[Math.floor(this.r() * modelo.cores.length)]);
    this.cena.add(visual.raiz);
    const c: Carro = { id: this.seq++, fisica, visual, ia, estacionado: !ia, freando: false };
    this.carros.push(c);
    return c;
  }

  estacionar(x: number, z: number, angulo: number, modelo?: ModeloCarro, cor?: string) { return this.criar(x, z, angulo, null, modelo, cor); }

  /** cria um carro de IA no começo de uma faixa (de preferência longe do jogador) */
  nascerIa(longeDe: { x: number; z: number }, qualquerLugar = false) {
    const opcoes = qualquerLugar ? this.rede.faixas : this.rede.entradas;
    for (let t = 0; t < 12; t++) {
      const f = opcoes[Math.floor(this.r() * opcoes.length)];
      if (!f) return;
      if (this.faixasEstacionamento.has(f.id)) continue;
      const s = qualquerLugar ? this.r() * f.comprimento * 0.7 : 2;
      const p = pontoNaLinha(f.pontos, s);
      if (Math.hypot(p.x - longeDe.x, p.z - longeDe.z) < 35) continue;
      if (this.carros.some((c) => { const q = c.fisica.corpo.translation(); return Math.hypot(q.x - p.x, q.z - p.z) < 9; })) continue;
      this.criar(p.x, p.z, Math.atan2(p.dx, p.dz), { faixa: f, proxima: undefined, s, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 });
      return;
    }
  }

  /** faixas com carros estacionados (a vitrine): o trânsito não entra nelas */
  readonly faixasEstacionamento = new Set<number>();

  /** próxima faixa depois do cruzamento, fugindo das faixas de estacionamento */
  private proxima(f: Faixa): Faixa | undefined {
    for (let t = 0; t < 4; t++) {
      const p = proximaFaixa(this.rede, f, this.r());
      if (!p || !this.faixasEstacionamento.has(p.id)) return p;
    }
    return this.rede.saindoDe[f.para].find((o) => !this.faixasEstacionamento.has(o.id));
  }

  /** semáforos dos cruzamentos (opcional: sem eles, só a regra de quem chegou primeiro) */
  semaforos: Semaforos | null = null;
  /** carros de IA mais longe que isso do jogador somem (e nascem de novo perto) */
  raioVida = 260;

  /** cria um carro de IA numa faixa entre `min` e `max` metros do jogador */
  nascerPerto(jogador: { x: number; z: number }, min = 70, max = 190): boolean {
    const candidatas: { f: Faixa; s: number }[] = [];
    for (const f of this.rede.faixas) {
      if (this.faixasEstacionamento.has(f.id)) continue;
      for (let s = 4; s < f.comprimento - 4; s += 12) {
        const p = pontoNaLinha(f.pontos, s), d = Math.hypot(p.x - jogador.x, p.z - jogador.z);
        if (d > min && d < max) { candidatas.push({ f, s }); break; }
      }
    }
    for (let t = 0; t < 10 && candidatas.length; t++) {
      const { f, s } = candidatas[Math.floor(this.r() * candidatas.length)];
      const p = pontoNaLinha(f.pontos, s);
      if (this.carros.some((c) => { const q = c.fisica.corpo.translation(); return Math.hypot(q.x - p.x, q.z - p.z) < 10; })) continue;
      this.criar(p.x, p.z, Math.atan2(p.dx, p.dz), { faixa: f, proxima: undefined, s, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 });
      return true;
    }
    return false;
  }

  remover(c: Carro) {
    c.fisica.remover(this.fisica);
    this.cena.remove(c.visual.raiz);
    this.carros.splice(this.carros.indexOf(c), 1);
  }

  /**
   * dirige todos os carros de IA. `pedestres(x,z,raio)` diz se há gente em um ponto,
   * `jogador` é a posição de quem joga (para nascer/sumir longe da vista).
   */
  passo(dt: number, pedestreNoCaminho: (x: number, z: number, raio: number) => boolean, jogador: { x: number; z: number }, carroDoJogador: Carro | null) {
    const iaAtivos = this.carros.filter((c) => c.ia).length;
    // o trânsito acontece perto de quem joga: nasce nas ruas em volta (fora da vista imediata)
    // e some quando fica longe (antes só nascia nas pontas do mapa, a 300 m da praça)
    if (iaAtivos < this.quantidadeIa && this.r() < dt * 1.5) { if (!this.nascerPerto(jogador)) this.nascerIa(jogador); }
    this.semaforos?.passo(dt);
    for (const [no, o] of this.ocupacaoNo) if ((o.t -= dt) <= 0) this.ocupacaoNo.delete(no);

    for (const c of this.carros.slice()) {
      if (!c.ia) {
        // carro sem motorista: freio puxado (a não ser o do jogador, que é controlado fora)
        if (c !== carroDoJogador) {
          c.fisica.controlar(0, 0, 1, true, dt); c.freando = false;
          // estacionado e quase parado: segura no lugar (o carro de rodas por raio "escorregava"
          // devagar com o freio puxado, e o ônibus andava sozinho metros); uma batida forte ainda
          // empurra, e depois ele para de novo
          const v = c.fisica.corpo.linvel();
          if (Math.hypot(v.x, v.z) < 0.8) { c.fisica.corpo.setLinvel({ x: 0, y: v.y, z: 0 }, false); c.fisica.corpo.setAngvel({ x: 0, y: 0, z: 0 }, false); }
        }
        continue;
      }
      if (c.roubando) { c.fisica.controlar(0, 0, 1, true, dt); c.freando = true; continue; }
      if (this.dirigir(c, c.ia, dt, pedestreNoCaminho, jogador, carroDoJogador) === 'sair') this.remover(c);
    }
  }

  private dirigir(c: Carro, m: Motorista, dt: number, pedestre: (x: number, z: number, r: number) => boolean, jogador: { x: number; z: number }, carroDoJogador: Carro | null): 'ok' | 'sair' {
    const f = c.fisica;
    const p = f.corpo.translation();
    const v = f.velocidade();
    const rumo = f.rumo();
    const fx = Math.sin(rumo), fz = Math.cos(rumo);

    // avança o parâmetro s na faixa (projeção da posição na linha)
    m.s = projetar(m.faixa.pontos, p.x, p.z, m.s);
    if (m.s > m.faixa.comprimento - 1) {
      m.proxima ??= this.proxima(m.faixa);
      if (!m.proxima) {
        // chegou na ponta do mapa: some se o jogador não estiver vendo de perto
        if (Math.hypot(p.x - jogador.x, p.z - jogador.z) > 30 || m.s > m.faixa.comprimento + 6) return 'sair';
      } else if (m.s > m.faixa.comprimento + 2 || distLinha(m.proxima.pontos[0], p.x, p.z) < 4) {
        m.faixa = m.proxima; m.proxima = undefined; m.s = projetar(m.faixa.pontos, p.x, p.z, 0); m.marca = undefined;
      }
    }
    if (f.capotado() || m.parado > 25) return Math.hypot(p.x - jogador.x, p.z - jogador.z) > 25 ? 'sair' : 'ok';
    if (Math.hypot(p.x - jogador.x, p.z - jogador.z) > this.raioVida) return 'sair';

    // ponto de mira à frente (pure pursuit), continuando na próxima faixa se precisar
    const olhar = 4 + Math.abs(v) * 0.7;
    let alvo = pontoNaLinha(m.faixa.pontos, m.s + olhar);
    if (m.s + olhar > m.faixa.comprimento) {
      m.proxima ??= this.proxima(m.faixa);
      if (m.proxima) alvo = pontoNaLinha(m.proxima.pontos, m.s + olhar - m.faixa.comprimento);
    }
    const ang = difAngulo(Math.atan2(alvo.x - p.x, alvo.z - p.z), rumo);
    const direcao = Math.max(-1, Math.min(1, ang * 1.8));

    // velocidade alvo: limite da via, menor antes de curva
    let vAlvo = m.faixa.limite * 0.85;
    const restante = m.faixa.comprimento - m.s;
    if (m.proxima && restante < 22) {
      const fim = pontoNaLinha(m.faixa.pontos, m.faixa.comprimento), ini = pontoNaLinha(m.proxima.pontos, 0);
      const curva = Math.abs(difAngulo(Math.atan2(ini.dx, ini.dz), Math.atan2(fim.dx, fim.dz)));
      if (curva > 0.4) vAlvo = Math.min(vAlvo, 3.5 + 6 * (1 - curva / Math.PI) + restante * 0.2);
    }
    // cruzamento: semáforo, se tiver; senão espera se outro carro já está atravessando
    const noFim = this.rede.nos[m.faixa.para];
    const sinal = this.semaforos?.cruzamentos.get(noFim.id);
    if (sinal) {
      const fim = pontoNaLinha(m.faixa.pontos, m.faixa.comprimento);
      const luz = this.semaforos!.luz(noFim.id, fim.dx, fim.dz);
      // faixa de retenção: onde a faixa termina, um pouco antes do cruzamento
      const distLinha = restante - 1.5;
      if (restante < 60 && Semaforos.deveParar(luz, distLinha, Math.abs(v))) { vAlvo = Math.min(vAlvo, Math.max(0, distLinha) * 0.55); c.freando = true; }
      m.luz = luz;
    } else if (noFim.grau >= 3) {
      const dNo = Math.hypot(noFim.x - p.x, noFim.z - p.z);
      if (dNo < noFim.raio + 9) {
        const o = this.ocupacaoNo.get(noFim.id);
        if (!o || o.carro === c.id) this.ocupacaoNo.set(noFim.id, { carro: c.id, t: 2.5 });
        else if (dNo > noFim.raio + 1) vAlvo = 0;
      }
    }
    // obstáculos à frente: carros e pedestres no corredor
    const freioDist = 3 + v * v / 8 + v * 0.5;
    let bloqueioPessoa = false;
    for (const o of this.carros) {
      if (o === c) continue;
      const q = o.fisica.corpo.translation();
      const rx = q.x - p.x, rz = q.z - p.z;
      const frente = rx * fx + rz * fz, lado = Math.abs(rx * fz - rz * fx);
      if (frente > 0 && frente < freioDist + 5 && lado < LARGURA_CORREDOR + 0.6) vAlvo = Math.min(vAlvo, Math.max(0, (frente - 5) * 0.6) + (o === carroDoJogador ? 0 : o.fisica.velocidade() * 0.8));
    }
    for (let d = 2.5; d < freioDist + 3; d += 2) {
      if (pedestre(p.x + fx * d, p.z + fz * d, LARGURA_CORREDOR)) { vAlvo = Math.min(vAlvo, Math.max(0, d - 4) * 0.5); bloqueioPessoa = true; break; }
    }

    // ré quando fica preso
    if (m.re > 0) {
      m.re -= dt;
      f.controlar(-0.6, -direcao, 0, false, dt);
      c.freando = false;
      return 'ok';
    }
    if (Math.abs(v) < 0.4 && vAlvo > 2) { m.parado += dt; if (m.parado > 4 && m.parado < 4.1) m.re = 1.6; }
    else if (Math.abs(v) > 1) m.parado = 0;
    // preso de verdade: quer andar mas não avança na faixa (bate, quica e bate de novo numa
    // quina do mapa). A velocidade sozinha não pega isso, porque o carro nunca fica parado.
    if (m.marca === undefined || m.s > m.marca + 1 || m.s < m.marca - 3) { m.marca = m.s; m.semAvancar = 0; }
    else if (vAlvo > 2) {
      m.semAvancar = (m.semAvancar ?? 0) + dt;
      if (m.semAvancar > TEMPO_PRESO) {
        if (Math.hypot(p.x - jogador.x, p.z - jogador.z) > 40) return 'sair';
        m.re = 1.6; m.semAvancar = 0;
      }
    }

    // buzina para quem fica na frente
    m.buzinou -= dt;
    if (bloqueioPessoa && Math.abs(v) < 1 && m.buzinou <= 0 && this.r() < dt * 0.6) {
      m.buzinou = 6;
      this.eventos.emitir('buzina', p.x, p.z, 0.35, 18, -1);
    }

    const erro = vAlvo - v;
    const acel = erro > 0 ? Math.min(1, erro * 0.35) : 0;
    const freio = erro < -0.5 ? Math.min(1, -erro * 0.25) : vAlvo === 0 && v < 0.5 ? 0.6 : 0;
    f.controlar(acel, direcao, freio, false, dt);
    c.freando = freio > 0.1;
    return 'ok';
  }
}

/** acha o parâmetro s (distância ao longo da linha) do ponto mais perto, procurando perto do s anterior */
export function projetar(p: [number, number][], x: number, z: number, sAntes: number): number {
  let melhor = sAntes, dm = Infinity, s = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l);
    const fora = t > 1 ? (t - 1) * l : t < 0 ? -t * l : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
    if (d < dm) { dm = d; melhor = s + t * l + (i === p.length - 1 && fora > 0 ? fora : 0); }
    s += l;
  }
  return melhor;
}

const distLinha = (a: [number, number], x: number, z: number) => Math.hypot(a[0] - x, a[1] - z);

export function difAngulo(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Vitrine: estaciona um veículo de cada modelo na beira das ruas mais perto de (x, z), um atrás
 * do outro, com espaço entre eles. Devolve onde ficou cada um (para os testes).
 */
export function estacionarVitrine(faixas: Faixa[], x: number, z: number, estacionar: (x: number, z: number, angulo: number, m: ModeloCarro) => void, larguraFaixa?: (f: Faixa) => number) {
  const perto = faixas
    .map((f) => ({ f, p: pontoNaLinha(f.pontos, f.comprimento / 2) }))
    // rua estreita não tem onde estacionar: quem passa (o ônibus na curva) raspava nos parados
    .filter(({ f }) => f.comprimento > 25 && (!larguraFaixa || larguraFaixa(f) >= 2.4))
    .sort((a, b) => Math.hypot(a.p.x - x, a.p.z - z) - Math.hypot(b.p.x - x, b.p.z - z));
  // do maior (ônibus) para o menor, para o ônibus pegar uma rua comprida
  const fila = [...MODELOS].sort((a, b) => b.meio[2] - a.meio[2]);
  const usados = new Set<number>();
  const postos: { x: number; z: number; angulo: number; faixa: number; m: ModeloCarro }[] = [];
  for (const { f } of perto) {
    if (!fila.length) break;
    if (usados.has(f.trecho)) continue;
    // só a faixa da beira (sem outra faixa à direita): estacionado junto da calçada, sem
    // invadir a faixa do lado (o ônibus que passava raspava nos estacionados)
    const meio = pontoNaLinha(f.pontos, f.comprimento / 2);
    const temADireita = faixas.some((g) => {
      if (g === f || g.trecho !== f.trecho) return false;
      const q = pontoNaLinha(g.pontos, g.comprimento / 2);
      return (q.x - meio.x) * -meio.dz + (q.z - meio.z) * meio.dx > 0.5 && (q.dx * meio.dx + q.dz * meio.dz) > 0;
    });
    if (temADireita) continue;
    usados.add(f.trecho);
    // encostado no meio-fio (meio em cima da calçada, como no Centro): o lado de fora do
    // veículo fica além da beira da faixa, longe de quem passa na outra mão
    const lf = larguraFaixa?.(f) ?? 3;
    // longe das pontas da faixa: ali ficam a faixa de pedestre e o cruzamento
    let s = 20;
    while (fila.length) {
      const m = fila[0], comp = m.meio[2] * 2;
      if (s + comp + 2 > f.comprimento - 20) break;
      const lado = deslocar(f.pontos, Math.max(1.2, lf / 2 + m.meio[0] - 0.35));
      const p = pontoNaLinha(lado, s + comp / 2);
      estacionar(p.x, p.z, Math.atan2(p.dx, p.dz), m);
      postos.push({ x: p.x, z: p.z, angulo: Math.atan2(p.dx, p.dz), faixa: f.id, m });
      fila.shift();
      s += comp + 2.5;
    }
  }
  return postos;
}

/** largura de uma faixa de rolamento (a via dividida pelas faixas dos dois sentidos) */
export function larguraDaFaixa(rede: Rede, f: Faixa): number {
  const v = rede.trechos[f.trecho].via;
  return v.largura / ((v.maoUnica ? 1 : 2) * Math.max(1, v.faixas));
}
