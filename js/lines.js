// The Desk's Bass and Arp tabs (2026-12-22, David: "a read-only bass and arppeggio widget as well so the user can
// visualize the bass line!!"). Output ▸ MIDI (roll.js) has every layer's notes at once, small; here one layer has the
// whole picture, and each note says what it is in the chord: R the root, 3, 5, ♭7, 8 the octave, → a step into the next
// chord. The bass shows two bars (the walking line's length) with the kick under it, since the two are played as one;
// the arp shows one, because its pattern starts again on every bar line.
//
// The picture is read only and drawn from the scheduler's own notes (roll.js createRoll), on still pages with a playhead
// crossing them. A muted layer still shows: turn the bass down and the line is there to play yourself. With the layer
// off, the chord's own tones stay as lines. Under the picture are the layer's controls, which mirror Setup's as the rest
// of the Desk does and never write S. Built with desk.js's helpers.
import { S, droneAt, progChord, chordOf } from './state.js';
import { createRoll, palette, sweep } from './roll.js';
import { lineFor, PC } from './bass.js';
import { arpOf } from './arp.js';
import { clock } from './groove.js';
import { chordNow, noteNamer } from './staff.js';

// layer: bars on a page, the pitches shown with nothing playing, Setup's menus and level
export const PARTS = {
  bass: { name:'Bass', bars:2, idle:[28, 47], only:['bass', 'beat'], level:'bvol', menus:[['bline', 'Line']],
    note: () => { const L = lineFor(S); return L ? (S.bass === 'beat' ? L.name + ', the beat’s usual line. ' : '') + L.note : ''; }, off:'Off: the bass is yours to play. The lines are the chord’s notes, the root the strongest.' },
  arp: { name:'Arp', bars:1, idle:[55, 79], only:['arp'], level:'avol', menus:[['apat', 'Pattern'], ['arate', 'Notes'], ['aoct', 'Range']],
    note: () => (arpOf(S.arp) || { note:'' }).note, off:'Off. The lines are the chord’s notes, the root the strongest: pick a pattern to hear them one at a time.' },
};

// A note's place in its chord: [the short label on the picture, the words under it].
const DEG = ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7'];
const SAID = { R:'root', 2:'2nd', '♭2':'♭2nd', 3:'3rd', '♭3':'♭3rd' };
export function roleOf(n, next){
  if((n.ch === 'N' && n.semi) || (n.ch === 'A' && n.semi !== n.iv[2])) return ['→', 'to ' + next];
  if(n.ch === 'O' || n.ch === 'o') return ['8', 'octave'];
  if(n.semi === 2 && n.iv.includes(14)) return ['9', '9th'];
  if(n.semi === 9 && n.iv[2] === 6) return ['°7', '°7th'];                                // a diminished 7th
  const d = DEG[n.semi]; return [d, SAID[d] || d + 'th'];
}

const FONT = 'Inter, system-ui, sans-serif', GUTTER = 36, TOP = 22, KICK = 18;
// The page as two still pictures, as played and as coming (roll.js's sweep puts the playhead between them).
function still(part, st, W, H, dpr, P, R, kick){
  const p = PARTS[part], x0 = GUTTER, w = W - x0, bw = w / st.bars, from = st.page * st.bars, foot = kick ? KICK : 4, rh = H - TOP - foot;
  const [a, b] = st.range || p.idle, lo = a - 1.5, hi = b + 2.5, y = m => TOP + (hi - m) / (hi - lo) * rh, row = rh / (hi - lo);
  const notes = st.notes.filter(n => n.l === part), names = Array.from({ length:st.bars }, (_, i) => noteNamer(from + i, R));
  const make = alpha => {
    const o = document.createElement('canvas'); o.width = W * dpr; o.height = H * dpr;
    const g = o.getContext('2d'); g.scale(dpr, dpr); g.lineWidth = 1; g.textBaseline = 'middle';
    for(let i = 0; i < st.bars; i++){                                                     // each bar: its chord's notes as lines, its name over them
      const xb = x0 + i * bw, pc = PC[droneAt(from + i, S, R).note], iv = chordOf(progChord(from + i, S))[2].map(v => v % 12);
      for(let m = Math.ceil(lo); m <= hi; m++){ const s = (m - pc + 120) % 12; if(!iv.includes(s)) continue;
        g.strokeStyle = s ? P.line : P.text; g.globalAlpha = s ? .8 : .55; const yy = Math.round(y(m)) + .5; g.beginPath(); g.moveTo(xb, yy); g.lineTo(xb + bw, yy); g.stroke(); }
      g.globalAlpha = 1; g.fillStyle = P.ink; g.font = `600 13px ${FONT}`; g.textAlign = 'left'; g.fillText(chordNow(from + i, R).name, xb + 5, 11, bw - 8);
      g.strokeStyle = P.text; g.globalAlpha = .5; g.beginPath(); g.moveTo(Math.round(xb) + .5, TOP - 4); g.lineTo(Math.round(xb) + .5, H); g.stroke(); g.globalAlpha = 1;
    }
    // the pitches it plays, named down the side where there's room (with the layer off, the first chord's)
    g.fillStyle = P.text; g.font = `500 11px ${FONT}`; g.textAlign = 'right'; const at = [];
    const pc = PC[droneAt(from, S, R).note], iv = chordOf(progChord(from, S))[2].map(v => v % 12), side = new Map(notes.map(n => [n.m, names[Math.floor(n.at + 1e-6)]]));
    if(!notes.length) for(let m = p.idle[0]; m <= p.idle[1]; m++) if(iv.includes((m - pc + 120) % 12)) side.set(m, names[0]);
    for(const [m, name] of [...side].sort((q, r) => q[0] - r[0])){ const yy = y(m); if(at.some(v => Math.abs(v - yy) < 12)) continue; at.push(yy); g.fillText(name(m), x0 - 6, yy); }
    if(kick){ const yy = Math.round(H - KICK) + .5; g.strokeStyle = P.line; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); g.fillText('Kick', x0 - 6, H - KICK / 2); }
    g.globalAlpha = alpha;
    if(kick){ g.fillStyle = P.beat; for(const n of st.notes) if(n.lane === 'kick'){ const h = n.lv >= 1 ? 12 : n.lv >= .7 ? 9 : 5; g.fillRect(x0 + n.at * bw, H - 3 - h, 4, h); } }
    g.textAlign = 'left'; g.font = `600 11px ${FONT}`;
    for(const n of notes){                                                                // a note: as long as it's held, thicker when louder; its place in the chord over it
      const x = x0 + n.at * bw, ww = Math.max(3, Math.min(n.len, st.bars - n.at) * bw - 1.5), h = Math.min(Math.max(5, row * 1.5), n.lv >= .8 ? 10 : 6), yy = y(n.m);
      g.fillStyle = P[part]; g.beginPath(); if(g.roundRect) g.roundRect(x, yy - h / 2, ww, h, Math.min(3, h / 2, ww / 2)); else g.rect(x, yy - h / 2, ww, h); g.fill();
      g.fillStyle = P.ink; g.fillText(roleOf(n, '')[0], Math.min(x + 1.5, W - 9), yy - h / 2 - 7);
    }
    g.globalAlpha = 1;
    return o;
  };
  return { x0, w, top:TOP - 4, played:make(1), coming:make(.45) };
}

export function linePanel(part, { el, mirrorSel, levelRow, fxRow }){
  const p = PARTS[part], roll = createRoll(p.only), box = el('div', 'dpanel dline'); box.dataset.pane = part;
  const cv = el('canvas', 'dscope dlcv'); cv.setAttribute('role', 'img');
  const nums = el('div', 'dsnums'), cell = k => { const d = el('div'), v = el('b', null, '–'); d.append(el('small', null, k), v); nums.append(d); return v; };
  const nNote = cell('Note'), nRole = cell('In chord'), nChord = cell('Chord');
  const menus = p.menus.map(([id, label]) => mirrorSel(id, label)), pick = el('div', 'dlpick'); pick.dataset.n = menus.length; pick.append(...menus.map(m => m.node));
  const note = el('p', 'dread'), level = levelRow(part, p.name), fx = fxRow([part]);
  box.append(cv, nums, pick, note, level.node, fx.node);
  const put = (e, t) => { if(e.textContent !== t) e.textContent = t; };
  const playing = () => document.body.dataset.running === 'true' && S.mode === 'groove' && clock.live && clock.tl;
  let R = null, K = null, heard = '';

  function draw(){
    const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if(!W || !H) return;
    const st = roll.state(), P = palette(), kick = part === 'bass' && +S.dvol > 0 && st.notes.some(n => n.lane === 'kick');
    const key = [st.ver, W, H, dpr, kick, P.ink, P.bg, P[part]].join();
    if(!K || K.key !== key) K = { key, at:null, ...still(part, st, W, H, dpr, P, R, kick) };
    const x = st.live ? Math.round(K.x0 + (st.bar - st.page * st.bars + st.frac) / st.bars * K.w) : -1, was = K.at;
    if(was === x) return; K.at = x;
    const fresh = cv.width !== W * dpr || cv.height !== H * dpr; if(fresh){ cv.width = W * dpr; cv.height = H * dpr; }
    sweep(cv, K, x, was, fresh, { dpr, ink:P.ink, line:1.5 });
  }
  // the note sounding (or the last one), named as its chord spells it
  function words(){
    const st = roll.state(), pos = st.bar - st.page * st.bars + st.frac;
    const n = st.live ? st.notes.filter(x => x.l === part && x.at <= pos + 1e-6).sort((q, r) => q.at - r.at).pop() : null;
    const bar = n ? st.page * st.bars + Math.floor(n.at + 1e-6) : st.bar, k = [n ? n.at + '/' + n.m : '', st.ver, st.bar].join();
    if(k === heard) return; heard = k;
    put(nChord, chordNow(st.bar, R).name);
    put(nNote, n ? noteNamer(bar, R)(n.m) : '–'); put(nRole, n ? roleOf(n, chordNow(bar + 1, R).root)[1] : '–');
  }
  function label(){
    const st = roll.state(), ns = st.notes.filter(n => n.l === part), base = st.page * st.bars;
    const t = `${p.name}, ${st.bars === 1 ? 'one bar' : st.bars + ' bars'}: ` + (ns.length ? ns.map(n => noteNamer(base + Math.floor(n.at + 1e-6), R)(n.m)).join(' ') : 'nothing playing');
    if(cv.getAttribute('aria-label') !== t) cv.setAttribute('aria-label', t);
  }
  let last = 0;
  // per frame while the tab shows and the groove plays: w is the timeline's answer for the bar heard
  const frame = (w, r) => { const t = performance.now(); if(!w || !playing() || t - last < 30) return; last = t; R = r;
    if(roll.read(w, clock.t0, clock.tl, r, p.bars)) label(); draw(); words(); };
  const sync = () => {
    for(const m of menus) m.sync(); level.sync(); fx.sync();
    const on = part === 'bass' ? !!lineFor(S) : !!arpOf(S.arp), silent = on && !(+S[p.level] > 0);
    for(const m of menus.slice(1)) m.node.querySelector('select').disabled = !on;
    put(note, on ? p.note() + (silent ? ' Silent now, so it’s yours to play.' : '') : p.off);
    if(box.hidden || box.offsetParent === null || playing()) return;                      // stopped: the first page of what play would start
    R = null; if(roll.read(null, null, null, null, p.bars)) label(); draw(); words();
  };
  new ResizeObserver(() => draw()).observe(cv);
  return { node:box, sync, frame };
}
