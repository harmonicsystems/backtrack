// The Gap's screen (the Desk's fourth place, beside Desk, Focus and Rest; 2027-01-01, David: "a mode where you play a set
// loop and then there's an oblique strategy question placed in the middle with options to drop out parts of the mix (e.g.
// strategy with drums in the mix only)"; of three mockups he chose "In the gap: card chooses"). It plays the groove that's
// set: 4 bars of everything, a gap in which one layer stays and a question turns up, 4 bars of everything, and round again.
//
// One picture says it. Every layer that sounds runs down the screen as a stream with its own notes in it (roll.js
// notesIn: what the schedulers play). At the gap they stop, and the one that stays opens into a card, as long as the gap
// is, with the question on it. Time runs down: a mark at each edge is where you are, what has played is solid, what's
// coming is faint, and the question stays face down until its gap opens. Nothing is asked back and nothing is scored.
//
// cards.js has the questions and the rounds, gate.js makes them sound; this is what's seen and tapped. Its settings are
// the phone's own (`ask` in `backtrack-desk`), not in links or Save as audio. It never writes S.
//
// Drawn once a round into a still picture; a frame only copies the strip the cut crossed and moves the two marks.
import { S } from './state.js';
import { clock } from './groove.js';
import { setupOf, makeTimeline } from './timeline.js';
import { notesIn, palette } from './roll.js';
import { fill, reduced } from './ui.js';
import { GAPS, IN, OUT, askOf, words, inGap } from './cards.js';
import { sounding, gapSync, gapAt, gapUp, gapRead, gapAnother, gapAloud, gapLevel } from './gate.js';

const NAMES = { click:'Click', beat:'Beat', bass:'Bass', drone:'Drone', arp:'Arp', noise:'Noise' };
const COMING = .26, CLEAR = 9;                                       // how faint what's coming is; px between a stream's end and the card

// Where everything is, for n streams on W × H px: their width and left edges, a bar's height, the gap's first line and last.
export function plot(n, W, H, gap){
  const w = Math.min(62, W / Math.max(1, n) - 8), step = n > 1 ? (W - w) / (n - 1) : W, bar = H / (IN + gap + OUT);
  return { w, step, bar, a: IN * bar, b: (IN + gap) * bar, x: k => n > 1 ? k * step : (W - w) / 2 };
}
// A stream that stops at the gap; the card alone; and the stream that stays, opening into the card (a soft corner where
// it does, none on a side where the stream runs along the edge).
const pill = (x, w, y0, y1, r = Math.min(11, w / 2, (y1 - y0) / 2)) => `M${x + r},${y0}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y0 + r}V${y1 - r}A${r},${r} 0 0 1 ${x + w - r},${y1}H${x + r}A${r},${r} 0 0 1 ${x},${y1 - r}V${y0 + r}A${r},${r} 0 0 1 ${x + r},${y0}z`;
const river = (x, { w, a, b }, W, H) => {
  const z = x + w, e = Math.min(11, w / 2), f = Math.max(2, Math.min(17, a - e - 2)), k = Math.min(20, (b - a) / 2), R = z < W - 1, L = x > 1;
  return `M${x + e},0H${z - e}A${e},${e} 0 0 1 ${z},${e}` + (R ? `V${a - f}A${f},${f} 0 0 0 ${z + f},${a}H${W - k}A${k},${k} 0 0 1 ${W},${a + k}V${b - k}A${k},${k} 0 0 1 ${W - k},${b}H${z + f}A${f},${f} 0 0 0 ${z},${b + f}` : '')
    + `V${H - e}A${e},${e} 0 0 1 ${z - e},${H}H${x + e}A${e},${e} 0 0 1 ${x},${H - e}` + (L ? `V${b + f}A${f},${f} 0 0 0 ${x - f},${b}H${k}A${k},${k} 0 0 1 0,${b - k}V${a + k}A${k},${k} 0 0 1 ${k},${a}H${x - f}A${f},${f} 0 0 0 ${x},${a - f}` : '') + `V${e}A${e},${e} 0 0 1 ${x + e},0z`;
};

// What a layer plays in the bars of everything, for its stream at x: time down, pitch across. bars: [{ notes, y }].
// A kick is on the left and a backbeat on the right, as a drummer's feet and hands answer each other; a drum loop is a
// recording, so only its beats are marked; the noise is a scatter.
function marks(l, x, { w, bar }, bars, loop){
  const s = w / 62, out = [], f = v => v.toFixed(1), tick = (at, y, n) => out.push(`M${f(x + at * s)},${f(y)}h${f(n * s)}`), mid = (y, n) => tick(31 - n / 2, y, n);
  const mine = bars.map(({ notes, y }) => ({ y, ns: notes.filter(n => n.l === l) }));
  if(l === 'noise'){ bars.forEach(({ y }, i) => { for(let j = 0; j < 6; j++){ const u = Math.sin((i * 6 + j + 1) * 78.233) * 43758.5453, v = u * 7.13; tick(9 + (u - Math.floor(u)) * 44, y + (j + (v - Math.floor(v))) / 6 * (bar - 3), .1); } }); return out.join(''); }
  if(l === 'beat' && loop){ bars.forEach(({ y }) => { for(let j = 0; j < loop; j++) mid(y + j / loop * bar, j ? 20 : 34); }); return out.join(''); }
  if(l === 'click'){ for(const { y, ns } of mine) for(const n of ns) mid(y + n.at * bar, n.lv >= 1 ? 34 : n.lv >= .7 ? 22 : 8); return out.join(''); }
  if(l === 'beat'){
    const foot = n => n.lane === 'kick', hand = n => ['snare', 'clap', 'rim', 'tom1'].includes(n.lane), some = mine.some(({ ns }) => ns.some(n => foot(n) || hand(n)));
    for(const { y, ns } of mine) for(const n of ns){ const t = y + n.at * bar, len = n.lv >= .6 ? 15 : 7; if(foot(n)) tick(12, t, len); else if(hand(n)) tick(35, t, len); else if(!some) mid(t, len); }
    return out.join('');
  }
  const ms = mine.flatMap(({ ns }) => ns.map(n => n.m)); if(!ms.length) return '';
  const lo = Math.min(...ms), hi = Math.max(...ms), span = Math.max(12, hi - lo), at = m => f(x + (11 + ((m - (lo + hi) / 2) / span + .5) * 40) * s);
  if(l === 'drone'){                                                // a note held over a bar line is one line, until the chord moves
    const held = []; for(const { y, ns } of mine) for(const n of ns){ const o = held.find(h => h.m === n.m && h.id === n.id && Math.abs(h.to - y) < .01); if(o) o.to = y + bar; else held.push({ m:n.m, id:n.id, y, to:y + bar }); }
    for(const h of held) out.push(`M${at(h.m)},${f(h.y + 2)}V${f(Math.max(h.y + 2.1, h.to - 4))}`);
  } else for(const { y, ns } of mine) for(const n of ns) out.push(`M${at(n.m)},${f(y + n.at * bar)}v${f(l === 'bass' ? Math.max(.1, n.len * bar - 2) : .1)}`);
  return out.join('');
}

const ICON = { on:'<path d="M3.5 8v4h3L10 15V5L6.5 8zM13 7.6a3.4 3.4 0 0 1 0 4.8M15.3 5.5a6.4 6.4 0 0 1 0 9"/>', off:'<path d="M3.5 8v4h3L10 15V5L6.5 8zM13.2 8l4 4M17.2 8l-4 4"/>' };

// el: the Desk's maker of elements; ask: the settings; keep(): keep them on the phone; track: the usage log's
export function gapView({ el, ask, keep, track }){
  const btn = (cls, text, act, label) => { const b = el('button', cls, text); b.type = 'button'; if(label) b.setAttribute('aria-label', label); b.addEventListener('click', act); return b; };
  const put = (e, t) => { if(e.textContent !== t) e.textContent = t; }, set = (e, a, v) => { if(e.getAttribute(a) !== String(v)) e.setAttribute(a, v); };
  const box = el('section', 'gap'), col = el('div', 'gcol'); box.id = 'gap'; box.setAttribute('aria-label', 'The Gap: a question in the music'); box.append(col);
  // what's happening, in two lines
  const line = el('p', 'gwords'), l1 = el('b'), l2 = el('b'); line.append(l1, l2);
  // the picture: the streams' names over the streams (each a button: leave this one), the canvas, the marks, the question
  const pic = el('div', 'gpic'), cv = el('canvas'), names = el('div', 'glanes'), mark = el('i', 'gmark'), q = btn('gq', null, () => { track('desk', { what:'ask', tab:'again' }); gapRead(); }), qt = el('span');
  cv.setAttribute('aria-hidden', 'true'); mark.setAttribute('aria-hidden', 'true'); names.setAttribute('role', 'group'); names.setAttribute('aria-label', 'Which layer stays in the gap'); q.append(qt); q.id = 'gap-ask'; pic.append(cv, names, mark, q);
  const did = tab => { keep(); track('desk', { what:'ask', tab }); sync(); show(); };
  // who decides, silence, and how long the gap is
  const r1 = el('div', 'gctl'), card = btn('gbtn', 'Card decides', () => { ask.auto = true; did('card'); }), none = btn('gbtn', 'Silence', () => { ask.auto = false; ask.keep = 'none'; did('silence'); });
  const len = el('div', 'seg glen'); len.setAttribute('role', 'group'); len.setAttribute('aria-label', 'Bars in the gap');
  const lens = GAPS.map(n => { const b = btn(null, String(n), () => { ask.gap = n; did('gap ' + n); }, n + ' bars'); len.append(b); return b; }); len.append(el('small', null, 'bars'));
  card.id = 'gap-card'; none.id = 'gap-none'; r1.append(card, none, len);
  // read aloud, its level while it is, and another question
  const r2 = el('div', 'gctl'), voice = btn('gbtn gread', null, () => { gapAloud(!ask.aloud); did(ask.aloud ? 'aloud on' : 'aloud off'); }, 'Read aloud'), vi = el('span', 'gvi'), lev = el('label', 'slider glev'), tr = el('span', 'track'), range = el('input');
  voice.append(vi, el('span', 'gvt', 'Read aloud')); voice.id = 'gap-voice';
  range.type = 'range'; range.min = 0; range.max = 1; range.step = .05; range.id = 'gap-level'; range.setAttribute('aria-label', 'Voice level'); tr.append(range); lev.append(tr);
  range.addEventListener('input', () => { gapLevel(+range.value); fill(range); }); range.addEventListener('change', keep);
  const more = btn('gbtn', 'Another', () => { track('desk', { what:'ask', tab:'another', q:(now || gapUp()).id }); gapAnother(); sync(); show(); }   /* (q: the one passed over) */); more.id = 'gap-more';
  r2.append(voice, lev, more);
  col.append(line, pic, r1, r2);

  let lanes = [], P = palette(), W = 0, H = 0, top = 0, tl = null, R = null, last = null;   // last: where you are, { bar, frac, step } while playing
  let now = null, was = '', cut = -1, y = -1, text = '', sig = '', ver = 0, idle = null, idleSig = '', t0 = null;   // now: the round on the screen
  const K = document.createElement('canvas');                        // its still picture
  const kept = new Map();                                            // bar → its notes, as they were when it came round
  const notes = b => { let n = kept.get(b); if(!n) kept.set(b, n = notesIn(b, tl, R)); return n; };

  // the round as a still picture, everything in it as played
  function still(r, dpr){
    const g = K.getContext('2d'), G = plot(lanes.length, W, H, r.gap), night = document.documentElement.dataset.theme === 'night'; K.width = W * dpr; K.height = H * dpr; g.scale(dpr, dpr);
    const loop = tl.setup.sound === 'drums' ? tl.meter.beats.length : 0, bars = [];
    for(let i = 0; i < IN + OUT; i++){ const k = i < IN ? i : i + r.gap; bars.push({ notes: notes(r.from + k), y: k * G.bar + 2.5 }); }
    for(const b of kept.keys()) if(b < r.from) kept.delete(b);
    g.lineWidth = Math.max(1, Math.min(2, G.bar / 16 * .9)); g.lineCap = 'round';
    // Night keeps the room dark: the layer's colour at a third of itself, its notes and the question bright
    const body = (d, l) => { g.globalAlpha = night ? .32 : 1; g.fillStyle = P[l]; g.fill(d); g.globalAlpha = 1; };
    lanes.forEach((l, i) => {
      const x = G.x(i), d = new Path2D(r.keep === l ? river(x, G, W, H) : pill(x, G.w, 0, G.a - CLEAR) + pill(x, G.w, G.b + CLEAR, H));
      body(d, l); g.save(); g.clip(d); g.globalAlpha = night ? .8 : .46; g.strokeStyle = night ? P[l] : P.on; g.stroke(new Path2D(marks(l, x, G, bars, loop))); g.restore();
    });
    if(r.keep === 'none' || !lanes.includes(r.keep)){                // silence: an empty card (or one whose layer has been turned off since)
      const d = new Path2D(pill(1, W - 2, G.a + 1, G.b - 1, Math.min(20, (G.b - G.a) / 2)));
      if(r.keep === 'none'){ g.setLineDash([6, 6]); g.lineWidth = 2; g.strokeStyle = P.ink; g.stroke(d); } else body(d, r.keep);
    }
  }
  // the question on its card: as large as it fits
  function write(id, G){
    const t = askOf(id); put(qt, t); names.style.setProperty('--down', top + G.a + 'px'); q.style.top = top + G.a + 'px'; q.style.height = G.b - G.a + 'px';
    let px = t.length > 34 ? 28 : 32; qt.style.fontSize = px + 'px';
    while(px > 13 && (qt.offsetHeight > G.b - G.a - 12 || qt.scrollWidth > qt.clientWidth + 1)) qt.style.fontSize = --px + 'px';
  }
  function lay(){                                                    // the streams' names, over their streams
    const G = plot(lanes.length, W, H, ask.gap), g = cv.getContext('2d'), font = getComputedStyle(names).fontFamily; g.font = `700 100px ${font}`;
    const wide = Math.max(1, ...lanes.map(l => g.measureText(NAMES[l]).width / 100)), side = Math.min(13, (G.step - G.w) / 2), px = Math.min(16, (G.w + 2 * side - 3) / wide);
    if([...names.children].map(b => b.dataset.l).join() !== lanes.join()) names.replaceChildren(...lanes.map(l => { const b = btn('glane', null, () => { ask.auto = false; ask.keep = l; did('keep ' + l); }); b.dataset.l = l; b.style.setProperty('--lc', `var(--ch-${l})`); b.append(el('b', null, NAMES[l]), el('small')); return b; }));
    [...names.children].forEach((b, i) => { b.style.left = G.x(i) - side + 'px'; b.style.width = G.w + 2 * side + 'px'; b.style.fontSize = px.toFixed(1) + 'px'; });
  }
  // Settings changed, here or anywhere (the Desk asks after every tap and once a second): the plan, the streams, the controls.
  function sync(){
    if(box.hidden || S.mode !== 'groove') return;                    // (Rest keeps the place, and shows its own)
    gapSync(); P = palette();
    const l = sounding(); if(l.join() !== lanes.join()){ lanes = l; if(W) lay(); ver++; }
    // what the notes are made of: bars already heard keep what was played in them
    const k = [S.key, S.a4, S.prog, S.pbars, S.pcust, S.lscale, S.lspan, S.dsrc, S.snotes, S.soct, S.stemp, S.bass, S.arp, S.arate, S.aoct, S.sound, S.beat, S.kit, S.bpm, S.meter, S.group, S.click, S.csub, S.cells, S.drop].join('/');
    if(k !== sig){ sig = k; for(const b of [...kept.keys()]) if(!last || b > last.bar) kept.delete(b); ver++; }
    set(card, 'aria-pressed', ask.auto); set(none, 'aria-pressed', !ask.auto && ask.keep === 'none'); lens.forEach((b, i) => set(b, 'aria-pressed', GAPS[i] === ask.gap));
    set(voice, 'aria-pressed', ask.aloud); lev.hidden = !ask.aloud; const ic = ask.aloud ? 'on' : 'off'; if(vi.dataset.i !== ic){ vi.dataset.i = ic; vi.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${ICON[ic]}</svg>`; }
    if(document.activeElement !== range && +range.value !== ask.vol) range.value = ask.vol; fill(range);
  }
  // One frame. w: the timeline's answer for what's heard now (null: stopped), walk: a routine's key walk.
  function frame(w, walk){
    last = w ? { bar:w.bar, frac:w.frac, step:w.beat / w.beats } : null; R = w ? walk : null;
    if(w){ if(tl !== clock.tl){ const again = t0 !== clock.t0; tl = clock.tl; t0 = clock.t0; for(const b of [...kept.keys()]) if(again || b > last.bar) kept.delete(b); ver++; } }   // (the same t0: the song goes on with something changed)
    else { if(!idle || idleSig !== sig){ idle = makeTimeline(setupOf({ ...S, routine:null })); idleSig = sig; } if(tl !== idle){ tl = idle; t0 = null; kept.clear(); ver++; } }
    show();
  }
  function show(){
    if(box.hidden || !tl || S.mode !== 'groove') return;
    const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(cv.clientWidth), ch = Math.round(cv.clientHeight); if(!cw || !ch) return;
    if(cw !== W || ch !== H){ W = cw; H = ch; top = cv.offsetTop; lay(); ver++; }
    // the round that's heard (p), or the one about to begin: the count-in, and stopped, the one play would start
    const p = last && gapAt(last.bar), soon = last && !p ? gapAt(Math.max(last.bar + 1, clock.firstBar)) : null, r = p ? p.r : soon ? soon.r : { from:0, to:IN + ask.gap + OUT, gap:ask.gap, ...gapUp() };
    const G = plot(lanes.length, W, H, r.gap), open = inGap(p), up = !last || !!p && p.i >= IN;
    now = r;
    const [a, b] = lanes.length ? words(p, r, r.gap) : ['Every layer is off.', 'Turn one up to play with it.']; put(l1, a); put(l2, b);
    for(const n of names.children){ const stays = n.dataset.l === r.keep; put(n.lastChild, stays ? 'stays' : ''); set(n, 'aria-pressed', !ask.auto && ask.keep === n.dataset.l); set(n, 'aria-label', NAMES[n.dataset.l] + (stays ? ': stays in the gap' : ': drops out in the gap')); }
    const t = [r.id, r.gap, W, H].join(); if(t !== text){ text = t; write(r.id, G); }
    const tone = r.keep === 'none' ? 'none' : document.documentElement.dataset.theme === 'night' ? 'night' : 'layer'; if(q.dataset.tone !== tone) q.dataset.tone = tone;
    if(q.hasAttribute('data-down') === up) q.toggleAttribute('data-down', !up); set(q, 'aria-label', up ? askOf(r.id) + ' Say it again' : 'The question, face down');
    // the still picture, and how much of it has been heard: with the gap open the whole card is, as far as its last line
    const key = [r.from, r.gap, r.keep, lanes, W, H, dpr, ver, P.beat].join(), at = p ? (p.i + (reduced ? last.step : last.frac)) * G.bar : 0;
    const fresh = key !== was; if(fresh){ was = key; still(r, dpr); }
    if(fresh || Math.abs(at - y) >= .5 || (y < 0) !== !last){ y = last ? at : -1; mark.hidden = !p; if(p) mark.style.transform = `translateY(${at.toFixed(1)}px)`; }
    paint(Math.round((!last ? H : open ? G.b : y) * dpr), fresh, dpr);
  }
  function paint(c, fresh, dpr){
    const w = W * dpr, h = H * dpr, g = cv.getContext('2d'), copy = (a, z) => { if(z > a) g.drawImage(K, 0, a, w, z - a, 0, a, w, z - a); };
    if(!fresh && c === cut) return;
    if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; fresh = true; }
    if(!fresh && c > cut){ g.clearRect(0, cut, w, c - cut); copy(cut, c); }
    else { g.clearRect(0, 0, w, h); copy(0, c); g.globalAlpha = COMING; copy(c, h); g.globalAlpha = 1; }
    cut = c;
  }
  new ResizeObserver(() => show()).observe(cv);
  document.fonts?.addEventListener?.('loadingdone', () => { W = 0; text = ''; show(); });
  return { node:box, sync, frame };
}
