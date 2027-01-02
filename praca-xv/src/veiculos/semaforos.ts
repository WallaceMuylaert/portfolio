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
  chegadas: { faixa: number; x: number; z: number; dx: number; dz: number; grupo: 0 | 1; poste?: { x: number; z: number } }[];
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
    const comSinal: { x: number; z: number }[] = [];
    for (const no of rede.nos) {
      const ch = chegam.get(no.id);
      if (no.borda || no.grau < 3 || !ch || ch.length < 2) continue;
      // cruzamento de verdade: pelo menos duas ruas chegando com quarteirão (trechos de 20 m ou
      // mais); os nós curtinhos do mapa (entrada de garagem, canteiro, pista que se divide)
      // enchiam a rua de sinal sem lugar certo
      const ruas = new Set(ch.filter((c) => rede.faixas[c.faixa].comprimento >= 20).map((c) => rede.faixas[c.faixa].trecho));
      if (ruas.size < 2) continue;
      // dois cruzamentos colados (a mesma esquina partida em dois nós): fica um sinal só
      if (comSinal.some((o) => Math.hypot(o.x - no.x, o.z - no.z) < 25)) continue;
      const eixo = Math.atan2(ch[0].dx, ch[0].dz);
      for (const c of ch) c.grupo = Math.abs(Math.cos(Math.atan2(c.dx, c.dz) - eixo)) >= Math.SQRT1_2 ? 0 : 1;
      if (!ch.some((c) => c.grupo === 1)) continue; // tudo na mesma direção: não precisa de sinal
      // um poste por rua que chega, na calçada à direita de quem chega (na beira da rua inteira,
      // não da faixa: antes ficava 3,4 m ao lado da faixa, no meio das avenidas largas)
      const postes = new Set<number>();
      for (const c of ch) {
        const f = rede.faixas[c.faixa], t = rede.trechos[f.trecho];
        if (postes.has(t.id)) continue;
        postes.add(t.id);
        const a = t.pontos[0], b = t.pontos[t.pontos.length - 1];
        const [px, pz] = Math.hypot(a[0] - c.x, a[1] - c.z) < Math.hypot(b[0] - c.x, b[1] - c.z) ? a : b;
        const meia = t.largura / 2 + 0.9;
        c.poste = { x: px - c.dz * meia - c.dx * 0.8, z: pz + c.dx * meia - c.dz * 0.8 };
      }
      comSinal.push({ x: no.x, z: no.z });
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

  /** luz e quanto falta para ela mudar (s), para quem chega ao nó `no` na direção (dx, dz); sem semáforo, verde sem fim */
  estado(no: number, dx: number, dz: number): { luz: Luz; resta: number } {
    const c = this.cruzamentos.get(no);
    return c ? this.luzGrupo(c, this.grupoDe(c, dx, dz)) : { luz: 'verde', resta: Infinity };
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
   * para no vermelho; no amarelo para só se dá para parar com folga (senão passa). `b`: freada
   * que o motorista aceita (m/s²). O trânsito usa decisaoAmarelo (motorista.ts), que também
   * olha quanto falta de amarelo.
   */
  static deveParar(luz: Luz, distLinha: number, v: number, b = 3.5): boolean {
    if (luz === 'verde' || distLinha < -0.5) return false;
    if (luz === 'vermelho') return true;
    const frenagem = (v * v) / (2 * b);
    return distLinha > frenagem;
  }
}
