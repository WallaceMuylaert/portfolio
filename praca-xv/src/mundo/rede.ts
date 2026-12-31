// Rede viária dos carros: um grafo de cruzamentos ligados por faixas com sentido.
// Os carros da IA andam por essas faixas e escolhem para onde virar em cada cruzamento.
import type { Mapa, Ponto, Via } from './tipos.ts';
import { comprimento, deslocar, pontoNaLinha } from './geo.ts';

export interface No {
  id: number;
  x: number;
  z: number;
  /** trechos que tocam este nó */
  grau: number;
  /** raio da área do cruzamento (onde as faixas terminam) */
  raio: number;
  /** nó na borda do mapa: carros entram e saem do mundo por aqui */
  borda: boolean;
}

export interface Faixa {
  id: number;
  de: number;
  para: number;
  trecho: number;
  pontos: Ponto[];
  comprimento: number;
  limite: number;
  nomeVia?: string;
}


export interface Trecho {
  id: number;
  via: Via;
  a: number;
  b: number;
  /** linha central já cortada nas bordas dos cruzamentos */
  pontos: Ponto[];
  largura: number;
}

export interface Rede {
  nos: No[];
  trechos: Trecho[];
  faixas: Faixa[];
  saindoDe: Faixa[][];
  /** faixas que começam na borda do mapa, para nascer carro */
  entradas: Faixa[];
}

const chave = (p: Ponto) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;

export function montarRede(mapa: Mapa): Rede {
  const vias = mapa.vias.filter((v) => v.tipo === 'carro' && v.pontos.length >= 2);
  // 1) quantas vias passam por cada ponto: onde passa mais de uma é cruzamento
  const uso = new Map<string, number>();
  for (const v of vias) {
    v.pontos.forEach((p, i) => {
      const k = chave(p);
      // ponta da via conta como cruzamento (ou fim de rua)
      uso.set(k, (uso.get(k) ?? 0) + (i === 0 || i === v.pontos.length - 1 ? 2 : 1));
    });
  }
  const nos: No[] = [];
  const idNo = new Map<string, number>();
  const pegarNo = (p: Ponto) => {
    const k = chave(p);
    let id = idNo.get(k);
    if (id === undefined) {
      id = nos.length;
      idNo.set(k, id);
      nos.push({ id, x: p[0], z: p[1], grau: 0, raio: 0, borda: false });
    }
    return id;
  };

  // 2) quebra cada via em trechos entre cruzamentos
  const brutos: { via: Via; a: number; b: number; pontos: Ponto[] }[] = [];
  for (const v of vias) {
    let atual: Ponto[] = [v.pontos[0]];
    let inicio = pegarNo(v.pontos[0]);
    for (let i = 1; i < v.pontos.length; i++) {
      atual.push(v.pontos[i]);
      const ehNo = (uso.get(chave(v.pontos[i])) ?? 0) >= 2 || i === v.pontos.length - 1;
      if (ehNo) {
        const fim = pegarNo(v.pontos[i]);
        if (fim !== inicio || atual.length > 2) brutos.push({ via: v, a: inicio, b: fim, pontos: atual });
        atual = [v.pontos[i]];
        inicio = fim;
      }
    }
  }
  for (const t of brutos) {
    nos[t.a].grau++; nos[t.b].grau++;
    nos[t.a].raio = Math.max(nos[t.a].raio, t.via.largura / 2);
    nos[t.b].raio = Math.max(nos[t.b].raio, t.via.largura / 2);
  }
  const [x0, z0, x1, z1] = mapa.limites;
  for (const n of nos) {
    if (n.grau <= 2) n.raio = 0; // curva de uma rua só, ou fim: não é cruzamento
    n.borda = n.grau === 1 && Math.min(n.x - x0, x1 - n.x, n.z - z0, z1 - n.z) < 25;
  }

  // 3) corta as pontas dentro dos cruzamentos e cria as faixas com sentido
  const trechos: Trecho[] = [];
  const faixas: Faixa[] = [];
  for (const t of brutos) {
    const total = comprimento(t.pontos);
    const ra = Math.min(nos[t.a].raio, total * 0.4), rb = Math.min(nos[t.b].raio, total * 0.4);
    const pontos = recortar(t.pontos, ra, total - rb);
    if (pontos.length < 2) continue;
    const trecho: Trecho = { id: trechos.length, via: t.via, a: t.a, b: t.b, pontos, largura: t.via.largura };
    trechos.push(trecho);
    const v = t.via;
    const sentidos = v.maoUnica ? 1 : 2;
    const larguraFaixa = v.largura / (sentidos * v.faixas);
    for (let s = 0; s < sentidos; s++) {
      const linha = s === 0 ? pontos : pontos.slice().reverse();
      for (let k = 0; k < v.faixas; k++) {
        const desloc = v.maoUnica ? (k - (v.faixas - 1) / 2) * larguraFaixa : (k + 0.5) * larguraFaixa;
        const p = deslocar(linha, desloc);
        faixas.push({
          id: faixas.length,
          de: s === 0 ? t.a : t.b,
          para: s === 0 ? t.b : t.a,
          trecho: trecho.id,
          pontos: p,
          comprimento: comprimento(p),
          limite: v.limite,
          nomeVia: v.nome,
        });
      }
    }
  }
  const saindoDe: Faixa[][] = nos.map(() => []);
  for (const f of faixas) saindoDe[f.de].push(f);
  const entradas = faixas.filter((f) => nos[f.de].borda);
  return { nos, trechos, faixas, saindoDe, entradas };
}

function recortar(p: Ponto[], s0: number, s1: number): Ponto[] {
  if (s1 - s0 < 0.5) return [];
  const saida: Ponto[] = [];
  const a = pontoNaLinha(p, s0);
  saida.push([a.x, a.z]);
  let s = 0;
  for (let i = 1; i < p.length - 1; i++) {
    s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (s > s0 && s < s1) saida.push(p[i]);
  }
  const b = pontoNaLinha(p, s1);
  saida.push([b.x, b.z]);
  return saida;
}

/**
 * Escolhe a próxima faixa ao chegar no fim de `atual`.
 * Evita voltar pelo mesmo trecho (retorno), a não ser em rua sem saída.
 * Devolve undefined quando o carro chega na borda do mapa e deve sair do mundo.
 */
export function proximaFaixa(rede: Rede, atual: Faixa, sorteio: number): Faixa | undefined {
  const no = rede.nos[atual.para];
  if (no.borda) return undefined;
  const opcoes = rede.saindoDe[atual.para].filter((f) => f.trecho !== atual.trecho);
  const lista = opcoes.length ? opcoes : rede.saindoDe[atual.para];
  if (!lista.length) return undefined;
  // mantém a mesma posição de faixa quando dá (faixa da direita continua na da direita)
  return lista[Math.floor(sorteio * lista.length) % lista.length];
}
