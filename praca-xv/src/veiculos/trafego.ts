// Trânsito: carros com IA que seguem as faixas da rede viária usando a mesma física do carro
// do jogador. O "motorista" tem duas partes:
// - volante por "pure pursuit": mira num ponto à frente na faixa e vira o volante para ele;
// - pé por IDM (Intelligent Driver Model, o modelo de seguir carro usado em simuladores de
//   tráfego): cada coisa à frente (carro, pedestre, linha de retenção do sinal) vira um
//   "obstáculo" com distância e velocidade, e o IDM diz quanto acelerar ou frear para chegar
//   nela com folga e sem tranco. Freia cedo e macio para o sinal, guarda distância do carro da
//   frente, não entra no cruzamento se não tem espaço do outro lado e dá a vez a quem vem da
//   direita onde não há sinal.
// - buzina quando alguém fica parado na frente, contorna carro largado ou quebrado na faixa e dá
//   ré quando fica preso; se não sai do lugar, some quando ninguém está vendo (nunca trava a rua
//   para sempre).
// As decisões (perfil de cada motorista, curva, amarelo, pessoa no caminho, ultrapassar, preso,
// pé e volante suaves) são funções puras em motorista.ts; aqui elas são juntadas num carro.
// Carros nascem e somem perto do jogador, sempre numa vaga livre (nunca em cima de outro).
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import { FisicaCarro, MODELOS, type ModeloCarro } from './fisicaCarro.ts';
import { VisualCarro } from './visualCarro.ts';
import type { Faixa, Rede } from '../mundo/rede.ts';
import { deslocar, pontoNaLinha } from '../mundo/geo.ts';
import { aleatorio } from '../npc/mente.ts';
import type { Eventos } from '../motor/eventos.ts';
import type { Group } from 'three';
import { Semaforos, type Luz } from './semaforos.ts';
import { encosta, meioAoLongo, relativo, sobreposicao, type Retangulo } from './espaco.ts';
import {
  PERFIL_PADRAO, PASSO_CURVA, curvaturas, decidirPreso, decisaoAmarelo, distanciaMira, distanciaParaDesviar, idm, perfilDe, pessoaAtrapalha,
  podeUltrapassar, suavizarAceleracao, velocidadeCurva, velocidadeParaChegar, volantePurePursuit, type Perfil, type Vindo,
} from './motorista.ts';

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
  /** segundos em que alguém empurra o carro com as mãos: solta o freio e não o prende no lugar */
  empurrado?: number;
  /** foto do carro no começo do passo do trânsito (cada motorista olha os outros por ela) */
  agora?: Instante;
}

/**
 * Onde está, para onde aponta, a que velocidade e se ainda anda, tirado da física uma vez por
 * passo. Cada motorista olha todos os outros: ler da física (Rapier) a cada olhada custava
 * n² chamadas por passo.
 */
export interface Instante { x: number; z: number; rumo: number; v: number; morto: boolean }

export interface Motorista {
  faixa: Faixa;
  proxima: Faixa | undefined;
  s: number;
  /** segundos parado sem motivo (preso, ou travado de frente com outro) */
  parado: number;
  /** segundos que ainda faltam de ré */
  re: number;
  buzinou: number;
  esperandoNo: number;
  /** quanto andou na faixa da última vez que avançou, e há quanto tempo não avança querendo andar */
  marca?: number;
  semAvancar?: number;
  /** a luz do semáforo à frente, da última vez que olhou */
  luz?: Luz;
  /** jeito de dirigir: abaixo de 1 calmo (mais devagar, mais distância), acima de 1 apressado */
  jeito?: number;
  /** quantas vezes deu ré sem conseguir passar do ponto onde trava */
  tentativas?: number;
  /** desistiu de andar (preso de vez): fica freado até o jogador se afastar, aí some */
  desistiu?: boolean;
  /** segundos esperando a vez num cruzamento sem sinal (depois de um tempo, vai) */
  esperaVez?: number;
  /** contornando um carro largado na faixa: quanto (m) desviar para a esquerda, e de quem */
  desvio?: number;
  contorna?: number;
  /** o que mandou parar da última vez (para os testes e a tela de depuração) */
  motivo?: Motivo;
  /** jeito de dirigir deste motorista (sorteado pela semente; ver motorista.ts) */
  perfil?: Perfil;
  /** aceleração que o pé está pedindo agora (m/s²), já suavizada */
  acc?: number;
  /** segundos parado atrás de algo que não anda (carro largado ou quebrado, pessoa parada) */
  bloqueadoHa?: number;
  /** quantas rés curtas já deu para sair de trás desse bloqueio */
  resBloqueio?: number;
  /** decisão tomada no começo do amarelo (não fica mudando de ideia no meio) */
  amarelo?: 'parar' | 'seguir';
  /** segundos esperando o cruzamento esvaziar do outro lado (depois de um tempo, muda de caminho) */
  esperaCheio?: number;
  /** segundos parado depois de desistir (o jogador olhando): passando de um tanto, tenta de novo */
  desistiuHa?: number;
}

export type Motivo = 'livre' | 'carro' | 'pedestre' | 'sinal' | 'cruzamento-cheio' | 'vez' | 'curva' | 'quebrado';

/** visita as pessoas perto de (x, z) com posição e velocidade (m/s) */
export type VisitarPessoas = (x: number, z: number, raio: number, visitar: (px: number, pz: number, vx: number, vz: number) => void) => void;

/** segundos querendo andar sem avançar 1 m na faixa até dar ré (e, depois de 3 vezes, desistir) */
export const TEMPO_PRESO = 6;

/**
 * Parâmetros do IDM do motorista médio (cada motorista do trânsito tem o seu perfil, sorteado:
 * ver perfilDe em motorista.ts). a: aceleração confortável; b: freada confortável; T: tempo de
 * distância do carro da frente (a "regra dos 2 segundos", um pouco menor no Centro); s0: folga
 * mínima parado (para-choque a para-choque).
 */
export const IDM = { a: 1.6, b: 2.6, T: 1.4, s0: 2.2 } as const;

/**
 * Aceleração pedida pelo IDM para quem anda a `v` querendo `v0`, com um obstáculo a `gap` metros
 * (para-choque a para-choque) andando a `vLider`. Versão "mínimo de dois termos" (como no IIDM):
 * longe do obstáculo, só a vontade de chegar em v0; perto, só a distância segura. Assim o carro
 * não fica lerdo à toa na rua livre nem cola no da frente.
 */
export function aceleracaoIdm(v: number, v0: number, gap = Infinity, vLider = 0, T: number = IDM.T, s0: number = IDM.s0): number {
  return idm(v, v0, gap, vLider, { a: IDM.a, b: IDM.b, T, s0 });
}

/** retângulo que o veículo ocupa no chão agora */
export function retanguloDe(c: Carro): Retangulo {
  const p = c.fisica.corpo.translation(), [mx, , mz] = c.fisica.modelo.meio;
  return { x: p.x, z: p.z, rumo: c.fisica.rumo(), mx, mz };
}

/** largura do corredor de olhar pedestres, além da meia largura do carro (m) */
const MARGEM_PEDESTRE = 0.4;
/** de quantos em quantos metros o motorista olha o caminho à procura de gente */
const PASSO_PESSOA = 2;
/** distância máxima (m) que o motorista olha à frente */
const OLHAR_MAX = 45;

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
    if (ia) {
      ia.perfil ??= perfilDe(Math.floor(this.r() * 0x7fffffff));
      ia.jeito ??= ia.perfil.fatorVelocidade;
    }
    const c: Carro = { id: this.seq++, fisica, visual, ia, estacionado: !ia, freando: false };
    this.carros.push(c);
    return c;
  }

  estacionar(x: number, z: number, angulo: number, modelo?: ModeloCarro, cor?: string) { return this.criar(x, z, angulo, null, modelo, cor); }

  // ---------- vaga livre: nada nasce nem estaciona em cima de outro veículo ou de uma parede ----------

  /** as consultas de colisão do Rapier só enxergam o que já passou por um passo da física */
  private consultasProntas = false;
  private prepararConsultas() {
    if (this.consultasProntas) return;
    // um passo de tempo zero atualiza a busca espacial sem mexer em nada
    const dt = this.fisica.timestep;
    this.fisica.timestep = 0; this.fisica.step(); this.fisica.timestep = dt;
    this.consultasProntas = true;
  }

  /**
   * Cabe um `modelo` em (x, z) virado para `angulo`, com `folga` metros em volta? Olha os outros
   * veículos (retângulo contra retângulo) e as coisas fixas do mundo (prédio, poste, banca,
   * parede) numa faixa de altura acima do meio-fio, para o chão e a calçada não contarem.
   */
  livre(x: number, z: number, angulo: number, modelo: ModeloCarro, folga = 0.6): boolean {
    const r: Retangulo = { x, z, rumo: angulo, mx: modelo.meio[0], mz: modelo.meio[2] };
    for (const c of this.carros) if (encosta(r, retanguloDe(c), folga)) return false;
    this.prepararConsultas();
    const R = this.R;
    this.raio ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.raio.origin = { x, y: 4, z };
    const chao = this.fisica.castRay(this.raio, 8, true, undefined, grupos(GRUPO.CARRO, GRUPO.CHAO));
    const y0 = chao ? 4 - chao.timeOfImpact : 0;
    const meiaAltura = Math.min(0.6, modelo.meio[1]);
    let bate = false;
    this.fisica.intersectionsWithShape(
      { x, y: y0 + 0.45 + meiaAltura, z }, { x: 0, y: Math.sin(angulo / 2), z: 0, w: Math.cos(angulo / 2) },
      new R.Cuboid(modelo.meio[0] + folga * 0.5, meiaAltura, modelo.meio[2] + folga * 0.5),
      () => { bate = true; return false; }, undefined, grupos(GRUPO.CARRO, GRUPO.PREDIO | GRUPO.CHAO),
    );
    return !bate;
  }
  private raio: InstanceType<Rapier['Ray']> | undefined;

  /**
   * A vaga livre mais perto de (x, z), junto ao meio-fio (1,2 m para a direita da faixa), até
   * `raio` metros. Serve para pôr um veículo fixo (a viatura) sem cair em cima de outro.
   */
  vagaLivrePerto(faixas: Faixa[], x: number, z: number, modelo: ModeloCarro, raio = 120): { x: number; z: number; angulo: number } | null {
    const vagas: { x: number; z: number; angulo: number; d: number }[] = [];
    for (const f of faixas) for (let s = 2; s < f.comprimento - 2; s += 3) {
      const p = pontoNaLinha(f.pontos, s), d = Math.hypot(p.x - x, p.z - z);
      if (d < raio) vagas.push({ x: p.x + p.dz * 1.2, z: p.z - p.dx * 1.2, angulo: Math.atan2(p.dx, p.dz), d });
    }
    vagas.sort((a, b) => a.d - b.d);
    return vagas.find((v) => this.livre(v.x, v.z, v.angulo, modelo, 0.8)) ?? null;
  }

  // ---------- faixas onde o trânsito não anda ----------

  /** faixas com carros estacionados (a vitrine): o trânsito não entra nelas */
  readonly faixasEstacionamento = new Set<number>();
  /** faixas que passam por dentro de um prédio ou coisa fixa (o mapa tem ruas que entram em prédios) */
  readonly faixasBloqueadas = new Set<number>();
  private bloqueioCalculado = false;
  private proibidasCache = new Set<number>();
  private versaoProibidas = -1;

  /** acha as faixas que atravessam prédio (raios ao longo da faixa, na altura do capô) */
  private calcularBloqueio() {
    if (this.bloqueioCalculado) return;
    this.bloqueioCalculado = true;
    this.prepararConsultas();
    const R = this.R, filtro = grupos(GRUPO.CARRO, GRUPO.PREDIO);
    const raio = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    for (const f of this.rede.faixas) {
      // o centro da faixa e as duas beiras de um carro nela
      for (const d of [0, -0.7, 0.7]) {
        const linha = d ? deslocar(f.pontos, d) : f.pontos;
        let bloqueou = false;
        for (let i = 1; i < linha.length && !bloqueou; i++) {
          const [ax, az] = linha[i - 1], [bx, bz] = linha[i], l = Math.hypot(bx - ax, bz - az);
          if (l < 0.01) continue;
          raio.origin = { x: ax, y: 1, z: az }; raio.dir = { x: (bx - ax) / l, y: 0, z: (bz - az) / l };
          if (this.fisica.castRay(raio, l, true, undefined, filtro)) bloqueou = true;
        }
        if (bloqueou) { this.faixasBloqueadas.add(f.id); break; }
      }
    }
  }

  /**
   * Faixas onde o trânsito não entra: estacionamento, bloqueadas e becos (faixas que só levam a
   * faixas proibidas, fora a borda do mapa). Calculado de novo quando um dos conjuntos muda.
   */
  proibidas(): Set<number> {
    this.calcularBloqueio();
    const versao = this.faixasEstacionamento.size + this.faixasBloqueadas.size * 100003;
    if (versao === this.versaoProibidas) return this.proibidasCache;
    this.versaoProibidas = versao;
    const ok = new Set<number>();
    for (const f of this.rede.faixas) if (!this.faixasEstacionamento.has(f.id) && !this.faixasBloqueadas.has(f.id)) ok.add(f.id);
    // tira os becos até não sobrar nenhum (ponto fixo)
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const id of ok) {
        const f = this.rede.faixas[id];
        if (this.rede.nos[f.para].borda) continue;
        if (!this.rede.saindoDe[f.para].some((g) => ok.has(g.id))) { ok.delete(id); mudou = true; }
      }
    }
    this.proibidasCache = new Set(this.rede.faixas.filter((f) => !ok.has(f.id)).map((f) => f.id));
    return this.proibidasCache;
  }

  /** próxima faixa depois do cruzamento, fugindo das proibidas (e do retorno, se der; e de `evitar`, se der) */
  private proxima(f: Faixa, evitar?: Faixa): Faixa | undefined {
    const no = this.rede.nos[f.para];
    if (no.borda) return undefined;
    const proib = this.proibidas();
    const saidas = this.rede.saindoDe[f.para].filter((g) => !proib.has(g.id));
    const semRetorno = saidas.filter((g) => g.trecho !== f.trecho);
    let lista = semRetorno.length ? semRetorno : saidas;
    if (evitar && lista.length > 1) lista = lista.filter((g) => g !== evitar);
    return lista.length ? lista[Math.floor(this.r() * lista.length)] : undefined;
  }

  /** motorista novo numa faixa */
  private motorista(f: Faixa, s: number): Motorista {
    return { faixa: f, proxima: undefined, s, parado: 0, re: 0, buzinou: 0, esperandoNo: -1 };
  }

  /** cria um carro de IA no começo de uma faixa (de preferência longe do jogador) */
  nascerIa(longeDe: { x: number; z: number }, qualquerLugar = false) {
    const opcoes = qualquerLugar ? this.rede.faixas : this.rede.entradas;
    const proib = this.proibidas();
    for (let t = 0; t < 12; t++) {
      const f = opcoes[Math.floor(this.r() * opcoes.length)];
      if (!f) return;
      if (proib.has(f.id)) continue;
      const s = qualquerLugar ? this.r() * f.comprimento * 0.7 : 2;
      const p = pontoNaLinha(f.pontos, s);
      if (Math.hypot(p.x - longeDe.x, p.z - longeDe.z) < 35) continue;
      const modelo = this.sortear(), ang = Math.atan2(p.dx, p.dz);
      if (!this.livre(p.x, p.z, ang, modelo, 1.5)) continue;
      this.criar(p.x, p.z, ang, this.motorista(f, s), modelo);
      return;
    }
  }

  /** semáforos dos cruzamentos (opcional: sem eles, só a regra de quem chegou primeiro) */
  semaforos: Semaforos | null = null;
  /**
   * Opcional: as pessoas perto de um ponto, com posição e velocidade. Com ela o motorista prevê
   * quem vai entrar na frente (atravessando) e não para por quem só espera na calçada; sem ela,
   * usa só o "tem gente aqui?" de `passo`. Com ela, o jogador a pé (passo sem carroDoJogador)
   * também conta como pessoa.
   */
  pessoas: VisitarPessoas | null = null;
  /**
   * Opcional: de onde a câmera olha (posição e direção no chão). Carro preso de vez, virado ou
   * quebrado só some quando ninguém está vendo; sem `vista`, "vendo" é estar a menos de 30 m do
   * jogador (como antes).
   */
  vista: { x: number; z: number; dx: number; dz: number } | null = null;
  /** chamado quando um motorista buzina (além do evento 'buzina', que as pessoas e o som já ouvem) */
  aoBuzinar: ((c: Carro) => void) | null = null;
  /** quantas buzinadas, ultrapassagens e carros presos que sumiram (para os testes e a depuração) */
  readonly contagem = { buzinas: 0, contornos: 0, sumiuPreso: 0, res: 0 };
  /** carros de IA mais longe que isso do jogador somem (e nascem de novo perto) */
  raioVida = 260;

  private amostras = new Map<number, Float64Array>();

  /** cria um carro de IA numa faixa entre `min` e `max` metros do jogador */
  nascerPerto(jogador: { x: number; z: number }, min = 70, max = 190): boolean {
    const proib = this.proibidas();
    const candidatas: { f: Faixa; s: number }[] = [];
    for (const f of this.rede.faixas) {
      if (proib.has(f.id)) continue;
      // pontos a cada 12 m da faixa, guardados (antes recalculava a linha toda a cada tentativa)
      let a = this.amostras.get(f.id);
      if (!a) {
        const l: number[] = [];
        for (let s = 4; s < f.comprimento - 4; s += 12) { const p = pontoNaLinha(f.pontos, s); l.push(p.x, p.z, s); }
        a = Float64Array.from(l); this.amostras.set(f.id, a);
      }
      for (let i = 0; i < a.length; i += 3) {
        const d = Math.hypot(a[i] - jogador.x, a[i + 1] - jogador.z);
        if (d > min && d < max) { candidatas.push({ f, s: a[i + 2] }); break; }
      }
    }
    for (let t = 0; t < 10 && candidatas.length; t++) {
      const { f, s } = candidatas[Math.floor(this.r() * candidatas.length)];
      const p = pontoNaLinha(f.pontos, s);
      const modelo = this.sortear(), ang = Math.atan2(p.dx, p.dz);
      if (!this.livre(p.x, p.z, ang, modelo, 1.5)) continue;
      this.criar(p.x, p.z, ang, this.motorista(f, s), modelo);
      return true;
    }
    return false;
  }

  remover(c: Carro) {
    c.fisica.remover(this.fisica);
    this.cena.remove(c.visual.raiz);
    c.visual.descartar();
    this.carros.splice(this.carros.indexOf(c), 1);
    for (const [no, o] of this.ocupacaoNo) if (o.carro === c.id) this.ocupacaoNo.delete(no);
  }

  /** quantos pares de veículos foram desgrudados (para os testes e a depuração) */
  desgrudados = 0;

  /**
   * Rede de segurança: se dois veículos acabaram um dentro do outro (empurrão contra a parede,
   * nascimento ruim, teletransporte), separa. Carro de IA longe do jogador some; senão o mais
   * leve (nunca o do jogador) é empurrado para fora, no máximo 12 cm por passo.
   */
  private desgrudar(jogador: { x: number; z: number }, carroDoJogador: Carro | null) {
    const n = this.carros.length;
    // cada retângulo lido da física uma vez (antes eram duas leituras por par, n² por passo)
    const rs = this.carros.map(retanguloDe);
    for (let i = 0; i < n; i++) {
      const a = this.carros[i], ra = rs[i];
      for (let j = i + 1; j < n; j++) {
        const b = this.carros[j], rb = rs[j];
        const lim = Math.hypot(ra.mx, ra.mz) + Math.hypot(rb.mx, rb.mz);
        if (Math.abs(ra.x - rb.x) > lim || Math.abs(ra.z - rb.z) > lim) continue;
        // um por cima do outro (carro que caiu em cima) também é sobreposição; um bem acima, não
        if (Math.abs(a.fisica.corpo.translation().y - b.fisica.corpo.translation().y) > a.fisica.modelo.meio[1] + b.fisica.modelo.meio[1]) continue;
        const o = sobreposicao(ra, rb);
        if (o.prof < 0.12) continue;
        this.desgrudados++;
        const longe = (c: Carro) => c.ia && Math.hypot(c.fisica.corpo.translation().x - jogador.x, c.fisica.corpo.translation().z - jogador.z) > 45;
        if (longe(b)) { this.remover(b); return; }
        if (longe(a)) { this.remover(a); return; }
        // quem se mexe: nunca o do jogador; entre os outros, o mais leve
        const moveB = a === carroDoJogador || (b !== carroDoJogador && b.fisica.modelo.massa <= a.fisica.modelo.massa);
        const c = moveB ? b : a, s = moveB ? 1 : -1, passo = Math.min(0.12, o.prof);
        const t = c.fisica.corpo.translation();
        c.fisica.corpo.setTranslation({ x: t.x + o.nx * s * passo, y: t.y, z: t.z + o.nz * s * passo }, true);
        const rc = moveB ? rb : ra;
        rc.x = t.x + o.nx * s * passo; rc.z = t.z + o.nz * s * passo;
        const v = c.fisica.corpo.linvel();
        c.fisica.corpo.setLinvel({ x: v.x * 0.5, y: v.y, z: v.z * 0.5 }, true);
      }
    }
  }

  /**
   * dirige todos os carros de IA. `pedestres(x,z,raio)` diz se há gente em um ponto (usado
   * quando `pessoas` não foi ligado), `jogador` é a posição de quem joga (para nascer/sumir longe
   * da vista; a pé, com `pessoas` ligado, também é gente que o motorista vê, com vx/vz se tiver).
   */
  passo(dt: number, pedestreNoCaminho: (x: number, z: number, raio: number) => boolean, jogador: { x: number; z: number; vx?: number; vz?: number }, carroDoJogador: Carro | null) {
    // o jogo dá um passo de física a cada quadro: daqui em diante as consultas já estão em dia
    this.consultasProntas = true;
    let iaAtivos = 0;
    for (const c of this.carros) if (c.ia) iaAtivos++;
    // o trânsito acontece perto de quem joga: nasce nas ruas em volta (fora da vista imediata)
    // e some quando fica longe (antes só nascia nas pontas do mapa, a 300 m da praça)
    if (iaAtivos < this.quantidadeIa && this.r() < dt * 1.5) { if (!this.nascerPerto(jogador)) this.nascerIa(jogador); }
    this.semaforos?.passo(dt);
    for (const [no, o] of this.ocupacaoNo) if ((o.t -= dt) <= 0) this.ocupacaoNo.delete(no);
    this.desgrudar(jogador, carroDoJogador);
    this.jogadorAPe = carroDoJogador ? null : jogador;
    for (const c of this.carros) this.fotografar(c);

    for (const c of this.carros.slice()) {
      if (!c.ia) {
        // carro sem motorista: freio puxado (a não ser o do jogador, que é controlado fora)
        if (c !== carroDoJogador && (c.empurrado ?? 0) > 0) {
          // alguém empurrando: ponto morto, sem freio, rola devagar
          c.empurrado! -= dt;
          c.fisica.controlar(0, 0, 0, false, dt); c.freando = false;
        } else if (c !== carroDoJogador) {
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

  /** onde fica o ponto `d` metros à frente de `s` na faixa (seguindo para a próxima, se precisar) */
  private pontoAFrente(m: Motorista, d: number) {
    const s = m.s + d;
    if (s <= m.faixa.comprimento || !m.proxima) return pontoNaLinha(m.faixa.pontos, s);
    return pontoNaLinha(m.proxima.pontos, s - m.faixa.comprimento);
  }

  /** o jogador a pé nesta rodada (null dirigindo): conta como pessoa quando há `pessoas` */
  private jogadorAPe: { x: number; z: number; vx?: number; vz?: number } | null = null;

  /** o jogador enxerga (x, z)? Perto, ou na frente da câmera e não muito longe */
  visivel(x: number, z: number, dJogador: number): boolean {
    const vi = this.vista;
    if (!vi) return dJogador < 30;
    const rx = x - vi.x, rz = z - vi.z, d = Math.hypot(rx, rz);
    if (d < 25) return true;
    if (d > 140) return false;
    const n = Math.hypot(vi.dx, vi.dz) || 1;
    return (rx * vi.dx + rz * vi.dz) / (d * n) > 0.3;
  }

  /** curvatura ao longo de cada faixa, calculada uma vez */
  private curvas = new Map<number, Float32Array>();
  private curvaturasDe(f: Faixa) {
    let k = this.curvas.get(f.id);
    if (!k) { k = curvaturas((s) => pontoNaLinha(f.pontos, s), f.comprimento); this.curvas.set(f.id, k); }
    return k;
  }

  /** espaço (m) do meio da faixa até a beira esquerda da rua: quanto dá para desviar sem subir na calçada */
  private esquerda = new Map<number, number>();
  private espacoEsquerda(f: Faixa): number {
    let e = this.esquerda.get(f.id);
    if (e === undefined) {
      const t = this.rede.trechos[f.trecho], meio = pontoNaLinha(f.pontos, f.comprimento / 2);
      // de que lado do eixo da rua a faixa fica (positivo à direita de quem anda nela)
      let melhor = Infinity, lado = 0;
      for (let i = 1; i < t.pontos.length; i++) {
        const [ax, az] = t.pontos[i - 1], [bx, bz] = t.pontos[i];
        const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
        const u = Math.max(0, Math.min(1, ((meio.x - ax) * vx + (meio.z - az) * vz) / l2));
        const qx = ax + vx * u - meio.x, qz = az + vz * u - meio.z, d = Math.hypot(qx, qz);
        if (d < melhor) { melhor = d; lado = qx * -meio.dz + qz * meio.dx < 0 ? d : -d; }
      }
      e = Math.max(0, lado + t.largura / 2 - 0.4);
      this.esquerda.set(f.id, e);
    }
    return e;
  }

  // caminho à frente do para-choque, para procurar pessoas (reaproveitado entre os carros)
  private caminho = new Float64Array(40 * 5);

  /**
   * Distância (m, do para-choque) até a primeira pessoa que está ou vai estar no caminho, e se
   * ela está parada lá. O caminho tem duas partes: a caixa do carro projetada reto à frente
   * (pega quem está na frente mesmo com o carro torto na faixa, contornando, depois de batida)
   * e a faixa à frente (certa nas curvas), as duas até a distância de parada.
   */
  private pessoaNaFrente(c: Carro, m: Motorista, v: number, rumo: number, alcance: number, pedestre: (x: number, z: number, r: number) => boolean): { gap: number; parada: boolean } {
    const p = c.fisica.corpo.translation(), [mx, , mz] = c.fisica.modelo.meio;
    const meia = mx + MARGEM_PEDESTRE;
    const fx = Math.sin(rumo), fz = Math.cos(rumo);
    const bx = p.x + fx * mz, bz = p.z + fz * mz;
    const cam = this.caminho, desvio = m.desvio ?? 0;
    let n = 0;
    const perto = Math.min(alcance, 7);
    for (let d = 0; d <= perto + 0.01; d += PASSO_PESSOA) {
      cam[n * 5] = bx + fx * d; cam[n * 5 + 1] = bz + fz * d; cam[n * 5 + 2] = fx; cam[n * 5 + 3] = fz; cam[n * 5 + 4] = d; n++;
    }
    const nPerto = n;
    n += amostrarCaminho(m, mz, PASSO_PESSOA, Math.min(40 - n, Math.floor(alcance / PASSO_PESSOA) + 1), cam, n, desvio);
    let gap = Infinity, parada = false;
    const vPasso = Math.max(1.5, Math.abs(v));
    if (!this.pessoas) {
      // sem posições: só "tem gente aqui?", ponto a ponto (o mais perto primeiro): a caixa à
      // frente (índices 0..nPerto-1) e a faixa (nPerto..n-1) andam juntas, metro a metro
      for (let j = 0; nPerto + j < n; j++) {
        if (j < nPerto && pedestre(cam[j * 5], cam[j * 5 + 1], meia)) return { gap: cam[j * 5 + 4], parada: true };
        const i = nPerto + j;
        if (pedestre(cam[i * 5], cam[i * 5 + 1], meia)) return { gap: cam[i * 5 + 4], parada: true };
      }
      return { gap, parada };
    }
    // uma consulta só, que cobre o caminho todo (e quem vem chegando de lado)
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += cam[i * 5]; cz += cam[i * 5 + 1]; }
    cx /= n; cz /= n;
    let r = 0;
    for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(cam[i * 5] - cx, cam[i * 5 + 1] - cz));
    const ver = (px: number, pz: number, vx: number, vz: number) => {
      for (let i = 0; i < n; i++) {
        const k = i * 5, dx = cam[k + 2], dz = cam[k + 3];
        const rx = px - cam[k], rz = pz - cam[k + 1];
        const ao = rx * dx + rz * dz;
        if (ao < -PASSO_PESSOA * 0.5 - (cam[k + 4] === 0 ? 0.6 : 0) || ao > PASSO_PESSOA * 0.5) continue;
        const d = Math.max(0, cam[k + 4] + ao);
        if (d >= gap) continue;
        const lado = rx * -dz + rz * dx, vLado = vx * -dz + vz * dx;
        if (!pessoaAtrapalha(lado, vLado, meia, d / vPasso)) continue;
        gap = d; parada = Math.hypot(vx, vz) < 0.3;
      }
    };
    this.pessoas(cx, cz, r + meia + 3, ver);
    const j = this.jogadorAPe;
    if (j && Math.hypot(j.x - cx, j.z - cz) < r + meia + 3) ver(j.x, j.z, j.vx ?? 0, j.vz ?? 0);
    return { gap, parada };
  }

  /** o carro não anda mais: sem motorista (largado, do jogador), quebrado, virado ou preso de vez */
  private morto(o: Carro): boolean {
    return !o.ia || !!o.ia.desistiu || o.ia.parado > 25 || o.fisica.dano > 0.95 || o.fisica.capotado();
  }

  private fotografar(c: Carro): Instante {
    const p = c.fisica.corpo.translation(), a = (c.agora ??= { x: 0, z: 0, rumo: 0, v: 0, morto: false });
    a.x = p.x; a.z = p.z; a.rumo = c.fisica.rumo(); a.v = c.fisica.velocidade(); a.morto = this.morto(c);
    return a;
  }

  /** a foto deste passo (quem nasceu no meio do passo ainda não tem: tira agora) */
  private olhar(c: Carro): Instante { return c.agora ?? this.fotografar(c); }

  /** nada atrás (até `ate` metros) no caminho de uma ré */
  private atrasLivre(c: Carro, rumo: number, ate: number): boolean {
    const p = c.fisica.corpo.translation(), [mx, , mz] = c.fisica.modelo.meio;
    for (const o of this.carros) {
      if (o === c) continue;
      const q = this.olhar(o), r = relativo({ x: p.x, z: p.z, rumo }, q.x, q.z);
      const om = o.fisica.modelo.meio;
      if (r.frente > 0 || r.frente < -(mz + ate + om[2] + om[0])) continue;
      if (Math.abs(r.lado) > mx + om[0] + 0.6) continue;
      return false;
    }
    return true;
  }

  /** tem gente logo atrás do carro (onde uma ré passaria)? */
  private pessoaAtras(c: Carro, rumo: number, pedestre: (x: number, z: number, r: number) => boolean): boolean {
    const p = c.fisica.corpo.translation(), [mx, , mz] = c.fisica.modelo.meio;
    const fx = Math.sin(rumo), fz = Math.cos(rumo), r = mx + MARGEM_PEDESTRE;
    for (const d of [mz + 0.8, mz + 2.4]) {
      const x = p.x - fx * d, z = p.z - fz * d;
      if (this.pessoas) {
        let achou = false;
        this.pessoas(x, z, r, () => { achou = true; });
        const j = this.jogadorAPe;
        if (achou || (j && Math.hypot(j.x - x, j.z - z) < r)) return true;
      } else if (pedestre(x, z, r)) return true;
    }
    return false;
  }

  /** buzina (evento que as pessoas e o som ouvem, e o aviso `aoBuzinar`) */
  private buzinar(c: Carro, m: Motorista) {
    const p = c.fisica.corpo.translation(), perfil = m.perfil ?? PERFIL_PADRAO;
    m.buzinou = 4 + perfil.educacao * 5 + this.r() * 2;
    this.contagem.buzinas++;
    this.eventos.emitir('buzina', p.x, p.z, 0.35, 18, -1);
    this.aoBuzinar?.(c);
  }

  private dirigir(c: Carro, m: Motorista, dt: number, pedestre: (x: number, z: number, r: number) => boolean, jogador: { x: number; z: number }, carroDoJogador: Carro | null): 'ok' | 'sair' {
    const f = c.fisica;
    const p = f.corpo.translation();
    const v = f.velocidade();
    const rumo = f.rumo();
    const [mx, , mz] = f.modelo.meio;
    const perfil = m.perfil ?? PERFIL_PADRAO;
    const dJogador = Math.hypot(p.x - jogador.x, p.z - jogador.z);

    // avança o parâmetro s na faixa (projeção da posição na linha)
    m.s = projetar(m.faixa.pontos, p.x, p.z, m.s);
    if (m.s > m.faixa.comprimento - 1) {
      m.proxima ??= this.proxima(m.faixa);
      if (!m.proxima) {
        // chegou na ponta do mapa: some se o jogador não estiver vendo de perto
        if (dJogador > 30 || m.s > m.faixa.comprimento + 6) return 'sair';
      } else if (m.s > m.faixa.comprimento + 2 || distLinha(m.proxima.pontos[0], p.x, p.z) < 4) {
        m.faixa = m.proxima; m.proxima = undefined; m.s = projetar(m.faixa.pontos, p.x, p.z, 0); m.marca = undefined; m.tentativas = 0; m.esperaVez = 0;
        m.amarelo = undefined; m.esperaCheio = 0;
      }
    }
    if (dJogador > this.raioVida) return 'sair';
    // virado, quebrado, preso de vez ou travado há muito tempo: freado, até ninguém estar vendo
    if (f.capotado() || f.dano > 0.95 || m.desistiu || m.parado > 25) {
      if (!this.visivel(p.x, p.z, dJogador)) { this.contagem.sumiuPreso++; return 'sair'; }
      f.controlar(0, 0, 1, true, dt); c.freando = true; m.motivo = 'quebrado'; m.acc = 0;
      // preso (não quebrado nem virado) e o jogador olhando: depois de um tempo tenta de novo
      // (quem travava pode ter saído); se continuar preso, desiste de novo e espera mais um pouco
      if (!f.capotado() && f.dano <= 0.95) {
        m.desistiuHa = (m.desistiuHa ?? 0) + dt;
        if (m.desistiuHa > 12) { m.desistiu = false; m.parado = 0; m.tentativas = 0; m.marca = undefined; m.semAvancar = 0; m.desistiuHa = 0; }
      }
      return 'ok';
    }

    // ---------- volante: pure pursuit, mirando à frente (mais longe quanto mais rápido) ----------
    const mira = distanciaMira(v);
    if (m.s + mira > m.faixa.comprimento) m.proxima ??= this.proxima(m.faixa);
    const alvo = this.pontoAFrente(m, mira);
    // contornando um carro largado: mira à esquerda da faixa
    m.desvio = m.desvio ?? 0;
    let alvoX = alvo.x, alvoZ = alvo.z;
    if (m.desvio > 0.05) { alvoX += alvo.dz * m.desvio; alvoZ -= alvo.dx * m.desvio; }
    // o arco sai do eixo de trás (que é o que não esterça)
    const eixo = f.modelo.entreEixos, tx = p.x - Math.sin(rumo) * eixo, tz = p.z - Math.cos(rumo) * eixo;
    const alfa = difAngulo(Math.atan2(alvoX - tx, alvoZ - tz), rumo);
    const roda = volantePurePursuit(alfa, Math.hypot(alvoX - tx, alvoZ - tz), eixo * 2);
    // a física amolece o volante com a velocidade (1 / (1 + 0,045·v)): compensa para a roda virar o pedido
    let direcao = Math.max(-1, Math.min(1, (roda * (1 + Math.abs(v) * 0.045)) / f.modelo.esterco));

    // ---------- o que o pé aguenta: o perfil, limitado pelo veículo (ônibus arranca e freia menos) ----------
    const mod = f.modelo, pesado = mod.massa > 5000;
    const acelMax = ((mod.duasRodas ? 1 : 2) * mod.forcaMotor / mod.massa) * (pesado ? 0.46 : 0.9);
    const param = { a: Math.min(perfil.a, acelMax * 0.8), b: perfil.b * (pesado ? 0.8 : 1), T: perfil.T, s0: perfil.s0 };

    // ---------- velocidade desejada: limite da via (cada um no seu jeito), menor antes de curva ----------
    let v0 = m.faixa.limite * 0.85 * perfil.fatorVelocidade;
    let motivo = 'livre' as Motivo;
    const restante = m.faixa.comprimento - m.s;
    const bCurva = param.b * 0.6, alcanceCurva = (v * v) / (2 * bCurva) + 10;
    // escolhe cedo para onde vai virar: a curva do cruzamento, quem está na rua de saída e quem
    // atravessa nela entram na conta desde longe (não só quando o ponto de mira chega lá)
    if (restante < Math.max(alcanceCurva + 5, 40)) m.proxima ??= this.proxima(m.faixa);
    // dobras da própria faixa
    const k = this.curvaturasDe(m.faixa);
    for (let i = Math.max(0, Math.ceil(m.s / PASSO_CURVA)); i < k.length && i * PASSO_CURVA - m.s < alcanceCurva; i++) {
      if (k[i] < 0.02) continue;
      const vp = velocidadeParaChegar(Math.max(2.2, Math.sqrt(perfil.aLateral / k[i])), i * PASSO_CURVA - m.s - mz, bCurva);
      if (vp < v0) { v0 = vp; motivo = 'curva'; }
    }
    // a virada no cruzamento: quanto mais fechada, mais devagar
    const noFim = this.rede.nos[m.faixa.para];
    if (m.proxima && restante < alcanceCurva + 5) {
      const fim = pontoNaLinha(m.faixa.pontos, m.faixa.comprimento), ini = pontoNaLinha(m.proxima.pontos, 0);
      const curva = difAngulo(Math.atan2(ini.dx, ini.dz), Math.atan2(fim.dx, fim.dz));
      const vp = velocidadeParaChegar(velocidadeCurva(curva, noFim.raio, perfil.aLateral), restante - 2, bCurva);
      if (vp < v0) { v0 = vp; motivo = 'curva'; }
    }
    if (m.desvio > 0.05) v0 = Math.min(v0, 4.5);
    let acc = idm(v, v0, Infinity, 0, param);
    let emergencia = false;
    // atrás de um carro que não anda, para mais longe: sobra espaço para sair de lado e contornar
    const s0Morto = Math.max(param.s0, Math.min(12, distanciaParaDesviar(2 * mx + 0.5, 2 * f.modelo.entreEixos, f.modelo.esterco) * 0.9));

    /** junta um obstáculo: o IDM de cada um, fica o mais exigente */
    const obstaculo = (gap: number, vLider: number, porque: Motivo, s0: number = param.s0) => {
      const a = idm(v, v0, gap, vLider, { ...param, s0 });
      if (a < acc) { acc = a; motivo = porque; }
    };

    // ---------- linha de retenção: sinal, cruzamento cheio, dar a vez ----------
    // para-choque até a linha (1,5 m antes de onde a faixa acaba); passou dela, segue
    const ateLinha = restante - 1.5 - mz;
    const antesDaLinha = ateLinha > -0.5;
    const sinal = this.semaforos?.cruzamentos.get(noFim.id);
    if (sinal && antesDaLinha && restante < 90) {
      const fim = pontoNaLinha(m.faixa.pontos, m.faixa.comprimento);
      const { luz, resta } = this.semaforos!.estado(noFim.id, fim.dx, fim.dz);
      let parar = false;
      if (luz === 'amarelo') {
        // decide uma vez, no começo do amarelo (ou quando chega perto com ele aceso)
        m.amarelo ??= decisaoAmarelo(ateLinha, v, resta, param.b);
        parar = m.amarelo === 'parar';
      } else if (luz === 'vermelho') {
        // quem decidiu seguir no amarelo e não consegue mais parar antes da linha termina de passar
        const naoDa = (v * v) / (2 * 6) > ateLinha + 0.3;
        parar = !(m.amarelo === 'seguir' && naoDa);
      }
      if (luz === 'verde') m.amarelo = undefined;
      if (parar) obstaculo(ateLinha, 0, 'sinal', 0.5);
      m.luz = luz;
    }
    // não entra no cruzamento se do outro lado não tem lugar para o carro inteiro
    if (m.proxima && antesDaLinha && restante < 35 && noFim.grau >= 3) {
      let espaco = Infinity;
      for (const o of this.carros) {
        if (o === c || o.ia?.faixa !== m.proxima) continue;
        if (Math.abs(this.olhar(o).v) > 3) continue;
        espaco = Math.min(espaco, o.ia.s - o.fisica.modelo.meio[2]);
      }
      if (espaco < mz * 2 + param.s0 + 1) {
        obstaculo(ateLinha, 0, 'cruzamento-cheio', 0.6);
        // esperando muito: procura outro caminho (se o cruzamento tiver outra saída)
        if (Math.abs(v) < 0.3) m.esperaCheio = (m.esperaCheio ?? 0) + dt;
        if ((m.esperaCheio ?? 0) > 6 + 6 * perfil.educacao) { m.proxima = this.proxima(m.faixa, m.proxima); m.esperaCheio = 0; }
      }
    }
    // cruzamento sem sinal: quem já está dentro passa; quem vem da direita tem a preferência
    if (!sinal && noFim.grau >= 3 && antesDaLinha && restante < 30) {
      const dNo = Math.hypot(noFim.x - p.x, noFim.z - p.z);
      const fim = pontoNaLinha(m.faixa.pontos, m.faixa.comprimento);
      const meuTempo = restante / Math.max(1.5, v);
      let ceder = false;
      const o = this.ocupacaoNo.get(noFim.id);
      if (o && o.carro !== c.id) ceder = true;
      // o educado espera mais a vez antes de ir assim mesmo
      if (!ceder && (m.esperaVez ?? 0) < 2.5 + 3 * perfil.educacao) {
        for (const k of this.carros) {
          const mk = k.ia;
          if (k === c || !mk || mk.desistiu || mk.faixa.para !== noFim.id || mk.faixa.trecho === m.faixa.trecho) continue;
          const kp = this.olhar(k), resta = mk.faixa.comprimento - mk.s;
          if (resta > 25 || resta < -1) continue;
          // à direita de quem chega: lado positivo no referencial da chegada
          const lado = (kp.x - noFim.x) * -fim.dz + (kp.z - noFim.z) * fim.dx;
          if (lado < 2) continue;
          if (resta / Math.max(1.5, kp.v) < meuTempo + 1.5 + 2 * perfil.educacao) { ceder = true; break; }
        }
      }
      if (ceder) {
        obstaculo(ateLinha, 0, 'vez', 0.6);
        if (Math.abs(v) < 0.5) m.esperaVez = (m.esperaVez ?? 0) + dt;
      } else if (dNo < noFim.raio + 10) {
        // pega o cruzamento para si enquanto atravessa
        this.ocupacaoNo.set(noFim.id, { carro: c.id, t: 2.5 });
      }
    }

    // ---------- carros à frente ----------
    let bloqueio: Carro | null = null, gapBloqueio = Infinity, manobra = false;
    const eu = { x: p.x, z: p.z, rumo };
    for (const o of this.carros) {
      if (o === c) continue;
      const q = this.olhar(o);
      if (Math.abs(q.x - p.x) > OLHAR_MAX + 8 || Math.abs(q.z - p.z) > OLHAR_MAX + 8) continue;
      const om = o.fisica.modelo.meio;
      const vo = q.v;
      // o que estou contornando: só atrapalha se, seguindo reto uns metros no rumo de agora, eu
      // ainda bato nele (o rumo vai virando para a esquerda e, quando passa livre, ele sai da conta)
      if (m.contorna === o.id) {
        const { frente } = relativo(eu, q.x, q.z);
        if (frente <= 0) continue;
        const rO: Retangulo = { x: q.x, z: q.z, rumo: q.rumo, mx: om[0], mz: om[2] };
        const gap = frente - mz - meioAoLongo(rumo, rO);
        const d = Math.min(4, Math.max(0.5, gap + 0.5));
        const varre: Retangulo = { x: p.x + Math.sin(rumo) * d / 2, z: p.z + Math.cos(rumo) * d / 2, rumo, mx: mx + 0.15, mz: mz + d / 2 };
        if (sobreposicao(varre, rO).prof <= 0) continue;
        obstaculo(Math.max(0.05, gap), 0, 'carro', 0.35);
        // ainda apontando para ele: volante todo para a esquerda (o pure pursuit sozinho faz um
        // "S" largo demais para quem está perto)
        if (gap < 8) manobra = true;
        if (gap < gapBloqueio) { gapBloqueio = gap; bloqueio = o; }
        continue;
      }
      // na mesma faixa ou na próxima: a distância pela faixa (certa nas curvas)
      if (o.ia && (o.ia.faixa === m.faixa || (m.proxima && o.ia.faixa === m.proxima))) {
        const sO = o.ia.faixa === m.faixa ? o.ia.s : m.faixa.comprimento + o.ia.s;
        if (sO <= m.s) continue;
        const gap = sO - m.s - mz - om[2];
        if (gap < OLHAR_MAX) obstaculo(gap, vo * Math.cos(difAngulo(q.rumo, rumo)), 'carro', Math.abs(vo) < 0.5 && q.morto ? s0Morto : param.s0);
        if (gap < gapBloqueio) { gapBloqueio = gap; bloqueio = o; }
        continue;
      }
      // os outros (estacionado, o do jogador, quem cruza na frente): no corredor do caminho à
      // frente (a faixa, que faz a curva) ou, bem perto, reto no rumo de agora. Só o rumo enganava
      // na curva: virando, o carro parado no sinal da contramão "ficava na frente" e travava tudo.
      const { frente, lado } = relativo(eu, q.x, q.z);
      if (frente <= 0) continue;
      const rumoO = q.rumo;
      const meio = meioAoLongo(rumo, { x: q.x, z: q.z, rumo: rumoO, mx: om[0], mz: om[2] });
      const gap = frente - mz - meio;
      if (gap > OLHAR_MAX) continue;
      const larguraO = om[0] * Math.abs(Math.cos(rumoO - rumo)) + om[2] * Math.abs(Math.sin(rumoO - rumo));
      const noRumo = gap < 4 && Math.abs(lado) <= mx + larguraO + 0.35;
      let noCaminho = false;
      if (!noRumo) {
        const k = this.pontoAFrente(m, Math.max(0, frente));
        const kx = k.x + (m.desvio > 0.05 ? k.dz * m.desvio : 0), kz = k.z - (m.desvio > 0.05 ? k.dx * m.desvio : 0);
        const rumoK = Math.atan2(k.dx, k.dz);
        const larguraK = om[0] * Math.abs(Math.cos(rumoO - rumoK)) + om[2] * Math.abs(Math.sin(rumoO - rumoK));
        noCaminho = Math.abs((q.x - kx) * -k.dz + (q.z - kz) * k.dx) <= mx + larguraK + 0.35;
      }
      if (!noRumo && !noCaminho) continue;
      const vLider = vo * Math.cos(difAngulo(rumoO, rumo));
      obstaculo(gap, vLider, 'carro', Math.abs(vo) < 0.5 && q.morto && o !== carroDoJogador ? s0Morto : param.s0);
      if (gap < gapBloqueio) { gapBloqueio = gap; bloqueio = o; }
    }

    // ---------- pessoas no caminho (e o jogador a pé) ----------
    const alcancePessoas = Math.max(6, Math.min(32, (v * v) / (2 * param.b) + Math.abs(v) * param.T + 6));
    const pessoa = this.pessoaNaFrente(c, m, v, rumo, alcancePessoas, pedestre);
    if (pessoa.gap < Infinity) {
      obstaculo(pessoa.gap, 0, 'pedestre', 1.5);
      // perto demais para a freada confortável: pisa sem esperar o pé suavizar
      if (pessoa.gap < (v * v) / (2 * param.b) + 3) emergencia = true;
    }

    // ---------- parado atrás de algo que não anda: espera, buzina, contorna, ré, some ----------
    const fotoBloqueio = bloqueio ? this.olhar(bloqueio) : null;
    const vBloqueio = fotoBloqueio ? Math.abs(fotoBloqueio.v) : 0;
    // o carro da frente não anda mais (largado, quebrado, virado, do jogador parado), ou é gente parada na frente
    const bloqueioMorto = !!bloqueio && motivo === 'carro' && vBloqueio < 0.5 && gapBloqueio < 14 && !!fotoBloqueio?.morto;
    const pessoaParada = motivo === 'pedestre' && pessoa.parada && pessoa.gap < 8;
    // o carro do jogador parado na linha esperando o sinal (ou a vez): é fila, não é obstáculo
    const naFila = bloqueio === carroDoJogador && restante - gapBloqueio < 16 && !!sinal && m.luz !== 'verde';
    if (Math.abs(v) < 0.5 && (bloqueioMorto || pessoaParada) && !naFila) m.bloqueadoHa = (m.bloqueadoHa ?? 0) + dt;
    else if (Math.abs(v) > 1.5 || !(bloqueioMorto || pessoaParada)) { m.bloqueadoHa = 0; m.resBloqueio = 0; }
    const visivel = this.visivel(p.x, p.z, dJogador);
    // contornar: só carro (gente parada, espera ela sair ou buzina), com lugar à esquerda e contramão livre
    let podeContornar = false, precisa = 0;
    if (bloqueioMorto && bloqueio && Math.abs(v) < 2 && !naFila && !(m.contorna === bloqueio.id && m.desvio > 0.3)) {
      const q = fotoBloqueio!, { lado } = relativo(eu, q.x, q.z);
      const meiaO = meioAoLongo(rumo + Math.PI / 2, { x: q.x, z: q.z, rumo: q.rumo, mx: bloqueio.fisica.modelo.meio[0], mz: bloqueio.fisica.modelo.meio[2] });
      precisa = mx + meiaO + 0.5 - lado;
      const percurso = gapBloqueio + 2 * (bloqueio.fisica.modelo.meio[2] + mz) + 4;
      podeContornar = precisa < 3.6 && precisa <= this.espacoEsquerda(m.faixa) - mx + 0.3
        && podeUltrapassar(precisa, percurso, 4.5, mx, this.vizinhos(c, rumo, percurso + 60, bloqueio));
      // estacionado com um pedaço na faixa: contorna sem esperar (como quem passa por um carro na vaga)
      if (podeContornar && !bloqueio.ia && bloqueio !== carroDoJogador && precisa < 1.6) { m.contorna = bloqueio.id; m.desvio = Math.max(m.desvio ?? 0, precisa); this.contagem.contornos++; podeContornar = false; }
    }
    if ((m.bloqueadoHa ?? 0) > 0) {
      const acao = decidirPreso({ bloqueadoHa: m.bloqueadoHa ?? 0, paciencia: perfil.paciencia + (pessoaParada ? 2 : 0), podeContornar, res: m.resBloqueio ?? 0, visivel });
      if (acao === 'sumir') { this.contagem.sumiuPreso++; return 'sair'; }
      if (acao === 'contornar' && bloqueio) {
        m.contorna = bloqueio.id; m.desvio = Math.max(m.desvio ?? 0, precisa); this.contagem.contornos++;
        // colado demais para sair de lado: primeiro uma ré (com o volante virado, a frente já aponta para fora)
        const falta = distanciaParaDesviar(precisa, 2 * f.modelo.entreEixos, f.modelo.esterco) - gapBloqueio;
        if (falta > 0.5 && this.atrasLivre(c, rumo, falta + 1)) m.re = Math.min(3, falta / 1.6 + 0.4);
      }
      // ré não adianta para gente parada na frente: aí só buzina e espera
      if (acao === 're' && !pessoaParada && this.atrasLivre(c, rumo, 4)) { m.re = 1.4; m.resBloqueio = (m.resBloqueio ?? 0) + 1; this.contagem.res++; m.contorna = undefined; }
      if ((acao === 'buzinar' || acao === 're' || (acao === 'contornar' && pessoaParada)) && m.buzinou <= 0) this.buzinar(c, m);
    }
    if (m.contorna !== undefined) {
      const k = this.carros.find((o) => o.id === m.contorna);
      const kq = k && this.olhar(k);
      const passou = !k || !kq || relativo(eu, kq.x, kq.z).frente < -(mz + (k?.fisica.modelo.meio[2] ?? 0) + 1);
      if (passou) { m.contorna = undefined; }
    }
    if (m.contorna === undefined && m.desvio > 0) m.desvio = Math.max(0, m.desvio - dt * 0.8);
    if (manobra && m.contorna !== undefined) direcao = 1;
    m.motivo = motivo;

    // ---------- ré (para sair de trás de um bloqueio, ou quando fica preso) ----------
    // ninguém atrás? (gente passando por trás do carro: não dá ré, e a que estava dando para)
    if (m.re > 0 && this.pessoaAtras(c, rumo, pedestre)) m.re = 0;
    if (m.re > 0) {
      m.re -= dt;
      f.controlar(-0.6, -direcao, 0, false, dt);
      c.freando = false; m.acc = 0;
      return 'ok';
    }
    // quer andar (e está pisando) e não anda: preso (bateu numa quina, num poste, noutro carro
    // torto). Esperando gente passar na frente não conta: o pé vai e volta, mas não está preso.
    const querAndar = acc > 0.4 && (m.acc ?? 0) > 0.3 && pessoa.gap > 8;
    // ou travado de frente com outro carro parado que não é a fila normal (os dois esperando o outro)
    const travadoComOutro = motivo === 'carro' && !!bloqueio && vBloqueio < 0.3 && !bloqueioMorto
      && !(bloqueio.ia && (bloqueio.ia.faixa === m.faixa || bloqueio.ia.faixa === m.proxima));
    const travado = Math.abs(v) < 0.4 && (querAndar || travadoComOutro);
    if (travado) m.parado += dt;
    else if (Math.abs(v) > 1) m.parado = 0;
    // não avança na faixa: bate, quica e bate de novo numa quina do mapa. A velocidade sozinha
    // não pega isso, porque o carro nunca fica parado. Conta as tentativas de ré pelo ponto mais
    // longe a que chegou (a ré não zera a conta).
    if (m.marca === undefined || m.s > m.marca + 1) { m.marca = m.s; m.semAvancar = 0; m.tentativas = 0; }
    else if (travado || querAndar) {
      m.semAvancar = (m.semAvancar ?? 0) + dt;
      if (m.semAvancar > (travado ? 4 : TEMPO_PRESO)) {
        m.semAvancar = 0;
        m.tentativas = (m.tentativas ?? 0) + 1;
        if (m.tentativas >= 3) {
          // nada na frente: é coisa fixa no meio da faixa (o mapa tem disso). Ninguém mais usa ela.
          if (!bloqueio || gapBloqueio > 6) this.faixasBloqueadas.add(m.faixa.id);
          if (!visivel) { this.contagem.sumiuPreso++; return 'sair'; }
          m.desistiu = true;
          return 'ok';
        }
        m.re = 1.6;
      }
    }

    // buzina para quem fica travado na frente (carro torto, nó no cruzamento)
    m.buzinou -= dt;
    if (travadoComOutro && m.parado > perfil.paciencia && m.buzinou <= 0) this.buzinar(c, m);

    // ---------- pé: aceleração pedida (suavizada) vira acelerador e freio ----------
    if (acc < -param.b * 1.3) emergencia = true;
    const pe = suavizarAceleracao(m.acc ?? 0, acc, dt, emergencia);
    m.acc = pe;
    const freioMax = pesado ? 5.4 : 10.4;
    let acel = 0, freio = 0;
    if (pe > 0.05) acel = Math.min(1, pe / acelMax + 0.04);
    else if (pe < -0.15) freio = Math.min(1, -pe / freioMax);
    // parado e não é para andar: segura no freio (não fica rolando, nem "anda de lado" na linha)
    if (Math.abs(v) < 0.5 && acc < 0.2) { acel = 0; freio = Math.max(freio, 0.4); }
    f.controlar(acel, direcao, freio, false, dt);
    c.freando = freio > 0.08;
    return 'ok';
  }

  /** os carros perto, no meu referencial, para decidir se dá para ultrapassar (menos `menos`, o que vou contornar) */
  private *vizinhos(c: Carro, rumo: number, ate: number, menos: Carro): Generator<Vindo> {
    const p = c.fisica.corpo.translation();
    for (const o of this.carros) {
      if (o === c || o === menos) continue;
      const q = this.olhar(o);
      if (Math.abs(q.x - p.x) > ate + 10 || Math.abs(q.z - p.z) > ate + 10) continue;
      const r = relativo({ x: p.x, z: p.z, rumo }, q.x, q.z);
      if (r.frente > ate || r.frente < -8) continue;
      const om = o.fisica.modelo.meio;
      yield { frente: r.frente - om[2], lado: r.lado, v: q.v * Math.cos(difAngulo(q.rumo, rumo)), meiaLargura: om[0] };
    }
  }
}

/**
 * Pontos do caminho à frente, de `passo` em `passo` metros a partir de `inicio` metros além de
 * onde o carro está na faixa (seguindo para a próxima faixa quando esta acaba), deslocados
 * `desvio` metros para a esquerda. Escreve (x, z, dx, dz, d) em `saida` a partir do ponto `k0`
 * e devolve quantos escreveu. Anda a linha uma vez só (pontoNaLinha a cada ponto recomeçava do
 * início da faixa).
 */
export function amostrarCaminho(m: Motorista, inicio: number, passo: number, n: number, saida: Float64Array, k0: number, desvio = 0): number {
  let linha = m.faixa.pontos, i = 1, base = 0, feitos = 0;
  let alvo = m.s + inicio;
  const dl = desvio > 0.05 ? desvio : 0;
  while (feitos < n) {
    const a = linha[i - 1], b = linha[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (alvo > base + l && i < linha.length - 1) { base += l; i++; continue; }
    if (alvo > base + l + 0.01 && linha === m.faixa.pontos && m.proxima) {
      // acabou a faixa: segue na próxima
      alvo -= base + l; linha = m.proxima.pontos; i = 1; base = 0; continue;
    }
    if (alvo > base + l + 0.01) break; // fim do caminho (borda do mapa)
    const t = l ? Math.max(0, Math.min(1, (alvo - base) / l)) : 0, dx = (b[0] - a[0]) / (l || 1), dz = (b[1] - a[1]) / (l || 1);
    const k = (k0 + feitos) * 5;
    saida[k] = a[0] + (b[0] - a[0]) * t + dz * dl; saida[k + 1] = a[1] + (b[1] - a[1]) * t - dx * dl;
    saida[k + 2] = dx; saida[k + 3] = dz; saida[k + 4] = feitos * passo;
    feitos++; alvo += passo;
  }
  return feitos;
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
export function estacionarVitrine(
  faixas: Faixa[], x: number, z: number, estacionar: (x: number, z: number, angulo: number, m: ModeloCarro) => void, larguraFaixa?: (f: Faixa) => number,
  /** `livre`: a vaga está livre? (sem ela, confia que a rua está vazia); `modelos`: quem estacionar (padrão: um de cada) */
  opcoes: { livre?: (x: number, z: number, angulo: number, m: ModeloCarro) => boolean; modelos?: ModeloCarro[] } = {},
) {
  const perto = faixas
    .map((f) => ({ f, p: pontoNaLinha(f.pontos, f.comprimento / 2) }))
    // rua estreita não tem onde estacionar: quem passa (o ônibus na curva) raspava nos parados
    .filter(({ f }) => f.comprimento > 25 && (!larguraFaixa || larguraFaixa(f) >= 2.4))
    .sort((a, b) => Math.hypot(a.p.x - x, a.p.z - z) - Math.hypot(b.p.x - x, b.p.z - z));
  // do maior (ônibus) para o menor, para o ônibus pegar uma rua comprida
  const fila = [...(opcoes.modelos ?? MODELOS)].sort((a, b) => b.meio[2] - a.meio[2]);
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
      // vaga ocupada (outro veículo, poste, banca, árvore): anda 1 m e tenta de novo
      if (opcoes.livre && !opcoes.livre(p.x, p.z, Math.atan2(p.dx, p.dz), m)) { s += 1; continue; }
      estacionar(p.x, p.z, Math.atan2(p.dx, p.dz), m);
      postos.push({ x: p.x, z: p.z, angulo: Math.atan2(p.dx, p.dz), faixa: f.id, m });
      usados.add(f.trecho);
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
