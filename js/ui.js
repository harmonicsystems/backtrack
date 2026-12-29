// Everything on screen: readouts, the circle and the four-beat view, the Setup sheet, night mode, the shortcut card.
import { S, TEMPOS, KEYS, keyLabel, keyShort, pcName, ACCS, groove, presetString, deviceTokens, LAB, XRAY, TAP, STUDY, LAYERS, DESK, BREATHS, PHASES, durs, fmtN, breathLabel, patternLabel,
         isClick, meter, noteOf, termFor, PATTERNS, FEELS, patternOk, npace, noiseBreathLine, RAMPS, cells as cellsNow, ramp,
         describe, grooveHome, termLine, PROGS, progOf, progShort, progNote, progEvery, droneLine, chordSteps, stepsString, CHORDS, chordOf, chordSuffix, chordNames, chordNumerals, degName, numeral, hasThird, PMAX, keptList, keptFind, tuningTag, LSCALES, MODES as LMODES, ladderSpans, ladderFits, ladderWords, ladderEvery,
         NCOLORS, NNOTES, NDRONES, droneFollows, noiseDroneLine, TEXTURES, textureOf, noiseName, withLayer, noiseSlope, colorWords, GROOVES, lenLabel, arriveLine, noiseTo, FREQ, droneWord, notesName, toneName,
         programming, partAt, presetLabel, progCode } from './state.js';
import { H, NOTES, TONES, notesPreset, tonePreset, levelsOf, hexOf, harmonicInfo } from './synth.js';
import { cleanName } from './state.js';
import { store as tstore, keepStore, toneNow, resultOf, baseHex, nameOf, hueOf, wordsOf, mineOf, MINE_MAX, drawOrb } from './tones.js';
import { BANDS, eqOf, eqLive, noiseAnalyser } from './noise.js';
import { METERS, meterOf, maxSub, setupOf } from './timeline.js';
import { BEATS, KITS, beatOf, baseBeat, kitOf } from './machine.js';
import { GENRES, EVERY, genreOf, dealInfo } from './shuffle.js';
import { LINES as BASSLINES, BEAT_LINE, lineOf, lineFor } from './bass.js';
import { ARPS, ARATES, AOCTS, arpOf } from './arp.js';
import { midiFile, midiParts } from './midi.js';
import { renderRate, outEqApply, outAnalyser, layerTaps } from './audio.js';
import { OBANDS, OUTS, outEq, outCurve, setOut, setBand, flatten, responseOf, headroom } from './outeq.js';
import { COMPS, ROOMS, DELAYS, PANS, LAYERS as FXLAYERS, TAPE_KNOBS, tapeOn, amountOf } from './fx.js';
import { tapeGrain } from './tapegrain.js';
import { VOWELS, VOICES, voiceOf, vowelOf, vowelSpec, nearest, padOf, LANGS, langOf } from './vowel.js';
import { grid, place } from './grid.js';
import { HINT as CARDHINT, readAddress, cardAddress, keepAddress, cardLink } from './cardputer.js';

export const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export let reduced = calm.matches; calm.addEventListener('change', () => { reduced = calm.matches; });   // read live: it can be switched while the app is open

const go = $('go'), word = $('word'), barno = $('barno'), dotsBox = $('dots'), beats = $('beats'), brow = $('brow'), hint = $('hint'), tempo = $('tempo');
let dots = [], cells = [];   // the beats under the circle and the cells of the big view: rebuilt by layoutBeats()

// ---- sliders: the track wrapper draws the fill (the thumb travels width − 28 px, so fill to its centre) ----
export const fill = el => { const pct = (el.value - el.min) / (el.max - el.min); el.parentElement.style.setProperty('--pct', `calc(14px + (100% - 28px) * ${pct})`); };

// Set text with a short slide in the direction of travel ('fade' cross-fades); no-op when unchanged, instant under reduced motion.
export function swap(el, text, dir){
  if(el.textContent === text) return;
  el.textContent = text;
  if(reduced || !dir) return;
  el.classList.remove('swap-up','swap-down','swap-fade'); void el.offsetWidth;
  el.classList.add(dir === 'fade' ? 'swap-fade' : dir > 0 ? 'swap-up' : 'swap-down');
}

export function initControls(){
  $('nbpat').innerHTML = BREATHS.map(([p, label]) => `<button class="btn" data-np="${p}">${label}</button>`).join('');
  $('ncolors').innerHTML = NCOLORS.map(([c, label]) => `<button class="btn" data-ncolor="${c}">${label}</button>`).join('');
  $('ndrone').innerHTML = NDRONES.map(([d, label]) => `<button class="btn" data-nd="${d}">${label}</button>`).join('');
  $('ntex').innerHTML = TEXTURES.map(([t, label]) => `<button class="btn" data-tex="${t}">${label}</button>`).join('');
  $('ticks').innerHTML = TEMPOS.map(t => `<span data-bpm="${t}">${t}</span>`).join('');
  $('meters').innerHTML = Object.keys(METERS).map(k => `<button class="btn" data-meter="${k}">${meterOf(k).label}</button>`).join('');
  $('mbeat').innerHTML = BEATS.map(b => `<option value="${b.id}">${b.name} · ${b.bpm}</option>`).join('');
  $('mkit').innerHTML = KITS.map(k => `<option value="${k.id}">${k.name}</option>`).join('');
  fillProg();
  const opt = ([c, l]) => `<option value="${c}">${l}</option>`;
  for(const id of ['lscale']) $(id).innerHTML = LSCALES.filter(x => !LMODES.includes(x[0])).map(opt).join('')
    + `<optgroup label="Modes">${LSCALES.filter(x => LMODES.includes(x[0])).map(opt).join('')}</optgroup>`;
  initSynth(); initChords(); initOutEq(); initCardputer();
  for(const [id, list, key] of [['fxc', COMPS, 'fxc'], ['fxr', ROOMS, 'fxr'], ['fxd', DELAYS, 'fxd'], ['fxp', PANS, 'fxp'], ['fxly', FXLAYERS.map(l => [l[1], l[2]]), 'ly'],
      ['fxt', [['0', 'Off'], ...FXLAYERS.map(l => [l[0], l[2]]), ['t', 'Whole track']], 'fxt']])
    $(id).innerHTML = list.map(([v, l]) => `<button class="btn" data-${key}="${v}">${l}</button>`).join('');
  const gopts = GENRES.map(g => `<option value="${g.id}">${g.name}</option>`).join('') + '<option value="">Off</option><option value="@">Shuffle settings…</option>';
  for(const id of ['shufsel', 'bshufsel']) $(id).innerHTML = gopts;
  $('shufg').innerHTML = '<button class="btn" data-g="">Off</button>' + GENRES.map(g => `<button class="btn" data-g="${g.id}">${g.name}</button>`).join('');
  $('bline').innerHTML = '<option value="off">Off · you play it</option><option value="beat">By beat</option>'
    + `<optgroup label="Lines">${BASSLINES.map(l => `<option value="${l.id}">${l.name}</option>`).join('')}</optgroup>`;
  const vgroup = (name, ids) => `<optgroup label="${name}">${ids.map(id => { const v = vowelOf(id); return `<option value="${id}">${v[1]} · ${v[3]}</option>`; }).join('')}</optgroup>`;
  $('gvoice').innerHTML = VOICES.map(v => `<option value="${v[0]}">${v[1]}${v[2] === 'men' && v[3] === 1 ? ' (men’s averages)' : v[2] === 'children' ? ' (children’s averages)' : ''}</option>`).join('');
  $('gvowel').innerHTML = '<option value="0">Off</option><option value="sol">Solfège · each step sung</option><option value="pat">Pattern · your syllables</option>' + vgroup('Front', ['ee', 'ih', 'ay', 'eh', 'ae']) + vgroup('Central', ['uh']) + vgroup('Back', ['ah', 'aw', 'oh', 'uu', 'oo'])
    + LANGS.map(L => `<optgroup label="${L.accent ? L.name + ' English' : L.name}">${L.vowels.map(v => `<option value="${v[0]}">${L.name} ${v[2]} · ${v[3]}</option>`).join('')}</optgroup>`).join('');
  $('apat').innerHTML = '<option value="off">Off</option>' + ARPS.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
  $('arate').innerHTML = ARATES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('aoct').innerHTML = AOCTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('shufmin').innerHTML = EVERY.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $('csub').innerHTML = [1, 2, 3, 4].map(n => `<button class="btn" data-sub="${n}">${n}</button>`).join('');
  $('ramps').innerHTML = RAMPS.map(([r, l]) => `<button class="btn" data-r="${r}">${l}</button>`).join('') + '<button class="btn" data-r="to">Over the session</button>';
  $('tokey').innerHTML = '<option value="">Same key</option>' + KEYS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
  $('tosound').innerHTML = '<option value="">Same</option>' + TEXTURES.map(([id, l]) => `<option value="${id}">${l}</option>`).join('') + NCOLORS.map(([id, l]) => `<option value="${id}">${l} noise</option>`).join('');
  // tick marks on the tempo track, one per groove, where the thumb's centre sits at each stop
  $('tempotrack').insertAdjacentHTML('beforeend', TEMPOS.map((_, k) => `<i style="left:calc(14px + (100% - 28px) * ${k / (TEMPOS.length - 1)})"></i>`).join(''));
  document.querySelectorAll('input[type=range]').forEach(el => { fill(el); el.addEventListener('input', () => fill(el)); });
}

// ---- state → screen. Called after every settings change. ----
let shownBpm = null, gridKey = '', layoutKey = '';
// "Over the session" chosen with nowhere to arrive yet: the row shows so a tempo or key can be picked (not a setting).
let arriveOpen = false;
export const setArriveOpen = v => { arriveOpen = v; };
// live: the tempo you hear under a ramp (Fine already inside it, so no suffix)
// (a ramp's tempo bands are checked against its cap, so the name holds at the live tempo too)
const titleLine = (bpm, live) => `${bpm} bpm` + (!isClick() && +S.fine && !live ? ` ${S.fine > 0 ? '+' : ''}${S.fine}%` : '') + ` · ${describe().long}`;
const metaLine = bpm => `${bpm} bpm · ${describe().long} · ${keyLabel()}`;
// A select showing a value it has no option for (a link's 7-minute session) gets one extra option for it.
function pickOption(sel, value, label){
  let o = [...sel.options].find(x => x.value === value);
  if(!o){ o = sel.querySelector('.extra') || sel.appendChild(Object.assign(document.createElement('option'), { className:'extra' })); o.value = value; o.textContent = label; }
  sel.value = value;
}
// Setup ▸ Groove ▸ Effects: the chips, the levels, and the button that opens it (a dot when anything is on).
// Setup ▸ Shuffle: the genre, how often a new deal comes, and what the deal on screen is (with why it's typical);
// the genre menu beside the Shuffle button (and its twin in the full-screen bar) names the genre.
// the chords by name with their numerals; a long one (the 12-bar blues) by its first four
const chords = () => { const n = chordNames(), r = chordNumerals(); return n.length <= 4 ? `${n.join(' → ')}</b> (${r.join(' – ')}).<b>` : `${n.slice(0, 4).join(' → ')} …`; };
function renderShuffle(){
  document.querySelectorAll('#shufg [data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === S.shuf));
  $('shufmin').value = S.shufmin; $('shufmin').disabled = $('shufdeal').disabled = !genreOf(S.shuf);
  const G = genreOf(S.shuf), lab = G ? G.short : 'Genre';
  document.querySelectorAll('.shufshow').forEach(e => { if(e.textContent !== lab) e.textContent = lab; });
  for(const id of ['shufsel', 'bshufsel']) if($(id).value !== (G ? S.shuf : '')) $(id).value = G ? S.shuf : '';
  const I = dealInfo(S), B = beatOf(S.beat);
  const html = !G ? '<p>Choose a genre. Each deal is a groove you didn’t pick, from what that genre usually plays; a new one comes in on a bar line every few minutes, like the next song on a playlist.</p>'
    : !I.inDeck || S.mode !== 'groove' ? `<p>${G.listen}</p><p>Tap <b>Deal now</b>, or Shuffle beside Setup, for a ${G.name.toLowerCase()} groove.</p>`
    : `<p><b>${B.name}</b> at ${S.bpm} on the ${kitOf(S.kit).name}. ${B.note}</p><p><b>${chords()}</b> ${I.prog}</p><p>${G.listen}</p>`;
  const el = $('shufnow'); if(el.dataset.html !== html){ el.dataset.html = html; el.innerHTML = html; }
}
// which layer's reverb and echo levels Setup ▸ Effects shows (the Desk's widgets each show their own)
let fxly = 'beat';
export const fxLayer = id => id ? (fxly = id) : fxly;
// The layers that sound now, and what the tape is on, in words.
const layerOn = l => ({ s: S.bass !== 'off', a: S.arp !== 'off', n: S.nlay === '1', d: S.wash === 'on' }[l] ?? true);
export const amountsLine = k => FXLAYERS.filter(l => layerOn(l[0]) && amountOf(S, l[1], k) > 0).map(l => `${l[2]} ${amountOf(S, l[1], k)}`).join(' · ');
export function tapeWords(){
  if(S.fxt === '0') return '';
  if(S.fxt === 't') return 'on the whole track' + (S.fxtl ? ' with ' + FXLAYERS.filter(l => S.fxtl.includes(l[0])).map(l => l[2].toLowerCase()).join(' and ') : '');
  const on = FXLAYERS.filter(l => tapeOn(S).includes(l[0])), now = on.filter(l => layerOn(l[0])), w = (now.length ? now : on).map(l => l[2].toLowerCase());
  return 'on the ' + (w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w[0]);
}
function renderFx(){
  document.querySelectorAll('#fxly [data-ly]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ly === fxly));
  for(const k of ['fxc', 'fxr', 'fxd']) document.querySelectorAll(`#${k} [data-${k}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[k] === S[k]));
  for(const [k, e] of [['fxrl', 'r'], ['fxdl', 'e']]){ const v = String(amountOf(S, fxly, e)); if($(k).value !== v) $(k).value = v; $(k + 'out').textContent = v; }
  const on = [S.fxc !== '0' && (COMPS.find(c => c[0] === S.fxc) || [])[1] + ' compression', S.fxr !== '0' && (S.fxr === 'hall' ? 'Hall' : 'Room') + ' reverb',
              S.fxd !== '0' && (DELAYS.find(c => c[0] === S.fxd) || [])[1] + ' echo', S.fxt !== '0' && 'tape ' + tapeWords()].filter(Boolean);
  const label = `${on.length ? '<span class="dot" aria-hidden="true"></span>' : ''}Effects <span aria-hidden="true">›</span>`;
  const b = $('gfx'); if(b.dataset.label !== label){ b.dataset.label = label; b.innerHTML = label; }
  b.setAttribute('aria-label', 'Effects: ' + (on.length ? on.join(', ') : 'off'));
}
// Setup ▸ Bass (from the Groove panel's level row, or Shuffle): the line, its level, what it plays, drawn as one bar of
// sixteenths with each note's chord tone (R root, 5, O octave …), and the button beside the Drums level.
const BASS_WORD = { R:'R', r:'r', O:'8', o:'8', 5:'5', 3:'3', 7:'7', 6:'6', N:'→', A:'↗' };
function renderBass(){
  const L = lineFor(S), byBeat = S.bass === 'beat';
  if($('bline').value !== S.bass) $('bline').value = S.bass;
  $('bline').querySelector('[value="beat"]').textContent = 'By beat' + (S.beat ? ` · ${lineOf(BEAT_LINE[baseBeat(S.beat)] || 'plain').name}` : ' · Plain');
  if($('bvol').value !== S.bvol) $('bvol').value = S.bvol; $('bvolout').textContent = Math.round(S.bvol * 100);
  $('bvol').disabled = !L;
  const bars = L ? (L.steps.length > 16 ? [L.steps.slice(0, 16), L.steps.slice(16)] : [L.steps]) : [];
  const grid = bars.map(b => `<div class="bsteps" aria-hidden="true">${[...b].map((c, i) => `<i class="${c === '.' ? '' : 'on'}${i % 4 ? '' : ' beat'}">${BASS_WORD[c] || ''}</i>`).join('')}</div>`).join('');
  const html = !L ? '<p>No bass: the part is yours. Choose a line to hear one under the drums, following the chords.</p>'
    : `${grid}<p><b>${L.name}</b>${byBeat ? (S.beat ? (beatOf(S.beat).name === L.name ? ', the beat’s usual line' : `, the usual line for ${beatOf(S.beat).name}`) : ' (drum loops and the click get Plain)') : ''}. ${L.note}</p>`
      + '<p>R the chord’s root, 8 its octave, 3 5 7 its other tones, → the next chord’s root early, ↗ a step into it.</p>';
  const el = $('bassnote'); if(el.dataset.html !== html){ el.dataset.html = html; el.innerHTML = html; }
  const label = `${L ? '<span class="dot" aria-hidden="true"></span>' : ''}Bass <span aria-hidden="true">›</span>`;
  const b = $('gbass'); if(b.dataset.label !== label){ b.dataset.label = label; b.innerHTML = label; }
  b.setAttribute('aria-label', 'Bass: ' + (L ? L.name : 'off'));
}
// Setup ▸ Drone ▸ Motion: the pan, and the way to Tape; its button beside the Drone level.
function renderMotion(){
  document.querySelectorAll('#fxp [data-fxp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fxp === S.fxp));
  if($('fxpw').value !== S.fxpw) $('fxpw').value = S.fxpw; $('fxpwout').textContent = S.fxpw;
  const pn = (PANS.find(c => c[0] === S.fxp) || [])[1];
  const A = arpOf(S.arp);
  for(const k of ['apat', 'arate', 'aoct']){ const v = k === 'apat' ? S.arp : S[k]; if($(k).value !== v) $(k).value = v; }
  $('arate').disabled = $('aoct').disabled = $('avol').disabled = !A;
  if($('avol').value !== S.avol) $('avol').value = S.avol; $('avolout').textContent = Math.round(S.avol * 100);
  const an = A ? A.note : 'Off: the drone holds its chord. An arpeggio plays the chord’s notes one by one over it, on the same chords as the bass.';
  if($('arpnote').textContent !== an) $('arpnote').textContent = an;
  const on = [A && `arpeggio ${A.name.toLowerCase()}`, S.fxp !== '0' && `pan a side each ${pn.toLowerCase()}`, /[da]/.test(tapeOn(S)) && S.fxt !== 't' && 'tape'].filter(Boolean);
  const label = `${on.length ? '<span class="dot" aria-hidden="true"></span>' : ''}${A ? 'Arp · ' : ''}Motion <span aria-hidden="true">›</span>`;
  const b = $('gmo'); if(b.dataset.label !== label){ b.dataset.label = label; b.innerHTML = label; }
  b.setAttribute('aria-label', 'Drone motion: ' + (on.length ? on.join(', ') : 'off'));
  const note = S.fxp !== '0' ? 'The drone reaches a side on each line.' : 'Pan moves the drone side to side in time with the bars.';
  if($('dmonote').textContent !== note) $('dmonote').textContent = note;
}
// Setup ▸ Tape (from Effects or Motion): where it's on, the five amounts, and the two buttons that open it.
const TAPE_NOTE = { fxth:'Hiss: the tape’s own noise, under everything.', fxtw:'Wow: a slow wander in pitch, like a reel that isn’t quite round.',
  fxtf:'Flutter: a fast shimmer in pitch from the capstan and the rollers.', fxts:'Saturation: the peaks rounded off, with a little warmth added.',
  fxta:'Age: the highs worn away, and now and then a short dropout.' };
let tapeTouched = 'fxth';
export const tapeKnob = k => { tapeTouched = k; };
function renderTape(){
  document.querySelectorAll('#fxt [data-fxt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fxt === S.fxt && !'da'.includes(S.fxt) || '0t'.indexOf(b.dataset.fxt) < 0 && tapeOn(S).includes(b.dataset.fxt)));
  for(const [k] of TAPE_KNOBS){ if($(k).value !== S[k]) $(k).value = S[k]; $(k + 'out').textContent = S[k]; }
  const where = tapeWords();
  const dot = '<span class="dot" aria-hidden="true"></span>';
  const link = where ? `${dot}Tape ${where} <span aria-hidden="true">›</span>` : 'Tape <span aria-hidden="true">›</span>';
  for(const b of document.querySelectorAll('[data-opens="tape"]')){
    const l = b.classList.contains('tapebtn') ? `<span>${where ? dot : ''}Tape${where ? ' ' + where : ''}</span><span aria-hidden="true">›</span>` : link;
    if(b.dataset.label !== l){ b.dataset.label = l; b.innerHTML = l; }
    b.setAttribute('aria-label', 'Tape: ' + (where || 'off'));
  }
  const note = !where ? 'Hiss, wow, flutter, saturation and age, on any layer or on the whole track. The click stays clean.'
    : TAPE_NOTE[tapeTouched] + (S.fxt === 't' ? ' On the drums and the drone; bass and noise only when you add them.' : '');
  if($('tapenote').textContent !== note) $('tapenote').textContent = note;
  tapeGrain($('tapegrain'), S.mode === 'groove' && where ? { where: S.fxt, hiss: +S.fxth / 100, wow: +S.fxtw / 100, flut: +S.fxtf / 100, sat: +S.fxts / 100, age: +S.fxta / 100 } : null);
}
// The tuning menu (Drone; Layers and the Desk copy it): the three standard A's, plus the one matched to your
// instrument (Setup ▸ Sing ▸ Tune A to it) once there is one.
function tuningMenus(){
  for(const id of ['ga4']){
    const sel = $(id); let o = sel.querySelector('option[data-mine]');
    if(!S.a4mine){ if(o) o.remove(); continue; }
    if(!o){ o = document.createElement('option'); o.dataset.mine = ''; sel.append(o); }
    if(o.value !== S.a4mine){ o.value = S.a4mine; o.textContent = `A = ${S.a4mine} · matched`; }
  }
}
// Setup ▸ Drone ▸ Vowel: the menu, with a line for a place on the Desk's pad when that's what plays, and its formants.
export const vowelWords = () => {
  const sp = vowelSpec({ ...S, mode:'groove' });
  if(!sp) return { line:'Off: the drone as it is. A vowel puts a mouth around it: formants that pick out its harmonics.', tag:'' };
  if(sp.pat) return { line: `Sung ${sp.per === 's' ? 'one a step of the drone' : 'one a beat'}, round and round: the consonant before, the vowel on it.`, tag: 'sung ' + sp.syls.split(' ').slice(0, 3).join(' ') + (sp.syls.split(' ').length > 3 ? ' …' : '') };
  if(sp.sol) return { line: 'Each step sings its syllable: the consonant before the beat, the vowel on it (Re = /ɹ/ gliding into /e/).'
    + (progCode(S) === 'off' ? ' Choose a ladder or chords in Moves for more than Do.' : ''), tag:'solfège' };
  const [f1, f2, f3] = sp.f, v = vowelOf(S.vowel), near = v ? null : nearest(...padOf(f1, f2)).v;
  const who = voiceOf(S.voice)[1].toLowerCase();
  const lang = w => w.lang ? langOf(w.lang).name + ' ' : '';
  const est = v && v.lang && v.length <= 7 && voiceOf(S.voice)[2] !== 'men' ? ' (from the men’s)' : '';   // a British Isles accent has men's measurements only
  return { line: (v ? `${lang(v)}/${v[2]}/ as in ${v[3]}, ${who}${est}: ` : `Between vowels, nearest ${lang(near)}/${near[2]}/ (${near[3]}): `) + `F1 ${f1} · F2 ${f2} · F3 ${f3} Hz`,
           tag: 'vowel ' + (v ? v[1] : 'near ' + near[1]) };
};
function renderVowel(){
  const sel = $('gvowel'); let x = sel.querySelector('option[value="x"]');
  if(S.vowel === 'x' && !x){ x = document.createElement('option'); x.value = 'x'; sel.append(x); }
  if(S.vowel !== 'x' && x){ x.remove(); x = null; }
  if(x){ const [f1, f2] = S.vf.split('.'); x.textContent = `From the pad: ${f1} · ${f2} Hz`; }
  if(sel.value !== S.vowel) sel.value = S.vowel;
  const vs = $('gvoice'), vo = voiceOf(S.voice); if(vs.value !== vo[0]) vs.value = vo[0];
  if(vs.previousElementSibling.textContent !== vo[1].toLowerCase()){ vs.previousElementSibling.textContent = vo[1].toLowerCase(); vs.setAttribute('aria-label', `Voice: ${vo[1]}`); }
  const t = vowelWords().line; if($('gvnote').textContent !== t) $('gvnote').textContent = t;
  const pat = S.vowel === 'pat'; $('gvnote').hidden = pat; $('gvpatf').hidden = !pat;   // your syllables take the note's place (no height added)
  if(pat){ const f = $('gvpat'); if(document.activeElement !== f && f.value !== S.vpat) f.value = S.vpat;
    const per = $('gvper'); if(per.value !== S.vper) per.value = S.vper;
    const w = S.vper === 's' ? 'a step' : 'a beat'; if(per.previousElementSibling.textContent !== w) per.previousElementSibling.textContent = w;
    f.setAttribute('aria-label', `Syllables, one ${w}`); }
}
export function render(){
  renderFx(); renderMotion(); renderVowel(); renderTape(); renderShuffle(); renderBass();
  const k = keyLabel(), click = isClick(), M = meter(), g = groove(), gi = TEMPOS.indexOf(S.bpm), noise = S.mode === 'noise';
  const d = describe(), genre = d.long, classical = termLine(click ? termFor(S.bpm).name : g[2]);
  const brOn = noise && S.nbr ? 'on' : '';                            // Noise breathing: the breath's curve, pictures and View row
  if(document.body.dataset.mode !== S.mode || (document.body.dataset.breath || '') !== brOn){ document.body.dataset.mode = S.mode; document.body.dataset.breath = brOn; syncTabs(); }
  const snd = S.sound === 'click' && S.beat ? 'machine' : S.sound;   // the Sound switch: Drums | Click | Machine (a beat on the click's timeline)
  document.body.dataset.sound = snd;
  document.querySelectorAll('#modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode));
  if(go.dataset.running !== 'true') go.setAttribute('aria-label', 'Start');
  // controls follow the state (links and restores change it without touching them)
  if(gi >= 0) tempo.value = gi; $('bpmfree').value = S.bpm;
  for(const id of ['bars','countin','fine','dvol','key','wvol','drop','cvol','count','prog','pbars','nvol','ndvol','nlay','nwave','nswell','kstep','sync','snudge']) $(id).value = S[id];
  fillProg(); $('prog').value = S.prog === 'x' && S.pname && keptFind(S.pname) ? '~' + keptFind(S.pname).n : S.prog;   // (after the menu is rebuilt) one of yours shows by its name
  const synth = S.dsrc === 'synth';                                // Groove's Drone menu: Wash · Synth · Off
  $('wash').value = S.wash === 'off' ? 'off' : S.dsrc;
  renderSynth(); renderChords();
  // Noise: the color and texture chips, the EQ, the timer (a link's other minutes get their own menu line)
  const tex = textureOf();
  document.querySelectorAll('#ncolors [data-ncolor]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ncolor === S.ncolor));
  document.querySelectorAll('#ntex [data-tex]').forEach(b => b.setAttribute('aria-pressed', !!tex && b.dataset.tex === tex[0]));
  eqOf().forEach((db, i) => { $('neq' + i).value = db; $('neq' + i + 'out').textContent = (db > 0 ? '+' : '') + db; });
  $('nvolout').textContent = Math.round(S.nvol * 100); $('nswellout').textContent = S.nswell; $('nswell').disabled = npace() === 'still';
  // Pace: Still · Waves · Breath; the waves' period, or the breath's pattern, cues and hum
  const pace = npace();
  document.querySelectorAll('#npace [data-pace]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pace === pace));
  $('npwaves').hidden = pace !== 'waves'; $('npbreath').hidden = pace !== 'breath';
  if(pace === 'breath'){
    document.querySelectorAll('#nbpat [data-np]').forEach(b => b.setAttribute('aria-pressed', b.dataset.np === S.nbr));
    durs(S.nbr).forEach((v, i) => { const f = $('nbd' + i); if(document.activeElement !== f) f.value = fmtN(v); });
    $('ncue').value = S.ncue; $('nhum').value = S.nhum;
  }
  $('npnote').textContent = pace === 'breath' ? 'Seconds in · hold · out · hold. Cues: octave in, fifth to hold, root out.'
    : pace === 'waves' ? 'A slow swell in level and brightness, each wave a little different, like surf. Depth is how far it ebbs between waves.' : 'The noise holds one level and brightness.';
  if(pace === 'breath') drawCurve(durs(S.nbr));
  $('nnote').textContent = +S.nmix ? `${colorWords()}: between the two, set on the Desk’s Sound pad. A color here takes it back to one.` : NNOTES[S.ncolor];
  // the drone under the noise: its feel, key and level; the note says what it does (and that it waits for waves)
  document.querySelectorAll('#ndrone [data-nd]').forEach(b => b.setAttribute('aria-pressed', b.dataset.nd === S.ndrone));
  $('nkey').value = S.key; $('ndvolout').textContent = Math.round(S.ndvol * 100);
  $('nkey').disabled = $('ndvol').disabled = S.ndrone === 'off';
  $('ndnote').textContent = S.nbr && droneFollows() ? (S.ndrone === 'with' ? 'Breathing, the drone rises and brightens with each in-breath and sinks on the out-breath.' : 'Breathing, the drone comes up as you breathe out and tucks under as you breathe in.')
    : (NDRONES.find(d => d[0] === S.ndrone) || NDRONES[0])[2] + (droneFollows() && S.nwave === '0' ? ' Waves are off, so for now it stays steady.' : '');
  // the session length: minutes or loops (Groove), or a time of day (the time field shows beside the menu)
  const at = S.len[0] === '@';
  for(const [sel, f, inp, row] of [['len', 'lenatf', 'lenat', 'lenrow'], ['nlen', 'nlenatf', 'nlenat', null]]){
    $(f).hidden = !at; if(row){ $(row).classList.toggle('two', !at); $(row).classList.toggle('three', at); }
    if(at){ $(sel).value = '@'; $(inp).value = S.len.slice(1); }
  }
  if(noise && !at) pickOption($('nlen'), S.len, `${S.len} min`);
  // where a Noise timer arrives
  for(const id of ['tosound', 'towave', 'toswell']) $(id).value = S[id];
  const nto = noiseTo();
  $('nronote').textContent = nto && S.len !== '0' ? `${noiseName()} → ${nto.line} over ${S.len[0] === '@' ? 'the timer, ' + lenLabel() : S.len + ' min'}, then the fade.`
    : nto ? 'Set the timer above and the sound moves there over it.' : 'Each field keeps the sound as it is unless you pick where it goes.';
  const prog = progOf(S.prog), GV = S.mode === 'groove' ? S : { ...S, mode:'groove' }; $('pbarsf').hidden = prog[0] === 'off' || !!prog[3];   // the blues keeps its own timing
  $('prognote').textContent = progNote(GV); $('prognote').hidden = prog[0] === 'off' || prog[0] === 'ld' || prog[0] === 'x';   // (a ladder's own menus say it, and the panel has no room for both; Custom has its button)
  // the ladder (Groove's Moves): the spans the scale has a note for; one the Wash can't climb says so
  $('ladf').hidden = prog[0] !== 'ld';
  const spans = ladderSpans().map(x => `<option value="${x[0]}">${x[1]}${ladderFits({ ...S, lspan:x[0] }) ? '' : ' · Synth'}</option>`).join('');
  for(const id of ['lspan']){ const el = $(id); if(el.dataset.html !== spans){ el.dataset.html = spans; el.innerHTML = spans; } el.value = S.lspan; }
  $('lscale').value = S.lscale;
  tuningMenus();
  accNames();
  $('ga4').value = S.a4;                                            // the tuning: one setting, for every mode
  // sound, meter and grouping
  document.querySelectorAll('#soundsw [data-sound]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sound === snd));
  if(S.beat){ $('mbeat').value = beatOf(S.beat).base; $('mkit').value = kitOf(S.kit).id; }   // (the beat's note shows on the Click panel, as a feel's does)
  document.querySelectorAll('#meters [data-meter]').forEach(b => b.setAttribute('aria-pressed', b.dataset.meter === String(M.top)));
  const gs = $('groups'), gkey = M.top + '/' + M.group; gs.hidden = !click || M.choices.length < 2;
  if(gs.dataset.key !== gkey){ gs.dataset.key = gkey; gs.innerHTML = M.choices.map(c => `<button class="btn" data-group="${c}" aria-pressed="${c === M.group}">${[...c].join('+')}</button>`).join(''); }
  $('meternote').textContent = !click ? '' : M.compound ? `In ${M.label} the bpm is the ${M.unit === 3 ? 'dotted quarter' : 'quarter'}: ♪ = ${S.bpm * M.unit}.` : M.choices.length > 1 ? `Accents fall on ${M.glabel}.` : '';
  $('bpmnote').textContent = click ? ' ' + noteOf(M) : '';
  // the click pattern and the custom grid (laid out only in Groove mode: the panel's height counts in every mode)
  const groove_ = S.mode === 'groove';
  // the menu holds only what this meter offers (rebuilt, not hidden: iOS pickers show hidden options), the feels in their own group
  const cpat = $('cpat'), pk = `${M.top}/${M.compound}`;
  if(cpat.dataset.key !== pk){
    cpat.dataset.key = pk;
    const opt = ([c, x4, x8]) => `<option value="${c}">${M.compound ? x8 : x4}</option>`, ok = PATTERNS.filter(p => patternOk(p[0], M));
    const feels = ok.filter(p => FEELS.includes(p[0]));
    cpat.innerHTML = ok.filter(p => !FEELS.includes(p[0])).map(opt).join('') + (feels.length ? `<optgroup label="Feels">${feels.map(opt).join('')}</optgroup>` : '');
  }
  cpat.value = S.click;
  $('cnote').textContent = d.note || (click && d.silent ? 'Silent: the beats keep time on screen only.' : 'Accents are the brighter click. The count shows in the big beats: turn the phone sideways, or use night mode.');
  $('cnote').hidden = S.click === 'c';
  $('custom').hidden = !(groove_ && S.click === 'c');
  document.querySelectorAll('#csub [data-sub]').forEach(b => { b.hidden = +b.dataset.sub > maxSub(M, 4); b.setAttribute('aria-pressed', b.dataset.sub === S.csub); });
  const ck = `${M.top}/${M.group}/${S.csub}/${S.cells}/${S.click}/${groove_}`; if(ck !== gridKey){ gridKey = ck; renderGrid(M); }
  // the ramp, or where the session arrives (a glide to a tempo, a walk to a key, over the session length)
  const r = ramp(), cap = $('rampcap'), maxCap = click ? 240 : Math.round(S.bpm * 1.08 / (1 + (+S.fine || 0) / 100)), arr = !r && !!(S.tobpm || S.tokey || arriveOpen);
  document.querySelectorAll('#ramps [data-r]').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === 'to' ? arr : r ? b.dataset.r === `${r.step}-${r.every}` : !arr && b.dataset.r === '0'));
  cap.min = S.bpm + 1; cap.max = Math.max(S.bpm + 1, maxCap); cap.value = r ? r.cap : Math.min(maxCap, S.bpm + 20); $('rampcapout').textContent = cap.value;
  $('caprow').hidden = !(groove_ && r); $('arriverow').hidden = !(groove_ && arr); $('rampnote').hidden = !(groove_ && (r || arr));
  if(r) $('rampnote').textContent = click ? `${S.bpm} → ${r.cap} bpm over ${Math.ceil((r.cap - S.bpm) / r.step) * r.every} bars.` : `The grooves stretch at most 8 % (Fine included): up to ${maxCap} bpm.`;
  else if(arr) $('rampnote').textContent = !(S.tobpm || S.tokey) ? 'Pick where the session arrives.'   // (one line: the panel's height counts)
    : S.len === '0' ? 'Set a Session length above to move there.'
    : `${S.tobpm ? `${S.bpm} → ${S.tobpm} bpm` : ''}${S.tobpm && S.tokey ? ' and ' : ''}${S.tokey ? `${k} → ${keyLabel(S.tokey)}${S.tobpm ? '' : ', a half step at a time,'}` : ''} ${S.len[0] === '@' ? 'by ' + lenLabel().replace('until ', '') : 'over ' + lenLabel()}.`;
  const tob = $('tobpm'), tk = click ? 'click' : 'drums';
  if(tob.dataset.key !== tk){ tob.dataset.key = tk; tob.innerHTML = '<option value="">Same tempo</option>' + (click ? Array.from({ length:51 }, (_, i) => 40 + i * 4).map(v => `<option value="${v}">${v} bpm</option>`).join('')
    : GROOVES.map(([t, g]) => `<option value="${t}">${t} · ${g}</option>`).join('')); }
  pickOption(tob, S.tobpm, `${S.tobpm} bpm`); $('tokey').value = S.tokey;
  // the session length (a link can carry a count the menus don't offer: it gets its own line)
  if(!at) pickOption($('len'), S.len, lenLabel());
  document.querySelectorAll('input[type=range]').forEach(fill);

  $('code').textContent = noise ? noiseName() + (S.len !== '0' ? ` · ${lenLabel()}` : '') : S.beat ? `${S.bpm} bpm · ${describe().short} · ${k}` : click ? `${S.bpm} bpm · ${M.label} · ${k}` : `${S.bpm} bpm · ${k}`;
  $('countwrap').hidden = noise;
  const preset = presetString();
  $('hashview').textContent = '?p=' + preset;
  audSync(); cardSync(preset);
  clearTimeout(urlTimer); urlTimer = setTimeout(writeUrl, 250);   // (a volume slider updates many times a second; Safari limits replaceState)
  homeScreen(preset);
  renderGlance(); renderProg();

  const dir = shownBpm == null ? 0 : Math.sign(S.bpm - shownBpm); shownBpm = S.bpm;
  swap($('bpmnow'), String(S.bpm), dir); swap($('genrenow'), genre, dir); swap($('classnow'), classical, dir);
  document.querySelectorAll('#ticks span').forEach(t => t.classList.toggle('on', +t.dataset.bpm === S.bpm));
  if(noise){
    swap($('ptitle'), noiseName(), 'fade');
    swap($('partist'), (S.nbr ? noiseBreathLine().replace(/^./, c => c.toUpperCase()) : S.nwave !== '0' ? `Waves every ${S.nwave} s` : 'Steady') + (S.len !== '0' ? (at ? ` · ${lenLabel()}` : ` · ${S.len} min timer`) : '') + (nto && S.len !== '0' ? ` · to ${nto.line}` : '') + (S.ndrone !== 'off' ? ' · ' + noiseDroneLine().replace(' · with', ' with').replace(' · between', ' between') : ''), 'fade');
    setMeta(noiseName());
  } else {
    swap($('ptitle'), titleLine(S.bpm), 'fade');
    const [on, off] = S.drop.split('-').map(Number);
    swap($('partist'), withLayer(S.wash === 'on' ? droneLine(S, k) + tuningTag() : click ? (d.silent ? 'Screen only' : 'Click only') : 'Drums only') + (on ? ` · ${on} on / ${off} off` : '') + (S.len !== '0' && arriveLine() ? ` · ${arriveLine()}` : ''), 'fade');
    setMeta(metaLine(S.bpm));
  }
  $('fineout').textContent = (S.fine > 0 ? '+' : '') + S.fine + '%';
  $('dvolout').textContent = Math.round(S.dvol * 100); $('wvolout').textContent = Math.round(S.wvol * 100); $('cvolout').textContent = Math.round(S.cvol * 100);
 
  const lk = `${M.top}/${M.group}/${cellsNow().sub}/${S.count}`; if(lk !== layoutKey){ layoutKey = lk; layoutBeats(); }
}
// The address bar is the setup: ?p=preset, then &d= the phone's own settings as a starting point for a new shortcut or
// a first-time listener (state.js deviceTokens, plus the View's), then the lab and x-ray flags, which ride along too.
let urlTimer = 0, urlShown = '', viewTokens = () => [];
export const setViewTokens = f => { viewTokens = f; };
export const viewTokensNow = () => viewTokens();   // (the usage log diffs them)
export function writeUrl(){
  clearTimeout(urlTimer);
  const d = [...deviceTokens(), ...viewTokens()].join('/'), url = '?p=' + presetString() + (d ? '&d=' + d : '') + (LAB ? '&lab' : '') + (XRAY ? '&xray' : '') + (TAP ? '&tap' : '') + (STUDY ? '&feel' : '') + (LAYERS ? '&layers' : '') + (DESK ? '&desk' : '');
  // (urlShown: a name with an accent reads back percent-encoded, so the address alone can't say it's already there)
  if((location.search !== url && urlShown !== url) || location.hash) try{ history.replaceState(null, '', url); urlShown = url; }catch(e){}   // refused inside sandboxed viewers (about:srcdoc)
}
// The link to send someone: the setup and your settings as a starting point, without the lab or x-ray flags.
export function shareUrl(){
  writeUrl();
  const u = new URL(location.href);
  for(const flag of ['lab','xray','tap','feel','layers','desk']) u.searchParams.delete(flag);
  u.hash = '';
  return u.toString().replace(/%2F/g, '/').replace(/%7E/g, '~');
}
// ---- Setup ▸ Programming: Off | On, and the three parts of the day, each with its start time, what it plays, and
//      "Use this setup" (the setup on screen becomes that part). The part the clock is in now is marked. ----
const labelCache = new Map();
const partLabel = p => { if(!labelCache.has(p)) labelCache.set(p, presetLabel(p) || 'Not a Groove setup'); return labelCache.get(p); };
export function partName(i){ const x = programming().parts[i]; return x ? x.name : ''; }
export function partText(i){ const x = programming().parts[i]; return x ? partLabel(x.p) + (x.noise ? ' · then Noise' : '') : ''; }
let progShown = '';
export function renderProg(){
  const pg = programming(), now = partAt(), cur = presetString('groove');
  gput('gv-prog', pg.on ? gcell(gword('On'), `now: ${pg.parts[now].name.toLowerCase()}`) : gcell(gword('Off'), 'morning · drive · sleep'));
  for(const b of $('pgon').children) b.setAttribute('aria-pressed', String((b.dataset.on === '1') === pg.on));
  quietRows();
  const key = JSON.stringify([pg.parts, now, cur, S.mode]); if(key === progShown) return; progShown = key;
  const box = $('pgparts'), focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  box.innerHTML = pg.parts.map((x, i) => `<div class="pgpart">
    <b>${x.name}${i === now ? '<small>now</small>' : ''}</b><input type="time" value="${x.at}" data-i="${i}" data-k="t${i}" aria-label="${x.name} starts at">
    <span class="schint">${partText(i)}</span><button class="btn" data-use="${i}" data-k="u${i}"${x.p === cur || S.mode !== 'groove' ? ' disabled' : ''}>${x.p === cur ? 'Showing' : 'Use current'}</button></div>`).join('');
  if(focus){ const el = box.querySelector(`[data-k="${focus}"]`); if(el) el.focus({ preventScroll:true }); }
}
// ---- the glance list (Setup's home): every section's current values, drawn small, the number as a caption ----
const glanceShown = new Map();
const gput = (id, html) => { if(glanceShown.get(id) !== html){ glanceShown.set(id, html); $(id).innerHTML = html; } };
const gcell = (top, cap) => `<span class="gc"><span class="gt">${top}</span><small>${cap}</small></span>`;
const gbar = v => `<i class="gbar"><i style="width:${Math.round(v * 100)}%"></i></i>`;
const gnum = n => `<b>${n}</b>`, gword = w => `<span class="w">${w}</span>`, gbadge = t => `<i class="gbadge">${t}</i>`;
const pct = v => Math.round(v * 100);
let viewText = ['', '', []];   // what the View row says, from viewer.js (the View setting lives there)
export function glanceView(name, cap, tags = []){ viewText = [name, cap, tags]; renderGlance(); }
// Tags: a row's settings that aren't at their defaults, one small pill each, on a line of their own under the row's
// values. Nothing changed, no line, so a row only grows when it has something to say.
const gtags = a => (a = a.filter(Boolean)).length ? `<span class="gtags">${a.map(t => `<i>${t}</i>`).join('')}</span>` : '';
const lvl = v => v === '30' ? '' : ' ' + v;                          // an effect's level, left out at its default 30
const ACCTAG = { sharp:'♯ names', flat:'♭ names', both:'♯/♭ names' }, PANTAG = { 2:'pans every 2 bars', 1:'pans every bar', b:'pans every beat' };
const glanceHooks = { load(){}, async sessions(){ return []; } };
export const setGlanceHooks = h => Object.assign(glanceHooks, h);
function renderGlance(){
  const k = keyLabel(), click = isClick(), M = meter(), noise = S.mode === 'noise', synth = S.dsrc === 'synth';
  if(noise){
    // Noise: the color (its icon) and texture, the level; the EQ's shape; the waves; the timer
    const tex = textureOf(), color = colorWords(), eq = eqOf();
    gput('gv-nsound', `<img class="gtile" src="icons/n/${S.ncolor}.png" alt="">` + gcell(gword(tex ? tex[1] : color), tex ? color.toLowerCase() + ' noise' : 'noise')
      + gcell(gbar(+S.nvol), `level ${pct(+S.nvol)}`));
    const marks = eq.map((db, i) => [db, BANDS[i][2]]).filter(([db]) => db).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).slice(0, 2)
      .map(([db, l]) => `${l === 'Low' ? 'lows' : l === 'High' ? 'highs' : l} ${db > 0 ? '+' : '−'}${Math.abs(db)}`);
    gput('gv-ndrone', S.ndrone === 'off' ? gcell(gword('Off'), 'noise alone') : gcell(gbadge(k), (NDRONES.find(d => d[0] === S.ndrone) || NDRONES[0])[1].toLowerCase() + (S.a4 === '440' ? '' : ` · A ${S.a4}`)) + gcell(gbar(+S.ndvol), `wash ${pct(+S.ndvol)}`));
    gput('gv-neq', gcell(gword(marks.length ? 'Shaped' : 'Flat'), marks.length ? marks.join(' · ') : 'no EQ'));
    gput('gv-nwave', S.nbr ? gcell(gnum(patternLabel(S.nbr)), `breath · ${S.ncue === 'count' ? 'counts' : S.ncue === 'off' ? 'no cues' : 'cues'}${S.nhum === '1' ? ' · hum' : ''} · depth ${S.nswell}`)
      : S.nwave === '0' ? gcell(gword('Still'), 'steady') : gcell(gnum(S.nwave) + gword('s'), `waves · depth ${S.nswell}`));
    const nto = noiseTo(), at = S.len[0] === '@';
    gput('gv-ntimer', S.len === '0' ? gcell(gword('Off'), 'no timer') : gcell(at ? gword(lenLabel().replace('until ', '')) : '<i class="gring"></i>' + gnum(S.len), (at ? 'ends' : 'min') + (nto ? ` · to ${nto.name || 'other waves'}` : ' · fades out')));
  } else {
    // Groove: the tempo (its stop on the seven-groove scale when the drums play), the drums' level
    const scale = `<i class="gscale">${TEMPOS.map(t => `<i${t === S.bpm ? ' class="on"' : ''}></i>`).join('')}</i>`;
    gput('gv-groove', gcell(gnum(S.bpm) + (click ? '' : scale), `bpm · ${describe().long}`)
      + (S.beat ? gcell(gbar(+S.dvol), `${kitOf(S.kit).name} ${pct(+S.dvol)}`) : click ? '' : gcell(gbar(+S.dvol), `drums ${pct(+S.dvol)}`))
      + gtags([+S.fine && `fine ${+S.fine > 0 ? '+' : '−'}${Math.abs(+S.fine)}%`, S.fxc !== '0' && `comp ${COMPS.find(c => c[0] === S.fxc)[1].toLowerCase()}`,
        S.fxr !== '0' && `${S.fxr}${lvl(S.fxrl)}`, S.fxd !== '0' && `echo ${DELAYS.find(d => d[0] === S.fxd)[1].toLowerCase()}${lvl(S.fxdl)}`, S.fxt === 't' ? 'tape on the track' : /[bsn]/.test(tapeOn(S)) && 'tape ' + tapeWords(), lineFor(S) && `bass ${lineFor(S).name.toLowerCase()}`, genreOf(S.shuf) && `shuffle ${genreOf(S.shuf).short.toLowerCase()}`]));
    // Click: one bar of the pattern as dots (accent · beat · quiet subdivision · off), the click's level
    const c = cellsNow(), p = PATTERNS.find(x => x[0] === S.click) || PATTERNS[0], label = (M.compound && p[2]) || p[1];
    const dots = `<i class="gdots">${[...c.cells].map(v => `<i class="${['o', 'q', 'b', 'a'][v]}"></i>`).join('')}</i>`;
    gput('gv-click', S.click === 'off' ? gcell(gword('Off'), click && !S.beat ? 'silent beats' : 'drums only')
      : gcell(dots, label.toLowerCase() + (S.count === 'off' ? '' : ' · count')) + gcell(gbar(+S.cvol), `click ${pct(+S.cvol)}`)
      + gtags([S.sync === '1' && `sync${+S.snudge ? ` ${+S.snudge > 0 ? '+' : '−'}${Math.abs(+S.snudge)} ms` : ''}`]));
    // Drone: the key, the Wash's level
    const dOn = S.wash === 'on', ps = progShort();
    gput('gv-drone', gcell(gbadge(k), dOn ? (ps || (synth ? droneWord().toLowerCase() : 'wash')) + (S.a4 === '440' ? '' : ` · A ${S.a4}`) : 'no drone') + (dOn ? gcell(gbar(+S.wvol), `${synth ? 'synth' : 'wash'} ${pct(+S.wvol)}`) : '')
      + gtags([dOn && synth && ps && droneWord().toLowerCase(), arpOf(S.arp) && `arp ${arpOf(S.arp).name.toLowerCase()}`, dOn && PANTAG[S.fxp], dOn && S.fxt === 'd' && 'tape', dOn && vowelWords().tag, S.kstep === '5' && 'keys by 4ths', ACCTAG[S.acc]]));
    // Practice: loop bars with the drop-out drawn (filled bars on, hollow off), the session length, the ramp
    const [on, off] = S.drop.split('-').map(Number), r = ramp();
    const sq = on ? `<i class="gsq">${'<i></i>'.repeat(on)}${'<i class="off"></i>'.repeat(off)}</i>` : '';
    const isL = S.len[0] === 'l', at = S.len[0] === '@', arr = arriveLine();
    gput('gv-practice', gcell(gnum(S.bars) + sq, (on ? `bars · ${on} on ${off} off` : 'bars') + (S.countin === '0' ? ' · no count-in' : ''))
      + (S.len === '0' ? (r ? gcell(gnum(r.cap), `ramp to · bpm`) : gcell(gword('Open'), 'no timer'))
         : gcell(at ? gword(lenLabel().replace('until ', '')) : '<i class="gring"></i>' + gnum(S.len.replace('l', '')), (at ? 'ends' : isL ? 'loops' : 'min') + (r ? ` · ramp to ${r.cap}` : arr ? ` · ${arr}` : ''))));
  }
  if(!noise || S.nbr){
    gput('gv-view', viewText[0] ? gcell(gword(viewText[0]), viewText[1]) + gtags(viewText[2] || []) : '');
  }
  const { name, icon } = homeInfo();
  const oe = outEq().out;
  gput('gv-save', `<img class="gtile" src="${icon}" alt="">` + gcell(gword(name), 'add to Home Screen') + gtags([oe !== 'off' && `${OUTS.find(o => o[0] === oe)[1].toLowerCase()} EQ`]));
  quietRows();
}
// The rarely opened rows (data-rare): at their defaults they leave the list for one line of links under it; set, they
// show as a full row with their values. A link clicks its row, so the panel, the back button and the usage log are the same.
const RARE_ON = {
  click: () => S.click !== 'off' || S.sync === '1',
  practice: () => S.len !== '0' || S.ramp !== '0' || !!S.tobpm || !!S.tokey || S.drop !== '0-0' || S.countin === '0' || S.bars !== '16',
  prog: () => programming().on,
  neq: () => eqOf().some(v => v),                       // Noise (v130): the EQ when shaped, the timer when set
  ntimer: () => S.len !== '0',
};
let quietShown = '';
function quietRows(){
  const groove = S.mode === 'groove' || S.mode === 'noise', quiet = [];
  for(const t of document.querySelectorAll('#glance [data-rare]')){
    const q = groove && !t.hidden && !RARE_ON[t.dataset.tab]();
    t.classList.toggle('quiet', q); if(q) quiet.push(t);
  }
  const key = quiet.map(t => t.dataset.tab).join(' ');
  if(key === quietShown) return; quietShown = key;
  const box = $('glinks'); box.hidden = !quiet.length;
  box.innerHTML = quiet.map(t => `<button type="button" class="linkbtn" data-rare-go="${t.dataset.tab}">${t.querySelector('.gk').textContent}</button>`).join('<i aria-hidden="true">·</i>');
}
document.getElementById('glinks').addEventListener('click', e => { const b = e.target.closest('[data-rare-go]'); if(b) document.querySelector(`#glance [data-tab="${b.dataset.rareGo}"]`).click(); });
// Recents: the last three distinct setups played (sessions of 20 s or more that logged a preset), newest first,
// the current one left out. Each tile loads that setup, mode included.
export async function refreshRecents(){
  let all = []; try{ all = await glanceHooks.sessions(0); }catch(e){}
  const now = presetString(), seen = new Set([now]), recent = [];
  for(const x of all.filter(x => x.preset && x.icon).sort((a, b) => b.start - a.start)){
    if(seen.has(x.preset)) continue; seen.add(x.preset); recent.push(x); if(recent.length === 3) break;
  }
  gput('gv-recents', recent.length ? recent.map(x => `<button class="grec" data-preset="${x.preset}" data-mix="${x.mix || ''}" aria-label="Load ${x.home}"><img class="gtile" src="${x.icon}" alt=""><small>${x.home}</small></button>`).join('')
    : '<span class="gempty">Setups you play show up here.</span>');
}
// Every mode writes the full-screen header through here: a direct write from one mode used to leave the cache holding
// another's text, so after Breathe the Groove header kept "4·7·8 · C".
let metaShown = '';
function setMeta(t){ if(t !== metaShown){ metaShown = t; $('bmeta').textContent = t; } }
// The custom grid: one button per cell, off · on · accent; a little air before each group. Cells are updated in
// place when the bar keeps its size, so a keyboard or VoiceOver user's focus stays on the cell just tapped.
const CELL = ['off', 'quiet', 'on', 'accent'];
function renderGrid(M){
  const el = $('cgrid');
  if(S.mode !== 'groove' || S.click !== 'c'){ el.innerHTML = ''; return; }
  const c = cellsNow(), G = grid(c.cells.length, 1, M), had = el.children.length === c.cells.length;
  if(!had) el.innerHTML = Array.from(c.cells).map((v, i) => `<button type="button" data-i="${i}" class="${i && G.lv[i] >= 3 ? 'g ' : ''}${G.lv[i] < 2 ? 'sub' : ''}"></button>`).join('');
  [...el.children].forEach((b, i) => { const v = c.cells[i]; b.dataset.v = v; b.setAttribute('aria-label', `Cell ${i + 1}, ${CELL[v]}`); if(had){ b.classList.toggle('g', !!i && G.lv[i] >= 3); b.classList.toggle('sub', G.lv[i] < 2); } });
}

// ---- the beats view: one bar of cells (the meter's pulses × the click's subdivision) laid out in rows by the lab's
//      place(), plus the small dots under the circle, one per felt beat. Rebuilt on settings changes and on resize,
//      never per frame; the frame loop only toggles .on. ----
let G = null, beatCell = [], litCell = -1, litBeat = -1;
const sizes = new Map();
const ro = window.ResizeObserver ? new ResizeObserver(es => { for(const e of es) sizes.set(e.target, [e.contentRect.width, e.contentRect.height]); placeCells(); }) : null;
if(ro) ro.observe(brow);
export function layoutBeats(){
  const M = meter(), { sub } = cellsNow(), n = M.top * sub;
  G = grid(n, 1, M);
  beatCell = M.beats.map((_, b) => M.beats.slice(0, b).reduce((a, x) => a + x, 0) * sub);   // each felt beat's first cell
  const text = i => S.count === 'off' ? '' : S.count === 'num' ? (G.lv[i] >= 2 ? G.syl[i] : '') : G.syl[i];
  brow.innerHTML = Array.from({length:n}, (_, i) => `<i class="${G.lv[i] >= 3 ? 'a' : ''}${G.lv[i] < 2 ? ' sub' : ''}"><span>${text(i)}</span></i>`).join('');
  cells = [...brow.children];
  dotsBox.innerHTML = M.beats.map((_, b) => `<i class="${M.pulseLevel[beatCell[b] / sub] === 3 ? 'a' : ''}"></i>`).join('');
  dots = [...dotsBox.children];
  if(litCell >= 0 && cells[litCell]) cells[litCell].classList.add('on');
  if(litBeat >= 0 && dots[litBeat]) dots[litBeat].classList.add('on');
  placeCells();
}
function placeCells(){
  const [W, H] = sizes.get(brow) || [0, 0]; if(!G || !W || !H || !cells.length) return;
  const L = place(G, W, H, Math.min(180, H * .8));
  cells.forEach((c, i) => { const p = L.cells[i]; c.style.setProperty('--s', L.s + 'px'); c.style.setProperty('--x', (p.x - L.s / 2) + 'px'); c.style.setProperty('--y', (p.y - L.s / 2) + 'px'); });
}

// ---- the breath curve under the circle (from Tide Breath): one cycle as a single line; a dot travels it ----
const CW = 400, CH = 48, CP = 6, bwave = $('bwave'), bwbase = $('bwbase'), bwlit = $('bwlit'), bwdot = $('bwdot');
let curveTotal = 0, curveLen = 0, curveKey = '';
function drawCurve(d){
  const key = d.join('-'); if(key === curveKey) return; curveKey = key;
  curveTotal = d.reduce((a, b) => a + b, 0); if(!curveTotal) return;
  const e = t => .5 - .5 * Math.cos(Math.PI * t), pts = [];
  for(let i = 0; i <= 120; i++){
    let t = i / 120 * curveTotal, p = 0; while(p < 3 && t > d[p]){ t -= d[p]; p++; }
    const f = d[p] ? Math.min(1, t / d[p]) : 0, h = [e(f), 1, 1 - e(f), 0][p];
    pts.push((i / 120 * (CW - 2 * CP) + CP).toFixed(1) + ',' + (CH - CP - h * (CH - 2 * CP)).toFixed(1));
  }
  const path = 'M' + pts.join(' L'); bwbase.setAttribute('d', path); bwlit.setAttribute('d', path);
  curveLen = bwlit.getTotalLength(); bwlit.style.strokeDasharray = curveLen; lightCurve(-1);
}
function lightCurve(pos){                                           // pos: seconds into the cycle, or −1 to rest
  if(pos < 0 || !curveTotal){ bwave.dataset.idle = 'true'; return; }
  bwave.dataset.idle = 'false';
  const len = Math.min(1, pos / curveTotal) * curveLen;
  bwlit.style.strokeDashoffset = curveLen - len;
  const pt = bwlit.getPointAtLength(len); bwdot.setAttribute('cx', pt.x); bwdot.setAttribute('cy', pt.y);
}

// ---- home-screen shortcut: suggested name and per-tempo+key icon (read by iOS when you tap Add to Home Screen).
//      iOS gets NO manifest: with one, it launched every shortcut from the manifest's bare start_url, and each
//      home-screen app starts with empty storage, so presets were lost. Without one it saves this page's URL (?p=…).
//      Other browsers (Android/desktop install) get a per-preset manifest instead. ----
const touchIcon = document.querySelector('link[rel="apple-touch-icon"]'), appTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]'),
      isIOS = 'standalone' in navigator;   // only iOS Safari exposes navigator.standalone
let manifestLink = null;
if(!isIOS){ manifestLink = document.createElement('link'); manifestLink.rel = 'manifest'; document.head.appendChild(manifestLink); }
// The home-screen name and icon of the current setup ("72 E♭ Ballad", icons/p/72-Eb.png); the session log keeps them
// so the Setup list's Recents can show a played setup as its tile.
export function homeInfo(){
  const k = keyShort();
  const name = S.mode === 'noise' ? noiseName() : grooveHome(S, k);
  const icon = S.mode === 'noise' ? `icons/n/${S.ncolor}.png` : isClick() ? `icons/c/${S.bpm}.png` : `icons/p/${S.bpm}-${S.key}.png`;
  return { name, icon };
}
// Note names (S.acc, one setting with a small menu beside each Key): the menus' short text, and the key menus' names
let accShown = '';
function accNames(){
  if(accShown === S.acc) return; accShown = S.acc;
  const short = { key:'by key', sharp:'♯', flat:'♭', both:'♯/♭' }[S.acc], word = (ACCS.find(a => a[0] === S.acc) || ACCS[0])[1];
  for(const id of ['gacc', 'nacc']){ const sel = $(id); sel.value = S.acc; sel.previousElementSibling.textContent = short; sel.setAttribute('aria-label', `Note names: ${word}`); }
  for(const id of ['key', 'nkey']) for(const o of $(id).options) o.textContent = keyLabel(o.value);
  for(const o of $('tokey').options) if(o.value) o.textContent = keyLabel(o.value);
}
function homeScreen(preset){
  const { name, icon } = homeInfo(), base = new URL('./', document.baseURI).href;   // baseURI, not location: about:srcdoc can't resolve './'
  document.title = `${name} · BackTrack`; appTitle.content = name; touchIcon.href = icon;
  $('scname').textContent = name; $('scicon').src = icon;
  if(!manifestLink) return;
  const m = { name, short_name:name, id:`./?p=${encodeURIComponent(preset)}`, start_url:`${base}?p=${preset}`, scope:base,
    display:'standalone', orientation:'any', background_color:'#FBFBFC', theme_color:'#FBFBFC',
    icons:[{src:base + icon, sizes:'180x180', type:'image/png'}, {src:base + 'icons/icon-192.png', sizes:'192x192', type:'image/png'},
           {src:base + 'icons/icon-512.png', sizes:'512x512', type:'image/png'}] };
  manifestLink.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(m));
}
// Share this setup: the share sheet with the link and its name, or the link copied where there's no share sheet.
async function shareSetup(){
  const url = shareUrl(), title = `${homeInfo().name} · BackTrack`;
  const copy = async () => { try{ await navigator.clipboard.writeText(url); toast('Link copied'); }catch(e){ toast(url, { ms:8000 }); } };
  if(!navigator.share) return copy();
  try{ await navigator.share({ title, url }); }catch(e){ if(!e || e.name !== 'AbortError') copy(); }
}
// ---- Save as audio: the first tap makes the file (export.js, loaded on demand), the second opens the share sheet, which
//      iOS opens only straight from a tap. A file made for other settings is dropped, and so is one once it's shared. ----
let aud = null, audMod = null;            // aud = { key, file, pct } while being made or ready
const AUDLEN = 'backtrack-audlen';
const audKey = () => [presetString(), S.a4, S.dvol, S.bvol, S.avol, S.wvol, S.cvol, S.nvol, S.ndvol, $('audlen').value].join('|');
const mbOf = bytes => `${Math.max(1, Math.round(bytes / 1048576))} MB`;
function audible(){                                                // a silent setup makes no file
  if(S.mode === 'noise') return true;
  const st = setupOf(S);
  return ((st.sound === 'drums' || st.beat) && +S.dvol > 0) || (S.wash === 'on' && +S.wvol > 0) || (S.bass !== 'off' && +S.bvol > 0) || (S.arp !== 'off' && +S.avol > 0) || (S.nlay === '1' && +S.nvol > 0) || (+S.cvol > 0 && Array.from(st.cells).some(c => c > 0));
}
function audWhat(){
  if(S.mode === 'noise'){ const to = noiseTo(); return to ? `A WAV moving to ${to.name || 'other waves'}` : S.nbr ? `A WAV breathing ${breathLabel(S.nbr)}` : 'A WAV that loops seamlessly'; }
  return arriveLine() ? `A WAV moving ${arriveLine()}` : 'A WAV that ends on a phrase';
}
function audSync(){
  const b = $('audsave'), h = $('audhint');
  $('midisave').hidden = S.mode !== 'groove';
  if(aud && aud.key !== audKey()) aud = null;                      // the setup changed: that file is for another one
  if(aud && aud.file){ b.textContent = 'Share audio file'; b.disabled = false; h.textContent = `Ready, ${mbOf(aud.file.size)}: to Files, AirDrop or another app.`; return; }
  if(aud){ b.textContent = `Making… ${Math.round(aud.pct * 100)}%`; b.disabled = true; h.textContent = 'Keep BackTrack open while it’s made.'; return; }
  const ok = audible(); b.textContent = 'Save as audio'; b.disabled = !ok;
  h.textContent = ok ? `${audWhat()}, about ${mbOf(+$('audlen').value * 60 * renderRate() * 4)}.` : 'Nothing sounds in this setup yet.';
}
async function audTap(){
  if(aud && aud.file){                                             // straight from the tap: no await before the share sheet
    const f = aud.file;
    try{ await audMod.shareFile(f); if(aud && aud.file === f){ aud = null; audSync(); } }
    catch(e){ if(!e || e.name !== 'AbortError') toast('Couldn’t share the file.'); }
    return;
  }
  if(aud || !audible()) return;
  const min = +$('audlen').value, mine = aud = { key:audKey(), file:null, pct:0 };
  audSync();
  try{
    audMod ||= await import('./export.js');
    const file = await audMod.renderSetup(min, `BackTrack ${homeInfo().name.replace(/♭/g, 'b').replace(/♯/g, '#')} ${min} min.wav`,
                                          p => { if(aud === mine){ mine.pct = p; audSync(); } });
    if(aud === mine){ mine.file = file; audSync(); }
  }catch(e){ if(aud === mine){ aud = null; audSync(); toast('Couldn’t make the audio file.'); } }
}
// ---- Save as MIDI (Groove): the same length as the audio file, made at once (midi.js) and shared straight from the tap ----
async function midiTap(){
  if(S.mode !== 'groove') return;
  const min = +$('audlen').value, p = midiParts();
  let r;
  try{ r = midiFile(min, homeInfo().name); }catch(e){ console.error(e); toast('Couldn’t make the MIDI file.'); return; }
  const what = [p.drums && 'drums', p.bass && 'bass', p.arp && 'arp', 'chords', p.click && 'click'].filter(Boolean).join(', ');
  const note = `MIDI: ${what}, ${r.bars} bars.` + (p.loop ? ' The drum loop is a recording, so it has no notes: try Sound ▸ Machine.' : !p.bass ? ' Turn on Bass for a bass track.' : '');
  try{
    const f = r.file, fits = navigator.canShare && navigator.canShare({ files:[f] });
    if(fits) await navigator.share({ files:[f], title:f.name });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
    toast(note, { ms:6000 });
  }catch(e){ if(!e || e.name !== 'AbortError') toast('Couldn’t share the MIDI file.'); }
}
export function initAudioFile(){
  $('midisave').addEventListener('click', midiTap);
  try{ const v = localStorage.getItem(AUDLEN); if(v && $('audlen').querySelector(`option[value="${v}"]`)) $('audlen').value = v; }catch(e){}
  $('audlen').addEventListener('change', () => { try{ localStorage.setItem(AUDLEN, $('audlen').value); }catch(e){} audSync(); });
  $('audsave').addEventListener('click', audTap);
  audSync();
}
// Inside an installed home-screen app there's no Share button, so offer the link to open in Safari instead.
export function initShortcutCard(){
  $('sharelink').addEventListener('click', shareSetup);
  if(!(navigator.standalone || matchMedia('(display-mode: standalone)').matches)) return;
  $('schint').innerHTML = 'To save this setup as another app, open its link in <b>Safari</b>, then Share → <b>Add to Home Screen</b>.';
  const cl = $('copylink'); cl.hidden = false;
  cl.addEventListener('click', async () => {
    const url = shareUrl();
    try{ await navigator.clipboard.writeText(url); cl.textContent = 'Link copied'; }catch(e){ toast(url, { ms:8000 }); }
    setTimeout(() => cl.textContent = 'Copy link', 2500);
  });
}

// ---- the circle (and, when horizontal, the four big beats) ----
// Every text write goes through put(): the frame loop runs 60 times a second, so it only touches the DOM on change.
const bword = $('bword'), bno = $('bno'), barsDone = $('bars-done'), elapsedEl = $('elapsed'), shown = new Map(),
      pulse = go.querySelector('.pulse'), tfill = $('tfill');
export const put = (el, v) => { v = String(v); if(shown.get(el) !== v){ shown.set(el, v); el.textContent = v; } };
// The drone's cue. A solfège ladder's syllable goes in front in its own span, so the word to sing reads at a glance.
const cue = (el, pre, text, syl) => {
  const v = text ? pre + syl + '|' + text : ''; if(shown.get(el) === v) return; shown.set(el, v);
  el.textContent = text ? pre : ''; if(!text) return;
  if(syl){ const s = document.createElement('span'); s.className = 'syl'; s.textContent = syl; el.append(s, ' '); }
  el.append(text);
};
export const face = {
  drone(text, syl = ''){ cue($('dronecue'), '', text, syl); cue($('bdrone'), '· ', text, syl); },
  // Noise: the sound's name, the minutes so far, and the disc swelling with the waves (still, at full size, without them)
  noise(h, min){
    const sc = .55 + .45 * h;
    pulse.style.transform = tfill.style.transform = `scale(${sc.toFixed(4)})`;
    put(word, noiseName()); put(barno, String(min)); put(bword, noiseName()); put(bno, String(min));
  },   // a progression's "on F" / "next: C"
  running(on){
    document.querySelectorAll('[data-tone], #qref').forEach(b => b.disabled = false);   // (re-)enabled whenever the session starts or stops
    go.setAttribute('aria-label', on ? 'Stop' : 'Start'); go.dataset.running = String(on); document.body.dataset.running = String(on);
    $('sheetgo').setAttribute('aria-label', on ? 'Stop' : 'Start');
    put(hint, 'Tap the circle to stop');
    if(on){ delete document.body.dataset.still; beats.setAttribute('aria-label', 'Stop'); put($('bhint'), 'Tap anywhere to stop'); put(word, S.mode === 'noise' && S.nbr ? 'Breathe in' : S.mode === 'noise' ? noiseName() : 'Loading'); put(barno, '·'); return; }
    go.classList.remove('beat','down','rest','faded'); beats.classList.remove('rest','count'); cells.forEach(c => c.classList.remove('on'));
    put(word, 'Tap to start'); dots.forEach(d => d.classList.remove('on')); litCell = litBeat = -1; face.drone('');
    pulse.style.transform = ''; tfill.style.transform = ''; lightCurve(-1);
    if(S.mode === 'groove'){ swap($('ptitle'), titleLine(S.bpm), 'fade'); setMeta(metaLine(S.bpm)); }   // a ramp's live tempo goes back to the preset's
    put(bword, 'Stopped'); put(bno, ''); put($('bhint'), 'Tap to start');   // seen only when the full-screen view stays (body[data-still])
  },
  // a ramp in progress: the guide line and the big view's corner follow the tempo you hear
  tempo(bpm){
    if(bpm === liveBpm) return;
    const dir = liveBpm == null ? 'fade' : Math.sign(bpm - liveBpm); liveBpm = bpm;
    swap($('ptitle'), titleLine(bpm, true), dir); setMeta(metaLine(bpm));
  },
  // a session length: how much is left, in the hint line under the circle and in the big view's corner
  left(info){
    const t = !info ? '' : info.sec != null ? (info.sec > 60 ? `${Math.ceil(info.sec / 60)} min left` : 'Last minute') : info.count > 1 ? `${info.count} ${info.unit}s left` : `Last ${info.unit}`;
    put(hint, t ? `${t} · Tap the circle to stop` : 'Tap the circle to stop'); put($('bhint'), t ? `${t} · tap anywhere to stop` : 'Tap anywhere to stop');
  },
  // Noise breathing: w = where() — the disc (and the full-screen tide) is the breath, eased exactly like what you hear
  breath(w){
    const sc = .55 + .45 * w.h;
    pulse.style.transform = tfill.style.transform = `scale(${sc.toFixed(4)})`;
    put(word, PHASES[w.p]); put(barno, Math.max(1, Math.ceil(w.left - 1e-6)));
    put(bword, PHASES[w.p]); put(bno, Math.max(1, Math.ceil(w.left - 1e-6)));
    put(barsDone, w.n);
    lightCurve(w.at);
  },
  held(on){
    go.setAttribute('aria-label', on ? 'Resume' : 'Stop');
    document.querySelectorAll('[data-tone], #qref').forEach(b => b.disabled = on);   // a tone would resume the paused session
    put(hint, on ? 'Tap the circle to resume' : 'Tap the circle to stop');
    if(on){ put(word, 'Paused'); put(bword, 'Paused'); }
  },
  offline(){ put(word, 'Offline'); put(barno, '·'); },
  preroll(){ put(word, 'Bar'); put(barno, 1); put(bword, 'Bar'); put(bno, 1); },   // the moment before bar 1, no count-in
  count(cb){                                                                        // cb = the beat through the count-in bar
    put(word, 'Count in'); put(barno, cb + 1); dots.forEach((d, i) => d.classList.toggle('on', i === cb));
    beats.classList.add('count'); beats.classList.remove('rest');
    const c = beatCell[cb] ?? cb; cells.forEach((x, i) => x.classList.toggle('on', i === c)); litCell = c; litBeat = cb;
    put(bword, 'Count in'); put(bno, cb + 1);
  },
  // beat = the felt beat, cell = the big view's cell, down = the beat starts a group (the circle's bigger pulse)
  bar({beat, bar, cell, inLoop, rest, newBeat, newCell, down}){
    if(newBeat){
      go.classList.remove('beat','down'); void go.offsetWidth;
      if(!reduced) go.classList.add(down ? 'down' : 'beat');
      dots.forEach((d, i) => d.classList.toggle('on', i === beat)); litBeat = beat;
      put(barsDone, bar);
    }
    if(newCell){ cells.forEach((c, i) => c.classList.toggle('on', i === cell)); litCell = cell; }
    go.classList.toggle('rest', rest); beats.classList.toggle('rest', rest); beats.classList.remove('count');
    put(word, rest ? 'Keep time' : 'Bar'); put(barno, inLoop);
    put(bword, rest ? 'Keep time' : 'Bar'); put(bno, inLoop);
  },
  elapsed(sec){ put(elapsedEl, Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')); },
};

// ---- the Setup sheet: slides up from the bottom, tabs per area, drag the handle down (or tap outside, or Esc) to close.
//      A non-modal <dialog> inside #app, not showModal(): the top layer would escape night mode's rotated #app. ----
const sheet = $('sheet'), scrim = $('scrim'), sheetHead = $('sheethead'), tabs = [...document.querySelectorAll('#glance [data-tab]')], listPanel = $('panel-list');
const behind = [document.querySelector('.nav'), document.querySelector('main')];
let lastFocus = null, closing = 0, sheetState = 'closed';   // 'closed' | 'open' | 'closing' — the one source of truth
export const sheetOpen = () => sheetState === 'open';
// One sheet: 'setup' (the glance list, and the section panels behind it); other uses would add a mode here (Tune's
// one-time mic explainer was one, removed with Tune). In Setup, `currentTab` is 'list' or a section's panel.
const MODES = {};
let currentTab = 'list';
const modeTabs = () => tabs.filter(t => (t.dataset.modes || '').split(' ').includes(S.mode) && !(t.dataset.tab === 'lab' && !LAB) && !(t.dataset.tab === 'view' && (LAB || (S.mode === 'noise' && !S.nbr))));   // (Noise's View is its breath's pictures)   // the lab has its own view controls
// Called when the mode changes: show that mode's rows; a section panel open from another mode goes back to the list.
export function syncTabs(){
  const shown = modeTabs();
  for(const t of tabs) t.hidden = !shown.includes(t);
  quietRows();
  if(!shown.some(t => t.dataset.tab === currentTab)) currentTab = 'list';
  if(sheet.dataset.mode === 'setup') selectTab(currentTab); else { listPanel.hidden = true; for(const t of tabs) $(t.getAttribute('aria-controls')).hidden = true; }
}
function showMode(mode){
  sheet.dataset.mode = mode; if(mode !== 'setup') $('sheettitle').textContent = MODES[mode] || '';
  for(const p of document.querySelectorAll('.panel[data-mode]')) p.hidden = p.dataset.mode !== mode;
  if(mode === 'setup') selectTab(currentTab);
  else { listPanel.hidden = true; $('sheetback').hidden = true; delete sheet.dataset.view; for(const t of tabs) $(t.getAttribute('aria-controls')).hidden = true; }
}
export function openSheet(name){
  const mode = MODES[name] ? name : 'setup';
  if(mode === 'setup'){ currentTab = 'list'; refreshRecents(); }   // Setup always opens on the list
  showMode(mode);
  if(sheetState === 'open'){ focusSheet(); return; }
  clearTimeout(closing); sheetState = 'open';
  lastFocus = document.activeElement;
  // show() focuses the first tab and scrolls it into view; in night portrait #app is the scroll container and
  // the sheet still sits below it, so keep #app's scroll position or the whole turned layout jumps.
  const app = $('app'), y = app.scrollTop;
  if(!sheet.open) sheet.show();
  app.scrollTop = y;
  scrim.hidden = false; behind.forEach(el => el.inert = true);
  void sheet.offsetHeight;                      // flush the closed position so the slide-up animates (no rAF dependency)
  sheet.classList.add('up'); scrim.classList.add('on');
  focusSheet();
}
function focusSheet(){
  const target = sheet.dataset.mode === 'setup' ? (currentTab === 'list' ? (modeTabs()[0] || $('sheetdone')) : $('sheetback'))
    : (document.querySelector(`.panel[data-mode="${sheet.dataset.mode}"] button:not([disabled])`) || $('sheetdone'));
  target.focus({preventScroll:true});
}
export function closeSheet(){
  if(sheetState !== 'open') return;             // already closed or closing
  sheetState = 'closing'; clearTimeout(closing);
  document.dispatchEvent(new Event('sheetclose'));   // (app.js: a Hear started in Setup stops with it)
  sheet.classList.remove('up'); scrim.classList.remove('on'); behind.forEach(el => el.inert = false);
  closing = setTimeout(() => { if(sheetState !== 'closing') return; sheetState = 'closed'; sheet.close(); scrim.hidden = true; sheet.style.transform = ''; }, reduced ? 0 : 320);
  if(lastFocus && lastFocus.focus) lastFocus.focus({preventScroll:true});
}
// Every Setup panel (all modes) and the list stay laid out but invisible and inert behind the one showing
// (see .panel.behind), so Setup is one height whatever the section or mode.
function selectTab(name){
  currentTab = name;
  const show = (panel, on) => {
    const wasOff = panel.hidden || panel.classList.contains('behind');
    panel.hidden = false; panel.classList.toggle('behind', !on); panel.inert = !on;
    if(on && wasOff && !reduced){ panel.classList.remove('panel-in'); void panel.offsetWidth; panel.classList.add('panel-in'); }
  };
  show(listPanel, name === 'list');
  for(const t of tabs){
    const on = t.dataset.tab === name, laid = t.dataset.tab !== 'lab' || LAB, panel = $(t.getAttribute('aria-controls'));
    if(!laid){ panel.hidden = true; continue; }
    show(panel, on);
  }
  const row = tabs.find(t => t.dataset.tab === name);
  sheet.dataset.view = name === 'list' ? 'list' : 'panel';
  $('sheetback').hidden = name === 'list';
  const back = subBack[subBack.length - 1];
  $('sheetback').lastChild.textContent = SUBS.includes(name) && back && back !== 'list' ? titleOf(back) : 'Setup';   // ‹ Drone / ‹ Sound / ‹ Effects
  $('sheettitle').textContent = row ? row.dataset.title || row.querySelector('.gk').textContent : 'Setup';
  if(name === 'neq') kickSpectrum();
  if(name === 'oeq'){ renderOutEq(); kickOut(); }
}
// ---- Setup ▸ Synth, a panel opened from the Drone (Groove) or Sound (Breathe) panel rather than the list: its
//      back button returns there. Notes | Tone views: the preset menus and chips, Octave, Pure | Even, and the two
//      16-bar harmonic editors. Edits go to app.js (setSynthHooks), which writes S and tells the drone. ----
const SUBS = ['glib', 'synth', 'chords', 'shuf', 'bass', 'fx', 'dmo', 'tape', 'oeq', 'usage', 'upload', 'labs', 'cardputer'];   // panels opened from another panel (Chords: below; Effects from Groove; Tape from Effects or Motion; Usage log and Labs from Save; Upload from the Usage log; Cardputer from Labs or Save)
// the panels that opened the one showing, innermost last (Groove ▸ Effects ▸ Tape: back goes to Effects, then Groove)
let subBack = [], sview = 'tone', nread = null, tread = null, noteBars = null, toneBars = null, synthHooks = { edit(){} };
export const setSynthHooks = h => { Object.assign(synthHooks, h); };
const titleOf = tab => { const r = tabs.find(t => t.dataset.tab === tab); return r ? r.querySelector('.gk').textContent : 'Setup'; };
export function openSub(name){
  if(!SUBS.includes(currentTab)) subBack = [];
  subBack.push(currentTab); nread = tread = null;
  if(name === 'chords'){ const n = chordSteps().length; chordSel = n < PMAX ? n : n - 1; }   // ready to add the next chord
  selectTab(name); renderSynth(); renderChords(); $('sheetback').focus({preventScroll:true});
}
const TONE_NOTE = { pure:'A sine: the fundamental alone, nothing above it.', flute:'The fundamental and a breath of the next few harmonics.',
  reed:'Odd harmonics: hollow, like a clarinet or a shruti box’s reeds.', strings:'Every harmonic, falling away like a bowed string’s.',
  organ:'A drawbar organ: 8′ 4′ 2⅔′ 2′ 1⅗′ 1⅓′ 1′.', glass:'Octaves and fifths high above: a bright, glassy shimmer.',
  sung:'A held sung tone for your Voice (Drone ▸ Vowel): falling harmonics with the singer’s ring near 3 kHz. Add a vowel to shape it.' };
const fundMidi = () => 69 + 12 * Math.log2(FREQ[S.key] * Math.pow(2, +S.soct - 2) / 440);   // harmonic 1, named at A = 440
// "5 · E5, a pure major 3rd, 14¢ below a piano's"; in Even, how far the note moved to its piano key
function harmonicText(n){
  const h = harmonicInfo(n, fundMidi(), 'pure', pcName), even = S.stemp === 'even';
  const off = !h.cents ? '' : even ? `, moved ${Math.abs(h.cents)}¢ to the piano key` : `, ${Math.abs(h.cents)}¢ ${h.cents < 0 ? 'below' : 'above'} a piano’s`;
  return `${n} · ${h.name}, ${h.role}${off}`;
}
function notesSummary(){
  const lv = levelsOf(S.snotes), names = [];
  for(let n = 1; n <= H; n++) if(lv[n - 1] > 0) names.push(harmonicInfo(n, fundMidi(), 'pure', pcName).name);
  return `${notesName()}: ${names.length > 7 ? names.slice(0, 6).join(' · ') + ' … ' + names[names.length - 1] : names.join(' · ')}`;
}
const toneText = m => m == null ? (TONE_NOTE[(tonePreset(S.stone) || [])[0]] || 'Your own tone: each bar is a harmonic of every note.')
  : `Harmonic ${m + 1} of every note · ${Math.round(levelsOf(S.stone)[m] * 100)} %`;
// ---- Setup ▸ Chords: a progression of your own (Moves ▸ Custom), opened from the Drone panel as the Synth is. The
//      steps in order (tap one to change or remove it; the dashed one adds), then the chords to pick from, by name
//      with the numeral under: the key's own six, then the other six roots. Major | Minor turns the chosen step.
//      Edits go to app.js (setChordHooks), which writes S.pcust and tells the drone. ----
//      The Name field keeps the progression on this phone: Moves lists the named ones under "Yours" (fillProg).
//      The hint sits in the steps' third line while that line is free (up to seven chords).
let chordSel = 0, chordAt = -1, chordHooks = { edit(){}, name(){} }, progSig = null;
const MINOR_NOTE = 'Minor chords need the Synth’s Major or Seventh notes; 7ths and 9ths need the Synth.';
// The Moves menu: the built-in progressions, then yours by name, then Custom (rebuilt when the list changes)
function fillProg(){
  const names = keptList().map(k => k.n), sig = names.join('\n'); if(sig === progSig) return;
  progSig = sig;
  const sel = $('prog'); sel.textContent = '';
  for(const [c, l] of PROGS) if(c !== 'x') sel.add(new Option(l, c));
  if(names.length){ const g = document.createElement('optgroup'); g.label = 'Yours'; for(const n of names) g.append(new Option(n, '~' + n)); sel.append(g); }
  sel.add(new Option('Custom', 'x'));
}
export const setChordHooks = h => { chordHooks = h; };
const PALETTE = [[0,''],[2,'m'],[4,'m'],[5,''],[7,''],[9,'m'],[1,''],[3,''],[6,''],[8,''],[10,''],[11,'']];
const sayChord = (nm, q) => nm.replace('♯', ' sharp').replace('♭', ' flat') + ' ' + chordOf(q)[3];
// A step is "not major" for the hint when it needs a third (or more) the drone can't play
const needsThird = st => st.some(s => s[1] !== '');
const edit = st => {
  const had = needsThird(chordSteps()); chordHooks.edit(stepsString(st));
  if(!had && needsThird(st) && st.length > 7 && S.wash === 'on' && !hasThird()) toast(MINOR_NOTE, { ms:6000 });   // (no room left for the hint)
};
// The Desk's Chords pad (cpad.js) edits through here: the same hook, so the drone, bass and the kept list follow as from Setup.
export function chordEdit(st){ edit(st); renderChords(); }
function initChords(){
  const nm = $('cname');
  nm.addEventListener('change', () => { chordHooks.name(nm.value); nm.value = S.pname; });   // (shown as kept: tidied, or put back if refused)
  nm.addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); nm.blur(); }           // Return keeps it (the change follows the blur)
    else if(e.key === 'Escape'){ e.stopPropagation(); nm.value = S.pname; nm.blur(); }   // Esc puts the name back; the sheet stays
  });
  $('csteps').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if(b){ chordSel = +b.dataset.i; renderChords(); } });
  $('cpal').addEventListener('click', e => {
    const b = e.target.closest('[data-off]'); if(!b) return;
    const st = chordSteps(), c = [+b.dataset.off, b.dataset.q];
    if(chordSel >= st.length){ st.push(c); chordSel = st.length < PMAX ? st.length : PMAX - 1; } else st[chordSel] = c;   // adding moves on to the next free step
    edit(st);
  });
  $('cqual').addEventListener('change', e => {
    const st = chordSteps(), q = e.target.value; if(chordSel >= st.length || st[chordSel][1] === q) return;
    st[chordSel][1] = q; edit(st);
  });
  $('cdel').addEventListener('click', () => {
    const st = chordSteps(); if(chordSel >= st.length || st.length < 2) return;
    st.splice(chordSel, 1); edit(st); $('csteps').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});   // (the button may have just been disabled)
  });
}
function renderChords(){
  const own = S.prog === 'x', st = chordSteps(), names = chordNames(), nums = chordNumerals();
  const label = `<span>${names.join(' → ')}</span><span aria-hidden="true">›</span>`, gb = $('gchords');
  if(gb.dataset.label !== label){ gb.dataset.label = label; gb.innerHTML = label; gb.setAttribute('aria-label', `Chords: ${st.map(([o, q], i) => sayChord(degName(o), q)).join(', ')}`); }
  gb.hidden = !own;
  chordSel = Math.max(0, Math.min(chordSel, st.length < PMAX ? st.length : st.length - 1));
  const slots = st.length + (st.length < PMAX ? 1 : 0), room = slots <= 8, n = progEvery({ ...S, mode:'groove' }), each = n === 1 ? '1 bar' : `${n} bars`;
  const hint = needsThird(st) && S.wash === 'on' && !hasThird() ? MINOR_NOTE
    : chordSel < st.length ? `Tap a chord to change this one. Each lasts ${each}.` : `Tap a chord to add it. Each lasts ${each}; repeat one to hold it.`;
  const steps = st.map(([o, q], i) => `<button class="cstep${i === chordAt ? ' now' : ''}" data-i="${i}" aria-pressed="${i === chordSel}" aria-label="${i + 1}: ${sayChord(degName(o), q)}"><b>${names[i]}</b><i>${nums[i]}</i></button>`).join('')
    + (st.length < PMAX ? `<button class="cstep add" data-i="${st.length}" aria-pressed="${chordSel === st.length}" aria-label="Add a chord"><b>+</b></button>` : '')
    + '<span class="cstep ghost" aria-hidden="true"></span>'.repeat(Math.max(0, (room ? 8 : PMAX) - slots))   // the room left, drawn faintly
    + (room ? `<p class="chint">${hint}</p>` : '');
  const pal = PALETTE.map(([o, q]) => `<button class="cchip" data-off="${o}" data-q="${q}" aria-label="${sayChord(degName(o), q)}"><b>${degName(o)}${chordSuffix(q)}</b><i>${numeral(o, q)}</i></button>`).join('');
  const key = S.key + '|' + S.pcust + '|' + chordSel + '|' + chordAt + '|' + hint;
  if($('csteps').dataset.k !== key){                                   // rebuilt only when something changed; focus stays on the same step
    const f = document.activeElement, fi = f && f.closest ? f.closest('#csteps [data-i]') : null, at = fi ? fi.dataset.i : null;
    $('csteps').dataset.k = key; $('csteps').innerHTML = steps;
    if(at != null){ const b = $('csteps').querySelector(`[data-i="${at}"]`) || [...$('csteps').querySelectorAll('[data-i]')].pop(); if(b) b.focus({preventScroll:true}); }
  }
  if($('cpal').dataset.k !== S.key){ $('cpal').dataset.k = S.key; $('cpal').innerHTML = pal; }
  const cur = st[chordSel];                                            // undefined on the dashed step
  const qs = $('cqual'), qk = cur ? `${S.key}|${S.acc}|${cur[0]}` : '';
  if(qs.dataset.k !== qk){ qs.dataset.k = qk; qs.textContent = '';     // the chosen step's root in every quality, by group
    if(!cur) qs.add(new Option('Chord', ''));
    else for(const grp of [...new Set(CHORDS.map(c => c[4]))]){ const og = document.createElement('optgroup'); og.label = grp;
      for(const c of CHORDS.filter(c => c[4] === grp)) og.append(new Option(`${degName(cur[0])}${c[1]} · ${c[3]}`, c[0])); qs.append(og); } }
  qs.disabled = !cur; if(cur) qs.value = cur[1];
  $('cdel').disabled = !cur || st.length < 2;
  const nm = $('cname'); if(document.activeElement !== nm && nm.value !== S.pname) nm.value = S.pname;   // (never under the typing)
}
// The step sounding now (app.js, on its bar line; −1 when stopped): a dot on its chip.
export function chordNow(i){ if(i === chordAt) return; chordAt = i; renderChords(); }
function initSynth(){
  $('snp').innerHTML = NOTES.map(([id, name]) => `<option value="${id}">${name}</option>`).join('') + '<option value="custom" disabled>Custom</option>';
  $('stp').innerHTML = TONES.map(([id, name]) => `<button class="stile" data-stone="${id}" aria-pressed="false"><canvas width="64" height="64" aria-hidden="true"></canvas>${name}</button>`).join('')
    + '<button class="stile" id="stmtile" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5v16L12 16l-7 4.5v-16A1.5 1.5 0 0 1 6.5 3Z"/></svg>Mine</button>';
  initTones();
  noteBars = makeBars($('snbars'), { name: i => harmonicText(i + 1), show: i => { nread = i; }, edit: (i, v) => synthHooks.edit('notes', i, v) });
  toneBars = makeBars($('stbars'), { name: i => `Harmonic ${i + 1} of every note`, show: i => { tread = i; }, edit: (i, v) => toneBarEdit(i, v) });
  $('synthsw').addEventListener('click', e => { const b = e.target.closest('[data-sv]'); if(b){ sview = b.dataset.sv; renderSynth(); } });
  document.querySelectorAll('[data-opens]').forEach(b => b.addEventListener('click', () => openSub(b.dataset.opens)));
  labFlags(); document.querySelectorAll('[data-opens="labs"]').forEach(b => b.addEventListener('click', labFlags));
}
// ---- Setup ▸ Synth ▸ Tone's picker (tones.js keeps the edits and My sounds). Every change is a new S.stone through
//      synthHooks.tone(hex, soon), so the drone (and Hear) changes as it does for a bar. ----
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let tpage = 'pick', tnow = { id:'reed', edit:false }, orbKeys = new WeakMap();
const toneLook = small => { const r = document.documentElement, night = r.dataset.theme === 'night';
  const bg = getComputedStyle(r).getPropertyValue('--bg').trim(), m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(bg);
  return { small, night, dark: night || (!!m && (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 765 < .35) }; };
function orbInto(cv, hex, hue, small){                       // drawn only when the tone or the theme changes
  const look = toneLook(small), k = hex + '|' + hue + '|' + look.dark + look.night + cv.width;
  if(orbKeys.get(cv) === k) return; orbKeys.set(cv, k); drawOrb(cv, hex, hue, look);
}
function setTone(hex, soon){ keepStore(); if(hex && hex !== S.stone) synthHooks.tone(hex, soon); else renderSynth(); }
function pickTone(id){                                       // a tile or one of yours: its edit if it has one
  tstore.base = id; tpage = 'pick'; setTone(resultOf(id));
}
function draftOf(){                                          // the edit the sliders and bars work on (a loose sound counts as one)
  const id = tnow.id; return tstore.drafts[id] || (tnow.loose ? { bright:0, body:0, hex:S.stone } : { bright:0, body:0, hex:'' });
}
function putDraft(d, soon){
  const id = tnow.id, b = baseHex(id); tstore.base = id; delete tstore.undo[id];
  if(d.hex === b) d.hex = '';
  if(d.bright || d.body || d.hex) tstore.drafts[id] = d; else delete tstore.drafts[id];
  setTone(resultOf(id), soon);
}
function toneBarEdit(i, v){
  const lv = levelsOf(S.stone); lv[i] = v;
  putDraft({ bright:0, body:0, hex:hexOf(lv) }, true);
}
function initTones(){
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => renderSynth());
  $('stp').addEventListener('click', e => {
    const b = e.target.closest('.stile'); if(!b) return;
    if(b.id === 'stmtile'){ tpage = 'mine'; $('stmname').value = ''; renderSynth(); return; }
    pickTone(b.dataset.stone);
  });
  for(const k of ['bright', 'body']) $('st' + k).addEventListener('input', e => putDraft({ ...draftOf(), [k]: +e.target.value }, true));
  $('stfine').addEventListener('click', () => { tpage = 'fine'; renderSynth(); $('stfineback').focus({ preventScroll:true }); });
  for(const id of ['stfineback', 'stmback']) $(id).addEventListener('click', () => { tpage = 'pick'; renderSynth(); });
  $('stab').addEventListener('click', e => {
    const b = e.target.closest('[data-ab]'), id = tnow.id; if(!b || !tstore.drafts[id]) return;
    tstore.base = id; setTone(b.dataset.ab === 'orig' ? baseHex(id) : resultOf(id));
  });
  $('strevert').addEventListener('click', () => {
    const id = tnow.id, d = tstore.drafts[id];
    if(d && !tnow.loose){ tstore.undo[id] = d; delete tstore.drafts[id]; tstore.base = id; setTone(baseHex(id)); toast(`${nameOf(id)} is back as it was`); }
    else if(tnow.loose){ tstore.base = id; setTone(baseHex(id)); }
    else if(tstore.undo[id]){ tstore.drafts[id] = tstore.undo[id]; delete tstore.undo[id]; tstore.base = id; setTone(resultOf(id)); }
  });
  const save = () => {
    const n = cleanName($('stmname').value); if(!n || tstore.mine.length >= MINE_MAX){ $('stmname').focus(); return; }
    if(mineOf('m:' + n)){ toast(`You already have “${n}”.`); return; }
    const b = tnow.id.startsWith('m:') ? (mineOf(tnow.id) || {}).b || 'reed' : tnow.id;
    tstore.mine.push({ n, h:S.stone, b }); $('stmname').value = '';
    tstore.base = 'm:' + n; tpage = 'pick'; keepStore(); renderSynth(); toast(`Saved “${n}”`);
  };
  $('stmsave').addEventListener('click', save);
  $('stmname').addEventListener('keydown', e => { if(e.key === 'Enter' && !e.isComposing){ e.preventDefault(); save(); } else if(e.key === 'Escape'){ e.stopPropagation(); $('stmname').blur(); } });
  $('stmlist').addEventListener('click', e => {
    const x = e.target.closest('[data-forget]'), b = e.target.closest('[data-mine]');
    if(x){ const n = x.dataset.forget; tstore.mine = tstore.mine.filter(m => m.n !== n); delete tstore.drafts['m:' + n];
      if(tstore.base === 'm:' + n) tstore.base = tonePreset(S.stone) ? tonePreset(S.stone)[0] : 'reed'; keepStore(); renderSynth(); toast(`Removed “${n}”`); return; }
    if(b) pickTone('m:' + b.dataset.mine);
  });
}
function renderTones(){
  tnow = toneNow(S.stone);
  const id = tnow.id, has = !!tstore.drafts[id] || !!tnow.loose, mine = id.startsWith('m:');
  $('stname').textContent = nameOf(id);
  $('sttag').hidden = !has; $('sttag').textContent = tnow.orig ? 'Original' : tnow.loose ? 'Your own' : 'Edited';
  $('stdesc').textContent = !levelsOf(S.stone).some(x => x > 0) ? 'Silent: every level is off' : tnow.loose ? `Your own sound, nearest ${nameOf(id)}` : wordsOf(id);
  orbInto($('sorb'), S.stone, hueOf(id), false);
  document.querySelectorAll('#stp [data-stone]').forEach(b => {
    const t = b.dataset.stone, on = t === id; b.setAttribute('aria-pressed', on); b.classList.toggle('changed', !!tstore.drafts[t]);
    b.setAttribute('aria-label', `${nameOf(t)}, ${wordsOf(t)}${tstore.drafts[t] ? ', edited' : ''}`);
    orbInto(b.querySelector('canvas'), on ? S.stone : resultOf(t), hueOf(t), true);
  });
  $('stmtile').setAttribute('aria-pressed', mine || tpage === 'mine'); $('stmtile').classList.toggle('changed', tstore.mine.length > 0);
  $('stmtile').setAttribute('aria-label', `My sounds: save or choose a sound${tstore.mine.length ? `, ${tstore.mine.length} saved` : ''}`);
  $('stpick').hidden = tpage !== 'pick'; $('stfinev').hidden = tpage !== 'fine'; $('stmine').hidden = tpage !== 'mine'; $('stcomp').hidden = tpage === 'mine';
  const d = tnow.orig ? { bright:0, body:0 } : draftOf(), upper = levelsOf(d.hex || baseHex(id) || S.stone).slice(1).some(x => x > 0);
  for(const k of ['bright', 'body']){
    const el = $('st' + k), v = d[k] || 0; el.min = upper ? -100 : 0;
    if(+el.value !== v) el.value = v; $('st' + k + 't').style.setProperty('--pct', (v - el.min) * 100 / (100 - el.min) + '%');
    $('st' + k + 't').classList.toggle('center', upper); $('st' + k + 'v').textContent = (v > 0 ? '+' : '') + v;
    el.setAttribute('aria-valuetext', v === 0 ? 'Neutral' : (v > 0 ? 'plus ' : 'minus ') + Math.abs(v));
  }
  $('stab').querySelectorAll('[data-ab]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.ab === 'orig') === (!has || !!tnow.orig)));
  $('stab').querySelector('[data-ab="edit"]').disabled = !tstore.drafts[id];
  $('stab').querySelector('[data-ab="orig"]').disabled = !tstore.drafts[id];
  const undo = !has && !!tstore.undo[id], rv = $('strevert');
  rv.textContent = undo ? 'Undo' : 'Revert'; rv.disabled = !has && !undo;
  rv.setAttribute('aria-label', undo ? `Bring back your edit of ${nameOf(id)}` : `Put ${nameOf(id)} back as it was`);
  if(tpage === 'mine'){
    const full = tstore.mine.length >= MINE_MAX;
    $('stmlabel').textContent = full ? `All ${MINE_MAX} places are used` : `Save this sound (${nameOf(id)}${tstore.drafts[id] && !tnow.orig ? ', edited' : ''})`;
    $('stmname').disabled = full; $('stmsave').disabled = full;
    const sig = tstore.mine.map(m => m.n + m.h).join('|') + '|' + id + '|' + document.documentElement.dataset.theme, list = $('stmlist');
    if(list.dataset.k !== sig){ list.dataset.k = sig;
      list.innerHTML = tstore.mine.length ? tstore.mine.map(m => `<div class="stmi" aria-current="${'m:' + m.n === id}"><button data-mine="${esc(m.n)}"><canvas width="56" height="56" aria-hidden="true"></canvas><span>${esc(m.n)}</span></button><button class="stmx" data-forget="${esc(m.n)}" aria-label="Remove ${esc(m.n)}">×</button></div>`).join('')
        : '<p>Save a sound here to use it in any key or chord. Each sound stays on this phone.</p>';
      list.querySelectorAll('[data-mine]').forEach(b => orbInto(b.querySelector('canvas'), (mineOf('m:' + b.dataset.mine) || {}).h || '0', hueOf('m:' + b.dataset.mine), true));
    }
  }
}
function renderSynth(){
  if(!noteBars) return;
  const gOn = S.dsrc === 'synth' && S.wash === 'on';
  const label = `<span>${toneName()} · ${notesName()}</span><span aria-hidden="true">›</span>`;
  if($('gsynth').dataset.label !== label){ $('gsynth').dataset.label = label; $('gsynth').innerHTML = label; }
  $('gsynth').hidden = !gOn; document.querySelector('#panel-drone .tones').hidden = gOn;   // a synth is its own reference tone
  document.querySelectorAll('#synthsw [data-sv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sv === sview));
  $('sv-notes').hidden = sview !== 'notes'; $('sv-tone').hidden = sview !== 'tone';
  const np = notesPreset(S.snotes), tp = tonePreset(S.stone);
  $('snp').value = np ? np[0] : 'custom'; $('soct').value = S.soct;
  document.querySelectorAll('#stemp [data-temp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.temp === S.stemp));
  $('stempnote').textContent = S.stemp === 'even' ? 'Even: each note on the nearest piano key, for playing along with piano or guitar.'
    : 'Pure: the harmonic series itself, so nothing beats. Its 3rd sits 14¢ and its 7th 31¢ below a piano’s.';
  renderTones();
  noteBars.draw(levelsOf(S.snotes)); toneBars.draw(levelsOf(S.stone));
  $('snread').textContent = nread == null ? notesSummary() : harmonicText(nread + 1);
  $('stread').textContent = toneText(tread);
}
// A 16-bar harmonic editor. Paint levels by dragging across the bars (also on the turned layout, where the page's "up"
// is the screen's right); a finger that leaves the bars keeps setting the last one, so a push past the top is 100 %.
// Each bar is a slider for the keyboard and VoiceOver (↑/→ a step up, ↓/← down, Page ↑/↓ a quarter, Home/End).
// edit(i, level) per change.
function makeBars(el, o){
  el.innerHTML = Array.from({ length: H }, (_, i) => `<div class="hbar${[1, 2, 4, 8, 16].includes(i + 1) ? ' rootk' : ''}" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" data-i="${i}"><div class="ht"><div class="hf"></div></div><span class="hn" aria-hidden="true">${i + 1}</span></div>`).join('');
  const bars = [...el.children], fills = bars.map(b => b.querySelector('.hf'));
  let lv = new Float32Array(H), drag = null;
  const put = (i, v) => { v = Math.round(Math.max(0, Math.min(1, v)) * 15) / 15; o.show(i); if(Math.abs(lv[i] - v) < 1e-6){ renderSynth(); return; } lv[i] = v; o.edit(i, v); };
  const hit = e => {                                       // the column under the finger (across the row: x, or y turned), its level
    const t = turned(), rs = bars.map(b => b.querySelector('.ht').getBoundingClientRect());
    const across = t ? e.clientY : e.clientX, mid = r => t ? (r.top + r.bottom) / 2 : (r.left + r.right) / 2;
    let i = 0; rs.forEach((r, k) => { if(Math.abs(mid(r) - across) < Math.abs(mid(rs[i]) - across)) i = k; });
    const r = rs[i];
    if(!drag && (t ? e.clientX < r.left - 8 || e.clientX > r.right + 8 : e.clientY < r.top - 8 || e.clientY > r.bottom + 8)) return null;   // a press starts on the bars
    return { i, v: t ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height };
  };
  el.addEventListener('pointerdown', e => {
    const h = hit(e); if(!h) return;
    e.preventDefault(); try{ el.setPointerCapture(e.pointerId); }catch(err){}
    drag = { i: h.i }; put(h.i, h.v); bars[h.i].focus({ preventScroll:true });
  });
  el.addEventListener('pointermove', e => { if(!drag) return; const h = hit(e); if(h){ drag.i = h.i; put(h.i, h.v); } });
  const up = () => { drag = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('keydown', e => {
    const b = e.target.closest('.hbar'); if(!b) return;
    const i = +b.dataset.i, q = 1 / 15;
    const v = { ArrowUp: lv[i] + q, ArrowRight: lv[i] + q, ArrowDown: lv[i] - q, ArrowLeft: lv[i] - q, PageUp: lv[i] + 4 * q, PageDown: lv[i] - 4 * q, Home: 0, End: 1 }[e.key];
    if(v == null) return;
    e.preventDefault(); put(i, v);
  });
  el.addEventListener('focusin', e => { const b = e.target.closest('.hbar'); if(b){ o.show(+b.dataset.i); renderSynth(); } });
  return {
    draw(a){
      lv = Float32Array.from(a);
      bars.forEach((b, i) => {
        const p = Math.round(a[i] * 100);
        fills[i].style.height = p + '%'; b.classList.toggle('on', a[i] > 0);
        if(b.getAttribute('aria-valuenow') !== String(p)) b.setAttribute('aria-valuenow', p);
        b.setAttribute('aria-valuetext', `${o.name(i)}: ${p} %`);
      });
    },
  };
}

// ---- Noise ▸ EQ: the spectrum, with the EQ's curve over it. Playing: what the analyser after the EQ and waves hears;
//      stopped: the color's slope plus the EQ. Both are drawn relative to 1 kHz on a ±30 dB scale, so the shape reads
//      the same either way. Drawn only while the panel shows, at most 30 times a second. ----
const specCv = $('nspec'), FREQS = Float32Array.from({ length:120 }, (_, i) => 20 * Math.pow(1000, i / 119));
let specRaf = 0, specAt = 0, eqOC = null, eqF = null, specBins = null;
function eqCurve(){                                                 // the five bands' dB at FREQS (grey's lift included)
  if(!eqOC){ eqOC = new OfflineAudioContext(1, 1, 48000); eqF = BANDS.map(([type, f]) => { const b = eqOC.createBiquadFilter(); b.type = type; b.frequency.value = f; if(type === 'peaking') b.Q.value = 1; return b; }); }
  const tot = new Float32Array(FREQS.length), mag = new Float32Array(FREQS.length), ph = new Float32Array(FREQS.length);
  eqLive().forEach((db, i) => { eqF[i].gain.value = db; eqF[i].getFrequencyResponse(FREQS, mag, ph); for(let k = 0; k < FREQS.length; k++) tot[k] += 20 * Math.log10(mag[k] || 1e-6); });
  return tot;
}
function liveShape(an){                                             // the analyser's dB, a sixth of an octave around each point
  if(!specBins || specBins.length !== an.frequencyBinCount) specBins = new Float32Array(an.frequencyBinCount);
  an.getFloatFrequencyData(specBins);
  const hz = an.context.sampleRate / an.fftSize, k6 = Math.pow(2, 1 / 12);
  return Array.from(FREQS, f => { const a = Math.max(1, Math.floor(f / k6 / hz)), b = Math.min(specBins.length - 1, Math.max(a, Math.ceil(f * k6 / hz)));
    let p = 0; for(let i = a; i <= b; i++) p += Math.pow(10, specBins[i] / 10); return 10 * Math.log10(p / (b - a + 1) || 1e-12); });
}
// One frame of that picture on any canvas: Setup's, and the Desk's EQ tab (its own dB range, so its dots have room).
export function paintNoiseSpectrum(cv, range = 30, tint = '--primary'){
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if(!w || !h) return;
  if(cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const X = f => w * Math.log(f / 20) / Math.log(1000), Y = db => h * .5 - db * (h / (2 * range)), eq = eqCurve(), an = noiseAnalyser();
  const at1k = FREQS.findIndex(f => f >= 1000), slope = noiseSlope();
  let shape = an ? liveShape(an) : Array.from(FREQS, (f, i) => slope * Math.log2(f / 1000) + eq[i]);
  if(an){ const ref = shape[at1k] - eq[at1k]; shape = shape.map(v => v - ref); }       // the live shape, its 1 kHz where the EQ puts it
  g.strokeStyle = col('--border-color'); g.lineWidth = 1; g.setLineDash([3, 3]);
  for(const f of [100, 1000, 10000]){ g.beginPath(); g.moveTo(X(f), 0); g.lineTo(X(f), h); g.stroke(); }
  g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]);
  g.beginPath(); g.moveTo(0, h);
  FREQS.forEach((f, i) => g.lineTo(X(f), Math.max(0, Math.min(h, Y(shape[i])))));
  g.lineTo(w, h); g.closePath(); g.globalAlpha = .28; g.fillStyle = col(tint); g.fill(); g.globalAlpha = 1;
  g.beginPath(); FREQS.forEach((f, i) => { const y = Math.max(1, Math.min(h - 1, Y(eq[i]))); i ? g.lineTo(X(f), y) : g.moveTo(X(f), y); });
  g.strokeStyle = col(tint); g.lineWidth = 1.6; g.stroke();
  g.fillStyle = col('--text-muted'); g.font = '10px ' + (col('--font-mono') || 'monospace');
  [['100', 100], ['1k', 1000], ['10k', 10000]].forEach(([t, f]) => g.fillText(t, X(f) + 3, h - 4));
}
function drawSpectrum(){
  specRaf = 0;
  if(!sheetOpen() || currentTab !== 'neq' || document.hidden) return;
  const now = performance.now();
  if(now - specAt >= 33){ specAt = now; paintNoiseSpectrum(specCv); }
  specRaf = requestAnimationFrame(drawSpectrum);
}
// ---- Setup ▸ Output EQ (outeq.js): a curve per speaker on everything the app plays. The picture: what leaves the app,
//      live from the analyser after the EQ (dBFS, 0 at the top, −96 at the bottom), with the EQ's own curve over it on
//      ±15 dB. A spectrum analyser of the output, not an audiogram (that's a hearing test). ≤ 30 fps, only while the
//      panel shows. The panel works the graph directly: the EQ is the phone's, not part of S or a link. ----
const OEQ_NOTE = { off:'Off: untouched. Each speaker keeps its own curve.', spk:'The phone’s speaker', hp:'AirPods and headphones', car:'CarPlay or Bluetooth' };
const OX = f => Math.log(f / 20) / Math.log(1000), OY = db => .5 - db / 30;   // fractions of the picture: log 20 Hz–20 kHz, ±15 dB
const OSHOW = [32, 250, 1000, 4000, 16000];   // where each band's dot sits: the shelves out where they reach their full gain
function initOutEq(){
  $('oeqout').innerHTML = OUTS.map(([k, l]) => `<button class="btn" data-out="${k}">${l}</button>`).join('');
  $('oeqout').addEventListener('click', e => { const b = e.target.closest('[data-out]'); if(!b) return; setOut(b.dataset.out); outEqApply(); renderOutEq(); renderGlance(); });
  // the bands are handles on the picture: drag one up or down (turned: up is the screen's right), or focus it and use the keys
  const box = $('oeqbox');
  $('oeqh').innerHTML = OBANDS.map((_, i) => `<button class="oeqh" role="slider" tabindex="0" aria-valuemin="-12" aria-valuemax="12" data-i="${i}" style="left:${(OX(OSHOW[i]) * 100).toFixed(2)}%"></button>`).join('');
  const hs = [...$('oeqh').children];
  const put = (i, db) => {
    db = Math.max(-12, Math.min(12, Math.round(db)));
    if(outEq().out === 'off'){ setOut('spk'); renderGlance(); }      // shaping while Off starts the phone's own curve
    if(outCurve()[i] === db){ renderOutEq(); return; }
    setBand(i, db); outEqApply(); renderOutEq();
  };
  let drag = null;
  const at = e => {                                                  // the band nearest the finger across, its dB from the height
    const t = turned(), r = box.getBoundingClientRect();
    const across = t ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width, up = t ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height;
    let i = 0; OSHOW.forEach((f, k) => { if(Math.abs(OX(f) - across) < Math.abs(OX(OSHOW[i]) - across)) i = k; });
    return { i, db: (up - .5) * 30 };
  };
  box.addEventListener('pointerdown', e => {
    const h = at(e); e.preventDefault(); try{ box.setPointerCapture(e.pointerId); }catch(err){}
    drag = { i: h.i }; put(h.i, h.db); hs[h.i].focus({ preventScroll:true });
  });
  box.addEventListener('pointermove', e => { if(drag) put(drag.i, at(e).db); });   // a drag stays on the band it started on
  const up = () => { drag = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('keydown', e => {
    const b = e.target.closest('.oeqh'); if(!b) return;
    const i = +b.dataset.i, v = outCurve()[i];
    const n = { ArrowUp: v + 1, ArrowRight: v + 1, ArrowDown: v - 1, ArrowLeft: v - 1, PageUp: v + 3, PageDown: v - 3, Home: -12, End: 12 }[e.key];
    if(n == null) return;
    e.preventDefault(); put(i, n);
  });
  $('oeqflat').addEventListener('click', () => { flatten(); outEqApply(); renderOutEq(); });
  renderOutEq();
}
const OUT_NAME = Object.fromEntries(OUTS);
const dbText = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
function renderOutEq(){
  const s = outEq(), db = outCurve(), shaped = db.some(v => v), on = s.out !== 'off' && shaped;
  document.querySelectorAll('#oeqout [data-out]').forEach(b => b.setAttribute('aria-pressed', b.dataset.out === s.out));
  [...$('oeqh').children].forEach((h, i) => {
    const top = (OY(db[i]) * 100).toFixed(2) + '%';
    if(h.style.top !== top) h.style.top = top;
    h.classList.toggle('off', s.out === 'off');
    const t = `${OBANDS[i][2] === 'Low' ? 'Low shelf, 80 Hz' : OBANDS[i][2] === 'High' ? 'High shelf, 10 kHz' : OBANDS[i][2].replace('k', ' kHz').replace(/^(\d+)$/, '$1 Hz')}: ${dbText(db[i])} dB`;
    if(h.getAttribute('aria-valuetext') !== t){ h.setAttribute('aria-valuenow', db[i]); h.setAttribute('aria-valuetext', t); }
  });
  $('oeqflat').disabled = s.out === 'off' || !shaped;
  const hr = headroom(db);
  const note = s.out === 'off' ? 'Off: nothing shaped. Phone, Headphones and Car each keep their own curve; drag a dot to start.'
    : `${OUT_NAME[s.out]}: ` + (!shaped ? 'flat. Drag a dot up or down.' : 'shapes everything, the click too.' + (hr >= .1 ? ` ${hr.toFixed(1)} dB down overall, so a boost can’t clip.` : ''));
  if($('oeqnote').textContent !== note) $('oeqnote').textContent = note;
  const dot = on ? '<span class="dot" aria-hidden="true"></span>' : '';
  for(const b of document.querySelectorAll('[data-opens="oeq"]')){
    const l = `${dot}Output EQ <span aria-hidden="true">›</span>`;
    if(b.dataset.label !== l){ b.dataset.label = l; b.innerHTML = l; }
    b.setAttribute('aria-label', 'Output EQ: ' + (on ? OUT_NAME[s.out] : 'off'));
  }
}
const OFREQS = Float32Array.from({ length:160 }, (_, i) => 20 * Math.pow(1000, i / 159));
let outRaf = 0, outAt = 0, oBins = null, oSum = null;
function outLevels(an){                                             // dBFS, a sixth of an octave around each point (a running sum of the bins' power, so wide bands cost no more)
  const n = an.frequencyBinCount;
  if(!oBins || oBins.length !== n){ oBins = new Float32Array(n); oSum = new Float64Array(n + 1); }
  an.getFloatFrequencyData(oBins);
  for(let i = 0; i < n; i++) oSum[i + 1] = oSum[i] + (oBins[i] > -120 ? Math.exp(oBins[i] * .2302585093) : 0);
  const hz = an.context.sampleRate / an.fftSize, k6 = Math.pow(2, 1 / 12);
  return Array.from(OFREQS, f => { const a = Math.max(1, Math.floor(f / k6 / hz)), b = Math.min(n - 1, Math.max(a, Math.ceil(f * k6 / hz)));
    return 10 * Math.log10(Math.max(1e-12, (oSum[b + 1] - oSum[a]) / (b - a + 1))); });
}
// The Mixer's channels (audio.js layerTaps), each as it reaches the speakers: its own spectrum plus the output EQ's curve.
// A channel silent for a second costs nothing (no spectrum is asked of it) and isn't drawn.
let lEq = null, lKey = '', lWave = null; const lHeard = new WeakMap();
function channelLevels(){
  const T = layerTaps(true), cur = outCurve(), now = performance.now(), res = {}; if(!T) return res;
  if(lKey !== cur.join()){ lKey = cur.join(); const hr = headroom(cur); lEq = responseOf(cur, OFREQS).map(v => v - hr); }
  for(const id in T){
    const an = T[id][1]; lWave = lWave || new Float32Array(an.fftSize); an.getFloatTimeDomainData(lWave);
    for(let i = 0; i < lWave.length; i += 7) if(Math.abs(lWave[i]) > 1e-5){ lHeard.set(an, now); break; }
    if(now - (lHeard.get(an) || -1e9) < 1000) res[id] = outLevels(an).map((v, i) => v + lEq[i]);
  }
  return res;
}
// One frame of the output's spectrum on any canvas: Setup's (with the EQ's curve and bands over it), and the Desk's Mixer
// (`plain`: what leaves the app and nothing to edit; `channels`: [id, colour token] each drawn in its own colour, over the
// whole mix in grey; `live` false while stopped).
export function paintOutSpectrum(cv, { plain = false, live = true, channels = null } = {}){
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if(!w || !h) return;
  if(cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  // the Mixer's: the numbers keep a row of their own under the picture, and it spans −12…−90 dBFS, where a mix sits
  const ph = plain ? h - 17 : h, top = plain ? 12 : 0, span = plain ? 78 : 96;
  const X = f => w * OX(f), Yc = db => h * OY(db), Ys = db => ph * Math.min(1.05, Math.max(0, (-db - top) / span));
  const an = outAnalyser(), playing = live && an && an.context.state === 'running';
  g.strokeStyle = col('--border-color'); g.lineWidth = 1; g.setLineDash([3, 3]);
  for(const f of [100, 1000, 10000]){ g.beginPath(); g.moveTo(X(f), 0); g.lineTo(X(f), ph); g.stroke(); }
  if(!plain){ g.beginPath(); g.moveTo(0, Yc(0)); g.lineTo(w, Yc(0)); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = col('--text-muted'); g.font = (plain ? '12px ' : '10px ') + (col('--font-mono') || 'monospace');
  if(playing){
    const area = (lv, color, fill, line) => {
      const edge = () => OFREQS.forEach((f, i) => g.lineTo(X(f), Ys(lv[i])));
      g.beginPath(); g.moveTo(0, ph * 1.05); edge(); g.lineTo(w, ph * 1.05); g.closePath(); g.globalAlpha = fill; g.fillStyle = color; g.fill(); g.globalAlpha = 1;
      if(line){ g.beginPath(); edge(); g.strokeStyle = color; g.lineWidth = line; g.stroke(); }
    };
    g.save(); g.beginPath(); g.rect(0, 0, w, ph); g.clip();
    area(outLevels(an), col(channels ? '--text-muted' : '--primary'), channels ? .22 : .28, plain && !channels ? 1.6 : 0);
    if(channels){ const ls = channelLevels(); for(const [id, c] of channels) if(ls[id]) area(ls[id], col(c), .13, 1.6); }
    g.restore();
    g.fillStyle = col('--text-muted');
  } else if(!plain) g.fillText('Start to see what’s playing', 6, h - 18);
  if(!plain){
    const cur = outCurve(), eq = responseOf(cur, OFREQS); g.textAlign = 'center';
    OBANDS.forEach(([, , l], i) => g.fillText(`${l} ${dbText(cur[i])}`, Math.max(26, Math.min(w - 26, X(OSHOW[i]))), 12));
    g.textAlign = 'left';
    g.beginPath(); OFREQS.forEach((f, i) => { const y = Math.max(1, Math.min(h - 1, Yc(eq[i]))); i ? g.lineTo(X(f), y) : g.moveTo(X(f), y); });
    g.strokeStyle = col('--primary'); g.lineWidth = 1.6; g.stroke();
  }
  if(plain){ g.strokeStyle = col('--border-color'); g.lineWidth = 1; g.beginPath(); g.moveTo(0, ph + .5); g.lineTo(w, ph + .5); g.stroke(); g.textAlign = 'center'; }
  [['100', 100], ['1k', 1000], ['10k', 10000]].forEach(([t, f]) => g.fillText(t, X(f) + (plain ? 0 : 3), h - 4));
  g.textAlign = 'left';
}
function drawOut(){
  outRaf = 0;
  if(!sheetOpen() || currentTab !== 'oeq' || document.hidden) return;
  const now = performance.now();
  if(now - outAt >= 33){ outAt = now; paintOutSpectrum($('oeqspec')); }
  outRaf = requestAnimationFrame(drawOut);
}
function kickOut(){ if(!outRaf) outRaf = requestAnimationFrame(drawOut); }
export function kickSpectrum(){ if(!specRaf) specRaf = requestAnimationFrame(drawSpectrum); }
export function initSheet(){
  syncTabs();
  tabs.forEach(t => t.addEventListener('click', () => { selectTab(t.dataset.tab); $('sheetback').focus({preventScroll:true}); }));
  $('sheetback').addEventListener('click', () => {
    const was = currentTab, from = subBack.pop();
    if(SUBS.includes(was) && from && from !== 'list' && modeTabs().some(t => t.dataset.tab === from)){   // back to the panel that opened it
      selectTab(from);
      const b = $(tabs.find(t => t.dataset.tab === from).getAttribute('aria-controls')).querySelector(`[data-opens="${was}"]`); if(b) b.focus({preventScroll:true});
      return;
    }
    subBack = []; selectTab('list'); (tabs.find(t => t.dataset.tab === was) || tabs[0]).focus({preventScroll:true});
  });
  $('gv-recents').addEventListener('click', e => { const b = e.target.closest('[data-preset]'); if(b){ glanceHooks.load(b.dataset.preset, b.dataset.mix); refreshRecents(); } });   // the loaded setup is now the current one, so it leaves the row
  $('sheetdone').addEventListener('click', closeSheet);
  scrim.addEventListener('click', closeSheet);
  addEventListener('keydown', e => { if(e.key === 'Escape' && sheetState === 'open'){ e.preventDefault(); closeSheet(); } });
  // Drag the handle/header down to dismiss. In night mode on an upright phone the sheet is rotated 90°,
  // so "down" for the sheet is the finger moving left across the glass.
  let drag = null;
  const along = e => turned()
                     ? drag.x - e.clientX : e.clientY - drag.y;
  sheetHead.addEventListener('pointerdown', e => {
    if(e.target.closest('button')) return;
    drag = { x:e.clientX, y:e.clientY, t:performance.now(), d:0 }; sheet.style.transition = 'none'; sheetHead.setPointerCapture(e.pointerId);
  });
  sheetHead.addEventListener('pointermove', e => { if(!drag) return; drag.d = Math.max(0, along(e)); sheet.style.transform = `translateY(${drag.d}px)`; });
  const end = () => {
    if(!drag) return;
    const fast = drag.d / Math.max(1, performance.now() - drag.t) > .6;
    sheet.style.transition = ''; sheet.style.transform = '';
    if(drag.d > 90 || (fast && drag.d > 20)) closeSheet();
    drag = null;
  };
  sheetHead.addEventListener('pointerup', end); sheetHead.addEventListener('pointercancel', end);
}

// ---- two switches in the nav: Night (dim red colours) and Turn (the layout sideways, for a phone lying on its side
//      with rotation lock on; a PWA can't rotate the screen itself). They were one setting; apart, you can change
//      settings upright in Night — iOS's own pickers never turn with a CSS-rotated page. ----
export const turned = () => !!document.documentElement.dataset.turn && matchMedia('(orientation: portrait)').matches;   // the page is drawn sideways
export function initNight(){
  const night = $('night'), turn = $('turn'), root = document.documentElement, metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  metas.forEach(m => m.dataset.day = m.content);
  const setNight = on => {
    if(on) root.dataset.theme = 'night'; else delete root.dataset.theme;
    night.textContent = on ? 'Day' : 'Night'; night.setAttribute('aria-pressed', on);
    metas.forEach(m => m.content = on ? '#0A0000' : m.dataset.day);
    try{ localStorage.setItem('backtrack-night', on ? '1' : ''); }catch(e){}
    renderSynth();                                             // (the tone picker's orbs follow the theme)
  };
  const setTurn = on => {
    if(on) root.dataset.turn = 'on'; else delete root.dataset.turn;
    turn.setAttribute('aria-pressed', on); turn.setAttribute('aria-label', on ? 'Turn upright' : 'Turn to landscape');
    try{ localStorage.setItem('backtrack-turn', on ? '1' : ''); }catch(e){}
    dispatchEvent(new Event('resize'));                                      // canvases re-measure in the new layout
  };
  night.addEventListener('click', () => setNight(!root.dataset.theme));
  turn.addEventListener('click', () => setTurn(!root.dataset.turn));
  setNight(!!root.dataset.theme); setTurn(!!root.dataset.turn);             // (the head script applied both before the first paint)
}

// A fresh session starts with an empty text cache, so nothing is skipped because an old frame wrote the same text.
let liveBpm = null;
export function faceReset(){ shown.clear(); liveBpm = null; }

// ---- a quiet one-line message above the thumb row, optionally with one action ("Undo", "Listen") ----
const toastEl = $('toast'); let toastTimer = 0;
export function toast(text, { action, onAction, ms = 3500 } = {}){
  clearTimeout(toastTimer);
  toastEl.innerHTML = ''; toastEl.append(text);
  if(action){ const b = document.createElement('button'); b.textContent = action; b.addEventListener('click', () => { toastEl.classList.remove('on'); onAction && onAction(); }); toastEl.append(b); }
  toastEl.classList.add('on');
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
}

// ---- Setup ▸ Save ▸ Send to Cardputer: a link to the Cardputer's own page with the setup behind its # (cardputer.js).
//      render() keeps it on the setup showing. It's there only in Groove, the one mode the Cardputer reads, and only once
//      an address is kept (Labs ▸ Cardputer, or Change beside it), so nobody without a Cardputer meets it. ----
function cardSync(preset = presetString()){
  const at = cardAddress(), a = $('cardsend');
  $('cardrow').hidden = !at || S.mode !== 'groove'; $('cardat').textContent = at;
  if(at) a.href = cardLink(at, preset); else a.removeAttribute('href');
}
function initCardputer(){
  const field = $('cardaddr'), forget = $('cardforget');
  const show = why => {   // why: what's wrong with what was typed, which then stays to be put right
    const at = cardAddress(); if(!why) field.value = at;
    field.setAttribute('aria-invalid', !!why); forget.hidden = !at;
    $('cardsay').textContent = why ? why + (at ? ` For now it stays ${at}.` : '')
      : at ? 'Kept. In Groove, Send to Cardputer is on Save, under Share this setup.' : CARDHINT;
    cardSync();
  };
  const remove = () => {
    const at = cardAddress(); keepAddress(''); show();
    if(at) toast('Address removed', { action:'Keep it', ms:6000, onAction:() => { keepAddress(at); show(); } });
  };
  field.addEventListener('change', () => {
    const { address, why } = readAddress(field.value);
    if(why) show(why); else if(!address) remove(); else show(keepAddress(address) ? '' : 'This browser keeps no settings, so the address can’t stay here.');
  });
  field.addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); field.blur(); }        // Return keeps it (the change follows the blur)
    else if(e.key === 'Escape'){ e.stopPropagation(); show(); field.blur(); }   // Esc puts the kept one back; the sheet stays
  });
  forget.addEventListener('click', e => { remove(); if(!e.detail) field.focus(); });   // (from the keyboard: the button has just gone)
  show();
}

// Setup ▸ Save ▸ Labs (2026-12-21, David: "For each of these labs and any other experimental features, can we have an easy
// way to access them within the app?"): the lab pages are plain links; the flags (?tap ?feel ?lab ?xray) are switches that
// reload this address with the flag added or taken out (it then rides along in the address, as before).
export function labFlags(){
  for(const a of document.querySelectorAll('#panel-labs [data-flag]')){
    const f = a.dataset.flag, u = new URL(location.href), on = u.searchParams.has(f);
    if(on){ u.searchParams.delete(f); a.href = u.pathname + u.search; } else a.href = u.pathname + (u.search ? u.search + '&' : '?') + f;
    const name = a.querySelector('b').firstChild.textContent; a.querySelector('i').textContent = on ? 'On' : 'Off';
    a.setAttribute('aria-label', `${name}: ${on ? 'on, tap to turn it off' : 'off, tap to turn it on'}`);
  }
}
