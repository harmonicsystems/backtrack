// A small speaking voice for the vowel lab (vowel-lab.html): a source and a filter, as in a throat. The source is a buzz
// whose harmonics fall 6 dB an octave (the vocal folds' 12, less the 6 the lips give back); the filter is five resonances
// in a row (a cascade, as in Klatt's synthesizer), so each vowel's formants also set how loud the ones above them are.
// The app's own vowel filter (vowel.js makeVowel) is a parallel one, made for a drone that is already sounding.
// A consonant (js/consonant.js) is the same mouth coming from somewhere else: the voice is held back, the resonances wait at
// its starting place and slide to the vowel at the release, with a burst, a hiss or a breath where it has one.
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
// Two seconds of the same white noise every time (rms .577), for breath and hiss.
const noises = new Map();
function noiseOf(c){
  if(noises.has(c.sampleRate)) return noises.get(c.sampleRate);
  const b = new AudioBuffer({ length:2 * c.sampleRate, sampleRate:c.sampleRate }), d = b.getChannelData(0); let s = 1;
  for(let i = 0; i < d.length; i++){ s = Math.imul(s, 48271) % 2147483647; s += s < 0 ? 2147483647 : 0; d[i] = 2 * s / 2147483647 - 1; }
  noises.set(c.sampleRate, b); return b;
}
const BREATH = .7;                                                          // breath through the mouth's shape, next to the buzz
export function makeSpeaker(c, out, who){
  const f0 = WHO[who][2], k = WHO[who][3], o = c.createOscillator(), re = new Float32Array(NH + 1), im = new Float32Array(NH + 1);
  for(let n = 1; n <= NH; n++) im[n] = 1 / n;
  o.setPeriodicWave(c.createPeriodicWave(re, im, { disableNormalization:true })); o.frequency.value = f0;
  const fl = BW.map(() => { const b = c.createBiquadFilter(); b.type = 'lowpass'; return b; }), buzz = c.createGain(), lev = c.createGain(), env = c.createGain();
  env.gain.value = 0; [o, buzz, ...fl, lev, env, out].reduce((a, b) => (a.connect(b), b));
  o.start();
  let air = null, breath = null;                                            // made by the first consonant
  const airOn = at => { if(air) return; air = c.createBufferSource(); air.buffer = noiseOf(c); air.loop = true; breath = c.createGain(); breath.gain.value = 0; air.connect(breath).connect(fl[0]); air.start(at); };
  const put = (p, v, at, tau) => tau ? p.setTargetAtTime(v, at, tau) : p.setValueAtTime(v, at);
  const me = {
    // the mouth goes to F1 F2 F3 at `at` (tau 0: at once; else a glide)
    to(F, at, tau = 0){ five(F, who).forEach((x, i) => { put(fl[i].frequency, x, at, tau); put(fl[i].Q, 20 * Math.log10(x / BW[i]), at, tau); }); put(lev.gain, levelOf(F, who), at, tau); },
    on(at){ env.gain.setTargetAtTime(1, at, .018); },
    off(at){ env.gain.setTargetAtTime(0, at, .035); },
    // a spoken fall in pitch over one vowel (a held one stays level)
    fall(at, d){ o.frequency.setValueAtTime(f0 * 1.05, at); o.frequency.linearRampToValueAtTime(f0 * .9, at + d); },
    // a consonant q let go at `at`, from → F; glide: seconds to arrive (longer in slow motion)
    slide(q, from, F, at, glide = q.glide){
      const t0 = at - q.pre, late = q.late || 0; airOn(t0);
      me.to(from, t0 - .02); buzz.gain.setValueAtTime(q.voice, t0 - .02); env.gain.setTargetAtTime(1, t0, .012);
      if(glide) me.to(F, at, glide / 3); buzz.gain.setTargetAtTime(1, at + late, late ? .008 : .005);
      if(late){ breath.gain.setTargetAtTime(BREATH, at, .006); breath.gain.setTargetAtTime(0, at + late, .012); }
      if(q.hiss){ const [f, Q, rms, a, z] = q.hiss, b = c.createBiquadFilter(), g = c.createGain(), fc = Math.min(f * Math.sqrt(k), c.sampleRate * .42); b.type = 'bandpass'; b.frequency.value = fc; b.Q.value = Q; g.gain.value = 0;
        const lvl = rms / (.577 * Math.sqrt(Math.min(1, fc / Q * Math.PI / c.sampleRate))), slow = z - a > .05; air.connect(b).connect(g).connect(out);   // rms: what's left of the noise in the band
        g.gain.setTargetAtTime(lvl, at + a, slow ? .02 : .0015); g.gain.setTargetAtTime(0, at + z, slow ? .01 : .004); }
    },
    end(at){ try{ o.stop(at); air?.stop(at); }catch(e){} o.onended = () => env.disconnect(); },
  };
  return me;
}
// Sounds one after another: list = [[F1 F2 F3] or { F, from, q } (a consonant q coming from `from`), …], slow = how many times
// longer the slide takes → { marks: when each starts (s from t), lets: when its consonant lets go, dur }.
export const SAY = .52, GAP = .13;
export function speak(c, out, who, list, t, slow = 1){
  const v = makeSpeaker(c, out, who), marks = [], lets = []; let at = 0;
  for(const x of list){
    const q = x.q, F = q ? x.F : x, glide = q ? q.glide * slow : 0, say = SAY + (q ? q.late || 0 : 0) + (slow > 1 ? glide : 0); marks.push(at); at += q ? q.pre : 0; lets.push(at);
    if(q) v.slide(q, x.from, F, t + at, glide); else { v.to(F, Math.max(c.currentTime, t + at - .04)); v.on(t + at); }
    v.fall(t + at, say); v.off(t + at + say - .07); at += say + GAP + (q ? .08 : 0);
  }
  v.end(t + at + .3); return { marks, lets, dur:at };
}
