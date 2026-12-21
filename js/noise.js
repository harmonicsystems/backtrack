// Noise mode: colored noise from a looped buffer, a five-band EQ, and waves (a slow swell in level and brightness),
// scheduled ahead on the audio clock like the breath, so anything that moves stays on the one clock (later: waves that
// follow the breath, changes on a bar line). The buffers, the EQ table and the wave maths are pure; the voice is live.
import { S, NCOLORS, droneFollows, ncolorKey, mixNext, durs, tuning } from './state.js';
import { ctx, bus, settle, fadeTo, watch } from './audio.js';
import { scheduleBreath, where } from './breath.js';

const COLORS = NCOLORS;
// The EQ: [type, frequency, label]. Peaking bands are an octave and a bit wide (Q 1).
export const BANDS = [['lowshelf', 80, 'Low'], ['peaking', 250, '250'], ['peaking', 1000, '1k'], ['peaking', 4000, '4k'], ['highshelf', 10000, 'High']];
// Grey is pink with the lows and highs lifted, where the ear hears less (a gentle inverse of the equal-loudness
// contours, added to the EQ rather than baked into the buffer).
const GREY = [6, 2, 0, -2, 3];
export const eqOf = (g = S) => { const e = String(g.neq || '0.0.0.0.0').split('.').map(Number); return BANDS.map((_, i) => e[i] || 0); };
export const eqLive = (g = S) => eqOf(g).map((v, i) => v + (g.ncolor === 'grey' ? GREY[i] : 0));

// ---- the buffers: 2^18 samples a channel (~5.5 s), the two channels decorrelated, from a seeded generator (the same
//      color is the same noise every time), the same RMS for every color (−20 dBFS), and seamless: a quarter-second
//      more is made and its tail crossfaded (equal power) into the head, so the loop point is just more noise. ----
const LEN = 1 << 18, TARGET = .1;
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function colored(color, seed, n){
  const r = rng(seed), w = () => r() * 2 - 1, x = new Float32Array(n);
  if(color === 'white' || color === 'violet'){
    let prev = 0;
    for(let i = 0; i < n; i++){ const v = w(); x[i] = color === 'violet' ? v - prev : v; prev = v; }     // violet: white, differenced (+6 dB/oct)
  } else if(color === 'brown'){
    let y = 0;
    for(let i = 0; i < n; i++){ y = .998 * y + w(); x[i] = y; }                                      // a leaky integrator: −6 dB/oct above ~15 Hz
  } else {                                                                                           // pink (grey too), and blue = pink differenced
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, prev = 0;                             // Paul Kellet's refined pink filter
    for(let i = 0; i < n; i++){
      const v = w();
      b0 = .99886 * b0 + v * .0555179; b1 = .99332 * b1 + v * .0750759; b2 = .969 * b2 + v * .153852;
      b3 = .8665 * b3 + v * .3104856; b4 = .55 * b4 + v * .5329522; b5 = -.7616 * b5 - v * .016898;
      const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + v * .5362; b6 = v * .115926;
      x[i] = color === 'blue' ? p - prev : p; prev = p;
    }
  }
  let mean = 0; for(let i = 0; i < n; i++) mean += x[i]; mean /= n;                                 // no DC (brown wanders)
  for(let i = 0; i < n; i++) x[i] -= mean;
  return x;
}
const cache = new Map();
// A color may be a blend, "brown~50": half way from brown to the next brighter color. The two are unrelated noise, so
// adding them at cos and sin of the way keeps the level; each is seamless over the same length, so the sum is too.
export function noiseBuffer(color, sr){
  const key = `${color}@${sr}`;
  if(cache.has(key)){ const b = cache.get(key); cache.delete(key); cache.set(key, b); return b; }   // (the newest last)
  const [base, mix] = color.split('~'), buf = new AudioBuffer({ numberOfChannels:2, length:LEN, sampleRate:sr });
  if(mix){
    const A = noiseBuffer(base, sr), B = noiseBuffer(mixNext(base), sr), th = +mix / 100 * Math.PI / 2, ca = Math.cos(th), cb = Math.sin(th);
    for(let ch = 0; ch < 2; ch++){
      const a = A.getChannelData(ch), b = B.getChannelData(ch), out = buf.getChannelData(ch);
      let s = 0; for(let i = 0; i < LEN; i++){ const v = a[i] * ca + b[i] * cb; out[i] = v; s += v * v; }
      const k = TARGET / Math.sqrt(s / LEN); for(let i = 0; i < LEN; i++) out[i] *= k;
    }
  } else {
    const xf = Math.round(sr / 4), ci = COLORS.findIndex(c => c[0] === color);
    for(let ch = 0; ch < 2; ch++){
      const x = colored(color, 1 + ci * 2 + ch, LEN + xf), out = buf.getChannelData(ch);
      out.set(x.subarray(0, LEN));
      for(let i = 0; i < xf; i++){ const a = (i + .5) / xf * Math.PI / 2; out[i] = x[i] * Math.sin(a) + x[LEN + i] * Math.cos(a); }   // the loop's join
      let s = 0; for(let i = 0; i < LEN; i++) s += out[i] * out[i];
      const k = TARGET / Math.sqrt(s / LEN); for(let i = 0; i < LEN; i++) out[i] *= k;
    }
  }
  for(const k of [...cache.keys()]) if(!k.endsWith('@' + sr)) cache.delete(k);                     // one rate in memory (~2 MB a color)
  while(cache.size >= 8) cache.delete(cache.keys().next().value);                                  // and the eight used last
  cache.set(key, buf);
  return buf;
}

// ---- waves: each one rises over 40 % of its length and washes out over the rest. Lengths vary ±15 % around the
//      setting, seeded by the wave's number, so the surf is irregular but the same every time (an offline render, later,
//      will match). height h 0 … 1; level 1 − .65·depth·(1 − h); brightness 1.5 kHz … 12 kHz on depth. ----
export const waveLen = (i, period) => period * (.85 + .3 * rng(1000 + i)());
export const waveLow = depth => ({ gain: 1 - .65 * depth, freq: 12000 * Math.pow(1500 / 12000, depth) });
const ease = f => .5 - .5 * Math.cos(Math.PI * f);
export const waveH = f => f < .4 ? ease(f / .4) : 1 - ease((f - .4) / .6);
const level = (h, low) => ({ gain: low.gain + (1 - low.gain) * h, freq: low.freq * Math.pow(12000 / low.freq, h) });
// The drone under the noise (Setup ▸ Drone) can ride the same waves, on its own swell (audio.js swellLP → swellAmp):
// 'with' rises with each wave, 'gap' is the wave upside down (up as the noise washes out). Its swing is
// deeper than the noise's (−14 dB and down to 600 Hz at depth 100), because a steady tone hides a small one; at full
// height it's flat (no filter, full level), as Steady is.
export const droneLow = depth => ({ gain: 1 - .8 * depth, freq: 20000 * Math.pow(600 / 20000, depth) });
const dlevel = (h, low) => ({ gain: low.gain + (1 - low.gain) * h, freq: low.freq * Math.pow(20000 / low.freq, h) });
// The drone's resting level between waves (h = 0): low riding with them, full between them.
export const droneRest = (follow, depth) => follow === 'gap' ? { gain: 1, freq: 20000 } : droneLow(depth);
// ---- Pace ▸ Breath (2026-12-20, Breathe moved into Noise): the breath pattern moves the noise as the waves would (up
//      and brighter on the in-breath, held, down on the out-breath) and the drone with it ('with') or against it ('gap'),
//      with its cues and hum on the same clock (breath.js scheduleBreath, its lanes). Live and in a file. ----
export function breathLanes(n, dr, follow, depth){
  const nl = waveLow(depth), dl = droneLow(depth);
  return [{ amp:n.amp, lp:n.lp, at: h => level(h, nl) },
          ...(dr && follow ? [{ amp:dr.amp, lp:dr.lp, at: h => dlevel(follow === 'gap' ? 1 - h : h, dl) }] : [])];
}
export const breathSpec = (g, t0) => ({ t0, d: durs(g.nbr), cue: g.ncue, hum: g.nhum === '1', key: g.key || 'C', tune: tuning() });
// Put waves on a clock between times a and b. T = { lp, amp (AudioParams) }; spec = { t0, period, depth }; returns the
// waves placed ([{ start, len }]) so the screen can follow them. Curves end 2 ms early: curves must never touch.
// spec.period and spec.depth may be functions of a wave's start time (a routine's waves slowing down or deepening).
// With T.dlp / T.damp (the drone's swell) and spec.follow ('with' | 'gap'), the drone gets its own curves from the same waves.
const atT = (v, t) => typeof v === 'function' ? v(t) : v;
export function scheduleWaves(T, spec, a, b, from = { i: 0, start: spec.t0 }){
  const placed = [];
  let { i, start } = from;
  while(start < b){
    const low = waveLow(atT(spec.depth, start)), len = waveLen(i, atT(spec.period, start)), end = start + len;
    if(end > a){
      const s = Math.max(a, start), n = 64, dur = end - s - .002, g = new Float32Array(n), fr = new Float32Array(n);
      for(let k = 0; k < n; k++){ const L = level(waveH((s - start + k / (n - 1) * dur) / len), low); g[k] = L.gain; fr[k] = L.freq; }
      if(dur > .01){ try{ T.amp.setValueCurveAtTime(g, s, dur); T.lp.setValueCurveAtTime(fr, s, dur); }catch(e){} }
      if(dur > .01 && T.damp && spec.follow){
        const dl = droneLow(atT(spec.depth, start)), dg = new Float32Array(n), df = new Float32Array(n);
        for(let k = 0; k < n; k++){ const h = waveH((s - start + k / (n - 1) * dur) / len), L = dlevel(spec.follow === 'gap' ? 1 - h : h, dl); dg[k] = L.gain; df[k] = L.freq; }
        try{ T.damp.setValueCurveAtTime(dg, s, dur); T.dlp.setValueCurveAtTime(df, s, dur); }catch(e){}
      }
    }
    placed.push({ start, len }); i++; start = end;
  }
  return { placed, next: { i, start } };
}

// ---- a file (Save as audio): whole buffer periods, so it loops seamlessly when a player repeats it (the filters are fixed,
//      so periodic noise in gives periodic noise out). Half a second of pre-roll lets the filters settle and is left out
//      of the file (`from`). With waves, whole waves, all stretched by the same small factor to fill the span exactly, so
//      level and brightness meet themselves at the seam too (both at rest). `tick(oc, total)` may add progress stops. ----
// With a destination `to` ({ color, neq, nwave, nswell }: a routine), the file moves there across its length: the EQ on
// straight lines, the color crossfaded equal-power, the waves' period and depth read at each wave's start (the live
// voice does the same), and no longer seamless.
// drone(oc, total, out): puts the drone (Setup ▸ Drone) on `out`, which rides the waves as the live one does; the file
// then no longer loops seamlessly (the Wash has its own length).
export async function renderNoise(g, min, sr, tick, to = null, drone = null){
  const pre = Math.round(sr / 2), n = Math.max(1, Math.round(min * 60 * sr / LEN)) * LEN, P = pre / sr, L = n / sr;
  const oc = new OfflineAudioContext(2, pre + n, sr), D = drone ? swellNodes(oc, oc.destination) : null;
  if(D) await drone(oc, P + L, D.lp);
  layNoise(oc, g, { out: oc.destination, P, L, to, D });
  if(tick) tick(oc, P + L);
  return { buf: await oc.startRendering(), from: pre };
}
// the drone's swell on an offline context, as the live one has it (audio.js swellLP → swellAmp)
export function swellNodes(oc, out){
  const D = { lp: oc.createBiquadFilter(), amp: oc.createGain() };
  D.lp.type = 'lowpass'; D.lp.Q.value = .5; D.lp.frequency.value = 20000; D.lp.connect(D.amp).connect(out);
  return D;
}
// The noise itself on an offline context, from P for L seconds into `out` (render.js puts it under a groove's file the
// same way): source → EQ → waves or the breath, moving to `to` across L; D is the drone's swell, when a drone rides along.
export function layNoise(oc, g, { out: dest, P, L, to = null, D = null }){
  const src = oc.createBufferSource(), db = eqLive(g), sr = oc.sampleRate;
  src.buffer = noiseBuffer(ncolorKey(g), sr); src.loop = true;
  const eq = BANDS.map(([type, f], i) => { const b = oc.createBiquadFilter(); b.type = type; b.frequency.value = f; if(type === 'peaking') b.Q.value = 1; b.gain.value = db[i]; return b; });
  const lp = oc.createBiquadFilter(), amp = oc.createGain();
  lp.type = 'lowpass'; lp.Q.value = .5; lp.frequency.value = 20000;
  const sg = oc.createGain(); src.connect(sg).connect(eq[0]); for(let i = 0; i < 4; i++) eq[i].connect(eq[i + 1]);
  eq[4].connect(lp).connect(amp).connect(dest);
  const pAt = t => Math.max(0, Math.min(1, (t - P) / L)), lerp = (a, b, p) => a + (b - a) * p;
  const follow = droneFollows(g);
  const Tw = { lp: lp.frequency, amp: amp.gain, ...(D && follow ? { dlp: D.lp.frequency, damp: D.amp.gain } : {}) };
  const rest = depth => { if(Tw.damp){ const r = droneRest(follow, depth); D.amp.gain.setValueAtTime(r.gain, 0); D.lp.frequency.setValueAtTime(r.freq, 0); } };
  if(to){
    const db1 = eqLive({ ...g, ncolor: to.color, neq: to.neq });
    eq.forEach((b, i) => { b.gain.setValueAtTime(db[i], P); b.gain.linearRampToValueAtTime(db1[i], P + L); });
    if(to.color !== ncolorKey(g)){
      const s2 = oc.createBufferSource(), g2 = oc.createGain(), N = 512;
      s2.buffer = noiseBuffer(to.color, sr); s2.loop = true; s2.connect(g2).connect(eq[0]); s2.start(0, s2.buffer.duration / 3);
      const out = Float32Array.from({ length:N }, (_, i) => Math.cos(i / (N - 1) * Math.PI / 2)), inn = Float32Array.from({ length:N }, (_, i) => Math.sin(i / (N - 1) * Math.PI / 2));
      g2.gain.setValueAtTime(0, 0); sg.gain.setValueCurveAtTime(out, P, L - .002); g2.gain.setValueCurveAtTime(inn, P, L - .002);
    }
  }
  const p0 = g.nbr ? 0 : +g.nwave, p1 = g.nbr ? 0 : to ? +to.nwave : p0, d0 = +g.nswell / 100, d1 = to ? +to.nswell / 100 : d0;
  if(g.nbr){                                             // breathing: whole cycles of the pattern, cues and hum into the file
    const lanes = breathLanes({ amp: amp.gain, lp: lp.frequency }, D && follow ? { amp: D.amp.gain, lp: D.lp.frequency } : null, follow, d0);
    const cues = oc.createGain(), hum = oc.createGain(); cues.connect(dest); hum.connect(dest);
    scheduleBreath({ ctx: oc, lanes, cues, hum }, breathSpec(g, P), 0, P + L);
  } else if(to && (p0 || p1)){
    const period = t => p0 && p1 ? lerp(p0, p1, pAt(t)) : p0 || p1, depth = t => lerp(p0 ? d0 : 0, p1 ? d1 : 0, pAt(t)), low = waveLow(depth(P));
    lp.frequency.setValueAtTime(low.freq, 0); amp.gain.setValueAtTime(low.gain, 0); rest(depth(P));
    scheduleWaves(Tw, { t0: P, period, depth, follow }, P, P + L);
  } else if(p0){
    const low = waveLow(d0), K = Math.max(1, Math.round(L / p0));
    let sum = 0; for(let i = 0; i < K; i++) sum += waveLen(i, 1);
    lp.frequency.setValueAtTime(low.freq, 0); amp.gain.setValueAtTime(low.gain, 0); rest(d0);
    scheduleWaves(Tw, { t0: P, period: L / sum, depth: d0, follow }, P, P + L);
  }
  src.start(0);
}

// ---- the live voice: source(s) → five biquads → waves (lowpass, gain) → fade → bus.noise (→ session → master); an
//      analyser on the fade's output feeds the EQ panel's spectrum. A color change crossfades two sources (0.4 s). ----
let V = null, waveTimer = 0, waves = [], wnext = null, R = null;   // R: the routine in progress (noiseRoutine)
let B = null;                                                    // the breath in progress: { t0, d, C, cues, hum }
watch(t => { if(t === 'close'){ clearInterval(waveTimer); V = null; waves = []; R = null; B = null; } });   // the context went: nothing to stop
// The breath's cues and hum already scheduled: faded out (a new pattern, cues or stop schedules its own)
function breathOff(){
  if(!B) return; const b = B; B = null;
  if(ctx) for(const n of [b.cues, b.hum]){ n.gain.setTargetAtTime(0, ctx.currentTime, .08); setTimeout(() => { try{ n.disconnect(); }catch(e){} }, 700); }
}
export const noiseBreath = () => B && { t0: B.t0, d: B.d };
const ndb = () => eqLive();
function source(color, fadeIn){
  const s = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime;
  s.buffer = noiseBuffer(color, ctx.sampleRate); s.loop = true; s.connect(g).connect(V.eq[0]);
  s.start(now, Math.random() * s.buffer.duration);                                                 // anywhere in the loop
  if(fadeIn) g.gain.setValueCurveAtTime(XIN, now + 1 / ctx.sampleRate, fadeIn);
  return { s, g, color };
}
// Already playing (under a groove: a settings restart, or the groove handing over to Rest), it carries on, and only what
// the new settings changed is laid again.
export function noiseStart(fade = 2){
  if(V){ noiseColor(); if(laid !== laySig()) wavesRestart(); return; }
  const eq = BANDS.map(([type, f]) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if(type === 'peaking') b.Q.value = 1; return b; });
  const lp = ctx.createBiquadFilter(), amp = ctx.createGain(), out = ctx.createGain(), an = ctx.createAnalyser();
  lp.type = 'lowpass'; lp.Q.value = .5; lp.frequency.value = 20000;
  an.fftSize = 4096; an.smoothingTimeConstant = .85;
  for(let i = 0; i < 4; i++) eq[i].connect(eq[i + 1]);
  eq[4].connect(lp).connect(amp).connect(out).connect(bus.noise); out.connect(an);
  V = { eq, lp, amp, out, an, src: null };
  noiseEq(true);
  const now = ctx.currentTime; out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + fade);
  V.src = source(ncolorKey(), 0);
  wavesRestart();
}
export function noiseStop(fade = 2){
  clearInterval(waveTimer); waves = []; wnext = null; R = null; breathOff();
  if(!V || !ctx) { V = null; return; }
  const v = V, now = ctx.currentTime; V = null;
  fadeTo(v.out.gain, 0, fade);
  try{ v.src.s.stop(now + fade + .1); }catch(e){}
  if(v.dst) try{ v.dst.s.stop(now + fade + .1); }catch(e){}
  setTimeout(() => { try{ v.out.disconnect(); }catch(e){} }, (fade + .5) * 1000);
}
// The EQ follows the settings (a glide, so a slider never steps).
export function noiseEq(now){
  if(!V) return;
  ndb().forEach((db, i) => { const p = V.eq[i].gain; if(now) p.value = db; else p.setTargetAtTime(db, ctx.currentTime, .03); });
}
// A new color: an equal-power crossfade, the old source down the cosine as the new one comes up the sine over the same
// 0.4 s (an exponential fade-out against a sine fade-in dipped ~4 dB a tenth of a second in).
const XIN = Float32Array.from({ length:32 }, (_, i) => Math.sin(i / 31 * Math.PI / 2)), XOUT = XIN.slice().reverse();
export function noiseColor(){
  if(!V || V.src.color === ncolorKey()) { noiseEq(); return; }
  const old = V.src, now = ctx.currentTime, x = .4, p = old.g.gain, v = p.value;
  V.src = source(ncolorKey(), x); noiseEq();
  if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
  try{ p.setValueCurveAtTime(XOUT.map(c => c * v), now + 1 / ctx.sampleRate, x); }catch(e){ fadeTo(p, 0, x); }
  try{ old.s.stop(now + x + .1); }catch(e){}
}
// ---- a routine (Arrive): the sound moves to a destination over the session. R maps the audio clock to progress
//      (the clock and the session both freeze in an outside pause, so they stay in step); the EQ and the color's
//      crossfade follow it every quarter second (noiseProgress, from app.js's end-of-session timer, which runs with the
//      screen off), the waves read their period and depth at each wave's start (scheduleWaves). r = { to, left }:
//      the destination and the seconds left; null ends it. Called again whenever the start settings change. ----
const pAt = t => R ? Math.max(0, Math.min(1, (t - R.c0) / R.D)) : 0;
const lerp = (a, b, p) => a + (b - a) * p;
function dropDst(){ if(!V || !V.dst) return; const d = V.dst; V.dst = null; fadeTo(d.g.gain, 0, .4); try{ d.s.stop(ctx.currentTime + .6); }catch(e){} }
export function noiseRoutine(r){
  if(!V){ R = null; return; }
  if(!r){ if(R){ R = null; dropDst(); noiseEq(); wavesRestart(); } return; }
  const from = { color:ncolorKey(), eq:eqLive(S), nwave:+S.nwave, nswell:+S.nswell / 100 };
  const to = { color:r.to.color, eq:eqLive({ ...S, ncolor:r.to.color, neq:r.to.neq }), nwave:+r.to.nwave, nswell:+r.to.nswell / 100 };
  R = { from, to, c0: ctx.currentTime, D: Math.max(1, r.left) }; lastP = -1;
  if(to.color !== from.color){ if(!V.dst || V.dst.color !== to.color){ dropDst(); V.dst = source(to.color, 0); V.dst.g.gain.value = 0; } }
  else dropDst();
  noiseProgress(); wavesRestart();
}
let lastP = -1;
export function noiseProgress(){
  if(!V || !R || ctx.currentTime - lastP < .24) return;   // (a quarter second is plenty for a move over minutes)
  const now = lastP = ctx.currentTime, p = pAt(now), tau = .4, set = (param, v) => { try{ param.setTargetAtTime(v, now, tau); }catch(e){} };   // (a curve in flight: next time)
  R.from.eq.forEach((a, i) => set(V.eq[i].gain, lerp(a, R.to.eq[i], p)));
  if(V.dst){ set(V.src.g.gain, Math.cos(p * Math.PI / 2)); set(V.dst.g.gain, Math.sin(p * Math.PI / 2)); }
}
export const noiseRoutineOn = () => !!R;
const laySig = () => [S.mode, S.nwave, S.nswell, S.ndrone, S.nbr, S.ncue, S.nhum, S.nbr && S.key].join();
let laid = '';                                                   // the settings the waves or the breath were laid with
// Waves on or off, or a new period or depth: glide from wherever they are to the new resting level, then schedule anew.
// In a routine the period and depth are read at each wave's start: from one side's waves to the other's, a side with
// none lends its period and its depth starts (or ends) at 0.
export function wavesRestart(){
  clearInterval(waveTimer); waves = []; wnext = null; breathOff();
  if(!V) return;
  laid = laySig();
  const now = ctx.currentTime;
  if(S.nbr){ breathOn(R ? R.from.nswell : +S.nswell / 100); return; }
  const w0 = R ? R.from.nwave : +S.nwave, w1 = R ? R.to.nwave : w0, s0 = R ? R.from.nswell : +S.nswell / 100, s1 = R ? R.to.nswell : s0;
  const period = R && (w0 || w1) ? t => (w0 && w1 ? lerp(w0, w1, pAt(t)) : w0 || w1) : w0, depth = R && (w0 || w1) ? t => lerp(w0 ? s0 : 0, w1 ? s1 : 0, pAt(t)) : s0;
  const follow = period ? droneFollows() : '';
  if(!follow){ settle(bus.swellLP.frequency, 20000, .3); settle(bus.swellAmp.gain, 1, .3); }   // the drone steady (or none)
  if(!period){ settle(V.lp.frequency, 20000, .3); settle(V.amp.gain, 1, .3); return; }
  const low = waveLow(atT(depth, now)), t0 = now + .6, dr = droneRest(follow, atT(depth, now));
  for(const [p, v] of [[V.lp.frequency, low.freq], [V.amp.gain, low.gain], ...(follow ? [[bus.swellLP.frequency, dr.freq], [bus.swellAmp.gain, dr.gain]] : [])]){
    if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
    p.linearRampToValueAtTime(v, t0 - .002);
  }
  const spec = { t0, period, depth, follow }, T = { lp: V.lp.frequency, amp: V.amp.gain, ...(follow ? { dlp: bus.swellLP.frequency, damp: bus.swellAmp.gain } : {}) };
  let through = t0;
  const step = () => {                                             // keep two waves (at least 16 s) on the clock
    if(!V) return;
    const want = ctx.currentTime + Math.max(16, 2.5 * atT(period, ctx.currentTime));
    if(want <= through) return;
    const r = scheduleWaves(T, spec, Math.max(through, ctx.currentTime + .02), want, wnext || undefined);
    waves = waves.filter(w => w.start + w.len > ctx.currentTime - 1).concat(r.placed.filter(w => !waves.some(x => x.start === w.start)));
    wnext = r.next; through = want;
  };
  step(); waveTimer = setInterval(step, 500);
}
// Breathing: glide from wherever things are down to the breath's resting low, arriving as the first inhale begins (0.6 s),
// then keep two cycles (at least 8 s) on the clock, ending on a cycle boundary.
function breathOn(depth){
  const now = ctx.currentTime, t0 = now + .6, follow = droneFollows();
  const lanes = breathLanes({ amp: V.amp.gain, lp: V.lp.frequency }, { amp: bus.swellAmp.gain, lp: bus.swellLP.frequency }, follow, depth);
  if(!follow){ settle(bus.swellLP.frequency, 20000, .3); settle(bus.swellAmp.gain, 1, .3); }   // a steady drone (or none)
  for(const ln of lanes){ const L = ln.at(0);
    for(const [p, v] of [[ln.lp, L.freq], [ln.amp, L.gain]]){
      if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
      p.linearRampToValueAtTime(v, t0 - .002);
    } }
  const d = durs(S.nbr), C = d.reduce((a, b) => a + b, 0), cues = ctx.createGain(), hum = ctx.createGain();
  const to = S.mode === 'noise' ? bus.session : bus.noise; cues.connect(to); hum.connect(to);   // under a groove the Noise fader is theirs too
  B = { t0, d, C, cues, hum };
  const b = B, spec = breathSpec(S, t0), T = { ctx, lanes, cues, hum };
  let through = t0;
  const step = () => {
    if(!V || B !== b) return;
    const want = ctx.currentTime + Math.max(8, 2 * C), end = t0 + Math.ceil((want - t0) / C) * C;
    if(end <= through) return;
    try{ scheduleBreath(T, spec, Math.max(through, ctx.currentTime + .02), end); }catch(e){}
    through = end;
  };
  step(); waveTimer = setInterval(step, 500);
}
// The wave height now (0 … 1; 1 with no waves), for the circle. Breathing, the breath's tide.
export function waveHeight(t){
  if(V && B) return t < B.t0 ? 0 : where(t - B.t0, B.d).h;
  if(!V || !(R ? R.from.nwave || R.to.nwave : +S.nwave)) return 1;
  const w = waves.find(x => t >= x.start && t < x.start + x.len);
  return w ? waveH((t - w.start) / w.len) : 0;
}
export const noiseAnalyser = () => V && V.an;
export const noiseLive = () => !!V;
