/* Files a realistic GSTR-1 and GSTR-3B in the GST Portal Simulator (real script.js loaded into a stubbed DOM) and writes the two PDFs.
   Run: node tests/gst-sample-pdfs.js outdir */
const vm = require("vm"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "gst-simulator"), OUT = process.argv[2] || "/tmp";
function stub() { const f = function () {}; const p = new Proxy(f, { get(t, k) { if (k === Symbol.toPrimitive) return () => ""; if (k === Symbol.iterator) return function* () {}; if (k === "length") return 0; if (k === "then") return undefined; if (k === "toString" || k === "valueOf") return () => ""; return p; }, set() { return true; }, apply() { return p; }, construct() { return p; }, has() { return true; } }); return p; }
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i] || null, get length() { return Object.keys(m).length; }, clear() { for (const k in m) delete m[k]; } }; };
const ctx = { console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Map, Set, Symbol, parseInt, parseFloat, isNaN, Intl, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, localStorage: mem(), sessionStorage: mem(), alert(m) { console.log("ALERT:", m); }, confirm: () => true, prompt: () => "", navigator: { userAgent: "node" }, encodeURIComponent, decodeURIComponent, escape, unescape, URL, Blob: class {}, FileReader: class {}, requestAnimationFrame() {}, matchMedia: () => ({ matches: false, addListener() {}, addEventListener() {} }), getComputedStyle: () => ({}), fetch: () => Promise.reject(new Error("no net")), location: { href: "", host: "t", pathname: "/", search: "", hash: "", protocol: "http:" }, history: stub(), performance: { now: () => 0 }, Image: class {}, XMLHttpRequest: class {}, screen: {}, innerWidth: 1400, innerHeight: 900, atob: s => Buffer.from(String(s), "base64").toString("binary"), btoa: s => Buffer.from(String(s), "binary").toString("base64"), TextEncoder, TextDecoder, MutationObserver: class { observe() {} }, IntersectionObserver: class { observe() {} }, ResizeObserver: class { observe() {} }, CustomEvent: class {}, Event: class {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, open: () => stub(), print() {}, scrollTo() {} };
const docStub = stub(); ctx.document = new Proxy(docStub, { get(t, k) { if (k === "getElementById") return id => (id === "gstFY" || id === "gstPeriod" ? null : docStub); return docStub[k]; } }); ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
const run = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
run("script.js");
const jsfile = fs.readdirSync(path.join(ROOT, "vendor")).find(f => /jspdf/i.test(f)) || path.join("..", "..", "shared", "vendor", "jspdf.umd.min.js");
try { run(path.join("vendor", jsfile)); } catch (e) { vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "shared", "vendor", "jspdf.umd.min.js"), "utf8"), ctx); }
run("gst-pdf.js");
const J = ctx.jspdf.jsPDF; const written = []; J.API.save = function (name) { const f = path.join(OUT, name); fs.writeFileSync(f, Buffer.from(this.output("arraybuffer"))); written.push(f); };

/* ---- the taxpayer ---- */
const GSTIN = "32ABCDE1234F1Z5", PERIOD = "Nov 2026", FY = "2026-27", L = ctx.localStorage;
L.setItem("gstReturnFY", FY); L.setItem("gstReturnPeriod", PERIOD);
L.setItem("gstTaxpayer", JSON.stringify({ gstin: GSTIN, legalName: "Demo Enterprises Private Limited", tradeName: "Demo Enterprises", state: "Kerala", frequency: "Monthly", taxpayerType: "Regular" }));
L.setItem("gstRegistration", JSON.stringify({ status: "Approved", gstin: GSTIN, legalName: "Demo Enterprises Private Limited", tradeName: "Demo Enterprises", state: "Kerala", pan: "ABCDE1234F" }));
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const mk = (rate, t, inter) => inter ? { igst: r2(t * rate / 100), cgst: 0, sgst: 0 } : { igst: 0, cgst: r2(t * rate / 200), sgst: r2(t * rate / 200) };
const cust = [["Malabar Home Needs", "32AABCM5521L1ZN", "32-Kerala", false], ["Metro Distributors", "27AABCM1234Q1ZP", "27-Maharashtra", true], ["Tamil Agencies", "33AAECT4567P1ZF", "33-Tamil Nadu", true], ["Veekay Traders", "32ABWFA6728J1ZZ", "32-Kerala", false]];
const rows = [[0, "INV/26-27/0201", "2026-11-03", 18, 124500], [1, "INV/26-27/0202", "2026-11-07", 18, 286000], [2, "INV/26-27/0203", "2026-11-12", 18, 91750], [3, "INV/26-27/0204", "2026-11-18", 5, 48200], [0, "INV/26-27/0205", "2026-11-24", 18, 152300], [1, "INV/26-27/0206", "2026-11-28", 18, 198400]];
const invoices = rows.map(([c, no, d, rate, t]) => Object.assign({ recipientName: cust[c][0], recipientGstin: cust[c][1], invoiceNo: no, invoiceDate: d, pos: cust[c][2], rate, taxable: t, cess: 0, type: "Regular" }, mk(rate, t, cust[c][3])));
const b2c = [{ type: "B2C Large", invoiceNo: "INV/26-27/0207", date: "2026-11-15", pos: "29-Karnataka", taxable: 142000, rate: 18, cess: 0, ...mk(18, 142000, true) }, { type: "B2C Others", invoiceNo: "B2C/26-27/Nov", date: "2026-11-30", pos: "32-Kerala", taxable: 96400, rate: 18, cess: 0, ...mk(18, 96400, false) }, { type: "Nil / Exempt / Non-GST", invoiceNo: "NIL/26-27/Nov", date: "2026-11-30", pos: "32-Kerala", taxable: 18500, rate: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }];
const exports_ = [{ type: "Export with LUT (without payment of tax)", invoiceNo: "EXP/26-27/011", date: "2026-11-20", port: "INCOK1", sb: "SB 4471102", taxable: 215000, igst: 0, cess: 0 }];
const notes = [{ noteType: "Credit Note", noteNo: "CN/26-27/009", noteDate: "2026-11-26", recipient: "27AABCM1234Q1ZP", original: "INV/26-27/0202", taxable: 12000, igst: r2(12000 * .18), cgst: 0, sgst: 0, cess: 0 }];
const hsnMap = {}; invoices.forEach((x, i) => { const code = i % 2 ? "85171290" : "69101000"; const h = hsnMap[code] || (hsnMap[code] = { code, desc: i % 2 ? "Mobile phones" : "Ceramic floor tiles", uqc: i % 2 ? "NOS-NUMBERS" : "BOX-BOX", qty: 0, taxable: 0, rate: 18, igst: 0, cgst: 0, sgst: 0 }); h.qty += 10 + i * 3; h.taxable += x.taxable; h.igst = r2(h.igst + x.igst); h.cgst = r2(h.cgst + x.cgst); h.sgst = r2(h.sgst + x.sgst); });
const filedG1 = new Date(2026, 11, 9, 11, 20).getTime(), filedG3 = new Date(2026, 11, 18, 16, 5).getTime();
const g1 = { status: "Filed", invoices, b2c, exports: exports_, notes, hsn: Object.values(hsnMap), documents: [{ type: "Invoices for outward supply", from: "INV/26-27/0201", to: "INV/26-27/0207", total: 7, cancelled: 0 }, { type: "Credit Note", from: "CN/26-27/009", to: "CN/26-27/009", total: 1, cancelled: 0 }], savedAt: filedG1 - 36e5, submittedAt: filedG1 - 6e4, filedAt: filedG1, arn: "AA320126" + "4417221", reference: "AA3201264417221", filingMode: "EVC", signatory: "Rajesh Kumar (Authorised signatory)" };
L.setItem(ctx.gstGstr1Key(), JSON.stringify(g1));

/* ---- GSTR-3B built from the same GSTR-1 so the two returns agree ---- */
const sum = (arr, f) => arr.reduce((a, x) => a + (+x[f] || 0), 0);
const taxableOut = sum(invoices, "taxable") + sum(b2c.filter(x => x.type !== "Nil / Exempt / Non-GST"), "taxable") - sum(notes, "taxable");
const out = { igst: r2(sum(invoices, "igst") + sum(b2c, "igst") - sum(notes, "igst")), cgst: r2(sum(invoices, "cgst") + sum(b2c, "cgst")), sgst: r2(sum(invoices, "sgst") + sum(b2c, "sgst")) };
const d = ctx.gst3bDefault(); const z = { igst: 0, cgst: 0, sgst: 0, cess: 0 };
d.input.a = { taxable: r2(taxableOut), igst: out.igst, cgst: out.cgst, sgst: out.sgst, cess: 0 };
d.input.b = { taxable: 215000, igst: 0, cess: 0 }; d.input.c = { taxable: 18500, igst: 0, cgst: 0, sgst: 0, cess: 0 };
d.input.d = { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }; d.input.e = { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
d.input.t32unreg = 142000;
d.input.itcA = { igst: 38500, cgst: 41200, sgst: 41200, cess: 0 }; d.input.itcB = Object.assign({}, z); d.input.other = Object.assign({}, z);
["impGoods", "impServices", "rcm", "isd", "interest", "lateFee"].forEach(k => { d.input[k] = Object.assign({}, z); });
d.system = JSON.parse(JSON.stringify({ a: d.input.a, b: d.input.b, c: d.input.c, d: d.input.d, e: d.input.e, itc: { igst: 38500, cgst: 41200, sgst: 41200, cess: 0 } }));
const liab = ctx.gst3bLiability(d); const used = liab.used || {};
const credit = ["igst", "cgst", "sgst", "cess"].reduce((a, f) => a + ["igst", "cgst", "sgst", "cess"].reduce((b, t) => b + ((used[f] || {})[t] || 0), 0), 0), cash = ["igst", "cgst", "sgst", "cess"].reduce((a, h) => a + (liab.net[h] || 0), 0);
Object.assign(d, { status: "Filed", autoPopulated: true, savedAt: filedG3 - 36e5, validatedAt: filedG3 - 18e5, filedAt: filedG3, reference: "AA3201264519330", filingMode: "EVC", signatory: "Rajesh Kumar (Authorised signatory)", payment: { reference: "DC3201264519331", creditUsed: r2(credit), cashUsed: r2(cash), at: filedG3 - 3e5 }, chargeInfo: { days: 0, due: new Date(2026, 11, 20).getTime() } });
L.setItem(ctx.gst3bKey(), JSON.stringify(d));

ctx.gstPdfGstr1(); ctx.gstPdfGstr3b();
console.log("written:", written.join(", "));
console.log("3B: output tax", JSON.stringify(liab.out), "| ITC used Rs", r2(credit), "| cash Rs", r2(cash));
