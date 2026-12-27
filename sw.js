/* Заглушка: чистит старый офлайн-кэш и снимает себя. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  await Promise.all((await caches.keys()).map(k => caches.delete(k)));
  await self.registration.unregister();
  (await self.clients.matchAll({ type: 'window' })).forEach(c => c.navigate(c.url));
})()));
