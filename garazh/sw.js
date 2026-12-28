/* Сеть вперёд, без сети — из кэша. */
const C = 'garazh-app-7';
const FILES = ['./', 'app.js?v=1.10', 'manifest.webmanifest', 'fonts/manrope-cyrillic.woff2', 'fonts/manrope-latin.woff2', 'fonts/unbounded-cyrillic.woff2', 'fonts/unbounded-latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('garazh-app-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
