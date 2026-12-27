/* Keeps a copy of the page for places with no signal. The network comes first, the copy when it fails or takes over 5 seconds. */
const BOX = 'sky-5', ALL = ['./', 'style.css', 'manifest.webmanifest', 'icons/192.png', ...['astronomy.browser.min', 'rate', 'night', 'week', 'satellite.min', 'iss', 'events', 'map', 'store', 'app'].map(f => `js/${f}.js`), ...['dso', 'stars', 'lines', 'mw', 'deep', 'cities', 'zones', 'comets', 'iss'].map(f => `data/${f}.json`), 'fonts/figtree-latin-wght-normal.woff2', 'fonts/figtree-latin-wght-italic.woff2', 'fonts/figtree-latin-ext-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.addAll(ALL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sky-') && n !== BOX).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX), copy = await box.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) box.put(e.request, r.clone()); return r; });
    if (!copy) return net; net.catch(() => {});
    return Promise.race([net.catch(() => copy), new Promise(r => setTimeout(() => r(copy), 5000))]);
  })());
});
