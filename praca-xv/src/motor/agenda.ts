// Agenda viva da praça: o que acontece em cada hora e dia da semana, em dados.
// (o relógio do jogo anda 1 minuto por segundo: um dia inteiro dura 24 minutos de jogo)
//
// Cada compromisso diz quando acontece (de tantos em tantos minutos numa faixa de horário,
// ou numa janela de dias e horas) e o jogo reage quando ele começa ou termina:
// a barca chega e desce gente, o bonde entra e sai, a feira de sábado monta as barracas.
// Não depende de desenho nem de física: roda igual no jogo, nos testes e no executável de PC.

/** 0 = domingo ... 6 = sábado */
export interface Tempo { dia: number; hora: number }

export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export interface Compromisso {
  id: string;
  /** o que aparece para o jogador quando começa (vazio: não avisa) */
  aviso?: (t: Tempo) => string;
  /** repete a cada tantos minutos dentro do horário [de, ate) */
  cada?: { minutos: number; de: number; ate: number; dias?: number[] };
  /** fica ativo numa janela: dias da semana e horas [de, ate) */
  janela?: { dias: number[]; de: number; ate: number };
}

export const COMPROMISSOS: Compromisso[] = [
  { id: 'barca', cada: { minutos: 120, de: 6, ate: 23.5 }, aviso: () => 'A barca de Niterói chegou' },
  { id: 'vlt', cada: { minutos: 6, de: 6, ate: 24 } },
  { id: 'feira', janela: { dias: [6], de: 9, ate: 17 }, aviso: () => 'Sábado de feira de antiguidades na praça' },
  { id: 'pico', janela: { dias: [1, 2, 3, 4, 5], de: 7, ate: 9.5 } },
  { id: 'pico_tarde', janela: { dias: [1, 2, 3, 4, 5], de: 17, ate: 19.5 } },
];

const dentro = (h: number, de: number, ate: number) => h >= de && h < ate;

export class Agenda {
  readonly itens: Compromisso[];
  private ativos = new Set<string>();
  private ultimo: Tempo | null = null;
  /** chamado quando algo começa (pulso de algo que repete, ou abertura de uma janela) */
  aoComecar: (c: Compromisso, t: Tempo) => void = () => {};
  aoTerminar: (c: Compromisso, t: Tempo) => void = () => {};

  constructor(itens = COMPROMISSOS) { this.itens = itens; }

  /** está acontecendo agora? (janelas) */
  ativo(id: string) { return this.ativos.has(id); }

  /** minutos até o próximo pulso de algo que repete (Infinity se não tem mais hoje) */
  proximo(id: string, t: Tempo): number {
    const c = this.itens.find((i) => i.id === id)?.cada;
    if (!c || (c.dias && !c.dias.includes(t.dia))) return Infinity;
    const min = t.hora * 60, de = c.de * 60, ate = c.ate * 60;
    if (min >= ate) return Infinity;
    const prox = min < de ? de : de + Math.ceil((min - de) / c.minutos) * c.minutos;
    return prox < ate ? prox - min : Infinity;
  }

  /** avança o relógio; dispara o que começou ou terminou entre a última chamada e agora */
  passo(t: Tempo) {
    const antes = this.ultimo;
    this.ultimo = { ...t };
    for (const c of this.itens) {
      if (c.janela) {
        const agora = c.janela.dias.includes(t.dia) && dentro(t.hora, c.janela.de, c.janela.ate);
        if (agora && !this.ativos.has(c.id)) { this.ativos.add(c.id); this.aoComecar(c, t); }
        else if (!agora && this.ativos.has(c.id)) { this.ativos.delete(c.id); this.aoTerminar(c, t); }
      } else if (c.cada && antes) {
        if (c.cada.dias && !c.cada.dias.includes(t.dia)) continue;
        // pulsos entre o minuto anterior e o atual (no mesmo dia; na virada do dia começa de novo)
        const a = antes.dia === t.dia ? antes.hora * 60 : -1, b = t.hora * 60;
        const de = c.cada.de * 60, ate = c.cada.ate * 60;
        for (let m = de; m < ate; m += c.cada.minutos) if (m > a && m <= b) { this.aoComecar(c, t); break; }
      }
    }
  }
}

/** relógio do jogo: hora do dia e dia da semana, que vira à meia-noite */
export class Relogio {
  dia: number;
  hora: number;
  constructor(dia: number, hora: number) { this.dia = dia; this.hora = hora; }
  /** avança `minutos` do jogo */
  andar(minutos: number) {
    this.hora += minutos / 60;
    while (this.hora >= 24 - 1e-6) { this.hora = Math.max(0, this.hora - 24); this.dia = (this.dia + 1) % 7; }
  }
  get tempo(): Tempo { return { dia: this.dia, hora: this.hora }; }
}
