const CACHE_NAME = "brittutor-pwa-v25";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./avatar-eloise.jpg",
  "./avatar-arthur.jpg",
  "./avatar-carmen.jpg",
  "./avatar-ignacio.jpg",
  "./avatar-sofie.jpg",
  "./avatar-renault.jpg",
  "./logo-mark-192.png",
  "./wt-icon-192-v2.png",
  "./wt-icon-512-v2.png",
  "./wt-maskable-512-v2.png",
  "./wt-apple-180-v2.png",
  "./pwa-192x192.png",
  "./pwa-512x512.png",
  "./pwa-maskable-512x512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(APP_SHELL.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never intercept Gemini / Google API calls
  if (url.hostname === "generativelanguage.googleapis.com") return;

  // Stale-while-revalidate for HTML navigations so the big launch logo appears instantaneously with zero network wait (new SW versions still update immediately on activate)
  if (req.mode === "navigate" || req.destination === "document" || url.pathname.endsWith("manifest.webmanifest")) {
    const cacheKey = url.pathname.endsWith("manifest.webmanifest") ? "./manifest.webmanifest" : "./index.html";
    event.respondWith(
      caches.match(cacheKey).then((cached) => {
        const networkPromise = fetch(req, { cache: "no-cache" })
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // Same-origin static assets & CDN fonts/styles: stale-while-revalidate
  const isSameOrigin = url.origin === self.location.origin;
  const isAllowedCdn =
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com" ||
    url.hostname === "cdn.tailwindcss.com";

  if (isSameOrigin || isAllowedCdn) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === "opaque")) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification && event.notification.data ? event.notification.data : {};
  const chatId = typeof data.chatId === "string" ? data.chatId : "";
  const targetUrl = chatId
    ? new URL(`./?openChat=${encodeURIComponent(chatId)}`, self.registration.scope).href
    : new URL("./", self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus().then((focused) => {
            try {
              (focused || client).postMessage({ type: "OPEN_CHAT", chatId });
            } catch (_) {}
            return focused || client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
