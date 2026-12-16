// Ajuste les constantes harmoniques de chaque port sur les mesures horaires REFMAR (SHOM)
// et écrit ports.js. Usage : node outils/ajuster.mjs <dossier des mesures> [autres dossiers…]
// Les ports dont le capteur est à sec à basse mer sont des « ports rattachés » : on cale sur
// leurs mesures hors de l'eau un décalage horaire et un facteur de marnage par rapport à un
// port de référence (5e champ), ce qui donne des constantes transformées de ce port.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const Tide = require('../tide-core.js');

const PORTS = [
  [34, 'La Rochelle-Pallice', 46.1585, -1.2206],
  [189, "Île d'Aix", 46.0074, -1.1743],
  [62, "Les Sables-d'Olonne", 46.4974, -1.7935],
  [635, 'Saint-Gilles-Croix-de-Vie', 46.6963, -1.9433],
  [198, "L'Herbaudière (Noirmoutier)", 47.0249, -2.2989],
  [37, 'Saint-Nazaire', 47.2669, -2.2016],
  [185, 'Le Crouesty', 47.5427, -2.8952],
  [71, 'Port-Tudy (Groix)', 47.6443, -3.4459],
  [6349, 'Lorient', 47.7375, -3.3545],
  [160, 'Concarneau', 47.8735, -3.9072],
  [6305, 'Audierne', 48.0215, -4.5376],
  [152, 'Le Conquet', 48.3591, -4.7808],
  [3, 'Brest', 48.3829, -4.495],
  [54, 'Roscoff', 48.7184, -3.9657],
  [506, 'Saint-Quay-Portrieux', 48.6475, -2.8181],
  [410, 'Saint-Malo', 48.6408, -2.0281],
  [628, 'Diélette', 49.5525, -1.8608],
  [13, 'Cherbourg', 49.6514, -1.6355],
  [311, 'Ouistreham', 49.2804, -0.2487],
  [6372, 'Le Havre', 49.485, 0.1143],
  // Ajoutés le 16/12/2026 : ajustement harmonique direct
  [186, 'Fromentine', 46.893, -2.139],
  [36, 'Saint-Gildas (Préfailles)', 47.140, -2.246],
  [99, 'Le Croisic', 47.298, -2.515],
  [6106, 'Montoir-de-Bretagne', 47.306, -2.108],
  [6095, 'Paimbœuf', 47.287, -2.000],
  [397, 'Cordemais', 47.277, -1.890],
  [398, 'Le Pellerin', 47.205, -1.765],
  [399, 'Nantes', 47.193, -1.634],
  [6269, 'Pont du Brault (Marans)', 46.317, -1.083],
  [609, 'Bénodet', 47.881, -4.116],
  [385, 'Honfleur', 49.428, 0.233],
  [386, 'Balise A (estuaire de Seine)', 49.432, 0.111],
  [6368, "Port d'Antifer", 49.651, 0.152],
  // Ajoutés le 16/12/2026 : ports rattachés (capteur à sec à basse mer)
  [6258, 'Ars-en-Ré', 46.215, -1.507, 34],
  [6257, "L'Aiguillon-la-Presqu'île", 46.335, -1.316, 34],
  [6421, 'Le Pouliguen', 47.278, -2.428, 37],
  [6410, 'Kercabellec (Mesquer)', 47.410, -2.465, 37],
  [165, 'Le Pouldu', 47.771, -3.532, 71],
  [440, 'Morlaix', 48.589, -3.838, 54],
  [6438, 'Cancale', 48.668, -1.852, 410]
];

const dirs = process.argv.slice(2);
const NC = Tide.CONST.length, M = 1 + 2 * NC;

function load(id) {
  const seen = new Map();
  for (const dir of dirs) for (const f of fs.readdirSync(dir).filter(f => f.startsWith(id + '_'))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f))).data; } catch { continue; }
    for (const r of d) {
      if (typeof r.value !== 'number' || !isFinite(r.value)) continue;
      const [ymd, hms] = r.timestamp.split(' ');
      const [y, mo, da] = ymd.split('/').map(Number), [hh, mi, ss] = hms.split(':').map(Number);
      seen.set(Date.UTC(y, mo - 1, da, hh, mi, ss), r.value);
    }
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]);
}

function row(t) {
  const ar = Tide.args(t), x = new Float64Array(M);
  x[0] = 1;
  for (let i = 0; i < NC; i++) {
    x[1 + 2 * i] = ar[i][0] * Math.cos(ar[i][1]);
    x[2 + 2 * i] = ar[i][0] * Math.sin(ar[i][1]);
  }
  return x;
}

function solve(rows, ys, mask) {
  const A = new Float64Array(M * M), b = new Float64Array(M);
  rows.forEach((x, k) => {
    if (!mask[k]) return;
    for (let i = 0; i < M; i++) {
      b[i] += x[i] * ys[k];
      for (let j = 0; j <= i; j++) A[i * M + j] += x[i] * x[j];
    }
  });
  for (let i = 0; i < M; i++) for (let j = i + 1; j < M; j++) A[i * M + j] = A[j * M + i];
  // Cholesky
  const L = new Float64Array(M * M);
  for (let i = 0; i < M; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * M + j];
    for (let k = 0; k < j; k++) s -= L[i * M + k] * L[j * M + k];
    L[i * M + j] = i === j ? Math.sqrt(s) : s / L[j * M + j];
  }
  const y = new Float64Array(M), x = new Float64Array(M);
  for (let i = 0; i < M; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * M + k] * y[k]; y[i] = s / L[i * M + i]; }
  for (let i = M - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < M; k++) s -= L[k * M + i] * x[k]; x[i] = s / L[i * M + i]; }
  return x;
}

// Vitesses angulaires de τ, s, h, p, N', p1 en degrés par heure.
const VIT = [14.4920521, 0.5490165, 0.0410686, 0.0046418, 0.0022064, 0.0000020];

// Port rattaché : h(t) = a + b·href(t − dt), ajusté sur les mesures au-dessus du seuil d'assèchement.
function rattacher(ref, obs) {
  const cs = Tide.compile(ref);
  const min = Math.min(...obs.map(o => o[1])), seuil = min + 0.15;
  // Seule la moitié haute de la marée (référence au-dessus de son niveau moyen, capteur
  // nettement mouillé) sert : à la vidange, le port suit mal la référence.
  const pts = obs.filter(o => o[1] > seuil + 0.3);
  let best = null;
  for (let dt = -120; dt <= 120; dt += 1) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    const xs = pts.map(o => Tide.height(cs, o[0] - dt * 60000));
    const ok = xs.map(x => x > ref.z0);
    pts.forEach((o, k) => { if (!ok[k]) return; n++; sx += xs[k]; sy += o[1]; sxx += xs[k] * xs[k]; sxy += xs[k] * o[1]; });
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n;
    let ss = 0;
    pts.forEach((o, k) => { if (!ok[k]) return; const r = o[1] - (a + b * xs[k]); ss += r * r; });
    const rms = Math.sqrt(ss / n);
    if (!best || rms < best.rms) best = { dt, a, b, rms, n, seuil };
  }
  const c = {};
  Tide.CONST.forEach(([n, d]) => {
    if (!ref.c[n]) return;
    const w = d.reduce((t, k, i) => t + k * VIT[i], 0); // degrés par heure
    const A = ref.c[n][0] * best.b;
    if (A >= 0.002) c[n] = [+A.toFixed(4), +((ref.c[n][1] + w * best.dt / 60 + 360) % 360).toFixed(2)];
  });
  return { z0: +(best.a + best.b * ref.z0).toFixed(4), c, info: best };
}

const out = [];
for (const [id, name, lat, lon, refId] of PORTS) {
  const obs = load(id);
  if (refId) {
    const r = rattacher(out.find(p => p.id === refId), obs);
    out.push({ id, name, lat, lon, z0: r.z0, c: r.c });
    console.log(`${name.padEnd(28)} ${String(obs.length).padStart(5)} mesures  rattaché à ${out.find(p => p.id === refId).name} : décalage ${r.info.dt} min, marnage ×${r.info.b.toFixed(3)}, ${r.info.n} mesures de mi-marée à pleine mer, écart-type résidu ${(r.info.rms * 100).toFixed(1)} cm`);
    continue;
  }
  const rows = obs.map(o => row(o[0])), ys = obs.map(o => o[1]);
  let mask = ys.map(() => true), sol, rms;
  for (let pass = 0; pass < 3; pass++) {
    sol = solve(rows, ys, mask);
    const res = rows.map((x, k) => ys[k] - x.reduce((s, v, i) => s + v * sol[i], 0));
    const used = res.filter((_, k) => mask[k]);
    rms = Math.sqrt(used.reduce((s, r) => s + r * r, 0) / used.length);
    mask = res.map(r => Math.abs(r) < 4 * rms);
  }
  const c = {};
  Tide.CONST.forEach(([n], i) => {
    const a = sol[1 + 2 * i], bb = sol[2 + 2 * i], A = Math.hypot(a, bb);
    if (A >= 0.002) c[n] = [+A.toFixed(4), +((Math.atan2(bb, a) * 180 / Math.PI + 360) % 360).toFixed(2)];
  });
  out.push({ id, name, lat, lon, z0: +sol[0].toFixed(4), c });
  console.log(`${name.padEnd(28)} ${String(obs.length).padStart(5)} mesures  Z0 ${sol[0].toFixed(2)} m  M2 ${c.M2[0].toFixed(3)} m  S2 ${c.S2[0].toFixed(3)} m  M4 ${(c.M4 || [0])[0].toFixed(3)} m  écart-type résidu ${(rms * 100).toFixed(1)} cm`);
}

const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ports.js');
fs.writeFileSync(target,
  '// Constantes harmoniques ajustées sur les mesures horaires (2016 à 2025 selon les ports) du réseau REFMAR (SHOM).\n' +
  '// Hauteurs en mètres au-dessus du zéro hydrographique, phases en degrés (temps UTC).\n' +
  'var PORTS = ' + JSON.stringify(out) + ';\n' +
  "if (typeof module !== 'undefined') module.exports = PORTS;\n");
console.log('ports.js :', fs.statSync(target).size, 'octets');
