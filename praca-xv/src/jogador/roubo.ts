// Roubo de carro, em etapas: o jogador vai até a porta do motorista, abre, puxa o motorista
// para fora (ele cai e depois foge ou reclama) e entra. Só a sequência e o tempo de cada
// etapa; quem chama move o corpo, toca as animações e registra o crime.

export type FaseRoubo = 'ir' | 'abrir' | 'puxar' | 'entrar' | 'fim';

/** duração de cada etapa (s); "ir" é o máximo para chegar na porta */
export const TEMPOS_ROUBO = { ir: 1.8, abrir: 0.45, puxar: 0.75, entrar: 0.5 } as const;

export interface PoseVeiculo { x: number; z: number; rumo: number; mx: number; mz: number }

/** a porta do motorista: lado esquerdo do veículo, um pouco à frente do meio, do lado de fora */
export function portaDoMotorista(c: PoseVeiculo, folga = 0.55): { x: number; z: number; dentroX: number; dentroZ: number; olhar: number } {
  const lx = Math.cos(c.rumo), lz = -Math.sin(c.rumo), fx = Math.sin(c.rumo), fz = Math.cos(c.rumo);
  const frente = c.mz * 0.2;
  return {
    x: c.x + lx * (c.mx + folga) + fx * frente, z: c.z + lz * (c.mx + folga) + fz * frente,
    dentroX: c.x + lx * (c.mx * 0.35) + fx * frente, dentroZ: c.z + lz * (c.mx * 0.35) + fz * frente,
    // de frente para a porta (olhando para dentro do carro)
    olhar: Math.atan2(-lx, -lz),
  };
}

export class RouboCarro {
  fase: FaseRoubo = 'ir';
  /** tempo na etapa atual */
  t = 0;
  /** porta: 0 fechada, 1 aberta */
  porta = 0;

  /**
   * Avança a sequência. `naPorta`: o jogador já está na porta. Devolve o que acabou de
   * acontecer neste passo (para quem chama tocar som, criar o motorista caído, entrar...).
   */
  passo(dt: number, naPorta: boolean): 'abriu' | 'puxou' | 'entrou' | null {
    this.t += dt;
    switch (this.fase) {
      case 'ir':
        if (naPorta || this.t >= TEMPOS_ROUBO.ir) { this.fase = 'abrir'; this.t = 0; }
        return null;
      case 'abrir':
        this.porta = Math.min(1, this.t / TEMPOS_ROUBO.abrir);
        if (this.t >= TEMPOS_ROUBO.abrir) { this.fase = 'puxar'; this.t = 0; return 'abriu'; }
        return null;
      case 'puxar':
        if (this.t >= TEMPOS_ROUBO.puxar) { this.fase = 'entrar'; this.t = 0; return 'puxou'; }
        return null;
      case 'entrar':
        this.porta = 1 - Math.min(1, this.t / TEMPOS_ROUBO.entrar);
        if (this.t >= TEMPOS_ROUBO.entrar) { this.fase = 'fim'; this.porta = 0; return 'entrou'; }
        return null;
      default:
        return null;
    }
  }

  get acabou() { return this.fase === 'fim'; }
}
