/* Офлайн-кэш справочника: оболочка при установке, данные машин на лету. При изменении оболочки версию поднимает publish.sh. */
const CACHE = 'f7-garage-v46';
const ASSETS = [
  './', 'index.html', 'consent.js', 'report.js', 'privacy.html', 'bay.svg', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'fonts/manrope-cyrillic.woff2', 'fonts/manrope-latin.woff2',
  'fonts/unbounded-cyrillic.woff2', 'fonts/unbounded-latin.woff2'
];

/* Устанавливаем только оболочку. Данные машин d/<id>.json кэшируются на лету, когда машину выбрали
   (обработчик fetch ниже кладёт ответ в кэш), поэтому офлайн работают те машины, что открывали. */
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Страница: сначала сеть (чтобы приходили обновления), без сети или через 3 с — из кэша.
   Остальное: сразу из кэша, а в фоне обновить. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  if (req.mode === 'navigate') {
    /* Главная (с ?car= или без) хранится под './'. Страницы машин cars/… под своим адресом:
       иначе страница машины записалась бы на место главной (20.12.2026). */
    const u = new URL(req.url); u.search = ''; u.hash = '';
    const scope = new URL('./', self.registration.scope).href;
    const isMain = u.href === scope || u.href === scope + 'index.html';
    const key = isMain ? './' : u.href;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(key) || (isMain ? undefined : await cache.match('./'));
      const net = fetch(req).then(res => {
        if (res.ok) cache.put(key, res.clone());
        return res;
      });
      if (!cached) return net;
      const timeout = new Promise(r => setTimeout(() => r(cached), 3000));
      return Promise.race([net.catch(() => cached), timeout]);
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || net;
  })());
});
