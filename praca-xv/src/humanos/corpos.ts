// O que o resto do jogo precisa de um "corpo humano" desenhado, venha ele do modelo 3D
// (manequim CC0 com animações de captura) ou do corpo gerado por código (reserva, e nos testes).
import type { PartesVivas } from './vida.ts';
import type { Bone, Group, SkinnedMesh } from 'three';
import type { Aparencia } from './aparencia.ts';

/** animações lógicas que a simulação pede; cada tipo de corpo traduz para os seus clipes */
export type Anim = 'parado' | 'andar' | 'correr' | 'sentado' | 'conversar' | 'acenar' | 'assustado' | 'caido' | 'agachado' | 'ajudar' | 'comer' | 'olhar' | 'pular' | 'dirigir' | 'tropecar' | 'levantar' | 'sentar' | 'levantar_banco' | 'empurrar';

export interface Corpo {
  readonly raiz: Group;
  /** gira o corpo inteiro (usado pelo corpo gerado por código quando a pessoa cai) */
  readonly corpo: Group;
  atual: string;
  vestir(ap: Aparencia): void;
  tocar(nome: string, fade?: number, fase?: number): void;
  /** ajusta o ritmo pela velocidade real (m/s); 0 = ritmo normal */
  andarA(velocidade: number): void;
  atualizar(dt: number): void;
  /** malhas com esqueleto e a região (pele, roupa...) de cada vértice, para "assar" poses */
  malhas(): { malha: SkinnedMesh; regiao: Uint8Array }[];
  /** ossos do esqueleto (só o modelo 3D tem; o corpo mole precisa deles) */
  ossos?(): Bone[];
  /** ossos por nome, olhos e sobrancelhas, para a camada de vida (piscar, olhar, respirar) */
  partesVivas?(): PartesVivas;
}

export interface FabricaCorpos {
  criar(): Corpo;
  /** o corpo já cai sozinho na animação "caido" (não precisa girar por código) */
  quedaAnimada: boolean;
  /** altura da cabeça em metros (para balões de fala) */
  alturaCabeca: number;
}
