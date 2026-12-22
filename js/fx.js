// Effects on the backing: one reverb room, one echo and the tape, and how much of each every layer gets (2026-12-21,
// David: "for every effect and for every layer that it's applied to, can we have each widget have the appropriate
// settings"). makeFx(c, out) builds them on any context (the live one, or Save as audio's OfflineAudioContext) and is
// driven by a plain spec (fxSpec reads S or a take-shaped copy). No DOM, no settings of its own.
//
//   beat ─ compression ─┬─ (tape A) ──────────────── out         each layer also sends, by its own amount, into
//   bass, noise ────────┴─ (tape A) ──────────────── out           · the echo (ping-pong, in time) ─ out, and on into the
//   drone, arpeggio ────── (tape B) ─ pan ────────── out             reverb by the amounts of the layers that echo
//   out ─ (the whole track's tape) ─ the session's fade            · the reverb (Room or Hall) ─ out
//
// The sends cost almost nothing; the room, the echo and a tape machine are what cost, so there is one of each to share
// (the drone's tape is its own because it comes before the pan). Tape is a switch per layer, not an amount: the wet path
// runs 4 ms late, so half of it over the dry sound would hollow it out. With the whole track's tape on, bass and noise
// stay out of it unless they are switched on. The click never goes through here: it stays dry, so the time stays clear.

// [value, label]: compression, reverb room, echo length (in quarter notes)
export const COMPS = [['0', 'Off'], ['1', 'Light'], ['2', 'Punchy']];
export const ROOMS = [['0', 'Off'], ['room', 'Room'], ['hall', 'Hall']];
export const DELAYS = [['0', 'Off'], ['8', '8th'], ['8d', 'Dotted 8th'], ['4', 'Quarter']];
// The drone's motion (Setup ▸ Drone ▸ Motion): pan side to side in time. One side per two bars, per bar or per felt beat.
export const PANS = [['0', 'Off'], ['2', '2 bars'], ['1', 'Bar'], ['b', 'Beat']];
// Phase (a detuned twin of the drone) was taken out of Setup on 2026-12-04 (David: "remove or hide the phase feature";
// tape took its place). The twin's engine is still in synth.js (spec.twin) and audio.js (the Wash's twin) and nothing
// turns it on; sound.html's phase picture still uses these speeds.
export const PHASE_HZ = { s:.15, m:.4, f:1 };
// Tape: on the layers switched to it, or on the whole track (drums, drone, arpeggio and their effects), with five
// amounts 0–100: hiss, wow, flutter, saturation, age. fxt: '0' off · 'd' the drone and its arpeggio (the older choice,
// kept so older links read the same) · 'l' the layers in fxtl · 't' the whole track, with bass or noise added in fxtl.
export const TAPES = ['0', 'd', 'l', 't'];
export const TAPE_KNOBS = [['fxth', 'Hiss'], ['fxtw', 'Wow'], ['fxtf', 'Flutter'], ['fxts', 'Saturation'], ['fxta', 'Age']];
export const FXDEFAULTS = { fxc:'0', fxr:'0', fxrl:'30', fxd:'0', fxdl:'30', fxp:'0', fxpw:'60', fxt:'0', fxth:'30', fxtw:'30', fxtf:'30', fxts:'40', fxta:'30',
  fxrs:'0', fxrw:'18', fxra:'18', fxrn:'0', fxds:'0', fxdw:'0', fxda:'0', fxdn:'0', fxtl:'' };
// The layers: [letter (in fxtl), id, name, its reverb amount's field, its echo amount's field]. The beat keeps the fields
// that were every layer's before (fxrl, fxdl); a link without the others gives the drone and its arpeggio .6 of the
// beat's reverb and nothing else, which is how it sounded.
export const LAYERS = [['b', 'beat', 'Beat', 'fxrl', 'fxdl'], ['s', 'bass', 'Bass', 'fxrs', 'fxds'], ['d', 'drone', 'Drone', 'fxrw', 'fxdw'],
                       ['a', 'arp', 'Arp', 'fxra', 'fxda'], ['n', 'noise', 'Noise', 'fxrn', 'fxdn']];
const DRONE_SEND = .6;
export const layerFx = id => LAYERS.find(l => l[1] === id);
export const oldReverb = level => { const d = String(Math.round(+level * DRONE_SEND)); return { fxrs:'0', fxrw:d, fxra:d, fxrn:'0' }; };
// The layers on tape, as letters in order.
export const tapeOn = g => { const has = { d:'da', l:g.fxtl || '', t:'bda' + (g.fxtl || '') }[g.fxt] || ''; return LAYERS.map(l => l[0]).filter(x => has.includes(x)).join(''); };
// One layer switched on or off: the fields that say so. (Taking the beat or the drone off the whole track leaves the rest on.)
export function tapeWith(g, x, on){
  const now = tapeOn(g); if(now.includes(x) === on) return {};
  const next = LAYERS.map(l => l[0]).filter(y => y === x ? on : now.includes(y)).join('');
  if(g.fxt === 't' && 'sn'.includes(x)) return { fxtl: next.replace(/[bda]/g, '') };
  return tapeTidy({ fxt:'l', fxtl:next });
}
// What a layer's amount comes to: nothing while the room (r) or the echo (e) is off.
export const amountOf = (g, id, k) => { const l = layerFx(id); return k === 'r' ? (g.fxr === '0' ? 0 : +g[l[3]]) : (g.fxd === '0' ? 0 : +g[l[4]]); };
// One layer's amount set to v. Raised while the room or the echo is off, it switches it on for that layer alone, so
// nothing else changes with it. Returns the fields to write.
export function amountTo(g, id, k, v){
  const i = k === 'r' ? 3 : 4, m = k === 'r' ? 'fxr' : 'fxd', o = {};
  if(g[m] === '0'){ if(!+v) return o; for(const l of LAYERS) o[l[i]] = '0'; o[m] = k === 'r' ? 'room' : '8d'; }
  o[layerFx(id)[i]] = String(v); return o;
}
// The room or the echo chosen by itself: with every layer at 0 it would do nothing, so the usual amounts come back.
export function choose(g, m, v){
  const i = m === 'fxr' ? 3 : 4;
  return { ...(v !== '0' && LAYERS.every(l => !+g[l[i]]) ? Object.fromEntries(LAYERS.map(l => [l[i], FXDEFAULTS[l[i]]])) : {}), [m]: v };
}
export function tapeTidy({ fxt, fxtl }){
  const t = LAYERS.map(l => l[0]).filter(x => String(fxtl || '').includes(x)).join('');
  if(fxt === 't') return { fxt, fxtl: t.replace(/[bda]/g, '') };
  if(fxt === 'l') return t === 'da' ? { fxt:'d', fxtl:'' } : t ? { fxt, fxtl:t } : { fxt:'0', fxtl:'' };
  return { fxt: TAPES.includes(fxt) ? fxt : '0', fxtl:'' };
}
const QUARTERS = { '8':.5, '8d':.75, '4':1 };

// Compression. The compressor sits after the Drums slider, so the drums go in at full level (÷ the slider) and come out
// × the slider: the same squeeze at any volume. (Moving its threshold with the slider instead doesn't work: the Web
// Audio compressor adds its own makeup gain from the threshold, so the loudness would change with the setting.)
// makeup (dB, net of that automatic gain) brings a squeezed loop back to about its loudness. Measured on the seven loops
// at Drums 90: Light within +1 / −0.3 dB of dry, Punchy within ±1.2 dB; peaks −1.5 to −3.5 dBFS (dry −4 to −5.4); the
// same at Drums 50, 5.1 dB lower. The compressor looks 6 ms ahead, so compressed drums sound 6 ms late (inaudible).
export const COMP = {   // (exported for the calibration script only)
  '1': { thr:-20, knee:8, ratio:2.5, attack:.012, release:.18, makeup:0 },     // Light: evens the hits, keeps the room
  '2': { thr:-28, knee:6, ratio:4, attack:.006, release:.15, makeup:1.5 },     // Punchy: a quick squeeze that lets go between hits
};
// Rooms: seconds to fall 60 dB, the gap before the first reflection, and how dark the tail gets.
const ROOM = { room:{ rt:.9, pre:.008, dark:.5 }, hall:{ rt:2.4, pre:.022, dark:.75 } };
const RETURN = .6, ECHO = 1.2, FEEDBACK = .38;   // what an amount of 100 gives: the reverb's and the echo's return
const dB = v => Math.pow(10, v / 20);

// Read the effects from S (Groove only: Noise plays dry) or from a take-shaped copy of it.
export function fxSpec(g){
  if(!g || g.mode !== 'groove') return null;
  const lvl = v => Math.max(0, Math.min(100, +v || 0)) / 100;
  const on = room => room ? 1 : 0, r = on(ROOM[g.fxr]), e = on(QUARTERS[g.fxd]), o = {};
  for(const [x, , , fr, fe] of LAYERS){ o['r' + x] = r * lvl(g[fr]); o['e' + x] = e * lvl(g[fe]); }
  return { comp: COMP[g.fxc] ? g.fxc : '0', room: r ? g.fxr : '0', delay: e ? g.fxd : '0', ...o, dvol: +g.dvol,
           pan: PANS.some(p => p[0] === g.fxp) ? g.fxp : '0', pw: lvl(g.fxpw),
           whole: g.fxt === 't', tape: tapeOn(g), hiss: lvl(g.fxth), wow: lvl(g.fxtw), flut: lvl(g.fxtf), sat: lvl(g.fxts), age: lvl(g.fxta) };
}
export const fxOn = spec => !!spec && (spec.comp !== '0' || spec.room !== '0' || spec.delay !== '0' || spec.tape !== '');

// The impulse response: two channels of seeded noise (the same room every time, live or in a file), falling 60 dB over
// rt seconds after a short gap, with a lowpass that closes as the tail goes on (real rooms lose the highs first).
// Scaled to unit energy per channel, so the wet level means the same in Room and Hall.
export function roomBuffer(c, name){
  const r = ROOM[name], sr = c.sampleRate, n = Math.ceil((r.pre + r.rt * 1.05) * sr), pre = Math.round(r.pre * sr);
  const buf = c.createBuffer(2, n, sr);
  for(let ch = 0; ch < 2; ch++){
    let s = (0x9e3779b9 ^ (ch * 0x85ebca6b) ^ (name === 'hall' ? 0x27d4eb2f : 0)) >>> 0;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 * 2 - 1; };
    const d = buf.getChannelData(ch), k = Math.log(1000) / (r.rt * sr);   // amplitude e^(−kt): −60 dB at rt
    let y = 0, e = 0;
    for(let i = pre; i < n; i++){
      const t = (i - pre) / (n - pre), a = 1 - r.dark * Math.min(1, t * 1.6);   // the lowpass closes over the first ~60 %
      y += a * (rnd() - y);
      const on = Math.min(1, (i - pre) / (.004 * sr));                          // a 4 ms onset, no click at the gap's end
      d[i] = y * Math.exp(-k * (i - pre)) * on; e += d[i] * d[i];
    }
    const g = 1 / Math.sqrt(e || 1); for(let i = pre; i < n; i++) d[i] *= g;
  }
  return buf;
}

// ---- Tape (2026-12-04, David: "a 'tape noise' effect with different granular settings … add texture to the drones that
//      could make BackTrack feel more analog"). One machine, built on any context:
//
//   in ─┬─ dry ───────────────────────────────────────────────────────────────────────────── out
//       └─ wet ─ drive ─ shaper (tanh, a little lopsided) ─ trim ─ dc ─ wow/flutter delay ─ age lowpass ─ dropouts ─┘
//   hiss (looped seeded noise, highpassed) ─ hissG ─ hissOut (the owner decides where: past the pan and the reverb)
//
// Saturation: the drive is 0.25 (−12 dB) at 0 and 4 (+12 dB) at 100, with 1 / drive after it, so quiet sounds pass at
// their own level and only peaks are rounded (measured on a 0.5 sine: at 40 the 2nd harmonic −33 dB, at 100 the 3rd −16 dB); the curve's small offset adds even harmonics, a dc filter takes the
// offset back out. Wow and flutter: a short delay (4 ms) whose time a few slow sines move, which bends the pitch by
// the speed of the change: wow up to 0.5 % (8.7¢) at 100 from 0.5, 0.83 and 1.37 Hz; flutter up to 0.25 % from 6.3, 9.7
// and 13.1 Hz (incommensurate, so the wobble never repeats audibly). Age: the highs go (a lowpass from 16 kHz at 0 to
// 4 kHz at 100) and the level dips now and then (dropouts, up to −8 dB, deeper with age²). Hiss: −64 dB at 1 to −34 dB
// at 100 (0 is none). The wet path runs 4 ms behind the dry one (the delay's middle), so a tape on the whole track puts
// the backing 4 ms after the click (inaudible, like the compressor's 6 ms).
const BASE = .004, WOW = [[.5, 1], [.83, .5], [1.37, .25]], FLUT = [[6.3, 1], [9.7, .5], [13.1, .3]];
const devSum = list => 2 * Math.PI * list.reduce((a, [f, w]) => a + f * w, 0);   // peak pitch deviation per second of depth
const R = 8;                                                                      // the shaper's curve spans ±R
function seeded(seed){
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let shaperCurve = null;
function tapeCurve(){
  if(shaperCurve) return shaperCurve;
  const n = 4096, k = new Float32Array(n), b = .12, z = Math.tanh(b);
  for(let i = 0; i < n; i++){ const x = (i / (n - 1)) * 2 - 1; k[i] = Math.tanh(R * x + b) - z; }
  return shaperCurve = k;
}
// Hiss: two decorrelated channels of seeded white noise, RMS 1, 2^17 samples (2.7 s at 48 kHz; white noise doesn't
// reveal a loop that long).
export function hissBuffer(c, seed = 1){
  const n = 1 << 17, buf = c.createBuffer(2, n, c.sampleRate);
  for(let ch = 0; ch < 2; ch++){
    const rnd = seeded(0x5bd1e995 ^ (seed * 0x27d4eb2f) ^ (ch * 0x85ebca6b)), d = buf.getChannelData(ch);
    for(let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * Math.sqrt(3);
  }
  return buf;
}
// Dropouts: a slow envelope (at 3 kHz, looped every 29 s) of short dips, 0 = none, 1 = the deepest; one every ~2.5 s,
// 25–140 ms long, of random depth. Fed to a gain's AudioParam (× −depth), so 0 depth leaves the level alone.
function dropBuffer(c, seed = 1){
  let sr = 3000, buf;
  try{ buf = c.createBuffer(1, Math.round(29 * sr), sr); }catch(e){ sr = c.sampleRate; buf = c.createBuffer(1, Math.round(29 * sr), sr); }
  const d = buf.getChannelData(0), rnd = seeded(0x9e3779b9 ^ (seed * 0x6d2b79f5));
  for(let t = rnd() * 2; t < 28.6; t += .6 + rnd() * 3.8){
    const len = .025 + rnd() * rnd() * .115, depth = .3 + rnd() * .7, a = Math.round(t * sr), m = Math.max(2, Math.round(len * sr));
    for(let i = 0; i < m && a + i < d.length; i++) d[a + i] = Math.max(d[a + i], depth * .5 * (1 - Math.cos(2 * Math.PI * i / m)));
  }
  return buf;
}
export function makeTape(c, seed = 1){
  const G = v => { const g = c.createGain(); g.gain.value = v; return g; };
  const input = G(1), output = G(1), dry = G(1), wet = G(0), drive = G(1), trim = G(1), shaper = c.createWaveShaper();
  const dc = c.createBiquadFilter(), delay = c.createDelay(.05), age = c.createBiquadFilter(), drop = G(1), dropDepth = G(0);
  shaper.curve = tapeCurve(); shaper.oversample = '4x';
  dc.type = 'highpass'; dc.frequency.value = 12; dc.Q.value = .5;
  delay.delayTime.value = BASE;
  age.type = 'lowpass'; age.frequency.value = 16000; age.Q.value = .6;
  input.connect(dry).connect(output);
  input.connect(wet).connect(drive).connect(shaper).connect(trim).connect(dc).connect(delay).connect(age).connect(drop).connect(output);
  // wow and flutter: each a group of oscillators summed into one depth gain on the delay's time
  const t0 = c.currentTime + .02, rnd = seeded(0x1b873593 ^ seed), oscs = [];
  const mod = list => { const depth = G(0); for(const [f, w] of list){ const o = c.createOscillator(), g = G(w); o.frequency.value = f; o.connect(g).connect(depth); o.start(t0 + rnd() / f); oscs.push(o); } depth.connect(delay.delayTime); return depth; };
  const wowD = mod(WOW), flutD = mod(FLUT);
  const ds = c.createBufferSource(); ds.buffer = dropBuffer(c, seed); ds.loop = true; ds.connect(dropDepth).connect(drop.gain); ds.start(t0, rnd() * 20);
  const hs = c.createBufferSource(), hp = c.createBiquadFilter(), hlp = c.createBiquadFilter(), hissG = G(0), run = G(0), hissOut = G(1);
  hs.buffer = hissBuffer(c, seed); hs.loop = true; hp.type = 'highpass'; hp.frequency.value = 400; hlp.type = 'lowpass'; hlp.frequency.value = 13000;
  hs.connect(hp).connect(hlp).connect(hissG).connect(run).connect(hissOut); hs.start(t0, rnd() * 2);
  const now = () => c.currentTime;
  const glide = (p, v, tau = .08) => { const t = now(); if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); } try{ p.setTargetAtTime(v, t + 1 / c.sampleRate, tau); }catch(e){} };
  const setNow = (p, v) => { p.cancelScheduledValues(0); p.value = v; };
  return {
    input, output, hissOut,
    // t: { hiss, wow, flut, sat, age } 0–1, or null (off: the dry path alone)
    set(t, instant = false){
      const set = instant ? setNow : glide, on = !!t;
      set(dry.gain, on ? 0 : 1); set(wet.gain, on ? 1 : 0);
      if(!on){ set(hissG.gain, 0); return; }
      const g = Math.pow(10, (t.sat * 24 - 12) / 20);
      set(drive.gain, g / R); set(trim.gain, (1 + .3 * t.sat * t.sat) / g);   // (+2.3 dB at 100: the rounded peaks measured 2.4 dB quieter on a −13 dBFS tone)
      set(wowD.gain, .005 * t.wow / devSum(WOW)); set(flutD.gain, .0025 * t.flut / devSum(FLUT));
      set(age.frequency, 16000 * Math.pow(4000 / 16000, t.age), .15);
      set(dropDepth.gain, -.6 * t.age * t.age);
      set(hissG.gain, t.hiss > 0 ? Math.pow(10, (-64 + 30 * t.hiss) / 20) : 0);
    },
    // the hiss only while something plays (a machine left running hisses; this one stops with the groove)
    run(on, instant = false){ (instant ? setNow : (p, v) => glide(p, v, on ? .15 : .25))(run.gain, on ? 1 : 0); },
    stop(){ for(const o of oscs) try{ o.stop(); }catch(e){} try{ ds.stop(); hs.stop(); }catch(e){} },
  };
}

export function makeFx(c, dest){
  const G = v => { const g = c.createGain(); g.gain.value = v; return g; };
  // everything below meets in `out`, which reaches the session's fade straight (passT) or through the whole track's tape
  const out = G(1), passT = G(1); out.connect(passT).connect(dest);
  const drums = G(1), bypass = G(1), cin = G(1), comp = c.createDynamicsCompressor(), makeup = G(0), post = G(1);
  drums.connect(bypass).connect(post); drums.connect(cin).connect(comp).connect(makeup).connect(post);
  // the layers' own inputs. `dry` is a layer's way on without tape; `clean` is its sound for the sends
  const dpost = G(1), L = { b:{ in:post }, s:{ in:G(1) }, d:{ in:G(1) }, a:{ in:G(1) }, n:{ in:G(1) } };
  for(const x in L){ const l = L[x]; l.dry = G(1); l.rev = G(0); l.echo = G(0); l.in.connect(l.dry); l.in.connect(l.rev); l.in.connect(l.echo);
    l.dry.connect(x === 'b' ? out : x === 'd' || x === 'a' ? dpost : dest); }
  // Tape machines, each built the first time it's needed: t the whole track, d the drone and the arpeggio (before the
  // pan and the sends), o the beat, the bass and the noise. A layer's `to` is its way into its machine.
  const tapes = { t:null, d:null, o:null }, homeOf = x => x === 'd' || x === 'a' ? 'd' : 'o';
  let dtRev = null, dtEcho = null;                                  // the taped drone's and arpeggio's sends (see sends())
  function tapeOf(k){
    if(tapes[k]) return tapes[k];
    const T = tapes[k] = makeTape(c, { t:1, d:2, o:3 }[k]);
    T.set(null, true); T.run(running, true);
    if(k === 't'){ out.connect(T.input); T.output.connect(dest); T.hissOut.connect(dest); passT.gain.value = 0; }
    else {
      for(const x in L) if(homeOf(x) === k){ L[x].to = G(0); L[x].in.connect(L[x].to).connect(T.input); }
      T.output.connect(k === 'd' ? dpost : out); T.hissOut.connect(out);
      if(k === 'd'){ dtRev = G(0); dtEcho = G(0); T.output.connect(dtRev).connect(rsend); T.output.connect(dtEcho).connect(dsend); }
    }
    return T;
  }
  let running = false;
  // the drone's pan: a StereoPannerNode moved by a slow oscillator (the LFO) that the groove keeps in time, bar by bar
  // (panBar). Its input is made stereo (a mono synth is copied to both sides), so a side is the whole drone on that side:
  // L + R stays the same wherever it is, and a phone speaker or a car that sums to mono hears it at one level.
  const pan = c.createStereoPanner ? c.createStereoPanner() : null;
  if(pan){ pan.channelCount = 2; pan.channelCountMode = 'explicit'; pan.channelInterpretation = 'speakers'; dpost.connect(pan).connect(out); }
  else dpost.connect(out);
  // the echo: a ping-pong pair (left, then right, then left …), filtered on the way in so the repeats sit behind the kit
  const dsend = G(1), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), dl = c.createDelay(4), dr = c.createDelay(4);
  const fbA = G(FEEDBACK), fbB = G(FEEDBACK), fbLp = c.createBiquadFilter(), merge = c.createChannelMerger(2), dwet = G(0);
  hp.type = 'highpass'; hp.frequency.value = 280; lp.type = 'lowpass'; lp.frequency.value = 4500; fbLp.type = 'lowpass'; fbLp.frequency.value = 3500;
  for(const x in L) L[x].echo.connect(dsend);
  dsend.connect(hp).connect(lp).connect(dl);
  dl.connect(fbA).connect(dr); dr.connect(fbB).connect(fbLp).connect(dl);
  dl.connect(merge, 0, 0); dr.connect(merge, 0, 1); merge.connect(dwet).connect(out);
  // the reverb: built only once a room is chosen (a convolver costs the phone's CPU even when it hears silence)
  const rsend = G(1), recho = G(0); for(const x in L) L[x].rev.connect(rsend); dwet.connect(recho).connect(rsend);
  let conv = null, rwet = null, roomNow = '0', quarter = .5, spec = null;
  // pan LFOs: { o, d (its depth), mode, t0 }; the last one is the live one (an old one fades out after a change)
  let lfos = [];
  // -cos(2π(θ + φ)): at its start the LFO is φ cycles round, so it can start on any bar line and still be at the side
  // that bar's count gives (left on bar 0's downbeat). As a wave: −cos φ · cos θ + sin φ · sin θ.
  const lfoWave = phi => { const a = 2 * Math.PI * phi; return c.createPeriodicWave(new Float32Array([0, -Math.cos(a)]), new Float32Array([0, Math.sin(a)]), { disableNormalization: true }); };
  const lfoEnd = (O, at, d = .3) => {
    if(O.dead) return; O.dead = true;
    const t = Math.max(at, now()), p = O.d.gain;
    if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
    try{ p.setTargetAtTime(0, t + 1 / c.sampleRate, d / 3); }catch(e){}
    try{ O.o.stop(t + d * 2 + .05); }catch(e){}
    setTimeout(() => { try{ O.d.disconnect(); }catch(e){} lfos = lfos.filter(x => x !== O); }, Math.max(0, (t - now()) * 1000) + d * 2000 + 300);
  };
  const now = () => c.currentTime;
  const glide = (p, v, tau = .08) => {
    const t = now();
    if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
    try{ p.setTargetAtTime(v, t + 1 / c.sampleRate, tau); }catch(e){}
  };
  const setNow = (p, v) => { p.cancelScheduledValues(0); p.value = v; };
  function room(name, instant){
    if(name !== roomNow){
      // a new room: a new convolver crossfades in (a convolver's buffer is set once), the old one rings out
      const old = conv, oldWet = rwet;
      if(old){ glide(oldWet.gain, 0, .15); setTimeout(() => { try{ rsend.disconnect(old); old.disconnect(); oldWet.disconnect(); }catch(e){} }, 3500); }
      conv = rwet = null;
      if(name !== '0'){ conv = c.createConvolver(); conv.normalize = false; conv.buffer = roomBuffer(c, name); rwet = G(0); rsend.connect(conv).connect(rwet).connect(out); }
      roomNow = name;
    }
    if(rwet) (instant ? setNow : glide)(rwet.gain, RETURN);
  }
  // Each layer's sends. A layer on tape outside the drone's machine sends its clean sound (the reverb and the echo's
  // filter hide the difference); the drone and the arpeggio on tape send the taped sound, as they always have: the two
  // share one machine, so the amount they have in common goes from it and what one has over the other from its clean sound.
  function sends(s, set, whole){
    const T = whole ? '' : s ? s.tape : '', both = ['d', 'a'].filter(x => T.includes(x));
    for(const k of ['rev', 'echo']){
      const amt = x => s ? s[(k === 'rev' ? 'r' : 'e') + x] : 0, m = both.length ? Math.min(...both.map(amt)) : 0;
      for(const x in L) set(L[x][k].gain, amt(x) - (both.includes(x) ? m : 0));
      const dt = k === 'rev' ? dtRev : dtEcho; if(dt) set(dt.gain, m);
    }
    // the repeats go on into the room by the reverb amounts of the layers that echo, each counted by how much it echoes
    let e = 0, er = 0; if(s) for(const x in L){ e += s['e' + x]; er += s['e' + x] * s['r' + x]; }
    set(recho.gain, e ? er / e : 0);
  }
  const fx = {
    drums, beat:post, bass:L.s.in, drone:L.d.in, arp:L.a.in, noise:L.n.in,
    // Apply a spec (fxSpec; null = everything off). instant: before anything plays (an offline render, a fresh context).
    set(s, instant = false){
      spec = s;
      const k = s ? s.comp : '0', p = COMP[k], dv = s ? Math.max(.01, s.dvol || 0) : 1;
      if(p){ comp.threshold.value = p.thr; comp.knee.value = p.knee; comp.ratio.value = p.ratio; comp.attack.value = p.attack; comp.release.value = p.release; }
      // the compressed path and the plain one crossfade (a hard switch would jump in level mid-hit)
      const set = instant ? setNow : glide;
      set(bypass.gain, p ? 0 : 1); set(cin.gain, 1 / dv); set(makeup.gain, p ? dB(p.makeup) * dv : 0);
      room(s ? s.room : '0', instant);
      const d = s ? QUARTERS[s.delay] : 0;
      set(dwet.gain, d ? ECHO : 0);
      if(d) fx.tempo(quarter, 0, true);
      // the pan: off ends the LFO; another rate starts a new one from the next bar the groove issues; a new width glides
      const O = lfos[lfos.length - 1], pm = s ? s.pan : '0';
      if(O && !O.dead){
        if(pm !== O.mode) lfoEnd(O, now());
        else if(Math.abs(O.w - s.pw) > 1e-6){ O.w = s.pw; glide(O.d.gain, s.pw, .1); }
      }
      // tape: a layer goes into its machine or past it (its `to` and `dry` cross); a machine nothing uses goes dry, its hiss off
      const T = s ? s.tape : '', whole = !!s && s.whole, use = { t:whole, d:!whole && /[da]/.test(T), o:!whole && /[bsn]/.test(T) };
      for(const k in tapes){ if(use[k]) tapeOf(k).set(s, instant); else if(tapes[k]) tapes[k].set(null, instant); }
      for(const x in L){
        const l = L[x], on = !whole && T.includes(x); if(on || l.to) set(l.to.gain, on ? 1 : 0);
        set(l.dry.gain, on ? 0 : 1);
        if('sn'.includes(x)){ const m = whole && T.includes(x);       // bass and noise reach the whole track's tape only when switched on
          if(m && !l.mix){ l.mix = G(0); l.in.connect(l.mix).connect(out); }
          if(l.mix) set(l.mix.gain, m ? 1 : 0); if(m) set(l.dry.gain, 0); }
      }
      sends(s, set, whole);
    },
    // The groove started or stopped: the tape's hiss comes and goes with it.
    run(on, instant){ running = !!on; for(const k in tapes) if(tapes[k]) tapes[k].run(running, instant); },
    // Bar b of the groove starts at `at` and lasts barSec, with `beats` felt beats (groove.js, each bar as it's issued,
    // and the count-in as bar −1). The pan reaches a side on the bar's line: h half-swings a bar (½ for two bars a side,
    // 1 for a bar, one per felt beat), so the LFO's rate is h / (2 · barSec) and changes only on bar lines, where its
    // count of swings is whole: it stays locked through ramps and glides. (In 7/8 a "beat" side comes every third of the
    // bar: an LFO is even, the beats aren't.)
    panBar(b, at, barSec, beats){
      if(!pan || !spec || spec.pan === '0' || !(barSec > 0)) return;
      const h = spec.pan === 'b' ? beats : spec.pan === '1' ? 1 : .5, f = h / (2 * barSec);
      const O = lfos[lfos.length - 1];
      if(O && !O.dead && O.mode === spec.pan){ if(at >= O.t0 - 1e-6) O.o.frequency.setValueAtTime(f, Math.max(at, now())); return; }
      if(at < now() - .002) return;                               // too late for this line: the next bar starts it
      const phi = ((b * h / 2) % 1 + 1) % 1, o = c.createOscillator(), d = G(0);
      o.setPeriodicWave(lfoWave(phi)); o.frequency.value = f;
      // the width comes in over the first bar (at most 1 s), so the drone sets off from the middle, not with a jump
      d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(spec.pw, at + Math.min(1, barSec));
      o.connect(d).connect(pan.pan); o.start(at);
      lfos.push({ o, d, mode: spec.pan, t0: at, w: spec.pw });
    },
    // The groove stopped (or restarts): the drone glides back to the middle.
    panStop(){ for(const O of lfos) lfoEnd(O, now()); },
    // The groove's quarter note in seconds from `at` (groove.js, each bar line: ramps and glides move it). Echoes
    // already in flight bend a little as the time moves, as a tape echo's would.
    tempo(q, at, force){
      const changed = Math.abs(q - quarter) > 1e-6; quarter = q;
      const d = spec ? QUARTERS[spec.delay] : 0; if(!d || (!changed && !force)) return;
      const v = Math.min(3.9, q * d), t = Math.max(at || 0, now());
      for(const n of [dl, dr]){ if(force && !at){ setNow(n.delayTime, v); continue; } n.delayTime.cancelScheduledValues(t); n.delayTime.setTargetAtTime(v, t, .04); }
    },
    // Drums level changed: the compressor still hears the drums at full level.
    level(dvol){ if(!spec) return; const dv = Math.max(.01, +dvol || 0), p = COMP[spec.comp]; spec.dvol = +dvol; glide(cin.gain, 1 / dv, .05); if(p) glide(makeup.gain, dB(p.makeup) * dv, .05); },
    reduction: () => comp.reduction,
  };
  return fx;
}
