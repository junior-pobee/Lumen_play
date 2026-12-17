const CACHE_NAME = "lumen-play-shell-v24";
const APP_ROOT = "/Lumen_play/";
const BLOCKED_PATHS = ["/rest/v1/", "/auth/v1/", "/storage/v1/", "/functions/v1/"];

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("install", event => {
  event.waitUntil(
    fetch(APP_ROOT, { cache: "no-store" })
      .then(response => {
        if (!response.ok) throw new Error("App shell update failed");
        return caches.open(CACHE_NAME).then(cache => cache.put(APP_ROOT, response));
      })
      
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("lumen-play-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});


self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "You have a new message." };
  }
  const title = typeof payload.title === "string" ? payload.title : "Lumen Play";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "You have a new message.",
    icon: APP_ROOT + "icons/grand-lumen-icon.svg",
    badge: APP_ROOT + "icons/grand-lumen-icon.svg",
    tag: typeof payload.tag === "string" ? payload.tag : "lumen-play-message",
    data: { url: typeof payload.url === "string" && payload.url.startsWith(APP_ROOT) ? payload.url : APP_ROOT },
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && typeof event.notification.data.url === "string" && event.notification.data.url.startsWith(APP_ROOT)
    ? event.notification.data.url
    : APP_ROOT;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin + APP_ROOT) && "focus" in client) {
          if ("navigate" in client) void client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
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
