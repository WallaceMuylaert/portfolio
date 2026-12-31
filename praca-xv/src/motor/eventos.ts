// Eventos do mundo que as pessoas percebem: batida, atropelamento, buzina, grito.
// Cada evento tem lugar, força e raio; quem está dentro do raio reage pelo seu jeito
// (medo, curiosidade). É o que faz a praça inteira reagir a uma batida, e não só quem foi atingido.
export type TipoEvento = 'batida' | 'atropelamento' | 'buzina' | 'grito' | 'esbarrao';

export interface EventoMundo {
  tipo: TipoEvento;
  x: number;
  z: number;
  forca: number;
  raio: number;
  t: number;
  /** id de quem causou (carro ou pessoa), -1 se ninguém */
  autor: number;
}

export class Eventos {
  lista: EventoMundo[] = [];
  private ouvintes: ((e: EventoMundo) => void)[] = [];
  agora = 0;
  /** quantos de cada tipo desde o começo (aparece no ?debug, para achar susto sem motivo) */
  contagem: Record<TipoEvento, number> = { batida: 0, atropelamento: 0, buzina: 0, grito: 0, esbarrao: 0 };

  emitir(tipo: TipoEvento, x: number, z: number, forca: number, raio: number, autor = -1) {
    const e = { tipo, x, z, forca, raio, t: this.agora, autor };
    this.contagem[tipo]++;
    this.lista.push(e);
    for (const f of this.ouvintes) f(e);
  }

  ouvir(f: (e: EventoMundo) => void) { this.ouvintes.push(f); }

  /** apaga eventos com mais de 4 s */
  passo(dt: number) {
    this.agora += dt;
    if (this.lista.length && this.agora - this.lista[0].t > 4) this.lista = this.lista.filter((e) => this.agora - e.t <= 4);
  }
}
