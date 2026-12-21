// Vowel tables: node --test tools/test-vowel.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem(){} };
globalThis.location = { search:'', hash:'' };
const { LANGS, ACCENTS, VOICES, F1W, F2W, formants, vowelOf, vowelSpec } = await import('../js/vowel.js');
const { S, applyPreset, presetString } = await import('../js/state.js');

test('every vowel of every language and accent stays on the chart in every voice', () => {
  for(const L of LANGS) for(const v of L.vowels) for(const [voice] of VOICES){
    const [f1, f2, f3] = formants(v, voice);
    assert.ok(f1 >= F1W[0] && f1 <= F1W[1] && f2 >= F2W[0] && f2 <= F2W[1] && f3 > f2, `${v[0]} ${voice}: ${f1} ${f2} ${f3}`);
  }
});

test('British Isles accents: eleven hVd vowels each, ids unique, the paper’s men’s values as printed', () => {
  const bi = ACCENTS.filter(A => A.accent === 'bi');
  assert.equal(bi.length, 7);
  for(const A of bi) assert.equal(A.vowels.length, 11);
  const ids = LANGS.flatMap(L => L.vowels.map(v => v[0]));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(formants(vowelOf('gla-hood'), 'bari').slice(0, 2), [327, 1723]);
  assert.deepEqual(formants(vowelOf('sse-whod'), 'bari').slice(0, 2), [291, 1672]);
  const w = formants(vowelOf('sse-whod'), 'alto'); assert.ok(w[0] > 291 * .96 && w[1] > 1672 * .96);   // women's scaled up from the men's
});

test('Canadian (Edmonton): ten vowels with men’s and women’s values as Thomson measured them', () => {
  const A = ACCENTS.find(A => A.id === 'edm'); assert.equal(A.accent, 'na'); assert.equal(A.vowels.length, 10);
  assert.deepEqual(formants(vowelOf('edm-hod'), 'bari'), [685, 1110, 2445]);
  assert.deepEqual(formants(vowelOf('edm-whod'), 'alto'), [411, 1525, 2766].map(x => Math.round(x * .96)));
});

test('an accent vowel travels in a link', () => {
  S.mode = 'groove'; S.vowel = 'lvp-hudd';
  const p = presetString('groove'); assert.match(p, /\/vlvp-hudd(\/|$)/);
  S.vowel = '0'; assert.ok(applyPreset(p)); assert.equal(S.vowel, 'lvp-hudd');
  assert.deepEqual(vowelSpec(S).f.slice(0, 2), formants(vowelOf('lvp-hudd'), S.voice).slice(0, 2));
});

test('overlay picker: every set has its traits and outline, and Near is symmetric and sorted', async () => {
  const { SETS, traits, nearSets, setDistance, shapeOf, SORTS } = await import('../js/vowel.js');
  assert.equal(SETS.length, LANGS.length + 1);
  for(const L of SETS){ const t = traits(L.id);
    for(const [k] of SORTS) assert.ok(Number.isFinite(t[k]), `${L.id} ${k}`);
    assert.ok(shapeOf(L.id).hull.length >= 3, L.id); }
  assert.equal(traits('gla').oo, 1751); assert.equal(traits('sv').round, 3); assert.equal(traits('en').far, 0);
  assert.ok(Math.abs(setDistance('gla', 'uls') - setDistance('uls', 'gla')) < 1e-12);
  const n = nearSets('gla', 4); assert.deepEqual(n.map(x => x[0]), ['roi', 'uls', 'brm', 'lvp']);
  for(let i = 1; i < n.length; i++) assert.ok(n[i][1] >= n[i - 1][1]);
});

test('Chinese: Mandarin, Cantonese and Shanghainese with the papers’ men’s and women’s values', () => {
  const n = id => LANGS.find(L => L.id === id).vowels.length;
  assert.equal(n('zh'), 9); assert.equal(n('yue'), 7); assert.equal(n('wuu'), 10); assert.equal(n('ru'), 5);
  assert.deepEqual(formants(vowelOf('zh-e'), 'bari'), [501, 1163, 2736]);
  assert.deepEqual(formants(vowelOf('yue-oe'), 'bari'), [526, 1453, 2471]);
  assert.deepEqual(formants(vowelOf('wuu-oe'), 'alto'), [411, 1856, 2813].map(x => Math.round(x * .96)));
});
