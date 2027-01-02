// The five-string banjo: what the banjo lab (banjo-lab.html) knows, without its page. Pure: no DOM, no Web Audio, no
// settings. Tests: tools/test-banjo.mjs. Strings are numbered as banjo players do: 1 is nearest the floor, 5 is the short
// one by the thumb. Open G tuning (gDGBD). The lab is built on three chords and a strum (David, 2027-01-01: "Just strumming
// for now"); BackTrack's own chord boxes have their banjo in js/fret.js, and the tests hold the two to the same shapes. What the
// page says about all this is in js/banjo-words.js.
export const OPEN = { 5:67, 4:50, 3:55, 2:59, 1:62 };
export const ORDER = [5, 4, 3, 2, 1];                                 // left → right with the banjo standing up, facing you
export const STRING = { 5:'high G', 4:'low D', 3:'G', 2:'B', 1:'high D' };
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = m => NOTES[((Math.round(m) % 12) + 12) % 12];
export const pitchName = m => noteName(m) + (Math.floor(Math.round(m) / 12) - 1), hertz = m => 440 * 2 ** ((m - 69) / 12);   // 'D3', as a tuner shows it

// ---- the three chords of G ----
// fr: the frets on strings 4 3 2 1; fg: the fingers (1 index, 2 middle, 3 ring, 0 open), both as Deering teaches them. The 5th
// string is never held: its G rings through all three.
export const CHORDS = {
  G:  { fr:[0, 0, 0, 0], fg:[0, 0, 0, 0], root:7 },
  C:  { fr:[2, 0, 1, 2], fg:[2, 0, 1, 3], root:0 },
  D7: { fr:[0, 2, 1, 0], fg:[0, 2, 1, 0], root:2 },
};
export const fretOn = (chord, s) => s === 5 ? 0 : CHORDS[chord]?.fr[4 - s] ?? 0;      // ('open', or the scale: nothing held)
export const midiOn = (chord, s) => OPEN[s] + fretOn(chord, s);
// the key's scale, one octave [string, fret], ending on the short string
export const SCALE = [[3, 0], [3, 2], [2, 0], [2, 1], [1, 0], [1, 2], [1, 4], [5, 0]];

// ---- two strings together ----
// Each distance (in half steps): the plain frequency ratio it sits closest to, lower string : higher, its name, and whether it is
// generally heard as consonant. Small numbers coincide often; 8 against 9 is the one dissonance here.
const INTERVAL = { 2:[8, 9, 'major 2nd', false], 3:[5, 6, 'minor 3rd', true], 4:[4, 5, 'major 3rd', true], 5:[3, 4, 'perfect 4th', true], 7:[2, 3, 'perfect 5th', true] };
export const PAIRS = [[4, 3], [3, 2], [2, 1]];
export function pairOf(chord, [a, b]){ const lo = midiOn(chord, a), hi = midiOn(chord, b), [x, y, name, consonant] = INTERVAL[hi - lo]; return { lo, hi, x, y, name, consonant }; }

// ---- the strum ----
// One bar of eight slots (1 & 2 & 3 & 4 &). D: brush down, toward the floor, across all five strings; U: back up over the four
// long ones; a dot: the strings ring on.
export const STROKE = { D:[5, 4, 3, 2, 1], U:[1, 2, 3, 4], '.':[] };
export const COUNT = ['1', '&', '2', '&', '3', '&', '4', '&'];
export const STRUMS = [{ id:'one', p:'D.......' }, { id:'half', p:'D...D...' }, { id:'four', p:'D.D.D.D.' }, { id:'back', p:'..D...D.' }, { id:'ddu', p:'D.DUD.DU' }];
export const strumOf = id => STRUMS.find(p => p.id === id) || STRUMS[2];
// the strokes of one bar: when its chord changes halfway and the strum has nothing left by then, one stroke brings the new chord in
export function strokesIn(id, bar){ const p = strumOf(id).p; return bar.includes('/') && !/[DU]/.test(p.slice(4)) ? p.slice(0, 4) + 'D...' : p; }
export const CHANGES = ['G-D7', 'G-C', 'C-D7', 'G-C-D7-G'];          // a chord a bar
// what a stroke sounds: [{ s, midi, dt }], dt seconds after the beat (the strings are crossed one by one)
export const strumNotes = (stroke, chord) => STROKE[stroke].map((s, i) => ({ s, midi:midiOn(chord, s), dt:i * .014 }));

// ---- songs ----
// A bar: its chord (two with a slash: half a bar each), its words, and its tune as letters with a length in beats (c and d sit
// above G A B, F is F♯, z is a rest), an octave above the strings so it carries over them. A | in the words is where beat 3 falls
// in a bar of two chords. t: a tempo to start from; cols: bars to a row of the chart; line: bars to a line of the verse; pick: the
// last bar's tune leads into the first, so the count-in sings it. All three are traditional.
const lou = 'B1G1B.5B.25B.25d1', louD = 'A1F1A.5A.25A.25c1', fly = 'B.5B.25B.25G.5G.25G.25B.5B.5d1', flyD = 'A.5A.25A.25F.5F.25F.25A.5A.5c1', end = ['D7/G', 'Skip to my Lou, my |darling.', 'A.5B.25c.25B.5A.5G1G1'];
const LOU = 'Lou, Lou, skip to my Lou,', FLY = 'Fly’s in the buttermilk, shoo, fly, shoo,', four = 'B1B1B1B1';
export const SONGS = [
  { id:'lou', name:'Skip to My Lou', t:80, cols:2, line:1,
    bars:[['G', LOU, lou], ['D7', LOU, louD], ['G', LOU, lou], end, ['G', FLY, fly], ['D7', FLY, flyD], ['G', FLY, fly], end] },
  { id:'saints', name:'When the Saints', t:100, cols:4, line:4, pick:true,
    bars:[['G', 'saints', 'd4'], ['G', 'go marching', 'z1G1B1c1'], ['G', 'in,', 'd4'], ['G', 'oh, when the', 'z1G1B1c1'], ['G', 'saints go', 'd2B2'], ['G', 'marching', 'G2B2'], ['D7', 'in,', 'A4'], ['D7', 'oh, Lord, I', 'z1B1B1A1'],
      ['G', 'want to', 'G3B1'], ['G', 'be in that', 'B2d1d1'], ['C', 'number,', 'd1c3'], ['C', 'when the', 'z2B1c1'], ['G', 'saints go', 'd2B2'], ['D7', 'marching', 'G2A2'], ['G', 'in.', 'G4'], ['G', '(Oh, when the)', 'z1G1B1c1']] },
  { id:'cabbage', name:'Boil Them Cabbage', t:100, cols:4, line:2,
    bars:[['G', 'Boil them cabbage', four], ['C', 'down, down,', 'c2c2'], ['G', 'turn them hoecakes', four], ['D7', '’round. The', 'A3B1'], ['G', 'only song that', four], ['C', 'I can sing is', 'c1c1c1c1'], ['G/D7', 'boil them |cabbage', 'B1B1A1A1'], ['G', 'down.', 'G4']] },
];
export const songOf = id => SONGS.find(s => s.id === id) || SONGS[0];
export const chordAt = (bar, slot) => { const [a, b] = bar.split('/'); return b && slot >= 4 ? b : a; };
// the words a line of the verse at a time, in the pieces that share a chord. half: which half of its bar, or -1 for all of it.
// say: the chord is written over it, as in a songbook: where a line begins, and wherever the chord changes
export function versesOf(S){
  const out = []; let was = '';
  S.bars.forEach(([c, words], bar) => { if(bar % S.line === 0) out.push([]); const two = words.split('|'), line = out.at(-1); two.forEach((w, i) => { const chord = chordAt(c, i * 4); line.push({ bar, half: two[1] ? i : -1, chord, words:w.trim(), say: !line.length || chord !== was }); was = chord; }); });
  return out;
}
// from this bar and slot of a row of chords that goes round: the next chord that differs, and the bar lines until then (0: on beat 3 of this bar)
export function nextIn(row, bar, slot){
  const half = i => chordAt(row[(i >> 1) % row.length], i % 2 * 4), now = 2 * bar + (slot >> 2);
  for(let i = now + 1; i <= now + 2 * row.length; i++) if(half(i) !== half(now)) return { chord:half(i), bars:(i >> 1) - bar };
  return null;
}
const PITCH = { F:66, G:67, A:69, B:71, c:72, d:74 };
export function tuneOf(txt){ const out = []; let at = 0; for(const [, k, n] of txt.matchAll(/([A-Gcdz])(\.?\d+)/g)){ if(k !== 'z') out.push({ at, len:+n, midi:PITCH[k] }); at += +n; } return out; }

// ---- the tuner ----
// midi: what was heard (fractional). want: the string being tuned, or 0 for whichever is nearest. cents: + is sharp.
export function readString(midi, want = 0){
  const s = want || ORDER.reduce((b, x) => Math.abs(OPEN[x] - midi) < Math.abs(OPEN[b] - midi) ? x : b, 1);
  return { s, cents: 100 * (midi - OPEN[s]), heard: noteName(midi) };
}
// what to do about it. A string more than three frets off may simply be the wrong one.
export const turnFor = c => { const a = Math.abs(c); return a <= 3 ? 'ok' : a > 350 ? 'far' : a <= 20 ? (c < 0 ? 'bitFlat' : 'bitSharp') : c < 0 ? 'flat' : 'sharp'; };
// where c cents sit on the tuner's scale, −1 … 1: ±50 cents wide, and finer toward the middle, where a cent is six times as wide as at the ends
export const GAUGE = 50, gaugeAt = c => Math.asinh(Math.max(-GAUGE, Math.min(GAUGE, c)) / 8) / Math.asinh(GAUGE / 8);

// ---- the address: the whole view, so a teacher can send exactly what they mean ----
export const LESSONS = [['tune', 'Strings'], ['chords', 'Chords'], ['strum', 'Strum'], ['songs', 'Songs']];
export const TMIN = 40, TMAX = 180;
export function readLink(q){
  const p = new URLSearchParams(q), pick = (v, ok, d) => ok.includes(v) ? v : d, t = Math.round(+p.get('t'));
  const l = pick(p.get('l'), LESSONS.map(x => x[0]), 'tune'), s = pick(p.get('s'), SONGS.map(x => x.id), 'lou');
  return { l, c: pick(p.get('c'), [...Object.keys(CHORDS), ...(l === 'chords' ? ['scale'] : [])], 'G'), x: l === 'strum' ? pick(p.get('x'), CHANGES, '') : '',
    p: pick(p.get('p'), STRUMS.map(x => x.id), 'four'), s, v: pick(p.get('v'), ['folk', 'manual'], ''), t: t >= TMIN && t <= TMAX ? t : l === 'songs' ? songOf(s).t : 60 };
}
export function writeLink(st){
  const q = [`l=${st.l}`];
  if(st.l === 'chords') q.push(`c=${st.c}`);
  if(st.l === 'strum') q.push(`p=${st.p}`, st.x ? `x=${st.x}` : `c=${st.c}`, `t=${st.t}`);
  if(st.l === 'songs') q.push(`s=${st.s}`, `p=${st.p}`, `t=${st.t}`);
  if(st.v === 'folk') q.push('v=folk');
  return '?' + q.join('&');
}

// ---- the sound ----
// A plucked string (Karplus–Strong): a burst of noise goes round a delay line one period long, losing its top first. Picked
// close to the bridge, over a drum head that rings near 300 and 700 Hz and swallows the string quickly: that's the banjo in it.
export function pluck(sr, midi, sec = 1.8){
  const hz = 440 * 2 ** ((midi - 69) / 12), n = Math.round(sr * sec), out = new Float32Array(n);
  const b = .32, period = sr / hz - b, N = Math.floor(period - .2), fr = period - N, ap = (1 - fr) / (1 + fr);   // the one-zero filter and the allpass make up the fraction of a sample
  const g = 10 ** (-3 / (hz * 1.5));                                  // −60 dB after about a second and a half
  const line = new Float32Array(N); let seed = 977 + midi * 131, lp = 0;
  for(let i = 0; i < N; i++){ seed = (seed * 16807) % 2147483647; const w = seed / 1073741823.5 - 1; lp += .8 * (w - lp); line[i] = lp; }
  const pick = Math.max(1, Math.round(N * .11)), ex = line.slice(); let mean = 0;
  for(let i = 0; i < N; i++){ line[i] = ex[i] - ex[(i - pick + N) % N]; mean += line[i] / N; }
  for(let i = 0; i < N; i++) line[i] -= mean;
  let p = 0, x1 = 0, ax = 0, ay = 0;
  for(let i = 0; i < n; i++){
    const x = line[p]; out[i] = x;
    const f = g * ((1 - b) * x + b * x1); x1 = x;
    ay = ap * f + ax - ap * ay; ax = f; line[p] = ay; p = (p + 1) % N;
  }
  // the head: two resonances added to the string itself
  const head = (f0, q, amt) => { const w = 2 * Math.PI * f0 / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, c = -2 * Math.cos(w) / a0, d = (1 - al) / a0, k = al / a0;
    let a = 0, b2 = 0, y = 0, z = 0; return v => { const r = k * (v - b2) - c * y - d * z; b2 = a; a = v; z = y; y = r; return amt * r; }; };
  const h1 = head(310, 2, 1.2), h2 = head(720, 1.6, 1.5); let top = 0;
  for(let i = 0; i < n; i++){ const v = out[i]; out[i] = .6 * v + h1(v) + h2(v); top = Math.max(top, Math.abs(out[i])); }
  const fade = Math.round(sr * .08); for(let i = 0; i < n; i++) out[i] *= .8 / top * Math.min(1, (n - i) / fade);
  return out;
}
