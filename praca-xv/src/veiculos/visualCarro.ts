// Veículos desenhados por código, um desenho para cada estilo (todos inventados para o jogo):
// compacto, sedã, táxi, picape, van, ônibus, moto e bicicleta. Rodas giram e esterçam pela física;
// a carroceria balança nas curvas e freadas; moto e bicicleta inclinam para dentro da curva.
import { BufferAttribute, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, TorusGeometry, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centroRodaParada, type ModeloCarro } from './fisicaCarro.ts';

const vidro = new MeshStandardMaterial({ color: '#1c2a33', roughness: 0.1, metalness: 0.4 });
const pneu = new MeshStandardMaterial({ color: '#151515', roughness: 0.9 });
const aro = new MeshStandardMaterial({ color: '#9ca0a6', roughness: 0.4, metalness: 0.7 });
const preto = new MeshStandardMaterial({ color: '#222326', roughness: 0.6 });
const cromo = new MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.25, metalness: 0.9 });
const farol = new MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff2c4', emissiveIntensity: 0.4 });
const lanterna = new MeshStandardMaterial({ color: '#8a1010', emissive: '#ff2a1a', emissiveIntensity: 0.3 });
const branco = new MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });

/** caixa com a malha dividida em pedaços de ~45 cm: assim a lataria amassa onde bateu */
const seg = (d: number) => Math.max(1, Math.min(8, Math.round(d / 0.45)));
const caixa = (l: number, a: number, c: number, x = 0, y = 0, z = 0) => new BoxGeometry(l, a, c, seg(l), seg(a), seg(c)).translate(x, y, z);
/** ruído fixo pela posição (o mesmo ponto em duas faces amassa igual: sem rasgar a malha) */
const ruido = (x: number, y: number, z: number) => { const h = Math.sin(Math.round(x * 12) * 12.9898 + Math.round(y * 12) * 78.233 + Math.round(z * 12) * 37.719) * 43758.5453; return h - Math.floor(h); };
const tubo = (r: number, comp: number, x: number, y: number, z: number, rx = 0, rz = 0) => new CylinderGeometry(r, r, comp, 8).rotateX(rx).rotateZ(rz).translate(x, y, z);

export class VisualCarro {
  readonly raiz = new Group();
  /** tudo que inclina junto (moto e bicicleta deitam na curva) */
  readonly base = new Group();
  /** a carroceria balança sobre as rodas (inclina nas curvas, afunda na freada) */
  readonly carroceria = new Group();
  readonly rodas: Group[] = [];
  /** onde o piloto senta (moto e bicicleta mostram o piloto) */
  readonly assento = new Object3D();
  readonly lanternas = lanterna.clone();
  private rolagem = 0;
  private arfagem = 0;
  private inclinacao = 0;
  private pintura: MeshStandardMaterial;
  private giro = 0;
  private duasRodas: boolean;
  private foraDaLataria = 0;
  /** porta do motorista (lado esquerdo), com a dobradiça na frente: abre no roubo */
  readonly porta: Group | null = null;

  constructor(m: ModeloCarro, cor: string) {
    this.duasRodas = !!m.duasRodas;
    this.pintura = new MeshStandardMaterial({ color: cor, roughness: 0.35, metalness: 0.5 });
    this.raiz.add(this.base);
    this.base.add(this.carroceria);
    this.carroceria.add(this.assento);
    const add = (g: BufferGeometry | BufferGeometry[], mat: Material, sombra = true) => {
      const mesh = new Mesh(Array.isArray(g) ? mergeGeometries(g) : g, mat);
      mesh.castShadow = sombra;
      this.carroceria.add(mesh);
      return mesh;
    };
    const [mx, my, mz] = m.meio;
    switch (m.estilo) {
      case 'moto': this.moto(m, add); break;
      case 'bike': this.bike(m, add); break;
      default: this.carro(m, add);
    }
    if (m.estilo !== 'moto' && m.estilo !== 'bike' && m.estilo !== 'onibus') {
      // porta do motorista: painel na cor do carro com janela, dobradiça na frente
      const fundo = centroRodaParada(my) + m.rodaRaio * 0.4, alt = my * 1.25 - fundo, comp = mz * 0.62;
      const porta = new Group();
      porta.position.set(mx + 0.015, 0, mz * 0.2 + comp / 2);
      const chapa = new Mesh(caixa(0.05, alt * 0.55, comp, 0, fundo + alt * 0.275, -comp / 2), this.pintura);
      const janela = new Mesh(caixa(0.04, alt * 0.42, comp * 0.85, 0, fundo + alt * 0.55 + alt * 0.21, -comp / 2 - comp * 0.05), vidro);
      const macaneta = new Mesh(caixa(0.06, 0.04, 0.16, 0.02, fundo + alt * 0.42, -comp * 0.78), cromo);
      chapa.castShadow = true;
      porta.add(chapa, janela, macaneta);
      this.carroceria.add(porta);
      (this as { porta: Group | null }).porta = porta;
    }
    // rodas
    const largura = m.estilo === 'bike' ? 0.05 : m.estilo === 'moto' ? 0.14 : m.estilo === 'onibus' ? 0.32 : 0.24;
    // física prende a roda 12 cm para dentro; o desenho põe a face da roda rente à lataria
    this.foraDaLataria = m.duasRodas ? 0 : 0.12 - largura / 2 + 0.03;
    for (let i = 0; i < (m.duasRodas ? 2 : 4); i++) {
      const g = new Group(), gir = new Group();
      if (m.estilo === 'bike') {
        gir.add(new Mesh(new TorusGeometry(m.rodaRaio - 0.02, 0.025, 6, 24).rotateY(Math.PI / 2), pneu));
        gir.add(new Mesh(mergeGeometries([0, 1, 2, 3, 4, 5].map((k) => tubo(0.006, m.rodaRaio * 2 - 0.06, 0, 0, 0, (k * Math.PI) / 6))), cromo));
      } else {
        gir.add(new Mesh(new CylinderGeometry(m.rodaRaio, m.rodaRaio, largura, 16).rotateZ(Math.PI / 2), pneu));
        gir.add(new Mesh(new CylinderGeometry(m.rodaRaio * 0.6, m.rodaRaio * 0.6, largura + 0.02, 8).rotateZ(Math.PI / 2), aro));
      }
      gir.children.forEach((c) => (c.castShadow = true));
      g.add(gir);
      this.rodas.push(g);
      this.base.add(g);
    }
    void mx; void my; void mz;
  }

  /** carros: carroceria em caixas, cabine de vidro e detalhes de cada estilo */
  private carro(m: ModeloCarro, add: (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh) {
    const [mx, my, mz] = m.meio;
    const p = this.pintura;
    const L = mx * 2;
    // fundo da lataria um pouco acima do centro da roda: a roda aparece inteira embaixo do para-lama
    // (com o fundo abaixo do eixo a caixa escondia metade da roda e o carro parecia afundado no chão)
    const fundo = centroRodaParada(my) + m.rodaRaio * 0.4;
    const corpo = (topo: number) => caixa(L, topo - fundo, mz * 2, 0, (topo + fundo) / 2, 0);
    // altura do piso da cabine (onde começa o vidro)
    const piso = my * 0.6;
    const vidroCabine = (alt: number, comp: number, z: number, recuoTeto = 0.92) => {
      add(caixa(L * 0.9, alt, comp, 0, piso + alt / 2, z), vidro);
      add(caixa(L * 0.92, 0.06, comp * recuoTeto, 0, piso + alt + 0.03, z), p);
    };
    switch (m.estilo) {
      case 'hatch':
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.25, mz * 0.6, 0, my * 0.48, mz * 0.68)], p);
        vidroCabine(my * 1.0, mz * 1.25, -mz * 0.3, 0.95);
        break;
      case 'picape':
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.3, mz * 0.62, 0, my * 0.5, mz * 0.66)], p);
        vidroCabine(my * 1.0, mz * 0.7, mz * 0.05);
        // caçamba aberta: laterais e tampa
        add([caixa(0.06, my * 0.55, mz * 0.9, mx - 0.03, piso + my * 0.2, -mz * 0.52), caixa(0.06, my * 0.55, mz * 0.9, -mx + 0.03, piso + my * 0.2, -mz * 0.52),
          caixa(L, my * 0.55, 0.06, 0, piso + my * 0.2, -mz + 0.03)], p);
        add(caixa(L * 0.96, 0.04, mz * 0.9, 0, piso - 0.02, -mz * 0.52), preto, false);
        add(caixa(L * 1.02, 0.08, 0.12, 0, fundo + 0.04, mz + 0.02), cromo);
        break;
      case 'van':
        add([corpo(my * 0.65), caixa(L, my * 0.6, mz * 1.85, 0, my * 0.95, -mz * 0.07)], p);
        // faixa de janelas e para-brisa
        add([caixa(L * 1.01, my * 0.42, mz * 1.6, 0, my * 0.95, -mz * 0.12), caixa(L * 0.92, my * 0.5, 0.05, 0, my * 0.9, mz * 0.93)], vidro);
        add(caixa(L * 1.01, 0.12, mz * 2.01, 0, my * 0.45, 0), branco);
        break;
      case 'onibus': {
        add(corpo(my), p);
        // janelas dos dois lados, para-brisa grande, letreiro e porta
        add([caixa(L * 1.01, my * 0.55, mz * 1.75, 0, my * 0.45, -mz * 0.05), caixa(L * 0.92, my * 0.75, 0.05, 0, my * 0.25, mz + 0.01)], vidro);
        add(caixa(L * 0.8, my * 0.16, 0.06, 0, my * 0.85, mz + 0.02), new MeshStandardMaterial({ color: '#111', emissive: '#ffb020', emissiveIntensity: 0.6 }));
        add(caixa(L * 1.015, my * 0.14, mz * 2.01, 0, -my * 0.2, 0), branco);
        add(caixa(0.05, my * 0.45 - fundo, 1.1, mx + 0.01, (my * 0.45 + fundo) / 2, mz * 0.72), vidro);
        add(caixa(L * 1.02, 0.18, 0.12, 0, fundo + 0.09, mz + 0.03), preto);
        break;
      }
      default: // sedã e táxi
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.25, mz * 0.7, 0, my * 0.48, mz * 0.62), caixa(L * 0.98, my * 0.25, mz * 0.5, 0, my * 0.48, -mz * 0.72)], p);
        vidroCabine(my * 0.95, mz * 1.0, -mz * 0.08);
        if (m.estilo === 'taxi') {
          // táxi do Rio: faixa azul na lateral e luminoso no teto
          add(caixa(L * 1.01, 0.14, mz * 1.6, 0, my * 0.1, 0), new MeshStandardMaterial({ color: '#1f4fa3', roughness: 0.5 }));
          add(caixa(0.5, 0.14, 0.2, 0, piso + my * 0.95 + 0.13, -mz * 0.08), new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6c0', emissiveIntensity: 0.5 }));
        }
    }
    const altF = m.estilo === 'onibus' ? -my * 0.55 : my * 0.2, altT = m.estilo === 'onibus' ? -my * 0.5 : my * 0.25;
    for (const lado of [1, -1]) {
      add(caixa(0.3, 0.12, 0.05, lado * (mx - 0.25), altF, mz + 0.01), farol, false);
      add(caixa(0.3, 0.12, 0.05, lado * (mx - 0.25), altT, -mz - 0.01), this.lanternas, false);
    }
  }

  /** moto: quadro, tanque, banco, guidão, escapamento e farol */
  private moto(m: ModeloCarro, add: (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh) {
    const [, my, mz] = m.meio, e = m.entreEixos, cy = -my * 0.35;
    add([caixa(0.26, 0.22, 0.55, 0, cy + 0.42, 0.12), caixa(0.2, 0.16, 0.42, 0, cy + 0.12, -0.05)], this.pintura); // tanque e carenagem
    add([caixa(0.24, 0.08, 0.6, 0, cy + 0.5, -0.32), caixa(0.1, 0.3, 0.5, 0, cy + 0.12, -0.05)], preto); // banco e motor
    add([tubo(0.025, 0.75, 0, cy + 0.3, e - 0.08, 0.35), tubo(0.025, 0.75, 0.09, cy + 0.3, e - 0.08, 0.35)], cromo); // garfo
    add(tubo(0.018, 0.62, 0, cy + 0.68, e - 0.18, 0, Math.PI / 2), cromo); // guidão
    add(tubo(0.04, 0.6, 0.15, cy + 0.12, -0.45, Math.PI / 2 - 0.15), cromo); // escapamento
    add(caixa(0.14, 0.1, 0.06, 0, cy + 0.55, e - 0.02), farol, false);
    add(caixa(0.12, 0.06, 0.04, 0, cy + 0.48, -mz + 0.02), this.lanternas, false);
    add(caixa(0.2, 0.04, 0.5, 0, cy + 0.32, -e + 0.05), this.pintura); // para-lama de trás
    this.assento.position.set(0, cy + 0.5, -0.32);
  }

  /** bicicleta: quadro de tubos, selim, guidão */
  private bike(m: ModeloCarro, add: (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh) {
    const [, my] = m.meio, e = m.entreEixos, cy = -my * 0.35;
    const t = (r: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, comp = Math.hypot(dx, dy, dz);
      const g = new CylinderGeometry(r, r, comp, 6);
      const o = new Object3D();
      o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      o.lookAt(x1, y1, z1); o.rotateX(Math.PI / 2); o.updateMatrix();
      return g.applyMatrix4(o.matrix);
    };
    const pedal = [0, cy + 0.02, -0.02] as const, selim = [0, cy + 0.55, -0.18] as const, cabeca = [0, cy + 0.52, e - 0.12] as const;
    add([
      t(0.018, ...pedal, ...selim), t(0.018, ...pedal, ...cabeca), t(0.016, ...selim, ...cabeca),
      t(0.012, ...pedal, 0, cy, -e), t(0.012, ...selim, 0, cy, -e), t(0.016, ...cabeca, 0, cy, e),
    ], this.pintura);
    add([caixa(0.12, 0.04, 0.22, 0, cy + 0.6, -0.2), tubo(0.012, 0.5, 0, cy + 0.66, e - 0.15, 0, Math.PI / 2)], preto);
    this.assento.position.set(0, cy + 0.6, -0.2);
  }

  /**
   * posições das rodas vêm da física (suspensão de verdade), giro pela velocidade.
   * `rodas(i)` devolve [x, y, z] no espaço do carro.
   */
  atualizar(dt: number, velocidade: number, esterco: number, raio: number, rodas: (i: number) => [number, number, number], freando: boolean, acelLateral = 0, acelFrente = 0) {
    this.giro += (velocidade / raio) * dt;
    if (this.duasRodas) {
      // inclina para dentro da curva como na vida real: ângulo cujo seno é a aceleração lateral sobre g
      const alvo = Math.max(-0.7, Math.min(0.7, Math.atan2(-acelLateral, 9.81)));
      this.inclinacao += (alvo - this.inclinacao) * Math.min(1, dt * 5);
      this.base.rotation.z = this.inclinacao;
      this.carroceria.rotation.set(0, 0, 0);
    } else {
      // balanço visual da carroceria pela aceleração (mola-amortecedor simples)
      const alvoRol = Math.max(-0.07, Math.min(0.07, acelLateral * 0.009));
      const alvoArf = Math.max(-0.05, Math.min(0.05, -acelFrente * 0.006));
      this.rolagem += (alvoRol - this.rolagem) * Math.min(1, dt * 6);
      this.arfagem += (alvoArf - this.arfagem) * Math.min(1, dt * 6);
      this.carroceria.rotation.set(this.arfagem, 0, this.rolagem);
    }
    const frente = this.duasRodas ? 1 : 2;
    for (let i = 0; i < this.rodas.length; i++) {
      const [x, y, z] = rodas(i);
      const r = this.rodas[i];
      // a roda fica um dedo para fora da lataria, como num carro de verdade (a física não muda)
      r.position.set(x === 0 ? 0 : x + Math.sign(x) * this.foraDaLataria, y, z);
      r.rotation.y = i < frente ? esterco : 0;
      r.children[0].rotation.x = this.giro;
    }
    this.lanternas.emissiveIntensity = freando ? 2.5 : 0.3;
  }

  /**
   * Amassa a lataria no lado da pancada. (dx, dz): direção da pancada no espaço do carro
   * (+x esquerda, +z frente), `forca` de 0 a 1. Os vértices mais para aquele lado afundam, com
   * um pouco de ruído para não ficar liso; o amassado se soma até um limite.
   */
  amassar(dx: number, dz: number, forca: number) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-6 || forca <= 0) return;
    dx /= l; dz /= l;
    const raio = 0.35 + forca * 0.9, fundoMax = 0.32, prof = Math.min(0.22, 0.05 + forca * 0.2);
    const pecas: { m: Mesh; orig: Float32Array; ox: number; oz: number }[] = [];
    // a parte mais saliente do carro inteiro naquele lado (não de cada peça: a lanterna de trás não amassa numa batida de frente)
    let tMax = -Infinity;
    for (const o of this.carroceria.children) {
      const m = o as Mesh;
      if (!m.isMesh) continue; // a porta (outro grupo) fica inteira
      const pos = m.geometry.getAttribute('position') as BufferAttribute;
      const ud = m.geometry.userData as { original?: Float32Array };
      const orig = (ud.original ??= (pos.array as Float32Array).slice());
      const ox = m.position.x, oz = m.position.z;
      for (let i = 0; i < pos.count; i++) tMax = Math.max(tMax, (orig[i * 3] + ox) * dx + (orig[i * 3 + 2] + oz) * dz);
      pecas.push({ m, orig, ox, oz });
    }
    for (const { m, orig, ox: px, oz: pz } of pecas) {
      const pos = m.geometry.getAttribute('position') as BufferAttribute;
      const arr = pos.array as Float32Array;
      let mexeu = false;
      for (let i = 0; i < pos.count; i++) {
        const ox = orig[i * 3], oy = orig[i * 3 + 1], oz = orig[i * 3 + 2];
        const t = (ox + px) * dx + (oz + pz) * dz;
        const w = Math.max(0, (t - (tMax - raio)) / raio);
        if (w <= 0) continue;
        const d = prof * w * w * (0.65 + 0.7 * ruido(ox + px, oy, oz + pz));
        let nx = arr[i * 3] - dx * d, ny = arr[i * 3 + 1] - d * 0.25, nz = arr[i * 3 + 2] - dz * d;
        // limite: nada afunda mais que fundoMax do lugar original
        const ex = nx - ox, ey = ny - oy, ez = nz - oz, e = Math.hypot(ex, ey, ez);
        if (e > fundoMax) { const k = fundoMax / e; nx = ox + ex * k; ny = oy + ey * k; nz = oz + ez * k; }
        arr[i * 3] = nx; arr[i * 3 + 1] = ny; arr[i * 3 + 2] = nz;
        mexeu = true;
      }
      if (mexeu) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
    }
  }

  /** abre a porta do motorista (0 fechada, 1 aberta): gira para fora pela dobradiça da frente */
  abrirPorta(k: number) { if (this.porta) this.porta.rotation.y = -k * 1.15; }

  /** amassado: escurece a pintura conforme o dano */
  danificar(dano: number) {
    this.pintura.roughness = 0.35 + dano * 0.5;
    this.pintura.metalness = 0.5 * (1 - dano);
  }
}
