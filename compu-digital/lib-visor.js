// Links del visor: nombre, apps y fecha de vencimiento, firmados con VISOR_SECRET.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function key(secret) { return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); }
export const APPS = { 'digi-c': 'Modelo para Bendix · Digi-C', cerebro: 'Modelo para la tienda · CEREBRO', campo: 'Modelo para instaladores · CD Campo' };
export async function sign(secret, data) {
  const body = b64u(enc.encode(JSON.stringify(data)));
  const sig = b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)));
  return body + '.' + sig;
}
export async function verify(secret, token) {
  if (!secret || !token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64u(sig), enc.encode(body));
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(fromB64u(body)));
    if (!d.exp || Date.now() > d.exp) return null;
    return d;
  } catch { return null; }
}
export const cookieOf = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === name)?.[1];
