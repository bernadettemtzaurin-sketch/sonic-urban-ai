import { sign, verify, cookieOf, APPS } from '../lib-visor.js';
// GET  /api/visor?k=TOKEN   → guarda el acceso en el navegador y dice quién es y cuándo vence
// GET  /api/visor           → lo mismo, leyendo el acceso guardado
// POST /api/visor           → { clave, nombre, dias, apps } crea un link nuevo (clave = VISOR_ADMIN)
async function handler(req) {
  const S = process.env.VISOR_SECRET;
  const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
  const url = new URL(req.url);
  if (req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (!process.env.VISOR_ADMIN || b.clave !== process.env.VISOR_ADMIN) return json({ error: 'Clave incorrecta' }, 401);
    const dias = Math.min(365, Math.max(1, +b.dias || 7));
    const apps = (b.apps || Object.keys(APPS)).filter((a) => APPS[a]);
    const tok = await sign(S, { n: String(b.nombre || 'Invitado').slice(0, 40), a: apps, exp: Date.now() + dias * 86400000, i: Date.now() });
    return json({ link: `${url.origin}/visor/?k=${tok}` });
  }
  const t = url.searchParams.get('k') || cookieOf(req, 'visor');
  const d = await verify(S, t);
  if (!d) return json({ ok: false }, 401, { 'set-cookie': 'visor=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax' });
  const age = Math.max(1, Math.floor((d.exp - Date.now()) / 1000));
  return json({ ok: true, nombre: d.n, vence: d.exp, apps: d.a.map((a) => ({ id: a, titulo: APPS[a] })) }, 200,
    { 'set-cookie': `visor=${t}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax` });
}
export const GET = handler;
export const POST = handler;
