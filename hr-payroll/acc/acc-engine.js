/* Dot Ecosystem Accounts Lab — a Tally-STYLE double-entry practice engine (independent training tool; not affiliated with or a copy of Tally Solutions' software).
 * Pure functions, integer fils, no DOM/storage. Group structure follows Tally's published list of 28 predefined groups (15 primary + 13 sub-groups).
 * UAE VAT 5% is a rule parameter (Needs Review: sources read were secondary). Every function returns a NEW book; the input is never mutated. */
(function (root) {
  'use strict';
  const req = (typeof require === 'function' && typeof module === 'object');
  const Engine = req ? require('../uae/uae-engine.js') : root.UaeEngine;
  const { Money, D } = Engine;
  const DAYMS = 86400000;
  const RULES = { vatBp: 500, vatNote: 'UAE VAT standard rate 5% (secondary sources; FTA pages not read) — Needs Review', vatRegThresholdAed: 375000, vatVoluntaryAed: 187500, trnDigits: 15 };

  /* ------- predefined groups: [name, parent, nature, side-of-report, affectsGross] ------- */
  const PRIMARY = [
    ['Branch / Divisions', 'liabilities', 'bs', false], ['Capital Account', 'liabilities', 'bs', false], ['Current Assets', 'assets', 'bs', false], ['Current Liabilities', 'liabilities', 'bs', false],
    ['Direct Expenses', 'expenses', 'pl', true], ['Direct Incomes', 'income', 'pl', true], ['Fixed Assets', 'assets', 'bs', false], ['Indirect Expenses', 'expenses', 'pl', false],
    ['Indirect Incomes', 'income', 'pl', false], ['Investments', 'assets', 'bs', false], ['Loans (Liability)', 'liabilities', 'bs', false], ['Misc. Expenses (ASSET)', 'assets', 'bs', false],
    ['Purchase Accounts', 'expenses', 'pl', true], ['Sales Accounts', 'income', 'pl', true], ['Suspense A/c', 'liabilities', 'bs', false]];
  const SUB = [['Bank Accounts', 'Current Assets'], ['Bank OD A/c', 'Loans (Liability)'], ['Cash-in-hand', 'Current Assets'], ['Deposits (Asset)', 'Current Assets'], ['Duties & Taxes', 'Current Liabilities'],
    ['Loans & Advances (Asset)', 'Current Assets'], ['Provisions', 'Current Liabilities'], ['Reserves & Surplus', 'Capital Account'], ['Secured Loans', 'Loans (Liability)'], ['Stock-in-hand', 'Current Assets'],
    ['Sundry Creditors', 'Current Liabilities'], ['Sundry Debtors', 'Current Assets'], ['Unsecured Loans', 'Loans (Liability)']];
  const VOUCHER_TYPES = { contra: { key: 'F4', label: 'Contra' }, payment: { key: 'F5', label: 'Payment' }, receipt: { key: 'F6', label: 'Receipt' }, journal: { key: 'F7', label: 'Journal' },
    sales: { key: 'F8', label: 'Sales' }, purchase: { key: 'F9', label: 'Purchase' }, creditNote: { key: 'Ctrl+F8', label: 'Credit Note' }, debitNote: { key: 'Ctrl+F9', label: 'Debit Note' } };
  const PL_LEDGER = 'Profit & Loss A/c';
  const TAX_BASE_GROUPS = ['Sales Accounts', 'Direct Incomes', 'Indirect Incomes', 'Purchase Accounts', 'Direct Expenses', 'Indirect Expenses', 'Fixed Assets'];

  const clone = (o) => JSON.parse(JSON.stringify(o));
  /* Strict AED parser: numbers or strings ("1,234.50"), at most 2 decimals, like a Tally amount field. Throws on anything else. */
  function parseAed(x) {
    if (typeof x === 'string') { const t = x.replace(/[\s,]/g, ''); if (!/^-?\d+(\.\d{1,2})?$/.test(t)) throw new Error('Invalid AED amount'); const neg = t[0] === '-'; const [i, f] = t.replace('-', '').split('.'); const v = Number(i) * 100 + Number((f || '').padEnd(2, '0')); if (!Number.isSafeInteger(v)) throw new Error('Invalid AED amount'); return neg ? -v : v; }
    if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error('Invalid AED amount'); const v = x * 100; if (Math.abs(v - Math.round(v)) > 1e-6) throw new Error('Invalid AED amount'); return Math.round(v);
  }
  const ok = (o) => Object.assign({ ok: true }, o), fail = (code, error, hint) => ({ ok: false, code, error, hint: hint || '' });
  const ci = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const dn = (s) => Math.round(D.parse(s) / DAYMS);

  function newBook(opts) {
    opts = opts || {}; const y = opts.year || 2026;
    const groups = PRIMARY.map(p => ({ name: p[0], parent: null, nature: p[1], section: p[2], affectsGross: p[3], predefined: true }))
      .concat(SUB.map(s => { const par = PRIMARY.find(p => p[0] === s[1]); return { name: s[0], parent: s[1], nature: par[1], section: par[2], affectsGross: false, predefined: true }; }));
    return { company: { name: opts.name || 'Practice Company LLC', trn: opts.trn || '', currency: 'AED', fyStart: opts.fyStart || (y + '-01-01'), fyEnd: opts.fyEnd || (y + '-12-31'), vatRegistered: opts.vatRegistered !== false, closingStockFils: null },
      groups, ledgers: [{ name: 'Cash', group: 'Cash-in-hand', openingFils: 0, openingSide: 'Dr', predefined: true }, { name: PL_LEDGER, group: null, special: 'pl', openingFils: 0, openingSide: 'Cr', predefined: true }],
      vouchers: [], counters: {}, seq: 0, audit: [] };
  }

  /* ------- structure helpers ------- */
  const groupOf = (b, name) => b.groups.find(g => ci(g.name, name)) || null;
  const ledgerOf = (b, name) => b.ledgers.find(l => ci(l.name, name)) || null;
  function ancestry(b, gname) { const out = []; let g = groupOf(b, gname); let n = 0; while (g && n++ < 20) { out.push(g.name); g = g.parent ? groupOf(b, g.parent) : null; } return out; }
  const primaryOf = (b, gname) => { const a = ancestry(b, gname); return a.length ? a[a.length - 1] : null; };
  const inGroup = (b, ledger, gname) => !!ledger && !!ledger.group && ancestry(b, ledger.group).some(x => ci(x, gname));
  const isCashBank = (b, l) => inGroup(b, l, 'Cash-in-hand') || inGroup(b, l, 'Bank Accounts') || inGroup(b, l, 'Bank OD A/c');
  const natureOf = (b, l) => l.special === 'pl' ? 'liabilities' : (groupOf(b, l.group) || {}).nature;
  const normalSide = (nature) => (nature === 'assets' || nature === 'expenses') ? 'Dr' : 'Cr';

  function createGroup(b, g) {
    const name = String(g.name || '').trim(); if (!name) return fail('NAME_REQUIRED', 'Group name is required');
    if (groupOf(b, name) || ledgerOf(b, name)) return fail('DUPLICATE_NAME', 'A group or ledger named "' + name + '" already exists', 'Names are unique across groups and ledgers, like in Tally.');
    let nature, section, affectsGross = false, parent = null;
    if (g.parent) { const p = groupOf(b, g.parent); if (!p) return fail('UNKNOWN_PARENT', 'Parent group not found'); parent = p.name; nature = p.nature; section = p.section; affectsGross = p.affectsGross; }
    else { if (!['assets', 'liabilities', 'income', 'expenses'].includes(g.nature)) return fail('NATURE_REQUIRED', 'A primary group needs a nature: assets, liabilities, income or expenses'); nature = g.nature; section = (nature === 'income' || nature === 'expenses') ? 'pl' : 'bs'; affectsGross = !!g.affectsGross && section === 'pl'; }
    const nb = clone(b); nb.groups.push({ name, parent, nature, section, affectsGross, predefined: false }); return ok({ book: nb });
  }
  function createLedger(b, l) {
    const name = String(l.name || '').trim(); if (!name) return fail('NAME_REQUIRED', 'Ledger name is required');
    if (groupOf(b, name) || ledgerOf(b, name)) return fail('DUPLICATE_NAME', 'A group or ledger named "' + name + '" already exists');
    const g = groupOf(b, l.group); if (!g) return fail('GROUP_REQUIRED', 'Choose the group this ledger belongs under', 'The group decides where the ledger appears in the Balance Sheet or Profit & Loss.');
    let fils = 0; try { fils = parseAed(l.openingAed || 0); } catch (e) { return fail('INVALID_AMOUNT', 'Opening balance is not a valid amount'); }
    if (fils < 0) return fail('INVALID_AMOUNT', 'Enter the opening balance as a positive amount and choose Dr or Cr');
    const side = l.openingSide === 'Cr' ? 'Cr' : 'Dr';
    if (fils > 0 && (g.section === 'pl')) return fail('OPENING_ON_PL_GROUP', 'Income and expense ledgers cannot carry an opening balance', 'Profit & Loss accounts start from zero each year; last year\'s result lives in the Profit & Loss A/c ledger.');
    if (l.trn && !/^\d{15}$/.test(String(l.trn))) return fail('INVALID_TRN', 'A UAE TRN has 15 digits', 'Use a fictional 15-digit number.');
    const led = { name, group: g.name, openingFils: fils, openingSide: side, trn: l.trn || '', vatKind: ['output', 'input'].includes(l.vatKind) ? l.vatKind : null, vatTreatment: ['standard', 'zero', 'exempt', 'out-of-scope'].includes(l.vatTreatment) ? l.vatTreatment : (TAX_BASE_GROUPS.some(x => ancestry(b, g.name).includes(x)) ? 'standard' : 'out-of-scope'), predefined: false };
    if (led.vatKind && !inGroup(b, led, 'Duties & Taxes')) return fail('VAT_LEDGER_GROUP', 'A VAT ledger belongs under Duties & Taxes');
    const nb = clone(b); nb.ledgers.push(led); return ok({ book: nb });
  }
  function deleteLedger(b, name) {
    const l = ledgerOf(b, name); if (!l) return fail('UNKNOWN_LEDGER', 'Ledger not found'); if (l.predefined) return fail('PREDEFINED', 'Cash and Profit & Loss A/c cannot be deleted');
    if (b.vouchers.some(v => v.lines.some(x => ci(x.ledger, l.name)))) return fail('LEDGER_IN_USE', 'This ledger has vouchers; delete or alter them first', 'Tally also refuses to delete a ledger that has transactions.');
    const nb = clone(b); nb.ledgers = nb.ledgers.filter(x => !ci(x.name, name)); return ok({ book: nb });
  }
  function setClosingStock(b, aed) { let f; try { f = parseAed(aed); } catch (e) { return fail('INVALID_AMOUNT', 'Closing stock must be a valid amount'); } if (f < 0) return fail('INVALID_AMOUNT', 'Closing stock cannot be negative'); const nb = clone(b); nb.company.closingStockFils = f; return ok({ book: nb }); }

  /* ------- balances ------- */
  const signedOpening = (l) => l.openingSide === 'Cr' ? -l.openingFils : l.openingFils; // Dr positive
  const lineSigned = (x) => x.side === 'Dr' ? x.amountFils : -x.amountFils;
  function movement(b, ledgerName, from, to) { let dr = 0, cr = 0; b.vouchers.forEach(v => { if (from && v.date < from) return; if (to && v.date > to) return; v.lines.forEach(x => { if (ci(x.ledger, ledgerName)) { if (x.side === 'Dr') dr += x.amountFils; else cr += x.amountFils; } }); }); return { dr, cr }; }
  function balanceAt(b, ledgerName, date) { const l = ledgerOf(b, ledgerName); if (!l) return null; const m = movement(b, l.name, null, date); return signedOpening(l) + m.dr - m.cr; } // Dr positive
  const side = (n) => n >= 0 ? 'Dr' : 'Cr';

  /* ------- voucher validation ------- */
  function toLines(b, v) {
    const out = [], errs = [];
    (v.lines || []).forEach((x, i) => {
      const l = ledgerOf(b, x.ledger); if (!l) { errs.push({ code: 'UNKNOWN_LEDGER', msg: 'Line ' + (i + 1) + ': ledger "' + (x.ledger || '') + '" does not exist', hint: 'Create it first under Masters, like Tally\'s "Create Ledger".' }); return; }
      if (x.side !== 'Dr' && x.side !== 'Cr') { errs.push({ code: 'SIDE_REQUIRED', msg: 'Line ' + (i + 1) + ': choose Dr or Cr' }); return; }
      let f; try { f = x.aed !== undefined ? parseAed(x.aed) : x.amountFils; if (!Number.isInteger(f)) throw new Error('x'); } catch (e) { errs.push({ code: 'INVALID_AMOUNT', msg: 'Line ' + (i + 1) + ': amount is not valid' }); return; }
      if (!(f > 0)) { errs.push({ code: 'INVALID_AMOUNT', msg: 'Line ' + (i + 1) + ': amount must be greater than zero', hint: 'Remove empty lines.' }); return; }
      out.push({ ledger: l.name, side: x.side, amountFils: f, bankDate: x.bankDate || null });
    });
    return { lines: out, errs };
  }
  function vatExpected(b, lines, treatmentSides, kind) { // sum of standard-rated lines
    let base = 0; lines.forEach(x => { const l = ledgerOf(b, x.ledger); if (l && x.side === treatmentSides && l.vatTreatment === 'standard' && l.group && TAX_BASE_GROUPS.some(g => inGroup(b, l, g))) base += x.amountFils; });
    return Money.divRound(base * RULES.vatBp, 10000);
  }
  function validateVoucher(b, v, ignoreId) {
    const errors = [], warnings = []; const E = (code, msg, hint) => errors.push({ code, msg, hint: hint || '' });
    if (!VOUCHER_TYPES[v.type]) return { errors: [{ code: 'UNKNOWN_TYPE', msg: 'Unknown voucher type' }], warnings, lines: [] };
    if (D.parse(v.date) === null) E('INVALID_DATE', 'Enter a valid date (YYYY-MM-DD)');
    else if (v.date < b.company.fyStart || v.date > b.company.fyEnd) E('DATE_OUT_OF_YEAR', 'Date ' + v.date + ' is outside the financial year ' + b.company.fyStart + ' to ' + b.company.fyEnd, 'Tally only accepts dates inside the current financial year of the company.');
    const t = toLines(b, v); t.errs.forEach(e => errors.push(e)); const lines = t.lines;
    if ((v.lines || []).length < 2) E('TOO_FEW_LINES', 'A voucher needs at least two lines', 'Double entry: every transaction affects at least two accounts.');
    const dr = lines.filter(x => x.side === 'Dr').reduce((a, x) => a + x.amountFils, 0), cr = lines.filter(x => x.side === 'Cr').reduce((a, x) => a + x.amountFils, 0);
    if (!errors.length && dr !== cr) E('NOT_BALANCED', 'Debit ' + Money.fmt(dr) + ' and credit ' + Money.fmt(cr) + ' differ by ' + Money.fmt(Math.abs(dr - cr)), 'Total debits must equal total credits before a voucher can be accepted.');
    if (!errors.length || lines.length) {
      const L = (x) => ledgerOf(b, x.ledger); const cb = (x) => isCashBank(b, L(x)); const g = (x, n) => inGroup(b, L(x), n); const drs = lines.filter(x => x.side === 'Dr'), crs = lines.filter(x => x.side === 'Cr');
      if (lines.some(x => g(x, 'Stock-in-hand'))) E('STOCK_LEDGER_VOUCHER', 'Stock-in-hand ledgers cannot be used in vouchers here', 'Opening stock is the ledger\'s opening balance; closing stock is entered under Stock valuation.');
      if (lines.some(x => L(x).special === 'pl') && v.type !== 'journal') E('PL_ONLY_JOURNAL', 'Profit & Loss A/c can only be adjusted through a Journal');
      switch (v.type) {
        case 'contra': if (lines.some(x => !cb(x))) E('CONTRA_ONLY_CASH_BANK', 'Contra entries are only between Cash and Bank ledgers', 'Cash deposited, cash withdrawn, bank-to-bank transfers. Anything else is a Payment, Receipt or Journal.'); break;
        case 'payment':
          if (!crs.some(cb)) E('PAYMENT_NEEDS_CASH_BANK_CR', 'A Payment must credit a Cash or Bank ledger (money goes out)', 'Which account does the money leave from?');
          if (drs.some(cb)) E('PAYMENT_BANK_ON_DEBIT', 'A Cash/Bank ledger cannot be debited in a Payment', 'Moving money between your own cash and bank is a Contra.'); break;
        case 'receipt':
          if (!drs.some(cb)) E('RECEIPT_NEEDS_CASH_BANK_DR', 'A Receipt must debit a Cash or Bank ledger (money comes in)', 'Which account does the money enter?');
          if (crs.some(cb)) E('RECEIPT_BANK_ON_CREDIT', 'A Cash/Bank ledger cannot be credited in a Receipt', 'Moving money between your own cash and bank is a Contra.'); break;
        case 'journal': if (lines.some(cb)) E('JOURNAL_NO_CASH_BANK', 'Cash and Bank ledgers cannot be used in a Journal', 'Journals are for non-cash adjustments: accruals, provisions, depreciation, payroll postings.'); break;
        case 'sales':
          if (!drs.some(x => g(x, 'Sundry Debtors') || cb(x))) E('SALES_NEEDS_PARTY', 'A Sales voucher debits the customer (Sundry Debtors) or Cash/Bank for a cash sale');
          if (drs.some(x => !(g(x, 'Sundry Debtors') || cb(x)))) E('SALES_DR_PARTY_ONLY', 'Only the customer or Cash/Bank can be debited in a Sales voucher');
          if (!crs.some(x => g(x, 'Sales Accounts'))) E('SALES_NEEDS_SALES_LEDGER', 'Credit a ledger under Sales Accounts');
          if (crs.some(x => g(x, 'Purchase Accounts'))) E('SALES_CR_NOT_PURCHASE', 'A Purchase Accounts ledger cannot be credited in a Sales voucher'); break;
        case 'purchase':
          if (!crs.some(x => g(x, 'Sundry Creditors') || cb(x))) E('PURCHASE_NEEDS_PARTY', 'A Purchase voucher credits the supplier (Sundry Creditors) or Cash/Bank for a cash purchase');
          if (crs.some(x => !(g(x, 'Sundry Creditors') || cb(x)))) E('PURCHASE_CR_PARTY_ONLY', 'Only the supplier or Cash/Bank can be credited in a Purchase voucher');
          if (!drs.some(x => g(x, 'Purchase Accounts') || g(x, 'Fixed Assets'))) E('PURCHASE_NEEDS_PURCHASE_LEDGER', 'Debit a ledger under Purchase Accounts (or Fixed Assets for an asset)'); break;
        case 'creditNote':
          if (!crs.some(x => g(x, 'Sundry Debtors') || cb(x))) E('CN_NEEDS_PARTY', 'A Credit Note credits the customer (sales return)');
          if (!drs.some(x => g(x, 'Sales Accounts'))) E('CN_NEEDS_SALES_LEDGER', 'A Credit Note debits a Sales Accounts ledger (the sale is reversed)'); break;
        case 'debitNote':
          if (!drs.some(x => g(x, 'Sundry Creditors') || cb(x))) E('DN_NEEDS_PARTY', 'A Debit Note debits the supplier (purchase return)');
          if (!crs.some(x => g(x, 'Purchase Accounts'))) E('DN_NEEDS_PURCHASE_LEDGER', 'A Debit Note credits a Purchase Accounts ledger (the purchase is reversed)'); break;
      }
      if (!errors.length) { // VAT cross-checks and cash warnings
        const sum = (arr, kind) => arr.filter(x => (L(x).vatKind === kind)).reduce((a, x) => a + x.amountFils, 0); const near = (a, c) => Math.abs(a - c) <= 1;
        const chk = (exp, act, label) => { if (exp > 0 && act === 0) warnings.push({ code: 'VAT_MISSING', msg: label + ': taxable lines but no VAT ledger line; expected ' + Money.fmt(exp) }); else if (!near(exp, act) && (exp > 0 || act > 0)) warnings.push({ code: 'VAT_MISMATCH', msg: label + ': VAT line is ' + Money.fmt(act) + ' but 5% of the standard-rated lines is ' + Money.fmt(exp) }); };
        if (v.type === 'sales') chk(vatExpected(b, lines, 'Cr'), sum(crs, 'output'), 'Output VAT');
        if (v.type === 'purchase') chk(vatExpected(b, lines, 'Dr'), sum(drs, 'input'), 'Input VAT');
        if (v.type === 'creditNote') chk(vatExpected(b, lines, 'Dr'), sum(drs, 'output'), 'Output VAT reversal');
        if (v.type === 'debitNote') chk(vatExpected(b, lines, 'Cr'), sum(crs, 'input'), 'Input VAT reversal');
        const cashLines = crs.filter(x => inGroup(b, L(x), 'Cash-in-hand'));
        cashLines.forEach(x => { const others = b.vouchers.filter(o => o.id !== ignoreId); const tmp = clone(b); tmp.vouchers = others; const bal = balanceAt(tmp, x.ledger, v.date); const out = cashLines.filter(y => y.ledger === x.ledger).reduce((a, y) => a + y.amountFils, 0); const inn = drs.filter(y => y.ledger === x.ledger).reduce((a, y) => a + y.amountFils, 0); if (bal + inn - out < 0) warnings.push({ code: 'NEGATIVE_CASH', msg: x.ledger + ' would go negative (' + Money.fmt(bal + inn - out) + ') on ' + v.date, hint: 'Cash in hand cannot be less than zero: check the date or an earlier receipt.' }); });
      }
    }
    return { errors, warnings, lines };
  }

  function stamp(opts) { return (opts && opts.now) || new Date().toISOString(); }
  function postVoucher(b, v, opts) {
    opts = opts || {}; const r = validateVoucher(b, v); if (r.errors.length) return { ok: false, code: r.errors[0].code, error: r.errors[0].msg, hint: r.errors[0].hint, errors: r.errors, warnings: r.warnings };
    const nb = clone(b); const num = v.number ? String(v.number) : String((nb.counters[v.type] || 0) + 1);
    if (nb.vouchers.some(o => o.type === v.type && o.number === num)) return { ok: false, code: 'DUPLICATE_NUMBER', error: VOUCHER_TYPES[v.type].label + ' voucher number ' + num + ' is already used', hint: 'Leave the number empty for automatic numbering.', errors: [], warnings: [] };
    nb.counters[v.type] = Math.max(nb.counters[v.type] || 0, /^\d+$/.test(num) ? Number(num) : 0); nb.seq += 1; const id = 'V' + nb.seq;
    const rec = { id, type: v.type, number: num, date: v.date, narration: String(v.narration || ''), reference: String(v.reference || ''), lines: r.lines, createdBy: opts.user || 'student', createdAt: stamp(opts) };
    nb.vouchers.push(rec); nb.audit.push({ at: stamp(opts), user: opts.user || 'student', action: 'post', voucherId: id, reason: '' }); return { ok: true, book: nb, voucher: rec, warnings: r.warnings };
  }
  function alterVoucher(b, id, v, opts) {
    opts = opts || {}; const old = b.vouchers.find(x => x.id === id); if (!old) return fail('UNKNOWN_VOUCHER', 'Voucher not found');
    const probe = clone(b); probe.vouchers = probe.vouchers.filter(x => x.id !== id); const r = validateVoucher(probe, Object.assign({}, v, { type: old.type }), id);
    if (r.errors.length) return { ok: false, code: r.errors[0].code, error: r.errors[0].msg, hint: r.errors[0].hint, errors: r.errors, warnings: r.warnings };
    const nb = clone(b); const i = nb.vouchers.findIndex(x => x.id === id); const rec = Object.assign({}, nb.vouchers[i], { date: v.date, narration: String(v.narration || ''), reference: String(v.reference || ''), lines: r.lines });
    nb.audit.push({ at: stamp(opts), user: opts.user || 'student', action: 'alter', voucherId: id, before: clone(nb.vouchers[i]), after: clone(rec), reason: opts.reason || '' }); nb.vouchers[i] = rec; return ok({ book: nb, voucher: rec, warnings: r.warnings });
  }
  function deleteVoucher(b, id, opts) {
    opts = opts || {}; const old = b.vouchers.find(x => x.id === id); if (!old) return fail('UNKNOWN_VOUCHER', 'Voucher not found'); const nb = clone(b); nb.vouchers = nb.vouchers.filter(x => x.id !== id);
    nb.audit.push({ at: stamp(opts), user: opts.user || 'student', action: 'delete', voucherId: id, before: clone(old), reason: opts.reason || '' }); return ok({ book: nb });
  }
  function setBankDate(b, voucherId, lineIndex, date) {
    const v = b.vouchers.find(x => x.id === voucherId); if (!v || !v.lines[lineIndex]) return fail('UNKNOWN_VOUCHER', 'Voucher line not found'); if (!inGroup(b, ledgerOf(b, v.lines[lineIndex].ledger), 'Bank Accounts')) return fail('NOT_BANK', 'Only bank ledger lines are reconciled');
    if (date && D.parse(date) === null) return fail('INVALID_DATE', 'Invalid bank date'); const nb = clone(b); nb.vouchers.find(x => x.id === voucherId).lines[lineIndex].bankDate = date || null; return ok({ book: nb });
  }

  /* ------- reports ------- */
  function dayBook(b, o) { o = o || {}; const rows = b.vouchers.filter(v => (!o.from || v.date >= o.from) && (!o.to || v.date <= o.to) && (!o.types || o.types.includes(v.type))).slice().sort((a, c) => a.date.localeCompare(c.date) || (dn(a.date) - dn(c.date)) || a.id.localeCompare(c.id, undefined, { numeric: true }));
    return rows.map(v => ({ id: v.id, date: v.date, type: v.type, number: v.number, narration: v.narration, particulars: Array.from(new Set(v.lines.slice().sort((a, c) => (a.side === c.side ? 0 : a.side === 'Dr' ? -1 : 1)).map(x => x.ledger))), debitFils: v.lines.filter(x => x.side === 'Dr').reduce((a, x) => a + x.amountFils, 0), creditFils: v.lines.filter(x => x.side === 'Cr').reduce((a, x) => a + x.amountFils, 0) })); }
  function ledgerVouchers(b, name, from, to) {
    const l = ledgerOf(b, name); if (!l) return fail('UNKNOWN_LEDGER', 'Ledger not found');
    const start = from ? balanceAt(Object.assign({}, b, { vouchers: b.vouchers.filter(v => v.date < from) }), l.name, '9999-12-31') : signedOpening(l); let run = start; const rows = [];
    b.vouchers.filter(v => (!from || v.date >= from) && (!to || v.date <= to)).slice().sort((a, c) => a.date.localeCompare(c.date) || a.id.localeCompare(c.id, undefined, { numeric: true })).forEach(v => {
      const mine = v.lines.filter(x => ci(x.ledger, l.name)); if (!mine.length) return; const others = Array.from(new Set(v.lines.filter(x => !ci(x.ledger, l.name)).map(x => x.ledger)));
      const dr = mine.filter(x => x.side === 'Dr').reduce((a, x) => a + x.amountFils, 0), cr = mine.filter(x => x.side === 'Cr').reduce((a, x) => a + x.amountFils, 0); run += dr - cr;
      rows.push({ id: v.id, date: v.date, type: v.type, number: v.number, particulars: others.join(', '), debitFils: dr, creditFils: cr, balanceFils: run, balanceSide: side(run) }); });
    const dr = rows.reduce((a, r) => a + r.debitFils, 0), cr = rows.reduce((a, r) => a + r.creditFils, 0);
    return ok({ ledger: l.name, group: l.group, openingFils: Math.abs(start), openingSide: side(start), rows, debitFils: dr, creditFils: cr, closingFils: Math.abs(run), closingSide: side(run) });
  }
  function ledgerRows(b, from, to) { // opening / dr / cr / closing per ledger (Dr positive)
    return b.ledgers.map(l => { const startSigned = from ? signedOpening(l) + movement(b, l.name, null, prevDay(from)).dr - movement(b, l.name, null, prevDay(from)).cr : signedOpening(l); const m = movement(b, l.name, from, to);
      return { ledger: l, nature: natureOf(b, l), primary: l.special === 'pl' ? PL_LEDGER : primaryOf(b, l.group), openingSigned: startSigned, dr: m.dr, cr: m.cr, closingSigned: startSigned + m.dr - m.cr }; });
  }
  const prevDay = (iso) => new Date((dn(iso) - 1) * DAYMS).toISOString().slice(0, 10);
  function groupSummary(b, gname, from, to) {
    const g = groupOf(b, gname); if (!g) return fail('UNKNOWN_GROUP', 'Group not found'); const rows = ledgerRows(b, from || null, to || null).filter(r => r.ledger.group && ancestry(b, r.ledger.group).some(x => ci(x, g.name)));
    const children = b.groups.filter(x => x.parent && ci(x.parent, g.name)).map(c => { const s = groupSummary(b, c.name, from, to); return { name: c.name, openingSigned: s.openingSigned, dr: s.dr, cr: s.cr, closingSigned: s.closingSigned }; });
    const direct = rows.filter(r => ci(r.ledger.group, g.name)).map(r => ({ name: r.ledger.name, openingSigned: r.openingSigned, dr: r.dr, cr: r.cr, closingSigned: r.closingSigned }));
    const all = rows; return ok({ group: g.name, children, ledgers: direct, openingSigned: all.reduce((a, r) => a + r.openingSigned, 0), dr: all.reduce((a, r) => a + r.dr, 0), cr: all.reduce((a, r) => a + r.cr, 0), closingSigned: all.reduce((a, r) => a + r.closingSigned, 0) });
  }
  const BS_ORDER = ['Capital Account', 'Loans (Liability)', 'Current Liabilities', 'Branch / Divisions', 'Suspense A/c', 'Fixed Assets', 'Investments', 'Current Assets', 'Misc. Expenses (ASSET)'];
  function trialBalance(b, o) {
    o = o || {}; const from = o.from || b.company.fyStart, to = o.to || b.company.fyEnd; const rows = ledgerRows(b, from, to); const out = [];
    const order = PRIMARY.map(p => p[0]).concat(b.groups.filter(g => !g.parent && !g.predefined).map(g => g.name));
    order.forEach(pn => { const rs = rows.filter(r => r.primary === pn); if (!rs.length) return; const op = rs.reduce((a, r) => a + r.openingSigned, 0), dr = rs.reduce((a, r) => a + r.dr, 0), cr = rs.reduce((a, r) => a + r.cr, 0), cl = op + dr - cr; out.push({ name: pn, openingSigned: op, dr, cr, closingSigned: cl }); });
    const pl = rows.find(r => r.ledger.special === 'pl'); if (pl) out.push({ name: PL_LEDGER, openingSigned: pl.openingSigned, dr: pl.dr, cr: pl.cr, closingSigned: pl.closingSigned });
    const openingDiff = out.reduce((a, r) => a + r.openingSigned, 0); // should be 0 when opening balances were entered correctly
    const totals = { debitFils: out.filter(r => r.closingSigned > 0).reduce((a, r) => a + r.closingSigned, 0), creditFils: out.filter(r => r.closingSigned < 0).reduce((a, r) => a - r.closingSigned, 0) };
    const diff = totals.debitFils - totals.creditFils; if (diff !== 0) { out.push({ name: 'Difference in opening balances', openingSigned: -openingDiff, dr: 0, cr: 0, closingSigned: -diff, synthetic: true }); }
    const t2 = { debitFils: out.filter(r => r.closingSigned > 0).reduce((a, r) => a + r.closingSigned, 0), creditFils: out.filter(r => r.closingSigned < 0).reduce((a, r) => a - r.closingSigned, 0) };
    return ok({ from, to, rows: out, totals: t2, openingDifferenceFils: openingDiff, balanced: t2.debitFils === t2.creditFils });
  }
  function profitAndLoss(b, o) {
    o = o || {}; const from = o.from || b.company.fyStart, to = o.to || b.company.fyEnd; const rows = ledgerRows(b, from, to);
    const net = (pn) => rows.filter(r => r.primary === pn).reduce((a, r) => a + (r.dr - r.cr), 0); // Dr positive
    const stockOpen = rows.filter(r => r.ledger.group && inGroup(b, r.ledger, 'Stock-in-hand')).reduce((a, r) => a + r.openingSigned, 0);
    const stockSet = b.company.closingStockFils !== null && b.company.closingStockFils !== undefined; const stockClose = stockSet ? b.company.closingStockFils : stockOpen;
    const sales = -net('Sales Accounts'), purchases = net('Purchase Accounts'), directExp = net('Direct Expenses'), directInc = -net('Direct Incomes'), indirectExp = net('Indirect Expenses'), indirectInc = -net('Indirect Incomes');
    const gross = sales + directInc + stockClose - stockOpen - purchases - directExp; const netProfit = gross + indirectInc - indirectExp;
    const lines = (pn, sign) => rows.filter(r => r.primary === pn && (r.dr - r.cr) !== 0).map(r => ({ name: r.ledger.name, fils: sign * (r.dr - r.cr) }));
    return ok({ from, to, stockSet, openingStockFils: stockOpen, closingStockFils: stockClose, salesFils: sales, purchasesFils: purchases, directExpensesFils: directExp, directIncomesFils: directInc, grossProfitFils: gross, indirectExpensesFils: indirectExp, indirectIncomesFils: indirectInc, netProfitFils: netProfit,
      detail: { sales: lines('Sales Accounts', -1), purchases: lines('Purchase Accounts', 1), directExpenses: lines('Direct Expenses', 1), directIncomes: lines('Direct Incomes', -1), indirectExpenses: lines('Indirect Expenses', 1), indirectIncomes: lines('Indirect Incomes', -1) },
      note: stockSet ? '' : 'Closing stock has not been valued: closing stock is taken as equal to opening stock.' });
  }
  function balanceSheet(b, o) {
    o = o || {}; const asOf = o.asOf || b.company.fyEnd; const rows = ledgerRows(b, b.company.fyStart, asOf); const pl = profitAndLoss(b, { from: b.company.fyStart, to: asOf });
    const liab = [], assets = [], warnings = [];
    const stockLedgerBook = rows.filter(r => r.ledger.group && inGroup(b, r.ledger, 'Stock-in-hand')).reduce((a, r) => a + r.closingSigned, 0);
    const addGroup = (pn) => { const rs = rows.filter(r => r.primary === pn && r.ledger.special !== 'pl'); if (!rs.length) return; let net = rs.reduce((a, r) => a + r.closingSigned, 0); if (pn === 'Current Assets') net += pl.closingStockFils - stockLedgerBook; const nat = (groupOf(b, pn) || {}).nature;
      let toAssets = nat === 'assets'; if (pn === 'Suspense A/c' || pn === 'Branch / Divisions') toAssets = net > 0; const val = toAssets ? net : -net; (toAssets ? assets : liab).push({ name: pn, fils: val });
      rs.forEach(r => { const nm = r.closingSigned; if (r.ledger.group && !inGroup(b, r.ledger, 'Stock-in-hand') && nm !== 0 && ((nat === 'assets' && nm < 0) || (nat === 'liabilities' && nm > 0)) && pn !== 'Suspense A/c' && pn !== 'Branch / Divisions') warnings.push({ code: 'OPPOSITE_BALANCE', ledger: r.ledger.name, msg: r.ledger.name + ' has a ' + side(nm) + ' balance, opposite to its group', hint: 'A customer with a credit balance is an advance received; a supplier with a debit balance is an advance paid. Check the entries.' }); }); };
    BS_ORDER.forEach(addGroup); b.groups.filter(g => !g.parent && !g.predefined && g.section === 'bs').forEach(g => addGroup(g.name));
    const plLedger = rows.find(r => r.ledger.special === 'pl'); const retained = plLedger ? -plLedger.closingSigned : 0; liab.push({ name: PL_LEDGER, fils: retained + pl.netProfitFils, detail: { openingFils: retained, currentFils: pl.netProfitFils } });
    let L = liab.reduce((a, x) => a + x.fils, 0), A = assets.reduce((a, x) => a + x.fils, 0); let openingDifferenceFils = 0;
    if (A !== L) { openingDifferenceFils = A - L; (openingDifferenceFils > 0 ? liab : assets).push({ name: 'Difference in opening balances', fils: Math.abs(openingDifferenceFils), synthetic: true }); L = liab.reduce((a, x) => a + x.fils, 0); A = assets.reduce((a, x) => a + x.fils, 0); }
    return ok({ asOf, liabilities: liab, assets, totalLiabilitiesFils: L, totalAssetsFils: A, differenceFils: A - L, balanced: A === L, openingDifferenceFils, netProfitFils: pl.netProfitFils, warnings });
  }
  function vatSummary(b, o) {
    o = o || {}; const from = o.from || b.company.fyStart, to = o.to || b.company.fyEnd; let outV = 0, inV = 0, stdSales = 0, zeroSales = 0, exemptSales = 0, stdPurch = 0;
    b.ledgers.forEach(l => { const m = movement(b, l.name, from, to); if (l.vatKind === 'output') outV += m.cr - m.dr; if (l.vatKind === 'input') inV += m.dr - m.cr;
      if (l.group && inGroup(b, l, 'Sales Accounts')) { const n = m.cr - m.dr; if (l.vatTreatment === 'standard') stdSales += n; else if (l.vatTreatment === 'zero') zeroSales += n; else if (l.vatTreatment === 'exempt') exemptSales += n; }
      if (l.group && inGroup(b, l, 'Purchase Accounts') && l.vatTreatment === 'standard') stdPurch += m.dr - m.cr; });
    const expectedOut = Money.divRound(stdSales * RULES.vatBp, 10000), expectedIn = Money.divRound(stdPurch * RULES.vatBp, 10000);
    return ok({ from, to, outputVatFils: outV, inputVatFils: inV, netPayableFils: outV - inV, standardSalesFils: stdSales, zeroRatedSalesFils: zeroSales, exemptSalesFils: exemptSales, standardPurchasesFils: stdPurch, expectedOutputFils: expectedOut, expectedInputFils: expectedIn,
      outputDifferenceFils: outV - expectedOut, inputDifferenceFils: inV - expectedIn, note: RULES.vatNote });
  }
  function bankReconciliation(b, ledgerName, statementDate) {
    const l = ledgerOf(b, ledgerName); if (!l || !inGroup(b, l, 'Bank Accounts')) return fail('NOT_BANK', 'Choose a ledger under Bank Accounts'); if (D.parse(statementDate) === null) return fail('INVALID_DATE', 'Statement date required');
    const book = balanceAt(b, l.name, statementDate); const unclearedDr = [], unclearedCr = [];
    b.vouchers.filter(v => v.date <= statementDate).forEach(v => v.lines.forEach((x, i) => { if (!ci(x.ledger, l.name)) return; if (x.bankDate && x.bankDate <= statementDate) return; (x.side === 'Dr' ? unclearedDr : unclearedCr).push({ id: v.id, index: i, date: v.date, number: v.number, type: v.type, amountFils: x.amountFils }); }));
    const dr = unclearedDr.reduce((a, x) => a + x.amountFils, 0), cr = unclearedCr.reduce((a, x) => a + x.amountFils, 0);
    return ok({ ledger: l.name, statementDate, bookBalanceFils: book, unclearedDeposits: unclearedDr, unclearedPayments: unclearedCr, bankBalanceFils: book - dr + cr, steps: ['Balance as per books ' + Money.fmt(book) + ' (Dr positive)', 'Less deposits not yet credited by the bank ' + Money.fmt(dr), 'Add payments not yet debited by the bank ' + Money.fmt(cr), 'Balance as per bank = ' + Money.fmt(book - dr + cr)] });
  }
  function checkBook(b) { // integrity checks used by tests and the UI "health" box
    const issues = []; const tb = trialBalance(b); if (!tb.balanced) issues.push('Trial balance does not balance'); if (tb.openingDifferenceFils !== 0) issues.push('Opening balances differ by ' + Money.fmt(Math.abs(tb.openingDifferenceFils)) + ' (Dr − Cr): the opening Trial Balance must be equal'); const bs = balanceSheet(b); if (!bs.balanced) issues.push('Balance sheet does not balance by ' + Money.fmt(bs.differenceFils));
    b.vouchers.forEach(v => { const dr = v.lines.filter(x => x.side === 'Dr').reduce((a, x) => a + x.amountFils, 0), cr = v.lines.filter(x => x.side === 'Cr').reduce((a, x) => a + x.amountFils, 0); if (dr !== cr) issues.push('Voucher ' + v.id + ' is unbalanced'); });
    return { ok: issues.length === 0, issues, openingDifferenceFils: tb.openingDifferenceFils };
  }
  const api = { parseAed, RULES, PRIMARY, SUB, VOUCHER_TYPES, PL_LEDGER, newBook, createGroup, createLedger, deleteLedger, setClosingStock, groupOf, ledgerOf, ancestry, primaryOf, inGroup, isCashBank, normalSide, balanceAt, validateVoucher, postVoucher, alterVoucher, deleteVoucher, setBankDate,
    dayBook, ledgerVouchers, groupSummary, trialBalance, profitAndLoss, balanceSheet, vatSummary, bankReconciliation, checkBook, vatExpected };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AccEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
