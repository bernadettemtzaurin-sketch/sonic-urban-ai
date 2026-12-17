// Vigía EPP — C Pro CD.
// Detecta a todas las personas, revisa casco y chaleco, cuenta cumplimiento,
// registra a quien no trae equipo y avisa al supervisor. Todo corre en el teléfono (ONNX Runtime Web).
import { Camera } from 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/camera.js';
import { Yolo } from 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/yolo.js';
import { RFDetrPPE, RFDetrGeneral } from 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/rfdetr.js';
import { YoloPPE, matchWorkers } from './yoloppe.js';

const ORT = window.ort;
ORT.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';

const CFG = {
  persist: 2,          // análisis seguidos sin equipo antes de registrar (cámara)
  cooldownMs: 60000,   // la misma persona no vuelve a avisar en este tiempo
  trackIoU: 0.3, trackTtlMs: 4000,
  minMs: 250, maxMs: 2000
};
const DESC = {
  rfdetr: 'RF-DETR Small entrenado para seguridad: encuentra persona, cabeza y chaleco; un segundo modelo mira solo la cabeza y decide si hay casco. Licencia Apache 2.0: se puede vender sin pagar licencia.',
  general: 'Modo general: reconoce 80 tipos de objetos (personas, vehículos, animales, herramientas, equipo de cómputo…) y los cuenta. No revisa casco ni chaleco ni registra incidencias.',
  yolo: 'YOLO26n encuentra a las personas y un YOLOv8m de seguridad (14 clases) busca casco, chaleco y su ausencia. Licencia AGPL-3.0: para venderlo cerrado se necesita licencia Enterprise de Ultralytics.'
};

const $ = id => document.getElementById(id);
const video = $('video'), still = $('still'), ov = $('overlay'), g = ov.getContext('2d');
const frame = document.createElement('canvas');
const cam = new Camera(video);
const LS = k => 'vigia-epp-' + k;
const load = (k, d) => { try { const v = localStorage.getItem(LS(k)); return v === null ? d : JSON.parse(v); } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch {} };

// ── modelos ─────────────────────────────────────────────────
const models = {
  general: { engine: new RFDetrGeneral(ORT, 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/modelos/rfdetr-nano.onnx', 0.45), ready: null },
  rfdetr: { engine: new RFDetrPPE(ORT, 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/modelos/epp-rfdetr-small.onnx', 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/modelos/casco-clasificador.onnx'), ready: null },
  yolo: {
    persons: new Yolo({ modelUrl: 'https://huggingface.co/besit/yolo-onnx/resolve/main/yolo26n.onnx', inputSize: 640, confidenceThreshold: 0.35, ortWasmPath: ORT.env.wasm.wasmPaths }, ORT),
    engine: new YoloPPE(ORT, 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/epp/modelos/epp-yolov8m.onnx'), ready: null
  }
};
let model = load('model', 'rfdetr');
function epName(m) { const e = m === 'yolo' ? models.yolo.engine.s : m === 'general' ? models.general.engine.s : models.rfdetr.engine.det; return e?._ep === 'webgpu' ? ' · acelerado' : ''; }
function ensure(m) {
  const M = models[m];
  if (!M.ready) {
    M.ready = (m === 'yolo' ? Promise.all([M.persons.load(), M.engine.load()]) : M.engine.load())
      .catch(e => { M.ready = null; throw e; });
  }
  return M.ready;
}
let heads = [], objects = [];
async function runModel(src, w, h) {
  if (model === 'general') { objects = await models.general.engine.detect(src, w, h); heads = objects.filter(o => o.label === 'person').map(o => headOf(o.box)); return []; }
  objects = [];
  if (model === 'rfdetr') { const r = await models.rfdetr.engine.detect(src, w, h); heads = r.parts.filter(p => p.label !== 'chaleco').map(p => p.box); return r.workers; }
  const M = models.yolo;
  const [gen, ppe] = [await M.persons.detect(src, w, h), await M.engine.detect(src, w, h)];
  const persons = (gen.detections || gen).filter(d => d.label === 'person' && d.conf >= 0.4);
  heads = ppe.filter(d => /casco/i.test(d.label)).map(d => d.box);
  return matchWorkers(persons, ppe);
}
// cabeza aproximada: la parte de arriba de la persona
const headOf = ([x1, y1, x2, y2]) => { const w = x2 - x1, s = Math.min(w * 0.75, (y2 - y1) * 0.24); const cx = (x1 + x2) / 2; return [cx - s / 2, y1, cx + s / 2, y1 + s]; };

// ── estado ──────────────────────────────────────────────────
let running = false, usingStill = false, busy = false, interval = 600, timer = null;
let people = [], tracks = [], nextId = 1, seen = new Set();
let log = load('log', []);
const cfg = load('cfg', { supName: '', supPhone: '', area: '', hook: '', sound: true, autoWa: false, reqHelmet: true, reqVest: true });

// ── interfaz ────────────────────────────────────────────────
function setModel(m) {
  model = m; save('model', m);
  document.querySelectorAll('[data-model]').forEach(b => b.setAttribute('aria-checked', b.dataset.model === m));
  $('mdesc').textContent = DESC[m];
  $('mstat').textContent = 'cargando…';
  tracks = []; people = []; draw(); counts();
  ensure(m).then(() => { const ep = epName(m); $('mstat').textContent = ({ rfdetr: 'RF-DETR', yolo: 'YOLO', general: 'General' })[m] + ' listo' + ep; document.body.classList.toggle('gen', m === 'general'); if (usingStill) analyze(); })
    .catch(e => { $('mstat').textContent = 'error al cargar'; say('No se pudo cargar el modelo: ' + e.message); });
}
document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => setModel(b.dataset.model));
for (const k of ['supName', 'supPhone', 'area', 'hook']) { $(k).value = cfg[k] || ''; $(k).oninput = () => { cfg[k] = $(k).value.trim(); save('cfg', cfg); }; }
for (const k of ['sound', 'autoWa', 'reqHelmet', 'reqVest']) { $(k).checked = !!cfg[k]; $(k).onchange = () => { cfg[k] = $(k).checked; save('cfg', cfg); counts(); draw(); }; }
const say = t => { $('msg').textContent = t; };

$('start').onclick = async () => {
  try {
    say('Abriendo cámara…'); await cam.start();
    usingStill = false; still.style.display = 'none'; video.style.display = 'block';
    running = true; $('start').disabled = true; $('stop').disabled = false;
    $('live').textContent = '● EN VIVO'; $('live').classList.add('on');
    await ensure(model); say(''); loop();
  } catch (e) { say('Cámara: ' + e.message); }
};
$('stop').onclick = stop;
function stop() {
  running = false; clearTimeout(timer); cam.stop();
  $('start').disabled = false; $('stop').disabled = true;
  $('live').textContent = '● OFF'; $('live').classList.remove('on');
}
$('photo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  stop();
  const img = new Image(); img.src = URL.createObjectURL(f);
  try { await img.decode(); } catch { say('No se pudo abrir esa imagen. Prueba con una foto JPG o PNG.'); e.target.value = ''; return; }
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  still.width = Math.round(img.width * k); still.height = Math.round(img.height * k);
  still.getContext('2d').drawImage(img, 0, 0, still.width, still.height);
  usingStill = true; video.style.display = 'none'; still.style.display = 'block';
  tracks = []; seen = new Set(); say('Analizando…');
  try { await ensure(model); await analyze(); say(''); } catch (err) { say('Error: ' + err.message); }
  e.target.value = '';
};

// ── análisis ────────────────────────────────────────────────
const size = () => usingStill ? [still.width, still.height] : [video.videoWidth, video.videoHeight];
async function loop() {
  if (!running) return;
  await analyze();
  timer = setTimeout(loop, interval);
}
async function analyze() {
  if (busy) return; busy = true;
  try {
    const [w, h] = size(); if (!w || !h) return;
    frame.width = w; frame.height = h; frame.getContext('2d').drawImage(usingStill ? still : video, 0, 0, w, h);
    const t0 = performance.now();
    const workers = await runModel(frame, w, h);
    const ms = performance.now() - t0; $('inf').textContent = Math.round(ms);
    interval = Math.min(CFG.maxMs, Math.max(CFG.minMs, ms * 0.5));
    people = model === 'general' ? [] : track(workers);
    counts(); draw(); if (model !== 'general') check(w, h); else listObjects();
  } catch (e) { say('Error de análisis: ' + e.message); console.error(e); }
  finally { busy = false; }
}
const iou = (a, b) => {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]), x2 = Math.min(a[2], b[2]), y2 = Math.min(a[3], b[3]);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i + 1e-6);
};
// Seguimiento sencillo por traslape: mantiene el número de cada persona entre análisis.
function track(workers) {
  const now = Date.now();
  if (usingStill) tracks = [];
  tracks = tracks.filter(t => now - t.at < CFG.trackTtlMs);
  const free = new Set(tracks);
  for (const wk of workers.sort((a, b) => b.conf - a.conf)) {
    let best = null, bi = CFG.trackIoU;
    for (const t of free) { const v = iou(t.box, wk.box); if (v > bi) { bi = v; best = t; } }
    if (best) { free.delete(best); Object.assign(best, wk, { at: now }); wk.t = best; }
    else { const t = { id: nextId++, ...wk, at: now, bad: 0, alerted: 0 }; tracks.push(t); wk.t = t; seen.add(t.id); }
  }
  return workers.map(wk => ({ ...wk, id: wk.t.id, t: wk.t }));
}
// estado de cumplimiento de una persona con lo que se exige
function status(p) {
  const req = [cfg.reqHelmet && ['helmet', 'casco'], cfg.reqVest && ['vest', 'chaleco']].filter(Boolean);
  const missing = req.filter(([k]) => p[k] === 'off').map(([, n]) => n);
  if (missing.length) return { s: 'bad', missing };
  if (req.some(([k]) => p[k] === 'unknown')) return { s: 'pend', missing: [] };
  return { s: 'ok', missing: [] };
}
function counts() {
  const st = people.map(status);
  const ok = st.filter(x => x.s === 'ok').length, bad = st.filter(x => x.s === 'bad').length, pend = st.length - ok - bad;
  $('kP').textContent = people.length; $('kOk').textContent = ok; $('kBad').textContent = bad; $('kPend').textContent = pend;
  const v = ok + bad; const pct = v ? Math.round(ok / v * 100) : null;
  $('bar').style.width = (pct ?? 0) + '%'; $('bar').style.background = pct === null ? '' : pct >= 90 ? 'var(--ok)' : pct >= 60 ? 'var(--acc)' : 'var(--bad)';
  $('pct').textContent = pct === null ? 'Cumplimiento: —' : `Cumplimiento: ${pct}% (${ok} de ${v} personas verificadas)`;
  $('kSeen').textContent = seen.size; $('kInc').textContent = log.length;
}
function draw() {
  const [w, h] = size();
  if (!w || !h) return;
  if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h; }
  g.clearRect(0, 0, w, h);
  const lw = Math.max(2, w / 320), fs = Math.max(13, w / 45);
  g.font = `600 ${fs}px Inter,sans-serif`;
  for (const o of objects) {
    const [x1, y1, x2, y2] = o.box; g.lineWidth = lw; g.strokeStyle = '#4BA3FF'; g.strokeRect(x1, y1, x2 - x1, y2 - y1);
    const label = `${es(o.label)} ${Math.round(o.conf * 100)}%`, tw = g.measureText(label).width + 10, ty = Math.max(0, y1 - fs - 8);
    g.fillStyle = '#4BA3FF'; g.fillRect(x1, ty, tw, fs + 8); g.fillStyle = '#fff'; g.fillText(label, x1 + 5, ty + fs + 1);
  }
  for (const p of people) {
    const { s, missing } = status(p), [x1, y1, x2, y2] = p.box;
    const c = s === 'ok' ? '#3BC48A' : s === 'bad' ? '#F0564A' : '#9AA7A6';
    g.lineWidth = lw * (s === 'bad' ? 1.6 : 1); g.strokeStyle = c; g.strokeRect(x1, y1, x2 - x1, y2 - y1);
    const label = `#${p.id} ${s === 'bad' ? 'SIN ' + missing.join('+').toUpperCase() : s === 'ok' ? 'OK' : '?'}`;
    const tw = g.measureText(label).width + 10, ty = Math.max(0, y1 - fs - 8);
    g.fillStyle = c; g.fillRect(x1, ty, tw, fs + 8);
    g.fillStyle = s === 'pend' ? '#111' : '#fff'; g.fillText(label, x1 + 5, ty + fs + 1);
  }
}

const ES = { person: 'persona', bicycle: 'bicicleta', car: 'carro', motorcycle: 'moto', airplane: 'avión', bus: 'autobús', train: 'tren', truck: 'camión', boat: 'lancha', 'traffic light': 'semáforo', 'fire hydrant': 'hidrante', 'stop sign': 'alto', bench: 'banca', bird: 'pájaro', cat: 'gato', dog: 'perro', horse: 'caballo', sheep: 'borrego', cow: 'vaca', elephant: 'elefante', bear: 'oso', zebra: 'cebra', giraffe: 'jirafa', backpack: 'mochila', umbrella: 'paraguas', handbag: 'bolsa', tie: 'corbata', suitcase: 'maleta', bottle: 'botella', cup: 'taza', fork: 'tenedor', knife: 'cuchillo', spoon: 'cuchara', bowl: 'tazón', chair: 'silla', couch: 'sillón', 'potted plant': 'planta', bed: 'cama', 'dining table': 'mesa', toilet: 'baño', tv: 'pantalla', laptop: 'laptop', mouse: 'mouse', remote: 'control', keyboard: 'teclado', 'cell phone': 'celular', microwave: 'microondas', oven: 'horno', sink: 'lavabo', refrigerator: 'refrigerador', book: 'libro', clock: 'reloj', vase: 'florero', scissors: 'tijeras', 'teddy bear': 'peluche', 'sports ball': 'pelota', kite: 'papalote', skateboard: 'patineta', 'wine glass': 'copa', banana: 'plátano', apple: 'manzana', orange: 'naranja', pizza: 'pizza', cake: 'pastel', donut: 'dona', sandwich: 'sándwich', carrot: 'zanahoria', broccoli: 'brócoli', 'hot dog': 'hot dog', frisbee: 'frisbee', skis: 'esquís', snowboard: 'snowboard', surfboard: 'tabla', 'tennis racket': 'raqueta', 'baseball bat': 'bate', 'baseball glove': 'guante', toaster: 'tostador', 'hair drier': 'secadora', toothbrush: 'cepillo', 'parking meter': 'parquímetro' };
const es = l => ES[l] || l;
function listObjects() {
  const c = {}; objects.forEach(o => (c[es(o.label)] = (c[es(o.label)] || 0) + 1));
  const e = Object.entries(c).sort((a, b) => b[1] - a[1]);
  $('objs').innerHTML = e.length ? e.map(([k, n]) => `<span>${n} × ${k}</span>`).join('') : '<span>Nada reconocido</span>';
  $('kP').textContent = objects.filter(o => o.label === 'person').length;
}

// ── incidencias y avisos ────────────────────────────────────
function check(w, h) {
  const now = Date.now();
  for (const p of people) {
    const { s, missing } = status(p), t = p.t;
    t.bad = s === 'bad' ? t.bad + 1 : 0;
    const need = usingStill ? 1 : CFG.persist;
    if (s === 'bad' && t.bad >= need && now - t.alerted > CFG.cooldownMs) {
      t.alerted = now;
      incident(p, missing, w, h);
    }
  }
}
// Foto de evidencia: la escena completa, con todas las caras difuminadas y la persona marcada en rojo.
function snapshot(box, w, h, label) {
  const k = Math.min(1, 640 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.drawImage(frame, 0, 0, c.width, c.height);
  const all = heads.concat(people.map(p => headOf(p.box)));
  const t = document.createElement('canvas'), tx = t.getContext('2d');
  for (const [a, b, cc, d] of all) {
    const pad = (cc - a) * 0.25, X = Math.max(0, (a - pad) * k), Y = Math.max(0, (b - pad) * k), W = Math.min(c.width - X, (cc - a + 2 * pad) * k), H = Math.min(c.height - Y, (d - b + 2 * pad) * k);
    if (W < 2 || H < 2) continue;
    t.width = Math.max(2, Math.round(W / 9)); t.height = Math.max(2, Math.round(H / 9));
    tx.imageSmoothingEnabled = true; tx.drawImage(c, X, Y, W, H, 0, 0, t.width, t.height);
    x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, X, Y, W, H); x.imageSmoothingEnabled = true;
  }
  const [x1, y1, x2, y2] = box.map(v => v * k), lw = Math.max(3, c.width / 200);
  x.lineWidth = lw; x.strokeStyle = '#F0564A'; x.strokeRect(x1, y1, x2 - x1, y2 - y1);
  const fs = Math.max(14, c.width / 40); x.font = `700 ${fs}px sans-serif`;
  const tw = x.measureText(label).width + 12, ty = Math.max(0, y1 - fs - 10);
  x.fillStyle = '#F0564A'; x.fillRect(x1, ty, tw, fs + 10); x.fillStyle = '#fff'; x.fillText(label, x1 + 6, ty + fs + 2);
  const stamp = `${fmt(Date.now())}${cfg.area ? ' · ' + cfg.area : ''} · caras difuminadas`;
  x.font = `600 ${Math.max(12, c.width / 55)}px sans-serif`; const sw2 = x.measureText(stamp).width + 12;
  x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, c.height - Math.max(12, c.width / 55) - 12, sw2, Math.max(12, c.width / 55) + 12);
  x.fillStyle = '#fff'; x.fillText(stamp, 6, c.height - 8);
  return c.toDataURL('image/jpeg', 0.72);
}
const saveLog = () => { for (let n = log.length; n >= 0; n -= 5) { try { localStorage.setItem(LS('log'), JSON.stringify(log.slice(0, n))); return; } catch {} } };
const fmt = d => new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'medium' });
function waText(ev) {
  return `⚠️ Digi-C · ${ev.area || 'Área sin nombre'}\nPersona #${ev.person} sin ${ev.missing.join(' y ')}\n${fmt(ev.at)}${cfg.supName ? `\nPara: ${cfg.supName}` : ''}`;
}
const waLink = ev => {
  const n = (cfg.supPhone || '').replace(/\D/g, '');
  return (n ? `https://wa.me/${n}` : 'https://wa.me/') + '?text=' + encodeURIComponent(waText(ev));
};
function incident(p, missing, w, h) {
  const ev = { id: Date.now().toString(36) + p.id, at: Date.now(), person: p.id, missing, area: cfg.area, model, img: snapshot(p.box, w, h, `#${p.id} SIN ${missing.join(' Y ').toUpperCase()}`), done: false, sent: null };
  log.unshift(ev); log = log.slice(0, 40); saveLog();
  renderLog(); counts();
  // aviso en pantalla
  $('aTitle').textContent = `Persona #${p.id} sin ${missing.join(' y ')}`;
  $('aText').textContent = `${ev.area || 'Área sin nombre'} · ${fmt(ev.at)}`;
  $('aWa').href = waLink(ev); $('alert').hidden = false;
  if (cfg.sound) { beep(); navigator.vibrate?.([200, 100, 200]); }
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification('Digi-C · incidencia', { body: `Persona #${p.id} sin ${missing.join(' y ')} — ${ev.area || ''}`, icon: 'icon-192.png', tag: ev.id });
      n.onclick = () => { window.focus(); window.open(waLink(ev), '_blank'); };
    } catch {}
  }
  if (cfg.autoWa && !usingStill) window.open(waLink(ev), '_blank');
  if (cfg.hook) send(ev);
}
async function send(ev) {
  try {
    const r = await fetch(cfg.hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'epp', area: ev.area, persona: ev.person, falta: ev.missing, fecha: new Date(ev.at).toISOString(), modelo: ev.model, supervisor: { nombre: cfg.supName, whatsapp: cfg.supPhone }, foto: ev.img }) });
    ev.sent = r.ok ? 'enviado' : 'error ' + r.status;
  } catch (e) { ev.sent = 'sin conexión'; }
  save('log', log); renderLog();
}
let actx;
function beep() {
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), v = actx.createGain();
    o.type = 'square'; o.frequency.value = 880; v.gain.value = 0.08;
    o.connect(v).connect(actx.destination); o.start(); o.frequency.setValueAtTime(660, actx.currentTime + 0.15); o.stop(actx.currentTime + 0.35);
  } catch {}
}
$('aClose').onclick = () => { $('alert').hidden = true; };
$('perm').onclick = async () => {
  if (!('Notification' in window)) return alert('Este navegador no permite notificaciones.');
  const r = await Notification.requestPermission();
  $('perm').textContent = r === 'granted' ? 'Notificaciones activas ✓' : 'Notificaciones bloqueadas';
};
$('test').onclick = () => {
  const ev = { at: Date.now(), person: 0, missing: ['casco'], area: cfg.area };
  window.open(waLink(ev).replace(encodeURIComponent('Persona #0 sin casco'), encodeURIComponent('Prueba de aviso: así llegarán las incidencias')), '_blank');
  if (cfg.sound) { beep(); navigator.vibrate?.(200); }
};

// ── bitácora ────────────────────────────────────────────────
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function renderLog() {
  $('logN').textContent = log.length ? `· ${log.length} (${log.filter(e => !e.done).length} sin atender)` : '';
  $('log').innerHTML = log.length ? log.map((e, i) => `<div class="ev ${e.done ? 'done' : ''}">
    <img src="${e.img}" alt="Persona #${e.person}" data-big="${i}">
    <div><b>Persona #${e.person} sin ${esc(e.missing.join(' y '))}</b><span>${fmt(e.at)} · ${esc(e.area || 'Área sin nombre')} · ${e.model === 'yolo' ? 'YOLO' : 'RF-DETR'}${e.sent ? ' · servidor: ' + esc(e.sent) : ''}</span></div>
    <div class="row" style="flex-direction:column"><a class="btn sm" href="${waLink(e)}" target="_blank" rel="noopener">WhatsApp</a><button data-done="${i}" class="sm">${e.done ? 'Reabrir' : 'Atendida'}</button></div>
  </div>`).join('') : '<p class="help">Sin incidencias todavía.</p>';
  $('log').querySelectorAll('[data-done]').forEach(b => b.onclick = () => { const e = log[+b.dataset.done]; e.done = !e.done; saveLog(); renderLog(); });
  $('log').querySelectorAll('[data-big]').forEach(im => im.onclick = () => { const e = log[+im.dataset.big]; $('bigImg').src = e.img; $('bigDl').href = e.img; $('bigDl').download = `incidencia-${e.id}.jpg`; $('big').hidden = false; });
}
$('csv').onclick = () => {
  const rows = [['fecha', 'area', 'persona', 'falta', 'modelo', 'atendida', 'servidor']].concat(log.map(e => [new Date(e.at).toISOString(), e.area, e.person, e.missing.join(' y '), e.model, e.done ? 'sí' : 'no', e.sent || '']));
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = `vigia-epp-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
};
$('clear').onclick = () => {
  if (!confirm('¿Borrar la bitácora y poner los contadores en cero?')) return;
  log = []; saveLog(); tracks = []; people = []; seen = new Set(); nextId = 1; objects = [];
  renderLog(); counts(); draw(); $('alert').hidden = true;
};
$('bigClose').onclick = () => { $('big').hidden = true; };

renderLog(); setModel(model);
