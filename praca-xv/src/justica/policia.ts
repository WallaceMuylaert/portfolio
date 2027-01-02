// Guardas a pé que respondem a um crime: saem de perto da viatura e correm até o jogador pelo
// mesmo campo de caminhos das pessoas (contornam prédio, banco e árvore). Alcançam quem está a pé
// ou parado no carro; quem foge de carro ou some por bastante tempo escapa da perseguição,
// mas o caso continua aberto na ficha.
import type { Populacao } from '../npc/populacao.ts';
import { Posicao } from '../npc/populacao.ts';
import type { Grade } from '../mundo/grade.ts';

export const POLICIA = {
  /** velocidade do guarda correndo (m/s): mais que correr, menos que disparar */
  velocidade: 4.8,
  /** distância para segurar o jogador */
  alcance: 1.3,
  /** sem nenhum guarda a menos disso por `desiste` segundos, a perseguição acaba */
  perdeuDeVista: 45,
  desiste: 40,
};

/** farda: azul-marinho, manga comprida (índices das paletas de aparência) */
const FARDA = { topo: 2, baixo: 0, sapato: 0, mangaLonga: true, pernaDeFora: false };

export class Policia {
  readonly guardas: number[] = [];
  private semVer = 0;
  private segurando = 0;
  private dir: [number, number] = [0, 0];
  private chave = '';
  private recalculo = 0;
  readonly pop: Populacao;
  readonly grade: Grade;

  constructor(pop: Populacao, grade: Grade) { this.pop = pop; this.grade = grade; }

  get perseguindo() { return this.guardas.length > 0; }

  /** manda `n` guardas a partir de (x, z) */
  comecar(n: number, x: number, z: number) {
    for (let i = this.guardas.length; i < n; i++) {
      const c = this.grade.maisProximaAndavel(x + (i - 0.5) * 1.5, z, 15);
      if (c < 0) continue;
      const [gx, gz] = this.grade.centro(c);
      this.guardas.push(this.pop.nascerControlado(gx, gz, FARDA));
    }
    this.semVer = 0; this.segurando = 0;
  }

  parar() { for (const g of this.guardas) this.pop.tirar(g); this.guardas.length = 0; }

  private ultimoCampo: Float32Array | undefined;

  /** um passo: 'preso' quando um guarda segura o jogador, 'fugiu' quando perdem de vista */
  passo(dt: number, j: { x: number; z: number; noCarro: boolean; velocidade: number }): 'preso' | 'fugiu' | null {
    if (!this.guardas.length) return null;
    // campo de caminhos até o jogador, recalculado quando ele anda uns metros (custa uma busca no mapa todo)
    this.recalculo -= dt;
    const chave = `policia:${Math.round(j.x / 6)},${Math.round(j.z / 6)}`;
    if (chave !== this.chave && this.recalculo <= 0) { this.chave = chave; this.recalculo = 1; }
    // o campo novo é calculado aos poucos junto com os das pessoas (sem travar o quadro, que no
    // celular levava 30 a 50 ms); enquanto isso, segue o último pronto
    const novo = this.grade.pedirCampo(this.chave, j.x, j.z);
    if (novo) this.ultimoCampo = novo;
    const campo = this.ultimoCampo;
    let maisPerto = Infinity, alguemSegura = false;
    for (const g of this.guardas) {
      const x = Posicao.x[g], z = Posicao.z[g];
      const dx = j.x - x, dz = j.z - z, d = Math.hypot(dx, dz);
      maisPerto = Math.min(maisPerto, d);
      if (d < POLICIA.alcance && (!j.noCarro || j.velocidade < 1.5)) { alguemSegura = true; this.pop.guiar(g, 0, 0, 0, dt, 'parado'); continue; }
      // perto: vai reto; longe: segue o campo de caminhos
      let ux = dx / (d || 1), uz = dz / (d || 1);
      if (d > 8 && campo) {
        this.grade.direcao(campo, x, z, this.dir);
        if (this.dir[0] || this.dir[1]) { ux = this.dir[0]; uz = this.dir[1]; }
      }
      this.pop.guiar(g, ux, uz, POLICIA.velocidade, dt, 'disparar');
    }
    this.segurando = alguemSegura ? this.segurando + dt : 0;
    if (this.segurando > 0.4) return 'preso';
    this.semVer = maisPerto > POLICIA.perdeuDeVista ? this.semVer + dt : 0;
    if (this.semVer > POLICIA.desiste) { this.parar(); return 'fugiu'; }
    return null;
  }
}
