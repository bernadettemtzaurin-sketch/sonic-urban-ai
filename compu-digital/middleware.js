// Las apps solo abren dentro del visor, con un link vigente.
import { verify, cookieOf } from './lib-visor.js';
export const config = { matcher: ['/digi-c/:path*', '/campo/:path*', '/cerebro/:path*', '/bendix-c/:path*'] };
export default async function middleware(request) {
  const url = new URL(request.url);
  const app = url.pathname.split('/')[1];
  const d = await verify(process.env.VISOR_SECRET, cookieOf(request, 'visor'));
  const dest = request.headers.get('sec-fetch-dest');
  if (!d || !(d.a || []).includes(app)) return Response.redirect(new URL('/visor/?sin-acceso=1', url), 307);
  // una página de la app no se abre suelta en el navegador: va dentro del visor
  if (dest === 'document') return Response.redirect(new URL('/visor/#' + app, url), 307);
}
