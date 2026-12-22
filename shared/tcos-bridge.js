/* =========================================================================
   DOT ECOSYSTEM — LOGISTICS ⇄ ICEGATE DOCUMENT BRIDGE
   =========================================================================
   Shipping Bill (export) and Bill of Entry (import) exist as real, deep
   filing workflows inside ICEGATE — not just a fill-in form like the
   Logistics Document Simulator's other exercises. This module lets a
   student choose, per document, to do it in ICEGATE's actual Customs Portal
   simulation instead of the Logistics simulator's own exercise — with a
   real single-sign-on handoff (no second login screen) and an automatic
   return to the Logistics simulator, correctly marked complete, once the
   filing is genuinely finished in ICEGATE (LEO+EGM for export, OOC for
   import).

   Both apps are served from the same origin (this hub), so localStorage
   is naturally shared between them — no server, no postMessage plumbing.
   This file is loaded by both hub/logistics-simulator/ and hub/tcos/.

   Design notes:
   - ICEGATE gates real credentials against a fixed list (DEMO_CREDENTIALS)
     plus a persisted "registered users" store. To make the *same* Dot Ecosystem
     login ID and password work inside ICEGATE too, startHandoff() mirrors
     the student's Dot Ecosystem account into that registered-users store and
     pre-seeds a valid ICEGATE session, so ICEGATE's own boot sequence restores
     it as an already-signed-in user — a genuine SSO handoff, not a
     disguised auto-fill of ICEGATE's login form.
   - The bridge record itself (dotecosystem_bridge_v1) only ever tracks
     "what is being bridged and has it finished" — no transactional data
     — mirroring how suite-auth.js keeps the account bridge minimal.
   ========================================================================= */

(function (global) {
  "use strict";

  const BRIDGE_KEY = "dotecosystem_bridge_v1";
  const TCOS_SESSION_KEY = "icegate_training_session_v1";
  const TCOS_REGISTERED_USERS_KEY = "icegate_training_registered_users_v1";
  const TCOS_STATE_PREFIX = "icegate_training_state_v1::";
  const BRIDGE_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6h — stale bridge records are ignored, never acted on
  /* A bridge that already owns a saved DRAFT filing (bindFiling) lives longer, so a student who clicks
     "Save Draft & Exit" and comes back the next day is still sent back to the Logistics Simulator when the filing is done. */
  const BRIDGE_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error("DotBridge: unable to write", key, e);
    }
  }

  function getBridge() {
    const b = readJSON(BRIDGE_KEY);
    if (!b || !b.startedAt) return null;
    const maxAge = b.filingId ? BRIDGE_DRAFT_MAX_AGE_MS : BRIDGE_MAX_AGE_MS;
    if (Date.now() - b.startedAt > maxAge) return null;
    return b;
  }
  function clearBridge() {
    try {
      localStorage.removeItem(BRIDGE_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  /* -----------------------------------------------------------------------
     Called from the Logistics Document Simulator when the student picks
     "Do this in ICEGATE instead". Mirrors their account into ICEGATE and hands
     off to it, already signed in.
  ----------------------------------------------------------------------- */
  function startHandoff(opts) {
    const filingType = opts.filingType; // 'export' | 'import'
    const userId = String(opts.userId || "").trim().toUpperCase();
    const password = opts.password;
    const name = opts.name || userId;
    const workRole = String(opts.workRole || "").trim(); // role picked on the Dot Ecosystem sign-in screen; printed beside the name on PDFs
    const returnSlug = opts.returnSlug; // logistics doc slug to return to, e.g. 'shipping-bill'
    if (!userId || !password || !filingType || !returnSlug) {
      console.error("DotBridge.startHandoff: missing required fields", opts);
      return false;
    }
    const role = (filingType === "export" || filingType === "consignia" || filingType === "brc") ? "IEC Holder (Exporter)" : "IEC Holder (Importer)";
    // 1) Mirror this student into ICEGATE's registered-user credential store,
    //    so the same ID + password also works as a normal ICEGATE login later
    //    (not just for this one bridged session).
    const registered = readJSON(TCOS_REGISTERED_USERS_KEY) || [];
    const idx = registered.findIndex((c) => (c.userId || "").toUpperCase() === userId);
    const cred = { userId, password, role, name, workRole, iec: "—", gstin: "—", pan: "—", isTrainerAccount: false };
    if (idx >= 0) registered[idx] = Object.assign({}, registered[idx], cred);
    else registered.push(cred);
    writeJSON(TCOS_REGISTERED_USERS_KEY, registered);

    // 2) Pre-seed (or extend) this user's ICEGATE data blob with a logged-in
    //    profile. Only the `user` field is set here — ICEGATE's own
    //    loadState() fills in every other default field via its existing
    //    migration-safety merge, so this never needs to know ICEGATE's full
    //    state shape. If this student already has ICEGATE progress from an
    //    earlier bridge or a direct ICEGATE login, it's preserved untouched.
    const stateKey = TCOS_STATE_PREFIX + userId;
    const existingState = readJSON(stateKey) || {};
    existingState.user = { loggedIn: true, userId, profile: cred, loggedInAsTrainer: false };
    writeJSON(stateKey, existingState);

    // 3) Sign the session in — this is what ICEGATE's boot sequence checks
    //    first, before it would otherwise show the login screen.
    //    v47: NOT signed in silently any more. Any older session is cleared so ICEGATE shows its own login screen with this
    //    student's ID + password already filled in (see igStartBridgeLogin in tcos/js/app.js) — they click Login themselves.
    try { localStorage.removeItem(TCOS_SESSION_KEY); } catch (e) { /* ignore */ }

    // 4) Record what's being bridged, so ICEGATE knows to jump straight into
    //    the right filing flow, and so the Logistics simulator knows what
    //    to look for when the student comes back. `jobData` (optional) is
    //    a snapshot of the student's active Shipment Lot — party/shipment/
    //    item details already typed once in the Logistics simulator — so
    //    ICEGATE's New Filing wizard can start pre-filled from it instead of
    //    making the student re-type the same shipment a second time. See
    //    skTcosPrefillFilingFromJobData in tcos/js/filingForm.js for how
    //    it's applied; a bridge with no jobData (or an older caller that
    //    doesn't pass it) still works exactly as before — scenario picker,
    //    blank filing. `consignaDocType` (optional) names which specific
    //    Consignia Desk document to open directly when filingType is
    //    "consignia" — see js/export-bridge.js in tcos/ for the receiving
    //    side (beginConsigniaFromBridge / xdCheckBridgeCompletion).
    writeJSON(BRIDGE_KEY, {
      active: true,
      completed: false,
      filingType: filingType,
      returnSlug: returnSlug,
      userId: userId,
      workRole: workRole,
      jobData: opts.jobData || null,
      consignaDocType: opts.consignaDocType || null,
      startedAt: Date.now(),
    });

    window.location.href = "../tcos/index.html?bridge=1";
    return true;
  }

  /* -----------------------------------------------------------------------
     Called from ICEGATE when a bridged action genuinely finishes — EGM filed
     for export, OOC granted for import, or (for the Freight Booking
     bridge, where several stages share filingType 'freight') the one
     specific stage the student actually clicked into. `slug` disambiguates
     that last case: this only fires true when it matches the bridge's own
     returnSlug, so mid-journey freight stages that aren't what the student
     asked for don't trigger a premature "return" prompt. Returns true if
     this completion should trigger a "return to Logistics Simulator" prompt.
  ----------------------------------------------------------------------- */
  function markCompleted(filingType, refNo, slug) {
    const b = getBridge();
    if (!b || !b.active || b.completed || b.filingType !== filingType || b.returnSlug !== slug) return false;
    /* v52: a bridge is tied to the ONE filing it opened (bindFiling). Finishing some other, unrelated filing in ICEGATE
       must not send the student back to the Logistics Simulator or mark the Logistics document done. */
    if ((filingType === 'export' || filingType === 'import') && b.filingId && refNo && b.filingId !== refNo) return false;
    b.completed = true;
    b.refNo = refNo;
    b.completedAt = Date.now();
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  /* Re-aim an in-progress bridge at a different closing event (e.g. the Export Brief of the general
     "consignia" bridge turns into the Shipping Bill filing -> return to the Shipping Bill document). */
  function retarget(filingType, returnSlug) {
    const b = getBridge();
    if (!b || !b.active || b.completed) return false;
    b.filingType = filingType;
    b.returnSlug = returnSlug;
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  /* v52: remember which ICEGATE filing this bridge opened, so Save Draft -> come back later -> finish still returns. */
  function bindFiling(filingId) {
    const b = getBridge();
    if (!b || !b.active || b.completed || b.filingId) return false;
    b.filingId = filingId;
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  /* v56: ICEGATE measures the active time a student spent filing; keep it on the bridge so the shipment summary in the
     Logistics Simulator can show a real "time taken" for the ICEGATE document instead of 0s. */
  function recordFilingSeconds(filingId, seconds) {
    const b = getBridge();
    if (!b || !b.active || b.completed) return false;
    if (b.filingId && filingId && b.filingId !== filingId) return false;
    if (!isFinite(seconds) || seconds <= 0) return false;
    b.filingSeconds = Math.round(seconds);
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  function setBookingId(bookingId) {
    const b = getBridge();
    if (!b) return false;
    b.bookingId = bookingId;
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  /* -----------------------------------------------------------------------
     Called from the Logistics Document Simulator's workstation boot for
     the current doc slug. If a completed bridge is waiting to be picked
     up for THIS slug, consumes it (deactivates it so it can't be reused)
     and returns { refNo, filingType }; otherwise returns null.
  ----------------------------------------------------------------------- */
  function consumeReturn(returnSlug) {
    const b = getBridge();
    if (!b || !b.active || !b.completed || b.returnSlug !== returnSlug) return null;
    const result = { refNo: b.refNo, filingType: b.filingType };
    b.active = false;
    writeJSON(BRIDGE_KEY, b);
    return result;
  }

  /* -----------------------------------------------------------------------
     Companion-document auto-complete — ICEGATE generates some documents as
     an automatic byproduct of a bridged filing closing (the Export
     General Manifest is filed together with the Shipping Bill; the Out
     of Charge Order is issued together with the Bill of Entry). Since
     the student never separately chose to bridge THOSE slugs, this skips
     the popup/consumeReturn dance entirely and just writes the
     completion straight into the Logistics simulator's own progress
     store for them — a companion document is not itself a bridge, so it
     never overwrites or reads dotecosystem_bridge_v1.

     Dot Ecosystem's progress store is keyed by its own internal user id (not
     the login ID used everywhere else here), so this first resolves
     login ID → internal id via Dot Ecosystem's own user list — safe to read
     directly since both apps share this origin.
  ----------------------------------------------------------------------- */
  const SKELORA_USERS_KEY = "skelora_users_v1";
  const SKELORA_PROGRESS_PREFIX = "skelora_progress_v1_";

  /* GAP FIX: a document finished in ICEGATE used to reach Logistics as "completed" + a reference
     number only, so downstream documents (Commercial Invoice No, B/L No, Booking No, Shipping
     Bill No ...) never autofilled and cross-document checks skipped it. This maps each bridged
     document to the Logistics field that holds ITS OWN number, so the number now flows forward
     exactly as if the student had typed it into the Logistics document. Field names verified
     against documents-data.js. */
  const OWN_NUMBER_FIELD = {
    "shipping-bill": "sbNumberGenerated",
    "bill-of-entry": "beNumberGenerated",
    "booking-confirmation": "bookingNo",
    "bill-of-lading-sea": "blNumber",
    "air-waybill": "awbNumber",
    "delivery-order": "doNumberGenerated",
    "commercial-invoice": "invoiceNo",
    "packing-list": "plNumber",
    "letter-of-credit": "lcNumber",
    "out-of-charge": "oocNumberGenerated",
  };
  /* ICEGATE numbers its documents TRN-SB-2026-914852 / XDOC-INV-2026-123456 ... — fine for the Shipping Bill, but the
     Logistics Commercial Invoice / Packing List / AWB fields downstream expect INV-2026-123456 / PL-2026-123456 /
     123-12345678, so those are converted (or skipped) rather than forwarding a value the next document would reject. */
  const NUMBER_FIX = {
    "commercial-invoice": v => v.replace(/^XDOC-INV-/, "INV-"),
    "packing-list": v => v.replace(/^XDOC-PKL-/, "PL-"),
    "air-waybill": v => (/^\d{3}-\d{8}$/.test(v) ? v : ""),
  };
  function formDataForDoc(slug, ownNumber) {
    const field = OWN_NUMBER_FIELD[slug];
    if (!field || ownNumber == null || ownNumber === "") return null;
    let v = String(ownNumber);
    if (NUMBER_FIX[slug]) v = NUMBER_FIX[slug](v);
    if (!v) return null;
    const fd = {};
    fd[field] = v;
    return fd;
  }

  function silentCompleteLogisticsDoc(loginUserId, slug, refNo, docTitle, ownNumber, extraFields, opts) {
    if (!loginUserId || !slug) return false;
    const users = readJSON(SKELORA_USERS_KEY) || [];
    const match = users.find((u) => (u.email || "").toUpperCase() === String(loginUserId).toUpperCase());
    if (!match) return false; // no Logistics account for this ID — nothing to update
    const progressKey = SKELORA_PROGRESS_PREFIX + match.id;
    const all = readJSON(progressKey) || {};
    const prev = all[slug] || { startedAt: new Date().toISOString() };
    all[slug] = Object.assign({}, prev, {
      status: "completed",
      viaTcos: true,
      tcosRef: refNo,
      docTitle: docTitle,
      currentStep: 1,
      maxReached: 1,
      updatedAt: new Date().toISOString(),
    });
    /* v56: the main ICEGATE document (Shipping Bill / Bill of Entry) carries the time ICEGATE measured for the filing */
    const _br = readJSON(BRIDGE_KEY);
    if (_br && _br.filingSeconds && slug === _br.returnSlug) all[slug].tcosSeconds = _br.filingSeconds;
    // out-of-charge's own number is NOT the filing id, so only use an explicitly passed number there.
    const fd = formDataForDoc(slug, ownNumber != null ? ownNumber : (slug === "out-of-charge" ? null : refNo));
    if (fd) all[slug].formData = Object.assign({}, prev.formData || {}, fd);
    /* v35: optional extra field values for documents ICEGATE produces as a by-product but that have no single
       "own number" field (Assessment Copy, Duty Calculation, Duty Challan, Examination Report). Empty values are skipped
       and anything the student already typed into the Logistics document is kept. */
    if (extraFields && typeof extraFields === "object") {
      const cur = all[slug].formData || (all[slug].formData = {});
      const full = !!(opts && opts.full);
      Object.keys(extraFields).forEach(function (k) {
        const v = extraFields[k];
        if (v === undefined || v === null || v === "") return;
        /* v60: opts.full = ICEGATE supplies EVERY field of the Logistics document (autofilled from the finished filing), so
           ICEGATE's value wins over anything half-typed earlier; otherwise only empty fields are filled, as before. */
        if (full || cur[k] === undefined || cur[k] === null || cur[k] === "") cur[k] = v;
      });
      if (full) all[slug].tcosFull = true;   // the document is completely filled -> the ZIP export can render it like any other document
    }
    writeJSON(progressKey, all);
    return true;
  }

  /* -----------------------------------------------------------------------
     Full snapshot of a Shipment Lot for the ICEGATE side. ONE builder used by
     every Logistics entry point (per-document popup + the dashboard's
     "Continue in ICEGATE" button) so they can never drift apart again.
     Every key that earlier versions sent keeps exactly the same name and
     value (skTcosPrefillFilingFromJobData / beginConsigniaFromBridge read
     them); the extra keys below are purely additive, so an older ICEGATE
     build simply ignores them. `direction` is derived from the Shipment
     Mode so ICEGATE never has to guess export vs import.
  ----------------------------------------------------------------------- */
  function buildJobSnapshot(job) {
    const f = (job && job.fields) || {};
    const s = (v) => (v == null ? "" : v);
    const mode = f.mode || "";
    const direction = /import/i.test(mode) ? "import" : /export/i.test(mode) ? "export" : "";
    const items = Array.isArray(f.items)
      ? f.items
          .filter((it) => it && (it.description || it.product))
          .map((it) => ({
            description: it.description || it.product || "",
            hsCode: it.hsCode || "",
            quantity: it.quantity || "",
            unit: it.unit || "",
            unitPrice: it.unitPrice || "",
            countryOfManufacture: it.countryOfManufacture || "",
            weight: it.weight || "",
            netWeight: it.netWeight || "",
            packageType: it.packageType || "",
            // ---- additive ----
            product: s(it.product),
            productCode: s(it.productCode),
            discount: s(it.discount),
            brandModel: s(it.brandModel),
            manufacturerDetails: s(it.manufacturerDetails),
            batchNo: s(it.batchNo),
            mfgDate: s(it.mfgDate),
            expDate: s(it.expDate),
            isDangerousGoods: s(it.isDangerousGoods),
            unNumber: s(it.unNumber),
            hazardClass: s(it.hazardClass),
            packingGroup: s(it.packingGroup),
            flashpoint: s(it.flashpoint),
          }))
      : [];
    return {
      mode: f.mode || "", sellerName: f.sellerName || "", sellerAddress: f.sellerAddress || "", sellerCountry: f.sellerCountry || "",
      sellerGSTIN: f.sellerGSTIN || "", sellerIEC: f.sellerIEC || "", sellerPAN: f.sellerPAN || "", sellerPhone: f.sellerPhone || "",
      buyerName: f.buyerName || "", buyerAddress: f.buyerAddress || "", buyerGSTIN: f.buyerGSTIN || "", buyerIEC: f.buyerIEC || "", buyerPhone: f.buyerPhone || "",
      destination: f.destination || "", portOfLoading: f.portOfLoading || "", portOfDischarge: f.portOfDischarge || "",
      portOfDischargeCountry: f.portOfDischargeCountry || "", vesselName: f.vesselName || "", voyageNo: f.voyageNo || "",
      incoterm: f.incoterm || "", currency: f.currency || "", paymentTerms: f.paymentTerms || "",
      quantity: f.quantity || "", grossWeight: f.grossWeight || "",
      items: items,
      // ---- additive ----
      direction: direction,
      jobId: s(job && job.jobId),
      origin: s(f.origin), sellerEmail: s(f.sellerEmail), authorizedSignatory: s(f.authorizedSignatory), buyerEmail: s(f.buyerEmail),
      poNumber: s(f.poNumber), invoiceValue: s(f.invoiceValue), expectedShipmentDate: s(f.expectedShipmentDate),
      containerNo: s(f.containerNo), carrierName: s(f.carrierName), sealNo: s(f.sealNo), freightAmount: s(f.freightAmount),
    };
  }

  /* =====================================================================
     ICEGATE LOCATION CODES (v60) — ONE table for ICEGATE, the Logistics customs forms and the companion documents.
     ICEGATE codes end in 1 for a sea port and 4 for an air cargo station, so Mumbai Sea (INBOM1) and Mumbai Air Cargo (INBOM4)
     are different stations. Matching is by the longest name first and is exact on the part that distinguishes sea from air,
     so "Kolkata (CCU) Airport" can never fall through to the Kolkata sea code.
     Vizhinjam International Seaport is entered as INTRV01 (UN/LOCODE IN TRV 01) - code confirmed by the trainer.
     ===================================================================== */
  const ICEGATE_PORT_CODES = [
    ["Nhava Sheva", "INNSA1"], ["Mumbai Port", "INBOM1"], ["Mundra", "INMUN1"], ["Kandla", "INKDL1"],
    ["Chennai Port", "INMAA1"], ["Ennore", "INENR1"], ["Tuticorin", "INTUT1"], ["Cochin Port", "INCOK1"], ["Vizhinjam", "INTRV01"],
    ["Visakhapatnam", "INVTZ1"], ["Krishnapatnam", "INKRI1"], ["Kolkata Port", "INCCU1"], ["Paradip", "INPBD1"],
    ["New Mangalore", "INNML1"],
    ["Mumbai (BOM) Airport", "INBOM4"], ["Delhi (DEL) Airport", "INDEL4"], ["Chennai (MAA) Airport", "INMAA4"],
    ["Bengaluru (BLR) Airport", "INBLR4"], ["Kochi (COK) Airport", "INCOK4"], ["Hyderabad (HYD) Airport", "INHYD4"],
    ["Ahmedabad (AMD) Airport", "INAMD4"], ["Kolkata (CCU) Airport", "INCCU4"],
    ["Pipavav", "INPAV1"], ["Hazira", "INHZA1"], ["Dahej", "INDAH1"], ["Mormugao", "INMRM1"], ["Kakinada", "INKAK1"],
    ["Gangavaram", "INGGV1"], ["Kattupalli", "INKAT1"],
    ["Goa (GOI) Airport", "INGOI4"], ["Pune (PNQ) Airport", "INPNQ4"], ["Jaipur (JAI) Airport", "INJAI4"],
    ["Thiruvananthapuram (TRV) Airport", "INTRV4"], ["Kozhikode (CCJ) Airport", "INCCJ4"], ["Coimbatore (CJB) Airport", "INCJB4"],
    ["Haldia Port", "INHAL1"], ["Sikka Port", "INSIK1"], ["Navlakhi Port", "INNAV1"], ["Bhavnagar Port", "INBHV1"], ["Karaikal Port", "INKRK1"], ["Pondicherry Port", "INPNY1"], ["Beypore Port", "INBEY1"],
    ["Lucknow (LKO) Airport", "INLKO4"], ["Amritsar (ATQ) Airport", "INATQ4"], ["Nagpur (NAG) Airport", "INNAG4"], ["Indore (IDR) Airport", "INIDR4"], ["Mangaluru (IXE) Airport", "INIXE4"], ["Visakhapatnam (VTZ) Airport", "INVTZ4"], ["Bhubaneswar (BBI) Airport", "INBBI4"], ["Guwahati (GAU) Airport", "INGAU4"], ["Varanasi (VNS) Airport", "INVNS4"], ["Chandigarh (IXC) Airport", "INIXC4"], ["Srinagar (SXR) Airport", "INSXR4"], ["Tiruchirappalli (TRZ) Airport", "INTRZ4"], ["Madurai (IXM) Airport", "INIXM4"], ["Surat (STV) Airport", "INSTV4"], ["Kannur (CNN) Airport", "INCNN4"],
  ];
  /* the part of ICEGATE's own display name that tells the station type apart (used when only a bare city is given) */
  function portCodeFromName(portName) {
    const n = String(portName || "").toLowerCase().trim();
    if (!n) return "";
    const isAir = /airport|air cargo|\(\s*[a-z]{3}\s*\)/.test(n);
    const rows = ICEGATE_PORT_CODES.slice().sort(function (a, b) { return b[0].length - a[0].length; });
    for (let i = 0; i < rows.length; i++) {
      const key = rows[i][0].toLowerCase(), code = rows[i][1], codeIsAir = /4$/.test(code);
      if (codeIsAir !== isAir) continue;                      // an airport never maps to a sea code, a seaport never to an air code
      if (n.indexOf(key) === 0 || n.indexOf(key) > -1) return code;
    }
    return "";
  }

  /* =====================================================================
     IMPORT CLOSURE (v60) — the five Logistics documents ICEGATE produces for a Bill of Entry:
     Assessment Copy, Duty Calculation, Duty Challan, Examination Report, Out of Charge.
     Every field of each Logistics document is filled from the finished ICEGATE filing, so the student types NOTHING for them
     and the ZIP export contains the real, complete documents. Pure function of the filing (works in ICEGATE and, for the
     upload backup, in Logistics). Values follow each Logistics document's own validation (patterns / option lists).
     ===================================================================== */
  const FX_FALLBACK = { USD: 83.2, EUR: 90.1, GBP: 105.4, AED: 22.65, SGD: 61.8, JPY: 0.56, CNY: 11.6, INR: 1 };
  function _iso(ts) { const t = new Date(ts); if (!ts || isNaN(t.getTime())) return ""; return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); }
  function _n(v) { const x = Number(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(x) ? x : 0; }
  function _m(v) { return (Math.round(_n(v) * 100) / 100).toFixed(2); }
  function _up(v) { return String(v == null ? "" : v).trim().toUpperCase(); }
  function _tl(filing, stage) { const t = (filing.timeline || []).find(function (x) { return x.stage === stage; }); return t ? t.ts : null; }
  function _ref(prefix, filing, n) { const digits = String(filing.id || "").replace(/\D/g, "").slice(-6).padStart(6, "0"); return prefix + "-" + digits + (n ? "-" + n : ""); }

  function buildImportCompanionData(filing, helpers) {
    helpers = helpers || {};
    const P = filing.party || {}, S = filing.shipment || {}, I = filing.invoice || {}, K = filing.packages || {};
    const ig = filing.icegate || {}, A = filing.assessment || {}, duty = filing.duty || {}, pay = filing.payment || {};
    const ex = filing.examination || {}, ooc = filing.ooc || {};
    const items = (filing.items || []).filter(Boolean), cont = (filing.containers || []).filter(function (c) { return c && c.containerNo; });
    const lines = duty.lines && duty.lines.length ? duty.lines : [];
    const cur = _up(I.currency) || "USD";
    const fx = _n(ig.exchangeRate) || (helpers.fxTable && helpers.fxTable[cur]) || FX_FALLBACK[cur] || 1;
    const portCode = (helpers.portCode ? helpers.portCode(S.portOfDischarge) : portCodeFromName(S.portOfDischarge)) || "";
    const lead = /^([A-Za-z]{2}[A-Za-z0-9]{3,4})\b/.exec(String(ig.customsHouseCode || ig.portCode || "").trim());
    const house = (lead ? lead[1].toUpperCase() : "") || portCode || "INNSA1";
    const boeDate = _iso(filing.ack && filing.ack.date) || _iso(filing.createdAt);
    const assessDate = _iso(_tl(filing, "ASSESSED")) || boeDate;
    const payDate = _iso(_tl(filing, "DUTY_PAID")) || assessDate;
    const oocTs = ooc.date || _tl(filing, "OOC"), oocDate = _iso(oocTs) || payDate;
    const challan = String(pay.challanNo || A.dutyChallanNo || "").trim().toUpperCase();
    const cin = /^[A-Z0-9\-\/]{15,25}$/.test(challan) ? challan : (challan + "0000000000000000000").slice(0, 15).replace(/[^A-Z0-9]/g, "0");
    const hs8 = (items[0] && String(items[0].hsCode || "").replace(/\D/g, "").slice(0, 8)) || "";
    const declared = _n(I.invoiceValue) * fx;
    const assessable = _n(duty.assessableValue);
    const officer = "K. RAMANATHAN", desig = "Superintendent of Customs";
    const importer = P.importerName || "", gstin = _up(P.gstin), iec = _up(P.iec);
    const containerNo = cont[0] ? _up(cont[0].containerNo) : "", sealNo = cont[0] ? _up(cont[0].sealNo) : "";
    const pkgs = String(K.numberOfPackages || items.reduce(function (s, it) { return s + _n(it.packages); }, 0) || "");
    const exam = !!(ex.required);
    const totalDuty = _n(duty.total);
    const ref = filing.id;

    /* ---- Assessment Copy ---- */
    const dutyBreakup = [
      { dutyHead: "Basic Customs Duty (BCD)", rate: _m(_n(duty.bcdRate) * 100), amount: _m(duty.bcd) },
      { dutyHead: "Social Welfare Surcharge (SWS)", rate: _m(_n(duty.swsRate) * 100 || 10), amount: _m(duty.sws) },
      { dutyHead: "IGST", rate: _m(_n(duty.igstRate) * 100), amount: _m(duty.igst) },
    ];
    if (_n(duty.cess) > 0) dutyBreakup.push({ dutyHead: "Compensation Cess", rate: _m(_n(duty.cessRate) * 100), amount: _m(duty.cess) });
    if (_n(duty.add) > 0) dutyBreakup.push({ dutyHead: "Anti-Dumping Duty", rate: _m(_n(duty.addRate) * 100), amount: _m(duty.add) });
    const assessmentCopy = {
      originalDocType: "Bill of Entry", originalDocNo: ref, originalDocDate: boeDate, customsHouseCode: house,
      assessmentCopyNo: ("AC-" + house + "-" + String(new Date(filing.ack && filing.ack.date || filing.createdAt || Date.now()).getFullYear()) + "-" + String(ref).replace(/\D/g, "").slice(-6).padStart(6, "0")),
      partyName: importer, partyIEC: iec, partyGSTIN: gstin,
      declaredValue: _m(declared), assessedValue: _m(assessable), exchangeRateApplied: _m(fx),
      assessmentDate: assessDate, assessingOfficerName: officer, dutyBreakup: dutyBreakup,
      endorsementRemarks: "Assessed under Section 17 of the Customs Act, 1962. Value and classification verified; duty determined as shown.",
      assessingOfficerDesignation: desig, certifyAssessment: true,
    };

    /* ---- Duty Challan ---- */
    const dutyChallan = {
      boeNo: ref, boeDate: boeDate, importerName: importer, iecNo: iec, gstin: gstin,
      customsHouse: (S.portOfDischarge || "") + " (" + house + ")", majorHead: "0038 - Customs", minorHead: "BCD / SWS / IGST (Import Duty)",
      bcdAmount: _m(duty.bcd), swsAmount: _m(duty.sws), igstAmount: _m(duty.igst), cessAmount: _m(duty.cess), adSafeguardAmount: _m(duty.add),
      paymentMode: "Net Banking (ICEGATE e-Payment)", bankName: "State Bank of India (ICEGATE e-Payment)", paymentDate: payDate,
      brnUtrNo: String(pay.bankRef || ("BNK" + String(ref).replace(/\D/g, "").slice(-9).padStart(9, "0"))), cin: cin,
      paymentStatus: "Success — Realized", authorizedSignatory: "ICEGATE e-Payment Gateway",
    };

    /* ---- Duty Calculation (84 fields) ---- */
    const firstLine = lines[0] || {};
    const qty = items.reduce(function (s, it) { return s + _n(it.qty); }, 0);
    const itemsValue = items.reduce(function (s, it) { return s + _n(it.qty) * _n(it.unitPrice); }, 0);
    const unitPrice = qty > 0 ? itemsValue / qty : _n(items[0] && items[0].unitPrice);
    const freight = _n(I.freight), insurance = _n(I.insurance);
    const term = _up(I.incoterm);
    /* the Logistics worksheet adds freight + insurance on top of FOB; for CIF/CIP the invoice already contains them */
    const alreadyCif = term === "CIF" || term === "CIP", freightIncluded = alreadyCif || term === "CFR" || term === "CNF" || term === "CPT";
    const fobShown = alreadyCif ? Math.max(0, itemsValue - freight - insurance) : (freightIncluded ? Math.max(0, itemsValue - freight) : itemsValue);
    const dutyCalc = {
      boeNumber: ref, importerName: importer, invoiceNo: I.invoiceNo || "", preparedByCompany: importer || "Customs House Agent",
      commercialInvoiceRead: true, packingListRead: true, productCatalogueRead: true, technicalSpecsRead: true,
      materialIdentified: (items[0] && items[0].description) || "As per commercial invoice", productFunction: "As described in the invoice and technical specifications",
      intendedUse: "Home consumption (import for use in India)", productDescription: items.map(function (it) { return it.description; }).filter(Boolean).join("; ") || "As per commercial invoice",
      customsTariffSearched: true, productDescriptionCompared: true, sectionNotesVerified: true, chapterNotesVerified: true, griApplied: true,
      hsCode6Digit: hs8.slice(0, 6), hsCode8DigitNational: hs8, tariffClassificationVerified: true,
      prohibitedGoodsChecked: true, restrictedGoodsChecked: true, dgftLicenceRequired: false, bisFssaiPlantQuarantineRequired: false, regulatoryRequirementsRecorded: true,
      valueDocCommercialInvoice: true, valueDocPurchaseOrder: true, valueDocSalesContract: true, valueDocFreightInvoice: true, valueDocInsuranceCert: true, valueDocPackingList: true,
      invoiceCurrency: cur, unitPrice: _m(unitPrice), quantityImported: _m(qty), discountAmount: _m(ig.discounts), assistsValue: "0.00",
      oceanFreight: _m(freight), inlandFreightIncludable: false, loadingCharges: _m(ig.loadingCharges), handlingCharges: _m(ig.hndChg),
      marineInsurancePremium: _m(insurance), additionalInsuranceCoverage: "0.00",
      customsNotifiedExchangeRate: _m(fx), exchangeRateNotificationDate: assessDate,
      landingChargesApplicable: false, otherValuationAdjustments: "0.00",
      bcdRate: _m(_n(duty.bcdRate) * 100), swsRate: _m(_n(duty.swsRate) * 100 || 10), additionalDuties: [], additionalDutiesReviewed: true,
      igstRate: _m(_n(duty.igstRate) * 100),
      assessmentGenerated: true, assessmentReviewed: true, tariffVerified: true, exemptionApplicable: false,
      challanNo: challan || cin, paymentMode: "Electronic Payment via ICEGATE", paymentReferenceNo: String(pay.bankRef || cin), paymentDate: payDate, customsPaymentConfirmed: true,
      oocNumber: ooc.refNo || "", oocDate: oocDate, goodsReleased: !!ooc.refNo,
      signName: (helpers.preparedBy || P.authorizedPerson || importer || "Customs House Agent"), signDesignation: "Authorised CHA Signatory", signPlace: (S.portOfDischarge || "Cochin").split(/[ ,(]/)[0], signDate: oocDate || payDate, certify: true,
    };
    if (dutyCalc.oocNumber === "") { delete dutyCalc.oocNumber; delete dutyCalc.oocDate; }
    if (Number.isFinite(fobShown)) { /* FOB is computed by the Logistics worksheet from unit price x quantity - keep the inputs consistent with it */ dutyCalc.unitPrice = _m(unitPrice); }

    /* ---- Examination Report ---- */
    const examReport = {
      examReportNo: _ref("EXR", filing), boeNo: ref,
      examOrderType: /First Check/i.test(String(filing.checkType || "")) ? "Assessment + Examination (First Check)" : (exam ? "Examination Only (Second Check)" : "Random / RMS-Selected"),
      examLocation: /air/i.test(String(S.modeOfTransport || "")) ? "Air Cargo Complex — Import Shed" : (/icd/i.test(String(ex.location || "")) ? "Inland Container Depot (ICD)" : "Container Freight Station (CFS)"),
      examDate: _iso(ex.date) || assessDate,
      containerNo: containerNo, sealNoAsPerBL: sealNo || "NA", sealFoundIntact: "Yes — Matches BL, Intact",
      declaredPackages: pkgs || "1", packagesExamined: pkgs || "1",
      descriptionMatch: true, marksNumbersMatch: true, quantityMatch: true, conditionOfGoods: "Good — No Visible Damage",
      sampleDrawn: false, discrepancyFound: "None — Consistent With Declaration", recommendation: "Clear — No Further Action",
      examiningOfficer: officer + ", Appraiser", shedAppraiser: "S. NAIR, Shed Appraiser", reportDate: _iso(ex.date) || assessDate,
    };
    if (/air/i.test(String(S.modeOfTransport || ""))) { delete examReport.containerNo; examReport.sealNoAsPerBL = examReport.sealNoAsPerBL || "NA"; }

    /* ---- Out of Charge ---- */
    const oocDoc = {
      boeNumber: ref, boeDate: boeDate, boeType: ig.beType && /Warehous/i.test(ig.beType) ? "Warehousing" : (ig.beType && /Bond/i.test(ig.beType) ? "Ex-Bond" : "Home Consumption"),
      importerName: importer, importerAddress: P.address || "", importerIEC: iec, hsCodeAssessed: hs8,
      assessableValueFromBOE: _m(assessable), totalDutyAssessedAmount: _m(totalDuty), dutyPaidChallanNo: challan || cin, dutyPaidAmount: _m(pay.amount || totalDuty), dutyPaidDate: payDate,
      rmsFacilitationLevel: exam ? "Examination Required" : "Facilitated — No Examination",
      licenseRequired: false, certificatesRequired: false, antiDumpingApplicable: _n(duty.add) > 0, pcaRiskFlag: (filing.riskAssessment && filing.riskAssessment.band) || "Low",
      containerNo: containerNo, sealNo: sealNo, packages: pkgs || "1", grossWeight: _m(K.grossWeight || items.reduce(function (s, it) { return s + _n(it.grossWeight); }, 0)),
      issueDate: oocDate, customsStation: (S.portOfDischarge || "") + " (" + house + ")", releaseAuthorizedBy: officer, authorizationDesignation: "Superintendent of Customs",
      gatePassRequired: true, cargoReleasedToImporter: true, releaseValidUntil: _iso((oocTs || Date.now()) + 30 * 86400000),
      signPlace: (S.portOfDischarge || "Cochin").split(/[ ,(]/)[0], signDate: oocDate, certify: true,
    };
    if (exam) { oocDoc.examinationResult = "Examined — No Discrepancy"; }
    if (/air/i.test(String(S.modeOfTransport || ""))) { delete oocDoc.containerNo; delete oocDoc.sealNo; }
    if (_n(duty.add) > 0) oocDoc.antiDumpingVerified = true;

    return {
      "assessment-copy": assessmentCopy, "duty-calculation": dutyCalc, "duty-challan": dutyChallan,
      "examination-report": examReport, "out-of-charge": oocDoc,
      __meta: { ref: ref, oocNo: ooc.refNo || "", challanNo: challan || cin, exam: exam, house: house },
    };
  }

  /* Completes all five documents in the student's Logistics progress, every field filled. */
  function completeImportClosure(loginUserId, filing, helpers) {
    const data = buildImportCompanionData(filing, helpers), done = [];
    const titles = { "out-of-charge": "Out of Charge Order", "assessment-copy": "Assessment Copy", "duty-calculation": "Duty Calculation", "duty-challan": "Duty Challan", "examination-report": "Examination Report" };
    ["assessment-copy", "duty-calculation", "duty-challan"].concat(data.__meta.exam ? ["examination-report"] : [], ["out-of-charge"]).forEach(function (slug) {
      const own = slug === "out-of-charge" ? (data.__meta.oocNo || null) : null;
      if (silentCompleteLogisticsDoc(loginUserId, slug, filing.id, titles[slug], own, data[slug], { full: true })) done.push(slug);
    });
    return done;
  }

  /* the ICEGATE filing of a student, read from the shared browser storage (used by the upload backup inside Logistics) */
  function findIcegateFiling(loginUserId, refNo) {
    const keys = [TCOS_STATE_PREFIX, "icegate_training_state_supplychain_v1::"];
    for (let i = 0; i < keys.length; i++) {
      const st = readJSON(keys[i] + String(loginUserId || "").trim().toUpperCase());
      const f = st && Array.isArray(st.filings) ? st.filings.find(function (x) { return x && x.id === refNo; }) : null;
      if (f) return f;
    }
    return null;
  }

  /* =====================================================================
     BACKUP PATH — UPLOAD THE ICEGATE PDF INTO THE LOGISTICS SIMULATOR (v44)
     =====================================================================
     The automatic "return to Logistics" can fail (cleared browser data, a
     different tab/browser, the bridge record older than 6h, the student
     closing ICEGATE early ...). This is the manual backup: the student
     uploads the PDF they downloaded from ICEGATE into the SAME document's
     place in the Logistics simulator, and it is accepted ONLY if it is
     genuinely that document, from that student, for that Shipment Lot.

     How a PDF is recognised: ICEGATE builds its Shipping Bill / Bill of Entry
     / freight PDFs as page images (html2canvas -> jsPDF), so there is no
     text inside to read. Instead ICEGATE writes a small signed stamp into the
     PDF's Info dictionary (the "Keywords" field, which jsPDF stores
     uncompressed), and Logistics reads that stamp straight from the file
     bytes — no PDF library needed, works offline.

     Honest limit: the stamp is a checksum, not a cryptographic signature —
     it stops wrong-document / wrong-student / wrong-lot / unfinished-filing
     uploads and casual edits, which is the training goal; it is not meant
     to stop a determined student who reads this source and forges one.
     ===================================================================== */
  const STAMP_TAG = "DOTSTAMP1";
  const STAMP_SALT = "dot-ecosystem|tcos-pdf|v1";

  /* slug -> label: the Logistics documents that ICEGATE produces as a real PDF (and so can be uploaded).
     VGM Certificate (ICEGATE has no PDF for it) and the Consignia Desk documents (printed through the
     browser's own Save-as-PDF, which can't carry a stamp) are intentionally NOT here. */
  const UPLOADABLE_DOCS = {
    "shipping-bill": "Shipping Bill",
    "bill-of-entry": "Bill of Entry",
    "booking-confirmation": "Booking Confirmation",
    "bill-of-lading-sea": "Bill of Lading",
    "air-waybill": "Air Waybill",
    "arrival-notice": "Arrival Notice",
    "delivery-order": "Delivery Order",
    "equipment-interchange-receipt": "Equipment Interchange Receipt",
    "proof-of-delivery": "Proof of Delivery",
    "bank-realization-certificate": "Bank Realisation Certificate",
  };

  function cyrb53(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }
  function b64uEncode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64uDecode(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* info = { slug, doc, type:'export'|'import'|'freight', ref, user, job, final, need, iec, co:{...}, ts } */
  function buildStampString(info) {
    const body = b64uEncode(JSON.stringify(Object.assign({ v: 1 }, info)));
    return STAMP_TAG + "|" + body + "|" + cyrb53(STAMP_SALT + body);
  }

  /* Writes the stamp into a jsPDF document's Info dictionary. Must be called BEFORE pdf.save(). Never throws. */
  function stampPdf(pdf, info) {
    try {
      const label = (UPLOADABLE_DOCS[info.slug] || info.doc || "Document").replace(/[^\x20-\x7E]/g, "");
      pdf.setProperties({
        title: (label + " " + String(info.ref || "")).replace(/[^\x20-\x7E]/g, "").trim(),
        subject: "ICEGATE training document",
        author: "ICEGATE Trade and Customs Operations Simulator",
        keywords: buildStampString(info),
        creator: "DOT Ecosystem ICEGATE",
      });
      return true;
    } catch (e) {
      console.warn("DotBridge.stampPdf failed — PDF will still download, but cannot be uploaded to Logistics:", e);
      return false;
    }
  }

  /* Reads + checksum-verifies the stamp from the raw bytes of a PDF (ArrayBuffer / Uint8Array).
     -> { ok:true, data } or { ok:false, code:'not-pdf'|'no-stamp'|'tampered'|'bad-stamp'|'unsupported' } */
  function parsePdfStamp(buf) {
    try {
      const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
      if (u8.length < 8 || String.fromCharCode(u8[0], u8[1], u8[2], u8[3], u8[4]) !== "%PDF-") return { ok: false, code: "not-pdf" };
      let text = "";
      for (let i = 0; i < u8.length; i += 0x8000) text += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      const at = text.lastIndexOf(STAMP_TAG + "|");
      if (at < 0) return { ok: false, code: "no-stamp" };
      const m = /^DOTSTAMP1\|([A-Za-z0-9_-]+)\|([0-9a-f]{16})/.exec(text.slice(at, at + 4000));
      if (!m) return { ok: false, code: "bad-stamp" };
      if (cyrb53(STAMP_SALT + m[1]) !== m[2]) return { ok: false, code: "tampered" };
      const data = JSON.parse(b64uDecode(m[1]));
      if (!data || data.v !== 1 || !data.slug) return { ok: false, code: "unsupported" };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, code: "bad-stamp" };
    }
  }

  function _norm(v) { return String(v == null ? "" : v).replace(/[^A-Za-z0-9]/g, "").toUpperCase(); }
  function _bad(code, message, data) { return { ok: false, code: code, message: message, data: data || null }; }

  /* Decides whether a parsed stamp is acceptable for THIS Logistics document, THIS student, THIS Shipment Lot.
     ctx = { userLoginId, job }  (job = the student's active Shipment Lot, or null for free-play). */
  function verifyUpload(slug, parsed, ctx) {
    ctx = ctx || {};
    const expect = UPLOADABLE_DOCS[slug];
    if (!expect) return _bad("not-uploadable", "An ICEGATE PDF can't be uploaded for this document — it isn't produced as a PDF by ICEGATE. Do it here as the normal exercise.");
    if (!parsed || !parsed.ok) {
      const code = parsed && parsed.code;
      if (code === "not-pdf") return _bad(code, "That isn't a PDF file. Upload the PDF you downloaded from ICEGATE.");
      if (code === "tampered") return _bad(code, "This PDF's ICEGATE stamp doesn't match its contents — it looks edited. Download a fresh copy from ICEGATE and upload that.");
      return _bad(code || "no-stamp", "This PDF wasn't downloaded from ICEGATE (or it was re-saved / printed to PDF afterwards, which removes ICEGATE's hidden stamp). Open the filing in ICEGATE, use its own Download PDF button, and upload that exact file.");
    }
    const d = parsed.data;
    const gotLabel = d.doc || UPLOADABLE_DOCS[d.slug] || d.slug;
    if (d.slug !== slug) {
      return _bad("wrong-doc", "This PDF is a " + gotLabel + ", but this place is for the " + expect + ". Upload it in the " + gotLabel + " document instead.", d);
    }
    if (_norm(d.user) !== _norm(ctx.userLoginId)) {
      return _bad("wrong-user", "This " + expect + " PDF was made under a different login (" + (d.user || "unknown") + "), not yours (" + (ctx.userLoginId || "unknown") + "). Each student must upload their own.", d);
    }
    if (d.final === false) {
      const need = d.need ? " (" + d.need + ")" : "";
      return _bad("not-final", "This " + expect + " PDF was downloaded before the filing finished in ICEGATE" + need + ". Complete it in ICEGATE, then download the PDF again and upload the new one.", d);
    }
    const job = ctx.job;
    /* Export vs Import separation — same rule the Logistics popup uses before offering ICEGATE at all */
    const lotMode = (job && job.fields && job.fields.mode) || "";
    if ((d.type === "export" && /import/i.test(lotMode)) || (d.type === "import" && /export/i.test(lotMode))) {
      return _bad("wrong-direction", "This " + expect + " is for an " + (d.type === "export" ? "Export" : "Import") + " shipment, but your active Shipment Lot is an " + (d.type === "export" ? "Import" : "Export") + " (" + lotMode + ").", d);
    }
    if (job && job.jobId) {
      if (d.job) {
        if (String(d.job) !== String(job.jobId)) {
          return _bad("wrong-lot", "This " + expect + " belongs to Shipment Lot " + d.job + ", but your active Shipment Lot is " + job.jobId + ". Upload the one made for this Lot.", d);
        }
      } else if (d.iec) {
        /* filing wasn't started from a Lot (no lot id in the stamp) — fall back to the exporter / importer IEC */
        const f = job.fields || {};
        const lotIec = d.type === "import" ? f.buyerIEC : f.sellerIEC;
        if (_norm(lotIec) && _norm(d.iec) !== _norm(lotIec)) {
          return _bad("wrong-lot", "The IEC on this " + expect + " (" + d.iec + ") doesn't match the IEC of your active Shipment Lot (" + lotIec + "), so it isn't the document for this shipment.", d);
        }
      }
    }
    return { ok: true, code: "ok", message: "", data: d };
  }

  /* Companion documents ICEGATE completes as a by-product (same list/arguments as the live paths in
     tcos/js/workflow.js grantOOC() and manifest.js fileEGM()), so an uploaded Bill of Entry / Shipping Bill
     leaves Logistics in exactly the state the automatic return would have. Returns the slugs it completed. */
  function completeCompanions(loginUserId, d) {
    const done = [];
    const co = d.co || {};
    const run = function (slug, ref, title, own, extra) {
      if (silentCompleteLogisticsDoc(loginUserId, slug, ref, title, own, extra)) done.push(slug);
    };
    if (d.slug === "bill-of-entry") {
      /* v60: the filing is still in this browser's ICEGATE storage -> every field of the five documents is filled from it */
      try {
        const fl = findIcegateFiling(loginUserId, d.ref);
        if (fl && fl.ooc && fl.duty) { return completeImportClosure(loginUserId, fl); }
      } catch (e) { console.warn("DotBridge: full companion data unavailable, using the short form", e); }
      run("out-of-charge", d.ref, "Out of Charge Order", co.oocNo || null);
      run("assessment-copy", d.ref, "Assessment Copy", null, { originalDocType: "Bill of Entry", originalDocNo: d.ref });
      run("duty-calculation", d.ref, "Duty Calculation", null, { boeNumber: d.ref, challanNo: co.challanNo || "", oocNumber: co.oocNo || "" });
      run("duty-challan", d.ref, "Duty Challan", null, { boeNo: d.ref, cin: co.challanNo || "" });
      if (co.exam) run("examination-report", d.ref, "Examination Report", null, { boeNo: d.ref });
    } else if (d.slug === "shipping-bill" && co.egm) {
      run("export-general-manifest", d.ref, "Export General Manifest");
    }
    return done;
  }

  /* After a successful upload: retire a still-open bridge for the same document so ICEGATE stops showing
     "continuing the ... — you'll be sent back automatically" and the record can't be reused. */
  function closeBridgeFor(slug) {
    const b = getBridge();
    if (!b || !b.active || b.returnSlug !== slug) return false;
    b.active = false;
    b.completed = true;
    b.viaUpload = true;
    writeJSON(BRIDGE_KEY, b);
    return true;
  }

  /* =====================================================================
     PDF VAULT (v46) — keeps the REAL ICEGATE PDF of each finished document
     =====================================================================
     A document completed through ICEGATE only stores its number in the Logistics
     progress record, so the Logistics "Download ... (ZIP)" used to render a
     mostly BLANK form for it. ICEGATE (on each final PDF download) and the upload
     backup (on acceptance) now keep a copy of the actual PDF here — IndexedDB,
     same origin as both simulators — and the ZIP exports use it. Never throws. */
  const VAULT_DB = "dot-tcos-pdfs", VAULT_STORE = "pdfs";
  function _vaultOpen() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === "undefined") return reject(new Error("no indexedDB"));
      const r = indexedDB.open(VAULT_DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(VAULT_STORE, { keyPath: "key" }); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
  }
  function _vaultKey(loginUserId, slug) { return String(loginUserId || "").toUpperCase() + "|" + slug; }
  function savePdf(loginUserId, slug, blob, meta) {
    return _vaultOpen().then(function (db) {
      return new Promise(function (resolve) {
        const tx = db.transaction(VAULT_STORE, "readwrite");
        tx.objectStore(VAULT_STORE).put({ key: _vaultKey(loginUserId, slug), blob: blob, filename: (meta && meta.filename) || (slug + ".pdf"), ref: (meta && meta.ref) || "", savedAt: Date.now() });
        tx.oncomplete = function () { db.close(); resolve(true); };
        tx.onerror = tx.onabort = function () { db.close(); resolve(false); };
      });
    }).catch(function () { return false; });
  }
  function getPdf(loginUserId, slug) {
    return _vaultOpen().then(function (db) {
      return new Promise(function (resolve) {
        const rq = db.transaction(VAULT_STORE, "readonly").objectStore(VAULT_STORE).get(_vaultKey(loginUserId, slug));
        rq.onsuccess = function () { db.close(); resolve(rq.result || null); };
        rq.onerror = function () { db.close(); resolve(null); };
      });
    }).catch(function () { return null; });
  }

  global.DotBridge = {
    buildJobSnapshot: buildJobSnapshot,
    getBridge: getBridge,
    clearBridge: clearBridge,
    startHandoff: startHandoff,
    markCompleted: markCompleted,
    setBookingId: setBookingId,
    bindFiling: bindFiling,
    recordFilingSeconds: recordFilingSeconds,
    retarget: retarget,
    consumeReturn: consumeReturn,
    silentCompleteLogisticsDoc: silentCompleteLogisticsDoc,
    formDataForDoc: formDataForDoc,
    /* v44 — upload backup path */
    UPLOADABLE_DOCS: UPLOADABLE_DOCS,
    buildStampString: buildStampString,
    stampPdf: stampPdf,
    parsePdfStamp: parsePdfStamp,
    verifyUpload: verifyUpload,
    completeCompanions: completeCompanions,
    closeBridgeFor: closeBridgeFor,
    /* v60 */
    ICEGATE_PORT_CODES: ICEGATE_PORT_CODES,
    portCodeFromName: portCodeFromName,
    buildImportCompanionData: buildImportCompanionData,
    completeImportClosure: completeImportClosure,
    findIcegateFiling: findIcegateFiling,
    /* v46 — real ICEGATE PDFs kept for the ZIP exports */
    savePdf: savePdf,
    getPdf: getPdf,
  };
})(window);
