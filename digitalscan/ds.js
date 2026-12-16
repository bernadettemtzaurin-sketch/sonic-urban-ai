// Digital Scan — verificación de instalaciones y comparador de modelos de visión.
// Cuatro modelos sobre la misma foto, para comparar qué detecta cada uno, cuánto tarda y si necesitó entrenamiento.
import { pipeline, RawImage, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
import { Camera } from '../camera.js';
import { RFDetrGeneral, RFDetrPPE } from '../planta/rfdetr.js';
import { Almacen, ES as ALM_ES } from '../cprocd/almacen.js';
import { COCO_ES } from './coco-es.js';

env.allowLocalModels = false;
if (window.ort) window.ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';

// Equipo por tipo de servicio: etiqueta en español y descripciones en inglés para OWL-ViT.
const PRESETS = {
  cctv: { name: 'Videovigilancia (CCTV)', items: [
    ['Cámara de seguridad', ['a security camera', 'a CCTV camera', 'a dome camera', 'a bullet camera'], true],
    ['Grabador NVR / DVR', ['a network video recorder', 'a DVR box'], false],
    ['Monitor de vigilancia', ['a computer monitor'], false],
    ['Cableado', ['network cables', 'a bundle of cables'], false]] },
  red: { name: 'Red y rack', items: [
    ['Rack o gabinete', ['a server rack', 'a network cabinet'], true],
    ['Switch de red', ['a network switch', 'an ethernet switch'], true],
    ['Patch panel', ['a patch panel'], false],
    ['Router / firewall', ['a router', 'a network router'], false],
    ['Access point Wi-Fi', ['a wifi access point', 'a ceiling access point'], false],
    ['Cableado ordenado', ['network cables', 'ethernet cables'], true]] },
  servidor: { name: 'Servidor y energía', items: [
    ['Servidor', ['a server', 'a rack server'], true],
    ['No-break / UPS', ['a UPS battery backup', 'an uninterruptible power supply'], true],
    ['Regleta / PDU', ['a power strip', 'a power distribution unit'], false],
    ['Tablero eléctrico', ['an electrical panel'], false]] },
  acceso: { name: 'Control de acceso', items: [
    ['Lector biométrico', ['a fingerprint reader', 'a biometric scanner'], true],
    ['Lector de tarjeta / teclado', ['a card reader', 'an access control keypad'], false],
    ['Puerta o torniquete', ['a door', 'a turnstile'], false],
    ['Cámara de seguridad', ['a security camera'], false]] }
};

// Los cuatro modelos. Cada uno devuelve [{label, score, box:[x1,y1,x2,y2]}].
const M = {
  owl: { name: 'OWL-ViT', who: 'Google', lic: 'Apache 2.0', train: 'Sin entrenar: busca lo que le escribes', mb: 155,
    desc: 'Encuentra cualquier objeto por su descripción. Sirve para probar ideas nuevas sin entrenar; es más lento y menos preciso que un modelo entrenado.',
    status: 'pendiente', obj: null,
    async load() { this.obj = await pipeline('zero-shot-object-detection', 'Xenova/owlvit-base-patch32', { dtype: 'q8', device: 'wasm',
      progress_callback: p => { if (p.status === 'progress' && p.file?.endsWith('.onnx')) { this.status = `descargando ${Math.round(p.progress)}%`; renderMods(); } } }); },
    async run(c) {
      const prompts = [...new Set(items.flatMap(it => it.prompts))];
      const out = await this.obj(await RawImage.fromCanvas(c), prompts, { threshold: 0.05, topk: 40 });
      return out.map(d => ({ label: items.find(it => it.prompts.includes(d.label))?.label || d.label, score: d.score, box: [d.box.xmin, d.box.ymin, d.box.xmax, d.box.ymax] }));
    } },
  rfdetr: { name: 'RF-DETR Nano', who: 'Roboflow', lic: 'Apache 2.0', train: 'Preentrenado: 80 objetos comunes (COCO)', mb: 29,
    desc: 'Modelo general de Roboflow. Se puede entrenar con fotos propias en Roboflow y el resultado queda de código abierto.',
    status: 'pendiente', obj: null,
    async load() { this.obj = new RFDetrGeneral(window.ort, '../planta/modelos/rfdetr-nano.onnx', 0.45); await this.obj.load(); },
    async run(c) { return (await this.obj.detect(c, c.width, c.height)).map(d => ({ label: COCO_ES[d.label] || d.label, score: d.conf, box: d.box })); } },
  ppe: { name: 'RF-DETR Seguridad', who: 'Infra Intelligence, sobre RF-DETR', lic: 'Apache 2.0', train: 'Entrenado para casco y chaleco', mb: 57,
    desc: 'Ejemplo de un RF-DETR afinado con fotos de obra: detecta persona, cabeza y chaleco, y un clasificador decide si hay casco.',
    status: 'pendiente', obj: null,
    async load() { this.obj = new RFDetrPPE(window.ort, '../planta/modelos/epp-rfdetr-small.onnx', '../planta/modelos/casco-clasificador.onnx'); await this.obj.load(); },
    async run(c) {
      const r = await this.obj.detect(c, c.width, c.height), m = v => v === 'on' ? '✓' : v === 'off' ? '✕' : '?';
      return r.workers.map(w => ({ label: `persona ${m(w.helmet)}casco ${m(w.vest)}chaleco`, score: w.conf, box: w.box }));
    } },
  yolo: { name: 'YOLOv8n Almacén', who: 'Ultralytics, entrenado por la comunidad', lic: 'AGPL-3.0 o licencia Ultralytics', train: 'Entrenado con un dataset de Roboflow: logística', mb: 12,
    desc: 'Modelo Ultralytics YOLO: el más ligero y rápido. Para venderlo cerrado hace falta la licencia empresarial de Ultralytics.',
    status: 'pendiente', obj: null,
    async load() { this.obj = new Almacen(window.ort, '../cprocd/modelos/almacen-yolov8n.onnx', ['forklift', 'traffic cone', 'wood pallet', 'ladder', 'truck', 'person', 'helmet', 'safety vest', 'cardboard box', 'car', 'freight container'], 0.35); await this.obj.load(); },
    async run(c) { return (await this.obj.detect(c, c.width, c.height)).map(d => ({ label: ({ helmet: 'casco', 'safety vest': 'chaleco', car: 'auto', 'freight container': 'contenedor' })[d.label] || ALM_ES[d.label] || d.label, score: d.conf, box: d.box })); } }
};

const $ = id => document.getElementById(id);
const video = $('video'), still = $('still'), ov = $('overlay'), octx = ov.getContext('2d');
const cam = new Camera(video);
let active = 'owl', preset = 'cctv', items = [], results = {}, busy = false, events = [], showing = 'still';

/* ---------- interfaz ---------- */
$('models').innerHTML = Object.entries(M).map(([k, m]) => `<label class="mcard"><input type="radio" name="model" value="${k}" ${k === active ? 'checked' : ''}>
  <b>${m.name}</b><span>${m.train}</span><small>${m.who} · ${m.lic} · ${m.mb} MB</small></label>`).join('');
document.querySelectorAll('input[name=model]').forEach(r => r.onchange = () => {
  active = r.value; $('owlOnly').hidden = active !== 'owl'; $('mdesc').textContent = M[active].desc; renderCompare(); renderMods();
  if (still.width) { if (results[active]) { draw(); renderChecks(); } else analyze([active]); }
});
$('mdesc').textContent = M[active].desc;
$('preset').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.name}</option>`).join('');
function loadPreset(k) {
  preset = k; items = PRESETS[k].items.map(([label, prompts, on]) => ({ label, prompts, on }));
  delete results.owl; renderChecks(); renderCompare(); if (still.width && active === 'owl') analyze(['owl']);
}
const sens = () => $('sens').value / 100;
// Por equipo de la lista, la mejor detección de OWL-ViT que pase la sensibilidad
function owlFound() {
  const r = results.owl?.dets || [], th = sens();
  return items.map(it => r.filter(d => d.label === it.label && d.score >= th).sort((a, b) => b.score - a.score)[0] || null);
}
function renderChecks() {
  const f = results.owl ? owlFound() : [];
  $('checklist').innerHTML = items.map((it, i) => {
    const d = f[i], st = !results.owl ? '' : d ? 'seen' : it.on ? 'miss' : '';
    return `<label class="${st}"><input type="checkbox" data-i="${i}" ${it.on ? 'checked' : ''}> ${d ? '✓ ' : ''}${esc(it.label)}${d ? `<span class="sc">${Math.round(d.score * 100)}%</span>` : ''}</label>`;
  }).join('');
}
$('checklist').onchange = e => { items[e.target.dataset.i].on = e.target.checked; renderChecks(); draw(); };
$('preset').onchange = e => loadPreset(e.target.value);
$('add').onclick = () => {
  const t = $('extra').value.trim(); if (!t) return;
  items.push({ label: t, prompts: [/^(a|an|the) /i.test(t) ? t : 'a ' + t], on: true });
  $('extra').value = ''; delete results.owl; renderChecks(); if (still.width && active === 'owl') analyze(['owl']);
};
$('sens').oninput = () => { $('sensv').textContent = `mínimo ${$('sens').value}%`; renderChecks(); draw(); renderCompare(); };
$('sens').oninput();
$('compare').onclick = () => still.width ? analyze(Object.keys(M)) : say('Primero toma o elige una foto');
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function say(t, err = false) { $('msg').textContent = t; $('msg').hidden = !t; $('error').hidden = !err; if (err) $('error').textContent = t; }
function renderMods() {
  const row = (n, s) => { const ok = s === 'listo' ? 'ok' : s === 'error' ? 'no' : 'wait'; return `<div><span>${n}</span><b class="${ok}">${ok === 'ok' ? '●' : ok === 'no' ? '✕' : '○'} ${esc(s)}</b></div>`; };
  $('mods').innerHTML = row('Cámara', cam.active ? 'activa' : 'apagada') + Object.values(M).map(m => row(m.name, m.status)).join('') +
    Object.values(M).filter(m => m.error).map(m => `<small>${esc(m.name)}: ${esc(m.error)}</small>`).join('');
  $('ai').textContent = M[active].status === 'listo' ? 'ON' : 'OFF';
}

/* ---------- análisis ---------- */
async function ensure(k) {
  const m = M[k]; if (m.status === 'listo') return;
  m.status = 'descargando…'; renderMods();
  try { await m.load(); m.status = 'listo'; m.error = ''; } catch (e) { m.status = 'error'; m.error = e.message; throw e; } finally { renderMods(); }
}
async function analyze(keys) {
  if (busy || !still.width) return; busy = true;
  try {
    for (const k of keys) {
      say(`Analizando con ${M[k].name}…`);
      try {
        await ensure(k);
        const t0 = performance.now(), dets = await M[k].run(still);
        results[k] = { dets, ms: performance.now() - t0 };
      } catch (e) { results[k] = { error: e.message }; }
      renderCompare();
      if (k === active) { draw(); renderChecks(); $('inf').textContent = Math.round(results[k].ms || 0); }
    }
    say(''); evidence(keys);
  } finally { busy = false; }
}
const shown = k => (results[k]?.dets || []).filter(d => d.score >= (k === 'owl' ? sens() : 0));
function renderCompare() {
  $('cmp').hidden = !Object.keys(results).length;
  $('cmpRows').innerHTML = Object.entries(M).map(([k, m]) => {
    const r = results[k];
    let what = '—';
    if (r?.error) what = 'Error: ' + esc(r.error);
    else if (r) { const c = {}; (k === 'owl' ? owlFound().filter(Boolean) : shown(k)).forEach(d => c[d.label] = (c[d.label] || 0) + 1); what = Object.entries(c).map(([l, n]) => `${n} ${esc(l)}`).join(', ') || 'nada'; }
    return `<tr class="${k === active ? 'sel' : ''}" data-k="${k}"><td><b>${m.name}</b><br><small>${m.train}</small></td><td>${r?.ms ? (r.ms / 1000).toFixed(1) + ' s' : '—'}</td><td>${what}</td><td><small>${m.lic}</small></td></tr>`;
  }).join('');
}
$('cmpRows').onclick = e => { const tr = e.target.closest('tr'); if (tr) document.querySelector(`input[name=model][value=${tr.dataset.k}]`).click(); };

/* ---------- dibujo ---------- */
function view() {
  const w = still.width, h = still.height, dpr = devicePixelRatio || 1, W = ov.clientWidth, H = ov.clientHeight;
  if (ov.width !== Math.round(W * dpr) || ov.height !== Math.round(H * dpr)) { ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr); }
  const s = Math.min(W / w, H / h) * dpr;
  return { s, ox: (W * dpr - w * s) / 2, oy: (H * dpr - h * s) / 2, dpr };
}
function boxesFor(k) {
  if (k !== 'owl') return shown(k).map(d => ({ ...d, col: /✕/.test(d.label) ? '#C9614A' : '#8DBF6F' }));
  return owlFound().map((d, i) => d && { ...d, col: items[i].on ? '#8DBF6F' : '#9aa' }).filter(Boolean);
}
function paint(c, s, ox, oy, dpr = 1, k = active) {
  for (const d of boxesFor(k)) {
    const [x1, y1, x2, y2] = d.box;
    c.strokeStyle = d.col; c.lineWidth = 2.5 * dpr; c.strokeRect(ox + x1 * s, oy + y1 * s, (x2 - x1) * s, (y2 - y1) * s);
    const t = `${d.label} ${Math.round(d.score * 100)}%`; c.font = `600 ${12 * dpr}px system-ui,sans-serif`;
    const tw = c.measureText(t).width + 8 * dpr, ty = Math.max(0, oy + y1 * s - 17 * dpr);
    c.fillStyle = d.col; c.fillRect(ox + x1 * s, ty, tw, 17 * dpr); c.fillStyle = '#0B1416'; c.fillText(t, ox + x1 * s + 4 * dpr, ty + 13 * dpr);
  }
}
function draw() {
  octx.clearRect(0, 0, ov.width, ov.height);
  if (showing !== 'still' || !still.width) { $('kpi').innerHTML = ''; return; }
  const v = view(); paint(octx, v.s, v.ox, v.oy, v.dpr);
  const k = [`<span>${M[active].name}</span>`];
  if (active === 'owl') { const req = items.filter(i => i.on), f = owlFound(), n = items.filter((it, i) => it.on && f[i]).length;
    if (req.length && results.owl) k.push(`<span class="${n === req.length ? 'ok' : 'no'}">Instalación ${n}/${req.length}</span>`); }
  else if (results[active]?.dets) k.push(`<span>${shown(active).length} detección(es)</span>`);
  $('kpi').innerHTML = k.join('');
}

/* ---------- evidencias ---------- */
function evidence(keys) {
  const t = document.createElement('canvas'), s = 240 / Math.max(still.width, still.height);
  t.width = Math.round(still.width * s); t.height = Math.round(still.height * s);
  const c = t.getContext('2d'); c.drawImage(still, 0, 0, t.width, t.height); paint(c, s, 0, 0, 1, active);
  const isOwl = keys.includes('owl') && results.owl?.dets, f = owlFound(), req = items.filter(i => i.on);
  const found = items.filter((it, i) => it.on && f[i]).map(i => i.label), miss = req.filter(it => !found.includes(it.label)).map(i => i.label);
  events.unshift({ time: new Date(), service: isOwl ? PRESETS[preset].name : keys.length > 1 ? 'Comparación de modelos' : M[keys[0]].name, model: keys.map(k => M[k].name).join(', '),
    site: $('site').value.trim(), tech: $('tech').value.trim(), ok: isOwl ? req.length > 0 && !miss.length : null,
    found: isOwl ? found : [], miss: isOwl ? miss : [],
    times: keys.filter(k => results[k]?.ms).map(k => `${M[k].name} ${(results[k].ms / 1000).toFixed(1)} s`), thumb: t.toDataURL('image/jpeg', 0.75) });
  if (events.length > 100) events.pop();
  renderLog();
}
function renderLog() {
  $('count').textContent = 'Evidencias: ' + String(events.length).padStart(2, '0');
  $('log').innerHTML = events.slice(0, 40).map(e => `<li><img src="${e.thumb}" alt=""><div>
    <div class="t">${esc(e.service)}${e.ok === null ? '' : `<span class="tag ${e.ok ? 'ok' : 'no'}">${e.ok ? 'COMPLETA' : 'REVISAR'}</span>`}</div>
    ${e.site ? `<div class="m site">${esc(e.site)}${e.tech ? ' · ' + esc(e.tech) : ''}</div>` : ''}
    ${e.found.length || e.miss.length ? `<div class="m">${e.found.length ? '✓ ' + e.found.map(esc).join(', ') : ''}${e.miss.length ? ' · Falta: ' + e.miss.map(esc).join(', ') : ''}</div>` : ''}
    <div class="m">${esc(e.times.join(' · '))}</div>
    <div class="m">${e.time.toLocaleString('es-MX')}</div></div></li>`).join('');
}
$('clear').onclick = () => { events = []; renderLog(); };
$('csv').onclick = () => {
  const rows = [['Fecha y hora', 'Servicio', 'Modelos', 'Cliente o sitio', 'Técnico', 'Resultado', 'Encontrado', 'Falta', 'Tiempos'],
    ...events.map(e => [e.time.toLocaleString('es-MX'), e.service, e.model, e.site, e.tech, e.ok === null ? '' : e.ok ? 'Completa' : 'Revisar', e.found.join('; '), e.miss.join('; '), e.times.join('; ')])];
  const csv = '﻿' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `digital-scan-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
};

/* ---------- cámara y fotos ---------- */
function showStill() {
  showing = 'still'; video.style.display = 'none'; still.style.display = 'block';
  $('stage').style.aspectRatio = `${still.width} / ${still.height}`; $('stage').style.height = 'auto';
}
function newPhoto() { results = {}; renderCompare(); showStill(); analyze([active]); }
$('cam').onclick = async () => {
  try {
    if (cam.active) { cam.stop(); $('cam').textContent = 'CÁMARA'; $('shoot').disabled = true; if (still.width) { showStill(); draw(); } renderMods(); return; }
    say('Activando cámara…'); await cam.start();
    showing = 'video'; still.style.display = 'none'; video.style.display = 'block'; $('stage').style.aspectRatio = ''; $('stage').style.height = '';
    $('cam').textContent = 'CERRAR'; $('shoot').disabled = false; say('Apunta a la instalación y toca CAPTURAR'); draw(); renderMods();
    ensure(active).catch(() => {});
  } catch (e) { say(e.message, true); }
};
$('shoot').onclick = () => {
  const w = video.videoWidth, h = video.videoHeight; if (!w) return;
  const s = Math.min(1, 1280 / Math.max(w, h));
  still.width = Math.round(w * s); still.height = Math.round(h * s); still.getContext('2d').drawImage(video, 0, 0, still.width, still.height);
  cam.stop(); $('cam').textContent = 'CÁMARA'; $('shoot').disabled = true; renderMods(); newPhoto();
};
$('photo').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (cam.active) { cam.stop(); $('cam').textContent = 'CÁMARA'; $('shoot').disabled = true; }
  const img = await createImageBitmap(f), s = Math.min(1, 1280 / Math.max(img.width, img.height));
  still.width = Math.round(img.width * s); still.height = Math.round(img.height * s);
  still.getContext('2d').drawImage(img, 0, 0, still.width, still.height);
  e.target.value = ''; newPhoto();
};
addEventListener('resize', draw);
loadPreset('cctv'); renderMods(); renderLog(); renderCompare();
