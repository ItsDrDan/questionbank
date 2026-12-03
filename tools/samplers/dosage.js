// Sampler for "Dose Right!" (dosage; CHEM 3A Ch 1 conversion factors + Ch 9 percent solutions and dilution).
// Runs each practice mode's own mixer (MODE_GEN[mode]) with a fixed seed and keeps the questions that fit the bank:
// typed numbers (type 'num') and multiple choice (type 'mc'). Every kept item is shown with the game's own next()
// and graded by the game's own check() (gradeNum / option ok) with the right answer typed or picked.
// Left out (answers can't be typed or picked): Factor Builder tile chains (type 'setup'), syringe draws (type 'syringe',
// slider only), pump settings (type 'pump', slider only), the "Rate and time" pump watch (needs the live pump),
// Patient Cases (multi-step stories) and Skill Check (a one-try mix of the same generators).
// Shared items are kept in one skill only: Safe charting under Syringe Lab (the game's TOPICS group for 'note');
// Catch the Error items under the mode whose mixer uses that key (Factor Builder keeps the label + gram keys).
const GAME = 'dosage';
const NOTE = '<p style="font-size:0.85em;color:#51606b">Math practice only. Orders and limits are made up, and so are most drug names.</p>';
const MODES = [
  { mode: 'setup', want: 24, keep: ['catch.label', 'catch.gram'] },
  { mode: 'syringe', want: 36, keep: ['label.read', 'sense.one', 'sense.size', /^note\./] },
  { mode: 'weight', want: 40, keep: [/^weight\.(kg|dose|vol|divided|bottle|range)$/, 'catch.lb', 'catch.lbx', 'catch.day', 'sense.kg'] },
  { mode: 'iv', want: 36, keep: ['iv.gtt', 'iv.time', 'catch.drip'] },
  { mode: 'percent', want: 40, keep: [/^percent\./, 'catch.pct', 'catch.dil'] },
];
// Ch 9: percent (m/v) and dilution. Percent used as a conversion factor (grams, volume, the 1 mL vs 100 mL catch) is also Ch 1.
const chaptersOf = code => /^percent\.(dilute|water|stock)$|^catch\.dil$/.test(code) ? ['3A-9']
  : /^percent\.(grams|volume)$|^catch\.pct$/.test(code) ? ['3A-9', '3A-1'] : ['3A-1'];

module.exports = async (page, ctx) => {
  await require('../sampler-kit.js').installInliner(page);
  const items = [];
  let seed = 4200, rejected = 0;
  for (const m of MODES) {
    await ctx.seed(++seed);
    const res = await page.evaluate(({ m }) => {
      const keep = m.keep.map(k => typeof k === 'string' ? k : new RegExp(k.source));
      const ok = code => keep.some(k => typeof k === 'string' ? k === code : k.test(code));
      const strip = s => String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      // 1) generate (all random draws happen here, before any grading)
      const qs = [], seen = new Set(), left = {};
      for (let tries = 0; tries < 1500 && qs.length < m.want; tries++) {
        const q = MODE_GEN[m.mode]();
        const code = q.item || 'dose-' + q.topic;
        if (q.type !== 'num' && q.type !== 'mc') { left[q.type] = (left[q.type] || 0) + 1; continue; }
        if (q.sim) { left['pump watch'] = (left['pump watch'] || 0) + 1; continue; }
        if (!ok(code)) continue;
        const ans = q.type === 'mc' ? q.options.find(o => o.ok).t : q.show;
        const key = strip(q.prompt) + '|' + strip(q.panel || '') + '|' + ans;
        if (seen.has(key)) continue; seen.add(key);
        qs.push(q);
      }
      // 2) render with the game's own next() and grade with its own check()
      const realPick = window.pickQ, out = [];
      let bad = 0;
      state.quiz = null; state.kase = null; state.mode = m.mode;
      for (const q of qs) {
        window.pickQ = () => q;
        next();
        if (q.type === 'num') document.getElementById('numIn').value = q.show;
        else state.sel = q.options.findIndex(o => o.ok);
        check();
        const good = state.done && /\bgood\b/.test(document.getElementById('fb').className);
        if (!good) { bad++; continue; }
        const fbHost = document.getElementById('fb'), qHost = document.getElementById('qArea');
        const panel = q.panel ? window.__inlineHTML(q.panel, qHost) : '';
        const explain = window.__inlineHTML((q.show ? `<div><b>${q.show} ${q.unit}</b></div>` : '') + q.why, fbHost);
        const it = { code: q.item || 'dose-' + q.topic, prompt: q.prompt + (panel ? '<div>' + panel + '</div>' : ''), hint: q.hints.join(' '), explain };
        if (q.type === 'mc') {
          it.type = 'mc'; it.choices = q.options.map(o => o.t); it.answer = q.options.find(o => o.ok).t;
          it.why = q.options.map(o => o.ok ? '' : (o.w || ''));
          if (!it.why.some(Boolean)) delete it.why;
        } else {
          it.type = 'number'; it.answer = Number(q.show); it.unit = q.unit;
          if (q.whole) { it.tolerance = 0; it.whole = q.wholeName || 'number'; }
          else { it.tolerance = 0.006; it.sigfigs = q.sf; }   // gradeNum: within 0.6% and exactly q.sf significant figures
        }
        out.push(it);
      }
      window.pickQ = realPick;
      return { out, bad, left };
    }, { m: { ...m, keep: m.keep.map(k => typeof k === 'string' ? k : { source: k.source }) } });
    rejected += res.bad;
    if (res.bad) console.warn(`dosage ${m.mode}: ${res.bad} item(s) failed the game's checker and were dropped`);
    console.log(`  dosage/${m.mode}: kept ${res.out.length}; not representable`, JSON.stringify(res.left));
    res.out.forEach((r, index) => {
      const it = { skill: `${GAME}.${m.mode}`, courses: ['3A'], chapters: chaptersOf(r.code), type: r.type, prompt: r.prompt + NOTE };
      if (r.type === 'mc') { it.choices = r.choices; it.answer = r.answer; if (r.why) it.why = r.why; }
      else {
        it.answer = r.answer; if (r.unit) it.unit = r.unit; it.tolerance = r.tolerance;
        if (r.sigfigs) it.sigfigs = r.sigfigs;
      }
      if (r.hint) it.hint = r.hint;
      it.explain = r.explain;
      it.origin = 'original';
      it.from = { game: GAME, list: 'sample:' + m.mode, index };
      items.push(it);
    });
  }
  console.log(`  dosage: ${rejected} item(s) rejected by the game's checker in all`);
  return items;
};
