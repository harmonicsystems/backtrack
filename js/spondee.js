// Spondees on the drone (Desk ▸ Vowel ▸ Spondees, 2026-12-21, David: "Let's focus on spondee words for now with a
// spectrum of minimal and maximal pairs"). A spondee is a two-syllable word said with equal stress on both (baseball,
// hotdog), the words audiologists use for speech thresholds (the CID W-1 list, Hirsh et al. 1952). Here each one is a
// pair of vowels: the drone sings its two syllables as your own syllables (Vowel ▸ Pattern, one a beat), and the words
// are ordered by how far apart the two vowels sit: from a minimal pair (the same vowel twice, daybreak) to a maximal one
// (opposite corners of the chart, moonbeam). Pure: no DOM, no settings.
//
// The distance is in Bark (Traunmüller 1990), F1 and F2 at Hillenbrand's men's averages (the chart's own English), as a
// straight line: about how far apart the ear hears the two vowel colours. It doesn't change with the Voice, so the order
// holds for every voice.
//
// Only what the engine can sing: one onset consonant from CONS (a cluster sings its first letter: br as b, sp as s) and
// one of the eleven monophthongs; codas aren't sung (book is buu). So no diphthong words (cowboy, iceberg, sidewalk: their
// vowels glide, which isn't built) and no r-coloured vowels (birthday, armchair). The tense vowels /eɪ/ and /oʊ/ are sung
// as their steady part (Hillenbrand's e and o). ★ = on the CID W-1 list.
// [word, the two syllables as sung, IPA (General American), on CID W-1]
import { VOWELS, sylParts, vowelOf } from './vowel.js';

const WORDS = [
  ['daybreak',   'day bray', 'ˈdeɪˌbɹeɪk', 1],
  ['seaweed',    'see wee',  'ˈsiˌwid',    0],
  ['hotdog',     'hah daw',  'ˈhɑtˌdɔɡ',   1],
  ['seasick',    'see sih',  'ˈsiˌsɪk',    0],
  ['inkwell',    'ih weh',   'ˈɪŋkˌwɛl',   1],
  ['pancake',    'pae kay',  'ˈpænˌkeɪk',  1],
  ['duckpond',   'duh pah',  'ˈdʌkˌpɑnd',  1],
  ['sunset',     'suh seh',  'ˈsʌnˌsɛt',   1],
  ['padlock',    'pae lah',  'ˈpædˌlɑk',   1],
  ['notebook',   'noh buu',  'ˈnoʊtˌbʊk',  0],
  ['football',   'fuu baw',  'ˈfʊtˌbɔl',   0],
  ['bedbug',     'beh buh',  'ˈbɛdˌbʌɡ',   0],
  ['bathtub',    'bae tuh',  'ˈbæθˌtʌb',   0],
  ['cupcake',    'kuh kay',  'ˈkʌpˌkeɪk',  0],
  ['doormat',    'daw mae',  'ˈdɔɹˌmæt',   1],
  ['railroad',   'ray roh',  'ˈɹeɪlˌɹoʊd', 1],
  ['bookcase',   'buu kay',  'ˈbʊkˌkeɪs',  0],
  ['drawbridge', 'daw bih',  'ˈdɹɔˌbɹɪdʒ', 1],
  ['toothbrush', 'too buh',  'ˈtuθˌbɹʌʃ',  1],
  ['mushroom',   'muh roo',  'ˈmʌʃˌɹum',   1],
  ['beanbag',    'bee bae',  'ˈbinˌbæɡ',   0],
  ['meatball',   'mee baw',  'ˈmitˌbɔl',   0],
  ['oatmeal',    'oh mee',   'ˈoʊtˌmil',   1],
  ['teaspoon',   'tee soo',  'ˈtiˌspun',   0],
  ['moonbeam',   'moo bee',  'ˈmunˌbim',   0],
];

export const bark = f => 26.81 * f / (1960 + f) - .53;
const at = id => { const v = vowelOf(id); return [bark(v[4]), bark(v[5])]; };
// How far apart two vowels are (ids from VOWELS), in Bark.
export const barkApart = (a, b) => { const [x1, y1] = at(a), [x2, y2] = at(b); return Math.hypot(x1 - x2, y1 - y2); };
// The widest pair the chart has, for the bar under a word.
export const WIDEST = Math.max(...VOWELS.flatMap(a => VOWELS.map(b => barkApart(a[0], b[0]))));

// In words, for the menu and the line under the chart.
export const kindOf = d => d < .05 ? 'the same vowel' : d < 1.6 ? 'neighbours' : d < 3 ? 'apart' : d < 4.5 ? 'far apart' : 'opposite corners';

// [{ word, syls: ['day', 'bray'], ipa, cid, v: ['ay', 'ay'], d }], closest pair first (a tie: as listed).
export const SPONDEES = WORDS.map(([word, s, ipa, cid]) => {
  const syls = s.split(' '), v = syls.map(x => sylParts(x).v);
  return { word, syls, ipa, cid: !!cid, v, d: barkApart(v[0], v[1]) };
}).map((w, i) => [w, i]).sort((a, b) => a[0].d - b[0].d || a[1] - b[1]).map(([w]) => w);

export const spondeeOf = word => SPONDEES.find(w => w.word === word) || null;

// A walk through the list: n words spread evenly from the closest pair to the farthest (or back), as one Pattern
// (Pattern holds 16 syllables, so 8 words).
export function walk(n = 8, down = false){
  const L = SPONDEES.length, out = [];
  for(let i = 0; i < n; i++){ const w = SPONDEES[Math.round(i * (L - 1) / (n - 1))]; if(!out.includes(w)) out.push(w); }
  return down ? out.reverse() : out;
}
export const patternOf = words => words.flatMap(w => w.syls).join(' ');

// Which words a Pattern spells, in order, if it is nothing but spondees from the list (else null): so the Desk can name
// the word being sung, whichever way the Pattern was set (the menu, a link, typed).
export function wordsIn(pat){
  const P = String(pat || '').split(' ').filter(Boolean); if(!P.length || P.length % 2) return null;
  const out = [];
  for(let i = 0; i < P.length; i += 2){ const w = SPONDEES.find(x => x.syls[0] === P[i] && x.syls[1] === P[i + 1]); if(!w) return null; out.push(w); }
  return out;
}
