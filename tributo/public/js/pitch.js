// Detecção de tom (YIN) e captura do microfone.
(function (K) {
  'use strict';

  // YIN: de Cheveigné & Kawahara (2002). Retorna frequência em Hz ou 0.
  function makeYin(sampleRate, size) {
    const half = size >> 1;
    const diff = new Float32Array(half);
    const minTau = Math.floor(sampleRate / 1100); // até ~1100 Hz
    const maxTau = Math.min(half - 1, Math.ceil(sampleRate / 65)); // a partir de ~65 Hz
    return function detect(buf, threshold) {
      threshold = threshold || 0.15;
      // função diferença
      for (let tau = 1; tau <= maxTau; tau++) {
        let sum = 0;
        for (let i = 0; i < half; i++) {
          const d = buf[i] - buf[i + tau];
          sum += d * d;
        }
        diff[tau] = sum;
      }
      // diferença normalizada cumulativa
      diff[0] = 1;
      let running = 0;
      for (let tau = 1; tau <= maxTau; tau++) {
        running += diff[tau];
        diff[tau] = running ? diff[tau] * tau / running : 1;
      }
      // primeiro mínimo abaixo do limiar
      let tau = -1;
      for (let t = minTau; t <= maxTau; t++) {
        if (diff[t] < threshold) {
          while (t + 1 <= maxTau && diff[t + 1] < diff[t]) t++;
          tau = t;
          break;
        }
      }
      if (tau < 0) return { freq: 0, clarity: 0 };
      // interpolação parabólica
      let better = tau;
      if (tau > 1 && tau < maxTau) {
        const a = diff[tau - 1], b = diff[tau], c = diff[tau + 1];
        const den = a + c - 2 * b;
        if (den) better = tau + (a - c) / (2 * den);
      }
      return { freq: sampleRate / better, clarity: 1 - diff[tau] };
    };
  }

  function freqToMidi(f) { return 69 + 12 * Math.log2(f / 440); }

  // Estabilizador: o YIN sozinho dá leituras soltas (um buraco aqui, um salto de
  // oitava ali), e o ponteiro da voz tremia. Esta camada DECIDE qual é a nota:
  // - histerese: entra em "cantando" com clareza 0,8, mas fica com 0,6 se a nota
  //   continuar perto da anterior (vogais mais soltas não cortam a voz);
  // - segura a última nota por até 120 ms em buracos curtos (consoantes, respiro);
  // - corrige saltos de exatamente uma oitava (erro clássico de detecção);
  // - mediana das últimas 5 leituras (~55 ms): tira o tremido sem atrasar muito.
  function median(a) { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }
  function makeStabilizer() {
    const hist = [];
    let last = null, lastAt = -1e9;
    return function stabilize(r, now) {
      let m = r.freq > 65 && r.freq < 1100 && r.clarity > 0.8 ? freqToMidi(r.freq) : null;
      if (m === null && last !== null && r.freq > 65 && r.freq < 1100 && r.clarity > 0.6) {
        const raw = freqToMidi(r.freq);
        if (Math.abs(raw - last) < 1.5) m = raw;
      }
      if (m !== null) {
        if (hist.length >= 3) {
          const d = m - median(hist);
          if (Math.abs(Math.abs(d) - 12) < 1) m -= 12 * Math.sign(d);
        }
        hist.push(m);
        if (hist.length > 5) hist.shift();
        last = median(hist); lastAt = now;
        return last;
      }
      if (last !== null && now - lastAt < 120) return last;
      hist.length = 0; last = null;
      return null;
    };
  }

  const NOTE_NAMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
  function midiName(m) {
    const r = Math.round(m);
    return NOTE_NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
  }

  // nome sem a oitava (Dó, Ré, Mi...): na pontuação qualquer oitava vale
  function noteName(m) { return NOTE_NAMES[((Math.round(m) % 12) + 12) % 12]; }

  // ---------- entradas de áudio ----------
  // Um mesmo aparelho pode servir dois cantores (receptor duplo: microfone 1 no
  // canal esquerdo, microfone 2 no direito). Por isso a entrada é aberta uma vez
  // e compartilhada, e cada cantor lê o seu canal.
  const hubs = new Map();

  function needMedia() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(window.isSecureContext ? 'Este navegador não dá acesso ao microfone.' : 'O microfone só funciona em página segura (https ou localhost).');
    }
  }

  async function openInput(deviceId, stereo, echo) {
    needMedia();
    // cancelamento de eco do navegador mistura os canais; no modo estéreo fica desligado
    const ec = !stereo && echo;
    const key = (deviceId || 'default') + '|' + (stereo ? 's' : 'm') + '|' + (ec ? 'e' : 'n');
    let h = hubs.get(key);
    if (h) { h.refs++; return h; }
    const audio = { echoCancellation: ec, noiseSuppression: false, autoGainControl: false, channelCount: stereo ? 2 : 1 };
    if (deviceId && deviceId !== 'default') audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') await ctx.resume();
    const src = ctx.createMediaStreamSource(stream);
    // filtro passa-altas tira ruído grave (ar-condicionado, batidas)
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 60;
    src.connect(hp);
    let split = null;
    if (stereo) { split = ctx.createChannelSplitter(2); hp.connect(split); }
    const track = stream.getAudioTracks()[0];
    const settings = track && track.getSettings ? track.getSettings() : {};
    h = { key, refs: 1, stream, ctx, hp, split, channels: settings.channelCount || (stereo ? 2 : 1), label: track ? track.label : '' };
    hubs.set(key, h);
    return h;
  }

  function release(h) {
    if (--h.refs > 0) return;
    h.stream.getTracks().forEach((t) => t.stop());
    h.ctx.close();
    hubs.delete(h.key);
  }

  // Lista os microfones. Os nomes só aparecem depois de o navegador liberar o acesso.
  async function listInputs() {
    needMedia();
    let devs = await navigator.mediaDevices.enumerateDevices();
    let inputs = devs.filter((d) => d.kind === 'audioinput');
    if (inputs.length && !inputs.some((d) => d.label)) {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
      devs = await navigator.mediaDevices.enumerateDevices();
      inputs = devs.filter((d) => d.kind === 'audioinput');
    }
    return inputs.filter((d) => d.deviceId !== 'communications').map((d, i) => ({ id: d.deviceId, label: d.label || 'Microfone ' + (i + 1) }));
  }

  // ---------- detecção fora da tela: AudioWorklet + WebAssembly com SIMD ----------
  // O YIN roda no fio de áudio do navegador (não disputa com a tela, a letra e o
  // vídeo) e em WebAssembly com SIMD, que faz 4 contas por instrução: ~6x mais rápido
  // que o mesmo YIN em JavaScript, com o mesmo resultado. Por ser mais leve, lê a voz
  // a cada 512 amostras (~11 ms) em vez de a cada 30 ms.
  // Fonte do WebAssembly: src/yin.ts (AssemblyScript). Gerado com
  //   npx asc src/yin.ts -O3 --runtime stub --enable simd --noAssert -o yin.wasm
  const YIN_WASM = 'AGFzbQEAAAABHwZgBH9/f38AYAF/AX9gAn1/AX9gAAF9YAF9AX1gAAACDQEDZW52BWFib3J0AAADBgUBAgMEBQUDAQABBi8IfwFBAAt/AUEAC38BQQALfwFBAAt/AUEAC38BQQALfQFDAIA7Rwt9AUMAAAAACwckBARpbml0AAIHY2xhcml0eQADBmRldGVjdAAEBm1lbW9yeQIACAEFDAEICpYHBfMBAQZ/IABB/////wBLBEBBoAhB0AhBM0E8EAAACyAAQQJ0IgJB7P///wNLBEBBkAlB0AlB1gBBHhAAAAsgAkEQaiIBQfz///8DSwRAQZAJQdAJQSFBHRAAAAsjACEAIwBBBGoiBCABQRNqQXBxQQRrIgFqIgM/ACIFQRB0QQ9qQXBxIgZLBEAgBSADIAZrQf//A2pBgIB8cUEQdiIGIAUgBkobQABBAEgEQCAGQABBAEgEQAALCwsgAyQAIAAgATYCACAEQQRrIgBBADYCBCAAQQA2AgggAEEENgIMIAAgAjYCECAEQRBqIgBBACAC/AsAIAALSQEBfyAAJAYgAUEBdSQDIAFBCGoQASQBIwMQASQCIABDAICJRJWO/AAkBCMDQQFrIgEgAEMAAIJClY38ACICIAEgAkgbJAUjAQsEACMHC7sEAwd/A30BeyMBIQUjAiEDIwNBfHEhAkEBIQQDQCAEIwVMBED9DAAAAAAAAAAAAAAAAAAAAAAhCyAEQQJ0IQZBACEBA0AgASACSARAIAsgBSABQQJ0aiIH/QAEACAGIAdq/QAEAP3lASILIAv95gH95AEhCyABQQRqIQEMAQsLIAv9HwAgC/0fAZIgC/0fApIgC/0fA5IhCCACIQEDQCABIwNIBEAgCCAFIAFBAnRqKgIAIAUgASAEakECdGoqAgCTIgggCJSSIQggAUEBaiEBDAELCyADIARBAnRqIAg4AgAgBEEBaiEEDAELCyADQwAAgD84AgBBASEBA0AgASMFTARAIAkgAyABQQJ0aiICKgIAIgiSIQkgAiAJQwAAAABcBH0gCCABspQgCZUFQwAAgD8LOAIAIAFBAWohAQwBCwtBfyEBIwQhAgNAIAIjBUwEQAJAIAMgAkECdGoqAgAgAF0EQANAIAJBAWoiASMFTAR/IAMgAUECdGoqAgAgAyACQQJ0aioCAF0FQQALBEAgAkEBaiECDAELCyACIQEMAQsgAkEBaiECDAILCwsgAUEASARAQwAAAAAkB0MAAAAADwsgAbIhACABIwVIIAFBAUpxBEAgAyABQQFrQQJ0aioCACIJIAMgAUEBakECdGoqAgAiCpIgAyABQQJ0aioCAEMAAABAlJMiCEMAAAAAXARAIAAgCSAKkyAIIAiSlZIhAAsLQwAAgD8gAyABQQJ0aioCAJMkByMGIACVCxMAQfwJJABBABABJAFBABABJAILC9kBCABBjAgLASwAQZgICyMCAAAAHAAAAEkAbgB2AGEAbABpAGQAIABsAGUAbgBnAHQAaABBvAgLATwAQcgICy0CAAAAJgAAAH4AbABpAGIALwBzAHQAYQB0AGkAYwBhAHIAcgBhAHkALgB0AHMAQfwICwE8AEGICQsvAgAAACgAAABBAGwAbABvAGMAYQB0AGkAbwBuACAAdABvAG8AIABsAGEAcgBnAGUAQbwJCwE8AEHICQslAgAAAB4AAAB+AGwAaQBiAC8AcgB0AC8AcwB0AHUAYgAuAHQAcw==';
  const HOP = 512;
  const WORKLET = `
  ${makeYin.toString()}
  class TributoYin extends AudioWorkletProcessor {
    constructor(opt) {
      super();
      const o = opt.processorOptions || {};
      this.size = 2048; this.ring = new Float32Array(this.size); this.pos = 0; this.count = 0;
      this.channel = o.channel; this.gate = o.gate || 0.012; this.hop = o.hop || 512;
      this.engine = 'js-worklet';
      try {
        if (o.wasm && WebAssembly.validate(o.wasm)) {
          const inst = new WebAssembly.Instance(new WebAssembly.Module(o.wasm), { env: { abort() {} } });
          this.ex = inst.exports;
          const ptr = this.ex.init(sampleRate, this.size);
          this.wbuf = new Float32Array(this.ex.memory.buffer, ptr, this.size);
          this.engine = 'wasm-simd';
        }
      } catch (e) { this.ex = null; }
      if (!this.ex) { this.yin = makeYin(sampleRate, this.size); this.lin = new Float32Array(this.size); }
      this.port.onmessage = (e) => { if (e.data && typeof e.data.gate === 'number') this.gate = e.data.gate; };
      this.port.postMessage({ engine: this.engine });
    }
    process(inputs) {
      const inp = inputs[0];
      if (!inp || !inp.length) return true;
      const a = inp[this.channel === 1 && inp.length > 1 ? 1 : 0];
      const b = this.channel === -1 && inp.length > 1 ? inp[1] : null;
      for (let i = 0; i < a.length; i++) {
        this.ring[this.pos] = b ? (a[i] + b[i]) * 0.5 : a[i];
        this.pos = (this.pos + 1) % this.size;
      }
      this.count += a.length;
      if (this.count < this.hop) return true;
      this.count = 0;
      const t0 = currentTime;
      // janela em ordem (mais antiga primeiro)
      const lin = this.ex ? this.wbuf : this.lin;
      const tail = this.size - this.pos;
      lin.set(this.ring.subarray(this.pos), 0);
      lin.set(this.ring.subarray(0, this.pos), tail);
      let sum = 0;
      for (let i = 0; i < this.size; i++) sum += lin[i] * lin[i];
      const rms = Math.sqrt(sum / this.size);
      let freq = 0, clarity = 0;
      if (rms > this.gate) {
        if (this.ex) { freq = this.ex.detect(0.15); clarity = this.ex.clarity(); }
        else { const r = this.yin(lin, 0.15); freq = r.freq; clarity = r.clarity; }
      }
      this.port.postMessage({ freq, clarity, rms, t: t0 });
      return true;
    }
  }
  registerProcessor('tributo-yin', TributoYin);`;
  let wasmBytes = null;
  function yinWasm() {
    if (!wasmBytes) {
      const bin = atob(YIN_WASM);
      wasmBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) wasmBytes[i] = bin.charCodeAt(i);
    }
    return wasmBytes;
  }
  const workletReady = new WeakMap();
  function addYinWorklet(ctx) {
    if (!ctx.audioWorklet || typeof AudioWorkletNode !== 'function') return Promise.resolve(false);
    if (!workletReady.has(ctx)) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      workletReady.set(ctx, ctx.audioWorklet.addModule(url).then(() => true, () => false));
    }
    return workletReady.get(ctx);
  }

  // Abre um microfone (ou um canal dele) e chama onPitch({midi, freq, clarity, rms}).
  // Com AudioWorklet: ~94 vezes por segundo, fora da tela. Sem: 33 vezes, pelo jeito antigo.
  // opts: deviceId, channel ('mix' | 'L' | 'R'), echo, gate, engine ('auto' | 'js').
  async function startMic(opts) {
    opts = opts || {};
    const ch = opts.channel === 'L' || opts.channel === 'R' ? opts.channel : 'mix';
    const h = await openInput(opts.deviceId, ch !== 'mix', opts.echo !== false);
    if (opts.engine !== 'js' && await addYinWorklet(h.ctx)) {
      try { return startWorkletMic(h, ch, opts); } catch (e) { /* cai no jeito antigo */ }
    }
    return startMainMic(h, ch, opts);
  }

  function startWorkletMic(h, ch, opts) {
    let gate = opts.gate || 0.012;
    const node = new AudioWorkletNode(h.ctx, 'tributo-yin', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: 1, channelCountMode: 'explicit',
      processorOptions: { channel: ch === 'R' ? 1 : ch === 'L' ? 0 : -1, gate, hop: HOP, wasm: yinWasm().slice().buffer }
    });
    // saída muda, só para o navegador manter o nó rodando
    const mute = h.ctx.createGain(); mute.gain.value = 0;
    node.connect(mute); mute.connect(h.ctx.destination);
    if (h.split) h.split.connect(node, ch === 'R' ? 1 : 0);
    else h.hp.connect(node);
    const mic = {
      engine: 'iniciando',
      readings: 0,
      label: h.label,
      stream: h.stream,
      monoOnly: ch !== 'mix' && h.channels < 2,
      state: {
        get gate() { return gate; },
        set gate(v) { gate = v; node.port.postMessage({ gate: v }); }
      },
      stop() {
        node.port.onmessage = null;
        try { (h.split || h.hp).disconnect(node); node.disconnect(); mute.disconnect(); } catch (e) { /* ok */ }
        release(h);
      }
    };
    const stab = makeStabilizer();
    node.port.onmessage = (e) => {
      const d = e.data;
      if (d.engine) { mic.engine = d.engine; return; }
      mic.readings++;
      const midi = stab(d, d.t * 1000);
      if (opts.onPitch) opts.onPitch({ midi, freq: d.freq, clarity: d.clarity, rms: d.rms });
    };
    return mic;
  }

  // jeito antigo: lê o analisador a cada 30 ms no fio principal
  function startMainMic(h, ch, opts) {
    const an = h.ctx.createAnalyser();
    const size = 2048;
    an.fftSize = size;
    if (h.split) h.split.connect(an, ch === 'R' ? 1 : 0);
    else h.hp.connect(an);
    const buf = new Float32Array(size);
    const yin = makeYin(h.ctx.sampleRate, size);
    const state = { gate: opts.gate || 0.012 };

    // setInterval (e não requestAnimationFrame): continua lendo mesmo se a aba
    // perder o foco, por exemplo ao transmitir a guia para o Chromecast.
    const stab = makeStabilizer();
    function tick() {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < size; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / size);
      let midi = null, freq = 0, clarity = 0;
      if (rms > state.gate) {
        const r = yin(buf, 0.15);
        freq = r.freq; clarity = r.clarity;
      }
      midi = stab({ freq, clarity }, performance.now());
      if (opts.onPitch) opts.onPitch({ midi, freq, clarity, rms });
    }
    const timer = setInterval(tick, 30);

    return {
      engine: 'js-main',
      state,
      label: h.label,
      stream: h.stream, // áudio do microfone (para mandar a voz para a caixa da TV)
      // pediu um canal (esquerdo/direito) mas o aparelho só tem um
      monoOnly: ch !== 'mix' && h.channels < 2,
      stop() {
        clearInterval(timer);
        try { (h.split || h.hp).disconnect(an); } catch (e) { /* ok */ }
        release(h);
      }
    };
  }

  K.Pitch = { makeYin, freqToMidi, midiName, noteName, startMic, listInputs, makeStabilizer };
})(window.K = window.K || {});
