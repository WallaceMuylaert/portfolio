// Veículos desenhados por código, um desenho para cada estilo (todos inventados para o jogo):
// compacto, sedã, táxi, picape, van, ônibus, moto e bicicleta. Carros, vans e ônibus têm a
// lataria lisa de formasCarro.ts (perfil com capô, para-brisa inclinado, colunas, teto
// abaulado e arcos das rodas) e os materiais de pinturaCarro.ts (verniz, vidro, cromo,
// pneu com banda). Rodas giram e esterçam pela física; a carroceria balança nas curvas e
// freadas; moto e bicicleta inclinam para dentro da curva.
//
// Desempenho: as malhas de cada modelo são montadas uma vez e divididas entre todos os carros
// iguais (cada carro só guarda o que é dele: amassados, pintura batida, interior). Amassar copia
// a malha antes de mexer; descartar só libera o que é dividido quando o último carro sai.
import { BufferAttribute, BoxGeometry, CylinderGeometry, Group, Mesh, Object3D, TorusGeometry, Vector3, type BufferGeometry, type Material, type MeshPhysicalMaterial, type MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centroRodaParada, type ModeloCarro } from './fisicaCarro.ts';
import { geometriaRoda, montarForma, type PecasForma } from './formasCarro.ts';
import {
  SINAIS, borracha, corDeSujeira, cromo, desgastar, farol, forro, forroDentro, lanternaAcesa, lanternaApagada, materialRoda, pegarPintura, plastico, preto,
  soltarPintura, sorteio, variarCor, vidro, vidroClaro,
} from './pinturaCarro.ts';
import type { PontosDoVeiculo } from '../humanos/piloto.ts';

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

// ------------------------------------------------------------------ malhas divididas por modelo

/** geometrias divididas entre carros (não são de um carro só) */
const compartilhadas = new WeakSet<BufferGeometry>();
/** a geometria é dividida entre vários carros (amassar copia antes; descartar não libera) */
export const geometriaCompartilhada = (g: BufferGeometry) => compartilhadas.has(g);

interface PecasModelo {
  forma: PecasForma | null;
  /** lataria, saias e porta, limpas e sujas de barro (só as pintadas mudam) */
  limpo: Map<string, BufferGeometry>;
  sujo: Map<string, BufferGeometry>;
  /** roda do lado esquerdo e do direito (a face do aro fica para fora) */
  rodas: [BufferGeometry, BufferGeometry] | null;
  usuarios: number;
}
const modelos = new Map<string, PecasModelo>();
const chaveModelo = (m: ModeloCarro) => `${m.nome}|${m.tipo}|${m.estilo}|${m.meio.join(',')}|${m.rodaRaio}|${m.entreEixos}`;
const PINTADAS = new Set(['pintura', 'faixa', 'chassiPintura', 'portaChapa', 'portaFaixa']);

function pecasDoModelo(m: ModeloCarro): PecasModelo {
  const k = chaveModelo(m);
  let p = modelos.get(k);
  if (p) return p;
  const largura = larguraRoda(m);
  const forma = m.duasRodas ? null : montarForma(m);
  const limpo = new Map<string, BufferGeometry>(), sujo = new Map<string, BufferGeometry>();
  const guardar = (pre: string, geos: Map<string, BufferGeometry>, desloc: readonly [number, number, number] = [0, 0, 0]) => {
    for (const [ch, g] of geos) {
      if (PINTADAS.has(ch)) {
        limpo.set(pre + ch, corDeSujeira(g, forma!.forma, 0));
        sujo.set(pre + ch, corDeSujeira(g.clone(), forma!.forma, 0.85, desloc));
      } else limpo.set(pre + ch, g);
    }
  };
  if (forma) {
    guardar('', forma.geos);
    guardar('chassi:', forma.chassi);
    if (forma.porta) guardar('porta:', forma.porta.geos, forma.porta.dobradica);
  }
  const rodas: [BufferGeometry, BufferGeometry] | null = m.estilo === 'bike' ? null
    : m.estilo === 'moto' ? ((g) => [g, g] as [BufferGeometry, BufferGeometry])(geometriaRoda(m.rodaRaio, largura, 1, true, 6))
    : [geometriaRoda(m.rodaRaio, largura, 1), geometriaRoda(m.rodaRaio, largura, -1)];
  p = { forma, limpo, sujo, rodas, usuarios: 0 };
  for (const g of [...limpo.values(), ...sujo.values(), ...(rodas ?? [])]) compartilhadas.add(g);
  modelos.set(k, p);
  return p;
}

const larguraRoda = (m: ModeloCarro) => (m.estilo === 'bike' ? 0.05 : m.estilo === 'moto' ? 0.14 : m.estilo === 'onibus' ? 0.32 : 0.24);

/**
 * lugar do motorista de cada estilo (o mesmo de antes, que o piloto e os testes usam; só a van
 * senta um pouco mais para trás, para o painel caber atrás do para-brisa inclinado)
 */
function cabineDe(m: ModeloCarro) {
  const [, my, mz] = m.meio, piso = my * 0.6;
  switch (m.estilo) {
    case 'hatch': return { frente: mz * 0.325, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
    case 'picape': return { frente: mz * 0.4, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
    case 'van': return { frente: mz * (2.1 / 2.45), quadril: my * 0.74 - 0.38, recuo: 0.8, incl: 0.6 };
    case 'onibus': return { frente: mz - 0.05, quadril: -my * 0.125 - 0.05, recuo: 1.0, incl: 1.0 };
    default: return { frente: mz * 0.42, quadril: piso - 0.4, recuo: 0.85, incl: 0.45 };
  }
}

let sementes = 0;
/** semente do próximo carro (cada carro novo sai com uma variação de cor e sujeira) */
const proximaSemente = () => (Math.imul(++sementes, 2654435761) >>> 0);

type Add = (g: BufferGeometry | BufferGeometry[], mat: Material, sombra?: boolean) => Mesh;

export class VisualCarro {
  readonly raiz = new Group();
  /** tudo que inclina junto (moto e bicicleta deitam na curva) */
  readonly base = new Group();
  /** a carroceria balança sobre as rodas (inclina nas curvas, afunda na freada) */
  readonly carroceria = new Group();
  readonly rodas: Group[] = [];
  /** onde o piloto senta (moto e bicicleta mostram o piloto) */
  readonly assento = new Object3D();
  /** material das lanternas agora (apagadas ou acesas na freada; divididos entre os carros) */
  get lanternas(): MeshStandardMaterial { return this.freandoAgora ? lanternaAcesa : lanternaApagada; }
  private freandoAgora = false;
  private malhasLanterna: Mesh[] = [];
  private rolagem = 0;
  private arfagem = 0;
  private inclinacao = 0;
  /** pintura deste carro: a dividida pela cor, ou uma cópia só dele depois de batido */
  private pintura: MeshPhysicalMaterial;
  private pinturaPropria = false;
  private pinturaFaixa: MeshPhysicalMaterial | null = null;
  private malhasPintura: Mesh[] = [];
  private modelo: PecasModelo;
  private descartado = false;
  /** saias e para-choques de baixo (amassam junto; ficam abaixo da lataria) */
  private chassi: Group | null = null;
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

  /**
   * `cor`: a cor de fábrica (cada carro sai com uma variação pequena dela); `semente` fixa a
   * variação e a sujeira (sem ela, cada carro novo sorteia a sua).
   */
  constructor(m: ModeloCarro, cor: string, semente = proximaSemente()) {
    this.duasRodas = !!m.duasRodas;
    const rnd = sorteio(semente);
    this.modelo = pecasDoModelo(m);
    this.modelo.usuarios++;
    this.pintura = pegarPintura(variarCor(cor, rnd), !this.duasRodas);
    this.raiz.add(this.base);
    this.base.add(this.carroceria);
    this.carroceria.add(this.assento);
    const add: Add = (g, mat, sombra = true) => {
      const mesh = new Mesh(Array.isArray(g) ? mergeGeometries(g) : g, mat);
      mesh.castShadow = sombra;
      this.carroceria.add(mesh);
      if (mat === this.pintura) this.malhasPintura.push(mesh);
      if (mat === lanternaApagada) this.malhasLanterna.push(mesh);
      return mesh;
    };
    switch (m.estilo) {
      case 'moto': this.moto(m, add); break;
      case 'bike': this.bike(m, add); break;
      default: this.carro(m, rnd);
    }
    // rodas
    const largura = larguraRoda(m);
    // física prende a roda 12 cm para dentro; o desenho põe a face da roda rente à lataria
    this.foraDaLataria = m.duasRodas ? 0 : 0.12 - largura / 2 + 0.03;
    for (let i = 0; i < (m.duasRodas ? 2 : 4); i++) {
      const g = new Group(), gir = new Group();
      if (m.estilo === 'bike') {
        gir.add(new Mesh(new TorusGeometry(m.rodaRaio - 0.02, 0.025, 6, 24).rotateY(Math.PI / 2), borracha));
        gir.add(new Mesh(mergeGeometries([0, 1, 2, 3, 4, 5].map((k) => tubo(0.006, m.rodaRaio * 2 - 0.06, 0, 0, 0, (k * Math.PI) / 6))), cromo));
      } else {
        // pneu e aro numa malha só (as da esquerda com o aro para +x, as da direita para -x)
        gir.add(new Mesh(this.modelo.rodas![m.duasRodas || i % 2 === 0 ? 0 : 1], materialRoda()));
      }
      gir.children.forEach((c) => (c.castShadow = true));
      g.add(gir);
      this.rodas.push(g);
      this.base.add(g);
    }
  }

  /** carros, vans e ônibus: lataria lisa dividida por modelo, porta do motorista e cabine */
  private carro(m: ModeloCarro, rnd: () => number) {
    const [mx, my] = m.meio;
    const P = this.modelo, forma = P.forma!;
    // uns 4 em cada 10 carros andam com barro perto das rodas
    const sujo = rnd() < 0.4;
    const geo = (ch: string) => (sujo ? P.sujo.get(ch) : undefined) ?? P.limpo.get(ch);
    if (forma.corFaixa) this.pinturaFaixa = pegarPintura(forma.corFaixa, true);
    const material = (ch: string): Material => {
      switch (ch) {
        case 'pintura': case 'chassiPintura': case 'portaChapa': return this.pintura;
        case 'faixa': case 'portaFaixa': return this.pinturaFaixa ?? this.pintura;
        case 'vidro': case 'vidroFundo': case 'portaJanela': return vidro;
        case 'cromo': return cromo;
        case 'farol': return farol;
        case 'lanterna': return lanternaApagada;
        default: return SINAIS[ch] ?? plastico;
      }
    };
    const malha = (pai: Object3D, ch: string, nome: string) => {
      const g = geo(nome);
      if (!g) return null;
      const mat = material(ch);
      const mesh = new Mesh(g, mat);
      mesh.castShadow = !(ch in SINAIS) && ch !== 'farol' && ch !== 'lanterna' && ch !== 'cromo' && ch !== 'faixa';
      mesh.name = ch;
      pai.add(mesh);
      if (mat === this.pintura) this.malhasPintura.push(mesh);
      if (mat === lanternaApagada) this.malhasLanterna.push(mesh);
      if (ch === 'vidro' || ch === 'portaJanela') this.vidrosCabine.push(mesh);
      return mesh;
    };
    for (const ch of forma.geos.keys()) malha(this.carroceria, ch, ch);
    // saias e para-choques de baixo: num grupo à parte (não são a lataria que esconde a roda)
    const chassi = new Group();
    chassi.name = 'chassi';
    for (const ch of forma.chassi.keys()) { const mm = malha(chassi, ch, 'chassi:' + ch); if (mm) mm.receiveShadow = false; }
    this.carroceria.add(chassi);
    this.chassi = chassi;
    if (forma.porta) {
      // porta do motorista: pedaço da própria lataria, com a dobradiça na frente
      const porta = new Group();
      porta.position.set(...forma.porta.dobradica);
      for (const ch of forma.porta.geos.keys()) malha(porta, ch, 'porta:' + ch);
      this.carroceria.add(porta);
      (this as { porta: Group | null }).porta = porta;
      (this as { macaneta: Object3D | null }).macaneta = ponto(...forma.porta.macaneta, porta);
    }
    // lugar do motorista (lado esquerdo): o interior só é montado quando alguém dirige à mostra
    const cabine = cabineDe(m), piso = my * 0.6;
    const fundo = centroRodaParada(my) + m.rodaRaio * 0.4;
    this.medidasCabine = { x: mx * 0.42, y: cabine.quadril, z: cabine.frente - cabine.recuo, frente: cabine.frente, piso, fundo, inclVolante: cabine.incl, largura: mx * 2 };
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
      if (mat === this.pintura) this.malhasPintura.push(m);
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
    add(caixa(0.12, 0.06, 0.04, 0, chao + 0.8, -mz + 0.02), lanternaApagada, false);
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
    if (freando !== this.freandoAgora) {
      this.freandoAgora = freando;
      for (const l of this.malhasLanterna) l.material = this.lanternas;
    }
  }
  /** pedaços da lataria que amassam, com o deslocamento de cada um no espaço da carroceria (porta fechada) */
  private lataria() {
    const out: { m: Mesh; ox: number; oz: number }[] = [];
    const juntar = (pai: Object3D, ox: number, oz: number) => {
      for (const o of pai.children) if ((o as Mesh).isMesh) out.push({ m: o as Mesh, ox: ox + o.position.x, oz: oz + o.position.z });
    };
    juntar(this.carroceria, 0, 0);
    if (this.chassi) juntar(this.chassi, this.chassi.position.x, this.chassi.position.z);
    if (this.porta) juntar(this.porta, this.porta.position.x, this.porta.position.z);
    return out;
  }

  /**
   * Amassa a lataria no lado da pancada. (dx, dz): direção da pancada no espaço do carro
   * (+x esquerda, +z frente), `forca` de 0 a 1. Os vértices mais para aquele lado afundam, com
   * um pouco de ruído para não ficar liso; o amassado se soma até um limite. A malha dividida
   * com outros carros é copiada antes (só este carro fica amassado).
   */
  amassar(dx: number, dz: number, forca: number) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-6 || forca <= 0) return;
    dx /= l; dz /= l;
    // fundo o bastante para se ver de longe na câmera do jogo (antes 5 a 25 cm sumiam no celular)
    const raio = 0.5 + forca * 1.0, fundoMax = 0.4, prof = Math.min(0.3, 0.1 + forca * 0.28);
    const pecas: { m: Mesh; orig: ArrayLike<number>; ox: number; oz: number }[] = [];
    // a parte mais saliente do carro inteiro naquele lado (não de cada peça: a lanterna de trás não amassa numa batida de frente)
    let tMax = -Infinity;
    for (const { m, ox, oz } of this.lataria()) {
      const g = m.geometry, pos = g.getAttribute('position') as BufferAttribute;
      // a dividida nunca muda: ela mesma é o original
      const orig = compartilhadas.has(g) ? (pos.array as Float32Array) : ((g.userData as { original?: Float32Array }).original ??= (pos.array as Float32Array).slice());
      for (let i = 0; i < pos.count; i++) tMax = Math.max(tMax, (orig[i * 3] + ox) * dx + (orig[i * 3 + 2] + oz) * dz);
      pecas.push({ m, orig, ox, oz });
    }
    for (const { m, orig, ox: px, oz: pz } of pecas) {
      let pos: BufferAttribute | null = null, arr: Float32Array | null = null;
      const n = orig.length / 3;
      for (let i = 0; i < n; i++) {
        const ox = orig[i * 3], oy = orig[i * 3 + 1], oz = orig[i * 3 + 2];
        const t = (ox + px) * dx + (oz + pz) * dz;
        const w = Math.max(0, (t - (tMax - raio)) / raio);
        if (w <= 0) continue;
        if (!arr) {
          // primeira mexida: copia a malha dividida (as outras cópias do modelo ficam inteiras)
          if (compartilhadas.has(m.geometry)) {
            const g = m.geometry.clone();
            g.userData = { original: orig };
            m.geometry = g;
          }
          pos = m.geometry.getAttribute('position') as BufferAttribute;
          arr = pos.array as Float32Array;
        }
        const d = prof * w * w * (0.65 + 0.7 * ruido(ox + px, oy, oz + pz));
        let nx = arr[i * 3] - dx * d, ny = arr[i * 3 + 1] - d * 0.25, nz = arr[i * 3 + 2] - dz * d;
        // limite: nada afunda mais que fundoMax do lugar original
        const ex = nx - ox, ey = ny - oy, ez = nz - oz, e = Math.hypot(ex, ey, ez);
        if (e > fundoMax) { const k = fundoMax / e; nx = ox + ex * k; ny = oy + ey * k; nz = oz + ez * k; }
        arr[i * 3] = nx; arr[i * 3 + 1] = ny; arr[i * 3 + 2] = nz;
      }
      if (pos) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); }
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
      // caixa do interior vista por dentro: assoalho e forro das portas (sem ela se via o chão pelo vidro)
      const chao = Math.max(c.y - 0.2, c.fundo + 0.02), meiaL = c.largura / 2 - 0.12, topo = c.piso + 0.02;
      const zTras = c.largura > 2.2 ? c.z - 0.9 : c.z - 1.3, zFrente = c.frente - 0.05;
      g.add(new Mesh(new BoxGeometry(meiaL * 2, topo - chao, zFrente - zTras).translate(0, (topo + chao) / 2, (zFrente + zTras) / 2), forroDentro));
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

  /**
   * Devolve à placa de vídeo o que é só deste veículo (amassados, interior, pintura batida).
   * O que é dividido pelo modelo (malhas, rodas) e pela cor (pintura) só é liberado quando o
   * último carro igual sai; os objetos continuam guardados e voltam a ser enviados se outro
   * carro daquele modelo aparecer.
   */
  descartar() {
    if (this.descartado) return;
    this.descartado = true;
    const ultimo = --this.modelo.usuarios <= 0;
    if (ultimo) this.modelo.usuarios = 0;
    this.raiz.traverse((o) => { const g = (o as Mesh).geometry; if (g && (ultimo || !compartilhadas.has(g))) g.dispose(); });
    if (ultimo) for (const g of [...this.modelo.limpo.values(), ...this.modelo.sujo.values(), ...(this.modelo.rodas ?? [])]) g.dispose();
    if (this.pinturaPropria) this.pintura.dispose(); else soltarPintura(this.pintura);
    if (this.pinturaFaixa) soltarPintura(this.pinturaFaixa);
  }

  /** abre a porta do motorista (0 fechada, 1 aberta): gira para fora pela dobradiça da frente */
  abrirPorta(k: number) { if (this.porta) this.porta.rotation.y = -k * 1.15; }

  /** amassado: a pintura perde o brilho do verniz conforme o dano (cópia só deste carro) */
  danificar(dano: number) {
    if (dano <= 0 && !this.pinturaPropria) return;
    if (!this.pinturaPropria) {
      const propria = this.pintura.clone();
      propria.userData = { ...this.pintura.userData };
      soltarPintura(this.pintura);
      this.pintura = propria;
      this.pinturaPropria = true;
      for (const m of this.malhasPintura) m.material = propria;
    }
    desgastar(this.pintura, Math.min(1, Math.max(0, dano)));
  }
}
