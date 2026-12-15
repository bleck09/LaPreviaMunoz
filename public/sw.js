// Service worker: hace que la app abra al instante y siga funcionando si la red falla un momento.
// - Archivos con hash (/assets/*): nunca cambian de contenido, se sirven desde el caché y listo.
// - Pantalla principal (HTML): red primero (máx. 3 s) para tener siempre la versión nueva; si tarda, el caché.
// - Imágenes, íconos y demás: se muestra lo guardado y se actualiza en segundo plano.
// Los datos de Firebase son de otro dominio y nunca pasan por aquí.
const CACHE = "lpm-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

const guardar = (req, res) => {
  if (res && res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  // Archivos versionados: caché primero
  if (url.pathname.includes("/assets/")) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => guardar(req, res))));
    return;
  }

  // La página: red primero con tiempo límite
  if (req.mode === "navigate") {
    e.respondWith(
      new Promise((resolver) => {
        const reserva = () => caches.match(req).then((r) => r || caches.match(self.registration.scope));
        const reloj = setTimeout(() => reserva().then((r) => r && resolver(r)), 3000);
        fetch(req)
          .then((res) => { clearTimeout(reloj); resolver(guardar(req, res)); })
          .catch(() => { clearTimeout(reloj); reserva().then((r) => resolver(r || Response.error())); });
      })
    );
    return;
  }

  // Lo demás: mostrar lo guardado y actualizar por detrás
  e.respondWith(
    caches.match(req).then((guardado) => {
      const red = fetch(req).then((res) => guardar(req, res)).catch(() => guardado);
      return guardado || red;
    })
  );
});
