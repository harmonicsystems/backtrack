// The Desk (?desk, or switched on for this phone in Setup ▸ Save ▸ Usage log; 2026-12-15, David picked three of five
// DAW ideas mocked up from his usage log: "get the transport bar figured out and get a channel strip view and the drone
// and tape XY pads up and running to some capacity"). Groove only.
//
// Three parts:
//   · a transport strip pinned to the bottom: ‹ key ›, Setup, − bpm +, then Tuning, Shuffle and its genre, play/stop
//     (it takes the place of the quick row and the thumb row);
//   · Mixer: a channel strip per layer (Click, Beat, Bass, Drone, Arp), a fader with mute and solo, and the layer's menu;
//   · FX: the room, the echo's time and the tape every layer shares (its XY pad: across = wow + flutter, up = hiss +
//     saturation + age), with each layer's own amounts at the foot of its widget (fxRow) and a status bar on top that
//     always says what's on (fxbar.js); and an XY pad for the Drone's sound (across = the
//     Synth's Notes, fuller to the right; up = its Tone, brighter to the top);
//   · the Vowel pad (2026-12-16): a vowel chart that puts formants on the drone (vowel.js), with the drone's harmonics
//     under the mouth's curve.
// As in Layers, every control mirrors a Setup control (sets its value or clicks it and fires the same event), so the
// app's own handlers do the work and nothing here writes S. Mute and solo are the one thing of its own: they set a
// level to 0 and remember what it was (kept on the phone, in `backtrack-desk`).
import { $, fill, openSheet, openSub, vowelWords, paintOutSpectrum } from './ui.js';
import { NOTES, TONES, levelsOf, partialScale } from './synth.js';
import { VOWELS, voiceOf, formants, vowelOf, vowelSpec, vowelResponse, padOf, fromPad, nearest, F1R, F2R, mouthAt, sylParts, patOf, LANGS, langOf, showLangs, SETS, setOf, traits, nearSets, SORTS, shapeOf } from './vowel.js';

import { track } from './usage.js';
import { LINK_MIX, S, sylsIn, sylAt, describe, progOffs, progEvery, progCode, droneAt, synthF, FREQ, tuning, playedNotes, synthVoicing, synthSpec, pcName, noiseName } from './state.js';
import { sweepRun, sweepHold, sweepOff, sweepNow, sweepKeep, droneSounding, beatSet, beatOff, layerTaps, ctx as actx } from './audio.js';
import { chordNow } from './staff.js';
import { clock } from './groove.js';
import { heardPos } from './clock.js';
import { meterOf } from './timeline.js';
import { focusPicture, observeCanvas } from './viewer.js';
import { initNoiseDesk } from './ndesk.js';
import { SPONDEES, WIDEST, kindOf, walk, patternOf, wordsIn, spondeeOf } from './spondee.js';
import { TAPE_KNOBS, layerFx, amountOf, tapeOn } from './fx.js';
import { statusBar } from './fxbar.js';
import { chordsPanel } from './cpad.js';
import { drumPanel } from './drumtab.js';
import { linePanel } from './lines.js';
import { lift, corners } from './depth.js';
import { DTABS, MAX_TABS, shownTabs, toggleTab, moveTab, withNoise } from './dtabs.js';
import { createScope, drawScope, PAGE_BARS, PAGE_COLS } from './scope.js';
import { createMeters, createKeys, drawMeters, drawLoud, drawKeys, noteName } from './meters.js';
import { createRoll, drawRoll, ROLL_BARS, LAYERS as ROLL_LAYERS } from './roll.js';
import { settings as askSettings } from './cards.js';
import { initGate, gapShow } from './gate.js';
import { gapView } from './gap.js';

const KEY = 'backtrack-desk';
// Hear (app.js): the same button as Setup ▸ Drone's, so one handler and one look
const hearBtn = () => { const b = document.querySelector('#panel-drone [data-hear]').cloneNode(true); b.classList.add('dhear'); return b; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
const fire = (src, ev) => src.dispatchEvent(new Event(ev, { bubbles:true }));
const opt = id => { const s = $(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent.trim() : ''; };
const machine = () => !!document.querySelector('#soundsw [data-sound="machine"][aria-pressed="true"]');
const clickMode = () => !!document.querySelector('#soundsw [data-sound="click"][aria-pressed="true"]');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let store = { tab:'mix', space:'desk', muted:[], solo:null, keep:{} };
try{ Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); }catch(e){}
const keepStore = () => { try{ localStorage.setItem(KEY, JSON.stringify(store)); }catch(e){} };

// A menu mirroring a Setup select (its options copied whenever they change).
function mirrorSel(id, label, cls = 'dsel'){
  const src = $(id), f = el('label', cls), s = el('select');
  if(label) f.append(el('span', 'dk', label));
  f.append(s); s.setAttribute('aria-label', label || src.getAttribute('aria-label') || id);
  let sig = '';
  const sync = () => {
    const now = [...src.options].map(o => o.value + '\u0001' + o.textContent + '\u0001' + (o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '') + (o.disabled ? 'd' : '')).join('\u0002');
    if(now !== sig){ sig = now; s.replaceChildren(...[...src.children].map(c => c.cloneNode(true))); }
    if(s.value !== src.value) s.value = src.value;
    s.disabled = src.disabled;
  };
  s.addEventListener('change', () => { src.value = s.value; fire(src, 'change'); });
  sync();
  return { node:f, sync };
}

// A chip row mirroring a Setup chip group: a tap clicks the Setup chip.
function mirrorChips(id, label){
  const src = $(id), row = el('div', 'dchips'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
  let sig = '';
  const sync = () => {
    const bs = [...src.querySelectorAll('button')].filter(b => !b.hidden);
    const now = bs.map(b => b.textContent).join('\u0001');
    if(now !== sig){ sig = now; row.replaceChildren(...bs.map((b, i) => { const c = el('button', 'dchip', b.textContent.trim()); c.type = 'button';
      c.addEventListener('click', () => { const t = [...src.querySelectorAll('button')].filter(x => !x.hidden)[i]; if(t) t.click(); }); return c; })); }
    [...row.children].forEach((c, i) => c.setAttribute('aria-pressed', bs[i] ? bs[i].getAttribute('aria-pressed') : 'false'));
  };
  sync();
  return { node:row, sync };
}

// A button that clicks another (the quick row's, the Shuffle button, the circle).
function proxy(target, cls, html, label){
  const b = el('button', cls); b.type = 'button'; b.innerHTML = html; if(label) b.setAttribute('aria-label', label);
  b.addEventListener('click', () => { const t = $(target); if(t && !t.disabled) t.click(); });
  return b;
}

// ---- the transport strip ----
// Two of them: the main screen's (pinned to the bottom) and the full-screen view's (in place of its quick row), so the
// transport reads the same whichever picture shows (David, 2026-12-15: "make the transport bar consistent across any
// visual display settings"). The full screen's Setup opens the sheet over the picture and its play/stop is a tap on the
// picture, as the view's own controls are, so a stop there keeps the picture (still) and a start comes `via: 'full'`.
function strip(id = 'dstrip', setupId = 'setupbtn', goId = 'go', view = null){
  const s = el('section', 'dstrip'); s.id = id; s.setAttribute('aria-label', 'Transport');
  const r1 = el('div', 'drow'), r2 = el('div', 'drow');
  const kv = el('span', 'dval'), bv = el('span', 'dval');
  // the key itself is a menu of all twelve (David's runs of up to 12 taps on ‹ › for one key change): one tap, one pick
  const kpick = el('label', 'dkey'), ksel = el('select'); ksel.id = id + '-key'; ksel.setAttribute('aria-label', 'Key');
  kpick.append(kv, ksel);
  let ksig = '';
  const ksync = () => { const src = $('key'); const now = [...src.options].map(o => o.value + o.textContent).join();
    if(now !== ksig){ ksig = now; ksel.replaceChildren(...[...src.options].map(o => o.cloneNode(true))); }
    if(ksel.value !== src.value) ksel.value = src.value; };
  ksel.addEventListener('change', () => { const src = $('key'); if(src.value === ksel.value) return; src.value = ksel.value; fire(src, 'change'); });
  const kdn = proxy('qkeydn', 'dbtn', '‹', 'Key down'), kup = proxy('qkeyup', 'dbtn', '›', 'Key up');
  const tdn = proxy('qbpmdn', 'dbtn', '−', 'Slower'), tup = proxy('qbpmup', 'dbtn', '+', 'Faster');
  const g1 = el('span', 'dgrp'), g2 = el('span', 'dgrp');
  g1.append(kdn, kpick, kup); g2.append(tdn, bv, tup);
  const setup = proxy(setupId, 'dbtn dsetup', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h9M15 6h2M3 14h3M9 14h8"/><circle cx="13.5" cy="6" r="1.8"/><circle cx="7.5" cy="14" r="1.8"/></svg>Setup', 'Open Setup');
  const sing = proxy('qsing', 'dbtn dsing', '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="2.5" width="6" height="10" rx="3"/><path d="M4.5 10a5.5 5.5 0 0 0 11 0M10 15.5V18"/></svg>', 'Sing: your voice as an orb');
  r1.append(g1, sing, setup, ...(view ? [view.node] : []), g2); if(view) s.append(view.menu);
  const a4 = mirrorSel('ga4', '', 'dsel dtune');                    // (the main screen has it on the status bar, fxbar.js)
  const shuf = proxy('shufbtn', 'dbtn dshuf', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h3.5c3 0 5 8 8 8H17"/><path d="M2 14h3.5c3 0 5-8 8-8H17"/><path d="M14.5 3.5 17 6l-2.5 2.5M14.5 11.5 17 14l-2.5 2.5"/></svg>', 'Shuffle: deal');
  const genre = mirrorSel('shufsel', '', 'dsel dgenre');
  const go = proxy(goId, 'dgo', '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M8 5.5v13l11-6.5z"/><rect class="st" x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>', 'Start');
  const ref = proxy('qref', 'dbtn dref', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 2.5v7a3 3 0 0 0 6 0v-7M10 12.5v5"/></svg><span></span>', 'Play the root of the chord sounding');
  r2.append(...(view ? [] : [a4.node]), ref, shuf, genre.node, go);
  s.append(r1, r2);
  const sync = () => {
    kv.textContent = $('qkey').textContent; ksync();
    bv.innerHTML = ''; bv.append($('qbpm').firstChild ? $('qbpm').firstChild.textContent : '', el('small', null, 'bpm'));
    kdn.setAttribute('aria-label', $('qkeydn').getAttribute('aria-label')); kup.setAttribute('aria-label', $('qkeyup').getAttribute('aria-label'));
    tdn.disabled = $('qbpmdn').disabled; tup.disabled = $('qbpmup').disabled;
    a4.sync(); genre.sync(); if(view) view.sync();
    ref.lastChild.textContent = $('qrefv').textContent; ref.classList.toggle('on', $('qref').classList.contains('on')); ref.disabled = $('qref').disabled;
    const run = document.body.dataset.running === 'true';
    go.setAttribute('aria-label', run ? 'Stop' : 'Start'); go.dataset.run = run;
  };
  return { node:s, sync };
}

// ---- Mixer: a channel strip per layer ----
const CHANNELS = [
  { id:'click', name:'Click', level:'cvol', sel:'cpat', color:'var(--ch-click)' },
  { id:'beat', name:'Beat', level:'dvol', sel:'mbeat', when: machine, color:'var(--ch-beat)', note: () => clickMode() ? 'Click only' : 'Drum loop' },
  { id:'bass', name:'Bass', level:'bvol', sel:'bline', color:'var(--ch-bass)' },
  { id:'drone', name:'Drone', level:'wvol', sel:'wash', color:'var(--ch-drone)' },
  { id:'arp', name:'Arp', level:'avol', sel:'apat', color:'var(--ch-arp)' },
  { id:'noise', name:'Noise', level:'nvol', color:'var(--ch-noise)', note: () => S.nlay === '1' ? noiseName() : 'Off' },
];
// (solo is the Desk's: Rest's two channels, added by ndesk.js through channel(), only mute)
const EXTRA = [];
const silenced = id => store.solo && CHANNELS.some(c => c.id === id) ? store.solo !== id : store.muted.includes(id);

// Put every level where mute and solo say: a silenced channel's level is kept and set to 0, a sounding one gets it back.
function applyMutes(){
  for(const c of [...CHANNELS, ...EXTRA]){
    const src = $(c.level), off = silenced(c.id);
    if(off && +src.value > 0){ store.keep[c.id] = src.value; src.value = '0'; fire(src, 'input'); fire(src, 'change'); }
    else if(!off && +src.value === 0 && store.keep[c.id] != null){ src.value = store.keep[c.id]; delete store.keep[c.id]; fire(src, 'input'); fire(src, 'change'); }
  }
  keepStore();
}

// Set a channel's level; moving a silenced one brings it back (the Mixer's faders and the Drum tab's levels).
function setLevel(c, v, end){
  const src = $(c.level), min = +src.min, max = +src.max, step = +src.step || .05;
  v = clamp(Math.round(v / step) * step, min, max);
  if(silenced(c.id)){ store.muted = store.muted.filter(x => x !== c.id); if(store.solo && store.solo !== c.id) store.solo = null; delete store.keep[c.id]; applyMutes(); }
  const s = String(+v.toFixed(2));
  if(s !== src.value){ src.value = s; fire(src, 'input'); }
  if(end) fire(src, 'change');
}
// The level shown: a silenced channel shows what it will come back to.
const levelNow = c => silenced(c.id) && store.keep[c.id] != null ? +store.keep[c.id] : +$(c.level).value;
// A channel's level as a row across (the Drum tab).
function levelRow(id, label){
  const c = CHANNELS.find(x => x.id === id), src = $(c.level), row = el('label', 'slider ddlevel'), tr = el('span', 'track'), i = el('input'), out = el('output');
  i.type = 'range'; i.min = src.min; i.max = src.max; i.step = src.step; i.setAttribute('aria-label', label + ' level');
  tr.append(i); row.append(el('span', null, label), tr, out);
  i.addEventListener('input', () => { setLevel(c, +i.value); sync(); });
  i.addEventListener('change', () => { setLevel(c, +i.value, true); sync(); });
  const sync = () => { const v = levelNow(c), off = silenced(id); if(+i.value !== v) i.value = v; fill(i); out.textContent = off ? 'muted' : Math.round(v * 100); row.classList.toggle('off', off); };
  sync();
  return { node:row, sync };
}

function channel(c){
  const src = $(c.level), min = +src.min, max = +src.max, step = +src.step || .05;
  const box = el('div', 'dch'); box.style.setProperty('--lc', c.color); box.dataset.ch = c.id;
  // the header is the layer's menu (its name with ▾, an invisible select over it) and what it plays, small, under it
  if(!CHANNELS.includes(c) && !EXTRA.includes(c)) EXTRA.push(c);
  const sel = c.sel ? mirrorSel(c.sel, '', 'dchhead') : { node: el('div', 'dchhead nomenu'), sync(){} }, name = el('b', 'dchn', c.name), sub = el('span', 'dchsub'), val = el('span', 'dchv');
  if(c.sel){ sel.node.querySelector('select').id = 'dch-' + c.id; sel.node.querySelector('select').setAttribute('aria-label', c.name + ': what it plays'); }
  sel.node.prepend(name);
  const fader = el('div', 'dfader'); fader.tabIndex = 0; fader.dataset.for = c.level;
  fader.setAttribute('role', 'slider'); fader.setAttribute('aria-label', c.name + ' level'); fader.setAttribute('aria-orientation', 'vertical');
  fader.setAttribute('aria-valuemin', min); fader.setAttribute('aria-valuemax', max);
  const fill = el('span', 'dfill'), cap = el('span', 'dcap'); fader.append(el('span', 'dticks'), fill, cap);
  const ms = el('div', 'dms');
  const m = el('button', 'dm', 'M'), so = el('button', 'ds', 'S'); m.type = so.type = 'button';
  m.setAttribute('aria-label', 'Mute ' + c.name); so.setAttribute('aria-label', 'Solo ' + c.name);
  ms.append(m, so); if(c.nosolo) so.hidden = true;
  box.append(sel.node, sub, val, fader, ms);
  const level = () => levelNow(c);
  const show = () => {
    const v = level(), p = (v - min) / (max - min);
    fill.style.height = (p * 100) + '%'; cap.style.bottom = `calc(${(p * 100).toFixed(1)}% - 10px)`;
    val.textContent = Math.round(v * 100); fader.setAttribute('aria-valuenow', Math.round(v * 100));
    const off = silenced(c.id); box.classList.toggle('off', off);
    m.setAttribute('aria-pressed', store.muted.includes(c.id)); so.setAttribute('aria-pressed', store.solo === c.id);
  };
  const set = (v, end) => { setLevel(c, v, end); show(); };
  let drag = null;
  const at = e => { const r = fader.getBoundingClientRect(); const turned = r.width > r.height * 1.2;   // a turned page lays the fader sideways
    return min + (max - min) * clamp(turned ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height, 0, 1); };
  fader.addEventListener('pointerdown', e => { fader.setPointerCapture(e.pointerId); drag = true; fader.classList.add('on'); set(at(e)); e.preventDefault(); });
  fader.addEventListener('pointermove', e => { if(drag) set(at(e)); });
  const end = () => { if(!drag) return; drag = null; fader.classList.remove('on'); set(+src.value, true); };
  fader.addEventListener('pointerup', end); fader.addEventListener('pointercancel', end);
  fader.addEventListener('keydown', e => {
    const d = { ArrowUp:step, ArrowRight:step, ArrowDown:-step, ArrowLeft:-step, PageUp:.2, PageDown:-.2 }[e.key];
    if(d != null){ e.preventDefault(); set(level() + d, true); }
    else if(e.key === 'Home' || e.key === 'End'){ e.preventDefault(); set(e.key === 'Home' ? min : max, true); }
  });
  m.addEventListener('click', () => {
    store.muted = store.muted.includes(c.id) ? store.muted.filter(x => x !== c.id) : [...store.muted, c.id];
    applyMutes(); show(); track('desk', { what:'mute', ch:c.id, on:store.muted.includes(c.id) });
  });
  so.addEventListener('click', () => { store.solo = store.solo === c.id ? null : c.id; applyMutes(); track('desk', { what:'solo', ch:c.id, on:store.solo === c.id }); });
  const sync = () => { show(); sel.sync();
    const menu = !!c.sel && (!c.when || c.when());
    if(c.sel){ sel.node.classList.toggle('nomenu', !menu); sel.node.querySelector('select').disabled = !menu; }
    sub.textContent = menu ? opt(c.sel).split(' · ')[0] : c.note ? c.note() : ''; };
  return { node:box, sync };
}

// ---- XY pads ----
// A pad: a box with a dot. onAt(x, y, phase) gets 0…1 from left and from the bottom; dot() says where to draw it (or null).
function pad(label, cls, onAt, dot){
  const p = el('div', 'dpad ' + cls); p.id = 'pad-' + cls.slice(1); p.setAttribute('role', 'group'); p.setAttribute('aria-label', label);   // the id names its touches in the usage log
  const d = el('span', 'ddot'); p.append(d);
  let drag = false, raf = 0, last = null;
  const at = e => { const r = p.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((r.bottom - e.clientY) / r.height, 0, 1)]; };
  const run = () => { raf = 0; if(last) onAt(last[0], last[1], 'move'); };
  p.addEventListener('pointerdown', e => { p.setPointerCapture(e.pointerId); drag = true; p.classList.add('on'); const [x, y] = at(e); onAt(x, y, 'start'); e.preventDefault(); });
  p.addEventListener('pointermove', e => { if(!drag) return; last = at(e); if(!raf) raf = requestAnimationFrame(run); });
  const end = e => { if(!drag) return; drag = false; p.classList.remove('on'); if(raf){ cancelAnimationFrame(raf); raf = 0; } const [x, y] = last || at(e); last = null; onAt(x, y, 'end'); };
  p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
  const sync = () => { const q = dot(); d.hidden = !q; if(q){ d.style.left = (q[0] * 100) + '%'; d.style.top = ((1 - q[1]) * 100) + '%'; } d.classList.toggle('near', !!(q && q[2])); };
  return { node:p, sync };
}

// A layer's own effects, at the foot of its widget (2026-12-21, David: "can we have each widget have the appropriate
// settings for adjusting those particular effects?"): how much of the shared reverb and echo it gets, and the tape on or
// off. ids: the layers this widget stands for (a switch when there are two). wake() runs before a change.
function fxRow(ids, wake = () => {}){
  const box = el('div', 'fxrow'), head = el('div', 'fxrh'), cells = el('div', 'fxcells'), pick = el('div', 'dchips');
  let id = ids[0];
  head.append(el('span', null, 'How much of each effect'));
  if(ids.length > 1){ pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Which layer');
    for(const x of ids){ const b = el('button', 'dchip', layerFx(x)[2]); b.type = 'button'; b.dataset.ly = x; b.addEventListener('click', () => { id = x; sync(); }); pick.append(b); }
    head.append(pick); }
  const send = (k, v) => { wake(); const f = $('fxamt'); f.value = `${id}.${k}.${v}`; fire(f, 'input'); };
  const amount = (k, name) => {
    const c = el('div', 'fxcell'), v = el('b'), bar = el('i'); c.tabIndex = 0; c.dataset.fx = k; c.setAttribute('role', 'slider'); c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', 100);
    c.append(el('small', null, name), v, bar);
    const set = n => { n = clamp(Math.round(n / 5) * 5, 0, 100); if(n !== amountOf(S, id, k)) send(k, n); sync(); };
    const at = e => { const r = c.getBoundingClientRect(), turned = r.height > r.width; return 100 * (turned ? (e.clientY - r.top - 6) / (r.height - 12) : (e.clientX - r.left - 6) / (r.width - 12)); };
    // the value waits for a sideways move or the finger's lift, so scrolling the page past it changes nothing
    let from = null;
    c.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if(from && (c.classList.contains('drag') || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5)){ c.classList.add('drag'); set(at(e)); } });
    c.addEventListener('pointerup', e => { if(from) set(at(e)); from = null; c.classList.remove('drag'); });
    c.addEventListener('pointercancel', () => { from = null; c.classList.remove('drag'); });
    c.addEventListener('keydown', e => { const now = amountOf(S, id, k), n = { ArrowUp:now + 5, ArrowRight:now + 5, ArrowDown:now - 5, ArrowLeft:now - 5, PageUp:now + 20, PageDown:now - 20, Home:0, End:100 }[e.key]; if(n != null){ e.preventDefault(); set(n); } });
    return { node:c, sync(){ const n = amountOf(S, id, k); v.textContent = n; bar.style.width = n + '%'; c.setAttribute('aria-valuenow', n); c.setAttribute('aria-label', `${layerFx(id)[2]}: ${name.toLowerCase()}`); } };
  };
  const rev = amount('r', 'Reverb'), echo = amount('e', 'Echo');
  const tape = el('button', 'fxcell'), tv = el('b'); tape.type = 'button'; tape.dataset.fx = 't'; tape.setAttribute('role', 'switch'); tape.append(el('small', null, 'Tape'), tv);
  tape.addEventListener('click', () => { wake(); document.querySelector(`#fxt [data-fxt="${layerFx(id)[0]}"]`).click(); sync(); });
  cells.append(rev.node, echo.node, tape); box.append(head, cells);
  function sync(){
    box.style.setProperty('--lc', `var(--ch-${id})`); for(const b of pick.children) b.setAttribute('aria-pressed', b.dataset.ly === id);
    rev.sync(); echo.sync(); const on = tapeOn(S).includes(layerFx(id)[0]); tv.textContent = on ? 'On' : 'Off'; tape.setAttribute('aria-checked', on); tape.setAttribute('aria-label', layerFx(id)[2] + ': tape');
  }
  sync();
  return { node:box, sync };
}

// FX (the Tape tab until v153): what every layer shares. The room, the echo's time, what the tape is on, and the tape
// itself, as five dials or as the XY pad.
const TX = ['fxtw', 'fxtf'], TY = ['fxth', 'fxts', 'fxta'];
const avg = ids => ids.reduce((a, k) => a + +$(k).value, 0) / ids.length / 100;
function fxPanel(){
  const box = el('div', 'dpanel dfx'); box.dataset.pane = 'tape';
  const sec = (name, m) => { const d = el('div', 'dfxsec'); d.append(el('span', 'dk', name), m.node); return d; };
  const room = mirrorChips('fxr', 'Reverb: the room'), echo = mirrorChips('fxd', 'Echo: its time'), on = mirrorChips('fxt', 'Tape on');
  // A drag moves the knobs together and keeps their differences: each knob moves by how far the finger is from where the
  // group sat when the drag began (so Saturation 100 with Hiss 5 stays apart as the dot goes up).
  let base = null;
  const setK = (k, v, end) => { const src = $(k), s = String(clamp(Math.round(v / 5) * 5, 0, 100)); if(s !== src.value){ src.value = s; fire(src, 'input'); } if(end) fire(src, 'change'); };
  const xy = pad('Tape: across wow and flutter, up hiss, saturation and age', 'dtape', (x, y, phase) => {
    if(phase === 'start') base = { x:avg(TX), y:avg(TY), v:Object.fromEntries([...TX, ...TY].map(k => [k, +$(k).value])) };
    if(!base) return;
    for(const k of TX) setK(k, base.v[k] + (x - base.x) * 100, phase === 'end');
    for(const k of TY) setK(k, base.v[k] + (y - base.y) * 100, phase === 'end');
    if(phase === 'end') base = null;
  }, () => [avg(TX), avg(TY)]);
  xy.node.append(el('span', 'dax dax-x0', 'steady'), el('span', 'dax dax-x1', 'wobbly →'), el('span', 'dax dax-y1', '↑ worn'), el('span', 'dax dax-y0', 'clean'));
  const read = el('p', 'dread'); read.setAttribute('aria-live', 'polite');
  const rows = el('div', 'dtaperows'), dials = TAPE_KNOBS.map(([k, name]) => {
    const row = el('label', 'slider'), tr = el('span', 'track'), i = el('input'), o = el('output'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.dataset.for = k; i.setAttribute('aria-label', 'Tape: ' + name.toLowerCase());
    tr.append(i); row.append(el('span', null, name), tr, o); rows.append(row);
    i.addEventListener('input', () => setK(k, +i.value)); i.addEventListener('change', () => setK(k, +i.value, true));
    return () => { if(i.value !== $(k).value) i.value = $(k).value; fill(i); o.textContent = $(k).value; }; });
  const how = el('div', 'dchips'); how.setAttribute('role', 'group'); how.setAttribute('aria-label', 'Shape the tape with');
  for(const [k, n] of [['dials', 'Dials'], ['pad', 'Pad']]){ const b = el('button', 'dchip', n); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { store.tapeas = k; keepStore(); sync(); }); how.append(b); }
  const th = el('div', 'dfxth'); th.append(el('span', 'dk', 'Tape: the machine'), how);
  box.append(sec('Reverb: the room', room), sec('Echo: its time', echo), sec('Tape on', on), th, rows, xy.node, read);
  function sync(){ room.sync(); echo.sync(); on.sync(); xy.sync(); for(const d of dials) d();
    const pad = store.tapeas === 'pad'; rows.hidden = pad; xy.node.hidden = read.hidden = !pad; for(const b of how.children) b.setAttribute('aria-pressed', (b.dataset.k === 'pad') === pad);
    read.textContent = `Wow ${$('fxtw').value} · Flutter ${$('fxtf').value} · Hiss ${$('fxth').value} · Saturation ${$('fxts').value} · Age ${$('fxta').value}`; }
  return { node:box, sync };
}

// The Drone pad: the Synth's Notes across (thin to full) and its Tone up (dark to bright), one preset per cell.
const NX = ['root', 'octave', 'fifth', 'shruti', 'major', 'seventh', 'overtones'];
const TYS = ['pure', 'flute', 'reed', 'strings', 'organ', 'glass', 'sung'];   // (Sung follows the Voice: its levels are the voice's own)
// A sound of your own (drawn in Setup ▸ Synth) has no cell: the pad shows the preset nearest it, as a hollow dot
// (2026-12-19, David: "the settings should have some indication on the grid if timbre is changed").
function nearestOf(rows, ids, hex){
  const shape = h => { const a = levelsOf(h), m = Math.max(...a) || 1; return a.map(v => v / m); };
  const me = shape(hex); let best = -1, bd = Infinity;
  ids.forEach((id, i) => { const r = rows.find(x => x[0] === id); if(!r) return; const o = shape(r[2]); let d = 0; for(let k = 0; k < me.length; k++) d += (me[k] - o[k]) ** 2; if(d < bd){ bd = d; best = i; } });
  return best;
}
function dronePanel(){
  const box = el('div', 'dpanel'); box.dataset.pane = 'drone';
  const src = mirrorSel('wash', 'Drone', 'dsel dsrc');
  const head = el('div', 'dphead'); head.append(src.node, hearBtn());
  const tone = () => { const b = document.querySelector('#stp [data-stone][aria-pressed="true"]'); return b ? b.dataset.stone : null; };
  let cell = null;
  const xy = pad('Drone sound: across the Synth’s notes, up its tone', 'ddrone', (x, y, phase) => {
    const i = Math.min(NX.length - 1, Math.floor(x * NX.length)), j = Math.min(TYS.length - 1, Math.floor(y * TYS.length));
    if(phase === 'start') cell = null;
    const c = i + ',' + j; if(c === cell) return; cell = c;
    if($('wash').value !== 'synth'){ $('wash').value = 'synth'; fire($('wash'), 'change'); }
    if($('snp').value !== NX[i]){ $('snp').value = NX[i]; fire($('snp'), 'change'); }
    if(tone() !== TYS[j]){ const b = document.querySelector(`#stp [data-stone="${TYS[j]}"]`); if(b) b.click(); }
    if(phase === 'end') cell = null;
  }, () => {
    if($('wash').value !== 'synth') return null;
    const p = place();
    return [(p.i + .5) / NX.length, (p.j + .5) / TYS.length, p.ni || p.nj];
  });
  // where the Synth's settings sit: a preset's own cell, or the nearest one to a sound of your own
  const place = () => {
    let i = NX.indexOf($('snp').value), j = TYS.indexOf(tone()); const ni = i < 0, nj = j < 0;
    if(ni) i = Math.max(0, nearestOf(NOTES, NX, S.snotes));
    if(nj) j = Math.max(0, nearestOf(TONES, TYS, S.stone));
    return { i, j, ni, nj };
  };
  // the grid's names: notes along the bottom, tones up the side
  const gx = el('div', 'dgx'), gy = el('div', 'dgy');
  for(const id of NX) gx.append(el('span', null, (NOTES.find(n => n[0] === id) || [, id])[1].replace('Root + octave', 'Octave').replace('Open fifth', 'Fifth').replace('Shruti box', 'Shruti')));
  for(const id of [...TYS].reverse()) gy.append(el('span', null, (TONES.find(t => t[0] === id) || [, id])[1]));
  const wrapPad = el('div', 'dgrid'); wrapPad.append(gy, xy.node, el('span'), gx);
  const read = el('p', 'dread'); read.setAttribute('aria-live', 'polite');
  const more = el('button', 'linkbtn dmore', 'Synth in Setup ›'); more.type = 'button';
  more.addEventListener('click', () => { openSheet('setup'); openSub('synth'); });
  const fx = fxRow(['drone', 'arp']);
  box.append(head, wrapPad, read, more, fx.node);
  const name = (rows, id) => (rows.find(r => r[0] === id) || [, id])[1];
  const sync = () => { src.sync(); xy.sync(); fx.sync();
    const syn = $('wash').value === 'synth', p = syn ? place() : null;
    [...gx.children].forEach((e, k) => { e.classList.toggle('on', !!p && k === p.i); e.classList.toggle('near', !!p && k === p.i && p.ni); });
    [...gy.children].forEach((e, k) => { const j = TYS.length - 1 - k; e.classList.toggle('on', !!p && j === p.j); e.classList.toggle('near', !!p && j === p.j && p.nj); });
    if(!syn){ read.textContent = 'Touch the pad to play the Synth (the Wash has one sound).'; return; }
    const notes = p.ni ? `your own notes, nearest ${name(NOTES, NX[p.i])}` : opt('snp');
    const tn = p.nj ? `your own tone, nearest ${name(TONES, TYS[p.j])}` : name(TONES, tone()) + (tone() === 'sung' ? ' (' + voiceOf(S.voice)[1] + ')' : '');
    read.textContent = `${notes} · ${tn}${p.ni || p.nj ? '. Touch a cell to pick a preset.' : ''}`; };
  return { node:box, sync };
}

// ---- the Vowel pad (2026-12-16, David: "Vowel on its own would be helpful for understanding and practice before adding
//      to the drone"). A vowel chart: front vowels left, back right, close at the top, open at the bottom, so across is F2
//      and up is F1 (both logarithmic, vowel.js padOf). The eleven vowels sit where the averages put them; a drag moves the
//      mouth anywhere between, and lets go on a vowel's name when it ends near one. Behind the chart, faint lines where the
//      Synth's root has a harmonic (across for F2, up for F1): where the dot meets them, a formant lands on a harmonic.
//      Under it, the source and the filter: the drone's harmonics as stems, scaled by the mouth's curve. ----
const SNAP = .045;
const cssVar = (e, k) => getComputedStyle(e).getPropertyValue(k).trim();
// The drone's root now (the chord sounding, or the key's home when stopped), and whether its harmonics are known
// (the Synth's are; the Wash is a recording).
// sweep: how far a tuning sweep has moved the drone from the A set (a ratio; 1 with none)
let sweepK = 1;
function droneRoot(){
  const run = document.body.dataset.running === 'true' && clock.tl;
  const bar = run ? Math.max(0, clock.tl.at(heardPos(performance.now())).bar) : 0, d = droneAt(bar, S, run ? clock.tl.routine : null);
  return S.dsrc === 'synth' ? { f0: synthF(d) * sweepK, synth: true, bar: run ? bar : -1, R: run ? clock.tl.routine : null }
    : { f0: FREQ[d.key] * d.rate * tuning() * sweepK, synth: false };
}
// The Synth's partials as they sound in that bar, at the A set: each voice of the voicing (Pure or Even) with its tone's
// harmonics, named k × its note. Pairs closer than 0.05 Hz (two voices on one pitch) add up.
function synthPartials(R){
  const vc = synthVoicing(R.bar, S, R.R, tuning()), nl = levelsOf(playedNotes(S)), tl = levelsOf(S.stone), out = [];
  for(const v of vc){ const a0 = nl[v.n - 1] || 0; if(!a0) continue;
    const m = Math.round(69 + 12 * Math.log2(v.hz / (440 * tuning()))), name = pcName(m % 12) + (Math.floor(m / 12) - 1);
    for(let k = 1; k <= 16; k++){ const a = a0 * (tl[k - 1] || 0), f = v.hz * k; if(!a || f > 5000) continue;
      const same = out.find(p => Math.abs(p.f - f) < .05); if(same) same.a = Math.hypot(same.a, a); else out.push({ f, a, k, name }); } }
  const top = Math.max(...out.map(p => p.a), 1e-9); for(const p of out) p.db = 20 * Math.log10(p.a / top);
  return out;
}
// The Synth's spectrum on its root: each note n with its tone's harmonics k sounds harmonic n·k.
function synthSpectrum(){
  const nl = levelsOf(playedNotes(S)), tl = levelsOf(S.stone), a = new Float32Array(64);
  for(let n = 1; n <= 16; n++) for(let k = 1; k <= 16; k++) if(n * k <= 64) a[n * k - 1] += nl[n - 1] * tl[k - 1];
  return a;
}
// ---- the tuning sweep (the Vowel tab, 2026-12-21, David: "How would the tuning sweep work? I like how it is now so it
//      would be great to fine tune this"; he chose it with the accents). One vowel and one chord held while A moves
//      between two values: the formants stay put in hertz, so the partials slide under them, and the picture shows each
//      overtone's level (its source level plus the mouth's lift) across the range, with where A is now. Off (folded) by
//      default; nothing here is a setting of the groove: Keep sets the tuning as a matched A does. audio.js glides it.
function sweepBlock(hb, specNow, onMove){
  const st = store.sw = Object.assign({ f:'432', t:'442', s:'20', l:'1', open:false }, store.sw || {});
  const box = el('div', 'dvsweep'), tog = el('button', 'dvswtog', 'Tuning sweep');
  tog.type = 'button'; tog.setAttribute('aria-expanded', !!st.open);
  const body = el('div', 'dvswbody'); body.hidden = !st.open;
  const num = (v, label) => { const i = el('input'); i.type = 'number'; i.min = '400'; i.max = '480'; i.step = '0.1'; i.inputMode = 'decimal';
    i.value = v; i.setAttribute('aria-label', label); return i; };
  const fIn = num(st.f, 'Sweep A from, in hertz'), tIn = num(st.t, 'Sweep A to, in hertz');
  const secSel = el('select'), legSel = el('select');
  for(const v of ['10', '20', '30', '60', '120']){ const o = el('option', null, `over ${v} s`); o.value = v; secSel.append(o); }
  for(const [v, t] of [['0', 'once'], ['1', 'there and back']]){ const o = el('option', null, t); o.value = v; legSel.append(o); }
  secSel.value = st.s; legSel.value = st.l; secSel.setAttribute('aria-label', 'How long the sweep takes'); legSel.setAttribute('aria-label', 'Once, or there and back');
  const row = el('div', 'dvswrow'), lab = t => el('span', 'dk', t);
  row.append(lab('A'), fIn, lab('to'), tIn, secSel, legSel);
  const cv = el('canvas', 'dvswcv'); cv.setAttribute('role', 'img');
  const go = el('button', 'dvswgo', 'Sweep'), hold = el('button', 'dvswhold', 'Hold'), keep = el('button', 'dvswkeep', 'Keep A');
  for(const b of [go, hold, keep]) b.type = 'button';
  const btns = el('div', 'dvswbtns'); btns.append(go, hold, keep);
  const read = el('p', 'dvswread'); read.setAttribute('aria-live', 'polite');
  body.append(row, cv, btns, read); box.append(tog, body);

  // What's typed is read only when it's committed (change: Done, Return, leaving the field): every input, click and the
  // 1 s timer redraw the Desk, and a redraw that read and rewrote the field put 400 in place of the "4" being typed.
  const tidy = (i, was) => { const v = Math.round(clamp(+i.value.replace(',', '.') || +was, 400, 480) * 10) / 10; i.value = String(v); return v; };
  const hzOf = i => { const v = +(i === fIn ? st.f : st.t); return v >= 400 && v <= 480 ? v : +S.a4; };
  const keepSt = () => { st.f = String(tidy(fIn, st.f)); st.t = String(tidy(tIn, st.t)); st.s = secSel.value; st.l = legSel.value; keepStore(); };
  for(const i of [fIn, tIn]) i.addEventListener('change', () => { keepSt(); if(on) start(); else show(); });
  for(const i of [secSel, legSel]) i.addEventListener('change', () => { keepSt(); if(on) start(); });
  tog.addEventListener('click', () => { st.open = !st.open; keepStore(); tog.setAttribute('aria-expanded', st.open); body.hidden = !st.open;
    track('desk', { what:'sweep', tab: st.open ? 'open' : 'close' }); show(); });

  let on = false, heard = false, began = 0, raf = 0, msg = '', lastText = 0, lastMove = 0;
  const end = () => { on = false; cancelAnimationFrame(raf); raf = 0; sweepK = 1; show(); onMove(); };
  const start = () => {
    keepSt();                                             // (a value still being typed counts)
    if(!droneSounding() && document.body.dataset.running !== 'true'){
      if(hb.disabled){ msg = 'Turn the drone on (Setup ▸ Drone) to sweep it.'; show(); return; }
      hb.click();                                         // nothing sounding: Hear the drone, then sweep it
    }
    if(!sweepRun(hzOf(fIn), hzOf(tIn), +secSel.value, legSel.value === '1')){ msg = 'This browser can’t glide the drone.'; show(); return; }
    msg = ''; if(!on) track('desk', { what:'sweep', tab:'start', f:hzOf(fIn), t:hzOf(tIn), sec:+secSel.value, loop:legSel.value === '1' });
    on = true; heard = false; began = performance.now(); if(!raf) raf = requestAnimationFrame(step); show();
  };
  const step = () => {
    raf = 0; if(!on) return;
    const n = sweepNow();
    if(!n || n.a4 !== +S.a4){ if(n) sweepOff(.3); end(); return; }   // (the tuning changed from elsewhere: back to it)
    if(droneSounding()) heard = true; else if(heard || performance.now() - began > 4000){ sweepOff(0); end(); return; }
    sweepK = n.hz / n.a4;
    if(body.offsetParent !== null){ paint(n); const t = performance.now(); if(t - lastText > 250){ lastText = t; label(n); words(n); } }
    const tm = performance.now(); if(tm - lastMove > 33){ lastMove = tm; onMove(); }   // (the pad's lines and the stems, ≤ 30 a second)
    raf = requestAnimationFrame(step);
  };
  go.addEventListener('click', () => { if(on){ sweepOff(.6); track('desk', { what:'sweep', tab:'stop' }); end(); } else start(); });
  hold.addEventListener('click', () => { if(!on) return; sweepHold(); track('desk', { what:'sweep', tab:'hold' }); show(); });
  keep.addEventListener('click', () => { const n = sweepNow(); if(!on || !n) return;
    const hz = Math.round(n.hz * 10) / 10; sweepKeep(); track('desk', { what:'sweep', tab:'keep', a4: hz });
    sweepK = 1; on = false; cancelAnimationFrame(raf); raf = 0;
    document.dispatchEvent(new CustomEvent('keepa4', { detail: hz })); show(); onMove(); });

  // The picture: across = A over the sweep's range, up = each overtone's level after the mouth (0 at the loudest in the
  // range; the five loudest, the scale fitted to them, 10–30 dB), worked out once per setting and drawn behind a line at A now.
  let cache = null, cacheSig = '';
  const partsNow = () => { const R = droneRoot(); if(!R.synth) return null; return synthPartials(R); };
  const build = () => {
    const sp = specNow(), lo0 = Math.min(hzOf(fIn), hzOf(tIn)), hi0 = Math.max(hzOf(fIn), hzOf(tIn));
    const lo = hi0 - lo0 < 1 ? lo0 - .5 : lo0, hi = hi0 - lo0 < 1 ? hi0 + .5 : hi0, a4 = +S.a4;
    const Rk = sweepK; sweepK = 1; const P = partsNow(); sweepK = Rk;
    const sig = [lo, hi, a4, JSON.stringify(sp), S.snotes, S.stone, S.stemp, S.soct, S.key, P ? P.length && P[0].f.toFixed(3) : '', document.documentElement.dataset.theme || '', cv.clientWidth].join('|');
    if(sig === cacheSig) return cache; cacheSig = sig;
    if(!P){ return cache = { lo, hi, a4, P:null, sp }; }
    const N = 96, A = Array.from({ length:N + 1 }, (_, i) => lo + (hi - lo) * i / N), hz = [];
    for(const p of P) for(const a of A) hz.push(p.f * a / a4);
    const r = sp ? vowelResponse(sp, hz) : hz.map(() => 0);
    let top = -1e9; P.forEach((p, j) => { p.lv = A.map((_, i) => p.db + r[j * (N + 1) + i]); top = Math.max(top, ...p.lv); });
    for(const p of P){ p.lv = p.lv.map(v => v - top); p.max = Math.max(...p.lv); }
    const shown = P.filter(p => p.max > -20).sort((a, b) => b.max - a.max).slice(0, 5).reverse();
    const span = clamp(-Math.min(...shown.map(p => Math.min(...p.lv))) + 2, 10, 30);   // (the scale fits what's drawn: a sweep of a few % moves levels a few dB)
    return cache = { lo, hi, a4, A, P: shown, span, sp };
  };
  const size = () => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * Math.min(2, d)), h = Math.round(r.height * Math.min(2, d));
    if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; } return [w, h, Math.min(2, d)]; };
  const paint = n => {
    if(body.hidden || body.offsetParent === null) return;
    n = n || (on ? sweepNow() : null);
    const C = build(), [w, h, d] = size(), g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
    cv.hidden = !C.P; if(!C.P) return;
    const muted = cssVar(box, '--text-muted'), acc = cssVar(box, '--ch-drone') || cssVar(box, '--primary'), txt = cssVar(box, '--text'), line = cssVar(box, '--border-color');
    const top = 12 * d, bot = h - 14 * d, X = a => (a - C.lo) / (C.hi - C.lo) * w, Y = db => top + (bot - top) * Math.min(1, Math.max(0, -db / C.span));
    g.font = `${10 * d}px system-ui, sans-serif`; g.fillStyle = muted;
    g.fillText(C.lo.toFixed(1), 2 * d, h - 3 * d); const ht = C.hi.toFixed(1); g.fillText(ht, w - g.measureText(ht).width - 2 * d, h - 3 * d);
    g.strokeStyle = line; g.lineWidth = d; g.beginPath(); g.moveTo(0, bot + .5 * d); g.lineTo(w, bot + .5 * d); g.stroke();
    const aNow = n ? n.hz : +S.a4, ia = C.A.findIndex(a => a >= aNow), i0 = ia < 0 ? C.A.length - 1 : ia;
    let best = null; if(aNow >= C.lo - .01 && aNow <= C.hi + .01) for(const p of C.P) if(!best || p.lv[i0] > best.lv[i0]) best = p;
    const labs = [];
    for(const p of C.P){ const hi = p === best; g.strokeStyle = hi ? acc : muted; g.globalAlpha = hi ? 1 : .55; g.lineWidth = (hi ? 2.2 : 1.2) * d;
      g.beginPath(); p.lv.forEach((v, i) => { const x = X(C.A[i]), y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      const im = p.lv.indexOf(p.max), t = `${p.k}×${p.name}`, tw = g.measureText(t).width, lx = clamp(X(C.A[im]) - tw / 2, 0, w - tw), ly = Math.max(top, Y(p.max) - 3 * d);
      if(!labs.some(([x, y]) => Math.abs(x - lx) < tw + 4 * d && Math.abs(y - ly) < 11 * d)){ labs.push([lx, ly]); g.fillStyle = hi ? acc : muted; g.globalAlpha = hi ? 1 : .8; g.fillText(t, lx, ly); } }
    g.globalAlpha = 1;
    if(aNow >= C.lo - .01 && aNow <= C.hi + .01){ const x = X(aNow); g.strokeStyle = txt; g.lineWidth = 1.5 * d; g.setLineDash(n ? [] : [3 * d, 3 * d]);
      g.beginPath(); g.moveTo(x, top - 6 * d); g.lineTo(x, bot); g.stroke(); g.setLineDash([]); }
    cv.setAttribute('aria-label', `Each overtone's level as A moves from ${C.lo.toFixed(1)} to ${C.hi.toFixed(1)} hertz` + (best ? `; at A ${aNow.toFixed(1)} the loudest is ${best.k} times ${best.name}` : ''));
  };
  // In words: A now, and for each of F1 and F2 the partial nearest it and how much the mouth lifts it.
  const words = n => {
    let t;
    const sp = specNow(), a = n ? n.hz : +S.a4, k = a / +S.a4;
    if(msg) t = msg;
    else {
      const Rk = sweepK; sweepK = 1; const P = partsNow(); sweepK = Rk;
      const head = n ? `A ${a.toFixed(1)} Hz${n.moving ? '' : ', held'}` : `At A ${(+S.a4).toFixed(1)} (set)`;
      if(!P) t = head + ' · the Wash sweeps too; with the Synth the picture shows each overtone as A moves.';
      else if(!sp) t = head + ' · choose a vowel to hear the overtones change as A moves.';
      else {
        const lift = vowelResponse(sp, P.map(p => p.f * k));
        const near = F => { let b = 0; P.forEach((p, i) => { if(Math.abs(p.f * k - F) < Math.abs(P[b].f * k - F)) b = i; }); return b; };
        const part = (F, i) => { const j = near(F), p = P[j]; return `F${i} ${Math.round(F)}: ${p.k}×${p.name} at ${Math.round(p.f * k)} Hz, ${lift[j] >= 0 ? '+' : '−'}${Math.abs(lift[j]).toFixed(1)} dB`; };
        t = `${head} · ${part(sp.f[0], 1)} · ${part(sp.f[1], 2)}`;
      }
    }
    if(read.textContent !== t) read.textContent = t;
  };
  const label = n => {
    const g = on ? 'Stop' : 'Sweep'; if(go.textContent !== g) go.textContent = g; go.setAttribute('aria-pressed', on);
    hold.disabled = !on || !n || !n.moving; keep.disabled = !on || !n;
    const k = on && n ? `Keep A ${(Math.round(n.hz * 10) / 10).toFixed(1)}` : 'Keep A'; if(keep.textContent !== k) keep.textContent = k;
  };
  const show = () => { const n = on ? sweepNow() : null; label(n); paint(n); words(n); };
  const sync = () => { if(!on) show(); };
  return { node:box, sync };
}

// ---- a beat (the Vowel tab, 2026-12-21, David: "I am not making any claims, but rather trying to find an auditory way
//      of hearing small frequency values"). Pick a difference in hertz; a sine sits that far above one of the drone's
//      overtones, at its level, so the pair beats exactly that many times a second: the ear can't hear 0.5 Hz as a
//      pitch, but it hears two partials 0.5 Hz apart as one pulse every two seconds. The overtone is the one the vowel
//      brings forward (the loudest after the mouth), or the one nearest F1 or F2. The readout names the pair and the
//      rate, and the beats the chord already makes (Even tuning has some; Pure has none). Folded and off by default;
//      Synth only (the Wash's overtones aren't known). audio.js plays the sine; this moves it on the bar lines.
const RATES = ['0.5', '1', '2', '4', '6', '10'];
const beatWord = r => r >= 1 ? `${r % 1 ? r.toFixed(1) : r} a second` : `one every ${(1 / r) % 1 ? (1 / r).toFixed(1) : 1 / r} s`;
function beatBlock(hb, specNow){
  const st = store.bt = Object.assign({ r:'2', p:'loud', open:false }, store.bt || {});
  const box = el('div', 'dvsweep dvbeat'), tog = el('button', 'dvswtog', 'Hear a beat');
  tog.type = 'button'; tog.setAttribute('aria-expanded', !!st.open);
  const body = el('div', 'dvswbody'); body.hidden = !st.open;
  const rIn = el('input'); rIn.type = 'number'; rIn.min = '0.1'; rIn.max = '20'; rIn.step = '0.1'; rIn.inputMode = 'decimal'; rIn.value = st.r;
  rIn.setAttribute('aria-label', 'The beat, in hertz');
  const pSel = el('select'); for(const [v, t] of [['loud', 'on the loudest overtone'], ['f1', 'on the overtone nearest F1'], ['f2', 'on the overtone nearest F2']]){ const o = el('option', null, t); o.value = v; pSel.append(o); }
  pSel.value = st.p; pSel.setAttribute('aria-label', 'Which overtone beats');
  const row = el('div', 'dvswrow'); row.append(el('span', 'dk', 'Beat'), rIn, el('span', 'dk', 'Hz'), pSel);
  const chips = el('div', 'dvbtchips');
  for(const v of RATES){ const b = el('button', 'dvbtchip', v); b.type = 'button'; b.dataset.r = v; b.setAttribute('aria-label', `${v} hertz`); chips.append(b); }
  const go = el('button', 'dvswgo', 'Play the beat'); go.type = 'button';
  const btns = el('div', 'dvswbtns'); btns.append(go);
  const read = el('p', 'dvswread'); read.setAttribute('aria-live', 'polite');
  const there = el('p', 'dvswread dvbtthere');
  body.append(row, chips, btns, read, there); box.append(tog, body);

  const rate = () => +st.r;   // (the field is read only on change, as the sweep's: a redraw mid-typing rewrote it)
  const keepSt = () => { const v = Math.round(clamp(+rIn.value.replace(',', '.') || +st.r || 2, .1, 20) * 10) / 10; rIn.value = String(v); st.r = String(v); st.p = pSel.value; keepStore(); };
  tog.addEventListener('click', () => { st.open = !st.open; keepStore(); tog.setAttribute('aria-expanded', st.open); body.hidden = !st.open;
    track('desk', { what:'beat', tab: st.open ? 'open' : 'close' }); show(); });
  rIn.addEventListener('change', () => { keepSt(); last = null; if(on) tick(); else show(); });
  pSel.addEventListener('change', () => { keepSt(); last = null; if(on) tick(); else show(); });
  chips.addEventListener('click', e => { const b = e.target.closest('.dvbtchip'); if(!b) return; rIn.value = b.dataset.r; keepSt(); last = null;
    track('desk', { what:'beat', tab:'rate', r: rate() }); if(on) tick(); else show(); });

  // The overtone to beat against in bar `bar` (−1: the first chord), with its level out of the bank and its lift.
  const pick = bar => {
    const R = { bar, R: bar >= 0 && clock.tl ? clock.tl.routine : null }, P = synthPartials(R); if(!P.length) return null;
    const sp = specNow(), lift = sp ? vowelResponse(sp, P.map(p => p.f)) : P.map(() => 0);
    let j = 0;
    if(sp && st.p !== 'loud'){ const F = sp.f[st.p === 'f1' ? 0 : 1]; P.forEach((p, i) => { if(Math.abs(Math.log(p.f / F)) < Math.abs(Math.log(P[j].f / F))) j = i; }); }
    else P.forEach((p, i) => { if(p.db + lift[i] > P[j].db + lift[j]) j = i; });
    return { ...P[j], lift: lift[j], all: P, lifts: lift, sp };
  };
  // The bar the drone is in on the audio clock (not as heard: the sine moves when the drone does), or −1.
  const barNow = () => { if(!(document.body.dataset.running === 'true' && clock.tl && clock.live && actx)) return { bar: -1 };
    const b = clock.tl.at(actx.currentTime - clock.t0).bar; return { bar: Math.max(-1, b), next: b + 1 }; };
  let on = false, heard = false, began = 0, timer = 0, msg = '', last = null, cur = null, shown = 0;
  const send = (P, at) => beatSet(P.f + rate(), P.a * partialScale(synthSpec()), at);
  const tick = () => {
    if(!on) return;
    if(S.dsrc !== 'synth'){ stop('The beat needs the Synth (Setup ▸ Drone): the Wash’s overtones aren’t known.'); return; }
    if(droneSounding()) heard = true; else if(heard || performance.now() - began > 4000){ stop(''); return; }
    const { bar, next } = barNow(), r = rate(), key = [bar, r, st.p, JSON.stringify(specNow()), S.snotes, S.stone, S.stemp, S.soct, S.key, S.a4, S.prog, S.pcust].join('|');
    if(key !== last){ last = key; nextSent.clear(); cur = pick(bar); if(cur && !send(cur, 0)){ stop('Play or Hear the drone first.'); return; } show(); }
    else if(sweepNow() && performance.now() - shown > 250){ shown = performance.now(); show(); }   // (a sweep scales the rate a little)
    if(next != null && cur){   // the next bar's overtone, on its bar line
      const at = clock.t0 + clock.tl.barStart(next);
      if(at - actx.currentTime < .3 && at > actx.currentTime && !nextSent.has(next)){ nextSent.add(next); const P = pick(next); if(P) send(P, at); }
    }
  };
  const nextSent = new Set();
  const stop = m => { on = false; clearInterval(timer); timer = 0; nextSent.clear(); last = null; beatOff(); msg = m || ''; show(); };
  const start = () => {
    keepSt();
    if(S.dsrc !== 'synth'){ msg = 'The beat needs the Synth (Setup ▸ Drone): the Wash’s overtones aren’t known.'; show(); return; }
    if(!droneSounding() && document.body.dataset.running !== 'true'){
      if(hb.disabled){ msg = 'Turn the drone on (Setup ▸ Drone) to hear a beat.'; show(); return; }
      hb.click();                                     // nothing sounding: Hear the drone
    }
    msg = ''; on = true; heard = false; began = performance.now(); last = null; nextSent.clear();
    track('desk', { what:'beat', tab:'start', r: rate(), p: st.p });
    timer = setInterval(tick, 40); tick(); show();
  };
  go.addEventListener('click', () => { if(on){ track('desk', { what:'beat', tab:'stop' }); stop(''); } else start(); });

  const name = p => `${p.k}×${p.name}`;
  const hz = f => f >= 100 ? f.toFixed(1) : f.toFixed(2);
  const show = () => {
    const g = on ? 'Stop the beat' : 'Play the beat'; if(go.textContent !== g) go.textContent = g; go.setAttribute('aria-pressed', on);
    const r = rate(); for(const b of chips.children) b.classList.toggle('on', +b.dataset.r === r);
    if(body.hidden) return;
    const P = on && cur ? cur : (S.dsrc === 'synth' ? pick(-1) : null), sw = sweepNow(), k = sw ? sw.hz / sw.a4 : 1;
    let t;
    if(msg) t = msg;
    else if(!P) t = 'With the Synth (Setup ▸ Drone), a sine sits beside one of its overtones, so the two beat at the rate you pick.';
    else {
      const where = P.sp ? (st.p === 'loud' ? `, the loudest under the vowel (${P.lift >= 0 ? '+' : '−'}${Math.abs(P.lift).toFixed(1)} dB)` : `, nearest F${st.p === 'f1' ? 1 : 2} ${Math.round(P.sp.f[st.p === 'f1' ? 0 : 1])} Hz`) : '';
      t = `${on ? '' : 'Will beat: '}${name(P)} at ${hz(P.f * k)} Hz${where}, against a sine at ${hz((P.f + r) * k)} Hz: ${(r * k).toFixed(r * k < 1 ? 2 : 1)} Hz, ${beatWord(r * k)}.`;
    }
    if(read.textContent !== t) read.textContent = t;
    // The beats the chord makes by itself: pairs of its overtones within 20 Hz, the ones the mouth brings forward first.
    let u = '';
    if(P && P.all){
      const A = P.all, L = P.lifts, pairs = [];
      for(let i = 0; i < A.length; i++) for(let j = i + 1; j < A.length; j++){ const d = Math.abs(A[i].f - A[j].f) * k;
        if(d > .05 && d <= 20) pairs.push({ a: A[i], b: A[j], d, lv: Math.min(A[i].db + L[i], A[j].db + L[j]) }); }
      pairs.sort((x, y) => y.lv - x.lv);
      const top = pairs.filter(q => q.lv > -36).slice(0, 3);
      u = top.length ? 'Already beating in this chord: ' + top.map(q => `${name(q.a)} and ${name(q.b)}, ${q.d.toFixed(q.d < 1 ? 2 : 1)} Hz`).join(' · ') + '.'
        : S.stemp === 'even' ? 'No two of this chord’s overtones beat within 20 Hz loudly enough to hear.' : 'Pure tuning: this chord’s overtones meet exactly, so none of them beat.';
    }
    if(there.textContent !== u) there.textContent = u;
  };
  const sync = () => { if(on) tick(); else show(); };
  return { node:box, sync };
}

function vowelPanel(){
  const box = el('div', 'dpanel dvpanel'); box.dataset.pane = 'vowel';
  const sel = mirrorSel('gvowel', 'Vowel', 'dsel dsrc'), voice = mirrorSel('gvoice', 'Voice', 'dsel dsrc');
  // Compare stage (2026-12-21, v144, David chose it of three mockups: "The star of this is the compare and contrast! We have
  // a lot of drop downs"): the two menus sit behind one button that names the vowel and the voice, beside Hear, under the chart.
  const hb = hearBtn(), head = el('div', 'dphead dvhead'), vbtn = el('button', 'dvvbtn'), vrow = el('div', 'dvvrow');
  vbtn.type = 'button'; vbtn.setAttribute('aria-expanded', 'false'); vrow.hidden = true; vrow.append(sel.node, voice.node);
  vbtn.addEventListener('click', () => { vrow.hidden = !vrow.hidden; vbtn.setAttribute('aria-expanded', !vrow.hidden);
    track('desk', { what:'vmenu', tab: vrow.hidden ? 'close' : 'open' }); });
  head.append(vbtn, hb);
  const vlabel = () => { const v = vowelOf(S.vowel), o = $('gvowel').selectedOptions[0];
    const what = v ? `${v[2]} · ${v[3]}` : S.vowel === 'x' ? 'From the pad' : S.vowel === 'sol' ? 'Solfège' : S.vowel === 'pat' ? 'Your syllables' : o ? o.textContent.split(' · ')[0] : 'Off';
    const t = `${what} · ${voiceOf(S.voice)[1]} voice`; if(vbtn.dataset.t === t) return; vbtn.dataset.t = t;
    vbtn.replaceChildren(el('span', 'dvvt', t), el('span', 'dvcaret', '▾')); vbtn.setAttribute('aria-label', `Vowel and voice: ${t}. Change`); };
  const setV = (id, f) => {   // through Setup: the menu for a named vowel, the hidden field for a place on the pad
    if(id){ if($('gvowel').value !== id || S.vowel !== id){ $('gvowel').value = id; fire($('gvowel'), 'change'); } }
    else { const v = `${Math.round(f[0] / 5) * 5}.${Math.round(f[1] / 5) * 5}`; if(S.vowel !== 'x' || S.vf !== v){ $('vxy').value = v; fire($('vxy'), 'change'); } }
  };
  // Your syllables as chips (2026-12-19, David: "an IPA picker to make specific vowel sounds for the patterns"): tap one,
  // then a vowel on the chart gives it that vowel (its consonant kept), so the chart is the picker. Tap it again to finish.
  let picked = null;
  const syls = el('div', 'dvsyls'); syls.setAttribute('role', 'group'); syls.setAttribute('aria-label', 'Your syllables: pick one, then a vowel on the chart');
  const pickNote = el('p', 'dvpick');
  const setSyl = id => {
    const P = patOf(S.vpat); if(picked == null || picked >= P.length) return;
    const w = (/^[b-df-hj-np-tv-z]*/.exec(P[picked])[0] + id).slice(0, 6); if(w === P[picked]) return;
    P[picked] = w; $('gvpat').value = P.join(' '); fire($('gvpat'), 'change');
  };
  const markPick = id => { for(const l of xy.node.querySelectorAll('.dvlab')) l.classList.toggle('pick', l.dataset.v === id); };
  const xy = pad('Vowel: across from front to back vowels (F2), up from open to close (F1)', 'dvowel', (x, y, phase) => {
    const picking = picked != null && S.vowel === 'pat', n = nearest(x, y, picking ? VOWELS : undefined);   // (syllables are spelled in English vowels)
    if(picking){ markPick(phase === 'end' ? null : n.v[0]); if(phase === 'end') setSyl(n.v[0]); return; }
    if(n.d < SNAP) setV(n.v[0]); else setV(null, fromPad(x, y));
  }, () => { if(live) return live; const sp = vowelSpec({ ...S, mode:'groove' }); return sp ? padOf(sp.f[0], sp.f[1]) : null; });
  const cv = el('canvas', 'dvgrid'); cv.setAttribute('aria-hidden', 'true'); xy.node.prepend(cv);
  const trail = el('canvas', 'dvtrail'); trail.setAttribute('aria-hidden', 'true'); cv.after(trail);
  for(const v of [...VOWELS, ...LANGS.flatMap(L => L.vowels)]){ const l = el('span', 'dvlab'); l.dataset.v = v[0];
    if(v.lang){ l.dataset.lang = v.lang; l.hidden = true; if(langOf(v.lang).accent) l.dataset.accent = ''; } l.append(el('b', null, v[2]), el('small', null, v[3])); xy.node.append(l); }
  // Another language over the English vowels (2026-12-19, David: "an overlay of different vowel shapes for different
  // languages. Swedish and Spanish"): its vowels in its own colour, played like any named vowel (a tap near one snaps to it).
  // Kept on the phone with the Desk's tab; a language whose vowel is playing shows too.
  // Show and compare (2026-12-21, v139, David chose it of four mockups: "Both. We need to be able to explore in any
  // direction!"). Two slots over the chart, Show and Compare, each one set of vowels; a tap on a slot opens a browser under
  // them with three ways in: Place (by region: flags for languages, the vowels' outline for a town), Sound (sorted by a
  // measure of what the vowels do, vowel.js SORTS) and Near (the sets that sound closest to the one shown, setDistance).
  // A pick fills the open slot. Kept as store.vlang (ids, comma-joined) as before, so an older "all eight" still shows.
  const SVGN = 'http://www.w3.org/2000/svg';
  const shape = (id, w = 46, h = 30) => {   // a set's vowels as an outline, American English dashed behind it
    const svg = document.createElementNS(SVGN, 'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'dvshape'); svg.dataset.lang = id;
    const P = q => [3 + q[0] * (w - 6), 3 + q[1] * (h - 6)], poly = (H, cls) => { const g = document.createElementNS(SVGN, 'polygon');
      g.setAttribute('points', H.map(q => P(q).map(n => n.toFixed(1)).join(',')).join(' ')); g.setAttribute('class', cls); svg.append(g); };
    if(id !== 'en') poly(shapeOf('en').hull, 'base');
    const S2 = shapeOf(id); poly(S2.hull, 'hull');
    for(const q of S2.pts){ const c = document.createElementNS(SVGN, 'circle'), [x, y] = P(q); c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('r', 1.4); svg.append(c); }
    return svg; };
  const FLAG = { en:'🇺🇸', sv:'🇸🇪', es:'🇪🇸', fr:'🇫🇷', de:'🇩🇪', nl:'🇳🇱', ko:'🇰🇷', tr:'🇹🇷', ja:'🇯🇵', fi:'🇫🇮', zh:'🇨🇳', yue:'🇭🇰', wuu:'🇨🇳', ru:'🇷🇺', edm:'🇨🇦' };
  const WHERE = { en:'Michigan', sv:'Stockholm', es:'Madrid', fr:'France', de:'Kiel', nl:'Netherlands', ko:'Seoul', tr:'Turkey', ja:'Tokyo', fi:'Tampere', zh:'Standard Mandarin', yue:'Hong Kong', wuu:'Shanghai', ru:'Russia',
    sse:'England · London', brm:'England · Midlands', lvp:'England · North', nwa:'Wales', gla:'Scotland', roi:'Ireland', uls:'Northern Ireland', edm:'Canada · Edmonton' };
  const short = id => ({ sse:'Southern English', en:'American', edm:'Canadian' })[id] || setOf(id).name;
  const slotIds = () => { const a = String(store.vlang || '').split(',').filter(langOf); return [a[0] || '', a[1] || '', a.slice(2)]; };
  let open = -1, btab = ['place', 'sound', 'near'].includes(store.vbtab) ? store.vbtab : 'place', bsort = SORTS.some(r => r[0] === store.vsort) ? store.vsort : 'oo', bkey = '';
  const setVlang = (ids, why) => { store.vlang = ids.filter(Boolean).join(','); keepStore(); track('desk', { what:'vlang', tab: store.vlang || 'none', via: why }); sync(); };
  const pickSet = id => { const [a, b] = slotIds(), s = [a, b]; s[open] = id; if(id && s[1 - open] === id) s[1 - open] = ''; setVlang(s, btab); };
  const cmp = el('div', 'dvcmp');
  const slotBtn = i => { const b = el('button', 'dvslot'); b.type = 'button'; b.addEventListener('click', () => { open = open === i ? -1 : i; bkey = ''; sync(); }); return b; };
  const slots = [slotBtn(0), slotBtn(1)];
  const more = el('button', 'dvmore'); more.type = 'button'; more.addEventListener('click', () => { const [a, b] = slotIds(); setVlang([a, b], 'trim'); });
  const swap = el('button', 'dvswap', '⇄'); swap.type = 'button'; swap.setAttribute('aria-label', 'Swap Show and Compare');
  swap.addEventListener('click', () => { const [a, b] = slotIds(); if(a || b) setVlang([b, a], 'swap'); });
  cmp.append(slots[0], swap, slots[1], more);
  // The sets near the one shown, one tap from Compare; All › opens the browser on Near.
  const near = el('div', 'dvnear'); near.setAttribute('role', 'group');
  let nkey = '';
  const nearRow = (a, b) => {
    const anchor = a || 'en', k = anchor + '|' + b; if(nkey === k) return; nkey = k;
    near.setAttribute('aria-label', `Near ${setOf(anchor).name}: put one in Compare`);
    const all = el('button', 'dvnall', 'All ›'); all.type = 'button';
    all.addEventListener('click', () => { open = 1; btab = store.vbtab = 'near'; keepStore(); track('desk', { what:'vbrowse', tab:'near' }); bkey = ''; sync(); });
    near.replaceChildren(el('span', 'dk', `Near ${short(anchor)}`));
    for(const [id] of nearSets(anchor, 5).filter(n => n[0] !== 'en' && n[0] !== a).slice(0, 3)){
      const c = el('button', 'dchip dvnchip'), on = id === b; c.type = 'button'; c.setAttribute('aria-pressed', on ? 'true' : 'false'); c.dataset.lang = id;
      c.append(el('i', 'dvndot'), el('span', 'dvnt', short(id))); c.setAttribute('aria-label', `${setOf(id).name}${on ? ', in Compare' : ''}`);
      c.addEventListener('click', () => { const [x, y] = slotIds(); setVlang([x, y === id ? '' : id], 'chip'); }); near.append(c); }
    near.append(all); };
  const brw = el('div', 'dvbrowse'); brw.hidden = true; brw.setAttribute('role', 'region'); brw.setAttribute('aria-label', 'Choose vowels to overlay');
  const btabs = el('div', 'dchips dvbtabs'); btabs.setAttribute('role', 'group'); btabs.setAttribute('aria-label', 'Browse by');
  const tabBtn = {}; for(const [k, t] of [['place', 'Place'], ['sound', 'Sound'], ['near', 'Near']]){ const b = el('button', 'dchip', t); b.type = 'button';
    b.addEventListener('click', () => { btab = store.vbtab = k; keepStore(); track('desk', { what:'vbrowse', tab:k }); bkey = ''; sync(); }); tabBtn[k] = b; btabs.append(b); }
  const none = el('button', 'dchip dvnone', 'None'); none.type = 'button'; none.addEventListener('click', () => pickSet(''));
  const shut = el('button', 'dchip dvshut', 'Done'); shut.type = 'button'; shut.addEventListener('click', () => { open = -1; bkey = ''; sync(); slots[0].focus(); });
  btabs.append(none, shut);
  const bbody = el('div', 'dvbbody'); brw.append(btabs, bbody);
  const tile = (id, on) => { const b = el('button', 'dvtile'); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const name = el('span', 'dvtn'); if(FLAG[id]) name.append(el('span', 'dvflag', FLAG[id] + ' ')); name.append(short(id));
    b.append(shape(id, 54, 34), name); b.setAttribute('aria-label', `${setOf(id).name}, ${WHERE[id]}`);
    b.addEventListener('click', () => pickSet(on ? '' : id)); return b; };
  const grp = (t, ids, pick) => { const h = el('p', 'dvgh', t), g = el('div', 'dvtiles'); for(const id of ids) g.append(tile(id, pick.includes(id))); bbody.append(h, g); };
  const browse = () => {   // rebuilt only when what it shows changes
    const [a, b, rest] = slotIds(), v = vowelOf(S.vowel), anchor = a || (v && v.lang) || 'en';
    for(const i of [0, 1]){ const id = [a, b][i], s = slots[i], k = `${i}|${id}|${open}`; if(s.dataset.k === k) continue; s.dataset.k = k;
      s.replaceChildren(id ? shape(id, 34, 22) : el('span', 'dvempty'), Object.assign(el('span', 'dvsl'), { textContent: '' }));
      const t = s.lastChild; t.append(el('small', null, i ? 'Compare' : 'Show'), el('b', null, id ? short(id) : 'None'),
        el('span', 'dvsub', id ? `${WHERE[id] ? WHERE[id].split(' · ').pop() + ' · ' : ''}${setOf(id).vowels.length} vowels` : 'Tap to choose'));
      s.setAttribute('aria-expanded', open === i ? 'true' : 'false'); s.classList.toggle('open', open === i);
      s.setAttribute('aria-label', `${i ? 'Compare' : 'Show'}: ${id ? setOf(id).name : 'none'}. Choose`); }
    more.hidden = !rest.length; if(rest.length) more.textContent = `+${rest.length} more · keep two`;
    swap.disabled = !(a || b); nearRow(a, b);
    brw.hidden = open < 0; if(open < 0){ bkey = ''; return; }
    const k = [btab, bsort, a, b, anchor, open].join('|'); if(bkey === k) return; bkey = k;
    for(const [t, x] of Object.entries(tabBtn)) x.setAttribute('aria-pressed', t === btab ? 'true' : 'false');
    none.hidden = !(open ? b : a); bbody.replaceChildren(); const pick = [a, b].filter(Boolean);
    if(btab === 'place'){
      grp('Languages', LANGS.filter(L => !L.accent).map(L => L.id), pick);
      grp('British Isles', LANGS.filter(L => L.accent === 'bi').map(L => L.id), pick);
      grp('North America', LANGS.filter(L => L.accent === 'na').map(L => L.id), pick);
      bbody.append(el('p', 'dvnote', 'American English is the chart’s own, always under the others.'));
    } else if(btab === 'sound'){
      const sc = el('div', 'dchips dvsorts'); for(const r of SORTS){ const x = el('button', 'dchip', r[1]); x.type = 'button'; x.setAttribute('aria-pressed', r[0] === bsort ? 'true' : 'false');
        x.addEventListener('click', () => { bsort = store.vsort = r[0]; keepStore(); track('desk', { what:'vsort', tab:r[0] }); sync(); }); sc.append(x); }
      const R = SORTS.find(r => r[0] === bsort), [key, , dir, says, fmt] = R;
      const list = SETS.map(L => L.id).sort((x, y) => dir * (traits(x)[key] - traits(y)[key])), vals = list.map(id => traits(id)[key]);
      const lo = Math.min(...vals), hi = Math.max(...vals), rows = el('div', 'dvrows');
      for(const id of list){ const t = traits(id), on = pick.includes(id), row = el('button', 'dvrow'); row.type = 'button';
        row.setAttribute('aria-pressed', on ? 'true' : 'false'); if(id === 'en') row.disabled = true;
        const nm = el('span', 'dvtn'); if(FLAG[id]) nm.append(el('span', 'dvflag', FLAG[id] + ' ')); nm.append(short(id));
        const bar = el('span', 'dvbar'), fill = el('i'); fill.dataset.lang = id; fill.style.width = (8 + 92 * (hi > lo ? (t[key] - lo) / (hi - lo) : 1)) + '%'; bar.append(fill);
        row.append(shape(id, 38, 24), nm, bar, el('span', 'dvval', fmt(t)));
        row.setAttribute('aria-label', `${setOf(id).name}: ${fmt(t)}${id === 'en' ? ', the chart’s own' : ''}`);
        row.addEventListener('click', () => pickSet(on ? '' : id)); rows.append(row); }
      bbody.append(sc, el('p', 'dvnote', says), rows);
    } else {
      bbody.append(el('p', 'dvnote', `Closest by sound to ${setOf(anchor).name}${anchor === a ? ' (in Show)' : anchor === 'en' ? ' (the chart’s own)' : ' (playing)'}: each vowel against its nearest match in the other set.`));
      const g = el('div', 'dvtiles'); for(const [id] of nearSets(anchor, 7).filter(n => n[0] !== 'en').slice(0, 6)) g.append(tile(id, pick.includes(id)));
      bbody.append(g);
    } };
  const langsShown = () => { const a = String(store.vlang || '').split(',').filter(langOf), v = vowelOf(S.vowel); if(v && v.lang && !a.includes(v.lang)) a.push(v.lang); return a; };
  // Spondees (2026-12-21, David: "spondee words … with a spectrum of minimal and maximal pairs"): a menu of two-syllable
  // words ordered by how far apart their two vowels sit (spondee.js), and two walks through them. A choice is your own
  // syllables (Pattern, one a beat) set through Setup's fields, so links, Recents and Save as audio need nothing new; the
  // line under it names the word being sung, and the chart draws its route from the first vowel to the second.
  const spSel = el('select'); spSel.setAttribute('aria-label', 'Spondees: two-syllable words, closest vowels to farthest');
  { const o = (g, v, t) => { const x = el('option', null, t); x.value = v; g.append(x); };
    o(spSel, '', 'Spondees: two vowels, one word');
    const gw = el('optgroup'); gw.label = 'Walks of eight words'; spSel.append(gw);
    o(gw, '~up', 'Walk: closest vowels to farthest'); o(gw, '~down', 'Walk: farthest vowels to closest');
    let g = null, k = '';
    for(const w of SPONDEES){ const kd = kindOf(w.d); if(kd !== k){ k = kd; g = el('optgroup'); g.label = kd[0].toUpperCase() + kd.slice(1); spSel.append(g); }
      o(g, w.word, `${w.word} · ${w.v.map(id => '/' + vowelOf(id)[2] + '/').join(' → ')} · ${w.d.toFixed(1)} Bark`); } }
  const spBox = el('label', 'dsel dvsp'); spBox.append(spSel);
  // Folded away (2026-12-21, v143, David: "Let's minimize the Spondee dropdown for now. The star of this is the compare
  // and contrast!"): the menu sits in a fold with the sweep and the beat, closed unless opened; the word line stays by the chart.
  const spFold = el('div', 'dvsweep dvspf'), spTog = el('button', 'dvswtog', 'Spondee words'), spBody = el('div', 'dvswbody');
  spTog.type = 'button'; spTog.setAttribute('aria-expanded', !!store.spopen); spBody.hidden = !store.spopen;
  spBody.append(spBox); spFold.append(spTog, spBody);
  spTog.addEventListener('click', () => { store.spopen = spBody.hidden; spBody.hidden = !store.spopen; spTog.setAttribute('aria-expanded', !!store.spopen);
    keepStore(); track('desk', { what:'spondee', tab: store.spopen ? 'open' : 'close' }); });
  spSel.addEventListener('change', () => {
    const v = spSel.value; if(!v) return;
    const ws = v === '~up' ? walk() : v === '~down' ? walk(8, true) : [spondeeOf(v)];
    track('desk', { what:'spondee', tab: v });
    if($('gvper').value !== 'b'){ $('gvper').value = 'b'; fire($('gvper'), 'change'); }
    $('gvpat').value = patternOf(ws); fire($('gvpat'), 'change');
    if(S.vowel !== 'pat'){ $('gvowel').value = 'pat'; fire($('gvowel'), 'change'); }
  });
  const wordLine = el('p', 'dvword'); wordLine.setAttribute('aria-live', 'polite'); wordLine.hidden = true;
  let spWords = null, spNow = 0;
  const spSync = () => {
    spWords = S.vowel === 'pat' && S.vper === 'b' ? wordsIn(patOf(S.vpat).join(' ')) : null;
    const v = !spWords ? '' : spWords.length === 1 ? spWords[0].word : patternOf(spWords) === patternOf(walk()) ? '~up' : patternOf(spWords) === patternOf(walk(8, true)) ? '~down' : '';
    if(spSel.value !== v) spSel.value = v;
    if(!spWords) spNow = 0; else if(spNow >= spWords.length) spNow = 0;
    wordLine.hidden = !spWords; if(!spWords) return;
    const w = spWords[spNow], a = vowelOf(w.v[0]), b = vowelOf(w.v[1]);
    const sig = [w.word, spNow, spWords.length].join('|'); if(wordLine.dataset.sig === sig) return; wordLine.dataset.sig = sig;
    const bar = el('span', 'dvwbar'); bar.style.setProperty('--d', (w.d / WIDEST).toFixed(3)); bar.setAttribute('aria-hidden', 'true');
    wordLine.replaceChildren(el('b', null, w.word), el('span', 'dvwipa', `/${w.ipa}/`),
      el('span', null, `/${a[2]}/ → /${b[2]}/ · ${w.d.toFixed(1)} Bark, ${kindOf(w.d)}${w.cid ? ' · CID W-1' : ''}${spWords.length > 1 ? ` · ${spNow + 1} of ${spWords.length}` : ''}`), bar);
    sig2 = '';   // the route on the chart follows the word
  };
  const sung = el('span', 'dvsyl'); sung.setAttribute('aria-hidden', 'true'); sung.hidden = true; xy.node.append(sung);
  // Watching the programmed syllables (2026-12-19, David: "indicate placement on XY grid for programmed vowel patterns so
  // we can watch them"): while Solfège or your syllables play, the dot is where the mouth is now (vowel.js mouthAt, the
  // same gesture the filter is given: into the consonant's locus, then the glide into the vowel), dimmed while the
  // consonant hushes the voice, with the syllable beside it and the last 0.8 s as a trail.
  let live = null, pts = [], nowSyl = null;
  const clearLive = () => { if(!live && !pts.length) return; live = null; pts = []; nowSyl = null; sung.hidden = true; xy.node.querySelector('.ddot').style.opacity = '';
    const g = trail.getContext('2d'); g.clearRect(0, 0, trail.width, trail.height); };
  const frame = w => {
    const sp = vowelSpec({ ...S, mode:'groove' }), tl = clock.tl;
    if(!w || !sp || !sp.sol || !tl || box.offsetParent === null){ clearLive(); return; }
    const first = clock.firstBar, R = tl.routine || null, pos = heardPos(performance.now()), evs = [];
    for(let b = Math.max(first, w.bar - 1); b <= Math.max(first, w.bar + 1); b++)
      sylsIn(b, S, R, first, tl).forEach((x, j, all) => evs.push({ syl:x.syl, t:tl.barStart(b) + x.at, room:x.room, idx:(b - first) * all.length + j }));
    const m = mouthAt(evs, pos, sylAt(Math.max(first, w.bar - 1), S, R, first), S.voice); if(!m.f) return;
    if(spWords){ const n = m.i < 0 ? 0 : Math.floor((evs[m.i].idx % (spWords.length * 2)) / 2); if(n !== spNow){ spNow = n; spSync(); draw(); } }
    live = padOf(m.f[0], m.f[1]).map(v => clamp(v, 0, 1)); xy.sync();   // (a locus past the chart sits on its edge)
    const dot = xy.node.querySelector('.ddot'); dot.style.opacity = (.3 + .7 * m.amp).toFixed(2);
    sung.hidden = false; if(sung.textContent !== m.syl) sung.textContent = m.syl;
    sung.style.left = (live[0] * 100) + '%'; sung.style.top = ((1 - live[1]) * 100) + '%';
    const p = sylParts(m.syl), v = p ? p.v : null;
    if(nowSyl !== m.syl + '|' + m.i){ nowSyl = m.syl + '|' + m.i;
      for(const l of xy.node.querySelectorAll('.dvlab')) l.classList.toggle('on', l.dataset.v === v);
      let hit = false; for(const c of syls.children) { const on = !hit && c.dataset.w === m.syl; if(on) hit = true; c.classList.toggle('now', on); } }
    const t = performance.now(); pts.push([live[0], live[1], t]); while(pts.length && t - pts[0][2] > 800) pts.shift();
    const [W, H, d] = size(trail), g = trail.getContext('2d'); g.clearRect(0, 0, W, H);
    g.strokeStyle = cssVar(box, '--ch-drone') || cssVar(box, '--primary'); g.lineWidth = 3 * d; g.lineCap = 'round';
    for(let i = 1; i < pts.length; i++){ g.globalAlpha = .6 * (1 - (t - pts[i][2]) / 800);
      g.beginPath(); g.moveTo(pts[i - 1][0] * W, (1 - pts[i - 1][1]) * H); g.lineTo(pts[i][0] * W, (1 - pts[i][1]) * H); g.stroke(); }
    g.globalAlpha = 1;
  };
  let sylSig = '';
  const chips = () => {
    const pat = S.vowel === 'pat', P = pat ? patOf(S.vpat) : [];
    syls.hidden = pickNote.hidden = !pat; if(!pat){ picked = null; markPick(null); return; }
    if(picked != null && picked >= P.length) picked = null;
    const sig = P.join(' ') + '|' + picked;
    if(sig !== sylSig){ sylSig = sig; syls.replaceChildren();
      P.forEach((w, i) => { const b = el('button', 'dvchip'); b.type = 'button'; b.dataset.w = w;
        const p = sylParts(w), v = p && vowelOf(p.v);
        b.append(el('b', null, w), el('small', null, v ? '/' + v[2] + '/' : ''));
        b.setAttribute('aria-pressed', picked === i); b.setAttribute('aria-label', `${w}${v ? ', vowel ' + v[3] : ''}`);
        b.addEventListener('click', () => { picked = picked === i ? null : i; sylSig = ''; chips(); });
        syls.append(b); });
      nowSyl = null; }
    const t = picked == null ? 'Tap a syllable, then a vowel on the chart to give it that vowel.' : `Touch a vowel on the chart for “${P[picked]}”. Tap it again when it’s right.`;
    if(pickNote.textContent !== t) pickNote.textContent = t;
  };
  let placed = '';
  const place = () => {   // the vowels where the voice puts them (the chart spans each voice's vowels, so they move little)
    const shown = langsShown(), k = S.voice + '|' + shown.join(','); if(placed === k) return; placed = k;
    showLangs(shown); sig = '';   // (the chart spans the languages shown too, so the harmonic lines move with it)
    xy.node.toggleAttribute('data-over', !!shown.length); xy.node.toggleAttribute('data-many', shown.length > 2);   // many: symbols only
    for(const l of xy.node.querySelectorAll('.dvlab[data-lang]')) l.hidden = !shown.includes(l.dataset.lang);
    for(const l of xy.node.querySelectorAll('.dvlab')){ const F = formants(vowelOf(l.dataset.v), S.voice), [x, y] = padOf(F[0], F[1]);
      l.style.left = (x * 100) + '%'; l.style.top = ((1 - y) * 100) + '%'; l.classList.remove('nl', 'nr'); }
    // Two of a language's vowels on almost the same spot (Swedish /iː/ and /yː/ differ mostly in F3) sit side by side,
    // meeting at the spot, so both can be read.
    const ls = [...xy.node.querySelectorAll('.dvlab[data-lang]:not([hidden])')];
    for(let i = 0; i < ls.length; i++) for(let j = i + 1; j < ls.length; j++){ const a = ls[i], b = ls[j];
      if(Math.abs(parseFloat(a.style.left) - parseFloat(b.style.left)) < 6 && Math.abs(parseFloat(a.style.top) - parseFloat(b.style.top)) < 8){
        const r = parseFloat(a.style.left) <= parseFloat(b.style.left); a.classList.add(r ? 'nl' : 'nr'); b.classList.add(r ? 'nr' : 'nl'); } } };
  const spec = el('canvas', 'dvspec'); spec.setAttribute('role', 'img');
  const read = el('p', 'dread'); read.setAttribute('aria-live', 'polite');
  const note = el('p', 'dvnote', '');
  const axes = el('div', 'dvax'); axes.append(el('span', null, 'front ← → back · close ↑ ↓ open'));
  const sw = sweepBlock(hb, () => vowelSpec({ ...S, mode:'groove' }), () => { draw(); sync(); });
  const bt = beatBlock(hb, () => vowelSpec({ ...S, mode:'groove' }));
  // The tools as pills (v144): one fold open at a time, under the pills.
  const tools = el('div', 'dvtools'); tools.setAttribute('role', 'group'); tools.setAttribute('aria-label', 'Tools');
  const folds = [[sw.node, 'Sweep A', 'Sweep'], [bt.node, 'Hear a beat', 'Beat'], [spFold, 'Spondee words', 'Words']].map(([n, t, sh]) => {
    const tg = n.querySelector('.dvswtog'), p = el('button', 'dvpill'); p.type = 'button'; p.setAttribute('aria-label', t);
    p.append(el('span', 'dvpl', t), el('span', 'dvps', sh));
    p.addEventListener('click', () => { const was = tg.getAttribute('aria-expanded') === 'true';
      for(const f of folds) if(f.tg !== tg && f.tg.getAttribute('aria-expanded') === 'true') f.tg.click();
      if(!was || tg.getAttribute('aria-expanded') === 'true') tg.click(); pills(); });
    tools.append(p); return { tg, p }; });
  const pills = () => { for(const f of folds) f.p.setAttribute('aria-pressed', f.tg.getAttribute('aria-expanded') === 'true' ? 'true' : 'false'); };
  { let seen = false; for(const f of folds) if(f.tg.getAttribute('aria-expanded') === 'true'){ if(seen) f.tg.click(); seen = true; } pills(); }
  box.append(cmp, near, brw, axes, xy.node, head, vrow, wordLine, syls, pickNote, spec, read, tools, sw.node, bt.node, spFold, note);
  let sig = '', sig2 = '';
  const size = c => { const r = c.getBoundingClientRect(), d = devicePixelRatio || 1, w = Math.round(r.width * d), h = Math.round(r.height * d);
    if(c.width !== w || c.height !== h){ c.width = w; c.height = h; } return [w, h, d]; };
  const draw = () => {
    if(box.hidden || !box.isConnected || box.offsetParent === null) return;
    const R = droneRoot(), sp = vowelSpec({ ...S, mode:'groove' }), k = [R.f0.toFixed(2), R.synth, S.snotes, S.stone, JSON.stringify(sp), S.voice, document.documentElement.dataset.theme || '', box.clientWidth].join('|');
    const wd = spWords ? spWords[spNow] : null, k2 = wd ? wd.word : '';
    if(k === sig && k2 === sig2) return; sig = k; sig2 = k2;
    const muted = cssVar(box, '--text-muted'), line = cssVar(box, '--border-color'), acc = cssVar(box, '--ch-drone') || cssVar(box, '--primary'), txt = cssVar(box, '--text');
    // the chart's harmonic lines
    { const [w, h, d] = size(cv), g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
      if(R.synth){ g.strokeStyle = line; g.lineWidth = d; g.fillStyle = muted; g.font = `${10 * d}px system-ui, sans-serif`;
        let lx = -1e9;   // (a harmonic's number only where there's room for it)
        for(let n = 1; n * R.f0 <= F2R[1]; n++){ const f = n * R.f0;
          if(f >= F2R[0]){ const x = padOf(F1R[0], f)[0] * w; g.globalAlpha = .55; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.globalAlpha = .8;
            if(Math.abs(x - lx) > 18 * d){ g.fillText(n, x + 2 * d, h - 4 * d); lx = x; } }
          if(f >= F1R[0] && f <= F1R[1]){ const y = (1 - padOf(f, F2R[0])[1]) * h; g.globalAlpha = .55; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.globalAlpha = .8; g.fillText(n, w - 16 * d, y - 3 * d); } }
        g.globalAlpha = 1; }
      if(wd){   // a spondee's route: from its first vowel to its second, an arrow at the end
        const [x1, y1] = padOf(...formants(vowelOf(wd.v[0]), S.voice).slice(0, 2)), [x2, y2] = padOf(...formants(vowelOf(wd.v[1]), S.voice).slice(0, 2));
        const ax = x1 * w, ay = (1 - y1) * h, bx = x2 * w, by = (1 - y2) * h;
        g.strokeStyle = acc; g.fillStyle = acc; g.lineWidth = 2.5 * d; g.globalAlpha = .7; g.setLineDash([6 * d, 4 * d]);
        if(Math.hypot(bx - ax, by - ay) < 4 * d){ g.setLineDash([]); g.beginPath(); g.arc(ax, ay, 16 * d, 0, 2 * Math.PI); g.stroke(); }
        else { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
          const t = Math.atan2(by - ay, bx - ax), r = 18 * d, e = 9 * d;   // the arrow stops short of the label
          const ex = bx - r * Math.cos(t), ey = by - r * Math.sin(t);
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - e * Math.cos(t - .45), ey - e * Math.sin(t - .45)); g.lineTo(ex - e * Math.cos(t + .45), ey - e * Math.sin(t + .45)); g.closePath(); g.fill(); }
        g.globalAlpha = 1; } }
    // the source and the filter: 50 Hz … 4 kHz across, harmonics as stems, the mouth's curve over them
    { const [w, h, d] = size(spec), g = spec.getContext('2d'); g.clearRect(0, 0, w, h);
      const lo = 50, hi = 4000, X = f => Math.log(f / lo) / Math.log(hi / lo) * w, top = 16 * d, bot = h - 14 * d, Y = db => top + (bot - top) * Math.min(1, Math.max(0, -db / 42));
      const src = R.synth ? synthSpectrum() : null, hz = [];
      for(let i = 0; i <= 160; i++) hz.push(lo * Math.pow(hi / lo, i / 160));
      const curve = sp ? vowelResponse(sp, hz) : hz.map(() => 0), peak = sp ? Math.max(...curve) : 0;
      g.fillStyle = muted; g.font = `${10 * d}px system-ui, sans-serif`;
      for(const f of [100, 250, 500, 1000, 2000]){ const x = X(f); g.fillRect(x, bot + 2 * d, d, 3 * d); g.fillText(f >= 1000 ? f / 1000 + 'k' : f, x + 2 * d, h - 2 * d); }
      if(src){ const smax = Math.max(...src) || 1; let best = -1e9, n = 0;
        for(let m = 1; m <= 64; m++){ const f = m * R.f0; if(f > hi || !src[m - 1]) continue; if(f < lo) continue;
          const db = 20 * Math.log10(src[m - 1] / smax) + (sp ? vowelResponse(sp, [f])[0] - peak : 0); if(db > best){ best = db; n = m; }
          g.fillStyle = acc; g.globalAlpha = .9; const x = X(f); g.fillRect(x - d, Y(db), 2 * d, bot - Y(db)); }
        g.globalAlpha = 1; spec.dataset.top = n; }
      if(sp){ g.strokeStyle = txt; g.lineWidth = 1.5 * d; g.setLineDash([4 * d, 3 * d]); g.beginPath(); hz.forEach((f, i) => { const y = Y(curve[i] - peak); i ? g.lineTo(X(f), y) : g.moveTo(X(f), y); }); g.stroke(); g.setLineDash([]);
        g.fillStyle = txt; g.font = `600 ${10 * d}px system-ui, sans-serif`; sp.f.forEach((f, i) => g.fillText('F' + (i + 1), X(f) - 6 * d, top - 5 * d)); }
      spec.setAttribute('aria-label', sp ? `The mouth's curve over the drone: peaks at ${sp.f.join(', ')} hertz` : 'The drone with no vowel'); }
  };
  const sync = () => { sel.sync(); voice.sync(); vlabel(); place(); browse(); chips(); spSync();
    if(!(document.body.dataset.running === 'true' && clock.tl)) clearLive();
    xy.sync();
    const vo = voiceOf(S.voice), nt = (vo[3] === 1 ? `${vo[1]}: the ${vo[2]}’s averages` : `${vo[1]}: the ${vo[2]}’s averages ×${vo[3]} (a guess)`)
      + ' from Hillenbrand (1995)' + langsShown().map(id => `; ${langOf(id).name}: ${langOf(id).src}`).join('')
      + (vo[2] === 'children' && langsShown().length ? ' (a child’s moved from the women’s)' : '') + '. Move the dot until it sounds like your own vowel.';
    if(note.textContent !== nt) note.textContent = nt;
    if(!live) for(const l of xy.node.querySelectorAll('.dvlab')) l.classList.toggle('on', l.dataset.v === S.vowel);
    const R = droneRoot(), sp = vowelSpec({ ...S, mode:'groove' });
    const near = f => { const n = Math.max(1, Math.round(f / R.f0)); return n; };
    const t = !sp ? 'Off. Touch the chart to give the drone a vowel.' : vowelWords().line
      + (R.synth ? ` · F1 near harmonic ${near(sp.f[0])}, F2 near ${near(sp.f[1])}` : '');
    if(read.textContent !== t) read.textContent = t;
    sw.sync(); bt.sync(); draw(); };
  return { node:box, sync, frame };
}

// ---- the chords: one round of the progression, worked out from the same functions the drone, the Staff and the bass use ----
// A round is every step of the progression once (a held chord is one chip, as long as its bars). R: a routine's walk, so a
// walking key shows the round it's in. Cached by the settings and the round.
let round = null;
function roundAt(bar, R){
  const every = progEvery(S), n = progOffs(S).length, len = every * n;
  const start = bar < 0 ? 0 : Math.floor(bar / len) * len;
  const sig = [presetKey(), start, R ? R.from + '/' + R.to + '/' + R.every : ''].join('|');
  if(round && round.sig === sig) return round;
  const chips = [];
  for(let k = 0; k < n; k++){
    const b = start + k * every, c = chordNow(b, R), last = chips[chips.length - 1];
    if(last && last.key === c.key) last.bars += every;
    else chips.push({ key:c.key, name:c.name, num: progCode(S) === 'ld' ? c.num : c.num.split(' · ')[0], from:b - start, bars:every });
  }
  return round = { sig, start, len, every, chips };
}
const presetKey = () => [S.key, S.prog, S.pbars, S.pcust, S.lscale, S.lspan, S.acc, S.dsrc, S.snotes, S.soct, S.stemp, S.wash].join('/');
const chipAt = (r, inRound) => { let i = r.chips.findIndex(c => inRound >= c.from && inRound < c.from + c.bars); return i < 0 ? 0 : i; };

// The chord line: the round's chords, the one sounding filled. A tap opens Setup ▸ Chords (one target; it's for reading).
function chordLine(id){
  const b = el('button', 'dprog'); b.type = 'button'; b.id = id; b.setAttribute('aria-label', 'Chords: open the chord editor');
  b.addEventListener('click', () => { track('desk', { what:'chords', tab:store.space }); openSheet('setup'); openSub('chords'); });
  let shown = '';
  const draw = (r, cur) => {
    const k = r.sig + '#' + cur;
    if(k === shown) return; shown = k;
    b.replaceChildren(...r.chips.map((c, i) => { const ch = el('span', 'dpc' + (i === cur ? ' on' : ''));
      ch.style.flexGrow = Math.min(c.bars, 4); ch.append(el('b', null, c.name), el('small', null, c.num)); return ch; }));
    const on = b.children[cur]; if(on && b.scrollWidth > b.clientWidth) b.scrollLeft = on.offsetLeft - (b.clientWidth - on.offsetWidth) / 2;
  };
  return { node:b, draw };
}

// The line over the Desk and Focus: what plays (the beat, its machine) and the drone, without the tempo (the strip has it).
function headLine(){
  const h = el('p', 'dhead');
  const sync = () => { const d = describe(S); const t = d.long + (d.kit ? ' · ' + d.kit : '');
    const a = $('partist').textContent; if(h.dataset.t === t + a) return; h.dataset.t = t + a;
    const n = S.nlay === '1' && a.endsWith(noiseName()) ? noiseName() : '';                                 // the noise under it, in its own colour
    h.replaceChildren(el('b', null, t), document.createTextNode(' · ' + a.slice(0, a.length - n.length)), ...(n ? [el('b', 'dhn', n)] : [])); };
  return { node:h, sync };
}

// ---- Focus: playing along. The circle carries the chord sounding, its numeral, the felt beats and how far through the
//      round you are; under it the chord coming and the round's chords. A tap on the circle starts and stops, as the
//      main screen's circle does. ----
const SV = 'http://www.w3.org/2000/svg';
const svg = (tag, a) => { const e = document.createElementNS(SV, tag); for(const k in a) e.setAttribute(k, a[k]); return e; };
// More pictures (2026-12-19, David: "let's add some more views to the Focus mode … how can we switch easily between
//      visual settings?", then "a compromise … separate between musical diagrams or by instrument and then metronomic
//      guides"): two groups as chips, Chords (the clock, then the chord on piano, staff and guitar) and Beat (the kit
//      from above and the metronome pictures, with the spectrogram), and ‹ name › or a sideways swipe on the picture
//      to step inside the group. Each group remembers its picture; the pictures are the View's canvas ones
//      (viewer.js focusPicture). A tap on any picture starts and stops. Kept in the Desk's store (store.fpic, store.fgrp).
const FGROUPS = { chords:['Chords', [['clock', 'Clock'], ['keys', 'Piano'], ['staff', 'Staff'], ['fret', 'Guitar']]],
                  beat:['Beat', [['kit', 'Kit'], ['ring', 'Ring'], ['pendulum', 'Pendulum'], ['count', 'Count'], ['spectro', 'Spectrogram']]] };
const groupOf = k => Object.keys(FGROUPS).find(g => FGROUPS[g][1].some(p => p[0] === k));
function focusView(){
  const box = el('section', 'focus'); box.id = 'focus'; box.setAttribute('aria-label', 'Focus');
  const stage = el('div', 'fstage'); stage.id = 'focus-stage';
  const dial = el('button', 'fdial'); dial.type = 'button'; dial.id = 'focus-dial';
  const g = svg('svg', { viewBox:'0 0 200 200', 'aria-hidden':'true' });
  const ticks = svg('g', { class:'fticks' }), track_ = svg('circle', { class:'ftrack', cx:100, cy:100, r:92 }),
        arc = svg('circle', { class:'farc', cx:100, cy:100, r:92, pathLength:1000, transform:'rotate(-90 100 100)' });
  g.append(track_, ticks, arc);
  const mid = el('span', 'fmid'), name = el('b', 'fname'), num = el('span', 'fnum'), dots = el('span', 'fdots'), hint = el('span', 'fhint');
  mid.append(name, num, dots, hint);
  dial.append(g, mid);
  const cv = el('canvas', 'fviz'); cv.id = 'focus-viz'; cv.setAttribute('role', 'button'); cv.tabIndex = 0;
  observeCanvas(cv);
  stage.append(dial, cv);
  const go = () => { const b = $('go'); if(b && !b.disabled) b.click(); };
  // the groups, then ‹ name › with a dot per picture in the group (taps here never start or stop)
  const grps = el('div', 'seg fgrps'); grps.id = 'focus-groups'; grps.setAttribute('role', 'group'); grps.setAttribute('aria-label', 'Pictures');
  for(const [k, [n]] of Object.entries(FGROUPS)){ const b = el('button', null, n); b.type = 'button'; b.dataset.g = k; grps.append(b); }
  const pick = el('div', 'fpick'); pick.id = 'focus-pick'; pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Picture');
  const prev = el('button', 'btn icon', '‹'), nx = el('button', 'btn icon', '›'), label = el('span', 'fpname'), pdots = el('span', 'fpdots');
  prev.type = nx.type = 'button'; prev.id = 'focus-prev'; nx.id = 'focus-next'; prev.setAttribute('aria-label', 'Previous picture'); nx.setAttribute('aria-label', 'Next picture');
  const mid2 = el('span', 'fpmid'); mid2.append(label, pdots);
  pick.append(prev, mid2, nx);
  store.fpick = store.fpick && typeof store.fpick === 'object' ? store.fpick : {};
  let pic = groupOf(store.fpic) ? store.fpic : 'clock', last = null, tries = 0;
  const list = () => FGROUPS[groupOf(pic)][1];
  const show = () => {
    const g = groupOf(pic), L = list(), i = L.findIndex(p => p[0] === pic);
    dial.hidden = pic !== 'clock'; cv.hidden = pic === 'clock'; box.dataset.pic = pic;
    for(const b of grps.children) b.setAttribute('aria-pressed', b.dataset.g === g);
    if(label.textContent !== L[i][1]) label.textContent = L[i][1];
    if(pdots.children.length !== L.length) pdots.replaceChildren(...L.map(() => el('i')));
    [...pdots.children].forEach((d, j) => d.classList.toggle('on', j === i));
  };
  const choose = k => { pic = k; store.fpic = k; store.fpick[groupOf(k)] = k; keepStore(); track('desk', { what:'fpic', tab:k }); show(); tries = 0; if(last) frame(...last); };
  const step = d => { const L = list(), i = L.findIndex(p => p[0] === pic), n = L.length; choose(L[(i + d + n) % n][0]); };
  prev.addEventListener('click', () => step(-1)); nx.addEventListener('click', () => step(1));
  grps.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if(!b || b.dataset.g === groupOf(pic)) return;
    const L = FGROUPS[b.dataset.g][1], k = store.fpick[b.dataset.g]; choose(L.some(p => p[0] === k) ? k : L[0][0]); });
  // a sideways swipe on the picture steps inside the group, a tap starts or stops
  let sw = null, swiped = false;
  stage.addEventListener('pointerdown', e => { swiped = false; sw = { x:e.clientX, y:e.clientY }; });
  stage.addEventListener('pointercancel', () => { sw = null; });
  stage.addEventListener('pointerup', e => { if(!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
    if(Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)){ swiped = true; step(dx < 0 ? 1 : -1); } });
  stage.addEventListener('click', e => { if(swiped){ swiped = false; e.stopPropagation(); e.preventDefault(); return; }
    if(e.target.closest('#focus-dial, #focus-viz')) go(); });
  cv.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } });
  box.addEventListener('keydown', e => { if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if(e.key === 'ArrowRight' || e.key === 'ArrowLeft'){ e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } });
  const next = el('p', 'fnext'), line = chordLine('focus-chords');
  const bar = el('div', 'fbar'); bar.append(grps, pick);
  box.append(stage, bar, next, line.node);
  show();
  let tsig = '', dn = -1;
  const drawTicks = r => {
    const k = r.sig; if(k === tsig) return; tsig = k;
    const starts = new Set(r.chips.map(c => c.from)), many = r.len > 48;
    ticks.replaceChildren(...Array.from({ length:r.len }, (_, b) => { const a = b / r.len * Math.PI * 2, big = starts.has(b), r1 = big ? 78 : many ? 86 : 83;
      return svg('line', { x1:100 + Math.sin(a) * r1, y1:100 - Math.cos(a) * r1, x2:100 + Math.sin(a) * 88, y2:100 - Math.cos(a) * 88, class: big ? 'big' : '' }); }));
  };
  const setDots = (n, on) => {
    if(dots.children.length !== n){ dots.replaceChildren(...Array.from({ length:n }, () => el('i'))); dn = -1; }
    if(on !== dn){ dn = on; [...dots.children].forEach((d, i) => d.classList.toggle('on', i === on)); }
  };
  const put = (e, t) => { if(e.textContent !== t) e.textContent = t; };
  // one frame: bar and beat from the timeline (playing) or the first downbeat (stopped); pos is the heard position
  function frame(w, R, pos){
    last = [w, R, pos];
    const bar = w ? w.bar : 0, r = roundAt(bar, R), inRound = bar < 0 ? 0 : bar - r.start, cur = chipAt(r, inRound), c = r.chips[cur];
    line.draw(r, cur);
    if(pic === 'clock'){
      drawTicks(r);
      put(name, c ? c.name : ''); put(num, c ? c.num : '');
      const p = !w || bar < 0 ? 0 : (inRound + w.frac) / r.len;
      arc.style.strokeDasharray = `${(p * 1000).toFixed(1)} 1000`;
      setDots(w ? w.beats : beatsStopped(), w && bar >= 0 ? w.beat : w ? -1 : 0);
      put(hint, w ? (bar < 0 ? 'Count in' : '') : 'Tap to start');
    } else if(!focusPicture(cv, pic, w ? pos : null) && !w && tries++ < 20) requestAnimationFrame(() => { if(last && !last[0]) frame(...last); });   // not measured yet
    const nx = r.chips[(cur + 1) % r.chips.length], left = c ? c.from + c.bars - inRound : 0;
    put(next, r.chips.length < 2 ? (S.wash === 'on' || S.bass !== 'off' || S.arp !== 'off' ? 'One chord: no moves' : '') :
      `Next ${nx.name}` + (!w ? '' : bar < 0 ? '' : left <= 1 ? '' : ` · in ${left} bars`));
    next.classList.toggle('soon', !!w && bar >= 0 && left <= 1 && r.chips.length > 1);
    const lab = (w ? 'Stop' : 'Start') + (c ? ` · ${c.name}, ${c.num}` : '');
    dial.setAttribute('aria-label', lab); cv.setAttribute('aria-label', `${list().find(p => p[0] === pic)[1]} · ${lab}`);
  }
  return { node:box, frame };
}
const beatsStopped = () => S.sound === 'click' ? meterOf(S.meter, S.group).beats.length : 4;

// ---- one button by the thumb (2026-12-21, David: "Can we do A with some other way to free up space at the top?", then
//      "One button by your thumb"). The top row (mode, Desk | Focus, ⋯) is gone; this button in the strip opens a list
//      upward: where you are (Desk, building the accompaniment · Focus, playing along · Rest, noise alone) and what ⋯
//      had. Desk ↔ Focus keeps the playback, the bar and every setting; Rest is Noise mode, so what plays stops.
//      `nav` is filled in by initDesk. ----
const nav = { go(){}, editTabs(){}, openOut(){}, open(){} }, SPACES = ['desk', 'focus', 'gap'];   // (Rest is a mode, not one of these)
const placeNow = () => S.mode === 'noise' ? 'rest' : SPACES.includes(store.space) ? store.space : 'desk';
const VICONS = {
  desk:'<path d="M5 3v14M10 3v14M15 3v14"/><circle cx="5" cy="12" r="1.9"/><circle cx="10" cy="7" r="1.9"/><circle cx="15" cy="13" r="1.9"/>',
  focus:'<circle cx="10" cy="10" r="7"/><path d="M10 10V5.5"/>',
  gap:'<path d="M5 3v4M5 13v4M10 3v14M15 3v4M15 13v4"/>',
  rest:'<path d="M16.5 12A7 7 0 0 1 8 3.5a7 7 0 1 0 8.5 8.5z"/>',
  night:'<circle cx="10" cy="10" r="3.2"/><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7 6 6M14 14l1.3 1.3M4.7 15.3 6 14M14 6l1.3-1.3"/>',
  turn:'<rect x="3" y="6" width="14" height="8" rx="1.6"/>',
  out:'<path d="M3 10h1.5M6.5 6.5v7M9.5 4v12M12.5 7v6M15.5 9v2"/>',
  bass:'<path d="M2.5 14h3.5M8 14h2M12 8h2.5M15.5 11H18"/>',
  arp:'<path d="M2.5 15h2.5M6 11.5h2.5M9.5 8H12M13 4.5h2.5"/>',
  tabs:'<rect x="3" y="4" width="14" height="12" rx="1.6"/><path d="M3 8h14M8 4v4M13 4v4"/>',
  labs:'<path d="M8 3h4M8.7 3v5L4.5 15.5A1.2 1.2 0 0 0 5.6 17h8.8a1.2 1.2 0 0 0 1.1-1.5L11.3 8V3"/>',
};
const vicon = k => `<svg viewBox="0 0 20 20" aria-hidden="true">${VICONS[k]}</svg>`;
function viewMenu(id){
  const b = el('button', 'dbtn dview lift'), m = el('div', 'dmenu dvmenu lift');
  b.type = 'button'; b.id = id; b.setAttribute('aria-label', 'Desk, Focus, Gap, Rest, Night and more'); b.setAttribute('aria-expanded', 'false');
  m.hidden = true; m.id = id + '-menu'; m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Where to, and more'); b.setAttribute('aria-controls', m.id);
  const open = on => { if(on) sync(); m.hidden = !on; b.setAttribute('aria-expanded', on); lift(b.closest('.dstrip, .restbar'), on); if(on) fit(); else b.classList.remove('tied'); };
  // it rises straight out of its button; on a screen too short for that it comes down over the button rather than run off the top
  const fit = () => { const vh = document.documentElement.hasAttribute('data-turn') && innerHeight > innerWidth ? innerWidth : innerHeight, bar = m.offsetParent, up = bar.offsetHeight - b.offsetTop;
    m.style.maxHeight = vh - 16 + 'px'; const room = vh - 8 - m.offsetHeight, tied = up <= room; m.style.bottom = Math.min(up, room) + 'px';
    b.classList.toggle('tied', tied); corners(m, tied ? b.offsetLeft - m.offsetLeft : null, b.offsetWidth); };
  const item = (k, name, note, act) => { const x = el('button', 'dmitem'), n = el('small', null, note); x.type = 'button'; x.id = `${id}-${k}`; x.innerHTML = vicon(k); x.append(el('span', null, name), n);
    x.addEventListener('click', () => { open(false); act(); }); m.append(x); return { x, n, note }; };
  const places = [['desk', 'Desk', 'build it'], ['focus', 'Focus', 'chords, beat'], ['gap', 'Gap', 'a question'], ['rest', 'Rest', 'noise only']].map(([k, n, w]) => [k, item(k, n, w, () => nav.go(k))]);
  m.append(el('hr'));
  const sw = ['night', 'turn'].map(k => [k, item(k, k === 'night' ? 'Night' : 'Turn sideways', '', () => $(k).click())]);
  const desk = [item('out', 'What you hear', '', () => { track('desk', { what:'tab', tab:'out', via:'more' }); nav.openOut(); }),
    ...[['bass', 'Bass line'], ['arp', 'Arpeggio']].map(([k, n]) => item(k, n, '', () => { track('desk', { what:'tab', tab:k, via:'more' }); nav.open(k); })), item('tabs', 'Edit tabs', '', () => nav.editTabs())];
  item('labs', 'Labs', '', () => { openSheet('setup'); openSub('labs'); });
  b.addEventListener('click', () => open(m.hidden));
  document.addEventListener('pointerdown', e => { if(!m.hidden && !m.contains(e.target) && !b.contains(e.target)) open(false); }, true);
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !m.hidden){ e.stopPropagation(); open(false); b.focus(); } }, true);
  let shown = '';
  const sync = () => { const at = placeNow();
    if(shown !== at){ shown = at; b.innerHTML = vicon(at) + '<i aria-hidden="true"></i>'; }
    for(const [k, i] of places){ i.x.setAttribute('aria-pressed', k === at); const t = k === at ? 'you are here' : i.note; if(i.n.textContent !== t) i.n.textContent = t; }
    for(const [k, i] of sw){ const on = $(k).getAttribute('aria-pressed') === 'true'; i.x.setAttribute('aria-pressed', on); const t = on ? 'on' : 'off'; if(i.n.textContent !== t) i.n.textContent = t; }
    for(const i of desk) i.x.hidden = at === 'rest'; };   // (they are the Desk's)
  sync();
  return { node:b, menu:m, sync };
}

// ---- Output (2026-12-21, David chose the Waveform, then asked for the other two: "I want to be able to switch between
//      the three visuals quickly!"): what the speakers get, read only. Waveform · Meters · Keys on one switch (and a
//      sideways swipe on the picture); the strip's row (On the strip) shows the one chosen. The fourth, MIDI (the same
//      evening: "a read only MIDI widget that displays the midi and drum beats"), is the notes behind the sound (roll.js). ----
const dbText = v => v === -Infinity || v < -99 ? '–' : `${v > -0.05 ? '0.0' : v.toFixed(1).replace('-', '−')} dB`;
const luText = v => v === -Infinity || v < -69 ? '–' : `${v.toFixed(1).replace('-', '−')}`;
const SVIEWS = [['wave', 'Waveform'], ['meters', 'Meters'], ['keys', 'Keys'], ['midi', 'MIDI']];
const SNOTES = {
  wave: 'Read only. Drawn from the last step before the speakers: after the effects, Tape and the Output EQ. A page is 8 bars; the page before stays faint until the playhead passes.',
  meters: 'Read only, from the same last step, left and right. Bars: average solid, peak lighter, the tick the loudest of 2 s. LUFS is K-weighted loudness (close to BS.1770); since play counts from the start, or from choosing Meters.',
  keys: 'Read only, from the same last step: the sound folded onto the keys, a bar per semitone at your A, the loudest notes named. Overtones show as well as the notes played.',
  midi: 'Read only: the notes as BackTrack plays them. Solid has played, faint is coming. A taller drum mark is a louder hit; muted layers are left out.'
};
function outputPanel(scope, meters, keys, roll){
  const box = el('div', 'dpanel dout'); box.dataset.pane = 'out';
  const view = () => SVIEWS.some(v => v[0] === store.scopeView) ? store.scopeView : 'wave';
  const head = el('div', 'dphead'), title = el('b', null, 'What you hear'), pin = el('button', 'dchip', 'On the strip');
  pin.type = 'button'; pin.setAttribute('aria-label', 'Show a small picture of what you hear on the strip');
  pin.addEventListener('click', () => { store.scopeStrip = !store.scopeStrip; keepStore(); track('desk', { what:'scope', on:store.scopeStrip }); sync(); draw(true); });
  head.append(title, pin);
  const seg = el('div', 'seg dsview'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Picture');
  const segb = SVIEWS.map(([k, n]) => { const b = el('button', null, n); b.type = 'button'; b.dataset.v = k; b.addEventListener('click', () => setView(k, 'tap')); return b; });
  seg.append(...segb);
  // Waveform
  const wv = el('div', 'dsv'); wv.dataset.v = 'wave';
  const cv = el('canvas', 'dscope'); cv.setAttribute('role', 'img');
  const legend = el('div', 'dslegend');
  for(const [k, n] of [['low', 'Low'], ['mid', 'Mid'], ['high', 'High']]){ const s = el('span'); s.append(el('i', 'sw-' + k), n); legend.append(s); }
  const cells = (parent, n) => (k) => { const d = el('div'); const v = el('b'); d.append(el('small', null, k), v); parent.append(d); return v; };
  const nums = el('div', 'dsnums'), cell = cells(nums);
  const pk = cell('Page peak'), av = cell('Average, 3 s'), cl = cell('Clips');
  wv.append(cv, legend, nums);
  // Meters
  const mv = el('div', 'dsv'); mv.dataset.v = 'meters';
  const mcvb = el('canvas', 'dscope dmeter'); mcvb.setAttribute('role', 'img');
  const mnums = el('div', 'dsnums four'), mcell = cells(mnums);
  const lnow = mcell('LUFS now'), lint = mcell('Since play'), ltp = mcell('True peak'), lcor = mcell('Left–right');
  const lcap = el('small', 'dscap', 'Loudness over the page (LUFS)'), lcv = el('canvas', 'dscope dloud'); lcv.setAttribute('role', 'img');
  mv.append(mcvb, mnums, lcap, lcv);
  // Keys
  const kv = el('div', 'dsv'); kv.dataset.v = 'keys';
  const kcv = el('canvas', 'dscope dkeys'); kcv.setAttribute('role', 'img');
  const top = el('p', 'dstop');
  const bal = el('div', 'dsbal'), bals = [['low', 'Low'], ['mid', 'Mid'], ['high', 'High']].map(([k, n]) => {
    const d = el('div'), bar = el('i', 'sw-' + k), v = el('b'); d.append(el('small', null, n), v, el('span', 'dsbar', null)); d.lastChild.append(bar); bal.append(d); return [bar, v]; });
  kv.append(kcv, top, bal);
  // MIDI
  const nv = el('div', 'dsv'); nv.dataset.v = 'midi';
  const ncv = el('canvas', 'dscope droll'); ncv.setAttribute('role', 'img');
  const nbars = el('div', 'dchips drbars'); nbars.setAttribute('role', 'group'); nbars.setAttribute('aria-label', 'Bars on a page');
  const barsNow = () => ROLL_BARS.includes(store.rollBars) ? store.rollBars : 4;
  const nbarb = ROLL_BARS.map(n => { const b = el('button', 'dchip', n + ' bars'); b.type = 'button'; b.dataset.n = n;
    b.addEventListener('click', () => { store.rollBars = n; keepStore(); track('desk', { what:'rollbars', tab:String(n) }); sync(); draw(true); }); nbars.append(b); return b; });
  const nl = el('dl', 'drlist'), nwords = {};
  for(const [k, n] of ROLL_LAYERS){ const t = el('dt'); t.append(el('i', 'sr-' + k), n); nwords[k] = el('dd'); nl.append(t, nwords[k]); }
  nv.append(ncv, nbars, nl);
  const note = el('p', 'dread');
  box.append(head, seg, wv, mv, kv, nv, note);
  // a sideways swipe on a picture steps through them
  for(const c of [cv, mcvb, lcv, kcv, ncv]){ let x0 = null, y0 = 0;
    c.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
    c.addEventListener('pointerup', e => { if(x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if(Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5){ const i = SVIEWS.findIndex(v => v[0] === view()); setView(SVIEWS[(i + (dx < 0 ? 1 : SVIEWS.length - 1)) % SVIEWS.length][0], 'swipe'); } });
    c.addEventListener('pointercancel', () => { x0 = null; }); c.style.touchAction = 'pan-y'; }
  // the strip's row
  const mini = el('div', 'dscopes'), mcv = el('canvas', 'dscope dscopem'), mpk = el('span', 'dspk');
  mcv.setAttribute('role', 'img'); mini.append(mcv, mpk);
  mini.addEventListener('click', () => { track('desk', { what:'tab', tab:'out', via:'strip' }); showOut(); });
  let showOut = () => {};
  let labelKey = '', labels = [], lastNums = 0, lastKeys = 0, loudCol = -2;
  const labelsFor = (p, R) => { const k = p + '|' + presetKey() + '|' + (R ? R.from + '/' + R.to : ''); if(k === labelKey) return labels;
    labelKey = k; labels = []; let prev = '';
    for(let b = 0; b < PAGE_BARS; b++){ const c = chordNow(p * PAGE_BARS + b, R); if(c && c.name !== prev){ labels.push({ col: b * PAGE_COLS / PAGE_BARS, text:c.name }); prev = c.name; } }
    return labels; };
  const tabShows = () => !box.hidden && store.space === 'desk';
  const stripShows = () => store.scopeStrip && !mini.hidden;
  let R = null;
  function setView(k, via){
    if(k === view()) return; store.scopeView = k; keepStore(); track('desk', { what:'scopeview', tab:k, via });
    if(k !== 'meters') meters.off();
    sync(); requestAnimationFrame(() => draw(true));
  }
  function numbers(){
    const v = view(), s = scope.state();
    if(v === 'wave'){ pk.textContent = dbText(s.peak); av.textContent = dbText(s.level); cl.textContent = s.clips; cl.classList.toggle('bad', s.clips > 0); mpk.textContent = dbText(s.peak);
      const words = s.col < 0 ? 'Nothing heard yet' : `Peak ${dbText(s.peak)}, average ${dbText(s.level)}, ${s.clips} clips`;
      cv.setAttribute('aria-label', 'Output waveform, 8 bars. ' + words); mcv.setAttribute('aria-label', 'Output waveform. ' + words); }
    else if(v === 'meters'){ const m = meters.state();
      lnow.textContent = luText(m.mom); lint.textContent = luText(m.int); ltp.textContent = m.live ? dbText(m.tpDb) : '–'; ltp.classList.toggle('bad', m.tpDb > -0.1);
      lcor.textContent = m.corr == null ? '–' : (m.corr >= 0 ? '+' : '−') + Math.abs(m.corr).toFixed(2);
      mpk.textContent = m.live ? luText(m.mom) + ' LUFS' : '– LUFS';
      const words = !m.live ? 'Nothing heard yet' : `left peak ${dbText(m.pkDb[0])}, right ${dbText(m.pkDb[1])}, ${luText(m.mom)} LUFS now, ${luText(m.int)} since play`;
      mcvb.setAttribute('aria-label', 'Output meters: ' + words); mcv.setAttribute('aria-label', 'Output meters: ' + words); lcv.setAttribute('aria-label', 'Loudness over the page'); }
    else if(v === 'midi'){ const t = roll.words(R), s = roll.state(), put = (e, x) => { if(e.textContent !== x) e.textContent = x; };
      for(const [k] of ROLL_LAYERS){ put(nwords[k], t[k]); nwords[k].classList.toggle('off', t[k] === 'off'); }
      put(mpk, (s.chords.filter(c => c.at <= s.bar - s.page * s.bars).pop() || { text:'–' }).text);
      const words = `Notes, ${s.bars} bars. ` + ROLL_LAYERS.map(([k, n]) => `${n}: ${t[k]}`).join('. ');
      for(const c of [ncv, mcv]) if(c.getAttribute('aria-label') !== words) c.setAttribute('aria-label', words); }
    else { const k = keys.state(), names = k.top.map(([m]) => noteName(m, pcName));
      top.textContent = !k.live ? 'Plays while the groove plays.' : names.length ? 'Loudest: ' + names.join(' · ') : 'Nothing loud enough to name.';
      bals.forEach(([bar, b], i) => { const x = [k.low, k.mid, k.high][i]; b.textContent = k.live ? Math.round(x * 100) + '%' : '–'; bar.style.width = (k.live ? x * 100 : 0) + '%'; });
      mpk.textContent = names[0] || '–';
      const words = !k.live ? 'Nothing heard yet' : (names.length ? 'loudest ' + names.join(', ') : 'quiet');
      kcv.setAttribute('aria-label', 'Output spectrum on a keyboard: ' + words); mcv.setAttribute('aria-label', 'Output spectrum: ' + words); }
  }
  function draw(force){
    const v = view(), t = performance.now(), tab = tabShows() || force, strip = stripShows();
    if(v === 'wave'){ const p = scope.page() == null ? 0 : scope.page();
      if(tab) drawScope(cv, scope, { labels: labelsFor(p, R), force });
      if(strip) drawScope(mcv, scope, { small:true, force }); }
    else if(v === 'meters'){ if(tab){ drawMeters(mcvb, meters); const c = meters.state().col; if(force || c !== loudCol){ loudCol = c; drawLoud(lcv, meters); } } if(strip) drawMeters(mcv, meters, { small:true }); }
    else if(v === 'midi'){ if(!playing()) roll.read(null, null, null, null, barsNow()); if(tab) drawRoll(ncv, roll); if(strip) drawRoll(mcv, roll, { small:true }); }
    else { if(tab) drawKeys(kcv, keys, { pcName }); if(strip) drawKeys(mcv, keys, { small:true }); }
    if(force || t - lastNums > 250){ lastNums = t; numbers(); }
  }
  // per frame while playing: the waveform always reads (cheap, so its page is whole when you come back to it); Meters
  // reads while chosen (it builds the left/right tap); Meters reads up to 30 times a second (the analysers hold 43 ms, so nothing is missed), Keys 10 times a second, only while it shows.
  const playing = () => document.body.dataset.running === 'true' && S.mode === 'groove' && clock.live && clock.tl;
  let rollAt = 0, rollBar = null;
  const frame = (w, r) => { R = r; const v = view();
    const moved = scope.read(w, clock.t0);
    if(v === 'wave'){ if(moved) draw(false); return; }
    const t = performance.now();
    if(v === 'midi'){ if(t - rollAt < 30 || !clock.live || !(tabShows() || stripShows())) return; rollAt = t; if(roll.read(w, clock.t0, clock.tl, r, barsNow()) || w.bar !== rollBar){ rollBar = w.bar; lastNums = 0; } draw(false); return; }
    if(v === 'meters'){ if(t - lastKeys < 33) return; lastKeys = t; if(meters.read(w, clock.t0) && (tabShows() || stripShows())) draw(false); return; }
    if(t - lastKeys < 100 || !(tabShows() || stripShows())) return; lastKeys = t;
    if(keys.read(+S.a4 || 440)) draw(false); };
  const sync = () => { pin.setAttribute('aria-pressed', !!store.scopeStrip); mini.hidden = !store.scopeStrip; const v = view();
    for(const b of segb) b.setAttribute('aria-pressed', b.dataset.v === v);
    for(const b of nbarb) b.setAttribute('aria-pressed', +b.dataset.n === barsNow());
    for(const d of [wv, mv, kv, nv]) d.hidden = d.dataset.v !== v;
    mini.dataset.v = v; note.textContent = SNOTES[v];
    if(v === 'midi' && !playing()){ R = null; draw(false); } };   // stopped: the first page of what play would start
  for(const c of [cv, mcv, mcvb, lcv, kcv, ncv]) new ResizeObserver(() => draw(true)).observe(c);
  sync();
  return { node:box, mini, frame, sync, draw, onOpen: f => { showOut = f; } };
}

// ---- Edit tabs (⋯): which tabs show and their order, in the pad's place. Every change shows in the tabs at once. ----
function tabEditor(list, change, done){
  const box = el('div', 'dpanel dtedit'); box.dataset.pane = 'edit'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Edit tabs');
  const head = el('div', 'dphead'), title = el('b', null, 'Edit tabs'), ok = el('button', 'dchip', 'Done'), rows = el('div', 'dtrows'), note = el('p', 'dread');
  title.tabIndex = -1; ok.type = 'button'; ok.addEventListener('click', done); head.append(title, ok); note.setAttribute('aria-live', 'polite');
  box.append(head, rows, note);
  const draw = focus => {
    const on = list(), full = on.length >= MAX_TABS;
    const order = [...on, ...DTABS.map(t => t[0]).filter(id => !on.includes(id))];
    rows.replaceChildren(...order.map(id => {
      const [, name, what] = DTABS.find(t => t[0] === id), shown = on.includes(id), i = on.indexOf(id), row = el('div', 'dtrow');
      const btn = (key, cls, text, label, off, next) => { const b = el('button', cls, text); b.type = 'button'; b.dataset.k = id + key; b.setAttribute('aria-label', label); b.disabled = off;
        b.addEventListener('click', () => { change(next()); draw(id + key); }); return b; };
      const t = btn('on', 'dchip', shown ? 'Shown' : 'Show', `${name}: show this tab`, shown ? on.length < 2 : full, () => toggleTab(list(), id));
      t.setAttribute('aria-pressed', shown);
      const txt = el('span', 'dtname'); txt.append(el('b', null, name), el('small', null, what));
      row.append(txt);
      if(shown) row.append(btn('up', 'dbtn', '↑', `${name}: earlier`, i === 0, () => moveTab(list(), id, -1)), btn('dn', 'dbtn', '↓', `${name}: later`, i === on.length - 1, () => moveTab(list(), id, 1)));
      row.append(t); return row;
    }));
    note.textContent = full ? 'Six tabs fit. Turn one off to show another.' : 'Hiding a tab changes nothing you hear.';
    if(focus){ const b = rows.querySelector(`[data-k="${focus}"]`); (b && !b.disabled ? b : title).focus({ preventScroll:true }); }
  };
  return { node:box, open: () => { draw(); title.focus({ preventScroll:true }); } };
}

// The Mixer's meter, under its faders (2026-12-21, David: "The EQ meters are great! Can we add one to the mixer tab?"): the
// spectrum of everything that leaves the app, low to high, so a fader's move shows where its layer sits. Read only; a tap
// opens Output. Each channel is drawn in its fader's colour over the whole mix in grey (2026-12-21, David: "Could we somehow
// color coordinate the mixer EQ to the different channels???"). Painted 12 times a second while the Mixer shows and the groove plays, once per change while stopped.
function mixMeter(open){
  const b = el('button', 'dmixeq'), cv = el('canvas'), cap = el('small', null, 'What you hear'); b.type = 'button'; b.append(cap, cv);
  b.setAttribute('aria-label', 'What you hear, low to high, each channel in its colour. Opens Output'); b.addEventListener('click', open);
  // the steady layers first, the short hits over them
  const channels = ['noise', 'drone', 'arp', 'bass', 'beat', 'click'].map(id => [id, '--ch-' + id]);
  let last = 0, idle = '', tapped = false;
  const rest = () => { if(tapped){ tapped = false; layerTaps(false); } };
  const frame = live => {
    if(live){ const t = performance.now(); if(t - last < 79) return; last = t; idle = ''; tapped = true; paintOutSpectrum(cv, { plain:true, channels }); return; }
    rest();
    const k = [cv.clientWidth, cv.clientHeight, document.documentElement.dataset.theme || '', matchMedia('(prefers-color-scheme: dark)').matches].join();
    if(k !== idle){ idle = k; paintOutSpectrum(cv, { plain:true, live:false }); } };
  return { node:b, frame, rest };
}

export function initDesk(){
  document.body.classList.add('desk');
  const root = el('section', 'desk'); root.id = 'desk'; root.setAttribute('aria-label', 'Desk');
  const tabs = el('div', 'seg dtabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Desk');
  const panels = el('div', 'dpanels');
  const mix = el('div', 'dpanel dmix'); mix.dataset.pane = 'mix';
  const chans = CHANNELS.map(channel); const meter = mixMeter(() => { track('desk', { what:'tab', tab:'out', via:'mixer' }); openOut(); }); mix.append(...chans.map(c => c.node), meter.node);
  const tape = fxPanel(), drone = dronePanel(), vowel = vowelPanel(), cpad = chordsPanel({ store, keepStore, track });
  const drum = drumPanel({ el, mirrorSel, mirrorChips, levelRow, machine, clickMode, fxRow });
  const lines = { bass: linePanel('bass', { el, mirrorSel, levelRow, fxRow }), arp: linePanel('arp', { el, mirrorSel, levelRow, fxRow }) };
  const out = outputPanel(createScope(), createMeters(), createKeys(), createRoll());
  panels.append(cpad.node, drum.node, mix, tape.node, drone.node, vowel.node, lines.bass.node, lines.arp.node, out.node);
  if(!store.nseen){ store.tabs = withNoise(store.tabs); store.nseen = 1; }   // tabs chosen before there was a Noise tab get it once
  let shown = shownTabs(store.tabs), editing = false;
  const paint = () => { const t = editing ? 'edit' : store.tab; document.body.dataset.dtab = t;   // (the strip's chord line hides under Chords: the tab has them)
    for(const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.t === t);
    for(const p of panels.children) p.hidden = p.dataset.pane !== t; };
  const showTab = t => { editing = false; store.tab = t; keepStore(); paint(); if(t === 'out') requestAnimationFrame(() => out.draw(true)); if(lines[t]) requestAnimationFrame(lines[t].sync); };
  const drawTabs = () => tabs.replaceChildren(...shown.map(t => { const b = el('button', null, DTABS.find(x => x[0] === t)[1]); b.type = 'button'; b.dataset.t = t;
    b.addEventListener('click', () => { if(store.tab !== t) track('desk', { what:'tab', tab:t }); showTab(t); soon(); }); return b; }));
  const setTabs = next => { if(next.join() === shown.join()) return; shown = next; store.tabs = next; if(!next.includes(store.tab)) store.tab = next[0]; keepStore(); drawTabs(); paint();
    track('desk', { what:'tabs', tab:next.join(' ') }); };
  const editor = tabEditor(() => shown, setTabs, () => { showTab(store.tab); $('dview').focus({ preventScroll:true }); soon(); });
  panels.append(editor.node); drawTabs();
  nav.editTabs = () => { if(store.space !== 'desk') setSpace('desk'); editing = true; paint(); editor.open(); };
  // Output, Bass and Arp open from the view button (Output from the strip's row) too, as a tab or not (a seventh tab waits for Edit tabs)
  const open = nav.open = t => { if(store.space !== 'desk') setSpace('desk'); showTab(t); }, openOut = nav.openOut = () => open('out');
  const head = headLine(), dline = chordLine('desk-chords'), focus = focusView(), fhead = headLine();
  focus.node.prepend(fhead.node);
  store.ask = askSettings(store.ask); initGate(store.ask, keepStore);
  const gap = gapView({ el, ask:store.ask, keep:keepStore, track });
  root.append(panels);   // the tabs, what plays and its chords go in the strip: the tabs by the thumb, the source together
  const setSpace = k => { store.space = k; keepStore(); document.body.dataset.space = k; root.hidden = k !== 'desk'; focus.node.hidden = k !== 'focus'; gap.node.hidden = k !== 'gap'; refresh(); loop(); };
  nav.go = k => { if(k === placeNow()) return; track('desk', { what:'space', tab:k });
    const mode = k === 'rest' ? 'noise' : 'groove';
    if(S.mode !== mode) document.dispatchEvent(new CustomEvent('deskmode', { detail:mode }));   // (app.js: stops what plays, then switches)
    if(k !== 'rest') setSpace(k); window.scrollTo(0, 0); refresh(); };
  const view = viewMenu('dview'), st = strip('dstrip', 'setupbtn', 'go', view), full = strip('dfull', 'bsetup', 'beats');   // the full screen's play is a tap on the picture: a stop keeps it (still)
  st.node.prepend(tabs, head.node, dline.node, out.mini);
  // the noise editor (ndesk.js), built with these helpers: the Desk's Noise tab, and Rest (Noise alone) with its bar
  const noise = initNoiseDesk({ el, fire, clamp, mirrorSel, mirrorChips, proxy, pad, channel, store, keepStore, track, fill, viewMenu, fxRow });
  panels.insertBefore(noise.tab, mix);
  const status = statusBar({ el, mirrorChips, fire, store, keepStore, track, openFx: () => { if(store.space !== 'desk') setSpace('desk'); showTab('tape'); } });
  $('thumbs').before(root, focus.node, gap.node, noise.root); document.querySelector('.wrap').prepend(status.node);
  $('thumbs').after(st.node, noise.bar);
  $('bquick').after(full.node);
  out.onOpen(openOut);
  showTab(shown.includes(store.tab) ? store.tab : shown[0]);
  if(LINK_MIX) Object.assign(store, { muted:[], solo:null, keep:{} });   // a link set the levels: it is the mix, so no mute of ours stays on it
  applyMutes();
  // the chords and the dial: per frame while playing (Focus, or the Desk's chord line), else once per change
  const running = () => document.body.dataset.running === 'true' && S.mode === 'groove' && clock.tl;
  const now = () => { if(!running()) return { w:null, R:null, pos:null }; const pos = heardPos(performance.now()), w = clock.tl.at(pos); return { w, R:clock.tl.routine || null, pos }; };
  const chords = () => { const { w, R, pos } = now(); if(store.space === 'desk' && store.tab === 'vowel') vowel.frame(w);
    if(store.space === 'desk' && store.tab === 'chords') cpad.frame(w);
    if(store.space === 'desk' && store.tab === 'drum') drum.frame(w);
    if(store.space === 'desk' && !editing && lines[store.tab]) lines[store.tab].frame(w, R);
    if(store.space === 'desk' && store.tab === 'mix' && !editing) meter.frame(!!w); else meter.rest();
    if(store.space === 'focus') focus.frame(w, R, pos); else if(store.space === 'gap') gap.frame(w, R);
    if(w) out.frame(w, R);
    const bar = w ? w.bar : 0, r = roundAt(bar, R); dline.draw(r, w && bar >= 0 ? chipAt(r, bar - r.start) : 0); };
  let fr = 0;
  const loop = () => { if(fr) return; const step = () => { fr = 0; if(document.hidden || S.mode !== 'groove') return; chords(); if(running()) fr = requestAnimationFrame(step); }; fr = requestAnimationFrame(step); };
  const syncs = [st.sync, full.sync, ...chans.map(c => c.sync), tape.sync, drone.sync, vowel.sync, cpad.sync, drum.sync, lines.bass.sync, lines.arp.sync, out.sync, status.sync, head.sync, fhead.sync, () => gapShow(placeNow() === 'gap'), gap.sync, chords, loop, noise.sync];   // (gapShow: the layers drop out only while the Gap is the place, Rest is not)
  let raf = 0;
  // Rest has no solo and the noise is all there is: arriving there, nothing of the Mixer's keeps it silent
  let was = '';
  const arrive = () => { if(was === S.mode) return; was = S.mode; if(was !== 'noise' || !store.solo && !store.muted.includes('noise')) return;
    store.solo = null; store.muted = store.muted.filter(x => x !== 'noise'); applyMutes(); };
  function refresh(){ raf = 0; arrive(); for(const f of syncs) f(); }
  const soon = () => { if(!raf) raf = requestAnimationFrame(refresh); };
  for(const ev of ['input', 'change', 'click']) document.addEventListener(ev, soon, true);
  setInterval(() => { if(!document.hidden) soon(); }, 1000);
  setSpace(SPACES.includes(store.space) ? store.space : 'desk');   // (draws everything)
}
