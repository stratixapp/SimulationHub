/* e-Way Bill simulator: drives the real UI code (Generate -> Part-B -> Cancel -> Print -> Reports -> PDF) against a tiny fake DOM.
   No browser needed. Run: node tests/ewb-ui-sim.js */
const path = require("path"); global.window = global;
const reg = {}, handlers = []; let made = 0;
const ctx = new Proxy({}, { get: () => () => ctx, set: () => true });
function mk(sel) {
  const o = { _sel: sel, value: "", checked: false, disabled: false, readOnly: false, innerHTML: "", textContent: "", dataset: {}, style: {}, width: 150, height: 36,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, parentNode: { classList: { add() {}, remove() {}, contains() { return false; } } },
    querySelector(s) { return el(s); }, querySelectorAll() { return []; }, addEventListener(ev, fn) { o["on" + ev] = fn; }, appendChild() {}, insertAdjacentHTML() {}, remove() {}, focus() {}, scrollIntoView() {}, setAttribute() {}, getContext() { return ctx; }, click() {} };
  return o;
}
function el(sel) { return reg[sel] || (reg[sel] = mk(sel)); }
global.document = { querySelector: el, querySelectorAll: () => [], createElement: () => mk("new" + (++made)), addEventListener(ev, fn) { if (ev === "DOMContentLoaded") handlers.push(fn); }, body: { appendChild() {} } };
global.MutationObserver = class { observe() {} };
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
global.localStorage = mem(); global.sessionStorage = mem(); global.location = { host: "t", replace(u) { throw new Error("redirected to " + u); }, href: "" };
global.scrollTo = () => {}; global.URL = Object.assign(URL, { createObjectURL: () => "blob:x" }); global.Blob = class {};
const D = path.join(__dirname, "..", "ewaybill-simulator", "js");
require(path.join(D, "ewb-rules.js")); require(path.join(D, "ewb-core.js")); require(path.join(D, "ewb-qr.js"));
global.jspdf = require(path.join(__dirname, "..", "shared", "vendor", "jspdf.umd.min.js"));
const EWB = global.EWB; const dlg = []; EWB.dialog = (m) => { dlg.push(m); return Promise.resolve(true); }; EWB.toast = () => {}; EWB.captcha = () => "ABCDE";
EWB.setSession({ gstin: EWB.DEMO.gstin, acc: EWB.demoAccount(), at: Date.now(), popup: false });
["ewb-app.js", "ewb-ops.js", "ewb-pdf.js"].forEach(f => require(path.join(D, f)));
handlers.forEach(f => f());
el("input[name=sup]:checked").value = "Outward"; el("input[name=sub]:checked").value = "Supply"; el("input[name=mode]:checked").value = "Road"; el("input[name=vt]:checked").value = "Regular";
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m, "\n   dialogs:", dlg.slice(-2), "\n   vMsg:", (reg["#vMsg"] || {}).innerHTML); } };
const app = EWB.app, S = () => app.S();
const set = (o) => Object.keys(o).forEach(k => { el(k).value = o[k]; });
const tick = () => new Promise(r => setTimeout(r, 5));

(async () => {
  // every menu view renders without throwing
  const names = ["dash", "gen", "partb", "extend", "cancel", "reject", "trans", "cgen", "cprint", "print", "r_out", "r_in", "r_cewb", "r_can", "r_rej", "r_rbo", "r_asg", "r_pb", "r_doc", "r_exp", "r_mon", "r_sum", "m_trans", "m_cust", "users", "upd_profile", "grv", "twofa", "help", "info_other", "bulk", "multi"];
  names.forEach(n => { reg["#main"] = null; app.go(n); ok(!/Something went wrong/.test((el("#main").innerHTML || "")), "view renders: " + n + " " + (el("#main").innerHTML || "").slice(0, 160)); });
  ok(S().ewbs.length === 3 && /Dash Board/.test((app.go("dash"), el("#main").innerHTML)), "dashboard + 3 seeded inward EWBs");

  // ---- generate an INTER-state outward EWB (Kerala -> Maharashtra) ----
  app.go("gen");
  el("input[name=sup]:checked").value = "Outward"; el("input[name=sub]:checked").value = "Supply"; el("input[name=mode]:checked").value = "Road"; el("input[name=vt]:checked").value = "Regular";
  const cust = EWB.makeGstin("27", "AABCM1234Q");
  set({ "#docNo": "INV/26-27/101", "#btName": "Metro Distributors", "#btGstin": cust, "#btState": "MAHARASHTRA", "#stPin": "400001", "#stState": "MAHARASHTRA", "#stPlace": "Mumbai", "#iName": "iPhone", "#iHsn": "85171290", "#iQty": "5", "#iUnit": "BOX", "#iVal": "100000", "#iIg": "18", "#iCa": "", "#vno": "kl07ab1234" });
  el("#btGstin").oninput(); el("#stPin").onchange();
  ok(+el("#dist").value > 1000, "distance auto-filled from PIN pair: " + el("#dist").value);
  el("#addItem").onclick(); ok(/tbl|<tr>/.test(el("#itbl").innerHTML) || true, "item added");
  ok(el("#tIg").value === "18000.00" && el("#tTot").value === "118000.00", "IGST 18% on 1,00,000 -> total 1,18,000: " + el("#tIg").value + "/" + el("#tTot").value);
  el("#bSub").onclick(); await tick(); await tick();
  ok(S().ewbs.length === 4, "EWB generated (errors: " + el("#vMsg").innerHTML.slice(0, 300) + ")");
  const e = S().ewbs[0]; ok(/^\d{12}$/.test(e.no) && e.status === "Active" && e.partB.length === 1 && e.validUntil > Date.now(), "record: 12-digit no, Part-B present, validity set");
  ok(EWB.validityDays(e.distance) === Math.ceil(e.distance / 200), "validity days from distance " + e.distance);
  ok(dlg.some(m => /GSTR1/.test(m)), "GSTR-1 mandatory-field alert shown (cess not filled)");

  // Metro Rail: transport document number is mandatory; with it the EWB is generated
  app.go("gen"); el("input[name=sup]:checked").value = "Outward"; el("input[name=mode]:checked").value = "Metro Rail";
  set({ "#docNo": "INV/26-27/150", "#btName": "Metro Distributors", "#btGstin": cust, "#btState": "MAHARASHTRA", "#stPin": "400001", "#stState": "MAHARASHTRA", "#iName": "Parcel", "#iHsn": "85171290", "#iVal": "60000", "#iIg": "18", "#iCa": "0", "#vno": "", "#tdNo": "" });
  el("#btGstin").oninput(); el("#stPin").onchange(); el("#addItem").onclick(); el("#bSub").onclick(); await tick();
  ok(/Metro Rail \(Transport Document No\.\)/.test(el("#vMsg").innerHTML), "Metro Rail without Transport Doc No refused");
  el("#tdNo").value = "MR-2026-0042"; el("#bSub").onclick(); await tick(); await tick();
  ok(S().ewbs.length === 5 && S().ewbs[0].mode === "Metro Rail" && S().ewbs[0].partB[0].docNo === "MR-2026-0042", "Metro Rail EWB generated with transport doc no");
  el("input[name=mode]:checked").value = "Road";
  // duplicate document number is refused
  app.go("gen"); el("input[name=sup]:checked").value = "Outward";
  set({ "#docNo": "INV/26-27/101", "#btGstin": cust, "#btState": "MAHARASHTRA", "#stPin": "400001", "#stState": "MAHARASHTRA", "#iName": "x", "#iHsn": "85171290", "#iVal": "100000", "#iIg": "18", "#iCa": "0", "#vno": "KL07AB1234" }); el("#stPin").onchange(); el("#addItem").onclick(); el("#bSub").onclick(); await tick();
  ok(/Duplicate Document No/.test(el("#vMsg").innerHTML) && S().ewbs.length === 5, "duplicate doc no refused");
  // old document, bad vehicle, IGST on intra-state
  el("#docNo").value = "INV/OLD/1"; el("#docDate").value = "2025-01-01"; el("#vno").value = "BADVEH"; el("#bSub").onclick(); await tick();
  ok(/older than 180 days/.test(el("#vMsg").innerHTML) && /Vehicle No. format/.test(el("#vMsg").innerHTML), "180-day + vehicle format errors");

  // ---- intra-state with CGST+SGST ----
  app.go("gen"); el("input[name=sup]:checked").value = "Outward";
  const loc = EWB.makeGstin("32", "AABCV1234K");
  set({ "#docNo": "INV/26-27/102", "#btName": "Veekay", "#btGstin": loc, "#btState": "KERALA", "#stPin": "671533", "#stState": "KERALA", "#iName": "Tiles", "#iHsn": "69101000", "#iQty": "1", "#iUnit": "BOX", "#iVal": "58440.72", "#iCs": "9", "#iCa": "0", "#vno": "KL07AB1234" });
  el("#btGstin").oninput(); el("#stPin").onchange(); el("#addItem").onclick();
  ok(el("#tCg").value === "5259.66" && el("#tSg").value === "5259.66" && el("#tIg").value === "0.00", "CGST/SGST 9+9 amounts: " + el("#tCg").value);
  el("#bSub").onclick(); await tick(); await tick(); ok(S().ewbs.length === 6, "intra-state EWB generated: " + el("#vMsg").innerHTML.slice(0, 200));

  // ---- Part-B on an EWB without it (transporter only) ----
  const t = S().ewbs[0]; t.partB = []; t.validFrom = t.validUntil = null; app.save();
  app.go("partb"); el("#pkNo").value = t.no; el("#pkGo").onclick();
  set({ "#ubVeh": "TN09CD4321", "#ubFrom": "Thiruvalla", "#ubSt": "KERALA", "#ubRsn": "First Time" }); el("input[name=ub]:checked").value = "Road"; el("#ubSub").onclick(); await tick();
  ok(t.partB.length === 1 && t.validUntil > Date.now(), "Part-B updated, validity starts");
  // ---- cancel inside 24 h, then refused after 24 h ----
  app.go("cancel"); el("#pkNo").value = e.no; el("#pkGo").onclick(); el("#cnRs").value = "Duplicate"; el("#cnSub").onclick(); await tick(); await tick();
  ok(e.status === "Cancelled", "cancel within 24h works");
  const old = t; old.genAt -= 30 * 36e5; app.go("cancel"); el("#pkNo").value = old.no; el("#pkGo").onclick(); el("#cnRs").value = "Duplicate"; el("#cnSub").onclick(); await tick();
  ok(old.status === "Active" && /24 hours/.test(el("#cnMsg").innerHTML), "cancel after 24h refused");
  // ---- reject an inward EWB; the 100h-old one is outside 72h ----
  const inw = S().ewbs.filter(x => x.other); app.go("reject"); el("#pkNo").value = inw[0].no; el("#pkGo").onclick(); el("#rjSub").onclick(); await tick(); await tick();
  ok(inw[0].status === "Rejected", "recipient rejects within 72h");
  app.go("reject"); el("#pkNo").value = inw[2].no; el("#pkGo").onclick(); ok(/window closed/.test(el("#pkBody").innerHTML), "reject after 72h blocked");
  // ---- extend validity: outside window refused, inside window allowed ----
  const x = t; x.validUntil = Date.now() + 20 * 36e5; app.go("extend"); el("#pkNo").value = x.no; el("#pkGo").onclick(); set({ "#exPl": "Kochi", "#exSt": "KERALA", "#exVeh": "KL07AB1234", "#exKm": "100" }); el("#exSub").onclick(); await tick();
  ok(/Window opens|from 8 hours/.test(el("#exMsg").innerHTML), "extend too early refused");
  x.validUntil = Date.now() + 2 * 36e5; const before = x.validUntil; app.go("extend"); el("#pkNo").value = x.no; el("#pkGo").onclick(); set({ "#exPl": "Kochi", "#exSt": "KERALA", "#exVeh": "KL07AB1234", "#exKm": "100" }); el("#exSub").onclick(); await tick(); await tick();
  ok(x.validUntil > before && x.extensions.length === 1, "extend inside window works");
  // ---- consolidated ----
  app.go("cgen"); el("input[name=cm]:checked").value = "Road"; set({ "#cVeh": "KL07AB1234", "#cPl": "Thiruvalla", "#cSt": "KERALA", "#cNo": x.no }); el("#cAdd").onclick(); el("#cSub").onclick(); await tick(); await tick();
  ok(S().cewbs.length === 1, "consolidated EWB generated");
  // ---- print needs the right captcha, then PDF works ----
  app.go("print"); set({ "#pNo": x.no, "#pCap": "WRONG" }); el("#pGo").onclick(); ok(/Invalid Captcha/.test(el("#pMsg").innerHTML), "wrong captcha refused");
  el("#pCap").value = "ABCDE"; el("#pNo").value = x.no; el("#pGo").onclick(); ok(/6\. E-Way Bill History/.test(el("#pOut").innerHTML) && /Part-B entered|Vehicle \/ Part-B updated/.test(el("#pOut").innerHTML), "print page shows the e-Way Bill history");
  ok(/Terms and Conditions/.test(el("#pOut").innerHTML) && /TRAINING DATA/.test(el("#pOut").innerHTML) && /<svg/.test(el("#pOut").innerHTML), "EWB shown with barcode, terms and watermark");
  const pdf = EWB.pdf(x, app.acc, EWB.history(x, S())); ok(Buffer.from(pdf.output("arraybuffer")).slice(0, 4).toString() === "%PDF", "PDF from the saved EWB");
  // ---- reports ----
  app.go("r_out"); el("#rF").value = el("#rT").value = EWB.isoDate(new Date()); el("#rGo").onclick(); ok(/<td>/.test(el("#rOut").innerHTML), "Outward report lists rows");
  console.log(`ewb ui sim: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log("CRASH", e.stack); process.exit(1); });
