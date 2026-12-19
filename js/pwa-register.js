/* Fluctuate Dashboard PWA registration + safe update prompt.
   Kept in an external file (not inline in index.html) so the CSP in
   _headers can keep script-src 'self' without 'unsafe-inline'.
   Declining the prompt leaves the new worker waiting, so the prompt
   reappears on the next load until the user accepts the update. */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      // First install must not reload the page: controllerchange also
      // fires when the very first worker claims the page. Only an
      // update replacing an existing controller should refresh.
      const hadController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register("sw.js");
      let prompted = false;
      const promptUpdate = () => {
        if (prompted || !reg.waiting || !navigator.serviceWorker.controller) return;
        prompted = true;
        // TODO: replace confirm() with the app's own update toast.
        if (confirm("নতুন আপডেট এসেছে। এখন রিফ্রেশ করবেন?")) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        /* Declined: do nothing. reg.waiting persists across loads, so
           promptUpdate() runs again next load and asks again. */
      };
      // A worker left waiting by a declined prompt on a previous load.
      promptUpdate();
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener("statechange", () => {
          if (sw.state === "installed") promptUpdate();
        });
      });
      let refreshed = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController && !refreshed) { refreshed = true; location.reload(); }
      });
    } catch (e) {
      /* PWA is progressive enhancement; the app works without it. */
    }
  });
}
