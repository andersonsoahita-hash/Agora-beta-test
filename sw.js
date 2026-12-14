/* Agora — service worker (généré par build.js, ne pas éditer à la main) */
const CACHE = 'abeta-24b505f873';
const FILES = [
 "./",
 "index.html",
 "app.js",
 "style.css",
 "theme-boot.js",
 "manifest.webmanifest",
 "fonts/dancing-script-latin-700-normal.woff2",
 "fonts/dm-sans-latin-400-normal.woff2",
 "fonts/dm-sans-latin-500-normal.woff2",
 "fonts/dm-sans-latin-700-normal.woff2",
 "fonts/fraunces-latin-500-italic.woff2",
 "fonts/fraunces-latin-500-normal.woff2",
 "fonts/fraunces-latin-600-italic.woff2",
 "fonts/fraunces-latin-600-normal.woff2",
 "fonts/fraunces-latin-700-normal.woff2",
 "fonts/hanken-grotesk-latin-400-normal.woff2",
 "fonts/hanken-grotesk-latin-500-normal.woff2",
 "fonts/hanken-grotesk-latin-600-normal.woff2",
 "fonts/hanken-grotesk-latin-700-normal.woff2",
 "fonts/hanken-grotesk-latin-800-normal.woff2",
 "icons/icon-192.png",
 "icons/icon-512.png",
 "icons/icon-maskable-512.png",
 "icons/apple-touch-icon.png",
 "icons/mark.svg",
 "icons/stage.jpg"
];
self.addEventListener('install', e => {
  self.skipWaiting(); /* prend la main tout de suite : corrige aussi les anciens navigateurs */
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))));
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('abeta-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/acces.json')) return; /* toujours en direct */
  if (url.pathname.indexOf('/admin/') !== -1) return; /* la page admin n'est pas l'appli : toujours en direct */
  if (url.pathname.indexOf('/gestuelle/vendor/') !== -1) { /* gros fichiers (modèle de vision) : mis en cache à la première utilisation, conservés entre les mises à jour */
    e.respondWith(caches.open('avendor').then(c => c.match(req).then(r => r || fetch(req).then(n => { if (n.ok) c.put(req, n.clone()); return n; }))));
    return;
  }
  if (url.pathname.indexOf('/v55/') !== -1) { return; }
  if (req.mode === 'navigate' && url.pathname.indexOf('/gestuelle/') !== -1) {
    e.respondWith(caches.match('./gestuelle/index.html', { ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html', { ignoreSearch: true }).then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
