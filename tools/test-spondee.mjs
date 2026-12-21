// Spondees (js/spondee.js): every word sings, the order runs closest pair to farthest, the walks fit one Pattern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPONDEES, walk, patternOf, wordsIn, barkApart, WIDEST, kindOf } from '../js/spondee.js';
import { patOf, sylParts, vowelOf } from '../js/vowel.js';

test('every spondee is two syllables the engine sings as written', () => {
  for(const w of SPONDEES){
    assert.equal(w.syls.length, 2, w.word);
    assert.deepEqual(patOf(w.syls.join(' ')), w.syls, w.word);
    for(const s of w.syls){ const p = sylParts(s); assert.ok(p && vowelOf(p.v), s); }
  }
});
test('closest pair first, farthest last', () => {
  for(let i = 1; i < SPONDEES.length; i++) assert.ok(SPONDEES[i].d >= SPONDEES[i - 1].d);
  assert.equal(SPONDEES[0].d, 0);
  assert.ok(SPONDEES.at(-1).d > WIDEST * .9);
  assert.equal(barkApart('ee', 'oo'), barkApart('oo', 'ee'));
  assert.equal(kindOf(0), 'the same vowel');
});
test('a walk is eight words, fits Pattern and reads back', () => {
  const up = walk(), down = walk(8, true);
  assert.equal(up.length, 8); assert.equal(patOf(patternOf(up)).length, 16);
  assert.deepEqual(down, [...up].reverse());
  assert.deepEqual(wordsIn(patternOf(up)), up);
  assert.equal(wordsIn('ma me mi mo mu'), null);
  assert.equal(wordsIn('day bray')[0].word, 'daybreak');
});
