// Sing the key (Setup ▸ Drone ▸ Sing): hum a note, then say what it is in the key (root, 5th, 4th or major 3rd) and
// the drone's key is set so your note is that degree. The mic listens only while the panel shows "Hum a note"; it reads
// Tune's tracker (pitch.js) through the same lowpass and analyser, and nothing is recorded or kept.
// The note snaps to the nearest one at the phone's tuning (A = 440/442/432); how far off you were is shown, not used.
// A key has no octave, so whatever octave you hum in (or the detector reads) gives the same key.
import { ctx } from './audio.js';
import { openMic, releaseMic, micSource } from './mic.js';
import { createTracker } from './pitch.js';
import { S, keyLabel } from './state.js';
import { $, sheetOpen, toast } from './ui.js';

const PC = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];        // pitch class (midi % 12) → a key id
export const pcKey = pc => PC[((pc % 12) + 12) % 12];
// What your note is in the key → how far the key's root sits below it, in half steps.
export const DEGREES = [['Root', 0], ['5th', 7], ['4th', 5], ['3rd', 4]];
export const keyFor = (pc, deg) => pcKey(pc - deg);
// A steady note: the tracker's (lightly smoothed) pitch held within ±30 cents of where it settled for this long.
export const STEADY = .7, WIDTH = .3, GIVE_UP = 7;
// The steady note in a run of { t, m } readings, or null: the median of the last STEADY seconds if they all agree.
export function steadyNote(run){
  if(!run.length || run[run.length - 1].t - run[0].t < STEADY) return null;
  const ms = run.map(x => x.m).sort((a, b) => a - b), med = ms[ms.length >> 1];
  return run.every(x => Math.abs(x.m - med) <= WIDTH) ? med : null;
}
export const centsText = c => Math.abs(c) < 3 ? 'right on it' : `${Math.abs(c)}¢ ${c > 0 ? 'above' : 'below'}`;

let hooks = { setKey(){}, droneHz: () => 0 };
let L = null;                                                           // the listening: { cap, graph, tracker, run, raf, t0, sid }
let sid = 0;
const box = () => $('sing');

function show(state){
  box().hidden = false; box().dataset.state = state;
  $('singpick').hidden = state !== 'done'; $('singagain').hidden = state === 'listen';
  $('singtitle').textContent = state === 'listen' ? 'Hum a note and hold it' : state === 'done' ? 'Your note is the key’s…' : 'Didn’t catch a steady note';
}
function close(){ stop(); box().hidden = true; $('gsing').focus({ preventScroll:true }); }
function stop(){
  sid++;
  if(!L) return;
  cancelAnimationFrame(L.raf);
  if(L.graph){ try{ micSource(L.cap).disconnect(L.graph.lp); L.graph.lp.disconnect(); L.graph.an.disconnect(); L.graph.sink.disconnect(); }catch(e){} }
  if(L.cap) releaseMic(L.cap);
  L = null;
}
// From the Sing button's tap (getUserMedia must start inside it).
async function listen(){
  stop(); const me = ++sid;
  $('singnote').textContent = '·'; $('singcents').textContent = ''; $('singlevel').style.transform = 'scaleX(0)';
  show('listen'); $('singcancel').focus({ preventScroll:true });
  let cap;
  try{ cap = await openMic(); }
  catch(e){
    if(me !== sid) return;
    close(); toast(e && e.name === 'NotAllowedError' ? 'Sing needs the microphone to hear your note. You can turn it on in Settings.' : 'Couldn’t open the microphone.');
    return;
  }
  if(me !== sid){ releaseMic(cap); return; }
  const lp = ctx.createBiquadFilter(), an = ctx.createAnalyser(), sink = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = .707; an.fftSize = 2048; sink.gain.value = 0;   // as Tune's: silent, but it must reach the destination to run
  micSource(cap).connect(lp).connect(an).connect(sink).connect(ctx.destination);
  const tracker = createTracker();
  L = { cap, graph:{ lp, an, sink, buf: new Float32Array(an.fftSize) }, tracker, run:[], t0: performance.now() / 1000 };
  frame();
}
function frame(){
  if(!L) return;
  // the sheet closed, or another panel (or mode) took its place: stop listening
  if(!sheetOpen() || $('panel-drone').classList.contains('behind') || $('panel-drone').hidden || S.mode !== 'groove'){ close(); return; }
  const now = performance.now() / 1000, g = L.graph;
  g.an.getFloatTimeDomainData(g.buf);
  L.tracker.push(g.buf, ctx.sampleRate, ctx.currentTime, { a4:+S.a4, droneHz: hooks.droneHz() });
  const r = L.tracker.read(now);
  $('singlevel').style.transform = `scaleX(${r.level.toFixed(3)})`;
  if(r.line != null && r.midi != null){
    const run = L.run;
    if(run.length && Math.abs(r.midi - run[run.length - 1].m) > WIDTH * 2) run.length = 0;   // a new note: start again
    run.push({ t: now, m: r.midi });
    while(run.length > 1 && run[run.length - 1].t - run[1].t >= STEADY) run.shift();      // keep just over STEADY seconds
    $('singnote').textContent = keyLabel(pcKey(Math.round(r.midi)));
    const m = steadyNote(run);
    if(m != null){ done(m); return; }
  } else L.run.length = 0;
  if(now - L.t0 > GIVE_UP){ stop(); show('miss'); $('singnote').textContent = '·'; $('singcents').textContent = 'Hum a little louder, and hold one note for a second.'; $('singagain').focus({ preventScroll:true }); return; }
  L.raf = requestAnimationFrame(frame);
}
function done(m){
  stop();
  const n = Math.round(m), c = Math.round(100 * (m - n)), pc = ((n % 12) + 12) % 12, name = keyLabel(pcKey(pc));
  $('singnote').textContent = name; $('singcents').textContent = `You sang ${name}, ${centsText(c)}`;
  const pick = $('singpick'); pick.innerHTML = '';
  for(const [word, deg] of DEGREES){
    const k = keyFor(pc, deg), b = document.createElement('button');
    b.className = 'btn' + (k === S.key ? ' on' : '');
    b.innerHTML = `<b>${word}</b><span>key ${keyLabel(k)}</span>`;
    b.setAttribute('aria-label', `${word}: the key of ${keyLabel(k)}`);
    b.addEventListener('click', () => {
      close(); hooks.setKey(k);
      toast(deg ? `Key: ${keyLabel(k)} · your ${name} is its ${word}` : `Key: ${keyLabel(k)}`);
    });
    pick.append(b);
  }
  show('done'); pick.firstChild.focus({ preventScroll:true });
}

export function initSing(h){
  Object.assign(hooks, h);
  $('gsing').addEventListener('click', listen);
  $('singagain').addEventListener('click', listen);
  $('singcancel').addEventListener('click', close);
  box().addEventListener('keydown', e => { if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close(); } });
}
