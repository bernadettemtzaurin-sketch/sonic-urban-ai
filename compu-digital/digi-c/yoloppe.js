import { mkSession } from 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/rfdetr.js';
// Modo YOLO de Vigía EPP.
// - Personas: YOLO26n COCO (salida con NMS integrada, ../yolo.js).
// - Equipo: YOLOv8m de seguridad (14 clases, AGPL-3.0), salida cruda [1, 18, 8400] con NMS aquí.
// Para cada persona se busca casco en la zona de la cabeza y chaleco en el torso.

export const EPP_NAMES = ['Caída', 'Guantes', 'Lentes', 'Casco', 'Escalera', 'Cubrebocas', 'Sin guantes', 'Sin lentes', 'Sin casco', 'Sin cubrebocas', 'Sin chaleco', 'Persona', 'Cono', 'Chaleco'];

const iou = (a, b) => {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]), x2 = Math.min(a[2], b[2]), y2 = Math.min(a[3], b[3]);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-6);
};
const center = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

export class YoloPPE {
  constructor(ort, url, { size = 640, conf = 0.25, nms = 0.5 } = {}) { Object.assign(this, { ort, url, size, conf, nms }); this.status = 'pendiente'; }
  async load() {
    this.status = 'cargando…';
    try {
      this.s = await mkSession(this.ort, this.url);
      this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = this.size;
      this.cx = this.cv.getContext('2d', { willReadFrequently: true });
      this.status = 'listo';
    } catch (e) { this.status = 'error'; this.error = e.message; throw e; }
  }
  async detect(src, w, h) {
    const S = this.size, scale = Math.min(S / w, S / h);
    const nw = Math.round(w * scale), nh = Math.round(h * scale), padX = (S - nw) >> 1, padY = (S - nh) >> 1;
    this.cx.fillStyle = 'rgb(114,114,114)'; this.cx.fillRect(0, 0, S, S); this.cx.drawImage(src, padX, padY, nw, nh);
    const px = this.cx.getImageData(0, 0, S, S).data, A = S * S, f = new Float32Array(3 * A);
    for (let i = 0; i < A; i++) { f[i] = px[i * 4] / 255; f[A + i] = px[i * 4 + 1] / 255; f[2 * A + i] = px[i * 4 + 2] / 255; }
    const r = await this.s.run({ [this.s.inputNames[0]]: new this.ort.Tensor('float32', f, [1, 3, S, S]) });
    const o = r[this.s.outputNames[0]], D = o.data, C = o.dims[1], N = o.dims[2], cand = [];
    for (let j = 0; j < N; j++) {
      let best = 0, cls = -1;
      for (let c = 0; c < C - 4; c++) { const v = D[(4 + c) * N + j]; if (v > best) { best = v; cls = c; } }
      if (best < this.conf) continue;
      const cx = D[j], cy = D[N + j], bw = D[2 * N + j], bh = D[3 * N + j];
      const cl = (v, m) => Math.max(0, Math.min(m, v));
      cand.push({ cls, label: EPP_NAMES[cls], conf: best, box: [cl((cx - bw / 2 - padX) / scale, w), cl((cy - bh / 2 - padY) / scale, h), cl((cx + bw / 2 - padX) / scale, w), cl((cy + bh / 2 - padY) / scale, h)] });
    }
    cand.sort((a, b) => b.conf - a.conf);
    const out = [];
    for (const d of cand) if (!out.some(o => o.cls === d.cls && iou(o.box, d.box) > this.nms)) out.push(d);
    return out;
  }
}

// Une personas (modelo general) con el equipo detectado. Devuelve el mismo formato que RF-DETR:
// { box, conf, helmet: 'on'|'off'|'unknown', vest: 'on'|'off'|'unknown' }
export function matchWorkers(persons, ppe) {
  return persons.map(p => {
    const [x1, y1, x2, y2] = p.box, H = y2 - y1, W = x2 - x1;
    const inX = c => c[0] >= x1 - 0.1 * W && c[0] <= x2 + 0.1 * W;
    const head = d => { const c = center(d.box); return inX(c) && c[1] >= y1 - 0.15 * H && c[1] <= y1 + 0.35 * H; };
    const torso = d => { const c = center(d.box); return inX(c) && c[1] >= y1 + 0.12 * H && c[1] <= y1 + 0.8 * H; };
    const big = H >= 110;
    const pick = (yes, no, zone) => {
      const y = ppe.filter(d => d.label === yes && zone(d)).reduce((m, d) => Math.max(m, d.conf), 0);
      const n = ppe.filter(d => d.label === no && zone(d)).reduce((m, d) => Math.max(m, d.conf), 0);
      if (y && y >= n) return 'on';
      if (n >= 0.35) return 'off';
      return big ? 'off' : 'unknown'; // persona grande y no se ve el equipo: falta
    };
    return { box: p.box, conf: p.conf, helmet: pick('Casco', 'Sin casco', head), vest: pick('Chaleco', 'Sin chaleco', torso) };
  });
}
