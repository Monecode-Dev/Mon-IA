// Service worker mínimo: guarda en caché SOLO los archivos estáticos propios para abrir la app sin conexión.
// Nunca cachea Firebase, funciones, autenticación ni ninguna respuesta de IA.
const CACHE = "mon-ia-shell-v5";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/brand/mon-ia-mark.webp", "/fonts/pixelify-latin.woff2", "/fonts/archivo-latin.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") { e.respondWith(fetch(req).catch(() => caches.match("/"))); return; }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/"))) { const copy = res.clone(); void caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
