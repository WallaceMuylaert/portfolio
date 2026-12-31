// Sons feitos na hora com Web Audio (nenhum arquivo de áudio): motor, buzina, batida e o
// burburinho da praça. Só começa depois do primeiro toque, como os navegadores exigem.
export class Audio {
  private ctx?: AudioContext;
  private mestre?: GainNode;
  private motor?: { osc: OscillatorNode; ganho: GainNode; filtro: BiquadFilterNode };
  private ambiente?: GainNode;
  ligado = true;

  iniciar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const ctx = (this.ctx = new C());
    this.mestre = ctx.createGain();
    this.mestre.gain.value = 0.6;
    this.mestre.connect(ctx.destination);
    // motor: dente de serra filtrado, o tom sobe com a velocidade
    const osc = ctx.createOscillator(), ganho = ctx.createGain(), filtro = ctx.createBiquadFilter();
    osc.type = 'sawtooth'; filtro.type = 'lowpass'; filtro.frequency.value = 400; ganho.gain.value = 0;
    osc.connect(filtro).connect(ganho).connect(this.mestre);
    osc.start();
    this.motor = { osc, ganho, filtro };
    // ambiente: ruído rosa bem baixinho (cidade ao longe)
    const ruido = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.08; }
    ruido.buffer = buf; ruido.loop = true;
    this.ambiente = ctx.createGain(); this.ambiente.gain.value = 0.25;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    ruido.connect(f).connect(this.ambiente).connect(this.mestre);
    ruido.start();
    // chuva: o mesmo ruído, mais agudo (chiado de gotas), com volume pela força da chuva
    const fc = ctx.createBiquadFilter(); fc.type = 'highpass'; fc.frequency.value = 1200;
    this.somChuva = ctx.createGain(); this.somChuva.gain.value = 0;
    const r2 = ctx.createBufferSource(); r2.buffer = buf; r2.loop = true;
    r2.connect(fc).connect(this.somChuva).connect(this.mestre);
    r2.start();
  }

  private somChuva: GainNode | null = null;
  /** volume da chuva (0 a 1) */
  chuva(intensidade: number) { if (this.somChuva && this.ctx) this.somChuva.gain.setTargetAtTime(intensidade * 1.6, this.ctx.currentTime, 0.5); }

  alternar() {
    this.ligado = !this.ligado;
    if (this.mestre) this.mestre.gain.value = this.ligado ? 0.6 : 0;
    return this.ligado;
  }

  /** atualiza o som do motor do carro do jogador (velocidade 0 = desligado) */
  motorCarro(dentro: boolean, velocidade: number, acelerando: boolean) {
    if (!this.motor || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.motor.ganho.gain.setTargetAtTime(dentro ? 0.05 + (acelerando ? 0.04 : 0) : 0, t, 0.1);
    this.motor.osc.frequency.setTargetAtTime(38 + Math.abs(velocidade) * 4.2 + (acelerando ? 12 : 0), t, 0.1);
    this.motor.filtro.frequency.setTargetAtTime(300 + Math.abs(velocidade) * 30, t, 0.1);
  }

  /** buzina com dois tons, mais baixa quando está longe */
  buzina(volume = 1) {
    if (!this.ctx || !this.mestre) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * volume, t + 0.02); g.gain.setValueAtTime(0.12 * volume, t + 0.32); g.gain.linearRampToValueAtTime(0, t + 0.4);
    g.connect(this.mestre);
    for (const fr of [392, 494]) { const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(g); o.start(t); o.stop(t + 0.42); }
  }

  /** batida: estouro de ruído com graves */
  batida(forca: number) {
    if (!this.ctx || !this.mestre) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    n.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = this.ctx.createGain(); g.gain.value = Math.min(0.7, 0.15 + forca * 0.5);
    n.connect(f).connect(g).connect(this.mestre);
    n.start(t);
  }
}
