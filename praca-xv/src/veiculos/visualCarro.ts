// Veículos desenhados por código, um desenho para cada estilo (todos inventados para o jogo):
// compacto, sedã, táxi, picape, van, ônibus, moto e bicicleta. Rodas giram e esterçam pela física;
// a carroceria balança nas curvas e freadas; moto e bicicleta inclinam para dentro da curva.
import { BufferAttribute, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, TorusGeometry, Vector3, type BufferGeometry, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centroRodaParada, type ModeloCarro } from './fisicaCarro.ts';
import type { PontosDoVeiculo } from '../humanos/piloto.ts';

const vidro = new MeshStandardMaterial({ color: '#1c2a33', roughness: 0.1, metalness: 0.4 });
const pneu = new MeshStandardMaterial({ color: '#151515', roughness: 0.9 });
const aro = new MeshStandardMaterial({ color: '#9ca0a6', roughness: 0.4, metalness: 0.7 });
const preto = new MeshStandardMaterial({ color: '#222326', roughness: 0.6 });
const cromo = new MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.25, metalness: 0.9 });
const farol = new MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff2c4', emissiveIntensity: 0.4 });
const lanterna = new MeshStandardMaterial({ color: '#8a1010', emissive: '#ff2a1a', emissiveIntensity: 0.3 });
const branco = new MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.5 });
/** vidro do carro de quem joga: deixa ver o motorista lá dentro */
const vidroClaro = new MeshStandardMaterial({ color: '#1c2a33', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38, depthWrite: false });
const forro = new MeshStandardMaterial({ color: '#2b2a2e', roughness: 0.85 });

/** caixa com a malha dividida em pedaços de ~45 cm: assim a lataria amassa onde bateu */
const seg = (d: number) => Math.max(1, Math.min(8, Math.round(d / 0.45)));
const caixa = (l: number, a: number, c: number, x = 0, y = 0, z = 0) => new BoxGeometry(l, a, c, seg(l), seg(a), seg(c)).translate(x, y, z);
/** ruído fixo pela posição (o mesmo ponto em duas faces amassa igual: sem rasgar a malha) */
const ruido = (x: number, y: number, z: number) => { const h = Math.sin(Math.round(x * 12) * 12.9898 + Math.round(y * 12) * 78.233 + Math.round(z * 12) * 37.719) * 43758.5453; return h - Math.floor(h); };
const tubo = (r: number, comp: number, x: number, y: number, z: number, rx = 0, rz = 0) => new CylinderGeometry(r, r, comp, 8).rotateX(rx).rotateZ(rz).translate(x, y, z);
type P3 = readonly [number, number, number];
/** tubo reto de `a` até `b` */
const tuboEntre = (r: number, a: P3, b: P3, lados = 6) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], comp = Math.hypot(dx, dy, dz);
  const o = new Object3D();
  o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  o.lookAt(b[0], b[1], b[2]); o.rotateX(Math.PI / 2); o.updateMatrix();
  return new CylinderGeometry(r, r, comp, lados).applyMatrix4(o.matrix);
};
const ponto = (x: number, y: number, z: number, pai: Object3D) => { const o = new Object3D(); o.position.set(x, y, z); pai.add(o); return o; };
/** voltas da roda por volta do pedal (relação de marcha média de bicicleta urbana) */
export const RELACAO_PEDAL = 2.4;
/** pedivela parado: pedal direito à frente e no alto, pronto para sair (ângulo do pedivela) */
const PEDAL_PRONTO = -2.1;
/** abaixo desta velocidade (m/s, ~1 km/h) quem pilota põe o pé no chão */
export const VEL_APOIO = 0.28;
/** quanto o volante gira por radiano de esterço das rodas */
const VOLANTE_RELACAO = 2.6;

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
  /** maçaneta da porta do motorista (anda com a porta): onde a mão pega no roubo */
  readonly macaneta: Object3D | null = null;
  /** guidão de moto e bicicleta: gira com o esterço em volta do eixo da direção (garfo, guidão e pegas juntos) */
  readonly guidao: Group | null = null;
  /** pedivela da bicicleta: gira com a velocidade; os pedais ficam sempre nivelados */
  readonly pedivela: Group | null = null;
  /** onde quem pilota encosta (selim, pegas, pedais); nos carros só depois de `mostrarMotorista` */
  pontos: PontosDoVeiculo | null = null;
  /** 0 andando, 1 parado (quem pilota moto ou bicicleta põe o pé no chão) */
  apoio = 0;
  /** ângulo do pedivela (rad) */
  anguloPedal = 0;
  /** eixo da direção no espaço da carroceria (do eixo da roda da frente para o alto da caixa de direção) */
  private eixoDirecao = new Vector3(0, 1, 0);
  private pedais: Object3D[] = [];
  private assentoBase = new Vector3();
  /** quanto o quadril sai do selim para a frente e para baixo quando apoia o pé (bicicleta) */
  private deslize: [number, number] = [0, 0];
  private chaoPe: Object3D | null = null;
  /** vidros por onde se vê quem dirige (ficam claros com o motorista à mostra) */
  private vidrosCabine: Mesh[] = [];
  private interior: Group | null = null;
  private volante: Group | null = null;
  private medidasCabine: { x: number; y: number; z: number; frente: number; piso: number; fundo: number; inclVolante: number; largura: number } | null = null;
  private pontosCarro: PontosDoVeiculo | null = null;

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
      if (mat === vidro) this.vidrosCabine.push(mesh);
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
      this.vidrosCabine.push(janela);
      (this as { porta: Group | null }).porta = porta;
      (this as { macaneta: Object3D | null }).macaneta = ponto(0.06, fundo + alt * 0.42, -comp * 0.78, porta);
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
    let cabine = { frente: mz * 0.42, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
    const vidroCabine = (alt: number, comp: number, z: number, recuoTeto = 0.92) => {
      add(caixa(L * 0.9, alt, comp, 0, piso + alt / 2, z), vidro);
      add(caixa(L * 0.92, 0.06, comp * recuoTeto, 0, piso + alt + 0.03, z), p);
    };
    switch (m.estilo) {
      case 'hatch':
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.25, mz * 0.6, 0, my * 0.48, mz * 0.68)], p);
        vidroCabine(my * 1.0, mz * 1.25, -mz * 0.3, 0.95);
        cabine = { frente: mz * 0.325, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
        break;
      case 'picape':
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.3, mz * 0.62, 0, my * 0.5, mz * 0.66)], p);
        vidroCabine(my * 1.0, mz * 0.7, mz * 0.05);
        cabine = { frente: mz * 0.4, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
        // caçamba aberta: laterais e tampa
        add([caixa(0.06, my * 0.55, mz * 0.9, mx - 0.03, piso + my * 0.2, -mz * 0.52), caixa(0.06, my * 0.55, mz * 0.9, -mx + 0.03, piso + my * 0.2, -mz * 0.52),
          caixa(L, my * 0.55, 0.06, 0, piso + my * 0.2, -mz + 0.03)], p);
        add(caixa(L * 0.96, 0.04, mz * 0.9, 0, piso - 0.02, -mz * 0.52), preto, false);
        add(caixa(L * 1.02, 0.08, 0.12, 0, fundo + 0.04, mz + 0.02), cromo);
        break;
      case 'van':
        add([corpo(my * 0.65), caixa(L, my * 0.6, mz * 1.85, 0, my * 0.95, -mz * 0.07)], p);
        // faixa de janelas e para-brisa
        add(caixa(L * 1.01, my * 0.42, mz * 1.6, 0, my * 0.95, -mz * 0.12), vidro);
        this.vidrosCabine.pop(); // as janelas do salão ficam escuras (lá atrás não tem ninguém)
        add(caixa(L * 0.92, my * 0.5, 0.05, 0, my * 0.9, mz * 0.93), vidro);
        cabine = { frente: mz * 0.9, quadril: my * 0.74 - 0.38, recuo: 0.8, incl: 0.6 };
        add(caixa(L * 1.01, 0.12, mz * 2.01, 0, my * 0.45, 0), branco);
        break;
      case 'onibus': {
        add(corpo(my), p);
        // janelas dos dois lados, para-brisa grande, letreiro e porta
        add(caixa(L * 1.01, my * 0.55, mz * 1.75, 0, my * 0.45, -mz * 0.05), vidro);
        this.vidrosCabine.pop(); // janelas dos passageiros continuam escuras
        add(caixa(L * 0.92, my * 0.75, 0.05, 0, my * 0.25, mz + 0.01), vidro);
        cabine = { frente: mz - 0.05, quadril: -my * 0.125 - 0.05, recuo: 1.0, incl: 1.0 };
        add(caixa(L * 0.8, my * 0.16, 0.06, 0, my * 0.85, mz + 0.02), new MeshStandardMaterial({ color: '#111', emissive: '#ffb020', emissiveIntensity: 0.6 }));
        add(caixa(L * 1.015, my * 0.14, mz * 2.01, 0, -my * 0.2, 0), branco);
        add(caixa(0.05, my * 0.45 - fundo, 1.1, mx + 0.01, (my * 0.45 + fundo) / 2, mz * 0.72), vidro);
        add(caixa(L * 1.02, 0.18, 0.12, 0, fundo + 0.09, mz + 0.03), preto);
        break;
      }
      default: // sedã e táxi
        add([corpo(my * 0.4), caixa(L * 0.98, my * 0.25, mz * 0.7, 0, my * 0.48, mz * 0.62), caixa(L * 0.98, my * 0.25, mz * 0.5, 0, my * 0.48, -mz * 0.72)], p);
        vidroCabine(my * 0.95, mz * 1.0, -mz * 0.08);
        cabine = { frente: mz * 0.42, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
        if (m.estilo === 'taxi') {
          // táxi do Rio: faixa azul na lateral e luminoso no teto
          add(caixa(L * 1.01, 0.14, mz * 1.6, 0, my * 0.1, 0), new MeshStandardMaterial({ color: '#1f4fa3', roughness: 0.5 }));
          add(caixa(0.5, 0.14, 0.2, 0, piso + my * 0.95 + 0.13, -mz * 0.08), new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6c0', emissiveIntensity: 0.5 }));
        }
    }
    // lugar do motorista (lado esquerdo): o interior só é montado quando alguém dirige à mostra
    this.medidasCabine = { x: mx * 0.42, y: cabine.quadril, z: cabine.frente - cabine.recuo, frente: cabine.frente, piso, fundo, inclVolante: cabine.incl, largura: L };
    const altF = m.estilo === 'onibus' ? -my * 0.55 : my * 0.2, altT = m.estilo === 'onibus' ? -my * 0.5 : my * 0.25;
    for (const lado of [1, -1]) {
      add(caixa(0.3, 0.12, 0.05, lado * (mx - 0.25), altF, mz + 0.01), farol, false);
      add(caixa(0.3, 0.12, 0.05, lado * (mx - 0.25), altT, -mz - 0.01), this.lanternas, false);
    }
  }

  /**
   * Guidão (moto e bicicleta): grupo preso no eixo da roda da frente que gira em volta do eixo
   * da direção (a linha do garfo até o alto da caixa de direção, inclinada como na vida real).
   * `alto`: alto da caixa de direção. Devolve o grupo e uma função que põe pontos dentro dele
   * a partir de coordenadas da carroceria.
   */
  private montarGuidao(frente: P3, alto: P3) {
    const g = new Group();
    g.position.set(...frente);
    this.carroceria.add(g);
    this.eixoDirecao.set(alto[0] - frente[0], alto[1] - frente[1], alto[2] - frente[2]).normalize();
    (this as { guidao: Group | null }).guidao = g;
    const rel = (q: P3): P3 => [q[0] - frente[0], q[1] - frente[1], q[2] - frente[2]];
    const malha = (geo: BufferGeometry | BufferGeometry[], mat: Material) => {
      const m = new Mesh(Array.isArray(geo) ? mergeGeometries(geo) : geo, mat);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    return { g, rel, malha };
  }

  /** pontos de quem pilota moto ou bicicleta, e o lugar do pé no chão */
  private pontosDuasRodas(assento: P3, pegas: [Object3D, Object3D], pes: [Object3D, Object3D], tronco: number, chaoPe: P3, deslize: [number, number]) {
    this.assento.position.set(...assento);
    this.assentoBase.set(...assento);
    this.deslize = deslize;
    // o pé no chão fica no espaço da física (não inclina com o veículo); a altura do chão vem das rodas
    this.chaoPe = ponto(...chaoPe, this.raiz);
    this.pontos = { assento: this.assento, pegas, pes, tronco, chao: this.chaoPe, apoio: 0 };
  }

  /** moto: quadro, tanque, banco, motor, escapamento; garfo, guidão e farol giram com a direção */
  private moto(m: ModeloCarro, add: (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh) {
    const [, my, mz] = m.meio, e = m.entreEixos, r = m.rodaRaio, eixo = centroRodaParada(my), chao = eixo - r;
    // caixa de direção com 25° de cáster (do eixo da roda da frente, para cima e para trás)
    const k = Math.tan((25 * Math.PI) / 180);
    const naDirecao = (alt: number): P3 => [0, chao + alt, e - (alt - r) * k];
    const dirBaixo = naDirecao(0.7), dirAlto = naDirecao(0.95);
    const assento: P3 = [0, chao + 0.9, -0.3];
    add([caixa(0.24, 0.2, 0.46, 0, chao + 0.9, 0.13), caixa(0.2, 0.1, 0.32, 0, chao + 0.78, -0.86), caixa(0.2, 0.04, 0.46, 0, chao + 0.69, -e + 0.02)], this.pintura); // tanque, rabeta, para-lama de trás
    add([caixa(0.26, 0.09, 0.58, 0, chao + 0.775, -0.4), caixa(0.24, 0.3, 0.42, 0, chao + 0.43, 0.02)], preto); // banco e motor
    add([
      tuboEntre(0.03, dirAlto, [0, chao + 0.62, -0.2]), tuboEntre(0.028, dirBaixo, [0, chao + 0.32, 0.12]), // quadro
      tuboEntre(0.02, [0.09, chao + 0.62, -0.2], [0.09, eixo, -e]), tuboEntre(0.02, [-0.09, chao + 0.62, -0.2], [-0.09, eixo, -e]), // balança
      tuboEntre(0.04, [-0.15, chao + 0.3, 0.05], [-0.15, chao + 0.4, -0.7]), // escapamento (lado direito)
      tuboEntre(0.012, [0.12, chao + 0.3, -0.02], [0.21, chao + 0.3, -0.02]), tuboEntre(0.012, [-0.12, chao + 0.3, -0.02], [-0.21, chao + 0.3, -0.02]), // pedaleiras
    ], cromo);
    add(caixa(0.12, 0.06, 0.04, 0, chao + 0.8, -mz + 0.02), this.lanternas, false);
    // direção: garfo, mesas, guidão com manoplas, farol e para-lama da frente
    const { rel, malha, g } = this.montarGuidao([0, eixo, e], dirAlto);
    const topoGuidao: P3 = [0, dirAlto[1] + 0.07, dirAlto[2] - 0.05];
    const pegaE: P3 = [0.33, topoGuidao[1] + 0.02, topoGuidao[2] - 0.09], pegaD: P3 = [-0.33, pegaE[1], pegaE[2]];
    malha([
      tuboEntre(0.026, rel([0.09, eixo, e]), rel([0.09, dirAlto[1], dirAlto[2]])), tuboEntre(0.026, rel([-0.09, eixo, e]), rel([-0.09, dirAlto[1], dirAlto[2]])),
      tuboEntre(0.016, rel(dirAlto), rel(topoGuidao)), tuboEntre(0.014, rel([0.24, pegaE[1], pegaE[2] + 0.03]), rel([-0.24, pegaE[1], pegaE[2] + 0.03])),
      tuboEntre(0.014, rel([0.24, pegaE[1], pegaE[2] + 0.03]), rel([0.27, pegaE[1], pegaE[2]])), tuboEntre(0.014, rel([-0.24, pegaE[1], pegaE[2] + 0.03]), rel([-0.27, pegaE[1], pegaE[2]])),
    ], cromo);
    malha([caixa(0.26, 0.05, 0.12, ...rel(dirBaixo)), caixa(0.26, 0.05, 0.12, ...rel(dirAlto)),
      tuboEntre(0.02, rel([0.27, pegaE[1], pegaE[2]]), rel([0.38, pegaE[1], pegaE[2]])), tuboEntre(0.02, rel([-0.27, pegaE[1], pegaE[2]]), rel([-0.38, pegaE[1], pegaE[2]]))], preto);
    malha(caixa(0.16, 0.04, 0.5, ...rel([0, eixo + r + 0.06, e + 0.02])), this.pintura);
    const luz = malha(caixa(0.15, 0.12, 0.08, ...rel([0, dirAlto[1] - 0.06, dirAlto[2] + 0.12])), farol);
    luz.castShadow = false;
    const pegas: [Object3D, Object3D] = [ponto(...rel(pegaE), g), ponto(...rel(pegaD), g)];
    // a planta do pé pisa na pedaleira, um pouco para fora do quadro
    const pes: [Object3D, Object3D] = [ponto(0.17, chao + 0.315, -0.02, this.carroceria), ponto(-0.17, chao + 0.315, -0.02, this.carroceria)];
    this.pontosDuasRodas(assento, pegas, pes, 0.42, [0.36, chao, -0.15], [0.03, 0.02]);
  }

  /** bicicleta urbana: quadro de tubos, selim, pedivela que gira, guidão com garfo que esterça */
  private bike(m: ModeloCarro, add: (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh) {
    const [, my] = m.meio, e = m.entreEixos, r = m.rodaRaio, eixo = centroRodaParada(my), chao = eixo - r;
    // movimento central a 29 cm do chão, um pouco atrás do meio (como numa bicicleta de verdade)
    const mc: P3 = [0, chao + 0.29, -0.07];
    // caixa de direção a 72° (do eixo da roda da frente para cima e para trás); tubo do selim a 73°
    const kd = 1 / Math.tan((72 * Math.PI) / 180), ts = (73 * Math.PI) / 180;
    const naDirecao = (alt: number): P3 => [0, chao + alt, e - (alt - r) * kd];
    const noSelim = (d: number): P3 => [0, mc[1] + d * Math.sin(ts), mc[2] - d * Math.cos(ts)];
    const dirBaixo = naDirecao(0.76), dirAlto = naDirecao(0.92), topoQuadro = noSelim(0.5), selim = noSelim(0.71);
    add([
      tuboEntre(0.019, mc, topoQuadro), tuboEntre(0.021, mc, dirBaixo), tuboEntre(0.017, topoQuadro, dirAlto), tuboEntre(0.024, dirBaixo, dirAlto),
      ...[1, -1].flatMap((l) => [tuboEntre(0.011, [l * 0.03, mc[1], mc[2]], [l * 0.06, eixo, -e]), tuboEntre(0.01, [l * 0.025, topoQuadro[1] - 0.02, topoQuadro[2]], [l * 0.06, eixo, -e])]),
      caixa(0.06, 0.012, 0.42, 0, eixo + r + 0.05, -e + 0.04), // para-lama de trás
    ], this.pintura);
    // canote e selim (largo atrás, estreito na frente)
    add([tuboEntre(0.013, topoQuadro, selim), caixa(0.15, 0.045, 0.13, 0, selim[1] + 0.02, selim[2] - 0.03), caixa(0.07, 0.04, 0.14, 0, selim[1] + 0.02, selim[2] + 0.09)], preto);
    // pedivela: eixo, coroa do lado direito, dois braços de 17 cm e os pedais (que ficam nivelados)
    const pv = new Group();
    pv.position.set(...mc);
    this.carroceria.add(pv);
    (this as { pedivela: Group | null }).pedivela = pv;
    const pecasPv = [tuboEntre(0.012, [0.085, 0, 0], [-0.085, 0, 0]), new TorusGeometry(0.09, 0.008, 4, 20).rotateY(Math.PI / 2).translate(-0.06, 0, 0)];
    const pes: Object3D[] = [];
    for (const [lado, x] of [[1, 0.085], [-1, -0.085]] as const) {
      // braço esquerdo para cima, direito para baixo (ângulo 0)
      const y = lado * 0.17;
      pecasPv.push(tuboEntre(0.011, [x, 0, 0], [x, y, 0]));
      const pedal = new Group();
      pedal.position.set(x, y, 0);
      pv.add(pedal);
      const corpo = new Mesh(mergeGeometries([caixa(0.09, 0.022, 0.07, lado * 0.055, 0, 0), tuboEntre(0.007, [0, 0, 0], [lado * 0.01, 0, 0])]), preto);
      corpo.castShadow = true;
      pedal.add(corpo);
      this.pedais.push(pedal);
      pes.push(ponto(lado * 0.06, 0.012, 0, pedal));
    }
    const mPv = new Mesh(mergeGeometries(pecasPv), cromo);
    mPv.castShadow = true;
    pv.add(mPv);
    // direção: garfo até o eixo da frente, avanço e guidão com pegas
    const { rel, malha, g } = this.montarGuidao([0, eixo, e], dirAlto);
    const avanco: P3 = [0, dirAlto[1] + 0.12, dirAlto[2] - 0.02];
    const pegaE: P3 = [0.28, avanco[1] + 0.02, avanco[2] - 0.06], pegaD: P3 = [-0.28, pegaE[1], pegaE[2]];
    malha([
      tuboEntre(0.012, rel([0.045, eixo, e]), rel([0.03, dirBaixo[1], dirBaixo[2]])), tuboEntre(0.012, rel([-0.045, eixo, e]), rel([-0.03, dirBaixo[1], dirBaixo[2]])),
      tuboEntre(0.014, rel(dirAlto), rel(avanco)),
      tuboEntre(0.011, rel([0.2, avanco[1], avanco[2]]), rel([-0.2, avanco[1], avanco[2]])),
      tuboEntre(0.011, rel([0.2, avanco[1], avanco[2]]), rel([0.24, pegaE[1], pegaE[2] + 0.02])), tuboEntre(0.011, rel([-0.2, avanco[1], avanco[2]]), rel([-0.24, pegaE[1], pegaE[2] + 0.02])),
    ], this.pintura);
    malha([tuboEntre(0.017, rel([0.235, pegaE[1], pegaE[2] + 0.015]), rel([0.33, pegaE[1], pegaE[2] - 0.01])), tuboEntre(0.017, rel([-0.235, pegaE[1], pegaE[2] + 0.015]), rel([-0.33, pegaE[1], pegaE[2] - 0.01])),
      caixa(0.06, 0.012, 0.36, ...rel([0, eixo + r + 0.05, e - 0.02]))], preto);
    const pegas: [Object3D, Object3D] = [ponto(...rel(pegaE), g), ponto(...rel(pegaD), g)];
    // o quadril (osso da bacia) fica uns 8 cm acima do selim
    const assento: P3 = [0, selim[1] + 0.045 + 0.08, selim[2] + 0.01];
    this.pontosDuasRodas(assento, pegas, [pes[0], pes[1]], 0.62, [0.34, chao, assento[2] + 0.2], [0.1, 0.12]);
  }

  /**
   * posições das rodas vêm da física (suspensão de verdade), giro pela velocidade.
   * `rodas(i)` devolve [x, y, z] no espaço do carro.
   */
  atualizar(dt: number, velocidade: number, esterco: number, raio: number, rodas: (i: number) => [number, number, number], freando: boolean, acelLateral = 0, acelFrente = 0) {
    this.giro += (velocidade / raio) * dt;
    const frente = this.duasRodas ? 1 : 2;
    let chao = 0;
    if (this.duasRodas) {
      // parado, quem pilota apoia o pé esquerdo no chão (desce devagar, sobe rápido ao sair)
      const alvoApoio = Math.abs(velocidade) < VEL_APOIO ? 1 : 0;
      this.apoio += (alvoApoio - this.apoio) * Math.min(1, dt * (alvoApoio ? 3 : 8));
      // inclina para dentro da curva como na vida real: ângulo cujo seno é a aceleração lateral
      // sobre g; parado, deita um pouco para a esquerda, para o lado do pé no chão
      const alvo = Math.max(-0.7, Math.min(0.7, Math.atan2(-acelLateral, 9.81))) * (1 - this.apoio) - 0.1 * this.apoio;
      this.inclinacao += (alvo - this.inclinacao) * Math.min(1, dt * 5);
      // gira em volta do ponto em que os pneus tocam o chão (e não do meio do quadro, que
      // levantava as rodas e as jogava para o lado nas curvas)
      chao = Math.min(rodas(0)[1], rodas(1)[1]) - raio;
      const th = this.inclinacao;
      this.base.rotation.z = th;
      this.base.position.set(chao * Math.sin(th), chao * (1 - Math.cos(th)), 0);
      this.carroceria.rotation.set(0, 0, 0);
      if (this.chaoPe) this.chaoPe.position.y = chao;
      this.assento.position.set(this.assentoBase.x, this.assentoBase.y - this.deslize[1] * this.apoio, this.assentoBase.z + this.deslize[0] * this.apoio);
      if (this.pontos) { this.pontos.apoio = this.apoio; this.pontos.giroTronco = esterco * 0.6; }
      // guidão esterça em volta do eixo da direção (o mesmo da roda da frente)
      this.guidao?.quaternion.setFromAxisAngle(this.eixoDirecao, esterco);
      if (this.pedivela) {
        if (this.apoio < 0.5) {
          // pedala com a roda de trás (para trás a catraca solta e o pedal não gira)
          if (velocidade > 0) this.anguloPedal += (velocidade / raio / RELACAO_PEDAL) * dt;
        } else {
          // parado: leva o pedal direito para a frente e para cima, pronto para sair
          const falta = Math.atan2(Math.sin(PEDAL_PRONTO - this.anguloPedal), Math.cos(PEDAL_PRONTO - this.anguloPedal));
          this.anguloPedal += falta * Math.min(1, dt * 4);
        }
        this.pedivela.rotation.x = this.anguloPedal;
        for (const p of this.pedais) p.rotation.x = -this.anguloPedal;
      }
    } else {
      // balanço visual da carroceria pela aceleração (mola-amortecedor simples)
      const alvoRol = Math.max(-0.07, Math.min(0.07, acelLateral * 0.009));
      const alvoArf = Math.max(-0.05, Math.min(0.05, -acelFrente * 0.006));
      this.rolagem += (alvoRol - this.rolagem) * Math.min(1, dt * 6);
      this.arfagem += (alvoArf - this.arfagem) * Math.min(1, dt * 6);
      this.carroceria.rotation.set(this.arfagem, 0, this.rolagem);
      // volante gira com o esterço (para a esquerda, o alto do volante vai para a esquerda)
      if (this.volante) this.volante.rotation.z = -esterco * VOLANTE_RELACAO;
    }
    void chao;
    for (let i = 0; i < this.rodas.length; i++) {
      const [x, y, z] = rodas(i);
      const r = this.rodas[i];
      // a roda fica um dedo para fora da lataria, como num carro de verdade (a física não muda)
      r.position.set(x === 0 ? 0 : x + Math.sign(x) * this.foraDaLataria, y, z);
      if (i < frente && this.duasRodas) r.quaternion.setFromAxisAngle(this.eixoDirecao, esterco);
      else r.rotation.y = i < frente ? esterco : 0;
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
    // fundo o bastante para se ver de longe na câmera do jogo (antes 5 a 25 cm sumiam no celular)
    const raio = 0.5 + forca * 1.0, fundoMax = 0.4, prof = Math.min(0.3, 0.1 + forca * 0.28);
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

  /**
   * Mostra (ou esconde) quem dirige o carro: vidros ficam claros e aparecem bancos, painel e
   * volante (montados só na primeira vez, e só neste carro). Com o motorista à mostra,
   * `pontos` diz onde ele senta, segura o volante e pisa.
   */
  mostrarMotorista(sim: boolean) {
    const c = this.medidasCabine;
    if (!c) return;
    if (sim && !this.interior) {
      const g = new Group();
      const pecas = [
        caixa(c.largura * 0.86, 0.16, 0.32, 0, c.piso - 0.05, c.frente - 0.2), // painel
        caixa(0.46, 0.09, 0.5, c.x, c.y - 0.1, c.z + 0.05), // assento do banco
      ];
      // encostos e apoios de cabeça (o do passageiro também, menos no ônibus)
      for (const x of c.largura > 2.2 ? [c.x] : [c.x, -c.x]) {
        pecas.push(new BoxGeometry(0.46, 0.62, 0.1).rotateX(-0.18).translate(x, c.y + 0.24, c.z - 0.2), caixa(0.24, 0.16, 0.08, x, c.y + 0.66, c.z - 0.3));
      }
      const fixo = new Mesh(mergeGeometries(pecas), forro);
      g.add(fixo);
      // volante: inclinado com o alto para o motorista; a coluna vai até o painel
      const base = new Group();
      base.position.set(c.x, c.y + 0.42, c.frente - 0.42);
      base.rotation.x = -c.inclVolante;
      const giro = new Group();
      giro.add(new Mesh(mergeGeometries([new TorusGeometry(0.185, 0.02, 6, 20), caixa(0.3, 0.03, 0.02), caixa(0.03, 0.12, 0.02, 0, -0.06), tubo(0.03, 0.3, 0, 0, 0.15, Math.PI / 2)]), preto));
      base.add(giro);
      g.add(base);
      this.carroceria.add(g);
      this.interior = g;
      this.volante = giro;
      // mãos no volante "dez para as duas"; pés nos pedais, no assoalho à frente
      const a = Math.PI / 6, rv = 0.185;
      const pegas: [Object3D, Object3D] = [ponto(rv * Math.cos(a), rv * Math.sin(a), 0, giro), ponto(-rv * Math.cos(a), rv * Math.sin(a), 0, giro)];
      const pes: [Object3D, Object3D] = [ponto(c.x + 0.12, c.y - 0.14, c.frente - 0.14, g), ponto(c.x - 0.1, c.y - 0.14, c.frente - 0.12, g)];
      const assento = ponto(c.x, c.y, c.z, g);
      this.pontosCarro = { assento, pegas, pes };
    }
    if (this.interior) this.interior.visible = sim;
    for (const v of this.vidrosCabine) v.material = sim ? vidroClaro : vidro;
    this.pontos = sim ? this.pontosCarro : null;
  }

  /** devolve à placa de vídeo o que é só deste veículo (malhas, pintura, lanternas); os materiais comuns ficam */
  descartar() {
    this.raiz.traverse((o) => { const g = (o as Mesh).geometry; if (g) g.dispose(); });
    this.pintura.dispose();
    this.lanternas.dispose();
  }

  /** abre a porta do motorista (0 fechada, 1 aberta): gira para fora pela dobradiça da frente */
  abrirPorta(k: number) { if (this.porta) this.porta.rotation.y = -k * 1.15; }

  /** amassado: escurece a pintura conforme o dano */
  danificar(dano: number) {
    this.pintura.roughness = 0.35 + dano * 0.5;
    this.pintura.metalness = 0.5 * (1 - dano);
  }
}
