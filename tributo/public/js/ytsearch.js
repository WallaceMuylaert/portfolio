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
      if (!key) throw new Error('Falta a chave da API do YouTube. Coloque em Ajustes (ou no servidor) para buscar. Colar o link continua funcionando sem ela.');
      const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&safeSearch=none'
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
    return (data.items || []).filter((it) => it.id && it.id.videoId).map((it) => ({
      id: it.id.videoId,
      title: plain(it.snippet.title),
      channel: plain(it.snippet.channelTitle),
      thumb: it.snippet.thumbnails && it.snippet.thumbnails.default ? it.snippet.thumbnails.default.url : ''
    }));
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
      b.appendChild(txt);
      b.onclick = () => onPick(it.id, it.title);
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  K.YTSearch = { search, render, getKey, setKey, serverKey };
})(window.K = window.K || {});
