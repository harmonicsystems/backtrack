// Save as MIDI (Setup ▸ Save, Groove; 2026-12-16, David: "How difficult is it to do a midi export for three tracks?",
// then "Let's build it! Should we name each midi region to match what the Backtrack settings are?"). The setup on
// screen as a Standard MIDI File (type 1) for Logic or any DAW: what BackTrack holds as notes, written down on its own
// timeline, so the file lines up bar for bar with Save as audio of the same length (without its count-in).
//   Drums  — a machine beat's sixteen steps (machine.js), General MIDI drums on channel 10, swing and drop-outs as heard.
//            A drum loop is a recording, so it has no notes: no drums track then.
//   Bass   — the bass line (bass.js barNotes), on the progression's chords, channel 2.
//   Chords — the progression's chords, each held for as long as it lasts, voiced as Keys' Voice-led voicing (left hand
//            the root, right hand the inversion nearest middle C), channel 1. A ladder is its steps, one note each.
//   Arp    — the arpeggio over the drone (arp.js barNotes), on the same chords, channel 3 (a harp).
//   Click  — the click pattern, when it sounds, on a wood block (channel 10).
// Every track is named from the settings ("Drums - Funk on TR-909", "Bass - Funk line", "Chords - Moon in C"); Logic names
// a track and its region from that name. The first track carries the tempo map (ramps and Arrive glides, bar by bar), the
// meter, the key, a marker at every chord change, and the setup's link and tuning as text. Sounds, effects, tape and the
// tuning itself don't travel: MIDI carries notes. Pure: no DOM, no Web Audio.
import { S, droneAt, progChord, progCode, chordOf, chordLabel, keyShort, walkOf, FREQ, SIG, droneLine, droneWord, CLICK_WORD, presetString } from './state.js';
import { setupOf, makeTimeline, restIn } from './timeline.js';
import { beatOf, kitOf } from './machine.js';
import { lineFor, barNotes, BEAT_LINE, PC } from './bass.js';
import { voicing } from './keys.js';
import { arpFor, barNotes as arpNotes, ARATES } from './arp.js';

const PPQ = 480;
// General MIDI drum notes per lane (perc1 is a shaker, or the tambourine where the beat's note says so)
const GM = { kick:36, snare:38, clap:39, rim:37, chh:42, ohh:46, tom1:45, cym:51, perc1:82, perc2:56 };
const TAMB = new Set(['soul', 'folk']);
const VEL = lv => Math.max(1, Math.min(127, Math.round(lv >= 1 ? 118 : lv >= .7 ? 96 : lv >= .5 ? 72 : 44)));

// Text in a MIDI file is read as plain ASCII by most DAWs: ♭ → b, ♯ → #, the rest of the app's punctuation plainly.
export const ascii = s => String(s).replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[·–—]/g, '-').replace(/↔/g, '<->').replace(/→/g, '>')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim();

// The setup the file is made from: Groove's settings, with an Arrive routine fitted to the minutes as Save as audio does.
function setupFor(min){
  const g = { ...S };
  const routine = S.tobpm || S.tokey ? { bpm: S.tobpm ? +S.tobpm : null, from:0, to: walkOf(S), sec: min * 60 } : null;
  return { g, setup: setupOf({ ...g, countin:false, routine }) };
}

// What each track is called (and so each region in Logic)
export function trackNames(g = S){
  const s = setupOf(g), B = s.beat && beatOf(s.beat), L = lineFor(g), ld = progCode(g) === 'ld';
  let chords = droneLine(g, keyShort(g.key)).replace(droneWord(g), '').replace(/^[:\s]+/, '');
  if(/^in /.test(chords)) chords = keyShort(g.key);                 // no progression: the key's own chord
  return {
    drums: B ? ascii(`Drums - ${B.name} on ${kitOf(s.kit).name}`) : '',
    bass: L ? ascii(`Bass - ${L.name} line${g.bass === 'beat' ? ' (by beat)' : ''}`) : '',
    arp: arpFor(g, s.meter) ? ascii(`Arp - ${arpFor(g, s.meter).name} in ${ARATES.find(r => r[0] === g.arate)[1].toLowerCase()}${g.aoct === '2' ? ', 2 octaves' : ''}`) : '',
    chords: ascii(`${ld ? 'Ladder' : 'Chords'} - ${chords}`),
    click: s.click !== 'off' && s.cells.some(v => v) ? `Click - ${CLICK_WORD[s.click] || 'custom'} pattern${s.meter.top === 4 && !s.meter.compound ? '' : ' ' + s.meter.label}` : '',
  };
}
// Which tracks a setup has (for the hint under the button)
export function midiParts(g = S){
  const n = trackNames(g), vol = k => +g[k] > 0;
  return { drums: !!n.drums && vol('dvol'), bass: !!n.bass && vol('bvol'), arp: !!n.arp && vol('avol'), chords: true, click: !!n.click && vol('cvol'), loop: g.sound === 'drums' };
}

// ---- writing the file ----
const vlq = n => { const out = [n & 0x7f]; while((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
const str = s => [...ascii(s)].map(ch => ch.charCodeAt(0));
const meta = (type, data) => [0xff, type, ...vlq(data.length), ...data];
function chunk(id, body){ const n = body.length; return [...str(id), n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255, ...body]; }
// events: [tick, order, bytes]; at one tick, meta first, then note-offs, then note-ons
function track(events){
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const body = []; let last = 0;
  for(const [t, , bytes] of events){ body.push(...vlq(Math.max(0, t - last)), ...bytes); last = Math.max(last, t); }
  body.push(...vlq(0), 0xff, 0x2f, 0x00);
  return chunk('MTrk', body);
}
function note(ev, ch, t, len, m, vel){
  if(m < 0 || m > 127) return;
  ev.push([t, 2, [0x90 | ch, m, vel]], [t + Math.max(1, Math.round(len)), 1, [0x80 | ch, m, 0]]);
}

// The setup on screen as a .mid File, about `min` minutes long: whole 4-bar phrases, nearest the minutes (as Save as audio).
export function midiFile(min, name){
  const { g, setup } = setupFor(min), tl = makeTimeline(setup), M = tl.meter, R = tl.routine;
  const bars = Math.max(4, Math.round(tl.barAtOrAfter(min * 60) / 4) * 4);
  const pulse = PPQ * 4 / M.den, barT = M.top * pulse, at = b => b * barT, names = trackNames(g), parts = midiParts(g);
  const chordAt = b => { const d = droneAt(b, g, R), q = progChord(b, g); return { d, q, pc: PC[d.note], iv: chordOf(q)[2] }; };

  // the conductor: name, link, tuning, meter, key, tempo per bar, a marker at each chord change
  const c = [[0, 0, meta(0x03, str(`BackTrack ${name}`))], [0, 0, meta(0x01, str(`BackTrack ?p=${presetString('groove')} A=${S.a4}`))],
    [0, 0, meta(0x58, [M.top, Math.log2(M.den), M.compound ? 36 : 24, 8])], [0, 0, meta(0x59, [(SIG[g.key] + 256) % 256, 0])]];
  let us = 0, chord = '';
  for(let b = 0; b < bars; b++){
    const u = Math.round(tl.pulseSecOf(b) * M.den / 4 * 1e6);           // µs a quarter note (two pulses in x/8)
    if(u !== us){ us = u; c.push([at(b), 0, meta(0x51, [u >> 16 & 255, u >> 8 & 255, u & 255])]); }
    const C = chordAt(b), nm = chordLabel(C.d.note, g, C.q);
    if(nm !== chord){ chord = nm; c.push([at(b), 0, meta(0x06, str(nm))]); }
  }
  const tracks = [track(c)];
  const named = (title, ch, program) => { const ev = [[0, 0, meta(0x03, str(title))]]; if(program != null) ev.push([0, 0, [0xc0 | ch, program]]); return ev; };

  // chords: each held for its run of bars (a ladder: its step's note, where the drone sounds it)
  { const ev = named(names.chords, 0, 0), ld = progCode(g) === 'ld';
    let from = 0, cur = chordAt(0), key = k => `${k.d.key}|${k.d.rate.toFixed(6)}|${k.q}`;
    const put = (C, a, e) => {
      const ms = ld ? [Math.round(69 + 12 * Math.log2(FREQ[C.d.key] * C.d.rate / 440)) + 12] : voicing(C.pc, C.q, 'led').map(n => n.m);
      for(const m of ms) note(ev, 0, at(a), at(e) - at(a), m, 80);
    };
    for(let b = 1; b <= bars; b++){ const n = b < bars ? chordAt(b) : null; if(!n || key(n) !== key(cur)){ put(cur, from, b); from = b; cur = n; } }
    tracks.push(track(ev)); }

  // bass
  if(parts.bass){
    const L = lineFor(g), B = setup.beat && beatOf(setup.beat), ev = named(names.bass, 1, 33);
    for(let b = 0; b < bars; b++){
      if(restIn(setup.drop, b)) continue;
      for(const n of barNotes(L, b, chordAt(b), chordAt(b + 1), M, B ? B.swing : 50))
        if(n.at < 1) note(ev, 1, at(b) + Math.round(n.at * barT), n.len * barT, n.m, VEL(n.lv));
    }
    tracks.push(track(ev));
  }

  // the arpeggio
  if(parts.arp){
    const R = arpFor(g, M), B = setup.beat && beatOf(setup.beat), ev = named(names.arp, 2, 46);
    for(let b = 0; b < bars; b++){
      if(restIn(setup.drop, b)) continue;
      for(const n of arpNotes(R, chordAt(b), M, B ? B.swing : 50)) note(ev, 2, at(b) + Math.round(n.at * barT), n.len * barT * .9, n.m, VEL(n.lv));
    }
    tracks.push(track(ev));
  }

  // drums
  if(parts.drums){
    const B = beatOf(setup.beat), ev = named(names.drums, 9), step = barT / 16, sw = Math.round((B.swing - 50) / 50 * step);
    for(let b = 0; b < bars; b++){
      if(restIn(setup.drop, b)) continue;
      for(const [i, lane, lv] of B.hits) note(ev, 9, at(b) + i * step + (i % 2 ? sw : 0), step / 2, lane === 'perc1' && TAMB.has(B.id) ? 54 : GM[lane], VEL(lv));
    }
    tracks.push(track(ev));
  }

  // the click: high wood block on accents, low on the rest (quietly inside a beat)
  if(parts.click){
    const ev = named(names.click, 9), cells = setup.cells, cell = barT / cells.length;
    for(let b = 0; b < bars; b++){
      if(restIn(setup.drop, b)) continue;
      cells.forEach((lv, i) => { if(lv) note(ev, 9, at(b) + Math.round(i * cell), Math.min(cell, pulse) / 2, lv === 3 ? 76 : 77, lv === 1 ? 60 : lv === 2 ? 96 : 118); });
    }
    tracks.push(track(ev));
  }

  const head = chunk('MThd', [0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255]);
  const bytes = Uint8Array.from([...head, ...tracks.flat()]);
  return { file: new File([bytes], `BackTrack ${ascii(name)}.mid`, { type:'audio/midi' }), bars, tracks: tracks.length };
}
