// Hash espacial: divide o chão em células e guarda quem está em cada uma.
// Para achar vizinhos (quem está perto de quem), olhamos só as células em volta
// em vez de comparar todos com todos: O(n) em vez de O(n²).
export class HashEspacial {
  private tam: number;
  private cabeca = new Map<number, number>();
  private proximo: Int32Array;
  private xs: Float32Array;
  private zs: Float32Array;

  constructor(tamCelula: number, capacidade: number) {
    this.tam = tamCelula;
    this.proximo = new Int32Array(capacidade);
    this.xs = new Float32Array(capacidade);
    this.zs = new Float32Array(capacidade);
  }

  private chave(i: number, j: number) { return (i + 32768) * 65536 + (j + 32768); }

  limpar() { this.cabeca.clear(); }

  inserir(id: number, x: number, z: number) {
    const k = this.chave(Math.floor(x / this.tam), Math.floor(z / this.tam));
    this.xs[id] = x; this.zs[id] = z;
    this.proximo[id] = this.cabeca.get(k) ?? -1;
    this.cabeca.set(k, id);
  }

  /** chama f(id, distância²) para cada um dentro do raio */
  vizinhos(x: number, z: number, raio: number, f: (id: number, d2: number) => void) {
    const r2 = raio * raio;
    const i0 = Math.floor((x - raio) / this.tam), i1 = Math.floor((x + raio) / this.tam);
    const j0 = Math.floor((z - raio) / this.tam), j1 = Math.floor((z + raio) / this.tam);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      let id = this.cabeca.get(this.chave(i, j)) ?? -1;
      while (id >= 0) {
        const dx = this.xs[id] - x, dz = this.zs[id] - z, d2 = dx * dx + dz * dz;
        if (d2 <= r2) f(id, d2);
        id = this.proximo[id];
      }
    }
  }
}
