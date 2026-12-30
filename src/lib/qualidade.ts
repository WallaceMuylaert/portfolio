// Qualidade adaptativa do PC em 3D, como os jogos fazem: todo aparelho vê o 3D,
// e cada um recebe o tanto de detalhe que aguenta sem travar a página.
// Começa por um palpite (placa de vídeo, toque, núcleos, memória) e depois ajusta pelo tempo real de cada quadro.

export interface Nivel {
  nome: 'leve' | 'medio' | 'alto';
  dpr: number; // teto de pixels por ponto da tela
  brilho: boolean; // pós-processamento com bloom
  amostras: number; // antisserrilhado no pós-processamento
  fps: number;
}

export const NIVEIS: readonly Nivel[] = [
  { nome: 'leve', dpr: 0.75, brilho: false, amostras: 0, fps: 30 },
  { nome: 'medio', dpr: 1.25, brilho: true, amostras: 0, fps: 60 },
  { nome: 'alto', dpr: 2, brilho: true, amostras: 4, fps: 60 },
];

export interface Aparelho {
  placa?: string; // nome da placa de vídeo que o navegador informa
  lenta: boolean; // o navegador avisou que a placa é emulada (failIfMajorPerformanceCaveat)
  toque: boolean;
  nucleos?: number;
  memoria?: number; // GB, só o Chrome informa
}

const EMULADA = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

export function nivelInicial(a: Aparelho): number {
  if (a.lenta || (a.placa && EMULADA.test(a.placa))) return 0;
  if ((a.nucleos ?? 8) <= 2 || (a.memoria ?? 8) <= 2) return 0;
  if (a.toque || (a.nucleos ?? 8) <= 4 || (a.memoria ?? 8) <= 4) return 1;
  return 2;
}

// Sem placa de vídeo de verdade (o navegador desenha o 3D no processador): montar a cena trava a página por segundos.
export const semPlaca = (a: Aparelho) => a.lenta || !!(a.placa && EMULADA.test(a.placa));

// Olha o aparelho com um canvas descartável, antes de criar a cena.
export function sondaAparelho(): Aparelho {
  const toque = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const base = { toque, nucleos: nav.hardwareConcurrency, memoria: nav.deviceMemory };
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return { ...base, lenta: true };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const placa = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : undefined;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ...base, placa, lenta: false };
  } catch {
    return { ...base, lenta: true };
  }
}

// Recebe o intervalo entre quadros e o tempo que cada quadro segurou a página.
// Se a média de uma janela passar do limite, pede para descer um degrau. Nunca sobe de novo: evita ficar oscilando.
// Os primeiros quadros depois de começar ou voltar à tela são ignorados: neles o aparelho ainda está se arrumando.
export function criaRitmo(janela = 30, aquecimento = 10) {
  let soma = 0, custo = 0, n = 0, pula = aquecimento;
  return {
    mede(intervaloMs: number, custoMs: number, fps: number): 'desce' | null {
      if (pula > 0) { pula--; return null; }
      soma += intervaloMs; custo += custoMs; n++;
      if (n < janela) return null;
      const media = soma / n, segura = custo / n;
      soma = custo = n = 0;
      return media > (1000 / fps) * 1.5 || segura > 22 ? 'desce' : null;
    },
    zera() { soma = custo = n = 0; pula = aquecimento; },
  };
}
