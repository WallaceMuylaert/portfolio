// A "mente" de cada pessoa: necessidades, traços de personalidade e a escolha da próxima ação.
//
// Usamos IA de utilidade (utility AI): cada ação ganha uma nota de 0 a 1 a partir de curvas
// sobre as necessidades e o que a pessoa percebe em volta, e vence a maior nota.
// Diferente de uma árvore de comportamento fixa, comportamentos novos aparecem sozinhos da
// combinação das curvas, e acrescentar uma ação é só escrever mais uma função de nota.
// Este arquivo não depende de Three.js nem do ECS: dá para testar e ajustar isolado.

export const Acao = {
  Passear: 0,
  IrAoDestino: 1,
  Sentar: 2,
  Conversar: 3,
  Comer: 4,
  PegarBarca: 5,
  IrEmbora: 6,
  Fugir: 7,
  Olhar: 8,
  Ajudar: 9,
} as const;
export type Acao = (typeof Acao)[keyof typeof Acao];
export const TOTAL_ACOES = 10;
export const NOME_ACAO = ['passeando', 'indo a um lugar', 'descansando', 'conversando', 'comendo', 'indo pegar a barca', 'indo embora', 'fugindo', 'olhando', 'ajudando'];

export interface Necessidades {
  /** 1 = descansado, 0 = exausto */
  energia: number;
  /** 0 = satisfeito, 1 = com muita fome */
  fome: number;
  /** vontade de conversar: sobe com o tempo sozinho */
  social: number;
  /** medo do que está acontecendo em volta; cai sozinho */
  medo: number;
  /** curiosidade com algo que chamou atenção */
  curiosidade: number;
}

export interface Tracos {
  sociavel: number;
  coragem: number;
  solidario: number;
  /** pessoas com compromisso (trabalho, barca) andam mais rápido e passeiam menos */
  pressa: number;
}

export interface Percepcao {
  /** hora do dia, 0 a 24 */
  hora: number;
  /** segundos que ainda pretende ficar na praça (negativo = já devia ter ido) */
  restante: number;
  bancoLivre: boolean;
  comidaPerto: boolean;
  /** alguém disponível para conversar perto */
  parceiroPerto: boolean;
  /** pessoa caída perto que ainda não foi socorrida */
  feridoPerto: boolean;
  /** intensidade do evento mais forte percebido (batida, atropelamento, buzina): 0 a 1 */
  perigo: number;
  /** esta pessoa veio para pegar a barca */
  vaiDeBarca: boolean;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** curva em S: sobe rápido perto de `meio` */
const logistica = (v: number, meio: number, inclinacao = 10) => 1 / (1 + Math.exp(-inclinacao * (v - meio)));

export function pontuar(n: Necessidades, t: Tracos, p: Percepcao, saida = new Float32Array(TOTAL_ACOES)): Float32Array {
  const almoco = (p.hora >= 11.5 && p.hora <= 14) || (p.hora >= 18 && p.hora <= 20) ? 1.25 : 0.8;
  const tranquilo = 1 - n.medo;
  saida[Acao.Passear] = 0.22 * (1 - t.pressa) * tranquilo + 0.05;
  saida[Acao.IrAoDestino] = 0.18 + 0.35 * t.pressa * tranquilo;
  saida[Acao.Sentar] = (p.bancoLivre ? 1 : 0.15) * Math.pow(1 - n.energia, 1.6) * tranquilo;
  saida[Acao.Conversar] = p.parceiroPerto ? Math.pow(n.social, 1.4) * (0.4 + 0.6 * t.sociavel) * tranquilo * (1 - 0.6 * t.pressa) : 0;
  saida[Acao.Comer] = (p.comidaPerto ? 1 : 0.3) * Math.pow(n.fome, 2) * almoco * tranquilo;
  saida[Acao.PegarBarca] = p.vaiDeBarca ? 0.25 + 0.75 * logistica(-p.restante, -60, 0.05) : 0;
  saida[Acao.IrEmbora] = p.vaiDeBarca ? 0 : logistica(-p.restante, 0, 0.08);
  // fugir: só um susto de verdade (medo acima de 0,3 e maior que a coragem); susto pequeno vira olhar
  saida[Acao.Fugir] = clamp((n.medo - 0.3 - 0.35 * t.coragem) * 2);
  // olhar: curiosidade com algum medo, mas não demais
  saida[Acao.Olhar] = n.curiosidade * (1 - n.medo * 0.8) * 0.8;
  // ajudar: só quem é solidário e não está apavorado
  saida[Acao.Ajudar] = p.feridoPerto ? t.solidario * (1 - n.medo) * 0.95 : 0;
  // perigo imediato derruba tudo que não é fugir
  if (p.perigo > 0.7) for (let i = 0; i < TOTAL_ACOES; i++) if (i !== Acao.Fugir) saida[i] *= 0.3;
  return saida;
}

/** Escolhe a ação de maior nota, com um bônus para a atual (histerese), para ninguém ficar trocando sem parar. */
export function escolher(notas: Float32Array, atual: number, bonus = 0.08): number {
  let melhor = atual, maior = (notas[atual] ?? 0) + bonus;
  for (let i = 0; i < notas.length; i++) if (notas[i] > maior) { maior = notas[i]; melhor = i; }
  return melhor;
}

/** Necessidades mudando com o tempo, conforme o que a pessoa está fazendo. dt em segundos de jogo. */
export function atualizarNecessidades(n: Necessidades, acao: number, andando: boolean, dt: number) {
  const m = dt / 60; // taxas por minuto
  n.energia = clamp(n.energia + (acao === Acao.Sentar ? 0.12 : andando ? -0.02 : 0.005) * m * 2);
  n.fome = clamp(n.fome + (acao === Acao.Comer ? -0.25 : 0.012) * m * 2);
  n.social = clamp(n.social + (acao === Acao.Conversar ? -0.2 : 0.02) * m * 2);
  n.medo = clamp(n.medo - 0.12 * dt);
  n.curiosidade = clamp(n.curiosidade - 0.05 * dt);
}

/** Reação a um evento percebido: medo e curiosidade crescem com a força e caem com a distância. */
export function perceberEvento(n: Necessidades, t: Tracos, forca: number, distancia: number, raio: number, assusta = 1) {
  if (distancia > raio) return;
  const perto = 1 - distancia / raio;
  n.medo = clamp(n.medo + forca * perto * (1.1 - t.coragem) * assusta);
  n.curiosidade = clamp(n.curiosidade + forca * (0.3 + 0.7 * (1 - perto)) * 0.8);
}

/** Gerador pseudo-aleatório com semente (mulberry32): a mesma semente gera a mesma pessoa. */
export function aleatorio(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
