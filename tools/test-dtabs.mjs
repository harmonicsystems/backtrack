// The Desk's tab list: node --test tools/test-dtabs.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DTABS, DEFAULT_TABS, MAX_TABS, shownTabs, toggleTab, moveTab, withNoise } from '../js/dtabs.js';

test('a phone with nothing kept, or nothing usable, shows the default six', () => {
  for(const kept of [undefined, null, [], 'tape', ['gone']]) assert.deepEqual(shownTabs(kept), DEFAULT_TABS);
  assert.ok(DEFAULT_TABS.every(id => DTABS.some(t => t[0] === id)));
});
test('a kept list keeps its order, without repeats, strangers or a seventh', () => {
  assert.deepEqual(shownTabs(['tape', 'mix', 'tape', 'gone']), ['tape', 'mix']);
  assert.equal(shownTabs(DTABS.map(t => t[0])).length, MAX_TABS);
});
test('the last tab stays and a seventh waits', () => {
  assert.deepEqual(toggleTab(['mix'], 'mix'), ['mix']);
  assert.deepEqual(toggleTab(DEFAULT_TABS, 'tape'), DEFAULT_TABS);
  assert.deepEqual(toggleTab(toggleTab(DEFAULT_TABS, 'mix'), 'tape'), ['chords', 'drum', 'drone', 'vowel', 'noise', 'tape']);
});
test('moving stops at the ends and leaves the list it was given alone', () => {
  const l = ['a', 'b', 'c'];
  assert.deepEqual(moveTab(l, 'b', -1), ['b', 'a', 'c']);
  assert.equal(moveTab(l, 'a', -1), l); assert.equal(moveTab(l, 'c', 1), l);
  assert.deepEqual(l, ['a', 'b', 'c']);
});
test('tabs kept before the Noise tab existed get it once, before the Mixer', () => {
  assert.deepEqual(withNoise(['chords', 'drum', 'drone', 'vowel', 'mix']), DEFAULT_TABS);
  assert.deepEqual(withNoise(['tape', 'out']), ['tape', 'out', 'noise']);
  assert.deepEqual(withNoise(['noise', 'mix']), ['noise', 'mix']); assert.equal(withNoise(undefined), undefined);
});
