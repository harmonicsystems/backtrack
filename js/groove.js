// The groove: the drum loop (or the click alone), its clock, and the bar scheduler (drop-outs, rate steps, clicks).
import { S, droneAt, progCode, progEvery, progChord, washWanted, chordOf, tuning, sylAt, sylsIn } from './state.js';
import { ctx, bus, getBuf, getUrlBuf, clickAt, clickDest, machDest, bassDest, newBassBus, arpDest, newArpBus, newClickBus, dropClickBus, washTo, washStart, washStop, movePending, droneNow, emit, fxTempo, fxPanBar, fxPanStop, fxRun, vowelSay, vowelHold, vowelHush } from './audio.js';
import { setupOf, makeTimeline, scheduleClicks, restIn, rampString } from './timeline.js';
import { loadKit, scheduleBeat, beatOf } from './machine.js';
import { lineFor, scheduleBass, PC } from './bass.js';
import { arpFor, scheduleArp } from './arp.js';
import { syncBegin, syncSample, syncOffset, syncKeep } from './sync.js';

// t0 is bar 0's downbeat in ctx time; tl (the timeline) turns bars and cells into seconds from t0 and back.
// live: the groove is on the clock (false when stopped, or when the loop couldn't load). endBar: the scheduler puts
// nothing on the clock from this bar on (a session length). beatSec/barSec/rate: the current bar's, for the lab.
// firstBar: the first bar played (0, or with Sync a bar of today's shared grid); sync: { epoch, nudge() } while synced.
export const clock = { t0:0, tl:null, countBars:0, firstBar:0, sync:null, endBar:Infinity, live:false, loopBars:16, beatSec:.625, barSec:2.5, rate:1 };

let src = null, out = null, schedTimer = 0, scheduled = 0;   // scheduled = bars whose events are already on the clock
const muteAt = new Map();                                     // bar → drum level scheduled for it (1 playing, 0 drop-out)
// A routine's glide crosses loops: curLoop is the recording playing (its bpm), prep the next one decoding ahead.
let curLoop = 0, prep = null, lastRate = 0;
// The groove's settings: S (grooveStart's g; Tune's drums passed their own until v124).
let G = S;

export const barIsRest = bar => restIn(G.drop, bar);

// The Gap (gate.js, the Desk's fourth place) is told about every bar as it goes on the clock, and about the stop: which
// layers sound in a bar and when its question is read are then as exact as the notes, screen locked or not. barAgain: the
// bars already on the clock from `from` on, told once more (its plan changed).
let barHook = null;
export const setBarHook = h => { barHook = h; };
const tellBar = b => { if(barHook && G === S && S.mode === 'groove') barHook.bar(b, clock.t0 + clock.tl.barStart(b), clock.tl); };
export function barAgain(from){ if(clock.live) for(let b = Math.max(from, clock.firstBar); b < scheduled; b++) tellBar(b); }

// The first hit is found in the decoded audio so AAC encoder padding can't drift the downbeat.
export function firstHit(buf){
  const d = buf.getChannelData(0), n = Math.min(d.length, buf.sampleRate / 5); let peak = 0;
  for(let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  for(let i = 0; i < n; i++) if(Math.abs(d[i]) > peak * .2) return i / buf.sampleRate;
  return 0;
}

// The groove's quarter note at bar b, for the echo (fx.js): the pulse in x/4, two pulses in x/8.
const quarterOf = (tl, b) => tl.pulseSecOf(b) * (tl.meter.compound ? 2 : 1);
const liveT = () => ({ t0: clock.t0, click: (t, f, l) => clickAt(ctx, clickDest(), t, f, l) });
// A drum machine (machine.js): the loaded machine, and one clock object kept across passes, so a closed hat can choke
// an open hat scheduled in an earlier pass.
let mk = null; const mT = { open:[] };
const liveM = tl => Object.assign(mT, { c:ctx, dest:machDest(), t0:clock.t0, kit: mk && mk.id === tl.setup.kit ? mk.kit : null });
// The bass (bass.js): Groove's own line, on the chord the drone's progression has for each bar.
const bassOn = () => G === S && S.mode === 'groove' && !!lineFor(S);
const liveB = tl => ({ c:ctx, dest:bassDest(), t0:clock.t0, line:lineFor(S), swing: tl.setup.beat ? beatOf(tl.setup.beat).swing : 50, rest:barIsRest,
  chordAt: b => ({ pc: PC[droneAt(b, S, walk()).note], iv: chordOf(progChord(b, S))[2] }), hz: m => 440 * Math.pow(2, (m - 69) / 12) * tuning() });
// The line, the key or the chords changed mid-session: the bass already on the clock goes at the next bar line, and the
// bars from there are put on again with what's set now.
export function bassRefresh(){
  if(!clock.live || !clock.tl || G !== S) return;
  const tl = clock.tl, from = Math.max(0, tl.at(ctx.currentTime - clock.t0).bar + 1);
  newBassBus(clock.t0 + tl.barStart(from));
  if(bassOn() && from < scheduled) scheduleBass(liveB(tl), tl, from, scheduled);
  arpRefresh();
}
// The arpeggio (arp.js): Groove's own, on the same chords as the bass; the drone's Pure tuning when the Synth plays Pure.
const arpOn = tl => G === S && S.mode === 'groove' && !!arpFor(S, tl.meter);
const liveA = tl => ({ c:ctx, dest:arpDest(), t0:clock.t0, arp:arpFor(S, tl.meter), swing: tl.setup.beat ? beatOf(tl.setup.beat).swing : 50, rest:barIsRest,
  pure: washWanted() && S.dsrc === 'synth' && S.stemp !== 'even', chordAt: liveB(tl).chordAt, hz: liveB(tl).hz });
// The pattern, rate, range or chords changed mid-session: as the bass, from the next bar line.
export function arpRefresh(){
  if(!clock.live || !clock.tl || G !== S) return;
  const tl = clock.tl, from = Math.max(0, tl.at(ctx.currentTime - clock.t0).bar + 1);
  newArpBus(clock.t0 + tl.barStart(from));
  if(arpOn(tl) && from < scheduled) scheduleArp(liveA(tl), tl, from, scheduled);
}
// The machine (or the beat) changed mid-session: load it if it's new, then play it from the next bar line.
export async function machineChange(onUnavailable){
  if(!clock.live || !G.beat || !mk) return;
  const previous = mk, id = G.kit, k = await loadKit(id, getUrlBuf);
  // A new session or a later choice may have taken over while the samples loaded.
  if(!clock.live || mk !== previous || G.kit !== id) return;
  if(!k.count){ onUnavailable?.(previous.id); return; }
  mk = { id, kit:k };
  rescheduleFromNextBar();
}

// ---- a drone progression (progCode(S)): the Wash moves on bar b's line
//      exactly when bar b's drone differs from bar b−1's. Each bar is issued once (a pattern change mid-session
//      reschedules bars, and must not move the drone twice). ----
const droneIssued = new Set();
const walking = () => !!(clock.tl && clock.tl.routine && clock.tl.routine.to !== clock.tl.routine.from);   // a routine's key walk
const moving = () => G === S && S.mode === 'groove' && (progCode(S) !== 'off' || walking()) && washWanted();
export const walk = () => clock.tl ? clock.tl.routine : null;   // the session's routine (the walk for droneAt), if any
// The key or the drone changed mid-session: issue the moves again for the bars already on the clock (washStart has just
// put the current bar's drone back; the moves it queued before were dropped with the old drone).
export function droneRefresh(){
  droneIssued.clear();
  if(!clock.live || !clock.tl) return;
  const now = clock.tl.at(ctx.currentTime - clock.t0).bar;
  for(let b = Math.max(1, now + 1); b < scheduled; b++) droneBar(b);
  sylRefresh();                                                   // the syllables are the steps' own
  bassRefresh();                                                  // the bass follows the same chords
}
const sameDrone = (a, b) => a.key === b.key && Math.abs(a.rate - b.rate) < 1e-6;
function droneBar(b){
  if(b <= 0 || droneIssued.has(b) || !moving()) return;
  const d = droneAt(b, S, walk());
  // a move: another root, or (the Synth, which can play it) the same root turning major or minor (Fm → F)
  if(sameDrone(d, droneAt(b - 1, S, walk())) && (S.dsrc !== 'synth' || progChord(b) === progChord(b - 1))) return;
  droneIssued.add(b);
  washTo(d.key, d.rate, clock.t0 + clock.tl.barStart(b), clock.tl.barSecOf(b) * progEvery(S), b, walk());
}

// ---- Sung syllables on the drone (Vowel ▸ Solfège, or Your syllables): each step sings its solfège, or your own
//      syllables go round a beat or a step at a time; the vowel lands on its beat and the consonant just before it
//      (vowel.js say(); state.js sylsIn() says what's sung where). Groove only, with the drone playing. ----
const sylIssued = new Set();
const singing = () => G === S && S.mode === 'groove' && (S.vowel === 'sol' || S.vowel === 'pat') && washWanted();
function sylBar(b){
  if(!singing() || sylIssued.has(b)) return;
  sylIssued.add(b);
  const tl = clock.tl, t = clock.t0 + tl.barStart(b), soon = ctx ? ctx.currentTime + .05 : 0;
  for(const x of sylsIn(b, S, tl.routine, clock.firstBar, tl)) if(t + x.at > soon) vowelSay(x.syl, t + x.at, x.room);
}
// The vowel setting, the voice, the key or the steps changed mid-session: the bar sounding takes its syllable's vowel,
// and what's still to come in it and in the bars already on the clock sings again.
export function sylRefresh(){
  sylIssued.clear();
  if(!clock.live || !clock.tl || !singing()) return;
  const now = Math.max(clock.firstBar - 1, clock.tl.at(ctx.currentTime - clock.t0).bar);
  vowelHold(sylAt(Math.max(now, clock.firstBar), S, clock.tl.routine, clock.firstBar));
  if(now >= clock.firstBar) sylBar(now);
  for(let b = now + 1; b < scheduled; b++) sylBar(b);
}

// One looping source (or none: the click alone). Loop points come from the tempo, not the file edges.
// isCurrent() is checked after the (possibly slow) load: a stop or restart meanwhile means this start is stale.
// extra: a routine's fields for the session ({ routine, bpm }: app.js), laid over g for the timeline only.
// sync: { nudge() } (ms) to play on the wall clock's shared grid (sync.js) with a steady tempo, joining on its next bar line.
export async function grooveStart(isCurrent, g = S, extra = null, sync = null){
  G = g;
  const drums = g.sound !== 'click', src0 = () => extra ? { ...g, ...extra } : g;
  let buf = null, loop0 = drums ? setupOf(src0()).loop : 0;
  if(drums){ try{ buf = await getBuf('drums-' + loop0); }catch(e){ return false; } }
  const s0 = drums ? null : setupOf(src0());
  const k = s0 && s0.beat ? await loadKit(s0.kit, getUrlBuf) : null;
  if(!isCurrent() || (k && !k.count)) return false;   // stopped, restarted, or offline before the first play
  mk = k ? { id:s0.kit, kit:k } : null;
  const setup = setupOf(src0()), tl = makeTimeline(setup);   // read after the load: a pattern changed while the loop loaded counts
  clock.tl = tl; clock.loopBars = setup.bars; clock.countBars = +g.countin; clock.endBar = Infinity;
  clock.rate = tl.rateOf(0); clock.beatSec = tl.pulseSecOf(0); clock.barSec = tl.barSecOf(0);
  curLoop = loop0; prep = null; lastRate = 0; mT.open = [];
  if(drums){
    src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = tl.tempoOf(0) / loop0;
    src.loopStart = firstHit(buf); src.loopEnd = src.loopStart + setup.bars * 240 / loop0;   // buffer seconds, pre-rate
    out = ctx.createGain(); src.connect(out).connect(bus.drums);   // per-loop gain: drop-outs and the stop fade live here
  } else { src = null; out = null; }
  newClickBus(); fxTempo(quarterOf(tl, 0), 0);
  clock.sync = null; clock.firstBar = 0;
  if(sync){
    // bar 0 is the epoch's line: t0 is in the past, and the groove joins on the first bar line its count-in can reach
    // a fresh context's first timestamps run ~20 ms off (measured in Chromium): a third of a second of them, the last kept
    const epoch = syncBegin();
    for(let i = 0; i < 8; i++){
      await new Promise(r => setTimeout(r, 40));
      if(!isCurrent()) return false;    // don't add old samples to a new session's clock
      syncSample(epoch);
    }
    syncKeep(4);
    const off = syncOffset();
    if(off != null){
      clock.t0 = off + sync.nudge() / 1000; clock.sync = { epoch, nudge: sync.nudge };
      clock.firstBar = Math.max(1, tl.barAtOrAfter(ctx.currentTime + .25 + clock.countBars * tl.barSecOf(0) - clock.t0));
    }
  }
  if(!clock.sync) clock.t0 = ctx.currentTime + .1 + clock.countBars * tl.barSecOf(0);
  const fb = clock.firstBar, start = clock.t0 + tl.barStart(fb), bsec = tl.barSecOf(fb);
  fxPanStop();                                                     // the drone's pan starts again on this session's bars
  fxRun(true);                                                     // and the tape hisses while it plays
  if(clock.countBars) fxPanBar(fb - 1, start - bsec, bsec, tl.meter.beats.length);
  if(src) src.start(start, src.loopStart + (fb % setup.bars) * 240 / loop0);
  scheduleClicks({ t0: start, click: liveT().click }, tl, -clock.countBars, 0);   // the count-in: one bar of the meter's pulses
  // a settings restart keeps the drone flowing: if a progression left it elsewhere (or on home's root, but minor where
  // home is major), it comes back to the first step with the first bar line
  droneIssued.clear(); sylIssued.clear(); clock.live = true;
  if(singing()){ vowelHush(); vowelHold(sylAt(fb, S, tl.routine, fb)); }               // the count-in holds the first syllable's vowel                          // (live before the drone is touched: its hooks read the bar from the clock)
  const home = droneAt(fb - 1, S, tl.routine), now = droneNow();
  if(moving() && now){
    // a move still scheduled on the old bar lines would land in this count-in and stay for the whole first step
    // (measured: Root ↔ 4th restarted a bar before its move played F where C was due): the drone starts again instead
    if(movePending()){ washStop(.3); washStart(.3); }
    else if(!sameDrone(now, home) || (S.dsrc === 'synth' && (now.q || '') !== progChord(fb - 1))) washTo(home.key, home.rate, ctx.currentTime + .1, tl.barSecOf(0) * progEvery(S), fb - 1, tl.routine);
  }
  scheduled = fb; muteAt.clear(); scheduleAhead();
  return true;
}
// A glide's next loop, decoded ahead of its bar line.
function prepLoop(bpm){
  const p = prep = { bpm, buf:null };
  getBuf('drums-' + bpm).then(b => { if(prep === p) p.buf = b; }, () => { if(prep === p) prep = null; });
}
// Switch to the loop bar b wants, on its bar line at t: a 12 ms crossfade ending on the line, the new recording
// coming in under the old one's last beat from its own bar (b mod the loop's bars, so the phrase keeps its place),
// its downbeat landing on the line at full level. The new per-loop gain ends the crossfade at the old one's level;
// the drop-out code then ramps it for bar b as usual.
export const XF = .012;
function switchLoop(b, t, now, buf, bpm){
  const tl = clock.tl, bars = tl.setup.bars, old = src, oldOut = out, lv = muteAt.has(b - 1) ? muteAt.get(b - 1) : 1;
  src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  src.loopStart = firstHit(buf); src.loopEnd = src.loopStart + bars * 240 / bpm;
  const rate = src.playbackRate.value = tl.tempoOf(b) / bpm, s = Math.max(t - XF, now);
  out = ctx.createGain(); out.gain.setValueAtTime(0, s); out.gain.linearRampToValueAtTime(lv, Math.max(t, s + .002)); src.connect(out).connect(bus.drums);
  src.start(s, Math.max(0, src.loopStart + (b % bars) * 240 / bpm - (t - s) * rate));
  oldOut.gain.setValueAtTime(lv, s); oldOut.gain.linearRampToValueAtTime(0, Math.max(t, s + .002));
  try{ old.stop(Math.max(t, now) + .03); }catch(e){}
  setTimeout(() => { try{ oldOut.disconnect(); }catch(e){} }, Math.max(0, t - now) * 1000 + 500);
  curLoop = bpm; prep = null;
  emit('loop', { bar:b, bpm, tempo: tl.tempoOf(b) });
}

// Fade out over 40 ms instead of cutting (an instant stop mid-hit is an audible pop).
export function grooveStop(){
  if(barHook && clock.live) barHook.stop();
  clearInterval(schedTimer); dropClickBus(); clock.live = false; clock.sync = null; G = S; prep = null; mT.open = [];
  fxPanStop(); sylIssued.clear(); vowelHush();                     // nothing sung after the stop (a restart sings again)
  if(!src) return;
  const s = src, o = out, g = out.gain, now = ctx.currentTime; src = null; out = null;
  if(ctx.state !== 'running'){ try{ s.stop(); }catch(e){} o.disconnect(); return; }   // paused: already silent, and a fade would only play on the next resume
  if(g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
  g.linearRampToValueAtTime(0, now + .04);
  try{ s.stop(now + .06); }catch(e){}
}

// Every 250 ms, put the next ~2 bars of events on the audio clock: drop-out mutes, the ramp's rate steps, the clicks.
function scheduleAhead(){
  clearInterval(schedTimer);
  const step = () => {
    const tl = clock.tl, now = ctx.currentTime;
    // a glide's next loop decodes a few bars ahead of the line it's needed on
    if(src && tl.routine && !prep) for(let b = scheduled; b < scheduled + 6; b++) if(tl.loopOf(b) !== curLoop){ prepLoop(tl.loopOf(b)); break; }
    // Sync: measure again, and if this device has drifted from the wall clock's grid (or the Nudge moved), the next
    // bar to schedule lands where it should; the loop restarts there in place with switchLoop's 12 ms crossfade.
    let fix = 0;
    if(clock.sync){
      syncSample(clock.sync.epoch);
      const off = syncOffset(); if(off != null){ const err = off + clock.sync.nudge() / 1000 - clock.t0; if(Math.abs(err) > .002) fix = err; }
    }
    while(scheduled < clock.endBar && clock.t0 + tl.barStart(scheduled) < now + 2 * tl.barSecOf(scheduled)){
      const b = scheduled;
      let switched = false;
      if(fix){
        clock.t0 += fix; emit('sync', { bar:b, ms: Math.round(fix * 1e4) / 10 }); fix = 0;
        if(src){ switchLoop(b, clock.t0 + tl.barStart(b), now, src.buffer, curLoop); switched = true; }
      }
      const t = clock.t0 + tl.barStart(b);
      if(src && !switched && b > 0 && tl.loopOf(b) !== curLoop){           // the glide crosses into another loop on this bar line
        const want = tl.loopOf(b);
        if(!prep || prep.bpm !== want) prepLoop(want);
        if(prep.buf){ switchLoop(b, t, now, prep.buf, want); switched = true; }
        else if(t - now > .3 * tl.barSecOf(b)) break;         // not decoded yet: wait for the next pass (250 ms)
        // (too late: this bar keeps the old loop, stretched a little further; the next bar line tries again)
      }
      if(out){
        // drop-out edges ramp over 8 ms ending on the bar line, instead of stepping (a step is a click)
        const v = barIsRest(b) ? 0 : 1, pv = muteAt.has(b - 1) ? muteAt.get(b - 1) : 1; muteAt.set(b, v); muteAt.delete(b - 3);
        if(v !== pv){ const s = Math.max(t - .008, now); out.gain.setValueAtTime(pv, s); out.gain.linearRampToValueAtTime(v, Math.max(t, s + .002)); }
      }
      // a ramp step (or a glide's bar) lands on the bar line, so the loop's position stays locked to the timeline
      const rate = src ? tl.tempoOf(b) / curLoop : 1;
      if(src && (b === 0 || switched || rate !== lastRate)) src.playbackRate.setValueAtTime(rate, Math.max(t, now));
      lastRate = rate;
      scheduleClicks(liveT(), tl, b, b + 1);
      fxTempo(quarterOf(tl, b), t);                              // the echo keeps time through ramps and glides
      fxPanBar(b, t, tl.barSecOf(b), tl.meter.beats.length);       // and the drone's pan reaches its side on the line
      if(tl.setup.beat) scheduleBeat(liveM(tl), tl, b, b + 1);
      if(bassOn()) scheduleBass(liveB(tl), tl, b, b + 1);
      if(arpOn(tl)) scheduleArp(liveA(tl), tl, b, b + 1);
      droneBar(b);
      sylBar(b);
      tellBar(b);
      scheduled++;
    }
    const w = tl.at(now - clock.t0);                              // the current bar's tempo, for the lab
    clock.rate = src ? tl.tempoOf(w.bar) / curLoop : 1; clock.beatSec = tl.pulseSecOf(w.bar); clock.barSec = w.barSec;
  };
  step(); schedTimer = setInterval(step, 250);
}

// Pattern, grouping or drop-out changed mid-session (the map itself can't change without a restart): clear what's
// already scheduled from the next bar on and redo it. The old click bus dies at that bar line, so the current bar
// keeps its clicks and only the stale ones go.
export function rescheduleFromNextBar(){
  if(!clock.live) return;
  // the map (tempo, Fine, ramp, meter, bars) stays the session's own: S.bpm may hold a tap not yet applied
  // Keep the playing machine through pattern edits while a replacement kit is still loading.
  const s = clock.tl.setup, now = ctx.currentTime;
  const tl = clock.tl = makeTimeline(setupOf({ sound:s.sound, bpm:s.bpm, rate:s.rate, meter:String(s.meter.top), bars:s.bars, ramp:rampString(s.ramp), routine:s.routine, loop:s.loop,
                                               group:G.group, drop:G.drop, click:G.click, csub:G.csub, cells:G.cells, cvol:G.cvol, beat:G.beat, kit:mk ? mk.id : G.kit }));
  scheduled = Math.max(0, tl.at(now - clock.t0).bar + 1);
  const at = Math.max(now, clock.t0 + tl.barStart(scheduled) - .01);
  if(out) out.gain.cancelScheduledValues(at);
  if(src) src.playbackRate.cancelScheduledValues(at);
  lastRate = 0;                                                     // (the rate is set again from the next bar)
  for(const b of [...muteAt.keys()]) if(b >= scheduled) muteAt.delete(b);
  newClickBus(at); mT.open = [];
  scheduleAhead();
}
