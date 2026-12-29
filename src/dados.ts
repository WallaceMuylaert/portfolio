import chatAprovacao from './assets/chat-aprovacao.webp';
import chatCelular from './assets/chat-celular.webp';
import chatPlanilha from './assets/chat-planilha.webp';
import u2 from './assets/u2-sheet.webp';
import trilha from './assets/trilha.webp';
import tributo from './assets/tributo.webp';

export interface Tela { imagem: string; alt: string; legenda: string; largura: number; altura: number }
export interface Caso {
  nome: string;
  dor: string;
  feito: string;
  selo?: string;
  demo?: 'classificador' | 'agente' | 'manutencao';
  imagem?: string;
  alt?: string;
  telas?: Tela[];
  tecnico?: string;
  links?: { texto: string; url: string }[];
}
export interface Topico { id: string; nome: string; curto?: string; chamada: string; texto?: string; casos: Caso[] }

export const NOME = 'Wallace Barbosa';
export const EMAIL = 'wallacedasilva.barbosa@gmail.com';
export const zap = (texto = 'Olá, Wallace! Vi o seu portfólio e queria conversar sobre uma ideia.') =>
  `https://wa.me/5521994152560?text=${encodeURIComponent(texto)}`;

// Situações do dia a dia, escritas para quem não é de tecnologia.
export const CENAS = [
  {
    id: 'copiar',
    fala: 'Copio a mesma informação de um lugar para outro',
    hoje: 'Você abre o e-mail, copia o nome, cola na planilha, copia o valor, cola no sistema. E torce para não errar uma linha.',
    depois: 'A informação entra uma vez só. O sistema preenche o resto e avisa quando algo parece errado.',
    zap: 'Olá, Wallace! Perco tempo copiando a mesma informação de um lugar para outro. Dá para melhorar?',
  },
  {
    id: 'planilha',
    fala: 'Minha empresa inteira mora em uma planilha',
    hoje: 'Só uma pessoa entende a planilha. Se ela falta, ninguém mexe. Se alguém apaga uma coluna, o dia acaba.',
    depois: 'Cada pessoa vê uma tela simples, com o que ela precisa. O histórico fica guardado e ninguém apaga nada sem querer.',
    zap: 'Olá, Wallace! Minha empresa depende de uma planilha e queria algo mais seguro. Podemos conversar?',
  },
  {
    id: 'perguntas',
    fala: 'Respondo as mesmas perguntas o dia todo',
    hoje: 'Horário, preço, documento, prazo. Você responde a mesma coisa vinte vezes e o trabalho de verdade fica para depois.',
    depois: 'Um assistente prepara as respostas repetidas. O que foge do comum chega até você, já separado por assunto.',
    zap: 'Olá, Wallace! Respondo as mesmas perguntas o dia todo e queria um assistente. Como funciona?',
  },
  {
    id: 'quebrou',
    fala: 'O sistema dá problema e quem fez sumiu',
    hoje: 'O sistema trava, ninguém sabe mexer e todo mundo tem medo de encostar.',
    depois: 'Eu estudo o que já existe, conserto o que dói mais e deixo tudo anotado, para você não depender de uma pessoa só.',
    zap: 'Olá, Wallace! Tenho um sistema que dá problema e preciso de manutenção. Você pode olhar?',
  },
];

export const SOLUCOES = [
  {
    titulo: 'Crio o seu sistema',
    texto: 'Feito para o jeito que você trabalha, com as palavras que a sua equipe já usa. Abre no computador e no celular.',
    exemplo: 'Exemplo: turmas, frequência e pagamentos da escola em um lugar só.',
    chamada: 'Quero um sistema',
    zap: 'Olá, Wallace! Quero conversar sobre criar um sistema para o meu negócio.',
  },
  {
    titulo: 'Facilito a sua rotina com IA',
    texto: 'A inteligência artificial lê, resume, separa por assunto e prepara documentos. Você confere e decide.',
    exemplo: 'Exemplo: cem mensagens separadas por assunto antes do seu café.',
    chamada: 'Quero facilitar minha rotina',
    zap: 'Olá, Wallace! Quero usar inteligência artificial para facilitar a minha rotina.',
  },
  {
    titulo: 'Mentoria para o sistema que você já tem',
    texto: 'Olho o seu sistema com você e mostro quais tecnologias novas valem a pena, por onde começar e o que pode esperar.',
    exemplo: 'Exemplo: descobrir onde a inteligência artificial ajuda, sem trocar tudo.',
    chamada: 'Quero a mentoria',
    zap: 'Olá, Wallace! Quero uma mentoria para ver que tecnologias novas cabem no meu sistema.',
  },
  {
    titulo: 'Cuido do que já está rodando',
    texto: 'Corrijo erros, atualizo e melhoro o que você já usa. Nem sempre é preciso começar do zero.',
    exemplo: 'Exemplo: aquele sistema antigo que só um botão insiste em não funcionar.',
    chamada: 'Quero arrumar meu sistema',
    zap: 'Olá, Wallace! Tenho um sistema que precisa de manutenção.',
  },
];

export const PASSOS = [
  { titulo: 'Você me conta', texto: 'Do seu jeito, por mensagem ou áudio. Não precisa saber nenhum termo técnico.' },
  { titulo: 'Eu desenho com você', texto: 'Mostro como vai ficar antes de construir. É a hora de mudar de ideia à vontade.' },
  { titulo: 'A gente coloca para rodar', texto: 'Entrego em partes, ensino a usar e continuo por perto quando surgir uma dúvida.' },
];

export interface Marco { quando?: string; onde: string; papel: string; texto?: string }

const CARREIRA: Marco[] = [
  {
    quando: 'Desde fevereiro de 2023',
    onde: 'Procuradoria Geral do Estado do Rio de Janeiro',
    papel: 'De estagiário a analista',
    texto: 'Entrei como estagiário, com vontade de usar a tecnologia para tirar burocracia do caminho. O trabalho deu resultado e fui efetivado como analista. Hoje cuido de sistemas e de inteligência artificial para a rotina jurídica.',
  },
  {
    quando: 'Janeiro a junho de 2024',
    onde: 'HBM Proteção Veicular',
    papel: 'Desenvolvedor de sistemas',
    texto: 'Criei ferramentas para facilitar o dia a dia da empresa e melhorar o atendimento ao cliente.',
  },
];

const FORMACAO: Marco[] = [
  {
    quando: 'Agosto de 2022 a dezembro de 2026',
    onde: 'Universidade Veiga de Almeida',
    papel: 'Tecnólogo em TI',
  },
  {
    quando: '2024',
    onde: 'PGE-RJ',
    papel: 'Curso "ChatGPT e outras IAs na Advocacia Pública"',
  },
  {
    onde: 'Certificação',
    papel: 'Scrum Fundamentals',
    texto: 'Ensina a entregar projetos em partes pequenas.',
  },
];

export const HISTORIA = [
  { titulo: 'Carreira', marcos: CARREIRA },
  { titulo: 'Formação e cursos', marcos: FORMACAO },
];

export const DUVIDAS = [
  { q: 'Preciso entender de tecnologia?', a: 'Não. Se você sabe mandar mensagem no celular, vai saber usar. A parte complicada fica comigo.' },
  { q: 'Meus dados ficam seguros?', a: 'Cuido disso desde o começo: cada pessoa entra com a própria senha, vê só o que precisa, e informações sigilosas não vão para lugares públicos.' },
  { q: 'Quanto tempo demora?', a: 'Depende do tamanho. Muitas melhorias pequenas ficam prontas em poucos dias. Projetos maiores eu entrego em partes, para você já ir usando.' },
  { q: 'Já tenho um sistema. Preciso jogar fora?', a: 'Quase nunca. Primeiro eu olho o que existe. Muitas vezes consertar e melhorar sai mais em conta do que recomeçar.' },
  { q: 'A inteligência artificial vai decidir por mim?', a: 'Não. Eu prefiro montar assim: ela prepara e sugere, e uma pessoa confere e dá a palavra final.' },
];

// Casos por assunto. "demo" mostra algo para mexer ali mesmo na página.
export const TOPICOS: Topico[] = [
  {
    id: 'ia',
    nome: 'Inteligência artificial',
    chamada: 'Máquina que lê e prepara, gente que decide',
    texto: 'Trabalho com inteligência artificial na rotina jurídica do setor público. Os sistemas de lá são internos e não aparecem aqui. O que você vê abaixo é projeto meu, feito do zero, com dados inventados.',
    casos: [
      {
        nome: 'Assistente que faz, não só responde',
        dor: 'Conversar com uma IA ajuda, mas depois você ainda precisa abrir os documentos, conferir o prazo e escrever a resposta.',
        feito: 'O assistente divide o pedido em etapas, consulta os documentos, prepara o resultado e para antes de qualquer coisa importante, para você aprovar.',
        demo: 'agente',
        telas: [
          { imagem: chatPlanilha, largura: 1600, altura: 880, alt: 'Conversa à esquerda e planilha de gastos aberta à direita. O assistente pede para trocar o valor 1990 por 1850 e mostra os botões Aprovar e Recusar.', legenda: 'A planilha abre ao lado da conversa. O assistente mostra o antes e o depois, e só muda se você aprovar.' },
          { imagem: chatAprovacao, largura: 1100, altura: 526, alt: 'Pedido de aprovação para criar a anotação Comprar café, com a frase Nada acontece até você decidir.', legenda: 'Antes de salvar ou mudar algo, ele para e pergunta.' },
          { imagem: chatCelular, largura: 780, altura: 890, alt: 'No celular, a resposta sobre a multa do aluguel mostra as etapas feitas e cita a página do contrato.', legenda: 'No celular, a resposta diz em que página do contrato está.' },
        ],
      },
      {
        nome: 'IA que lê e separa as mensagens',
        dor: 'Chegam muitos textos misturados e alguém precisa ler tudo só para saber para onde cada um vai.',
        feito: 'A IA lê, acende as palavras que importam e manda cada mensagem para o lugar certo. Na dúvida, passa para uma pessoa.',
        demo: 'classificador',
      },
    ],
  },
  {
    id: 'manutencao',
    nome: 'Manutenção de sistemas',
    curto: 'Manutenção',
    chamada: 'O que já existe também merece cuidado',
    texto: 'Boa parte do meu trabalho é manter sistemas de pé: achar a causa de um erro, corrigir sem quebrar o resto e melhorar aos poucos.',
    casos: [
      {
        nome: 'Sistemas em uso, sem parar o trabalho',
        dor: 'O sistema é importante, muita gente usa todo dia e qualquer mudança dá medo.',
        feito: 'Sigo sempre a mesma ordem, da escuta até a melhoria. Toque em cada etapa para ver o que acontece.',
        demo: 'manutencao',
      },
    ],
  },
  {
    id: 'ferramentas',
    nome: 'Ferramentas para desenvolvedores',
    curto: 'Ferramentas',
    chamada: 'Uma planilha completa, dentro do seu site',
    texto: 'Código aberto, feito por mim, para outras pessoas usarem nos projetos delas.',
    casos: [
      {
        nome: 'u2-sheet',
        dor: 'Muita gente precisa de planilha dentro de um sistema, mas acaba baixando o arquivo, mexendo no computador e enviando de volta.',
        feito: 'Uma planilha de verdade que abre no navegador. Lê e salva arquivos do Excel sem enviar nada para um servidor, com 501 funções, gráficos, tabelas dinâmicas e menus em português.',
        imagem: u2,
        alt: 'Tela do u2-sheet com um painel de vendas de exemplo, gráficos de barras e de pizza',
        tecnico: 'Biblioteca publicada no npm, licença MIT, em 27 idiomas. Tem servidor MCP com 26 ferramentas, para assistentes de IA lerem e editarem planilhas.',
        links: [
          { texto: 'Testar a planilha', url: 'https://wallacemuylaert.github.io/u2-sheet/' },
          { texto: 'Ver o código', url: 'https://github.com/WallaceMuylaert/u2-sheet' },
        ],
      },
    ],
  },
  {
    id: 'educacao',
    nome: 'Educação',
    chamada: 'Aprender e ensinar com menos papelada',
    casos: [
      {
        nome: 'Trilha PGE-RJ',
        dor: 'Estudar para concurso sozinho é cansativo e é fácil se perder no meio de um edital enorme.',
        feito: 'Um jogo de estudos: um bonde anda por 13 bairros do Rio enquanto você avança em capítulos de 5 minutos. Tem conta grátis, medalhas e simulados. Cada um vê só o próprio progresso.',
        imagem: trilha,
        alt: 'Tela inicial da Trilha PGE-RJ, com um bonde amarelo passando sobre os Arcos da Lapa',
        links: [{ texto: 'Jogar agora', url: '/trilha/' }],
      },
      {
        nome: 'My Teacher App',
        dor: 'Turmas em um caderno, pagamentos em outro, frequência em uma planilha.',
        feito: 'Uma plataforma de gestão escolar que junta turmas, frequência, financeiro e relatórios em um lugar só.',
        links: [{ texto: 'Conhecer', url: 'https://myteacherapp.com.br/' }],
      },
    ],
  },
  {
    id: 'gestao',
    nome: 'Gestão e logística',
    chamada: 'Menos corre-corre no meio do expediente',
    casos: [
      {
        nome: 'Romaneio Rápido',
        dor: 'Separar pedidos na mão demora, e o estoque nunca bate.',
        feito: 'Um sistema para pequenos e médios negócios separarem pedidos mais rápido e controlarem o estoque.',
        links: [{ texto: 'Conhecer', url: 'https://romaneiorapido.com.br/' }],
      },
      {
        nome: 'MedFlow',
        selo: 'Em construção',
        dor: 'Clínicas perdem tempo entre agenda, prontuário e faturamento.',
        feito: 'Uma plataforma para clínicas e profissionais da saúde, com prontuário eletrônico, agenda e faturamento. Ainda não foi lançada.',
      },
    ],
  },
  {
    id: 'juridico',
    nome: 'Jurídico',
    chamada: 'Confiança já na primeira visita',
    casos: [
      {
        nome: 'Fragosori',
        dor: 'Um escritório que cuida de casos complexos precisa transmitir segurança antes da primeira conversa.',
        feito: 'O site de um escritório de advocacia especializado em reestruturação empresarial, com visual sóbrio e informação direta.',
        links: [{ texto: 'Visitar o site', url: 'https://fragosori.com.br/' }],
      },
    ],
  },
  {
    id: 'diversao',
    nome: 'Diversão',
    chamada: 'Porque tecnologia também é festa',
    casos: [
      {
        nome: 'Tributo',
        dor: 'Karaokê costuma dar nota no chute.',
        feito: 'Um karaokê que ouve a sua voz, compara com a melodia e pontua pelas notas que você acertou. Até 4 pessoas cantam juntas, e o celular vira microfone.',
        imagem: tributo,
        alt: 'Tela inicial do karaokê Tributo',
        links: [{ texto: 'Cantar', url: '/tributo/' }],
      },
    ],
  },
];
