// Física de um carro com o controlador de veículo de raios do Rapier (raycast vehicle).
//
// O chassi é um corpo rígido de verdade (bate, capota, empurra outros carros).
// As rodas não são corpos: cada uma é um raio lançado para baixo que calcula mola,
// amortecedor e atrito com o chão. É o mesmo modelo usado em muitos jogos de mundo aberto,
// porque é estável e barato mesmo com vários carros.
import { desempenho, engasgo } from './motorDano.ts';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import type { RigidBody, World, DynamicRayCastVehicleController, Collider } from '@dimforge/rapier3d-compat';

export type Estilo = 'hatch' | 'seda' | 'taxi' | 'picape' | 'van' | 'onibus' | 'moto' | 'bike';

export interface ModeloCarro {
  /** nome do modelo (inventado para o jogo) */
  nome: string;
  /** o que é, em poucas palavras, para o aviso na tela */
  tipo: string;
  estilo: Estilo;
  /** meias medidas do chassi: largura, altura, comprimento */
  meio: [number, number, number];
  massa: number;
  rodaRaio: number;
  /** distância do centro até o eixo da frente e de trás */
  entreEixos: number;
  /** força do motor (N) e velocidade máxima (m/s) */
  forcaMotor: number;
  velocidadeMax: number;
  /** aderência dos pneus (frente, trás): mais alto = gruda mais */
  aderencia: [number, number];
  /** mola (por massa) e esterço máximo (rad) */
  mola: number;
  esterco: number;
  /** 2 rodas: moto e bicicleta (o corpo não tomba; a inclinação na curva é só visual) */
  duasRodas?: boolean;
  /** peso no sorteio do trânsito (0 = só estacionado, para o jogador) */
  trafego: number;
  /** cores possíveis da pintura */
  cores: string[];
}

const CORES = ['#c9ccd1', '#1f2124', '#f4f4f4', '#8b1e22', '#1e3f73', '#5b6168', '#2d5a3c', '#b38b3a', '#6b2c56'];

/** Os veículos da Praça Viva: modelos inventados, cada um com o seu jeito de andar. */
export const MODELOS: ModeloCarro[] = [
  { nome: 'Pulga', tipo: 'compacto', estilo: 'hatch', meio: [0.82, 0.42, 1.85], massa: 950, rodaRaio: 0.3, entreEixos: 1.25, forcaMotor: 2200, velocidadeMax: 31, aderencia: [2.5, 2.3], mola: 19, esterco: 0.6, trafego: 3, cores: ['#d9462b', '#f2d14b', '#4aa3c7', '#f4f4f4', '#2d5a3c', '#c9ccd1'] },
  { nome: 'Guanabara', tipo: 'sedã', estilo: 'seda', meio: [0.9, 0.44, 2.3], massa: 1300, rodaRaio: 0.33, entreEixos: 1.45, forcaMotor: 2900, velocidadeMax: 37, aderencia: [2.4, 2.2], mola: 17, esterco: 0.55, trafego: 3, cores: CORES },
  { nome: 'Táxi carioca', tipo: 'táxi', estilo: 'taxi', meio: [0.9, 0.44, 2.3], massa: 1300, rodaRaio: 0.33, entreEixos: 1.45, forcaMotor: 2900, velocidadeMax: 35, aderencia: [2.4, 2.2], mola: 17, esterco: 0.55, trafego: 2, cores: ['#f2c318'] },
  { nome: 'Mutirão', tipo: 'picape', estilo: 'picape', meio: [0.97, 0.55, 2.6], massa: 1850, rodaRaio: 0.39, entreEixos: 1.65, forcaMotor: 3800, velocidadeMax: 32, aderencia: [2.2, 1.9], mola: 13, esterco: 0.5, trafego: 2, cores: ['#7a2a1c', '#e8e4dc', '#2b3d5e', '#3d3d3d', '#5a6b3a'] },
  { nome: 'Lotação', tipo: 'van', estilo: 'van', meio: [1.0, 0.95, 2.45], massa: 2100, rodaRaio: 0.35, entreEixos: 1.5, forcaMotor: 3400, velocidadeMax: 27, aderencia: [2.1, 2.0], mola: 14, esterco: 0.5, trafego: 2, cores: ['#f4f4f4', '#d8d2c0', '#3a6ea5', '#c9ccd1'] },
  { nome: 'Circular', tipo: 'ônibus', estilo: 'onibus', meio: [1.25, 1.4, 5.6], massa: 11000, rodaRaio: 0.52, entreEixos: 3.4, forcaMotor: 27000, velocidadeMax: 19, aderencia: [2.0, 2.0], mola: 11, esterco: 0.6, trafego: 1, cores: ['#2f6fb2', '#d33a2c', '#2e8b57'] },
  { nome: 'Corisco', tipo: 'moto', estilo: 'moto', meio: [0.32, 0.45, 1.0], massa: 240, rodaRaio: 0.31, entreEixos: 0.68, forcaMotor: 1500, velocidadeMax: 38, aderencia: [2.6, 2.4], mola: 22, esterco: 0.45, duasRodas: true, trafego: 0, cores: ['#1f2124', '#b3261e', '#e8e4dc', '#2f5aa8'] },
  { nome: 'Magrela', tipo: 'bicicleta', estilo: 'bike', meio: [0.24, 0.42, 0.85], massa: 95, rodaRaio: 0.34, entreEixos: 0.52, forcaMotor: 240, velocidadeMax: 10, aderencia: [2.2, 2.2], mola: 24, esterco: 0.5, duasRodas: true, trafego: 0, cores: ['#2a8c6a', '#e0a21b', '#c23b5a', '#2f5aa8'] },
];

export const modeloPorNome = (nome: string) => MODELOS.find((m) => m.nome === nome)!;

const SUSPENSAO = 0.28;
/** altura (no espaço do carro) onde a roda se prende: perto do fundo da caixa; nos altos (van, ônibus) o fundo fica acima do chão */
export const fixacaoRoda = (my: number) => (my > 0.5 ? -my + 0.25 : -my * 0.35);
/** centro da roda parada, no espaço do carro (a mola em repouso fica com ~15 cm) */
export const centroRodaParada = (my: number) => fixacaoRoda(my) - 0.15;

export class FisicaCarro {
  readonly corpo: RigidBody;
  readonly colisor: Collider;
  readonly veiculo: DynamicRayCastVehicleController;
  readonly modelo: ModeloCarro;
  /** volante atual, suavizado (rad) */
  esterco = 0;
  /** 0 a 1: acumula com as batidas */
  dano = 0;
  /** relógio do motor (para o engasgo) */
  private relogio = 0;

  constructor(R: Rapier, mundo: World, modelo: ModeloCarro, x: number, z: number, angulo: number) {
    this.modelo = modelo;
    const [mx, my, mz] = modelo.meio;
    const ly = fixacaoRoda(my);
    const y = modelo.rodaRaio + SUSPENSAO - ly + 0.05;
    const q = { x: 0, y: Math.sin(angulo / 2), z: 0, w: Math.cos(angulo / 2) };
    const desc = R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinearDamping(0.05).setAngularDamping(0.4).setCanSleep(false)
      // CCD: em alta velocidade o carro não atravessa grade, poste ou parede fina entre dois passos da física
      .setCcdEnabled(true);
    // moto e bicicleta: o corpo não tomba nem empina (quem equilibra é o piloto); só gira em volta do eixo vertical
    if (modelo.duasRodas) desc.enabledRotations(false, true, false);
    this.corpo = mundo.createRigidBody(desc);
    this.colisor = mundo.createCollider(
      R.ColliderDesc.cuboid(mx, my, mz)
        .setMass(modelo.massa)
        // centro de massa baixo: o carro não capota à toa nas curvas
        .setMassProperties(modelo.massa, { x: 0, y: -my * 0.6, z: 0 }, { x: modelo.massa * 0.55, y: modelo.massa * 1.1, z: modelo.massa * 0.3 }, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(0.4)
        .setRestitution(0.15)
        // PESSOA: o controle de personagem do jogador enxerga o carro (e não atravessa)
        .setCollisionGroups(grupos(GRUPO.CARRO, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO | GRUPO.PESSOA))
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(modelo.massa * 25),
      this.corpo,
    );
    this.veiculo = mundo.createVehicleController(this.corpo);
    this.veiculo.indexUpAxis = 1;
    this.veiculo.setIndexForwardAxis = 2;
    const e = modelo.entreEixos, lx = mx - 0.12;
    const rodas: [number, number, number][] = modelo.duasRodas ? [[0, ly, e], [0, ly, -e]] : [[lx, ly, e], [-lx, ly, e], [lx, ly, -e], [-lx, ly, -e]];
    this.nRodas = rodas.length;
    this.frente = modelo.duasRodas ? 1 : 2;
    rodas.forEach(([rx, ry, rz], i) => {
      this.veiculo.addWheel({ x: rx, y: ry, z: rz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, SUSPENSAO, modelo.rodaRaio);
      this.veiculo.setWheelSuspensionStiffness(i, modelo.mola);
      this.veiculo.setWheelSuspensionCompression(i, 1.9);
      this.veiculo.setWheelSuspensionRelaxation(i, 2.4);
      this.veiculo.setWheelMaxSuspensionTravel(i, 0.3);
      this.veiculo.setWheelMaxSuspensionForce(i, modelo.massa * 40);
      this.veiculo.setWheelFrictionSlip(i, i < this.frente ? modelo.aderencia[0] : modelo.aderencia[1]);
      this.veiculo.setWheelSideFrictionStiffness(i, 1.0);
    });
  }

  /** quantas rodas e quantas são da frente (esterçam) */
  readonly nRodas: number;
  private readonly frente: number;

  /**
   * acelerador: -1 (ré) a 1; direcao: -1 (direita) a 1 (esquerda); freio 0 a 1.
   * dt para suavizar o volante.
   */
  controlar(acelerador: number, direcao: number, freio: number, freioDeMao: boolean, dt: number) {
    const v = this.veiculo.currentVehicleSpeed();
    // volante mais duro em alta velocidade, como num carro de verdade
    const alvo = direcao * this.modelo.esterco * (1 / (1 + Math.abs(v) * 0.045));
    // gira o volante rápido e volta ao centro mais rápido ainda (o carro "endireita" sozinho)
    this.esterco += (alvo - this.esterco) * Math.min(1, dt * (Math.abs(alvo) < Math.abs(this.esterco) ? 10 : 7));
    this.freioDeMao = freioDeMao;
    // motor machucado: perde força e velocidade máxima, e com fumaça preta engasga
    this.relogio += dt;
    const d = desempenho(this.dano, this.modelo.velocidadeMax);
    const limite = Math.abs(v) < d.velMax;
    const forca = acelerador * this.modelo.forcaMotor * d.forca * engasgo(this.dano, this.relogio) * (limite || Math.sign(acelerador) !== Math.sign(v) ? 1 : 0);
    // acima do que o motor machucado aguenta, ele segura o carro (freio-motor), até na descida
    const excesso = this.dano <= 0.95 && Math.abs(v) > d.velMax * 1.05 + 0.5 ? 6 : 0; // motor morto só rola
    const n = this.nRodas, fr = this.frente, [aF, aT] = this.modelo.aderencia;
    // freio proporcional ao peso (o ônibus precisa de muito mais que a bicicleta)
    const escalaFreio = this.modelo.massa / 1300;
    for (let i = 0; i < n; i++) {
      const naFrente = i < fr;
      if (naFrente) this.veiculo.setWheelSteering(i, this.esterco);
      // carros: tração nas quatro, um pouco mais atrás; duas rodas: só a de trás
      const parte = this.modelo.duasRodas ? (naFrente ? 0 : 1) : naFrente ? 0.4 / fr : 0.6 / (n - fr);
      this.veiculo.setWheelEngineForce(i, forca * parte * (this.modelo.duasRodas ? 1 : 2));
      const f = (freio * 55 + (freioDeMao && !naFrente ? 90 : 0) + (acelerador === 0 && freio === 0 ? 3 : 0) + excesso) * escalaFreio * (4 / n);
      this.veiculo.setWheelBrake(i, f);
      // freio de mão solta a traseira: dá para derrapar
      this.veiculo.setWheelFrictionSlip(i, freioDeMao && !naFrente ? aT * 0.5 : naFrente ? aF : aT);
    }
    if (this.corpo.isSleeping() && (acelerador || direcao)) this.corpo.wakeUp();
  }

  private freioDeMao = false;

  passo(dt: number) {
    this.veiculo.updateVehicle(dt, undefined, grupos(GRUPO.CARRO, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO));
    if (this.capotado()) return;
    const v = this.veiculo.currentVehicleSpeed();
    const m = this.modelo.massa;
    // pressão aerodinâmica: cola no chão em alta velocidade
    this.corpo.applyImpulse({ x: 0, y: -m * 0.0035 * v * v * dt, z: 0 }, true);
    // controle de estabilidade: se o carro gira mais do que o volante pede, segura a traseira.
    // Com freio de mão puxado fica desligado, para dar para derrapar de propósito.
    if (!this.freioDeMao && Math.abs(v) > 3) {
      const pedido = (v * Math.tan(this.esterco)) / (this.modelo.entreEixos * 2);
      const giro = this.corpo.angvel().y;
      // só corta o excesso (traseira escapando); quando o pneu não dá conta, não força a curva
      const sobra = giro * pedido >= 0 ? (Math.abs(giro) > Math.abs(pedido) ? giro - pedido : 0) : giro;
      if (Math.abs(sobra) > 0.1) this.corpo.applyTorqueImpulse({ x: 0, y: -sobra * m * 0.55 * dt * 6, z: 0 }, true);
    }
  }

  velocidade(): number { return this.veiculo.currentVehicleSpeed(); }

  /** ângulo de direção (para onde a frente aponta) em volta do eixo y */
  rumo(): number {
    const q = this.corpo.rotation();
    // frente local (0,0,1) girada pelo quatérnio
    const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return Math.atan2(fx, fz);
  }

  /** capotado: o "para cima" do carro aponta para os lados ou para baixo */
  capotado(): boolean {
    const q = this.corpo.rotation();
    const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
    return upY < 0.4;
  }

  /** desvira o carro no lugar (o jogador aperta "desvirar") */
  desvirar() {
    const t = this.corpo.translation(), a = this.rumo();
    this.corpo.setTranslation({ x: t.x, y: t.y + 1.2, z: t.z }, true);
    this.corpo.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true);
    this.corpo.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.corpo.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  remover(mundo: World) {
    mundo.removeVehicleController(this.veiculo);
    mundo.removeRigidBody(this.corpo);
  }
}
