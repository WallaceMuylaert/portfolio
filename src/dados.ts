import chatAprovacao from './assets/chat-aprovacao.webp';
import chatCelular from './assets/chat-celular.webp';
import chatPlanilha from './assets/chat-planilha.webp';
import u2 from './assets/u2-sheet.webp';
import trilha from './assets/trilha.webp';
import tributo from './assets/tributo.webp';
import type { IdPublico, IdTopico, TextoCaso, Textos } from './idiomas/pt';

// Aqui ficam as partes que não mudam com o idioma. Os textos estão em src/idiomas/.
interface DadosCaso {
  demo?: 'classificador' | 'agente' | 'manutencao';
  imagem?: string;
  telas?: { imagem: string; largura: number; altura: number }[];
  links?: string[];
}
export type Caso = Omit<TextoCaso, 'telas' | 'links'> & Omit<DadosCaso, 'telas' | 'links'> & {
  telas?: { imagem: string; largura: number; altura: number; alt: string; legenda: string }[];
  links?: { texto: string; url: string }[];
};
export interface Topico { id: string; nome: string; curto?: string; chamada: string; texto?: string; casos: Caso[] }

export const NOME = 'Wallace Barbosa';
export const EMAIL = 'wallacedasilva.barbosa@gmail.com';
export const zap = (texto: string) => `https://wa.me/5521994152560?text=${encodeURIComponent(texto)}`;

// Casos por assunto, na mesma ordem dos textos. "demo" mostra algo para mexer ali mesmo na página.
const TOPICOS: [IdTopico, DadosCaso[]][] = [
  ['ia', [
    {
      demo: 'agente',
      telas: [
        { imagem: chatPlanilha, largura: 1600, altura: 880 },
        { imagem: chatAprovacao, largura: 1100, altura: 526 },
        { imagem: chatCelular, largura: 780, altura: 890 },
      ],
    },
    { demo: 'classificador' },
  ]],
  ['manutencao', [{ demo: 'manutencao' }]],
  ['ferramentas', [{ imagem: u2, links: ['https://wallacemuylaert.github.io/u2-sheet/', 'https://github.com/WallaceMuylaert/u2-sheet'] }]],
  ['educacao', [{ imagem: trilha, links: ['/trilha/'] }, { links: ['https://myteacherapp.com.br/'] }]],
  ['gestao', [{}]],
  ['juridico', [{ links: ['https://fragosori.com.br/'] }]],
  ['diversao', [{ imagem: tributo, links: ['/tributo/'] }]],
];

export const PUBLICOS: IdPublico[] = ['escolas', 'clinicas', 'escritorios'];
// Caso que aparece na página de cada público: assunto e posição dentro dele.
export const CASO_DO_PUBLICO: Record<IdPublico, [IdTopico, number]> = { escolas: ['educacao', 1], clinicas: ['gestao', 0], escritorios: ['juridico', 0] };

export const topicos = (t: Textos): Topico[] => TOPICOS.map(([id, casos]) => ({
  id,
  ...t.topicos[id],
  casos: casos.map((d, i) => {
    const texto = t.topicos[id].casos[i];
    return {
      ...texto,
      ...d,
      telas: d.telas?.map((x, n) => ({ ...x, ...texto.telas![n] })),
      links: d.links?.map((url, n) => ({ url, texto: texto.links![n] })),
    };
  }),
}));
