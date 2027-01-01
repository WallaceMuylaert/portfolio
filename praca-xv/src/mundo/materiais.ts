// Materiais dos blocos 3D do mapa. Os blocos chegam sem material: cada malha tem um nome
// (asfalto, granito, col3, loja1...). Aqui cada nome ganha cor, rugosidade e, quando faz
// sentido, uma textura desenhada por código (janelas, vitrines, pedra portuguesa, telhas).
// As UVs dos blocos já vêm em unidades do mundo: fachada = 1 vão por 1 andar, chão ≈ metros.
import { CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

type Desenho = (g: CanvasRenderingContext2D, t: number) => void;

function textura(desenho: Desenho, tamanho = 128, repetir = 1): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = tamanho;
  desenho(c.getContext('2d')!, tamanho);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.repeat.set(repetir, repetir);
  return t;
}

function ruido(g: CanvasRenderingContext2D, t: number, base: string, n: number, cores: string[], tam = 2) {
  g.fillStyle = base; g.fillRect(0, 0, t, t);
  let s = 1234567;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { g.fillStyle = cores[Math.floor(r() * cores.length)]; g.fillRect(r() * t, r() * t, tam, tam); }
}

const janelaColonial: Desenho = (g, t) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, t, t);
  g.fillStyle = '#e4e0d6'; g.fillRect(0, t * 0.9, t, t * 0.1);
  g.fillStyle = '#f8f6f0'; g.fillRect(t * 0.27, t * 0.12, t * 0.46, t * 0.72);
  g.fillStyle = '#4f6066';
  g.beginPath(); g.moveTo(t * 0.33, t * 0.8); g.lineTo(t * 0.33, t * 0.3); g.quadraticCurveTo(t * 0.5, t * 0.14, t * 0.67, t * 0.3); g.lineTo(t * 0.67, t * 0.8); g.fill();
  g.strokeStyle = '#33403f'; g.lineWidth = t * 0.025;
  g.beginPath(); g.moveTo(t * 0.5, t * 0.22); g.lineTo(t * 0.5, t * 0.8); g.moveTo(t * 0.33, t * 0.52); g.lineTo(t * 0.67, t * 0.52); g.stroke();
  // sacada de ferro
  g.fillStyle = '#2d332f'; g.fillRect(t * 0.24, t * 0.8, t * 0.52, t * 0.04);
};
const janelaModerna: Desenho = (g, t) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, t, t);
  g.fillStyle = '#5a6f80'; g.fillRect(t * 0.08, t * 0.18, t * 0.84, t * 0.62);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(t * 0.08, t * 0.18, t * 0.3, t * 0.62);
  g.fillStyle = '#d9dcde'; g.fillRect(t * 0.49, t * 0.18, t * 0.02, t * 0.62);
};
const vitrine: Desenho = (g, t) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, t, t);
  g.fillStyle = '#2a3238'; g.fillRect(t * 0.06, t * 0.12, t * 0.88, t * 0.88);
  g.fillStyle = '#7d8f99'; g.fillRect(t * 0.1, t * 0.2, t * 0.38, t * 0.75);
  g.fillStyle = '#3b2a20'; g.fillRect(t * 0.56, t * 0.2, t * 0.34, t * 0.8);
  g.fillStyle = '#c9c4b8'; g.fillRect(0, 0, t, t * 0.12);
};
const pedraPortuguesa: Desenho = (g, t) => {
  ruido(g, t, '#ece6da', 900, ['#e0d9cb', '#f6f2ea', '#d6cfc0'], 3);
  g.strokeStyle = '#4a4744'; g.lineWidth = t * 0.07;
  for (let y = -t / 4; y < t * 1.25; y += t / 4) {
    g.beginPath();
    for (let x = 0; x <= t; x += 4) g.lineTo(x, y + Math.sin((x / t) * Math.PI * 2) * t * 0.07);
    g.stroke();
  }
};
const granito: Desenho = (g, t) => {
  ruido(g, t, '#a8a49d', 2600, ['#8f8a83', '#c3beb5', '#77736d', '#b5b0a8'], 2);
  g.strokeStyle = 'rgba(60,58,55,0.35)'; g.lineWidth = 1.5;
  for (let k = 0; k <= t; k += t / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, t); g.moveTo(0, k); g.lineTo(t, k); g.stroke(); }
};
const asfalto: Desenho = (g, t) => ruido(g, t, '#3d3e41', 1800, ['#333437', '#47484b', '#2c2d30', '#505154'], 2);
const telha: Desenho = (g, t) => {
  g.fillStyle = '#9c4f32'; g.fillRect(0, 0, t, t);
  for (let y = 0; y < t; y += t / 8) {
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y + t / 8 - 3, t, 3);
    for (let x = (y / (t / 8)) % 2 ? t / 16 : 0; x < t; x += t / 8) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, y, t / 16, t / 8 - 3); }
  }
};
const bloquete: Desenho = (g, t) => {
  ruido(g, t, '#8c8780', 500, ['#7e7973', '#9a958d'], 2);
  g.strokeStyle = '#6a665f'; g.lineWidth = 2;
  for (let y = 0; y < t; y += t / 4) for (let x = (y / (t / 4)) % 2 ? t / 8 : 0; x < t; x += t / 4) g.strokeRect(x, y, t / 4, t / 4);
};

/**
 * Máscara de janelas acesas à noite: um ladrilho de 3 por 3 vãos (a textura repete a cada 3
 * janelas), com umas acesas e outras não, em tons quentes e frios. `vidro` é o retângulo do
 * vidro dentro de um vão (x0, y0, x1, y1 em frações).
 */
function mascaraJanelas(vidro: [number, number, number, number], semente: number): Desenho {
  return (g, t) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, t, t);
    let s = semente;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const c = t / 3;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      if (r() < 0.45) continue; // apagada
      const quente = r() < 0.8;
      g.fillStyle = quente ? `hsl(${34 + r() * 12}, 90%, ${55 + r() * 20}%)` : `hsl(205, 50%, ${60 + r() * 15}%)`;
      g.fillRect(i * c + vidro[0] * c, j * c + vidro[1] * c, (vidro[2] - vidro[0]) * c, (vidro[3] - vidro[1]) * c);
    }
  };
}

const FACHADA = ['#efe6d2', '#e6cfa6', '#d8e0d4', '#f1d9c9', '#cfd9e6', '#f3e7bd', '#e2c3b0', '#d6d2c4', '#c8d6c8', '#ead9e0'];

export class Materiais {
  private cache = new Map<string, MeshStandardMaterial>();
  private tex: Record<string, Texture> = {};
  readonly luzes: MeshStandardMaterial[] = [];
  /** fachadas com janelas que acendem à noite */
  readonly janelas: MeshStandardMaterial[] = [];
  /** nitidez das texturas vistas de lado (chão e fachadas ao longe): filtro anisotrópico do nível de gráfico */
  nitidez(n: number) { for (const t of Object.values(this.tex)) if (t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } this.anisotropia = n; }
  private anisotropia = 4;
  /** acende as janelas (0 de dia, 1 à noite) */
  noite(k: number) { for (const m of this.janelas) m.emissiveIntensity = k * 1.4; }
  private acesas(m: MeshStandardMaterial, nome: string, vidro: [number, number, number, number], semente: number) {
    m.emissive = new Color('#ffffff');
    m.emissiveMap = this.t(`noite_${nome}`, mascaraJanelas(vidro, semente), 1 / 3);
    m.emissiveIntensity = 0;
    this.janelas.push(m);
    return m;
  }

  private t(nome: string, d: Desenho, rep = 1) { const t = (this.tex[nome] ??= textura(d, 128, rep)); t.anisotropy = this.anisotropia; return t; }

  /** material para o nome da malha (a parte antes de "__") */
  /** chão molhado: piso mais escuro e brilhante (reflete o céu), na medida da chuva (0 a 1) */
  private secos = new Map<MeshStandardMaterial, { r: number; cor: Color }>();
  private molhado = 0;
  molhar(intensidade: number) {
    const w = Math.min(1, intensidade);
    if (Math.abs(w - this.molhado) < 0.02) return;
    this.molhado = w;
    for (const [nome, m] of this.cache) {
      if (!/^(calcada|granito|asfalto|faixa|bloquete|pedra|chao|meiofio)/.test(nome)) continue;
      let seco = this.secos.get(m);
      if (!seco) this.secos.set(m, (seco = { r: m.roughness, cor: m.color.clone() }));
      m.roughness = seco.r * (1 - 0.65 * w);
      m.color.copy(seco.cor).multiplyScalar(1 - 0.32 * w);
    }
  }

  para(nomeMalha: string): MeshStandardMaterial {
    const nome = nomeMalha.split('__')[0];
    let m = this.cache.get(nome);
    if (!m) { m = this.criar(nome); m.name = nome; this.cache.set(nome, m); }
    return m;
  }

  private criar(n: string): MeshStandardMaterial {
    const M = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
    const col = /^col(\d)$/.exec(n);
    if (col) return this.acesas(M({ color: FACHADA[+col[1] % FACHADA.length], map: this.t('janela', janelaColonial) }), `col${+col[1] % 3}`, [0.33, 0.2, 0.67, 0.8], 11 + (+col[1] % 3) * 7);
    const mod = /^mod(\d)$/.exec(n);
    if (mod) return this.acesas(M({ color: ['#c9cdd1', '#b7c3cc', '#d9d4c9', '#a9b4b9'][+mod[1] % 4], map: this.t('moderna', janelaModerna), roughness: 0.5, metalness: 0.15 }), `mod${+mod[1] % 3}`, [0.08, 0.18, 0.92, 0.8], 29 + (+mod[1] % 3) * 13);
    const loja = /^loja(\d)$/.exec(n);
    if (loja) return this.acesas(M({ color: ['#f2ece0', '#e8d9c2', '#dfe6e8', '#f0e2d0'][+loja[1] % 4], map: this.t('vitrine', vitrine) }), `loja${+loja[1] % 2}`, [0.1, 0.2, 0.48, 0.95], 41 + (+loja[1] % 2) * 5);
    switch (n) {
      case 'calcada': return M({ map: this.t('pedra', pedraPortuguesa, 0.5), roughness: 0.9 });
      case 'granito': return M({ map: this.t('granito', granito, 0.25), roughness: 0.7 });
      case 'asfalto': return M({ map: this.t('asfalto', asfalto, 0.25), roughness: 0.92 });
      case 'bloquete': return M({ map: this.t('bloquete', bloquete, 0.5) });
      case 'faixa': return M({ color: '#f2f1ea', roughness: 0.6 });
      case 'meiofio': return M({ color: '#b9b4aa' });
      case 'grama': return M({ color: '#5d8a43', roughness: 1 });
      case 'vlt_leito': return M({ color: '#6b8a4e', roughness: 1 });
      case 'telha': return M({ map: this.t('telha', telha, 0.25), roughness: 0.8 });
      case 'telha_escura': return M({ color: '#7c6a5c', map: this.t('telha', telha, 0.25) });
      case 'laje': case 'marquise': return M({ color: '#a7a39b' });
      case 'tronco': return M({ color: '#5a4332', roughness: 1 });
      case 'folha': return M({ color: '#3f6a34', roughness: 0.95 });
      case 'folha2': return M({ color: '#55803d', roughness: 0.95 });
      case 'paco_terreo': return M({ color: '#f3efe6', map: this.t('vitrine', vitrine) });
      case 'paco_alto': return M({ color: '#f6f2ea', map: this.t('janela', janelaColonial) });
      case 'ocre_paco': return M({ color: '#c99a52' });
      case 'nicho': case 'pedra_igreja': case 'escultura': return M({ color: '#d6cdb9', roughness: 0.8 });
      case 'igreja_fachada': return M({ color: '#f1ece0', map: this.t('janela', janelaColonial) });
      case 'convento': return M({ color: '#f2eee4', map: this.t('janela', janelaColonial) });
      case 'convento_terreo': return M({ color: '#ece6d8', map: this.t('vitrine', vitrine) });
      case 'convento_topo': return M({ color: '#e7e0d0' });
      case 'pge': return M({ color: '#ece6da', map: this.t('janela', janelaColonial) });
      case 'pge_terreo': return M({ color: '#e5ddcf', map: this.t('vitrine', vitrine) });
      case 'azul_pge': case 'brasao_azul': return M({ color: '#2f4f86' });
      case 'creme_pge': return M({ color: '#efe3c6' });
      case 'ouro_pge': case 'dourado': return M({ color: '#c9a13f', metalness: 0.7, roughness: 0.35 });
      case 'bronze': return M({ color: '#5b4a35', metalness: 0.7, roughness: 0.4 });
      case 'aco': return M({ color: '#9ea4a8', metalness: 0.8, roughness: 0.35 });
      case 'ferro_verde': return M({ color: '#24402f', metalness: 0.4, roughness: 0.5 });
      case 'orelhao': return M({ color: '#e07b22', roughness: 0.6 });
      case 'laranja': return M({ color: '#e27a2a' });
      case 'madeira': return M({ color: '#7a5233' });
      case 'porta': return M({ color: '#4a3222' });
      case 'preto': return M({ color: '#1d1d1d' });
      case 'vidro_claro': case 'vidro_pge': return M({ color: '#9fb6c3', metalness: 0.3, roughness: 0.1 });
      case 'vidro_escuro': return M({ color: '#26323a', metalness: 0.3, roughness: 0.1 });
      case 'luz': { const m = M({ color: '#fff6dc', emissive: new Color('#ffd98a'), emissiveIntensity: 0.2 }); this.luzes.push(m); return m; }
      case 'sinal_vermelho': return M({ color: '#5a0d0d', emissive: new Color('#ff2a1a'), emissiveIntensity: 1.2 });
      case 'sinal_verde': return M({ color: '#0d4a1c', emissive: new Color('#2aff6a'), emissiveIntensity: 1.2 });
      default: {
        // nome desconhecido: cor estável tirada do próprio nome, para ninguém sair branco
        let h = 0;
        for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        return M({ color: new Color().setHSL((h % 360) / 360, 0.15, 0.7) });
      }
    }
  }

  /** nomes que são chão (não fazem sombra) */
  static plano(nome: string) { return /^(calcada|asfalto|faixa|grama|bloquete|meiofio|vlt_leito)/.test(nome); }
}
