// Everything a preset is made of, plus the device-only mix. No DOM in here.
import { FXDEFAULTS, COMPS, ROOMS, DELAYS, PANS, TAPE_KNOBS, LAYERS as FXLAYERS, oldReverb, tapeTidy } from './fx.js';
import { METERS, meterOf, cellsOf, fitCells, maxSub, rampOf, rampString } from './timeline.js';
import { BEATS, KITS, beatOf, kitOf } from './machine.js';
import { lineOf } from './bass.js';
import { arpOf, ARATES } from './arp.js';
import { vowelOf, F1W, F2W, VOICES, voiceOf, useVoice, patOf } from './vowel.js';
import { NOTES, TONES, SUNG, sungLevels, notesPreset, tonePreset, levelsOf, hexOf, homeVoicing, leadVoicing } from './synth.js';

// The grooves, slowest to fastest: bpm, the genres that live there, the classical term.
export const GROOVES = [[60,'Slow ballad','Largo'],[72,'Ballad · soul','Adagio'],[88,'Hip-hop','Andante'],[96,'Hip-hop · R&B','Andante'],
                        [108,'Mid-tempo rock','Moderato'],[120,'Pop · rock','Allegro'],[128,'House · dance','Allegro']];
export const TEMPOS = GROOVES.map(g => g[0]);
export const SHORT = {60:'Slow', 72:'Ballad', 88:'Hip-hop', 96:'R&B', 108:'Rock', 120:'Pop', 128:'House'};   // home-screen names
export const KEYS = [['C','C'],['B','B'],['Bb','B♭'],['A','A'],['Ab','A♭'],['G','G'],['Gb','G♭'],['F','F'],['E','E'],['Eb','E♭'],['D','D'],['Db','D♭']];
export const FREQ = {C:130.81,B:123.47,Bb:116.54,A:110,Ab:103.83,G:98,Gb:92.5,F:87.31,E:82.41,Eb:77.78,D:73.42,Db:69.3};
export const DROPS = ['0-0','4-1','4-2','8-4','4-4'];
// ---- drone progressions (Groove): the Wash moves to another root every few bars ----
// [code, menu label, semitones from home per step, bars per step when fixed (the blues: one chord a bar),
//  which steps are minor chords (Moon's iii, Miles's vi: the Synth lowers its third, the cue and the note say "Em")]
export const PROGS = [['off','Off',[0]],['4','Root ↔ 4th',[0,5]],['5','Root ↔ 5th',[0,7]],['6','Root ↔ 6th',[0,9]],
  ['iv','I – IV – V – I',[0,5,7,0]],['mn','Moon',[0,5,4,5],0,[0,0,1,0]],['mi','Miles',[0,9,5,0],0,[0,1,0,0]],['bl','12-bar blues',[0,0,0,0,5,5,0,0,7,5,0,0],1],
  ['ch','Chromatic up',[0,1,2,3,4,5,6,7,8,9,10,11]],['ub','Up and back',[0,1,2,3,4,5,4,3,2,1]],['ld','Ladder',[0]],['c4','Circle of 4ths',[0,5,10,3,8,1,6,11,4,9,2,7]],['x','Custom',[0]]];
// The named progressions' chords in numerals (the menu says only the name; the note spells it out)
const NUMERALS = { mn:'I – IV – iii – IV', mi:'I – vi – IV – I' };
// ---- chord qualities (2026-12-11, David: "more types of chords (7th, major and minor 7th, 9th, etc)"): a code letter
//      (none for major; never a, b or a digit, which are roots), the chart suffix, the chord's tones in half steps
//      above the root (root, 3rd or its stand-in, 5th, then a 6th/7th and a 9th), the spoken name, and its menu group.
//      Fourteen: the triads (with sus), the four sevenths a lead sheet is mostly made of plus m7♭5 and dim7, the 6th,
//      and three ninths. A chord's tones are what every picture lights; the Synth plays them as harmonics (synth.js). ----
export const CHORDS = [
  ['',  '',     [0,4,7],       'major',            'Triads'], ['m', 'm',    [0,3,7],       'minor',            'Triads'],
  ['o', 'dim',  [0,3,6],       'diminished',       'Triads'], ['w', 'sus2', [0,2,7],       'sus 2',            'Triads'],
  ['s', 'sus4', [0,5,7],       'sus 4',            'Triads'],
  ['d', '7',    [0,4,7,10],    'seventh',          'Sevenths'], ['j', 'maj7', [0,4,7,11],  'major seventh',    'Sevenths'],
  ['n', 'm7',   [0,3,7,10],    'minor seventh',    'Sevenths'], ['h', 'm7♭5', [0,3,6,10],  'half-diminished',  'Sevenths'],
  ['v', 'dim7', [0,3,6,9],     'diminished seventh','Sevenths'], ['x', '6',    [0,4,7,9],   'sixth',            'Sevenths'],
  ['k', '9',    [0,4,7,10,14], 'ninth',            'Ninths'],  ['l', 'maj9', [0,4,7,11,14], 'major ninth',     'Ninths'],
  ['p', 'm9',   [0,3,7,10,14], 'minor ninth',      'Ninths']];
export const chordOf = q => CHORDS.find(c => c[0] === (q === true ? 'm' : q || '')) || CHORDS[0];
export const qualOf = q => chordOf(q)[0];                                // true (an old "minor") → 'm', false → ''
export const chordSuffix = q => chordOf(q)[1];
export const minorThird = q => chordOf(q)[2][1] === 3;
// The pitch classes of a chord on root pc (root first)
export const chordPcs = (root, q) => chordOf(q)[2].map(i => (root + i) % 12);
// Each tone's degree as a chart writes it (1 ♭3 5 ♭7 9 …) and its kind for the pictures: r root, 3 (or sus), 5, 7 (6th/7th), 9
const DEGS = { 0:'1', 2:'2', 3:'♭3', 4:'3', 5:'4', 6:'♭5', 7:'5', 9:'6', 10:'♭7', 11:'7', 14:'9' };
export const chordDegs = q => { const iv = chordOf(q)[2]; return iv.map((i, k) => ({ lab: chordOf(q)[0] === 'v' && k === 3 ? '♭♭7' : DEGS[i], kind: ['r','3','5','7','9'][k] })); };
const QCODES = CHORDS.map(c => c[0]).join('');
const STEP_RE = new RegExp(`[0-9ab][${QCODES}]?`, 'g');
export const stepsOf = str => (String(str || '').match(STEP_RE) || []);
// ---- a progression of your own (S.pcust, the 'x' row above): one chord a step, written as the root in half steps
//      above the key (0–9, a, b) with its quality's letter after it (CHORDS: m minor, d 7, j maj7, n m7 …): "2n7d0j" is
//      ii7 – V7 – Imaj7, "09m50" I – vi – IV – I. Up to 12 steps (a 12-bar blues fits); a chord repeated simply lasts
//      longer. The first step is where the count-in sits. → [[offset, quality code], …] ----
export const PMAX = 12;
export const chordSteps = (g = S) => (stepsOf(g.pcust).length ? stepsOf(g.pcust) : ['0']).slice(0, PMAX).map(s => [parseInt(s[0], 12), s.slice(1)]);
export const stepsString = steps => steps.map(([o, q]) => o.toString(12) + qualOf(q)).join('');
// Custom starts from the progression that was showing, as Click's Custom grid starts from its pattern
export const seedChords = code => { const p = progOf(code); return ['off','ld','x'].includes(p[0]) || p[2].length > PMAX ? '0' : stepsString(p[2].map((o, i) => [o, p[4] && p[4][i] ? 'm' : ''])); };
// ---- a name of your own (S.pname) keeps the progression on this phone: the list below is every named one, shown in
//      the Moves menu under "Yours". The name travels in the link (px09m50~Blue_Moon), so a shortcut or a shared link
//      brings its progression along; the chords are steps above the key, so a kept one plays in any key.
//      Letters, digits, spaces and a little punctuation, up to 20 characters. ----
export const NMAX = 20, KMAX = 40;
export const cleanName = s => String(s || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '’\-–.,!()♭♯]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NMAX).trim();
const KEPT = 'backtrack-chords', sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
let kept = null;                                        // [{ n: name, c: chords (as S.pcust), b: bars a chord }], oldest first
export function keptList(){
  if(kept) return kept;
  kept = [];
  try{ for(const e of JSON.parse(localStorage.getItem(KEPT) || '[]') || []){
    const n = cleanName(e && e.n), c = stepsOf(e && e.c).slice(0, PMAX).join('');
    if(n && c && !kept.some(k => sameName(k.n, n)) && kept.length < KMAX) kept.push({ n, c, b: PBARS.includes(String(e.b)) ? String(e.b) : '4' });
  } }catch(e){}
  return kept;
}
const keptWrite = () => { try{ localStorage.setItem(KEPT, JSON.stringify(kept)); }catch(e){} };
export const keptFind = name => keptList().find(k => sameName(k.n, name || '')) || null;
// Keep the progression showing under its name (new, or the latest version of one already kept). False when the list is full.
export function keepChords(g = S){
  if(progCode(g) !== 'x' || !g.pname) return false;
  const k = keptFind(g.pname), e = { n: g.pname, c: g.pcust || '0', b: g.pbars };
  if(k) Object.assign(k, e); else { if(keptList().length >= KMAX) return false; kept.push(e); }
  keptWrite(); return true;
}
export function renameKept(old, name){ const k = keptFind(old); if(k){ k.n = name; keptWrite(); } return !!k; }
// Forget one: returns what it was and where it sat, for the toast's "Keep it"
export function forgetKept(name){
  const i = keptList().findIndex(k => sameName(k.n, name || '')); if(i < 0) return null;
  const [entry] = kept.splice(i, 1); keptWrite(); return { entry, i };
}
export function restoreKept({ entry, i }){ if(keptFind(entry.n) || keptList().length >= KMAX) return false; kept.splice(Math.min(i, kept.length), 0, entry); keptWrite(); return true; }
const ROMAN = ['I','♭II','II','♭III','III','IV','♯IV','V','♭VI','VI','♭VII','VII'];
// The numeral as a chart writes it: lower case for a minor 3rd, then the quality (V7, Imaj7, ii7, viiø7, vii°7, Isus4)
const NUMSUF = { o:'°', h:'ø7', v:'°7', n:'7', p:'9' };
export const numeral = (off, q = '') => { const c = chordOf(q); return (minorThird(c[0]) ? ROMAN[off].toLowerCase() : ROMAN[off]) + (NUMSUF[c[0]] ?? (c[0] === 'm' ? '' : c[1])); };
export const PBARS = ['1','2','4','8'];
// The tuning: the phone's own setting (like the volumes), for every mode. A = 440, 442 or 432: the Wash plays at a4/440
// (432 is 1.818 % slower, −31.8 cents) and every synthesized tone (cues, hum, reference tones) is scaled the same way.
// Matched (Setup ▸ Drone ▸ Sing ▸ Tune A to it, 2026-12-11): any A from 400 to 480 Hz in tenths, from a note your instrument
// plays; the last one is kept (S.a4mine) so the menus can offer it beside the three.
export const TUNINGS = ['440','442','432'];
export const tuningOk = v => TUNINGS.includes(v) || (/^\d{3}(\.\d)?$/.test(v) && +v >= 400 && +v <= 480 && String(+v) === v);
export const a4Of = hz => String(Math.round(Math.min(480, Math.max(400, hz)) * 10) / 10);
export const tuning = () => +S.a4 / 440;
export const tuningTag = () => S.a4 === '440' ? '' : ` · A=${S.a4}`;
const WASH_UP = ['Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B','C'];   // the Wash recordings, low to high: D♭2 … C3
// ---- the ladder: the drone climbs a scale a step at a time to the top of a span, and comes back down to where it
//      started. A generated progression ('ld'), in Groove's Drone ▸ Moves, from one definition:
//      the scale's degrees up to the span, then back, home once a round. ----
// A row: code, menu label, the steps in semitones, and for the scales of the major scale's notes (the modes) where home
// sits in its parent major (Dorian starts on its 2nd: 2). The parent gives the signature, the spelling and the solfège.
export const LSCALES = [['c','Half steps',[0,1,2,3,4,5,6,7,8,9,10,11,12]],['maj','Major scale',[0,2,4,5,7,9,11,12],0],['min','Minor scale',[0,2,3,5,7,8,10,12],9],
  ['pen','Pentatonic',[0,2,4,7,9,12],0],['wt','Whole steps',[0,2,4,6,8,10,12]],
  ['lyd','Lydian',[0,2,4,6,7,9,11,12],5],['mix','Mixolydian',[0,2,4,5,7,9,10,12],7],['dor','Dorian',[0,2,3,5,7,9,10,12],2],['phr','Phrygian',[0,1,3,5,7,8,10,12],4]];
export const MODES = ['lyd','mix','dor','phr'];
// How far home sits above its parent major (Dorian: 2, minor: 9); 0 for the rest. A ladder only.
export const modeShift = (g = S) => progCode(g) === 'ld' ? lscale(g)[3] || 0 : 0;
// The parent major's key id (D Dorian: C)
export const parentKey = (g = S, k = g.key) => CHROMA[(CHROMA.indexOf(k) - modeShift(g) + 12) % 12];
export const modeWord = (g = S) => progCode(g) !== 'ld' ? 'major' : g.lscale === 'min' ? 'minor' : MODES.includes(g.lscale) ? lscale(g)[1] : 'major';
export const LSPANS = [['3','a 3rd',4],['4','a 4th',5],['5','a 5th',7],['8','an octave',12]];
const lscale = g => LSCALES.find(x => x[0] === g.lscale) || LSCALES[0];
// The top of the ladder in semitones: the span's note in the scale (a minor scale's 3rd is 3), or 0 when the scale
// has no such note (a pentatonic has no 4th).
export function ladderTop(g = S, span = g.lspan){
  const d = lscale(g)[2], sp = LSPANS.find(x => x[0] === span) || LSPANS[2];
  return d.includes(sp[2]) ? sp[2] : sp[0] === '3' && d.includes(3) ? 3 : sp[0] === '4' && d.includes(6) && d.includes(7) ? 6 : 0;   // Lydian's 4th is raised
}
export const ladderSpans = (g = S) => LSPANS.filter(x => ladderTop(g, x[0]) > 0);
export function ladderOffs(g = S){
  const top = ladderTop(g) || 7, up = lscale(g)[2].filter(x => x <= top);
  return [...up, ...up.slice(1, -1).reverse()];
}
// How far above home a ladder stands in bar `bar`, in semitones (0 without a ladder, and in the count-in).
export const ladderOff = (bar, g = S) => { if(progCode(g) !== 'ld' || bar < 0) return 0; const o = ladderOffs(g); return o[Math.floor(bar / progEvery(g)) % o.length]; };
// Whether a ladder is on its way down in bar `bar` (the top and home count as going up)
export const ladderDown = (bar, g = S) => { if(progCode(g) !== 'ld' || bar < 0) return false; const o = ladderOffs(g);
  return Math.floor(bar / progEvery(g)) % o.length > o.indexOf(Math.max(...o)); };
// Which progression a setup (S or a take) plays: Groove's own; none in Noise.
export const progCode = (g = S) => g.mode === 'noise' ? 'off' : g.prog || 'off';
export const progOf = (code = progCode(S)) => PROGS.find(p => p[0] === code) || PROGS[0];
export const progOffs = (g = S) => progCode(g) === 'ld' ? ladderOffs(g) : progCode(g) === 'x' ? chordSteps(g).map(s => s[0]) : progOf(progCode(g))[2];
const progQual = g => progCode(g) === 'x' ? chordSteps(g).map(s => s[1]) : (progOf(progCode(g))[4] || []).map(m => m ? 'm' : '');   // each step's quality
// bars per step
export const progEvery = (g = S) => progOf(progCode(g))[3] || +g.pbars || 4;
// The drone in bar `bar` (any context: S or a take): the step's pitch class in the octave nearest home, within B1 … D3
// (index −2 … 13 here: the D♭2 recording pitch-shifted down one or two half steps for C2 and B1, the top C up one or
// two for D♭3 and D3; a tie, the tritone, takes the lower). Up and back walks a 4th up and back, or down and back from
// the top keys (B♭, B, C: no room above), so every move is a half step. The count-in (bars below 0) is the first step:
// home, in every progression but one of your own that starts on another chord.
// → { key (the recording), rate (its pitch shift), note (the pitch class, a KEYS id) }
const LO = -2, HI = 13;
// Is the chord on this bar minor? (the count-in is the first step)
export const progChord = (bar, g = S) => { const q = progQual(g); return q && q.length ? q[bar < 0 ? 0 : Math.floor(bar / progEvery(g)) % q.length] || '' : ''; };
export const progMinor = (bar, g = S) => minorThird(progChord(bar, g));
// Does your progression spell any chord beyond a triad (a 6th, 7th or 9th)? Then the Synth plays what each step says: a
// voice for the 7th that doubles the root on a triad, and one for the 9th that doubles the 5th (synthChord).
export const spellsExt = (g = S) => progCode(g) === 'x' && chordSteps(g).some(s => chordOf(s[1])[2].length > 3);
// The chord in bar `bar` as the Synth tunes its harmonics (synth.js ratioOf): half steps for the 3rd, 5th, 7th and 9th
// roles; null leaves that harmonic as the series has it (the Seventh notes' harmonic 7 on a plain triad, as always).
export function synthChord(bar, g = S){
  const q = progChord(bar, g), iv = chordOf(q)[2], ext = spellsExt(g);
  return { t: iv[1], f: iv[2], s: iv.length > 3 ? iv[3] : ext ? 0 : null, n: iv.length > 4 ? iv[4] - 12 : ext ? iv[2] : null };
}
// Does the drone sound a third? The Synth with harmonic 5 or 10 (Major, Seventh), or any Synth once your chords have
// 7ths, 6ths or 9ths (playedNotes adds the third); the Wash and the Shruti box alone are root and fifth.
export const hasThird = (g = S) => g.dsrc === 'synth' && [4, 9].some(i => levelsOf(playedNotes(g))[i] > 0);
// The harmonics the Synth plays (S or a take): its Notes, made sure of the chord when your chords go past a triad.
// A 6th/7th chord needs its 3rd (harmonic 5 or 10) and its 7th (harmonic 7 or 14), a 9th chord harmonic 9 too; any
// of those missing or drawn faint is raised to 0.6 of the loudest note above the root (−4.4 dB), never lowered. So
// G7 sounds G B D F whatever the Notes are (Shruti box, a custom set), and a 7th drawn at 4 of 15 isn't lost.
// (Dec 11, David: "I'm not hearing the 7th": with his notes 1–4 nothing was added, and his own 7th sat at 4.)
export function playedNotes(g = S){
  if(!spellsExt(g)) return g.snotes;
  const w = levelsOf(g.snotes), st = chordSteps(g), lv = .6 * Math.max(...w.slice(1));
  if(!(lv > 0)) return g.snotes;
  const lift = (a, b) => { if(Math.max(w[a], w[b]) < lv) w[w[b] > w[a] ? b : a] = lv; };
  lift(4, 9);                                                     // the 3rd: harmonic 5 (or 10, if that's the one drawn)
  if(st.some(s => chordOf(s[1])[2].length > 3)) lift(6, 13);      // the 7th (or 6th): harmonic 7 (or 14)
  if(st.some(s => chordOf(s[1])[2].length > 4) && w[8] < lv) w[8] = lv;   // the 9th: harmonic 9
  return hexOf(w);
}
const walksDown = g => progCode(g) === 'ub' && WASH_UP.indexOf(g.key) + 5 > HI;
// A ladder climbs straight up from home (no folding into the octave nearest home). The Wash can play it when its top
// fits under D3; the Synth plays any (its pitch is a frequency, with no range).
export const ladderFits = (g = S) => WASH_UP.indexOf(g.key) + (ladderTop(g) || 7) <= HI;
const recOf = idx => ({ key: idx > 11 ? 'C' : idx < 0 ? 'Db' : WASH_UP[idx], rate: idx > 11 ? Math.pow(2, (idx - 11) / 12) : idx < 0 ? Math.pow(2, idx / 12) : 1 });
// ---- a routine's key walk (Arrive in a key): home steps a half step at a time, every R.every bars, from offset R.from
//      to R.to (semitones from g.key); a progression rides on the walking home. R comes from the session's timeline
//      (tl.routine) or a take. The count-in is where the walk starts. ----
export const walkOff = (bar, R) => { if(!R) return 0; if(bar < 0 || R.to === R.from) return R.from; return R.from + Math.sign(R.to - R.from) * Math.min(Math.floor(bar / R.every), Math.abs(R.to - R.from)); };
export function droneAt(bar, g = S, R = null){
  const code = progCode(g), offs = progOffs(g), h = WASH_UP.indexOf(g.key) + walkOff(bar, R);
  let off = offs[bar < 0 ? 0 : Math.floor(bar / progEvery(g)) % offs.length];
  if(walksDown(g)) off = -off;
  const pc = ((h + off) % 12 + 12) % 12;
  if(code === 'ld' && (g.dsrc === 'synth' || ladderFits(g))){        // straight up: within the Wash's range, or the synth beyond it
    const i = h + off, hc = Math.max(LO, Math.min(HI, i)), r = recOf(hc);
    return { key: r.key, rate: r.rate * Math.pow(2, (i - hc) / 12), note: WASH_UP[pc] };
  }
  const idx = [pc - 12, pc, pc + 12].filter(i => i >= LO && i <= HI).reduce((a, b) => Math.abs(b - h) < Math.abs(a - h) ? b : a);
  return { ...recOf(idx), note: WASH_UP[pc] };
}
// The walk a setup asks for: semitones from the key to the key to arrive in, the shorter way round (a tie goes down),
// unless that way leaves the Wash's range (B1 … D3), in which case the other. 0 when there is nowhere to go.
export function walkOf(g = S){
  if(!g.tokey || g.tokey === g.key || !WASH_UP.includes(g.tokey)) return 0;
  const h = WASH_UP.indexOf(g.key), up = ((WASH_UP.indexOf(g.tokey) - h) % 12 + 12) % 12, down = up - 12;
  const pick = up < -down ? up : down, other = pick === up ? down : up, fits = o => h + o >= LO && h + o <= HI;
  return fits(pick) ? pick : fits(other) ? other : pick;
}
// The recordings a walk passes through (to fetch them ahead).
export function walkKeys(g = S){
  const to = walkOf(g), h = WASH_UP.indexOf(g.key), keys = [];
  for(let i = 0; i <= Math.abs(to); i++) keys.push(recOf(h + Math.sign(to) * i).key);
  return keys;
}
// Where a Groove routine arrives, in words: "to 60 bpm in E", "to E", "to 60 bpm", "" (nowhere).
export function arriveLine(g = S){
  const t = g.tobpm && +g.tobpm !== +g.bpm ? `${g.tobpm} bpm` : '', k = g.tokey && g.tokey !== g.key ? keyLabel(g.tokey) : '';
  return t && k ? `to ${t} in ${k}` : t ? `to ${t}` : k ? `to ${k}` : '';
}
export const glideDir = (g = S) => g.tobpm && +g.tobpm !== +g.bpm ? Math.sign(+g.tobpm - +g.bpm) : 0;
// A session length in words: "20 min", "8 loops", "12 cycles", "until 7:30 PM". '@HH:MM' ends at that time of day.
export const untilLabel = len => { const d = new Date(); d.setHours(+len.slice(1, 3), +len.slice(4, 6), 0, 0); return 'until ' + d.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' }); };
export const lenLabel = (len = S.len) => len === '0' ? 'Off' : len[0] === '@' ? untilLabel(len) : len[0] === 'l' ? `${len.slice(1)} loops` : len[0] === 'c' ? `${len.slice(1)} cycles` : `${len} min`;
// The time of day a '@HH:MM' length ends at, as a timestamp: today, or tomorrow if that time has (all but) passed.
export function untilMs(len, now = Date.now()){
  const d = new Date(now); d.setHours(+len.slice(1, 3), +len.slice(4, 6), 0, 0);
  if(d.getTime() < now + 20000) d.setDate(d.getDate() + 1);
  return d.getTime();
}
// Solfège, movable do. The chromatic syllables rise going up (Di Ri Fi Si Li) and fall coming down (Te Le Se Me Ra);
// the major scale's own notes are the same in both. Major and pentatonic: Do = the pitch the ladder starts from. Minor
// is la-based (David's choice, 2026-11-17), and so are the modes, each from its own syllable of the parent major:
// Dorian from Re, Phrygian from Mi, Lydian from Fa, Mixolydian from Sol (so the half steps stay Mi–Fa and Ti–Do).
// Half steps and whole steps sing the chromatic syllables (whole steps: Do Re Mi Fi Si Li Do, down Do Te Le Se Mi Re Do).
export const SOL_UP = ['Do','Di','Re','Ri','Mi','Fa','Fi','Sol','Si','La','Li','Ti'], SOL_DN = ['Do','Ra','Re','Me','Mi','Fa','Se','Sol','Le','La','Te','Ti'];
export const solfa = (off, g = S, down = false) => progCode(g) !== 'ld' ? '' : (down ? SOL_DN : SOL_UP)[(((off + modeShift(g)) % 12) + 12) % 12];
export const ladderSyl = (bar, g = S) => solfa(ladderOff(bar, g), g, ladderDown(bar, g));
// A chord's root as a syllable in the key (movable do): the step's offset, with the numerals' chromatic roots
// (♭II Ra, ♭III Me, ♯IV Fi, ♭VI Le, ♭VII Te), so the syllable always agrees with the numeral and the chord's name
// (the chromatic progression's D♭ is ♭II, Ra). A ladder's step its own way (ladderSyl): Di Ri going up. '' with no progression.
export function stepSyl(bar, g = S){
  const code = progCode(g); if(code === 'off') return '';
  if(code === 'ld') return ladderSyl(bar, g);
  const offs = progOffs(g), i = bar < 0 ? 0 : Math.floor(bar / progEvery(g)) % offs.length, off = offs[i];
  return SOL_NUM[(((walksDown(g) ? -off : off) % 12) + 12) % 12];
}
const SOL_NUM = ['Do','Ra','Re','Me','Mi','Fa','Fi','Sol','Le','La','Te','Ti'];
// Solfège on the drone (Vowel ▸ Solfège): the syllable bar b sings, and where a new one starts. A step's syllable
// (stepSyl: a ladder's, or a chord root's), Do with no progression. A syllable starts on the session's first bar and on
// every bar whose drone or syllable differs from the bar before (a chord held four bars is sung once). R: the walk.
export const sylOf = (bar, g = S) => stepSyl(bar, g) || 'Do';
export function sylOnset(bar, g = S, R = null, first = 0){
  if(bar < first) return '';
  const s = sylOf(bar, g); if(bar === first) return s;
  const a = droneAt(bar, g, R), p = droneAt(bar - 1, g, R);
  return a.key !== p.key || Math.abs(a.rate - p.rate) > 1e-6 || s !== sylOf(bar - 1, g) ? s : '';
}
// Your own syllables (Vowel ▸ Your syllables, 2026-12-17, David: "ma me mi mo mu" a beat, "nah" on every step of a scale).
// A beat: one syllable a felt beat, round and round from the session's first bar, whatever the drone does. A step: one
// syllable wherever the drone moves (sylOnset's steps; every bar with no progression), the pattern going on one a step.
// sylsIn(bar, …, tl) → [{ syl, at: seconds after the bar line, room: the time since the one before }] for groove.js and
// render.js; sylAt(bar, …) the syllable sounding in a bar (for its vowel while held). Solfège is one at the bar line.
let stepMemo = null;
function stepIndex(bar, g, R, first){                                  // how many steps start before `bar`
  const off = progCode(g) === 'off';
  if(off) return bar - first;
  const sig = [first, g.prog, g.pbars, g.pcust, g.key, g.lscale, g.lspan, g.mode, R ? JSON.stringify(R) : ''].join('|');
  let m = stepMemo && stepMemo.sig === sig && stepMemo.bar <= bar ? stepMemo : { sig, bar:first, n:0 };
  for(let b = m.bar; b < bar; b++) if(sylOnset(b, g, R, first)) m = { sig, bar:b + 1, n:m.n + 1 };
  m = { sig, bar, n:m.n }; stepMemo = m; return m.n;
}
const stepStarts = (bar, g, R, first) => bar === first || progCode(g) === 'off' || !!sylOnset(bar, g, R, first);
export function sylsIn(bar, g, R, first, tl){
  if(bar < first || g.vowel === '0') return [];
  if(g.vowel === 'sol'){ const syl = sylOnset(bar, g, R, first); return syl ? [{ syl, at:0, room: tl.barSecOf(Math.max(bar - 1, first)) }] : []; }
  if(g.vowel !== 'pat') return [];
  const P = patOf(g.vpat); if(!P.length) return [];
  if(g.vper === 's'){
    if(!stepStarts(bar, g, R, first)) return [];
    return [{ syl: P[stepIndex(bar, g, R, first) % P.length], at:0, room: tl.barSecOf(Math.max(bar - 1, first)) }];
  }
  const M = tl.meter, nb = M.beats.length, ps = tl.pulseSecOf(bar), out = []; let q = 0;
  for(let j = 0; j < nb; j++){
    const room = (j ? M.beats[j - 1] : M.beats[nb - 1]) * (j ? ps : tl.pulseSecOf(Math.max(bar - 1, first)));
    out.push({ syl: P[((bar - first) * nb + j) % P.length], at: q * ps, room }); q += M.beats[j];
  }
  return out;
}
export function sylAt(bar, g, R, first){
  if(g.vowel !== 'pat') return sylOf(bar, g);
  const P = patOf(g.vpat); if(!P.length) return 'ah';
  if(bar < first) return P[0];
  if(g.vper === 's'){ const n = stepIndex(bar, g, R, first) + (stepStarts(bar, g, R, first) ? 1 : 0); return P[Math.max(0, n - 1) % P.length]; }
  return P[0];   // a beat: the bar's own first syllable is sung on its downbeat; holding one vowel till then is enough
}   // as the numerals: I ♭II II ♭III III IV ♯IV V ♭VI VI ♭VII VII
// A ladder's notes, spelled for its key: sharps from the sharp keys (A major: C♯, not D♭), flats from the rest.
// A minor ladder or a mode reads its parent major's signature (G minor: B♭, not A♯; E Phrygian: no sharps).
const SHARPN = { Db:'C♯', Eb:'D♯', Gb:'F♯', Ab:'G♯', Bb:'A♯' };
// With note names set to Sharps, Flats or Both, the setting's names instead.
// Half steps and whole steps spell the notes outside the key as they're sung: sharps going up (Di, C♯), flats coming
// down (Ra, D♭), so the name and the syllable agree.
export const outOfKey = (off, g = S) => ![0,2,4,5,7,9,11].includes((((off + modeShift(g)) % 12) + 12) % 12);
export const ladNote = (g, off, down = false) => { const id = WASH_UP[(((WASH_UP.indexOf(g.key) + off) % 12) + 12) % 12];
  if(S.acc !== 'key') return keyLabel(id);
  if(['c','wt'].includes(g.lscale) && outOfKey(off, g)) return down ? plain(id) : SHARPN[id] || plain(id);
  return ['G','D','A','E','B'].includes(parentKey(g)) && SHARPN[id] ? SHARPN[id] : plain(id); };   // a minor or modal ladder: its parent major's
const noteFrom = (g, off) => keyLabel(WASH_UP[(((WASH_UP.indexOf(g.key) + off) % 12) + 12) % 12]);
// A note's name by its degree in the major key (III in A is C♯, ♭VII in A is G, IV in F is B♭). A name that would
// need a double accidental, or C♭ F♭ E♯ B♯, takes the plain one (IV in G♭ reads B). Note names set to Sharps or Flats
// name every chord that way instead (Moon in A, Flats: D♭m); Both keeps the key's spelling (a chord can't be "C♯/D♭m").
const LETTER = 'CDEFGAB', LPC = [0,2,4,5,7,9,11], DEGREE = [0,1,1,2,2,3,3,4,5,5,6,6];
export const degName = (off, g = S) => {
  off = ((off % 12) + 12) % 12;
  const pc = (CHROMA.indexOf(g.key) + off) % 12;
  if(S.acc === 'sharp' || S.acc === 'flat') return keyLabel(CHROMA[pc]);
  const li = (LETTER.indexOf(plain(g.key)[0]) + DEGREE[off]) % 7, acc = ((pc - LPC[li] + 18) % 12) - 6;
  const nm = LETTER[li] + (acc === 1 ? '♯' : acc === -1 ? '♭' : '');
  return Math.abs(acc) > 1 || ['C♭','F♭','E♯','B♯'].includes(nm) ? plain(CHROMA[pc]) : nm;
};
// A chord's name in the major-key progressions (I – IV – V, Moon, Miles, your own): spelled for the key (Moon in A: C♯m, not D♭m)
export const chordLabel = (id, g = S, q = '') =>
  (['iv','mn','mi','x'].includes(progCode(g)) || qualOf(q) ? degName(CHROMA.indexOf(id) - CHROMA.indexOf(g.key), g) : keyLabel(id)) + chordSuffix(q);
// Your own progression, as names ("C", "Am") and numerals ("I", "vi"); short: its own name, else the numerals up to four chords, then a count
export const chordNames = (g = S) => chordSteps(g).map(([o, q]) => degName(o, g) + chordSuffix(q));
export const chordNumerals = (g = S) => chordSteps(g).map(([o, q]) => numeral(o, q));
const ownShort = g => { if(g.pname) return g.pname; const n = chordNumerals(g); return n.length <= 4 ? n.join('–') : `${n.length} chords`; };   // its name, once it has one
// What the drone does, in words: the album and guide line ("Wash C ↔ F"), the glance row's caption ("↔ F · every 4"),
// and Setup's note under the menus ("C → F → C → F, a move every 4 bars").
export function droneLine(g = S, k = keyLabel(g.key)){
  const p = progOf(progCode(g)), w = droneWord(g);
  return p[0] === 'off' ? `${w} in ${k}` : p[0] === 'x' ? `${w}: ${ownShort(g)} in ${k}` : p[2].length === 2 ? `${w} ${k} ↔ ${noteFrom(g, p[2][1])}` : p[0] === 'iv' ? `${w}: I–IV–V in ${k}` : NUMERALS[p[0]] ? `${w}: ${p[1]} in ${k}`
    : p[0] === 'bl' ? `${w}: 12-bar blues in ${k}` : p[0] === 'ch' ? `${w}: chromatic from ${k}`
    : p[0] === 'ld' ? `${w}: ${ladderWords(g)} from ${k}`
    : p[0] === 'ub' ? `${w}: ${walksDown(g) ? 'down' : 'up'} and back from ${k}` : `${w}: circle of 4ths from ${k}`;
}
// "up a 5th and back" (half steps), "up a major scale to the 5th and back"
export function ladderWords(g = S){
  const sp = (LSPANS.find(x => x[0] === g.lspan) || LSPANS[2])[1], sc = lscale(g);
  return sc[0] === 'c' ? `up ${sp} and back` : `${MODES.includes(sc[0]) ? sc[1] : sc[1].toLowerCase()} up ${sp} and back`;
}
// How long a ladder's step lasts, in words: "every bar", "every 2 bars"
export const ladderEvery = (g = S) => `every ${progEvery(g) === 1 ? 'bar' : progEvery(g) + ' bars'}`;
export function progShort(g = S){
  const p = progOf(progCode(g)), every = ` · every ${progEvery(g)}`;
  if(p[0] === 'ld') return `${ladderWords(g)} · ${ladderEvery(g)}`;
  return p[0] === 'off' ? '' : p[0] === 'x' ? ownShort(g) + every : p[2].length === 2 ? `↔ ${noteFrom(g, p[2][1])}${every}` : p[0] === 'iv' ? `I–IV–V${every}` : NUMERALS[p[0]] ? `${p[1]}${every}`
    : p[0] === 'bl' ? '12-bar blues' : p[0] === 'ch' ? `chromatic${every}` : p[0] === 'ub' ? `${walksDown(g) ? 'down' : 'up'} and back${every}` : `circle of 4ths${every}`;
}
export function progNote(g = S){
  const p = progOf(progCode(g)), n = progEvery(g), ns = p[2].map((o, i) => chordLabel(WASH_UP[(((WASH_UP.indexOf(g.key) + o) % 12) + 12) % 12], g, !!(p[4] && p[4][i]))), every = `, a move every ${n === 1 ? 'bar' : n + ' bars'}`;
  if(p[0] === 'off') return '';
  if(p[0] === 'x') return chordNames(g).join(' → ');                  // (the Drone panel's button to the Chords editor)
  if(p[0] === 'ld'){ const offs = ladderOffs(g), up = offs.slice(0, offs.length / 2 + 1).map(o => ladNote(g, o));
    const fold = g.dsrc !== 'synth' && !ladderFits(g);
    const oct = offs[up.length - 1] === 12, list = up.length > 6 ? up.slice(0, 3).join(', ') + ' … ' + (oct ? 'the ' + up[0] + ' above' : up[up.length - 1]) : up.join(', ');
    const syl = offs.slice(0, up.length).map(o => solfa(o, g)), dn = offs.slice(up.length - 1).concat(0).map(o => solfa(o, g, true));
    const chrom = syl.join() !== dn.slice().reverse().join(), short = a => a.length > 8 ? a.slice(0, 3).join(', ') + ' … ' + a[a.length - 1] : a.join(', ');
    const sung = ` The cue names each step in solfège: ${chrom ? short(syl) + ' going up, ' + short(dn) + ' coming down' : syl.join(', ')}.`;
    return `${list}, then back down to ${up[0]}, a move ${ladderEvery(g)}.${sung}${fold ? ' The Wash has no room to climb that far from ' + up[0] + ', so it drops an octave on the way; the Synth climbs straight.' : ''}`; }
  if(p[0] === 'ub'){ const d = walksDown(g), ws = [0, 1, 2, 3, 4, 5].map(o => noteFrom(g, d ? -o : o));
    return `${ws.join(', ')}, then back ${d ? 'up' : 'down'} to ${ws[0]}${every}. A half step each move${d ? ' (no room above ' + ws[0] + ', so it walks down)' : ''}.`; }
  if(p[0] === 'bl') return `${ns.slice(0, 4).join(' ')} · ${ns.slice(4, 8).join(' ')} · ${ns.slice(8).join(' ')}, one chord a bar, then round again.`;
  if(p[2].length === 12) return `${ns.slice(0, 4).join(', ')} … ${ns[11]}, then home${every}. Each note sits in the octave nearest ${ns[0]}.`;
  return `${(p[2].length === 2 ? [...ns, ...ns] : ns).join(' → ')}${NUMERALS[p[0]] ? ` (${NUMERALS[p[0]]})` : ''}${every}. Each note sits in the octave nearest ${ns[0]}.`;   // the menu says only the name
}
// fxc / fxr / fxd: the backing's effects (fx.js): compression, the reverb's room, the echo's length; each layer's amounts are fx.js LAYERS.
// sound: the drum loop, or the click alone at any tempo. meter/group: pulses per bar and their grouping (click only;
// the loops are 4/4). click: the pattern code (see PATTERNS); csub/cells: the custom grid. ramp: 'step-every-cap'.
// len: a session length ('0', minutes, 'l8' loops, 'c20' cycles). count: what the beats view writes in its cells.
// beat / kit: a drum machine's beat on the click's timeline (machine.js; '' = none) and the machine that plays it.
// tobpm / tokey: where a session with a length arrives (Setup ▸ Practice ▸ Tempo ramp ▸ Over the session): '' keeps.
// nlay: Noise under the groove (the Desk's Noise tab and its Mixer fader): '1' plays the noise fields below with it.
export const DEFAULTS = {...FXDEFAULTS, nlay:'0', beat:'', kit:'808', prog:'off', pbars:'4', pcust:'', pname:'', lscale:'c', lspan:'5', bars:'16', countin:'1', drop:'0-0', click:'off', wash:'on', fine:'0', sound:'drums', meter:'4', group:'', csub:'2', cells:'', ramp:'0', len:'0', count:'off', tobpm:'', tokey:'', bass:'off', arp:'off', arate:'8', aoct:'1', vowel:'0', vf:'', vpat:'ma me mi mo mu', vper:'b'};
// Classical terms by tempo, matching the grooves' column (60 Largo · 72 Adagio · 88/96 Andante · 108 Moderato · 120/128 Allegro).
export const TERMS = [[40,'Largo'],[66,'Adagio'],[76,'Andante'],[108,'Moderato'],[120,'Allegro'],[156,'Vivace'],[176,'Presto'],[200,'Prestissimo']];
export function termFor(bpm){ let i = 0; while(i + 1 < TERMS.length && bpm >= TERMS[i + 1][0]) i++; return { name:TERMS[i][1], lo:TERMS[i][0], hi: i + 1 < TERMS.length ? TERMS[i + 1][0] - 1 : 240 }; }
// Click patterns: code, label in x/4, label in x/8 (null = not offered there: the meter's pulse is already the eighth).
// The feels (s t v d r) are named rhythm skeletons; they, like the backbeat, live only in some meters (ONLY).
export const PATTERNS = [['off','Off','Off'],['1','Quarters','Beats'],['2','Eighths','Eighths'],['3','Triplets',null],['4','Sixteenths','Sixteenths'],['b','Backbeat',null],['o','Off-beats',null],['c','Custom','Custom'],
                         ['s','Shuffle',null],['t','Tresillo 3+3+2',null],['v','Son clave 3-2',null],['d','One drop',null],['r','Train beat',null]];
export const FEELS = ['s','t','v','d','r'];
const ONLY = { b:[2,4], t:[2,4], v:[4], d:[4], r:[4] };
export const patternOk = (code, M) => { const p = PATTERNS.find(x => x[0] === code); return !!p && !!(M.compound ? p[2] : p[1]) && (!ONLY[code] || ONLY[code].includes(M.top)); };
export const RAMPS = [['0','Off'],['1-4','+1 every 4'],['2-8','+2 every 8'],['4-8','+4 every 8']];   // bpm every N bars

// ---- a breath (Noise ▸ Pace ▸ Breath; the Breathe mode until v130, ported from Tide Breath): in · hold · out · hold seconds ----
// [pattern, chip label, name, icon name]
export const BREATHS = [['4-4-4-4','Box','Box breath','box'],['4-7-8-0','4·7·8','4·7·8 breath','478'],
                        ['5.5-0-5.5-0','Coherent','Coherent breath','coherent'],['4-0-8-0','Long exhale','Long exhale','exhale']];
export const PHASES = ['Breathe in', 'Hold', 'Breathe out', 'Hold'];
export const fmtN = n => (Math.round(n * 2) / 2).toString();
export const durs = (p = S.nbr) => p.split('-').map(Number);
export const breath = (p = S.nbr) => BREATHS.find(b => b[0] === p);                         // a named pattern, or undefined
export const patternLabel = (p = S.nbr) => durs(p).map(fmtN).join('·');
export const breathLabel = (p = S.nbr) => (breath(p) || [0, patternLabel(p)])[1];          // "4·7·8", "Coherent", or "4·2·6·0"
export const breathHome = (p = S.nbr) => (breath(p) || [0, 0, patternLabel(p) + ' breath'])[2];
// ---- Noise mode (noise.js plays it): a color, a five-band EQ (dB, '.'-joined), waves (period in s, 0 = off) and their
//      depth (%). The level (nvol) is the phone's own, like the other volumes. ----
// tosound (a texture or a color), towave, toswell: where a timed session arrives ('' keeps what it started with).
// ndrone: the Wash under the noise ('off', 'on' steady, 'with' the waves, 'gap' between them), in S.key; its level
// (ndvol) is the phone's own, like nvol.
// nbr: Pace ▸ Breath (2026-12-20, Breathe moved into Noise): a breath pattern ('4-7-8-0', '' = not breathing) that
// drives the noise and the drone under it instead of waves; ncue its cue tones ('phase' | 'count' | 'off'), nhum '1'
// a hum on each exhale.
export const NDEFAULTS = {ncolor:'pink', nmix:'0', neq:'0.0.0.0.0', nwave:'0', nswell:'50', tosound:'', towave:'', toswell:'', ndrone:'off', nbr:'', ncue:'phase', nhum:'0'};
// Noise's pace: 'breath' (a pattern), 'waves' or 'still'
export const npace = (g = S) => g.nbr ? 'breath' : g.nwave !== '0' ? 'waves' : 'still';
export const PACES = [['still', 'Still'], ['waves', 'Waves'], ['breath', 'Breath']];
// a pattern as text → '4-7-8-0', or '' when it isn't one (each 0–30 in half seconds, not all zero)
export const breathOk = p => { const d = String(p || '').split('-').map(Number); return d.length === 4 && d.every(x => x >= 0 && x <= 30 && Math.round(x * 2) === x * 2) && d.some(x => x > 0) ? d.map(fmtN).join('-') : ''; };
// The drone's level: its own under the noise, the Drone level elsewhere.
export const droneVol = () => +(S.mode === 'noise' ? S.ndvol : S.wvol);
export const NDRONES = [['off','Off','No drone: the noise alone.'], ['on','Steady','The Wash at one level under the noise.'],
  ['with','With the waves','The drone swells and brightens as each wave rises, and sinks back as it washes out.'],
  ['gap','Between waves','The drone comes up as each wave washes out and tucks under as the next one rises: the noise and the tone trade places.']];
const NDCODE = { on:'s', with:'w', gap:'b' };
// Does the drone follow the waves (and which way)? Only with waves on; otherwise it's steady.
export const droneFollows = (g = S) => (g.ndrone === 'with' || g.ndrone === 'gap') ? g.ndrone : '';
// "Wash in E♭ · with the waves" (the guide, the album line), '' without a drone
export const noiseDroneLine = (g = S) => g.ndrone && g.ndrone !== 'off' ? `Wash in ${keyLabel(g.key)}` + (g.nbr ? { on:'', with:' · with the breath', gap:' · against the breath' }[g.ndrone] : +g.nwave ? { on:'', with:' · with the waves', gap:' · between waves' }[g.ndrone] : '') + tuningTag() : '';
// "4·7·8 breath · cues · hum" for the guide and the album line ('' when not breathing)
export const noiseBreathLine = (g = S) => g.nbr ? [breathHome(g.nbr), g.ncue === 'count' ? 'counts' : g.ncue === 'off' ? '' : 'cues', g.nhum === '1' ? 'hum' : ''].filter(Boolean).join(' · ') : '';
export const NCOLORS = [['white','White'],['pink','Pink'],['brown','Brown'],['grey','Grey'],['blue','Blue'],['violet','Violet']];
export const NNOTES = { white:'Equal energy at every frequency: bright and hissy.', pink:'Equal energy in every octave: softer and fuller than white.',
  brown:'Falls 6 dB an octave: deep and rumbly.', grey:'Pink with the lows and highs lifted, where the ear hears less: closer to even across the range.',
  blue:'Rises 3 dB an octave: bright and airy.', violet:'Rises 6 dB an octave: very bright, mostly highs.' };
export const NWAVES = ['0','6','8','10','12','16'];
// A color between two neighbours (the Desk's Sound pad): S.nmix '25' | '50' | '75' is that far from the color toward the
// next brighter one, in the order of their slopes. Grey isn't on that line (it is pink with an EQ lift) and nothing is
// brighter than violet, so neither mixes.
export const NSLOPES = [['brown', -6], ['pink', -3], ['white', 0], ['blue', 3], ['violet', 6]];
export const NMIXES = ['0', '25', '50', '75'];
export const mixNext = c => { const i = NSLOPES.findIndex(x => x[0] === c); return i >= 0 && i < NSLOPES.length - 1 ? NSLOPES[i + 1][0] : ''; };
const mixOf = g => mixNext(g.ncolor) ? +g.nmix || 0 : 0;
export const ncolorKey = (g = S) => mixOf(g) ? `${g.ncolor}~${mixOf(g)}` : g.ncolor;      // what noise.js makes a buffer from
export const noiseSlope = (g = S) => g.ncolor === 'grey' ? -3 : (NSLOPES.find(x => x[0] === g.ncolor) || [0, 0])[1] + mixOf(g) * .03;   // dB an octave
// Where a color sits on that line: 0 (brown) … 16 (violet) in quarter steps, -1 for grey; and back
export const noisePos = (g = S) => { const i = NSLOPES.findIndex(x => x[0] === g.ncolor); return i < 0 ? -1 : i * 4 + mixOf(g) / 25; };
export const posColor = p => { p = Math.max(0, Math.min(16, Math.round(p))); const i = Math.min(4, Math.floor(p / 4)); return { ncolor: NSLOPES[i][0], nmix: String((p - i * 4) * 25) }; };
const colorLabel = c => (NCOLORS.find(x => x[0] === c) || NCOLORS[1])[1];
// "Brown", "Brown, a little pink", "Brown–pink", "Pink, a little brown"
export const colorWords = (g = S) => { const b = mixNext(g.ncolor), m = mixOf(g), A = colorLabel(g.ncolor); if(!m) return A; const B = colorLabel(b);
  return m === 50 ? `${A}–${B.toLowerCase()}` : m < 50 ? `${A}, a little ${B.toLowerCase()}` : `${B}, a little ${A.toLowerCase()}`; };
// Textures: plain names for a color and an EQ (Surf adds waves). [id, label, color, eq, waves, depth]
export const TEXTURES = [['deep','Deep','brown','3.0.-2.-6.-9','0','50'], ['fan','Fan','pink','-2.3.0.-4.-10','0','50'],
  ['rain','Soft rain','pink','-6.-2.1.3.0','0','50'], ['falls','Waterfall','white','2.2.0.-3.-6','0','50'], ['surf','Surf','brown','0.0.0.-2.-4','10','60']];
// The texture these settings are (waves on a still texture keep its name), or the color: "Soft rain", "Pink noise".
export const textureOf = (g = S) => mixOf(g) ? undefined : TEXTURES.find(t => t[2] === g.ncolor && t[3] === g.neq && (t[4] === '0' || (t[4] === g.nwave && t[5] === g.nswell)));
// A favorite's own name comes first (what plays now only: g is S), then the texture, then the color ("Brown–pink noise").
export const noiseName = (g = S) => { const f = g === S && favNow(); if(f) return f.n; const t = textureOf(g);
  return t ? t[1] : mixOf(g) ? `${colorLabel(g.ncolor)}–${colorLabel(mixNext(g.ncolor)).toLowerCase()} noise` : `${colorLabel(g.ncolor)} noise`; };
// Where a Noise routine arrives: the sound (a texture brings its color, EQ and, if it has them, waves; a color keeps the
// EQ), the waves and their depth, each only where it differs from the start. null when nothing moves or no length is set.
export function noiseTo(g = S){
  const t = TEXTURES.find(x => x[0] === g.tosound), c = !t && NCOLORS.find(x => x[0] === g.tosound);
  const to = { color: t ? t[2] : c ? c[0] : ncolorKey(g), neq: t ? t[3] : g.neq, nwave: g.towave !== '' ? g.towave : t && t[4] !== '0' ? t[4] : g.nwave,
               nswell: g.toswell !== '' ? g.toswell : t && t[4] !== '0' ? t[5] : g.nswell };
  if(to.color === ncolorKey(g) && to.neq === g.neq && to.nwave === g.nwave && (to.nswell === g.nswell || (to.nwave === '0' && g.nwave === '0'))) return null;
  const name = t ? t[1] : c ? `${c[1]} noise` : '';
  return { ...to, name, line: [name, to.nwave !== g.nwave || to.nswell !== g.nswell ? (to.nwave === '0' ? 'still' : `waves ${to.nwave} s` + (to.nswell !== g.nswell ? ` · depth ${to.nswell}` : '')) : ''].filter(Boolean).join(' · ') };
}
// A Noise preset as plain fields, without touching S (applyPreset reads it; so do a favorite's cover and recipe).
// null if it isn't one; a bad token is skipped. `key` is there only when the preset has a drone.
export function parseNoise(str){
  if(typeof str !== 'string') return null;
  const [head, ...tokens] = str.replace(/^#/, '').split('/');
  const nz = /^n-(white|pink|brown|grey|blue|violet)$/.exec(head); if(!nz) return null;
  const o = { ...NDEFAULTS, ncolor: nz[1], len:'0' };
  for(const t of tokens){
    let g;
    if((g = /^e(-?\d{1,2}(?:\.-?\d{1,2}){4})$/.exec(t))) o.neq = g[1].split('.').map(v => String(Math.max(-12, Math.min(12, +v)) || 0)).join('.');
    else if((g = /^x(25|50|75)$/.exec(t))) o.nmix = g[1];
    else if((g = /^w(6|8|10|12|16)$/.exec(t))) o.nwave = g[1];
    else if((g = /^s(\d{1,3})$/.exec(t)) && +g[1] <= 100) o.nswell = String(+g[1]);
    else if((g = /^t(\d{1,3})$/.exec(t)) && +g[1] >= 1 && +g[1] <= 240) o.len = g[1];
    else if((g = /^t(@\d{4})$/.exec(t)) && lenFrom(g[1], 0, 'x')) o.len = lenFrom(g[1], 0, 'x');
    else if((g = /^a(deep|fan|rain|falls|surf|white|pink|brown|grey|blue|violet)?(?:\.w(0|6|8|10|12|16))?(?:\.s(\d{1,3}))?$/.exec(t)) && t !== 'a'){
      o.tosound = g[1] || ''; o.towave = g[2] || ''; o.toswell = g[3] != null && +g[3] <= 100 ? String(+g[3]) : ''; }
    else if((g = /^d([swb])\.([A-G]b?)$/.exec(t)) && CHROMA.includes(g[2])){ o.ndrone = { s:'on', w:'with', b:'gap' }[g[1]]; o.key = g[2]; }
    else if((g = /^b(\d[\d.-]*)$/.exec(t)) && breathOk(g[1])) o.nbr = breathOk(g[1]);   // Pace ▸ Breath: b4-7-8-0
    else if(t === 'k') o.ncue = 'count'; else if(t === 'q') o.ncue = 'off'; else if(t === 'h') o.nhum = '1';
  }
  if(!o.nbr){ o.ncue = 'phase'; o.nhum = '0'; }       // cues and the hum belong to the breath
  if(!mixNext(o.ncolor)) o.nmix = '0';
  return o;
}
// ---- Noise favorites (the Desk's heart and its library): a Noise preset kept on this phone under a name, with when it
//      was saved and the two levels it had. A favorite is its sound: the timer is kept with it and comes back with it,
//      but the same sound with another timer is the same favorite (soundKey leaves the timer out). ----
const FAVS = 'backtrack-noise-favs', FMAX = 60;
let favs = null;                                        // [{ n: name, p: preset, t: saved (ms), nv, nd: the levels }], oldest first
const lvl = (v, d) => +v >= 0 && +v <= 1 && v !== '' && v != null ? String(+v) : d;
export const soundKey = p => String(p || '').split('/').filter(t => !/^t(\d{1,3}|@\d{4})$/.test(t)).join('/');
export function favList(){
  if(favs) return favs;
  favs = [];
  try{ for(const e of JSON.parse(localStorage.getItem(FAVS) || '[]') || []){
    const n = cleanName(e && e.n), p = e && parseNoise(e.p) ? String(e.p) : '';
    if(n && p && favs.length < FMAX && !favs.some(f => soundKey(f.p) === soundKey(p))) favs.push({ n, p, t: +e.t || 0, nv: lvl(e.nv, '0.6'), nd: lvl(e.nd, '0.3') });
  } }catch(e){}
  return favs;
}
const favWrite = () => { try{ localStorage.setItem(FAVS, JSON.stringify(favs)); }catch(e){} };
export const favFind = p => { const k = soundKey(p); return favList().find(f => soundKey(f.p) === k) || null; };
// Under a groove the drone and the timer are the groove's, so only the noise itself is compared.
const layerKey = p => soundKey(p).split('/').filter((t, i) => !i || !/^[ad]/.test(t)).join('/');
export function favNow(){
  if(!favList().length) return null;
  if(S.mode === 'noise') return favFind(presetString('noise'));
  const k = layerKey(presetString('noise')); return favList().find(f => layerKey(f.p) === k) || null;
}
// Keep what plays now under a name (made different from the names already there). null when it's already kept or the list is full.
export function favAdd(name, t = Date.now()){
  const p = S.mode === 'noise' ? presetString('noise') : layerKey(presetString('noise')); if(favNow() || favList().length >= FMAX) return null;
  const base = cleanName(name) || 'Noise'; let n = base, k = 2;
  while(favs.some(f => sameName(f.n, n))) n = `${base.slice(0, NMAX - 3).trim()} ${k++}`;
  const f = { n, p, t, nv: S.nvol, nd: S.ndvol }; favs.push(f); favWrite(); return f;
}
export function favRename(t, name){ const f = favList().find(x => x.t === t), n = cleanName(name); if(!f || !n) return false; f.n = n; favWrite(); return true; }
// Forget one: returns what it was and where it sat, for the toast's "Keep it"
export function favRemove(t){ const i = favList().findIndex(x => x.t === t); if(i < 0) return null; const [entry] = favs.splice(i, 1); favWrite(); return { entry, i }; }
export function favRestore({ entry, i }){ if(favFind(entry.p) || favList().length >= FMAX) return false; favs.splice(Math.min(i, favs.length), 0, entry); favWrite(); return true; }
// ---- Groove's library (2026-12-20, David chose "two libraries, one look"): History is history.js's sessions; Favorites
//      is a Groove preset kept on this phone under a name, with when it was saved and its mix (levels and A, the same
//      tokens as a link's &d=mix). Like Noise's, a favorite is its sound: the session length doesn't count. ----
const GFAVS = 'backtrack-groove-favs', GMAX = 60;
let gfavs = null;                                       // [{ n, p, t, m: 'mix/a442/dv70…' }], oldest first
// the levels and the tuning only, as a link writes them (for a session entry or a favorite)
export const mixNow = () => deviceTokens().filter(t => t === 'mix' || /^a\d/.test(t) || /^(dv|bv|av|wv|cv)\d/.test(t))
  .concat(S.nlay === '1' ? 'nv' + Math.round(+S.nvol * 100) : []).join('/');     // the noise's level only when it plays under the groove
// what a mix says, every level at its default where it's silent: { levels: { dvol:'0.7', … }, a4 }
export function mixRead(m){
  if(!m || !String(m).split('/').includes('mix')) return null;
  const levels = {}, out = { levels, a4:'440' };
  for(const k of ['dvol','bvol','avol','wvol','cvol']) levels[k] = LEVEL0[k];
  for(const t of String(m).split('/')){ let x;
    if((x = /^a(\d{3}(?:\.\d)?)$/.exec(t)) && tuningOk(x[1])) out.a4 = x[1];
    else if((x = /^(dv|bv|av|wv|cv|nv)(\d{1,3})$/.exec(t))) levels[LEVELS[x[1]]] = String(Math.min(100, +x[2]) / 100); }
  return out;
}
const isGroove = p => /^c?\d{2,3}-[A-G]b?(\/|$)/.test(String(p || ''));
export function gfavList(){
  if(gfavs) return gfavs;
  gfavs = [];
  try{ for(const e of JSON.parse(localStorage.getItem(GFAVS) || '[]') || []){
    const n = cleanName(e && e.n), p = e && isGroove(e.p) ? String(e.p) : '';
    if(n && p && gfavs.length < GMAX && !gfavs.some(f => soundKey(f.p) === soundKey(p))) gfavs.push({ n, p, t: +e.t || 0, m: mixRead(e.m) ? String(e.m) : 'mix' });
  } }catch(e){}
  return gfavs;
}
const gfavWrite = () => { try{ localStorage.setItem(GFAVS, JSON.stringify(gfavs)); }catch(e){} };
export const gfavFind = p => { const k = soundKey(p); return gfavList().find(f => soundKey(f.p) === k) || null; };
export const gfavNow = () => S.mode === 'groove' && gfavList().length ? gfavFind(presetString('groove')) : null;
// keep a setup (what plays now when p is left out) under a name; null when it's already kept or the list is full
export function gfavAdd(name, p = presetString('groove'), m = mixNow(), t = Date.now()){
  if(!isGroove(p) || gfavFind(p) || gfavList().length >= GMAX) return null;
  const base = cleanName(name) || 'Groove'; let n = base, k = 2;
  while(gfavs.some(f => sameName(f.n, n))) n = `${base.slice(0, NMAX - 3).trim()} ${k++}`;
  const f = { n, p, t, m: mixRead(m) ? m : 'mix' }; gfavs.push(f); gfavWrite(); return f;
}
export function gfavRename(t, name){ const f = gfavList().find(x => x.t === t), n = cleanName(name); if(!f || !n) return false; f.n = n; gfavWrite(); return true; }
export function gfavRemove(t){ const i = gfavList().findIndex(x => x.t === t); if(i < 0) return null; const [entry] = gfavs.splice(i, 1); gfavWrite(); return { entry, i }; }
export function gfavRestore({ entry, i }){ if(gfavFind(entry.p) || gfavList().length >= GMAX) return false; gfavs.splice(Math.min(i, gfavs.length), 0, entry); gfavWrite(); return true; }
// a Groove preset as plain fields (S is put back as it was), for covers and the page's rows; null if it isn't one
export function parseGroove(str){
  const keep = { ...S }; let out = null;
  try{ if(applyPreset(str) && S.mode === 'groove') out = { ...S, home: grooveHome(S), long: describe(S).long }; }catch(e){}
  for(const k of Object.keys(S)) if(!(k in keep)) delete S[k];
  Object.assign(S, keep);
  return out;
}
export const CHROMA = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];

// whether the drone plays: Drone on in Groove, the drone under the noise in Noise
export const washWanted = () => S.mode === 'noise' ? S.ndrone !== 'off' : S.wash === 'on';

// The beat-view lab: read before the first render rewrites the URL, and carried along in it afterwards.
export const LAB = new URLSearchParams(location.search).has('lab');
// The audio x-ray (a debug overlay for the audio engine): the same, with ?xray.
export const XRAY = new URLSearchParams(location.search).has('xray');
// Tap Clock (tap.js, a keyboard practice screen): off unless ?tap is in the address, carried along like ?lab.
export const TAP = new URLSearchParams(location.search).has('tap');
// The voice study (feel.js, a trial screen for singing a vowel on the drone): off unless ?feel is in the address, carried along like ?tap.
export const STUDY = new URLSearchParams(location.search).has('feel');
// the Layers screen (js/layers.js): with ?layers, or switched on for this phone in Setup ▸ Save ▸ Usage log (a home-screen
// shortcut's address can't be edited; 2026-12-10, from David's touch data)
export const LAYERS_ON = 'backtrack-layers-on';
// the Desk (js/desk.js: a transport strip, channel strips, Tape and Drone XY pads): with ?desk, or switched on the same
// way; it takes the place of Layers (2026-12-15)
export const DESK_ON = 'backtrack-desk-on';
export const DESK = new URLSearchParams(location.search).has('desk') || (() => { try{ return localStorage.getItem(DESK_ON) === '1'; }catch(e){ return false; } })();
export const LAYERS = !DESK && (new URLSearchParams(location.search).has('layers') || (() => { try{ return localStorage.getItem(LAYERS_ON) === '1'; }catch(e){ return false; } })());

// The live settings. Values are strings as the controls hold them, except bpm.
// ---- the drone's source in Groove: the Wash, or the harmonic synth (synth.js). Part of the
//      preset (Noise's drone is the Wash). snotes / stone: the Notes (harmonics of the root) and the Tone (each note's harmonics) as hex levels;
//      soct: the fundamental's octave (1 low · 2 middle · 3 high); stemp: pure or even. A new synth is a reed shruti box. ----
export const SDEFAULTS = { dsrc:'wash', snotes:'0fb9', stone:'f08050402020101', soct:'2', stemp:'pure' };
export const synthOn = (g = S) => g.dsrc === 'synth';
export const notesName = (g = S) => (notesPreset(g.snotes) || [, 'Harmonics'])[1];
export const toneName = (g = S) => (tonePreset(g.stone) || [, 'Custom'])[1];
// What the drone is, in a word or three: "Wash", "Reed shruti box", "Organ seventh", "Synth harmonics" (custom both ways)
export const droneWord = (g = S) => g.dsrc !== 'synth' ? 'Wash' : `${tonePreset(g.stone) ? toneName(g) : 'Synth'} ${notesName(g).toLowerCase()}`;
// The synth's fundamental (harmonic 1) for a drone step d = droneAt(bar): the Wash's root for that step, its pitch shift,
// the tuning, and the octave (middle = the Wash's own register).
export const synthF = (d, g = S, tune = tuning()) => FREQ[d.key] * d.rate * tune * Math.pow(2, (+g.soct || 2) - 2);
export const synthSpec = (g = S) => ({ notes: playedNotes(g), tone: g.stone, temp: g.stemp });
// The synth's voicing in bar `bar` (S or a take; R a routine's walk): home until the drone first moves, then each move
// voice-led from the one before (leadVoicing: the bass takes the root, the rest move to the nearest chord notes). A pure
// function of the bar, worked out from home in order and cached, so a take or a file voices every move as heard.
const voicings = new Map();
export function synthVoicing(bar, g = S, R = null, tune = tuning()){
  const ld = progCode(g) === 'ld', key = [g.key, progCode(g), progEvery(g), ld ? g.lscale + g.lspan : progCode(g) === 'x' ? g.pcust : '', g.snotes, g.stemp, g.soct, tune, R ? JSON.stringify(R) : ''].join('|');
  let c = voicings.get(key); const hx = playedNotes(g);
  if(!c){
    if(voicings.size > 12) voicings.clear();
    const d = droneAt(-1, g, R), m = synthChord(-1, g), home = homeVoicing(hx, g.stemp, synthF(d, g, tune), m);
    voicings.set(key, c = { bars:[-1], v:[home], home, last:-1, d, q: progChord(-1, g) });
  }
  for(; c.last < bar; c.last++){
    const b = c.last + 1, d = droneAt(b, g, R), q = progChord(b, g);
    if(d.key === c.d.key && Math.abs(d.rate - c.d.rate) < 1e-9 && q === c.q) continue;
    // a ladder moves the whole stack in parallel (the anchor keeps one shape); other progressions are voice-led
    c.bars.push(b); c.v.push(ld ? homeVoicing(hx, g.stemp, synthF(d, g, tune)) : leadVoicing(c.v[c.v.length - 1], hx, g.stemp, synthF(d, g, tune), c.home, synthChord(b, g))); c.d = d; c.q = q;
  }
  let i = c.bars.length - 1; while(i > 0 && c.bars[i] > bar) i--;
  return c.v[i];
}
// Link tokens, all starting with y (no mode uses y): ys synth · yn<preset> or yn:<hex> notes · yt<preset> or yt:<hex>
// tone · yo1 / yo3 octave · ye even. Only what differs from a new synth.
export function synthTokens(){
  if(S.dsrc !== 'synth') return [];
  const t = ['ys'], n = notesPreset(S.snotes), o = tonePreset(S.stone);
  if(S.snotes !== SDEFAULTS.snotes) t.push('yn' + (n ? n[0] : ':' + S.snotes));
  if(S.stone !== SDEFAULTS.stone) t.push('yt' + (o ? o[0] : ':' + S.stone));
  if(S.soct !== SDEFAULTS.soct) t.push('yo' + S.soct);
  if(S.stemp === 'even') t.push('ye');
  return t;
}
export function synthToken(t){
  let g;
  if(t === 'ys') S.dsrc = 'synth';
  else if((g = /^yn(?::([0-9a-f]{1,16})|([a-z]+))$/.exec(t))){ const p = g[2] && NOTES.find(x => x[0] === g[2]), h = p ? p[2] : g[1] && hexOf(levelsOf(g[1])); if(h) S.snotes = h; }
  else if((g = /^yt(?::([0-9a-f]{1,16})|([a-z]+))$/.exec(t))){ const p = g[2] && TONES.find(x => x[0] === g[2]), h = p ? p[2] : g[1] && hexOf(levelsOf(g[1])); if(h) S.stone = h; }
  else if((g = /^yo([123])$/.exec(t))) S.soct = g[1];
  else if(t === 'ye') S.stemp = 'even';
  else return false;
  return true;
}

const LEVELS = { dv:'dvol', bv:'bvol', av:'avol', wv:'wvol', cv:'cvol', nv:'nvol', nd:'ndvol' };
const LEVEL0 = { dvol:'0.9', bvol:'0.7', avol:'0.5', wvol:'0.6', cvol:'1', nvol:'0.6', ndvol:'0.3' };
export const S = { mode:'groove', bpm:96, key:'C', ...DEFAULTS, ...NDEFAULTS, ...SDEFAULTS, ...LEVEL0, a4:'440', a4mine:'', kstep:'1', acc:'key', voice:'bass', sync:'0', snudge:'0', shuf:'', shufmin:'3' };

// Each major key's signature: sharps (+) or flats (−). G♭ is six flats; with note names on Sharps it is written F♯ (keyWritten).
export const SIG = { C:0, G:1, D:2, A:3, E:4, B:5, Gb:-6, F:-1, Bb:-2, Eb:-3, Ab:-4, Db:-5 };
export const sigLabel = (n, short = false) => n === 0 ? (short ? 'no ♯ or ♭' : 'no sharps or flats') : short ? `${Math.abs(n)}${n > 0 ? '♯' : '♭'}`
  : `${Math.abs(n)} ${n > 0 ? 'sharp' : 'flat'}${Math.abs(n) === 1 ? '' : 's'}`;
// ---- Note names (2026-12-01, David: "view as sharps or flats or both globally"): S.acc, the phone's own setting like the
//      tuning (Drone ▸ Key and Noise's Drone ▸ Key show it; `ns`/`nf`/`nb` in &d=). 'key' (the default, as before):
//      the key menu in flats, notes and chords spelled for the key (C♯ in A, B♭ in F). 'sharp' / 'flat': every black key
//      named that way, everywhere. 'both': "C♯/D♭" for a key or a single pitch; chords and the staff stay spelled for the
//      key. The staff always shows a real signature (keyWritten). ----
export const ACCS = [['key','By key'],['sharp','Sharps'],['flat','Flats'],['both','Both']];
const FLATN = { Db:'D♭', Eb:'E♭', Gb:'G♭', Ab:'A♭', Bb:'B♭' };
const plain = k => FLATN[k] || k;                                              // the app's own name (flats), whatever S.acc
export const keyLabel = (k = S.key) => !SHARPN[k] ? k : S.acc === 'sharp' ? SHARPN[k] : S.acc === 'both' ? `${SHARPN[k]}/${FLATN[k]}` : FLATN[k];
// One name, for places that fit only one (the home-screen name, a file name): Both reads as the flat
export const keyShort = (k = S.key) => S.acc === 'sharp' && SHARPN[k] ? SHARPN[k] : plain(k);
export const pcName = pc => keyLabel(CHROMA[((pc % 12) + 12) % 12]);          // a pitch class (C = 0) as the setting names it
// The key as it is written, with a real signature. Sharps writes D♭ and G♭ as C♯ (7♯) and F♯ (6♯); D♯, G♯ and A♯ major
// would need double sharps, so those keys are written E♭, A♭ and B♭ (the staff's line says so: "D♯ = E♭ major").
export const keyWritten = (k = S.key) => S.acc === 'sharp' && (k === 'Db' || k === 'Gb') ? { name: SHARPN[k], sig: k === 'Db' ? 7 : 6 } : { name: plain(k), sig: SIG[k] };
// "D♯", or "A♯ · as B♭, 2♭" when the name isn't a key you can write (the key toast)
export const keySig = (k = S.key) => { const w = keyWritten(k), n = keyLabel(k);
  return n.split('/').includes(w.name) ? `${n} · ${sigLabel(w.sig, true)}` : `${n} · as ${w.name}, ${sigLabel(w.sig, true)}`; };
export const groove = (bpm = S.bpm) => GROOVES[TEMPOS.indexOf(bpm)];   // [bpm, genre, classical]; undefined for a click tempo
export const isClick = () => S.sound === 'click';                          // a free tempo: the click alone, or a drum machine
export const isMachine = (g = S) => g.sound === 'click' && !!g.beat;      // a drum machine's beat (4/4, on the click's timeline)
export const meter = () => meterOf(isClick() ? S.meter : '4', isClick() ? S.group : '');   // the meter in force (the loops are 4/4)
export const noteOf = M => M.unit === 3 ? '♩.' : '♩';                    // what the bpm counts
export const cells = () => cellsOf(S.click, meter(), S.csub, S.cells);    // the click pattern in force: { sub, cells }
export const ramp = () => rampOf(S.ramp, S.bpm);

// ---- what a groove is called: one answer for the car and lock screen, the readout, the home screen, takes and history.
//      Drums keep their loop's genre (a click on top doesn't change a recording: it goes on the album line), except the
//      128 loop, four on the floor, with the off-beat click: disco's open hat over house. Click presets are named by what
//      the click plays, never as the style itself ("Rachenitsa pulse"). A tempo band needs the start tempo and a ramp's cap
//      inside it. Anything unnamed is "{meter} click". The ranges and names are sourced in CLAUDE.md. g: S, or a take. ----
const FEEL = { s:['Shuffle eighths','Shuffle','Triplets with the middle one left out: the long-short lope of blues, boogie-woogie and early rock and roll.'],
  t:['Tresillo 3+3+2','3+3+2','A rhythm with sub-Saharan African roots, central to Cuban music and, through it, to jazz, R&B and rock and roll.'],
  v:['Son clave 3-2','Clave','Son clave’s five strokes, from western Cuba; related bell patterns are found across sub-Saharan Africa. Counted in one bar, as Cuban musicians write it.'],
  v2:['Son clave 2-3','Clave','Son clave’s five strokes, from western Cuba; related bell patterns are found across sub-Saharan Africa. Counted in one bar, as Cuban musicians write it.'],
  d:['One drop pulse','Drop','Beat 1 left empty, the drop on 3: the heart of Jamaican rock steady and reggae drumming.'],
  r:['Train beat · 16ths','Train','Steady sixteenths with 2 and 4 accented: the train beat at the roots of country, often on brushes. Keep the inner notes soft.'] };
const NOTE = { rach:'The grouping of the ordinary Bulgarian rachenitsa (ruchenitsa). Around 210–230 here is dance tempo; slower is for practice.',
  ssq:'3+2+2 is shared: the Greek kalamatianos, lesnoto in North Macedonia and Bulgaria, chetvorno when fast.',
  ballad6:'The slow rolling two of soul, gospel and country ballads and slow blues.', jig:'Two beats of three, as in Irish jigs and 6/8 marches.',
  waltz:'Three to a bar: the slow waltz near 84–90, the Viennese waltz near 174–180.', march:'A steady two, as in a march near 120.',
  chop:'The chop between the bass notes: a bluegrass mandolin’s chop, a polka’s “pah”. Both run across a wide range of tempos.',
  disco:'The open hi-hat on every “and”, as in 1970s disco.', house:'Off-beats over the 128 loop’s four on the floor: disco’s open hat, the root of house.',
  ballad12:'Triplets under a slow four: the 12/8 feel of slow blues, gospel and soul ballads.' };
export const CLICK_WORD = { '1':'quarter', '2':'eighth', '3':'triplet', '4':'sixteenth', b:'backbeat', o:'off-beat', s:'shuffle', t:'tresillo', v:'clave', v2:'clave', d:'one-drop', r:'train-beat', c:'custom' };
// A feel by name, or a custom grid that is exactly one (onsets as fractions of the bar, so 8 and 16 cells both match).
function feelOf(code, M, sub, cells){
  if(FEEL[code]) return patternOk(code, M) ? code : '';
  if(code !== 'c' || M.compound) return '';
  const n = cells.length, on = [], acc = [];
  cells.forEach((v, i) => { if(v){ on.push(i / n); if(v === 3) acc.push(i); } });
  const is = at => on.length === at.length && at.every((f, j) => Math.abs(on[j] - f) < 1e-9), sixteenths = xs => xs.map(i => i / 16);
  if(sub === 3 && on.length === 2 * M.top && on.every(f => Math.round(f * n) % 3 !== 1)) return 's';
  if((M.top === 2 || M.top === 4) && is([0, 3 / 8, 6 / 8])) return 't';
  if(M.top !== 4) return '';
  if(is(sixteenths([0, 3, 6, 10, 12]))) return 'v';
  if(is(sixteenths([2, 4, 8, 11, 14]))) return 'v2';
  if(is([.5])) return 'd';
  if(n === 16 && on.length === 16 && acc.length === 2 && acc[0] === 4 && acc[1] === 12) return 'r';
  return '';
}
// → { long (title, readout: ≤ 22 chars), short (home screen), meter ("7/8 2+2+3"), tag (the meter for the album line when
//     long doesn't say it), note (a line of context for Setup), click (the click's word, for a drums album line), silent }
export function describe(g = S){
  const drums = g.sound !== 'click', bpm = +g.bpm, M = meterOf(drums ? '4' : g.meter, drums ? '' : g.group);
  const code = g.click === 'on' ? '1' : (g.click || 'off'), { sub, cells } = cellsOf(code, M, g.csub, g.cells);
  const silent = !cells.some(v => v), feel = feelOf(code, M, sub, cells), meter = M.label + (M.choices.length > 1 ? ' ' + M.glabel : '');   // 6/8 has one grouping: no "3+3"
  const out = (long, short, note = '') => ({ long, short, meter, tag: drums || /\d\/\d/.test(long) ? '' : meter, note, silent,
                                             click: silent ? '' : CLICK_WORD[feel || code] || '' });
  if(!drums && g.beat && beatOf(g.beat)){ const B = beatOf(g.beat);   // a drum machine: named by its beat, the machine on the album line
    return { long:B.name, short:B.short, meter, tag:'', note:B.note, silent:false, click: silent ? '' : CLICK_WORD[feel || code] || '', kit:kitOf(g.kit).name }; }
  if(drums) return bpm === 128 && code === 'o' ? out('Disco · house', 'Disco', NOTE.house) : out((groove(bpm) || GROOVES[3])[1], SHORT[bpm] || 'Drums', feel ? FEEL[feel][2] : '');   // a feel over the loop keeps its credit
  const r = rampOf(g.ramp, bpm) || (glideDir(g) ? { cap:+g.tobpm, step:glideDir(g) } : null), band = (lo, hi) => bpm >= lo && bpm <= hi && (!r || (r.cap >= lo && r.cap <= hi));   // (a glide's destination counts as the cap)
  const plain = ['1','2','4'].includes(code), top = M.top;
  if(silent) return out('Silent beats', M.label);
  if(feel) return out(...FEEL[feel]);
  if(plain && top === 7 && M.group === '223') return out('Rachenitsa pulse', '2+2+3', NOTE.rach);
  if(plain && top === 7 && M.group === '322') return out('Slow-quick-quick', '3+2+2', NOTE.ssq);
  if(plain && top === 6 && band(40, 80)) return out('6/8 ballad pulse', '6/8', NOTE.ballad6);
  if(plain && top === 6 && band(90, 140)) return out('Jig · march pulse', '6/8', NOTE.jig);
  if(plain && top === 3) return band(78, 96) ? out('Slow waltz pulse', 'Waltz', NOTE.waltz) : band(168, 186) ? out('Viennese waltz pulse', 'Waltz', NOTE.waltz) : out('Waltz time', '3/4', NOTE.waltz);
  if((code === '1' || code === '2') && top === 2 && band(112, 128)) return out('March pulse', 'March', NOTE.march);
  if(code === 'o' && top === 2 && band(80, 200)) return out('Bluegrass · polka', 'Chop', NOTE.chop);
  if(code === 'o' && top === 4 && band(110, 130)) return out('Disco off-beats', 'Disco', NOTE.disco);
  if(code === '3' && top === 4 && band(40, 70)) return out('12/8 ballad pulse', '12/8', NOTE.ballad12);
  return out(`${meter} click`, meter.split(' ').pop());
}
// The home-screen name: "128 G♭ House", "132 C 2+2+3"; a click name that won't fit under an icon (12 characters) falls
// back to the meter rather than being cut. Drums keep their genre whatever the length ("88 D♭ Hip-hop"). Short names are
// ≤ 5 characters so "240 G♭ Clave" fits, except Shuffle (7), which shows only below 100 bpm in a natural key.
// Takes (fit: false) have room, so they always keep the short name.
export function grooveHome(g = S, k = keyShort(g.key), fit = true){
  const d = describe(g), a = `${g.bpm} ${k} ${d.short}`;
  return !fit || g.sound !== 'click' || g.beat || a.length <= 12 ? a : `${g.bpm} ${k} ${d.meter.split(' ').pop()}`;
}
// What plays under the title (the album line on the car and lock screen): the drone, and the click's part over drums
// or the meter when the title names a style. "Wash in G♭ · off-beat click", "7/8 2+2+3 · Wash in C", "Screen only".
export function layersLine(g = S, k = keyLabel(g.key)){
  const line = backingLine(g, k); return g === S ? withLayer(line) : line;
}
// A line of what plays, with the noise under the groove named after it: "Drums only" becomes "Drums · Surf"
export function withLayer(line){
  if(S.nlay !== '1') return line;
  const l = line === 'Screen only' ? '' : line.replace(/ only$/, '');
  return (l ? l + ' · ' : '') + noiseName();
}
function backingLine(g, k){
  const d = describe(g), wash = g.wash === 'on';
  if(g.sound !== 'click') return wash ? droneLine(g, k) + tuningTag() + (d.click ? ` · ${d.click} click` : '') : d.click ? `${d.click[0].toUpperCase()}${d.click.slice(1)} click` : 'Drums only';
  if(d.kit) return d.kit + (wash ? ' · ' + droneLine(g, k) + tuningTag() : '') + (d.click ? ` · ${d.click} click` : '');   // "TR-909 · Wash in C"
  const base = wash ? droneLine(g, k) + tuningTag() : d.silent ? 'Screen only' : 'Click only';
  return d.tag ? `${d.tag} · ${base}` : base;
}
// The classical term, with accel. or rit. when a ramp moves the tempo.
export const termLine = (term, r = ramp()) => { const d = r ? Math.sign(r.step) : glideDir(); return term + (d > 0 ? ' · accel.' : d < 0 ? ' · rit.' : ''); };

// The invariants between settings, applied after a link and after the sound / meter / pattern / ramp controls,
// so a link and a tap always agree: the loops are 4/4 and only come at their seven tempos; the click is exact
// (no Fine) and offers fewer patterns in x/8; custom cells fit the bar; a ramp only goes somewhere.
export function conform(){
  if(!KITS.some(k => k.id === S.kit)) S.kit = '808';
  if(S.bass !== 'off' && S.bass !== 'beat' && !lineOf(S.bass)) S.bass = 'off';
  if(S.arp !== 'off' && !arpOf(S.arp)) S.arp = 'off';
  if(!ARATES.some(r => r[0] === S.arate)) S.arate = '8';
  if(S.aoct !== '2') S.aoct = '1';
  // the vowel: a named one, or a place on the pad (F1.F2 in Hz, within the pad's chart); anything else is off
  { const m = /^(\d{3,4})\.(\d{3,4})$/.exec(S.vf || ''), cl = (v, r) => Math.round(Math.max(r[0], Math.min(r[1], v)));
    S.vf = m ? cl(+m[1], F1W) + '.' + cl(+m[2], F2W) : '';
    if(!VOICES.some(v => v[0] === S.voice)) S.voice = 'bass'; useVoice(S.voice); useSung();   // the phone's own voice: the vowels' formants and the Root's octave
    if(S.vowel !== '0' && S.vowel !== 'sol' && S.vowel !== 'pat' && !vowelOf(S.vowel) && !(S.vowel === 'x' && S.vf)) S.vowel = '0';
    const pat = patOf(S.vpat); S.vpat = pat.length ? pat.join(' ') : DEFAULTS.vpat; if(S.vper !== 's') S.vper = 'b'; }
  if(S.sound === 'drums'){
    S.meter = '4'; S.group = ''; S.beat = '';
    if(!TEMPOS.includes(S.bpm)) S.bpm = TEMPOS.reduce((a, b) => Math.abs(b - S.bpm) < Math.abs(a - S.bpm) ? b : a);
  } else {
    S.bpm = Math.max(40, Math.min(240, Math.round(+S.bpm) || 120)); S.fine = '0';
    if(S.beat && !beatOf(S.beat)) S.beat = '';
    if(S.beat){ S.meter = '4'; S.group = ''; }                    // the beats are one bar of sixteenths
    if(!METERS[S.meter]) S.meter = '4';
    if(S.group && !METERS[S.meter].groups.includes(S.group)) S.group = '';
    if(S.group === METERS[S.meter].groups[0]) S.group = '';
  }
  const M = meter();
  if(S.click === 'on') S.click = '1';
  if(!PATTERNS.some(p => p[0] === S.click)) S.click = 'off';
  if(!patternOk(S.click, M)) S.click = '1';            // x/8 has no triplets, backbeat or off-beats; a backbeat is 2 and 4; the feels have their meters
  const sub = maxSub(M, S.csub);
  if(S.click === 'c') S.cells = Array.from(fitCells(S.cells, Math.round(+S.csub) || sub, sub, M)).join('');
  S.csub = String(sub);
  let r = rampOf(S.ramp, S.bpm);
  if(r && S.sound === 'drums'){                       // the loops stretch at most 8 %, Fine included
    const rate = 1 + (+S.fine || 0) / 100, lim = r.step > 0 ? Math.round(S.bpm * 1.08 / rate) : Math.round(S.bpm / 1.08 / rate);
    r.cap = r.step > 0 ? Math.min(r.cap, lim) : Math.max(r.cap, lim);
    if(r.step > 0 ? r.cap <= S.bpm : r.cap >= S.bpm) r = null;
  }
  S.ramp = rampString(r);
  // where the session arrives: a loop tempo on drums (the nearest), 40–240 on the click, a key; nothing when it's where it starts
  if(S.tobpm !== ''){
    let v = Math.round(+S.tobpm) || 0;
    if(S.sound === 'drums') v = TEMPOS.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); else v = Math.max(40, Math.min(240, v));
    S.tobpm = v === S.bpm ? '' : String(v);
  }
  if(!KEYS.some(k => k[0] === S.tokey) || S.tokey === S.key) S.tokey = '';
  if(S.tobpm || S.tokey) S.ramp = '0';                 // a glide and a step ramp can't both move the tempo
  if(!PROGS.some(p => p[0] === S.prog)) S.prog = 'off';
  if(!PBARS.includes(S.pbars)) S.pbars = '4';
  S.pcust = stepsOf(S.pcust).slice(0, PMAX).join(''); if(S.prog === 'x' && !S.pcust) S.pcust = '0';
  S.pname = S.prog === 'x' ? cleanName(S.pname) : '';
  if(!LSCALES.some(x => x[0] === S.lscale)) S.lscale = 'c';
  if(!ladderTop(S)) S.lspan = ladderSpans(S).some(x => x[0] === '5') ? '5' : '8';   // the scale has no such note: its 5th, or the octave
  if(!tuningOk(S.a4)) S.a4 = '440';
  if(S.a4mine && (!tuningOk(S.a4mine) || TUNINGS.includes(S.a4mine))) S.a4mine = '';
  for(const k in LEVEL0) if(S[k] === '' || !(+S[k] >= 0 && +S[k] <= 1)) S[k] = LEVEL0[k];
  if(!/^(0|\d+|l\d+|@([01]\d|2[0-3]):[0-5]\d)$/.test(S.len) || (S.mode === 'noise' && S.len[0] === 'l')) S.len = '0';   // loops are Groove's
  if(!NCOLORS.some(c => c[0] === S.ncolor)) S.ncolor = 'pink';
  if(!NMIXES.includes(S.nmix) || !mixNext(S.ncolor)) S.nmix = '0';
  if(!/^-?\d{1,2}(\.-?\d{1,2}){4}$/.test(S.neq)) S.neq = NDEFAULTS.neq;
  if(!NWAVES.includes(S.nwave)) S.nwave = '0';
  if(!NDRONES.some(d => d[0] === S.ndrone)) S.ndrone = 'off';
  S.nbr = breathOk(S.nbr); if(!['phase', 'count', 'off'].includes(S.ncue)) S.ncue = 'phase'; if(S.nhum !== '1') S.nhum = '0';
  if(!(+S.nswell >= 0 && +S.nswell <= 100)) S.nswell = NDEFAULTS.nswell;
  if(!TEXTURES.some(t => t[0] === S.tosound) && !NCOLORS.some(c => c[0] === S.tosound)) S.tosound = '';
  if(!NWAVES.includes(S.towave)) S.towave = '';
  if(S.toswell !== '' && !(+S.toswell >= 0 && +S.toswell <= 100)) S.toswell = ''; else if(S.toswell !== '') S.toswell = String(Math.round(+S.toswell));
  if(!['off','num','syl'].includes(S.count)) S.count = 'off';
  if(!COMPS.some(c => c[0] === S.fxc)) S.fxc = '0';
  if(!ROOMS.some(c => c[0] === S.fxr)) S.fxr = '0';
  if(!DELAYS.some(c => c[0] === S.fxd)) S.fxd = '0';
  if(!PANS.some(c => c[0] === S.fxp)) S.fxp = '0';
  Object.assign(S, tapeTidy(S));
  for(const k of [...FXLAYERS.flatMap(l => [l[3], l[4]]), 'fxpw', ...TAPE_KNOBS.map(t => t[0])]) S[k] = isFinite(+S[k]) && S[k] !== '' ? String(Math.max(0, Math.min(100, Math.round(+S[k])))) : FXDEFAULTS[k];
}

// ---- the preset lives in the URL: "72-Eb" plus only the settings that differ from the defaults,
//      e.g. ?p=72-Eb/b8/d4.1/k1  (b = loop bars, c0 = no count-in, d = drop-out on.off, k = click pattern, w0 = no drone, f = fine %).
//      A click preset has a c in front: ?p=c132-C/m7.223/k2/r2.8.160/t10 (m = meter.grouping, r = ramp step.every.cap,
//      t = session length in minutes or tl8 loops, nn / ns = count numbers / syllables). ----
// Breathe ("b-4-7-8-0-C…") and Tune ("t-Bb…") links are only read now: applyPreset turns them into Noise and Groove.
export function presetString(mode = S.mode){
  if(mode === 'noise'){                                   // n-pink plus e2.0.-3.-6.-9 (EQ) · w10 (waves, s) · s60 (depth) · t45 (minutes)
    const t = [`n-${S.ncolor}`];
    if(S.nmix !== '0') t.push('x' + S.nmix);                    // a quarter, half or three quarters of the way to the next brighter color
    if(S.neq !== NDEFAULTS.neq) t.push('e' + S.neq);
    if(S.nwave !== '0') t.push('w' + S.nwave);
    if(S.nswell !== NDEFAULTS.nswell) t.push('s' + S.nswell);
    if(S.len !== '0') t.push('t' + lenToken(S.len));
    if(S.tosound || S.towave !== '' || S.toswell !== '') t.push('a' + S.tosound + (S.towave !== '' ? '.w' + S.towave : '') + (S.toswell !== '' ? '.s' + S.toswell : ''));
    if(S.ndrone !== 'off') t.push('d' + NDCODE[S.ndrone] + '.' + S.key);        // the drone and its key: ds.C, dw.Eb, db.A
    if(S.nbr){ t.push('b' + S.nbr); if(S.ncue === 'count') t.push('k'); else if(S.ncue === 'off') t.push('q'); if(S.nhum === '1') t.push('h'); }   // b4-7-8-0 · k counts / q no cues · h hum
    return t.join('/');
  }
  const click = isClick(), t = [`${click ? 'c' : ''}${S.bpm}-${S.key}`];
  if(click && (S.meter !== '4' || S.group)) t.push('m' + S.meter + (S.group ? '.' + S.group : ''));
  if(S.bars !== DEFAULTS.bars) t.push('b' + S.bars);
  if(S.countin !== DEFAULTS.countin) t.push('c' + S.countin);
  if(S.drop !== DEFAULTS.drop) t.push('d' + S.drop.replace('-', '.'));
  if(S.beat) t.push('g' + S.beat + (S.kit === '808' ? '' : '.' + S.kit));   // a drum machine: gfunk, ghouse.909
  if(S.click !== (click && !S.beat ? '1' : 'off')) t.push(S.click === 'off' ? 'k0' : S.click === 'c' ? `kc${S.csub}.${S.cells}` : 'k' + S.click);
  if(S.wash !== DEFAULTS.wash) t.push('w0');
  t.push(...synthTokens());
  if(S.prog !== 'off') t.push('p' + S.prog + (S.prog === 'ld' ? S.lscale + S.lspan : S.prog === 'x' ? S.pcust : '') + (progOf(S.prog)[3] || S.pbars === '4' ? '' : '.' + S.pbars)
    + (S.prog === 'x' && S.pname ? '~' + S.pname.replace(/ /g, '_') : ''));   // p4, p5.2, pbl, px09m50~Blue_Moon
  if(!click && +S.fine) t.push('f' + S.fine);
  const r = ramp(); if(r) t.push(`r${r.step}.${r.every}.${r.cap}`);
  if(S.len !== '0') t.push('t' + lenToken(S.len));
  if(S.tobpm || S.tokey) t.push('a' + S.tobpm + (S.tokey ? '.' + S.tokey : ''));   // where the session arrives: a60.E, a60, a.E
  if(S.count !== 'off') t.push('n' + S.count[0]);
  if(S.bass !== 'off') t.push('l' + S.bass);                       // the bass line: lbeat (the beat's own), lplain, lfunk …
  if(S.arp !== 'off') t.push('ar' + S.arp + (S.arate === '8' ? '' : '.' + S.arate) + (S.aoct === '2' ? '.o2' : ''));   // the arpeggio: arup, arud.16, aralb.3.o2
  if(S.nlay === '1') t.push('z' + layerString());                   // Noise under the groove: zbrown,e0.0.0.-2.-4,w6,s60
  if(S.vowel !== '0') t.push('v' + (S.vowel === 'x' ? 'x' + S.vf : S.vowel === 'pat' ? `pat.${S.vper}.${patOf(S.vpat).join('-')}` : S.vowel));   // vpat.b.ma-me-mi-mo-mu   // the vowel on the drone: vah, vee, vx520.1400 (F1.F2 from the pad)
  t.push(...fxTokens());
  return t.join('/');
}
// ---- Noise under the groove: the noise fields as one token, a Noise preset's own tokens with commas between them. No
//      timer (the session's length is the groove's) and no key (the drone is the groove's; dw / db say that it follows).
export const layerString = () => presetString('noise').slice(2).split('/').filter((t, i) => !i || !/^(t|ds\.)/.test(t)).map((t, i) => i && /^d[wb]\./.test(t) ? t.slice(0, 2) : t).join(',');
export function parseLayer(str){
  const o = parseNoise('n-' + String(str).split(',').map(t => /^d[wb]$/.test(t) ? t + '.C' : t).join('/')); if(!o) return null;
  delete o.len; delete o.key; return o;
}
// The noise fields a Groove preset without the token starts from: the sound last used under a groove on this phone, else
// the last one in Noise by itself (without its timer, where it arrives and its drone), else pink.
function lastLayer(){
  let saved = {}; try{ saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; }catch(e){}
  const o = parseLayer(saved.layer || ''); if(o) return o;
  const n = parseNoise((saved.presets || {}).noise || ''); if(!n) return { ...NDEFAULTS };
  delete n.len; delete n.key; return { ...n, tosound:'', towave:'', toswell:'', ndrone:'off' };
}
// The effects: ec1 / ec2 compression · er (Room) / eh (Hall) with .level when not 30 · ed8 / ed8d / ed4 echo, the same.
// Those levels are the beat's. erl / edl carry every layer's (beat.bass.drone.arp.noise, erl.55.0.33.33.10) when they
// aren't what the first form alone means: reverb on the drone and the arpeggio at .6 of the beat's, echo on the beat only.
// The drone's motion: ep2 / ep1 / epb pan (a side per 2 bars, bar, beat) with .width when not 60. Tape: exd (the
// drone and arpeggio) / ext (the whole track; exts, extn, extsn with bass, noise) / exl and the layers' letters
// (exlbd: beat and drone; fx.js LAYERS), then .hiss.wow.flutter.saturation.age when any isn't its default (exd.30.60.20.40.70).
// ets / etm / etf (Phase, a detuned twin, until 2026-12-04) are still read, and dropped.
function fxTokens(){
  const t = [], lv = v => v === FXDEFAULTS.fxrl ? '' : '.' + v;
  if(S.fxc !== '0') t.push('ec' + S.fxc);
  if(S.fxr !== '0') t.push((S.fxr === 'hall' ? 'eh' : 'er') + lv(S.fxrl));
  if(S.fxd !== '0') t.push('ed' + S.fxd + lv(S.fxdl));
  // (also while the room or the echo is off, once an amount was set, so turning it back on after a relaunch finds them)
  const same = (o, i) => FXLAYERS.every(l => l[i] in o ? S[l[i]] === o[l[i]] : true), all = i => FXLAYERS.map(l => S[l[i]]).join('.');
  if(!same({ fxrl: S.fxr !== '0' ? S.fxrl : FXDEFAULTS.fxrl, ...oldReverb(S.fxrl) }, 3)) t.push('erl.' + all(3));
  if(!same({ fxdl: S.fxd !== '0' ? S.fxdl : FXDEFAULTS.fxdl, fxds:'0', fxdw:'0', fxda:'0', fxdn:'0' }, 4)) t.push('edl.' + all(4));
  if(S.fxp !== '0') t.push('ep' + S.fxp + (S.fxpw === FXDEFAULTS.fxpw ? '' : '.' + S.fxpw));
  // the amounts travel even with the tape off (ex0.…), so turning it off and on again, or a relaunch, keeps them
  { const v = TAPE_KNOBS.map(k => S[k[0]]), dflt = v.every((x, i) => x === FXDEFAULTS[TAPE_KNOBS[i][0]]);
    if(S.fxt !== '0' || !dflt) t.push('ex' + S.fxt + S.fxtl + (dflt ? '' : '.' + v.join('.'))); }
  return t;
}
function fxToken(t){
  let g;
  if((g = /^ec([12])$/.exec(t))) S.fxc = g[1];
  else if((g = /^e([rh])(?:\.(\d{1,3}))?$/.exec(t))){ S.fxr = g[1] === 'h' ? 'hall' : 'room'; if(g[2]) S.fxrl = String(+g[2]); Object.assign(S, oldReverb(S.fxrl)); }
  else if((g = /^ed(8d|8|4)(?:\.(\d{1,3}))?$/.exec(t))){ S.fxd = g[1]; if(g[2]) S.fxdl = g[2]; }
  else if((g = /^e([rd])l((?:\.\d{1,3}){5})$/.exec(t))) g[2].slice(1).split('.').forEach((v, i) => { S[FXLAYERS[i][g[1] === 'r' ? 3 : 4]] = String(+v); });
  else if((g = /^ep([12b])(?:\.(\d{1,3}))?$/.exec(t))){ S.fxp = g[1]; if(g[2]) S.fxpw = g[2]; }
  else if(/^et[smf](?:\.\d{1,3})?$/.test(t)){}                    // Phase: taken out, an old link still opens
  else if((g = /^ex([0d]|t[sn]*|l[bsdan]+)((?:\.\d{1,3}){5})?$/.exec(t))){ S.fxt = g[1][0]; S.fxtl = g[1].slice(1); if(g[2]) g[2].slice(1).split('.').forEach((v, i) => { S[TAPE_KNOBS[i][0]] = v; }); }
  else return false;
  return true;
}
// '@19:30' travels as t@1930; the rest as they are.
const lenToken = len => len[0] === '@' ? '@' + len.slice(1).replace(':', '') : len;
const lenFrom = (v, max, prefix) => {                   // a t token's value → a length, or null
  const at = /^@([01]\d|2[0-3])([0-5]\d)$/.exec(v); if(at) return `@${at[1]}:${at[2]}`;
  const g = new RegExp(`^(\\d{1,3}|${prefix}\\d{1,3})$`).exec(v); if(!g) return null;
  const n = +(g[1][0] === prefix ? g[1].slice(1) : g[1]);
  return n >= 1 && n <= (g[1][0] === prefix ? max : 120) ? g[1] : null;
};
// A link is a whole preset: missing tokens mean defaults. Accepts "?p" values and old "#" hashes.
// Returns false (and changes nothing) for anything that isn't a valid preset; a bad token is skipped.
export function applyPreset(str){
  if(typeof str !== 'string') return false;
  const [head, ...tokens] = str.replace(/^#/, '').split('/');
  const nz = parseNoise(str);
  if(nz){ Object.assign(S, { mode:'noise' }, nz); conform(); return true; }
  // Tune is gone (2026-12-20, David: Tune becomes Sing, inside Groove). An old Tune link or home-screen shortcut opens
  // Groove in its key: this phone's last Groove setup, or 96 on drums. (Its instrument, drums and ladder are dropped.)
  const tn = /^t-([A-G]b?)$/.exec(head);
  if(tn){
    if(!CHROMA.includes(tn[1])) return false;
    let last = ''; try{ last = ((JSON.parse(localStorage.getItem(STORE) || '{}') || {}).presets || {}).groove || ''; }catch(e){}
    if(!(last && !/^[tbn]-/.test(last) && applyPreset(last) && S.mode === 'groove')) applyPreset(`96-${tn[1]}`);
    S.key = tn[1]; conform();
    return true;
  }
  // Breathe is a pace inside Noise now (2026-12-20, David: "Breathe becomes a pace inside Noise"). An old Breathe link,
  // Recents tile or home-screen shortcut opens Noise breathing its pattern: this phone's last Noise sound (or pink), the
  // Wash rising with the breath as Breathe's swelled (n: no drone; h: the hum instead of it), its cues, its swell as the
  // depth, its minutes (cycles become the minutes they took). Its Synth tokens are dropped (Noise's drone is the Wash).
  const b = /^b-(\d+(?:\.5)?)-(\d+(?:\.5)?)-(\d+(?:\.5)?)-(\d+(?:\.5)?)-([A-G]b?)$/.exec(head);
  if(b){
    const d = b.slice(1, 5).map(Number);
    if(d.some(x => x > 30) || d.every(x => x === 0) || !KEYS.some(k => k[0] === b[5])) return false;
    let last = ''; try{ last = ((JSON.parse(localStorage.getItem(STORE) || '{}') || {}).presets || {}).noise || ''; }catch(e){}
    const base = parseNoise(last) || parseNoise('n-pink');
    Object.assign(S, { mode:'noise' }, base, { key:b[5], nbr: d.map(fmtN).join('-'), ncue:'phase', nhum:'0', ndrone:'with', len:'0', tosound:'', towave:'', toswell:'' });
    const C = d.reduce((x, y) => x + y, 0);
    for(const t of tokens){
      if(t === 'h'){ S.nhum = '1'; S.ndrone = 'off'; } else if(t === 'n'){ S.ndrone = 'off'; S.nhum = '0'; }
      else if(t === 'k') S.ncue = 'count'; else if(t === 'q') S.ncue = 'off';
      else if(t[0] === 's' && /^\d{1,3}$/.test(t.slice(1)) && +t.slice(1) <= 100) S.nswell = String(+t.slice(1));
      else if(t[0] === 't'){ const v = lenFrom(t.slice(1), 200, 'c'); if(v) S.len = v[0] === 'c' ? String(Math.max(1, Math.min(240, Math.ceil(+v.slice(1) * C / 60)))) : v; }
    }
    conform();
    return true;
  }
  const m = /^(c?)(\d{2,3})-([A-G]b?)$/.exec(head);
  if(!m || !KEYS.some(k => k[0] === m[3])) return false;
  const click = m[1] === 'c', bpm = +m[2];
  if(click ? (bpm < 40 || bpm > 240) : !TEMPOS.includes(bpm)) return false;
  Object.assign(S, { mode:'groove', bpm, key:m[3] }, DEFAULTS, SDEFAULTS, lastLayer(), { sound: click ? 'click' : 'drums', click: click ? '1' : 'off' });
  let kSeen = false;
  for(const t of tokens){
    const v = t.slice(1);
    if(synthToken(t) || fxToken(t)) continue;
    if(t[0]==='z'){ const l = parseLayer(v); if(l) Object.assign(S, l, { nlay:'1' }); continue; }      // Noise under the groove
    if(t[0]==='g' && click){ const g = /^([a-z]+(?:-(?:\d[0-9a-f]{8})*)?)(?:\.([a-z0-9]+))?$/.exec(v); if(g && beatOf(g[1])){ S.beat = g[1]; S.kit = g[2] && KITS.some(k => k.id === g[2]) ? g[2] : '808'; } }
    else if(t[0]==='b' && ['4','8','16'].includes(v)) S.bars = v;
    else if(t[0]==='c' && ['0','1'].includes(v)) S.countin = v;
    else if(t[0]==='d' && DROPS.includes(v.replace('.', '-'))) S.drop = v.replace('.', '-');
    else if(t[0]==='k'){ kSeen = true; const g = /^(0|[1234bostvdr]|c([1-4])\.([0-3]{2,32}))$/.exec(v);
      if(g){ if(g[1] === '0') S.click = 'off'; else if(g[2]){ S.click = 'c'; S.csub = g[2]; S.cells = g[3]; } else S.click = g[1]; } }
    else if(t==='w0') S.wash = 'off';
    else if(t[0]==='p'){ const g = /^(4|5|6|iv|mn|mi|bl|ch|ub|c4)(?:\.([1248]))?$/.exec(v), l = /^ld(c|maj|min|pen|wt|lyd|mix|dor|phr)([3458])(?:\.([1248]))?$/.exec(v);
      const x = new RegExp(`^x((?:[0-9ab][${QCODES}]?){1,12})(?:\\.([1248]))?(?:~(.+))?$`).exec(v);   // px09m50, px2n7d0j: your own chords, ~Blue_Moon their name
      if(g){ S.prog = g[1]; S.pbars = g[2] || '4'; } else if(l){ S.prog = 'ld'; S.lscale = l[1]; S.lspan = l[2]; S.pbars = l[3] || '4'; }   // (ub: up and back)
      else if(x){ S.prog = 'x'; S.pcust = x[1]; S.pbars = x[2] || '4'; S.pname = cleanName((x[3] || '').replace(/_/g, ' ')); } }
    else if(t[0]==='f' && !click && v !== '' && !isNaN(+v) && Math.abs(+v) <= 8) S.fine = String(Math.round(+v));
    else if(t[0]==='m' && click){ const g = /^([2-7])(?:\.(\d+))?$/.exec(v); if(g && METERS[g[1]] && (!g[2] || METERS[g[1]].groups.includes(g[2]))){ S.meter = g[1]; S.group = g[2] || ''; } }
    else if(t[0]==='r'){ const g = /^(-?\d{1,2})\.(\d{1,2})\.(\d{2,3})$/.exec(v);
      if(g && +g[1] && Math.abs(+g[1]) <= 20 && +g[2] >= 1 && +g[2] <= 64 && +g[3] >= 40 && +g[3] <= 240) S.ramp = `${+g[1]}-${+g[2]}-${+g[3]}`; }
    else if(t[0]==='t'){ const l = lenFrom(v, 99, 'l'); if(l) S.len = l; }
    else if(/^ar[a-z]/.test(t)){ const g = /^ar([a-z]+)(?:\.(3|16))?(\.o2)?$/.exec(t); if(g && arpOf(g[1])){ S.arp = g[1]; S.arate = g[2] || '8'; S.aoct = g[3] ? '2' : '1'; } }   // (before Arrive's a…)
    else if(t[0]==='a'){ const g = /^(\d{2,3})?(?:\.([A-G]b?))?$/.exec(v); if(g && v){ S.tobpm = g[1] || ''; S.tokey = g[2] || ''; } }   // where it arrives (conform checks)
    else if(t==='nn') S.count = 'num'; else if(t==='ns') S.count = 'syl';
    else if(t[0]==='l' && (v === 'beat' || lineOf(v))) S.bass = v;
    else if(t[0]==='v'){ const g = /^x(\d{3,4}\.\d{3,4})$/.exec(v); const q = /^pat\.([bs])\.([a-z-]+)$/.exec(v);
      if(vowelOf(v) || v === 'sol') S.vowel = v; else if(q && patOf(q[2].replace(/-/g, ' ')).length){ S.vowel = 'pat'; S.vper = q[1]; S.vpat = patOf(q[2].replace(/-/g, ' ')).join(' '); } else if(g){ S.vowel = 'x'; S.vf = g[1]; } }
  }
  if(S.beat && !kSeen) S.click = 'off';                  // a drum machine plays without the click unless the link says
  conform();
  return true;
}

// ---- remembered on this device (storage keys unchanged since the first version) ----
const STORE = 'backtrack';
// Each mode remembers its own last preset, so switching modes brings back where you were in that mode.
export function save(){
  keepSynth();
  let saved = {}; try{ saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; }catch(e){}
  const preset = presetString(), presets = { ...(saved.presets || {}), [S.mode]: preset }, layer = S.mode === 'groove' ? layerString() : saved.layer;
  try{ localStorage.setItem(STORE, JSON.stringify({ preset, presets, layer, key:S.key, bars:S.bars, countin:S.countin, fine:S.fine, dvol:S.dvol, bvol:S.bvol, avol:S.avol,
                                                    wash:S.wash, wvol:S.wvol, cvol:S.cvol, nvol:S.nvol, ndvol:S.ndvol, drop:S.drop, click:S.click, a4:S.a4, a4mine:S.a4mine, kstep:S.kstep, acc:S.acc, voice:S.voice, sync:S.sync, snudge:S.snudge, shuf:S.shuf, shufmin:S.shufmin })); }catch(e){}
}
// The Synth's sound, kept on this phone (2026-12-20, from Astra's review: draw a Synth sound, choose the Wash, reload,
// choose the Synth again, and the sound you drew was gone, because a preset with the Wash carries no Synth fields and a
// link sets every field). The last sound the Synth played is kept in backtrack-synth, and choosing the Synth from
// another drone brings it back (recallSynth, from the three Drone menus and a ladder's switch). A link or Recents tile
// that plays the Synth still plays its own sound, which then becomes the one kept.
const SYNTH_KEY = 'backtrack-synth', HEX = /^[0-9a-f]{1,16}$/;
function keepSynth(){
  if(S.dsrc !== 'synth') return;
  try{ localStorage.setItem(SYNTH_KEY, JSON.stringify({ snotes:S.snotes, stone:S.stone, soct:S.soct, stemp:S.stemp })); }catch(e){}
}
export function recallSynth(){
  let k = null; try{ k = JSON.parse(localStorage.getItem(SYNTH_KEY) || 'null'); }catch(e){}
  if(!k || typeof k !== 'object') return false;
  const ok = h => typeof h === 'string' && HEX.test(h) && /[1-9a-f]/.test(h);
  if(ok(k.snotes)) S.snotes = k.snotes;
  if(ok(k.stone)) S.stone = k.stone;
  if(['1', '2', '3'].includes(k.soct)) S.soct = k.soct;
  if(k.stemp === 'pure' || k.stemp === 'even') S.stemp = k.stemp;
  useSung();                                             // a kept Sung tone follows the Voice chosen since
  return true;
}
// Switch mode: restore that mode's last preset, keeping the key you're in (a voice's key doesn't change with the mode).
export function switchMode(mode){
  if(mode === 'tune') mode = 'groove';                 // (Tune is gone)
  if(mode === 'breathe') mode = 'noise';               // (Breathe is Noise's Breath pace)
  if(mode === S.mode) return false;
  let saved = {}; try{ saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; }catch(e){}
  const key = S.key, last = (saved.presets || {})[mode];
  const fresh = mode === 'noise' ? 'n-pink' : `96-${key}`;
  if(!applyPreset(last || fresh) || S.mode !== mode) applyPreset(fresh);
  if(S.key !== key){
    S.key = key;
    if(S.mode === 'groove') conform();   // the carried key may already be the Arrive destination
  }
  return true;
}
// ?p=… (current links), then #… (older links), then the last preset on this device, then the default.
// Volumes are per-device mixing taste and never come from a link.
// ---- the phone's own settings travel in a link as a starting point (&d=…, only what isn't default): iOS gives each
//      home-screen shortcut its own storage, so a shortcut made from this page, or someone opening a shared link for the
//      first time, adopts each setting it hasn't saved yet, once. Anything saved wins. (The View adds its own: viewer.js.)
//      a432 tuning (a446.3 matched) · dv/wv/cv/nv volumes in % · k4 key steps by 4ths · ns/nf/nb note names · vo… the Voice.
//      (ts…, th and tg, Tune's speed, cents and spectrogram until v124, are skipped.) ----
// `mix` (2026-12-15, David: a saved link "did not sound the same"): the levels and the tuning are the link's own, not a
// starting point. A link with `mix` sets all seven levels and A from its tokens (a missing one is its default), whatever
// this phone has saved; a link without it (older ones) still only seeds them. The other &d= settings stay starting points.
export function deviceTokens(){
  const t = ['mix'];
  if(S.a4 !== '440') t.push('a' + S.a4);
  for(const [c, k] of Object.entries(LEVELS)) if(Math.abs(+S[k] - +LEVEL0[k]) > 1e-6) t.push(c + Math.round(+S[k] * 100));
  if(S.kstep === '5') t.push('k4');
  if(S.acc !== 'key') t.push('n' + S.acc[0]);
  if(S.voice !== 'bass') t.push('vo' + S.voice);
  return t;
}
export let LINK_MIX = false;                            // this launch's link set the levels (desk.js drops its mutes then)
function seedDevice(saved){
  const d = new URLSearchParams(location.search).get('d'); if(!d) return;
  const ts = d.split('/'), mix = ts.includes('mix') && new URLSearchParams(location.search).has('p');
  if(mix){ LINK_MIX = true; Object.assign(S, LEVEL0, { a4:'440' }); }
  for(const t of ts){
    let m;
    if((m = /^a(\d{3}(?:\.\d)?)$/.exec(t)) && tuningOk(m[1])){ if(mix || saved.a4 == null){ S.a4 = m[1]; if(!TUNINGS.includes(m[1])) S.a4mine = m[1]; } }
    else if((m = /^(dv|bv|av|wv|cv|nv|nd)(\d{1,3})$/.exec(t))){ const k = LEVELS[m[1]]; if(mix || saved[k] == null) S[k] = String(Math.min(100, +m[2]) / 100); }
    else if(t === 'k4'){ if(saved.kstep == null) S.kstep = '5'; }
    else if((m = /^vo([a-z]+)$/.exec(t)) && VOICES.some(v => v[0] === m[1])){ if(saved.voice == null) S.voice = m[1]; }
    else if((m = /^n([sfb])$/.exec(t))){ if(saved.acc == null) S.acc = { s:'sharp', f:'flat', b:'both' }[m[1]]; }
  }
}
export function restore(){
  let saved = {};
  try{ saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; }catch(e){}
  if(CHROMA.includes(saved.key)) S.key = saved.key;   // Noise without a drone omits the key. Any explicit preset key wins.
  for(const k of ['bars','countin','fine','dvol','bvol','avol','wash','wvol','cvol','nvol','ndvol','drop','click','a4','a4mine','kstep','acc','voice','sync','snudge','shuf','shufmin']) if(saved[k] != null) S[k] = String(saved[k]);
  if(!ACCS.some(a => a[0] === S.acc)) S.acc = 'key';
  seedDevice(saved);
  if(S.click === 'on') S.click = '1';                   // saved before the click had patterns
  if(!applyPreset(new URLSearchParams(location.search).get('p')) && !applyPreset(location.hash) && !applyPreset(saved.preset || '')){
    S.bpm = 96; S.key = 'C'; conform();
  }
}
// The Synth's Sung tone for each Voice (2026-12-19, David chose one Sung tone that follows the Voice setting). A held sung
// vowel's source before the mouth shapes it: harmonics falling about 5–6 dB an octave (darker in low voices and a child's), plus the ring singers carry near
// 2.4–3.2 kHz (the singer's formant: lower and stronger in low voices, weak in a soprano's and a child's), placed for a
// note in the middle of the voice's Root range. The Vowel menu adds the mouth on top. Levels by ear, starting from guesses.
const RING = { bass:[2400, 2.2, 1], bari:[2600, 2, .9], tenor:[2800, 1.8, .85], alto:[3000, 1.1, .9], sop:[3200, .6, .95], child:[3400, .3, 1.05] };   // [ring Hz, its lift, the fall]
export const sungHex = v => { const [ring, lift, slope] = RING[v] || RING.bass; return hexOf(sungLevels(voiceOf(v)[4] * Math.pow(2, 6 / 12), ring, lift, slope)); };
for(const v of VOICES) SUNG.add(sungHex(v[0]));
export function useSung(){
  const h = sungHex(S.voice), row = TONES.find(t => t[0] === 'sung'); row[2] = h;
  if(SUNG.has(S.stone)) S.stone = h;                     // a Sung drone follows the Voice
}

// ---- Programming (2026-11-26, David: "scheduled programming … the same Groove setting that changes as the day
//      progresses"). Three parts of the day, each a Groove preset with a start time; when you press play from stopped,
//      the clock picks the part (the latest start at or before now; before the first, last night's). Before sleep's
//      groove hands over to the Noise when its session ends. Kept on this phone in backtrack-programming. ----
export const PARTS = [
  { id:'morning', name:'Morning',      at:'05:00', p:'c112-C/gfunk.909' },         // high energy
  { id:'drive',   name:'Drive home',   at:'16:00', p:'96-C/t30/a72' },             // winds down over the drive
  { id:'sleep',   name:'Before sleep', at:'21:00', p:'72-C/t20/a60', noise:true },  // down to 60, then the Noise
];
const PG_KEY = 'backtrack-programming', HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
let PG = null;
export function programming(){
  if(PG) return PG;
  let s = {}; try{ s = JSON.parse(localStorage.getItem(PG_KEY) || '{}') || {}; }catch(e){}
  const saved = Array.isArray(s.parts) ? s.parts : [];
  PG = { on: s.on === true, parts: PARTS.map((d, i) => { const x = saved[i] || {};
    return { ...d, at: HHMM.test(x.at) ? x.at : d.at, p: typeof x.p === 'string' && x.p ? x.p : d.p }; }) };
  return PG;
}
export function saveProgramming(){
  const pg = programming();
  try{ localStorage.setItem(PG_KEY, JSON.stringify({ on: pg.on, parts: pg.parts.map(x => ({ at:x.at, p:x.p })) })); }catch(e){}
}
const minutesOf = at => +at.slice(0, 2) * 60 + +at.slice(3, 5);
// The part playing at this time of day (its index).
export function partAt(date = new Date()){
  const now = date.getHours() * 60 + date.getMinutes();
  const order = programming().parts.map((x, i) => ({ i, m: minutesOf(x.at) })).sort((a, b) => a.m - b.m);
  let pick = order[order.length - 1];
  for(const x of order) if(x.m <= now) pick = x;
  return pick.i;
}
// A part's setup in words, without changing S: "96 C R&B · to 72 bpm in 30 min".
export function presetLabel(str){
  const keep = { ...S }; let out = '';
  if(applyPreset(str) && S.mode === 'groove'){
    const len = S.len === '0' ? '' : S.len[0] === '@' ? lenLabel() : (S.len[0] === 'l' ? 'over ' : 'in ') + lenLabel().replace(/^1 loops$/, '1 loop');   // "in 20 min", "over 8 loops", "until 9:30 PM"
    out = [grooveHome(S), [arriveLine(), len].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  }
  for(const k of Object.keys(S)) if(!(k in keep)) delete S[k];
  Object.assign(S, keep);
  return out;
}
