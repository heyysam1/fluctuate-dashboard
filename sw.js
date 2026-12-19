// Fluctuate Dashboard service worker (Chunk 4 staging — wire via index.html,
// see pwa/README.md). Offline app-shell cache with a safe update flow:
//
//   * Bump CACHE_VERSION on every deploy that changes shell files.
//   * A new worker installs and WAITS. It does not force-activate, so a user
//     mid-order never gets swapped to a half-new UI. The page shows an
//     "update available" prompt and posts { type: "SKIP_WAITING" } when the
//     user accepts; only then does the new worker take over.
//   * Old caches are deleted on activate.
//
// Caching rules:
//   * Navigations: network-first, fall back to cached index.html (offline).
//   * Same-origin static GETs (css/js/fonts/icons): stale-while-revalidate.
//   * NEVER cached: non-GET, /api/* (webhooks/functions), and any cross-origin
//     request (Supabase REST/Auth, Telegram) — live data always from network.

const CACHE_VERSION = "v3";
const SHELL_CACHE = `fluctuate-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `fluctuate-runtime-${CACHE_VERSION}`;

// App shell. Paths are relative to the service worker scope (app root).
// Keep this list in sync with index.html assets when files are added.
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./js/app.js",
  "./js/data.js",
  "./js/i18n.js",
  "./js/pwa-register.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/img/fs-logo.png",
  "./assets/fonts/hind-siliguri-400.ttf",
  "./assets/fonts/hind-siliguri-500.ttf",
  "./assets/fonts/hind-siliguri-600.ttf",
  "./assets/fonts/hind-siliguri-700.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      // addAll is all-or-nothing; cache individually so one missing optional
      // file cannot break the whole install.
      Promise.allSettled(APP_SHELL.map((url) => cache.add(url)))
    )
    // Deliberately NO self.skipWaiting() here: safe update, see header.
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase etc.: network only
  // Pages Functions: network only. Scope-relative so subpath deploys work.
  const scopePath = new URL(self.registration.scope).pathname;
  if (url.pathname.startsWith(scopePath + "api/")) return;

  // Page navigations: fresh HTML when online, cached shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) { // never cache an error page as the app shell
            const cache = await caches.open(SHELL_CACHE);
            cache.put("./index.html", fresh.clone());
          }
          return fresh;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match("./index.html")) || Response.error();
        }
      })()
    );
    return;
  }

  // Static assets: serve cache immediately, refresh in the background.
  event.respondWith(
    (async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })()
  );
});
