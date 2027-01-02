// Controles: teclado, mouse, toque (joystick virtual e botões) e controle de videogame (Gamepad API).
// Tudo vira o mesmo "estado de entrada", e o resto do jogo não precisa saber de onde veio.
export interface EstadoEntrada {
  /** movimento: x para a direita, y para a frente, de -1 a 1 */
  mx: number;
  my: number;
  correr: boolean;
  pular: boolean;
  /** freio de mão no carro */
  freio: boolean;
  /** botões de "aperto único" (true só no quadro em que foi apertado) */
  usar: boolean;
  buzina: boolean;
  camera: boolean;
  desvirar: boolean;
  /** empurrar com as mãos (a pé) */
  empurrar?: boolean;
  /** botão de empurrar seguro (para empurrar um carro devagar) */
  segurandoEmpurrar?: boolean;
  /** quanto girar a câmera neste quadro (radianos) */
  olharX: number;
  olharY: number;
}

export class Entrada {
  readonly estado: EstadoEntrada = { mx: 0, my: 0, correr: false, pular: false, freio: false, usar: false, buzina: false, camera: false, desvirar: false, empurrar: false, olharX: 0, olharY: 0 };
  readonly toque = matchMedia('(pointer: coarse)').matches;
  private teclas = new Set<string>();
  private apertos = new Set<string>();
  private joy = { id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  private olhar = { id: -1, x: 0, y: 0 };
  private botoes = new Map<string, boolean>();
  private alvo: HTMLElement;
  /** chamado no primeiro toque/tecla (para liberar o áudio) */
  aoInteragir: () => void = () => {};

  constructor(alvo: HTMLElement) {
    this.alvo = alvo;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.teclas.add(e.code);
      this.apertos.add(e.code);
      this.aoInteragir();
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());
    // mouse: arrastar gira a câmera; com o cursor travado, basta mexer
    alvo.addEventListener('click', () => { if (!this.toque) alvo.requestPointerLock?.(); this.aoInteragir(); });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === alvo) { this.estado.olharX -= e.movementX * 0.0025; this.estado.olharY -= e.movementY * 0.0025; }
    });
    // toque: metade esquerda = joystick, metade direita = câmera
    alvo.addEventListener('touchstart', (e) => {
      this.aoInteragir();
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.45 && this.joy.id < 0) this.joy = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY };
        else if (this.olhar.id < 0) this.olhar = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
      this.desenharJoy();
      e.preventDefault();
    }, { passive: false });
    alvo.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joy.id) { this.joy.x = t.clientX; this.joy.y = t.clientY; }
        if (t.identifier === this.olhar.id) {
          this.estado.olharX -= (t.clientX - this.olhar.x) * 0.006;
          this.estado.olharY -= (t.clientY - this.olhar.y) * 0.005;
          this.olhar.x = t.clientX; this.olhar.y = t.clientY;
        }
      }
      this.desenharJoy();
      e.preventDefault();
    }, { passive: false });
    const fim = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joy.id) this.joy.id = -1;
        if (t.identifier === this.olhar.id) this.olhar.id = -1;
      }
      this.desenharJoy();
    };
    alvo.addEventListener('touchend', fim);
    alvo.addEventListener('touchcancel', fim);
  }

  /** liga um botão da tela a uma ação ("correr", "usar", ...) */
  botao(el: HTMLElement, acao: string) {
    const liga = (v: boolean) => (e: Event) => {
      e.preventDefault();
      this.aoInteragir();
      if (v && !this.botoes.get(acao)) this.apertos.add('btn:' + acao);
      this.botoes.set(acao, v);
    };
    el.addEventListener('pointerdown', liga(true));
    el.addEventListener('pointerup', liga(false));
    el.addEventListener('pointerleave', liga(false));
    el.addEventListener('pointercancel', liga(false));
  }

  private desenharJoy() {
    const base = document.getElementById('joy');
    const pino = document.getElementById('joy-pino');
    if (!base || !pino) return;
    if (this.joy.id < 0) { base.style.opacity = '0'; return; }
    base.style.opacity = '1';
    base.style.left = `${this.joy.x0}px`; base.style.top = `${this.joy.y0}px`;
    const dx = this.joy.x - this.joy.x0, dy = this.joy.y - this.joy.y0, l = Math.min(55, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    pino.style.transform = `translate(${Math.cos(a) * l}px, ${Math.sin(a) * l}px)`;
  }

  /** lê tudo uma vez por quadro */
  ler(): EstadoEntrada {
    const e = this.estado, k = this.teclas, b = this.botoes;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.joy.id >= 0) {
      const dx = (this.joy.x - this.joy.x0) / 55, dy = (this.joy.y - this.joy.y0) / 55;
      mx = Math.max(-1, Math.min(1, dx)); my = Math.max(-1, Math.min(1, -dy));
    }
    const ap = (codigo: string, botao: string) => this.apertos.has(codigo) || this.apertos.has('btn:' + botao);
    e.usar = ap('KeyE', 'usar') || this.apertos.has('KeyF') || this.apertos.has('Enter');
    e.buzina = ap('KeyH', 'buzina');
    e.camera = ap('KeyC', 'camera');
    e.desvirar = ap('KeyR', 'desvirar');
    e.empurrar = ap('KeyQ', 'empurrar');
    e.segurandoEmpurrar = k.has('KeyQ') || !!b.get('empurrar');
    e.correr = k.has('ShiftLeft') || k.has('ShiftRight') || !!b.get('correr') || (this.joy.id >= 0 && Math.hypot(mx, my) > 0.95);
    // um toque rápido no Pular (apertou e soltou no mesmo quadro) também pula
    e.pular = k.has('Space') || !!b.get('pular') || this.apertos.has('btn:pular');
    e.freio = k.has('Space') || !!b.get('pular');
    // controle de videogame
    const pad = navigator.getGamepads?.()[0];
    if (pad) {
      const zona = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
      if (zona(pad.axes[0]) || zona(pad.axes[1])) { mx = zona(pad.axes[0]); my = -zona(pad.axes[1]); }
      e.olharX -= zona(pad.axes[2] ?? 0) * 0.05; e.olharY -= zona(pad.axes[3] ?? 0) * 0.04;
      const bt = (i: number) => pad.buttons[i]?.pressed;
      e.correr ||= !!bt(0) || !!bt(7); e.pular ||= !!bt(1); e.freio ||= !!bt(1);
      if (bt(3) && !this.botoes.get('pad3')) e.usar = true;
      this.botoes.set('pad3', !!bt(3));
      // no carro, gatilhos aceleram e freiam
      if ((pad.buttons[7]?.value ?? 0) > 0.05 || (pad.buttons[6]?.value ?? 0) > 0.05) my = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
    }
    e.mx = mx; e.my = my;
    this.apertos.clear();
    return e;
  }

  /** depois de usar o giro da câmera, zera para o próximo quadro */
  consumirOlhar() { this.estado.olharX = 0; this.estado.olharY = 0; }

  get elemento() { return this.alvo; }
}
