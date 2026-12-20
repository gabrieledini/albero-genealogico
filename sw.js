// Service worker: rende l'app installabile e apribile anche con rete assente.
// I dati (/api/) non passano mai dalla cache: vengono sempre dal server.
const CACHE = "albero-v4";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/favicon-32.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/.netlify/")) return;

  // pagina: prima la rete (così gli aggiornamenti arrivano subito), poi la copia salvata
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put("/", cp)); }
          return res;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  // icone, font, manifest: copia salvata subito, aggiornata in background
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok || res.type === "opaque") { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
