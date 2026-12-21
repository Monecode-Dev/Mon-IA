// Service worker mínimo: guarda en caché SOLO los archivos estáticos propios para abrir la app sin conexión.
// Nunca cachea Firebase, funciones, autenticación ni ninguna respuesta de IA.
const CACHE = "mon-ia-shell-v10";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/brand/mon-ia-mark.webp", "/fonts/pixelify-latin.woff2", "/fonts/archivo-latin.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== "mon-share").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request; const url = new URL(req.url);
  // Compartir desde otra app del teléfono (texto, enlace, foto o archivo): se guarda un momento y se abre Mon IA para revisarlo.
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/compartir") {
    e.respondWith((async () => {
      try {
        const form = await req.formData(); const c = await caches.open("mon-share");
        const file = form.get("file");
        const meta = { title: String(form.get("title") || ""), text: String(form.get("text") || ""), url: String(form.get("url") || "") };
        if (file && typeof file === "object" && file.size && file.size <= 12 * 1024 * 1024) { meta.fileName = file.name || "archivo"; meta.fileType = file.type || ""; await c.put("/__share/file", new Response(file)); }
        await c.put("/__share/meta", new Response(JSON.stringify(meta), { headers: { "Content-Type": "application/json" } }));
      } catch { /* si falla, igual se abre Mon IA */ }
      return Response.redirect("/?compartido=1", 303);
    })());
    return;
  }
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") { e.respondWith(fetch(req).catch(() => caches.match("/"))); return; }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/"))) { const copy = res.clone(); void caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});

// Al tocar una notificación: enfoca Mon IA (o la abre) y la lleva a la pestaña indicada.
const TABS = ["chat", "code", "pics", "stickys", "sandbox", "games", "plans", "settings", "arduino", "study", "notes", "videos", "music", "model3d", "duet"];
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const tab = e.notification.data && TABS.includes(e.notification.data.tab) ? e.notification.data.tab : "";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const own = list.find(c => new URL(c.url).origin === self.location.origin);
    if (own) { if (tab) own.postMessage({ type: "mon-open-tab", tab }); return own.focus(); }
    return self.clients.openWindow(tab ? `/?tab=${tab}` : "/");
  }));
});

// Avisos al teléfono (Web Push): llegan aunque Mon IA esté cerrada. El aviso viene vacío (sin datos de la persona).
// Si Mon IA ya está a la vista, no se muestra nada aparte (la respuesta ya se ve en pantalla).
self.addEventListener("push", e => {
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    if (list.some(c => c.visibilityState === "visible" && c.focused)) return;
    let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
    return self.registration.showNotification(String(d.title || "Mon IA terminó").slice(0, 80), { body: String(d.body || "Tu respuesta o tu rutina ya está lista. Toca para verla.").slice(0, 160), icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "mon-listo", data: { tab: d.tab || "chat" } });
  }));
});
