// The Output tab's MIDI picture (2026-12-21, David: "We should probably have a read only MIDI widget that displays the
// midi and drum beats!"). Its three neighbours (scope.js, meters.js) measure the sound; this one draws the notes behind
// it. Read only: it changes no sound and no settings.
//
// The notes come from the functions the scheduler itself plays from, so the picture can't drift from what's heard:
// the drone as it sounds (the Synth's voicing, or the Wash's root), bass.js's and arp.js's barNotes, the machine beat's
// hits (a lane the machine has no sound for is left out) and the click's cells, in the timeline's own bars. A muted
// layer isn't drawn. (The MIDI file differs in one way: its chords are voiced for a pianist, not as the drone sounds.)
// A drum loop is a recording: it has no notes to show.
//
// A page is 2, 4 or 8 bars and holds still, as the waveform's does (so it suits Reduce Motion): what has played is
// solid, what is coming is faint. Bars already played stay as they were played: a change of key, line or beat shows
// from where it is heard (the next bar line; the drone and a mute at once).
import { S, droneAt, progChord, progOffs, progEvery, progCode, chordOf, synthVoicing, washWanted, FREQ, tuning } from './state.js';
import { restIn, setupOf, makeTimeline } from './timeline.js';
import { beatOf, kitOf, LANES } from './machine.js';
import { lineFor, barNotes, PC } from './bass.js';
import { arpFor, barNotes as arpNotes } from './arp.js';
import { chordNow, noteNamer } from './staff.js';

export const ROLL_BARS = [2, 4, 8];
export const LAYERS = [['drone', 'Drone'], ['bass', 'Bass'], ['arp', 'Arp'], ['beat', 'Beat']];
// the drum rows, top to bottom as a drum chart has them: cymbals over the drums, the kick last
const ROWS = [['perc1', 'Shaker'], ['perc2', 'Cowbell'], ['cym', 'Ride'], ['ohh', 'Open hat'], ['chh', 'Hat'], ['tom1', 'Tom'], ['rim', 'Rim'], ['clap', 'Clap'], ['snare', 'Snare'], ['kick', 'Kick'], ['click', 'Click']];

const VOL = { drone:'wvol', bass:'bvol', arp:'avol', beat:'dvol', click:'cvol' };
const audible = l => +S[VOL[l]] > 0 && (l !== 'drone' || washWanted());
const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));

// Bar b as it's scheduled, whatever the levels: [{ l: layer, at, len (fractions of the bar), m (midi) | lane, lv }]. The
// bass and the arp also say where the note sits in its bar's chord: semi (half steps over the root), iv (the chord's
// tones), ch (the bass line's own step, lines.js).
export function notesIn(b, tl, R = null){
  const out = [], s = tl.setup, M = tl.meter, B = s.beat ? beatOf(s.beat) : null, sw = B ? B.swing : 50;
  const d = droneAt(b, S, R), q = progChord(b, S), id = d.key + '/' + d.rate.toFixed(4) + '/' + q;
  const ms = S.dsrc === 'synth' ? synthVoicing(b, S, R).map(v => midiOf(v.hz / tuning())) : [midiOf(FREQ[d.key] * d.rate)];
  for(const m of new Set(ms)) out.push({ l:'drone', at:0, len:1, m, lv:1, id });
  if(restIn(s.drop, b)) return out;                                   // a drop-out bar: the drone holds, the rest is silent
  const chord = x => ({ pc: PC[droneAt(x, S, R).note], iv: chordOf(progChord(x, S))[2] });
  const L = lineFor(S), A = arpFor(S, M), c = chord(b);
  if(L) for(const n of barNotes(L, b, c, chord(b + 1), M, sw)) out.push({ l:'bass', at:n.at, len:n.len, m:n.m, lv:n.lv, ch:n.ch, semi:(n.m - c.pc + 120) % 12, iv:c.iv });
  if(A) for(const n of arpNotes(A, c, M, sw)) out.push({ l:'arp', at:n.at, len:n.len, m:n.m, lv:n.lv, ch: n.semi && n.semi % 12 === 0 ? 'O' : '', semi:n.semi % 12, iv:c.iv });
  if(B){ const pads = kitOf(s.kit).pads; for(const [i, lane, lv] of B.hits) if(pads[lane]) out.push({ l:'beat', lane, at:(i + (i % 2 ? (sw - 50) / 50 : 0)) / 16, len:0, lv }); }
  s.cells.forEach((v, i) => { if(v) out.push({ l:'click', lane:'click', at:i / s.cells.length, len:0, lv: v === 3 ? 1 : v === 2 ? .7 : .3 }); });
  return out;
}

// only: the layers to keep, sounding or not (lines.js: a muted bass is still there to read and play); without it, every
// layer you can hear.
export function createRoll(only = null){
  const heard = l => only ? only.includes(l) : audible(l);
  const kept = new Map();                                             // bar → { raw (as scheduled), shown (as heard) }
  let t0 = null, sig = '', tl0 = null, ver = 0, idle = null, idleKey = '', range = null;
  const st = { live:false, page:0, bars:4, bar:0, frac:0, ver:0, notes:[], rows:[], chords:[], lo:48, hi:72, loop:false, summary:{} };
  const mark = R => [S.key, S.prog, S.pbars, S.pcust, S.lscale, S.lspan, S.acc, S.a4, S.dsrc, S.snotes, S.soct, S.stemp, S.wash, S.bass, S.arp, S.arate, S.aoct,
    ...Object.keys(VOL).map(heard), R ? [R.from, R.to, R.every] : ''].join('/');
  function bar(b, tl, R){
    let k = kept.get(b);
    if(!k){ const raw = notesIn(b, tl, R); kept.set(b, k = { raw, shown: raw.filter(n => heard(n.l)) }); }
    return k;
  }
  // A setting changed while bar `b` was at `f`: what sounded before stays; the drone moves and a mute falls silent there
  // and then; everything else already on the clock plays to the bar line.
  function splice(b, f, tl, R){
    for(const x of kept.keys()) if(x > b) kept.delete(x);
    const k = kept.get(b); if(!k) return;
    const drone = notesIn(b, tl, R).filter(n => n.l === 'drone');
    k.raw = [...k.raw.filter(n => n.l !== 'drone'), ...drone];
    const before = k.shown.filter(n => n.at < f).map(n => ({ ...n, len: n.l === 'drone' || !heard(n.l) ? Math.min(n.len, f - n.at) : n.len }));
    const after = k.raw.filter(n => heard(n.l)).flatMap(n => n.l === 'drone' ? [{ ...n, at:f, len:1 - f }] : n.at >= f ? [n] : []);
    k.shown = [...before, ...after];
  }
  // w = clock.tl.at(heard position) while playing (session = clock.t0), or null: the settings' first page.
  // Returns true when the page itself changed (not just the playhead).
  function read(w, session, tl, R, bars){
    const live = !!w && w.bar >= 0;
    if(!w){
      const k = [S.sound, S.bpm, S.beat, S.kit, S.meter, S.group, S.click, S.csub, S.cells, S.drop].join('/');
      if(!idle || k !== idleKey){ idle = makeTimeline(setupOf({ ...S, routine:null })); idleKey = k; }
      tl = idle; R = null; session = null;
    }
    const m = mark(R), b = live ? w.bar : 0, page = Math.floor(b / bars), started = session !== t0;
    const changed = m !== sig || tl !== tl0;
    if(started || (changed && !live)) kept.clear();
    else if(changed) splice(b, w.frac, tl, R);
    st.live = !!w; st.bar = b; st.frac = live ? w.frac : 0;
    if(!started && !changed && page === st.page && bars === st.bars && ver) return false;
    if(started || changed) range = null;
    t0 = session; sig = m; tl0 = tl; st.page = page; st.bars = bars; st.ver = ++ver;
    const from = page * bars, notes = [], chords = []; let prev = '';
    for(const x of kept.keys()) if(x < from) kept.delete(x);
    for(let i = 0; i < bars; i++){
      for(const n of bar(from + i, tl, R).shown) notes.push({ ...n, at: i + n.at });
      const c = chordNow(from + i, R).name; if(c !== prev) chords.push({ at:i, text:prev = c });
    }
    // a drone note held over a bar line is one note, until the chord moves
    const open = new Map(); st.notes = [];
    for(const n of notes){
      if(n.l === 'drone'){ const o = open.get(n.m); if(o && o.id === n.id && Math.abs(o.at + o.len - n.at) < 1e-6){ o.len += n.len; continue; } open.set(n.m, n); }
      if(n.len > 0 || n.lane) st.notes.push(n);
    }
    st.chords = chords; st.loop = tl.setup.sound === 'drums';
    st.rows = ROWS.filter(([id]) => st.notes.some(n => n.lane === id));
    // the pitches of the whole round (so a page turn doesn't move the scale), widened if this page goes past them
    if(!range){
      range = [Infinity, -Infinity]; const round = progCode(S) === 'off' ? 2 : progOffs(S).length * progEvery(S);
      for(let x = 0; x < Math.min(64, Math.max(2, round)); x++) for(const n of notesIn(x, tl, R)) if(n.m != null && heard(n.l)) range = [Math.min(range[0], n.m), Math.max(range[1], n.m)];
    }
    for(const n of st.notes) if(n.m != null) range = [Math.min(range[0], n.m), Math.max(range[1], n.m)];
    st.range = range[1] < range[0] ? null : range;                      // the pitches themselves (st.lo and st.hi leave room round them)
    let [lo, hi] = st.range || [48, 72]; const pad = Math.max(1, Math.ceil((24 - (hi - lo)) / 2)); st.lo = lo - pad; st.hi = hi + pad;
    return true;
  }
  // What each layer plays in the bar sounding, in words: the pitches low to high, or the beat and its machine.
  function words(R){
    const k = kept.get(st.bar), name = noteNamer(st.bar, R), out = {};
    for(const [l] of LAYERS){
      if(l === 'beat'){ const s = tl0 && tl0.setup, B = s && s.beat && beatOf(s.beat); out.beat = !heard('beat') ? 'off' : B ? `${B.name} · ${kitOf(s.kit).name}` : st.loop ? 'a recorded loop, no notes' : 'off'; continue; }
      const on = heard(l) && (l === 'drone' || (l === 'bass' ? lineFor(S) : S.arp !== 'off' && S.arp));
      const ms = k ? [...new Set(k.shown.filter(n => n.l === l).map(n => n.m))].sort((a, b) => a - b) : [];
      out[l] = !on && !ms.length ? 'off' : ms.length ? ms.map(name).join(' ') : 'rests';
    }
    return out;
  }
  return { read, words, state: () => st };
}

// ---- drawing ----
let pal = null, palKey = '';
export function palette(){
  const k = (document.documentElement.dataset.theme || '') + matchMedia('(prefers-color-scheme: dark)').matches;
  if(pal && palKey === k) return pal;
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  palKey = k;
  return pal = { drone:v('--ch-drone'), bass:v('--ch-bass'), arp:v('--ch-arp'), beat:v('--ch-beat'), click:v('--ch-click'), noise:v('--ch-noise'), on:v('--on-primary'), line:v('--border-color'), text:v('--text-muted'), ink:v('--text'), raised:v('--bg-raised'), bg:v('--bg') };
}
const BLACK = new Set([1, 3, 6, 8, 10]), FONT = '500 11px Inter, system-ui, sans-serif';
const GUTTER = 54, TOP = 16, ROW = 14;

// The page as two still pictures (as played, and as coming), kept until the page changes: a frame only copies them.
function still(st, W, H, dpr, P, small){
  const x0 = small ? 0 : GUTTER, top = small ? 1 : TOP, w = W - x0, bw = w / st.bars;
  const rowH = small ? Math.min(4, H * .4 / Math.max(1, st.rows.length)) : ROW, dh = st.rows.length * rowH + (st.rows.length && !small ? 6 : 0), rh = H - top - dh - 2;
  const nh = rh / (st.hi - st.lo + 1), y = m => top + (st.hi - m) * nh;
  const make = notesAlpha => {
    const o = document.createElement('canvas'); o.width = W * dpr; o.height = H * dpr;
    const g = o.getContext('2d'); g.scale(dpr, dpr); g.font = FONT; g.textBaseline = 'middle';
    if(!small){
      g.fillStyle = P.raised; for(let m = st.lo; m <= st.hi; m++) if(BLACK.has(m % 12)) g.fillRect(x0, y(m), w, nh);
      g.strokeStyle = P.line; g.lineWidth = 1; g.fillStyle = P.text; g.textAlign = 'right';
      for(let m = st.lo; m <= st.hi; m++) if(m % 12 === 0){ const yy = Math.round(y(m) + nh) + .5; g.beginPath(); g.moveTo(x0, yy); g.lineTo(W, yy); g.stroke(); g.fillText('C' + (m / 12 - 1), x0 - 6, Math.min(top + rh - 6, Math.max(top + 6, y(m) + nh / 2))); }
      st.rows.forEach(([, name], i) => g.fillText(name, x0 - 6, H - 2 - (st.rows.length - i - .5) * rowH, x0 - 8));
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; let right = -1;
      for(const c of st.chords){ const x = x0 + c.at * bw + 3; if(x < right) continue; g.fillText(c.text, x, 11); right = x + g.measureText(c.text).width + 6; }
      if(st.rows.length){ const yy = Math.round(top + rh + 3) + .5; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
    }
    g.strokeStyle = P.line; g.beginPath(); for(let b = small ? 1 : 0; b < st.bars; b++){ const x = Math.round(x0 + b * bw) + .5; g.moveTo(x, top); g.lineTo(x, H); } g.stroke();
    g.globalAlpha = notesAlpha;
    for(const n of st.notes){
      const x = x0 + n.at * bw; g.fillStyle = P[n.l];
      if(n.lane){ // a hit: as tall as it is loud, on its row
        const i = st.rows.findIndex(r => r[0] === n.lane), h = Math.max(1.5, (rowH - (small ? 1 : 3)) * (n.lv >= 1 ? 1 : n.lv >= .7 ? .7 : .35)), base = H - 2 - (st.rows.length - i - 1) * rowH - (small ? 0 : 1);
        g.fillRect(x, base - h, small ? 1.5 : Math.max(2, Math.min(5, bw / 16 - 1.5)), h);
      } else {
        const len = Math.min(n.len, st.bars - n.at) * bw, h = Math.max(small ? 1.5 : 3, Math.min(9, nh - .5)), ww = Math.max(1.5, len - 1);
        // over a held drone note (nearly the arp's colour): a hairline of the ground round it
        if(n.l !== 'drone'){ g.globalAlpha = 1; g.fillStyle = P.bg; g.fillRect(x - 1, y(n.m) + (nh - h) / 2 - 1, ww + 2, h + 2); g.fillStyle = P[n.l]; g.globalAlpha = notesAlpha; }
        g.beginPath(); const yy = y(n.m) + (nh - h) / 2; if(g.roundRect) g.roundRect(x, yy, ww, h, Math.min(2, h / 2, ww / 2)); else g.rect(x, yy, ww, h); g.fill();
      }
    }
    g.globalAlpha = 1;
    return o;
  };
  return { x0, w, top, played:make(1), coming: make(.35) };
}

export function drawRoll(cv, roll, { small = false } = {}){
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(cv.clientWidth || r.width), H = Math.round(cv.clientHeight || r.height);
  if(!W || !H) return;
  const st = roll.state(), P = palette(), key = [st.ver, W, H, dpr, palKey].join();
  let K = cv._roll;
  if(!K || K.key !== key){ K = cv._roll = { key, at:null, ...still(st, W, H, dpr, P, small) }; }
  const x = st.live ? Math.round(K.x0 + (st.bar - st.page * st.bars + st.frac) / st.bars * K.w) : -1;   // whole pixels: no repaint in between
  const was = K.at; if(was === x) return; K.at = x;
  const fresh = cv.width !== W * dpr || cv.height !== H * dpr; if(fresh){ cv.width = W * dpr; cv.height = H * dpr; }
  sweep(cv, K, x, was, fresh, { dpr, ink:P.ink, line: small ? 1 : 1.5 });
}
// The two still pictures K.played and K.coming either side of the playhead at x (css px; under 0: stopped, all of it as
// played), from where it was. Only the strip the playhead crossed is painted again; all of it on a new page or a jump.
export function sweep(cv, K, x, was, fresh, { dpr, ink, line:thick }){
  const g = cv.getContext('2d'), h = cv.height, end = cv.width; g.setTransform(1, 0, 0, 1, 0, 0);
  const copy = (from, a, b) => { if(b > a) g.drawImage(from, a, 0, b - a, h, a, 0, b - a, h); };
  if(x < 0){ g.clearRect(0, 0, end, h); copy(K.played, 0, end); return; }
  const cut = x * dpr, line = 2 * dpr, part = !fresh && was != null && was >= 0 && x > was && x - was < 40, a = part ? was * dpr : 0, b = part ? Math.min(end, cut + line) : end;
  g.clearRect(a, 0, b - a, h); copy(K.played, a, cut); copy(K.coming, cut, b);
  g.fillStyle = ink; g.fillRect(Math.min(end - line, cut), K.top * dpr, thick * dpr, h);
}
