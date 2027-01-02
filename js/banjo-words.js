// What the banjo lab (banjo-lab.html) says while you use it. WORDS, the technical style and the one it opens in, uses standard
// music terms, each explained once where it first shows (David, 2027-01-01: "Can we make the copy a little less folksy? The rub and
// shakes language isn't familiar to me"). FOLK says the same things the way a friend with a banjo would ("Maybe we should have
// different options for technical manual versus skeuomorphic-folk"). Both have the same entries; FOLK.page is the page's own
// standing text, whose technical version is in the HTML. The facts are in js/banjo.js. Text only. Tests: tools/test-banjo.mjs.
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
    low: 'flat: tighten', high: 'sharp: loosen', lost: 'If a string is far from its note, select its number first. Otherwise it may be read as the next string.',
    private: 'The microphone is on only while the tuner is on, and nothing is recorded.',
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
    tag: r => r.name, interval: 'Interval', ratio: 'Frequency ratio', heard: 'Heard as', about: (x, y) => `about ${y}:${x}`,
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
  stand: { open:'Music stand view', go:'Start', stop:'Stop', close:'Close', then:'then', when: bars => bars > 1 ? `in ${bars} bars` : bars ? 'next bar' : 'on beat 3' },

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

// ---- the folk style ----
const apart = r => `${r.hi - r.lo} frets`;
export const FOLK = {
  strings: 'Count up from the floor. String 1 is the lowest down, and string 5 is the short one beside your thumb. Strummed open, all five together are a G chord, so you can play one before you’ve learned a thing.',
  strumOpen: 'Strum all five',
  byEar: 'No microphone? Tap a string in the picture, then turn the same string’s peg until yours matches. Turn slowly, above all on string 5. It’s thin, and it snaps if you pull it too far.',
  table: ['String', 'Note', 'Hertz'],
  written: 'Players write this tuning gDGBD, with a small g for the high one. The numbers go by A = 440, as most tuners do.',
  tuner: {
    go: 'Tune up with the microphone', stop: 'Stop tuning', wait: 'Waiting for the microphone.', none: 'No microphone here. Tap the strings and tune by ear.',
    pluck: s => s ? `Pluck string ${s}.` : 'Pluck any string.',
    ok: 'That’s it. Leave it right there.', bitFlat: 'A hair low. Tighten it just a touch.', bitSharp: 'A hair high. Loosen it just a touch.', flat: 'Too low. Tighten it.', sharp: 'Too high. Loosen it.',
    far: (s, heard) => `That sounds like ${heard}, a long way from ${noteName(OPEN[s])}. Is it string ${s}?`,
    low: 'low: tighten', high: 'high: loosen', lost: 'If a string is way off, tap its number first, or it may be taken for its neighbor.',
    private: 'The microphone listens only while you’re tuning, and nothing is recorded.',
  },
  numeral: { G:'home', C:'away', D7:'leans home' },
  chord: {
    G: 'Nothing to hold. An open banjo already plays G. It’s home: all three songs here start on it and come back to it.',
    C: 'Index, middle and ring, one string each. Stand your fingertips up so string 3 still rings. C takes you away from home.',
    D7: 'Two fingers: index on string 2, middle on string 3. D7 is restless. It leans back toward G.',
    scale: 'The notes of the key of G, low to high. The last one is the short string, played open.',
  },
  resolve: {
    title: 'Coming home',
    say: ['Play G, then C, then D7, and stop there. Hear what’s missing?', 'G, C, D7…', 'It can’t stay there. Bring it home.', 'Home. Both fingers lift: C settles down to B, and A settles down to G.'],
    go: ['Leave it hanging', 'Leave it hanging', 'Bring it home', 'Once more'],
  },
  pairs: {
    title: 'Two strings at a time',
    say: 'Each button rings two strings together. Eight of these nine pairs get along, and one argues. Can you find it?',
    tag: apart, interval: 'Apart', ratio: 'In step', heard: 'They', about: (x, y) => `every ${x} swings of one and ${y} of the other`,
    kind: consonant => consonant ? 'get along' : 'argue, and that’s part of why D7 leans home',
    figure: 'Each dot is one swing of a string. A line marks each time the two swing in step.',
    note: 'Where getting along turns into arguing depends on your ear, and on the music you grew up with.',
  },
  key: {
    title: 'The key of G',
    say: 'One sharp: every F is F♯. These three shapes get by without it. (A full D7 is D F♯ A C, and this one leaves the F♯ out.) The tune of Skip to My Lou does use it.',
    show: 'See the scale on the neck',
  },
  strum: {
    one: ['Once a bar', 'Strum on 1 and let it ring. You have three beats to get your fingers ready.'],
    half: ['1 and 3', 'Two strums a bar, like a slow walk.'],
    four: ['Every beat', 'Down on every beat. Count out loud and keep it even.'],
    back: ['2 and 4', 'The backbeat. Strum where you’d clap.'],
    ddu: ['Down, down-up', 'Say “boom, chicka.” Your hand swings down on the numbers and up on the “and”s the whole time. After 1 and 3 it just misses the strings on the way up.'],
  },
  oneChord: 'Stay on one chord', changes: 'Change every bar',
  strokes: 'Down brushes all five strings toward the floor. Up comes back over the four long ones.',
  change: {
    'G-D7': 'Two fingers go down together, then lift together. Start with this one.',
    'G-C': 'Three fingers at once. Most people find this the hardest of the three, so slow it right down.',
    'C-D7': 'Your index finger stays where it is. Only the others move.',
    'G-C-D7-G': 'Home, away, lean, home. Many songs are nothing more than this.',
  },
  dashed: 'Dashed rings show where your fingers go next.',
  song: {
    lou: 'Two chords, four beats on each. The last line of each verse changes halfway.',
    saints: 'All three chords, with long stays on each. Sing “Oh, when the” during the count-in.',
    cabbage: 'All three chords, a new one every bar, and two in bar 7.',
  },
  parts: { tune:'Tune', banjo:'Banjo' }, yours: on => on ? 'Turn the banjo off when you’re ready to be the banjo.' : 'The banjo is yours.',
  bpm: 'beats a minute',
  stand: { open:'Prop it on the music stand', go:'Start', stop:'Stop', close:'Close', then:'then', when: bars => bars > 1 ? `in ${bars} bars` : bars ? 'next bar' : 'on 3' },
  path: [
    ['?l=tune', 'Tune up', 'Learn the strings by number while you’re there.'],
    ['?l=strum&p=four&c=G&t=60', 'Strum with no left hand', 'Open strings are already a G chord. Count to four and keep it even.'],
    ['?l=chords&c=D7', 'Meet D7', 'Two fingers. Hear how it leans back toward G.'],
    ['?l=strum&p=one&x=G-D7&t=60', 'Change between G and D7', 'One strum a bar, then three beats to move your fingers.'],
    ['?l=songs&s=lou&p=four&t=80', 'Play Skip to My Lou', 'Just those two chords. Sing it, and the tune tells you when to move.'],
    ['?l=strum&p=one&x=G-C&t=60', 'Add C', 'Three fingers, so give this one a few days.'],
    ['?l=songs&s=saints&p=four&t=100', 'Play When the Saints', 'All three chords. That’s enough for hundreds of songs.'],
  ],
  copied: 'Link copied. It opens this exact lesson.',
  page: {
    lede: 'First steps on the five-string banjo: tune up, strum, and play three songs.',
    firstTitle: 'First steps, in order', firstSay: 'Each step opens the page ready to play. To send someone one step, open it and tap Share.',
    group: `<h2>With a few banjos in the room</h2>
<ul>
<li><b>Tune together,</b> one string at a time. Everyone plucks the same string until it sounds like one banjo.</li>
<li><b>Start with one strum a bar.</b> Strum on 1 and let it ring. The space after it is where people hear each other.</li>
<li><b>Give each person one chord.</b> They strum only when their chord lights up, and the room plays the whole song with nobody changing chords.</li>
<li><b>Then share the beat.</b> Half the room strums on 1 and 3, the other half on 2 and 4.</li>
</ul>`,
    reading: `<h2>Reading the pictures</h2>
<p><b>The small charts</b> show the neck standing up. Lines down are strings, the thick line is the nut at the top of the neck, a dot is a fingertip, and a ring means let that string ring open. Most charts leave out the short string, and so do these.</p>
<p><b>The big neck</b> shows the same chord with all five strings. Numbers in the dots are fingers: 1 index, 2 middle, 3 ring. The letters along the bottom are the notes you hear, and the numbers under them are the strings.</p>
<p>Both are drawn for a right-handed banjo. A left-handed one is strung as the mirror image.</p>`,
    next: `<h2>When these feel easy</h2>
<p><b>Play with a band.</b> BackTrack, the practice app this page belongs to, can go round <a href="./?p=c96-G/gtwostep.707/ys/ynmajor/px057d0.1/lbeat&amp;d=vs-fret/vf-always/vh-fret/fs-67.50.55.59.62">G, C, D7 and G with drums and bass</a>, showing each banjo shape as it comes.</p>
<p><b>Learn to pick.</b> <a href="https://blog.deeringbanjos.com/the-four-essential-5-string-banjo-rolls">Three-finger rolls</a> are the sound of bluegrass. <a href="https://www.dummies.com/article/4-clawhammer-banjo-right-hand-exercises-155622">Clawhammer</a> is older, and keeps a brush across the strings like the one you know. Your left hand does the same for both, so nobody has to choose yet.</p>`,
    sources: `<h2>Where this comes from</h2>
<p class="small">The chord fingerings are <a href="https://www.deeringbanjos.com/blogs/deering-banjos-blog/learn-3-easy-banjo-chords">the three that Deering teaches first</a>. The <a href="https://www.deeringbanjos.com/blogs/deering-banjos-blog/strum-fun-on-the-5-string-banjo">strum</a> is Deering’s too, down from string 5 to string 1 and back up to string 4. The songs are traditional, with chords as in <a href="https://acousticmusicarchive.com/skip-to-my-lou-chords-lyrics">Skip to My Lou</a>, <a href="https://acousticmusicarchive.com/when-the-saints-go-marching-in-chords-lyrics">When the Saints Go Marching In</a> and <a href="https://ibiblio.org/jimmy/folkden-wp/?p=9754">Boil Them Cabbage Down</a>. Your device makes the banjo you hear. It isn’t a recording.</p>`,
  },
};
