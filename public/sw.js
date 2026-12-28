const CACHE_NAME = "lumen-play-shell-v25";
const DATA_CACHE = "lumen-play-data-v1";
const MEDIA_CACHE = "lumen-play-media-v1";
const EXTERNAL_CACHE = "lumen-play-external-v1";
const APP_ROOT = "/Lumen_play/";
const SUPABASE_ORIGIN = "https://rzscnbieokanffsivacd.supabase.co";

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function trimCache(cache, maximum) {
  const keys = await cache.keys();
  const excess = keys.length - maximum;
  if (excess > 0) await Promise.all(keys.slice(0, excess).map(key => cache.delete(key)));
}

function getUserPartition(request) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length === 3) {
    try {
      const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const decoded = JSON.parse(atob(payload + "=".repeat((4 - payload.length % 4) % 4)));
      if (typeof decoded.sub === "string" && decoded.sub) return decoded.sub;
    } catch {
      return request.headers.get("apikey") || "anonymous";
    }
  }
  return request.headers.get("apikey") || "anonymous";
}

function partitionedCacheRequest(request) {
  const key = new URL(request.url);
  key.searchParams.set("__lumen_user", getUserPartition(request));
  return new Request(key.toString(), { method: "GET" });
}

async function networkFirst(request, cacheName, cacheRequest, maximum, acceptOpaque = false) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok || (acceptOpaque && response.type === "opaque")) {
      try {
        await cache.put(cacheRequest || request, response.clone());
        await trimCache(cache, maximum);
      } catch {
        return response;
      }
    }
    return response;
  } catch {
    const cached = await cache.match(cacheRequest || request);
    if (cached) return cached;
    throw new Error("Connect to the internet to load this content.");
  }
}

self.addEventListener("install", event => {
  event.waitUntil(
    fetch(APP_ROOT, { cache: "reload" })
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
      .then(keys => Promise.all(keys.filter(key => key.startsWith("lumen-play-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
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
  if (request.mode === "navigate" && url.origin === self.location.origin && url.pathname.startsWith(APP_ROOT)) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then(async response => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(APP_ROOT, response.clone());
          }
          return response;
        })
        .catch(async () => (await caches.match(APP_ROOT)) || Response.error())
    );
    return;
  }
  if (url.origin === SUPABASE_ORIGIN && url.pathname.startsWith("/rest/v1/")) {
    event.respondWith(networkFirst(request, DATA_CACHE, partitionedCacheRequest(request), 300));
    return;
  }
  if (request.destination === "image") {
    event.respondWith(networkFirst(request, MEDIA_CACHE, request, 400, true));
    return;
  }
  if (request.destination === "font" || request.destination === "style") {
    event.respondWith(networkFirst(request, EXTERNAL_CACHE, request, 80, true));
    return;
  }
  const isYouTubeData = url.hostname === "www.googleapis.com" && url.pathname.startsWith("/youtube/v3/");
  const isRadioDirectory = url.hostname.endsWith("radio-browser.info") && url.pathname.startsWith("/json/");
  if (isYouTubeData || isRadioDirectory) {
    event.respondWith(networkFirst(request, EXTERNAL_CACHE, request, 120));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith(APP_ROOT) && /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request, CACHE_NAME, request, 180, true));
  }
});
