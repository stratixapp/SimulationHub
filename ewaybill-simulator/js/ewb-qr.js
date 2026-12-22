/* =========================================================================
   Minimal QR Code encoder (ISO 18004): byte mode, error-correction level M, versions 1-10 (up to 213 bytes).
   EWB.qr(text) -> array of rows of 0/1 (no quiet zone). Draw it with EWB.qrSvg() or in the PDF.
   ========================================================================= */
(function (g) {
  "use strict";
  var EWB = g.EWB;
  /* level M: [total codewords, ecc codewords per block, [blocks of size A, size A], [blocks of size B, size B]] */
  var V = { 1: [26, 10, 1, 16, 0, 0], 2: [44, 16, 1, 28, 0, 0], 3: [70, 26, 1, 44, 0, 0], 4: [100, 18, 2, 32, 0, 0], 5: [134, 24, 2, 43, 0, 0], 6: [172, 16, 4, 27, 0, 0], 7: [196, 18, 4, 31, 0, 0], 8: [242, 22, 2, 38, 2, 39], 9: [292, 22, 3, 36, 2, 37], 10: [346, 26, 4, 43, 1, 44] };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };

  /* GF(256) */
  var EXP = [], LOG = []; (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  function gmul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function rsGen(n) { var p = [1]; for (var i = 0; i < n; i++) { var q = new Array(p.length + 1).fill(0); for (var j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= gmul(p[j], EXP[i]); } p = q; } return p; }
  function rsEnc(data, n) { var gen = rsGen(n), res = new Array(n).fill(0); data.forEach(function (d) { var f = d ^ res[0]; res.shift(); res.push(0); for (var i = 0; i < n; i++) res[i] ^= gmul(gen[i + 1], f); }); return res; }

  function bits(val, len, out) { for (var i = len - 1; i >= 0; i--) out.push((val >>> i) & 1); }
  function bch(val, poly, shift, total) { var v = val << shift; for (var i = total - 1; i >= shift; i--) if ((v >>> i) & 1) v ^= poly << (i - shift); return (val << shift) | v; }

  function build(text) {
    var bytes = unescape(encodeURIComponent(text)).split("").map(function (c) { return c.charCodeAt(0); });
    var ver = 0; for (var v = 1; v <= 10; v++) { var cap = V[v][2] * V[v][3] + V[v][4] * V[v][5], need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (need <= cap * 8) { ver = v; break; } }
    if (!ver) throw new Error("QR text too long (" + bytes.length + " bytes; max 213)");
    var info = V[ver], dataCw = info[2] * info[3] + info[4] * info[5], b = [];
    bits(4, 4, b); bits(bytes.length, ver < 10 ? 8 : 16, b); bytes.forEach(function (x) { bits(x, 8, b); });
    for (var t = 0; t < 4 && b.length < dataCw * 8; t++) b.push(0);
    while (b.length % 8) b.push(0);
    var cw = []; for (var i = 0; i < b.length; i += 8) { var n = 0; for (var k = 0; k < 8; k++) n = (n << 1) | b[i + k]; cw.push(n); }
    for (var pad = 0; cw.length < dataCw; pad++) cw.push(pad % 2 ? 0x11 : 0xec);
    // split into blocks, add ECC, interleave
    var blocks = [], pos = 0; [[info[2], info[3]], [info[4], info[5]]].forEach(function (g2) { for (var j = 0; j < g2[0]; j++) { var d = cw.slice(pos, pos + g2[1]); pos += g2[1]; blocks.push({ d: d, e: rsEnc(d, info[1]) }); } });
    var out = [], maxD = Math.max(info[3], info[5]); for (i = 0; i < maxD; i++) blocks.forEach(function (bl) { if (i < bl.d.length) out.push(bl.d[i]); });
    for (i = 0; i < info[1]; i++) blocks.forEach(function (bl) { out.push(bl.e[i]); });
    var size = 17 + 4 * ver, M = [], F = [];
    for (i = 0; i < size; i++) { M.push(new Array(size).fill(0)); F.push(new Array(size).fill(false)); }
    function set(r, c, val, fn) { M[r][c] = val ? 1 : 0; if (fn) F[r][c] = true; }
    function finder(r0, c0) { for (var r = -1; r <= 7; r++) for (var c = -1; c <= 7; c++) { var rr = r0 + r, cc = c0 + c; if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue; var on = (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4); set(rr, cc, on, true); } }
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0, true); set(i, 6, i % 2 === 0, true); }
    var al = ALIGN[ver]; al.forEach(function (ar) { al.forEach(function (ac) { if ((ar === 6 && ac === 6) || (ar === 6 && ac === al[al.length - 1]) || (ar === al[al.length - 1] && ac === 6)) return; for (var r = -2; r <= 2; r++) for (var c = -2; c <= 2; c++) set(ar + r, ac + c, Math.max(Math.abs(r), Math.abs(c)) !== 1, true); }); });
    set(size - 8, 8, 1, true); // dark module
    // reserve format + version areas
    for (i = 0; i < 9; i++) { F[8][i] = true; F[i][8] = true; } for (i = 0; i < 8; i++) { F[8][size - 1 - i] = true; F[size - 1 - i][8] = true; }
    if (ver >= 7) for (i = 0; i < 6; i++) for (var j2 = 0; j2 < 3; j2++) { F[i][size - 11 + j2] = true; F[size - 11 + j2][i] = true; }
    // place data bits (zig-zag)
    var bitsOut = []; out.forEach(function (x) { bits(x, 8, bitsOut); });
    var idx = 0, up = true; for (var col = size - 1; col > 0; col -= 2) { if (col === 6) col--; for (var n2 = 0; n2 < size; n2++) { var r = up ? size - 1 - n2 : n2; for (var c2 = 0; c2 < 2; c2++) { var cc2 = col - c2; if (F[r][cc2]) continue; M[r][cc2] = idx < bitsOut.length ? bitsOut[idx] : 0; idx++; } } up = !up; }
    var MASKS = [function (r, c) { return (r + c) % 2 === 0; }, function (r) { return r % 2 === 0; }, function (r, c) { return c % 3 === 0; }, function (r, c) { return (r + c) % 3 === 0; }, function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; }, function (r, c) { return (r * c) % 2 + (r * c) % 3 === 0; }, function (r, c) { return ((r * c) % 2 + (r * c) % 3) % 2 === 0; }, function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; }];
    function withMask(mk) {
      var Q = M.map(function (row) { return row.slice(); });
      for (var r = 0; r < size; r++) for (var c = 0; c < size; c++) if (!F[r][c] && MASKS[mk](r, c)) Q[r][c] ^= 1;
      var fmt = bch(0 * 8 + mk, 0x537, 10, 15) ^ 0x5412; // level M = 00
      var put = function (x, y, v) { Q[y][x] = v; }, gb = function (n) { return (fmt >>> n) & 1; }, k;
      for (k = 0; k <= 5; k++) put(8, k, gb(k)); put(8, 7, gb(6)); put(8, 8, gb(7)); put(7, 8, gb(8)); for (k = 9; k < 15; k++) put(14 - k, 8, gb(k));
      for (k = 0; k < 8; k++) put(size - 1 - k, 8, gb(k)); for (k = 8; k < 15; k++) put(8, size - 15 + k, gb(k));
      Q[size - 8][8] = 1;
      if (ver >= 7) { var vi = bch(ver, 0x1f25, 12, 18); for (k = 0; k < 18; k++) { var bt = (vi >>> k) & 1, a = Math.floor(k / 3), bb = k % 3; Q[a][size - 11 + bb] = bt; Q[size - 11 + bb][a] = bt; } }
      return Q;
    }
    function penalty(Q) {
      var p = 0, r, c, run, k;
      for (var dir = 0; dir < 2; dir++) for (r = 0; r < size; r++) { run = 1; for (c = 1; c < size; c++) { var a = dir ? Q[c][r] : Q[r][c], b2 = dir ? Q[c - 1][r] : Q[r][c - 1]; if (a === b2) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
      for (r = 0; r < size - 1; r++) for (c = 0; c < size - 1; c++) { var s = Q[r][c]; if (s === Q[r][c + 1] && s === Q[r + 1][c] && s === Q[r + 1][c + 1]) p += 3; }
      var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      for (dir = 0; dir < 2; dir++) for (r = 0; r < size; r++) for (c = 0; c <= size - 11; c++) { var m1 = true, m2 = true; for (k = 0; k < 11; k++) { var v2 = dir ? Q[c + k][r] : Q[r][c + k]; if (v2 !== pat1[k]) m1 = false; if (v2 !== pat2[k]) m2 = false; } if (m1) p += 40; if (m2) p += 40; }
      var dark = 0; for (r = 0; r < size; r++) for (c = 0; c < size; c++) dark += Q[r][c]; p += Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
      return p;
    }
    var best = null, bp = 1e9; for (var mk = 0; mk < 8; mk++) { var Q = withMask(mk), pn = penalty(Q); if (pn < bp) { bp = pn; best = Q; } }
    return best;
  }
  EWB.qr = build;
  EWB.qrSvg = function (text, px) {
    var Q = build(text), n = Q.length, q = 2, tot = n + q * 2, rects = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (Q[r][c]) rects += '<rect x="' + (c + q) + '" y="' + (r + q) + '" width="1.02" height="1.02"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" viewBox="0 0 ' + tot + " " + tot + '" shape-rendering="crispEdges"><rect width="' + tot + '" height="' + tot + '" fill="#fff"/><g fill="#000">' + rects + "</g></svg>";
  };
  /* what the QR on the printed e-Way Bill carries */
  EWB.qrText = function (e) { return "EWB|" + e.no + "|" + e.by + "|" + EWB.fmtDate(e.genAt) + " " + EWB.fmtTime24(e.genAt).slice(0, 5) + "|TRAINING DATA - SIMULATOR - NOT A VALID E-WAY BILL"; };
})(window);
