// Desenha a multidão com nível de detalhe (LOD):
// - perto da câmera: humanos completos, com esqueleto e animação misturada (um "pool" fixo de
//   malhas que é reaproveitado: quem chega perto ganha uma, quem se afasta devolve);
// - longe: a mesma malha "congelada" em 3 poses (passo A, passo B e parado), desenhada com
//   instâncias (InstancedMesh): centenas de pessoas em poucas chamadas de desenho.
import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, MeshStandardMaterial, Object3D, Vector3, type Camera,
} from 'three';
import { Humanoide, type BaseHumana } from './humanoide.ts';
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
}

const POSES_LONGE = [['andar', 0.12], ['andar', 0.62], ['parado', 0]] as const;
const GRUPOS_LONGE = [
  { nome: 'topo', regioes: [REGIAO.TRONCO, REGIAO.MANGA] },
  { nome: 'baixo', regioes: [REGIAO.QUADRIL, REGIAO.COXA, REGIAO.CANELA] },
  { nome: 'pele', regioes: [REGIAO.PELE, REGIAO.MAO, REGIAO.ANTEBRACO, REGIAO.CABELO, REGIAO.CABELO_LONGO, REGIAO.SAPATO, REGIAO.SOBRANCELHA, REGIAO.BOCA, REGIAO.OLHO] },
];

export class Multidao {
  readonly grupo = new Group();
  private pool: Humanoide[] = [];
  private dono: number[] = [];
  private porEid = new Map<number, number>();
  private longe: InstancedMesh[][] = [];
  raioPerto: number;
  raioLonge = 240;
  /** quantos estão desenhados perto (com esqueleto) e longe (instâncias), para o painel de depuração */
  readonly contagem = { perto: 0, longe: 0 };
  private tmp = new Object3D();
  private cor = new Color();

  constructor(base: BaseHumana, tamanhoPool: number, maxLonge: number, raioPerto = 45) {
    this.raioPerto = raioPerto;
    for (let i = 0; i < tamanhoPool; i++) {
      const h = new Humanoide(base);
      h.raiz.visible = false;
      this.pool.push(h);
      this.dono.push(-1);
      this.grupo.add(h.raiz);
    }
    this.longe = this.assarPoses(base, maxLonge);
  }

  /** cria as malhas das poses de longe, calculando a pele no processador (uma vez só) */
  private assarPoses(base: BaseHumana, max: number): InstancedMesh[][] {
    const h = new Humanoide(base);
    h.vestir({ forma: 2, escala: 1, pele: 3, cabelo: 0, topo: 0, baixo: 0, sapato: 0, mangaLonga: false, pernaDeFora: false, careca: false, idade: 30 });
    const pos = h.malha.geometry.getAttribute('position') as BufferAttribute;
    const indice = base.indice.array as Uint16Array;
    const v = new Vector3();
    const resultado: InstancedMesh[][] = [];
    for (const [anim, fase] of POSES_LONGE) {
      h.tocar(anim, 0, fase);
      h.atualizar(0);
      h.raiz.updateMatrixWorld(true);
      const assada = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        h.malha.applyBoneTransform(i, v);
        assada.set([v.x, v.y, v.z], i * 3);
      }
      const malhas = GRUPOS_LONGE.map((g) => {
        // só os triângulos daquela parte do corpo
        const tri: number[] = [];
        for (let t = 0; t < indice.length; t += 3) if (g.regioes.includes(base.regiao[indice[t]] as never)) tri.push(indice[t], indice[t + 1], indice[t + 2]);
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(assada, 3));
        geo.setIndex(tri);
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
    for (const [eid, s] of this.porEid) {
      const p = porEid.get(eid)!;
      const h = this.pool[s];
      if (h.atual !== p.anim) h.tocar(p.anim, h.atual ? 0.3 : 0, (eid * 0.37) % 1);
      h.ritmo(p.ritmo);
      h.raiz.position.set(p.x, p.y, p.z);
      h.raiz.rotation.y = p.rumo;
      // deitado: gira para trás em volta dos pés e sobe um pouco (espessura do corpo)
      h.corpo.rotation.x = -p.inclinacao * Math.PI / 2;
      h.corpo.position.y = p.inclinacao * 0.12;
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
      this.tmp.scale.setScalar(p.aparencia.escala);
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

  /** humanos do pool que estão perto (para colocar balões de fala na cabeça) */
  cabeca(eid: number, saida: Vector3): boolean {
    const s = this.porEid.get(eid);
    if (s === undefined) return false;
    const h = this.pool[s];
    saida.set(0, 1.95, 0).applyMatrix4(h.raiz.matrixWorld);
    return true;
  }
}

