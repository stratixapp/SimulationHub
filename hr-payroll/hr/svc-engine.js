/* Dot Ecosystem Employee-service engine — pure (no DOM, no storage). HR tickets with SLA tracking, document requests (certificates and letters),
 * profile change requests. Times are ISO-8601 UTC strings; SLA arithmetic is in whole minutes. Fictional practice data only. */
(function (root) {
  'use strict';
  const Org = (typeof require === 'function' && typeof module === 'object') ? require('../org/org-engine.js') : root.OrgEngine;
  const ed = Org.epochDay; const ctrl = /[\u0000-\u001f\u007f]/; const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const CATS = ['Payroll query', 'Leave and attendance', 'Benefits', 'IT and access', 'Policy question', 'Other'];
  const SLA_HOURS = { Low: 72, Normal: 48, High: 24, Urgent: 8 }; const MAX_OPEN = 5; const REOPEN_DAYS = 7;
  const DOC_TYPES = { IN: ['Employment certificate', 'Salary certificate', 'Address proof letter', 'Experience letter'], AE: ['Employment certificate', 'Salary certificate (letter)', 'No-objection letter'] };
  const text = (o, k, label, min, max, e) => { const v = str(o[k]); if (!v) e[k] = label + ' is required'; else if (ctrl.test(v.replace(/\n/g, ' '))) e[k] = label + ' contains control characters'; else if (v.length < min) e[k] = label + ' is too short (min ' + min + ')'; else if (v.length > max) e[k] = label + ' is too long (max ' + max + ')'; };
  const ms = (iso) => Date.parse(iso); const addHours = (iso, h) => new Date(ms(iso) + h * 3600000).toISOString();

  /* ---------- tickets ---------- */
  function validateTicket(t, ctx) {
    const e = {}; if (!CATS.includes(t.category)) e.category = 'Choose a category'; if (!SLA_HOURS[t.priority]) e.priority = 'Choose a priority'; text(t, 'subject', 'Subject', 5, 100, e); text(t, 'description', 'Description', 10, 1000, e);
    if ((ctx.existing || []).filter((x) => x.empKey === t.empKey && ['Open', 'In progress', 'Resolved'].includes(x.status)).length >= MAX_OPEN) e._ = 'You already have ' + MAX_OPEN + ' open tickets; wait for some to be closed';
    return e;
  }
  function createTicket(t, ctx, now) { const e = validateTicket(t, ctx); if (Object.keys(e).length) return { ok: false, errors: e }; const r = clone(t); r.subject = r.subject.trim(); r.description = r.description.trim(); r.status = 'Open'; r.createdAt = now; r.dueAt = addHours(now, SLA_HOURS[r.priority]); r.assignee = null; r.comments = []; r.resolution = null; r.history = [{ at: now, by: t.createdBy, action: 'Created' }]; return { ok: true, ticket: r }; }
  /* SLA: Met/Breached once resolved; otherwise Breached after dueAt, Due soon in the last quarter of the window, else On track. */
  function slaStatus(t, now) {
    const window = SLA_HOURS[t.priority] * 3600000, due = ms(t.dueAt); if (t.resolvedAt) return ms(t.resolvedAt) <= due ? 'Met' : 'Breached'; const left = due - ms(now);
    return left < 0 ? 'Breached' : left * 4 <= window ? 'Due soon' : 'On track';
  }
  const minutesLeft = (t, now) => Math.floor((ms(t.dueAt) - ms(now)) / 60000);
  function transition(t, to, o) {
    const from = t.status; const n = clone(t); const log = (a) => n.history.push({ at: o.now, by: o.actor, action: a });
    if (to === 'In progress') { if (from !== 'Open') return { ok: false, error: 'Only an open ticket can be picked up' }; if (!o.hr) return { ok: false, error: 'Only HR can pick up a ticket' }; n.assignee = o.actor; log('Picked up'); }
    else if (to === 'Resolved') { if (from !== 'In progress') return { ok: false, error: 'Pick the ticket up before resolving it' }; if (!o.hr) return { ok: false, error: 'Only HR can resolve a ticket' }; if (!str(o.note) || ctrl.test(o.note.replace(/\n/g, ' ')) || o.note.length < 10 || o.note.length > 500) return { ok: false, error: 'A resolution of 10–500 characters is required' }; n.resolution = o.note.trim(); n.resolvedAt = o.now; log('Resolved'); }
    else if (to === 'Closed') { if (from === 'Resolved') { n.closedAt = o.now; log('Closed'); } else if (from === 'Open' && o.actor === t.createdBy) { n.closedAt = o.now; log('Withdrawn'); } else return { ok: false, error: 'Only a resolved ticket can be closed (or an open one withdrawn by its owner)' }; }
    else if (to === 'Open') { if (from !== 'Resolved') return { ok: false, error: 'Only a resolved ticket can be reopened' }; if (o.actor !== t.createdBy) return { ok: false, error: 'Only the ticket owner can reopen it' }; if (ms(o.now) - ms(t.resolvedAt) > REOPEN_DAYS * 86400000) return { ok: false, error: 'It can be reopened only within ' + REOPEN_DAYS + ' days of resolution' }; if (!str(o.note) || o.note.length < 5 || o.note.length > 300) return { ok: false, error: 'Say why it is being reopened (5–300 characters)' }; n.resolvedAt = null; n.resolution = null; n.reopened = (n.reopened || 0) + 1; log('Reopened'); }
    else return { ok: false, error: 'Unknown status' };
    n.status = to; return { ok: true, ticket: n };
  }
  function addComment(t, c, now) { if (['Closed'].includes(t.status)) return { ok: false, error: 'A closed ticket accepts no comments' }; const e = {}; text(c, 'text', 'Comment', 2, 500, e); if (c.internal && !c.hr) e.text = 'Only HR can leave an internal note'; if (Object.keys(e).length) return { ok: false, errors: e }; const n = clone(t); n.comments.push({ by: c.by, hr: !!c.hr, internal: !!c.internal, text: c.text.trim(), at: now }); return { ok: true, ticket: n }; }
  const visibleComments = (t, hr) => t.comments.filter((c) => hr || !c.internal);

  /* ---------- document requests ---------- */
  function validateDocRequest(r, ctx) {
    const e = {}; if (!(DOC_TYPES[ctx.country] || []).includes(r.type)) e.type = 'Choose a document type'; text(r, 'purpose', 'Purpose', 5, 150, e); if (r.addressedTo) { if (ctrl.test(r.addressedTo) || r.addressedTo.length > 100) e.addressedTo = 'Addressee max 100 characters'; }
    if (r.type === 'Experience letter' && !ctx.exited) e.type = 'An experience letter is issued only after exit';
    if ((ctx.existing || []).some((x) => x.empKey === r.empKey && x.type === r.type && ['Requested', 'In preparation'].includes(x.status))) e.type = 'You already have an open request for this document'; return e;
  }
  const createDocRequest = (r, ctx, now) => { const e = validateDocRequest(r, ctx); if (Object.keys(e).length) return { ok: false, errors: e }; const n = clone(r); n.purpose = n.purpose.trim(); n.status = 'Requested'; n.createdAt = now; n.history = [{ at: now, by: r.createdBy, action: 'Requested' }]; return { ok: true, request: n }; };
  function docStep(r, to, o) {
    const n = clone(r); if (!o.hr) return { ok: false, error: 'Only HR can process document requests' }; if (o.actor === r.createdBy) return { ok: false, error: 'Maker-checker: HR cannot process their own document request' };
    if (to === 'In preparation') { if (r.status !== 'Requested') return { ok: false, error: 'Only a new request can be taken into preparation' }; }
    else if (to === 'Issued') { if (!['Requested', 'In preparation'].includes(r.status)) return { ok: false, error: 'This request is already closed' }; if (!o.reference || !/^DR-\d{4}-\d{4}$/.test(o.reference)) return { ok: false, error: 'A valid reference is required' }; n.reference = o.reference; n.issuedOn = o.now.slice(0, 10); }
    else if (to === 'Rejected') { if (!['Requested', 'In preparation'].includes(r.status)) return { ok: false, error: 'This request is already closed' }; if (!str(o.note) || o.note.length < 5 || o.note.length > 200 || ctrl.test(o.note)) return { ok: false, error: 'A rejection reason of 5–200 characters is required' }; n.rejection = o.note.trim(); }
    else return { ok: false, error: 'Unknown status' };
    n.status = to; n.history.push({ at: o.now, by: o.actor, action: to }); return { ok: true, request: n };
  }
  const docReference = (year, n) => 'DR-' + year + '-' + String(n).padStart(4, '0');

  /* ---------- profile change requests ---------- */
  const FIELDS = { phone: { label: 'Phone', test: (v) => /^\+?\d[\d ]{6,14}$/.test(v) }, address: { label: 'Address', test: (v) => v.length >= 10 && v.length <= 200 && !ctrl.test(v.replace(/\n/g, ' ')) }, emergencyContactName: { label: 'Emergency contact name', test: (v) => v.length >= 2 && v.length <= 80 && !ctrl.test(v) }, emergencyContactPhone: { label: 'Emergency contact phone', test: (v) => /^\+?\d[\d ]{6,14}$/.test(v) } };
  function validateProfileChange(c, current) {
    const e = {}; if (!FIELDS[c.field]) { e.field = 'This field cannot be changed here'; return e; } const v = str(c.value); if (!v) e.value = FIELDS[c.field].label + ' is required'; else if (!FIELDS[c.field].test(v)) e.value = FIELDS[c.field].label + ' is not valid'; else if (v === str(current[c.field])) e.value = 'This is already your current value'; return e;
  }
  function decideProfileChange(c, how, o) {
    if (c.status !== 'Pending') return { ok: false, error: 'Only a pending change can be decided' }; if (!o.hr) return { ok: false, error: 'Only HR can decide profile changes' }; if (o.actor === c.createdBy) return { ok: false, error: 'Maker-checker: you cannot approve your own change' };
    const n = clone(c); if (how === 'reject') { if (!str(o.note) || o.note.length < 5 || o.note.length > 200) return { ok: false, error: 'A rejection reason of 5–200 characters is required' }; n.status = 'Rejected'; n.rejection = o.note.trim(); } else if (how === 'approve') n.status = 'Approved'; else return { ok: false, error: 'Unknown decision' };
    n.decidedBy = o.actor; n.decidedAt = o.now; return { ok: true, change: n };
  }

  const api = { CATS, SLA_HOURS, MAX_OPEN, REOPEN_DAYS, DOC_TYPES, FIELDS, addHours, validateTicket, createTicket, slaStatus, minutesLeft, transition, addComment, visibleComments, validateDocRequest, createDocRequest, docStep, docReference, validateProfileChange, decideProfileChange };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SvcEngine = api;
})(typeof self !== 'undefined' ? self : this);
