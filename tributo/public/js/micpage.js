// Tributo — celular como microfone e controle remoto.
// O celular só manda o TOM detectado (poucos bytes), não o áudio: a TV pontua
// usando o próprio relógio do vídeo, então a rede quase não atrapalha.
// Cada celular conectado vira um cantor, com cor e placar próprios.
(function (K) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let link = null, mic = null, wake = null, myId = null, room = '';
  let mode = 'ws'; // 'ws' = servidor de casa; 'p2p' = pela internet (Tributo publicado)
  let wantSing = false, singing = false; // na plateia até pedir para cantar
  let voice = null, tvVoice = false;     // voz na caixa da TV
  let song = null, songGen = -1, tv = { playing: false, mt: 0, at: 0, shift: 0, key: 0 }, myMidi = null; // guia de nota

  function load(k) { try { return localStorage.getItem('tributo.' + k) || ''; } catch (e) { return ''; } }
  function save(k, v) { try { localStorage.setItem('tributo.' + k, v); } catch (e) { /* ok */ } }

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4000);
  }

  function status(text, ok) {
    const el = $('m-status');
    el.textContent = text;
    el.className = 'pill' + (ok ? ' ok' : '');
  }

  function hello() {
    if (link) link.send({ type: 'hello', name: $('m-name').value.trim() });
  }

  function join(r) {
    r = String(r || '').replace(/\D/g, '').slice(0, 4);
    if (r.length !== 4) { toast('A sala tem 4 números.'); return; }
    room = r;
    save('room', r);
    if (link) link.close();
    link = new K.Link(r, 'mic', onMsg, (st) => {
      if (st === 'ok') status('Sala ' + r, true);
      else if (st === 'sem-tv') status('Sala ' + r + ' fechada: abra o Tributo na TV', false);
      else if (st === 'sem-suporte') status('Este navegador não entra na sala', false);
      else status(st === 'conectando' ? 'Conectando…' : 'Sem conexão, tentando de novo…', false);
    }, mode);
    $('join').hidden = true;
    document.body.classList.add('joined'); // só depois de entrar aparecem o palco e as abas
    if (!K.Tour.seen('mic')) setTimeout(() => tour(), 800);
  }

  // ---------- tour guiado do celular ----------
  function tour() {
    go('cantar');
    K.Tour.run('mic', [
      { title: 'Seu celular é o microfone', text: 'Daqui você canta, pede música e manda reações. A TV mostra o vídeo, a letra e o placar.' },
      { el: '#m-name', title: 'Como você se chama?', text: 'Seu nome aparece no placar da TV.' },
      { el: '#b-sing', title: 'Quero cantar', text: 'Entra no palco e liga o microfone. Até 4 pessoas cantam juntas. Quem só quer assistir fica na plateia e também pode pedir música.' },
      { el: '#me', title: 'Enquanto você canta', text: 'Aqui aparece a letra acendendo e uma seta: ▲ suba a voz (mais aguda), ▼ desça (mais grave), ✓ está certo. Qualquer oitava vale.' },
      { el: '[data-go="musicas"]', title: 'Peça música', text: 'Busque, use as sugestões ou repita as já cantadas. Se outra estiver tocando, a sua entra na fila.' },
      { el: '[data-go="conversa"]', title: 'Converse com a sala', text: 'Mensagens e 👏 ❤️ 🔥 😂 aparecem na TV.' },
      { el: '[data-go="controle"]', title: 'Controle da TV', text: 'Tocar, pausar, pular para a próxima da fila e mudar o tom.' },
      { el: '#b-help', title: 'Ficou alguma dúvida?', text: 'Toque no ? a qualquer hora para ver este passeio de novo.' }
    ], { last: 'Entendi' });
  }
  $('b-help').onclick = () => tour();

  function onMsg(msg) {
    if (msg.type === 'welcome') { myId = msg.id; hello(); askSing(); }
    else if (msg.type === 'peers') {
      if (!msg.tv) status('Esperando a TV abrir a sala ' + room, false);
      else { status('Sala ' + room, true); hello(); askSing(); }
    } else if (msg.type === 'song') {
      // a TV manda a música inteira: com ela o celular mostra qual nota cantar agora
      if (msg.gen !== songGen) {
        songGen = msg.gen;
        try { song = msg.text ? K.UltraStar.parse(msg.text) : null; } catch (e) { song = null; }
        lyrics.setSong(song);
      }
    } else if (msg.type === 'chat' || msg.type === 'react') {
      addChat(msg);
    } else if (msg.type === 'state') {
      tvVoice = !!msg.voice;
      tv = { playing: !!msg.playing, mt: Number(msg.mt) || 0, at: performance.now(), shift: Number(msg.shift) || 0, key: Number(msg.key) || 0 };
      $('b-toggle').textContent = msg.playing ? 'Pausar' : 'Tocar';
      $('m-title').textContent = msg.title || '';
      $('m-np-state').textContent = msg.playing ? 'Tocando agora na TV' : 'Pronta na TV';
      $('m-np-icon').textContent = msg.playing ? '▶' : '⏸';
      $('b-mp-toggle').textContent = msg.playing ? '⏸' : '▶';
      $('m-now-card').hidden = !msg.title;
      $('v-shift').textContent = (msg.shift > 0 ? '+' : '') + msg.shift + ' ms';
      $('v-lat').textContent = msg.latency + ' ms';
      const k = Number(msg.key) || 0;
      $('v-key').textContent = !k ? 'Original' : (k > 0 ? '+' : '−') + Math.abs(k);
      const q = Array.isArray(msg.queue) ? msg.queue : [];
      const ql = $('m-queue');
      ql.innerHTML = '';
      q.forEach((it) => {
        const li = document.createElement('li');
        li.textContent = String(it.title || '') + (it.by ? ' · ' + it.by : '');
        ql.appendChild(li);
      });
      $('m-queue-empty').hidden = q.length > 0;
      $('q-count').hidden = !q.length; $('q-count').textContent = q.length;
      const players = Array.isArray(msg.players) ? msg.players : [];
      const me = players.find((p) => p.phone === myId && p.online !== false); // saiu do palco no meio da música
      setSinging(!!me, msg.full);
      if (me) {
        document.documentElement.style.setProperty('--me', /^#[0-9a-f]{6}$/i.test(me.color) ? me.color : '#ff4f8b');
        $('m-score').textContent = msg.free ? me.score + '%' : Number(me.score || 0).toLocaleString('pt-BR');
        $('m-slot').textContent = 'Cantor ' + (players.indexOf(me) + 1) + ' de ' + players.length;
      } else {
        $('m-slot').textContent = (msg.audience ? msg.audience + ' na sala' : '');
      }
      const ul = $('m-board');
      ul.innerHTML = '';
      players.forEach((p) => {
        const li = document.createElement('li');
        li.textContent = p.name + ' · ' + (msg.free ? p.score + '%' : Number(p.score || 0).toLocaleString('pt-BR'));
        if (/^#[0-9a-f]{6}$/i.test(p.color)) li.style.setProperty('--c', p.color);
        if (p.phone === myId) li.className = 'mine';
        ul.appendChild(li);
      });
      if (msg.ended) $('m-line').textContent = 'Fim da música!';
      updateVoice();
    } else if (msg.type === 'lib') {
      lib = { gen: msg.gen, acervo: Array.isArray(msg.acervo) ? msg.acervo : [], played: msg.played, groups: [] };
      renderLib({ acervo: lib.acervo, played: lib.played, sugg: [] });
    } else if (msg.type === 'libmore' && lib && msg.gen === lib.gen && Array.isArray(msg.acervo)) {
      lib.acervo = lib.acervo.concat(msg.acervo).slice(0, 600);
      library(lib.acervo);
    } else if (msg.type === 'sugg' && lib && msg.gen === lib.gen && msg.i >= 0 && msg.i < 20) {
      lib.groups[msg.i] = msg.grp;
      renderLib({ acervo: null, played: lib.played, sugg: lib.groups.filter(Boolean) });
    } else if (msg.type === 'results' && msg.to === myId) {
      if (pendingSearch) { pendingSearch(msg); pendingSearch = null; }
    } else if (msg.type === 'line' && msg.to === myId) {
      const el = $('m-line');
      el.textContent = msg.label;
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
      if (navigator.vibrate && /Perfeito/.test(msg.label)) navigator.vibrate(60);
    }
  }

  async function keepAwake() {
    try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* ok */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && mic) keepAwake();
    if (document.visibilityState === 'hidden' && mic) toast('Deixe esta tela aberta: com ela fechada o celular para de ouvir.');
  });

  async function toggleMic() {
    const b = $('b-micon');
    if (mic) {
      mic.stop(); mic = null;
      updateVoice();
      b.textContent = 'Ligar microfone'; b.classList.remove('live');
      $('m-note').textContent = '—';
      if (wake) { wake.release(); wake = null; }
      return;
    }
    try {
      mic = await K.Pitch.startMic({
        echo: $('c-echo').checked,
        onPitch: (p) => {
          myMidi = p.midi;
          $('meter-fill').style.width = Math.min(100, p.rms * 400) + '%';
          $('m-note').textContent = p.midi === null ? '—' : K.Pitch.noteName(p.midi);
          if (link && singing) link.send({ type: 'p', m: p.midi === null ? null : Math.round(p.midi * 100) / 100, r: Math.round(p.rms * 1000) / 1000 });
        }
      });
      b.textContent = 'Microfone ligado (toque para desligar)'; b.classList.add('live');
      keepAwake();
      updateVoice();
    } catch (e) {
      toast(e && e.name === 'NotAllowedError' ? 'O microfone foi negado. Libere nas permissões do navegador.' : (e && e.message) || 'Não consegui ligar o microfone.');
    }
  }

  // manda a voz para a caixa da TV enquanto estiver no palco com o microfone ligado
  function updateVoice() {
    const want = !!(singing && mic && mic.stream && tvVoice && myId && room && window.K.Voice);
    const el = $('m-voice');
    if (want && !voice) {
      el.hidden = false; el.textContent = 'Ligando sua voz na caixa da TV…';
      voice = new K.Voice.Sender(room, myId, mic.stream, (st) => {
        el.textContent = st === 'ok' ? 'Sua voz está saindo na caixa da TV. Segure o celular perto da boca e longe da caixa.'
          : st === 'sem-suporte' ? 'Este navegador não consegue mandar a voz para a caixa.'
          : 'Ligando sua voz na caixa da TV…';
      });
    } else if (!want && voice) {
      voice.stop(); voice = null;
      el.hidden = true;
    }
  }

  // ---------- guia: qual nota cantar agora ----------
  const RE = /^#[0-9a-f]{6}$/i;
  function noteNow() {
    if (!song || !tv.playing) return null;
    const t = tv.mt - tv.shift / 1000 + (performance.now() - tv.at) / 1000;
    const notes = song.notes;
    let lo = 0, hi = notes.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (notes[m].t1 <= t) lo = m + 1; else if (notes[m].t0 > t) hi = m - 1; else return notes[m].type === 'free' ? null : notes[m]; }
    return null;
  }
  // letra sincronizada no celular de quem canta: linha atual e a próxima
  const lyrics = new K.Lyrics($('m-ly-cur'), $('m-ly-next'), $('m-ly-lead'));
  function songTime() { return tv.mt - tv.shift / 1000 + (tv.playing ? (performance.now() - tv.at) / 1000 : 0); }
  function guide() {
    requestAnimationFrame(guide);
    const ly = $('m-ly');
    const showLy = singing && !!song;
    if (ly.hidden === showLy) ly.hidden = !showLy;
    if (showLy) lyrics.update(songTime());
    const box = $('m-guide');
    const show = singing && !!song && tv.playing;
    if (box.hidden === show) box.hidden = !show;
    if (!show) return;
    const n = noteNow();
    const target = n ? n.midi + tv.key : null;
    $('m-target').textContent = target === null ? 'pausa' : K.Pitch.noteName(target);
    $('m-now').textContent = myMidi === null ? '—' : K.Pitch.noteName(myMidi);
    const arrow = $('m-arrow');
    if (target === null || myMidi === null || (n && n.type === 'rap')) { arrow.textContent = '·'; arrow.className = 'font-disp text-4xl font-extrabold text-suave'; return; }
    // qualquer oitava vale: compara dentro da mesma oitava
    let d = myMidi - target; d -= 12 * Math.round(d / 12);
    const ok = Math.abs(d) <= 0.5;
    arrow.textContent = ok ? '✓' : d < 0 ? '▲' : '▼';
    arrow.className = 'font-disp text-4xl font-extrabold ' + (ok ? 'text-acerto' : 'text-rosa');
  }
  requestAnimationFrame(guide);

  // ---------- conversa ----------
  function addChat(m) {
    const ul = $('m-chat');
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = String(m.name || '').slice(0, 16) + ': ';
    if (RE.test(m.color || '')) b.style.color = m.color;
    li.appendChild(b);
    const REACTS = { palmas: '👏', amei: '❤️', fogo: '🔥', risos: '😂' };
    li.appendChild(document.createTextNode(m.type === 'react' ? (REACTS[m.r] || '') : String(m.text || '').slice(0, 140)));
    ul.appendChild(li);
    while (ul.children.length > 30) ul.firstChild.remove();
    ul.scrollTop = ul.scrollHeight;
    if (tab !== 'conversa') $('chat-dot').hidden = false;
  }
  // ---------- abas ----------
  let tab = 'cantar';
  function go(t) {
    tab = t;
    document.querySelectorAll('[data-tab]').forEach((s) => { s.hidden = s.dataset.tab !== t; });
    document.querySelectorAll('[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === t));
    if (t === 'conversa') { $('chat-dot').hidden = true; const ul = $('m-chat'); ul.scrollTop = ul.scrollHeight; }
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });

  $('m-chatform').onsubmit = (e) => {
    e.preventDefault();
    const text = $('m-chatin').value.trim().slice(0, 140);
    if (!text) return;
    $('m-chatin').value = '';
    send({ type: 'chat', text });
  };
  document.querySelectorAll('#chat [data-react]').forEach((b) => { b.onclick = () => send({ type: 'react', r: b.dataset.react }); });

  // pede (ou desiste de) cantar; a TV confirma pelo placar
  function askSing() { if (link && myId) link.send({ type: 'sing', on: wantSing }); }
  function setSinging(on, full) {
    singing = on;
    $('sing-box').hidden = !on;
    const b = $('b-sing');
    b.textContent = on ? 'Sair do palco' : wantSing && full ? 'Palco cheio (4 cantores)' : 'Quero cantar';
    b.className = on ? 'ghost mb-1.5 mt-3 w-full' : 'btn big mb-1.5 mt-3 w-full';
    $('m-role').textContent = on ? 'Você está no palco. Siga a letra e a seta: ▲ mais agudo, ▼ mais grave.'
      : 'Você está na plateia: pode pedir música e mandar reações. Para cantar e pontuar, aperte Quero cantar.';
    if (!on && !wantSing && mic) toggleMic(); // saiu do palco: desliga o microfone
    updateVoice();
  }
  $('b-sing').onclick = () => {
    if (!link) { toast('Entre na sala da TV primeiro.'); return; }
    wantSing = !singing;
    if (wantSing && !$('m-name').value.trim()) toast('Dica: escreva seu nome para ele aparecer no placar da TV.');
    askSing();
    // ao pedir para cantar já liga o microfone (o toque libera a permissão)
    if (wantSing && !mic) toggleMic();
  };

  function send(obj, msg) {
    if (!link) { toast('Entre na sala da TV primeiro.'); return; }
    link.send(obj);
    if (msg) toast(msg);
  }

  // o acervo vem da TV (o mesmo que ela toca)
  function library(list) {
    const box = $('m-lib');
    box.innerHTML = '';
    if (!list || !list.length) { box.textContent = 'Entre na sala para ver o acervo.'; return; }
    list.forEach((s) => {
      const b = document.createElement('button');
      const t = document.createElement('b'); t.textContent = String(s.title || '').slice(0, 80);
      const a = document.createElement('span'); a.textContent = String(s.artist || '').slice(0, 60) + (s.license ? ' · ' + String(s.license).slice(0, 40) : '') + (s.karaoke ? ' · karaokê' : '');
      b.appendChild(t); b.appendChild(a);
      b.onclick = () => send({ type: 'load', file: String(s.file || ''), title: String(s.title || '') }, 'Pedido enviado para a TV.');
      box.appendChild(b);
    });
  }


  $('b-join').onclick = () => join($('m-room').value);
  $('m-status').onclick = () => { $('join').hidden = false; $('m-room').focus(); }; // trocar de sala
  $('m-room').addEventListener('keydown', (e) => { if (e.key === 'Enter') join($('m-room').value); });
  $('b-micon').onclick = toggleMic;
  $('c-echo').onchange = () => { if (mic) { toggleMic(); toggleMic(); } };
  $('m-name').value = load('name');
  $('m-name').onchange = () => { save('name', $('m-name').value.trim()); hello(); };
  $('b-toggle').onclick = () => send({ type: 'cmd', cmd: 'toggle' });
  $('b-mp-toggle').onclick = () => send({ type: 'cmd', cmd: 'toggle' });
  // abas de dentro de Músicas
  document.querySelectorAll('[data-seg]').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('[data-seg]').forEach((x) => x.classList.toggle('on', x === b));
      document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.seg; });
    };
  });
  $('b-restart').onclick = () => send({ type: 'cmd', cmd: 'restart' });
  document.querySelectorAll('[data-cmd]').forEach((b) => {
    b.onclick = () => send({ type: 'cmd', cmd: b.dataset.cmd, v: parseInt(b.dataset.v, 10) });
  });
  $('b-yt').onclick = () => {
    const v = $('m-yt').value.trim();
    if (v) send({ type: 'load', youtube: v, keepNotes: $('c-keep').checked }, 'Pedido enviado para a TV.');
  };
  // a busca vai para a TV, que usa a chave dela: só a TV precisa da chave
  let pendingSearch = null;
  function tvSearch(q, karaoke) {
    return new Promise((resolve, reject) => {
      if (!link) { reject(new Error('Entre na sala da TV primeiro.')); return; }
      const t = setTimeout(() => { pendingSearch = null; reject(new Error('A TV não respondeu a busca. Ela está com o Tributo aberto?')); }, 9000);
      pendingSearch = (m) => { clearTimeout(t); m.error ? reject(new Error(m.error)) : resolve(Array.isArray(m.items) ? m.items : []); };
      link.send({ type: 'search', q: String(q || '').slice(0, 80), karaoke: !!karaoke });
    });
  }
  // já cantadas e sugestões, que a TV manda
  const suggOpen = new Set(), suggTouched = new Set();
  let lib = null;
  // cor estável por texto, para os cartões sem imagem
  function hue(t) { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
  function buscar(q) {
    $('m-ytq').value = q; $('c-karaoke').checked = true;
    $('m-ytform').requestSubmit();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function card(kind, title, sub, img, onclick) {
    const b = document.createElement('button');
    b.className = 'tile ' + kind;
    if (img) {
      const i = document.createElement('img'); i.loading = 'lazy'; i.alt = ''; i.src = img;
      i.onerror = () => { i.remove(); b.classList.add('noimg'); };
      b.appendChild(i);
    } else {
      const a = document.createElement('div'); a.className = 'art';
      a.style.setProperty('--h', hue(title));
      a.textContent = kind === 'artist' ? title.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() : '♪';
      b.appendChild(a);
    }
    const t = document.createElement('b'); t.textContent = title; b.appendChild(t);
    if (sub) { const s2 = document.createElement('small'); s2.textContent = sub; b.appendChild(s2); }
    b.onclick = onclick;
    return b;
  }
  function renderLib(m) {
    if (Array.isArray(m.acervo)) library(m.acervo);
    const sg = $('m-sugg');
    sg.innerHTML = '';
    (Array.isArray(m.sugg) ? m.sugg : []).slice(0, 14).forEach((grp) => {
      if (!grp || !(Array.isArray(grp.q) || Array.isArray(grp.a) || Array.isArray(grp.v) || Array.isArray(grp.p))) return;
      const name = String(grp.g || '').slice(0, 30);
      const row = document.createElement('section');
      row.className = 'shelf';
      const h = document.createElement('h3');
      h.textContent = name;
      const c = document.createElement('small'); c.textContent = (grp.a || grp.q || grp.v || grp.p).length;
      h.appendChild(c);
      if (Array.isArray(grp.p)) { const tip = document.createElement('span'); tip.textContent = 'toque e já toca na TV'; h.appendChild(tip); }
      row.appendChild(h);
      const items = document.createElement('div');
      items.className = 'shelf-row' + (Array.isArray(grp.a) ? ' artists' : '');
      row.appendChild(items);
      sg.appendChild(row);
      (Array.isArray(grp.a) ? grp.a : []).slice(0, 80).forEach((nm) => {
        const t = String(nm).slice(0, 40);
        items.appendChild(card('artist', t, '', '', () => buscar(t)));
      });
      (Array.isArray(grp.p) ? grp.p : []).slice(0, 80).forEach((v) => {
        const id = v && Array.isArray(v.ids) ? String(v.ids[0] || '') : '';
        if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
        const t = String(v.t || '').slice(0, 60), a = String(v.a || '').slice(0, 60);
        items.appendChild(card('play', t, a, 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg',
          () => send({ type: 'load', youtube: id, keepNotes: true, title: t + ' · ' + a }, 'Pedido enviado para a TV.')));
      });
      (Array.isArray(grp.v) ? grp.v : []).slice(0, 80).forEach((v) => {
        if (!v || !/^[A-Za-z0-9_-]{11}$/.test(v.id)) return;
        const t = String(v.t || '').slice(0, 60);
        const n = Number(v.n) || 0;
        items.appendChild(card('play', t, n > 1 ? n + ' vezes' : '', 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg',
          () => send({ type: 'load', youtube: v.id, keepNotes: true, title: t }, 'Pedido enviado para a TV.')));
      });
      (Array.isArray(grp.q) ? grp.q : []).slice(0, 60).forEach((q) => {
        const [title, artist] = String(q).slice(0, 80).split('|');
        items.appendChild(card('search', title, artist || '', '', () => buscar(title + ' ' + (artist || ''))));
      });
    });
    const pl = $('m-played');
    pl.innerHTML = '';
    const list = Array.isArray(m.played) ? m.played : [];
    list.slice(0, 12).forEach((x) => {
      const b = document.createElement('button');
      const t = document.createElement('b'); t.textContent = String(x.title || '').slice(0, 80);
      const s = document.createElement('span');
      s.textContent = (x.count === 1 ? '1 vez' : (Number(x.count) || 0) + ' vezes') + (x.best ? ' · recorde ' + Number(x.best).toLocaleString('pt-BR') : '');
      b.appendChild(t); b.appendChild(s);
      b.onclick = () => send({ type: 'replay', k: String(x.k || '') }, 'Pedido enviado para a TV.');
      pl.appendChild(b);
    });
    $('m-played-empty').hidden = list.length > 0;
  }

  $('m-ytform').onsubmit = async (e) => {
    e.preventDefault();
    const ul = $('m-results');
    ul.innerHTML = '<li class="muted">Buscando…</li>';
    try {
      const items = await tvSearch($('m-ytq').value, $('c-karaoke').checked);
      K.YTSearch.render(ul, items, (id, title) => send({ type: 'load', youtube: id, keepNotes: $('c-keep').checked, title }, 'Pedido enviado para a TV.'));
    } catch (err) {
      ul.innerHTML = '';
      const li = document.createElement('li'); li.className = 'muted';
      // no celular não tem Ajustes: explica quem resolve
      li.textContent = /chave/i.test(err.message)
        ? 'A busca precisa de uma chave do YouTube. Quem cuida do Tributo coloca a chave em Ajustes, no PC ou na TV (tem um passo a passo lá). Colar o link continua funcionando.'
        : err.message;
      ul.appendChild(li);
    }
  };

  if (!window.isSecureContext) toast('Abra esta página pelo endereço https, senão o celular não libera o microfone.');
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  (async () => {
    mode = await K.Link.detect();
    const r0 = params.get('sala') || load('room');
    $('m-room').value = r0;
    if (/^\d{4}$/.test(r0)) join(r0);
    library();
  })();
})(window.K = window.K || {});
