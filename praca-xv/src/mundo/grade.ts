// Grade de navegação dos pedestres e "campos de fluxo".
//
// Em vez de cada NPC rodar um A* até o destino, calculamos uma vez, para cada destino,
// a distância de TODAS as células até ele (Dijkstra ao contrário). Depois qualquer NPC,
// em qualquer lugar, só olha a célula vizinha mais perto do destino: custo O(1) por NPC.
// É a técnica de jogos de estratégia com centenas de unidades (flow fields).
import type { Ponto } from './tipos.ts';
import { distSegmento } from './geo.ts';

export const BLOQUEADO = 0;

export class Grade {
  readonly larg: number;
  readonly alt: number;
  /** custo de pisar em cada célula: 0 = parede/água, 1 = calçada, maior = evitar */
  readonly custo: Uint8Array;
  private campos = new Map<string, Float32Array>();
  /** máximo de campos guardados; os mais antigos saem (cada um tem 4 bytes por célula) */
  maxCampos = 48;

  readonly x0: number;
  readonly z0: number;
  readonly tam: number;

  constructor(x0: number, z0: number, x1: number, z1: number, tam: number, custoPadrao = 2) {
    this.x0 = x0; this.z0 = z0; this.tam = tam;
    this.larg = Math.ceil((x1 - x0) / tam);
    this.alt = Math.ceil((z1 - z0) / tam);
    this.custo = new Uint8Array(this.larg * this.alt).fill(custoPadrao);
  }

  celula(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.tam), j = Math.floor((z - this.z0) / this.tam);
    if (i < 0 || j < 0 || i >= this.larg || j >= this.alt) return -1;
    return j * this.larg + i;
  }

  centro(c: number): Ponto {
    return [this.x0 + ((c % this.larg) + 0.5) * this.tam, this.z0 + (Math.floor(c / this.larg) + 0.5) * this.tam];
  }

  andavel(x: number, z: number): boolean {
    const c = this.celula(x, z);
    return c >= 0 && this.custo[c] !== BLOQUEADO;
  }

  /**
   * Pinta um polígono com um custo (0 bloqueia). `so` limita a células que hoje têm esse custo.
   * Usa varredura por linhas (scanline): para cada linha da grade acha onde as arestas cruzam
   * e preenche os trechos de dentro. Custa O(linhas × arestas), não O(células × arestas).
   */
  pintarPoligono(p: Ponto[], custo: number, so?: (atual: number) => boolean) {
    let zmin = Infinity, zmax = -Infinity;
    for (const [, z] of p) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    const j0 = Math.max(0, Math.floor((zmin - this.z0) / this.tam)), j1 = Math.min(this.alt - 1, Math.floor((zmax - this.z0) / this.tam));
    const cortes: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const z = this.z0 + (j + 0.5) * this.tam;
      cortes.length = 0;
      for (let a = 0, b = p.length - 1; a < p.length; b = a++) {
        const [xa, za] = p[a], [xb, zb] = p[b];
        if ((za > z) !== (zb > z)) cortes.push(xa + ((z - za) / (zb - za)) * (xb - xa));
      }
      cortes.sort((u, v) => u - v);
      for (let k = 0; k + 1 < cortes.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((cortes[k] - this.x0) / this.tam - 0.5));
        const i1 = Math.min(this.larg - 1, Math.floor((cortes[k + 1] - this.x0) / this.tam - 0.5));
        for (let i = i0; i <= i1; i++) {
          const c = j * this.larg + i;
          if (!so || so(this.custo[c])) this.custo[c] = custo;
        }
      }
    }
  }

  /** Pinta uma faixa de largura `largura` em volta de uma linha. */
  pintarLinha(p: Ponto[], largura: number, custo: number, so?: (atual: number) => boolean) {
    const r = largura / 2;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k];
      this.varrer(Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, (c, x, z) => {
        if (distSegmento(x, z, a, b) <= r && (!so || so(this.custo[c]))) this.custo[c] = custo;
      });
    }
  }

  pintarCirculo(x: number, z: number, r: number, custo: number, so?: (atual: number) => boolean) {
    this.varrer(x - r, z - r, x + r, z + r, (c, cx, cz) => {
      if (Math.hypot(cx - x, cz - z) <= r && (!so || so(this.custo[c]))) this.custo[c] = custo;
    });
  }

  private varrer(xa: number, za: number, xb: number, zb: number, f: (c: number, x: number, z: number) => void) {
    const i0 = Math.max(0, Math.floor((xa - this.x0) / this.tam)), i1 = Math.min(this.larg - 1, Math.floor((xb - this.x0) / this.tam));
    const j0 = Math.max(0, Math.floor((za - this.z0) / this.tam)), j1 = Math.min(this.alt - 1, Math.floor((zb - this.z0) / this.tam));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      f(j * this.larg + i, this.x0 + (i + 0.5) * this.tam, this.z0 + (j + 0.5) * this.tam);
    }
  }

  /** Célula andável mais próxima (busca em anéis), para destinos que caíram dentro de parede. */
  /**
   * Pedaços de chão andável ligados entre si (vizinhos de lado; na diagonal só se passa quando os
   * dois lados estão livres, então é a mesma coisa). `principal` é o maior: a praça.
   */
  componentes(): { rotulo: Int32Array; principal: number } {
    const L = this.larg, A = this.alt, rotulo = new Int32Array(L * A).fill(-1), tam: number[] = [];
    const pilha: number[] = [];
    for (let s = 0; s < L * A; s++) {
      if (!this.custo[s] || rotulo[s] >= 0) continue;
      const id = tam.length;
      let t = 0;
      rotulo[s] = id; pilha.push(s);
      while (pilha.length) {
        const c = pilha.pop()!; t++;
        const i = c % L, j = (c - i) / L;
        if (i + 1 < L && this.custo[c + 1] && rotulo[c + 1] < 0) { rotulo[c + 1] = id; pilha.push(c + 1); }
        if (i > 0 && this.custo[c - 1] && rotulo[c - 1] < 0) { rotulo[c - 1] = id; pilha.push(c - 1); }
        if (j + 1 < A && this.custo[c + L] && rotulo[c + L] < 0) { rotulo[c + L] = id; pilha.push(c + L); }
        if (j > 0 && this.custo[c - L] && rotulo[c - L] < 0) { rotulo[c - L] = id; pilha.push(c - L); }
      }
      tam.push(t);
    }
    return { rotulo, principal: tam.length ? tam.indexOf(Math.max(...tam)) : -1 };
  }

  maisProximaAndavel(x: number, z: number, raio = 30): number {
    const c0 = this.celula(x, z);
    if (c0 >= 0 && this.custo[c0]) return c0;
    const ci = Math.floor((x - this.x0) / this.tam), cj = Math.floor((z - this.z0) / this.tam);
    const maxAnel = Math.ceil(raio / this.tam);
    for (let r = 1; r <= maxAnel; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= this.larg || j >= this.alt) continue;
        const c = j * this.larg + i;
        if (this.custo[c]) return c;
      }
    }
    return -1;
  }

  /** Campo de distâncias até o destino (calculado na primeira vez e guardado). */
  campo(chave: string, x: number, z: number): Float32Array {
    let d = this.campos.get(chave);
    if (!d) {
      d = this.dijkstra(this.maisProximaAndavel(x, z));
      if (this.campos.size >= this.maxCampos) this.campos.delete(this.campos.keys().next().value!);
    } else this.campos.delete(chave); // reinsere no fim: o mais usado fica
    this.campos.set(chave, d);
    return d;
  }

  temCampo(chave: string) { return this.campos.has(chave); }

  private dijkstra(alvo: number): Float32Array {
    const t = this.comecarDijkstra(alvo);
    this.continuarDijkstra(t, Infinity);
    return t.dist;
  }

  // ---------- Dijkstra que pode parar no meio (para não travar um quadro) ----------
  private heap: HeapMin | null = null;
  private comecarDijkstra(alvo: number) {
    const n = this.larg * this.alt;
    const dist = new Float32Array(n).fill(Infinity);
    const heap = (this.heap ??= new HeapMin(n));
    heap.tamanho = 0;
    if (alvo >= 0) { dist[alvo] = 0; heap.push(alvo, 0); }
    return { dist, heap };
  }

  /** processa até `orcamento` células; devolve true quando terminou */
  private continuarDijkstra(t: { dist: Float32Array; heap: HeapMin }, orcamento: number): boolean {
    const { dist, heap } = t;
    const L = this.larg, A = this.alt, custo = this.custo, R2 = Math.SQRT2;
    let feitos = 0;
    while (heap.tamanho && feitos < orcamento) {
      const c = heap.popComPrioridade();
      const dc = heap.ultimaPrioridade;
      if (dc > dist[c]) continue; // entrada velha na fila
      feitos++;
      const i = c % L, j = (c - i) / L, cc = custo[c];
      const temE = i > 0, temD = i < L - 1, temC = j > 0, temB = j < A - 1;
      // retos
      if (temD) this.relaxar(c + 1, dc, 1, cc, dist, heap);
      if (temE) this.relaxar(c - 1, dc, 1, cc, dist, heap);
      if (temB) this.relaxar(c + L, dc, 1, cc, dist, heap);
      if (temC) this.relaxar(c - L, dc, 1, cc, dist, heap);
      // diagonais: não corta quina de parede
      if (temD && temB && custo[c + 1] && custo[c + L]) this.relaxar(c + L + 1, dc, R2, cc, dist, heap);
      if (temD && temC && custo[c + 1] && custo[c - L]) this.relaxar(c - L + 1, dc, R2, cc, dist, heap);
      if (temE && temB && custo[c - 1] && custo[c + L]) this.relaxar(c + L - 1, dc, R2, cc, dist, heap);
      if (temE && temC && custo[c - 1] && custo[c - L]) this.relaxar(c - L - 1, dc, R2, cc, dist, heap);
    }
    return heap.tamanho === 0;
  }

  private relaxar(v: number, dc: number, passo: number, cc: number, dist: Float32Array, heap: HeapMin) {
    const cv = this.custo[v];
    if (!cv) return;
    const nd = dc + passo * (cv + cc) * 0.5;
    if (nd < dist[v]) { dist[v] = nd; heap.push(v, nd); }
  }

  // ---------- pedidos de campo sem travar ----------
  private pedidos = new Map<string, { x: number; z: number }>();
  private emCurso: { chave: string; dist: Float32Array; heap: HeapMin } | null = null;

  /**
   * O campo do destino, se já está pronto; senão pede (é calculado aos poucos por `trabalhar`)
   * e devolve undefined. Quem pede anda em linha reta até lá enquanto isso.
   */
  pedirCampo(chave: string, x: number, z: number): Float32Array | undefined {
    const d = this.campos.get(chave);
    if (d) { this.campos.delete(chave); this.campos.set(chave, d); return d; }
    if (!this.pedidos.has(chave) && this.emCurso?.chave !== chave) this.pedidos.set(chave, { x, z });
    return undefined;
  }

  /** calcula campos pedidos, até `orcamento` células por chamada (uma fatia por quadro) */
  trabalhar(orcamento = 12000): boolean {
    if (!this.emCurso) {
      const prox = this.pedidos.entries().next();
      if (prox.done) return false;
      const [chave, { x, z }] = prox.value;
      this.pedidos.delete(chave);
      if (this.campos.has(chave)) return true;
      const t = this.comecarDijkstra(this.maisProximaAndavel(x, z));
      // a fila é compartilhada: o campo em curso usa a sua própria cópia de estado
      this.emCurso = { chave, dist: t.dist, heap: new HeapMin(1024) };
      this.emCurso.heap.copiarDe(t.heap);
    }
    const e = this.emCurso;
    if (this.continuarDijkstra(e, orcamento)) {
      if (this.campos.size >= this.maxCampos) this.campos.delete(this.campos.keys().next().value!);
      this.campos.set(e.chave, e.dist);
      this.emCurso = null;
    }
    return true;
  }

  get pendentes() { return this.pedidos.size + (this.emCurso ? 1 : 0); }

  /**
   * Direção para seguir até o destino a partir de (x,z), lendo o campo.
   * Devolve [dx, dz] normalizado, ou [0,0] se já chegou ou não há caminho.
   */
  direcao(campo: Float32Array, x: number, z: number, saida: [number, number]): [number, number] {
    saida[0] = 0; saida[1] = 0;
    let c = this.celula(x, z);
    if (c < 0) return saida;
    if (!Number.isFinite(campo[c])) {
      // fora do campo (dentro de parede, por exemplo): sai para a célula andável mais próxima
      c = this.maisProximaAndavel(x, z, 6);
      if (c < 0) return saida;
      const [cx, cz] = this.centro(c);
      const l = Math.hypot(cx - x, cz - z) || 1;
      saida[0] = (cx - x) / l; saida[1] = (cz - z) / l;
      return saida;
    }
    if (campo[c] === 0) return saida;
    // gradiente bilinear das 8 vizinhas: mais suave que pular de célula em célula
    const L = this.larg, i = c % L, j = (c - i) / L;
    let gx = 0, gz = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= L || nj >= this.alt) continue;
      const v = campo[nj * L + ni];
      if (!Number.isFinite(v)) continue;
      const queda = campo[c] - v; // positivo = mais perto do destino
      if (queda <= 0) continue;
      const peso = queda / Math.hypot(di, dj);
      gx += di * peso; gz += dj * peso;
    }
    const l = Math.hypot(gx, gz);
    if (l > 0) { saida[0] = gx / l; saida[1] = gz / l; }
    return saida;
  }
}

/** Fila de prioridade binária (min-heap) com arrays tipados, sem criar objetos no laço. */
export class HeapMin {
  ids: Int32Array;
  pri: Float32Array;
  tamanho = 0;
  constructor(cap: number) { this.ids = new Int32Array(cap * 2); this.pri = new Float32Array(cap * 2); }
  push(id: number, p: number) {
    if (this.tamanho >= this.ids.length) {
      const ni = new Int32Array(this.ids.length * 2); ni.set(this.ids); this.ids = ni;
      const np = new Float32Array(this.pri.length * 2); np.set(this.pri); this.pri = np;
    }
    let k = this.tamanho++;
    while (k > 0) {
      const pai = (k - 1) >> 1;
      if (this.pri[pai] <= p) break;
      this.ids[k] = this.ids[pai]; this.pri[k] = this.pri[pai]; k = pai;
    }
    this.ids[k] = id; this.pri[k] = p;
  }
  ultimaPrioridade = 0;
  popComPrioridade(): number { this.ultimaPrioridade = this.pri[0]; return this.pop(); }
  copiarDe(o: HeapMin) {
    if (this.ids.length < o.tamanho) { this.ids = new Int32Array(o.tamanho * 2); this.pri = new Float32Array(o.tamanho * 2); }
    this.ids.set(o.ids.subarray(0, o.tamanho)); this.pri.set(o.pri.subarray(0, o.tamanho)); this.tamanho = o.tamanho;
  }
  pop(): number {
    const topo = this.ids[0];
    const ultId = this.ids[--this.tamanho], ultP = this.pri[this.tamanho];
    let k = 0;
    for (;;) {
      let f = 2 * k + 1;
      if (f >= this.tamanho) break;
      if (f + 1 < this.tamanho && this.pri[f + 1] < this.pri[f]) f++;
      if (this.pri[f] >= ultP) break;
      this.ids[k] = this.ids[f]; this.pri[k] = this.pri[f]; k = f;
    }
    this.ids[k] = ultId; this.pri[k] = ultP;
    return topo;
  }
}
