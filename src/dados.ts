import chatAprovacao from './assets/chat-aprovacao.webp';
import chatCelular from './assets/chat-celular.webp';
import chatPlanilha from './assets/chat-planilha.webp';
import fragosori from './assets/fragosori.webp';
import fragosoriP from './assets/fragosori-640.webp';
import u2 from './assets/u2-sheet.webp';
import u2P from './assets/u2-sheet-640.webp';
import trilha from './assets/trilha.webp';
import trilhaP from './assets/trilha-640.webp';
import tributo from './assets/tributo.webp';
import tributoP from './assets/tributo-640.webp';
import pigHead from './assets/pig-head.webp';
import pigHeadP from './assets/pig-head-640.webp';
import type { IdPublico, IdTopico, TextoCaso, Textos } from './idiomas/pt';

// Aqui ficam as partes que não mudam com o idioma. Os textos estão em src/idiomas/.
interface DadosCaso {
  demo?: 'classificador' | 'agente' | 'manutencao';
  imagem?: string;
  pequena?: string; // a mesma imagem com 640 px, para telas pequenas e para os cartões (srcset)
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
// Link do Stripe do botão Apoiar (valor livre). VITE_APOIO_URL no Netlify troca este sem mexer no código.
export const APOIO = 'https://donate.stripe.com/3cI8wP0XG1pr6At49Ng7e00';
// srcset de uma imagem de caso: o navegador escolhe a menor que fica nítida na tela.
export const conjunto = (c: { imagem?: string; pequena?: string }) => (c.pequena ? `${c.pequena} 640w, ${c.imagem} 1280w` : undefined);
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
  ['ferramentas', [{ imagem: u2, pequena: u2P, links: ['https://wallacemuylaert.github.io/u2-sheet/', 'https://github.com/WallaceMuylaert/u2-sheet'] }]],
  ['educacao', [{ imagem: trilha, pequena: trilhaP, links: ['/trilha/'] }, { links: ['https://myteacherapp.com.br/'] }]],
  ['gestao', [{}]],
  ['juridico', [{ imagem: fragosori, pequena: fragosoriP, links: ['https://fragosori.com.br/'] }]],
  ['diversao', [{ imagem: tributo, pequena: tributoP, links: ['/tributo/'] }, { imagem: pigHead, pequena: pigHeadP, links: ['/porco'] }]],
];

export const PUBLICOS: IdPublico[] = ['escritorios', 'escolas', 'clinicas', 'restaurantes'];
// Caso que aparece na página de cada público: assunto e posição dentro dele. Sem projeto na área, a parte não aparece.
export const CASO_DO_PUBLICO: Partial<Record<IdPublico, [IdTopico, number]>> = { escolas: ['educacao', 1], clinicas: ['gestao', 0], escritorios: ['juridico', 0] };

// Cada cor do PC é um nicho: muda a luz, a tela do monitor e a página para onde o link leva.
// "cena" é o desenho do monitor (src/components/Tela.tsx). Os textos estão em pc.nichos, na mesma ordem.
export type Cena = 'colunas' | 'lista' | 'chamada' | 'semana' | 'andamento';
export const NICHOS: { cor: string; cena: Cena; publico?: IdPublico }[] = [
  { cor: '#19e68c', cena: 'colunas' }, // verde: comércio, o padrão do site
  { cor: '#1fa8ff', cena: 'lista', publico: 'escritorios' }, // azul: advogados
  { cor: '#a05cff', cena: 'chamada', publico: 'escolas' }, // violeta: professores
  { cor: '#ff2e55', cena: 'semana', publico: 'clinicas' }, // vermelho: saúde
  { cor: '#ffb01f', cena: 'andamento', publico: 'restaurantes' }, // âmbar: restaurantes
];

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
