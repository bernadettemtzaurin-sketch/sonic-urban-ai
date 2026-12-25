// Motor RF-DETR para SONIC Planta (Apache-2.0 de punta a punta).
// - General: RF-DETR Nano (Roboflow, COCO 80 clases), versión ONNX de onnx-community, cuantizada.
// - Seguridad: PPE RF-DETR Small + clasificador de casco (Infra Intelligence, Apache-2.0), cuantizados.
//   Detector: persona / cabeza / chaleco. El casco lo decide el clasificador mirando sólo la cabeza.

const COCO = {1:'person',2:'bicycle',3:'car',4:'motorcycle',5:'airplane',6:'bus',7:'train',8:'truck',9:'boat',10:'traffic light',11:'fire hydrant',13:'stop sign',14:'parking meter',15:'bench',16:'bird',17:'cat',18:'dog',19:'horse',20:'sheep',21:'cow',22:'elephant',23:'bear',24:'zebra',25:'giraffe',27:'backpack',28:'umbrella',31:'handbag',32:'tie',33:'suitcase',34:'frisbee',35:'skis',36:'snowboard',37:'sports ball',38:'kite',39:'baseball bat',40:'baseball glove',41:'skateboard',42:'surfboard',43:'tennis racket',44:'bottle',46:'wine glass',47:'cup',48:'fork',49:'knife',50:'spoon',51:'bowl',52:'banana',53:'apple',54:'sandwich',55:'orange',56:'broccoli',57:'carrot',58:'hot dog',59:'pizza',60:'donut',61:'cake',62:'chair',63:'couch',64:'potted plant',65:'bed',67:'dining table',70:'toilet',72:'tv',73:'laptop',74:'mouse',75:'remote',76:'keyboard',77:'cell phone',78:'microwave',79:'oven',80:'toaster',81:'sink',82:'refrigerator',84:'book',85:'clock',86:'vase',87:'scissors',88:'teddy bear',89:'hair drier',90:'toothbrush'};

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Imagen → tensor NCHW float32. norm=true aplica media/desviación de ImageNet sobre 0..1; si no, deja 0..255.
function toTensor(ort, src, S, norm) {
  const c = canvas(S, S), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, S, S); // estirar a cuadrado, sin conservar proporción (como el entrenamiento)
  const px = x.getImageData(0, 0, S, S).data, A = S * S, f = new Float32Array(3 * A);
  const m = [0.485, 0.456, 0.406], s = [0.229, 0.224, 0.225];
  for (let i = 0; i < A; i++) for (let k = 0; k < 3; k++) {
    const v = px[i * 4 + k];
    f[k * A + i] = norm ? (v / 255 - m[k]) / s[k] : v;
  }
  return new ort.Tensor('float32', f, [1, 3, S, S]);
}

// Sesión rápida: usa la tarjeta gráfica del teléfono (WebGPU) si existe; si falla, el procesador (WASM).
export async function mkSession(ort, url) {
  if (typeof navigator !== 'undefined' && navigator.gpu) {
    try { const s = await ort.InferenceSession.create(url, { executionProviders: ['webgpu'] }); s._ep = 'webgpu'; return s; } catch (e) { /* sin WebGPU */ }
  }
  const s = await ort.InferenceSession.create(url, { executionProviders: ['wasm'] }); s._ep = 'wasm'; return s;
}
async function runSafe(owner, key, url, feeds) {
  try { return await owner[key].run(feeds); }
  catch (e) {
    if (owner[key]._ep !== 'webgpu') throw e;
    owner[key] = await owner.ort.InferenceSession.create(url, { executionProviders: ['wasm'] }); owner[key]._ep = 'wasm';
    return owner[key].run(feeds);
  }
}

export class RFDetrGeneral {
  constructor(ort, url, conf = 0.5) { this.ort = ort; this.url = url; this.conf = conf; this.status = 'pendiente'; }
  async load() {
    this.status = 'cargando…';
    try { this.s = await mkSession(this.ort, this.url); this.status = 'listo'; }
    catch (e) { this.status = 'error'; this.error = e.message; throw e; }
  }
  async detect(src, w, h) {
    const r = await runSafe(this, 's', this.url, { pixel_values: toTensor(this.ort, src, 384, true) });
    const L = r.logits.data, B = r.pred_boxes.data, C = r.logits.dims[2], out = [];
    for (let q = 0; q < 300; q++) {
      let best = -1e9, cls = 0;
      for (let c = 0; c < C; c++) { const v = L[q * C + c]; if (v > best) { best = v; cls = c; } }
      const p = 1 / (1 + Math.exp(-best));
      if (p < this.conf || !COCO[cls]) continue;
      const [cx, cy, bw, bh] = [B[q * 4], B[q * 4 + 1], B[q * 4 + 2], B[q * 4 + 3]];
      out.push({ label: COCO[cls], conf: p, box: [Math.max(0, (cx - bw / 2) * w), Math.max(0, (cy - bh / 2) * h), Math.min(w, (cx + bw / 2) * w), Math.min(h, (cy + bh / 2) * h)] });
    }
    return out.sort((a, b) => b.conf - a.conf);
  }
}

// Post-proceso del modelo de seguridad, traducido de postprocess/heads.py y workers.py del modelo original.
const iou = (a, b) => { // cajas [x, y, w, h]
  const iw = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]));
  const ih = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  const i = iw * ih; return i / (a[2] * a[3] + b[2] * b[3] - i + 1e-9);
};
const ctr = b => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const inside = ([cx, cy], [x, y, w, h], top = 0, bottom = 1, pad = 0.1) =>
  x - pad * w <= cx && cx <= x + (1 + pad) * w && y + top * h - pad * h <= cy && cy <= y + bottom * h;

export class RFDetrPPE {
  constructor(ort, detUrl, clsUrl) { this.ort = ort; this.detUrl = detUrl; this.clsUrl = clsUrl; this.status = 'pendiente'; }
  async load() {
    this.status = 'cargando…';
    try {
      [this.det, this.cls] = await Promise.all([mkSession(this.ort, this.detUrl), mkSession(this.ort, this.clsUrl)]);
      this.status = 'listo';
    } catch (e) { this.status = 'error'; this.error = e.message; throw e; }
  }
  async pHelmet(src, w, h, box) {
    const [x, y, bw, bh] = box, s = Math.max(bw, bh) * 1.3, [cx, cy] = ctr(box);
    const sx = Math.trunc(cx - s / 2), sy = Math.trunc(cy - s / 2), side = Math.trunc(cx + s / 2) - sx;
    const c = canvas(224, 224), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, 224, 224); // fuera de la imagen: negro
    g.imageSmoothingQuality = 'high';
    const k = 224 / side;
    g.drawImage(src, 0, 0, w, h, -sx * k, -sy * k, w * k, h * k);
    const r = await runSafe(this, 'cls', this.clsUrl, { image: toTensor(this.ort, c, 224, false) });
    return r.p_helmet.data[0];
  }
  // Devuelve { workers: [{box:[x1,y1,x2,y2], conf, helmet, vest}], parts: [{label, box:[x1,y1,x2,y2], conf, p_helmet?}] }
  async detect(src, w, h) {
    const r = await runSafe(this, 'det', this.detUrl, { image: toTensor(this.ort, src, 512, false) });
    const D = r.dets6.data, C = ['person', 'head', 'vest'];
    let dets = [];
    for (let q = 0; q < 300; q++) {
      const s = D[q * 6 + 4]; if (s < 0.05) continue;
      const x1 = D[q * 6] * w, y1 = D[q * 6 + 1] * h, x2 = D[q * 6 + 2] * w, y2 = D[q * 6 + 3] * h;
      dets.push({ label: C[Math.round(D[q * 6 + 5])], box: [x1, y1, x2 - x1, y2 - y1], score: s });
    }
    dets.sort((a, b) => b.score - a.score);
    // 1) juntar cabezas repetidas
    const keep = [];
    for (const d of dets.filter(d => d.label === 'head')) if (keep.every(k => iou(d.box, k.box) <= 0.5)) keep.push(d);
    dets = dets.filter(d => d.label !== 'head').concat(keep);
    // 2) cabeza supuesta para personas sin cabeza detectada
    const heads0 = dets.filter(d => d.label === 'head' && d.score >= 0.3);
    for (const p of dets.filter(d => d.label === 'person' && d.score >= 0.4 && d.box[3] >= 64)) {
      if (heads0.some(hd => inside(ctr(hd.box), p.box, 0, 0.35))) continue;
      const [x, y, bw, bh] = p.box, s = Math.min(bw * 0.7, bh * 0.2);
      dets.push({ label: 'head', box: [x + bw / 2 - s / 2, y, s, s], score: 0.3, fallback: true });
    }
    // 3) ¿casco? sólo mirando la cabeza
    for (const d of dets.filter(d => d.label === 'head' && d.score >= 0.3)) d.p_helmet = await this.pHelmet(src, w, h, d.box);
    // 4) asignar partes a cada persona, de la más alta a la más baja
    const persons = dets.filter(d => d.label === 'person' && d.score >= 0.4);
    const parts = dets.filter(d => d.label !== 'person' && d.score >= 0.3), used = new Set(), workers = [];
    for (const p of persons.sort((a, b) => b.box[3] - a.box[3])) {
      const hs = parts.map((d, i) => [i, d]).filter(([i, d]) => d.label === 'head' && !used.has(i) && inside(ctr(d.box), p.box, 0, 0.35));
      const vs = parts.map((d, i) => [i, d]).filter(([i, d]) => d.label === 'vest' && !used.has(i) && inside(ctr(d.box), p.box, 0.15, 0.75));
      const wk = { box: [p.box[0], p.box[1], p.box[0] + p.box[2], p.box[1] + p.box[3]], conf: p.score, helmet: 'unknown', vest: 'unknown' };
      if (hs.length) { const [i, d] = hs.reduce((a, b) => b[1].score > a[1].score ? b : a); used.add(i); wk.helmet = d.p_helmet >= 0.5 ? 'on' : 'off'; wk.p_helmet = d.p_helmet; }
      if (vs.length) { const [i] = vs.reduce((a, b) => b[1].score > a[1].score ? b : a); used.add(i); wk.vest = 'on'; }
      else if (p.box[3] >= 64 && hs.length) wk.vest = 'off';
      workers.push(wk);
    }
    const parts2 = parts.filter(d => !d.fallback).map(d => ({ label: d.label === 'head' ? (d.p_helmet >= 0.5 ? 'casco' : 'cabeza') : 'chaleco', conf: d.score, box: [d.box[0], d.box[1], d.box[0] + d.box[2], d.box[1] + d.box[3]] }));
    return { workers, parts: parts2 };
  }
}
