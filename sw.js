const CACHE_NAME = "brittutor-pwa-v19";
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

  // Network-first for HTML navigations and manifest.webmanifest so GitHub Pages updates & PWA icons appear immediately
  if (req.mode === "navigate" || req.destination === "document" || url.pathname.endsWith("manifest.webmanifest")) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            const cacheKey = url.pathname.endsWith("manifest.webmanifest") ? "./manifest.webmanifest" : "./index.html";
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html") || caches.match("./")))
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
