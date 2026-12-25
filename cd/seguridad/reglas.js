// Reglas puras (sin pantalla) para poder probarlas solas.
export const EQUIPO = { casco: 'Casco', chaleco: 'Chaleco', lentes: 'Lentes', guantes: 'Guantes', cubrebocas: 'Cubrebocas' };
export const EXTRA = ['lentes', 'guantes', 'cubrebocas']; // necesitan el segundo modelo
const SIN = { lentes: 'Sin lentes', guantes: 'Sin guantes', cubrebocas: 'Sin cubrebocas' };

export const iou = (a, b) => {
  const x = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), y = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = x * y;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-6);
};
// Une cada pieza detectada con una sola persona: la que la contiene y queda más cerca.
export function extras(personas, piezas) {
  const r = personas.map(() => ({ lentes: 'unknown', guantes: 'unknown', cubrebocas: 'unknown' }));
  for (const k of EXTRA) for (const [clase, valor] of [[EQUIPO[k], 'on'], [SIN[k], 'off']]) for (const d of piezas) {
    if (d.label !== clase || d.conf < (valor === 'off' ? 0.45 : 0.3)) continue;
    const cx = (d.box[0] + d.box[2]) / 2, cy = (d.box[1] + d.box[3]) / 2; let mejor = -1, dist = 1e9;
    personas.forEach((p, i) => {
      const [x1, y1, x2, y2] = p.box, w = x2 - x1, h = y2 - y1, pad = k === 'guantes' ? 0.25 : 0.05;
      if (cx < x1 - pad * w || cx > x2 + pad * w || cy < y1 - 0.05 * h || cy > y2) return;
      if (k !== 'guantes' && cy > y1 + 0.38 * h) return; // lentes y cubrebocas van en la cabeza
      const q = Math.abs(cx - (x1 + x2) / 2) / w; if (q < dist) { dist = q; mejor = i; }
    });
    if (mejor >= 0) r[mejor][k] = valor; // 'off' se aplica al final y gana: una mano sin guante es falta
  }
  return r;
}
export function veredicto(p, exige) {
  const falta = exige.filter(k => p[k] === 'off'), duda = exige.filter(k => p[k] !== 'on' && p[k] !== 'off');
  return { s: falta.length ? 'mal' : duda.length || !exige.length ? 'duda' : 'ok', falta, duda };
}
// Sigue a cada persona entre cuadros. ms = hora del cuadro (sirve igual en vivo y en grabación).
export class Seguidor {
  constructor({ ttl = 4000, persiste = 2, pausa = 60000 } = {}) { Object.assign(this, { ttl, persiste, pausa }); this.t = []; this.n = 1; }
  paso(personas, exige, ms, foto = false) {
    if (foto) this.t = [];
    this.t = this.t.filter(t => ms - t.ms <= this.ttl);
    const pares = [];
    this.t.forEach((t, i) => personas.forEach((p, j) => { const v = iou(t.box, p.box); if (v > 0.25) pares.push([v, i, j]); }));
    pares.sort((a, b) => b[0] - a[0]); const ui = new Set(), uj = new Map();
    for (const [, i, j] of pares) if (!ui.has(i) && !uj.has(j)) { ui.add(i); uj.set(j, this.t[i]); }
    const nuevas = [], cambios = [];
    const vivos = personas.map((p, j) => {
      let t = uj.get(j); if (!t) { t = { id: this.n++, mal: 0, ok: 0, aviso: -1e15, cuenta: null }; this.t.push(t); }
      const v = veredicto(p, exige); Object.assign(t, { box: p.box, ms });
      t.mal = v.s === 'mal' ? t.mal + 1 : 0; t.ok = v.s === 'ok' ? t.ok + 1 : 0;
      const min = foto ? 1 : this.persiste;
      // cada persona cuenta una vez; si después se le ve una falta, pasa de cumplir a no cumplir
      if (t.mal >= min && t.cuenta !== 'mal') { cambios.push({ de: t.cuenta, a: 'mal' }); t.cuenta = 'mal'; }
      else if (t.ok >= min && !t.cuenta) { cambios.push({ de: null, a: 'ok' }); t.cuenta = 'ok'; }
      const vis = { ...p, ...v, id: t.id };
      if (t.mal >= min && ms - t.aviso > this.pausa) { t.aviso = ms; nuevas.push(vis); }
      return vis;
    });
    return { vivos, nuevas, cambios };
  }
}
