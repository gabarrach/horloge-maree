/* Horloge à marée : affichage, GPS, hors ligne. Tout est calculé dans l'iPhone. */
(function () {
  'use strict';
  var H = 3600000;
  var PORT_DEFAUT = 410; // Saint-Malo, port d'attache
  var BREST = Tide.compile(PORTS.find(function (p) { return p.id === 3; }));
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';

  var etat = {
    mode: lire('maree.mode', 'auto'),   // 'auto' ou id du port
    pos: lire('maree.pos', null),       // { lat, lon, t }
    port: null, cs: null, ex: [], exT: 0, coefs: {}, angle: null
  };

  function lire(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- Format ---------- */
  var fmtHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
  var fmtDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  function hm(t) { return fmtHeure.format(new Date(t)); }
  function m(h) { return h.toFixed(2).replace('.', ','); }
  function duree(ms) {
    var mn = Math.max(0, Math.round(ms / 60000)), h = Math.floor(mn / 60);
    return h ? h + ' h ' + String(mn % 60).padStart(2, '0') : mn + ' min';
  }

  /* ---------- Ports et distance ---------- */
  function distanceKm(a, b) {
    var R = 6371, r = Math.PI / 180;
    var dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function plusProche(pos) {
    return PORTS.reduce(function (best, p) { return !best || distanceKm(pos, p) < distanceKm(pos, best) ? p : best; }, null);
  }
  function choisirPort() {
    var p;
    if (etat.mode === 'auto') p = etat.pos ? plusProche(etat.pos) : PORTS.find(function (x) { return x.id === PORT_DEFAUT; });
    else p = PORTS.find(function (x) { return x.id === etat.mode; }) || PORTS.find(function (x) { return x.id === PORT_DEFAUT; });
    if (!etat.port || etat.port.id !== p.id) {
      etat.port = p; etat.cs = Tide.compile(p); etat.exT = 0; etat.angle = null;
    }
    $('port-nom').textContent = p.name;
    var d = etat.pos ? distanceKm(etat.pos, p) : null;
    $('port-distance').textContent = (etat.mode === 'auto' ? (etat.pos ? '· GPS ' : '· en attente du GPS') : '') +
      (d !== null && etat.mode === 'auto' ? (d < 1 ? '< 1 km' : Math.round(d) + ' km') : '');
    toutMettreAJour();
  }

  /* ---------- GPS (fonctionne sans réseau, il faut le ciel en vue) ---------- */
  function demanderPosition() {
    if (etat.mode !== 'auto' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(function (p) {
      etat.pos = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() };
      ecrire('maree.pos', etat.pos);
      choisirPort();
    }, function () { /* pas de position : on garde la dernière connue */ },
    { enableHighAccuracy: true, timeout: 120000, maximumAge: 6 * H });
  }

  /* ---------- Calculs de marée ---------- */
  function extremes(now) {
    if (now - etat.exT > 30 * 60000 || !etat.ex.length || etat.ex[etat.ex.length - 1].t < now + 24 * H) {
      etat.ex = Tide.extremes(etat.cs, now - 30 * H, now + 54 * H);
      etat.exT = now;
    }
    return etat.ex;
  }
  function coefPour(tPM) {
    var k = Math.round(tPM / 60000);
    if (!(k in etat.coefs)) etat.coefs[k] = Tide.coefficient(BREST, tPM);
    return etat.coefs[k];
  }
  function encadrement(now) {
    var ex = extremes(now), i = 0;
    while (i < ex.length && ex[i].t <= now) i++;
    return { ex: ex, avant: ex[i - 1], apres: ex[i], i: i };
  }

  /* ---------- Cadran ---------- */
  function polaire(theta, r) { var a = (theta - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }
  function graduations(e) {
    var g = $('graduations'); g.innerHTML = '';
    function demi(depart, duree, sensDescendant) {
      if (!duree) return;
      var n = Math.floor(duree / H + 1e-6);
      for (var k = 0; k <= 12 * n; k++) {
        var t = k * H / 12; if (t >= duree) break;
        var theta = depart + 180 * t / duree, heure = k % 12 === 0;
        var a = polaire(theta, heure ? 140 : 145), b = polaire(theta, 150);
        var l = document.createElementNS(NS, 'line');
        l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
        l.setAttribute('class', heure ? 'graduation' : 'graduation fine');
        if (k % 3 === 0 || heure) g.appendChild(l);
        if (heure && k > 0) {
          var p = polaire(theta, 126), tx = document.createElementNS(NS, 'text');
          var h = k / 12, txt = sensDescendant ? h : Math.round(duree / H) - h;
          if (txt <= 0) continue;
          tx.setAttribute('x', p[0]); tx.setAttribute('y', p[1] + 4.5); tx.setAttribute('text-anchor', 'middle');
          tx.setAttribute('class', 'etiquette-heure'); tx.textContent = (sensDescendant ? '+' : '−') + txt + 'h';
          g.appendChild(tx);
        }
      }
    }
    // côté droit : heures après la pleine mer ; côté gauche : heures avant la pleine mer
    var ex = e.ex, i = e.i, descente, montee;
    if (e.avant && e.avant.high) { descente = e.apres.t - e.avant.t; montee = ex[i + 1] ? ex[i + 1].t - e.apres.t : descente; }
    else { montee = e.apres.t - e.avant.t; descente = ex[i + 1] ? ex[i + 1].t - e.apres.t : montee; }
    demi(0, descente, true);
    demi(180, montee, false);
  }

  function vague(y, amp, periode) {
    var d = 'M -200 ' + y;
    for (var x = -200; x <= 400; x += 10) d += ' L ' + x + ' ' + (y + amp * Math.sin(2 * Math.PI * x / periode)).toFixed(1);
    return d + ' L 400 200 L -200 200 Z';
  }

  function majCadran(now, e) {
    var h = Tide.height(etat.cs, now);
    var a = e.avant, b = e.apres, montant = !a.high;
    var phase = (now - a.t) / (b.t - a.t);
    var theta = montant ? 180 + 180 * phase : 180 * phase;
    if (etat.angle === null) etat.angle = theta;
    else { var d = ((theta - etat.angle) % 360 + 540) % 360 - 180; etat.angle += d; }
    $('aiguille').setAttribute('style', 'transform: rotate(' + etat.angle.toFixed(2) + 'deg)');

    var bas = montant ? a.h : b.h, haut = montant ? b.h : a.h;
    var frac = Math.max(.04, Math.min(.96, (h - bas) / (haut - bas || 1)));
    var y = 150 - 300 * frac;
    var vagues = $('eau').querySelectorAll('path');
    vagues[0].setAttribute('d', vague(y + 3, 4, 200));
    vagues[1].setAttribute('d', vague(y, 5, 100));

    $('hauteur').textContent = m(h);
    var aPM = montant ? b : a;
    $('sens').textContent = montant ? '▲ MONTANTE' : '▼ DESCENDANTE';
    graduations(e);
    return aPM;
  }

  /* ---------- Panneau ---------- */
  function motCoef(c) {
    if (c >= 100) return 'Grande marée';
    if (c >= 95) return 'Vives-eaux d’équinoxe';
    if (c >= 70) return 'Vives-eaux';
    if (c > 45) return 'Marée moyenne';
    return 'Mortes-eaux';
  }
  function majPanneau(now, e, pm) {
    var c = coefPour(pm.t);
    $('coef').textContent = c === null ? '--' : c;
    $('coef-jauge').style.width = c === null ? '0' : Math.max(0, Math.min(100, (c - 20))) + '%';
    $('coef-mot').textContent = c === null ? '' : motCoef(c);

    var suivants = e.ex.slice(e.i, e.i + 2);
    [1, 2].forEach(function (n, k) {
      var x = suivants[k]; if (!x) return;
      $('prochain' + n + '-lib').textContent = x.high ? 'Pleine mer' : 'Basse mer';
      $('prochain' + n).innerHTML = hm(x.t) + '<small>' + m(x.h) + ' m</small>';
      $('prochain' + n + '-h').textContent = 'dans ' + duree(x.t - now) + (x.high ? ' · coef. ' + coefPour(x.t) : '');
    });
  }

  function majCourbe(now) {
    var svg = $('courbe'), W = svg.clientWidth, Hh = svg.clientHeight;
    if (!W || !Hh) return;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
    var d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    var t0 = d0.getTime(), t1 = t0 + 24 * H, pts = [], min = 1e9, max = -1e9;
    for (var t = t0; t <= t1; t += 10 * 60000) {
      var h = Tide.height(etat.cs, t); pts.push([t, h]); if (h < min) min = h; if (h > max) max = h;
    }
    var haut = 16, bas = Hh - 14;
    function X(t) { return (t - t0) / (t1 - t0) * W; }
    function Y(h) { return bas - (h - min) / (max - min || 1) * (bas - haut); }
    var ligne = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(' ');
    var html = '<defs><linearGradient id="dc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa7c4" stop-opacity=".35"/><stop offset="1" stop-color="#3fa7c4" stop-opacity="0"/></linearGradient></defs>';
    html += '<path d="' + ligne + ' L' + W + ' ' + Hh + ' L0 ' + Hh + ' Z" fill="url(#dc)"/>';
    html += '<path d="' + ligne + '" fill="none" stroke="#3fa7c4" stroke-width="2"/>';
    [6, 12, 18].forEach(function (hh) {
      var x = X(t0 + hh * H);
      html += '<line x1="' + x + '" y1="' + haut + '" x2="' + x + '" y2="' + Hh + '" stroke="rgba(233,238,240,.08)"/>';
    });
    Tide.extremes(etat.cs, t0 - H, t1 + H).forEach(function (e) {
      if (e.t < t0 || e.t > t1) return;
      var x = X(e.t), y = Y(e.h);
      html += '<circle cx="' + x + '" cy="' + y + '" r="2.5" fill="' + (e.high ? '#e8c48a' : '#8fa6b2') + '"/>';
      html += '<text x="' + x + '" y="' + (e.high ? y - 6 : y + 14) + '" text-anchor="middle">' + hm(e.t) + '</text>';
    });
    var xn = X(now), yn = Y(Tide.height(etat.cs, now));
    html += '<line x1="' + xn + '" y1="' + haut + '" x2="' + xn + '" y2="' + bas + '" stroke="#e8c48a" stroke-opacity=".5" stroke-dasharray="2 3"/>';
    html += '<circle cx="' + xn + '" cy="' + yn + '" r="5" fill="#e8c48a"/>';
    svg.innerHTML = html;
  }

  /* ---------- Boucles ---------- */
  function majHorloge() {
    var now = new Date();
    $('heure').textContent = fmtHeure.format(now);
    var dt = fmtDate.format(now);
    $('date').textContent = dt.charAt(0).toUpperCase() + dt.slice(1);
    var h = now.getHours() + now.getMinutes() / 60;
    document.body.classList.toggle('nuit', h >= 22.5 || h < 6.5);
  }
  function toutMettreAJour() {
    if (!etat.cs) return;
    var now = Date.now(), e = encadrement(now);
    if (!e.avant || !e.apres) return;
    var pm = majCadran(now, e);
    majPanneau(now, e, pm);
    majCourbe(now);
  }

  // Décalage lent de quelques pixels pour éviter le marquage de l'écran OLED.
  function decaler() {
    var x = Math.round((Math.random() * 2 - 1) * 6), y = Math.round((Math.random() * 2 - 1) * 5);
    $('scene').style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }

  // Garder l'écran allumé quand c'est possible (iOS 16.4+), en plus du réglage « Jamais ».
  var verrou = null;
  function garderEveille() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (v) { verrou = v; }).catch(function () {});
  }

  /* ---------- Choix du port ---------- */
  function ouvrirChoix() {
    var ul = $('liste'); ul.innerHTML = '';
    var liste = PORTS.slice();
    if (etat.pos) liste.sort(function (a, b) { return distanceKm(etat.pos, a) - distanceKm(etat.pos, b); });
    else liste.sort(function (a, b) { return b.lat - a.lat; });
    function bouton(libelle, info, valeur) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.innerHTML = libelle + '<span>' + info + '</span>';
      if (etat.mode === valeur) b.className = 'actif';
      b.onclick = function () {
        etat.mode = valeur; ecrire('maree.mode', valeur);
        $('choix').classList.remove('ouvert');
        choisirPort(); demanderPosition();
      };
      li.appendChild(b); ul.appendChild(li);
    }
    bouton('Automatique (GPS)', etat.pos ? plusProche(etat.pos).name : 'position inconnue', 'auto');
    liste.forEach(function (p) {
      bouton(p.name, etat.pos ? Math.round(distanceKm(etat.pos, p)) + ' km' : '', p.id);
    });
    $('choix').classList.add('ouvert');
  }

  /* ---------- Démarrage ---------- */
  $('port').onclick = ouvrirChoix;
  $('fermer').onclick = function () { $('choix').classList.remove('ouvert'); };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { garderEveille(); majHorloge(); toutMettreAJour(); }
  });
  window.addEventListener('resize', function () { majCourbe(Date.now()); });

  majHorloge();
  choisirPort();
  demanderPosition();
  garderEveille();
  setInterval(majHorloge, 1000);
  setInterval(toutMettreAJour, 20000);
  setInterval(decaler, 120000);
  setInterval(demanderPosition, 6 * H);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
