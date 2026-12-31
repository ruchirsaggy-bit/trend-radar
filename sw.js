"use strict";
/* The app opens instantly from the phone. Numbers come from the network, or the last saved copy when offline. */
const CACHE = "trend-radar-2";
const SHELL = ["./", "app.css", "app.js", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("trend-radar-") && k !== CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function refresh(request, cache) {
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = refresh(e.request, cache);
    if (url.pathname.endsWith("/data.json")) return fresh.catch(() => saved || Response.error());
    if (!saved) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return saved;
  }));
});
