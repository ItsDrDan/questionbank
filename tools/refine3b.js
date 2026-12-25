// Per-question CHEM 3B chapter tags for the practice banks.
// The samplers tag a whole mode with every chapter it can touch (Organic Origins "name" = Units 2,4,5,7,8),
// so a question about an amide showed up under "Unit 2 · Alkanes" in the Daily 5. This reads the question
// itself (answer, explanation, prompt text) and narrows the tags to the units the compound or reaction
// actually belongs to. Hub chapter ids: 1 structure & functional groups, 2 alkanes/alkenes/alkynes,
// 3 aromatics, 4 alcohols/phenols/thiols/ethers, 5 aldehydes & ketones, 6 chirality,
// 7 carboxylic acids & esters, 8 amines & amides, 9 carbohydrates.
'use strict';
const { refine3a } = require('./refine3a');

const strip = s => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// functional-group word -> unit
const GROUP = [
  [/carboxylic acid|\bacid\b/, '7'], [/\bester\b|carboxylate/, '7'],
  [/\bamide\b/, '8'], [/\bamine\b/, '8'],
  [/aldehyde|ketone|hemiacetal|\bacetal\b/, '5'],
  [/\balcohol\b|\bphenol\b|\bether\b|\bthiol\b|sulfide|thioether/, '4'],
  [/aromatic|benzene|phenyl/, '3'],
  [/alkane|alkene|alkyne|halide|haloalkane|hydrocarbon/, '2'],
];
function groupUnit(text) { text = String(text || '').toLowerCase(); for (const [re, u] of GROUP) if (re.test(text)) return u; return null; }

// IUPAC/common name -> unit, by suffix (highest-priority group first, as in naming)
function nameUnit(name) {
  const n = String(name || '').toLowerCase().trim();
  if (!n) return null;
  if (/oic acid\b|\bacid\b|oate\b|carboxylate/.test(n)) return '7';
  if (/amide\b/.test(n)) return '8';
  if (/amine\b|ammonium\b|anilin/.test(n)) return '8';
  if (/(^|[^a-z])(di|tri)?(meth|eth|prop|but|pent|hex|hept|oct|non|dec|undec|dodec)[a-z]*(an|en|yn)al\b|anal\b|enal\b|ynal\b|aldehyde\b|formaldehyde|acetaldehyde|benzaldehyde/.test(n)) return '5';
  if (/one\b|acetone|acetal\b|hemiacetal/.test(n)) return '5';
  if (/thiol\b|phenol\b|ol\b|\bether\b|oxy[a-z]+ane\b|oxy[a-z]*benz/.test(n)) return '4';
  if (/benzene|toluene|phenyl|xylene|naphthalene|styrene|aromatic/.test(n)) return '3';
  if (/yne\b|ene\b|ane\b|alkane|alkene|alkyne|cyclo/.test(n)) return '2';
  return null;
}

// compound names in free text (used for reaction prompts: "3-hexene + H₂O ⟶ 3-hexanol")
function unitsInText(text) {
  const t = strip(text).toLowerCase();
  const out = new Set();
  // names first (multi-word ones like "butanoic acid", "ethyl ethanoate", "methyl ethyl ether")
  const words = t.match(/[a-z0-9,\-–]+(?: acid| ether| ion)?/g) || [];
  const STEM = /meth|eth|prop|but|pent|hex|hept|oct|non|dec|benz|phen|cyclo|form|acet|tolu|anilin|glyc/;
  for (const w of words) { if (!STEM.test(w)) continue; const u = nameUnit(w); if (u) out.add(u); }
  return out;
}

function refineFunctionalGroups(q) {
  const skill = String(q.skill || '').split('.')[1], ans = strip(q.answer), why = strip(q.explain), prompt = strip(q.prompt);
  const u = x => x ? [x] : [];
  if (skill === 'spot-group') return ['1', ...u(groupUnit(ans))];
  if (skill === 'med-molecules') {
    const m = why.match(/is the ([a-z ]+?)[:.]/i) || why.match(/Label [A-C] is the ([a-z ]+)/i);
    const g = groupUnit(m ? m[1] : ans);
    return ['1', ...u(g)];
  }
  if (skill === 'classify-degree') { const m = prompt.match(/Classify this (\w+)/i); return u(groupUnit(m ? m[1] : why)); }
  if (skill === 'name' || skill === 'name-branched') return u(nameUnit(ans));
  if (skill === 'properties') {
    // the compound the answer talks about: either the answer itself or the first words of the explanation
    let g = nameUnit(ans);
    if (!g) { const m = why.match(/^([^.]*?) (has|is|have|are) /); g = nameUnit(m ? m[1] : ''); }
    return ['1', ...u(g)];
  }
  return null;
}

function refineOrganicReactions(q) {
  const prompt = strip(q.prompt), why = strip(q.explain), ans = strip(q.answer);
  const [left, right = ''] = prompt.split(/⟶|→|->/);
  const typ = (ans + ' ' + why.split(/[:(.]/)[0]).toLowerCase();
  const L = unitsInText(left), R = unitsInText(right + ' ' + ans);
  const has = (set, u) => set.has(u);
  if (/hydrogenation|hydrohalogenation|hydration|addition|combustion/.test(typ)) return ['2'];
  if (/halogenation/.test(typ)) return ['2'];
  if (/dehydration|elimination/.test(typ)) return ['4'];
  if (/hemiacetal|acetal/.test(typ)) return ['5'];
  if (/oxidation/.test(typ)) return /oxidation of an aldehyde/i.test(why) || (has(L, '5') && !has(L, '4')) ? ['5'] : ['4'];
  if (/reduction/.test(typ)) return has(L, '5') || has(R, '4') ? ['5'] : has(L, '7') ? ['7'] : ['5'];
  if (/esterification|saponification/.test(typ)) return ['7'];
  if (/amidation|amines?\b/.test(typ)) return ['8'];
  if (/hydrolysis|condensation|acid|base/.test(typ)) {
    if (has(L, '8') || has(R, '8')) return ['8'];
    if (has(L, '7') || has(R, '7')) return ['7'];
    if (has(L, '5') || has(R, '5')) return ['5'];
  }
  const all = new Set([...L, ...R]); all.delete('2');
  return all.size ? [...all] : null;
}

// Final Boss 3B "metabolism" items: Final Boss files all of them under one topic, which build.js maps to Units 14-17.
// Each item gets the one unit it belongs to (hub: 14 carbohydrate metabolism, incl. ATP, coenzymes, digestion, glycolysis,
// pyruvate's fates, glycogen, gluconeogenesis; 15 citric acid cycle, electron transport, total ATP from glucose; 16 lipid
// metabolism; 17 amino acid metabolism and the urea cycle). Hand-checked by id (2026-12-18); new items fall back to keywords.
const META_UNIT_BY_ID = (() => { const by = {
  '14': [
    '15694358', '39902951', '292c2ddd', 'e22088a1', '1f84a9fe', 'e6aaf4e5', '5e1b359c', '737b5f1c',
    'a861ebb2', '9b7de62a', '7fead632', 'c4910ad2', '83e56aab', '13247e64', 'bced613d', '45f22c96',
    '567969fd', 'b17ee915', '69f6decf', '270b6d91', 'd17854df', 'f8cd57c6', 'dae44077', '9f34ea97',
    '8d170730', '22d54ba2', 'ab240e0c', 'a045afb3', '1f3d32bb', '2c047292', '986a69a0', '24d4fc26',
    '6ae33668', '7f9973a8', '7f3806f3', '361c9d16', '8a735d06', '0e0e0129', '2e92e71a', '5bc7b676',
    '9aebeed5', '8ef1d450'],
  '15': [
    '23895066', '0ca35877', '916c5911', '7ed935d4', '4eb3ebb6', '6750560f', 'aefd316e', 'f7163c85',
    'b1aa5a69', 'fd8b58e6', '1eea379c', '5f3a8cd2', 'd19b039d', '4d71dd21', '4707d2d9', '608c2fa1',
    '2ce178c8', '6575143b', '50e1492a', 'a40f2847', 'ce0ab9b7', 'dde5f7b9', '7b7baea7', 'e580ec5b',
    '0ae0b3a0', '571dadeb', '51680cb9', '826911f4', '3d8c6284', '7e30029a', '52f9f5da'],
  '16': [
    '40f6c88d', 'e1a0635c', 'f7045d8a', '9a0df489', 'c81eb1b8', 'd03d4d32', '6c5abc3a', '239b8731',
    'ff4d02a9', '06d4ce10', '648a6fc7', 'b2f7b68f', 'b0027084', '90f244e8', '1af6ef93', '17f02b7d',
    'a6437a64', '1fad14b3', 'ef6507d0', '03c9ac94', 'a65ab6b2', '353987d5', '655b7ee4', 'b877adf2',
    '0a842883', '09e999cb', 'e24d5ec4', '33b4f59a', '8dc9e5b1', '444d5605', '284e9e2a', 'a77bd5d0'],
  '17': [
    'cc1fc2e6', 'e8d21bfd', '9ba35f37', '8b2341c9', 'f588ae04', 'cac0434b', 'e0ec240d', 'f0d93a15',
    '7382f800', 'b6297d58', '8e9fa14b', '80648fc1', '73c3366e', '0863a50b']
}; const m = {}; for (const [u, ids] of Object.entries(by)) for (const id of ids) m['finalexam-' + id] = u; return m; })();
function refineMetabolism(q) {
  if (META_UNIT_BY_ID[q.id]) return [META_UNIT_BY_ID[q.id]];
  const t = (strip(q.prompt) + ' ' + strip(q.answer)).toLowerCase();
  if (/urea|transamin|deaminat|amino acid|ammonia|nh₄|protein turnover|glucogenic|ketogenic/.test(t)) return ['17'];
  if (/fatty|β-oxidation|beta-oxidation|ketone|keto(acid|sis)|carnitine|lipogenesis|bile|lipase|triacylglycerol|acyl coa|palmit|stear|oleic|lauric|myrist|capric|arachid|glycerol/.test(t)) return ['16'];
  if (/citric acid cycle|electron transport|cytochrome|atp synthase|chemiosmotic|oxidative phosphorylation|complex i|coenzyme q|fadh₂|succinate|fumarate|malate|isocitrate|ketoglutarate|oxaloacetate|citrate/.test(t)) return ['15'];
  if (/glycoly|glucose|glycogen|pyruvate|lactate|gluconeogenesis|cori|pentose|starch|amylase|digest|sucrase|lactase|maltase|ferment|insulin|glucagon/.test(t)) return ['14'];
  return null;
}

/* Returns the refined chapter list for a bank item, or the original list when nothing better is known. */
function refine(item) {
  if (item && Array.isArray(item.chapters) && /^finalexam\.3a\./.test(item.skill || '')) return refine3a(item);
  if (!item || !Array.isArray(item.chapters) || !(item.courses || []).includes('3B')) return item && item.chapters;
  const game = String(item.skill || '').split('.')[0];
  let units = null;
  if (game === 'functionalgroups') units = refineFunctionalGroups(item);
  else if (game === 'organicreactions') units = refineOrganicReactions(item);
  else if (item.skill === 'finalexam.3b.metabolism') units = refineMetabolism(item);
  else if (game === 'organic') { const u = groupUnit(strip(item.answer)); units = ['1', ...(u ? [u] : [])]; }  // flashcards: Unit 1 + the group's own unit
  if (!units || !units.length) return item.chapters;
  const keep = item.chapters.filter(c => !/^3B-/.test(c));           // other courses' tags stay
  return [...new Set(units)].map(u => '3B-' + u).concat(keep);
}

module.exports = { refine, nameUnit, groupUnit };
