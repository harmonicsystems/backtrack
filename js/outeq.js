// The output EQ (Setup ▸ Effects ▸ Output EQ, and Save's link in every mode): five bands on everything the app plays,
// click and reference tones included, one curve per speaker (Phone · Headphones · Car), kept on this phone in
// `backtrack-outeq`, never in a link. A page can't tell which speaker is on (iOS names no output), so you pick it.
// master → pre (headroom) → five biquads → out → destination, with an analyser on `out`: the spectrum shows what
// leaves the app. Pure biquads at 0 dB are transparent, so Off is simply all five at 0. No DOM, no settings.
export const OBANDS = [['lowshelf', 80, 'Low'], ['peaking', 250, '250'], ['peaking', 1000, '1k'], ['peaking', 4000, '4k'], ['highshelf', 10000, 'High']];
export const OUTS = [['off', 'Off'], ['spk', 'Phone'], ['hp', 'Headphones'], ['car', 'Car']];
const KEY = 'backtrack-outeq', FLAT = () => [0, 0, 0, 0, 0];
const clamp = v => Math.max(-12, Math.min(12, Math.round(+v || 0)));

let st = null;
export function outEq(){
  if(st) return st;
  let s = {};
  try{ s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }catch(e){}
  const c = {};
  for(const [k] of OUTS.slice(1)) c[k] = Array.isArray(s.c && s.c[k]) ? OBANDS.map((_, i) => clamp(s.c[k][i])) : FLAT();
  return st = { out: OUTS.some(([k]) => k === s.out) ? s.out : 'off', c };
}
const save = () => { try{ localStorage.setItem(KEY, JSON.stringify(st)); }catch(e){} };
export const outCurve = () => { const s = outEq(); return s.out === 'off' ? FLAT() : s.c[s.out]; };   // the bands sounding, dB
export function setOut(k){ outEq().out = k; save(); }
export function setBand(i, db){ const s = outEq(); if(s.out === 'off') return; s.c[s.out][i] = clamp(db); save(); }
export function flatten(){ const s = outEq(); if(s.out !== 'off'){ s.c[s.out] = FLAT(); save(); } }

// The curve's response at `freqs` (dB), summed over the bands; any BaseAudioContext's biquads compute it.
let rc = null, rf = null;
export function responseOf(db, freqs){
  if(!rc){ rc = new OfflineAudioContext(1, 1, 48000); rf = OBANDS.map(([t, f]) => band(rc, t, f)); }
  const tot = new Float32Array(freqs.length), mag = new Float32Array(freqs.length), ph = new Float32Array(freqs.length);
  db.forEach((g, i) => { rf[i].gain.value = g; rf[i].getFrequencyResponse(freqs, mag, ph); for(let k = 0; k < freqs.length; k++) tot[k] += 20 * Math.log10(mag[k] || 1e-6); });
  return tot;
}
const PEAKF = Float32Array.from({ length:96 }, (_, i) => 20 * Math.pow(1000, i / 95));
// Headroom: the whole curve comes down by its highest point, so a boost never pushes the mix past where it was
// (it can't clip what didn't clip flat); a cut leaves the level alone.
export const headroom = db => Math.max(0, ...responseOf(db, PEAKF));

function band(c, type, f){ const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if(type === 'peaking') b.Q.value = 1; return b; }

// Built with the context (audio.js ensureCtx), between the master bus and the speakers.
export function makeOutEq(c, from){
  const pre = c.createGain(), bands = OBANDS.map(([t, f]) => band(c, t, f)), out = c.createGain(), an = c.createAnalyser();
  an.fftSize = 8192; an.smoothingTimeConstant = .75; an.minDecibels = -110; an.maxDecibels = 0;
  from.connect(pre); bands.reduce((a, b) => (a.connect(b), b), pre); bands[4].connect(out); out.connect(c.destination); out.connect(an);
  const glide = (p, v, now) => { if(now){ p.value = v; return; } p.cancelScheduledValues(c.currentTime); p.setTargetAtTime(v, c.currentTime, .03); };
  function apply(now = false){
    const db = outCurve();
    db.forEach((g, i) => glide(bands[i].gain, g, now));
    glide(pre.gain, Math.pow(10, -headroom(db) / 20), now);
  }
  apply(true);
  return { apply, analyser: an };
}
