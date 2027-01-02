// Interações com o mundo, guiadas por dados: cada tipo de lugar do mapa (banco, quiosque...)
// diz o que dá para fazer nele, onde a pessoa fica (as "vagas") e qual animação usa.
// O jogador e as pessoas da rua usam o mesmo cadastro: se alguém está sentado no banco, o
// jogador não senta por cima, e vice-versa. Para um objeto novo no mapa, basta um tipo novo aqui.
import type { Lugar, TipoLugar } from '../mundo/tipos.ts';

/** onde a pessoa fica para interagir, virada para onde */
export interface Vaga { x: number; z: number; rumo: number }

export interface TipoInteracao {
  /** quanto custa para o jogador (as pessoas da rua pagam do bolso delas, fora do jogo) */
  preco?: number;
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
  /** quantas pessoas usam ao mesmo tempo (padrão: uma por vaga) */
  capacidade?: number;
  /** as pessoas da rua também usam (quem passa perto pode parar) */
  pessoas?: boolean;
  /** cartão que aparece para o jogador ao usar (título e texto), para o lado educativo */
  cartao?: (l: Lugar) => { titulo: string; texto: string } | null;
}

/** vagas em volta de um objeto da arte (orelhão, banca): uma de cada lado, viradas para ele */
const emVolta = (folga: number) => (l: Lugar): Vaga[] => {
  const [mx, mz] = l.meio ?? [0.3, 0.3];
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([ax, az]) => {
    const x = l.x + ax * (mx + folga), z = l.z + az * (mz + folga);
    return { x, z, rumo: Math.atan2(l.x - x, l.z - z) };
  });
};

/** o banco fica de costas para o lado de fora: a pessoa senta 30 cm à frente do centro, olhando para o meio */
const vagaBanco = (l: Lugar): Vaga[] => {
  const rumo = Math.atan2(-l.x, -l.z);
  return [{ x: l.x + Math.sin(rumo) * 0.3, z: l.z + Math.cos(rumo) * 0.3, rumo }];
};

export const TIPOS: Partial<Record<TipoLugar, TipoInteracao>> = {
  banco: { verbo: 'Sentar', raio: 1.6, anim: 'sentado', entrar: 'sentar', sair: 'levantar_banco', vagas: vagaBanco },
  comida: {
    verbo: 'Comprar um lanche', preco: 8, raio: 2.2, anim: 'comer', duracao: 5,
    falas: ['Um pastel e um caldo de cana, por favor!', 'Me vê um mate com limão?', 'Tem biscoito de polvilho?'],
    // no balcão, na frente do quiosque
    vagas: (l) => [{ x: l.x, z: l.z + 2.1, rumo: Math.PI }],
  },
  mirante: {
    verbo: 'Olhar a baía', raio: 1.8, anim: 'olhar', pessoas: true,
    vagas: (l) => [{ x: l.x, z: l.z, rumo: l.rumo ?? 0 }],
    cartao: () => ({ titulo: 'Baía de Guanabara', texto: 'Daqui saem as barcas para Niterói, do outro lado da baía. Antes das pontes e dos túneis, o barco era o jeito de atravessar.' }),
  },
  orelhao: {
    verbo: 'Fazer uma ligação', raio: 1.4, anim: 'telefone', duracao: 6, capacidade: 1, pessoas: true,
    falas: ['Alô, mãe? Tô na Praça XV, já já chego.', 'Oi! Me espera na estação das barcas?', 'Alô? Caiu... de novo.'],
    vagas: emVolta(0.45),
  },
  lixo: {
    verbo: 'Recolher o lixo', raio: 1.3, anim: 'agachado', duracao: 1.5, capacidade: 1,
    vagas: (l) => [{ x: l.x, z: l.z - 0.5, rumo: 0 }],
  },
  parada: {
    verbo: 'Ver o horário do bonde', raio: 2.4, anim: 'parado', duracao: 4, capacidade: 6,
    // a frente do ponto; o cartão com o próximo bonde vem da agenda (o jogo preenche)
    vagas: (l) => [0, 1, 2, 3, 4, 5].map((i) => ({ x: l.x + (i - 2.5) * 0.8, z: l.z, rumo: 0 })),
  },
  barraca: {
    verbo: 'Ver as antiguidades', raio: 2, anim: 'olhar', duracao: 5, pessoas: true, capacidade: 2,
    falas: ['“Esse rádio ainda funciona, pode testar!”', '“Cartão-postal antigo da praça, olha que bonito.”', '“Disco de vinil, três por dez.”', '“Essa máquina de escrever é do tempo do meu avô.”'],
    vagas: (l) => [-0.7, 0.7].map((o) => {
      const r = l.rumo ?? 0, x = l.x + Math.sin(r) * 1.9 + Math.cos(r) * o, z = l.z + Math.cos(r) * 1.9 - Math.sin(r) * o;
      return { x, z, rumo: r + Math.PI };
    }),
  },
  banca: {
    verbo: 'Ler as manchetes', raio: 1.8, anim: 'olhar', duracao: 5, pessoas: true,
    falas: ['“Feira de antiguidades volta no sábado.”', '“Praça XV recebe mutirão de limpeza.”', '“Consulta pública vai ouvir quem usa a praça.”'],
    vagas: emVolta(0.5),
  },
};

export interface Interagivel { lugar: Lugar; tipo: TipoInteracao; vagas: Vaga[]; ocupante: number[] }

/** quem ocupa uma vaga: o número da pessoa, ou JOGADOR */
export const JOGADOR = -2;

export class Interacoes {
  readonly itens: Interagivel[] = [];
  private porId = new Map<string, Interagivel>();

  private tipos: Partial<Record<TipoLugar, TipoInteracao>>;

  constructor(lugares: Lugar[], tipos = TIPOS) {
    this.tipos = tipos;
    this.adicionar(lugares);
  }

  /** cadastra lugares (os de tipo sem interação são ignorados); serve para objetos que chegam com a arte */
  adicionar(lugares: Lugar[]) {
    for (const l of lugares) {
      const tipo = this.tipos[l.tipo];
      if (!tipo || this.porId.has(l.id)) continue;
      const vagas = tipo.vagas(l);
      const item = { lugar: l, tipo, vagas, ocupante: vagas.map(() => -1) };
      this.itens.push(item);
      this.porId.set(l.id, item);
    }
  }

  /** tira do cadastro os lugares cujo id começa com `prefixo` (o bloco da arte saiu de perto) */
  removerPrefixo(prefixo: string) {
    for (let i = this.itens.length - 1; i >= 0; i--) {
      if (!this.itens[i].lugar.id.startsWith(prefixo)) continue;
      this.porId.delete(this.itens[i].lugar.id);
      this.itens.splice(i, 1);
    }
  }

  private cheio(it: Interagivel) {
    const usando = it.ocupante.filter((o) => o !== -1).length;
    return usando >= (it.tipo.capacidade ?? it.vagas.length);
  }

  /** o item de um lugar (pelo id do lugar), se houver */
  item(id: string) { return this.porId.get(id); }

  /** a vaga livre mais perto de (x, z) dentro do raio do tipo */
  perto(x: number, z: number, filtro?: (it: Interagivel) => boolean, raioExtra = 0): { item: Interagivel; vaga: number } | null {
    let melhor: { item: Interagivel; vaga: number } | null = null, dMin = Infinity;
    for (const item of this.itens) {
      if (Math.abs(item.lugar.x - x) > 6 + raioExtra || Math.abs(item.lugar.z - z) > 6 + raioExtra) continue;
      if ((filtro && !filtro(item)) || this.cheio(item)) continue;
      item.vagas.forEach((v, i) => {
        if (item.ocupante[i] !== -1) return;
        const d = Math.hypot(v.x - x, v.z - z);
        if (d < item.tipo.raio + raioExtra && d < dMin) { dMin = d; melhor = { item, vaga: i }; }
      });
    }
    return melhor;
  }

  /** tem alguma vaga livre neste lugar? */
  livre(id: string) { const it = this.porId.get(id); return !!it && !this.cheio(it) && it.ocupante.some((o) => o === -1); }

  /** ocupa uma vaga (a primeira livre se não disser qual); devolve a vaga ou null */
  ocupar(id: string, quem: number, vaga?: number): Vaga | null {
    const it = this.porId.get(id);
    if (!it) return null;
    const i = vaga ?? it.ocupante.indexOf(-1);
    if (i < 0 || it.ocupante[i] !== -1 || this.cheio(it)) return null;
    it.ocupante[i] = quem;
    return it.vagas[i];
  }

  /** larga qualquer vaga ocupada por `quem` */
  liberar(quem: number) {
    for (const it of this.itens) for (let i = 0; i < it.ocupante.length; i++) if (it.ocupante[i] === quem) it.ocupante[i] = -1;
  }
}
