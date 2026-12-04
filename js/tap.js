// Tap Clock (?tap): tap any key on the beat; the music starts as a steady partner and hands the clock over to you as
// your tapping stays even. Errorless: nothing here calls a tap wrong. Loaded only with ?tap (app.js imports it on
// demand), so normal use never downloads it. The clock math is pure, in tapclock.js; this is the page around it:
// keys → the audio clock, the beat-at-a-time scheduler, calibration, the screen and the session log.
import { ctx, bus, unlock, idle, washStart, washStop, clickAt, getUrlBuf } from './audio.js';
import { clockUpdate, clockReset, clk } from './clock.js';
import { S, keyLabel, washWanted, isMachine } from './state.js';
import { loadKit, kitOf, beatOf, scheduleQuarter } from './machine.js';
import * as TC from './tapclock.js';

const $ = id => document.getElementById(id);
const PREFS = 'backtrack-tap', LOG = 'backtrack-tap-log';
const LOG_MAX = 50;          // sessions kept on this device (the oldest go first)
const LOOKAHEAD = .1;        // s: a pulse is put on the audio clock this far ahead, so a tap changes the very next one
const TICK = 25;             // ms between scheduler runs
const CAL_BPM = 90;          // calibration's click when no session has set a tempo yet
const LEVEL = [.3, .14];     // click levels: the accent / every other pulse (the click-only levels of the groove)
const SLIPS = { KeyN: 'nothing', KeyT: 'tapping', KeyP: 'pitch', KeyV: 'vowel' };

let prefs = { cal: 0, calTouch: 0, pin: null, bpm: 0, label: '', view: 'road' };   // cal: keys, calTouch: the screen (each has its own delay)
try{ Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS) || '{}')); }catch(e){}
const savePrefs = () => { try{ localStorage.setItem(PREFS, JSON.stringify(prefs)); }catch(e){} };

let app = { stopApp(){}, running: () => false };
let phase = 'closed';        // closed · idle (counting the start taps) · playing · cal · ask (What slipped?)
let c = null, out = null, mach = null, kitP = null, timer = 0, raf = 0, lastTick = 0, starts = [], beats = [], sess = null, cal = null, shown = {};

export const tapRunning = () => phase === 'playing' || phase === 'cal';
export const tapState = () => ({ phase, beats, clock: c, cal, prefs });   // (for tests in the browser)
// A call or the lock screen pausing the audio: stop (as Tune does), nothing to resume into.
export function tapPause(){ if(tapRunning()) stop(); }

export function initTap(hooks){
  Object.assign(app, hooks);
  const btn = $('tapbtn'); btn.hidden = false;
  btn.addEventListener('click', open);
  $('tcclose').addEventListener('click', close);
  $('tcstop').addEventListener('click', () => { if(phase === 'playing') stop(); else if(phase === 'cal') calEnd(true); });
  $('tccal').addEventListener('click', calStart);
  $('tcauto').addEventListener('click', () => setPin(null));
  $('tcpin').addEventListener('click', () => setPin(c ? c.dial : prefs.pin ?? 0));
  $('tcpinv').addEventListener('input', () => setPin(+$('tcpinv').value));
  $('tccopy').addEventListener('click', () => copyLog(false));
  $('tclast').addEventListener('click', () => copyLog(true));
  const lab = $('tclabel');
  lab.value = prefs.label || '';
  lab.addEventListener('change', () => { prefs.label = lab.value.trim().slice(0, 30); lab.value = prefs.label; savePrefs(); });
  $('tcexport').addEventListener('click', exportLog);
  for(const [id, v] of [['tcvroad', 'road'], ['tcvpend', 'pendulum']]) $(id).addEventListener('click', () => { prefs.view = v; savePrefs(); paint(); });
  initPad();
  for(const b of document.querySelectorAll('#tcask [data-slip]')) b.addEventListener('click', () => answer(b.dataset.slip));
  addEventListener('keydown', onKey, true);    // capture: before the app's own keys (Space, ←/→, Esc)
}

function open(){
  if(app.running()) app.stopApp();
  phase = 'idle'; starts = []; shown = {};
  $('tapclock').hidden = false; document.querySelector('main.wrap').inert = true;
  $('tapclock').focus();
  const dl = $('tclabels'); dl.replaceChildren(...[...new Set(logAll().map(s => s.label).filter(Boolean))].slice(-12).reverse().map(l => Object.assign(document.createElement('option'), { value: l })));
  if(isMachine()) kitP = loadKit(S.kit, getUrlBuf);     // fetched now, so the beat is ready by the 4th tap
  paint(); frames();
}
function close(){
  if(tapRunning()) stop(true);
  phase = 'closed'; cancelAnimationFrame(raf); raf = 0;
  $('tapclock').hidden = true; document.querySelector('main.wrap').inert = false;
  $('tapbtn').focus();
}

// ---- keys: any key is a tap (foot switches send keys too). Esc stops, or closes. Auto-repeat never taps. ----
const CONTROL = /^(Tab|Shift|Control|Alt|Meta|CapsLock|Fn|OS)$/;
function onKey(e){
  if(phase === 'closed' || e.metaKey || e.ctrlKey || e.altKey) return;
  if(!tapRunning() && CONTROL.test(e.key)) return;                   // stopped: Tab moves round the controls
  if(phase === 'idle' && e.target.id === 'tclabel'){                  // typing what this session practises
    if(e.key === 'Enter' || e.key === 'Escape'){ e.preventDefault(); e.stopImmediatePropagation(); if(e.key === 'Escape') e.target.value = prefs.label || ''; e.target.blur(); $('tapclock').focus(); }
    else e.stopImmediatePropagation();
    return;
  }
  if(phase === 'idle' && (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') && /^( |Enter|Arrow\w+)$/.test(e.key)) return;   // using a control
  e.stopImmediatePropagation(); e.preventDefault();
  if(e.repeat) return;
  if(e.key === 'Escape'){ if(phase === 'playing') stop(); else if(phase === 'cal') calEnd(true); else if(phase === 'ask') answer(null); else close(); return; }
  if(phase === 'ask'){ if(SLIPS[e.code]) answer(SLIPS[e.code]); return; }   // only N T P V (or Esc): a stray tap doesn't skip it
  input(e.timeStamp, e.code || e.key, 'key');
}
// One tap from a key or from the pad (the screen): the same tap, with its own calibration.
function input(perf, code, kind){
  light(code, perf);
  if(phase === 'idle') startTap(perf, code, kind);
  else if(phase === 'playing') playTap(perf, code, kind);
  else if(phase === 'cal') calTap(perf, kind);
}
// ---- the pad: a phone has no keys, so the screen's pad taps too (on touch down: no click delay) ----
function initPad(){
  const pad = $('tcpad');
  pad.addEventListener('pointerdown', e => {
    if(!['idle', 'playing', 'cal'].includes(phase) || e.button > 0) return;
    e.preventDefault(); input(e.timeStamp, 'Touch', 'touch');
  });
  pad.addEventListener('touchend', () => unlock(), { passive: true });   // iOS starts audio on a touch's end, not its start
  pad.addEventListener('contextmenu', e => e.preventDefault());
}
const calOf = kind => (kind === 'touch' ? prefs.calTouch : prefs.cal) || 0;

// The audio-clock time of what you heard at a key's own timestamp: clock.js keeps the audio clock against
// performance.now() (clk.k) and the output latency the browser reports (clk.lat); the calibration takes the rest.
function heard(perfMs, kind, withCal = true){
  clockUpdate(performance.now());
  return TC.heardTime(perfMs, clk.k, clk.lat, withCal ? calOf(kind) / 1000 : 0);
}

// ---- starting: four taps set the tempo (the median, as Tap tempo); the next pulse sounds one interval after the 4th ----
function startTap(perf, code, kind){
  if(!starts.length){ unlock(); clockReset(); }
  if(starts.length && (perf - starts[starts.length - 1].p) / 1000 > TC.START_GAP) starts = [];
  starts.push({ p: perf, k: code });
  if(starts.length < TC.START_TAPS){ paint(); return; }
  const times = starts.map(s => s.p / 1000), P = TC.startPeriod(times);
  const ready = ctx && ctx.state === 'running' && clk.k != null;
  const at = ready ? heard(perf, kind) : (ctx ? ctx.currentTime : 0);
  begin(P, at, times.slice(1).map((t, i) => t - times[i]));
}
function begin(P, at, seed){
  unlock();
  c = TC.createClock({ period: P, at, pinned: prefs.pin, seed });
  prefs.bpm = Math.round(TC.bpmOf(P)); savePrefs();
  sess = { at: new Date().toISOString(), key: S.key, label: prefs.label || '', drone: washWanted() ? S.dsrc : 'off', beat: isMachine() ? `${S.beat}.${S.kit}` : null, startBpm: +TC.bpmOf(P).toFixed(1),
    calMs: Math.round(prefs.cal), calTouchMs: Math.round(prefs.calTouch || 0), latencyMs: Math.round(clk.lat * 1000), pinned: prefs.pin, pins: [], checks: [],
    taps: starts.map((s, i) => ({ k: s.k, beat: i - TC.START_TAPS + 1, ms: null })), slipped: null };
  starts = []; trail = []; seen = new Map(); beats = [{ t: at, accent: false, i: 0 }];   // pulse 0 = the 4th start tap: the pendulum swings from it
  out = ctx.createGain(); out.connect(bus.click);
  mach = null;
  if(isMachine()){                                       // Groove's machine beat follows the clock (the loops can't)
    const g = ctx.createGain(); g.connect(bus.drums);
    mach = { c: ctx, dest: g, open: [], kit: null, beat: S.beat };
    (kitP || (kitP = loadKit(S.kit, getUrlBuf))).then(k => {
      if(mach && mach.dest === g){ mach.kit = k; if(!k.count) note(`Couldn’t load the ${kitOf(S.kit).name} sounds. They come from archive.org the first time.`); }
    });
  }
  phase = 'playing'; document.activeElement && document.activeElement.blur && document.activeElement.blur(); $('tapclock').focus();
  washStart(1.5);
  lastTick = performance.now(); schedule(); timer = setInterval(schedule, TICK);
  paint();
}
function schedule(){
  if(!ctx || !c) return;
  const perf = performance.now(); TC.glide(c, (perf - lastTick) / 1000); lastTick = perf;
  for(const p of TC.due(c, ctx.currentTime + LOOKAHEAD)){
    const t = Math.max(p.t, ctx.currentTime + .005), accent = (p.i - 1) % (TC.BEATS_PER_BAR * TC.TAPS_PER_BEAT) === 0, beat = p.i % TC.TAPS_PER_BEAT === 0;
    if(!mach || S.click !== 'off') clickAt(ctx, out, t, accent ? 1600 : 1100, beat ? LEVEL[0] * (accent ? 1 : .8) : LEVEL[1]);
    if(mach) scheduleQuarter(mach, mach.beat, (p.i - 1) % TC.BEATS_PER_BAR, t, c.P);
    beats.push({ t, accent, i: p.i }); if(beats.length > 8) beats.shift();
  }
}
function playTap(perf, code, kind){
  const h = heard(perf, kind), r = TC.tap(c, h);
  trail.push(h); if(trail.length > 12) trail.shift();
  sess.taps.push(r.ignored ? { k: code, beat: null, ms: null, double: true } : { k: code, beat: r.i, ms: Math.round(r.err * 1000) });
  if(r.check) sess.checks.push({ tap: r.check.tap, dial: +r.check.dial.toFixed(3), target: +r.check.target.toFixed(3),
    steadiness: r.check.steadiness == null ? null : +r.check.steadiness.toFixed(4), bpm: +r.check.bpm.toFixed(1) });
}
function stop(quiet){
  clearInterval(timer); timer = 0;
  if(out && ctx){ const g = out; g.gain.setTargetAtTime(0, ctx.currentTime, .01); setTimeout(() => g.disconnect(), 300); }
  out = null; washStop(quiet ? .3 : 2);
  if(mach && ctx){ const g = mach.dest; g.gain.setTargetAtTime(0, ctx.currentTime, .02); setTimeout(() => g.disconnect(), 400); }
  mach = null;
  if(phase === 'playing' && sess){
    sess.endBpm = +TC.bpmOf(c.P).toFixed(1); sess.driftBpm = +(sess.endBpm - sess.startBpm).toFixed(1);
    sess.endDial = +c.dial.toFixed(3); sess.endedAt = new Date().toISOString(); logAdd(sess);
  }
  phase = sess && !quiet ? 'ask' : 'idle'; if(quiet) sess = null;
  idle(2600); paint();
}
function answer(slip){
  if(sess){ sess.slipped = slip; logPut(sess); }
  sess = null; phase = 'idle'; paint();
}
function setPin(v){
  prefs.pin = v; savePrefs();
  if(phase === 'playing' && sess){                                    // logged, so a hand on the dial isn't read as the app's
    const e = { tap: c.taps, pin: v == null ? null : +(+v).toFixed(2) }, last = sess.pins[sess.pins.length - 1];
    if(last && last.tap === e.tap) sess.pins[sess.pins.length - 1] = e; else sess.pins.push(e);
  }
  if(c) TC.pin(c, v);
  paint();
}

// ---- calibration: CAL_LEAD clicks to settle in, then CAL_BEATS whose taps' mean offset becomes "on the beat" ----
function calStart(){
  if(phase !== 'idle') return;
  unlock(); clockReset();
  const P = 60 / (prefs.bpm || CAL_BPM), t0 = ctx.currentTime + .4, n = TC.CAL_LEAD + TC.CAL_BEATS;
  out = ctx.createGain(); out.connect(bus.click);
  cal = { P, clicks: Array.from({ length: n }, (_, i) => t0 + i * P), offs: [] };
  cal.clicks.forEach((t, i) => clickAt(ctx, out, t, i % 4 ? 1100 : 1600, LEVEL[0]));
  beats = cal.clicks.map((t, i) => ({ t, accent: i % 4 === 0, i })); trail = []; seen = new Map();
  phase = 'cal'; $('tapclock').focus();
  timer = setTimeout(() => calEnd(false), ((t0 + n * P) - ctx.currentTime) * 1000 + 300);
  paint();
}
function calTap(perf, kind){
  cal.kind = kind;
  const h = heard(perf, kind, false), counted = cal.clicks.slice(TC.CAL_LEAD);
  trail.push(h); if(trail.length > 12) trail.shift();
  const near = counted.reduce((a, t) => Math.abs(h - t) < Math.abs(h - a) ? t : a, Infinity);
  if(Math.abs(h - near) <= TC.CAL_NEAR * cal.P) cal.offs.push(h - near);
  paint();
}
function calEnd(cancel){
  clearTimeout(timer); timer = 0;
  if(out && ctx){ const g = out; g.gain.setTargetAtTime(0, ctx.currentTime, .01); setTimeout(() => g.disconnect(), 300); }
  out = null;
  const m = cancel ? null : TC.calibrate(cal.offs, cal.P);
  const touch = cal.kind === 'touch';
  if(m != null){ prefs[touch ? 'calTouch' : 'cal'] = Math.round(m * 1000); savePrefs(); }
  phase = 'idle'; idle(2600);
  note(cancel ? '' : m != null ? `Calibrated ${touch ? 'the screen' : 'keys'}: your “on the beat” is ${sign(calOf(cal.kind))} ms` : 'A few more taps next time and it will take');
  paint();
}

// ---- the screen ----
const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
let noteText = '', noteTimer = 0;
function note(t){ noteText = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteText = ''; paint(); }, 6000); }
function put(id, text){ if(shown[id] !== text){ shown[id] = text; $(id).textContent = text; } }

function paint(){
  const el = $('tapclock'); if(!el) return;
  el.dataset.phase = phase;
  const pinned = prefs.pin != null;
  put('tch', phase === 'idle' ? (starts.length ? `Tap ${starts.length + 1} of ${TC.START_TAPS}` : `Tap here or any key ${TC.START_TAPS} times to begin`)
    : phase === 'playing' ? 'Tap with the music'
    : phase === 'cal' ? `Tap along with the click · ${Math.max(0, cal.offs.length)} of ${TC.CAL_BEATS}`
    : 'What slipped?');
  const dial = c ? c.dial : prefs.pin ?? 0;
  $('tcdialfill').style.width = (dial * 100).toFixed(1) + '%';
  put('tcdialv', dial.toFixed(2));
  const s = c ? TC.steadiness(c.intervals) : null;
  put('tcsteady', s == null ? (phase === 'playing' ? 'listening…' : '–') : `${(s * 100).toFixed(1)} %`);
  put('tcbpm', c ? `${Math.round(TC.bpmOf(c.P))}` : prefs.bpm ? `${prefs.bpm}` : '–');
  put('tcstart', c ? `started at ${Math.round(TC.bpmOf(c.P0))}` : 'bpm');
  put('tcmode', pinned ? `Pinned at ${(+prefs.pin).toFixed(2)}` : 'The app turns the dial');
  $('tcauto').setAttribute('aria-pressed', !pinned); $('tcpin').setAttribute('aria-pressed', pinned);
  $('tcpinv').hidden = !pinned; if(pinned && document.activeElement !== $('tcpinv')) $('tcpinv').value = prefs.pin;
  put('tccalv', `On the beat: keys ${sign(prefs.cal)} · screen ${sign(prefs.calTouch || 0)} ms`);
  put('tcbeat', isMachine() ? `${beatOf(S.beat)?.name || 'Beat'} on the ${kitOf(S.kit).name}` : S.sound === 'drums' ? 'Click (drum loops can’t follow you)' : 'Click');
  put('tcdrone', washWanted() ? `${S.dsrc === 'synth' ? 'Synth' : 'Wash'} in ${keyLabel(S.key)}` : 'No drone');
  put('tcnote', noteText || (phase === 'idle' ? 'Any key is a tap too, so a foot switch works. Esc stops.' : ''));
  { const n = logAll().length; put('tclogn', `${n} session${n === 1 ? '' : 's'}`); }
  put('tcsbpm', shown.tcbpm); put('tcssteady', s == null ? '…' : `${(s * 100).toFixed(1)} %`); put('tcsdial', dial.toFixed(2));
  $('tcvroad').setAttribute('aria-pressed', prefs.view !== 'pendulum'); $('tcvpend').setAttribute('aria-pressed', prefs.view === 'pendulum');
  $('tcask').hidden = phase !== 'ask';
  $('tcstop').hidden = !tapRunning();
  for(const b of ['tccal', 'tcclose', 'tclabel']) $(b).disabled = tapRunning();
}
// Each frame: the pulse circle lights as a click is heard (the audio clock minus the latency), and the numbers follow.
function frames(){
  cancelAnimationFrame(raf);
  const f = perf => {
    if(phase === 'closed') return;
    if(ctx && ctx.state === 'running'){
      clockUpdate(perf);
      const now = perf / 1000 + clk.k - clk.lat, b = beats.filter(x => x.t <= now).pop();
      const lit = b && now - b.t < .12;
      $('tcpulse').dataset.on = lit ? (b.accent ? 'accent' : 'beat') : '';
      if(phase === 'playing' || phase === 'cal') (prefs.view === 'pendulum' ? pendulum : road)(now, perf);
    }
    keysLit(perf);
    if(tapRunning() || phase === 'idle') paint();
    raf = requestAnimationFrame(f);
  };
  raf = requestAnimationFrame(f);
}

// ---- the session log (this device's localStorage): copy or export as JSON ----
function logAll(){ try{ const a = JSON.parse(localStorage.getItem(LOG) || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } }
function logWrite(a){ try{ localStorage.setItem(LOG, JSON.stringify(a.slice(-LOG_MAX))); }catch(e){ note('The log is full: export it, then it can start again'); } }
function logAdd(s){ const a = logAll(); a.push(s); logWrite(a); }
function logPut(s){ const a = logAll(), i = a.findIndex(x => x.at === s.at); if(i >= 0) a[i] = s; else a.push(s); logWrite(a); }
const logJson = (sessions = logAll()) => JSON.stringify({ app: 'BackTrack Tap Clock', version: 1, exported: new Date().toISOString(),
  constants: { tapsPerBeat: TC.TAPS_PER_BEAT, window: TC.WINDOW, checkEvery: TC.CHECK_EVERY, steady: TC.STEADY, unsteady: TC.UNSTEADY,
    raise: TC.RAISE, lower: TC.LOWER, glidePerSec: TC.GLIDE }, sessions }, null, 1);
async function copyLog(last){
  const a = logAll(), s = last ? a.slice(-1) : a;
  if(!s.length){ note('No sessions yet'); paint(); return; }
  try{ await navigator.clipboard.writeText(logJson(s)); note(last ? `Copied the last session${s[0].label ? ` (${s[0].label})` : ''} as JSON` : `Copied ${a.length} sessions as JSON`); }
  catch(e){ note('Copying was refused here: use Export'); }
  paint();
}
function exportLog(){
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([logJson()], { type: 'application/json' }));
  a.href = url; a.download = `backtrack-tap-log-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---- the hand guide: the home keys as the fingers rest; the key just tapped lights (space lights both thumbs) ----
const LIT_MS = 140;
let litAt = {}, keyEls = null;
function light(code, perf){ litAt[code] = perf; }
function keysLit(perf){
  keyEls = keyEls || [...document.querySelectorAll('#tchands .tck')];
  for(const k of keyEls){
    const on = perf - (litAt[k.dataset.k] ?? -1e9) < LIT_MS;
    if(on !== k.hasAttribute('data-on')) k.toggleAttribute('data-on', on);
  }
}

// ---- the road: beats come down it toward the "now" line just above the hands, and arrive on it exactly as heard.
// The road ahead is the clock's forecast (pulses already scheduled are fixed; later ones are where the clock now puts
// them). When a tap moves the clock, each mark glides to its new place (τ 90 ms) instead of jumping. Your taps leave
// a small dot where they landed, travelling on with the road: a trace, never a grade. A mark glides less the nearer it is, and is exactly
// on its pulse from 5 ms of a pulse's length before it, so it lands on the now line as the click is heard. ----
const AHEAD = 3.2, BEHIND = .5, GLIDE_TAU = .09;    // pulses visible ahead of now / after it; glide time constant (s)
let trail = [], seen = new Map(), lastPerf = 0;
function forecast(now){
  const P = cal ? cal.P : c ? c.P : .6, out = [];
  const last = beats.length ? beats[beats.length - 1] : null;
  for(const b of beats) if(b.t > now - BEHIND * P * 1.2) out.push(b);
  if(last && c && phase === 'playing') for(let i = last.i + 1; ; i++){
    const t = TC.pulseTime(c, i); if(t > now + (AHEAD + .5) * P) break;
    out.push({ i, t, accent: (i - 1) % (TC.BEATS_PER_BAR * TC.TAPS_PER_BEAT) === 0 });
  }
  return { out, P };
}
function road(now, perf){
  const cv = $('tcpend'), W = cv.clientWidth, H = cv.clientHeight;
  if(!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if(cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)){ cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  if(!pal || performance.now() - palAt > 2000){ pal = palette(); palAt = performance.now(); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const dt = Math.min(.1, Math.max(0, (perf - lastPerf) / 1000)); lastPerf = perf;
  const { out, P } = forecast(now), span = AHEAD * P;
  // a gentle perspective: the far end narrower and the beats closer together, so the near ones read as arriving
  const nowY = H - Math.max(18, H * .12), topY = Math.max(8, H * .04), wNear = Math.min(W - 32, Math.max(220, W * .5)), wFar = wNear * .38;
  const K = 2.2, ease = d => (1 - 1 / (1 + K * d)) / (1 - 1 / (1 + K));        // d: 0 at now … 1 at the far end
  const yOf = dt => dt >= 0 ? nowY - (nowY - topY) * ease(Math.min(1, dt / span)) : nowY + (-dt / (BEHIND * P)) * (H - nowY);
  const wOf = y => y >= nowY ? wNear : wFar + (wNear - wFar) * (y - topY) / (nowY - topY);
  // the road's edges, fading out toward the far end
  const grad = g.createLinearGradient(0, topY, 0, nowY); grad.addColorStop(0, 'transparent'); grad.addColorStop(.35, pal.line); grad.addColorStop(1, pal.line);
  g.strokeStyle = grad; g.lineWidth = 2;
  for(const sd of [-1, 1]){ g.beginPath(); g.moveTo(W / 2 + sd * wFar / 2, topY); g.lineTo(W / 2 + sd * wNear / 2, nowY); g.lineTo(W / 2 + sd * wNear / 2, H); g.stroke(); }
  // the now line
  g.strokeStyle = pal.muted; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - wNear / 2 - 10, nowY); g.lineTo(W / 2 + wNear / 2 + 10, nowY); g.stroke();
  // the beats: each one's shown time glides to the forecast
  const keep = new Map();
  for(const b of out){
    let t = seen.has(b.i) ? seen.get(b.i) : b.t;
    const tau = GLIDE_TAU * Math.min(1, Math.max(0, (b.t - now) / P));   // quicker as it nears: it lands on the beat as heard
    t = tau > .005 ? t + (b.t - t) * (1 - Math.exp(-dt / tau)) : b.t; if(Math.abs(b.t - t) < 1e-4) t = b.t;
    keep.set(b.i, t);
    const d = t - now; if(d > span || d < -BEHIND * P) continue;
    const y = yOf(d), w = wOf(y) * (b.accent ? .96 : .8), th = Math.max(3, (b.accent ? 9 : 6) * (w / wNear));
    const past = d < 0, arriving = !past && d < P * .12;
    g.globalAlpha = past ? Math.max(0, 1 + d / (BEHIND * P)) * .5 : y < topY + (nowY - topY) * .3 ? .35 + .65 * (y - topY) / ((nowY - topY) * .3) : 1;
    g.fillStyle = arriving || past ? pal.bob : b.accent ? pal.bob : pal.muted;
    g.beginPath(); g.roundRect(W / 2 - w / 2, y - th / 2, w, th, th / 2); g.fill();
  }
  g.globalAlpha = 1; seen = keep;
  // where your taps landed: small hollow dots that travel on with the road (beside the centre, never on top of a beat)
  g.strokeStyle = pal.muted; g.lineWidth = 1.5;
  for(const t of trail){
    const d = t - now; if(d < -BEHIND * P || d > span) continue;
    const y = yOf(d); g.globalAlpha = d < 0 ? Math.max(0, 1 + d / (BEHIND * P)) * .8 : .8;
    g.beginPath(); g.arc(W / 2 + wOf(y) / 2 + 12, y, 4, 0, 7); g.stroke();
  }
  g.globalAlpha = 1;
}

// ---- the pendulum: reaches one side exactly on each pulse, from the pulse just heard to the next one the clock
// expects (so it follows a tap that moves the beat); a cosine swing, slowest at the sides like a real one ----
let pal = null, palAt = 0;
function palette(){
  const cs = getComputedStyle($('tapclock'));
  return { line: cs.getPropertyValue('--border-color').trim() || '#ccc', muted: cs.getPropertyValue('--text-muted').trim() || '#888',
    bob: cs.getPropertyValue('--primary').trim() || '#36c', soft: cs.getPropertyValue('--primary-soft').trim() || '#eef' };
}
function pendulum(now){
  const cv = $('tcpend'), W = cv.clientWidth, H = cv.clientHeight;
  if(!W || !H) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if(cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)){ cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  if(!pal || performance.now() - palAt > 2000){ pal = palette(); palAt = performance.now(); }   // night mode can change mid-session
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  // where between two pulses: A = the last one heard, B = the next (scheduled, or where the clock now puts it)
  let A = null, B = null;
  for(const b of beats){ if(b.t <= now) A = b; else if(!B) B = b; }
  if(A && (!B || B.i !== A.i + 1)) B = { i: A.i + 1, t: c && phase === 'playing' ? TC.pulseTime(c, A.i + 1) : A.t + (cal ? cal.P : .6) };
  if(!A && B) A = { i: B.i - 1, t: B.t - (cal ? cal.P : c ? c.P : .6) };
  const u = A && B ? Math.min(1, Math.max(0, (now - A.t) / Math.max(.05, B.t - A.t))) : 0;
  const ph = A ? A.i + u : 0;
  // geometry: the pivot at the top centre, the bob reaching ~42 % of the width either side
  const r = Math.max(10, Math.min(26, Math.min(W, H) * .05));
  const reachW = W * .42 - r, L = Math.max(40, Math.min(H - r * 2.2, reachW / Math.sin(.9)));   // a wide swing (up to ~52°) on a tall screen too
  const px = W / 2, py = Math.max(r * .6, (H - L - r * 1.6) / 2);                                    // and the whole swing centred
  const amp = Math.asin(Math.min(.99, Math.min(reachW, L * Math.sin(1.0)) / L));
  const th = -amp * Math.cos(Math.PI * ph), bx = px + L * Math.sin(th), by = py + L * Math.cos(th);
  // the path, and a glow at the side just reached (stronger on "one"), fading over a quarter of the swing
  g.lineWidth = 1.5; g.strokeStyle = pal.line;
  g.beginPath(); g.arc(px, py, L, Math.PI / 2 - amp, Math.PI / 2 + amp); g.stroke();
  for(const sd of [-1, 1]){
    const ex = px + L * Math.sin(sd * amp), ey = py + L * Math.cos(sd * amp);
    const reached = A && Math.sign(-Math.cos(Math.PI * A.i)) === sd ? Math.max(0, 1 - u * 4) : 0;
    if(reached > 0){ g.globalAlpha = reached * (A.accent ? .9 : .5); g.fillStyle = pal.soft; g.beginPath(); g.arc(ex, ey, r * 2.1, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = pal.muted; g.lineWidth = 2; g.beginPath(); g.arc(ex, ey, r * 1.25, 0, 7); g.stroke();
  }
  g.strokeStyle = pal.muted; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py); g.lineTo(bx, by); g.stroke();
  g.fillStyle = pal.muted; g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill();
  g.fillStyle = pal.bob; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill();
}
