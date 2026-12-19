/* Offline Player service worker
 * Strategy: cache-first for the app shell. Audio and playlist data live in
 * IndexedDB (handled by index.html), so they never pass through here.
 * To ship an update, bump CACHE_VERSION.
 */
const CACHE_PREFIX = 'offline-player-shell-';
const CACHE_VERSION = 'v4';
const CACHE = CACHE_PREFIX + CACHE_VERSION;

// Relative URLs resolve against sw.js, so this works from any sub-path (e.g. GitHub Pages).
const SHELL = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    // 1. Cache first
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    // 2. Navigations that miss the cache (e.g. launched with a hash/query) get the shell
    if (request.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }

    // 3. Network fallback, then remember same-origin successes
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        cache.put(request, response.clone());
      }
      return response;
    } catch (err) {
      return new Response('Offline', {
        status: 503,
        statusText: 'Offline',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
