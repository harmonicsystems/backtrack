// The banjo: the lab (js/banjo.js; banjo-lab.html) and the app's chord boxes (js/fret.js): node --test tools/test-banjo.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, ORDER, CHORDS, SCALE, PAIRS, pairOf, STROKE, STRUMS, strokesIn, strumNotes, CHANGES, SONGS, chordAt, versesOf, nextIn, tuneOf, fretOn, midiOn, noteName, pitchName, hertz, readString, turnFor, GAUGE, gaugeAt, LESSONS, readLink, writeLink, pluck } from '../js/banjo.js';
import { WORDS, FOLK, fingers } from '../js/banjo-words.js';
import { drawBanjo } from '../js/banjo-folk.js';
import { readFileSync } from 'node:fs';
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
test('two strings together: nine intervals, one of them dissonant, and it resolves into the G chord', () => {
  const all = Object.keys(CHORDS).flatMap(c => PAIRS.map(p => ({ c, p, ...pairOf(c, p) })));
  assert.equal(all.length, 9); assert.deepEqual(all.filter(x => !x.consonant).map(x => [x.c, x.p, x.name]), [['D7', [2, 1], 'major 2nd']]);
  for(const { lo, hi, x, y } of all) assert.ok(Math.abs(1200 * Math.log2(y / x) - 100 * (hi - lo)) < 17, `${x}:${y}`);  // the ratio each distance stands for
  assert.deepEqual([3, 2].map(s => `${noteName(midiOn('D7', s))}→${noteName(midiOn('G', s))}`), ['A→G', 'C→B']);
});
test('the strum: down on the numbers across all five, up on the “and”s across the long four', () => {
  assert.deepEqual(strumNotes('D', 'C').map(n => n.s), [5, 4, 3, 2, 1]); assert.deepEqual(strumNotes('U', 'C').map(n => n.s), [1, 2, 3, 4]); assert.deepEqual(STROKE['.'], []);
  assert.deepEqual(strumNotes('D', 'open').map(n => n.midi), ORDER.map(s => OPEN[s]));                                     // before any chord: the open strings (v160's first button threw here)
  for(const { id, p } of STRUMS){ assert.match(p, /^([D.][U.]){4}$/, id); assert.equal(strokesIn(id, 'G'), p);
    assert.match(strokesIn(id, 'D7/G').slice(4), /[DU]/, `${id}: a second chord is always heard`); }
  assert.equal(strokesIn('one', 'D7/G'), 'D...D...'); assert.equal(strokesIn('back', 'D7/G'), '..D...D.');
  for(const id of CHANGES) for(const c of id.split('-')) assert.ok(CHORDS[c], id);
});
test('the songs: four beats to a bar, chords everyone has, home at both ends, a tune in the key', () => {
  const G = new Set([7, 9, 11, 0, 2, 4, 6]);
  for(const s of SONGS){ const ch = s.bars.map(b => b[0]);
    for(const [c, words, tune] of s.bars){ assert.ok(words); for(const x of c.split('/')) assert.ok(CHORDS[x], c);
      const t = tuneOf(tune), len = [...tune.matchAll(/[A-Gcdz](\.?\d+)/g)].reduce((a, m) => a + +m[1], 0); assert.equal(len, 4, `${s.id}: ${tune}`); assert.ok(t.length && t.every(n => G.has(n.midi % 12) && n.at + n.len <= 4)); }
    assert.equal(chordAt(ch[0], 0), 'G', s.id); assert.equal(chordAt(ch.at(-1), 7), 'G', s.id); assert.equal(s.bars.length % s.cols, 0, s.id); }
  assert.equal(SONGS.find(s => s.id === 'saints').bars.length, 16);
});
test('the music stand: the words by lines of the verse, and the next chord before it comes', () => {
  for(const S of SONGS){ const V = versesOf(S), all = V.flat(); let was = '';
    assert.equal(V.length, S.bars.length / S.line, S.id); assert.equal(V.length % 2, 0, `${S.id}: two lines take turns, so round and round needs an even number`);
    S.bars.forEach(([c, words], bar) => { const two = c.includes('/'), p = all.filter(w => w.bar === bar); assert.equal(words.split('|').length, two ? 2 : 1, `${S.id} ${bar}: a | where the second chord falls`);
      assert.equal(p.map(w => w.words).join(' '), words.replace('|', '')); assert.deepEqual(p.map(w => [w.half, w.chord]), two ? [[0, chordAt(c, 0)], [1, chordAt(c, 4)]] : [[-1, c]]); });
    for(const line of V) line.forEach((w, i) => { assert.equal(w.say, !i || w.chord !== was, `${S.id} ${w.bar}`); was = w.chord; }); assert.deepEqual(all.map(w => w.bar), all.map(w => w.bar).sort((a, b) => a - b)); }
  const saints = SONGS.find(s => s.id === 'saints').bars.map(b => b[0]), x = ['G', 'C', 'D7', 'G'];
  assert.deepEqual([0, 4, 5].map(b => nextIn(saints, b, 0)), [{ chord:'D7', bars:6 }, { chord:'D7', bars:2 }, { chord:'D7', bars:1 }]); assert.deepEqual(nextIn(saints, 14, 7), { chord:'D7', bars:8 });       // it goes round: two bars of G here, six at the top
  assert.deepEqual(x.map((_, b) => nextIn(x, b, 0)), [{ chord:'C', bars:1 }, { chord:'D7', bars:1 }, { chord:'G', bars:1 }, { chord:'C', bars:2 }]); assert.equal(nextIn(['G'], 0, 0), null);
  assert.deepEqual([0, 3, 4, 7].map(slot => nextIn(['G', 'D7/G'], 1, slot)), [{ chord:'G', bars:0 }, { chord:'G', bars:0 }, { chord:'D7', bars:2 }, { chord:'D7', bars:2 }]);                                    // two chords in a bar: on beat 3
  for(const W of [WORDS, FOLK]) assert.equal(new Set([0, 1, 2, 6].map(W.stand.when)).size, 4);
});
test('the tuner: the string, the cents, what to do about them, and a scale that is finest in the middle', () => {
  for(const s of ORDER){ const r = readString(OPEN[s] + .02); assert.equal(r.s, s); assert.ok(Math.abs(r.cents - 2) < 1e-9); assert.equal(turnFor(r.cents), 'ok'); }
  assert.deepEqual([0, 3, -3, 4, -4, 20, -20, 21, -21, 350, -351].map(turnFor), ['ok', 'ok', 'ok', 'bitSharp', 'bitFlat', 'bitSharp', 'bitFlat', 'sharp', 'flat', 'sharp', 'far']);
  assert.deepEqual(readString(55, 2), { s:2, cents:-400, heard:'G' }); assert.match(WORDS.tuner.far(2, 'G'), /sounds like G, far from B.*string 2/);
  assert.deepEqual([-999, -GAUGE, 0, GAUGE, 999].map(gaugeAt), [-1, -1, 0, 1, 1]); for(let c = 1; c <= GAUGE; c++){ assert.equal(gaugeAt(-c), -gaugeAt(c)); assert.ok(gaugeAt(c) > gaugeAt(c - 1)); } assert.ok(gaugeAt(1) > 5 * (1 - gaugeAt(GAUGE - 1)));
  assert.deepEqual(ORDER.map(s => [pitchName(OPEN[s]), Math.round(hertz(OPEN[s]))].join(' ')), ['G4 392', 'D3 147', 'G3 196', 'B3 247', 'D4 294']);
});
const texts = x => typeof x === 'string' ? [x] : typeof x === 'function' ? [String(x)] : x ? Object.values(x).flatMap(texts) : [];
test('the words, in both styles: something to say about every chord, strum, change, song and step', () => {
  for(const W of [WORDS, FOLK]){
    for(const c in CHORDS){ assert.ok(W.chord[c] && W.numeral[c], c); } for(const { id } of STRUMS) assert.equal(W.strum[id].length, 2, id); for(const x of CHANGES) assert.ok(W.change[x], x); for(const { id } of SONGS) assert.ok(W.song[id], id);
    for(const k of ['ok', 'bitFlat', 'bitSharp', 'flat', 'sharp', 'low', 'high', 'lost', 'private']) assert.ok(W.tuner[k], k); assert.equal(W.resolve.say.length, W.resolve.go.length); assert.ok(texts(W).length > 50);
    for(const p of PAIRS) assert.ok(W.pairs.tag(pairOf('D7', p)).length < 13);                                            // (it has to fit its button)
    for(const [q, name] of W.path) assert.equal(writeLink(readLink(q)), q, name);                                         // each first step's address is one the page writes itself
    for(const t of texts(W)) assert.doesNotMatch(t, /\brubs?\b|\bshak(e|es|ing)\b/i);                                   // (David, 2027-01-01: "The rub and shakes language isn't familiar to me")
  }
  assert.equal(fingers('C'), 'Index: string 2, fret 1. Middle: string 4, fret 2. Ring: string 1, fret 2.'); assert.equal(fingers('D7'), 'Index: string 2, fret 1. Middle: string 3, fret 2.');
  for(const t of texts(WORDS)) assert.doesNotMatch(t, /\bsweet\b|\bhome\b/i);                                          // the manual speaks in terms a musician knows
});
test('the two styles say the same things: entry for entry, step for step', () => {
  const shape = (x, at = '') => typeof x === 'object' && x ? Object.entries(x).flatMap(([k, v]) => shape(v, `${at}.${k}`)) : [`${at}:${typeof x}`], { page, ...folk } = FOLK;
  assert.deepEqual(shape(folk).sort(), shape(WORDS).sort()); assert.deepEqual(FOLK.path.map(x => x[0]), WORDS.path.map(x => x[0]));
  const html = readFileSync(new URL('../banjo-lab.html', import.meta.url), 'utf8'); assert.deepEqual([...html.matchAll(/data-w="(\w+)"/g)].map(m => m[1]).sort(), Object.keys(page).sort());   // what the page itself holds in the manual's words
  const links = t => [...t.matchAll(/href="(http[^"]+)"/g)].map(m => m[1]).sort(); assert.deepEqual(links(Object.values(page).join('')), links(html.slice(html.indexOf('<main') + 1 || 0).replace(/<script[\s\S]*/, '')));       // the same sources
});
test('the folk banjo: a string over the peghead for each long one, and a colour on the page for all it asks', () => {
  const made = [], page = readFileSync(new URL('../banjo-lab.html', import.meta.url), 'utf8'), css = page.match(/\/\*FOLK\*\/([\s\S]*?)\/\*END\*\//)[1], has = v => css.includes(`${v}:`) || ['G', 'C', 'D7'].every(c => page.match(new RegExp(`\\.${c}\\{([^}]*)\\}`))[1].includes(`${v}:`)), neck = { insertBefore: (g, first) => made.push(['in', g, first]), firstChild:'first' };
  const g = drawBanjo(neck, (to, tag, at = {}) => { const e = { tag, at, to }; made.push(e); return e; }, { X: s => 320 - 50 * s, strings:ORDER });
  assert.deepEqual(made.at(-1), ['in', g, 'first']); assert.equal(g.at['aria-hidden'], true); const parts = made.slice(0, -1), named = c => parts.filter(e => e.at.class === c);
  assert.equal(named('above').length, 4); assert.equal(named('cast').length, 5); assert.equal(named('wire').length, 5); assert.equal(named('hook').length, 6);
  for(const e of parts) for(const v of Object.values(e.at)) assert.doesNotMatch(String(v), /NaN|undefined/);
  for(const e of parts) for(const m of String(e.at.style || '').matchAll(/var\((--[\w-]+)\)/g)) assert.ok(has(m[1]), m[1]);
  for(const c of new Set(parts.map(e => e.at.class).filter(Boolean))) assert.ok(c === 'wood' || css.includes(`.${c}`), c);
  for(const m of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(has(m[1]), m[1]);
});
test('the address holds the lesson, and nonsense falls back to the first step', () => {
  for(const q of ['?l=tune', '?l=chords&c=D7', '?l=chords&c=scale', '?l=strum&p=ddu&x=G-C&t=72', '?l=strum&p=half&c=C&t=60', '?l=songs&s=saints&p=one&t=100', '?l=chords&c=C&v=folk']){ const st = readLink(q); assert.equal(writeLink(st), q); assert.deepEqual(readLink(writeLink(st)), st); }
  assert.equal(writeLink(readLink('?l=nope&c=H&t=9999')), '?l=tune'); assert.equal(readLink('?l=strum&c=scale').c, 'G'); assert.equal(readLink('?l=songs&s=saints').t, 100); assert.equal(writeLink(readLink('?l=tune&v=manual')), '?l=tune'); assert.equal(readLink('?l=tune&v=disco').v, ''); assert.equal(LESSONS.length, 4);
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
