// The formant lab's maths (js/formant.js): formants of synthetic sung vowels at 44.1 and 48 kHz, the harmonic each one
// sits on, and the nearest vowel. The voice is a pulse train through four resonators (as the Dec 21 scope's bench).
import test from 'node:test';
import assert from 'node:assert/strict';
import { formantsOf, onHarmonic, nearestVowel, certainty, median } from '../js/formant.js';

function voice(sr, f0, F){
  const n = 2048, out = new Float64Array(n), B = F.map((f, i) => [80, 100, 140, 200][i] + f * .02);
  const res = F.map((f, i) => { const R = Math.exp(-Math.PI * B[i] / sr), th = 2 * Math.PI * f / sr; return { a1: 2 * R * Math.cos(th), a2: -R * R, g: 1 - 2 * R * Math.cos(th) + R * R, y1: 0, y2: 0 }; });
  let ph = 0, lp1 = 0, lp2 = 0, prev = 0; const a = Math.exp(-2 * Math.PI * 100 / sr);
  for(let i = 0; i < n + 4096; i++){            // the first 4096 samples settle the filters
    ph += f0 / sr; let s = 0; if(ph >= 1){ ph -= 1; s = 1; }
    lp1 = (1 - a) * s + a * lp1; lp2 = (1 - a) * lp1 + a * lp2; let x = lp2;
    for(const q of res){ const y = q.g * x + q.a1 * q.y1 + q.a2 * q.y2; q.y2 = q.y1; q.y1 = y; x = y; }
    if(i >= 4096) out[i - 4096] = x - prev; prev = x;
  }
  return out;
}
const AH = [768, 1333, 2522, 3500], EE = [342, 2322, 3000, 3700], OO = [378, 997, 2343, 3400];
// A close vowel's F1 near 2·f0 is pulled toward that harmonic (ee at G3 reads ~12 % high): the known LPC bias.
const near = (got, want, tol = .1) => Math.abs(got - want) / want < tol;

for(const sr of [44100, 48000]) test(`F1 within 15 %, F2 within 10 % at low pitches (${sr} Hz)`, () => {
  for(const f0 of [110, 147, 196]) for(const F of [AH, EE, OO]){
    const r = formantsOf(voice(sr, f0, F), sr);
    assert.ok(r.length >= 2, `${f0} ${F[0]}`);
    assert.ok(near(r[0].f, F[0], .15), `F1 ${r[0].f.toFixed(0)} vs ${F[0]} at ${f0}`);
    assert.ok(near(r[1].f, F[1]), `F2 ${r[1].f.toFixed(0)} vs ${F[1]} at ${f0}`);
  }
});
test('silence has no formants', () => { assert.deepEqual(formantsOf(new Float64Array(2048), 48000), []); });
test('a formant on a harmonic, and between two', () => {
  const on = onHarmonic(784, 196, 100); assert.equal(on.k, 4); assert.ok(on.on); assert.equal(on.interval, '2 octaves'); assert.equal(on.name, '4th');
  const off = onHarmonic(686, 196, 100); assert.ok(!off.on); assert.equal(off.lo, 3); assert.equal(off.hi, 4);
  assert.equal(onHarmonic(980, 196).interval, '2 octaves and a 3rd');
  assert.equal(onHarmonic(0, 196), null);
  const one = onHarmonic(563, 97, 110); assert.ok(one.on && !one.many); assert.equal(one.k, 6);
  const low = onHarmonic(563, 97, 250); assert.ok(low.many && !low.on); assert.equal(low.from, 5); assert.equal(low.to, 7);
});
test('nearest vowel, certainty, median', () => {
  const list = [{ id:'ee', f1:342, f2:2322 }, { id:'ah', f1:768, f2:1333 }, { id:'oo', f1:378, f2:997 }];
  assert.equal(nearestVowel(740, 1300, list).v.id, 'ah');
  assert.equal(nearestVowel(360, 2200, list).v.id, 'ee');
  assert.equal(certainty(196), 'sure'); assert.equal(certainty(440), 'fair'); assert.equal(certainty(660), 'rough');
  assert.equal(median([3, 1, 2]), 2); assert.equal(median([4, 1, 2, 3]), 2.5); assert.equal(median([]), null);
});
