// Comprueba el tráfico jugando miles de minutos sin pantalla:
//   node taller/probar-trafico.mjs [prueba] [primera semilla] [partidas] [segundos]
// Pruebas:
//   perfecto   un conductor sin fallos tiene que aguantar siempre: si choca, el juego le había cerrado el paso
//   trampas    un conductor torpe; cada vez que aparece un vehículo se comprueba, con otro método, que no le quita la última salida
//   personas   conductores con reflejos humanos, para ver cuánto dura una partida normal
//   contrario  conductores que se quedan a vivir en los carriles contrarios: no debe salir a cuenta
//   mediana    lo mismo, pero pegados a la mediana y saltando un momento al otro lado
import '../motor.js';
const { Partida, Mapa, velocidad, ESCALA, TU, DE_FRENTE, MIOS, V_FRENTE } = globalThis.Motor;

const [prueba = 'perfecto', desde = '1', cuantas = '100', segundos = '300'] = process.argv.slice(2);
const A = +desde, N = +cuantas, T = +segundos, H = 1 / 60;

// Cuenta aparte, sin usar nada del motor: qué carriles de los nueve están tapados justo a tu altura.
function tapados(p) {
  let bits = 0;
  for (const o of p.trafico) if (Math.abs(o.d) < (o.largo + TU.largo) / 2) bits |= 1 << (o.carril - 3);
  let n = 0;
  while (bits) { n += bits & 1; bits >>= 1; }
  return n;
}

// Buscador de salidas independiente del motor: avanza el tiempo a pasos de 1/40 s con las posiciones reales
// y va apuntando en qué carriles podría seguir vivo. Cada cambio de carril ocupa los dos carriles 0,15 s.
// Si va en sentido contrario, puede volver a su primer carril en cuanto lo vea libre.
function haySalida(p, trafico) {
  const dt = 1 / 40, K = 6, vistos = trafico.map(o => ({ ...o }));
  let vivos = new Uint8Array(MIOS), t = p.t, cola = [];
  const fuera = p.carril < DE_FRENTE ? Math.ceil((DE_FRENTE - p.carril) * K) : -1;
  if (fuera < 0) vivos[p.carril - DE_FRENTE] = 1;
  const libres = [];
  for (let n = 0; n < 1200; n++) {
    const ds = velocidad(t) * ESCALA * dt;
    const libre = new Uint8Array(MIOS).fill(1);
    let quedan = 0;
    for (const o of vistos) {
      if (n) o.d -= o.r * ds;
      if (o.d > -4) quedan++;
      if (Math.abs(o.d) < (o.largo + TU.largo) / 2) libre[o.carril - DE_FRENTE] = 0;
    }
    libres.push(libre); if (libres.length > K + 1) libres.shift();
    const nuevos = new Uint8Array(MIOS);
    for (let c = 0; c < MIOS; c++) if (vivos[c] && libre[c]) nuevos[c] = 1;
    cola.push(vivos); if (cola.length > K) {
      const antes = cola.shift();
      for (let c = 0; c < MIOS; c++) if (antes[c]) for (const j of [c - 1, c + 1]) {
        if (j < 0 || j >= MIOS || nuevos[j]) continue;
        if (libres.every(f => f[c] && f[j])) nuevos[j] = 1;
      }
    }
    if (fuera >= 0 && n >= fuera && libre[0]) nuevos[0] = 1;
    vivos = nuevos; t += dt;
    if (n > fuera && fuera < 0 && !vivos.some(x => x) && !cola.some(f => f.some(x => x))) return false;
    if (!quedan) break;
  }
  return vivos.some(x => x);
}

const resumen = lista => {
  const l = [...lista].sort((a, b) => a - b), q = x => l[Math.min(l.length - 1, Math.floor(x * l.length))].toFixed(1);
  return `10%: ${q(.1)} · 25%: ${q(.25)} · mitad: ${q(.5)} · 75%: ${q(.75)} · 90%: ${q(.9)} · mejor: ${l.at(-1).toFixed(1)}`;
};

const histo = new Array(10).fill(0);
let cuadros = 0, metidos = 0, rechazados = 0, vehiculos = 0;
const figuras = {};
function anotar(p) {
  histo[tapados(p)]++; cuadros++; vehiculos += p.trafico.length;
  for (const e of p.sucesos) if (e.que === 'figura') figuras[e.cual] = (figuras[e.cual] || 0) + 1;
}
function cierre(p) { metidos += p.metidos; rechazados += p.rechazados; }
function comun() {
  console.log(`  carriles tapados a tu altura (de 9): ${histo.map((x, i) => `${i}→${(100 * x / cuadros).toFixed(2)}%`).join('  ')}`);
  console.log(`  máximo visto: ${histo.findLastIndex(x => x)} de 9 · media ${(histo.reduce((a, x, i) => a + x * i, 0) / cuadros).toFixed(2)} · vehículos en pantalla: ${(vehiculos / cuadros).toFixed(1)}`);
  console.log(`  vehículos puestos: ${metidos} · descartados por cerrar el paso o estorbar: ${rechazados} · figuras: ${JSON.stringify(figuras)}`);
}

if (prueba === 'perfecto') {
  let choques = 0; const malas = [];
  for (let i = 0; i < N; i++) {
    const p = new Partida({ semilla: A + i }).calentar().empezar();
    while (p.t < T && !p.choque) {
      if (Math.abs(p.x - p.carril) < 0.06) { const d = p.piloto(H); if (d) p.girar(d); }
      p.avanzar(H); anotar(p); p.sucesos.length = 0;
    }
    if (p.choque) { choques++; malas.push(`semilla ${A + i}: ${p.t.toFixed(1)} s a ${p.v.toFixed(0)} km/h contra ${p.choque.tipo}`); }
    cierre(p);
  }
  console.log(`PERFECTO  semillas ${A}-${A + N - 1} · ${N} partidas de ${T} s (hasta ${velocidad(T).toFixed(0)} km/h) · choques: ${choques}`);
  malas.slice(0, 12).forEach(m => console.log('   ' + m));
  comun();
}

if (prueba === 'trampas') {
  // Conductor torpe e inmortal a medias: gira al azar, y al chocar empieza otra partida.
  let apariciones = 0, conSalida = 0, trampas = 0, partidas = 0, tiempo = 0; const malas = [];
  for (let i = 0; i < N; i++) {
    let semilla = (A + i) * 1000, total = 0;
    while (total < T) {
      const p = new Partida({ semilla: semilla++ }).calentar().empezar(); partidas++;
      const az = globalThis.Motor.dado(semilla * 7);
      let prox = 0.5;
      p.t = az() * 200;                                       // también a mucha velocidad
      const meter = p._meter.bind(p);
      p._meter = (c, tipo) => {
        const antes = p.trafico.slice(), ok = meter(c, tipo);
        if (ok) {
          apariciones++;
          if (haySalida(p, antes)) { conSalida++; if (!haySalida(p, p.trafico)) { trampas++; malas.push(`semilla ${semilla - 1} t=${p.t.toFixed(1)} carril ${p.carril - 2}`); } }
        }
        return ok;
      };
      const t0 = p.t;
      while (p.t - t0 < 60 && !p.choque && total < T) {
        if (p.t - t0 > prox) { p.girar(az() < 0.5 ? -1 : 1); prox = p.t - t0 + 0.25 + az() * 1.2; }
        p.avanzar(H); anotar(p); p.sucesos.length = 0; total += H;
      }
      cierre(p);
    }
    tiempo += total;
  }
  console.log(`TRAMPAS  ${partidas} partidas torpes, ${(tiempo / 60).toFixed(0)} min · vehículos aparecidos: ${apariciones} · con salida antes de aparecer: ${conSalida} · salidas cerradas por el juego: ${trampas}`);
  malas.slice(0, 12).forEach(m => console.log('   ' + m));
  comun();
}

if (prueba === 'personas') {
  const perfiles = {
    novato:  { reaccion: 0.50, toque: 0.30, cambio: 0.50, margen: 0.10, cada: 5, lapso: 0.8, alcance: 11 },
    normal:  { reaccion: 0.36, toque: 0.20, cambio: 0.40, margen: 0.08, cada: 9, lapso: 0.55, alcance: 14 },
    experto: { reaccion: 0.26, toque: 0.13, cambio: 0.32, margen: 0.06, cada: 20, lapso: 0.35, alcance: 17 },
  };
  for (const [nombre, q] of Object.entries(perfiles)) {
    const duran = [], contra = {}, giros = []; let apuros = 0;
    for (let i = 0; i < N; i++) {
      const p = new Partida({ semilla: A + i }).calentar().empezar(), az = globalThis.Motor.dado(A + i + 99), mapa = new Mapa();
      let prox = 0.4, lapso = q.cada * (0.5 + az()), g = 0; const visto = new Map();
      while (p.t < T && !p.choque) {
        for (const o of p.trafico) if (!visto.has(o.id) && o.d < q.alcance + o.largo / 2) visto.set(o.id, p.t);
        if (p.t > lapso) { prox = Math.max(prox, p.t + q.lapso * (0.6 + 0.8 * az())); lapso = p.t + q.cada * (0.5 + az()); }
        if (p.t >= prox) {
          const vista = p.trafico.filter(o => visto.has(o.id) && p.t - visto.get(o.id) > q.reaccion);
          let d;
          if (p.carril < DE_FRENTE) d = 1;
          else {
            d = mapa.pintar(vista, null, p.t, p.s, { cambio: q.cambio, margen: q.margen }).jugada(p.carril - DE_FRENTE);
            if (mapa.salida >= 1e5) d = mapa.pintar(vista, null, p.t, p.s, { cambio: 0.2, margen: 0.02 }).jugada(p.carril - DE_FRENTE);
            if (mapa.salida >= 1e5 && p.carril === DE_FRENTE) d = -1;
          }
          if (d) { p.girar(d); prox = p.t + q.toque; g++; } else prox = p.t + 0.05;
        }
        p.avanzar(H); anotar(p);
        for (const e of p.sucesos) if (e.que === 'apuro') apuros++;
        p.sucesos.length = 0;
      }
      duran.push(p.t); giros.push(g / p.t);
      if (p.choque) contra[p.choque.tipo] = (contra[p.choque.tipo] || 0) + 1;
      cierre(p);
    }
    const tot = duran.reduce((a, b) => a + b, 0);
    console.log(`${nombre.toUpperCase().padEnd(8)} ${N} partidas · segundos → ${resumen(duran)}`);
    console.log(`         giros/s ${(giros.reduce((a, b) => a + b, 0) / N).toFixed(2)} · apuros/min ${(60 * apuros / tot).toFixed(1)} · contra ${JSON.stringify(contra)}`);
  }
  comun();
}

if (prueba === 'contrario') {
  for (const [nombre, reaccion] of [['normal', 0.36], ['experto', 0.26]]) {
    const duran = [], contra = {};
    for (let i = 0; i < N; i++) {
      const p = new Partida({ semilla: A + i }).calentar().empezar(); let prox = 0; const visto = new Map();
      while (p.t < T && !p.choque) {
        for (const a of p.avisos) if (!visto.has(a)) visto.set(a, p.t);
        for (const o of p.frente) if (!visto.has(o)) visto.set(o, p.t - 0.75);
        if (p.t >= prox) {
          // segundos que faltan para que pase alguien por cada carril contrario
          const cierre = (p.v + V_FRENTE) * ESCALA, falta = [9, 9, 9];
          for (const a of p.avisos) if (p.t - visto.get(a) > reaccion) falta[a.carril] = Math.min(falta[a.carril], a.falta + p.delante / cierre);
          for (const o of p.frente) if (o.d > -1.5 && p.t - visto.get(o) > reaccion) falta[o.carril] = Math.min(falta[o.carril], (o.d - 1.3) / cierre);
          let d = 0;
          if (p.carril >= DE_FRENTE) d = tapados(p) >= 0 && !p.trafico.some(o => o.carril === p.carril - 1 && Math.abs(o.d) < (o.largo + TU.largo) / 2 + 0.6) ? -1 : 0;
          else if (falta[p.carril] < 1.3) {
            const op = [p.carril - 1, p.carril + 1].filter(c => c >= 0 && c < 3 && falta[c] > 0.45);
            if (op.length) d = op.sort((a, b) => falta[b] - falta[a])[0] - p.carril;
          }
          if (d) { p.girar(d); prox = p.t + 0.16; } else prox = p.t + 0.03;
        }
        p.avanzar(H); p.sucesos.length = 0;
      }
      duran.push(p.t); if (p.choque) contra[p.choque.tipo] = (contra[p.choque.tipo] || 0) + 1;
    }
    console.log(`EN CONTRARIO ${nombre.padEnd(8)} ${N} partidas · segundos → ${resumen(duran)} · contra ${JSON.stringify(contra)}`);
  }
}

if (prueba === 'mediana') {
  for (const [nombre, reaccion] of [['normal', 0.36], ['experto', 0.26]]) {
    const duran = [], contra = {}; let enMediana = 0, total = 0;
    for (let i = 0; i < N; i++) {
      const p = new Partida({ semilla: A + i }).calentar().empezar(), mapa = new Mapa(); let prox = 0; const visto = new Map();
      for (const o of [...p.trafico, ...p.avisos, ...p.frente]) visto.set(o, -9);
      while (p.t < T && !p.choque) {
        for (const o of [...p.trafico, ...p.avisos, ...p.frente]) if (!visto.has(o)) visto.set(o, p.t - (o.tipo === 'frente' ? 0.75 : 0));
        if (p.t >= prox) {
          const cierre = (p.v + V_FRENTE) * ESCALA, vk = p.v * ESCALA, sabe = o => p.t - visto.get(o) > reaccion; let d = 0;
          let cara = 9; for (const a of p.avisos) if (a.carril === 2 && sabe(a)) cara = Math.min(cara, a.falta + p.delante / cierre);
          for (const o of p.frente) if (o.carril === 2 && o.d > -1.4) cara = Math.min(cara, (o.d - 1.3) / cierre);
          const tramos = c => p.trafico.filter(o => o.carril === c && sabe(o)).map(o => [(o.d - (o.largo + TU.largo) / 2) / (o.r * vk), (o.d + (o.largo + TU.largo) / 2) / (o.r * vk)]).filter(x => x[1] > 0);
          const mio = tramos(3).sort((a, b) => a[0] - b[0])[0];
          if (p.carril === 2) { if ((!mio || mio[0] > 0.9) || (cara < 0.7 && (!mio || mio[0] > 0.25))) d = 1; else if (cara < 0.5) d = -1; }
          else if (p.carril < 2) d = 1;
          else if (p.carril === 3 && mio && mio[0] < 0.75 && cara > mio[1] + 0.35) d = -1;
          else {
            const vista = p.trafico.filter(sabe);
            for (const cambio of [0.36, 0.2]) { d = mapa.pintar(vista, null, p.t, p.s, { cambio, margen: 0.05 }).jugada(p.carril - DE_FRENTE); if (mapa.salida < 1e5) break; }
            if (!d && p.carril > 3 && !tramos(p.carril - 1).some(x => x[0] < 1.2)) d = -1;      // vuelve a la mediana en cuanto puede
          }
          if (d) { p.girar(d); prox = p.t + 0.17; } else prox = p.t + 0.03;
        }
        p.avanzar(H); p.sucesos.length = 0; total += H; if (p.carril === 2 || p.carril === 3) enMediana += H;
      }
      duran.push(p.t); if (p.choque) contra[p.choque.tipo] = (contra[p.choque.tipo] || 0) + 1;
    }
    console.log(`MEDIANA ${nombre.padEnd(8)} ${N} partidas · segundos → ${resumen(duran)} · pegado a la mediana el ${(100 * enMediana / total).toFixed(0)}% · contra ${JSON.stringify(contra)}`);
  }
}
