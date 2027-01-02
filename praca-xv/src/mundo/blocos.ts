// Carregamento dos blocos 3D por perto do jogador (streaming do mundo, como nos jogos de
// mundo aberto): só os blocos dentro de um raio ficam na memória; os que ficam longe saem.
// Os blocos chegam comprimidos com meshoptimizer e são abertos por um decodificador em WebAssembly.
import { Group, Mesh, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Materiais } from './materiais.ts';

interface Bloco { nome: string; cx: number; cz: number; estado: 'fora' | 'carregando' | 'dentro'; grupo?: Group }

export class Blocos {
  readonly grupo = new Group();
  readonly materiais = new Materiais();
  private blocos: Bloco[];
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private carregando = 0;
  private base: string;
  raioCarga: number;
  sombras = true;
  /** chamados quando um bloco entra e sai: a física cria e remove a colisão dele */
  aoEntrar: (nome: string, cena: Group) => void = () => {};
  aoSair: (nome: string) => void = () => {};
  /** chamado quando um bloco termina de carregar (para a tela de carregamento) */
  aoCarregar: (prontos: number, total: number) => void = () => {};

  constructor(lista: string[], tamanho: number, base: string, raioCarga = 420) {
    this.base = base;
    this.raioCarga = raioCarga;
    this.blocos = lista.map((nome) => {
      const [, i, j] = /^t_(-?\d+)_(-?\d+)$/.exec(nome)!;
      return { nome, cx: +i * tamanho + tamanho / 2, cz: +j * tamanho + tamanho / 2, estado: 'fora' as const };
    });
  }

  /** quantos blocos estão dentro do raio de (x, z) */
  necessarios(x: number, z: number) { return this.blocos.filter((b) => Math.hypot(b.cx - x, b.cz - z) < this.raioCarga).length; }
  prontos() { return this.blocos.filter((b) => b.estado === 'dentro').length; }

  atualizar(x: number, z: number) {
    // carrega os mais perto primeiro, no máximo 3 ao mesmo tempo
    const ordem = this.blocos.map((b) => ({ b, d: Math.hypot(b.cx - x, b.cz - z) })).sort((p, q) => p.d - q.d);
    for (const { b, d } of ordem) {
      if (d < this.raioCarga && b.estado === 'fora' && this.carregando < 3) this.carregar(b);
      else if (d > this.raioCarga + 220 && b.estado === 'dentro') this.descarregar(b);
    }
  }

  private carregar(b: Bloco) {
    b.estado = 'carregando';
    this.carregando++;
    this.loader.load(`${this.base}/${b.nome}.glb`, (gltf) => {
      this.carregando--;
      const g = gltf.scene;
      g.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.material = this.materiais.para(o.name);
        const plano = Materiais.plano(o.name);
        o.receiveShadow = true;
        o.castShadow = this.sombras && !plano;
        o.matrixAutoUpdate = false;
        o.updateMatrix();
      });
      g.matrixAutoUpdate = false;
      this.aoEntrar(b.nome, g);
      b.grupo = g;
      b.estado = 'dentro';
      this.grupo.add(g);
      this.aoCarregar(this.prontos(), this.blocos.length);
    }, undefined, () => { this.carregando--; b.estado = 'fora'; });
  }

  private descarregar(b: Bloco) {
    if (!b.grupo) return;
    this.aoSair(b.nome);
    this.grupo.remove(b.grupo);
    b.grupo.traverse((o) => { if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose(); });
    b.grupo = undefined;
    b.estado = 'fora';
  }
}
