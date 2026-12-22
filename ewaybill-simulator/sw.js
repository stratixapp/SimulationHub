/* e-Way Bill Simulator service worker. Cache prefix "ewb-" so it never touches another simulator's cache. */
var CACHE = "ewb-sim-v2";
var FILES = ["./", "index.html", "login.html", "register.html", "app.html", "css/ewb.css", "css/ewb-public.css", "js/ewb-rules.js", "js/ewb-core.js", "js/ewb-qr.js", "js/ewb-app.js", "js/ewb-ops.js", "js/ewb-pdf.js", "../shared/vendor/jspdf.umd.min.js"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(FILES.map(function (f) { return c.add(f).catch(function () { }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf("ewb-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); return r; }).catch(function () { return caches.match(e.request); }));
});
