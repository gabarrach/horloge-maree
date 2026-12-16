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
    force: lire('maree.force', null), // design forcé : { theme, jusqua } ; sinon automatique
    pos: lire('maree.pos', null),       // { lat, lon, t }
    port: null, cs: null, ex: [], exT: 0, coefs: {}, angle: null,
    apercu: null // autre date affichée : { jour: décalage en jours, minutes: heure fixée ou null (heure courante) }
  };

  function lire(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- Format ---------- */
  var fmtHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
  var fmtDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  var fmtDateAnnee = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  var fmtJourCourt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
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
    var ex = etat.ex;
    if (Math.abs(now - etat.exT) > 30 * 60000 || !ex.length || ex[0].t > now - 24 * H || ex[ex.length - 1].t < now + 24 * H) {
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
    if (c >= 95) return 'Très vives-eaux';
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
    var html = '<defs><linearGradient id="dc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="dc-haut"/><stop offset="1" class="dc-bas"/></linearGradient></defs>';
    html += '<path d="' + ligne + ' L' + W + ' ' + Hh + ' L0 ' + Hh + ' Z" fill="url(#dc)"/>';
    html += '<path d="' + ligne + '" class="courbe-ligne"/>';
    [6, 12, 18].forEach(function (hh) {
      var x = X(t0 + hh * H);
      html += '<line x1="' + x + '" y1="' + haut + '" x2="' + x + '" y2="' + Hh + '" class="courbe-grille"/>';
    });
    Tide.extremes(etat.cs, t0 - H, t1 + H).forEach(function (e) {
      if (e.t < t0 || e.t > t1) return;
      var x = X(e.t), y = Y(e.h);
      html += '<circle cx="' + x + '" cy="' + y + '" r="2.5" class="' + (e.high ? 'courbe-pm' : 'courbe-bm') + '"/>';
      html += '<text x="' + x + '" y="' + (e.high ? y - 6 : y + 14) + '" text-anchor="middle">' + hm(e.t) + '</text>';
    });
    var xn = X(now), yn = Y(Tide.height(etat.cs, now));
    html += '<line x1="' + xn + '" y1="' + haut + '" x2="' + xn + '" y2="' + bas + '" class="courbe-maintenant"/>';
    html += '<circle cx="' + xn + '" cy="' + yn + '" r="5" class="courbe-point"/>';
    svg.innerHTML = html;
  }

  /* ---------- Soleil et mode d'affichage ---------- */
  // Lever et coucher du soleil (équation du lever, précision ~1 min), sans réseau.
  function soleil(ms, lat, lon) {
    var r = Math.PI / 180, J = ms / 86400000 + 2440587.5;
    var n = Math.round(J - 2451545.0 + 0.0008 - lon / 360) ;
    var Js = n - lon / 360;
    var M = (357.5291 + 0.98560028 * Js) % 360;
    var C = 1.9148 * Math.sin(M * r) + 0.0200 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
    var L = (M + C + 180 + 102.9372) % 360;
    var Jt = 2451545.0 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * L * r);
    var d = Math.asin(Math.sin(L * r) * Math.sin(23.4397 * r));
    var cw = (Math.sin(-0.833 * r) - Math.sin(lat * r) * Math.sin(d)) / (Math.cos(lat * r) * Math.cos(d));
    if (cw < -1 || cw > 1) return null;
    var w = Math.acos(cw) / r / 360;
    function ver(j) { return (j - 2440587.5) * 86400000; }
    return { lever: ver(Jt - w), coucher: ver(Jt + w) };
  }

  var NOMS = { originel: 'Originel', jour: 'Jour', nuit: 'Nuit' };
  var POSITIONS = ['originel', 'jour', 'nuit'];

  function lieu() { return etat.pos || etat.port; }
  // Automatique : jour du lever au coucher du soleil, nuit le reste du temps.
  function themeAuto(now) {
    var s = soleil(now, lieu().lat, lieu().lon);
    if (!s) return 'originel';
    return now >= s.lever && now < s.coucher ? 'jour' : 'nuit';
  }
  // Prochain lever ou coucher : fin d'un forçage.
  function prochainSoleil(now) {
    var s = soleil(now, lieu().lat, lieu().lon);
    if (!s) return { t: now + 12 * H, quoi: 'dans 12 h' };
    if (now < s.lever) return { t: s.lever, quoi: 'lever' };
    if (now < s.coucher) return { t: s.coucher, quoi: 'coucher' };
    var d = soleil(now + 24 * H, lieu().lat, lieu().lon);
    return { t: d ? d.lever : now + 12 * H, quoi: 'lever' };
  }
  function themeActuel(now) {
    if (etat.force && now >= etat.force.jusqua) { etat.force = null; ecrire('maree.force', null); }
    return etat.force ? etat.force.theme : themeAuto(now);
  }

  var COULEUR_BARRE = { jour: '#ffffff', originel: '#04121c', nuit: '#000000' };
  function appliquerTheme(now) {
    var t = themeActuel(now), b = document.body;
    majInterrupteur(t);
    if (b.getAttribute('data-theme') === t) return;
    b.setAttribute('data-theme', t);
    b.classList.toggle('theme-jour', t === 'jour');
    b.classList.toggle('theme-nuit', t === 'nuit');
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', COULEUR_BARRE[t]);
  }
  function majInterrupteur(t) {
    var i = POSITIONS.indexOf(t);
    $('interrupteur').setAttribute('data-pos', i);
    [].forEach.call($('interrupteur').querySelectorAll('button'), function (b) {
      b.setAttribute('aria-checked', b.getAttribute('data-theme') === t ? 'true' : 'false');
    });
    $('inter-info').textContent = etat.force ? '→ ' + hm(etat.force.jusqua) : 'auto';
  }
  var minuterieAnnonce = null;
  function annoncer(txt) {
    var a = $('annonce'); a.textContent = txt; a.classList.add('visible');
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(function () { a.classList.remove('visible'); }, 2200);
  }
  // Interrupteur : forcer un design jusqu'au prochain lever ou coucher du soleil.
  function forcer(t) {
    var now = Date.now();
    if (t === themeAuto(now)) {
      etat.force = null;
      annoncer('Design ' + NOMS[t].toLowerCase() + ' · automatique selon le soleil');
    } else {
      var p = prochainSoleil(now);
      etat.force = { theme: t, jusqua: p.t };
      annoncer('Design ' + NOMS[t].toLowerCase() + ' forcé jusqu’au ' + p.quoi + ' du soleil (' + hm(p.t) + ')');
    }
    ecrire('maree.force', etat.force);
    appliquerTheme(now);
  }

  /* ---------- Aperçu d'une autre date ---------- */
  // Instant affiché : l'heure réelle, ou la date et l'heure choisies dans les menus.
  function instant() {
    var a = etat.apercu;
    if (!a) return Date.now();
    var d = new Date();
    d.setDate(d.getDate() + a.jour);
    if (a.minutes !== null) d.setHours(Math.floor(a.minutes / 60), a.minutes % 60, 0, 0);
    return d.getTime();
  }

  // Menu des jours : un an, avec le coefficient le plus fort de chaque jour (Brest, une seule passe).
  var JOURS = 366, joursFaits = '';
  function remplirJours() {
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var cle = d0.toDateString();
    if (joursFaits === cle) return;
    joursFaits = cle;
    var t0 = d0.getTime(), fin = new Date(d0); fin.setDate(fin.getDate() + JOURS);
    var ex = Tide.extremes(BREST, t0 - 15 * H, fin.getTime() + 15 * H), maxi = {};
    for (var i = 1; i < ex.length - 1; i++) {
      if (!ex[i].high) continue;
      var bas = [ex[i - 1], ex[i + 1]].filter(function (e) { return !e.high; });
      if (!bas.length) continue;
      var bm = bas.reduce(function (s, e) { return s + e.h; }, 0) / bas.length;
      var c = Math.round(Math.max(20, Math.min(120, (ex[i].h - bm) / 6.10 * 100)));
      var k = new Date(ex[i].t).toDateString();
      if (!(k in maxi) || c > maxi[k]) maxi[k] = c;
    }
    var sel = $('choix-jour'), html = '';
    for (var j = 0; j < JOURS; j++) {
      var d = new Date(d0); d.setDate(d.getDate() + j);
      var nom = j === 0 ? 'Aujourd’hui' : j === 1 ? 'Demain' : fmtJourCourt.format(d);
      if (j > 1 && d.getFullYear() !== d0.getFullYear()) nom += ' ' + d.getFullYear();
      var c2 = maxi[d.toDateString()];
      html += '<option value="' + j + '">' + nom + (c2 ? ' · coef ' + c2 : '') + '</option>';
    }
    sel.innerHTML = html;
    synchroMenus();
  }
  function remplirHeures() {
    var html = '<option value="">Maintenant</option>';
    for (var mn = 0; mn < 1440; mn += 15) {
      html += '<option value="' + mn + '">' + String(Math.floor(mn / 60)).padStart(2, '0') + ':' + String(mn % 60).padStart(2, '0') + '</option>';
    }
    $('choix-heure').innerHTML = html;
  }
  function synchroMenus() {
    var a = etat.apercu;
    $('choix-jour').value = String(a ? a.jour : 0);
    $('choix-heure').value = a && a.minutes !== null ? String(a.minutes) : '';
  }
  // Retour automatique à l'heure réelle après 15 min sans toucher l'écran : c'est une horloge.
  var minuterieApercu = null;
  function regarder(jour, minutes) {
    etat.apercu = jour === 0 && minutes === null ? null : { jour: jour, minutes: minutes };
    document.body.classList.toggle('apercu', !!etat.apercu);
    $('retour').hidden = !etat.apercu;
    synchroMenus();
    clearTimeout(minuterieApercu);
    if (etat.apercu) {
      minuterieApercu = setTimeout(function () { regarder(0, null); }, 15 * 60000);
      var t = instant(), dt = fmtDateAnnee.format(new Date(t));
      annoncer('Aperçu : ' + dt + ', ' + hm(t));
    } else {
      annoncer('Retour à l’heure actuelle');
    }
    majHorloge();
    toutMettreAJour();
  }

  /* ---------- Boucles ---------- */
  function majHorloge() {
    var reel = new Date(), now = new Date(instant());
    $('heure').textContent = fmtHeure.format(now);
    var dt = (etat.apercu && now.getFullYear() !== reel.getFullYear() ? fmtDateAnnee : fmtDate).format(now);
    $('date').textContent = dt.charAt(0).toUpperCase() + dt.slice(1);
    if (etat.port) appliquerTheme(reel.getTime()); // le design suit toujours le soleil réel
    remplirJours();
  }
  function toutMettreAJour() {
    if (!etat.cs) return;
    var now = instant(), e = encadrement(now);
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
  [].forEach.call($('interrupteur').querySelectorAll('button'), function (b) {
    b.onclick = function () { forcer(b.getAttribute('data-theme')); };
  });
  $('fermer').onclick = function () { $('choix').classList.remove('ouvert'); };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { garderEveille(); majHorloge(); toutMettreAJour(); }
  });
  window.addEventListener('resize', function () { majCourbe(instant()); });
  $('choix-jour').onchange = function () {
    regarder(+this.value, etat.apercu ? etat.apercu.minutes : null);
  };
  $('choix-heure').onchange = function () {
    regarder(etat.apercu ? etat.apercu.jour : 0, this.value === '' ? null : +this.value);
  };
  $('retour').onclick = function () { regarder(0, null); };
  remplirHeures();

  choisirPort();
  majHorloge();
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
