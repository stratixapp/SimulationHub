/* e-Way Bill simulator: runs the inline scripts of register.html and login.html against a fake DOM.
   Checks: GSTIN + captcha registration -> GST username/password auto-filled on the login page -> captcha -> 2FA OTP -> session. */
const fs = require("fs"), path = require("path"); global.window = global;
const reg = {}; let made = 0; const ctx = new Proxy({}, { get: () => () => ctx, set: () => true });
function mk(sel) { const o = { _sel: sel, value: "", textContent: "", innerHTML: "", dataset: {}, style: {}, width: 300, height: 104, type: "text",
  classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle() {} },
  querySelector(s) { return el(s); }, querySelectorAll() { return []; }, addEventListener(ev, fn) { o["on" + ev] = fn; }, appendChild() {}, remove() {}, focus() {}, getContext() { return ctx; }, setAttribute() {}, getAttribute() { return null; } }; return o; }
function el(sel) { return reg[sel] || (reg[sel] = mk(sel)); }
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
global.addEventListener = () => {}; global.innerHeight = 900;
global.document = { documentElement: { style: { setProperty() {} } }, querySelector: el, querySelectorAll: () => [], createElement: () => mk("n" + (++made)), body: { appendChild() {} }, addEventListener() {} };
global.localStorage = mem(); global.sessionStorage = mem(); global.location = { href: "", host: "t" }; global.setTimeout = (f) => 0;
const D = path.join(__dirname, "..", "ewaybill-simulator");
require(path.join(D, "js", "ewb-rules.js")); require(path.join(D, "js", "ewb-core.js"));
const EWB = global.EWB; let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };
const inline = f => [...fs.readFileSync(path.join(D, f), "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).join("\n");
const dialogs = []; let after = null; EWB.dialog = (m) => { dialogs.push(m); return { then(f) { after = f; } }; }; EWB.toast = (h) => dialogs.push(h);
let CAP = "QWERT"; EWB.captcha = () => CAP;

// a GST Portal Simulator taxpayer who finished first-time login
sessionStorage.setItem("gstTabStudentId", "s1");
const gstin = EWB.makeGstin("32", "AAJCM9972B");
localStorage.setItem("stu__s1__gstRegistration", JSON.stringify({ status: "Approved", gstin, username: "aura.home", password: "Pass@123", legalName: "AURA HOME CENTER" }));

// ---- register.html ----
new Function(inline("register.html"))();
ok(el("#g").value === gstin, "GSTIN pre-filled from the GST registration in this tab");
el("#g").value = "32AAJCM9972B1ZE"; el("#c").value = CAP; el("#go").onclick(); ok(/check\) character/.test(el("#err").textContent), "bad GSTIN checksum refused");
el("#g").value = gstin; el("#c").value = "WRONG"; el("#go").onclick(); ok(/Invalid Captcha/.test(el("#err").textContent), "wrong captcha refused");
// ---- GSTIN validation with reasons (real layout: state + PAN + entity + Z + check) ----
const tryG = (g) => { el("#g").value = g; el("#c").value = CAP; el("#go").onclick(); return el("#err").textContent; };
ok(/exactly 15 characters/.test(tryG("32AAJCM9972B1Z")), "short GSTIN refused with the reason");
ok(/valid State/.test(tryG("00AAJCM9972B1ZD")) && /valid State/.test(tryG("99AAJCM9972B1ZD")), "bad state code refused");
ok(/valid PAN/.test(tryG("32AAJC19972B1ZD")), "bad PAN layout refused");
const badType = "32ABCDE1234F1Z" + EWB.gstinCheck("32ABCDE1234F1Z"); ok(/holder type/.test(tryG(badType.replace("ABCDE1234F", "ABCDE1234G").slice(0, 14) + "0")) || /holder type/.test(tryG("32ABXDE1234F1Z" + EWB.gstinCheck("32ABXDE1234F1Z"))), "PAN holder type letter checked");
ok(/letter Z/.test(tryG("32AAJCM9972B1AD")), "14th character must be Z");
// ---- a taxpayer with NO GST registration registers with their own real GSTIN ----
const own = EWB.makeGstin("27", "AABCS1234F");
tryG(own); ok(!el("#s2").classList.contains("ewb-hide") && el("#s1").classList.contains("ewb-hide"), "valid GSTIN without GST registration -> details step");
const DET = { "#nm": "Sahyadri Steel Traders", "#tn": "", "#ad": "Plot 12, MIDC Andheri", "#pl": "Mumbai", "#pin": "400093", "#mob": "9820012345", "#em": "accounts@sahyadri.in" };
const setD = o => Object.keys(o).forEach(k => { el(k).value = o[k]; });
setD(Object.assign({}, DET, { "#nm": "" })); el("#sendOtp").onclick(); ok(/legal name/.test(el("#err").textContent), "legal name required");
setD(Object.assign({}, DET, { "#pin": "682001" })); el("#sendOtp").onclick(); ok(/does not belong to MAHARASHTRA/.test(el("#err").textContent), "PIN must belong to the GSTIN's State");
setD(Object.assign({}, DET, { "#mob": "5820012345" })); el("#sendOtp").onclick(); ok(/Mobile number/.test(el("#err").textContent), "mobile must start 6-9");
setD(Object.assign({}, DET, { "#em": "not-an-email" })); el("#sendOtp").onclick(); ok(/e-mail/.test(el("#err").textContent), "e-mail checked");
setD(DET); dialogs.length = 0; el("#sendOtp").onclick(); const otp2 = (dialogs.join(" ").match(/<b>(\d{6})<\/b>/) || [])[1]; ok(!!otp2 && !el("#s3").classList.contains("ewb-hide"), "OTP step reached");
el("#otp").value = "111111"; el("#verify").onclick(); ok(/Invalid OTP/.test(el("#err").textContent), "wrong registration OTP refused");
el("#otp").value = otp2; el("#verify").onclick(); ok(!el("#s4").classList.contains("ewb-hide"), "credentials step after OTP");
const cred = (u, p, p2) => { el("#un").value = u; el("#pw").value = p; el("#pw2").value = p2; el("#save").onclick(); return el("#err").textContent; };
ok(/8 to 15/.test(cred("short", "Abcd@1234", "Abcd@1234")), "username length rule");
ok(/start with a letter/.test(cred("1sahyadri", "Abcd@1234", "Abcd@1234")), "username must start with a letter");
ok(/capital letter/.test(cred("sahyadri_ak", "abcdefgh1", "abcdefgh1")), "weak password refused");
ok(/cannot contain the username/.test(cred("sahyadri_ak", "Sahyadri_ak@1", "Sahyadri_ak@1")), "password cannot contain username");
ok(/do not match/.test(cred("sahyadri_ak", "Abcd@1234", "Abcd@12345")), "confirm password must match");
ok(cred("demo.taxpayer", "Abcd@1234", "Abcd@1234") !== "", "reserved username refused");
dialogs.length = 0; cred("sahyadri_ak", "Abcd@1234", "Abcd@1234");
const acct = EWB.accountByGstin(own); ok(acct && acct.username === "sahyadri_ak" && acct.legalName === "Sahyadri Steel Traders" && acct.state === "MAHARASHTRA", "account stored with details");
const pf2 = JSON.parse(sessionStorage.getItem("ewbPrefill") || "null"); ok(pf2 && pf2.u === "sahyadri_ak" && pf2.p === "Abcd@1234", "credentials handed to the login page");
// same GSTIN again -> already registered, reset password by OTP
Object.keys(reg).forEach(k => delete reg[k]); new Function(inline("register.html"))();
tryG(own); ok(!el("#s5").classList.contains("ewb-hide") && /already registered/.test(el("#exNote").innerHTML), "registered GSTIN offers Login / Reset");
dialogs.length = 0; el("#reset").onclick(); const otp3 = (dialogs.join(" ").match(/<b>(\d{6})<\/b>/) || [])[1]; el("#otp").value = otp3; el("#verify").onclick();
ok(el("#un").readOnly === true && el("#un").value === "sahyadri_ak", "reset keeps the username fixed");
cred("sahyadri_ak", "Newpass@2026", "Newpass@2026"); ok(EWB.authenticate("sahyadri_ak", "Newpass@2026").ok && !EWB.authenticate("sahyadri_ak", "Abcd@1234").ok, "new password works, old one stops");
ok(EWB.authenticate("sahyadri_ak", "Newpass@2026").account.source === "registered" && EWB.authenticate(own, "Newpass@2026").ok, "standalone account logs in by username or GSTIN");
Object.keys(reg).forEach(k => delete reg[k]); new Function(inline("register.html"))();
el("#g").value = gstin; el("#c").value = CAP; el("#go").onclick();
const pf = JSON.parse(sessionStorage.getItem("ewbPrefill") || "null");
ok(pf && pf.u === "aura.home" && pf.p === "Pass@123" && pf.gstin === gstin, "registration stores the GST username + password for the login page");
ok(dialogs.some(m => /registration successful/.test(m)), "success message shown"); after && after(); ok(/login\.html/.test(location.href), "redirects to login.html");
// demo GSTIN path
sessionStorage.removeItem("ewbPrefill"); el("#g").value = EWB.DEMO.gstin; el("#c").value = CAP; el("#go").onclick(); ok(JSON.parse(sessionStorage.getItem("ewbPrefill")).u === "demo.taxpayer", "demo GSTIN gives demo credentials");

// ---- login.html ----
sessionStorage.setItem("ewbPrefill", JSON.stringify({ u: "aura.home", p: "Pass@123", gstin }));
Object.keys(reg).forEach(k => delete reg[k]);
new Function(inline("login.html"))();
ok(el("#u").value === "aura.home" && el("#p").value === "Pass@123", "login page: username and password auto-filled");
ok(sessionStorage.getItem("ewbPrefill") === null, "prefill is one-shot");
el("#c").value = "WRONG"; el("#go").onclick(); ok(/Invalid Captcha/.test(el("#err").textContent), "login: wrong captcha refused");
el("#u").value = "aura.home"; el("#p").value = "Pass@123"; el("#c").value = CAP; el("#go").onclick();
ok(el("#step2").classList.contains("ewb-hide") === false && el("#step1").classList.contains("ewb-hide"), "2FA step shown after credentials + captcha");
dialogs.length = 0; el("input[name=via]:checked").value = "SMS"; el("#sendOtp").onclick(); const otp = (dialogs[0].match(/<b>(\d{6})<\/b>/) || [])[1];
ok(!!otp, "OTP shown on screen"); el("#otp").value = "000000"; el("#verify").onclick(); ok(/Invalid OTP/.test(el("#err2").textContent), "wrong OTP refused");
el("#otp").value = otp; el("#verify").onclick();
const ses = EWB.session(); ok(ses && ses.gstin === gstin && ses.acc.legalName === "AURA HOME CENTER" && /app\.html/.test(location.href), "session created from the GST registration; goes to app.html");
// wrong password never gets to 2FA
Object.keys(reg).forEach(k => delete reg[k]); new Function(inline("login.html"))(); el("#u").value = "aura.home"; el("#p").value = "bad"; el("#c").value = CAP; el("#go").onclick(); ok(/Invalid Username or Password/.test(el("#err").textContent), "wrong password refused");
console.log(`ewb pages sim: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
