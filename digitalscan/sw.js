// Digital Scan — service worker: guarda la app y el modelo para no volver a descargarlo.
const VERSION = 'dscan-v1';
const SHELL = ['./', './index.html', './ds.js', './ds.css', './coco-es.js', '../planta/rfdetr.js', '../cprocd/almacen.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', '../styles.css', '../camera.js', '../planta/planta.css'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dscan-') && k !== VERSION && k !== 'dscan-modelos').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  // Modelo, librería y motor de IA (Hugging Face y jsDelivr): una vez y desde el teléfono
  if (u.hostname.endsWith('huggingface.co') || u.hostname.endsWith('hf.co') || u.hostname === 'cdn.jsdelivr.net' || u.pathname.endsWith('.onnx') || u.pathname.endsWith('.wasm')) {
    e.respondWith(caches.open('dscan-modelos').then(async c => {
      const hit = await c.match(e.request.url); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok) c.put(e.request.url, r.clone()); return r;
    }));
    return;
  }
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request)));
  }
});
