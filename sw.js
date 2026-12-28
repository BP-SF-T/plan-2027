// Офлайн: спершу мережа (щоб оновлення доходили), без неї — кеш.
// На цьому ж домені живуть інші сайти, тому чистимо тільки свої старі кеші.
const PREFIX = 'plan2027-';
const CACHE = PREFIX + 'v3';
const FILES = ['./', 'index.html', 'style.css', 'schedule.css', 'theme.css', 'app.js', 'schedule.js', 'entries.js', 'board.js', 'cloud.js', 'sync.js', 'merge.js', 'ics.js', 'ui.js', 'logic.js', 'seed.js', 'store.js', 'manifest.webmanifest', 'icon.svg'];

self.addEventListener('install', e => {
  self.skipWaiting();
  // reload: не брати стару копію з HTTP-кешу браузера
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) }).then(r => {
    if (!r.ok) throw new Error(r.status);
    const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
    return r;
  }).catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) || Response.error()));
});
