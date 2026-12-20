// The voice study (?feel): what David feels singing a vowel on a drone, logged beside what the mic measures, across
// the AirPods Pro listening modes. Loaded only with ?feel (app.js imports it on demand), so normal use never
// downloads it. The maths is pure, in feelmath.js; this is the page around it: the block, the trial's timeline on the
// audio clock, the ratings and the log.
//
// Measures, doesn't record (the 2026-12-01 decision stands): the mic is read through its own analyser, straight from
// the shared mic source (ahead of anything Tune puts on it: Tune's lowpass, tracker and lines are untouched), and only
// the numbers in a trial's record are kept.
import { ctx, idle, washStart, washStop, vowelApply } from './audio.js';
import { openMic, releaseMic, micSource, micInfo } from './mic.js';
import { S } from './state.js';
import * as F from './feelmath.js';

const $ = id => document.getElementById(id);
const PREFS = 'backtrack-feel', DB = 'backtrack-feel';
const FFT = 8192;            // the study's analyser (smoothing 0): 5.9 Hz a bin at 48 kHz
const PRE = 2.5;             // s of drone before the hold …
const ROOM = 1;              //   … the last of which is the room reading
const READ_MS = 40;          // the analyser is read at most this often (each read is one frame)
const GAP = 1.2;             // s between the last rating and the next trial's drone

let prefs = { pitches: F.DEFAULT_PITCHES, length: F.DEFAULT_LENGTH, hold: 5 };
try{ Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS) || '{}')); }catch(e){}
const savePrefs = () => { try{ localStorage.setItem(PREFS, JSON.stringify(prefs)); }catch(e){} };

let app = { stopApp(){}, running: () => false };
// closed · setup · listen (drone, room) · hold · rate · gap · paused · done
let phase = 'closed', block = null, queue = [], cur = null, cap = null, graph = null, t0 = 0, roomDbs = [], room = null, acc = null,
  ratings = [], raf = 0, lastRead = 0, lastCt = -1, gapTimer = 0, version = '', blocks = [], shown = {}, noteText = '', noteTimer = 0;

export const feelRunning = () => ['listen', 'hold', 'rate', 'gap'].includes(phase);
const inBlock = () => feelRunning() || phase === 'paused';   // a paused block keeps the keys, but the audio can sleep
export const feelState = () => ({ phase, block, queue, cur, ratings, prefs });   // (for tests in the browser)
// A call or the lock screen pausing the audio: pause the block (the mic closes; the trial goes back in the queue).
export function feelPause(){ if(feelRunning()) pause(); }

export function initFeel(hooks){
  Object.assign(app, hooks);
  const btn = $('feelbtn'); btn.hidden = false;
  btn.addEventListener('click', open);
  $('fvclose').addEventListener('click', close);
  for(const [id, label, code] of F.MODES){
    const b = document.createElement('button'); b.dataset.mode = id; b.innerHTML = `${label} <kbd>${code.slice(3)}</kbd>`;
    b.addEventListener('click', () => startBlock(id)); $('fvmodes').append(b);
  }
  F.RATINGS.forEach(([id, label], r) => {
    const row = document.createElement('div'); row.className = 'fvrow'; row.dataset.r = r;
    row.innerHTML = `<span class="fvrl">${label}</span><div class="fvdigits">${Array.from({ length: 10 }, (_, d) => `<button data-d="${d}" aria-label="${label} ${d}">${d}</button>`).join('')}</div>`;
    row.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if(b) rate(r, +b.dataset.d); });
    $('fvrate').append(row);
  });
  const P = $('fvpitches'), L = $('fvlen'), H = $('fvhold');
  P.value = prefs.pitches; L.value = prefs.length; H.value = prefs.hold;
  P.addEventListener('change', () => { prefs.pitches = F.parsePitches(P.value).map(F.noteName).join(' ') || F.DEFAULT_PITCHES; P.value = prefs.pitches; savePrefs(); paint(); });
  L.addEventListener('change', () => { prefs.length = Math.max(1, Math.min(200, Math.round(+L.value) || F.DEFAULT_LENGTH)); L.value = prefs.length; savePrefs(); paint(); });
  H.addEventListener('change', () => { prefs.hold = Math.max(2, Math.min(15, Math.round((+H.value || 5) * 2) / 2)); H.value = prefs.hold; savePrefs(); paint(); });
  $('fvdiscard').addEventListener('click', discard);
  $('fvpause').addEventListener('click', () => phase === 'paused' ? resume() : pause());
  $('fvend').addEventListener('click', () => endBlock());
  $('fvlast').addEventListener('click', () => copy(true));
  $('fvall').addEventListener('click', () => copy(false));
  $('fvexport').addEventListener('click', exportLog);
  addEventListener('keydown', onKey, true);       // capture: before the app's own keys (Space, ←/→, Esc)
  fetch('sw.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => { version = (t.match(/VERSION = 'backtrack-(v\d+)'/) || [])[1] || ''; }).catch(() => {});
}

function open(){
  if(app.running()) app.stopApp();
  phase = 'setup'; shown = {};
  $('feel').hidden = false; document.querySelector('main.wrap').inert = true; $('feel').focus();
  loadBlocks().then(paint);
  paint(); frames();
}
function close(){
  if(inBlock() || phase === 'done') endBlock(true);
  phase = 'closed'; cancelAnimationFrame(raf); raf = 0;
  vowelApply();                                    // the drone's own Vowel again (a trial turned it off)
  $('feel').hidden = true; document.querySelector('main.wrap').inert = false; $('feelbtn').focus();
}

// ---- keys: T / O / N choose the mode; 0–9 rate (vibration, effort, feels good, in turn); Backspace takes a rating
//      back; X discards the take; Esc pauses, then ends the block, then closes. Space or Enter resumes. ----
function onKey(e){
  if(phase === 'closed' || e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = e.target.tagName === 'INPUT';
  if(typing && e.key !== 'Escape') return;
  if((phase === 'setup' || phase === 'done') && /^(Tab|Shift|Enter| |Arrow\w+)$/.test(e.key)){
    e.stopImmediatePropagation(); return;   // let the controls work without Space starting the main transport
  }
  const mode = F.MODES.find(m => m[2] === e.code);
  let used = true;
  if(e.key === 'Escape'){ if(typing) e.target.blur(); else if(feelRunning()) pause(); else if(phase === 'paused') endBlock(); else close(); }
  else if(e.repeat) used = true;
  else if((phase === 'setup' || phase === 'done') && mode) startBlock(mode[0]);
  else if(['listen', 'hold', 'rate'].includes(phase) && e.code === 'KeyX') discard();
  else if(phase === 'rate' && /^Digit\d$|^Numpad\d$/.test(e.code)) rate(ratings.length, +e.code.slice(-1));
  else if(phase === 'rate' && e.key === 'Backspace'){ ratings.pop(); paint(); }
  else if(phase === 'paused' && (e.key === ' ' || e.key === 'Enter')) resume();
  else used = false;
  if(used){ e.preventDefault(); e.stopImmediatePropagation(); }
  else if(inBlock()) e.stopImmediatePropagation();   // nothing else reaches the app while a block runs
}

// ---- the mic: its own analyser on the shared source (a lease, as Tune and Sing take), fftSize 8192, smoothing 0 ----
let micGen = 0;
function attachMic(lease){
  cap = lease;
  const an = ctx.createAnalyser(), sink = ctx.createGain();
  an.fftSize = FFT; an.smoothingTimeConstant = 0; sink.gain.value = 0;   // the analyser must reach the destination to run; silently
  graph = { an, sink, x: new Float32Array(FFT), spec: new Float32Array(FFT / 2) };
  micSource(cap).connect(an); an.connect(sink).connect(ctx.destination);
}
function micOff(){
  micGen++;                                        // a pending permission prompt may outlive the pause or close
  if(graph){ try{ micSource(cap).disconnect(graph.an); graph.an.disconnect(); graph.sink.disconnect(); }catch(e){} graph = null; }
  if(cap){ releaseMic(cap); cap = null; }
}
const micNow = () => { const m = micInfo(); return { label: m.label || '', settings: m.settings || null, fellBack: m.fellBack || false }; };

// ---- a block: the mode tapped, then the pairs in shuffled order ----
let pending = null;                                // keep the choice if paused before the first mic opens
function startBlock(mode){
  if(phase !== 'setup' && phase !== 'done') return;
  const pitches = F.parsePitches(prefs.pitches);
  if(!pitches.length){ note('Type the pitches with their octaves, like A2 C3 D3'); return; }
  block = null; queue = []; pending = { mode, pitches };
  runBlock();
}
async function runBlock(){
  const me = ++micGen;
  phase = 'gap'; paint();
  try{
    const lease = await openMic();                 // starts getUserMedia inside the tap, also on resume
    if(me !== micGen){ releaseMic(lease); return; }
    attachMic(lease);
  }catch(e){
    if(me !== micGen) return;
    micOff(); pending = null; phase = block ? 'paused' : 'setup'; idle(800);
    note(e && e.name === 'NotAllowedError' ? 'The study needs the microphone (Settings ▸ Safari ▸ Microphone).' : 'Couldn’t open the microphone.');
    return;
  }
  if(pending){ createBlock(pending); pending = null; }
  next();
}
function createBlock({ mode, pitches }){
  const vowels = F.VOWELS.map(v => v[0]);
  const seed = (Math.random() * 2 ** 31) | 0;
  block = { id: new Date().toISOString(), appVersion: version, mode, pitches: pitches.map(F.noteName), vowels, length: prefs.length, seed,
    hold: prefs.hold, pre: PRE, room: ROOM, a4: +S.a4, sampleRate: ctx.sampleRate, fftSize: FFT, mic: micNow(), trials: [], discards: [], ended: null };
  queue = F.makeBlock(pitches, vowels, prefs.length, seed);
  putBlock(block);
}
function next(){
  clearTimeout(gapTimer);
  if(!queue.length){ endBlock(); return; }
  cur = queue.shift(); ratings = []; roomDbs = []; room = null; acc = null;
  droneOn(cur.midi);
  t0 = ctx.currentTime; lastCt = -1; phase = 'listen'; paint();
}
// The drone for a trial: plain, on the target's pitch class (the key), no progression, Vowel off. The study never saves
// to S: it lends washStart() those settings for one synchronous call and puts S back at once.
function droneOn(midi){
  const keep = { key: S.key, prog: S.prog, wash: S.wash, mode: S.mode, vowel: S.vowel };
  Object.assign(S, { key: F.keyOfMidi(midi), prog: 'off', wash: 'on', mode: 'groove', vowel: '0' });
  try{ vowelApply(); washStart(.8); } finally { Object.assign(S, keep); }
}
const droneNow = midi => S.dsrc === 'synth'
  ? { src: 'synth', key: F.keyOfMidi(midi), vol: +S.wvol, notes: S.snotes, tone: S.stone, octave: S.soct, temper: S.stemp }
  : { src: 'wash', key: F.keyOfMidi(midi), vol: +S.wvol };

// Each frame: read the analyser (at most every READ_MS, and only when the audio clock has moved) and move the trial on.
function frames(){
  cancelAnimationFrame(raf);
  const f = perf => {
    if(phase === 'closed') return;
    if(graph && ctx && ['listen', 'hold'].includes(phase)) step(perf);
    raf = requestAnimationFrame(f);
  };
  raf = requestAnimationFrame(f);
}
function step(perf){
  const t = ctx.currentTime - t0;
  if(perf - lastRead >= READ_MS && ctx.currentTime !== lastCt){
    lastRead = perf; lastCt = ctx.currentTime;
    graph.an.getFloatTimeDomainData(graph.x);
    if(phase === 'listen' && t >= PRE - ROOM) roomDbs.push(F.rmsDb(graph.x));
    else if(phase === 'hold'){
      graph.an.getFloatFrequencyData(graph.spec);
      acc.add(F.frame(graph.x, ctx.sampleRate, graph.spec, FFT, { midi: cur.midi, a4: +S.a4, roomDb: room }), graph.spec, F.keepBins(ctx.sampleRate, FFT));
    }
  }
  if(phase === 'listen' && t >= PRE){ room = F.roomOf(roomDbs); acc = F.accum(); cur.at = new Date().toISOString(); phase = 'hold'; paint(); }
  else if(phase === 'hold'){
    $('fvfill').style.width = (Math.min(1, (t - PRE) / block.hold) * 100).toFixed(1) + '%';
    if(t >= PRE + block.hold){ cur.result = acc.result(); washStop(1); phase = 'rate'; paint(); }
  }
}
function rate(r, d){
  if(phase !== 'rate' || r !== ratings.length) return;   // in turn: a tap on a later row waits for the earlier ones
  ratings.push(d); paint();
  if(ratings.length < F.RATINGS.length) return;
  saveTrial(); phase = 'gap'; paint();
  gapTimer = setTimeout(next, GAP * 1000);
}
function saveTrial(){
  const R = cur.result, v = F.VOWELS.find(x => x[0] === cur.vowel), binHz = ctx.sampleRate / FFT;
  block.trials.push({
    at: cur.at, block: block.id, n: block.trials.length + 1, mode: block.mode,
    target: F.noteName(cur.midi), midi: cur.midi, hz: +F.hzOf(cur.midi, +S.a4).toFixed(3), a4: +S.a4, vowel: cur.vowel, sung: v[1], repeat: !!cur.rep, retake: !!cur.retake,
    cents: F.r1(R.cents), spread: F.r1(R.spread), f0: F.r3(R.f0), levelDbfs: F.r1(R.levelDb), roomDbfs: F.r1(room), voiced: F.r3(R.voiced), frames: R.frames, voicedFrames: R.voicedFrames,
    harmonics: R.harmonics.map(F.r1),
    spectrum: R.spectrum ? { binHz: +binHz.toFixed(4), toHz: F.SPECTRUM_HZ, db: R.spectrum.map(F.r1) } : null,
    sampleRate: ctx.sampleRate, fftSize: FFT, hold: block.hold,
    ratings: Object.fromEntries(F.RATINGS.map(([id], i) => [id, ratings[i]])),
    mic: micNow(), drone: droneNow(cur.midi), appVersion: version,
  });
  putBlock(block);
}
// X: the take is thrown out (nothing of it kept but a note that it was), and its pair comes back later in the block.
function discard(){
  if(!['listen', 'hold', 'rate'].includes(phase)) return;
  washStop(.4);
  block.discards.push({ at: new Date().toISOString(), target: F.noteName(cur.midi), vowel: cur.vowel, during: phase });
  queue = F.requeue(queue, cur); putBlock(block);
  note('Discarded: it comes round again'); phase = 'gap'; paint();
  gapTimer = setTimeout(next, GAP * 1000);
}
// Esc (or a call): the take in hand goes back to the front, the drone stops and the mic closes.
function pause(){
  clearTimeout(gapTimer);
  if(['listen', 'hold', 'rate'].includes(phase) && cur){ queue.unshift(cur); }
  washStop(.4); micOff(); phase = 'paused'; idle(2600); paint();
}
function resume(){ if(phase === 'paused') runBlock(); }
function endBlock(quiet){
  clearTimeout(gapTimer);
  if(phase !== 'paused') washStop(.6);
  micOff(); pending = null;
  if(block && !block.ended){ block.ended = new Date().toISOString(); block.left = queue.length + (['listen', 'hold', 'rate'].includes(phase) ? 1 : 0); putBlock(block); }
  phase = quiet ? 'setup' : 'done'; cur = null; idle(2600); paint();
}

// ---- the log: one record per block in IndexedDB (backtrack-feel), written after every trial ----
let dbp = null;
function db(){
  return dbp = dbp || new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blocks', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
  });
}
function putBlock(b){
  const copy = JSON.parse(JSON.stringify(b)), i = blocks.findIndex(x => x.id === b.id);
  if(i >= 0) blocks[i] = copy; else blocks.push(copy);
  db().then(d => d.transaction('blocks', 'readwrite').objectStore('blocks').put(copy)).catch(() => note('Couldn’t save to this device’s log'));
}
function loadBlocks(){
  return db().then(d => new Promise(res => { const r = d.transaction('blocks').objectStore('blocks').getAll(); r.onsuccess = () => { blocks = (r.result || []).sort((a, b) => a.id < b.id ? -1 : 1); res(); }; r.onerror = () => res(); }))
    .catch(() => {});
}
const logJson = bs => JSON.stringify({ app: 'BackTrack voice study', version: 1, appVersion: version, exported: new Date().toISOString(),
  constants: { clarity: F.CLARITY, gateDb: F.GATE_DB, nearCents: F.NEAR, pitchSamples: F.PITCH_SAMPLES, fftSize: FFT, smoothing: 0, readMs: READ_MS, preSec: PRE, roomSec: ROOM, spectrumHz: F.SPECTRUM_HZ,
    levels: 'dBFS: RMS, a full-scale square is 0; harmonics and spectrum: the analyser’s dB (Blackman window, |X|/N), power-averaged over the voiced reads' },
  blocks: bs }, null, 1);
// Copying reads the cache (filled when the screen opens, and as trials are saved), so Safari still counts it as the tap.
async function copy(last){
  const bs = last ? blocks.slice(-1) : blocks;
  if(!bs.length){ note('No blocks yet'); return; }
  try{ await navigator.clipboard.writeText(logJson(bs)); note(last ? `Copied the last block (${bs[0].trials.length} trials) as JSON` : `Copied ${bs.length} blocks as JSON`); }
  catch(e){ note('Copying was refused here: use Export'); }
}
function exportLog(){
  if(!blocks.length){ note('No blocks yet'); return; }
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([logJson(blocks)], { type: 'application/json' }));
  a.href = url; a.download = `backtrack-voice-study-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---- the screen: during a trial only the note and the vowel (nothing that shows pitch), the bar for the hold's time ----
function note(t){ noteText = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { noteText = ''; paint(); }, 5000); paint(); }
function put(id, text){ if(shown[id] !== text){ shown[id] = text; $(id).textContent = text; } }
const MODE_NAME = id => (F.MODES.find(m => m[0] === id) || [, ''])[1];
function paint(){
  const el = $('feel'); if(!el) return;
  el.dataset.phase = phase;
  const n = F.parsePitches(prefs.pitches).length;
  put('fvdesign', n ? `${n} pitches × ${F.VOWELS.length} vowels = ${n * F.VOWELS.length} pairs${prefs.length > n * F.VOWELS.length ? `, ${prefs.length - n * F.VOWELS.length} repeated` : prefs.length < n * F.VOWELS.length ? ` (${prefs.length} of them)` : ''}` : 'No pitches read yet');
  put('fvlogn', `${blocks.length} block${blocks.length === 1 ? '' : 's'} · ${blocks.reduce((a, b) => a + b.trials.length, 0)} trials on this device`);
  put('fvmsg', noteText);
  const total = block ? block.trials.length + queue.length + (cur && ['listen', 'hold', 'rate'].includes(phase) ? 1 : 0) : 0;
  put('fvcount', block ? `${MODE_NAME(block.mode)} · ${block.trials.length} of ${total} rated` : '');
  if(cur){
    const v = F.VOWELS.find(x => x[0] === cur.vowel);
    put('fvtarget', F.noteName(cur.midi)); put('fvvowel', v[0]); put('fvword', `/${v[2]}/ · “${v[1]}” as in ${v[3]}`);
  }
  put('fvcue', phase === 'listen' ? 'Listen…' : phase === 'hold' ? 'Sing' : phase === 'rate' ? `Rate it: ${F.RATINGS[Math.min(ratings.length, 2)][1].toLowerCase()}` : phase === 'gap' ? '' : '');
  if(phase !== 'hold') $('fvfill').style.width = phase === 'rate' || phase === 'gap' ? '100%' : '0%';
  $('fvrate').style.visibility = ['rate', 'gap'].includes(phase) && cur ? '' : 'hidden';   // its room kept, so nothing moves when it shows
  for(const row of document.querySelectorAll('#fvrate .fvrow')){
    const r = +row.dataset.r; row.toggleAttribute('data-now', phase === 'rate' && r === ratings.length);
    for(const b of row.querySelectorAll('[data-d]')) b.setAttribute('aria-pressed', ratings[r] === +b.dataset.d);
  }
  $('fvpause').textContent = phase === 'paused' ? 'Resume (Space)' : 'Pause (Esc)';
  $('fvdiscard').disabled = !['listen', 'hold', 'rate'].includes(phase);
  $('fvend').hidden = phase !== 'paused';
  put('fvdone', phase === 'done' && block ? `Block done: ${block.trials.length} trials in ${MODE_NAME(block.mode)}${block.discards.length ? `, ${block.discards.length} discarded` : ''}. Saved on this device.` : '');
}
