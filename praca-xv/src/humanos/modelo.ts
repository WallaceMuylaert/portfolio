// Gente de verdade: corpos da Quaternius (Universal Base Characters, CC0) com rosto, olhos,
// sobrancelhas, cabelos e barba, animados pelas bibliotecas de animação da mesma autora
// (Universal Animation Library 1 e 2, CC0), que usam o mesmo esqueleto de 65 ossos.
//
// Cada pessoa é um clone com esqueleto próprio. A malha e a textura (pele, rosto) são
// compartilhadas; a roupa é pintada por cima, por vértice: cada vértice guarda uma cor e uma
// "máscara" (0 = mostra a pele da textura, 1 = mostra a cor da roupa); o atributo "tom" tinge a
// pele no tom da pessoa. A placa de vídeo mistura as duas (material feito em TSL no main.ts).
import type { PartesVivas } from './vida.ts';
import {
  AnimationMixer, BufferAttribute, Color, Group, LoopOnce, LoopRepeat, MeshStandardMaterial, SkinnedMesh,
  type AnimationAction, type Bone, type AnimationClip, type Material, type Object3D, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as clonarEsqueleto } from 'three/addons/utils/SkeletonUtils.js';
import { REGIAO } from './corpo.ts';
import { BAIXOS, PELES, SAPATOS, TOPOS, corCabelo, type Aparencia } from './aparencia.ts';
import type { Corpo, FabricaCorpos } from './corpos.ts';

/** animação lógica → [clipe, passada em m/s do clipe (para acertar o pé com o chão), toca uma vez] */
const CLIPES: Record<string, [string, number?, boolean?]> = {
  parado: ['Idle_Loop'], andar: ['Walk_Loop', 1.25], correr: ['Jog_Fwd_Loop', 3.2], disparar: ['Sprint_Loop', 5.2],
  sentado: ['Sitting_Idle_Loop'], conversar: ['Idle_Talking_Loop'], acenar: ['Yes'], assustado: ['Crouch_Idle_Loop'],
  caido: ['Hit_Knockback', 0, true], agachado: ['Crouch_Idle_Loop'], ajudar: ['Fixing_Kneeling'], comer: ['Consume'],
  olhar: ['Idle_FoldArms_Loop'], pular: ['Jump_Loop'], dirigir: ['Driving_Loop'], tropecar: ['Hit_Chest', 0, true],
  levantar: ['LayToIdle', 0, true], sentar: ['Sitting_Enter', 0, true], levantar_banco: ['Sitting_Exit', 0, true], telefone: ['Idle_TalkingPhone_Loop'], empurrar: ['Push_Loop'], negar: ['Idle_No_Loop'], dancar: ['Dance_Loop'],
};

/** região do corpo pelo osso que mais puxa o vértice (esqueleto no padrão da Quaternius) */
function regiaoDoOsso(nome: string): number {
  if (/^(Head|neck)/.test(nome)) return REGIAO.PELE;
  if (/^(hand|index|middle|ring|pinky|thumb)/.test(nome)) return REGIAO.MAO;
  if (/^lowerarm/.test(nome)) return REGIAO.ANTEBRACO;
  if (/^upperarm/.test(nome)) return REGIAO.MANGA;
  if (/^(spine|clavicle)/.test(nome)) return REGIAO.TRONCO;
  if (/^thigh/.test(nome)) return REGIAO.COXA;
  if (/^calf/.test(nome)) return REGIAO.CANELA;
  if (/^(foot|ball)/.test(nome)) return REGIAO.SAPATO;
  return REGIAO.QUADRIL;
}

/** tom médio de pele da textura original (medido no rosto): a pele de cada pessoa é a textura vezes (tom / este) */
const PELE_BASE = new Color('#a47552');

export interface CenaGltf { scene: Group; animations: AnimationClip[] }
export interface ArquivosHumanos {
  homem: CenaGltf; mulher: CenaGltf;
  cabelos: Record<string, CenaGltf>;
  animacoes: AnimationClip[];
}
export interface OpcoesHumanos {
  /** material do corpo: pele da textura e roupa pelas cores dos vértices (veja o comentário no topo) */
  materialCorpo?: (mapa: Texture | null) => Material;
}

const CABELOS_HOMEM = ['Hair_SimpleParted', 'Hair_Buzzed'];
const CABELOS_MULHER = ['Hair_Long', 'Hair_Buns'];

export async function carregarHumanos(base: string, opcoes: OpcoesHumanos = {}): Promise<FabricaCorpos> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const ler = (n: string) => loader.loadAsync(`${base}${n}.glb`) as Promise<CenaGltf>;
  const nomesCabelos = [...CABELOS_HOMEM, ...CABELOS_MULHER, 'Hair_Beard'];
  const [homem, mulher, a1, a2, ...cabelos] = await Promise.all([ler('homem'), ler('mulher'), ler('UAL1_animacoes'), ler('UAL2_animacoes'), ...nomesCabelos.map(ler)]);
  return montarFabrica({ homem, mulher, animacoes: [...a1.animations, ...a2.animations], cabelos: Object.fromEntries(nomesCabelos.map((n, i) => [n, cabelos[i]])) }, opcoes);
}

interface BaseGenero {
  cena: Object3D;
  /** a malha do corpo (pele + roupa) e a região de cada vértice */
  nomeCorpo: string;
  regiao: Uint8Array;
  material: Material;
  /** sobrancelhas: textura vezes a cor do cabelo da pessoa */
  materialPelos: Map<string, MeshStandardMaterial>;
}
type Cabelos = Map<string, { malha: SkinnedMesh; material: MeshStandardMaterial }>;

function prepararGenero(g: CenaGltf, opcoes: OpcoesHumanos): BaseGenero {
  let corpo: SkinnedMesh | undefined;
  const malhas: SkinnedMesh[] = [];
  g.scene.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    malhas.push(m);
    // a malha com mais vértices é o corpo; as outras são olhos e sobrancelhas
    if (!corpo || m.geometry.getAttribute('position').count > corpo.geometry.getAttribute('position').count) corpo = m;
  });
  if (!corpo) throw new Error('modelo humano sem malha');
  const materialPelos = new Map<string, MeshStandardMaterial>();
  for (const m of malhas) {
    if (m === corpo) continue;
    const mat = m.material as MeshStandardMaterial;
    mat.roughness = 0.5;
    if (/hair/i.test(mat.name)) materialPelos.set(m.name, new MeshStandardMaterial({ name: mat.name, map: mat.map, vertexColors: true, roughness: 0.7, side: mat.side }));
  }
  const ossos = corpo.skeleton.bones.map((b) => b.name);
  const idx = corpo.geometry.getAttribute('skinIndex'), peso = corpo.geometry.getAttribute('skinWeight');
  const regiao = new Uint8Array(idx.count);
  for (let i = 0; i < idx.count; i++) {
    let melhor = 0, maior = -1;
    for (let k = 0; k < 4; k++) { const w = peso.getComponent(i, k); if (w > maior) { maior = w; melhor = idx.getComponent(i, k); } }
    regiao[i] = regiaoDoOsso(ossos[melhor] ?? '');
  }
  const mapa = (corpo.material as MeshStandardMaterial).map ?? null;
  const material = opcoes.materialCorpo?.(mapa) ?? new MeshStandardMaterial({ map: mapa, vertexColors: true, roughness: 0.75 });
  material.name ||= (corpo.material as Material).name;
  return { cena: g.scene, nomeCorpo: corpo.name, regiao, material, materialPelos };
}

export function montarFabrica(arq: ArquivosHumanos, opcoes: OpcoesHumanos = {}): FabricaCorpos {
  const clipes = new Map(arq.animacoes.map((c) => [c.name, c]));
  const generos = { homem: prepararGenero(arq.homem, opcoes), mulher: prepararGenero(arq.mulher, opcoes) };
  // cabelo: material que multiplica a textura pela cor do vértice (a cor do cabelo de cada um)
  const cabelos: Cabelos = new Map();
  for (const [nome, g] of Object.entries(arq.cabelos)) {
    g.scene.traverse((o) => {
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh || cabelos.has(nome)) return;
      const velho = m.material as MeshStandardMaterial;
      cabelos.set(nome, { malha: m, material: new MeshStandardMaterial({ name: velho.name, map: velho.map, vertexColors: true, roughness: 0.65, side: velho.side }) });
    });
  }
  return { criar: () => new HumanoModelo(generos, cabelos, clipes), quedaAnimada: true, alturaCabeca: 1.9 };
}

const cor = new Color();
type Rgba = [number, number, number, number];
function corDaRegiao(r: number, ap: Aparencia): Rgba {
  const roupa = (hex: string, mascara = 1): Rgba => { cor.set(hex); return [cor.r, cor.g, cor.b, mascara]; };
  // pele à mostra guarda a cor da peça vizinha (máscara 0): na borda da gola, da manga e da
  // barra a mistura vai da pele direto para o tecido, sem faixa clara no meio
  switch (r) {
    case REGIAO.TRONCO: case REGIAO.MANGA: return roupa(TOPOS[ap.topo]);
    case REGIAO.ANTEBRACO: return roupa(TOPOS[ap.topo], ap.mangaLonga ? 1 : 0);
    case REGIAO.QUADRIL: case REGIAO.COXA: return roupa(BAIXOS[ap.baixo]);
    case REGIAO.CANELA: return roupa(BAIXOS[ap.baixo], ap.pernaDeFora ? 0 : 1);
    case REGIAO.SAPATO: return roupa(SAPATOS[ap.sapato]);
    default: return roupa(TOPOS[ap.topo], 0);
  }
}

type Generos = { homem: BaseGenero; mulher: BaseGenero };

/** um corpo de um gênero: clone com esqueleto, malhas e mixer próprios */
class Instancia {
  readonly cena: Object3D;
  readonly corpo: SkinnedMesh;
  readonly mixer: AnimationMixer;
  readonly cabelos = new Map<string, SkinnedMesh>();
  readonly pelos: SkinnedMesh[] = [];
  readonly regiao: Uint8Array;
  constructor(base: BaseGenero, cabelos: Cabelos) {
    this.regiao = base.regiao;
    this.cena = clonarEsqueleto(base.cena);
    let corpo: SkinnedMesh | undefined;
    this.cena.traverse((o) => {
      const m = o as SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      if (m.name === base.nomeCorpo) corpo = m;
      const pelo = base.materialPelos.get(m.name);
      if (pelo) {
        const g = m.geometry.clone();
        g.setAttribute('color', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
        m.geometry = g; m.material = pelo;
        this.pelos.push(m);
      }
    });
    this.corpo = corpo!;
    // geometria própria só para a cor; posição, normal, UV e pesos são compartilhados
    const velha = this.corpo.geometry, g = velha.clone();
    for (const nome of Object.keys(velha.attributes)) g.setAttribute(nome, velha.getAttribute(nome));
    g.setAttribute('color', new BufferAttribute(new Float32Array(velha.getAttribute('position').count * 4), 4));
    // tom de pele da pessoa, separado da cor da roupa: na borda da gola os dois não se misturam
    g.setAttribute('tom', new BufferAttribute(new Float32Array(velha.getAttribute('position').count * 3), 3));
    this.corpo.geometry = g;
    this.corpo.material = base.material;
    // cabelos e barba: presos ao esqueleto deste clone pelos nomes dos ossos
    const porNome = new Map<string, Object3D>();
    this.cena.traverse((o) => porNome.set(o.name, o));
    for (const [nome, { malha, material }] of cabelos) {
      const ossos = malha.skeleton.bones.map((b) => porNome.get(b.name));
      if (ossos.some((b) => !b)) continue;
      const geo = malha.geometry.clone();
      geo.setAttribute('color', new BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(1), 3));
      const c = new SkinnedMesh(geo, material);
      c.name = nome;
      const Esqueleto = malha.skeleton.constructor as new (b: unknown[], inv: unknown[]) => SkinnedMesh['skeleton'];
      c.bind(new Esqueleto(ossos, malha.skeleton.boneInverses), malha.bindMatrix);
      c.castShadow = true;
      c.frustumCulled = false;
      c.visible = false;
      this.corpo.parent!.add(c);
      this.cabelos.set(nome, c);
    }
    this.mixer = new AnimationMixer(this.cena);
  }
}

class HumanoModelo implements Corpo {
  readonly raiz = new Group();
  readonly corpo = new Group();
  atual = '';
  private generos: Generos;
  private cabelosBase: Cabelos;
  private clipes: Map<string, AnimationClip>;
  private inst: { homem?: Instancia; mulher?: Instancia } = {};
  private ativa: Instancia | null = null;
  private acoes = new Map<string, AnimationAction>();
  private velocidade = 0;
  /** cada pessoa respira e se mexe parada no seu próprio ritmo (ninguém em sincronia) */
  private ritmoProprio = 1;

  constructor(generos: Generos, cabelos: Cabelos, clipes: Map<string, AnimationClip>) {
    this.generos = generos;
    this.cabelosBase = cabelos;
    this.clipes = clipes;
    this.raiz.add(this.corpo);
    this.usar('homem');
  }

  /** troca o corpo (homem ou mulher), criando o clone na primeira vez */
  private usar(g: 'homem' | 'mulher') {
    const nova = this.inst[g] ??= new Instancia(this.generos[g], this.cabelosBase);
    if (this.ativa === nova) return;
    if (this.ativa) this.corpo.remove(this.ativa.cena);
    this.ativa = nova;
    this.corpo.add(nova.cena);
    this.acoes.clear();
    nova.mixer.stopAllAction();
    const anterior = this.atual;
    this.atual = '';
    if (anterior) this.tocar(anterior, 0);
  }

  private get viva(): Instancia { return this.ativa!; }

  /** ossos do esqueleto ativo, para o corpo mole */
  ossos() { return this.viva.corpo.skeleton.bones; }

  private partes = new WeakMap<Instancia, PartesVivas>();
  partesVivas(): PartesVivas {
    const v = this.viva;
    let p = this.partes.get(v);
    if (!p) {
      const ossos = new Map<string, Bone>();
      for (const b of v.corpo.skeleton.bones) ossos.set(b.name, b);
      let olhos: Object3D | undefined, sobrancelhas: Object3D | undefined;
      v.cena.traverse((o) => { if (o.name === 'Eyes') olhos = o; else if (o.name === 'Eyebrows') sobrancelhas = o; });
      p = { ossos, olhos, sobrancelhas };
      this.partes.set(v, p);
    }
    return p;
  }

  malhas() { return [{ malha: this.viva.corpo, regiao: this.viva.regiao }]; }

  vestir(ap: Aparencia) {
    const feminino = ap.forma >= 6;
    this.usar(feminino ? 'mulher' : 'homem');
    const v = this.viva;
    const pele = new Color(PELES[ap.pele]);
    pele.r /= PELE_BASE.r; pele.g /= PELE_BASE.g; pele.b /= PELE_BASE.b;
    const attr = v.corpo.geometry.getAttribute('color') as BufferAttribute;
    const arr = attr.array as Float32Array;
    const cache = new Map<number, Rgba>();
    for (let k = 0; k < v.regiao.length; k++) {
      let c = cache.get(v.regiao[k]);
      if (!c) { c = corDaRegiao(v.regiao[k], ap); cache.set(v.regiao[k], c); }
      arr.set(c, k * 4);
    }
    attr.needsUpdate = true;
    const tom = v.corpo.geometry.getAttribute('tom') as BufferAttribute;
    for (let k = 0; k < tom.count; k++) tom.setXYZ(k, pele.r, pele.g, pele.b);
    tom.needsUpdate = true;
    // cabelo: estilo e cor pela aparência; barba em parte dos homens adultos
    const estilos = feminino ? CABELOS_MULHER : CABELOS_HOMEM;
    const estilo = ap.careca && !feminino ? '' : estilos[(ap.forma + ap.cabelo) % estilos.length];
    const barba = !feminino && ap.idade > 25 && (ap.cabelo + ap.topo) % 3 === 0;
    cor.set(corCabelo(ap.cabelo));
    // a textura do cabelo já é castanha: a cor entra multiplicando, clareada para não escurecer demais
    const r = Math.min(1.6, cor.r * 2.2 + 0.08), g = Math.min(1.6, cor.g * 2.2 + 0.08), b = Math.min(1.6, cor.b * 2.2 + 0.08);
    for (const c of v.pelos) {
      const cc = c.geometry.getAttribute('color') as BufferAttribute;
      for (let k = 0; k < cc.count; k++) cc.setXYZ(k, r, g, b);
      cc.needsUpdate = true;
    }
    for (const [nome, c] of v.cabelos) {
      c.visible = nome === estilo || (nome === 'Hair_Beard' && barba);
      if (!c.visible) continue;
      const cc = c.geometry.getAttribute('color') as BufferAttribute;
      for (let k = 0; k < cc.count; k++) cc.setXYZ(k, r, g, b);
      cc.needsUpdate = true;
    }
    // altura e porte: o corpo base tem perto de 1,8 m
    this.ritmoProprio = 0.82 + (((ap.topo * 7 + ap.cabelo * 3 + ap.forma * 5 + ap.pele) % 13) / 12) * 0.36;
    const porte = [0.94, 1, 1.07][Math.floor((ap.forma % 6) / 2)];
    const alt = ap.escala * (feminino ? 0.97 : 1);
    this.raiz.scale.set(alt * porte, alt, alt * porte);
  }

  private acao(nome: string): AnimationAction | undefined {
    let a = this.acoes.get(nome);
    if (!a) {
      const def = CLIPES[nome];
      const clip = def && this.clipes.get(def[0]);
      if (!clip) return undefined;
      a = this.viva.mixer.clipAction(clip);
      if (def[2]) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(LoopRepeat, Infinity);
      this.acoes.set(nome, a);
    }
    return a;
  }

  tocar(nome: string, fade = 0.3, fase?: number) {
    if (nome === 'correr' && this.velocidade > 4.3) nome = 'disparar';
    if (nome === this.atual) return;
    const nova = this.acao(nome) ?? this.acao('parado');
    if (!nova) return;
    const velha = this.acoes.get(this.atual);
    // sem a animação de antes (corpo do pool que trocou de dono) ou num corte seco: para tudo
    // o que ainda toca. Sem isto a animação do dono anterior ficava tocando com peso cheio por
    // baixo, misturada à nova: o andar saía pela metade e as pessoas pareciam congeladas
    if (!velha || fade <= 0) this.viva.mixer.stopAllAction();
    nova.reset();
    nova.timeScale = this.ritmoProprio;
    if (fase !== undefined && nova.loop !== LoopOnce) nova.time = fase * nova.getClip().duration;
    nova.play();
    if (velha && velha !== nova && fade > 0) velha.crossFadeTo(nova, fade, false);
    else if (velha !== nova) velha?.stop();
    this.atual = nome;
  }

  andarA(velocidade: number) {
    this.velocidade = velocidade;
    const a = this.acoes.get(this.atual);
    const passada = CLIPES[this.atual]?.[1];
    if (!a) return;
    a.timeScale = passada && velocidade > 0 ? Math.max(0.5, Math.min(1.8, velocidade / (passada * this.raiz.scale.y))) : this.ritmoProprio;
  }

  atualizar(dt: number) { this.viva.mixer.update(dt); }
}
