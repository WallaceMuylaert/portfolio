// Tributo · service worker
// Guarda o próprio app no aparelho: abre na hora e funciona com internet ruim.
// - Arquivos do app: responde do cache e atualiza por trás (stale-while-revalidate).
// - Músicas (songs/ e acervo/): tenta a rede primeiro e cai no cache; o áudio do acervo vai direto.
// - api/, ws, YouTube e outros sites: nunca passa pelo cache.
const VERSION = 'tributo-v18';
const SHELL = [
  './', 'index.html', 'mic.html', 'css/tributo.css', 'manifest.webmanifest', 'manifest-mic.webmanifest',
  'js/ultrastar.js', 'js/pitch.js', 'js/scoring.js', 'js/media.js', 'js/lane.js', 'js/link.js', 'js/voice.js',
  'js/ytsearch.js', 'js/history.js', 'js/meuacervo.js', 'js/sugestoes.js', 'js/nuvem.js', 'js/tour.js', 'js/theme.js', 'js/stage.js', 'js/micpage.js',
  'vendor/qrcode.js', 'vendor/peerjs.min.js', 'songs/demo-acende-a-luz.txt',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tributo-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  if (/^(api\/|ws)/.test(rel)) return;

  // áudio do acervo: direto da rede (o navegador pede pedaços, que o cache não guarda)
  if (/^acervo\/.+\.(m4a|mp3|ogg)$/.test(rel)) return;
  if (rel.startsWith('songs/') || rel.startsWith('acervo/') || rel === 'nuvem.json') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const cached = await c.match(req, { ignoreSearch: req.mode === 'navigate' });
    const fresh = fetch(req).then((res) => { if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; });
    if (cached) { fresh.catch(() => {}); return cached; }
    return fresh;
  }));
});
