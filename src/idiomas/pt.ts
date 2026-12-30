// Português: o idioma padrão do site e o molde dos outros. Só textos aqui; imagens e links ficam em dados.ts.
export interface TextoCaso {
  nome: string;
  dor: string;
  feito: string;
  selo?: string;
  alt?: string;
  tecnico?: string;
  links?: string[];
  telas?: { alt: string; legenda: string }[];
}
export type IdTopico = 'ia' | 'manutencao' | 'ferramentas' | 'educacao' | 'gestao' | 'juridico' | 'diversao';
export interface TextoTopico { nome: string; curto?: string; chamada: string; texto?: string; casos: TextoCaso[] }
export interface Marco { quando?: string; onde: string; papel: string; texto?: string }

const pt = {
  // Título e descrição que aparecem no Google e ao compartilhar o link.
  seo: {
    titulo: 'Wallace Barbosa | Analista de Sistemas & IA',
    descricao: 'Wallace Barbosa, analista de sistemas no Rio de Janeiro. Crio sistemas sob medida, facilito rotinas com inteligência artificial e dou mentoria em tecnologia.',
    casosTitulo: 'Casos de sucesso em sistemas e IA | Wallace Barbosa',
    casosDescricao: 'Veja na prática projetos de Wallace Barbosa: assistente de IA, classificador de textos, planilha para sites, gestão escolar e manutenção de sistemas.',
    abrindo: 'Ligando o site',
    lenta: 'A internet está lenta.',
    tentar: 'Tentar de novo',
  },
  topo: {
    pular: 'Ir para o conteúdo',
    principal: 'Principal',
    menu: 'Menu',
    fechar: 'Fechar',
    ia: 'IA na prática',
    ajudar: 'Como posso ajudar',
    casos: 'Casos de sucesso',
    historia: 'Minha história',
    conversar: 'Conversar',
    idioma: 'Idioma',
    claro: 'Usar tema claro',
    escuro: 'Usar tema escuro',
  },
  zap: 'Olá, Wallace! Vi o seu portfólio e queria conversar sobre uma ideia.',
  entrada: {
    cargo: 'analista de sistemas',
    manha: 'Bom dia!',
    tarde: 'Boa tarde!',
    noite: 'Boa noite!',
    titulo: ['Seu trabalho', 'pode ser', 'mais leve.'],
    texto: 'Crio sistemas, facilito a sua rotina e dou mentoria para o seu sistema aproveitar as novas tecnologias.',
    zap: 'Conversar no WhatsApp',
    casos: 'Ver o que já fiz',
  },
  pc: {
    desligar: 'Desligar o PC',
    ligar: 'Ligar o PC',
    cor: 'Cor da luz',
    cores: ['Verde', 'Azul', 'Violeta', 'Vermelho', 'Âmbar'],
    escolha: 'Pode mexer: escolha a cor ou desligue o PC',
    escolheu: 'Ficou com a sua cara!',
    apagado: 'PC desligado. Ligue quando quiser.',
  },
  cenas: {
    titulo: 'Alguma destas cenas é a sua?',
    grupo: 'Situações do dia a dia',
    comparar: 'Comparar',
    hoje: 'Hoje',
    depois: 'Depois',
    ver: 'Ver como pode ficar',
    falar: 'Quero falar sobre isso',
    // Situações do dia a dia, escritas para quem não é de tecnologia.
    itens: [
      {
        fala: 'Copio a mesma informação de um lugar para outro',
        hoje: 'Você abre o e-mail, copia o nome, cola na planilha, copia o valor, cola no sistema. E torce para não errar uma linha.',
        depois: 'A informação entra uma vez só. O sistema preenche o resto e avisa quando algo parece errado.',
        zap: 'Olá, Wallace! Perco tempo copiando a mesma informação de um lugar para outro. Dá para melhorar?',
      },
      {
        fala: 'Minha empresa inteira mora em uma planilha',
        hoje: 'Só uma pessoa entende a planilha. Se ela falta, ninguém mexe. Se alguém apaga uma coluna, o dia acaba.',
        depois: 'Cada pessoa vê uma tela simples, com o que ela precisa. O histórico fica guardado e ninguém apaga nada sem querer.',
        zap: 'Olá, Wallace! Minha empresa depende de uma planilha e queria algo mais seguro. Podemos conversar?',
      },
      {
        fala: 'Respondo as mesmas perguntas o dia todo',
        hoje: 'Horário, preço, documento, prazo. Você responde a mesma coisa vinte vezes e o trabalho de verdade fica para depois.',
        depois: 'Um assistente prepara as respostas repetidas. O que foge do comum chega até você, já separado por assunto.',
        zap: 'Olá, Wallace! Respondo as mesmas perguntas o dia todo e queria um assistente. Como funciona?',
      },
      {
        fala: 'O sistema dá problema e quem fez sumiu',
        hoje: 'O sistema trava, ninguém sabe mexer e todo mundo tem medo de encostar.',
        depois: 'Eu estudo o que já existe, conserto o que dói mais e deixo tudo anotado, para você não depender de uma pessoa só.',
        zap: 'Olá, Wallace! Tenho um sistema que dá problema e preciso de manutenção. Você pode olhar?',
      },
    ],
  },
  ia: { titulo: 'Veja a inteligência artificial trabalhando', testar: 'Testar com as suas palavras' },
  solucoes: {
    titulo: 'Como posso ajudar',
    itens: [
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
    ],
  },
  passos: {
    titulo: 'Da conversa ao sistema pronto',
    itens: [
      { titulo: 'Você me conta', texto: 'Do seu jeito, por mensagem ou áudio. Não precisa saber nenhum termo técnico.' },
      { titulo: 'Eu desenho com você', texto: 'Mostro como vai ficar antes de construir. É a hora de mudar de ideia à vontade.' },
      { titulo: 'A gente coloca para rodar', texto: 'Entrego em partes, ensino a usar e continuo por perto quando surgir uma dúvida.' },
    ],
  },
  resumo: {
    texto: 'Separei por assunto. Em alguns você pode mexer ali mesmo.',
    planilha: 'Uma planilha completa que abre dentro de qualquer site.',
    trilha: 'Um jogo para estudar para concurso, cada um no seu ritmo.',
    todos: 'Abrir todos os casos',
  },
  garra: {
    titulo: 'Eu fico até resolver.',
    texto: ', coração que luta. É uma expressão tailandesa, e é assim que eu encaro um problema difícil: respiro, estudo e volto para o próximo round.',
  },
  historia: {
    titulo: 'Minha história',
    texto: 'Comecei como estagiário, na PGE-RJ. Continuo lá, agora ajudando a mudar como o trabalho é feito.',
    foto: 'Wallace Barbosa sorrindo',
    partes: [
      {
        titulo: 'Carreira',
        marcos: [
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
        ],
      },
      {
        titulo: 'Formação e cursos',
        marcos: [
          { quando: 'Agosto de 2022 a dezembro de 2026', onde: 'Universidade Veiga de Almeida', papel: 'Tecnólogo em TI' },
          { quando: '2024', onde: 'PGE-RJ', papel: 'Curso "ChatGPT e outras IAs na Advocacia Pública"' },
          { onde: 'Certificação', papel: 'Scrum Fundamentals', texto: 'Ensina a entregar projetos em partes pequenas.' },
        ],
      },
    ] as { titulo: string; marcos: Marco[] }[],
  },
  duvidas: {
    titulo: 'Pode perguntar',
    itens: [
      { q: 'Preciso entender de tecnologia?', a: 'Não. Se você sabe mandar mensagem no celular, vai saber usar. A parte complicada fica comigo.' },
      { q: 'Meus dados ficam seguros?', a: 'Cuido disso desde o começo: cada pessoa entra com a própria senha, vê só o que precisa, e informações sigilosas não vão para lugares públicos.' },
      { q: 'Quanto tempo demora?', a: 'Depende do tamanho. Muitas melhorias pequenas ficam prontas em poucos dias. Projetos maiores eu entrego em partes, para você já ir usando.' },
      { q: 'Já tenho um sistema. Preciso jogar fora?', a: 'Quase nunca. Primeiro eu olho o que existe. Muitas vezes consertar e melhorar sai mais em conta do que recomeçar.' },
      { q: 'A inteligência artificial vai decidir por mim?', a: 'Não. Eu prefiro montar assim: ela prepara e sugere, e uma pessoa confere e dá a palavra final.' },
    ],
  },
  contato: {
    titulo: 'Conta para mim o que anda pesando no seu dia.',
    texto: 'Pode ser um áudio de um minuto, sem termo técnico. A primeira conversa é só para entender.',
    zap: 'Chamar no WhatsApp',
    email: 'Prefiro e-mail',
    cafe: 'Feito com café por Wallace Barbosa, no Rio de Janeiro.',
    flutuante: 'Falar no WhatsApp',
  },
  cookies: {
    titulo: 'Este site utiliza cookies',
    texto: 'Utilizamos cookies e tecnologias semelhantes para melhorar sua experiência de navegação, personalizar conteúdo e analisar o tráfego do site. Ao continuar navegando, você concorda com nossa política de privacidade.',
    aceitar: 'Aceitar todos',
    recusar: 'Recusar',
    fechar: 'Fechar aviso de cookies',
  },
  casos: {
    titulo: 'Casos de sucesso',
    texto: 'Cada projeto começou com um incômodo de alguém. Escolha um assunto e, quando puder, mexa à vontade.',
    filtrar: 'Filtrar por assunto',
    todos: 'Todos',
    problema: 'O problema',
    feito: 'O que eu fiz',
    tecnico: 'Para quem é da área',
    telas: 'O sistema de verdade',
    telasNota: 'Telas do meu assistente, com dados e respostas de exemplo.',
  },
  // Casos por assunto, na mesma ordem dos arquivos e links em dados.ts.
  topicos: {
    ia: {
      nome: 'Inteligência artificial',
      chamada: 'Máquina que lê e prepara, gente que decide',
      texto: 'Trabalho com inteligência artificial na rotina jurídica do setor público. Os sistemas de lá são internos e não aparecem aqui. O que você vê abaixo é projeto meu, feito do zero, com dados inventados.',
      casos: [
        {
          nome: 'Assistente que faz, não só responde',
          dor: 'Conversar com uma IA ajuda, mas depois você ainda precisa abrir os documentos, conferir o prazo e escrever a resposta.',
          feito: 'O assistente divide o pedido em etapas, consulta os documentos, prepara o resultado e para antes de qualquer coisa importante, para você aprovar.',
          telas: [
            { alt: 'Conversa à esquerda e planilha de gastos aberta à direita. O assistente pede para trocar o valor 1990 por 1850 e mostra os botões Aprovar e Recusar.', legenda: 'A planilha abre ao lado da conversa. O assistente mostra o antes e o depois, e só muda se você aprovar.' },
            { alt: 'Pedido de aprovação para criar a anotação Comprar café, com a frase Nada acontece até você decidir.', legenda: 'Antes de salvar ou mudar algo, ele para e pergunta.' },
            { alt: 'No celular, a resposta sobre a multa do aluguel mostra as etapas feitas e cita a página do contrato.', legenda: 'No celular, a resposta diz em que página do contrato está.' },
          ],
        },
        {
          nome: 'IA que lê e separa as mensagens',
          dor: 'Chegam muitos textos misturados e alguém precisa ler tudo só para saber para onde cada um vai.',
          feito: 'A IA lê, acende as palavras que importam e manda cada mensagem para o lugar certo. Na dúvida, passa para uma pessoa.',
        },
      ],
    },
    manutencao: {
      nome: 'Manutenção de sistemas',
      curto: 'Manutenção',
      chamada: 'O que já existe também merece cuidado',
      texto: 'Boa parte do meu trabalho é manter sistemas de pé: achar a causa de um erro, corrigir sem quebrar o resto e melhorar aos poucos.',
      casos: [{
        nome: 'Sistemas em uso, sem parar o trabalho',
        dor: 'O sistema é importante, muita gente usa todo dia e qualquer mudança dá medo.',
        feito: 'Sigo sempre a mesma ordem, da escuta até a melhoria. Toque em cada etapa para ver o que acontece.',
      }],
    },
    ferramentas: {
      nome: 'Ferramentas para desenvolvedores',
      curto: 'Ferramentas',
      chamada: 'Uma planilha completa, dentro do seu site',
      texto: 'Código aberto, feito por mim, para outras pessoas usarem nos projetos delas.',
      casos: [{
        nome: 'u2-sheet',
        dor: 'Muita gente precisa de planilha dentro de um sistema, mas acaba baixando o arquivo, mexendo no computador e enviando de volta.',
        feito: 'Uma planilha de verdade que abre no navegador. Lê e salva arquivos do Excel sem enviar nada para um servidor, com 501 funções, gráficos, tabelas dinâmicas e menus em português.',
        alt: 'Tela do u2-sheet com um painel de vendas de exemplo, gráficos de barras e de pizza',
        tecnico: 'Biblioteca publicada no npm, licença MIT, em 27 idiomas. Tem servidor MCP com 26 ferramentas, para assistentes de IA lerem e editarem planilhas.',
        links: ['Testar a planilha', 'Ver o código'],
      }],
    },
    educacao: {
      nome: 'Educação',
      chamada: 'Aprender e ensinar com menos papelada',
      casos: [
        {
          nome: 'Trilha PGE-RJ',
          dor: 'Estudar para concurso sozinho é cansativo e é fácil se perder no meio de um edital enorme.',
          feito: 'Um jogo de estudos: um bonde anda por 13 bairros do Rio enquanto você avança em capítulos de 5 minutos. Tem conta grátis, medalhas e simulados. Cada um vê só o próprio progresso.',
          alt: 'Tela inicial da Trilha PGE-RJ, com um bonde amarelo passando sobre os Arcos da Lapa',
          links: ['Jogar agora'],
        },
        {
          nome: 'My Teacher App',
          dor: 'Turmas em um caderno, pagamentos em outro, frequência em uma planilha.',
          feito: 'Uma plataforma de gestão escolar que junta turmas, frequência, financeiro e relatórios em um lugar só.',
          links: ['Conhecer'],
        },
      ],
    },
    gestao: {
      nome: 'Gestão',
      chamada: 'Menos corre-corre no meio do expediente',
      casos: [{
        nome: 'MedFlow',
        selo: 'Em construção',
        dor: 'Clínicas perdem tempo entre agenda, prontuário e faturamento.',
        feito: 'Uma plataforma para clínicas e profissionais da saúde, com prontuário eletrônico, agenda e faturamento. Ainda não foi lançada.',
      }],
    },
    juridico: {
      nome: 'Jurídico',
      chamada: 'Confiança já na primeira visita',
      casos: [{
        nome: 'Fragosori',
        dor: 'Um escritório que cuida de casos complexos precisa transmitir segurança antes da primeira conversa.',
        feito: 'O site de um escritório de advocacia especializado em reestruturação empresarial, com visual sóbrio e informação direta.',
        links: ['Visitar o site'],
      }],
    },
    diversao: {
      nome: 'Diversão',
      chamada: 'Porque tecnologia também é festa',
      casos: [{
        nome: 'Tributo',
        dor: 'Karaokê costuma dar nota no chute.',
        feito: 'Um karaokê que ouve a sua voz, compara com a melodia e pontua pelas notas que você acertou. Até 4 pessoas cantam juntas, e o celular vira microfone.',
        alt: 'Tela inicial do karaokê Tributo',
        links: ['Cantar'],
      }],
    },
  } as Record<IdTopico, TextoTopico>,
  // Conversa roteirizada: mostra o jeito de trabalhar, sem IA ligada e só com dados inventados.
  agente: {
    grupo: 'Pedidos de exemplo',
    conversa: 'Conversa de demonstração',
    oi: 'Oi! Escolha um pedido aí em cima e veja como eu trabalho.',
    trabalhando: 'Trabalhando nisso…',
    pode: 'Pode',
    naoAgora: 'Agora não',
    nota: 'Esta conversa é uma encenação com pessoas e números inventados, para mostrar a ideia. O importante é a pausa antes de agir: quem decide é você.',
    pedidos: [
      {
        botao: 'Resuma o processo e veja o prazo',
        pedido: 'Resuma o processo da Dona Lúcia e me diga até quando preciso responder.',
        etapas: ['Encontrei 3 documentos do processo', 'Li o pedido, o laudo e a decisão', 'Contei os dias úteis do prazo', 'Escrevi um rascunho de resposta'],
        resposta: 'A Dona Lúcia pede um remédio para o coração, e a decisão manda entregar em 10 dias. Hoje é o quarto dia, então restam 6. Deixei um rascunho pronto, com a página de onde tirei cada informação.',
        acao: 'Posso salvar o rascunho na pasta do processo?',
        sim: 'Salvo. Marquei como rascunho, porque a versão final precisa da sua assinatura.',
        nao: 'Tudo bem, não salvei nada. Se quiser, diga o que mudar e eu refaço.',
      },
      {
        botao: 'Organize as mensagens de hoje',
        pedido: 'Organize as mensagens que chegaram hoje e me mostre o que é urgente.',
        etapas: ['Abri 24 mensagens novas', 'Separei por assunto', 'Procurei prazos e pedidos de saúde', 'Preparei respostas para as repetidas'],
        resposta: 'Das 24 mensagens, 2 são urgentes: uma fala de internação e a outra vence amanhã. Outras 15 perguntam a mesma coisa, sobre horário de atendimento. As 7 restantes podem esperar.',
        acao: 'Posso responder as 15 mensagens sobre horário?',
        sim: 'Respondidas. As 2 urgentes estão no topo da sua lista, sem resposta, esperando você.',
        nao: 'Certo, não enviei nada. As respostas ficaram guardadas para você revisar.',
      },
      {
        botao: 'Confira esta planilha de gastos',
        pedido: 'Confira a planilha de gastos de março e veja se tem algo estranho.',
        etapas: ['Abri a planilha com 86 linhas', 'Somei os valores de novo', 'Comparei com o mês anterior', 'Procurei linhas repetidas'],
        resposta: 'Achei duas coisas. A nota 1042 aparece duas vezes, no valor de R$ 380,00. E a conta de luz veio 40% maior que a de fevereiro, o que pode estar certo, mas vale olhar.',
        acao: 'Posso apagar a linha repetida e deixar uma cópia da planilha original?',
        sim: 'Feito. A planilha original continua guardada, caso você queira voltar atrás.',
        nao: 'Sem problema, não mexi em nada. Pintei as duas linhas de amarelo na minha cópia.',
      },
    ],
  },
  cuidado: {
    grupo: 'Etapas da manutenção',
    etapas: [
      ['Ouvir', 'Primeiro eu converso com quem usa o sistema. Quem sente o problema todo dia sabe onde dói.'],
      ['Repetir o erro', 'Faço o problema acontecer de novo, em uma cópia separada. Assim ninguém fica sem trabalhar enquanto eu procuro a causa.'],
      ['Consertar', 'Corrijo a causa, e não só o sintoma. A mudança é a menor possível, para não mexer no que já funciona.'],
      ['Testar', 'Confiro o conserto e também o que está em volta dele, antes de chegar até as pessoas.'],
      ['Melhorar', 'Deixo anotado o que mudou e aproveito para tirar do caminho o próximo problema.'],
    ],
  },
  triagem: {
    assuntos: { saude: 'Saúde', tributos: 'Impostos e dívidas', servidor: 'Servidor e aposentadoria', cidade: 'Obras e cidade', contratos: 'Compras e contratos', pessoa: 'Uma pessoa confere' },
    // Mensagens inventadas para a demonstração.
    fila: [
      'Minha mãe está internada e o hospital não tem o remédio que o médico receitou.',
      'Vendi meu carro ano passado e continuo recebendo cobrança de IPVA com multa.',
      'Tem um poste caído na minha rua e a gente está sem luz desde domingo.',
      'A empresa contratada fez um buraco na rua e abandonou a obra.',
      'Sou professora aposentada e meu pagamento veio com desconto errado.',
      'O fornecedor atrasou a entrega dos computadores da licitação.',
    ],
    lendo: 'Lendo...',
    nenhuma: 'Não reconheci nenhuma palavra. Melhor uma pessoa ler.',
    vai: 'Vai para ',
    certeza: ', com {p} de certeza.',
    quaseTudo: 'mais de 99%',
    parece: 'Parece ',
    duvida: ', mas estou em dúvida. Uma pessoa confere.',
    recebidas: 'recebidas',
    proxima: 'Próxima mensagem',
    pausar: 'Pausar',
    continuar: 'Continuar sozinho',
    tente: 'Agora tente você',
    dica: 'Escreva um pedido ou reclamação',
    nota: 'Funciona de verdade e não envia o que você escreve. É um modelo pequeno, que aprendeu com 60 frases inventadas, então ele também erra.',
  },
};

export type Textos = typeof pt;
export default pt;
