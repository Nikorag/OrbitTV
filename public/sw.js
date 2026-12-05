// Orbit TV service worker: keeps the app shell available offline and loads fast.
// Only the app itself is cached. Your media server, playlist and guide are never cached here (they go straight to the network).
const CACHE = 'orbit-shell-v2'; // bumped: v1 may hold cached /proxy responses, which the activate step below removes

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // other servers: untouched
  // Everything behind the Docker image's /proxy/ (your media server, playlist, guide, live streams) goes straight to the network:
  // never cached (it has tokens in it, and a live stream never ends) and never held up by the worker.
  if (url.pathname.startsWith('/proxy/')) return;
  // Built files have hashed names, so they can be served from the cache forever; the page itself is network-first.
  const hashed = url.pathname.startsWith('/_expo/') || url.pathname.includes('/assets/') || /\.(png|ttf|woff2?)$/.test(url.pathname);
  if (hashed) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
  } else {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req).then((hit) => hit || caches.match('./'))));
  }
});
