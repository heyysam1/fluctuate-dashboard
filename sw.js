// Fluctuate Dashboard service worker. Offline app-shell cache with a
// safe update flow:
//
//   * Bump CACHE_VERSION on every deploy that changes shell files.
//   * A new worker installs and WAITS. It does not force-activate, so a user
//     mid-order never gets swapped to a half-new UI. The page shows an
//     "update available" prompt and posts { type: "SKIP_WAITING" } when the
//     user accepts; only then does the new worker take over.
//   * Old fluctuate-* caches are deleted on activate (other apps' caches
//     on the same origin are left alone).
//
// Caching rules:
//   * Navigations: network-first; only the root/index document (never a
//     redirect target or another page) is stored as the offline shell.
//     Storing it is best-effort: a cache.put failure never discards the
//     fresh response.
//   * Same-origin static GETs (allowlisted extensions only):
//     stale-while-revalidate. The runtime cache (the revalidated copy)
//     wins over the precached shell copy, and revalidation also refreshes
//     the shell entry, so a shell asset is never pinned to its
//     install-time version for the life of this worker.
//   * NEVER cached: non-GET, /api/* (webhooks/functions), cross-origin
//     requests (Supabase REST/Auth, Telegram), requests carrying an
//     Authorization header, and responses marked no-store/private or
//     setting cookies — live/private data always comes from network.

const CACHE_VERSION = "v13";
const SHELL_CACHE = `fluctuate-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `fluctuate-runtime-${CACHE_VERSION}`;

// App shell. Paths are relative to the service worker scope (app root).
// Keep this list in sync with index.html assets when files are added.
// CRITICAL files must precache or the install fails (a half-shell that
// cannot boot offline is worse than no worker); optional files are
// best-effort.
const CRITICAL_SHELL = [
  "./index.html",
  "./css/tailwind.css",
  "./css/app.css",
  "./js/screens.js",
  "./js/en-dict.js",
  "./js/app.js",
  "./js/data.js",
  "./js/i18n.js",
  "./js/supabase-auth.js",
  "./js/pwa-register.js",
];
const OPTIONAL_SHELL = [
  "./",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/img/fs-logo.png",
  "./assets/fonts/hind-siliguri-400.ttf",
  "./assets/fonts/hind-siliguri-500.ttf",
  "./assets/fonts/hind-siliguri-600.ttf",
  "./assets/fonts/hind-siliguri-700.ttf",
  "./assets/fonts/material-symbols.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await cache.addAll(CRITICAL_SHELL); // failure fails the install
      await Promise.allSettled(OPTIONAL_SHELL.map((url) => cache.add(url)));
    })
    // Deliberately NO self.skipWaiting() here: safe update, see header.
  );
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "SKIP_WAITING") return;
  // Only pages inside this worker's own scope may trigger activation.
  const sourceUrl = event.source && event.source.url;
  if (!sourceUrl || !sourceUrl.startsWith(self.registration.scope)) return;
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("fluctuate-")
            && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

const STATIC_EXT_RE = /\.(?:css|js|png|jpe?g|gif|svg|webp|ico|ttf|woff2?|webmanifest)$/i;

function cacheable(request, res) {
  if (!res || !res.ok || res.redirected) return false;
  if (request.headers.get("authorization")) return false;
  const cc = (res.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  if (res.headers.get("set-cookie")) return false;
  return true;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.headers.get("authorization")) return; // never cache authed GETs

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
          // Only the root/index document becomes the offline shell, and
          // never a redirected or error response.
          const isShellDoc = url.pathname === scopePath
            || url.pathname === scopePath + "index.html";
          if (isShellDoc && cacheable(request, fresh)) {
            // Best-effort only: a quota/put failure must never throw
            // into the catch below and replace the fresh page with the
            // stale shell (or an error).
            try {
              const cache = await caches.open(SHELL_CACHE);
              await cache.put("./index.html", fresh.clone());
            } catch { /* keep serving the fresh response */ }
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

  // Static assets only (allowlist): serve cache immediately, refresh in
  // the background. Anything else same-origin goes to the network.
  if (!STATIC_EXT_RE.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      const [shell, runtime] = await Promise.all([
        caches.open(SHELL_CACHE),
        caches.open(RUNTIME_CACHE),
      ]);
      // Runtime first: it holds the revalidated copy. Checking the
      // precached shell first would pin shell assets to their
      // install-time bytes forever, since revalidation only ever
      // wrote to runtime. (A new worker version deletes both old
      // caches, so runtime can never be older than the shell.)
      const runtimeHit = await runtime.match(request);
      const shellHit = runtimeHit ? null : await shell.match(request);
      const cached = runtimeHit || shellHit;
      const network = fetch(request)
        .then(async (res) => {
          if (cacheable(request, res)) {
            // Refresh runtime, and the shell entry too when this asset
            // is part of the shell, so neither copy stays pinned.
            // Best-effort: put failures never discard the response.
            const puts = [runtime.put(request, res.clone())];
            try {
              if (shellHit || await shell.match(request)) {
                puts.push(shell.put(request, res.clone()));
              }
            } catch { /* shell refresh is best-effort */ }
            await Promise.allSettled(puts);
          }
          return res;
        })
        .catch(() => cached);
      event.waitUntil(network.catch(() => {})); // let revalidation finish
      return cached || network;
    })()
  );
});
