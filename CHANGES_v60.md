# v60 - ICEGATE <-> Logistics: port codes, import closure, return flow

## Fixed
- Port codes (one table now, shared/tcos-bridge.js -> DotBridge.ICEGATE_PORT_CODES): Mumbai Sea = INBOM1 (was INBOM4 = air);
  "Kolkata (CCU) Airport" no longer maps to the sea code INCCU1; Vizhinjam now has a code (INTRV01, confirmed by the trainer);
  Logistics Shipping Bill table (customs-forms.js SB_PORTS): INBOM4/INBLR4 were wrong, air cargo stations added; hint texts corrected.
- Import: paying the duty used to send the student back to Logistics BEFORE Out of Charge, so Out of Charge + companions never completed.
  Now the return happens at Out of Charge. After payment the student clicks "Next" ("Finish the import" wizard, tcos/js/import-closure.js):
  CFS gate-in + Out of Charge are done by ICEGATE, the five documents (Assessment Copy, Duty Calculation, Duty Challan, Examination Report,
  Out of Charge) are shown fully auto-filled, Finish -> back to Logistics (10 s countdown, PDF download offered).
- The five documents now carry EVERY field (DotBridge.buildImportCompanionData), validated against each Logistics document's own rules,
  and are included in the ZIP export (they used to be skipped / blank). Also used by the PDF-upload backup.
- Viewing (not only downloading) a finished Shipping Bill / Bill of Entry offers the automatic return.
- "Cancel & return without finishing" now opens THAT document's page in Logistics (with "Already done it in ICEGATE? Upload the PDF here")
  instead of the dashboard.
## Tests: tests/run-all.js section [8] (94 checks, all green). Service worker cache: skelora-v107.
## Not changed (accuracy items to review): flat 18% IGST / 10% SWS, static FX_TO_INR, unknown HS code defaults to 10% BCD.
## Ports added (both simulators, identical lists)
- India: 57 ports/airports (was 35): +7 sea (Haldia, Sikka, Navlakhi, Bhavnagar, Karaikal, Pondicherry, Beypore) +15 airports
  (Lucknow, Amritsar, Nagpur, Indore, Mangaluru, Visakhapatnam, Bhubaneswar, Guwahati, Varanasi, Chandigarh, Srinagar, Tiruchirappalli, Madurai, Surat, Kannur).
  ICEGATE codes added to the shared table + Logistics Shipping Bill table (INKRK1, INPNY1, INBEY1, INBHV1 etc. - verify against the ICEGATE location list).
- Foreign: 294 ports/airports (was 188) across the existing 38 countries (e.g. USA +8, China +6, UK +5, Germany +5, Italy +5, Brazil +5, Japan +5 ...).
- Vizhinjam code = INTRV01 (trainer confirmed); code-format checks widened to allow 5 characters after "IN".
## Standalone ICEGATE (no bridge)
- The Logistics Simulator Login ID + password now also signs in to ICEGATE directly (tcos/js/app.js igSkeloraCredential; Skelora hash check,
  account mirrored into ICEGATE's user store, User ID = Login ID in capitals). Works in supplychain-tcos too.
- A Shipping Bill / Bill of Entry filed this way and downloaded as PDF uploads in Logistics with no extra setup (same student, same browser;
  the IEC on the filing must match the Lot's IEC). Tests: run-all.js section [9] (102 checks).
- Hub opening page: original design kept (redesign tried and reverted). sw cache dot-ecosystem-hub-v22 so browsers drop the redesigned copy.
- Hub opening page: NEW design (your index.html) wired: licence + Access ID, search/Ctrl+K, nav, Updates/User Guide/Support/My Access popups, Install, PWA links. Certificates and Progress & Reports = popups saying they live inside each simulator. Previous page kept as index-classic.html. 3 sims (construction, gcc, internship) show Coming Soon until their folders exist. sw cache v23.
