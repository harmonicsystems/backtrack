// Save as audio: the setup on screen rendered offline to a WAV file for the share sheet (Files, AirDrop, another app,
// a speaker). Groove goes through the offline backing (render.js), so a file sounds like the app: the count-in if there
// is one, then the minutes, ending as a session does, on the 4-bar phrase line nearest them, fading over min(1.5 s, the
// last bar). Peaks are brought to −1 dBFS. Noise is whole buffer periods at the app's level (noise.js), so the file
// loops seamlessly in a player that repeats it (not with a drone or a breath). Loaded only when someone taps Save as audio.
import { S, tuning, walkOf, noiseTo } from './state.js';
import { renderRate } from './audio.js';
import { setupOf, makeTimeline } from './timeline.js';
import { backing, mixWav, serial, washVoices } from './render.js';
import { renderNoise } from './noise.js';
import { FXDEFAULTS } from './fx.js';
export { shareFile } from './render.js';

const LEAD = .2, TOP = .891;                      // a moment of silence before the first sound; −1 dBFS

// What the backing renderer reads (the fields a take used to store), for Groove's setup on screen.
function takeOf(sr){
  const g = { sound:S.sound, bpm:+S.bpm, fine:S.fine, bars:S.bars, meter:S.meter, group:S.group, click:S.click, csub:S.csub, cells:S.cells,
              drop:S.drop, ramp:S.ramp, countin:S.countin === '1', beat:S.beat, kit:S.kit };
  // a routine (Arrive) fitted to the file: the glide and the walk span its minutes
  const routine = S.tobpm || S.tokey ? { bpm: S.tobpm ? +S.tobpm : null, from:0, to: walkOf(S) } : null;
  return { ...g, mode:S.mode, key:S.key, cvol:+S.cvol, dvol: S.sound === 'drums' || S.beat ? +S.dvol : 0, wvol:+S.wvol, washRate:tuning(), routine,
    wash:S.wash, prog:S.prog, pbars:S.pbars, pcust:S.pcust, pname:S.pname, lscale:S.lscale, lspan:S.lspan,
    dsrc:S.dsrc, snotes:S.snotes, stone:S.stone, soct:S.soct, stemp:S.stemp,
    bass:S.bass, bvol:+S.bvol, arp:S.arp, arate:S.arate, aoct:S.aoct, avol:+S.avol, vowel:S.vowel, vf:S.vf, vpat:S.vpat, vper:S.vper, voice:S.voice,
    ...Object.fromEntries(Object.keys(FXDEFAULTS).map(k => [k, S[k]])),   // the effects, the drone's pan and tape (fx.js fxSpec: Groove only)
    noise: S.nlay === '1' ? { ...S } : null, nvol:+S.nvol,           // Noise under the groove
    barIndex:0, alignSec:LEAD, sr };
}
// Where the file ends and how long its fade is. With a count-in, bar 0's downbeat (alignSec) comes one bar later.
function ending(take, min){
  const L = min * 60;
  if(take.routine) take.routine.sec = Math.max(1, L - LEAD - (take.countin ? 240 / take.bpm : 0));   // arrive on the minute
  const tl = makeTimeline(setupOf(take));
  if(take.countin) take.alignSec = LEAD + tl.barSecOf(0);
  const bar = Math.max(4, Math.round(tl.barAtOrAfter(L - take.alignSec) / 4) * 4);      // the 4-bar phrase line nearest the minutes
  return { end: take.alignSec + tl.barStart(bar), fade: Math.min(1.5, tl.barSecOf(bar - 1)) };
}
function peakOf(buf, from){
  let p = 0;
  for(let c = 0; c < buf.numberOfChannels; c++){ const d = buf.getChannelData(c); for(let i = from; i < d.length; i++){ const a = Math.abs(d[i]); if(a > p) p = a; } }
  return p || 1;
}
function fadeOut(buf, a, b){                      // linear, like a session's end, and silence after it
  const i0 = Math.max(0, Math.floor(a * buf.sampleRate)), i1 = Math.min(buf.length, Math.round(b * buf.sampleRate));
  for(let c = 0; c < buf.numberOfChannels; c++){
    const d = buf.getChannelData(c);
    for(let i = i0; i < i1; i++) d[i] *= (i1 - i) / (i1 - i0);
    d.fill(0, i1);
  }
}

// The setup as a WAV File, `min` minutes long (Noise: the nearest whole number of buffer periods). progress(f) hears how
// far the render is (0…1). The settings are read now; renders run one at a time.
export function renderSetup(min, name, progress){
  const sr = renderRate(), noise = S.mode === 'noise' ? { ...S } : null, take = noise ? null : takeOf(sr);
  const tick = (oc, total) => {                   // progress stops at 5.37 s, 10.37 s… (the drone's own stops are at multiples of 6 s)
    if(progress && oc.suspend) for(let t = 5.37; t < total; t += 5) oc.suspend(t).then(() => { progress(t / total); oc.resume(); });
  };
  return serial(async () => {
    if(noise){
      // the drone under the noise at its balance with it (the noise renders at the app's level before its own slider)
      const drone = noise.ndrone !== 'off' && +noise.ndvol > 0 ? async (oc, total, out) => {
        const g = oc.createGain(); g.gain.value = +noise.ndvol / Math.max(.05, +noise.nvol); g.connect(out);
        await washVoices(oc, { ...noise, dsrc:'wash', washRate: tuning() }, total, g); } : null;
      const { buf, from } = await renderNoise(noise, min, sr, tick, noiseTo(noise), drone);
      return mixWav(buf, name, from, Math.min(1, TOP / peakOf(buf, from)));   // the app's level, only kept from clipping
    }
    const { end, fade } = ending(take, min), total = end + .05, oc = new OfflineAudioContext(2, Math.ceil(total * sr), sr);
    await backing(oc, take, total);
    tick(oc, total);
    const buf = await oc.startRendering();
    fadeOut(buf, end - fade, end);
    return mixWav(buf, name, 0, Math.min(8, TOP / peakOf(buf, 0)));
  });
}
