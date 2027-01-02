// The Gap's sound (the Desk's fourth place; gap.js is its screen, cards.js its questions and rounds): which layers play
// in each bar, and the question read aloud.
//
// Each layer has a gate of its own in the graph (audio.js `bus.gate`), after its level and before its effects. groove.js
// tells this module about every bar as it goes on the clock, about two bars ahead, so a layer leaves and comes back on
// the bar line as exactly as the notes do, with the screen locked too. Nothing else is touched: levels, mutes, drop-out
// and Sing's hush go on as they are, and with the Gap put away every gate stands open.
//
// The voice is a recorded clip a question (audio/cards/<id>.mp3), played by this engine: on the gap's second beat, at its
// own level, offline too, with everything else stepping back a little under it. (Not the phone's own speaking voice: iOS
// turns the whole page down while that talks, and it can't be put on a beat.)
import { S, washWanted } from './state.js';
import { ctx, bus, unlock, idle, settle, getUrlBuf, engineInfo, isHushed, watch } from './audio.js';
import { clock, setBarHook, barAgain } from './groove.js';
import { setupOf } from './timeline.js';
import { lineFor } from './bass.js';
import { arpFor } from './arp.js';
import { LAYERS, DECK, IN, createPlan, inGap, sounds } from './cards.js';

let on = false, plan = null, ask = null, save = () => {}, sig = '', kept = '';   // ask: the Gap's own settings ({ auto, keep, gap, aloud, vol, recent }), which the Desk keeps (save)

// The layers sounding, as they're set: a layer that's off, silent or at level 0 (a mute, another one's solo) isn't there.
export function sounding(){
  const s = setupOf(S), yes = {
    click: +S.cvol > 0 && s.cells.some(c => c > 0), beat: +S.dvol > 0 && (S.sound !== 'click' || !!s.beat),
    bass: +S.bvol > 0 && !!lineFor(S), drone: +S.wvol > 0 && washWanted(),
    arp: +S.avol > 0 && !!arpFor(S, s.meter), noise: +S.nvol > 0 && S.nlay === '1' };
  return LAYERS.filter(l => yes[l]);
}
const look = () => ({ lanes: sounding(), auto: ask.auto, keep: ask.keep, gap: ask.gap });
const sign = () => JSON.stringify(look());

// ---- the gates ----
// Hits end on the line (8 ms); a held sound crosses it (60 ms), as the drone's own moves do.
const EDGE = { drone:[.03, .03], noise:[.03, .03] }, HIT = [.008, 0];
const lv = Object.fromEntries(LAYERS.map(l => [l, []]));        // the changes on the clock: [bar, level], oldest first
const have = (l, b) => { let v = 1; for(const [x, y] of lv[l]) if(x <= b) v = y; return v; };
function gate(l, b, t, want){
  const was = have(l, b - 1);
  if(want === was || lv[l].some(x => x[0] === b)) return;      // nothing to change, or told again
  const g = bus.gate[l].gain, [pre, post] = EDGE[l] || HIT, a = Math.max(t - pre, ctx.currentTime), z = Math.max(t + post, a + .002);
  g.setValueAtTime(was, a); g.linearRampToValueAtTime(want, z);
  lv[l].push([b, want]); if(lv[l].length > 12) lv[l].shift();
}
// The first bar whose line a change can still reach (its fades and a moment to spare before it); null while stopped.
const landing = () => clock.live && clock.tl ? Math.max(clock.firstBar, clock.tl.at(ctx.currentTime + .08 - clock.t0).bar + 1) : null;
// The plan changed: what's on the clock from bar L on goes, and those bars are told again.
function again(L){
  if(L === null) return;
  const t = clock.t0 + clock.tl.barStart(L);
  for(const l of LAYERS){
    bus.gate[l].gain.cancelScheduledValues(Math.max(ctx.currentTime, t - (EDGE[l] || HIT)[0] - .001));
    lv[l] = lv[l].filter(x => x[0] < L);
  }
  if((voice && voice.bar >= L) || due >= L) quiet();
  barAgain(L);
}
const hook = {
  bar(b, t, tl){
    if(b === clock.firstBar){ for(const l of LAYERS) lv[l] = []; if(on) plan.begin(b); }
    const p = on ? plan.at(b, true) : null;
    for(const l of LAYERS) gate(l, b, t, sounds(p, l) ? 1 : 0);
    if(!p) return;
    const last = ask.recent[ask.recent.length - 1]; if(last !== kept){ kept = last; save(); }   // a question asked isn't asked again soon, after a relaunch either
    if(!ask.aloud) return;
    if(!p.i) clip(p.r.id).catch(() => {});                       // decoded long before it's due
    const M = tl.meter;
    if(p.i === IN) say(p.r.id, { at: t + (M.beats.length > 1 ? M.beats[0] * tl.pulseSecOf(b) : tl.barSecOf(b) / 2), bar:b });
  },
  // the groove stops: the question waits for the next play unless it has been asked; a closed gate opens again once the
  // drone has faded (2 s), so what plays next outside a groove (Tap Clock, the voice study, Hear) is heard
  stop(){
    const now = ctx.currentTime, b = clock.tl.at(now - clock.t0).bar;
    plan.end(b); quiet();
    for(const l of LAYERS){
      const g = bus.gate[l].gain, v = have(l, b); lv[l] = [];
      settle(g, v, .01); if(v < 1) g.setTargetAtTime(1, now + 2.3, .05);
    }
  },
};

// ---- the voice ----
const clip = id => getUrlBuf(`audio/cards/${id}.mp3`);
// Where the words begin and end in a decoded clip: a decoder may leave some of the encoder's silence in, another not.
const ends = new WeakMap();
function endsOf(buf){
  let e = ends.get(buf); if(e) return e;
  const d = buf.getChannelData(0), sr = buf.sampleRate; let a = 0, z = d.length - 1;
  while(a < z && Math.abs(d[a]) < .02) a++;
  while(z > a && Math.abs(d[z]) < .01) z--;
  ends.set(buf, e = [Math.max(0, a / sr - .006), Math.min(buf.duration, z / sr + .04)]); return e;
}
let voice = null, turn = 0, due = -1;                            // the clip on the clock: { c: its context, src, g, id, bar, t, end }; due: the bar of one still decoding
function quiet(){
  turn++; due = -1; const v = voice; voice = null;
  if(!v || v.c !== ctx || ctx.currentTime > v.end) return;
  settle(v.g.gain, 0, .02); settle(bus.duck.gain, 1, .08);
  try{ v.src.stop(ctx.currentTime + .1); }catch(e){}
}
// Nothing is read while Sing listens: the mic would hear it. A gap still to come gets its voice back when Sing is done.
watch((t, d) => { if(t === 'hush' && on){ quiet(); if(d === 'off') again(landing()); } });
// at: on the audio clock, 0 for now. One voice at a time; a clip that comes too late for its beat isn't read.
async function say(id, { at = 0, bar = -1 } = {}){
  if(at && voice && voice.c === ctx && voice.id === id && Math.abs(voice.t - at) < .01) return 0;   // told again: it's on the clock
  quiet(); const n = turn; due = bar; let buf = null;
  try{ buf = await clip(id); }catch(e){}                         // (no clip, or offline before it was ever fetched: it's only shown)
  if(n !== turn) return 0;
  due = -1; if(!buf || !ctx || ctx.state === 'closed' || isHushed() || (at && ctx.currentTime > at + 1)) return 0;
  const [from, to] = endsOf(buf), len = to - from, now = ctx.currentTime, t = Math.max(at, now + .03), g = ctx.createGain(), src = ctx.createBufferSource();
  src.buffer = buf; src.connect(g).connect(bus.voice);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .005); g.gain.setValueAtTime(1, t + len - .03); g.gain.linearRampToValueAtTime(0, t + len);
  src.start(t, from, len + .01); bus.voice.gain.value = ask.vol;
  voice = { c:ctx, src, g, id, bar, t, end: t + len };
  // what plays steps back under it: a little while one layer is left, more when everything plays
  const w = clock.live ? plan.at(clock.tl.at(t - clock.t0).bar) : null, d = bus.duck.gain;
  d.setTargetAtTime(inGap(w) ? .7 : .42, Math.max(now + .005, t - .12), .05); d.setTargetAtTime(1, t + len, .16);
  return len;
}
// Read it now, from a tap. Stopped, the engine wakes for it and closes again after, as a reference tone does.
async function now(id){
  const e = engineInfo(); if(e.held) return;                     // paused from outside: nothing un-pauses it
  if(!e.running) unlock();
  const len = await say(id);
  if(!e.running) idle(Math.max(2600, (len + .6) * 1000));
}
// Every clip fetched once, so the service worker has them offline.
let stocked = false;
function stock(){ if(stocked || !ask.aloud) return; stocked = true; for(const [id] of DECK) fetch(`audio/cards/${id}.mp3`).catch(() => {}); }

// ---- what the screen asks for ----
export function initGate(a, keep){ ask = a; save = keep; kept = a.recent[a.recent.length - 1]; plan = createPlan(look, { recent: a.recent }); setBarHook(hook); }
// The Gap shows, or is put away. Shown mid-song, its round begins with the bar that's playing; put away, every layer is
// back at the next bar line.
export function gapShow(v){
  if(!plan || on === v) return;
  const L = landing(); on = v;
  if(v){ stock(); if(L === null) plan.change(null); else plan.begin(Math.max(clock.firstBar, L - 1)); sig = sign(); }
  else { quiet(); if(L !== null) plan.end(L - 1); }
  again(L);
}
// Something was set, here or anywhere: when it changes which layer stays or how long the gap is, the plan follows.
export function gapSync(){
  if(!on) return false;
  const s = sign(); if(s === sig) return false; sig = s;
  const L = landing(); plan.change(L === null ? null : L - 1); again(L); return true;
}
export const gapAt = bar => on && plan ? plan.at(bar) : null;    // { r, i }: the round that bar is in, and which of its bars it is
export const gapUp = () => plan.up();                            // stopped: the question to come
// The question on the screen is face up: while stopped, and from the gap's first bar to the end of its round.
const faceUp = () => { if(!clock.live) return plan.up().id; const p = gapAt(clock.tl.at(ctx.currentTime - clock.t0).bar); return p && p.i >= IN ? p.r.id : null; };
export const gapRead = () => { const id = faceUp(); if(id) now(id); };
// Another question: at once while stopped and in the gap (and read at once, if they're read); in the last bars of a round
// the next round begins at the next line instead, and asks it.
export function gapAnother(){
  const L = landing(), up = faceUp(), v = voice; if(!plan.another(L === null ? null : L - 1)){ again(L); save(); return; }
  again(L); save(); if(!ask.aloud) return;
  if(up){ quiet(); now(faceUp()); }                              // (paused from outside it isn't read, and the one before it isn't finished either)
  else if(v && v === voice) say(gapAt(v.bar).r.id, { at:v.t, bar:v.bar });   // a moment before the gap: its voice was past recall, not begun
}
export function gapAloud(v){ ask.aloud = v; if(v){ stock(); again(landing()); gapRead(); } else quiet(); }
export function gapLevel(v){ ask.vol = v; if(ctx && bus.voice) settle(bus.voice.gain, v, .03); }
