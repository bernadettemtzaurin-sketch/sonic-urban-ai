// C Pro CD — service worker: guarda la app y los modelos para abrir rápido y sin volver a descargar.
const VERSION = 'cprocd-v2';
const SHELL = ['./', './index.html', './cprocd.js', './almacen.js', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  '../styles.css', '../camera.js', '../planta/planta.css', '../planta/rfdetr.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cprocd-') && k !== VERSION && k !== 'cprocd-modelos').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Modelos y motor de IA: se guardan una vez y se usan desde el teléfono
  if (u.pathname.endsWith('.onnx') || u.pathname.endsWith('.wasm') || u.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open('cprocd-modelos').then(async c => {
      const hit = await c.match(e.request.url);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request.url, r.clone());
      return r;
    }));
    return;
  }
  // La app: primero la red (para recibir mejoras), si no hay señal, la copia guardada
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone()));
      return r;
    }).catch(() => caches.match(e.request)));
  }
});
