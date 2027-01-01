// Carteira de quem joga: o dinheiro do bolso, com extrato. Dinheiro honesto: entra por missões
// do caderno (bolsa de pesquisa) e por ajudar quem caiu (gorjeta de quem foi ajudado); sai no
// lanche, no ambulante e no ônibus. Crime nunca dá dinheiro (veja justica/justica.ts).
// Só números; a tela (main.ts) mostra o saldo e o último movimento.

export interface Movimento { valor: number; motivo: string; t: number }

export const PRECOS = { lanche: 8, ambulante: 5 } as const;
export const GANHOS = { missao: 40, ajudar: 5, acertoMissao: 5 } as const;
const CHAVE = 'pracaViva.carteira';

export class Carteira {
  saldo: number;
  readonly extrato: Movimento[] = [];
  /** chamado a cada movimento (a tela pisca o valor) */
  aoMudar: (m: Movimento) => void = () => {};

  constructor(inicial = 50) { this.saldo = inicial; }

  ganhar(valor: number, motivo: string, t = 0) {
    if (valor <= 0) return;
    this.saldo += valor;
    this.registrar({ valor, motivo, t });
  }

  /** paga se tiver; devolve se pagou */
  pagar(valor: number, motivo: string, t = 0): boolean {
    if (valor <= 0) return true;
    if (this.saldo < valor) return false;
    this.saldo -= valor;
    this.registrar({ valor: -valor, motivo, t });
    return true;
  }

  private registrar(m: Movimento) {
    this.extrato.push(m);
    if (this.extrato.length > 30) this.extrato.shift();
    this.aoMudar(m);
  }

  /** R$ 1.234 */
  static formatar(v: number) { return `R$ ${Math.round(v).toLocaleString('pt-BR')}`; }

  salvar(guardado: { setItem(k: string, v: string): void } | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    try { guardado?.setItem(CHAVE, JSON.stringify({ saldo: this.saldo })); } catch { /* sem armazenamento */ }
  }

  static carregar(guardado: { getItem(k: string): string | null } | null = typeof localStorage !== 'undefined' ? localStorage : null): Carteira {
    try {
      const v = JSON.parse(guardado?.getItem(CHAVE) ?? 'null') as { saldo?: number } | null;
      if (v && Number.isFinite(v.saldo)) return new Carteira(Math.max(0, v.saldo!));
    } catch { /* estragado: começa de novo */ }
    return new Carteira();
  }
}
