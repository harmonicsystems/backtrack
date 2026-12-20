// A breath on the audio clock (Noise ▸ Pace ▸ Breath; the Breathe mode until v130, ported from Tide Breath): what the
// breath moves (the noise's level and brightness, and a drone riding with or against it), the cue tones and the hum
// are scheduled ahead as audio, like the drums. They stay exact with the screen locked, freeze with a lock-screen
// pause, and the same scheduler builds a file offline (noise.js renderNoise), so it sounds as it played.
import { FREQ } from './state.js';

const ease = t => .5 - .5 * Math.cos(Math.PI * t);

// Where you are `pos` seconds after the first inhale, for a pattern d (seconds in · hold · out · hold): cycle n,
// phase p (0 in · 1 hold · 2 out · 3 hold), seconds into and left in the phase, and h, the tide's height 0..1 (eased
// like the circle and the sound).
export function where(pos, d){
  const C = d.reduce((a, b) => a + b, 0), n = Math.floor(pos / C);
  let t = pos - n * C, p = 0;
  while(p < 3 && t >= d[p]){ t -= d[p]; p++; }                     // zero-length phases are skipped
  const f = d[p] ? Math.min(1, t / d[p]) : 1;
  return { n, p, into:t, left: Math.max(0, d[p] - t), f, h: [ease(f), 1, 1 - ease(f), 0][p], C, at: pos - n * C };   // at: seconds into this cycle
}

const cueRoot = (key, tune = 1) => { let f = FREQ[key] * tune; while(f < 300) f *= 2; return f; };
function cueTone(T, t, f, level, decay){
  const c = T.ctx, g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
  g.connect(T.cues);
  [[1, 1], [2, .25]].forEach(([m, a]) => { const o = c.createOscillator(), og = c.createGain();
    o.frequency.value = f * m; og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + decay + .05); });
}
function humVoice(T, s, e, key, tune = 1){                          // a soft drone for the length of an exhale
  const c = T.ctx, g = c.createGain(), f = FREQ[key] * tune;
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.25, s + Math.min(.6, (e - s) / 2));
  g.gain.setValueAtTime(.25, e); g.gain.linearRampToValueAtTime(0, e + .8); g.connect(T.hum);
  [[1, .5], [2, .18], [3, .06]].forEach(([m, a]) => { const o = c.createOscillator(), og = c.createGain();   // a few partials: it hums rather than beeps
    o.frequency.value = f * m; og.gain.value = a; o.connect(og).connect(g); o.start(s); o.stop(e + .85); });
}
// An eased move of every lane across [s, e], from tide height h0 to h1 (partial phases start mid-way).
// lanes: what the breath moves, each { amp, lp (AudioParams), at: h → { gain, freq } }: the noise's own level and
// brightness and, riding with or against it, the drone's (noise.js breathLanes).
function swellCurve(lanes, s, e, hOf){
  const n = 48, dur = e - s - .002;                                 // end a hair early: curves must not touch the next one
  for(const ln of lanes){
    if(dur < .01){ const L = ln.at(hOf(1)); ln.amp.setValueAtTime(L.gain, s); ln.lp.setValueAtTime(L.freq, s); continue; }
    const g = new Float32Array(n), fr = new Float32Array(n);
    for(let i = 0; i < n; i++){ const L = ln.at(hOf(i / (n - 1))); g[i] = L.gain; fr[i] = L.freq; }
    try{ ln.amp.setValueCurveAtTime(g, s, dur); ln.lp.setValueCurveAtTime(fr, s, dur); }catch(e){}
  }
}

// Put the breath on a clock between times a and b. T = { ctx, lanes, cues, hum (nodes) }; spec = { t0 (the first
// inhale), d, cue ('phase' | 'count' | 'off'), hum (true: a hum on each exhale), key, tune }. Works live and on an
// OfflineAudioContext.
export function scheduleBreath(T, spec, a, b){
  const d = spec.d, C = d.reduce((x, y) => x + y, 0), lanes = T.lanes;
  if(!(C > 0)) return;
  if(a < spec.t0) for(const ln of lanes){ const L = ln.at(0); ln.amp.setValueAtTime(L.gain, a); ln.lp.setValueAtTime(L.freq, a); }   // before the first inhale: resting low
  for(let n = Math.max(0, Math.floor((Math.max(a, spec.t0) - spec.t0) / C)); spec.t0 + n * C < b; n++){
    let ps = spec.t0 + n * C;
    for(let i = 0; i < 4; i++){
      const pe = ps + d[i];
      if(d[i] > 0 && pe > a && ps < b){
        const s = Math.max(ps, a), f0 = (s - ps) / d[i];
        const hOf = i === 0 ? u => ease(f0 + (1 - f0) * u) : i === 2 ? u => 1 - ease(f0 + (1 - f0) * u) : () => (i === 1 ? 1 : 0);
        swellCurve(lanes, s, pe, hOf);
        const r = cueRoot(spec.key, spec.tune);                                  // a phase already under way at a (a restart mid-phase)
        if(ps >= a && spec.cue !== 'off') cueTone(T, ps, [r * 2, r * 1.5, r, r * 1.5][i], .09, 1.6);   // octave in · fifth hold · root out
        if(spec.cue === 'count') for(let k = Math.ceil(d[i]) - 1; k >= 1; k--) if(ps + d[i] - k >= a) cueTone(T, ps + d[i] - k, r * 2, .03, .35);
        if(spec.hum && i === 2 && pe - s > .05) humVoice(T, s, pe, spec.key, spec.tune);   // …keeps its hum and remaining ticks
      }
      ps = pe;
    }
  }
}
