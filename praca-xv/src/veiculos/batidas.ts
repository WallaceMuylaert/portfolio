// Quando um carro bateu de verdade. A força de contato sozinha engana: um carro parado
// encostado no meio-fio, num banco ou noutro carro gera força o tempo todo (o próprio peso),
// e isso virava "batida" a cada passo, com barulho e gente fugindo do nada.
// Aqui a batida é a mudança brusca de velocidade num passo, que só um impacto produz.
import type { Carro } from './trafego.ts';

/** `dvx, dvz`: para onde o carro foi jogado (a pancada veio do lado oposto) */
export interface Batida { carro: Carro; forca: number; dvx: number; dvz: number }

/** variação de velocidade (m/s) num passo a partir da qual conta como batida; frear forte dá ~0,15 */
export const DV_BATIDA = 1.2;
/** abaixo desta velocidade (m/s, ~11 km/h) é raspão: manobra, ré, encostar no meio-fio */
export const V_MIN_BATIDA = 3;

export class DetectorBatidas {
  private antes = new Map<Carro, [number, number, number]>();

  /** guarda a velocidade de cada carro antes do passo da física */
  marcar(carros: Carro[]) {
    for (const c of carros) { const v = c.fisica.corpo.linvel(); this.antes.set(c, [v.x, v.y, v.z]); }
  }

  /** depois do passo: um carro que estava em contato mudou de velocidade de repente? */
  avaliar(carro: Carro): Batida | null {
    const a = this.antes.get(carro);
    if (!a) return null;
    const v = carro.fisica.corpo.linvel();
    const dv = Math.hypot(v.x - a[0], (v.y - a[1]) * 0.5, v.z - a[2]);
    if (dv < DV_BATIDA || Math.hypot(a[0], a[2]) < V_MIN_BATIDA) return null;
    // marca para não contar duas vezes o mesmo impacto no mesmo passo
    this.antes.set(carro, [v.x, v.y, v.z]);
    return { carro, forca: Math.min(1, dv / 10), dvx: v.x - a[0], dvz: v.z - a[2] };
  }
}
