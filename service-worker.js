const CACHE_NAME = 'invention-engine-studio-v1';
const APP_FILES = [
  './', './index.html', './styles.css', './background.css', './emblem-forge.css', './publish.css',
  './main.js', './background.js', './morph.js', './invention.js', './emblem-forge.js',
  './publish.js', './manifest.webmanifest', './app-icon.svg', './emblem-document-v1.schema.json',
  './locales/en.json', './miniapp.i18n.json',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES.map((path) => new URL(path, self.registration.scope)))));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }).catch(() => request.mode === 'navigate' ? caches.match(new URL('./index.html', self.registration.scope)) : Response.error());
  }));
});