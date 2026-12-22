// The vowel lab (js/vowelmap.js, js/speech.js; vowel-lab.html): node --test tools/test-vowellab.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SETS, vowelOf } from '../js/vowel.js';
import { WHO, five, mouth, levelOf } from '../js/speech.js';
import { CONSONANTS, LOCUS, startOf, sourceOf, slideAt } from '../js/consonant.js';
import { hz, span, place, unplace, mouthOf, SOUNDS, everywhere, nearestIn, readLink, writeLink, notes, estimated, outline } from '../js/vowelmap.js';

test('the numbers shown are the studies’ own', () => {
  assert.deepEqual(hz(vowelOf('ah'), 'm'), [768, 1333, 2522]);
  assert.deepEqual(hz(vowelOf('ah'), 'w'), [936, 1551, 2815]);
  assert.deepEqual(hz(vowelOf('sv-uu'), 'w'), [390, 1778, 2641]);
  assert.deepEqual(hz(vowelOf('gla-hood'), 'm').slice(0, 2), [327, 1723]);
});
test('every vowel fits the chart, has words for the mouth, and belongs to a sound or is one of the few that stand alone', () => {
  const alone = new Set(SETS.flatMap(L => L.vowels).filter(v => !SOUNDS.some(s => everywhere(s[0]).includes(v))).map(v => v[2]));
  assert.deepEqual([...alone].sort(), ['ʉː', 'ɿ', 'ʅ', 'ɜː'].sort());
  for(const L of SETS) for(const v of L.vowels){
    assert.ok(mouthOf(v[2]), v[0]);
    for(const who in WHO){ const F = hz(v, who), [x, y] = place(F[0], F[1], who); assert.ok(x > 0 && x < 1 && y > 0 && y < 1, v[0] + who); }
  }
});
test('a place on the chart comes back as itself, and never as an impossible mouth', () => {
  const [x, y] = place(500, 1500, 'm'), F = unplace(x, y, 'm'); assert.ok(Math.abs(F[0] - 500) < 2 && Math.abs(F[1] - 1500) < 2);
  for(const who in WHO) for(const c of [[0, 0], [1, 1], [1, 0], [0, 1], [2, -1]]){ const f = unplace(...c, who); assert.ok(f[1] > f[0] && f[2] > f[1], String(f)); }
  assert.ok(span('w').f2[1] > span('m').f2[1]); assert.ok(outline('es', 'm').length >= 3);
});
test('the voice: resonances climb, peaks sit on the formants, and vowels come out evenly loud', () => {
  for(const who in WHO) for(const L of SETS) for(const v of L.vowels){ const F = hz(v, who), f = five(F, who); for(let i = 1; i < 5; i++) assert.ok(f[i] > f[i - 1], v[0]); const g = levelOf(F, who); assert.ok(g > 0 && g < 1, `${v[0]} ${g}`); }
  const F = hz(vowelOf('ee'), 'm'); assert.ok(mouth(F, 'm', F[1]) > 4 * mouth(F, 'm', (F[0] + F[1]) / 2));
});
test('links: a view travels whole, and a broken one still opens', () => {
  for(const st of [{ sets:['sv', 'fr'], off:['fr'], v:'sv-uu', who:'w', one:'', c:'b' }, { sets:['en', 'sv'], off:[], v:'ja-u', who:'m', one:'ii', c:'' }, { sets:['gla'], off:[], v:'', who:'c', one:'', c:'sh' }]) assert.deepEqual(readLink(writeLink(st)), st);
  assert.deepEqual(readLink('?s=xx.fr.fr&v=nope&w=q&one=z&c=constructor&h=de'), { sets:['fr'], off:[], v:'', who:'m', one:'', c:'' });
  assert.deepEqual(readLink('?v=ko-ii').sets, ['ko']); assert.deepEqual(readLink('').sets, ['en', 'sv']);
  assert.equal(readLink('?s=en.sv.es.fr.de.nl').sets.length, 4); assert.equal(readLink('?s=en&v=sv-uu').v, '');
});
test('what a study leaves out is said', () => {
  assert.match(notes('fi').join(' '), /Only men/); assert.match(notes('gla').join(' '), /borrowed/); assert.deepEqual(notes('sv'), []);
  assert.ok(!notes('edm').join().includes('Only men')); assert.ok(estimated(vowelOf('fi-a'), 'w')); assert.ok(!estimated(vowelOf('sv-a'), 'w')); assert.ok(estimated(vowelOf('sv-a'), 'c')); assert.ok(!estimated(vowelOf('ah'), 'c'));
  assert.equal(nearestIn(hz(vowelOf('fr-y'), 'm'), 'de', 'm').v[2].length > 0, true);
});
test('consonants: b, d and g start where they were measured, every start is a possible mouth, and the slide arrives', () => {
  const ee = hz(vowelOf('ee'), 'm'), oo = hz(vowelOf('oo'), 'w');
  assert.equal(startOf('b', ee, 'm')[1], Math.round(.87 * ee[1] + 106)); assert.equal(startOf('d', oo, 'w')[1], Math.round(.41 * oo[1] + 1349)); assert.equal(startOf('n', ee, 'm')[1], startOf('d', ee, 'm')[1]);
  assert.deepEqual(startOf('h', ee, 'm'), ee); assert.equal(sourceOf('g'), 'measured'); assert.equal(sourceOf('k'), 'borrowed from g'); assert.equal(sourceOf('w'), 'a typical value');
  // a lip start follows the vowel most, a tongue-tip start least (Sussman's slopes)
  for(const who of ['m', 'w']) assert.ok(LOCUS[who].b[0] > LOCUS[who].g[0] && LOCUS[who].g[0] > LOCUS[who].d[0]);
  for(const id in CONSONANTS) for(const who in WHO) for(const L of SETS) for(const v of L.vowels){ const F = hz(v, who), a = startOf(id, F, who); assert.ok(a[0] > 150 && a[1] > a[0] && a[2] > a[1], `${id} ${v[0]} ${who} ${a}`); const f = five(a, who); assert.ok(f[3] > f[2] && f[4] > f[3]); }
  const a = startOf('g', ee, 'm'); assert.deepEqual(slideAt(a, ee, .07, -1), a); assert.ok(Math.abs(slideAt(a, ee, .07, .07)[1] - ee[1]) < .06 * Math.abs(a[1] - ee[1]));
});
