// Desenha a multidão com nível de detalhe (LOD):
// - perto da câmera: humanos completos, com esqueleto e animação misturada (um "pool" fixo de
//   malhas que é reaproveitado: quem chega perto ganha uma, quem se afasta devolve);
// - longe: a mesma malha "congelada" em 3 poses (passo A, passo B e parado), desenhada com
//   instâncias (InstancedMesh): centenas de pessoas em poucas chamadas de desenho.
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector3, type Bone, type Camera,
} from 'three';
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { Boneco, OSSOS_QUE_ANDAM, restaurarBase } from './boneco.ts';
import type { Corpo, FabricaCorpos } from './corpos.ts';
import { REGIAO } from './corpo.ts';
import { PELES, TOPOS, BAIXOS, type Aparencia } from './aparencia.ts';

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

const POSES_LONGE = [['andar', 0.12], ['andar', 0.62], ['parado', 0]] as const;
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
  private longe: InstancedMesh[][] = [];
  private guardaChuvas: (Group | undefined)[] = [];
  raioPerto: number;
  raioLonge = 240;
  /** quantos estão desenhados perto (com esqueleto) e longe (instâncias), para o painel de depuração */
  readonly contagem = { perto: 0, longe: 0 };
  private tmp = new Object3D();
  private cor = new Color();
  /** física para o corpo mole (sem ela, quem cai usa só a animação de queda) */
  fisica: { R: Rapier; mundo: World } | null = null;
  maxBonecos = 6;
  private caidos = new Map<number, Caido>();
  /** onde está cada corpo caído (o quadril) e onde cada um ficou de pé ao levantar: o jogo atualiza a pessoa */
  readonly posicoes = new Map<number, { x: number; z: number; rumo?: number }>();

  constructor(fabrica: FabricaCorpos, tamanhoPool: number, maxLonge: number, raioPerto = 45) {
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
  }

  /** cria as malhas das poses de longe, calculando a pele no processador (uma vez só) */
  private assarPoses(max: number): InstancedMesh[][] {
    const h = this.fabrica.criar();
    h.vestir({ forma: 2, escala: 1, pele: 3, cabelo: 0, topo: 0, baixo: 0, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 });
    const v = new Vector3();
    const resultado: InstancedMesh[][] = [];
    for (const [anim, fase] of POSES_LONGE) {
      h.tocar(anim, 0, fase);
      h.atualizar(0);
      h.raiz.updateMatrixWorld(true);
      // junta todas as malhas do corpo numa só, já na pose
      const pos: number[] = [], reg: number[] = [], tri: number[][] = GRUPOS_LONGE.map(() => []);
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
        const idx = malha.geometry.getIndex()!;
        for (let t = 0; t < idx.count; t += 3) {
          const a = idx.getX(t) + ini, b = idx.getX(t + 1) + ini, c = idx.getX(t + 2) + ini;
          const g = GRUPOS_LONGE.findIndex((gr) => (gr.regioes as readonly number[]).includes(reg[a]));
          tri[g < 0 ? 2 : g].push(a, b, c);
        }
      }
      const assada = new Float32Array(pos);
      const malhas = GRUPOS_LONGE.map((_, g) => {
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(assada, 3));
        geo.setIndex(tri[g]);
        geo.computeVertexNormals();
        const m = new InstancedMesh(geo, new MeshStandardMaterial({ roughness: 0.8 }), max);
        m.setColorAt(0, new Color(1, 1, 1));
        m.count = 0;
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(35048); // DynamicDrawUsage
        this.grupo.add(m);
        return m;
      });
      resultado.push(malhas);
    }
    return resultado;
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
    perto.sort((a, b) => a.d - b.d);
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
    }
    void larguraTela;
    this.contagem.perto = this.porEid.size;
    this.contagem.longe = longe.length;
    this.desenharLonge(longe);
  }

  private desenharLonge(longe: PessoaVisivel[]) {
    const contagem = [0, 0, 0];
    const t = performance.now() / 1000;
    for (const p of longe) {
      const andando = p.anim === 'andar' || p.anim === 'correr';
      const pose = andando ? (Math.floor(t * 2 * p.ritmo + p.eid * 0.5) % 2) : 2;
      const k = contagem[pose]++;
      const malhas = this.longe[pose];
      if (k >= malhas[0].instanceMatrix.count) continue;
      this.tmp.position.set(p.x, p.y + p.inclinacao * 0.12, p.z);
      this.tmp.rotation.set(-p.inclinacao * Math.PI / 2, p.rumo, 0, 'YXZ');
      this.tmp.scale.setScalar(p.aparencia.escala * (this.fabrica.quedaAnimada ? 0.95 : 1));
      this.tmp.updateMatrix();
      const ap = p.aparencia;
      for (let g = 0; g < 3; g++) {
        malhas[g].setMatrixAt(k, this.tmp.matrix);
        malhas[g].setColorAt(k, this.cor.set(g === 0 ? TOPOS[ap.topo] : g === 1 ? BAIXOS[ap.baixo] : PELES[ap.pele]));
      }
    }
    this.longe.forEach((malhas, pose) => malhas.forEach((m) => {
      m.count = Math.min(contagem[pose], m.instanceMatrix.count);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }));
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

