// Como cada pessoa se veste e se parece: sorteado a partir de uma semente, então
// a mesma pessoa volta igual. Tons de pele variados, como numa praça do Rio.
import { FORMAS } from './corpo.ts';

export interface Aparencia {
  forma: number;
  escala: number;
  pele: number;
  cabelo: number;
  topo: number;
  baixo: number;
  sapato: number;
  mangaLonga: boolean;
  pernaDeFora: boolean;
  careca: boolean;
  idade: number;
}

export const PELES = ['#f3cfb3', '#e5b48f', '#d19a72', '#b27a55', '#94603f', '#744630', '#56331f', '#3f2416'];
export const CABELOS = ['#140e0b', '#24170f', '#3b2616', '#5c3d22', '#8a6338', '#b8925a', '#2a2a2a'];
export const GRISALHOS = ['#9a9a9a', '#c4c4c4', '#e3e3e3'];
export const TOPOS = ['#f4f4f2', '#1e1e22', '#2f4f8f', '#b23a3a', '#e3c34a', '#3d7a56', '#7a4f9e', '#e07a3f', '#6fa8d8', '#d8a1b8', '#8c8c8c', '#20586b', '#f0e2c4', '#5c2e2e'];
export const BAIXOS = ['#2b3d5e', '#3c5a85', '#1d1d20', '#4a4a4e', '#c9b38b', '#6d5a3f', '#2f3a2f', '#8a2f3d', '#e8e4dc'];
export const SAPATOS = ['#141414', '#f2f2f2', '#5a3a22', '#2a2f45', '#8a8a8a'];

export function sortearAparencia(r: () => number): Aparencia {
  const feminino = r() < 0.5;
  const porte = r() < 0.3 ? 0 : r() < 0.75 ? 1 : 2;
  const cabeloLongo = feminino ? r() < 0.75 : r() < 0.08;
  const forma = FORMAS.findIndex((f) => f.feminino === feminino && f.porte === porte && f.cabeloLongo === cabeloLongo);
  const idade = Math.round(16 + Math.pow(r(), 1.3) * 64);
  const escala = (feminino ? 0.935 : 1) * (0.93 + r() * 0.13) * (idade > 70 ? 0.97 : 1);
  return {
    forma,
    escala,
    pele: Math.floor(r() * PELES.length),
    cabelo: idade > 58 && r() < 0.7 ? CABELOS.length + Math.floor(r() * GRISALHOS.length) : Math.floor(r() * CABELOS.length),
    topo: Math.floor(r() * TOPOS.length),
    baixo: Math.floor(r() * BAIXOS.length),
    sapato: Math.floor(r() * SAPATOS.length),
    mangaLonga: r() < 0.25,
    pernaDeFora: r() < (feminino ? 0.35 : 0.3),
    careca: !feminino && (idade > 40 ? r() < 0.3 : r() < 0.06),
    idade,
  };
}

export const corCabelo = (i: number) => (i < CABELOS.length ? CABELOS[i] : GRISALHOS[i - CABELOS.length]);
