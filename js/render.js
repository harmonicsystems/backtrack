// The offline renderer behind Save as audio: the backing rebuilt on an OfflineAudioContext from the same timeline as the
// live groove (drums, clicks, count-in, drop-outs, ramps and routines, a machine's beat, the drone and its moves, or
// Breathe's swell, cues and hum), then written to a 16-bit WAV and shared or downloaded.
// It reads a setup-shaped object (export.js takeOf(): the fields a take stored when BackTrack recorded), with bar
// `barIndex` placed at `alignSec` seconds into the render.
import { durs, droneAt, progCode, progEvery, progChord, synthVoicing, synthSpec, chordOf, sylAt, sylsIn } from './state.js';
import { makeBank } from './synth.js';
import { scheduleBreath } from './breath.js';
import { getBuf, getUrlBuf, clickAt, moveFade, moveStart } from './audio.js';
import { firstHit } from './groove.js';
import { setupOf, makeTimeline, scheduleClicks, restIn } from './timeline.js';
import { loadKit, scheduleBeat, beatOf } from './machine.js';
import { lineFor, scheduleBass, PC } from './bass.js';
import { arpFor, scheduleArp } from './arp.js';
import { makeFx, fxSpec, fxOn } from './fx.js';
import { makeVowel, vowelSpec } from './vowel.js';

const isIOS = 'standalone' in navigator;

// ---- one heavy render at a time: a long file's buffers run to hundreds of MB, and two at once can exhaust a phone ----
let renderQ = Promise.resolve();
export function serial(fn){ const p = renderQ.then(fn); renderQ = p.catch(() => {}); return p; }

// ---- the backing, rendered offline ----
// The drone offline. With a progression (map = the take's timeline and its T0), one segment per step, crossfaded on
// the bar lines like the live player; segments are scheduled a few seconds ahead of the render (suspend/resume), so
// only a few Wash recordings are decoded at a time (each is ~13 MB).
export async function washVoices(oc, take, total, out, map){
  if(take.dsrc === 'synth') return synthVoices(take, oc, total, out, map);
  const walks = map && map.tl.routine && map.tl.routine.to !== map.tl.routine.from;   // a routine's key walk moves the drone too
  if(map && (progCode(take) !== 'off' || walks)) return washSteps(oc, take, total, out, map);
  const buf = await getBuf('wash-' + take.key), XF = 4, rate = take.washRate || 1, dur = buf.duration / rate;
  const IN = Float32Array.from({length:32}, (_, i) => Math.sin(i / 31 * Math.PI / 2)), OUT = IN.slice().reverse();
  for(let t = 0; t < total; t += dur - XF){
    const s = oc.createBufferSource(), v = oc.createGain(), end = t + dur - XF;
    s.buffer = buf; s.playbackRate.value = rate; s.connect(v).connect(out);
    v.gain.setValueCurveAtTime(IN, t, t === 0 ? 1 : XF); v.gain.setValueCurveAtTime(OUT, end, XF);
    s.start(t); s.stop(end + XF);
  }
}
// The synth drone offline: the live bank itself (synth.js), fading in over a second like the Wash here, and with a
// progression stepping its pitch on the bar lines of the take's timeline, the same bars washSteps would cross.
function synthVoices(take, oc, total, out, map){
  const spec = synthSpec(take), tune = take.washRate || 1;
  const walks = map && map.tl.routine && map.tl.routine.to !== map.tl.routine.from;   // a routine's key walk moves it too
  if(!map || (progCode(take) === 'off' && !walks)){ makeBank(oc, out, spec, synthVoicing(-1, take, null, tune), 0, 1); return; }
  const { tl, T0 } = map, R = tl.routine;
  let b = Math.max(-1, tl.at(-T0).bar), d = droneAt(b, take, R), m = progChord(b, take);
  const bank = makeBank(oc, out, spec, synthVoicing(b, take, R, tune), 0, 1);
  for(b++; T0 + tl.barStart(b) < total; b++){
    const nd = droneAt(b, take, R), nm = progChord(b, take);            // a move: another root, or the same root changing its quality (F → F7)
    if(nd.key !== d.key || Math.abs(nd.rate - d.rate) > 1e-9 || nm !== m){ bank.set(synthVoicing(b, take, R, tune), T0 + tl.barStart(b)); d = nd; m = nm; }
  }
}
async function washSteps(oc, take, total, out, { tl, T0 }){
  const XF = 4, IN = Float32Array.from({length:32}, (_, i) => Math.sin(i / 31 * Math.PI / 2)), OUT = IN.slice().reverse(), every = progEvery(take);
  const same = (a, b) => a.key === b.key && Math.abs(a.rate - b.rate) < 1e-6, segs = [];
  let b = Math.max(-1, tl.at(-T0).bar), d = droneAt(b, take, tl.routine), from = 0, xin = 0;
  for(b++; T0 + tl.barStart(b) < total; b++){
    const nd = droneAt(b, take, tl.routine); if(same(nd, d)) continue;
    const t = T0 + tl.barStart(b), xs = moveFade(tl.barSecOf(b) * every);   // centred on the bar line, like the live move
    segs.push({ d, from, to:t, xin, xout:xs }); d = nd; from = t; xin = xs;
  }
  segs.push({ d, from, to:total, xin, xout:0 });
  const one = async s => {
    const buf = await getBuf('wash-' + s.d.key), rate = s.d.rate * (take.washRate || 1), dur = buf.duration / rate;
    const a = Math.max(0, moveStart(s.from, s.xin)), e = Math.min(total, s.to + s.xout / 2), sg = oc.createGain();
    sg.connect(out);
    if(s.xin){ sg.gain.setValueAtTime(0, a); sg.gain.setValueCurveAtTime(IN, a, s.xin); }
    if(s.xout) sg.gain.setValueCurveAtTime(OUT, moveStart(s.to, s.xout), s.xout);
    for(let t = a; t < e; t += dur - XF){
      const src = oc.createBufferSource(), v = oc.createGain(), end = t + dur - XF;
      src.buffer = buf; src.playbackRate.value = rate; src.connect(v).connect(sg);
      if(t === a) v.gain.setValueCurveAtTime(IN, t, s.from === 0 ? 1 : .01); else v.gain.setValueCurveAtTime(IN, t, XF);
      v.gain.setValueCurveAtTime(OUT, end, XF);
      src.start(t); src.stop(Math.min(end + XF, e + .05));
    }
  };
  const W = 6;                                             // seconds of drone scheduled ahead of the render
  let i = 0;
  const upTo = async limit => { while(i < segs.length && Math.max(0, moveStart(segs[i].from, segs[i].xin)) < limit) await one(segs[i++]); };
  if(!oc.suspend){ await upTo(Infinity); return; }       // (no suspend: everything up front)
  await upTo(W);
  for(let T = W; T < total; T += W) oc.suspend(T).then(async () => { try{ await upTo(T + W + 1); }catch(e){} oc.resume(); });
}
async function breathBacking(oc, take, total){
  const lp = oc.createBiquadFilter(), amp = oc.createGain(), cues = oc.createGain(), hum = oc.createGain(), g = oc.createGain();
  lp.type = 'lowpass'; lp.Q.value = .5; g.gain.value = take.wvol;
  g.connect(lp).connect(amp).connect(oc.destination); cues.connect(oc.destination); hum.connect(oc.destination);
  scheduleBreath({ ctx:oc, lp:lp.frequency, amp:amp.gain, cues, hum },
                 { t0: take.alignSec, d: durs(take.pattern), swell: take.swell, bsound: take.bsound, bcue: take.bcue, key: take.key, tune: take.washRate || 1 }, 0, total);
  if(take.bsound === 'wash' && take.wvol > 0) await washVoices(oc, take, total, g);
}
// The same timeline as the live groove, placed so that bar `barIndex` lands at `alignSec` of the render; drums,
// rate steps, drop-outs, count-in and clicks all come from it, so the rebuilt backing can't drift from what was heard.
export async function backing(oc, take, total){
  if(take.mode === 'breathe') return breathBacking(oc, take, total);
  const tl = makeTimeline(setupOf(take)), s = tl.setup, A = take.alignSec, B = take.barIndex, T0 = A - tl.barStart(B), tAt = b => T0 + tl.barStart(b);
  const lastBar = tl.at(Math.max(0, total - T0)).bar + 1;
  // the effects (fx.js), as live: the drums and a machine's beat through compression, echo and reverb, the drone through
  // its tape, pan and reverb, tape on the whole track over both; the click and the bass stay dry. Groove only (fxSpec).
  const spec = fxSpec(take), fx = fxOn(spec) || (spec && spec.pan !== '0') ? makeFx(oc, oc.destination) : null;
  const drumsTo = fx ? fx.drums : oc.destination, droneTo = fx ? fx.drone : oc.destination;
  if(fx){
    const quarterOf = b => tl.pulseSecOf(b) * (tl.meter.compound ? 2 : 1);   // (groove.js's: the echo's time)
    fx.set(spec, true); fx.tempo(quarterOf(0), 0, true); fx.run(true, true);
    for(let b = take.countin ? -1 : 0; b <= lastBar; b++){
      const t = tAt(b);
      if(b > 0) fx.tempo(quarterOf(b), t);                     // the echo keeps time through ramps and glides
      fx.panBar(b, t, tl.barSecOf(b), tl.meter.beats.length);  // the pan reaches its side on each bar line
    }
  }
  // drums, from the right place in the loop, with the take's drop-outs. A routine's glide switches loops at bar
  // lines: one source per run of bars on the same loop, each starting at its own bar, crossfaded over the 12 ms
  // before the line (as live: groove.js switchLoop).
  if(s.sound === 'drums' && take.dvol > 0){
    const g = oc.createGain(); g.gain.value = take.dvol; g.connect(drumsTo);
    const tau0 = Math.max(0, tAt(0)), p = tl.at(tau0 - T0), XF = .012;
    let b = Math.max(0, p.bar), from = tau0, frac = p.frac, lead = 0;   // lead: the crossfade's seconds before the bar line
    while(b <= lastBar){
      const loop = tl.loopOf(b) || take.bpm; let e = b + 1; while(e <= lastBar && (tl.loopOf(e) || take.bpm) === loop) e++;   // bars [b, e) on this loop
      const buf = await getBuf('drums-' + loop), src = oc.createBufferSource(), mute = oc.createGain(), xf = oc.createGain();
      src.buffer = buf; src.loop = true; src.loopStart = firstHit(buf); src.loopEnd = src.loopStart + s.bars * 240 / loop;
      let rate = tl.tempoOf(b) / loop; src.playbackRate.value = rate;
      src.connect(mute).connect(xf).connect(g);
      if(lead){ xf.gain.setValueAtTime(0, from - lead); xf.gain.linearRampToValueAtTime(1, from); }
      src.start(from - lead, Math.max(0, src.loopStart + ((b % s.bars) + frac) * 240 / loop - lead * rate));
      let pv = restIn(s.drop, b) ? 0 : 1; mute.gain.setValueAtTime(pv, 0);
      for(let k = b + 1; k < e; k++){
        const t = tAt(k), v = restIn(s.drop, k) ? 0 : 1, r = tl.tempoOf(k) / loop;
        if(v !== pv && t > .01){ mute.gain.setValueAtTime(pv, t - .008); mute.gain.linearRampToValueAtTime(v, t); }
        pv = v;
        if(r !== rate && t >= 0) src.playbackRate.setValueAtTime(r, t);
        rate = r;
      }
      if(e <= lastBar){ const t = tAt(e); lead = Math.min(XF, Math.max(0, t)); xf.gain.setValueAtTime(1, t - lead); xf.gain.linearRampToValueAtTime(0, Math.max(.001, t)); src.stop(t + .03); }
      b = e; from = tAt(e); frac = 0;
    }
  }
  // the click track (and the count-in if the take began with one), at the click volume of the day
  const cg = oc.createGain(); cg.gain.value = s.cvol; cg.connect(oc.destination);
  const from = take.countin ? Math.max(-1, tl.at(-T0).bar) : Math.max(0, tl.at(-T0).bar);
  scheduleClicks({ t0:T0, min:0, max:total, click:(t, f, l) => clickAt(oc, cg, t, f, l) }, tl, from, lastBar + 1);
  // a drum machine's beat (machine.js), at the drums' level of the day
  if(s.beat && take.dvol > 0){
    const kit = await loadKit(s.kit, getUrlBuf), mg = oc.createGain(); mg.gain.value = take.dvol; mg.connect(drumsTo);
    scheduleBeat({ c:oc, dest:mg, t0:T0, kit, open:[], min:0, max:total }, tl, Math.max(0, tl.at(-T0).bar), lastBar + 1);
  }
  // the bass line (bass.js), on the chords of the take's progression, at the bass level of the day
  const L = lineFor(take);
  if(L && take.bvol > 0){
    const bg = oc.createGain(); bg.gain.value = take.bvol; bg.connect(oc.destination);
    scheduleBass({ c:oc, dest:bg, t0:T0, line:L, swing: s.beat ? beatOf(s.beat).swing : 50, rest: b => restIn(s.drop, b), min:0, max:total,
      chordAt: b => ({ pc: PC[droneAt(b, take, tl.routine).note], iv: chordOf(progChord(b, take))[2] }),
      hz: m => 440 * Math.pow(2, (m - 69) / 12) * (take.washRate || 1) }, tl, Math.max(0, tl.at(-T0).bar), lastBar + 1);
  }
  // the arpeggio (arp.js), on the same chords, through the drone's effects as live, at its level of the day
  const AR = arpFor(take, tl.meter);
  if(AR && take.avol > 0){
    const ag = oc.createGain(); ag.gain.value = take.avol; ag.connect(droneTo);
    scheduleArp({ c:oc, dest:ag, t0:T0, arp:AR, swing: s.beat ? beatOf(s.beat).swing : 50, rest: b => restIn(s.drop, b), min:0, max:total,
      pure: take.wash === 'on' && take.dsrc === 'synth' && take.stemp !== 'even',
      chordAt: b => ({ pc: PC[droneAt(b, take, tl.routine).note], iv: chordOf(progChord(b, take))[2] }),
      hz: m => 440 * Math.pow(2, (m - 69) / 12) * (take.washRate || 1) }, tl, Math.max(0, tl.at(-T0).bar), lastBar + 1);
  }
  // the drone, crossfaded into itself like the live player
  if(take.wash === 'on' && take.wvol > 0){ const g = oc.createGain(); g.gain.value = take.wvol;
    const vs = vowelSpec(take); if(vs){ const v = makeVowel(oc, false, .15 * take.wvol); v.set(vs, true); g.connect(v.input); v.out.connect(droneTo);   // the vowel, as live
      if(vs.sol){                                                     // sung syllables (solfège or your own), as groove.js sings them live
        const b0 = Math.max(0, tl.at(-T0).bar); v.hold(sylAt(b0, take, tl.routine, b0), take.voice);
        for(let b = b0; T0 + tl.barStart(b) < total; b++)
          for(const x of sylsIn(b, take, tl.routine, b0, tl)) v.say(x.syl, T0 + tl.barStart(b) + x.at, x.room, take.voice); }
    } else g.connect(droneTo);
    await washVoices(oc, take, total, g, { tl, T0 }); }
}
// ---- export: 16-bit WAV files, built in parts (no single giant buffer), then shared or downloaded ----
function wavHeader(chs, sr, bytes){
  const dv = new DataView(new ArrayBuffer(44)), str = (o, s) => { for(let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, chs, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * chs * 2, true);
  dv.setUint16(32, chs * 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, bytes, true);
  return dv;
}
// `from` skips frames at the start (a render's pre-roll), `gain` scales on the way (a file's normalisation).
export function mixWav(buf, name, from = 0, gain = 1){
  const chs = buf.numberOfChannels, len = buf.length - from, data = [...Array(chs)].map((_, c) => buf.getChannelData(c)), parts = [wavHeader(chs, buf.sampleRate, len * chs * 2)];
  for(let a = 0; a < len; a += buf.sampleRate){                    // one second at a time
    const b = Math.min(len, a + buf.sampleRate), part = new Int16Array((b - a) * chs);
    for(let i = a, o = 0; i < b; i++) for(let c = 0; c < chs; c++) part[o++] = Math.max(-1, Math.min(1, data[c][from + i] * gain)) * 32767;
    parts.push(part);
  }
  return new File(parts, name, { type:'audio/wav' });
}
// Chrome (Android/desktop) refuses to share more than 50 MiB; larger files, or no share sheet at all, download instead.
export async function shareFile(file){
  const fits = isIOS || file.size <= 50 * 1024 * 1024;
  if(fits && navigator.canShare && navigator.canShare({ files:[file] })){ await navigator.share({ files:[file], title:file.name }); return 'shared'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000); return 'downloaded';
}
