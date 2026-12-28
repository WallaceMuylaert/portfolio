// Busca de vídeos do YouTube (YouTube Data API v3, com a chave do próprio usuário).
// Se o servidor do Tributo tiver a chave (YT_API_KEY ou youtube-key.txt), a busca
// passa por ele e nenhum aparelho precisa guardá-la; senão usa a chave salva
// neste navegador (Ajustes).
(function (K) {
  'use strict';

  const KEY = 'tributo.ytkey';
  function getKey() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setKey(v) { try { v ? localStorage.setItem(KEY, v.trim()) : localStorage.removeItem(KEY); } catch (e) { /* ok */ } }

  let serverHasKey = null;
  async function serverKey() {
    if (serverHasKey !== null) return serverHasKey;
    try {
      const r = await fetch('api/info', { cache: 'no-store' });
      serverHasKey = r.ok ? !!(await r.json()).ytSearch : false;
    } catch (e) { serverHasKey = false; }
    return serverHasKey;
  }

  // o YouTube devolve títulos com entidades HTML (&#39; etc.)
  function plain(s) {
    return new DOMParser().parseFromString('<p>' + String(s || '') + '</p>', 'text/html').documentElement.textContent;
  }

  // é versão para cantar? (karaokê, playback, instrumental, sem voz)
  const KARAOKE = /karaok|playback|instrumental|backing ?track|sem voz|sem vocal|no vocals?|sing[ -]?along|minus ?one|base para cantar/i;
  function isKaraoke(it) { return KARAOKE.test(it.title + ' ' + it.channel); }

  async function search(q, karaokeOnly) {
    q = String(q || '').trim();
    if (!q) return [];
    const query = karaokeOnly && !/karaok/i.test(q) ? q + ' karaoke' : q;
    let data;
    if (await serverKey()) {
      const r = await fetch('api/yt-search?q=' + encodeURIComponent(query), { cache: 'no-store' });
      data = await r.json();
      if (!r.ok) throw new Error(data && data.error ? data.error : 'A busca falhou.');
    } else {
      const key = getKey();
      if (!key) throw new Error('Para buscar, falta a chave do YouTube (em Ajustes). Sem ela, as músicas do grupo "Toque e cante" tocam direto, e colar o link de um vídeo também funciona.');
      const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=20&safeSearch=none'
        + '&q=' + encodeURIComponent(query) + '&key=' + encodeURIComponent(key);
      const r = await fetch(url);
      data = await r.json();
      if (!r.ok) {
        const reason = data && data.error && data.error.errors && data.error.errors[0] && data.error.errors[0].reason;
        throw new Error(reason === 'quotaExceeded' ? 'A cota diária da sua chave do YouTube acabou. Volta amanhã; colar o link continua funcionando.'
          : reason === 'keyInvalid' || r.status === 400 ? 'O YouTube recusou a chave. Confira se ela está certa e se a YouTube Data API v3 está ativada.'
          : 'A busca do YouTube falhou (' + r.status + ').');
      }
    }
    let items = (data.items || []).filter((it) => it.id && it.id.videoId).map((it) => ({
      id: it.id.videoId,
      title: plain(it.snippet.title),
      channel: plain(it.snippet.channelTitle),
      thumb: it.snippet.thumbnails && it.snippet.thumbnails.default ? it.snippet.thumbnails.default.url : ''
    }));
    items.forEach((it) => { it.karaoke = isKaraoke(it); });
    if (karaokeOnly) {
      // versões para cantar primeiro; se houver bastante, só elas
      const kar = items.filter((it) => it.karaoke);
      items = kar.length >= 3 ? kar : kar.concat(items.filter((it) => !it.karaoke));
    }
    return items;
  }

  // "Em alta": músicas mais vistas agora no YouTube de um país (videos.list chart=mostPopular,
  // categoria Música). Custa 1 unidade da cota (a busca custa 100) e fica guardado 6 horas.
  const JUNK = /\s*[([](?:[^)\]]*(?:oficial|official|clipe|video|vídeo|lyric|letra|visualizer|audio|áudio|ao vivo|live|dvd|ac[uú]stico)[^)\]]*)[)\]]/gi;
  function cleanTrend(it) {
    let title = plain(it.snippet.title).replace(JUNK, '').replace(/\s*\|.*$/, '').replace(/#\S+/g, '').trim();
    let artist = plain(it.snippet.channelTitle).replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').replace(/\s*(oficial|official)$/i, '').trim();
    const m = title.match(/^(.+?)\s+[-–]\s+(.+)$/);
    if (m) { artist = m[1].trim(); title = m[2].trim(); }
    title = title.replace(/\s*(ft\.?|feat\.?|part\.?)\s.*$/i, '').trim();
    return title && artist ? (title + '|' + artist).slice(0, 80) : '';
  }
  async function trending(region) {
    const key = getKey();
    if (!/^[A-Z]{2}$/.test(region)) return [];
    const viaServer = !key && (await serverKey());
    if (!key && !viaServer) return [];
    const ck = 'tributo.trend.' + region;
    try { const c = JSON.parse(localStorage.getItem(ck) || 'null'); if (c && Date.now() - c.t < 6 * 3600e3 && Array.isArray(c.q)) return c.q; } catch (e) { /* refaz */ }
    const url = viaServer ? 'api/yt-trending?region=' + region
      : 'https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&videoCategoryId=10&maxResults=30&regionCode=' + region + '&key=' + encodeURIComponent(key);
    const r = await fetch(url);
    if (!r.ok) return [];
    const data = await r.json();
    const seen = new Set();
    const q = (data.items || []).map(cleanTrend).filter((x) => { const k = x.toLowerCase(); if (!x || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 24);
    try { localStorage.setItem(ck, JSON.stringify({ t: Date.now(), q })); } catch (e) { /* ok */ }
    return q;
  }

  // Desenha a lista de resultados; onPick(id, title) ao tocar.
  function render(ul, items, onPick) {
    ul.innerHTML = '';
    if (!items.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = 'Nada encontrado.'; ul.appendChild(li); return; }
    items.forEach((it) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = 'yt-item';
      if (/^https:\/\/i\.ytimg\.com\//.test(it.thumb)) {
        const img = document.createElement('img');
        img.src = it.thumb; img.alt = ''; img.loading = 'lazy';
        b.appendChild(img);
      }
      const txt = document.createElement('span');
      const t = document.createElement('b'); t.textContent = it.title;
      const c = document.createElement('small'); c.textContent = it.channel;
      txt.appendChild(t); txt.appendChild(c);
      if (it.karaoke === false) { const w = document.createElement('i'); w.className = 'nokar'; w.textContent = 'pode ter a voz original'; txt.appendChild(w); }
      b.appendChild(txt);
      b.onclick = () => onPick(it.id, it.title);
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  K.YTSearch = { search, render, getKey, setKey, serverKey, trending, isKaraoke };
})(window.K = window.K || {});
