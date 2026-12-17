// CD Campo — instalación guiada y documentada para técnicos de Compu Digital.
// Cada paso pide foto, revisa con IA que se vea lo que debe verse, y arma el reporte con firma.
// Los servicios se guardan en el teléfono (IndexedDB) y funcionan sin señal.
import { SERVICIOS } from './servicios.js';
import { RFDetrPPE } from 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/rfdetr.js';

const ORT = window.ort;
ORT.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });

// ── guardado local ──────────────────────────────────────────
const DB = new Promise((ok, ko) => { const r = indexedDB.open('cd-campo', 1); r.onupgradeneeded = () => r.result.createObjectStore('jobs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const tx = async (mode, fn) => { const db = await DB; return new Promise((ok, ko) => { const t = db.transaction('jobs', mode), s = t.objectStore('jobs'), r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => ko(t.error); }); };
const putJob = j => tx('readwrite', s => s.put(j));
const allJobs = () => tx('readonly', s => s.getAll());
const delJob = id => tx('readwrite', s => s.delete(id));
const prefs = JSON.parse(localStorage.getItem('cd-campo-prefs') || '{}');

// ── IA ──────────────────────────────────────────────────────
let owl = null, ppe = null;
async function getOwl(onProg) {
  if (!owl) owl = (async () => {
    const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    env.allowLocalModels = false;
    return pipeline('zero-shot-object-detection', 'Xenova/owlvit-base-patch32', { dtype: 'q8', device: 'wasm',
      progress_callback: p => { if (p.status === 'progress' && p.file?.endsWith('.onnx')) onProg?.(`Descargando IA (solo la primera vez) ${Math.round(p.progress)}%`); } });
  })().catch(e => { owl = null; throw e; });
  return owl;
}
async function getPpe() {
  if (!ppe) ppe = (async () => { const m = new RFDetrPPE(ORT, 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/modelos/epp-rfdetr-small.onnx', 'https://bernadettemtzaurin-sketch.github.io/sonic-urban-ai/planta/modelos/casco-clasificador.onnx'); await m.load(); return m; })().catch(e => { ppe = null; throw e; });
  return ppe;
}
const OWL_MIN = 0.12;

// ── estado ──────────────────────────────────────────────────
let job = null, open = 0;
function show(v) { for (const k of ['vHome', 'vJob', 'vReport']) $(k).hidden = k !== v; $('home').hidden = v === 'vHome'; scrollTo(0, 0); }
$('home').onclick = () => { renderHome(); show('vHome'); };
$('nSvc').innerHTML = Object.entries(SERVICIOS).map(([k, s]) => `<option value="${k}">${s.icon} ${esc(s.name)}</option>`).join('');
$('nTech').value = prefs.tech || '';
$('nGo').onclick = async () => {
  const tech = $('nTech').value.trim(), client = $('nClient').value.trim();
  if (!tech || !client) return alert('Escribe el técnico y el cliente.');
  prefs.tech = tech; localStorage.setItem('cd-campo-prefs', JSON.stringify(prefs));
  const svc = $('nSvc').value;
  job = { id: Date.now().toString(36), svc, tech, client, order: $('nOrder').value.trim(), started: Date.now(), steps: SERVICIOS[svc].steps.map(() => ({ checks: {}, fields: {}, note: '' })), receiver: '', sign: null, finished: null };
  await putJob(job); open = 0; renderJob(); show('vJob');
};

async function renderHome() {
  const jobs = (await allJobs()).sort((a, b) => b.started - a.started);
  $('jobs').innerHTML = jobs.length ? jobs.map(j => { const p = progress(j); return `<div class="job"><div><b>${esc(SERVICIOS[j.svc].name)} · ${esc(j.client)}</b><span>${esc(j.order || 'Sin orden')} · ${esc(j.tech)} · ${fmt(j.started)} · ${j.finished ? 'Entregado' : `${p.done}/${p.total} pasos`}</span></div><div class="row" style="flex:none"><button class="sm" data-open="${j.id}">Abrir</button><button class="sm" data-del="${j.id}">Borrar</button></div></div>`; }).join('')
    : '<p class="help">Todavía no hay servicios.</p>';
  $('jobs').querySelectorAll('[data-open]').forEach(b => b.onclick = async () => { job = (await allJobs()).find(j => j.id === b.dataset.open); open = Math.max(0, job.steps.findIndex((s, i) => !stepState(job, i).done)); job.finished ? report() : (renderJob(), show('vJob')); });
  $('jobs').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (confirm('¿Borrar este servicio del teléfono?')) { await delJob(b.dataset.del); renderHome(); } });
}

// ── pasos ───────────────────────────────────────────────────
function stepState(j, i) {
  const def = SERVICIOS[j.svc].steps[i], s = j.steps[i];
  const checks = def.checks.every((_, k) => s.checks[k]);
  const photo = !!s.photo;
  const aiBad = s.ai && s.ai.ok === false && !s.note.trim();
  return { done: photo && checks && !aiBad, photo, checks, aiBad };
}
function progress(j) { const total = j.steps.length, done = j.steps.filter((_, i) => stepState(j, i).done).length; return { total, done }; }
const save = () => putJob(job);

function renderJob() {
  const S = SERVICIOS[job.svc], p = progress(job);
  $('jTitle').textContent = `${S.icon} ${S.name} · ${job.client}`;
  $('jMeta').textContent = `${job.order || 'Sin orden'} · Técnico: ${job.tech} · inicio ${fmt(job.started)}`;
  $('jBar').style.width = (p.done / p.total * 100) + '%';
  $('jProg').textContent = `${p.done} de ${p.total} pasos completos`;
  $('steps').innerHTML = S.steps.map((d, i) => {
    const s = job.steps[i], st = stepState(job, i);
    const cls = st.done ? 'done' : st.aiBad ? 'warn' : '';
    const stTxt = st.done ? 'Completo' : !st.photo ? 'Falta foto' : !st.checks ? 'Falta revisar' : 'Justifica la foto';
    return `<details class="step ${cls}" data-i="${i}" ${i === open ? 'open' : ''}>
      <summary><span class="num">${st.done ? '✓' : i + 1}</span><b>${esc(d.t)}</b><span class="st">${stTxt}</span></summary>
      <div class="sb">
        <p class="help">${esc(d.how)}</p>
        ${s.photo ? `<div class="shot"><canvas data-shot="${i}"></canvas></div><p class="help">📍 ${fmt(s.photoAt)}${s.geo ? ` · ${s.geo.lat.toFixed(5)}, ${s.geo.lng.toFixed(5)}` : ''}</p>` : ''}
        ${aiBox(d, s)}
        <button class="${s.photo ? '' : 'pri'}" data-photo="${i}" style="width:100%">${s.photo ? 'Repetir foto' : 'Tomar foto'}</button>
        ${d.checks.map((c, k) => `<label class="chk"><input type="checkbox" data-chk="${i}:${k}" ${s.checks[k] ? 'checked' : ''}>${esc(c)}</label>`).join('')}
        ${(d.fields || []).map(f => `<label>${esc(f.label)}${f.type === 'textarea' ? `<textarea data-f="${i}:${f.k}">${esc(s.fields[f.k] || '')}</textarea>` : `<input data-f="${i}:${f.k}" ${f.type === 'number' ? 'inputmode="decimal"' : ''} value="${esc(s.fields[f.k] || '')}">`}</label>`).join('')}
        <label>Nota del técnico${st.aiBad ? ' <b style="color:var(--acc)">(explica por qué no se ve)</b>' : ''}<input data-note="${i}" value="${esc(s.note)}"></label>
        ${i < S.steps.length - 1 ? `<button data-next="${i}" style="width:100%">Siguiente paso</button>` : ''}
      </div></details>`;
  }).join('');
  $('steps').querySelectorAll('[data-shot]').forEach(c => paintShot(c, job.steps[+c.dataset.shot]));
  $('steps').querySelectorAll('[data-photo]').forEach(b => b.onclick = () => { pending = +b.dataset.photo; $('photo').click(); });
  $('steps').querySelectorAll('[data-chk]').forEach(x => x.onchange = () => { const [i, k] = x.dataset.chk.split(':'); job.steps[i].checks[k] = x.checked; open = +i; save(); refreshHead(); });
  $('steps').querySelectorAll('[data-f]').forEach(x => x.oninput = () => { const [i, k] = x.dataset.f.split(':'); job.steps[i].fields[k] = x.value; save(); });
  $('steps').querySelectorAll('[data-note]').forEach(x => x.onchange = () => { job.steps[x.dataset.note].note = x.value; open = +x.dataset.note; save(); renderJob(); });
  $('steps').querySelectorAll('[data-next]').forEach(b => b.onclick = () => { open = +b.dataset.next + 1; renderJob(); document.querySelector(`[data-i="${open}"]`)?.scrollIntoView({ behavior: 'smooth' }); });
  $('steps').querySelectorAll('details').forEach(d => d.ontoggle = () => { if (d.open) open = +d.dataset.i; });
  $('cName').value = job.receiver || '';
  drawSign();
}
function refreshHead() { renderJob(); }
function aiBox(d, s) {
  if (!s.photo || !(d.ai || d.epp)) return '';
  if (!s.ai) return '';
  if (s.ai.wait) return `<div class="ai wait">${esc(s.ai.wait)}</div>`;
  if (s.ai.error) return `<div class="ai wait">No se pudo revisar con IA (${esc(s.ai.error)}). Revisa a ojo y continúa.</div>`;
  const guia = s.ai.ok ? '' : `<div class="guia"><b>Capacitación en el momento · cómo hacerlo bien</b><ul>${(d.tip ? [d.tip] : []).concat(d.checks).map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>`;
  return `<div class="ai ${s.ai.ok ? 'ok' : 'no'}">${esc(s.ai.text)}</div>` + guia;
}
function paintShot(c, s) {
  const img = new Image(); img.onload = () => {
    c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const lw = Math.max(3, img.width / 200), fs = Math.max(14, img.width / 32); g.font = `600 ${fs}px Inter,sans-serif`;
    for (const b of s.ai?.boxes || []) {
      g.strokeStyle = b.color; g.lineWidth = lw; g.strokeRect(b.box[0], b.box[1], b.box[2] - b.box[0], b.box[3] - b.box[1]);
      const tw = g.measureText(b.label).width + 10, ty = Math.max(0, b.box[1] - fs - 8);
      g.fillStyle = b.color; g.fillRect(b.box[0], ty, tw, fs + 8); g.fillStyle = '#fff'; g.fillText(b.label, b.box[0] + 5, ty + fs + 1);
    }
  }; img.src = s.photo;
}

// ── foto + revisión ─────────────────────────────────────────
let pending = null;
const geo = () => new Promise(ok => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { timeout: 6000, maximumAge: 60000 }); });
$('photo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || pending === null) return;
  const i = pending, d = SERVICIOS[job.svc].steps[i], s = job.steps[i];
  const img = new Image(); img.src = URL.createObjectURL(f);
  try { await img.decode(); } catch { return alert('No se pudo abrir la foto.'); }
  const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  s.photo = c.toDataURL('image/jpeg', 0.75); s.photoAt = Date.now(); s.ai = (d.ai || d.epp) ? { wait: 'Revisando la foto con IA…' } : null;
  open = i; renderJob(); s.geo = await geo(); save(); renderJob();
  if (d.epp) await checkPpe(c, s);
  else if (d.ai) await checkOwl(c, d, s);
  save(); renderJob();
};
async function checkOwl(c, d, s) {
  try {
    const det = await getOwl(t => { s.ai = { wait: t }; renderJob(); });
    s.ai = { wait: 'Buscando ' + d.ai.what + '…' }; renderJob();
    const { RawImage } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    const out = (await det(await RawImage.fromCanvas(c), d.ai.prompts, { threshold: 0.05, topk: 10 })).filter(x => x.score >= OWL_MIN).sort((a, b) => b.score - a.score);
    const boxes = out.slice(0, 3).map(x => ({ box: [x.box.xmin, x.box.ymin, x.box.xmax, x.box.ymax], label: `${d.ai.what} ${Math.round(x.score * 100)}%`, color: '#3BC48A' }));
    s.ai = out.length ? { ok: true, text: `✓ Se ve ${d.ai.what} (confianza ${Math.round(out[0].score * 100)}%).`, boxes, score: out[0].score }
      : { ok: false, text: `✗ No se alcanza a ver ${d.ai.what}. Toma la foto más cerca y con buena luz, o explica en la nota por qué.`, boxes: [] };
  } catch (e) { s.ai = { error: e.message }; }
}
async function checkPpe(c, s) {
  try {
    s.ai = { wait: 'Revisando casco y chaleco…' }; renderJob();
    const m = await getPpe(), r = await m.detect(c, c.width, c.height);
    const ws = r.workers, ok = ws.filter(w => w.helmet === 'on' && w.vest === 'on').length;
    const boxes = ws.map((w, k) => { const good = w.helmet === 'on' && w.vest === 'on', bad = w.helmet === 'off' || w.vest === 'off';
      return { box: w.box, color: good ? '#3BC48A' : bad ? '#F0564A' : '#8a9897', label: `#${k + 1} casco ${w.helmet === 'on' ? '✓' : w.helmet === 'off' ? '✗' : '?'} chaleco ${w.vest === 'on' ? '✓' : w.vest === 'off' ? '✗' : '?'}` }; });
    const bad = ws.filter(w => w.helmet === 'off' || w.vest === 'off').length;
    s.ai = !ws.length ? { ok: false, text: '✗ No se ve a nadie en la foto. Toma la foto del técnico o la cuadrilla de cuerpo completo.', boxes }
      : bad ? { ok: false, text: `✗ ${bad} de ${ws.length} sin casco o sin chaleco. Ponerse el equipo y repetir la foto.`, boxes }
      : { ok: true, text: `✓ ${ok} de ${ws.length} con casco y chaleco.`, boxes };
  } catch (e) { s.ai = { error: e.message }; }
}

// ── firma y cierre ──────────────────────────────────────────
const sg = $('sign'), sx = sg.getContext('2d'); let drawing = false, dirty = false;
function drawSign() { sx.fillStyle = '#fff'; sx.fillRect(0, 0, sg.width, sg.height); if (job?.sign) { const im = new Image(); im.onload = () => sx.drawImage(im, 0, 0); im.src = job.sign; } }
const pos = e => { const r = sg.getBoundingClientRect(); return [(e.clientX - r.left) * sg.width / r.width, (e.clientY - r.top) * sg.height / r.height]; };
sg.onpointerdown = e => { drawing = true; sg.setPointerCapture(e.pointerId); sx.beginPath(); sx.moveTo(...pos(e)); sx.lineWidth = 3; sx.lineCap = 'round'; sx.strokeStyle = '#111'; };
sg.onpointermove = e => { if (!drawing) return; sx.lineTo(...pos(e)); sx.stroke(); dirty = true; };
sg.onpointerup = () => { drawing = false; if (dirty) { job.sign = sg.toDataURL('image/png'); save(); } };
$('signClear').onclick = () => { job.sign = null; dirty = false; save(); drawSign(); };
$('cName').oninput = () => { job.receiver = $('cName').value; save(); };
$('report').onclick = async () => {
  const p = progress(job);
  if (p.done < p.total && !confirm(`Faltan ${p.total - p.done} pasos por completar. ¿Generar el reporte de todos modos?`)) return;
  if (!job.receiver || !job.sign) return ($('closeMsg').textContent = 'Falta el nombre de quien recibe y su firma.');
  job.finished = job.finished || Date.now(); await save(); report();
};

// ── reporte ─────────────────────────────────────────────────
function report() {
  const S = SERVICIOS[job.svc], p = progress(job);
  const mins = Math.round(((job.finished || Date.now()) - job.started) / 60000);
  const aiN = job.steps.filter(s => s.ai && 'ok' in s.ai), aiOk = aiN.filter(s => s.ai.ok).length;
  $('rDoc').innerHTML = `<div class="rlogo">${typeof CD_LOGO !== 'undefined' ? CD_LOGO : ''}</div><h1>Reporte de instalación · ${esc(S.name)}</h1>
   <div class="meta"><div><b>Cliente:</b> ${esc(job.client)}</div><div><b>Orden:</b> ${esc(job.order || '—')}</div>
   <div><b>Técnico:</b> ${esc(job.tech)}</div><div><b>Duración:</b> ${mins} min (${fmt(job.started)} – ${fmt(job.finished)})</div>
   <div><b>Pasos completos:</b> ${p.done} de ${p.total}</div><div><b>Revisión con IA:</b> ${aiN.length ? `${aiOk} de ${aiN.length} fotos confirmadas` : '—'}</div></div>
   <h2>Evidencia por paso</h2>
   ${S.steps.map((d, i) => { const s = job.steps[i], st = stepState(job, i);
     const f = (d.fields || []).filter(x => s.fields[x.k]).map(x => `<li>${esc(x.label)}: <b>${esc(s.fields[x.k])}</b></li>`).join('');
     return `<div class="rs">${s.photo ? `<img src="${s.photo}" alt="">` : '<div>Sin foto</div>'}<div>
       <b>${i + 1}. ${esc(d.t)}</b> <span class="tag ${st.done ? 'tok' : 'twarn'}">${st.done ? 'Completo' : 'Incompleto'}</span>
       ${s.ai && 'ok' in s.ai ? ` <span class="tag ${s.ai.ok ? 'tok' : 'tno'}">IA: ${s.ai.ok ? 'confirmado' : 'no confirmado'}</span>` : ''}
       <ul>${d.checks.map((c, k) => `<li>${s.checks[k] ? '✓' : '✗'} ${esc(c)}</li>`).join('')}${f}</ul>
       ${s.note ? `<div><i>Nota: ${esc(s.note)}</i></div>` : ''}
       ${s.photoAt ? `<div style="color:#666;font-size:11px">Foto ${fmt(s.photoAt)}${s.geo ? ` · ${s.geo.lat.toFixed(5)}, ${s.geo.lng.toFixed(5)}` : ''}</div>` : ''}</div></div>`; }).join('')}
   <h2>Conformidad del cliente</h2>
   <div class="firma">${job.sign ? `<img src="${job.sign}" alt="Firma">` : ''}<div>${esc(job.receiver)}</div></div>
   <p style="color:#666;font-size:11px;margin-top:16px">Compu-Digital Technologies · Reporte generado con CD Campo</p>`;
  const txt = `Reporte de instalación · ${S.name}\nCliente: ${job.client}\nOrden: ${job.order || '—'}\nTécnico: ${job.tech}\nPasos completos: ${p.done}/${p.total}\nRevisión con IA: ${aiOk}/${aiN.length}\nRecibió: ${job.receiver}`;
  $('rWa').href = 'https://wa.me/?text=' + encodeURIComponent(txt);
  show('vReport');
}
$('rPrint').onclick = () => print();
$('rBack').onclick = () => { renderJob(); show('vJob'); };
$('rJson').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(job)], { type: 'application/json' })); a.download = `servicio-${job.order || job.id}.json`; a.click(); };

renderHome();
