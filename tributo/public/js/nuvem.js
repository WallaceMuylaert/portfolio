// Lista compartilhada: as músicas do YouTube que já foram cantadas em qualquer Tributo,
// sem repetir (o código do vídeo é a chave). Fica num servidor pequeno no Cloudflare
// (pasta cloud/). Só vão o código do vídeo e os pontos; o título vem do próprio YouTube.
// O endereço do servidor vem de nuvem.json ou de Ajustes (este navegador).
(function (K) {
  'use strict';
  const KEY = 'tributo.nuvem';
  let base = null, cache = null, cacheAt = 0;

  function clean(u) { u = String(u || '').trim().replace(/\/+$/, ''); return /^https:\/\/[^/\s]+(\/[^\s]*)?$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u) ? u : ''; }
  async function api() {
    if (base !== null) return base;
    let local = '';
    try { local = clean(localStorage.getItem(KEY)); } catch (e) { /* ok */ }
    if (local) return (base = local);
    try { const r = await fetch('nuvem.json', { cache: 'no-cache' }); base = r.ok ? clean((await r.json()).api) : ''; } catch (e) { base = ''; }
    return base;
  }
  function setApi(u) {
    const v = clean(u);
    try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) { /* ok */ }
    base = null; cache = null;
    return v;
  }

  async function lista(force) {
    const u = await api();
    if (!u) return null;
    if (!force && cache && Date.now() - cacheAt < 5 * 60e3) return cache;
    const r = await fetch(u + '/api/musicas?limite=120', { cache: 'no-store' });
    if (!r.ok) throw new Error('A lista compartilhada não respondeu (' + r.status + ').');
    const d = await r.json();
    cache = (d.musicas || []).filter((m) => /^[A-Za-z0-9_-]{11}$/.test(m.id)).map((m) => ({
      id: m.id, titulo: String(m.titulo || '').slice(0, 140), canal: String(m.canal || '').slice(0, 80), vezes: m.vezes | 0, recorde: m.recorde | 0
    }));
    cache.total = d.total | 0;
    cacheAt = Date.now();
    return cache;
  }

  async function registrar(id, pontos) {
    const u = await api();
    if (!u || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    const r = await fetch(u + '/api/musicas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, pontos: Math.round(pontos || 0) }) });
    cache = null;
    return r.ok ? (await r.json()).musica : null;
  }

  K.Nuvem = { api, setApi, lista, registrar };
})(window.K = window.K || {});
