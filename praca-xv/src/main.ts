// Praça Viva: ponto de entrada. Junta renderização (Three.js WebGPU), física (Rapier),
// população (ECS + IA de utilidade), trânsito, jogador, câmera, som e interface.
//
// O laço do jogo usa passo fixo para a física e a simulação (60 por segundo, sempre igual,
// independente da tela) e desenha na taxa que o aparelho conseguir.
import {
  ACESFilmicToneMapping, BoxGeometry, Color, DirectionalLight, EquirectangularReflectionMapping, Fog, Group, HemisphereLight, Mesh,
  MeshStandardNodeMaterial, PCFSoftShadowMap, Scene, Vector3, WebGPURenderer, type Texture,
} from 'three/webgpu';
import { attribute, float, mix, texture } from 'three/tsl';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { criarCeu, materialAgua, materialAguaSimples, materialCeuSimples } from './mundo/ceuAgua.ts';
import { carregarRapier, GRUPO, grupos } from './motor/fisica.ts';
import { alvoDaSombra, corDoSol, solDaHora } from './mundo/luz.ts';
import { PERFIS, escolhaSalva, nivelDoDegrau, proxima, salvarEscolha, type Escolha, type Nivel } from './motor/graficos.ts';
import { montarPos, type Pos } from './motor/posProcesso.ts';
import { Entrada } from './motor/entrada.ts';
import { CameraSeguir } from './motor/camera.ts';
import { Eventos } from './motor/eventos.ts';
import { Audio } from './motor/audio.ts';
import { construirMundo } from './mundo/construir.ts';
import { ESBOCO } from './mundo/esboco.ts';
import type { Mapa } from './mundo/tipos.ts';
import { Blocos } from './mundo/blocos.ts';
import { CorposFisicos, type PessoaFisica } from './npc/corposFisicos.ts';
import { Interacoes, JOGADOR, TIPOS } from './motor/interacoes.ts';
import { DetectorBatidas } from './veiculos/batidas.ts';
import { objetosDaArte } from './mundo/objetosDaArte.ts';
import { Agenda, Relogio, DIAS } from './motor/agenda.ts';
import { Vlt, linhaComPontoFinal } from './veiculos/vlt.ts';
import { desenharBarraca } from './mundo/feira.ts';
import { JogoJustica } from './justica/jogoJustica.ts';
import { Missoes, MISSOES } from './educativo/missoes.ts';
import { Carteira, PRECOS, GANHOS } from './jogador/carteira.ts';
import { Bando, pontosDosBandos } from './mundo/pombos.ts';
import { VisualPombos } from './mundo/visualPombos.ts';
import { Clima } from './mundo/clima.ts';
import { Interpolador, type Pose } from './motor/interpolacao.ts';
import { Semaforos } from './veiculos/semaforos.ts';
import { contatoComCarro } from './veiculos/contatoPessoa.ts';
import { RouboCarro, portaDoMotorista } from './jogador/roubo.ts';
import { pilotar } from './humanos/piloto.ts';
import { alvoDoEmpurrao, deltaVNoVeiculo, forcaEmpurrando, forcaNaPessoa, Gesto, type Alvo } from './jogador/empurrao.ts';
import { definirVerniz } from './veiculos/pinturaCarro.ts';
import { Fumaca } from './veiculos/fumaca.ts';
import { VisualSemaforos } from './veiculos/visualSemaforos.ts';
import { VisualChuva } from './mundo/visualChuva.ts';
import { Ambulantes } from './npc/ambulantes.ts';
import { Movimento } from './npc/populacao.ts';
import { dialogo, dialogoAberto } from './ui/dialogo.ts';
import type { Dono } from './justica/justica.ts';
import { modeloPorNome } from './veiculos/fisicaCarro.ts';
import { Medidor, Governador, DEGRAUS, memoriaJsMB } from './motor/desempenho.ts';
import { malhaDeColisao } from './mundo/colisao.ts';
import type { Collider } from '@dimforge/rapier3d-compat';
import { fabricaProcedural } from './humanos/humanoide.ts';
import { carregarHumanos } from './humanos/modelo.ts';
import type { FabricaCorpos } from './humanos/corpos.ts';
import { Multidao, type PessoaVisivel } from './humanos/multidao.ts';
import { materiaisLonge } from './humanos/materialLonge.ts';
import { PosesGente } from './npc/posesGente.ts';
import { Mente, Necess, Populacao, Posicao, TROMBADA, Visual, type CarroVisto, type Contexto } from './npc/populacao.ts';
import { Acao } from './npc/mente.ts';
import { VidaCorpo, type Humor } from './humanos/vida.ts';
import { Trafego, estacionarVitrine, larguraDaFaixa, type Carro } from './veiculos/trafego.ts';
import { Jogador } from './jogador/jogador.ts';
import { HISTORIA, anotar, caderno } from './educativo/lugares.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const MOVEL = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600;
const PASSO = 1 / 60;

function etapa(texto: string, fracao: number) {
  $('etapa').textContent = texto;
  ($('barra').firstElementChild as HTMLElement).style.width = `${Math.round(fracao * 100)}%`;
}

async function carregarMapa(): Promise<Mapa> {
  if (params.has('esboco')) return ESBOCO;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}mapa-jogo.json`);
    if (r.ok && r.headers.get('content-type')?.includes('json')) return (await r.json()) as Mapa;
  } catch { /* sem mapa gerado: usa o provisório */ }
  return ESBOCO;
}

async function iniciar() {
  if (MOVEL) document.body.classList.add('toque');
  etapa('Preparando a física…', 0.05);
  const BASE = import.meta.env.BASE_URL;
  // gente: corpos CC0 com rosto, cabelo e animações de captura; se não carregar, o corpo gerado por código
  const materialCorpo = (mapa: Texture | null) => {
    // pele = textura (rosto, mãos) vezes o tom da pessoa; roupa = cor do vértice; a máscara escolhe
    const m = new MeshStandardNodeMaterial({ roughness: 0.75 });
    const roupa = attribute('color', 'vec4'), tom = attribute('tom', 'vec3');
    const pele = mapa ? texture(mapa).rgb.mul(tom) : tom;
    m.colorNode = mix(pele, roupa.rgb, roupa.a);
    m.roughnessNode = mix(float(0.62), float(0.88), roupa.a);
    return m;
  };
  const carregarHumano = (): Promise<FabricaCorpos> => params.has('procedural')
    ? Promise.resolve(fabricaProcedural())
    : carregarHumanos(`${BASE}humanos/`, { materialCorpo }).catch((e) => { console.warn('modelo humano', e); return fabricaProcedural(); });
  const [{ R, simd }, mapa, fabrica] = await Promise.all([carregarRapier(params.has('semsimd')), carregarMapa(), carregarHumano()]);

  etapa('Ligando a placa de vídeo…', 0.15);
  const tela = $<HTMLCanvasElement>('tela');
  // ?semvideo roda tudo (mapa, blocos, física, pessoas, carros) sem desenhar: serve para testar
  // num navegador sem placa de vídeo, como os de servidor
  const semVideo = params.has('semvideo');
  const renderer = semVideo ? rendererVazio() : new WebGPURenderer({ canvas: tela, antialias: !MOVEL, forceWebGL: params.has('webgl'), powerPreference: 'high-performance' });
  await renderer.init();
  // erro da placa de vídeo (WebGPU): um erro de validação deixa o quadro inteiro sem imagem.
  // Mostra na tela uma vez, para dar para mandar a foto e corrigir
  type DispositivoGPU = { addEventListener(t: string, f: (e: { error?: { message?: string } }) => void): void };
  const dispositivo = (renderer.backend as unknown as { device?: DispositivoGPU }).device;
  // pós-processamento dos níveis Máximo e Ultra (montado quando o nível pede)
  let pos: Pos | null = null, posAtivo = false, posFalhou = false;
  let erroMostrado = false;
  let voltouAoSimples = false, voltarAoSimples: (() => void) | null = null;
  dispositivo?.addEventListener('uncapturederror', (ev) => {
    console.error('Erro da placa de vídeo:', ev.error?.message);
    // com pós-processamento ligado, o erro provavelmente é dele: desliga e segue desenhando simples
    if (posAtivo) { posFalhou = true; return; }
    // céu e água novos são os próximos suspeitos: volta ao simples uma vez antes de mostrar o erro
    if (!voltouAoSimples && voltarAoSimples) { voltouAoSimples = true; voltarAoSimples(); return; }
    if (erroMostrado) return;
    erroMostrado = true;
    const el = document.createElement('div');
    el.className = 'painel';
    el.style.cssText = 'position:fixed;left:8px;right:8px;bottom:40px;font:11px ui-monospace,monospace;padding:8px;z-index:20;white-space:pre-wrap;max-height:30vh;overflow:auto';
    el.textContent = `Erro gráfico (mande uma foto desta mensagem): ${ev.error?.message ?? 'sem detalhe'}`.slice(0, 600);
    document.body.appendChild(el);
  });
  const backend = semVideo ? 'sem vídeo' : (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOVEL ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // tons de cinema (ACES): luz forte não "estoura" para branco e as cores ficam mais naturais
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const cena = new Scene();
  const ceu = new Color('#a9cbe3');
  cena.background = ceu;
  cena.fog = new Fog(ceu, 140, MOVEL ? 360 : 560);
  // céu com sol, halo e nuvens que andam (TSL, sem imagem): segue a hora e a chuva
  const ceuVivo = criarCeu();
  const domo = ceuVivo.malha;
  const corZenite = { value: ceuVivo.zenite }, corHorizonte = { value: ceuVivo.horizonte };
  cena.add(domo);
  // luz de ambiente de uma foto 360° de cidade (HDRI CC0 da Poly Haven): reflexos e sombras suaves realistas
  import('@pmndrs/assets/hdri/city.exr').then(({ default: url }) => new EXRLoader().loadAsync(url)).then((t) => {
    t.mapping = EquirectangularReflectionMapping;
    cena.environment = t;
  }).catch(() => { /* sem HDRI: fica só a luz do sol e do céu */ });
  const hemi = new HemisphereLight('#dfeefa', '#6b6156', 0.7);
  const sol = new DirectionalLight('#fff1da', 3.2);
  sol.castShadow = true;
  let tamSombra = MOVEL ? 1024 : 2048;
  sol.shadow.mapSize.set(tamSombra, tamSombra);
  let area = MOVEL ? 45 : 70;
  Object.assign(sol.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 1, far: 400 });
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.04;
  cena.add(hemi, sol, sol.target);

  etapa('Montando a Praça XV…', 0.25);
  const fisica = new R.World({ x: 0, y: -9.81, z: 0 });
  fisica.timestep = PASSO;
  const comArte = !!mapa.blocos;
  const mundo = construirMundo(mapa, R, fisica, comArte);
  cena.add(mundo.grupo);
  // a baía: ondas que andam e refletem o céu (troca o azul chapado)
  const mar = mundo.grupo.getObjectByName('mar') as Mesh | undefined;
  if (mar) mar.material = materialAgua();
  voltarAoSimples = () => { domo.material = materialCeuSimples(ceuVivo); if (mar) mar.material = materialAguaSimples(); };
  const blocos = mapa.blocos ? new Blocos(mapa.blocos.lista, mapa.blocos.tamanho, `${import.meta.env.BASE_URL}${mapa.blocos.pasta}`, MOVEL ? 340 : 460) : null;
  const alturasDoChao = new Map<number, number>();
  // o que dá para fazer no mundo (sentar, comprar lanche, olhar a baía...), igual para o jogador e
  // para as pessoas; orelhões e bancas chegam com a arte de cada bloco
  const interacoes = new Interacoes([...mapa.lugares, ...mundo.destinos.filter((d) => d.tipo === 'mirante')]);
  if (blocos) {
    blocos.sombras = !MOVEL;
    cena.add(blocos.grupo);
    // cada bloco que entra vira colisão (malha de triângulos) com a forma exata da arte
    const fixo = fisica.createRigidBody(R.RigidBodyDesc.fixed());
    const colisores = new Map<string, Collider>();
    blocos.aoEntrar = (nome, g) => {
      interacoes.adicionar(objetosDaArte(g, nome));
      const { vertices, indices } = malhaDeColisao(g);
      if (!indices.length) return;
      alturasDoChao.clear();
      colisores.set(nome, fisica.createCollider(R.ColliderDesc.trimesh(vertices, indices, R.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)).setFriction(0.9), fixo));
    };
    blocos.aoSair = (nome) => {
      interacoes.removerPrefixo(`${nome}:`);
      const c = colisores.get(nome);
      if (c) { fisica.removeCollider(c, false); colisores.delete(nome); }
    };
  }

  etapa('Criando as pessoas…', 0.35);
  const eventos = new Eventos();
  const audio = new Audio();
  const populacao = new Populacao(mundo.grade, mundo.destinos, eventos, MOVEL ? 90 : 170);
  const batidas = new DetectorBatidas();
  populacao.interacoes = interacoes;
  populacao.pelaAgenda = true;
  interacoes.adicionar(mundo.destinos.filter((d) => d.tipo === 'parada'));

  // ---------- agenda viva: barca, bonde, feira de sábado e hora do rush ----------
  const agenda = new Agenda();
  const linhaVlt = linhaComPontoFinal(mapa.vlt);
  const vlt = linhaVlt ? new Vlt(R, fisica, linhaVlt.pts, linhaVlt.destinos) : null;
  const pontoVlt = mundo.destinos.find((d) => d.tipo === 'parada' && Math.hypot(d.x - (linhaVlt?.ponto.x ?? 1e9), d.z - (linhaVlt?.ponto.z ?? 1e9)) < 15);
  if (vlt) cena.add(vlt.raiz);
  TIPOS.parada!.cartao = (l) => {
    const min = agenda.proximo('vlt', relogio.tempo);
    const onde = linhaVlt && pontoVlt?.id === l.id ? `Daqui o bonde vai até ${linhaVlt.destinos.slice(0, -1).join(', ')}${linhaVlt.destinos.length > 1 ? ' e ' : ''}${linhaVlt.destinos[linhaVlt.destinos.length - 1]}. ` : '';
    return { titulo: `Ponto ${l.nome ?? 'do bonde'}`, texto: `${onde}${vlt?.estado === 'parado' ? 'O bonde está no ponto agora.' : Number.isFinite(min) ? `O próximo sai da borda em ${Math.round(min)} min.` : 'Hoje não tem mais bonde.'}` };
  };
  // feira: barracas montadas uma vez, aparecem e somem com a agenda
  const feira = new Group();
  mundo.barracas.forEach((b, i) => feira.add(desenharBarraca(b, i)));
  feira.visible = false;
  cena.add(feira);
  const corpoFeira = fisica.createRigidBody(R.RigidBodyDesc.fixed());
  let colisoresFeira: Collider[] = [];
  const montarFeira = (montar: boolean) => {
    feira.visible = montar;
    populacao.feiraAtiva = montar;
    for (const c of colisoresFeira) fisica.removeCollider(c, false);
    colisoresFeira = [];
    if (montar) {
      interacoes.adicionar(mundo.barracas);
      for (const b of mundo.barracas) {
        const r = b.rumo ?? 0;
        colisoresFeira.push(fisica.createCollider(R.ColliderDesc.cuboid(1.15, 1.2, 0.6).setTranslation(b.x + Math.sin(r) * 0.15, 1.2, b.z + Math.cos(r) * 0.15)
          .setRotation({ x: 0, y: Math.sin(r / 2), z: 0, w: Math.cos(r / 2) }).setCollisionGroups(grupos(GRUPO.PREDIO, 0xffff)), corpoFeira));
      }
    } else interacoes.removerPrefixo('feira:');
  };
  const pertoDe = (x: number, z: number, d: number) => Math.hypot(x - jogador.x, z - jogador.z) < d;
  agenda.aoComecar = (c, t) => {
    if (c.id === 'barca') {
      populacao.desembarcarBarca();
      const b = mapa.lugares.find((l) => l.tipo === 'barca');
      if (b && pertoDe(b.x, b.z, 120)) mostrarAviso(c.aviso!(t), 3);
    } else if (c.id === 'vlt') {
      if (vlt?.partir()) populacao.chamarParaParada(2 + Math.floor(Math.random() * 5), pontoVlt?.id);
    } else if (c.id === 'feira') {
      montarFeira(true); populacao.fatorAgenda = 1.25;
      mostrarAviso(c.aviso!(t), 4);
    } else if (c.id.startsWith('pico')) populacao.fatorAgenda = 1.2;
  };
  agenda.aoTerminar = (c) => {
    if (c.id === 'feira') { montarFeira(false); populacao.fatorAgenda = 1; }
    else if (c.id.startsWith('pico')) populacao.fatorAgenda = 1;
  };
  // gente de longe: a placa de vídeo põe cada um no lugar e escolhe o quadro do andar
  // (atributos por instância, veja humanos/materialLonge.ts)
  const multidao = new Multidao(fabrica, MOVEL ? 12 : 28, 400, MOVEL ? 30 : 46, materiaisLonge);
  cena.add(multidao.grupo);
  multidao.fisica = { R, mundo: fisica };
  multidao.maxBonecos = MOVEL ? 4 : 8;
  // ---------- desempenho: mede cada quadro e ajusta a qualidade para ficar na meta ----------
  const medidor = new Medidor(), ultimoSegundo = new Medidor(90);
  const governador = new Governador(MOVEL ? 1 : 0);
  // nível de gráfico: o escolhido no botão, ou o do governador no automático
  let escolha: Escolha = escolhaSalva();
  let nivelAtual: Nivel | null = null, distanciaNevoa = 1;
  const aplicarNivel = (n: Nivel) => {
    if (n === nivelAtual) return;
    nivelAtual = n;
    const p = PERFIS[n];
    renderer.setPixelRatio(Math.min(devicePixelRatio, p.resolucao));
    populacao.fatorGente = p.gente;
    definirVerniz(n !== 'baixo'); // verniz do carro custa um pouco a mais: fica de fora no Baixo
    multidao.maxBonecos = p.bonecos;
    distanciaNevoa = p.distancia;
    blocos?.materiais.nitidez(p.nitidez);
    // sombra: o tamanho do mapa só muda antes do primeiro desenho. Trocar depois jogava fora a
    // textura que a placa de vídeo ainda usava ("Destroyed texture ... Depth24Plus") e a tela
    // ficava sem imagem; no meio do jogo muda só a área coberta, e o tamanho novo vale ao abrir
    if (!sol.shadow.map && p.sombra !== tamSombra) { tamSombra = p.sombra; sol.shadow.mapSize.set(tamSombra, tamSombra); }
    if (p.sombraArea !== area) {
      area = p.sombraArea;
      Object.assign(sol.shadow.camera, { left: -area, right: area, top: area, bottom: -area });
      sol.shadow.camera.updateProjectionMatrix();
    }
    pos?.descartar(); pos = null;
    // efeitos de tela só quando quem joga escolhe Máximo ou Ultra (o automático nunca liga sozinho)
    if (!semVideo && !posFalhou && escolha !== 'auto') pos = montarPos(renderer as WebGPURenderer, cena, camera.camera, p);
    const b = document.getElementById('b-grafico');
    if (b) b.textContent = escolha === 'auto' ? 'Auto' : p.curto;
  };
  governador.aoMudar = (_d, i) => {
    medidor.qualidade = i;
    if (escolha === 'auto') aplicarNivel(nivelDoDegrau(i));
  };
  let relogioGovernador = 0;
  const medir = new URLSearchParams(location.search).has('medir');
  (globalThis as Record<string, unknown>).desempenho = () => medidor.relatorio(memoriaJsMB());
  const trafegoGrupo = mundo.grupo;
  const trafego = new Trafego(R, fisica, mundo.rede, trafegoGrupo, eventos, MOVEL ? 9 : 14);
  trafego.pessoas = (x, z, r, visitar) => populacao.hash.vizinhos(x, z, r, (e) => visitar(Posicao.x[e], Posicao.z[e], Movimento.vx[e], Movimento.vz[e]));
  // semáforos nos cruzamentos: os carros param no vermelho, as pessoas atravessam no verde
  const semaforos = new Semaforos(mundo.rede);
  trafego.semaforos = semaforos;
  const visualSemaforos = new VisualSemaforos(semaforos, () => 0);
  // fumaça e fogo dos carros batidos
  const fumaca = new Fumaca(MOVEL ? 180 : 320);
  cena.add(fumaca.fumaca, fumaca.fogo);
  cena.add(visualSemaforos.postes, visualSemaforos.caixas, visualSemaforos.lampadas);

  // ponto de partida: no meio da praça (ou do mapa)
  const inicio = mapa.lugares.find((l) => l.nome === 'Chafariz do Mestre Valentim') ?? mapa.lugares.find((l) => l.tipo === 'historico');
  const c0 = mundo.grade.maisProximaAndavel((inicio?.x ?? 0) - 12, (inicio?.z ?? 0) + 6, 60);
  const [jx, jz] = mundo.grade.centro(c0);
  const jogador = new Jogador(R, fisica, fabrica, jx, jz);
  jogador.animarNoPasso = false;

  // ---------- corpo físico das pessoas perto do jogador e altura do chão onde pisam ----------
  const corposPessoas = new CorposFisicos(R, fisica, MOVEL ? 16 : 24);
  const raioChao = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const alturas = alturasDoChao;
  /** altura do chão (calçada, praça, degrau) em (x, z), guardada em células de 50 cm */
  const alturaChao = (x: number, z: number) => {
    const k = Math.round(x * 2) * 100003 + Math.round(z * 2);
    let h = alturas.get(k);
    if (h === undefined) {
      raioChao.origin = { x: Math.round(x * 2) / 2, y: 0.9, z: Math.round(z * 2) / 2 };
      const hit = fisica.castRayAndGetNormal(raioChao, 2, true, 8, grupos(GRUPO.PESSOA, GRUPO.CHAO));
      h = hit && hit.normal.y > 0.7 ? 0.9 - hit.timeOfImpact : 0;
      alturas.set(k, h);
    }
    return h;
  };
  const pessoasFisicas: PessoaFisica[] = [];
  const atualizarCorposPessoas = () => {
    pessoasFisicas.length = 0;
    for (const eid of populacao.vivos) {
      const x = Posicao.x[eid], z = Posicao.z[eid];
      if (Math.abs(x - jogador.x) > 24 || Math.abs(z - jogador.z) > 24) continue;
      pessoasFisicas.push({ eid, x, z, y: alturaChao(x, z) + Visual.y[eid], deitada: populacao.caida(eid) || Visual.anim[eid] === 'sentado' });
    }
    corposPessoas.atualizar(pessoasFisicas, jogador.x, jogador.z);
  };
  cena.add(jogador.humano.raiz);

  // um de cada veículo estacionado perto do começo, para o jogador experimentar todos
  // vitrine: um de cada veículo estacionado perto do começo. A faixa vira faixa de estacionamento
  // (o trânsito não entra e não empurra os parados) e o lugar de cada um fica fora do caminho
  // das pessoas (ninguém atravessa a lataria)
  for (const p of estacionarVitrine(mundo.rede.faixas, jx, jz, (x, z, ang, m) => trafego.estacionar(x, z, ang, m), (f) => larguraDaFaixa(mundo.rede, f), { livre: (x, z, ang, m) => trafego.livre(x, z, ang, m, 0.8) })) {
    trafego.faixasEstacionamento.add(p.faixa);
    const sx = Math.sin(p.angulo), cx = Math.cos(p.angulo), mx = p.m.meio[0] + 0.35, mz = p.m.meio[2] + 0.35;
    const canto = (a: number, b: number): [number, number] => [p.x + cx * a + sx * b, p.z - sx * a + cx * b];
    mundo.grade.pintarPoligono([canto(-mx, -mz), canto(mx, -mz), canto(mx, mz), canto(-mx, mz)], 0);
  }
  for (let i = 0; i < (MOVEL ? 5 : 9); i++) trafego.nascerIa({ x: jx, z: jz }, true);

  // ---------- crime e consequência ----------
  // a viatura da polícia (do Estado) fica parada perto do Palácio Tiradentes; os guardas saem dela
  const viatura = (() => {
    const alvo = mapa.lugares.find((l) => /tiradentes/i.test(l.nome ?? '')) ?? { x: jx + 40, z: jz };
    // a vaga mais perto do palácio que esteja livre (antes ela caía em cima da bicicleta da vitrine)
    const base = modeloPorNome('Guanabara')!;
    const melhor = trafego.vagaLivrePerto(mundo.rede.faixas, alvo.x, alvo.z, base);
    if (!melhor) return null;
    const c = trafego.estacionar(melhor.x, melhor.z, melhor.angulo, { ...base, nome: 'Patrulha', tipo: 'viatura da polícia', trafego: 0 }, '#f2f2f2');
    // faixa azul (o giroflex já vem no desenho do carro): desenho próprio, sem brasão de nenhuma polícia de verdade
    const azul = new MeshStandardNodeMaterial({ color: '#1f3f8f', roughness: 0.5 });
    const [mx, my, mz] = base.meio;
    const faixa = new Mesh(new BoxGeometry(mx * 2 + 0.02, 0.16, mz * 1.6), azul); faixa.position.set(0, my * 0.1, 0); c.visual.carroceria.add(faixa);
    return c;
  })();
  // dinheiro do bolso: entra por missões do caderno, sai no lanche e no ambulante
  const carteira = Carteira.carregar();
  const mostrarDinheiro = (pisca?: number) => {
    const el = document.getElementById('dinheiro');
    if (!el) return;
    el.textContent = Carteira.formatar(carteira.saldo);
    if (pisca) { el.dataset.sinal = pisca > 0 ? 'mais' : 'menos'; el.classList.remove('pisca'); void el.offsetWidth; el.classList.add('pisca'); }
  };
  carteira.aoMudar = (m) => { mostrarDinheiro(m.valor); carteira.salvar(); };
  mostrarDinheiro();
  const justica = new JogoJustica({
    populacao, grade: mundo.grade, interacoes, cena,
    jogador: () => ({ x: jogador.x, z: jogador.z, noCarro: !!jogador.carro, velocidade: jogador.carro ? Math.abs(jogador.carro.fisica.velocidade()) : jogador.velocidadeAPe }),
    baseDaPolicia: () => { const p = viatura?.fisica.corpo.translation(); return p && Math.hypot(p.x - jogador.x, p.z - jogador.z) < 150 ? { x: p.x, z: p.z } : { x: jogador.x + 50, z: jogador.z + 50 }; },
    praca: (() => { const c = mapa.lugares.find((l) => /chafariz/i.test(l.nome ?? '')); return { x: (c?.x ?? jx) + 25, z: c?.z ?? jz }; })(),
    aviso: (t, seg) => mostrarAviso(t, seg),
    cartao: (t, txt, r) => mostrarTexto(t, txt, r),
    carteira: { get saldo() { return carteira.saldo; }, pagar: (v, m) => carteira.pagar(v, m) },
    cumprirPrisao: (dias) => {
      if (jogador.carro) jogador.sair();
      for (let d = 0; d < dias; d++) { relogio.andar(24 * 60); justica.virarDia(); }
      jogador.teleportar(jx, jz);
    },
  });
  // ---------- pombos e ambulantes ----------
  const bandos = pontosDosBandos(mapa.lugares, MOVEL ? 4 : 6).map((p, i) => new Bando(p.x, p.z, MOVEL ? 10 : 14, i + 1, (x, z) => mundo.grade.andavel(x, z)));
  const visualPombos = new VisualPombos(bandos.reduce((s, b) => s + b.pombos.length, 0));
  cena.add(visualPombos.grupo);
  const centroPraca = (() => { const c = mapa.lugares.find((l) => /chafariz/i.test(l.nome ?? '')); return { x: (c?.x ?? jx) + 30, z: c?.z ?? jz }; })();
  const rotaAmbulantes = mundo.destinos.filter((d) => d.tipo === 'passeio' && Math.hypot(d.x - centroPraca.x, d.z - centroPraca.z) < 80)
    .sort((a, b) => Math.atan2(a.z - centroPraca.z, a.x - centroPraca.x) - Math.atan2(b.z - centroPraca.z, b.x - centroPraca.x));
  const ambulantes = rotaAmbulantes.length >= 3 ? new Ambulantes(populacao, mundo.grade, rotaAmbulantes) : null;
  let ambulantePerto: ReturnType<Ambulantes['pertoDe']> = null;
  const perigosPombos: { x: number; z: number; velocidade: number }[] = [];
  // ---------- chuva: ?chuva=1 (ou 0,5) fixa o tempo para testar ----------
  const clima = new Clima(new Date().getDate(), params.has('chuva') ? Math.min(1, +(params.get('chuva') || 1)) : null);
  const visualChuva = new VisualChuva(MOVEL ? 1400 : 2600);
  cena.add(visualChuva.malha);

  /** de quem é o que levou a batida do carro do jogador */
  const donoDoQueBateu = (x: number, z: number, outro: Carro | null, bonde: boolean): { dono: Dono; oque: string; valor: number } | null => {
    if (bonde) return { dono: 'particular', oque: 'bonde (da empresa que opera)', valor: 15000 };
    if (outro) return outro === viatura ? { dono: 'estado', oque: 'viatura da polícia', valor: 9000 } : { dono: 'particular', oque: `carro (${outro.fisica.modelo.nome})`, valor: 6000 };
    const it = interacoes.itens.find((i) => Math.hypot(i.lugar.x - x, i.lugar.z - z) < 3.5);
    if (!it) return null;
    const tabela: Partial<Record<string, { dono: Dono; oque: string; valor: number }>> = {
      banco: { dono: 'municipio', oque: 'banco da praça', valor: 2500 },
      parada: { dono: 'municipio', oque: 'ponto do bonde', valor: 7000 },
      orelhao: { dono: 'particular', oque: 'orelhão (da empresa de telefonia)', valor: 1800 },
      banca: { dono: 'particular', oque: 'banca de jornal', valor: 4000 },
      barraca: { dono: 'particular', oque: 'barraca da feira', valor: 800 },
      comida: { dono: 'particular', oque: 'quiosque', valor: 5000 },
    };
    return tabela[it.lugar.tipo] ?? null;
  };

  const camera = new CameraSeguir(R, fisica, innerWidth / innerHeight);
  aplicarNivel(escolha === 'auto' ? nivelDoDegrau(governador.degrau) : escolha);
  camera.yaw = Math.atan2(jx - (inicio?.x ?? 0), jz - (inicio?.z ?? 0));
  const entrada = new Entrada(tela);
  entrada.aoInteragir = () => audio.iniciar();
  document.querySelectorAll<HTMLButtonElement>('#botoes button').forEach((b) => entrada.botao(b, b.dataset.acao!));

  // campos de navegação e primeiros blocos 3D antes de mostrar o jogo
  etapa('Calculando os caminhos das pessoas…', 0.45);
  for (let i = 0; i < 6 && populacao.prepararCampos(); i++) await new Promise((r) => setTimeout(r, 0));
  if (blocos) {
    etapa('Carregando a cidade…', 0.55);
    blocos.atualizar(jx, jz);
    const precisa = Math.min(blocos.necessarios(jx, jz), MOVEL ? 6 : 9);
    await new Promise<void>((pronto) => {
      const t0 = performance.now();
      const ver = () => {
        const p = blocos.prontos();
        etapa(`Carregando a cidade… ${p} de ${precisa} blocos`, 0.55 + 0.4 * Math.min(1, p / precisa));
        if (p >= precisa || performance.now() - t0 > 25000) pronto(); else { blocos.atualizar(jx, jz); setTimeout(ver, 120); }
      };
      ver();
    });
  }
  const hora0 = params.has('hora') ? +params.get('hora')! : 10;
  let hora = hora0;
  // dia da semana do jogo: o de hoje, ou ?dia=sabado (ou 0 a 6) para testar a feira
  const pedido = (params.get('dia') ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const diaPedido = /^\d$/.test(pedido) ? +pedido : DIAS.findIndex((d) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith(pedido || '#'));
  const relogio = new Relogio(diaPedido >= 0 ? diaPedido : new Date().getDay(), hora0);
  const ctx: Contexto = { hora, jogador: { x: jx, z: jz, vx: 0, vz: 0, aPe: true }, carros: [], podeAtravessar: (x, z, dx, dz) => semaforos.pedestrePode(x, z, dx, dz) };
  populacao.povoar(MOVEL ? 55 : 110, ctx);
  etapa('Pronto!', 1);

  // ---------- interface ----------
  const toque = entrada.toque;
  $('lista-ajuda').innerHTML = toque
    ? '<li>Arraste do lado esquerdo para andar: de leve anda, até o fim corre</li><li>Arraste do lado direito para olhar</li><li><b>Correr</b> dispara, <b>Pular</b> pula, <b>✋ Empurrar</b> empurra quem ou o que está na frente</li><li>Perto de um carro parado aparece <b>Entrar</b></li><li>No carro: o joystick acelera, freia e vira; <b>Freio</b> puxa o freio de mão</li><li>Perto de um lugar histórico, toque em <b>Ler a placa</b> para completar o caderno</li><li>Tomar o carro de alguém, atropelar e fugir são crimes: a polícia vem e o caso vai até o juiz</li>'
    : '<li><kbd>W A S D</kbd> ou setas: andar</li><li>Mouse: olhar (clique na tela para travar o cursor)</li><li><kbd>Shift</kbd> correr, <kbd>Espaço</kbd> pular, <kbd>Q</kbd> empurrar</li><li><kbd>E</kbd> perto de um carro parado: entrar e sair</li><li>No carro: <kbd>W S</kbd> acelera e freia, <kbd>A D</kbd> vira, <kbd>Espaço</kbd> freio de mão, <kbd>H</kbd> buzina, <kbd>R</kbd> desvira</li><li>Perto de um lugar histórico, aperte <kbd>E</kbd> para ler a placa e completar o caderno</li><li>Tomar o carro de alguém, atropelar e fugir são crimes: a polícia vem e o caso vai até o juiz</li>';
  const mostrarAjuda = (v: boolean) => ($('ajuda').style.display = v ? 'grid' : 'none');
  $('jogar').onclick = () => { audio.iniciar(); mostrarAjuda(false); };
  $('b-ajuda').onclick = () => mostrarAjuda(true);
  // botão de gráfico: Auto → Baixo → Médio → Máximo → Ultra → Auto (fica guardado no aparelho)
  $('b-grafico').onclick = () => {
    escolha = proxima(escolha);
    salvarEscolha(escolha);
    nivelAtual = null;
    aplicarNivel(escolha === 'auto' ? nivelDoDegrau(governador.degrau) : escolha);
    const sombraDepois = escolha !== 'auto' && PERFIS[escolha].sombra !== tamSombra ? ' (a sombra nova vale quando abrir o jogo de novo)' : '';
    mostrarAviso(escolha === 'auto' ? 'Gráfico automático: ajusta sozinho pelo aparelho' : `Gráfico ${PERFIS[escolha].rotulo}${escolha === 'ultra' ? ': o mais bonito, pede aparelho forte' : ''}${sombraDepois}`, 3.5);
  };
  $('b-som').onclick = () => { audio.iniciar(); $('b-som').style.opacity = audio.alternar() ? '1' : '0.45'; };
  const historicos = mapa.lugares.filter((l) => l.tipo === 'historico' || l.tipo === 'barca');
  const totalCaderno = historicos.filter((l) => HISTORIA[l.nome ?? '']).length;
  const atualizarCaderno = () => ($('b-caderno').textContent = `${[...caderno()].filter((n) => historicos.some((h) => h.nome === n)).length}/${totalCaderno}`);
  // ---------- missões de descoberta: pista → lugar → pergunta → próxima pista ----------
  let salvoMissoes = null;
  try { salvoMissoes = JSON.parse(localStorage.getItem('pracaViva.missoes') ?? 'null'); } catch { /* sem armazenamento */ }
  const missoes = new Missoes(MISSOES, salvoMissoes);
  const salvarMissoes = () => { try { localStorage.setItem('pracaViva.missoes', JSON.stringify(missoes.estado)); } catch { /* */ } };
  let perguntando = '';
  const abrirCaderno = () => {
    const anotados = [...caderno()].filter((n) => historicos.some((h) => h.nome === n));
    const feitas = missoes.estado.concluidas.map((c) => `${missoes.missao(c.id)?.titulo} (${c.acertos}/${c.total})`);
    const ativa = missoes.missao();
    dialogo('Caderno de história',
      `Lugares anotados: ${anotados.length ? anotados.join(', ') : 'nenhum ainda'}. ${feitas.length ? `Missões feitas: ${feitas.join(', ')}.` : 'Escolha uma missão: uma pista leva a um lugar, e lá tem uma pergunta.'}${ativa ? ` Agora: ${ativa.titulo}.` : ''}`,
      [
        ...missoes.todas.filter((m) => m.id !== ativa?.id).map((m) => ({ rotulo: `${missoes.estado.concluidas.some((c) => c.id === m.id) ? 'Refazer' : 'Começar'}: ${m.titulo}`, acao: () => { missoes.comecar(m.id); salvarMissoes(); mostrarAviso(missoes.etapa()!.pista, 5); } })),
        ...(ativa ? [{ rotulo: 'Desistir da missão', acao: () => { missoes.desistir(); salvarMissoes(); } }] : []),
        { rotulo: 'Fechar' },
      ]);
  };
  $('b-caderno').onclick = abrirCaderno;
  const perguntar = (lugar: string) => {
    const e = missoes.etapa();
    if (!e || perguntando) return;
    perguntando = lugar;
    // embaralha as opções (a certa não fica sempre em primeiro)
    const ordem = e.opcoes.map((_, i) => i).sort(() => Math.random() - 0.5);
    dialogo(lugar, e.pergunta, ordem.map((i) => ({ rotulo: e.opcoes[i], acao: () => {
      // a bolsa paga só a primeira vez: refazer a missão é para aprender, não para juntar dinheiro
      const idAtiva = missoes.estado.ativa?.id, jaFeita = missoes.estado.concluidas.some((c) => c.id === idAtiva);
      const r = missoes.responder(i)!;
      salvarMissoes();
      if (!jaFeita && r.certo) carteira.ganhar(GANHOS.acertoMissao, 'acerto no caderno');
      if (!jaFeita && r.fim) carteira.ganhar(GANHOS.missao, 'bolsa da missão');
      const prox = missoes.etapa();
      dialogo(r.certo ? 'Isso mesmo!' : 'Quase', `${r.certo ? '' : `A resposta é: ${e.opcoes[e.certa]}. `}${r.explica}${r.fim ? ' Missão concluída!' : ''}`,
        [{ rotulo: r.fim ? 'Fechar' : 'Próxima pista', acao: () => { perguntando = ''; if (prox) mostrarAviso(prox.pista, 5); } }]);
    } })));
  };
  const SETAS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  atualizarCaderno();
  // na tela só a marca pequena do mapa; os créditos completos ficam na ajuda (?)
  const osm = mapa.fonte === 'osm';
  $('creditos').innerHTML = osm ? '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>' : '';
  $('creditos-ajuda').innerHTML = '<b>Créditos</b><br>' + (osm
    ? 'Mapa: dados © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores do OpenStreetMap</a> (ODbL) e mapa do Detetive Cidadão'
    : 'Mapa provisório') + '<br>Pessoas e animações: <a href="https://quaternius.com" target="_blank" rel="noopener">Quaternius</a> (CC0) · Luz do céu: Poly Haven (CC0)';
  const debug = params.has('debug');
  if (debug) $('debug').style.display = 'block';

  let cartaoAte = 0, placaPerto = '', cartaoDe = '';
  const fecharCartao = () => { $('cartao').style.display = 'none'; cartaoAte = 0; cartaoDe = ''; };
  // fecha no X, num toque no cartão ou arrastando para cima
  {
    const c = $('cartao');
    let y0 = 0;
    c.addEventListener('pointerdown', (ev) => { y0 = ev.clientY; ev.stopPropagation(); });
    c.addEventListener('pointerup', (ev) => { ev.stopPropagation(); if (Math.abs(ev.clientY - y0) < 12 || y0 - ev.clientY > 30) fecharCartao(); });
  }
  const mostrarTexto = (titulo: string, texto: string, rodape: string) => {
    const c = $('cartao');
    c.querySelector('h3')!.textContent = titulo;
    c.querySelector('p')!.textContent = texto;
    c.querySelector('small')!.textContent = rodape;
    c.style.display = 'block';
    cartaoAte = performance.now() + 9000;
    cartaoDe = '';
  };
  const mostrarCartao = (nome: string) => {
    const h = HISTORIA[nome];
    if (!h) return;
    const novo = anotar(nome);
    const c = $('cartao');
    c.querySelector('h3')!.textContent = h.titulo;
    c.querySelector('p')!.textContent = h.texto;
    c.querySelector('small')!.textContent = novo ? 'Anotado no seu caderno de história.' : 'Já está no seu caderno.';
    c.style.display = 'block';
    // a história fica até você fechar ou se afastar da placa
    cartaoAte = 0;
    cartaoDe = nome;
    atualizarCaderno();
  };

  // balões de fala sobre as cabeças
  const falas: { eid: number; el: HTMLDivElement; ate: number }[] = [];
  // ---------- vida de perto: para onde cada um olha, humor e fala ----------
  const falandoAgora = new Set<number>();
  const olharDe = new Map<number, Vector3>();
  const vidaDe = (eid: number, x: number, z: number): { olhar: Vector3 | null; humor: Humor; falando: boolean } | undefined => {
    if (Math.abs(x - jogador.x) > 40 || Math.abs(z - jogador.z) > 40) return undefined;
    const alvo = olharDe.get(eid) ?? new Vector3();
    olharDe.set(eid, alvo);
    const medo = Necess.medo[eid], acao = Mente.acao[eid], parceiro = Mente.parceiro[eid];
    const humor: Humor = medo > 0.5 ? 'medo' : Movimento.travado[eid] > 0 && medo < 0.3 ? 'irritado' : acao === Acao.Conversar ? 'alegre' : 'calmo';
    let olhar: Vector3 | null = null;
    const dJog = Math.hypot(jogador.x - x, jogador.z - z);
    if (acao === Acao.Conversar && parceiro >= 0) olhar = alvo.set(Posicao.x[parceiro], jogador.y + 1.55, Posicao.z[parceiro]);
    else if (medo > 0.45) olhar = alvo.set(Mente.alvoX[eid], jogador.y + 1.2, Mente.alvoZ[eid]);
    // quem passa perto do jogador olha para ele (um em cada três, para não parecer combinado)
    else if (!jogador.carro && dJog < 5.5 && eid % 3 !== 0) olhar = alvo.set(jogador.x, jogador.y + 1.6, jogador.z);
    else if (jogador.carro && dJog < 12 && Math.abs(jogador.carro.fisica.velocidade()) > 8) olhar = alvo.set(jogador.x, jogador.y + 0.8, jogador.z);
    return { olhar, humor, falando: falandoAgora.has(eid) };
  };
  const vidaJogador = new VidaCorpo(99);
  const olharJogador = new Vector3();
  populacao.falar = (eid, texto) => {
    if (falas.length > 6) return;
    const d = Math.hypot(Posicao.x[eid] - jogador.x, Posicao.z[eid] - jogador.z);
    if (d > 30) return;
    const el = document.createElement('div');
    el.className = 'fala';
    el.textContent = texto;
    $('falas').appendChild(el);
    falas.push({ eid, el, ate: performance.now() + 2600 });
  };

  eventos.ouvir((e) => {
    const d = Math.hypot(e.x - jogador.x, e.z - jogador.z);
    const vol = Math.max(0, 1 - d / 120);
    if (e.tipo === 'buzina' && vol > 0) audio.buzina(vol);
    if ((e.tipo === 'batida' || e.tipo === 'atropelamento') && vol > 0) audio.batida(e.forca * vol);
  });

  // ---------- colisões: carros entre si e carros com pessoas ----------
  const fila = new R.EventQueue(true);
  const carroPorColisor = new Map<number, Carro>();
  const vizinhosTmp: number[] = [];

  const passoFisica = (dt: number) => {
    for (const c of trafego.carros) {
      c.fisica.passo(dt);
      carroPorColisor.set(c.fisica.colisor.handle, c);
    }
    batidas.marcar(trafego.carros);
    fisica.step(fila);
    fila.drainContactForceEvents((ev) => {
      const a = carroPorColisor.get(ev.collider1()), b = carroPorColisor.get(ev.collider2());
      for (const c of [a, b]) {
        if (!c) continue;
        const bat = batidas.avaliar(c);
        if (!bat) continue;
        const danoAntes = c.fisica.dano;
        // duas ou três batidas fortes já fazem fumaça (antes eram umas cinco e ninguém via)
        c.fisica.dano = Math.min(1, c.fisica.dano + bat.forca * 0.32);
        c.visual.danificar(c.fisica.dano);
        // quem dirige fica sabendo quando o carro piora
        if (c === jogador.carro) {
          const passou = (k: number) => danoAntes < k && c.fisica.dano >= k;
          if (passou(0.95)) { mostrarAviso('O motor pegou fogo e parou. Saia do carro!', 5); audio.batida(0.8); }
          else if (passou(0.75)) mostrarAviso('Motor muito danificado: fumaça preta', 3.5);
          else if (passou(0.45)) mostrarAviso('O carro começou a soltar fumaça', 3);
          else if (bat.forca > 0.35) mostrarAviso(`Batida! Carro com ${Math.round((1 - c.fisica.dano) * 100)}% de saúde`, 2);
        }
        // amassa do lado de onde veio a pancada (o contrário de para onde o carro foi jogado)
        {
          const rumo = c.fisica.rumo(), ix = -bat.dvx, iz = -bat.dvz;
          c.visual.amassar(ix * Math.cos(rumo) - iz * Math.sin(rumo), ix * Math.sin(rumo) + iz * Math.cos(rumo), bat.forca);
        }
        const p = c.fisica.corpo.translation();
        // batida leve assusta só quem está perto; forte, a praça toda
        eventos.emitir('batida', p.x, p.z, bat.forca, 12 + 33 * bat.forca, -1);
        if (c.ia && bat.forca > 0.3) c.ia.parado = Math.max(c.ia.parado, 0);
        // o carro do jogador bateu forte: prejuízo para o dono do que ele acertou
        if (c === jogador.carro && bat.forca > 0.25) {
          const o1 = ev.collider1(), o2 = ev.collider2(), outroCol = carroPorColisor.get(o1) === c ? o2 : o1;
          const outro = carroPorColisor.get(outroCol) ?? null;
          const alvo = donoDoQueBateu(p.x, p.z, outro, !!vlt?.colisores.includes(outroCol));
          if (alvo) justica.dano(alvo.dono, alvo.oque, alvo.valor * Math.min(1, bat.forca * 1.5));
        }
      }
    });
    // o jogador a pé contra os carros: devagar o carro empurra, rápido derruba
    if (!jogador.carro && !jogador.interacao) {
      for (const c of trafego.carros) {
        const p = c.fisica.corpo.translation();
        if (Math.abs(p.x - jogador.x) > 9 || Math.abs(p.z - jogador.z) > 9) continue;
        const v = c.fisica.corpo.linvel(), [mx, , mz] = c.fisica.modelo.meio;
        const k = contatoComCarro(jogador.x, jogador.z, 0.3, { x: p.x, z: p.z, rumo: c.fisica.rumo(), mx, mz, vx: v.x, vz: v.z });
        if (k.tipo === 'empurra') jogador.empurrar(k.dx, k.dz);
        else if (k.tipo === 'derruba' && jogador.derrubar(k.vx, k.vz)) {
          eventos.emitir('atropelamento', jogador.x, jogador.z, 0.8, 25, -1);
          mostrarAviso(['Ai! Olha o carro!', 'Opa, essa doeu!', 'Cuidado com o trânsito!'][Math.floor(Math.random() * 3)], 2);
          audio.batida(0.5);
        }
      }
    }
    // atropelamentos: cada carro rápido olha quem está no seu retângulo
    for (const c of trafego.carros) {
      const v = c.fisica.corpo.linvel();
      const vel = Math.hypot(v.x, v.z);
      if (vel < 1.6) continue;
      const p = c.fisica.corpo.translation(), rumo = c.fisica.rumo();
      const [mx, , mz] = c.fisica.modelo.meio;
      const fx = Math.sin(rumo), fz = Math.cos(rumo);
      vizinhosTmp.length = 0;
      populacao.hash.vizinhos(p.x, p.z, mz + 1.2, (eid) => vizinhosTmp.push(eid));
      for (const eid of vizinhosTmp) {
        if (populacao.caido(eid)) continue; // quem já está no chão não é atropelado de novo a cada passo
        const rx = Posicao.x[eid] - p.x, rz = Posicao.z[eid] - p.z;
        const frente = rx * fx + rz * fz, lado = rx * fz - rz * fx;
        if (Math.abs(frente) < mz + 0.35 && Math.abs(lado) < mx + 0.3) {
          populacao.atropelar(eid, v.x, v.z);
          if (c === jogador.carro && vel > 3) justica.atropelou(eid, Posicao.x[eid], Posicao.z[eid]);
          eventos.emitir('atropelamento', Posicao.x[eid], Posicao.z[eid], Math.min(1, vel / 9), 40, eid);
          // o impacto freia um pouco o carro
          c.fisica.corpo.applyImpulse({ x: -v.x * 35, y: 0, z: -v.z * 35 }, true);
        }
      }
    }
  };

  const pedestreNoCaminho = (x: number, z: number, raio: number) => {
    let achou = false;
    populacao.hash.vizinhos(x, z, raio, () => { achou = true; });
    if (!achou && !jogador.carro && Math.hypot(jogador.x - x, jogador.z - z) < raio) achou = true;
    return achou;
  };

  const resumoAcoes = () => {
    const n: Record<string, number> = {};
    for (const eid of populacao.vivos) n[Visual.anim[eid]] = (n[Visual.anim[eid]] ?? 0) + 1;
    return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ');
  };

  // ---------- laço ----------
  let acumulado = 0, ultimo = performance.now(), fps = 60, quadros = 0, relogioFps = 0, tempoSim = 0;
  const pessoas: PessoaVisivel[] = [];
  const cabeca = new Vector3();
  const carrosVistos: CarroVisto[] = [];
  let aviso = '', modoBotoes = '', avisoFixo = '', avisoFixoAte = 0;
  let interagivelPerto: ReturnType<Interacoes['perto']> = null;
  const pertoDeVeiculo = () => trafego.carros.some((c) => !c.ia && distanciaAoVeiculo(c) < 1.8);
  const mostrarAviso = (texto: string, segundos: number) => { avisoFixo = texto; avisoFixoAte = performance.now() + segundos * 1000; };
  /** distância do jogador até a lateral do veículo (não até o centro: o ônibus tem 11 m) */
  // roubo de carro em andamento (a sequência da porta)
  let roubo: { r: RouboCarro; c: Carro } | null = null;
  const distanciaAoVeiculo = (c: Carro) => {
    const p = c.fisica.corpo.translation(), a = c.fisica.rumo(), [mx, , mz] = c.fisica.modelo.meio;
    const rx = jogador.x - p.x, rz = jogador.z - p.z;
    const frente = rx * Math.sin(a) + rz * Math.cos(a), lado = rx * Math.cos(a) - rz * Math.sin(a);
    return Math.hypot(Math.max(0, Math.abs(lado) - mx), Math.max(0, Math.abs(frente) - mz));
  };
  const gesto = new Gesto();
  let avisouViasDeFato = false;
  let alvoGesto: Alvo | null = null, carroGesto: Carro | null = null, dirGestoX = 0, dirGestoZ = 1, apertouEmpurrar = false;
  const candidatosEmpurrao = (): Alvo[] => {
    const cand: Alvo[] = [];
    populacao.hash.vizinhos(jogador.x, jogador.z, 2.2, (eid) => { if (!populacao.caido(eid)) cand.push({ tipo: 'pessoa', id: eid, x: Posicao.x[eid], z: Posicao.z[eid] }); });
    trafego.carros.forEach((c, i) => {
      if (c === jogador.carro) return;
      const d = distanciaAoVeiculo(c);
      if (d > 1.2) return;
      // o ponto do veículo mais perto fica na direção do centro, à distância da lataria
      const p = c.fisica.corpo.translation(), dx = p.x - jogador.x, dz = p.z - jogador.z, l = Math.hypot(dx, dz) || 1;
      cand.push({ tipo: 'veiculo', id: i, x: jogador.x + (dx / l) * Math.max(0.3, d + 0.3), z: jogador.z + (dz / l) * Math.max(0.3, d + 0.3), massa: c.fisica.modelo.massa });
    });
    return cand;
  };
  /** apertou: vira de frente para quem está perto e começa o gesto (o empurrão chega no meio dele) */
  const comecarEmpurrao = () => {
    if (!gesto.pedir()) return;
    alvoGesto = alvoDoEmpurrao(jogador.x, jogador.z, jogador.rumo, candidatosEmpurrao());
    carroGesto = alvoGesto?.tipo === 'veiculo' ? trafego.carros[alvoGesto.id] ?? null : null;
    if (alvoGesto) jogador.rumo = Math.atan2(alvoGesto.x - jogador.x, alvoGesto.z - jogador.z);
    // a direção do empurrão fica presa no começo do gesto (andar no meio não desvia)
    dirGestoX = Math.sin(jogador.rumo); dirGestoZ = Math.cos(jogador.rumo);
  };
  const empurrarAgora = () => {
    const a = alvoGesto, c = carroGesto;
    alvoGesto = null; carroGesto = null;
    if (!a) return;
    const fx = dirGestoX, fz = dirGestoZ;
    if (a.tipo === 'veiculo') {
      if (!c || !trafego.carros.includes(c) || distanciaAoVeiculo(c) > 1.4 || Math.abs(c.fisica.velocidade()) > 3) return;
      c.empurrado = 0.6;
      audio.batida(0.05);
      const dv = deltaVNoVeiculo(a.massa ?? 1000), m = c.fisica.corpo.mass();
      c.fisica.corpo.applyImpulse({ x: fx * dv * m, y: 0, z: fz * dv * m }, true);
      if ((a.massa ?? 0) > 400) mostrarAviso('Carro é pesado: segure ✋ Empurrar encostado nele', 2.5);
      return;
    }
    if (Math.hypot(Posicao.x[a.id] - jogador.x, Posicao.z[a.id] - jogador.z) > 2.3) return;
    audio.batida(0.05);
    if (populacao.caido(a.id)) return;
    const vel = forcaNaPessoa(jogador.velocidadeAPe);
    populacao.trombar(a.id, fx, fz, vel);
    const derruba = vel >= TROMBADA.derruba && populacao.caido(a.id); // só conta se caiu mesmo
    if (!derruba) populacao.falar(a.id, ['Ei, sem empurrar!', 'Qual é, cara?', 'Calma aí!'][Math.floor(Math.random() * 3)]);
    eventos.emitir('esbarrao', Posicao.x[a.id], Posicao.z[a.id], derruba ? 0.6 : 0.3, derruba ? 16 : 8, a.id);
    // derrubar alguém de propósito é contravenção; só empurrar, o jogo ensina uma vez
    if (derruba) justica.crime('vias_de_fato', Posicao.x[a.id], Posicao.z[a.id], a.id);
    else if (!avisouViasDeFato) { avisouViasDeFato = true; mostrarAviso('Empurrar alguém pode ser vias de fato (art. 21 da Lei das Contravenções Penais)', 4); }
  };
  /** segurando o botão encostado num veículo: empurra devagar, como um carro enguiçado */
  let empurrandoCarro = false;
  const empurrarSegurando = (dt: number) => {
    const fx = Math.sin(jogador.rumo), fz = Math.cos(jogador.rumo);
    let melhor: Carro | null = null, dm = 0.55;
    for (const c of trafego.carros) {
      if (c === jogador.carro) continue;
      const d = distanciaAoVeiculo(c);
      if (d > dm) continue;
      const p = c.fisica.corpo.translation(), dx = p.x - jogador.x, dz = p.z - jogador.z, l = Math.hypot(dx, dz) || 1;
      if ((dx * fx + dz * fz) / l < 0.5) continue; // só o que está na frente
      melhor = c; dm = d;
    }
    empurrandoCarro = !!melhor;
    if (!melhor) return;
    melhor.empurrado = 0.3; // solta o freio enquanto as mãos estão nele
    const v = melhor.fisica.corpo.linvel(), vAoLongo = v.x * fx + v.z * fz;
    const f = forcaEmpurrando(vAoLongo) * dt;
    melhor.fisica.corpo.applyImpulse({ x: fx * f, y: 0, z: fz * f }, true);
  };
  const velAnterior = new Map<number, [number, number]>();
  // interpolação de quadro: desenha entre o passo de física anterior e o atual (tira o tranco)
  const interp = new Interpolador();
  const poseTmp: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
  const guardarPoses = () => {
    poseTmp.x = jogador.x; poseTmp.y = jogador.y; poseTmp.z = jogador.z; poseTmp.qx = poseTmp.qz = 0; poseTmp.qy = Math.sin(jogador.rumo / 2); poseTmp.qw = Math.cos(jogador.rumo / 2);
    interp.guardar('jogador', poseTmp);
    for (const c of trafego.carros) {
      const t = c.fisica.corpo.translation(), q = c.fisica.corpo.rotation();
      poseTmp.x = t.x; poseTmp.y = t.y; poseTmp.z = t.z; poseTmp.qx = q.x; poseTmp.qy = q.y; poseTmp.qz = q.z; poseTmp.qw = q.w;
      interp.guardar(c.id, poseTmp);
    }
  };
  const aceleracao = new Map<number, [number, number]>();
  // pessoas: a simulação anda a 30 Hz; guardamos a posição de antes para desenhar entre as duas
  const posesGente = new PosesGente();
  const ondeDesenhar = { x: 0, z: 0 };

  const quadro = () => {
    const agora = performance.now();
    const dtReal = Math.min(0.1, (agora - ultimo) / 1000);
    ultimo = agora;
    quadros++; relogioFps += dtReal;
    if (relogioFps > 0.5) { fps = Math.round(quadros / relogioFps); quadros = 0; relogioFps = 0; }

    const e = entrada.ler();

    if (e.empurrar) apertouEmpurrar = true; // o toque não se perde em quadro sem passo de física
    const t0 = performance.now();
    // ações de um toque
    let sairDaInteracao = false;
    if (e.usar) {
      if (jogador.carro) { if (Math.abs(jogador.carro.fisica.velocidade()) < 4) jogador.sair(); }
      else if (jogador.interacao) sairDaInteracao = true;
      else if (!pertoDeVeiculo() && ambulantePerto) {
        const v = ambulantePerto;
        if (!carteira.pagar(PRECOS.ambulante, 'ambulante')) { mostrarAviso(`Sem dinheiro: custa ${Carteira.formatar(PRECOS.ambulante)}. Faça uma missão do caderno`, 3.5); }
        else {
        mostrarAviso(`“${v.produto.pedido}” (${Carteira.formatar(PRECOS.ambulante)})`, 2.5);
        setTimeout(() => populacao.falar(v.eid, v.produto.resposta), 900);
        }
      } else if (!pertoDeVeiculo() && !interagivelPerto && placaPerto) {
        // ler a placa do lugar histórico: só quando você pede
        if (cartaoDe === placaPerto) fecharCartao(); else mostrarCartao(placaPerto);
      } else if (!pertoDeVeiculo() && interagivelPerto) {
        // sentar no banco, comprar um lanche...: o mesmo cadastro que as pessoas da rua usam
        const { item, vaga } = interagivelPerto;
        const paga = item.tipo.preco ?? 0;
        const semDinheiro = paga > carteira.saldo;
        if (semDinheiro) mostrarAviso(`Sem dinheiro: custa ${Carteira.formatar(paga)}. Faça uma missão do caderno`, 3.5);
        const v = semDinheiro ? null : interacoes.ocupar(item.lugar.id, JOGADOR, vaga);
        if (v && paga) carteira.pagar(paga, item.tipo.verbo);
        if (v) {
          jogador.interagir(item.lugar.id, item.tipo, v);
          const cartao = item.tipo.cartao?.(item.lugar);
          if (cartao) mostrarTexto(cartao.titulo, cartao.texto, '');
          if (item.tipo.falas) mostrarAviso(`“${item.tipo.falas[Math.floor(Math.random() * item.tipo.falas.length)]}”`, 3);
        }
      } else {
        const perto = trafego.carros
          .map((c) => ({ c, d: distanciaAoVeiculo(c) }))
          .filter(({ c, d }) => d < 1.8 && (!c.ia || Math.abs(c.fisica.velocidade()) < 1.5))
          .sort((a, b) => a.d - b.d)[0];
        if (perto) {
          const c = perto.c, p = c.fisica.corpo.translation();
          if (c.ia) {
            // tomar o carro de quem dirige é roubo: vai até a porta, abre, puxa o motorista e entra
            if (!roubo) { c.roubando = true; roubo = { r: new RouboCarro(), c }; }
          } else {
            jogador.entrar(c);
            if (c === viatura) justica.crime('furto_veiculo', p.x, p.z);
            else { const m = c.fisica.modelo; mostrarAviso(`${m.nome} · ${m.tipo}`, 2.5); }
          }
        }
      }
    }
    if (e.buzina) { const p = jogador; eventos.emitir('buzina', p.x, p.z, jogador.carro ? 0.45 : 0.2, 22, -1); if (!jogador.carro) audio.buzina(0.5); }
    if (e.desvirar && jogador.carro) jogador.carro.fisica.desvirar();

    acumulado += dtReal;
    let passos = 0;
    if (justica.pausado) acumulado = 0;
    while (acumulado >= PASSO && passos < 4) {
      guardarPoses();
      atualizarCorposPessoas();
      if (jogador.carro) jogador.dirigir(PASSO, e);
      else if (jogador.interacao) {
        const terminou = jogador.passoInteracao(PASSO, e, sairDaInteracao);
        if (terminou !== null) { interacoes.liberar(JOGADOR); justica.usou(terminou); }
        sairDaInteracao = false;
      } else if (roubo) {
        // roubo em andamento: o jogo leva o jogador até a porta e faz a cena
        const { r, c } = roubo;
        const p = c.fisica.corpo.translation(), [mx, , mz] = c.fisica.modelo.meio;
        const porta = portaDoMotorista({ x: p.x, z: p.z, rumo: c.fisica.rumo(), mx, mz });
        const dx = porta.x - jogador.x, dz = porta.z - jogador.z, d = Math.hypot(dx, dz);
        jogador.animForcada = r.fase === 'ir' ? null : 'ajudar';
        if (r.fase === 'ir' && d > 0.3) jogador.andar(PASSO, { ...e, mx: 0, my: Math.min(1, d * 1.5), correr: false, pular: false }, [dx / d, dz / d]);
        else { jogador.rumo = porta.olhar; jogador.andar(PASSO, { ...e, mx: 0, my: 0, pular: false }, camera.frente()); jogador.rumo = porta.olhar; }
        const ev = r.passo(PASSO, d < 0.35);
        c.visual.abrirPorta(r.porta);
        if (ev === 'abriu') audio.batida(0.15);
        if (ev === 'puxou') {
          // o motorista sai puxado e cai do lado de fora; depois levanta e foge ou reclama
          const m = populacao.nascer(porta.dentroX, porta.dentroZ);
          const ox = Math.cos(c.fisica.rumo()), oz = -Math.sin(c.fisica.rumo());
          populacao.atropelar(m, ox * 3.2, oz * 3.2);
          populacao.falar(m, ['Ei! Meu carro!', 'Socorro! Ladrão!', 'Larga meu carro!'][Math.floor(Math.random() * 3)]);
          eventos.emitir('grito', p.x, p.z, 1, 30, m);
          justica.crime('roubo_veiculo', p.x, p.z, m);
        }
        if (ev === 'entrou') { c.roubando = false; jogador.animForcada = null; jogador.entrar(c); c.visual.abrirPorta(0); roubo = null; }
        // o carro foi embora ou o jogador caiu: desiste
        else if (d > 6 || jogador.caido > 0) { c.roubando = false; jogador.animForcada = null; c.visual.abrirPorta(0); roubo = null; }
      } else {
        jogador.andar(PASSO, e, camera.frente());
        // empurrar com as mãos: um toque dá um empurrão (vira para quem está perto); segurando
        // encostado num carro, empurra devagar. A animação de empurrar toca nos dois casos.
        if (apertouEmpurrar && jogador.caido <= 0) comecarEmpurrao();
        apertouEmpurrar = false;
        gesto.passo(PASSO);
        if (gesto.contato(PASSO)) empurrarAgora();
        if (e.segurandoEmpurrar && jogador.caido <= 0 && !gesto.ativo) empurrarSegurando(PASSO); else empurrandoCarro = false;
        jogador.animForcada = gesto.ativo || empurrandoCarro ? 'empurrar' : null;
        // esbarrou em alguém: andando a pessoa abre caminho, correndo tropeça, em disparada cai
        for (const t of jogador.esbarroes) {
          const eid = corposPessoas.pessoa(t.colisor);
          if (eid < 0) continue;
          // a cápsula pode ter acabado de trocar de dono (quem caiu sai da lista e a cápsula vai
          // para o próximo): só conta se a pessoa está mesmo encostada no jogador. Sem isto,
          // derrubar alguém derrubava também quem vinha atrás.
          if (Math.hypot(Posicao.x[eid] - jogador.x, Posicao.z[eid] - jogador.z) > 0.3 + 0.27 + 0.35) continue;
          const caiu = t.vel >= TROMBADA.derruba;
          populacao.trombar(eid, t.dx, t.dz, t.vel);
          // alguém derrubado chama a atenção de quem está perto (olham, os medrosos se afastam)
          if (caiu) eventos.emitir('esbarrao', Posicao.x[eid], Posicao.z[eid], 0.4, 14, eid);
        }
      }
      passoFisica(PASSO);
      acumulado -= PASSO;
      passos++;
    }
    if (passos === 4) acumulado = 0;
    const alfa = Math.min(1, acumulado / PASSO);
    posesGente.avancar(dtReal);
    // o corpo do jogador a pé é desenhado entre os dois passos de física
    const pj = interp.desenhar('jogador', { x: jogador.x, y: jogador.y, z: jogador.z, qx: 0, qy: Math.sin(jogador.rumo / 2), qz: 0, qw: Math.cos(jogador.rumo / 2) }, alfa);
    const jx = pj.x, jy = pj.y, jz = pj.z;
    if (!jogador.carro && !jogador.interacao) {
      jogador.humano.raiz.position.set(jx, jy, jz);
      jogador.humano.raiz.rotation.y = 2 * Math.atan2(pj.qy, pj.qw);
      // a animação anda no ritmo da tela (e não só nos quadros em que a física deu passo)
      jogador.humano.atualizar(dtReal);
      // vida no jogador: pisca, respira (forte depois de correr) e olha para quem está perto;
      // parado, olha para onde a câmera aponta
      if (jogador.humano.partesVivas && jogador.caido <= 0) {
        let alvo: Vector3 | null = null, dm = 4.5;
        populacao.hash.vizinhos(jx, jz, 4.5, (e) => { const d = Math.hypot(Posicao.x[e] - jx, Posicao.z[e] - jz); if (d < dm) { dm = d; alvo = olharJogador.set(Posicao.x[e], jy + 1.55, Posicao.z[e]); } });
        if (!alvo && jogador.velocidadeAPe < 0.3) { const [fx, fz] = camera.frente(); alvo = olharJogador.set(jx + fx * 10, jy + 1.5, jz + fz * 10); }
        vidaJogador.aplicar(dtReal, jogador.humano.raiz, jogador.humano.partesVivas(), { olhar: alvo, humor: 'calmo', falando: false, esforco: jogador.velocidadeAPe > 3.5 ? 2 : jogador.velocidadeAPe > 0.3 ? 1 : 0 });
      }
    }

    // simulação de pessoas e trânsito (30 vezes por segundo basta)
    tempoSim += dtReal;
    if (tempoSim >= 1 / 30) {
      const dt = Math.min(0.1, tempoSim);
      tempoSim = 0;
      const diaAntes = relogio.dia;
      relogio.andar(dt); hora = relogio.hora; // 1 minuto do jogo por segundo
      if (relogio.dia !== diaAntes) justica.virarDia();
      justica.passo(dt);
      ambulantes?.passo(dt, { x: jogador.x, z: jogador.z, aPe: !jogador.carro });
      clima.passo(dt); populacao.chuva = clima.chuva;
      agenda.passo(relogio.tempo);
      // bonde: anda no trilho e para para quem estiver no caminho (menos quem espera no ponto)
      if (vlt) {
        const ev = vlt.passo(dt, (x, z, r) => {
          let achou = !jogador.carro && Math.hypot(jogador.x - x, jogador.z - z) < r;
          if (!achou) populacao.hash.vizinhos(x, z, r, (eid) => { if (!achou && !populacao.esperandoBonde(eid)) achou = true; });
          if (!achou) achou = trafego.carros.some((c) => { const p = c.fisica.corpo.translation(); return Math.hypot(p.x - x, p.z - z) < r + 1.5; });
          return achou;
        });
        if (ev === 'chegou' && pontoVlt) populacao.embarcarEDesembarcar(pontoVlt.x, pontoVlt.z, 12, 3 + Math.floor(Math.random() * 6));
        if (vlt.sino) { const p = vlt.posicao(); eventos.emitir('buzina', p.x, p.z, 0.15, 15, -1); if (Math.hypot(p.x - jogador.x, p.z - jogador.z) < 40) audio.buzina(0.25); }
      }
      carrosVistos.length = 0;
      for (const c of trafego.carros) {
        const p = c.fisica.corpo.translation(), v = c.fisica.corpo.linvel();
        carrosVistos.push({ x: p.x, z: p.z, vx: v.x, vz: v.z, rumo: c.fisica.rumo(), meioX: c.fisica.modelo.meio[0], meioZ: c.fisica.modelo.meio[2], id: c.id });
      }
      ctx.hora = hora;
      ctx.carros = carrosVistos;
      ctx.jogador.x = jogador.x; ctx.jogador.z = jogador.z; ctx.jogador.vx = jogador.vx; ctx.jogador.vz = jogador.vz; ctx.jogador.aPe = !jogador.carro;
      posesGente.antesDoPasso(populacao.vivos, dt);
      populacao.passo(dt, ctx);
      eventos.passo(dt);
      // pausado (diálogo, processo): a física para, então o trânsito também (senão contava "preso" e sumia)
      // o motorista vê quem está perto (posição e para onde vai) e sabe para onde a câmera olha:
      // carro enguiçado só some onde ninguém está vendo
      { const q = camera.camera.quaternion, cp = camera.camera.position; trafego.vista = { x: cp.x, z: cp.z, dx: -2 * (q.x * q.z + q.w * q.y), dz: -(1 - 2 * (q.x * q.x + q.y * q.y)) }; }
      if (!justica.pausado) trafego.passo(dt, pedestreNoCaminho, jogador, jogador.carro);
      populacao.prepararCampos(false);
      populacao.trabalharCampos(MOVEL ? 6000 : 12000);
      blocos?.atualizar(jogador.x, jogador.z);
    }
    const tSim = performance.now() - t0;
    medidor.quadro(dtReal * 1000, tSim); ultimoSegundo.quadro(dtReal * 1000, tSim);
    relogioGovernador += dtReal;
    if (relogioGovernador >= 1) {
      if (escolha === 'auto') governador.passo(relogioGovernador, ultimoSegundo.relatorio().p95QuadroMs);
      relogioGovernador = 0; ultimoSegundo.zerar();
      if (medir) {
        const r = medidor.relatorio(memoriaJsMB());
        $('debug').style.display = 'block';
        $('debug').textContent = `MEDIÇÃO (${(medidor.relatorio().amostras / 60).toFixed(0)} s de janela)\n${r.dentroDaMeta ? 'dentro da meta' : 'fora da meta: ' + r.falhas.join('; ')}\nfps ${r.fps.toFixed(0)} · quadro p50 ${r.p50QuadroMs.toFixed(1)} ms · p95 ${r.p95QuadroMs.toFixed(1)} · p99 ${r.p99QuadroMs.toFixed(1)}\ntravões ${r.travoes} (${r.travoesPorMinuto.toFixed(1)}/min)\nsimulação ${r.simulacaoMs.toFixed(1)} ms (p95 ${r.simulacaoP95Ms.toFixed(1)})\nmemória ${r.memoriaMB === null ? 'n/d' : r.memoriaMB.toFixed(0) + ' MB'}\nqualidade ${DEGRAUS[governador.degrau].nome} · pessoas ${populacao.vivos.length} · carros ${trafego.carros.length}`;
      }
    }

    // pombos: quem passa correndo (jogador, gente ou carro) espanta o bando
    perigosPombos.length = 0;
    perigosPombos.push({ x: jogador.x, z: jogador.z, velocidade: jogador.carro ? Math.abs(jogador.carro.fisica.velocidade()) : jogador.velocidadeAPe });
    for (const b of bandos) {
      if (Math.abs(b.cx - jogador.x) > 90 || Math.abs(b.cz - jogador.z) > 90) continue;
      populacao.hash.vizinhos(b.cx, b.cz, 8, (eid) => perigosPombos.push({ x: Posicao.x[eid], z: Posicao.z[eid], velocidade: Math.hypot(Movimento.vx[eid], Movimento.vz[eid]) }));
      for (const c of trafego.carros) { const p = c.fisica.corpo.translation(); if (Math.abs(p.x - b.cx) < 10 && Math.abs(p.z - b.cz) < 10) perigosPombos.push({ x: p.x, z: p.z, velocidade: Math.abs(c.fisica.velocidade()) + 2 }); }
    }
    if (!justica.pausado) for (const b of bandos) b.passo(Math.min(dtReal, 0.05), perigosPombos);
    visualPombos.atualizar(dtReal, bandos);
    visualSemaforos.atualizar(semaforos);
    // carros machucados soltam fumaça do capô (perto da câmera)
    if (!justica.pausado) {
      for (const c of trafego.carros) {
        if (c.fisica.dano < 0.45 || c.fisica.modelo.duasRodas && c.fisica.modelo.estilo === 'bike') continue;
        const t = c.visual.raiz.position;
        if (Math.abs(t.x - camera.camera.position.x) > 90 || Math.abs(t.z - camera.camera.position.z) > 90) continue;
        const rumo = c.fisica.rumo(), [, my, mz] = c.fisica.modelo.meio;
        fumaca.emitir(c.id, c.fisica.dano, t.x + Math.sin(rumo) * mz * 0.7, t.y + my * 0.6, t.z + Math.cos(rumo) * mz * 0.7, dtReal);
      }
      fumaca.passo(Math.min(dtReal, 0.05), undefined, camera.camera.quaternion);
    }
    visualChuva.atualizar(justica.pausado ? 0 : dtReal, clima.chuva, camera.camera.position.x, camera.camera.position.y, camera.camera.position.z, jogador.y);
    blocos?.materiais.molhar(clima.chuva);
    audio.chuva(clima.chuva);

    // visual dos carros
    let camCarro: { x: number; y: number; z: number } | null = null;
    for (const c of trafego.carros) {
      const t = c.fisica.corpo.translation(), r = c.fisica.corpo.rotation();
      const pi = interp.desenhar(c.id, { x: t.x, y: t.y, z: t.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w }, alfa);
      c.visual.raiz.position.set(pi.x, pi.y, pi.z);
      c.visual.raiz.quaternion.set(pi.qx, pi.qy, pi.qz, pi.qw);
      if (c === jogador.carro) camCarro = { x: pi.x, y: pi.y, z: pi.z };
      const veic = c.fisica.veiculo, raio = c.fisica.modelo.rodaRaio;
      // aceleração no referencial do carro, para a carroceria balançar
      const lv = c.fisica.corpo.linvel(), rumo = c.fisica.rumo();
      // aceleração medida só quando a física andou (senão um quadro sem passo dava zero e o
      // seguinte dava o dobro, e a carroceria tremia)
      const ant = velAnterior.get(c.id) ?? [lv.x, lv.z];
      let acc = aceleracao.get(c.id) ?? [0, 0];
      if (passos > 0) { const dtF = passos * PASSO; acc = [(lv.x - ant[0]) / dtF, (lv.z - ant[1]) / dtF]; aceleracao.set(c.id, acc); velAnterior.set(c.id, [lv.x, lv.z]); }
      const ax = acc[0], az = acc[1];
      const aFrente = ax * Math.sin(rumo) + az * Math.cos(rumo), aLado = ax * Math.cos(rumo) - az * Math.sin(rumo);
      c.visual.atualizar(dtReal, c.fisica.velocidade(), c.fisica.esterco, raio, (i) => {
        const con = veic.wheelChassisConnectionPointCs(i)!;
        const susp = veic.wheelSuspensionLength(i) ?? 0.2;
        return [con.x, con.y - susp, con.z];
      }, c.freando, aLado, aFrente);
    }

    // quem dirige aparece pilotando: quadril no selim/banco, mãos nas pegas ou no volante, pés
    // nos pedais (que giram) ou nas pedaleiras; parado, um pé no chão; tudo inclinando junto
    if (jogador.carro) {
      const h = jogador.humano, v = jogador.carro.visual;
      const ossos = h.partesVivas?.().ossos;
      v.raiz.updateMatrixWorld(true);
      h.raiz.visible = true;
      h.tocar('dirigir', 0.2);
      h.atualizar(dtReal);
      if (v.pontos && ossos) pilotar(h.raiz, ossos, v.pontos);
      else {
        v.assento.getWorldPosition(h.raiz.position);
        v.assento.getWorldQuaternion(h.raiz.quaternion);
        h.raiz.position.y -= 0.42;
        h.raiz.visible = !!jogador.carro.fisica.modelo.duasRodas;
      }
    }

    // pessoas visíveis
    pessoas.length = 0;
    falandoAgora.clear();
    for (const f of falas) falandoAgora.add(f.eid);
    for (const eid of populacao.vivos) {
      // entre o passo anterior e o atual da simulação de pessoas (pulos grandes, como quem nasce
      // ou cai como corpo mole, não são interpolados)
      const { x: px, z: pz } = posesGente.posicao(eid, ondeDesenhar);
      pessoas.push({ eid, queda: populacao.impulsoQueda(eid), x: px, z: pz, y: (Math.abs(Posicao.x[eid] - jogador.x) < 60 && Math.abs(Posicao.z[eid] - jogador.z) < 60 ? alturaChao(Posicao.x[eid], Posicao.z[eid]) : 0) + Visual.y[eid], rumo: Posicao.rumo[eid], anim: Visual.anim[eid], ritmo: Visual.ritmo[eid], inclinacao: Visual.inclinacao[eid], aparencia: populacao.aparencias[eid], guardaChuva: clima.chovendo && populacao.temGuardaChuva(eid), ...vidaDe(eid, px, pz) });
    }
    multidao.atualizar(dtReal, pessoas, camera.camera, innerWidth);
    for (const [eid, p] of multidao.posicoes) populacao.posicionar(eid, p.x, p.z, p.rumo);

    // câmera e sol (a sombra acompanha o jogador)
    const vCarro = jogador.carro ? jogador.carro.fisica.velocidade() : 0;
    const cx = camCarro ? camCarro.x : jx, cy = camCarro ? camCarro.y : jy, cz = camCarro ? camCarro.z : jz;
    camera.atualizar(dtReal, cx, jogador.carro ? cy - 0.4 : cy, cz, jogador.rumo, e.olharX, e.olharY, !!jogador.carro, jogador.carro ? vCarro : jogador.velocidadeAPe, jogador.carro ? jogador.carro.fisica.modelo.meio[2] : 0);
    domo.position.copy(camera.camera.position);
    entrada.consumirOlhar();
    atualizarCeu(hora);
    // sombra sem tremer: o mapa de sombra segue o jogador em passos de um pixel dele
    _centroSombra.set(jogador.x, 0, jogador.z);
    alvoDaSombra(_centroSombra, _dirSol, area, tamSombra, sol.target.position);
    sol.position.copy(sol.target.position).addScaledVector(_dirSol, 200);

    // interface
    const hh = Math.floor(hora), mm = Math.floor((hora % 1) * 60);
    ($('relogio').firstElementChild as HTMLElement).textContent = `${DIAS[relogio.dia].slice(0, 3)} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const velo = $('velocimetro');
    velo.style.display = jogador.carro ? 'block' : 'none';
    if (jogador.carro) {
      (velo.firstElementChild as HTMLElement).textContent = String(Math.round(Math.abs(vCarro) * 3.6));
      // saúde do veículo: verde, amarela, vermelha; motor morto avisa
      const saude = 1 - jogador.carro.fisica.dano, barra = $('vida-carro');
      barra.style.width = `${Math.max(0, saude) * 100}%`;
      barra.style.background = saude > 0.55 ? '#5fd17a' : saude > 0.25 ? '#ffc94a' : '#ff5a4a';
      $('motor').style.display = jogador.carro.fisica.dano > 0.95 ? 'block' : 'none';
    }
    audio.motorCarro(!!jogador.carro, vCarro, e.my > 0.1);
    // aviso de ação
    let novoAviso = '';
    const pertoDeCarro = !jogador.carro && !jogador.interacao && pertoDeVeiculo();
    ambulantePerto = !jogador.carro && !jogador.interacao && !pertoDeCarro ? ambulantes?.pertoDe(jogador.x, jogador.z) ?? null : null;
    interagivelPerto = !jogador.carro && !jogador.interacao && !pertoDeCarro && !ambulantePerto ? interacoes.perto(jogador.x, jogador.z) : null;
    if (ambulantePerto) novoAviso = toque ? 'Toque em Comprar' : 'E: comprar';
    else if (interagivelPerto) novoAviso = toque ? `Toque em ${interagivelPerto.item.tipo.verbo}` : `E: ${interagivelPerto.item.tipo.verbo.toLowerCase()}`;
    else if (placaPerto && cartaoDe !== placaPerto && !jogador.carro && !jogador.interacao) novoAviso = toque ? `Placa: ${placaPerto}. Toque em Ler a placa` : `Placa: ${placaPerto}. E: ler a placa`;
    else if (jogador.interacao?.fase === 'dentro' && !jogador.interacao.tipo.duracao) novoAviso = toque ? 'Mexa o joystick para levantar' : 'Mexa-se ou aperte E para levantar';
    if (jogador.carro) novoAviso = jogador.carro.fisica.capotado() ? (toque ? 'Carro virado: toque em Desvirar' : 'Carro virado: R para desvirar') : '';
    else if (pertoDeCarro) novoAviso = toque ? 'Toque em Entrar para entrar no carro' : 'E para entrar no carro';
    if (performance.now() < avisoFixoAte) novoAviso = avisoFixo;
    if (novoAviso !== aviso) { aviso = novoAviso; $('aviso').textContent = aviso; $('aviso').style.display = aviso ? 'block' : 'none'; }
    // botões de toque mudam com a situação: a pé, perto de um carro, dirigindo
    const modo = jogador.carro ? (jogador.carro.fisica.capotado() ? 'virado' : 'carro') : pertoDeCarro ? 'perto' : jogador.interacao ? 'interagindo' : interagivelPerto ? `objeto:${interagivelPerto.item.tipo.verbo}` : placaPerto && !ambulantePerto ? `objeto:${cartaoDe === placaPerto ? 'Fechar a placa' : 'Ler a placa'}` : 'pe';
    if (modo !== modoBotoes) {
      modoBotoes = modo;
      const mostra: Record<string, string> = modo === 'pe' ? { correr: 'Correr', pular: 'Pular', empurrar: '✋ Empurrar' }
        : modo === 'interagindo' ? { usar: 'Levantar' }
        : modo.startsWith('objeto:') ? { usar: modo.slice(7), correr: 'Correr', pular: 'Pular', empurrar: '✋ Empurrar' }
        : modo === 'perto' ? { usar: 'Entrar', correr: 'Correr', pular: 'Pular', empurrar: '✋ Empurrar' }
        : modo === 'virado' ? { usar: 'Sair', desvirar: 'Desvirar', buzina: 'Buzina' }
        : { usar: 'Sair', pular: 'Freio', buzina: 'Buzina' };
      document.querySelectorAll<HTMLButtonElement>('#botoes button').forEach((b) => {
        const t = mostra[b.dataset.acao!];
        // esconde sem tirar do lugar: os outros botões não mudam de posição
        b.style.visibility = t ? 'visible' : 'hidden';
        if (t) b.textContent = t;
      });
    }
    // lugar histórico perto
    let lugar = '';
    for (const l of historicos) if (Math.hypot(l.x - jogador.x, l.z - jogador.z) < 14) { lugar = l.nome ?? ''; break; }
    placaPerto = lugar && HISTORIA[lugar] ? lugar : '';
    if (cartaoDe && cartaoDe !== lugar) fecharCartao();
    if (lugar && missoes.chegou(lugar) && !dialogoAberto()) perguntar(lugar);
    // pista da missão: para onde ir, a quantos metros
    const etapaM = missoes.etapa();
    $('missao').style.display = etapaM ? 'block' : 'none';
    if (etapaM) {
      const alvo = historicos.find((h) => h.nome === etapaM.lugar);
      if (alvo) {
        const [fx, fz] = camera.frente(), dx = alvo.x - jogador.x, dz = alvo.z - jogador.z;
        const ang = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
        const seta = SETAS[(Math.round(ang / (Math.PI / 4)) % 8 + 8) % 8];
        $('missao').innerHTML = `<b>Missão</b> ${etapaM.pista} · ${seta} ${Math.round(Math.hypot(dx, dz))} m`;
      }
    }
    $('local').textContent = lugar || (jogador.carro ? 'Centro do Rio' : 'Praça XV');
    if (cartaoAte && performance.now() > cartaoAte) fecharCartao();
    // falas
    for (let i = falas.length - 1; i >= 0; i--) {
      const f = falas[i];
      if (performance.now() > f.ate || !multidao.cabeca(f.eid, cabeca)) { f.el.remove(); falas.splice(i, 1); continue; }
      cabeca.project(camera.camera);
      if (cabeca.z > 1) { f.el.style.display = 'none'; continue; }
      f.el.style.display = 'block';
      f.el.style.left = `${((cabeca.x + 1) / 2) * innerWidth}px`;
      f.el.style.top = `${((1 - cabeca.y) / 2) * innerHeight}px`;
    }
    if (debug && !medir) {
      const info = renderer.info.render as { drawCalls?: number; calls?: number; triangles?: number };
      $('debug').textContent = `${fps} fps · ${backend}${simd ? ' · SIMD' : ''}\npessoas ${populacao.vivos.length} (alvo ${populacao.alvo})\ncarros ${trafego.carros.length}\nsimulação ${tSim.toFixed(1)} ms · quadro p95 ${medidor.relatorio().p95QuadroMs.toFixed(1)} ms · gráfico ${escolha === 'auto' ? 'auto/' : ''}${nivelAtual ? PERFIS[nivelAtual].rotulo : '?'}${pos ? ' + efeitos' : ''}\ndesenhos ${info.drawCalls ?? info.calls ?? '?'} · triângulos ${info.triangles ?? '?'}\nblocos ${blocos?.prontos() ?? 0} · hora ${hora.toFixed(2)}\nações ${resumoAcoes()}\neventos ${Object.entries(eventos.contagem).filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join(', ') || 'nenhum'}\njogador ${jogador.carro ? 'dirigindo' : 'a pé'} · multidão perto ${multidao.contagem.perto} · longe ${multidao.contagem.longe}\n${jogador.x.toFixed(0)}, ${jogador.z.toFixed(0)}`;
    }
    if (pos && !posFalhou) {
      posAtivo = true;
      try { pos.render(); } catch (e) { console.warn('pós-processamento falhou, desligado:', e); posFalhou = true; renderer.render(cena, camera.camera); }
    } else {
      if (posFalhou && pos) { pos.descartar(); pos = null; mostrarAviso('Efeitos de tela desligados neste aparelho', 3); }
      posAtivo = false;
      renderer.render(cena, camera.camera);
    }
  };

  // dia e noite: sol gira, céu e luzes mudam, postes acendem
  const corChuva = new Color('#7d8792');
  const corDia = new Color('#b9d4e8'), corTarde = new Color('#f0b98a'), corNoite = new Color('#0d1626'), corZeniteDia = new Color('#4f86c4');
  const _dirSol = new Vector3(0, 1, 0), _centroSombra = new Vector3();
  const atualizarCeu = (h: number) => {
    // 6h nasce, 18h se põe; gira em passos pequenos para a sombra não andar a cada quadro
    const alto = solDaHora(h, _dirSol).altura;
    corDoSol(alto, sol.color);
    const dia = Math.max(0, Math.min(1, alto * 3 + 0.2));
    // chuva: céu fechado, sol escondido, tudo mais cinza
    const nublado = clima.chuva;
    sol.intensity = 3.2 * dia * (1 - 0.75 * nublado);
    hemi.intensity = (0.2 + 0.6 * dia) * (1 - 0.3 * nublado);
    const tarde = Math.max(0, 1 - Math.abs(alto) * 4) * (alto > -0.15 ? 1 : 0);
    ceu.copy(corNoite).lerp(corDia, dia).lerp(corTarde, tarde * 0.5).lerp(corChuva, nublado * 0.7 * Math.max(0.3, dia));
    (cena.fog as Fog).color.copy(ceu);
    corHorizonte.value.copy(ceu).lerp(corTarde, tarde * 0.4);
    corZenite.value.copy(corNoite).lerp(corZeniteDia, dia).lerp(corChuva, nublado * 0.85 * Math.max(0.3, dia));
    ceuVivo.sol.copy(_dirSol);
    ceuVivo.corSol.copy(sol.color);
    ceuVivo.luz.value = dia;
    ceuVivo.cobertura.value = Math.min(1, 0.2 + nublado * 0.9);
    // chuva: o horizonte some mais perto
    const nevoa = cena.fog as Fog;
    nevoa.near = (140 - 100 * nublado) * distanciaNevoa; nevoa.far = ((MOVEL ? 360 : 560) - (MOVEL ? 170 : 300) * nublado) * distanciaNevoa;
    cena.environmentIntensity = 0.15 + 0.85 * dia;
    const noite = dia < 0.35;
    const intensidade = noite ? 2.2 : 0;
    mundo.luzPostes.emissiveIntensity = intensidade;
    for (const m of blocos?.materiais.luzes ?? []) m.emissiveIntensity = noite ? 2.5 : 0.2;
    // janelas acendem aos poucos no fim da tarde (e um pouco no céu fechado de chuva)
    blocos?.materiais.noite(Math.max(0, Math.min(1, (0.55 - dia) * 2.5)) + nublado * 0.15 * dia);
  };

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.camera.aspect = innerWidth / innerHeight;
    camera.camera.updateProjectionMatrix();
  });

  $('carregando').style.opacity = '0';
  setTimeout(() => ($('carregando').style.display = 'none'), 500);
  if (!localStorage.getItem('praca-viva:viu-ajuda')) { mostrarAjuda(true); localStorage.setItem('praca-viva:viu-ajuda', '1'); }
  // um erro no meio do quadro pularia o resto dele (pessoas, carros...) em todos os quadros
  // seguintes sem ninguém saber: mostra na tela uma vez, para virar print, e segue rodando
  let erroDoQuadro = false;
  renderer.setAnimationLoop(() => {
    try { quadro(); } catch (e) {
      console.error(e);
      // erro montando o céu ou a água novos: volta ao simples e tenta de novo no próximo quadro
      if (!voltouAoSimples && voltarAoSimples) { voltouAoSimples = true; voltarAoSimples(); return; }
      if (erroDoQuadro) return;
      erroDoQuadro = true;
      const el = document.createElement('div');
      el.className = 'painel';
      el.style.cssText = 'position:fixed;left:8px;right:8px;top:70px;font:11px ui-monospace,monospace;padding:8px;z-index:20;white-space:pre-wrap;max-height:30vh;overflow:auto';
      el.textContent = `Erro no jogo (mande uma foto desta mensagem): ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)}`.slice(0, 700);
      el.onclick = () => el.remove();
      document.body.appendChild(el);
    }
  });
  // deixa o objeto do jogo acessível para depurar no console (?debug)
  if (debug) Object.assign(window, { jogo: { cena, fisica, populacao, trafego, jogador, renderer } });
}

/** renderizador de mentira para ?semvideo: mesma interface que o jogo usa, sem desenhar nada */
function rendererVazio(): WebGPURenderer {
  let laco: (() => void) | null = null;
  const r = {
    init: async () => {}, setPixelRatio() {}, setSize() {}, render() {},
    shadowMap: { enabled: false, type: 0 }, backend: {}, info: { render: { drawCalls: 0, triangles: 0 } },
    setAnimationLoop(f: (() => void) | null) { laco = f; const g = () => { laco?.(); if (laco) requestAnimationFrame(g); }; if (f) requestAnimationFrame(g); },
  };
  return r as unknown as WebGPURenderer;
}

iniciar().catch((err: unknown) => {
  console.error(err);
  $('carregando').style.display = 'none';
  $('erro').style.display = 'grid';
  $('erro-texto').textContent = 'Seu navegador não conseguiu iniciar os gráficos 3D. Tente atualizar o navegador ou abrir em outro aparelho.'
    + (params.has('debug') ? ` (${err instanceof Error ? `${err.message} | ${err.stack?.split('\n').slice(0, 4).join(' | ')}` : String(err)})` : '');
});
