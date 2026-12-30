// Português: o idioma padrão do site e o molde dos outros. Só textos aqui; imagens e links ficam em dados.ts.
export interface TextoCaso {
  nome: string;
  dor: string;
  feito: string;
  selo?: string;
  alt?: string;
  tecnico?: string;
  links?: string[];
  depoimento?: { texto: string; nome: string; papel: string }; // só com palavras reais e autorização da pessoa
  telas?: { alt: string; legenda: string }[];
}
export type IdTopico = 'ia' | 'manutencao' | 'ferramentas' | 'educacao' | 'gestao' | 'juridico' | 'diversao';
export interface TextoTopico { nome: string; curto?: string; chamada: string; texto?: string; casos: TextoCaso[] }
// Páginas por público: /para-escolas, /para-clinicas, /para-escritorios e /para-restaurantes.
export type IdPublico = 'escolas' | 'clinicas' | 'escritorios' | 'restaurantes';
export interface TextoPublico {
  nome: string; seoTitulo: string; seoDescricao: string; titulo: string; texto: string;
  itens: { dor: string; feito: string }[];
  mock: { marca: string; titulo: string; texto: string; botao: string; pontos: string[] };
  landing: string; zap: string;
}
export interface Emprego { onde: string; papel: string; quando: string; texto: string; itens: { nome: string; comum: string; texto: string }[] } // comum: o termo técnico em palavras simples, entre parênteses
export interface Marco { quando?: string; onde: string; papel: string; texto?: string }

const pt = {
  // Título e descrição que aparecem no Google e ao compartilhar o link.
  seo: {
    titulo: 'Wallace Barbosa | Analista de Sistemas & IA',
    descricao: 'Wallace Barbosa, analista de sistemas no Rio de Janeiro. Crio sistemas e landing pages sob medida, facilito rotinas com IA e dou mentoria em tecnologia.',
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
    madrugada: 'Boa madrugada!',
    titulo: ['Seu trabalho', 'pode ser', 'mais leve!'],
    texto: 'Crio sistemas e landing pages, facilito a sua rotina e dou mentoria para o seu sistema aproveitar as novas tecnologias.',
    zap: 'Conversar no WhatsApp',
    casos: 'Ver o que já fiz',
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
  pc: {
    desligar: 'Desligar o PC',
    ligar: 'Ligar o PC',
    cor: 'Escolha a sua área',
    apagado: 'PC desligado. Ligue quando quiser.',
    ver: 'Ver como ajudo',
    // Um nicho para cada cor, na ordem de NICHOS em dados.ts. Aparece no monitor ao lado do PC.
    nichos: [
      { nome: 'Comércio', frase: 'Cada mensagem vai para quem resolve.', antes: 'Mensagens misturadas', depois: 'Tudo no lugar', guias: ['Vendas', 'Agenda', 'Pagamentos'], itens: ['Qual o preço?', 'Tem horário?', 'Segunda via', 'Orçamento', 'Remarcar', 'Já paguei'] },
      { nome: 'Advogados', frase: 'O prazo que vence antes fica em cima.', antes: 'Prazos espalhados', depois: 'Prazos em ordem', guias: ['Hoje', '2 dias', '5 dias', '8 dias', '15 dias'], itens: ['Recurso', 'Contestação', 'Audiência', 'Procuração', 'Contrato'] },
      { nome: 'Professores', frase: 'A chamada fica pronta sem caderno.', antes: 'Quem veio hoje?', depois: 'Chamada feita', guias: [], itens: ['Ana', 'Bruno', 'Clara', 'Davi', 'Elisa', 'Felipe'] },
      { nome: 'Saúde', frase: 'Cada paciente no seu horário.', antes: 'Pedidos de consulta', depois: 'Semana organizada', guias: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'], itens: ['9h Lia', '14h Rui', '10h Bia', '16h Ivo', '8h Noa', '15h Léo'] },
      { nome: 'Restaurantes', frase: 'A cozinha sabe o que sai primeiro.', antes: 'Pedidos chegando', depois: 'Cozinha em ordem', guias: [], itens: ['Mesa 4', 'Entrega 12', 'Mesa 7', 'Balcão'] },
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
        titulo: 'Crio a sua landing page',
        texto: 'Uma página só, com um objetivo: a pessoa entende o que você faz e chama você. Abre rápido no celular e pode ser encontrada no Google.',
        exemplo: 'Exemplo: quem viu o seu anúncio toca em um botão e já cai no seu WhatsApp.',
        chamada: 'Quero uma landing page',
        zap: 'Olá, Wallace! Quero uma landing page para divulgar o meu trabalho.',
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
  calculadora: {
    titulo: 'Quanto tempo a tarefa repetida leva?',
    texto: 'Pense naquela tarefa que você faz sempre do mesmo jeito.',
    horas: 'Horas por semana, por pessoa',
    pessoas: 'Pessoas que fazem isso',
    menos: 'Menos uma pessoa',
    mais: 'Mais uma pessoa',
    total: 'horas por ano',
    dias: 'São {dias} dias de trabalho.',
    pontos: 'Cada ponto é um dia de trabalho de uma pessoa no ano. Os acesos vão para a tarefa repetida.',
    estimativa: 'É uma estimativa: conta 48 semanas por ano e dias de 8 horas.',
    depois: 'Quanto dá para economizar, o prazo e o valor eu vejo com você na conversa.',
    chamada: 'Quero diminuir esse número',
    zap: 'Olá, Wallace! Usei a calculadora do seu site. Tarefa repetida: {horas} h por semana, pessoas: {pessoas}, cerca de {total} horas por ano. Dá para melhorar?',
  },
  agenda: {
    chamada: 'Agendar conversa',
    titulo: 'Escolha um horário para a gente conversar',
    texto: 'Você monta o pedido aqui e ele chega pronto no meu WhatsApp.',
    assunto: 'Sobre o quê?',
    assuntos: ['Sistema', 'Landing page', 'IA na rotina', 'Mentoria', 'Manutenção', 'Ainda não sei'],
    dia: 'Que dia?',
    hora: 'Que horas?',
    fuso: 'Horário de Brasília',
    nome: 'Seu nome (se quiser)',
    falta: 'Escolha o dia e o horário',
    enviar: 'Pedir este horário no WhatsApp',
    quando: '{dia}, às {hora}',
    aviso: 'O horário só fica marcado depois que eu confirmar no WhatsApp.',
    zap: 'Olá, Wallace! Podemos conversar {quando} (horário de Brasília)? Assunto: {assunto}.',
    sou: ' Meu nome é {nome}.',
  },
  areas: { titulo: 'Feito para a sua área', dores: 'O que costuma pesar', pagina: 'A sua landing page pode ser assim', exemplo: 'Exemplo ilustrativo', caso: 'Um projeto meu nessa área', ver: 'Ver nos casos de sucesso' },
  publicos: {
    escolas: {
      nome: 'Escolas e cursos',
      seoTitulo: 'Sistemas e landing pages para escolas | Wallace Barbosa',
      seoDescricao: 'Sistema para turmas, frequência e pagamentos, e landing page de matrículas para escolas, cursos e professores. Converse com Wallace Barbosa.',
      titulo: 'Mais tempo para ensinar, menos papelada',
      texto: 'Crio sistemas e landing pages para escolas, cursos e professores particulares.',
      itens: [
        { dor: 'A turma está no caderno, o pagamento em outro e a frequência na planilha.', feito: 'Um sistema junta tudo, e cada pessoa vê só o que precisa.' },
        { dor: 'Os pais perguntam preço, horário e vaga pelo WhatsApp o dia todo.', feito: 'Uma landing page responde o básico, e um assistente prepara as respostas que se repetem.' },
        { dor: 'Você só descobre que alguém não pagou no fim do mês.', feito: 'O sistema mostra o que venceu e deixa o lembrete pronto para você enviar.' },
      ],
      mock: { marca: 'Curso Horizonte', titulo: 'Matrículas abertas', texto: 'Turmas pequenas, de manhã e à noite.', botao: 'Quero uma vaga', pontos: ['Turmas e horários', 'Como funciona', 'Onde fica'] },
      landing: 'Turmas, horários e um botão que leva a família direto para o seu WhatsApp. Boa para a época de matrícula e para quem veio de um anúncio.',
      zap: 'Olá, Wallace! Tenho uma escola ou curso e queria conversar.',
    },
    clinicas: {
      nome: 'Clínicas e consultórios',
      seoTitulo: 'Sistemas e landing pages para clínicas | Wallace Barbosa',
      seoDescricao: 'Sistema de agenda e cadastro, e landing page para clínicas, consultórios e profissionais da saúde. Converse com Wallace Barbosa.',
      titulo: 'A recepção respira, o paciente é bem atendido',
      texto: 'Crio sistemas e landing pages para clínicas, consultórios e profissionais da saúde.',
      itens: [
        { dor: 'O telefone toca sem parar só para marcar e desmarcar.', feito: 'O paciente pede o horário pela página, e a recepção confirma.' },
        { dor: 'O paciente esquece a consulta e o horário fica vazio.', feito: 'O sistema separa quem precisa de lembrete e deixa a mensagem pronta.' },
        { dor: 'O cadastro é escrito no papel e depois digitado de novo.', feito: 'A informação entra uma vez só, com senha para cada pessoa da equipe.' },
      ],
      mock: { marca: 'Clínica Vila Azul', titulo: 'Cuidado perto de você', texto: 'Consultas de segunda a sexta.', botao: 'Pedir um horário', pontos: ['Especialidades', 'Equipe', 'Como chegar'] },
      landing: 'Especialidades, equipe, endereço e um botão para pedir horário. Informação clara, sem prometer resultado de tratamento.',
      zap: 'Olá, Wallace! Tenho uma clínica ou consultório e queria conversar.',
    },
    escritorios: {
      nome: 'Escritórios de advocacia',
      seoTitulo: 'Sistemas e landing pages para advocacia | Wallace Barbosa',
      seoDescricao: 'IA para organizar documentos e prazos, sistemas e landing page sóbria para escritórios de advocacia, com quem vive a rotina jurídica. Wallace Barbosa.',
      titulo: 'Menos tempo procurando, mais tempo advogando',
      texto: 'Trabalho com sistemas e inteligência artificial na rotina jurídica do setor público. Crio também para escritórios.',
      itens: [
        { dor: 'Alguém lê tudo o que chega só para saber para quem encaminhar.', feito: 'A IA separa por assunto, e uma pessoa confere o que ficou em dúvida.' },
        { dor: 'O prazo depende da memória ou de uma planilha.', feito: 'Um painel mostra o que vence primeiro e quem está cuidando.' },
        { dor: 'O cliente liga só para saber como está o caso.', feito: 'O sistema prepara um resumo simples, e você revisa antes de enviar.' },
      ],
      mock: { marca: 'Prado Advocacia', titulo: 'Direito empresarial, com clareza', texto: 'Conheça as áreas de atuação.', botao: 'Falar com o escritório', pontos: ['Áreas de atuação', 'Equipe', 'Contato'] },
      landing: 'Áreas de atuação, equipe e contato, com texto informativo e sóbrio, pensado nas regras de publicidade da OAB.',
      zap: 'Olá, Wallace! Tenho um escritório de advocacia e queria conversar.',
    },
    restaurantes: {
      nome: 'Restaurantes e lanchonetes',
      seoTitulo: 'Sistemas e landing pages para restaurantes | Wallace Barbosa',
      seoDescricao: 'Sistema de pedidos e fechamento do dia, e landing page com cardápio para restaurantes, lanchonetes e delivery. Converse com Wallace Barbosa.',
      titulo: 'Pedido certo, cozinha tranquila',
      texto: 'Crio sistemas e landing pages para restaurantes, lanchonetes e delivery.',
      itens: [
        { dor: 'O pedido chega por mensagem, telefone e balcão, tudo ao mesmo tempo.', feito: 'Todos entram em uma fila só, e a cozinha vê o que sai primeiro.' },
        { dor: 'O cliente pede o cardápio e recebe uma foto antiga, com preço errado.', feito: 'O cardápio fica em uma página que você atualiza sozinho.' },
        { dor: 'No fim da noite alguém soma tudo na calculadora.', feito: 'O sistema fecha o dia e mostra o que mais vendeu.' },
      ],
      mock: { marca: 'Cantina da Praça', titulo: 'Comida de casa, quentinha', texto: 'Aberto de terça a domingo.', botao: 'Fazer um pedido', pontos: ['Cardápio', 'Horários', 'Onde fica'] },
      landing: 'Cardápio, horários, endereço e um botão que abre o pedido no seu WhatsApp. Boa para quem acha você no Google ou no Instagram.',
      zap: 'Olá, Wallace! Tenho um restaurante ou lanchonete e queria conversar.',
    },
  } as Record<IdPublico, TextoPublico>,
  passos: {
    titulo: 'Da conversa ao sistema pronto',
    itens: [
      { titulo: 'Você me conta', texto: 'Do seu jeito, por mensagem ou áudio. Não precisa saber nenhum termo técnico.' },
      { titulo: 'Eu desenho com você', texto: 'Mostro como vai ficar antes de construir. É a hora de mudar de ideia à vontade.' },
      { titulo: 'A gente coloca para rodar', texto: 'Entrego em partes, ensino a usar e continuo por perto quando surgir uma dúvida.' },
    ],
  },
  resumo: {
    texto: 'Todos os projetos, um embaixo do outro. Os que têm demonstração você testa na página de cada caso.',
    voz: 'Palavra de cliente',
    testar: 'Dá para testar na página do caso',
    todos: 'Ver os casos com detalhes e demonstrações',
  },
  garra: {
    titulo: 'Eu fico até resolver.',
    texto: ', coração que luta. É uma expressão tailandesa, e é assim que eu encaro um problema difícil: respiro, estudo e volto para o próximo round.',
  },
  historia: {
    titulo: 'Minha história',
    texto: 'Comecei como estagiário em um órgão do Estado. Hoje sou analista e ajudo a mudar como o trabalho é feito lá.',
    foto: 'Wallace Barbosa sorrindo',
    curriculo: 'Ver formação e cursos',
    carreira: [
      {
        onde: 'Procuradoria Geral do Estado do Rio de Janeiro',
        papel: 'De estagiário a analista',
        quando: 'Desde fevereiro de 2023',
        texto: 'É o órgão que cuida das questões jurídicas do Estado. Entrei como estagiário, o trabalho deu resultado e fui efetivado como analista. Hoje meu dia é inteligência artificial.',
        itens: [
          { nome: 'LLM', comum: 'assistentes inteligentes', texto: 'Crio assistentes que consultam documentos e cumprem tarefas em etapas.' },
          { nome: 'NLP e XGBoost', comum: 'classificação de textos', texto: 'A inteligência artificial lê cada texto, descobre o assunto e manda para o lugar certo.' },
          { nome: 'IA aplicada', comum: 'inteligência artificial na rotina', texto: 'Levo a inteligência artificial para o trabalho jurídico do dia a dia.' },
          { nome: 'Sustentação', comum: 'manutenção de sistemas', texto: 'Corrijo, atualizo e melhoro sistemas que já estão em uso.' },
        ],
      },
      {
        onde: 'HBM Proteção Veicular',
        papel: 'Desenvolvedor de sistemas',
        quando: 'Janeiro a junho de 2024',
        texto: 'Criei sistemas novos e melhorei os que a empresa já usava.',
        itens: [
          { nome: 'Bot', comum: 'robô que emite boletos', texto: 'O cliente pedia ao robô, que buscava o boleto no sistema da empresa e emitia. Ficou mais prático: sem precisar ligar e passar pela URA (atendimento automático por telefone).' },
          { nome: 'Desenvolvimento', comum: 'sistemas novos', texto: 'Ferramentas feitas para o dia a dia da empresa.' },
          { nome: 'Evolução de sistemas', comum: 'melhoria do que já existia', texto: 'Ajustes nos sistemas em uso, para o cliente ser mais bem atendido.' },
          { nome: 'Suporte', comum: 'apoio aos usuários', texto: 'Ajuda no dia a dia de quem usava os sistemas.' },
          { nome: 'Hardware e infraestrutura', comum: 'computadores e servidor', texto: 'Manutenção dos computadores e apoio no servidor da empresa.' },
        ],
      },
    ] as Emprego[],
    formacao: [
      { quando: 'Agosto de 2022 a dezembro de 2026', onde: 'Universidade Veiga de Almeida', papel: 'Tecnólogo em TI' },
      { quando: '2024', onde: 'PGE-RJ', papel: 'Curso "ChatGPT e outras IAs na Advocacia Pública"' },
      { onde: 'Certificação', papel: 'Scrum Fundamentals', texto: 'Ensina a entregar projetos em partes pequenas.' },
    ] as Marco[],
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
    cafe: 'Feito com muito amor, um pouco de café e zero bugs... até agora.',
    flutuante: 'Falar no WhatsApp',
    horario: { titulo: 'Horário de atendimento', faixa: '{abre} às {fecha}', fechado: 'fechado' },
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
        nome: 'Fragoso Restructuring & Insolvency',
        depoimento: {
          texto: 'Conheci o Wallace quando estava iniciando o projeto da Fragoso R&I. Precisava de um site que atendesse clientes, o Poder Judiciário e interessados. O tempo entre a contratação e a entrega do site funcionando foi relativamente rápido. O ponto que mais gostei foi o auxílio pós entrega. Fiquei muito satisfeito com o serviço.',
          nome: 'Leonardo Fragoso',
          papel: 'Dono da Fragoso Restructuring & Insolvency',
        },
        alt: 'Página inicial do escritório Fragoso, com o título Reestruturação Empresarial ao lado de um prédio em cinza claro',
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
