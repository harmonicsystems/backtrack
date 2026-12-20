// Mode and preset round trips: node --test tools/test-state.mjs
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
} });
globalThis.location = { search:'', hash:'' };
const { S, applyPreset, deviceTokens, presetString, restore, save, switchMode } = await import('../js/state.js');
const defaults = { ...S };

beforeEach(() => {
  storage.clear();
  location.search = location.hash = '';
  Object.assign(S, defaults);
});

test('Noise without a drone keeps the shared key across a reload', () => {
  applyPreset('72-Eb/b8'); save();
  switchMode('noise'); save();
  assert.equal(presetString(), 'n-pink');

  Object.assign(S, defaults);
  restore();
  assert.equal(S.mode, 'noise');
  assert.equal(S.key, 'Eb');
  switchMode('groove');
  assert.equal(presetString(), '72-Eb/b8');
});

test('an explicit key in a Noise link wins over the saved key', () => {
  applyPreset('72-Eb'); save();
  location.search = '?p=n-brown/ds.A';
  restore();
  assert.equal(S.key, 'A');
});

test('returning to Groove drops an Arrive key already reached in another mode', () => {
  applyPreset('96-F/t10/a72.G'); save();
  switchMode('breathe'); S.key = 'G'; save();
  switchMode('groove');
  assert.equal(S.tokey, '');
  assert.equal(presetString(), '96-G/t10/a72');
});

test('turning down every Notes or Tone drawbar stays silent on reload', () => {
  for(const field of ['snotes', 'stone']){
    applyPreset('c120-F/ys');
    S[field] = '0';
    const muted = presetString();
    save();
    Object.assign(S, defaults);
    restore();
    assert.equal(S[field], '0');
    assert.equal(presetString(), muted);
  }
});

test('malformed saved presets and keys fall back to usable defaults', () => {
  localStorage.setItem('backtrack', JSON.stringify({ preset: {}, presets:{ tune:42, breathe:'t-F' } }));
  restore();
  assert.equal(presetString(), '96-C');
  switchMode('tune');                                    // (Tune is gone: it stays in Groove)
  assert.equal(presetString(), '96-C');
  switchMode('breathe');
  assert.equal(presetString(), 'b-4-4-4-4-C');

  localStorage.setItem('backtrack', JSON.stringify({ preset:'n-pink', key:'Cb' }));
  restore();
  assert.equal(S.key, 'C');
});

test('every mode validates the stored levels and tuning without losing a deliberate mute', () => {
  for(const [preset, now] of [['72-C', '72-C'], ['n-pink', 'n-pink'], ['b-4-7-8-0-A', 'b-4-7-8-0-A'], ['t-F', '96-F']]){
    localStorage.setItem('backtrack', JSON.stringify({ preset, a4:'bad', wvol:'bad', dvol:2, cvol:-1, bvol:0 }));
    restore();
    assert.equal(presetString(), now);
    assert.equal(S.a4, '440');
    assert.deepEqual(deviceTokens(), ['mix', 'bv0']);
  }
});

test('a shared mix overrides stored levels, restoring omitted ones to their defaults', () => {
  localStorage.setItem('backtrack', JSON.stringify({ a4:'442', dvol:'0', bvol:'0.2' }));
  location.search = '?p=t-D&d=mix/a432/bv0/av25/wv40';
  restore();
  assert.deepEqual(deviceTokens(), ['mix', 'a432', 'bv0', 'av25', 'wv40']);
});

test('an old Tune link opens Groove in its key, from the last Groove setup', () => {
  storage.clear();
  applyPreset('c120-D/gfunk'); save();
  assert.equal(applyPreset('t-Bb/iBb/uc5'), true);
  assert.equal(S.mode, 'groove');
  assert.equal(presetString(), 'c120-Bb/gfunk');
  storage.clear();
  applyPreset('t-E');
  assert.equal(presetString(), '96-E');
});
