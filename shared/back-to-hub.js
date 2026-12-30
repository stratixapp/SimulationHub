/* =========================================================================
   DOT SIMULATOR HUB - "BACK TO HUB" BUTTON (v61)
   One small floating button that takes the student back to the Simulator Hub.
   It is meant for each simulator's OPENING screen only (intro / sign-in / setup),
   so a page that is also the app itself says when the button should show.

   Add to a page:
     <script src="../shared/back-to-hub.js" data-show-when="#authShell" data-pos="bl" defer></script>

   Options (all optional, read from the script tag):
     data-show-when  CSS selector. The button is visible only while an element matching it is
                     on screen (e.g. the sign-in card). Leave it out to show on every view of the page.
     data-pos        bl (default) | br | tl | tr  - which corner
     data-href       where the button goes (default ../index.html = the hub)
     data-label      button text (default "Back to Hub")
   Nothing here touches any simulator's own data, storage or buttons.
   ========================================================================= */
(function () {
  "use strict";
  if (window.__dotBackToHub) return;
  window.__dotBackToHub = true;

  var tag = document.currentScript || document.querySelector('script[src*="back-to-hub.js"]');
  var cfg = {
    when: tag && tag.getAttribute("data-show-when") || "",
    pos: (tag && tag.getAttribute("data-pos")) || "bl",
    href: (tag && tag.getAttribute("data-href")) || "../index.html",
    label: (tag && tag.getAttribute("data-label")) || "Back to Hub"
  };

  function isShown(el) {
    if (!el) return false;
    var r = el.getClientRects();
    if (!r.length || r[0].width === 0 || r[0].height === 0) return false;
    var cs = window.getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }
  function wanted() {
    if (!cfg.when) return true;
    var list;
    try { list = document.querySelectorAll(cfg.when); } catch (e) { return true; }
    for (var i = 0; i < list.length; i++) if (isShown(list[i])) return true;
    return false;
  }

  var a = null;
  function build() {
    var css = document.createElement("style");
    css.textContent =
      ".dot-back-hub{position:fixed;z-index:2147483000;display:inline-flex;align-items:center;gap:7px;" +
      "padding:9px 15px 9px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.28);" +
      "background:rgba(11,42,74,.92);color:#fff;font:600 13px/1 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;" +
      "letter-spacing:.2px;text-decoration:none;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.28);" +
      "-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:transform .15s,background .15s,opacity .2s}" +
      ".dot-back-hub:hover{background:#0b2a4a;transform:translateY(-1px)}" +
      ".dot-back-hub:focus-visible{outline:3px solid #f5b942;outline-offset:2px}" +
      ".dot-back-hub svg{width:15px;height:15px;flex:none}" +
      ".dot-back-hub[hidden]{display:none}" +
      ".dot-back-hub.bl{left:max(16px,env(safe-area-inset-left));bottom:max(16px,env(safe-area-inset-bottom))}" +
      ".dot-back-hub.br{right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom))}" +
      ".dot-back-hub.tl{left:max(16px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top))}" +
      ".dot-back-hub.tr{right:max(16px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top))}" +
      "@media (max-width:520px){.dot-back-hub{padding:8px 12px 8px 10px;font-size:12px}}" +
      "@media print{.dot-back-hub{display:none!important}}";
    document.head.appendChild(css);
    a = document.createElement("a");
    a.className = "dot-back-hub " + (/^(bl|br|tl|tr)$/.test(cfg.pos) ? cfg.pos : "bl");
    a.href = cfg.href;
    a.setAttribute("aria-label", cfg.label);
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg><span></span>';
    a.lastChild.textContent = cfg.label;
    a.hidden = true;
    document.body.appendChild(a);
  }

  var queued = false;
  function refresh() {
    queued = false;
    if (!a) return;
    /* Write only when the value really changes. Re-writing "hidden" is itself a DOM mutation, which woke the observer
       below again and again (every frame) while the button was hidden - the cause of the lag inside ICEGATE. */
    var hide = !wanted();
    if (a.hidden !== hide) a.hidden = hide;
  }
  function queue() { if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(refresh); } }

  function start() {
    if (!document.body) return;
    build();
    refresh();
    try { new MutationObserver(queue).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "style"] }); } catch (e) { /* ignore */ }
    window.addEventListener("hashchange", queue);
    window.addEventListener("resize", queue);
    setInterval(refresh, 800);   /* safety net for screens switched in ways the observer cannot see */
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
