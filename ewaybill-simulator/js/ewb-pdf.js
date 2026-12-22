/* =========================================================================
   E-WAY BILL SIMULATOR - PRINT MODEL, CODE 128 BARCODE, PDF
   Needs ../shared/vendor/jspdf.umd.min.js (window.jspdf.jsPDF) for the PDF.
   ========================================================================= */
(function (g) {
  "use strict";
  var EWB = g.EWB, R = g.EWBRules, esc = EWB.esc;

  /* ---------- Code 128 (set C, digits only) ---------- */
  var P = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");
  EWB.code128 = function (digits) {
    digits = String(digits); if (digits.length % 2) digits = "0" + digits;
    var codes = [105], sum = 105;
    for (var i = 0; i < digits.length; i += 2) { var v = +digits.substr(i, 2); codes.push(v); sum += v * (i / 2 + 1); }
    codes.push(sum % 103, 106);
    var bars = []; codes.forEach(function (c) { bars = bars.concat(P[c].split("").map(Number)); });
    return bars; /* alternating bar / space widths, starting with a bar */
  };
  EWB.barcodeSvg = function (digits, h, unit) {
    var bars = EWB.code128(digits), x = 10 * unit, out = "", w = 0; bars.forEach(function (n) { w += n; });
    w = (w + 20) * unit; var cx = 10 * unit;
    bars.forEach(function (n, i) { if (i % 2 === 0) out += '<rect x="' + cx + '" y="0" width="' + n * unit + '" height="' + h + '" fill="#000"/>'; cx += n * unit; });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '"><rect width="' + w + '" height="' + h + '" fill="#fff"/>' + out + "</svg>";
  };

  /* ---------- the print model (one source for the HTML view and the PDF) ---------- */
  EWB.printModel = function (e) {
    var addr = function (a) { return [a.addr1, a.addr2, a.place].filter(Boolean).join(", "); };
    var main = e.items[0] || {}, rows = e.items.map(function (it) {
      var rate = (it.cs ? (+it.cs * 2) : (it.ig || 0)), parts = [it.cs ? it.cs + "+" + it.cs : "0+0", it.ig || 0, it.cessA || 0, it.cessN || 0];
      return { hsn: it.hsn, name: it.name + (it.desc && it.desc !== it.name ? " - " + it.desc : ""), qty: (it.qty ? it.qty + " " + it.unit : "-"), taxable: EWB.money(it.taxable), rate: parts[0] + "+" + parts[1] + "+" + parts[2] + "+" + parts[3] };
    });
    var pb = (e.partB || []).slice().sort(function (a, b) { return a.at - b.at; }).map(function (p) { return { mode: p.mode, veh: p.mode === "Road" ? p.vehicleNo : (p.docNo + (p.docDate ? " & " + EWB.fmtDate(p.docDate) : "")), from: (p.from || "") + (p.fromState ? "" : ""), at: EWB.fmtDT12(p.at), by: p.by, cewb: p.cewb || "", multi: p.multi || "" }; });
    var last = e.partB && e.partB.length ? e.partB[e.partB.length - 1] : null;
    return {
      no: e.no, noSp: EWB.spaced(e.no), genAt: EWB.fmtDT12(e.genAt), genBy: e.by,
      validFrom: e.validFrom ? EWB.fmtDT12(e.validFrom) : "Part-B not updated", validUntil: e.validUntil ? EWB.fmtDT12(e.validUntil) + "" : "Part-B not updated", validDays: e.validUntil ? EWB.validityDays(e.distance, e.vehicleType === "ODC") : 0,
      status: e.status, mode: last ? last.mode : (e.mode || "-"), distance: e.distance, type: e.supplyType + " - " + e.subType, doc: e.docType + " - " + e.docNo + " - " + EWB.fmtDate(e.docDate), transType: e.transType,
      from: { gstin: e.from.gstin, name: e.from.name, place: e.from.place || "", addr: addr(e.from), pin: e.from.pin, state: e.from.state }, to: { gstin: e.to.gstin, name: e.to.name, place: e.to.place || "", addr: addr(e.to), pin: e.to.pin, state: e.to.state },
      rows: rows, mainHsn: main.hsn || "", mainDesc: (main.desc || main.name || ""), valueOfGoods: EWB.money(e.tot.total), tot: e.tot,
      transporter: (e.transporterId ? e.transporterId + " & " + (e.transporterName || "") : "-"), transDoc: last && last.mode !== "Road" ? last.docNo + " & " + EWB.fmtDate(last.docDate) : (e.partB.length && e.partB[0].docNo ? e.partB[0].docNo + " & " + EWB.fmtDate(e.partB[0].docDate) : "-"), partB: pb,
      cancelled: e.status === "Cancelled", rejected: e.status === "Rejected"
    };
  };

  EWB.TERMS = [
    "This e-Way Bill is to be carried by the person in charge of the conveyance (physical copy, or electronic / mapped RFID) and produced on demand for verification (Rule 138A, CGST Rules 2017).",
    "The e-Way Bill is valid only for the period stated above. Validity is 1 day for every 200 km (or part) for regular cargo and 1 day for every 20 km for over-dimensional cargo.",
    "Validity may be extended only through the portal, from 8 hours before to 8 hours after expiry, and not beyond 360 days from the date of generation (Rule 138(10)).",
    "Part-B (vehicle / transport document details) must be furnished before the movement starts. A change of vehicle must be updated on the portal, with the reason.",
    "An e-Way Bill can be cancelled within 24 hours of generation if the goods are not moved or verified in transit (Rule 138(9)). The recipient may reject it within 72 hours or before acceptance.",
    "An e-Way Bill cannot be generated for a document older than 180 days, nor by a taxpayer who has not filed GSTR-3B for two consecutive tax periods (Rule 138E).",
    "Violation of these provisions attracts penalty and detention of goods and conveyance under Section 129 of the CGST Act, 2017. Summarised for training; refer to the Act and Rules for the exact text."
  ];

  /* ---------- PDF ---------- */
  EWB.pdf = function (e, acc, hist) {
    var JS = g.jspdf && g.jspdf.jsPDF; if (!JS) throw new Error("PDF library (jsPDF) did not load.");
    var m = EWB.printModel(e), doc = new JS({ unit: "mm", format: "a4" }), W = 210, L = 12, RGT = 198, CW = RGT - L, y = 0;
    function wm() {
      doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.11 })); doc.setTextColor(200, 0, 0); doc.setFont("helvetica", "bold"); doc.setFontSize(54);
      doc.text("TRAINING DATA", W / 2, 165, { align: "center", angle: 38 }); doc.setFontSize(20); doc.text("NOT A VALID E-WAY BILL", W / 2 + 4, 182, { align: "center", angle: 38 }); doc.restoreGraphicsState(); doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(180, 0, 0); doc.text("TRAINING DATA - generated by the e-Way Bill Training Simulator. Not issued by the Government / NIC / GSTN. Not valid for movement of goods.", W / 2, 292, { align: "center" }); doc.setTextColor(0, 0, 0);
    }
    function page() {
      wm(); y = 14;
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(95, 95, 95); doc.text("Designed and developed by Dot Ecosystem", W / 2, 8.2, { align: "center" }); doc.setTextColor(0, 0, 0);
    }
    function need(h) { if (y + h > 284) { doc.addPage(); page(); } }
    function bar(t) { need(9); doc.setFillColor(228, 228, 228); doc.rect(L, y, CW, 6, "FD"); doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.text(t, L + 2, y + 4.2); y += 6; }
    function cell(x, w, h, label, val, bold) { doc.rect(x, y, w, h); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.text(label, x + 1.5, y + 4); var lw = doc.getTextWidth(label) + 2; doc.setFont("helvetica", bold ? "bold" : "normal"); var t = doc.splitTextToSize(String(val == null ? "" : val), w - lw - 3); doc.text(t, x + lw + 1.5, y + 4); }
    function lines(w, label, val) { doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); var lw = doc.getTextWidth(label) + 2; doc.setFont("helvetica", "normal"); return doc.splitTextToSize(String(val == null ? "" : val), w - lw - 3).length; }
    function line2(l1, v1, l2, v2, h, b1) { h = Math.max(h || 6.5, Math.max(lines(CW / 2, l1, v1), lines(CW / 2, l2, v2)) * 4 + 2.8); need(h); cell(L, CW / 2, h, l1, v1, b1); cell(L + CW / 2, CW / 2, h, l2, v2); y += h; }

    page();
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.text("e-Way Bill", W / 2, y + 8, { align: "center" }); doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text("(Detailed Print)", W / 2, y + 13, { align: "center" });
    // QR code (top right) carrying the EWB number, generator GSTIN, date and the simulator marker
    var Q = EWB.qr(EWB.qrText(e)), qn = Q.length, qs = 25, mod = qs / (qn + 4), qx = RGT - qs, qy = y - 1;
    doc.setFillColor(255, 255, 255); doc.rect(qx, qy, qs, qs, "F"); doc.setFillColor(0, 0, 0);
    for (var qr = 0; qr < qn; qr++) for (var qc = 0; qc < qn; qc++) if (Q[qr][qc]) doc.rect(qx + (qc + 2) * mod, qy + (qr + 2) * mod, mod + 0.02, mod + 0.02, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(6); doc.setTextColor(200, 0, 0); doc.text("TRAINING DATA", qx + qs / 2, qy + qs + 2.6, { align: "center" }); doc.setTextColor(0, 0, 0);
    y += 29;
    if (m.cancelled) { doc.setTextColor(200, 0, 0); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("*** CANCELLED ***", W / 2, y, { align: "center" }); doc.setTextColor(0, 0, 0); y += 5; }
    if (m.rejected) { doc.setTextColor(200, 0, 0); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("*** REJECTED ***", W / 2, y, { align: "center" }); doc.setTextColor(0, 0, 0); y += 5; }

    bar("1. E-WAY BILL Details");
    line2("eWay Bill No: ", m.noSp, "Generated Date: ", m.genAt, 7, true);
    line2("Generated By: ", m.genBy, "Valid From: ", m.validFrom + (m.validDays ? "  [" + e.distance + " Kms]" : ""), 7);
    line2("Mode: ", m.mode, "Valid Until: ", m.validUntil, 7);
    line2("Approx Distance: ", m.distance + " km", "Type: ", m.type, 7);
    line2("Document Details: ", m.doc, "Transaction type: ", m.transType, 7);
    // barcode
    need(28); var bars = EWB.code128(e.no), tw = 0; bars.forEach(function (n) { tw += n; });
    var unit = 0.36, bx = W / 2 - (tw * unit) / 2, cx = bx; doc.setFillColor(0, 0, 0);
    bars.forEach(function (n, i) { if (i % 2 === 0) doc.rect(cx, y + 3, n * unit, 15, "F"); cx += n * unit; });
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.text(e.no, W / 2, y + 22, { align: "center" }); y += 26;

    bar("2. Address Details");
    need(30);
    var hh = 30, half = CW / 2;
    function addrBox(x, title, a, pin, st) {
      doc.rect(x, y, half, hh); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(title, x + 2, y + 4.5);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      var lines = ["GSTIN : " + a.gstin, doc.splitTextToSize(a.name || "", half - 6), "Place : " + (a.place || ""), (a.addr ? doc.splitTextToSize("Address : " + a.addr, half - 6) : ""), "PIN : " + pin + "  State : " + st];
      var yy = y + 9; lines.forEach(function (l) { if (!l) return; doc.text(l, x + 2, yy); yy += Array.isArray(l) ? l.length * 4 : 4.3; });
    }
    addrBox(L, "From", m.from, m.from.pin, m.from.state); addrBox(L + half, "To", m.to, m.to.pin, m.to.state); y += hh;

    bar("3. Goods Details");
    var cols = [[L, 24, "HSN Code"], [L + 24, 74, "Product Name & Desc."], [L + 98, 24, "Quantity"], [L + 122, 30, "Taxable Amount Rs."], [L + 152, CW - 152, "Tax Rate (C+S+I+Cess+Cess Non.Advol)"]];
    function ghead() { need(12); cols.forEach(function (c) { doc.setFillColor(242, 242, 242); doc.rect(c[0], y, c[1], 10, "FD"); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.text(doc.splitTextToSize(c[2], c[1] - 2), c[0] + 1, y + 3.4); }); y += 10; }
    ghead();
    m.rows.forEach(function (r) {
      var nm = doc.splitTextToSize(r.name, 70), h = Math.max(6.5, nm.length * 3.8 + 2.5); if (y + h > 284) { doc.addPage(); page(); ghead(); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(8);
      cols.forEach(function (c) { doc.rect(c[0], y, c[1], h); });
      doc.text(String(r.hsn), cols[0][0] + 1, y + 4); doc.text(nm, cols[1][0] + 1, y + 4); doc.text(doc.splitTextToSize(String(r.qty), 22), cols[2][0] + 1, y + 4); doc.text(r.taxable, cols[3][0] + cols[3][1] - 1.5, y + 4, { align: "right" }); doc.text(r.rate, cols[4][0] + 1, y + 4);
      y += h;
    });
    need(16); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    var t = m.tot, tl = [["Tot. Taxable Amt", t.taxable], ["CGST Amt", t.cgst], ["SGST Amt", t.sgst], ["IGST Amt", t.igst], ["CESS Amt", t.cess], ["CESS Non.Advol Amt", t.cessN], ["Other Amt", t.other], ["Total Inv. Amt", t.total]], tw2 = CW / 8;
    tl.forEach(function (x, i) { doc.rect(L + i * tw2, y, tw2, 11); doc.setFont("helvetica", "normal"); doc.setFontSize(6.6); doc.text(doc.splitTextToSize(x[0], tw2 - 2), L + i * tw2 + 1, y + 3.5); doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.text(EWB.money(x[1]), L + i * tw2 + 1, y + 9.2); });
    y += 11;

    bar("4. Transportation Details");
    line2("Transporter ID & Name: ", m.transporter, "Transporter Doc. No & Date: ", m.transDoc, 7);

    bar("5. Vehicle Details");
    var vc = [[L, 16, "Mode"], [L + 16, 38, "Vehicle / Trans Doc No & Dt."], [L + 54, 36, "From"], [L + 90, 34, "Entered Date"], [L + 124, 30, "Entered By"], [L + 154, 16, "CEWB No. (if any)"], [L + 170, CW - 170, "Multi Vehicle Info (if any)"]];
    need(14); vc.forEach(function (c) { doc.setFillColor(242, 242, 242); doc.rect(c[0], y, c[1], 8, "FD"); doc.setFont("helvetica", "bold"); doc.setFontSize(7); doc.text(doc.splitTextToSize(c[2], c[1] - 1.5), c[0] + 1, y + 3.2); }); y += 8;
    if (!m.partB.length) { doc.rect(L, y, CW, 7); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.text("Part-B not yet updated", L + 2, y + 4.5); y += 7; }
    m.partB.forEach(function (p) {
      need(8); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
      var vals = [p.mode, p.veh, p.from, p.at, p.by, p.cewb, p.multi]; vc.forEach(function (c, i) { doc.rect(c[0], y, c[1], 7); doc.text(doc.splitTextToSize(String(vals[i] || ""), c[1] - 1.5)[0] || "", c[0] + 1, y + 4.5); }); y += 7;
    });

    if (hist && hist.length) {
      y += 2; bar("6. E-Way Bill History");
      var hc = [[L, 34, "Date & Time"], [L + 34, 44, "Activity"], [L + 78, 34, "By"], [L + 112, CW - 112, "Details"]];
      need(12); hc.forEach(function (c) { doc.setFillColor(242, 242, 242); doc.rect(c[0], y, c[1], 6, "FD"); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.text(c[2], c[0] + 1, y + 4); }); y += 6;
      hist.forEach(function (h) {
        var det = doc.splitTextToSize(String(h.det || ""), hc[3][1] - 2), rh = Math.max(6, det.length * 3.4 + 2.4); need(rh + 1);
        doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
        var vals = [EWB.fmtDT12(h.t), h.act, h.by, null]; hc.forEach(function (c, i) { doc.rect(c[0], y, c[1], rh); if (i < 3) doc.text(doc.splitTextToSize(String(vals[i]), c[1] - 2)[0], c[0] + 1, y + 4); else doc.text(det, c[0] + 1, y + 4); }); y += rh;
      });
    }
    y += 5; need(52); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.text("Terms and Conditions", L, y); y += 4; doc.setFont("helvetica", "normal"); doc.setFontSize(7.4);
    EWB.TERMS.forEach(function (tx, i) { var l = doc.splitTextToSize((i + 1) + ". " + tx, CW); need(l.length * 3.2 + 1); doc.text(l, L, y); y += l.length * 3.2 + 0.8; });
    doc.setProperties({ title: "e-Way Bill " + e.no + " (TRAINING DATA)", subject: "Training simulator output - not a valid e-Way Bill", author: "e-Way Bill Training Simulator" });
    return doc;
  };

  /* ---------- on-screen view (same sections as the PDF) ---------- */
  EWB.printHtml = function (e, hist) {
    var m = EWB.printModel(e), t = m.tot;
    return '<div class="prn-doc"><div class="wm">TRAINING DATA<br><span style="font-size:22px">NOT A VALID E-WAY BILL</span></div>' +
      '<div style="text-align:center;font-size:10px;color:#666;margin:-6px 0 2px">Designed and developed by Dot Ecosystem</div>' +
      '<div style="float:right;text-align:center;margin:-2px 0 4px 8px;line-height:1">' + EWB.qrSvg(EWB.qrText(e), 104) + '<div style="font-size:9px;color:#c00;font-weight:700;margin-top:2px">TRAINING DATA</div></div><h3 style="padding-top:26px">e-Way Bill</h3>' + (m.cancelled ? '<div style="text-align:center;color:#c00;font-weight:700">*** CANCELLED ***</div>' : "") + (m.rejected ? '<div style="text-align:center;color:#c00;font-weight:700">*** REJECTED ***</div>' : "") +
      '<div class="sec2">1. E-WAY BILL Details</div><table><tr><td><b>eWay Bill No:</b> <b>' + m.noSp + "</b></td><td><b>Generated Date:</b> " + m.genAt + "</td></tr><tr><td><b>Generated By:</b> " + esc(m.genBy) + "</td><td><b>Valid From:</b> " + m.validFrom + (m.validDays ? " [" + m.distance + " Kms]" : "") + "</td></tr><tr><td><b>Mode:</b> " + esc(m.mode) + "</td><td><b>Valid Until:</b> " + m.validUntil + "</td></tr><tr><td><b>Approx Distance:</b> " + m.distance + " km</td><td><b>Type:</b> " + esc(m.type) + "</td></tr><tr><td><b>Document Details:</b> " + esc(m.doc) + "</td><td><b>Transaction type:</b> " + esc(m.transType) + '</td></tr></table><div class="bc">' + EWB.barcodeSvg(e.no, 56, 1.35) + '<div style="font-size:12px;letter-spacing:1px">' + e.no + "</div></div>" +
      '<div class="sec2">2. Address Details</div><table><tr><td style="width:50%"><b>From</b><br>GSTIN : ' + esc(m.from.gstin) + "<br>" + esc(m.from.name) + "<br>Place : " + esc(m.from.place) + "<br>PIN : " + esc(m.from.pin) + " State : " + esc(m.from.state) + '</td><td><b>To</b><br>GSTIN : ' + esc(m.to.gstin) + "<br>" + esc(m.to.name) + "<br>Place : " + esc(m.to.place) + "<br>PIN : " + esc(m.to.pin) + " State : " + esc(m.to.state) + "</td></tr></table>" +
      '<div class="sec2">3. Goods Details</div><table><tr><th>HSN Code</th><th>Product Name &amp; Desc.</th><th>Quantity</th><th>Taxable Amount Rs.</th><th>Tax Rate (C+S+I+Cess+Cess Non.Advol)</th></tr>' + m.rows.map(function (r) { return "<tr><td>" + esc(r.hsn) + "</td><td>" + esc(r.name) + "</td><td>" + esc(r.qty) + '</td><td style="text-align:right">' + r.taxable + "</td><td>" + r.rate + "</td></tr>"; }).join("") + "</table>" +
      '<table><tr><th>Tot. Taxable Amt</th><th>CGST Amt</th><th>SGST Amt</th><th>IGST Amt</th><th>CESS Amt</th><th>CESS Non.Advol Amt</th><th>Other Amt</th><th>Total Inv. Amt</th></tr><tr>' + [t.taxable, t.cgst, t.sgst, t.igst, t.cess, t.cessN, t.other, t.total].map(function (x) { return "<td><b>" + EWB.money(x) + "</b></td>"; }).join("") + "</tr></table>" +
      '<div class="sec2">4. Transportation Details</div><table><tr><td><b>Transporter ID &amp; Name:</b> ' + esc(m.transporter) + "</td><td><b>Transporter Doc. No &amp; Date:</b> " + esc(m.transDoc) + "</td></tr></table>" +
      '<div class="sec2">5. Vehicle Details</div><table><tr><th>Mode</th><th>Vehicle / Trans Doc No &amp; Dt.</th><th>From</th><th>Entered Date</th><th>Entered By</th><th>CEWB No. (if any)</th><th>Multi Vehicle Info (if any)</th></tr>' +
      (m.partB.length ? m.partB.map(function (p) { return "<tr><td>" + esc(p.mode) + "</td><td>" + esc(p.veh) + "</td><td>" + esc(p.from) + "</td><td>" + p.at + "</td><td>" + esc(p.by) + "</td><td>" + esc(p.cewb) + "</td><td>" + esc(p.multi) + "</td></tr>"; }).join("") : '<tr><td colspan="7">Part-B not yet updated</td></tr>') + "</table>" +
      (hist && hist.length ? '<div class="sec2">6. E-Way Bill History</div><table><tr><th>Date &amp; Time</th><th>Activity</th><th>By</th><th>Details</th></tr>' + hist.map(function (h) { return "<tr><td>" + EWB.fmtDT12(h.t) + "</td><td>" + esc(h.act) + "</td><td>" + esc(h.by) + "</td><td>" + esc(h.det || "") + "</td></tr>"; }).join("") + "</table>" : "") +
      '<div style="margin-top:8px;font-size:10.5px"><b>Terms and Conditions</b><ol style="margin:3px 0 0;padding-left:16px">' + EWB.TERMS.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></div></div>";
  };
})(window);
