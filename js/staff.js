// The Staff view (Setup ▸ View ▸ Staff, Groove): the drone on a grand staff, in the key's signature. The notes are the
// ones sounding: the Wash's root where it plays (B1 … D3, the bass clef), or every note of the Synth's voicing as voice-
// led, an octave sign where a harmonic climbs past the ledger lines. A progression's chord moves on its bar line, and in
// the bar before a move the next chord waits, faint, to the right. Under the staff: the chord's name and numeral (a
// ladder's solfège syllable, a chord's root's syllable after its numeral), over it the key and its signature. A minor or
// modal ladder shows its own signature (G minor: two flats, its relative major's; D Dorian: none), and a routine walking to another key changes signature as it walks.
// staffInfo() reads the settings (S) and the drone's pure functions; drawStaff() only draws.
import { S, droneAt, synthVoicing, progChord, chordSuffix, chordOf, progCode, numeral, stepSyl, modeShift, modeWord, ladderOff, ladderDown, outOfKey, keyLabel, keyWritten, sigLabel, FREQ, tuning, walkOff, CHROMA } from './state.js';

const LET = 'CDEFGAB', LPC = [0, 2, 4, 5, 7, 9, 11], DEG = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
const midiOf = hz => Math.round(69 + 12 * Math.log2(hz / 440));
const pcOf = m => ((m % 12) + 12) % 12;
// A pitch spelled in a major key K (by its degree: IV in G♭ is C♭, ♭VII in A is G). A spelling that would need a double
// accidental takes the app's own name for that pitch. pos: the staff step (C4 = 28, each letter one step).
// K = { id, name, sig } (keyWritten: with note names set to Sharps, D♭ is written C♯ major).
const FLATS = ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
export function spell(midi, K){
  const kp = CHROMA.indexOf(K.id), pc = pcOf(midi), off = (pc - kp + 12) % 12;
  let li = (LET.indexOf(K.name[0]) + DEG[off]) % 7, acc = ((pc - LPC[li] + 18) % 12) - 6;
  if(Math.abs(acc) > 1){ const nm = FLATS[pc]; li = LET.indexOf(nm[0]); acc = nm[1] === '♭' ? -1 : 0; }
  const oct = Math.floor((midi - acc) / 12) - 1;
  return { midi, li, acc, pos: oct * 7 + li, name: LET[li] + (acc > 0 ? '♯' : acc < 0 ? '♭' : '') };
}
// A chord tone spelled from its chord's root (2026-12-11): the letter its degree gives (A9's 3rd is C♯ in any key,
// Fm7♭5's ♭5 is C♭, G7's ♭7 is F), so a chord reads as a chart spells it. Not a chord tone, a spelling that would need
// a double accidental (dim7's 𝄫7), or note names set to Sharps or Flats: the key's own spelling (spell).
const STEP = { 0:0, 2:1, 3:2, 4:2, 5:3, 6:4, 7:4, 9:5, 10:6, 11:6, 14:1 };
export function spellChord(midi, K, root, rootName, q){
  const iv = chordOf(q)[2], i = iv.findIndex(x => (root + x) % 12 === pcOf(midi));
  if(i <= 0 || S.acc === 'sharp' || S.acc === 'flat' || !rootName || (q === 'v' && i === 3)) return spell(midi, K);
  const li = (LET.indexOf(rootName[0]) + STEP[iv[i]]) % 7, acc = ((pcOf(midi) - LPC[li] + 18) % 12) - 6;
  if(Math.abs(acc) > 1) return spell(midi, K);
  const oct = Math.floor((midi - acc) / 12) - 1;
  return { midi, li, acc, pos: oct * 7 + li, name: LET[li] + (acc > 0 ? '♯' : acc < 0 ? '♭' : '') };
}
// a pitch by its plain name: sharp (C♯) or flat (D♭)
const SHARPS = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
function plain(midi, sharp){
  const nm = (sharp ? SHARPS : FLATS)[pcOf(midi)], li = LET.indexOf(nm[0]), acc = nm[1] === '♯' ? 1 : nm[1] === '♭' ? -1 : 0;
  return { midi, li, acc, pos: (Math.floor((midi - acc) / 12) - 1) * 7 + li, name: nm };
}
// what the signature does to a letter: +1 sharp, −1 flat, 0
const altOf = (li, n) => n > 0 && 'FCGDAEB'.slice(0, n).includes(LET[li]) ? 1 : n < 0 && 'BEADGCF'.slice(0, -n).includes(LET[li]) ? -1 : 0;

// The chord in bar `bar` (R: a routine's walk, from the timeline): its notes spelled, its name and numeral.
function chordAt(bar, R, K, home){
  const d = droneAt(bar, S, R), q = progChord(bar, S), root = midiOf(FREQ[d.key] * d.rate);
  const mids = S.dsrc === 'synth' ? synthVoicing(bar, S, R).map(v => midiOf(v.hz / tuning())) : [root];
  // half steps and whole steps: a note outside the key as it's sung, sharp going up (Di: C♯), flat coming down (Ra: D♭)
  const chrom = progCode(S) === 'ld' && ['c','wt'].includes(S.lscale) && S.acc !== 'sharp' && S.acc !== 'flat', down = ladderDown(bar, S);
  const sp = m => chrom && outOfKey(pcOf(m) - CHROMA.indexOf(S.key) - walkOff(bar, R), S) ? plain(m, !down) : spell(m, K);
  const r = sp(root), ld0 = progCode(S) === 'ld';
  const notes = [...new Set(mids)].sort((a, b) => a - b).map(m => ld0 ? sp(m) : spellChord(m, K, pcOf(root), r.name, q));
  const off = (pcOf(root) - home + 12) % 12, ld = progCode(S) === 'ld';
  return { key: `${d.key}/${d.rate.toFixed(4)}/${q}`, notes, name: r.name + chordSuffix(q), root: r.name, q,
    num: ld ? stepSyl(bar, S) : `${numeral(off, q)} · ${stepSyl(bar, S)}` };   // a ladder: its syllable; a chord: numeral and root's syllable
}

// Everything the view needs for one bar: worked out once per bar (viewer.js caches it), never per frame.
export function staffInfo(bar, R = null){
  const home = (CHROMA.indexOf(S.key) + walkOff(bar, R) + 120) % 12, mode = modeWord(S);
  const id = CHROMA[(home - modeShift(S) + 12) % 12], K = { id, ...keyWritten(id) }, sig = K.sig;   // a minor or modal ladder: its parent major's signature
  const tonic = spell(60 + home, K).name, called = keyLabel(CHROMA[home]);
  // the key as the menu names it, where that isn't how it's written: "D♯ = E♭ major" (Sharps), "A♭ = G♯ minor"
  const as = called.split('/').includes(tonic) ? '' : `${called} = `;
  const I = { K, sig, keyLine: `${as}${tonic} ${mode} · ${sigLabel(sig)}`, on: S.wash === 'on', count: bar < 0, cur: null, next: null };
  if(!I.on) return I;
  I.cur = chordAt(bar, R, K, home);
  const nx = chordAt(bar + 1, R, K, home);
  if(bar >= 0 && nx.key !== I.cur.key) I.next = nx;
  return I;
}

// The chord in bar `bar` whether or not the drone plays (the Desk's Focus and its chord line: the bass and the arpeggio
// follow the progression with the drone off too). { name, num, key } as chordAt gives it, in the key the bar is in.
export function chordNow(bar, R = null){
  const home = (CHROMA.indexOf(S.key) + walkOff(bar, R) + 120) % 12;
  const id = CHROMA[(home - modeShift(S) + 12) % 12], K = { id, ...keyWritten(id) };
  return chordAt(bar, R, K, home);
}
// A pitch's name with its octave ("B♭2") as bar `bar`'s chord and key spell it: midi → text.
export function noteNamer(bar, R = null){
  const home = (CHROMA.indexOf(S.key) + walkOff(bar, R) + 120) % 12;
  const id = CHROMA[(home - modeShift(S) + 12) % 12], K = { id, ...keyWritten(id) }, d = droneAt(bar, S, R);
  const root = midiOf(FREQ[d.key] * d.rate), rn = spell(root, K).name, q = progChord(bar, S);
  return m => { const n = spellChord(m, K, pcOf(root), rn, q); return n.name + Math.floor(n.pos / 7); };
}

// ---- drawing ----
// Smooth path through points (Catmull-Rom as Béziers), in staff spaces: x right, y up from (ox, oy).
function curve(g, pts, ox, oy, s){
  const P = pts.map(([x, y]) => [ox + x * s, oy - y * s]);
  g.beginPath(); g.moveTo(...P[0]);
  for(let i = 0; i < P.length - 1; i++){
    const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || c;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  g.stroke();
}
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
// the G clef, curling round the G line (y = the G line)
const GCLEF = [[0.15,0.3],[0.55,0],[0.3,-0.5],[-0.3,-0.55],[-0.6,0],[-0.3,0.65],[0.4,0.85],[0.95,0.35],[0.95,-0.55],[0.35,-1.15],[-0.5,-1.1],[-1.05,-0.35],
  [-0.95,0.6],[-0.35,1.45],[0.3,2.3],[0.6,3.3],[0.45,4.2],[0.05,4.55],[-0.3,4.1],[-0.3,3.2],[0,2.2],[0.15,1],[0.25,-0.5],[0.3,-1.8],[0.2,-2.5],[-0.1,-2.85],[-0.5,-2.7]];
function gClef(g, x, y, s){ g.lineWidth = s * .17; g.lineCap = 'round'; g.lineJoin = 'round'; curve(g, GCLEF, x, y, s); dot(g, x - .42 * s, y + 2.45 * s, .3 * s); }
// the F clef: its dot on the F line, its two dots either side of it
function fClef(g, x, y, s){
  g.lineWidth = s * .2; g.lineCap = 'round';
  curve(g, [[0,0.1],[0.3,0.8],[1,0.95],[1.6,0.5],[1.65,-0.35],[1.2,-1.25],[0.35,-2],[-0.35,-2.4]], x, y, s);
  dot(g, x + .05 * s, y, .38 * s); dot(g, x + 2.25 * s, y - .5 * s, .2 * s); dot(g, x + 2.25 * s, y + .5 * s, .2 * s);
}
// accidentals as strokes (no music font needed), centred on (x, y)
function accidental(g, a, x, y, s){
  g.lineCap = 'butt'; g.beginPath();
  if(a < 0){                                                      // flat
    g.lineWidth = s * .12; g.moveTo(x - .3 * s, y - 1.7 * s); g.lineTo(x - .3 * s, y + .5 * s); g.stroke();
    g.lineWidth = s * .16; g.beginPath(); g.moveTo(x - .3 * s, y - .1 * s); g.bezierCurveTo(x + .55 * s, y - .75 * s, x + .7 * s, y + .05 * s, x - .3 * s, y + .5 * s); g.stroke();
  } else if(a > 0){                                               // sharp
    g.lineWidth = s * .1; for(const dx of [-.22, .22]){ g.moveTo(x + dx * s, y - 1.25 * s); g.lineTo(x + dx * s, y + 1.25 * s); } g.stroke();
    g.lineWidth = s * .26; g.beginPath(); for(const dy of [-.4, .4]){ g.moveTo(x - .55 * s, y + (dy + .15) * s); g.lineTo(x + .55 * s, y + (dy - .15) * s); } g.stroke();
  } else {                                                        // natural
    g.lineWidth = s * .1; g.moveTo(x - .25 * s, y - 1.25 * s); g.lineTo(x - .25 * s, y + .5 * s); g.moveTo(x + .25 * s, y - .5 * s); g.lineTo(x + .25 * s, y + 1.25 * s); g.stroke();
    g.lineWidth = s * .24; g.beginPath(); for(const dy of [-.38, .38]){ g.moveTo(x - .25 * s, y + (dy + .12) * s); g.lineTo(x + .25 * s, y + (dy - .12) * s); } g.stroke();
  }
}
function wholeNote(g, x, y, s){
  g.beginPath(); g.ellipse(x, y, .7 * s, .5 * s, 0, 0, Math.PI * 2); g.ellipse(x, y, .32 * s, .4 * s, -1, 0, Math.PI * 2, true); g.fill('evenodd');
}

// The grand staff with the key's signature, the chord sounding and (in the bar before a move) the next one.
// P: the palette (views.js). Sizes from the box: small (Setup's preview) draws the staff alone.
export function drawStaff(g, W, H, I, P){
  const small = H < 150, fs = small ? 0 : Math.max(12, Math.min(24, H * .042, W * .05));
  // the block: the key's line, the staves with room for three ledger lines above and below, the chord's line
  const s = Math.max(3, Math.min((H - fs * 4.6 - 8) / 17.5, W / 24)), sw = 22 * s, x0 = (W - sw) / 2;
  const y0 = (H - (fs * 4.6 + 17.5 * s)) / 2, yT = y0 + fs * 1.8 + 7 * s, yB = yT + 7.5 * s;   // the treble's and the bass's bottom lines
  const ink = P.strong || P.text, line = P.muted || P.text;
  const yAt = (pos, treble) => treble ? yT - (pos - 30) * s / 2 : yB - (pos - 18) * s / 2;
  g.strokeStyle = line; g.fillStyle = line; g.globalAlpha = .7; g.lineWidth = Math.max(1, s * .09);
  g.beginPath();
  for(let i = 0; i < 5; i++){ for(const y of [yT - i * s, yB - i * s]){ g.moveTo(x0, y); g.lineTo(x0 + sw, y); } }
  g.moveTo(x0, yT - 4 * s); g.lineTo(x0, yB); g.moveTo(x0 + sw, yT - 4 * s); g.lineTo(x0 + sw, yB);
  g.stroke();
  // clefs and signature
  g.globalAlpha = .9; g.strokeStyle = ink; g.fillStyle = ink;
  gClef(g, x0 + 1.6 * s, yAt(32, true), s); fClef(g, x0 + .9 * s, yAt(24, false), s);
  const n = I.sig, order = n > 0 ? 'FCGDAEB' : 'BEADGCF';
  // where each letter of a signature sits (treble steps; the bass is the same two octaves… one line lower)
  const SPOS = n > 0 ? [38, 35, 39, 36, 33, 37, 34] : [34, 37, 33, 36, 32, 35, 31];
  for(let i = 0; i < Math.abs(n); i++){
    const x = x0 + (4.4 + i * 1.0) * s;
    accidental(g, Math.sign(n), x, yAt(SPOS[i], true), s);
    accidental(g, Math.sign(n), x, yAt(SPOS[i] - 14, false), s);
  }
  const chord = (C, cx, alpha) => {
    g.globalAlpha = alpha; g.strokeStyle = ink; g.fillStyle = ink;
    let prev = null, shifted = false, accX = [];
    for(const nt of C.notes){
      const treble = nt.midi >= 60; let pos = nt.pos, oct = 0;
      if(treble) while(pos > 44){ pos -= 7; oct++; } else while(pos < 12){ pos += 7; oct--; }
      const y = yAt(pos, treble);
      // a second above the note below sits to the right of it (as engraved)
      shifted = prev && prev.treble === treble && pos - prev.pos === 1 && !shifted; const x = cx + (shifted ? 1.3 * s : 0);
      prev = { pos, treble };
      // ledger lines
      g.lineWidth = Math.max(1, s * .1); g.beginPath();
      const [lo, hi] = treble ? [30, 38] : [18, 26];
      for(let p = hi + 2; p <= pos; p += 2){ g.moveTo(x - 1.05 * s, yAt(p, treble)); g.lineTo(x + 1.05 * s, yAt(p, treble)); }
      for(let p = lo - 2; p >= pos; p -= 2){ g.moveTo(x - 1.05 * s, yAt(p, treble)); g.lineTo(x + 1.05 * s, yAt(p, treble)); }
      g.stroke();
      wholeNote(g, x, y, s);
      if(nt.acc !== altOf(nt.li, I.sig)){                         // an accidental the signature doesn't give
        let ax = cx - 1.7 * s; while(accX.some(a => Math.abs(a.y - y) < 2.6 * s && Math.abs(a.x - ax) < .5 * s)) ax -= 1.1 * s;
        accX.push({ x:ax, y }); accidental(g, nt.acc, ax, y, s);
      }
      if(oct){ g.font = `italic 600 ${s * 1.1}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(oct > 0 ? (oct > 1 ? '15ma' : '8va') : '8vb', x, y + (oct > 0 ? -1.6 : 1.6) * s); }
    }
  };
  const cx = x0 + 13.6 * s, nx = x0 + 19.7 * s;
  if(I.cur) chord(I.cur, cx, I.count ? .55 : 1);
  if(I.next){
    g.globalAlpha = .35; g.strokeStyle = line; g.lineWidth = Math.max(1, s * .09); g.beginPath(); g.moveTo(x0 + 16.2 * s, yT - 4 * s); g.lineTo(x0 + 16.2 * s, yB); g.stroke();
    chord(I.next, nx, .35);
  }
  if(small) return;
  // words: the key over the staff, the chord under it
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
  g.globalAlpha = .75; g.font = `500 ${fs}px Inter, system-ui, sans-serif`; g.fillText(I.keyLine, W / 2, y0 + fs * .9);
  const yb = yB + 3 * s + fs * 1.5;
  if(!I.cur){ g.globalAlpha = .6; g.fillText('Drone off: the key’s signature', W / 2, yb); return; }
  g.globalAlpha = I.count ? .55 : 1; g.font = `600 ${fs * 1.5}px Inter, system-ui, sans-serif`;
  const nm = I.cur.name, sub = I.cur.num, wName = g.measureText(nm).width;
  g.font = `400 ${fs}px Inter, system-ui, sans-serif`; const wSub = sub ? g.measureText(sub).width + fs * .6 : 0;
  const x1 = cx - (wName + wSub) / 2;
  g.textAlign = 'left';
  g.font = `600 ${fs * 1.5}px Inter, system-ui, sans-serif`; g.fillText(nm, x1, yb);
  if(sub){ g.globalAlpha *= .7; g.font = `400 ${fs}px Inter, system-ui, sans-serif`; g.fillText(sub, x1 + wName + fs * .6, yb + fs * .1); }
  if(I.next){ g.globalAlpha = .45; g.textAlign = 'center'; g.font = `400 ${fs}px Inter, system-ui, sans-serif`;
    // under its chord where it fits; in a narrow box (Focus, an upright phone) it would run into the chord's name or off
    // the edge, so it goes under the name instead
    const t = `next: ${I.next.name}${I.next.num ? ' ' + I.next.num : ''}`, wN = g.measureText(t).width;
    const fits = nx - wN / 2 > x1 + wName + wSub + fs * .8 && nx + wN / 2 < W - 4;
    if(fits) g.fillText(t, nx, yb); else if(yb + fs * 2.3 < H) g.fillText(t, cx, yb + fs * 1.7); }   // (too short: the faint chord says it)
}
