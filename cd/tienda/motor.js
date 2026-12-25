// Motor de la tienda: recibe las personas de cada cuadro y calcula entradas, fila, caja, recorridos y tiempos.
// No sabe quién es nadie: solo sigue rectángulos mientras están a la vista. Coordenadas de 0 a 1.
// Zonas: puerta {a,b,inv} · fila · caja (cliente pagando) · puesto (quien cobra) · zona (exhibición) con r:[x1,y1,x2,y2]
export const COLS = 32, FILS = 18;
export const diaVacio = () => ({ h: {}, mapa: new Array(COLS * FILS).fill(0), pasos: {}, alertas: [] });
const horaVacia = () => ({ seg: 0, ent: 0, sal: 0, persSeg: 0, filaSeg: 0, filaMax: 0, esperas: 0, esperaSeg: 0, sinAtender: 0, solaSeg: 0, z: {}, c: {} });
const dentro = ([x, y], r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const iou = (a, b) => { const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = w * h; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-9); };
const lado = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const cruza = (p, q, a, b) => lado(p, a, b) * lado(q, a, b) < 0 && lado(a, p, q) * lado(b, p, q) < 0;

export class Motor {
  constructor({ zonas = [], dia = diaVacio(), ttl = 3, filaMax = 3, minVisita = 3, minFila = 5, minCaja = 5 } = {}) {
    Object.assign(this, { zonas, dia, ttl, filaMax, minVisita, minFila, minCaja }); this.t = []; this.n = 1; this.ult = null; this.estado = { fila: 0, puestos: {}, clientes: 0 }; this.largo = 0; this.solo = 0;
  }
  hora(ms) { const h = new Date(ms).getHours(); return (this.dia.h[h] ||= horaVacia()); }
  paso(cajas, ms) {
    // un hueco largo (pausa, cámara apagada) no se cuenta como tiempo observado
    const dt = this.ult == null ? 0 : Math.max(0, Math.min(5, (ms - this.ult) / 1000)); this.ult = ms;
    const H = this.hora(ms); H.seg += dt;
    for (const t of this.t.filter(t => ms - t.ms > this.ttl * 1000)) this.cerrar(t);
    this.t = this.t.filter(t => ms - t.ms <= this.ttl * 1000);
    // ── seguir a cada persona: posición esperada + traslape ──
    const pares = [];
    this.t.forEach((t, i) => cajas.forEach((c, j) => {
      const s = Math.min(2, (ms - t.ms) / 1000), cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, alto = Math.max(c[3] - c[1], t.box[3] - t.box[1]);
      const d = Math.hypot(cx - (t.c[0] + t.v[0] * s), cy - (t.c[1] + t.v[1] * s)) / alto; if (d < .9) pares.push([d - .5 * iou(t.box, c), i, j]);
    }));
    pares.sort((a, b) => a[0] - b[0]); const ui = new Set(), uj = new Set();
    for (const [, i, j] of pares) if (!ui.has(i) && !uj.has(j)) { ui.add(i); uj.add(j); this.mover(this.t[i], cajas[j], ms); }
    cajas.forEach((c, j) => { if (!uj.has(j)) { const p = [(c[0] + c[2]) / 2, c[3]]; this.t.push({ id: this.n++, box: c, c: [p[0], (c[1] + c[3]) / 2], v: [0, 0], p, ms, ini: ms, vistos: 1, en: {}, puestoSeg: 0, ultZona: null, filaSeg: 0, pago: false, cruce: -1e15 }); } });
    // ── tiempo en cada zona ──
    const act = this.t.filter(t => t.ms === ms && t.vistos >= 2), Z = k => this.zonas.filter(z => z.tipo === k), puestos = {};
    for (const z of Z('puesto')) puestos[z.num || 1] = act.some(t => dentro(t.p, z.r) || dentro(t.c, z.r));
    for (const t of act) {
      t.enPuesto = Z('puesto').some(z => dentro(t.p, z.r) || dentro(t.c, z.r)); if (t.enPuesto) t.puestoSeg += dt;
      t.personal = t.puestoSeg > 20 && t.puestoSeg > (ms - t.ini) / 1000 * .3; // quien cobra no es cliente
    }
    const cli = act.filter(t => !t.enPuesto && !t.personal);
    for (const t of cli) {
      H.persSeg += dt; const i = Math.min(COLS - 1, Math.max(0, Math.floor(t.p[0] * COLS))) + COLS * Math.min(FILS - 1, Math.max(0, Math.floor(t.p[1] * FILS))); this.dia.mapa[i] += dt;
      for (const z of this.zonas) if (z.r && z.tipo !== 'puesto') {
        if (dentro(t.p, z.r)) { const e = (t.en[z.id] ||= { seg: 0, fuera: 0, listo: false }); e.seg += dt; e.fuera = 0; this.visita(t, z, e, ms); }
        else if (t.en[z.id] && (t.en[z.id].fuera += dt) > 2) this.salir(t, z, ms);
      }
    }
    // ── fila y caja ──
    const fila = cli.filter(t => Z('fila').some(z => dentro(t.p, z.r))).length, hay = Object.values(puestos).some(Boolean);
    H.filaSeg += fila * dt; H.filaMax = Math.max(H.filaMax, fila);
    for (const [n, on] of Object.entries(puestos)) { const c = this.caja(H, n); c.obs += dt; if (on) c.aten += dt; }
    const sola = Z('puesto').length && fila > 0 && !hay; if (sola) H.solaSeg += dt;
    this.solo = sola ? this.solo + dt : 0; this.largo = fila > this.filaMax ? this.largo + dt : 0;
    if (this.solo >= 30 && !this.aS) { this.aS = 1; this.alerta(ms, 'Hay clientes en la fila y nadie en caja'); } if (!this.solo) this.aS = 0;
    if (this.largo >= 30 && !this.aL) { this.aL = 1; this.alerta(ms, `Fila de ${fila} personas`); } if (!this.largo) this.aL = 0;
    this.estado = { fila, puestos, clientes: cli.length, sola, larga: this.largo >= 30 };
    return act;
  }
  caja(H, n) { return (H.c[n] ||= { obs: 0, aten: 0, serv: 0, servSeg: 0 }); }
  alerta(ms, t) { this.dia.alertas.unshift({ ms, t }); this.dia.alertas.length = Math.min(this.dia.alertas.length, 60); }
  mover(t, c, ms) {
    const s = Math.max(.05, (ms - t.ms) / 1000), p = [(c[0] + c[2]) / 2, c[3]], q = [p[0], (c[1] + c[3]) / 2];
    t.v = [.5 * t.v[0] + .5 * (q[0] - t.c[0]) / s, .5 * t.v[1] + .5 * (q[1] - t.c[1]) / s];
    for (const z of this.zonas) if (z.tipo === 'puerta' && !t.personal && cruza(t.p, p, z.a, z.b)) {
      const entra = (lado(p, z.a, z.b) > 0) !== !!z.inv; if (ms - t.cruce < 1500 && t.entra === entra) continue;
      t.cruce = ms; t.entra = entra; const H = this.hora(ms);
      if (entra) { H.ent++; t.ultZona = 'Entrada'; } else { H.sal++; for (const y of this.zonas) if (t.en[y.id]) this.salir(t, y, ms); if (t.ultZona && t.ultZona !== 'Entrada') this.ruta(t.ultZona, 'Salida'); else if (t.ultZona) this.ruta('Entrada', 'Salida'); if (t.filaSeg >= 60 && !t.pago) H.sinAtender++; t.ultZona = null; }
    }
    Object.assign(t, { box: c, c: q, p, ms }); t.vistos++;
  }
  ruta(a, b) { const k = a + ' → ' + b; this.dia.pasos[k] = (this.dia.pasos[k] || 0) + 1; }
  visita(t, z, e, ms) {
    if (e.listo || e.seg < (z.tipo === 'fila' ? this.minFila : z.tipo === 'caja' ? this.minCaja : this.minVisita)) return;
    e.listo = true; e.h = this.hora(ms); const H = e.h;
    (H.z[z.id] ||= { vis: 0, seg: 0 }).vis++;
    if (z.tipo === 'caja') t.pago = true;
    if (t.ultZona && t.ultZona !== z.nombre) this.ruta(t.ultZona, z.nombre); t.ultZona = z.nombre;
  }
  salir(t, z, ms) {
    const e = t.en[z.id]; delete t.en[z.id]; if (!e?.listo) return; const H = this.hora(ms);
    (H.z[z.id] ||= { vis: 0, seg: 0 }).seg += e.seg;
    if (z.tipo === 'fila') { H.esperas++; H.esperaSeg += e.seg; t.filaSeg += e.seg; }
    if (z.tipo === 'caja') { const c = this.caja(H, z.num || 1); c.serv++; c.servSeg += e.seg; }
  }
  cerrar(t) { for (const z of this.zonas) if (t.en[z.id]) this.salir(t, z, t.ms); }
  fin() { this.t.forEach(t => this.cerrar(t)); this.t = []; }
}

// ── resúmenes ──
export function sumar(dia, zonas, hs = Object.keys(dia.h)) {
  const r = { ...horaVacia() }; r.z = {}; r.c = {};
  for (const h of hs) { const x = dia.h[h]; if (!x) continue; for (const k of ['seg', 'ent', 'sal', 'persSeg', 'filaSeg', 'esperas', 'esperaSeg', 'sinAtender', 'solaSeg']) r[k] += x[k]; r.filaMax = Math.max(r.filaMax, x.filaMax);
    for (const [k, v] of Object.entries(x.z)) { const o = (r.z[k] ||= { vis: 0, seg: 0 }); o.vis += v.vis; o.seg += v.seg; }
    for (const [k, v] of Object.entries(x.c)) { const o = (r.c[k] ||= { obs: 0, aten: 0, serv: 0, servSeg: 0 }); for (const q in o) o[q] += v[q]; } }
  return r;
}
// Compara los turnos planeados con lo que se vio, hora por hora.
export function lecturaHoraria(dia, turnos) {
  return Object.keys(dia.h).map(Number).sort((a, b) => a - b).map(h => {
    const x = dia.h[h], obs = Object.values(x.c), maxObs = Math.max(0, ...obs.map(c => c.obs));
    const plan = turnos.reduce((s, t) => { const n = (a, b) => Math.max(0, Math.min(h + 1, b) - Math.max(h, a)); return s + n(t.ini, t.fin) - (t.dIni != null && t.dFin != null ? n(Math.max(t.dIni, t.ini), Math.min(t.dFin, t.fin)) : 0); }, 0);
    const aten = maxObs ? obs.reduce((s, c) => s + c.aten, 0) / maxObs : null, espera = x.esperas ? x.esperaSeg / x.esperas : 0;
    const lee = x.seg < 300 ? ['', 'Pocos datos'] : x.solaSeg > 120 ? ['bad', 'Caja sola con fila'] : espera > 180 ? ['bad', 'Falta gente'] : aten != null && turnos.length && plan - aten > .4 ? ['w', 'Menos gente que la planeada'] : plan >= 2 && espera < 30 && x.ent < 8 ? ['w', 'Puede sobrar gente'] : ['ok', 'Bien'];
    return { h, ent: x.ent, espera, plan, aten, sola: x.solaSeg, lee };
  });
}
