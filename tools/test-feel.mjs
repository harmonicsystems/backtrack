// The voice study's maths (js/feelmath.js): node --test tools/test-feel.mjs (Node's own runner; nothing to install).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/feelmath.js';

const SR = 48000, N = 8192;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} not within ${tol} of ${b}`);

// A voice-like tone: harmonics at 1/k (−6 dB a doubling), optional vibrato, at f Hz and peak `amp`.
function tone(f, { amp = .3, K = 30, vib = 0, noise = 0, seed = 1 } = {}){
  const r = F.rng(seed), x = new Float32Array(N); let ph = 0;
  for(let i = 0; i < N; i++){
    const fi = f * Math.pow(2, vib * Math.sin(2 * Math.PI * 5.5 * i / SR) / 1200);
    ph += 2 * Math.PI * fi / SR; let s = 0;
    for(let k = 1; k <= K && k * fi < SR / 2; k++) s += Math.sin(k * ph) / k;
    x[i] = amp * .6 * s + noise * (r() * 2 - 1);
  }
  return x;
}
// What an AnalyserNode gives: a Blackman window, |X[k]| / N, in dB (smoothing 0).
function spectrum(x){
  const re = new Float64Array(N), im = new Float64Array(N);
  for(let i = 0; i < N; i++){ const a = .16, w = (1 - a) / 2 - .5 * Math.cos(2 * Math.PI * i / N) + a / 2 * Math.cos(4 * Math.PI * i / N); re[i] = x[i] * w; }
  for(let i = 1, j = 0; i < N; i++){ let b = N >> 1; for(; j & b; b >>= 1) j ^= b; j ^= b; if(i < j){ [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for(let len = 2; len <= N; len <<= 1){ const ang = -2 * Math.PI / len;
    for(let i = 0; i < N; i += len) for(let k = 0; k < len / 2; k++){
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = a + len / 2;
      const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
  const out = new Float32Array(N / 2); for(let k = 0; k < N / 2; k++) out[k] = 20 * Math.log10(Math.hypot(re[k], im[k]) / N + 1e-30);
  return out;
}

test('pitches: read with octaves, spelled, keyed', () => {
  assert.deepEqual(F.parsePitches('A2 C3 D♭3 F#3 x Z9 A2, bb2 G'), [45, 48, 49, 54, 46]);
  assert.deepEqual(F.parsePitches(F.DEFAULT_PITCHES), [45, 48, 50, 52, 55]);
  assert.equal(F.noteName(45), 'A2'); assert.equal(F.noteName(49), 'D♭3'); assert.equal(F.noteName(60), 'C4');
  assert.equal(F.keyOfMidi(49), 'Db'); assert.equal(F.keyOfMidi(45), 'A');
  near(F.hzOf(45, 440), 110, 1e-9, 'A2'); near(F.centsOff(110 * Math.pow(2, 10 / 1200), 45, 440), 10, 1e-9, 'cents');
  near(F.centsOff(110.5, 45, 442), 0, 1e-9, 'A2 at A = 442');
});

test('block: every pair once, then repeats; never the same pair twice running; seeded', () => {
  const P = F.parsePitches(F.DEFAULT_PITCHES), V = F.VOWELS.map(v => v[0]);
  for(let seed = 1; seed <= 200; seed++){
    const b = F.makeBlock(P, V, 30, seed);
    assert.equal(b.length, 30);
    const first = new Set(b.slice(0, 25).map(p => p.midi + p.vowel)); assert.equal(first.size, 25, 'the first 25 are all the pairs');
    assert.equal(b.filter(p => p.rep).length, 5);
    for(let i = 1; i < b.length; i++) assert.ok(!F.samePair(b[i], b[i - 1]), `seed ${seed}: pair ${i} repeats`);
  }
  assert.deepEqual(F.makeBlock(P, V, 30, 7), F.makeBlock(P, V, 30, 7));
  assert.notDeepEqual(F.makeBlock(P, V, 30, 7), F.makeBlock(P, V, 30, 8));
  const three = F.makeBlock(P.slice(0, 3), V, 30, 3), count = {};
  for(const p of three) count[p.midi + p.vowel] = (count[p.midi + p.vowel] || 0) + 1;
  assert.deepEqual(new Set(Object.values(count)), new Set([2]), '15 pairs in 30: each twice');
  assert.equal(F.makeBlock(P, V, 10, 1).length, 10);
  assert.deepEqual(F.makeBlock([], V, 30, 1), []);
});

test('requeue: a discarded pair goes to the end, not beside its twin', () => {
  const q = [{ midi: 45, vowel: 'a' }, { midi: 48, vowel: 'i' }];
  assert.deepEqual(F.requeue(q, { midi: 50, vowel: 'u' }).map(p => p.midi), [45, 48, 50]);
  const q3 = [...q, { midi: 50, vowel: 'u' }, { midi: 52, vowel: 'e' }, { midi: 48, vowel: 'i' }], r = F.requeue(q3, { midi: 48, vowel: 'i' });
  assert.deepEqual(r.map(p => p.midi + p.vowel), ['45a', '48i', '50u', '48i', '52e', '48i'], 'the latest place apart');
  assert.equal(r.findIndex(p => p.retake), 3);
  assert.deepEqual(F.requeue(q, { midi: 48, vowel: 'i' }).map(p => p.midi + p.vowel), ['45a', '48i', '48i'], 'nowhere apart: the end');
  assert.deepEqual(F.requeue(q, { midi: 45, vowel: 'a' }).map(p => p.midi + p.vowel), ['45a', '48i', '45a'], 'never first');
  assert.deepEqual(F.requeue([], { midi: 45, vowel: 'a' }).length, 1);
});

test('levels: dBFS and power means', () => {
  near(F.rmsDb(new Float32Array(1000).fill(1)), 0, 1e-9, 'full-scale square');
  const s = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(2 * Math.PI * 100 * i / SR)); near(F.rmsDb(s), -3.01, .01, 'full-scale sine');
  near(F.meanDb([-20, -20]), -20, 1e-9, 'same'); near(F.meanDb([-10, -20]), 10 * Math.log10((.1 + .01) / 2), 1e-9, 'power mean');
  assert.equal(F.meanDb([]), null); near(F.meanDb([-Infinity, -20]), -20, 1e-9, '−∞ left out');
});

test('a frame: pitch to the cent, harmonics at their levels', () => {
  for(const [midi, c] of [[45, 10], [48, -23], [55, 0], [40, 35]]){
    const f = F.hzOf(midi, 442) * Math.pow(2, c / 1200), x = tone(f), fr = F.frame(x, SR, spectrum(x), N, { midi, a4: 442, roomDb: -60 });
    assert.ok(fr.voiced, `${F.noteName(midi)} voiced`); near(fr.cents, c, 1, `${F.noteName(midi)} cents`);
    // 1/k amplitudes: harmonic k sits 20·log10(k) below the first
    for(const k of [2, 3, 5, 10, 20]) near(fr.harm[k - 1] - fr.harm[0], -20 * Math.log10(k), .6, `${F.noteName(midi)} h${k}`);
    assert.equal(fr.harm.length, 20);
  }
});

test('a frame: the gates', () => {
  const x = tone(110, { amp: .01 });
  assert.equal(F.frame(x, SR, spectrum(x), N, { midi: 45, roomDb: F.rmsDb(x) - 5 }).voiced, false, 'under room + 10 dB');
  assert.equal(F.frame(x, SR, spectrum(x), N, { midi: 45, roomDb: F.rmsDb(x) - 11 }).voiced, true, 'over it');
  const r = F.rng(4), n = Float32Array.from({ length: N }, () => .3 * (r() * 2 - 1));
  assert.equal(F.frame(n, SR, spectrum(n), N, { midi: 45, roomDb: -90 }).voiced, false, 'noise');
  const y = tone(F.hzOf(52)), fy = F.frame(y, SR, spectrum(y), N, { midi: 45, roomDb: -90 });
  assert.equal(fy.voiced, false, 'a 5th away (700 ¢) is not the target'); near(fy.cents, 700, 2, 'but it is measured');
});

test('a hold: means, spread, voiced share, averaged spectrum', () => {
  const A = F.accum(), kb = F.keepBins(SR, N);
  assert.equal(kb, Math.floor(5000 / (SR / N)) + 1);
  const cents = [-10, 0, 10, 20];
  for(const c of cents){ const x = tone(110 * Math.pow(2, c / 1200)), sp = spectrum(x); A.add(F.frame(x, SR, sp, N, { midi: 45, roomDb: -80 }), sp, kb); }
  for(let i = 0; i < 4; i++){ const z = new Float32Array(N); A.add(F.frame(z, SR, spectrum(z), N, { midi: 45, roomDb: -80 }), spectrum(z), kb); }
  const R = A.result();
  assert.equal(R.frames, 8); assert.equal(R.voicedFrames, 4); assert.equal(R.voiced, .5);
  near(R.cents, 5, 1, 'mean'); near(R.spread, Math.sqrt(((15 ** 2) + 25 + 25 + 225) / 3), 1, 'spread (SD)');
  assert.equal(R.spectrum.length, kb); assert.equal(R.harmonics.length, 20);
  near(R.harmonics[1] - R.harmonics[0], -6.02, .6, 'h2');
  const peak = R.spectrum.indexOf(Math.max(...R.spectrum)); near(peak * SR / N, 110, SR / N * 1.5, 'the spectrum peaks at f0');
  const E = F.accum().result(); assert.equal(E.cents, null); assert.equal(E.voiced, 0); assert.equal(E.spectrum, null);
});

test('rounding for the log', () => {
  assert.equal(F.r1(-12.345), -12.3); assert.equal(F.r1(-Infinity), null); assert.equal(F.r1(null), null); assert.equal(F.r3(.12345), .123);
});
