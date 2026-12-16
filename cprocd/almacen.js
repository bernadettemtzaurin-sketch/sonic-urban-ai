// Modelo de almacén (YOLOv8n, 20 clases de logística): montacargas, conos, tarimas, escaleras, camiones.
// Fuente: MTerryJack/Element-Detect-WarehouseLogistics en Hugging Face, entrenado con el dataset "logistics" de Roboflow Universe.
// Licencia del modelo: AGPL-3.0 (Ultralytics). Para uso comercial hace falta licencia de Ultralytics o reentrenar con RF-DETR.
const NAMES = ['barcode','car','cardboard box','fire','forklift','freight container','gloves','helmet','ladder','license plate','person','qr code','road sign','safety vest','smoke','traffic cone','traffic light','truck','van','wood pallet'];
export const ES = { forklift: 'montacargas', 'traffic cone': 'cono', 'wood pallet': 'tarima', ladder: 'escalera', truck: 'camión', person: 'persona', 'cardboard box': 'caja' };

export class Almacen {
  constructor(ort, url, keep = ['forklift', 'traffic cone', 'wood pallet', 'ladder', 'truck'], conf = 0.35) {
    this.ort = ort; this.url = url; this.keep = new Set(keep); this.conf = conf; this.status = 'pendiente';
    this.c = document.createElement('canvas'); this.c.width = this.c.height = 640;
    this.x = this.c.getContext('2d', { willReadFrequently: true });
  }
  async load() {
    this.status = 'cargando…';
    try { this.s = await this.ort.InferenceSession.create(this.url, { executionProviders: ['wasm'] }); this.status = 'listo'; }
    catch (e) { this.status = 'error'; this.error = e.message; throw e; }
  }
  async detect(src, w, h) {
    const S = 640, sc = Math.min(S / w, S / h), nw = Math.round(w * sc), nh = Math.round(h * sc), px = (S - nw) >> 1, py = (S - nh) >> 1;
    this.x.fillStyle = 'rgb(114,114,114)'; this.x.fillRect(0, 0, S, S); this.x.drawImage(src, px, py, nw, nh);
    const d = this.x.getImageData(0, 0, S, S).data, A = S * S, f = new Float32Array(3 * A);
    for (let i = 0; i < A; i++) { f[i] = d[i * 4] / 255; f[A + i] = d[i * 4 + 1] / 255; f[2 * A + i] = d[i * 4 + 2] / 255; }
    const r = await this.s.run({ [this.s.inputNames[0]]: new this.ort.Tensor('float32', f, [1, 3, S, S]) });
    const o = r[this.s.outputNames[0]], O = o.data, n = o.dims[2], nc = o.dims[1] - 4, cand = [];
    for (let j = 0; j < n; j++) {
      let best = 0, cls = -1;
      for (let c = 0; c < nc; c++) { const v = O[(4 + c) * n + j]; if (v > best) { best = v; cls = c; } }
      if (best < this.conf || !this.keep.has(NAMES[cls])) continue;
      const cx = O[j], cy = O[n + j], bw = O[2 * n + j], bh = O[3 * n + j], cl = (v, m) => Math.max(0, Math.min(m, v));
      cand.push({ label: NAMES[cls], conf: best, box: [cl((cx - bw / 2 - px) / sc, w), cl((cy - bh / 2 - py) / sc, h), cl((cx + bw / 2 - px) / sc, w), cl((cy + bh / 2 - py) / sc, h)] });
    }
    cand.sort((a, b) => b.conf - a.conf);
    const iou = (a, b) => { const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = iw * ih; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-6); };
    const out = [];
    for (const c of cand) if (!out.some(k => k.label === c.label && iou(k.box, c.box) > 0.5)) out.push(c);
    return out;
  }
}
