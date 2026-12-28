// Tributo — palco: junta música, notas, cantores, pontuação e tela.
(function (K) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const TV = params.has('tv');
  // ?sala=1234 na página da TV: convidado que canta de casa, junto com a sala de alguém
  const GUEST = /^\d{4}$/.test(params.get('sala') || '') ? params.get('sala') : '';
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
    mode: '',          // 'ws' = servidor de casa; 'p2p' = pela internet
    preview: false,
    link: null,
    room: '',
    roomOn: false,
    roomStatus: '',
    joinUrl: '',
    inviteUrl: '',
    songText: '',      // texto UltraStar da música atual (vai para os convidados)
    mediaKind: '', mediaArg: '',
    songGen: 0,        // muda a cada música escolhida
    round: 0,          // muda a cada rodada (recomeçar)
    guest: GUEST,      // sala de quem convidou
    myId: '',
    host: null,        // último estado recebido da TV de quem convidou
    hostSongGen: -1, hostRound: -1, lastSeek: 0,
    others: [],        // no convidado: os outros cantores da sala
    mixer: null,       // voz dos celulares na caixa deste aparelho
    voice: store.get('voice', true),
    voiceVol: store.get('voiceVol', 80),
    voiceEcho: store.get('voiceEcho', true),
    monLocal: store.get('monLocal', false), // voz dos microfones daqui na caixa
    autoLat: store.get('autoLat', true),    // aprende o atraso da voz durante a música
    key: 0,            // tom em semitons (vale para a faixa guia e arquivos)
    noVocal: store.get('noVocal', false),
    applause: store.get('applause', true),
    queue: [],         // fila de músicas pedidas
    hist: new Map(),   // nome -> comparação com o histórico, depois de cada música
    current: null,     // de onde veio a música atual (para a lista de já cantadas)
    autoPlay: false, nextT: null,
    showJoin: store.get('showJoin', true), // código da sala na tela inicial
    audience: new Map(), // celulares na sala (id -> nome); só cantam os que pedirem
    ended: false,
    unlocked: !TV && !GUEST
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
  function scoreOf(p) {
    return p.scorer ? p.scorer.total() : p.free ? p.free.percent() : p.remote ? (Number(p.remote.score) || 0) : 0;
  }

  // ---------- tela inicial ----------
  function showStart(msg) {
    $('c-title').textContent = S.song ? S.song.meta.title : (S.media ? 'Modo livre' : 'Escolha uma música');
    const lic = S.current && libEntry(S.current.file);
    $('c-artist').textContent = S.song ? (S.song.meta.artist || '') + (lic && lic.license ? ' · ' + lic.license : '') : (S.media ? 'Sem arquivo de notas: mede só a afinação' : '');
    const ul = $('c-players');
    ul.innerHTML = '';
    S.players.forEach((p) => {
      const li = el('li', p.online ? '' : 'off', p.name);
      li.style.setProperty('--c', p.color);
      ul.appendChild(li);
    });
    S.others.forEach((o) => { const li = el('li', '', o.name); li.style.setProperty('--c', o.color); ul.appendChild(li); });
    if (!ul.children.length) ul.appendChild(el('li', 'empty', S.roomOn || TV ? 'Ninguém cantando ainda: leia o QR code' : 'Sem cantores: só a música'));
    if (msg !== undefined) $('center-msg').textContent = msg;
    else $('center-msg').textContent = TV ? 'Aperte Tocar no celular.' : S.guest ? 'A música começa aqui junto com a TV da sala.' : '';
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
    if (p.kind === 'remote') { p.remote = { score: 0, label: '' }; return; } // pontua no aparelho do convidado
    if (S.song) {
      // o atraso aprendido na música anterior vira o ponto de partida da próxima
      const lag = p.learnedLag !== undefined ? p.learnedLag : latOf(p) / 1000;
      p.scorer = new K.Scoring.Scorer(S.song, S.level, { lag, auto: S.autoLat });
      p.scorer.onLine = (res) => onLineDone(p, res);
    } else if (S.media) {
      p.free = new K.Scoring.FreeMeter();
    }
  }

  function addPlayer(cfg, autostart) {
    if (S.players.length >= MAX_PLAYERS) { toast('Já tem ' + MAX_PLAYERS + ' cantores.'); return null; }
    const n = S.players.length + 1;
    const p = {
      id: cfg.kind === 'phone' ? 'ph-' + cfg.phoneId : cfg.kind === 'remote' ? 'gs-' + cfg.guestId + '-' + cfg.key
        : 'loc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      kind: cfg.kind, phoneId: cfg.phoneId || null, guestId: cfg.guestId || null, key: cfg.key || null,
      name: cfg.name || (cfg.kind === 'phone' ? 'Celular ' + n : 'Cantor ' + n),
      deviceId: cfg.deviceId || '', channel: cfg.channel || 'mix', devLabel: cfg.devLabel || '',
      color: freeColor(), online: true, mic: null, level: 0, note: null,
      auto: !!cfg.auto // microfone padrão que ninguém escolheu: sai quando um celular canta
    };
    makeScoring(p);
    S.players.push(p);
    if (p.kind === 'local') { saveLocal(); if (autostart !== false) startLocal(p); }
    renderPlayers();
    if (S.guest && p.kind === 'local') sendGuest();
    return p;
  }

  function removePlayer(p) {
    if (p.mic) p.mic.stop();
    p.mic = null;
    S.players = S.players.filter((q) => q !== p);
    monitorLocal();
    if (p.kind === 'local') saveLocal();
    renderPlayers();
    if (S.guest && p.kind === 'local') sendGuest();
    sendState(true);
  }

  // Quem abre a sala é a tela do karaokê: toca a música, mostra a letra e o placar e
  // recebe as vozes. O microfone do próprio PC só canta se alguém escolher isso.
  function dropAutoLocal() {
    const auto = S.players.filter((p) => p.kind === 'local' && p.auto);
    if (!auto.length) return;
    auto.forEach(removePlayer);
    toast('Este aparelho ficou só como tela. Quem canta é o celular.', 5000);
  }

  function saveLocal() {
    store.set(LOCAL_KEY, S.players.filter((p) => p.kind === 'local').map((p) => ({ name: p.name, deviceId: p.deviceId, channel: p.channel, devLabel: p.devLabel, auto: !!p.auto })));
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
      monitorLocal();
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
    if (p.kind === 'phone') return !p.online ? 'Celular desconectado' : S.mixer && S.mixer.voices.has(p.phoneId) ? 'Celular · voz na caixa' : 'Celular';
    if (p.kind === 'remote') return p.online ? 'De casa, pela internet' : 'Saiu da sala';
    const ch = (p.channel === 'L' ? ' · canal esquerdo' : p.channel === 'R' ? ' · canal direito' : '') +
      (S.autoLat && p.learnedLag !== undefined ? ' · atraso ' + Math.round(p.learnedLag * 1000) + ' ms' : '') +
      (p.mic && p.mic.engine === 'wasm-simd' ? ' · WebAssembly' : '');
    return (p.devLabel || 'Microfone padrão') + ch + (p.mic ? '' : p.starting ? ' · ligando…' : ' · desligado');
  }

  // "Só a tela" ou "Também canto aqui": o que este aparelho faz na sala
  function renderMode() {
    const sing = S.players.some((p) => p.kind === 'local');
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'canto') === sing));
    $('mode-box').hidden = !!S.guest;
  }
  function setMode(m) {
    const locals = S.players.filter((p) => p.kind === 'local');
    if (m === 'tela') {
      if (!locals.length) return;
      if (playing() && !confirm('Tirar o microfone deste aparelho no meio da música? A pontuação dele para aqui.')) return;
      locals.forEach(removePlayer);
      toast('Este aparelho ficou só como tela. Quem canta é o celular.', 4000);
    } else if (!locals.length) {
      const p = addPlayer({ kind: 'local', name: 'Cantor ' + (S.players.length + 1) });
      if (p) toast('Microfone deste aparelho ligado. Para escolher um sem fio ou com fio, abra Cantores.', 5000);
    }
    renderMode();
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
      name.onchange = () => {
        p.name = name.value.trim() || p.name;
        p.auto = false; // a pessoa assumiu este microfone
        if (p.kind === 'local') saveLocal();
        if (S.guest && p.kind === 'local') { sendGuest(); syncGuestName(); }
        renderBoard(true); sendState(true);
      };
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
    renderMode();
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
    const key = S.players.map((p) => p.id + p.name + p.color + p.online).join('|') + '#' + S.others.map((o) => o.name + o.color).join('|');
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
      // no convidado: quem canta nos outros aparelhos da sala
      S.others.forEach((o) => {
        const li = el('li');
        li.style.setProperty('--c', o.color);
        li.appendChild(el('span', 'name', o.name));
        o.scoreEl = el('b', 'score', '0');
        li.appendChild(o.scoreEl);
        li.appendChild(el('span', 'rate', ''));
        ol.appendChild(li);
      });
    }
    const free = !S.song;
    S.players.forEach((p) => {
      if (p.scoreEl) p.scoreEl.textContent = free ? scoreOf(p) + '%' : scoreOf(p).toLocaleString('pt-BR');
    });
    S.others.forEach((o) => {
      if (o.scoreEl) o.scoreEl.textContent = free ? (Number(o.score) || 0) + '%' : (Number(o.score) || 0).toLocaleString('pt-BR');
    });
  }

  function onLineDone(p, res) {
    showRate(p, res);
    if (p.kind === 'phone' && S.link) S.link.send({ type: 'line', to: p.phoneId, label: res.label });
    if (S.guest) sendGuestScores(true);
  }
  function showRate(p, res) {
    p.label = res.label;
    if (p.rateEl) {
      p.rateEl.textContent = res.label;
      p.rateEl.className = 'rate show r' + Math.min(5, Math.floor(res.ratio * 5));
      clearTimeout(p.rateT);
      p.rateT = setTimeout(() => { if (p.rateEl) p.rateEl.className = 'rate'; }, 1800);
    }
  }

  // ---------- voz ----------
  function onVoice(p, midi) {
    // com o tom mudado, quem canta acompanha a música; a nota volta ao tom do arquivo para pontuar
    if (midi !== null && S.key && S.media && S.media.setKey) midi -= S.key;
    p.note = midi;
    if (!playing() || !p.online) return;
    const now = musicTime();
    const t = now - latOf(p) / 1000;
    if (p.scorer) {
      if (midi !== null && p.raw.length < 40000) p.raw.push(now, midi);
      const r = p.scorer.feed(now, midi); // o Scorer desconta o atraso que ele mesmo aprendeu
      if (S.autoLat) p.learnedLag = p.scorer.lag;
      S.lane.addSung(p.id, r.t, midi, r.hit, r.note ? r.note.midi : null);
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
    S.songText = text;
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
    stopNextCountdown();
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
      const alt = kind === 'youtube' && ALT_VIDEO[arg];
      if (alt) {
        toast('Esse vídeo não abriu. Tentando outra versão…', 4000);
        if (S.current && S.current.youtube === arg) S.current.youtube = alt;
        S.youtube = alt;
        return pickMedia('youtube', alt);
      }
      showStart(e.message);
      if (kind === 'youtube' && S.song) toast('Dá para cantar com a faixa guia: Músicas › Outras fontes.', 6000);
      return;
    }
    if (gen !== mediaGen) { media.destroy(); return; }
    S.media = media;
    // música só de áudio (acervo): sem tela preta, o fundo do tema aparece com a capa
    if (kind === 'file' && /^acervo\//.test(arg)) {
      const v = $('media').querySelector('video');
      const entry = S.current && libEntry(S.current.file);
      if (v) { v.style.background = 'transparent'; if (entry && entry.cover) { v.poster = entry.cover; v.classList.add('audio-only'); } }
    }
    if (!S.guest) S.key = 0; // música nova começa no tom original
    if (media.setNoVocal && S.noVocal) media.setNoVocal(true);
    if (media.setKey && S.key) media.setKey(S.key);
    updateKeyUi();
    S.mediaKind = kind; S.mediaArg = kind === 'youtube' || (kind === 'file' && /^acervo\//.test(arg)) ? arg : '';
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
    S.songGen++;
    sendSong();
    sendState(true);
    if (S.guest && S.host) guestSync(S.host);
    if (S.autoPlay) { S.autoPlay = false; play(); } // veio da fila
  }

  // escolhe a melhor fonte para a música atual
  function autoMedia() {
    if (!S.song) return Promise.resolve();
    const m = S.song.meta;
    if (S.youtube) return pickMedia('youtube', S.youtube);
    if (m.youtube) { S.youtube = m.youtube; return pickMedia('youtube', m.youtube); }
    if (S.current && S.current.audio && S.current.file) { // áudio do acervo
      const e = libEntry(S.current.file);
      if (e && e.audio === S.current.audio) return pickMedia('file', S.current.audio);
    }
    if (m.mp3 && S.server) return pickMedia('file', 'songs/' + encodeURIComponent(m.mp3));
    return pickMedia('synth');
  }

  async function loadFromUrl(url, yt, title) {
    if (/^meu:/.test(url)) return loadMeu(url.slice(4));
    const entry = libEntry(url);
    S.current = { file: url, youtube: yt || '', title: title || '', audio: entry && entry.audio ? entry.audio : '' };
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

  function useYoutube(id, keepNotes, title) {
    S.current = { youtube: id, keepNotes: !!keepNotes, title: title || '' };
    S.youtube = id;
    closePanel();
    if (S.song && (!keepNotes || /\(demo\)/i.test(S.song.meta.title))) S.song = null; // demo não combina com outro vídeo
    else if (S.song) toast('Usando as notas de "' + S.song.meta.title + '" com este vídeo.', 5000);
    pickMedia('youtube', id);
  }

  // ---------- rodada ----------
  function resetRun() {
    S.ended = false;
    S.round++;
    $('results').hidden = true;
    // celulares que saíram durante a música saem do placar
    S.players.filter((p) => !p.online).forEach(removePlayer);
    if (S.pendingLevel) S.players.forEach(makeScoring);
    S.pendingLevel = null;
    S.players.forEach((p) => {
      if (p.scorer) p.scorer.reset();
      if (p.free) p.free.reset();
      if (p.remote) p.remote = { score: 0, label: '' };
      p.raw = []; p.label = '';
    });
    S.lane.clearTrail();
    renderBoard(true);
    updateJoin();
  }

  // no convidado, os botões mandam o pedido para a TV da sala, que comanda todo mundo
  function play() { if (S.guest) { guestAsk('play'); return; } return doPlay(); }
  async function doPlay() {
    if (!S.media) { openPanel('musica'); return; }
    if (!S.unlocked) { $('unlock').hidden = false; return; }
    if (S.mixer) S.mixer.resume();
    if (S.ended) { resetRun(); S.media.seek(0); }
    hideStart();
    closePanel();
    startAllLocal();
    try { await S.media.play(); } catch (e) { toast('O navegador bloqueou o som. Toque na tela e tente de novo.'); }
    if (!S.players.length && !S.guest) toast(TV ? 'Entre pelo celular para pontuar.' : 'Adicione um cantor em Cantores para pontuar.', 4500);
    sendState(true);
  }
  function pause() { if (S.guest) { guestAsk('pause'); return; } if (S.media) S.media.pause(); sendState(true); }
  function toggle() { if (S.guest) { guestAsk('toggle'); return; } if (playing()) pause(); else play(); }
  function restart() {
    if (S.guest) { guestAsk('restart'); return; }
    if (!S.media) return;
    resetRun();
    S.media.seek(0);
    play();
  }

  function finish() {
    if (S.ended) return;
    S.ended = true;
    if (S.media) S.media.pause();
    S.players.forEach((p) => { if (p.scorer) p.scorer.closeLines(1e9); });
    if (S.guest) sendGuestScores(true);
    renderResults();
    suggestLatency();
    $('results').hidden = false;
    if (!S.guest) savePlayed();
    S.hist = new Map();
    clearTimeout(S.histT);
    S.histT = setTimeout(recordHistory, 2000); // espera as notas finais de quem canta de casa
    if (S.applause && K.Voice) {
      const best = Math.max(0, ...S.players.map(scoreOf), ...S.others.map((o) => Number(o.score) || 0));
      if (best > 0) K.Voice.applause(S.song ? best / 10000 : best / 100);
    }
    startNextCountdown();
    updateJoin();
    sendState(true);
  }

  // ranking; refeito quando a nota final de quem canta de casa chega depois
  function renderResults() {
    const rows = S.players.map((p) => ({ p, score: scoreOf(p) }))
      .concat(S.others.map((o) => ({ p: o, score: Number(o.score) || 0 })))
      .sort((a, b) => b.score - a.score);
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
      const h = S.hist.get(r.p.name);
      if (h) li.appendChild(el('span', 'hist', h));
      ol.appendChild(li);
    });
    if (free) ol.appendChild(el('li', 'muted small note-li', 'Sem arquivo de notas, o app não sabe a melodia: isso mede só se a voz ficou perto de alguma nota.'));
  }

  // ---------- histórico ----------
  // Grava a rodada de cada cantor deste aparelho (a TV guarda a sala toda) e compara
  // com o recorde e com a última vez na mesma música.
  async function recordHistory() {
    if (!K.History || !S.song || !S.ended) return;
    const musica = S.song.meta.title + (S.song.meta.artist ? ' · ' + S.song.meta.artist : '');
    const ps = S.players.filter((p) => p.kind !== 'remote' || !S.guest);
    for (const p of ps) {
      const pontos = scoreOf(p);
      if (!pontos) continue;
      const prev = await K.History.lookup(p.name, musica);
      S.hist.set(p.name, !prev ? 'Primeira vez nesta música'
        : pontos > prev.best ? 'Recorde! Antes era ' + prev.best.toLocaleString('pt-BR')
        : (pontos >= prev.last ? '+' : '−') + Math.abs(pontos - prev.last).toLocaleString('pt-BR') + ' desde a última vez');
      await K.History.add({ nome: p.name, musica, pontos, nivel: S.level, livre: false });
    }
    if (S.ended && !$('results').hidden) renderResults();
    renderHistory();
  }
  async function renderHistory() {
    if (!K.History) return;
    const list = await K.History.summary();
    const ul = $('hist');
    ul.innerHTML = '';
    list.slice(0, 12).forEach((h) => {
      const li = el('li', 'player');
      const body = el('div', 'pbody');
      body.appendChild(el('b', '', h.nome + ' · recorde ' + h.best.toLocaleString('pt-BR')));
      const tr = h.trend === null ? '' : h.trend > 150 ? ' · subindo +' + h.trend.toLocaleString('pt-BR') : h.trend < -150 ? ' · caindo ' + h.trend.toLocaleString('pt-BR') : ' · estável';
      body.appendChild(el('small', '', h.rodadas + (h.rodadas === 1 ? ' música' : ' músicas') + ' · média recente ' + h.media.toLocaleString('pt-BR') + tr + (h.bestMusica ? ' · recorde em ' + h.bestMusica : '')));
      li.appendChild(body);
      ul.appendChild(li);
    });
    $('hist-empty').hidden = list.length > 0;
    $('b-histclear').hidden = !list.length;
  }

  // Depois da música, sugere o atraso que faria a voz bater melhor com as notas
  // (um valor para microfones deste aparelho e outro para celulares).
  function suggestLatency() {
    const box = $('r-cal');
    box.innerHTML = '';
    if (!S.song) return;
    if (S.autoLat) {
      // o atraso foi aprendido durante a música: guarda como novo padrão de cada tipo
      ['local', 'phone'].forEach((kind) => {
        const lags = S.players.filter((p) => p.kind === kind && p.scorer && p.scorer.lagHistory.length >= 3).map((p) => p.scorer.lag * 1000).sort((a, b) => a - b);
        if (!lags.length) return;
        const ms = Math.round(lags[lags.length >> 1] / 10) * 10;
        if (Math.abs(ms - S.lat[kind]) < 30) return;
        setLatency(kind, ms);
        box.appendChild(el('p', 'cal muted small', (kind === 'phone' ? 'Pelo celular' : 'Pelo microfone deste aparelho') + ', a voz chegou com uns ' + ms + ' ms de atraso. Já ajustei sozinho.'));
      });
      return;
    }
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

  // ---------- já cantadas e sugestões ----------
  // A TV lembra o que a sala cantou (quantas vezes e o recorde), e os celulares
  // veem a mesma lista. As sugestões são clássicos de karaokê que viram busca no YouTube.
  const SUGGESTIONS = K.Sugestoes || []; // dados em js/sugestoes.js
  // vídeo reserva de cada "Toque e cante", se o primeiro não deixar tocar incorporado
  const ALT_VIDEO = {};
  SUGGESTIONS.forEach((g) => (g.p || []).forEach((v) => { if (v.ids && v.ids[1]) ALT_VIDEO[v.ids[0]] = v.ids[1]; }));
  function playedList() { const l = store.get('played', []); return Array.isArray(l) ? l : []; }
  function savePlayed() {
    const c = S.current;
    if (!c || (!c.file && !c.youtube)) return;
    const title = (S.song ? S.song.meta.title + (S.song.meta.artist ? ' · ' + S.song.meta.artist : '') : c.title) || 'Vídeo do YouTube';
    const k = c.file ? 'f:' + c.file : 'y:' + c.youtube;
    const best = Math.max(0, ...S.players.map(scoreOf));
    const list = playedList().filter((x) => x && x.k !== k);
    const old = playedList().find((x) => x && x.k === k) || { count: 0, best: 0 };
    list.unshift({ k, title: String(title).slice(0, 80), file: c.file || '', youtube: c.youtube || '', keepNotes: !!c.keepNotes,
      count: old.count + 1, best: Math.max(old.best || 0, S.song ? best : 0), last: Date.now() });
    store.set('played', list.slice(0, 40));
    renderPlayed();
    renderSugg();
    sendLib();
    // lista compartilhada: só vídeos do YouTube, só a TV da sala, e se estiver ligado em Ajustes
    if (c.youtube && !S.guest && store.get('nuvem.on', true) && K.Nuvem) {
      K.Nuvem.registrar(c.youtube, best).then(() => loadShared(true)).catch(() => {});
    }
  }
  function itemOf(x) { return x.file ? { file: x.file, youtube: x.youtube, title: x.title } : { youtube: x.youtube, keepNotes: x.keepNotes, title: x.title }; }
  function renderPlayed() {
    const ul = $('played');
    ul.innerHTML = '';
    const list = playedList();
    list.slice(0, 15).forEach((x) => {
      const li = el('li');
      const b = el('button', 'yt-item');
      const txt = el('span');
      txt.appendChild(el('b', '', x.title));
      txt.appendChild(el('small', '', (x.count === 1 ? '1 vez' : x.count + ' vezes') + (x.best ? ' · recorde ' + x.best.toLocaleString('pt-BR') : '') + (x.youtube ? ' · YouTube' : '')));
      b.appendChild(txt);
      b.onclick = () => (S.guest ? guestLoad(itemOf(x)) : request(itemOf(x)));
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('played-empty').hidden = list.length > 0;
  }
  // as sugestões crescem sozinhas: "Em alta" vem do YouTube (Brasil e fora) e cada artista
  // de um vídeo cantado aqui ("Artista - Música") entra na fileira de artistas
  let trendGroups = [];
  function playedArtists() {
    const out = [];
    playedList().forEach((x) => {
      const m = String(x.title || '').replace(/\s*[([][^)\]]*[)\]]/g, '').match(/^(.+?)\s+[-–]\s+.+$/);
      if (m && m[1].length <= 40 && !/karaok/i.test(m[1])) out.push(m[1].trim());
    });
    return out;
  }
  function suggGroups() {
    const base = SUGGESTIONS.map((g) => Object.assign({}, g));
    const art = base.find((g) => g.a);
    if (art) {
      const seen = new Set(art.a.map((n) => n.toLowerCase()));
      const extra = playedArtists().filter((n) => { const k = n.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
      art.a = extra.concat(art.a).slice(0, 80);
    }
    const first = base.filter((g) => g.p), rest = base.filter((g) => !g.p);
    return first.concat(trendGroups, sharedGroup ? [sharedGroup] : [], rest);
  }
  // músicas mais cantadas em qualquer Tributo (lista compartilhada no Cloudflare)
  let sharedGroup = null;
  async function loadShared(force) {
    if (!K.Nuvem) return;
    try {
      const l = await K.Nuvem.lista(force);
      sharedGroup = l && l.length ? { g: 'Mais cantadas no Tributo', v: l.slice(0, 80).map((m) => ({ id: m.id, t: m.titulo || 'Vídeo do YouTube', c: m.canal, n: m.vezes, r: m.recorde })) } : null;
      const info = $('nuvem-info');
      if (info) info.textContent = l ? 'Ligada: ' + (l.total || l.length) + (l.total === 1 ? ' música' : ' músicas') + ' na lista.' : 'Ainda sem servidor: a lista aparece quando o endereço estiver salvo.';
      renderSugg(); sendLib();
    } catch (e) {
      const info = $('nuvem-info');
      if (info) info.textContent = e.message;
    }
  }
  async function loadTrending() {
    if (!K.YTSearch.getKey() && !(await K.YTSearch.serverKey())) return;
    try {
      const [br, us] = await Promise.all([K.YTSearch.trending('BR'), K.YTSearch.trending('US')]);
      trendGroups = [];
      if (br.length) trendGroups.push({ g: 'Em alta no Brasil', q: br });
      if (us.length) trendGroups.push({ g: 'Em alta lá fora', q: us });
      if (trendGroups.length) { renderSugg(); sendLib(); }
    } catch (e) { /* sem "em alta": fica a lista fixa */ }
  }
  const suggOpen = new Set(), suggTouched = new Set();
  function renderSugg() {
    const box = $('sugg');
    box.innerHTML = '';
    suggGroups().forEach((grp) => {
      // cada grupo abre e fecha; lembra quais ficaram abertos
      const n = (grp.a || grp.q || grp.v || grp.p || []).length;
      const d = el('details', 'sugg-grp');
      d.open = suggOpen.has(grp.g) || (!suggTouched.has(grp.g) && /^(Toque e cante|Em alta|Artistas|Mais cantadas)/.test(grp.g));
      d.ontoggle = () => { suggTouched.add(grp.g); if (d.open) suggOpen.add(grp.g); else suggOpen.delete(grp.g); };
      const sum = el('summary', 'sugg-g', grp.g);
      sum.appendChild(el('small', '', ' ' + n));
      d.appendChild(sum);
      const items = el('div', 'sugg-items');
      d.appendChild(items);
      box.appendChild(d);
      (grp.a || []).forEach((name) => {
        const b = el('button', 'mini artist', name);
        b.title = 'Buscar músicas de ' + name + ' em versão karaokê';
        b.onclick = () => { $('i-ytq').value = name; $('c-karaoke').checked = true; $('yt-form').requestSubmit(); $('i-ytq').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
        items.appendChild(b);
      });
      (grp.p || []).forEach((v) => {
        const b = el('button', 'mini play', v.t);
        b.title = v.t + ' · ' + v.a + ' (toca direto)';
        b.onclick = () => { const title = v.t + ' · ' + v.a; if (S.guest) { closePanel(); guestLoad({ youtube: v.ids[0], keepNotes: true, title }); } else request({ youtube: v.ids[0], keepNotes: true, title }); };
        items.appendChild(b);
      });
      (grp.v || []).forEach((v) => {
        const b = el('button', 'mini shared', v.t);
        b.title = (v.c ? v.c + ' · ' : '') + 'cantada ' + v.n + (v.n === 1 ? ' vez' : ' vezes') + (v.r ? ' · recorde ' + v.r : '');
        b.onclick = () => { if (S.guest) { closePanel(); guestLoad({ youtube: v.id, keepNotes: true, title: v.t }); } else request({ youtube: v.id, keepNotes: true, title: v.t }); };
        items.appendChild(b);
      });
      (grp.q || []).forEach((q) => {
        const [title, artist] = q.split('|');
        const b = el('button', 'mini', title);
        b.title = title + ' · ' + artist;
        b.onclick = () => { $('i-ytq').value = title + ' ' + artist; $('c-karaoke').checked = true; $('yt-form').requestSubmit(); $('i-ytq').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
        items.appendChild(b);
      });
    });
  }
  // lista para os celulares (já cantadas + sugestões)
  // o canal P2P recusa mensagens acima de ~16 KB, então a lista vai em partes:
  // 'lib' (já cantadas + começo do acervo), 'libmore' (resto do acervo) e um 'sugg' por grupo
  let libGen = 0;
  function sendLib() {
    if (!S.link || S.guest) return;
    const gen = ++libGen;
    const acervo = (K.meu || []).slice(0, 300).concat((K.library || []).slice(0, 60))
      .map((s) => ({ file: s.file, title: String(s.title || '').slice(0, 80), artist: String(s.artist || '').slice(0, 60), license: String(s.license || '').slice(0, 30), karaoke: !!s.karaoke }));
    const groups = suggGroups().map((g) => g.v ? Object.assign({}, g, { v: g.v.slice(0, 60).map((v) => Object.assign({}, v, { t: String(v.t).slice(0, 90), c: String(v.c || '').slice(0, 40) })) }) : g);
    const CH = 40;
    S.link.send({ type: 'lib', gen, groups: groups.length, played: playedList().slice(0, 12).map((x) => ({ k: x.k, title: x.title, count: x.count, best: x.best })), acervo: acervo.slice(0, CH) });
    for (let i = CH; i < acervo.length; i += CH) S.link.send({ type: 'libmore', gen, acervo: acervo.slice(i, i + CH) });
    groups.forEach((grp, i) => S.link.send({ type: 'sugg', gen, i, grp }));
  }
  // o celular pede uma busca e a TV faz com a chave dela (só a TV precisa da chave)
  async function remoteSearch(msg) {
    if (!msg.from) return;
    const now = performance.now();
    if (now - (lastChat.get('s' + msg.from) || 0) < 1500) return;
    lastChat.set('s' + msg.from, now);
    let out;
    try {
      const items = await K.YTSearch.search(String(msg.q || '').slice(0, 80), !!msg.karaoke);
      out = { type: 'results', to: msg.from, items: items.slice(0, 12) };
    } catch (e) {
      out = { type: 'results', to: msg.from, error: /chave/i.test(e.message) ? 'A busca precisa da chave do YouTube. Coloque a chave em Ajustes, na TV (tem um passo a passo lá). Colar o link continua funcionando.' : e.message };
    }
    if (S.link) S.link.send(out);
  }

  // ---------- boas-vindas ----------
  // Na primeira vez mostra os três caminhos; depois lembra a escolha (o logo volta para cá).
  function welcome(show) {
    $('welcome').hidden = !show;
    document.body.classList.toggle('welcoming', !!show);
  }

  // ---------- aparência: tema e tamanho ----------
  function renderLook() {
    const T = K.Theme;
    const box = $('themes');
    box.innerHTML = '';
    Object.keys(T.THEMES).forEach((k) => {
      const b = el('button', 'swatch' + (T.theme === k ? ' on' : ''));
      b.dataset.t = k;
      b.appendChild(el('span', 'dots'));
      b.appendChild(el('b', '', T.THEMES[k].name));
      b.onclick = () => { T.setTheme(k); renderLook(); };
      box.appendChild(b);
    });
    const sz = $('sizes');
    sz.innerHTML = '';
    Object.keys(T.SIZES).forEach((k) => {
      const b = el('button', T.size === k ? 'on' : '', T.SIZES[k]);
      b.onclick = () => { T.setSize(k); renderLook(); };
      sz.appendChild(b);
    });
  }

  // ---------- tour guiado ----------
  // Na primeira vez em cada aparelho, depois da tela de entrada: um passeio curto
  // pela tela. O "?" no topo mostra de novo.
  function hostSteps() {
    const room = S.roomOn && S.showJoin;
    const card = (show) => () => { $('center').style.visibility = show ? '' : 'hidden'; }; // a faixa fica atrás do cartão
    return [
      { title: 'Bem-vindo ao Tributo', text: 'Um karaokê que dá nota pela sua voz, nota por nota. Em um minuto você conhece tudo. Dá para pular quando quiser.' },
      room && { el: '#tvlink', title: 'Todo mundo entra pelo QR code', text: 'Cada pessoa aponta a câmera do celular para este código. Quem vai cantar aperta "Quero cantar" e o celular vira o microfone.' },
      { el: '#mode-box', title: 'Este aparelho canta ou só mostra?', text: '"Só a tela" deixa este aparelho com o vídeo, a letra e o placar. "Também canto aqui" liga o microfone dele. Um microfone com fio ou sem fio você escolhe em Cantores.' },
      { el: '#b-pick', title: 'Escolha a música', text: 'Busque no YouTube, use as sugestões ou repita as já cantadas. Quem está no celular também pede música, e ela entra na fila.' },
      { el: '#b-bigplay', before: card(true), title: 'Aperte Cantar', text: 'A música começa aqui. Quem canta vê a letra também no celular, com uma seta dizendo se é para subir ou descer a voz.' },
      { el: '#lane', before: card(false), title: 'Como ganhar pontos', text: 'Cada barra é uma nota, com o nome escrito (Dó, Ré, Mi). Quanto mais alta, mais aguda. A linha colorida é a voz de cada um: encoste nas barras para pontuar.' },
      { el: '#bar', before: card(true), title: 'Controles', text: 'Tocar e pausar, recomeçar, pular para a próxima da fila e abrir a conversa da sala.' },
      { el: '#b-help', title: 'Ficou alguma dúvida?', text: 'Toque no ? aqui em cima a qualquer hora para ver este passeio de novo.' }
    ].filter(Boolean);
  }
  function guestSteps() {
    return [
      { el: '#guestbox', title: 'Você está cantando de casa', text: 'A música toca aqui e na TV da sala ao mesmo tempo, e seus pontos entram no placar de todo mundo.' },
      { el: '#g-name', title: 'Seu nome no placar', text: 'Escreva como quer aparecer para a turma.' },
      { title: 'Use fone de ouvido', text: 'Assim o microfone escuta só a sua voz, e não a música. Cante seguindo as barras: mais alta é mais aguda.' },
      { el: '#b-chat', title: 'Converse com a sala', text: 'Mande mensagens e reações que aparecem na TV de todo mundo.' }
    ];
  }
  function startTour(force) {
    if (TV || S.preview) return;
    const key = S.guest ? 'convidado' : 'home';
    if (!force && K.Tour.seen(key)) return;
    // espera as telas de entrada fecharem
    const busy = S.casting || !$('welcome').hidden || !$('cast').hidden || !$('unlock').hidden;
    if (busy) { setTimeout(() => startTour(force), 600); return; }
    closePanel();
    K.Tour.run(key, S.guest ? guestSteps() : hostSteps(), { last: 'Bora cantar', onClose: () => { $('center').style.visibility = ''; } });
  }

  // ---------- levar para a TV ----------
  // Como no Just Dance: a TV mostra a sala e o celular vira o controle e o microfone.
  // Com Chromecast, o Chrome abre o Tributo direto na TV (Presentation API); sem ele,
  // mostra os outros jeitos.
  async function castToTv() {
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    const url = base + '?tv=1&abrir=' + S.room;
    $('cast-url').textContent = base.replace(/^https?:\/\//, '') + '?tv';
    if (window.PresentationRequest && S.room && S.mode !== 'ws') {
      S.casting = true; // o tour espera a escolha da TV
      try {
        const req = new PresentationRequest([url]);
        await req.start();
        S.casting = false;
        // a TV assume a sala; este aparelho vira o controle
        if (S.link) S.link.close();
        if (S.media) S.media.pause();
        location.href = 'mic.html?sala=' + S.room;
        return;
      } catch (e) {
        S.casting = false;
        $('cast-msg').textContent = e && e.name === 'NotAllowedError' ? 'Nenhuma TV foi escolhida. Dá para levar de outro jeito:' : 'Não achei um Chromecast na rede. Dá para levar de outro jeito:';
      }
    } else $('cast-msg').textContent = 'Escolha o jeito que combina com a sua TV:';
    $('cast').hidden = false;
  }

  // ---------- fila de músicas ----------
  // Como num karaokê de bar: enquanto uma música toca, o que for pedido entra na fila
  // e começa sozinho depois do resultado.
  function busy() { return playing() || !!(S.media && !S.ended && S.media.time() > 1); }
  function request(item) {
    item.title = String(item.title || (item.file ? 'Música da biblioteca' : 'Vídeo do YouTube')).slice(0, 80);
    item.by = String(item.by || '').slice(0, 16);
    if (busy()) {
      if (S.queue.length >= 30) { toast('A fila já tem 30 músicas.'); return; }
      S.queue.push(item);
      toast('Na fila: ' + item.title + (item.by ? ' (pedida por ' + item.by + ')' : ''));
      renderQueue();
      sendState(true);
      return;
    }
    playItem(item, false);
  }
  function playItem(item, auto) {
    closePanel();
    S.autoPlay = !!auto;
    if (item.file) loadFromUrl(item.file, item.youtube, item.title);
    else useYoutube(item.youtube, !!item.keepNotes, item.title);
  }
  function playNext() {
    stopNextCountdown();
    const item = S.queue.shift();
    renderQueue();
    if (item) { $('results').hidden = true; playItem(item, true); }
  }
  let nextLeft = 0;
  function startNextCountdown() {
    stopNextCountdown();
    if (!S.queue.length || S.guest) { $('r-next').hidden = true; return; }
    nextLeft = 15;
    $('r-next').hidden = false;
    $('r-next-title').textContent = S.queue[0].title + (S.queue[0].by ? ' · ' + S.queue[0].by : '');
    const tick = () => {
      $('r-next-count').textContent = 'começa em ' + nextLeft + 's';
      if (nextLeft-- <= 0) { playNext(); return; }
      S.nextT = setTimeout(tick, 1000);
    };
    tick();
  }
  function stopNextCountdown() { clearTimeout(S.nextT); S.nextT = null; $('r-next').hidden = true; }
  function renderQueue() {
    const ul = $('queue');
    ul.innerHTML = '';
    S.queue.forEach((q, i) => {
      const li = el('li', 'player');
      const body = el('div', 'pbody');
      body.appendChild(el('b', '', (i + 1) + '. ' + q.title));
      body.appendChild(el('small', '', q.by ? 'Pedida por ' + q.by : 'Pedida aqui'));
      li.appendChild(body);
      const now = el('button', 'mini', 'Tocar');
      now.onclick = () => { S.queue.splice(i, 1); renderQueue(); playItem(q, false); };
      const rm = el('button', 'mini', 'Tirar');
      rm.onclick = () => { S.queue.splice(i, 1); renderQueue(); sendState(true); };
      li.appendChild(now); li.appendChild(rm);
      ul.appendChild(li);
    });
    $('queue-empty').hidden = S.queue.length > 0;
    $('b-skip').hidden = !S.queue.length || !!S.guest;
  }
  // pula para a próxima da fila (do notebook ou pelo celular)
  function skipSong() {
    if (!S.queue.length) { toast('A fila está vazia. Escolha uma música em Músicas ou pelo celular.'); return; }
    if (S.media) S.media.pause();
    $('results').hidden = true;
    playNext();
  }

  // ---------- tom ----------
  function setKey(k) {
    k = Math.max(-6, Math.min(6, Math.round(k)));
    if (!S.media) return;
    if (!S.media.setKey) {
      if (k !== 0) toast('O YouTube não deixa mudar o tom do vídeo. Cantar uma oitava abaixo ou acima também pontua.', 6000);
      k = 0;
    } else S.media.setKey(k);
    S.key = k;
    updateKeyUi();
    S.lane.clearTrail();
    sendState(true);
  }
  function keyText(k) { return !k ? 'Original' : (k > 0 ? '+' : '−') + Math.abs(k) + (Math.abs(k) === 1 ? ' semitom' : ' semitons'); }
  function updateKeyUi() { $('key-v').textContent = keyText(S.key); }

  // voz dos microfones daqui na caixa (um por aparelho, mesmo com dois canais)
  function monitorLocal() {
    if (!S.mixer) return;
    if (S.monLocal) S.mixer.resume();
    const keys = [];
    if (S.monLocal) {
      S.players.forEach((p) => {
        if (p.kind !== 'local' || !p.mic || !p.mic.stream) return;
        const key = p.deviceId || 'padrao';
        if (keys.includes(key)) return;
        keys.push(key);
        S.mixer.addLocal(key, p.mic.stream);
      });
    }
    S.mixer.keepLocal(keys);
  }

  // ---------- celulares ----------
  function roomCode() {
    // "Levar para a TV": a TV abre a sala que o celular já estava usando
    const abrir = params.get('abrir');
    if (TV && /^\d{4}$/.test(abrir || '')) { store.set('room', abrir); return abrir; }
    let r = store.get('room', '');
    if (!/^\d{4}$/.test(r)) { r = String(1000 + Math.floor(Math.random() * 9000)); store.set('room', r); }
    return r;
  }

  function newRoomCode() {
    const r = String(1000 + Math.floor(Math.random() * 9000));
    store.set('room', r);
    return r;
  }

  // Abre a sala da TV. Com o servidor de casa, pelo Wi-Fi; sem ele (Tributo publicado),
  // pela internet: celulares pelo QR e convidados de longe pelo link "Chamar quem está longe".
  async function startRemote() {
    if (S.preview) {
      $('remote-info').textContent = 'Na página de teste a sala não funciona. Abra o Tributo publicado (no seu portfólio) ou pelo servidor em casa.';
      $('b-showqr').hidden = true;
      $('voice-box').hidden = true;
      return;
    }
    S.mode = S.server ? 'ws' : 'p2p';
    if (S.guest) { startGuest(); return; }
    S.room = roomCode();
    await openRoom();
  }

  async function openRoom() {
    if (S.link) S.link.close();
    S.audience.clear();
    S.link = new K.Link(S.room, 'tv', onRemote, onRoomStatus, S.mode);
    S.roomOn = true;
    openMixer();
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    if (S.mode === 'ws') {
      let info = {};
      try { info = await (await fetch('api/info')).json(); } catch (e) { /* ok */ }
      // se a TV abriu por http://IP:8080, esse IP é o certo; senão, o primeiro IP da rede de casa
      const ip = /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname) ? location.hostname : ((info.ips && info.ips[0]) || location.hostname);
      const https = info.httpsPort ? 'https://' + ip + ':' + info.httpsPort + '/' : '';
      S.joinUrl = https ? https + 'mic.html?sala=' + S.room : '';
      S.inviteUrl = https ? https + '?sala=' + S.room : '';
      $('tv-how').textContent = 'Todo mundo pode entrar: aponte a câmera para o código, na mesma rede Wi-Fi. Quem for cantar aperta "Quero cantar".';
    } else {
      S.joinUrl = base + 'mic.html?sala=' + S.room;
      S.inviteUrl = base + '?sala=' + S.room;
      $('tv-how').textContent = 'Todo mundo pode entrar: aponte a câmera para o código, de qualquer rede. Quem for cantar aperta "Quero cantar".';
    }
    $('tv-room').textContent = S.room;
    $('tv-url').textContent = S.joinUrl || 'O celular precisa de https: rode "npm run cert" e reinicie o servidor.';
    $('remote-info').textContent = !S.joinUrl ? $('tv-url').textContent
      : 'No celular, abra ' + S.joinUrl + ' ou leia o QR code (sala ' + S.room + '). ' +
        (S.mode !== 'ws' ? 'Quem está longe canta de casa pelo botão abaixo: a música toca no aparelho de cada um.' : 'Quem está longe só entra pelo Tributo publicado na internet.');
    $('b-invite').hidden = $('b-invite2').hidden = !S.inviteUrl || S.mode === 'ws';
    drawQr(S.joinUrl);
    updateJoin();
  }

  // voz dos celulares na caixa: funciona nos dois jeitos da sala (precisa de internet)
  function makeMixer() {
    if (S.mixer || !K.Voice) return;
    S.mixer = new K.Voice.Mixer('');
    S.mixer.set({ on: S.voice, volume: S.voiceVol / 100, echo: S.voiceEcho });
    S.mixer.onChange = renderPlayers;
  }
  function openMixer() {
    makeMixer();
    if (S.mixer && typeof window.Peer === 'function') S.mixer.listen(S.room);
  }
  function stageVoices() {
    if (S.mixer) S.mixer.keepOnly(S.players.filter((p) => p.kind === 'phone' && p.online).map((p) => p.phoneId));
  }

  function onRoomStatus(st) {
    S.roomStatus = st;
    if (st === 'ocupada') {
      // o código está preso (outra aba ou TV recarregada): troca por outro
      S.room = newRoomCode();
      toast('Abri a sala com outro número: ' + S.room + '.', 5000);
      openRoom();
      return;
    }
    if (st === 'sem-suporte') $('remote-info').textContent = 'Este navegador não consegue abrir a sala. Use o Chrome, o Edge ou o Safari atualizados.';
    updateJoin();
  }

  async function invite() {
    if (!S.inviteUrl) return;
    const data = { title: 'Tributo', text: 'Entra na minha sala do Tributo para cantar comigo de casa:', url: S.inviteUrl };
    try {
      if (navigator.share) { await navigator.share(data); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(S.inviteUrl); toast('Link copiado. Mande para quem está longe: ' + S.inviteUrl, 7000); }
    catch (e) { toast('Mande este link para quem está longe: ' + S.inviteUrl, 9000); }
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
    $('b-chat').hidden = !(S.roomOn || S.guest);
    $('steps').hidden = !!S.guest;
    $('tvlink').hidden = !(S.roomOn && S.showJoin && !S.guest);
    $('guestbox').hidden = !S.guest;
    $('b-showqr').textContent = S.showJoin ? 'Esconder o código da tela inicial' : 'Mostrar o código na tela inicial';
    const total = S.audience.size;
    const singing = S.players.filter((p) => (p.kind === 'phone' || p.kind === 'remote') && p.online).length;
    const st = S.roomStatus;
    $('tv-peers').textContent = st === 'conectando' ? 'Abrindo a sala…'
      : st === 'caiu' ? 'A internet caiu, tentando de novo…'
      : !total ? 'Ninguém na sala ainda'
      : (total === 1 ? '1 pessoa na sala' : total + ' pessoas na sala') + (singing ? ' · ' + singing + ' cantando' : ' · ninguém cantando ainda');
  }

  function phonePlayer(id) { return S.players.find((p) => p.phoneId === id); }

  function onRemote(msg) {
    if (msg.type === 'peers') {
      // todo celular que entra fica na plateia; vira cantor só quando pede
      const ids = msg.mics || [];
      ids.forEach((id) => { if (!S.audience.has(id)) S.audience.set(id, ''); const p = phonePlayer(id); if (p) p.online = true; });
      Array.from(S.audience.keys()).forEach((id) => { if (!ids.includes(id)) S.audience.delete(id); });
      S.players.filter((p) => (p.kind === 'phone' && !ids.includes(p.phoneId)) || (p.kind === 'remote' && !ids.includes(p.guestId))).forEach((p) => {
        if (playing()) { p.online = false; p.note = null; } else removePlayer(p);
      });
      renderPlayers();
      updateJoin();
      stageVoices();
      sendSong(); // quem acabou de entrar de casa recebe a música atual
      sendLib();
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
        dropAutoLocal();
        const np = addPlayer({ kind: 'phone', phoneId: msg.from, name: S.audience.get(msg.from) || '' });
        if (np) toast(np.name + ' vai cantar.');
      } else if (!msg.on && p) {
        if (playing()) { p.online = false; p.note = null; renderBoard(true); } else removePlayer(p);
      }
      stageVoices();
      updateJoin();
      sendState(true);
    } else if (msg.type === 'chat' || msg.type === 'react') {
      roomChat(msg, msg.from, (msg.from && S.audience.get(msg.from)) || (p && p.name) || 'Alguém', p ? p.color : '');
    } else if (msg.type === 'search') {
      remoteSearch(msg);
    } else if (msg.type === 'replay') {
      const x = playedList().find((q) => q && q.k === msg.k);
      if (x) request(Object.assign(itemOf(x), { by: (msg.from && S.audience.get(msg.from)) || (p && p.name) || 'um celular' }));
    } else if (msg.type === 'guest') {
      onGuestList(msg);
    } else if (msg.type === 'gscore') {
      onGuestScores(msg);
    } else if (msg.type === 'cmd') {
      const c = msg.cmd;
      if (c === 'play') play();
      else if (c === 'pause') pause();
      else if (c === 'toggle') toggle();
      else if (c === 'restart') restart();
      else if (c === 'skip') skipSong();
      else if (c === 'shift') changeShift(Number(msg.v) || 0);
      else if (c === 'latency') setLatency('phone', S.lat.phone + (Number(msg.v) || 0));
      else if (c === 'key') setKey(S.key + (Number(msg.v) || 0));
      else if (c === 'next') playNext();
    } else if (msg.type === 'load') {
      const by = (msg.from && S.audience.get(msg.from)) || (p && p.name) || 'um celular';
      const title = typeof msg.title === 'string' ? msg.title : '';
      if (msg.file && (/^songs\/[^/]+\.txt$/.test(msg.file) || /^acervo\/[a-z0-9-]+\/notas\.txt$/.test(msg.file) || /^meu:[a-z0-9]+$/.test(msg.file)) && libEntry(msg.file)) request({ file: msg.file, youtube: typeof msg.youtube === 'string' ? msg.youtube : '', title, by });
      else if (msg.youtube) {
        const id = K.UltraStar.youtubeId(msg.youtube);
        if (id) request({ youtube: id, keepNotes: !!msg.keepNotes, title, by });
      }
    }
  }

  let lastSent = 0;
  function sendState(force) {
    if (!S.link) return;
    if (S.guest) { sendGuestScores(force); return; }
    const now = performance.now();
    if (!force && now - lastSent < 250) return;
    lastSent = now;
    S.link.send({
      type: 'state',
      title: S.song ? S.song.meta.title : (S.media ? 'Modo livre' : ''),
      playing: playing(),
      mt: S.media ? Math.round(S.media.time() * 1000) / 1000 : 0, // relógio da música para quem canta de casa
      round: S.round,
      song: S.songGen,
      free: !S.song,
      ended: S.ended,
      shift: S.shift,
      latency: S.lat.phone,
      voice: !!(S.mixer && S.voice && S.mixer.peer),
      key: S.key,
      queue: S.queue.slice(0, 8).map((q) => ({ title: q.title, by: q.by })),
      audience: S.audience.size,
      full: S.players.length >= MAX_PLAYERS,
      players: S.players.map((p) => ({
        phone: p.phoneId, guest: p.guestId, key: p.key, name: p.name, color: p.color, score: scoreOf(p), online: p.online
      }))
    });
  }

  // ---------- conversa e reações da sala ----------
  // Qualquer um na sala manda texto curto ou uma reação; a TV confere, carimba o
  // nome e repassa para todos. Na tela, as mensagens sobem e somem sozinhas.
  const REACTS = { palmas: '👏', amei: '❤️', fogo: '🔥', risos: '😂' };
  const lastChat = new Map();
  function cleanText(t) { return String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140); }
  function roomChat(msg, from, name, color) {
    const now = performance.now();
    const key = from || 'tv';
    if (now - (lastChat.get(key) || 0) < 600) return; // sem enxurrada
    lastChat.set(key, now);
    const out = { type: msg.type, name: String(name || '').slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(color) ? color : '' };
    if (msg.type === 'react') { if (!REACTS[msg.r]) return; out.r = msg.r; }
    else { out.text = cleanText(msg.text); if (!out.text) return; }
    showChat(out);
    if (S.link && !S.guest) S.link.send(out);
  }
  function showChat(m) {
    if (m.type === 'react') {
      const e = el('span', 'react-fly', REACTS[m.r] || '');
      e.style.left = (8 + Math.random() * 80) + '%';
      $('react-layer').appendChild(e);
      setTimeout(() => e.remove(), 2700);
      return;
    }
    const ul = $('chat-feed');
    const li = el('li');
    if (m.color) li.style.setProperty('--c', m.color);
    li.appendChild(el('b', '', m.name + ': '));
    li.appendChild(document.createTextNode(m.text));
    ul.appendChild(li);
    while (ul.children.length > 5) ul.firstChild.remove();
    setTimeout(() => li.classList.add('fade'), 8000);
    setTimeout(() => li.remove(), 8800);
  }
  function myChatName() {
    const p = S.players.find((q) => q.kind === 'local');
    return p ? p.name : TV ? 'TV' : 'Sala';
  }
  function sendChat(obj) {
    if (S.guest) { if (S.link) S.link.send(obj); return; } // a TV da sala carimba e devolve
    const p = S.players.find((q) => q.kind === 'local');
    roomChat(obj, '', myChatName(), p ? p.color : '');
  }

  // ---------- quem canta de casa (lado da TV da sala) ----------
  // a música vai inteira (texto UltraStar + vídeo); cada convidado toca e pontua no aparelho dele
  function sendSong() {
    if (!S.link || S.guest || !S.media) return;
    S.link.send({
      type: 'song', gen: S.songGen, text: S.song ? S.songText : '',
      kind: S.mediaKind, youtube: S.mediaKind === 'youtube' ? S.mediaArg : '',
      audio: S.mediaKind === 'file' && S.current && S.current.audio === S.mediaArg ? S.mediaArg : '', // áudio do acervo: o convidado toca o mesmo
      title: S.song ? S.song.meta.title : 'Modo livre'
    });
  }

  function onGuestList(msg) {
    if (!msg.from || !S.audience.has(msg.from)) return;
    const list = Array.isArray(msg.players) ? msg.players.slice(0, MAX_PLAYERS) : [];
    const keys = [];
    list.forEach((g) => {
      const key = String(g && g.key || '').replace(/[^\w-]/g, '').slice(0, 24);
      if (!key) return;
      keys.push(key);
      const name = String(g.name || '').trim().slice(0, 16) || 'Convidado';
      let p = S.players.find((q) => q.guestId === msg.from && q.key === key);
      if (p) { p.online = true; if (p.name !== name) { p.name = name; renderPlayers(); } }
      else {
        p = addPlayer({ kind: 'remote', guestId: msg.from, key, name });
        if (p) toast(name + ' vai cantar de casa.');
      }
    });
    S.players.filter((p) => p.guestId === msg.from && !keys.includes(p.key)).forEach((p) => {
      if (playing()) { p.online = false; renderBoard(true); } else removePlayer(p);
    });
    if (list[0] && list[0].name) S.audience.set(msg.from, String(list[0].name).slice(0, 16));
    updateJoin();
    sendState(true);
  }

  function onGuestScores(msg) {
    if (!Array.isArray(msg.scores) || msg.round !== S.round) return; // nota de uma rodada antiga
    msg.scores.forEach((g) => {
      const p = S.players.find((q) => q.guestId === msg.from && q.key === g.key);
      if (!p || !p.remote) return;
      p.remote.score = Math.max(0, Math.min(10000, Number(g.score) || 0));
      const label = typeof g.label === 'string' ? g.label.slice(0, 24) : '';
      if (label && label !== p.remote.label) showRate(p, { label, ratio: Math.max(0, Math.min(1, Number(g.ratio) || 0)) });
      p.remote.label = label;
    });
    if (S.ended && !$('results').hidden) renderResults();
  }

  // ---------- quem canta de casa (lado do convidado) ----------
  function startGuest() {
    S.room = S.guest;
    $('g-room').textContent = S.room;
    syncGuestName();
    $('unlock-msg').textContent = 'Toque uma vez para o navegador liberar o som e o microfone. Use fone de ouvido.';
    $('b-unlock').textContent = 'Entrar na sala';
    $('remote-info').textContent = 'Você está cantando de casa na sala ' + S.room + '. Para entrar com o celular como microfone, use o QR code da TV.';
    $('b-showqr').hidden = true;
    $('voice-box').hidden = true;
    S.link = new K.Link(S.room, 'mic', onGuestMsg, (st) => {
      $('g-status').textContent = st === 'ok' ? 'Conectado. Esperando a música…'
        : st === 'sem-tv' ? 'A sala ' + S.room + ' não está aberta. Peça para abrirem o Tributo na TV.'
        : st === 'sem-suporte' ? 'Este navegador não consegue entrar na sala.'
        : st === 'conectando' ? 'Conectando à sala…' : 'A conexão caiu, tentando de novo…';
    }, S.mode);
    $('unlock').hidden = false;
    showStart('Esperando a sala escolher a música…');
    updateJoin();
  }

  function syncGuestName() {
    const p = S.players.find((q) => q.kind === 'local');
    $('g-name').value = p ? p.name : '';
  }

  function guestAsk(cmd) {
    if (!S.unlocked) { $('unlock').hidden = false; return; }
    if (S.link) S.link.send({ type: 'cmd', cmd });
  }

  function guestLoad(obj) {
    if (obj.youtube && !obj.title) obj.title = 'Vídeo do YouTube';
    if (!S.link) return;
    S.link.send(Object.assign({ type: 'load' }, obj));
    toast('Pedido enviado para a TV da sala.');
  }

  function sendGuest() {
    if (!S.guest || !S.link || !S.myId) return;
    S.link.send({ type: 'guest', players: S.players.filter((p) => p.kind === 'local').map((p) => ({ key: p.id, name: p.name })) });
  }

  let lastScores = 0;
  function sendGuestScores(force) {
    if (!S.guest || !S.link || !S.myId) return;
    const now = performance.now();
    if (!force && now - lastScores < 400) return;
    lastScores = now;
    S.link.send({
      type: 'gscore', round: S.hostRound,
      scores: S.players.filter((p) => p.kind === 'local').map((p) => ({ key: p.id, score: scoreOf(p), label: p.label || '' }))
    });
  }

  async function onGuestMsg(msg) {
    if (msg.type === 'welcome') { S.myId = msg.id; sendGuest(); return; }
    if (msg.type === 'chat' || msg.type === 'react') {
      showChat({ type: msg.type, r: msg.r, name: String(msg.name || '').slice(0, 16), text: cleanText(msg.text), color: /^#[0-9a-f]{6}$/i.test(msg.color) ? msg.color : '' });
      return;
    }
    if (msg.type === 'peers') {
      if (!msg.tv) $('g-status').textContent = 'Esperando a TV da sala ' + S.room + ' abrir…';
      else sendGuest();
      return;
    }
    if (msg.type === 'song') {
      if (msg.gen === S.hostSongGen) return;
      S.hostSongGen = msg.gen;
      S.youtube = '';
      if (typeof msg.text === 'string' && msg.text) { if (!setSong(msg.text)) return; }
      else S.song = null;
      const yt = msg.kind === 'youtube' ? K.UltraStar.youtubeId(msg.youtube || '') : '';
      const audio = typeof msg.audio === 'string' && /^acervo\/[a-z0-9-]+\/audio\.m4a$/.test(msg.audio) ? msg.audio : '';
      if (yt) { S.youtube = yt; await pickMedia('youtube', yt); }
      else if (audio && S.song) await pickMedia('file', audio);
      else if (S.song) {
        await pickMedia('synth');
        if (msg.kind === 'file') toast('A música da sala é um arquivo do computador de lá. Aqui toca a melodia das notas.', 6000);
      } else showStart('A música da sala é um arquivo do computador de lá e não dá para tocar aqui.');
      $('g-status').textContent = 'Conectado. Música: ' + (msg.title || '');
      return;
    }
    if (msg.type === 'state') {
      S.host = msg;
      const players = Array.isArray(msg.players) ? msg.players : [];
      // as cores dos meus cantores vêm da TV, para todo mundo ver igual
      players.forEach((h) => {
        if (h.guest !== S.myId) return;
        const p = S.players.find((q) => q.id === h.key);
        if (p && /^#[0-9a-f]{6}$/i.test(h.color) && p.color !== h.color) { p.color = h.color; renderPlayers(); }
      });
      // reaproveita os elementos do placar: sem isso, a nota dos outros ficava parada em 0
      const prev = S.others;
      S.others = players.filter((h) => h.guest !== S.myId).slice(0, MAX_PLAYERS).map((h) => {
        const o = { name: String(h.name || '').slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(h.color) ? h.color : '#ffffff', score: Number(h.score) || 0 };
        const old = prev.find((q) => q.name === o.name && q.color === o.color);
        if (old) o.scoreEl = old.scoreEl;
        return o;
      });
      renderBoard(false);
      guestSync(msg);
      if (S.ended && !$('results').hidden) renderResults();
    }
  }

  // segue o play/pausa/recomeço da TV da sala, acertando o relógio quando se afasta
  function guestSync(h) {
    if (!S.media || h.song !== S.hostSongGen) return; // ainda carregando a música da sala
    if ((Number(h.key) || 0) !== S.key && S.media.setKey) { S.key = Number(h.key) || 0; S.media.setKey(S.key); updateKeyUi(); }
    if (h.round !== S.hostRound) {
      const first = S.hostRound === -1;
      S.hostRound = h.round;
      if (!first || h.playing) { resetRun(); if (!h.playing) S.media.seek(0); }
    }
    if (!S.unlocked) { if (h.playing) $('unlock').hidden = false; return; }
    const target = (Number(h.mt) || 0) + (h.playing ? 0.15 : 0); // a mensagem leva um tempinho
    if (h.ended) { if (!S.ended) finish(); return; }
    if (h.playing) {
      if (S.ended) { resetRun(); }
      if (!playing()) {
        if (Math.abs(S.media.time() - target) > 0.3) S.media.seek(target);
        S.lastSeek = performance.now();
        doPlay();
      } else if (Math.abs(S.media.time() - target) > 0.6 && performance.now() - S.lastSeek > 3000) {
        S.media.seek(target);
        S.lastSeek = performance.now();
      }
    } else if (playing()) {
      S.media.pause();
    }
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
    if (tab === 'cantores') renderHistory();
  }

  // Acervo: músicas com licença aberta ou em domínio público, descritas num manifesto
  // (acervo/catalog.json) com notas, áudio, capa e licença. Funciona sem servidor; as
  // músicas do servidor de casa (api/songs), quando existe, entram junto.
  async function fillLibrary() {
    let songs = [];
    try {
      const r = await fetch('acervo/catalog.json', { cache: 'no-cache' });
      if (r.ok) songs = ((await r.json()).songs || []).filter((s) => s && typeof s.file === 'string');
    } catch (e) { /* sem acervo */ }
    try {
      const r = await fetch('api/songs', { cache: 'no-store' });
      if (r.ok && /json/.test(r.headers.get('content-type') || '')) {
        S.server = true;
        (await r.json()).forEach((s) => { if (!songs.some((q) => q.file === s.file)) songs.push(Object.assign({ license: 'Do seu computador' }, s)); });
      }
    } catch (e) { /* sem servidor */ }
    if (!songs.length) songs = [{ file: 'songs/demo-acende-a-luz.txt', title: 'Acende a luz (demo)', artist: 'melodia de Beethoven, domínio público', license: 'Domínio público' }];
    K.library = songs;
    const ul = $('library');
    ul.innerHTML = '';
    songs.forEach((s, i) => {
      const li = el('li', 'acervo');
      const b = el('button');
      b.dataset.i = i;
      const img = el(s.cover ? 'img' : 'span', 'capa');
      if (s.cover) { img.src = s.cover; img.alt = ''; img.loading = 'lazy'; } else img.textContent = '♪';
      const txt = el('span', 'txt');
      txt.appendChild(el('b', '', s.title));
      txt.appendChild(el('small', '', s.artist || ''));
      const tags = el('span', 'tags');
      tags.appendChild(el('i', 'lic', s.license || ''));
      if (s.karaoke) tags.appendChild(el('i', 'kar', 'karaokê'));
      if (!s.audio && !s.youtube && !s.mp3) tags.appendChild(el('i', '', 'melodia'));
      txt.appendChild(tags);
      b.appendChild(img); b.appendChild(txt);
      li.appendChild(b);
      if (s.credit || s.licenseUrl) {
        const d = el('details', 'cred');
        d.appendChild(el('summary', '', 'Créditos'));
        const p = el('p', '', s.credit || '');
        if (s.licenseUrl && /^https:\/\//.test(s.licenseUrl)) {
          const a = el('a', '', ' Ver a licença');
          a.href = s.licenseUrl; a.target = '_blank'; a.rel = 'noopener';
          p.appendChild(a);
        }
        d.appendChild(p);
        li.appendChild(d);
      }
      ul.appendChild(li);
    });
    $('acervo-count').textContent = songs.length + (songs.length === 1 ? ' música' : ' músicas');
    sendLib();
  }
  function libEntry(file) { return (K.library || []).concat(K.meu || []).find((s) => s.file === file) || null; }

  // ---------- Meu acervo (só neste aparelho) ----------
  let meuUrls = [];
  async function fillMeu() {
    if (!K.MeuAcervo) return;
    meuUrls.forEach((u) => URL.revokeObjectURL(u));
    meuUrls = [];
    const rows = await K.MeuAcervo.list();
    K.meu = rows.map((r) => {
      const cover = r.cover ? URL.createObjectURL(r.cover) : '';
      if (cover) meuUrls.push(cover);
      return { file: 'meu:' + r.id, id: r.id, title: r.title, artist: r.artist, license: 'Meu acervo', cover,
        hasMedia: !!r.media, youtube: r.youtube, lang: r.lang };
    });
    const ul = $('meu-list');
    ul.innerHTML = '';
    K.meu.forEach((s) => {
      const li = el('li', 'acervo');
      const b = el('button');
      b.dataset.meu = s.id;
      const img = el(s.cover ? 'img' : 'span', 'capa');
      if (s.cover) { img.src = s.cover; img.alt = ''; img.loading = 'lazy'; } else img.textContent = '♪';
      const txt = el('span', 'txt');
      txt.appendChild(el('b', '', s.title));
      txt.appendChild(el('small', '', s.artist || ''));
      const tags = el('span', 'tags');
      if (s.lang) tags.appendChild(el('i', 'lic', s.lang));
      tags.appendChild(el('i', s.hasMedia || s.youtube ? 'kar' : '', s.hasMedia ? 'com áudio' : s.youtube ? 'YouTube' : 'melodia'));
      txt.appendChild(tags);
      b.appendChild(img); b.appendChild(txt);
      li.appendChild(b);
      const del = el('button', 'del ghost', 'Apagar');
      del.dataset.del = s.id;
      del.title = 'Apagar "' + s.title + '" deste aparelho';
      li.appendChild(del);
      ul.appendChild(li);
    });
    $('meu-count').textContent = K.meu.length ? K.meu.length + (K.meu.length === 1 ? ' música' : ' músicas') : '';
    if (!K.meu.length && !$('meu-info').textContent) $('meu-info').textContent = 'Nenhuma música ainda. Dá para escolher várias de uma vez ou um .zip com pastas de músicas.';
    sendLib();
  }
  let meuMedia = '';
  async function loadMeu(id) {
    const rec = K.MeuAcervo && await K.MeuAcervo.get(id);
    if (!rec) { toast('Essa música não está mais neste aparelho.'); return; }
    S.current = { file: 'meu:' + id, youtube: '', title: rec.title, audio: '' };
    S.youtube = '';
    if (!setSong(rec.text)) return;
    if (!rec.media) { await autoMedia(); return; }
    if (meuMedia) URL.revokeObjectURL(meuMedia);
    meuMedia = URL.createObjectURL(rec.media);
    await pickMedia('file', meuMedia);
    const v = $('media').querySelector('video');
    const isAudio = /^audio\//.test(rec.media.type) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(rec.mediaName);
    if (v && isAudio) {
      v.style.background = 'transparent';
      if (rec.cover) { const c = URL.createObjectURL(rec.cover); meuUrls.push(c); v.poster = c; v.classList.add('audio-only'); }
    }
  }
  async function importMeu(files) {
    if (!files || !files.length || !K.MeuAcervo) return;
    const info = $('meu-info');
    info.textContent = 'Lendo os arquivos…';
    try {
      const r = await K.MeuAcervo.importFiles(files, (i, n) => { info.textContent = 'Guardando ' + i + ' de ' + n + '…'; });
      const n = r.added.length;
      const semAudio = r.added.filter((x) => !x.media && !x.youtube).length;
      info.textContent = (n ? n + (n === 1 ? ' música guardada' : ' músicas guardadas') + ' neste aparelho.' : 'Nenhuma música nova.') +
        (semAudio ? ' ' + semAudio + ' sem áudio: tocam com a melodia das notas.' : '') +
        (r.skipped.length ? ' Ficaram de fora: ' + r.skipped.slice(0, 4).join('; ') + (r.skipped.length > 4 ? ' e mais ' + (r.skipped.length - 4) + '.' : '.') : '');
    } catch (e) {
      info.textContent = e.message || 'Não consegui abrir esses arquivos.';
    }
    await fillMeu();
  }

  // ---------- laço de desenho ----------
  let lastBoard = 0, lastMeter = 0, wasPlaying = null;
  function frame(ts) {
    requestAnimationFrame(frame);
    const t = musicTime();
    // a faixa mostra o trecho que a voz está cantando agora (atraso do 1º cantor)
    const p0 = S.players.find((p) => p.scorer) || S.players[0];
    const lat = !p0 ? S.lat.local : p0.scorer ? p0.scorer.lag * 1000 : latOf(p0);
    S.lane.key = S.key && S.media && S.media.setKey ? S.key : 0; // nomes das notas no tom em que toca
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
    $('b-again').onclick = () => { stopNextCountdown(); restart(); };
    $('b-other').onclick = () => { stopNextCountdown(); $('results').hidden = true; showStart(); openPanel('musica'); };
    $('b-next').onclick = playNext;
    $('b-cast').onclick = castToTv;
    $('b-pick').onclick = () => openPanel('musica');
    renderLook();
    $('b-help').onclick = () => startTour(true);
    $('b-skip').onclick = skipSong;
    document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
    // boas-vindas
    $('b-home').onclick = () => { if (!TV && !S.guest) welcome(true); };
    $('w-here').onclick = () => {
      store.set('modo', 'aqui'); welcome(false); S.showJoin = false; store.set('showJoin', false); updateJoin();
      if (!S.players.some((p) => p.kind === 'local')) addPlayer({ kind: 'local', name: 'Cantor 1', auto: true });
      if (K.Tour.seen('home')) openPanel('musica'); else startTour();
    };
    $('w-party').onclick = () => {
      store.set('modo', 'festa'); welcome(false); S.showJoin = true; store.set('showJoin', true);
      S.players.filter((p) => p.kind === 'local' && p.auto).forEach(removePlayer); // aqui é só a tela
      updateJoin();
      if (!S.preview) castToTv(); // marca S.casting antes: o tour espera
      startTour();
    };
    $('w-join').onsubmit = (e) => {
      e.preventDefault();
      const r = $('w-room').value.replace(/\D/g, '');
      if (!/^\d{4}$/.test(r)) { toast('O código da sala tem 4 números. Ele aparece na TV, embaixo do QR code.'); $('w-room').focus(); return; }
      const as = e.submitter && e.submitter.dataset.as;
      location.href = as === 'guest' ? '?sala=' + r : 'mic.html?sala=' + r;
    };
    $('b-castclose').onclick = () => { $('cast').hidden = true; };
    $('b-histclear').onclick = async () => {
      if (!confirm('Apagar o histórico de todos os cantores neste aparelho?')) return;
      await K.History.clear(); renderHistory(); toast('Histórico apagado.');
    };
    // instalar como app (Chrome, Edge e Android mostram o convite)
    let installEvt = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('b-install').hidden = false; $('install-info').hidden = true; });
    window.addEventListener('appinstalled', () => { $('b-install').hidden = true; toast('Tributo instalado!'); });
    $('b-install').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('b-install').hidden = true; };
    document.querySelectorAll('[data-key]').forEach((b) => {
      b.onclick = () => { if (S.guest) { S.link && S.link.send({ type: 'cmd', cmd: 'key', v: parseInt(b.dataset.key, 10) }); return; } setKey(S.key + parseInt(b.dataset.key, 10)); };
    });
    $('c-novocal').checked = S.noVocal;
    $('c-novocal').onchange = (e) => {
      S.noVocal = e.target.checked; store.set('noVocal', S.noVocal);
      if (S.media && S.media.setNoVocal) S.media.setNoVocal(S.noVocal);
      else if (S.noVocal) toast('Vale para músicas abertas do computador. O YouTube não deixa mexer no som.', 5000);
    };
    $('c-autolat').checked = S.autoLat;
    $('c-autolat').onchange = (e) => {
      S.autoLat = e.target.checked; store.set('autoLat', S.autoLat);
      if (!S.autoLat) S.players.forEach((p) => { delete p.learnedLag; });
      if (!playing()) S.players.forEach(makeScoring);
      else toast('Vale a partir da próxima rodada.');
    };
    $('c-applause').checked = S.applause;
    $('c-applause').onchange = (e) => { S.applause = e.target.checked; store.set('applause', S.applause); };
    $('c-monlocal').checked = S.monLocal;
    $('c-monlocal').onchange = (e) => { S.monLocal = e.target.checked; store.set('monLocal', S.monLocal); if (S.mixer) S.mixer.resume(); monitorLocal(); };
    $('b-unlock').onclick = () => {
      S.unlocked = true; $('unlock').hidden = true;
      if (S.mixer) S.mixer.resume();
      if (S.guest) { startAllLocal(); toast('Pronto! A música começa junto com a sala.'); if (S.host) guestSync(S.host); }
      else toast('Som ativado. Agora é pelo celular.');
    };
    $('b-invite').onclick = invite;
    $('b-chat').onclick = () => { const bar = $('chat-bar'); bar.hidden = !bar.hidden; if (!bar.hidden) $('chat-in').focus(); };
    $('chat-bar').onsubmit = (e) => {
      e.preventDefault();
      const text = cleanText($('chat-in').value);
      if (!text) return;
      $('chat-in').value = '';
      sendChat({ type: 'chat', text });
    };
    document.querySelectorAll('#chat-bar [data-react]').forEach((b) => { b.onclick = () => sendChat({ type: 'react', r: b.dataset.react }); });
    // o navegador só toca a voz depois de um toque nesta tela
    document.addEventListener('pointerdown', () => { if (S.mixer) S.mixer.resume(); }, { once: true });
    $('c-voice').checked = S.voice;
    $('r-voice').value = S.voiceVol;
    $('c-voiceecho').checked = S.voiceEcho;
    $('c-voice').onchange = (e) => { S.voice = e.target.checked; store.set('voice', S.voice); if (S.mixer) { S.mixer.set({ on: S.voice }); S.mixer.resume(); } sendState(true); };
    $('r-voice').oninput = (e) => { S.voiceVol = parseInt(e.target.value, 10); store.set('voiceVol', S.voiceVol); if (S.mixer) S.mixer.set({ volume: S.voiceVol / 100 }); };
    $('c-voiceecho').onchange = (e) => { S.voiceEcho = e.target.checked; store.set('voiceEcho', S.voiceEcho); if (S.mixer) S.mixer.set({ echo: S.voiceEcho }); };
    $('b-invite2').onclick = invite;
    $('g-name').onchange = () => {
      const v = $('g-name').value.trim().slice(0, 16);
      let p = S.players.find((q) => q.kind === 'local');
      if (!p) p = addPlayer({ kind: 'local', name: v || 'Convidado' }, S.unlocked);
      else if (v) { p.name = v; saveLocal(); renderPlayers(); }
      try { localStorage.setItem('tributo.name', JSON.stringify(v)); } catch (e) { /* ok */ }
      sendGuest();
    };
    document.querySelectorAll('[data-shift]').forEach((b) => { b.onclick = () => changeShift(parseInt(b.dataset.shift, 10)); });

    $('library').onclick = (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      closePanel();
      const song = K.library[+b.dataset.i];
      if (S.guest) { guestLoad({ file: song.file, title: song.title }); return; }
      request({ file: song.file, title: song.title });
    };
    $('meu-list').onclick = async (e) => {
      const del = e.target.closest('button[data-del]');
      if (del) {
        const s = (K.meu || []).find((x) => x.id === del.dataset.del);
        if (!s || !confirm('Apagar "' + s.title + '" deste aparelho? Os arquivos originais continuam onde estão.')) return;
        await K.MeuAcervo.remove(s.id);
        $('meu-info').textContent = '"' + s.title + '" saiu do Meu acervo.';
        fillMeu();
        return;
      }
      const b = e.target.closest('button[data-meu]');
      if (!b) return;
      const s = (K.meu || []).find((x) => x.id === b.dataset.meu);
      if (!s) return;
      closePanel();
      if (S.guest) { toast('O Meu acervo toca na TV da sala. Peça a música por lá.'); return; }
      request({ file: s.file, title: s.title });
    };
    $('f-meu').onchange = async (e) => { if (S.guest) { e.target.value = ''; toast('Guarde as músicas no aparelho que fica na TV.'); return; } await importMeu(e.target.files); e.target.value = ''; };
    $('f-meudir').onchange = async (e) => { if (S.guest) { e.target.value = ''; toast('Guarde as músicas no aparelho que fica na TV.'); return; } await importMeu(e.target.files); e.target.value = ''; };
    $('f-notes').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (S.guest) { e.target.value = ''; toast('Quem escolhe a música é a TV da sala. Use a biblioteca ou o YouTube.'); return; }
      const text = K.UltraStar.decode(await f.arrayBuffer());
      e.target.value = '';
      if (setSong(text, true)) { closePanel(); autoMedia(); }
    };
    $('b-paste').onclick = () => { if (S.guest) { toast('Quem escolhe a música é a TV da sala.'); return; } if (setSong($('t-notes').value, true)) { closePanel(); autoMedia(); } };
    $('b-yt').onclick = () => {
      const id = K.UltraStar.youtubeId($('i-yt').value);
      if (!id) { toast('Não reconheci esse link do YouTube.'); return; }
      if (S.guest) { closePanel(); guestLoad({ youtube: id, keepNotes: true }); return; }
      request({ youtube: id, keepNotes: true });
    };
    $('yt-form').onsubmit = async (e) => {
      e.preventDefault();
      const ul = $('yt-results');
      ul.innerHTML = '<li class="muted">Buscando…</li>';
      try {
        const items = await K.YTSearch.search($('i-ytq').value, $('c-karaoke').checked);
        K.YTSearch.render(ul, items, (id, title) => { if (S.guest) { closePanel(); guestLoad({ youtube: id, keepNotes: true, title }); } else request({ youtube: id, keepNotes: true, title }); });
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
      loadTrending();
      $('i-ytkey').value = '';
      $('ytkey-info').textContent = K.YTSearch.getKey() ? 'Chave salva neste navegador.' : 'Chave apagada.';
    };
    if (K.YTSearch.getKey()) $('ytkey-info').textContent = 'Já tem uma chave salva neste navegador. Para apagar, salve com o campo vazio.';
    K.YTSearch.serverKey().then((has) => { if (has) $('ytkey-info').textContent = 'A busca já funciona em todos os aparelhos, sem chave. A chave aqui é só reserva.'; });
    $('f-media').onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (S.guest) { e.target.value = ''; toast('Quem escolhe a música é a TV da sala.'); return; }
      S.youtube = '';
      closePanel();
      pickMedia('file', URL.createObjectURL(f));
    };
    $('b-synth').onclick = () => { if (S.guest) { toast('Quem escolhe a música é a TV da sala.'); return; } S.youtube = ''; closePanel(); pickMedia('synth'); };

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
      S.players.forEach((p) => { delete p.learnedLag; }); // esquece o atraso aprendido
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
      S.preview = true;
      document.body.classList.add('preview');
      $('preview-note').hidden = false;
    }
    bind();
    // app instalável: guarda o Tributo no aparelho (só em página segura e fora da página de teste)
    if ('serviceWorker' in navigator && window.isSecureContext && !S.preview) navigator.serviceWorker.register('sw.js').catch(() => {});
    makeMixer();
    renderQueue();
    renderPlayed();
    renderSugg();
    loadTrending();
    loadShared();
    setInterval(() => loadShared(true), 10 * 60e3);
    K.Nuvem && K.Nuvem.api().then((u) => { $('i-nuvem').value = u || ''; });
    $('c-nuvem').checked = store.get('nuvem.on', true);
    $('c-nuvem').onchange = (e) => store.set('nuvem.on', e.target.checked);
    $('b-nuvem').onclick = () => {
      const raw = $('i-nuvem').value.trim();
      const v = K.Nuvem.setApi(raw);
      if (raw && !v) { $('nuvem-info').textContent = 'Esse endereço não parece certo. Ele começa com https://'; return; }
      $('nuvem-info').textContent = v ? 'Endereço salvo neste navegador. Conferindo…' : 'Voltou para o endereço padrão.';
      loadShared(true);
    };
    $('b-cast').hidden = TV || !!S.guest || S.preview;
    setLatency('local', S.lat.local);
    updateShiftUi();
    await fillLibrary();
    fillMeu();
    startRemote();
    if (TV) $('unlock').hidden = false;
    // microfones deste aparelho salvos da última vez (o PC começa com um).
    // Se o navegador ainda não liberou o microfone, eles ligam ao apertar Cantar.
    let granted = false;
    try { granted = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch (e) { /* ok */ }
    const saved = store.get(LOCAL_KEY, null);
    let guestName = '';
    try { guestName = JSON.parse(localStorage.getItem('tributo.name') || '""') || ''; } catch (e) { /* ok */ }
    // Só começa com o microfone deste aparelho quem escolheu "Cantar agora" (ou quem canta de casa).
    // Versões antigas salvavam um "Cantor 1" padrão: ele conta como automático.
    const own = S.guest || store.get('modo', '') === 'aqui';
    let cfgs = Array.isArray(saved) && saved.length ? saved : (!TV && own ? [{ name: S.guest ? (guestName || 'Convidado') : 'Cantor 1', deviceId: '', channel: 'mix', auto: !S.guest }] : []);
    cfgs = cfgs.map((c) => (c.auto === undefined && !S.guest && c.name === 'Cantor 1' && !c.deviceId ? Object.assign({}, c, { auto: true }) : c));
    if (!own) cfgs = cfgs.filter((c) => !c.auto);
    cfgs.slice(0, MAX_PLAYERS).forEach((c) => addPlayer({ kind: 'local', name: c.name, deviceId: c.deviceId, channel: c.channel, devLabel: c.devLabel, auto: c.auto }, granted));
    if (S.guest) { syncGuestName(); requestAnimationFrame(frame); startTour(); return; } // a música vem da sala
    if (!TV && !store.get('modo', '') && !params.has('musica')) welcome(true);
    else startTour(); // quem já usava ganha o passeio uma vez
    const first = params.get('musica');
    await loadFromUrl(first && /^songs\/[\w .()-]+\.txt$/.test(first) ? first : K.library[0].file);
    requestAnimationFrame(frame);
  }

  boot();
})(window.K = window.K || {});
