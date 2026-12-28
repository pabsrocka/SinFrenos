// Dibuja la letra del juego (números, mayúsculas y signos) y el logotipo: node taller/crear-letra.mjs
// Es una letra propia: cada signo se define por el recorrido de un trazo de grosor fijo, como una línea
// pintada en la carretera. No usa nada descargado.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const H = 700;                                      // alto de las mayúsculas, sobre 1000

/* ---------- Geometría: de recorrido con esquinas redondeadas a contorno ---------- */
const resta = (a, b) => [a[0] - b[0], a[1] - b[1]];
const unidad = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const horario = (p, si = true) => (area(p) < 0) === si ? p : [...p].reverse();

// Cambia cada esquina por un arco del radio pedido.
function redondea(pts, radios, cerrada) {
  const n = pts.length, sal = [];
  for (let i = 0; i < n; i++) {
    const r = radios[i], P = pts[i];
    if ((!cerrada && (i === 0 || i === n - 1)) || r <= 0.5) { sal.push(P); continue; }
    const a = unidad(resta(pts[(i - 1 + n) % n], P)), b = unidad(resta(pts[(i + 1) % n], P));
    const ang = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
    const t = r / Math.tan(ang / 2), bis = unidad([a[0] + b[0], a[1] + b[1]]), hip = r / Math.sin(ang / 2);
    const C = [P[0] + bis[0] * hip, P[1] + bis[1] * hip];
    const p0 = [P[0] + a[0] * t, P[1] + a[1] * t], p1 = [P[0] + b[0] * t, P[1] + b[1] * t];
    const a0 = Math.atan2(p0[1] - C[1], p0[0] - C[0]); let da = Math.atan2(p1[1] - C[1], p1[0] - C[0]) - a0;
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const k = Math.max(3, Math.ceil(Math.abs(da) / (Math.PI / 2) * 11));
    for (let j = 0; j <= k; j++) sal.push([C[0] + r * Math.cos(a0 + da * j / k), C[1] + r * Math.sin(a0 + da * j / k)]);
  }
  return sal;
}

// Desplaza el recorrido hacia un lado (medio grosor) y ajusta los radios para que el trazo no cambie de ancho.
function lado(pts, radios, d, cerrada) {
  const n = pts.length, vs = [], rs = [];
  for (let i = 0; i < n; i++) {
    const P = pts[i];
    const u = cerrada || i > 0 ? unidad(resta(P, pts[(i - 1 + n) % n])) : null;
    const v = cerrada || i < n - 1 ? unidad(resta(pts[(i + 1) % n], P)) : null;
    if (!u || !v) { const w = u || v; vs.push([P[0] - w[1] * d, P[1] + w[0] * d]); rs.push(0); continue; }
    const cruz = u[0] * v[1] - u[1] * v[0], punto = u[0] * v[0] + u[1] * v[1];
    const k = d / (1 + punto);
    vs.push([P[0] + (-u[1] - v[1]) * k, P[1] + (u[0] + v[0]) * k]);
    rs.push(radios[i] <= 0 ? 0 : Math.max(0, radios[i] - Math.sign(cruz) * d));
  }
  return redondea(vs, rs, cerrada);
}

function trazo(pts, g, { cerrada = false } = {}) {
  const p = pts.map(q => [q[0], q[1]]), r = pts.map(q => q[2] || 0);
  const a = lado(p, r, g / 2, cerrada), b = lado(p, r, -g / 2, cerrada);
  if (!cerrada) return [horario([...a, ...b.reverse()])];
  const [fuera, dentro] = Math.abs(area(a)) > Math.abs(area(b)) ? [a, b] : [b, a];
  return [horario(fuera), horario(dentro, false)];
}
const caja = (x0, y0, x1, y1, r = 0) => [horario(redondea([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [r, r, r, r], true))];
const poli = pts => [horario(pts)];

/* ---------- Signos ---------- */
function signos(G) {
  const m = G / 2, T = H - m, B = m, M = H / 2;      // líneas de arriba, abajo y centro
  const w = 480, I = m, D = w - m;                   // izquierda y derecha
  const t = (...p) => trazo(p, G), c = (...p) => trazo(p, G, { cerrada: true });
  const R = 165, r = 138;                            // esquinas grandes y medianas
  const v = (x, y0 = 0, y1 = H) => caja(x - m, y0, x + m, y1);
  const h = (y, x0, x1) => caja(x0, y - m, x1, y + m);
  const punto = (x, y) => caja(x - m * 1.08, y, x + m * 1.08, y + G * 1.08, 16);
  const oe = G * 1.13;                               // ancho en horizontal de las diagonales
  const diag = (xa, xb, a = oe) => poli([[xa, H], [xa + a, H], [xb + a, 0], [xb, 0]]);
  const s = {};
  const pon = (letra, ancho, ...partes) => { s[letra] = { ancho, partes: partes.flat() }; };

  // Números: todos igual de anchos, para que el marcador no baile
  pon('0', w, c([I, B, R], [D, B, R], [D, T, R], [I, T, R]));
  pon('1', w, poli([[330, H], [232, H], [70, 590], [70, 452], [212, 548], [212, 0], [330, 0]]));
  pon('2', w, t([I, 500], [I, T, r], [D, T, r], [D, 388, 92], [I + 28, B + 34, 0], [I + 28, B, 0], [w - 8, B]),
    poli([[I - m + 8, 0], [w - 8, 0], [w - 8, G], [I - m + 8, G]]));
  pon('3', w, t([I, 520], [I, T, r], [D - 8, T, r], [D - 8, M + 4, 128], [170, M + 4]), t([170, M + 4], [D, M + 4, 132], [D, B, r], [I, B, r], [I, 180]));
  pon('4', w, poli([[250, H], [376, H], [144, 262], [w + 6, 262], [w + 6, 146], [4, 146], [4, 246]]), v(330, 0, 420));
  pon('5', w, t([w - 26, T], [I + 8, T], [I + 8, 392], [D, 392, 146], [D, B, r], [I, B, r], [I, 172]));
  pon('6', w, t([w - 46, T], [I, T, R], [I, B + 40]), c([I, B, r + 8], [D, B, r + 8], [D, 396, r], [I, 396, r]));
  pon('7', w, poli([[8, H], [w - 6, H], [w - 6, H - G + 6], [252, 0], [122, 0], [334, H - G], [8, H - G]]));
  pon('8', w, c([I + 12, M - 2, 118], [D - 12, M - 2, 118], [D - 12, T, 124], [I + 12, T, 124]), c([I, B, r], [D, B, r], [D, M + 22, 124], [I, M + 22, 124]));
  pon('9', w, t([46, B], [D, B, R], [D, T - 40]), c([I, 304, r], [D, 304, r], [D, T, r + 8], [I, T, r + 8]));

  pon('A', w, t([I, 0], [I, T, 190], [D, T, 190], [D, 0]), h(250, I, D));
  pon('B', w, c([I, M + 4], [D - 22, M + 4, 124], [D - 22, T, 124], [I, T]), c([I, B], [D, B, 134], [D, M + 4, 128], [I, M + 4]));
  pon('C', w, t([D, 486], [D, T, R], [I, T, R], [I, B, R], [D, B, R], [D, 214]));
  pon('D', w, c([I, B], [D, B, 190], [D, T, 190], [I, T]));
  pon('E', 446, t([446, T], [I, T], [I, B], [446, B]), h(M, I, 410));
  pon('F', 432, t([432, T], [I, T], [I, 0]), h(M - 14, I, 396));
  pon('G', w, t([D, 500], [D, T, R], [I, T, R], [I, B, R], [D, B, R], [D, 334], [256, 334]));
  pon('H', w, v(I), v(D), h(M, I, D));
  pon('I', G, v(m));
  pon('J', 420, t([420 - m, H], [420 - m, B, R], [I, B, R - 10], [I, 200]));
  pon('K', w + 6, v(I), poli([[336, H], [w - 8, H], [212, 346], [w + 6, 0], [340, 0], [G, 292], [G, 442]]));
  pon('L', 424, t([I, H], [I, B], [424, B]));
  pon('M', 620, v(I), v(620 - m), poli([[0, H], [G + 14, H], [310, 366], [606 - G, H], [620, H], [620, 560], [310, 186], [0, 560]]));
  pon('N', w + 8, v(I), v(w + 8 - m), poli([[0, H], [G + 12, H], [w + 8, 0], [w - G - 4, 0]]));
  pon('O', w, c([I, B, R], [D, B, R], [D, T, R], [I, T, R]));
  pon('P', w, c([I, 268], [D, 268, r], [D, T, r], [I, T]), v(I, 0, 400));
  pon('Q', w, c([I, B, R], [D, B, R], [D, T, R], [I, T, R]), poli([[262, 214], [396, 214], [w + 26, -36], [w - 108, -36]]));
  pon('R', w, c([I, 284], [D, 284, r], [D, T, r], [I, T]), v(I, 0, 400), poli([[212, 300], [348, 300], [w + 8, 0], [w - 128, 0]]));
  pon('S', w, t([D, 508], [D, T, r], [I, T, r], [I, M, r], [D, M, r], [D, B, r], [I, B, r], [I, 192]));
  pon('T', 460, h(T, 0, 460), v(230));
  pon('U', w, t([I, H], [I, B, R], [D, B, R], [D, H]));
  pon('V', 510, poli([[0, H], [G + 14, H], [255, 196], [496 - G, H], [510, H], [510 - 190, 0], [190, 0]]));
  pon('W', 720, poli([[0, H], [G + 6, H], [206, 236], [296, H], [424, H], [514, 236], [714 - G, H], [720, H], [586, 0], [454, 0], [360, 440], [266, 0], [134, 0]]));
  pon('X', 500, diag(6, 500 - oe - 12, oe + 6), diag(500 - oe - 12, 6, oe + 6));
  pon('Y', 500, poli([[0, H], [G + 20, H], [250, 414], [480 - G, H], [500, H], [309, 296], [191, 296]]), v(250, 0, 330));
  pon('Z', w - 20, h(T, 14, w - 24), h(B, 6, w - 20), poli([[w - 24 - oe - 28, H - G + 8], [w - 24, H - G + 1], [oe + 34, G - 1], [6, G - 8]]));

  const acento = x => poli([[x - 18, 748], [x + 62, 868], [x + 182, 868], [x + 74, 748]]);
  for (const [con, sin, x] of [['Á', 'A', 178], ['É', 'E', 168], ['Í', 'I', -6], ['Ó', 'O', 178], ['Ú', 'U', 178]]) s[con] = { ancho: s[sin].ancho, partes: [...s[sin].partes, ...acento(x)] };
  s['Ñ'] = { ancho: s.N.ancho, partes: [...s.N.partes, ...trazo([[104, 762], [104, 812, 34], [246, 812, 34], [246, 784, 24], [386, 784, 34], [386, 838]], 70)] };

  pon(':', G + 12, punto(m + 6, 96), punto(m + 6, H - 96 - G * 1.08));
  pon('.', G + 12, punto(m + 6, 0));
  pon(',', G + 14, poli([[2, G], [G + 14, G], [G + 14, 20], [58, -128], [-24, -128], [24, 0], [2, 0]]));
  pon('·', G + 12, punto(m + 6, M - m));
  pon('-', 280, h(M - 20, 0, 280));
  pon('+', 400, h(M - 20, 0, 400), v(200, M - 220, M + 180));
  pon('/', 330, poli([[212, H + 30], [330, H + 30], [118, -60], [0, -60]]));
  pon('!', G + 12, poli([[4, H], [G + 8, H], [G - 4, 214], [16, 214]]), punto(m + 6, 0));
  pon('¡', G + 12, poli([[16, 486], [G - 4, 486], [G + 8, 0], [4, 0]]), punto(m + 6, H - G * 1.08));
  pon('?', 440, t([I, 520], [I, T, r], [440 - m, T, r], [440 - m, 396, 90], [220, 330, 60], [220, 214]), punto(220, 0));
  pon('¿', 440, t([440 - m, 180], [440 - m, B, r], [I, B, r], [I, 304, 90], [220, 370, 60], [220, 486]), punto(220, H - G * 1.08));
  pon('º', 300, trazo([[44, 424, 92], [256, 424, 92], [256, 656, 92], [44, 656, 92]], 88, { cerrada: true }));
  s[' '] = { ancho: 190, partes: [], pegado: true };
  return s;
}

/* ---------- Archivo de letra (TrueType dentro de WOFF) ---------- */
function crearFuente(G, nombre, peso) {
  const E = 2, aire = 40;                            // unidades por milésima y margen a cada lado
  const todos = signos(G), letras = Object.keys(todos).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  const glifos = [{ ancho: 500, contornos: [] }, ...letras.map(l => {
    const g = todos[l], a = g.pegado ? 0 : aire;
    const contornos = g.partes.map(p => {
      const q = p.map(([x, y]) => [Math.round((x + a) * E), Math.round(y * E)]);
      return q.filter((v, i) => { const u = q[(i - 1 + q.length) % q.length]; return u[0] !== v[0] || u[1] !== v[1]; });
    }).filter(p => p.length > 2);
    return { ancho: Math.round((g.ancho + 2 * a) * E), contornos };
  })];

  const juntar = xs => Buffer.concat(xs.map(x => Buffer.isBuffer(x) ? x : Buffer.from(x)));
  const i16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
  const i32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
  const par = b => b.length % 4 ? juntar([b, Buffer.alloc(4 - b.length % 4)]) : b;

  let XN = 0, YN = 0, XX = 0, YX = 0, maxPuntos = 0, maxContornos = 0;
  const datos = glifos.map(g => {
    if (!g.contornos.length) return Buffer.alloc(0);
    const pts = g.contornos.flat(), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    g.caja = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    XN = Math.min(XN, g.caja[0]); YN = Math.min(YN, g.caja[1]); XX = Math.max(XX, g.caja[2]); YX = Math.max(YX, g.caja[3]);
    maxPuntos = Math.max(maxPuntos, pts.length); maxContornos = Math.max(maxContornos, g.contornos.length);
    let fin = -1; const fines = g.contornos.map(c => (fin += c.length));
    const marcas = [], bx = [], by = []; let ax = 0, ay = 0;
    pts.forEach(([x, y], i) => {
      let f = i === 0 ? 0x41 : 1;                    // 0x40: los contornos se pisan entre sí
      const dx = x - ax, dy = y - ay; ax = x; ay = y;
      if (dx === 0) f |= 16; else if (Math.abs(dx) < 256) { f |= 2 | (dx > 0 ? 16 : 0); bx.push(Math.abs(dx)); } else bx.push((dx >> 8) & 255, dx & 255);
      if (dy === 0) f |= 32; else if (Math.abs(dy) < 256) { f |= 4 | (dy > 0 ? 32 : 0); by.push(Math.abs(dy)); } else by.push((dy >> 8) & 255, dy & 255);
      marcas.push(f);
    });
    return par(juntar([i16(g.contornos.length, ...g.caja), i16(...fines), i16(0), marcas, bx, by]));
  });
  const loca = []; let pos = 0; for (const d of datos) { loca.push(pos); pos += d.length; } loca.push(pos);

  const codigos = letras.map(l => l.codePointAt(0)), tramos = [];
  codigos.forEach((c, i) => { const u = tramos.at(-1); if (u && c === u.b + 1) u.b = c; else tramos.push({ a: c, b: c, g: i + 1 }); });
  tramos.push({ a: 0xffff, b: 0xffff, g: 0 });
  const n = tramos.length, pot = 2 ** Math.floor(Math.log2(n));
  const mapa = juntar([i16(4, 16 + 8 * n, 0, 2 * n, 2 * pot, Math.log2(pot), 2 * (n - pot)), i16(...tramos.map(x => x.b)), i16(0),
    i16(...tramos.map(x => x.a)), i16(...tramos.map(x => x.a === 0xffff ? 1 : x.g - x.a)), i16(...tramos.map(() => 0))]);

  const utf16 = t => { const b = Buffer.alloc(t.length * 2); [...t].forEach((l, i) => b.writeUInt16BE(l.charCodeAt(0), i * 2)); return b; };
  const nombres = [[1, nombre], [2, 'Regular'], [4, nombre], [6, nombre.replace(/ /g, '')]].map(([id, t]) => [id, utf16(t)]);
  let desp = 0; const registros = nombres.map(([id, b]) => { const r = i16(3, 1, 0x409, id, b.length, desp); desp += b.length; return r; });

  const alto = 900 * E, bajo = 200 * E, anchos = glifos.map(g => g.ancho);
  const tablas = {
    'OS/2': juntar([i16(4, Math.round(anchos.reduce((a, b) => a + b) / anchos.length), peso, 5, 0, 1300, 1200, 0, 150, 1300, 1200, 0, 700, 100, 500, 0),
      Buffer.alloc(10), i32(1, 0, 0, 0), Buffer.from('NVRI'), i16(0x40, codigos[0], codigos.at(-1), alto, -bajo, 0, alto, bajo), i32(1, 0), i16(H * E, H * E, 0, 32, 1)]),
    cmap: juntar([i16(0, 1, 3, 1), i32(12), mapa]),
    glyf: juntar(datos),
    head: juntar([i32(0x00010000, 0x00010000, 0, 0x5F0F3CF5), i16(0x000B, 1000 * E), Buffer.alloc(16), i16(XN, YN, XX, YX, 0, 8, 2, 1, 0)]),
    hhea: juntar([i32(0x00010000), i16(alto, -bajo, 0, Math.max(...anchos), 0, 0, XX, 1, 0, 0, 0, 0, 0, 0, 0, glifos.length)]),
    hmtx: juntar(glifos.map(g => i16(g.ancho, g.caja ? g.caja[0] : 0))),
    loca: i32(...loca),
    maxp: juntar([i32(0x00010000), i16(glifos.length, maxPuntos, maxContornos, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: juntar([i16(0, nombres.length, 6 + 12 * nombres.length), ...registros, ...nombres.map(x => x[1])]),
    post: juntar([i32(0x00030000, 0), i16(-200, 100), i32(0, 0, 0, 0, 0)]),
  };
  const suma = b => { const p = par(b); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
  const et = Object.keys(tablas).sort(), k = et.length, p2 = 2 ** Math.floor(Math.log2(k));
  const cab = juntar([i32(0x00010000), i16(k, p2 * 16, Math.log2(p2), (k - p2) * 16)]);
  let o = 12 + 16 * k; const dir = et.map(e => { const r = juntar([Buffer.from(e), i32(suma(tablas[e]), o, tablas[e].length)]); o += par(tablas[e]).length; return r; });
  const total = suma(juntar([cab, ...dir, ...et.map(e => par(tablas[e]))]));
  tablas.head.writeUInt32BE((0xB1B0AFBA - total) >>> 0, 8);

  const comp = et.map(e => { const z = deflateSync(tablas[e], { level: 9 }); return z.length < tablas[e].length ? z : tablas[e]; });
  let ow = 44 + 20 * k; const dirW = et.map((e, i) => { const r = juntar([Buffer.from(e), i32(ow, comp[i].length, tablas[e].length, suma(e === 'head' ? juntar([tablas.head.subarray(0, 8), i32(0), tablas.head.subarray(12)]) : tablas[e]))]); ow += par(comp[i]).length; return r; });
  return juntar([Buffer.from('wOFF'), i32(0x00010000, ow), i16(k, 0), i32(o), i16(1, 0), i32(0, 0, 0, 0, 0), ...dirW, ...comp.map(par)]);
}

const letra = crearFuente(116, 'Sin Frenos', 700);
writeFileSync(raiz + 'letra.woff', letra);
console.log(`letra.woff: ${(letra.length / 1024).toFixed(1)} KB`);

/* ---------- Logotipo: la I de SIN es el coche. Se escribe dentro de index.html ---------- */
{
  const s = signos(138), aire = 62, salto = 235, ancho = 262;
  const camino = (partes, x, y) => partes.map(p => 'M' + p.map(([a, b]) => `${Math.round((a + x) / 2)} ${Math.round((y - b) / 2)}`).join('L') + 'Z').join('');
  const fila = (letras, y) => {
    let x = 0, d = '', hueco = 0;
    for (const l of letras) { if (l === 'I') { hueco = x; x += ancho + aire; continue; } d += camino(s[l].partes, x, y); x += s[l].ancho + aire; }
    return { d, ancho: x - aire, hueco };
  };
  const a = fila('SIN', H), b = fila('FRENOS', H * 2 + salto), m = v => +(v / 2).toFixed(1);
  const caja = (x, y, w, h, r, c) => `<rect x="${m(a.hueco + x)}" y="${m(y)}" width="${m(w)}" height="${m(h)}" rx="${m(r)}"${c ? ` fill="${c}"` : ''}/>`;
  const svg = `<svg viewBox="0 0 ${m(b.ancho)} ${m(H * 2 + salto)}" role="img" aria-label="Sin Frenos"><path d="${a.d}${b.d}"/><g class="el-coche" fill="var(--tu)">${caja(0, 0, ancho, H, 74)}${caja(36, 158, ancho - 72, 96, 26, '#000')}${caja(50, 566, ancho - 100, 40, 16, '#000')}</g></svg>`;
  const html = readFileSync(raiz + 'index.html', 'utf8');
  writeFileSync(raiz + 'index.html', html.replace(/<!-- logo -->[\s\S]*?<!-- \/logo -->/, `<!-- logo -->${svg}<!-- /logo -->`));
  console.log(`logotipo: ${(svg.length / 1024).toFixed(1)} KB dentro de index.html`);
}