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

  // ---------- Arquivo do próprio computador (mp3, mp4, webm...) ----------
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
    src.destroy = () => {
      el.pause(); el.removeAttribute('src'); el.load(); container.innerHTML = '';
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
    let startCtx = 0, pos = 0, playing = false, nodes = [], endTimer = null;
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
        tone(mtof(n.midi), Math.max(n.t0, pos), n.t1 - 0.01, 'triangle', 0.35, leadBus);
      }
      for (const c of chords) {
        if (c.end <= pos) continue;
        c.notes.forEach((m, i) => tone(mtof(m), Math.max(c.t, pos), c.end, i === 0 ? 'sine' : 'sine', i === 0 ? 0.22 : 0.06, master));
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
    src.setVolume = (v) => { master.gain.value = v; };
    src.destroy = () => { src.pause(); ctx.close(); container.innerHTML = ''; };
    return Promise.resolve(src);
  }

  K.Media = { YouTubeSource, FileSource, SynthSource, loadYouTubeApi };
})(window.K = window.K || {});
