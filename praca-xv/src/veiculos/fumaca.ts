// Fumaça e fogo de motor batido: partículas instanciadas para todos os carros (duas malhas,
// duas chamadas de desenho). Cada partícula é um cartão virado para a câmera com uma nuvem
// redonda e macia desenhada (sem quina), que gira devagar; emitidas sem parar, viram uma coluna. Com o carro machucado sai fumaça clara do capô; muito batido,
// fumaça escura; acabado (motor morto), fogo. Cada partícula sobe, cresce, é levada pelo
// vento e some encolhendo (sem transparência por partícula, que custa caro no celular).
import { Instancias } from '../motor/instancias.ts';
import { AdditiveBlending, CanvasTexture, Color, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, Vector3, type Texture } from 'three';

/** a partir de quanto dano (0 a 1) cada coisa aparece */
export const LIMIARES = { fumacaClara: 0.45, fumacaEscura: 0.75, fogo: 0.95 } as const;

/** partículas por segundo de cada tipo, para um carro com esse dano */
export function emissao(dano: number): { clara: number; escura: number; fogo: number } {
  if (dano < LIMIARES.fumacaClara) return { clara: 0, escura: 0, fogo: 0 };
  const k = (dano - LIMIARES.fumacaClara) / (1 - LIMIARES.fumacaClara);
  return {
    clara: dano < LIMIARES.fumacaEscura ? 3 + k * 16 : 4,
    escura: dano >= LIMIARES.fumacaEscura ? 6 + k * 14 : 0,
    fogo: dano >= LIMIARES.fogo ? 26 : 0,
  };
}

const CLARA = new Color('#d6d6d2'), ESCURA = new Color('#3a3836');
const _qGiro = new Quaternion(), _eixoZ = new Vector3(0, 0, 1);

/** nuvem redonda e macia (vários círculos borrados), desenhada uma vez; sem navegador (testes), nada */
function texturaNuvem(fogo: boolean): Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const bolha = (x: number, y: number, r: number, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, fogo ? `rgba(255,240,200,${a})` : `rgba(255,255,255,${a})`);
    grad.addColorStop(0.5, fogo ? `rgba(255,150,40,${a * 0.6})` : `rgba(255,255,255,${a * 0.5})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  };
  bolha(32, 32, 30, 0.9);
  if (!fogo) { bolha(22, 28, 16, 0.5); bolha(42, 26, 15, 0.5); bolha(34, 42, 14, 0.45); }
  return new CanvasTexture(c);
}

export class Fumaca {
  readonly fumaca: InstancedMesh;
  readonly fogo: InstancedMesh;
  private p: Float32Array; // x y z vx vy vz idade vida tamanho tipo(0 clara 1 escura 2 fogo)
  private n = 0;
  private max: number;
  private tmp = new Object3D();
  private acumulado = new Map<number, number[]>();
  private instFumaca: Instancias;
  private instFogo: Instancias;

  constructor(max = 260) {
    this.max = max;
    this.p = new Float32Array(max * 10);
    const nuvem = texturaNuvem(false), chama = texturaNuvem(true);
    this.fumaca = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: '#ffffff', map: nuvem, transparent: true, opacity: nuvem ? 0.7 : 0.45, depthWrite: false }), max);
    this.fogo = new InstancedMesh(new PlaneGeometry(0.8, 0.8), new MeshBasicMaterial({ color: '#ff8a2a', map: chama, transparent: true, opacity: 0.9, depthWrite: false, blending: AdditiveBlending }), Math.floor(max / 3));
    for (const m of [this.fumaca, this.fogo]) { m.frustumCulled = false; m.instanceMatrix.setUsage(35048); }
    this.fumaca.setColorAt(0, CLARA);
    this.instFumaca = new Instancias(this.fumaca); this.instFogo = new Instancias(this.fogo);
  }

  get vivas() { return this.n; }
  /** quantas partículas de cada malha estão na tela */
  get desenhadas() { return { fumaca: this.instFumaca.emUso, fogo: this.instFogo.emUso }; }

  private soltar(x: number, y: number, z: number, tipo: number) {
    if (this.n >= this.max) return;
    const i = this.n++ * 10, r = Math.random;
    const p = this.p;
    p[i] = x + (r() - 0.5) * 0.3; p[i + 1] = y; p[i + 2] = z + (r() - 0.5) * 0.3;
    p[i + 3] = (r() - 0.5) * 0.4; p[i + 4] = tipo === 2 ? 1.6 + r() : 0.9 + r() * 0.8; p[i + 5] = (r() - 0.5) * 0.4;
    p[i + 6] = 0; p[i + 7] = tipo === 2 ? 0.45 + r() * 0.3 : 1.6 + r() * 1.4; p[i + 8] = tipo === 2 ? 0.6 + r() * 0.5 : 0.7 + r() * 0.5; p[i + 9] = tipo;
  }

  /** um carro machucado em (x, y, z) (o capô): solta as partículas do passo, pelo dano */
  emitir(id: number, dano: number, x: number, y: number, z: number, dt: number) {
    const e = emissao(dano);
    if (!e.clara && !e.escura && !e.fogo) return;
    const ac = this.acumulado.get(id) ?? [0, 0, 0];
    ac[0] += e.clara * dt; ac[1] += e.escura * dt; ac[2] += e.fogo * dt;
    for (let t = 0; t < 3; t++) while (ac[t] >= 1) { ac[t] -= 1; this.soltar(x, y, z, t); }
    this.acumulado.set(id, ac);
  }

  /** `olhar`: rotação da câmera (os cartões ficam de frente para ela) */
  passo(dt: number, vento: [number, number] = [0.6, 0.2], olhar?: Quaternion) {
    const p = this.p;
    let nf = 0, nfogo = 0;
    for (let k = 0; k < this.n; k++) {
      const i = k * 10;
      p[i + 6] += dt;
      if (p[i + 6] >= p[i + 7]) {
        // morreu: a última vem para o lugar dela
        const u = --this.n * 10;
        for (let j = 0; j < 10; j++) p[i + j] = p[u + j];
        k--;
        continue;
      }
      p[i + 3] += (vento[0] - p[i + 3]) * dt * 0.8; p[i + 5] += (vento[1] - p[i + 5]) * dt * 0.8;
      p[i] += p[i + 3] * dt; p[i + 1] += p[i + 4] * dt; p[i + 2] += p[i + 5] * dt;
      const vida = p[i + 6] / p[i + 7], tipo = p[i + 9];
      // cresce rápido, depois encolhe até sumir
      const tam = p[i + 8] * (tipo === 2 ? (1 - vida) * 1.2 : Math.min(1, vida * 4) * (1.6 - vida) * (1 + vida * 1.5));
      this.tmp.position.set(p[i], p[i + 1], p[i + 2]);
      // de frente para a câmera, girando devagar em volta do eixo do olhar
      if (olhar) this.tmp.quaternion.copy(olhar).multiply(_qGiro.setFromAxisAngle(_eixoZ, p[i + 8] * 9 + vida * (tipo === 2 ? 3 : 1.2)));
      else this.tmp.quaternion.identity();
      this.tmp.scale.setScalar(Math.max(0.001, tam));
      this.tmp.updateMatrix();
      if (tipo === 2) { if (nfogo < this.instFogo.max) this.fogo.setMatrixAt(nfogo++, this.tmp.matrix); }
      else { this.fumaca.setMatrixAt(nf, this.tmp.matrix); this.fumaca.setColorAt(nf, tipo === 1 ? ESCURA : CLARA); nf++; }
    }
    this.instFumaca.usar(nf); this.instFogo.usar(nfogo);
  }

  esquecer(id: number) { this.acumulado.delete(id); }
}
