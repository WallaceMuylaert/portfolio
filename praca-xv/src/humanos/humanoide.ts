// Um humano na cena: malha com esqueleto (SkinnedMesh), mixer de animações e roupa.
// A malha de cada humano reaproveita índices e pesos de pele de todos (só posição, normal e
// cor são próprias), então trocar quem ele representa é barato.
import {
  AnimationMixer, Bone, BufferAttribute, BufferGeometry, Color, Group, LoopOnce, LoopRepeat, Matrix4,
  MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute, type AnimationAction, type AnimationClip,
} from 'three';
import { FORMAS, gerarCorpo, REGIAO } from './corpo.ts';
import { OSSOS, PAI, posicaoLocal } from './esqueleto.ts';
import { criarClipes } from './animacoes.ts';
import { BAIXOS, PELES, SAPATOS, TOPOS, corCabelo, type Aparencia } from './aparencia.ts';
import type { Corpo, FabricaCorpos } from './corpos.ts';
import { PASSADA } from './animacoes.ts';

export interface BaseHumana {
  clipes: AnimationClip[];
  inversas: Matrix4[];
  indice: BufferAttribute;
  ossos: BufferAttribute;
  pesos: BufferAttribute;
  regiao: Uint8Array;
  formas: { posicao: Float32Array; normal: Float32Array }[];
  material: MeshStandardMaterial;
  vertices: number;
}

export function criarOssos(): Bone[] {
  const ossos = OSSOS.map((nome, i) => {
    const b = new Bone();
    b.name = nome;
    b.position.fromArray(posicaoLocal(i));
    return b;
  });
  ossos.forEach((b, i) => { if (PAI[i] >= 0) ossos[PAI[i]].add(b); });
  return ossos;
}

export function criarBaseHumana(): BaseHumana {
  const formas = FORMAS.map((f) => gerarCorpo(f));
  const m0 = formas[0];
  const indice = new BufferAttribute(m0.indice, 1);
  const ossos = new Uint16BufferAttribute(m0.ossos, 4);
  const pesos = new BufferAttribute(m0.pesos, 4);
  const normais = formas.map((m) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(m.posicao, 3));
    g.setIndex(indice);
    g.computeVertexNormals();
    return { posicao: m.posicao, normal: g.getAttribute('normal').array as Float32Array };
  });
  // inversas de ligação: posição de repouso de cada osso no mundo, invertida
  const esq = criarOssos();
  esq[0].updateMatrixWorld(true);
  const inversas = esq.map((b) => b.matrixWorld.clone().invert());
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  return { clipes: criarClipes(), inversas, indice, ossos, pesos, regiao: m0.regiao, formas: normais, material, vertices: m0.posicao.length / 3 };
}

const tmp = new Color();
function corRegiao(r: number, ap: Aparencia, saida: Color) {
  const pele = PELES[ap.pele];
  switch (r) {
    case REGIAO.CABELO: case REGIAO.CABELO_LONGO: return saida.set(ap.careca ? pele : corCabelo(ap.cabelo));
    case REGIAO.SOBRANCELHA: return saida.set(corCabelo(ap.cabelo)).lerp(tmp.set(pele), 0.35).multiplyScalar(0.8);
    case REGIAO.TRONCO: case REGIAO.MANGA: return saida.set(TOPOS[ap.topo]);
    case REGIAO.ANTEBRACO: return saida.set(ap.mangaLonga ? TOPOS[ap.topo] : pele);
    case REGIAO.QUADRIL: case REGIAO.COXA: return saida.set(BAIXOS[ap.baixo]);
    case REGIAO.CANELA: return saida.set(ap.pernaDeFora ? pele : BAIXOS[ap.baixo]);
    case REGIAO.SAPATO: return saida.set(SAPATOS[ap.sapato]);
    case REGIAO.OLHO: return saida.set('#1b1612');
    case REGIAO.BOCA: return saida.set(pele).multiply(tmp.setRGB(0.78, 0.55, 0.52));
    default: return saida.set(pele);
  }
}

export const ANIMACOES_UMA_VEZ = new Set<string>();

export class Humanoide implements Corpo {
  readonly raiz = new Group();
  /** gira o corpo inteiro quando a pessoa cai (o resto do tempo fica reto) */
  readonly corpo = new Group();
  readonly malha: SkinnedMesh;
  readonly mixer: AnimationMixer;
  private acoes = new Map<string, AnimationAction>();
  atual = '';
  private base: BaseHumana;
  private forma = -1;

  constructor(base: BaseHumana) {
    this.base = base;
    const g = new BufferGeometry();
    g.setIndex(base.indice);
    g.setAttribute('position', new BufferAttribute(new Float32Array(base.vertices * 3), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(base.vertices * 3), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(base.vertices * 3), 3));
    g.setAttribute('skinIndex', base.ossos);
    g.setAttribute('skinWeight', base.pesos);
    this.malha = new SkinnedMesh(g, base.material);
    const ossos = criarOssos();
    this.malha.add(ossos[0]);
    this.malha.bind(new Skeleton(ossos, base.inversas), new Matrix4());
    this.malha.castShadow = true;
    this.malha.frustumCulled = false; // o volume muda com a animação; a cena já corta por distância
    this.corpo.add(this.malha);
    this.raiz.add(this.corpo);
    this.mixer = new AnimationMixer(this.malha);
    for (const c of base.clipes) {
      const a = this.mixer.clipAction(c);
      a.setLoop(ANIMACOES_UMA_VEZ.has(c.name) ? LoopOnce : LoopRepeat, Infinity);
      this.acoes.set(c.name, a);
    }
  }

  vestir(ap: Aparencia) {
    const g = this.malha.geometry;
    if (this.forma !== ap.forma) {
      const f = this.base.formas[ap.forma];
      (g.getAttribute('position').array as Float32Array).set(f.posicao);
      (g.getAttribute('normal').array as Float32Array).set(f.normal);
      g.getAttribute('position').needsUpdate = true;
      g.getAttribute('normal').needsUpdate = true;
      g.computeBoundingSphere();
      this.forma = ap.forma;
    }
    const cor = g.getAttribute('color') as BufferAttribute;
    const arr = cor.array as Float32Array;
    const c = new Color();
    const cache = new Map<number, [number, number, number]>();
    for (let i = 0; i < this.base.vertices; i++) {
      const r = this.base.regiao[i];
      let v = cache.get(r);
      if (!v) { corRegiao(r, ap, c); v = [c.r, c.g, c.b]; cache.set(r, v); }
      arr[i * 3] = v[0]; arr[i * 3 + 1] = v[1]; arr[i * 3 + 2] = v[2];
    }
    cor.needsUpdate = true;
    this.raiz.scale.setScalar(ap.escala);
  }

  malhas() { return [{ malha: this.malha, regiao: this.base.regiao }]; }

  /** ritmo pela velocidade real: pernas no mesmo passo do chão */
  andarA(velocidade: number) {
    const p = this.atual === 'andar' ? PASSADA.andar : this.atual === 'correr' ? PASSADA.correr : 0;
    this.ritmo(p && velocidade > 0 ? Math.max(0.5, velocidade / (p * this.raiz.scale.y)) : 1);
  }

  /** troca de animação com mistura suave; `fase` (0 a 1) começa o ciclo num ponto */
  tocar(nome: string, fade = 0.3, fase?: number) {
    if (nome === 'ajudar') nome = 'agachado';
    if (nome === 'tropecar') nome = 'assustado';
    if (nome === 'levantar') nome = 'agachado';
    if (nome === 'sentar') nome = 'sentado';
    if (nome === 'levantar_banco') nome = 'parado';
    if (nome === 'pular') nome = 'correr';
    if (nome === 'dirigir') nome = 'sentado';
    if (nome === this.atual) return;
    const nova = this.acoes.get(nome);
    if (!nova) return;
    const velha = this.acoes.get(this.atual);
    // sem a animação de antes (corpo reaproveitado) ou num corte seco: nada fica tocando por baixo
    if (!velha || fade <= 0) this.mixer.stopAllAction();
    nova.reset();
    if (fase !== undefined) nova.time = fase * nova.getClip().duration;
    nova.play();
    if (velha && fade > 0) velha.crossFadeTo(nova, fade, false);
    else if (velha) velha.stop();
    this.atual = nome;
  }

  /** acerta o ritmo da animação (ex.: andar mais rápido = pernas mais rápidas) */
  ritmo(v: number) {
    const a = this.acoes.get(this.atual);
    if (a) a.timeScale = v;
  }

  fase(): number {
    const a = this.acoes.get(this.atual);
    return a ? (a.time / a.getClip().duration) % 1 : 0;
  }

  atualizar(dt: number) { this.mixer.update(dt); }
}

/** fábrica do corpo gerado por código (reserva, quando o modelo 3D não carrega) */
export function fabricaProcedural(): FabricaCorpos {
  const base = criarBaseHumana();
  return { criar: () => new Humanoide(base), quedaAnimada: false, alturaCabeca: 1.95 };
}
