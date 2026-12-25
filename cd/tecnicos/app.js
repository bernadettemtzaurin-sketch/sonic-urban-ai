// CD Campo: documenta cada instalación y la revisa mientras se hace. Todo se guarda en el teléfono.
import { $, esc, fecha, uid, leer, guardar, base, toast, pestanas, descargar, instalable } from '../comun/util.js';
import { sha, sello, folio, revisarSello, delEnlace } from '../comun/sello.js';
import { casco } from '../comun/epp.js';
import { SERVICIOS, CALC, calcular, revisar, listo, medida, celda } from './servicios.js';

const db = base('cd-tecnicos', 'trabajos'), K = 'cd-tec-'; let J = null, abierto = 0, cola = Promise.resolve();
const guarda = () => { const v = J; cola = cola.then(() => db.poner(v)).catch(() => toast('No se guardó: libera espacio en el teléfono.')); return cola; };
const avance = j => { const r = j.pasos.map((d, i) => revisar(d, j.s[i])); return { n: r.filter(listo).length, t: r.length, mal: r.filter(x => x.s === 'mal').length }; };
const ir = pestanas(k => { if (k === 'trabajos') lista(); });
const mostrar = k => { ir(k); document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === (k === 'trabajo' || k === 'reporte' ? 'trabajos' : k))); };
document.querySelector('[data-ir]').onclick = () => mostrar('nuevo');

// ── trabajos ──
async function lista() {
  const l = (await db.todos()).sort((a, b) => b.ini - a.ini);
  $('lista').innerHTML = l.map(j => { const a = avance(j); return `<article class="tj"><div class="row top"><h2>${esc(j.cliente)}</h2><span class="pill ${j.fin ? 'ok' : a.mal ? 'bad' : ''}">${j.fin ? 'Entregado' : a.mal ? a.mal + ' por corregir' : 'En curso'}</span></div><p class="help">${esc(j.nombre)}${j.orden ? ' · ' + esc(j.orden) : ''} · ${esc(j.tec)} · ${fecha(j.ini)}${j.ejemplo ? ' · <b>Ejemplo</b>' : ''}</p><div class="barra"><i style="width:${a.n / a.t * 100}%"></i></div><div class="row top"><span class="help">${a.n} de ${a.t} pasos listos</span><div class="row"><button class="btn link" data-q="${j.id}">Borrar</button><button class="btn sm pri" data-a="${j.id}">${j.fin ? 'Ver reporte' : 'Continuar'}</button></div></div></article>`; }).join('')
    || `<div class="card"><h2>Documenta tu primera instalación</h2><p class="help">Cada paso pide la foto, las mediciones y los puntos que demuestran que el trabajo quedó bien. Al final sale el reporte firmado por el cliente.</p><div class="row"><button class="btn" id="ej">Ver un ejemplo lleno</button></div></div>`;
  if ($('ej')) $('ej').onclick = ejemplo;
  document.querySelectorAll('[data-a]').forEach(b => { b.onclick = async () => { J = await db.uno(b.dataset.a); if (J.fin) return reporte(); abierto = Math.max(0, J.pasos.findIndex((d, i) => !listo(revisar(d, J.s[i])))); mostrar('trabajo'); pintar(); }; });
  document.querySelectorAll('[data-q]').forEach(b => { b.onclick = async () => { if (confirm('¿Borrar este trabajo con todas sus fotos? No se puede deshacer.')) { await db.quitar(b.dataset.q); lista(); } }; });
}
$('nS').innerHTML = Object.entries(SERVICIOS).map(([k, s]) => `<option value="${k}">${esc(s.n)}</option>`).join('');
const desc = () => { const s = SERVICIOS[$('nS').value]; $('nD').textContent = `${s.d}. ${s.pasos.length} pasos.`; }; $('nS').onchange = desc; desc();
const pref = leer(K + 'pref', {}); $('nT').value = pref.tec || ''; $('nSup').value = pref.sup || ''; $('nTel').value = pref.tel || '';
const crear = (k, o) => ({ id: uid(), svc: k, nombre: SERVICIOS[k].n, ini: Date.now(), fin: null, pasos: structuredClone(SERVICIOS[k].pasos), s: SERVICIOS[k].pasos.map(() => ({ checks: {}, fotos: {}, med: {}, lim: {}, filas: [], nota: '' })), hall: [], recibe: '', firma: null, ...o });
$('fN').onsubmit = async e => {
  e.preventDefault(); const v = id => $(id).value.trim(); guardar(K + 'pref', { tec: v('nT'), sup: v('nSup'), tel: v('nTel') });
  J = crear($('nS').value, { cliente: v('nC'), orden: v('nO'), tec: v('nT'), sup: v('nSup'), tel: v('nTel'), area: v('nA') }); $('nC').value = $('nO').value = $('nA').value = ''; abierto = 0; await guarda(); navigator.storage?.persist?.(); mostrar('trabajo'); pintar();
};

// ── pasos ──
const freno = i => J.pasos.findIndex((d, k) => k < i && d.alto && !J.s[k].salto && !listo(revisar(d, J.s[k])));
const TXT = { ok: 'Listo', obs: 'Con observación', mal: 'Por corregir', curso: 'En curso', nuevo: '' };
function pintar() {
  const a = avance(J); let fase = '';
  $('job').innerHTML = `<div class="tj"><div class="row top"><h1>${esc(J.cliente)}</h1><button class="btn link" id="jv">Todos los trabajos</button></div><p class="help">${esc(J.nombre)}${J.orden ? ' · ' + esc(J.orden) : ''}${J.area ? ' · ' + esc(J.area) : ''}</p><div class="barra"><i style="width:${a.n / a.t * 100}%"></i></div><p class="help">${a.n} de ${a.t} pasos listos${a.mal ? `. <b>${a.mal} por corregir.</b>` : ''}</p></div>
  ${J.pasos.map((d, i) => { const r = revisar(d, J.s[i]), f = freno(i), h = d.f !== fase ? `<div class="fase">${esc(fase = d.f)}</div>` : ''; return `${h}<div class="paso ${r.s} ${f >= 0 ? 'cerrado' : ''}" data-p="${i}"><button data-ab="${i}" aria-expanded="${i === abierto}"><span class="n">${listo(r) ? '✓' : i + 1}</span><b>${esc(d.t)}</b><span class="help">${f >= 0 ? 'Espera el paso ' + (f + 1) : TXT[r.s]}</span></button>${i === abierto ? cuerpo(d, i, r, f) : ''}</div>`; }).join('')}
  <button class="btn" id="mas">Agregar un paso propio</button>
  <div class="card"><h2>Hallazgos y pendientes</h2><p class="help">Lo que encontraste mal y no es parte del trabajo, o lo que queda por hacer.</p>${J.hall.map((h, i) => `<div class="row top"><span>${esc(h.t)} <span class="pill ${h.ok ? 'ok' : 'w'}">${h.ok ? 'Resuelto' : 'Pendiente'}</span></span><button class="btn sm" data-h="${i}">${h.ok ? 'Reabrir' : 'Resuelto'}</button></div>`).join('')}<div class="row"><input id="hN" class="grow" style="width:auto" placeholder="Describe el hallazgo" aria-label="Hallazgo"><button class="btn" id="hA">Agregar</button></div></div>
  <div class="card"><h2>Entrega al cliente</h2><label class="f">Recibe: nombre y puesto<input id="recibe" value="${esc(J.recibe)}"></label><div><label class="f">Firma</label><canvas id="firma" width="900" height="300"></canvas></div><div class="row"><button class="btn" id="fB">Borrar firma</button><button class="btn pri grow" id="cerrar">Cerrar y generar reporte</button></div></div>`;
  enlazar();
}
function cuerpo(d, i, r, f) {
  const s = J.s[i]; if (f >= 0) return `<div class="cuerpo"><p class="note w">Primero termina «${esc(J.pasos[f].t)}». ${esc(J.pasos[f].alto)}</p></div>`;
  return `<div class="cuerpo"><p>${esc(d.how)}</p>${d.alto ? `<p class="note w"><b>Punto de revisión.</b> ${esc(d.alto)}</p>` : ''}
  <div class="fotos">${(d.fotos || []).map((n, k) => { const p = s.fotos[k]; return `<div class="ft ${p ? 'si' : ''}"><button data-f="${i}:${k}" aria-label="${p ? 'Ver' : 'Tomar'} foto: ${esc(n)}">${p ? `<img src="${p.d}" alt="">` : 'Tomar foto'}</button><b>${esc(n)}</b>${p?.cal?.length ? `<span class="pill w">${esc(p.cal.join(', '))}</span>` : ''}</div>`; }).join('')}</div>
  ${s.epp ? `<p class="note ${s.epp.ok === false ? 'bad' : s.epp.ok ? 'ok' : ''}">${esc(s.epp.t)}</p>` : ''}${s.ia ? `<p class="note ${s.ia.ok ? 'ok' : s.ia.ok === false ? 'w' : ''}">${esc(s.ia.t)}</p>` : ''}
  ${(d.epp || d.ai) && s.fotos[0] ? `<button class="btn sm" data-ia="${i}" style="justify-self:start">${d.epp ? 'Revisar casco y chaleco' : `Buscar ${esc(d.ai[0])} en la foto`}</button>` : ''}
  ${d.checks?.length ? `<div>${d.checks.map((c, k) => `<label class="chk"><input type="checkbox" data-c="${i}:${k}" ${s.checks[k] ? 'checked' : ''}>${esc(c)}</label>`).join('')}</div>` : ''}
  ${(d.med || []).map(m => { const e = medida(m, s).s, L = s.lim[m.k] || {}; return `<div class="med"><label class="f" for="m${i}${m.k}">${esc(m.l)}</label><div class="in"><input id="m${i}${m.k}" data-m="${i}:${m.k}" ${m.txt ? '' : `inputmode="${m.min < 0 ? 'text' : 'decimal'}"`} value="${esc(s.med[m.k])}"><span>${esc(m.u || '')}${e === 'mal' ? ' <span class="pill bad">Fuera</span>' : e === 'ok' && !m.txt && (m.max != null || m.min != null) ? ' <span class="pill ok">Bien</span>' : ''}</span></div>${['min', 'max'].filter(q => m[q] != null).map(q => `<div class="lim">${q === 'min' ? 'Mínimo' : 'Máximo'} <input data-l="${i}:${m.k}:${q}" inputmode="${m.min < 0 ? 'text' : 'decimal'}" value="${esc(L[q] ?? m[q])}" aria-label="Límite de ${esc(m.l)}"> ${esc(m.u)} · ${esc(m.src || '')}</div>`).join('')}</div>`; }).join('')}
  ${d.calc ? `<div class="med"><div class="g2">${CALC[d.calc].campos.map(([k, l]) => `<label class="f">${l}<input inputmode="decimal" data-k="${i}:${k}" value="${esc(s.calc?.[k] ?? CALC[d.calc].def[k] ?? '')}"></label>`).join('')}</div>${(x => (x ? `<p class="note ${x.ok ? 'ok' : 'bad'}">${esc(x.t)}</p>` : '<p class="help">Llena los datos para ver el resultado.</p>'))(calcular(d.calc, s.calc))}</div>` : ''}
  ${d.tabla ? `<div class="med"><h3>${esc(d.tabla.n)}</h3>${(s.filas.length ? s.filas : [{}]).map((q, n) => `<div class="fila ${d.tabla.cols.some(c => celda(c, q[c.k], s) === 'mal') ? 'mal' : ''}">${d.tabla.cols.map(c => `<label class="f">${esc(c.l)}${c.op ? `<select data-t="${i}:${n}:${c.k}"><option value=""></option>${c.op.map(o => `<option ${q[c.k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input data-t="${i}:${n}:${c.k}" ${c.num ? 'inputmode="decimal"' : ''} placeholder="${esc(c.ph || '')}" value="${esc(q[c.k])}">`}</label>`).join('')}${s.filas.length > 1 ? `<button class="btn link q" data-tq="${i}:${n}">Quitar</button>` : ''}</div>`).join('')}${d.tabla.cols.filter(c => c.max != null).map(c => `<div class="lim">Máximo por renglón <input inputmode="decimal" data-l="${i}:t_${c.k}:max" value="${esc(s.lim['t_' + c.k]?.max ?? c.max)}" aria-label="Límite"> ${esc(c.l)}${c.src ? ' · ' + esc(c.src) : ''}</div>`).join('')}<button class="btn sm" data-tn="${i}" style="justify-self:start">Agregar renglón</button></div>` : ''}
  <label class="f">Nota${r.mal.length ? ' (obligatoria: explica qué pasó y cómo queda)' : ''}<textarea data-n="${i}">${esc(s.nota)}</textarea></label>
  ${d.alto ? `<label class="f">Revisó<input data-rv="${i}" value="${esc(s.reviso)}" placeholder="Nombre del supervisor, si lo revisó"></label><div class="row"><button class="btn sm" data-ped="${i}" ${s.fotos[0] ? '' : 'disabled'}>Pedir revisión al supervisor</button></div>` : ''}
  ${r.mal.length ? `<div class="note bad"><b>Hay que corregir</b><br>${r.mal.map(esc).join('<br>')}</div>` : ''}${r.falta.length ? `<div class="note"><b>Falta</b><br>${r.falta.map(esc).join('<br>')}</div>` : ''}
  ${s.salto ? `<p class="note w">Se siguió sin completar: ${esc(s.salto)}</p>` : ''}
  <div class="row">${i < J.pasos.length - 1 ? `<button class="btn ${listo(r) ? 'pri' : ''} grow" data-sig="${i + 1}">Siguiente paso</button>` : ''}${d.alto && !listo(r) && !s.salto ? `<button class="btn link" data-sal="${i}">Seguir sin completar</button>` : ''}${d.propio ? `<button class="btn link" data-pq="${i}">Quitar paso</button>` : ''}</div></div>`;
}
function enlazar() {
  const q = (n, f) => document.querySelectorAll(`[data-${n}]`).forEach(e => f(e, e.dataset[n].split(':'))), cambio = () => { J.mod = Date.now(); guarda(); };
  // vuelve a dibujar sin perder el campo donde está el técnico
  const re = () => { cambio(); const a = document.activeElement, id = a && [...a.attributes].find(x => x.name.startsWith('data-')); setTimeout(() => { const b = document.activeElement, sel = b && b !== document.body && [...b.attributes].find(x => x.name.startsWith('data-')) || id; pintar(); if (sel) document.querySelector(`[${sel.name}="${CSS.escape(sel.value)}"]`)?.focus({ preventScroll: true }); }); };
  q('ab', (e, [i]) => { e.onclick = () => { abierto = abierto === +i ? -1 : +i; pintar(); }; });
  q('sig', (e, [i]) => { e.onclick = () => { abierto = +i; pintar(); document.querySelector(`[data-p="${i}"]`).scrollIntoView({ block: 'start' }); scrollBy(0, -80); }; });
  q('c', (e, [i, k]) => { e.onchange = () => { J.s[i].checks[k] = e.checked; re(); }; });
  q('m', (e, [i, k]) => { e.oninput = () => { J.s[i].med[k] = e.value; cambio(); }; e.onchange = re; });
  q('l', (e, [i, k, m]) => { e.onchange = () => { (J.s[i].lim[k] ||= {})[m] = e.value; re(); }; });
  q('k', (e, [i, k]) => { e.oninput = () => { (J.s[i].calc ||= {})[k] = e.value; cambio(); }; e.onchange = re; });
  q('t', (e, [i, n, k]) => { const p = () => { const F = J.s[i].filas; if (!F.length) F.push({}); F[n][k] = e.value; }; e.oninput = () => { p(); cambio(); }; e.onchange = () => { p(); re(); }; });
  q('tn', (e, [i]) => { e.onclick = () => { const F = J.s[i].filas; if (!F.length) F.push({}); F.push({}); re(); }; }); q('tq', (e, [i, n]) => { e.onclick = () => { J.s[i].filas.splice(+n, 1); re(); }; });
  q('n', (e, [i]) => { e.oninput = () => { J.s[i].nota = e.value; cambio(); }; e.onchange = re; }); q('rv', (e, [i]) => { e.oninput = () => { J.s[i].reviso = e.value; cambio(); }; });
  q('sal', (e, [i]) => { e.onclick = () => { const m = prompt('¿Por qué sigues sin completar este punto? Queda en el reporte.'); if (m?.trim()) { J.s[i].salto = m.trim(); re(); } }; });
  q('pq', (e, [i]) => { e.onclick = () => { if (confirm('¿Quitar este paso?')) { J.pasos.splice(+i, 1); J.s.splice(+i, 1); abierto = -1; re(); } }; });
  q('f', (e, [i, k]) => { e.onclick = () => (J.s[i].fotos[k] ? verFoto(+i, +k) : tomar(+i, +k)); }); q('ia', (e, [i]) => { e.onclick = () => (J.pasos[i].epp ? verEpp(+i) : buscar(+i)); }); q('ped', (e, [i]) => { e.onclick = () => pedir(+i); });
  q('h', (e, [i]) => { e.onclick = () => { J.hall[i].ok = !J.hall[i].ok; re(); }; });
  $('hA').onclick = () => { const t = $('hN').value.trim(); if (t) { J.hall.push({ t, ok: false, en: Date.now() }); re(); } }; $('jv').onclick = () => mostrar('trabajos');
  $('mas').onclick = () => { const t = prompt('¿Qué paso falta?'); if (t?.trim()) { J.pasos.splice(J.pasos.length - 1, 0, { f: 'Propio de este proyecto', t: t.trim(), how: 'Documenta el resultado con foto.', fotos: ['Evidencia'], checks: ['Hecho según el proyecto'], propio: true }); J.s.splice(J.s.length - 1, 0, { checks: {}, fotos: {}, med: {}, lim: {}, filas: [], nota: '' }); abierto = J.pasos.length - 2; re(); } };
  $('recibe').oninput = () => { J.recibe = $('recibe').value; cambio(); }; firma(cambio); $('cerrar').onclick = cerrar;
}
function firma(cambio) {
  const c = $('firma'), x = c.getContext('2d'); let on = false, algo = false; if (J.firma) { const im = new Image(); im.onload = () => x.drawImage(im, 0, 0); im.src = J.firma; }
  const p = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 900 / r.width, (e.clientY - r.top) * 300 / r.height]; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); on = true; x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = '#14213D'; x.beginPath(); x.moveTo(...p(e)); };
  c.onpointermove = e => { if (on) { x.lineTo(...p(e)); x.stroke(); algo = true; } }; c.onpointerup = c.onpointercancel = () => { on = false; if (algo) { J.firma = c.toDataURL('image/png'); cambio(); } };
  $('fB').onclick = () => { x.clearRect(0, 0, 900, 300); algo = false; J.firma = null; cambio(); };
}

// ── fotos ──
let pend; const tomar = (i, k) => { pend = [i, k]; $('foto').click(); };
const gps = () => new Promise(ok => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(p => ok({ a: +p.coords.latitude.toFixed(6), o: +p.coords.longitude.toFixed(6), e: Math.round(p.coords.accuracy) }), () => ok(null), { timeout: 8000, maximumAge: 60000, enableHighAccuracy: true }); });
// Revisa si la foto sirve de evidencia: luz y nitidez. No necesita internet.
export function calidad(c) {
  const w = 320, h = Math.max(8, Math.round(c.height / c.width * 320)), t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); let s = 0; for (let i = 0; i < g.length; i++) s += g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
  const m = s / g.length; let a = 0, b = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { const i = y * w + q, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; a += l; b += l * l; n++; }
  const v = b / n - (a / n) ** 2, r = []; if (m < 45) r.push('Muy oscura'); if (m > 225) r.push('Muy clara'); if (v < 45) r.push('Borrosa'); return r;
}
$('foto').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !pend) return; const [i, k] = pend, T = J, im = new Image(), u = URL.createObjectURL(f); im.src = u; try { await im.decode(); } catch { return toast('No se pudo abrir la foto.'); }
  const z = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * z); c.height = Math.round(im.height * z); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
  const d = c.toDataURL('image/jpeg', .78), p = { d, en: Date.now(), cal: calidad(c), sha: await sha(d) }; T.s[i].fotos[k] = p; if (k === 0) { delete T.s[i].epp; delete T.s[i].ia; }
  guarda(); if (J === T) pintar(); if (p.cal.length) toast(`${p.cal.join(' y ')}. Conviene repetirla para que sirva de evidencia.`);
  const g = await gps(); if (g) { p.gps = g; if (T === J) guarda(); else db.poner(T); }
};
function verFoto(i, k) {
  const p = J.s[i].fotos[k]; $('modal').innerHTML = `<div role="dialog" aria-label="Foto"><img src="${p.d}" alt="${esc(J.pasos[i].fotos[k])}"><p class="help">${fecha(p.en)}${p.gps ? ` · ${p.gps.a}, ${p.gps.o} (±${p.gps.e} m)` : ' · sin ubicación'}</p><div class="row"><button class="btn" id="mR">Repetir foto</button><button class="btn pri" id="mC">Cerrar</button></div></div>`; $('modal').hidden = false;
  $('mC').onclick = () => { $('modal').hidden = true; }; $('mR').onclick = () => { $('modal').hidden = true; tomar(i, k); }; $('mC').focus();
}
$('modal').onclick = e => { if (e.target === $('modal')) $('modal').hidden = true; }; addEventListener('keydown', e => { if (e.key === 'Escape') $('modal').hidden = true; });
const lienzo = async d => { const im = new Image(); im.src = d; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c; };

// ── revisión con IA (apoyo; nunca certifica el trabajo) ──
let mE, mO;
async function verEpp(i) {
  const T = J, s = T.s[i], pon = (ok, t) => { s.epp = { ok, t }; if (J === T) { guarda(); pintar(); } };
  try {
    if (!window.ort) throw new Error('necesita señal la primera vez'); pon(undefined, 'Revisando la foto. La primera vez descarga unos 60 MB.');
    mE ||= (async () => { ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'; const { RFDetrPPE } = await import('../../planta/rfdetr.js'), M = '../../planta/modelos/', m = new RFDetrPPE(ort, M + 'epp-rfdetr-small.onnx', M + 'casco-clasificador.onnx'); await m.load(); return m; })().catch(e => { mE = null; throw e; });
    const m = await mE, c = await lienzo(s.fotos[0].d), w = (await m.detect(c, c.width, c.height)).workers, mal = w.filter(p => casco(p) === 'off' || p.vest === 'off').length, duda = w.filter(p => casco(p) === 'unknown' || p.vest === 'unknown').length;
    if (!w.length) pon(null, 'No se distingue a ninguna persona. Repite la foto de cuerpo completo.'); else if (mal) pon(false, `${mal} de ${w.length} sin casco o sin chaleco`); else if (duda) pon(null, `Se ven ${w.length} personas, pero en ${duda} no se distingue el equipo. Revísalo a simple vista.`); else pon(true, `${w.length} de ${w.length} con casco y chaleco.`);
  } catch (e) { pon(null, `No se pudo revisar con IA (${e.message}). Revísalo a simple vista.`); }
}
async function buscar(i) {
  const T = J, s = T.s[i], [que, prompts] = T.pasos[i].ai, pon = (ok, t) => { s.ia = { ok, t }; if (J === T) { guarda(); pintar(); } };
  try {
    pon(undefined, 'Buscando. La primera vez descarga el modelo y puede tardar.');
    const X = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1'); X.env.allowLocalModels = false; mO ||= X.pipeline('zero-shot-object-detection', 'Xenova/owlvit-base-patch32', { dtype: 'q8', device: 'wasm' }).catch(e => { mO = null; throw e; });
    const r = (await (await mO)(await X.RawImage.fromCanvas(await lienzo(s.fotos[0].d)), prompts, { threshold: .05, topk: 10 })).filter(x => x.score >= .12);
    pon(!!r.length, r.length ? `Sí se ve ${que}. Esto no califica si está bien instalado.` : `No se alcanza a ver ${que}. Acércate y toma otra con buena luz.`);
  } catch { pon(null, 'No se pudo revisar con IA: necesita señal la primera vez. Puedes seguir sin esto.'); }
}
async function pedir(i) {
  const d = J.pasos[i], t = `Revisión de instalación\n${J.cliente}${J.orden ? ' · ' + J.orden : ''}\nPaso: ${d.t}\nTécnico: ${J.tec}\n¿Puedo cerrar este punto?`;
  try { const fs = await Promise.all(Object.values(J.s[i].fotos).map(async (p, k) => new File([await (await fetch(p.d)).blob()], `foto-${k + 1}.jpg`, { type: 'image/jpeg' }))); if (navigator.canShare?.({ files: fs })) return await navigator.share({ files: fs, text: t }); } catch (e) { if (e.name === 'AbortError') return; }
  open(`https://wa.me/${(J.tel || '').replace(/\D/g, '')}?text=${encodeURIComponent(t)}`, '_blank', 'noopener');
}

// ── cierre, sello y reporte ──
async function cerrar() {
  const a = avance(J); if (!J.recibe.trim() || !J.firma) return toast('Falta el nombre de quien recibe o su firma.');
  if (a.n < a.t && !confirm(`${a.t - a.n} pasos no están completos. El reporte lo va a decir. ¿Cerrar de todos modos?`)) return;
  if (!confirm('Al cerrar ya no se puede modificar. ¿Continuar?')) return;
  await cola; J.fin = Date.now(); J.sello = await sello(J); await guarda(); reporte();
}
function reporte() {
  const a = avance(J), P = J.pasos.map((d, i) => ({ d, s: J.s[i], r: revisar(d, J.s[i]) })), obs = P.filter(p => p.r.s !== 'ok' || p.s.salto), nf = P.reduce((n, p) => n + Object.keys(p.s.fotos).length, 0);
  $('rep').innerHTML = `<div class="cd-logo">${typeof CD_LOGO !== 'undefined' ? CD_LOGO.replaceAll('id="g"', 'id="gr"').replaceAll('url(#g)', 'url(#gr)') : ''}</div><div><h1>Reporte de instalación</h1><p>${esc(J.nombre)}${J.ejemplo ? ' · <b>EJEMPLO, no es un trabajo real</b>' : ''}</p></div>
  <div class="dt"><div><b>Cliente:</b> ${esc(J.cliente)}</div><div><b>Orden:</b> ${esc(J.orden || 'Sin número')}</div><div><b>Área:</b> ${esc(J.area || 'No indicada')}</div><div><b>Técnico:</b> ${esc(J.tec)}</div><div><b>Inicio:</b> ${fecha(J.ini)}</div><div><b>Entrega:</b> ${fecha(J.fin)}</div><div><b>Pasos completos:</b> ${a.n} de ${a.t}</div><div><b>Fotos:</b> ${nf}</div></div>
  ${obs.length || J.hall.some(h => !h.ok) ? `<div class="note w"><b>Observaciones</b><ul>${obs.map(({ d, s, r }) => `<li><b>${esc(d.t)}:</b> ${esc([...r.mal, ...r.falta.map(f => 'falta ' + f.toLowerCase()), s.salto && 'se siguió sin completar: ' + s.salto, s.nota].filter(Boolean).join('. '))}</li>`).join('')}${J.hall.filter(h => !h.ok).map(h => `<li>Pendiente: ${esc(h.t)}</li>`).join('')}</ul></div>` : '<p class="note ok">Todos los pasos quedaron completos y las mediciones dentro de los límites del proyecto.</p>'}
  ${P.map(({ d, s, r }, i) => `<div class="rp"><h3>${i + 1}. ${esc(d.t)} <span class="pill ${r.s === 'ok' ? 'ok' : 'w'}">${r.s === 'ok' ? 'Completo' : r.s === 'obs' ? 'Con observación' : 'Incompleto'}</span></h3>
   ${Object.keys(s.fotos).length ? `<div class="rf">${Object.entries(s.fotos).map(([k, p]) => `<figure><img src="${p.d}" alt=""><figcaption>${esc(d.fotos[k])}<br>${fecha(p.en)}${p.gps ? `<br>${p.gps.a}, ${p.gps.o}` : ''}</figcaption></figure>`).join('')}</div>` : ''}
   <ul>${(d.checks || []).map((c, k) => `<li>${s.checks[k] ? 'Sí' : '<b>No</b>'}: ${esc(c)}</li>`).join('')}${(d.med || []).filter(m => s.med[m.k]).map(m => { const L = s.lim[m.k] || {}, mx = L.max ?? m.max, mn = L.min ?? m.min; return `<li><b>${esc(m.l)}: ${esc(s.med[m.k])} ${esc(m.u || '')}</b>${mn != null || mx != null ? ` (límite: ${[mn != null && 'mínimo ' + mn, mx != null && 'máximo ' + mx].filter(Boolean).map(esc).join(', ')})` : ''}</li>`; }).join('')}${d.calc && calcular(d.calc, s.calc) ? `<li>${esc(calcular(d.calc, s.calc).t)}</li>` : ''}${s.epp?.ok != null ? `<li>Revisión automática de equipo: ${esc(s.epp.t)}</li>` : ''}${s.reviso ? `<li>Revisó: ${esc(s.reviso)}</li>` : ''}${s.nota ? `<li>Nota: ${esc(s.nota)}</li>` : ''}</ul>
   ${d.tabla && s.filas.length ? `<div class="scroll"><table><thead><tr>${d.tabla.cols.map(c => `<th>${esc(c.l)}</th>`).join('')}</tr></thead><tbody>${s.filas.map(f => `<tr>${d.tabla.cols.map(c => `<td>${celda(c, f[c.k], s) === 'mal' ? `<b>${esc(f[c.k])} · fuera</b>` : esc(f[c.k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}</div>`).join('')}
  <div class="rp"><h3>Conformidad del cliente</h3><div class="fi">${J.firma ? `<img src="${J.firma}" alt="Firma">` : ''}<div>${esc(J.recibe)}</div></div></div>
  <div class="rp"><h3>Folio de evidencia</h3><p class="folio">${folio(J.sello)}</p><p class="help">Este folio sale del contenido completo del trabajo. Si alguien cambia una foto o un dato, el folio ya no coincide. Es registro del trabajo hecho; no sustituye las certificaciones que exija el proyecto.</p></div>`;
  mostrar('reporte');
}
$('rPdf').onclick = () => print(); $('rVolver').onclick = () => mostrar('trabajos');
$('rJson').onclick = () => descargar(`evidencia-${(J.orden || J.id).replace(/[^\w-]+/g, '-')}.json`, JSON.stringify(J), 'application/json');
$('rEnv').onclick = async () => {
  const n = `evidencia-${(J.orden || J.id).replace(/[^\w-]+/g, '-')}.json`, f = new File([JSON.stringify(J)], n, { type: 'application/json' }), t = `Evidencia de ${J.cliente}. Folio ${folio(J.sello)}.`;
  try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], text: t }); } catch (e) { if (e.name === 'AbortError') return; }
  $('rJson').click(); toast('Este navegador no comparte archivos. Lo guardé en Descargas: mándalo a la oficina.');
};
$('vB').onclick = () => $('vF').click();
$('vF').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let t;
  try { const j = JSON.parse(await f.text()), malas = await revisarSello(j); t = !malas.length ? `<div class="note ok"><b>Sin cambios desde el cierre</b><br>${esc(j.cliente)} · ${esc(j.nombre)} · ${fecha(j.fin)}<br>Folio: <span class="folio">${folio(j.sello)}</span><br>Compáralo con el folio del PDF del cliente.</div>` : `<div class="note bad"><b>El archivo fue modificado después del cierre</b><br>${Array.isArray(malas) ? 'Foto cambiada en: ' + esc(malas.join(', ')) : 'Cambió un dato, una medición o la firma.'}</div>`; } catch { t = '<div class="note w">Ese archivo no es una evidencia de CD Campo.</div>'; }
  $('vR').innerHTML = t;
};

// ── ejemplo ──
async function ejemplo() {
  const j = crear('fibra', { cliente: 'Planta de ejemplo', orden: 'EJEMPLO-01', tec: 'Técnico de ejemplo', area: 'Nave 2 a cuarto de control', ejemplo: true, recibe: 'Responsable de ejemplo', ini: Date.now() - 5.4 * 3600e3 });
  for (const [i, d] of j.pasos.entries()) { const s = j.s[i]; d.checks?.forEach((_, k) => { s.checks[k] = true; });
    for (const [k, n] of (d.fotos || []).entries()) { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#DCE4EE'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#14213D'; x.textAlign = 'center'; x.font = '700 34px sans-serif'; x.fillText('FOTO DE EJEMPLO', 320, 220); x.font = '26px sans-serif'; x.fillText(n, 320, 268); const p = c.toDataURL('image/jpeg', .8); s.fotos[k] = { d: p, en: j.ini + (i * 40 + k * 6 + 5) * 60000, cal: [], sha: await sha(p) }; } }
  j.s[1].med.km = '0.42'; j.s[2].filas = [['1 azul', '0.04'], ['2 naranja', '0.06'], ['3 verde', '0.03'], ['4 café', '0.08']].map(([h, db]) => ({ h, db })); j.s[2].reviso = 'Supervisor de ejemplo'; j.s[4].calc = { km: '0.42', a: '0.5', fus: '2', con: '2', med: '1.38' }; j.s[5].med.ev = '0.08'; j.hall = [{ t: 'Registro 3 sin tapa; el cliente la repone', ok: false, en: j.ini }];
  const c = document.createElement('canvas'); c.width = 900; c.height = 300; const x = c.getContext('2d'); x.font = 'italic 80px cursive'; x.fillStyle = '#14213D'; x.fillText('Ejemplo', 260, 180); j.firma = c.toDataURL(); j.fin = Date.now(); j.sello = await sello(j); await db.poner(j); J = j; reporte();
}
// ── trabajo que manda la oficina desde el panel ──
async function recibir() {
  const v = new URLSearchParams(location.hash.slice(1)).get('ver'), a = delEnlace('trabajo'); if (!v && !a) return; history.replaceState(null, '', location.pathname);
  if (v) { J = await db.uno(v); if (J?.fin) reporte(); else if (J) { abierto = Math.max(0, J.pasos.findIndex((d, i) => !listo(revisar(d, J.s[i])))); mostrar('trabajo'); pintar(); } return; }
  const s = Object.hasOwn(SERVICIOS, a.k) && SERVICIOS[a.k], tx = x => String(x ?? '').slice(0, 200); if (!s || !/^[\w-]{4,40}$/.test(a.id || '')) return toast('Ese enlace de trabajo no está completo. Pídelo otra vez.');
  const ya = await db.uno(a.id), c = $('asignado'); c.hidden = false;
  c.innerHTML = `<h2>${ya ? 'Este trabajo ya lo tienes' : 'Te asignaron un trabajo'}</h2><p><b>${esc(tx(a.c))}</b><br>${esc(s.n)}${a.a ? '<br>' + esc(tx(a.a)) : ''}${a.d ? '<br>Fecha: ' + esc(tx(a.d)) : ''}</p>${a.x ? `<p class="help">${esc(tx(a.x))}</p>` : ''}<button class="btn pri" id="bAs">${ya ? 'Abrir' : 'Empezar'}</button>`;
  $('bAs').onclick = async () => { J = ya || crear(a.k, { id: a.id, cliente: tx(a.c), orden: tx(a.o), tec: tx(a.t), sup: tx(a.s), tel: tx(a.w), area: tx(a.a), camId: a.cam ? tx(a.cam) : undefined }); c.hidden = true; if (J.fin) return reporte(); abierto = 0; await guarda(); navigator.storage?.persist?.(); mostrar('trabajo'); pintar(); };
}
instalable($('instalar')); await lista(); recibir(); addEventListener('hashchange', recibir);
