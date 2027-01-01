// The banjo: the lab (js/banjo.js; banjo-lab.html) and the app's chord boxes (js/fret.js): node --test tools/test-banjo.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, ORDER, CHORDS, SCALE, PAIRS, pairOf, STROKE, STRUMS, strokesIn, strumNotes, CHANGES, SONGS, chordAt, tuneOf, fretOn, midiOn, noteName, readString, LESSONS, readLink, writeLink, pluck } from '../js/banjo.js';
import { mpm } from '../js/pitch.js';
globalThis.location = { search:'' }; globalThis.localStorage = { getItem: () => null, setItem(){}, removeItem(){} };
const { TUNES, parseStrings, stringsText, shapes, tuneOf: tuningOf } = await import('../js/fret.js');
const notes = chord => ORDER.map(s => noteName(midiOn(chord, s))).join(' '), BANJO = TUNES.banjo[1];

test('the three chords: their notes, and a finger for every fret held', () => {
  assert.equal(notes('G'), 'G D G B D'); assert.equal(notes('C'), 'G E G C E'); assert.equal(notes('D7'), 'G D A C D');   // (the open D7 has no F♯ in it)
  for(const c in CHORDS){ const { fr, fg } = CHORDS[c], used = fg.filter(Boolean);
    fr.forEach((f, i) => assert.equal(f > 0, fg[i] > 0, c)); assert.equal(new Set(used).size, used.length, c); assert.equal(fretOn(c, 5), 0); }
  assert.deepEqual(SCALE.map(([s, f]) => OPEN[s] + f), [55, 57, 59, 60, 62, 64, 66, 67]);                                // G major, up to the short string
});
test('two strings together: nine pairs, one rubs, and it falls into the G chord', () => {
  const all = Object.keys(CHORDS).flatMap(c => PAIRS.map(p => ({ c, p, ...pairOf(c, p) })));
  assert.equal(all.length, 9); assert.deepEqual(all.filter(x => x.how === 'rub').map(x => [x.c, x.p]), [['D7', [2, 1]]]);
  for(const { lo, hi, x, y } of all) assert.ok(Math.abs(1200 * Math.log2(y / x) - 100 * (hi - lo)) < 17, `${x}:${y}`);  // the ratio each distance stands for
  assert.deepEqual([3, 2].map(s => `${noteName(midiOn('D7', s))}→${noteName(midiOn('G', s))}`), ['A→G', 'C→B']);
});
test('the strum: down on the numbers across all five, up on the “and”s across the long four', () => {
  assert.deepEqual(strumNotes('D', 'C').map(n => n.s), [5, 4, 3, 2, 1]); assert.deepEqual(strumNotes('U', 'C').map(n => n.s), [1, 2, 3, 4]); assert.deepEqual(STROKE['.'], []);
  for(const { id, p } of STRUMS){ assert.match(p, /^([D.][U.]){4}$/, id); assert.equal(strokesIn(id, 'G'), p);
    assert.match(strokesIn(id, 'D7/G').slice(4), /[DU]/, `${id}: a second chord is always heard`); }
  assert.equal(strokesIn('one', 'D7/G'), 'D...D...'); assert.equal(strokesIn('back', 'D7/G'), '..D...D.');
  for(const [id] of CHANGES) for(const c of id.split('-')) assert.ok(CHORDS[c], id);
});
test('the songs: four beats to a bar, chords everyone has, home at both ends, a tune in the key', () => {
  const G = new Set([7, 9, 11, 0, 2, 4, 6]);
  for(const s of SONGS){ const ch = s.bars.map(b => b[0]);
    for(const [c, words, tune] of s.bars){ assert.ok(words); for(const x of c.split('/')) assert.ok(CHORDS[x], c);
      const t = tuneOf(tune), len = [...tune.matchAll(/[A-Gcdz](\.?\d+)/g)].reduce((a, m) => a + +m[1], 0); assert.equal(len, 4, `${s.id}: ${tune}`); assert.ok(t.length && t.every(n => G.has(n.midi % 12) && n.at + n.len <= 4)); }
    assert.equal(chordAt(ch[0], 0), 'G', s.id); assert.equal(chordAt(ch.at(-1), 7), 'G', s.id); assert.equal(s.bars.length % s.cols, 0, s.id); }
  assert.equal(SONGS.find(s => s.id === 'saints').bars.length, 16);
});
test('the tuner names the string, the way to turn, and a string that’s far off', () => {
  for(const s of ORDER){ const r = readString(OPEN[s] + .03); assert.equal(r.s, s); assert.ok(r.ok); }
  assert.match(readString(50 - .2).say, /little low/); assert.match(readString(50 + .2).say, /little high/); assert.match(readString(59 - .9, 2).say, /^Low/); assert.match(readString(60, 2).say, /^High/);
  assert.match(readString(55, 2).say, /sounds like G.*string 2/);
});
test('the address holds the lesson, and nonsense falls back to the first step', () => {
  for(const q of ['?l=tune', '?l=chords&c=D7', '?l=chords&c=scale', '?l=strum&p=ddu&x=G-C&t=72', '?l=strum&p=half&c=C&t=60', '?l=songs&s=saints&p=one&t=100']){ const st = readLink(q); assert.equal(writeLink(st), q); assert.deepEqual(readLink(writeLink(st)), st); }
  assert.equal(writeLink(readLink('?l=nope&c=H&t=9999')), '?l=tune'); assert.equal(readLink('?l=strum&c=scale').c, 'G'); assert.equal(readLink('?l=songs&s=saints').t, 100); assert.equal(LESSONS.length, 4);
});
test('the sound: every string in tune, strongest at the start, gone at the end', () => {
  const sr = 48000; for(const s of ORDER) for(const f of [0, 2]){ const x = pluck(sr, OPEN[s] + f), hz = 440 * 2 ** ((OPEN[s] + f - 69) / 12), r = mpm(x.slice(9600, 9600 + 4096), sr);
    assert.ok(Math.abs(1200 * Math.log2(r.freq / hz)) < 6, `string ${s}: ${r.freq} for ${hz}`);
    const top = a => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(top(x) <= .8001); assert.ok(top(x.subarray(0, 4800)) > 5 * top(x.subarray(-9600))); assert.ok(Math.abs(x.at(-1)) < 1e-3); }
});

// ---- the app's chord boxes ----
test('Frets: a banjo is typed as players write it, and five capitals stay a five-string guitar', () => {
  assert.deepEqual(parseStrings('gDGBD'), BANJO); assert.deepEqual(parseStrings('g D G B D'), BANJO); assert.equal(stringsText(BANJO), 'g D G B D'); assert.equal(tuningOf(parseStrings(stringsText(BANJO))), 'banjo');
  assert.deepEqual(parseStrings('gCGCD'), [67, 48, 55, 60, 62]); assert.deepEqual(parseStrings('G D G B D'), [43, 50, 55, 59, 62]); assert.deepEqual(parseStrings('E A D G B E'), TUNES.std[1]);
});
test('Frets: the app shows the lab’s three chords, and every chord of every key has a shape with the short string open', () => {
  const pc = { G:[7, ''], C:[0, ''], D7:[2, 'd'] }; for(const c in pc) assert.deepEqual(shapes(BANJO, ...pc[c])[0].fr, [0, ...CHORDS[c].fr], c);
  const THIRD = { '':4, m:3, d:4, n:3, j:4 };
  for(let root = 0; root < 12; root++) for(const q in THIRD){ const [sh] = shapes(BANJO, root, q), at = sh.fr.slice(1).map((f, i) => (BANJO[i + 1] + f - root + 120) % 12);
    assert.equal(sh.fr[0], 0); assert.ok(sh.fr.every(f => f >= 0), `${root}${q}`); assert.ok(at.includes(0)); if(!(root === 2 && q === 'd')) assert.ok(at.includes(THIRD[q]), `${root}${q}: ${sh.fr}`); }
  assert.deepEqual([9, 11, 5].map(r => shapes(BANJO, r, '')[0].fr.join('')), ['02222', '04444', '03213']); assert.deepEqual([4, 9].map(r => shapes(BANJO, r, 'm')[0].fr.join('')), ['02002', '02212']);
  assert.deepEqual(shapes(BANJO, 9, '', false, 2)[0].fr, [0, 0, 0, 0, 0]);                                               // capo 2: A is the open banjo
});
test('Frets: a guitar’s shapes are as they were', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(r => shapes(TUNES.std[1], r, '')[0].fr.map(f => f < 0 ? 'x' : f).join('')), 'x32010 x46664 xx0232 x68886 022100 133211 244322 320003 466544 x02220 x13331 x24442'.split(' '));
});
