/* SIN FRENOS · sonido.js
   Todo el sonido se fabrica en el momento: no hay archivos de audio que descargar. */
(function (raiz) {
'use strict';

let c = null, salida, efectos, banda, tapon, ruido, motor = null;
const quiere = { sonido: true, musica: true };
const nota = m => 440 * 2 ** ((m - 69) / 12);

function montar(contexto) {
  c = contexto;
  const limite = c.createDynamicsCompressor();
  limite.threshold.value = -12; limite.knee.value = 8; limite.ratio.value = 12; limite.attack.value = 0.002; limite.release.value = 0.16;
  tapon = c.createBiquadFilter(); tapon.type = 'lowpass'; tapon.frequency.value = 18000;   // se cierra bajo los puentes
  salida = c.createGain(); salida.gain.value = 1.15;
  salida.connect(tapon).connect(limite).connect(c.destination);
  efectos = c.createGain(); efectos.gain.value = quiere.sonido ? 1 : 0; efectos.connect(salida);
  banda = c.createGain(); banda.gain.value = quiere.musica ? 1 : 0; banda.connect(salida);
  ruido = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// Los móviles solo dejan sonar después de un toque, así que se llama desde los botones.
function arrancar() {
  try {
    if (!c) { const AC = raiz.AudioContext || raiz.webkitAudioContext; if (!AC) return; montar(new AC({ latencyHint: 'interactive' })); }
    if (c.state !== 'running') c.resume();
  } catch { c = null; }
}

/* ---------- Piezas ---------- */
function lateral(x) {
  if (!c.createStereoPanner) return null;
  const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x)); return p;
}
// Cómo entra y se apaga cada sonido. op.queda: qué parte del volumen le queda al final.
function sobre(g, t, dura, vol, op) {
  const sube = op.sube || 0.005;
  g.setValueAtTime(0, t); g.linearRampToValueAtTime(vol, t + sube);
  g.exponentialRampToValueAtTime(vol * (op.queda || 0.05), t + Math.max(dura, sube + 0.01)); g.linearRampToValueAtTime(0, t + dura + 0.04);
}
function tono(tipo, f0, f1, dura, vol, op = {}) {
  const t = op.t || c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dura);
  sobre(g.gain, t, dura, vol, op);
  let fin = o;
  if (op.filtro) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(op.filtro, t); b.frequency.exponentialRampToValueAtTime(Math.max(120, op.filtro * (op.cierra || 0.35)), t + dura); b.Q.value = op.q || 1; fin.connect(b); fin = b; }
  fin.connect(g); let s = g;
  if (op.lado) { const p = lateral(op.lado); if (p) { g.connect(p); s = p; } }
  s.connect(op.a || efectos);
  o.start(t); o.stop(t + dura + 0.06);
}
function soplo(tipo, f0, f1, dura, vol, op = {}) {
  const t = op.t || c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
  s.buffer = ruido; s.loop = true;
  b.type = tipo; b.Q.value = op.q || 0.8; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dura);
  sobre(g.gain, t, dura, vol, op);
  s.connect(b).connect(g); let f = g;
  if (op.lado) { const p = lateral(op.lado); if (p) { g.connect(p); f = p; } }
  f.connect(op.a || efectos);
  s.start(t, Math.random() * 0.8); s.stop(t + dura + 0.06);
}

/* ---------- Motor: sube de vueltas y cambia de marcha según corres ---------- */
const MARCHAS = [70, 112, 150, 192, 240, 296, 362, 440, 540, 700];
function encenderMotor() {
  if (motor) return;
  const f = c.createBiquadFilter(), g = c.createGain(), a = c.createOscillator(), b = c.createOscillator(), s = c.createOscillator();
  f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2; g.gain.value = 0;
  a.type = 'sawtooth'; b.type = 'sawtooth'; b.detune.value = 9; s.type = 'square';
  const gs = c.createGain(); gs.gain.value = 0.5;
  a.connect(f); b.connect(f); s.connect(gs).connect(f); f.connect(g).connect(efectos);
  const v = c.createBufferSource(), vf = c.createBiquadFilter(), vg = c.createGain();
  v.buffer = ruido; v.loop = true; vf.type = 'bandpass'; vf.Q.value = 0.5; vg.gain.value = 0;
  v.connect(vf).connect(vg).connect(efectos);
  a.start(); b.start(); s.start(); v.start();
  motor = { a, b, s, f, g, v, vf, vg, marcha: 0 };
}
function apagarMotor(dura = 0.15) {
  if (!motor) return;
  const m = motor, t = c.currentTime; motor = null;
  for (const g of [m.g, m.vg]) g.gain.setTargetAtTime(0, t, dura / 3);
  for (const o of [m.a, m.b, m.s]) { o.frequency.setTargetAtTime(28, t, dura); o.stop(t + dura * 4); }
  m.v.stop(t + dura * 4);
}
function regular(v) {
  if (!motor) return;
  let i = 0; while (i < MARCHAS.length - 2 && v >= MARCHAS[i + 1]) i++;
  const t = c.currentTime, x = (v - MARCHAS[i]) / (MARCHAS[i + 1] - MARCHAS[i]), f = 58 + 50 * x + i * 3.5;
  const suave = i !== motor.marcha ? 0.05 : 0.02;
  if (i !== motor.marcha) { motor.marcha = i; motor.g.gain.cancelScheduledValues(t); motor.g.gain.setValueAtTime(0.012, t); }
  motor.a.frequency.setTargetAtTime(f, t, suave); motor.b.frequency.setTargetAtTime(f * 1.5, t, suave); motor.s.frequency.setTargetAtTime(f / 2, t, suave);
  motor.f.frequency.setTargetAtTime(320 + 420 * x + v * 0.9, t, 0.05);
  motor.g.gain.setTargetAtTime(0.052, t, 0.09);
  motor.vf.frequency.setTargetAtTime(350 + v * 3.2, t, 0.1);
  motor.vg.gain.setTargetAtTime(Math.min(0.075, (v / 420) ** 2 * 0.075), t, 0.2);
}

/* ---------- Música: un bajo que late y va sumando capas según aguantas ---------- */
const ACORDES = [[45, 0, 3, 7], [41, 0, 4, 7], [48, 0, 4, 7], [43, 0, 4, 7]];      // la menor, fa, do, sol
const BAJO = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 2, 1];
const ARPEGIO = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 4, 3, 2, 1];
let paso = 0, proximo = 0, sonando = false;

function tocar(t, n, dura, capa, brillo) {
  const compas = Math.floor(n / 16), k = n % 16, [base, ...tres] = ACORDES[Math.floor(compas / 2) % 4];
  const grados = [...tres, 12 + tres[1], 12 + tres[2]];
  if (k % 4 === 0) { tono('sine', 128, 44, 0.15, 0.3, { t, a: banda }); tono('triangle', 260, 90, 0.04, 0.09, { t, a: banda }); }
  if (BAJO[k]) tono('sawtooth', nota(base + (BAJO[k] === 2 ? 12 : 0)), nota(base + (BAJO[k] === 2 ? 12 : 0)), dura * 0.95, 0.085, { t, a: banda, filtro: 560 + brillo * 700, cierra: 0.45, q: 4, queda: 0.3 });
  if (capa >= 1 && k % 4 === 2) soplo('highpass', 7800, 7000, 0.045, 0.05, { t, a: banda });
  if (capa >= 2 && k % 8 === 4) soplo('bandpass', 1900, 1500, 0.11, 0.14, { t, a: banda, q: 0.7 });
  if (capa >= 2 && (k % 2 === 0 || capa >= 3)) tono('triangle', nota(base + 24 + grados[ARPEGIO[k]]), nota(base + 24 + grados[ARPEGIO[k]]), dura * 1.5, 0.05, { t, a: banda, lado: k % 4 < 2 ? -0.35 : 0.35, queda: 0.12 });
  if (capa >= 3 && k % 2 === 1) soplo('highpass', 9500, 9000, 0.025, 0.024, { t, a: banda });
  if (capa >= 4 && k % 8 === 0) tono('square', nota(base + 36 + grados[(n / 8) % 3]), nota(base + 36 + grados[(n / 8) % 3]), dura * 5, 0.016, { t, a: banda, filtro: 2600, queda: 0.2 });
}

raiz.Sonido = {
  _montar: montar, _tocar: tocar, quiere, arrancar,

  ajustar(que, si) {
    quiere[que] = si; if (!c) return;
    (que === 'sonido' ? efectos : banda).gain.setTargetAtTime(si ? 1 : 0, c.currentTime, 0.03);
  },
  empezar() { if (!c) return; tapon.frequency.cancelScheduledValues(0); tapon.frequency.setTargetAtTime(18000, c.currentTime, 0.02); encenderMotor(); paso = 0; proximo = c.currentTime + 0.12; sonando = true; },
  parar() { if (!c) return; apagarMotor(); sonando = false; },
  dormir() { if (c && c.state === 'running') c.suspend(); },
  despertar() { if (c && c.state !== 'running') c.resume(); },

  // En cada fotograma: ajusta el motor a la velocidad y deja escritas las próximas notas.
  latir(v, t, record) {
    if (!c || c.state !== 'running') return;
    regular(v);
    if (!sonando) return;
    const dura = 60 / Math.min(176, 98 + (v - 80) * 0.24) / 4;
    const capa = (t > 10) + (t > 28) + (t > 55) + (record || t > 100 ? 1 : 0);
    if (proximo < c.currentTime) proximo = c.currentTime + 0.02;
    while (proximo < c.currentTime + 0.14) { tocar(proximo, paso++, dura, capa, Math.min(1, t / 90)); proximo += dura; }
  },

  giro(dir) { if (c) soplo('bandpass', 2600, 1400, 0.07, 0.85, { lado: dir * 0.4, q: 1.2 }); },
  borde(dir) { if (c) tono('triangle', 120, 70, 0.1, 0.25, { lado: dir * 0.5 }); },
  pasa(lado, tipo, v) {
    const l = Math.abs(lado); if (!c || l > 2.6) return;
    const grande = tipo !== 'coche', vol = Math.min(1, 0.35 + v / 420) * (grande ? 2.2 : 1.7) / (1 + l * l * 0.9);
    soplo('bandpass', grande ? 620 : 1150, grande ? 210 : 420, grande ? 0.3 : 0.2, vol, { lado: lado * 0.55, q: 0.9, sube: 0.03 });
  },
  deCara(lado) {
    const l = Math.abs(lado); if (!c || l > 4) return;
    const vol = 1.25 / (1 + l * 0.8);
    tono('sawtooth', 470, 190, 0.42, vol * 0.3, { lado: lado * 0.4, filtro: 1900, sube: 0.05 });
    soplo('bandpass', 1500, 380, 0.36, vol, { lado: lado * 0.4, sube: 0.05 });
  },
  apuro(n) {
    if (!c) return;
    const escala = [69, 72, 74, 76, 79, 81, 84, 86, 88, 91], m = escala[Math.min(n - 1, 9)], t = c.currentTime;
    tono('triangle', nota(m), nota(m), 0.3, 0.3, { t }); tono('sine', nota(m + 12), nota(m + 12), 0.4, 0.12, { t: t + 0.03 });
  },
  marca() { if (!c) return; const t = c.currentTime; tono('triangle', nota(76), nota(76), 0.16, 0.2, { t }); tono('triangle', nota(81), nota(81), 0.26, 0.2, { t: t + 0.09 }); },
  record() { if (!c) return; const t = c.currentTime; [69, 73, 76, 81, 85, 88].forEach((m, i) => tono('triangle', nota(m), nota(m), 0.5, 0.17, { t: t + i * 0.07 })); soplo('highpass', 5000, 9000, 0.9, 0.05, { t, sube: 0.4 }); },
  reto() { if (!c) return; const t = c.currentTime; [74, 78, 81].forEach((m, i) => tono('triangle', nota(m), nota(m), 0.3, 0.15, { t: t + i * 0.08 })); },
  puente(si) { if (c) tapon.frequency.setTargetAtTime(si ? 620 : 18000, c.currentTime, si ? 0.03 : 0.08); },
  cuenta(ultima) { if (c) tono('triangle', ultima ? 880 : 440, ultima ? 880 : 440, ultima ? 0.3 : 0.12, 0.2); },
  boton() { if (c) tono('triangle', 660, 880, 0.07, 0.3); },
  choque() {
    if (!c) return;
    sonando = false; apagarMotor(0.35);
    const t = c.currentTime;
    tono('sine', 170, 34, 0.65, 0.85, { t }); tono('square', 92, 40, 0.3, 0.2, { t, filtro: 900 });
    soplo('lowpass', 5200, 260, 0.75, 0.6, { t, sube: 0.003 }); soplo('bandpass', 3400, 1500, 0.2, 0.3, { t: t + 0.05, q: 2 });
    [523, 811, 1307, 1741].forEach((f, i) => tono('square', f, f * 0.93, 0.13 + i * 0.05, 0.035, { t: t + 0.012 * i }));
    tapon.frequency.setTargetAtTime(1400, t + 0.25, 0.25);
  },
  festejo() {
    if (!c) return;
    tapon.frequency.cancelScheduledValues(0); tapon.frequency.setTargetAtTime(18000, c.currentTime, 0.01);
    const t = c.currentTime + 0.05;
    [[60, 0], [64, 0.11], [67, 0.22], [72, 0.33], [67, 0.5], [72, 0.61], [76, 0.72], [79, 0.86]].forEach(([m, d]) => { tono('triangle', nota(m), nota(m), 0.4, 0.2, { t: t + d }); tono('sawtooth', nota(m - 12), nota(m - 12), 0.3, 0.06, { t: t + d, filtro: 1800 }); });
    [60, 64, 67, 72, 76].forEach(m => tono('sawtooth', nota(m), nota(m), 2.2, 0.055, { t: t + 1.02, filtro: 2600, sube: 0.03 }));
    tono('sine', 131, 65, 0.5, 0.4, { t: t + 1.02 }); soplo('highpass', 6000, 9000, 1.6, 0.07, { t: t + 1.02 });
  },
};
})(typeof window !== 'undefined' ? window : globalThis);
