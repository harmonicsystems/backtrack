// The Finger holes pictures (Setup ▸ View ▸ Chords ▸ Picture, Groove): which holes to cover on a wind instrument.
// Holes: the key — every note of the key the instrument plays, low to high, the chord sounding lit; Holes: chord — the
// chord sounding (root, 3rd, 5th) big, the next one waiting beside it, as Frets has it. Three instruments David owns:
// a Native American style flute in G (fingerings read from his own chart), a D tin whistle and a C (soprano) recorder,
// Baroque or German. The instrument is the phone's own, like the strings: `backtrack-wind`, `fw-…` in &d=.
// windInfo() runs once per bar (viewer.js caches it); drawWind() only draws.
import { S, CHROMA, progCode, LSCALES, modeShift, walkOff, ladderOff, droneAt, FREQ, chordPcs, chordDegs, chordSuffix } from './state.js';
import { staffInfo, spell, spellChord } from './staff.js';
import { chordIn } from './fret.js';

// Holes from the mouthpiece down: 1 covered, 0 open, h half covered. The recorder's first character is the thumb hole
// on the back (h = pinched, for its upper octave). own: the instrument's own scale (half steps above its key note):
// the flute's minor pentatonic, the whistle's and recorder's major scale; anything else is forked or half-holed.
// over: from this note up the whistle is blown harder (its second octave, same fingers).
const RB = ['11111111', '1111111h', '11111110', '111111h0', '11111100', '11111011', '11110110', '11110000', '111011h0', '11100000', '11011000', '11000000',
  '10100000', '01100000', '00100000', '00111110', 'h1111100', 'h1111010', 'h1110100', 'h1110000', 'h1101000', 'h1100000', 'h1100110', 'h1101100', 'h1001100'];
const german = RB.slice(); german[5] = '11111000'; german[6] = '11110111'; german[17] = 'h1111000';   // German: plain F (and its octave), forked F♯
export const WINDS = {
  naf: { name: 'Cedar flute in G', short: 'G flute', low: 67, own: [0, 3, 5, 7, 10], word: 'flute',
    // David's chart (six-hole Native flute, the G row); low G♯ and A both draw the bottom hole half covered
    holes: ['111111', '11111h', '11111h', '111110', '111101', '111100', '111h00', '111000', '110100', '110000', '101000', '100000', '001000', '000000', '000011', '000110', '001100'] },
  whistle: { name: 'Tin whistle in D', short: 'D whistle', low: 74, own: [0, 2, 4, 5, 7, 9, 11], word: 'whistle', over: 86,
    holes: ['111111', '11111h', '111110', '1111h0', '111100', '111000', '11h000', '110000', '1h0000', '100000', '011000', '000000',
      '111111', '11111h', '111110', '1111h0', '111100', '111000', '11h000', '110000', '1h0000', '100000'] },
  rec: { name: 'Recorder in C (Baroque)', short: 'Recorder', low: 72, own: [0, 2, 4, 5, 7, 9, 11], word: 'recorder', thumb: true, holes: RB },
  recg: { name: 'Recorder in C (German)', short: 'Recorder (German)', low: 72, own: [0, 2, 4, 5, 7, 9, 11], word: 'recorder', thumb: true, holes: german },
};
const KEYS = Object.keys(WINDS);
let W_ = 'naf';
try{ const w = localStorage.getItem('backtrack-wind'); if(KEYS.includes(w)) W_ = w;
  else { const m = /(?:^|\/)fw-([a-z]+)(?:\/|$)/.exec(new URLSearchParams(location.search).get('d') || ''); if(m && KEYS.includes(m[1])) W_ = m[1]; } }catch(e){}
export const wind = () => W_;
export function setWind(k){ if(!KEYS.includes(k)) return; W_ = k; try{ localStorage.setItem('backtrack-wind', k); }catch(e){} }
export const windToken = () => W_ === 'naf' ? [] : [`fw-${W_}`];

// one note: its pitch, holes and kind ('' its own, 'half', 'fork'), and whether it's blown into the upper register
export function fingering(k, midi){
  const I = WINDS[k], h = I.holes[midi - I.low]; if(!h) return null;
  const off = ((midi - I.low) % 12 + 12) % 12, fingers = I.thumb ? h.slice(1) : h;
  return { midi, holes: h, kind: I.own.includes(off) ? '' : fingers.includes('h') ? 'half' : 'fork', over: !!I.over && midi >= I.over };
}
const range = k => { const I = WINDS[k]; return [I.low, I.low + I.holes.length - 1]; };

const SYL = ['Do', 'Ra', 'Re', 'Me', 'Mi', 'Fa', 'Fi', 'Sol', 'Le', 'La', 'Te', 'Ti'];
const triad = (root, q) => chordPcs(root, q);                         // the chord's tones, root first (a 7th or 9th chord: four or five)
const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));

// the chord's notes on the instrument: the root as low as it goes, the 3rd, 5th (7th, 9th) the next ones above it (or
// below where the top runs out)
const WORD = { '1':'root', '2':'2nd', '♭3':'♭3rd', '3':'3rd', '4':'4th', '♭5':'♭5th', '5':'5th', '6':'6th', '♭7':'♭7th', '♭♭7':'♭♭7th', '7':'7th', '9':'9th' };
function voiced(k, pcs, K, q = ''){
  const [lo, hi] = range(k), out = [];
  let r = lo; while((r % 12 + 12) % 12 !== pcs[0]) r++;
  out.push(r);
  for(const pc of pcs.slice(1)){ let m = r + ((pc - r % 12 + 24) % 12); if(m > hi) m -= 12; if(m >= lo) out.push(m); }
  const dg = chordDegs(q), rn = spell(60 + pcs[0], K).name;
  return out.map(m => { const i = pcs.indexOf(m % 12); return { ...fingering(k, m), name: spellChord(m, K, pcs[0], rn, q).name, deg: WORD[(dg[i] || dg[0]).lab] || '' }; });
}

// Everything the picture needs for bar `bar` (R: a routine's walk). chord: the hchord picture.
export function windInfo(bar, R = null, chord = false){
  const k = W_, I = staffInfo(bar, R), K = I.K, ld = progCode(S) === 'ld';
  const home = (CHROMA.indexOf(S.key) + walkOff(bar, R) + 120) % 12, sh = modeShift(S);
  const sc = ld ? (LSCALES.find(x => x[0] === S.lscale) || LSCALES[0])[2].filter(o => o < 12) : [0, 2, 4, 5, 7, 9, 11];
  const on = S.wash === 'on', moving = on && !ld;
  // what's sounding: the chord (its root, 3rd and 5th), a ladder's one note, or with the drone off the key's own chord
  const C = moving ? chordIn(bar, R) : null;
  let lit, name;
  if(moving){ lit = triad(C.root, C.q); name = I.cur ? I.cur.name : spell(60 + C.root, K).name + chordSuffix(C.q); }
  else if(ld && on){ const d = droneAt(bar, S, R), pc = ((midiOf(FREQ[d.key] * d.rate) % 12) + 12) % 12; lit = [pc]; name = spell(60 + pc, K).name; }
  else { lit = triad(home, ''); name = spell(60 + home, K).name; }
  const out = { k, inst: WINDS[k], keyLine: I.keyLine, count: bar < 0, on, ladder: ld, chord, name, num: I.cur ? I.cur.num : '', lit, notes: [], cur: null, next: null, inBars: 0, line: '' };
  if(chord){
    out.cur = voiced(k, lit, K, moving ? C.q : '');
    if(moving) for(let b = Math.max(bar, 0) + 1; b <= Math.max(bar, 0) + 64; b++){
      const N = chordIn(b, R); if(N.id === C.id) continue;
      const J = staffInfo(b, R); out.next = { name: J.cur ? J.cur.name : spell(60 + N.root, J.K).name + chordSuffix(N.q), notes: voiced(k, triad(N.root, N.q), J.K, N.q) }; out.inBars = b - bar; break;
    }
    return out;
  }
  // the key: every note of its scale in the instrument's range (and a chord tone from outside the scale, if one sounds)
  const pcs = new Set(sc.map(o => (home + o) % 12)); lit.forEach(p => pcs.add(p));
  const [lo, hi] = range(k);
  for(let m = lo; m <= hi; m++){ const pc = m % 12; if(!pcs.has(pc)) continue;
    const off = (pc - home + 12) % 12;
    out.notes.push({ ...fingering(k, m), name: spell(m, K).name, syl: SYL[(off + sh) % 12], lit: lit.includes(pc), inKey: sc.includes(off) }); }
  // the summary: how many of the key's notes are the instrument's own, and which take a fork or a half hole
  const own = new Set(), odd = [];
  for(const n of out.notes){ if(!n.inKey) continue; if(!n.kind) own.add(n.name); else if(!odd.some(o => o.name === n.name && o.kind === n.kind)) odd.push(n); }
  const forks = [...new Set(odd.filter(n => n.kind === 'fork').map(n => n.name))], halves = [...new Set(odd.filter(n => n.kind === 'half').map(n => n.name))];
  out.line = [`${own.size} of ${sc.length} on the ${WINDS[k].word}’s own scale`, forks.length && `forked: ${forks.join(' ')}`, halves.length && `half hole: ${halves.join(' ')}`].filter(Boolean).join(' · ');
  return out;
}

// ---- drawing ----
const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
// one instrument at (cx, top), h tall, w wide: the body, the mouthpiece, the holes; tint for a lit note, dash for a
// forked or half-holed one
function pipe(g, cx, top, w, h, n, inst, P, a, tint){
  const ink = P.text, holes = inst.thumb ? n.holes.slice(1) : n.holes, cnt = holes.length;
  g.globalAlpha = a; g.lineWidth = Math.max(1, w * .07);
  const x = cx - w / 2, rr = w / 2;
  g.beginPath(); g.roundRect ? g.roundRect(x, top, w, h, rr) : g.rect(x, top, w, h);
  g.fillStyle = tint ? P.soft : P.bg; g.fill();
  g.strokeStyle = tint ? P.primary : ink; g.setLineDash(n.kind ? [w * .22, w * .16] : []); g.stroke(); g.setLineDash([]);
  g.fillStyle = tint ? P.primary : ink; g.fillRect(x - w * .06, top + h * .07, w * 1.12, Math.max(2, h * .022));   // the block / the window
  const y0 = top + h * .2, span = h * .72, gap = span / (cnt + .6), r = Math.min(w * .3, gap * .36);
  const yOf = i => y0 + gap * (i + .5) + (i >= Math.ceil(cnt / 2) ? gap * .6 : 0);   // a gap between the hands
  const hole = (hx, hy, v, rad) => {
    g.beginPath(); g.arc(hx, hy, rad, 0, Math.PI * 2);
    if(v === '1'){ g.fillStyle = ink; g.fill(); return; }
    g.fillStyle = P.bg; g.fill(); g.strokeStyle = ink; g.lineWidth = Math.max(1, rad * .28); g.stroke();
    if(v === 'h'){ g.beginPath(); g.arc(hx, hy, rad, 0, Math.PI); g.closePath(); g.fillStyle = ink; g.fill(); }
  };
  holes.split('').forEach((v, i) => hole(cx, yOf(i), v, r));
  if(inst.thumb) hole(cx - w * .5 - r * 1.3, yOf(0) - gap * .15, n.holes[0], r * .8);   // the thumb hole, on the back
  if(n.over){ g.fillStyle = ink; g.font = font(700, Math.max(9, w * .55)); g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText('↑', cx + w * .95, top + h * .16); }
  g.globalAlpha = 1;
}
const NOWIND = null;
export function drawWind(g, W, H, I = NOWIND, P){
  if(!I) return;
  const small = H < 150, fs = small ? 8 : Math.max(12, Math.min(19, H * .034, W * .045));
  const head = small ? 4 : fs * 3, foot = small ? 4 : fs * 3.2;
  g.textAlign = 'center';
  if(!small){
    g.globalAlpha = .8; g.fillStyle = P.muted; g.font = font(500, fs * .85); g.textBaseline = 'middle';
    g.fillText(I.inst.name, W / 2, fs * .9, W - 16); g.fillText(I.keyLine, W / 2, fs * 2.1, W - 16); g.globalAlpha = 1;
  }
  const box = { x: 8, y: head, w: W - 16, h: H - head - foot };
  if(I.chord) drawChord(g, box, I, P, fs, small); else drawKey(g, box, I, P, fs, small);
  if(small) return;
  g.textBaseline = 'bottom'; g.fillStyle = P.muted; g.globalAlpha = .8; g.font = font(500, fs * .78);
  const l1 = I.chord ? (I.cur.some(n => n.kind) ? 'Dashed: forked or half-holed. ' : '') + (I.cur.some(n => n.over) ? '↑ blow a little harder. ' : '') + (I.inst.thumb ? 'Left: the thumb hole.' : '')
    : I.line, l2 = !I.chord ? 'Lit: ' + (I.ladder && I.on ? 'the note sounding' : I.on && !I.ladder ? `the chord sounding, ${I.name}` : `the key’s own chord, ${I.name} (drone off)`) + (I.notes.some(n => n.over) ? ' · ↑ blow harder' : '') + (I.inst.thumb ? ' · left: thumb' : '') : (!I.on ? 'Drone off: the key’s own chord.' : I.ladder ? 'A ladder plays one note at a time.' : '');
  g.fillText(l1.trim(), W / 2, H - fs * 1.55, W - 16); g.fillText(l2, W / 2, H - fs * .3, W - 16);
  g.globalAlpha = 1;
}
// Holes: the key. The notes low to high in as few rows as fit them at a readable size.
function drawKey(g, B, I, P, fs, small){
  const N = I.notes, n = N.length; if(!n) return;
  const lab = small ? 0 : fs * 2.6, ratio = 4.4;   // a pipe is ratio × its width tall
  let best = null;
  for(let rows = 1; rows <= 4; rows++){
    const cols = Math.ceil(n / rows), cw = B.w / cols, rh = B.h / rows;
    const w = Math.min(cw / (I.inst.thumb ? 2.3 : 1.9), (rh - lab - fs * .4) / ratio);
    if(!best || w > best.w) best = { rows, cols, cw, rh, w };
  }
  const { cols, cw, rh, w } = best, h = w * ratio, y0 = B.y + (B.h - best.rows * rh) / 2;
  N.forEach((nt, i) => {
    const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols);
    const cx = B.x + (B.w - inRow * cw) / 2 + cw * (c + .5) + (I.inst.thumb ? w * .25 : 0), top = y0 + r * rh + (rh - h - lab) / 2;
    const a = I.count ? .55 : nt.inKey ? 1 : .7;
    pipe(g, cx, top, w, h, nt, I.inst, P, a, nt.lit);
    if(small) return;
    g.globalAlpha = a; g.textBaseline = 'top'; g.fillStyle = nt.lit ? P.primary : P.text; g.font = font(700, fs * 1.05);
    g.fillText(nt.name, cx, top + h + fs * .3);
    g.fillStyle = P.muted; g.font = font(500, fs * .8); g.fillText(nt.syl, cx, top + h + fs * 1.5);
  });
  g.globalAlpha = 1;
}
// Holes: chord. The chord's notes big, the next chord smaller beside (or under) it.
function group(g, R, notes, I, P, fs, a, k, small, cap, title, sub){
  const n = notes.length, lab = small ? 0 : fs * 3.3 * k, capH = cap && !small ? fs * 1.5 : 0, nameH = small ? 0 : fs * 3.1 * k;
  const w = Math.min(R.w / n / (I.inst.thumb ? 2.4 : 2), (R.h - lab - capH - nameH) / 4.6), h = w * 4.4;
  const used = capH + h + lab + nameH, y = R.y + (R.h - used) / 2;
  if(capH){ g.globalAlpha = .75; g.fillStyle = P.muted; g.font = font(500, fs * .85); g.textBaseline = 'top'; g.fillText(cap, R.x + R.w / 2, y); }
  notes.forEach((nt, i) => {
    const cx = R.x + R.w / n * (i + .5) + (I.inst.thumb ? w * .25 : 0), top = y + capH;
    pipe(g, cx, top, w, h, nt, I.inst, P, a, true);
    if(small) return;
    g.globalAlpha = a; g.textBaseline = 'top'; g.fillStyle = P.primary; g.font = font(700, fs * 1.2 * k); g.fillText(nt.name, cx, top + h + fs * .3);
    g.fillStyle = P.muted; g.font = font(500, fs * .85 * k); g.fillText(nt.deg, cx, top + h + fs * 1.6 * k);
  });
  if(small){ g.globalAlpha = 1; return; }
  const yb = y + capH + h + lab;
  g.globalAlpha = Math.min(1, a + .1); g.fillStyle = P.text; g.font = font(700, fs * 1.5 * k); g.textBaseline = 'top'; g.fillText(title, R.x + R.w / 2, yb);
  if(sub){ g.globalAlpha = .85 * a; g.fillStyle = P.muted; g.font = font(500, fs * .85 * k); g.fillText(sub, R.x + R.w / 2, yb + fs * 1.75 * k); }
  g.globalAlpha = 1;
}
function drawChord(g, B, I, P, fs, small){
  const tall = B.h > B.w * 1.2, two = !!I.next;
  let Rc = B, Rn = null;
  if(two && tall){ Rc = { ...B, h: B.h * .64 }; Rn = { ...B, y: B.y + B.h * .64, h: B.h * .36 }; }
  else if(two){ Rc = { ...B, w: B.w * .62 }; Rn = { ...B, x: B.x + B.w * .62, w: B.w * .38 }; }
  group(g, Rc, I.cur, I, P, fs, I.count ? .55 : 1, 1, small, '', I.name, I.count ? 'Count in' : I.num);
  const soon = I.inBars === 1;
  if(Rn) group(g, Rn, I.next.notes, I, P, fs, soon ? .75 : .4, .75, small, soon ? 'next' : `in ${I.inBars} bars`, I.next.name, '');
}
