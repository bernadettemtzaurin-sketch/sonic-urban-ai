// Tienda simulada: personas inventadas que caminan por un plano. Sirve para enseñar la app sin cámara
// y para comprobar que el motor cuenta bien, porque aquí sí se sabe la respuesta correcta.
export const ZONAS_SIM = [
  { id: 'p', tipo: 'puerta', nombre: 'Puerta', a: [.40, .90], b: [.60, .90], inv: true },
  { id: 'k', tipo: 'zona', nombre: 'Kits de cámaras', r: [.04, .30, .26, .62] },
  { id: 'a', tipo: 'zona', nombre: 'Accesorios', r: [.04, .66, .30, .86] },
  { id: 'r', tipo: 'zona', nombre: 'Redes', r: [.36, .26, .56, .50] },
  { id: 'f', tipo: 'fila', nombre: 'Fila', r: [.70, .46, .92, .86] },
  { id: 'c1', tipo: 'caja', nombre: 'Caja 1', num: 1, r: [.80, .33, .92, .455] },
  { id: 'c2', tipo: 'caja', nombre: 'Caja 2', num: 2, r: [.66, .33, .78, .455] },
  { id: 'e1', tipo: 'puesto', nombre: 'Puesto 1', num: 1, r: [.80, .10, .94, .26] },
  { id: 'e2', tipo: 'puesto', nombre: 'Puesto 2', num: 2, r: [.64, .10, .78, .26] }];
export const TURNOS_SIM = [{ id: 't1', num: 1, nombre: 'Mañana', ini: 9, fin: 14, dIni: null, dFin: null }, { id: 't2', num: 1, nombre: 'Tarde', ini: 14, fin: 19, dIni: null, dFin: null }, { id: 't3', num: 2, nombre: 'Refuerzo', ini: 16, fin: 18, dIni: null, dFin: null }];
const FLUJO = { 9: 6, 10: 9, 11: 11, 12: 16, 13: 13, 14: 9, 15: 11, 16: 20, 17: 17, 18: 10 };
const LUG = { k: [.15, .48], a: [.17, .78], r: [.46, .40] }, W = .035, ALTO = .11;
const azar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Tienda {
  constructor(semilla = 7, base = new Date()) {
    this.r = azar(semilla); const d = new Date(base); d.setHours(9, 0, 0, 0); this.ms = +d; this.ini = +d; d.setHours(19); this.fin = +d;
    this.g = []; this.fila = []; this.real = { ent: 0, sal: 0, pagos: 0, esperaSeg: 0, esperas: 0, sinAtender: 0 }; this.prox = 20;
  }
  // La caja 1 se queda sola de 12:10 a 12:40: es el problema que la app debe descubrir.
  empleado(n) { const h = (this.ms - new Date(this.ms).setHours(0, 0, 0, 0)) / 3600000; return n === 1 ? h >= 9 && h < 19 && !(h >= 12.17 && h < 12.67) : h >= 16 && h < 18; }
  paso(dt = .5) {
    this.ms += dt * 1000; const R = this.r, h = new Date(this.ms).getHours();
    if ((this.prox -= dt) <= 0 && this.ms < this.fin - 1200000) { this.prox = -Math.log(1 - R()) * 3600 / (FLUJO[h] || 6); this.prox = Math.max(4, this.prox); const pl = Object.keys(LUG).filter(k => R() < { k: .66, a: .42, r: .24 }[k]); this.g.push({ x: .46 + R() * .08, y: 1.02, plan: [['ir', [.5, .84]], ...pl.flatMap(k => [['ir', [LUG[k][0] + (R() - .5) * .09, LUG[k][1] + (R() - .5) * .08]], ['ver', 25 + R() * 150]]), ...(R() < .72 || !pl.length ? [['fila']] : []), ['fuera']], vel: .055 + R() * .03 }); }
    for (const p of this.g) {
      const y0 = p.y, [q, v] = p.plan[0] || ['fin'];
      const ir = (x, y) => { const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), m = p.vel * dt; if (d <= m) { p.x = x; p.y = y; return true; } p.x += dx / d * m; p.y += dy / d * m; return false; };
      if (q === 'ir') { if (ir(...v)) p.plan.shift(); }
      else if (q === 'ver') { p.plan[0][1] -= dt; p.x += (R() - .5) * .004; if (p.plan[0][1] <= 0) p.plan.shift(); }
      else if (q === 'fila') {
        if (!this.fila.includes(p)) { if (this.fila.length >= 7) { p.plan.shift(); continue; } this.fila.push(p); p.llega = null; p.pac = 200 + R() * 500; }
        const i = this.fila.indexOf(p), en = ir(.76 + (i % 2) * .09, .52 + Math.floor(i / 2) * .10); if (en && p.llega == null) p.llega = this.ms;
        const libre = [1, 2].find(n => this.empleado(n) && !this.g.some(z => z.caja === n || (z.sale === n && z.y < .45)));
        if (i === 0 && en && libre) { this.fila.shift(); this.real.esperas++; this.real.esperaSeg += (this.ms - p.llega) / 1000; p.caja = libre; p.plan[0] = ['pagar', 70 + R() * 130]; }
        else if (p.llega && (this.ms - p.llega) / 1000 > p.pac) { this.fila.splice(i, 1); this.real.sinAtender++; p.plan.shift(); }
      } else if (q === 'pagar') { if (ir(p.caja === 1 ? .86 : .72, .40)) { p.plan[0][1] -= dt; if (p.plan[0][1] <= 0) { this.real.pagos++; p.sale = p.caja; p.caja = null; p.plan.shift(); p.plan.unshift(...(p.sale === 1 ? [['ir', [.965, .40]], ['ir', [.965, .87]], ['ir', [.58, .86]]] : [['ir', [.61, .40]], ['ir', [.61, .80]]])); } } }
      else if (q === 'fuera') { if (p.y < .84 ? ir(.45 + p.vel, .85) : ir(p.x, 1.05)) { if (p.y > 1) p.plan = [['fin']]; } }
      if (y0 > .9 && p.y <= .9) this.real.ent++; if (y0 <= .9 && p.y > .9) this.real.sal++;
    }
    this.g = this.g.filter(p => p.plan[0]?.[0] !== 'fin');
  }
  cajas() { const c = (x, y) => [x - W / 2, y - ALTO, x + W / 2, y]; return [...this.g.map(p => c(p.x, p.y)), ...[1, 2].filter(n => this.empleado(n)).map(n => c(n === 1 ? .87 : .71, .235))]; }
}
