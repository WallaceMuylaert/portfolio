/* Pig Head · service worker, só para /porco (o resto do site não é tocado).
   1. Sem internet: guarda a página e os arquivos que o /porco já usou, para o placar abrir offline.
      A página manda a lista do que carregou; os arquivos têm o código no nome, então não envelhecem.
   2. Aviso da vez com a tela apagada: mostra a notificação que o servidor manda (Web Push). */
const CACHE = 'porco-v1';
const PAGINA = '/porco';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(PAGINA)).catch(() => null).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('porco-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Só arquivos do próprio site e de pastas conhecidas: nada de API, nada de outro domínio.
const guardavel = (u) => u.origin === self.location.origin && (u.pathname.startsWith('/assets/') || u.pathname.startsWith('/tributo/vendor/') || u.pathname === '/favicon.svg');

self.addEventListener('message', (e) => {
  if (e.origin && e.origin !== self.location.origin) return;
  const lista = Array.isArray(e.data?.guardar) ? e.data.guardar : [];
  const urls = lista.slice(0, 80).map((x) => { try { return new URL(x, self.location.origin); } catch { return null; } }).filter((u) => u && guardavel(u));
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    for (const u of urls) if (!(await c.match(u.href))) await c.add(u.href).catch(() => null);
  }));
});

const doPorco = async (e) => {
  if (e.request.mode === 'navigate') return new URL(e.request.url).pathname === PAGINA;
  const cliente = e.clientId && (await self.clients.get(e.clientId));
  return !!cliente && new URL(cliente.url).pathname === PAGINA;
};

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (e.request.mode !== 'navigate' && !guardavel(u)) return;
  e.respondWith((async () => {
    // Se a página já saiu do /porco (o portfólio troca de página sem recarregar), é rede normal.
    if (!(await doPorco(e))) return fetch(e.request);
    const c = await caches.open(CACHE);
    if (e.request.mode === 'navigate') {
      // Página: primeiro a internet, para ver a versão nova; sem internet, a guardada.
      try {
        const r = await fetch(e.request);
        if (r.ok) c.put(PAGINA, r.clone());
        return r;
      } catch {
        return (await c.match(PAGINA)) || Response.error();
      }
    }
    const guardado = await c.match(e.request);
    if (guardado) return guardado;
    const r = await fetch(e.request);
    if (r.ok) c.put(e.request, r.clone());
    return r;
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Sua vez no Pig Head!', {
    body: d.texto || 'É a sua vez de jogar os porquinhos.',
    icon: '/porco-icone-192.png',
    badge: '/porco-icone-192.png',
    tag: 'porco-vez',
    renotify: true,
    vibrate: [220, 90, 220],
    data: { url: d.url || PAGINA },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const alvo = new URL(e.notification.data?.url || PAGINA, self.location.origin);
  if (alvo.origin !== self.location.origin || alvo.pathname !== PAGINA) return;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const t = abertas.find((c) => new URL(c.url).pathname === PAGINA);
    if (t) return t.focus();
    return self.clients.openWindow(alvo.href);
  })());
});
