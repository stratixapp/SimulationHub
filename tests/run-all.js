/* =====================================================================
   SimulatorHub regression suite  —  run:  node tests/run-all.js
   No npm packages needed (plain Node 18+). Loads the real simulator code
   in a sandbox and checks, for EVERY shipment mode:
     1. Job values -> every document's autofill passes that document's own validation
     2. Every enumerable Job value (ports, countries, units, payment terms ...) is accepted by every document dropdown
     3. Job-level validators (format, positive, Invoice Value = Σ items, Gross = Σ item weights, Net <= Gross)
     4. Logistics -> TCOS bridge: ports/units/packages/currency/incoterms map exactly (never to a wrong port)
     5. A bridged Job passes TCOS's own deep validation for Sea/Air x Export/Import
   Exit code 0 = all green, 1 = at least one failure.
   ===================================================================== */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const LS = path.join(ROOT, 'logistics-simulator') + path.sep, TC = path.join(ROOT, 'tcos', 'js') + path.sep;
let FAILS = 0, CHECKS = 0;
const fail = (m) => { FAILS++; console.log('  FAIL  ' + m); };
const ok = (m) => { CHECKS++; console.log('  ok    ' + m); };
const mk = () => { const sb = { console, setTimeout, clearTimeout, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, sessionStorage: { getItem() { return null; }, setItem() {} },
  document: { getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {} }, navigator: {}, location: { search: '', href: '' } };
  sb.window = sb; sb.self = sb; vm.createContext(sb); return sb; };
const load = (sb, dir, f) => vm.runInContext(fs.readFileSync(dir + f, 'utf8') + '\n', sb, { filename: f });

/* ---------- Logistics simulator sandbox ---------- */
const L = mk();
['documents-data.js', 'air-patches.js', 'job-engine.js', 'workflow-rules.js', 'customs-forms-config.js', 'bill-of-lading-forms-config.js', 'multi-consistency.js', 'field-references.js'].forEach(f => load(L, LS, f));
vm.runInContext(`this.DC=DOCUMENT_CONFIGS;this.JF=JOB_FIELD_MAP;this.JI=JOB_ITEM_FIELD_MAP;this.INDIA=INDIA_LOADING_PORTS;this.DISCH=DISCHARGE_PORTS_BY_COUNTRY;
 this.skValidateJobConsistency=skValidateJobConsistency;this.skValidateJobFieldValue=skValidateJobFieldValue;this.skNormalizeJobValue=skNormalizeJobValue;`, L);
const eng = fs.readFileSync(LS + 'engine.js', 'utf8');
vm.runInContext(eng.match(/const SK_POSITIVE_LABEL_RE[\s\S]*?\nfunction skNumberMustBePositive\(f\)\{[\s\S]*?\n\}/)[0] + '\nthis.skNumberMustBePositive=skNumberMustBePositive;', L);
const ov = (o) => (o || []).map((x) => (typeof x === 'object' ? x.value : x));

function sampleJob(mode, tier) {
  const air = /^Air/.test(mode);
  const pol = L.INDIA.find((p) => p.type === (air ? 'air' : 'sea')).name, dp = L.DISCH['UAE'].find((p) => p.type === (air ? 'air' : 'sea')).name;
  return { jobId: 'SKL-2026-00001', status: 'in-progress', autofillTier: tier, fields: {
    mode, origin: 'Cochin, India', destination: 'UAE', sellerName: 'Meridian Exports Pvt. Ltd.', sellerAddress: 'Plot 14, MIDC Industrial Area, Pune', sellerCountry: 'India', sellerGSTIN: '27AABCT4521K1ZM', sellerIEC: 'AABCT4521K', sellerPAN: 'AABCT4521K', sellerPhone: '+91 98200 12345', sellerEmail: 'exports@meridian.co.in', authorizedSignatory: 'Priya Sharma',
    buyerName: 'Nordic Trading GmbH', buyerAddress: 'Hafenstrasse 22, 20457 Hamburg', buyerGSTIN: '07XYZAB5678G1Z2', buyerIEC: 'AABCT4521K', buyerPhone: '+49 40 123456', buyerEmail: 'procurement@nordictrading.de',
    poNumber: '88213', quantity: '500', grossWeight: '2100', invoiceValue: '42500', currency: 'USD', paymentTerms: 'Letter of Credit', expectedShipmentDate: '2026-12-01', incoterm: 'FOB',
    portOfLoading: pol, portOfDischargeCountry: 'UAE', portOfDischarge: dp, containerNo: 'MSKU1234567', containerCompany: 'Maersk Line', vesselName: air ? 'Emirates SkyCargo' : 'MSC Aria', voyageNo: air ? 'EK544' : 'V221E', flightDate: '2026-12-01', aircraftType: 'Boeing 777F', aircraftRegistration: 'A6-EFA', carrierName: air ? 'Emirates SkyCargo' : 'Mediterranean Shipping Company (MSC)',
    vehicleNumber: 'KL07AB1234', sealNo: 'SL-994231', deliveryChallanNo: 'MPM/DC/2026/00734', ewayBillNo: '351122334455', lorryReceiptNo: 'SRC/LR/2026/018842', driverName: 'Mr. Joseph Thomas', freightAmount: '42000', loadingCharge: '2500', unloadingCharge: '2500', warehouseName: 'Malabar Distribution RDC', warehouseCode: 'BLR-RDC-01', warehouseManagerName: 'Mr. Suresh Gowda',
    items: [{ product: 'Cotton T-Shirts', description: '100% combed cotton, crew neck, assorted sizes', productCode: 'BP-COTTON-01', hsCode: '61091000', quantity: '5000', unit: 'PCS', unitPrice: '8.50', discount: '0', weight: '2100', countryOfManufacture: 'India', brandModel: 'MER-CT-2026', netWeight: '1980', packageType: 'Cartons', manufacturerDetails: 'Meridian Exports Pvt. Ltd., Pune', batchNo: 'PCM2609A', mfgDate: '2026-09-01', expDate: '2028-08-31', isDangerousGoods: 'Yes', unNumber: 'UN1090', hazardClass: '3', packingGroup: 'II', flashpoint: '-20°C', tankType: 'T14', emsCode: 'F-E, S-D' }] } };
}

console.log('\n[1] Job autofill -> document validation (6 modes x all applicable documents, DG item = Yes)');
const MODES = ['Sea Export', 'Sea Import', 'Air Export', 'Air Import', 'Road / Domestic', 'Warehouse Transfer'];
let p1 = 0, docsChecked = 0;
for (const mode of MODES) {
  const ctx = L.skBuildJobContextFromData(sampleJob(mode, 'full'));
  for (const [slug, cfg] of Object.entries(L.DC)) {
    if (!L.skIsDocumentApplicableForMode(slug, mode)) continue; docsChecked++;
    const fd = L.skApplyContextAutofill(cfg, {}, JSON.parse(JSON.stringify(ctx)));
    (cfg.steps || []).forEach((st, si) => (st.fields || []).forEach((f) => {
      if (f.type === 'table') { (fd[f.name] || []).forEach((r) => (f.columns || []).forEach((c) => { const v = r[c.key]; if (v === undefined || v === '') return;
        const cp = f.cellPatterns && f.cellPatterns[c.key]; if (cp && !new RegExp(cp.pattern).test(String(v).trim())) { p1++; fail(`${mode} ${slug} step${si + 1} ${f.name}.${c.key}="${v}" !~ ${cp.pattern}`); }
        if (Array.isArray(c.options) && c.options.length && !ov(c.options).includes(v)) { p1++; fail(`${mode} ${slug} ${f.name}.${c.key}="${v}" not in options`); } })); return; }
      const v = fd[f.name]; if (v === undefined || v === '' || f.hidden) return; if (f.showIf) { try { if (!f.showIf(fd)) return; } catch (e) {} }
      if (f.pattern && !new RegExp(f.pattern).test(String(v).trim())) { p1++; fail(`${mode} ${slug} step${si + 1} ${f.name}="${v}" !~ ${f.pattern}`); }
      if (Array.isArray(f.options) && f.options.length && !ov(f.options).includes(v)) { p1++; fail(`${mode} ${slug} step${si + 1} ${f.name}="${v}" not in dropdown`); }
      if (f.type === 'number' && f.required && L.skNumberMustBePositive(f) && !(parseFloat(v) > 0)) { p1++; fail(`${mode} ${slug} ${f.name}="${v}" not positive`); }
    }));
  }
}
if (!p1) ok(`${docsChecked} (mode x document) combinations, 0 autofill rejects`);

console.log('\n[2] Every enumerable Job value is accepted by every document dropdown / pattern');
const byCtx = {}; const add = (k, o) => (byCtx[k] = byCtx[k] || []).push(o);
for (const [slug, cfg] of Object.entries(L.DC)) (cfg.steps || []).forEach((st) => (st.fields || []).forEach((f) => {
  if (f.type === 'table') { (f.columns || []).forEach((c) => c.contextKey && add(c.contextKey, { slug, label: f.label + '/' + c.label, options: c.options, pattern: f.cellPatterns && f.cellPatterns[c.key] && f.cellPatterns[c.key].pattern })); return; }
  if (f.contextKey) add(f.contextKey, { slug, label: f.label, options: f.options, pattern: f.pattern }); }));
const sweep = (key, values, tag) => (byCtx[key] || []).forEach((o) => { const bad = values.filter((v) => (o.options && o.options.length && !ov(o.options).includes(v)) || (o.pattern && !new RegExp(o.pattern).test(v)));
  if (bad.length) fail(`${tag} ${key} :: ${o.slug} "${o.label}" rejects ${bad.length}/${values.length} e.g. ${bad.slice(0, 2).join(' ; ')}`); });
const allPorts = L.INDIA.map((p) => p.name); Object.values(L.DISCH).forEach((a) => a.forEach((p) => allPorts.push(p.name)));
const before2 = FAILS; sweep('txn.portOfLoading', allPorts, 'PORT'); sweep('txn.portOfDischarge', allPorts, 'PORT'); sweep('txn.destinationCountry', Object.keys(L.DISCH), 'COUNTRY');
L.JF.forEach((f) => f.options && f.contextKey && sweep(f.contextKey, f.options, 'OPT')); L.JI.forEach((f) => f.options && f.contextKey && sweep(f.contextKey, f.options, 'ITEMOPT'));
if (FAILS === before2) ok(`${allPorts.length} ports, ${Object.keys(L.DISCH).length} countries and every Job dropdown option accepted everywhere`);

console.log('\n[3] Job-level validators');
const F = (k) => L.JF.find((x) => x.key === k), I = (k) => L.JI.find((x) => x.key === k);
const t = (cond, msg) => (cond ? ok(msg) : fail(msg));
t(L.skNormalizeJobValue(F('vehicleNumber'), ' kl-07 ab-1234 ') === 'KL07AB1234', 'vehicle number normalized (hyphens/spaces/case)');
t(!L.skValidateJobFieldValue(F('vehicleNumber'), 'kl-07-ab-1234', 'Road / Domestic'), 'hyphenated vehicle number accepted');
t(!!L.skValidateJobFieldValue(F('vehicleNumber'), 'ABC', 'Road / Domestic'), 'bad vehicle number rejected');
t(!!L.skValidateJobFieldValue(F('voyageNo'), 'V221E', 'Air Export') && !L.skValidateJobFieldValue(F('voyageNo'), 'AI508', 'Air Export') && !L.skValidateJobFieldValue(F('voyageNo'), 'V221E', 'Sea Export'), 'voyage/flight pattern is mode-aware');
t(!!L.skValidateJobFieldValue(I('hsCode'), '6109') && !L.skValidateJobFieldValue(I('hsCode'), '61091000'), 'HS code must be 8 digits');
t(!!L.skValidateJobFieldValue(I('unNumber'), '1090') && !L.skValidateJobFieldValue(I('unNumber'), 'un1090'), 'UN number must be UN + 4 digits (case-insensitive input)');
t(!!L.skValidateJobFieldValue(I('quantity'), '0') && !!L.skValidateJobFieldValue(I('unitPrice'), '-3') && !!L.skValidateJobFieldValue(F('grossWeight'), '0'), 'zero / negative numbers rejected');
t(!!L.skValidateJobFieldValue(F('sellerPhone'), '12') && !L.skValidateJobFieldValue(F('sellerPhone'), '+91 98200 12345'), 'phone format');
const items1 = [{ quantity: '5000', unitPrice: '8.50', discount: '0', weight: '2100', netWeight: '1980' }];
t(L.skValidateJobConsistency({ invoiceValue: '42500', grossWeight: '2100' }, items1, 'Sea Export').length === 0, 'consistent Job passes');
t(L.skValidateJobConsistency({ invoiceValue: '40000', grossWeight: '2100' }, items1, 'Sea Export').some((x) => x.key === 'invoiceValue'), 'Invoice Value != Σ items is caught');
t(L.skValidateJobConsistency({ invoiceValue: '42500', grossWeight: '8500' }, items1, 'Sea Export').some((x) => x.key === 'grossWeight'), 'Gross Weight != Σ item weights is caught');
t(L.skValidateJobConsistency({ invoiceValue: '42500', grossWeight: '2100' }, [{ ...items1[0], netWeight: '2500' }], 'Sea Export').some((x) => x.key === 'netWeight'), 'Net > Gross is caught');
t(L.skValidateJobConsistency({ invoiceValue: '42450', grossWeight: '2100' }, [{ ...items1[0], discount: '50' }], 'Sea Export').length === 0, 'discount is subtracted from the item total');

/* ---------- TCOS sandbox ---------- */
const T = mk(); load(T, TC, 'data.js'); load(T, TC, 'utils.js'); load(T, TC, 'scrutiny.js');
const ff = fs.readFileSync(TC + 'filingForm.js', 'utf8');
vm.runInContext(ff.match(/const BRIDGE_COUNTRY_ALIASES[\s\S]*?\nfunction beginFilingFromBridge/)[0].replace(/function beginFilingFromBridge$/, '') + '\nthis.B={bridgeMatchPort,bridgeMatchUnit,bridgeMatchPackageType,bridgeMatchOption,bridgeMatchCountry,bridgePanFromGstin,prefill:skTcosPrefillFilingFromJobData};this.LST={INDIAN_PORTS,FOREIGN_PORTS,CURRENCIES,INCOTERMS,UNITS,PACKAGE_TYPES};', T);
const bridgeSrc = fs.readFileSync(path.join(ROOT, 'shared', 'tcos-bridge.js'), 'utf8'); const BS = mk(); vm.runInContext(bridgeSrc, BS);

console.log('\n[4] Logistics -> TCOS vocabulary and ports');
const gap = (name, vals, fn) => { const miss = vals.filter((v) => !fn(v)); miss.length ? fail(`${name}: blank in TCOS for ${miss.join(', ')}`) : ok(`${name}: all ${vals.length} Job values map`); };
gap('currency', F('currency').options, (v) => T.B.bridgeMatchOption(v, T.LST.CURRENCIES)); gap('incoterm', F('incoterm').options, (v) => T.B.bridgeMatchOption(v, T.LST.INCOTERMS));
gap('item unit', I('unit').options, (v) => T.B.bridgeMatchUnit(v)); gap('package type', I('packageType').options, (v) => T.B.bridgeMatchPackageType(v));
let portBad = 0, portN = 0;
L.INDIA.forEach((p) => { portN++; if (T.B.bridgeMatchPort(p.name, T.LST.INDIAN_PORTS) !== p.name) { portBad++; fail(`Indian port "${p.name}" -> "${T.B.bridgeMatchPort(p.name, T.LST.INDIAN_PORTS)}"`); } });
for (const [c, ps] of Object.entries(L.DISCH)) { if (!T.B.bridgeMatchCountry(c)) { portBad++; fail('country not in TCOS: ' + c); }
  ps.forEach((p) => { portN++; const r = T.B.bridgeMatchPort(p.name, T.LST.FOREIGN_PORTS, c); if (!r || !r.toLowerCase().startsWith(p.name.toLowerCase()) || r !== T.B.bridgeMatchPort(p.name, T.LST.FOREIGN_PORTS)) { portBad++; fail(`foreign port ${c}: "${p.name}" -> "${r}"`); } }); }
if (!portBad) ok(`${portN} ports map to themselves (no fuzzy mismatches)`);
['Kandla', 'Ennore', 'Tuticorin', 'Vizhinjam', 'Cochin'].forEach((n) => t(T.B.bridgeMatchPort(n, T.LST.INDIAN_PORTS) === '', `free text "${n}" stays blank (never a wrong port)`));

console.log('\n[5] Bridged Job passes TCOS deep validation');
const snap = BS.DotBridge.buildJobSnapshot;
[['Sea Export', 'Germany'], ['Air Export', 'UAE'], ['Sea Import', 'China'], ['Air Import', 'Japan']].forEach(([mode, country]) => {
  const air = /^Air/.test(mode), imp = /Import/.test(mode), type = imp ? 'import' : 'export';
  const ind = L.INDIA.filter((p) => p.type === (air ? 'air' : 'sea')).map((p) => p.name), fo = (L.DISCH[country] || []).filter((p) => p.type === (air ? 'air' : 'sea')).map((p) => p.name);
  if (!ind.length || !fo.length) { fail(`${mode}: no ${air ? 'air' : 'sea'} ports to test for ${country}`); return; }
  const j = sampleJob(mode, 'full'); Object.assign(j.fields, imp ? { destination: country, portOfLoading: fo[0], portOfDischargeCountry: 'India', portOfDischarge: ind[0], buyerGSTIN: '27AABCT4521K1ZM', buyerName: 'Meridian Imports Pvt. Ltd.', sellerName: 'Overseas Supplier Ltd.', sellerCountry: country, sellerGSTIN: '', sellerIEC: '', sellerPAN: '' } : { destination: country, portOfLoading: ind[0], portOfDischargeCountry: country, portOfDischarge: fo[0] });
  const filing = { type, party: {}, counterparty: {}, shipment: {}, invoice: {}, items: [], packages: {} }; T.B.prefill(filing, type, snap(j));
  const errs = T.tcosDeepErrors ? vm.runInContext('tcosDeepErrors', T)(filing) : [];
  t(errs.length === 0, `${mode} (${country}): TCOS deep errors = ${errs.length ? JSON.stringify(errs) : 'none'}`);
  t(filing.shipment.portOfLoading && filing.shipment.portOfDischarge && filing.shipment.modeOfTransport === (air ? 'Air' : 'Sea'), `${mode}: ports + mode prefilled (${filing.shipment.portOfLoading} -> ${filing.shipment.portOfDischarge})`);
  t(filing.packages.packageType === 'Carton' && filing.items[0].unit === 'PCS', `${mode}: package type + unit carried over`);
  if (imp) t(filing.party.iec === 'AABCT4521K' && filing.party.pan === 'AABCT4521K' && filing.shipment.countryOfOrigin === country, `${mode}: importer IEC/PAN + country of origin (${filing.shipment.countryOfOrigin}) carried over`);
});

console.log('\n[6] TCOS PDF stamp + upload verification (v44, pure logic - the real-browser flow is in tests/ui/tcos_upload_*.js)');
{
  const sb = mk(); sb.TextEncoder = TextEncoder; sb.TextDecoder = TextDecoder; sb.atob = atob; sb.btoa = btoa;
  load(sb, path.join(ROOT, 'shared') + path.sep, 'tcos-bridge.js');
  const D = sb.DotBridge;
  /* a minimal PDF whose Info dictionary carries the stamp, exactly where jsPDF puts it */
  const fakePdf = (info, tamper) => { let st = D.buildStampString(info); if (tamper) st = st.replace(/\|([A-Za-z0-9_-])/, (m, c) => '|' + (c === 'A' ? 'B' : 'A')); return Buffer.from('%PDF-1.3\n1 0 obj\n<</Length 4>>stream\nabcd\nendstream\nendobj\n9 0 obj\n<</Title (x) /Keywords (' + st + ') /Creator (y)>>\nendobj\ntrailer\n%%EOF'); };
  const base = { slug: 'shipping-bill', doc: 'Shipping Bill', type: 'export', ref: 'TRN-SB-2026-123456', user: 'SKELORA2026001', job: 'SKL-2026-00001', final: true, iec: 'AABCT4521K' };
  const lot = { jobId: 'SKL-2026-00001', fields: { mode: 'Sea Export', sellerIEC: 'AABCT4521K', buyerIEC: 'BUYER00001' } };
  const V = (slug, info, ctx, tamper) => D.verifyUpload(slug, D.parsePdfStamp(fakePdf(info, tamper)), ctx || { userLoginId: 'skelora2026001', job: lot });
  t(V('shipping-bill', base).ok, 'valid Shipping Bill stamp accepted (login id compared case-insensitively)');
  t(V('shipping-bill', base).data.ref === 'TRN-SB-2026-123456', 'document number round-trips through the stamp');
  t(V('bill-of-entry', base).code === 'wrong-doc', 'Shipping Bill PDF refused in the Bill of Entry place');
  t(V('shipping-bill', Object.assign({}, base, { slug: 'bill-of-entry', type: 'import' })).code === 'wrong-doc', 'Bill of Entry PDF refused in the Shipping Bill place');
  t(V('shipping-bill', Object.assign({}, base, { user: 'SKELORA2026777' })).code === 'wrong-user', "another student's PDF refused");
  t(V('shipping-bill', Object.assign({}, base, { final: false, need: 'LEO' })).code === 'not-final', 'PDF from before LEO / OOC refused');
  t(V('shipping-bill', Object.assign({}, base, { job: 'SKL-2026-00002' })).code === 'wrong-lot', 'PDF of another Shipment Lot refused');
  t(V('shipping-bill', Object.assign({}, base, { job: '', iec: 'OTHERIEC99' })).code === 'wrong-lot', 'no lot id: different exporter IEC refused');
  t(V('shipping-bill', Object.assign({}, base, { job: '' })).ok, 'no lot id: matching exporter IEC accepted');
  t(V('bill-of-entry', Object.assign({}, base, { slug: 'bill-of-entry', type: 'import', job: '', iec: 'BUYER00001' }), { userLoginId: 'SKELORA2026001', job: { jobId: 'J', fields: { mode: 'Sea Import', buyerIEC: 'BUYER00001' } } }).ok, 'import: importer IEC is compared with the Lot buyer IEC');
  t(V('shipping-bill', base, { userLoginId: 'SKELORA2026001', job: { jobId: 'SKL-2026-00001', fields: { mode: 'Sea Import' } } }).code === 'wrong-direction', 'Export PDF refused for an Import Lot');
  t(V('shipping-bill', base, { userLoginId: 'SKELORA2026001', job: null }).ok, 'free-play (no active Lot) still accepts a valid stamp');
  t(V('shipping-bill', base, null, true).code === 'tampered', 'edited stamp -> checksum failure');
  t(D.verifyUpload('shipping-bill', D.parsePdfStamp(Buffer.from('%PDF-1.4\nplain pdf, no stamp\n')), { userLoginId: 'X' }).code === 'no-stamp', 'PDF without a stamp refused');
  t(D.verifyUpload('shipping-bill', D.parsePdfStamp(Buffer.from('hello world, not a pdf')), { userLoginId: 'X' }).code === 'not-pdf', 'non-PDF refused');
  t(D.verifyUpload('vgm-certificate', D.parsePdfStamp(fakePdf(base)), { userLoginId: 'SKELORA2026001' }).code === 'not-uploadable', 'documents TCOS has no PDF for (VGM) cannot be uploaded');
  t(['shipping-bill', 'bill-of-entry', 'booking-confirmation', 'bill-of-lading-sea', 'air-waybill', 'arrival-notice', 'delivery-order', 'equipment-interchange-receipt', 'proof-of-delivery', 'bank-realization-certificate'].every((k) => D.UPLOADABLE_DOCS[k]) && Object.keys(D.UPLOADABLE_DOCS).length === 10, 'upload list = the 10 documents TCOS produces as stamped PDFs');
  t(Object.keys(D.UPLOADABLE_DOCS).every((k) => L.DC[k]), 'every uploadable slug is a real Logistics document');
}

console.log('\n[7] Guided document order (v50): follows the Recommended Document Workflow, imports have their own chain, prerequisites always first');
{
  const sb = mk(); ['documents-data.js', 'air-patches.js', 'job-engine.js', 'workflow-rules.js', 'customs-forms-config.js', 'bill-of-lading-forms-config.js', 'multi-consistency.js', 'field-references.js'].forEach((f) => load(sb, path.join(ROOT, 'logistics-simulator') + path.sep, f));
  const run = (code) => vm.runInContext(code, sb);
  const order = (slugs, mode) => run('(a,m)=>skTopologicalOrderDocs(a,m,new Set(a))')(slugs, mode);
  const idx = (o, s) => o.indexOf(s);
  const exp = ['proforma-invoice', 'sales-order', 'commercial-invoice', 'packing-list', 'icegate-registration-form', 'booking-confirmation', 'weight-certificate', 'shipping-bill', 'are-1', 'container-load-plan', 'seal-report', 'vehicle-inspection-report', 'delivery-challan', 'lorry-receipt'];
  const eo = order(exp, 'Sea Export');
  t(idx(eo, 'commercial-invoice') === idx(eo, 'sales-order') + 1, 'Sea Export: Commercial Invoice is offered right after the Sales Order');
  t(idx(eo, 'weight-certificate') > idx(eo, 'booking-confirmation'), 'Sea Export: Weight Certificate comes after the Booking Confirmation (its booking number is filled)');
  t(idx(eo, 'shipping-bill') < idx(eo, 'container-load-plan') && idx(eo, 'shipping-bill') < idx(eo, 'seal-report'), 'Sea Export: Shipping Bill is filed before the Container Load Plan / Seal Report (they quote its number)');
  const eo2 = order(exp.slice().reverse(), 'Sea Export');
  t(JSON.stringify(eo2) === JSON.stringify(eo), 'the order does not depend on the order the documents were ticked in');
  if (JSON.stringify(eo2) !== JSON.stringify(eo)) console.log('    A:', eo.join(' > '), '\n    B:', eo2.join(' > '));
  const imp = ['import-invoice', 'import-packing-list', 'insurance-certificate', 'letter-of-credit', 'bill-of-entry', 'delivery-order', 'vehicle-inspection-report', 'lorry-receipt', 'dispatch-note', 'arrival-notice', 'master-bill-of-lading', 'proof-of-delivery'];
  const io = order(imp, 'Sea Import');
  t(idx(io, 'vehicle-inspection-report') > idx(io, 'delivery-order') && idx(io, 'lorry-receipt') > idx(io, 'delivery-order'), 'Sea Import: inland transport documents come AFTER customs clearance / delivery order');
  t(idx(io, 'import-invoice') < idx(io, 'insurance-certificate'), 'Sea Import: import invoice comes before the insurance certificate that quotes it');
  ['Sea Export', 'Sea Import', 'Air Import', 'Warehouse Transfer'].forEach((m) => {
    const all = Object.keys(L.DC), o = order(all, m), pos = {}; o.forEach((x, i) => { pos[x] = i; });
    let bad = 0;
    all.forEach((sl) => { const pre = run('(s,m,k)=>skGetPrerequisites(s,m,k)')(sl, m, new Set(all)) || []; pre.forEach((p0) => { const p = p0 && p0.slug ? p0.slug : p0; if (pos[p] !== undefined && pos[p] > pos[sl]) bad++; }); });
    t(bad === 0, m + ': in the full document set every prerequisite is offered before the document that needs it');
  });
}


console.log('\n[8] v60 - ICEGATE port codes + import closure (five auto-filled documents, return only at Out of Charge)');
{
  const store = {};
  const B = mk(); B.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  B.TextEncoder = TextEncoder; B.TextDecoder = TextDecoder; B.btoa = (x) => Buffer.from(x, 'binary').toString('base64'); B.atob = (x) => Buffer.from(x, 'base64').toString('binary');
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'tcos-bridge.js'), 'utf8'), B);
  const DB = B.DotBridge;
  const t = (c, m) => (c ? ok(m) : fail(m));
  t(DB.portCodeFromName('Mumbai Port') === 'INBOM1', 'Mumbai Port (sea) -> INBOM1, not the air code INBOM4');
  t(DB.portCodeFromName('Mumbai (BOM) Airport') === 'INBOM4', 'Mumbai airport -> INBOM4');
  t(DB.portCodeFromName('Kolkata (CCU) Airport') === 'INCCU4' && DB.portCodeFromName('Kolkata Port (Haldia), West Bengal') === 'INCCU1', 'Kolkata airport -> INCCU4 (never the sea code), Kolkata port -> INCCU1');
  t(!!DB.portCodeFromName('Vizhinjam Port, Kerala'), 'Vizhinjam Port has a customs house code');
  const seaAir = DB.ICEGATE_PORT_CODES.every(([n, c]) => (/airport/i.test(n)) === /4$/.test(c));
  t(seaAir, 'every airport code ends in 4 and every sea code in 1 (no sea/air mix-up)');
  const codes = DB.ICEGATE_PORT_CODES.map((x) => x[1]); t(new Set(codes).size === codes.length, 'no ICEGATE code is used for two different places');
  const mkF = (o) => Object.assign({ id: 'TRN-BOE-2026-231847', type: 'import', createdAt: Date.parse('2026-11-22'), ack: { date: Date.parse('2026-11-22') },
    party: { importerName: 'MERIDIAN IMPORTS PVT LTD', iec: 'AAATK4417F', gstin: '32AAATK4417F1Z5', address: '12 MARINE DRIVE COCHIN' },
    shipment: { portOfLoading: 'Genoa', portOfDischarge: 'Cochin Port (Kochi), Kerala', modeOfTransport: 'Sea' }, invoice: { invoiceNo: 'INV-2026-448120', currency: 'EUR', invoiceValue: '222000', freight: '4000', insurance: '800', incoterm: 'FOB' },
    items: [{ description: 'PUMPS', hsCode: '84137010', qty: '10', unitPrice: '22200', grossWeight: '5200', packages: '4' }], packages: { numberOfPackages: '4', grossWeight: '5200' },
    containers: [{ containerNo: 'CSQU3054383', sealNo: 'SL778812' }], assessment: {}, icegate: {},
    duty: { assessableValue: 20208000, bcdRate: 0.075, bcd: 1515600, swsRate: 0.1, sws: 151560, igstRate: 0.18, igst: 3941350.8, total: 5608510.8 },
    payment: { challanNo: 'CIN2611000231847', amount: 5608510.8, status: 'SUCCESS' }, examination: { required: true, date: '2026-11-24', result: 'PASS' }, ooc: { refNo: 'OOC-481726', date: Date.parse('2026-11-25') },
    timeline: [{ stage: 'ASSESSED', ts: Date.parse('2026-11-22') }, { stage: 'DUTY_PAID', ts: Date.parse('2026-11-23') }] }, o || {});
  const validate = (slug, fd) => { const errs = [];
    L.DC[slug].steps.forEach((st) => (st.fields || []).forEach((f) => {
      if (f.type === 'static' || f.type === 'computed' || (f.showIf && !f.showIf(fd))) return;
      if (f.type === 'table') { const rows = fd[f.name] || []; if (f.required && !rows.some((r) => (f.requiredCols || []).every((c) => r[c] !== undefined && String(r[c]).trim() !== ''))) errs.push(f.name); return; }
      const v = fd[f.name]; if (f.type === 'checkbox') { if (f.required && !v) errs.push(f.name); return; }
      const has = v !== undefined && v !== null && String(v).trim() !== '';
      if (f.required && !has) { errs.push(f.name + ' missing'); return; }
      if (has && f.pattern && !new RegExp(f.pattern).test(String(v).trim())) errs.push(f.name + ' pattern');
      if (has && f.type === 'select' && !ov(f.options).includes(v)) errs.push(f.name + ' option');
      if (has && L.skNumberMustBePositive(f) && !(parseFloat(v) > 0)) errs.push(f.name + ' positive');
    })); return errs; };
  const variants = { 'sea + exam': mkF(), 'sea, no exam': mkF({ examination: { required: false } }), 'CIF USD': mkF({ invoice: { invoiceNo: 'INV-1', currency: 'USD', invoiceValue: '50000', freight: '900', insurance: '100', incoterm: 'CIF' } }) };
  Object.keys(variants).forEach((name) => {
    const data = DB.buildImportCompanionData(variants[name]);
    ['assessment-copy', 'duty-calculation', 'duty-challan', 'examination-report', 'out-of-charge'].forEach((slug) => {
      const e = validate(slug, data[slug]); t(e.length === 0, name + ': ' + slug + ' passes its own Logistics validation' + (e.length ? ' -> ' + e.join(', ') : ''));
    });
  });
  /* completion writes every field and flags the document as fully filled */
  store['skelora_users_v1'] = JSON.stringify([{ id: 'u1', email: 'STU01' }]);
  const done = DB.completeImportClosure('stu01', mkF());
  const prog = JSON.parse(store['skelora_progress_v1_u1'] || '{}');
  t(done.length === 5 && ['assessment-copy', 'duty-calculation', 'duty-challan', 'examination-report', 'out-of-charge'].every((s) => prog[s] && prog[s].status === 'completed' && prog[s].tcosFull), 'closure completes all five documents, each flagged fully filled');
  t(prog['out-of-charge'].formData.oocNumberGenerated === 'OOC-481726', 'Out of Charge keeps ICEGATE\'s own OOC number for later documents');
  const done2 = DB.completeImportClosure('stu01', mkF({ examination: { required: false } }));
  t(done2.length === 4 && done2.indexOf('examination-report') === -1, 'no examination ordered -> no Examination Report');
  /* upload backup finds the filing in the shared ICEGATE storage and fills the same five documents */
  store['icegate_training_state_v1::STU01'] = JSON.stringify({ filings: [mkF()] });
  store['skelora_progress_v1_u1'] = '{}';
  const viaUp = DB.completeCompanions('stu01', { slug: 'bill-of-entry', ref: 'TRN-BOE-2026-231847', co: { oocNo: 'OOC-481726' } });
  t(viaUp.length === 5, 'uploaded Bill of Entry PDF completes the same five documents with full data');
  /* the source of the early-return bug: payment must not close the bridge any more */
  const ep = fs.readFileSync(path.join(TC, 'epayment.js'), 'utf8');
  t(!/markCompleted\('import'/.test(ep), 'duty payment no longer marks the Bill of Entry bridge complete (return happens at Out of Charge)');
  const wf = fs.readFileSync(path.join(TC, 'workflow.js'), 'utf8');
  t(/tcosBridgeImportClosed\(filing\)/.test(wf), 'Out of Charge triggers the closure + return');
}


console.log('\n[9] v60 - standalone ICEGATE: Logistics ID + password opens it, and a filing made WITHOUT the bridge uploads fine');
{
  const store = {};
  const A = mk(); A.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  A.TextEncoder = TextEncoder; A.TextDecoder = TextDecoder; A.btoa = (x) => Buffer.from(x, 'binary').toString('base64'); A.atob = (x) => Buffer.from(x, 'base64').toString('binary');
  vm.runInContext("const REGISTERED_USERS_KEY='icegate_training_registered_users_v1';const DEMO_CREDENTIALS=[{userId:'TRAINING.STUDENT',password:'TRAIN@123'}];", A);
  const app = fs.readFileSync(TC + 'app.js', 'utf8');
  vm.runInContext(app.match(/function loadRegisteredUsers\(\) \{[\s\S]*?\n\}\nfunction saveRegisteredUsers\(list\) \{[\s\S]*?\n\}/)[0] + '\n' + app.match(/function igSkHash[\s\S]*?\nfunction igSkeloraCredential[\s\S]*?\n\}\n/)[0] + '\nthis.cred=igSkeloraCredential;this.hash=igSkHash;', A);
  const t = (c, m) => (c ? ok(m) : fail(m));
  store['skelora_users_v1'] = JSON.stringify([{ id: 'u9', email: 'anu.k', name: 'Anu K', passHash: A.hash('Secret#12') }]);
  const c1 = A.cred('ANU.K', 'Secret#12');
  t(c1 && c1.userId === 'ANU.K' && c1.password === 'Secret#12', 'Logistics Login ID + password signs in to ICEGATE (ID in capitals, any case typed)');
  t(A.cred('anu.k', 'wrong') === null, 'wrong password refused');
  t(A.cred('nobody', 'Secret#12') === null && A.cred('TRAINING.STUDENT', 'x') === null, 'unknown ID refused; practice accounts keep their own passwords');
  t(JSON.parse(store['icegate_training_registered_users_v1']).some((u) => u.userId === 'ANU.K'), 'account is mirrored into ICEGATE\'s user store (same as the bridge hand-off)');
  /* PDF made in a plain ICEGATE session (no bridge, no lot id in the stamp) -> accepted in Logistics for the same student */
  const B = mk(); B.TextEncoder = TextEncoder; B.TextDecoder = TextDecoder; B.btoa = A.btoa; B.atob = A.atob;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared', 'tcos-bridge.js'), 'utf8'), B);
  const D = B.DotBridge;
  const mkPdf = (info) => { const st = D.buildStampString(info); return Buffer.from('%PDF-1.4\n1 0 obj\n<< /Keywords (' + st + ') >>\nendobj\n'); };
  const info = { slug: 'bill-of-entry', doc: 'Bill of Entry', type: 'import', ref: 'TRN-BOE-2026-777001', user: 'ANU.K', job: '', iec: 'AAATK4417F', final: true, co: { oocNo: 'OOC-1' }, ts: 1 };
  const lot = { jobId: 'SKL-2026-00007', fields: { mode: 'Sea Import', buyerIEC: 'AAATK4417F' } };
  const r1 = D.verifyUpload('bill-of-entry', D.parsePdfStamp(mkPdf(info)), { userLoginId: 'anu.k', job: lot });
  t(r1.ok, 'standalone Bill of Entry PDF accepted for the same student (IEC matches the Lot)');
  const r2 = D.verifyUpload('bill-of-entry', D.parsePdfStamp(mkPdf(Object.assign({}, info, { iec: 'ZZZZZ9999Z' }))), { userLoginId: 'anu.k', job: lot });
  t(!r2.ok && r2.code === 'wrong-lot', 'a different IEC than the Lot is still refused, with a clear message');
  const r3 = D.verifyUpload('shipping-bill', D.parsePdfStamp(mkPdf(Object.assign({}, info, { slug: 'shipping-bill', doc: 'Shipping Bill', type: 'export', final: true }))), { userLoginId: 'anu.k', job: { jobId: 'SKL-2026-00008', fields: { mode: 'Sea Export', sellerIEC: 'AAATK4417F' } } });
  t(r3.ok, 'standalone Shipping Bill PDF accepted for the same student');
  const r4 = D.verifyUpload('bill-of-entry', D.parsePdfStamp(mkPdf(Object.assign({}, info, { user: 'OTHER.STUDENT' }))), { userLoginId: 'anu.k', job: lot });
  t(!r4.ok && r4.code === 'wrong-user', 'another student\'s PDF is refused');
}

/* ---------- e-Way Bill simulator (logic + PDF) ---------- */
try { const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'ewb-smoke.js')], { encoding: 'utf8' }); const m = /(\d+) passed, (\d+) failed/.exec(out); CHECKS += m ? +m[1] : 0; ok('e-Way Bill simulator: ' + out.trim().split('\n').pop()); const out2 = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'ewb-ui-sim.js')], { encoding: 'utf8' }); const m2 = /(\d+) passed, (\d+) failed/.exec(out2); CHECKS += m2 ? +m2[1] : 0; ok('e-Way Bill portal screens: ' + out2.trim().split('\n').pop()); const out3 = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'ewb-pages-sim.js')], { encoding: 'utf8' }); const m3 = /(\d+) passed, (\d+) failed/.exec(out3); CHECKS += m3 ? +m3[1] : 0; ok('e-Way Bill registration + login: ' + out3.trim().split('\n').pop()); } catch (e) { fail('e-Way Bill simulator smoke test: ' + String(e.stdout || e.message).trim().split('\n').slice(-3).join(' | ')); }

console.log(`\n${FAILS ? 'FAILED' : 'ALL GREEN'} — ${CHECKS} checks passed, ${FAILS} failed`);
process.exit(FAILS ? 1 : 0);
