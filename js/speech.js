// A small speaking voice for the vowel lab (vowel-lab.html): a source and a filter, as in a throat. The source is a buzz
// whose harmonics fall 6 dB an octave (the vocal folds' 12, less the 6 the lips give back); the filter is five resonances
// in a row (a cascade, as in Klatt's synthesizer), so each vowel's formants also set how loud the ones above them are.
// The app's own vowel filter (vowel.js makeVowel) is a parallel one, made for a drone that is already sounding.
// No DOM, no settings: makeSpeaker(c, out, who) runs on any context.

// [who, vowel.js's table, name, the pitch in Hz, how much shorter the throat is than a man's (the 4th and 5th resonances)]
export const WHO = { m:['men', 'Man', 118, 1], w:['women', 'Woman', 205, 1.16], c:['children', 'Child', 270, 1.3] };
const BW = [70, 95, 140, 220, 280];
const NH = 60;                                                              // harmonics in the source
export const five = (F, who) => { const k = WHO[who][3], f4 = Math.max(3500 * k, F[2] + 450); return [...F, f4, Math.max(4500 * k, f4 + 700)]; };
const res = (F, B, f) => F * F / Math.sqrt((F * F - f * f) ** 2 + (f * B) ** 2);
// What the mouth does to each frequency (a gain; 1 = untouched).
export const mouth = (F, who, f) => five(F, who).reduce((g, x, i) => g * res(x, BW[i], f), 1);
// The ear's weighting (the A curve, 1 at 1 kHz), so an "oo" and an "ah" come out about as loud as each other.
const ear = f => { const q = f * f; return 1.2589 * 12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); };
export function levelOf(F, who, f0 = WHO[who][2]){
  let loud = 0, raw = 0;
  for(let k = 1; k <= NH; k++){ const a = mouth(F, who, k * f0) / k; raw += a * a / 2; loud += (a * ear(k * f0)) ** 2 / 2; }
  return Math.min(.1 / Math.sqrt(loud), .17 / Math.sqrt(raw));
}
export function makeSpeaker(c, out, who){
  const f0 = WHO[who][2], o = c.createOscillator(), re = new Float32Array(NH + 1), im = new Float32Array(NH + 1);
  for(let k = 1; k <= NH; k++) im[k] = 1 / k;
  o.setPeriodicWave(c.createPeriodicWave(re, im, { disableNormalization:true })); o.frequency.value = f0;
  const fl = BW.map(() => { const b = c.createBiquadFilter(); b.type = 'lowpass'; return b; }), lev = c.createGain(), env = c.createGain();
  env.gain.value = 0; [o, ...fl, lev, env, out].reduce((a, b) => (a.connect(b), b));
  o.start();
  const put = (p, v, at, tau) => tau ? p.setTargetAtTime(v, at, tau) : p.setValueAtTime(v, at);
  return {
    // the mouth goes to F1 F2 F3 at `at` (tau 0: at once; else a glide)
    to(F, at, tau = 0){ five(F, who).forEach((x, i) => { put(fl[i].frequency, x, at, tau); put(fl[i].Q, 20 * Math.log10(x / BW[i]), at, tau); }); put(lev.gain, levelOf(F, who), at, tau); },
    on(at){ env.gain.setTargetAtTime(1, at, .018); },
    off(at){ env.gain.setTargetAtTime(0, at, .035); },
    // a spoken fall in pitch over one vowel (a held one stays level)
    fall(at, d){ o.frequency.setValueAtTime(f0 * 1.05, at); o.frequency.linearRampToValueAtTime(f0 * .9, at + d); },
    end(at){ try{ o.stop(at); }catch(e){} o.onended = () => env.disconnect(); },
  };
}
// Vowels one after another: list = [[F1 F2 F3], …] → { marks: when each starts (s from t), dur }.
export const SAY = .52, GAP = .13;
export function speak(c, out, who, list, t){
  const v = makeSpeaker(c, out, who), marks = [];
  list.forEach((F, i) => { const at = t + i * (SAY + GAP); marks.push(i * (SAY + GAP)); v.to(F, Math.max(c.currentTime, at - .04)); v.fall(at, SAY); v.on(at); v.off(at + SAY - .07); });
  const dur = list.length * (SAY + GAP); v.end(t + dur + .3); return { marks, dur };
}
