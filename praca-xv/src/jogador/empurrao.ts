// Empurrar com as mãos: escolhe o que está na frente do jogador (pessoa ou veículo parado),
// decide a força e conta o tempo do gesto. Só lógica; main.ts aplica nos corpos e desenha.

export interface Alvo { tipo: 'pessoa' | 'veiculo'; id: number; x: number; z: number; massa?: number }

export const EMPURRAO = {
  alcance: 1.9,
  /** meio ângulo do cone à frente (radianos): 80 graus para cada lado; o jogador vira para o alvo */
  cone: (80 * Math.PI) / 180,
  /** duração do gesto e espera até o próximo */
  gesto: 0.6,
  espera: 0.8,
  /** velocidade do empurrão em quem leva: parado tropeça, correndo derruba */
  parado: 4.2,
  correndo: 5.6,
  /** impulso das mãos num veículo (N·s): bicicleta voa, carro mal mexe */
  impulso: 260,
  deltaVMax: 2.5,
  /** segurando o botão encostado num veículo: força das mãos (N) e velocidade máxima de quem empurra (m/s) */
  forcaContinua: 2200,
  velEmpurrando: 1.6,
} as const;

/** força que as mãos conseguem pôr num veículo parado ou devagar: some se ele já anda mais rápido que um passo */
export function forcaEmpurrando(velVeiculo: number): number {
  const v = Math.max(0, velVeiculo);
  return v >= EMPURRAO.velEmpurrando ? 0 : EMPURRAO.forcaContinua * (1 - v / EMPURRAO.velEmpurrando);
}

/** o mais perto dentro do alcance e do cone à frente (`rumo` como o do jogador: frente = (sin, cos)) */
export function alvoDoEmpurrao(x: number, z: number, rumo: number, candidatos: Iterable<Alvo>): Alvo | null {
  const fx = Math.sin(rumo), fz = Math.cos(rumo), cosCone = Math.cos(EMPURRAO.cone);
  let melhor: Alvo | null = null, dm = Infinity;
  for (const c of candidatos) {
    const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
    if (d > EMPURRAO.alcance || d < 1e-3) continue;
    if ((dx * fx + dz * fz) / d < cosCone) continue;
    if (d < dm) { dm = d; melhor = c; }
  }
  return melhor;
}

/** velocidade que o empurrão passa para uma pessoa, conforme o jogador vinha */
export const forcaNaPessoa = (velJogador: number) => (velJogador > 3 ? EMPURRAO.correndo : EMPURRAO.parado);

/** quanto um veículo desta massa ganha de velocidade com as mãos */
export const deltaVNoVeiculo = (massa: number) => Math.min(EMPURRAO.deltaVMax, EMPURRAO.impulso / Math.max(1, massa));

/** relógio do gesto: `pedir()` só vale fora da espera; `peso` é quanto os braços estão esticados (0 a 1) */
export class Gesto {
  private t = Infinity;
  pedir() { if (this.t < EMPURRAO.espera) return false; this.t = 0; return true; }
  passo(dt: number) { this.t += dt; }
  get peso() { const k = this.t / EMPURRAO.gesto; return k >= 1 ? 0 : Math.sin(Math.PI * k); }
  /** true no instante do contato (quando os braços chegam na frente) */
  contato(dt: number) { const meio = EMPURRAO.gesto * 0.4; return this.t >= meio && this.t - dt < meio; }
  /** o gesto está acontecendo (a animação de empurrar toca) */
  get ativo() { return this.t < EMPURRAO.gesto; }
}
