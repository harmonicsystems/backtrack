// The Desk (?desk, or switched on for this phone in Setup ▸ Save ▸ Usage log; 2026-12-15, David picked three of five
// DAW ideas mocked up from his usage log: "get the transport bar figured out and get a channel strip view and the drone
// and tape XY pads up and running to some capacity"). Groove only.
//
// Three parts:
//   · a transport strip pinned to the bottom: ‹ key ›, Setup, − bpm +, then Tuning, Shuffle and its genre, play/stop
//     (it takes the place of the quick row and the thumb row);
//   · Mixer: a channel strip per layer (Click, Beat, Bass, Drone, Arp), a fader with mute and solo, and the layer's menu;
//   · two XY pads: Tape (across = wow + flutter, up = hiss + saturation + age) and the Drone's sound (across = the
//     Synth's Notes, fuller to the right; up = its Tone, brighter to the top).
// As in Layers, every control mirrors a Setup control (sets its value or clicks it and fires the same event), so the
// app's own handlers do the work and nothing here writes S. Mute and solo are the one thing of its own: they set a
// level to 0 and remember what it was (kept on the phone, in `backtrack-desk`).
import { $, openSheet, openSub } from './ui.js';
import { NOTES, TONES } from './synth.js';

import { track } from './usage.js';
import { LINK_MIX } from './state.js';

const KEY = 'backtrack-desk';
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
const fire = (src, ev) => src.dispatchEvent(new Event(ev, { bubbles:true }));
const opt = id => { const s = $(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent.trim() : ''; };
const machine = () => !!document.querySelector('#soundsw [data-sound="machine"][aria-pressed="true"]');
const clickMode = () => !!document.querySelector('#soundsw [data-sound="click"][aria-pressed="true"]');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let store = { tab:'mix', muted:[], solo:null, keep:{} };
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
function strip(id = 'dstrip', setupId = 'setupbtn', goId = 'go'){
  const s = el('section', 'dstrip'); s.id = id; s.setAttribute('aria-label', 'Transport');
  const r1 = el('div', 'drow'), r2 = el('div', 'drow');
  const kv = el('span', 'dval'), bv = el('span', 'dval');
  const kdn = proxy('qkeydn', 'dbtn', '‹', 'Key down'), kup = proxy('qkeyup', 'dbtn', '›', 'Key up');
  const tdn = proxy('qbpmdn', 'dbtn', '−', 'Slower'), tup = proxy('qbpmup', 'dbtn', '+', 'Faster');
  const g1 = el('span', 'dgrp'), g2 = el('span', 'dgrp');
  g1.append(kdn, kv, kup); g2.append(tdn, bv, tup);
  const setup = proxy(setupId, 'dbtn dsetup', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h9M15 6h2M3 14h3M9 14h8"/><circle cx="13.5" cy="6" r="1.8"/><circle cx="7.5" cy="14" r="1.8"/></svg>Setup', 'Open Setup');
  r1.append(g1, setup, g2);
  const a4 = mirrorSel('ga4', '', 'dsel dtune');
  const shuf = proxy('shufbtn', 'dbtn dshuf', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 6h3.5c3 0 5 8 8 8H17"/><path d="M2 14h3.5c3 0 5-8 8-8H17"/><path d="M14.5 3.5 17 6l-2.5 2.5M14.5 11.5 17 14l-2.5 2.5"/></svg>', 'Shuffle: deal');
  const genre = mirrorSel('shufsel', '', 'dsel dgenre');
  const go = proxy(goId, 'dgo', '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M8 5.5v13l11-6.5z"/><rect class="st" x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>', 'Start');
  const ref = proxy('qref', 'dbtn dref', '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 2.5v7a3 3 0 0 0 6 0v-7M10 12.5v5"/></svg><span></span>', 'Play the root of the chord sounding');
  r2.append(a4.node, ref, shuf, genre.node, go);
  s.append(r1, r2);
  const sync = () => {
    kv.textContent = $('qkey').textContent;
    bv.innerHTML = ''; bv.append($('qbpm').firstChild ? $('qbpm').firstChild.textContent : '', el('small', null, 'bpm'));
    kdn.setAttribute('aria-label', $('qkeydn').getAttribute('aria-label')); kup.setAttribute('aria-label', $('qkeyup').getAttribute('aria-label'));
    tdn.disabled = $('qbpmdn').disabled; tup.disabled = $('qbpmup').disabled;
    a4.sync(); genre.sync();
    ref.lastChild.textContent = $('qrefv').textContent; ref.classList.toggle('on', $('qref').classList.contains('on')); ref.disabled = $('qref').disabled;
    const run = document.body.dataset.running === 'true';
    go.setAttribute('aria-label', run ? 'Stop' : 'Start'); go.dataset.run = run;
  };
  return { node:s, sync };
}

// ---- Mixer: a channel strip per layer ----
const CHANNELS = [
  { id:'click', name:'Click', level:'cvol', sel:'cpat', color:'var(--text-muted)' },
  { id:'beat', name:'Beat', level:'dvol', sel:'mbeat', when: machine, color:'var(--rec)', note: () => clickMode() ? 'Click only' : 'Drum loop' },
  { id:'bass', name:'Bass', level:'bvol', sel:'bline', color:'#9A6B2E' },
  { id:'drone', name:'Drone', level:'wvol', sel:'wash', color:'var(--primary)' },
  { id:'arp', name:'Arp', level:'avol', sel:'apat', color:'#5B7FA6' },
];
const silenced = id => store.solo ? store.solo !== id : store.muted.includes(id);

// Put every level where mute and solo say: a silenced channel's level is kept and set to 0, a sounding one gets it back.
function applyMutes(){
  for(const c of CHANNELS){
    const src = $(c.level), off = silenced(c.id);
    if(off && +src.value > 0){ store.keep[c.id] = src.value; src.value = '0'; fire(src, 'input'); fire(src, 'change'); }
    else if(!off && +src.value === 0 && store.keep[c.id] != null){ src.value = store.keep[c.id]; delete store.keep[c.id]; fire(src, 'input'); fire(src, 'change'); }
  }
  keepStore();
}

function channel(c){
  const src = $(c.level), min = +src.min, max = +src.max, step = +src.step || .05;
  const box = el('div', 'dch'); box.style.setProperty('--lc', c.color); box.dataset.ch = c.id;
  const name = el('b', 'dchn', c.name), val = el('span', 'dchv');
  const fader = el('div', 'dfader'); fader.tabIndex = 0; fader.dataset.for = c.level;
  fader.setAttribute('role', 'slider'); fader.setAttribute('aria-label', c.name + ' level'); fader.setAttribute('aria-orientation', 'vertical');
  fader.setAttribute('aria-valuemin', min); fader.setAttribute('aria-valuemax', max);
  const fill = el('span', 'dfill'), cap = el('span', 'dcap'); fader.append(fill, cap);
  const ms = el('div', 'dms');
  const m = el('button', 'dm', 'M'), so = el('button', 'ds', 'S'); m.type = so.type = 'button';
  m.setAttribute('aria-label', 'Mute ' + c.name); so.setAttribute('aria-label', 'Solo ' + c.name);
  ms.append(m, so);
  const sel = mirrorSel(c.sel, '', 'dsel dchsel'), note = el('span', 'dchnote');
  box.append(name, val, fader, ms, sel.node, note);
  // shown level: a silenced channel shows what it will come back to
  const level = () => silenced(c.id) && store.keep[c.id] != null ? +store.keep[c.id] : +src.value;
  const show = () => {
    const v = level(), p = (v - min) / (max - min);
    fill.style.height = (p * 100) + '%'; cap.style.bottom = `calc(${(p * 100).toFixed(1)}% - 10px)`;
    val.textContent = Math.round(v * 100); fader.setAttribute('aria-valuenow', Math.round(v * 100));
    const off = silenced(c.id); box.classList.toggle('off', off);
    m.setAttribute('aria-pressed', store.muted.includes(c.id)); so.setAttribute('aria-pressed', store.solo === c.id);
  };
  const set = (v, end) => {
    v = clamp(Math.round(v / step) * step, min, max);
    // moving a silenced channel's fader brings it back
    if(silenced(c.id)){ store.muted = store.muted.filter(x => x !== c.id); if(store.solo && store.solo !== c.id) store.solo = null; delete store.keep[c.id]; applyMutes(); }
    const s = String(+v.toFixed(2));
    if(s !== src.value){ src.value = s; fire(src, 'input'); }
    if(end) fire(src, 'change');
    show();
  };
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
  const sync = () => { show(); sel.sync(); sel.node.hidden = !!c.when && !c.when(); note.textContent = sel.node.hidden && c.note ? c.note() : ''; };
  return { node:box, sync };
}

// ---- XY pads ----
// A pad: a box with a dot. onAt(x, y, phase) gets 0…1 from left and from the bottom; dot() says where to draw it (or null).
function pad(label, cls, onAt, dot){
  const p = el('div', 'dpad ' + cls); p.id = 'pad-' + cls.slice(1); p.setAttribute('role', 'group');   // the id names its touches in the usage log p.setAttribute('aria-label', label);
  const d = el('span', 'ddot'); p.append(d);
  let drag = false, raf = 0, last = null;
  const at = e => { const r = p.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((r.bottom - e.clientY) / r.height, 0, 1)]; };
  const run = () => { raf = 0; if(last) onAt(last[0], last[1], 'move'); };
  p.addEventListener('pointerdown', e => { p.setPointerCapture(e.pointerId); drag = true; p.classList.add('on'); const [x, y] = at(e); onAt(x, y, 'start'); e.preventDefault(); });
  p.addEventListener('pointermove', e => { if(!drag) return; last = at(e); if(!raf) raf = requestAnimationFrame(run); });
  const end = e => { if(!drag) return; drag = false; p.classList.remove('on'); if(raf){ cancelAnimationFrame(raf); raf = 0; } const [x, y] = last || at(e); last = null; onAt(x, y, 'end'); };
  p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
  const sync = () => { const q = dot(); d.hidden = !q; if(q){ d.style.left = (q[0] * 100) + '%'; d.style.top = ((1 - q[1]) * 100) + '%'; } };
  return { node:p, sync };
}

const TX = ['fxtw', 'fxtf'], TY = ['fxth', 'fxts', 'fxta'];
const avg = ids => ids.reduce((a, k) => a + +$(k).value, 0) / ids.length / 100;
function tapePanel(){
  const box = el('div', 'dpanel'); box.dataset.pane = 'tape';
  const on = mirrorChips('fxt', 'Tape on');
  const head = el('div', 'dphead'); head.append(el('span', 'dk', 'Tape on'), on.node);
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
  const more = el('button', 'linkbtn dmore', 'Each dial in Setup ›'); more.type = 'button';
  more.addEventListener('click', () => { openSheet('setup'); openSub('tape'); });
  box.append(head, xy.node, read, more);
  const sync = () => { on.sync(); xy.sync();
    read.textContent = `Wow ${$('fxtw').value} · Flutter ${$('fxtf').value} · Hiss ${$('fxth').value} · Saturation ${$('fxts').value} · Age ${$('fxta').value}`; };
  return { node:box, sync };
}

// The Drone pad: the Synth's Notes across (thin to full) and its Tone up (dark to bright), one preset per cell.
const NX = ['root', 'octave', 'fifth', 'shruti', 'major', 'seventh', 'overtones'];
const TYS = ['pure', 'flute', 'reed', 'strings', 'organ', 'glass'];
function dronePanel(){
  const box = el('div', 'dpanel'); box.dataset.pane = 'drone';
  const src = mirrorSel('wash', 'Drone', 'dsel dsrc');
  const head = el('div', 'dphead'); head.append(src.node);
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
    const i = NX.indexOf($('snp').value), j = TYS.indexOf(tone());
    return i < 0 || j < 0 ? null : [(i + .5) / NX.length, (j + .5) / TYS.length];
  });
  // the grid's names: notes along the bottom, tones up the side
  const gx = el('div', 'dgx'), gy = el('div', 'dgy');
  for(const id of NX) gx.append(el('span', null, (NOTES.find(n => n[0] === id) || [, id])[1].replace('Root + octave', 'Octave').replace('Open fifth', 'Fifth').replace('Shruti box', 'Shruti')));
  for(const id of [...TYS].reverse()) gy.append(el('span', null, (TONES.find(t => t[0] === id) || [, id])[1]));
  const wrapPad = el('div', 'dgrid'); wrapPad.append(gy, xy.node, el('span'), gx);
  const read = el('p', 'dread'); read.setAttribute('aria-live', 'polite');
  const more = el('button', 'linkbtn dmore', 'Synth in Setup ›'); more.type = 'button';
  more.addEventListener('click', () => { openSheet('setup'); openSub('synth'); });
  box.append(head, wrapPad, read, more);
  const sync = () => { src.sync(); xy.sync();
    const syn = $('wash').value === 'synth';
    read.textContent = !syn ? 'Touch the pad to play the Synth (the Wash has one sound).'
      : `${opt('snp')} · ${(TONES.find(t => t[0] === tone()) || [, 'your own tone'])[1]}${$('snp').value === 'custom' ? ' (your own notes: touch to pick a set)' : ''}`; };
  return { node:box, sync };
}

export function initDesk(){
  document.body.classList.add('desk');
  const root = el('section', 'desk'); root.id = 'desk'; root.setAttribute('aria-label', 'Desk');
  const tabs = el('div', 'seg dtabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Desk');
  const panels = el('div', 'dpanels');
  const mix = el('div', 'dpanel dmix'); mix.dataset.pane = 'mix';
  const chans = CHANNELS.map(channel); mix.append(...chans.map(c => c.node));
  const tape = tapePanel(), drone = dronePanel();
  panels.append(mix, tape.node, drone.node);
  const TABS = [['mix', 'Mixer'], ['tape', 'Tape'], ['drone', 'Drone']];
  const showTab = t => { store.tab = t; keepStore();
    for(const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.t === t);
    for(const p of panels.children) p.hidden = p.dataset.pane !== t; };
  for(const [t, n] of TABS){ const b = el('button', null, n); b.type = 'button'; b.dataset.t = t;
    b.addEventListener('click', () => { if(store.tab !== t) track('desk', { what:'tab', tab:t }); showTab(t); }); tabs.append(b); }
  root.append(tabs, panels);
  const st = strip(), full = strip('dfull', 'bsetup', 'beats');   // the full screen's play is a tap on the picture: a stop keeps it (still)
  $('thumbs').before(root);
  $('thumbs').after(st.node);
  $('bquick').after(full.node);
  showTab(TABS.some(t => t[0] === store.tab) ? store.tab : 'mix');
  if(LINK_MIX) Object.assign(store, { muted:[], solo:null, keep:{} });   // a link set the levels: it is the mix, so no mute of ours stays on it
  applyMutes();
  const syncs = [st.sync, full.sync, ...chans.map(c => c.sync), tape.sync, drone.sync];
  let raf = 0;
  const refresh = () => { raf = 0; for(const f of syncs) f(); };
  const soon = () => { if(!raf) raf = requestAnimationFrame(refresh); };
  for(const ev of ['input', 'change', 'click']) document.addEventListener(ev, soon, true);
  setInterval(() => { if(!document.hidden) soon(); }, 1000);
  refresh();
}
