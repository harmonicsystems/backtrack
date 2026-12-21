// About BackTrack (about.html, Setup ▸ Save ▸ Labs): 24 listening examples and the glossary's words.
// An example is a few seconds of sound scheduled on any context (the page's live one, or an OfflineAudioContext in a
// check) and a still picture drawn from the same numbers. `play(c, out, t)` returns each part's [start, end] in seconds
// from t; `draw(g, w, h, C, part)` lights the part sounding (−1: nothing playing, everything shown). No DOM, no settings.
import { TONES, levelsOf } from './synth.js';
import { VOWELS } from './vowel.js';
import { roomBuffer } from './fx.js';

export const GROUPS = [
  ['sound', 'Sound', 'What a sound is made of, before it is music.'],
  ['notes', 'Notes', 'How sounds become notes, scales and chords.'],
  ['time', 'Time', 'How music is laid out in time.'],
  ['voice', 'Voice and space', 'What the mouth and the room add.'],
];

/* ---------- sound helpers (any BaseAudioContext) ---------- */
const hz = m => 440 * 2 ** ((m - 69) / 12);                    // a piano key (MIDI number) in hertz, A = 440
const C4 = 60;
// a steady tone with soft edges
function tone(c, out, f, t, d, gain = .22, wave = null){
  const o = c.createOscillator(), g = c.createGain();
  if(wave) o.setPeriodicWave(wave);
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02);
  g.gain.setValueAtTime(gain, Math.max(t + .02, t + d - .06)); g.gain.linearRampToValueAtTime(0, t + d);
  o.connect(g).connect(out); o.start(t); o.stop(t + d + .02);
  return o;
}
const waveOf = (c, lv) => { const re = new Float32Array(lv.length + 1), im = new Float32Array(lv.length + 1); lv.forEach((v, i) => { im[i + 1] = v; }); return c.createPeriodicWave(re, im); };
const SOFT = [1, .5, .28, .16, .1, .06];                        // a mellow note: each harmonic about half the one before
// a struck note that rings and fades, for the examples about notes
function note(c, out, m, t, d = .5, gain = .2){
  const o = c.createOscillator(), g = c.createGain();
  o.setPeriodicWave(waveOf(c, SOFT)); o.frequency.value = hz(m);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .012);
  g.gain.setTargetAtTime(gain * .35, t + .012, d * .45); g.gain.setTargetAtTime(0, t + d, .05);
  o.connect(g).connect(out); o.start(t); o.stop(t + d + .35);
}
// the metronome's click: a short high tick, higher and louder on an accent (as the app's click)
function click(c, out, t, level = 2){
  if(!level) return;
  const o = c.createOscillator(), g = c.createGain(), v = [0, .1, .2, .3][level];
  o.frequency.value = level === 3 ? 1600 : 1100;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(.0005, t + .055);
  o.connect(g).connect(out); o.start(t); o.stop(t + .07);
}
// seeded noise, so every play (and every check) is the same sound
function noiseBuf(c, color = 'white', sec = 1.5){
  const n = Math.ceil(sec * c.sampleRate), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  let s = 0x2545f491 >>> 0;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; };
  let b0 = 0, b1 = 0, b2 = 0, last = 0, pk = 1e-6;
  for(let i = 0; i < n; i++){
    const x = rnd();
    if(color === 'pink'){ b0 = .99765 * b0 + x * .099046; b1 = .963 * b1 + x * .2965164; b2 = .57 * b2 + x * 1.0526913; d[i] = b0 + b1 + b2 + x * .1848; }
    else if(color === 'brown'){ last = (last + .02 * x) / 1.02; d[i] = last; }
    else d[i] = x;
    pk = Math.max(pk, Math.abs(d[i]));
  }
  for(let i = 0; i < n; i++) d[i] /= pk;
  return buf;
}
function noise(c, out, t, d, gain, color = 'white', filter = null){
  const src = c.createBufferSource(), g = c.createGain(); src.buffer = noiseBuf(c, color, d + .1);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .03); g.gain.setValueAtTime(gain, t + d - .08); g.gain.linearRampToValueAtTime(0, t + d);
  let n = src; if(filter){ const f = c.createBiquadFilter(); f.type = filter[0]; f.frequency.value = filter[1]; src.connect(f); n = f; }
  n.connect(g).connect(out); src.start(t); src.stop(t + d + .05);
}
// a small drum kit made from scratch: a falling sine, filtered noise, a tick of hiss
function kick(c, out, t){
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + .12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + .26);
  o.connect(g).connect(out); o.start(t); o.stop(t + .3);
}
function hit(c, out, t, type, freq, len, gain){
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf(c, 'white', len + .05); f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + len + .02);
}
const snare = (c, out, t) => { hit(c, out, t, 'bandpass', 1900, .16, .5); tone(c, out, 190, t, .09, .14); };
const hat = (c, out, t, gain = .12) => hit(c, out, t, 'highpass', 7000, .045, gain);
// three notes at once, softly: a chord
const chord = (c, out, ms, t, d, gain = .12) => ms.forEach(m => note(c, out, m, t, d, gain));

/* ---------- drawing helpers ---------- */
const MONO = '11px "IBM Plex Mono", ui-monospace, monospace', SANS = '600 12px Inter, system-ui, sans-serif';
const lit = (g, part, i) => { g.globalAlpha = part < 0 || part === i ? 1 : .28; };
function label(g, C, text, x, y, align = 'left', strong = false){ g.font = strong ? SANS : MONO; g.textAlign = align; g.fillStyle = strong ? C.t : C.m; g.fillText(text, x, y); }
// a wave y(x) across a box, x in cycles
function wave(g, color, x0, y0, w, h, fn, cycles, width = 2){
  g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.beginPath();
  const n = Math.max(60, Math.round(w * 3));
  for(let i = 0; i <= n; i++){ const x = x0 + i / n * w, y = y0 + h / 2 - fn(i / n * cycles) * h / 2; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
}
const sine = x => Math.sin(2 * Math.PI * x);
const axis = (g, C, x0, x1, y) => { g.strokeStyle = C.b; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
// one cycle of a tone built from harmonic levels, scaled to ±1
function shape(lv){
  let pk = 0; for(let i = 0; i < 200; i++){ let s = 0; lv.forEach((v, k) => { s += v * Math.sin(2 * Math.PI * (k + 1) * i / 200); }); pk = Math.max(pk, Math.abs(s)); }
  return x => { let s = 0; lv.forEach((v, k) => { s += v * Math.sin(2 * Math.PI * (k + 1) * x); }); return s / (pk || 1); };
}
// a slice of piano keyboard from MIDI lo to hi (white keys at both ends), marks: { midi: [label, part] }
const BLACK = [1, 3, 6, 8, 10];
function keyboard(g, C, x0, y0, w, h, lo, hi, marks, part){
  const whites = []; for(let m = lo; m <= hi; m++) if(!BLACK.includes(m % 12)) whites.push(m);
  const kw = w / whites.length, X = {};
  whites.forEach((m, i) => { X[m] = x0 + (i + .5) * kw; g.fillStyle = C.s; g.strokeStyle = C.b; g.lineWidth = 1; g.beginPath(); g.roundRect(x0 + i * kw + .5, y0, kw - 1, h, 3); g.fill(); g.stroke(); });
  for(let m = lo; m <= hi; m++) if(BLACK.includes(m % 12)){ const i = whites.indexOf(m - 1); X[m] = x0 + (i + 1) * kw; g.fillStyle = C.m; g.beginPath(); g.roundRect(X[m] - kw * .3, y0, kw * .6, h * .6, 2); g.fill(); }
  for(const m in marks){ const [text, p] = marks[m], bl = BLACK.includes(m % 12), y = y0 + h * (bl ? .4 : .78), r = Math.min(9, kw * .32);
    lit(g, part, p); g.fillStyle = C.p; g.beginPath(); g.arc(X[m], y, r, 0, 2 * Math.PI); g.fill();
    g.fillStyle = C.on; g.font = '600 10px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(text, X[m], y + 3.5); g.globalAlpha = 1; }
}
// rows of beat marks: cells = [[x 0…1, level 1…3]]
function dots(g, C, x0, y, w, cells, r = 5){
  for(const [x, lv] of cells){ g.fillStyle = lv === 3 ? C.a : C.p; g.beginPath(); g.arc(x0 + x * w, y, lv === 1 ? r * .55 : lv === 3 ? r * 1.25 : r, 0, 2 * Math.PI); g.fill(); }
}

/* ---------- the examples ---------- */
const seq = (durs, gap = 0) => { let t = 0; return durs.map(d => { const s = [t, t + d]; t += d + gap; return s; }); };
const NOTE = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12], SOLFA = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'do'];
const TIMBRES = ['pure', 'reed', 'strings'].map(id => TONES.find(t => t[0] === id));
const V3 = ['ah', 'ee', 'oo'].map(id => VOWELS.find(v => v[0] === id));

export const EXAMPLES = [
  /* ----- Sound ----- */
  { id: 'tone', group: 'sound', title: 'A pure tone',
    hear: 'The plainest sound there is: the air pressing and pulling back evenly, 220 times a second.',
    parts: ['220 Hz'],
    play(c, out, t){ tone(c, out, 220, t, 2.4); return seq([2.4]); },
    draw(g, w, h, C){ axis(g, C, 10, w - 10, h / 2); wave(g, C.p, 10, 18, w - 20, h - 36, sine, 4, 2.5); label(g, C, 'one cycle', 10 + (w - 20) / 8, h - 6, 'center'); } },

  { id: 'pitch', group: 'sound', title: 'Low and high',
    hear: 'Pitch is speed. The second tone vibrates four times as fast, so it sounds two octaves higher.',
    parts: ['110 Hz', '440 Hz'],
    play(c, out, t){ const s = seq([1.2, 1.2], .15); tone(c, out, 110, t + s[0][0], 1.2, .3); tone(c, out, 440, t + s[1][0], 1.2, .18); return s; },
    draw(g, w, h, C, part){ const hh = (h - 14) / 2;
      [[1.5, 'low · 110 Hz'], [6, 'high · 440 Hz']].forEach(([n, text], i) => { lit(g, part, i); wave(g, C.p, 10, 6 + i * hh + 12, w - 20, hh - 18, sine, n); label(g, C, text, 10, 6 + i * hh + 9); }); g.globalAlpha = 1; } },

  { id: 'loud', group: 'sound', title: 'Quiet and loud',
    hear: 'The same pitch twice. Only the size of the wave changes: its amplitude.',
    parts: ['quiet', 'loud'],
    play(c, out, t){ const s = seq([1.2, 1.2], .15); tone(c, out, 220, t + s[0][0], 1.2, .04); tone(c, out, 220, t + s[1][0], 1.2, .32); return s; },
    draw(g, w, h, C, part){ const hw = (w - 30) / 2; axis(g, C, 10, w - 10, h / 2);
      [[.22, 'quiet'], [1, 'loud']].forEach(([a, text], i) => { lit(g, part, i); wave(g, C.p, 10 + i * (hw + 10), 16, hw, h - 34, x => a * sine(x), 3, 2.5); label(g, C, text, 10 + i * (hw + 10), h - 4); }); g.globalAlpha = 1; } },

  { id: 'octave', group: 'sound', title: 'An octave',
    hear: 'Double the speed and you get the same note, higher. Together they blend almost into one.',
    parts: ['220 Hz', '440 Hz', 'together'],
    play(c, out, t){ const s = seq([1, 1, 1.6], .1); tone(c, out, 220, t + s[0][0], 1); tone(c, out, 440, t + s[1][0], 1, .16); tone(c, out, 220, t + s[2][0], 1.6, .18); tone(c, out, 440, t + s[2][0], 1.6, .12); return s; },
    draw(g, w, h, C, part){ axis(g, C, 10, w - 10, h / 2);
      g.globalAlpha = part < 0 || part !== 1 ? 1 : .28; wave(g, C.p, 10, 16, w - 20, h - 34, sine, 2, 2.5);
      g.globalAlpha = part < 0 || part !== 0 ? 1 : .28; wave(g, C.a, 10, 16, w - 20, h - 34, x => .7 * sine(2 * x), 2, 2); g.globalAlpha = 1;
      label(g, C, 'two fast cycles fit in each slow one', w / 2, h - 4, 'center'); } },

  { id: 'harmonics', group: 'sound', title: 'Harmonics',
    hear: 'One low note, built up a layer at a time. Each layer vibrates 2, 3, 4… times as fast as the first. You still hear one note; it just gets richer.',
    parts: ['1', '1–2', '1–3', '1–4', '1–8'],
    play(c, out, t){ const s = seq([.9, .9, .9, .9, 1.6]), end = s[4][1], from = [0, 1, 2, 3, 4, 4, 4, 4];
      for(let k = 1; k <= 8; k++){ const a = s[from[k - 1]][0]; tone(c, out, 110 * k, t + a, end - a, .2 / k); } return s; },
    draw(g, w, h, C, part){ const n = [1, 2, 3, 4, 8][part < 0 ? 4 : part], bw = (w - 20) / 8;
      axis(g, C, 10, w - 10, h - 20);
      for(let k = 1; k <= 8; k++){ const bh = (h - 34) / k; g.globalAlpha = k <= n ? 1 : .2; g.fillStyle = C.p; g.beginPath(); g.roundRect(10 + (k - 1) * bw + bw * .2, h - 20 - bh, bw * .6, bh, 3); g.fill(); g.globalAlpha = 1;
        label(g, C, k === 1 ? '110' : String(110 * k), 10 + (k - .5) * bw, h - 6, 'center'); } } },

  { id: 'timbre', group: 'sound', title: 'Timbre',
    hear: 'One pitch, three colours. What changes is the recipe of harmonics, which changes the shape of the wave.',
    parts: TIMBRES.map(t => t[1]),
    play(c, out, t){ const s = seq([1.2, 1.2, 1.2], .12); TIMBRES.forEach((T, i) => tone(c, out, 220, t + s[i][0], 1.2, i ? .16 : .24, waveOf(c, [...levelsOf(T[2])]))); return s; },
    draw(g, w, h, C, part){ const cw = (w - 40) / 3;
      TIMBRES.forEach((T, i) => { lit(g, part, i); wave(g, C.p, 10 + i * (cw + 10), 8, cw, h - 30, shape([...levelsOf(T[2])]), 2, 2); label(g, C, T[1], 10 + i * (cw + 10) + cw / 2, h - 5, 'center'); }); g.globalAlpha = 1; } },

  { id: 'beating', group: 'sound', title: 'Beating',
    hear: 'Two tones 3 Hz apart. They drift in and out of step, so you hear one note that swells three times a second. This is the sound of “nearly in tune”.',
    parts: ['220 Hz + 223 Hz'],
    play(c, out, t){ tone(c, out, 220, t, 3.2, .16); tone(c, out, 223, t, 3.2, .16); return seq([3.2]); },
    draw(g, w, h, C){ axis(g, C, 10, w - 10, h / 2 - 4);
      wave(g, C.p, 10, 8, w - 20, h - 32, x => Math.cos(Math.PI * x) * Math.sin(2 * Math.PI * x * 11), 3, 1.5);
      wave(g, C.a, 10, 8, w - 20, h - 32, x => Math.abs(Math.cos(Math.PI * x)), 3, 2);
      label(g, C, 'one second: three swells', w / 2, h - 5, 'center'); } },

  { id: 'noise', group: 'sound', title: 'Noise',
    hear: 'Every pitch at once. White is all hiss; pink leans lower, like steady rain; brown lower still, like a far-off waterfall.',
    parts: ['white', 'pink', 'brown'],
    play(c, out, t){ const s = seq([1.3, 1.3, 1.3], .12); [['white', .1], ['pink', .22], ['brown', .4]].forEach(([col, gn], i) => noise(c, out, t + s[i][0], 1.3, gn, col)); return s; },
    draw(g, w, h, C, part){ const cw = (w - 40) / 3;
      [['white', 0], ['pink', .45], ['brown', .9]].forEach(([name, fall], i) => { const x = 10 + i * (cw + 10), top = 14, bot = h - 22;
        lit(g, part, i); g.fillStyle = C.p; g.beginPath(); g.moveTo(x, bot); g.lineTo(x, top); g.lineTo(x + cw, top + (bot - top) * fall); g.lineTo(x + cw, bot); g.closePath(); g.fill();
        label(g, C, name, x + cw / 2, h - 6, 'center'); }); g.globalAlpha = 1;
      label(g, C, 'low → high', 12, 11); } },

  /* ----- Notes ----- */
  { id: 'steps', group: 'notes', title: 'Half step, whole step',
    hear: 'A half step is the smallest move on a piano: one key to its neighbour. A whole step is two of them.',
    parts: ['half step', 'whole step'],
    play(c, out, t){ const s = seq([1.5, 1.5], .2); [[C4, C4 + 1], [C4, C4 + 2]].forEach((p, i) => { note(c, out, p[0], t + s[i][0], .6); note(c, out, p[1], t + s[i][0] + .65, .7); }); return s; },
    draw(g, w, h, C, part){ const kw = Math.min(w - 20, 260); keyboard(g, C, (w - kw) / 2, 8, kw, h - 30, 60, 65, { 61: ['½', 0], 62: ['1', 1], 60: ['C', -1] }, part);
      label(g, C, 'C → D♭ is a half step · C → D is a whole step', w / 2, h - 6, 'center'); } },

  { id: 'scale', group: 'notes', title: 'A major scale',
    hear: 'Seven notes climbing from home to home, an octave up. The pattern is whole, whole, half, whole, whole, whole, half.',
    parts: SOLFA,
    play(c, out, t){ const s = seq(MAJOR.map((_, i) => i === 7 ? .9 : .38)); MAJOR.forEach((d, i) => note(c, out, C4 + d, t + s[i][0], i === 7 ? .9 : .4)); return s; },
    draw(g, w, h, C, part){ const sw = (w - 20) / 8, top = 12, bot = h - 20;
      MAJOR.forEach((d, i) => { const y = bot - (d / 12) * (bot - top - 12) - 12; lit(g, part, i); g.fillStyle = C.p; g.beginPath(); g.roundRect(10 + i * sw + 2, y, sw - 4, 12, 3); g.fill(); g.globalAlpha = 1;
        label(g, C, SOLFA[i], 10 + (i + .5) * sw, h - 6, 'center');
        if(i){ const half = d - MAJOR[i - 1] === 1; label(g, C, half ? '½' : '1', 10 + i * sw, y - 3, 'center'); } }); } },

  { id: 'chords', group: 'notes', title: 'Major and minor',
    hear: 'Three notes at once make a chord. Lower the middle one by a half step and bright turns to dark.',
    parts: ['C major', 'C minor'],
    play(c, out, t){ const s = seq([2.3, 2.3], .2); [[60, 64, 67], [60, 63, 67]].forEach((ms, i) => { ms.forEach((m, k) => note(c, out, m, t + s[i][0] + k * .3, .32)); chord(c, out, ms, t + s[i][0] + 1, 1.2); }); return s; },
    draw(g, w, h, C, part){ const kw = (w - 30) / 2;
      [[{ 60: ['C', 0], 64: ['E', 0], 67: ['G', 0] }, 'major'], [{ 60: ['C', 1], 63: ['E♭', 1], 67: ['G', 1] }, 'minor']].forEach(([m, text], i) => { keyboard(g, C, 10 + i * (kw + 10), 6, kw, h - 28, 60, 67, m, part); label(g, C, text, 10 + i * (kw + 10) + kw / 2, h - 6, 'center'); }); } },

  { id: 'fifth', group: 'notes', title: 'A fifth',
    hear: 'The top note vibrates three times for every two of the bottom one. Simple ratios like 3 to 2 sound settled, which is why fifths are everywhere.',
    parts: ['C', 'G', 'together'],
    play(c, out, t){ const s = seq([.9, .9, 1.8], .1); note(c, out, 60, t + s[0][0], .9); note(c, out, 67, t + s[1][0], .9); chord(c, out, [60, 67], t + s[2][0], 1.8, .17); return s; },
    draw(g, w, h, C, part){ const hh = (h - 18) / 2;
      g.globalAlpha = part < 0 || part !== 1 ? 1 : .28; wave(g, C.p, 10, 16, w - 20, hh - 18, sine, 2, 2.5); label(g, C, 'C: 2 cycles', 12, 12);
      g.globalAlpha = part < 0 || part !== 0 ? 1 : .28; wave(g, C.a, 10, 16 + hh, w - 20, hh - 18, sine, 3, 2.5); label(g, C, 'G: 3 cycles', 12, hh + 12); g.globalAlpha = 1;
      label(g, C, 'they start and finish together', w / 2, h - 4, 'center'); } },

  { id: 'drone', group: 'notes', title: 'A drone',
    hear: 'One note held underneath while a melody moves above it. The held note is home, so you feel how far each melody note has travelled.',
    parts: ['the drone alone', 'a melody over it'],
    play(c, out, t){ const mel = [64, 62, 60, 62, 64, 67, 64, 60], s = [[0, 1.2], [1.2, 1.2 + mel.length * .45 + .5]];
      tone(c, out, hz(48), t, s[1][1], .12, waveOf(c, [...levelsOf(TONES.find(x => x[0] === 'reed')[2])])); tone(c, out, hz(55), t, s[1][1], .04);
      mel.forEach((m, i) => note(c, out, m, t + 1.2 + i * .45, i === mel.length - 1 ? .9 : .45, .17)); return s; },
    draw(g, w, h, C, part){ const mel = [4, 2, 0, 2, 4, 7, 4, 0], x0 = 10 + (w - 20) * .22, sw = (w - 20 - (x0 - 10)) / mel.length;
      lit(g, part, 0); if(part === 1) g.globalAlpha = 1; g.fillStyle = C.p; g.beginPath(); g.roundRect(10, h - 34, w - 20, 10, 5); g.fill(); g.globalAlpha = 1;
      mel.forEach((d, i) => { lit(g, part, 1); g.fillStyle = C.a; g.beginPath(); g.roundRect(x0 + i * sw + 2, h - 56 - d * 6, sw - 4, 8, 4); g.fill(); }); g.globalAlpha = 1;
      label(g, C, 'drone', 10, h - 8); label(g, C, 'melody', w - 10, 12, 'right'); } },

  { id: 'progression', group: 'notes', title: 'A chord progression',
    hear: 'Chords in a row, leaving home and coming back. This one is BackTrack’s “Miles”: C, A minor, F, C.',
    parts: ['C', 'Am', 'F', 'C'],
    play(c, out, t){ const s = seq([1.3, 1.3, 1.3, 1.8]), CH = [[48, 60, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [48, 60, 64, 67]];
      CH.forEach((ms, i) => { const d = s[i][1] - s[i][0]; note(c, out, ms[0], t + s[i][0], d, .2); chord(c, out, ms.slice(1), t + s[i][0], d, .1); }); return s; },
    draw(g, w, h, C, part){ const bw = (w - 20 - 18) / 4;
      [['C', 'I', 'home'], ['Am', 'vi', 'away'], ['F', 'IV', 'away'], ['C', 'I', 'home']].forEach(([n, r, word], i) => { const x = 10 + i * (bw + 6);
        lit(g, part, i); g.fillStyle = i % 3 ? C.bg : C.soft; g.strokeStyle = C.p; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, 10, bw, h - 34, 8); g.fill(); g.stroke();
        g.fillStyle = C.t; g.font = '600 20px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(n, x + bw / 2, (h - 14) / 2 + 2);
        label(g, C, r, x + bw / 2, (h - 14) / 2 + 20, 'center'); g.globalAlpha = 1; label(g, C, word, x + bw / 2, h - 7, 'center'); }); } },

  { id: 'pure', group: 'notes', title: 'Pure and even tuning',
    hear: 'The same two notes, tuned two ways. First by a simple ratio, 5 to 4: smooth. Then as a piano tunes them, a touch wide: listen for the fast shimmer.',
    parts: ['pure (5 : 4)', 'piano (even)'],
    play(c, out, t){ const s = seq([2.2, 2.2], .25), f = hz(60), W = waveOf(c, [1, .6, .4, .35, .3, .15]);
      [5 / 4, 2 ** (4 / 12)].forEach((r, i) => { tone(c, out, f, t + s[i][0], 2.2, .13, W); tone(c, out, f * r, t + s[i][0], 2.2, .13, W); }); return s; },
    draw(g, w, h, C, part){ const hw = (w - 30) / 2;
      [[0, 'pure: steady'], [1, 'piano: shimmers ~10× a second']].forEach(([wob, text], i) => { const x = 10 + i * (hw + 10), mid = (h - 18) / 2;
        lit(g, part, i); g.fillStyle = C.p; g.beginPath();
        for(let k = 0; k <= 60; k++){ const a = 14 + (wob ? 7 * Math.cos(2 * Math.PI * k / 60 * 6) : 4); k ? g.lineTo(x + k / 60 * hw, mid - a) : g.moveTo(x, mid - a); }
        for(let k = 60; k >= 0; k--){ const a = 14 + (wob ? 7 * Math.cos(2 * Math.PI * k / 60 * 6) : 4); g.lineTo(x + k / 60 * hw, mid + a); }
        g.closePath(); g.fill(); g.globalAlpha = 1; label(g, C, i ? (hw > 190 ? text : 'piano: shimmers') : text, x + hw / 2, h - 6, 'center'); }); } },

  { id: 'a440', group: 'notes', title: 'Where A sits',
    hear: 'Musicians agree on one note to tune everything else from: the A above middle C. Usually 440 Hz, but some orchestras like 442 and some players 432. The gaps are small. Can you hear them?',
    parts: ['A = 432', 'A = 440', 'A = 442'],
    play(c, out, t){ const s = seq([1.1, 1.1, 1.1], .12); [432, 440, 442].forEach((f, i) => tone(c, out, f, t + s[i][0], 1.1, .18, waveOf(c, SOFT))); return s; },
    draw(g, w, h, C, part){ const bw = (w - 40) / 3, mid = h / 2 - 6;
      g.setLineDash([3, 4]); axis(g, C, 10, w - 10, mid); g.setLineDash([]);
      [[432, -32, '32 cents low'], [440, 0, 'the standard'], [442, 8, '8 cents high']].forEach(([f, ct, text], i) => { const x = 10 + i * (bw + 10), y = mid - ct * .8;
        lit(g, part, i); g.fillStyle = C.p; g.beginPath(); g.roundRect(x, y - 4, bw, 8, 4); g.fill();
        g.fillStyle = C.t; g.font = SANS; g.textAlign = 'center'; g.fillText(String(f), x + bw / 2, y - 9); g.globalAlpha = 1; label(g, C, text, x + bw / 2, h - 6, 'center'); }); } },

  /* ----- Time ----- */
  { id: 'tempo', group: 'time', title: 'Beat and tempo',
    hear: 'The beat is the steady pulse you tap your foot to. Tempo is how fast it goes, counted in beats per minute: first 60, then 120.',
    parts: ['60 bpm', '120 bpm'],
    play(c, out, t){ const s = [[0, 3], [3, 6]]; for(let i = 0; i < 3; i++) click(c, out, t + i, 2); for(let i = 0; i < 6; i++) click(c, out, t + 3 + i * .5, 2); return s; },
    draw(g, w, h, C, part){ const hh = (h - 8) / 2;
      [[3, '60 bpm: one beat a second'], [6, '120 bpm: two a second']].forEach(([n, text], i) => { lit(g, part, i); dots(g, C, 16, 8 + i * hh + hh * .62, w - 32, Array.from({ length: n }, (_, k) => [(k + .5) / n, 2]), 6); label(g, C, text, 10, 8 + i * hh + 10); }); g.globalAlpha = 1; } },

  { id: 'meter', group: 'time', title: 'Bars and meter',
    hear: 'Beats come in groups called bars, each starting with a stronger beat. Groups of four feel like a march or most pop songs; groups of three feel like a waltz.',
    parts: ['in four', 'in three'],
    play(c, out, t){ const b = .46, s = [[0, 8 * b], [8 * b + .3, 8 * b + .3 + 6 * b]]; for(let i = 0; i < 8; i++) click(c, out, t + i * b, i % 4 ? 2 : 3); for(let i = 0; i < 6; i++) click(c, out, t + s[1][0] + i * b, i % 3 ? 2 : 3); return s; },
    draw(g, w, h, C, part){ const hh = (h - 8) / 2;
      [[4, '1 2 3 4 · 1 2 3 4'], [3, '1 2 3 · 1 2 3']].forEach(([n, text], i) => { const cells = []; for(let b = 0; b < 2; b++) for(let k = 0; k < n; k++) cells.push([(b * (n + .6) + k + .5) / (2 * n + .6), k ? 2 : 3]);
        lit(g, part, i); dots(g, C, 16, 8 + i * hh + hh * .62, w - 32, cells, 6); label(g, C, text, 10, 8 + i * hh + 10); }); g.globalAlpha = 1; } },

  { id: 'subdivision', group: 'time', title: 'Subdivision',
    hear: 'The beat stays put while the space between beats is cut into 2, 3 or 4 equal parts.',
    parts: ['beats', 'eighths', 'triplets', 'sixteenths'],
    play(c, out, t){ const b = .8, s = seq([2 * b, 2 * b, 2 * b, 2 * b]); [1, 2, 3, 4].forEach((n, i) => { for(let k = 0; k < 2 * n; k++) click(c, out, t + s[i][0] + k * b / n, k % n ? 1 : 2); }); return s; },
    draw(g, w, h, C, part){ const rh = (h - 10) / 4;
      [1, 2, 3, 4].forEach((n, i) => { const cells = []; for(let k = 0; k < 4 * n; k++) cells.push([.19 + k / n / 4 * .8, k % n ? 1 : 2]);
        lit(g, part, i); dots(g, C, 10, 5 + (i + .5) * rh, w - 20, cells, Math.min(5.5, rh * .3)); label(g, C, ['beats', '÷ 2', '÷ 3', '÷ 4'][i], 10, 5 + (i + .5) * rh + 4); }); g.globalAlpha = 1; } },

  { id: 'backbeat', group: 'time', title: 'The backbeat',
    hear: 'Bass drum on beats 1 and 3, snare on 2 and 4, with the hi-hat ticking between. The snare’s 2 and 4 is the backbeat: where people clap.',
    parts: ['two bars'],
    play(c, out, t){ const e = .3; for(let i = 0; i < 16; i++){ const at = t + i * e; hat(c, out, at, i % 2 ? .07 : .12); if(i % 4 === 0) kick(c, out, at); if(i % 4 === 2) snare(c, out, at); } return seq([16 * e]); },
    draw(g, w, h, C){ const x0 = 78, cw = (w - x0 - 10) / 8, rh = (h - 26) / 3;
      [['hi-hat', i => 1, C.m], ['snare', i => i % 4 === 2, C.a], ['bass drum', i => i % 4 === 0, C.p]].forEach(([name, onAt, col], r) => { const y = 6 + r * rh;
        label(g, C, name, 8, y + rh / 2 + 4);
        for(let i = 0; i < 8; i++){ g.strokeStyle = C.b; g.lineWidth = 1; g.beginPath(); g.roundRect(x0 + i * cw + 2, y + 2, cw - 4, rh - 4, 4); g.stroke(); if(onAt(i)){ g.fillStyle = col; g.fill(); } } });
      ['1', '+', '2', '+', '3', '+', '4', '+'].forEach((s, i) => label(g, C, s, x0 + (i + .5) * cw, h - 5, 'center', i % 2 === 0)); } },

  { id: 'swing', group: 'time', title: 'Straight and swung',
    hear: 'The same eight notes in a bar. Straight, they are evenly spaced. Swung, each pair goes long–short, and the music starts to lilt.',
    parts: ['straight', 'swung'],
    play(c, out, t){ const b = .52, s = [[0, 4 * b], [4 * b + .3, 8 * b + .3]];
      [.5, 2 / 3].forEach((sw, i) => { for(let k = 0; k < 4; k++){ const at = t + s[i][0] + k * b; hat(c, out, at, .16); hat(c, out, at + b * sw, .1); if(k % 2 === 0) kick(c, out, at); } }); return s; },
    draw(g, w, h, C, part){ const hh = (h - 8) / 2;
      [[.5, 'straight: even'], [2 / 3, 'swung: long, short']].forEach(([sw, text], i) => { const cells = []; for(let k = 0; k < 4; k++){ cells.push([(k + .08) / 4, 2], [(k + .08 + sw) / 4, 1]); }
        lit(g, part, i); dots(g, C, 16, 8 + i * hh + hh * .62, w - 32, cells, 6); label(g, C, text, 10, 8 + i * hh + 10); }); g.globalAlpha = 1; } },

  { id: 'seven', group: 'time', title: 'Seven',
    hear: 'Not every bar is even. Seven quick pulses grouped 2 + 2 + 3 give a lopsided step: short, short, long. Much Balkan dance music moves this way.',
    parts: ['2 + 2 + 3, twice'],
    play(c, out, t){ const e = .24, st = [0, 2, 4]; for(let b = 0; b < 2; b++) for(let i = 0; i < 7; i++) click(c, out, t + (b * 7 + i) * e, i === 0 ? 3 : st.includes(i) ? 2 : 1); return seq([14 * e]); },
    draw(g, w, h, C){ const cw = (w - 20 - 16) / 7; let x = 10;
      [2, 2, 3].forEach((n, gi) => { g.strokeStyle = C.b; g.lineWidth = 1; g.beginPath(); g.roundRect(x, 14, n * cw, h - 44, 10); g.stroke();
        for(let k = 0; k < n; k++){ g.fillStyle = k ? C.p : C.a; g.beginPath(); g.arc(x + (k + .5) * cw, 14 + (h - 44) / 2, k ? 5 : 9, 0, 2 * Math.PI); g.fill(); }
        label(g, C, ['short', 'short', 'long'][gi], x + n * cw / 2, h - 12, 'center'); x += n * cw + 8; }); } },

  /* ----- Voice and space ----- */
  { id: 'vowels', group: 'voice', title: 'Vowels',
    hear: 'One buzzing note, like the vocal cords. Only the shape of the “mouth” changes, and the buzz becomes ah, ee, oo. Each vowel boosts its own bands of pitch, called formants.',
    parts: V3.map(v => v[1]),
    play(c, out, t){ const s = seq([1.1, 1.1, 1.1], .12), saw = waveOf(c, Array.from({ length: 40 }, (_, k) => 1 / (k + 1)));
      V3.forEach((v, i) => { const mix = c.createGain(); mix.gain.value = 1; mix.connect(out);
        [[v[4], 1, 7], [v[5], .55, 11], [v[6], .25, 14]].forEach(([f, gn, q]) => { const bp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = gn * 3.4; bp.connect(g).connect(mix);
          const o = tone(c, bp, 130, t + s[i][0], 1.1, .3, saw); o.detune.setValueAtTime(-25, t + s[i][0]); o.detune.linearRampToValueAtTime(0, t + s[i][0] + .15); }); });
      return s; },
    draw(g, w, h, C, part){ const x0 = 34, y0 = 8, cw = w - x0 - 12, ch = h - y0 - 24, lg = Math.log;
      const X = f2 => x0 + cw * lg(2700 / f2) / lg(2700 / 790), Y = f1 => y0 + ch * lg(f1 / 270) / lg(940 / 270);
      g.strokeStyle = C.b; g.lineWidth = 1; g.beginPath(); g.roundRect(x0, y0, cw, ch, 8); g.stroke();
      for(const v of VOWELS){ if(V3.includes(v)) continue; g.fillStyle = C.m; g.globalAlpha = .5; g.font = MONO; g.textAlign = 'center'; g.fillText(v[1], X(v[5]), Y(v[4]) + 4); g.globalAlpha = 1; }
      V3.forEach((v, i) => { lit(g, part, i); g.fillStyle = C.p; g.beginPath(); g.arc(X(v[5]), Y(v[4]), 13, 0, 2 * Math.PI); g.fill(); g.fillStyle = C.on; g.font = SANS; g.textAlign = 'center'; g.fillText(v[1], X(v[5]), Y(v[4]) + 4); }); g.globalAlpha = 1;
      label(g, C, 'tongue forward ← → back', x0 + cw / 2, h - 6, 'center');
      g.save(); g.translate(12, y0 + ch / 2); g.rotate(-Math.PI / 2); label(g, C, 'open ← → closed', 0, 4, 'center'); g.restore(); } },

  { id: 'space', group: 'voice', title: 'Echo and reverb',
    hear: 'One snare hit, three ways: dry, with an echo (copies you can count), and in a hall (so many reflections they blur into a tail).',
    parts: ['dry', 'echo', 'in a hall'],
    play(c, out, t){ const s = seq([.9, 1.7, 2.6], .1);
      snare(c, out, t + s[0][0]);
      const d = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); d.delayTime.value = .26; fb.gain.value = .5; wet.gain.value = .6; d.connect(fb).connect(d); d.connect(wet).connect(out);
      const send = c.createGain(); send.connect(out); send.connect(d); snare(c, send, t + s[1][0]);
      const cv = c.createConvolver(), rg = c.createGain(), send2 = c.createGain(); cv.buffer = roomBuffer(c, 'hall'); rg.gain.value = .5; send2.connect(out); send2.connect(cv).connect(rg).connect(out); snare(c, send2, t + s[2][0]);
      return s; },
    draw(g, w, h, C, part){ const cw = (w - 40) / 3, bot = h - 22, top = 10;
      axis(g, C, 10, w - 10, bot);
      const spike = (x, a) => { g.strokeStyle = C.p; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, bot); g.lineTo(x, bot - a * (bot - top)); g.stroke(); g.lineCap = 'butt'; };
      lit(g, part, 0); spike(10 + 8, 1);
      lit(g, part, 1); [1, .5, .25, .125, .06].forEach((a, k) => spike(10 + cw + 10 + 8 + k * cw / 5.5, a));
      lit(g, part, 2); const x = 10 + 2 * (cw + 10) + 8; spike(x, 1); g.fillStyle = C.p; g.globalAlpha *= .45; g.beginPath(); g.moveTo(x + 3, bot);
      for(let k = 0; k <= 30; k++) g.lineTo(x + 3 + k / 30 * (cw - 14), bot - .6 * Math.exp(-k / 9) * (bot - top)); g.lineTo(x + cw - 11, bot); g.closePath(); g.fill(); g.globalAlpha = 1;
      ['dry', 'echo', 'hall'].forEach((s, i) => label(g, C, s, 10 + i * (cw + 10) + cw / 2, h - 6, 'center')); } },
];
export const exampleOf = id => EXAMPLES.find(e => e.id === id) || null;
// an example's length in seconds (its last part's end plus a tail for what rings on)
export const TAIL = { space: .4, chords: .5, progression: .6, drone: .5 };
export const lengthOf = (ex, spans) => spans.at(-1)[1] + (TAIL[ex.id] ?? .25);

/* ---------- the glossary ---------- */
// [word, kind, what it means, the example to hear (or ''), where it shows up in BackTrack (or '')]
export const KINDS = [['sound', 'Sound'], ['notes', 'Notes'], ['time', 'Time'], ['voice', 'Voice and space'], ['app', 'In BackTrack']];
export const GLOSSARY = [
  ['Amplitude', 'sound', 'The size of a wave: how hard the air is pushed. A bigger wave sounds louder.', 'loud', ''],
  ['Backbeat', 'time', 'Beats 2 and 4 of a four-beat bar, usually on the snare drum. It is where an audience claps along.', 'backbeat', 'Setup ▸ Click ▸ Pattern ▸ Backbeat'],
  ['Bar', 'time', 'A small group of beats, most often four, that repeats through a piece. Also called a measure.', 'meter', 'The beats view shows one bar at a time'],
  ['Beat', 'time', 'The steady pulse of the music: what you tap your foot to.', 'tempo', ''],
  ['Beating', 'sound', 'The slow swell you hear when two notes are almost, but not quite, the same pitch. The closer they get, the slower the swell; in tune, it stops.', 'beating', 'Sing’s orb ripples at this rate'],
  ['BPM', 'time', 'Beats per minute, the usual measure of tempo. 60 bpm is one beat a second; a resting heart is about there.', 'tempo', 'The number beside the tempo controls'],
  ['Cent', 'notes', 'A hundredth of a half step: the unit for small differences in pitch. Most listeners start to notice a note that is 10 to 20 cents off.', 'a440', 'Sing shows how many cents you are from the note'],
  ['Chord', 'notes', 'Three or more notes sounded together.', 'chords', 'Setup ▸ Drone ▸ Chords'],
  ['Chord progression', 'notes', 'A series of chords, one after another. Most songs are built on one that repeats.', 'progression', 'Setup ▸ Drone ▸ Moves'],
  ['Click', 'time', 'A metronome’s tick: a short sound on every beat to keep time by.', 'tempo', 'Setup ▸ Click'],
  ['Compression', 'voice', 'Turning the loud moments down automatically, so quiet and loud sit closer together. It makes drums sound thicker and steadier.', '', 'Setup ▸ Groove ▸ Effects'],
  ['Count-in', 'time', 'A bar of clicks before the music starts, so everyone comes in together: “one, two, three, four”.', '', 'Setup ▸ Practice'],
  ['Decibel (dB)', 'sound', 'The unit for loudness. It works by ratios, as hearing does: every 10 dB more sounds roughly twice as loud.', 'loud', 'The meters and the output EQ'],
  ['Downbeat', 'time', 'The first beat of a bar, and usually the strongest.', 'meter', ''],
  ['Drone', 'notes', 'A note or chord held underneath the music without stopping. Bagpipes have one; so does a tanpura.', 'drone', 'Setup ▸ Drone: the Wash or the Synth'],
  ['Echo', 'voice', 'A copy of a sound that arrives late enough to hear separately. Also called delay.', 'space', 'Setup ▸ Groove ▸ Effects ▸ Delay'],
  ['EQ', 'voice', 'Short for equalizer: volume controls for separate ranges of pitch, such as bass and treble.', '', 'Setup ▸ Groove ▸ Effects ▸ Output EQ'],
  ['Equal temperament', 'notes', 'The way pianos are tuned: the octave is cut into twelve equal half steps, so every key works equally well and none is perfectly pure.', 'pure', 'The Synth’s “Even” setting'],
  ['Fifth', 'notes', 'The distance from the first note of a scale to the fifth, as from C up to G. After the octave it is the most settled-sounding pair of notes.', 'fifth', ''],
  ['Flat (♭)', 'notes', 'Lowered by a half step. B♭ is the black key just below B. Singing “flat” means a little under the note.', 'steps', ''],
  ['Formant', 'voice', 'A band of pitch that the shape of the mouth and throat makes stronger. The lowest two decide which vowel you hear.', 'vowels', 'The Formant lab, and the Vowel on the drone'],
  ['Frequency', 'sound', 'How many times a second something vibrates. Faster vibration is heard as higher pitch.', 'pitch', ''],
  ['Fundamental', 'sound', 'The lowest and usually strongest layer of a note: the one that gives the note its name. For a voice it is often written f0.', 'harmonics', ''],
  ['Groove', 'time', 'The feel of a rhythm as it repeats: what makes you want to move. In BackTrack it is also the mode that plays drums, a click and a drone.', 'backbeat', 'The Groove mode'],
  ['Half step', 'notes', 'The smallest distance between notes on a piano: one key to the very next, black or white. Also called a semitone.', 'steps', 'The ‹ key › buttons move by half steps'],
  ['Harmonic', 'sound', 'One of the faster layers inside a note, vibrating at 2, 3, 4… times the speed of the fundamental.', 'harmonics', 'The Synth’s bars are harmonics'],
  ['Harmonic series', 'sound', 'The whole ladder of harmonics above a note. Nearly every instrument and voice makes one; the mix is what gives each its own colour.', 'harmonics', 'How sound moves, picture 2'],
  ['Hertz (Hz)', 'sound', 'Vibrations per second. The lowest note on a piano is about 27 Hz, the highest about 4,200 Hz. Young ears hear from about 20 to 20,000.', 'pitch', ''],
  ['Interval', 'notes', 'The distance between two notes, named by counting scale steps: a third, a fifth, an octave.', 'fifth', ''],
  ['Key', 'notes', 'The home note a piece is built round, and the scale that goes with it. “In the key of C” means C feels like home.', 'scale', 'The ‹ key › buttons, and Setup ▸ Drone ▸ Key'],
  ['Loop', 'time', 'A stretch of music that repeats seamlessly, end to start.', '', 'The drum loops are 16 bars long'],
  ['Major and minor', 'notes', 'The two most common flavours of chord and scale. Major is often heard as bright, minor as dark. One half step in one note makes the difference.', 'chords', ''],
  ['Meter', 'time', 'How beats are grouped into bars: in fours, in threes, in sevens. Written as a time signature such as 4/4 or 3/4.', 'meter', 'Setup ▸ Groove ▸ Meter (with the Click sound)'],
  ['Noise', 'sound', 'Sound with no pitch of its own because it holds every pitch at once: wind, surf, hiss. Its “colour” says how much is low and how much high.', 'noise', 'The Noise mode'],
  ['Note', 'notes', 'A single musical sound with a steady pitch, named with a letter from A to G.', 'steps', ''],
  ['Octave', 'notes', 'The distance between a note and the next one with the same name, higher or lower. The higher one vibrates exactly twice as fast.', 'octave', ''],
  ['Odd meter', 'time', 'A bar whose beats are not all the same length, such as seven quick pulses felt as short, short, long.', 'seven', 'Setup ▸ Groove ▸ Meter, with the Click sound'],
  ['Overtone', 'sound', 'Any layer of a note above the fundamental. For most musical sounds, the overtones are the harmonics.', 'harmonics', ''],
  ['Phase', 'sound', 'Where a wave is in its cycle at a given instant. Two waves in step add up; out of step, they cancel.', 'beating', 'How sound moves, picture 4'],
  ['Pitch', 'sound', 'How high or low a sound seems. It follows frequency: faster vibration, higher pitch.', 'pitch', ''],
  ['Pure tone', 'sound', 'A sound with only one layer and no harmonics. Its wave is the smooth curve called a sine. A tuning fork comes close.', 'tone', 'The Synth’s “Pure” tone'],
  ['Pure tuning', 'notes', 'Tuning notes to each other by simple ratios such as 3 to 2 and 5 to 4, so chords ring without beating. Also called just intonation.', 'pure', 'The Synth’s “Pure” setting'],
  ['Reverb', 'voice', 'The wash of reflections a room adds to a sound. A bathroom has a little; a cathedral has a lot.', 'space', 'Setup ▸ Groove ▸ Effects ▸ Reverb'],
  ['Roman numerals', 'notes', 'A way to name chords by their place in the key, so a progression can be played in any key. I is the home chord, IV starts on the fourth note of the scale, V on the fifth. Small letters (vi) mean minor.', 'progression', 'The Chords pictures name each chord this way'],
  ['Root', 'notes', 'The note a chord or key is named after and built up from. Also called the tonic when it is the home note of the key.', 'chords', 'The tuning-fork button plays it'],
  ['Scale', 'notes', 'A set of notes in order of pitch that a melody is drawn from. The major scale is do, re, mi, fa, sol, la, ti, do.', 'scale', ''],
  ['Sharp (♯)', 'notes', 'Raised by a half step. C♯ is the black key just above C. Singing “sharp” means a little over the note.', 'steps', ''],
  ['Solfège', 'notes', 'Singing names for the notes of a scale: do, re, mi, fa, sol, la, ti. They name a note’s place in the key instead of its letter.', 'scale', 'A ladder’s notes are named this way'],
  ['Sound wave', 'sound', 'A ripple of pressure travelling through the air. Something vibrates, pushes the air next to it, and the push spreads outward to your ear.', 'tone', ''],
  ['Spectrum', 'sound', 'A picture of a sound sorted by pitch: how much low, how much middle, how much high.', 'noise', 'The spectrogram view, and the output EQ’s picture'],
  ['Subdivision', 'time', 'Cutting each beat into equal smaller parts: two eighths, three triplets or four sixteenths.', 'subdivision', 'Setup ▸ Click ▸ Pattern'],
  ['Swing', 'time', 'Playing pairs of notes long–short instead of evenly. It is the lilt of jazz and of a shuffle.', 'swing', 'The Shuffle feel, and some drum machine beats'],
  ['Tape', 'voice', 'The gentle flaws of an old tape machine, added on purpose: hiss, slow drifts of pitch (wow), fast ones (flutter) and a soft, warm overload.', '', 'Setup ▸ Groove ▸ Effects ▸ Tape'],
  ['Tempo', 'time', 'The speed of the beat.', 'tempo', 'The − bpm + buttons'],
  ['Timbre', 'sound', 'The colour of a sound: what makes a flute and a violin different on the same note. Said “TAM-ber”.', 'timbre', 'Setup ▸ Drone ▸ Synth ▸ Tone'],
  ['Tuning (A = 440)', 'notes', 'The agreed pitch that everything else is tuned from: the A above middle C, usually at 440 Hz.', 'a440', 'Setup ▸ Drone ▸ Tuning'],
  ['Voicing', 'notes', 'Which copies of a chord’s notes are played, and in what order from low to high. The same chord can be voiced many ways.', '', 'Setup ▸ View ▸ Chords ▸ Keys ▸ Voicing'],
  ['Vowel', 'voice', 'A speech sound made with the mouth open, shaped by the tongue and lips: ah, ee, oo. Singing is mostly vowels.', 'vowels', 'Setup ▸ Drone ▸ Vowel'],
  ['Labs', 'app', 'Experiments that sit beside the app: pages like this one, and sketches that may change or go.', '', 'Setup ▸ Save ▸ Labs'],
  ['Night', 'app', 'A dim red screen for dark rooms and late practice, so the phone doesn’t glare.', '', 'The Night button'],
  ['Setup', 'app', 'The one sheet where every setting lives: the groove, the click, the drone, what the screen shows.', '', 'The Setup button'],
  ['Sing', 'app', 'BackTrack’s listening side. Hum or play a note and a round shape shows how close you are to the drone. Nothing is recorded.', '', 'Setup ▸ Drone ▸ Sing, or the microphone button'],
  ['Synth', 'app', 'One of BackTrack’s two drones: a tone built from harmonics that you can shape, and that can follow a chord progression.', 'harmonics', 'Setup ▸ Drone ▸ Synth'],
  ['View', 'app', 'The picture that fills the screen while the music plays: the beat as dots or a ring, the chord on a staff, a keyboard or a guitar neck.', '', 'Setup ▸ View'],
  ['Wash', 'app', 'One of BackTrack’s two drones: a soft recorded sound holding one note, in any of the twelve keys.', '', 'Setup ▸ Drone'],
  ['Whole step', 'notes', 'Two half steps: from C to D, skipping the black key between. Also called a whole tone.', 'steps', ''],
];
