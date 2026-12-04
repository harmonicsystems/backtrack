// Tap Clock's clock math, with simulated tappers: node --test tools/test-tapclock.mjs (Node's own runner; nothing to install).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as TC from '../js/tapclock.js';

const LOOKAHEAD = .1, DT = .005;
const DIALS = Array.from({ length: 11 }, (_, i) => i / 10);

// Seeded noise (mulberry32 + Box–Muller), so a failure is the same failure every run.
function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = r => () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// Run a clock against a tapper for `beats` pulses, the way the page does: a scheduler every DT hands out what falls
// inside the lookahead; the tapper's taps reach the clock in time order, already mapped into the scheduled frame.
// tapper(pulse) → the tap time it makes for that scheduled pulse (or null), and/or plan(n) → a free-running tap.
function run({ dial, pinned = dial, bpm = 90, beats = 400, onPulse = null, free = null, map = t => t }){
  const P = 60 / bpm, c = TC.createClock({ period: P, at: 0, pinned });
  const taps = [], tempo = [], errs = [], idx = [];
  let now = 0, n = 1;
  const end = beats * P;
  while(now < end){
    now += DT;
    for(const p of TC.due(c, now + LOOKAHEAD)) if(onPulse){ const t = onPulse(p); if(t != null) taps.push(t); }
    if(free) while(free(n) <= now + LOOKAHEAD) taps.push(free(n++));
    taps.sort((a, b) => a - b);
    while(taps.length && taps[0] <= now){ const r = TC.tap(c, map(taps.shift())); if(r.err != null){ errs.push(r.err); tempo.push(c.P); idx.push(r.i); } }
    TC.glide(c, DT);
  }
  return { c, tempo, errs, idx, P };
}
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

test('start tempo is the median of the start taps', () => {
  assert.equal(TC.startPeriod([0, .5, 1.0, 1.52]), .5);
  assert.ok(Math.abs(TC.bpmOf(TC.startPeriod([0, .66, 1.32, 2.0])) - 90.9) < .1);
});

test('steadiness and the dial', () => {
  assert.equal(TC.steadiness([.5, .5, .5]), null);
  assert.equal(TC.steadiness(Array(16).fill(.5)), 0);
  assert.equal(TC.nextTarget(.5, .04), .55);
  assert.equal(TC.nextTarget(.5, .09), .4);
  assert.equal(TC.nextTarget(.5, .06), .5);
  assert.equal(TC.nextTarget(1, .01), 1);
  assert.equal(TC.nextTarget(.05, .2), 0);
  const c = TC.createClock({ period: .5, at: 0 }); c.target = .3;
  TC.glide(c, .5); assert.ok(Math.abs(c.dial - .05) < 1e-9, 'glides, never jumps');
  TC.glide(c, 10); assert.equal(c.dial, .3);
});

test('at 1 the next beat lands one of my intervals after my last tap', () => {
  const c = TC.createClock({ period: .5, at: 0, pinned: 1 });
  TC.due(c, .45);
  TC.tap(c, .56);                                    // tapped .06 late: interval .56
  assert.ok(Math.abs(TC.pulseTime(c, 2) - 1.12) < 1e-12);
  assert.ok(Math.abs(c.P - .56) < 1e-12);
});

test('at 0 the music holds its tempo and its beat', () => {
  const c = TC.createClock({ period: .5, at: 0, pinned: 0 });
  TC.due(c, .45); TC.tap(c, .56); TC.due(c, .95); TC.tap(c, 1.1);
  assert.equal(c.P, .5); assert.equal(TC.pulseTime(c, 5), 2.5);
});

test('double hits are ignored', () => {
  const c = TC.createClock({ period: .5, at: 0, pinned: .5 });
  TC.due(c, .45);
  TC.tap(c, .5);
  assert.deepEqual(TC.tap(c, .52), { ignored: 'double' });
  assert.deepEqual(TC.tap(c, .66), { ignored: 'double' });   // the same beat again
  assert.equal(c.taps, 1);
});

test('a skipped beat does not disturb the clock', () => {
  const c = TC.createClock({ period: .5, at: 0, pinned: 1 });
  TC.due(c, 1.45);
  TC.tap(c, .5); const P = c.P, before = TC.pulseTime(c, 4);
  const r = TC.tap(c, 1.5);                            // beat 2 skipped, beat 3 on time
  assert.equal(r.iv, null); assert.equal(c.P, P); assert.equal(TC.pulseTime(c, 4), before);
  assert.equal(c.intervals.length, 1);
});

test('if I stop tapping, the music keeps its tempo', () => {
  const c = TC.createClock({ period: .5, at: 0, pinned: 1 });
  TC.due(c, .45); TC.tap(c, .55);
  const out = TC.due(c, 20);
  const gaps = out.slice(1).map((p, i) => p.t - out[i].t);
  assert.ok(gaps.every(g => Math.abs(g - .55) < 1e-9));
});

test('the app turns the dial every 8 taps, and a pin holds it', () => {
  const steady = run({ dial: 0, pinned: null, beats: 200, onPulse: p => p.t });
  assert.equal(steady.c.target, 1, 'perfectly even tapping hands the whole clock over');
  const held = run({ dial: .3, pinned: .3, beats: 200, onPulse: p => p.t });
  assert.equal(held.c.dial, .3);
});

for(const bpm of [60, 90, 140, 200]) test(`a tapper exactly on the heard beat: no tempo drift at any dial (${bpm} bpm)`, () => {
  for(const dial of [...DIALS, null]){
    const { c, P, errs } = run({ dial: dial ?? 0, pinned: dial, bpm, beats: 300, onPulse: p => p.t });
    assert.ok(Math.abs(c.P - P) < 1e-9, `dial ${dial}: period ${c.P} vs ${P}`);
    assert.ok(errs.every(e => Math.abs(e) < 1e-9));
  }
});

// The same tapper behind real speakers: taps reach the clock L late (they're on the beat as heard). Mapped back by
// the latency (what tap.js does), nothing drifts; left uncorrected, a following clock slows down every beat.
test('output latency: corrected, no drift; uncorrected, a following clock slows', () => {
  const L = .08;
  for(const dial of DIALS){
    const ok = run({ dial, bpm: 90, beats: 200, onPulse: p => p.t + L, map: t => TC.heardTime(t * 1000, 0, L, 0) });
    assert.ok(Math.abs(ok.c.P - ok.P) < 1e-9, `dial ${dial}`);
  }
  const bad = run({ dial: 1, bpm: 90, beats: 40, onPulse: p => p.t + L });
  assert.ok(TC.bpmOf(bad.c.P) < 60, `uncorrected: ${TC.bpmOf(bad.c.P).toFixed(1)} bpm after 40 beats`);
});

test('calibration: the mean offset, ignoring strays; too few taps keep the old one', () => {
  const offs = [.03, .028, .031, .033, .029, .03, .032, .027, .3];
  assert.ok(Math.abs(TC.calibrate(offs, .6) - .03) < 1e-9);
  assert.equal(TC.calibrate([.03, .03], .6), null);
});

// A tapper with an internal clock of its own (the music's starting tempo) and random jitter, who doesn't listen.
// At every dial value the music must stay with it: no drift, no swings that grow, and never losing the beat.
for(const sigma of [.008, .02, .04]) test(`a jittery tapper (σ ${sigma * 1000} ms): no oscillation at any dial`, () => {
  for(const dial of DIALS) for(const seed of [1, 2, 3]){
    const g = gauss(rng(seed * 7919 + Math.round(sigma * 1e4))), P0 = 60 / 90, jit = Array.from({ length: 700 }, g);
    const { tempo, idx } = run({ dial, bpm: 90, beats: 600, free: n => n * P0 + sigma * jit[n] });
    const q = Math.floor(tempo.length / 4), mid = tempo.slice(q, 2 * q), last = tempo.slice(3 * q);
    assert.ok(Math.abs(mean(tempo.slice(q)) - P0) < .02 * P0, `dial ${dial}: tempo drifted to ${TC.bpmOf(mean(last)).toFixed(1)}`);
    assert.ok(sd(last) <= 1.6 * sd(mid) + 1e-6, `dial ${dial}: tempo swings grew (${sd(mid)} → ${sd(last)})`);
    assert.ok(sd(tempo) <= 2 * Math.SQRT2 * sigma + 1e-9, `dial ${dial}: tempo SD ${sd(tempo)} > the tapper's own`);
    const steps = idx.slice(1).map((x, i) => x - idx[i]), kept = steps.filter(d => d === 1).length / steps.length;
    assert.ok(idx.length >= 590 && kept >= .99, `dial ${dial}: lost the beat (${idx.length} taps placed, ${(kept * 100).toFixed(1)}% one beat apart)`);
  }
});

// Not a requirement, a property to know when tuning: a tapper who chases the beat, always b early (or late) against
// what it hears, makes the tempo creep by about dial² · b / (1 + dial/2) every beat (the two-interval average slows it
// from dial² · b), at any dial above 0. Calibration takes the
// average offset out; what is left over after it is what creeps.
test('a tapper who chases the beat b early: the tempo creeps by about dial² · b / (1 + dial/2) a beat', () => {
  const b = .005;
  for(const dial of [.3, .6, 1]){
    const { tempo } = run({ dial, bpm: 90, beats: 60, onPulse: p => p.t - b });
    const per = (tempo[10] - tempo[50]) / 40, want = dial * dial * b / (1 + dial / 2);
    assert.ok(Math.abs(per - want) < .15 * want, `dial ${dial}: ${(per * 1000).toFixed(2)} ms a beat`);
  }
});

// A tapper who listens (corrects alpha of each error it hears, as people do) with hands that land a few ms apart
// (David's log, 2026-12-04: the right pinky 12 ms after the left). Following one interval at a time played the
// long-short alternation back and it grew near 1 (and broke above alpha .5); the two-interval average cancels it.
function listener({ dial, alpha, hands = .012, from = 115, to = from, ramp = 1, beats = 120 }){
  const c = TC.createClock({ period: 60 / from, at: 0, pinned: dial });
  let tn = 0, last = 0; const errs = [];
  for(let n = 1; n <= beats; n++){
    tn += 60 / (from + (to - from) * Math.min(1, n / ramp)) - alpha * last;
    const t = tn + (n % 2 ? -hands / 2 : hands / 2);
    TC.due(c, t + LOOKAHEAD);
    const r = TC.tap(c, t); assert.ok(!r.ignored, `tap ${n} ignored`);
    last = r.err; errs.push(r.err);
  }
  return { c, errs };
}
test('alternating hands a few ms apart: the swing stays the size of the gap, at every dial', () => {
  for(const alpha of [0, .3, .5, .7]) for(const dial of DIALS){
    const { errs } = listener({ dial, alpha });
    const worst = Math.max(...errs.slice(-40).map(Math.abs));
    assert.ok(worst < .045, `alpha ${alpha}, dial ${dial}: errors up to ${(worst * 1000).toFixed(0)} ms`);
  }
});
test('at 1 the music follows a change of tempo, sudden or gradual', () => {
  for(const ramp of [1, 10]) for(const alpha of [0, .5]){
    const { c } = listener({ dial: 1, alpha, from: 115, to: 150, ramp });
    assert.ok(Math.abs(TC.bpmOf(c.P) - 150) < .5, `ramp ${ramp}, alpha ${alpha}: ${TC.bpmOf(c.P).toFixed(1)} bpm`);
  }
});

// Taps per beat (David, 2026-12-04: his finger rolls were four taps a beat, and three in four read as doubles).
function runSub({ tpb, dial, bpm = 104, beats = 120, alpha = .3, gap = .012, jitter = .004, pattern = null, seed = 7 }){
  // a listener with an internal pulse (as listener() above): taps every subdivision of its own beat, corrects a
  // share alpha of its last error, hands alternate with the right a little late, plus a few ms of keyboard jitter
  const B = 60 / bpm, c = TC.createClock({ period: B, at: 0, pinned: dial, tpb }), g = gauss(rng(seed)), res = [];
  let tn = 0, last = 0;
  for(let n = 1; n <= beats * tpb; n++){
    tn += B / tpb - alpha * last;
    if(pattern && !pattern[n % tpb]) continue;
    const t = tn + (n % 2 ? gap : 0) + jitter * g();
    TC.due(c, t + LOOKAHEAD);
    const r = TC.tap(c, t); res.push(r); if(!r.ignored) last = r.err;
  }
  return { c, res };
}
for(const tpb of [2, 4]) test(`${tpb} taps a beat: every tap counts, none is a double, the tempo holds at any dial`, () => {
  for(const dial of [0, .5, 1]){
    const { c, res } = runSub({ tpb, dial });
    assert.equal(res.filter(r => r.ignored).length, 0, `dial ${dial}: no doubles`);
    const errs = res.slice(40).map(r => r.err);
    assert.ok(Math.max(...errs.map(Math.abs)) < .045, `dial ${dial}: errors stay small (${Math.max(...errs.map(Math.abs)).toFixed(3)})`);
    assert.ok(Math.abs(TC.bpmOf(c.P, tpb) - 104) < 3, `dial ${dial}: ${TC.bpmOf(c.P, tpb).toFixed(1)} bpm`);
  }
});
test('4 taps a beat: steadiness is read over a beat, so even 16ths let the app turn the dial up', () => {
  const c = TC.createClock({ period: 60 / 104, at: 0, tpb: 4 });
  const { c: run } = (() => { let now = 0; const g = gauss(rng(3)), taps = [];
    while(now < 60){ now += DT; for(const p of TC.due(c, now + LOOKAHEAD)) taps.push(p.t + .004 * g()); taps.sort((a, b) => a - b);
      while(taps.length && taps[0] <= now) TC.tap(c, taps.shift()); TC.glide(c, DT); } return { c }; })();
  assert.ok(TC.steadiness(run.intervals) < TC.STEADY, `steadiness ${TC.steadiness(run.intervals).toFixed(4)}`);
  assert.ok(run.target > .5, `dial target ${run.target}`);
});
test('4 taps a beat with a rhythm (1, e, and): only a tap with a partner one beat before makes an interval', () => {
  const { c, res } = runSub({ tpb: 4, dial: .5, pattern: [1, 1, 1, 0] });
  assert.equal(res.filter(r => r.ignored).length, 0);
  assert.ok(Math.abs(TC.bpmOf(c.P, 4) - 104) < 3);
});
test('beats and "one" on the subdivided grid', () => {
  const c = TC.createClock({ period: .6, at: 0, tpb: 4 });
  assert.ok(Math.abs(c.P - .15) < 1e-12);
  assert.deepEqual([0, 1, 4, 8, 16, 20].map(i => TC.isBeat(c, i)), [true, false, true, true, true, true]);
  assert.deepEqual([4, 8, 16, 20, 21].map(i => TC.isOne(c, i)), [true, false, false, true, false]);
});
