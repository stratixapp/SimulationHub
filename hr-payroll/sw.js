// Dot Ecosystem service worker — caches the whole app shell so it keeps working
// fully offline once installed (the app itself only ever reads/writes
// LocalStorage, so there is no live data to go stale by caching this).
//
// Bump CACHE_NAME (e.g. 'dot-hr-v53') whenever you ship changes to
// index.html / script.js / style.css / vendor files, so returning users
// get the new version instead of a stale cached copy.
const CACHE_NAME = 'dot-hr-v53';

const PRECACHE_URLS = [
  './',
  './index.html',
  './script.js',
  './style.css',
  './assets/css/design-system.css',
  './assets/js/ui-kit.js',
  './assets/js/overview-metrics.js',
  './assets/js/shell.js',
  './assets/js/gcc-shell.js',
  './assets/css/gcc-theme.css',
  './assets/fonts/inter-latin-wght-normal.woff2',
  './assets/fonts/inter-latin-ext-wght-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-400-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-500-normal.woff2',
  './assets/fonts/ibm-plex-mono-latin-600-normal.woff2',
  './org/org-engine.js',
  './org/emp-engine.js',
  './org/org-ui.js',
  './org/company-setup.js',
  './labour/labour-lab.js',
  './hradv/hr-advanced.js',
  './hradv/hr-advanced-ui.js',
  './org/people-ui.js',
  './hr/wf-engine.js',
  './hr/wf-ui.js',
  './hr/rec-engine.js',
  './hr/rec-ui.js',
  './hr/perf-engine.js',
  './hr/svc-engine.js',
  './hr/perf-ui.js',
  './hr/ess-ui.js',
  './uae/uae-rules.js',
  './uae/uae-wps-timing.js',
  './progress/progress.js',
  './progress/progress-ui.js',
  './india/in-rules.js',
  './india/in-engine.js',
  './india/in-ecr.js',
  './uae/uae-engine.js',
  './uae/uae-hours.js',
  './uae/uae-pension.js',
  './uae/uae-model.js',
  './uae/uae-payroll.js',
  './uae/uae-leave.js',
  './uae/uae-termination.js',
  './uae/uae-wps.js',
  './uae/uae-payslip.js',
  './uae/uae-run.js',
  './acc/acc-engine.js',
  './acc/acc-tally.js',
  './acc/acc-ui.js',
  './acc/excel-lab.js',
  './uae/uae-ui.js',
  './manifest.json',
  './assets/js/vendor/html2canvas.min.js',
  './assets/js/vendor/jspdf.umd.min.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (/^skelora-hr-/.test(k) || /^dot-hr-/.test(k) || k === 'skelora-v4') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.ok && event.request.url.startsWith(self.location.origin)) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      // Cache-first for anything already stored (fast + works offline);
      // otherwise fall through to the network fetch above.
      return cached || network;
    })
  );
});
