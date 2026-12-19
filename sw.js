// v110 · network first, with an offline copy of the game in this scope
const C = 'seven-seas-v110';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const scope = self.registration.scope;
const assets = new Set(FILES.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  // A failed update must leave the last working offline version in place.
  event.waitUntil((async () => {
    const fresh = !(await caches.has(C));
    const cache = await caches.open(C);
    try {
      await cache.addAll(FILES.map(file => new Request(new URL(file, scope), { cache: 'reload' })));
    } catch (error) {
      if (fresh) await caches.delete(C);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== C && /^seven-seas-v\d+$/.test(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  if (!assets.has(url.href)) return;
  const key = url.href;
  const response = fetch(req, { cache: 'no-cache' });
  // Keep the write alive even after the page receives its response.
  event.waitUntil(response.then(async r => {
    if (!r.ok || r.redirected) return;
    const copy = r.clone();
    const cache = await caches.open(C);
    await cache.put(key, copy);
  }).catch(() => {}));
  event.respondWith(response.then(r => {
    if (!r.ok && r.status >= 500) throw Error('server unavailable');
    return r;
  }).catch(async () => {
    const cache = await caches.open(C);
    return await cache.match(key) || (req.mode === 'navigate' && await cache.match(new URL('index.html', scope))) || Response.error();
  }));
});
