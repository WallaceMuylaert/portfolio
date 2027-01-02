// A cabeça do motorista do trânsito, separada do carro e do desenho: só contas, sem Rapier e sem
// Three.js. Cada decisão é uma função pura (entra número, sai número ou escolha), para dar para
// testar uma por uma e trocar uma sem mexer nas outras. O trafego.ts junta tudo num carro.
//
// - jeito de cada motorista (perfil): sorteado por semente, sempre igual para a mesma semente;
//   alimenta o IDM (vontade de velocidade, distância, arrancada, freada) e a paciência;
// - IDM (Intelligent Driver Model): quanto acelerar ou frear para um obstáculo à frente;
// - curva: velocidade de entrada pela aceleração lateral que o motorista aceita;
// - amarelo: para só se dá para parar com conforto (zona de dilema);
// - pessoa no caminho: está ou vai estar no corredor do carro quando ele chegar?
// - ultrapassar carro largado: a contramão está livre pelo tempo da manobra?
// - preso: a escada de quem está parado atrás de algo que não anda (buzina, contorna, ré, some);
// - pé e volante suaves: aceleração com tranco limitado e volante por "pure pursuit".
import { aleatorio } from '../npc/mente.ts';

// ---------------------------------------------------------------- perfil

export interface Perfil {
  /** multiplica o limite da via (abaixo de 1: calmo; acima: apressado) */
  fatorVelocidade: number;
  /** tempo de distância do carro da frente (s) */
  T: number;
  /** aceleração confortável (m/s²) */
  a: number;
  /** freada confortável (m/s²) */
  b: number;
  /** folga parado, para-choque a para-choque (m) */
  s0: number;
  /** 0 a 1: quanto deixa os outros passarem (dá a vez, espera mais antes de buzinar) */
  educacao: number;
  /** segundos parado atrás de algo que não anda antes de buzinar e tentar contornar */
  paciencia: number;
  /** aceleração lateral que aceita numa curva (m/s²): define a velocidade de curva */
  aLateral: number;
}

/** o motorista médio (os números do IDM que o trânsito usava antes de ter perfis) */
export const PERFIL_PADRAO: Readonly<Perfil> = { fatorVelocidade: 1, T: 1.4, a: 1.6, b: 2.6, s0: 2.2, educacao: 0.5, paciencia: 3, aLateral: 2.4 };

/**
 * Perfil de um motorista pela semente. Um traço só ("pressa", 0 a 1) puxa todos os números
 * juntos, com um pouco de sorteio próprio em cada um: quem anda mais rápido também cola mais,
 * arranca mais forte e tem menos paciência. Assim o trânsito não parece uma fila de robôs iguais,
 * mas também não tem um motorista incoerente (lento e colado no da frente).
 */
export function perfilDe(semente: number): Perfil {
  const r = aleatorio((Math.imul(semente | 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0);
  // média de dois sorteios: mais gente no meio, poucos nos extremos
  const pressa = (r() + r()) / 2;
  const mistura = (peso: number) => pressa * peso + r() * (1 - peso);
  return {
    fatorVelocidade: 0.86 + 0.26 * mistura(0.7),
    T: 1.9 - 0.85 * mistura(0.7),
    a: 1.2 + 1.0 * mistura(0.6),
    b: 2.1 + 1.0 * mistura(0.5),
    s0: 2.7 - 0.9 * mistura(0.6),
    educacao: 1 - mistura(0.7),
    paciencia: 5 - 3.4 * mistura(0.7),
    aLateral: 1.9 + 1.1 * mistura(0.6),
  };
}

// ---------------------------------------------------------------- IDM

export interface ParamIdm { a: number; b: number; T: number; s0: number }

/**
 * Aceleração pedida pelo IDM para quem anda a `v` querendo `v0`, com um obstáculo a `gap` metros
 * (para-choque a para-choque) andando a `vLider`. Versão "mínimo de dois termos" (como no IIDM):
 * longe do obstáculo, só a vontade de chegar em v0; perto, só a distância segura. Assim o carro
 * não fica lerdo à toa na rua livre nem cola no da frente.
 */
export function idm(v: number, v0: number, gap: number, vLider: number, p: ParamIdm): number {
  const { a, b, T, s0 } = p;
  const vv = Math.max(0, v);
  // acima da velocidade desejada (antes de uma curva, por exemplo): freia macio, sem pisar fundo
  const livre = v0 < 0.1 ? -b : vv <= v0 ? a * (1 - (vv / v0) ** 4) : -b * Math.min(1.5, (vv - v0) / Math.max(2, v0));
  if (!(gap < Infinity)) return livre;
  const sEstrela = s0 + Math.max(0, vv * T + (vv * (vv - vLider)) / (2 * Math.sqrt(a * b)));
  const interacao = a * (1 - (sEstrela / Math.max(0.05, gap)) ** 2);
  return Math.min(livre, interacao);
}

// ---------------------------------------------------------------- curvas

/**
 * Velocidade para fazer uma curva de `angulo` rad (diferença entre o rumo de chegada e o de
 * saída) num cruzamento de raio `raioNo`, aceitando `aLateral` m/s² para o lado. O raio da
 * curva sai da geometria da esquina: quanto mais fechada, menor o raio (r = (raio + 4) / tan(θ/2)),
 * e v = √(aLateral · r). Quase reto (θ < 0,15 rad): sem limite.
 */
export function velocidadeCurva(angulo: number, raioNo: number, aLateral: number): number {
  const th = Math.min(Math.PI * 0.95, Math.abs(angulo));
  if (th < 0.15) return Infinity;
  const r = Math.max(3, (Math.max(0, raioNo) + 4) / Math.tan(th / 2));
  return Math.max(2.2, Math.sqrt(aLateral * r));
}

/** a maior velocidade agora para ainda chegar a `vAlvo` daqui a `dist` metros freando `b` m/s² */
export function velocidadeParaChegar(vAlvo: number, dist: number, b: number): number {
  return Math.sqrt(vAlvo * vAlvo + 2 * b * Math.max(0, dist));
}

/** de quantos em quantos metros se mede a curvatura ao longo da faixa */
export const PASSO_CURVA = 4;

/**
 * Curvatura (1/m) da linha a cada PASSO_CURVA metros: a mudança de rumo entre 3 m antes e 3 m
 * depois, dividida pelos 6 m. Feito uma vez por faixa (o trafego.ts guarda). A velocidade de
 * curva num ponto é √(aLateral / curvatura).
 */
export function curvaturas(pontoNaLinha: (s: number) => { dx: number; dz: number }, comprimento: number): Float32Array {
  const n = Math.max(1, Math.floor(comprimento / PASSO_CURVA) + 1);
  const k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * PASSO_CURVA;
    const a = pontoNaLinha(Math.max(0, s - 3)), b = pontoNaLinha(Math.min(comprimento, s + 3));
    const d = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
    k[i] = d / Math.max(1, Math.min(comprimento, s + 3) - Math.max(0, s - 3));
  }
  return k;
}

// ---------------------------------------------------------------- sinal amarelo

/**
 * Zona de dilema do amarelo: a `dist` metros da linha, a `v` m/s, com `resta` segundos de
 * amarelo. Para se dá para parar freando no conforto (`b`). Se não dá com conforto, segue, a não
 * ser que não chegue na linha antes do vermelho e ainda dê para parar freando forte (`bMax`):
 * aí freia forte (não entra no cruzamento já no vermelho).
 */
export function decisaoAmarelo(dist: number, v: number, resta: number, b: number, bMax = 6): 'parar' | 'seguir' {
  if (dist < -0.5) return 'seguir'; // já passou da linha: sai do cruzamento
  const vv = Math.max(0, v);
  if ((vv * vv) / (2 * b) <= dist + 0.3) return 'parar';
  const chegaNoAmarelo = vv > 0.5 && dist / vv <= resta + 0.3;
  if (!chegaNoAmarelo && (vv * vv) / (2 * bMax) <= dist + 0.3) return 'parar';
  return 'seguir';
}

// ---------------------------------------------------------------- pessoas

/**
 * Uma pessoa a `lado` metros do meio do corredor do carro (positivo à direita), andando `vLado`
 * m/s para o lado, atrapalha se o carro chega nela em `tChegada` segundos? Atrapalha se está
 * dentro do corredor (meia largura `meia`, já com a margem) e não vai sair dele antes do carro
 * chegar, ou se está vindo para dentro e entra antes (ou logo depois) de o carro passar.
 * Parada na beira, ou se afastando, não atrapalha (o carro não para por quem espera na calçada).
 */
export function pessoaAtrapalha(lado: number, vLado: number, meia: number, tChegada: number): boolean {
  const l = Math.abs(lado), vl = Math.abs(vLado) < 0.15 ? 0 : vLado;
  if (l < meia) {
    if (vl === 0) return true;
    // atravessando: sai pelo lado para onde anda; só libera se sair com folga antes do carro chegar
    const ateSair = (vl > 0 ? meia - lado : meia + lado) / Math.abs(vl);
    return ateSair > tChegada - 1.2;
  }
  if (vl === 0 || lado * vl > 0) return false; // parada fora, ou se afastando
  const ateEntrar = (l - meia) / Math.abs(vl);
  return ateEntrar < Math.min(4, tChegada + 0.8);
}

// ---------------------------------------------------------------- ultrapassar

export interface Vindo {
  /** distância à frente (m, centro a centro) e quanto está para o lado (m, positivo à direita) */
  frente: number;
  lado: number;
  /** velocidade ao longo do meu rumo (m/s; negativa = vindo na minha direção) */
  v: number;
  meiaLargura: number;
}

/**
 * Dá para passar pela esquerda de um obstáculo parado? `desvio`: quanto (m) sair para a
 * esquerda; `percurso`: quantos metros andar desviado (até o obstáculo, ele inteiro e o meu
 * carro inteiro, com folga); `vPassar`: velocidade da manobra. Ninguém pode estar parado no
 * corredor desviado até o fim do percurso, e quem vem na contramão tem de estar longe o
 * bastante para eu terminar antes de ele chegar (com 2 s de folga).
 */
export function podeUltrapassar(desvio: number, percurso: number, vPassar: number, meiaLargura: number, outros: Iterable<Vindo>): boolean {
  const tManobra = percurso / Math.max(1, vPassar) + 2;
  for (const o of outros) {
    if (Math.abs(o.lado + desvio) > meiaLargura + o.meiaLargura + 0.3) continue; // fora do corredor desviado
    if (o.frente < -4) continue; // ficou para trás
    if (o.v >= -0.5) {
      // parado ou no mesmo sentido: só atrapalha se estiver dentro do percurso da manobra
      if (o.frente < percurso + 6 + Math.max(0, vPassar - o.v) * 2) return false;
      continue;
    }
    // vindo de frente: no tempo da manobra ele anda |v|·t; precisa de espaço para os dois
    if (o.frente < percurso + -o.v * tManobra + 8) return false;
  }
  return true;
}

/**
 * Quantos metros à frente um carro precisa para sair `lateral` metros para o lado e voltar a
 * ficar reto (um "S" de dois arcos no raio mínimo, R = entre-eixos / tan(volante máximo)):
 * x = 2R·sen θ, com cos θ = 1 − lateral / 2R. Parado colado atrás de um carro quebrado não dá
 * para contornar: primeiro tem de dar ré até ter esse espaço.
 */
export function distanciaParaDesviar(lateral: number, entreEixos: number, voltaMax: number): number {
  const R = entreEixos / Math.tan(Math.max(0.1, voltaMax));
  const c = 1 - Math.min(2, Math.max(0, lateral) / (2 * R));
  return 2 * R * Math.sin(Math.acos(Math.max(-1, c)));
}

// ---------------------------------------------------------------- preso

export type AcaoPreso = 'esperar' | 'buzinar' | 'contornar' | 're' | 'sumir';

export interface EstadoPreso {
  /** segundos parado atrás de algo que não anda (carro largado, quebrado, pessoa parada) */
  bloqueadoHa: number;
  paciencia: number;
  /** a contramão está livre para contornar agora? */
  podeContornar: boolean;
  /** quantas vezes já deu ré para ganhar ângulo nesse bloqueio */
  res: number;
  /** o jogador está vendo (perto ou na frente da câmera)? */
  visivel: boolean;
}

/**
 * A escada de quem está parado atrás de algo que não sai do lugar, para nunca travar a rua
 * para sempre: espera a paciência, buzina, contorna assim que der, dá uma ré curta para ganhar
 * ângulo se não der (de tempos em tempos, até cinco vezes), e depois de meio minuto some, se ninguém estiver vendo
 * (o trânsito nasce outro longe). Vendo, continua tentando (buzina e contorna quando abrir).
 */
export function decidirPreso(e: EstadoPreso): AcaoPreso {
  if (e.bloqueadoHa < e.paciencia) return 'esperar';
  if (e.podeContornar && e.bloqueadoHa >= e.paciencia + 0.8) return 'contornar';
  if (e.bloqueadoHa >= 30 && !e.visivel) return 'sumir';
  if (e.res < 5 && e.bloqueadoHa >= 10 + e.res * 8) return 're';
  return 'buzinar';
}

// ---------------------------------------------------------------- pé e volante

/**
 * Pé suave: a aceleração pedida vai mudando com tranco limitado, para o carro não ficar pisando e
 * soltando (o IDM muda a cada quadro com o carro da frente). Pisar no acelerador sobe devagar
 * (2,5 m/s³); frear mais forte desce até 9 m/s³; soltar o freio é rápido (14 m/s³), para não
 * ficar parado "segurando" depois que o caminho abriu. Em emergência (alguém na frente perto,
 * freada além da forte) vai direto. Tudo limitado ao que um carro faz (−9 a 4 m/s²).
 */
export function suavizarAceleracao(atual: number, pedida: number, dt: number, emergencia: boolean): number {
  const alvo = Math.max(-9, Math.min(4, pedida));
  if (emergencia) return alvo;
  const d = alvo - atual;
  if (d < 0) return atual + Math.max(-9 * dt, d);
  // soltando o freio: rápido até o zero; dali para cima, devagar
  if (atual < 0) return Math.min(alvo, Math.min(0, atual + 14 * dt) + (atual + 14 * dt > 0 ? Math.min(2.5 * dt, atual + 14 * dt) : 0));
  return atual + Math.min(2.5 * dt, d);
}

/** distância do ponto de mira à frente (m): maior com mais velocidade, para o volante não serpentear */
export function distanciaMira(v: number): number {
  return Math.min(18, 3.5 + 0.6 * Math.abs(v));
}

/**
 * Pure pursuit: ângulo das rodas (rad) para o carro passar pelo ponto de mira, que está a
 * `dist` metros e `alfa` rad do rumo (positivo = esquerda). O arco que liga o carro ao ponto
 * tem curvatura 2·sen(α)/dist; a roda precisa de atan(entre-eixos × curvatura).
 */
export function volantePurePursuit(alfa: number, dist: number, entreEixos: number): number {
  return Math.atan2(2 * entreEixos * Math.sin(alfa), Math.max(0.5, dist));
}
