// The effects per layer: links, amounts and the tape's layers: node --test tools/test-fx.mjs
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
} });
globalThis.location = { search:'', hash:'' };
const { S, applyPreset, conform, presetString } = await import('../js/state.js');
const { FXDEFAULTS, LAYERS, amountOf, amountTo, choose, tapeOn, tapeWith } = await import('../js/fx.js');
const defaults = { ...S };
const set = o => { Object.assign(S, o); conform(); };
const amounts = k => LAYERS.map(l => amountOf(S, l[1], k));   // beat, bass, drone, arp, noise

beforeEach(() => { storage.clear(); location.search = location.hash = ''; Object.assign(S, defaults); });

test('links from before the layers had their own amounts read and write as they did', () => {
  for(const l of ['c96-Gb/gfolk.ace/pmn/lplain/aralb/ec2/eh.15/ed8d.35/epb.100/ext.20.30.30.25.25', '96-C/er', '96-C/eh.45', '96-C/ed4', '96-C/exd', '96-C/exd.60.50.40.60.70', '96-C/ex0.60.50.40.60.70']){
    assert.ok(applyPreset(l), l); assert.equal(presetString(), l);
  }
});

test('an old reverb level is the beat at that level, the drone and the arpeggio at .6 of it, bass and noise dry', () => {
  applyPreset('96-C/eh.50'); assert.deepEqual(amounts('r'), [50, 0, 30, 30, 0]);
  applyPreset('96-C/ed8.50'); assert.deepEqual(amounts('e'), [50, 0, 0, 0, 0]);
  applyPreset('96-C/exd'); assert.deepEqual([...tapeOn(S)].sort().join(''), 'ad');
});

test('amounts of its own travel in the link', () => {
  applyPreset('c96-C/gfunk/er'); set(amountTo(S, 'bass', 'r', 25)); set(amountTo(S, 'arp', 'e', 40)); set(tapeWith(S, 'n', true)); set(tapeWith(S, 's', true));
  const link = presetString(), r = amounts('r'), e = amounts('e'), t = tapeOn(S);
  assert.deepEqual(r, [30, 25, 18, 18, 0]); assert.deepEqual(e, [0, 0, 0, 40, 0]);
  Object.assign(S, defaults); applyPreset(link);
  assert.deepEqual(amounts('r'), r); assert.deepEqual(amounts('e'), e); assert.equal(tapeOn(S), t); assert.equal(presetString(), link);
});

test('raising one layer with the room off turns it on for that layer alone', () => {
  applyPreset('96-C'); assert.deepEqual(amounts('r'), [0, 0, 0, 0, 0]);
  set(amountTo(S, 'drone', 'r', 35));
  assert.equal(S.fxr, 'room'); assert.deepEqual(amounts('r'), [0, 0, 35, 0, 0]);
  assert.deepEqual(amountTo({ ...FXDEFAULTS }, 'drone', 'r', 0), {});   // nothing to turn off
});

test('a room chosen with every layer at 0 brings the usual amounts back', () => {
  applyPreset('96-C'); set(amountTo(S, 'drone', 'r', 35)); set(amountTo(S, 'drone', 'r', 0)); set(choose(S, 'fxr', '0'));
  set(choose(S, 'fxr', 'hall')); assert.deepEqual(amounts('r'), [30, 0, 18, 18, 0]);
});

test('the tape: one layer out of the whole track leaves the others on it', () => {
  applyPreset('96-C/ext'); set(tapeWith(S, 'b', false));
  assert.deepEqual([...tapeOn(S)].sort().join(''), 'ad'); assert.match(presetString(), /\/exd$/);
  set(tapeWith(S, 'd', false)); set(tapeWith(S, 'a', false)); assert.equal(S.fxt, '0');
});

test('a broken amounts token is skipped or held to 0–100', () => {
  for(const l of ['96-C/er/erl.1.2', '96-C/er/erl.a.b.c.d.e', '96-C/er/erl.900.0.0.0.0', '96-C/exlqq', '96-C/exl']){
    Object.assign(S, defaults); applyPreset(l); for(const n of [...amounts('r'), ...amounts('e')]) assert.ok(n >= 0 && n <= 100, l + ' ' + n);
    assert.ok(['0', 'd', 'l', 't'].includes(S.fxt), l);
  }
});
