const CACHE_NAME = 'lanraragi-modern-v10';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/components.css',
  './css/drawer.css',
  './css/grid.css',
  './css/views.css',
  './css/reader.css',
  './css/reader-sheets.css',
  './css/search.css',
  './css/sidebar.css',
  './css/desktop.css',
  './css/folders.css',
  './css/filters.css',
  './css/collections.css',
  './js/api.js',
  './js/router.js',
  './js/saved-sync.js',
  './js/collections.js',
  './js/history.js',
  './js/random.js',
  './js/search.js',
  './js/taxonomy.js',
  './js/artists.js',
  './js/drawer.js',
  './js/reader.js',
  './js/reader-ui.js',
  './js/library.js',
  './js/folders.js',
  './js/filters.js',
  './js/app.js',
  './js/desktop.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for dynamic API requests
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }

  // Stale-while-revalidate for static shell assets
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
        }).catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request);
    })
  );
});
