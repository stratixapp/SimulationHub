/* e-Way Bill simulator: logic smoke test (no browser needed). Run: node tests/ewb-smoke.js [--pdf out.pdf] */
const fs = require("fs"), path = require("path");
global.window = global; global.document = { addEventListener() {}, createElement() { return {}; } };
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
global.localStorage = mem(); global.sessionStorage = mem(); global.location = { host: "test" };
const D = path.join(__dirname, "..", "ewaybill-simulator", "js");
require(path.join(D, "ewb-rules.js")); require(path.join(D, "ewb-core.js")); require(path.join(D, "ewb-qr.js"));
global.jspdf = require(path.join(__dirname, "..", "shared", "vendor", "jspdf.umd.min.js"));
require(path.join(D, "ewb-pdf.js"));
const EWB = global.EWB, R = global.EWBRules; let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };

// GSTIN: real GSTIN from a portal screenshot validates, a tampered one does not, demo is whitelisted
ok(EWB.gstinValid("32AAJCM9972B1ZD"), "real GSTIN checksum"); ok(!EWB.gstinValid("32AAJCM9972B1ZE"), "bad checksum rejected");
ok(EWB.gstinValid("32ABCDE1234F1Z5"), "demo GSTIN allowed"); ok(!EWB.gstinValid("99AAJCM9972B1ZD"), "bad state code");
ok(EWB.gstinValid(EWB.makeGstin("27", "AABCS1234F")), "makeGstin produces valid GSTIN");
// real GSTIN validation reasons
ok(EWB.gstinProblem("32AAJCM9972B1ZD") === "" && /15 characters/.test(EWB.gstinProblem("32AAJCM9972B1Z")) && /State/.test(EWB.gstinProblem("00AAJCM9972B1ZD")), "gstinProblem basics");
ok(/holder type/.test(EWB.gstinProblem("32ABXDE1234F1Z" + EWB.gstinCheck("32ABXDE1234F1Z"))) && EWB.gstinProblem("32ABXDE1234F1Z" + EWB.gstinCheck("32ABXDE1234F1Z"), { trustPan: true }) === "", "PAN holder type rule, skipped for a GST-registered GSTIN");
ok(EWB.panTypeName("C") === "Company" && EWB.userNameProblem("abc") !== "" && EWB.passwordProblem("Abcd@1234", "x") === "" && EWB.passwordProblem("abcd1234") !== "", "username / password rules");
// vehicles
["KL07AB1234", "KA01G1234", "22BH1234AA", "MH12DE1433"].forEach(v => ok(EWB.vehicleValid(v), "vehicle ok " + v));
["KL7AB12", "1234", "KLAB1234", ""].forEach(v => ok(!EWB.vehicleValid(v), "vehicle bad " + v));
// HSN
ok(EWB.hsnValid("85171290") && EWB.hsnValid("3208") && EWB.hsnValid("691010"), "hsn ok"); ok(!EWB.hsnValid("123") && !EWB.hsnValid("7712") && !EWB.hsnValid("ABCD"), "hsn bad");
// PIN + distance
ok(EWB.pinStates("670327")[0] === "32" && EWB.pinStates("370421")[0] === "24", "pin->state"); ok(!EWB.pinValid("012345"), "pin invalid");
const d = EWB.pinDistance("670327", "671533"); ok(d >= 30 && d <= 120, "Kannur-Kasaragod km " + d);
const d2 = EWB.pinDistance("689101", "400001"); ok(d2 > 1200 && d2 < 1700, "Thiruvalla-Mumbai km " + d2);
// validity
ok(EWB.validityDays(200) === 1 && EWB.validityDays(201) === 2 && EWB.validityDays(1) === 1 && EWB.validityDays(21, true) === 2 && EWB.validityDays(20, true) === 1, "validity days");
const g0 = new Date(2026, 11, 16, 14, 34).getTime(), u = new Date(EWB.validUntil(g0, 2)); ok(u.getDate() === 18 && u.getHours() === 23 && u.getMinutes() === 59, "valid until 23:59 of day N after generation");
// login: demo + GST registration
ok(EWB.authenticate("demo.taxpayer", "Demo@123").ok && !EWB.authenticate("demo.taxpayer", "x").ok, "demo login");
sessionStorage.setItem("gstTabStudentId", "s1");
localStorage.setItem("stu__s1__gstRegistration", JSON.stringify({ status: "Approved", gstin: "32AAJCM9972B1ZD", username: "aura.home", password: "Pass@123", legalName: "AURA HOME CENTER", state: "KERALA" }));
ok(EWB.authenticate("aura.home", "Pass@123").ok && EWB.authenticate("32AAJCM9972B1ZD", "Pass@123").ok && !EWB.authenticate("aura.home", "nope").ok, "GST credentials reused");
// store + seeded inward EWBs
const acc = EWB.authenticate("aura.home", "Pass@123").account; acc.pin = "670327"; acc.place = "Kannur";
const S = EWB.load(acc); ok(S.ewbs.length === 3 && S.ewbs.every(e => e.other && /^\d{12}$/.test(e.no)), "3 seeded inward EWBs, 12-digit numbers");
ok(new Set(S.ewbs.map(e => e.no)).size === 3, "unique EWB numbers");
// non-filer block: registered long ago, nothing filed -> blocked; registered this month -> not blocked; demo never blocked
ok(EWB.nonFilerBlock(Object.assign({}, acc, { registeredOn: "2026-01-05" }), new Date(2026, 11, 17).getTime()) !== null, "blocked: 2 periods unfiled");
ok(EWB.nonFilerBlock(Object.assign({}, acc, { registeredOn: "2026-12-10" }), new Date(2026, 11, 17).getTime()) === null, "not blocked: registered this month");
localStorage.setItem("stu__s1__gstFiledReturnsTraining", JSON.stringify([{ form: "GSTR-3B", period: "Nov 2025", status: "Filed" }]));
ok(EWB.nonFilerBlock(Object.assign({}, acc, { registeredOn: "2026-01-05" }), new Date(2026, 11, 17).getTime()) !== null, "still blocked (old period filed only)");
ok(EWB.nonFilerBlock(EWB.demoAccount(), Date.now()) === null, "demo not blocked");
// barcode: 12 digits -> start C + 6 pairs + check + stop; total width = 11*(1+6+1)+13
const bars = EWB.code128("501591811258"); ok(bars.reduce((a, b) => a + b, 0) === 11 * 8 + 13, "code128 width");
// numbering: 12 / 10 digits now, 14 / 11 digits from 1 Jan 2027 (GSTN Advisory 687)
const before = new Date(2026, 11, 31, 23, 59).getTime(), after = new Date(2027, 0, 1, 0, 0).getTime();
ok(EWB.nextNo(S, before).length === 12 && EWB.nextNo(S, after).length === 14, "EWB number 12 -> 14 digits on 1 Jan 2027");
ok(EWB.nextCewbNo(S, before).length === 10 && EWB.nextCewbNo(S, after).length === 11, "CEWB number 10 -> 11 digits on 1 Jan 2027");
ok(EWB.ewbNoValid("501591811258") && EWB.ewbNoValid("50159181125877") && !EWB.ewbNoValid("5015918112") && EWB.cewbNoValid("3123456789") && EWB.cewbNoValid("31234567890"), "number validators accept both lengths");
ok(R.MODES.length === 5 && R.MODES.indexOf("Metro Rail") === 4 && /Transport Document/.test(R.DOC_LABEL["Metro Rail"]), "Metro Rail is the 5th mode, doc no. mandatory label");
// history + QR
const hh = EWB.history(S.ewbs[0], S); ok(hh.length >= 2 && hh[0].act === "E-Way Bill generated" && hh.every((x, i) => i === 0 || x.t >= hh[i - 1].t), "history is ordered and starts with generation");
ok(/^EWB\|\d{12}\|/.test(EWB.qrText(S.ewbs[0])) && /TRAINING DATA/.test(EWB.qrText(S.ewbs[0])), "QR payload has EWB no. and the simulator marker");
ok(EWB.qr(EWB.qrText(S.ewbs[0])).length >= 41, "QR matrix built");
// PDF
const e = S.ewbs[0]; e.partB[0].docNo = ""; const doc = EWB.pdf(e, acc, EWB.history(e, S)), buf = Buffer.from(doc.output("arraybuffer"));
ok(buf.slice(0, 4).toString() === "%PDF", "pdf produced"); ok(doc.getNumberOfPages() >= 1, "pdf pages");
const i = process.argv.indexOf("--pdf"); if (i > 0) fs.writeFileSync(process.argv[i + 1], buf);
console.log(`ewb smoke: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
