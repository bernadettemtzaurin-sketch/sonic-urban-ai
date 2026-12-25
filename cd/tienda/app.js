// CEREBRO: qué pasa en la tienda, con las cámaras que ya tiene. Todo corre en el dispositivo y solo guarda conteos.
import { $, esc, diaDe, diaTexto, uid, leer, guardar, base, toast, pestanas, descargar, csv, barras, instalable } from '../comun/util.js';
import { Fuente, despierta, ayudaCamara, bajar } from '../comun/fuente.js';
import { RFDetrGeneral } from '../../planta/rfdetr.js';
import { Motor, diaVacio, sumar, lecturaHoraria, COLS, FILS } from './motor.js';
import { Tienda, ZONAS_SIM, TURNOS_SIM } from './sim.js';

const ORT = window.ort; if (ORT) ORT.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const K = 'cd-tda-', db = base('cd-tienda', 'dias'), SIM = { id: 'sim', nombre: 'Tienda simulada', zonas: ZONAS_SIM };
let cams = leer(K + 'cams', [{ id: 'c1', nombre: 'Cámara de la tienda', zonas: [] }]), camId = location.hash === '#simulacion' ? 'sim' : leer(K + 'cam', 'c1'), cfg = leer(K + 'cfg', { filaMax: 3, av: {} }), turnos = leer(K + 'turnos', {});
const cam = () => (camId === 'sim' ? SIM : cams.find(c => c.id === camId) || (camId === 'sim' ? SIM : cams[0])), esSim = () => cam() === SIM, tur = () => turnos[cam().id] || (esSim() ? TURNOS_SIM : []);
let dia = diaDe(), reg = null, vista = 'camara', corrida = 0, motor = null, vistos = [], sim = null;
const TIPOS = { puerta: ['Puerta', '#C1121F', 'línea'], fila: ['Fila', '#8F5600', 'área'], caja: ['Cliente en caja', '#187A49', 'área'], puesto: ['Puesto de quien cobra', '#5B3FA8', 'área'], zona: ['Exhibición o pasillo', '#1F5FAD', 'área'] };
const minu = s => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60) % 60).padStart(2, '0')} min`), por = (a, b) => (b ? Math.round(a / b * 100) + '%' : 'Sin dato');

// ── datos del día ──
async function traer() { reg = (await db.uno(`${cam().id}|${dia}`).catch(() => null)) || { id: `${cam().id}|${dia}`, dia: diaVacio(), tickets: '' }; }
let ultG = 0; const salvar = async (ya) => { if (!ya && Date.now() - ultG < 8000) return; ultG = Date.now(); try { await db.poner(reg); } catch { toast('No se pudo guardar el día: revisa el espacio.'); } };

// ── imagen ──
const fu = new Fuente($('video'), $('foto')), capa = $('capa'), g = capa.getContext('2d'), cuadro = document.createElement('canvas');
const estado = t => { $('estado').textContent = t || ''; };
let red; const modelo = () => { if (!ORT) return Promise.reject(new Error('No se pudo descargar el motor de análisis. Revisa la señal y vuelve a abrir la app.')); return red ||= (async () => { const m = new RFDetrGeneral(ORT, '../../planta/modelos/rfdetr-nano.onnx', .4); await m.load(); return m; })().catch(e => { red = null; throw e; }); };
const tam = () => (esSim() ? [1280, 720] : fu.tipo ? fu.tam : [1280, 720]);
function plano(x, w, h) {
  x.fillStyle = '#F2F4F8'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h * .9); x.fillStyle = '#C9D1DC';
  for (const r of [[.03, .12, .02, .50], [.09, .12, .14, .09], [.09, .24, .02, .02], [.40, .10, .14, .08], [.62, .275, .34, .045]]) x.fillRect(r[0] * w, r[1] * h, r[2] * w, r[3] * h);
  x.fillStyle = '#8A94A5'; x.fillRect(0, h * .895, w * .4, h * .01); x.fillRect(w * .6, h * .895, w * .4, h * .01);
}
function dibujaZonas(x, w, h, conNombre = true) {
  const fs = Math.max(12, w / 62); x.font = `600 ${fs}px Montserrat,sans-serif`; x.lineWidth = Math.max(2, w / 520);
  for (const z of cam().zonas) {
    const c = TIPOS[z.tipo][1]; x.strokeStyle = c; x.fillStyle = c + '1F'; let px, py;
    if (z.tipo === 'puerta') { const [a, b] = [z.a, z.b].map(p => [p[0] * w, p[1] * h]); x.lineWidth *= 2; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); x.lineWidth /= 2;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = (z.inv ? -1 : 1) * h * .07, n = [-(b[1] - a[1]) / L * s, (b[0] - a[0]) / L * s], e = [m[0] + n[0], m[1] + n[1]], an = Math.atan2(n[1], n[0]);
      x.beginPath(); x.moveTo(...m); x.lineTo(...e); x.lineTo(e[0] - 12 * Math.cos(an - .5), e[1] - 12 * Math.sin(an - .5)); x.moveTo(...e); x.lineTo(e[0] - 12 * Math.cos(an + .5), e[1] - 12 * Math.sin(an + .5)); x.stroke(); px = b[0] + 6; py = b[1] - 6; }
    else { const [a, b, d, e] = z.r; x.fillRect(a * w, b * h, (d - a) * w, (e - b) * h); x.strokeRect(a * w, b * h, (d - a) * w, (e - b) * h); px = a * w + 5; py = b * h + fs + 3; }
    if (conNombre) { x.lineWidth = 3; x.strokeStyle = '#fff'; x.strokeText(z.nombre, px, py); x.lineWidth = Math.max(2, w / 520); x.fillStyle = c; x.fillText(z.nombre, px, py); }
  }
}
function pintar() {
  const [w, h] = tam(), activo = esSim() || !!fu.tipo; $('stage').classList.toggle('vacio', !activo); $('msg').textContent = ''; $('invita').textContent = cam().zonas.length ? 'Cuenta entradas, fila y caja sin reconocer caras.' : 'Al abrirla, marca sobre la imagen la puerta, la fila y la caja.';
  if (!w) return; $('stage').style.aspectRatio = `${w}/${h}`; if (capa.width !== w || capa.height !== h) { capa.width = w; capa.height = h; } g.clearRect(0, 0, w, h);
  if (esSim()) plano(g, w, h); if (activo) dibujaZonas(g, w, h);
  for (const t of vistos) { const [a, b, c, d] = t.box, staff = t.personal || t.enPuesto; g.strokeStyle = g.fillStyle = staff ? '#5B3FA8' : '#14213D'; g.lineWidth = Math.max(2, w / 420);
    if (esSim()) { const x = (a + c) / 2 * w, y = d * h; g.beginPath(); g.arc(x, y - h * .062, h * .016, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - h * .017, y - h * .042, h * .034, h * .042, 6); g.fill(); } else { g.strokeRect(a * w, b * h, (c - a) * w, (d - b) * h); } }
  if (trazo) { g.strokeStyle = TIPOS[trazo.tipo][1]; g.lineWidth = 4; const [a, b] = [trazo.a, trazo.b].map(p => [p[0] * w, p[1] * h]); g.beginPath(); if (trazo.tipo === 'puerta') { g.moveTo(...a); g.lineTo(...b); } else g.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.stroke(); }
  const e = motor?.estado; $('vCli').textContent = e?.clientes || 0; $('vFila').textContent = e?.fila || 0; $('vEnt').textContent = Object.values(reg?.dia.h || {}).reduce((s, x) => s + x.ent, 0);
  const ps = Object.entries(e?.puestos || {}); $('vCaja').textContent = ps.length ? ps.map(([n, v]) => `${n}: ${v ? 'atendida' : 'sola'}`).join(' · ') : 'Sin dato';
  const al = e?.sola ? 'Hay fila y nadie en caja' : e?.larga ? `Fila de ${e.fila} personas` : ''; $('aviso').hidden = !al || !corrida || !corriendo; $('aviso').textContent = al;
}
let corriendo = false;
const nuevo = async () => { corrida++; corriendo = true; await traer(); motor = new Motor({ zonas: cam().zonas, dia: reg.dia, filaMax: +cfg.filaMax }); vistos = []; botones(); return corrida; };
async function detener() { const estaba = corriendo; corrida++; corriendo = false; motor?.fin(); motor = null; vistos = []; fu.parar(); if (estaba) await salvar(true); botones(); pintar(); despierta(false); }
function botones() { $('ctlSim').hidden = !esSim(); $('bParar').hidden = esSim() || !corriendo; $('sPlay').textContent = corriendo ? 'Pausar' : sim ? 'Seguir' : 'Ver la simulación'; $('cZonas').hidden = esSim(); }

// ── simulación ──
async function empezarSim() { dia = diaDe(); $('dia').value = dia; await traer(); reg.dia = diaVacio(); reg.tickets = ''; sim = new Tienda(7); corrida++; corriendo = true; motor = new Motor({ zonas: ZONAS_SIM, dia: reg.dia, filaMax: +cfg.filaMax }); botones(); return corrida; }
$('sPlay').onclick = async () => {
  if (corriendo) { corrida++; corriendo = false; await salvar(true); return botones(); }
  let yo; if (sim && motor) { yo = ++corrida; corriendo = true; botones(); } else yo = await empezarSim();
  const tic = () => { if (yo !== corrida) return; for (let i = 0; i < 8; i++) { sim.paso(.25); vistos = motor.paso(sim.cajas(), sim.ms); } pintar(); estado(`Hora simulada: ${new Date(sim.ms).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })} Corre a alta velocidad.`); salvar(); if (sim.ms >= sim.fin) return cerrarSim(); setTimeout(tic, 66); }; tic();
};
async function cerrarSim() { motor.fin(); corrida++; corriendo = false; sim = null; motor = null; vistos = []; await salvar(true); botones(); pintar(); estado('Día simulado listo. Míralo en Día, Recorrido y Horarios.'); }
$('sFin').onclick = async () => {
  const yo = sim && motor ? ++corrida : await empezarSim(); corriendo = true; estado('Simulando…');
  while (sim.ms < sim.fin) { for (let i = 0; i < 4000 && sim.ms < sim.fin; i++) { sim.paso(.5); vistos = motor.paso(sim.cajas(), sim.ms); } await new Promise(r => setTimeout(r)); if (yo !== corrida) return; }
  await cerrarSim(); ir('hoy');
};

// ── cámara y grabación ──
async function mirar(ms, yo) {
  const [w, h] = fu.tam; if (!w) return 0; const t0 = performance.now(); cuadro.width = w; cuadro.height = h; cuadro.getContext('2d').drawImage(fu.el, 0, 0, w, h);
  const r = (await (await modelo()).detect(cuadro, w, h)).filter(d => d.label === 'person'); if (yo !== corrida) return 0;
  // sin repetir a la misma persona
  const ok = []; for (const d of r) { const b = d.box; if (!ok.some(o => { const i = Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])); return i / ((b[2] - b[0]) * (b[3] - b[1]) + (o[2] - o[0]) * (o[3] - o[1]) - i) > .6; })) ok.push(b); }
  if (diaDe(ms) !== dia) { motor.fin(); await salvar(true); dia = diaDe(ms); $('dia').value = dia; await traer(); motor = new Motor({ zonas: cam().zonas, dia: reg.dia, filaMax: +cfg.filaMax }); }
  vistos = motor.paso(ok.map(b => [b[0] / w, b[1] / h, b[2] / w, b[3] / h]), ms); pintar(); salvar(); return performance.now() - t0;
}
const PREP = 'Preparando la detección…';
async function preparar(yo) { estado(PREP); await bajar(['../../planta/modelos/rfdetr-nano.onnx'], p => { if (yo !== corrida) return; $('baja').hidden = false; $('baja').firstChild.style.width = p + '%'; estado(`Descargando la detección, ${p}%. Solo pasa la primera vez.`); }).finally(() => { $('baja').hidden = true; }); if (yo === corrida) estado(PREP); await modelo(); }
async function camara(id) {
  $('ayuda').hidden = $('bOtra').hidden = true;
  await detener(); dia = diaDe(); $('dia').value = dia; const yo = await nuevo();
  try {
    estado('Abriendo cámara…'); await fu.camara(id); if (yo !== corrida) return; pintar(); despierta(true);
    const cs = await fu.lista(); $('wCual').hidden = cs.length < 2; $('cual').innerHTML = cs.map((c, i) => `<option value="${esc(c.deviceId)}" ${c.deviceId === fu.s?.getVideoTracks()[0]?.getSettings().deviceId ? 'selected' : ''}>${esc(c.label || 'Cámara ' + (i + 1))}</option>`).join('');
  } catch (e) { if (yo === corrida) { await detener(); estado(''); ayudaCamara($('ayuda'), e, () => camara(id)); } return; }
  medir(yo);
}
// Si falla la detección, la cámara se queda abierta y se puede reintentar
async function medir(yo) {
  try {
    await preparar(yo); let med = 0;
    while (yo === corrida) { const t = await mirar(Date.now(), yo); if (yo !== corrida) break; med = med ? med * .8 + t * .2 : t; estado(med > 600 ? `Este dispositivo tarda ${(med / 1000).toFixed(1)} s por revisión: el conteo de entradas puede fallar. Úsalo para probar, o analiza una grabación.` : `Midiendo en vivo, ${(1000 / Math.max(med, 250)).toFixed(1)} revisiones por segundo.`); await new Promise(r => setTimeout(r, Math.max(10, 250 - t))); }
  } catch (e) { if (yo === corrida) { estado('La cámara está abierta, pero no se pudo preparar la detección. ' + (navigator.onLine ? e.message : 'No hay señal.')); $('bOtra').hidden = false; } }
}
$('bCam').onclick = () => camara(); $('bOtra').onclick = () => { $('bOtra').hidden = true; medir(corrida); }; $('bSim').onclick = async () => { await cambiaCam('sim'); $('sPlay').click(); }; $('sCam').onclick = () => cambiaCam(cams[0].id); $('cual').onchange = () => camara($('cual').value); $('bParar').onclick = async () => { await detener(); estado('Detenido. Lo medido quedó guardado.'); };
$('bVideo').onclick = () => $('inVideo').click(); let arch;
$('inVideo').onchange = async e => {
  arch = e.target.files[0]; e.target.value = ''; if (!arch) return; await detener();
  try { await fu.grabacion(arch); await fu.ir(Math.min(1, fu.duracion / 2)); pintar(); const d = new Date(arch.lastModified - fu.duracion * 1000); $('gIni').value = d.toLocaleString('sv-SE').replace(' ', 'T').slice(0, 19); $('fGrab').hidden = false; estado(cam().zonas.length ? '' : 'Antes de analizar, marca abajo la puerta, la fila y la caja sobre la imagen.'); } catch (err) { estado(err.message); }
};
$('gNo').onclick = () => { $('fGrab').hidden = true; detener(); estado(''); };
$('fGrab').onsubmit = async e => {
  e.preventDefault(); const ini = +new Date($('gIni').value); if (!ini) return; if (!cam().zonas.length && !confirm('No has marcado zonas: solo se verá el recorrido, sin entradas ni fila. ¿Seguir?')) return;
  $('fGrab').hidden = true; dia = diaDe(ini); $('dia').value = dia; const yo = await nuevo();
  try { await preparar(yo); despierta(true); const t0 = Date.now(), D = fu.duracion;
    for (let s = 0; s < D && yo === corrida; s += .5) { await fu.ir(s); await mirar(ini + s * 1000, yo); const f = (Date.now() - t0) / (s + .5) * (D - s) / 60000; if (yo === corrida) estado(`${Math.round(s / D * 100)}% analizado. Faltan unos ${Math.max(1, Math.round(f))} min.`); }
    if (yo === corrida) { await detener(); estado('Grabación analizada. El resultado está en Día.'); ir('hoy'); }
  } catch (err) { if (yo === corrida) { await detener(); estado(err.message); } }
};

// ── zonas ──
let trazo = null, pone = null;
const punto = e => { const r = capa.getBoundingClientRect(), [w, h] = tam(), k = Math.min(r.width / w, r.height / h), ox = (r.width - w * k) / 2, oy = (r.height - h * k) / 2, c = v => Math.max(0, Math.min(1, v)); return [c((e.clientX - r.left - ox) / (w * k)), c((e.clientY - r.top - oy) / (h * k))]; };
capa.onpointerdown = e => { if (!pone) return; capa.setPointerCapture(e.pointerId); const p = punto(e); trazo = { tipo: pone, a: p, b: p }; };
capa.onpointermove = e => { if (trazo) { trazo.b = punto(e); pintar(); } };
capa.onpointerup = () => {
  if (!trazo) return; const { tipo, a, b } = trazo; trazo = null; pone = null; const r = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .05 || (tipo !== 'puerta' && (r[2] - r[0] < .02 || r[3] - r[1] < .02))) { verZonas(); pintar(); return toast('Quedó muy chica. Arrastra de una esquina a la otra.'); }
  const zs = cam().zonas, n = zs.filter(z => z.tipo === tipo).length + 1, z = { id: uid(), tipo, nombre: { puerta: 'Puerta', fila: 'Fila', caja: 'Caja ' + n, puesto: 'Puesto ' + n, zona: 'Zona ' + n }[tipo] + (n > 1 && ['puerta', 'fila'].includes(tipo) ? ' ' + n : '') };
  if (tipo === 'puerta') Object.assign(z, { a, b, inv: false }); else z.r = r; if (tipo === 'caja' || tipo === 'puesto') z.num = n; zs.push(z); guardaCams(); verZonas(); pintar();
};
const guardaCams = () => { guardar(K + 'cams', cams); if (motor) motor.zonas = cam().zonas; };
function verZonas() {
  if (esSim()) return; const zs = cam().zonas;
  $('zAyuda').textContent = pone ? (pone === 'puerta' ? 'Arrastra una línea por donde pasan los pies al entrar.' : `Arrastra un cuadro sobre el piso: ${TIPOS[pone][0].toLowerCase()}.`) : fu.tipo ? 'La flecha de la puerta indica hacia dónde se entra.' : 'Abre la cámara o una grabación para marcar sobre la imagen.';
  $('zonas').innerHTML = zs.map((z, i) => `<div class="zf"><i style="background:${TIPOS[z.tipo][1]}"></i><div><input data-zn="${i}" value="${esc(z.nombre)}" aria-label="Nombre"><span class="t">${TIPOS[z.tipo][0]}</span></div><div class="row">${z.tipo === 'puerta' ? `<button class="btn sm" data-zi="${i}">Voltear</button>` : ''}${z.num ? `<select data-zm="${i}" aria-label="Número de caja" style="width:auto">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${n === z.num ? 'selected' : ''}>Caja ${n}</option>`).join('')}</select>` : ''}<button class="btn link" data-zq="${i}">Quitar</button></div></div>`).join('');
  $('zNuevas').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button class="btn sm ${pone === k ? 'on' : ''}" data-zt="${k}" ${fu.tipo ? '' : 'disabled'}>+ ${t[0]}</button>`).join('');
  const q = (s, f) => document.querySelectorAll(`[data-${s}]`).forEach(f), cambia = () => { guardaCams(); verZonas(); pintar(); };
  q('zt', b => { b.onclick = () => { pone = pone === b.dataset.zt ? null : b.dataset.zt; verZonas(); if (pone) $('stage').scrollIntoView({ block: 'center' }); }; });
  q('zn', x => { x.onchange = () => { zs[x.dataset.zn].nombre = x.value.trim() || 'Zona'; cambia(); }; }); q('zi', b => { b.onclick = () => { zs[b.dataset.zi].inv = !zs[b.dataset.zi].inv; cambia(); }; });
  q('zm', s => { s.onchange = () => { zs[s.dataset.zm].num = +s.value; cambia(); }; }); q('zq', b => { b.onclick = () => { zs.splice(+b.dataset.zq, 1); cambia(); }; });
}

// ── pantallas ──
const vacio = t => `<h1>${t}</h1><p class="card help">Todavía no hay datos de este día. ${esSim() ? 'En Cámara, toca «Simular el día completo».' : 'Abre la cámara o analiza una grabación.'}</p>`;
const horas = () => Object.keys(reg.dia.h).map(Number).filter(h => reg.dia.h[h].seg > 5).sort((a, b) => a - b);
const rango = () => { const h = horas(); return h.length ? Array.from({ length: h.at(-1) - h[0] + 1 }, (_, i) => h[0] + i) : []; };
function hallazgos(r) {
  const o = [], L = lecturaHoraria(reg.dia, tur());
  if (r.solaSeg > 60) { const p = L.reduce((a, b) => (b.sola > a.sola ? b : a)); o.push(['bad', `La caja estuvo sola con fila ${minu(r.solaSeg)}`, `Sobre todo de ${p.h}:00 a ${p.h + 1}:00. Cubrir ese hueco es lo primero.`]); }
  if (r.sinAtender) o.push(['bad', `${r.sinAtender} ${r.sinAtender === 1 ? 'persona hizo fila y se fue' : 'personas hicieron fila y se fueron'} sin pasar a caja`, 'Esperaron más de un minuto.']);
  const s = L.filter(x => x.lee[1] === 'Falta gente'); if (s.length) o.push(['w', `Falta gente en caja a las ${s.map(x => x.h + ':00').join(', ')}`, 'Quien hizo fila esperó más de 3 minutos en promedio.']);
  const z = cam().zonas.filter(z => z.tipo === 'zona' && r.z[z.id]).sort((a, b) => r.z[b.id].vis - r.z[a.id].vis)[0]; if (z) o.push(['', `«${esc(z.nombre)}» es la zona más visitada`, `${r.z[z.id].vis} visitas, ${minu(r.z[z.id].seg / r.z[z.id].vis)} cada una en promedio.`]);
  return o;
}
function verHoy() {
  const hs = rango(), r = sumar(reg.dia, cam().zonas); if (!hs.length) return ($('hoy').innerHTML = vacio('Resumen del día'));
  const serv = Object.values(r.c).reduce((a, c) => a + c.serv, 0), hay = t => cam().zonas.some(z => z.tipo === t), tk = +reg.tickets || 0;
  $('hoy').innerHTML = `<div><h1>Resumen del día</h1><p class="help">${diaTexto(dia)} · ${(r.seg / 3600).toFixed(1)} horas medidas${esSim() ? ' · simulación' : ''}</p></div>
   ${hallazgos(r).map(([c, t, d]) => `<div class="note ${c}"><b>${t}</b><br>${d}</div>`).join('')}
   <div class="kpis"><div class="kpi"><span>Entradas</span><b>${hay('puerta') ? r.ent : 'Sin puerta'}</b><small>${hay('puerta') ? r.sal + ' salidas' : 'Márcala en Cámara'}</small></div><div class="kpi"><span>Atendidos en caja</span><b>${serv}</b><small>${r.ent ? por(serv, r.ent) + ' de quienes entraron' : ''}</small></div><div class="kpi"><span>Espera en la fila</span><b>${r.esperas ? minu(r.esperaSeg / r.esperas) : '0 s'}</b><small>promedio de ${r.esperas} que hicieron fila</small></div><div class="kpi"><span>Fila más larga</span><b>${r.filaMax}</b><small>personas</small></div></div>
   ${hay('puerta') ? '<div class="card"><h2>Entradas por hora</h2><div id="gE"></div></div>' : ''}
   <div class="card"><h2>Compras</h2><label class="f">Tickets del día según el punto de venta<input id="tk" inputmode="numeric" value="${esc(reg.tickets)}" placeholder="Escríbelos al cierre"></label>${tk && r.ent ? `<p><b>${por(tk, r.ent)}</b> de las entradas terminó en ticket (${tk} de ${r.ent}).</p>` : '<p class="help">La cámara no sabe quién compró; con los tickets se calcula qué parte de las entradas termina en compra.</p>'}</div>
   ${reg.dia.alertas.length ? `<details class="card"><summary>Avisos del día (${reg.dia.alertas.length})</summary><table><tbody>${reg.dia.alertas.map(a => `<tr><td>${new Date(a.ms).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}</td><td>${esc(a.t)}</td></tr>`).join('')}</tbody></table></details>` : ''}
   <div class="row"><button class="btn" id="xCsv">Descargar CSV</button><button class="btn link" id="xDia">Borrar este día</button></div>`;
  if ($('gE')) barras($('gE'), hs.map(h => ({ x: `${h}:00`, c: h, v: reg.dia.h[h]?.ent || 0, h })), { nombre: 'entradas', detalle: d => { const x = reg.dia.h[d.h]; return x ? `<b>${d.h}:00 a ${d.h + 1}:00.</b> ${x.ent} entradas, ${x.esperas} hicieron fila${x.esperas ? ' y esperaron ' + minu(x.esperaSeg / x.esperas) : ''}. Fila más larga: ${x.filaMax}.${x.solaSeg > 30 ? ' Caja sola con fila: ' + minu(x.solaSeg) + '.' : ''}` : 'Sin datos.'; } });
  $('tk').onchange = async () => { reg.tickets = $('tk').value.replace(/\D/g, ''); await salvar(true); verHoy(); };
  $('xCsv').onclick = () => descargar(`tienda-${esSim() ? 'simulacion-' : ''}${dia}.csv`, csv([['hora', 'entradas', 'salidas', 'hicieron_fila', 'espera_promedio_s', 'fila_maxima', 'sin_atender', 'caja_sola_con_fila_s', 'atendidos_en_caja']].concat(hs.map(h => { const x = reg.dia.h[h]; return x ? [h + ':00', x.ent, x.sal, x.esperas, x.esperas ? Math.round(x.esperaSeg / x.esperas) : 0, x.filaMax, x.sinAtender, Math.round(x.solaSeg), Object.values(x.c).reduce((a, c) => a + c.serv, 0)] : [h + ':00']; }))));
  $('xDia').onclick = async () => { if (confirm('¿Borrar los datos de este día y esta cámara?')) { await detener(); await db.quitar(reg.id); await traer(); verHoy(); } };
}
function verFlujo() {
  const r = sumar(reg.dia, cam().zonas); if (!horas().length) return ($('flujo').innerHTML = vacio('Recorrido'));
  const zs = cam().zonas.filter(z => z.tipo === 'zona' && r.z[z.id]).sort((a, b) => r.z[b.id].vis - r.z[a.id].vis), mx = Math.max(1, ...zs.map(z => r.z[z.id].vis)), pasos = Object.entries(reg.dia.pasos).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $('flujo').innerHTML = `<div><h1>Recorrido</h1><p class="help">Dónde pasan más tiempo los clientes. No incluye a quien cobra.</p></div>
   <div class="card"><canvas id="mapa" class="mapa" width="1280" height="720" role="img" aria-label="Mapa de calor de la tienda"></canvas><div class="esc">Menos tiempo <i></i> Más tiempo</div></div>
   ${zs.length ? `<div class="card"><h2>Zonas que visitan</h2>${zs.map(z => `<div class="hbar"><div class="row top" style="height:auto;background:none;overflow:visible"><b>${esc(z.nombre)}</b><span class="help">${r.z[z.id].vis} visitas · ${minu(r.z[z.id].seg / r.z[z.id].vis)} cada una</span></div><div><i style="width:${r.z[z.id].vis / mx * 100}%"></i></div></div>`).join('')}</div>` : ''}
   ${pasos.length ? `<div class="card"><h2>De dónde a dónde van</h2><table><thead><tr><th>Camino</th><th class="num">Veces</th></tr></thead><tbody>${pasos.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  const c = $('mapa'), x = c.getContext('2d'), w = c.width, h = c.height, m = reg.dia.mapa, orden = m.filter(v => v > 0).sort((a, b) => a - b), top = orden[Math.floor(orden.length * .97)] || 1;
  if (esSim()) plano(x, w, h); else { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
  m.forEach((v, i) => { if (!v) return; const q = Math.min(1, Math.sqrt(v / top)), mix = (a, b) => Math.round(a + (b - a) * q); x.fillStyle = `rgba(${mix(200, 15)},${mix(220, 58)},${mix(244, 114)},.85)`; x.fillRect((i % COLS) * w / COLS + 1, Math.floor(i / COLS) * h / FILS + 1, w / COLS - 2, h / FILS - 2); });
  dibujaZonas(x, w, h);
}
const hm = v => (v == null ? '' : `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.round(v % 1 * 60)).padStart(2, '0')}`), aH = s => (s ? +s.slice(0, 2) + s.slice(3) / 60 : null);
function verHorarios() {
  const L = lecturaHoraria(reg.dia, tur()).filter(x => reg.dia.h[x.h].seg > 5), T = tur();
  const porTurno = T.map(t => { const r = sumar(reg.dia, cam().zonas, Object.keys(reg.dia.h).filter(h => +h >= Math.floor(t.ini) && +h < t.fin)), c = r.c[t.num]; return { t, c }; });
  $('horarios').innerHTML = `<div><h1>Horarios</h1><p class="help">Lo planeado contra lo que se vio en caja.</p></div>
   ${L.length ? `<div class="card"><h2>Hora por hora</h2><div class="scroll"><table><thead><tr><th>Hora</th><th>Lectura</th><th class="num">Entradas</th><th class="num">Espera</th><th class="num">Cajas planeadas</th><th class="num">Cajas atendidas</th></tr></thead><tbody>${L.map(x => `<tr><td>${x.h}:00</td><td><span class="pill ${x.lee[0]}">${x.lee[1]}</span></td><td class="num">${x.ent}</td><td class="num">${x.espera ? minu(x.espera) : 'Sin fila'}</td><td class="num">${+x.plan.toFixed(1)}</td><td class="num">${x.aten == null ? 'Sin dato' : +x.aten.toFixed(1)}</td></tr>`).join('')}</tbody></table></div></div>
   ${porTurno.some(p => p.c) ? `<div class="card"><h2>Por turno de caja</h2><div class="scroll"><table><thead><tr><th>Turno</th><th class="num">Atendidos</th><th class="num">Tiempo por cliente</th><th class="num">Puesto atendido</th></tr></thead><tbody>${porTurno.map(({ t, c }) => `<tr><td><b>${esc(t.nombre)}</b><br><span class="help">Caja ${t.num} · ${hm(t.ini)} a ${hm(t.fin)}</span></td><td class="num">${c?.serv ?? 'Sin dato'}</td><td class="num">${c?.serv ? minu(c.servSeg / c.serv) : 'Sin dato'}</td><td class="num">${c ? por(c.aten, c.obs) : 'Sin dato'}</td></tr>`).join('')}</tbody></table></div><p class="help">Un tiempo más largo puede ser una venta mejor atendida. Úsalo para acomodar turnos y descansos, no como calificación.</p></div>` : ''}` : `<p class="card help">Cuando haya datos de este día, aquí se comparan con los turnos.</p>`}
   <div class="card"><h2>Turnos planeados</h2><div>${T.map((t, i) => `<div class="turno"><div class="c"><label class="f">Turno<input data-tu="${i}:nombre" value="${esc(t.nombre)}"></label><label class="f">Caja<select data-tu="${i}:num">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === t.num ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${[['ini', 'Entra'], ['fin', 'Sale'], ['dIni', 'Descanso de'], ['dFin', 'a']].map(([k, n]) => `<label class="f">${n}<input type="time" data-tu="${i}:${k}" value="${hm(t[k])}"></label>`).join('')}</div><div><button class="btn link" data-tq="${i}">Quitar turno</button></div></div>`).join('') || '<p class="help">Agrega los turnos de caja para comparar.</p>'}</div><button class="btn" id="tN">Agregar turno</button></div>`;
  const pon = f => { const l = structuredClone(tur()); f(l); turnos[cam().id] = l; guardar(K + 'turnos', turnos); verHorarios(); };
  document.querySelectorAll('[data-tu]').forEach(e => { e.onchange = () => { const [i, k] = e.dataset.tu.split(':'), v = k === 'nombre' ? e.value.trim() || 'Turno' : k === 'num' ? +e.value : aH(e.value); if ((k === 'ini' || k === 'fin') && v == null) return verHorarios(); const t = { ...tur()[i], [k]: v }; if (t.fin <= t.ini) { toast('La salida tiene que ser después de la entrada.'); return verHorarios(); } pon(l => { l[i][k] = v; }); }; });
  document.querySelectorAll('[data-tq]').forEach(e => { e.onclick = () => pon(l => l.splice(+e.dataset.tq, 1)); }); $('tN').onclick = () => pon(l => l.push({ id: uid(), num: 1, nombre: 'Turno ' + (l.length + 1), ini: 9, fin: 14, dIni: null, dFin: null }));
}
function verAjustes() {
  $('cams').innerHTML = cams.map((c, i) => `<div class="zf"><i style="background:var(--blue)"></i><input data-cn="${i}" value="${esc(c.nombre)}" aria-label="Nombre de la cámara">${cams.length > 1 ? `<button class="btn link" data-cq="${i}">Quitar</button>` : '<span></span>'}</div>`).join('');
  document.querySelectorAll('[data-cn]').forEach(x => { x.onchange = () => { cams[x.dataset.cn].nombre = x.value.trim() || 'Cámara'; guardaCams(); listaCams(); }; });
  document.querySelectorAll('[data-cq]').forEach(x => { x.onclick = async () => { if (!confirm('¿Quitar esta cámara y sus zonas?')) return; const [c] = cams.splice(+x.dataset.cq, 1); guardar(K + 'cams', cams); if (c.id === camId) await cambiaCam('sim'); listaCams(); verAjustes(); }; });
}
$('nCam').onclick = () => { cams.push({ id: uid(), nombre: 'Cámara ' + (cams.length + 1), zonas: [] }); guardar(K + 'cams', cams); listaCams(); verAjustes(); };
$('filaMax').value = cfg.filaMax; $('filaMax').onchange = () => { cfg.filaMax = +$('filaMax').value; guardar(K + 'cfg', cfg); };
document.querySelectorAll('[data-av]').forEach(x => { x.checked = !!cfg.av[x.dataset.av]; x.onchange = () => { cfg.av[x.dataset.av] = x.checked; guardar(K + 'cfg', cfg); }; });
$('borrar').onclick = async () => { if (confirm('¿Borrar todos los días guardados? Las zonas y turnos se conservan.')) { await detener(); sim = null; await db.vaciar(); await traer(); pintar(); toast('Listo, se borraron los datos.'); } };

const listaCams = () => { $('cam').innerHTML = [...cams, SIM].map(c => `<option value="${c.id}" ${c.id === cam().id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join(''); };
async function cambiaCam(id) { await detener(); sim = null; pone = trazo = null; $('fGrab').hidden = true; $('wCual').hidden = true; camId = id; guardar(K + 'cam', id); $('esSim').hidden = !esSim(); listaCams(); await traer(); botones(); verZonas(); pintar(); estado(''); ver(vista); }
$('cam').onchange = () => cambiaCam($('cam').value);
$('dia').onchange = async () => { const d = $('dia').value; if (!d) { $('dia').value = dia; return; } if (corriendo) await detener(); sim = null; motor = null; dia = d; await traer(); botones(); pintar(); ver(vista); };
function ver(k) { vista = k; ({ hoy: verHoy, flujo: verFlujo, horarios: verHorarios, ajustes: verAjustes, camara: () => { verZonas(); pintar(); } })[k](); }
const ir = pestanas(k => ver(k));
new MutationObserver(() => vista === 'camara' && !trazo && document.activeElement?.closest?.('#zonas') == null && verZonas()).observe($('stage'), { attributes: true, attributeFilter: ['class'] });
$('dia').value = dia; instalable($('instalar')); await cambiaCam(cam().id); if (location.hash === '#simulacion') $('sPlay').click();
