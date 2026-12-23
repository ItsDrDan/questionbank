// Sampler for the equilibrium game ("Equilibrium Park!", CHEM 3A Chapter 13). Runs the game's own question makers
// (topicQ(topic), the same ones its Skill Check uses) with Math.random seeded, shows each question with the game's own
// next(), copies the rendered prompt with its styles inlined, and grades the right answer with the game's own check()
// (multiple choice: the answer; typed numbers: the answer shown to the question's sig figs). Only items the game marks
// correct are kept.
// Skipped: questions that need the live lab (a lab task to do, or a particle/park picture that moves), "build the K
// expression" tiles, and two-step build-then-plug-in questions. Their plug-in steps are covered by "Calculating K".
// Ride Line and Lab mode questions are lab-based, so they are not sampled.
const { installInliner } = require('../sampler-kit');
const GAME = 'equilibrium';
const CH = ['3A-13'];
const TOPICS = [
  { key: 'dyn', slug: 'dynamic-equilibrium' },
  { key: 'kexpr', slug: 'k-expressions' },
  { key: 'kmag', slug: 'size-of-k' },
  { key: 'acid', slug: 'acid-base-equilibrium', ch: ['3A-13', '3A-12'] },
  { key: 'conc', slug: 'le-chatelier-concentration' },
  { key: 'temp', slug: 'le-chatelier-temperature' },
  { key: 'press', slug: 'le-chatelier-pressure-catalyst' },
  { key: 'apply', slug: 'equilibrium-in-real-life' },
  { key: 'calc', slug: 'calculating-k', want: 40 },
];

module.exports = async (page, ctx) => {
  await installInliner(page);
  const items = [], report = {};
  let seed = 8300;
  for (const t of TOPICS) {
    await ctx.seed(++seed);
    const r = await page.evaluate(({ key, want }) => {
      const strip = s => String(s == null ? '' : s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const out = [], seen = new Set(), shapes = {}, texts = {}, why = {}, bump = k => (why[k] = (why[k] || 0) + 1);
      const mode = TOPICS[key][1], orig = GEN[mode];
      let lastNew = 0;   /* stop a topic once 150 tries in a row add nothing new (keeps the nightly build quick) */
      for (let tries = 0; tries < 500 && out.length < (want || 30); tries++) {
        if (tries - lastNew > 150) { bump('stopped early'); break; }
        let q; try { q = topicQ(key); } catch (e) { bump('error: ' + e.message); continue; }
        if (!q) { bump('no question'); continue; }
        const bad = q.task ? 'lab task' : q.lab ? 'live lab picture' : q.type === 'build' ? 'build tiles' : q.then ? 'two-step'
          : q.type !== 'mc' && q.type !== 'num' ? 'type ' + q.type : /<canvas|<img/i.test((q.prompt || '') + (q.html || '')) ? 'picture' : '';
        if (bad) { bump(bad); continue; }
        // show it with the game's own next(), in the topic's own mode
        GEN[mode] = () => q; state.mode = mode; state.quiz = null;
        try { next(); } catch (e) { GEN[mode] = orig; bump('render: ' + e.message); continue; }
        GEN[mode] = orig;
        const parts = [];
        for (const sel of ['#qArea .prompt', '#qArea .qbox']) {
          const live = document.querySelector(sel); if (!live) continue;
          const el = live.cloneNode(true); live.after(el); const h = window.__inline(el); el.remove();
          if (strip(h) || /<svg|<table/.test(h)) parts.push('<div>' + h + '</div>');
        }
        const prompt = parts.join('');
        // grade with the game's own checker
        state.taskOk = true; state.done = false;
        if (q.type === 'mc') { state.sel = q.answer; }
        else { const n = document.getElementById('numIn'); if (!n) { bump('no number box'); continue; } n.value = nf(q.answer, q.sf); }
        check();
        const ok = state.done && /\bgood\b/.test(document.getElementById('fb').className);
        if (!ok) { bump('checker said no'); continue; }
        const shape = strip(prompt).split(/[?.](\s|$)/)[0].replace(/[0-9.,×⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, '#') + '|' + strip(q.answer).replace(/[0-9.,]+/g, '#');   // first sentence + answer
        if (q.type === 'mc' && (shapes[shape] = (shapes[shape] || 0) + 1) > 4) { bump('same question shape'); continue; }   /* multiple choice only: number questions with new values are new questions */
        const text = strip(prompt);   /* at most 2 items with identical visible text (e.g. "Which one is a strong acid?" with different choices) */
        if ((texts[text] = (texts[text] || 0) + 1) > 2) { bump('same text'); continue; }
        const sig = prompt + '|' + q.answer;
        if (seen.has(sig)) { bump('duplicate'); continue; }
        seen.add(sig);
        const fbHost = document.getElementById('fb'), hHost = document.getElementById('hintBox');
        const it = {
          type: q.type === 'num' ? 'number' : 'mc', prompt,
          hint: q.hint ? window.__inlineHTML(q.hint, hHost) : '',
          explain: q.why ? window.__inlineHTML(q.why, fbHost) : '',
        };
        if (q.type === 'mc') {
          it.choices = q.options.map(o => window.__inlineHTML(o, fbHost));
          it.answer = it.choices[q.options.indexOf(q.answer)];
          const w = q.options.map(o => o === q.answer || !q.whys || !q.whys[o] ? '' : window.__inlineHTML(q.whys[o], fbHost));
          if (w.some(Boolean)) it.why = w;
        } else {
          it.answer = Number(Number(q.answer).toPrecision(q.loose ? 6 : q.sf));   // stored as shown, not 0.00474154856...
          it.tolerance = 0.012; if (!q.loose) it.sigfigs = q.sf;
          if (q.unit) it.unit = q.unit;
          if (!q.loose) it.explain = (it.explain ? it.explain + ' ' : '') + '<p>Answer, to ' + q.sf + ' significant figures: <b>' + nf(q.answer, q.sf) + (q.unit ? ' ' + q.unit : '') + '</b></p>';
        }
        out.push(it); lastNew = tries;
      }
      return { out, why };
    }, { key: t.key, want: t.want });
    report[t.slug] = { kept: r.out.length, skipped: r.why };
    r.out.forEach((it, i) => items.push({
      skill: GAME + '.' + t.slug, courses: ['3A'], chapters: t.ch || CH, ...it,
      origin: 'original', from: { game: GAME, list: 'sample:' + t.key, index: i },
    }));
  }
  if (process.env.SAMPLER_REPORT) console.log(JSON.stringify(report, null, 1));
  return items;
};
