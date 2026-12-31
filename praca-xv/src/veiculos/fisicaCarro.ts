// Física de um carro com o controlador de veículo de raios do Rapier (raycast vehicle).
//
// O chassi é um corpo rígido de verdade (bate, capota, empurra outros carros).
// As rodas não são corpos: cada uma é um raio lançado para baixo que calcula mola,
// amortecedor e atrito com o chão. É o mesmo modelo usado em muitos jogos de mundo aberto,
// porque é estável e barato mesmo com vários carros.
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import type { RigidBody, World, DynamicRayCastVehicleController, Collider } from '@dimforge/rapier3d-compat';

export interface ModeloCarro {
  nome: string;
  /** meias medidas do chassi: largura, altura, comprimento */
  meio: [number, number, number];
  massa: number;
  rodaRaio: number;
  /** distância do centro até o eixo da frente e de trás */
  entreEixos: number;
  forcaMotor: number;
  velocidadeMax: number;
}

export const MODELOS: ModeloCarro[] = [
  { nome: 'compacto', meio: [0.85, 0.42, 1.95], massa: 1050, rodaRaio: 0.31, entreEixos: 1.3, forcaMotor: 2300, velocidadeMax: 30 },
  { nome: 'sedã', meio: [0.9, 0.44, 2.25], massa: 1300, rodaRaio: 0.33, entreEixos: 1.45, forcaMotor: 2900, velocidadeMax: 36 },
  { nome: 'utilitário', meio: [0.95, 0.62, 2.35], massa: 1700, rodaRaio: 0.37, entreEixos: 1.5, forcaMotor: 3400, velocidadeMax: 30 },
  { nome: 'táxi', meio: [0.9, 0.44, 2.25], massa: 1300, rodaRaio: 0.33, entreEixos: 1.45, forcaMotor: 2900, velocidadeMax: 34 },
];

const SUSPENSAO = 0.28;
const ESTERCO_MAX = 0.55;

export class FisicaCarro {
  readonly corpo: RigidBody;
  readonly colisor: Collider;
  readonly veiculo: DynamicRayCastVehicleController;
  readonly modelo: ModeloCarro;
  /** volante atual, suavizado (rad) */
  esterco = 0;
  /** 0 a 1: acumula com as batidas */
  dano = 0;

  constructor(R: Rapier, mundo: World, modelo: ModeloCarro, x: number, z: number, angulo: number) {
    this.modelo = modelo;
    const [mx, my, mz] = modelo.meio;
    const y = modelo.rodaRaio + SUSPENSAO + my * 0.2;
    const q = { x: 0, y: Math.sin(angulo / 2), z: 0, w: Math.cos(angulo / 2) };
    this.corpo = mundo.createRigidBody(
      // CCD: em alta velocidade o carro não atravessa grade, poste ou parede fina entre dois passos da física
      R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinearDamping(0.05).setAngularDamping(0.4).setCanSleep(false).setCcdEnabled(true),
    );
    this.colisor = mundo.createCollider(
      R.ColliderDesc.cuboid(mx, my, mz)
        .setMass(modelo.massa)
        // centro de massa baixo: o carro não capota à toa nas curvas
        .setMassProperties(modelo.massa, { x: 0, y: -my * 0.6, z: 0 }, { x: modelo.massa * 0.55, y: modelo.massa * 1.1, z: modelo.massa * 0.3 }, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(0.4)
        .setRestitution(0.15)
        .setCollisionGroups(grupos(GRUPO.CARRO, GRUPO.CHAO | GRUPO.PREDIO | GRUPO.CARRO))
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(modelo.massa * 25),
      this.corpo,
    );
    this.veiculo = mundo.createVehicleController(this.corpo);
    this.veiculo.indexUpAxis = 1;
    this.veiculo.setIndexForwardAxis = 2;
    const e = modelo.entreEixos, lx = mx - 0.12, ly = -my * 0.35;
    const rodas: [number, number, number][] = [[lx, ly, e], [-lx, ly, e], [lx, ly, -e], [-lx, ly, -e]];
    rodas.forEach(([rx, ry, rz], i) => {
      this.veiculo.addWheel({ x: rx, y: ry, z: rz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, SUSPENSAO, modelo.rodaRaio);
      this.veiculo.setWheelSuspensionStiffness(i, 17);
      this.veiculo.setWheelSuspensionCompression(i, 1.9);
      this.veiculo.setWheelSuspensionRelaxation(i, 2.4);
      this.veiculo.setWheelMaxSuspensionTravel(i, 0.3);
      this.veiculo.setWheelMaxSuspensionForce(i, modelo.massa * 40);
      this.veiculo.setWheelFrictionSlip(i, i < 2 ? 2.4 : 2.2);
      this.veiculo.setWheelSideFrictionStiffness(i, 1.0);
    });
  }

  /**
   * acelerador: -1 (ré) a 1; direcao: -1 (direita) a 1 (esquerda); freio 0 a 1.
   * dt para suavizar o volante.
   */
  controlar(acelerador: number, direcao: number, freio: number, freioDeMao: boolean, dt: number) {
    const v = this.veiculo.currentVehicleSpeed();
    // volante mais duro em alta velocidade, como num carro de verdade
    const alvo = direcao * ESTERCO_MAX * (1 / (1 + Math.abs(v) * 0.045));
    // gira o volante rápido e volta ao centro mais rápido ainda (o carro "endireita" sozinho)
    this.esterco += (alvo - this.esterco) * Math.min(1, dt * (Math.abs(alvo) < Math.abs(this.esterco) ? 10 : 7));
    this.freioDeMao = freioDeMao;
    const quebrado = this.dano > 0.95;
    const limite = Math.abs(v) < this.modelo.velocidadeMax * (1 - this.dano * 0.5);
    const forca = quebrado ? 0 : acelerador * this.modelo.forcaMotor * (limite || Math.sign(acelerador) !== Math.sign(v) ? 1 : 0);
    for (let i = 0; i < 4; i++) {
      if (i < 2) this.veiculo.setWheelSteering(i, this.esterco);
      // tração nas quatro, um pouco mais atrás
      this.veiculo.setWheelEngineForce(i, forca * (i < 2 ? 0.4 : 0.6));
      const f = freio * 55 + (freioDeMao && i >= 2 ? 90 : 0) + (acelerador === 0 && freio === 0 ? 3 : 0);
      this.veiculo.setWheelBrake(i, f);
      // freio de mão solta a traseira: dá para derrapar
      this.veiculo.setWheelFrictionSlip(i, freioDeMao && i >= 2 ? 1.1 : i < 2 ? 2.4 : 2.2);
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
