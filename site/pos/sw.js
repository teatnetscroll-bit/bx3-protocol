/* BEEXTREE Cassa: serve solo a rendere la cassa "installabile". Prima la rete, la copia salvata solo se manca la rete.
   I pagamenti si controllano SEMPRE sulla rete (le chiamate a /api/ e a Solana non passano da qui). */
var CACHE = 'bx3-pos-v40';
var FILES = ['/pos/', '/pos/pos.css', '/pos/pos.js', '/pos/qr.js', '/pos/manifest.webmanifest', '/icons/favicon-192.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/pos/') !== 0) return;
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return r;
  }).catch(function () { return caches.match(e.request); }));
});
