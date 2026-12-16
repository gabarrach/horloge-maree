// Garde tous les fichiers dans l'iPhone : l'horloge fonctionne ensuite sans réseau.
var VERSION = 'maree-v10';
var FICHIERS = ['./', 'index.html', 'app.js', 'tide-core.js', 'ports.js', 'manifest.webmanifest', 'icone-180.png', 'icone-512.png', 'logo-korsair.png', 'logo-korsair-negatif.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FICHIERS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Réseau d'abord (3 s au plus) pour récupérer tout de suite une nouvelle version,
// sinon la copie gardée dans l'iPhone : sans réseau, l'horloge démarre quand même.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    var reseau = fetch(e.request).then(function (r) {
      if (r && r.ok) c.put(e.request, r.clone());
      return r;
    });
    var delai = new Promise(function (_, refus) { setTimeout(refus, 3000); });
    return Promise.race([reseau, delai]).catch(function () {
      return c.match(e.request, { ignoreSearch: true }).then(function (copie) { return copie || reseau; });
    });
  }));
});
