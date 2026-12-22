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
        noiseTo, favList, favAdd, favFind, favNow, favRename, favRemove, favRestore, soundKey, restore, save, switchMode, layerString, layersLine, mixNow, mixRead, droneFollows } = await import('../js/state.js');
const { noiseBuffer } = await import('../js/noise.js');
const defaults = { ...S };

beforeEach(() => { Object.assign(S, defaults); for(const f of [...favList()]) favRemove(f.t); });

// David's home-screen shortcut (2026-12-21: "I want it to still work as is!!!"): his night timer, 45 minutes to Surf.
// This is its exact address; never change it to make a test pass.
const SHORTCUT = '?p=n-brown/e0.0.0.-2.-4/w6/s60/t45/asurf.w16.s100&d=a442/dv100/wv90/cv0/nv85/ts4/vs-arc/vu-1/vd-swing/vf-always/vw-arc/vb-box/vr-on';
const isShortcut = () => {
  assert.equal(S.mode, 'noise'); assert.equal(S.ncolor, 'brown'); assert.equal(S.nmix, '0'); assert.equal(S.neq, '0.0.0.-2.-4');
  assert.equal(S.nwave, '6'); assert.equal(S.nswell, '60'); assert.equal(S.len, '45'); assert.equal(S.ndrone, 'off'); assert.equal(S.nbr, '');
  assert.deepEqual([S.tosound, S.towave, S.toswell], ['surf', '16', '100']);
  assert.equal(S.nvol, '0.85'); assert.equal(S.a4, '442');
  assert.equal(presetString(), 'n-brown/e0.0.0.-2.-4/w6/s60/t45/asurf.w16.s100');
};
test('the surf shortcut opens as it was saved: first launch, and again after it has saved', () => {
  storage.clear(); location.search = SHORTCUT;
  try{
    restore(); isShortcut(); assert.equal(S.wvol, '0.9'); assert.equal(S.cvol, '0'); assert.equal(S.dvol, '1');
    save(); Object.assign(S, defaults); restore(); isShortcut();
    switchMode('groove'); save(); switchMode('noise'); isShortcut();      // a visit to Groove leaves it alone
  }finally{ location.search = ''; storage.clear(); }
});

test('noise under a groove travels as one token and keeps the groove and Noise apart', () => {
  storage.clear();
  assert.ok(applyPreset('96-C')); assert.equal(S.nlay, '0'); assert.equal(presetString(), '96-C');
  const link = '96-C/t20/zbrown,x25,e0.0.0.-2.-4,w6,s60,asurf.w16.s100,dw';
  assert.ok(applyPreset(link)); assert.equal(S.nlay, '1'); assert.equal(presetString(), link); assert.equal(S.len, '20'); assert.equal(S.key, 'C'); assert.equal(droneFollows(), 'with');
  applyPreset('96-C/zpink,b4-7-8-0,k,h'); assert.equal(S.nbr, '4-7-8-0'); assert.equal(presetString(), '96-C/zpink,b4-7-8-0,k,h');
  applyPreset('96-C/zmauve,w6'); assert.equal(S.nlay, '0');                 // not a color: the groove opens without it
  applyPreset('n-pink/w10/t30/ds.D'); save(); switchMode('groove'); assert.equal(S.nlay, '0'); assert.equal(S.ndrone, 'off');
  assert.equal(layerString(), 'pink,w10');                                  // first time: Noise's own sound, no timer or drone
  Object.assign(S, { nlay:'1', ncolor:'white' }); save(); switchMode('noise'); assert.equal(presetString(), 'n-pink/w10/t30/ds.D'); save();
  switchMode('groove'); assert.equal(S.ncolor, 'white'); assert.equal(S.nlay, '1');
  applyPreset('120-D'); assert.equal(S.nlay, '0'); assert.equal(S.ncolor, 'white');   // off in this link, its sound remembered
  storage.clear();
});

test('noise under a groove: names, the level in a mix, favorites', () => {
  applyPreset('n-brown/e0.0.0.-2.-4/w12/s60/t45/dw.C'); const f = favAdd('Night surf', 5);
  applyPreset('96-C/w0/zbrown,e0.0.0.-2.-4,w12,s60'); assert.equal(noiseName(), 'Night surf'); assert.equal(favNow().t, f.t); assert.equal(favAdd('again'), null);
  assert.equal(layersLine(), 'Drums · Night surf');
  assert.match(mixNow(), /\/nv60$/); assert.equal(mixRead('mix/nv40').levels.nvol, '0.4'); assert.equal(mixRead('mix').levels.nvol, undefined);
  S.nlay = '0'; assert.doesNotMatch(mixNow(), /nv/); assert.equal(layersLine(), 'Drums only');
  S.ncolor = 'violet'; const g = favAdd('High', 6); assert.equal(g.p, 'n-violet/e0.0.0.-2.-4/w12/s60');
});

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
