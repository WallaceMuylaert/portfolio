// Regras do placar do Pig Head, sem React e sem navegador: só estado entra e estado sai.
// Cada ação devolve um estado novo (nada é alterado no lugar), o que deixa o desfazer trivial
// e permite testar tudo com node --test (tests/porco.test.mjs).

export const META = 100;
export const MAX_JOGADORES = 12; // também barra quem tentar encher a sala ao vivo de nomes
const LIMITE_HISTORICO = 60; // jogadas que dá para desfazer; o resto sai do começo da pilha

// id: o aparelho de quem entrou pela sala ao vivo, para o celular dele saber qual jogador é.
export interface Jogador { nome: string; total: number; id?: string }

export interface Fim {
  vencedor: string;
  pontos: number;
  acumulado: number; // o que ele tinha antes da rodada da vitória
  rodada: number;
  porWO: boolean;
  indice: number; // posição do vencedor na lista: quem compara é o índice, porque dois podem ter o mesmo nome
}

// O que dá para desfazer: tudo, menos o próprio histórico.
type Foto = Omit<Estado, 'historico'>;

export interface Estado {
  tela: 'preparo' | 'jogo';
  jogadores: Jogador[];
  vez: number;
  rodada: number;
  ativo: boolean;
  fim: Fim | null;
  historico: Foto[];
}

export type Acao =
  | { tipo: 'adicionar'; nome: string; id?: string } // com id: quem entrou pela sala; se já estava, só troca o nome
  | { tipo: 'renomear'; indice: number; nome: string }
  | { tipo: 'retirar'; indice: number }
  | { tipo: 'iniciar' }
  | { tipo: 'somar'; pontos: number }
  | { tipo: 'parar' }
  | { tipo: 'pigOut' } // zera só a rodada e passa a vez
  | { tipo: 'makinBacon' } // zera o total de quem está jogando e passa a vez
  | { tipo: 'wo' } // quem está na vez sai da partida
  | { tipo: 'zerarTudo' }
  | { tipo: 'novaRodada' } // mesmos jogadores, pontos zerados
  | { tipo: 'maisJogadores' } // depois de um WO que deixou um só: volta ao preparo com ele
  | { tipo: 'novoJogo' }
  | { tipo: 'desfazer' };

export const inicial = (): Estado => ({ tela: 'preparo', jogadores: [], vez: 0, rodada: 0, ativo: false, fim: null, historico: [] });

export const podeIniciar = (e: Estado) => e.jogadores.length >= 2;
export const daVez = (e: Estado): Jogador | undefined => e.jogadores[e.vez];
export const possivel = (e: Estado) => (daVez(e)?.total ?? 0) + e.rodada;

const limpa = (nome: string) => nome.trim().replace(/\s+/g, ' ').slice(0, 24);
const foto = ({ historico: _, ...resto }: Estado): Foto => resto;
const guarda = (e: Estado): Estado => ({ ...e, historico: [...e.historico, foto(e)].slice(-LIMITE_HISTORICO) });
const proximo = (e: Estado): Estado => ({ ...e, vez: (e.vez + 1) % e.jogadores.length, rodada: 0 });
const comTotal = (e: Estado, indice: number, total: number) => e.jogadores.map((j, i) => (i === indice ? { ...j, total } : j));
const zerados = (e: Estado) => e.jogadores.map((j) => ({ ...j, total: 0 }));

function vitoria(e: Estado, acumulado: number): Estado {
  const j = daVez(e)!;
  // A rodada já entrou no total: ela fica registrada no fim, e o placar volta a mostrar 0 na rodada.
  return { ...e, rodada: 0, ativo: false, fim: { vencedor: j.nome, pontos: j.total, acumulado, rodada: e.rodada, porWO: false, indice: e.vez } };
}

export function joga(e: Estado, a: Acao): Estado {
  switch (a.tipo) {
    case 'adicionar': {
      const nome = limpa(a.nome);
      if (!nome) return e;
      const ja = a.id ? e.jogadores.findIndex((j) => j.id === a.id) : -1;
      if (ja >= 0) return joga(e, { tipo: 'renomear', indice: ja, nome });
      if (e.tela !== 'preparo' || e.jogadores.length >= MAX_JOGADORES) return e; // no meio da partida, quem chega só assiste
      return { ...e, jogadores: [...e.jogadores, a.id ? { nome, total: 0, id: a.id } : { nome, total: 0 }] };
    }
    case 'renomear': {
      const nome = limpa(a.nome);
      if (!nome || !e.jogadores[a.indice]) return e;
      return { ...e, jogadores: e.jogadores.map((j, i) => (i === a.indice ? { ...j, nome } : j)) };
    }
    case 'retirar':
      return e.jogadores[a.indice] ? { ...e, jogadores: e.jogadores.filter((_, i) => i !== a.indice) } : e;
    case 'iniciar':
      if (!podeIniciar(e)) return e;
      return { ...e, tela: 'jogo', ativo: true, fim: null, vez: Math.min(e.vez, e.jogadores.length - 1) };

    case 'somar': {
      if (!e.ativo || !daVez(e) || !Number.isInteger(a.pontos) || a.pontos <= 0) return e;
      const s = guarda(e);
      const rodada = s.rodada + a.pontos;
      const acumulado = daVez(s)!.total;
      // Chegou a 100 no meio da rodada: já venceu, nem precisa parar.
      if (acumulado + rodada >= META) return vitoria({ ...s, rodada, jogadores: comTotal(s, s.vez, acumulado + rodada) }, acumulado);
      return { ...s, rodada };
    }
    case 'parar': {
      if (!e.ativo || !daVez(e)) return e;
      const s = guarda(e);
      const acumulado = daVez(s)!.total;
      const com = { ...s, jogadores: comTotal(s, s.vez, acumulado + s.rodada) };
      return acumulado + s.rodada >= META ? vitoria(com, acumulado) : proximo(com);
    }
    case 'pigOut':
      return e.ativo && daVez(e) ? proximo(guarda(e)) : e;
    case 'makinBacon': {
      if (!e.ativo || !daVez(e)) return e;
      const s = guarda(e);
      return proximo({ ...s, jogadores: comTotal(s, s.vez, 0) });
    }
    case 'wo': {
      if (!e.ativo || e.jogadores.length === 0) return e;
      const s = guarda(e);
      const jogadores = s.jogadores.filter((_, i) => i !== s.vez);
      if (jogadores.length === 0) return { ...s, jogadores, vez: 0, rodada: 0, ativo: false };
      if (jogadores.length === 1) {
        const [v] = jogadores;
        return { ...s, jogadores, vez: 0, rodada: 0, ativo: false, fim: { vencedor: v.nome, pontos: v.total, acumulado: v.total, rodada: 0, porWO: true, indice: 0 } };
      }
      return { ...s, jogadores, vez: s.vez >= jogadores.length ? 0 : s.vez, rodada: 0 };
    }
    case 'zerarTudo':
      if (e.tela !== 'jogo' || !podeIniciar(e)) return e;
      return { ...guarda(e), jogadores: zerados(e), vez: 0, rodada: 0, ativo: true, fim: null };
    case 'novaRodada':
      return { ...e, jogadores: zerados(e), vez: 0, rodada: 0, ativo: e.jogadores.length >= 2, fim: null, historico: [] };
    case 'maisJogadores':
      return { ...e, tela: 'preparo', jogadores: zerados(e), vez: 0, rodada: 0, ativo: false, fim: null, historico: [] };
    case 'novoJogo':
      return inicial();
    case 'desfazer': {
      const anterior = e.historico.at(-1);
      return anterior ? { ...anterior, historico: e.historico.slice(0, -1) } : e;
    }
  }
}

// Guardar no aparelho: versão no formato, para poder mudar o estado no futuro sem perder partidas.
const VERSAO = 1;

export function salva(e: Estado): string {
  return JSON.stringify({ v: VERSAO, ...foto(e), historico: e.historico.slice(-20) });
}

// Confere uma foto do estado vinda do aparelho: qualquer coisa fora do formato é descartada.
function fotoValida(d: unknown): Foto | null {
  if (!d || typeof d !== 'object') return null;
  const x = d as Record<string, unknown>;
  const ok = (j: unknown): j is Jogador => !!j && typeof (j as Jogador).nome === 'string' && Number.isFinite((j as Jogador).total) && ['string', 'undefined'].includes(typeof (j as Jogador).id);
  if (!Array.isArray(x.jogadores) || !x.jogadores.every(ok)) return null;
  const jogadores = x.jogadores.map((j: Jogador) => (j.id ? { nome: j.nome, total: j.total, id: j.id } : { nome: j.nome, total: j.total }));
  const f = x.fim as Fim | null;
  return {
    tela: x.tela === 'jogo' && jogadores.length > 0 ? 'jogo' : 'preparo',
    jogadores,
    vez: Number.isInteger(x.vez) && (x.vez as number) >= 0 && (x.vez as number) < jogadores.length ? (x.vez as number) : 0,
    rodada: Number.isFinite(x.rodada) && (x.rodada as number) >= 0 ? (x.rodada as number) : 0,
    ativo: x.ativo === true && jogadores.length > 0,
    fim: f && typeof f.vencedor === 'string' && Number.isFinite(f.pontos) ? { ...f, indice: Number.isInteger(f.indice) ? f.indice : jogadores.findIndex((j) => j.nome === f.vencedor) } : null,
  };
}

export function carrega(texto: string | null): Estado {
  if (!texto) return inicial();
  try {
    const d = JSON.parse(texto);
    if (d?.v !== VERSAO) return inicial();
    const atual = fotoValida(d);
    if (!atual) return inicial();
    // O histórico só vale inteiro: uma foto estragada derrubaria o jogo no próximo Desfazer.
    const fotos = Array.isArray(d.historico) ? d.historico.map(fotoValida) : [];
    return { ...atual, historico: fotos.every(Boolean) ? (fotos as Foto[]) : [] };
  } catch {
    return inicial();
  }
}

// Pontos de cada posição. "duplo" é quando os dois porquinhos caem na mesma posição.
// "desenho" diz como desenhar o botão: um porquinho, ou dois quando a posição pede os dois.
// Trotter e Razorback valem o mesmo, mas ficam separados para o aviso dizer qual foi.
export interface Posicao { id: string; nome: string; pontos: number; duplo?: boolean; desenho: Pose[] }
export const POSICOES: Posicao[] = [
  { id: 'sider', nome: 'Sider', pontos: 1, desenho: ['ladoPinta', 'ladoPinta'] },
  { id: 'trotter', nome: 'Trotter', pontos: 5, desenho: ['trotter'] },
  { id: 'razorback', nome: 'Razorback', pontos: 5, desenho: ['razorback'] },
  { id: 'snouter', nome: 'Snouter', pontos: 10, desenho: ['snouter'] },
  { id: 'jowler', nome: 'Leaning Jowler', pontos: 15, desenho: ['jowler'] },
  { id: 'trotter', nome: 'Duplo Trotter', pontos: 20, duplo: true, desenho: ['trotter', 'trotter'] },
  { id: 'razorback', nome: 'Duplo Razorback', pontos: 20, duplo: true, desenho: ['razorback', 'razorback'] },
  { id: 'snouter', nome: 'Duplo Snouter', pontos: 40, duplo: true, desenho: ['snouter', 'snouter'] },
  { id: 'jowler', nome: 'Duplo Jowler', pontos: 60, duplo: true, desenho: ['jowler', 'jowler'] },
];

// Como cada porquinho caiu. De lado conta se a pinta ficou para cima ou para baixo.
export type Pose = 'ladoPinta' | 'ladoLiso' | 'trotter' | 'razorback' | 'snouter' | 'jowler';
export const POSES: { id: Pose; nome: string; dica: string; pontos: number }[] = [
  { id: 'ladoPinta', nome: 'De lado, pinta para cima', dica: 'Deitado de lado, com a pinta à vista', pontos: 0 },
  { id: 'ladoLiso', nome: 'De lado, pinta para baixo', dica: 'Deitado de lado, sem ver a pinta', pontos: 0 },
  { id: 'trotter', nome: 'Trotter', dica: 'Em pé, nas quatro patas', pontos: 5 },
  { id: 'razorback', nome: 'Razorback', dica: 'De costas, patas para cima', pontos: 5 },
  { id: 'snouter', nome: 'Snouter', dica: 'Apoiado no focinho e nas patas da frente', pontos: 10 },
  { id: 'jowler', nome: 'Leaning Jowler', dica: 'Apoiado no focinho, na orelha e numa pata', pontos: 15 },
];
const valor = (p: Pose) => POSES.find((x) => x.id === p)!.pontos;
const deLado = (p: Pose) => p === 'ladoPinta' || p === 'ladoLiso';

export type Lance =
  | { tipo: 'pontos'; pontos: number; nome: string }
  | { tipo: 'pigOut'; nome: string }
  | { tipo: 'makinBacon'; nome: string };

// A jogada a partir das duas quedas. "encostados" é quando um porquinho cai tocando o outro.
export function pontua(a: Pose, b: Pose, encostados = false): Lance {
  if (encostados) return { tipo: 'makinBacon', nome: "Makin' Bacon" };
  if (deLado(a) && deLado(b)) return a === b ? { tipo: 'pontos', pontos: 1, nome: 'Sider' } : { tipo: 'pigOut', nome: 'Pig Out' };
  if (deLado(a) || deLado(b)) {
    const outro = deLado(a) ? b : a;
    return { tipo: 'pontos', pontos: valor(outro), nome: POSES.find((x) => x.id === outro)!.nome };
  }
  if (a === b) return { tipo: 'pontos', pontos: valor(a) * 4, nome: `Duplo ${POSES.find((x) => x.id === a)!.nome}` };
  return { tipo: 'pontos', pontos: valor(a) + valor(b), nome: 'Combinação' };
}

// Transforma o lance na ação do placar.
export const acaoDoLance = (l: Lance): Acao => (l.tipo === 'pontos' ? { tipo: 'somar', pontos: l.pontos } : { tipo: l.tipo });
