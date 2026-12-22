/* =========================================================================
   DOT SIMULATOR HUB - ACTIVITY LOG (v59)
   A tiny shared logger. Every simulator page that includes this script writes one "open" line per browser tab session, and the
   Logistics and ICEGATE simulators also write "login" / "signup" lines. The Admin console (hub/settings.html) reads this log together with the
   ERP's own sign-in history to show who used which simulator and when.
   Stored in this browser only: hub_activity_log_v1 (newest 1500 lines). Nothing is sent anywhere.
   API: HubActivity.log(event, userId, name, note, appId)
   ========================================================================= */
(function (g) {
  "use strict";
  var KEY = "hub_activity_log_v1", MAX = 1500;
  var APPS = [["logistics-simulator", "logistics"], ["supplychain-tcos", "tcos-sc"], ["tcos", "tcos"], ["gst-simulator", "gst"], ["hr-payroll", "hr"],
              ["full-erp-simulator", "erp"], ["emirates-tax-portal", "uae"], ["cadence-supply-chain", "cadence"], ["construction-simulator", "construction"], ["ewaybill-simulator", "ewb"]];
  function appId() {
    var p = (g.location && g.location.pathname) || "";
    for (var i = 0; i < APPS.length; i++) if (p.indexOf("/" + APPS[i][0] + "/") >= 0) return APPS[i][1];
    return p.indexOf("settings.html") >= 0 ? "hub-admin" : "hub";
  }
  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function log(ev, who, name, note, app) {
    try {
      var a = read();
      a.push({ t: new Date().toISOString(), app: app || appId(), ev: ev, who: who || "", name: name || "", note: note || "" });
      if (a.length > MAX) a.splice(0, a.length - MAX);
      localStorage.setItem(KEY, JSON.stringify(a));
    } catch (e) { /* storage full or blocked: never disturb the simulator */ }
  }
  function j(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  /* best effort: who is signed in to this simulator right now (each simulator keeps its session differently) */
  function who() {
    try {
      var id = appId(), r;
      if (id === "logistics") { var sid = localStorage.getItem("skelora_session_v1"), us = j("skelora_users_v1") || []; for (var i = 0; i < us.length; i++) if (us[i].id === sid) return { who: us[i].email, name: us[i].name }; }
      else if (id === "tcos" || id === "tcos-sc") { r = j(id === "tcos" ? "icegate_training_session_v1" : "icegate_training_session_supplychain_v1"); if (r && r.userId) return { who: r.userId, name: "" }; }
      else if (id === "gst") { var g1 = localStorage.getItem("gstActiveStudentId"); if (g1) return { who: g1, name: "" }; }
      else if (id === "uae") { r = j("vatsim_global_active"); if (r) return { who: String(r), name: "" }; }
      else if (id === "erp") { r = j("erp_active_session"); if (r && (r.username || r.user)) return { who: r.username || r.user, name: r.fullName || "" }; }
      else if (id === "hr") { r = j("skelora_session"); if (r && (r.username || r.userId || r.email)) return { who: r.username || r.userId || r.email, name: r.name || "" }; }
    } catch (e) { /* ignore */ }
    return { who: "", name: "" };
  }
  g.HubActivity = { log: log, read: read, appId: appId, who: who, KEY: KEY };
  try {
    var flag = "hub_opened_" + appId();
    if (appId() !== "hub-admin" && !sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, "1"); var w = who(); log("open", w.who, w.name); }
  } catch (e) { /* ignore */ }
})(window);
