// Interações com o mundo, guiadas por dados: cada tipo de lugar do mapa (banco, quiosque...)
// diz o que dá para fazer nele, onde a pessoa fica (as "vagas") e qual animação usa.
// O jogador e as pessoas da rua usam o mesmo cadastro: se alguém está sentado no banco, o
// jogador não senta por cima, e vice-versa. Para um objeto novo no mapa, basta um tipo novo aqui.
import type { Lugar, TipoLugar } from '../mundo/tipos.ts';

/** onde a pessoa fica para interagir, virada para onde */
export interface Vaga { x: number; z: number; rumo: number }

export interface TipoInteracao {
  /** o que aparece para o jogador ("Sentar", "Comprar um lanche") */
  verbo: string;
  /** de quantos metros da vaga o convite aparece */
  raio: number;
  /** animação lógica enquanto interage (veja humanos/modelo.ts) */
  anim: string;
  /** animação de entrar e de sair, quando há */
  entrar?: string;
  sair?: string;
  /** segundos até terminar sozinho; sem duração, fica até o jogador se mexer */
  duracao?: number;
  /** fala do jogador ao começar (sorteada) */
  falas?: string[];
  /** onde ficam as vagas deste lugar */
  vagas(l: Lugar): Vaga[];
}

/** o banco fica de costas para o lado de fora: a pessoa senta 30 cm à frente do centro, olhando para o meio */
const vagaBanco = (l: Lugar): Vaga[] => {
  const rumo = Math.atan2(-l.x, -l.z);
  return [{ x: l.x + Math.sin(rumo) * 0.3, z: l.z + Math.cos(rumo) * 0.3, rumo }];
};

export const TIPOS: Partial<Record<TipoLugar, TipoInteracao>> = {
  banco: { verbo: 'Sentar', raio: 1.6, anim: 'sentado', entrar: 'sentar', sair: 'levantar_banco', vagas: vagaBanco },
  comida: {
    verbo: 'Comprar um lanche', raio: 2.2, anim: 'comer', duracao: 5,
    falas: ['Um pastel e um caldo de cana, por favor!', 'Me vê um mate com limão?', 'Tem biscoito de polvilho?'],
    // no balcão, na frente do quiosque
    vagas: (l) => [{ x: l.x, z: l.z + 2.1, rumo: Math.PI }],
  },
};

export interface Interagivel { lugar: Lugar; tipo: TipoInteracao; vagas: Vaga[]; ocupante: number[] }

/** quem ocupa uma vaga: o número da pessoa, ou JOGADOR */
export const JOGADOR = -2;

export class Interacoes {
  readonly itens: Interagivel[] = [];
  private porId = new Map<string, Interagivel>();

  constructor(lugares: Lugar[], tipos = TIPOS) {
    for (const l of lugares) {
      const tipo = tipos[l.tipo];
      if (!tipo) continue;
      const vagas = tipo.vagas(l);
      const item = { lugar: l, tipo, vagas, ocupante: vagas.map(() => -1) };
      this.itens.push(item);
      this.porId.set(l.id, item);
    }
  }

  /** o item de um lugar (pelo id do lugar), se houver */
  item(id: string) { return this.porId.get(id); }

  /** a vaga livre mais perto de (x, z) dentro do raio do tipo */
  perto(x: number, z: number): { item: Interagivel; vaga: number } | null {
    let melhor: { item: Interagivel; vaga: number } | null = null, dMin = Infinity;
    for (const item of this.itens) {
      if (Math.abs(item.lugar.x - x) > 6 || Math.abs(item.lugar.z - z) > 6) continue;
      item.vagas.forEach((v, i) => {
        if (item.ocupante[i] !== -1) return;
        const d = Math.hypot(v.x - x, v.z - z);
        if (d < item.tipo.raio && d < dMin) { dMin = d; melhor = { item, vaga: i }; }
      });
    }
    return melhor;
  }

  /** tem alguma vaga livre neste lugar? */
  livre(id: string) { const it = this.porId.get(id); return !!it && it.ocupante.some((o) => o === -1); }

  /** ocupa uma vaga (a primeira livre se não disser qual); devolve a vaga ou null */
  ocupar(id: string, quem: number, vaga?: number): Vaga | null {
    const it = this.porId.get(id);
    if (!it) return null;
    const i = vaga ?? it.ocupante.indexOf(-1);
    if (i < 0 || it.ocupante[i] !== -1) return null;
    it.ocupante[i] = quem;
    return it.vagas[i];
  }

  /** larga qualquer vaga ocupada por `quem` */
  liberar(quem: number) {
    for (const it of this.itens) for (let i = 0; i < it.ocupante.length; i++) if (it.ocupante[i] === quem) it.ocupante[i] = -1;
  }
}
