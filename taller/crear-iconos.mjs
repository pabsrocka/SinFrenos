// Dibuja el icono en todos los tamaños: node taller/crear-iconos.mjs           (blanco sobre negro puro)
//                                        node taller/crear-iconos.mjs blanco    (al revés: negro sobre blanco)
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const carpeta = fileURLToPath(new URL('../iconos/', import.meta.url));
const [FONDO, TINTA] = process.argv[2] === 'blanco' ? ['#ffffff', '#000000'] : ['#000000', '#ffffff'];

// Medidas sobre 512: el coche en su carril y, a cada lado, un carril vacío.
// Dos rayas cortas por lado, con aire hasta el borde y separadas del coche para que no parezcan ruedas.
const linea = x => [90, 308].map(y => ({ x: x - 9, y, w: 18, h: 114, r: 9, tinta: true }));
const FORMAS = [
  ...linea(128), ...linea(384),
  { x: 190, y: 128, w: 132, h: 256, r: 38, tinta: true },          // carrocería
  { x: 208, y: 186, w: 96, h: 38, r: 12, tinta: false },           // luna delantera
  { x: 216, y: 334, w: 80, h: 15, r: 7, tinta: false },            // luna trasera
];

const dentro = (f, x, y) => {
  if (x < f.x || y < f.y || x > f.x + f.w || y > f.y + f.h) return false;
  const dx = Math.max(f.x + f.r - x, x - (f.x + f.w - f.r), 0), dy = Math.max(f.y + f.r - y, y - (f.y + f.h - f.r), 0);
  return dx * dx + dy * dy <= f.r * f.r;
};
const tono = c => parseInt(c.slice(1, 3), 16);

function png(lado) {
  const M = 6, filas = Buffer.alloc((lado + 1) * lado), a = tono(FONDO), b = tono(TINTA);
  for (let j = 0; j < lado; j++) for (let i = 0; i < lado; i++) {
    let n = 0;
    for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
      const x = (i + (u + 0.5) / M) * 512 / lado, y = (j + (v + 0.5) / M) * 512 / lado;
      let t = false; for (const f of FORMAS) if (dentro(f, x, y)) t = f.tinta;
      n += t;
    }
    filas[j * (lado + 1) + 1 + i] = Math.round(a + (b - a) * n / (M * M));
  }
  const trozo = (tipo, datos) => {
    const c = Buffer.concat([Buffer.from(tipo), datos]), t = Buffer.alloc(4), s = Buffer.alloc(4);
    t.writeUInt32BE(datos.length); s.writeUInt32BE(crc32(c) >>> 0); return Buffer.concat([t, c, s]);
  };
  const cab = Buffer.alloc(13); cab.writeUInt32BE(lado, 0); cab.writeUInt32BE(lado, 4); cab[8] = 8; cab[9] = 0;      // gris de 8 bits
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', cab), trozo('IDAT', deflateSync(filas, { level: 9 })), trozo('IEND', Buffer.alloc(0))]);
}

for (const [nombre, lado] of [['icono-192.png', 192], ['icono-512.png', 512], ['icono-apple.png', 180]]) {
  const datos = png(lado); writeFileSync(carpeta + nombre, datos); console.log(`${nombre}: ${(datos.length / 1024).toFixed(1)} KB`);
}
const rect = f => `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="${f.r}" fill="${f.tinta ? TINTA : FONDO}"/>`;
writeFileSync(carpeta + 'icono.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><clipPath id="c"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#c)"><rect width="512" height="512" fill="${FONDO}"/>${FORMAS.map(rect).join('')}</g></svg>\n`);
console.log('icono.svg listo');
