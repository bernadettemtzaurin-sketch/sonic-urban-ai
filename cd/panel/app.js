// Panel de la oficina: cámaras de la tienda, instaladores y plantas que usan la app de seguridad.
// Lee lo que guardan las otras apps en este mismo navegador; con otros teléfonos se comunica por enlaces y archivos.
import { $, esc, fecha, diaDe, uid, leer, guardar, base, toast, pestanas, marcar, descargar, instalable } from '../comun/util.js';
import { alEnlace, revisarSello, folio } from '../comun/sello.js';
import { SERVICIOS, revisar, listo } from '../tecnicos/servicios.js';
import { EQUIPO } from '../seguridad/reglas.js';
import { Motor, sumar } from '../tienda/motor.js';
import { Tienda, ZONAS_SIM } from '../tienda/sim.js';
import { ejemplo } from './ejemplo.js';

const K = 'cd-panel', dbT = base('cd-tecnicos', 'trabajos'), dbC = base('cd-tienda', 'dias');
const VACIO = { cams: [], tecs: [], jobs: [], plas: [], plano: null };
let modoEj = leer(K + '-modo', 'ejemplo') === 'ejemplo', D = modoEj ? ejemplo() : leer(K, VACIO), cfg = leer(K + '-cfg', { sup: '', tel: '' }), sel = null, vista = 'tienda', evid = {};
const salvar = () => { if (!modoEj) guardar(K, D); };
const EST = { ok: ['ok', 'Funciona'], revisar: ['bad', 'Revisar'], pendiente: ['', 'Por instalar'] };
const minu = s => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`), base0 = location.href.replace(/panel\/.*$/, '');
const tec = id => D.tecs.find(t => t.id === id), wa = (tel, t) => open(`https://wa.me/${(tel || '').replace(/\D/g, '')}?text=${encodeURIComponent(t)}`, '_blank', 'noopener');
const copiar = async t => { try { await navigator.clipboard.writeText(t); toast('Enlace copiado'); } catch { prompt('Copia este enlace:', t); } };

// ── ventana para capturar datos ──
function dialogo(html, alGuardar) {
  const antes = document.activeElement, m = $('modal'); m.innerHTML = `<div role="dialog" aria-modal="true" class="dlg"><form class="card" style="border:0;padding:4px">${html}<div class="row"><button class="btn pri grow">Guardar</button><button type="button" class="btn" data-no>Cancelar</button></div></form></div>`; m.hidden = false;
  const cerrar = () => { m.hidden = true; m.innerHTML = ''; antes?.focus?.(); }; m.querySelector('[data-no]').onclick = cerrar; m.onclick = e => { if (e.target === m) cerrar(); }; m.onkeydown = e => { if (e.key === 'Escape') cerrar(); };
  const f = m.querySelector('form'); f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()])); cerrar(); alGuardar(d, f); }; f.querySelector('input,select')?.focus(); return f;
}
const op = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
const campo = (n, k, v, x = '') => `<label class="f">${n}<input name="${k}" value="${esc(v ?? '')}" ${x}></label>`;

// ── plano vivo ──
const c = $('lz'), g = c.getContext('2d'), W = c.width, H = c.height; let sim, motor, gente = [], pausa = false, imPlano = null, hoy = null;
const COL = { ok: '31,95,173', revisar: '193,18,31', pendiente: '90,102,122' };
function empezarSim() { sim = new Tienda(7); motor = new Motor({ zonas: ZONAS_SIM, filaMax: 3 }); const t = new Date(sim.ms).setHours(12, 7, 0, 0); while (sim.ms < t) { sim.paso(.5); gente = motor.paso(sim.cajas(), sim.ms); } }
function dibujar() {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  if (modoEj) {
    g.fillStyle = '#F5F7FA'; g.fillRect(0, 0, W, H * .9); g.fillStyle = '#CDD6E2'; for (const r of [[.03, .12, .02, .50], [.09, .12, .14, .09], [.09, .24, .02, .02], [.40, .10, .14, .08], [.62, .275, .34, .045]]) g.fillRect(r[0] * W, r[1] * H, r[2] * W, r[3] * H);
    g.fillStyle = '#7D8AA0'; g.fillRect(0, H * .895, W * .4, 8); g.fillRect(W * .6, H * .895, W * .4, 8);
    g.font = '600 24px Montserrat,sans-serif'; g.fillStyle = '#5A667A'; for (const z of ZONAS_SIM) if (['zona', 'caja'].includes(z.tipo)) g.fillText(z.nombre, z.r[0] * W + 8, z.r[3] * H - 10);
  } else if (imPlano) { const k = Math.min(W / imPlano.width, H / imPlano.height); g.drawImage(imPlano, (W - imPlano.width * k) / 2, (H - imPlano.height * k) / 2, imPlano.width * k, imPlano.height * k); }
  else { g.strokeStyle = '#E3E8EF'; g.lineWidth = 2; for (let x = 0; x <= W; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y <= H; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
  for (const q of D.cams) { const x = q.x * W, y = q.y * H, r = q.tipo === 'domo' ? 150 : 330, a = q.rot * Math.PI / 180, e = COL[q.estado], gr = g.createRadialGradient(x, y, 0, x, y, r), f = q.id === sel ? .5 : .26; gr.addColorStop(0, `rgba(${e},${f})`); gr.addColorStop(1, `rgba(${e},.04)`); g.beginPath(); if (q.tipo === 'domo') g.arc(x, y, r, 0, 7); else { g.moveTo(x, y); g.arc(x, y, r, a - .55, a + .55); g.closePath(); } if (q.estado !== 'pendiente') { g.fillStyle = gr; g.fill(); } g.strokeStyle = `rgba(${e},${q.id === sel ? .9 : .35})`; g.lineWidth = q.id === sel ? 4 : 2; g.setLineDash(q.estado === 'pendiente' ? [10, 8] : []); g.stroke(); g.setLineDash([]); }
  if (modoEj) for (const t of gente) { const x = (t.box[0] + t.box[2]) / 2 * W, y = t.box[3] * H, s = t.personal || t.enPuesto; g.fillStyle = s ? '#C1121F' : '#0D2F63'; g.beginPath(); g.arc(x, y - 46, 11, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 13, y - 32, 26, 32, 9); g.fill(); }
}
function pines() {
  $('pins').innerHTML = D.cams.map((q, i) => `<button class="pin ${q.estado} ${q.id === sel ? 'sel' : ''}" data-pin="${q.id}" style="left:${q.x * 100}%;top:${q.y * 100}%" aria-label="Cámara ${i + 1}, ${esc(q.nombre)}, ${EST[q.estado][1]}. Usa las flechas para moverla."><i>${i + 1}</i></button>`).join('');
  $('pins').querySelectorAll('button').forEach(b => { const q = D.cams.find(x => x.id === b.dataset.pin); let d = null; const pon = () => { b.style.left = q.x * 100 + '%'; b.style.top = q.y * 100 + '%'; dibujar(); }, L = v => Math.max(.03, Math.min(.97, v));
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); d = { x: e.clientX, y: e.clientY, m: false }; };
    b.onpointermove = e => { if (!d || (!d.m && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7)) return; d.m = true; const r = c.getBoundingClientRect(); q.x = L((e.clientX - r.left) / r.width); q.y = L((e.clientY - r.top) / r.height); pon(); };
    b.onpointerup = b.onpointercancel = () => { b.dataset.m = d?.m ? 1 : ''; if (d?.m) salvar(); d = null; }; b.onclick = () => { if (b.dataset.m) return (b.dataset.m = ''); elegir(sel === q.id ? null : q.id); };
    b.onkeydown = e => { const p = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.03], ArrowDown: [0, .03] }[e.key]; if (p) { e.preventDefault(); q.x = L(q.x + p[0]); q.y = L(q.y + p[1]); pon(); salvar(); } }; });
}
function elegir(id, baja) { sel = id; pines(); dibujar(); ficha(); listaCams(); if (id && baja) $('plano').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
const abierto = q => D.jobs.find(j => j.cam === q.id && !fin(j));
function ficha() {
  const q = D.cams.find(x => x.id === sel), f = $('ficha'); f.hidden = !q; if (!q) return; const j = abierto(q);
  f.innerHTML = `<div class="row top"><h2>${esc(q.nombre)}</h2><span class="pill ${EST[q.estado][0]}">${EST[q.estado][1]}</span></div>${q.nota ? `<p>${esc(q.nota)}</p>` : ''}<dl><dt>Grabador</dt><dd>${esc(q.grab || 'Sin dato')}</dd><dt>Canal</dt><dd>${esc(q.canal || 'Sin dato')}</dd><dt>Última revisión</dt><dd>${q.visto ? fecha(q.visto) : 'Nunca'}</dd></dl>
  ${j ? `<p class="note">Trabajo asignado a ${esc(tec(j.tec)?.nombre || 'nadie')}.</p>` : `<button class="btn pri" data-f="tec">Mandar técnico</button>`}
  <div class="row">${q.estado === 'ok' ? '<button class="btn grow" data-f="falla">Reportar falla</button>' : '<button class="btn grow" data-f="ok">Ya funciona</button>'}${q.tipo === 'domo' ? '' : '<button class="btn" data-f="gira">Girar</button>'}<button class="btn" data-f="edita">Editar</button></div><a class="btn" href="../tienda/">Medir con esta cámara</a>`;
  const A = { tec: () => nuevoJob(q), gira: () => { q.rot = (q.rot + 30) % 360; salvar(); dibujar(); }, edita: () => editaCam(q), ok: () => { q.estado = 'ok'; q.nota = ''; q.visto = Date.now(); salvar(); verTienda(); }, falla: () => dialogo(`<h2>¿Qué le pasa a ${esc(q.nombre)}?</h2>${campo('Falla', 'nota', '', 'required placeholder="Sin imagen, borrosa, movida…"')}`, d => { q.estado = 'revisar'; q.nota = d.nota; salvar(); verTienda(); }) };
  f.querySelectorAll('[data-f]').forEach(b => { b.onclick = A[b.dataset.f]; });
}
function editaCam(q) {
  const n = !q; q ||= { id: uid(), x: .5, y: .5, rot: 90, tipo: 'bala', estado: 'ok', visto: Date.now() };
  const f = dialogo(`<h2>${n ? 'Agregar cámara' : 'Editar cámara'}</h2>${campo('Nombre', 'nombre', q.nombre, 'required placeholder="Entrada, cajas, bodega…"')}<div class="g2"><label class="f">Tipo<select name="tipo">${op([['bala', 'Bala: ve hacia un lado'], ['domo', 'Domo: ve alrededor']], q.tipo)}</select></label><label class="f">Estado<select name="estado">${op(Object.entries(EST).map(([k, v]) => [k, v[1]]), q.estado)}</select></label>${campo('Grabador', 'grab', q.grab)}${campo('Canal', 'canal', q.canal, 'inputmode="numeric"')}</div>${n ? '<p class="help">Después arrástrala a su lugar en el plano.</p>' : '<button type="button" class="btn link" data-q>Quitar cámara</button>'}`, d => { Object.assign(q, d); if (d.estado !== 'revisar') q.nota = ''; if (n) D.cams.push(q); salvar(); sel = q.id; verTienda(); });
  const x = f.querySelector('[data-q]'); if (x) x.onclick = () => { if (!confirm('¿Quitar esta cámara del panel?')) return; D.cams = D.cams.filter(z => z !== q); sel = null; salvar(); $('modal').hidden = true; verTienda(); };
}
function listaCams() {
  $('cams').innerHTML = D.cams.map((q, i) => `<button class="lin" data-l="${q.id}" aria-pressed="${q.id === sel}"><span class="no ${q.estado}">${i + 1}</span><span><b>${esc(q.nombre)}</b><span class="help">${q.nota ? esc(q.nota) : esc([q.grab, q.canal && 'canal ' + q.canal].filter(Boolean).join(', ') || 'Sin grabador')}</span></span><span class="pill ${EST[q.estado][0]}">${EST[q.estado][1]}</span></button>`).join('') || '<p class="help">Agrega tu primera cámara y ponla en el plano.</p>';
  document.querySelectorAll('[data-l]').forEach(b => { b.onclick = () => elegir(b.dataset.l, true); });
}
let ultA = '';
function cifras() {
  let r, vivo = null; if (modoEj) { r = sumar(motor.dia, ZONAS_SIM); vivo = motor.estado; } else r = hoy;
  const k = r ? [['Entradas hoy', r.ent], vivo ? ['En la fila ahora', vivo.fila] : ['Fila más larga', r.filaMax], ['Espera promedio', r.esperas ? minu(r.esperaSeg / r.esperas) : 'Sin fila'], ['Pasaron a caja', Object.values(r.c).reduce((s, x) => s + x.serv, 0)]] : null;
  $('cifras').hidden = !k; if (k) $('cifras').innerHTML = k.map(([n, v]) => `<div class="kpi"><span>${n}</span><b class="${String(v).length > 6 ? 'chico' : ''}">${v}</b></div>`).join('');
  $('hora').textContent = modoEj ? `Simulación, ${new Date(sim.ms).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` : hoy ? 'Medido hoy con la app de tienda en este equipo.' : 'Todavía no hay mediciones de hoy. Abre la app de tienda en este equipo para empezar.';
  const a = []; if (vivo?.sola) a.push(['Hay fila y nadie en caja', 'Manda a alguien a la caja 1.']); for (const q of D.cams) if (q.estado === 'revisar' && !abierto(q)) a.push([`Cámara ${q.nombre}`, q.nota || 'Necesita revisión.', q.id]);
  const h = a.map(([t, d, id]) => `<div class="toca"><b>${esc(t)}</b>${esc(d)}${id ? `<br><button class="btn sm" data-man="${id}">Mandar técnico</button>` : ''}</div>`).join('') || (D.cams.length ? '<div class="bien">Nada por atender en la tienda.</div>' : '');
  if (h !== ultA) { ultA = h; $('atender').innerHTML = h; document.querySelectorAll('[data-man]').forEach(b => { b.onclick = () => nuevoJob(D.cams.find(q => q.id === b.dataset.man)); }); } marcar('tienda', D.cams.filter(q => q.estado === 'revisar' && !abierto(q)).length);
}
async function verTienda() {
  $('bPausa').hidden = !modoEj; $('bPlano').hidden = modoEj; $('bPlano').textContent = D.plano ? 'Cambiar plano' : 'Subir plano';
  if (!modoEj) { const l = (await dbC.todos().catch(() => [])).filter(d => d.id.endsWith('|' + diaDe()) && !d.id.startsWith('sim|')); hoy = l.length ? l.map(d => sumar(d.dia, [])).reduce((a, b) => { for (const k of ['ent', 'esperas', 'esperaSeg']) a[k] += b[k]; a.filaMax = Math.max(a.filaMax, b.filaMax); for (const [n, x] of Object.entries(b.c)) a.c[n + Math.random()] = x; return a; }) : null; if (D.plano && !imPlano) { imPlano = new Image(); imPlano.src = D.plano; await imPlano.decode().catch(() => { imPlano = null; }); } }
  pines(); dibujar(); ficha(); listaCams(); cifras();
}
$('nCam').onclick = () => editaCam(); $('bPlano').onclick = () => $('inPlano').click(); $('bPausa').onclick = () => { pausa = !pausa; $('bPausa').textContent = pausa ? 'Seguir' : 'Pausar'; };
$('inPlano').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const im = new Image(); im.src = URL.createObjectURL(f); try { await im.decode(); } catch { return toast('No se pudo abrir el plano. Usa una foto o imagen.'); } const k = Math.min(1, 1400 / Math.max(im.width, im.height)), q = document.createElement('canvas'); q.width = im.width * k; q.height = im.height * k; q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); D.plano = q.toDataURL('image/jpeg', .8); imPlano = null; salvar(); verTienda(); };
let ultC = 0; setInterval(() => { if (!modoEj || pausa || vista !== 'tienda' || document.hidden) return; for (let i = 0; i < 3; i++) { sim.paso(.25); gente = motor.paso(sim.cajas(), sim.ms); } if (sim.ms >= sim.fin) empezarSim(); dibujar(); if (Date.now() - ultC > 700) { ultC = Date.now(); cifras(); } }, 80);

// ── instaladores ──
const fin = j => j.fin || evid[j.id]?.fin, pasosDe = j => { const e = evid[j.id]; if (e) return e.pasos.map((d, i) => { const r = revisar(d, e.s[i]); return listo(r) ? (r.s === 'obs' ? 'obs' : 'ok') : r.s; }); const n = SERVICIOS[j.k]?.pasos.length || 1; return Array.from({ length: n }, (_, i) => j.tira?.[i] || 'nuevo'); };
async function traerEvid() {
  evid = {}; if (modoEj) return; const l = await dbT.todos().catch(() => []); for (const e of l) if (!e.ejemplo) { evid[e.id] = e; if (!D.jobs.some(j => j.id === e.id)) D.jobs.push({ id: e.id, k: e.svc, cliente: e.cliente, area: e.area, orden: e.orden, tecN: e.tec }); }
  for (const j of D.jobs) { const e = evid[j.id]; if (e?.fin && j.cam && !j.cerrado) { const q = D.cams.find(x => x.id === j.cam); if (q && pasosDe(j).every(s => s === 'ok' || s === 'obs')) { q.estado = 'ok'; q.nota = ''; q.visto = e.fin; } j.cerrado = true; } } salvar();
}
const enlace = j => `${base0}tecnicos/#trabajo=${alEnlace({ id: j.id, k: j.k, c: j.cliente, o: j.orden, a: j.area, d: j.fecha, x: j.nota, t: tec(j.tec)?.nombre, s: cfg.sup, w: cfg.tel, cam: j.cam })}`;
function mandar(j) { if (modoEj) toast('Es un trabajo de ejemplo: el enlace sí abre en la app del técnico.'); wa(tec(j.tec)?.tel, `Trabajo asignado: ${SERVICIOS[j.k].n}\n${j.cliente}${j.area ? '\n' + j.area : ''}${j.fecha ? '\nFecha: ' + j.fecha : ''}\n\nÁbrelo aquí:\n${enlace(j)}`); j.enviado = Date.now(); salvar(); verJobs(); }
function nuevoJob(q) {
  if (!D.tecs.length) { toast('Primero agrega a un técnico.'); return nuevoTec(() => nuevoJob(q)); }
  dialogo(`<h2>Asignar trabajo</h2><label class="f">Tipo de trabajo<select name="k">${op(Object.entries(SERVICIOS).map(([k, s]) => [k, `${s.n} (${s.pasos.length} pasos)`]), q ? (q.estado === 'pendiente' ? 'cctv' : 'mtto') : 'cctv')}</select></label>${campo('Cliente', 'cliente', q ? 'Compu Digital, tienda' : '', 'required')}<div class="g2">${campo('Área', 'area', q ? 'Cámara ' + q.nombre : '')}${campo('Orden de trabajo', 'orden', '')}<label class="f">Técnico<select name="tec">${op(D.tecs.map(t => [t.id, t.nombre]))}</select></label>${campo('Fecha', 'fecha', diaDe(), 'type="date"')}</div>${campo('Instrucciones', 'nota', q?.nota || '')}`, d => { const j = { id: uid(), ...d, cam: q?.id }; D.jobs.unshift(j); salvar(); ir('instaladores'); toast('Trabajo creado. Falta mandárselo al técnico.'); });
}
function verJobs() {
  const G = [['Por mandar', []], ['Por corregir', []], ['En curso', []], ['Entregados', []]];
  for (const j of D.jobs) { const p = pasosDe(j), e = p.some(s => s !== 'nuevo'); G[fin(j) ? 3 : p.includes('mal') ? 1 : e || j.enviado ? 2 : 0][1].push([j, p]); }
  $('jobs').innerHTML = G.filter(x => x[1].length).map(([n, l]) => `<div class="grupo"><h2>${n} <span>${l.length}</span></h2>${l.map(([j, p]) => { const ok = p.filter(s => s === 'ok' || s === 'obs').length, m = p.indexOf('mal'), P = evid[j.id]?.pasos || SERVICIOS[j.k]?.pasos || []; return `<article class="job"><div><b>${esc(j.cliente)}</b><p class="help">${esc(SERVICIOS[j.k]?.n || 'Trabajo')}${j.area ? '<br>' + esc(j.area) : ''}</p></div><div><b>${esc(tec(j.tec)?.nombre || j.tecN || 'Sin técnico')}</b><p class="help">${esc(j.orden || 'Sin orden')}${j.fecha ? '<br>' + esc(j.fecha) : ''}</p></div><div><div class="tira" role="img" aria-label="${ok} de ${p.length} pasos listos">${p.map(s => `<i class="${s}"></i>`).join('')}</div><p class="help">${fin(j) ? (ok < p.length ? `Entregado con ${ok} de ${p.length} pasos listos` : 'Entregado el ' + fecha(fin(j))) : m >= 0 ? `Corregir: ${esc(P[m]?.t || 'paso ' + (m + 1))}` : j.enviado && !ok ? 'Enviado. Falta recibir su evidencia.' : `${ok} de ${p.length} pasos listos`}</p></div><div class="row">${evid[j.id] ? `<a class="btn sm" href="../tecnicos/#ver=${j.id}">${fin(j) ? 'Ver reporte' : 'Ver avance'}</a>` : fin(j) ? '' : `<button class="btn sm ${j.enviado ? '' : 'pri'}" data-wa="${j.id}">${j.enviado ? 'Volver a mandar' : 'Mandar por WhatsApp'}</button><button class="btn sm" data-ln="${j.id}">Copiar enlace</button>`}${evid[j.id] ? '' : `<button class="btn link" data-qj="${j.id}">Quitar</button>`}</div></article>`; }).join('')}</div>`).join('') || '<div class="card"><h2>Asigna el primer trabajo</h2><p class="help">El técnico recibe un enlace por WhatsApp con los pasos. Al terminar te manda su evidencia y aquí la abres.</p></div>';
  const de = id => D.jobs.find(j => j.id === id), q = (n, f) => document.querySelectorAll(`[data-${n}]`).forEach(b => { b.onclick = () => f(b.dataset[n]); });
  q('wa', id => mandar(de(id))); q('ln', id => { copiar(enlace(de(id))); }); q('qj', id => { if (confirm('¿Quitar este trabajo del panel?')) { D.jobs = D.jobs.filter(j => j.id !== id); salvar(); verJobs(); } });
  $('tecs').innerHTML = D.tecs.map(t => { const l = D.jobs.filter(j => j.tec === t.id && !fin(j)).length; return `<div class="lin" style="cursor:default"><span class="no">${esc([...t.nombre][0] || '?')}</span><span><b>${esc(t.nombre)}</b><span class="help">${t.tel ? esc(t.tel) : 'Sin WhatsApp'}. ${l === 1 ? '1 trabajo abierto' : l + ' trabajos abiertos'}</span></span><button class="btn link" data-et="${t.id}">Editar</button></div>`; }).join('') || '<p class="help">Agrega a tus técnicos para asignarles trabajo.</p>'; q('et', id => nuevoTec(null, tec(id)));
  marcar('instaladores', G[1][1].length);
}
function nuevoTec(sigue, t) { const f = dialogo(`<h2>${t ? 'Editar' : 'Agregar'} técnico</h2>${campo('Nombre', 'nombre', t?.nombre, 'required')}${campo('WhatsApp con lada', 'tel', t?.tel, 'inputmode="tel" placeholder="52 877 000 0000"')}${t ? '<button type="button" class="btn link" data-q>Quitar técnico</button>' : ''}`, d => { if (t) Object.assign(t, d); else D.tecs.push({ id: uid(), ...d }); salvar(); verJobs(); if (sigue) sigue(); }); const x = f.querySelector('[data-q]'); if (x) x.onclick = () => { if (confirm('¿Quitar a este técnico? Sus trabajos se quedan.')) { D.tecs = D.tecs.filter(z => z !== t); salvar(); $('modal').hidden = true; verJobs(); } }; }
$('nTec').onclick = () => nuevoTec(); $('nJob').onclick = () => nuevoJob(); $('bRec').onclick = () => $('inRec').click();
$('inRec').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); const m = await revisarSello(j); if (m.length) return alert(`Esta evidencia fue modificada después del cierre${Array.isArray(m) ? ': ' + m.join(', ') : ''}. No la guardé.`); } catch (x) { return toast(x instanceof SyntaxError ? 'Ese archivo no es una evidencia de CD Campo.' : x.message); }
  if (modoEj) await cambiar(false); await dbT.poner(j); await traerEvid(); verJobs(); toast(`Evidencia de ${j.cliente} recibida. Folio ${folio(j.sello)}.`);
};

// ── plantas ──
const enlaceP = p => `${base0}seguridad/#planta=${alEnlace({ n: p.nombre, a: p.areas })}`;
function verPlas() {
  $('plas').innerHTML = D.plas.map(p => `<article class="pla"><header><h2>${esc(p.nombre)}</h2><p>${esc(p.lugar || 'Sin ubicación')}</p></header><div><table><tbody>${p.areas.map(a => `<tr><td>${esc(a.n)}</td><td>${a.e.map(k => EQUIPO[k]).join(', ') || 'Sin equipo'}</td></tr>`).join('')}</tbody></table><a class="btn pri" href="${esc(enlaceP(p))}">Abrir su app</a><div class="row"><button class="btn grow" data-pw="${p.id}">Mandar por WhatsApp</button><button class="btn" data-pc="${p.id}">Copiar enlace</button><button class="btn link" data-pe="${p.id}">Editar</button></div></div></article>`).join('') || '<div class="card"><h2>Agrega tu primera planta</h2><p class="help">Escribe su nombre y qué equipo pide en cada área.</p></div>';
  const q = (n, f) => document.querySelectorAll(`[data-${n}]`).forEach(b => { b.onclick = () => f(D.plas.find(p => p.id === b.dataset[n])); });
  q('pw', p => wa('', `App de equipo de seguridad para ${p.nombre}. Ábrela en el celular y toca Instalar:\n${enlaceP(p)}`)); q('pc', p => copiar(enlaceP(p))); q('pe', p => editaPla(p));
}
function editaPla(p) {
  const n = !p; p ||= { id: uid(), nombre: '', lugar: '', areas: [{ n: 'Producción', e: ['casco', 'chaleco'] }] }; let i = 0;
  const fila = a => `<div class="arx g2" data-ar="${i}">${campo('Área', 'ar' + i, a.n, 'required')}<button type="button" class="btn link" data-qa style="justify-self:start;align-self:end">Quitar área</button><div class="eqs">${Object.entries(EQUIPO).map(([k, t]) => `<label class="chk"><input type="checkbox" name="eq${i}" value="${k}" ${a.e.includes(k) ? 'checked' : ''}>${t}</label>`).join('')}</div></div>${(i++, '')}`;
  const f = dialogo(`<h2>${n ? 'Agregar planta' : 'Editar planta'}</h2><div class="g2">${campo('Empresa o planta', 'nombre', p.nombre, 'required')}${campo('Ubicación', 'lugar', p.lugar)}</div><div id="ars">${p.areas.map(fila).join('')}</div><button type="button" class="btn" data-ma>Agregar área</button>${n ? '' : '<button type="button" class="btn link" data-q>Quitar planta</button>'}`, (d, F) => { Object.assign(p, { nombre: d.nombre, lugar: d.lugar, areas: [...F.querySelectorAll('[data-ar]')].map(x => ({ n: x.querySelector('input').value.trim(), e: [...x.querySelectorAll(':checked')].map(z => z.value) })) }); if (n) D.plas.push(p); salvar(); verPlas(); });
  f.querySelector('[data-ma]').onclick = () => { if (f.querySelectorAll('[data-ar]').length < 20) $('ars').insertAdjacentHTML('beforeend', fila({ n: '', e: ['casco', 'chaleco'] })); };
  f.onclick = e => { if (e.target.closest('[data-qa]') && f.querySelectorAll('[data-ar]').length > 1) e.target.closest('[data-ar]').remove(); if (e.target.closest('[data-q]') && confirm('¿Quitar esta planta del panel?')) { D.plas = D.plas.filter(x => x !== p); salvar(); $('modal').hidden = true; verPlas(); } };
}
$('nPla').onclick = () => editaPla();

// ── ajustes ──
for (const [id, k] of [['aSup', 'sup'], ['aTel', 'tel']]) { $(id).value = cfg[k]; $(id).oninput = () => { cfg[k] = $(id).value.trim(); guardar(K + '-cfg', cfg); }; }
async function cambiar(ej) { modoEj = ej; guardar(K + '-modo', ej ? 'ejemplo' : 'real'); D = ej ? ejemplo() : leer(K, VACIO); D.plano ??= null; sel = null; imPlano = null; ultA = ''; if (ej) empezarSim(); marca(); await traerEvid(); await ver(vista); }
function marca() { $('modo').hidden = !modoEj; $('bEj').textContent = modoEj ? 'Usar mis datos' : 'Ver datos de ejemplo'; }
$('bModo').onclick = $('bEj').onclick = () => cambiar(!modoEj);
$('bResp').onclick = () => { if (modoEj) return toast('Cambia a tus datos para guardar un respaldo.'); descargar(`panel-${diaDe()}.json`, JSON.stringify({ panel: 1, D, cfg }), 'application/json'); }; $('bRest').onclick = () => $('inRest').click();
$('inRest').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const r = JSON.parse(await f.text()); if (r.panel !== 1 || !['cams', 'tecs', 'jobs', 'plas'].every(k => Array.isArray(r.D?.[k])) || r.D.cams.some(q => !EST[q.estado])) throw 0; if (!confirm('Esto reemplaza los datos del panel en este equipo. ¿Seguir?')) return; guardar(K, r.D); cfg = { ...cfg, ...r.cfg }; guardar(K + '-cfg', cfg); await cambiar(false); toast('Respaldo abierto'); } catch { toast('Ese archivo no es un respaldo del panel.'); } };

async function ver(k) { vista = k; if (k === 'instaladores' || k === 'tienda') await traerEvid(); return ({ tienda: verTienda, instaladores: verJobs, plantas: verPlas, ajustes: () => {} })[k](); }
const ir = pestanas(ver); if (modoEj) empezarSim(); marca(); await traerEvid(); verJobs(); await verTienda(); instalable($('instalar'));
document.addEventListener('visibilitychange', () => { if (!document.hidden && !modoEj && $('modal').hidden) ver(vista); });
