// Offline support: app shell is cache-first (refreshed in the background),
// data/*.json is network-first so scores are always as fresh as possible.
const VERSION = 'cxi-v1';
const SHELL = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/config.js', 'js/data.js', 'js/game.js', 'js/gameweeks.js', 'js/leagues.js', 'js/scoring.js', 'js/state.js', 'js/ui.js',
  'js/store/local.js', 'js/store/firebase.js',
  'js/views/auth.js', 'js/views/common.js', 'js/views/create.js', 'js/views/draft.js', 'js/views/home.js', 'js/views/league.js',
  'js/views/market.js', 'js/views/matches.js', 'js/views/players.js', 'js/views/profile.js', 'js/views/team.js',
  'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/data/')) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
