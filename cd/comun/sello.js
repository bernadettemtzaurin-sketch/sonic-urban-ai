// Sello de evidencia: si alguien cambia una foto o un dato del trabajo cerrado, deja de coincidir.
export const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const orden = v => (Array.isArray(v) ? v.map(orden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, orden(v[k])])) : v);
export const sello = async j => { const { sello: _, ...r } = j; return sha(JSON.stringify(orden(r))); };
export const folio = s => s.slice(0, 16).toUpperCase().match(/.{4}/g).join('-');
// Devuelve los pasos con foto cambiada; 'dato' si cambió otra cosa; [] si está intacto
export async function revisarSello(j) {
  if (!j?.sello || !Array.isArray(j.s) || !Array.isArray(j.pasos)) throw new Error('Ese archivo no es una evidencia de CD Campo.');
  const malas = []; for (const [i, s] of j.s.entries()) for (const p of Object.values(s.fotos || {})) if (await sha(p.d) !== p.sha) malas.push(j.pasos[i].t);
  return malas.length ? [...new Set(malas)] : await sello(j) === j.sello ? [] : 'dato';
}
// Datos cortos dentro de un enlace (después de #, así no viajan al servidor)
export const alEnlace = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const delEnlace = k => { try { const m = new RegExp(`^#${k}=([\\w-]{4,6000})$`).exec(location.hash); return m ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))) : null; } catch { return null; } };
