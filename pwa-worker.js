'use strict';
// Only install handlers when the application opts in.
self.PWAWorker = {
  initialize({id, version, assets, strategy = 'cache-first', excludedPaths = [], offlineFallback, handleFetch}) {
    const prefix = id + ':' + self.registration.scope + ':';
    const cacheName = prefix + version;
    if (!['cache-first','network-first'].includes(strategy)) throw Error('Unknown cache strategy');
    self.addEventListener('install', event => {
      event.waitUntil(caches.open(cacheName).then(cache =>
        cache.addAll(assets.map(path => new Request(path, {cache:'reload'})))));
    });
    self.addEventListener('activate', event => {
      event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
        await self.clients.claim();
      })());
    });
    self.addEventListener('message', event => {
      if (event.data === 'activate') event.waitUntil(self.skipWaiting());
    });
    async function respond(request) {
      const lookup = () => caches.match(request, {cacheName, ignoreSearch:true});
      if (strategy === 'cache-first') {
        const cached = await lookup();
        if (cached) return cached;
      }
      try {
        return await fetch(request);
      } catch (error) {
        if (strategy === 'network-first') {
          const cached = await lookup();
          if (cached) return cached;
        }
        if (offlineFallback && request.mode === 'navigate') {
          const fallback = await caches.match(offlineFallback, {cacheName});
          if (fallback) return fallback;
        }
        throw error;
      }
    }
    self.addEventListener('fetch', event => {
      const request = event.request;
      const url = new URL(request.url);
      if (request.method !== 'GET' || url.origin !== self.location.origin ||
          excludedPaths.some(path => url.pathname.startsWith(path))) return;
      const fallback = () => respond(request);
      event.respondWith(handleFetch ? handleFetch(request, fallback, event) : fallback());
    });
  }
};
