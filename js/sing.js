// Sing (Setup ▸ Sing, opened from Drone's Sing button or the quick row's mic; 2026-12-20, David: Tune becomes "Sing only",
// pitch shown by an orb). While the panel shows, the mic listens and your voice is the orb (orb.js, "Shimmer"): it grows
// with your level and its edge ripples at the rate you beat against the nearest note of the drone's chord, still when
// you agree. **The drone rests while the mic listens** (David: "Drone should stay off when the orb is on"): audio.js
// hush() fades the drone, the arpeggio and the bass, whatever plays, so the mic hears you and not them; the orb compares
// you with the notes the drone would be playing (the chord of the bar sounding, or the first chord when stopped).
// Nothing is named unless you tap the orb (the note and how far from it, for 3 s).
// A steady note (held within ±30¢ for 0.7 s) offers four keys, **Root · 5th · 4th · 3rd** (your note is that degree), and
// **Tune A to it** (2026-12-11: match the drone to an instrument, e.g. a cedar flute in B♭: A = 446.3, kept as S.a4mine).
// The note snaps to the nearest one at the phone's tuning; a key has no octave, so any octave gives the same key.
// The mic opens in the tap that opened the panel (getUserMedia must), and closes when the panel goes, the page hides,
// the context stops running (a call, the lock screen), or Stop listening. Nothing is recorded or kept.
import { ctx, hush } from './audio.js';
import { openMic, releaseMic, micSource, listMics, findMics, micPick, setMicPick, micOpen, builtinMic, findBuiltin, currentInput } from './mic.js';
import { createTracker } from './pitch.js';
import { createOrb } from './orb.js';
import { S, keyLabel, a4Of } from './state.js';
import { $, sheetOpen, toast } from './ui.js';

const PC = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];        // pitch class (midi % 12) → a key id
export const pcKey = pc => PC[((pc % 12) + 12) % 12];
export const pcOf = k => PC.indexOf(k);
// What your note is in the key → how far the key's root sits below it, in half steps.
export const DEGREES = [['Root', 0], ['5th', 7], ['4th', 5], ['3rd', 4]];
export const keyFor = (pc, deg) => pcKey(pc - deg);
// A steady note: the tracker's (lightly smoothed) pitch held within ±30 cents of where it settled for this long.
export const STEADY = .7, WIDTH = .3, NUDGE = 7;
// The steady note in a run of { t, m } readings, or null: the median of the last STEADY seconds if they all agree.
export function steadyNote(run){
  if(!run.length || run[run.length - 1].t - run[0].t < STEADY) return null;
  const ms = run.map(x => x.m).sort((a, b) => a - b), med = ms[ms.length >> 1];
  return run.every(x => Math.abs(x.m - med) <= WIDTH) ? med : null;
}
export const centsText = c => Math.abs(c) < 3 ? 'right on it' : `${Math.abs(c)}¢ ${c > 0 ? 'above' : 'below'}`;

let hooks = { setKey(){}, setTuning(){}, tones: () => [0, 4, 7], listening(){} };
let L = null;                                                           // the listening: { cap, graph, tracker, run, t0 }
let sid = 0, raf = 0, orb = null, got = null, sayUntil = 0, last = null;
const box = () => $('sing');
const panelOn = () => sheetOpen() && !$('panel-sing').hidden && !$('panel-sing').classList.contains('behind') && S.mode === 'groove';

function state(st){
  box().dataset.state = st;
  $('singgo').textContent = st === 'idle' ? 'Listen again' : 'Stop listening';
  $('singtitle').textContent = st === 'done' ? 'Your note is the key’s…' : st === 'idle' ? 'Not listening' : 'Hum or play a note and hold it';
  if(st !== 'done') $('singtune').hidden = true;
}
function stop(){
  sid++;
  const l = L; L = null;
  if(l){
    if(l.graph){ try{ micSource(l.cap).disconnect(l.graph.lp); l.graph.lp.disconnect(); l.graph.an.disconnect(); l.graph.sink.disconnect(); }catch(e){} }
    if(l.cap) releaseMic(l.cap);
  }
  hush(false); hooks.listening(false);
}
// From a tap (the panel's opener, or Listen again): getUserMedia must start inside it.
async function listen(){
  stop(); const me = ++sid;
  got = null; last = null; state('listen'); loop();
  $('singhint').textContent = 'The drone rests while you sing. Nothing is recorded.';
  hush(true); hooks.listening(true);                                  // the drone rests from now, before the mic opens
  let cap;
  try{ cap = await openMic(); }
  catch(e){
    if(me !== sid) return;
    hush(false); hooks.listening(false); state('idle');
    toast(e && e.name === 'NotAllowedError' ? 'Sing needs the microphone to hear you. You can turn it on in Settings.' : 'Couldn’t open the microphone.');
    return;
  }
  if(me !== sid){ releaseMic(cap); return; }
  if(!panelOn()){ releaseMic(cap); stop(); return; }
  const lp = ctx.createBiquadFilter(), an = ctx.createAnalyser(), sink = ctx.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = .707; an.fftSize = 2048; sink.gain.value = 0;   // silent, but it must reach the destination to run
  micSource(cap).connect(lp).connect(an).connect(sink).connect(ctx.destination);
  L = { cap, graph:{ lp, an, sink, buf: new Float32Array(an.fftSize) }, tracker: createTracker(), run:[], t0: performance.now() / 1000 };
  refreshMics();                                                      // the browser names the inputs once the mic is on
}
function loop(){ if(!raf) raf = requestAnimationFrame(frame); }
function frame(now){
  raf = 0;
  if(!panelOn()){ stop(); state('idle'); orb.rest(); return; }   // the panel went (or the sheet closed): stop listening
  if(L && (!ctx || ctx.state !== 'running')){ stop(); state('idle'); }   // a call or the lock screen: the mic mustn't stay on
  let v = null;
  if(L){
    const t = performance.now() / 1000, g = L.graph;
    g.an.getFloatTimeDomainData(g.buf);
    L.tracker.push(g.buf, ctx.sampleRate, ctx.currentTime, { a4:+S.a4, droneHz: 0 });   // the drone is hushed: nothing of it to guard against
    const r = L.tracker.read(t);
    v = { midi: r.line, level: r.level };
    if(r.line != null && r.midi != null){
      last = r.midi;
      const run = L.run;
      if(run.length && Math.abs(r.midi - run[run.length - 1].m) > WIDTH * 2) run.length = 0;   // a new note: start again
      run.push({ t, m: r.midi });
      while(run.length > 1 && run[run.length - 1].t - run[1].t >= STEADY) run.shift();      // keep just over STEADY seconds
      const m = steadyNote(run);
      if(m != null && (got == null || Math.abs(m - got) > .5)) offer(m);
    } else L.run.length = 0;
    if(got == null && t - L.t0 > NUDGE) $('singhint').textContent = 'A little louder, and hold one note for a second.';
  }
  orb.frame(now, v, hooks.tones(), +S.a4);
  const say = $('orbsay');
  if(now < sayUntil){
    if(last == null) say.textContent = L ? 'Listening' : 'Not listening';
    else { const n = Math.round(last), c = Math.round(100 * (last - n)); say.textContent = `${keyLabel(pcKey(n))} · ${centsText(c)}`; }
    say.classList.add('on');
  } else say.classList.remove('on');
  raf = requestAnimationFrame(frame);
}
// A steady note: the four keys it could be in, and Tune A to it.
function offer(m){
  got = m;
  const n = Math.round(m), c = Math.round(100 * (m - n)), pc = ((n % 12) + 12) % 12, name = keyLabel(pcKey(pc));
  const pick = $('singpick'); pick.innerHTML = '';
  for(const [word, deg] of DEGREES){
    const k = keyFor(pc, deg), b = document.createElement('button');
    b.className = 'btn' + (k === S.key ? ' on' : '');
    b.innerHTML = `<b>${word}</b><span>key ${keyLabel(k)}</span>`;
    b.setAttribute('aria-label', `${word}: the key of ${keyLabel(k)}`);
    b.addEventListener('click', () => {
      hooks.setKey(k); pick.querySelectorAll('.btn').forEach(x => x.classList.toggle('on', x === b));
      toast(deg ? `Key: ${keyLabel(k)} · your ${name} is its ${word}` : `Key: ${keyLabel(k)}`);
    });
    pick.append(b);
  }
  // Tune A to it: the A that puts this note exactly on its line (a tenth of a hertz is about 0.4 cents)
  const a4 = a4Of(+S.a4 * Math.pow(2, (m - n) / 12)), tb = $('singtune');
  state('done');
  tb.hidden = a4 === S.a4; tb.innerHTML = `<b>Tune A to it</b><span>A = ${a4}</span>`;
  tb.setAttribute('aria-label', `Tune the drone to your ${name} (${centsText(c)}): A = ${a4}`);
  tb.onclick = () => {
    hooks.setTuning(a4); tb.hidden = true; got = null;               // the next steady note is offered afresh at the new A
    toast(`Tuning: A = ${a4} · your ${name} is right on it`);
  };
  $('singhint').textContent = 'The drone rests while you sing. Nothing is recorded.';
}

// Called from the opener's tap (after the panel is showing).
export function singOpen(){ orb.size(); orb.theme(); listen(); }

export function initSing(h){
  Object.assign(hooks, h);
  orb = createOrb($('singorb'));
  const col = $('orbcol'); col.setAttribute('aria-pressed', orb.colour);
  col.addEventListener('click', () => { orb.colour = !orb.colour; col.setAttribute('aria-pressed', orb.colour); });
  $('singorb').addEventListener('click', () => { sayUntil = performance.now() + 3000; });
  $('gsing').addEventListener('click', singOpen);                     // (ui.js's data-opens has already shown the panel)
  $('singgo').addEventListener('click', () => { if(box().dataset.state !== 'idle'){ stop(); state('idle'); } else listen(); });
  document.addEventListener('visibilitychange', () => { if(document.hidden && L){ stop(); state('idle'); } });
  new MutationObserver(() => orb.theme()).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
}

// ---- which microphone: the phone's own (the default: with AirPods, iOS would otherwise use theirs and turn them into a
//      call-quality headset), Automatic, or another named input. Browsers only name inputs once the mic has been on in
//      this page load, so until then the list is the default, Automatic and any saved choice; "Find mics" opens it briefly. ----
export async function refreshMics(){ fillMics(await listMics()); }
function fillMics(list){
  const b = (list.length && findBuiltin(list)) || builtinMic();
  let pick = micPick();
  if(pick && pick !== 'auto' && !list.some(d => d.deviceId === pick.id)){   // same mic, new id (e.g. another home-screen app): keep the choice
    const same = list.find(d => d.label === pick.label); if(same){ pick = { id:same.deviceId, label:same.label }; setMicPick(pick); }
  }
  const opts = [['', `${b ? b.label : 'Built-in mic'} (recommended)`], ['auto', 'Automatic (AirPods’ own mic when connected)'],
    ...list.filter(d => !b || d.deviceId !== b.id).map(d => [d.deviceId, d.label])];
  if(pick && pick !== 'auto' && !opts.some(o => o[0] === pick.id)) opts.push([pick.id, pick.label]);
  const val = !pick ? '' : pick === 'auto' ? 'auto' : pick.id;
  document.querySelectorAll('.micsel').forEach(sel => { sel.replaceChildren(...opts.map(([v, t]) => new Option(t, v))); sel.value = val; });
  document.querySelectorAll('.micfind').forEach(el => el.hidden = list.length > 0);
  const now = currentInput();                                              // what's actually live (or was, last time)
  document.querySelectorAll('.micnow').forEach(el => el.textContent = now ? `${micOpen() ? 'Listening with' : 'Last used'}: ${now}` : '');
}
export function initMicPicker(){
  document.querySelectorAll('.micsel').forEach(sel => sel.addEventListener('change', () => {
    const o = sel.selectedOptions[0];
    setMicPick(sel.value === 'auto' ? 'auto' : sel.value ? { id:sel.value, label:o.textContent } : null);
    document.querySelectorAll('.micsel').forEach(s => s.value = sel.value);
    if(micOpen()) toast('The new microphone is used the next time the mic opens.');
  }));
  document.querySelectorAll('.micfind').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    try{ const list = await findMics(); fillMics(list); if(!list.length) toast('No named microphones yet. Try again once Sing has listened.'); }
    catch(e){ toast(e && e.name === 'NotAllowedError' ? 'Microphone access is off for BackTrack.' : 'Couldn’t open the microphone.'); }
    b.disabled = false;
  }));
  if(navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', refreshMics);
  refreshMics();
}
