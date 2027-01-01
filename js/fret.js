// The Frets view (Setup ▸ View ▸ Frets, Groove): the drone's chord as a chord box for a fretted instrument in any
// tuning. Nothing is looked up in a chart: shapes() works each chord out from the strings (any number, 3–8, any
// tuning), so a guitar in D♭ A♭ D♭ G♭ A♭ D♭, a bass, a mandolin or a ukulele all get playable shapes. The chord
// sounding is lit; the next chord of the progression waits beside it (brighter in the bar before the move). Note names
// follow the key (staff.js spell) and the Note names setting.
// The strings are the phone's own, like the View: `backtrack-strings`, and `fs-40.45.50.55.59.64` in &d= when they
// aren't a guitar's standard tuning.
import { S, droneAt, progChord, progCode, FREQ, CHROMA, pcName, chordOf, chordPcs, chordDegs, minorThird, qualOf } from './state.js';
import { staffInfo, spell, spellChord } from './staff.js';

// ---- the strings ----
// low → high as they're drawn (left → right), MIDI notes; the first five are a guitar's
export const TUNES = {
  std: ['Standard', [40, 45, 50, 55, 59, 64]],
  dropd: ['Drop D', [38, 45, 50, 55, 59, 64]],
  dadgad: ['DADGAD', [38, 45, 50, 55, 57, 62]],
  openg: ['Open G', [38, 43, 50, 55, 59, 62]],
  opend: ['Open D', [38, 45, 50, 54, 57, 62]],
  bass: ['Bass', [28, 33, 38, 43]],
  mando: ['Mandolin', [55, 62, 69, 76]],
  uke: ['Ukulele', [67, 60, 64, 69]],
  banjo: ['Banjo', [67, 50, 55, 59, 62]],
};
// a five-string banjo: its first string is the short one by the thumb, higher than the rest (gDGBD). It starts at the 5th
// fret and is never held: it rings whatever the chord, so the other four make the shape
export const isBanjo = a => a.length === 5 && a[0] > a[4];
const LETTER = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
// "Db Ab Db Gb Ab Db", "DADGAD", "E2 A2 D3 G3 B3 E4", "d# g# c# f#": a letter, a sharp or flat (#, ♯, b, ♭) and an
// optional octave. Without an octave the first string sits in octave 2 (C2–B2) and each next string is the next one up
// (1–12 half steps above the last), as on a guitar. 3–8 strings, else null. Five strings with only the first in lower
// case (gDGBD, as players write it) are a banjo's: the next one in octave 3, and the short one above the last.
export function parseStrings(txt){
  const out = [], re = /([A-Ga-g])\s*([#♯b♭]?)\s*(\d?)/g; let m, prev = null;
  const t = String(txt || '').replace(/[,·/|-]/g, ' ');
  const all = [...t.matchAll(re)];
  if(all.length === 5 && all.every((x, i) => x[3] === '' && (x[1] === x[1].toLowerCase()) === !i)){
    const pc = all.map(x => (LETTER[x[1].toUpperCase()] + (x[2] === '#' || x[2] === '♯' ? 1 : x[2] ? -1 : 0) + 12) % 12), up = (pc, over) => over + 1 + ((pc - over - 1) % 12 + 12) % 12;
    const a = [0, 48 + pc[1]]; for(let i = 2; i < 5; i++) a.push(up(pc[i], a[i - 1])); a[0] = up(pc[0], a[4]); return a;
  }
  while((m = re.exec(t))){
    let pc = LETTER[m[1].toUpperCase()] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0);
    pc = (pc + 12) % 12;
    let midi;
    if(m[3] !== '') midi = 12 * (+m[3] + 1) + pc;
    else if(prev === null) midi = 36 + pc;
    else { midi = prev - ((prev % 12) + 12) % 12 + pc; while(midi <= prev) midi += 12; }
    out.push(midi); prev = midi;
  }
  return out.length >= 3 && out.length <= 8 && out.every(n => n >= 16 && n <= 96) ? out : null;
}
export const stringsText = mids => mids.map((m, i) => !i && isBanjo(mids) ? pcName(m).replace(/[A-G]/g, c => c.toLowerCase()) : pcName(m)).join(' ');

const DEF = TUNES.std[1];
let ST = DEF.slice();
let saved = null;
const okList = a => Array.isArray(a) && a.length >= 3 && a.length <= 8 && a.every(n => Number.isInteger(n) && n >= 16 && n <= 96);
try{ saved = JSON.parse(localStorage.getItem('backtrack-strings') || 'null'); if(okList(saved)) ST = saved.slice(); else saved = null; }catch(e){ saved = null; }
if(!saved){                                                          // a new home-screen shortcut: the link's strings as a starting point
  const d = new URLSearchParams(location.search).get('d') || '';
  for(const tok of d.split('/')){ const m = /^fs-([\d.]+)$/.exec(tok); if(!m) continue;
    const a = m[1].split('.').map(Number); if(okList(a)) ST = a; }
}
// the capo: 0 (none), 1–7, or 'a' (Auto: the lowest capo that gives the easiest shapes for the chords coming); the
// phone's own, `backtrack-capo`, and `fc-a` / `fc-3` in &d=
let CAPO = 0;
const okCapo = v => v === 'a' || (Number.isInteger(v) && v >= 0 && v <= 7);
try{ const c = JSON.parse(localStorage.getItem('backtrack-capo') || 'null'); if(okCapo(c)) CAPO = c;
  else { const m = /(?:^|\/)fc-(a|\d)(?:\/|$)/.exec(new URLSearchParams(location.search).get('d') || ''); if(m) CAPO = m[1] === 'a' ? 'a' : Math.min(7, +m[1]); } }catch(e){}
export const capo = () => CAPO;
export function setCapo(v){ CAPO = v; try{ localStorage.setItem('backtrack-capo', JSON.stringify(v)); }catch(e){} }
export const capoToken = () => CAPO === 0 ? [] : [`fc-${CAPO}`];
export const strings = () => ST;
export function setStrings(a){ ST = a.slice(); try{ localStorage.setItem('backtrack-strings', JSON.stringify(ST)); }catch(e){} cache.clear(); }
export const stringsToken = () => [...(ST.join('.') === DEF.join('.') ? [] : [`fs-${ST.join('.')}`]), ...capoToken()];
export const tuneOf = a => Object.keys(TUNES).find(k => TUNES[k][1].join('.') === a.join('.')) || '';

// ---- shapes ----
// Every playable way to hold a chord (root pc, quality q: CHORDS in state.js; true/false = minor/major, as before) on
// these strings in the first 15 frets, best first. Playable: four fingers at most (a barre on the lowest fret counts as
// one where every string under it is fretted at or above it), a reach of four frets, muted strings only at the edges,
// only the chord's notes, the root and the 3rd (or the sus note) always, a 7th or 6th and a 9th always, the 5th when
// it's altered (dim, m7♭5, dim7) or in a triad on five strings or more (a 7th or 9th chord may leave it out, as
// players do), and the root in the bass where it can be. Scored for a low position, few fingers, a
// small reach, few muted strings (a muted top string costs more than a muted bass string) and open strings ringing.
const STD = '40.45.50.55.59.64';
// by root, C first: majors, then minors (x = muted, low string first)
const STDSHAPES = [
  ['x32010', 'x46664', 'xx0232', 'x68886', '022100', '133211', '244322', '320003', '466544', 'x02220', 'x13331', 'x24442'],
  ['x35543', 'x46654', 'xx0231', 'x68876', '022000', '133111', '244222', '355333', '466444', 'x02210', 'x13321', 'x24432'],
];
// Standard tuning's other chords as taught: the open shapes where the key has one (root pc → shape), else the E-form
// or A-form barre (offsets from the root's fret, low string first, null muted), whichever sits lower on the neck.
const OPENS = {
  d: { 0:'x32310', 2:'xx0212', 4:'020100', 7:'320001', 9:'x02020', 11:'x21202' },
  n: { 2:'xx0211', 4:'020000', 9:'x02010' },
  j: { 0:'x32000', 2:'xx0222', 4:'021100', 5:'xx3210', 7:'320002', 9:'x02120' },
  x: { 0:'x32210', 2:'xx0202', 4:'022120', 7:'320000', 9:'x02222' },
  s: { 2:'xx0233', 4:'022200', 9:'x02230' }, w: { 2:'xx0230', 9:'x02200' },
};
const _ = null, FORMS = {
  o: [[0,1,2,0,_,_], [_,0,1,2,1,_]],          s: [[0,2,2,2,0,0], [_,0,2,2,3,0]],   w: [_, [_,0,2,2,0,0]],
  d: [[0,2,0,1,0,0], [_,0,2,0,2,0]],        j: [[0,_,1,1,0,_], [_,0,2,1,2,0]],   n: [[0,2,0,0,0,0], [_,0,2,0,1,0]],
  h: [[0,_,0,0,-1,_], [_,0,1,0,1,_]],       v: [[0,_,-1,0,-1,_], [_,0,1,-1,1,_]], x: [[0,_,-1,1,0,_], [_,0,2,2,2,2]],
  k: [[0,_,0,1,0,2], [_,0,-1,0,0,0]],         l: [_, [_,0,-1,1,0,_]],              p: [[0,_,0,0,0,2], [_,0,-2,0,0,_]],
};
// a banjo's first three, as its teachers show them (the banjo lab's, js/banjo.js): the open D7 has no 3rd in it
const BANJO = '50.55.59.62', BSHAPES = { '7/':'0000', '0/':'2012', '2/d':'0210' };
function taught(root, q){                                            // root: relative to the capo
  if(q === '' || q === 'm') return STDSHAPES[q === 'm' ? 1 : 0][root];
  if(OPENS[q] && OPENS[q][root]) return OPENS[q][root];
  let best = null;
  (FORMS[q] || []).forEach((f, k) => {
    if(!f) return; let r = (root - (k ? 9 : 4) + 12) % 12; if(f.some(o => o !== null && r + o < 0)) r += 12;
    if(!best || r < best.r) best = { r, s: f.map(o => o === null ? 'x' : (r + o).toString(36)).join('') };
  });
  return best ? best.s : '';
}
const cache = new Map();
export function shapes(base, root, q, power = false, cp = 0){
  q = qualOf(q);
  // with a capo the capo is the nut: shapes on the strings cp frets up, frets counted from it
  const key = `${base.join('.')}/${root}/${q}/${power}/${cp}`; if(cache.has(key)) return cache.get(key);
  const bj = isBanjo(base); if(bj) base = base.slice(1);              // (the short string is put back at the end, open)
  const tun = base.map(t => t + cp);
  const reentrant = bj || tun.some((t, i) => i && t < tun[i - 1]);    // (a banjo's shapes start on any note of the chord, as a ukulele's do)
  const n = tun.length, pcs = chordPcs(root, q), iv = chordOf(q)[2], fifth = power ? (root + 7) % 12 : pcs[2];
  // what the shape must hold besides the root: the 3rd (or sus), a 7th or 6th, a 9th; the 5th when altered or in a triad
  const need = power ? [fifth] : [pcs[1], ...pcs.slice(3), ...(iv[2] !== 7 || (iv.length === 3 && (n >= 5 || bj)) ? [fifth] : [])];
  // a power chord: the root and the 5th only, on as few as two strings (the top ones muted)
  const ok = pc => pc === root || pc === fifth || (!power && pcs.includes(pc));
  const minSound = power ? Math.min(n, 2) : n <= 4 ? (Math.min(...tun) < 36 ? 3 : 4) : n - 2, seen = new Set(), all = [];
  for(let p = 1; p <= 12; p++){
    const opts = tun.map(t => { const o = [-1]; for(let f = 0; f <= p + 3; f++) if((f === 0 || f >= p) && ok((t + f) % 12)) o.push(f); return o; });
    const fr = new Array(n);
    const rec = i => {
      if(i === n){ judge(fr); return; }
      for(const f of opts[i]){ fr[i] = f; rec(i + 1); }
    };
    const judge = fr => {
      const k = fr.join(','); if(seen.has(k)) return;
      // mutes only at the edges: a run from the low end and/or a run from the high end
      let a = 0; while(a < n && fr[a] < 0) a++;
      let b = n - 1; while(b >= 0 && fr[b] < 0) b--;
      if(b - a + 1 < minSound) return;
      for(let i = a; i <= b; i++) if(fr[i] < 0) return;
      let lowM = 999, lowPc = -1; const got = new Set(), fretted = [];
      for(let i = a; i <= b; i++){ const m = tun[i] + fr[i], pc = m % 12; if(m < lowM){ lowM = m; lowPc = pc; }
        got.add(pc); if(fr[i] > 0) fretted.push(i); }
      if(!got.has(root) || need.some(pc => !got.has(pc))) return;
      const inv = lowPc === root ? 0 : reentrant ? 1.5 : 8;          // the root in the bass (re-entrant strings, like a ukulele's, rarely can)
      let fingers = fretted.length, barre = 0;
      if(fretted.length){
        const lo = Math.min(...fretted.map(i => fr[i])), hi = Math.max(...fretted.map(i => fr[i]));
        if(hi - lo > 3) return;
        // a barre: one finger across the lowest fret's strings, where no string under it is open
        const at = fretted.filter(i => fr[i] === lo), f0 = at[0];
        let can = at.length > 1; for(let i = f0; i <= at[at.length - 1]; i++) if(fr[i] < lo) can = false;
        if(can && fretted.length - at.length + 1 < fingers){ fingers = fretted.length - at.length + 1; barre = lo; }
        if(fingers > 4) return;
        const opens = fr.filter(f => f === 0).length, low = a, high = n - 1 - b;
        // what a teacher wouldn't show: a stretch across four frets, and an open string ringing beside a finger up at the 4th fret or above
        let odd = hi - lo === 3 ? 3 : 0;
        for(let i = a; i <= b; i++) if(fr[i] === 0 && Math.max(i > a ? fr[i - 1] : 0, i < b ? fr[i + 1] : 0) >= 4) odd += 2;
        const cost = lo * 1.1 + fingers + (hi - lo) ** 2 * .35 + low * 1.4 + high * (power ? .3 : 3) + (barre ? 1 : 0) - opens * .3 + odd + inv - (power ? Math.min(b - a + 1, 4) * 1.2 - Math.max(0, b - a - 3) * .6 : 0);   // a power chord: up to four strings ringing beats fewer
        seen.add(k); all.push({ fr: fr.slice(), cost, lo, hi, barre });
      } else {
        seen.add(k); all.push({ fr: fr.slice(), cost: a * 1.4 + (n - 1 - b) * (power ? .5 : 3) - n * .3 + inv, lo: 0, hi: 0, barre: 0 });
      }
    };
    rec(0);
  }
  all.sort((x, y) => x.cost - y.cost);
  // standard tuning: the shape every teacher teaches comes first (open where the key has one, else the E- or A-form barre)
  const from = (root - cp + 12) % 12, conv = power ? '' : bj ? base.join('.') === BANJO && BSHAPES[`${from}/${q}`] : base.join('.') === STD && taught(from, q);
  if(conv){ const fr = conv.split('').map(c => c === 'x' ? -1 : parseInt(c, 36)), i = all.findIndex(x => x.fr.join() === fr.join());
    const it = i >= 0 ? all.splice(i, 1)[0] : (() => { const f = fr.filter(v => v > 0), lo = f.length ? Math.min(...f) : 0;
      const at = fr.map((v, j) => v === lo ? j : -1).filter(j => j >= 0);
      const barre = at.length > 1 && fr.slice(at[0], at[at.length - 1] + 1).every(v => v >= lo) ? lo : 0;
      return { fr, cost: 0, lo, hi: f.length ? Math.max(...f) : 0, barre }; })();
    all.unshift(it); }
  const top = all.slice(0, 6); if(bj) for(const x of top) x.fr = [0, ...x.fr];
  cache.set(key, top); return top;
}

// ---- what the view shows in bar `bar` (R: a routine's walk) ----
const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));
export function chordIn(bar, R){
  const d = droneAt(bar, S, R), q = progChord(bar, S), root = ((midiOf(FREQ[d.key] * d.rate) % 12) + 12) % 12;
  return { id: `${root}/${q}`, root, q, minor: minorThird(q) };
}
// the chord as the hand holds it: its shape's own name under a capo (D♭ with a capo on 1 is a C shape)
const shapeOf = (root, q, power, cp) => cp ? pcName((root - cp + 12) % 12) + (power ? '5' : chordOf(q)[1]) : '';
// each sounding note's degree: kind (r 3 5 7 9) for its look, lab (1 ♭3 5 ♭7 9 …) for the dot
export function degOf(root, q, pc, power = false){
  if(power) return pc === root ? { kind:'r', lab:'1' } : { kind:'5', lab:'5' };
  const i = chordPcs(root, q).indexOf(pc); return i < 0 ? { kind:'x', lab:'' } : chordDegs(q)[i];
}
function holding(root, q, power, cp, K){
  const sh = shapes(ST, root, q, power, cp)[0] || null, rn = spell(60 + root, K).name;
  const notes = sh ? sh.fr.map((f, i) => { if(f < 0) return null; const m = ST[i] + cp + f, d = degOf(root, q, m % 12, power);
    return { name: (power ? spell(m, K) : spellChord(m, K, root, rn, q)).name, deg: d.kind, lab: d.lab }; }) : [];
  return { sh, notes, shape: shapeOf(root, q, power, cp) };
}
function box(bar, R, C, K, power, cp){
  const I = staffInfo(bar, R);
  // a power chord is named by its root and 5 (F5): it has no 3rd, so Fm and F are the same shape
  const nm = I.cur ? I.cur.name : pcName(C.root) + chordOf(C.q)[1], name = power ? (I.cur ? I.cur.root : pcName(C.root)) + '5' : nm, num = I.cur ? I.cur.num : '';
  return { name, num, minor: C.minor, ...holding(C.root, C.q, power, cp, K) };
}
// Auto: the capo (0–7) whose best shapes cost least over the chords given, a little more for a capo at all and for each fret up, so the
// capo goes on only where it really helps (D♭ in standard: capo 1 and C shapes)
const autoMemo = new Map();
function autoCapo(chords, power){
  const key = `${ST.join('.')}/${power}/${chords.map(c => c.id).join(',')}`; if(autoMemo.has(key)) return autoMemo.get(key);
  let best = 0, bestCost = Infinity;
  for(let cp = 0; cp <= 7; cp++){
    let cost = cp ? 2 + cp * 2 : 0;
    for(const c of chords){ const sh = shapes(ST, c.root, c.q, power, cp)[0]; cost += sh ? sh.cost : 99; }
    if(cost < bestCost - 1e-9){ bestCost = cost; best = cp; }
  }
  if(autoMemo.size > 200) autoMemo.clear();
  autoMemo.set(key, best); return best;
}
// Worked out once per bar (viewer.js caches it), never per frame.
export function fretInfo(bar, R = null, power = false){
  const I = staffInfo(bar, R), on = S.wash === 'on', ladder = progCode(S) === 'ld', moving = on && !ladder;
  const home = CHROMA.indexOf(S.key);
  // the chords this progression plays (one round), for Auto
  let chords = [{ id: `${home}/`, root: home, q: '', minor: false }];
  if(moving){ const seen = new Map(); for(let b = 0; b < 48; b++){ const c = chordIn(b, R); if(!seen.has(c.id)) seen.set(c.id, c); } chords = [...seen.values()]; }
  const cp = CAPO === 'a' ? autoCapo(chords, power) : CAPO;
  const out = { power, capo: cp, auto: CAPO === 'a', tune: stringsText(ST) + (cp ? ` · capo ${cp}` : CAPO === 'a' ? ' · no capo' : '') + (CAPO === 'a' ? ' (auto)' : ''), keyLine: I.keyLine, count: bar < 0, on, ladder, cur: null, next: null, inBars: 0 };
  if(!moving){                                                        // no chords moving: the key's own chord, as a reference
    out.cur = { name: spell(60 + home, I.K).name + (power ? '5' : ''), num: 'I', minor: false, ...holding(home, '', power, cp, I.K) };
    return out;
  }
  const C = chordIn(bar, R);
  out.cur = box(bar, R, C, I.K, power, cp);
  for(let b = Math.max(bar, 0) + 1; b <= Math.max(bar, 0) + 64; b++){
    const N = chordIn(b, R);
    if(power ? N.root !== C.root : N.id !== C.id){ out.next = box(b, R, N, staffInfo(b, R).K, power, cp); out.inBars = b - bar; break; }
  }
  return out;
}

// ---- drawing ----
const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
// one chord box: x, y top-left of the grid, cw the width between the outer strings, alpha for the waiting chord
function drawBox(g, B, x, y, cw, rows, P, a, labels){
  const n = ST.length, sw = cw / (n - 1), rh = Math.min(sw * 1.25, rows.h / rows.n), gh = rh * rows.n, sh = B.sh;
  const ink = P.strong || P.text, line = P.muted || P.text, r = Math.max(3, Math.min(sw * .36, rh * .36));
  const lo = sh ? sh.lo : 0, hi = sh ? sh.hi : 0, base = hi <= rows.n ? 1 : lo;
  // a banjo's short string stands beside the neck, from its peg at the 5th fret (or the box's last row) down
  const bj = isBanjo(ST), x0 = bj ? x + sw : x, y5 = y + Math.max(0, Math.min(rows.n - .45, 5.8 - base)) * rh;
  g.globalAlpha = .55 * a; g.strokeStyle = line; g.lineWidth = 1;
  g.beginPath();
  for(let f = 0; f <= rows.n; f++){ g.moveTo(x0, y + f * rh); g.lineTo(x + cw, y + f * rh); }
  for(let i = 0; i < n; i++){ g.moveTo(x + i * sw, bj && !i ? y5 : y); g.lineTo(x + i * sw, y + gh); }
  g.stroke();
  g.globalAlpha = a; g.fillStyle = ink;
  if(base === 1) g.fillRect(x0 - 1, y - Math.max(3, rh * .09), x + cw - x0 + 2, Math.max(3, rh * .09));
  else { g.font = font(500, Math.max(10, r * 1.1)); g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = P.muted; g.fillText(`${base}fr`, x - r * 1.25 - 4, y + rh / 2); }
  if(!sh){ g.font = font(500, Math.max(11, r)); g.textAlign = 'center'; g.fillStyle = P.muted; g.fillText('no shape in reach', x + cw / 2, y + gh / 2); return; }
  // a barre: one bar across the strings it holds
  if(sh.barre){
    const idx = sh.fr.map((f, i) => f === sh.barre ? i : -1).filter(i => i >= 0), i0 = idx[0], i1 = idx[idx.length - 1];
    const by = y + (sh.barre - base + .5) * rh;
    g.globalAlpha = .35 * a; g.strokeStyle = P.primary; g.lineWidth = r * 1.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + i0 * sw, by); g.lineTo(x + i1 * sw, by); g.stroke(); g.lineCap = 'butt';
  }
  for(let i = 0; i < n; i++){
    const f = sh.fr[i], cx = x + i * sw, nt = B.notes[i];
    g.globalAlpha = a;
    if(f < 0){ g.strokeStyle = P.muted; g.lineWidth = Math.max(1.5, r * .18); const s = r * .5, yy = y - r * 1.25;
      g.beginPath(); g.moveTo(cx - s, yy - s); g.lineTo(cx + s, yy + s); g.moveTo(cx + s, yy - s); g.lineTo(cx - s, yy + s); g.stroke(); continue; }
    const cy = bj && !i ? y5 : f === 0 ? y - r * 1.25 : y + (f - base + .5) * rh, rr = f === 0 ? r * .62 : r;
    g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2);
    // root: filled in the accent; third: filled in ink; fifth: a ring
    // root: filled in the accent; 3rd and 7th: filled in ink; 5th and 9th: a ring
    const ring = nt.deg === '5' || nt.deg === '9';
    if(nt.deg === 'x'){ g.fillStyle = P.bg; g.fill(); g.strokeStyle = P.muted; g.lineWidth = Math.max(1.5, r * .22); g.stroke(); }   // a banjo's short string over a chord it isn't in
    else if(ring){ g.fillStyle = P.bg; g.fill(); g.strokeStyle = P.primary; g.lineWidth = Math.max(1.5, r * .22); g.stroke(); }
    else { g.fillStyle = nt.deg === 'r' ? P.primary : ink; g.fill(); }
    if(f > 0 && r >= 7){                                              // the degree in the dot: 1, ♭3, 5, ♭7, 9 …
      g.fillStyle = ring ? P.primary : P.bg; g.font = font(700, r * (nt.lab.length > 2 ? .68 : nt.lab.length > 1 ? .85 : 1.05)); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(nt.lab, cx, cy + r * .06);
    }
    if(labels){
      g.fillStyle = nt.deg === 'r' ? P.primary : nt.deg === '3' || nt.deg === '7' ? ink : P.muted;
      g.font = font(600, rows.lf); g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillText(nt.name, cx, y + gh + rows.lf * .4);
    }
  }
}
const NOFRET = { tune:'', keyLine:'', count:false, on:false, ladder:false, cur:null, next:null, inBars:0 };
// One chord in a region (x, y, w, h): an optional caption over it, the box, the notes under the strings, the name and
// its numeral. k scales the words (the waiting chord's are smaller).
function chordIn_(g, R, B, P, a, fs, small, cap, num, k){
  const n = ST.length, ink = P.strong || P.text;
  const capH = cap && !small ? fs * 1.4 : 0, nameH = small ? 0 : fs * (1.9 * k + 1.3);
  const gw = R.w * .86, gh = R.h - capH - nameH - (small ? 0 : fs * .3);
  // the box is 5 string gaps tall (4 frets of 1.25), with .8 of one over the nut for open and muted strings and room
  // under it for the notes' names
  let sw = Math.min(gw / (n - 1 + .9), gh / (5.8 + (small ? 0 : .55)));
  const lf = Math.max(9, Math.min(15, sw * .42)), top = sw * .8, labH2 = small ? 0 : lf * 1.6;
  sw = Math.min(sw, (gh - labH2) / 5.8);
  const cw = sw * (n - 1), bh = sw * 1.25 * 4;
  const used = capH + top + bh + labH2 + nameH, y0 = R.y + (R.h - used) / 2, x = R.x + (R.w - cw) / 2, y = y0 + capH + top;
  if(capH){ g.globalAlpha = .75; g.fillStyle = P.muted; g.font = font(500, fs * .85); g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(cap, R.x + R.w / 2, y0); }
  drawBox(g, B, x, y, cw, { n: 4, h: bh, lf }, P, a, !small);
  if(small) return;
  const yb = y + bh + labH2 + fs * .15, cx = R.x + R.w / 2;
  g.globalAlpha = Math.min(1, a + .1); g.fillStyle = ink; g.font = font(700, fs * 1.6 * k); g.textAlign = 'center'; g.textBaseline = 'top';
  g.fillText(B.name, cx, yb);
  g.globalAlpha = .85 * Math.min(1, a + .2); g.fillStyle = P.muted; g.font = font(500, fs * .9 * Math.max(.85, k));
  g.fillText(num, cx, yb + fs * 1.85 * k);
}
export function drawFrets(g, W, H, I = NOFRET, P){
  I = I || NOFRET; if(!I.cur) return;
  const small = H < 150, fs = small ? 8 : Math.max(12, Math.min(20, H * .036, W * .045));
  const head = small ? 0 : fs * 3, foot = small || (I.on && !I.ladder) ? 0 : fs * 1.6;
  const C = { x: 6, y: head, w: W - 12, h: H - head - foot - (small ? 0 : fs * .5) };
  const two = !!I.next, tall = H > W * 1.2, soon = I.inBars === 1;
  let Rc = C, Rn = null;
  if(two && tall){ Rc = { ...C, h: C.h * .6 }; Rn = { ...C, y: C.y + C.h * .6, h: C.h * .4 }; }
  else if(two){ Rc = { ...C, w: C.w * .6 }; Rn = { ...C, x: C.x + C.w * .6, w: C.w * .4 }; }
  const numOf = B => [B.num, B.shape && `${B.shape} shape`].filter(Boolean).join(' · ');
  chordIn_(g, Rc, I.cur, P, I.count ? .55 : 1, fs, small, '', I.count ? 'Count in' : numOf(I.cur), 1);
  if(Rn) chordIn_(g, Rn, I.next, P, soon ? .75 : .4, fs, small, soon ? 'next' : `in ${I.inBars} bars`, numOf(I.next), .75);
  if(small){ g.globalAlpha = 1; return; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = .8; g.fillStyle = P.muted; g.font = font(500, fs * .85);
  g.fillText(I.tune, W / 2, fs * .9, W - 16);
  g.fillText(I.keyLine, W / 2, fs * 2.1, W - 16);
  if(!I.on || I.ladder){
    g.globalAlpha = .75; g.font = font(500, fs * .75); g.textBaseline = 'bottom';
    g.fillText(I.ladder ? 'A ladder plays single notes; this is the key’s own chord.' : 'Drone off: the key’s own chord.', W / 2, H - fs * .4, W - 16);
  }
  g.globalAlpha = 1;
}
