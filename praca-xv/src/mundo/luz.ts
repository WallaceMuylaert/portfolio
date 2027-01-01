// Luz do sol, sem placa de vídeo: para onde o sol aponta em cada hora, a cor dele e onde fica
// a "câmera" da sombra. Só contas; quem desenha (main.ts) copia os números para as luzes.
//
// Sombra estável: o mapa de sombra acompanha o jogador. Se ele anda 3 cm, o mapa anda 3 cm e cada
// pixel da sombra cai num lugar um pouco diferente do chão: a borda das sombras "ferve" (tremula).
// A saída é mover o mapa só em passos de um pixel dele (texel snapping) e girar o sol em passos
// pequenos: entre um passo e outro a sombra fica parada como deve.
import { Color, Vector3 } from 'three';

export interface Sol {
  /** direção do chão para o sol (unitária) */
  direcao: Vector3;
  /** altura do sol: seno do ângulo sobre o horizonte (−1 a 1) */
  altura: number;
}

/** passo do giro do sol, em graus: a sombra só se mexe quando o sol anda isto */
export const PASSO_SOL_GRAUS = 0.25;

/** sol da hora (6 h nasce no leste, 18 h se põe no oeste), girando em passos pequenos */
export function solDaHora(hora: number, saida = new Vector3()): Sol {
  const passo = (PASSO_SOL_GRAUS * Math.PI) / 180;
  const ang = Math.round((((hora - 6) / 12) * Math.PI) / passo) * passo;
  const altura = Math.sin(ang);
  // a mesma conta de antes (x leste-oeste, y altura, z um pouco para o sul), agora normalizada
  saida.set(Math.cos(ang) * 120, Math.max(8, altura * 160), 60).normalize();
  return { direcao: saida, altura };
}

const CORES = { meioDia: new Color('#fff1da'), tarde: new Color('#ffb070'), baixo: new Color('#ff7a40') };

/** cor do sol: branco quente ao meio-dia, laranja perto do horizonte */
export function corDoSol(altura: number, saida = new Color()): Color {
  const a = Math.max(0, altura);
  if (a > 0.45) return saida.copy(CORES.meioDia);
  if (a > 0.15) return saida.copy(CORES.tarde).lerp(CORES.meioDia, (a - 0.15) / 0.3);
  return saida.copy(CORES.baixo).lerp(CORES.tarde, a / 0.15);
}

/**
 * Onde pôr o alvo da luz do sol para a sombra não tremer: o centro desejado (o jogador, um pouco
 * à frente da câmera) é levado ao múltiplo de pixel do mapa mais próximo, medido nos eixos da
 * própria luz. `meiaLargura` é metade do lado da área coberta (m); `tamanho`, o lado do mapa (px).
 */
export function alvoDaSombra(centro: Vector3, direcaoSol: Vector3, meiaLargura: number, tamanho: number, saida = new Vector3()): Vector3 {
  const f = direcaoSol;
  const direita = _d.set(0, 1, 0).cross(f);
  if (direita.lengthSq() < 1e-8) direita.set(1, 0, 0); else direita.normalize();
  const cima = _c.copy(f).cross(direita).normalize();
  const texel = (2 * meiaLargura) / tamanho;
  const a = Math.round(centro.dot(direita) / texel) * texel;
  const b = Math.round(centro.dot(cima) / texel) * texel;
  const c = centro.dot(f);
  return saida.copy(direita).multiplyScalar(a).addScaledVector(cima, b).addScaledVector(f, c);
}
const _d = new Vector3(), _c = new Vector3();

/** eixos da luz (para os testes e para quem quiser medir em pixels do mapa) */
export function eixosDaLuz(direcaoSol: Vector3): { direita: Vector3; cima: Vector3 } {
  const direita = new Vector3(0, 1, 0).cross(direcaoSol);
  if (direita.lengthSq() < 1e-8) direita.set(1, 0, 0); else direita.normalize();
  return { direita, cima: direcaoSol.clone().cross(direita).normalize() };
}
