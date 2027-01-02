// Missões de descoberta: uma pista leva a um lugar histórico; chegando lá, uma pergunta sobre ele;
// acertando ou não, a explicação e a próxima pista. Tudo em dados, para crescer com o mapa.
// Só lógica (o jogo cuida da tela): dá para testar e salvar.

export interface EtapaMissao {
  /** nome do lugar no mapa (igual a `lugares.nome`) */
  lugar: string;
  pista: string;
  pergunta: string;
  opcoes: string[];
  /** índice da resposta certa em `opcoes` */
  certa: number;
  explica: string;
}

export interface Missao { id: string; titulo: string; resumo: string; etapas: EtapaMissao[] }

export const MISSOES: Missao[] = [
  {
    id: 'imperio', titulo: 'Do Império à República', resumo: 'Onde viveram, foram coroados e presos personagens da história do Brasil.',
    etapas: [
      { lugar: 'Paço Imperial', pista: 'Comece pela antiga Casa dos Governadores, que virou casa de Dom João VI.', pergunta: 'O que a Princesa Isabel assinou aqui em 13 de maio de 1888?', opcoes: ['A Lei Áurea', 'A Independência', 'A primeira Constituição'], certa: 0, explica: 'A Lei Áurea acabou com a escravidão no Brasil.' },
      { lugar: 'Antiga Sé', pista: 'Agora vá até a igreja onde os dois imperadores foram coroados.', pergunta: 'Quem foi coroado nesta igreja em 1822?', opcoes: ['Dom Pedro I', 'Dom João VI', 'Tiradentes'], certa: 0, explica: 'Dom Pedro I foi coroado aqui em 1822, e Dom Pedro II em 1841.' },
      { lugar: 'Palácio Tiradentes', pista: 'Siga até o palácio construído onde antes havia uma cadeia.', pergunta: 'Quem ficou preso na cadeia que existia aqui antes do palácio?', opcoes: ['Tiradentes', 'Dom Pedro II', 'Mestre Valentim'], certa: 0, explica: 'Tiradentes, da Inconfidência Mineira, ficou preso na Cadeia Velha antes de ser executado, em 1792.' },
    ],
  },
  {
    id: 'agua', titulo: 'Água, mar e barcas', resumo: 'Como a praça se ligava ao mar, e ainda se liga.',
    etapas: [
      { lugar: 'Chafariz do Mestre Valentim', pista: 'Procure a fonte de pedra feita por Mestre Valentim.', pergunta: 'Para que servia este chafariz?', opcoes: ['Dar água à população e aos navios', 'Enfeitar o palácio', 'Medir a maré'], certa: 0, explica: 'Na época ele ficava na beira do mar. Os aterros afastaram a baía.' },
      { lugar: 'Estação das Barcas', pista: 'Vá até onde as pessoas pegam o barco para atravessar a baía.', pergunta: 'Para que cidade vão as barcas que saem daqui?', opcoes: ['Niterói', 'Petrópolis', 'Angra dos Reis'], certa: 0, explica: 'As barcas atravessam a Baía de Guanabara até Niterói desde o século XIX.' },
      { lugar: 'Arco do Teles', pista: 'Agora ache a passagem em arco sob um casarão antigo.', pergunta: 'O Arco do Teles leva a qual rua antiga?', opcoes: ['Travessa do Comércio', 'Avenida Presidente Vargas', 'Rua da Lapa'], certa: 0, explica: 'A Travessa do Comércio é uma das ruas mais antigas do Centro, cheia de sobrados coloniais.' },
    ],
  },
  {
    id: 'justica', titulo: 'Quem faz o quê', resumo: 'Justiça, governo e corte: quem defende, quem acusa, quem morou aqui.',
    etapas: [
      { lugar: 'Procuradoria Geral do Estado', pista: 'Procure o prédio de quem defende o Estado do Rio na Justiça.', pergunta: 'O que faz a Procuradoria Geral do Estado?', opcoes: ['Defende o Estado na Justiça e orienta o governo', 'Acusa quem comete crime', 'Julga os processos'], certa: 0, explica: 'Quem acusa é o Ministério Público e quem julga é o juiz. A PGE representa o Estado (Constituição, art. 132).' },
      { lugar: 'Convento do Carmo', pista: 'Agora vá ao convento dos frades carmelitas, ao lado da igreja.', pergunta: 'Quem morou em parte deste convento depois que a corte chegou, em 1808?', opcoes: ['A rainha Dona Maria I', 'A Princesa Isabel', 'Tiradentes'], certa: 0, explica: 'A rainha Dona Maria I, mãe de Dom João VI, morou no Convento do Carmo.' },
    ],
  },
];

export interface EstadoMissoes { ativa: { id: string; etapa: number; acertos: number } | null; concluidas: { id: string; acertos: number; total: number }[] }

export class Missoes {
  estado: EstadoMissoes = { ativa: null, concluidas: [] };
  readonly todas: Missao[];

  constructor(todas = MISSOES, salvo?: EstadoMissoes | null) { this.todas = todas; if (salvo) this.estado = salvo; }

  missao(id = this.estado.ativa?.id) { return this.todas.find((m) => m.id === id) ?? null; }
  /** a etapa que falta agora */
  etapa(): EtapaMissao | null { const a = this.estado.ativa; return a ? this.missao(a.id)?.etapas[a.etapa] ?? null : null; }

  comecar(id: string) { if (this.missao(id)) this.estado.ativa = { id, etapa: 0, acertos: 0 }; }
  desistir() { this.estado.ativa = null; }

  /** o jogador chegou a um lugar: é o da etapa? */
  chegou(lugar: string) { const e = this.etapa(); return !!e && e.lugar === lugar; }

  /** responde a pergunta da etapa: devolve se acertou, a explicação e se a missão acabou */
  responder(opcao: number): { certo: boolean; explica: string; fim: boolean } | null {
    const a = this.estado.ativa, e = this.etapa();
    if (!a || !e) return null;
    const certo = opcao === e.certa;
    if (certo) a.acertos++;
    a.etapa++;
    const m = this.missao(a.id)!;
    const fim = a.etapa >= m.etapas.length;
    if (fim) {
      this.estado.concluidas = this.estado.concluidas.filter((c) => c.id !== m.id).concat({ id: m.id, acertos: a.acertos, total: m.etapas.length });
      this.estado.ativa = null;
    }
    return { certo, explica: e.explica, fim };
  }
}
