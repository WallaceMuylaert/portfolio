// Tempo (clima): de vez em quando o céu fecha e chove. A chuva sobe e desce aos poucos, para o
// céu, a luz, o som e as pessoas mudarem junto. Só números: o desenho da chuva fica no jogo.

export class Clima {
  /** 0 = seco, 1 = chuva forte */
  chuva = 0;
  private alvo = 0;
  /** minutos de jogo até mudar o tempo de novo */
  private proximaMudanca: number;
  private r: () => number;
  /** fixa o tempo (para testar): null deixa variar sozinho */
  fixo: number | null = null;

  constructor(semente = 7, fixo: number | null = null) {
    let s = semente * 7919 + 13;
    this.r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    this.fixo = fixo;
    this.proximaMudanca = 60 + this.r() * 120;
  }

  get chovendo() { return this.chuva > 0.25; }

  /** `minutos` de jogo passados (o relógio do jogo anda 1 minuto por segundo) */
  passo(minutos: number) {
    if (this.fixo !== null) this.alvo = this.fixo;
    else {
      this.proximaMudanca -= minutos;
      if (this.proximaMudanca <= 0) {
        // seco → às vezes chove (30%); chovendo → para
        const choveAgora = this.alvo > 0;
        this.alvo = choveAgora ? 0 : this.r() < 0.3 ? 0.5 + this.r() * 0.5 : 0;
        this.proximaMudanca = this.alvo ? 20 + this.r() * 70 : 60 + this.r() * 180;
      }
    }
    // muda em ~10 minutos de jogo: a chuva engrossa e afina aos poucos
    const passo = minutos / 10;
    this.chuva += Math.max(-passo, Math.min(passo, this.alvo - this.chuva));
  }
}
