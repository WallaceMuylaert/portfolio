// PC gamer em 3D (three.js). Recebe um <canvas> e devolve controles: luz, ligar e desmontar.
import {
  AdditiveBlending, NormalBlending, AmbientLight, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Group, HalfFloatType, InstancedMesh, LatheGeometry, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping,
  PerspectiveCamera, PMREMGenerator, Path, PlaneGeometry, PointLight, Scene, ShaderMaterial, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
  type BufferGeometry, type Material, type Object3D,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { NIVEIS, criaRitmo } from './qualidade';

interface Opcoes {
  cor?: string;
  camera?: { alvo?: [number, number, number]; angulo?: number; distancia?: number; altura?: number };
  quieto?: boolean;
  claro?: boolean;
  nivel?: number; // 0 leve, 1 médio, 2 alto (src/lib/qualidade.ts)
}

// Peças no tema escuro e no claro: gabinete, detalhes, peças pretas, placas e pás.
const PALETAS = {
  escuro: { metal: '#171b21', metalClaro: '#59626d', preto: '#0b0d10', placa: '#12161c', pa: '#5b6772' },
  claro: { metal: '#dde3ea', metalClaro: '#8d98a5', preto: '#4a5561', placa: '#77838f', pa: '#eef2f6' },
};

export type PC3D = ReturnType<typeof criaPC>;

export function criaPC(canvas: HTMLCanvasElement, { cor = '#19e68c', camera: vista, quieto = false, claro: comecaClaro = false, nivel: nivelInicial = 2 }: Opcoes = {}) {
  let nivel = Math.max(0, Math.min(NIVEIS.length - 1, nivelInicial));
  // O antisserrilhado da tela só pode ser escolhido agora; nos níveis menores ele fica com o pós-processamento ou some.
  const renderer = new WebGLRenderer({ canvas, antialias: NIVEIS[nivel].amostras > 0, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  const cena = new Scene();
  cena.background = new Color();
  const pmrem = new PMREMGenerator(renderer);
  const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  cena.environment = ambiente;
  const cam = new PerspectiveCamera(28, 1, 0.1, 60);

  const metal = new MeshStandardMaterial({ color: '#171b21', metalness: 0.75, roughness: 0.42 });
  const metalClaro = new MeshStandardMaterial({ color: '#59626d', metalness: 0.9, roughness: 0.3 });
  const preto = new MeshStandardMaterial({ color: '#0b0d10', metalness: 0.3, roughness: 0.65 });
  const placa = new MeshStandardMaterial({ color: '#12161c', metalness: 0.35, roughness: 0.6 });
  const pa = new MeshStandardMaterial({ color: '#5b6772', roughness: 0.5, transparent: true, opacity: 0.82, side: DoubleSide });
  // vidro: só um reflexo diagonal suave, para não esbranquiçar as peças
  const reflexo = document.createElement('canvas');
  reflexo.width = reflexo.height = 256;
  const rx = reflexo.getContext('2d')!, gr = rx.createLinearGradient(20, 0, 236, 200);
  [[0, 0.1], [0.24, 0.07], [0.25, 0.015], [0.4, 0.01], [0.41, 0.045], [0.5, 0.03], [0.51, 0], [1, 0]].forEach(([p, a]) => gr.addColorStop(p, `rgba(210,228,255,${a})`));
  rx.fillStyle = gr;
  rx.fillRect(0, 0, 256, 256);
  const texReflexo = new CanvasTexture(reflexo);
  const vidro = new MeshBasicMaterial({ map: texReflexo, transparent: true, depthWrite: false });
  const luz = new MeshBasicMaterial({ color: cor, toneMapped: false });
  const luzes: PointLight[] = [];
  const descarta: Material[] = [];

  const pc = new Group();
  cena.add(pc);
  const poe = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, pai: Object3D = pc) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    pai.add(m);
    return m;
  };
  const caixa = (l: number, a: number, p: number, r = 0.03) => new RoundedBoxGeometry(l, a, p, 3, Math.min(r, l / 2.1, a / 2.1, p / 2.1));

  // gabinete: x é o comprimento, y a altura, z a largura (o vidro fica em +z e em +x)
  const L = 4.2, A = 4.3, P = 2.3;
  poe(caixa(L, 0.16, P, 0.06), metal, 0, -A / 2, 0);
  poe(caixa(L, 0.16, P, 0.06), metal, 0, A / 2, 0);
  poe(caixa(0.12, A, P, 0.04), metal, -L / 2 + 0.06, 0, 0);
  poe(caixa(L, A, 0.08, 0.03), metal, 0, 0, -P / 2 + 0.04);
  for (const z of [-P / 2 + 0.06, P / 2 - 0.06]) poe(caixa(0.12, A, 0.1, 0.03), metal, L / 2 - 0.06, 0, z);
  for (const x of [-1.6, 1.6]) for (const z of [-0.8, 0.8]) poe(caixa(0.5, 0.14, 0.3, 0.05), preto, x, -A / 2 - 0.14, z);
  poe(caixa(L - 0.2, 0.6, P - 0.35, 0.04), placa, -0.02, -A / 2 + 0.38, -0.1); // cobertura da fonte
  poe(new PlaneGeometry(L - 0.12, A - 0.16), vidro, 0, 0, P / 2 - 0.02);
  const frente = poe(new PlaneGeometry(P - 0.1, A - 0.16), vidro, L / 2 - 0.02, 0, 0);
  frente.rotation.y = Math.PI / 2;
  // friso de luz na base
  poe(caixa(L - 0.3, 0.025, 0.02, 0.01), luz, 0, -A / 2 + 0.11, P / 2 + 0.005);
  // grade do topo
  const furos = new InstancedMesh(new BoxGeometry(0.05, 0.02, P - 0.6), preto, 44);
  for (let i = 0; i < 44; i++) furos.setMatrixAt(i, new Matrix4().makeTranslation(-1.75 + i * 0.081, A / 2 + 0.081, 0));
  pc.add(furos);

  // ventoinha virada para +z, 1 de lado
  const forma = new Shape();
  const m = 0.5, r = 0.09;
  forma.moveTo(-m + r, -m).lineTo(m - r, -m).quadraticCurveTo(m, -m, m, -m + r).lineTo(m, m - r).quadraticCurveTo(m, m, m - r, m)
    .lineTo(-m + r, m).quadraticCurveTo(-m, m, -m, m - r).lineTo(-m, -m + r).quadraticCurveTo(-m, -m, -m + r, -m);
  const furo = new Path();
  furo.absarc(0, 0, 0.455, 0, Math.PI * 2, true);
  forma.holes.push(furo);
  const gMoldura = new ExtrudeGeometry(forma, { depth: 0.2, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 40 });
  gMoldura.translate(0, 0, -0.1);
  const pas = new Shape();
  pas.moveTo(0.13, -0.05).bezierCurveTo(0.24, -0.16, 0.36, -0.14, 0.43, -0.03).bezierCurveTo(0.44, 0.06, 0.43, 0.12, 0.41, 0.16).bezierCurveTo(0.33, 0.05, 0.24, 0.05, 0.13, 0.07);
  const gPa = new ExtrudeGeometry(pas, { depth: 0.012, bevelEnabled: false, curveSegments: 14 });
  const gAro = new TorusGeometry(0.462, 0.016, 10, 72), gCubo = new CylinderGeometry(0.14, 0.14, 0.14, 40), gMiolo = new TorusGeometry(0.105, 0.008, 8, 48);
  const gFundo = new CylinderGeometry(0.455, 0.455, 0.01, 48).rotateX(Math.PI / 2);
  const grade = new MeshStandardMaterial({ color: '#0b0d10', metalness: 0.2, roughness: 0.8 });
  const helices: Group[] = [];
  const ventoinha = (x: number, y: number, z: number, giro = 0, escala = 1) => {
    const g = new Group();
    g.position.set(x, y, z);
    g.rotation.y = giro;
    g.scale.setScalar(escala);
    poe(gMoldura, preto, 0, 0, 0, g);
    poe(gAro, luz, 0, 0, 0.105, g);
    poe(gAro, luz, 0, 0, -0.105, g);
    // fundo escuro atrás das pás, para elas aparecerem também no gabinete branco
    poe(gFundo, grade, 0, 0, -0.1, g);
    const h = new Group();
    for (let i = 0; i < 9; i++) {
      const b = new Mesh(gPa, pa);
      const eixo = new Group();
      b.rotation.x = 0.5;
      eixo.rotation.z = (i / 9) * Math.PI * 2;
      eixo.add(b);
      h.add(eixo);
    }
    const cubo = poe(gCubo, preto, 0, 0, 0, h);
    cubo.rotation.x = Math.PI / 2;
    poe(gMiolo, luz, 0, 0, 0.072, h);
    h.position.z = 0.05;
    g.add(h);
    pc.add(g);
    helices.push(h);
    return g;
  };
  // Montagem na ordem de um PC de verdade, tudo de frente para quem olha.
  const fundo = -P / 2; // parede de trás, onde a placa-mãe é presa
  // coluna de três ventoinhas à direita, encostadas e na mesma linha
  for (let i = 0; i < 3; i++) ventoinha(1.4, 1.42 - i * 1.13, fundo + 0.28, 0, 1.1);

  // placa-mãe à esquerda, com um vão para os cabos entre ela e as ventoinhas
  poe(caixa(2.46, 2.86, 0.05, 0.02), placa, -0.7, 0.04, fundo + 0.14);
  // dissipadores em volta do processador
  poe(caixa(0.2, 0.92, 0.24, 0.04), metal, -1.62, 0.62, fundo + 0.27);
  poe(caixa(0.95, 0.17, 0.24, 0.04), metal, -0.82, 1.3, fundo + 0.27);
  // processador: bomba do water cooler com tela redonda
  const bx = -0.82, by = 0.62;
  const bomba = poe(new CylinderGeometry(0.4, 0.43, 0.34, 56), metal, bx, by, fundo + 0.33);
  bomba.rotation.x = Math.PI / 2;
  poe(new TorusGeometry(0.33, 0.018, 10, 72), luz, bx, by, fundo + 0.505);
  const face = poe(new CylinderGeometry(0.3, 0.3, 0.01, 56), new MeshPhysicalMaterial({ color: '#05070a', roughness: 0.08, clearcoat: 1 }), bx, by, fundo + 0.505);
  face.rotation.x = Math.PI / 2;
  // quatro memórias ao lado do processador, na mesma altura dele
  for (let i = 0; i < 4; i++) {
    const x = -0.14 + i * 0.125;
    poe(caixa(0.085, 1.06, 0.3, 0.02), metalClaro, x, by, fundo + 0.3);
    poe(caixa(0.06, 1.04, 0.05, 0.02), luz, x, by, fundo + 0.46);
  }
  // radiador preso no teto, com duas ventoinhas embaixo dele; as mangueiras entram na ponta livre
  poe(caixa(2.66, 0.24, 1.1, 0.04), preto, -0.63, A / 2 - 0.21, -0.2);
  for (const x of [-0.66, 0.22]) {
    poe(caixa(0.85, 0.2, 1.08, 0.04), placa, x, A / 2 - 0.44, -0.2);
    poe(caixa(0.72, 0.028, 0.02, 0.01), luz, x, A / 2 - 0.44, 0.345);
  }
  const mangueira = (pontos: [number, number, number][]) => {
    poe(new TubeGeometry(new CatmullRomCurve3(pontos.map((p) => new Vector3(...p))), 48, 0.062, 14), preto, 0, 0, 0);
    const [x, y, z] = pontos[pontos.length - 1];
    poe(new CylinderGeometry(0.085, 0.085, 0.12, 24), metalClaro, x, y - 0.03, z);
  };
  const entrada = A / 2 - 0.36;
  mangueira([[bx - 0.2, by + 0.3, fundo + 0.36], [bx - 0.3, by + 0.52, fundo + 0.52], [bx - 0.44, by + 0.8, -0.35], [bx - 0.46, entrada, -0.2]]);
  mangueira([[bx - 0.32, by + 0.16, fundo + 0.36], [bx - 0.56, by + 0.4, fundo + 0.54], [bx - 0.72, by + 0.76, -0.35], [bx - 0.74, entrada, -0.2]]);

  // placa de vídeo encaixada na placa-mãe, logo abaixo do processador
  poe(caixa(2.4, 0.5, 1.0, 0.07), metal, -0.72, -0.5, -0.5);
  poe(caixa(2.41, 0.03, 0.9, 0.012), metalClaro, -0.72, -0.235, -0.5);
  poe(caixa(1.35, 0.05, 0.02, 0.01), luz, -1.05, -0.5, 0.006);
  poe(caixa(0.46, 0.2, 0.02, 0.02), metalClaro, 0.14, -0.5, 0.006);

  // cabos: saem de um conector e entram na passagem de borracha ao lado da placa-mãe
  const passagem = (y: number, a: number) => poe(caixa(0.13, a, 0.05, 0.05), preto, 0.685, y, fundo + 0.1);
  const cabo = (pontos: [number, number, number][], mat: Material) => poe(new TubeGeometry(new CatmullRomCurve3(pontos.map((p) => new Vector3(...p))), 28, 0.019, 8), mat, 0, 0, 0);
  passagem(0.62, 0.62);
  poe(caixa(0.1, 0.5, 0.14, 0.02), preto, 0.42, 0.62, fundo + 0.24);
  for (let i = 0; i < 9; i++) {
    const y = 0.42 + i * 0.05;
    cabo([[0.46, y, fundo + 0.26], [0.56, y, fundo + 0.34], [0.65, y, fundo + 0.26], [0.69, y, fundo + 0.08]], i % 2 ? metalClaro : preto);
  }
  passagem(-0.12, 0.34);
  poe(caixa(0.36, 0.09, 0.14, 0.02), preto, 0.2, -0.2, -0.62);
  for (let i = 0; i < 6; i++) {
    const x = 0.06 + i * 0.056, y = -0.24 + i * 0.045;
    cabo([[x, -0.17, -0.62], [x + 0.03, 0.02 + i * 0.012, -0.64], [0.5, 0.06 + i * 0.012, -0.78], [0.66, y + 0.06, fundo + 0.22], [0.69, y, fundo + 0.08]], i % 2 ? metalClaro : preto);
  }

  // Detalhes da placa-mãe. Peças repetidas usam InstancedMesh: muitas na tela, um desenho só para o aparelho.
  const naPlaca = fundo + 0.166;
  const repete = (geo: BufferGeometry, mat: Material, lugares: [number, number, number][]) => {
    const m = new InstancedMesh(geo, mat, lugares.length);
    lugares.forEach((p, i) => m.setMatrixAt(i, new Matrix4().makeTranslation(...p)));
    pc.add(m);
  };
  const fila = (n: number, f: (i: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => f(i));
  // trilhas do circuito, em duas camadas: a impressa na placa e a que acende com a luz
  const circuito = (desenho: (c: CanvasRenderingContext2D, linha: (...p: number[]) => void, X: (x: number) => number, Y: (y: number) => number) => void) => {
    const tela = document.createElement('canvas');
    tela.width = 1024; tela.height = 1190;
    const c = tela.getContext('2d')!;
    const X = (x: number) => ((x + 1.93) / 2.46) * 1024, Y = (y: number) => ((1.47 - y) / 2.86) * 1190;
    c.strokeStyle = c.fillStyle = '#fff';
    c.lineJoin = c.lineCap = 'round';
    const linha = (...p: number[]) => {
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(X(p[i]), Y(p[i + 1]));
      c.stroke();
      for (const i of [0, p.length - 2]) { c.beginPath(); c.arc(X(p[i]), Y(p[i + 1]), c.lineWidth * 1.7, 0, 7); c.fill(); }
    };
    desenho(c, linha, X, Y);
    const tex = new CanvasTexture(tela);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    texturas.push(tex);
    return tex;
  };
  const texturas: CanvasTexture[] = [];
  const matTrilha = new MeshStandardMaterial({ map: circuito((c, linha, X, Y) => {
    c.lineWidth = 2.4;
    for (let i = 0; i < 13; i++) linha(-0.36, 0.2 + i * 0.07, -0.29, 0.2 + i * 0.07, -0.25, 0.16 + i * 0.075, 0.33, 0.16 + i * 0.075); // processador e memórias
    for (let i = 0; i < 12; i++) linha(-1.1 + i * 0.05, 0.14, -1.1 + i * 0.05, 0.06 - (i % 3) * 0.02, -1.4 + i * 0.1, -0.16, -1.4 + i * 0.1, -0.9); // processador e placa de vídeo
    for (let i = 0; i < 9; i++) linha(-1.46, 0.24 + i * 0.09, -1.3, 0.24 + i * 0.09, -1.24, 0.3 + i * 0.075);
    for (let i = 0; i < 8; i++) linha(-1.25 + i * 0.1, 1.19, -1.25 + i * 0.1, 1.12, -1.08 + i * 0.07, 1.03);
    for (let i = 0; i < 9; i++) linha(0.42, -0.72 - i * 0.055, 0.3 - (i % 2) * 0.04, -0.72 - i * 0.055, 0.2, -0.82 - i * 0.045);
    for (let i = 0; i < 7; i++) linha(-1.85, -0.78 - i * 0.08, -1.72, -0.78 - i * 0.08, -1.66, -0.84 - i * 0.075, -0.3, -0.84 - i * 0.075);
    for (let i = 0; i < 6; i++) linha(-0.1 + i * 0.09, 1.4, -0.1 + i * 0.09, 1.3 - i * 0.012, 0.0 + i * 0.075, 1.22);
    c.lineWidth = 3; // contornos impressos, como nas placas de verdade
    c.strokeRect(X(-1.33), Y(1.13), X(-0.31) - X(-1.33), Y(0.11) - Y(1.13));
    c.strokeRect(X(-0.24), Y(1.19), X(0.34) - X(-0.24), Y(0.05) - Y(1.19));
    for (const [x, y] of [[-1.86, 1.4], [0.46, 1.4], [-1.86, -1.32], [0.46, -1.32], [-1.86, 0.02], [0.46, 0.02]]) { // furos dos parafusos
      c.beginPath(); c.arc(X(x), Y(y), 17, 0, 7); c.fill();
      c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(X(x), Y(y), 8, 0, 7); c.fill(); c.restore();
    }
    c.font = '600 26px monospace';
    c.fillText('WB-2026', X(-1.0), Y(-1.35));
  }), transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.3 });
  const matAcesa = new MeshBasicMaterial({ map: circuito((c, linha) => {
    c.lineWidth = 3.4;
    for (const i of [1, 5, 9]) linha(-0.36, 0.235 + i * 0.07, -0.29, 0.235 + i * 0.07, -0.25, 0.197 + i * 0.075, 0.33, 0.197 + i * 0.075);
    for (const i of [2, 6, 10]) linha(-1.125 + i * 0.05, 0.14, -1.125 + i * 0.05, 0.05, -1.45 + i * 0.1, -0.17, -1.45 + i * 0.1, -0.9);
    for (const i of [2, 5]) linha(0.42, -0.692 - i * 0.055, 0.28, -0.692 - i * 0.055, 0.19, -0.79 - i * 0.045);
  }), transparent: true, depthWrite: false, toneMapped: false });
  const gPlaca = new PlaneGeometry(2.46, 2.86);
  poe(gPlaca, matTrilha, -0.7, 0.04, naPlaca + 0.002);
  poe(gPlaca, matAcesa, -0.7, 0.04, naPlaca + 0.004);

  // capacitores, bobinas e chips
  const tubinho = new CylinderGeometry(0.034, 0.034, 0.12, 14).rotateX(Math.PI / 2), topinho = new CylinderGeometry(0.028, 0.028, 0.012, 14).rotateX(Math.PI / 2);
  const caps = [...fila(8, (i) => [-1.4, 0.23 + i * 0.105, naPlaca + 0.06]), ...fila(7, (i) => [-1.2 + i * 0.125, 1.15, naPlaca + 0.06]), ...fila(4, (i) => [-0.3 + i * 0.09, -0.04, naPlaca + 0.06]), ...fila(5, (i) => [-0.12 + i * 0.12, 1.33, naPlaca + 0.06]), ...fila(4, (i) => [-1.78, -0.82 - i * 0.12, naPlaca + 0.06])] as [number, number, number][];
  repete(tubinho, preto, caps);
  repete(topinho, metalClaro, caps.map(([x, y, z]) => [x, y, z + 0.062]));
  repete(caixa(0.09, 0.085, 0.09, 0.012), preto, fila(8, (i) => [-1.29, 0.23 + i * 0.105, naPlaca + 0.045]));
  repete(caixa(0.1, 0.07, 0.03, 0.008), preto, [[0.45, 1.1, naPlaca + 0.015], [0.45, 0.24, naPlaca + 0.015], [-0.5, -0.03, naPlaca + 0.015], [-0.68, -0.03, naPlaca + 0.015], [-1.83, 1.22, naPlaca + 0.015]]);
  // ranhuras dos dissipadores e presilhas das memórias
  repete(new BoxGeometry(0.205, 0.014, 0.01), preto, fila(9, (i) => [-1.62, 0.25 + i * 0.093, fundo + 0.391]));
  repete(new BoxGeometry(0.014, 0.172, 0.01), preto, fila(9, (i) => [-1.2 + i * 0.095, 1.3, fundo + 0.391]));
  repete(caixa(0.1, 0.06, 0.16, 0.015), preto, fila(8, (i) => [-0.14 + (i % 4) * 0.125, i < 4 ? by + 0.56 : by - 0.56, naPlaca + 0.08]));
  // parte de baixo: encaixes de expansão, bateria e chipset
  repete(caixa(1.25, 0.075, 0.1, 0.015), preto, [[-1.02, -0.92, naPlaca + 0.05], [-1.02, -1.2, naPlaca + 0.05]]);
  repete(new BoxGeometry(1.16, 0.016, 0.01), metalClaro, [[-1.02, -0.92, naPlaca + 0.102], [-1.02, -1.2, naPlaca + 0.102]]);
  poe(new CylinderGeometry(0.1, 0.1, 0.04, 32).rotateX(Math.PI / 2), metalClaro, -0.66, -1.06, naPlaca + 0.02);
  poe(caixa(0.5, 0.42, 0.1, 0.04), metal, -0.06, -1.06, naPlaca + 0.05);
  repete(new BoxGeometry(0.4, 0.012, 0.01), preto, fila(5, (i) => [-0.06, -1.18 + i * 0.06, naPlaca + 0.102]));

  // mais cabos: energia do processador, discos, painel frontal e ventoinhas
  poe(caixa(0.36, 0.1, 0.14, 0.02), preto, -1.62, 1.36, naPlaca + 0.07);
  for (let i = 0; i < 6; i++) {
    const x = -1.76 + i * 0.056;
    cabo([[x, 1.38, naPlaca + 0.1], [x, 1.5, naPlaca + 0.14], [x - 0.02, 1.62, naPlaca + 0.05], [x - 0.04, 1.75, fundo + 0.1]], i % 2 ? metalClaro : preto);
  }
  passagem(-1.02, 0.5);
  for (let i = 0; i < 3; i++) {
    const y = -0.86 - i * 0.15;
    poe(caixa(0.13, 0.09, 0.12, 0.015), preto, 0.42, y, naPlaca + 0.06);
    cabo([[0.47, y, naPlaca + 0.08], [0.57, y - 0.01, naPlaca + 0.16], [0.65, y - 0.02, naPlaca + 0.08], [0.69, y - 0.02, fundo + 0.08]], i === 1 ? metalClaro : preto);
  }
  for (let i = 0; i < 5; i++) cabo([[-0.42 + i * 0.045, -1.36, naPlaca + 0.03], [-0.42 + i * 0.045, -1.43, naPlaca + 0.12], [-0.4 + i * 0.045, -1.52, naPlaca + 0.1]], i % 2 ? metalClaro : preto);
  for (let i = 0; i < 3; i++) { const y = 0.98 - i * 1.13; cabo([[0.93, y, fundo + 0.3], [0.84, y - 0.03, fundo + 0.34], [0.76, Math.max(y - 0.07, -1.2), fundo + 0.2], [0.7, Math.max(y - 0.1, -1.2), fundo + 0.08]], preto); }

  // respiro da fonte
  repete(caixa(0.028, 0.3, 0.02, 0.01), preto, fila(16, (i) => [0.72 + i * 0.07, -A / 2 + 0.38, P / 2 - 0.27]));

  // Junta as peças paradas do mesmo material em uma só: o detalhe continua e o celular desenha muito menos objetos.
  const grupos = new Map<Material, Mesh[]>();
  for (const o of pc.children) {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || o.material.transparent) continue;
    grupos.set(o.material, [...(grupos.get(o.material) ?? []), o]);
  }
  for (const [mat, pecas] of grupos) {
    const partes = pecas.map((o) => { o.updateMatrix(); return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); });
    const junta = mergeGeometries(partes);
    pecas.forEach((o, i) => { pc.remove(o); o.geometry.dispose(); partes[i].dispose(); });
    pc.add(new Mesh(junta, mat));
  }

  // chão: sombra do gabinete e a luz que escapa da base, sumindo no fundo
  const pinta = (faixas: [number, number][]) => {
    const piso = document.createElement('canvas');
    piso.width = piso.height = 512;
    const px = piso.getContext('2d')!, gp = px.createRadialGradient(256, 256, 0, 256, 256, 250);
    faixas.forEach(([p, a]) => gp.addColorStop(p, `rgba(255,255,255,${a})`));
    px.fillStyle = gp;
    px.fillRect(0, 0, 512, 512);
    return new CanvasTexture(piso);
  };
  const texPiso = pinta([[0.16, 0], [0.33, 0.25], [0.46, 0.75], [0.66, 0.22], [1, 0]]);
  const texSombra = pinta([[0, 1], [0.24, 0.85], [0.42, 0.35], [0.66, 0.1], [1, 0]]);
  const matChao = new MeshBasicMaterial({ map: texPiso, transparent: true, depthWrite: false });
  const chao = poe(new PlaneGeometry(13, 11), matChao, 0, -A / 2 - 0.21, 0, cena);
  chao.rotation.x = -Math.PI / 2;

  // cafezinho na frente do PC: caneca com </> aceso e fumaça
  const cafe = new Group();
  cafe.position.set(1.45, -A / 2 - 0.2, 1.8);
  cafe.scale.setScalar(0.86);
  cena.add(cafe);
  const louca = new MeshPhysicalMaterial({ color: '#3a444f', roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, side: DoubleSide });
  const perfil = [[0, 0], [0.36, 0], [0.42, 0.03], [0.45, 0.1], [0.45, 0.94], [0.435, 0.965], [0.41, 0.965], [0.395, 0.94], [0.395, 0.12], [0, 0.1]].map(([a, b]) => new Vector2(a, b));
  poe(new LatheGeometry(perfil, 72), louca, 0, 0, 0, cafe);
  const alca = new CatmullRomCurve3([[-0.42, 0.78, 0], [-0.66, 0.77, 0], [-0.77, 0.52, 0], [-0.66, 0.25, 0], [-0.42, 0.2, 0]].map(([x, y, z]) => new Vector3(x, y, z)));
  poe(new TubeGeometry(alca, 48, 0.055, 16), louca, 0, 0, 0, cafe);
  poe(new CylinderGeometry(0.395, 0.395, 0.01, 56), new MeshPhysicalMaterial({ color: '#2a1408', roughness: 0.12, clearcoat: 1 }), 0, 0.84, 0, cafe);
  const rotulo = document.createElement('canvas');
  rotulo.width = 512; rotulo.height = 256;
  const lx = rotulo.getContext('2d')!;
  lx.strokeStyle = '#fff'; lx.lineWidth = 24; lx.lineCap = lx.lineJoin = 'round';
  for (const pontos of [[[170, 70], [106, 128], [170, 186]], [[342, 70], [406, 128], [342, 186]], [[284, 52], [228, 204]]]) {
    lx.beginPath();
    pontos.forEach(([x, y], i) => (i ? lx.lineTo(x, y) : lx.moveTo(x, y)));
    lx.stroke();
  }
  const texRotulo = new CanvasTexture(rotulo);
  texRotulo.colorSpace = SRGBColorSpace;
  const matRotulo = new MeshBasicMaterial({ map: texRotulo, transparent: true, depthWrite: false, toneMapped: false });
  const abre = 1.7;
  poe(new CylinderGeometry(0.454, 0.454, 0.38, 40, 1, true, -abre / 2, abre), matRotulo, 0, 0.5, 0, cafe);
  const fumaca = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { t: { value: 3 }, cor: { value: new Color(cor) }, base: { value: new Vector3(0.8, 0.86, 0.92) }, opaca: { value: 0.42 } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 u; uniform float t; uniform vec3 cor; uniform vec3 base; uniform float opaca;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fio(float centro, float passo) {
        float y = u.y * 2.6 - t * 0.42;
        float x = u.x - centro + (n(vec2(passo, y)) - 0.5) * 0.62 * u.y + (n(vec2(passo + 9.0, y * 2.3)) - 0.5) * 0.16 * u.y;
        float l = 0.022 + 0.085 * u.y;
        return exp(-x * x / (l * l)) * (0.35 + 0.65 * n(vec2(passo + 4.0, y * 1.7)));
      }
      void main() {
        float a = fio(0.42, 1.0) + fio(0.5, 5.0) + fio(0.58, 13.0);
        // Na borda, a suavização pode passar de 1; pow de número negativo dá valor inválido e o brilho o espalha: a tela pisca preta.
        a *= smoothstep(0.0, 0.1, u.y) * pow(clamp(1.0 - u.y, 0.0, 1.0), 1.3) * smoothstep(0.0, 0.12, u.x) * (1.0 - smoothstep(0.88, 1.0, u.x));
        gl_FragColor = vec4(mix(base, cor, 0.3), clamp(a * opaca, 0.0, 1.0));
      }`,
  });
  const vapor = poe(new PlaneGeometry(1.5, 1.9), fumaca, 0, 1.78, 0, cafe);

  const geral = new AmbientLight('#ffffff', 0.12);
  cena.add(geral);
  const chave = new DirectionalLight('#dfe9ff', 1.1);
  chave.position.set(4, 7, 6);
  cena.add(chave);
  const recorte = new DirectionalLight('#ffffff', 1.1);
  recorte.position.set(-6, 3, -4);
  cena.add(recorte);
  for (const [x, y, z, f, d] of [[1.3, 0.35, 0.35, 5, 5], [-0.9, 1.5, 0.35, 4, 4], [-0.6, -0.85, 0.5, 4.5, 4]]) {
    const p = new PointLight(cor, f, d, 1.7);
    p.position.set(x, y, z);
    p.userData.f = f;
    pc.add(p);
    luzes.push(p);
  }

  const alvo = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: NIVEIS[nivel].amostras });
  const composer = new EffectComposer(renderer, alvo);
  composer.addPass(new RenderPass(cena, cam));
  const brilho = new UnrealBloomPass(new Vector2(256, 256), 0.5, 0.65, 0.3);
  composer.addPass(brilho);
  composer.addPass(new OutputPass());

  let claro = comecaClaro;
  const veste = () => {
    const p = PALETAS[claro ? 'claro' : 'escuro'];
    metal.color.set(p.metal); metalClaro.color.set(p.metalClaro); preto.color.set(p.preto); grade.color.set(claro ? '#39434e' : '#0b0d10'); placa.color.set(p.placa); pa.color.set(p.pa);
    matTrilha.color.set(claro ? '#d5dde5' : '#6d7d8c');
    metal.metalness = claro ? 0.1 : 0.75;
    metalClaro.metalness = claro ? 0.4 : 0.9;
    // O ajuste de tons muda um pouco as cores; estes valores saem na tela como o fundo do site em cada tema.
    if (claro) (cena.background as Color).setRGB(1.776, 1.812, 1.868);
    else (cena.background as Color).setRGB(0.0219, 0.0229, 0.0249);
    cena.environmentIntensity = claro ? 0.6 : 0.42;
    geral.intensity = claro ? 0.5 : 0.12;
    // No claro o brilho em volta das luzes lavaria a imagem inteira.
    brilho.enabled = !claro;
    matChao.map = claro ? texSombra : texPiso;
    fumaca.uniforms.opaca.value = claro ? 0.9 : 0.42;
    fumaca.blending = claro ? NormalBlending : AdditiveBlending;
    fumaca.uniforms.base.value.set(...((claro ? [0.13, 0.17, 0.22] : [0.8, 0.86, 0.92]) as [number, number, number]));
  };
  veste();
  let ligado = 1, forca = quieto ? 1 : 0, giro = 0, vel = 0, extra = 0, alvoX = 0, alvoY = 0, olhaX = 0, olhaY = 0, fim = false, quadro = 0, antes = 0;
  const alvoCor = new Color(cor), atual = new Color(cor);
  const apagada = new Color('#9aa5b1');
  const mira = new Vector3(...(vista?.alvo ?? [-0.62, -0.3, 0]));
  let escala = 1; // no nível leve, se ainda pesar, a resolução continua caindo até a metade
  const ritmo = criaRitmo();
  let ultimo = 0;
  const enquadra = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.6, NIVEIS[nivel].dpr) * escala;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const desenha = (dt: number, t: number) => {
    forca = MathUtils.damp(forca, ligado, 3.2, dt);
    vel = MathUtils.damp(vel, ligado * (7 + extra), 1.4, dt);
    extra = MathUtils.damp(extra, 0, 2.5, dt);
    giro += Math.min(vel * dt, 0.2); // passo maior que isso, em aparelho lento, faz as pás parecerem piscar
    helices.forEach((h, i) => { h.rotation.z = -giro + i; });
    atual.lerp(alvoCor, 1 - Math.exp(-4 * dt));
    luz.color.copy(atual).multiplyScalar(0.04 + forca * 1.2);
    if (claro) luz.color.lerp(apagada, 1 - forca);
    matRotulo.color.copy(luz.color);
    matAcesa.color.copy(luz.color).multiplyScalar(claro ? 1 : 0.75);
    fumaca.uniforms.cor.value.copy(atual);
    if (claro) fumaca.uniforms.cor.value.multiplyScalar(0.25);
    if (!quieto) fumaca.uniforms.t.value = t % 1000;
    if (claro) matChao.color.set('#7d8996').lerp(atual, 0.4 * forca);
    else matChao.color.copy(atual).multiplyScalar(0.2 * forca);
    luzes.forEach((p) => { p.color.copy(atual); p.intensity = p.userData.f * forca; });
    olhaX = MathUtils.damp(olhaX, alvoX, 3, dt);
    olhaY = MathUtils.damp(olhaY, alvoY, 3, dt);
    const ang = (vista?.angulo ?? 0) + olhaX * 0.22;
    const d = (vista?.distancia ?? 14) * Math.max(1, 0.86 / cam.aspect);
    cam.position.set(mira.x + Math.sin(ang) * d, mira.y + (vista?.altura ?? 0.55) - olhaY * 0.6, mira.z + Math.cos(ang) * d);
    cam.lookAt(mira);
    vapor.rotation.y = ang; // a fumaça fica sempre de frente
    // Sem brilho (nível leve ou tema claro), desenha direto na tela: o ajuste de tons e as cores saem iguais.
    if (NIVEIS[nivel].brilho && !claro) composer.render(dt);
    else renderer.render(cena, cam);
  };
  const desce = () => {
    if (nivel > 0) {
      nivel--;
      // O compositor trabalha com cópias do alvo: troca nelas e descarta, para serem recriadas com o novo antisserrilhado.
      for (const r of [composer.renderTarget1, composer.renderTarget2]) { r.samples = NIVEIS[nivel].amostras; r.dispose(); }
    }
    else if (escala > 0.5) escala = Math.max(0.5, escala - 0.15);
    else return;
    canvas.dataset.nivel = `${NIVEIS[nivel].nome} ${escala.toFixed(2)}`;
    enquadra();
  };
  const laco = (agora: number) => {
    if (fim) return;
    quadro = requestAnimationFrame(laco);
    // No leve, desenha a 30 quadros por segundo: metade do trabalho, e as pás ainda giram lisas.
    const passo = 1000 / NIVEIS[nivel].fps;
    if (agora - ultimo < passo - 2) return;
    const intervalo = ultimo ? agora - ultimo : passo;
    ultimo = agora;
    const dt = MathUtils.clamp((agora - antes) / 1000, 0, 0.05);
    antes = agora;
    const t0 = performance.now();
    desenha(dt, agora / 1000);
    if (ritmo.mede(intervalo, performance.now() - t0, NIVEIS[nivel].fps) === 'desce') desce();
  };
  const tamanho = new ResizeObserver(() => { enquadra(); desenha(0, performance.now() / 1000); }); // mudar o tamanho apaga o canvas
  tamanho.observe(canvas);
  canvas.dataset.nivel = NIVEIS[nivel].nome;
  enquadra();

  return {
    renderer,
    anda() { if (!quadro) { antes = performance.now(); ultimo = 0; ritmo.zera(); quadro = requestAnimationFrame(laco); } },
    para() { cancelAnimationFrame(quadro); quadro = 0; },
    quadroUnico() { for (let i = 0; i < 3; i++) desenha(1, 0); },
    // Compila os shaders sem travar a página (KHR_parallel_shader_compile, quando o aparelho tem) e só então desenha.
    async prepara() { await renderer.compileAsync(cena, cam); if (!fim) desenha(1, 0); },
    get nivel() { return NIVEIS[nivel].nome; },
    luz(c: string) { alvoCor.set(c); },
    tema(v: boolean) { if (v !== claro) { claro = v; veste(); } },
    ligar(v: boolean) { ligado = v ? 1 : 0; },
    // Pula as transições de luz e cor: o 3D entra já igual à foto que estava no lugar.
    firme() { forca = ligado; atual.copy(alvoCor); },
    // Com a animação parada, uma mudança (cor, tema, liga/desliga) vira um quadro só, já no estado final.
    pinta() { if (!quadro && !fim) { forca = ligado; atual.copy(alvoCor); desenha(1, performance.now() / 1000); } },
    olha(x: number, y: number) { alvoX = x; alvoY = y; },
    acelera(n: number) { extra = Math.min(26, extra + n); },
    fim() {
      fim = true;
      cancelAnimationFrame(quadro);
      tamanho.disconnect();
      cena.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); descarta.push(o.material); } });
      descarta.forEach((x) => x.dispose());
      texReflexo.dispose(); texPiso.dispose(); texSombra.dispose(); texRotulo.dispose(); texturas.forEach((x) => x.dispose()); ambiente.dispose(); pmrem.dispose(); brilho.dispose(); composer.dispose(); renderer.dispose();
    },
  };
}
