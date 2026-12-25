// Piezas comunes: guardado en el teléfono, pestañas, avisos e instalación.
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fecha = d => new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
export const diaDe = (d = Date.now()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const diaTexto = k => new Date(k + 'T12:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const leer = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
export const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('No se pudo guardar: revisa el espacio del teléfono.'); } };

export function base(nombre, tabla) {
  const db = new Promise((ok, ko) => {
    const r = indexedDB.open(nombre, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(tabla, { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  const tx = async (modo, fn) => { const d = await db; return new Promise((ok, ko) => { const t = d.transaction(tabla, modo), r = fn(t.objectStore(tabla)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => ko(t.error); }); };
  return { poner: v => tx('readwrite', s => s.put(v)), todos: () => tx('readonly', s => s.getAll()), uno: id => tx('readonly', s => s.get(id)), quitar: id => tx('readwrite', s => s.delete(id)), vaciar: () => tx('readwrite', s => s.clear()) };
}

let tt;
export function toast(t) {
  let e = document.querySelector('.toast');
  if (!e) { e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); document.body.append(e); }
  e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3600);
}
export function pestanas(alCambiar) {
  const bs = [...document.querySelectorAll('[data-tab]')];
  const ir = k => { bs.forEach(b => b.setAttribute('aria-selected', b.dataset.tab === k)); document.querySelectorAll('[data-vista]').forEach(v => { v.hidden = v.dataset.vista !== k; }); scrollTo(0, 0); alCambiar?.(k); };
  bs.forEach(b => { b.onclick = () => ir(b.dataset.tab); });
  return ir;
}
export function descargar(nombre, texto, tipo = 'text/csv') {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([texto], { type: tipo })); a.href = u; a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
// CSV para Excel; el apóstrofo evita que un texto que empieza con = + - @ se ejecute como fórmula
export const csv = filas => '\ufeff' + filas.map(r => r.map(v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }).join(',')).join('\n');

export function barras(el, datos, { nombre, detalle }) { // datos: [{ x, v }]
  const mx = Math.max(1, ...datos.map(d => d.v)), top = datos.reduce((a, d, i) => (d.v > datos[a].v ? i : a), 0);
  el.innerHTML = `<div class="bars">${datos.map((d, i) => `<button data-i="${i}" title="${d.x}: ${d.v}" aria-label="${d.x}: ${d.v} ${nombre}"><i style="height:${d.v / mx * 100}%"></i>${i === top && d.v ? `<em style="bottom:${d.v / mx * 100}%">${d.v}</em>` : ''}</button>`).join('')}</div><div class="barx">${datos.map(d => `<span>${d.c ?? d.x}</span>`).join('')}</div>${detalle ? '<p class="note" style="margin-top:10px">Toca una barra para ver el detalle.</p>' : ''}`;
  if (detalle) el.querySelectorAll('button').forEach(b => { b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); el.querySelector('.note').innerHTML = detalle(datos[+b.dataset.i]); }; });
}

export function instalable(boton) {
  let ev;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; boton.hidden = false; });
  addEventListener('appinstalled', () => { boton.hidden = true; });
  boton.onclick = async () => { if (!ev) return; ev.prompt(); await ev.userChoice; ev = null; boton.hidden = true; };
  // En iPhone no existe ese aviso: se explica cómo hacerlo
  const ios = /iphone|ipad/i.test(navigator.userAgent), fija = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (ios && !fija) { boton.hidden = false; boton.onclick = () => toast('En Safari: Compartir → Agregar a inicio.'); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
