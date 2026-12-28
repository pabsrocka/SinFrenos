/* SIN FRENOS · sw.js
   Guarda el juego entero en el móvil la primera vez que se abre, para que funcione sin conexión.
   Cada vez que se abre con conexión mira si hay algo nuevo y lo deja listo: al subir cambios a GitHub
   no hay que tocar nada aquí, salvo esta lista si añades o quitas un archivo. */
const ARCHIVOS = ['./', 'index.html', 'estilo.css', 'motor.js', 'sonido.js', 'juego.js', 'letra.woff', 'manifest.webmanifest',
  'iconos/icono.svg', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-apple.png'];

/* Cada versión va a su propia copia y nunca se escribe encima de otra. El sello se pone al final:
   una copia sin sello está a medias (se cortó la conexión, por ejemplo) y no se usa. */
const PREFIJO = 'sin-frenos-', SELLO = 'copia-completa';
let copia = null;

async function copiaActual() {
  if (copia) return copia;
  const nombres = (await caches.keys()).filter(n => n.startsWith(PREFIJO)).sort().reverse();
  for (const n of nombres) { const c = await caches.open(n); if (await c.match(SELLO)) return (copia = c); }
  return null;
}
async function guardarCopia(respuestas) {
  const nombre = PREFIJO + Date.now(), c = await caches.open(nombre);
  await Promise.all(ARCHIVOS.map((a, i) => c.put(a, respuestas[i])));
  await c.put(SELLO, new Response('sí'));
  copia = c;
  for (const n of await caches.keys()) if (n.startsWith(PREFIJO) && n !== nombre) await caches.delete(n);
}
async function traerTodo(modo) {
  const r = await Promise.all(ARCHIVOS.map(a => fetch(new Request(a, { cache: modo }))));
  if (r.some(x => !x.ok)) throw new Error('Falta algún archivo');
  return r;
}

self.addEventListener('install', e => e.waitUntil(traerTodo('reload').then(guardarCopia).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const pagina = e.request.mode === 'navigate';
  e.respondWith((async () => {
    const c = await copiaActual();
    return (c && ((await c.match(e.request, { ignoreSearch: true })) || (pagina && await c.match('index.html')))) || fetch(e.request);
  })());
  if (pagina) e.waitUntil(renovar().catch(() => { /* sin conexión: otra vez será */ }));
});

// Compara lo guardado con lo que hay en internet y, si algo ha cambiado, prepara una copia nueva y avisa al juego.
async function renovar() {
  const nuevos = await traerTodo('no-cache'), c = await copiaActual();
  const cambios = await Promise.all(ARCHIVOS.map(async (a, i) => {
    const v = c && await c.match(a);
    return !v || !iguales(await v.arrayBuffer(), await nuevos[i].clone().arrayBuffer());
  }));
  if (!cambios.includes(true)) return;
  await guardarCopia(nuevos);
  for (const w of await self.clients.matchAll()) w.postMessage('nueva');
}
function iguales(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}
