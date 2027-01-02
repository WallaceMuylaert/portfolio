// População da praça com ECS (bitECS): cada pessoa é só um número (entidade), e os dados
// ficam em arrays tipados por componente (posição, mente, necessidades...). Os sistemas
// percorrem esses arrays em sequência, o que é rápido para centenas de pessoas e deixa
// fácil acrescentar comportamentos sem mexer numa classe gigante.
import { addComponent, addEntity, createWorld, hasComponent, query, removeComponent, removeEntity } from 'bitecs';
import { Acao, TOTAL_ACOES, aleatorio, atualizarNecessidades, escolher, perceberEvento, pontuar, type Necessidades, type Percepcao, type Tracos } from './mente.ts';
import { sortearAparencia, type Aparencia } from '../humanos/aparencia.ts';
import type { Grade } from '../mundo/grade.ts';
import type { Lugar } from '../mundo/tipos.ts';
import { HashEspacial } from '../motor/espacial.ts';
import type { Eventos, EventoMundo } from '../motor/eventos.ts';
import type { Interacoes, Vaga } from '../motor/interacoes.ts';

export const MAX = 1024;
const F = () => new Float32Array(MAX);
const U8 = () => new Uint8Array(MAX);
const I32 = () => new Int32Array(MAX).fill(-1);

// ---------- componentes ----------
export const Posicao = { x: F(), z: F(), rumo: F() };
/** quanto cada tipo de acontecimento assusta quem vê (1 = o máximo) */
const ASSUSTA: Partial<Record<EventoMundo['tipo'], number>> = { buzina: 0.12, esbarrao: 0.5, grito: 0.6 };

/** velocidade do jogador (m/s) a partir da qual uma trombada faz tropeçar e derruba */
export const TROMBADA = { tropeca: 3.8, derruba: 5 };

export const Movimento = { vx: F(), vz: F(), velMax: F(), travado: F(), tropeco: F() };
export const Mente = { acao: U8(), destino: I32(), timer: F(), parceiro: I32(), chegou: U8(), tempo: F(), alvoX: F(), alvoZ: F() };
export const Necess = { energia: F(), fome: F(), social: F(), medo: F(), curiosidade: F() };
export const Traco = { sociavel: F(), coragem: F(), solidario: F(), pressa: F() };
export const Vida = { saude: F(), restante: F(), barca: U8(), ajudado: U8(), ajudante: I32() };
/** só quem está caindo ou caído tem este componente */
export const Queda = { t: F(), vx: F(), vz: F(), vy: F(), y: F(), inclinacao: F(), duracao: F() };

/** como desenhar cada pessoa neste quadro */
export const Visual = { anim: new Array<string>(MAX).fill('parado'), ritmo: F(), inclinacao: F(), y: F() };

export interface CarroVisto { x: number; z: number; vx: number; vz: number; rumo: number; meioX: number; meioZ: number; id: number }

export interface Contexto {
  hora: number;
  jogador: { x: number; z: number; vx: number; vz: number; aPe: boolean };
  carros: CarroVisto[];
  /** semáforo: pode atravessar a rua aqui, andando nesta direção? (sem semáforo, sempre pode) */
  podeAtravessar?: (x: number, z: number, dx: number, dz: number) => boolean;
}


export class Populacao {
  readonly mundo = createWorld();
  readonly hash = new HashEspacial(4, MAX);
  readonly aparencias: Aparencia[] = [];
  readonly vivos: number[] = [];
  alvo = 0;
  maximo: number;
  /** quanto da população máxima pode estar viva (o governador de desempenho baixa em aparelho fraco) */
  fatorGente = 1;
  /** a agenda põe mais gente na feira e na hora do rush */
  fatorAgenda = 1;
  /** sábado de feira: quem passeia também vai às barracas */
  feiraAtiva = false;
  /** callback para balões de fala */
  falar: (eid: number, texto: string) => void = () => {};
  private r = aleatorio(20261231);
  private notas = new Float32Array(TOTAL_ACOES);
  private bancoOcupado = new Map<number, number>();
  /** cadastro de interações compartilhado com o jogador: banco ocupado por ele não serve para ninguém */
  interacoes: Interacoes | null = null;
  /** quantas pessoas cabem debaixo de cada cobertura */
  static LOTACAO_ABRIGO = 9;
  /** força da chuva (0 a 1): quem não tem guarda-chuva corre para um abrigo */
  chuva = 0;
  private abrigando = new Set<number>();
  /** 4 em cada 10 pessoas andam com guarda-chuva (o jogo desenha quando chove) */
  temGuardaChuva(eid: number) { return eid % 5 < 2; }
  /** está indo para um abrigo, ou já está nele, por causa da chuva */
  seAbrigando(eid: number) { return this.abrigando.has(eid); }

  private reagirAChuva(eid: number, dt: number) {
    if (this.chuva > 0.4) {
      if (this.abrigando.has(eid) || this.temGuardaChuva(eid) || this.r() > dt * 0.6) return;
      const a = Mente.acao[eid];
      if (a === Acao.Fugir || a === Acao.Ajudar || a === Acao.IrEmbora || a === Acao.PegarBarca) return;
      const x = Posicao.x[eid], z = Posicao.z[eid];
      // abrigo mais perto que ainda tenha lugar (contando quem já vai para lá)
      const indo = new Map<number, number>();
      for (const o of this.abrigando) indo.set(Mente.destino[o], (indo.get(Mente.destino[o]) ?? 0) + 1);
      const d = this.maisPerto('abrigo', x, z, (i) => (indo.get(i) ?? 0) < Populacao.LOTACAO_ABRIGO && Math.hypot(this.destinos[i].x - x, this.destinos[i].z - z) < 150);
      if (d < 0) return; // tudo cheio: segue na chuva mesmo
      this.comecar(eid, Acao.IrAoDestino, -1, -1);
      Mente.destino[eid] = d; Mente.timer[eid] = 1e4;
      this.abrigando.add(eid);
    } else if (this.chuva < 0.15 && this.abrigando.has(eid)) {
      this.abrigando.delete(eid);
      Mente.timer[eid] = 0; // passou: volta a decidir o que fazer
    }
  }

  /** quem está usando um objeto do mundo agora (mirante, orelhão, banca) e como */
  private usando = new Map<number, { vaga: Vaga; anim: string }>();

  /** ao chegar: usa o objeto do destino (mirante) ou, às vezes, um que esteja logo ali */
  private usarObjetoPerto(eid: number, destino: Lugar) {
    const it = this.interacoes;
    if (!it) return;
    const doDestino = it.item(destino.id);
    const alvo = doDestino?.tipo.pessoas && it.livre(destino.id) ? { item: doDestino, vaga: doDestino.ocupante.indexOf(-1) }
      : this.r() < 0.5 ? it.perto(Posicao.x[eid], Posicao.z[eid], (i) => !!i.tipo.pessoas, 2) : null;
    if (!alvo) return;
    const vaga = it.ocupar(alvo.item.lugar.id, eid, alvo.vaga);
    if (!vaga) return;
    const t = alvo.item.tipo;
    this.usando.set(eid, { vaga, anim: t.anim });
    Mente.timer[eid] = t.duracao ?? 6 + this.r() * 10;
  }

  private bancoLivre(d: number) {
    if (this.bancoOcupado.has(d)) return false;
    const id = this.destinos[d]?.id;
    return !this.interacoes || !id || !this.interacoes.item(id) || this.interacoes.livre(id);
  }
  private dir: [number, number] = [0, 0];
  private grade: Grade;
  private destinos: Lugar[];
  private porTipo: Record<string, number[]> = {};
  private sementes = 1;
  private relogioBarca = 30;

  constructor(grade: Grade, destinos: Lugar[], eventos: Eventos, maximo: number) {
    this.grade = grade;
    this.destinos = destinos;
    this.maximo = maximo;
    destinos.forEach((d, i) => (this.porTipo[d.tipo] ??= []).push(i));
    eventos.ouvir((e) => this.aoEvento(e));
  }

  /** calcula aos poucos os campos de fluxo que faltam (um por chamada), para não travar a tela */
  /** calcula um pedaço dos campos de caminho pedidos (chamar uma vez por quadro) */
  trabalharCampos(orcamento?: number) { return this.grade.trabalhar(orcamento); }

  /** `sincrono` falso só pede o campo (o jogo calcula aos poucos com `trabalharCampos`) */
  prepararCampos(sincrono = true): boolean {
    // só os destinos mais usados; bancos e o resto são calculados quando alguém precisa
    while (this.preparados < this.destinos.length && this.preparados < this.grade.maxCampos - 8) {
      const d = this.destinos[this.preparados++];
      if (d.tipo === 'banco' || this.grade.temCampo(d.id)) continue;
      if (sincrono) this.grade.campo(d.id, d.x, d.z); else this.grade.pedirCampo(d.id, d.x, d.z);
      return true;
    }
    return false;
  }
  private preparados = 0;

  nascer(x: number, z: number, opcoes: { barca?: boolean; restante?: number } = {}): number {
    const eid = addEntity(this.mundo);
    for (const c of [Posicao, Movimento, Mente, Necess, Traco, Vida]) addComponent(this.mundo, eid, c);
    const r = aleatorio(this.sementes++ * 7919);
    const ap = sortearAparencia(r);
    this.aparencias[eid] = ap;
    Posicao.x[eid] = x; Posicao.z[eid] = z; Posicao.rumo[eid] = r() * Math.PI * 2;
    Movimento.vx[eid] = Movimento.vz[eid] = 0; Movimento.travado[eid] = 0; Movimento.tropeco[eid] = 0;
    const idadeLenta = ap.idade > 65 ? 0.78 : ap.idade > 50 ? 0.9 : 1;
    Traco.pressa[eid] = opcoes.barca ? 0.6 + r() * 0.4 : r() * r();
    Traco.sociavel[eid] = r(); Traco.coragem[eid] = r(); Traco.solidario[eid] = 0.2 + r() * 0.8;
    Movimento.velMax[eid] = (1.15 + r() * 0.35 + Traco.pressa[eid] * 0.25) * idadeLenta;
    Necess.energia[eid] = 0.5 + r() * 0.5; Necess.fome[eid] = r() * 0.6; Necess.social[eid] = r() * 0.7;
    Necess.medo[eid] = 0; Necess.curiosidade[eid] = 0;
    Vida.saude[eid] = 1; Vida.restante[eid] = opcoes.restante ?? 90 + r() * 420; Vida.barca[eid] = opcoes.barca ? 1 : 0;
    Vida.ajudado[eid] = 0; Vida.ajudante[eid] = -1;
    Mente.acao[eid] = Acao.Passear; Mente.destino[eid] = -1; Mente.timer[eid] = r() * 0.5; Mente.parceiro[eid] = -1; Mente.chegou[eid] = 0;
    Visual.anim[eid] = 'parado'; Visual.ritmo[eid] = 1; Visual.inclinacao[eid] = 0; Visual.y[eid] = 0;
    this.vivos.push(eid);
    return eid;
  }

  remover(eid: number) {
    this.liberarBanco(eid);
    this.soltarVagaEmPe(eid);
    const p = Mente.parceiro[eid];
    if (p >= 0 && Mente.parceiro[p] === eid) { Mente.parceiro[p] = -1; Mente.timer[p] = 0; }
    removeEntity(this.mundo, eid);
    const i = this.vivos.indexOf(eid);
    if (i >= 0) this.vivos.splice(i, 1);
  }

  /** um carro acertou a pessoa: ela é jogada, cai e se machuca conforme a velocidade */
  atropelar(eid: number, vx: number, vz: number) {
    if (hasComponent(this.mundo, eid, Queda)) return;
    const v = Math.hypot(vx, vz);
    addComponent(this.mundo, eid, Queda);
    Queda.t[eid] = 0; Queda.vx[eid] = vx * 0.75; Queda.vz[eid] = vz * 0.75; Queda.vy[eid] = 1.5 + v * 0.18; Queda.y[eid] = 0;
    Queda.inclinacao[eid] = 0;
    Vida.saude[eid] = Math.max(0, Vida.saude[eid] - Math.min(0.95, 0.08 + v * 0.06));
    Queda.duracao[eid] = 3 + (1 - Vida.saude[eid]) * 10;
    Vida.ajudado[eid] = 0; Vida.ajudante[eid] = -1;
    // de frente para o carro: cai de costas, na direção em que o carro ia
    Posicao.rumo[eid] = Math.atan2(-vx, -vz);
    // de onde veio a pancada: ao levantar, foge para o lado contrário
    if (v > 0.1) { Mente.alvoX[eid] = Posicao.x[eid] - (vx / v) * 3; Mente.alvoZ[eid] = Posicao.z[eid] - (vz / v) * 3; }
    this.liberarBanco(eid);
    this.falar(eid, v > 8 ? 'Aaai!' : 'Ei!');
  }

  /** o jogador esbarrou: a pessoa reclama e se afasta */
  /** está caída no chão (atropelada, derrubada) */
  caida(eid: number) { return hasComponent(this.mundo, eid, Queda); }

  /** velocidade do empurrão de quem acabou de cair (só nos primeiros instantes da queda) */
  impulsoQueda(eid: number): [number, number, number] | undefined {
    if (!hasComponent(this.mundo, eid, Queda) || Queda.t[eid] > 0.25) return undefined;
    return [Queda.vx[eid], Queda.vy[eid], Queda.vz[eid]];
  }

  /** o corpo mole diz onde a pessoa caída está (e para onde olha ao levantar) */
  posicionar(eid: number, x: number, z: number, rumo?: number) {
    Posicao.x[eid] = x; Posicao.z[eid] = z;
    if (rumo !== undefined) Posicao.rumo[eid] = rumo;
    if (hasComponent(this.mundo, eid, Queda)) { Queda.vx[eid] = 0; Queda.vz[eid] = 0; }
  }

  /**
   * O jogador trombou nesta pessoa a `vel` m/s, indo na direção (dx, dz):
   * andando ou trotando ela só abre caminho; correndo forte tropeça; em disparada cai no chão.
   */
  trombar(eid: number, dx: number, dz: number, vel: number) {
    if (hasComponent(this.mundo, eid, Queda) || Movimento.travado[eid] > 0) return;
    Movimento.travado[eid] = 0.8;
    // o perigo é quem trombou: se a pessoa resolver fugir, foge dele (e não de um ponto qualquer)
    Mente.alvoX[eid] = Posicao.x[eid] - dx * 2; Mente.alvoZ[eid] = Posicao.z[eid] - dz * 2;
    if (vel >= TROMBADA.derruba) {
      this.atropelar(eid, dx * vel * 0.9, dz * vel * 0.9);
      Vida.saude[eid] = Math.min(1, Vida.saude[eid] + 0.05); // um empurrão machuca menos que um carro
      this.falar(eid, ['Ai! Tá maluco?', 'Ei!', 'Aaai!'][Math.floor(this.r() * 3)]);
      return;
    }
    if (vel >= TROMBADA.tropeca) {
      Movimento.tropeco[eid] = 0.9;
      Movimento.vx[eid] = dx * vel * 0.7; Movimento.vz[eid] = dz * vel * 0.7;
      Posicao.rumo[eid] = Math.atan2(-dx, -dz); // vira para quem trombou
      Necess.medo[eid] = Math.min(1, Necess.medo[eid] + 0.3);
      this.falar(eid, ['Ô, olha por onde anda!', 'Calma aí!', 'Ei, cuidado!'][Math.floor(this.r() * 3)]);
      return;
    }
    this.esbarrar(eid, dx, dz);
  }

  esbarrar(eid: number, dx: number, dz: number) {
    Movimento.vx[eid] += dx * 1.5; Movimento.vz[eid] += dz * 1.5;
    if (Necess.medo[eid] < 0.2 && this.r() < 0.5) this.falar(eid, ['Ô, olha por onde anda!', 'Ei!', 'Com licença, né?'][Math.floor(this.r() * 3)]);
    // um esbarrão é incômodo, não perigo: quase não assusta (antes somava e fazia gente sair correndo)
    Necess.medo[eid] = Math.min(1, Necess.medo[eid] + 0.05);
  }

  private aoEvento(e: EventoMundo) {
    this.hash.vizinhos(e.x, e.z, e.raio, (eid, d2) => {
      if (eid === e.autor) return;
      const n = this.necessidades(eid), t = this.tracos(eid);
      // buzina chama a atenção mas quase não assusta (o trânsito buzina o tempo todo);
      // alguém derrubado assusta um pouco; batida e atropelamento assustam de verdade
      perceberEvento(n, t, e.forca, Math.sqrt(d2), e.raio, ASSUSTA[e.tipo] ?? 1);
      this.gravarNecessidades(eid, n);
      Mente.alvoX[eid] = e.x; Mente.alvoZ[eid] = e.z;
      // cada um reage com um atraso diferente: ninguém vira a cabeça no mesmo quadro
      Mente.timer[eid] = Math.min(Mente.timer[eid], 0.15 + this.r() * 0.6);
      if (e.forca > 0.6 && Math.sqrt(d2) < e.raio * 0.5 && this.r() < 0.25) this.falar(eid, ['Meu Deus!', 'Cuidado!', 'Socorro!', 'Viu isso?'][Math.floor(this.r() * 4)]);
    });
  }

  private necessidades(eid: number): Necessidades {
    return { energia: Necess.energia[eid], fome: Necess.fome[eid], social: Necess.social[eid], medo: Necess.medo[eid], curiosidade: Necess.curiosidade[eid] };
  }
  private gravarNecessidades(eid: number, n: Necessidades) {
    Necess.energia[eid] = n.energia; Necess.fome[eid] = n.fome; Necess.social[eid] = n.social; Necess.medo[eid] = n.medo; Necess.curiosidade[eid] = n.curiosidade;
  }
  private tracos(eid: number): Tracos {
    return { sociavel: Traco.sociavel[eid], coragem: Traco.coragem[eid], solidario: Traco.solidario[eid], pressa: Traco.pressa[eid] };
  }

  private liberarBanco(eid: number) {
    const d = Mente.destino[eid];
    if (d >= 0 && this.bancoOcupado.get(d) === eid) this.bancoOcupado.delete(d);
    this.interacoes?.liberar(eid);
    this.usando.delete(eid);
    this.abrigando.delete(eid);
    this.soltarVagaEmPe(eid);
  }

  // ---------- lugar em pé: quem para num ponto (abrigo, ponto do bonde, monumento) não
  // empilha no mesmo lugar: cada um ganha uma vaga numa espiral em volta do ponto ----------
  private vagasEmPe = new Map<number, number[]>();
  private vagaDe = new Map<number, { d: number; k: number; x: number; z: number }>();

  /** quantos estão (ou vão estar) parados em volta do destino `d` */
  ocupacao(d: number) { return (this.vagasEmPe.get(d) ?? []).filter((e) => e >= 0).length; }

  private pegarVagaEmPe(eid: number, d: number) {
    const v = this.vagaDe.get(eid);
    if (v && v.d === d) return v;
    this.soltarVagaEmPe(eid);
    const lista = this.vagasEmPe.get(d) ?? [];
    this.vagasEmPe.set(d, lista);
    let k = lista.indexOf(-1);
    if (k < 0) { k = lista.length; lista.push(eid); } else lista[k] = eid;
    const pontos = this.pontosEmVolta(d);
    const [x, z] = pontos[k % pontos.length];
    const nova = { d, k, x, z };
    this.vagaDe.set(eid, nova);
    return nova;
  }

  private pontosVaga = new Map<number, [number, number][]>();
  /** vagas em pé em volta do destino: espiral de girassol (ângulo áureo), só nos pontos andáveis
   * fora da rua, ~1,6 m entre vizinhos. Calculada uma vez por destino. */
  private pontosEmVolta(d: number) {
    let pts = this.pontosVaga.get(d);
    if (pts) return pts;
    pts = [];
    const dest = this.destinos[d];
    for (let j = 0; j < 400 && pts.length < 24; j++) {
      const r = 1.0 + 0.9 * Math.sqrt(j), a = j * 2.39996 + d * 0.7;
      const cx = dest.x + Math.sin(a) * r, cz = dest.z + Math.cos(a) * r;
      if (!this.grade.andavel(cx, cz) || this.grade.custo[this.grade.celula(cx, cz)] >= 9) continue;
      // só vaga a que se chega em linha reta do ponto (nada de vaga atrás de grade ou parede)
      let livre = true;
      for (let t = 0.3; t < r && livre; t += 0.3) livre = this.grade.andavel(dest.x + Math.sin(a) * t, dest.z + Math.cos(a) * t);
      if (livre) pts.push([cx, cz]);
    }
    if (!pts.length) pts.push([dest.x, dest.z]);
    this.pontosVaga.set(d, pts);
    return pts;
  }

  private soltarVagaEmPe(eid: number) {
    const v = this.vagaDe.get(eid);
    if (!v) return;
    const lista = this.vagasEmPe.get(v.d);
    if (lista && lista[v.k] === eid) lista[v.k] = -1;
    this.vagaDe.delete(eid);
  }

  /** anda até a vaga em pé (sem atravessar nada) e olha para o ponto */
  private ficarNaVaga(eid: number, d: number, dt: number) {
    const v = this.pegarVagaEmPe(eid, d);
    const x = Posicao.x[eid], z = Posicao.z[eid], ex = v.x - x, ez = v.z - z, l = Math.hypot(ex, ez);
    if (l > 0.3) {
      const passo = Math.min(l, dt * 1.1);
      const nx = x + (ex / l) * passo, nz = z + (ez / l) * passo;
      if (this.grade.andavel(nx, nz)) { Posicao.x[eid] = nx; Posicao.z[eid] = nz; }
      Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], Math.atan2(ex, ez), dt * 6);
      return true; // ainda se ajeitando
    }
    const dest = this.destinos[d];
    if (Math.hypot(dest.x - x, dest.z - z) > 0.3) Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], Math.atan2(dest.x - x, dest.z - z), dt * 2);
    return false;
  }

  private maisPerto(tipo: string, x: number, z: number, livre?: (i: number) => boolean): number {
    let melhor = -1, dm = Infinity;
    for (const i of this.porTipo[tipo] ?? []) {
      if (livre && !livre(i)) continue;
      const d = Math.hypot(this.destinos[i].x - x, this.destinos[i].z - z);
      if (d < dm) { dm = d; melhor = i; }
    }
    return melhor;
  }

  private sortearDe(tipos: string[]): number {
    const lista = tipos.flatMap((t) => this.porTipo[t] ?? []);
    return lista.length ? lista[Math.floor(this.r() * lista.length)] : -1;
  }

  // ---------- sistema de decisão ----------
  private decidir(eid: number, ctx: Contexto, caidos: number[]) {
    const x = Posicao.x[eid], z = Posicao.z[eid];
    let parceiro = -1, ferido = -1;
    if (Traco.sociavel[eid] > 0.2 && Necess.social[eid] > 0.35) {
      this.hash.vizinhos(x, z, 7, (o) => {
        if (parceiro >= 0 || o === eid || hasComponent(this.mundo, o, Queda)) return;
        const a = Mente.acao[o];
        if (Mente.parceiro[o] < 0 && (a === Acao.Passear || a === Acao.Olhar || a === Acao.IrAoDestino) && Necess.social[o] > 0.3) parceiro = o;
      });
    }
    for (const c of caidos) {
      if (Vida.ajudado[c] || (Vida.ajudante[c] >= 0 && Vida.ajudante[c] !== eid)) continue;
      if (Math.hypot(Posicao.x[c] - x, Posicao.z[c] - z) < 28) { ferido = c; break; }
    }
    const p: Percepcao = {
      hora: ctx.hora,
      restante: Vida.restante[eid],
      bancoLivre: this.maisPerto('banco', x, z, (i) => this.bancoLivre(i)) >= 0,
      comidaPerto: true,
      parceiroPerto: parceiro >= 0,
      feridoPerto: ferido >= 0,
      perigo: Necess.medo[eid],
      vaiDeBarca: Vida.barca[eid] === 1,
    };
    const n = this.necessidades(eid);
    pontuar(n, this.tracos(eid), p, this.notas);
    const atual = Mente.acao[eid];
    const nova = escolher(this.notas, atual);
    // quem já chegou e está fazendo a ação (sentado, conversando) continua, a não ser que algo mais forte apareça
    // (mas quem "passeia" sem ter para onde ir escolhe um lugar: antes ficava parado para sempre,
    // e mais da metade de quem queria andar ficava plantado no lugar)
    const semRumo = Mente.destino[eid] < 0 && (atual === Acao.Passear || atual === Acao.IrAoDestino || atual === Acao.Comer || atual === Acao.IrEmbora || atual === Acao.PegarBarca);
    if (nova === atual && !semRumo && (Mente.chegou[eid] === 0 || atual === Acao.Sentar || atual === Acao.Conversar || atual === Acao.Comer || atual === Acao.Fugir || atual === Acao.Olhar)) return;
    this.comecar(eid, nova, parceiro, ferido);
  }

  private comecar(eid: number, acao: number, parceiro: number, ferido: number) {
    const x = Posicao.x[eid], z = Posicao.z[eid];
    this.liberarBanco(eid);
    const antigo = Mente.parceiro[eid];
    if (antigo >= 0 && Mente.parceiro[antigo] === eid) { Mente.parceiro[antigo] = -1; Mente.timer[antigo] = 0.2; }
    Mente.acao[eid] = acao; Mente.chegou[eid] = 0; Mente.tempo[eid] = 0; Mente.parceiro[eid] = -1;
    let d = -1;
    switch (acao) {
      case Acao.Passear:
        // de vez em quando vai olhar a baía no mirante livre mais perto
        d = this.r() < 0.35 ? this.maisPerto('mirante', x, z, (i) => this.bancoLivre(i) && Math.hypot(this.destinos[i].x - x, this.destinos[i].z - z) < 90) : -1;
        if (d < 0 && this.feiraAtiva && this.r() < 0.45) d = this.sortearDe(['barraca']);
        if (d < 0) d = this.sortearDe(['passeio', 'historico', 'banco']);
        break;
      case Acao.IrAoDestino: d = this.sortearDe(['historico', 'comida', 'passeio']); break;
      case Acao.Sentar:
        d = this.maisPerto('banco', x, z, (i) => this.bancoLivre(i));
        if (d >= 0) { this.bancoOcupado.set(d, eid); this.interacoes?.ocupar(this.destinos[d].id, eid); }
        else Mente.acao[eid] = Acao.Passear, d = this.sortearDe(['passeio']);
        break;
      case Acao.Comer: d = this.maisPerto('comida', x, z); break;
      case Acao.PegarBarca: d = this.maisPerto('barca', x, z); break;
      case Acao.IrEmbora: d = this.maisPerto('saida', x, z); break;
      case Acao.Conversar:
        if (parceiro >= 0) {
          Mente.parceiro[eid] = parceiro;
          this.liberarBanco(parceiro);
          Mente.acao[parceiro] = Acao.Conversar; Mente.parceiro[parceiro] = eid; Mente.chegou[parceiro] = 0; Mente.tempo[parceiro] = 0; Mente.destino[parceiro] = -1;
          // ponto de encontro: no meio, cada um a 0,6 m do centro
          const mx = (x + Posicao.x[parceiro]) / 2, mz = (z + Posicao.z[parceiro]) / 2;
          const dx = x - mx, dz = z - mz, l = Math.hypot(dx, dz) || 1;
          Mente.alvoX[eid] = mx + (dx / l) * 0.6; Mente.alvoZ[eid] = mz + (dz / l) * 0.6;
          Mente.alvoX[parceiro] = mx - (dx / l) * 0.6; Mente.alvoZ[parceiro] = mz - (dz / l) * 0.6;
          Mente.timer[parceiro] = 12 + this.r() * 15;
          if (this.r() < 0.3) this.falar(eid, ['Opa, tudo bem?', 'E aí!', 'Quanto tempo!', 'Bom dia!'][Math.floor(this.r() * 4)]);
        } else { Mente.acao[eid] = Acao.Passear; d = this.sortearDe(['passeio']); }
        break;
      case Acao.Ajudar:
        if (ferido >= 0) { Mente.parceiro[eid] = ferido; Vida.ajudante[ferido] = eid; if (this.r() < 0.5) this.falar(eid, 'Calma, vou te ajudar!'); }
        else Mente.acao[eid] = Acao.Passear, d = this.sortearDe(['passeio']);
        break;
      case Acao.Fugir: case Acao.Olhar: break; // alvo já veio do evento
    }
    Mente.destino[eid] = d;
    const tempos: Record<number, number> = { [Acao.Conversar]: 12 + this.r() * 15, [Acao.Sentar]: 3, [Acao.Comer]: 3, [Acao.Fugir]: 1.5, [Acao.Olhar]: 2.5 };
    Mente.timer[eid] = Math.max(Mente.timer[eid], tempos[acao] ?? 2 + this.r() * 2);
  }

  // ---------- passo de simulação ----------
  passo(dt: number, ctx: Contexto) {
    // hash espacial com a posição de todo mundo
    this.hash.limpar();
    for (const eid of this.vivos) this.hash.inserir(eid, Posicao.x[eid], Posicao.z[eid]);
    const caidos = query(this.mundo, [Queda]) as unknown as number[];
    const caidosLista = Array.from(caidos);

    for (const eid of this.vivos.slice()) {
      if (hasComponent(this.mundo, eid, Queda)) { this.passoQueda(eid, dt); continue; }
      if (this.controlados.has(eid)) continue; // quem é guiado de fora (guarda) não decide sozinho
      if (this.chuva > 0.4 || this.abrigando.size) this.reagirAChuva(eid, dt);
      Vida.restante[eid] -= dt;
      const andando = Math.hypot(Movimento.vx[eid], Movimento.vz[eid]) > 0.2;
      const n = this.necessidades(eid);
      atualizarNecessidades(n, Mente.acao[eid], andando, dt);
      this.gravarNecessidades(eid, n);
      Mente.timer[eid] -= dt;
      Mente.tempo[eid] += dt;
      if (Mente.timer[eid] <= 0) {
        Mente.timer[eid] = 0.8 + this.r() * 0.8;
        this.decidir(eid, ctx, caidosLista);
      }
      this.mover(eid, dt, ctx);
    }
    this.separarCorpos();
    // rede de segurança: quem acabou dentro de parede (nasceu na beira de uma célula, foi empurrado
    // por um caminho que ninguém previu) volta para o chão andável mais perto
    for (const eid of this.vivos) {
      if (this.grade.andavel(Posicao.x[eid], Posicao.z[eid]) || hasComponent(this.mundo, eid, Queda)) continue;
      const c = this.grade.maisProximaAndavel(Posicao.x[eid], Posicao.z[eid], 6);
      if (c >= 0) { const [x, z] = this.grade.centro(c); Posicao.x[eid] = x; Posicao.z[eid] = z; Movimento.vx[eid] = Movimento.vz[eid] = 0; }
    }
    this.controlarPopulacao(dt, ctx);
  }

  /** distância mínima entre o centro de duas pessoas (dois ombros) */
  static DIST_MIN = 0.62;
  /**
   * Ninguém dentro de ninguém: depois de todos andarem, quem ficou colado é afastado pela
   * metade da sobreposição cada um (projeção de posição, como em PBD). Quem está sentado,
   * usando algo ou guiado de fora (vendedor, guarda) não se mexe: o outro sai de perto.
   */
  separarCorpos() {
    const D = Populacao.DIST_MIN;
    this.hash.limpar();
    // quem caiu continua no hash (carro e bonde precisam ver quem está no chão); só não é empurrado
    for (const eid of this.vivos) this.hash.inserir(eid, Posicao.x[eid], Posicao.z[eid]);
    const fixo = (e: number) => this.controlados.has(e) || this.usando.has(e) || Visual.anim[e] === 'sentado';
    for (let volta = 0; volta < 2; volta++) {
      for (const a of this.vivos) {
        if (hasComponent(this.mundo, a, Queda)) continue;
        const ax = Posicao.x[a], az = Posicao.z[a];
        this.hash.vizinhos(ax, az, D, (b, d2) => {
          if (b <= a || d2 >= D * D || hasComponent(this.mundo, b, Queda)) return;
          let d = Math.sqrt(d2), nx: number, nz: number;
          if (d < 1e-4) { const ang = (a * 2.39996) % (Math.PI * 2); nx = Math.sin(ang); nz = Math.cos(ang); d = 0; }
          else { nx = (ax - Posicao.x[b]) / d; nz = (az - Posicao.z[b]) / d; }
          const fa = fixo(a), fb = fixo(b);
          if (fa && fb) return;
          const falta = D - d, pa = fa ? 0 : fb ? 1 : 0.5, pb = 1 - pa;
          const ax2 = Posicao.x[a] + nx * falta * pa, az2 = Posicao.z[a] + nz * falta * pa;
          const bx2 = Posicao.x[b] - nx * falta * pb, bz2 = Posicao.z[b] - nz * falta * pb;
          if (pa && this.grade.andavel(ax2, az2)) { Posicao.x[a] = ax2; Posicao.z[a] = az2; }
          if (pb && this.grade.andavel(bx2, bz2)) { Posicao.x[b] = bx2; Posicao.z[b] = bz2; }
        });
      }
    }
  }

  private mover(eid: number, dt: number, ctx: Contexto) {
    // tropeçando: anda para trás com o empurrão, sem decidir nada até se equilibrar
    if (Movimento.tropeco[eid] > 0) {
      Movimento.tropeco[eid] -= dt;
      const atrito = Math.exp(-dt * 4);
      Movimento.vx[eid] *= atrito; Movimento.vz[eid] *= atrito;
      const nx = Posicao.x[eid] + Movimento.vx[eid] * dt, nz = Posicao.z[eid] + Movimento.vz[eid] * dt;
      if (this.grade.andavel(nx, nz)) { Posicao.x[eid] = nx; Posicao.z[eid] = nz; }
      Visual.anim[eid] = 'tropecar'; Visual.ritmo[eid] = 0; Visual.inclinacao[eid] = 0; Visual.y[eid] = 0;
      return;
    }
    const x = Posicao.x[eid], z = Posicao.z[eid];
    const acao = Mente.acao[eid];
    let dx = 0, dz = 0, vel = Movimento.velMax[eid], anim = 'andar', parar = false;
    const d = Mente.destino[eid];
    const destino = d >= 0 ? this.destinos[d] : undefined;

    const irPara = (tx: number, tz: number, raio: number) => {
      const ex = tx - x, ez = tz - z, l = Math.hypot(ex, ez);
      if (l < raio) return true;
      dx = ex / l; dz = ez / l;
      return false;
    };

    if (acao === Acao.Fugir) {
      const ex = x - Mente.alvoX[eid], ez = z - Mente.alvoZ[eid], l = Math.hypot(ex, ez) || 1;
      if (Mente.tempo[eid] < 0.5) {
        // primeiro o susto: se encolhe olhando para o perigo, e só depois corre
        parar = true; anim = 'assustado'; this.virarPara(eid, Mente.alvoX[eid], Mente.alvoZ[eid], dt * 3);
        if (Mente.tempo[eid] < dt * 1.5 && this.r() < 0.6) this.falar(eid, ['Opa!', 'Sai, sai!', 'Meu Deus!', 'Socorro!'][Math.floor(this.r() * 4)]);
      } else if (l > 35 || Necess.medo[eid] < 0.25) { parar = true; anim = 'assustado'; Mente.timer[eid] = Math.min(Mente.timer[eid], 0.3); }
      else { dx = ex / l; dz = ez / l; vel = 2.8 + Necess.medo[eid] * 1.6 + Traco.pressa[eid] * 0.6; anim = 'correr'; }
    } else if (acao === Acao.Olhar) {
      if (irPara(Mente.alvoX[eid], Mente.alvoZ[eid], 7)) { parar = true; anim = 'olhar'; this.virarPara(eid, Mente.alvoX[eid], Mente.alvoZ[eid], dt); }
    } else if (acao === Acao.Conversar) {
      const p = Mente.parceiro[eid];
      if (p < 0) { Mente.timer[eid] = 0; parar = true; anim = 'parado'; }
      else if (irPara(Mente.alvoX[eid], Mente.alvoZ[eid], 0.35)) {
        parar = true; Mente.chegou[eid] = 1;
        this.virarPara(eid, Posicao.x[p], Posicao.z[p], dt);
        anim = Mente.chegou[p] ? 'conversar' : 'parado';
      }
    } else if (acao === Acao.Ajudar) {
      const f = Mente.parceiro[eid];
      if (f < 0 || !hasComponent(this.mundo, f, Queda)) { Mente.timer[eid] = 0; Mente.parceiro[eid] = -1; parar = true; anim = 'parado'; }
      else if (irPara(Posicao.x[f], Posicao.z[f], 1.1)) {
        parar = true; anim = 'ajudar'; this.virarPara(eid, Posicao.x[f], Posicao.z[f], dt);
        if (!Mente.chegou[eid]) { Mente.chegou[eid] = 1; Mente.tempo[eid] = 0; }
        if (Mente.tempo[eid] > 4) { Vida.ajudado[f] = 1; Mente.timer[eid] = 0; Mente.acao[eid] = Acao.Passear; Mente.chegou[eid] = 1; }
      } else vel = 2.6;
    } else if (destino) {
      // abrigo e ponto do bonde: perto já basta, cada um vai para a sua vaga em pé
      // (o ponto do mapa pode estar dentro da cobertura, onde o caminho não chega)
      const emPe = destino.tipo === 'abrigo' || destino.tipo === 'parada';
      const raio = acao === Acao.Sentar ? 0.6 : acao === Acao.Comer ? 1.5 : acao === Acao.IrEmbora || acao === Acao.PegarBarca ? 2.5 : emPe ? 3 : 2.2;
      if (Math.hypot(destino.x - x, destino.z - z) < raio || (emPe && this.vagaDe.get(eid)?.d === d)) {
        const primeiraVez = !Mente.chegou[eid];
        parar = true; Mente.chegou[eid] = 1;
        if (acao === Acao.IrEmbora || acao === Acao.PegarBarca) { this.remover(eid); return; }
        if (destino.tipo === 'abrigo') {
          // debaixo da cobertura esperando a chuva passar, cada um no seu lugar
          const ajeitando = this.ficarNaVaga(eid, d, dt);
          anim = ajeitando ? 'andar' : eid % 4 === 0 ? 'telefone' : 'parado'; if (ajeitando) Visual.ritmo[eid] = 0.6;
          Mente.timer[eid] = Math.max(Mente.timer[eid], 5);
        } else if (destino.tipo === 'parada') {
          // esperando o bonde: parado no ponto, às vezes no celular
          const ajeitando = this.ficarNaVaga(eid, d, dt);
          anim = ajeitando ? 'andar' : eid % 3 === 0 ? 'telefone' : 'parado';
          Mente.timer[eid] = Math.max(Mente.timer[eid], 5);
        } else if (acao === Acao.Sentar) {
          anim = 'sentado';
          // senta de costas para o encosto: o corpo fica um pouco à frente do centro do banco
          const ang = Math.atan2(-destino.x, -destino.z);
          const sx = destino.x + Math.sin(ang) * 0.3, sz = destino.z + Math.cos(ang) * 0.3;
          Posicao.x[eid] += (sx - x) * Math.min(1, dt * 4); Posicao.z[eid] += (sz - z) * Math.min(1, dt * 4);
          Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], ang, dt * 5);
        } else if (acao === Acao.Comer) { anim = 'comer'; Necess.fome[eid] = Math.max(0, Necess.fome[eid] - dt * 0.03); }
        else {
          // chegou: se tem algo de usar ali (mirante, orelhão, banca), usa pelo mesmo cadastro do jogador
          if (primeiraVez) this.usarObjetoPerto(eid, destino);
          const u = this.usando.get(eid);
          if (u) {
            anim = u.anim;
            Posicao.x[eid] += (u.vaga.x - x) * Math.min(1, dt * 4); Posicao.z[eid] += (u.vaga.z - z) * Math.min(1, dt * 4);
            Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], u.vaga.rumo, dt * 5);
          } else {
            const ajeitando = this.ficarNaVaga(eid, d, dt);
            anim = ajeitando ? 'andar' : destino.tipo === 'historico' ? 'olhar' : 'parado';
            if (Mente.timer[eid] > 6) Mente.timer[eid] = 3 + this.r() * 5;
          }
        }
      } else {
        // campo de caminho: se ainda não está pronto (é calculado aos poucos, sem travar o
        // quadro), vai em linha reta na direção do lugar enquanto isso
        const campo = this.grade.pedirCampo(destino.id, destino.x, destino.z);
        if (campo) this.grade.direcao(campo, x, z, this.dir);
        else { const ex = destino.x - x, ez = destino.z - z, l = Math.hypot(ex, ez) || 1; this.dir[0] = ex / l; this.dir[1] = ez / l; }
        dx = this.dir[0]; dz = this.dir[1];
        // correndo da chuva
        if (this.abrigando.has(eid)) { vel = Math.max(vel, 3.2); anim = 'correr'; }
        if (!dx && !dz) {
          parar = true; anim = 'parado';
          // o caminho acabou antes do ponto (ele fica dentro da cobertura): toma a vaga dali
          if (emPe && Math.hypot(destino.x - x, destino.z - z) < 8) this.pegarVagaEmPe(eid, d);
        }
      }
    } else { parar = true; anim = 'parado'; if (Mente.timer[eid] > 2) Mente.timer[eid] = 1; }

    // não atravessa a rua na frente de carro: espera na calçada; se já está na rua, corre
    if (!parar && (dx || dz)) {
      const naRua = this.grade.custo[this.grade.celula(x, z)] >= 9;
      const frenteRua = this.grade.custo[this.grade.celula(x + dx * 1.8, z + dz * 1.8)] >= 9;
      // na calçada, de frente para a rua com o sinal fechado para quem anda nesta direção: espera
      if (!naRua && frenteRua && ctx.podeAtravessar && !ctx.podeAtravessar(x, z, dx, dz)) { parar = true; anim = 'parado'; }
      else if (naRua || frenteRua) {
        for (const c of ctx.carros) {
          const rx = x - c.x, rz = z - c.z, dist = Math.hypot(rx, rz);
          const vc = Math.hypot(c.vx, c.vz);
          if (dist > 26 || vc < 1) continue;
          const vindo = (rx * c.vx + rz * c.vz) / (dist * vc);
          if (vindo > 0.6 && dist / vc < 4) {
            if (naRua) { vel = Math.max(vel, 3.4); anim = 'correr'; }
            else { parar = true; anim = 'parado'; this.virarPara(eid, c.x, c.z, dt); }
            break;
          }
        }
      }
    }

    // separação: empurra suavemente quem está colado
    let sx = 0, sz = 0;
    this.hash.vizinhos(x, z, 0.75, (o, d2) => {
      if (o === eid || d2 < 1e-6) return;
      const dd = Math.sqrt(d2), f = (0.75 - dd) / 0.75;
      sx += ((x - Posicao.x[o]) / dd) * f; sz += ((z - Posicao.z[o]) / dd) * f;
    });
    // o jogador também empurra
    if (ctx.jogador.aPe) {
      const jx = x - ctx.jogador.x, jz = z - ctx.jogador.z, dj = Math.hypot(jx, jz);
      if (dj < 0.7 && dj > 1e-3) {
        const vj = Math.hypot(ctx.jogador.vx, ctx.jogador.vz);
        if (vj > TROMBADA.tropeca && Movimento.travado[eid] <= 0) { this.esbarrar(eid, jx / dj, jz / dj); Movimento.travado[eid] = 2; Mente.alvoX[eid] = ctx.jogador.x; Mente.alvoZ[eid] = ctx.jogador.z; }
        sx += (jx / dj) * 2; sz += (jz / dj) * 2;
      }
    }
    Movimento.travado[eid] = Math.max(0, Movimento.travado[eid] - dt);

    // machucado anda devagar, sem correr
    if (Vida.saude[eid] < 0.2) { vel = Math.min(vel, 0.6); if (anim === 'correr') anim = 'andar'; }
    const alvoVx = parar ? 0 : dx * vel, alvoVz = parar ? 0 : dz * vel;
    const acel = Math.min(1, dt * 6);
    let vx = Movimento.vx[eid] + (alvoVx - Movimento.vx[eid]) * acel + sx * dt * 3;
    let vz = Movimento.vz[eid] + (alvoVz - Movimento.vz[eid]) * acel + sz * dt * 3;
    // parte de onde a pessoa está AGORA: sentar no banco, ir para a vaga e usar um objeto já a
    // ajeitaram neste passo (antes partia da posição do começo e desfazia o ajuste, e duas
    // pessoas acabavam uma dentro da outra no mesmo ponto)
    const ox = Posicao.x[eid], oz = Posicao.z[eid];
    let nx = ox + vx * dt, nz = oz + vz * dt;
    // desliza na parede em vez de atravessar
    if (!this.grade.andavel(nx, nz)) {
      if (this.grade.andavel(nx, oz)) { nz = oz; vz = 0; }
      else if (this.grade.andavel(ox, nz)) { nx = ox; vx = 0; }
      else { nx = ox; nz = oz; vx = vz = 0; }
    }
    Posicao.x[eid] = nx; Posicao.z[eid] = nz;
    Movimento.vx[eid] = vx; Movimento.vz[eid] = vz;
    const v = Math.hypot(vx, vz);
    if (v > 0.15 && anim !== 'sentado') Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], Math.atan2(vx, vz), dt * 8);
    if (!parar && v < 0.1 && anim === 'andar') anim = 'parado';
    Visual.anim[eid] = anim;
    // ritmo guarda a velocidade (m/s): quem desenha acerta o passo das pernas com ela
    Visual.ritmo[eid] = anim === 'andar' || anim === 'correr' ? v : 0;
    Visual.inclinacao[eid] = 0; Visual.y[eid] = anim === 'sentado' ? 0.05 : 0;
  }

  private virarPara(eid: number, tx: number, tz: number, dt: number) {
    Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], Math.atan2(tx - Posicao.x[eid], tz - Posicao.z[eid]), dt * 6);
  }

  private passoQueda(eid: number, dt: number) {
    Queda.t[eid] += dt;
    const t = Queda.t[eid];
    // voo balístico e escorregão no chão, batendo nas paredes da grade
    Queda.vy[eid] -= 9.81 * dt;
    Queda.y[eid] = Math.max(0, Queda.y[eid] + Queda.vy[eid] * dt);
    const noChao = Queda.y[eid] <= 0 && t > 0.1;
    const atrito = noChao ? Math.exp(-dt * 5) : 1;
    Queda.vx[eid] *= atrito; Queda.vz[eid] *= atrito;
    const nx = Posicao.x[eid] + Queda.vx[eid] * dt, nz = Posicao.z[eid] + Queda.vz[eid] * dt;
    if (this.grade.andavel(nx, nz)) { Posicao.x[eid] = nx; Posicao.z[eid] = nz; }
    else { Queda.vx[eid] *= -0.3; Queda.vz[eid] *= -0.3; }
    let anim = 'caido', inclinacao = Math.min(1, t / 0.45);
    const levantar = Vida.ajudado[eid] ? Math.min(Queda.duracao[eid], 1.5) : Vida.saude[eid] < 0.2 ? 28 : Queda.duracao[eid];
    if (t > levantar + 1.6) {
      removeComponent(this.mundo, eid, Queda);
      // levanta assustado e se afasta de onde veio a pancada (guardado na queda)
      Necess.medo[eid] = 0.9; Mente.timer[eid] = 0.2; Mente.acao[eid] = Acao.Fugir; Mente.tempo[eid] = 0;
      inclinacao = 0; anim = 'parado';
      if (Vida.saude[eid] < 0.2) {
        // machucada: levanta onde caiu e vai embora devagar, mancando, procurar atendimento
        // (antes sumia ali mesmo, e quem nascia com o mesmo número parecia "levantar" em outro lugar)
        Mente.acao[eid] = Acao.IrEmbora; Mente.destino[eid] = this.maisPerto('saida', Posicao.x[eid], Posicao.z[eid]);
        Mente.timer[eid] = 1e4; Mente.chegou[eid] = 0; Necess.medo[eid] = 0.3;
        this.falar(eid, ['Ai, minha perna...', 'Vou procurar um médico.', 'Ai, ai...'][Math.floor(this.r() * 3)]);
      } else this.falar(eid, ['Ai, minhas costas...', 'Tô bem, tô bem.', 'Que susto!'][Math.floor(this.r() * 3)]);
    } else if (t > levantar) { anim = 'levantar'; inclinacao = 1 - (t - levantar) / 1.6; }
    Visual.anim[eid] = anim; Visual.ritmo[eid] = 0;
    Visual.inclinacao[eid] = inclinacao; Visual.y[eid] = Queda.y[eid];
    Movimento.vx[eid] = Movimento.vz[eid] = 0;
  }

  /** mantém o número de pessoas de acordo com a hora: mais gente de dia, pouca de madrugada */
  private controlarPopulacao(dt: number, ctx: Contexto) {
    const h = ctx.hora;
    const curva = h < 5 ? 0.12 : h < 7 ? 0.12 + (h - 5) * 0.4 : h < 19 ? 1 : h < 23 ? 1 - (h - 19) * 0.18 : 0.2;
    this.alvo = Math.min(this.maximo, Math.round(this.maximo * curva * this.fatorGente * this.fatorAgenda));
    // sem agenda, de tempos em tempos uma barca chega e desce um grupo de uma vez
    if (!this.pelaAgenda) {
      this.relogioBarca -= dt;
      if (this.relogioBarca <= 0) { this.relogioBarca = 90 + this.r() * 60; this.desembarcarBarca(); }
    }
    if (this.vivos.length < this.alvo && this.r() < dt * 3) {
      const s = this.sortearDe(['saida', 'barca']);
      if (s >= 0) {
        const d = this.destinos[s];
        if (Math.hypot(d.x - ctx.jogador.x, d.z - ctx.jogador.z) > 30) {
          const c = this.grade.maisProximaAndavel(d.x, d.z, 10);
          if (c >= 0) { const [x, z] = this.grade.centro(c); this.nascer(x, z, { barca: d.tipo !== 'barca' && this.r() < 0.25 }); }
        }
      }
    } else if (this.vivos.length > this.alvo + 5) {
      // sobrou gente: os que já iam embora apressam o passo
      const eid = this.vivos[Math.floor(this.r() * this.vivos.length)];
      if (Vida.restante[eid] > 0) Vida.restante[eid] = 0;
    }
  }

  /** pessoas guiadas de fora (os guardas): a IA não mexe nelas, quem guia chama `guiar` */
  readonly controlados = new Set<number>();

  /** põe alguém que obedece de fora (sem vida própria: não vai embora sozinho) */
  nascerControlado(x: number, z: number, aparencia?: Partial<Aparencia>) {
    const eid = this.nascer(x, z, { restante: 1e9 });
    if (aparencia) this.aparencias[eid] = { ...this.aparencias[eid], ...aparencia };
    this.controlados.add(eid);
    return eid;
  }

  /** anda com quem é guiado de fora: só entra em célula andável (escorrega na parede) */
  guiar(eid: number, dx: number, dz: number, vel: number, dt: number, anim: string) {
    const x = Posicao.x[eid], z = Posicao.z[eid];
    // desvia de quem está na frente (o vendedor não passa por dentro de ninguém)
    if (vel > 0 && (dx || dz)) {
      let lado = 0;
      this.hash.vizinhos(x + dx * 0.9, z + dz * 0.9, 0.8, (o) => {
        if (o === eid || hasComponent(this.mundo, o, Queda)) return;
        const rx = Posicao.x[o] - x, rz = Posicao.z[o] - z;
        lado += (rx * dz - rz * dx) > 0 ? -1 : 1;
      });
      if (lado) {
        const s = lado > 0 ? 1 : -1, ndx = dx * 0.5 + dz * s * 0.87, ndz = dz * 0.5 - dx * s * 0.87;
        dx = ndx; dz = ndz; vel *= 0.7;
      }
    }
    const nx = x + dx * vel * dt, nz = z + dz * vel * dt;
    if (this.grade.andavel(nx, nz)) { Posicao.x[eid] = nx; Posicao.z[eid] = nz; }
    else if (this.grade.andavel(nx, z)) Posicao.x[eid] = nx;
    else if (this.grade.andavel(x, nz)) Posicao.z[eid] = nz;
    if (dx || dz) Posicao.rumo[eid] = suavizarAngulo(Posicao.rumo[eid], Math.atan2(dx, dz), dt * 10);
    Movimento.vx[eid] = dx * vel; Movimento.vz[eid] = dz * vel;
    Visual.anim[eid] = anim; Visual.ritmo[eid] = vel; Visual.inclinacao[eid] = 0; Visual.y[eid] = 0;
  }

  /** tira alguém do mundo na hora (guarda que volta para a viatura) */
  tirar(eid: number) { this.controlados.delete(eid); this.remover(eid); }

  /** quantas pessoas viram o que aconteceu ali (testemunhas) */
  /** a pessoa está no chão (caiu ou foi derrubada) */
  caido(eid: number) { return hasComponent(this.mundo, eid, Queda); }

  testemunhas(x: number, z: number, raio = 25, menos = -1) {
    let n = 0;
    this.hash.vizinhos(x, z, raio, (e) => { if (e !== menos && !this.controlados.has(e) && !this.caido(e)) n++; });
    return n;
  }

  /** a agenda da praça manda na barca, no bonde e na feira (sem ela, a barca chega sozinha de tempos em tempos) */
  pelaAgenda = false;

  /** a barca encostou: desce um grupo de uma vez, com pressa */
  desembarcarBarca(n = 6 + Math.floor(this.r() * 8)) {
    const barca = this.porTipo.barca?.[0];
    if (barca === undefined) return 0;
    const b = this.destinos[barca];
    let k = 0;
    for (; k < n && this.vivos.length < this.maximo; k++) {
      const e = this.nascer(b.x + (this.r() - 0.5) * 3, b.z + (this.r() - 0.5) * 6, { restante: 60 + this.r() * 200 });
      Traco.pressa[e] = 0.5 + this.r() * 0.5;
    }
    return k;
  }

  /** o bonde vem aí: algumas pessoas perto vão para o ponto esperar (e embarcam quando ele parar) */
  chamarParaParada(n: number, idParada?: string, raio = 140) {
    const d = (this.porTipo.parada ?? []).find((i) => idParada === undefined || this.destinos[i].id === idParada);
    if (d === undefined) return 0;
    const p = this.destinos[d];
    let k = 0;
    for (const eid of this.vivos) {
      if (k >= n) break;
      const a = Mente.acao[eid];
      if ((a !== Acao.Passear && a !== Acao.IrAoDestino) || hasComponent(this.mundo, eid, Queda)) continue;
      if (Math.hypot(Posicao.x[eid] - p.x, Posicao.z[eid] - p.z) > raio || this.r() < 0.5) continue;
      this.comecar(eid, Acao.IrAoDestino, -1, -1);
      Mente.destino[eid] = d; Mente.timer[eid] = 400; Vida.barca[eid] = 1;
      k++;
    }
    return k;
  }

  /** está no ponto esperando o bonde (o bonde não para por causa de quem espera na plataforma) */
  esperandoBonde(eid: number) { const d = Mente.destino[eid]; return d >= 0 && this.destinos[d].tipo === 'parada'; }

  /** o bonde parou no ponto: quem estava esperando sobe, e desce um grupo */
  embarcarEDesembarcar(x: number, z: number, raio: number, descem: number) {
    let subiram = 0;
    for (const eid of [...this.vivos]) {
      const d = Mente.destino[eid];
      if (d < 0 || this.destinos[d].tipo !== 'parada' || Math.hypot(Posicao.x[eid] - x, Posicao.z[eid] - z) > raio) continue;
      this.remover(eid); subiram++;
    }
    let desceram = 0;
    for (; desceram < descem && this.vivos.length < this.maximo; desceram++) {
      const c = this.grade.maisProximaAndavel(x + (this.r() - 0.5) * 8, z + (this.r() - 0.5) * 8, 6);
      if (c < 0) break;
      const [px, pz] = this.grade.centro(c);
      this.nascer(px, pz, { restante: 60 + this.r() * 240 });
    }
    return { subiram, desceram };
  }

  /** espalha gente em volta do jogador quando o jogo começa (calçadas e praça, nunca na rua) */
  povoar(n: number, ctx: Contexto, raio = 75) {
    const grade = this.grade;
    let tentativas = 0;
    while (this.vivos.length < n && tentativas++ < n * 40) {
      const a = this.r() * Math.PI * 2, d = 6 + Math.sqrt(this.r()) * raio;
      const x = ctx.jogador.x + Math.cos(a) * d, z = ctx.jogador.z + Math.sin(a) * d;
      if (!grade.andavel(x, z) || grade.custo[grade.celula(x, z)] >= 9) continue;
      const e = this.nascer(x, z);
      Mente.timer[e] = this.r() * 2;
    }
    this.alvo = n;
  }
}

export function suavizarAngulo(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}
