// Formato do mapa que o jogo lê (dados/mapa.json).
// Tudo em metros, num plano local: x aponta para o leste, z para o sul e y para cima,
// como no Three.js. O script scripts/baixar-osm.ts gera este arquivo a partir do OpenStreetMap.

export type Ponto = [number, number]; // [x, z]

export interface Via {
  id: string;
  /** carro: rua por onde passam carros; pedestre: calçadão, travessa, escadaria */
  tipo: 'carro' | 'pedestre';
  nome?: string;
  /** largura total em metros */
  largura: number;
  /** faixas em cada sentido */
  faixas: number;
  /** true quando a rua é de mão única (no sentido dos pontos) */
  maoUnica: boolean;
  /** velocidade máxima em m/s */
  limite: number;
  pontos: Ponto[];
}

export interface Predio {
  id: string;
  nome?: string;
  /** altura em metros */
  altura: number;
  /** contorno fechado, sem repetir o primeiro ponto no fim */
  pontos: Ponto[];
  /** índice de cor da fachada, para variar sem guardar cor no arquivo */
  estilo: number;
  /** altura onde o volume começa (um arco ou passarela sobre a rua); 0 quando vai do chão */
  base?: number;
  /** torre, cúpula ou telhado de igreja: muda o desenho do topo */
  forma?: 'torre' | 'igreja';
}

export interface Area {
  tipo: 'praca' | 'agua' | 'grama';
  pontos: Ponto[];
}

export type TipoLugar = 'historico' | 'banco' | 'comida' | 'barca' | 'saida' | 'arvore' | 'poste' | 'passeio' | 'mirante' | 'orelhao' | 'banca' | 'parada' | 'barraca' | 'lixo' | 'abrigo';

export interface Lugar {
  id: string;
  tipo: TipoLugar;
  nome?: string;
  x: number;
  z: number;
  /** para onde a pessoa fica virada ao usar (mirante: para a água) */
  rumo?: number;
  /** meio tamanho do objeto (x, z), quando veio da arte 3D */
  meio?: [number, number];
}

export interface Mapa {
  /** 'osm' quando veio do OpenStreetMap; 'esboco' para o mapa provisório feito à mão */
  fonte: 'osm' | 'esboco';
  atribuicao: string;
  origem: { lat: number; lon: number };
  /** retângulo do mapa em metros: [xMin, zMin, xMax, zMax] */
  limites: [number, number, number, number];
  vias: Via[];
  predios: Predio[];
  areas: Area[];
  lugares: Lugar[];
  /**
   * Linhas de bonde elétrico (VLT) que passam na área: o trilho de quem chega da borda até o ponto
   * final e as paradas. O jogo usa para o bonde ir e voltar e para as pessoas esperarem no ponto.
   */
  vlt?: { linhas: { destinos: string[]; pts: Ponto[] }[]; paradas: { nome: string; x: number; z: number }[] };
  /** contornos da terra firme; o que fica fora é mar. Sem isto, só as áreas 'agua' são mar. */
  terra?: Ponto[][];
  /** semáforos: fase 0 ou 1 (quem abre junto) */
  semaforos?: { x: number; z: number; fase: number }[];
  /** faixas de pedestre já marcadas no mapa */
  faixasPedestre?: { x: number; z: number; rumo: number; largura: number }[];
  /** tamanho da célula da grade de navegação (m) */
  celula?: number;
  /** blocos de cenário 3D (arte pronta) para carregar por perto, em vez das formas simples */
  blocos?: { tamanho: number; lista: string[]; pasta: string };
}
