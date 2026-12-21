// About BackTrack (js/about.js): the examples and the glossary hold together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, EXAMPLES, exampleOf, KINDS, GLOSSARY } from '../js/about.js';

test('24 examples, each in a group, with a unique id, words and both halves', () => {
  assert.equal(EXAMPLES.length, 24);
  assert.equal(new Set(EXAMPLES.map(e => e.id)).size, 24);
  const groups = GROUPS.map(g => g[0]);
  for(const e of EXAMPLES){
    assert.ok(groups.includes(e.group), e.id);
    assert.ok(e.title && e.hear.length > 40 && e.parts.length >= 1, e.id);
    assert.equal(typeof e.play, 'function'); assert.equal(typeof e.draw, 'function');
  }
  for(const g of groups) assert.ok(EXAMPLES.some(e => e.group === g), g);
});
test('every glossary word is unique, of a known kind, and its sound exists', () => {
  const kinds = KINDS.map(k => k[0]);
  assert.equal(new Set(GLOSSARY.map(t => t[0].toLowerCase())).size, GLOSSARY.length);
  for(const [word, kind, means, ex, where] of GLOSSARY){
    assert.ok(kinds.includes(kind), word);
    assert.ok(means.length > 20 && means.endsWith('.'), word);
    if(ex) assert.ok(exampleOf(ex), `${word} → ${ex}`);
    assert.equal(typeof where, 'string');
  }
  for(const k of kinds) assert.ok(GLOSSARY.some(t => t[1] === k), k);
});
test('every example is reachable from the glossary', () => {
  const used = new Set(GLOSSARY.map(t => t[3]).filter(Boolean));
  for(const e of EXAMPLES) assert.ok(used.has(e.id), e.id);
});
