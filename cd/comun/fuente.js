// De dónde sale la imagen: cámara, foto o una grabación exportada del grabador (NVR/DVR).
export class Fuente {
  constructor(video, lienzo) { this.v = video; this.c = lienzo; this.tipo = null; this.v.muted = true; this.v.playsInline = true; }
  ver(t) { this.tipo = t; this.v.hidden = t === 'foto' || !t; this.c.hidden = t !== 'foto'; }
  async camara(id) {
    this.parar();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no da acceso a la cámara. Abre la app con https.');
    const v = { width: { ideal: 1280 }, height: { ideal: 720 }, ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }) };
    try { this.s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Falta dar permiso de cámara.' : e.name === 'NotFoundError' ? 'No se encontró una cámara.' : e.message); }
    this.v.srcObject = this.s; await this.v.play(); this.ver('camara');
  }
  async lista() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { return []; } }
  async foto(f, max = 1600) {
    this.parar(); const im = new Image(), u = URL.createObjectURL(f); im.src = u;
    try { await im.decode(); } catch { throw new Error('No se pudo abrir la foto. Usa JPG o PNG.'); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
    const k = Math.min(1, max / Math.max(im.width, im.height)); this.c.width = Math.round(im.width * k); this.c.height = Math.round(im.height * k);
    this.c.getContext('2d').drawImage(im, 0, 0, this.c.width, this.c.height); this.ver('foto');
  }
  async grabacion(f) {
    this.parar(); this.u = URL.createObjectURL(f); this.v.src = this.u;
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
    this.s?.getTracks().forEach(t => t.stop()); this.s = null; this.v.pause(); this.v.srcObject = null;
    if (this.u) { URL.revokeObjectURL(this.u); this.u = null; this.v.onerror = null; this.v.removeAttribute('src'); this.v.load(); }
    this.ver(null);
  }
}
// Mantiene la pantalla encendida mientras analiza
let wl; export const despierta = async si => { try { if (si) wl = await navigator.wakeLock?.request('screen'); else { await wl?.release(); wl = null; } } catch { /* opcional */ } };
