// Crime e consequência: o que o jogador fez vira uma ficha, a polícia age pelo que é crime,
// e o caminho até a sentença segue os passos de verdade (simplificados para o jogo):
// prisão em flagrante, direitos do preso, audiência de custódia, denúncia do Ministério Público,
// sentença pelas provas. Prejuízo a alguém é outra conta: quem cobra depende de quem é o dono
// (o Estado cobra pela PGE, a Prefeitura pela PGM, o particular por conta própria).
// O crime nunca dá prêmio: não rende dinheiro, pontos nem item.
//
// Só lógica, sem desenho: roda igual no jogo, nos testes e no executável de PC.

export type TipoInfracao = 'roubo_veiculo' | 'furto_veiculo' | 'lesao_transito' | 'fuga_local' | 'vias_de_fato';

export const INFRACOES: Record<TipoInfracao, { nome: string; lei: string; gravidade: number; violencia: boolean; contravencao?: boolean }> = {
  roubo_veiculo: { nome: 'roubo de veículo', lei: 'art. 157 do Código Penal', gravidade: 3, violencia: true },
  furto_veiculo: { nome: 'furto de veículo', lei: 'art. 155 do Código Penal', gravidade: 2, violencia: false },
  lesao_transito: { nome: 'lesão corporal no trânsito', lei: 'art. 303 do Código de Trânsito', gravidade: 2, violencia: false },
  fuga_local: { nome: 'fugir do local do acidente', lei: 'art. 305 do Código de Trânsito', gravidade: 1, violencia: false },
  // contravenção, não crime: não cabe prisão preventiva (CPP, art. 313)
  vias_de_fato: { nome: 'vias de fato (empurrar e derrubar alguém)', lei: 'art. 21 da Lei das Contravenções Penais', gravidade: 1, violencia: false, contravencao: true },
};

export interface Infracao { tipo: TipoInfracao; quando: number; x: number; z: number; testemunhas: number }

/** quem é dono do que foi danificado, e quem cobra */
export type Dono = 'estado' | 'municipio' | 'particular';
export const COBRA: Record<Dono, { quem: string; como: string }> = {
  estado: { quem: 'o Estado, pela Procuradoria Geral do Estado (PGE)', como: 'A PGE representa o Estado e cobra quem causou prejuízo ao patrimônio estadual. Se ninguém paga, a dívida vai para a dívida ativa e pode ser cobrada na Justiça.' },
  municipio: { quem: 'a Prefeitura, pela Procuradoria Geral do Município (PGM)', como: 'Banco de praça e poste são da Prefeitura. Quem cobra o conserto é a procuradoria do município, não a do Estado.' },
  particular: { quem: 'o dono, por conta própria', como: 'Bem de particular (carro, banca, barraca) é cobrado pelo próprio dono, que pode pedir na Justiça.' },
};

export interface Divida { id: string; dono: Dono; oque: string; valor: number; parcelas?: { total: number; pagas: number } }

export interface Estado { infracoes: Infracao[]; dividas: Divida[]; antecedentes: number }

export class Ficha {
  infracoes: Infracao[] = [];
  dividas: Divida[] = [];
  antecedentes = 0;
  private seq = 0;

  /** registra um crime; devolve o nível de atenção da polícia (0 a 3) */
  registrar(i: Infracao) { this.infracoes.push(i); return this.nivel(); }

  /** quanto a polícia procura: pela infração mais grave em aberto, mais um se fugiu do local */
  nivel() {
    let n = 0;
    for (const i of this.infracoes) n = Math.max(n, INFRACOES[i.tipo].gravidade);
    if (n && this.infracoes.some((i) => i.tipo === 'fuga_local')) n = Math.min(3, n + 1);
    return n;
  }

  /** prejuízo: vai para a conta de quem é o dono (não é crime se foi sem querer, mas tem que pagar) */
  danificar(dono: Dono, oque: string, valor: number) {
    const v = Math.round(valor / 10) * 10;
    if (v <= 0) return null;
    const d: Divida = { id: `d${++this.seq}`, dono, oque, valor: v };
    this.dividas.push(d);
    return d;
  }

  total(dono?: Dono) { return this.dividas.filter((d) => !dono || d.dono === dono).reduce((s, d) => s + d.valor * (d.parcelas ? 1 - d.parcelas.pagas / d.parcelas.total : 1), 0); }

  /** acordo: parcela tudo o que deve a um dono (a PGE e a PGM fazem acordo para quem quer pagar) */
  parcelar(dono: Dono, vezes = 6) { for (const d of this.dividas) if (d.dono === dono && !d.parcelas) d.parcelas = { total: vezes, pagas: 0 }; }

  /**
   * virou o dia: paga uma parcela de cada acordo; quem não fez acordo vê a dívida crescer (juros e multa).
   * `pagar` tira a parcela do bolso; sem dinheiro a parcela atrasa e a dívida cresce como sem acordo.
   */
  virarDia(pagar: (valor: number, oque: string) => boolean = () => true) {
    for (const d of this.dividas) {
      if (d.parcelas && pagar(Math.round(d.valor / d.parcelas.total), `parcela: ${d.oque}`)) d.parcelas.pagas = Math.min(d.parcelas.total, d.parcelas.pagas + 1);
      else d.valor = Math.round(d.valor * 1.02);
    }
    this.dividas = this.dividas.filter((d) => !d.parcelas || d.parcelas.pagas < d.parcelas.total);
  }

  /** paga à vista o que der com `dinheiro`, das dívidas mais antigas para as mais novas; devolve quanto pagou */
  pagar(dinheiro: number, dono?: Dono): number {
    let resta = Math.floor(dinheiro), pago = 0;
    for (const d of this.dividas) {
      if (resta <= 0) break;
      if (dono && d.dono !== dono) continue;
      const falta = Math.round(d.valor * (d.parcelas ? 1 - d.parcelas.pagas / d.parcelas.total : 1));
      const v = Math.min(falta, resta);
      resta -= v; pago += v;
      if (v >= falta) d.valor = 0;
      else if (d.parcelas) d.valor = Math.round((falta - v) * d.parcelas.total / (d.parcelas.total - d.parcelas.pagas));
      else d.valor -= v;
    }
    this.dividas = this.dividas.filter((d) => d.valor > 0);
    return pago;
  }

  salvar(): Estado { return { infracoes: this.infracoes, dividas: this.dividas, antecedentes: this.antecedentes }; }
  static carregar(e: Partial<Estado> | null): Ficha {
    const f = new Ficha();
    if (e) { f.infracoes = e.infracoes ?? []; f.dividas = e.dividas ?? []; f.antecedentes = e.antecedentes ?? 0; f.seq = f.dividas.length; }
    return f;
  }
}

export type Resultado = 'prisao' | 'pena_alternativa' | 'absolvicao';

export interface Etapa { id: string; titulo: string; texto: string; opcoes: { id: string; rotulo: string }[] }

const lista = (ns: string[]) => (ns.length > 1 ? `${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}` : ns[0] ?? '');

/**
 * O caminho depois da prisão, uma etapa de cada vez. As escolhas do jogador mudam as provas
 * (falar sem defensor pode virar prova; ficar calado não pode ser usado contra), e a sentença
 * sai do que ficou provado.
 */
export class Processo {
  readonly ficha: Ficha;
  readonly flagrante: boolean;
  private passo = 0;
  private falouSemDefensor = false;
  resultado: Resultado | null = null;

  constructor(ficha: Ficha, flagrante: boolean) { this.ficha = ficha; this.flagrante = flagrante; }

  get crimes() { return [...new Set(this.ficha.infracoes.map((i) => i.tipo))]; }
  get provas() {
    const testemunhas = Math.max(0, ...this.ficha.infracoes.map((i) => i.testemunhas));
    return (this.flagrante ? 2 : 0) + (testemunhas >= 2 ? 1 : 0) + (this.falouSemDefensor ? 1 : 0);
  }

  etapa(): Etapa | null {
    const nomes = this.crimes.map((c) => `${INFRACOES[c].nome} (${INFRACOES[c].lei})`);
    switch (this.passo) {
      case 0: return {
        id: 'prisao', titulo: this.flagrante ? 'Preso em flagrante' : 'Você se entregou',
        texto: `A polícia leva você por ${lista(nomes)}. Você tem o direito de ficar calado e de ter um advogado; se não puder pagar, a Defensoria Pública defende você de graça (Constituição, art. 5º).`,
        opcoes: [{ id: 'calado', rotulo: 'Ficar calado' }, { id: 'defensor', rotulo: 'Pedir um defensor' }, { id: 'falar', rotulo: 'Contar sua versão agora' }],
      };
      case 1: {
        const preventiva = this.crimes.some((c) => INFRACOES[c].violencia) || (this.crimes.includes('fuga_local') && this.ficha.antecedentes > 0);
        return {
          id: 'custodia', titulo: 'Audiência de custódia',
          texto: `Em até 24 horas você vai a um juiz, que confere se a prisão foi legal e se você foi bem tratado. ${preventiva ? 'Como houve violência, o juiz manda você esperar o processo preso (prisão preventiva).' : 'O juiz deixa você responder em liberdade, com regras: não sair da cidade e aparecer quando chamarem.'}`,
          opcoes: [{ id: 'seguir', rotulo: 'Continuar' }],
        };
      }
      case 2: {
        const denuncia = this.provas >= 2;
        return {
          id: 'denuncia', titulo: denuncia ? 'Denúncia do Ministério Público' : 'Arquivamento',
          texto: denuncia
            ? `Quem acusa é o Ministério Público, não a polícia nem a PGE. Com ${this.flagrante ? 'o flagrante' : 'as provas'}${this.ficha.infracoes.some((i) => i.testemunhas >= 2) ? ' e as testemunhas' : ''}${this.falouSemDefensor ? ' e o que você disse sem defensor' : ''}, o promotor oferece a denúncia e o processo começa.`
            : 'Sem provas suficientes, o Ministério Público pede o arquivamento. Na dúvida, ninguém é condenado.',
          opcoes: [{ id: 'seguir', rotulo: 'Continuar' }],
        };
      }
      case 3: return { id: 'sentenca', titulo: 'Sentença', texto: this.textoSentenca(), opcoes: [{ id: 'seguir', rotulo: 'Continuar' }] };
      case 4: {
        if (!this.ficha.dividas.length) return null;
        const porDono = (['estado', 'municipio', 'particular'] as Dono[]).filter((d) => this.ficha.total(d) > 0);
        return {
          id: 'prejuizo', titulo: 'E o prejuízo?',
          texto: `O processo criminal não apaga o prejuízo: é outra conta. ${porDono.map((d) => `R$ ${this.ficha.total(d).toLocaleString('pt-BR')} para ${COBRA[d].quem}.`).join(' ')} ${COBRA[porDono[0]].como}`,
          opcoes: [{ id: 'acordo', rotulo: 'Fazer acordo e parcelar' }, { id: 'depois', rotulo: 'Deixar para depois' }],
        };
      }
      default: return null;
    }
  }

  private decidir(): Resultado {
    if (this.provas < 2) return 'absolvicao';
    if (this.crimes.some((c) => INFRACOES[c].violencia)) return 'prisao';
    return 'pena_alternativa';
  }

  private textoSentenca() {
    const r = this.resultado ?? (this.resultado = this.decidir());
    if (r === 'absolvicao') return 'O juiz absolve por falta de provas. Ficar calado não pesou contra você: o silêncio não pode ser usado como confissão.';
    if (r === 'prisao') return 'Condenado por roubo, crime com violência ou grave ameaça. A pena é de prisão (de 4 a 10 anos pela lei) e não pode ser trocada por serviço à comunidade.';
    if (this.crimes.includes('furto_veiculo')) return 'Condenado por furto. Sem violência e com pena de até 4 anos, o juiz troca a prisão por prestação de serviço à comunidade (Código Penal, art. 44). Você vai limpar a praça.';
    return 'Condenado, mas como não houve violência e a pena é baixa, o juiz troca a prisão por prestação de serviço à comunidade (Código Penal, art. 44). Você vai limpar a praça.';
  }

  /** responde a etapa atual; devolve a próxima (null quando acabou) */
  escolher(opcao: string): Etapa | null {
    const e = this.etapa();
    if (!e) return null;
    if (e.id === 'prisao' && opcao === 'falar') this.falouSemDefensor = true;
    if (e.id === 'prejuizo') { if (opcao === 'acordo') for (const d of ['estado', 'municipio', 'particular'] as Dono[]) this.ficha.parcelar(d); }
    if (e.id === 'sentenca') {
      this.ficha.infracoes = [];
      if (this.resultado !== 'absolvicao') this.ficha.antecedentes++;
    }
    if (e.id === 'denuncia' && this.provas < 2) { this.resultado = 'absolvicao'; this.ficha.infracoes = []; this.passo = 4; return this.etapa(); }
    this.passo++;
    return this.etapa();
  }
}
