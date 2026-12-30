/* Trilha: service worker. Só cuida dos lembretes (push) e de abrir a Trilha ao tocar no aviso.
   Não guarda páginas em cache: o site continua sempre atualizado. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Hora de estudar', {
    body: d.texto || 'Um capítulo de 5 minutos já conta para hoje.',
    icon: '/trilha/icone-192.png',
    badge: '/trilha/selo-96.png',
    tag: 'trilha-lembrete',
    renotify: true,
    lang: 'pt-BR',
    data: { url: d.url || '/trilha/#hoje' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const alvo = new URL(e.notification.data?.url || '/trilha/#hoje', self.location.origin);
  if (alvo.origin !== self.location.origin || !alvo.pathname.startsWith('/trilha/')) return;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const t = abertas.find((c) => new URL(c.url).pathname.startsWith('/trilha/'));
    if (t) { await t.focus(); return t.navigate ? t.navigate(alvo.href).catch(() => null) : null; }
    return self.clients.openWindow(alvo.href);
  })());
});
