// Tributo — palco: junta música, notas, cantores, pontuação e tela.
(function (K) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const TV = params.has('tv');
  const MAX_PLAYERS = 4;
  const DEFAULTS = { latLocal: 150, latPhone: 350, level: 'normal', guide: 60 };
  const LOCAL_KEY = TV ? 'players.local.tv' : 'players.local'; // a TV não herda os microfones do PC
  const COLORS = ['#ff4f8b', '#4fc3ff', '#b9f04f', '#c58bff'];
  const store = {
    get(k, d) { try { const v = localStorage.getItem('tributo.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('tributo.' + k, JSON.stringify(v)); } catch (e) { /* ok */ } }
  };

  const S = {
    song: null,        // música com notas (ou null no modo livre)
    songKey: '',
    youtube: '',       // id do vídeo escolhido
    media: null,
    players: [],       // cantores (microfones deste aparelho e celulares)
    lane: new K.Lane($('lane')),
    lyrics: new K.Lyrics($('ly-cur'), $('ly-next'), $('ly-lead')),
    level: store.get('level', DEFAULTS.level),
    pendingLevel: null, // dificuldade nova espera a próxima rodada
    lat: { local: store.get('lat.local', DEFAULTS.latLocal), phone: store.get('lat.remote', DEFAULTS.latPhone) },
    shift: 0,          // ms: positivo = letra mais tarde
    guide: store.get('guide', DEFAULTS.guide),
    server: false,
    link: null,
    room: '',
    joinUrl: '',
    showJoin: store.get('showJoin', true), // código da sala na tela inicial
    audience: new Map(), // celulares na sala (id -> nome); só cantam os que pedirem
    ended: false,
    unlocked: !TV
  };

  // ---------- utilidades ----------
  let toastT;
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, ms || 3500);
  }
  function fmt(s) {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function playing() { return !!(S.media && S.media.isPlaying()); }

  // tempo da música (com o ajuste de sincronia da letra)
  function musicTime() {
    return S.media ? S.media.time() - S.shift / 1000 : 0;
  }
  function latOf(p) { return p.kind === 'phone' ? S.lat.phone : S.lat.local; }

  // ---------- tela inicial ----------
  function showStart(msg) {
    $('c-title').textContent = S.song ? S.song.meta.title : (S.media ? 'Modo livre' : 'Escolha uma música');
    $('c-artist').textContent = S.song ? (S.song.meta.artist || '') : (S.media ? 'Sem arquivo de notas: mede só a afinação' : '');
    const ul = $('c-players');
    ul.innerHTML = '';
    S.players.forEach((p) => {
      const li = el('li', p.online ? '' : 'off', p.name);
      li.style.setProperty('--c', p.color);
      ul.appendChild(li);
    });
    if (!S.players.length) ul.appendChild(el('li', 'empty', TV ? 'Entre pelo celular para pontuar' : 'Sem cantores: só a música'));
    if (msg !== undefined) $('center-msg').textContent = msg;
    else $('center-msg').textContent = TV ? 'Aperte Tocar no celular.' : '';
    $('b-bigplay').hidden = !S.media;
    $('center').hidden = false;
  }
  function hideStart() { $('center').hidden = true; }

  // ---------- cantores ----------
  function freeColor() {
    return COLORS.find((c) => !S.players.some((p) => p.color === c)) || COLORS[0];
  }

  function makeScoring(p) {
    p.scorer = null; p.free = null; p.raw = []; p.label = '';
    if (S.song) {
      p.scorer = new K.Scoring.Scorer(S.song, S.level);
      p.scorer.onLine = (res) => onLineDone(p, res);
    } else if (S.media) {
      p.free = new K.Scoring.FreeMeter();
    }
  }

  function addPlayer(cfg, autostart) {
    if (S.players.length >= MAX_PLAYERS) { toast('Já tem ' + MAX_PLAYERS + ' cantores.'); return null; }
    const n = S.players.length + 1;
    const p = {
      id: cfg.kind === 'phone' ? 'ph-' + cfg.phoneId : 'loc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      kind: cfg.kind, phoneId: cfg.phoneId || null,
      name: cfg.name || (cfg.kind === 'phone' ? 'Celular ' + n : 'Cantor ' + n),
      deviceId: cfg.deviceId || '', channel: cfg.channel || 'mix', devLabel: cfg.devLabel || '',
      color: freeColor(), online: true, mic: null, level: 0, note: null
    };
    makeScoring(p);
    S.players.push(p);
    if (p.kind === 'local') { saveLocal(); if (autostart !== false) startLocal(p); }
    renderPlayers();
    return p;
  }

  function removePlayer(p) {
    if (p.mic) p.mic.stop();
    p.mic = null;
    S.players = S.players.filter((q) => q !== p);
    if (p.kind === 'local') saveLocal();
    renderPlayers();
    sendState(true);
  }

  function saveLocal() {
    store.set(LOCAL_KEY, S.players.filter((p) => p.kind === 'local').map((p) => ({ name: p.name, deviceId: p.deviceId, channel: p.channel, devLabel: p.devLabel })));
  }

  async function startLocal(p) {
    if (p.mic || p.starting) return;
    p.starting = true;
    renderPlayers();
    try {
      const mic = await K.Pitch.startMic({
        deviceId: p.deviceId, channel: p.channel, echo: $('c-echo').checked, gate: $('r-gate').value / 1000,
        onPitch: (r) => { p.level = r.rms; onVoice(p, r.midi); }
      });
      if (!S.players.includes(p)) { mic.stop(); return; }
      p.mic = mic;
      if (mic.monoOnly) toast('O microfone de ' + p.name + ' só tem um canal. Use "Normal" se ele não for um receptor duplo.', 6000);
      if (mic.label && !p.devLabel) { p.devLabel = mic.label; saveLocal(); }
    } catch (e) {
      p.mic = null;
      const msg = e && e.name === 'NotAllowedError' ? 'O navegador não liberou o microfone de ' + p.name + '.'
        : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'Não achei o microfone de ' + p.name + '. Escolha outro em Cantores.'
        : (e && e.message) || 'Não consegui ligar o microfone.';
      toast(msg, 6000);
    } finally {
      p.starting = false;
      renderPlayers();
    }
  }
  function startAllLocal() { S.players.forEach((p) => { if (p.kind === 'local') startLocal(p); }); }
  function restartLocal() { S.players.forEach((p) => { if (p.kind === 'local' && p.mic) { p.mic.stop(); p.mic = null; startLocal(p); } }); }

  function sourceText(p) {
    if (p.kind === 'phone') return p.online ? 'Celular' : 'Celular desconectado';
    const ch = p.channel === 'L' ? ' · canal esquerdo' : p.channel === 'R' ? ' · canal direito' : '';
    return (p.devLabel || 'Microfone padrão') + ch + (p.mic ? '' : p.starting ? ' · ligando…' : ' · desligado');
  }

  function renderPlayers() {
    const ul = $('players');
    ul.innerHTML = '';
    S.players.forEach((p) => {
      const li = el('li', 'player');
      li.style.setProperty('--c', p.color);
      const body = el('div', 'pbody');
      const name = el('input');
      name.value = p.name;
      name.maxLength = 16;
      name.setAttribute('aria-label', 'Nome do cantor');
      name.onchange = () => { p.name = name.value.trim() || p.name; if (p.kind === 'local') saveLocal(); renderBoard(true); sendState(true); };
      const src = el('small', '', sourceText(p));
      const meter = el('div', 'meter'); const fill = el('div', 'fill'); meter.appendChild(fill);
      p.meterEl = fill;
      body.appendChild(name); body.appendChild(src); body.appendChild(meter);
      li.appendChild(el('span', 'dot')); li.appendChild(body);
      if (p.kind === 'local' && !p.mic && !p.starting) {
        const on = el('button', 'mini', 'Ligar');
        on.onclick = () => startLocal(p);
        li.appendChild(on);
      }
      const rm = el('button', 'mini', 'Tirar');
      rm.setAttribute('aria-label', 'Tirar ' + p.name);
      rm.onclick = () => removePlayer(p);
      li.appendChild(rm);
      ul.appendChild(li);
    });
    $('players-empty').hidden = S.players.length > 0;
    // em tela bem estreita o número some para o menu caber numa linha
    $('b-singers').innerHTML = 'Cantores' + (S.players.length ? '<span class="hidden min-[400px]:inline"> (' + S.players.length + ')</span>' : '');
    renderBoard(true);
    if (!$('center').hidden && S.media) showStart($('center-msg').textContent);
  }

  async function fillDevices() {
    const sel = $('sel-dev');
    try {
      const list = await K.Pitch.listInputs();
      sel.innerHTML = '<option value="">Padrão do sistema</option>' + list.map((d) => '<option value="' + K.esc(d.id) + '">' + K.esc(d.label) + '</option>').join('');
    } catch (e) {
      toast(e && e.name === 'NotAllowedError' ? 'Libere o microfone no navegador para ver a lista.' : (e && e.message) || 'Não consegui listar os microfones.');
    }
  }

  // ---------- placar na tela ----------
  let boardKey = '';
  function renderBoard(force) {
    const key = S.players.map((p) => p.id + p.name + p.color + p.online).join('|');
    const ol = $('board');
    if (force || key !== boardKey) {
      boardKey = key;
      ol.innerHTML = '';
      S.players.forEach((p) => {
        const li = el('li', p.online ? '' : 'off');
        li.style.setProperty('--c', p.color);
        li.appendChild(el('span', 'name', p.name));
        p.scoreEl = el('b', 'score', '0');
        p.rateEl = el('span', 'rate', '');
        li.appendChild(p.scoreEl);
        li.appendChild(p.rateEl);
        ol.appendChild(li);
      });
    }
    S.players.forEach((p) => {
      if (p.scoreEl) p.scoreEl.textContent = p.scorer ? p.scorer.total().toLocaleString('pt-BR') : p.free ? p.free.percent() + '%' : '0';
    });
  }

  function onLineDone(p, res) {
    p.label = res.label;
    if (p.rateEl) {
      p.rateEl.textContent = res.label;
      p.rateEl.className = 'rate show r' + Math.min(5, Math.floor(res.ratio * 5));
      clearTimeout(p.rateT);
      p.rateT = setTimeout(() => { if (p.rateEl) p.rateEl.className = 'rate'; }, 1800);
    }
    if (p.kind === 'phone' && S.link) S.link.send({ type: 'line', to: p.phoneId, label: res.label });
  }

  // ---------- voz ----------
  function onVoice(p, midi) {
    p.note = midi;
    if (!playing() || !p.online) return;
    const now = musicTime();
    const t = now - latOf(p) / 1000;
    if (p.scorer) {
      if (midi !== null && p.raw.length < 40000) p.raw.push(now, midi);
      const r = p.scorer.feed(t, midi);
      S.lane.addSung(p.id, t, midi, r.hit, r.note ? r.note.midi : null);
    } else if (p.free) {
      p.free.feed(midi);
      S.lane.addSung(p.id, t, midi, midi !== null && Math.abs(midi - Math.round(midi)) < 0.25, null);
    }
  }

  // melhor parte acertada de cada nota, na cor de quem acertou mais
  function fillOf(n) {
    let best = 0, color = '#fff';
    for (const p of S.players) {
      if (!p.scorer) continue;
      const r = p.scorer.ratioOf(n);
      if (r > best) { best = r; color = p.color; }
    }
    return best ? { ratio: best, color } : null;
  }

  // ---------- carregar música ----------
  function setSong(text, origin) {
    let song;
    try { song = K.UltraStar.parse(text); } catch (e) { toast(e.message, 6000); return false; }
    S.song = song;
    S.songKey = (song.meta.artist + '|' + song.meta.title).toLowerCase();
    S.shift = store.get('shift.' + S.songKey, 0);
    S.lane.setSong(song);
    S.lyrics.setSong(song);
    S.players.forEach(makeScoring);
    $('now').textContent = song.meta.title + (song.meta.artist ? ' · ' + song.meta.artist : '');
    updateShiftUi();
    if (origin) toast('Notas carregadas: ' + song.notes.length + ' notas em ' + song.lines.length + ' linhas');
    return true;
  }

  function freeSong() {
    return { meta: { title: 'Modo livre', artist: '', gap: 0 }, lines: [], notes: [], minMidi: 48, maxMidi: 72, duration: 0, secPerBeat: 0.1 };
  }

  let mediaGen = 0;
  async function pickMedia(kind, arg) {
    // cada escolha ganha um número; se outra chegar enquanto esta carrega, a antiga é descartada
    const gen = ++mediaGen;
    if (S.media) { S.media.destroy(); S.media = null; }
    resetRun();
    $('c-title').textContent = 'Carregando…';
    $('c-artist').textContent = '';
    $('center-msg').textContent = '';
    $('b-bigplay').hidden = true;
    $('center').hidden = false;
    let media;
    try {
      if (kind === 'youtube') media = await K.Media.YouTubeSource($('media'), arg);
      else if (kind === 'file') media = await K.Media.FileSource($('media'), arg);
      else {
        if (!S.song) { showStart('Escolha uma música com notas primeiro.'); return; }
        media = await K.Media.SynthSource($('media'), S.song, { guide: S.guide / 100 });
      }
    } catch (e) {
      if (gen !== mediaGen) return;
      showStart(e.message);
      if (kind === 'youtube' && S.song) toast('Dá para cantar com a faixa guia: Músicas › Outras fontes.', 6000);
      return;
    }
    if (gen !== mediaGen) { media.destroy(); return; }
    S.media = media;
    S.media.onEnd = finish;
    if (!S.song) {
      // modo livre: sem melodia de referência
      S.songKey = '';
      S.lane.setSong(freeSong());
      S.lyrics.setSong(freeSong());
      $('now').textContent = 'Modo livre · só afinação (sem arquivo de notas)';
    }
    S.players.forEach(makeScoring);
    showStart();
    sendState(true);
  }

  // escolhe a melhor fonte para a música atual
  function autoMedia() {
    if (!S.song) return Promise.resolve();
    const m = S.song.meta;
    if (S.youtube) return pickMedia('youtube', S.youtube);
    if (m.youtube) { S.youtube = m.youtube; return pickMedia('youtube', m.youtube); }
    if (m.mp3 && S.server) return pickMedia('file', 'songs/' + encodeURIComponent(m.mp3));
    return pickMedia('synth');
  }

  async function loadFromUrl(url, yt) {
    let text;
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      text = K.UltraStar.decode(await r.arrayBuffer());
    } catch (e) {
      toast('Não consegui abrir ' + url);
      return;
    }
    S.youtube = yt ? K.UltraStar.youtubeId(yt) : '';
    if (setSong(text)) await autoMedia();
  }

  function useYoutube(id, keepNotes) {
    S.youtube = id;
    closePanel();
    if (S.song && (!keepNotes || /\(demo\)/i.test(S.song.meta.title))) S.song = null; // demo não combina com outro vídeo
    else if (S.song) toast('Usando as notas de "' + S.song.meta.title + '" com este vídeo.', 5000);
    pickMedia('youtube', id);
  }

  // ---------- rodada ----------
  function resetRun() {
    S.ended = false;
    $('results').hidden = true;
    // celulares que saíram durante a música saem do placar
    S.players.filter((p) => !p.online).forEach(removePlayer);
    if (S.pendingLevel) S.players.forEach(makeScoring);
    S.pendingLevel = null;
    S.players.forEach((p) => {
      if (p.scorer) p.scorer.reset();
      if (p.free) p.free.reset();
      p.raw = []; p.label = '';
    });
    S.lane.clearTrail();
    renderBoard(true);
    updateJoin();
  }

  async function play() {
    if (!S.media) { openPanel('musica'); return; }
    if (!S.unlocked) { $('unlock').hidden = false; return; }
    if (S.ended) { resetRun(); S.media.seek(0); }
    hideStart();
    closePanel();
    startAllLocal();
    try { await S.media.play(); } catch (e) { toast('O navegador bloqueou o som. Toque na tela e tente de novo.'); }
    if (!S.players.length) toast(TV ? 'Entre pelo celular para pontuar.' : 'Adicione um cantor em Cantores para pontuar.', 4500);
    sendState(true);
  }
  function pause() { if (S.media) S.media.pause(); sendState(true); }
  function toggle() { if (playing()) pause(); else play(); }
  function restart() {
    if (!S.media) return;
    resetRun();
    S.media.seek(0);
    play();
  }

  function finish() {
    if (S.ended) return;
    S.ended = true;
    if (S.media) S.media.pause();
    const rows = S.players.map((p) => {
      if (p.scorer) p.scorer.closeLines(1e9);
      return { p, score: p.scorer ? p.scorer.total() : p.free ? p.free.percent() : 0 };
    }).sort((a, b) => b.score - a.score);
    const free = !S.song;
    $('r-title').textContent = !rows.length ? 'Ninguém pontuou nesta música'
      : rows.length === 1 ? (free ? 'Afinação geral' : K.Scoring.rate(rows[0].score / 10000))
      : (rows[0].score === rows[1].score ? 'Empate!' : rows[0].p.name + ' venceu!');
    const ol = $('r-rank');
    ol.innerHTML = '';
    rows.forEach((r, i) => {
      const li = el('li');
      li.style.setProperty('--c', r.p.color);
      li.appendChild(el('span', 'pos', (i + 1) + 'º'));
      li.appendChild(el('span', 'name', r.p.name));
      li.appendChild(el('b', 'score', free ? r.score + '%' : r.score.toLocaleString('pt-BR')));
      li.appendChild(el('span', 'lbl', free ? 'afinação' : K.Scoring.rate(r.score / 10000)));
      ol.appendChild(li);
    });
    if (free) ol.appendChild(el('li', 'muted small note-li', 'Sem arquivo de notas, o app não sabe a melodia: isso mede só se a voz ficou perto de alguma nota.'));
    suggestLatency();
    $('results').hidden = false;
    updateJoin();
    sendState(true);
  }

  // Depois da música, sugere o atraso que faria a voz bater melhor com as notas
  // (um valor para microfones deste aparelho e outro para celulares).
  function suggestLatency() {
    const box = $('r-cal');
    box.innerHTML = '';
    if (!S.song) return;
    ['local', 'phone'].forEach((kind) => {
      const ps = S.players.filter((p) => p.kind === kind && p.scorer && p.raw.length >= 200);
      if (!ps.length) return;
      const p = ps.reduce((a, b) => (b.raw.length > a.raw.length ? b : a));
      const cur = S.lat[kind];
      const best = K.Scoring.bestLatency(S.song, p.raw, p.scorer.tol, cur);
      if (best === null) return;
      const row = el('div', 'cal');
      row.appendChild(el('p', '', (kind === 'phone' ? 'Pelo celular' : 'Pelo microfone deste aparelho') + ', a voz parece chegar com uns ' + best + ' ms de atraso (o ajuste está em ' + cur + ' ms).'));
      const b = el('button', 'ghost', 'Usar ' + best + ' ms');
      b.onclick = () => { setLatency(kind, best); row.remove(); toast('Atraso ajustado para ' + best + ' ms.'); };
      row.appendChild(b);
      box.appendChild(row);
    });
  }

  // ---------- celulares ----------
  function roomCode() {
    let r = store.get('room', '');
    if (!/^\d{4}$/.test(r)) { r = String(1000 + Math.floor(Math.random() * 9000)); store.set('room', r); }
    return r;
  }

  async function startRemote() {
    if (!S.server) {
      $('remote-info').textContent = 'Para cantar pelo celular, rode o servidor do Tributo no computador (npm start) e abra a página por ele.';
      $('b-showqr').hidden = true;
      return;
    }
    S.room = roomCode();
    S.link = new K.Link(S.room, 'tv', onRemote, () => {});
    let info = {};
    try { info = await (await fetch('api/info')).json(); } catch (e) { /* ok */ }
    // se a TV abriu por http://IP:8080, esse IP é o certo; senão, o primeiro IP da rede de casa
    const ip = /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname) ? location.hostname : ((info.ips && info.ips[0]) || location.hostname);
    S.joinUrl = info.httpsPort ? 'https://' + ip + ':' + info.httpsPort + '/mic.html?sala=' + S.room : '';
    $('tv-room').textContent = S.room;
    $('tv-url').textContent = S.joinUrl || 'O celular precisa de https: rode "npm run cert" e reinicie o servidor.';
    $('remote-info').textContent = S.joinUrl ? 'No celular, abra ' + S.joinUrl + ' (sala ' + S.room + '). Cada celular vira um cantor.' : $('tv-url').textContent;
    drawQr(S.joinUrl);
    updateJoin();
  }

  // QR code gerado aqui mesmo (vendor/qrcode.js), sem depender de internet
  function drawQr(url) {
    const box = $('qr');
    box.innerHTML = '';
    if (!url || typeof window.qrcode !== 'function') return;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'Código para entrar na sala' });
    } catch (e) { /* ok */ }
  }

  // código da sala dentro da tela inicial (só com o servidor rodando)
  function updateJoin() {
    $('tvlink').hidden = !(S.server && S.showJoin);
    $('b-showqr').textContent = S.showJoin ? 'Esconder o código da tela inicial' : 'Mostrar o código na tela inicial';
    const total = S.audience.size;
    const singing = S.players.filter((p) => p.kind === 'phone' && p.online).length;
    $('tv-peers').textContent = !total ? 'Ninguém na sala ainda'
      : (total === 1 ? '1 pessoa na sala' : total + ' pessoas na sala') + (singing ? ' · ' + singing + ' cantando' : ' · ninguém cantando ainda');
  }

  function phonePlayer(id) { return S.players.find((p) => p.phoneId === id); }

  function onRemote(msg) {
    if (msg.type === 'peers') {
      // todo celular que entra fica na plateia; vira cantor só quando pede
      const ids = msg.mics || [];
      ids.forEach((id) => { if (!S.audience.has(id)) S.audience.set(id, ''); const p = phonePlayer(id); if (p) p.online = true; });
      Array.from(S.audience.keys()).forEach((id) => { if (!ids.includes(id)) S.audience.delete(id); });
      S.players.filter((p) => p.kind === 'phone' && !ids.includes(p.phoneId)).forEach((p) => {
        if (playing()) { p.online = false; p.note = null; } else removePlayer(p);
      });
      renderPlayers();
      updateJoin();
      sendState(true);
      return;
    }
    const p = msg.from ? phonePlayer(msg.from) : null;
    if (msg.type === 'p') {
      if (p) { p.level = Number(msg.r) || 0; onVoice(p, typeof msg.m === 'number' ? msg.m : null); }
    } else if (msg.type === 'hello') {
      const name = typeof msg.name === 'string' ? msg.name.trim().slice(0, 16) : '';
      if (msg.from && S.audience.has(msg.from)) S.audience.set(msg.from, name);
      if (p && name) { p.name = name; renderPlayers(); }
      sendState(true);
    } else if (msg.type === 'sing') {
      // celular da plateia pede para cantar (ou para sair do palco)
      if (!msg.from || !S.audience.has(msg.from)) return;
      if (msg.on && p && !p.online) { p.online = true; renderBoard(true); }
      else if (msg.on && !p) {
        const np = addPlayer({ kind: 'phone', phoneId: msg.from, name: S.audience.get(msg.from) || '' });
        if (np) toast(np.name + ' vai cantar.');
      } else if (!msg.on && p) {
        if (playing()) { p.online = false; p.note = null; renderBoard(true); } else removePlayer(p);
      }
      updateJoin();
      sendState(true);
    } else if (msg.type === 'cmd') {
      const c = msg.cmd;
      if (c === 'play') play();
      else if (c === 'pause') pause();
      else if (c === 'toggle') toggle();
      else if (c === 'restart') restart();
      else if (c === 'shift') changeShift(Number(msg.v) || 0);
      else if (c === 'latency') setLatency('phone', S.lat.phone + (Number(msg.v) || 0));
    } else if (msg.type === 'load') {
      if (msg.file && /^songs\/[^/]+\.txt$/.test(msg.file)) loadFromUrl(msg.file, msg.youtube);
      else if (msg.youtube) {
        const id = K.UltraStar.youtubeId(msg.youtube);
        if (id) useYoutube(id, !!msg.keepNotes);
      }
    }
  }

  let lastSent = 0;
  function sendState(force) {
    if (!S.link) return;
    const now = performance.now();
    if (!force && now - lastSent < 250) return;
    lastSent = now;
    S.link.send({
      type: 'state',
      title: S.song ? S.song.meta.title : (S.media ? 'Modo livre' : ''),
      playing: playing(),
      free: !S.song,
      ended: S.ended,
      shift: S.shift,
      latency: S.lat.phone,
      audience: S.audience.size,
      full: S.players.length >= MAX_PLAYERS,
      players: S.players.map((p) => ({
        phone: p.phoneId, name: p.name, color: p.color,
        score: p.scorer ? p.scorer.total() : p.free ? p.free.percent() : 0
      }))
    });
  }

  // ---------- ajustes ----------
  function changeShift(delta) {
    S.shift = Math.max(-5000, Math.min(5000, S.shift + delta));
    if (S.songKey) store.set('shift.' + S.songKey, S.shift);
    updateShiftUi();
    S.lane.clearTrail();
    sendState(true);
  }
  function updateShiftUi() {
    const txt = (S.shift > 0 ? '+' : '') + S.shift + ' ms';
    $('shift-v').textContent = txt;
    $('shift-v2').textContent = txt;
    $('r-shift').value = S.shift;
  }
  function setLatency(kind, v) {
    S.lat[kind] = Math.max(0, Math.min(900, Math.round(v)));
    store.set(kind === 'phone' ? 'lat.remote' : 'lat.local', S.lat[kind]);
    $('r-lat-local').value = S.lat.local;
    $('r-lat-phone').value = S.lat.phone;
    $('lat-local-v').textContent = S.lat.local + ' ms';
    $('lat-phone-v').textContent = S.lat.phone + ' ms';
    sendState(true);
  }

  // ---------- painel ----------
  function openPanel(tab) {
    $('panel').hidden = false;
    if (tab) showTab(tab);
    updateJoin();
  }
  function closePanel() { $('panel').hidden = true; updateJoin(); }
  function showTab(tab) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('[data-open]').forEach((b) => b.classList.toggle('on', b.dataset.open === tab));
    document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    if (tab === 'cantores' && $('sel-dev').options.length <= 1) fillDevices();
  }

  async function fillLibrary() {
    let songs = [];
    try {
      const r = await fetch('api/songs', { cache: 'no-store' });
      if (r.ok && /json/.test(r.headers.get('content-type') || '')) { songs = await r.json(); S.server = true; }
    } catch (e) { /* sem servidor */ }
    if (!songs.length) songs = [{ file: 'songs/demo-acende-a-luz.txt', title: 'Acende a luz (demo)', artist: 'melodia de Beethoven, domínio público' }];
    K.library = songs;
    $('library').innerHTML = songs.map((s, i) => '<li><button data-i="' + i + '"><b>' + K.esc(s.title) + '</b><span>' +
      K.esc(s.artist || '') + (s.youtube ? ' · YouTube' : '') + '</span></button></li>').join('');
  }

  // ---------- laço de desenho ----------
  let lastBoard = 0, lastMeter = 0, wasPlaying = null;
  function frame(ts) {
    requestAnimationFrame(frame);
    const t = musicTime();
    // a faixa mostra o trecho que a voz está cantando agora (atraso do 1º cantor)
    const lat = S.players.length ? latOf(S.players[0]) : S.lat.local;
    S.lane.draw(t - lat / 1000, S.players, fillOf);
    S.lyrics.update(t);
    if (ts - lastBoard > 120) { lastBoard = ts; renderBoard(false); }
    if (ts - lastMeter > 60 && !$('panel').hidden) {
      lastMeter = ts;
      S.players.forEach((p) => { if (p.meterEl) p.meterEl.style.width = Math.min(100, (p.level || 0) * 400) + '%'; });
    }
    if (S.media) {
      const dur = S.song && S.song.notes.length ? S.song.duration + 1.5 : S.media.duration();
      $('progress-fill').style.width = dur ? Math.min(100, (100 * t) / dur) + '%' : '0';
      $('clock').textContent = fmt(t) + (dur ? ' / ' + fmt(dur) : '');
      // vídeos do YouTube costumam ter final longo: encerra após a última nota
      if (S.song && S.song.notes.length && playing() && t > S.song.duration + 4 && S.media.kind !== 'synth') finish();
      if (playing()) sendState(false);
    }
    // letra escondida enquanto a tela inicial ou o resultado estão abertos
    document.body.classList.toggle('idle', !$('center').hidden || !$('results').hidden);
    const now = playing();
    if (now !== wasPlaying) {
      wasPlaying = now;
      $('b-play').textContent = now ? '❚❚' : '▶';
      document.body.classList.toggle('singing', now);
      updateJoin();
    }
  }

  // ---------- eventos ----------
  function bind() {
    document.querySelectorAll('[data-open]').forEach((b) => {
      b.onclick = () => { if (!$('panel').hidden && b.classList.contains('on')) closePanel(); else openPanel(b.dataset.open); };
    });
    $('b-close').onclick = closePanel;
    document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
    $('b-full').onclick = fullscreen;
    $('b-play').onclick = toggle;
    $('b-bigplay').onclick = play;
    $('b-restart').onclick = restart;
    $('b-again').onclick = restart;
    $('b-other').onclick = () => { $('results').hidden = true; showStart(); openPanel('musica'); };
    $('b-unlock').onclick = () => { S.unlocked = true; $('unlock').hidden = true; toast('Som ativado. Agora é pelo celular.'); };
    document.querySelectorAll('[data-shift]').forEach((b) => { b.onclick = () => changeShift(parseInt(b.dataset.shift, 10)); });

    $('library').onclick = (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      closePanel();
      loadFromUrl(K.library[+b.dataset.i].file);
    };
    $('f-notes').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const text = K.UltraStar.decode(await f.arrayBuffer());
      e.target.value = '';
      if (setSong(text, true)) { closePanel(); autoMedia(); }
    };
    $('b-paste').onclick = () => { if (setSong($('t-notes').value, true)) { closePanel(); autoMedia(); } };
    $('b-yt').onclick = () => {
      const id = K.UltraStar.youtubeId($('i-yt').value);
      if (!id) { toast('Não reconheci esse link do YouTube.'); return; }
      useYoutube(id, true);
    };
    $('yt-form').onsubmit = async (e) => {
      e.preventDefault();
      const ul = $('yt-results');
      ul.innerHTML = '<li class="muted">Buscando…</li>';
      try {
        const items = await K.YTSearch.search($('i-ytq').value, $('c-karaoke').checked);
        K.YTSearch.render(ul, items, (id) => useYoutube(id, true));
      } catch (err) {
        ul.innerHTML = '';
        ul.appendChild(el('li', 'muted', err.message));
        // sem chave: leva direto para o passo a passo
        if (/chave/i.test(err.message)) {
          const li = el('li');
          const b = el('button', 'ghost w-full', 'Ver como pegar a chave (5 minutos)');
          b.onclick = () => { showTab('ajustes'); $('yt-guide').scrollIntoView({ behavior: 'smooth' }); };
          li.appendChild(b);
          ul.appendChild(li);
        }
      }
    };
    $('b-ytkey').onclick = () => {
      K.YTSearch.setKey($('i-ytkey').value);
      $('i-ytkey').value = '';
      $('ytkey-info').textContent = K.YTSearch.getKey() ? 'Chave salva neste navegador.' : 'Chave apagada.';
    };
    if (K.YTSearch.getKey()) $('ytkey-info').textContent = 'Já tem uma chave salva neste navegador. Para apagar, salve com o campo vazio.';
    K.YTSearch.serverKey().then((has) => { if (has) $('ytkey-info').textContent = 'O servidor já tem a chave; a busca funciona em todos os aparelhos.'; });
    $('f-media').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      S.youtube = '';
      closePanel();
      pickMedia('file', URL.createObjectURL(f));
    };
    $('b-synth').onclick = () => { S.youtube = ''; closePanel(); pickMedia('synth'); };

    // cantores
    $('b-add').onclick = () => {
      const sel = $('sel-dev');
      const opt = sel.options[sel.selectedIndex];
      addPlayer({ kind: 'local', deviceId: sel.value, channel: $('sel-ch').value, devLabel: sel.value && opt ? opt.textContent : '' });
    };
    $('b-devs').onclick = fillDevices;
    $('b-showqr').onclick = () => { S.showJoin = !S.showJoin; store.set('showJoin', S.showJoin); updateJoin(); };
    $('r-gate').oninput = (e) => { S.players.forEach((p) => { if (p.mic) p.mic.state.gate = e.target.value / 1000; }); };
    $('c-echo').onchange = restartLocal;

    // ajustes
    $('s-level').value = S.level;
    $('s-level').onchange = (e) => {
      S.level = e.target.value; store.set('level', S.level);
      S.pendingLevel = S.level;
      if (playing()) toast('A dificuldade muda a partir da próxima rodada.');
      else { resetRun(); toast('Dificuldade trocada.'); }
    };
    // volta atrasos, letra, dificuldade e melodia guia ao padrão
    $('b-reset').onclick = () => {
      setLatency('local', DEFAULTS.latLocal);
      setLatency('phone', DEFAULTS.latPhone);
      changeShift(-S.shift);
      S.level = DEFAULTS.level; store.set('level', S.level); $('s-level').value = S.level;
      S.pendingLevel = S.level;
      if (!playing()) resetRun();
      S.guide = DEFAULTS.guide; store.set('guide', S.guide); $('r-guide').value = S.guide;
      if (S.media && S.media.setGuide) S.media.setGuide(S.guide / 100);
      toast('Ajustes de volta ao padrão.');
    };
    $('r-lat-local').oninput = (e) => setLatency('local', parseInt(e.target.value, 10));
    $('r-lat-phone').oninput = (e) => setLatency('phone', parseInt(e.target.value, 10));
    $('r-shift').oninput = (e) => changeShift(parseInt(e.target.value, 10) - S.shift);
    $('r-guide').value = S.guide;
    $('r-guide').oninput = (e) => {
      S.guide = parseInt(e.target.value, 10); store.set('guide', S.guide);
      if (S.media && S.media.setGuide) S.media.setGuide(S.guide / 100);
    };

    document.addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const k = e.key;
      if (TV && !S.unlocked && (k === 'Enter' || k === ' ')) { $('b-unlock').click(); e.preventDefault(); return; }
      const kind = S.players.length && S.players[0].kind === 'phone' ? 'phone' : 'local';
      if (k === ' ' || k === 'MediaPlayPause') { toggle(); e.preventDefault(); }
      else if (k === 'r' || k === 'R') restart();
      else if (k === 'ArrowLeft') { changeShift(-50); e.preventDefault(); }
      else if (k === 'ArrowRight') { changeShift(50); e.preventDefault(); }
      else if (k === 'ArrowUp') { setLatency(kind, S.lat[kind] + 20); toast('Atraso: ' + S.lat[kind] + ' ms', 1200); e.preventDefault(); }
      else if (k === 'ArrowDown') { setLatency(kind, S.lat[kind] - 20); toast('Atraso: ' + S.lat[kind] + ' ms', 1200); e.preventDefault(); }
      else if (k === 'f' || k === 'F') fullscreen();
      else if (k === 'm' || k === 'M') { if ($('panel').hidden) openPanel('musica'); else closePanel(); }
      else if (k === 'Escape') closePanel();
    });
  }

  function fullscreen() {
    const de = document.documentElement;
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (de.requestFullscreen) de.requestFullscreen();
    } catch (e) { /* ok */ }
  }

  async function boot() {
    if (TV) document.body.classList.add('tv');
    // página de teste publicada no Claude: lá não entra iframe do YouTube nem conexão com o celular
    if (window.claude && typeof window.claude.use === 'function') {
      document.body.classList.add('preview');
      $('preview-note').hidden = false;
    }
    bind();
    setLatency('local', S.lat.local);
    updateShiftUi();
    await fillLibrary();
    startRemote();
    if (TV) $('unlock').hidden = false;
    // microfones deste aparelho salvos da última vez (o PC começa com um).
    // Se o navegador ainda não liberou o microfone, eles ligam ao apertar Cantar.
    let granted = false;
    try { granted = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch (e) { /* ok */ }
    const saved = store.get(LOCAL_KEY, null);
    const cfgs = Array.isArray(saved) ? saved : (TV ? [] : [{ name: 'Cantor 1', deviceId: '', channel: 'mix' }]);
    cfgs.slice(0, MAX_PLAYERS).forEach((c) => addPlayer({ kind: 'local', name: c.name, deviceId: c.deviceId, channel: c.channel, devLabel: c.devLabel }, granted));
    const first = params.get('musica');
    await loadFromUrl(first && /^songs\/[\w .()-]+\.txt$/.test(first) ? first : K.library[0].file);
    requestAnimationFrame(frame);
  }

  boot();
})(window.K = window.K || {});
