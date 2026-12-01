// Effects on the backing (Setup ▸ Groove ▸ Effects): compression on the drums, a reverb on the drums and the drone, and
// an echo on the drums in time with the groove. makeFx(c, out) builds them on any context (the live one now; an
// OfflineAudioContext can take the same graph for Save as audio later) and is driven by a plain spec (fxSpec reads S
// or a take-shaped copy). No DOM, no settings of its own.
//
//   drums ─┬─ bypass ──────────────┬─ post ─┬──────────────────────────────── out
//          └─ comp ─ makeup ───────┘        ├─ dsend ─ hp ─ lp ─ ping-pong delay ─ dwet ─┬─ out
//                                           │                                           └─ (into the reverb, as the drums are)
//          drone ───────────────────────────┼──────────────────────────────── out
//                                           └─ rsend (drums 1, drone .6) ─ convolver ─ rwet ─ out
//
// The click never goes through here: it stays dry, so the time stays clear.

// [value, label]: compression, reverb room, echo length (in quarter notes)
export const COMPS = [['0', 'Off'], ['1', 'Light'], ['2', 'Punchy']];
export const ROOMS = [['0', 'Off'], ['room', 'Room'], ['hall', 'Hall']];
export const DELAYS = [['0', 'Off'], ['8', '8th'], ['8d', 'Dotted 8th'], ['4', 'Quarter']];
export const FXDEFAULTS = { fxc:'0', fxr:'0', fxrl:'30', fxd:'0', fxdl:'30' };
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
const DRONE_SEND = .6, FEEDBACK = .38;
const dB = v => Math.pow(10, v / 20);

// Read the effects from S (Groove only: Breathe, Tune and Noise play dry) or from a take-shaped copy of it.
export function fxSpec(g){
  if(!g || g.mode !== 'groove') return null;
  const lvl = v => Math.max(0, Math.min(100, +v || 0)) / 100;
  return { comp: COMP[g.fxc] ? g.fxc : '0', room: ROOM[g.fxr] ? g.fxr : '0', rl: lvl(g.fxrl), delay: QUARTERS[g.fxd] ? g.fxd : '0', dl: lvl(g.fxdl), dvol: +g.dvol };
}
export const fxOn = spec => !!spec && (spec.comp !== '0' || spec.room !== '0' || spec.delay !== '0');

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

export function makeFx(c, out){
  const G = v => { const g = c.createGain(); g.gain.value = v; return g; };
  const drums = G(1), drone = G(1), bypass = G(1), cin = G(1), comp = c.createDynamicsCompressor(), makeup = G(0), post = G(1);
  drums.connect(bypass).connect(post); drums.connect(cin).connect(comp).connect(makeup).connect(post); post.connect(out); drone.connect(out);
  // the echo: a ping-pong pair (left, then right, then left …), filtered on the way in so the repeats sit behind the kit
  const dsend = G(0), hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), dl = c.createDelay(4), dr = c.createDelay(4);
  const fbA = G(FEEDBACK), fbB = G(FEEDBACK), fbLp = c.createBiquadFilter(), merge = c.createChannelMerger(2), dwet = G(1);
  hp.type = 'highpass'; hp.frequency.value = 280; lp.type = 'lowpass'; lp.frequency.value = 4500; fbLp.type = 'lowpass'; fbLp.frequency.value = 3500;
  post.connect(dsend).connect(hp).connect(lp).connect(dl);
  dl.connect(fbA).connect(dr); dr.connect(fbB).connect(fbLp).connect(dl);
  dl.connect(merge, 0, 0); dr.connect(merge, 0, 1); merge.connect(dwet).connect(out);
  // the reverb: built only once a room is chosen (a convolver costs the phone's CPU even when it hears silence)
  const rsend = G(1), rdrone = G(0), rdrums = G(0); post.connect(rdrums).connect(rsend); dwet.connect(rdrums); drone.connect(rdrone).connect(rsend);
  let conv = null, rwet = null, roomNow = '0', quarter = .5, spec = null;
  const now = () => c.currentTime;
  const glide = (p, v, tau = .08) => {
    const t = now();
    if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
    try{ p.setTargetAtTime(v, t + 1 / c.sampleRate, tau); }catch(e){}
  };
  const setNow = (p, v) => { p.cancelScheduledValues(0); p.value = v; };
  function room(name, level, instant){
    if(name !== roomNow){
      // a new room: a new convolver crossfades in (a convolver's buffer is set once), the old one rings out
      const old = conv, oldWet = rwet;
      if(old){ glide(oldWet.gain, 0, .15); setTimeout(() => { try{ rsend.disconnect(old); old.disconnect(); oldWet.disconnect(); }catch(e){} }, 3500); }
      conv = rwet = null;
      if(name !== '0'){ conv = c.createConvolver(); conv.normalize = false; conv.buffer = roomBuffer(c, name); rwet = G(0); rsend.connect(conv).connect(rwet).connect(out); }
      roomNow = name;
    }
    const on = name !== '0', w = on ? level * .6 : 0;
    if(instant){ setNow(rdrums.gain, on ? 1 : 0); setNow(rdrone.gain, on ? DRONE_SEND : 0); if(rwet) setNow(rwet.gain, w); }
    else { glide(rdrums.gain, on ? 1 : 0); glide(rdrone.gain, on ? DRONE_SEND : 0); if(rwet) glide(rwet.gain, w); }
  }
  const fx = {
    drums, drone,
    // Apply a spec (fxSpec; null = everything off). instant: before anything plays (an offline render, a fresh context).
    set(s, instant = false){
      spec = s;
      const k = s ? s.comp : '0', p = COMP[k], dv = s ? Math.max(.01, s.dvol || 0) : 1;
      if(p){ comp.threshold.value = p.thr; comp.knee.value = p.knee; comp.ratio.value = p.ratio; comp.attack.value = p.attack; comp.release.value = p.release; }
      // the compressed path and the plain one crossfade (a hard switch would jump in level mid-hit)
      const set = instant ? setNow : glide;
      set(bypass.gain, p ? 0 : 1); set(cin.gain, 1 / dv); set(makeup.gain, p ? dB(p.makeup) * dv : 0);
      room(s ? s.room : '0', s ? s.rl : 0, instant);
      const d = s ? QUARTERS[s.delay] : 0;
      set(dsend.gain, d ? 1 : 0); set(dwet.gain, d ? s.dl * 1.2 : 0);
      if(d) fx.tempo(quarter, 0, true);
    },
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
