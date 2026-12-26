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
  }

  function onMsg(msg) {
    if (msg.type === 'welcome') { myId = msg.id; hello(); askSing(); }
    else if (msg.type === 'peers') {
      if (!msg.tv) status('Esperando a TV abrir a sala ' + room, false);
      else { status('Sala ' + room, true); hello(); askSing(); }
    } else if (msg.type === 'state') {
      $('b-toggle').textContent = msg.playing ? 'Pausar' : 'Tocar';
      $('m-title').textContent = msg.title ? (msg.playing ? 'Tocando: ' : 'Música: ') + msg.title : '';
      $('v-shift').textContent = (msg.shift > 0 ? '+' : '') + msg.shift + ' ms';
      $('v-lat').textContent = msg.latency + ' ms';
      const players = Array.isArray(msg.players) ? msg.players : [];
      const me = players.find((p) => p.phone === myId);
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
      b.textContent = 'Ligar microfone'; b.classList.remove('live');
      $('m-note').textContent = '—';
      if (wake) { wake.release(); wake = null; }
      return;
    }
    try {
      mic = await K.Pitch.startMic({
        echo: $('c-echo').checked,
        onPitch: (p) => {
          $('meter-fill').style.width = Math.min(100, p.rms * 400) + '%';
          $('m-note').textContent = p.midi === null ? '—' : K.Pitch.midiName(p.midi);
          if (link && singing) link.send({ type: 'p', m: p.midi === null ? null : Math.round(p.midi * 100) / 100, r: Math.round(p.rms * 1000) / 1000 });
        }
      });
      b.textContent = 'Microfone ligado (toque para desligar)'; b.classList.add('live');
      keepAwake();
    } catch (e) {
      toast(e && e.name === 'NotAllowedError' ? 'O microfone foi negado. Libere nas permissões do navegador.' : (e && e.message) || 'Não consegui ligar o microfone.');
    }
  }

  // pede (ou desiste de) cantar; a TV confirma pelo placar
  function askSing() { if (link && myId) link.send({ type: 'sing', on: wantSing }); }
  function setSinging(on, full) {
    singing = on;
    $('sing-box').hidden = !on;
    const b = $('b-sing');
    b.textContent = on ? 'Sair do palco' : wantSing && full ? 'Palco cheio (4 cantores)' : 'Quero cantar';
    b.className = on ? 'ghost mb-1.5 mt-3 w-full' : 'btn big mb-1.5 mt-3 w-full';
    $('m-role').textContent = on ? 'Você está cantando. Seu traço aparece na TV com a sua cor.'
      : 'Você está na plateia: pode escolher música e controlar. Para entrar no placar, aperte Quero cantar.';
    if (!on && !wantSing && mic) toggleMic(); // saiu do palco: desliga o microfone
  }
  $('b-sing').onclick = () => {
    if (!link) { toast('Entre na sala da TV primeiro.'); return; }
    wantSing = !singing;
    askSing();
    // ao pedir para cantar já liga o microfone (o toque libera a permissão)
    if (wantSing && !mic) toggleMic();
  };

  function send(obj, msg) {
    if (!link) { toast('Entre na sala da TV primeiro.'); return; }
    link.send(obj);
    if (msg) toast(msg);
  }

  async function library() {
    try {
      let songs = [];
      try {
        const r = await fetch('api/songs', { cache: 'no-store' });
        if (r.ok && /json/.test(r.headers.get('content-type') || '')) songs = await r.json();
      } catch (e) { /* sem servidor: só a demo */ }
      if (!songs.length) songs = [{ file: 'songs/demo-acende-a-luz.txt', title: 'Acende a luz (demo)', artist: 'melodia de Beethoven, domínio público' }];
      $('m-lib').innerHTML = songs.map((s, i) => '<button data-i="' + i + '"><b>' + K.esc(s.title) + '</b><span>' +
        K.esc(s.artist || '') + (s.youtube ? ' · YouTube' : '') + '</span></button>').join('');
      $('m-lib').onclick = (e) => {
        const b = e.target.closest('button[data-i]');
        if (b) send({ type: 'load', file: songs[+b.dataset.i].file }, 'Abrindo na TV…');
      };
    } catch (e) { $('m-lib').textContent = 'Não consegui ler a lista de músicas.'; }
  }

  $('b-join').onclick = () => join($('m-room').value);
  $('m-status').onclick = () => { $('join').hidden = false; $('m-room').focus(); }; // trocar de sala
  $('m-room').addEventListener('keydown', (e) => { if (e.key === 'Enter') join($('m-room').value); });
  $('b-micon').onclick = toggleMic;
  $('c-echo').onchange = () => { if (mic) { toggleMic(); toggleMic(); } };
  $('m-name').value = load('name');
  $('m-name').onchange = () => { save('name', $('m-name').value.trim()); hello(); };
  $('b-toggle').onclick = () => send({ type: 'cmd', cmd: 'toggle' });
  $('b-restart').onclick = () => send({ type: 'cmd', cmd: 'restart' });
  document.querySelectorAll('[data-cmd]').forEach((b) => {
    b.onclick = () => send({ type: 'cmd', cmd: b.dataset.cmd, v: parseInt(b.dataset.v, 10) });
  });
  $('b-yt').onclick = () => {
    const v = $('m-yt').value.trim();
    if (v) send({ type: 'load', youtube: v, keepNotes: $('c-keep').checked }, 'Abrindo na TV…');
  };
  $('m-ytform').onsubmit = async (e) => {
    e.preventDefault();
    const ul = $('m-results');
    ul.innerHTML = '<li class="muted">Buscando…</li>';
    try {
      const items = await K.YTSearch.search($('m-ytq').value, $('c-karaoke').checked);
      K.YTSearch.render(ul, items, (id) => send({ type: 'load', youtube: id, keepNotes: $('c-keep').checked }, 'Abrindo na TV…'));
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
  (async () => {
    mode = await K.Link.detect();
    const r0 = params.get('sala') || load('room');
    $('m-room').value = r0;
    if (/^\d{4}$/.test(r0)) join(r0);
    library();
  })();
})(window.K = window.K || {});
