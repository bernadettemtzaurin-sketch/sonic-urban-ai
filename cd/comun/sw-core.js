// Guarda la app y los modelos en el teléfono para que abra sin señal.
// Cada app define APP, VERSION y ARCHIVOS antes de importar este archivo.
const CASA = APP + '-' + VERSION, MODELOS = 'cd-modelos-1';
self.addEventListener('install', e => e.waitUntil(caches.open(CASA).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(APP + '-') && k !== CASA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  const u = new URL(e.request.url);
  const pesado = /\.(onnx|wasm)$/.test(u.pathname) || u.hostname === 'cdn.jsdelivr.net' || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (pesado) return e.respondWith(caches.open(MODELOS).then(async c => {
    const ya = await c.match(e.request.url); if (ya) return ya;
    const r = await fetch(e.request); if (r.ok) { try { await c.put(e.request.url, r.clone()); } catch { /* sin espacio: funciona con señal */ } } return r;
  }));
  if (u.origin === location.origin) e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CASA).then(c => c.put(e.request, copia))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
