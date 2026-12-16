// The Keys view (Setup ▸ View ▸ Chords ▸ Picture ▸ Keys, Groove): the drone's chord on a piano keyboard, the keys to
// press lit. The question a keyboard player asks is how to voice it (after Telepathic Instruments' Orchid, whose voicing
// dial walks a chord through its inversions so the hand moves as little as it can), so the picture has a Voicing:
//   led   — left hand the root, right hand the triad's inversion nearest the middle of the keyboard. Every chord sits
//           round the same centre, so from one chord to the next the right hand keeps its common tones and steps the
//           rest (C E G → C F A → B D G), with no memory of the chord before: any bar can be drawn on its own.
//   root  — left hand the root, right hand the triad in root position (what a chord chart spells).
//   open  — left hand root and 5th, right hand the 3rd with the root above it (a spread voicing: wide and warm).
//   heard — exactly the notes the drone is sounding: the Synth's voicing as voice-led, or the Wash's one root.
// The next chord waits on a smaller keyboard under it (brighter in the bar before the move), with what the right hand
// does to get there (keep C · E→F · G→A). The keyboard spans the notes of the whole round, so it doesn't jump about.
// Note names follow the key (staff.js spell) and the Note names setting.
import { S, droneAt, synthVoicing, progCode, FREQ, CHROMA, tuning, chordOf, chordPcs } from './state.js';
import { staffInfo, spell, spellChord } from './staff.js';
import { chordIn, degOf } from './fret.js';

export const VOICES = { led:'Voice-led', root:'Root position', open:'Open', heard:'As heard' };
const VOICE_NOTE = {
  led: 'Left hand the root; right hand the inversion nearest middle C, so it keeps the notes the chords share and steps the rest.',
  root: 'Left hand the root; right hand the chord in root position, as a chart spells it.',
  open: 'Left hand root and 5th; right hand the 3rd with the root above it: a spread voicing.',
  heard: 'Exactly the notes the drone is sounding: the Synth’s chord as it moves, or the Wash’s root.',
};
export const voiceNote = v => VOICE_NOTE[v] || VOICE_NOTE.led;

const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));
const pcOf = m => ((m % 12) + 12) % 12;
const CENTRE = 64;                                                     // E4: the right hand's chords sit round it
const near = (pc, c) => { let m = c - 6 + pcOf(pc - (c - 6)); return m; };   // pitch class pc in the octave from c − 6
// the left hand's root: C3…B3, dropped an octave where the right hand's lowest note is within a 4th of it
function leftRoot(root, rh){ let m = 48 + root; if(rh.length && Math.min(...rh) - m < 5) m -= 12; return m; }
// the notes for one chord (root pc, quality q): [{ m, hand, deg, lab }]. A 7th chord: four notes in the right hand
// (voice-led through its four inversions); a 9th: the right hand rootless (3 5 7 9, as pianists voice it), the root
// in the left. Open: left hand root and 5th, right hand the 3rd and the 7th (and the 9th) above it, or the root above a
// triad's 3rd.
export function voicing(root, q, voice){
  const iv = chordOf(q)[2], dg = m => degOf(root, q, pcOf(m));
  let L = [], Rh = [];
  if(voice === 'root'){ const r = 60 + root; Rh = iv.map(i => r + i); }
  else if(voice === 'open'){
    Rh = [near(root + iv[1], CENTRE)];
    if(iv.length > 3) for(const i of iv.slice(3)){ const last = Rh[Rh.length - 1]; Rh.push(last + (pcOf(root + i - last) || 12)); }
    else Rh.push(Rh[0] + pcOf(root - Rh[0]) || Rh[0] + 12);
  }
  else {                                                                // the inversion whose middle is nearest the centre
    const rh = iv.length > 4 ? iv.slice(1) : iv, k = rh.length;
    const base = rh.map(i => 60 + root + i - (root > 6 ? 12 : 0));
    let best = null;
    for(let inv = 0; inv < k; inv++) for(const sh of [-12, 0, 12]){
      const ns = base.map((m, i) => m + (i < inv ? 12 : 0) + sh).sort((a, b) => a - b), mid = ns.reduce((a, b) => a + b, 0) / k, d = Math.abs(mid - CENTRE);
      if(!best || d < best.d - 1e-9) best = { ns, d };
    }
    Rh = best.ns;
  }
  if(voice === 'open'){ const r = 43 + pcOf(root - 43); L = [r, r + iv[2]]; } else L = [leftRoot(root, Rh)];
  return [...L.map(m => ({ m, hand:'L', deg: dg(m).kind, lab: dg(m).lab })), ...Rh.map(m => ({ m, hand:'R', deg: dg(m).kind, lab: dg(m).lab }))];
}
// what the drone sounds in bar b, as notes
function heard(bar, R, root, q){
  const d = droneAt(bar, S, R);
  const ms = S.dsrc === 'synth' ? synthVoicing(bar, S, R).map(v => midiOf(v.hz / tuning())) : [midiOf(FREQ[d.key] * d.rate)];
  return [...new Set(ms)].sort((a, b) => a - b).map(m => { const g = degOf(root, q, pcOf(m)); return { m, hand:'', deg: g.kind, lab: g.lab }; });
}
function chordNotes(bar, R, C, voice, K){
  const ns = voice === 'heard' ? heard(bar, R, C.root, C.q) : voicing(C.root, C.q, voice);
  const rn = spell(60 + C.root, K).name;
  return ns.map(n => ({ ...n, name: spellChord(n.m, K, C.root, rn, C.q).name }));
}
// the right hand's way from one chord to the next: notes paired low to high, "keep C · E→F · G→A"
function moves(a, b){
  const A = a.filter(n => n.hand === 'R'), B = b.filter(n => n.hand === 'R');
  if(!A.length || A.length !== B.length) return '';
  return A.map((n, i) => n.m === B[i].m ? `keep ${n.name}` : `${n.name}→${B[i].name}`).join(' · ');
}

const NOKEYS = { keyLine:'', count:false, on:false, ladder:false, cur:null, next:null, inBars:0, lo:48, hi:76, voice:'led', how:'' };
// Everything the view needs for one bar, worked out once per bar (viewer.js caches it)
export function keysInfo(bar, R = null, voice = 'led'){
  if(!VOICES[voice]) voice = 'led';
  const I = staffInfo(bar, R), on = S.wash === 'on', ladder = progCode(S) === 'ld', moving = on && !ladder;
  const out = { ...NOKEYS, voice, keyLine: I.keyLine, count: bar < 0, on, ladder, how: VOICES[voice] };
  const home = CHROMA.indexOf(S.key);
  const span = ns => { for(const n of ns){ out.lo = Math.min(out.lo, n.m); out.hi = Math.max(out.hi, n.m); } };
  out.lo = 127; out.hi = 0;
  if(!moving && !(ladder && voice === 'heard' && on)){                 // no chords moving: the key's own chord, as a reference
    const ns = voicing(home, '', voice === 'heard' ? 'led' : voice).map(n => ({ ...n, name: spell(n.m, I.K).name }));
    out.cur = { name: spell(60 + home, I.K).name, num: 'I', minor: false, notes: ns }; span(ns);
  } else {
    const C = chordIn(bar, R);
    out.cur = { name: I.cur ? I.cur.name : '', num: I.cur ? I.cur.num : '', minor: C.minor, notes: chordNotes(bar, R, C, voice, I.K) };
    // the keyboard spans every chord of one round, so it holds still while the chords move
    const b0 = Math.max(bar, 0), seen = new Set();
    for(let b = b0; b < b0 + 48; b++){ const c = chordIn(b, R), k = voice === 'heard' ? `${b % 48}` : c.id; if(seen.has(k)) continue; seen.add(k); span(chordNotes(b, R, c, voice, I.K)); }
    span(out.cur.notes);
    for(let b = b0 + 1; b <= b0 + 64; b++){
      const N = chordIn(b, R), J = staffInfo(b, R);
      if(N.id !== C.id || (voice === 'heard' && J.cur && I.cur && J.cur.key !== I.cur.key)){
        out.next = { name: J.cur ? J.cur.name : '', num: J.cur ? J.cur.num : '', minor: N.minor, notes: chordNotes(b, R, N, voice, J.K) };
        out.next.moves = moves(out.cur.notes, out.next.notes); out.inBars = b - bar; span(out.next.notes); break;
      }
    }
  }
  // from the C or F at or below the lowest note to the E or B at or above the highest, at least two octaves
  out.lo -= pcOf(out.lo) >= 5 ? pcOf(out.lo) - 5 : pcOf(out.lo);
  out.hi += pcOf(out.hi) <= 4 ? 4 - pcOf(out.hi) : 11 - pcOf(out.hi);
  while(out.hi - out.lo < 23){ out.hi += pcOf(out.hi) === 4 ? 7 : 5; }
  return out;
}

// ---- drawing ----
const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
const BLACK = [1, 3, 6, 8, 10], isBlack = m => BLACK.includes(pcOf(m));
// white keys from lo to hi; a black key sits on the line between two white ones, nudged as a piano's are
const NUDGE = { 1:-.12, 3:.12, 6:-.15, 8:0, 10:.15 };
function layout(lo, hi, x, w){
  const whites = []; for(let m = lo; m <= hi; m++) if(!isBlack(m)) whites.push(m);
  const kw = w / whites.length, pos = new Map();
  whites.forEach((m, i) => pos.set(m, { x: x + i * kw, w: kw, black: false }));
  for(let m = lo + 1; m < hi; m++) if(isBlack(m)){ const l = pos.get(m - 1), bw = kw * .62; pos.set(m, { x: l.x + kw - bw / 2 + NUDGE[pcOf(m)] * bw, w: bw, black: true }); }
  return { whites, kw, pos };
}
// one keyboard in (x, y, w, h); a the alpha (the waiting chord is fainter)
function keyboard(g, I, B, x, y, w, h, P, a, labels, fs){
  const { whites, kw, pos } = layout(I.lo, I.hi, x, w), bh = h * .62, ink = P.strong || P.text;
  const lit = new Map(B.notes.map(n => [n.m, n]));
  // white keys
  g.globalAlpha = a; g.lineWidth = 1;
  for(const m of whites){ const p = pos.get(m); g.fillStyle = P.bg; g.fillRect(p.x, y, p.w, h); g.strokeStyle = P.muted; g.globalAlpha = .6 * a; g.strokeRect(p.x + .5, y + .5, p.w - 1, h - 1); g.globalAlpha = a; }
  // black keys
  // (in Night the text is the bright colour, so the black keys take the muted one, darker than it, or the keyboard reads inverted)
  const night = document.documentElement.dataset.theme === 'night';
  for(const [m, p] of pos) if(p.black){ g.fillStyle = night ? P.muted : P.text; g.globalAlpha = (night ? .45 : .82) * a; g.fillRect(p.x, y, p.w, bh); }
  g.globalAlpha = a;
  // middle C, a small mark at the foot of its key
  if(pos.has(60)){ const p = pos.get(60); g.fillStyle = P.muted; g.globalAlpha = .5 * a; g.fillRect(p.x + p.w * .3, y + h - Math.max(2, h * .025), p.w * .4, Math.max(2, h * .025)); g.globalAlpha = a; }
  // the notes: root filled in the accent, 3rd in ink, 5th a ring (as Frets), a ring of the page's colour round each so
  // it reads on a black key too
  const r = Math.max(3.5, Math.min(kw * .36, h * .13));
  for(const [m, n] of lit){
    const p = pos.get(m); if(!p) continue;
    const cx = p.x + p.w / 2, cy = p.black ? y + bh - r * 1.5 : y + h - r * 1.6;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = P.bg; g.lineWidth = Math.max(2, r * .35); g.strokeStyle = P.bg; g.stroke();
    const ring = n.deg === '5' || n.deg === '9' || n.deg === 'x';      // 3rd and 7th filled in ink, 5th and 9th a ring
    if(ring){ g.fill(); g.strokeStyle = n.deg === 'x' ? P.muted : P.primary; g.lineWidth = Math.max(1.5, r * .25); g.stroke(); }
    else { g.fillStyle = n.deg === 'r' ? P.primary : ink; g.fill(); }
    if(r >= 7 && n.deg !== 'x'){
      g.fillStyle = ring ? P.primary : P.bg; g.font = font(700, r * (n.lab.length > 2 ? .68 : n.lab.length > 1 ? .85 : 1.05)); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(n.lab, cx, cy + r * .06);
    }
  }
  if(!labels) return;
  // the names under the keys, and a bracket for each hand
  const lf = Math.max(10, Math.min(15, kw * .55, fs * .85)), ly = y + h + lf * .35;
  g.textAlign = 'center'; g.textBaseline = 'top'; g.font = font(600, lf);
  let lastX = -1e9, row = 0;
  for(const n of [...lit.values()].sort((a, b) => a.m - b.m)){
    const p = pos.get(n.m); if(!p) continue; const cx = p.x + p.w / 2, tw = g.measureText(n.name).width;
    row = cx - tw / 2 < lastX + 2 && row === 0 ? 1 : 0; if(row === 0) lastX = cx + tw / 2;   // two close names: the second a line lower
    g.fillStyle = n.deg === 'r' ? P.primary : n.deg === '3' || n.deg === '7' ? ink : P.muted;
    g.fillText(n.name, cx, ly + row * lf * 1.1);
  }
  const by = ly + lf * 2.35;
  for(const hand of ['L', 'R']){
    const xs = B.notes.filter(n => n.hand === hand && pos.has(n.m)).map(n => { const p = pos.get(n.m); return p.x + p.w / 2; });
    if(!xs.length) continue;
    const x0 = Math.min(...xs) - kw * .3, x1 = Math.max(...xs) + kw * .3;
    g.strokeStyle = P.muted; g.globalAlpha = .6 * a; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x0, by - 3); g.lineTo(x0, by); g.lineTo(x1, by); g.lineTo(x1, by - 3); g.stroke();
    g.globalAlpha = .85 * a; g.fillStyle = P.muted; g.font = font(500, lf * .8); g.textBaseline = 'top';
    g.fillText(hand === 'L' ? 'left hand' : 'right hand', (x0 + x1) / 2, by + 3);
  }
  g.globalAlpha = a;
}
// the space the names and hand brackets take under a keyboard
const footOf = (kw, fs) => { const lf = Math.max(10, Math.min(15, kw * .55, fs * .85)); return lf * 3.6 + 4; };

export function drawKeys(g, W, H, I = NOKEYS, P){
  I = I || NOKEYS; if(!I.cur) return;
  const small = H < 150, fs = small ? 8 : Math.max(12, Math.min(20, H * .036, W * .045)), ink = P.strong || P.text;
  const head = small ? 0 : fs * 3, foot = small || (I.on && !I.ladder) ? 0 : fs * 1.6;
  const x = 8, w = W - 16, nWhite = layout(I.lo, I.hi, 0, 1).whites.length, kw = w / nWhite;
  const room = H - head - foot;
  if(small){ const h = Math.min(room - 8, kw * 5); keyboard(g, I, I.cur, x, (H - h) / 2, w, h, P, I.count ? .55 : 1, false, fs); g.globalAlpha = 1; return; }
  // the chord sounding: its name, the keys, the names; the next one smaller under it
  const nameH = fs * 3.3, ft = footOf(kw, fs), two = !!I.next, soon = I.inBars === 1;
  const nextH = two ? Math.min(room * .3, fs * 1.6 + kw * .8 * 4.4) : 0;
  const kh = Math.max(30, Math.min(kw * 6.2, room - nameH - ft - nextH - fs));
  const block = nameH + kh + ft, y0 = head + Math.max(0, (room - nextH - block) / 2);
  const a = I.count ? .55 : 1;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.globalAlpha = a;
  g.fillStyle = ink; g.font = font(700, fs * 1.9); g.fillText(I.cur.name || '', W / 2, y0 + fs * 1.85, w);
  g.fillStyle = P.muted; g.font = font(500, fs * .9); g.fillText(I.count ? 'Count in' : I.cur.num || '', W / 2, y0 + fs * 2.95, w);
  keyboard(g, I, I.cur, x, y0 + nameH, w, kh, P, a, true, fs);
  if(two){
    const ny = y0 + block + fs * .4, nkh = Math.max(20, nextH - fs * 1.6);
    g.globalAlpha = soon ? .85 : .5; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = P.muted; g.font = font(600, fs * .85);
    const t = `${soon ? 'next' : `in ${I.inBars} bars`}: ${I.next.name}${I.next.num ? ` ${I.next.num}` : ''}${I.next.moves ? `  ·  ${I.next.moves}` : ''}`;
    g.fillText(t, W / 2, ny + fs * 1.1, w);
    const nw = w * .8;
    keyboard(g, I, I.next, x + (w - nw) / 2, ny + fs * 1.6, nw, nkh, P, soon ? .75 : .4, false, fs);
  }
  g.globalAlpha = .8; g.fillStyle = P.muted; g.font = font(500, fs * .85); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`Piano · ${I.how}`, W / 2, fs * .9, W - 16);
  g.fillText(I.keyLine, W / 2, fs * 2.1, W - 16);
  if(!I.on || I.ladder){
    g.globalAlpha = .75; g.font = font(500, fs * .75); g.textBaseline = 'bottom';
    g.fillText(I.ladder ? (I.voice === 'heard' ? 'The ladder’s note as the drone sounds it.' : 'A ladder plays single notes; this is the key’s own chord.') : 'Drone off: the key’s own chord.', W / 2, H - fs * .4, W - 16);
  }
  g.globalAlpha = 1;
}
