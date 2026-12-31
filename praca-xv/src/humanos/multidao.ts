// Desenha a multidão com nível de detalhe (LOD):
// - perto da câmera: humanos completos, com esqueleto e animação misturada (um "pool" fixo de
//   malhas que é reaproveitado: quem chega perto ganha uma, quem se afasta devolve);
// - longe: a mesma malha "congelada" em 3 poses (passo A, passo B e parado), desenhada com
//   instâncias (InstancedMesh): centenas de pessoas em poucas chamadas de desenho.
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, CanvasTexture, InstancedBufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, type Material, MeshStandardMaterial, Object3D, Quaternion, Vector3, type Bone, type Camera,
} from 'three';
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { Boneco, OSSOS_QUE_ANDAM, restaurarBase } from './boneco.ts';
import type { Corpo, FabricaCorpos } from './corpos.ts';
import { REGIAO } from './corpo.ts';
import { PELES, TOPOS, BAIXOS, type Aparencia } from './aparencia.ts';
import { VidaCorpo, type Humor } from './vida.ts';

export interface PessoaVisivel {
  eid: number;
  x: number;
  z: number;
  y: number;
  rumo: number;
  anim: string;
  ritmo: number;
  inclinacao: number;
  aparencia: Aparencia;
  /** velocidade do empurrão de quem acabou de cair (vira corpo mole com ela) */
  queda?: [number, number, number];
  /** está com o guarda-chuva aberto */
  guardaChuva?: boolean;
  /** para onde olhar (ponto do mundo), humor e se está falando: a camada de vida usa de perto */
  olhar?: Vector3 | null;
  humor?: Humor;
  falando?: boolean;
}

/** guarda-chuva aberto, preso acima da cabeça um pouco para o lado (desenho próprio) */
function fazerGuardaChuva(i: number): Group {
  const g = new Group();
  const cores = ['#1d2b4a', '#7a1f2b', '#1f5e46', '#2a2a2a', '#b88a1e'];
  const pano = new Mesh(new ConeGeometry(0.55, 0.28, 8, 1, true), new MeshStandardMaterial({ color: cores[i % cores.length], roughness: 0.6, side: DoubleSide }));
  pano.position.y = 2.05;
  const cabo = new Mesh(new CylinderGeometry(0.012, 0.012, 0.95, 5), new MeshStandardMaterial({ color: '#333', roughness: 0.5 }));
  cabo.position.y = 1.55;
  g.add(pano, cabo);
  g.position.set(0.18, 0, 0.12);
  g.rotation.z = -0.12;
  return g;
}

/** quem está no chão como corpo mole, ou se levantando dele */
interface Caido { boneco: Boneco | null; levantando: number; pose: Matrix4[]; ossos: Bone[]; aparencia: Aparencia }
const LEVANTAR = 1.6, MISTURA = 0.45;

/** quadros assados para quem está longe: 6 do ciclo de andar e 1 parado (o último) */
const QUADROS_ANDAR = 4;
const POSES_LONGE: [string, number][] = [...Array.from({ length: QUADROS_ANDAR }, (_, i) => ['andar', i / QUADROS_ANDAR] as [string, number]), ['parado', 0]];
/** metros por ciclo de passada (um passo com cada pé) */
const PASSADA = 1.5;

/**
 * Material das pessoas de longe. Recebe quantos quadros a malha tem: a geometria traz o quadro
 * 0 em `position`, os outros em `q1`, `q2`... e cada instância diz o seu em `quadro`. O jogo
 * passa um material de nós (TSL) que escolhe o quadro na placa de vídeo; sem ele (testes),
 * fica no quadro 0, parado mas com a cor certa.
 */
export type CriarMaterialLonge = (quadros: number) => Material;
const GRUPOS_LONGE = [
  { nome: 'topo', regioes: [REGIAO.TRONCO, REGIAO.MANGA] },
  { nome: 'baixo', regioes: [REGIAO.QUADRIL, REGIAO.COXA, REGIAO.CANELA] },
  { nome: 'pele', regioes: [REGIAO.PELE, REGIAO.MAO, REGIAO.ANTEBRACO, REGIAO.CABELO, REGIAO.CABELO_LONGO, REGIAO.SAPATO, REGIAO.SOBRANCELHA, REGIAO.BOCA, REGIAO.OLHO] },
];

export class Multidao {
  readonly grupo = new Group();
  private pool: Corpo[] = [];
  private fabrica: FabricaCorpos;
  private dono: number[] = [];
  private porEid = new Map<number, number>();
  private longe: InstancedMesh[] = [];
  /** vaga fixa de cada pessoa nas instâncias de longe (a cor fica com a pessoa, não com a vaga) */
  private vagaLonge = new Map<number, number>();
  private eidDaVaga: number[] = [];
  private quadro!: InstancedBufferAttribute;
  /** sombra redonda e suave no chão de quem está longe (sem custo de mapa de sombra) */
  private sombras: InstancedMesh;

  private criarSombras(max: number) {
    const geo = new PlaneGeometry(0.9, 0.9);
    geo.rotateX(-Math.PI / 2);
    let mapa: CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(0,0,0,0.55)'); grad.addColorStop(0.6, 'rgba(0,0,0,0.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      mapa = new CanvasTexture(c);
    }
    const m = new InstancedMesh(geo, new MeshBasicMaterial({ color: '#000000', map: mapa, transparent: true, opacity: mapa ? 1 : 0.25, depthWrite: false }), max);
    m.count = 0; m.frustumCulled = false; m.renderOrder = 1;
    m.instanceMatrix.setUsage(35048);
    this.grupo.add(m);
    return m;
  }
  private guardaChuvas: (Group | undefined)[] = [];
  /** camada de vida (piscar, olhar, respirar) de cada corpo de perto */
  private vidas: VidaCorpo[] = [];
  raioPerto: number;
  raioLonge = 240;
  /** quantos estão desenhados perto (com esqueleto) e longe (instâncias), para o painel de depuração */
  readonly contagem = { perto: 0, longe: 0 };
  private tmp = new Object3D();
  private cor = new Color();
  private mat = new Matrix4();
  /** física para o corpo mole (sem ela, quem cai usa só a animação de queda) */
  fisica: { R: Rapier; mundo: World } | null = null;
  maxBonecos = 6;
  private caidos = new Map<number, Caido>();
  /** onde está cada corpo caído (o quadril) e onde cada um ficou de pé ao levantar: o jogo atualiza a pessoa */
  readonly posicoes = new Map<number, { x: number; z: number; rumo?: number }>();

  private criarMaterialLonge?: CriarMaterialLonge;

  constructor(fabrica: FabricaCorpos, tamanhoPool: number, maxLonge: number, raioPerto = 45, criarMaterialLonge?: CriarMaterialLonge) {
    this.criarMaterialLonge = criarMaterialLonge;
    this.raioPerto = raioPerto;
    this.fabrica = fabrica;
    for (let i = 0; i < tamanhoPool; i++) {
      const h = fabrica.criar();
      h.raiz.visible = false;
      this.pool.push(h);
      this.dono.push(-1);
      this.grupo.add(h.raiz);
    }
    this.longe = this.assarPoses(maxLonge);
    this.sombras = this.criarSombras(maxLonge);
  }

  /**
   * Assa as poses de longe uma vez: o corpo em cada quadro do andar (e parado), calculando a
   * pele no processador. Uma malha por grupo de cor (roupa de cima, de baixo, pele) com todos
   * os quadros nela: três chamadas de desenho para toda a multidão de longe.
   */
  private assarPoses(max: number): InstancedMesh[] {
    const h = this.fabrica.criar();
    h.vestir({ forma: 2, escala: 1, pele: 3, cabelo: 0, topo: 0, baixo: 0, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 });
    const v = new Vector3();
    const quadros: Float32Array[] = [];
    let tri: number[][] = [];
    for (const [anim, fase] of POSES_LONGE) {
      h.tocar(anim, 0, fase);
      h.atualizar(0);
      h.raiz.updateMatrixWorld(true);
      const pos: number[] = [], reg: number[] = [];
      const t: number[][] = GRUPOS_LONGE.map(() => []);
      for (const { malha, regiao } of h.malhas()) {
        const p = malha.geometry.getAttribute('position') as BufferAttribute;
        const ini = pos.length / 3;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          malha.applyBoneTransform(i, v);
          v.applyMatrix4(malha.matrixWorld);
          pos.push(v.x, v.y, v.z);
          reg.push(regiao[i]);
        }
        if (quadros.length) continue; // os triângulos são os mesmos em todos os quadros
        const idx = malha.geometry.getIndex()!;
        for (let k = 0; k < idx.count; k += 3) {
          const a = idx.getX(k) + ini, b = idx.getX(k + 1) + ini, c = idx.getX(k + 2) + ini;
          const g = GRUPOS_LONGE.findIndex((gr) => (gr.regioes as readonly number[]).includes(reg[a]));
          t[g < 0 ? 2 : g].push(a, b, c);
        }
      }
      if (!quadros.length) tri = t;
      quadros.push(new Float32Array(pos));
    }
    this.quadro = new InstancedBufferAttribute(new Float32Array(max), 1);
    this.quadro.setUsage(35048);
    return GRUPOS_LONGE.map((_, g) => {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(quadros[0], 3));
      // os outros quadros entram num buffer só, intercalado: a placa de vídeo aceita poucos
      // buffers de vértice por desenho (8 no WebGPU) e um por quadro estourava o limite
      // (a tela ficava preta)
      const nq = quadros.length - 1, nv = quadros[0].length / 3;
      const inter = new Float32Array(nv * nq * 3);
      for (let v = 0; v < nv; v++) for (let k = 0; k < nq; k++) inter.set(quadros[k + 1].subarray(v * 3, v * 3 + 3), (v * nq + k) * 3);
      const buf = new InterleavedBuffer(inter, nq * 3);
      for (let k = 1; k <= nq; k++) geo.setAttribute(`q${k}`, new InterleavedBufferAttribute(buf, 3, (k - 1) * 3));
      geo.setIndex(tri[g]);
      geo.computeVertexNormals();
      geo.setAttribute('quadro', this.quadro);
      const m = new InstancedMesh(geo, this.criarMaterialLonge?.(quadros.length) ?? new MeshStandardMaterial({ roughness: 0.8 }), max);
      m.setColorAt(0, new Color(1, 1, 1));
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(35048); // DynamicDrawUsage
      this.grupo.add(m);
      return m;
    });
  }

  /** a cada quadro: distribui o pool para os mais perto e coloca o resto nas instâncias */
  atualizar(dt: number, pessoas: PessoaVisivel[], camera: Camera, larguraTela: number) {
    const cx = camera.position.x, cz = camera.position.z;
    const perto: { p: PessoaVisivel; d: number }[] = [];
    const longe: PessoaVisivel[] = [];
    for (const p of pessoas) {
      const d = Math.hypot(p.x - cx, p.z - cz);
      if (d < this.raioPerto) perto.push({ p, d });
      else if (d < this.raioLonge) longe.push(p);
    }
    // quem já tem corpo de perto fica com ele até ficar 4 m mais longe que quem quer entrar
    // (sem isso, na beira do raio as pessoas trocavam de corpo a cada quadro)
    perto.sort((a, b) => (a.d - (this.porEid.has(a.p.eid) ? 4 : 0)) - (b.d - (this.porEid.has(b.p.eid) ? 4 : 0)));
    const ficam = new Set<number>();
    for (let i = 0; i < perto.length && i < this.pool.length; i++) ficam.add(perto[i].p.eid);
    for (let i = perto.length - 1; i >= this.pool.length; i--) longe.push(perto[i].p);
    // devolve o pool de quem saiu
    for (let s = 0; s < this.pool.length; s++) {
      const e = this.dono[s];
      if (e >= 0 && !ficam.has(e)) { this.dono[s] = -1; this.porEid.delete(e); this.pool[s].raiz.visible = false; this.pool[s].atual = ''; }
    }
    for (const eid of ficam) {
      if (this.porEid.has(eid)) continue;
      const s = this.dono.indexOf(-1);
      if (s < 0) break;
      const p = perto.find((q) => q.p.eid === eid)!.p;
      this.dono[s] = eid; this.porEid.set(eid, s);
      this.pool[s].vestir(p.aparencia);
      this.pool[s].raiz.visible = true;
    }
    const porEid = new Map(pessoas.map((p) => [p.eid, p]));
    this.posicoes.clear();
    // quem saiu do pool ou sumiu larga o corpo mole
    // some quem saiu de perto, e quem trocou de pessoa (um número reaproveitado é outra pessoa)
    for (const [eid, c] of this.caidos) if (!this.porEid.has(eid) || !porEid.has(eid) || porEid.get(eid)!.aparencia !== c.aparencia) {
      if (c.boneco) c.boneco.remover(); else restaurarBase(c.ossos);
      this.caidos.delete(eid);
    }
    for (const [eid, s] of this.porEid) {
      const p = porEid.get(eid)!;
      const h = this.pool[s];
      let caido = this.caidos.get(eid);
      // acabou de cair perto da câmera: vira corpo mole
      if (!caido && p.anim === 'caido' && p.queda && this.fisica && h.ossos && this.contarBonecos() < this.maxBonecos) {
        h.raiz.position.set(p.x, p.y, p.z);
        h.raiz.rotation.y = p.rumo;
        h.raiz.updateMatrixWorld(true);
        const ossos = h.ossos();
        caido = { boneco: new Boneco(this.fisica.R, this.fisica.mundo, ossos, p.queda[0], p.queda[1], p.queda[2]), levantando: -1, pose: [], ossos, aparencia: p.aparencia };
        this.caidos.set(eid, caido);
      }
      if (caido?.boneco) {
        if (p.anim === 'caido') {
          // o esqueleto segue a física; a pessoa (para quem vem socorrer) fica onde o quadril está
          caido.boneco.atualizar(dt);
          const q = caido.boneco.quadril();
          this.posicoes.set(eid, { x: q.x, z: q.z });
          continue;
        }
        // hora de levantar: de barriga para cima, os pés apontam da cabeça para o quadril
        const q = caido.boneco.quadril(), c = caido.boneco.cabeca();
        const rumo = Math.atan2(q.x - c.x, q.z - c.z);
        caido.pose = caido.ossos.map((b) => b.matrixWorld.clone());
        caido.boneco.remover();
        caido.boneco = null;
        caido.levantando = 0;
        // na animação de levantar o quadril começa 24 cm atrás da raiz
        const x = q.x + Math.sin(rumo) * 0.24, z = q.z + Math.cos(rumo) * 0.24;
        this.posicoes.set(eid, { x, z, rumo });
        h.raiz.position.set(x, p.y, z);
        h.raiz.rotation.y = rumo;
        h.tocar('levantar', 0);
        h.atualizar(0);
        this.misturar(caido, 0);
        continue;
      }
      if (caido && caido.levantando >= 0) {
        caido.levantando += dt;
        h.atualizar(dt);
        this.misturar(caido, Math.min(1, caido.levantando / MISTURA));
        const fim = caido.levantando > LEVANTAR;
        if (!fim) { const r = h.raiz; this.posicoes.set(eid, { x: r.position.x, z: r.position.z, rumo: r.rotation.y }); continue; }
        restaurarBase(caido.ossos);
        this.caidos.delete(eid);
      }
      h.andarA(p.ritmo);
      h.tocar(p.anim, h.atual ? 0.3 : 0, (eid * 0.37) % 1);
      h.andarA(p.ritmo);
      h.raiz.position.set(p.x, p.y, p.z);
      h.raiz.rotation.y = p.rumo;
      // guarda-chuva (só nos que estão perto; criado na primeira vez que precisa)
      let gc = this.guardaChuvas[s];
      const abre = !!p.guardaChuva && p.anim !== 'sentado' && p.anim !== 'caido' && p.anim !== 'levantar';
      if (abre && !gc) { gc = this.guardaChuvas[s] = fazerGuardaChuva(eid); h.raiz.add(gc); }
      if (gc) gc.visible = abre;
      // deitado: o corpo gerado por código gira para trás em volta dos pés; o modelo 3D cai na própria animação
      const giro = this.fabrica.quedaAnimada ? 0 : p.inclinacao;
      h.corpo.rotation.x = -giro * Math.PI / 2;
      h.corpo.position.y = giro * 0.12;
      h.atualizar(dt);
      // vida por cima da animação (não em quem está caindo ou deitado)
      if (h.partesVivas && p.anim !== 'caido' && p.anim !== 'levantar' && p.anim !== 'tropecar') {
        const vida = (this.vidas[s] ??= new VidaCorpo(s + 1));
        vida.aplicar(dt, h.raiz, h.partesVivas(), { olhar: p.olhar ?? null, humor: p.humor ?? 'calmo', falando: !!p.falando, esforco: p.anim === 'correr' ? 2 : p.anim === 'andar' ? 1 : 0 });
      }
    }
    void larguraTela;
    this.contagem.perto = this.porEid.size;
    this.contagem.longe = longe.length;
    this.desenharLonge(longe);
  }

  /** quadro do ciclo de andar (ou o parado) para quem está longe */
  static quadroLonge(p: PessoaVisivel, t: number): number {
    const andando = (p.anim === 'andar' || p.anim === 'correr') && p.ritmo > 0.15;
    if (!andando) return QUADROS_ANDAR;
    const fase = (t * p.ritmo) / PASSADA + p.eid * 0.37;
    return Math.floor((fase - Math.floor(fase)) * QUADROS_ANDAR);
  }

  private desenharLonge(longe: PessoaVisivel[]) {
    const malhas = this.longe, max = malhas[0].instanceMatrix.count;
    const t = performance.now() / 1000;
    // solta a vaga de quem não está mais longe (a última vaga vem para o buraco)
    const agora = new Set<number>();
    for (const p of longe) agora.add(p.eid);
    let mudouCor = false;
    const sairam = [...this.vagaLonge.keys()].filter((e) => !agora.has(e));
    for (const eid of sairam) {
      const vaga = this.vagaLonge.get(eid)!; // a vaga pode ter mudado com uma saída anterior
      const ultima = this.vagaLonge.size - 1;
      const eidUltima = this.eidDaVaga[ultima];
      this.vagaLonge.delete(eid);
      if (vaga !== ultima) {
        for (const m of malhas) {
          m.getMatrixAt(ultima, this.mat); m.setMatrixAt(vaga, this.mat);
          m.getColorAt(ultima, this.cor); m.setColorAt(vaga, this.cor);
        }
        this.quadro.setX(vaga, this.quadro.getX(ultima));
        this.sombras.getMatrixAt(ultima, this.mat); this.sombras.setMatrixAt(vaga, this.mat);
        this.vagaLonge.set(eidUltima, vaga); this.eidDaVaga[vaga] = eidUltima;
        mudouCor = true;
      }
    }
    for (const p of longe) {
      let vaga = this.vagaLonge.get(p.eid);
      if (vaga === undefined) {
        if (this.vagaLonge.size >= max) continue;
        vaga = this.vagaLonge.size;
        this.vagaLonge.set(p.eid, vaga); this.eidDaVaga[vaga] = p.eid;
        // a cor é da pessoa: só escrita quando ela ganha a vaga
        const ap = p.aparencia;
        malhas[0].setColorAt(vaga, this.cor.set(TOPOS[ap.topo]));
        malhas[1].setColorAt(vaga, this.cor.set(BAIXOS[ap.baixo]));
        malhas[2].setColorAt(vaga, this.cor.set(PELES[ap.pele]));
        mudouCor = true;
      }
      this.tmp.position.set(p.x, p.y + p.inclinacao * 0.12, p.z);
      this.tmp.rotation.set(-p.inclinacao * Math.PI / 2, p.rumo, 0, 'YXZ');
      this.tmp.scale.setScalar(p.aparencia.escala * (this.fabrica.quedaAnimada ? 0.95 : 1));
      this.tmp.updateMatrix();
      for (const m of malhas) m.setMatrixAt(vaga, this.tmp.matrix);
      this.quadro.setX(vaga, Multidao.quadroLonge(p, t));
      this.tmp.position.set(p.x, p.y + 0.03, p.z);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.scale.setScalar(p.aparencia.escala * (p.inclinacao > 0.5 ? 1.8 : 1));
      this.tmp.updateMatrix();
      this.sombras.setMatrixAt(vaga, this.tmp.matrix);
    }
    const n = this.vagaLonge.size;
    for (const m of malhas) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (mudouCor && m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.quadro.needsUpdate = true;
    this.sombras.count = n;
    this.sombras.instanceMatrix.needsUpdate = true;
  }

  /** cor desenhada de longe para a pessoa (para conferir nos testes) */
  corLonge(eid: number, grupo: 0 | 1 | 2, saida: Color): boolean {
    const v = this.vagaLonge.get(eid);
    if (v === undefined) return false;
    this.longe[grupo].getColorAt(v, saida);
    return true;
  }

  private contarBonecos() { let n = 0; for (const c of this.caidos.values()) if (c.boneco) n++; return n; }

  /** do corpo mole para a animação: cada osso sai da pose em que o corpo parou (k = 0) até a animação (k = 1) */
  private misturar(c: Caido, k: number) {
    if (k >= 1) { restaurarBase(c.ossos); return; }
    const inv = new Matrix4(), local = new Matrix4(), pos = new Vector3(), rot = new Quaternion(), esc = new Vector3();
    c.ossos.forEach((b, i) => {
      const pai = b.parent!;
      pai.updateWorldMatrix(true, false);
      local.copy(inv.copy(pai.matrixWorld).invert()).multiply(c.pose[i]);
      local.decompose(pos, rot, esc);
      b.quaternion.slerpQuaternions(rot, b.quaternion.clone(), k);
      // posição: só raiz e quadril andam; os outros ossos voltam ao lugar de repouso
      if (OSSOS_QUE_ANDAM.has(b.name)) b.position.lerpVectors(pos, b.position.clone(), k);
      b.updateMatrixWorld(true);
    });
  }

  /** humanos do pool que estão perto (para colocar balões de fala na cabeça) */
  cabeca(eid: number, saida: Vector3): boolean {
    const s = this.porEid.get(eid);
    if (s === undefined) return false;
    const h = this.pool[s];
    saida.set(0, this.fabrica.alturaCabeca, 0).applyMatrix4(h.raiz.matrixWorld);
    return true;
  }
}

