// Tap Clock's clock math (?tap): pure. No DOM, no Web Audio, no settings, so the tests (tools/test-tapclock.mjs) run
// it in Node exactly as the page does.
//
// The frame: every time here is in seconds on the audio clock AS SCHEDULED, and a tap arrives already mapped into it
// (tap.js: the key's own timeStamp → the audio clock → minus the output latency → minus the calibration). So a tap
// exactly on the beat you hear has the same time as that beat's scheduled time, whatever the speakers' delay.
//
// The clock is a grid of pulses (one pulse = one tap; TAPS_PER_BEAT of them make a beat): pulse n sounds at
// anchor.t + (n − anchor.i)·P. Pulses already handed to the scheduler (`done`) are fixed. Each tap belongs to the
// nearest pulse; it moves the anchor toward itself and the period toward its last two intervals' average, each by the dial (`dial`, the
// responsiveness, 0…1). Nothing a tap does is ever an error: a double hit is ignored, a skipped beat changes nothing.

// ---- The numbers to tune by feel (David's starting guesses, 2026-12-03) ----
export const TAPS_PER_BEAT = 1;       // taps in one beat (1: every tap is a beat)
export const BEATS_PER_BAR = 4;       // the accent's spacing (for orientation only; the clock has no bars)
export const START_TAPS = 4;          // taps that set the starting tempo (as Setup's Tap tempo: the median interval)
export const START_GAP = 2;           // s: a longer pause while starting begins the count again
export const WINDOW = 16;             // steadiness = SD / mean of the last WINDOW one-beat intervals
export const MIN_INTERVALS = 8;       // fewer than this and there is no steadiness yet (the dial holds)
export const CHECK_EVERY = 8;         // taps between the app's turns of the dial
export const STEADY = 0.05;           // steadiness at or below this: more responsive …
export const RAISE = 0.05;            //   … by this much
export const UNSTEADY = 0.08;         // at or above this: less responsive …
export const LOWER = 0.10;            //   … by this much (support comes back faster than it fades)
export const GLIDE = 0.10;            // dial units a second: the dial glides to its new value, never jumps
export const DOUBLE = 0.35;           // a tap within this fraction of a pulse after the last one is a double hit
export const OUTLIER = 0.30;          // an interval further than this from the pulse is left out of tempo and steadiness
export const MIN_BPM = 40, MAX_BPM = 240;
export const CAL_LEAD = 4;            // calibration: clicks to settle in on, not counted …
export const CAL_BEATS = 16;          //   … then the clicks whose taps are averaged
export const CAL_MIN = 8;             //   fewer usable taps and the old calibration stays
export const CAL_NEAR = 0.4;          //   a tap further than this fraction of a pulse from its click isn't used

const clampP = P => Math.min(60 / (MIN_BPM * TAPS_PER_BEAT), Math.max(60 / (MAX_BPM * TAPS_PER_BEAT), P));
export const bpmOf = P => 60 / (P * TAPS_PER_BEAT);

// The starting pulse from the start taps (times in seconds, any frame): the median interval, as Tap tempo does.
export function startPeriod(times){
  const iv = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  return iv.length ? clampP(iv[Math.min(iv.length - 1, Math.floor(iv.length / 2))]) : 0;
}

// at: when the last start tap was (it is pulse 0, which has "sounded": the next one sounds a period later).
// seed: the start taps' intervals, so steadiness can count them.
export function createClock({ period, at, dial = 0, pinned = null, seed = [] }){
  const P = clampP(period);
  return { P, P0: P, anchor: { i: 0, t: at }, done: 0, past: [{ i: 0, t: at }], dial: pinned ?? dial, target: pinned ?? dial,
    pinned, last: { i: 0, t: at }, intervals: seed.filter(x => Math.abs(x / P - 1) <= OUTLIER).slice(-WINDOW), taps: 0, since: 0 };
}

export const pulseTime = (c, n) => c.anchor.t + (n - c.anchor.i) * c.P;

// The scheduler's question: which pulses fall before `horizon`? They become fixed (returned in order).
export function due(c, horizon){
  const out = [];
  while(pulseTime(c, c.done + 1) <= horizon){
    const p = { i: ++c.done, t: pulseTime(c, c.done) };
    c.past.push(p); if(c.past.length > 4) c.past.shift();
    out.push(p);
  }
  return out;
}

// SD / mean of the last WINDOW intervals (null until there are MIN_INTERVALS of them).
export function steadiness(iv){
  const a = iv.slice(-WINDOW); if(a.length < MIN_INTERVALS) return null;
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length) / m;
}

// The dial's next value from a steadiness (pinned: wherever it was pinned).
export function nextTarget(target, s){
  if(s == null) return target;
  if(s <= STEADY) return Math.min(1, +(target + RAISE).toFixed(4));
  if(s >= UNSTEADY) return Math.max(0, +(target - LOWER).toFixed(4));
  return target;
}

export function glide(c, dt){
  const to = c.pinned ?? c.target, d = to - c.dial, step = GLIDE * dt;
  c.dial = Math.abs(d) <= step ? to : c.dial + Math.sign(d) * step;
}
export function pin(c, v){ c.pinned = v == null ? null : Math.max(0, Math.min(1, v)); if(c.pinned == null) c.target = c.dial; }

// A tap at time t. Returns what it was: { ignored:'double' } or { i, err, iv, check? }.
export function tap(c, t){
  if(c.last && t - c.last.t < DOUBLE * c.P) return { ignored: 'double' };
  let k = null;
  for(const p of [...c.past, { i: c.done + 1, t: pulseTime(c, c.done + 1) }])
    if(!k || Math.abs(t - p.t) < Math.abs(t - k.t)) k = p;
  if(c.last && k.i <= c.last.i) return { ignored: 'double' };     // that beat has its tap already
  const r = c.dial, err = t - k.t;
  let iv = null;
  if(c.last && k.i - c.last.i === 1){                              // a skipped beat in between: no interval at all
    const I = t - c.last.t;
    if(Math.abs(I / c.P - 1) <= OUTLIER){ iv = I; c.intervals.push(I); if(c.intervals.length > WINDOW) c.intervals.shift(); }
  }
  // Tempo toward my last two intervals' average (David, 2026-12-04): alternating hands that land a few ms apart
  // make the intervals alternate long/short; one interval at a time played that back and the swing grew near 1.
  const I2 = iv != null && c.intervals.length >= 2 ? (c.intervals.at(-1) + c.intervals.at(-2)) / 2 : iv;
  const P = iv == null ? c.P : clampP(c.P + r * (I2 - c.P));      // tempo toward my intervals …
  c.anchor = { i: k.i, t: k.t + r * err };                         // … and the beat toward my tap, both by the dial
  c.P = P;
  c.last = { i: k.i, t };
  c.taps++;
  const out = { i: k.i, err, iv };
  if(++c.since >= CHECK_EVERY){
    c.since = 0;
    const s = steadiness(c.intervals);
    if(c.pinned == null) c.target = nextTarget(c.target, s);
    out.check = { tap: c.taps, dial: c.dial, target: c.pinned ?? c.target, steadiness: s, bpm: bpmOf(c.P) };
  }
  return out;
}

// Calibration: offsets (tap − click, s) of the counted clicks; the mean of the usable ones, or null.
export function calibrate(offsets, P){
  const ok = offsets.filter(o => Math.abs(o) <= CAL_NEAR * P);
  return ok.length >= CAL_MIN ? ok.reduce((s, x) => s + x, 0) / ok.length : null;
}

// From a key's timestamp to the frame above: perfMs (the event's timeStamp, performance.now()'s clock) on the audio
// clock (k = audio time − performance time, s), back by what the speakers delay (lat, s) and the calibration (cal, s).
export const heardTime = (perfMs, k, lat, cal) => perfMs / 1000 + k - lat - cal;
