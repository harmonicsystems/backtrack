// ---- The bass (2026-12-14, David: "How could we add a separate bass track with its own rhythm? Could we simplify by
//      genre? … Or should we have a single ostinato bass option that plunks along"; he chose genre lines with a plain one
//      included). One mechanism covers both: a line is one bar (or two) of sixteenths where each hit names a chord tone,
//      not a note, so the same line follows any key, progression, ladder or walk. The chord comes from the drone's
//      own progression (state.js droneAt / progChord), so the bass and the drone always agree, the drone on or off.
//      Played on a small synthesized voice (a saw through a closing lowpass over a sine), so it needs no samples and
//      sounds on the phone's speaker by its harmonics. Scheduled like machine.js's beats, on any context (live or
//      offline). No DOM, no settings. ----

// A line's steps: . rest · R root · r root, soft · O the octave · o the octave, soft · 5 the chord's 5th · 3 its 3rd ·
// 7 its 7th (a ♭7 on a triad) · 6 a 6th (♭7 over a minor 3rd) · N the next bar's root, played early · A a half step
// below the next bar's root (the 5th when the root doesn't move). 16 characters a bar, or 32 for a two-bar line.
// [id, name, gate (how much of the gap to the next note it holds), steps, note]
export const LINES = [
  ['plain', 'Plain', .85, 'R...R...R...R...', 'The root on every beat: the plainest bass there is, and the one to start under any song.'],
  ['half', 'Root and fifth', .7, 'R.......5.......', 'Root on 1, fifth on 3: country’s boom under the snare’s chick.'],
  ['eighths', 'Eighths', .7, 'R.R.R.R.R.R.R.R.', 'Straight eighth notes on the root: the drive under rock.'],
  ['octaves', 'Octaves', .45, 'R.O.R.O.R.O.R.O.', 'Root and octave in eighths: the disco bass.'],
  ['folk', 'Root, fifth, lead in', .8, 'R.......5...5.A.', 'Root and fifth with a step into the next chord, like a folk bass player or a guitarist’s thumb.'],
  ['walk', 'Walking', .85, 'R...3...5...6...O...6...5...3...', 'Quarter notes up the chord and back over two bars: the boogie walk of a blues shuffle.'],
  ['funk', 'Funk', .55, 'R.r....O..R.r7.5', 'Sixteenths locked to the kick, an octave pop on the “and” of 2 and the 7th leading home.'],
  ['pocket', 'Pocket', .6, 'R......r..R..7.5', 'Fewer notes, laid back with the swing: the kick and the bass as one instrument.'],
  ['soul', 'Soul', .7, 'R..r5...R..r3.5.', 'Root, fifth and third in a bouncing figure: the 1960s soul bass.'],
  ['offbeat', 'Off-beat', .4, '..R...R...R...R.', 'Short notes on every “and” between the kicks: the house bass.'],
  ['kick', 'With the kick', .95, 'R......R..R.....', 'Long notes under the kick: the bass and kick of hip-hop as one sound.'],
  ['reggae', 'One drop', .9, '.....R.R....5.3.', 'Beat 1 left empty and the notes leaning toward 3: reggae’s heavy, sparse bass.'],
  ['bossa', 'Bossa', .8, 'R.....5.5.....R.', 'Root and fifth in the long-short bossa rhythm.'],
  ['tumbao', 'Tumbao', .9, '......5.....N...', 'Nothing on 1: the “and” of 2 and beat 4, which already plays the next chord.'],
  ['dnb', 'Rolling', .9, 'R.........R.....', 'Two long notes a bar under the fast breaks.'],
].map(([id, name, gate, steps, note]) => ({ id, name, gate, steps, note }));
export const lineOf = id => LINES.find(l => l.id === id) || null;
// Each machine beat's usual line (Setup ▸ Bass ▸ By beat). A drum loop, or the click alone, plays Plain.
export const BEAT_LINE = { rock:'eighths', funk:'funk', boombap:'kick', njs:'funk', shuffle:'walk', disco:'octaves', house:'offbeat', techno:'offbeat',
  electro:'kick', break:'kick', trap:'kick', dnb:'dnb', onedrop:'reggae', bossa:'bossa', clave:'tumbao', soul:'soul', pocket:'pocket', train:'half',
  twostep:'half', folk:'folk', stomp:'half' };
// The line a setup plays (S or a copy): null with the bass off.
export function lineFor(g){
  if(!g.bass || g.bass === 'off') return null;
  return g.bass === 'beat' ? lineOf(BEAT_LINE[String(g.beat || '').split('-')[0]] || 'plain') : lineOf(g.bass) || lineOf('plain');
}

// A key's pitch class (state.js's key ids)
export const PC = { C:0, Db:1, D:2, Eb:3, E:4, F:5, Gb:6, G:7, Ab:8, A:9, Bb:10, B:11 };
// The bass's register: the root between E1 and D♯2 (midi 28–39), the four-string bass's lowest octave.
const LO = 28;
const midiOf = pc => LO + (((pc - 4) % 12) + 12) % 12;
// Each step's pitch in midi, from the bar's chord { pc, iv: the chord's tones in half steps } and the next bar's root pc.
function pitch(ch, chord, next){
  const r = midiOf(chord.pc), iv = chord.iv, minor = iv[1] === 3;
  const nr = midiOf(next.pc);                                       // the next bar's root, where the next bar will play it
  switch(ch){
    case 'R': case 'r': return r;
    case 'O': case 'o': return r + 12;
    case '5': return r + iv[2];
    case '3': return r + iv[1];
    case '7': return r + (iv[3] != null && iv[3] > 9 ? iv[3] : 10);
    case '6': return r + (minor ? 10 : 9);
    case 'N': return nr;
    case 'A': return next.pc === chord.pc ? r + iv[2] : nr > LO ? nr - 1 : nr + 1;   // from below (from above off the low E)
  }
  return null;
}
const SOFT = { r:.6, o:.6 };

// Bar b of the line as notes: [{ at, len, m (midi), lv, ch (its step in the line, as above) }], at and len in fractions of the bar (swing included), from
// the bar's chord { pc, iv } and the next bar's. In a meter other than 4/4 (M = the timeline's meter) the root on each
// felt beat. Shared by the voice below (live and offline) and the MIDI file (midi.js).
export function barNotes(L, b, chord, next, M, swing = 50){
  const out = [];
  if(!(M.top === 4 && !M.compound)){                                 // 3/4, 6/8, 7/8 …: the root on each felt beat
    let q = 0;
    for(const n of M.beats){ out.push({ at: q / M.top, len: n * .85 / M.top, m: midiOf(chord.pc), lv: q ? .85 : 1, ch:'R' }); q += n; }
    return out;
  }
  const len = L.steps.length, off = len > 16 ? (b % 2) * 16 : 0, sw = (swing - 50) / 50;
  const at = i => (i + (i % 2 ? sw : 0)) / 16;
  for(let i = 0; i < 16; i++){
    const ch = L.steps[off + i], m = pitch(ch, chord, next); if(m == null) continue;
    let j = i + 1; while(j < 16 + len && L.steps[(off + j) % len] === '.') j++;   // the gap to the next note (into the next bar)
    out.push({ at: at(i), len: (at(j) - at(i)) * L.gate, m, lv: SOFT[ch] || (i === 0 ? 1 : .85), ch });
  }
  return out;
}

// Put the line's notes for bars [fromBar, toBar) on a clock.
// T = { c: the context, dest, t0: bar 0 on that clock, line (lineFor's), chordAt(bar) → { pc, iv }, hz(midi) (the
// phone's tuning), swing (% as machine.js's), rest(bar) → silent bar?, min?, max? }. The count-in is silent.
export function scheduleBass(T, tl, fromBar, toBar){
  const L = T.line; if(!L) return;
  for(let b = Math.max(0, fromBar); b < toBar; b++){
    if(T.rest && T.rest(b)) continue;
    const t = T.t0 + tl.barStart(b), bs = tl.barSecOf(b);
    for(const n of barNotes(L, b, T.chordAt(b), T.chordAt(b + 1), tl.meter, T.swing || 50)){
      const tt = t + n.at * bs;
      if((T.min != null && tt < T.min) || (T.max != null && tt >= T.max)) continue;
      note(T, tt, Math.max(.05, n.len * bs), T.hz(n.m), n.lv);
    }
  }
}

// One note: a sawtooth through a lowpass that closes after the pluck, over a sine at the same pitch for the body.
// Level at 1 peaks near .45 (the drums' machine trim sits at .45): by guess, to check by ear against the drums.
function note(T, t, dur, hz, lv){
  const c = T.c, saw = c.createOscillator(), sine = c.createOscillator(), f = c.createBiquadFilter(), sg = c.createGain(), g = c.createGain();
  saw.type = 'sawtooth'; sine.type = 'sine'; saw.frequency.value = hz; sine.frequency.value = hz;
  f.type = 'lowpass'; f.Q.value = 1.5;
  f.frequency.setValueAtTime(Math.min(2400, hz * 16), t); f.frequency.setTargetAtTime(Math.max(180, hz * 4), t + .005, .08);
  sg.gain.value = .55;
  saw.connect(f).connect(g); sine.connect(sg).connect(g); g.connect(T.dest);
  const peak = .36 * lv, end = t + dur;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .006); g.gain.setTargetAtTime(peak * .7, t + .007, .25);
  g.gain.setTargetAtTime(0, end, .018);
  saw.start(t); sine.start(t); saw.stop(end + .12); sine.stop(end + .12);
}
