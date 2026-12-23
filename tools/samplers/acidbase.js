// Sampler for the acidbase game ("Proton Swap!", CHEM 3A Ch 12 acids and bases).
// Runs each mode's own question maker (GEN[mode]) with Math.random seeded, shows the question with the game's own
// next() so the prompt can be inlined, and grades the right answer with the game's own check() (mc: the right option
// selected; typed: the answer typed with the game's decimal places / sig figs). Items the checker rejects are dropped
// and counted.
// Lab questions: most need the lab (the prompt refers to what the student saw: beaker particles, buret reading, buffer
// mmol counts, indicator colors of a picked household item), so they are left out. Five lab questions whose prompt
// stands alone (pOH at a pH, [H⁺] ratio between two pHs, phenolphthalein's turning point, blood pH 7.40, [H⁺] of pure
// water) are kept without the lab step.
// Skipped: Brønsted–Lowry label builder (type 'label', one role button per species) and Skill Check (it draws from the
// same generators as the other modes, via topicQ).
const { installInliner } = require('../sampler-kit');
const GAME = 'acidbase', CH = ['3A-12'];
const MODES = ['id', 'ph', 'calc', 'pairs', 'titrate', 'buffer'];
// lab questions whose prompt is complete without the lab (q.item codes set by the game)
const LAB_OK = ['ph.pOHLab', 'ph.ratioLab', 'ph.pinkLab', 'ph.bloodLab', 'ph.waterLab'];

module.exports = async (page, ctx) => {
  await installInliner(page);
  const items = [];
  let seed = 5200, rejected = 0;
  for (const mode of MODES) {
    await ctx.seed(++seed);
    const raw = await page.evaluate(({ mode, want, LAB_OK }) => {
      const out = [], seen = new Set(), why = {}, sameText = {}, sameType = {};
      const note = k => (why[k] = (why[k] || 0) + 1);
      const keep = (h) => /class=/.test(h || '') ? window.__inlineHTML(h, document.getElementById('fb')) : (h || '');
      const gen = GEN[mode];
      state.mode = mode; state.quiz = null;
      let lastNew = 0;   /* stop a mode once 200 tries in a row add nothing new */
      for (let tries = 0; tries < 700 && out.length < want; tries++) {
        if (tries - lastNew > 200) { note('stopped early'); break; }
        let q; try { q = gen(); } catch (e) { note('error: ' + e.message); continue; }
        if (q.type === 'label') { note('label builder'); continue; }
        if (q.lab || q.task) {
          if (!LAB_OK.includes(q.item)) { note('needs the lab (' + (q.item || '?') + ')'); continue; }
          q.lab = null; q.task = null;
        }
        if (q.type !== 'mc' && q.type !== 'num') { note('type ' + q.type); continue; }
        // show it with the game's own renderer
        GEN[mode] = () => q;
        try { next(); } catch (e) { GEN[mode] = gen; note('render error: ' + e.message); continue; }
        GEN[mode] = gen;
        const area = document.getElementById('qArea');
        const parts = [];
        for (const sel of ['.prompt', '.qbox']) {
          const live = area.querySelector(sel); if (!live) continue;
          const el = live.cloneNode(true); live.after(el);
          el.querySelectorAll('.mini4').forEach(x => x.remove());   // the pH "four corners" helper card shown with every calculator question
          // red cabbage tubes and color standards are empty boxes sized by CSS; the inliner keeps no width/height, so keep them here
          el.querySelectorAll('.cabtube,.cabsw').forEach(x => { const r = x.getBoundingClientRect(); x.style.width = Math.round(r.width) + 'px'; x.style.height = Math.round(r.height) + 'px'; });
          const h = window.__inline(el); el.remove();
          if (h) parts.push((sel === '.prompt' ? '<p>' : '<div>') + h + (sel === '.prompt' ? '</p>' : '</div>'));
        }
        let prompt = parts.join('').replace(/🧪\s*EXP 12[ab](\s*pre-lab)?\s*/g, '');   // class-only lab tags mean nothing outside his course
        // grade the right answer with the game's own checker
        let given;
        state.taskOk = true;
        if (q.type === 'mc') { state.sel = q.answer; given = q.answer; }
        else {
          given = q.kind === 'log' ? q.answer.toFixed(q.dp) : nf(q.answer, q.sf);
          document.getElementById('numIn').value = given;
        }
        document.getElementById('fb').className = 'fb';
        check();
        const ok = state.done && /\bgood\b/.test(document.getElementById('fb').className);
        if (!ok) { note('rejected by the game checker'); out.push({ rejected: true, prompt: q.prompt, given }); continue; }
        // keep the bank varied: at most 2 items with identical visible text (red-cabbage tubes differ only by color)
        // and at most 6 of one question type per mode (blood-gas cases, "which combination makes a buffer?")
        const text = prompt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if ((sameText[text] = (sameText[text] || 0) + 1) > 2) { note('same text'); continue; }
        if (q.item && (sameType[q.item] = (sameType[q.item] || 0) + 1) > 6) { note('same question type'); continue; }
        // lecture-slide pointers ("Lecture 27 slide 14.") mean nothing outside Dr. Dan's class
        let hint = String(q.hint || '').replace(/^(Lecture \d+ )?[Ss]lide \d+[.:]\s*/, '').replace(/^(?!p(H|OH|K)\b|g )[a-z]/, c => c.toUpperCase());   // keep pH, pOH, pKa and a leading gram unit lowercase
        // these two hints point at the pH Lab, which the bank item does not show
        if (q.item === 'ph.ratioLab') hint = hint.replace('in the [H⁺] corner', 'of [H⁺] at the two pH values');
        if (q.item === 'ph.pinkLab') hint = 'Phenolphthalein is colorless in acid and in neutral water. It turns pink only in base.';
        const explain = String(q.why || '').replace(/\s*\(Lecture \d+[^)]*\)/g, '');
        const item = { prompt, hint: keep(hint), explain: keep(explain), tag: q.item || '' };
        if (q.type === 'mc') {
          item.type = 'mc'; item.choices = q.options.slice(); item.answer = q.answer;
          item.why = q.options.map(o => o === q.answer ? '' : keep(q.whys[o] || ''));
          if (!item.why.some(Boolean)) delete item.why;
        } else if (q.kind === 'log') {
          const t = q.answer.toFixed(q.dp);
          item.type = 'number'; item.answer = Number(t);
          item.dp = q.dp;
          item.sigfigs = t.replace('-', '').replace('.', '').replace(/^0+/, '').length || q.dp;   // decimal places as sig figs (6.82 → 3)
          item.tolerance = (Math.pow(10, -q.dp) / Math.abs(item.answer)) * 1.000001; // the game allows ±1 in the last decimal place (exact, not rounded down)
          item.prompt += '<p style="font-size:0.9em">Give <b>' + q.dp + ' decimal place' + (q.dp > 1 ? 's' : '') + '</b> (log rule: decimal places in a p-value = sig figs in the concentration).</p>';
        } else {
          item.type = 'number'; item.answer = Number(q.answer.toPrecision(q.sf)); item.sigfigs = q.sf; item.tolerance = 0.012;
          if (q.unit) item.unit = q.unit;
          item.prompt += '<p style="font-size:0.9em">Round to <b>' + q.sf + ' significant figures</b>.</p>';
        }
        const sig = item.prompt + '|' + JSON.stringify(item.answer);
        if (seen.has(sig)) { note('duplicate'); continue; }
        seen.add(sig); out.push(item); lastNew = tries;
      }
      return { out, why };
    }, { mode, want: 36, LAB_OK });
    if (ctx.log !== false) console.log(`  ${GAME}/${mode}: kept ${raw.out.filter(r => !r.rejected).length}; left out`, JSON.stringify(raw.why));
    let index = 0;
    for (const r of raw.out) {
      if (r.rejected) { rejected++; continue; }
      const it = { skill: `${GAME}.${mode}`, courses: ['3A'], chapters: CH, type: r.type, prompt: r.prompt };
      if (r.type === 'mc') { it.choices = r.choices; it.answer = r.answer; if (r.why) it.why = r.why; }
      else { it.answer = r.answer; if (r.unit) it.unit = r.unit; it.tolerance = r.tolerance; it.sigfigs = r.sigfigs; }
      if (r.hint) it.hint = r.hint;
      if (r.explain) it.explain = r.explain;
      it.origin = 'original';
      it.from = { game: GAME, list: `sample:${mode}`, index: index++ };
      items.push(it);
    }
  }
  if (ctx.log !== false) console.log(`  ${GAME}: game checker rejected ${rejected} item(s)`);
  return items;
};
