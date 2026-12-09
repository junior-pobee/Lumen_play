const CACHE_NAME = "lumen-play-shell-v12";
const APP_ROOT = "/Lumen_play/";
const BLOCKED_PATHS = ["/rest/v1/", "/auth/v1/", "/storage/v1/", "/functions/v1/"];

self.addEventListener("install", event => {
  event.waitUntil(
    fetch(APP_ROOT, { cache: "no-store" })
      .then(response => {
        if (!response.ok) throw new Error("App shell update failed");
        return caches.open(CACHE_NAME).then(cache => cache.put(APP_ROOT, response));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("lumen-play-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BLOCKED_PATHS.some(path => url.pathname.includes(path))) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(APP_ROOT, copy));
          }
          return response;
        })
        .catch(() => caches.match(APP_ROOT))
    );
    return;
  }

  if (url.pathname.startsWith(APP_ROOT) && /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
  }
});
