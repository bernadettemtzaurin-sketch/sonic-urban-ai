// SONIC Planta — demo para piso de producción.
// Tres modos: equipo de seguridad (casco/chaleco), personal en área, verificación de instalación.
// Todo corre en el navegador con ONNX Runtime Web; nada se sube a un servidor.
import { Camera } from '../camera.js';
import { RFDetrGeneral, RFDetrPPE } from './rfdetr.js';

const CFG = {
  generalUrl: './modelos/rfdetr-nano.onnx',          // RF-DETR Nano COCO (Roboflow / onnx-community, Apache-2.0)
  eppDetUrl: './modelos/epp-rfdetr-small.onnx',      // PPE RF-DETR Small (Infra Intelligence, Apache-2.0)
  eppClsUrl: './modelos/casco-clasificador.onnx',    // clasificador de casco DINOv2 + SVM (Apache-2.0)
  ortWasm: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/',
  personConf: 0.5,
  persistence: 3,          // análisis seguidos antes de generar un evento con cámara
  dedupMs: 10000,
  emptyPostMs: 5000,       // puesto sin personal durante este tiempo → evento
  minIntervalMs: 300, maxIntervalMs: 2500
};

const ITEMS = [
  { cls: 'tv', label: 'Monitor / pantalla', on: true },
  { cls: 'keyboard', label: 'Teclado', on: true },
  { cls: 'mouse', label: 'Mouse', on: true },
  { cls: 'laptop', label: 'Laptop', on: false },
  { cls: 'cell phone', label: 'Celular / terminal', on: false },
  { cls: 'chair', label: 'Silla', on: false }
];
// Nombres en español de las 80 clases COCO del modelo general
const ES = {person:'persona',bicycle:'bicicleta',car:'auto',motorcycle:'moto',airplane:'avión',bus:'autobús',train:'tren',truck:'camión',boat:'lancha','traffic light':'semáforo','fire hydrant':'hidrante','stop sign':'alto','parking meter':'parquímetro',bench:'banca',bird:'ave',cat:'gato',dog:'perro',horse:'caballo',sheep:'oveja',cow:'vaca',elephant:'elefante',bear:'oso',zebra:'cebra',giraffe:'jirafa',backpack:'mochila',umbrella:'paraguas',handbag:'bolsa',tie:'corbata',suitcase:'maleta',frisbee:'frisbee',skis:'esquís',snowboard:'snowboard','sports ball':'balón',kite:'papalote','baseball bat':'bate','baseball glove':'guante de béisbol',skateboard:'patineta',surfboard:'tabla de surf','tennis racket':'raqueta',bottle:'botella','wine glass':'copa',cup:'taza',fork:'tenedor',knife:'cuchillo',spoon:'cuchara',bowl:'tazón',banana:'plátano',apple:'manzana',sandwich:'sándwich',orange:'naranja',broccoli:'brócoli',carrot:'zanahoria','hot dog':'hot dog',pizza:'pizza',donut:'dona',cake:'pastel',chair:'silla',couch:'sillón','potted plant':'planta',bed:'cama','dining table':'mesa',toilet:'inodoro',tv:'monitor',laptop:'laptop',mouse:'mouse',remote:'control',keyboard:'teclado','cell phone':'celular',microwave:'microondas',oven:'horno',toaster:'tostador',sink:'lavabo',refrigerator:'refrigerador',book:'libro',clock:'reloj',vase:'florero',scissors:'tijeras','teddy bear':'peluche','hair drier':'secadora',toothbrush:'cepillo'};
const es = c => ES[c] || c;
const HELP = {
  gen: 'Visión general de SONIC: reconoce 80 tipos de objetos (personas, vehículos, herramientas de oficina, equipo de cómputo…) y lleva el conteo en vivo.',
  epp: 'Revisa a cada persona: ¿trae casco y chaleco? Si alguien entra sin ellos, se registra el evento con foto.',
  zona: 'Vigila una plataforma o zona acordonada: dibuja el área con el dedo y SONIC avisa si alguien entra sin autorización o si el puesto se queda solo.',
  inst: 'El técnico apunta a la estación terminada: SONIC verifica que el equipo esté en su lugar y guarda la foto como evidencia de instalación.'
};

const $ = id => document.getElementById(id);
const video = $('video'), still = $('still'), ov = $('overlay'), octx = ov.getContext('2d');
const cam = new Camera(video);
if (window.ort) { window.ort.env.wasm.wasmPaths = window.SONIC_ORT_WASM || CFG.ortWasm; }
const general = new RFDetrGeneral(window.ort, CFG.generalUrl);
const ppe = new RFDetrPPE(window.ort, CFG.eppDetUrl, CFG.eppClsUrl);
let mode = 'gen', running = false, usingStill = false, busy = false, interval = 500;
let last = { persons: [], gen: [], epp: [], people: [] };
let zone = { x: 0.3, y: 0.25, w: 0.4, h: 0.7 };
let streak = {}, lastEvent = {}, emptySince = null, events = [];
const frameCv = document.createElement('canvas');

/* ---------- interfaz ---------- */
function setMode(m) {
  mode = m; streak = {}; emptySince = null;
  document.querySelectorAll('.modes button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  $('modeHelp').textContent = HELP[m];
  $('zonaCfg').hidden = m !== 'zona'; $('instCfg').hidden = m !== 'inst';
  document.body.classList.toggle('zona', m === 'zona');
  $('sum').hidden = m !== 'gen';
  if (m === 'epp' && ppe.status === 'pendiente' && (running || usingStill)) { say('Cargando modelo de seguridad…'); loadModels(true).then(() => { say(''); if (usingStill) analyze(); }); }
  if (usingStill) analyze(); else draw();
}
document.querySelectorAll('.modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('checklist').innerHTML = ITEMS.map((it, i) => `<label id="it${i}"><input type="checkbox" data-i="${i}" ${it.on ? 'checked' : ''}> ${it.label}</label>`).join('');
$('checklist').onchange = e => { ITEMS[e.target.dataset.i].on = e.target.checked; streak = {}; if (usingStill) analyze(); };
document.querySelectorAll('input[name=zmode]').forEach(r => r.onchange = () => { streak = {}; emptySince = null; if (usingStill) analyze(); });

function say(t, err = false) { $('msg').textContent = t; $('msg').hidden = !t; $('error').hidden = !err; if (err) $('error').textContent = t; }
function renderMods() {
  const row = (n, s, ok) => `<div><span>${n}</span><b class="${ok === true ? 'ok' : ok === false ? 'no' : 'wait'}">${ok === true ? '●' : ok === false ? '✕' : '○'} ${s}</b></div>`;
  const st = m => m.status === 'listo' ? true : m.status === 'error' ? false : null;
  const g = st(general), e = st(ppe);
  $('mods').innerHTML = row('Cámara', cam.active ? 'activa' : usingStill ? 'foto' : 'apagada', cam.active || usingStill ? true : null) +
    row('RF-DETR general (personas y equipo)', general.status, g) +
    row('RF-DETR seguridad (casco, chaleco)', ppe.status, e) +
    [general, ppe].filter(m => m.error).map(m => `<small>${m.error}</small>`).join('');
  $('ai').textContent = g ? 'ON' : 'OFF';
}

/* ---------- modelos ---------- */
async function loadModels(needPPE) {
  const jobs = [];
  if (general.status !== 'listo' && general.status !== 'cargando…') jobs.push(general.load().catch(err => say('No se pudo cargar el modelo general: ' + err.message, true)));
  if (needPPE && ppe.status !== 'listo' && ppe.status !== 'cargando…') jobs.push(ppe.load().catch(err => say('No se pudo cargar el modelo de seguridad: ' + err.message, true)));
  renderMods(); const t = setInterval(renderMods, 500);
  await Promise.all(jobs); clearInterval(t); renderMods();
}


/* ---------- análisis ---------- */
const src = () => usingStill ? still : video;
const size = () => usingStill ? [still.width, still.height] : [video.videoWidth, video.videoHeight];
const center = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];


async function analyze() {
  if (busy) return; busy = true;
  try {
    const [w, h] = size(); if (!w || !h) return;
    frameCv.width = w; frameCv.height = h; frameCv.getContext('2d').drawImage(src(), 0, 0, w, h);
    const t0 = performance.now();
    if (mode === 'epp' && ppe.status === 'pendiente') loadModels(true);
    const gen = general.status === 'listo' ? await general.detect(frameCv, w, h) : [];
    const res = mode === 'epp' && ppe.status === 'listo' ? await ppe.detect(frameCv, w, h) : { workers: [], parts: [] };
    const ms = performance.now() - t0; $('inf').textContent = Math.round(ms);
    interval = Math.min(CFG.maxIntervalMs, Math.max(CFG.minIntervalMs, ms * 1.2));
    const persons = gen.filter(d => d.label === 'person' && d.conf >= CFG.personConf);
    last = { gen, epp: res.parts, persons, people: mode === 'epp' ? res.workers : persons };
    rules(w, h);
  } catch (err) { say('Error de análisis: ' + err.message, true); }
  finally { busy = false; draw(); }
}

function bump(key, cond) { streak[key] = cond ? (streak[key] || 0) + 1 : 0; return streak[key] >= (usingStill ? 1 : CFG.persistence); }
function emit(key, label, ok, detail) {
  const now = Date.now();
  if (!usingStill && lastEvent[key] && now - lastEvent[key] < CFG.dedupMs) return;
  lastEvent[key] = now;
  const t = document.createElement('canvas'), s = 200 / Math.max(frameCv.width, frameCv.height);
  t.width = Math.round(frameCv.width * s); t.height = Math.round(frameCv.height * s);
  const tc = t.getContext('2d'); tc.drawImage(frameCv, 0, 0, t.width, t.height); paintBoxes(tc, s, 0, 0);
  events.unshift({ time: new Date(), mode, label, ok, detail, thumb: t.toDataURL('image/jpeg', 0.7), foto: usingStill });
  if (events.length > 200) events.pop();
  renderLog();
}

function rules(w, h) {
  const P = last.people;
  if (mode === 'gen') {
    const cnt = {}; for (const d of last.gen) cnt[d.label] = (cnt[d.label] || 0) + 1;
    last.counts = cnt;
    $('sum').innerHTML = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span>${v} × ${es(k)}</span>`).join('') || '<span>Nada reconocido todavía</span>';
    if (bump('people', (cnt.person || 0) > 0)) emit('people', 'Personas detectadas', true, Object.entries(cnt).map(([k, v]) => `${v} ${es(k)}`).join(', '));
  } else if (mode === 'epp') {
    const near = P;
    const noHat = near.filter(p => p.helmet === 'off').length, noVest = near.filter(p => p.vest === 'off').length;
    if (bump('nohat', noHat > 0)) emit('nohat', 'Persona sin casco', false, `${noHat} de ${near.length} sin casco`);
    if (bump('novest', noVest > 0)) emit('novest', 'Persona sin chaleco', false, `${noVest} de ${near.length} sin chaleco`);
    if (bump('okepp', near.length > 0 && near.every(p => p.helmet === 'on' && p.vest === 'on'))) emit('okepp', 'Equipo de seguridad completo', true, `${near.length} persona(s) con casco y chaleco`);
  } else if (mode === 'zona') {
    const inside = P.filter(p => inZone(p.box, w, h)).length;
    last.inside = inside;
    const restr = document.querySelector('input[name=zmode]:checked').value === 'restringida';
    if (restr) { if (bump('enter', inside > 0)) emit('enter', 'Entrada a área restringida', false, `${inside} persona(s) dentro del área`); }
    else {
      if (inside > 0) emptySince = null; else if (emptySince === null) emptySince = Date.now();
      const empty = usingStill ? inside === 0 : emptySince !== null && Date.now() - emptySince > CFG.emptyPostMs;
      if (empty && bump('empty', true)) emit('empty', 'Puesto sin personal', false, usingStill ? 'Nadie en el puesto' : `Sin personal por más de ${CFG.emptyPostMs / 1000} s`);
      if (!empty) streak.empty = 0;
    }
  } else {
    const req = ITEMS.filter(i => i.on), seen = req.filter(i => last.gen.some(d => d.label === i.cls));
    last.seen = new Set(seen.map(i => i.cls));
    ITEMS.forEach((it, i) => $('it' + i).classList.toggle('seen', last.seen.has(it.cls)));
    if (bump('inst', req.length > 0 && seen.length === req.length)) emit('inst', 'Estación instalada', true, `Verificado: ${seen.map(i => i.label).join(', ')}`);
  }
}
// Punto de apoyo (pies): una persona está en el área si está parada dentro de ella
function inZone(b, w, h) { const z = zone, cx = (b[0] + b[2]) / 2, cy = b[3]; return cx >= z.x * w && cx <= (z.x + z.w) * w && cy >= z.y * h && cy <= (z.y + z.h) * h; }

/* ---------- dibujo ---------- */
function view() {
  const [w, h] = size(), dpr = devicePixelRatio || 1, W = ov.clientWidth, H = ov.clientHeight;
  if (ov.width !== Math.round(W * dpr) || ov.height !== Math.round(H * dpr)) { ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr); }
  const s = (usingStill ? Math.min(W / w, H / h) : Math.max(W / w, H / h)) * dpr;
  return { w, h, s, ox: (W * dpr - w * s) / 2, oy: (H * dpr - h * s) / 2, dpr };
}
function paintBoxes(c, s, ox, oy, dpr = 1) {
  const box = (b, color, text, dash) => {
    const [x1, y1, x2, y2] = b; c.strokeStyle = color; c.lineWidth = 2.5 * dpr; c.setLineDash(dash ? [6 * dpr, 4 * dpr] : []);
    c.strokeRect(ox + x1 * s, oy + y1 * s, (x2 - x1) * s, (y2 - y1) * s); c.setLineDash([]);
    if (text) { c.font = `600 ${12 * dpr}px system-ui,sans-serif`; const tw = c.measureText(text).width + 8 * dpr;
      const ty = Math.max(0, oy + y1 * s - 17 * dpr); c.fillStyle = color; c.fillRect(ox + x1 * s, ty, tw, 17 * dpr);
      c.fillStyle = '#0B1416'; c.fillText(text, ox + x1 * s + 4 * dpr, ty + 13 * dpr); }
  };
  if (mode === 'gen') {
    for (const d of last.gen) box(d.box, d.label === 'person' ? '#E8A33D' : '#8DBF6F', `${es(d.label)} ${Math.round(d.conf * 100)}%`);
  } else if (mode === 'epp') {
    for (const d of last.epp) box(d.box, d.label === 'cabeza' ? '#C9614A' : '#E8A33D', null, true);
    const m = v => v === 'on' ? '✓' : v === 'off' ? '✕' : '?';
    for (const p of last.people) {
      const bad = p.helmet === 'off' || p.vest === 'off', ok = p.helmet === 'on' && p.vest === 'on';
      box(p.box, bad ? '#C9614A' : ok ? '#8DBF6F' : '#9aa', `${m(p.helmet)} casco  ${m(p.vest)} chaleco`);
    }
  } else if (mode === 'zona') {
    const [w, h] = [frameCv.width || size()[0], frameCv.height || size()[1]];
    const restr = document.querySelector('input[name=zmode]:checked').value === 'restringida';
    const zc = restr ? (last.inside ? '#C9614A' : '#E8A33D') : (last.inside ? '#8DBF6F' : '#C9614A');
    const z = zone;
    c.fillStyle = zc + '22'; c.fillRect(ox + z.x * w * s, oy + z.y * h * s, z.w * w * s, z.h * h * s);
    box([z.x * w, z.y * h, (z.x + z.w) * w, (z.y + z.h) * h], zc, restr ? 'ÁREA ACORDONADA' : 'PUESTO', true);
    for (const p of last.persons) box(p.box, inZone(p.box, w, h) ? '#E4DCC9' : '#7f8c8d', 'persona');
  } else {
    for (const d of last.gen) {
      const it = ITEMS.find(i => i.cls === d.label);
      if (it) box(d.box, it.on ? '#8DBF6F' : '#7f8c8d', it.label);
    }
  }
}
function draw() {
  const v = view(); octx.clearRect(0, 0, ov.width, ov.height);
  if (!v.w) { $('kpi').innerHTML = ''; return; }
  paintBoxes(octx, v.s, v.ox, v.oy, v.dpr);
  const k = [];
  if (mode === 'gen') {
    const n = last.gen.length; k.push(`<span class="${n ? 'ok' : ''}">${n} objeto(s)</span>`, `<span>${last.counts?.person || 0} persona(s)</span>`);
  } else if (mode === 'epp') {
    const near = last.people;
    if (ppe.status !== 'listo') k.push(`<span class="no">Modelo de seguridad: ${ppe.status}</span>`);
    k.push(`<span>${near.length} persona(s)</span>`);
    if (near.length) { const ok = near.filter(p => p.helmet === 'on' && p.vest === 'on').length;
      k.push(`<span class="${ok === near.length ? 'ok' : 'no'}">Cumplimiento ${Math.round(100 * ok / near.length)}%</span>`); }
  } else if (mode === 'zona') {
    k.push(`<span class="${last.inside ? 'ok' : ''}">${last.inside || 0} en el área</span>`, `<span>${last.persons.length} en cámara</span>`);
  } else {
    const req = ITEMS.filter(i => i.on), n = req.filter(i => last.seen?.has(i.cls)).length;
    k.push(`<span class="${req.length && n === req.length ? 'ok' : 'no'}">Instalación ${n}/${req.length}</span>`);
  }
  $('kpi').innerHTML = k.join('');
}

/* ---------- área: dibujar arrastrando ---------- */
let dragStart = null;
function toSrc(e) { const v = view(), r = ov.getBoundingClientRect(); return [((e.clientX - r.left) * v.dpr - v.ox) / v.s / v.w, ((e.clientY - r.top) * v.dpr - v.oy) / v.s / v.h]; }
ov.addEventListener('pointerdown', e => { if (mode !== 'zona' || !size()[0]) return; dragStart = toSrc(e); ov.setPointerCapture(e.pointerId); });
ov.addEventListener('pointermove', e => {
  if (!dragStart) return; const [x, y] = toSrc(e), cl = v => Math.max(0, Math.min(1, v));
  zone = { x: cl(Math.min(x, dragStart[0])), y: cl(Math.min(y, dragStart[1])), w: Math.abs(x - dragStart[0]), h: Math.abs(y - dragStart[1]) }; draw();
});
ov.addEventListener('pointerup', () => { if (!dragStart) return; dragStart = null; if (zone.w < 0.05 || zone.h < 0.05) zone = { x: 0.3, y: 0.25, w: 0.4, h: 0.7 }; streak = {}; if (usingStill) analyze(); else draw(); });

/* ---------- eventos ---------- */
function renderLog() {
  $('count').textContent = 'Eventos: ' + String(events.length).padStart(2, '0');
  $('log').innerHTML = events.slice(0, 40).map(e => `<li><img src="${e.thumb}" alt=""><div>
    <div class="t">${e.label}<span class="tag ${e.ok ? 'ok' : 'no'}">${e.ok ? 'OK' : 'ALERTA'}</span>${e.foto ? '<span class="tag">FOTO</span>' : ''}</div>
    <div class="m">${e.detail}</div><div class="m">${e.time.toLocaleString('es-MX')}</div></div></li>`).join('');
}
$('clear').onclick = () => { events = []; renderLog(); };
$('csv').onclick = () => {
  const modo = { gen: 'SONIC general', epp: 'Casco y chaleco', zona: 'Área acordonada', inst: 'Instalación' };
  const rows = [['Fecha y hora', 'Modo', 'Evento', 'Resultado', 'Detalle'], ...events.map(e => [e.time.toLocaleString('es-MX'), modo[e.mode], e.label, e.ok ? 'OK' : 'ALERTA', e.detail])];
  const csv = '﻿' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  if (window.SONIC_SOLO_FOTO) { navigator.clipboard.writeText(csv.slice(1)).then(() => { $('csv').textContent = 'Copiado ✓'; setTimeout(() => $('csv').textContent = 'Copiar reporte', 2000); }, () => { $('csv').textContent = 'No se pudo copiar'; }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `sonic-planta-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
};

/* ---------- control ---------- */
async function loop() { if (!running) return; await analyze(); setTimeout(loop, interval); }
$('start').onclick = async () => {
  try {
    say('Activando cámara…'); usingStill = false; still.style.display = 'none'; video.style.display = 'block'; $('stage').style.aspectRatio = ''; $('stage').style.height = '';
    await cam.start(); renderMods(); say('Cargando modelos… (la primera vez tarda un poco)');
    await loadModels(mode === 'epp'); say('');
    running = true; $('live').textContent = '● EN VIVO'; $('live').className = 'live on';
    $('start').disabled = true; $('stop').disabled = false; streak = {}; loop();
  } catch (err) { say(err.message, true); }
};
$('stop').onclick = () => {
  running = false; cam.stop(); last = { persons: [], gen: [], epp: [], people: [] }; draw();
  $('live').textContent = '● OFF'; $('live').className = 'live off'; $('start').disabled = false; $('stop').disabled = true;
  say('Detenido'); renderMods();
};
$('photo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (running) $('stop').click();
  const img = await createImageBitmap(f), s = Math.min(1, 1280 / Math.max(img.width, img.height));
  still.width = Math.round(img.width * s); still.height = Math.round(img.height * s);
  still.getContext('2d').drawImage(img, 0, 0, still.width, still.height);
  usingStill = true; video.style.display = 'none'; still.style.display = 'block';
  $('stage').style.aspectRatio = `${still.width} / ${still.height}`; $('stage').style.height = 'auto';
  say('Cargando modelos…'); await loadModels(mode === 'epp'); say(''); streak = {};
  await analyze(); renderMods(); e.target.value = '';
};
addEventListener('resize', draw);
if (window.SONIC_SOLO_FOTO) {
  $('start').hidden = $('stop').hidden = true;
  $('msg').textContent = 'Toca FOTO para analizar una imagen de tu galería';
  $('csv').textContent = 'Copiar reporte';
}
setMode('gen'); renderMods(); renderLog();
