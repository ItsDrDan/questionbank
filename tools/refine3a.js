// Per-question CHEM 3A chapter tags for the Final Boss bank.
// build.js tags a whole topic at once (every "matter" question got Chapters 1 and 7). This files each question where the
// live CHEM 3A textbook teaches it: matter in 2.1 (scientific method), 4.1 and 4.2 (classifying, properties, changes), 7.1 and 8.1
// (states); temperature conversions in Chapter 1; every stoichiometry question, with heat, gases or solutions, in Chapter 11.
// 0 = no chapter of the live book teaches it (attraction between ions), so it stays in final exam review only.
// A new "matter" question must be added here: refine3a throws until it is.
'use strict';
const MAP = {
  0: '35cb503d e65080d1 5e354d74 b479e8bd',
  1: '08d16110 3e54b84e f9980f07 27ff58a2 dc2b502a',
  2: '4e4552fd 5a088182 1df1be00 b1ed2579 fb9548be',
  4: '03a2929b 12de46b2 ff92b8ff 1bd40ea3 4db15b88 3f764ba7 01f63242 6ceecd8b 0d7d3a9b dd51f1b5 c733383e b775a857 61e2b3b1 2f475689 482fef34 76ea23e9 35ccc9f7 ' +
     '976b4229 91c2a53b a096e7ec 60286519 25f0f798 64823b28 b0e79cad 08571bc2 23b3073d 0393d534',   // the second line: questions with pictures
  7: '37fbc6d5 2305aaac 06d53432 44c0e5fe',
  8: '6d07a231 8d71703c bf58bb5a',
  11: '97e94c79 806dc9dd b552043a 2155f4bb 86d2b8d8 fdfc9d55 6e0320ab 09bfc501 d15c0bb3 a13ff109 5699a393 999fcd20 cd09ad0f f71efa3a c7d46c75 bbe72c85 0242001c',
};
const CH = {}; for (const c in MAP) MAP[c].split(' ').forEach(id => { CH['finalexam-' + id] = +c; });

function refine3a(item) {
  if (!/^finalexam\.3a\./.test(item.skill || '')) return item.chapters;
  const c = CH[item.id];
  if (c === undefined) { if (item.skill === 'finalexam.3a.matter') throw new Error(item.id + ': add this matter question to tools/refine3a.js'); return item.chapters; }
  return (c ? ['3A-' + c] : []).concat(item.chapters.filter(x => !/^3A-\d+$/.test(x)));
}
module.exports = { refine3a, CH };
