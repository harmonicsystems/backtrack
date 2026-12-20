// Noise: colors between neighbours, the pure preset reader, favorites. node --test tools/test-noise.mjs
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
} });
globalThis.location = { search:'', hash:'' };
globalThis.AudioBuffer = class { constructor({ numberOfChannels, length, sampleRate }){ this.sampleRate = sampleRate; this.length = length; this.ch = Array.from({ length:numberOfChannels }, () => new Float32Array(length)); } getChannelData(i){ return this.ch[i]; } };
const { S, applyPreset, presetString, parseNoise, ncolorKey, noiseSlope, noisePos, posColor, colorWords, noiseName, textureOf,
        noiseTo, favList, favAdd, favFind, favNow, favRename, favRemove, favRestore, soundKey } = await import('../js/state.js');
const { noiseBuffer } = await import('../js/noise.js');
const defaults = { ...S };

beforeEach(() => { Object.assign(S, defaults); for(const f of [...favList()]) favRemove(f.t); });

test('a color between two neighbours round-trips and names itself', () => {
  assert.ok(applyPreset('n-brown/x50/w10/s60'));
  assert.equal(S.nmix, '50'); assert.equal(ncolorKey(), 'brown~50'); assert.equal(noiseSlope(), -4.5);
  assert.equal(presetString(), 'n-brown/x50/w10/s60');
  assert.equal(noiseName(), 'Brown–pink noise'); assert.equal(colorWords(), 'Brown–pink');
  assert.equal(noisePos(), 2); assert.deepEqual(posColor(2), { ncolor:'brown', nmix:'50' }); assert.deepEqual(posColor(16), { ncolor:'violet', nmix:'0' });
});

test('grey and violet do not mix, and a mixed color is no texture', () => {
  applyPreset('n-grey/x25'); assert.equal(S.nmix, '0'); assert.equal(presetString(), 'n-grey');
  applyPreset('n-violet/x75'); assert.equal(S.nmix, '0');
  applyPreset('n-brown/e3.0.-2.-6.-9'); assert.equal(textureOf()[1], 'Deep');
  applyPreset('n-brown/x25/e3.0.-2.-6.-9'); assert.equal(textureOf(), undefined);
});

test('a mixed color with no destination moves nowhere; with one, it moves from the mix', () => {
  applyPreset('n-blue/x25/w16/s40/t15'); assert.equal(noiseTo(), null);
  applyPreset('n-blue/x25/w16/s40/t15/adeep'); assert.equal(noiseTo().color, 'brown');
});

test('parseNoise reads a preset without touching the settings', () => {
  applyPreset('n-pink'); const before = { ...S };
  const g = parseNoise('n-blue/x25/w16/s40/t45/dw.Eb');
  assert.deepEqual({ c:g.ncolor, m:g.nmix, w:g.nwave, s:g.nswell, len:g.len, d:g.ndrone, k:g.key }, { c:'blue', m:'25', w:'16', s:'40', len:'45', d:'with', k:'Eb' });
  assert.deepEqual({ ...S }, before);
  assert.equal(parseNoise('96-C'), null); assert.equal(parseNoise('n-teal'), null);
});

test('a blended buffer keeps the level and is a blend of its two colors', () => {
  const rms = b => { const x = b.getChannelData(0); let s = 0; for(let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
  const a = noiseBuffer('brown', 48000), b = noiseBuffer('pink', 48000), m = noiseBuffer('brown~50', 48000);
  assert.ok(Math.abs(rms(m) - rms(a)) < 1e-4); assert.ok(Math.abs(rms(a) - .1) < 1e-4);
  const x = m.getChannelData(0), xa = a.getChannelData(0), xb = b.getChannelData(0);
  let dot = 0; for(let i = 0; i < x.length; i++) dot += x[i] * (xa[i] + xb[i]);
  assert.ok(dot / x.length > .012);                      // correlated with both (0.1² · √2 ≈ .014)
  assert.equal(noiseBuffer('brown~50', 48000), m);       // cached
});

test('favorites: kept with a date and the levels, found whatever the timer, renamed, removed and put back', () => {
  applyPreset('n-brown/e0.0.0.-2.-4/w12/s60/dw.C'); S.nvol = '0.5'; S.ndvol = '0.25';
  assert.equal(favNow(), null);
  const f = favAdd('Slow surf', 1000);
  assert.deepEqual(f, { n:'Slow surf', p:'n-brown/e0.0.0.-2.-4/w12/s60/dw.C', t:1000, nv:'0.5', nd:'0.25' });
  assert.equal(noiseName(), 'Slow surf');
  assert.equal(favAdd('Again'), null);                    // already kept
  S.len = '45'; assert.equal(favNow(), f);                // the same sound with a timer
  assert.equal(soundKey('n-pink/t45/w10'), 'n-pink/w10');
  S.nswell = '65'; assert.equal(favNow(), null); assert.equal(noiseName(), 'Brown noise');
  const g = favAdd('Slow surf', 2000); assert.equal(g.n, 'Slow surf 2');   // names stay apart
  assert.ok(favRename(1000, 'Night <b>surf</b>!')); assert.equal(favFind(f.p).n, 'Night bsurfb!');
  const gone = favRemove(1000); assert.equal(favList().length, 1);
  assert.ok(favRestore(gone)); assert.deepEqual(favList().map(x => x.t), [1000, 2000]);
  assert.equal(JSON.parse(storage.get('backtrack-noise-favs')).length, 2);
});
