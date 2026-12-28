// Abre el juego en este ordenador para probarlo: node taller/servir.mjs [puerto]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = normalize(fileURLToPath(new URL('..', import.meta.url))), puerto = +(process.argv[2] || 4180);
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

createServer(async (pide, da) => {
  try {
    const ruta = decodeURIComponent(new URL(pide.url, 'http://x').pathname);
    const archivo = normalize(join(raiz, ruta.endsWith('/') ? ruta + 'index.html' : ruta));
    if (!archivo.startsWith(raiz.endsWith(sep) ? raiz : raiz + sep)) throw 0;
    const datos = await readFile(archivo);
    da.writeHead(200, { 'content-type': tipos[extname(archivo)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(datos);
  } catch { da.writeHead(404).end('No existe'); }
}).listen(puerto, '127.0.0.1', () => console.log(`http://localhost:${puerto}`));
