/* Writes workbook2/casebook.json from the Labour Law Lab cases (the same data the app uses): used to print the Labour Law Case Book. */
const L = require('../labour/labour-lab.js'); const fs = require('fs'); const path = require('path');
const out = L.CASES.map((c) => ({ id: c.id, country: c.country, topic: c.topic, level: c.level, title: c.title, facts: c.facts, q: c.q, kind: c.kind, options: c.options || null, unit: c.unit || null, answer: L.fmt(c, L.answerOf(c)), answerIndex: c.kind === 'choice' ? c.answer : null, hint: c.hint, why: c.why, ref: c.ref }));
fs.writeFileSync(path.join(__dirname, '..', 'workbook2', 'casebook.json'), JSON.stringify(out, null, 1)); console.log('cases', out.length);
