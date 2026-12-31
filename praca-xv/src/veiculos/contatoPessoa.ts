// Carro em movimento contra uma pessoa a pé (o jogador): o controle de personagem impede o
// jogador de entrar no carro, mas não empurra o jogador quando é o CARRO que vem para cima.
// Aqui: se o retângulo do carro (um pouco maior) pega o jogador, devagar empurra para fora;
// rápido e vindo na direção dele, derruba (com o impulso do carro).

export interface PoseCarro { x: number; z: number; rumo: number; mx: number; mz: number; vx: number; vz: number }

export type Contato =
  | { tipo: 'nada' }
  | { tipo: 'empurra'; dx: number; dz: number }
  | { tipo: 'derruba'; vx: number; vz: number };

/** velocidade (m/s) do carro a partir da qual o encontro derruba quem está a pé */
export const DERRUBA_A = 3;

export function contatoComCarro(px: number, pz: number, raio: number, c: PoseCarro): Contato {
  const fx = Math.sin(c.rumo), fz = Math.cos(c.rumo); // frente do carro
  const lx = Math.cos(c.rumo), lz = -Math.sin(c.rumo); // lado (esquerda)
  const rx = px - c.x, rz = pz - c.z;
  const ao = rx * lx + rz * lz, af = rx * fx + rz * fz;
  const sobraLado = c.mx + raio - Math.abs(ao), sobraFrente = c.mz + raio - Math.abs(af);
  if (sobraLado <= 0 || sobraFrente <= 0) return { tipo: 'nada' };
  const v = Math.hypot(c.vx, c.vz);
  // a velocidade do carro na direção do jogador (o carro vindo para cima dele)
  const d = Math.hypot(rx, rz) || 1;
  const vindo = (c.vx * rx + c.vz * rz) / d;
  if (v >= DERRUBA_A && vindo > 1) return { tipo: 'derruba', vx: c.vx * 0.9 + (rx / d) * 1.5, vz: c.vz * 0.9 + (rz / d) * 1.5 };
  // empurra para fora pelo lado mais perto da borda
  if (sobraLado < sobraFrente) { const s = Math.sign(ao) || 1; return { tipo: 'empurra', dx: lx * s * (sobraLado + 0.02), dz: lz * s * (sobraLado + 0.02) }; }
  const s = Math.sign(af) || 1;
  return { tipo: 'empurra', dx: fx * s * (sobraFrente + 0.02), dz: fz * s * (sobraFrente + 0.02) };
}
