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
const IC = {
  revisar: '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><circle cx="12" cy="12" r="3.5"/>', camara: '<path d="M3 7l13-3 2 6-13 4zM8 13v5H3M18 8l3 1-1 3"/>', incidencias: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>', reporte: '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>', ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  hoy: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', flujo: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3.5 3.5 0 000-7H9a3 3 0 010-6h7"/>', horarios: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>', trabajos: '<path d="M4 7h16v13H4zM9 7V4h6v3M4 13h16"/>', nuevo: '<path d="M12 5v14M5 12h14"/>', verificar: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5"/>',
  tienda: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>', instaladores: '<path d="M14.5 5.500a4 4 0 00-5 5L4 16l4 4 5.5-5.500a4 4 0 005-5L16 12l-4-4z"/>', plantas: '<path d="M3 20V9l6 4V9l6 4V4h5v16zM7 17h2M13 17h2"/>' };
export function marcar(k, n) { const b = document.querySelector(`[data-tab=${k}]`); b.querySelector('em')?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<em aria-label="${n} por atender">${n}</em>`); }
export function pestanas(alCambiar) {
  const bs = [...document.querySelectorAll('[data-tab]')]; bs.forEach(b => { b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[b.dataset.tab] || ''}</svg><span>${b.textContent}</span>`; });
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
