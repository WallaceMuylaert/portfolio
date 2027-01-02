// Ambulantes: vendedores que rodam a praça devagar, param e anunciam o que vendem.
// Quando o jogador chega perto, param e atendem (o jogo mostra o botão de comprar).
// São pessoas da multidão guiadas por um roteiro (o campo de caminhos até cada ponto).
import type { Populacao } from './populacao.ts';
import { Posicao } from './populacao.ts';
import type { Grade } from '../mundo/grade.ts';

export interface Produto { anuncio: string; pedido: string; resposta: string }

export const PRODUTOS: Produto[] = [
  { anuncio: 'Olha a água! Mate gelado!', pedido: 'Um mate com limão, por favor!', resposta: 'Tá na mão, geladinho!' },
  { anuncio: 'Biscoito de polvilho, doce e salgado!', pedido: 'Me vê um de polvilho salgado.', resposta: 'Fresquinho, aproveita!' },
  { anuncio: 'Pipoca quentinha!', pedido: 'Uma pipoca, por favor.', resposta: 'Saindo agora!' },
];

/** roupa de ambulante: camiseta clara, boné (cabelo curto), bermuda */
const ROUPA = { topo: 0, baixo: 4, mangaLonga: false, pernaDeFora: true };

interface Vendedor { eid: number; produto: Produto; ponto: number; parado: number; anunciou: number; atendendo: boolean }

export class Ambulantes {
  readonly vendedores: Vendedor[] = [];
  private dir: [number, number] = [0, 0];
  readonly pop: Populacao;
  readonly grade: Grade;
  readonly rota: { x: number; z: number }[];

  constructor(pop: Populacao, grade: Grade, rota: { x: number; z: number }[]) {
    this.pop = pop; this.grade = grade; this.rota = rota;
    PRODUTOS.forEach((produto, i) => {
      const p = rota[(i * 2) % rota.length];
      if (!p) return;
      const eid = pop.nascerControlado(p.x, p.z, ROUPA);
      this.vendedores.push({ eid, produto, ponto: (i * 2 + 1) % rota.length, parado: 0, anunciou: 3 + i * 4, atendendo: false });
    });
  }

  /** o vendedor a menos de `raio` do jogador (parado para atender), se houver */
  pertoDe(x: number, z: number, raio = 2.6) { return this.vendedores.find((v) => Math.hypot(Posicao.x[v.eid] - x, Posicao.z[v.eid] - z) < raio) ?? null; }

  passo(dt: number, jogador: { x: number; z: number; aPe: boolean }) {
    for (const v of this.vendedores) {
      const x = Posicao.x[v.eid], z = Posicao.z[v.eid];
      v.atendendo = jogador.aPe && Math.hypot(jogador.x - x, jogador.z - z) < 3.2;
      v.anunciou -= dt;
      if (v.anunciou <= 0) { v.anunciou = 9 + (v.eid % 5) * 2; this.pop.falar?.(v.eid, v.produto.anuncio); }
      if (v.atendendo) {
        // vira para o jogador e espera
        Posicao.rumo[v.eid] = Math.atan2(jogador.x - x, jogador.z - z);
        this.pop.guiar(v.eid, 0, 0, 0, dt, 'parado');
        continue;
      }
      if (v.parado > 0) { v.parado -= dt; this.pop.guiar(v.eid, 0, 0, 0, dt, 'parado'); continue; }
      const alvo = this.rota[v.ponto];
      if (Math.hypot(alvo.x - x, alvo.z - z) < 2) { v.ponto = (v.ponto + 1) % this.rota.length; v.parado = 4 + (v.eid % 3) * 2; continue; }
      this.grade.direcao(this.grade.campo(`ambulante:${v.ponto}:${alvo.x.toFixed(0)},${alvo.z.toFixed(0)}`, alvo.x, alvo.z), x, z, this.dir);
      this.pop.guiar(v.eid, this.dir[0], this.dir[1], 1.0, dt, 'andar');
    }
  }
}
