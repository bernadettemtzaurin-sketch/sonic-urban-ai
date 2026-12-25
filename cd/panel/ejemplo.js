// Datos inventados para enseñar el panel. Se marcan como ejemplo en pantalla.
const h = (d, a) => new Date(Date.now() - d * 864e5).setHours(a, 0, 0, 0);
export const ejemplo = () => ({
  cams: [
    { id: 'e1', nombre: 'Entrada', x: .5, y: .97, rot: -90, tipo: 'bala', estado: 'ok', grab: 'NVR tienda', canal: '1', visto: h(1, 10) },
    { id: 'e2', nombre: 'Cajas', x: .97, y: .30, rot: 160, tipo: 'bala', estado: 'ok', grab: 'NVR tienda', canal: '2', visto: h(1, 10) },
    { id: 'e3', nombre: 'Kits de cámaras', x: .10, y: .06, rot: 72, tipo: 'bala', estado: 'revisar', grab: 'NVR tienda', canal: '3', visto: h(9, 12), nota: 'Imagen borrosa desde el martes' },
    { id: 'e4', nombre: 'Redes', x: .47, y: .58, rot: 0, tipo: 'domo', estado: 'ok', grab: 'NVR tienda', canal: '4', visto: h(1, 10) },
    { id: 'e5', nombre: 'Bodega', x: .58, y: .06, rot: 90, tipo: 'bala', estado: 'pendiente', grab: '', canal: '', visto: null }],
  tecs: [{ id: 't1', nombre: 'Luis (ejemplo)', tel: '' }, { id: 't2', nombre: 'Karla (ejemplo)', tel: '' }],
  jobs: [
    { id: 'ej-j1', k: 'cctv', cliente: 'Maquiladora de ejemplo', area: 'Nave 2, andenes', orden: 'OT-104', tec: 't1', fecha: '', tira: ['ok', 'ok', 'ok', 'mal', 'curso'] },
    { id: 'ej-j2', k: 'red', cliente: 'Oficinas de ejemplo', area: 'Cuarto de red', orden: 'OT-105', tec: 't2', fecha: '', tira: ['ok', 'ok', 'obs', 'curso'] },
    { id: 'ej-j3', k: 'fibra', cliente: 'Parque industrial de ejemplo', area: 'Nave 1 a caseta', orden: 'OT-098', tec: 't1', fecha: '', fin: h(2, 17), tira: Array(20).fill('ok') }],
  plas: [{ id: 'p1', nombre: 'Bendix (demostración)', lugar: 'Ciudad Acuña', areas: [{ n: 'Línea de producción', e: ['casco', 'chaleco', 'lentes'] }, { n: 'Almacén', e: ['casco', 'chaleco'] }, { n: 'Andén de carga', e: ['casco', 'chaleco', 'guantes'] }] },
    { id: 'p2', nombre: 'Otra maquiladora (demostración)', lugar: '', areas: [{ n: 'Ensamble', e: ['lentes', 'guantes'] }, { n: 'Patio', e: ['casco', 'chaleco'] }] }]
});
