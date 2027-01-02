// Ruídos do céu e da água (nuvens e ondas), só números: roda no jogo e nos testes.
import { alturaParaNormal, fbm } from './texturasChao.ts';

/** normal de ondas ladrilhável (RGBA, plano = 128,128,255) */
export function mapaOndas(n = 256, semente = 71): Uint8Array<ArrayBuffer> {
  const alt = fbm(n, n, 4, 5, semente);
  // cristas mais finas que os vales, como onda de verdade
  for (let i = 0; i < alt.length; i++) alt[i] = Math.pow(alt[i], 1.6) * 6;
  return alturaParaNormal(alt, n, n, 1);
}

/** densidade de nuvem ladrilhável (0 a 255): poucas manchas grandes com borda esfiapada */
export function mapaNuvens(n = 256, semente = 83): Uint8Array<ArrayBuffer> {
  const f = fbm(n, n, 3, 6, semente);
  const out = new Uint8Array(n * n);
  // estica o contraste (o fbm fica quase todo perto de 0,5): assim o limiar decide quanto do céu tem nuvem
  let lo = 1, hi = 0;
  for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < f.length; i++) out[i] = Math.round(((f[i] - lo) / (hi - lo || 1)) * 255);
  return out;
}

