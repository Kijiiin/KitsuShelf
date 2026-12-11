import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import handler from './api/segnalibro.mjs';

const config = JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8'));
const siteHeaders = Object.fromEntries(config.headers[0].headers.map(({key,value}) => [key,value]));
const mediaTypes = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const port = Number(process.env.SEGNALIBRO_PORT || 4177);
const origin = `http://127.0.0.1:${port}`;

async function serve(request) {
  const url = new URL(request.url);
  if (url.pathname === '/api/segnalibro') return handler.fetch(request);
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const mime = mediaTypes[extname(path)];
  if (!mime || !/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+$/.test(path)) return new Response('Pagina non trovata.',{status:404});
  if (!['GET','HEAD'].includes(request.method)) return new Response('Metodo non consentito.',{status:405});
  try {
    const file = await readFile(new URL(`./public${path}`,import.meta.url));
    return new Response(request.method === 'HEAD' ? null : file,{headers:{...siteHeaders,'Content-Type':mime}});
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return new Response('Pagina non trovata.',{status:404});
  }
}

createServer(async (incoming,outgoing) => {
  try {
    const options = {method:incoming.method,headers:new Headers(incoming.headers)};
    if (!['GET','HEAD'].includes(incoming.method)) {
      options.body = Readable.toWeb(incoming);
      options.duplex = 'half';
    }
    const response = await serve(new Request(new URL(incoming.url,origin),options));
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    outgoing.writeHead(response.status,headers);
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('Errore di anteprima.');
  }
}).listen(port,'127.0.0.1',() => console.log(`Segnalibro · ${origin}/`));
