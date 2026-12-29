// Classificador de textos que roda inteiro no navegador (Naive Bayes multinomial).
// Todos os exemplos foram inventados para a demonstração.
export type Assunto = 'saude' | 'tributos' | 'servidor' | 'cidade' | 'contratos';
export type Exemplos = Record<Assunto, string[]>;
export interface Palavra { original: string; base: string; raiz: string }
export interface Modelo { classes: Record<Assunto, { contagem: Record<string, number>; total: number }>; vocabulario: Set<string> }
export interface Pista { palavra: string; raiz: string; peso: number }
export interface Resultado { ordem: { id: Assunto; p: number }[]; pistas: Pista[]; duvida: boolean }

export const ASSUNTOS: Record<Assunto, string> = {
  saude: 'Saúde',
  tributos: 'Impostos e dívidas',
  servidor: 'Servidor e aposentadoria',
  cidade: 'Obras e cidade',
  contratos: 'Compras e contratos',
};

const EXEMPLOS: Exemplos = {
  saude: [
    'preciso de um remédio que não tem no posto e o médico disse que é urgente',
    'solicito vaga de internação em hospital com UTI para minha mãe',
    'pedido de cirurgia no joelho, estou na fila de espera há meses',
    'o plano negou o exame de ressonância indicado pelo médico',
    'meu filho faz tratamento contínuo e o medicamento acabou na farmácia',
    'paciente idosa necessita de cuidados em casa e fraldas',
    'requer fornecimento de insulina e fitas para diabetes',
    'consulta com especialista desmarcada três vezes na unidade de saúde',
    'laudo médico indica terapia para criança com autismo',
    'transporte de ambulância para sessão de hemodiálise',
    'falta de vacina e de enfermeiro no posto do bairro',
    'cadeira de rodas e prótese receitadas pelo ortopedista',
  ],
  tributos: [
    'recebi cobrança de IPVA de um carro que já vendi',
    'quero parcelar a dívida ativa em mais vezes',
    'o imposto sobre herança foi calculado com valor errado',
    'pedido de isenção de imposto para pessoa com deficiência',
    'meu nome está protestado por um débito que já paguei',
    'empresa contesta multa de ICMS sobre a venda de mercadorias',
    'solicito a devolução do imposto pago em dobro',
    'preciso da certidão negativa de débitos para fechar negócio',
    'boleto do parcelamento venceu e não consigo gerar outro',
    'cobrança de taxa que não reconheço no meu CNPJ',
    'execução fiscal com bloqueio da minha conta bancária',
    'desconto de juros e multa para quitar débito atrasado',
  ],
  servidor: [
    'sou professora aposentada e meu benefício veio menor este mês',
    'servidor pede contagem do tempo de serviço para aposentadoria',
    'não recebi o adicional noturno no salário',
    'viúva solicita pensão por morte de policial',
    'pedido de licença prêmio não usada antes de aposentar',
    'candidato aprovado em concurso quer saber da nomeação',
    'revisão do cálculo do décimo terceiro e das férias',
    'gratificação cortada do contracheque sem aviso',
    'servidora pede redução de jornada para cuidar do filho',
    'processo disciplinar contra funcionário por faltas',
    'promoção na carreira atrasada desde o ano passado',
    'desconto de previdência acima do correto no pagamento',
  ],
  cidade: [
    'buraco enorme na rua da minha casa causou acidente',
    'poste caiu e a rua está sem luz há uma semana',
    'obra do vizinho abriu rachaduras na minha parede',
    'esgoto a céu aberto perto da escola do bairro',
    'ponte interditada deixa moradores isolados quando chove',
    'terreno abandonado acumula lixo e mosquito',
    'desapropriação da minha casa para construir uma estrada',
    'calçada quebrada impede passagem de cadeirante',
    'encosta com risco de deslizamento atrás das casas',
    'árvore grande ameaça cair em cima da rede elétrica',
    'construção irregular em área de preservação ambiental',
    'falta de água na comunidade desde domingo',
  ],
  contratos: [
    'empresa venceu a licitação e ainda não assinou o contrato',
    'fornecedor atrasou a entrega dos computadores comprados',
    'pedido de reajuste do contrato de limpeza por aumento de custos',
    'análise do edital de pregão para compra de material de escritório',
    'prorrogação do prazo de vigência do contrato de vigilância',
    'empresa questiona a desclassificação da proposta no pregão',
    'aplicar multa à contratada por serviço não executado',
    'dispensa de licitação para compra emergencial',
    'nota fiscal do fornecedor não foi paga pelo órgão',
    'termo aditivo para incluir novos serviços no contrato',
    'rescisão do contrato por descumprimento da empresa terceirizada',
    'pesquisa de preços com três fornecedores para a compra',
  ],
};

const COMUNS = new Set(
  ('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela para pra com sem e ou que se ja nao sim ' +
    'eu meu minha meus minhas seu sua ele ela esta este esse essa isso foi ser sao tem ter ha mais muito quando desde antes ' +
    'preciso quero solicito pedido pede requer sobre ao aos ate como mas estou sou esta estao me lhe nem so ainda depois ' +
    'bom boa dia tarde noite ola oi gostaria favor obrigado porque qual quais onde ano mes semana novo nova outro outra').split(' '),
);

const limpa = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Raiz simples: junta "aposentada" e "aposentadoria", "contrato" e "contratos".
const raiz = (p: string) => (p.length > 6 ? p.slice(0, 6) : p.replace(/(oes|ais|s)$/, ''));

export function palavras(texto: string): Palavra[] {
  return [...texto.matchAll(/[\p{L}\d]+/gu)]
    .map((m) => ({ original: m[0], base: limpa(m[0]) }))
    .filter((p) => p.base.length > 2 && !COMUNS.has(p.base))
    .map((p) => ({ ...p, raiz: raiz(p.base) }));
}

export function treina(exemplos: Exemplos = EXEMPLOS): Modelo {
  const modelo: Modelo = { classes: {} as Modelo['classes'], vocabulario: new Set() };
  for (const [classe, textos] of Object.entries(exemplos) as [Assunto, string[]][]) {
    const contagem: Record<string, number> = {};
    let total = 0;
    for (const t of textos) for (const p of palavras(t)) {
      contagem[p.raiz] = (contagem[p.raiz] || 0) + 1;
      total += 1;
      modelo.vocabulario.add(p.raiz);
    }
    modelo.classes[classe] = { contagem, total };
  }
  return modelo;
}

const ALFA = 0.35;
const LIMITE = 0.7;
const chance = (m: Modelo, c: Assunto, r: string) =>
  ((m.classes[c].contagem[r] || 0) + ALFA) / (m.classes[c].total + ALFA * m.vocabulario.size);

export function classifica(texto: string, modelo: Modelo): Resultado | null {
  const vistas = new Map<string, Palavra>();
  for (const p of palavras(texto)) if (modelo.vocabulario.has(p.raiz) && !vistas.has(p.raiz)) vistas.set(p.raiz, p);
  if (!vistas.size) return null;
  const ids = Object.keys(modelo.classes) as Assunto[];
  const pontos = ids.map((c) => [...vistas.keys()].reduce((s, r) => s + Math.log(chance(modelo, c, r)), 0));
  const maior = Math.max(...pontos);
  const exp = pontos.map((p) => Math.exp(p - maior));
  const soma = exp.reduce((a, b) => a + b, 0);
  const ordem = ids.map((id, i) => ({ id, p: exp[i] / soma })).sort((a, b) => b.p - a.p);
  const [primeiro, segundo] = ordem;
  const pistas = [...vistas.values()]
    .map((p) => ({ palavra: p.original, raiz: p.raiz, peso: Math.log(chance(modelo, primeiro.id, p.raiz) / chance(modelo, segundo.id, p.raiz)) }))
    .filter((p) => p.peso > 0.3)
    .sort((a, b) => b.peso - a.peso)
    .slice(0, 6);
  return { ordem, pistas, duvida: primeiro.p < LIMITE };
}

export { EXEMPLOS };
