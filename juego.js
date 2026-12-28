/* SIN FRENOS · juego.js
   Dibujo, controles, pantallas, marcas y retos. El tráfico está en motor.js y el sonido en sonido.js. */
(function () {
'use strict';
const { Partida, velocidad, camino, ESCALA, DE_FRENTE, CARRILES, TU, TIPOS, V_FRENTE } = Motor;
const $ = id => document.getElementById(id);
const COLOR = { tu: '#ff7a5c', amarillo: '#ffe2a0', menta: '#a9e8cf', cielo: '#a8d4ff', lila: '#cdbcff', rosa: '#ffc4d3', blanco: '#ffffff', coche: '#f1f1ef' };
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const letra = (px, g) => `${Math.round(px * 10) / 10}px "Sin Frenos", system-ui, sans-serif`;
const acotar = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------- Lo que se guarda en el móvil ---------- */
const CLAVE = 'sin-frenos';
const datos = { marcas: [], ajustes: { sonido: true, musica: true, vibra: true }, partidas: 0, reto: 0, acumulado: 0 };
try {
  const d = JSON.parse(localStorage.getItem(CLAVE)) || {};
  Object.assign(datos, d, { ajustes: { ...datos.ajustes, ...d.ajustes } });
  datos.marcas = (d.marcas || []).filter(m => m && m.t > 0).sort((a, b) => b.t - a.t).slice(0, 10);
} catch { /* sin permiso para guardar: se juega igual */ }
function guardar() {
  // Un reto cumplido se da por hecho aunque cierres el juego antes de empezar otra partida.
  const d = retoHecho ? { ...datos, reto: datos.reto + 1, acumulado: 0 } : datos;
  try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch { /* nada */ }
}

/* ---------- Cómo se escriben los tiempos ---------- */
function trozos(ms) {
  const d = Math.floor(ms / 100);
  return [`${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')}`, `,${d % 10}`];
}
const reloj = ms => trozos(ms).join('');
const segundos = ms => (Math.max(100, ms) / 1000).toFixed(1).replace('.', ',');
const dia = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const fecha = f => dia.format(new Date(f)).replace(/ de /g, ' ').replace('.', '');

/* ---------- Retos: uno cada vez, para que siempre haya algo por lo que volver ---------- */
const RETOS = [
  ['Aguanta 15 segundos', 't', 15], ['Adelanta a 40 vehículos en una partida', 'adelantados', 40],
  ['Esquiva por los pelos 2 veces en una partida', 'apuros', 2], ['Llega a 180 km/h', 'v', 180],
  ['Aguanta 30 segundos', 't', 30], ['Pasa 5 segundos en sentido contrario', 'deCara', 5],
  ['Adelanta a 80 camiones y autobuses entre varias partidas', 'pesados', 80, true], ['Encadena 3 esquivas por los pelos', 'racha', 3],
  ['Llega a 220 km/h', 'v', 220], ['Adelanta a 130 vehículos en una partida', 'adelantados', 130],
  ['Pasa por debajo de 6 puentes entre varias partidas', 'puentes', 6, true], ['Aguanta 45 segundos', 't', 45],
  ['Esquiva por los pelos 8 veces en una partida', 'apuros', 8], ['Pasa 12 segundos en sentido contrario', 'deCara', 12],
  ['Llega a 250 km/h', 'v', 250], ['Aguanta un minuto', 't', 60],
  ['Encadena 5 esquivas por los pelos', 'racha', 5], ['Adelanta a 300 camiones y autobuses entre varias partidas', 'pesados', 300, true],
  ['Adelanta a 250 vehículos en una partida', 'adelantados', 250], ['Llega a 290 km/h', 'v', 290],
  ['Aguanta minuto y medio', 't', 90], ['Esquiva por los pelos 20 veces en una partida', 'apuros', 20],
  ['Encadena 8 esquivas por los pelos', 'racha', 8], ['Llega a 325 km/h', 'v', 325], ['Aguanta 2 minutos', 't', 120],
];
function retoDe(i) {
  if (i < RETOS.length) { const [texto, que, meta, suma] = RETOS[i]; return { texto, que, meta, suma: !!suma }; }
  const k = i - RETOS.length + 1;                    // cuando se acaban, sigue subiendo el listón
  return k % 2 ? { texto: `Adelanta a ${1000 + 500 * k} vehículos entre varias partidas`, que: 'adelantados', meta: 1000 + 500 * k, suma: true }
    : { texto: `Aguanta ${reloj((120 + 10 * k) * 1000).slice(0, -2)} minutos`, que: 't', meta: 120 + 10 * k, suma: false };
}
let reto = retoDe(datos.reto), retoHecho = false;
function llevaReto() {
  const x = { t: p.t, v: p.v, adelantados: p.adelantados, pesados: p.pesados, deCara: p.deCara, apuros: cuenta.apuros, racha: cuenta.rachaMax, puentes: cuenta.puentes }[reto.que];
  return (reto.suma ? datos.acumulado : 0) + (p.demo ? 0 : x);
}
function pintarReto(lleva) {
  const hecho = retoHecho, va = hecho ? 1 : acotar(lleva / reto.meta, 0, 1);
  for (const e of document.querySelectorAll('[data-reto]')) {
    e.classList.toggle('hecho', hecho);
    e.innerHTML = `<small>${hecho ? 'RETO CUMPLIDO' : `RETO ${datos.reto + 1}`}</small>${reto.texto}<span>${Math.min(reto.meta, Math.floor(lleva))}/${reto.meta}</span><i style="--va:${va}"></i>`;
  }
}

/* ---------- Medidas y dibujos preparados ---------- */
const lienzo = $('pista'), g = lienzo.getContext('2d', { alpha: false });
let W = 0, H = 0, L = 30, x0 = 0, yc = 0, dpr = 1, S = {};
const X = carril => x0 + (carril + 0.5) * L, Y = d => yc - d * L;
const appIphone = navigator.standalone === true;      // abierto desde la pantalla de inicio de un iPhone
document.documentElement.classList.toggle('app-iphone', appIphone);

function ajustar() {
  // Ahí el iPhone da la altura sin contar la franja de la hora, y quedaba ese hueco en negro por abajo.
  const hueco = appIphone && window.innerWidth === screen.width ? screen.height - window.innerHeight : 0, falta = hueco > 0 && hueco <= 62 ? hueco : 0;
  document.documentElement.style.setProperty('--falta', falta + 'px');
  const barra = $('barra').offsetHeight;
  dpr = Math.min(3, window.devicePixelRatio || 1);
  W = Math.max(240, window.innerWidth); H = Math.max(320, window.innerHeight + falta - barra);     // algunos móviles abren con tamaño cero
  L = Math.min((W - 6) / CARRILES, H / 18.2);
  x0 = (W - L * CARRILES) / 2; yc = H * 0.745;
  lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr);
  lienzo.style.width = W + 'px'; lienzo.style.height = H + 'px';
  document.documentElement.style.setProperty('--ancho', Math.min(W, L * CARRILES + 6) + 'px');
  if (p) { p.delante = yc / L; p.detras = (H - yc) / L; }
  prepararDibujos();
}

function caja(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); }

function dibujo(anchoL, altoL, aire, pinta) {
  const w = anchoL * L + 2 * aire, h = altoL * L + 2 * aire, t = document.createElement('canvas');
  t.width = Math.ceil(w * dpr); t.height = Math.ceil(h * dpr);
  const c = t.getContext('2d'); c.scale(dpr, dpr); c.translate(aire, aire);
  pinta(c, anchoL * L, altoL * L);
  return { t, w: t.width / dpr, h: t.height / dpr };
}
function carroceria(c, w, h, color, u) {
  c.fillStyle = color; caja(c, 0, 0, w, h, 0.17 * u);
  c.fillStyle = '#000'; caja(c, w * 0.13, h * 0.225, w * 0.74, h * 0.135, 0.05 * u); caja(c, w * 0.19, h * 0.81, w * 0.62, h * 0.055, 0.03 * u);
}
function camion(c, w, h, u) {
  c.fillStyle = COLOR.coche; caja(c, w * 0.08, 0, w * 0.84, 0.56 * u, 0.13 * u); caja(c, 0, 0.64 * u, w, h - 0.64 * u, 0.08 * u);
  c.fillStyle = '#000'; caja(c, w * 0.17, 0.16 * u, w * 0.66, 0.13 * u, 0.04 * u);
}
function prepararDibujos() {
  const T = TIPOS;
  S = {
    coche: dibujo(T.coche.ancho, T.coche.largo, 1, (c, w, h) => carroceria(c, w, h, COLOR.coche, L)),
    camion: dibujo(T.camion.ancho, T.camion.largo, 1, (c, w, h) => camion(c, w, h, L)),
    trailer: dibujo(T.trailer.ancho, T.trailer.largo, 1, (c, w, h) => camion(c, w, h, L)),
    bus: dibujo(T.bus.ancho, T.bus.largo, 1, (c, w, h) => {
      c.fillStyle = COLOR.amarillo; caja(c, 0, 0, w, h, 0.15 * L);
      c.fillStyle = '#000'; caja(c, w * 0.13, 0.14 * L, w * 0.74, 0.19 * L, 0.05 * L);
      c.fillStyle = '#e2c283'; caja(c, w * 0.3, h * 0.36, w * 0.4, 0.34 * L, 0.05 * L); caja(c, w * 0.3, h * 0.66, w * 0.4, 0.34 * L, 0.05 * L);
    }),
    tu: dibujo(TU.ancho, TU.largo, 14, (c, w, h) => {
      c.shadowColor = 'rgba(255,122,92,.75)'; c.shadowBlur = 13 * dpr; c.fillStyle = COLOR.tu; caja(c, 0, 0, w, h, 0.17 * L); c.shadowColor = 'transparent';
      carroceria(c, w, h, COLOR.tu, L);
    }),
    frente: dibujo(0.62, 9, 1, (c, w, h) => {        // de abajo arriba: luz, coche y estela
      const y1 = h - 2.6 * L, y0 = y1 - TU.largo * L;
      const e = c.createLinearGradient(0, 0, 0, y0 + 0.3 * L); e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(1, 'rgba(255,255,255,.5)');
      c.fillStyle = e; c.fillRect(w * 0.1, 0, w * 0.8, y0 + 0.3 * L);
      const f = c.createLinearGradient(0, y1 - 0.1 * L, 0, h); f.addColorStop(0, 'rgba(255,244,214,.5)'); f.addColorStop(1, 'rgba(255,244,214,0)');
      c.fillStyle = f; c.fillRect(0, y1 - 0.1 * L, w, h - y1);
      c.save(); c.translate(0, y1); c.scale(1, -1); carroceria(c, w, TU.largo * L, '#ffffff', L); c.restore();
    }),
  };
  S.aviso = g.createLinearGradient(0, 0, 0, 5.5 * L); S.aviso.addColorStop(0, 'rgba(255,244,214,.62)'); S.aviso.addColorStop(1, 'rgba(255,244,214,0)');
  S.rastro = g.createLinearGradient(0, yc + 0.5 * L, 0, H); S.rastro.addColorStop(0, 'rgba(255,122,92,.75)'); S.rastro.addColorStop(1, 'rgba(255,122,92,0)');
  S.izq = g.createLinearGradient(0, 0, W * 0.24, 0); S.izq.addColorStop(0, 'rgba(255,255,255,.2)'); S.izq.addColorStop(1, 'rgba(255,255,255,0)');
  S.der = g.createLinearGradient(W, 0, W * 0.76, 0); S.der.addColorStop(0, 'rgba(255,255,255,.2)'); S.der.addColorStop(1, 'rgba(255,255,255,0)');
}

/* ---------- Estado ---------- */
let p = null, estado = 'inicio', corriendo = false, antes = 0;
let cuenta = {}, pintadas = [], piezas = [], globos = [], rastro = [], rotulo = null, puente = null;
let sacudida = 0, parada = 0, golpe = null, luzIzq = 0, luzDer = 0, record = 0, pasado = false, resultado = null, atras = 0;
const contadorNuevo = () => ({ apuros: 0, racha: 0, rachaMax: 0, ultimo: -9, puentes: 0 });

function nuevaAutopista() {
  const q = new Partida({ delante: yc / L, detras: (H - yc) / L }).calentar();
  rastro = []; piezas = []; globos = []; rotulo = null; puente = null; golpe = null; sacudida = 0; pintadas = []; cuenta = contadorNuevo();
  return q;
}

// Todo lo que va pintado en el asfalto: velocidades redondas, tus marcas y los puentes que cruzan por encima.
function cuando(v) { let a = 0, b = 2000; while (b - a > 0.001) { const m = (a + b) / 2; if (velocidad(m) < v) a = m; else b = m; } return a; }
function pintarAsfalto() {
  const s0 = p.s, t = datos.marcas.map(m => m.t / 1000);
  pintadas = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600].map(v => ({ que: 'cifra', v, s: s0 + camino(cuando(v)) }));
  record = t[0] || 0; pasado = false;
  let ultimo = 0;
  for (let i = t.length - 1; i > 0; i--) if (t[i] > 5 && t[i] - ultimo > 1.2 && record - t[i] > 1) { ultimo = t[i]; pintadas.push({ que: 'marca', t: t[i], puesto: i + 1, s: s0 + camino(t[i]) }); }
  if (record) pintadas.push({ que: 'record', t: record, s: s0 + camino(record) });
  if (datos.partidas < 3) pintadas.push({ que: 'flechas', s: s0 + 9 });
  proximoPuente(s0, 17 + 9 * Math.random());
  const av = $('avance');
  av.innerHTML = '<i></i>' + t.slice(1).filter(x => record && x / record < 0.985).map(x => `<span style="left:${(100 * x / record).toFixed(2)}%"></span>`).join('');
  document.body.classList.toggle('sin-marcas', !record);
  document.body.classList.remove('por-record');
}
function proximoPuente(s0, t) {
  const coches = [], az = Math.random;
  for (let c = 0; c < 4; c++) for (let u = -9; u < 9; u += 2.6 + 2.4 * az()) coches.push({ c, u, v: (c < 2 ? -1 : 1) * (1.6 + 0.5 * c % 1.3) });
  puente = { s0, t, s: s0 + camino(t), ang: (az() < 0.5 ? -1 : 1) * (0.16 + 0.16 * az()), coches, bajo: false };
}

/* ---------- Dibujo ---------- */
function asfalto() {
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const xm = x0 + 7.5 * L;
  for (const m of pintadas) {
    const y = yc - (m.s - p.s) * L;
    if (y < -3 * L || y > H + 6 * L) continue;
    if (m.que === 'cifra') {
      g.save(); g.translate(xm, y); g.scale(1, 1.75); g.fillStyle = '#262626';
      g.font = letra(3.1 * L); g.fillText(m.v, 0, 0); g.font = letra(0.62 * L); g.fillText('KM/H', 0, 0.86 * L); g.restore();
    } else if (m.que === 'flechas') {
      g.fillStyle = '#4a4a4a';
      for (const [cx, d] of [[W * 0.22, -1], [W * 0.78, 1]]) {
        g.save(); g.translate(cx, y); g.scale(d * L, L); g.beginPath();
        g.moveTo(1.5, 0); g.lineTo(0.2, -1.15); g.lineTo(0.2, -0.42); g.lineTo(-1.4, -0.42); g.lineTo(-1.4, 0.42); g.lineTo(0.2, 0.42); g.lineTo(0.2, 1.15); g.closePath(); g.fill(); g.restore();
      }
    } else {
      const yl = y - TU.largo / 2 * L, rec = m.que === 'record', n = 24, u = 9 * L / n;
      if (rec) {
        g.fillStyle = COLOR.tu;
        for (let i = 0; i < n; i++) g.fillRect(x0 + 3 * L + i * u, yl - (i % 2 ? u : 0), u + 0.3, u);
        g.save(); g.translate(xm, yl - u - 0.42 * L); g.scale(1, 1.35); g.font = letra(1.25 * L); g.fillText('TU RÉCORD', 0, 0); g.restore();
      } else {
        g.fillStyle = '#6a6a6a';
        for (let i = 0; i < n; i += 2) g.fillRect(x0 + 3 * L + i * u, yl - 1, u, 2);
        g.font = letra(0.86 * L); g.textAlign = 'right'; g.fillText(`${m.puesto}.º`, x0 + 11.82 * L, yl - 0.3 * L); g.textAlign = 'center';
      }
    }
  }
}

function rayas() {
  const ciclo = 2.83 * L, largo = 0.9 * L * (1 + (p.v - 80) / 420), dy = ((p.s * L) % ciclo + ciclo) % ciclo, gr = Math.max(1, 0.045 * L);
  g.fillStyle = 'rgba(255,255,255,.4)';
  for (let c = 1; c < CARRILES; c++) if (c !== DE_FRENTE) for (let y = dy - ciclo; y < H; y += ciclo) g.fillRect(x0 + c * L - gr / 2, y, gr, largo);
  const gm = Math.max(1.3, 0.055 * L);
  g.fillStyle = COLOR.amarillo; g.fillRect(x0 + 3 * L - gm * 1.5, 0, gm, H); g.fillRect(x0 + 3 * L + gm * 0.5, 0, gm, H);
  g.fillStyle = pasado ? COLOR.tu : '#fff'; const gb = Math.max(1.5, 0.06 * L);
  g.fillRect(x0 - gb / 2, 0, gb, H); g.fillRect(x0 + CARRILES * L - gb / 2, 0, gb, H);
}

function trafico() {
  for (const a of p.avisos) {
    const k = 1 - a.falta / a.total; g.globalAlpha = acotar(k * 1.6, 0, 1) * (0.72 + 0.28 * Math.sin(k * 26));
    g.fillStyle = S.aviso; g.fillRect(X(a.carril) - 0.34 * L, 0, 0.68 * L, 5.5 * L);
  }
  g.globalAlpha = 1;
  for (const o of p.trafico) { const s = S[o.tipo]; g.drawImage(s.t, X(o.carril) - s.w / 2, Y(o.d) - s.h / 2, s.w, s.h); }
  for (const o of p.frente) { const s = S.frente; g.drawImage(s.t, X(o.carril) - s.w / 2, Y(o.d) + (TU.largo / 2 + 2.6) * L + 1 - s.h, s.w, s.h); }
}

function tuCoche(soloCoche) {
  if (rastro.length > 2 && !golpe && !soloCoche) {
    g.strokeStyle = S.rastro; g.lineWidth = Math.max(1.4, 0.065 * L); g.lineJoin = 'round';
    for (const lado of [-0.21, 0.21]) {
      g.beginPath(); g.moveTo(X(p.x + lado), yc + 0.55 * L);
      for (let i = rastro.length - 1; i >= 0; i--) { const y = yc + 0.55 * L + (p.s - rastro[i][0]) * L; if (y > H + L) break; g.lineTo(X(rastro[i][1] + lado), y); }
      g.stroke();
    }
  }
  const s = S.tu; g.save(); g.translate(X(p.x) + (golpe ? golpe.dx : 0), yc + (golpe ? golpe.dy : 0));
  g.rotate(golpe ? golpe.ang : acotar(p.vx * 0.021, -0.27, 0.27)); g.drawImage(s.t, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
}

function dibujarPuente(dt) {
  if (!puente) return;
  const y = yc - (puente.s - p.s) * L, alto = 3.5 * L, medio = alto / 2;
  if (y < -8 * L) return;
  if (y > H + 8 * L) { if (!p.choque) proximoPuente(puente.s0, puente.t + 26 + 20 * Math.random()); return; }
  g.save(); g.translate(W / 2, y); g.rotate(puente.ang);
  const lejos = 9 * L;
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(-lejos, -medio, 2 * lejos, alto);         // se transparenta: nunca te esconde un coche
  g.fillStyle = '#8a8a8a'; g.fillRect(-lejos, -medio, 2 * lejos, 0.09 * L); g.fillRect(-lejos, medio - 0.09 * L, 2 * lejos, 0.09 * L);
  g.fillStyle = '#4d4d4d'; g.fillRect(-lejos, -medio + 0.2 * L, 2 * lejos, 0.04 * L); g.fillRect(-lejos, medio - 0.24 * L, 2 * lejos, 0.04 * L);
  for (let c = 1; c < 4; c++) for (let u = -9; u < 9; u += 1.5) g.fillRect(u * L, -medio + (0.3 + 0.725 * c) * L, 0.55 * L, 0.035 * L);
  g.fillStyle = '#7d7d7d';
  for (const o of puente.coches) {
    o.u += o.v * dt; if (o.u > 9.6) o.u -= 19.2; else if (o.u < -9.6) o.u += 19.2;
    caja(g, (o.u - 0.42) * L, -medio + (0.44 + 0.725 * o.c) * L, 0.84 * L, 0.42 * L, 0.11 * L);
  }
  g.restore();
  if (puente.bajo) { g.globalAlpha = 0.5; tuCoche(true); g.globalAlpha = 1; }
  const dist = Math.abs((X(p.x) - W / 2) * Math.sin(puente.ang) - (yc - y) * Math.cos(puente.ang)), bajo = dist < medio;
  if (bajo !== puente.bajo) { puente.bajo = bajo; if (estado === 'juego') { Sonido.puente(bajo); if (!bajo) cuenta.puentes++; } }
}

function rotular(txt, x, y) { g.strokeStyle = '#000'; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeText(txt, x, y); g.fillText(txt, x, y); }
function adornos(dt) {
  for (let i = piezas.length - 1; i >= 0; i--) {
    const q = piezas[i]; q.t += dt; if (q.t > q.vida) { piezas.splice(i, 1); continue; }
    const roce = Math.exp(-dt * 2.6); q.vx *= roce; q.vy *= roce; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt;
    g.save(); g.globalAlpha = 1 - (q.t / q.vida) ** 2; g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = q.color; caja(g, -q.w / 2, -q.h / 2, q.w, q.h, Math.min(q.w, q.h) * 0.25); g.restore();
  }
  if (golpe && golpe.t < 0.4) {
    const k = golpe.t / 0.4; g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; g.lineWidth = (1 - k) * 0.35 * L + 0.5;
    g.beginPath(); g.arc(X(p.x), yc, (0.6 + 5.4 * (1 - (1 - k) ** 3)) * L, 0, 7); g.stroke();
  }
  g.textAlign = 'center';
  for (let i = globos.length - 1; i >= 0; i--) {
    const q = globos[i]; q.t += dt; if (q.t > 0.95) { globos.splice(i, 1); continue; }
    q.y += dt * 2.4 * L; const px = acotar(0.6 * L, 15, 24) * (1 + 0.5 * Math.max(0, 1 - q.t * 9));
    g.globalAlpha = q.t < 0.55 ? 1 : 1 - (q.t - 0.55) / 0.4; g.fillStyle = q.color; g.font = letra(px); rotular(q.txt, acotar(q.x, 76, W - 76), q.y);
  }
  g.globalAlpha = 1;
  if (rotulo) {
    rotulo.t += dt; if (rotulo.t > 2.1) rotulo = null;
    else {
      const e = acotar(rotulo.t * 6, 0, 1), px = acotar(0.86 * L, 21, 34);
      g.globalAlpha = Math.min(e, (2.1 - rotulo.t) * 3); g.fillStyle = rotulo.color; g.font = letra(px * (1.25 - 0.25 * e)); rotular(rotulo.txt, W / 2, yc + 3.9 * L);
      if (rotulo.sub) { g.fillStyle = '#d0d0d0'; g.font = `500 ${acotar(0.46 * L, 13, 17)}px system-ui, sans-serif`; rotular(rotulo.sub, W / 2, yc + 3.9 * L + px * 0.9); }
      g.globalAlpha = 1;
    }
  }
}

function dibujar(dt) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (estado === 'record') return gloria(dt);
  g.save();
  if (sacudida > 0.2 && !calma) g.translate((Math.random() - 0.5) * 2 * sacudida, (Math.random() - 0.5) * 2 * sacudida);
  asfalto(); rayas(); trafico(); tuCoche(); dibujarPuente(dt); adornos(dt);
  g.restore();
  if (luzIzq > 0.01) { g.globalAlpha = luzIzq; g.fillStyle = S.izq; g.fillRect(0, 0, W * 0.24, H); }
  if (luzDer > 0.01) { g.globalAlpha = luzDer; g.fillStyle = S.der; g.fillRect(W * 0.76, 0, W * 0.24, H); }
  g.globalAlpha = 1;
}

/* La vuelta de honor: tu coche solo, entre dos carriles vacíos, como en el icono. */
let fiesta = null;
function prepararFiesta() {
  const tonos = [COLOR.amarillo, COLOR.menta, COLOR.cielo, COLOR.lila, COLOR.rosa, '#ffffff'], az = Math.random;
  const alto = acotar(H * 0.2, 86, 176), u = alto / TU.largo;
  const confeti = Array.from({ length: calma ? 24 : 95 }, (_, i) => ({ x: az() * W, y: -az() * H * 1.1, v: 130 + 330 * az(), b: az() * 6, w: 5 + 6 * az(), h: 9 + 9 * az(), a: az() * 6, va: (az() - 0.5) * 7, color: tonos[i % 6] }));
  const lado = L; L = u; const coche = dibujo(TU.ancho, TU.largo, 26, (c, w, h) => {
    c.shadowColor = 'rgba(255,122,92,.6)'; c.shadowBlur = 24 * dpr; c.fillStyle = COLOR.tu; caja(c, 0, 0, w, h, 0.17 * L); c.shadowColor = 'transparent'; carroceria(c, w, h, COLOR.tu, L);
  }); L = lado;
  fiesta = { t: 0, y: 0, u, coche, confeti };
}
function gloria(dt) {
  const f = fiesta, u = f.u * 1.06, cx = W / 2, sube = 1 - Math.exp(-Math.max(0, f.t - 0.25) * 4.2), yf = H + f.u - (H * 0.3 + f.u) * sube;
  f.t += dt; f.y += 1150 * dt;
  const ciclo = u * 2, dy = f.y % ciclo;
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (const c of [-0.5, 0.5]) for (let y = dy - ciclo; y < H; y += ciclo) caja(g, cx + c * u - 2, y, 4, u * 0.95, 2);
  const r = g.createLinearGradient(0, yf, 0, H); r.addColorStop(0, 'rgba(255,122,92,.85)'); r.addColorStop(1, 'rgba(255,122,92,.05)');
  g.fillStyle = r; for (const c of [-0.2, 0.2]) g.fillRect(cx + c * f.u - 2.5, yf, 5, H - yf + 10);
  for (const q of f.confeti) {
    q.y += q.v * dt; q.a += q.va * dt; q.x += Math.sin(f.t * 2.2 + q.b) * 24 * dt;
    if (q.y > H + 20) { q.y = -20; q.x = Math.random() * W; }
    g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.scale(1, Math.abs(Math.cos(f.t * 3 + q.b)) * 0.75 + 0.25); g.fillStyle = q.color; caja(g, -q.w / 2, -q.h / 2, q.w, q.h, 2); g.restore();
  }
  const s = f.coche, m = Math.sin(f.t * 2.1) * 0.035;
  g.save(); g.translate(cx + Math.sin(f.t * 2.1) * 3, yf); g.rotate(m); g.drawImage(s.t, -s.w / 2, -s.h / 2, s.w, s.h); g.restore();
}

/* ---------- Un fotograma ---------- */
let velVista = -1, decVista = -1;
function marcador() {
  const v = Math.round(p.v), t = p.demo ? 0 : p.t * 1000, d = Math.floor(t / 100);
  if (v !== velVista) { velVista = v; $('vel').firstElementChild.textContent = v; }
  if (d !== decVista) {
    decVista = d; const [a, b] = trozos(t); $('tiempo').firstElementChild.textContent = a; $('tiempo').lastElementChild.textContent = b;
    if (record) $('avance').firstElementChild.style.transform = `scaleX(${Math.min(1, t / 1000 / record).toFixed(4)})`;
  }
}
function paso(dt) {
  luzIzq = Math.max(0, luzIzq - dt * 5); luzDer = Math.max(0, luzDer - dt * 5);
  sacudida *= Math.exp(-dt * 7);
  if (estado === 'cuenta') { contar(dt); return; }
  if (estado === 'record') return;
  if (golpe) { golpe.t += dt; golpe.dx += golpe.vx * dt; golpe.dy += golpe.vy * dt; golpe.ang += golpe.va * dt; const k = Math.exp(-dt * 4); golpe.vx *= k; golpe.vy *= k; golpe.va *= k; }
  if (parada > 0) { parada -= dt; return; }
  p.avanzar(dt);
  if (!rastro.length || p.s - rastro.at(-1)[0] > 0.1) { rastro.push([p.s, p.x]); if (rastro.length > 90) rastro.shift(); }
  for (const e of p.sucesos) suceso(e);
  p.sucesos.length = 0;

  if (estado === 'juego') {

    marcador(); Sonido.latir(p.v, p.t, pasado); revisarMarcas();
    if (!retoHecho && llevaReto() >= reto.meta) { retoHecho = true; rotulo = { txt: 'RETO CUMPLIDO', sub: reto.texto, color: COLOR.menta, t: 0 }; Sonido.reto(); vibrar([12, 40, 12]); }
  } else if (estado === 'golpe' && golpe.t > 0.95) mostrarFinal();
  else if (estado === 'fin' && golpe && golpe.t > 2.6) corriendo = false;
}
function bucle(ahora) {
  if (!corriendo) return;
  requestAnimationFrame(bucle);
  const dt = Math.min(0.05, Math.max(0, (ahora - antes) / 1000)); antes = ahora;
  paso(dt); dibujar(dt);
}
function rodar() { if (corriendo) return; corriendo = true; antes = performance.now(); requestAnimationFrame(bucle); }

function revisarMarcas() {
  for (const m of pintadas) {
    if (m.hecha || !m.t || p.t < m.t) continue;
    m.hecha = true;
    if (m.que === 'record') {
      pasado = true; document.body.classList.add('por-record'); Sonido.record(); vibrar([20, 50, 20, 50, 60]); sacudida = 3;
      rotulo = { txt: '¡RÉCORD!', color: COLOR.tu, t: 0 };
      for (let i = 0; i < 26; i++) chispa(X(3 + 9 * Math.random()), yc - L * 0.6, [COLOR.tu, COLOR.amarillo, COLOR.menta, COLOR.cielo, COLOR.lila][i % 5], 7);
    } else { Sonido.marca(); vibrar(10); }
  }
}

function suceso(e) {
  if (e.que === 'pasa') { if (estado === 'juego') { if (e.tipo === 'frente') Sonido.deCara(e.lado); else Sonido.pasa(e.lado, e.tipo, p.v); } }
  else if (e.que === 'apuro' && estado === 'juego') {
    cuenta.apuros++; cuenta.racha = p.t - cuenta.ultimo < 4.5 ? cuenta.racha + 1 : 1; cuenta.ultimo = p.t; cuenta.rachaMax = Math.max(cuenta.rachaMax, cuenta.racha);
    const txt = { esquive: '¡POR LOS PELOS!', hueco: '¡ENTRE DOS!', cara: '¡DE CARA!' }[e.clase] + (cuenta.racha > 1 ? ` ×${cuenta.racha}`.replace('×', 'X') : '');
    globos.push({ txt, x: X(p.x), y: yc + 1.7 * L, t: 0, color: cuenta.racha > 2 ? COLOR.amarillo : '#fff' });
    for (let i = 0; i < 5; i++) chispa(X(p.x), yc, i % 2 ? '#fff' : COLOR.tu, 4);
    Sonido.apuro(cuenta.racha); vibrar(14); sacudida = Math.max(sacudida, 1.6);
  } else if (e.que === 'borde') { sacudida = Math.max(sacudida, 2); Sonido.borde(e.dir); }
  else if (e.que === 'choque') chocar(e);
}
function chispa(x, y, color, fuerza) {
  const a = Math.random() * 6.28, v = (0.4 + Math.random()) * fuerza * L;
  piezas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 3 * L, w: (0.06 + 0.1 * Math.random()) * L, h: (0.14 + 0.16 * Math.random()) * L, a, va: (Math.random() - 0.5) * 14, color, t: 0, vida: 0.45 + 0.4 * Math.random() });
}
function vibrar(x) { if (datos.ajustes.vibra && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate(x); } catch { /* nada */ } }

/* ---------- Empezar, pausar, chocar ---------- */
const PANTALLAS = ['inicio', 'pausa', 'fin', 'record'];
let abierta = 0;                                     // cuándo se abrió la pantalla: los primeros toques, que vienen del volante, no cuentan
function mostrar(cual) {
  abierta = performance.now();
  for (const n of PANTALLAS) {
    const e = $(n); e.classList.remove('fuera');
    if (n === cual) { e.hidden = false; e.querySelector('.centro').scrollTop = 0; }
    else if (!e.hidden) { if (cual) e.hidden = true; else { e.classList.add('fuera'); setTimeout(() => { if (e.classList.contains('fuera')) { e.hidden = true; e.classList.remove('fuera'); } }, 210); } }
  }
  document.body.classList.remove('en-inicio', 'en-pausa', 'en-fin', 'en-record', 'en-juego');
  document.body.classList.add('en-' + (cual || 'juego'));
}

function jugar() {
  if (estado === 'juego') return;
  Sonido.arrancar(); Sonido.boton(); cerrarReto();
  p = nuevaAutopista().empezar(); retoHecho = false; estado = 'juego'; datos.partidas++; guardar();
  mostrar(null); pintarAsfalto(); velVista = decVista = -1; marcador(); Sonido.empezar(); rodar();
}
function girar(dir) {
  if (estado !== 'juego') return;
  if (dir < 0) luzIzq = 1; else luzDer = 1;
  if (p.girar(dir)) { Sonido.giro(dir); vibrar(6); }
}function pausar() {
  if (estado !== 'juego' && estado !== 'cuenta') return;
  estado = 'pausa'; $('cuenta').textContent = ''; Sonido.dormir(); corriendo = false; dibujar(0);
  tabla(-1); pintarReto(llevaReto()); mostrar('pausa');
}
function seguir() {
  if (estado !== 'pausa') return;
  Sonido.arrancar(); Sonido.despertar(); estado = 'cuenta'; atras = 3.001; mostrar(null); rodar();
}
function contar(dt) {
  const a = Math.ceil(atras); atras -= dt / 0.42; const b = Math.ceil(atras);
  if (b !== a || !$('cuenta').firstChild) { if (b > 0) { $('cuenta').innerHTML = `<b>${b}</b>`; Sonido.cuenta(false); } }
  if (atras <= 0) { $('cuenta').textContent = ''; estado = 'juego'; Sonido.cuenta(true); }
}

function apuntar() {
  const m = { t: Math.floor(p.t * 1000), v: Math.round(p.v), f: Date.now() }, previo = datos.marcas[0];
  const lista = [...datos.marcas, m].sort((a, b) => b.t - a.t).slice(0, 10);
  datos.marcas = lista;
  if (reto.suma) datos.acumulado = Math.min(reto.meta, llevaReto());
  guardar();
  return { ...m, puesto: lista.indexOf(m), previo: previo ? previo.t : 0 };
}
// El reto cumplido se enseña en la pantalla final y el siguiente entra en la próxima partida.
function cerrarReto() { if (!retoHecho) return; retoHecho = false; datos.reto++; datos.acumulado = 0; reto = retoDe(datos.reto); guardar(); }

function chocar(e) {
  estado = 'golpe'; parada = calma ? 0 : 0.08; sacudida = 0.42 * L; resultado = { ...apuntar(), causa: e };
  const o = e.con, dir = Math.sign(p.x - o.carril) || (Math.random() < 0.5 ? -1 : 1), deFrente = e.tipo === 'frente';
  golpe = { t: 0, dx: 0, dy: 0, ang: acotar(p.vx * 0.021, -0.27, 0.27), vx: dir * (e.lado ? 5 : 2) * L, vy: (deFrente ? 13 : e.lado ? 2.4 : 5) * L, va: dir * (e.lado ? 5.5 : 3.4) };
  const n = calma ? 10 : 34;
  for (let i = 0; i < n; i++) { chispa(X((p.x + o.carril) / 2), yc - (e.lado ? 0 : 0.5 * L), i % 5 < 3 ? COLOR.tu : '#fff', deFrente ? 15 : 10); piezas.at(-1).vida *= 1.9; }
  Sonido.choque(); vibrar([70, 30, 130]);
}
function terminar() {                                // «Salir» en la pausa: la partida cuenta igual
  Sonido.despertar(); Sonido.parar(); golpe = null;
  if (p.t < 3) return irAInicio();                   // acababas de empezar: no hay nada que apuntar
  resultado = { ...apuntar(), causa: null }; mostrarFinal();
}

const CONTRA = { coche: 'Choque contra un coche', camion: 'Choque contra un camión', trailer: 'Choque contra un tráiler', bus: 'Choque contra un autobús', frente: 'De frente, en sentido contrario' };
function mostrarFinal() {
  if (resultado.puesto === 0 && resultado.t >= 5000) return mostrarRecord();            // por debajo de 5 s no hay nada que celebrar
  estado = 'fin'; rellenarFinal(); mostrar('fin');
  if (golpe) rodar(); else corriendo = false;
}
function rellenarFinal() {
  const r = resultado;
  $('causa').textContent = r.causa ? CONTRA[r.causa.tipo] : 'Te has bajado en marcha';
  $('fin-tiempo').textContent = reloj(r.t);
  $('fin-datos').innerHTML = `Máx. <b>${r.v}</b> km/h · <b>${p.adelantados}</b> adelantados · <b>${cuenta.apuros}</b> por los pelos`;
  $('casi').innerHTML = casi(r);
  tabla(r.puesto); pintarReto(llevaRetoFinal());
}
const llevaRetoFinal = () => reto.suma ? datos.acumulado : llevaReto();
// Lo cerca que te has quedado: es lo que da ganas de probar otra vez.
function casi({ t, puesto }) {
  const m = datos.marcas;
  if (puesto === 0) return 'Es tu <b>mejor marca</b>.';
  if (puesto > 0) return m[0].t - t < 6000 ? `Has rozado tu récord: te han faltado <b>${segundos(m[0].t - t)} s</b>.` : `Entras el <b>${puesto + 1}.º</b>. El ${puesto}.º estaba a ${segundos(m[puesto - 1].t - t)} s.`;
  return `Te han faltado <b>${segundos(m[9].t - t)} s</b> para entrar en el top 10.`;
}
function tabla(mia) {
  let h = '<table><caption>TOP 10</caption><thead><tr><th></th><th>Fecha</th><th>Vel. máxima</th><th>Tiempo</th></tr></thead><tbody>';
  for (let i = 0; i < 10; i++) {
    const m = datos.marcas[i];
    h += m ? `<tr${i === mia ? ' class="tuya"' : ''}><td>${i + 1}</td><td>${fecha(m.f)}</td><td>${m.v}<small>km/h</small></td><td>${reloj(m.t)}</td></tr>` : `<tr class="vacia"><td>${i + 1}</td><td>–</td><td>–</td><td>–</td></tr>`;
  }
  for (const e of document.querySelectorAll('[data-tabla]')) e.innerHTML = h + '</tbody></table>';
}

function mostrarRecord() {
  const r = resultado, primera = !r.previo;
  estado = 'record'; prepararFiesta();
  $('rec-titulo').textContent = primera ? 'TU PRIMERA MARCA' : 'NUEVA MEJOR MARCA';
  $('rec-tiempo').textContent = reloj(primera ? 0 : r.previo);
  $('rec-mejora').textContent = primera ? 'Ya tienes un tiempo que batir.' : `${segundos(r.t - r.previo)} s más que tu récord anterior`;
  $('rec-datos').innerHTML = `Velocidad máxima <b>${r.v}</b> km/h`;
  $('btn-compartir').textContent = 'Compartir';
  mostrar('record'); Sonido.festejo(); vibrar([30, 60, 30, 60, 30, 60, 120]); rodar();
  const desde = r.previo, t0 = performance.now() + 700;               // el tiempo sube desde el récord viejo hasta el nuevo
  (function sube(ahora) {
    if (estado !== 'record') return;
    const k = calma ? 1 : acotar((ahora - t0) / 700, 0, 1); $('rec-tiempo').textContent = reloj(desde + (r.t - desde) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(sube);
  })(performance.now());
}

function irAInicio() {
  cerrarReto(); estado = 'inicio'; p = nuevaAutopista();
  document.body.classList.remove('por-record');
  const m = datos.marcas[0]; $('mejor').hidden = !m; if (m) $('mejor').innerHTML = `Tu récord <b>${reloj(m.t)}</b>`;
  pintarReto(reto.suma ? datos.acumulado : 0);
  mostrar('inicio'); rodar();
  if (hayNueva) location.reload();
}

/* ---------- Controles: media pantalla para cada lado ---------- */
document.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button) return;
  if (e.target.closest('button')) return;
  girar(e.clientX < window.innerWidth / 2 ? -1 : 1);
});
lienzo.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, e => e.preventDefault());

const PRINCIPAL = { inicio: jugar, fin: () => otra(), record: () => otra(), pausa: seguir };
function otra() { if (performance.now() - abierta > 260) jugar(); }
document.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') girar(-1);
  else if (k === 'arrowright' || k === 'd') girar(1);
  else if (k === 'escape' || k === 'p' || (k === ' ' && (estado === 'juego' || estado === 'pausa'))) { e.preventDefault(); if (estado === 'pausa') seguir(); else pausar(); }
  else if ((k === 'enter' || k === ' ') && PRINCIPAL[estado] && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); PRINCIPAL[estado](); }
});

const boton = (id, f) => $(id).addEventListener('click', f);
boton('btn-jugar', jugar); boton('btn-otra', otra); boton('btn-otra2', otra);
boton('btn-seguir', () => { seguir(); Sonido.boton(); }); boton('btn-salir', terminar); boton('btn-inicio', () => { Sonido.boton(); irAInicio(); });
boton('btn-pausa', () => { if (estado === 'pausa') seguir(); else pausar(); });
boton('btn-top', () => { Sonido.boton(); estado = 'fin'; rellenarFinal(); mostrar('fin'); corriendo = false; dibujar(0); });
boton('btn-compartir', async () => {
  const texto = `He aguantado ${reloj(resultado.t)} sin frenos, a ${resultado.v} km/h. ¿Me ganas?`, url = location.href.split(/[?#]/)[0];
  try { if (navigator.share) await navigator.share({ title: 'Sin Frenos', text: texto, url }); else { await navigator.clipboard.writeText(`${texto} ${url}`); $('btn-compartir').textContent = 'Copiado'; } } catch { /* lo ha cancelado */ }
});

for (const b of document.querySelectorAll('[data-ajuste]')) {
  const que = b.dataset.ajuste, pinta = () => b.setAttribute('aria-pressed', datos.ajustes[que]);
  if (que === 'vibra' && !navigator.vibrate) { b.hidden = true; continue; }        // el iPhone no deja vibrar a las webs
  if (que !== 'vibra') Sonido.quiere[que] = datos.ajustes[que];
  pinta();
  b.addEventListener('click', () => { datos.ajustes[que] = !datos.ajustes[que]; guardar(); pinta(); if (que === 'vibra') vibrar(30); else Sonido.ajustar(que, datos.ajustes[que]); });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pausar(); if (estado !== 'pausa') Sonido.dormir(); corriendo = false; }
  else if (estado !== 'pausa') { Sonido.despertar(); if (estado !== 'fin') rodar(); }
});
window.addEventListener('blur', () => { if (estado === 'juego') pausar(); });
window.addEventListener('resize', () => { if (getComputedStyle($('girar')).display !== 'none') pausar(); ajustar(); if (estado === 'record') prepararFiesta(); if (!corriendo) dibujar(0); });

/* ---------- Sin conexión e instalación ---------- */
let hayNueva = false, instalar = null;
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const teniaUno = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (teniaUno) { hayNueva = true; if (estado === 'inicio') location.reload(); } });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'nueva') { hayNueva = true; if (estado === 'inicio') location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('sin-red').hidden = false; }).catch(() => { /* sin https no se puede: se juega igual con conexión */ });
}
const yaInstalada = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; $('btn-instalar').hidden = false; });
window.addEventListener('appinstalled', () => { $('btn-instalar').hidden = true; });
if (navigator.standalone === false) $('btn-instalar').hidden = false;                 // iPhone y iPad: no hay aviso automático
if (yaInstalada && navigator.storage && navigator.storage.persist) navigator.storage.persist();
boton('btn-instalar', async () => {
  if (instalar) { instalar.prompt(); await instalar.userChoice; instalar = null; $('btn-instalar').hidden = true; }
  else $('btn-instalar').textContent = 'En Safari: Compartir → Añadir a pantalla de inicio';
});

/* ---------- Arranque ---------- */
ajustar(); tabla(-1); irAInicio();
if (document.fonts && document.fonts.load) document.fonts.load('20px "Sin Frenos"').then(() => { ajustar(); if (!corriendo) dibujar(0); });

// Para las pruebas: deja mirar y conducir desde fuera.
window.SinFrenos = { get partida() { return p; }, get estado() { return estado; }, get cuenta() { return cuenta; }, get puente() { return puente; }, get resultado() { return resultado; }, datos, girar, jugar, pausar, seguir, ver: () => ({ W, H, L, x0, yc, dpr }),
  fotograma(dt) { paso(dt); dibujar(dt); } };
})();
