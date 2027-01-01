// Níveis de gráfico que quem joga escolhe (Baixo, Médio, Máximo, Ultra) ou "Automático", que
// deixa o governador de desempenho ajustar sozinho pelo tempo dos quadros. Só números: quem
// aplica (main.ts) copia para o renderizador, a luz do sol, a névoa e a multidão.
//
// Cada nível é um perfil completo (e não uma lista de "liga/desliga" espalhada pelo código):
// trocar de nível é aplicar outro perfil, e um efeito novo só precisa de um campo aqui.

export type Nivel = 'baixo' | 'medio' | 'maximo' | 'ultra';
export type Escolha = Nivel | 'auto';

export interface PerfilGrafico {
  rotulo: string;
  /** rótulo curto para o botão redondo */
  curto: string;
  /** pixels por pixel da tela (limitado pelo aparelho) */
  resolucao: number;
  /** lado do mapa de sombra do sol (px) */
  sombra: number;
  /** metade do lado da área com sombra em volta do jogador (m) */
  sombraArea: number;
  /** multiplica a distância da névoa (o quanto se enxerga longe) */
  distancia: number;
  /** fração das pessoas no mapa */
  gente: number;
  /** corpos moles ao mesmo tempo */
  bonecos: number;
  /** pós-processamento: brilho em volta das luzes (0 desliga) */
  brilho: number;
  /** sombra de contato nos cantos (oclusão de ambiente na tela) */
  oclusao: boolean;
  /** suaviza o serrilhado das bordas na tela */
  suavizar: boolean;
  /** filtro anisotrópico das texturas (chão nítido ao longe) */
  nitidez: number;
}

export const PERFIS: Record<Nivel, PerfilGrafico> = {
  baixo: { rotulo: 'Baixo', curto: 'Baixo', resolucao: 0.85, sombra: 512, sombraArea: 35, distancia: 0.75, gente: 0.5, bonecos: 2, brilho: 0, oclusao: false, suavizar: false, nitidez: 1 },
  medio: { rotulo: 'Médio', curto: 'Médio', resolucao: 1.25, sombra: 1024, sombraArea: 50, distancia: 1, gente: 0.8, bonecos: 4, brilho: 0, oclusao: false, suavizar: false, nitidez: 4 },
  maximo: { rotulo: 'Máximo', curto: 'Máx', resolucao: 1.75, sombra: 2048, sombraArea: 70, distancia: 1.2, gente: 1, bonecos: 8, brilho: 0.25, oclusao: false, suavizar: true, nitidez: 8 },
  ultra: { rotulo: 'Ultra', curto: 'Ultra', resolucao: 2.5, sombra: 4096, sombraArea: 90, distancia: 1.5, gente: 1, bonecos: 10, brilho: 0.4, oclusao: true, suavizar: true, nitidez: 16 },
};

export const ORDEM: Escolha[] = ['auto', 'baixo', 'medio', 'maximo', 'ultra'];

/** o que vem depois na volta do botão */
export const proxima = (e: Escolha): Escolha => ORDEM[(ORDEM.indexOf(e) + 1) % ORDEM.length];

/** o nível que o governador automático usa para cada degrau dele (0 melhor … 3 mais leve) */
export const nivelDoDegrau = (degrau: number): Nivel => (['maximo', 'medio', 'baixo', 'baixo'] as const)[Math.min(3, Math.max(0, degrau))];

const CHAVE = 'praca-viva:grafico';
/** escolha guardada no aparelho (começa no automático) */
export function escolhaSalva(guardado: { getItem(k: string): string | null } | null = typeof localStorage !== 'undefined' ? localStorage : null): Escolha {
  const v = guardado?.getItem(CHAVE);
  return v && (ORDEM as string[]).includes(v) ? (v as Escolha) : 'auto';
}
export function salvarEscolha(e: Escolha, guardado: { setItem(k: string, v: string): void } | null = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { guardado?.setItem(CHAVE, e); } catch { /* modo anônimo sem armazenamento: vale só nesta visita */ }
}
