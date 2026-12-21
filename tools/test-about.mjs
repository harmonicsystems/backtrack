// About BackTrack (js/ear.js, js/glossary.js): every word an example names is in the glossary, every "hear it" points at a
// real sound, and every picture draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, SECTIONS, TOUR, exampleOf } from '../js/ear.js';
import { WORDS, wordOf, find, sorted } from '../js/glossary.js';

test('ids are unique', () => {
  for(const l of [EXAMPLES.map(e => e.id), WORDS.map(w => w[0]), WORDS.map(w => w[1])]) assert.equal(new Set(l).size, l.length);
});
test('examples: a section, words that exist, and a picture per option', () => {
  for(const e of EXAMPLES){
    assert.ok(SECTIONS.some(s => s[0] === e.sec), e.id);
    for(const w of e.words) assert.ok(wordOf(w), `${e.id}: ${w}`);
    for(const o of e.opts){ const s = o.pic(); assert.match(s, /^<svg/); assert.doesNotMatch(s, /NaN|undefined|Infinity/, `${e.id} ${o.l}`); assert.ok(o.cap && o.l); }
  }
  for(const [id] of TOUR) assert.ok(exampleOf(id), id);
});
test('glossary: every sound exists', () => {
  for(const [id, , def, hear] of WORDS){ assert.ok(def.endsWith('.') || def.endsWith(')') || def.endsWith('”'), id); if(hear){ const [e, i] = hear.split('.'); assert.ok(exampleOf(e)?.opts[+i], `${id}: ${hear}`); } }
});
test('search ignores accents and puts names first', () => {
  assert.equal(find('solfege')[0][0], 'solfege');
  assert.equal(find('beat')[0][1].toLowerCase().includes('beat'), true);
  assert.equal(find('').length, sorted().length);
  assert.equal(find('zzzz').length, 0);
});
