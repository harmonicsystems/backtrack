// The vowel on the drone (Setup ▸ Drone ▸ Vowel, and the Desk's Vowel pad; 2026-12-16, David: "Vowel on its own would be
// helpful for understanding and practice"). The source-filter model made audible: the drone (the Wash or the Synth) is
// the source, three formant resonances are the mouth, and a vowel is where those resonances sit. Moving F1 and F2 moves
// which of the drone's harmonics ring, as a singer's tongue and jaw do.
//
//   in ─┬─ dry ─────────────────────────────────────────────── out      (vowel off: dry 1, wet 0)
//       ├─ bandpass F1 ─ a1 ─┐
//       ├─ bandpass F2 ─ a2 ─┼─ wet (loudness matched) ───────── out
//       ├─ bandpass F3 ─ a3 ─┤
//       └─ body ─────────────┘
//
// A parallel formant bank (as Klatt's parallel synthesizer): each resonance's level is what a cascade of the three would
// give at its peak (formants close together lift each other, so /u/'s F2 is strong and /i/'s is weak), and the second
// resonance is inverted so that the skirts between neighbours add, as in a cascade, instead of cancelling. `body` keeps
// a little of the dry sound under it. The wet level is set so that a source falling 6 dB an octave (a reed, a bowed
// string: the Synth's default) comes out as loud as it went in, for every vowel: a louder vowel would sound "better".
// No DOM, no settings: makeVowel(c) builds it on any context (live in audio.js, offline in render.js), vowelSpec(g)
// reads S or a take-shaped copy.

// [id, short name, IPA, key word, F1, F2, F3] — Hillenbrand, Getty, Clark & Wheeler (1995), the averages for adult men
// (American English). The Voice setting moves them (VOICES below); they're a starting point: the pad moves F1 and F2 anywhere.
export const VOWELS = [
  ['ee', 'ee', 'i', 'beet', 342, 2322, 3000],
  ['ih', 'ih', 'ɪ', 'bit', 427, 2034, 2684],
  ['ay', 'ay', 'e', 'bait', 476, 2089, 2691],
  ['eh', 'eh', 'ɛ', 'bet', 580, 1799, 2605],
  ['ae', 'a', 'æ', 'bat', 588, 1952, 2601],
  ['ah', 'ah', 'ɑ', 'father', 768, 1333, 2522],
  ['uh', 'uh', 'ʌ', 'but', 623, 1200, 2550],
  ['aw', 'aw', 'ɔ', 'bought', 652, 997, 2538],
  ['oh', 'oh', 'o', 'boat', 497, 910, 2459],
  ['uu', 'oo', 'ʊ', 'book', 469, 1122, 2434],
  ['oo', 'oo', 'u', 'boot', 378, 997, 2343],
];
export const vowelOf = id => VOWELS.find(v => v[0] === id) || null;
// The same vowels for adult women and for children (10–12 years), from the same study's tables: F1 F2 F3 by vowel id.
const WOMEN = { ee:[437, 2761, 3372], ih:[483, 2365, 3053], ay:[536, 2530, 3047], eh:[731, 2058, 2979], ae:[669, 2349, 2972], ah:[936, 1551, 2815],
  uh:[753, 1426, 2933], aw:[781, 1136, 2824], oh:[555, 1035, 2828], uu:[519, 1225, 2827], oo:[459, 1105, 2735] };
const CHILDREN = { ee:[452, 3081, 3702], ih:[511, 2552, 3403], ay:[564, 2656, 3323], eh:[749, 2267, 3310], ae:[717, 2501, 3289], ah:[1002, 1688, 2950],
  uh:[749, 1546, 3145], aw:[803, 1210, 2982], oh:[597, 1137, 2987], uu:[568, 1490, 3072], oo:[494, 1345, 2988] };
// Voices (2026-12-16, David: "Can we add options for different vocal ranges?"): [id, name, table, scale, the Root button's
// lowest note in Hz]. The study measured men, women and children, not singers' voice types, so within each the type is a
// scale on every formant (a longer vocal tract, lower resonances): bass ×0.94, tenor ×1.06 of the men's; alto ×0.96,
// soprano ×1.04 of the women's. Those factors are guesses in the direction voice research reports (basses' formants sit
// lower than tenors'), for the ear to settle. Baritone and Child are the tables as measured. The Root button plays in the
// octave from the last number up (bass G2…F♯3, as before).
export const VOICES = [
  ['bass', 'Bass', 'men', .94, 97.5], ['bari', 'Baritone', 'men', 1, 110], ['tenor', 'Tenor', 'men', 1.06, 130.8],
  ['alto', 'Alto', 'women', .96, 174.6], ['sop', 'Soprano', 'women', 1.04, 220], ['child', 'Child', 'children', 1, 261.6],
];
export const voiceOf = id => VOICES.find(v => v[0] === id) || VOICES[0];
// A vowel's F1 F2 F3 in a voice.
export function formants(v, voice){
  const [, , t, k] = voiceOf(voice), f = t === 'women' ? WOMEN[v[0]] : t === 'children' ? CHILDREN[v[0]] : v.slice(4, 7);
  return f.map(x => Math.round(x * k));
}
// The pad's space, as a vowel chart: front vowels (a high F2) on the left, back on the right; close (a low F1) at the top,
// open at the bottom. Both axes are logarithmic, and span the chosen voice's vowels with the same margins whatever the
// voice, so the chart keeps its shape and the numbers move (useVoice(), from state.js conform()). F1W/F2W hold every voice.
export let F1R = [270, 940], F2R = [790, 2700], VOICE = 'bass';
export const F1W = [200, 1300], F2W = [700, 3700];
const r5 = x => Math.round(x / 5) * 5;
export function useVoice(id){
  VOICE = voiceOf(id)[0];
  const f = VOWELS.map(v => formants(v, VOICE)), a = f.map(x => x[0]), b = f.map(x => x[1]);
  F1R = [r5(Math.min(...a) * .79), r5(Math.max(...a) * 1.224)]; F2R = [r5(Math.min(...b) * .868), r5(Math.max(...b) * 1.163)];
}
useVoice('bass');
const lg = Math.log;
export const padOf = (f1, f2) => [lg(F2R[1] / f2) / lg(F2R[1] / F2R[0]), lg(F1R[1] / f1) / lg(F1R[1] / F1R[0])];   // → [x from left, y from bottom], 0…1
export const fromPad = (x, y) => [F1R[1] * Math.pow(F1R[0] / F1R[1], y), F2R[1] * Math.pow(F2R[0] / F2R[1], x)];  // → [F1, F2]
const BW = [90, 110, 170], BODY = .12, TAU = .05;

// S (or a take) → the formants to play, or null (off, or outside Groove: the menu lives in Groove's Drone panel).
// S.vowel: '0' off, a vowel's id, or 'x' (a place on the pad: S.vf = 'F1.F2' in Hz).
export function vowelSpec(g){
  if(!g || g.mode !== 'groove' || !g.vowel || g.vowel === '0') return null;
  let f1, f2, f3;
  const v = vowelOf(g.vowel);
  if(v) [f1, f2, f3] = formants(v, g.voice);
  else { const m = /^(\d{3,4})\.(\d{3,4})$/.exec(g.vf || ''); if(!m) return null; [f1, f2] = [+m[1], +m[2]]; f3 = f3Of(f1, f2, g.voice); }
  return { f: [f1, f2, f3], name: v ? v[0] : '' };
}
// F3 for a place between the vowels: the voice's own, weighted by closeness on the chart.
export function f3Of(f1, f2, voice = VOICE){
  const [x, y] = padOf(f1, f2); let s = 0, w = 0;
  for(const v of VOWELS){ const F = formants(v, voice), [vx, vy] = padOf(F[0], F[1]), d = (vx - x) ** 2 + (vy - y) ** 2;
    if(d < 1e-6) return F[2]; s += F[2] / d; w += 1 / d; }
  return Math.round(s / w);
}
// The nearest named vowel to a place on the pad, and how far (in the pad's units).
export function nearest(x, y){
  let best = null, bd = 9;
  for(const v of VOWELS){ const F = formants(v, VOICE), [vx, vy] = padOf(F[0], F[1]), d = Math.hypot(vx - x, vy - y); if(d < bd){ bd = d; best = v; } }
  return { v: best, d: bd };
}

// Each resonance's level: the cascade's gain at its own peak (a unity-gain two-pole resonator per formant).
const res = (F, B, f) => F * F / Math.sqrt((F * F - f * f) ** 2 + (f * B) ** 2);
function levels(f){
  const a = f.map(fk => f.reduce((p, F, j) => p * res(F, BW[j], fk), 1));
  const top = Math.max(...a); return a.map(x => x / top);
}
// RBJ's constant-peak bandpass (Web Audio's 'bandpass'), as a complex gain at f.
function bpAt(F, Q, f, sr){
  const w0 = 2 * Math.PI * F / sr, al = Math.sin(w0) / (2 * Q), w = 2 * Math.PI * f / sr;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = al - al * c2, ni = al * s2;                                   // b0 + b2 e^-2jw, b0 = α, b2 = −α
  const dr = 1 + al - 2 * Math.cos(w0) * c1 + (1 - al) * c2, di = 2 * Math.cos(w0) * s1 - (1 - al) * s2;
  const m = dr * dr + di * di; return [(nr * dr + ni * di) / m, (ni * dr - nr * di) / m];
}
const SIGN = [1, -1, 1];
// The wet path's complex gain at f (before the loudness match).
function wetAt(f, a, hz, sr){
  let re = BODY, im = 0;
  for(let k = 0; k < 3; k++){ const [r, i] = bpAt(f[k], f[k] / BW[k], hz, sr); re += SIGN[k] * a[k] * r; im += SIGN[k] * a[k] * i; }
  return [re, im];
}
// The wet level that matches a −6 dB/octave source's loudness (harmonics of 97 Hz up to 8 kHz).
function makeup(f, a, sr){
  let pd = 0, pw = 0;
  for(let n = 1; n * 97 < 8000; n++){ const [r, i] = wetAt(f, a, n * 97, sr), s = 1 / (n * n); pd += s; pw += (r * r + i * i) * s; }
  return Math.min(8, Math.sqrt(pd / pw));
}
// The response in dB at each frequency (for a picture, and for checks): what the mouth does to the drone.
export function vowelResponse(spec, hzs, sr = 48000){
  const f = spec.f, a = levels(f), g = makeup(f, a, sr);
  return hzs.map(hz => { const [r, i] = wetAt(f, a, hz, sr); return 20 * Math.log10(Math.max(1e-6, g * Math.hypot(r, i))); });
}

// The filter on any context. set(spec, now) glides to a vowel (or to dry with null); a drag on the pad glides with it.
// live: also match the loudness to what's actually playing (match(), a few times a second). The fixed match above
// assumes a full series of harmonics; the drone's real spectrum is a few strong ones (the Shruti box is 2·3·4), so a
// formant landing on one made the vowel up to 6 dB louder than the dry drone (measured on the Reed Shruti box). Live,
// `trim` follows the ratio of what goes in to what comes out, so a vowel is as loud as the drone without it, whatever the
// drone; a move on the pad is still heard as it is, and settles over about a second. A file keeps the fixed match.
export function makeVowel(c, live){
  const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), body = c.createGain(), trim = c.createGain();
  input.connect(dry).connect(out); wet.connect(trim).connect(out); input.connect(body).connect(wet); body.gain.value = BODY;
  let aIn = null, aOut = null, bIn, bOut, on = false, t = 1;
  if(live){ aIn = c.createAnalyser(); aOut = c.createAnalyser(); aIn.fftSize = aOut.fftSize = 4096; input.connect(aIn); trim.connect(aOut);
    bIn = new Float32Array(4096); bOut = new Float32Array(4096); }
  const power = (a, b) => { a.getFloatTimeDomainData(b); let s = 0; for(let i = 0; i < b.length; i++) s += b[i] * b[i]; return s / b.length; };
  wet.gain.value = 0;
  const bp = [0, 1, 2].map(k => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass';
    f.frequency.value = [500, 1500, 2500][k]; f.Q.value = 5; g.gain.value = 0; input.connect(f).connect(g).connect(wet); return { f, g }; });
  const glide = (p, v, at, now) => { if(now){ p.cancelScheduledValues(0); p.value = v; } else { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, TAU); } };
  return {
    input, out,
    match(){
      if(!aIn || !on || c.state !== 'running') return;
      const pi = power(aIn, bIn), po = power(aOut, bOut);
      if(pi < 1e-7 || po < 1e-9) return;                                   // nothing playing: leave it
      t = Math.max(.35, Math.min(2.8, t * Math.pow(pi / po, .25)));       // half the way there (in dB) each read
      trim.gain.setTargetAtTime(t, c.currentTime, .3);
    },
    set(spec, now){
      const at = c.currentTime; on = !!spec;
      if(!spec){ glide(dry.gain, 1, at, now); glide(wet.gain, 0, at, now); return; }
      const f = spec.f, a = levels(f), g = makeup(f, a, c.sampleRate);
      bp.forEach((b, k) => { glide(b.f.frequency, f[k], at, now); glide(b.f.Q, f[k] / BW[k], at, now); glide(b.g.gain, SIGN[k] * a[k], at, now); });
      glide(dry.gain, 0, at, now); glide(wet.gain, g, at, now);
    },
  };
}
