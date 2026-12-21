// The View: which picture the full-screen view shows, its live preview in Setup ▸ View, and changing it while playing
// (‹ ›, a sideways swipe, ←/→). Groove: the beats view's own cells, or one of the canvas views in js/views.js.
// Noise breathing (Pace ▸ Breath): the tide circle, or one of the breath pictures (box, water, flower, lazy 8, star,
// glow). Device-only, like night mode: a link never changes how your screen looks.
import { S, meter, cells as cellsNow, LAB, durs } from './state.js';
import { makeTimeline, setupOf, restIn } from './timeline.js';
import { clock, barIsRest } from './groove.js';
import { where } from './breath.js';
import { frameAt, drawViz, drawBreath, observe, SWAYS, BSTYLES, howText } from './views.js';
import { stickingOf, beatOf } from './machine.js';
import { grid } from './grid.js';
import { staffInfo } from './staff.js';
import { keysInfo, VOICES, voiceNote } from './keys.js';
import { windInfo, WINDS, wind, setWind, windToken } from './wind.js';
import { fretInfo, TUNES, strings, setStrings, stringsToken, tuneOf, parseStrings, stringsText, capo, setCapo } from './fret.js';
import { $, sheetOpen, turned, glanceView, setViewTokens, writeUrl } from './ui.js';
import { outAnalyser } from './audio.js';
import { createSpectro } from './spectro.js';

// The Sway pictures (side to side, full width) share one chip; ‹ › and swipes step through each of them.
export const VIEWS = { grid:'Grid', sticks:'Letters', kit:'Kit', body:'Body', quad:'Quadrants', staff:'Staff', fret:'Frets', power:'Power chords', holes:'Holes', hchord:'Chord holes', keys:'Keys', spectro:'Spectrogram', steps:'Steps', count:'Count', sweep:'Sweep', ring:'Ring', pendulum:'Pendulum', bounce:'Bounce', pulse:'Pulse', lane:'Lane', ...SWAYS };
const VKEYS = Object.keys(VIEWS), BKEYS = Object.keys(BSTYLES), SPANS = ['1', '2', '4'], SUBS = ['click', '1', '2', '3', '4'], DIRS = ['loop', 'swing', 'snake', 'snakeb'];
// Sticking has four pictures under one chip too, for a Machine beat: Kit (the kit from above), Letters (the bar's
// steps), Body (the meter in the trunk, the strokes as weights thrown and landing) and Quadrants (each limb's bar in
// its corner of the body: dots for the hands, boxes for the feet).
const STICKS = ['kit', 'sticks', 'body', 'quad'], isStick = k => STICKS.includes(k);
// The drone's chords have three pictures under one chip, Chords: Staff (a grand staff), Frets (chord boxes for any strings)
// and Power chords (the same boxes with the root and 5th only), and for a wind instrument (js/wind.js) Finger holes: the key's
// notes low to high, the chord lit, or the chord's own notes big (hchord)
const HARMS = ['staff', 'fret', 'power', 'holes', 'hchord', 'keys'], isWind = k => k === 'holes' || k === 'hchord', isHarm = k => HARMS.includes(k);
const CHIPS = [...Object.keys(VIEWS).filter(k => !SWAYS[k] && !STICKS.includes(k) && k !== 'fret' && k !== 'power' && !isWind(k) && k !== 'keys' || k === 'sticks'), 'sway'], isSway = k => !!SWAYS[k];
const DEF = { style:'grid', sub:'4', span:'1', dir:'loop', full:'side', sway:'glide', stick:'kit', harm:'staff', pace:'1', ease:'smooth', bstyle:'tide', border:'off', voice:'led' };
const OK = { style:VKEYS, sub:SUBS, span:SPANS, dir:DIRS, full:['side', 'always'], sway:Object.keys(SWAYS), stick:STICKS, harm:HARMS, pace:['1', '2', 'bar'], ease:['smooth', 'even', 'still'], bstyle:BKEYS, border:['off', 'on'], voice:Object.keys(VOICES) };
const V = { ...DEF };   // full: 'side' (turned) | 'always' (upright too); sway: the last Sway picture; pace: beats per side; bstyle: the breath's picture
let savedView = null;
try{ savedView = localStorage.getItem('backtrack-view'); Object.assign(V, JSON.parse(savedView || '{}')); }catch(e){}
// The View travels in a link as a starting point too (&d=…, see state.js deviceTokens): vs-steps, vb-box, vr-on … only
// what isn't default. A page with no View saved yet adopts it; one with its own keeps it.
const VT = { style:'vs', sub:'vu', span:'vn', dir:'vd', full:'vf', sway:'vw', stick:'vk', harm:'vh', pace:'vp', ease:'ve', bstyle:'vb', border:'vr', voice:'vv' };
if(!savedView){
  const d = new URLSearchParams(location.search).get('d') || '';
  for(const t of d.split('/')){ const m = /^(v[a-z])-([a-z0-9]+)$/.exec(t), k = m && Object.keys(VT).find(x => VT[x] === m[1]); if(k && OK[k].includes(m[2])) V[k] = m[2]; }
}
setViewTokens(() => [...Object.keys(VT).filter(k => String(V[k]) !== String(DEF[k])).map(k => `${VT[k]}-${V[k]}`), ...stringsToken(), ...windToken()]);
const bigCv = $('bigviz'), prevCv = $('vprev'), thumbCv = $('gvthumb'), beats = $('beats'), panel = $('panel-view'), list = $('panel-list');
[bigCv, prevCv, thumbCv].forEach(observe);
// The breath's pictures: Noise breathing (Pace ▸ Breath, v130; the Breathe mode until then), from its pattern
const breathing = () => S.mode === 'noise' && !!S.nbr;
const bpat = () => durs(S.nbr || '4-4-4-4');
const breathy = () => S.mode === 'groove' || breathing();

// The view's grid: the bar's pulses × a subdivision (or the click pattern's), over 1–4 bars, at most 32 cells. Grid is
// the beats view's own cells (one bar of the click's), so its preview uses those. Worked out when settings change
// (viewChanged(), from app.js's update()), never per frame.
let sh = null;
function shape(k = V.style){
  if(k === V.style && sh) return sh;
  const M = meter(), sw = isSway(k), grid1 = k === 'grid' || sw;   // Sway moves by beats; its cells are just the pulses (for rests)
  let r;
  if(isStick(k)) r = { n: M.top * 4, span: 1, dir:'loop', G: grid(M.top * 4, 1, M), rest:restMemo, lb:16 };   // a Machine beat's sixteenths (4/4)
  else {
    const sub = sw ? 1 : grid1 || V.sub === 'click' ? cellsNow().sub : Math.min(+V.sub, M.unit === 1 ? 4 : 2), per = M.top * sub;
    let span = grid1 ? 1 : +V.span; while(span > 1 && per * span > 32) span /= 2;
    const n = per * span;
    r = { n, span, dir: grid1 ? 'loop' : V.dir, G: grid(n, span, M), rest:restMemo, lb:16, pace:V.pace, ease:V.ease };
  }
  if(k === V.style) sh = r;
  return r;
}
let chipMode = '';
const chipKey = () => S.mode === 'noise' ? 'breath' : 'groove';   // Noise lists the breath's pictures
// The Staff view's chords for the bar under way: worked out when the bar (or the timeline, or a setting) changes
let stf = null;
function withStaff(F, tl, pos, k = V.style){
  if(!isHarm(k)) return F;
  const bar = tl.at(pos).bar;
  if(!stf || stf.tl !== tl || stf.bar !== bar || stf.style !== k) stf = { tl, bar, style:k, I: k === 'staff' ? staffInfo(bar, tl.routine || null) : k === 'keys' ? keysInfo(bar, tl.routine || null, V.voice) : isWind(k) ? windInfo(bar, tl.routine || null, k === 'hchord') : fretInfo(bar, tl.routine || null, k === 'power') };
  F[k === 'power' ? 'fret' : isWind(k) ? 'wind' : k] = stf.I; return F;
}
export function viewChanged(){ sh = null; bd = null; stf = null; if(chipKey() !== chipMode) sync(); else stickNote(); }
// drop-out lookups, cached for the few bars on screen (a view asks for every cell, every frame)
const rb = new Float64Array(8).fill(NaN), rv = new Uint8Array(8); let rtl = null;
function restMemo(b){
  if(rtl !== clock.tl){ rtl = clock.tl; rb.fill(NaN); }
  const k = ((b % 8) + 8) % 8; if(rb[k] !== b){ rb[k] = b; rv[k] = barIsRest(b) ? 1 : 0; }
  return rv[k] === 1;
}

function sync(){
  for(const k in DEF) if(!OK[k].includes(String(V[k]))) V[k] = DEF[k];
  if(isSway(V.style)) V.sway = V.style;
  if(isStick(V.style)) V.stick = V.style;
  if(isHarm(V.style)) V.harm = V.style;
  try{ localStorage.setItem('backtrack-view', JSON.stringify(V)); }catch(e){}
  writeUrl();                                                        // the View is part of the link's starting point
  const br = chipKey() === 'breath', sw = !br && isSway(V.style), st = !br && isStick(V.style);
  document.body.dataset.view = LAB ? 'lab' : V.style; document.body.dataset.bview = V.bstyle; document.body.dataset.full = V.full; document.body.dataset.border = V.border;
  if(chipMode !== chipKey()){                                          // each mode lists its own pictures
    chipMode = chipKey();
    const chip = k => `<button class="btn" data-v="${k}">${br ? BSTYLES[k] : k === 'sway' ? 'Sway' : k === 'sticks' ? 'Sticking' : k === 'staff' ? 'Chords' : VIEWS[k]}</button>`;
    // the breath's seven keep the even grid
    $('vchips').classList.toggle('rows', !br);
    // Groove's thirteen: three rows of their own widths, the pictures of the music first (Grid, Sticking, Chords,
    // Spectrogram), then the moving ones five and four
    $('vchips').innerHTML = br ? BKEYS.map(chip).join('') : [CHIPS.slice(0, 4), CHIPS.slice(4, 9), CHIPS.slice(9)].map(r => `<div class="vrow">${r.map(chip).join('')}</div>`).join('');
  }
  document.querySelectorAll('#vchips [data-v]').forEach(b => b.setAttribute('aria-pressed', br ? b.dataset.v === V.bstyle : b.dataset.v === V.style || (sw && b.dataset.v === 'sway') || (st && b.dataset.v === 'sticks') || (!br && isHarm(V.style) && b.dataset.v === 'staff')));
  for(const k of ['sub', 'span', 'dir']){ $('v' + k).value = V[k]; $('v' + k).disabled = V.style === 'grid'; }   // Grid is the beats view as it is
  $('vgridf').hidden = br || sw || st || isHarm(V.style) || V.style === 'spectro'; $('vspecnote').hidden = br || V.style !== 'spectro'; $('vfretf').hidden = br || !isHarm(V.style); $('vharm').value = V.harm; $('vstrf').hidden = V.style === 'staff' || isWind(V.style) || V.style === 'keys'; $('vcapof').hidden = V.style === 'staff' || isWind(V.style) || V.style === 'keys'; $('vvoicef').hidden = V.style !== 'keys'; $('vkeysnote').hidden = br || V.style !== 'keys'; $('vvoice').value = V.voice; $('vvoiceshow').textContent = VOICES[V.voice].toLowerCase(); $('vkeysnote').textContent = voiceNote(V.voice); $('vwindf').hidden = !isWind(V.style); $('vwind').value = wind(); showStrings(); $('vswayf').hidden = br || !sw;   // Sway has its own row: which one, its pace, its motion; Breathe needs neither
  $('vstickf').hidden = !st; $('vstaffnote').hidden = br || V.style !== 'staff'; $('vstick').value = V.stick; stickNote();    // Sticking's row: which picture, and what the beat's sticking does
  for(const k of ['sway', 'pace', 'ease']) $('v' + k).value = V[k];
  $('vfull').checked = V.full === 'always';
  $('vborder').checked = V.border === 'on'; $('vborderrow').hidden = br;   // Groove's bars only
  $('vname').textContent = br ? BSTYLES[V.bstyle] : VIEWS[V.style];
  const subs = { click:"the click's", 1:'beats', 2:'8ths', 3:'triplets', 4:'16ths' };   // the Setup list's View row
  glanceView(br ? BSTYLES[V.bstyle] : VIEWS[V.style], br ? 'breathing picture' : V.style === 'grid' ? 'the beats, as they are' : V.style === 'kit' ? 'hands and feet on the kit' : V.style === 'body' ? 'the beat through the body' : V.style === 'quad' ? 'each limb in its corner' : V.style === 'staff' ? 'the drone on the staff' : V.style === 'keys' ? `piano · ${VOICES[V.voice].toLowerCase()}` : V.style === 'spectro' ? 'the sound, low to high' : isWind(V.style) ? WINDS[wind()].name : V.style === 'fret' || V.style === 'power' ? stringsText(strings()) + (capo() ? ` · ${capoWord(capo())}` : '') : V.style === 'sticks' ? 'hands and feet, step by step' : sw ? 'side to side' : `${subs[V.sub]} · ${V.span} bar${V.span === '1' ? '' : 's'}`,
    [V.full === 'always' && 'full screen upright', !br && V.border === 'on' && 'bar border'].filter(Boolean));
  sh = null; kick();
}
export function setView(p){ Object.assign(V, p); sync(); }
// Frets' strings (the phone's own, js/fret.js): a menu of tunings and, beside it, the strings as text to change
const capoWord = c => c === 'a' ? 'capo auto' : c ? `capo ${c}` : 'no capo';
function showStrings(){
  const a = strings(), k = tuneOf(a);
  $('vstrings').value = k || 'own'; $('vstrshow').textContent = k ? TUNES[k][0] : 'your own';
  if(document.activeElement !== $('vstrtext')) $('vstrtext').value = stringsText(a);
  const c = capo(); $('vcapo').value = String(c); $('vcaposhow').textContent = capoWord(c);
}
function newStrings(a){ setStrings(a); stf = null; showStrings(); writeUrl(); sync(); }
// Setup ▸ View's line beside Sticking's picture: how the beat showing is played (as programmed, moved, simplified) and its note
let noteKey = null;
function stickNote(){
  if(!isStick(V.style) || breathing()) return;
  const id = setupOf(S).beat, k = id || '-'; if(k === noteKey) return; noteKey = k;
  const s = id && stickingOf(id);
  $('vsticknote').textContent = s ? `${beatOf(id).name}: ${howText(s.how)}.${s.note ? ' ' + s.note : ''}` : id && beatOf(id) && beatOf(id).edited ? 'Sticking shows the beats as they come. This one is edited: Original on the Drum tab puts it back.' : 'Sticking shows with a Machine beat: Setup ▸ Groove ▸ Sound ▸ Machine.';
}
const step = d => breathing() ? setView({ bstyle: BKEYS[(BKEYS.indexOf(V.bstyle) + d + BKEYS.length) % BKEYS.length] })
  : setView({ style: VKEYS[(VKEYS.indexOf(V.style) + d + VKEYS.length) % VKEYS.length] });

// ---- the bar border: a thin line round the edge of the full-screen view; the side for the bar you're in lights up on its
//      downbeat and stays lit for the bar (top = bar 1, right = 2, bottom = 3, left = 4), so a lap is a 4-bar phrase, and
//      dots on the top edge count the laps of a longer loop (the current one filled). A whole side lights at once rather
//      than drawing along: the long and short sides would move at different speeds (David, 2026-09-30). The corners stay
//      unlit. From the timeline, so it's exact through ramps and in any meter; a drop-out bar's side is faint and dashed.
//      SVG, so it sits over the Grid and the canvases. ----
const NS = 'http://www.w3.org/2000/svg';
function makeBorder(svg){
  const B = { svg, w:0, trk:null, sides:[], laps:[], cx:0, gap:10, key:'' };
  const mk = (tag, cls) => { const e = document.createElementNS(NS, tag); e.setAttribute('class', cls); svg.appendChild(e); return e; };
  B.trk = mk('path', 'trk');
  for(let i = 0; i < 4; i++) B.sides.push(mk('path', 'side'));
  for(let i = 0; i < 4; i++) B.laps.push(mk('circle', 'lap'));
  if(window.ResizeObserver) new ResizeObserver(() => { B.w = 0; }).observe(svg);   // laid out again on the next frame
  return B;
}
function layoutBorder(B){
  const w = B.svg.clientWidth, h = B.svg.clientHeight; if(!w || !h) return false;
  const small = h < 150, d = small ? 3 : 5, r = Math.min(small ? 8 : 34, w / 4, h / 4), A = `A ${r} ${r} 0 0 1`;
  const x0 = d, y0 = d, x1 = w - d, y1 = h - d;
  B.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  B.trk.setAttribute('d', `M ${x0 + r} ${y0} H ${x1 - r} ${A} ${x1} ${y0 + r} V ${y1 - r} ${A} ${x1 - r} ${y1} H ${x0 + r} ${A} ${x0} ${y1 - r} V ${y0 + r} ${A} ${x0 + r} ${y0} Z`);
  [`M ${x0 + r} ${y0} H ${x1 - r}`, `M ${x1} ${y0 + r} V ${y1 - r}`, `M ${x1 - r} ${y1} H ${x0 + r}`, `M ${x0} ${y1 - r} V ${y0 + r}`]
    .forEach((p, i) => B.sides[i].setAttribute('d', p));
  const y = y0 + (small ? 6 : 11); B.gap = small ? 7 : 11; B.cx = w / 2;
  B.laps.forEach(c => { c.setAttribute('cy', y); c.setAttribute('r', small ? 1.6 : 2.4); });
  B.w = w; B.key = ''; return true;
}
// bar: the timeline's bar (below 0 in the count-in), lb: loop bars, rest: a drop-out bar. Touches the DOM only when the
// bar changes.
function drawBorder(B, bar, lb, rest){
  if(!B.w && !layoutBorder(B)) return;
  const key = `${bar}/${lb}/${rest}`; if(key === B.key) return; B.key = key;
  const count = bar < 0, side = count ? -1 : ((bar % 4) + 4) % 4, laps = Math.max(1, Math.floor(lb / 4)), lap = count ? -1 : Math.floor((((bar % lb) + lb) % lb) / 4);
  B.svg.classList.toggle('count', count);
  B.sides.forEach((p, i) => { p.classList.toggle('on', i === side); p.classList.toggle('rest', i === side && rest); });
  B.laps.forEach((c, i) => { const on = laps > 1 && i < laps; c.style.display = on ? '' : 'none';
    if(on){ c.setAttribute('cx', B.cx + (i - (laps - 1) / 2) * B.gap); c.classList.toggle('on', i <= lap); } });
}
const bigB = makeBorder($('bborder')), prevB = makeBorder($('pborder'));
function borderAt(B, tl, pos, lb, rest){ const bar = tl.at(pos).bar; drawBorder(B, bar, lb, rest(bar)); }

// ---- the Spectrogram's history: the output EQ's analyser (already there, after everything the app plays), read at most
//      30 times a second and only while the Spectrogram shows. Its smoothing is lighter for this read (the EQ panel's
//      spectrum keeps its own), so a drum hit stays a short stripe. Kept across views, a long gap clears it (spectro.js). ----
const outSpec = createSpectro({ lo:22, hi:132, rps:2, seconds:16 }), SF = { s:outSpec, now:0 };
function specFrame(){
  const an = outAnalyser(); SF.now = performance.now() / 1000;
  if(an && an.context.state === 'running'){ const k = an.smoothingTimeConstant; an.smoothingTimeConstant = .4; outSpec.push(an, SF.now); an.smoothingTimeConstant = k; }
  return SF;
}
// ---- per frame while a groove plays (called from app.js's tick with the same position the circle uses) ----
let live = null;
export function viewFrame(pos){
  if(LAB || !clock.tl){ live = null; return; }
  const big = V.style !== 'grid', prev = previewing(), th = listing();
  live = true;                                                       // (the silent preview stays off while playing)
  if(V.border === 'on'){
    if(beats.clientWidth) borderAt(bigB, clock.tl, pos, clock.loopBars, restMemo);
    if(prev) borderAt(prevB, clock.tl, pos, clock.loopBars, restMemo);
  }
  if(!big && !prev && !th) return;                                   // Grid on its own: the beats view draws itself
  const o = shape(); o.lb = clock.loopBars;
  const F = withStaff(frameAt(clock.tl, pos, o), clock.tl, pos);
  F.spec = V.style === 'spectro' ? specFrame() : null;
  if(big && beats.clientWidth) drawViz(bigCv, V.style, F);
  if(prev) drawViz(prevCv, big ? V.style : 'dots', F);
  if(th) drawViz(thumbCv, big ? V.style : 'dots', F);
}
// ---- per frame while breathing: w = where() (the same moment the circle and the swell use), t = seconds since the
//      first inhale. Tide on its own is the DOM circle, so nothing to draw. ----
const B = { d:[4, 4, 4, 4], t:0 };
let bd = null;
export function viewBreath(w, t, d){
  live = true;
  const big = V.bstyle !== 'tide', prev = previewing(), th = listing();
  if(!big && !prev && !th) return;
  Object.assign(B, w); B.d = d; B.t = t;
  if(big && beats.clientWidth) drawBreath(bigCv, V.bstyle, B);
  if(prev) drawBreath(prevCv, V.bstyle, B);
  if(th) drawBreath(thumbCv, V.bstyle, B);
}
// ---- Focus's pictures (desk.js, 2026-12-19): one of these canvas pictures in Focus, at its own style whatever the View
//      is, from the playing timeline at pos, or stopped (pos null) from the first downbeat of the settings as they stand.
//      Keys keeps the View's voicing, Frets its strings and capo. Returns false until the canvas has a size. ----
let fst = null;
export function focusPicture(cv, style, pos){
  const playing = pos != null && !!clock.tl;
  let tl, rest, lb;
  if(playing){ tl = clock.tl; rest = restMemo; lb = clock.loopBars; }
  else { const setup = setupOf(S), k = JSON.stringify(setup); if(!fst || fst.k !== k) fst = { k, tl:makeTimeline(setup) }; tl = fst.tl; rest = b => restIn(S.drop, b); lb = +S.bars; pos = 0; }
  const F = withStaff(frameAt(tl, pos, { ...shape(style), rest, lb }), tl, pos, style);
  F.spec = style === 'spectro' && playing ? specFrame() : null;
  return drawViz(cv, style, F);
}
export { observe as observeCanvas };
export function viewStop(){ live = null; kick(); }

// ---- the preview in Setup ▸ View: live while playing; otherwise a silent run of the current settings ----
const previewing = () => sheetOpen() && !panel.hidden && !panel.classList.contains('behind');
// the View row's small picture in the Setup list: the same picture, running whenever the list shows (Groove, Noise breathing)
const listing = () => sheetOpen() && !list.classList.contains('behind') && breathy() && !LAB;
let prevRaf = 0, prevKey = '', prevTl = null, prevStart = performance.now();
function previewLoop(perf){
  prevRaf = 0;
  const prev = previewing(), th = listing();
  if((!prev && !th) || document.hidden || live) return;
  if(breathing()){                                                   // the pattern as it stands, breathing silently
    if(!bd){ bd = bpat(); prevStart = perf; }
    const t = (perf - prevStart) / 1000;
    Object.assign(B, where(t, bd)); B.d = bd; B.t = t;
    if(prev) drawBreath(prevCv, V.bstyle, B);
    if(th) drawBreath(thumbCv, V.bstyle, B);
  } else {
    const setup = setupOf(S), k = JSON.stringify(setup);
    if(k !== prevKey){ prevKey = k; prevTl = makeTimeline(setup); prevStart = perf; }
    const o = shape(), pos = (perf - prevStart) / 1000, rest = b => restIn(S.drop, b);
    const F = withStaff(frameAt(prevTl, pos, { ...o, rest, lb:+S.bars }), prevTl, pos);
    F.spec = null;
    if(prev) drawViz(prevCv, V.style === 'grid' ? 'dots' : V.style, F);
    if(th) drawViz(thumbCv, V.style === 'grid' ? 'dots' : V.style, F);
    if(prev && V.border === 'on') borderAt(prevB, prevTl, pos, +S.bars, rest);
  }
  prevRaf = requestAnimationFrame(previewLoop);
}
// ---- stopped from the full-screen view, the picture stays (2026-12-14, David: "a way to start and stop when I have a full
//      screen view"): one still frame, the first downbeat of the settings as they stand, drawn again when the View changes ----
const stillShown = () => document.body.dataset.still === 'true' && !LAB && breathy();
let stillRaf = 0;
function stillFrame(){
  stillRaf = 0;
  if(live || !stillShown() || !beats.clientWidth) return;
  if(breathing()){ if(V.bstyle !== 'tide'){ const d = bpat(); Object.assign(B, where(0, d)); B.d = d; B.t = 0; drawBreath(bigCv, V.bstyle, B); } return; }
  const setup = setupOf(S), tl = makeTimeline(setup), rest = b => restIn(S.drop, b);
  if(V.border === 'on'){ bigB.key = ''; borderAt(bigB, tl, 0, +S.bars, rest); }
  if(V.style === 'grid') return;
  const F = withStaff(frameAt(tl, 0, { ...shape(), rest, lb:+S.bars }), tl, 0); F.spec = null;
  if(!drawViz(bigCv, V.style, F) && stillTries++ < 20) stillRaf = requestAnimationFrame(stillFrame);   // not measured yet: the next frame
}
let stillTries = 0;
if(window.ResizeObserver) new ResizeObserver(() => kick()).observe(beats);   // turned, rotated, or just shown: draw it again at its size
export function kick(){ if(!stillRaf){ stillTries = 0; stillRaf = requestAnimationFrame(stillFrame); }
  if(!prevRaf && (previewing() || listing()) && !document.hidden && !live) prevRaf = requestAnimationFrame(previewLoop); }

export function initViewer(){
  $('vchips').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if(!b) return;
    if(chipKey() === 'breath') setView({ bstyle: b.dataset.v }); else setView({ style: b.dataset.v === 'sway' ? V.sway : b.dataset.v === 'sticks' ? V.stick : b.dataset.v === 'staff' ? V.harm : b.dataset.v }); });
  $('vharm').addEventListener('change', () => setView({ style: $('vharm').value }));
  $('vvoice').addEventListener('change', () => { stf = null; setView({ voice: $('vvoice').value }); });
  $('vwind').innerHTML = Object.entries(WINDS).map(([k, w]) => `<option value="${k}">${w.name}</option>`).join('');
  $('vwind').addEventListener('change', () => { setWind($('vwind').value); stf = null; writeUrl(); sync(); });
  $('vsway').innerHTML = Object.entries(SWAYS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  for(const k of ['sub', 'span', 'dir', 'pace', 'ease']) $('v' + k).addEventListener('change', () => setView({ [k]: $('v' + k).value }));
  $('vsway').addEventListener('change', () => setView({ style: $('vsway').value }));
  $('vstick').addEventListener('change', () => setView({ style: $('vstick').value }));
  const opt = ([k, [t, a]]) => `<option value="${k}">${t}: ${stringsText(a)}</option>`, T = Object.entries(TUNES);
  $('vstrings').innerHTML = `<optgroup label="Guitar">${T.slice(0, 5).map(opt).join('')}</optgroup><optgroup label="Others">${T.slice(5).map(opt).join('')}</optgroup><option value="own">Your own: type them in</option>`;
  $('vcapo').addEventListener('change', () => { const v = $('vcapo').value; setCapo(v === 'a' ? 'a' : +v); stf = null; showStrings(); writeUrl(); sync(); });
  $('vstrings').addEventListener('change', () => { const k = $('vstrings').value;
    if(TUNES[k]) newStrings(TUNES[k][1]); else { showStrings(); $('vstrtext').focus(); $('vstrtext').select(); } });
  // typed strings take effect when they read as 3–8 strings; Return or leaving the field tidies the text
  const typed = () => { const a = parseStrings($('vstrtext').value); if(a){ setStrings(a); stf = null; const k = tuneOf(a); $('vstrings').value = k || 'own'; $('vstrshow').textContent = k ? TUNES[k][0] : 'your own'; writeUrl(); kick(); } return a; };
  $('vstrtext').addEventListener('input', () => { $('vstrtext').classList.toggle('bad', !typed()); });
  $('vstrtext').addEventListener('change', () => { $('vstrtext').classList.remove('bad'); $('vstrtext').value = stringsText(strings()); sync(); });
  $('vstrtext').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); $('vstrtext').blur(); }
    if(e.key === 'Escape'){ e.stopPropagation(); $('vstrtext').value = stringsText(strings()); $('vstrtext').classList.remove('bad'); $('vstrtext').blur(); } });
  $('vfull').addEventListener('change', () => setView({ full: $('vfull').checked ? 'always' : 'side' }));
  $('vborder').addEventListener('change', () => setView({ border: $('vborder').checked ? 'on' : 'off' }));
  // in the full-screen view: ‹ View › (a tap there doesn't stop), a sideways swipe, or ←/→ — Groove and Noise breathing
  const mine = () => !LAB && breathy();
  $('vpick').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if(b) step(+b.dataset.d); });
  // (the full-screen view has touch-action:none, so a finger's drag reaches us instead of becoming a scroll)
  let sw = null, swiped = false;
  beats.addEventListener('pointerdown', e => { swiped = false; sw = { x:e.clientX, y:e.clientY }; });
  beats.addEventListener('pointercancel', () => { sw = null; });
  beats.addEventListener('pointerup', e => {
    if(!sw || !mine()){ sw = null; return; }
    // turned on an upright phone the view is sideways, so "sideways" for it is the finger moving up or down
    const t = turned(), dx = t ? e.clientY - sw.y : e.clientX - sw.x, dy = t ? e.clientX - sw.x : e.clientY - sw.y; sw = null;
    if(Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)){ swiped = true; step(dx < 0 ? 1 : -1); }
  });
  beats.addEventListener('click', e => { if(swiped){ swiped = false; e.stopImmediatePropagation(); } }, true);   // a swipe isn't a tap to stop
  addEventListener('keydown', e => {
    if(!mine() || !beats.clientWidth || sheetOpen() || e.metaKey || e.ctrlKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if(e.key === 'ArrowRight' || e.key === 'ArrowLeft'){ e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
  const mo = new MutationObserver(kick);                              // the View tab (or the sheet) shown: start the preview
  mo.observe(panel, { attributes:true, attributeFilter:['class', 'hidden'] }); mo.observe(list, { attributes:true, attributeFilter:['class'] }); mo.observe($('sheet'), { attributes:true, attributeFilter:['class', 'open'] });
  document.addEventListener('visibilitychange', kick);
  sync();
}
