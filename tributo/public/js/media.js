// Fontes de áudio/vídeo com a mesma interface:
// play(), pause(), seek(s), time(), isPlaying(), destroy(), onEnd
(function (K) {
  'use strict';

  // ---------- YouTube (API oficial do player incorporado; nada é baixado) ----------
  let ytReady = null;
  function loadYouTubeApi() {
    if (ytReady) return ytReady;
    ytReady = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev && prev(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => reject(new Error('Não consegui carregar o player do YouTube (sem internet ou bloqueado nesta página).'));
      document.head.appendChild(s);
      setTimeout(() => reject(new Error('O player do YouTube não respondeu.')), 15000);
    });
    ytReady.catch(() => { ytReady = null; });
    return ytReady;
  }

  async function YouTubeSource(container, videoId) {
    const YT = await loadYouTubeApi();
    container.innerHTML = '<div id="yt-slot"></div>';
    const src = { kind: 'youtube', onEnd: null };
    let player;
    // getCurrentTime() do YouTube anda "aos pulos"; suavizamos com o relógio local.
    let base = 0, baseAt = 0, playing = false;
    function sync() {
      if (!player || !player.getCurrentTime) return;
      const real = player.getCurrentTime() || 0;
      const est = playing ? base + (performance.now() - baseAt) / 1000 : base;
      if (!playing || Math.abs(real - est) > 0.12) { base = real; baseAt = performance.now(); }
    }
    try {
     await new Promise((resolve, reject) => {
      player = new YT.Player('yt-slot', {
        videoId,
        width: '100%', height: '100%',
        playerVars: { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0 },
        events: {
          onReady: () => resolve(),
          onError: (e) => reject(new Error(e.data === 101 || e.data === 150
            ? 'O dono desse vídeo não permite tocar fora do YouTube. Tente outro vídeo.'
            : 'O YouTube recusou esse vídeo (código ' + e.data + ').')),
          onStateChange: (e) => {
            playing = e.data === YT.PlayerState.PLAYING;
            base = player.getCurrentTime() || 0; baseAt = performance.now();
            if (e.data === YT.PlayerState.ENDED && src.onEnd) src.onEnd();
          }
        }
      });
     });
    } catch (e) {
      try { player.destroy(); } catch (err) { /* ok */ }
      container.innerHTML = '';
      throw e;
    }
    const timer = setInterval(sync, 250);
    src.play = () => player.playVideo();
    src.pause = () => player.pauseVideo();
    src.seek = (s) => { player.seekTo(Math.max(0, s), true); base = s; baseAt = performance.now(); };
    src.time = () => (playing ? base + (performance.now() - baseAt) / 1000 : base);
    src.isPlaying = () => playing;
    src.duration = () => player.getDuration() || 0;
    src.setVolume = (v) => player.setVolume(Math.round(v * 100));
    src.destroy = () => { clearInterval(timer); try { player.destroy(); } catch (e) { /* ok */ } container.innerHTML = ''; };
    return src;
  }

  // ---------- mudar o tom sem mudar o andamento ----------
  // AudioWorklet roda no fio de áudio do navegador (não trava a tela). Técnica de
  // "cabeças de leitura" que andam numa linha de atraso circular em outra velocidade,
  // com duas cabeças defasadas e cruzamento suave: é o pitch shifter clássico de
  // pedal de guitarra, leve e com atraso de só uns 40 ms.
  const PITCH_WORKLET = `
  class TributoPitch extends AudioWorkletProcessor {
    static get parameterDescriptors() { return [{ name: 'ratio', defaultValue: 1, minValue: 0.5, maxValue: 2 }]; }
    constructor() {
      super();
      this.size = Math.round(sampleRate * 0.045);
      this.buf = [new Float32Array(this.size * 2), new Float32Array(this.size * 2)];
      this.w = 0; this.phase = 0;
    }
    process(inputs, outputs, params) {
      const input = inputs[0], output = outputs[0];
      const ratio = params.ratio[0], n = output[0].length, size = this.size, len = size * 2;
      for (let c = 0; c < output.length; c++) {
        const inp = input[c] || input[0], out = output[c], buf = this.buf[c & 1];
        let w = this.w, ph = this.phase;
        for (let i = 0; i < n; i++) {
          buf[w] = inp ? inp[i] : 0;
          if (ratio === 1) { out[i] = buf[w]; w = (w + 1) % len; continue; }
          ph += (1 - ratio) / size; ph -= Math.floor(ph);
          let s = 0;
          for (let h = 0; h < 2; h++) {
            const p = (ph + h * 0.5) % 1;
            const d = p * size + 2;
            let r = w - d; if (r < 0) r += len;
            const i0 = Math.floor(r), f = r - i0, a = buf[i0], b = buf[(i0 + 1) % len];
            s += (a + (b - a) * f) * Math.sin(Math.PI * p);
          }
          out[i] = s * 0.7071;
          w = (w + 1) % len;
        }
        if (c === output.length - 1) { this.w = w; this.phase = ph; }
      }
      return true;
    }
  }
  registerProcessor('tributo-pitch', TributoPitch);`;
  const workletReady = new WeakMap();
  function addPitchWorklet(ctx) {
    if (!ctx.audioWorklet) return Promise.resolve(false);
    if (!workletReady.has(ctx)) {
      const url = URL.createObjectURL(new Blob([PITCH_WORKLET], { type: 'text/javascript' }));
      workletReady.set(ctx, ctx.audioWorklet.addModule(url).then(() => true, () => false));
    }
    return workletReady.get(ctx);
  }

  // ---------- Arquivo do próprio computador (mp3, mp4, webm...) ----------
  // O som passa pelo Web Audio: dá para tirar a voz original e mudar o tom.
  function FileSource(container, url) {
    container.innerHTML = '';
    const el = document.createElement('video');
    el.src = url;
    el.playsInline = true;
    el.preload = 'auto';
    container.appendChild(el);
    const src = { kind: 'file', onEnd: null };
    el.addEventListener('ended', () => src.onEnd && src.onEnd());
    src.play = () => el.play();
    src.pause = () => el.pause();
    src.seek = (s) => { el.currentTime = Math.max(0, s); };
    src.time = () => el.currentTime;
    src.isPlaying = () => !el.paused && !el.ended;
    src.duration = () => el.duration || 0;
    src.setVolume = (v) => { el.volume = v; };

    // cadeia de áudio montada só quando precisa (tirar voz ou mudar o tom)
    let ctx = null, chain = null, noVocal = false, semis = 0;
    async function build() {
      if (chain || (!noVocal && !semis)) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'playback' });
      const media = ctx.createMediaElementSource(el);
      // tirar a voz: esquerdo menos direito apaga o que está no centro (a voz);
      // o grave (bumbo e baixo, também no centro) volta por um filtro separado
      const split = ctx.createChannelSplitter(2);
      const inv = ctx.createGain(); inv.gain.value = -1;
      const side = ctx.createGain();
      const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 160;
      const lowGain = ctx.createGain(); lowGain.gain.value = 0.5;
      const sideHp = ctx.createBiquadFilter(); sideHp.type = 'highpass'; sideHp.frequency.value = 160;
      media.connect(split);
      split.connect(side, 0); split.connect(inv, 1); inv.connect(side);
      side.connect(sideHp);
      media.connect(low); low.connect(lowGain);
      const vocalMix = ctx.createGain(); sideHp.connect(vocalMix); lowGain.connect(vocalMix);
      const plain = ctx.createGain();
      media.connect(plain);
      const bus = ctx.createGain();
      let pitch = null;
      if (await addPitchWorklet(ctx)) {
        pitch = new AudioWorkletNode(ctx, 'tributo-pitch', { outputChannelCount: [2] });
        bus.connect(pitch); pitch.connect(ctx.destination);
      } else bus.connect(ctx.destination);
      chain = { vocalMix, plain, bus, pitch };
      apply();
    }
    function apply() {
      if (!chain) return;
      try { chain.vocalMix.disconnect(); chain.plain.disconnect(); } catch (e) { /* ok */ }
      (noVocal ? chain.vocalMix : chain.plain).connect(chain.bus);
      if (chain.pitch) chain.pitch.parameters.get('ratio').value = Math.pow(2, semis / 12);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    src.setNoVocal = async (on) => { noVocal = !!on; await build(); apply(); };
    src.setKey = async (k) => { semis = k; await build(); apply(); return !chain || !!chain.pitch; };
    const basePlay = src.play;
    src.play = () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); return basePlay(); };
    src.destroy = () => {
      el.pause(); el.removeAttribute('src'); el.load(); container.innerHTML = '';
      if (ctx) ctx.close().catch(() => {});
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    };
    return new Promise((resolve, reject) => {
      el.addEventListener('loadedmetadata', () => resolve(src), { once: true });
      el.addEventListener('error', () => reject(new Error('Não consegui abrir esse arquivo de áudio/vídeo.')), { once: true });
    });
  }

  // ---------- Faixa sintetizada a partir das próprias notas ----------
  // Toca a melodia como guia (e acordes, se o arquivo tiver #CHORDS).
  const ROOTS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function chordNotes(name) {
    const m = String(name).match(/^([A-G])([#b]?)(m?)(7?)$/);
    if (!m) return null;
    let r = ROOTS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const third = m[3] ? 3 : 4;
    const notes = [48 + r, 60 + r, 60 + r + third, 60 + r + 7];
    if (m[4]) notes.push(60 + r + 10);
    return notes;
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function SynthSource(container, song, opts) {
    opts = opts || {};
    container.innerHTML = '';
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    const leadBus = ctx.createGain();
    leadBus.gain.value = opts.guide !== undefined ? opts.guide : 0.6;
    leadBus.connect(master);
    const src = { kind: 'synth', onEnd: null };
    let startCtx = 0, pos = 0, playing = false, nodes = [], endTimer = null, key = 0;
    const spb = song.secPerBeat, gap = song.meta.gap / 1000;
    const total = song.duration + 1.5;

    // acordes: "0:C 32:G 64:Am"
    const chords = String(song.meta.chords || '').split(/\s+/).map((p) => {
      const [b, c] = p.split(':');
      return { t: gap + parseInt(b, 10) * spb, notes: chordNotes(c) };
    }).filter((c) => !isNaN(c.t) && c.notes);
    chords.forEach((c, i) => { c.end = i + 1 < chords.length ? chords[i + 1].t : song.duration; });

    function tone(freq, t0, t1, type, gain, bus) {
      const at = startCtx + t0 - pos;
      const end = startCtx + t1 - pos;
      if (end <= ctx.currentTime) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      const a = Math.max(at, ctx.currentTime);
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(gain, a + 0.02);
      g.gain.setTargetAtTime(gain * 0.7, a + 0.05, 0.2);
      g.gain.setTargetAtTime(0, Math.max(a + 0.03, end - 0.03), 0.03);
      o.connect(g).connect(bus);
      o.start(a);
      o.stop(end + 0.2);
      nodes.push(o);
    }

    function schedule() {
      for (const n of song.notes) {
        if (n.t1 <= pos || n.type === 'free') continue;
        tone(mtof(n.midi + key), Math.max(n.t0, pos), n.t1 - 0.01, 'triangle', 0.35, leadBus);
      }
      for (const c of chords) {
        if (c.end <= pos) continue;
        c.notes.forEach((m, i) => tone(mtof(m + key), Math.max(c.t, pos), c.end, i === 0 ? 'sine' : 'sine', i === 0 ? 0.22 : 0.06, master));
      }
      // contagem antes da primeira nota
      const beat = spb * 8;
      for (let t = 0; t < gap - 0.01; t += beat) {
        if (t < pos) continue;
        tone(t % (beat * 4) < 0.01 ? 1760 : 1320, t, t + 0.05, 'square', 0.05, master);
      }
    }

    src.play = async () => {
      if (playing) return;
      await ctx.resume();
      startCtx = ctx.currentTime + 0.05;
      playing = true;
      schedule();
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { src.pause(); src.onEnd && src.onEnd(); }, (total - pos) * 1000 + 100);
    };
    src.pause = () => {
      if (!playing) return;
      pos = src.time();
      playing = false;
      nodes.forEach((o) => { try { o.stop(); } catch (e) { /* ok */ } });
      nodes = [];
      clearTimeout(endTimer);
    };
    src.seek = (s) => {
      const was = playing;
      src.pause();
      pos = Math.max(0, s);
      if (was) src.play();
    };
    src.time = () => (playing ? Math.max(0, pos + ctx.currentTime - startCtx) : pos);
    src.isPlaying = () => playing;
    src.duration = () => total;
    src.setGuide = (v) => { leadBus.gain.value = v; };
    src.setKey = (k) => { key = k; if (playing) src.seek(src.time()); return true; };
    src.setVolume = (v) => { master.gain.value = v; };
    src.destroy = () => { src.pause(); ctx.close(); container.innerHTML = ''; };
    return Promise.resolve(src);
  }

  K.Media = { YouTubeSource, FileSource, SynthSource, loadYouTubeApi, addPitchWorklet };
})(window.K = window.K || {});
