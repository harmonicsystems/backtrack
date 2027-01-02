// The audio engine: one AudioContext, its buses, file loading, the drone player, clicks and reference tones.
import { S, FREQ, washWanted, droneVol, tuning, synthSpec, synthVoicing, droneAt, progChord } from './state.js';
import { makeBank } from './synth.js';
import { makeFx, fxSpec } from './fx.js';
import { makeVowel, vowelSpec } from './vowel.js';
import { makeOutEq } from './outeq.js';

export let ctx = null;
let fx = null;   // the backing's effects (fx.js), built with each context
// wash → swellLP (brightness) → swellAmp (level) → master: flat in Groove, Noise's waves or breath when the drone follows.
// Everything a session plays (drums, click, the drone's swell chain, the breath cues) runs through bus.session, so a
// session length can fade the whole thing out on the audio clock; reference tones go straight to master.
export const bus = { master:null, session:null, drums:null, wash:null, click:null, swellLP:null, swellAmp:null, noise:null, bass:null, arp:null, duck:null, voice:null, gate:null };   // noise: Noise mode (noise.js); bass: bass.js's line; duck, voice, gate: the Gap's (gate.js)

// The transport (app.js) tells the engine what "playing" means (and what else keeps it busy while stopped: Sing's
// mic); the engine reports outside pauses back.
const hooks = { running: () => false, held: () => false, busy: () => false, drone: () => null, voicing: () => null, hold(){}, unhold(){} };
export function setHooks(h){ Object.assign(hooks, h); }

let ourResume = false, idleTimer = 0, idleAt = 0, routing = false, sessionKind = 'playback';

// The audio x-ray (?xray) listens here; with nobody watching, emit() does nothing.
const watchers = new Set();
export const watch = fn => { watchers.add(fn); return () => watchers.delete(fn); };
export const emit = (type, detail) => { for(const f of watchers) try{ f(type, detail); }catch(e){} };
let born = 0, builds = 0;   // (for the x-ray: when this context was built, and how many have been)
export const engineInfo = () => ({ running: hooks.running(), held: hooks.held(), routing, sessionKind, born, builds });

// While the mic opens, iOS switches the audio route and can briefly interrupt the context: that's not an outside
// pause. Afterwards, if a session is playing and the context didn't come back by itself, resume it.
export function setRouting(on){
  routing = on; emit('routing', on ? 'on' : 'off');
  if(!on && ctx && hooks.running() && !hooks.held() && ctx.state !== 'running'){ ourResume = true; ctx.resume(); }
}
// 'playback' normally (plays through the silent switch); 'play-and-record' only while the mic is open.
export function setAudioSession(kind){ sessionKind = kind; emit('session', kind); try{ if(navigator.audioSession) navigator.audioSession.type = kind; }catch(e){} }

// iOS only lets audio start inside a tap, so Start builds/resumes the context up front.
export function unlock(){
  const fresh = !ctx; ensureCtx();
  try{ if(navigator.audioSession) navigator.audioSession.type = sessionKind; }catch(e){}   // 'playback' plays through the silent switch
  clearTimeout(idleTimer); idleTimer = 0;
  // a context built here may already be running and report it a moment later: that's ours too, not an unasked resume
  // (which would close it again: a tone right after an idle close would be cut off)
  if(fresh) ourResume = true;
  if(ctx.state !== 'running'){ ourResume = true; ctx.resume(); emit('resume', ctx.state); }
}
// Sing's hush: the drone, the arpeggio and the bass fade out (and stay out, whatever starts) until it's lifted.
let hushed = false;
const hushes = () => [bus.hush, bus.hushA, bus.hushB, bus.hushN];   // the drone's, the arpeggio's, the bass's, the noise's
export function hush(on, fade = .25){
  hushed = !!on; emit('hush', hushed ? 'on' : 'off');
  if(!ctx || !bus.hush) return;
  for(const g of hushes().map(h => h.gain)){ g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(on ? 0 : 1, ctx.currentTime, fade / 3); }
}
export const isHushed = () => hushed;
// Every layer's gate open and nothing ducked (a start, Hear): whatever a gap left closed when it was cut short.
export function gatesOpen(){ if(ctx && bus.gate){ for(const g of Object.values(bus.gate)) settle(g.gain, 1, .012); settle(bus.duck.gain, 1, .03); } }
// The context and its buses, without waking it (the mic's source node needs a context; decoding doesn't: see decoder()).
export function ensureCtx(){
  if(!ctx){
    ctx = new (window.AudioContext || window.webkitAudioContext)(); born = performance.now(); builds++;
    bus.master = ctx.createGain(); oeq = makeOutEq(ctx, bus.master);   // the output EQ (outeq.js) between master and the speakers
    bus.session = ctx.createGain(); bus.duck = ctx.createGain(); bus.session.connect(bus.duck).connect(bus.master);
    bus.voice = ctx.createGain(); bus.voice.connect(bus.master);       // the Gap's spoken question (gate.js): all that plays steps back under it (duck)
    for(const b of ['drums','click','noise','bass','arp','wash']) bus[b] = ctx.createGain();
    // the Gap's gates (gate.js): after a layer's level and before its effects, so a layer that drops out stops on the bar
    // line while its echo and its room ring on. Open, and never touched, everywhere else
    const gate = bus.gate = {}; for(const l of ['click','beat','bass','drone','arp','noise']) gate[l] = ctx.createGain();
    bus.click.connect(gate.click).connect(bus.session);
    bus.swellLP = ctx.createBiquadFilter(); bus.swellAmp = ctx.createGain();
    bus.swellLP.type = 'lowpass'; bus.swellLP.Q.value = .5; bus.swellLP.frequency.value = 20000;
    // the backing's effects (fx.js): the drums and the drone pass through them on the way to the session's fade
    fx = makeFx(ctx, bus.session); bus.drums.connect(gate.beat).connect(fx.drums);
    // the vowel (vowel.js): formants on the drone, the Wash's or the Synth's, before the swell (a breath's brightness)
    vow = makeVowel(ctx, true); vow.set(vowelSpec(S), true);
    vowTimer = setInterval(() => vow.match(), 250); vowKey = JSON.stringify(vowelSpec(S));
    // the hush (Sing): the pitched layers (drone, arpeggio, bass) and the noise rest while the mic listens, so its orb hears only you
    // (each on its way into its own effects: its reverb, echo and tape amounts, fx.js)
    for(const [h, to] of [['hush', fx.drone], ['hushA', fx.arp], ['hushB', fx.bass], ['hushN', fx.noise]]){ bus[h] = ctx.createGain(); bus[h].gain.value = hushed ? 0 : 1; bus[h].connect(to); }
    bus.bass.connect(gate.bass).connect(bus.hushB); bus.noise.connect(gate.noise).connect(bus.hushN);
    bus.wash.connect(vow.input); vow.out.connect(bus.swellLP).connect(bus.swellAmp).connect(gate.drone).connect(bus.hush);
    bus.arp.connect(gate.arp).connect(bus.hushA);                   // the arpeggio (arp.js) shares the drone's pan
    fx.set(fxSpec(S), true); fx.built = true; fxKey = keyOf(fxSpec(S));
    bus.drums.gain.value = +S.dvol; bus.wash.gain.value = droneVol(); bus.click.gain.value = +S.cvol; bus.noise.gain.value = +S.nvol; bus.bass.gain.value = +S.bvol; bus.arp.gain.value = +S.avol;
    // Lock screen / media widget / CarPlay Pause and Play go straight to the AudioContext in WebKit
    // (AudioContext::didReceiveRemoteControlCommand: Pause → suspendPlayback, Play → mayResumePlayback),
    // not to navigator.mediaSession handlers; calls and Siri interrupt it the same way. So the context's own
    // state is the source of truth: suspended/interrupted while playing = freeze in place ("Paused", everything
    // stays scheduled on the frozen clock); running again = carry on exactly where we were.
    // After an in-app stop the context is closed (idle()), so the lock screen can't restart it, and any other
    // unexpected resume while stopped closes it again: sound never starts unasked.
    ctx.onstatechange = () => {
      const on = ctx.state === 'running', ours = ourResume;
      if(on) ourResume = false;
      let did = '';
      if(!on && hooks.running() && !hooks.held() && !routing){ did = 'hold'; hooks.hold(); }
      else if(on && hooks.held()){ did = 'unhold'; hooks.unhold(); }
      else if(on && !hooks.running() && !ours){ did = 'back to sleep'; idle(0, true); }
      emit('state', { state: ctx.state, did, ours });
    };
    emit('build', { rate: ctx.sampleRate, n: builds });
  }
  return ctx;
}
// Nothing playing (after a stop, once the fades finish; after a tone): the context is CLOSED, not suspended.
// iOS WebKit fixes a context's output path (its rate, the resampler, the RemoteIO format) when it's built and never
// updates it on a route change, so an engine built on the phone's speaker keeps its 48 kHz path when wired CarPlay
// (44.1 kHz) takes over, and plays with static. A page also can't tell when a route changes. Closing the only context
// lets WebKit switch the page's audio session off, which refreshes its stored copy of the route's rate, so the next
// start builds a fresh engine for the route in use: static → stop → start fixes it, no relaunch. (Research from WebKit
// source in CLAUDE.md.) The cost: after a stop, Now Playing leaves the lock screen and the car until the next start.
// A later, shorter idle() never pulls a pending close earlier (a stop's 2.6 s lets the drone's fade finish; the mic
// closing a moment later asks for 0.8 s): only `now` (an unasked resume) does.
export function idle(ms, now = false){
  const at = performance.now() + ms;
  if(!now && idleTimer && at < idleAt) return;
  clearTimeout(idleTimer); idleAt = at;
  idleTimer = setTimeout(() => { idleTimer = 0; if(ctx && !hooks.running() && !hooks.busy()) closeCtx('idle'); }, ms);
}
// WebKit's STORED rate (a new context reads the page's cached copy of the audio session's settings, refreshed only when
// the page's audio switches on or off, never on a route change), so mid-session it's the running context's own rate.
// A throwaway context, never started; the x-ray's Probe button only.
export function probeRate(){
  try{ const p = new (window.AudioContext || window.webkitAudioContext)(), r = p.sampleRate; p.close().catch(() => {}); return r; }catch(e){ return 0; }
}
// Throw the context away (stopped, mic closed); the next unlock() builds a new one. Files stay fetched and decoded
// (a buffer is re-decoded only if the new context runs at another rate: getBuf).
export function closeCtx(why){
  if(!ctx || hooks.running() || hooks.busy()) return false;
  const old = ctx;
  clearTimeout(idleTimer); idleTimer = 0; washGen++; for(const c of chains){ c.done = true; clearTimeout(c.timer); } chains = []; bank = null;
  clickBus = null; machBus = null; dying.clear(); fx = null; oeq = null; taps = null;
  clearInterval(vowTimer); vowTimer = 0; vow = null; det = null; swp = null; oldDet = []; beat = null;
  old.onstatechange = null; ctx = null;
  if(old.sampleRate >= 44100) lastRate = old.sampleRate;             // (a call-quality 16/24 kHz engine mustn't set what renders decode at)
  for(const k in bus) bus[k] = null;
  old.close().catch(() => {});
  emit('close', { why, rate: old.sampleRate });
  return true;
}

// The effects follow S (Setup ▸ Groove ▸ Effects, the mode, the Drums level); fxTempo gives the echo the groove's
// quarter note from a bar line on (groove.js).
// Called from every update(): only a real change reaches the graph (a Drums drag fires many times a second).
let fxKey = '';
// every field of the spec but the Drums level (that one glides through fx.level): a field left out here never reaches
// the graph while a context lives (Tape's did, v67: changes were silent until the context was rebuilt)
const keyOf = s => s ? Object.entries(s).filter(([k]) => k !== 'dvol').map(([k, v]) => k + '=' + v).join() : '';
export function fxApply(){
  if(!fx) return;
  const s = fxSpec(S), k = keyOf(s);
  if(k === fxKey && fx.built) return fx.level(S.dvol);
  fxKey = k; fx.built = true; fx.set(s);
}
// The vowel on the drone: glides to the new formants when they change (a drag on the Desk's pad, the Vowel menu).
let vow = null, vowKey = '', vowTimer = 0;
export function vowelApply(){
  if(!vow) return;
  const s = vowelSpec(S), k = JSON.stringify(s);
  if(k === vowKey) return false;
  vowKey = k; vow.hush(); vow.set(s); return true;                  // (a change: groove.js sings the syllables again, sylRefresh)
}
// Solfège on the drone: a syllable whose vowel lands at `at` (groove.js, bar by bar), the vowel now, or nothing scheduled.
export function vowelSay(syl, at, room){ if(vow && vowelSpec(S)) vow.say(syl, at, room, S.voice); }
export function vowelHold(syl){ if(vow && vowelSpec(S)) vow.hold(syl, S.voice); }
export function vowelHush(){ if(vow){ vow.hush(); const s = vowelSpec(S); if(s && !s.sol) vow.set(s); } }
export function fxTempo(quarter, at){ if(fx) fx.tempo(quarter, at); }
// The drone's pan, in time with the groove's bars (groove.js), and back to the middle when it stops.
export function fxPanBar(b, at, barSec, beats){ if(fx) fx.panBar(b, at, barSec, beats); }
export function fxPanStop(){ if(fx) fx.panStop(); }
export function fxRun(on){ if(fx) fx.run(on); }   // the tape's hiss plays while the groove does
// The output EQ: a band or the speaker changed (ui.js); the analyser behind its spectrum (null with no context).
let oeq = null;
export function outEqApply(){ if(oeq) oeq.apply(); }
export const outAnalyser = () => oeq && oeq.analyser;
// The Mixer's meter: each channel on its own, after its fader (the beat after its compression), before the shared room, echo
// and tape. Six analysers read like the output's, so their levels compare with it; built while the Mixer asks, unplugged after.
let taps = null;
export function layerTaps(on){
  if(!on || !ctx || !fx){ if(taps) for(const [src, a] of Object.values(taps)) try{ src.disconnect(a); }catch(e){} return taps = null; }
  if(taps) return taps;
  taps = {};
  for(const [id, src] of [['click', bus.gate.click], ['beat', fx.beat], ['bass', bus.hushB], ['drone', bus.hush], ['arp', bus.hushA], ['noise', bus.hushN]]){
    const a = ctx.createAnalyser(); a.fftSize = 8192; a.smoothingTimeConstant = .75; a.minDecibels = -110; a.maxDecibels = 0; src.connect(a); taps[id] = [src, a];
  }
  return taps;
}
export const outStereo = on => oeq ? oeq.stereo(on) : null;   // the meters' left and right (outeq.js), built on asking
export const fxReduction = () => fx ? fx.reduction() : 0;

// Drop whatever is scheduled on p and glide to v. The glide starts one sample after the cancel point: a curve cut
// short by cancelAndHoldAtTime can end a hair past `now`, and an event inside a curve throws (seen in ~7% of stops
// during the very first swell curve).
export function settle(p, v, tau){
  const now = ctx.currentTime;
  if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
  try{ p.setTargetAtTime(v, now + 1 / ctx.sampleRate, tau); }catch(e){}
}
export const fadeTo = (param, to, dur) => settle(param, to, Math.max(dur, .02) / 3);

// ---- files: fetched early, decoded at the live context's rate (cached per rate), cached by the service worker.
//      With no live context (stopped: a file being saved), an OfflineAudioContext decodes: a live one kept around
//      just to decode would keep the page's audio session on and block the refresh above. ----
const raw = {}, decoded = {};
let lastRate = 48000, offline = null;
const decoder = () => ctx || (offline && offline.sampleRate === lastRate ? offline : (offline = new OfflineAudioContext(1, 1, lastRate)));
// The rate a file is rendered at (Save as audio): the rate getBuf decodes at, so nothing gets resampled.
export const renderRate = () => ctx ? ctx.sampleRate : lastRate;
// A file from another site (a drum machine's sample on archive.org), decoded like the loops: cached per rate.
const rawU = {}, decU = {};
export function getUrlBuf(url){
  const d = decoder(), key = `${url}@${d.sampleRate}`;
  if(!decU[key]){
    for(const k in decU) if(k.startsWith(url + '@')) delete decU[k];
    rawU[url] ||= fetch(url).then(r => { if(!r.ok) throw r.status; return r.arrayBuffer(); }).catch(e => { delete rawU[url]; throw e; });
    decU[key] = rawU[url].then(b => d.decodeAudioData(b.slice(0))).catch(e => { delete decU[key]; throw e; });
  }
  return decU[key];
}
export const fetchFile = n => raw[n] ||= fetch(`audio/${n}.m4a`).then(r => { if(!r.ok) throw r.status; return r.arrayBuffer(); })
                                        .catch(e => { delete raw[n]; throw e; });
// A decoded Wash is ~13 MB, so at most three stay decoded (a drone progression's current, next and home); a drum loop
// 12–26 MB, so at most three of those too (a routine's glide crosses several). The rest are dropped least recently
// asked for first (their raw files stay fetched; a source already playing keeps its own buffer).
const KEEP = { 'wash-':3, 'drums-':3 }, used = { 'wash-':[], 'drums-':[] };
export function getBuf(n){
  const d = decoder(), key = `${n}@${d.sampleRate}`, kind = n.slice(0, n.indexOf('-') + 1);
  if(used[kind]){
    const u = used[kind], i = u.indexOf(n); if(i >= 0) u.splice(i, 1); u.push(n);
    while(u.length > KEEP[kind]){ const old = u.shift(); for(const k in decoded) if(k.startsWith(old + '@')) delete decoded[k]; }
  }
  if(!decoded[key]){
    for(const k in decoded) if(k.startsWith(n + '@')) delete decoded[k];   // one rate per file in memory
    decoded[key] = fetchFile(n).then(b => d.decodeAudioData(b.slice(0))).catch(e => { delete decoded[key]; throw e; });
  }
  return decoded[key];
}

// ---- the drone: a 34 s cut of the Wash per key, crossfaded into itself so it never seams (same player as Tide Breath).
//      A chain is one recording at one rate, looping its voices through its own gain. A drone progression (Groove)
//      crossfades from chain to chain on bar lines (washTo). Starts and moves go through one queue (washQ), so chains
//      begin in time order however long each recording takes to decode. ----
const XF = 4, EQ_IN = Float32Array.from({length:32}, (_, i) => Math.sin(i / 31 * Math.PI / 2)), EQ_OUT = EQ_IN.slice().reverse();
let chains = [], washGen = 0, washQ = Promise.resolve();
// The tuning retunes the drone in every mode (A = 442: +7.9 cents, 432: −31.8).
export const washRate = tuning;
// Phase (Setup ▸ Drone ▸ Motion): a twin of each voice plays the same recording a little slower, so at the root it
// sounds `hz` lower and the two drift in and out of step `hz` times a second (higher partials faster): tape phasing,
// two copies of one recording running apart. Slower, so the twin never runs out of recording before the voice's own
// fade ends. The pair is scaled to the drone's usual loudness (on average: the beating swings round it).
function voice(c, buf, t, fade){
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; src.playbackRate.value = c.rate; if(c.det) c.det.connect(src.detune);
  const end = t + buf.duration / c.rate - XF;
  g.gain.setValueCurveAtTime(EQ_IN, t, fade); g.gain.setValueCurveAtTime(EQ_OUT, end, XF);
  if(c.twin){
    const k = 1 / Math.sqrt(1 + c.twin.mix * c.twin.mix), mg = ctx.createGain(), tw = ctx.createBufferSource(), tg = ctx.createGain();
    mg.gain.value = k; tg.gain.value = c.twin.mix * k;
    tw.buffer = buf; tw.playbackRate.value = c.rate * Math.max(.9, 1 - c.twin.hz / (FREQ[c.key] * c.rate)); if(c.det) c.det.connect(tw.detune);
    src.connect(mg).connect(g); tw.connect(tg).connect(g); g.connect(c.g);
    tw.start(t); tw.stop(end + XF + .05); c.voices.add(tw); tw.onended = () => c.voices.delete(tw);
  } else src.connect(g).connect(c.g);
  src.start(t); src.stop(end + XF + .05);
  c.voices.add(src); src.onended = () => c.voices.delete(src);
  return end;
}
function chainStart(buf, key, rate, t, fade){
  const c = { key, rate, g: ctx.createGain(), voices: new Set(), timer: 0, done: false, twin: null, det: detNode() };   // (Phase, hidden 2026-12-04: twinSpec gave the twin)
  c.g.connect(bus.wash); chains.push(c);
  const loop = (tt, f) => { const next = voice(c, buf, tt, f);
    c.timer = setTimeout(() => { if(!c.done) loop(next, XF); }, (next - ctx.currentTime - 1.5) * 1000); };
  loop(t, fade);
  return c;
}
// Fade a chain out over d seconds from t (on the audio clock), then let it go.
function chainEnd(c, t, d){
  c.done = true; clearTimeout(c.timer);
  const p = c.g.gain;
  try{ p.setValueAtTime(1, t); p.setValueCurveAtTime(EQ_OUT, t, d); }catch(e){ try{ p.setTargetAtTime(0, t, d / 3); }catch(e2){} }
  for(const s of c.voices) try{ s.stop(t + d + .05); }catch(e){}
  const cx = ctx, tidy = () => {
    if(cx.state !== 'closed' && cx.currentTime < t + d + .1){ setTimeout(tidy, Math.max(60, (t + d + .15 - cx.currentTime) * 1000)); return; }
    try{ c.g.disconnect(); }catch(e){} chains = chains.filter(x => x !== c);
  };
  setTimeout(tidy, Math.max(0, (t + d - cx.currentTime) * 1000) + 150);
}
const liveChain = () => chains.filter(c => !c.done).pop();
// The drone playing now (or about to): its recording and pitch shift, the progression's own terms (washRate() aside).
export const droneNow = () => { if(bank) return bank.d; const c = liveChain(); return c ? { key: c.key, rate: c.rate / washRate() } : null; };
// ---- the synth drone (S.dsrc = 'synth'): a bank from synth.js into bus.wash, so the Drone level, Noise's swell, the
//      session fade and the x-ray's meter treat it as they do the Wash. Nothing to decode, so it starts and moves at once.
let bank = null;
// Where the drone starts when no bar is under way: the progression's first step (the key itself, unless a progression
// of your own starts on another chord). minor: the chord's quality, which the synth plays.
const firstStep = () => ({ ...droneAt(-1, S), q: progChord(-1, S) });
function synthStart(fade){
  if(!ctx) return;
  const d = hooks.drone() || firstStep(), now = ctx.currentTime;
  if(bank) bank.stop(now, fade);
  bank = makeBank(ctx, bus.wash, { ...synthSpec(), twin: null, detune: detNode() }, voicingNow(), now + .05, fade); bank.d = d;
}
// ---- the tuning sweep (the Desk's Vowel tab, 2026-12-21, David: hold one vowel and one chord while A moves between two
//      values, to hear which overtone each formant favours; the formants stay put in hertz, so A moving is what moves the
//      partials under them). One ConstantSource in cents feeds the detune of every drone voice, the Synth's oscillators
//      and the Wash's sources, so one ramp glides them all, phase-continuous and exact to the sample, whatever moves,
//      morphs or crossfades happen meanwhile (a voice made later joins the same source). Keeping an A swaps in a fresh
//      source at 0 for the drone that setTuning() builds, while the old voices keep theirs through their fade, so
//      nothing jumps. Live only: a file renders at the tuning set. (synth.js's in-phase joins assume no detune, so a
//      note joining mid-sweep starts within a fraction of a cycle of its neighbours: inaudible on a drone.)
let det = null, swp = null, oldDet = [];          // swp: { a4, from, to, sec, loop, t0 } (cents against a4), or held { a4, held }
function detNode(){
  if(!ctx || !ctx.createConstantSource) return null;
  if(!det){ det = ctx.createConstantSource(); det.offset.value = 0; det.start(); }
  return det;
}
const sweepCentsAt = (q, t) => {                    // where a sweep stands at time t (cents)
  if(q.held != null) return q.held;
  const u = Math.max(0, t - q.t0) / q.sec;
  if(!q.loop) return u >= 1 ? q.to : q.from + (q.to - q.from) * u;
  const k = Math.floor(u), f = u - k; return k % 2 ? q.to + (q.from - q.to) * f : q.from + (q.to - q.from) * f;
};
// Run a sweep from `from` to `to` (A in hertz, against the tuning set now) over `sec` seconds; loop: there and back again
// (ramps scheduled ten minutes ahead). Starts from where the drone is now, gliding there over 0.3 s first.
export function sweepRun(from, to, sec, loop){
  const n = detNode(); if(!n) return false;
  const a4 = +S.a4, cf = 1200 * Math.log2(from / a4), ct = 1200 * Math.log2(to / a4), now = ctx.currentTime, t0 = now + .3, p = n.offset;
  if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
  p.linearRampToValueAtTime(cf, t0);
  const legs = loop ? Math.ceil(600 / sec) : 1;
  for(let k = 1; k <= legs; k++) p.linearRampToValueAtTime(k % 2 ? ct : cf, t0 + k * sec);
  swp = { a4, from: cf, to: ct, sec, loop, t0 };
  return true;
}
// Hold the sweep where it is now (the drone stays at that A).
export function sweepHold(){
  if(!det || !swp || !ctx) return;
  const c = sweepCentsAt(swp, ctx.currentTime), p = det.offset, now = ctx.currentTime;
  if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else p.cancelScheduledValues(now);
  p.setValueAtTime(c, now + .005); swp = { a4: swp.a4, held: c };
}
// Back to the tuning set, gliding over `d` seconds (Off, or the drone stopped: then at once).
export function sweepOff(d = .6){
  swp = null; if(!det || !ctx) return;
  const p = det.offset, now = ctx.currentTime;
  if(p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now); else { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
  if(d > 0) p.linearRampToValueAtTime(0, now + d); else p.setValueAtTime(0, now);
}
// The A the drone sounds at now (hertz, unrounded), or null with no sweep. Also whether it's moving.
export function sweepNow(){
  if(!swp || !ctx) return null;
  const t = ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0), c = sweepCentsAt(swp, t);   // (as heard)
  const moving = swp.held == null && (swp.loop || t < swp.t0 + swp.sec);
  return { a4: swp.a4, cents: c, hz: swp.a4 * Math.pow(2, c / 1200), moving };
}
// Keep the A the sweep stands at: the voices sounding keep their detune through the fade that setTuning() gives them,
// and the drone it builds at the new A plays from a fresh source at 0.
export function sweepKeep(){
  if(!det || !ctx) return; sweepHold();
  const old = det, now = ctx.currentTime; oldDet.push(old); det = null; swp = null;
  if(beat && beat.d === old){                       // (the beat's sine takes the kept A into its own frequency, as the drone does)
    const r = Math.pow(2, old.offset.value / 1200); try{ old.disconnect(beat.o.detune); }catch(e){}
    beat.f *= r; beat.o.frequency.cancelScheduledValues(now); beat.o.frequency.setValueAtTime(beat.f, now); beat.d = null;
  }
  setTimeout(() => { try{ old.stop(); }catch(e){} oldDet = oldDet.filter(x => x !== old); }, 6000);   // (the old drone has faded by then)
}
// ---- a beat (the Desk's Vowel tab, 2026-12-21, David: "an auditory way of hearing small frequency values"): one sine
//      set beside one of the drone's overtones, Δ hertz above it and at its level, so the pair beats exactly Δ times a
//      second (two equal partials Δ apart swell and cancel Δ times a second). It goes into bus.wash, so the vowel lifts
//      it as it lifts the overtone it sits beside (they're a few hertz apart), and the Drone level, its mute, Sing's hush
//      and the effects treat it as the drone. Its detune follows the tuning sweep with the drone (so a sweep scales Δ by
//      the same small ratio). The Desk moves it on the bar lines, as the drone moves.
let beat = null;                                   // { o, g, d, f }
export function beatSet(hz, amp, at){
  if(!ctx || !bus.wash || !(hz > 0)) return false;
  const now = ctx.currentTime; at = Math.max(at || 0, now);
  if(!beat){
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = hz; g.gain.value = 0; o.connect(g).connect(bus.wash); o.start(now);
    g.gain.setTargetAtTime(amp, now, .12); beat = { o, g, d: null, f: hz };
  } else {
    const later = at > now + .001;
    if(!later){ beat.o.frequency.cancelScheduledValues(now); beat.g.gain.cancelScheduledValues(now); beat.g.gain.setValueAtTime(beat.g.gain.value, now); }
    beat.o.frequency.setValueAtTime(hz, at); beat.g.gain.setTargetAtTime(amp, at, later ? .004 : .05); beat.f = hz;
  }
  const d = detNode(); if(d && beat.d !== d){ if(beat.d) try{ beat.d.disconnect(beat.o.detune); }catch(e){} d.connect(beat.o.detune); beat.d = d; }
  return true;
}
export function beatOff(d = .3){
  if(!beat || !ctx) { beat = null; return; }
  const b = beat, now = ctx.currentTime; beat = null;
  b.g.gain.cancelScheduledValues(now); b.g.gain.setValueAtTime(b.g.gain.value, now); b.g.gain.linearRampToValueAtTime(0, now + d);
  try{ b.o.stop(now + d + .05); }catch(e){}
  b.o.onended = () => { try{ b.g.disconnect(); if(b.d) b.d.disconnect(b.o.detune); }catch(e){} };
}
export const beatOn = () => !!beat;
// Whether a drone voice is sounding (the sweep ends when it doesn't).
export const droneSounding = () => !!ctx && (!!bank || chains.some(c => !c.done));
// The voicing for the bar under way (hooks.voicing: a groove's progression or walk), else home.
const voicingNow = () => hooks.voicing() || synthVoicing(-1, S, null, washRate());
// Live edits from Setup ▸ Synth: new levels of the same notes glide; other notes, or a new tone, morph in phase
// (synth.js). The caller issues the scheduled moves again (droneRefresh). Octave and Pure/Even rebuild through
// washStop/washStart, like a key change.
export const synthNotes = () => {
  if(!bank) return;
  const ns = []; const w = synthSpec().notes; for(let i = 0; i < w.length; i++) if(parseInt(w[i], 16)) ns.push(i + 1);
  if(ns.join(',') === bank.ns()) bank.levels(w); else bank.morph(synthSpec(), voicingNow());
};
export const synthTone = () => { if(bank) bank.morph(synthSpec(), bank.at(ctx.currentTime + .03)); };
// Start the drone: the progression's drone for the bar playing (hooks.drone), otherwise the key's. Resolves once it's
// on the clock.
export function washStart(fade){
  if(!washWanted()) return Promise.resolve();
  if(S.dsrc === 'synth' && S.mode !== 'noise'){ washGen++; synthStart(fade); return Promise.resolve(); }   // (under the noise it's always the Wash)
  const gen = washGen, d = hooks.drone() || firstStep();
  return washQ = washQ.then(async () => {
    let buf; try{ buf = await getBuf('wash-' + d.key); }catch(e){ return; }
    if(gen !== washGen || !ctx || !hooks.running()) return;
    chainStart(buf, d.key, d.rate * washRate(), ctx.currentTime + .05, fade);
  });
}
// Is a move still to come? Moves are issued about two bars ahead and nothing takes one back, so a groove restarted
// meanwhile (a settings restart) has to start the drone again, or the old move lands in its count-in (groove.js).
let lastMove = 0;
export const movePending = () => !!ctx && lastMove > ctx.currentTime + .005;
// A move's crossfade: short (60 ms), with its midpoint ON the bar line, so the root changes on the downbeat and both
// ends sit within ±30 ms of it, close enough for the ear to hear it with the drum hit. Heard on David's phone: 0.5 s
// centred on the line sounded late (the new root at −3 dB on the beat, full a quarter-second after); 0.12 s finishing
// on the line sounded rushed (the new root taking over ~60 ms before the beat).
export const moveFade = stepSec => Math.min(.06, .5 * stepSec);
export const moveStart = (at, xs) => at - xs / 2;
// A progression's move: crossfade to another recording (at a pitch shift), changing on the bar line at `at`. If the
// recording isn't decoded in time, it moves as soon as it is (logged).
// bar (and R, a routine's walk): the bar the move lands on, for the synth's voice-led voicing (−1: home).
export function washTo(key, rate, at, stepSec, bar = -1, R = null){
  if(!washWanted() || !ctx) return;
  lastMove = Math.max(lastMove, at);
  if(bank){                                                  // the synth: every voice steps exactly on the bar line
    const t = Math.max(at, ctx.currentTime + .005);
    bank.set(synthVoicing(bar, S, R, washRate()), t); bank.d = { key, rate, q: progChord(bar, S) };
    emit('drone', { key, rate, at, late: t - at > .01 ? t - at : 0 });
    return;
  }
  const gen = washGen;
  washQ = washQ.then(async () => {
    let buf; try{ buf = await getBuf('wash-' + key); }catch(e){ return; }
    if(gen !== washGen || !ctx || !hooks.running()) return;
    const prev = liveChain(), r = rate * washRate();
    if(prev && prev.key === key && Math.abs(prev.rate - r) < 1e-6) return;                // already there
    const xs = moveFade(stepSec), want = moveStart(at, xs), t = Math.max(want, ctx.currentTime + .03);
    if(prev) chainEnd(prev, t, xs);
    chainStart(buf, key, r, t, xs);
    emit('drone', { key, rate, at, late: t - want > .01 ? t - want : 0 });
  });
}
export function washStop(fade){
  washGen++; lastMove = 0;
  const now = ctx ? ctx.currentTime : 0;
  if(bank){ bank.stop(now, fade); bank = null; }
  for(const c of chains){
    c.done = true; clearTimeout(c.timer); fadeTo(c.g.gain, 0, fade);
    for(const s of c.voices) try{ s.stop(now + fade + .1); }catch(e){}
  }
  const gone = chains; chains = [];
  setTimeout(() => gone.forEach(c => { try{ c.g.disconnect(); }catch(e){} }), (fade + .5) * 1000);
}

// ---- clicks are scheduled bars ahead, so each session routes them through its own bus; dropping the bus
//      silences every click still waiting (count-in, click track) instead of letting them tick on after a stop.
//      A pattern change mid-session drops it at the next bar line instead, so the current bar keeps its clicks. ----
// A drum machine's hits (machine.js) ride a bus of their own with the same life, into the drums' level (bus.drums).
// The bass (bass.js) likewise, into its own level (bus.bass); bassRefresh (groove.js) swaps it alone on a bar line.
let clickBus = null, machBus = null, bassBus = null, arpBus = null; const dying = new Set();   // buses fading at a coming bar line: a stop or a new session silences them too
export const clickDest = () => clickBus || bus.click;
export const machDest = () => machBus || bus.drums;
export const bassDest = () => bassBus || bus.bass;
export const arpDest = () => arpBus || bus.arp;
export function newClickBus(at){ dropClickBus(at); clickBus = ctx.createGain(); clickBus.connect(bus.click); machBus = ctx.createGain(); machBus.connect(bus.drums); bassBus = ctx.createGain(); bassBus.connect(bus.bass); arpBus = ctx.createGain(); arpBus.connect(bus.arp); }
export function newBassBus(at){ if(bassBus) fade(bassBus, Math.max(ctx.currentTime, at || 0)); bassBus = ctx.createGain(); bassBus.connect(bus.bass); }
export function newArpBus(at){ if(arpBus) fade(arpBus, Math.max(ctx.currentTime, at || 0)); arpBus = ctx.createGain(); arpBus.connect(bus.arp); }
export function dropClickBus(at){
  const now = ctx.currentTime;
  if(!at) for(const cb of dying) fade(cb, now);      // now: whatever was still waiting for its bar line goes too
  if(machBus){ const mb = machBus; machBus = null; fade(mb, Math.max(now, at || 0)); }
  if(bassBus){ const bb = bassBus; bassBus = null; fade(bb, Math.max(now, at || 0)); }
  if(arpBus){ const ab = arpBus; arpBus = null; fade(ab, Math.max(now, at || 0)); }
  if(!clickBus) return;
  const cb = clickBus; clickBus = null; fade(cb, Math.max(now, at || 0));
}
function fade(cb, t){
  dying.add(cb);
  cb.gain.cancelScheduledValues(t); cb.gain.setValueAtTime(1, t); cb.gain.setTargetAtTime(0, t, .003);
  // disconnect on the audio clock, not the wall clock: paused from outside, the clock stands still and the bus must wait
  // (on this bus's own context: once that context is closed its buses just go)
  const c = ctx, tidy = () => { if(c.state !== 'closed' && c.currentTime < t + .12){ setTimeout(tidy, Math.max(60, (t + .15 - c.currentTime) * 1000)); return; } cb.disconnect(); dying.delete(cb); };
  setTimeout(tidy, Math.max(0, (t - c.currentTime) * 1000) + 150);
}
// One click on any context (live or offline): a sine blip, 2 ms in, 50 ms out.
export function clickAt(c, dest, t, freq, level){
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .05);
  o.connect(g).connect(dest); o.start(t); o.stop(t + .06);
}
export const click = (t, accent, level) => clickAt(ctx, clickDest(), t, accent ? 1600 : 1100, level);

// ---- reference tones in the key, sung against the drone ----
export const rootFreq = () => { let f = FREQ[S.key] * washRate(); while(f < 200) f *= 2; return f; };
export function tone(f, level, decay){
  unlock();
  const t = ctx.currentTime, g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .02); g.gain.setValueAtTime(level, t + decay * .6); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
  g.connect(bus.master);
  [[1,1],[2,.3],[3,.08]].forEach(([m, a]) => { const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.value = f * m; og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + decay + .05); });
  if(!hooks.running()) idle((decay + .5) * 1000);   // a tone while stopped lets the context close again afterwards
}

// The swell chain back to neutral (Groove mode): no brightness filter, full level.
export function flatSwell(){
  if(!ctx) return;
  settle(bus.swellLP.frequency, 20000, .05); settle(bus.swellAmp.gain, 1, .05);
}
