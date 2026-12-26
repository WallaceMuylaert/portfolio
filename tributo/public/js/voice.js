// Voz na caixa: o celular de quem canta manda o áudio do microfone para a TV (ou o
// notebook), que toca a voz junto com a música, como num karaokê. Vai por WebRTC
// (PeerJS), que é o caminho de menor atraso que o navegador tem. Na mesma rede Wi-Fi
// o áudio vai direto de um aparelho ao outro; o serviço do PeerJS só apresenta os dois.
(function (K) {
  'use strict';

  const PREFIX = 'tributo-voz-';

  function peerOptions() {
    try {
      const own = JSON.parse(localStorage.getItem('tributo.peerServer') || 'null');
      if (own && own.host) return Object.assign({ debug: 0 }, own);
    } catch (e) { /* ok */ }
    return { debug: 0 };
  }
  function lowDelay(call) {
    // pede ao navegador para tocar assim que chegar, sem guardar folga
    try {
      call.peerConnection.getReceivers().forEach((r) => {
        if ('playoutDelayHint' in r) r.playoutDelayHint = 0;
        if ('jitterBufferTarget' in r) r.jitterBufferTarget = 0;
      });
    } catch (e) { /* ok */ }
  }

  // ---------- TV: recebe as vozes e toca na caixa ----------
  // room vazio: só mistura os microfones deste aparelho (sem receber celulares)
  function Mixer(room) {
    this.room = room || '';
    this.on = true; this.volume = 0.8; this.echo = true;
    this.voices = new Map(); // id -> { call, el, src, gain } (celulares e microfones daqui)
    this.ctx = null; this.closed = false; this.tries = 0;
    if (this.room) this.open();
  }
  // passa a receber as vozes da sala (ou de outra sala, se o número mudou)
  Mixer.prototype.listen = function (room) {
    if (room === this.room && this.peer && !this.peer.destroyed) return;
    try { this.peer && this.peer.destroy(); } catch (e) { /* ok */ }
    Array.from(this.voices.keys()).forEach((id) => { if (!/^loc:/.test(id)) this.drop(id); });
    this.room = room; this.tries = 0;
    if (room) this.open();
  };
  // "resposta" de uma sala de verdade, gerada na hora: ruído que some aos poucos,
  // diferente em cada lado para soar largo. Sem arquivo de áudio para baixar.
  function roomImpulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return ir;
  }
  // monta a cadeia de som; se o navegador não tiver o necessário, a voz na caixa
  // simplesmente fica desligada (nunca atrapalha a música nem a pontuação)
  Mixer.prototype.graph = function () {
    if (this.ctx || this.broken) return !!this.ctx;
    try { this.build(); return true; } catch (e) {
      this.broken = true;
      try { this.ctx && this.ctx.close(); } catch (err) { /* ok */ }
      this.ctx = null;
      return false;
    }
  };
  Mixer.prototype.build = function () {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    // voz mais "de palco": corta o grave que embola, comprime para o volume não
    // pular, e uma reverberação de sala (convolução) por baixo
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.15;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = roomImpulse(ctx, 1.8, 3);
    const pre = ctx.createDelay(0.2); pre.delayTime.value = 0.03; // pequena pausa antes do eco, soa mais limpo
    this.master.connect(hp); hp.connect(comp);
    comp.connect(this.dry); this.dry.connect(ctx.destination);
    comp.connect(pre); pre.connect(verb); verb.connect(this.wet); this.wet.connect(ctx.destination);
    this.apply();
  };
  Mixer.prototype.apply = function () {
    if (!this.ctx) return;
    this.master.gain.value = this.on ? this.volume : 0;
    this.dry.gain.value = 1;
    this.wet.gain.value = this.echo ? 0.32 : 0;
  };
  Mixer.prototype.set = function (opts) {
    if ('on' in opts) this.on = !!opts.on;
    if ('volume' in opts) this.volume = Math.max(0, Math.min(1.5, opts.volume));
    if ('echo' in opts) this.echo = !!opts.echo;
    this.apply();
  };
  // o navegador só libera som depois de um toque na tela
  Mixer.prototype.resume = function () {
    if (!this.graph()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  };
  Mixer.prototype.open = function () {
    if (this.closed || typeof window.Peer !== 'function') return;
    const peer = new window.Peer(PREFIX + this.room, peerOptions());
    this.peer = peer;
    peer.on('open', () => { this.tries = 0; });
    peer.on('call', (call) => {
      const id = String((call.metadata && call.metadata.id) || call.peer).slice(0, 24);
      call.answer();
      call.on('stream', (stream) => { lowDelay(call); this.add(id, call, stream); });
      call.on('close', () => this.drop(id, call));
      call.on('error', () => this.drop(id, call));
    });
    peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ok */ } } });
    peer.on('error', (err) => {
      if (this.closed) return;
      const t = err && err.type;
      if (t === 'unavailable-id' || t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
        try { peer.destroy(); } catch (e) { /* ok */ }
        setTimeout(() => this.open(), Math.min(10000, 2500 * ++this.tries));
      }
    });
  };
  Mixer.prototype.add = function (id, call, stream) {
    this.drop(id);
    if (!this.graph()) { try { call.close(); } catch (e) { /* ok */ } return; }
    // o Chrome só solta o áudio de uma chamada se ele estiver num elemento <audio>
    const el = new Audio();
    el.muted = true; el.srcObject = stream;
    el.play().catch(() => {});
    const src = this.ctx.createMediaStreamSource(stream);
    const gain = this.ctx.createGain();
    src.connect(gain); gain.connect(this.master);
    this.voices.set(id, { call, el, src, gain });
    if (this.onChange) this.onChange();
  };
  // microfone ligado neste aparelho (receptor sem fio, microfone com fio)
  Mixer.prototype.addLocal = function (key, stream) {
    const id = 'loc:' + key;
    if (this.voices.has(id) || !this.graph()) return;
    const src = this.ctx.createMediaStreamSource(stream);
    const gain = this.ctx.createGain();
    src.connect(gain); gain.connect(this.master);
    this.voices.set(id, { call: null, el: null, src, gain });
  };
  Mixer.prototype.keepLocal = function (keys) {
    Array.from(this.voices.keys()).forEach((id) => { if (/^loc:/.test(id) && !keys.includes(id.slice(4))) this.drop(id); });
  };
  Mixer.prototype.drop = function (id, call) {
    const v = this.voices.get(id);
    if (!v || (call && v.call !== call)) return;
    try { v.src.disconnect(); v.gain.disconnect(); } catch (e) { /* ok */ }
    if (v.el) v.el.srcObject = null;
    try { v.call && v.call.close(); } catch (e) { /* ok */ }
    this.voices.delete(id);
    if (this.onChange) this.onChange();
  };
  // só toca a voz de quem está no palco
  Mixer.prototype.keepOnly = function (ids) {
    Array.from(this.voices.keys()).forEach((id) => { if (!/^loc:/.test(id) && !ids.includes(id)) this.drop(id); });
  };
  Mixer.prototype.close = function () {
    this.closed = true;
    Array.from(this.voices.keys()).forEach((id) => this.drop(id));
    try { this.peer.destroy(); } catch (e) { /* ok */ }
  };

  // ---------- celular: manda a voz ----------
  function Sender(room, id, stream, onStatus) {
    this.room = room; this.id = id; this.stream = stream; this.onStatus = onStatus || function () {};
    this.closed = false; this.retry = 2000;
    this.open();
  }
  Sender.prototype.open = function () {
    if (this.closed || typeof window.Peer !== 'function') { this.onStatus('sem-suporte'); return; }
    const peer = new window.Peer(peerOptions());
    this.peer = peer;
    peer.on('open', () => this.dial());
    peer.on('error', (err) => {
      if (this.closed) return;
      this.onStatus('caiu');
      const t = err && err.type;
      if (t === 'peer-unavailable') { this.later(() => this.dial()); return; }
      try { peer.destroy(); } catch (e) { /* ok */ }
      this.later(() => this.open());
    });
  };
  Sender.prototype.later = function (fn) {
    clearTimeout(this.t);
    this.t = setTimeout(fn, this.retry);
    this.retry = Math.min(10000, this.retry * 1.6);
  };
  Sender.prototype.dial = function () {
    if (this.closed || !this.peer || this.peer.destroyed) return;
    const call = this.peer.call(PREFIX + this.room, this.stream, { metadata: { id: this.id } });
    if (!call) { this.later(() => this.dial()); return; }
    this.call = call;
    // a voz não precisa de áudio de alta fidelidade; o que importa é chegar logo
    call.on('stream', () => {});
    const watch = setInterval(() => {
      const st = call.peerConnection && call.peerConnection.connectionState;
      if (st === 'connected') { this.retry = 2000; this.onStatus('ok'); clearInterval(watch); }
      if (st === 'failed' || this.closed) clearInterval(watch);
    }, 500);
    call.on('close', () => {
      clearInterval(watch);
      if (this.closed || this.call !== call) return;
      this.onStatus('caiu');
      this.later(() => this.dial());
    });
  };
  Sender.prototype.stop = function () {
    this.closed = true; clearTimeout(this.t);
    try { this.call && this.call.close(); } catch (e) { /* ok */ }
    try { this.peer && this.peer.destroy(); } catch (e) { /* ok */ }
  };

  // ---------- aplausos no fim, mais fortes quanto maior a nota ----------
  // Gerados na hora: cada palma é um estalo curto de ruído filtrado; centenas
  // espalhadas no tempo viram uma plateia. Nada de arquivo de áudio.
  let fxCtx = null;
  function applause(strength) {
    const k = Math.max(0.15, Math.min(1, strength));
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      fxCtx = fxCtx || new AC();
      const ctx = fxCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const len = Math.floor(ctx.sampleRate * 0.012);
      const clap = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = clap.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const out = ctx.createGain(); out.gain.value = 0.5 * k;
      const verb = ctx.createConvolver(); verb.buffer = (function () {
        const n = Math.floor(ctx.sampleRate * 1.2), b = ctx.createBuffer(2, n, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4); }
        return b;
      })();
      const wet = ctx.createGain(); wet.gain.value = 0.25;
      out.connect(ctx.destination); out.connect(verb); verb.connect(wet); wet.connect(ctx.destination);
      const people = Math.round(6 + 34 * k), dur = 1.5 + 3 * k, t0 = ctx.currentTime + 0.05;
      for (let p = 0; p < people; p++) {
        const rate = 3 + Math.random() * 3, start = Math.random() * 0.4, pan = ctx.createStereoPanner();
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + Math.random() * 1800; bp.Q.value = 1.2;
        pan.pan.value = Math.random() * 2 - 1;
        bp.connect(pan); pan.connect(out);
        for (let t = start; t < dur * (0.7 + Math.random() * 0.3); t += 1 / rate * (0.85 + Math.random() * 0.3)) {
          const s = ctx.createBufferSource(); s.buffer = clap; s.playbackRate.value = 0.8 + Math.random() * 0.5;
          const g = ctx.createGain(); g.gain.value = (0.3 + Math.random() * 0.7) * Math.min(1, (dur - t) / 0.8);
          s.connect(g); g.connect(bp); s.start(t0 + t);
        }
      }
    } catch (e) { /* sem som: tudo bem */ }
  }

  K.Voice = { Mixer, Sender, applause };
})(window.K = window.K || {});
