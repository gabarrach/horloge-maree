/*
 * Moteur de marée harmonique, hors ligne.
 * Hauteur(t) = Z0 + Σ f·A·cos(V(t) + u − g)
 * Les mêmes formules servent à l'ajustement des constantes (fit.mjs, sous Node)
 * et à la prédiction sur l'iPhone : les phases g absorbent tout décalage constant.
 */
(function (root) {
  'use strict';
  var D2R = Math.PI / 180;
  var J2000 = Date.UTC(2000, 0, 1, 12, 0, 0);

  // Nombres de Doodson (τ, s, h, p, N', p1) et correction nodale.
  var CONST = [
    ['SA',   [0, 0, 1, 0, 0, -1], '1'],
    ['SSA',  [0, 0, 2, 0, 0, 0], '1'],
    ['MM',   [0, 1, 0, -1, 0, 0], 'MM'],
    ['MSF',  [0, 2, -2, 0, 0, 0], 'MSF'],
    ['MF',   [0, 2, 0, 0, 0, 0], 'MF'],
    ['2Q1',  [1, -3, 0, 2, 0, 0], 'O1'],
    ['Q1',   [1, -2, 0, 1, 0, 0], 'O1'],
    ['RHO1', [1, -2, 2, -1, 0, 0], 'O1'],
    ['O1',   [1, -1, 0, 0, 0, 0], 'O1'],
    ['P1',   [1, 1, -2, 0, 0, 0], '1'],
    ['K1',   [1, 1, 0, 0, 0, 0], 'K1'],
    ['J1',   [1, 2, 0, -1, 0, 0], 'J1'],
    ['OO1',  [1, 3, 0, 0, 0, 0], 'OO1'],
    ['MNS2', [2, -3, 2, 1, 0, 0], 'M2^2'],
    ['2N2',  [2, -2, 0, 2, 0, 0], 'M2'],
    ['MU2',  [2, -2, 2, 0, 0, 0], 'M2'],
    ['N2',   [2, -1, 0, 1, 0, 0], 'M2'],
    ['NU2',  [2, -1, 2, -1, 0, 0], 'M2'],
    ['M2',   [2, 0, 0, 0, 0, 0], 'M2'],
    ['LAM2', [2, 1, -2, 1, 0, 0], 'M2'],
    ['L2',   [2, 1, 0, -1, 0, 0], 'M2'],
    ['S2',   [2, 2, -2, 0, 0, 0], '1'],
    ['K2',   [2, 2, 0, 0, 0, 0], 'K2'],
    ['2SM2', [2, 4, -4, 0, 0, 0], 'M2^-1'],
    ['M3',   [3, 0, 0, 0, 0, 0], 'M2^1.5'],
    ['MK3',  [3, 1, 0, 0, 0, 0], 'M2*K1'],
    ['MN4',  [4, -1, 0, 1, 0, 0], 'M2^2'],
    ['M4',   [4, 0, 0, 0, 0, 0], 'M2^2'],
    ['SN4',  [4, 1, -2, 1, 0, 0], 'M2'],
    ['MS4',  [4, 2, -2, 0, 0, 0], 'M2'],
    ['MK4',  [4, 2, 0, 0, 0, 0], 'M2*K2'],
    ['S4',   [4, 4, -4, 0, 0, 0], '1'],
    ['2MN6', [6, -1, 0, 1, 0, 0], 'M2^3'],
    ['M6',   [6, 0, 0, 0, 0, 0], 'M2^3'],
    ['MSN6', [6, 1, -2, 1, 0, 0], 'M2^2'],
    ['2MS6', [6, 2, -2, 0, 0, 0], 'M2^2'],
    ['2MK6', [6, 2, 0, 0, 0, 0], 'M2^2*K2'],
    ['2SM6', [6, 4, -4, 0, 0, 0], 'M2'],
    ['MSK6', [6, 4, -2, 0, 0, 0], 'M2*K2'],
    ['3MS8', [8, 2, -2, 0, 0, 0], 'M2^3'],
    ['M8',   [8, 0, 0, 0, 0, 0], 'M2^4'],
    ['2MS8', [8, 2, -2, 0, 0, 0], 'skip']
  ].filter(function (c) { return c[2] !== 'skip'; });

  function mod360(x) { x = x % 360; return x < 0 ? x + 360 : x; }

  // Arguments astronomiques moyens (degrés) à l'instant ms (UTC).
  function astro(ms) {
    var d = (ms - J2000) / 86400000;
    var T = d / 36525;
    var s = mod360(218.3164477 + 481267.88123421 * T);
    var h = mod360(280.46646 + 36000.76983 * T);
    var p = mod360(83.3532465 + 4069.0137287 * T);
    var N = mod360(125.04452 - 1934.136261 * T);
    var p1 = mod360(282.94 + 1.7192 * T);
    var H = mod360((d - Math.floor(d)) * 360); // angle horaire du soleil moyen
    var tau = mod360(H + h - s);
    return { tau: tau, s: s, h: h, p: p, Np: mod360(-N), p1: p1, N: N };
  }

  // Facteurs nodaux (Schureman) : f et u (degrés).
  function nodal(N) {
    var n = N * D2R, c1 = Math.cos(n), c2 = Math.cos(2 * n), c3 = Math.cos(3 * n);
    var s1 = Math.sin(n), s2 = Math.sin(2 * n), s3 = Math.sin(3 * n);
    var M2 = [1.0004 - 0.0373 * c1 + 0.0002 * c2, -2.14 * s1];
    var K1 = [1.0060 + 0.1150 * c1 - 0.0088 * c2 + 0.0006 * c3, -8.86 * s1 + 0.68 * s2 - 0.07 * s3];
    var O1 = [1.0089 + 0.1871 * c1 - 0.0147 * c2 + 0.0014 * c3, 10.80 * s1 - 1.34 * s2 + 0.19 * s3];
    var K2 = [1.0241 + 0.2863 * c1 + 0.0083 * c2 - 0.0015 * c3, -17.74 * s1 + 0.68 * s2 - 0.04 * s3];
    var J1 = [1.0129 + 0.1676 * c1 - 0.0170 * c2 + 0.0016 * c3, -12.94 * s1 + 1.34 * s2 - 0.19 * s3];
    var OO1 = [1.1027 + 0.6504 * c1 + 0.0317 * c2 - 0.0014 * c3, -36.68 * s1 + 4.02 * s2 - 0.57 * s3];
    var MM = [1.0 - 0.1300 * c1 + 0.0013 * c2, 0];
    var MF = [1.0429 + 0.4135 * c1 - 0.004 * c2, -23.74 * s1 + 2.68 * s2 - 0.38 * s3];
    function pw(a, k) { return [Math.pow(a[0], k), a[1] * k]; }
    function mul(a, b) { return [a[0] * b[0], a[1] + b[1]]; }
    return {
      '1': [1, 0], M2: M2, K1: K1, O1: O1, K2: K2, J1: J1, OO1: OO1, MM: MM, MF: MF,
      MSF: [M2[0], -M2[1]],
      'M2^-1': [M2[0], -M2[1]],
      'M2^1.5': pw(M2, 1.5), 'M2^2': pw(M2, 2), 'M2^3': pw(M2, 3), 'M2^4': pw(M2, 4),
      'M2*K1': mul(M2, K1), 'M2*K2': mul(M2, K2), 'M2^2*K2': mul(pw(M2, 2), K2)
    };
  }

  // Pour chaque constituante : [f, V+u en radians].
  function args(ms) {
    var a = astro(ms), nd = nodal(a.N), out = new Array(CONST.length);
    for (var i = 0; i < CONST.length; i++) {
      var k = CONST[i][1];
      var V = k[0] * a.tau + k[1] * a.s + k[2] * a.h + k[3] * a.p + k[4] * a.Np + k[5] * a.p1;
      var fu = nd[CONST[i][2]];
      out[i] = [fu[0], mod360(V + fu[1]) * D2R];
    }
    return out;
  }

  // Une station : { z0, c: { NOM: [amplitude m, phase g en degrés] } }
  function compile(station) {
    var idx = [], A = [], G = [];
    for (var i = 0; i < CONST.length; i++) {
      var c = station.c[CONST[i][0]];
      if (c) { idx.push(i); A.push(c[0]); G.push(c[1] * D2R); }
    }
    return { z0: station.z0, idx: idx, A: A, G: G };
  }

  function height(cs, ms) {
    var ar = args(ms), h = cs.z0;
    for (var j = 0; j < cs.idx.length; j++) {
      var x = ar[cs.idx[j]];
      h += x[0] * cs.A[j] * Math.cos(x[1] - cs.G[j]);
    }
    return h;
  }

  // Pleines et basses mers entre t0 et t1 (ms). Pas de 6 min puis affinage.
  function extremes(cs, t0, t1) {
    var step = 6 * 60000, raw = [];
    var prev = height(cs, t0 - step), cur = height(cs, t0), t = t0;
    while (t <= t1) {
      var next = height(cs, t + step);
      if ((cur >= prev && cur > next) || (cur <= prev && cur < next)) {
        var high = cur >= prev;
        // affinage par section dorée sur [t - step, t + step]
        var a = t - step, b = t + step, gr = 0.381966;
        for (var k = 0; k < 18; k++) {
          var m1 = a + gr * (b - a), m2 = b - gr * (b - a);
          var h1 = height(cs, m1), h2 = height(cs, m2);
          if (high ? h1 > h2 : h1 < h2) b = m2; else a = m1;
        }
        var te = (a + b) / 2;
        raw.push({ t: te, h: height(cs, te), high: high });
      }
      prev = cur; cur = next; t += step;
    }
    // Supprime les petites oscillations (tenue du plein, double basse mer) :
    // une paire voisine de moins de 25 cm d'écart est un pic secondaire, on la retire.
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 0; i < raw.length - 1; i++) {
        if (Math.abs(raw[i].h - raw[i + 1].h) < 0.25) { raw.splice(i, 2); changed = true; break; }
      }
    }
    // Deux extrêmes consécutifs de même type : garde le plus marqué.
    var out = [];
    raw.forEach(function (e) {
      var l = out[out.length - 1];
      if (l && l.high === e.high) {
        if (e.high ? e.h > l.h : e.h < l.h) out[out.length - 1] = e;
      } else out.push(e);
    });
    return out;
  }

  // Coefficient de marée (méthode SHOM simplifiée) : marnage à Brest / (2 × 3,05 m) × 100.
  function coefficient(brest, tPM) {
    var ex = extremes(brest, tPM - 15 * 3600000, tPM + 15 * 3600000), k = -1;
    for (var i = 0; i < ex.length; i++) {
      if (ex[i].high && (k < 0 || Math.abs(ex[i].t - tPM) < Math.abs(ex[k].t - tPM))) k = i;
    }
    if (k < 0) return null;
    var lows = [ex[k - 1], ex[k + 1]].filter(function (e) { return e && !e.high; });
    if (!lows.length) return null;
    var bm = lows.reduce(function (s, e) { return s + e.h; }, 0) / lows.length;
    return Math.round(Math.max(20, Math.min(120, (ex[k].h - bm) / 6.10 * 100)));
  }

  var api = { CONST: CONST, args: args, compile: compile, height: height, extremes: extremes, coefficient: coefficient, astro: astro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tide = api;
})(this);
