/* =========================================================================
   E-WAY BILL SIMULATOR - CORE (storage, accounts, validation helpers, captcha, dialogs)
   Everything is stored in this browser only. No server.
   ========================================================================= */
(function (g) {
  "use strict";
  var R = g.EWBRules;
  var EWB = g.EWB = {};

  /* ---------- small helpers ---------- */
  var $ = EWB.$ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = EWB.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = EWB.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
  EWB.fmtDate = function (d) { d = new Date(d); return p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear(); };
  EWB.fmtTime24 = function (d) { d = new Date(d); return p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); };
  EWB.fmtDT = function (d) { return EWB.fmtDate(d) + " " + EWB.fmtTime24(d); };
  EWB.fmtDT12 = function (d) { d = new Date(d); var h = d.getHours(), ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return EWB.fmtDate(d) + " " + p2(h) + ":" + p2(d.getMinutes()) + " " + ap; };
  EWB.isoDate = function (d) { d = new Date(d); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
  EWB.money = function (n) { return (Math.round((+n || 0) * 100) / 100).toFixed(2); };
  EWB.r2 = function (n) { return Math.round((+n || 0) * 100) / 100; };
  EWB.spaced = function (no) { return String(no).replace(/(\d{4})(?=\d)/g, "$1 "); };

  /* ---------- states + PIN data ---------- */
  EWB.STATES = [["01", "JAMMU AND KASHMIR"], ["02", "HIMACHAL PRADESH"], ["03", "PUNJAB"], ["04", "CHANDIGARH"], ["05", "UTTARAKHAND"], ["06", "HARYANA"], ["07", "DELHI"], ["08", "RAJASTHAN"], ["09", "UTTAR PRADESH"], ["10", "BIHAR"], ["11", "SIKKIM"], ["12", "ARUNACHAL PRADESH"], ["13", "NAGALAND"], ["14", "MANIPUR"], ["15", "MIZORAM"], ["16", "TRIPURA"], ["17", "MEGHALAYA"], ["18", "ASSAM"], ["19", "WEST BENGAL"], ["20", "JHARKHAND"], ["21", "ODISHA"], ["22", "CHHATTISGARH"], ["23", "MADHYA PRADESH"], ["24", "GUJARAT"], ["26", "DADRA AND NAGAR HAVELI AND DAMAN AND DIU"], ["27", "MAHARASHTRA"], ["29", "KARNATAKA"], ["30", "GOA"], ["31", "LAKSHADWEEP"], ["32", "KERALA"], ["33", "TAMIL NADU"], ["34", "PUDUCHERRY"], ["35", "ANDAMAN AND NICOBAR ISLANDS"], ["36", "TELANGANA"], ["37", "ANDHRA PRADESH"], ["38", "LADAKH"], ["97", "OTHER TERRITORY"], ["99", "OTHER COUNTRY"]];
  EWB.stateName = function (code) { for (var i = 0; i < EWB.STATES.length; i++) if (EWB.STATES[i][0] === String(code)) return EWB.STATES[i][1]; return ""; };
  EWB.stateCodeByName = function (n) { n = String(n || "").toUpperCase().trim(); for (var i = 0; i < EWB.STATES.length; i++) if (EWB.STATES[i][1] === n) return EWB.STATES[i][0]; return ""; };

  /* first two PIN digits -> acceptable state code(s); a few three-digit exceptions on top */
  var PIN2 = { "11": ["07"], "12": ["06"], "13": ["06"], "14": ["03"], "15": ["03"], "16": ["03"], "17": ["02"], "18": ["01"], "19": ["01"],
    "20": ["09"], "21": ["09"], "22": ["09"], "23": ["09"], "24": ["09", "05"], "25": ["09"], "26": ["09", "05"], "27": ["09"], "28": ["09"],
    "30": ["08"], "31": ["08"], "32": ["08"], "33": ["08"], "34": ["08"], "36": ["24"], "37": ["24"], "38": ["24"], "39": ["24", "26"],
    "40": ["27", "30"], "41": ["27"], "42": ["27"], "43": ["27"], "44": ["27"], "45": ["23"], "46": ["23"], "47": ["23"], "48": ["23"], "49": ["22"],
    "50": ["36"], "51": ["37"], "52": ["37"], "53": ["37", "36"], "56": ["29"], "57": ["29"], "58": ["29"], "59": ["29"],
    "60": ["33", "34"], "61": ["33"], "62": ["33", "34"], "63": ["33"], "64": ["33"], "67": ["32", "34"], "68": ["32"], "69": ["32"],
    "70": ["19"], "71": ["19"], "72": ["19"], "73": ["19", "11"], "74": ["19", "35"], "75": ["21"], "76": ["21"], "77": ["21"],
    "78": ["18"], "79": ["12", "17", "14", "15", "13", "16", "18"], "80": ["10"], "81": ["10", "20"], "82": ["20"], "83": ["20"], "84": ["10"], "85": ["10"] };
  var PIN3 = { "160": ["04"], "403": ["30"], "744": ["35"], "737": ["11"], "246": ["05"], "247": ["05"], "248": ["05"], "249": ["05"], "262": ["05"], "263": ["05"], "194": ["38"],
    "793": ["17"], "794": ["17"], "795": ["14"], "796": ["15"], "797": ["13"], "798": ["13"], "799": ["16"], "790": ["12"], "791": ["12"], "792": ["12"], "605": ["34", "33"], "682": ["32", "31"] };
  EWB.pinStates = function (pin) { pin = String(pin || ""); if (!/^[1-9][0-9]{5}$/.test(pin)) return []; return PIN3[pin.slice(0, 3)] || PIN2[pin.slice(0, 2)] || []; };
  EWB.pinValid = function (pin) { return EWB.pinStates(pin).length > 0; };

  /* approximate position of a PIN: 3-digit prefix (city / district hub), else the state's centre */
  var C3 = { "110": [28.61, 77.21], "121": [28.41, 77.31], "122": [28.46, 77.03], "124": [28.89, 76.58], "131": [28.99, 77.02], "132": [29.69, 76.99], "134": [30.37, 76.78], "140": [30.7, 76.72], "141": [30.9, 75.85], "143": [31.63, 74.87], "144": [31.33, 75.58], "160": [30.73, 76.78], "171": [31.1, 77.17], "180": [32.73, 74.87], "190": [34.08, 74.8], "201": [28.57, 77.32], "208": [26.45, 80.33], "211": [25.43, 81.84], "221": [25.32, 82.97], "226": [26.85, 80.95], "243": [28.35, 79.43], "248": [30.32, 78.03], "250": [28.98, 77.71], "282": [27.18, 78.01], "302": [26.91, 75.79], "305": [26.45, 74.64], "313": [24.58, 73.68], "324": [25.21, 75.86], "334": [28.02, 73.31], "342": [26.24, 73.02], "360": [22.3, 70.8], "362": [21.52, 70.46], "364": [21.76, 72.15], "370": [23.25, 69.67], "380": [23.02, 72.57], "382": [23.22, 72.65], "390": [22.31, 73.18], "395": [21.17, 72.83], "396": [20.37, 72.91], "400": [19.08, 72.88], "403": [15.5, 73.83], "411": [18.52, 73.86], "416": [16.7, 74.24], "422": [20.0, 73.79], "431": [19.88, 75.34], "440": [21.15, 79.09], "452": [22.72, 75.86], "462": [23.26, 77.41], "474": [26.22, 78.18], "482": [23.18, 79.95], "492": [21.25, 81.63], "500": [17.39, 78.49], "517": [13.63, 79.42], "520": [16.51, 80.65], "530": [17.69, 83.22], "560": [12.97, 77.59], "570": [12.3, 76.64], "575": [12.91, 74.86], "580": [15.36, 75.12], "590": [15.85, 74.5], "600": [13.08, 80.27], "605": [11.93, 79.83], "620": [10.79, 78.69], "625": [9.93, 78.12], "628": [8.76, 78.13], "629": [8.18, 77.43], "636": [11.66, 78.15], "641": [11.02, 76.96], "670": [11.87, 75.37], "671": [12.5, 74.99], "673": [11.26, 75.78], "676": [11.07, 76.07], "679": [10.78, 76.65], "680": [10.53, 76.21], "682": [9.98, 76.28], "683": [10.11, 76.35], "685": [9.85, 76.97], "686": [9.59, 76.52], "689": [9.38, 76.57], "691": [8.89, 76.6], "695": [8.52, 76.94], "700": [22.57, 88.36], "711": [22.59, 88.31], "751": [20.3, 85.82], "753": [20.46, 85.88], "781": [26.14, 91.74], "800": [25.61, 85.14], "831": [22.8, 86.2], "834": [23.34, 85.31] };
  var CST = { "01": [33.7, 75.0], "02": [31.9, 77.2], "03": [31.0, 75.5], "04": [30.73, 76.78], "05": [30.1, 79.0], "06": [29.0, 76.3], "07": [28.61, 77.21], "08": [26.6, 73.8], "09": [26.8, 80.9], "10": [25.6, 85.6], "11": [27.5, 88.5], "12": [28.0, 94.5], "13": [26.1, 94.5], "14": [24.8, 93.9], "15": [23.4, 92.9], "16": [23.8, 91.5], "17": [25.5, 91.4], "18": [26.2, 92.9], "19": [23.0, 87.8], "20": [23.6, 85.3], "21": [20.5, 84.5], "22": [21.3, 81.8], "23": [23.5, 78.0], "24": [22.7, 71.6], "26": [20.4, 72.9], "27": [19.5, 75.7], "29": [14.5, 76.0], "30": [15.4, 74.0], "31": [10.57, 72.64], "32": [10.4, 76.4], "33": [11.1, 78.4], "34": [11.93, 79.83], "35": [11.7, 92.7], "36": [17.9, 79.0], "37": [15.9, 79.7], "38": [34.2, 77.6] };
  EWB.pinPos = function (pin) {
    pin = String(pin); if (C3[pin.slice(0, 3)]) return C3[pin.slice(0, 3)];
    var s = EWB.pinStates(pin)[0]; return s && CST[s] ? CST[s] : null;
  };
  /* PIN-to-PIN road distance, simulated: great-circle km x 1.3. This is NOT the NIC distance matrix. */
  EWB.pinDistance = function (a, b) {
    var A = EWB.pinPos(a), B = EWB.pinPos(b); if (!A || !B) return 0;
    var rad = Math.PI / 180, dLa = (B[0] - A[0]) * rad, dLo = (B[1] - A[1]) * rad;
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(A[0] * rad) * Math.cos(B[0] * rad) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    var km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))) * 1.3;
    return Math.max(1, Math.round(km));
  };

  /* ---------- GSTIN ---------- */
  var CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  EWB.gstinCheck = function (prefix14) {
    var factor = 2, sum = 0;
    for (var i = prefix14.length - 1; i >= 0; i--) { var code = CH.indexOf(prefix14[i]), add = factor * code; sum += Math.floor(add / 36) + add % 36; factor = factor === 2 ? 1 : 2; }
    return CH[(36 - sum % 36) % 36];
  };
  EWB.DEMO = { gstin: "32ABCDE1234F1Z5", username: "demo.taxpayer", password: "Demo@123", legalName: "Demo Enterprises Private Limited", tradeName: "Demo Enterprises", state: "KERALA", addr1: "Demo Tower, MG Road", place: "Thiruvalla", pin: "689101" };
  EWB.gstinFormat = function (v) { return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v); };
  /* "" when the GSTIN is acceptable, otherwise the reason. Layout: 2-digit State code + 10-character PAN + entity number + Z + check character.
     opts.trustPan skips the PAN holder-type rule (used for a GSTIN already registered on the GST Portal Simulator in this browser). */
  EWB.gstinProblem = function (v, opts) {
    v = String(v || "").trim().toUpperCase(); opts = opts || {};
    if (!v) return "Please enter GSTIN.";
    if (v === EWB.DEMO.gstin) return "";
    if (v.length !== 15) return "GSTIN must be exactly 15 characters (" + v.length + " entered).";
    if (!/^[0-9A-Z]{15}$/.test(v)) return "GSTIN can contain only capital letters and digits.";
    if (!/^[0-9]{2}$/.test(v.slice(0, 2)) || !EWB.stateName(v.slice(0, 2)) || v.slice(0, 2) === "97" || v.slice(0, 2) === "99") return "The first two characters must be a valid State / UT code (01 to 38, e.g. 32 for Kerala).";
    var pan = v.slice(2, 12);
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return "Characters 3 to 12 must be a valid PAN: 5 letters, 4 digits, 1 letter.";
    if (!opts.trustPan && "PCHFATBLJG".indexOf(pan[3]) < 0) return "The 4th character of the PAN (" + pan[3] + ") is not a valid holder type (P, C, H, F, A, T, B, L, J or G).";
    if (!/^[1-9A-Z]$/.test(v[12])) return "The 13th character (entity number) must be 1-9 or A-Z.";
    if (v[13] !== "Z") return "The 14th character must be the letter Z.";
    if (EWB.gstinCheck(v.slice(0, 14)) !== v[14]) return "Invalid GSTIN: the last (check) character does not match the other 14 characters.";
    return "";
  };
  EWB.gstinValid = function (v, opts) { return EWB.gstinProblem(v, opts) === ""; };
  EWB.panTypeName = function (c) { return { P: "Individual", C: "Company", H: "HUF", F: "Firm", A: "AOP", T: "Trust", B: "BOI", L: "Local Authority", J: "Artificial Juridical Person", G: "Government" }[c] || ""; };
  EWB.makeGstin = function (state, pan) { var c = state + pan + "1Z"; return c + EWB.gstinCheck(c); };
  EWB.transporterIdValid = function (v) { return /^[0-9]{2}[A-Z0-9]{13}$/.test(String(v || "").toUpperCase()) && !!EWB.stateName(String(v).slice(0, 2)); };

  /* ---------- vehicle number ---------- */
  EWB.vehicleValid = function (v) {
    v = String(v || "").toUpperCase();
    return /^[A-Z]{2}[0-9]{2}[A-Z]{0,3}[0-9]{4}$/.test(v)        // KL07AB1234, KL07G1234
      || /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/.test(v)                 // Bharat series 22BH1234AA
      || /^TM[0-9]{6}[A-Z]?$/.test(v)                             // temporary
      || /^[0-9]{2}[A-Z][0-9]{6}[A-Z]$/.test(v)                   // defence
      || /^(?:[A-Z]{2}[0-9]{2}|[A-Z]{2}[0-9]{1})[A-Z]{1,2}[0-9]{4}$/.test(v);
  };

  /* ---------- HSN ---------- */
  EWB.hsnValid = function (h) {
    h = String(h || ""); if (!/^[0-9]+$/.test(h) || [4, 6, 8].indexOf(h.length) < 0) return false;
    var ch = +h.slice(0, 2); return ch >= 1 && ch <= 99 && ch !== 77 && ch !== 98;
  };
  EWB.UNITS = ["BAGS", "BALE", "BILLIONS OF UNITS", "BOTTLES", "BOX", "BUCKLES", "BUNCHES", "BUNDLES", "CANS", "CARTONS", "CENTIMETERS", "CUBIC CENTIMETERS", "CUBIC METERS", "DOZENS", "DRUMS", "GRAMS", "GREAT GROSS", "GROSS", "GROSS YARDS", "KILOGRAMS", "KILOLITERS", "KILOMETERS", "LITERS", "METERS", "METRIC TONS", "MILILITERS", "NUMBERS", "OTHERS", "PACKS", "PAIRS", "PIECES", "QUINTALS", "ROLLS", "SETS", "SQUARE FEET", "SQUARE METERS", "SQUARE YARDS", "TABLETS", "TEN GROSS", "THOUSANDS", "TONNES", "TUBES", "UNITS", "US GALLONS", "YARDS"];

  /* ---------- validity ---------- */
  /* Rule 138(10): validity runs to midnight (23:59) of the day N days after the date of generation, N = ceil(km / 200) (regular) or ceil(km / 20) (ODC).
     Example: generated 27/12 at 14:34 for 150 km (1 day) -> valid until 28/12 23:59. */
  EWB.validityDays = function (km, odc) { var per = odc ? R.ODC_KM_PER_DAY : R.KM_PER_DAY; return Math.max(1, Math.ceil((+km || 0) / per)); };
  EWB.validUntil = function (from, days) { var d = new Date(from); d.setDate(d.getDate() + days); d.setHours(23, 59, 0, 0); return d.getTime(); };

  /* Sets the page zoom (--z on <html>) to `base`, but never so large that the element `sel` is taller than the window.
     Call again whenever the content of that element changes height. */
  EWB.fitZoom = function (base, sel) {
    var root = document.documentElement;
    function apply() {
      root.style.setProperty("--z", String(base)); var el = $(sel); if (!el || !el.getBoundingClientRect) return;
      var h = el.getBoundingClientRect().height; if (!h) return; var natural = h / base, z = Math.min(base, (window.innerHeight - 28) / natural);
      root.style.setProperty("--z", String(Math.max(0.8, Math.round(z * 100) / 100)));
    }
    apply(); window.addEventListener("resize", apply); EWB.refit = apply; return apply;
  };

  /* ---------- Chrome-style dialog (alert / confirm) ---------- */
  EWB.dialog = function (msg, opts) {
    opts = opts || {};
    return new Promise(function (res) {
      var bg = document.createElement("div"); bg.className = "ewb-dlg-bg";
      bg.innerHTML = '<div class="ewb-dlg" role="dialog" aria-modal="true"><div class="ewb-dlg-h">' + esc(opts.host || (location.host || "ewaybill-simulator")) + ' says</div><div class="ewb-dlg-m">' + esc(msg).replace(/\n/g, "<br>") + '</div><div class="ewb-dlg-b">' + (opts.confirm ? '<button class="ewb-dlg-c">Cancel</button>' : "") + '<button class="ewb-dlg-o">OK</button></div></div>';
      document.body.appendChild(bg);
      function done(v) { bg.remove(); res(v); }
      $(".ewb-dlg-o", bg).onclick = function () { done(true); };
      var c = $(".ewb-dlg-c", bg); if (c) c.onclick = function () { done(false); };
      $(".ewb-dlg-o", bg).focus();
    });
  };
  EWB.toast = function (msg, kind) {
    var t = document.createElement("div"); t.className = "ewb-toast " + (kind || ""); t.innerHTML = msg; document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = "0"; }, 6500); setTimeout(function () { t.remove(); }, 7200);
  };

  /* ---------- captcha (drawn on a canvas, like the portal) ---------- */
  EWB.captcha = function (canvas) {
    var ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", txt = "";
    for (var i = 0; i < 5; i++) txt += ch[Math.floor(Math.random() * ch.length)];
    var w = canvas.width, h = canvas.height, x = canvas.getContext("2d"), fs = Math.round(h * 0.62);
    x.clearRect(0, 0, w, h); x.fillStyle = "#eaf0fb"; x.fillRect(0, 0, w, h);
    for (var n = 0; n < w * h / 14; n++) { x.fillStyle = "rgba(" + (60 + Math.random() * 90 | 0) + "," + (70 + Math.random() * 80 | 0) + "," + (150 + Math.random() * 100 | 0) + "," + (0.2 + Math.random() * 0.5) + ")"; x.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3); }
    x.font = "italic bold " + fs + "px 'Trebuchet MS',Arial,sans-serif"; x.textBaseline = "middle";
    var step = (w * 0.62) / 5, x0 = w * 0.18;
    for (var j = 0; j < txt.length; j++) {
      x.save(); x.translate(x0 + j * step, h / 2 + (Math.random() * h * 0.08 - h * 0.04)); x.rotate((Math.random() - 0.5) * 0.35);
      x.fillStyle = "#1010d0"; x.fillText(txt[j], 0, 0); x.restore();
    }
    x.strokeStyle = "rgba(16,16,208,.85)"; x.lineWidth = Math.max(1.5, h / 22);
    x.beginPath(); x.moveTo(x0 - 10, h * 0.62); x.lineTo(x0 + step * 5 + 4, h * 0.36); x.stroke();
    return txt;
  };

  /* ---------- who is the student? (shared with the GST Portal Simulator, which prefixes its keys per student) ---------- */
  EWB.studentId = function () {
    try { var s = sessionStorage.getItem("gstTabStudentId"); if (s) return s; } catch (e) { }
    try { return localStorage.getItem("gstActiveStudentId") || ""; } catch (e) { return ""; }
  };
  EWB.nsKey = function (k) { var id = EWB.studentId(); return (id ? "stu__" + id + "__" : "") + k; };
  EWB.lsGet = function (k, fb) { try { var v = localStorage.getItem(EWB.nsKey(k)); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } };
  EWB.lsSet = function (k, v) { try { localStorage.setItem(EWB.nsKey(k), JSON.stringify(v)); return true; } catch (e) { return false; } };

  /* ---------- accounts ---------- */
  /* The GST Portal Simulator keeps the approved registration in `gstRegistration` (username, password, gstin ...). */
  EWB.gstRegistration = function () { var r = EWB.lsGet("gstRegistration", null); return r && r.status === "Approved" && r.gstin ? r : null; };
  EWB.accountFromRegistration = function (r) {
    var t = EWB.lsGet("gstTaxpayer", {}) || {}, d = EWB.lsGet("gstPartBData", {}) || {}, p = r.partB || {};
    var f = function (k) { return d[k] || p[k] || ""; };
    var state = EWB.stateName(String(r.gstin).slice(0, 2)) || String(r.state || t.state || "KERALA").toUpperCase();
    return { source: "gst", gstin: r.gstin, legalName: r.legalName || t.legalName || "Registered Taxpayer", tradeName: r.tradeName || t.tradeName || r.legalName || "", state: state,
      addr1: [f("prinBuilding"), f("prinRoad"), f("prinLocality")].filter(Boolean).join(", "), place: f("prinCity") || f("prinDistrict"), pin: String(f("prinPincode") || ""), taxpayerType: t.taxpayerType || "Regular", registeredOn: r.approvedAt || "" };
  };
  EWB.demoAccount = function () { var d = EWB.DEMO; return { source: "demo", gstin: d.gstin, legalName: d.legalName, tradeName: d.tradeName, state: d.state, addr1: d.addr1, place: d.place, pin: d.pin, taxpayerType: "Regular", registeredOn: "" }; };
  /* Accounts created on the e-Way Bill registration page with the taxpayer's own GSTIN (no GST Portal registration needed). */
  EWB.accounts = function () { return EWB.lsGet("ewbAccounts", []) || []; };
  EWB.saveAccounts = function (l) { EWB.lsSet("ewbAccounts", l); };
  EWB.accountByGstin = function (g) { g = String(g || "").toUpperCase(); return EWB.accounts().filter(function (a) { return a.gstin === g; })[0] || null; };
  EWB.userNameProblem = function (u) {
    u = String(u || "");
    if (u.length < 8 || u.length > 15) return "Username must be 8 to 15 characters.";
    if (!/^[A-Za-z][A-Za-z0-9_.]*$/.test(u)) return "Username must start with a letter and contain only letters, digits, '_' or '.'.";
    var l = u.toLowerCase(); if (l === EWB.DEMO.username) return "This username is reserved.";
    if (EWB.accounts().some(function (a) { return a.username.toLowerCase() === l; })) return "This username is already taken. Please choose another.";
    return "";
  };
  EWB.passwordProblem = function (p, user) {
    p = String(p || "");
    if (p.length < 8 || p.length > 15) return "Password must be 8 to 15 characters.";
    if (/\s/.test(p)) return "Password cannot contain spaces.";
    if (!/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/[0-9]/.test(p) || !/[^A-Za-z0-9]/.test(p)) return "Password needs at least one capital letter, one small letter, one digit and one special character.";
    if (user && p.toLowerCase().indexOf(String(user).toLowerCase()) >= 0) return "Password cannot contain the username.";
    return "";
  };
  /* returns {ok, account, error} */
  EWB.authenticate = function (user, pass) {
    user = String(user || "").trim(); pass = String(pass || "");
    var d = EWB.DEMO;
    if ((user.toLowerCase() === d.username || user.toUpperCase() === d.gstin) && pass === d.password) return { ok: true, account: EWB.demoAccount() };
    var own = EWB.accounts().filter(function (a) { return (a.username.toLowerCase() === user.toLowerCase() || a.gstin === user.toUpperCase()) && a.password === pass; })[0];
    if (own) return { ok: true, account: { source: "registered", gstin: own.gstin, legalName: own.legalName, tradeName: own.tradeName || "", state: own.state, addr1: own.addr1 || "", place: own.place || "", pin: own.pin || "", taxpayerType: "Regular", registeredOn: own.registeredOn || "", mobile: own.mobile || "" } };
    var r = EWB.gstRegistration();
    if (r) {
      var uOk = user.toLowerCase() === String(r.username || "").toLowerCase() || user.toUpperCase() === r.gstin;
      var pOk = (r.password && pass === r.password) || (r.firstLogin && r.tempPassword && pass === r.tempPassword);
      if (uOk && pOk) return { ok: true, account: EWB.accountFromRegistration(r) };
    }
    return { ok: false, error: "Invalid Username or Password." };
  };
  EWB.session = function () { try { return JSON.parse(sessionStorage.getItem("ewbSession") || "null"); } catch (e) { return null; } };
  EWB.setSession = function (s) { try { sessionStorage.setItem("ewbSession", JSON.stringify(s)); } catch (e) { } };
  EWB.clearSession = function () { try { sessionStorage.removeItem("ewbSession"); } catch (e) { } };

  /* ---------- per-taxpayer data store ---------- */
  var SKEY = function (gstin) { return "ewbSimStore_v1_" + gstin; };
  EWB.load = function (acc) {
    var s = EWB.lsGet(SKEY(acc.gstin), null);
    if (!s) { s = { v: 1, ewbs: [], cewbs: [], masters: { transporters: [], customers: [] }, subusers: [{ id: acc.gstin.slice(2, 12) + "_01", name: "Tax Payer (main user)", active: true }], audit: [], seeded: false }; EWB.seedInward(acc, s); EWB.save(acc, s); }
    return s;
  };
  EWB.save = function (acc, s) { EWB.lsSet(SKEY(acc.gstin), s); };
  /* number length depends on the date: 12 digits now, 14 from 1 Jan 2027 (CEWB 10 -> 11) */
  EWB.switched = function (ts) { var p = R.NUMBER_SWITCH.split("-"); return (ts || Date.now()) >= new Date(+p[0], +p[1] - 1, +p[2]).getTime(); };
  EWB.ewbNoValid = function (v) { return /^([0-9]{12}|[0-9]{14})$/.test(String(v || "").replace(/\s+/g, "")); };
  EWB.cewbNoValid = function (v) { return /^([0-9]{10}|[0-9]{11})$/.test(String(v || "").replace(/\s+/g, "")); };
  function rnd(first, len, used) { var n; do { n = first; while (n.length < len) n += Math.floor(Math.random() * 10); } while (used[n]); return n; }
  EWB.nextNo = function (s, ts) {
    var used = {}; s.ewbs.forEach(function (e) { used[e.no] = 1; }); s.cewbs.forEach(function (e) { used[e.no] = 1; });
    return rnd("5", EWB.switched(ts) ? R.EWB_DIGITS[1] : R.EWB_DIGITS[0], used);
  };
  EWB.nextCewbNo = function (s, ts) {
    var used = {}; s.ewbs.forEach(function (e) { used[e.no] = 1; }); s.cewbs.forEach(function (e) { used[e.no] = 1; });
    return rnd("3", EWB.switched(ts) ? R.CEWB_DIGITS[1] : R.CEWB_DIGITS[0], used);
  };
  EWB.audit = function (s, action, ref) { s.audit.unshift({ t: Date.now(), action: action, ref: ref || "" }); if (s.audit.length > 300) s.audit.length = 300; };

  /* three sample EWBs raised by other suppliers ON the student's GSTIN, so Inward reports, Reject and the dashboard have data */
  EWB.seedInward = function (acc, s) {
    var sup = [["Southern Components Pvt Ltd", "27", "AABCS", "1234", "F", "Mumbai", "400001", "MAHARASHTRA", "69101000"], ["Coastal Traders", "33", "AAACC", "5678", "K", "Chennai", "600001", "TAMIL NADU", "32082090"], ["Nirmal Agro Industries", "29", "AAHCN", "4321", "D", "Bengaluru", "560001", "KARNATAKA", "85171290"]];
    var now = Date.now(), hrs = [10, 30, 100];
    sup.forEach(function (x, i) {
      var from = EWB.makeGstin(x[1], x[2] + x[3] + x[4]), gen = now - hrs[i] * 36e5, taxable = [58440.72, 126500, 84250][i];
      var dist = EWB.pinDistance(x[6], acc.pin || "689101") || 300, days = EWB.validityDays(dist, false);
      var inter = x[1] !== acc.gstin.slice(0, 2), igst = inter ? EWB.r2(taxable * 0.18) : 0, cg = inter ? 0 : EWB.r2(taxable * 0.09);
      s.ewbs.push({ no: EWB.nextNo(s), by: from, byName: x[0], other: true, status: "Active", supplyType: "Inward", subType: "Supply", docType: "Tax Invoice", docNo: "INV/26-27/" + (210 + i * 7), docDate: gen, transType: "Regular",
        from: { name: x[0], gstin: from, addr1: x[5] + " Industrial Area", place: x[5], pin: x[6], state: x[7] }, to: { name: acc.legalName, gstin: acc.gstin, addr1: acc.addr1 || "", place: acc.place || "", pin: acc.pin || "", state: acc.state },
        items: [{ name: "Goods", desc: "Goods as per invoice", hsn: x[8], qty: 10, unit: "NUMBERS", taxable: taxable, cs: inter ? "" : "9", ig: inter ? "18" : "", cessA: "0", cessN: "0" }],
        tot: { taxable: taxable, cgst: cg, sgst: cg, igst: igst, cess: 0, cessN: 0, other: 0, total: EWB.r2(taxable + cg * 2 + igst) },
        transporterId: "", transporterName: "", distance: dist, autoDistance: dist, mode: "Road", vehicleType: "Regular", genAt: gen, validFrom: gen, validUntil: EWB.validUntil(gen, days),
        partB: [{ mode: "Road", vehicleNo: ["KA01AB1234", "TN09CD4321", "MH12EF9876"][i], docNo: "", docDate: "", from: x[5], fromState: x[7], at: gen, by: from, reason: "First Time" }] });
    });
    s.seeded = true;
  };

  /* ---------- activity history of one e-Way Bill (shown on the print page and in the PDF) ---------- */
  EWB.history = function (e, S) {
    var h = [];
    h.push({ t: e.genAt, act: "E-Way Bill generated", by: e.by, det: e.docType + " " + e.docNo + ", " + e.distance + " km, Total Rs. " + EWB.money(e.tot.total) });
    (e.partB || []).forEach(function (p, i) { h.push({ t: p.at, act: p.reason === "First Time" ? "Part-B entered" : "Vehicle / Part-B updated", by: p.by, det: (p.reason || "") + ": " + p.mode + " " + (p.mode === "Road" ? p.vehicleNo : p.docNo) + (p.from ? " from " + p.from : "") + (p.cewb ? " (CEWB " + p.cewb + ")" : "") }); });
    (e.extensions || []).forEach(function (x) { h.push({ t: x.at, act: "Validity extended", by: e.by, det: x.reason + " at " + x.place + "; " + x.km + " km remaining; valid until " + EWB.fmtDate(x.newUntil) }); });
    if (S) (S.audit || []).forEach(function (a) { if (a.ref === e.no && (a.action === "Printed" || a.action === "Transporter updated")) h.push({ t: a.t, act: a.action === "Printed" ? "E-Way Bill printed" : "Transporter updated", by: e.other ? e.to.gstin : e.by, det: "" }); });
    if (e.status === "Cancelled") h.push({ t: e.cancelAt || e.genAt, act: "E-Way Bill cancelled", by: e.by, det: e.cancelReason || "" });
    if (e.status === "Rejected") h.push({ t: e.rejectAt || e.genAt, act: "E-Way Bill rejected", by: e.other ? e.to.gstin : e.by, det: e.rejectRemarks || "" });
    return h.sort(function (a, b) { return a.t - b.t; });
  };

  /* ---------- filing status (read from the GST Portal Simulator) ---------- */
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  EWB.nonFilerBlock = function (acc, nowTs) {
    if (!R.BLOCK_NON_FILERS || acc.source !== "gst") return null;
    var filed = (EWB.lsGet("gstFiledReturnsTraining", []) || []).filter(function (x) { return x.status === "Filed" && /3B|CMP/i.test(x.form || ""); }).map(function (x) { return x.period; });
    var now = new Date(nowTs || Date.now()), reg = acc.registeredOn ? new Date(acc.registeredOn) : null, due = [];
    for (var i = 1; i <= 4; i++) {
      var m = new Date(now.getFullYear(), now.getMonth() - i, 1), dueDate = new Date(m.getFullYear(), m.getMonth() + 1, 20, 23, 59);
      if (dueDate > now) continue;
      if (reg && new Date(m.getFullYear(), m.getMonth() + 1, 0, 23, 59) < reg) continue;       // period ended before registration
      due.push(MON[m.getMonth()] + " " + m.getFullYear());
    }
    if (due.length >= 2 && filed.indexOf(due[0]) < 0 && filed.indexOf(due[1]) < 0) return due[1] + " and " + due[0];
    return null;
  };
})(window);

/* generic round seal used in the headers (the national emblem itself is NOT reproduced) */
window.EWB.SEAL = '<svg class="ewb-seal" viewBox="0 0 46 52" aria-hidden="true"><circle cx="23" cy="24" r="21" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2"/><circle cx="23" cy="24" r="6" fill="#fff" fill-opacity=".92"/><g stroke="#fff" stroke-opacity=".9" stroke-width="1.6">' + (function(){var s="";for(var i=0;i<24;i++){var a=i*Math.PI/12;s+='<line x1="'+(23+8*Math.cos(a)).toFixed(1)+'" y1="'+(24+8*Math.sin(a)).toFixed(1)+'" x2="'+(23+18*Math.cos(a)).toFixed(1)+'" y2="'+(24+18*Math.sin(a)).toFixed(1)+'"/>';}return s;})() + '</g><text x="23" y="50" font-size="5.5" text-anchor="middle" fill="#fff" font-family="Arial">TRAINING</text></svg>';
