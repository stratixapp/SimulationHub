/* =========================================================================
   E-WAY BILL SIMULATOR - RULES TABLE
   Every number / switch that comes from law or a GSTN advisory lives HERE and nowhere else.
   When a rule changes: edit this file only, update `reviewed`, and bump CACHE in ../sw.js.
   Reviewed: 16 Dec 2026 against GSTN advisories and trade-press summaries. Re-verify against the
   official e-Way Bill portal (ewaybillgst.gov.in) before teaching from any figure.
   ========================================================================= */
(function (g) {
  "use strict";
  g.EWBRules = {
    reviewed: "16 Dec 2026",

    /* Rule 138(1) CGST Rules: movement of goods with consignment value above Rs 50,000 */
    THRESHOLD: 50000,

    /* From 1 Jan 2025 (GSTN advisory, Dec 2024): EWB cannot be generated for a document older than 180 days,
       and the total extension is capped at 360 days from the date the EWB was generated. */
    DOC_WINDOW_DAYS: 180,
    EXT_CAP_DAYS: 360,

    /* Rule 138(10) + Annexure: validity = 1 day per 200 km (or part) for regular cargo, 1 day per 20 km for
       over-dimensional cargo. Validity ends at 23:59 of the day N days after the date of generation. */
    KM_PER_DAY: 200,
    ODC_KM_PER_DAY: 20,

    /* Extension window: 8 hours before to 8 hours after the validity expires (GSTN advisory, 2020). */
    EXT_BEFORE_H: 8,
    EXT_AFTER_H: 8,

    /* Rule 138(9): cancel within 24 hours of generation, only if goods are not moved / not verified in transit. */
    CANCEL_HOURS: 24,

    /* Rule 138(...): recipient may reject within 72 hours of generation or before acceptance / delivery. */
    REJECT_HOURS: 72,

    /* Distance entered may not exceed the PIN-to-PIN distance by more than 10 %. */
    DIST_TOLERANCE: 0.10,

    /* Total invoice value may differ from taxable + taxes + other by this much (rupees). */
    VALUE_TOLERANCE: 2,

    /* 2-Factor Authentication: mandatory for every taxpayer and transporter from 1 April 2025 (portal banner).
       Set to false to skip the OTP step in the simulator login. */
    TWO_FA: true,

    /* Non-filer block (Rule 138E): EWB cannot be generated if the taxpayer has not filed GSTR-3B for two
       consecutive tax periods (CMP-08 for composition). Checked against the GST Portal Simulator's filings. */
    BLOCK_NON_FILERS: true,

    /* GSTN Advisory 687 (4 Nov 2026): from 1 Jan 2027 the e-Way Bill number grows from 12 to 14 digits and the Consolidated
       e-Way Bill number from 10 to 11 digits. Numbers issued before that date keep their old length and stay valid. */
    NUMBER_SWITCH: "2027-01-01", EWB_DIGITS: [12, 14], CEWB_DIGITS: [10, 11],

    /* Metro Rail is the 5th mode of transport: Notification 05/2026-CT (26 Oct 2026, effective 1 Nov 2026), GSTN Advisory 689
       (20 Nov 2026). Selecting it makes the Transport Document Number mandatory (generation, Part-B / vehicle update, CEWB). */
    MODES: ["Road", "Rail", "Air", "Ship", "Metro Rail"],
    DOC_LABEL: { "Rail": "Rail (RR No.)", "Air": "Air (Airway Bill No.)", "Ship": "Ship (Bill of Lading No.)", "Metro Rail": "Metro Rail (Transport Document No.)" },

    /* ON HOLD: GSTN advisory dated 29 Jul 2026 kept these on hold "until further notice"; the existing process
       continues. No revised date had been announced when this file was reviewed.
       Switch to true when GSTN notifies a new date. */
    SHIP_TO_GSTIN_MANDATORY: false,   // mandatory "Ship To GSTIN" (use URP if unregistered) in Bill-To/Ship-To
    CLOSURE_FACILITY: false,          // voluntary EWB closure after delivery (same day / next day)

    /* GST rate slabs offered in the item grid. 12 % and 28 % were retired on 22 Sep 2025 (GST 2.0), so every
       document inside the 180-day window now uses the slabs below. */
    RATES_INTRA: ["0", "0.125", "0.75", "1.5", "2.5", "9", "20"],     // CGST = SGST (each)
    RATES_INTER: ["0", "0.25", "1.5", "3", "5", "18", "40"],          // IGST
    RATES_CESS: ["0", "1", "5", "12", "21", "22", "36", "60", "65", "71", "72", "89", "96", "142", "160", "204"],

    sources: [
      "CGST Rules 2017, Rule 138 to 138E (e-way bill)",
      "GSTN advisory, Dec 2024: 180-day document window and 360-day extension cap (from 1 Jan 2025)",
      "e-Way Bill portal banner: 2-Factor Authentication mandatory from 1 Apr 2025",
      "GSTN advisories 20 May, 9 Jun, 17 Jun 2026 + FAQs 2 Jul 2026: Ship-To GSTIN and closure",
      "GSTN advisory 29 Jul 2026: those enhancements kept on hold until further notice",
      "GSTN Advisory 687 (4 Nov 2026): EWB number 14 digits, CEWB 11 digits from 1 Jan 2027",
      "Notification 05/2026-CT + GSTN Advisory 689 (20 Nov 2026): Metro Rail as the fifth mode of transport"
    ]
  };
})(window);
