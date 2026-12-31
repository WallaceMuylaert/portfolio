// Textos curtos sobre os lugares históricos da Praça XV. Quando o jogador chega perto,
// aparece um cartão e o lugar entra no "caderno de história" (salvo no aparelho).
export const HISTORIA: Record<string, { titulo: string; texto: string }> = {
  'Paço Imperial': {
    titulo: 'Paço Imperial',
    texto: 'Construído em 1743 como Casa dos Governadores. Com a chegada da corte portuguesa em 1808, virou residência de Dom João VI. Foi aqui que a Princesa Isabel assinou a Lei Áurea, em 13 de maio de 1888. Hoje é um centro cultural.',
  },
  'Arco do Teles': {
    titulo: 'Arco do Teles',
    texto: 'Passagem do século XVIII sob o antigo casarão da família Teles de Menezes. Liga a praça à Travessa do Comércio, uma das ruas mais antigas do Centro, cheia de sobrados coloniais.',
  },
  'Chafariz do Mestre Valentim': {
    titulo: 'Chafariz do Mestre Valentim',
    texto: 'Feito em 1789 por Valentim da Fonseca e Silva, o Mestre Valentim. Abastecia de água a população e os navios. Na época ficava na beira do mar: aterros posteriores afastaram a baía.',
  },
  'Antiga Sé': {
    titulo: 'Igreja do Carmo da Antiga Sé',
    texto: 'Foi a catedral do Rio de 1808 a 1976. Nela foram coroados os dois imperadores do Brasil: Dom Pedro I, em 1822, e Dom Pedro II, em 1841.',
  },
  'Convento do Carmo': {
    titulo: 'Convento do Carmo',
    texto: 'Antigo convento dos frades carmelitas, ao lado da igreja. Depois da chegada da corte, em 1808, parte dele abrigou a rainha Dona Maria I.',
  },
  'Palácio Tiradentes': {
    titulo: 'Palácio Tiradentes',
    texto: 'Inaugurado em 1926 no lugar da antiga cadeia onde Tiradentes ficou preso antes de ser executado. Foi sede da Câmara dos Deputados até 1960 e depois da Assembleia Legislativa do Rio.',
  },
  'Estação das Barcas': {
    titulo: 'Estação das Barcas',
    texto: 'Daqui saem as barcas que atravessam a Baía de Guanabara até Niterói, um transporte que existe desde o século XIX. Todo dia milhares de pessoas passam por aqui.',
  },
  'Procuradoria Geral do Estado': {
    titulo: 'Procuradoria Geral do Estado',
    texto: 'A PGE-RJ defende o Estado do Rio na Justiça e orienta a administração pública. Ocupa prédios históricos na região do Carmo.',
  },
  'Praça XV': {
    titulo: 'Praça XV de Novembro',
    texto: 'Chamava-se Largo do Paço. O nome atual lembra o 15 de novembro de 1889, dia da Proclamação da República. Foi o centro político do Brasil Colônia e do Império.',
  },
};

const CHAVE = 'praca-viva:caderno';

export function caderno(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(CHAVE) ?? '[]')); } catch { return new Set(); }
}

export function anotar(nome: string): boolean {
  const c = caderno();
  if (c.has(nome)) return false;
  c.add(nome);
  try { localStorage.setItem(CHAVE, JSON.stringify([...c])); } catch { /* modo privado */ }
  return true;
}
