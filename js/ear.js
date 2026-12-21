// The listening examples on About BackTrack (about.html): each one a few short sounds and a still picture of each.
// EXAMPLES is the list; an option's play(c, out, t) puts its sound on any context (live, or offline in a test) from time t
// and returns { dur, marks }: how long it lasts, and [seconds, [picture parts]] as each part sounds, so the page can
// light it. pic() returns SVG drawn from the same numbers. Nothing here moves by itself: a picture is complete while
// stopped, and playing only lights parts of it (so it reads the same with Reduce Motion). No DOM, no settings.
import { TONES, levelsOf } from './synth.js';
import { roomBuffer } from './fx.js';
import { formants, vowelOf } from './vowel.js';

// ---------- sound ----------
const midi = m => 440 * 2 ** ((m - 69) / 12);
const SOFT = [1, .4, .22, .1, .06, .03];                                  // a plain struck note: a few harmonics, falling
const toneOf = id => [...levelsOf(TONES.find(t => t[0] === id)[2])];
function wave(c, lv){
  const re = new Float32Array(lv.length + 1), im = new Float32Array(lv.length + 1);
  lv.forEach((v, i) => { im[i + 1] = v; });
  return c.createPeriodicWave(re, im);                                    // (scaled to a peak of 1)
}
// one note: a held one (fade out at its end), or a struck one that rings down
function note(c, out, t, f, d, { lv = [1], amp = .3, struck = false, vib = 0 } = {}){
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.value = f;
  if(lv.length > 1) o.setPeriodicWave(wave(c, lv));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + (struck ? .008 : .04));
  if(struck) g.gain.setTargetAtTime(amp * .12, t + .01, d * .35);
  else g.gain.setValueAtTime(amp, t + d - .08);
  if(struck) g.gain.setTargetAtTime(0, t + d - .06, .015); else g.gain.linearRampToValueAtTime(0, t + d);
  if(vib){ const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + .7);
    l.connect(lg).connect(o.detune); l.start(t); l.stop(t + d + .1); }
  o.connect(g).connect(out); o.start(t); o.stop(t + d + .1);
}
const noises = new Map();                                                 // seeded, so an example is the same sound every time
function noise(c, color = 'white'){
  const key = color + c.sampleRate;
  if(noises.has(key)) return noises.get(key);
  const n = 3 * c.sampleRate, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  let s = 12345, y = 0, p0 = 0, p1 = 0, p2 = 0, e = 0;
  for(let i = 0; i < n; i++){
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0; const w = s / 2147483648 - 1;
    if(color === 'pink'){ p0 = .99765 * p0 + w * .0990460; p1 = .96300 * p1 + w * .2965164; p2 = .57000 * p2 + w * 1.0526913; y = p0 + p1 + p2 + w * .1848; }   // Paul Kellet's economy filter
    else if(color === 'brown') y = .996 * y + w;
    else y = w;
    d[i] = y; e += y * y;
  }
  const k = .12 / Math.sqrt(e / n); for(let i = 0; i < n; i++) d[i] *= k;  // the same RMS for every color
  noises.set(key, b); return b;
}
function hiss(c, out, t, d, { type = 'highpass', f = 7000, q = .7, amp = .5, ring = d / 4, color = 'white' } = {}){
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noise(c, color); s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(amp, t); g.gain.setTargetAtTime(0, t + .002, ring);
  s.connect(fl).connect(g).connect(out); s.start(t, (t * 7.3) % 2); s.stop(t + d);
}
const DRUM = {
  kick(c, out, t, a = 1){ const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(58, t + .09);
    g.gain.setValueAtTime(.62 * a, t); g.gain.setTargetAtTime(0, t + .02, .07); o.connect(g).connect(out); o.start(t); o.stop(t + .5);
    hiss(c, out, t, .03, { type:'bandpass', f:2200, amp:.8 * a, ring:.005 }); },   // the beater: what a phone's speaker can play of it
  snare(c, out, t, a = 1){ hiss(c, out, t, .3, { type:'highpass', f:1400, amp:1.5 * a, ring:.05 }); note(c, out, t, 196, .12, { amp:.22 * a, struck:true }); },
  hat(c, out, t, a = 1){ hiss(c, out, t, .12, { f:7500, amp:1.1 * a, ring:.018 }); },
  clap(c, out, t, a = 1){ for(const [dt, k] of [[0, .6], [.011, .6], [.023, 1]]) hiss(c, out, t + dt, .3, { type:'bandpass', f:1500, q:1.1, amp:6 * a * k, ring:dt > .02 ? .045 : .004 }); },
  click(c, out, t, a = 1){ note(c, out, t, a >= 1 ? 1600 : 1100, .06, { amp:.55 * Math.min(1, a), struck:true }); },
  low(c, out, t, a = 1){ note(c, out, t, 392, .16, { lv:SOFT, amp:.34 * a, struck:true }); },
  high(c, out, t, a = 1){ note(c, out, t, 784, .16, { lv:SOFT, amp:.3 * a, struck:true }); },
};
// rows of hits on one bar, played `times` round: row = { drum, name, hits: [[place 0–1, level 1 quiet · 2 plain · 3 strong]] }
const AMP = [0, .3, .7, 1];
function bars(rows, sec, times){
  return (c, out, t) => {
    const marks = [];
    for(let b = 0; b < times; b++) rows.forEach((r, ri) => r.hits.forEach(([x, l], i) => {
      DRUM[r.drum](c, out, t + (b + x) * sec, AMP[l]); marks.push([(b + x) * sec, [`${ri}-${i}`]]); }));
    marks.sort((a, b) => a[0] - b[0]);
    const m = [];                                                         // hits at one moment light together
    for(const [s, p] of marks) m.length && Math.abs(m.at(-1)[0] - s) < .004 ? m.at(-1)[1].push(...p) : m.push([s, [...p]]);
    return { dur: sec * times + .25, marks: m };
  };
}
const steps = (str, n = str.length) => [...str].flatMap((ch, i) => ch === '.' ? [] : [[i / n, { g:1, x:2, X:3 }[ch]]]);

// a mouth: how much each frequency gets through, as three resonances in a row (a cascade of F1 F2 F3 and a fixed F4)
const BW = [80, 100, 140, 250];
const mouthAt = (F, f) => [...F, 3600 * F[2] / 2550].reduce((a, r, i) => a * r * r / Math.hypot(r * r - f * f, BW[i] * f), 1);
const VH = 36;
const sung = (F, f0) => { const lv = Array.from({ length:VH }, (_, i) => (i + 1) * f0 < 5200 ? mouthAt(F, (i + 1) * f0) / (i + 1) : 0), m = Math.max(...lv); return lv.map(x => x / m); };
const buzz = f0 => Array.from({ length:VH }, (_, i) => (i + 1) * f0 < 5200 ? 1 / (i + 1) : 0);
const sing = (F, f0, d = 1.8) => (c, out, t) => { note(c, out, t, f0, d, { lv: F ? sung(F, f0) : buzz(f0), amp:.42, vib: F ? 14 : 0 }); return { dur:d + .1, marks:[] }; };
const whisper = F => (c, out, t) => {
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = noise(c); s.loop = true;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .15); g.gain.setValueAtTime(1, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 1.8);
  F.forEach((f, i) => { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = f / (BW[i] * 1.6); a.gain.value = [4.2, 3, 1.2][i]; s.connect(b).connect(a).connect(g); });
  g.connect(out); s.start(t); s.stop(t + 1.9); return { dur:1.9, marks:[] };
};

// ---------- pictures: 320 × 112, in the page's own colours (classes); parts that light carry data-i ----------
const W = 320, HT = 112, r1 = x => Math.round(x * 10) / 10;
const svg = (label, body, h = HT) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">${body}</svg>`;
const txt = (x, y, s, cls = '', at = 'middle') => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${at}" class="${cls}">${s}</text>`;
function curve(fn, { x0 = 0, x1 = W, n = 320, cls = 'ln' } = {}){
  let d = ''; for(let i = 0; i <= n; i++) d += `${i ? 'L' : 'M'}${r1(x0 + (x1 - x0) * i / n)} ${r1(fn(i / n))}`;
  return `<path d="${d}" class="${cls}"/>`;
}
const mid = (y = HT / 2) => `<path d="M0 ${y}H${W}" class="ax"/>`;
const shape = (lv, x) => lv.reduce((a, v, i) => a + v * Math.sin(2 * Math.PI * (i + 1) * x), 0);
const topOf = lv => { let m = 0; for(let i = 0; i < 400; i++) m = Math.max(m, Math.abs(shape(lv, i / 400))); return m; };
const wavePic = (label, f, amp = 1, ms = 10) => svg(label, mid(50) + curve(x => 50 - 40 * amp * Math.sin(2 * Math.PI * f * ms / 1000 * x)) + txt(W - 6, HT - 3, `${ms} thousandths of a second`, 'sm', 'end'));
function colourPic(label, lv){                                            // the wave on the left, what it's made of on the right
  const m = topOf(lv), n = 12;
  let b = curve(x => 52 - 38 * shape(lv, x * 2) / m, { x0:6, x1:166 }) + `<path d="M6 52H166" class="ax"/>` + txt(86, 108, 'its wave', 'sm') + txt(252, 108, 'its harmonics', 'sm');
  for(let k = 0; k < n; k++){ const h = 80 * (lv[k] || 0), x = 186 + k * 11; b += `<rect x="${x}" y="${r1(92 - Math.max(1, h))}" width="7" height="${r1(Math.max(1, h))}" rx="1.5" class="${h ? 'bar' : 'no'}"/>`; }
  return svg(label, b);
}
const WHITE = [0, 2, 4, 5, 7, 9, 11], isW = m => WHITE.includes(((m % 12) + 12) % 12);
// a keyboard from lo to hi (white keys), some keys lit: [midi, name written on it, part]
function keysPic(label, lo, hi, lit){
  const ws = []; for(let m = lo; m <= hi; m++) if(isW(m)) ws.push(m);
  const w = (W - 4) / ws.length, at = new Map(lit.map(([m, s, i]) => [m, [s, i]])), X = m => 2 + ws.indexOf(m) * w;
  let a = '', b = '';
  for(const m of ws){ const L = at.get(m); a += `<g${L ? ` data-i="${L[1]}" class="key hit"` : ' class="key"'}><rect x="${r1(X(m) + .75)}" y="4" width="${r1(w - 1.5)}" height="102" rx="4"/>${L ? txt(X(m) + w / 2, 96, L[0]) : ''}</g>`; }
  for(let m = lo; m <= hi; m++) if(!isW(m)){ const L = at.get(m), x = X(m - 1) + w; b += `<g${L ? ` data-i="${L[1]}" class="key blk hit"` : ' class="key blk"'}><rect x="${r1(x - w * .31)}" y="4" width="${r1(w * .62)}" height="62" rx="3"/>${L ? txt(x, 56, L[0], 'sm') : ''}</g>`; }
  return svg(label, a + b);
}
// rhythm rows: a mark at each hit, where it falls in the bar; lines at the beats; words under it
function rowsPic(label, rows, beats, words = null){
  const x0 = rows.some(r => r.name) ? 58 : 14, x1 = W - 14, X = p => x0 + (x1 - x0) * p, rowH = Math.min(30, 84 / rows.length), top = words ? 8 : 14;
  let b = '';
  for(let i = 0; i <= beats; i++) b += `<path d="M${r1(X(i / beats))} ${top - 4}V${r1(top + rowH * rows.length + 2)}" class="${i % beats ? 'ax' : 'ax2'}"/>`;
  rows.forEach((r, ri) => {
    const y = top + rowH * (ri + .5);
    if(r.name) b += txt(6, y + 4, r.name, 'sm', 'start');
    r.hits.forEach(([p, l], i) => { b += `<circle cx="${r1(X(p))}" cy="${r1(y)}" r="${[0, 3.2, 5.5, 8][l]}" data-i="${ri}-${i}" class="${l === 1 ? 'dot soft' : 'dot'}"/>`; });
  });
  if(words) b += words.map(([p, s]) => txt(X(p), HT - 6, s, 'sm')).join('');
  return svg(label, b);
}
function boxesPic(label, list){                                           // chords in order: a name, and what it does
  const n = list.length, w = (W - 6 * (n - 1)) / n;
  return svg(label, list.map(([a, s], i) => `<g data-i="${i}" class="box"><rect x="${r1(i * (w + 6) + .75)}" y="16" width="${r1(w - 1.5)}" height="72" rx="9"/>${txt(i * (w + 6) + w / 2, 54, a, 'big')}${txt(i * (w + 6) + w / 2, 74, s, 'sm')}</g>`).join(''));
}
const LIPS = { ee:[25, 5], eh:[22, 10], ah:[19, 17], oh:[12, 12], oo:[8, 7], y:[8, 5], uh:[10, 7], jp:[17, 5] };
function mouthPic(label, F, f0, lips, whisp = false){                     // the lips, then the voice's harmonics as the mouth lets them through
  const fmax = 4000, x0 = 92, X = f => x0 + (W - x0 - 4) * f / fmax, lo = -42, base = 90;
  const m = F ? Math.max(...Array.from({ length:400 }, (_, i) => mouthAt(F, 50 + i * 10))) : 1;
  const Y = db => base - 78 * Math.max(0, Math.min(1, (db - lo) / -lo));
  let b = '';
  if(F){
    const [w, h] = LIPS[lips];
    b += `<ellipse cx="42" cy="50" rx="${w + 7}" ry="${h + 7}" class="lip"/><ellipse cx="42" cy="50" rx="${w}" ry="${h}" class="gap"/>` + txt(42, 108, 'the mouth', 'sm');
    b += curve(x => Y(20 * Math.log10(mouthAt(F, 40 + x * (fmax - 40)) / m)), { x0:X(40), x1:X(fmax), n:200, cls:'ln dash' });
  } else b += txt(42, 48, 'no mouth,', 'sm') + txt(42, 62, 'just the buzz', 'sm');
  if(whisp){ let d = `M${X(60)} ${base}`; for(let f = 60; f <= fmax; f += 16) d += `L${r1(X(f))} ${r1(Math.min(base, Y(20 * Math.log10(mouthAt(F, f) / m)) + 6 + 5 * Math.sin(f * 12.9898)))}`; b += `<path d="${d}L${X(fmax)} ${base}Z" class="fuzz"/>`; }
  else for(let k = 1; k * f0 < fmax; k++){ const y = Y(20 * Math.log10((F ? mouthAt(F, k * f0) / m : 1) / Math.sqrt(k))); b += `<path d="M${r1(X(k * f0))} ${base}V${r1(Math.min(base - 1, y))}" class="stem"/>`; }
  return svg(label, b + `<path d="M${x0} ${base}H${W}" class="ax2"/>` + txt((x0 + W) / 2, 108, 'low  ·  the sound that comes out  ·  high', 'sm'));
}

// ---------- the examples ----------
const C4 = 60, F = (id, voice = 'bari') => formants(vowelOf(id), voice), D3 = midi(50);
const pair = m => (c, out, t) => { const o = { lv:SOFT, amp:.3, struck:true };
  note(c, out, t, midi(C4), .9, o); note(c, out, t + .8, midi(C4 + m), .9, o); note(c, out, t + 1.7, midi(C4), 1.8, o); note(c, out, t + 1.7, midi(C4 + m), 1.8, o);
  return { dur:3.6, marks:[[0, [0]], [.8, [1]], [1.7, [0, 1]]] }; };
const pairPic = (label, m, a, b) => keysPic(label, 60, 76, [[C4, a, 0], [C4 + m, b, 1]]);
const chord = notes => (c, out, t) => { const o = { lv:SOFT, amp:.21, struck:true };
  notes.forEach((m, i) => note(c, out, t + i * .4, midi(m), .5, { ...o, amp:.3 })); const at = notes.length * .4 + .1; notes.forEach(m => note(c, out, t + at, midi(m), 2.2, o));
  return { dur:at + 2.3, marks:[...notes.map((_, i) => [i * .4, [i]]), [at, notes.map((_, i) => i)]] }; };
const NM = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], nm = m => NM[m % 12];
const chordPic = (label, notes) => keysPic(label, 60, 76, notes.map((m, i) => [m, nm(m), i]));
const scale = notes => (c, out, t) => { const d = .42; notes.forEach((m, i) => note(c, out, t + i * d, midi(m), i === notes.length - 1 ? 1.3 : d + .12, { lv:SOFT, amp:.34, struck:true })); return { dur:notes.length * d + 1, marks:notes.map((_, i) => [i * d, [i]]) }; };
const moves = list => (c, out, t) => { const d = 1.1; list.forEach((ms, i) => ms.forEach((m, k) => note(c, out, t + i * d, midi(m), i === list.length - 1 ? 2.2 : d + .1, { lv:SOFT, amp:k ? .17 : .24, struck:true }))); return { dur:list.length * d + 1.2, marks:list.map((_, i) => [i * d, [i]]) }; };
const beatsAt = bpm => { const n = Math.floor(4 * bpm / 60 + 1e-6); return [{ drum:'click', hits:Array.from({ length:n }, (_, i) => [i * 60 / bpm / 4, 3]) }]; };
const tempo = (bpm, l, cap) => ({ l, cap, play:bars(beatsAt(bpm), 4, 1), pic:() => rowsPic(`Four seconds with ${beatsAt(bpm)[0].hits.length} beats in them`, beatsAt(bpm), 4, [[0, '0'], [.25, '1'], [.5, '2'], [.75, '3'], [1, '4 s']]) });
const bar = (l, cap, rows, sec, times, beats, words, label) => ({ l, cap, play:bars(rows, sec, times), pic:() => rowsPic(label || cap, rows, beats, words) });
const countRow = (str, drum = 'click') => [{ drum, hits:steps(str) }];
const count = str => str.split(' ').map((s, i, a) => [i / a.length, s]);
const over = (a, b) => [{ drum:'high', name:`${a} hits`, hits:Array.from({ length:a }, (_, i) => [i / a, 2]) }, { drum:'low', name:`${b} hits`, hits:Array.from({ length:b }, (_, i) => [i / b, 3]) }];
const swing = s => [{ drum:'hat', name:'Hi-hat', hits:Array.from({ length:8 }, (_, i) => [(Math.floor(i / 2) + (i % 2 ? s : 0)) / 4, i % 2 ? 2 : 3]) }, { drum:'snare', name:'Snare', hits:[[.25, 3], [.75, 3]] }, { drum:'kick', name:'Kick', hits:[[0, 3], [.5, 3]] }];
const KIT = { k:{ drum:'kick', name:'Kick', hits:steps('X.......X.......') }, s:{ drum:'snare', name:'Snare', hits:steps('....X.......X...') }, h:{ drum:'hat', name:'Hi-hat', hits:steps('X.x.X.x.X.x.X.x.') } };
const BUSY = [KIT.h, { ...KIT.s, hits:steps('....X..g.g..X..g') }, { ...KIT.k, hits:steps('X..x....X.x.....') }];
const claps = str => [{ drum:'clap', name:'Claps', hits:steps(str) }, { drum:'kick', name:'Beat', hits:steps('x...x...x...x...') }];
const beat = (d, l, cap) => ({ l, cap, play(c, out, t){ note(c, out, t, 440, 5, { amp:.3 }); note(c, out, t, 440 + d, 5, { amp:.3 }); return { dur:5.1, marks:[] }; },
  pic:() => { const e = x => d > 20 ? .55 + .45 * Math.abs(Math.cos(Math.PI * d * x * 2)) : Math.abs(Math.cos(Math.PI * d * x * 2)); return svg(d ? `Loudness over two seconds: ${2 * d} swells` : 'Loudness over two seconds: steady',
    `<path d="M0 50${Array.from({ length:321 }, (_, i) => `L${i} ${r1(50 - 40 * e(i / 320))}`).join('')}${Array.from({ length:321 }, (_, i) => `L${320 - i} ${r1(50 + 40 * e(1 - i / 320))}`).join('')}Z" class="fill"/>` + txt(W - 6, HT - 3, 'loudness over two seconds', 'sm', 'end')); } });
const colour = (id, slope, l, cap) => ({ l, cap, play(c, out, t){ const s = c.createBufferSource(), g = c.createGain(); s.buffer = noise(c, id); s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .3); g.gain.setValueAtTime(1, t + 3.4); g.gain.linearRampToValueAtTime(0, t + 4); s.connect(g).connect(out); s.start(t); s.stop(t + 4.1); return { dur:4.1, marks:[] }; },
  pic:() => { const y = x => 52 - slope * 5.6 * (x - .5) * 2, s = x => 5 * Math.sin(x * 197) + 4 * Math.sin(x * 431 + 1); return svg(`${l} noise: ${slope ? 'stronger at the low end' : 'even from low to high'}`, `<path d="M0 94${Array.from({ length:161 }, (_, i) => `L${i * 2} ${r1(Math.max(4, Math.min(92, y(i / 160) + s(i / 160))))}`).join('')}L320 94Z" class="fill"/>` + txt(4, 108, 'low', 'sm', 'start') + txt(W - 4, 108, 'high', 'sm', 'end')); } });
const room = (name, l, cap, rt) => ({ l, cap, play(c, out, t){ const cl = c.createGain(); cl.connect(out); if(name){ const v = c.createConvolver(), w = c.createGain(); v.normalize = false; v.buffer = roomBuffer(c, name); w.gain.value = 1.1; cl.connect(v).connect(w).connect(out); } DRUM.clap(c, cl, t); DRUM.clap(c, cl, t + 1.4); return { dur:1.4 + Math.max(.6, rt), marks:[] }; },
  pic:() => svg(`One clap, and how long it takes to die away`, `<path d="M20 94V8L26 94Z" class="solid"/>` + (rt ? `<path d="M24 94${Array.from({ length:141 }, (_, i) => { const s = i / 140 * 2.5; return `L${r1(24 + s * 112)} ${r1(94 - 62 * Math.exp(-3.2 * s / rt) * (.82 + .18 * Math.sin(i * 7.7)))}`; }).join('')}L304 94Z" class="fill"/>` : '') + `<path d="M0 94H320" class="ax2"/>` + [0, 1, 2].map(s => txt(24 + s * 112, 108, s ? s + ' s' : 'clap', 'sm')).join('')) });
const TUNE = { pure:[1, 5 / 4, 3 / 2], even:[1, 2 ** (4 / 12), 2 ** (7 / 12)] };
const tuned = (k, l, cap) => ({ l, cap, play(c, out, t){ TUNE[k].forEach(r => note(c, out, t, midi(48) * r, 5, { lv:toneOf('strings'), amp:.24 })); return { dur:5.1, marks:[] }; },
  pic:() => svg(k === 'pure' ? 'All three notes sit exactly on the simple ratios' : 'The E sits 14 hundredths of a half step above the simple ratio', [['G', 2], ['E', 1], ['C', 0]].map(([n, i], row) => { const y = 24 + row * 28, ct = k === 'pure' ? 0 : [0, 14, -2][i]; return txt(12, y + 4, n, '', 'start') + `<path d="M40 ${y}H308" class="ax"/><path d="M174 ${y - 9}V${y + 9}" class="ax2"/><circle cx="${174 + ct * 5}" cy="${y}" r="7" class="dot"/>`; }).join('') + txt(174, 108, 'lines: the pure ratio', 'sm')) });
const vowel = (id, l, lips, cap, f0 = D3, voice = 'bari') => ({ l, cap, play:sing(F(id, voice), f0), pic:() => mouthPic(`The mouth and the sound for ${l}`, F(id, voice), f0, lips) });
const HARM = ['A', 'A', 'E', 'A', 'C♯', 'E', 'G', 'A'];
const harmPic = label => svg(label, HARM.map((n, i) => `<g data-i="${i}" class="step"><rect x="${8 + i * 39}" y="${83 - i * 9}" width="31" height="${10 + i * 9}" rx="4"/>${txt(23.5 + i * 39, 78 - i * 9, n)}${txt(23.5 + i * 39, 107, '×' + (i + 1), 'sm')}</g>`).join(''));

// [id, section, title, what it is, options [{ l, cap, play, pic }], words (glossary ids), a way on [label, address]]
const E = (id, sec, title, text, opts, words, more = null) => ({ id, sec, title, text, opts, words, more });
export const SECTIONS = [['sound', 'Sound', 'What the air is doing.'], ['notes', 'Notes', 'What happens when sounds meet.'], ['time', 'Time', 'How sounds are spaced.'], ['voice', 'Voice', 'The instrument everybody has.']];
export const EXAMPLES = [
  E('pitch', 'sound', 'High and low', 'Sound is air being squeezed and let go. The faster that happens, the higher the note.', [
    { l:'Low', f:220 }, { l:'Middle', f:440 }, { l:'High', f:880 }].map(({ l, f }) => ({ l, cap:{ 220:'220 squeezes a second. That is the A below middle C.', 440:'440 a second: twice as fast, and it sounds like the same note, higher. Orchestras tune to this A.', 880:'880 a second. Doubled again, one more octave up.' }[f],
      play(c, out, t){ note(c, out, t, f, 1.6, { amp:.4 }); return { dur:1.7, marks:[] }; }, pic:() => wavePic(`${f} waves a second`, f) })), ['pitch', 'hertz', 'octave', 'sine'], ['How sound moves', 'sound.html']),
  E('loud', 'sound', 'Loud and soft', 'The same note, with the air pushed harder. The waves get taller, not faster.', [['Soft', .05], ['Medium', .158], ['Loud', .5]].map(([l, a], i) => ({ l, cap:['A small push. The note is the same A.', 'Ten decibels more, which most people hear as about twice as loud.', 'Another ten decibels. The pitch has not moved.'][i],
      play(c, out, t){ note(c, out, t, 440, 1.6, { amp:a }); return { dur:1.7, marks:[] }; }, pic:() => wavePic(`${l}: a ${['short', 'taller', 'tall'][i]} wave`, 440, a * 2) })), ['amplitude', 'decibel', 'dynamics']),
  E('colour', 'sound', 'Same note, different color', 'A flute and a clarinet can play the same note just as loudly, and you still know which is which. That difference is called timbre (say “TAM-ber”).', [['pure', 'Pure', 'A sine wave: one frequency and nothing else. Hardly anything in nature sounds this plain.'], ['flute', 'Flute-like', 'The main frequency and a little of the next few.'], ['reed', 'Reed-like', 'Mostly the odd harmonics, which sound hollow, as a clarinet does down low.'], ['strings', 'String-like', 'Every harmonic, each quieter than the last: a brighter, richer sound.']].map(([id, l, cap]) => ({ l, cap,
      play(c, out, t){ note(c, out, t, 262, 1.8, { lv:toneOf(id), amp:.36 }); return { dur:1.9, marks:[] }; }, pic:() => colourPic(`${l}: its wave and its harmonics`, toneOf(id)) })), ['timbre', 'harmonics', 'waveform'], ['Timbre lab', 'timbre-lab.html']),
  E('series', 'sound', 'One note is many notes', 'Pluck a string and it moves as a whole, in halves, in thirds, in quarters, all at once. Each part adds its own quieter, higher note, called a harmonic. Your ear blends them into one.', [
    { l:'One at a time', cap:'Eight harmonics of an A, at 1, 2, 3 … 8 times its speed. The 4th, 5th and 6th are a major chord, sitting inside a single note.', play(c, out, t){ for(let k = 1; k <= 8; k++) note(c, out, t + (k - 1) * .5, 220 * k, .55, { amp:.34 }); return { dur:4.2, marks:HARM.map((_, i) => [i * .5, [i]]) }; }, pic:() => harmPic('Eight harmonics as steps') },
    { l:'Stacking up', cap:'Now each one stays. Listen for the moment they stop being separate notes and become one richer note.', play(c, out, t){ for(let k = 1; k <= 8; k++) note(c, out, t + (k - 1) * .5, 220 * k, 6 - (k - 1) * .5, { amp:.24 / k ** .7 }); return { dur:6.1, marks:HARM.map((_, i) => [i * .5, HARM.slice(0, i + 1).map((_, j) => j)]) }; }, pic:() => harmPic('Eight harmonics joining one by one') }], ['harmonics', 'fundamental', 'overtone'], ['Draw your own', 'sound.html#harm']),
  E('beats', 'sound', 'Almost the same note', 'Two notes a hair apart drift in and out of step. In step they add up; out of step they cancel. You hear one note that swells and fades, and that is how people tune by ear.', [beat(0, 'Together', 'Two identical notes: steady.'), beat(1, '1 apart', '440 and 441 waves a second. The difference is 1, so it swells once a second.'), beat(4, '4 apart', '440 and 444: four swells a second. Tuning a guitar means slowing this down until it stops.'), beat(35, '35 apart', 'Too fast to count. The swells blur into a buzz, which we hear as rough.')], ['beating', 'tuning', 'interference'], ['See why', 'sound.html#beat']),
  E('noise', 'sound', 'Sound with no note', 'Rain, wind and breath have no pitch, because every frequency is there at once. What changes is the balance of low and high.', [colour('white', 0, 'White', 'Even from low to high: radio static.'), colour('pink', 3, 'Pink', 'Gently tilted toward the lows, like steady rain.'), colour('brown', 6, 'Brown', 'Tilted further: a distant waterfall, or the inside of a plane. (It is named after Robert Brown, not the color.)')], ['noise', 'spectrum', 'frequency'], ['Noise in BackTrack', './?p=n-pink']),
  E('room', 'sound', 'The room is part of the sound', 'You rarely hear only the thing itself. You hear it bounce off the walls, and your ear works out how big the place is.', [room('', 'No room', 'A clap with no reflections, as if you were standing in an open field.', 0), room('room', 'A room', 'The same clap. The reflections fade in under a second.', .9), room('hall', 'A hall', 'The same clap again, and more than two seconds of tail.', 2.4)], ['reverb', 'echo', 'dry']),
  E('range', 'sound', 'How high can you hear?', 'Try this one with people of different ages: the top of our hearing comes down as we get older. Leave the volume where it is. It’s for fun, not a hearing test, and small speakers may not play the top one.', [[4000, 'About the top note of a piano.'], [8000, 'The hiss in the letter S lives around here.'], [12000, 'Many adults hear this one faintly.'], [15000, 'Often clear to teenagers, and silent to many of their parents.']].map(([f, cap]) => ({ l:f / 1000 + ' kHz', cap, play(c, out, t){ note(c, out, t, f, 1.5, { amp:.14 }); return { dur:1.6, marks:[] }; },
      pic:() => svg(`${f} hertz on the range of human hearing`, `<rect x="10" y="44" width="300" height="16" rx="8" class="no"/>` + [[20, '20'], [200, '200'], [2000, '2,000'], [20000, '20,000 Hz']].map(([h, s]) => { const x = 10 + 300 * Math.log10(h / 20) / 3; return `<path d="M${x} 40V64" class="ax2"/>` + txt(x, 82, s, 'sm', h === 20 ? 'start' : h === 20000 ? 'end' : 'middle'); }).join('') + `<circle cx="${r1(10 + 300 * Math.log10(f / 20) / 3)}" cy="52" r="9" class="dot"/>` + txt(160, 104, 'what a young, healthy ear can hear', 'sm') + txt(Math.min(290, 10 + 300 * Math.log10(f / 20) / 3), 30, f / 1000 + ' kHz', '')) })), ['frequency', 'hertz']),

  E('intervals', 'notes', 'The distance between two notes', 'Two notes, one after the other and then together. The simpler the ratio between their speeds, the more they seem to agree.', [[12, 'Octave', 'C', 'C', 'One is twice as fast as the other (2 to 1). So alike that we give them the same name.'], [7, 'Fifth', 'C', 'G', 'About 3 to 2. Open and steady: the first two notes of “Twinkle, Twinkle” that differ.'], [4, 'Major third', 'C', 'E', 'About 5 to 4. Often heard as bright: “Oh, when the saints” starts with it.'], [3, 'Minor third', 'C', 'E♭', 'About 6 to 5. One key closer, and usually heard as darker.'], [6, 'Tritone', 'C', 'F♯', 'No simple ratio. Restless: it sounds as if it wants to go somewhere.']].map(([m, l, a, b, cap]) => ({ l, cap, play:pair(m), pic:() => pairPic(`${l} on a piano: ${a} and ${b}`, m, a, b) })), ['interval', 'octave', 'fifth', 'third', 'consonance']),
  E('chords', 'notes', 'Three notes make a mood', 'Play every other note of a scale together and you have a chord. Move just the middle one by a single key and the feeling changes.', [[[60, 64, 67], 'Major', 'C E G. Many people call it bright or settled.'], [[60, 63, 67], 'Minor', 'C E♭ G. Only the middle note moved, by one key.'], [[60, 64, 67, 70], 'Seventh', 'C E G B♭. The added note leans forward: the sound of the blues.'], [[60, 63, 66], 'Diminished', 'C E♭ F♯. Squeezed at both ends: a silent-film cliffhanger.']].map(([n, l, cap]) => ({ l, cap, play:chord(n), pic:() => chordPic(`${l} chord on a piano`, n) })), ['chord', 'major', 'minor', 'seventh']),
  E('scales', 'notes', 'A ladder of notes', 'A scale is the set of notes a tune is allowed to use, in order. Different ladders have different steps.', [
    { l:'Major', cap:'Do Re Mi Fa Sol La Ti Do. Most steps skip a key; Mi–Fa and Ti–Do don’t, and that gives it its shape.', n:[60, 62, 64, 65, 67, 69, 71, 72], s:['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti', 'Do'] },
    { l:'Minor', cap:'The same starting note, with three of the steps lowered.', n:[60, 62, 63, 65, 67, 68, 70, 72] },
    { l:'Five notes', cap:'The pentatonic scale. It has no two keys side by side, so its notes rarely clash, and it turns up in folk music all over the world.', n:[60, 62, 64, 67, 69, 72] }].map(({ l, cap, n, s }) => ({ l, cap, play:scale(n), pic:() => keysPic(`${l} scale on a piano`, 60, 72, n.map((m, i) => [m, s ? s[i] : nm(m), i])) })), ['scale', 'solfege', 'pentatonic', 'key'], ['Climb it in BackTrack', './?p=96-C/pldmaj5.1']),
  E('home', 'notes', 'Leaving home and coming back', 'Chords pull on each other. One of them feels like home, and a song is partly the story of leaving it. Ask someone which of these sounds finished.', [
    { l:'There and back', cap:'Home, away, a pull, and home again.', ch:[[48, 60, 64, 67], [53, 60, 65, 69], [55, 59, 62, 67], [48, 60, 64, 67]], b:[['C', 'home'], ['F', 'away'], ['G', 'pull'], ['C', 'home']] },
    { l:'Left hanging', cap:'It stops on the pull. Can you hum the note that would finish it?', ch:[[48, 60, 64, 67], [53, 60, 65, 69], [55, 59, 62, 67]], b:[['C', 'home'], ['F', 'away'], ['G', 'pull …']] },
    { l:'Pop song', cap:'Four chords behind a great many hits. It never quite rests, so it can go round forever.', ch:[[48, 60, 64, 67], [55, 59, 62, 67], [57, 60, 64, 69], [53, 60, 65, 69]], b:[['C', 'home'], ['G', 'pull'], ['Am', 'shadow'], ['F', 'away']] },
    { l:'Minor home', cap:'The same kind of journey, from a darker front door.', ch:[[57, 60, 64, 69], [50, 62, 65, 69], [52, 59, 64, 68], [57, 60, 64, 69]], b:[['Am', 'home'], ['Dm', 'away'], ['E', 'pull'], ['Am', 'home']] }].map(({ l, cap, ch, b }) => ({ l, cap, play:moves(ch), pic:() => boxesPic(`Chords in order: ${b.map(x => x[0]).join(', ')}`, b) })), ['progression', 'tonic', 'dominant', 'cadence'], ['Hear one go round', './?p=96-C/pmi.1/ys/ynmajor']),
  E('tuned', 'notes', 'The piano is slightly out of tune', 'On purpose. Pianos spread the error evenly so that every key works equally well. Voices and strings can lean toward the pure version.', [tuned('pure', 'Pure', 'The three notes are in exact simple ratios, 4 to 5 to 6. The chord stands still.'), tuned('even', 'As on a piano', 'The middle note is a touch high. Listen for a fast shimmer, about five times a second, that the pure one doesn’t have.')], ['tuning', 'equal', 'just', 'cent', 'beating']),

  E('tempo', 'time', 'Fast and slow', 'Tempo is how many beats fit in a minute. Each picture is four seconds long.', [tempo(60, '60', '60 beats a minute: one a second, like a clock.'), tempo(100, '100', '100: an easy walk.'), tempo(140, '140', '140: quick enough to dance hard to.')], ['beat', 'tempo', 'bpm'], ['Tap your own', './?tap']),
  E('meter', 'time', 'Counting in groups', 'We hear a steady beat in groups, with the first one a little stronger. How many are in the group changes how your body wants to move.', [
    bar('In three', 'ONE two three: a waltz.', [{ drum:'hat', hits:steps('.xx') }, { drum:'kick', hits:steps('X..') }], 1.5, 3, 3, count('1 2 3')),
    bar('In four', 'ONE two three four: most of the songs you know.', [{ drum:'hat', hits:steps('.xxx') }, { drum:'kick', hits:steps('X...') }], 2, 3, 4, count('1 2 3 4')),
    bar('In six', 'ONE two three FOUR five six: two big beats, each split in three. Jigs and lullabies.', [{ drum:'hat', hits:steps('.xx.xx') }, { drum:'kick', hits:steps('X..x..') }], 1.8, 3, 2, count('1 2 3 4 5 6')),
    bar('In seven', 'ONE two ONE two ONE two three. Uneven groups, and people have danced to them in the Balkans for centuries.', [{ drum:'hat', hits:steps('.x.x.xx') }, { drum:'kick', hits:steps('X.x.x..') }], 1.75, 4, 1, count('1 2 1 2 1 2 3'))], ['meter', 'bar', 'downbeat', 'accent'], ['Try seven in BackTrack', './?p=c132-C/m7.223']),
  E('divide', 'time', 'Slicing the beat', 'The beat stays put. What changes is how many equal slices you cut it into.', [['Beats', 'X...X...X...X...', '1 2 3 4', 'Just the beat.'], ['In two', 'X.x.X.x.X.x.X.x.', '1 & 2 & 3 & 4 &', 'Eighth notes: “one and two and”.'], ['In three', 'XxxXxxXxxXxx', '1 la li 2 la li 3 la li 4 la li', 'Triplets: three even slices.'], ['In four', 'XxxxXxxxXxxxXxxx', '1 e & a 2 e & a 3 e & a 4 e & a', 'Sixteenth notes: “one e and a”.']].map(([l, s, w, cap]) => bar(l, cap, [{ drum:'hat', hits:steps(s) }, { drum:'kick', hits:steps('X...X...X...X...') }], 3, 2, 4, count(w), `${l}: one bar of four beats`)), ['subdivision', 'eighth', 'triplet', 'sixteenth']),
  E('swing', 'time', 'Swing', 'The same notes in the same order. The only change is that every second one arrives a little late.', [bar('Straight', 'Even slices, like a ticking watch.', swing(.5), 1.9, 3, 4), bar('Swung', 'Long, short, long, short: the lilt in jazz, blues and shuffles.', swing(2 / 3), 1.9, 3, 4)], ['swing', 'groove', 'shuffle']),
  E('kit', 'time', 'Build a drum beat', 'A beat is a conversation between a low sound, a sharp sound and a bright one. Add them one at a time.', [bar('Kick', 'The low drum, played with the foot, on beats 1 and 3.', [KIT.k], 2.5, 2, 4), bar('+ Snare', 'The sharp drum answers on 2 and 4. That answer is the backbeat, and it’s where people clap.', [KIT.s, KIT.k], 2.5, 2, 4), bar('+ Hi-hat', 'The cymbals slice the time in between. This is already a complete rock beat.', [KIT.h, KIT.s, KIT.k], 2.5, 2, 4), bar('Loosen it', 'Shift a few kicks and add some very quiet snare taps, called ghost notes. Now it has a groove.', BUSY, 2.5, 3, 4)], ['kick', 'snare', 'hihat', 'backbeat', 'ghost'], ['Play a funk beat', './?p=c100-C/gfunk']),
  E('synco', 'time', 'Landing between the beats', 'When a sound lands where you don’t expect it, your body fills in the beat that was missed. That tug is syncopation.', [bar('On the beat', 'Every clap lands with the beat. Solid, and a bit square.', claps('X...X...X...X...'), 2.4, 2, 4), bar('Backbeat', 'Only on 2 and 4. Try clapping this one along.', claps('....X.......X...'), 2.4, 2, 4), bar('3 + 3 + 2', 'Three uneven claps over even beats. It is called the tresillo, and it runs through Cuban music, New Orleans and much of today’s pop.', claps('X..X..X.X..X..X.'), 2.4, 2, 4), bar('Son clave', 'Three claps, then two. In Cuban son and salsa, the whole band locks to this pattern.', claps('X..X..X...X.X...'), 2.4, 2, 4)], ['syncopation', 'clave', 'offbeat']),
  E('poly', 'time', 'Two speeds at once', 'Two even patterns that start together and fit the same space. Try tapping one with each hand.', [bar('3 against 2', 'The rhythm it makes fits the words “not dif·fi·cult”.', over(3, 2), 1.6, 4, 1), bar('4 against 3', 'This one fits “pass the gold·en but·ter”.', over(4, 3), 2, 4, 1)], ['polyrhythm']),

  E('vowels', 'voice', 'One note, five vowels', 'Sing one steady note and move through ee, eh, ah, oh, oo. The note never changes. Your mouth is reshaping which harmonics get through.', [vowel('ee', 'ee', 'ee', 'Tongue high and forward, lips wide. One group of harmonics stands out very low, another quite high.'), vowel('eh', 'eh', 'eh', 'The jaw drops a little, and the two peaks move toward each other.'), vowel('ah', 'ah', 'ah', 'Mouth open. The two peaks sit close together in the middle.'), vowel('oh', 'oh', 'oh', 'Lips round and the tongue pulls back. The upper peak drops.'), vowel('oo', 'oo', 'oo', 'A small round opening. Most of the high sound is held back.')], ['vowel', 'formant', 'harmonics'], ['See your own vowels', 'formant-lab.html']),
  E('source', 'voice', 'A buzz and a shape', 'Your voice is two things: a buzz from the vocal folds, and the shape of the throat and mouth it passes through. Change one and leave the other alone.', [
    { l:'Only the buzz', cap:'Roughly what your vocal folds would sound like with no throat or mouth above them.', play:sing(null, D3), pic:() => mouthPic('The buzz: every harmonic, falling evenly', null, D3) },
    { l:'Buzz + ah', cap:'The same buzz through the shape of “ah”. Now it’s somebody.', play:sing(F('ah'), D3), pic:() => mouthPic('The buzz shaped by the mouth', F('ah'), D3, 'ah') },
    { l:'Whispered ah', cap:'The same shape with breath in place of the buzz. No note at all, and it’s still “ah”.', play:whisper(F('ah')), pic:() => mouthPic('Breath shaped by the same mouth', F('ah'), D3, 'ah', true) }], ['source', 'formant', 'vocalfolds']),
  E('sizes', 'voice', 'Big and small voices', 'The same vowel from three sizes of person. The note goes up, and so do the mouth’s own resonances, because a smaller space rings higher.', [vowel('ah', 'A man', 'ah', 'About 120 buzzes a second, through a longer throat.', 123, 'bari'), vowel('ah', 'A woman', 'ah', 'About 210 a second, through a shorter one.', 208, 'alto'), vowel('ah', 'A child', 'ah', 'About 290 a second, and the shortest of the three. The lines spread apart, yet you still hear “ah”.', 294, 'child')], ['formant', 'resonance', 'range']),
  E('langs', 'voice', 'Vowels English doesn’t have', 'Every language picks its own places in the mouth. These are four languages’ versions of “oo”, built from published measurements of real speakers.', [vowel('oo', 'English', 'oo', 'As in “boot”.'), vowel('fr-y', 'French', 'y', 'As in “tu”. Say “ee”, hold your tongue still, and round your lips.'), vowel('sv-uu', 'Swedish', 'y', 'As in “hus”, house. Between French “tu” and English “boot”.'), vowel('ja-u', 'Japanese', 'jp', 'As in “Fuji”. The lips stay almost flat.')], ['vowel', 'ipa', 'formant']),
];
export const exampleOf = id => EXAMPLES.find(e => e.id === id) || null;
// Five to start with, and something to ask the person beside you
export const TOUR = [
  ['series', 'There’s a chord hiding inside one note', 'When do the eight notes turn into one?'],
  ['beats', 'How two notes argue', 'Can you count the swells?'],
  ['home', 'Why a song wants to end', 'Which one sounds finished?'],
  ['kit', 'A drum beat, one piece at a time', 'Where would you clap?'],
  ['vowels', 'What your mouth does to a note', 'Can you sing along and feel it move?'],
];
