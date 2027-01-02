// What the banjo lab (banjo-lab.html) says while you use it, in standard music terms (David, 2027-01-01: "Can we make the copy a
// little less folksy? The rub and shakes language isn't familiar to me"). A term is explained once, where it first shows. The facts
// the words are about are in js/banjo.js. Text only: no DOM, no settings. Tests: tools/test-banjo.mjs.
import { OPEN, CHORDS, noteName } from './banjo.js';

const FINGER = ['', 'Index', 'Middle', 'Ring'];
// where the fingers go, read off the chord itself: 'Index: string 2, fret 1. Middle: string 3, fret 2.'
export const fingers = c => [1, 2, 3].map(f => [f, CHORDS[c].fg.indexOf(f)]).filter(([, i]) => i >= 0).map(([f, i]) => `${FINGER[f]}: string ${4 - i}, fret ${CHORDS[c].fr[i]}.`).join(' ');

export const WORDS = {
  // ---- the strings, and the tuner ----
  strings: 'Strings are numbered 1 to 5. String 1 is nearest the floor. String 5 is the short one, nearest your thumb. Played open (no frets pressed), the five strings form a G major chord, so this tuning is called open G.',
  strumOpen: 'Strum the open strings',
  byEar: 'To tune by ear, tap a string in the diagram, then turn its tuning peg until the two pitches match. Turn slowly. String 5 is thin and breaks if it is tuned too high.',
  table: ['String', 'Pitch', 'Hertz'],
  written: 'Frequencies are for A = 440 Hz. In text, open G is written gDGBD. The lowercase g is string 5, the high G.',
  tuner: {
    go: 'Tune with the microphone', stop: 'Stop the tuner', wait: 'Waiting for the microphone.', none: 'Microphone unavailable. Tune by ear with the diagram.',
    pluck: s => s ? `Pluck string ${s}.` : 'Pluck one string.',
    ok: 'In tune.', bitFlat: 'Slightly flat. Tighten a little.', bitSharp: 'Slightly sharp. Loosen a little.', flat: 'Flat (too low). Tighten.', sharp: 'Sharp (too high). Loosen.',
    far: (s, heard) => `This sounds like ${heard}, far from ${noteName(OPEN[s])}. Check that it is string ${s}.`,
  },

  // ---- the chords ----
  numeral: { G:'I', C:'IV', D7:'V7' },
  chord: {
    G: 'No frets pressed. G is the tonic (I), the chord the key is named for. All three songs here begin and end on it.',
    C: `${fingers('C')} Keep your fingertips upright so that string 3 sounds clearly. C is the subdominant (IV).`,
    D7: `${fingers('D7')} D7 is the dominant seventh (V7). It has tension that resolves to G.`,
    scale: 'The G major scale, low to high: G A B C D E F♯ G. The last note is string 5, played open.',
  },
  resolve: {                                                          // 0 ready, 1 on its way, 2 stopped on D7, 3 resolved
    title: 'Tension and resolution',
    say: ['Plays G, C and D7 (I, IV, V7), then stops before the resolution.', 'G, C, D7…', 'D7 is unresolved. Play G to resolve it.', 'Resolved. C on string 2 moves down to B, and A on string 3 moves down to G.'],
    go: ['Play I, IV, V7', 'Play I, IV, V7', 'Resolve to G', 'Play again'],
  },
  pairs: {
    title: 'Consonance and dissonance',
    say: 'Each button plays two strings together. Eight of these nine intervals are consonant (stable) and one is dissonant (tense). Listen for the dissonant one.',
    interval: 'Interval', ratio: 'Frequency ratio', heard: 'Heard as', about: (x, y) => `about ${y}:${x}`,
    kind: consonant => consonant ? 'consonant (stable)' : 'dissonant (tense), part of the tension in D7',
    figure: 'Each dot is one vibration. A line marks each point where the two strings coincide.',
    note: 'Intervals with small-number ratios are generally heard as consonant. The boundary depends on the listener and the musical tradition.',
  },
  key: {
    title: 'Key signature: G major',
    say: 'G major has one sharp: every F is F♯. These three shapes do not use it. (The full D7 chord is D F♯ A C, and this shape leaves out the F♯.) The melody of Skip to My Lou does use it.',
    show: 'Show the G major scale',
  },

  // ---- the strum ----
  strum: {                                                            // its name, and what the hand does
    one: ['On beat 1', 'One downstroke on beat 1. Let it ring for the whole bar.'],
    half: ['Beats 1 and 3', 'A downstroke on beats 1 and 3. Each one rings for two beats.'],
    four: ['Every beat', 'A downstroke on every beat. Count aloud and keep the beats even.'],
    back: ['Beats 2 and 4', 'A downstroke on beats 2 and 4, the backbeat. Count 1 and 3 without playing.'],
    ddu: ['Down, down-up', 'A quarter note, then two eighth notes. Move your hand down on every number and up on every “and” without stopping. On the “and” of 1 and 3 it passes over the strings without touching them.'],
  },
  oneChord: 'One chord', changes: 'Chord changes, one per bar',
  strokes: 'A downstroke (↓) crosses all five strings, from 5 to 1. An upstroke (↑) crosses strings 1 to 4.',
  change: {
    'G-D7': 'I to V7. Two fingers go down together. This is the easiest change, so start here.',
    'G-C': 'I to IV. Three fingers go down together. This is usually the hardest change, so practice it slowly.',
    'C-D7': 'IV to V7. Your index finger stays on string 2, fret 1. The other fingers move.',
    'G-C-D7-G': 'I, IV, V7, I. Many songs use only these three chords.',
  },
  dashed: 'Dashed circles show the finger positions for the next chord.',

  // ---- the songs ----
  song: {
    lou: 'Two chords, G (I) and D7 (V7), one bar each. The last bar of each verse has both: two beats of D7, then two beats of G.',
    saints: 'Three chords. The first change is in bar 7. The melody begins with a pickup, “Oh, when the,” during the count-in.',
    cabbage: 'Three chords, changing every bar. Bar 7 has two: two beats of G, then two beats of D7.',
  },
  parts: { tune:'Melody', banjo:'Banjo' }, yours: on => on ? 'Turn the banjo part off to play it yourself.' : 'The banjo part is off. You play it.',
  bpm: 'beats per minute',

  // ---- first steps, in order: the address of each, its name, and why ----
  path: [
    ['?l=tune', 'Tune the banjo', 'Learn the string numbers as you go.'],
    ['?l=strum&p=four&c=G&t=60', 'Strum the open strings', 'They are already a G chord. Count to four and keep the beats even.'],
    ['?l=chords&c=D7', 'Learn D7', 'Two fingers. Listen for the tension that resolves to G.'],
    ['?l=strum&p=one&x=G-D7&t=60', 'Change between G and D7', 'One strum per bar leaves three beats to move your fingers.'],
    ['?l=songs&s=lou&p=four&t=80', 'Play Skip to My Lou', 'It uses only G and D7. Sing the melody to hear when the chord changes.'],
    ['?l=strum&p=one&x=G-C&t=60', 'Add C', 'Three fingers. Allow a few days for this one.'],
    ['?l=songs&s=saints&p=four&t=100', 'Play When the Saints', 'It uses all three chords. Many other songs use only these three.'],
  ],
  copied: 'Link copied. It opens this lesson with these settings.',
};
