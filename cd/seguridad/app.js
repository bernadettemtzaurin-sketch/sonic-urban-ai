// Digi-C: revisa el equipo de seguridad que exige cada área. Todo corre en el dispositivo.
import { $, esc, fecha, diaDe, diaTexto, uid, leer, guardar, base, toast, pestanas, descargar, csv, barras, instalable, marcar } from '../comun/util.js';
import { Fuente, despierta, ayudaCamara, bajar } from '../comun/fuente.js';
import { delEnlace } from '../comun/sello.js';
import { RFDetrPPE } from '../../planta/rfdetr.js';
import { casco } from '../comun/epp.js';
import { YoloPPE } from '../../epp/yoloppe.js';
import { EQUIPO, EXTRA, extras, Seguidor } from './reglas.js';

const ORT = window.ort;
if (ORT) ORT.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const db = base('cd-seguridad', 'incidencias'), K = 'cd-seg-';
let areas = leer(K + 'areas', [
  { id: 'linea', nombre: 'Línea de producción', exige: ['casco', 'chaleco', 'lentes'] },
  { id: 'almacen', nombre: 'Almacén', exige: ['casco', 'chaleco'] },
  { id: 'anden', nombre: 'Andén de carga', exige: ['casco', 'chaleco', 'guantes'] }]);
let areaId = leer(K + 'area', 'almacen'), cfg = leer(K + 'cfg', { supNombre: '', supTel: '', sonido: true }), incs = [];
// El panel de Compu Digital manda un enlace por planta, con su nombre y lo que exige cada área
const inv = delEnlace('planta');
if (inv?.n && Array.isArray(inv.a)) {
  const nuevas = inv.a.slice(0, 20).map((a, i) => ({ id: 'p' + i, nombre: String(a.n || 'Área').slice(0, 60), exige: Object.keys(EQUIPO).filter(k => (a.e || []).includes(k)) }));
  if (nuevas.length && (!cfg.planta || cfg.planta === inv.n || confirm(`Esta app está configurada para ${cfg.planta}. ¿Cambiarla a ${inv.n}?`))) { cfg.planta = String(inv.n).slice(0, 80); areas = nuevas; if (!areas.some(a => a.id === areaId)) areaId = areas[0].id; guardar(K + 'cfg', cfg); guardar(K + 'areas', areas); guardar(K + 'area', areaId); }
  history.replaceState(null, '', location.pathname);
}
const area = () => areas.find(a => a.id === areaId) || areas[0];

// ── modelos ──
let mBase, mExtra;
const cargar = (tipo) => {
  if (!ORT) return Promise.reject(new Error('No se pudo descargar el motor de análisis. Revisa la señal y vuelve a abrir la app.'));
  const M = '../../planta/modelos/';
  if (tipo === 'extra') return mExtra ||= (async () => { const m = new YoloPPE(ORT, '../../epp/modelos/epp-yolov8m.onnx'); await m.load(); return m; })().catch(e => { mExtra = null; throw e; });
  return mBase ||= (async () => { const m = new RFDetrPPE(ORT, M + 'epp-rfdetr-small.onnx', M + 'casco-clasificador.onnx'); await m.load(); return m; })().catch(e => { mBase = null; throw e; });
};
const necesita = () => area().exige.some(k => EXTRA.includes(k));

// ── análisis ──
const fu = new Fuente($('video'), $('foto')), capa = $('capa'), g = capa.getContext('2d'), cuadro = document.createElement('canvas');
let sigue = new Seguidor(), vivos = [], cabezas = [], corrida = 0, demo = false, lado = 'environment';
const estado = t => { $('estado').textContent = t || ''; };
const msg = t => { $('msg').textContent = t || ''; };

async function analizar(ms, foto) {
  const [w, h] = fu.tam; if (!w) return; const a = area(), mia = corrida;
  cuadro.width = w; cuadro.height = h; cuadro.getContext('2d').drawImage(fu.el, 0, 0, w, h);
  const t0 = performance.now(), m = await cargar('base'), r = await m.detect(cuadro, w, h);
  let gente = r.workers.map(p => ({ box: p.box, conf: p.conf, casco: casco(p), chaleco: p.vest }));
  if (a.exige.some(k => EXTRA.includes(k)) && gente.length) { const x = extras(gente, await (await cargar('extra')).detect(cuadro, w, h)); gente = gente.map((p, i) => ({ ...p, ...x[i] })); }
  if (mia !== corrida) return; // se detuvo mientras analizaba
  cabezas = r.parts.filter(p => p.label !== 'chaleco').map(p => p.box);
  const s = sigue.paso(gente, a.exige, ms, foto); vivos = s.vivos;
  if (!demo) s.cambios.forEach(c => contar(ms, a, c)); pintar(); if (!demo) for (const p of s.nuevas) await incidencia(p, ms, a, w, h);
  return performance.now() - t0;
}
function contar(ms, a, { de, a: va }) {
  const k = K + 'dia-' + diaDe(ms), d = leer(k, {}), h = new Date(ms).getHours(), x = ((d[a.id] ||= { nombre: a.nombre, h: {} }).h[h] ||= { ok: 0, mal: 0 });
  if (de) x[de] = Math.max(0, x[de] - 1); x[va]++; guardar(k, d);
}
function pintar() {
  const [w, h] = fu.tam; $('stage').classList.toggle('vacio', !fu.tipo);
  if (w) { $('stage').style.aspectRatio = `${w}/${Math.max(h, w * .5)}`; capa.width = w; capa.height = h; }
  g.clearRect(0, 0, capa.width, capa.height); const fs = Math.max(13, w / 46), lw = Math.max(2, w / 300); g.font = `700 ${fs}px Montserrat,sans-serif`;
  for (const p of vivos) {
    const [x1, y1, x2, y2] = p.box, c = { ok: '#187A49', mal: '#C1121F', duda: '#5A667A' }[p.s];
    g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(p.s === 'duda' ? [lw * 4, lw * 3] : []); g.strokeRect(x1, y1, x2 - x1, y2 - y1);
    const t = p.s === 'mal' ? `${p.id} Sin ${p.falta.join(', ')}` : p.s === 'ok' ? `${p.id} Completo` : `${p.id} ?`, tw = g.measureText(t).width + 12, X = Math.max(0, Math.min(x1, w - tw)), Y = Math.max(0, y1 - fs - 10);
    g.fillStyle = c; g.fillRect(X, Y, tw, fs + 10); g.fillStyle = '#fff'; g.fillText(t, X + 6, Y + fs + 2);
  }
  const n = s => vivos.filter(p => p.s === s).length, m = n('mal'), d = n('duda'), T = vivos.length, v = $('veredicto'); v.hidden = !T; v.className = 'veredicto ' + (m ? 'mal' : d ? 'duda' : 'ok');
  v.innerHTML = `<b>${m ? (m === T && T === 1 ? 'Le falta equipo' : `A ${m} de ${T} le${m > 1 ? 's' : ''} falta equipo`) : d ? 'No se distingue bien' : T === 1 ? 'Equipo completo' : `${T} con equipo completo`}</b><span>${m && d ? `En ${d} más no se distingue.` : d && !m ? 'Acércate o mejora la luz.' : area().nombre.replace(/[<&]/g, '')}</span>`;
  $('personas').innerHTML = vivos.map(p => `<div class="per"><b>Persona ${p.id}</b>${area().exige.map(k => `<span class="pill ${p[k] === 'on' ? 'ok' : p[k] === 'off' ? 'bad' : ''}">${p[k] === 'on' ? '✓' : p[k] === 'off' ? '✗' : '?'} ${EQUIPO[k]}</span>`).join('')}</div>`).join('');
}
function nueva() { corrida++; demo = false; $('ayuda').hidden = $('bOtra').hidden = $('baja').hidden = true; vivos = []; cabezas = []; sigue = new Seguidor(); $('aviso').hidden = true; pintar(); return corrida; }
function detener() { nueva(); fu.parar(); pintar(); $('bParar').hidden = $('bGira').hidden = true; $('wCam').hidden = true; msg(''); estado(''); despierta(false); }
const andando = () => { $('bParar').hidden = false; };
async function preparar() {
  const M = '../../planta/modelos/', yo = corrida; estado('Preparando la detección…');
  await bajar([M + 'epp-rfdetr-small.onnx', M + 'casco-clasificador.onnx', ...(necesita() ? ['../../epp/modelos/epp-yolov8m.onnx'] : [])], p => { if (yo !== corrida) return; $('baja').hidden = false; $('baja').firstChild.style.width = p + '%'; estado(`Descargando la detección, ${p}%. Solo pasa la primera vez.`); });
  if (yo === corrida) { $('baja').hidden = true; estado('Preparando la detección…'); } await cargar('base'); if (necesita()) await cargar('extra'); estado(''); }

async function camara(id) {
  const yo = nueva(); msg('Abriendo cámara…');
  $('stage').classList.remove('vacio'); $('bParar').hidden = false;
  try {
    await fu.camara(id, lado); if (yo !== corrida) return; msg(''); andando(); despierta(true); pintar();
    const cs = await fu.lista(); $('bGira').hidden = cs.length < 2; $('wCam').hidden = cs.length < 3; $('cual').innerHTML = cs.map((c, i) => `<option value="${esc(c.deviceId)}" ${c.deviceId === fu.s?.getVideoTracks()[0]?.getSettings().deviceId ? 'selected' : ''}>${esc(c.label || 'Cámara ' + (i + 1))}</option>`).join('');
  } catch (e) { if (yo === corrida) { detener(); ayudaCamara($('ayuda'), e, () => camara(id)); } return; }
  vigilar(yo);
}
// Si falla la detección, la cámara se queda abierta y se puede reintentar
async function vigilar(yo) {
  try {
    await preparar();
    while (yo === corrida) { const t = await analizar(Date.now()); if (yo !== corrida) break; estado(`En vivo. Cada revisión tarda ${((t || 0) / 1000).toFixed(1)} s.`); await new Promise(r => setTimeout(r, Math.min(1500, Math.max(200, (t || 500) * .4)))); }
  } catch (e) { if (yo === corrida) { $('baja').hidden = true; estado('La cámara está abierta, pero no se pudo preparar la detección. ' + (navigator.onLine ? e.message : 'No hay señal.')); $('bOtra').hidden = false; } }
}
$('bCam').onclick = () => camara(); $('cual').onchange = () => camara($('cual').value); $('bParar').onclick = detener; $('bOtra').onclick = () => { $('bOtra').hidden = true; vigilar(corrida); };
$('bGira').onclick = () => { lado = lado === 'environment' ? 'user' : 'environment'; camara(); };
document.querySelectorAll('[data-ej]').forEach(b => { b.onclick = async () => revisarFoto(await (await fetch(`ejemplos/${b.dataset.ej}.jpg`)).blob(), true); });
$('bFoto').onclick = () => $('inFoto').click(); $('bVideo').onclick = () => $('inVideo').click();
$('inFoto').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) revisarFoto(f); };
async function revisarFoto(f, ej) {
  detener(); const yo = nueva(); demo = !!ej; scrollTo({ top: 0, behavior: 'smooth' });
  try { await fu.foto(f); msg(''); pintar(); $('bParar').hidden = false; await preparar(); if (yo !== corrida) return; estado('Revisando…'); const t = await analizar(Date.now(), true); if (yo === corrida) estado(vivos.length ? `Revisado en ${(t / 1000).toFixed(1)} s.` : 'No se ve a ninguna persona en la foto.'); }
  catch (err) { if (yo === corrida) { $('baja').hidden = true; estado(err.message); } }
}
$('inVideo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; detener(); const yo = nueva();
  try {
    await fu.grabacion(f); msg(''); andando(); pintar(); await preparar(); despierta(true);
    const ini = Date.now(); // la hora real de la grabación no se conoce aquí: queda como hora de revisión
    for (let s = 0; s < fu.duracion && yo === corrida; s += 1) { await fu.ir(s); await analizar(ini + s * 1000); if (yo === corrida) estado(`Grabación: ${Math.round(s)} de ${Math.round(fu.duracion)} s revisados.`); }
    if (yo === corrida) { corrida++; estado('Grabación revisada. Las faltas quedaron en Incidencias.'); despierta(false); }
  } catch (err) { if (yo === corrida) { detener(); estado(err.message); } }
};

// ── incidencias ──
// La foto de evidencia lleva todas las caras cubiertas antes de guardarse.
function evidencia(p, ms, a, w, h) {
  const k = Math.min(1, 900 / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d'), t = document.createElement('canvas'), tx = t.getContext('2d');
  c.width = Math.round(w * k); c.height = Math.round(h * k); x.drawImage(cuadro, 0, 0, c.width, c.height);
  const supuestas = vivos.map(({ box: [x1, y1, x2, y2] }) => { const s = Math.min((x2 - x1) * .75, (y2 - y1) * .24), cx = (x1 + x2) / 2; return [cx - s / 2, y1, cx + s / 2, y1 + s]; });
  for (const [x1, y1, x2, y2] of cabezas.concat(supuestas)) {
    const pad = (x2 - x1) * .2, X = Math.max(0, (x1 - pad) * k), Y = Math.max(0, (y1 - pad) * k), W = Math.min(c.width - X, (x2 - x1 + 2 * pad) * k), H = Math.min(c.height - Y, (y2 - y1 + 2 * pad) * k); if (W < 2 || H < 2) continue;
    t.width = Math.max(2, Math.min(7, Math.round(W / 9))); t.height = Math.max(2, Math.min(7, Math.round(H / 9))); tx.drawImage(c, X, Y, W, H, 0, 0, t.width, t.height); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, X, Y, W, H); x.imageSmoothingEnabled = true;
  }
  const [x1, y1, x2, y2] = p.box.map(v => v * k), fs = Math.max(13, c.width / 48); x.strokeStyle = '#C1121F'; x.lineWidth = Math.max(3, c.width / 220); x.strokeRect(x1, y1, x2 - x1, y2 - y1);
  x.font = `600 ${fs}px sans-serif`; const s = `${fecha(ms)} · ${a.nombre}`; x.fillStyle = 'rgba(13,21,38,.8)'; x.fillRect(0, c.height - fs - 12, x.measureText(s).width + 16, fs + 12); x.fillStyle = '#fff'; x.fillText(s, 8, c.height - 9);
  return c.toDataURL('image/jpeg', .75);
}
async function incidencia(p, ms, a, w, h) {
  const v = { id: uid(), ms, areaId: a.id, area: a.nombre, falta: p.falta, foto: evidencia(p, ms, a, w, h), estado: 'abierta', accion: '', nota: '' };
  incs.unshift(v); try { await db.poner(v); } catch { toast('No se pudo guardar la incidencia: revisa el espacio del teléfono.'); }
  $('aviso').innerHTML = `<a class="btn pri grow" target="_blank" rel="noopener" href="${wa(v)}">Avisar por WhatsApp</a>`; $('aviso').hidden = false;
  if (cfg.sonido) pitar(); cuantas();
}
const wa = v => `https://wa.me/${(cfg.supTel || '').replace(/\D/g, '')}?text=${encodeURIComponent(`${cfg.planta || 'Digi-C'}: en ${v.area} hay una persona sin ${v.falta.join(' y ')}. ${fecha(v.ms)}.${cfg.supNombre ? ' Para: ' + cfg.supNombre : ''}`)}`;
let au; function pitar() { try { au ||= new AudioContext(); const o = au.createOscillator(), v = au.createGain(); v.gain.value = .08; o.frequency.value = 880; o.connect(v).connect(au.destination); o.start(); o.stop(au.currentTime + .3); navigator.vibrate?.([200, 100, 200]); } catch { /* sin sonido */ } }
const cuantas = () => { const n = incs.filter(i => i.estado === 'abierta').length; marcar('incidencias', n); };
const ACC = ['Se puso el equipo', 'Salió del área', 'Se le entregó equipo', 'Otra acción'];
function verIncs() {
  const l = incs.filter(i => $('filtro').value === 'todas' || i.estado === 'abierta'); cuantas();
  $('lista').innerHTML = l.length ? l.map(i => `<article class="inc"><button class="im" data-ver="${i.id}" aria-label="Ver foto"><img src="${i.foto}" alt=""></button><div><b>Falta ${esc(i.falta.join(' y '))}</b><span class="help">${esc(i.area)} · ${fecha(i.ms)}</span>
   ${i.estado === 'abierta' ? `<select data-acc="${i.id}" aria-label="Qué se hizo"><option value="">¿Qué se hizo?</option>${ACC.map(a => `<option>${a}</option>`).join('')}<option value="falsa">Fue un error de la cámara</option></select>` : `<span><span class="pill ${i.estado === 'falsa' ? 'w' : 'ok'}">${i.estado === 'falsa' ? 'Error de detección' : 'Atendida'}</span></span><span class="help">${esc(i.accion)}</span><button class="btn link" data-abrir="${i.id}">Volver a abrir</button>`}</div></article>`).join('')
    : `<p class="card help">${incs.length ? 'No hay incidencias por atender.' : 'Todavía no hay incidencias. Cuando a alguien le falte equipo, aquí queda la foto, la hora y lo que se hizo.'}</p>`;
  const de = id => incs.find(i => i.id === id);
  document.querySelectorAll('[data-acc]').forEach(s => { s.onchange = async () => { const i = de(s.dataset.acc); if (!s.value) return; i.estado = s.value === 'falsa' ? 'falsa' : 'atendida'; i.accion = s.value === 'falsa' ? '' : s.value; i.cerrada = Date.now(); await db.poner(i); verIncs(); toast(i.estado === 'falsa' ? 'Marcada como error. No baja el cumplimiento.' : 'Incidencia atendida'); }; });
  document.querySelectorAll('[data-abrir]').forEach(b => { b.onclick = async () => { const i = de(b.dataset.abrir); Object.assign(i, { estado: 'abierta', accion: '', cerrada: null }); await db.poner(i); verIncs(); }; });
  document.querySelectorAll('[data-ver]').forEach(b => { b.onclick = () => { const i = de(b.dataset.ver); $('modal').innerHTML = `<div role="dialog" aria-label="Foto de la incidencia"><img src="${i.foto}" alt="Incidencia"><p><b>Falta ${esc(i.falta.join(' y '))}</b> · ${esc(i.area)} · ${fecha(i.ms)}</p><div class="row"><a class="btn" target="_blank" rel="noopener" href="${wa(i)}">Avisar por WhatsApp</a><button class="btn pri" id="cerrar">Cerrar</button></div></div>`; $('modal').hidden = false; $('cerrar').onclick = () => { $('modal').hidden = true; }; $('cerrar').focus(); }; });
}
$('filtro').onchange = verIncs; $('modal').onclick = e => { if (e.target === $('modal')) $('modal').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') $('modal').hidden = true; });

// ── reporte ──
function resumen(dia) {
  const d = leer(K + 'dia-' + dia, {}), del = incs.filter(i => diaDe(i.ms) === dia), falsas = i => i.estado === 'falsa', horas = {};
  const filas = Object.entries(d).map(([id, a]) => {
    let ok = 0, mal = 0; for (const [h, x] of Object.entries(a.h)) { ok += x.ok; mal += x.mal; }
    const err = Math.min(mal, del.filter(i => i.areaId === id && falsas(i)).length); return { id, nombre: areas.find(z => z.id === id)?.nombre || a.nombre, ok: ok + err, mal: mal - err };
  });
  del.filter(i => !falsas(i)).forEach(i => { const h = new Date(i.ms).getHours(); horas[h] = (horas[h] || 0) + 1; });
  const ok = filas.reduce((s, f) => s + f.ok, 0), mal = filas.reduce((s, f) => s + f.mal, 0); return { filas, del, horas, ok, mal, tot: ok + mal };
}
const pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'Sin datos');
function reporte() {
  const dia = $('dia').value || diaDe(), r = resumen(dia), rev = r.del.filter(i => i.estado !== 'abierta'), err = r.del.filter(i => i.estado === 'falsa').length, reales = r.del.filter(i => i.estado !== 'falsa');
  const hs = Object.keys(r.horas).map(Number), a = Math.min(6, ...hs), b = Math.max(18, ...hs);
  $('rep').innerHTML = `<div>${cfg.logo ? `<img class="plogo" src="${cfg.logo}" alt="">` : ''}<h2>${cfg.planta ? esc(cfg.planta) + '. ' : ''}Equipo de seguridad, ${diaTexto(dia)}</h2><p class="help">Revisiones hechas con cámara. Una persona que sale y vuelve a entrar puede contarse otra vez.</p></div>
  <div class="kpis"><div class="kpi"><span>Cumplimiento</span><b>${pc(r.ok, r.tot)}</b><small>${r.ok} de ${r.tot} revisiones</small></div><div class="kpi"><span>Incidencias</span><b>${reales.length}</b><small>${r.del.filter(i => i.estado === 'abierta').length} por atender</small></div><div class="kpi"><span>Errores de la cámara</span><b>${err}</b><small>de ${rev.length} ya revisadas</small></div></div>
  ${r.filas.length ? `<div class="card"><h2>Por área</h2><div class="scroll"><table><thead><tr><th>Área</th><th class="num">Revisiones</th><th class="num">Con equipo</th><th class="num">Cumplimiento</th></tr></thead><tbody>${r.filas.map(f => `<tr><td>${esc(f.nombre)}</td><td class="num">${f.ok + f.mal}</td><td class="num">${f.ok}</td><td class="num"><b>${pc(f.ok, f.ok + f.mal)}</b></td></tr>`).join('')}</tbody></table></div></div>` : '<p class="card help">No hay revisiones guardadas de este día.</p>'}
  ${reales.length ? `<div class="card"><h2>Incidencias por hora</h2><div id="gh"></div></div><div class="card"><h2>Evidencia</h2><div class="fotos">${reales.map(i => `<figure><img src="${i.foto}" alt=""><figcaption><b>Falta ${esc(i.falta.join(' y '))}</b><br>${esc(i.area)} · ${fecha(i.ms)}<br>${i.estado === 'abierta' ? 'Por atender' : esc(i.accion)}</figcaption></figure>`).join('')}</div></div>` : ''}`;
  if (reales.length) barras($('gh'), Array.from({ length: b - a + 1 }, (_, k) => ({ x: `${a + k}:00`, c: a + k, v: r.horas[a + k] || 0 })), { nombre: 'incidencias' });
}
$('dia').onchange = reporte; $('bPdf').onclick = () => print();
$('bCsv').onclick = () => { const dia = $('dia').value; descargar(`seguridad-${dia}.csv`, csv([['fecha', 'area', 'falta', 'estado', 'accion', 'atendida']].concat(incs.filter(i => diaDe(i.ms) === dia).map(i => [new Date(i.ms).toLocaleString('sv-SE'), i.area, i.falta.join(' y '), i.estado === 'falsa' ? 'error de detección' : i.estado, i.accion, i.cerrada ? new Date(i.cerrada).toLocaleString('sv-SE') : ''])))); };

// ── ajustes ──
function verAreas() {
  if (!areas.some(a => a.id === areaId)) areaId = areas[0].id;
  $('area').innerHTML = areas.map(a => `<option value="${a.id}" ${a.id === areaId ? 'selected' : ''}>${esc(a.nombre)}</option>`).join('');
  $('exige').innerHTML = area().exige.length ? area().exige.map(k => `<span class="pill">${EQUIPO[k]}</span>`).join('') : '<span class="note w">Esta área no exige equipo. Elígelo en Ajustes.</span>';
  $('areas').innerHTML = areas.map((a, i) => `<div class="areaf"><input data-an="${i}" value="${esc(a.nombre)}" aria-label="Nombre del área"><div class="eq">${Object.entries(EQUIPO).map(([k, n]) => `<label class="chk"><input type="checkbox" data-ae="${i}:${k}" ${a.exige.includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div>${areas.length > 1 ? `<div><button class="btn link" data-aq="${i}">Quitar área</button></div>` : ''}</div>`).join('');
  const g2 = () => { guardar(K + 'areas', areas); verAreas(); };
  document.querySelectorAll('[data-an]').forEach(x => { x.onchange = () => { areas[x.dataset.an].nombre = x.value.trim() || 'Área'; g2(); }; });
  document.querySelectorAll('[data-ae]').forEach(x => { x.onchange = () => { const [i, k] = x.dataset.ae.split(':'), s = new Set(areas[i].exige); x.checked ? s.add(k) : s.delete(k); areas[i].exige = Object.keys(EQUIPO).filter(q => s.has(q)); g2(); }; });
  document.querySelectorAll('[data-aq]').forEach(x => { x.onclick = () => { if (confirm('¿Quitar esta área? Sus incidencias se conservan.')) { areas.splice(+x.dataset.aq, 1); g2(); } }; });
}
$('nuevaArea').onclick = () => { areas.push({ id: uid(), nombre: 'Área nueva', exige: ['casco', 'chaleco'] }); guardar(K + 'areas', areas); verAreas(); };
$('area').onchange = () => { areaId = $('area').value; guardar(K + 'area', areaId); sigue = new Seguidor(); vivos = []; verAreas(); pintar(); if (fu.tipo === 'foto') { estado('Revisando…'); analizar(Date.now(), true).then(() => estado('')).catch(e => estado(e.message)); } else if (necesita() && fu.tipo) cargar('extra').catch(e => estado(e.message)); };
for (const k of ['supNombre', 'supTel']) { $(k).value = cfg[k]; $(k).oninput = () => { cfg[k] = $(k).value.trim(); guardar(K + 'cfg', cfg); }; }
const verPlanta = () => { $('planta').textContent = cfg.planta || 'Equipo de seguridad'; $('pLogo').hidden = $('xLogo').hidden = !cfg.logo; if (cfg.logo) $('pLogo').src = cfg.logo; }; $('pNombre').value = cfg.planta || ''; verPlanta();
$('pNombre').oninput = () => { cfg.planta = $('pNombre').value.trim(); guardar(K + 'cfg', cfg); verPlanta(); }; $('bLogo').onclick = () => $('inLogo').click(); $('xLogo').onclick = () => { delete cfg.logo; guardar(K + 'cfg', cfg); verPlanta(); };
$('inLogo').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const im = new Image(); im.src = URL.createObjectURL(f); try { await im.decode(); } catch { return toast('No se pudo abrir el logo. Usa PNG o JPG.'); } const k = Math.min(1, 400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cfg.logo = c.toDataURL('image/png'); guardar(K + 'cfg', cfg); verPlanta(); };
$('sonido').checked = cfg.sonido; $('sonido').onchange = () => { cfg.sonido = $('sonido').checked; guardar(K + 'cfg', cfg); };
$('borrar').onclick = async () => { if (!confirm('¿Borrar todas las incidencias y los conteos de este dispositivo? No se puede deshacer.')) return; await db.vaciar(); Object.keys(localStorage).filter(k => k.startsWith(K + 'dia-')).forEach(k => localStorage.removeItem(k)); incs = []; cuantas(); toast('Listo, se borró todo.'); };

$('dia').value = diaDe();
pestanas(k => { if (k === 'incidencias') verIncs(); if (k === 'reporte') reporte(); });
verAreas(); instalable($('instalar'));
db.todos().then(l => { incs = l.sort((a, b) => b.ms - a.ms); cuantas(); });
