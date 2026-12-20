const cachePrefix = "audioedithor-shell-";
const version = "__CACHE_VERSION__";
const cacheName = cachePrefix + version;
const shell = ["__APP_SHELL__"];
const staticUrls = new Set(shell.map(file => new URL(file, self.registration.scope).href));
const home = new URL("./", self.registration.scope).href;
const index = new URL("./index.html", self.registration.scope).href;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell.map(file =>
    new Request(new URL(file, self.registration.scope), { cache: "reload" }),
  ))));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  const isHome = request.mode === "navigate" && (url.href === home || url.href === index);
  if (!isHome && !staticUrls.has(request.url)) return;
  const key = isHome ? home : request.url;
  event.respondWith(caches.open(cacheName).then(async cache => await cache.match(key) ?? fetch(request)));
});
