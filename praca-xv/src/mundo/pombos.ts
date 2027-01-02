// Pombos da praça: bandos no chão que ciscam, levantam voo juntos quando alguém passa correndo
// (ou um carro chega perto), dão uma volta no ar e pousam de novo perto de onde estavam.
//
// No chão cada pombo anda à toa em volta do ponto do bando; no ar segue regras de bando
// ("boids": separação, alinhamento e coesão) mais uma volta em torno do ponto de pouso.
// Só números: o desenho (uma malha instanciada) fica no jogo. Barato: 80 pombos custam
// menos de 0,1 ms por quadro.

export type EstadoPombo = 'chao' | 'voando';

export interface Pombo { x: number; y: number; z: number; vx: number; vy: number; vz: number; rumo: number; estado: EstadoPombo; tempo: number }

export interface Perigo { x: number; z: number; velocidade: number }

export const POMBOS = {
  /** quem chega a menos disso correndo (ou de carro) espanta o bando */
  raioSusto: 4.5,
  /** velocidade a partir da qual espanta (m/s): andar não espanta, correr espanta */
  velSusto: 2.4,
  alturaVoo: 7,
  /** segundos no ar antes de pousar */
  tempoNoAr: 6,
};

export class Bando {
  readonly pombos: Pombo[] = [];
  readonly cx: number;
  readonly cz: number;
  estado: EstadoPombo = 'chao';
  private r: () => number;
  private t = 0;

  constructor(cx: number, cz: number, n: number, semente = 1, andavel: (x: number, z: number) => boolean = () => true) {
    this.cx = cx; this.cz = cz;
    let s = semente * 9301 + 49297;
    this.r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0, tentativas = 0; i < n && tentativas < n * 20; tentativas++) {
      const a = this.r() * Math.PI * 2, d = Math.sqrt(this.r()) * 3;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!andavel(x, z)) continue;
      this.pombos.push({ x, y: 0, z, vx: 0, vy: 0, vz: 0, rumo: this.r() * Math.PI * 2, estado: 'chao', tempo: this.r() * 2 });
      i++;
    }
  }

  /** espanta o bando inteiro (cada pombo decola com um pouco de atraso, como de verdade) */
  espantar(de: { x: number; z: number }) {
    if (this.estado === 'voando') return;
    this.estado = 'voando'; this.t = 0;
    for (const p of this.pombos) {
      const dx = p.x - de.x, dz = p.z - de.z, d = Math.hypot(dx, dz) || 1;
      p.estado = 'voando';
      p.vx = (dx / d) * 4 + (this.r() - 0.5) * 2; p.vz = (dz / d) * 4 + (this.r() - 0.5) * 2; p.vy = 4 + this.r() * 2;
      p.tempo = this.r() * 0.3;
    }
  }

  passo(dt: number, perigos: Perigo[]) {
    this.t += dt;
    if (this.estado === 'chao') {
      for (const g of perigos) {
        if (g.velocidade < POMBOS.velSusto) continue;
        if (this.pombos.some((p) => Math.hypot(p.x - g.x, p.z - g.z) < POMBOS.raioSusto)) { this.espantar(g); break; }
      }
    }
    for (const p of this.pombos) {
      if (p.estado === 'chao') {
        // cisca: anda um pouquinho, para, bica o chão
        p.tempo -= dt;
        if (p.tempo <= 0) {
          p.tempo = 0.6 + this.r() * 2;
          const volta = Math.hypot(p.x - this.cx, p.z - this.cz) > 3;
          p.rumo = volta ? Math.atan2(this.cx - p.x, this.cz - p.z) : p.rumo + (this.r() - 0.5) * 2;
          const anda = this.r() < 0.6 ? 0.35 : 0;
          p.vx = Math.sin(p.rumo) * anda; p.vz = Math.cos(p.rumo) * anda;
        }
        p.x += p.vx * dt; p.z += p.vz * dt; p.y = 0;
        continue;
      }
      // no ar: bando (separação, alinhamento, coesão) + volta em torno do ponto + altura
      if (p.tempo > 0) { p.tempo -= dt; continue; }
      let sx = 0, sz = 0, ax = 0, az = 0, mx = 0, mz = 0, n = 0;
      for (const o of this.pombos) {
        if (o === p) continue;
        const dx = o.x - p.x, dz = o.z - p.z, d2 = dx * dx + dz * dz;
        if (d2 > 36) continue;
        n++; ax += o.vx; az += o.vz; mx += o.x; mz += o.z;
        if (d2 < 1) { sx -= dx; sz -= dz; }
      }
      let fx = 0, fz = 0;
      if (n) { fx += (ax / n - p.vx) * 0.6 + (mx / n - p.x) * 0.25 + sx * 1.5; fz += (az / n - p.vz) * 0.6 + (mz / n - p.z) * 0.25 + sz * 1.5; }
      // gira em volta do ponto do bando (tangente) e não se afasta demais
      const dx = p.x - this.cx, dz = p.z - this.cz, d = Math.hypot(dx, dz) || 1;
      fx += (-dz / d) * 2 - (dx / d) * Math.max(0, d - 10) * 0.4;
      fz += (dx / d) * 2 - (dz / d) * Math.max(0, d - 10) * 0.4;
      const pousando = this.t > POMBOS.tempoNoAr;
      const alvoY = pousando ? 0 : POMBOS.alturaVoo;
      p.vx += fx * dt; p.vz += fz * dt;
      p.vy += ((alvoY - p.y) * 0.8 - p.vy) * dt * 2;
      const v = Math.hypot(p.vx, p.vz), vmax = pousando ? 3 : 7;
      if (v > vmax) { p.vx *= vmax / v; p.vz *= vmax / v; }
      p.x += p.vx * dt; p.y = Math.max(0, p.y + p.vy * dt); p.z += p.vz * dt;
      p.rumo = Math.atan2(p.vx, p.vz);
      if (pousando && p.y < 0.05) { p.estado = 'chao'; p.y = 0; p.vx = p.vz = p.vy = 0; p.tempo = this.r(); }
    }
    if (this.estado === 'voando' && this.pombos.every((p) => p.estado === 'chao')) this.estado = 'chao';
  }
}

/** onde ficam os bandos: perto dos bancos e quiosques da praça (onde cai comida) */
export function pontosDosBandos(lugares: { tipo: string; x: number; z: number }[], quantos = 5): { x: number; z: number }[] {
  const comida = lugares.filter((l) => l.tipo === 'comida');
  const bancos = lugares.filter((l) => l.tipo === 'banco');
  const saida: { x: number; z: number }[] = [];
  for (const l of [...comida, ...bancos]) {
    if (saida.length >= quantos) break;
    if (saida.some((s) => Math.hypot(s.x - l.x, s.z - l.z) < 25)) continue;
    saida.push({ x: l.x + 2.5, z: l.z + 2.5 });
  }
  return saida;
}
