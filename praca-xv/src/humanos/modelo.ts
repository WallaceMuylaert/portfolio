// Corpo a partir do modelo 3D: manequim da Quaternius (CC0) com esqueleto de 53 ossos e
// animações de captura de movimento (andar, correr, sentar, cair...). Cada pessoa é um clone
// com esqueleto próprio; a malha é compartilhada, só a cor (pele, roupa, sapato) é de cada um.
// O cabelo é gerado aqui, encaixado no formato da cabeça do modelo e preso ao osso da cabeça.
import {
  AnimationMixer, BufferAttribute, BufferGeometry, Color, Group, LoopOnce, LoopRepeat, MeshStandardMaterial, SkinnedMesh, Vector3,
  type AnimationAction, type AnimationClip, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import { REGIAO } from './corpo.ts';
import { BAIXOS, PELES, SAPATOS, TOPOS, corCabelo, type Aparencia } from './aparencia.ts';
import type { Corpo, FabricaCorpos } from './corpos.ts';

/** animação lógica → clipe do modelo, e a velocidade (m/s) em que o clipe não "patina" */
const CLIPES: Record<string, [string, number?]> = {
  parado: ['Idle_Loop'], andar: ['Walk_Loop', 1.15], correr: ['Jog_Fwd_Loop', 3.0], disparar: ['Sprint_Loop', 4.8],
  sentado: ['Sitting_Idle_Loop'], conversar: ['Idle_Talking_Loop'], acenar: ['Interact'], assustado: ['Crouch_Idle_Loop'],
  caido: ['Death01'], agachado: ['Crouch_Idle_Loop'], ajudar: ['Fixing_Kneeling'], comer: ['Interact'], olhar: ['Idle_Loop'],
  pular: ['Jump_Loop'], dirigir: ['Driving_Loop'], tropecar: ['Hit_Chest'],
};
const UMA_VEZ = new Set(['Death01', 'Hit_Chest']);

function regiaoDoOsso(nome: string): number {
  if (/head|neck/.test(nome)) return REGIAO.PELE;
  if (/hand|f_|thumb/.test(nome)) return REGIAO.MAO;
  if (/forearm/.test(nome)) return REGIAO.ANTEBRACO;
  if (/upper_arm|shoulder/.test(nome)) return REGIAO.MANGA;
  if (/spine/.test(nome)) return REGIAO.TRONCO;
  if (/thigh/.test(nome)) return REGIAO.COXA;
  if (/shin/.test(nome)) return REGIAO.CANELA;
  if (/foot|toe/.test(nome)) return REGIAO.SAPATO;
  return REGIAO.QUADRIL;
}

interface Base {
  cena: Object3D;
  clipes: Map<string, AnimationClip>;
  material: MeshStandardMaterial;
  /** por malha do modelo: região de cada vértice */
  regioes: Uint8Array[];
  cabelo: { curto: BufferGeometry; longo: BufferGeometry };
}

export async function carregarModeloHumano(url: string): Promise<FabricaCorpos> {
  return montarFabrica(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url));
}

/** monta a fábrica a partir do glTF já lido (separado para os testes rodarem sem rede) */
export function montarFabrica(gltf: { scene: Group; animations: AnimationClip[] }): FabricaCorpos {
  const cena = gltf.scene;
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  const regioes: Uint8Array[] = [];
  let cabeca: SkinnedMesh | undefined;
  cena.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const ossos = m.skeleton.bones.map((b) => b.name);
    const idx = m.geometry.getAttribute('skinIndex'), peso = m.geometry.getAttribute('skinWeight');
    const r = new Uint8Array(idx.count);
    for (let i = 0; i < idx.count; i++) {
      let melhor = 0, maior = -1;
      for (let k = 0; k < 4; k++) { const w = peso.getComponent(i, k); if (w > maior) { maior = w; melhor = idx.getComponent(i, k); } }
      r[i] = regiaoDoOsso(ossos[melhor] ?? '');
    }
    regioes.push(r);
    cabeca ??= m;
  });
  const base: Base = { cena, clipes: new Map(gltf.animations.map((c) => [c.name, c])), material, regioes, cabelo: gerarCabelo(cabeca!) };
  return {
    criar: () => new HumanoModelo(base),
    quedaAnimada: true,
    alturaCabeca: 1.95,
  };
}

/**
 * Cabelo: uma casca de elipsoide ajustada aos vértices da cabeça (na pose de ligação),
 * recortada pela linha do cabelo (alta na testa, baixa na nuca). Preso 100% ao osso da cabeça.
 */
function gerarCabelo(m: SkinnedMesh): { curto: BufferGeometry; longo: BufferGeometry } {
  const ossos = m.skeleton.bones;
  const iCabeca = ossos.findIndex((b) => b.name === 'DEF-head');
  const iPescoco = ossos.findIndex((b) => b.name === 'DEF-neck');
  const iPeito = ossos.findIndex((b) => b.name === 'DEF-spine003');
  const pos = m.geometry.getAttribute('position'), idx = m.geometry.getAttribute('skinIndex'), peso = m.geometry.getAttribute('skinWeight');
  const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity), v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    let ok = false;
    for (let k = 0; k < 4; k++) if (idx.getComponent(i, k) === iCabeca && peso.getComponent(i, k) > 0.9) ok = true;
    if (!ok) continue;
    v.fromBufferAttribute(pos, i);
    min.min(v); max.max(v);
  }
  const c = min.clone().add(max).multiplyScalar(0.5), r = max.clone().sub(min).multiplyScalar(0.5);
  // a cabeça do manequim começa no queixo: o centro do crânio fica um pouco acima do meio
  const cy = c.y + r.y * 0.12, ry = r.y * 0.9;
  const casca = (comprido: boolean) => {
    const P: number[] = [], I: number[] = [], J: number[] = [], W: number[] = [];
    const LAT = 12, LON = 18;
    const ponto = (x: number, y: number, z: number, juntas: [number, number][]) => {
      P.push(x, y, z);
      const s = juntas.reduce((a, [, w]) => a + w, 0);
      for (let k = 0; k < 4; k++) { J.push(juntas[k]?.[0] ?? 0); W.push(juntas[k] ? juntas[k][1] / s : 0); }
    };
    for (let i = 0; i <= LAT; i++) {
      const phi = (i / LAT) * Math.PI * 0.62; // do topo até um pouco abaixo do meio
      for (let j = 0; j < LON; j++) {
        const th = (j / LON) * Math.PI * 2;
        const frente = Math.cos(th); // +z é a frente do modelo
        let x = Math.sin(phi) * Math.sin(th) * r.x * 1.1, z = c.z + Math.sin(phi) * frente * r.z * 1.1, y = cy + Math.cos(phi) * ry * 1.06;
        // linha do cabelo: na testa para em cy + 0.2 ry; atrás desce até a nuca (mais ainda se é comprido)
        const limite = frente > 0 ? cy + ry * (0.25 - 0.1 * (1 - frente)) : cy - ry * (comprido ? 0.55 : 0.4) * -frente + ry * 0.1 * (1 + frente);
        if (y < limite) { y = limite; x *= 0.97; z = c.z + (z - c.z) * 0.97; }
        ponto(c.x + x, y, z, [[iCabeca, 1]]);
      }
    }
    for (let i = 0; i < LAT; i++) for (let j = 0; j < LON; j++) {
      const a = i * LON + j, b = i * LON + ((j + 1) % LON), d = (i + 1) * LON + j, e = (i + 1) * LON + ((j + 1) % LON);
      I.push(a, d, b, b, d, e);
    }
    if (comprido) {
      // caimento atrás até os ombros
      const ini = P.length / 3, ANEIS = 6, SEG = 10;
      for (let k = 0; k <= ANEIS; k++) {
        const t = k / ANEIS;
        const y = cy - ry * 0.2 - t * ry * 2.4, z = c.z - r.z * (0.85 + t * 0.15), lx = r.x * (1.05 - t * 0.15), lz = r.z * (0.4 - t * 0.2);
        const juntas: [number, number][] = t < 0.3 ? [[iCabeca, 1]] : t < 0.7 ? [[iCabeca, 0.5], [iPescoco, 0.5]] : [[iPescoco, 0.5], [iPeito, 0.5]];
        for (let s = 0; s < SEG; s++) { const a = (s / SEG) * Math.PI * 2; ponto(c.x + Math.sin(a) * lx, y, z + Math.cos(a) * lz, juntas); }
      }
      for (let k = 0; k < ANEIS; k++) for (let s = 0; s < SEG; s++) {
        const a = ini + k * SEG + s, b = ini + k * SEG + ((s + 1) % SEG), d = a + SEG, e = b + SEG;
        I.push(a, d, b, b, d, e);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(J), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(W), 4));
    g.setAttribute('color', new BufferAttribute(new Float32Array(P.length), 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };
  return { curto: casca(false), longo: casca(true) };
}

const cor = new Color();
function corDaRegiao(r: number, ap: Aparencia): Color {
  const pele = PELES[ap.pele];
  switch (r) {
    case REGIAO.TRONCO: case REGIAO.MANGA: return cor.set(TOPOS[ap.topo]);
    case REGIAO.ANTEBRACO: return cor.set(ap.mangaLonga ? TOPOS[ap.topo] : pele);
    case REGIAO.QUADRIL: case REGIAO.COXA: return cor.set(BAIXOS[ap.baixo]);
    case REGIAO.CANELA: return cor.set(ap.pernaDeFora ? pele : BAIXOS[ap.baixo]);
    case REGIAO.SAPATO: return cor.set(SAPATOS[ap.sapato]);
    default: return cor.set(pele);
  }
}

class HumanoModelo implements Corpo {
  readonly raiz = new Group();
  readonly corpo = new Group();
  atual = '';
  private mixer: AnimationMixer;
  private acoes = new Map<string, AnimationAction>();
  private corpos: SkinnedMesh[] = [];
  private cabelo: SkinnedMesh;
  private base: Base;
  private velocidade = 0;

  constructor(base: Base) {
    this.base = base;
    const clone = clonarEsqueleto(base.cena);
    clone.traverse((o) => {
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      // geometria própria só para a cor; posições, normais e pesos são compartilhados
      const g = new BufferGeometry();
      for (const [nome, attr] of Object.entries(m.geometry.attributes)) if (nome !== 'uv1' && nome !== 'color') g.setAttribute(nome, attr);
      g.setIndex(m.geometry.getIndex());
      g.setAttribute('color', new BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count * 3), 3));
      g.boundingSphere = m.geometry.boundingSphere;
      m.geometry = g;
      m.material = base.material;
      m.castShadow = true;
      m.frustumCulled = false;
      this.corpos.push(m);
    });
    const ref = this.corpos[0];
    this.cabelo = new SkinnedMesh(base.cabelo.curto.clone(), base.material);
    this.cabelo.bind(ref.skeleton, ref.bindMatrix);
    this.cabelo.castShadow = true;
    this.cabelo.frustumCulled = false;
    ref.parent!.add(this.cabelo);
    this.corpo.add(clone);
    this.raiz.add(this.corpo);
    this.mixer = new AnimationMixer(clone);
  }

  malhas() { return this.corpos.map((malha, i) => ({ malha, regiao: this.base.regioes[i] })); }

  vestir(ap: Aparencia) {
    this.corpos.forEach((m, i) => {
      const regiao = this.base.regioes[i];
      const attr = m.geometry.getAttribute('color') as BufferAttribute;
      const arr = attr.array as Float32Array;
      const cache = new Map<number, [number, number, number]>();
      for (let k = 0; k < regiao.length; k++) {
        let c = cache.get(regiao[k]);
        if (!c) { const x = corDaRegiao(regiao[k], ap); c = [x.r, x.g, x.b]; cache.set(regiao[k], c); }
        arr[k * 3] = c[0]; arr[k * 3 + 1] = c[1]; arr[k * 3 + 2] = c[2];
      }
      attr.needsUpdate = true;
    });
    // cabelo: comprido ou curto, cor própria; careca esconde
    const fonte = ap.forma % 2 === 1 ? this.base.cabelo.longo : this.base.cabelo.curto;
    if (this.cabelo.geometry.getAttribute('position').count !== fonte.getAttribute('position').count) {
      this.cabelo.geometry.dispose();
      this.cabelo.geometry = fonte.clone();
    }
    const cc = this.cabelo.geometry.getAttribute('color') as BufferAttribute;
    cor.set(corCabelo(ap.cabelo));
    for (let k = 0; k < cc.count; k++) cc.setXYZ(k, cor.r, cor.g, cor.b);
    cc.needsUpdate = true;
    this.cabelo.visible = !ap.careca;
    // o manequim tem 1,83 m; mulheres um pouco mais estreitas; porte varia a largura
    const feminino = ap.forma >= 6;
    const porte = [0.92, 1, 1.1][Math.floor((ap.forma % 6) / 2)];
    const alt = ap.escala * 0.95;
    this.raiz.scale.set(alt * porte * (feminino ? 0.92 : 1), alt, alt * porte * (feminino ? 0.95 : 1));
  }

  private acao(nome: string): AnimationAction | undefined {
    let a = this.acoes.get(nome);
    if (!a) {
      const clip = this.base.clipes.get(CLIPES[nome]?.[0] ?? '');
      if (!clip) return undefined;
      a = this.mixer.clipAction(clip);
      if (UMA_VEZ.has(clip.name)) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(LoopRepeat, Infinity);
      this.acoes.set(nome, a);
    }
    return a;
  }

  tocar(nome: string, fade = 0.3, fase?: number) {
    // correndo muito rápido usa a animação de disparada
    if (nome === 'correr' && this.velocidade > 4.3) nome = 'disparar';
    if (nome === this.atual) return;
    const nova = this.acao(nome);
    if (!nova) return;
    const velha = this.acoes.get(this.atual);
    nova.reset();
    nova.timeScale = 1;
    if (fase !== undefined && nova.loop !== LoopOnce) nova.time = fase * nova.getClip().duration;
    nova.play();
    if (velha && fade > 0) velha.crossFadeTo(nova, fade, false);
    else velha?.stop();
    this.atual = nome;
  }

  andarA(velocidade: number) {
    this.velocidade = velocidade;
    const a = this.acoes.get(this.atual);
    const passada = CLIPES[this.atual]?.[1];
    if (!a) return;
    a.timeScale = passada && velocidade > 0 ? Math.max(0.5, Math.min(1.8, velocidade / (passada * this.raiz.scale.y))) : 1;
  }

  atualizar(dt: number) { this.mixer.update(dt); }
}
