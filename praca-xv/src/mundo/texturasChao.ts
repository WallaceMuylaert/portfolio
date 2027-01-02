// Texturas do chão desenhadas por código, sem nenhum arquivo de imagem: asfalto gasto, pedra
// portuguesa em ondas, lajes de granito, bloquete em espinha de peixe, meio-fio, tinta de faixa,
// grama e o leito gramado do VLT. Tudo é conta em vetores tipados (Float32Array/Uint8Array), sem
// canvas: roda igual no navegador e no Node (testes), e dá para medir o tempo de cada parte.
//
// Cada chão sai com três mapas que repetem sem emenda (ladrilháveis):
// - cor: RGBA em sRGB;
// - normal: relevo, calculado da altura (em mm) de cada pixel;
// - rugosidade: no canal G (como o three.js lê), para juntas, manchas de óleo e poças brilharem
//   diferente do resto. A poça fica lisa e mais funda: quando chove o material inteiro perde
//   rugosidade e as poças viram espelho primeiro.
// As cores ficam em faixas realistas (asfalto perto de #35-#50, pedra clara longe do branco puro),
// porque a cena usa luz HDR e o chão claro demais dava aquele ar de neblina.
//
// Desempenho: os lados são potências de 2 (a volta da borda vira um "& (n - 1)"), o ruído de baixa
// frequência é feito pequeno e ampliado, e as pedras são achadas em conta fixa por pixel (sem
// busca de vizinhos). Tudo junto, no tamanho do celular, fica em poucas dezenas de ms no Node.

/** os três mapas de um chão */
export interface MapasChao {
  /** largura e altura do mapa de cor */
  w: number; h: number;
  /** RGBA sRGB */
  cor: Uint8Array<ArrayBuffer>;
  /** largura e altura dos mapas de relevo e rugosidade (metade da cor quando ela é grande) */
  nw: number; nh: number;
  /** RGBA: normal em espaço tangente (0,5 0,5 1 = plano) */
  normal: Uint8Array<ArrayBuffer>;
  /** RGBA: rugosidade em R, G e B (o three.js usa o G) */
  rug: Uint8Array<ArrayBuffer>;
}

/** tamanho de cada ladrilho no mundo, em metros (para o material acertar a repetição) */
export const LADRILHO_M = { asfalto: 10, pedra: 2.6, granito: 4, bloquete: 2, meioFio: 2, faixa: 4, grama: 4 } as const;

// ---------------------------------------------------------------- acaso com semente

/** gerador pseudoaleatório com semente (mulberry32): mesma semente, mesma sequência, em [0, 1) */
export function sorteador(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** número "aleatório" fixo de um par de inteiros e uma semente, em [0, 1) (para sortear por pedra ou por pixel) */
export function hash2(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const suave = (a: number, b: number, v: number) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const potencia2 = (...l: number[]) => { for (const v of l) if (v < 1 || (v & (v - 1)) !== 0) throw new Error(`textura do chão: ${v} não é potência de 2`); };

// ---------------------------------------------------------------- ruído

/**
 * Ruído de valor ladrilhável: uma rede de cx × cy valores sorteados, interpolada suave. cx e cy são
 * quantas "manchas" cabem na largura e na altura; o resultado repete sem emenda. Valores em [0, 1].
 */
export function ruidoValor(w: number, h: number, cx: number, cy: number, semente: number, saida = new Float32Array(w * h)): Float32Array {
  const rede = new Float32Array(cx * cy);
  const r = sorteador(semente);
  for (let i = 0; i < rede.length; i++) rede[i] = r();
  const x0 = new Int32Array(w), x1 = new Int32Array(w), fx = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = (x * cx) / w, i = Math.floor(u), f = u - i;
    x0[x] = i % cx; x1[x] = (i + 1) % cx; fx[x] = f * f * (3 - 2 * f);
  }
  let o = 0;
  for (let y = 0; y < h; y++) {
    const v = (y * cy) / h, j = Math.floor(v);
    let f = v - j; f = f * f * (3 - 2 * f);
    const l0 = (j % cy) * cx, l1 = ((j + 1) % cy) * cx;
    for (let x = 0; x < w; x++) {
      const a = rede[l0 + x0[x]], b = rede[l0 + x1[x]], c = rede[l1 + x0[x]], d = rede[l1 + x1[x]];
      const fxx = fx[x], cima = a + (b - a) * fxx, baixo = c + (d - c) * fxx;
      saida[o++] = cima + (baixo - cima) * f;
    }
  }
  return saida;
}

/** soma de oitavas de ruído (fbm), normalizada para [0, 1]; a primeira oitava tem c × c manchas */
export function fbm(w: number, h: number, c: number, oitavas: number, semente: number): Float32Array {
  const soma = new Float32Array(w * h), tmp = new Float32Array(w * h);
  let amp = 1, total = 0;
  for (let k = 0; k < oitavas; k++) {
    ruidoValor(w, h, c << k, c << k, semente + k * 101, tmp);
    for (let i = 0; i < soma.length; i++) soma[i] += tmp[i] * amp;
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < soma.length; i++) soma[i] /= total;
  return soma;
}

/** amplia um campo ladrilhável (bilinear, com a volta da borda): o ruído de baixa frequência sai num tamanho pequeno e barato */
export function ampliar(src: Float32Array, sw: number, sh: number, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  const x0 = new Int32Array(w), x1 = new Int32Array(w), fx = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = (x * sw) / w, i = Math.floor(u);
    x0[x] = i % sw; x1[x] = (i + 1) % sw; fx[x] = u - i;
  }
  let o = 0;
  for (let y = 0; y < h; y++) {
    const v = (y * sh) / h, j = Math.floor(v), f = v - j;
    const l0 = (j % sh) * sw, l1 = ((j + 1) % sh) * sw;
    for (let x = 0; x < w; x++) {
      const a = src[l0 + x0[x]], b = src[l0 + x1[x]], c = src[l1 + x0[x]], d = src[l1 + x1[x]];
      const t = fx[x], cima = a + (b - a) * t, baixo = c + (d - c) * t;
      out[o++] = cima + (baixo - cima) * f;
    }
  }
  return out;
}

/** fbm de baixa frequência: calcula em 1/escala do tamanho e amplia (16× mais barato com escala 4) */
function fbmLargo(w: number, h: number, c: number, oitavas: number, semente: number, escala = 4): Float32Array {
  const sw = Math.max(8, w / escala), sh = Math.max(8, h / escala);
  return ampliar(fbm(sw, sh, c, oitavas, semente), sw, sh, w, h);
}

/** reduz um campo à metade (média de 2×2): o relevo e a rugosidade não precisam do tamanho da cor */
export function reduzir(src: Float32Array, w: number, h: number): Float32Array {
  const w2 = w >> 1, h2 = h >> 1, out = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const l0 = 2 * y * w, l1 = l0 + w;
    for (let x = 0; x < w2; x++) {
      const i = 2 * x;
      out[y * w2 + x] = (src[l0 + i] + src[l0 + i + 1] + src[l1 + i] + src[l1 + i + 1]) * 0.25;
    }
  }
  return out;
}

// ---------------------------------------------------------------- relevo

/**
 * Mapa normal (espaço tangente) a partir da altura: diferença central com a volta da borda
 * (ladrilhável). `forca` converte diferença de altura em inclinação (1 / (2 × tamanho do pixel),
 * vezes um exagero). Altura subindo para +x inclina a normal para -x (R < 128); subindo para +y
 * (linhas de baixo, v maior) inclina para -y (G < 128). Plano dá (128, 128, 255).
 */
export function alturaParaNormal(alt: Float32Array, w: number, h: number, forca: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4); // o "Clamped" já arredonda e prende em 0..255
  let o = 0;
  for (let y = 0; y < h; y++) {
    const lc = y * w, lu = ((y + h - 1) % h) * w, ld = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const xe = x === 0 ? w - 1 : x - 1, xd = x === w - 1 ? 0 : x + 1;
      const nx = (alt[lc + xe] - alt[lc + xd]) * forca, ny = (alt[lu + x] - alt[ld + x]) * forca;
      const inv = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      out[o] = nx * inv + 127.5; out[o + 1] = ny * inv + 127.5; out[o + 2] = inv + 127.5; out[o + 3] = 255;
      o += 4;
    }
  }
  return new Uint8Array(out.buffer);
}

/** rugosidade (0 a 1) em RGBA de 8 bits */
function rugParaRGBA(r: Float32Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8ClampedArray(r.length * 4);
  for (let i = 0, o = 0; i < r.length; i++, o += 4) { const v = r[i] * 255; out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255; }
  return new Uint8Array(out.buffer);
}

/**
 * Fecha um chão: monta os três mapas. `mmPorPixel` é o tamanho do pixel da cor no mundo; `exagero`
 * aumenta o relevo (a altura é em mm de verdade, que de longe quase não apareceria). Com `metade`,
 * relevo e rugosidade saem na metade do tamanho (cor grande no nível de gráfico alto).
 */
function fechar(w: number, h: number, cor: Uint8ClampedArray<ArrayBuffer>, alt: Float32Array, rug: Float32Array, mmPorPixel: number, exagero: number, metade = false): MapasChao {
  let a = alt, r = rug, nw = w, nh = h, px = mmPorPixel;
  if (metade) { a = reduzir(alt, w, h); r = reduzir(rug, w, h); nw = w >> 1; nh = h >> 1; px *= 2; }
  return { w, h, cor: new Uint8Array(cor.buffer), nw, nh, normal: alturaParaNormal(a, nw, nh, exagero / (2 * px)), rug: rugParaRGBA(r) };
}

// ---------------------------------------------------------------- pedras em fileiras

/** pedras (ou lajes) em fileiras, com bordas um pouco tortas: quem é cada pixel e a que distância da junta está */
export interface Pedras {
  linhas: number; colunas: number;
  /** quanto cada fileira desliza, em frações de pedra (para achar o centro de uma pedra) */
  desl: Float32Array;
  /** pedra de cada pixel: linha × colunas + coluna */
  id: Int32Array;
  /** distância do pixel até a borda da pedra, em pixels (cantos arredondados) */
  borda: Float32Array;
}

/**
 * Divide o ladrilho em `linhas` fileiras de `colunas` pedras (ladrilhável). Cada fileira desliza
 * um tanto (junta desencontrada), as juntas verticais saem do lugar e entortam (`torto`), e a
 * junta entre fileiras ondula (`ondula`), tudo em frações do tamanho da pedra. Custo fixo por
 * pixel (sem busca de vizinhos como no Voronoi), para caber no tempo de um celular.
 */
export function pedrasEmFileiras(w: number, h: number, linhas: number, colunas: number, semente: number,
  torto = 0.2, ondula = 0.12, canto = 2): Pedras {
  const lh = h / linhas, cw = w / colunas, C4 = colunas + 4;
  const id = new Int32Array(w * h), borda = new Float32Array(w * h);
  const desl = new Float32Array(linhas);
  for (let r = 0; r < linhas; r++) desl[r] = hash2(r, 7, semente);
  // junta de cima de cada fileira, já calculada para cada x (fileiras -1 a linhas + 1, para a volta da borda):
  // r × lh + ondulação interpolada entre pontos a cada cw
  const topo = new Float32Array((linhas + 3) * w);
  for (let r = -1; r <= linhas + 1; r++) {
    const rr = (r + linhas) % linhas;
    for (let x = 0; x < w; x++) {
      const u = x / cw, i = Math.floor(u), f = u - i;
      const a = hash2(rr, i % colunas, semente + 3) - 0.5, b = hash2(rr, (i + 1) % colunas, semente + 3) - 0.5;
      topo[(r + 1) * w + x] = r * lh + (a + (b - a) * f) * ondula * lh;
    }
  }
  // junta esquerda da pedra k (k de -2 a colunas + 1) da fileira rr: posição no meio da fileira e inclinação
  const base = new Float32Array(linhas * C4), incl = new Float32Array(linhas * C4);
  for (let rr = 0; rr < linhas; rr++) for (let k = -2; k < colunas + 2; k++) {
    const kk = (k + colunas) % colunas;
    base[rr * C4 + k + 2] = (k + desl[rr]) * cw + (hash2(rr, kk, semente + 1) - 0.5) * torto * cw;
    incl[rr * C4 + k + 2] = (hash2(rr, kk, semente + 2) - 0.5) * torto * 0.8 * (cw / lh);
  }
  let o = 0;
  for (let y = 0; y < h; y++) {
    const r0 = Math.floor(y / lh);
    for (let x = 0; x < w; x++, o++) {
      let r = r0, t = topo[(r0 + 1) * w + x], b = topo[(r0 + 2) * w + x];
      if (y < t) { r--; b = t; t = topo[(r + 1) * w + x]; } else if (y >= b) { r++; t = b; b = topo[(r + 2) * w + x]; }
      const rr = r < 0 ? r + linhas : r >= linhas ? r - linhas : r;
      const yr = y - (r + 0.5) * lh, lin = rr * C4 + 2;
      let k = Math.floor(x / cw - desl[rr]);
      let e = base[lin + k] + incl[lin + k] * yr, d = base[lin + k + 1] + incl[lin + k + 1] * yr;
      if (x < e) { k--; d = e; e = base[lin + k] + incl[lin + k] * yr; } else if (x >= d) { k++; e = d; d = base[lin + k + 1] + incl[lin + k + 1] * yr; }
      id[o] = rr * colunas + (k < 0 ? k + colunas : k >= colunas ? k - colunas : k);
      const dx = x - e < d - x ? x - e : d - x, dy = y - t < b - y ? y - t : b - y;
      // canto arredondado: perto dos dois lados ao mesmo tempo, a distância é até o arco
      if (dx < canto && dy < canto) { const a = canto - dx, c = canto - dy; borda[o] = canto - Math.sqrt(a * a + c * c); } else borda[o] = dx < dy ? dx : dy;
    }
  }
  return { linhas, colunas, desl, id, borda };
}

// ---------------------------------------------------------------- traços e manchas

/**
 * Anda ao acaso a partir de (x, y) marcando pixels (2 = fundo da fenda, 1 = beirada): fendas do
 * asfalto e da tinta. `curva` é quanto o rumo muda a cada passo; de vez em quando sai um galho.
 */
function fenda(marca: Uint8Array, w: number, h: number, r: () => number, passos: number, grossa: number, curva: number,
  x: number, y: number, ang: number) {
  const mw = w - 1, mh = h - 1;
  for (let p = 0; p < passos; p++) {
    ang += (r() - 0.5) * curva;
    if (r() < 0.02) ang += (r() - 0.5) * 1.2; // quebra de rumo
    x += Math.cos(ang); y += Math.sin(ang);
    const xi = Math.floor(x + 0.5) & mw, yi = Math.floor(y + 0.5) & mh, i = yi * w + xi, j = yi * w + ((xi + 1) & mw);
    marca[i] = 2;
    if (r() < grossa && marca[j] < 1) marca[j] = 1;
    if (r() < 0.006 && passos - p > 20) fenda(marca, w, h, r, (passos - p) >> 1, grossa * 0.5, curva, x, y, ang + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.7));
  }
}

/**
 * Percorre uma mancha de contorno irregular em volta de (cx, cy): `k` vai de 1 no meio a 0 na
 * borda; o contorno é entortado pelo campo `torto` (um ruído) com peso `forca`.
 */
function mancha(n: number, cx: number, cy: number, raio: number, torto: Float32Array, forca: number, fn: (i: number, k: number) => void) {
  const m = n - 1, R = Math.ceil(raio * 1.5), inv = 1 / raio;
  for (let dy = -R; dy <= R; dy++) {
    const lin = ((cy + dy) & m) * n;
    for (let dx = -R; dx <= R; dx++) {
      const i = lin + ((cx + dx) & m);
      const d = Math.sqrt(dx * dx + dy * dy) * inv + (torto[i] - 0.5) * forca;
      if (d >= 0.95) continue;
      fn(i, 1 - suave(0.7, 0.95, d));
    }
  }
}

// ---------------------------------------------------------------- asfalto

/**
 * Asfalto gasto: grão de brita fino, variação grande de idade (partes mais novas, escuras, e mais
 * velhas, cinzentas, com brita aparente), rastro fraco de pneu, remendos com borda de piche, fendas
 * finas (e uma junta selada com piche brilhante), manchas de óleo e poças rasas (lisas, escuras e
 * numa baixada, então o relevo fica plano dentro delas). Ladrilho de 10 m.
 */
export function asfalto(n = 512, semente = 7): MapasChao {
  potencia2(n);
  const N = n * n, m = n - 1, esc = n / 512, r = sorteador(semente);
  const idade = fbmLargo(n, n, 3, 4, semente + 10);
  const mosqueado = ruidoValor(n, n, 80, 80, semente + 20);
  const forma = fbmLargo(n, n, 12, 2, semente + 30); // contorno das manchas e poças: torto, mas sem furos
  const lum = new Float32Array(N), quente = new Float32Array(N), alt = new Float32Array(N), rug = new Float32Array(N);
  // rastro de pneu: faixas largas e fracas nos dois eixos, só onde a idade deixa (as UVs do mapa são
  // planas, iguais para todas as ruas, então o rastro não tem como seguir cada rua)
  const faixaX = new Float32Array(n), faixaY = new Float32Array(n);
  for (const f of [faixaX, faixaY]) {
    for (let k = 0; k < 3; k++) {
      const c = r() * n, lg = n * (0.015 + r() * 0.01);
      for (let i = 0; i < n; i++) { let d = Math.abs(i - c); if (d > n / 2) d = n - d; f[i] = Math.max(f[i], 1 - suave(lg * 0.4, lg, d)); }
    }
  }
  for (let y = 0, i = 0; y < n; y++) {
    const fy = faixaY[y];
    for (let x = 0; x < n; x++, i++) {
      const g = hash2(x, y, semente), g2 = hash2(x, y, semente + 1), a = suave(0.3, 0.75, idade[i]);
      let L = 50 + a * 20 + (mosqueado[i] - 0.5) * 10 + (g - 0.5) * 16;
      let hgt = (g - 0.5) * 0.7 + (mosqueado[i] - 0.5) * 1.4;
      let ru = 0.86 + a * 0.07 + (g - 0.5) * 0.06;
      // brita aparente: grãos claros e escuros soltos, mais onde o asfalto é velho
      if (g2 > 0.95 - a * 0.05) { L += 18 + g * 16; hgt += 0.8; ru -= 0.06; } else if (g2 < 0.06) { L -= 12; hgt -= 0.5; }
      const pneu = (faixaX[x] > fy ? faixaX[x] : fy) * suave(0.35, 0.7, idade[i ^ (n >> 1)]);
      lum[i] = L * (1 - 0.08 * pneu); quente[i] = a; alt[i] = hgt - 0.3 * pneu; rug[i] = ru - 0.08 * pneu;
    }
  }
  // remendos: retângulos de asfalto mais novo (escuro e liso) ou mais velho, com borda selada de piche
  for (let k = 0; k < 3; k++) {
    const x0 = Math.floor(r() * n), y0 = Math.floor(r() * n);
    const rw = Math.floor(n * (0.08 + r() * 0.14)), rh = Math.floor(n * (0.06 + r() * 0.12));
    const novo = r() < 0.65, fator = novo ? 0.84 : 1.07, borda = Math.max(1, Math.round((1 + r()) * esc));
    for (let yy = 0; yy < rh; yy++) for (let xx = 0; xx < rw; xx++) {
      const i = ((y0 + yy) & m) * n + ((x0 + xx) & m);
      const db = Math.min(xx, yy, rw - 1 - xx, rh - 1 - yy);
      if (db < borda) { lum[i] = 36 + hash2(xx, yy, k) * 8; rug[i] = 0.55; alt[i] = 0.5; quente[i] = 0; continue; }
      lum[i] *= fator; rug[i] += novo ? -0.05 : 0.02; alt[i] += novo ? 0.3 : -0.2; if (novo) quente[i] *= 0.3;
    }
  }
  // fendas: finas e escuras (fundo do sulco); uma junta comprida selada de piche, quase reta
  const marca = new Uint8Array(N);
  for (let k = 0; k < 5; k++) fenda(marca, n, n, r, Math.floor((40 + r() * 140) * esc), 0.3, 0.3, r() * n, r() * n, r() * Math.PI * 2);
  const selo = new Uint8Array(N);
  fenda(selo, n, n, r, Math.floor(n * 0.7), 0, 0.06, r() * n, r() * n, r() * Math.PI * 2);
  const rs = Math.max(1, Math.round(1.3 * esc));
  for (let i = 0; i < N; i++) {
    if (!selo[i]) continue;
    const y = (i / n) | 0, x = i - y * n;
    for (let dy = -rs; dy <= rs; dy++) for (let dx = -rs; dx <= rs; dx++) {
      if (dx * dx + dy * dy > rs * rs + 1) continue;
      const j = ((y + dy) & m) * n + ((x + dx) & m);
      lum[j] = Math.min(lum[j], 34); rug[j] = 0.5; alt[j] = 0.4; quente[j] = 0;
    }
  }
  for (let i = 0; i < N; i++) if (marca[i]) { lum[i] *= marca[i] === 2 ? 0.55 : 0.78; alt[i] -= marca[i] === 2 ? 2 : 0.8; rug[i] = 0.95; }
  // manchas de óleo (escuras, acastanhadas, mais lisas) e poças (escuras, lisas, numa baixada)
  for (let k = 0; k < 6; k++) {
    mancha(n, Math.floor(r() * n), Math.floor(r() * n), n * (0.012 + r() * 0.022), forma, 1.6, (i, q) => {
      lum[i] *= 1 - 0.36 * q; rug[i] += (0.48 - rug[i]) * q; quente[i] += (0.4 - quente[i]) * q;
    });
  }
  for (let k = 0; k < 3; k++) {
    const raio = n * (0.035 + r() * 0.05), cx = Math.floor(r() * n), cy = Math.floor(r() * n);
    mancha(n, cx, cy, raio * 1.3, forma, 1.8, (i, q) => { lum[i] *= 1 - 0.08 * q; }); // borda de sujeira que a água deixa
    mancha(n, cx, cy, raio, forma, 1.8, (i, q) => { lum[i] *= 1 - 0.22 * q; rug[i] += (0.18 - rug[i]) * q; alt[i] += (-1.6 - alt[i]) * q; });
  }
  // cor: cinza levemente azulado no novo, puxando para o pardo no velho
  const cor = new Uint8ClampedArray(N * 4);
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const L = lum[i], q = quente[i];
    cor[o] = L * (0.98 + 0.07 * q); cor[o + 1] = L * (1 + 0.015 * q); cor[o + 2] = L * (1.025 - 0.08 * q); cor[o + 3] = 255;
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.asfalto * 1000) / n, 9, n > 512);
}

// ---------------------------------------------------------------- pedra portuguesa

/**
 * Calçada de pedra portuguesa: pedrinhas brancas e pretas (~5 cm, irregulares, em fileiras) formando
 * as ondas do calçadão carioca; cada pedra pega a cor da onda no seu centro, então a borda da
 * onda sai serrilhada como a de verdade. Juntas escuras de terra, pedra branca gasta (lisa e um
 * pouco amarelada), cada pedra assentada levemente torta, sujeira larga e umas manchas de chiclete.
 * Ladrilho de 2,6 m (uma onda por ladrilho na horizontal, três pares de faixas na vertical).
 */
export function pedraPortuguesa(n = 512, semente = 11): MapasChao {
  potencia2(n);
  const N = n * n, m = n - 1, linhas = 48, colunas = 48, esc = n / 512;
  const lh = n / linhas, cw = n / colunas;
  const p = pedrasEmFileiras(n, n, linhas, colunas, semente, 0.5, 0.3, cw * 0.28);
  const sujo = fbmLargo(n, n, 4, 4, semente + 5);
  const fino = ruidoValor(n, n, 128, 128, semente + 6);
  // tabela por pedra: cor, rugosidade, inclinação e centro
  const M = linhas * colunas, cR = new Float32Array(M), cG = new Float32Array(M), cB = new Float32Array(M), clara = new Float32Array(M), rg = new Float32Array(M);
  const ix = new Float32Array(M), iy = new Float32Array(M), mx = new Float32Array(M), my = new Float32Array(M);
  for (let r = 0; r < linhas; r++) for (let k = 0; k < colunas; k++) {
    const q = r * colunas + k, a = hash2(r, k, semente + 9), b = hash2(r, k, semente + 10);
    mx[q] = (k + 0.5 + p.desl[r]) * cw; my[q] = (r + 0.5) * lh;
    const u = mx[q] / n, v = my[q] / n;
    // ondas: 3 pares de faixa preta e branca por ladrilho, senoide de um período na largura
    const onda = v * 3 + 0.2 * Math.sin(u * Math.PI * 2) + 0.06 * Math.sin(u * Math.PI * 4 + 1);
    if (onda - Math.floor(onda) < 0.5) {
      const L = 40 + a * 18; cR[q] = L; cG[q] = L * 0.98; cB[q] = L * (0.95 + b * 0.1); rg[q] = 0.6 + b * 0.14;
    } else {
      const L = 168 + a * 30; cR[q] = L; cG[q] = L * (0.96 + b * 0.02); cB[q] = L * (0.89 + b * 0.05); rg[q] = 0.46 + a * 0.18; clara[q] = 1;
      if (b > 0.92) { cR[q] *= 0.97; cG[q] *= 0.92; cB[q] *= 0.86; } // pedra amarelada
    }
    ix[q] = (hash2(r, k, semente + 12) - 0.5) * (1.4 / cw); iy[q] = (hash2(r, k, semente + 13) - 0.5) * (1.4 / cw);
  }
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  const junta = 1.05 * esc, meio = n / 2;
  for (let y = 0, i = 0, o = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++, o += 4) {
      const q = p.id[i], d = p.borda[i], s = sujo[i], g = hash2(x, y, semente);
      const j = junta * (0.7 + fino[i] * 0.9);
      if (d < j) {
        // junta: terra escura com areia
        const L = 58 + g * 24 - s * 14;
        cor[o] = L; cor[o + 1] = L * 0.9; cor[o + 2] = L * 0.76; cor[o + 3] = 255;
        alt[i] = -1.4; rug[i] = 0.95;
        continue;
      }
      // perto da junta a pedra escurece (sujeira e sombra) e desce (pedra arredondada); a branca encarde onde o sujo é forte
      const ao = 0.7 + 0.3 * suave(j, j + 4 * esc, d);
      const encardido = 1 - 0.24 * suave(0.45, 0.85, s) * clara[q];
      const f = ao * encardido * (0.94 + g * 0.12) * (0.95 + fino[i] * 0.1);
      cor[o] = cR[q] * f; cor[o + 1] = cG[q] * f; cor[o + 2] = cB[q] * f; cor[o + 3] = 255;
      let cx = x - mx[q], cy = y - my[q];
      if (cx > meio) cx -= n; else if (cx < -meio) cx += n;
      if (cy > meio) cy -= n; else if (cy < -meio) cy += n;
      alt[i] = 1.4 * Math.sqrt(suave(j, j + 5 * esc, d)) + cx * ix[q] + cy * iy[q] + (g - 0.5) * 0.2;
      rug[i] = rg[q] + (1 - encardido) * 0.8 + (g - 0.5) * 0.06;
    }
  }
  // chiclete: pontos escuros e lisos
  const rr = sorteador(semente + 77);
  for (let k = 0; k < 12; k++) {
    const cx = Math.floor(rr() * n), cy = Math.floor(rr() * n), R = (1.2 + rr() * 1.8) * esc, Ri = Math.ceil(R);
    for (let dy = -Ri; dy <= Ri; dy++) for (let dx = -Ri; dx <= Ri; dx++) {
      if (dx * dx + dy * dy > R * R) continue;
      const i = ((cy + dy) & m) * n + ((cx + dx) & m), o = i * 4;
      cor[o] = cor[o] * 0.45 + 16; cor[o + 1] = cor[o + 1] * 0.45 + 15; cor[o + 2] = cor[o + 2] * 0.45 + 14;
      rug[i] = 0.5; alt[i] += 0.3;
    }
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.pedra * 1000) / n, 2.5, n > 512);
}

// ---------------------------------------------------------------- granito

/** pintas de granito cinza: feldspato claro, quartzo acinzentado, mica preta */
function pintaGranito(g: number, g2: number): number {
  if (g2 > 0.93) return 0.62; // mica
  if (g2 < 0.1) return 1.2; // feldspato claro
  return 0.9 + g * 0.2;
}

/**
 * Lajes de granito cinza (praça, embasamento dos prédios, mureta): pintas minerais, cada laje com
 * seu tom, juntas com terra, sujeira junto da junta, quinas gastas e lascadas.
 * Ladrilho de 4 m no chão (6 fileiras de 4 lajes de 1 m, desencontradas).
 */
export function granito(n = 256, semente = 23): MapasChao {
  potencia2(n);
  const N = n * n, linhas = 6, colunas = 4, esc = n / 256;
  const p = pedrasEmFileiras(n, n, linhas, colunas, semente, 0.02, 0.01, 1.5 * esc);
  const manchas = ruidoValor(n, n, 24, 24, semente + 3), sujo = fbmLargo(n, n, 3, 3, semente + 4);
  const M = linhas * colunas, tom = new Float32Array(M), quente = new Float32Array(M), rl = new Float32Array(M);
  for (let q = 0; q < M; q++) { tom[q] = 0.92 + hash2(q, 1, semente) * 0.16; quente[q] = (hash2(q, 2, semente) - 0.5) * 0.05; rl[q] = 0.64 + (hash2(q, 3, semente) - 0.5) * 0.1; }
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  const junta = 0.8 * esc, larga = 2.5 * esc;
  for (let y = 0, i = 0, o = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++, o += 4) {
      const q = p.id[i], g = hash2(x, y, semente), g2 = hash2(x, y, semente + 1), d = p.borda[i];
      if (d < junta) { const L = 56 + g * 14; cor[o] = L; cor[o + 1] = L * 0.95; cor[o + 2] = L * 0.86; cor[o + 3] = 255; alt[i] = -2; rug[i] = 0.97; continue; }
      // quina lascada: a junta "come" a borda onde o ruído é alto
      const lasca = manchas[i] > 0.62 ? (manchas[i] - 0.62) * 7 * esc : 0;
      const junto = suave(junta, junta + lasca + larga, d);
      const f = tom[q] * pintaGranito(g, g2) * (0.93 + manchas[i] * 0.14) * (0.76 + 0.24 * junto) * (1 - 0.12 * suave(0.5, 0.85, sujo[i]));
      const L = 132 * f;
      cor[o] = L * (1 + quente[q]); cor[o + 1] = L * 0.985; cor[o + 2] = L * (0.95 - quente[q]); cor[o + 3] = 255;
      alt[i] = -1.6 * (1 - junto) * (1 - junto) + (g - 0.5) * 0.3;
      rug[i] = rl[q] + (1 - junto) * 0.2 + (g2 > 0.93 ? -0.15 : 0);
    }
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.granito * 1000) / n, 5);
}

// ---------------------------------------------------------------- bloquete

/**
 * Bloquete de concreto em espinha de peixe (peças de 20 × 10 cm, como nas ruas de pedra do
 * Centro): cada peça com seu tom (umas desbotadas), chanfro na borda, areia e terra na junta,
 * manchas largas. Ladrilho de 2 m (20 × 20 módulos de 10 cm; o desenho repete a cada 4 módulos).
 */
export function bloquete(n = 256, semente = 31): MapasChao {
  potencia2(n);
  const N = n * n, mods = 20, cs = n / mods, esc = n / 256;
  const manchas = fbmLargo(n, n, 4, 3, semente + 1), fino = ruidoValor(n, n, 64, 64, semente + 2);
  // tom de cada peça, pela célula âncora (canto de cima à esquerda da peça)
  const tom = new Float32Array(mods * mods), desbot = new Float32Array(mods * mods);
  for (let a = 0; a < mods; a++) for (let b = 0; b < mods; b++) { tom[b * mods + a] = hash2(a, b, semente); desbot[b * mods + a] = hash2(a, b, semente + 5); }
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  const junta = 0.6 * esc, chanfro = 2.2 * esc;
  for (let y = 0, i = 0, o = 0; y < n; y++) {
    const fy = y / cs, cy = Math.floor(fy);
    for (let x = 0; x < n; x++, i++, o += 4) {
      const fx = x / cs, cx = Math.floor(fx);
      // espinha de peixe: (cx - cy) mod 4 diz se a célula é a metade esquerda/direita de uma peça
      // deitada (0/1) ou a de cima/de baixo de uma em pé (2/3)
      const res = (cx - cy) & 3;
      let ax = cx, ay = cy, lx = 2, ly = 1;
      if (res === 1) ax = cx - 1; else if (res === 3) { lx = 1; ly = 2; } else if (res === 2) { ay = cy - 1; lx = 1; ly = 2; }
      const d = Math.min(fx - ax, ax + lx - fx, fy - ay, ay + ly - fy) * cs;
      const g = hash2(x, y, semente);
      if (d < junta) { const L = 68 + g * 26; cor[o] = L; cor[o + 1] = L * 0.94; cor[o + 2] = L * 0.84; cor[o + 3] = 255; alt[i] = -1.5; rug[i] = 0.97; continue; }
      const ip = (ay < 0 ? ay + mods : ay) * mods + (ax < 0 ? ax + mods : ax), hb = tom[ip], hb2 = desbot[ip];
      const ch = suave(junta, chanfro, d);
      let L = (82 + hb * 22 + (hb2 > 0.88 ? 16 : 0)) * (0.94 + g * 0.12) * (0.95 + fino[i] * 0.1) * (0.82 + 0.18 * ch);
      L *= 1 - 0.16 * suave(0.5, 0.85, manchas[i]);
      const q = (hb2 - 0.5) * 0.05;
      cor[o] = L * (1 + q); cor[o + 1] = L; cor[o + 2] = L * (0.96 - q); cor[o + 3] = 255;
      alt[i] = -1.4 * (1 - ch) + (g - 0.5) * 0.3 + (fino[i] - 0.5) * 0.4 + (hb - 0.5) * 0.5;
      rug[i] = 0.84 + (hb2 - 0.5) * 0.08 + (1 - ch) * 0.1;
    }
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.bloquete * 1000) / n, 4);
}

// ---------------------------------------------------------------- meio-fio

/**
 * Meio-fio de granito: peças de ~1 m (2 por ladrilho), pintas, quina de cima gasta e a parte de
 * baixo (v = 1, encostada na rua) suja de lama e escorrido. Ladrilho retangular (512 × 64): nas
 * laterais das peças u anda 2 m e v cobre a altura, então o pixel sai quase quadrado.
 */
export function meioFio(w = 512, h = 64, semente = 41): MapasChao {
  potencia2(w, h);
  const N = w * h;
  const p = pedrasEmFileiras(w, h, 1, 2, semente, 0.03, 0, 2);
  const escorre = ruidoValor(w, h, 96, 2, semente + 1), manchas = ruidoValor(w, h, 32, 4, semente + 2);
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  for (let y = 0, i = 0, o = 0; y < h; y++) {
    const v = y / (h - 1), quina = 1 - suave(0, 3, y);
    for (let x = 0; x < w; x++, i++, o += 4) {
      const g = hash2(x, y, semente), g2 = hash2(x, y, semente + 1), d = p.borda[i];
      const tom = 0.92 + hash2(p.id[i], 0, semente) * 0.14;
      // lama: mais forte embaixo, subindo em escorridos
      const lama = sat(suave(0.45, 1, v) * 1.1 + (escorre[i] - 0.5) * 0.9 * suave(0.2, 0.8, v)) * 0.85;
      const junta = d < 1.2 && y > 1 && y < h - 2;
      let L = junta ? 60 + g * 14 : 132 * tom * pintaGranito(g, g2) * (0.93 + manchas[i] * 0.14) * (1 + 0.08 * quina);
      L *= 1 - 0.55 * lama;
      cor[o] = L * (1 + 0.04 * lama); cor[o + 1] = L * (0.985 - 0.01 * lama); cor[o + 2] = L * (0.95 - 0.08 * lama); cor[o + 3] = 255;
      alt[i] = junta ? -1.5 : (g - 0.5) * 0.3 + (manchas[i] - 0.5) * 0.8 - 1.2 * quina;
      rug[i] = junta ? 0.95 : 0.7 + lama * 0.22 + (g2 > 0.93 ? -0.12 : 0) - 0.08 * quina;
    }
  }
  return fechar(w, h, cor, alt, rug, (LADRILHO_M.meioFio * 1000) / w, 4);
}

// ---------------------------------------------------------------- tinta de faixa

/**
 * Tinta de faixa gasta: branco (ou amarelo) não puro, lascas onde o pneu comeu a tinta e aparece
 * o asfalto (borda nítida, não borrão), poeira, sujeira de pneu, fendas do asfalto atravessando.
 * A tinta é mais lisa e um pouco mais alta que o asfalto, então a borda das lascas tem relevo.
 * Ladrilho de 4 m.
 */
export function tintaFaixa(tinta: readonly [number, number, number], n = 256, semente = 53): MapasChao {
  potencia2(n);
  const N = n * n, r = sorteador(semente);
  const gasto = fbmLargo(n, n, 10, 3, semente + 1, 2), sujo = fbmLargo(n, n, 3, 3, semente + 2, 2), poeira = ruidoValor(n, n, 64, 64, semente + 3);
  const marca = new Uint8Array(N);
  for (let k = 0; k < 3; k++) fenda(marca, n, n, r, Math.floor(40 + r() * 100), 0.2, 0.35, r() * n, r() * n, r() * Math.PI * 2);
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const y = (i / n) | 0, x = i - y * n, g = hash2(x, y, semente);
    // quanto de tinta sobrou (0 = asfalto à mostra): lascas de borda nítida, mais onde o ruído é baixo
    let t = suave(0.3, 0.33, gasto[i] + (poeira[i] - 0.5) * 0.16);
    if (g > 0.992) t *= 0.3;
    const s = (1 - 0.2 * suave(0.45, 0.85, sujo[i])) * (0.96 + g * 0.06) * (0.97 + poeira[i] * 0.06);
    const A = 52 + g * 14; // asfalto por baixo
    let R = A + (tinta[0] * s - A) * t, G = A + (tinta[1] * s - A) * t, B = A * 1.03 + (tinta[2] * s - A * 1.03) * t;
    if (marca[i]) { const k = marca[i] === 2 ? 0.45 : 0.7; R *= k; G *= k; B *= k; }
    cor[o] = R; cor[o + 1] = G; cor[o + 2] = B; cor[o + 3] = 255;
    alt[i] = t * 0.5 + (g - 0.5) * 0.25 - (marca[i] ? 1.5 : 0);
    rug[i] = 0.9 - 0.36 * t + (1 - s) * 0.5 + (marca[i] ? 0.05 : 0);
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.faixa * 1000) / n, 8);
}

// ---------------------------------------------------------------- grama

/** ajustes da grama: o canteiro e o leito do VLT usam a mesma receita com números diferentes */
export interface ReceitaGrama {
  /** fios tentados por pixel */
  densidade: number;
  /** comprimento do fio, em cm (mínimo e variação) */
  fio: readonly [number, number];
  /** quanto de terra aparece (0 a 1) */
  terra: number;
  /** pedrisco na terra (fração dos pixels) */
  brita: number;
  /** verde base (sRGB) */
  verde: readonly [number, number, number];
  /** quanto amarela nas partes secas (0 a 1) */
  seca: number;
}

export const GRAMA: ReceitaGrama = { densidade: 0.3, fio: [4, 5], terra: 0.16, brita: 0.004, verde: [70, 104, 42], seca: 0.75 };
export const LEITO_VLT: ReceitaGrama = { densidade: 0.34, fio: [3, 3], terra: 0.1, brita: 0.03, verde: [66, 100, 42], seca: 0.5 };

/**
 * Grama em fios: fundo escuro de palha e terra, touceiras (o ruído decide onde tem mais fio),
 * partes secas palha, e dezenas de milhares de fios curtos desenhados um a um, mais claros na
 * ponta e mais altos que o fundo (o relevo dá o brilho picado da grama). Ladrilho de 4 m.
 */
export function grama(receita: ReceitaGrama = GRAMA, n = 256, semente = 61): MapasChao {
  potencia2(n);
  const N = n * n, m = n - 1, r = sorteador(semente), pxCm = (LADRILHO_M.grama * 100) / n;
  const touceira = fbmLargo(n, n, 6, 4, semente + 1), seco = fbmLargo(n, n, 3, 3, semente + 2);
  const [vr, vg, vb] = receita.verde;
  const cor = new Uint8ClampedArray(N * 4), alt = new Float32Array(N), rug = new Float32Array(N);
  // fundo: palha verde-escura à sombra dos fios, com terra onde a touceira é rala
  for (let i = 0; i < N; i++) {
    const y = (i / n) | 0, x = i - y * n, g = hash2(x, y, semente);
    const terra = suave(0.62 - receita.terra, 0.8 - receita.terra * 0.5, 1 - touceira[i]);
    const s = suave(0.5, 0.8, seco[i]) * receita.seca;
    let r0 = vr * 0.55 + s * 22, g0 = vg * 0.52 + s * 10, b0 = vb * 0.55 + s * 2;
    r0 += (72 - r0) * terra; g0 += (60 - g0) * terra; b0 += (45 - b0) * terra;
    const f = 0.8 + g * 0.35;
    const o = i * 4;
    cor[o] = r0 * f; cor[o + 1] = g0 * f; cor[o + 2] = b0 * f; cor[o + 3] = 255; alt[i] = (g - 0.5) * 0.4 - terra; rug[i] = 0.96 + terra * 0.04;
    if (terra > 0.3 && hash2(x, y, semente + 9) < receita.brita) { const L = 92 + g * 50; cor[o] = L; cor[o + 1] = L * 0.96; cor[o + 2] = L * 0.9; alt[i] += 1.2; rug[i] = 0.82; }
  }
  // fios: lugar sorteado, aceito conforme a touceira; uma linha curta, mais clara e mais alta na ponta
  const tentativas = Math.floor(N * receita.densidade);
  for (let k = 0; k < tentativas; k++) {
    const x0 = r() * n, y0 = r() * n, i0 = (Math.floor(y0) & m) * n + (Math.floor(x0) & m);
    if (r() > touceira[i0] * 1.6 - 0.2) continue;
    const ang = r() * Math.PI * 2, len = (receita.fio[0] + r() * receita.fio[1]) / pxCm;
    const s = suave(0.5, 0.8, seco[i0]) * receita.seca, tom = 0.78 + r() * 0.44, vv = (r() - 0.5) * 14;
    const fr = (vr + vv * 0.5 + s * 40) * tom, fg = (vg + vv + s * 14) * tom, fb = (vb + s * 14) * tom;
    const dx = Math.cos(ang), dy = Math.sin(ang), h0 = 0.3 + r() * 0.8, passos = Math.max(2, Math.round(len));
    for (let t = 0; t < passos; t++) {
      const i = (Math.floor(y0 + dy * t + 0.5) & m) * n + (Math.floor(x0 + dx * t + 0.5) & m);
      const q = t / passos, a = h0 + q * 2;
      if (a < alt[i]) continue; // um fio mais alto já passou aqui
      const luz = 0.7 + q * 0.45;
      cor[i * 4] = fr * luz; cor[i * 4 + 1] = fg * luz; cor[i * 4 + 2] = fb * luz; alt[i] = a; rug[i] = 0.86 + tom * 0.1;
    }
  }
  return fechar(n, n, cor, alt, rug, (LADRILHO_M.grama * 1000) / n, 3);
}

// ---------------------------------------------------------------- pedido por nome

/** chãos que o material sabe pedir (o nome é o da malha do bloco, menos "pedra" = calçada) */
export type NomeChao = 'asfalto' | 'pedra' | 'granito' | 'bloquete' | 'meiofio' | 'faixa' | 'faixa_am' | 'grama' | 'vlt_leito';

/** tinta branca e amarela da sinalização (sRGB, longe do branco puro e do amarelo saturado) */
export const TINTA_BRANCA = [212, 210, 202] as const;
export const TINTA_AMARELA = [190, 150, 54] as const;

/** lado do mapa de cor de cada chão no detalhe 1 (celular); o detalhe 2 dobra */
const TAMANHO: Record<NomeChao, readonly [number, number]> = {
  asfalto: [512, 512], pedra: [512, 512], granito: [256, 256], bloquete: [256, 256], meiofio: [512, 64],
  faixa: [256, 256], faixa_am: [256, 256], grama: [256, 256], vlt_leito: [256, 256],
};

/**
 * Tamanho dos mapas de um chão (cor e relevo/rugosidade) antes de gerar: o material cria as texturas
 * já no tamanho final, pinta de uma cor lisa e troca só os pixels quando a geração termina.
 */
export function tamanhoChao(nome: NomeChao, detalhe: 1 | 2): { w: number; h: number; nw: number; nh: number } {
  const [w0, h0] = TAMANHO[nome], w = w0 * detalhe, h = h0 * detalhe;
  const metade = (nome === 'asfalto' || nome === 'pedra') && w > 512;
  return { w, h, nw: metade ? w >> 1 : w, nh: metade ? h >> 1 : h };
}

/**
 * Cor média (sRGB) e rugosidade média de cada chão: pintam a textura enquanto a de verdade é
 * gerada (numa thread à parte), para o chão não piscar de outra cor.
 */
export const MEDIA_CHAO: Record<NomeChao, { cor: readonly [number, number, number]; rug: number }> = {
  asfalto: { cor: [55, 55, 55], rug: 0.84 }, pedra: { cor: [78, 74, 68], rug: 0.76 }, granito: { cor: [123, 120, 115], rug: 0.68 },
  bloquete: { cor: [88, 88, 84], rug: 0.88 }, meiofio: { cor: [112, 109, 104], rug: 0.74 }, faixa: { cor: [187, 185, 179], rug: 0.6 },
  faixa_am: { cor: [165, 132, 52], rug: 0.61 }, grama: { cor: [60, 76, 35], rug: 0.97 }, vlt_leito: { cor: [56, 72, 34], rug: 0.96 },
};

/** gera os mapas de um chão pelo nome (é o que a thread de fundo chama) */
export function gerarChao(nome: NomeChao, detalhe: 1 | 2 = 1): MapasChao {
  const { w, h } = tamanhoChao(nome, detalhe);
  switch (nome) {
    case 'asfalto': return asfalto(w);
    case 'pedra': return pedraPortuguesa(w);
    case 'granito': return granito(w);
    case 'bloquete': return bloquete(w);
    case 'meiofio': return meioFio(w, h);
    case 'faixa': return tintaFaixa(TINTA_BRANCA, w);
    case 'faixa_am': return tintaFaixa(TINTA_AMARELA, w, 59);
    case 'grama': return grama(GRAMA, w);
    case 'vlt_leito': return grama(LEITO_VLT, w, 67);
  }
}
