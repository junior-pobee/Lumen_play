const CACHE_NAME = "lumen-play-shell-v26";
const AVATAR_CACHE = "lumen-play-chat-avatars-v1";
const APP_ROOT = "/Lumen_play/";
const SUPABASE_ORIGIN = "https://rzscnbieokanffsivacd.supabase.co";
const AVATAR_LIMIT = 80;
const AVATAR_BUDGET = 20 * 1024 * 1024;

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function trimAvatars(cache) {
  const keys = await cache.keys();
  let total = 0;
  const entries = [];
  for (const request of keys) {
    const response = await cache.match(request);
    const size = response ? (await response.clone().blob()).size : 0;
    entries.push({ request, size });
    total += size;
  }
  while (entries.length > AVATAR_LIMIT || total > AVATAR_BUDGET) {
    const oldest = entries.shift();
    if (!oldest) break;
    await cache.delete(oldest.request);
    total -= oldest.size;
  }
}

self.addEventListener("install", event => {
  event.waitUntil(
    fetch(APP_ROOT, { cache: "reload" })
      .then(response => {
        if (!response.ok) throw new Error("App shell update failed");
        return caches.open(CACHE_NAME).then(cache => cache.put(APP_ROOT, response));
      })
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.open(AVATAR_CACHE)
      .then(async avatarCache => {
        try {
          const oldMediaCache = await caches.open("lumen-play-media-v1");
          const oldRequests = await oldMediaCache.keys();
          for (const request of oldRequests) {
            const url = new URL(request.url);
            if (url.origin === SUPABASE_ORIGIN && url.pathname.startsWith("/storage/v1/object/public/creator-avatars/")) {
              const response = await oldMediaCache.match(request);
              if (response) await avatarCache.put(request, response);
            }
          }
        } catch {
          await Promise.resolve();
        }
        await trimAvatars(avatarCache);
      })
      .then(() => caches.keys())
      .then(keys => Promise.all(keys.filter(key => key.startsWith("lumen-play-") && key !== CACHE_NAME && key !== AVATAR_CACHE).map(key => caches.delete(key))))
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
  const isChatAvatar = url.origin === SUPABASE_ORIGIN && url.pathname.startsWith("/storage/v1/object/public/creator-avatars/") && url.searchParams.get("lumen_chat_avatar") === "1";
  if (isChatAvatar && request.destination === "image") {
    event.respondWith((async () => {
      const cache = await caches.open(AVATAR_CACHE);
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) {
          const size = (await response.clone().blob()).size;
          if (!size || size <= 1024 * 1024) {
            await cache.put(request, response.clone());
            await trimAvatars(cache);
          }
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        return cached || Response.error();
      }
    })());
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith(APP_ROOT) && (request.destination === "script" || request.destination === "style" || request.destination === "font" || /\.(?:js|css|woff2?)$/i.test(url.pathname))) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || Response.error();
      }
    })());
  }
});
