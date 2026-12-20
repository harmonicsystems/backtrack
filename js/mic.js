// Sing's microphone (and the voice study's): one shared stream, opened only while something listens (or for a moment
// to name the inputs), and which input to use. Nothing is recorded or stored: Sing reads the mic through an analyser.
import { ctx, unlock, ensureCtx, setRouting, setAudioSession, idle, emit } from './audio.js';   // (ensureCtx: listing mics mustn't wake the audio)

const LAST = 'backtrack-mic-last';
const readJSON = k => { try{ return JSON.parse(localStorage.getItem(k) || 'null'); }catch(e){ return null; } };
export const currentInput = () => mic ? mic.input : (readJSON(LAST) || '');   // the live input's label, or the last one used
// ---- the mic: one shared stream, open only while something holds a lease on it (Sing listening, the voice study, Find mics).
//      Voice processing is off: it mangles instruments, and Sing wants the voice as it is. ----
let mic = null, opening = null, routeTimer = 0;
const micHooks = { ended(){}, input(){} };
export const setMicHooks = h => Object.assign(micHooks, h);
export const micOpen = () => !!mic;
export const micActive = () => !!(mic || opening);               // open or opening: the context mustn't close under it
// For the audio x-ray: what the open mic is and what the browser says it's doing.
export function micInfo(){
  if(!mic) return { open:false, label: currentInput() };
  const tr = mic.stream.getAudioTracks()[0];
  let settings = {}; try{ settings = tr ? tr.getSettings() : {}; }catch(e){}
  return { open:true, label: mic.input, settings, routes: mic.routes, fellBack: mic.fellBack, node: mic.node, users: mic.users };
}
export const micGranted = () => { try{ return !!localStorage.getItem('backtrack-mic'); }catch(e){ return false; } };

// Which mic. By default the phone's own (built-in) mic: iOS's Automatic choice with AirPods connected is their mic,
// which turns them into a call-quality headset both ways. 'auto' = let iOS choose; { id, label } = a named input.
// deviceId:{exact} makes WebKit call setPreferredInput; ids are per site and survive reloads, so the built-in mic's
// id, found once (names appear only after the mic has been on in a page load), is remembered in BUILTIN.
const PICK = 'backtrack-mic-pick', BUILTIN = 'backtrack-mic-builtin', BASE = { echoCancellation:false, noiseSuppression:false, autoGainControl:false, channelCount:1 };
export const micPick = () => readJSON(PICK);                                    // null (built-in, the default) | 'auto' | { id, label }
export function setMicPick(p){ try{ if(p) localStorage.setItem(PICK, JSON.stringify(p)); else localStorage.removeItem(PICK); }catch(e){} }
export const builtinMic = () => readJSON(BUILTIN);                              // { id, label } once found
// Inputs with names. Browsers only name them once the mic has been on in this page load.
export async function listMics(){
  try{ return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.label); }catch(e){ return []; }
}
// The built-in mic among named inputs: by its name ("iPhone Microphone", "… (Built-in)"), else the first input that
// isn't a headset. (Names are localized; the ids are what's kept.)
const HEADSET = /airpods|bluetooth|headset|headphone|buds|beats|hands-?free|usb/i, BUILT = /iphone|ipad|ipod|built-?in|internal|intégr|integr|intern|interno|eingebaut|内蔵|内建/i;
export function findBuiltin(list){
  const d = list.find(x => BUILT.test(x.label) && !HEADSET.test(x.label)) || list.find(x => !HEADSET.test(x.label));
  if(!d) return null;
  const b = { id:d.deviceId, label:d.label }; try{ localStorage.setItem(BUILTIN, JSON.stringify(b)); }catch(e){}
  return b;
}
const gum = c => navigator.mediaDevices.getUserMedia({ audio:c });
const withId = id => gum({ ...BASE, deviceId:{ exact:id } });
async function request(){   // a missing mediaDevices API can throw synchronously: let openStream clean up the route
  const p = micPick(), b = builtinMic(), id = p && p !== 'auto' ? p.id : !p && b ? b.id : null;
  // A chosen mic that's gone (unplugged, or this home-screen app's ids differ) falls back to Automatic rather than
  // failing to open. A real denial fails again at once, without a second prompt.
  return id ? withId(id).catch(() => gum(BASE).then(s => { s.fellBack = true; return s; })) : gum(BASE);
}
// The first time (the built-in mic's id not known yet), iOS may have picked a headset: now that the inputs have
// names, find the built-in mic and, if it isn't the one live, switch to it. (One quick reroute, once per install.)
async function preferBuiltin(stream){
  if(micPick() || builtinMic()) return stream;
  const b = findBuiltin(await listMics()), tr = stream.getAudioTracks()[0];
  if(!b || !tr || tr.label === b.label) return stream;
  try{ const s = await withId(b.id); stream.getTracks().forEach(t => t.stop()); return s; }catch(e){ return stream; }
}
function openStream(){
  setAudioSession('play-and-record'); setRouting(true); clearTimeout(routeTimer);   // the route change can briefly interrupt the context: not an "outside pause"
  const asked = request();
  let stream = null;
  return opening = (async () => {
    try{
      stream = await preferBuiltin(await asked); const tr = stream.getAudioTracks()[0];
      try{ localStorage.setItem('backtrack-mic', '1'); }catch(e){}
      const m = mic = { stream, node: ctx.createMediaStreamSource(stream), users:0, input: tr ? tr.label : '', fellBack: !!stream.fellBack, routes:0 };
      try{ localStorage.setItem(LAST, JSON.stringify(m.input)); }catch(e){}
      setTimeout(() => micHooks.input(m.input));                                  // the inputs have names now
      emit('mic', `open: ${m.input || '?'}${m.fellBack ? ' (fell back to Automatic)' : ''}`);
      if(tr){
        tr.addEventListener('configurationchange', () => { m.input = tr.label; m.routes++; micHooks.input(m.input); emit('mic', `rerouted: ${m.input}`); });
        tr.addEventListener('ended', () => { emit('mic', 'track ended'); if(mic === m) micHooks.ended(); });      // e.g. a chosen headset disconnected
      }
      return m;
    }catch(e){
      (stream ? Promise.resolve(stream) : asked).then(s => s.getTracks().forEach(t => t.stop())).catch(() => {});   // never leave a mic open behind a failure
      setAudioSession('playback'); idle(800); throw e;                 // (stopped, the context closes: nothing opened)
    }finally{
      opening = null; routeTimer = setTimeout(() => setRouting(false), 1200);      // iOS can reroute just after getUserMedia resolves
    }
  })();
}
// Resolves to a lease on the open mic (opening it if needed). Call from a tap: getUserMedia starts before any await.
// wake: false leaves a stopped session asleep (Find mics); the mic works on a suspended context.
export async function openMic({ wake = true } = {}){
  if(wake) unlock(); else ensureCtx();
  const shared = await (mic || opening || openStream());
  shared.users++;
  return { shared, closed:false };
}
function drop(m){
  try{ m.node.disconnect(); }catch(e){}
  m.stream.getTracks().forEach(t => t.stop());
  if(mic === m){ mic = null; emit('mic', 'closed'); setAudioSession('playback'); setTimeout(() => micHooks.input('')); idle(800); }   // (the pickers' "Listening with" line; stopped, the context closes)
}
// Give a lease back; the mic closes when nobody holds one.
export function releaseMic(cap){
  if(!cap || cap.closed) return;
  cap.closed = true;
  if(--cap.shared.users <= 0) drop(cap.shared);
}
export const micSource = cap => cap.shared.node;
// Hear the mic briefly, just so the browser names the inputs (call from a tap). Returns the named inputs.
export async function findMics(){
  const cap = await openMic({ wake:false });
  try{ return await listMics(); } finally{ releaseMic(cap); }
}
