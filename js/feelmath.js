// The voice study's maths (?feel): pure. No DOM, no Web Audio, no settings, so the tests (tools/test-feel.mjs) run it
// in Node exactly as the page does. feel.js is the screen around it.
//
// One trial: a plain drone on the target's pitch class, then a timed hold of one vowel on the target. The mic is read
// through its own analyser (fftSize 8192, smoothing 0) a few dozen times a second; each read is one FRAME here: the
// time-domain samples and the analyser's dB spectrum. frame() judges it, accum() averages the voiced ones. Nothing
// is recorded: only the numbers below leave a trial.
import { mpm } from './pitch.js';

// ---- the numbers to check against real takes (starting guesses, 2026-12-18) ----
export const CLARITY = .8;          // mpm's NSDF peak a frame needs to count as voiced (a sung vowel reads ~.9+, noise ≤ .35)
export const GATE_DB = 10;          // …and its RMS this far above the room just before (the room includes the drone's leak)
export const NEAR = 600;            // …and its pitch within this many cents of the target (beyond it: an octave slip or a stray sound)
export const PITCH_SAMPLES = 4096;  // the newest samples of a read that go to mpm (85 ms at 48 kHz: reaches ~25 Hz, plenty for a bass)
export const HARMONICS = 20;
export const SPECTRUM_HZ = 5000;    // the averaged spectrum is kept up to here
export const RATINGS = [['vibration', 'Vibration'], ['effort', 'Effort'], ['good', 'Feels good']];
export const MODES = [['transparency', 'Transparency', 'KeyT'], ['off', 'Off', 'KeyO'], ['nc', 'Noise Cancellation', 'KeyN']];
// The five vowels: [id, as written for singing, IPA, key word]
export const VOWELS = [['u', 'oo', 'u', 'boot'], ['o', 'oh', 'o', 'boat'], ['a', 'ah', 'ɑ', 'father'], ['e', 'ay', 'e', 'bait'], ['i', 'ee', 'i', 'beet']];
export const DEFAULT_PITCHES = 'A2 C3 D3 E3 G3';
export const DEFAULT_LENGTH = 30;

// ---- notes ----
const LETTER = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const KEY_IDS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];   // state.js's key ids, by pitch class
export const noteName = midi => NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
export const keyOfMidi = midi => KEY_IDS[((midi % 12) + 12) % 12];
// "A2 C3 D♭3 F#3" → MIDI numbers (C4 = 60). Every note needs its octave; anything unreadable is skipped. Duplicates go.
export function parsePitches(text){
  const out = [];
  for(const w of String(text || '').split(/[\s,]+/)){
    const m = /^([A-Ga-g])(#|♯|b|♭|)(-?\d)$/.exec(w); if(!m) continue;
    const n = LETTER[m[1].toUpperCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0) + 12 * (+m[3] + 1);
    if(n >= 24 && n <= 96 && !out.includes(n)) out.push(n);
  }
  return out;
}
export const hzOf = (midi, a4 = 440) => a4 * Math.pow(2, (midi - 69) / 12);
export const centsOff = (f, midi, a4 = 440) => 1200 * Math.log2(f / hzOf(midi, a4));

// ---- the block: every pitch × vowel pair once in shuffled order, as many times as fit, then the rest of the block
//      from a fresh shuffle (the repeats). The same pair never comes twice in a row. Seeded, so a block can be rebuilt. ----
export function rng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(a, r){ for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const samePair = (a, b) => !!a && !!b && a.midi === b.midi && a.vowel === b.vowel;
export function makeBlock(pitches, vowels, length, seed){
  const r = rng(seed), pairs = [];
  for(const midi of pitches) for(const vowel of vowels) pairs.push({ midi, vowel });
  if(!pairs.length || length < 1) return [];
  const out = [];
  while(out.length < length){
    const deck = shuffle(pairs.slice(), r);
    // a deck whose first pair is the last one dealt: swap it with another (a single-pair design can't help it)
    if(deck.length > 1 && samePair(deck[0], out[out.length - 1])){ const j = 1 + Math.floor(r() * (deck.length - 1)); [deck[0], deck[j]] = [deck[j], deck[0]]; }
    for(const p of deck){ if(out.length >= length) break; out.push({ ...p, rep: out.length >= pairs.length }); }
  }
  return out;
}
// A discarded take goes back in the queue (the trials still to come): at the latest place where it isn't beside its
// twin, and never first (it would follow the take just thrown away); nowhere apart, the end.
export function requeue(queue, pair){
  const q = queue.slice();
  let at = q.length;
  while(at >= 1 && (samePair(q[at - 1], pair) || samePair(q[at], pair))) at--;
  if(at < 1) at = q.length;
  q.splice(at, 0, { ...pair, retake: true });
  return q;
}

// ---- levels ----
export const dbOf = p => p > 0 ? 10 * Math.log10(p) : -Infinity;            // power → dB
export const powOf = db => Math.pow(10, db / 10);                            // dB → power
export function rmsDb(x){ let s = 0; for(let i = 0; i < x.length; i++) s += x[i] * x[i]; return dbOf(s / (x.length || 1)); }   // dBFS: a full-scale square is 0, a full-scale sine −3
// The mean of levels in dB, as the mean of their powers (how an average level is heard and measured).
export function meanDb(list){ const v = list.filter(Number.isFinite); return v.length ? dbOf(v.reduce((a, d) => a + powOf(d), 0) / v.length) : null; }

// One harmonic's level from a dB spectrum: the power of the bins within a quarter of f0 of k·f0 (at least the
// nearest bin either side), so a little vibrato or leakage stays in. null above the spectrum.
export function harmonicDb(spec, binHz, f0, k){
  const f = k * f0, half = Math.max(binHz * 1.5, f0 / 4), a = Math.max(0, Math.round((f - half) / binHz)), b = Math.min(spec.length - 1, Math.round((f + half) / binHz));
  if(a > spec.length - 1 || f > (spec.length - 1) * binHz) return null;
  let s = 0; for(let i = a; i <= b; i++) if(Number.isFinite(spec[i])) s += powOf(spec[i]);
  return dbOf(s);
}

// ---- one frame: { db, voiced, f0, clarity, cents, harm } ----
// x: the newest time-domain samples (any length ≥ PITCH_SAMPLES); spec: the analyser's dB per bin (bin i at i·sr/fftSize);
// roomDb: the room just before the hold (null: no gate on level). The detector gets no drone guard: the voice sings the
// drone's own pitch class here, which the tracker's drone guard exists to ignore; the room gate keeps the drone's leak out instead.
export function frame(x, sr, spec, fftSize, { midi, a4 = 440, roomDb = null } = {}){
  const db = rmsDb(x), out = { db, voiced: false, f0: null, clarity: 0, cents: null, harm: null };
  if(roomDb != null && !(db >= roomDb + GATE_DB)) return out;
  const target = hzOf(midi, a4), seg = x.length > PITCH_SAMPLES ? x.subarray(x.length - PITCH_SAMPLES) : x;
  const p = mpm(seg, sr, { fmin: Math.max(25, target / 2.5), fmax: Math.min(sr / 4, target * 2.5) });
  if(!p) return out;
  out.f0 = p.freq; out.clarity = p.clarity; out.cents = centsOff(p.freq, midi, a4);
  if(p.clarity < CLARITY || Math.abs(out.cents) > NEAR) return out;
  out.voiced = true;
  if(spec){ const binHz = sr / fftSize; out.harm = []; for(let k = 1; k <= HARMONICS; k++) out.harm.push(harmonicDb(spec, binHz, p.freq, k)); }
  return out;
}

// ---- a hold: frames in, the trial's numbers out ----
export function accum(){
  const A = { n: 0, voiced: 0, cents: [], f0: [], db: [], harmP: new Array(HARMONICS).fill(0), harmN: new Array(HARMONICS).fill(0), specP: null, specN: 0 };
  return {
    add(f, spec, keepBins){
      A.n++;
      if(!f.voiced) return;
      A.voiced++; A.cents.push(f.cents); A.f0.push(f.f0); A.db.push(f.db);
      if(f.harm) f.harm.forEach((d, i) => { if(d != null && Number.isFinite(d)){ A.harmP[i] += powOf(d); A.harmN[i]++; } });
      if(spec){ const n = Math.min(keepBins, spec.length); if(!A.specP) A.specP = new Float64Array(n);
        for(let i = 0; i < n; i++) if(Number.isFinite(spec[i])) A.specP[i] += powOf(spec[i]); A.specN++; }
    },
    result(){
      const m = A.cents.length ? A.cents.reduce((a, b) => a + b, 0) / A.cents.length : null;
      const sd = A.cents.length > 1 ? Math.sqrt(A.cents.reduce((a, c) => a + (c - m) ** 2, 0) / (A.cents.length - 1)) : null;
      return {
        frames: A.n, voicedFrames: A.voiced, voiced: A.n ? A.voiced / A.n : 0,
        cents: m, spread: sd, f0: A.f0.length ? A.f0.reduce((a, b) => a + b, 0) / A.f0.length : null,
        levelDb: meanDb(A.db),
        harmonics: A.harmP.map((p, i) => A.harmN[i] ? dbOf(p / A.harmN[i]) : null),
        spectrum: A.specP ? Array.from(A.specP, p => dbOf(p / A.specN)) : null,
      };
    },
  };
}
// The room just before the hold: the reads' levels averaged as power.
export const roomOf = dbs => meanDb(dbs);
// Bins kept for the spectrum: 0 … SPECTRUM_HZ.
export const keepBins = (sr, fftSize) => Math.floor(SPECTRUM_HZ / (sr / fftSize)) + 1;

// Rounding for the log (a number to 1 decimal, or null for −∞ / nothing): keeps a 30-trial block small.
export const r1 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
export const r3 = v => v == null || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000;
