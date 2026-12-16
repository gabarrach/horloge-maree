// Garde tous les fichiers dans l'iPhone : l'horloge fonctionne ensuite sans réseau.
var VERSION = 'maree-v4';
var FICHIERS = ['./', 'index.html', 'app.js', 'tide-core.js', 'ports.js', 'manifest.webmanifest', 'icone-180.png', 'icone-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FICHIERS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Cache d'abord ; si le réseau répond, on rafraîchit la copie pour la fois suivante.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (copie) {
      var reseau = fetch(e.request).then(function (r) {
        if (r && r.ok) c.put(e.request, r.clone());
        return r;
      }).catch(function () { return copie; });
      return copie || reseau;
    });
  }));
});
