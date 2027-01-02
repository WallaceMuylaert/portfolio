// Materiais dos veículos: pintura com verniz (clearcoat), vidro escuro que reflete o céu,
// plástico e cromo, pneu com banda de rodagem e aro metálico numa textura pequena feita por
// código (nada baixado), faróis e lanternas acesos. Os materiais são compartilhados entre os
// carros (a pintura por cor); o que muda por carro (batido, freando) troca de material ou
// ganha uma cópia só quando precisa.
import {
  BackSide, BufferAttribute, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, LinearFilter, MeshPhysicalMaterial, MeshStandardMaterial,
  NoColorSpace, RepeatWrapping, SRGBColorSpace, type BufferGeometry,
} from 'three';
import { linear, type Forma } from './formasCarro.ts';

export const vidro = new MeshStandardMaterial({ color: '#0d161c', roughness: 0.04, metalness: 0.6, envMapIntensity: 1.3 });
/** vidro do carro de quem joga: deixa ver o motorista lá dentro (os dois lados: vê-se o vidro do outro lado) */
export const vidroClaro = new MeshStandardMaterial({ color: '#1c2a33', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: DoubleSide });
/** plástico, borracha, placas e frisos: a cor vem de cada vértice */
export const plastico = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0.05 });
export const cromo = new MeshStandardMaterial({ color: '#d4d8de', roughness: 0.16, metalness: 1 });
export const preto = new MeshStandardMaterial({ color: '#202124', roughness: 0.6 });
export const borracha = new MeshStandardMaterial({ color: '#161616', roughness: 0.9 });
export const farol = new MeshStandardMaterial({ color: '#f3f1ea', emissive: '#fff1cc', emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.3 });
export const lanternaApagada = new MeshStandardMaterial({ color: '#6e0b0b', emissive: '#ff2a1a', emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2 });
export const lanternaAcesa = new MeshStandardMaterial({ color: '#8a1010', emissive: '#ff2a1a', emissiveIntensity: 2.5, roughness: 0.15, metalness: 0.2 });
export const forro = new MeshStandardMaterial({ color: '#2b2a2e', roughness: 0.85 });
/** caixa do interior vista por dentro (assoalho e forro das portas do carro de quem joga) */
export const forroDentro = new MeshStandardMaterial({ color: '#242327', roughness: 0.9, side: BackSide });
const sinal = (cor: string, emissivo: string, k: number) => new MeshStandardMaterial({ color: cor, emissive: emissivo, emissiveIntensity: k, roughness: 0.2 });
export const SINAIS: Record<string, MeshStandardMaterial> = {
  sinalBranco: sinal('#f4f1e4', '#fff4d0', 0.8),
  sinalVermelho: sinal('#8c1010', '#ff2418', 1.5),
  sinalAzul: sinal('#102a8c', '#2a5cff', 1.5),
  sinalAmbar: sinal('#1a1408', '#ffb020', 0.9),
};

// ------------------------------------------------------------------ roda (pneu e aro numa textura)

let texRoda: { cor: DataTexture; mr: DataTexture } | null = null;
/**
 * Atlas 32x32 feito por código: colunas do flanco do pneu (com um anel mais claro), banda de
 * rodagem com sulcos em V (repete em volta da roda), aro metálico, fundo escuro do aro e calota.
 * A segunda textura guarda aspereza (verde) e metal (azul) de cada parte.
 */
function texturasRoda() {
  if (texRoda) return texRoda;
  const N = 32, cor = new Uint8Array(new ArrayBuffer(N * N * 4)), mr = new Uint8Array(new ArrayBuffer(N * N * 4));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    let c: [number, number, number], rough: number, metal: number;
    if (x < 8) { const anel = x === 4 || x === 5; c = anel ? [44, 44, 46] : [27, 27, 28]; rough = 0.85; metal = 0; }
    else if (x < 16) {
      // sulcos em V na banda: mais escuros e mais ásperos
      const u = Math.abs(x - 11.5), sulco = ((y + Math.round(u * 1.2)) % 8) < 2 || x === 8 || x === 15;
      c = sulco ? [12, 12, 13] : [30, 30, 31]; rough = sulco ? 1 : 0.9; metal = 0;
    } else if (x < 23) { c = [190, 194, 200]; rough = 0.28; metal = 1; }
    else if (x < 28) { c = [38, 39, 42]; rough = 0.55; metal = 0.6; }
    else { c = [150, 154, 160]; rough = 0.3; metal = 1; }
    cor.set([...c, 255], i);
    mr.set([0, Math.round(rough * 255), Math.round(metal * 255), 255], i);
  }
  const fazer = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new DataTexture(d, N, N);
    t.wrapS = ClampToEdgeWrapping; t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter; t.minFilter = LinearFilter; t.generateMipmaps = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  texRoda = { cor: fazer(cor, true), mr: fazer(mr, false) };
  return texRoda;
}

let matRoda: MeshStandardMaterial | null = null;
/** material único da roda (pneu + aro): uma chamada de desenho por roda */
export function materialRoda() {
  if (matRoda) return matRoda;
  const t = texturasRoda();
  matRoda = new MeshStandardMaterial({ map: t.cor, roughnessMap: t.mr, metalnessMap: t.mr, roughness: 1, metalness: 1 });
  return matRoda;
}

// ------------------------------------------------------------------ pintura por cor

interface Uso<T> { mat: T; usuarios: number }
const pinturas = new Map<string, Uso<MeshPhysicalMaterial>>();

/** sorteio com semente (o mesmo carro sempre sai igual) */
export const sorteio = (semente: number) => {
  let a = semente >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

/** variação pequena da cor de fábrica (em três degraus, para os carros ainda dividirem material) */
export function variarCor(cor: string, rnd: () => number) {
  const c = new Color(cor), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const k = Math.floor(rnd() * 3) - 1;
  c.setHSL(hsl.h, Math.min(1, hsl.s * (1 + k * 0.06)), Math.min(0.97, Math.max(0.03, hsl.l + k * 0.025)));
  return `#${c.getHexString()}`;
}

/** cores claras e vivas ficam com pintura sólida; as outras, metálicas */
const metalDe = (cor: string) => { const hsl = { h: 0, s: 0, l: 0 }; new Color(cor).getHSL(hsl); return hsl.l > 0.62 || (hsl.s > 0.55 && hsl.l > 0.42) ? 0.12 : 0.55; };

let verniz = true;
/**
 * Liga ou desliga o verniz (clearcoat) das pinturas divididas: no gráfico Baixo dá para
 * economizar o segundo reflexo. Vale para as que já existem e para as próximas.
 */
export function definirVerniz(ligado: boolean) {
  if (ligado === verniz) return;
  verniz = ligado;
  for (const { mat } of pinturas.values()) { mat.clearcoat = ligado ? 1 : 0; mat.needsUpdate = true; }
}

/** pintura com verniz, dividida por cor (`cores`: usa as cores de vértice da sujeira) */
export function pegarPintura(cor: string, cores = true): MeshPhysicalMaterial {
  const chave = `${cor}|${cores ? 1 : 0}`;
  let u = pinturas.get(chave);
  if (!u) {
    const metal = metalDe(cor);
    const mat = new MeshPhysicalMaterial({ color: cor, roughness: metal > 0.3 ? 0.34 : 0.42, metalness: metal, clearcoat: verniz ? 1 : 0, clearcoatRoughness: 0.06, vertexColors: cores });
    mat.userData.metalBase = metal;
    pinturas.set(chave, (u = { mat, usuarios: 0 }));
  }
  u.usuarios++;
  return u.mat;
}

/** devolve uma pintura; a última a sair libera a placa de vídeo (o material continua no cache e volta a ser enviado se alguém usar) */
export function soltarPintura(mat: MeshPhysicalMaterial) {
  for (const u of pinturas.values()) {
    if (u.mat !== mat) continue;
    if (--u.usuarios <= 0) { u.usuarios = 0; mat.dispose(); return true; }
    return false;
  }
  return false;
}

/** pintura batida: fosca, sem brilho do verniz (cópia só deste carro) */
export function desgastar(mat: MeshPhysicalMaterial, dano: number) {
  const base = (mat.userData.metalBase as number | undefined) ?? 0.4;
  mat.roughness = (base > 0.3 ? 0.34 : 0.42) + dano * 0.45;
  mat.metalness = base * (1 - dano);
  mat.clearcoat = verniz ? 1 - dano * 0.85 : 0;
  mat.clearcoatRoughness = 0.06 + dano * 0.5;
}

// ------------------------------------------------------------------ sujeira

const BRANCO: [number, number, number] = [1, 1, 1];
const BARRO = linear('#5c5245');
/**
 * Cores de vértice das malhas pintadas: branco (limpo) ou escurecido de barro perto do chão e
 * em volta das rodas (sujo). A cor do vértice multiplica a cor da pintura.
 */
export function corDeSujeira(g: BufferGeometry, f: Forma | null, sujo: number, desloc: readonly [number, number, number] = [0, 0, 0]) {
  const pos = g.getAttribute('position');
  const cor = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let d = 0;
    if (f && sujo > 0) {
      const y = pos.getY(i) + desloc[1], z = pos.getZ(i) + desloc[2], alt = y - f.chao;
      const baixo = Math.min(1, Math.max(0, (0.75 - alt) / 0.55));
      let roda = 0;
      for (const zw of [f.e, -f.e]) { const dist = Math.hypot(z - zw, y - f.yc); roda = Math.max(roda, Math.min(1, Math.max(0, (f.r + 0.5 - dist) / 0.4))); }
      // a traseira suja mais (o pneu joga barro para trás)
      const tras = z < 0 ? 1 : 0.75;
      d = Math.min(1, Math.max(baixo * 0.8, roda * 0.9) * tras) * sujo;
    }
    for (let c = 0; c < 3; c++) cor[i * 3 + c] = BRANCO[c] + (BARRO[c] - BRANCO[c]) * d * 0.8;
  }
  g.setAttribute('color', new BufferAttribute(cor, 3));
  return g;
}
