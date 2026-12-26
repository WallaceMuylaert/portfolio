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

  const NOTE_NAMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
  function midiName(m) {
    const r = Math.round(m);
    return NOTE_NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
  }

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

  // Abre um microfone (ou um canal dele) e chama onPitch({midi, freq, clarity, rms})
  // umas 33 vezes por segundo. opts: deviceId, channel ('mix' | 'L' | 'R'), echo, gate.
  async function startMic(opts) {
    opts = opts || {};
    const ch = opts.channel === 'L' || opts.channel === 'R' ? opts.channel : 'mix';
    const h = await openInput(opts.deviceId, ch !== 'mix', opts.echo !== false);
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
    function tick() {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < size; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / size);
      let midi = null, freq = 0, clarity = 0;
      if (rms > state.gate) {
        const r = yin(buf, 0.15);
        freq = r.freq; clarity = r.clarity;
        if (freq > 65 && freq < 1100 && clarity > 0.8) midi = freqToMidi(freq);
      }
      if (opts.onPitch) opts.onPitch({ midi, freq, clarity, rms });
    }
    const timer = setInterval(tick, 30);

    return {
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

  K.Pitch = { makeYin, freqToMidi, midiName, startMic, listInputs };
})(window.K = window.K || {});
