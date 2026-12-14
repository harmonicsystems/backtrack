// ---- Genre shuffle (2026-12-14, David: "I usually just hit shuffle on a playlist of a highly specific genre … and try my
//      best to match by ear"; "it would be great to learn the common patterns, rhythmically and harmonically"). He chose
//      "a new deal every few songs": pick a genre, and BackTrack deals a groove you didn't choose (one of the genre's usual
//      beats, a tempo in its range, a key players use, one of its common progressions, a machine and a Synth timbre),
//      then deals again every few minutes on a bar line, like the next song on a playlist.
//      A deck is only data: a deal is an ordinary Groove setup (a Machine beat, a Custom progression), so links, Recents,
//      the views and Save as audio need nothing new. Pure: no DOM, no settings. ----

// Each genre: its name; beats [machine.js id, lowest bpm, highest bpm]; the machines that suit it; the keys its players
// reach for; its progressions [chords as S.pcust, bars a chord, what makes it typical]; drone sounds [Notes, Tone]
// (synth.js presets: a third or a seventh, so the chords sound as chords); and what to listen for first.
export const GENRES = [
  { id:'funk', name:'Funk & soul', short:'Funk',
    beats:[['funk', 92, 108], ['soul', 96, 112], ['pocket', 88, 102]], kits:['dmx', 'linn', '707'], keys:['E', 'A', 'D', 'G', 'C', 'F', 'Bb'],
    progs:[['0n', 4, 'One chord for minutes: funk keeps the harmony still so the rhythm can move.'],
           ['0n5d', 2, 'The Dorian vamp: a minor 7th and the major IV7 a 4th above.'],
           ['0d5d', 2, 'Two dominant 7ths a 4th apart: the blues inside funk.'],
           ['0k', 4, 'A ninth chord held: bright on top, still underneath.']],
    tones:[['seventh', 'organ'], ['seventh', 'reed']],
    listen:'Listen for the bounce: the hat and the ghosted snare move around a backbeat that never moves.' },
  { id:'disco', name:'Disco', short:'Disco',
    beats:[['disco', 112, 126], ['house', 118, 126]], kits:['linn', '909', '707', 'dmx'], keys:['A', 'D', 'E', 'F', 'G', 'C'],
    progs:[['0n5n', 2, 'Two minor 7ths a 4th apart, round and round: the disco minor groove.'],
           ['2n7d', 2, 'ii7 – V7 that never lands on I: it keeps the floor moving.'],
           ['0j9n2n7d', 1, 'Imaj7 – vi7 – ii7 – V7: the turnaround, one bar each.'],
           ['0ma8a', 2, 'i – ♭VII – ♭VI – ♭VII: the minor rock-and-back of late disco.']],
    tones:[['seventh', 'strings'], ['major', 'glass']],
    listen:'Listen for the open hat on every “and”: it lifts while the kick stays on every beat.' },
  { id:'country', name:'Country', short:'Country',
    beats:[['train', 120, 150], ['twostep', 100, 128], ['shuffle', 88, 112]], kits:['cr78', 'ace', 'linn'], keys:['G', 'D', 'A', 'E', 'C'],
    progs:[['0570', 2, 'I – IV – V – I: three chords and the truth.'],
           ['0507d', 2, 'I – IV – I – V7: home between every move.'],
           ['00d57d', 2, 'I – I7 – IV – V7: the 7th on I leans toward IV.'],
           ['057d0', 1, 'I – IV – V7 – I a bar each: the quick changes of a fiddle tune.']],
    tones:[['major', 'reed'], ['major', 'organ']],
    listen:'Listen for the boom-chick: the kick on 1 and 3, the snare’s answer on 2 and 4.' },
  { id:'folk', name:'Folk', short:'Folk',
    beats:[['folk', 84, 116], ['stomp', 76, 100], ['twostep', 92, 116]], kits:['ace', 'cr78', 'linn'], keys:['G', 'D', 'C', 'A', 'E'],
    progs:[['0507', 2, 'I – IV – I – V: a song you could learn by the second verse.'],
           ['079m5', 2, 'I – V – vi – IV: the four chords of a thousand songs.'],
           ['9m507', 2, 'vi – IV – I – V: the same four chords, starting sad.'],
           ['059m7', 2, 'I – IV – vi – V: up, then a step down to the minor.']],
    tones:[['major', 'flute'], ['major', 'strings']],
    listen:'Listen for the strum: steady eighths over a kick and snare kept simple.' },
  { id:'rock', name:'Rock', short:'Rock',
    beats:[['rock', 100, 132], ['break', 110, 136], ['folk', 108, 128]], kits:['linn', '707', 'dmx'], keys:['E', 'A', 'D', 'G', 'C'],
    progs:[['0570', 2, 'I – IV – V – I: rock and roll’s three chords.'],
           ['0a50', 2, 'I – ♭VII – IV – I: the borrowed ♭VII of classic rock.'],
           ['079m5', 2, 'I – V – vi – IV: the four-chord pop-rock loop.'],
           ['0m8a', 2, 'i – ♭VI – ♭VII: the minor climb of a rock anthem.']],
    tones:[['major', 'organ'], ['major', 'strings']],
    listen:'Listen for the backbeat: the snare on 2 and 4, straight eighths on the hat.' },
  { id:'blues', name:'Blues', short:'Blues',
    beats:[['shuffle', 76, 110], ['onedrop', 70, 90], ['rock', 92, 116]], kits:['ace', 'cr78', 'linn'], keys:['E', 'A', 'G', 'C', 'Bb', 'F'],
    progs:[['0d5d0d0d5d5d0d0d7d5d0d7d', 1, 'The 12-bar blues with the quick change: IV in bar 2, then home.'],
           ['0d0d0d0d5d5d0d0d7d5d0d7d', 1, 'The 12-bar blues: four bars of I, two of IV, two of I, V – IV – I – V.'],
           ['0n5n', 4, 'Minor blues, i7 – iv7, four bars each.']],
    tones:[['seventh', 'reed'], ['seventh', 'organ']],
    listen:'Listen for the long-short swing in every beat, and the move to IV.' },
  { id:'hiphop', name:'Hip-hop & R&B', short:'Hip-hop',
    beats:[['boombap', 84, 96], ['njs', 98, 110], ['trap', 130, 150]], kits:['808', 'dmx', 'linn'], keys:['C', 'Db', 'D', 'Eb', 'F', 'G', 'Ab', 'A'],
    progs:[['0n5n', 2, 'i7 – iv7: two minor 7ths, looped like a sample.'],
           ['0m8', 2, 'i – ♭VI: a dark two-chord loop.'],
           ['2n7d0j0j', 1, 'ii7 – V7 – Imaj7: the jazz turnaround R&B borrows.'],
           ['0n', 4, 'One minor 7th: the loop is the song.']],
    tones:[['seventh', 'pure'], ['seventh', 'glass']],
    listen:'Listen for where the snare sits: the kick moves around it.' },
  { id:'reggae', name:'Reggae', short:'Reggae',
    beats:[['onedrop', 66, 84]], kits:['cr78', '808', 'ace'], keys:['G', 'C', 'D', 'A', 'F', 'Bb'],
    progs:[['05', 2, 'I – IV: two chords for the whole song.'],
           ['0m5m', 2, 'i – iv: the minor roots-reggae pair.'],
           ['0705', 1, 'I – V – I – IV, a bar each.']],
    tones:[['major', 'organ'], ['major', 'reed']],
    listen:'Listen for the empty 1: the weight falls on 3.' },
  { id:'latin', name:'Latin', short:'Latin',
    beats:[['bossa', 120, 140], ['clave', 96, 116]], kits:['cr78', 'ace', '808'], keys:['C', 'F', 'D', 'G', 'Bb', 'A'],
    progs:[['2n7d0j0j', 1, 'ii7 – V7 – Imaj7: bossa nova’s soft turnaround.'],
           ['07d', 2, 'I – V7: the two chords under a son montuno.'],
           ['0m5m7d0m', 2, 'i – iv – V7 – i: the minor cadence of a bolero.']],
    tones:[['seventh', 'flute'], ['seventh', 'pure']],
    listen:'Listen for the clave or the cross-stick figure: everything else lines up with it.' },
  { id:'electronic', name:'Electronic', short:'Electro',
    beats:[['house', 120, 128], ['techno', 126, 136], ['electro', 116, 130], ['dnb', 160, 176]], kits:['909', '808', '707'], keys:['A', 'F', 'G', 'C', 'D', 'E'],
    progs:[['0m8a', 2, 'i – ♭VI – ♭VII: the minor lift of a dance track.'],
           ['0n', 4, 'One minor 7th held: a hypnotic vamp.'],
           ['0ma8a', 2, 'i – ♭VII – ♭VI – ♭VII: rise and fall in minor.']],
    tones:[['major', 'glass'], ['seventh', 'pure']],
    listen:'Listen for the four-on-the-floor kick, and what the hat does between.' },
];
export const genreOf = id => GENRES.find(g => g.id === id) || null;
// How often a new deal comes while playing, in minutes ('0' = only when you tap Shuffle)
export const EVERY = [['2', 'Every 2 min'], ['3', 'Every 3 min'], ['5', 'Every 5 min'], ['10', 'Every 10 min'], ['0', 'Only when I tap']];

const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];
// A deal: the setup fields to lay over S (a Machine beat on the click's free tempo, a Custom progression, the Synth).
// prev (S or the last deal) is avoided: a different progression, and a different beat or key, where the deck allows.
export function deal(id, prev = {}, rnd = Math.random){
  const G = genreOf(id); if(!G) return null;
  let d = null;
  for(let n = 0; n < 12; n++){
    const [beat, lo, hi] = pick(G.beats, rnd), [pcust, bars] = pick(G.progs, rnd), [snotes, stone] = pick(G.tones, rnd);
    d = { beat, kit: pick(G.kits, rnd), bpm: lo + Math.round(rnd() * (hi - lo) / 2) * 2, key: pick(G.keys, rnd), pcust, pbars: String(bars), snotes, stone };
    const sameProg = d.pcust === prev.pcust && G.progs.length > 1, sameRest = d.beat === prev.beat && (d.key === prev.key || G.keys.length < 2);
    if(!sameProg && !(sameRest && G.beats.length > 1)) break;
  }
  return d;
}
// What a setup has from its deck: the genre, and the progression's note when its chords are one of the deck's.
export function dealInfo(g){
  const G = genreOf(g.shuf); if(!G) return null;
  const p = g.prog === 'x' ? G.progs.find(x => x[0] === g.pcust) : null;
  return { genre: G, prog: p ? p[2] : '', inDeck: !!(g.beat && G.beats.some(b => b[0] === g.beat) && p) };
}
