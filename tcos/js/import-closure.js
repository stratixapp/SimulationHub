/* ============================================================
   ICEGATE TRAINING SIMULATOR — IMPORT CLOSURE (v60)
   ------------------------------------------------------------
   A Bill of Entry opened from the Logistics Simulator is only finished when the cargo is released (Out of Charge).
   Along the way ICEGATE produces five documents that the Logistics Simulator lists too:
   Assessment Copy, Duty Calculation, Duty Challan, Examination Report and Out of Charge.
   The student types NOTHING for them: every field is filled from the finished filing (DotBridge.buildImportCompanionData)
   and this wizard simply lets them click Next through each one, then returns to the Logistics Simulator.

   Before v60 the student was sent back right after paying the duty, so Out of Charge (and its companions) never completed.
   ============================================================ */

/* helpers handed to the shared builder so it uses ICEGATE's own figures */
function tcosClosureHelpers() {
  let prepared = '';
  try { prepared = (typeof tcosPreparedBy === 'function' && tcosPreparedBy()) || ''; } catch (e) { prepared = ''; }
  return {
    fxTable: (typeof FX_TO_INR !== 'undefined') ? FX_TO_INR : null,
    portCode: (typeof tcosCodeFromPortName === 'function') ? tcosCodeFromPortName : null,
    preparedBy: String(prepared || '').replace(/\s*\(.*$/, '').trim() || null
  };
}

/* the Bill of Entry that this bridge opened, still to be closed */
function tcosImportClosureBridge(filing) {
  try {
    if (typeof DotBridge === 'undefined' || !filing || filing.type !== 'import') return null;
    const b = DotBridge.getBridge();
    if (!(b && b.active && b.filingType === 'import' && b.returnSlug === 'bill-of-entry')) return null;
    if (b.filingId && b.filingId !== filing.id) return null;
    return b;
  } catch (e) { return null; }
}
function tcosImportClosureAvailable(filing) {
  const b = tcosImportClosureBridge(filing);
  return !!(b && !b.completed && filing.payment && filing.payment.status === 'SUCCESS' && !filing.ooc);
}

/* Out of Charge is granted (by the wizard or by the student's own click): complete the five Logistics documents, then offer the way back */
function tcosBridgeImportClosed(filing, opts) {
  try {
    if (!filing || !filing.ooc) return false;
    const br = tcosImportClosureBridge(filing);
    if (!br) return false;
    if (!br.completed && !DotBridge.markCompleted('import', filing.id, 'bill-of-entry')) return false;
    DotBridge.completeImportClosure(br.userId, filing, tcosClosureHelpers());
    if (!(opts && opts.silent) && typeof showBridgeReturnPrompt === 'function') showBridgeReturnPrompt(filing.id, 'Bill of Entry');
    return true;
  } catch (e) { if (typeof console !== 'undefined') console.warn('Import closure skipped:', e); return false; }
}

/* what the wizard shows for each document: [label, field in the Logistics document] */
const TCOS_CLOSURE_VIEW = [
  { slug: 'assessment-copy', title: 'Assessment Copy', note: 'Generated after the proper officer assessed your Bill of Entry.',
    rows: [['Original document', 'originalDocNo'], ['Filing date', 'originalDocDate'], ['Customs house code', 'customsHouseCode'], ['Assessment copy no.', 'assessmentCopyNo'], ['Importer', 'partyName'], ['IEC', 'partyIEC'], ['GSTIN', 'partyGSTIN'], ['Declared value (INR)', 'declaredValue'], ['Assessed value (INR)', 'assessedValue'], ['Exchange rate applied', 'exchangeRateApplied'], ['Date of assessment', 'assessmentDate'], ['Assessing officer', 'assessingOfficerName']] },
  { slug: 'duty-calculation', title: 'Duty Calculation', note: 'The full worksheet — classification, valuation, BCD, SWS, IGST — is filled from your assessment.',
    rows: [['Bill of Entry', 'boeNumber'], ['Supplier invoice', 'invoiceNo'], ['HS code (8 digit)', 'hsCode8DigitNational'], ['Invoice currency', 'invoiceCurrency'], ['Customs notified exchange rate', 'customsNotifiedExchangeRate'], ['BCD rate (%)', 'bcdRate'], ['SWS rate (%)', 'swsRate'], ['IGST rate (%)', 'igstRate'], ['Duty challan no.', 'challanNo'], ['Payment reference', 'paymentReferenceNo'], ['Payment date', 'paymentDate'], ['OOC no.', 'oocNumber']] },
  { slug: 'duty-challan', title: 'Duty Challan', note: 'The e-Payment challan for the customs duty you paid.',
    rows: [['Bill of Entry', 'boeNo'], ['Customs house', 'customsHouse'], ['Major head', 'majorHead'], ['BCD (INR)', 'bcdAmount'], ['SWS (INR)', 'swsAmount'], ['IGST (INR)', 'igstAmount'], ['Payment mode', 'paymentMode'], ['Payment date', 'paymentDate'], ['Bank reference (BRN / UTR)', 'brnUtrNo'], ['Challan no. (CIN)', 'cin'], ['Status', 'paymentStatus']] },
  { slug: 'examination-report', title: 'Examination Report', note: 'Customs examined the goods and found them as declared.',
    rows: [['Report no.', 'examReportNo'], ['Bill of Entry', 'boeNo'], ['Order type', 'examOrderType'], ['Location', 'examLocation'], ['Date', 'examDate'], ['Container', 'containerNo'], ['Seal', 'sealNoAsPerBL'], ['Packages examined', 'packagesExamined'], ['Condition of goods', 'conditionOfGoods'], ['Discrepancy', 'discrepancyFound'], ['Recommendation', 'recommendation']] },
  { slug: 'out-of-charge', title: 'Out of Charge', note: 'Customs has released your cargo.',
    rows: [['Bill of Entry', 'boeNumber'], ['HS code', 'hsCodeAssessed'], ['Assessable value (INR)', 'assessableValueFromBOE'], ['Duty paid (INR)', 'dutyPaidAmount'], ['Challan no.', 'dutyPaidChallanNo'], ['Issue date', 'issueDate'], ['Customs station', 'customsStation'], ['Authorised by', 'releaseAuthorizedBy'], ['Release valid until', 'releaseValidUntil']] }
];

/* Release the cargo exactly like the student would by clicking: CFS gate-in (if that route), then Grant Out of Charge. */
function tcosClosureRelease(filing) {
  if (filing.ooc) return { ok: true };
  if (!filing.payment || filing.payment.status !== 'SUCCESS') return { ok: false, msg: 'The customs duty has not been paid yet.' };
  if (filing.examination && filing.examination.required && filing.examination.result !== 'PASS') return { ok: false, msg: 'The examination has not passed yet. Finish it in ICEGATE first (Conduct Examination), then come back here.' };
  if (typeof pgaAllClear === 'function' && !pgaAllClear(filing)) return { ok: false, msg: 'PGA / NOC clearance is still pending. Finish it in ICEGATE first (see the PGA clearance panel), then come back here.' };
  window.TCOS_CLOSURE_WIZARD = true;
  try {
    if (filing.cfsRoute === 'CFS' && !filing.cfsGateIn) confirmCFSGateIn(filing.id);
    grantOOC(filing.id);
  } finally { window.TCOS_CLOSURE_WIZARD = false; }
  const f = getFiling(filing.id);
  return f && f.ooc ? { ok: true } : { ok: false, msg: 'Out of Charge could not be granted. Check the filing and try again.' };
}

function tcosImportClosureWizard(filingOrId) {
  const filing0 = typeof filingOrId === 'string' ? getFiling(filingOrId) : filingOrId;
  if (!filing0) return;
  const old = document.getElementById('tcosClosureWizard'); if (old) old.remove();
  const bg = el('div', 'modal-bg show'); bg.id = 'tcosClosureWizard';
  let step = 0, data = null, error = '';
  const exam = !!(filing0.examination && filing0.examination.required);
  const docs = TCOS_CLOSURE_VIEW.filter(d => d.slug !== 'examination-report' || exam);
  const total = docs.length + 2;                       // release step + the documents + finish

  function bar() {
    let h = '<div style="display:flex;gap:4px;margin:0 0 14px">';
    for (let i = 0; i < total; i++) h += '<i style="flex:1;height:5px;border-radius:3px;background:' + (i <= step ? '#138808' : '#dfe5ee') + '"></i>';
    return h + '</div>';
  }
  function render() {
    const f = getFiling(filing0.id) || filing0;
    let body = '', foot = '';
    if (step === 0) {
      const cfs = f.cfsRoute === 'CFS' && !f.cfsGateIn;
      body = '<p style="margin:0 0 10px">Your duty is paid. Two customs steps are left before the cargo is released:</p>' +
        '<ol style="margin:0 0 12px 18px;padding:0;line-height:1.7">' + (cfs ? '<li>Cargo gate-in at the CFS</li>' : '') + '<li>Out of Charge (OOC)</li></ol>' +
        '<p style="margin:0;color:#5b6a80">Click <b>Next</b> and ICEGATE does both. Then you will see the five documents it produced — every field is already filled, nothing to type.</p>' +
        (error ? '<div class="alert alert-error" style="margin-top:12px">' + esc(error) + '</div>' : '');
      foot = '<button class="back2" data-x="stay">Stay in ICEGATE</button><button class="next" data-x="release">Next ›</button>';
    } else if (step <= docs.length) {
      const d = docs[step - 1], fd = data && data[d.slug] || {};
      body = '<h4 style="margin:0 0 4px;color:#12365f">' + esc(d.title) + ' <span style="font-weight:400;color:#5b6a80;font-size:12.5px">· ' + step + ' of ' + docs.length + '</span></h4>' +
        '<p style="margin:0 0 10px;color:#5b6a80;font-size:13px">' + esc(d.note) + ' <b style="color:#138808">Auto-filled — nothing to type.</b></p>' +
        '<table class="kv-table" style="width:100%">' + d.rows.filter(r => fd[r[1]] !== undefined && fd[r[1]] !== '').map(r => '<tr><td>' + esc(r[0]) + '</td><td><b>' + esc(String(fd[r[1]])) + '</b></td></tr>').join('') + '</table>' +
        '<p style="margin:10px 0 0;font-size:12px;color:#7a8799">' + Object.keys(fd).length + ' fields of this document are filled in the Logistics Simulator.</p>';
      foot = '<button class="back2" data-x="stay">Stay in ICEGATE</button><button class="next" data-x="next">Next ›</button>';
    } else {
      body = '<div class="alert alert-success">✔ All ' + docs.length + ' documents are completed: ' + docs.map(d => esc(d.title)).join(', ') + '.</div>' +
        '<p style="margin:12px 0 0;color:#5b6a80">Click <b>Finish</b> to go back to the Logistics Simulator, where they show as completed. You can download your Bill of Entry PDF on the next screen.</p>';
      foot = '<button class="back2" data-x="stay">Stay in ICEGATE</button><button class="next" data-x="finish">Finish ✔</button>';
    }
    bg.innerHTML = '<div class="modal" role="dialog" aria-modal="true" style="width:min(560px,94vw)"><div class="modal-head">Finish the import — Bill of Entry ' + esc(filing0.id) + ' <span class="close" role="button" tabindex="0" aria-label="Close dialog">×</span></div>' +
      '<div style="padding:20px 22px;max-height:70vh;overflow:auto">' + bar() + body + '</div><div class="actions" style="padding:0 22px 20px;display:flex;gap:10px;justify-content:flex-end">' + foot + '</div></div>';
  }
  document.body.appendChild(bg);
  bg.addEventListener('click', function (e) {
    const x = e.target.dataset && e.target.dataset.x;
    if (e.target === bg || e.target.classList.contains('close') || x === 'stay') { bg.remove(); if (typeof renderBridgeBanner === 'function') renderBridgeBanner(); return; }
    if (x === 'release') {
      const r = tcosClosureRelease(getFiling(filing0.id) || filing0);
      if (!r.ok) { error = r.msg; render(); return; }
      error = '';
      const f = getFiling(filing0.id);
      tcosBridgeImportClosed(f, { silent: true });          // completes the five documents in Logistics (every field)
      data = DotBridge.buildImportCompanionData(f, tcosClosureHelpers());
      step = 1; render(); return;
    }
    if (x === 'next') { step += 1; render(); return; }
    if (x === 'finish') { bg.remove(); if (typeof showBridgeReturnPrompt === 'function') showBridgeReturnPrompt(filing0.id, 'Bill of Entry'); return; }
  });
  render();
}
