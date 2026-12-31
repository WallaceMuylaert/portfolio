// Meta de desempenho: o jogo mede a si mesmo a cada quadro e se ajusta sozinho.
//
// - Medidor: guarda os últimos quadros e diz o tempo típico (p50), o ruim (p95) e os travões
//   (quadros acima de 50 ms). Média de fps engana: 60 fps com um travão por segundo parece ruim.
// - Governador: se o p95 passa da meta por alguns segundos, baixa a qualidade um degrau
//   (resolução, quantidade de gente, corpos moles); se sobra folga por muito tempo, sobe de novo.
//   É o mesmo princípio da "resolução dinâmica" dos consoles: a meta é o tempo do quadro, não a qualidade.
// - A mesma meta vale para a prévia (?medir) e para os testes (simulação sem desenho).
//
// Não depende de navegador: roda igual no Node (testes) e num executável de PC no futuro.

/** metas para um celular simples (ex.: Android de entrada, 4 GB de RAM) */
export const META = {
  /** quadro no p95: 33 ms = 30 fps mesmo nos quadros ruins */
  p95QuadroMs: 33,
  /** simulação (física, pessoas, trânsito) por quadro, em média */
  simulacaoMs: 6,
  /** quadros acima de 50 ms por minuto (travões que a pessoa sente) */
  travoesPorMinuto: 6,
  /** memória do JavaScript em uso */
  memoriaMB: 350,
  /** tudo o que a prévia baixa: código, física, mapa e gente */
  downloadMB: 25,
} as const;

export interface Relatorio {
  amostras: number;
  fps: number;
  p50QuadroMs: number;
  p95QuadroMs: number;
  p99QuadroMs: number;
  travoes: number;
  travoesPorMinuto: number;
  simulacaoMs: number;
  simulacaoP95Ms: number;
  memoriaMB: number | null;
  qualidade: number;
  dentroDaMeta: boolean;
  falhas: string[];
}

const percentil = (ordenado: Float32Array | number[], p: number) => (ordenado.length ? ordenado[Math.min(ordenado.length - 1, Math.floor(ordenado.length * p))] : 0);

export class Medidor {
  private quadros: Float32Array;
  private sims: Float32Array;
  private n = 0;
  private i = 0;
  private tempoTotal = 0;
  private travoesTotal = 0;
  qualidade = 0;

  constructor(janela = 600) {
    this.quadros = new Float32Array(janela);
    this.sims = new Float32Array(janela);
  }

  /** um quadro: quanto durou (ms) e quanto dele foi simulação (ms) */
  quadro(quadroMs: number, simulacaoMs: number) {
    this.quadros[this.i] = quadroMs;
    this.sims[this.i] = simulacaoMs;
    this.i = (this.i + 1) % this.quadros.length;
    this.n = Math.min(this.n + 1, this.quadros.length);
    this.tempoTotal += quadroMs;
    if (quadroMs > 50) this.travoesTotal++;
  }

  /** esquece o que mediu (depois de mudar a qualidade, para medir de novo) */
  zerar() { this.n = 0; this.i = 0; this.tempoTotal = 0; this.travoesTotal = 0; }

  relatorio(memoriaMB: number | null = null): Relatorio {
    const q = Array.from(this.quadros.subarray(0, this.n)).sort((a, b) => a - b);
    const s = Array.from(this.sims.subarray(0, this.n)).sort((a, b) => a - b);
    const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
    const minutos = Math.max(this.tempoTotal / 60000, 1 / 60);
    const r: Relatorio = {
      amostras: this.n,
      fps: q.length ? 1000 / media(q) : 0,
      p50QuadroMs: percentil(q, 0.5),
      p95QuadroMs: percentil(q, 0.95),
      p99QuadroMs: percentil(q, 0.99),
      travoes: this.travoesTotal,
      travoesPorMinuto: this.travoesTotal / minutos,
      simulacaoMs: media(s),
      simulacaoP95Ms: percentil(s, 0.95),
      memoriaMB,
      qualidade: this.qualidade,
      dentroDaMeta: true,
      falhas: [],
    };
    if (r.p95QuadroMs > META.p95QuadroMs) r.falhas.push(`quadro p95 ${r.p95QuadroMs.toFixed(1)} ms (meta ${META.p95QuadroMs})`);
    if (r.simulacaoMs > META.simulacaoMs) r.falhas.push(`simulação ${r.simulacaoMs.toFixed(1)} ms (meta ${META.simulacaoMs})`);
    if (this.tempoTotal > 30000 && r.travoesPorMinuto > META.travoesPorMinuto) r.falhas.push(`${r.travoesPorMinuto.toFixed(0)} travões por minuto (meta ${META.travoesPorMinuto})`);
    if (memoriaMB !== null && memoriaMB > META.memoriaMB) r.falhas.push(`memória ${memoriaMB.toFixed(0)} MB (meta ${META.memoriaMB})`);
    r.dentroDaMeta = r.falhas.length === 0;
    return r;
  }
}

/** um degrau de qualidade: o que o jogo muda quando desce ou sobe */
export interface Degrau { nome: string; resolucao: number; gente: number; bonecos: number }

/** do melhor para o mais leve */
export const DEGRAUS: Degrau[] = [
  { nome: 'alta', resolucao: 1.75, gente: 1, bonecos: 8 },
  { nome: 'média', resolucao: 1.25, gente: 0.8, bonecos: 5 },
  { nome: 'leve', resolucao: 1, gente: 0.6, bonecos: 3 },
  { nome: 'mínima', resolucao: 0.75, gente: 0.4, bonecos: 2 },
];

/**
 * Decide o degrau de qualidade pelo tempo dos quadros. Desce rápido (3 s acima da meta)
 * e sobe devagar (20 s com folga), para não ficar pulando de um para o outro.
 */
export class Governador {
  degrau: number;
  private acima = 0;
  private folga = 0;
  /** chamado quando o degrau muda */
  aoMudar: (d: Degrau, indice: number) => void = () => {};

  private readonly meta: number;
  constructor(inicial = 0, meta: number = META.p95QuadroMs) { this.degrau = inicial; this.meta = meta; }

  /** a cada segundo, com o p95 do último segundo */
  passo(segundos: number, p95Ms: number) {
    if (p95Ms > this.meta) { this.acima += segundos; this.folga = 0; }
    else if (p95Ms < this.meta * 0.6) { this.folga += segundos; this.acima = 0; }
    else { this.acima = 0; this.folga = 0; }
    if (this.acima >= 3 && this.degrau < DEGRAUS.length - 1) { this.degrau++; this.acima = 0; this.aoMudar(DEGRAUS[this.degrau], this.degrau); }
    else if (this.folga >= 20 && this.degrau > 0) { this.degrau--; this.folga = 0; this.aoMudar(DEGRAUS[this.degrau], this.degrau); }
  }
}

/** memória do JavaScript em MB, onde o navegador mostra (Chrome); null nos outros */
export function memoriaJsMB(): number | null {
  const m = (globalThis.performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? m.usedJSHeapSize / 1048576 : null;
}
