/* Files one realistic e-Way Bill through the real Generate screen code (all validations), changes the vehicle, then writes the PDF.
   Run: node tests/ewb-sample-pdf.js out.pdf */
const path = require("path"), fs = require("fs"); global.window = global;
const reg = {}; let made = 0; const ctx = new Proxy({}, { get: () => () => ctx, set: () => true });
function mk(sel) { const o = { _sel: sel, value: "", checked: false, disabled: false, readOnly: false, innerHTML: "", textContent: "", dataset: {}, style: {}, width: 150, height: 36,
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, parentNode: { classList: { add() {}, remove() {}, contains() { return false; } } },
  querySelector(s) { return el(s); }, querySelectorAll() { return []; }, addEventListener(ev, fn) { o["on" + ev] = fn; }, appendChild() {}, insertAdjacentHTML() {}, remove() {}, focus() {}, scrollIntoView() {}, setAttribute() {}, getContext() { return ctx; }, click() {} }; return o; }
function el(sel) { return reg[sel] || (reg[sel] = mk(sel)); }
const handlers = [];
global.document = { querySelector: el, querySelectorAll: () => [], createElement: () => mk("n" + (++made)), addEventListener(ev, fn) { if (ev === "DOMContentLoaded") handlers.push(fn); }, body: { appendChild() {} } };
global.MutationObserver = class { observe() {} }; const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
global.localStorage = mem(); global.sessionStorage = mem(); global.location = { host: "t", replace() {}, href: "" }; global.scrollTo = () => {};
const D = path.join(__dirname, "..", "ewaybill-simulator", "js");
["ewb-rules.js", "ewb-core.js", "ewb-qr.js"].forEach(f => require(path.join(D, f))); global.jspdf = require(path.join(__dirname, "..", "shared", "vendor", "jspdf.umd.min.js"));
const EWB = global.EWB; EWB.dialog = () => Promise.resolve(true); EWB.toast = () => {}; EWB.captcha = () => "ABCDE";
EWB.setSession({ gstin: EWB.DEMO.gstin, acc: EWB.demoAccount(), at: Date.now(), popup: false });
["ewb-app.js", "ewb-ops.js", "ewb-pdf.js"].forEach(f => require(path.join(D, f))); handlers.forEach(f => f());
const app = EWB.app, S = () => app.S(), set = o => Object.keys(o).forEach(k => { el(k).value = o[k]; }), tick = () => new Promise(r => setTimeout(r, 5));
(async () => {
  el("input[name=sup]:checked").value = "Outward"; el("input[name=sub]:checked").value = "Supply"; el("input[name=mode]:checked").value = "Road"; el("input[name=vt]:checked").value = "Regular";
  app.go("gen");
  const cust = EWB.makeGstin("32", "AABCM5521L"), trn = EWB.makeGstin("32", "AAKCT7788M");
  set({ "#docType": "Tax Invoice", "#ttype": "Regular", "#docNo": "INV/26-27/0215", "#btName": "Malabar Home Needs", "#btGstin": cust, "#btState": "KERALA", "#stA1": "Near Bus Stand", "#stPlace": "Kasaragod", "#stPin": "671533", "#stState": "KERALA", "#trId": trn, "#trName": "Coastal Roadways", "#vno": "KL07AB1234" });
  el("#btGstin").oninput(); el("#stPin").onchange(); el("#trId").oninput();
  set({ "#iName": "Ceramic Floor Tiles 600x600", "#iDesc": "Glazed vitrified tiles", "#iHsn": "69101000", "#iQty": "120", "#iUnit": "BOX", "#iVal": "58440.72", "#iCs": "9", "#iCa": "0" }); el("#addItem").onclick();
  set({ "#iName": "Sanitary Ware Set", "#iDesc": "Wash basin with pedestal", "#iHsn": "69109000", "#iQty": "8", "#iUnit": "SETS", "#iVal": "64200", "#iCs": "9", "#iCa": "0" }); el("#addItem").onclick();
  el("#bSub").onclick(); await tick(); await tick();
  const e = S().ewbs[0]; if (!e || e.other) { console.log("NOT GENERATED:", el("#vMsg").innerHTML); process.exit(1); }
  // breakdown on the way: vehicle changed (Update Part-B)
  e.partB[0].at -= 3 * 36e5; e.genAt -= 3 * 36e5; e.validFrom = e.genAt;
  app.go("partb"); el("#pkNo").value = e.no; el("#pkGo").onclick();
  set({ "#ubVeh": "KL14CD5678", "#ubFrom": "Kannur", "#ubSt": "KERALA", "#ubRsn": "Due to Break Down", "#ubRem": "Tyre burst" }); el("input[name=ub]:checked").value = "Road"; el("#ubSub").onclick(); await tick();
  const hist = EWB.history(e, S()), doc = EWB.pdf(e, app.acc, hist), out = process.argv[2] || "/tmp/sample.pdf";
  fs.writeFileSync(out, Buffer.from(doc.output("arraybuffer")));
  console.log("EWB", e.no, "| valid until", EWB.fmtDT12(e.validUntil), "| distance", e.distance, "km | total", EWB.money(e.tot.total), "| history rows", hist.length, "| pages", doc.getNumberOfPages());
})().catch(x => { console.log("CRASH", x.stack); process.exit(1); });
