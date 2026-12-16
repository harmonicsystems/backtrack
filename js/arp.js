// ---- The arpeggio over the held drone (Setup ▸ Drone ▸ Motion, 2026-12-16, David: "how difficult would it be to add
//      arpeggios or other playback effects to the drone chords?"; he chose a new voice that plays the chord's tones
//      while the drone keeps holding, with its own level). Built like the bass (bass.js): the chord comes from the
//      drone's own progression for each bar (state.js droneAt / progChord), so it follows any key, progression, ladder,
//      walk or tuning, the drone on or off; it is scheduled on the timeline on any context (live, Save as audio), and its
//      notes are shared with the MIDI file. The pattern starts again on every bar line, so each chord begins on its root.
//      A small plucked voice (a triangle and a soft octave through a closing lowpass), so it needs no samples. With the
//      Synth in Pure, its tones are the Synth's own ratios (a 5/4 third, a 7/4 seventh), so it doesn't beat against the
//      drone; otherwise piano keys. No DOM, no settings. ----

// [id, name, note]
export const ARPS = [
  ['up', 'Up', 'Up the chord from its root, starting again on each bar line.'],
  ['dn', 'Down', 'Down the chord from the top, starting again on each bar line.'],
  ['ud', 'Up and down', 'Up the chord and back down, like a harp.'],
  ['alb', 'Alberti', 'Low, high, middle, high: root, 5th, 3rd, 5th, the left hand of a classical sonata.'],
  ['spr', 'Spread', 'Root, 5th, octave, 10th and back: an open chord, as a guitarist picks it.'],
].map(([id, name, note]) => ({ id, name, note }));
export const arpOf = id => ARPS.find(a => a.id === id) || null;
// [id, name, notes per pulse in x/4, in x/8]
export const ARATES = [['8', '8ths', 2, 1], ['3', 'Triplets', 3, 1], ['16', '16ths', 4, 2]];
export const AOCTS = [['1', '1 oct.'], ['2', '2 oct.']];
// The arp a setup plays (S or a copy): { pat, per (notes a pulse, by the meter), oct } or null with it off.
export function arpFor(g, M){
  const A = arpOf(g.arp); if(!A) return null;
  const r = ARATES.find(x => x[0] === g.arate) || ARATES[0];
  return { ...A, rate: r[0], per: M && M.compound ? r[3] : r[2], oct: g.aoct === '2' ? 2 : 1 };
}

// The register: the chord's root between G3 and F♯4 (midi 55–66), above the Wash (B1 … D3) and the bass, where a voice
// or a right hand plays; two octaves reach about C6.
const LO = 55;
export const rootMidi = pc => LO + (((pc - 7) % 12) + 12) % 12;
// The chord's tones in half steps above its root for one pattern: iv = the chord's tones (state.js CHORDS), folded
// into one octave (a 9th sounds as a 2nd), spread over `oct` octaves with the root on top.
function ladder(P, iv, oct){
  const pcs = [...new Set(iv.map(x => x % 12))].sort((a, b) => a - b), fifth = iv[2] != null ? iv[2] : 7, third = iv[1] != null ? iv[1] : 4;
  if(P.id === 'alb') return oct === 2 ? [0, fifth, third, fifth, 12, fifth + 12, third + 12, fifth + 12] : [0, fifth, third, fifth];
  if(P.id === 'spr'){ const up = oct === 2 ? [0, fifth, 12, third + 12, fifth + 12, 24] : [0, fifth, 12, third + 12]; return [...up, ...up.slice(1, -1).reverse()]; }
  const up = []; for(let o = 0; o < oct; o++) for(const x of pcs) up.push(o * 12 + x); up.push(oct * 12);
  if(P.id === 'dn') return up.reverse();
  if(P.id === 'ud') return [...up, ...up.slice(1, -1).reverse()];
  return up;
}
// Pure ratios over the root by half steps (the Synth's, synth.js ratioOf): ♭7 is 7/4 over a major 3rd, 9/5 over a minor one.
const JUST = { 0:1, 1:16/15, 2:9/8, 3:6/5, 4:5/4, 5:4/3, 6:7/5, 7:3/2, 8:8/5, 9:5/3, 11:15/8 };
export const ratio = (semi, minor, pure) => {
  const o = Math.floor(semi / 12), s = semi - o * 12;
  return Math.pow(2, o) * (pure ? (s === 10 ? (minor ? 9 / 5 : 7 / 4) : JUST[s]) : Math.pow(2, s / 12));
};

// Bar b's notes: [{ at, len, m (midi, tempered), semi (above the root), root (its midi), lv }], at and len in fractions
// of the bar (swing included), from the bar's chord { pc, iv } and the timeline's meter M. Shared by the voice below
// (live and offline) and the MIDI file (midi.js).
export function barNotes(R, chord, M, swing = 50){
  const n = M.top * R.per, seq = ladder(R, chord.iv, R.oct), root = rootMidi(chord.pc), out = [];
  const sw = R.per === 4 || (R.per === 2 && M.compound) ? (swing - 50) / 50 : 0;   // the machine's swing, on sixteenths
  for(let i = 0; i < n; i++){
    const semi = seq[i % seq.length];
    out.push({ at: (i + (i % 2 ? sw : 0)) / n, len: 1 / n, m: root + semi, semi, root, lv: i % R.per === 0 ? (i === 0 ? 1 : .85) : .7 });
  }
  return out;
}

// Put the arp's notes for bars [fromBar, toBar) on a clock.
// T = { c, dest, t0: bar 0 on that clock, arp (arpFor's), chordAt(bar) → { pc, iv }, hz(midi) (the phone's tuning),
// pure (the Synth in Pure), swing, rest(bar) → silent bar?, min?, max? }. The count-in is silent.
export function scheduleArp(T, tl, fromBar, toBar){
  const R = T.arp; if(!R) return;
  for(let b = Math.max(0, fromBar); b < toBar; b++){
    if(T.rest && T.rest(b)) continue;
    const t = T.t0 + tl.barStart(b), bs = tl.barSecOf(b), ch = T.chordAt(b), minor = ch.iv[1] === 3;
    for(const n of barNotes(R, ch, tl.meter, T.swing || 50)){
      const tt = t + n.at * bs;
      if((T.min != null && tt < T.min) || (T.max != null && tt >= T.max)) continue;
      note(T.c, T.dest, tt, n.len * bs, T.hz(n.root) * ratio(n.semi, minor, T.pure), n.lv);
    }
  }
}

// One note: plucked, ringing a little past the next one (a harp's or a guitar's open strings), but never more than
// 0.6 s, so fast notes don't pile up.
function note(c, dest, t, step, hz, lv){
  const tri = c.createOscillator(), up = c.createOscillator(), ug = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
  tri.type = 'triangle'; up.type = 'sine'; tri.frequency.value = hz; up.frequency.value = hz * 2; ug.gain.value = .18;
  f.type = 'lowpass'; f.Q.value = .7;
  f.frequency.setValueAtTime(Math.min(9000, hz * 10), t); f.frequency.setTargetAtTime(Math.max(600, hz * 2.5), t + .004, .12);
  tri.connect(f); up.connect(ug).connect(f); f.connect(g); g.connect(dest);
  const peak = .22 * lv, ring = Math.min(.6, Math.max(.12, step * 1.8));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .004); g.gain.setTargetAtTime(0, t + .005, ring / 4);
  tri.start(t); up.start(t); tri.stop(t + ring + .12); up.stop(t + ring + .12);
}
