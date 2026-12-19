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
//   * Precached shell assets are served ONLY from the versioned shell
//     cache (round-3): revalidating them individually mixed old/new
//     file versions mid-deploy (version skew). A new deploy ships a
//     new CACHE_VERSION and the whole shell swaps atomically on the
//     user's accepted update.
//   * Other same-origin static GETs (allowlisted extensions only):
//     stale-while-revalidate into a bounded runtime cache.
//   * NEVER cached: non-GET, /api/* (webhooks/functions), cross-origin
//     requests (Supabase REST/Auth, Telegram), requests carrying an
//     Authorization header, and responses marked no-store/private or
//     setting cookies — live/private data always comes from network.

const CACHE_VERSION = "v21";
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
  "./js/app.js",
  "./js/data.js",
  "./js/i18n.js",
  "./js/supabase-auth.js",
  "./js/pwa-register.js",
];
const OPTIONAL_SHELL = [
  "./",
  "./manifest.webmanifest",
  "./js/en-dict.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/img/fs-logo.png",
  "./assets/fonts/hind-siliguri-400.ttf",
  "./assets/fonts/hind-siliguri-500.ttf",
  "./assets/fonts/hind-siliguri-600.ttf",
  "./assets/fonts/hind-siliguri-700.ttf",
  "./assets/fonts/material-symbols.woff2",
  "./assets/img/products/leather-wallet.jpg",
  "./assets/img/products/runner-sneakers.jpg",
  "./assets/img/products/silk-hijab.jpg",
  "./assets/img/products/wireless-earbuds.jpg",
  "./assets/img/stitch/32bf5973513e.jpg",
  "./assets/img/products/minimal-watch.jpg",
  "./assets/img/products/jamdani-saree.jpg",
  "./assets/img/stitch/56bc1261f316.jpg",
];

// Precache content-type guard: a misconfigured host returning
// index.html (200, text/html) for a .js/.css URL must not poison the
// shell cache with HTML where code is expected.
const EXPECTED_TYPE = [
  [/\.html$|^\.\/$/, /text\/html/],
  [/\.css$/, /text\/css/],
  [/\.js$/, /(?:text|application)\/javascript/],
  [/\.webmanifest$/, /(?:application\/manifest\+json|application\/json)/],
  [/\.png$/, /image\/png/],
  [/\.jpe?g$/, /image\/jpe?g/],
  [/\.ttf$/, /font\/(?:ttf|sfnt)|application\/(?:x-font-ttf|octet-stream)/],
  [/\.woff2$/, /font\/woff2|application\/(?:font-woff2|octet-stream)/],
];
function typeOk(url, res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!ct) return false;
  for (const [re, ok] of EXPECTED_TYPE) if (re.test(url)) return ok.test(ct);
  return true;
}
async function precacheOne(cache, url) {
  const res = await fetch(url, { cache: "reload" });
  if (!res.ok || res.redirected || !typeOk(url, res)) {
    throw new Error("precache rejected: " + url);
  }
  await cache.put(url, res);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      // Critical failure fails the install (no half-shell offline).
      await Promise.all(CRITICAL_SHELL.map((url) => precacheOne(cache, url)));
      await Promise.allSettled(OPTIONAL_SHELL.map((url) => precacheOne(cache, url)));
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

const RUNTIME_MAX_ENTRIES = 80;
async function trimRuntime(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - RUNTIME_MAX_ENTRIES; i++) {
    await cache.delete(keys[i]); // oldest first (insertion order)
  }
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
        const shellFallback = async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match("./index.html")) || Response.error();
        };
        try {
          // Navigation timeout: a hung network must not hang the app
          // open; fall back to the cached shell after 4s.
          const fresh = await fetch(request, {
            signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined,
          });
          // A 5xx / non-HTML navigation response is an error page, not
          // the app: serve the shell instead when we have one.
          const ct = (fresh.headers.get("content-type") || "").toLowerCase();
          if (!fresh.ok || (ct && !ct.includes("text/html"))) {
            const shell = await shellFallback();
            if (shell && shell.ok) return shell;
            return fresh;
          }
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
          return shellFallback();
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
      // Shell assets: versioned shell cache only, no per-file
      // revalidation (version-skew guard, see header). Updates arrive
      // as a whole new worker + shell version.
      const shellHit = await shell.match(request);
      if (shellHit) return shellHit;
      const cached = await runtime.match(request);
      const network = fetch(request)
        .then(async (res) => {
          if (cacheable(request, res)
              && typeOk(url.pathname, res)) {
            try {
              await runtime.put(request, res.clone());
              await trimRuntime(runtime);
            } catch { /* best-effort: never discard the response */ }
          }
          return res;
        })
        .catch(() => cached);
      event.waitUntil(network.catch(() => {})); // let revalidation finish
      return cached || network;
    })()
  );
});
