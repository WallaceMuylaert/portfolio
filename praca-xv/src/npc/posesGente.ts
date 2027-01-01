// Entre dois passos da simulação de pessoas (30 por segundo) a tela desenha mais quadros (60,
// 90, 120 por segundo): cada pessoa é desenhada no ponto certo entre onde estava no passo
// anterior e onde está agora. Fica fora do main.ts para o teste usar exatamente a mesma conta.
//
// Ordem em cada quadro: avancar(dt da tela) → [antesDoPasso(...) e o passo da simulação, se
// for hora] → posicao(...) para desenhar. No quadro do passo o desenho começa da posição de
// antes (alfa 0) e vai chegando na nova; antes o alfa era calculado antes do passo e o desenho
// pulava para a frente e voltava meio passo no quadro seguinte (andava aos trancos).
import { MAX, Posicao } from './populacao.ts';

export class PosesGente {
  private antX = new Float32Array(MAX);
  private antZ = new Float32Array(MAX);
  private desde = 0;
  private dtPasso = 1 / 30;

  /** o tempo da tela passou (chamar uma vez por quadro, antes da simulação) */
  avancar(dtTela: number) { this.desde += dtTela; }

  /** guarda onde cada um está, logo antes de a simulação dar um passo de `dt` segundos */
  antesDoPasso(vivos: readonly number[], dt: number) {
    for (const eid of vivos) { this.antX[eid] = Posicao.x[eid]; this.antZ[eid] = Posicao.z[eid]; }
    this.desde = 0;
    this.dtPasso = dt > 0 ? dt : 1 / 30;
  }

  /** quanto do último passo já foi desenhado (0 = posição de antes, 1 = a de agora) */
  alfa() { return Math.min(1, this.desde / this.dtPasso); }

  /**
   * Onde desenhar a pessoa agora. Pulos grandes (quem acabou de nascer, quem cai como corpo
   * mole, um número reaproveitado) não são interpolados: vai direto para a posição nova.
   */
  posicao(eid: number, saida: { x: number; z: number }) {
    const x = Posicao.x[eid], z = Posicao.z[eid];
    const dx = x - this.antX[eid], dz = z - this.antZ[eid];
    if (dx * dx + dz * dz < 1) { const a = this.alfa(); saida.x = this.antX[eid] + dx * a; saida.z = this.antZ[eid] + dz * a; }
    else { saida.x = x; saida.z = z; }
    return saida;
  }
}
