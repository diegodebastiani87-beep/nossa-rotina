/* Avisos da agenda (Firebase Cloud Messaging). Importado pelo service worker do app (vite.config.ts → workbox.importScripts). */
self.addEventListener('push', event => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch (e) { p = { data: { titulo: 'Lar em Dia', corpo: event.data ? event.data.text() : '' } }; }
  const d = p.data || p;
  const titulo = d.titulo || 'Lar em Dia';
  event.waitUntil(self.registration.showNotification(titulo, {
    body: d.corpo || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const alvo = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(lista => {
    for (const c of lista) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate(alvo).catch(() => {}); return c.focus(); }
    }
    return self.clients.openWindow(alvo);
  }));
});
