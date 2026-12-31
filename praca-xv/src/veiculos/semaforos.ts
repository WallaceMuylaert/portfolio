// Semáforos nos cruzamentos: cada cruzamento tem dois grupos de direção (as faixas que chegam
// mais ou menos alinhadas com o eixo principal, e as que cruzam). Um grupo fica verde enquanto
// o outro espera; entre os dois há amarelo e um instante todo vermelho. Pedestre atravessa
// junto com o verde da direção em que anda (ou no todo vermelho). Só números: o desenho fica
// em visualSemaforos.ts.
import type { Rede } from '../mundo/rede.ts';
import { pontoNaLinha } from '../mundo/geo.ts';

export type Luz = 'verde' | 'amarelo' | 'vermelho';

export const TEMPOS = { verde: 15, amarelo: 3, todoVermelho: 1.5 };
export const CICLO = 2 * (TEMPOS.verde + TEMPOS.amarelo + TEMPOS.todoVermelho);

export interface Cruzamento {
  no: number;
  x: number;
  z: number;
  raio: number;
  /** ângulo do eixo principal (mod π) */
  eixo: number;
  /** defasagem no ciclo (cruzamentos vizinhos não abrem todos juntos) */
  fase: number;
  /** faixas que chegam: onde termina, direção e grupo */
  chegadas: { faixa: number; x: number; z: number; dx: number; dz: number; grupo: 0 | 1 }[];
}

export class Semaforos {
  readonly cruzamentos = new Map<number, Cruzamento>();
  t = 0;

  constructor(rede: Rede) {
    const chegam = new Map<number, Cruzamento['chegadas']>();
    for (const f of rede.faixas) {
      const fim = pontoNaLinha(f.pontos, f.comprimento);
      const lista = chegam.get(f.para) ?? [];
      lista.push({ faixa: f.id, x: fim.x, z: fim.z, dx: fim.dx, dz: fim.dz, grupo: 0 });
      chegam.set(f.para, lista);
    }
    for (const no of rede.nos) {
      const ch = chegam.get(no.id);
      if (no.borda || no.grau < 3 || !ch || ch.length < 2) continue;
      const eixo = Math.atan2(ch[0].dx, ch[0].dz);
      for (const c of ch) c.grupo = Math.abs(Math.cos(Math.atan2(c.dx, c.dz) - eixo)) >= Math.SQRT1_2 ? 0 : 1;
      if (!ch.some((c) => c.grupo === 1)) continue; // tudo na mesma direção: não precisa de sinal
      this.cruzamentos.set(no.id, { no: no.id, x: no.x, z: no.z, raio: no.raio, eixo, fase: (no.id * 7.3) % CICLO, chegadas: ch });
    }
  }

  passo(dt: number) { this.t += dt; }

  /** luz do grupo (0 ou 1) num cruzamento, e quanto falta para ela mudar */
  luzGrupo(c: Cruzamento, grupo: 0 | 1): { luz: Luz; resta: number } {
    const meio = CICLO / 2;
    let t = (this.t + c.fase) % CICLO;
    if (grupo === 1) t = (t + meio) % CICLO;
    if (t < TEMPOS.verde) return { luz: 'verde', resta: TEMPOS.verde - t };
    if (t < TEMPOS.verde + TEMPOS.amarelo) return { luz: 'amarelo', resta: TEMPOS.verde + TEMPOS.amarelo - t };
    return { luz: 'vermelho', resta: CICLO - t };
  }

  grupoDe(c: Cruzamento, dx: number, dz: number): 0 | 1 {
    return Math.abs(Math.cos(Math.atan2(dx, dz) - c.eixo)) >= Math.SQRT1_2 ? 0 : 1;
  }

  /** luz para quem chega ao nó `no` andando na direção (dx, dz); sem semáforo, verde */
  luz(no: number, dx: number, dz: number): Luz {
    const c = this.cruzamentos.get(no);
    return c ? this.luzGrupo(c, this.grupoDe(c, dx, dz)).luz : 'verde';
  }

  /** os dois grupos vermelhos ao mesmo tempo (o cruzamento está limpo) */
  todoVermelho(c: Cruzamento) { return this.luzGrupo(c, 0).luz === 'vermelho' && this.luzGrupo(c, 1).luz === 'vermelho'; }

  private perto(x: number, z: number, raio: number) {
    let melhor: Cruzamento | null = null, dm = raio;
    for (const c of this.cruzamentos.values()) {
      const d = Math.hypot(c.x - x, c.z - z) - c.raio;
      if (d < dm) { dm = d; melhor = c; }
    }
    return melhor;
  }

  /**
   * Pedestre em (x, z) quer atravessar indo na direção (dx, dz): pode se não há cruzamento com
   * sinal perto, se os carros da mesma direção dele estão no verde (com tempo para atravessar),
   * ou se está tudo vermelho.
   */
  pedestrePode(x: number, z: number, dx: number, dz: number): boolean {
    const c = this.perto(x, z, 14);
    if (!c) return true;
    if (this.todoVermelho(c)) return true;
    const { luz, resta } = this.luzGrupo(c, this.grupoDe(c, dx, dz));
    return luz === 'verde' && resta > 5;
  }

  /**
   * Motorista a `distLinha` metros da faixa de retenção, a `v` m/s, vendo a luz `luz`:
   * para no vermelho; no amarelo para só se dá para parar com folga (senão passa).
   */
  static deveParar(luz: Luz, distLinha: number, v: number): boolean {
    if (luz === 'verde' || distLinha < -0.5) return false;
    if (luz === 'vermelho') return true;
    const frenagem = (v * v) / (2 * 3.5);
    return distLinha > frenagem;
  }
}
