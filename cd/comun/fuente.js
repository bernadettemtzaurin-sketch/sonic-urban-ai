// De dónde sale la imagen: cámara, foto o una grabación exportada del grabador (NVR/DVR).
const UA = navigator.userAgent, IOS = /iphone|ipad/i.test(UA) || (/macintosh/i.test(UA) && navigator.maxTouchPoints > 1);
// Navegadores metidos dentro de otra app (WhatsApp, Instagram, Facebook…): muchos no dejan usar la cámara.
export const dentroDeApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|; wv\)/i.test(UA) || (IOS && !/Safari\//i.test(UA) && !navigator.standalone);
const error = (m, tipo) => Object.assign(new Error(m), { tipo });
const espera = (p, ms, e) => { let k; return Promise.race([p, new Promise((_, ko) => { k = setTimeout(() => ko(e), ms); })]).finally(() => clearTimeout(k)); };
const PERMISO = IOS ? 'En el iPhone: Ajustes, Apps, Safari, Cámara, Permitir. Luego vuelve a intentar.' : 'Toca el ícono que está junto a la dirección de la página, abre Permisos y activa Cámara.';
function traduce(e) {
  if (e.tipo) return e;
  if (dentroDeApp) return error(`Esta ventana está dentro de otra app y no presta la cámara. Copia el enlace y ábrelo en ${IOS ? 'Safari' : 'Chrome'}.`, 'app');
  return ({ NotAllowedError: () => error('La cámara está bloqueada para esta página. ' + PERMISO, 'permiso'), NotFoundError: () => error('Este equipo no tiene cámara. Puedes usar una foto o una grabación.', 'sin'), NotReadableError: () => error('Otra app está usando la cámara. Ciérrala y vuelve a intentar.', 'ocupada') }[e.name] || (() => error('No se pudo abrir la cámara (' + (e.name || e.message) + ').', 'otro')))();
}
export class Fuente {
  constructor(video, lienzo) { this.v = video; this.c = lienzo; this.tipo = null; this.v.muted = this.v.playsInline = this.v.autoplay = true; this.v.setAttribute('muted', ''); this.n = 0; }
  ver(t) { this.tipo = t; this.v.hidden = t === 'foto' || !t; this.c.hidden = t !== 'foto'; }
  async camara(id, lado = 'environment') {
    this.parar(); const n = this.n;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw dentroDeApp ? {} : error('Este navegador no da acceso a la cámara. Ábrela en Safari o Chrome.', 'app');
      const pedir = async () => {
        const v = { width: { ideal: 1280 }, height: { ideal: 720 }, ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: lado } }) };
        try { return await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); }
        catch (e) { if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name)) throw e; return navigator.mediaDevices.getUserMedia({ video: true, audio: false }); } // algunos equipos rechazan la medida pedida
      };
      const p = pedir(); let tarde = false; p.then(s => { if (tarde || n !== this.n) s.getTracks().forEach(t => t.stop()); }, () => {});
      try { this.s = await espera(p, 45000, error('No llegó el permiso de la cámara. Vuelve a intentar y toca Permitir.', 'permiso')); } catch (e) { tarde = true; throw e; }
      if (n !== this.n) { this.s = null; return; }
      // el video tiene que estar a la vista antes de arrancar: en iPhone, oculto se queda en pausa
      this.ver('camara'); this.v.srcObject = this.s;
      await espera(Promise.all([this.v.play(), this.v.videoWidth || new Promise(ok => { this.v.onloadedmetadata = ok; })]), 12000, error('La cámara abrió pero no mandó imagen. Cierra otras apps que la usen y vuelve a intentar.', 'ocupada'));
    } catch (e) { if (n === this.n) this.parar(); throw traduce(e); }
  }
  async lista() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { return []; } }
  async foto(f, max = 1600) {
    this.parar(); const im = new Image(), u = URL.createObjectURL(f); im.src = u;
    try { await im.decode(); } catch { throw new Error('No se pudo abrir la foto. Usa JPG o PNG.'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
    const k = Math.min(1, max / Math.max(im.width, im.height)); this.c.width = Math.round(im.width * k); this.c.height = Math.round(im.height * k);
    this.c.getContext('2d').drawImage(im, 0, 0, this.c.width, this.c.height); this.ver('foto');
  }
  async grabacion(f) {
    this.parar(); this.u = URL.createObjectURL(f); this.v.autoplay = false; this.v.src = this.u;
    await new Promise((ok, ko) => { this.v.onloadeddata = ok; this.v.onerror = () => ko(new Error('No se pudo abrir la grabación. Expórtala del grabador como MP4 (H.264).')); });
    // algunas grabaciones no traen la duración al inicio: ir al final obliga a calcularla
    if (!isFinite(this.v.duration)) { this.v.currentTime = 1e7; await new Promise(ok => { this.v.onseeked = ok; setTimeout(ok, 4000); }); await this.ir(0); }
    this.ver('grabacion');
  }
  get duracion() { return this.v.duration; }
  ir(t) { return new Promise(ok => { const fin = () => { clearTimeout(k); this.v.onseeked = null; ok(); }; const k = setTimeout(fin, 5000); this.v.onseeked = fin; this.v.currentTime = t; }); }
  get tam() { return this.tipo === 'foto' ? [this.c.width, this.c.height] : [this.v.videoWidth, this.v.videoHeight]; }
  get el() { return this.tipo === 'foto' ? this.c : this.v; }
  parar() {
    this.n++; this.s?.getTracks().forEach(t => t.stop()); this.s = null; this.v.pause(); this.v.srcObject = null; this.v.autoplay = true;
    if (this.u) { URL.revokeObjectURL(this.u); this.u = null; this.v.onerror = null; this.v.removeAttribute('src'); this.v.load(); }
    this.ver(null);
  }
}
// Explica por qué no abrió la cámara y da la salida que sí funciona
export function ayudaCamara(caja, e, reintentar) {
  caja.innerHTML = `<b>No se abrió la cámara</b><p></p><div class="row"><button class="btn pri" data-r>Reintentar</button>${e.tipo === 'app' ? '<button class="btn" data-c>Copiar enlace</button>' : ''}</div>`;
  caja.querySelector('p').textContent = e.message; caja.hidden = false; caja.querySelector('[data-r]').onclick = () => { caja.hidden = true; reintentar(); };
  const c = caja.querySelector('[data-c]'); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(location.href); c.textContent = 'Enlace copiado'; } catch { prompt('Copia este enlace:', location.href); } };
}
// Descarga los modelos mostrando el avance y los deja guardados para la próxima vez
export async function bajar(urls, avisa) {
  if (!self.caches) return; const c = await caches.open('cd-modelos-1').catch(() => null); if (!c) return;
  const faltan = []; for (const u of urls.map(u => new URL(u, location.href).href)) if (!await c.match(u)) faltan.push(u); if (!faltan.length) return;
  const rs = await Promise.all(faltan.map(u => fetch(u))); if (rs.some(r => !r.ok)) throw new Error('No se pudo descargar la detección. Revisa la señal.');
  const total = rs.reduce((s, r) => s + (+r.headers.get('content-length') || 0), 0); let van = 0;
  await Promise.all(rs.map(async (r, i) => { const l = r.body.getReader(), p = []; for (;;) { const { done, value } = await l.read(); if (done) break; p.push(value); van += value.length; if (total) avisa(Math.min(99, Math.round(van / total * 100))); } try { await c.put(faltan[i], new Response(new Blob(p), { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* sin espacio */ } }));
}
// Mantiene la pantalla encendida mientras analiza
let wl; export const despierta = async si => { try { if (si) wl = await navigator.wakeLock?.request('screen'); else { await wl?.release(); wl = null; } } catch { /* opcional */ } };
