// Formants from one frame of a voice, for the formant lab (formant-lab.html). Pure: no DOM, no Web Audio, no settings.
// LPC by autocorrelation on a ~12 kHz copy (Levinson, order 12), roots by Durand–Kerner, the resonances 150–5500 Hz
// narrower than 500 Hz. Measured on synthetic voices (2026-12-21, thread "Scope formant tracking for Sing"): F1 and F2
// within 10 % nearly always up to about G4, worse above (too few harmonics to show the mouth), 0.07 ms a frame.
// The sample rate matters: iOS and desktop pages run at 44.1 or 48 kHz, and a wrong one moves every formant ~9 %.

const TAPS = new Map();                                             // a windowed-sinc lowpass at 5 kHz per sample rate
function taps(sr){
  if(TAPS.has(sr)) return TAPS.get(sr);
  const n = 63, c = 5000 / sr, h = new Float64Array(n); let s = 0;
  for(let i = 0; i < n; i++){ const m = i - (n - 1) / 2, w = .54 - .46 * Math.cos(2 * Math.PI * i / (n - 1)); h[i] = (m ? Math.sin(2 * Math.PI * c * m) / (Math.PI * m) : 2 * c) * w; s += h[i]; }
  for(let i = 0; i < n; i++) h[i] /= s;
  TAPS.set(sr, h); return h;
}
// x (any rate) → y at sr/q, q = the whole factor nearest 12 kHz.
export function decimate(x, sr){
  const q = Math.max(1, Math.round(sr / 12000)), h = taps(sr), n = Math.max(0, Math.floor((x.length - h.length) / q) + 1), y = new Float64Array(n);
  for(let j = 0; j < n; j++){ let s = 0; const o = j * q; for(let k = 0; k < h.length; k++) s += x[o + k] * h[k]; y[j] = s; }
  return { y, fs: sr / q };
}
export function lpc(x, p, fs){
  const n = x.length, w = new Float64Array(n), pe = Math.exp(-2 * Math.PI * 50 / fs); let prev = 0;
  for(let i = 0; i < n; i++){ const v = x[i] - pe * prev; prev = x[i]; w[i] = v * (.54 - .46 * Math.cos(2 * Math.PI * i / (n - 1))); }
  const r = new Float64Array(p + 1); for(let k = 0; k <= p; k++){ let s = 0; for(let i = k; i < n; i++) s += w[i] * w[i - k]; r[k] = s; }
  if(!(r[0] > 0)) return null;
  r[0] *= 1 + 1e-9; for(let k = 1; k <= p; k++) r[k] *= Math.exp(-.5 * (2 * Math.PI * 40 * k / fs) ** 2);   // a 40 Hz lag window
  const a = new Float64Array(p + 1); a[0] = 1; let e = r[0];
  for(let i = 1; i <= p; i++){ let acc = r[i]; for(let j = 1; j < i; j++) acc += a[j] * r[i - j]; const k = -acc / e;
    const t = a.slice(); for(let j = 1; j < i; j++) a[j] = t[j] + k * t[i - j]; a[i] = k; e *= 1 - k * k; }
  return a;
}
function roots(a){                                                  // z^p + a1 z^(p-1) + … + ap
  const p = a.length - 1, zr = new Float64Array(p), zi = new Float64Array(p);
  for(let i = 0; i < p; i++){ const th = 2 * Math.PI * i / p + .4; zr[i] = .9 * Math.cos(th); zi[i] = .9 * Math.sin(th); }
  for(let it = 0; it < 80; it++){ let moved = 0;
    for(let i = 0; i < p; i++){
      let pr = 1, pi = 0; for(let k = 1; k <= p; k++){ const nr = pr * zr[i] - pi * zi[i] + a[k], ni = pr * zi[i] + pi * zr[i]; pr = nr; pi = ni; }
      let dr = 1, di = 0; for(let j = 0; j < p; j++) if(j !== i){ const xr = zr[i] - zr[j], xi = zi[i] - zi[j], nr = dr * xr - di * xi, ni = dr * xi + di * xr; dr = nr; di = ni; }
      const den = dr * dr + di * di || 1e-30, qr = (pr * dr + pi * di) / den, qi = (pi * dr - pr * di) / den;
      zr[i] -= qr; zi[i] -= qi; moved = Math.max(moved, Math.abs(qr) + Math.abs(qi)); }
    if(moved < 1e-10) break; }
  return [zr, zi];
}
// The resonances of one frame, lowest first: [{ f, bw }] in Hz.
export function formantsOf(x, sr, p = 12){
  const { y, fs } = decimate(x, sr); if(y.length < 4 * p) return [];
  const a = lpc(y, p, fs); if(!a) return [];
  const [zr, zi] = roots(a), out = [];
  for(let i = 0; i < zr.length; i++){ if(zi[i] <= 0) continue;
    const f = Math.atan2(zi[i], zr[i]) * fs / (2 * Math.PI), bw = -Math.log(Math.hypot(zr[i], zi[i])) * fs / Math.PI;
    if(f > 150 && f < Math.min(5500, fs / 2 - 200) && bw > 0 && bw < 500) out.push({ f, bw }); }
  return out.sort((u, v) => u.f - v.f);
}
// How sure a reading can be at this pitch: the higher the note, the fewer harmonics there are to show the mouth.
export const certainty = f0 => f0 <= 400 ? 'sure' : f0 <= 530 ? 'fair' : 'rough';

// A formant against the voice's harmonics (David, 2026-12-21: "show when a fundamental and formant value are harmonized").
// The voice has energy only at k·f0; a formant lifts whichever falls inside its band. On = the band covers a harmonic
// (within half its bandwidth, at least 30 Hz, at most 30 % of the gap to the next harmonic): that harmonic rings.
const STEPS = ['', 'the fundamental', 'an octave', 'an octave and a 5th', '2 octaves', '2 octaves and a 3rd', '2 octaves and a 5th',
  '2 octaves and a ♭7th', '3 octaves', '3 octaves and a 2nd', '3 octaves and a 3rd', '3 octaves and a ♯4th', '3 octaves and a 5th',
  '3 octaves and a ♭6th', '3 octaves and a ♭7th', '3 octaves and a 7th', '4 octaves'];
const ORD = k => k + (k % 100 >= 11 && k % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] || 'th');
export function onHarmonic(F, f0, bw = 100){
  if(!(F > 0 && f0 > 0)) return null;
  const ratio = F / f0, k = Math.max(1, Math.round(ratio)), off = F - k * f0;
  const near = Math.abs(off) <= Math.min(Math.max(30, bw / 2), .3 * f0);
  const lo = Math.floor(ratio), hi = lo + 1;
  // A low voice's harmonics can sit closer together than a formant is wide: then the band covers two or more at once, and no one
  // harmonic is "the" one (the relationship means most for high voices, where f0 is wider than the band).
  const from = Math.max(1, Math.ceil((F - bw / 2) / f0)), to = Math.floor((F + bw / 2) / f0), many = to > from;
  return { ratio, k, off, on: near && !many, many, from, to, lo, hi, name: ORD(k), interval: STEPS[k] || '' };
}
export const ordinal = ORD;

// A sung vowel's place against a set of vowels (each [F1, F2] for the voice): the nearest by distance in Bark.
const bark = f => 26.81 * f / (1960 + f) - 0.53;
export function nearestVowel(f1, f2, list){
  let best = null, bd = Infinity;
  for(const v of list){ const d = Math.hypot(bark(v.f1) - bark(f1), bark(v.f2) - bark(f2)); if(d < bd){ bd = d; best = v; } }
  return best && { v: best, bark: bd };
}
// The median of numbers (a short window of frames, so one bad frame doesn't move the dot).
export function median(a){ if(!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
