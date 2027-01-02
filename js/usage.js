// The usage log: what this device does with BackTrack, kept only here, in this browser (IndexedDB 'backtrack-usage'),
// so David can read back how he really uses it (2026-12-04, David: "track my usage of the app with local logs on each
// device/browser … find insights into how I use it"). Nothing is sent unless Upload is on (upload.js: to David's own
// private GitHub repository, 2026-12-11). Setup ▸ Save ▸ Usage log shows a
// summary, copies it, what's new since the last copy, or the last 7 days, and exports the whole log as a JSON file.
// Each browser keeps its own log, and so does each iOS home-screen shortcut (each has its own storage): `device`
// names where a log came from.
// Events are small objects { t: ms since 1970, e: type, … }:
//   open    a launch: version, device, home screen or tab, the shortcut's name, a link's setup, screen, night/turn
//   start   play from stopped: mode, the preset (p), its name, s (mode key bpm sound beat drone prog noise), via, part
//   stop    the end of a session: mode, sec played (outside pauses left out), paused sec, why (you | timer)
//   pause / resume   paused from outside (lock screen, car, a call) and back
//   change  settings that changed, as { field: [from, to] } of S (and the View's tokens), debounced, with playing
//   car     the car's / lock screen's ⏭ ⏮ (dir, to), and Play/Pause/Stop
//   panel   a Setup section opened; tap: a button (Save as audio, Share …)
//   hide / show   the app went to the background and came back, with playing
//   error   an uncaught error (at most 10 a launch)
//   touch   one finger (or mouse) gesture: where, on what, how long and far, a slider's or dial's corrections (reach.js)
//   turn    the phone was turned, on this page or one beside it (steady.js's notes, taken along at the next launch or on going to the
//           background; `at` is when): how iOS left the page (found), what was put right (put), how it was 4.5 s later (left), frames a second, the first taps
// A change also carries taps: { n, path }, the touches since the change before (how many taps it took).
// No DOM besides the Usage panel and a few listeners; app.js supplies snap() and calls track().
import { S, LAYERS, LAYERS_ON, DESK, DESK_ON } from './state.js';
import { $, toast } from './ui.js';
import { initReach, tapMark, takeTaps, touchStats, touchLines, layoutNow } from './reach.js';
import { turns } from './steady.js';
import { initUpload, upload, cfg as upCfg, setCfg as upSet, repoOk, uploading } from './upload.js';

const DB = 'backtrack-usage', KEEP_DAYS = 400, DEV = 'backtrack-usage-device', COPIED = 'backtrack-usage-copied';
let dbp = null, snap = () => ({}), viewToks = () => [], cache = null, errors = 0, version = '';
function db(){
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('events', { autoIncrement: true });
    r.onsuccess = () => { const d = r.result; d.onclose = () => { dbp = null; }; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
}
const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
export function track(e, data = {}){
  const ev = { t: Date.now(), e, ...data };
  if(cache) cache.push(ev);
  const put = db().then(d => { const t = d.transaction('events', 'readwrite'); t.objectStore('events').add(ev); return done(t); }).catch(() => {});
  if(e === 'stop') put.then(() => upload('stop'));   // Upload (upload.js), when it's on: a session's end is a good moment
  else if(e === 'hide') put.then(() => upload('hide'));
}
// for Upload: the events after a key (each with its key as k), oldest first, and the newest key
async function after(key, n){
  try{
    const d = await db();
    return await new Promise((res, rej) => {
      const out = [], r = d.transaction('events').objectStore('events').openCursor(IDBKeyRange.lowerBound(key, true));
      r.onsuccess = () => { const c = r.result; if(c && out.length < n){ out.push({ ...c.value, seq: c.key }); c.continue(); } else res(out); };
      r.onerror = () => rej(r.error);
    });
  }catch(e){ return []; }
}
async function newest(){
  try{ const d = await db(); return await new Promise(res => { const r = d.transaction('events').objectStore('events').openCursor(null, 'prev'); r.onsuccess = () => res(r.result ? r.result.key : 0); r.onerror = () => res(0); }); }
  catch(e){ return 0; }
}
async function readAll(){
  try{ const d = await db(); return await new Promise((res, rej) => { const r = d.transaction('events').objectStore('events').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  catch(e){ return []; }
}
async function prune(){
  try{
    const d = await db(), cut = Date.now() - KEEP_DAYS * 864e5, t = d.transaction('events', 'readwrite'), r = t.objectStore('events').openCursor();
    r.onsuccess = () => { const c = r.result; if(c && c.value.t < cut){ c.delete(); c.continue(); } };   // oldest first: stop at the first one kept
    await done(t);
  }catch(e){}
}

// ---- where a log came from ----
export function deviceGuess(){
  const u = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && touch) ? 'iPad' : /Android/.test(u) ? 'Android'
    : /Macintosh|Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : 'other';
  const br = /CriOS\//.test(u) ? 'Chrome' : /FxiOS\//.test(u) ? 'Firefox' : /EdgiOS\/|Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox'
    : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'other';
  return `${os} ${br}${standalone() ? ' · home screen' : ''}`;
}
const standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
function device(){
  let d = null; try{ d = JSON.parse(localStorage.getItem(DEV)); }catch(e){}
  if(!d || !d.id){ d = { id: Math.random().toString(36).slice(2, 10), name: '', since: Date.now() }; try{ localStorage.setItem(DEV, JSON.stringify(d)); }catch(e){} }
  return d;
}
const deviceName = () => device().name || deviceGuess();
function setDeviceName(n){ const d = device(); d.name = n.trim().slice(0, 40); try{ localStorage.setItem(DEV, JSON.stringify(d)); }catch(e){} }

// ---- settings changes: every field of S that differs, and the View's tokens, 1.5 s after the last change (a slider
//      fires many times a second) ----
let base = null, changeTimer = 0, playingNow = () => false;
const flat = () => { const o = {}; for(const k of Object.keys(S)){ const v = S[k]; o[k] = v && typeof v === 'object' ? JSON.stringify(v) : v; } o.view = viewToks().join('/'); return o; };
let mark = 0;
export function noteChange(){ mark = tapMark(); clearTimeout(changeTimer); changeTimer = setTimeout(flushChange, 1500); }
function flushChange(){
  const now = flat(), ch = {};
  if(!base){ base = now; return; }
  for(const k of new Set([...Object.keys(base), ...Object.keys(now)])) if(String(base[k]) !== String(now[k])) ch[k] = [base[k] ?? null, now[k] ?? null];
  base = now;
  if(Object.keys(ch).length) track('change', { ch, playing: playingNow(), s: snap(), taps: takeTaps(mark) });
}

// ---- the summary: what the log says, in words (and the numbers behind them) ----
const fmt = sec => { const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`; };
const nice = k => String(k).replace(/^([A-G])b$/, '$1♭');   // key ids (Eb) as written
const top = (o, n = 5, f = fmt) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${nice(k)} ${f(v)}`).join(' · ');
const add = (o, k, v = 1) => { if(k != null && k !== '') o[k] = (o[k] || 0) + v; };
const hourName = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
export function summarize(events, days = 30){
  const since = Date.now() - days * 864e5, ev = events.filter(x => x.t >= since).sort((a, b) => a.t - b.t);
  const st = { days: 0, sessions: 0, sec: 0, mode: {}, modeN: {}, key: {}, bpm: {}, sound: {}, beat: {}, drone: {}, prog: {}, noise: {},
    hour: {}, weekday: {}, via: {}, changed: {}, changedPlaying: {}, panel: {}, car: {}, taps: {}, lengths: [], timerEnds: 0, errors: 0, launches: 0 };
  const dayset = new Set();
  // time is given to the settings sounding: from a start or a change while playing to the next change, pause or stop
  let cur = null, segAt = 0, held = false;
  const credit = to => {
    if(!cur || held) return;
    const d = Math.min(Math.max(0, (to - segAt) / 1000), 4 * 3600), s = cur;
    add(st.mode, s.m, d); add(st.key, s.k, d);
    if(s.m === 'groove'){ add(st.bpm, s.bpm, d); add(st.sound, s.snd, d); if(s.beat) add(st.beat, s.beat, d); add(st.drone, s.drone, d); if(s.prog && s.prog !== 'off') add(st.prog, s.prog, d); }
    if(s.m === 'noise') add(st.noise, s.noise, d);
  };
  let lastT = 0;
  for(const x of ev){
    if(x.e === 'open') st.launches++;
    if(x.e === 'start'){
      credit(x.t); cur = x.s || { m: x.mode }; segAt = x.t; held = false;
      st.sessions++; add(st.modeN, x.mode); add(st.via, x.via || 'button');
      const dt = new Date(x.t); add(st.hour, dt.getHours()); add(st.weekday, ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dt.getDay()]);
      dayset.add(dt.toDateString());
    } else if(x.e === 'change'){
      for(const k of Object.keys(x.ch || {})){ add(st.changed, k); if(x.playing) add(st.changedPlaying, k); }
      if(cur && x.playing){ credit(x.t); cur = x.s || cur; segAt = x.t; }
    } else if(x.e === 'pause'){ credit(x.t); held = true; }
    else if(x.e === 'resume'){ held = false; segAt = x.t; }
    else if(x.e === 'stop'){
      credit(x.t); cur = null;
      if(x.sec != null){ st.sec += x.sec; st.lengths.push(x.sec); }
      if(x.why === 'timer') st.timerEnds++;
    } else if(x.e === 'open' && cur){ credit(lastT); cur = null; }   // the app was ended mid-session: counted to the last thing it logged
    else if(x.e === 'panel') add(st.panel, x.name);
    else if(x.e === 'car') add(st.car, x.cmd);
    else if(x.e === 'tap') add(st.taps, x.what);
    else if(x.e === 'desk') add(st.taps, `desk ${x.what} ${x.ch || x.tab || ''}`.trim());   // Desk tabs, mute and solo
    else if(x.e === 'error') st.errors++;
    lastT = x.t;
  }
  st.days = dayset.size;
  const L = [...st.lengths].sort((a, b) => a - b), median = L.length ? L[L.length >> 1] : 0;
  const n = x => String(x), cnt = v => n(v);
  const hours = Object.entries(st.hour).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, c]) => `${hourName(+h)} (${c})`).join(', ');
  const lines = [
    `BackTrack usage · ${deviceName()} · last ${days} days`,
    `${st.days} days played · ${st.sessions} sessions · ${fmt(st.sec)} in all${median ? ` · typical session ${fmt(median)}` : ''}${st.timerEnds ? ` · ${st.timerEnds} ended by the session length` : ''}`,
    st.sessions ? `Modes: ${Object.keys(st.modeN).sort((a, b) => (st.mode[b] || 0) - (st.mode[a] || 0)).map(m => `${m} ${fmt(st.mode[m] || 0)} (${st.modeN[m]})`).join(' · ')}` : 'No sessions yet.',
    Object.keys(st.key).length ? `Keys: ${top(st.key, 6)}` : '',
    Object.keys(st.bpm).length ? `Groove tempos: ${top(st.bpm, 5)}` : '',
    Object.keys(st.sound).length ? `Groove sound: ${top(st.sound, 3)}` : '',
    Object.keys(st.beat).length ? `Beats: ${top(st.beat, 5)}` : '',
    Object.keys(st.drone).length ? `Groove drone: ${top(st.drone, 3)}` : '',
    Object.keys(st.prog).length ? `Moves: ${top(st.prog, 4)}` : '',
    Object.keys(st.noise).length ? `Noise: ${top(st.noise, 4)}` : '',
    hours ? `Starts most at ${hours} · ${top(st.weekday, 7, cnt)}` : '',
    Object.keys(st.via).length ? `Started from: ${top(st.via, 6, cnt)}` : '',
    Object.keys(st.changed).length ? `Changed most: ${top(st.changed, 8, cnt)}` : '',
    Object.keys(st.changedPlaying).length ? `Changed while playing: ${top(st.changedPlaying, 6, cnt)}` : '',
    Object.keys(st.panel).length ? `Setup opened: ${top(st.panel, 8, cnt)}` : '',
    Object.keys(st.car).length ? `Car and lock screen: ${top(st.car, 6, cnt)}` : '',
    Object.keys(st.taps).length ? `Buttons: ${top(st.taps, 6, cnt)}` : '',
    ...touchLines(st.touch = touchStats(ev)),
    `${st.launches} launches${st.errors ? ` · ${st.errors} errors` : ''}`,
  ].filter(Boolean);
  delete st.lengths; st.medianSec = median;
  return { text: lines.join('\n'), stats: st };
}

// ---- Setup ▸ Save ▸ Usage log ----
async function refresh(){
  cache = await readAll();
  $('usum').textContent = summarize(cache).text;
  if(showMap) drawMap();
  $('ucount').textContent = `${cache.length} events kept since ${cache.length ? new Date(cache[0].t).toLocaleDateString() : 'today'}.`;
  showNew();
}
// Copy new: only the events since the last Copy new, so each paste into a chat is just what happened since
// (2026-12-05, David pasted Export all, the whole log, every time). The mark is the time of the last Copy new,
// kept in this browser (localStorage), so each home-screen shortcut has its own, as it has its own log. It moves only
// when the clipboard took the text; Export all and the other copies leave it alone.
const when = t => new Date(t).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
const copiedAt = () => +localStorage.getItem(COPIED) || 0;
const fresh = () => { const m = copiedAt(); return (cache || []).filter(x => x.t > m); };
function showNew(){
  const n = fresh().length, b = $('ucopynew');
  b.textContent = n ? 'Copy new' : 'Nothing new';
  b.disabled = !n;
  const m = copiedAt();
  $('unew').textContent = m ? `${n} new since ${when(m)}.` : '';
}
async function copyNew(){
  const ev = fresh(), m = copiedAt();
  if(!ev.length) return;
  const ok = await copy(logJson(ev, m ? { since: new Date(m).toISOString() } : {}),
    `Copied ${ev.length} new events${m ? ` since ${when(m)}` : ''}`);
  // the mark is now: the touches of this very tap were copied or come after it; the count shows again on the next opening
  if(ok){ try{ localStorage.setItem(COPIED, String(Date.now())); }catch(e){} const b = $('ucopynew'); b.textContent = 'Copied'; b.disabled = true; $('unew').textContent = 'Copy new starts again from here.'; }
}
// The thumb map: every finger touch of the last 30 days as a faint dot, upright on the left, sideways (turned or held
// sideways, in the page's frame) on the right; a touch that missed, or fell outside the control it reached, is a ring
// in the record colour.
let showMap = false;
function drawMap(){
  const cv = $('umap'), r = { width: cv.clientWidth, height: cv.clientHeight }, dpr = devicePixelRatio || 1;   // its own size, not the turned page's box
  if(!r.width || !r.height) return;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const c = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim() || '#888';
  c.scale(dpr, dpr);
  const W = r.width, H = r.height, pad = 10, lab = 16;
  const ev = (cache || []).filter(x => x.e === 'touch' && x.p === 't' && x.t >= Date.now() - 30 * 864e5);
  const up = ev.filter(x => x.L === 'up'), side = ev.filter(x => x.L !== 'up');
  const asp = (up[0] && up[0].H / up[0].W) || 844 / 390;
  const ph = H - 2 * pad - lab, pw = ph / asp, sw = Math.min(W - pw - 3 * pad, ph * asp), sh = sw / asp;
  const boxes = [[pad, pad, pw, ph, up, false, 'Upright'], [2 * pad + pw + (W - 3 * pad - pw - sw) / 2, pad + (ph - sh) / 2, sw, sh, side, true, 'Sideways']];
  c.font = `12px ${css.getPropertyValue('--font-body') || 'sans-serif'}`; c.textBaseline = 'top';
  for(const [x0, y0, w, h, xs, sw2, name] of boxes){
    c.strokeStyle = col('--border-color'); c.lineWidth = 1.5; c.beginPath(); c.roundRect(x0, y0, w, h, Math.min(w, h) * .12); c.stroke();
    c.fillStyle = col('--text-muted'); c.textAlign = 'center'; c.fillText(`${name} · ${xs.length}`, x0 + w / 2, y0 + h + 3);
    const a = Math.max(.08, Math.min(.5, 12 / Math.sqrt(xs.length + 1)));
    for(const t of xs){
      const [u, v] = !sw2 || t.L === 'land' ? [t.x, t.y] : [t.y, 1 - t.x], px = x0 + u * w, py = y0 + v * h;
      if(t.miss || t.off){ c.strokeStyle = col('--rec'); c.globalAlpha = .8; c.beginPath(); c.arc(px, py, 3.5, 0, 7); c.stroke(); }
      else { c.fillStyle = col('--primary'); c.globalAlpha = a; c.beginPath(); c.arc(px, py, 3, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }
  if(!ev.length){ c.fillStyle = col('--text-muted'); c.textAlign = 'center'; c.fillText('No finger touches yet', W / 2, H / 2 - 6); }
}
function setMap(on){
  showMap = on; $('umap').hidden = !on; $('usum').hidden = on;
  $('umapbtn').textContent = on ? 'Summary' : 'Thumb map'; $('umapbtn').setAttribute('aria-pressed', on);
  if(on) drawMap();
}

const logJson = (events, extra = {}) => JSON.stringify({ app: 'BackTrack usage log', version: 1, appVersion: version, device: deviceName(), deviceId: device().id,
  userAgent: navigator.userAgent, exported: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...extra, events }, null, 0);
async function copy(text, said){
  try{ await navigator.clipboard.writeText(text); toast(said); return true; }
  catch(e){ toast('Copying was refused here: use Export'); return false; }
}
function exportAll(){
  const ev = cache || [], name = `backtrack-usage-${deviceName().replace(/[^\w]+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([logJson(ev)], name, { type: 'application/json' });
  // the share sheet straight from the tap (iOS asks for that), else a download
  if(navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: name }).catch(() => {});
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
}

export function initUsage(h){
  snap = h.snap; playingNow = h.playing; viewToks = h.viewTokens || viewToks;
  const d = device();
  base = flat();
  // The version running is sw.js's VERSION (fetched fresh, as the modules are). The caches lag a deploy: on the first
  // launch after one, the new worker hasn't installed yet, so the newest cache is the previous version's.
  const fromCaches = () => (globalThis.caches?.keys?.() || Promise.resolve([])).then(k => { const v = k.map(x => +(x.match(/^backtrack-v(\d+)$/) || [])[1]).filter(Boolean); return v.length ? 'v' + Math.max(...v) : ''; });
  fetch('sw.js', { cache:'no-store' }).then(r => r.ok ? r.text() : '').then(t => (t.match(/VERSION = 'backtrack-(v\d+)'/) || [])[1] || fromCaches())
    .catch(fromCaches).then(v => { version = v || ''; }).catch(() => {}).finally(() => {
      const q = new URLSearchParams(location.search);
      track('open', { version, device: deviceName(), id: d.id, home: standalone(), shortcut: standalone() ? h.home() : undefined, link: q.get('p') || undefined,
        s: snap(), screen: `${screen.width}x${screen.height}`, L: layoutNow(), layers: LAYERS || undefined, desk: DESK || undefined, night: document.documentElement.dataset.theme === 'night', turn: !!document.documentElement.dataset.turn });
      for(const n of turns()) track('turn', n);
    });
  prune();
  initReach(track);
  // what's opened in Setup, and a few buttons
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tab], [data-opens], [data-lab], #audsave, #midisave, #sharelink, #copylink, #cardsend, #tapbtn');
    if(!b) return;
    if(b.dataset.tab || b.dataset.opens) track('panel', { name: b.dataset.tab || b.dataset.opens });
    else if(b.dataset.lab) track('tap', { what: 'lab-' + b.dataset.lab, on: b.dataset.flag ? !new URL(location.href).searchParams.has(b.dataset.flag) : undefined });
    else track('tap', { what: b.id });
  }, true);
  document.addEventListener('visibilitychange', () => { const on = document.visibilityState === 'visible'; if(!on) for(const n of turns()) track('turn', n); track(on ? 'show' : 'hide', { playing: playingNow() }); });
  addEventListener('error', e => { if(errors++ < 10) track('error', { msg: String(e.message).slice(0, 200), at: `${(e.filename || '').split('/').pop()}:${e.lineno}` }); });
  addEventListener('unhandledrejection', e => { if(errors++ < 10) track('error', { msg: String(e.reason && (e.reason.stack || e.reason.message) || e.reason).slice(0, 200) }); });
  // the panel
  const dev = $('udev');
  dev.placeholder = deviceGuess(); dev.value = d.name || '';
  dev.addEventListener('change', () => { setDeviceName(dev.value); refresh(); });
  dev.addEventListener('keydown', e => { if(e.key === 'Enter') dev.blur(); });
  document.querySelectorAll('[data-opens="usage"]').forEach(b => b.addEventListener('click', refresh));
  $('ucopynew').addEventListener('click', copyNew);
  $('ucopysum').addEventListener('click', () => { const s = summarize(cache || []); copy(s.text + '\n\n' + JSON.stringify(s.stats), 'Copied the summary'); });
  $('ucopylog').addEventListener('click', () => { const ev = (cache || []).filter(x => x.t >= Date.now() - 7 * 864e5); copy(logJson(ev), `Copied ${ev.length} events from the last 7 days`); });
  $('uexport').addEventListener('click', exportAll);
  $('umapbtn').addEventListener('click', () => setMap(!showMap));
  initUploadPanel();
  // Layers and the Desk on this phone (a home-screen shortcut's address can't take ?layers or ?desk): reload into one, or
  // out of it. One at a time: turning one on turns the other off.
  const screens = [['ulayers', 'Layers', LAYERS, LAYERS_ON, 'layers'], ['udesk', 'Desk', DESK, DESK_ON, 'desk']];
  for(const [id, name, on, keyOn, flag] of screens){
    const b = $(id); b.textContent = name + (on ? ' on' : ' off'); b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', `${name} screen is ${on ? 'on. Turn it off' : 'off. Turn it on'}`);
    b.addEventListener('click', () => {
      try{ for(const s of screens) localStorage.removeItem(s[3]); if(!on) localStorage.setItem(keyOn, '1'); }catch(e){ toast('This browser keeps no settings'); return; }
      track('tap', { what: flag + (on ? '-off' : '-on') });
      const u = new URL(location.href); for(const s of screens) u.searchParams.delete(s[4]); if(!on) u.searchParams.set(flag, '');
      setTimeout(() => location.replace(u.toString().replace(flag + '=', flag)), 150);   // the tap is logged first
    });
  }
}

// ---- Setup ▸ Save ▸ Usage log ▸ Upload: Off | On, the repository, the token, Send now and what happened last ----
const REPO_MINE = 'harmonicsystems/backtrack-usage';   // David's own: filled in when the field is empty, never a grey hint that reads as filled
// why Send now can't send, or '' when it can
function upWhy(c = upCfg()){
  return !c.on ? 'Upload is off' : !repoOk(c.repo) ? 'Type the repository as owner/name' : !c.token ? 'Paste the token first' : '';
}
function fillRepo(){
  if($('urepo').value.trim() || repoOk(upCfg().repo)) return;
  $('urepo').value = REPO_MINE; upSet({ repo: REPO_MINE, through: 0, run: '', err: '' });
}
function upShow(c = upCfg()){
  for(const b of document.querySelectorAll('#upon button')) b.setAttribute('aria-pressed', String((b.dataset.on === '1') === c.on));
  $('utokforget').hidden = !c.token;
  $('utoken').placeholder = c.token ? 'Saved on this phone (paste to replace)' : 'github_pat_…';
  const b = $('usend'); b.disabled = !c.on || uploading(); b.textContent = uploading() ? 'Sending…' : 'Send now';
  const st = !c.on ? 'Off: nothing is sent.'
    : !repoOk(c.repo) ? 'Type the repository as owner/name.'
    : !c.token ? 'Paste the token to start.'
    : uploading() ? 'Sending…'
    : c.err ? `Last try ${when(c.at)}: ${c.err}.`
    : c.sent ? `Sent ${when(c.sent)}. New events go after each session.`
    : 'Ready: new events go after each session.';
  $('ustat').textContent = st;
  const l = $('uplink'); if(l) l.textContent = c.on ? 'Upload: on ›' : 'Upload ›';
}
function initUploadPanel(){
  const c = upCfg();
  $('urepo').value = c.repo;
  if(c.on) fillRepo();
  for(const b of document.querySelectorAll('#upon button')) b.addEventListener('click', () => {
    const on = b.dataset.on === '1';
    upSet({ on }); if(on) fillRepo(); track('tap', { what: on ? 'upload-on' : 'upload-off' }); upShow();
  });
  $('urepo').addEventListener('change', () => {
    const v = $('urepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
    $('urepo').value = v; upSet({ repo: v, through: v === upCfg().repo ? upCfg().through : 0, run: v === upCfg().repo ? upCfg().run : '', err: '' }); upShow();
  });
  // the token is never shown again, never logged, never put in a link: it's read from the field and the field cleared
  $('utoken').addEventListener('change', () => { const v = $('utoken').value.trim(); $('utoken').value = ''; if(v){ upSet({ token: v, err: '' }); upShow(); } });
  for(const id of ['urepo', 'utoken']) $(id).addEventListener('keydown', e => { if(e.key === 'Enter') e.target.blur(); });
  $('utokforget').addEventListener('click', () => { upSet({ token: '', on: false }); toast('Token forgotten. Upload is off'); upShow(); });
  $('usend').addEventListener('click', async () => {
    fillRepo();
    const why = upWhy(); if(why){ toast(why); upShow(); return; }
    const p = upload('now'); upShow(); const r = await p; upShow();
    toast(r.err === 'off' ? (upWhy() || 'Not sent') : r.err ? r.err : r.sent ? `Sent ${r.sent} events` : 'Nothing new to send: everything is already there');
  });
  document.querySelectorAll('[data-opens="upload"]').forEach(b => b.addEventListener('click', () => { if(upCfg().on) fillRepo(); upShow(); }));
  initUpload({ after, newest, deviceId: () => device().id, deviceName }, (ev, extra) => logJson(ev, extra), c2 => upShow(c2));
  upShow();
}
