// Interpolação de quadro: a física anda em passos fixos de 1/60 s e a tela desenha no ritmo
// dela (60, 90, 120 Hz, ou com quadros atrasados). Sem interpolar, num quadro a física dá
// zero passos e no outro dá dois, e o que se mexe anda "aos trancos" (a câmera trepida junto).
// Aqui guardamos a pose antes de cada passo e desenhamos entre a anterior e a atual.
// Padrão clássico "Fix your timestep" (Glenn Fiedler).

export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }

export function lerpPose(a: Pose, b: Pose, t: number, saida: Pose): Pose {
  saida.x = a.x + (b.x - a.x) * t; saida.y = a.y + (b.y - a.y) * t; saida.z = a.z + (b.z - a.z) * t;
  // slerp curto (nlerp basta para a diferença de um passo de física)
  let bx = b.qx, by = b.qy, bz = b.qz, bw = b.qw;
  if (a.qx * bx + a.qy * by + a.qz * bz + a.qw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
  const qx = a.qx + (bx - a.qx) * t, qy = a.qy + (by - a.qy) * t, qz = a.qz + (bz - a.qz) * t, qw = a.qw + (bw - a.qw) * t;
  const l = Math.hypot(qx, qy, qz, qw) || 1;
  saida.qx = qx / l; saida.qy = qy / l; saida.qz = qz / l; saida.qw = qw / l;
  return saida;
}

/** guarda a pose anterior de cada coisa (por id) e devolve a pose desenhada */
export class Interpolador {
  private antes = new Map<number | string, Pose>();
  private tmp: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };

  /** chamar ANTES de cada passo da física, com a pose atual */
  guardar(id: number | string, p: Pose) {
    let a = this.antes.get(id);
    if (!a) this.antes.set(id, (a = { ...p }));
    else Object.assign(a, p);
  }

  /** pose para desenhar: `t` = quanto do próximo passo já passou (0 a 1) */
  desenhar(id: number | string, atual: Pose, t: number): Pose {
    const a = this.antes.get(id);
    if (!a) return Object.assign(this.tmp, atual);
    // teleporte (sentou num carro, nasceu em outro lugar): não arrasta pelo caminho
    if (Math.abs(a.x - atual.x) + Math.abs(a.z - atual.z) > 6) return Object.assign(this.tmp, atual);
    return lerpPose(a, atual, t, this.tmp);
  }

  esquecer(id: number | string) { this.antes.delete(id); }
  limparMenos(vivos: Set<number | string>) { for (const id of this.antes.keys()) if (!vivos.has(id)) this.antes.delete(id); }
}

/** simula o laço do jogo: render em `fpsTela` e física em passos fixos; devolve as posições desenhadas */
export function simularLaco(fpsTela: number, segundos: number, velocidade: number, interpolar: boolean, tremor = 0): number[] {
  const PASSO = 1 / 60;
  let acumulado = 0, x = 0, xAntes = 0;
  const desenhado: number[] = [];
  let semente = 1;
  const r = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  for (let t = 0; t < segundos; t += 1 / fpsTela) {
    acumulado += 1 / fpsTela + (r() - 0.5) * tremor;
    while (acumulado >= PASSO) { xAntes = x; x += velocidade * PASSO; acumulado -= PASSO; }
    desenhado.push(interpolar ? xAntes + (x - xAntes) * (acumulado / PASSO) : x);
  }
  return desenhado;
}
