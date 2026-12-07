// The Frets view (Setup ▸ View ▸ Frets, Groove): the drone's chord as a chord box for a fretted instrument in any
// tuning. Nothing is looked up in a chart: shapes() works each chord out from the strings (any number, 3–8, any
// tuning), so a guitar in D♭ A♭ D♭ G♭ A♭ D♭, a bass, a mandolin or a ukulele all get playable shapes. The chord
// sounding is lit; the next chord of the progression waits beside it (brighter in the bar before the move). Note names
// follow the key (staff.js spell) and the Note names setting.
// The strings are the phone's own, like the View: `backtrack-strings`, and `fs-40.45.50.55.59.64` in &d= when they
// aren't a guitar's standard tuning.
import { S, droneAt, progMinor, progCode, FREQ, CHROMA, pcName } from './state.js';
import { staffInfo, spell } from './staff.js';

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
};
const LETTER = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
// "Db Ab Db Gb Ab Db", "DADGAD", "E2 A2 D3 G3 B3 E4", "d# g# c# f#": a letter, a sharp or flat (#, ♯, b, ♭) and an
// optional octave. Without an octave the first string sits in octave 2 (C2–B2) and each next string is the next one up
// (1–12 half steps above the last), as on a guitar. 3–8 strings, else null.
export function parseStrings(txt){
  const out = [], re = /([A-Ga-g])\s*([#♯b♭]?)\s*(\d?)/g; let m, prev = null;
  const t = String(txt || '').replace(/[,·/|-]/g, ' ');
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
export const stringsText = mids => mids.map(m => pcName(m)).join(' ');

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
export const strings = () => ST;
export function setStrings(a){ ST = a.slice(); try{ localStorage.setItem('backtrack-strings', JSON.stringify(ST)); }catch(e){} cache.clear(); }
export const stringsToken = () => ST.join('.') === DEF.join('.') ? [] : [`fs-${ST.join('.')}`];
export const tuneOf = a => Object.keys(TUNES).find(k => TUNES[k][1].join('.') === a.join('.')) || '';

// ---- shapes ----
// Every playable way to hold a major or minor triad (root pc, minor) on these strings in the first 15 frets, best first.
// Playable: four fingers at most (a barre on the lowest fret counts as one where every string under it is fretted at or
// above it), a reach of four frets, muted strings only at the edges, only the chord's notes, root and third always,
// the fifth when there are five strings or more, and the root in the bass where it can be. Scored for a low position, few fingers, a
// small reach, few muted strings (a muted top string costs more than a muted bass string) and open strings ringing.
const STD = '40.45.50.55.59.64';
// by root, C first: majors, then minors (x = muted, low string first)
const STDSHAPES = [
  ['x32010', 'x46664', 'xx0232', 'x68886', '022100', '133211', '244322', '320003', '466544', 'x02220', 'x13331', 'x24442'],
  ['x35543', 'x46654', 'xx0231', 'x68876', '022000', '133111', '244222', '355333', '466444', 'x02210', 'x13321', 'x24432'],
];
const cache = new Map();
export function shapes(tun, root, minor, power = false){
  const key = `${tun.join('.')}/${root}/${minor}/${power}`; if(cache.has(key)) return cache.get(key);
  const reentrant = tun.some((t, i) => i && t < tun[i - 1]);
  const n = tun.length, third = (root + (minor ? 3 : 4)) % 12, fifth = (root + 7) % 12;
  // a power chord: the root and the 5th only, on as few as two strings (the top ones muted)
  const ok = pc => pc === root || pc === fifth || (!power && pc === third);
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
      let lowM = 999, lowPc = -1, has3 = false, has5 = false, hasR = false;
      const fretted = [];
      for(let i = a; i <= b; i++){ const m = tun[i] + fr[i], pc = m % 12; if(m < lowM){ lowM = m; lowPc = pc; }
        hasR ||= pc === root; has3 ||= pc === third; has5 ||= pc === fifth; if(fr[i] > 0) fretted.push(i); }
      if(!hasR || (power ? !has5 : !has3 || (n >= 5 && !has5))) return;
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
  const conv = !power && tun.join('.') === STD && STDSHAPES[minor ? 1 : 0][root];
  if(conv){ const fr = conv.split('').map(c => c === 'x' ? -1 : +c), i = all.findIndex(x => x.fr.join() === fr.join());
    const it = i >= 0 ? all.splice(i, 1)[0] : (() => { const f = fr.filter(v => v > 0), lo = f.length ? Math.min(...f) : 0;
      const at = fr.map((v, j) => v === lo ? j : -1).filter(j => j >= 0);
      const barre = at.length > 1 && fr.slice(at[0], at[at.length - 1] + 1).every(v => v >= lo) ? lo : 0;
      return { fr, cost: 0, lo, hi: f.length ? Math.max(...f) : 0, barre }; })();
    all.unshift(it); }
  const top = all.slice(0, 6); cache.set(key, top); return top;
}

// ---- what the view shows in bar `bar` (R: a routine's walk) ----
const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));
function chordIn(bar, R){
  const d = droneAt(bar, S, R), minor = !!progMinor(bar, S), root = ((midiOf(FREQ[d.key] * d.rate) % 12) + 12) % 12;
  return { id: `${root}/${minor}`, root, minor };
}
function box(bar, R, C, K, power){
  const I = staffInfo(bar, R), sh = shapes(ST, C.root, C.minor, power)[0] || null;
  // a power chord is named by its root and 5 (F5): it has no 3rd, so Fm and F are the same shape
  const nm = I.cur ? I.cur.name : pcName(C.root) + (C.minor ? 'm' : ''), name = power ? nm.replace(/m$/, '') + '5' : nm, num = I.cur ? I.cur.num : '';
  const third = (C.root + (C.minor ? 3 : 4)) % 12;
  const notes = sh ? sh.fr.map((f, i) => f < 0 ? null : { name: spell(ST[i] + f, K).name, deg: (ST[i] + f) % 12 === C.root ? 'r' : (ST[i] + f) % 12 === third ? '3' : '5' }) : [];
  return { name, num, sh, notes, minor: C.minor };
}
// Worked out once per bar (viewer.js caches it), never per frame.
export function fretInfo(bar, R = null, power = false){
  const I = staffInfo(bar, R), on = S.wash === 'on', ladder = progCode(S) === 'ld';
  const out = { power, tune: stringsText(ST), keyLine: I.keyLine, count: bar < 0, on, ladder, cur: null, next: null, inBars: 0 };
  if(!on || ladder){                                                  // no chords moving: the key's own chord, as a reference
    const home = CHROMA.indexOf(S.key);
    const sh = shapes(ST, home, false, power)[0] || null, third = (home + 4) % 12;
    out.cur = { name: spell(60 + home, I.K).name + (power ? '5' : ''), num: 'I', sh, notes: sh ? sh.fr.map((f, i) => f < 0 ? null : { name: spell(ST[i] + f, I.K).name, deg: (ST[i] + f) % 12 === home ? 'r' : (ST[i] + f) % 12 === third ? '3' : '5' }) : [] };
    return out;
  }
  const C = chordIn(bar, R);
  out.cur = box(bar, R, C, I.K, power);
  for(let b = Math.max(bar, 0) + 1; b <= Math.max(bar, 0) + 64; b++){
    const N = chordIn(b, R);
    if(power ? N.root !== C.root : N.id !== C.id){ out.next = box(b, R, N, staffInfo(b, R).K, power); out.inBars = b - bar; break; }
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
  g.globalAlpha = .55 * a; g.strokeStyle = line; g.lineWidth = 1;
  g.beginPath();
  for(let f = 0; f <= rows.n; f++){ g.moveTo(x, y + f * rh); g.lineTo(x + cw, y + f * rh); }
  for(let i = 0; i < n; i++){ g.moveTo(x + i * sw, y); g.lineTo(x + i * sw, y + gh); }
  g.stroke();
  g.globalAlpha = a; g.fillStyle = ink;
  if(base === 1) g.fillRect(x - 1, y - Math.max(3, rh * .09), cw + 2, Math.max(3, rh * .09));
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
    const cy = f === 0 ? y - r * 1.25 : y + (f - base + .5) * rh, rr = f === 0 ? r * .62 : r;
    g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2);
    // root: filled in the accent; third: filled in ink; fifth: a ring
    if(nt.deg === '5'){ g.fillStyle = P.bg; g.fill(); g.strokeStyle = P.primary; g.lineWidth = Math.max(1.5, r * .22); g.stroke(); }
    else { g.fillStyle = nt.deg === 'r' ? P.primary : ink; g.fill(); }
    if(f > 0 && r >= 7){                                              // the degree in the dot: 1, 3 (♭3 in a minor chord), 5
      g.fillStyle = nt.deg === '5' ? P.primary : P.bg; g.font = font(700, r * (B.minor && nt.deg === '3' ? .85 : 1.05)); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(nt.deg === 'r' ? '1' : nt.deg === '3' ? (B.minor ? '♭3' : '3') : '5', cx, cy + r * .06);
    }
    if(labels){
      g.fillStyle = nt.deg === 'r' ? P.primary : nt.deg === '3' ? ink : P.muted;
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
  chordIn_(g, Rc, I.cur, P, I.count ? .55 : 1, fs, small, '', I.count ? 'Count in' : I.cur.num, 1);
  if(Rn) chordIn_(g, Rn, I.next, P, soon ? .75 : .4, fs, small, soon ? 'next' : `in ${I.inBars} bars`, I.next.num, .75);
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
