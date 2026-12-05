// Orbit TV service worker: keeps the app shell available offline and loads fast.
// Only the app itself is cached. Your media server, playlist and guide are never cached here (they go straight to the network).
const CACHE = 'orbit-shell-v4'; // bumped: v1 could hold /proxy responses, v2 and v3 could hold error pages cached as build files; activate removes them

// Only a real, successful, same-origin response is worth keeping. A 502 during a deploy, or the index.html that the
// server sends for a path that doesn't exist, was once cached under a build file's name and served for ever (a blank
// screen until site data was cleared).
const keep = (req, res, buildFile) => {
  if (!res || !res.ok || res.type !== 'basic') return;
  // A build file is never a page: the server answers a missing /assets/ file with index.html and a 200.
  if (buildFile && (res.headers.get('content-type') || '').includes('text/html')) return;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
};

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
  // (Icons at the root are not hashed, so they are network-first like the page and can change between releases.)
  const hashed = url.pathname.startsWith('/_expo/') || url.pathname.includes('/assets/');
  if (hashed) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { keep(req, res, true); return res; })));
  } else {
    e.respondWith(fetch(req).then((res) => { keep(req, res); return res; }).catch(() => caches.match(req).then((hit) => hit || caches.match('./'))));
  }
});
