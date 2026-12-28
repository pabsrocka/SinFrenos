/* SIN FRENOS · motor.js
   La autopista, el tráfico y los choques. No dibuja nada: lo usan el juego y las pruebas de taller/.

   Medidas: 1 = el ancho de un carril. Los carriles van de 0 a 11 de izquierda a derecha:
   0, 1 y 2 vienen de frente; del 3 al 11 van en tu sentido. */
(function (raiz) {
'use strict';

const CARRILES = 12, DE_FRENTE = 3, MIOS = 9;
const ESCALA = 0.056;                 // carriles por segundo que avanza un coche por cada km/h
const TU = { largo: 1.22, ancho: 0.62 };
const V_FRENTE = 230;                 // km/h de los que vienen de cara

const TIPOS = {
  coche:   { largo: 1.22, ancho: 0.62 },
  camion:  { largo: 2.35, ancho: 0.86 },
  trailer: { largo: 4.30, ancho: 0.86 },
  bus:     { largo: 2.85, ancho: 0.84 },
};

/* Medido en el vídeo del juego original, del carril pegado a la mediana al del arcén.
   r:    qué parte de tu velocidad te acercas a los vehículos de ese carril (los de la derecha van más lentos).
   cada: cuánto avanzas tú entre que aparece uno y aparece el siguiente. */
const CARRIL = [
  { r: 0.286, cada: 42.7, mezcla: { coche: 1 } },
  { r: 0.357, cada: 27.2, mezcla: { coche: 1 } },
  { r: 0.428, cada: 40.4, mezcla: { coche: 1 } },
  { r: 0.500, cada: 29.6, mezcla: { coche: 1 } },
  { r: 0.571, cada: 39.0, mezcla: { coche: 0.50, camion: 0.50 } },
  { r: 0.643, cada: 31.2, mezcla: { coche: 0.22, camion: 0.42, bus: 0.36 } },
  { r: 0.714, cada: 31.3, mezcla: { coche: 0.25, camion: 0.50, bus: 0.25 } },
  { r: 0.786, cada: 18.9, mezcla: { coche: 0.20, camion: 0.40, bus: 0.25, trailer: 0.15 } },
  { r: 0.857, cada: 14.3, mezcla: { coche: 0.20, camion: 0.25, bus: 0.35, trailer: 0.20 } },
];

// Empieza a 80 km/h y no deja nunca de acelerar: 200 al medio minuto, 300 al minuto y medio.
const velocidad = t => 80 + 215 * (1 - Math.exp(-t / 60)) + 0.62 * t;
// Camino recorrido a los t segundos: sirve para pintar en el suelo dónde llegarás a cada marca.
const camino = t => ESCALA * (80 * t + 215 * (t + 60 * (Math.exp(-t / 60) - 1)) + 0.31 * t * t);

// Cuánto tráfico hay respecto al original. Va por oleadas: aprieta, afloja y vuelve a apretar.
function densidad(t) {
  const fondo = 0.98 + 0.14 * Math.min(1, t / 9) + 0.33 * Math.min(1, t / 90);
  return fondo * (1 + 0.16 * Math.sin(t / 3.4));
}

// Carriles de tu sentido que pueden estar tapados a la vez a tu altura. Nunca los nueve.
const maxTapados = t => (t < 20 ? 6 : t < 70 ? 7 : 8);

// Tiempo que se reserva para cada cambio de carril al buscar paso. El coche tarda la mitad.
const tiempoCambio = t => 0.28 + 0.27 * Math.exp(-t / 45);

function dado(semilla) {              // números al azar repetibles (mulberry32)
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Mapa de huecos ----------
   Cada vehículo se acerca a un ritmo fijo respecto a tu camino, así que en cuanto aparece se sabe
   en qué tramo exacto va a tapar su carril a tu altura. Con eso se dibuja un mapa (carril × camino
   por delante) y se busca si queda algún recorrido que lo cruce entero sin tocar a nadie. */
const PASO = 0.25, PASOS = 520;

class Mapa {
  constructor() {
    this.tapado = new Uint8Array(MIOS * PASOS);
    this.libre = new Int16Array(MIOS * PASOS);    // celdas libres seguidas a partir de esta
    this.llega = new Uint8Array(MIOS * PASOS);
    this.coste = new Float32Array(MIOS * PASOS);
    this.cambio = new Int16Array(PASOS);          // celdas que se gastan en cambiar de carril
    this.n = PASOS;
  }

  // Las celdas van ancladas a la carretera (s), no al coche: así una salida que existe no se pierde
  // por redondeos según avanzas. op.cambio: segundos por cambio de carril; op.margen: segundos de aire.
  pintar(vehiculos, extra, t, s, op) {
    const vk = velocidad(t) * ESCALA, resto = s - Math.floor(s / PASO) * PASO;
    this.tapado.fill(0);
    let lejos = 0;
    const uno = o => {
      const h = (o.largo + TU.largo) / 2 + 0.12 + o.r * o.vk * op.margen;
      const b = (o.d + h) / o.r + resto;
      if (b <= resto) return;
      const n0 = Math.max(0, Math.floor(((o.d - h) / o.r + resto) / PASO));
      const n1 = Math.min(PASOS - 1, Math.floor(b / PASO));
      if (n0 >= PASOS) return;
      this.tapado.fill(1, (o.carril - DE_FRENTE) * PASOS + n0, (o.carril - DE_FRENTE) * PASOS + n1 + 1);
      if (n1 > lejos) lejos = n1;
    };
    for (const o of vehiculos) uno(o);
    if (extra) uno(extra);
    this.n = Math.min(PASOS, lejos + 24);
    for (let c = 0; c < MIOS; c++) {
      let seguidas = 0;
      for (let k = c * PASOS + this.n - 1; k >= c * PASOS; k--) {
        seguidas = this.tapado[k] ? 0 : seguidas + 1;
        this.libre[k] = seguidas;
      }
    }
    for (let n = 0; n < this.n; n++) {
      const v = velocidad(t + n * PASO / vk) * ESCALA;     // por lo alto: va a ir algo más despacio
      this.cambio[n] = Math.max(1, Math.ceil(v * op.cambio / PASO));
    }
    return this;
  }

  // ¿Se puede llegar al final sin chocar? carril < 0: vas en sentido contrario y puedes volver
  // a tu primer carril en cualquier momento a partir de "espera" (en celdas).
  hayPaso(carril, espera) {
    const { libre, llega, cambio, n: N } = this;
    llega.fill(0);
    if (carril < 0) { for (let n = Math.min(espera, N - 1); n < N; n++) if (libre[n]) llega[n] = 1; }
    else {
      if (libre[carril * PASOS] <= espera) return false;
      llega[carril * PASOS + Math.min(espera, N - 1)] = 1;
    }
    for (let n = 0; n < N - 1; n++) {
      const m = cambio[n];
      for (let c = 0; c < MIOS; c++) {
        const k = c * PASOS + n;
        if (!llega[k] || !libre[k]) continue;
        if (libre[k] > 1) llega[k + 1] = 1;
        if (libre[k] < m || n + m >= N) continue;
        if (c > 0 && libre[k - PASOS] > m) llega[k - PASOS + m] = 1;
        if (c < MIOS - 1 && libre[k + PASOS] > m) llega[k + PASOS + m] = 1;
      }
    }
    for (let c = 0; c < MIOS; c++) if (llega[c * PASOS + N - 1] && libre[c * PASOS + N - 1]) return true;
    return false;
  }

  // Carriles tapados a la vez, como mucho, mientras pasa ese vehículo.
  tapadosCon(o) {
    let peor = 0;
    const fila = (o.carril - DE_FRENTE) * PASOS;
    for (let n = 0; n < this.n; n++) {
      if (!this.tapado[fila + n]) continue;
      let cuenta = 0;
      for (let c = 0; c < MIOS; c++) cuenta += this.tapado[c * PASOS + n];
      if (cuenta > peor) peor = cuenta;
    }
    return peor;
  }

  // Qué haría un buen conductor ahora mismo: -1 izquierda, 0 seguir, 1 derecha.
  // hueco: celdas que pasarán hasta que pueda volver a decidir.
  jugada(carril, hueco = 1) {
    const { libre, coste, cambio, n: N } = this, MAL = 1e6;
    for (let n = N - 1; n >= 0; n--) {
      const m = cambio[n];
      for (let c = 0; c < MIOS; c++) {
        const k = c * PASOS + n;
        if (!libre[k]) { coste[k] = MAL; continue; }
        if (n === N - 1) { coste[k] = 0; continue; }
        const apuro = libre[k] < 2.5 * m && n + libre[k] < N ? 0.12 : 0;
        let mejor = coste[k + 1] + apuro + 0.002 * Math.abs(c - 4);
        if (libre[k] >= m && n + m < N) {
          if (c > 0 && libre[k - PASOS] > m) mejor = Math.min(mejor, coste[k - PASOS + m] + 1);
          if (c < MIOS - 1 && libre[k + PASOS] > m) mejor = Math.min(mejor, coste[k + PASOS + m] + 1);
        }
        coste[k] = Math.min(MAL, mejor);
      }
    }
    const k = carril * PASOS, m = cambio[0];
    // Lo mismo que arriba para el instante actual: si hay que salir de aquí, mejor ahora que apurando.
    const prisa = libre[k] < 2.5 * m && libre[k] < N ? 0.12 : 0;
    const q = Math.min(hueco, N - 1);
    const seguir = libre[k] > q ? coste[k + q] + prisa * q : MAL;
    const izq = carril > 0 && libre[k] >= m && libre[k - PASOS] > m ? coste[k - PASOS + m] + 1 : MAL;
    const der = carril < MIOS - 1 && libre[k] >= m && libre[k + PASOS] > m ? coste[k + PASOS + m] + 1 : MAL;
    this.salida = Math.min(seguir, izq, der);
    if (seguir <= izq && seguir <= der) return 0;
    return izq < der ? -1 : 1;
  }
}

/* ---------- Partida ---------- */
class Partida {
  constructor(op = {}) {
    this.azar = dado(op.semilla === undefined ? Math.random() * 4294967296 : op.semilla);
    this.delante = op.delante || 17;   // carriles de autopista que se ven por delante de tu coche
    this.detras = op.detras || 7;      // y por detrás
    this.t = 0; this.s = 0; this.v = velocidad(0);
    this.carril = 7; this.x = 7; this.vx = 0;
    this.trafico = []; this.frente = []; this.avisos = [];
    this.sucesos = [];
    this.adelantados = 0; this.pesados = 0; this.deCara = 0;
    this.choque = null; this.demo = false; this.ids = 0;
    this.mapa = new Mapa();
    this.trenes = CARRIL.map(c => ({ prox: this.azar() * c.cada * 0.8, fallos: 0 }));
    this.cola = [];                    // vehículos de las figuras, ya con su momento de salir
    this.citas = [];                   // puntos del camino donde te cruzarás con uno de cara junto a la mediana
    this.figuras = [];                 // tramos reservados para ellas
    this.proxFigura = 95; this.ultimaFigura = '';
    this.relojFrente = [4 + 5 * this.azar(), 3 + 4 * this.azar(), 2 + 3 * this.azar()];
    this.tiempoCara = 0; this.oleada = 1;
    this.rato = new Array(CARRILES).fill(0);                          // en qué carriles llevas metido últimamente
    this.rechazados = 0; this.metidos = 0;
  }

  // Deja la autopista ya con tráfico, conduciendo solo, para que nunca se empiece en vacío.
  calentar() {
    this.demo = true;
    for (let i = 0; i < 9000; i++) {
      if (this.s > 78) { this.aparcando = true; if (this.listo()) break; }
      this.avanzar(1 / 60);
    }
    this.sucesos.length = 0; this.aparcando = false;
    return this;
  }

  // ¿Es buen momento para darte el volante? Recto, lejos de los bordes, con unos segundos despejados
  // por delante y nadie pegado a los lados, para que el primer toque no sea un choque.
  listo() {
    const c = this.carril - DE_FRENTE, vk = this.v * ESCALA;
    if (c < 1 || c > 7 || Math.abs(this.x - this.carril) > 0.02 || this.segundosLibres() < 3.6) return false;
    return !this.trafico.some(o => {
      const h = (o.largo + TU.largo) / 2;
      return Math.abs(o.carril - this.carril) === 1 && o.d > -h - 0.3 && o.d < h + 0.3 + o.r * vk * 1.1;
    });
  }

  // El jugador coge el volante: el reloj empieza a contar.
  empezar() {
    this.demo = false; this.t = 0; this.adelantados = 0; this.pesados = 0; this.deCara = 0;
    this.proxFigura = this.s + 95; this.sucesos.length = 0;
    return this;
  }

  segundosLibres() {                   // cuánto falta para alcanzar al de delante en tu carril
    let u = 99;
    for (const o of this.trafico) if (o.carril === this.carril && o.d > 0)
      u = Math.min(u, (o.d - (o.largo + TU.largo) / 2) / o.r);
    return u / (this.v * ESCALA);
  }

  girar(dir) {
    if (this.choque) return false;
    const a = this.carril + dir;
    if (a < 0 || a >= CARRILES) { this.vx += dir * 5; this.sucesos.push({ que: 'borde', dir }); return false; }
    this.carril = a;
    return true;
  }

  avanzar(dt) {
    const trozos = Math.max(1, Math.ceil(dt * 120)), h = dt / trozos;
    for (let i = 0; i < trozos; i++) this._trozo(h);
    return this.sucesos;
  }

  _trozo(h) {
    if (this.choque) this.v *= Math.exp(-h * 3.2);
    else {
      if (!this.demo) this.t += h;
      this.v = velocidad(this.t);
    }
    const vk = this.v * ESCALA, ds = vk * h;
    this.s += ds;

    // El coche va a su carril como tirado por un muelle: rápido y con un meneo mínimo al llegar.
    if (!this.choque) {
      const antes = this.x;
      this.vx += (900 * (this.carril - this.x) - 46 * this.vx) * h;
      this.x += this.vx * h;
      this._esquive(antes, vk);
    }

    for (let i = this.trafico.length - 1; i >= 0; i--) {
      const o = this.trafico[i];
      o.d -= o.r * ds;
      if (!o.pasado && o.d < 0 && !this.choque) {
        o.pasado = true; this.adelantados++;
        if (o.tipo !== 'coche') this.pesados++;
        const lado = o.carril - this.x;
        this.sucesos.push({ que: 'pasa', tipo: o.tipo, lado });
        if (Math.abs(lado) < 1.3) this._hueco(o);
      }
      if (o.d < -this.detras - o.largo / 2) this.trafico.splice(i, 1);
    }
    const cierre = (this.v + V_FRENTE * (this.choque ? 0.15 : 1)) * ESCALA * h;
    for (let i = this.frente.length - 1; i >= 0; i--) {
      const o = this.frente[i];
      o.d -= cierre;
      if (!o.pasado && o.d < 0 && !this.choque) {
        o.pasado = true;
        this.sucesos.push({ que: 'pasa', tipo: 'frente', lado: o.carril - this.x });
        if (Math.abs(o.carril - this.x) < 1.3) this._apuro('cara', o);
      }
      if (o.d < -this.detras - 5) this.frente.splice(i, 1);
    }

    if (this.choque) return;
    if (this.x < DE_FRENTE - 0.5 && !this.demo) this.deCara += h;
    for (let c = 0; c < CARRILES; c++) this.rato[c] += ((c === this.carril) - this.rato[c]) * h / 7;
    if (this.demo) this._conducirSolo();
    this._frente(h);
    this._figuras();
    this._trenes();
    this._chocar();
  }

  /* ----- Tráfico en tu sentido ----- */
  _tipo(i) {
    let a = this.azar();
    for (const [tipo, p] of Object.entries(CARRIL[i].mezcla)) if ((a -= p) <= 0) return tipo;
    return 'coche';
  }

  _crear(i, tipo) {
    const m = TIPOS[tipo], r = CARRIL[i].r * (0.965 + 0.07 * this.azar()), d = this.delante + m.largo / 2 + 0.4;
    return {
      id: ++this.ids, carril: i + DE_FRENTE, tipo, largo: m.largo, ancho: m.ancho, d, r, pasado: false,
      vk: velocidad(this.t + (this.demo ? 0 : d / r / (this.v * ESCALA))) * ESCALA,   // a qué ritmo irás cuando te cruces con él
    };
  }

  // Lo pone en la autopista solo si después sigue habiendo salida.
  _meter(i, tipo) {
    const o = this._crear(i, tipo);
    if (!this._cabe(o)) { this.rechazados++; return false; }
    this.trafico.push(o); this.metidos++;
    return true;
  }

  _cabe(o) {
    for (const p of this.trafico) {                 // no se come al que lleva delante
      if (p.carril !== o.carril) continue;
      const sep = (p.largo + o.largo) / 2 + 0.8;
      if (o.d - p.d < sep) return false;
      const u = (p.d + this.detras) / p.r;
      if (u > 0 && (o.d - o.r * u) - (p.d - p.r * u) < sep) return false;
    }
    // Se busca la salida más holgada que te queda ahora y se exige que siga existiendo con el vehículo nuevo.
    const t = this.t, yo = this.carril - DE_FRENTE, mapa = this.mapa;

    const comodo = tiempoCambio(t);
    let nivel = null;
    for (const n of [{ cambio: comodo, margen: 0.05, espera: 0.3 }, { cambio: comodo, margen: 0.05, espera: 0 },
      { cambio: 0.24, margen: 0.03, espera: 0 }, { cambio: 0.18, margen: 0, espera: 0 }]) {
      n.celdas = Math.ceil((yo < 0 ? -yo * n.cambio : n.espera) * this.v * ESCALA / PASO);
      if (mapa.pintar(this.trafico, null, t, this.s, n).hayPaso(yo, n.celdas)) { nivel = n; break; }
    }
    if (!nivel) return false;                       // vas tan justo que no se añade a nadie hasta que salgas
    mapa.pintar(this.trafico, o, t, this.s, nivel);
    return mapa.tapadosCon(o) <= maxTapados(t) && mapa.hayPaso(yo, nivel.celdas);
  }
  // Como en el original, cada carril es un tren de vehículos con su propia cadencia.
  _trenes() {
    for (let i = 0; i < MIOS; i++) {
      const tren = this.trenes[i];
      if (this.s < tren.prox) continue;
      const c = CARRIL[i], cada = c.cada / densidad(this.t);
      const llegada = this.s + this.delante / c.r;
      const zona = this.figuras.find(f => llegada > f.desde && llegada < f.hasta && i >= f.c0 && i <= f.c1);
      if (zona) { tren.prox = this.s + zona.hasta - llegada + cada * 0.3 * this.azar(); continue; }
      if (this.azar() > 0.1) {                      // uno de cada diez se lo salta
        if (!this._meter(i, this._tipo(i)) && ++tren.fallos < 3) { tren.prox = this.s + 1.5 + 2 * this.azar(); continue; }
      }
      tren.fallos = 0;
      const pegado = i > 0 && this.azar() < 0.07;   // y de vez en cuando vienen dos seguidos
      tren.prox = this.s + (pegado ? 0.3 : 0.94 + 0.12 * this.azar()) * cada;
    }
  }

  // Formaciones que rompen la rutina. Cada una se prepara para cuadrar justo a tu altura.
  _figuras() {
    while (this.cola.length && this.cola[0].sale <= this.s) {
      const f = this.cola.shift();
      if (!this._meter(f.i, f.tipo) && f.tipo !== 'coche') this._meter(f.i, 'coche');
    }
    while (this.figuras.length && this.figuras[0].hasta < this.s) this.figuras.shift();
    const margen = (this.delante + 3) / (CARRIL[0].r * 0.965) + 4;
    if (this.demo || this.proxFigura - this.s > margen) return;

    const A = Math.max(this.proxFigura, this.s + margen), az = this.azar;
    const vk = this.v * ESCALA, tA = this.t + (A - this.s) / vk;
    const opciones = ['escalera', 'convoy'];
    if (tA > 22) opciones.push('cortina', 'embudo');
    if (tA > 45) opciones.push('zigzag', 'cortina');
    if (tA > 80) opciones.push('zigzag');
    let cual = opciones[Math.floor(az() * opciones.length)];
    if (cual === this.ultimaFigura) cual = opciones[Math.floor(az() * opciones.length)];
    // Si llevas un rato sin salir de la misma zona, la siguiente viene a sacarte de ahí.
    const yo = this.carril, quieto = this.rato.reduce((a, x, c) => a + (Math.abs(c - yo) <= 1 ? x : 0), 0);
    if (tA > 14 && quieto > 0.72 && this.ultimaFigura !== 'tapon') cual = 'tapon';
    this.ultimaFigura = cual;

    const lista = [], salto = velocidad(tA) * ESCALA * tiempoCambio(tA);
    const pon = (i, tipo, llega) => lista.push({ i, tipo, llega });
    const muro = (donde, hueco, ancho) => {
      for (let i = 0; i < MIOS; i++) if (i < hueco || i >= hueco + ancho) pon(i, this._tipo(i), donde + (az() - 0.5) * 2.4);
    };
    let hasta = A, c0 = 0, c1 = MIOS - 1;
    if (cual === 'cortina') muro(A, Math.floor(az() * (MIOS - 1)), tA > 95 && az() < 0.5 ? 1 : 2);
    else if (cual === 'tapon') {
      const mio = Math.max(0, yo - DE_FRENTE), ancho = tA < 40 ? 2 : 3;
      for (let i = Math.max(0, mio - ancho); i <= Math.min(MIOS - 1, mio + ancho); i++) pon(i, this._tipo(i), A + (az() - 0.5) * 1.6);
      if (mio < 2) this.citas.push(A);              // y a la vez, alguien de cara junto a la mediana
    } else if (cual === 'zigzag') {
      const g1 = az() < 0.5 ? Math.floor(az() * 3) : 5 + Math.floor(az() * 3);
      const g2 = g1 < 4 ? g1 + 3 + Math.floor(az() * 2) : g1 - 3 - Math.floor(az() * 2);
      hasta = A + 9 + Math.abs(g1 - g2) * salto * 1.25;
      muro(A, g1, 2); muro(hasta, g2, 2);
    } else if (cual === 'escalera') {
      const alReves = az() < 0.5, paso = Math.max(2.2, salto * 0.8);
      for (let j = 0; j < MIOS; j++) { const i = alReves ? MIOS - 1 - j : j; pon(i, this._tipo(i), A + j * paso); }
      hasta = A + (MIOS - 1) * paso;
    } else if (cual === 'embudo') {
      const alReves = az() < 0.5, paso = Math.max(1.6, salto * 0.5);
      for (let j = 0; j < MIOS - 2; j++) {
        const i = alReves ? j : MIOS - 1 - j;
        pon(i, i > 3 && az() < 0.7 ? (az() < 0.5 ? 'camion' : 'bus') : 'coche', A + j * paso);
      }
      hasta = A + (MIOS - 2) * paso;
    } else {                                        // convoy: camiones en fila por la derecha
      c0 = 5 + Math.floor(az() * 2);
      const largo = 26 + 20 * az();
      for (let i = c0; i < MIOS; i++) {
        let donde = A + az() * 5;
        while (donde < A + largo) {
          const tipo = az() < 0.45 ? 'trailer' : az() < 0.6 ? 'camion' : 'bus';
          pon(i, tipo, donde + TIPOS[tipo].largo / 2 / CARRIL[i].r);
          donde += (TIPOS[tipo].largo + 1.4 + 2 * az()) / CARRIL[i].r;
        }
      }
      hasta = A + largo;
    }
    for (const f of lista) {
      const d = this.delante + TIPOS[f.tipo].largo / 2 + 0.4;
      this.cola.push({ i: f.i, tipo: f.tipo, sale: f.llega - d / CARRIL[f.i].r });
    }
    this.cola.sort((a, b) => a.sale - b.sale);
    const respiro = vk * (cual === 'convoy' ? 0 : 1.1);
    this.figuras.push({ cual, desde: A - 6 - respiro * 0.4, hasta: hasta + 6 + respiro, c0, c1 });
    this.proxFigura = hasta + vk * (5.5 + 4 * az());
    this.sucesos.push({ que: 'figura', cual, t: tA });
  }

  /* ----- Los que vienen de cara: pocos y muy rápidos, siempre con un aviso antes ----- */
  _frente(h) {
    const az = this.azar, metido = this.x < DE_FRENTE - 0.5;
    this.tiempoCara = metido ? this.tiempoCara + h : Math.max(0, this.tiempoCara - 2 * h);
    const avisar = (carril, falta) => this.avisos.push({ carril, falta, total: falta });
    for (let c = 0; c < DE_FRENTE; c++) {
      if ((this.relojFrente[c] -= h) > 0) continue;
      const otros = this.avisos.length + this.frente.filter(o => o.d > 0).length;
      if (otros >= 2) { this.relojFrente[c] = 0.4 + 0.5 * az(); continue; }       // nunca los tres a la vez
      avisar(c, 0.75);
      this.relojFrente[c] = [7.5, 5.6, 4.0][c] * (0.6 + 0.8 * az());
    }
    if (this.citas.length) {
      const llega = 0.75 + this.delante / ((this.v + V_FRENTE) * ESCALA);
      if (this.citas[0] - this.s <= llega * this.v * ESCALA) { this.citas.shift(); if (!this.avisos.some(a => a.carril === 2)) avisar(2, 0.75); }
    }
    // Sirve para salir de un apuro, no para quedarse: si sigues ahí vienen a por ti, cada vez más seguidos.
    if (!metido) this.oleada = Math.min(1, this.oleada + h);
    else if ((this.oleada -= h) <= 0) {
      const T = this.tiempoCara, yo = Math.max(0, Math.min(2, Math.round(this.x))), falta = Math.max(0.42, 0.75 - 0.028 * T);
      avisar(yo, falta);
      if (T > 2.5 && az() < Math.min(0.9, 0.2 + 0.08 * T)) avisar((yo + (az() < 0.5 ? 1 : 2)) % 3, falta + 0.12 * az());
      this.oleada = Math.max(0.42, 1.75 - 0.15 * T) * (0.85 + 0.3 * az());
    }
    for (let i = this.avisos.length - 1; i >= 0; i--) {
      const a = this.avisos[i];
      if ((a.falta -= h) > 0) continue;
      this.avisos.splice(i, 1);
      this.frente.push({ id: ++this.ids, carril: a.carril, tipo: 'frente', largo: 1.22, ancho: 0.62, d: this.delante + 1, pasado: false });
      this.sucesos.push({ que: 'sale', carril: a.carril });
    }
  }

  /* ----- Apuros: esquivar en el último momento, colarse entre dos, rozar a uno de cara ----- */
  _apuro(clase, o) {
    if (this.demo || o.apuro) return;
    o.apuro = true;
    this.sucesos.push({ que: 'apuro', clase, tipo: o.tipo });
  }

  _esquive(antes, vk) {
    const de = Math.round(antes);                  // el carril que acabas de dejar
    if (Math.round(this.x) === de) return;
    for (const o of this.trafico) if (o.carril === de && o.d > 0) {
      const g = o.d - (o.largo + TU.largo) / 2;
      if (g > -0.3 && g / (o.r * vk) < 0.4) this._apuro('esquive', o);
    }
    for (const o of this.frente) if (o.carril === de && o.d > 0 && o.d / ((this.v + V_FRENTE) * ESCALA) < 0.42) this._apuro('esquive', o);
  }

  _hueco(o) {
    const otro = 2 * Math.round(this.x) - o.carril;
    if (otro === o.carril) return;
    for (const p of this.trafico)
      if (p.carril === otro && !p.apuro && Math.abs(p.d) < (p.largo + TU.largo) / 2) { p.apuro = true; this._apuro('hueco', o); return; }
  }

  /* ----- Choques: la caja que cuenta es un pelín más pequeña que el dibujo ----- */
  _chocar() {
    if (this.demo) return;
    for (const lista of [this.trafico, this.frente]) for (const o of lista) {
      if (Math.abs(o.d) > (o.largo + TU.largo) / 2 * 0.95) continue;
      if (Math.abs(o.carril - this.x) > (o.ancho + TU.ancho) / 2 * 0.9) continue;
      const lado = Math.abs(o.carril - this.x) > 0.35;
      this.choque = { con: o, tipo: o.tipo, lado, t: this.t, v: this.v };
      this.sucesos.push({ que: 'choque', con: o, tipo: o.tipo, lado });
      return;
    }
  }

  /* ----- Piloto automático de la pantalla de bienvenida ----- */
  _conducirSolo() {
    if (Math.abs(this.x - this.carril) > 0.06) return;
    if (this._piensa > 0) { this._piensa--; return; }
    this._piensa = 4;
    const dir = (this.aparcando && this.haciaLoDespejado()) || this.piloto(5 / 120);
    if (dir) this.girar(dir);
  }

  // Hacia el carril cercano con más camino libre, si se puede ir directo.
  haciaLoDespejado() {
    const { libre, cambio } = this.mapa.pintar(this.trafico, null, this.t, this.s, { cambio: 0.3, margen: 0.1 });
    const yo = this.carril - DE_FRENTE, m = cambio[0]; let mejor = yo, nota = libre[yo * PASOS] + 6;
    for (const dir of [-1, 1]) for (let c = yo + dir, k = 1; c >= 0 && c < MIOS && libre[c * PASOS] > m * (k + 1); c += dir, k++) {
      const n = libre[c * PASOS] - 1.5 * m * k;
      if (c >= 1 && c <= 7 && n > nota) { nota = n; mejor = c; }
    }
    return libre[yo * PASOS] > m ? Math.sign(mejor - yo) : 0;
  }

  // pausa: segundos hasta la próxima vez que se le pregunte
  piloto(pausa) {
    if (this.carril < DE_FRENTE) return 1;
    const hueco = Math.ceil(pausa * this.v * ESCALA / PASO) + 1;
    let dir = 0;
    for (const [cambio, margen] of [[tiempoCambio(this.t), 0.05], [0.24, 0.03], [0.18, 0]]) {
      dir = this.mapa.pintar(this.trafico, null, this.t, this.s, { cambio, margen }).jugada(this.carril - DE_FRENTE, hueco);
      if (this.mapa.salida < 1e5) break;
    }
    return dir;
  }
}

raiz.Motor = {
  CARRILES, DE_FRENTE, MIOS, ESCALA, TU, TIPOS, CARRIL, V_FRENTE, PASO, PASOS,
  velocidad, camino, densidad, maxTapados, tiempoCambio, dado, Mapa, Partida,
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
