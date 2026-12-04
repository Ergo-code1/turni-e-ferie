// Service worker Turni e Ferie · Ergotech
// Aumentare REV insieme ad APP_REV (index.html) e a version.json a ogni pubblicazione.
const REV=48;
const CACHE = "turni-ergotech-r" + REV;
// Notifiche push (Firebase Cloud Messaging) gestite qui senza caricare le librerie Firebase (apertura più veloce, specie su iPhone)
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  const n = d.notification || {}, o = d.fcmOptions || (d.webpush && d.webpush.fcmOptions) || {};
  const link = o.link || (d.data && d.data.link) || "./";
  e.waitUntil(self.registration.showNotification(n.title || "Turni e Ferie", { body: n.body || "", icon: "icon-192-v2.png", badge: "icon-192-v2.png", tag: n.tag || undefined, renotify: !!n.tag, data: { link } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || "./";
  e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: "window", includeUncontrolled: true })) if (c.url.includes("/turni-e-ferie/")) { await c.focus(); return; }
    await self.clients.openWindow(link);
  })());
});
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192-v2.png", "./icon-512-v2.png", "./apple-touch-icon-v2.png", "./favicon-v2.png"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// L'app chiede di attivare subito la nuova versione quando l'utente preme "Aggiorna ora"
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

// Safari (app installata) rifiuta le pagine con redirect servite dal service worker: si ricrea una risposta pulita
const clean = r => (r && r.redirected) ? r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers })) : r;
// Rete con tempo massimo (la pagina non deve mai restare bianca in attesa)
const netT = (req, ms, opt) => Promise.race([fetch(req, opt), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  // Pagina: apertura immediata dalla copia salvata, che intanto si aggiorna dalla rete in sottofondo.
  // Con "Aggiorna ora" (?v=…) o senza copia salvata si va prima in rete.
  if (req.mode === "navigate" || (url.origin === location.origin && url.pathname.endsWith(".html"))) {
    const net = netT(new URL("./", self.registration.scope).href, 10000, { cache: "no-store", credentials: "same-origin" }).then(clean).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put("./index.html", c)); } return r; });
    if (url.searchParams.has("v")) { e.respondWith(net.catch(() => caches.match("./index.html").then(clean)).then(r => r || fetch(req))); return; }
    e.respondWith(caches.match("./index.html").then(clean).then(hit => { if (hit) { e.waitUntil(net.catch(() => {})); return hit; } return net.catch(() => fetch(req)); }));
    return;
  }
  // version.json: sempre dalla rete
  if (url.pathname.endsWith("version.json")) { e.respondWith(fetch(req, { cache: "no-store" })); return; }
  // Solo file dell'app e librerie (gstatic/cdnjs) passano dal service worker; tutto il resto (Firebase, font Google) va direttamente in rete
  const own = url.origin === location.origin, lib = /(^|\.)(gstatic\.com|cdnjs\.cloudflare\.com)$/.test(url.hostname) && !/fonts\.gstatic/.test(url.hostname);
  if (!own && !lib) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
    return r;
  })));
});
