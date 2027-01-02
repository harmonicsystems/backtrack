// Touches: where a finger (or the mouse) lands, kept in the usage log so the layout can follow David's hands
// (2026-12-05, David: "refine the UI to match phone holding orthography, thumb placement, reducing number of taps, and
// choices about dials, sliders, and other gestures based on the data that we collect").
// Each pointer gesture becomes one 'touch' event in usage.js's log (this browser only, nothing is sent):
//   p   t touch · m mouse · p pen
//   L   up (upright) · turned (Turn on, phone upright) · land (held sideways)
//   x y where it went down, as fractions of the screen (0..1, physical: a turned page's corner is still the phone's)
//   W H the screen in css px
//   at  the control (an id, `layers.drone.Width`, `tab:synth`…), k its kind (slider dial menu chip button text check
//       canvas, pad (a Desk XY pad), or none), set the Setup control it changes (a Layers dial and the Setup slider share it), in sheet |
//       layers | desk (the Desk or a transport strip) | main
//   ms  how long the finger stayed down, d how far it travelled (px), dir its main direction (u d l r) past 10 px
//   v   [from, to] for a slider or dial, rev how many times it turned back (corrections), over how far it went past
//       where it ended (a fraction of the control's range)
//   off   [px, side]: the touch fell outside the control and the browser moved it on (touch adjustment)
//   miss  this touch followed a touch on nothing within 1.5 s and 32 px of this control: [px, side of the control
//       the first touch fell on]
// usage.js asks takeTaps() at each settings change: the touches since the last one (how many taps a change took).
import { turned } from './ui.js';

const CTL = 'button, input, select, textarea, a[href], [role="slider"], [role="button"], [data-tab], [data-opens], canvas, label, .dpad';
let track = () => {}, path = [], g = null, near = null, pending = 0;
const cur = () => g;

export const layoutNow = () => turned() ? 'turned' : innerWidth > innerHeight ? 'land' : 'up';

function kindOf(c){
  if(c.matches('.lknob')) return 'dial';
  if(c.matches('.dpad')) return 'pad';
  if(c.matches('input[type="range"], [role="slider"]')) return 'slider';
  if(c.tagName === 'SELECT' || (c.tagName === 'LABEL' && c.querySelector('select'))) return 'menu';
  if(c.matches('input[type="checkbox"], input[type="radio"]') || (c.tagName === 'LABEL' && c.querySelector('input[type="checkbox"]'))) return 'check';
  if(c.matches('input, textarea')) return 'text';
  if(c.tagName === 'CANVAS') return 'canvas';
  if(c.tagName === 'BUTTON' && c.matches('[aria-pressed]')) return 'chip';
  return 'button';
}
const short = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 24);
function idOf(c){
  const row = c.closest('#layers .lrow');
  if(row){
    const L = 'layers.' + row.dataset.layer;
    if(c.matches('.lknob')) return `${L}.${short(c.parentElement.querySelector('.ldname')?.textContent)}`;
    if(c.matches('input[type="range"]')) return L + '.level';
    if(c.matches('.lname')) return L;
    const f = c.closest('.lsel, .lchipf');
    return `${L}.${short(f ? f.querySelector('.lk')?.textContent : c.textContent)}${c.matches('.lchip') ? ':' + short(c.textContent) : ''}`;
  }
  if(c.dataset.tab) return 'tab:' + c.dataset.tab;
  if(c.dataset.opens) return 'opens:' + c.dataset.opens;
  if(c.id) return c.id;
  const p = c.parentElement?.closest('[id]'), lab = c.matches('input, textarea') ? '' : short(c.getAttribute('aria-label') || c.textContent);
  return (p ? p.id : '?') + (lab ? ':' + lab : '');
}
const valOf = (c, k) => k === 'slider' ? (c.matches('input') ? +c.value : +c.getAttribute('aria-valuenow'))
  : k === 'dial' ? +c.getAttribute('aria-valuenow') : null;
const rangeOf = c => { const a = +(c.min ?? c.getAttribute('aria-valuemin')), b = +(c.max ?? c.getAttribute('aria-valuemax')); return isFinite(b - a) && b > a ? b - a : 0; };
const r3 = v => Math.round(v * 1000) / 1000;

function down(e){
  if(!e.isPrimary) return;
  const t = e.target instanceof Element ? e.target : null;
  let c = t && t.closest(CTL);
  if(c && c.tagName === 'LABEL'){ const f = c.control; if(f) c = f; }
  const k = c ? kindOf(c) : 'none';
  const W = innerWidth, H = innerHeight;
  const ev = { p: e.pointerType === 'mouse' ? 'm' : e.pointerType === 'pen' ? 'p' : 't', L: layoutNow(), x: r3(e.clientX / W), y: r3(e.clientY / H), W, H,
    at: c ? idOf(c) : undefined, k, in: t && t.closest('#sheet') ? 'sheet' : t && t.closest('#layers') ? 'layers' : t && t.closest('#desk, #ndesk, .dstrip, #focus, #gap, #restbar') ? 'desk' : 'main' };
  if(c){
    const set = c.dataset.for || (k === 'slider' && c.id) || undefined;
    if(set) ev.set = set;
    const r = c.getBoundingClientRect(), gap = (x, y) => { const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0, dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      return [Math.round(Math.hypot(dx, dy)), dy >= dx ? (y < r.top ? 'above' : 'below') : (x < r.left ? 'left' : 'right')]; };
    // the browser moved a touch that fell just outside onto the control (iOS and Chrome both do): how far, which side
    const o = gap(e.clientX, e.clientY); if(o[0]) ev.off = o;
    if(near && performance.now() - near.t < 1500){   // a touch on nothing just before, close to this control: a near miss
      const m = gap(near.x, near.y); if(m[0] <= 32) ev.miss = m;
    }
    near = null;
  } else near = { t: performance.now(), x: e.clientX, y: e.clientY };
  const v = c ? valOf(c, k) : null;
  g = { id: e.pointerId, ev, c, k, t0: performance.now(), x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, d: 0, v0: v, v, lo: v, hi: v, dir: 0, rev: 0 };
}
function sample(x){
  const g = x && x.c ? x : cur();
  if(!g || g.v0 == null) return;
  const v = valOf(g.c, g.k);
  if(v == null || isNaN(v) || v === g.v) return;
  if(!g.moved){ g.moved = 1; g.v = g.lo = g.hi = v; return; }   // the first move can be a slider jumping to the finger: count turns from there
  const dir = Math.sign(v - g.v);
  if(g.dir && dir !== g.dir) g.rev++;
  g.dir = dir; g.v = v; g.lo = Math.min(g.lo, v); g.hi = Math.max(g.hi, v);
}
function move(e){
  if(!g || e.pointerId !== g.id) return;
  const dx = e.clientX - g.x0, dy = e.clientY - g.y0, d = Math.hypot(dx, dy);
  if(d > g.d){ g.d = d; g.dx = dx; g.dy = dy; }
  sample();
}
function up(e){
  if(!g || e.pointerId !== g.id) return;
  move(e);
  const { ev } = g;
  ev.ms = Math.round(performance.now() - g.t0);
  if(g.d >= 10){ ev.d = Math.round(g.d); ev.dir = Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx > 0 ? 'r' : 'l') : (g.dy > 0 ? 'd' : 'u'); }
  if(e.type === 'pointercancel') ev.cancel = 1;
  // a native slider sets its value after pointerup on some browsers: read it once more a frame later
  pending++;
  const fin = () => {
    pending--;
    sample(g0);
    if(g0.v0 != null){
      ev.v = [g0.v0, g0.v];
      if(g0.rev) ev.rev = g0.rev;
      const span = rangeOf(g0.c), past = g0.v >= g0.v0 ? g0.hi - g0.v : g0.v - g0.lo;   // beyond where it ended, on the way there
      if(span && past > 0) ev.over = Math.round(past / span * 100) / 100;
    }
    if(g === g0) g = null;
    path.push(ev.at || '·'); if(path.length > 1000) path.splice(0, 500);   // a long stretch with no change: keep memory small
    track('touch', ev);
  };
  const g0 = g;
  g.id = null;   // no more moves
  if(g.v0 == null) fin();
  // iOS may cancel the pointer when a native slider takes over the drag: keep reading its value until its change
  else if(e.type === 'pointercancel' && g0.c.matches('input')){ let to = 0; const once = () => { clearTimeout(to); g0.c.removeEventListener('change', once); requestAnimationFrame(fin); };
    g.c.addEventListener('change', once); to = setTimeout(once, 4000); }
  else requestAnimationFrame(fin);
}

// the touches since the last settings change: how many, and the controls they landed on (the last 16)
export const tapMark = () => path.length + pending + (g && g.id != null ? 1 : 0);   // a drag still going counts: it made the change
export function takeTaps(n = path.length){
  const got = path.slice(0, n); path = path.slice(n);
  return got.length ? { n: got.length, path: got.slice(-16) } : undefined;
}

export function initReach(trackFn){
  track = trackFn;
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointermove', move, { passive: true });   // bubbling: after a dial's own handler has turned it
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('input', sample, true);
}

// ---- what the touches say, for the usage summary (events: the log, already cut to the summary's days) ----
const med = a => { if(!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const bump = (o, k, v = 1) => { o[k] = (o[k] || 0) + v; };
const topN = (o, n, f = v => v) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${f(v)}`).join(' · ');
const pc = (a, n) => n ? Math.round(a / n * 100) : 0;
export const GRID = [3, 5];   // the thumb map's columns × rows
export function touchStats(events){
  const T = events.filter(x => x.e === 'touch'), F = T.filter(x => x.p === 't');
  const st = { touches: T.length, fingers: F.length, mouse: T.length - F.length, layout: {}, grid: {}, right: 0, bottom: 0,
    kinds: {}, where: {}, controls: {}, misses: 0, missAt: {}, missSide: {}, off: 0, offAt: {}, offSide: {}, tapsN: [], tapsBy: {}, back: {}, cmp: {} };
  for(const x of F) bump(st.layout, x.L);
  // where a thumb lands, upright and sideways (sideways in the page's own frame: the phone's long side across)
  for(const L of ['up', 'side']){
    const xs = F.filter(x => L === 'up' ? x.L === 'up' : x.L !== 'up'), [C, R] = L === 'up' ? GRID : [GRID[1], GRID[0]], cells = Array(C * R).fill(0);
    for(const x of xs){ const [u, v] = L === 'up' || x.L === 'land' ? [x.x, x.y] : [x.y, 1 - x.x];
      cells[Math.min(R - 1, Math.floor(v * R)) * C + Math.min(C - 1, Math.floor(u * C))]++; }
    st.grid[L] = { n: xs.length, C, R, pc: cells.map(c => pc(c, xs.length)) };
  }
  const U = F.filter(x => x.L === 'up');
  st.right = pc(U.filter(x => x.x > .5).length, U.length); st.bottom = pc(U.filter(x => x.y > .5).length, U.length);
  // each kind of control: how long, how far, how many corrections
  const K = {};
  for(const x of T){
    bump(st.where, x.in); if(x.at) bump(st.controls, x.at);
    const k = (K[x.k] ||= { n: 0, ms: [], rev: [], over: [], moved: 0 }); k.n++; k.ms.push(x.ms || 0);
    if(x.v && x.v[0] !== x.v[1]){ k.moved++; k.rev.push(x.rev || 0); k.over.push(x.over || 0); }
    if(x.set && x.v && x.v[0] !== x.v[1]){ const c = (st.cmp[x.set] ||= {}), s = (c[x.k + (x.in === 'layers' ? ' in Layers' : '')] ||= { n: 0, ms: [], rev: [] }); s.n++; s.ms.push(x.ms || 0); s.rev.push(x.rev || 0); }
    if(x.miss){ st.misses++; bump(st.missAt, x.at); bump(st.missSide, x.miss[1]); }
    if(x.off){ st.off++; bump(st.offAt, x.at); bump(st.offSide, x.off[1]); }
  }
  for(const [k, v] of Object.entries(K)) st.kinds[k] = { n: v.n, ms: med(v.ms), moved: v.moved, rev: +mean(v.rev).toFixed(2), over: +med(v.over).toFixed(2) };
  // how many taps a change took, and settings changed back within 20 s
  const lastVal = {};
  for(const x of events.filter(x => x.e === 'change')){
    const fields = Object.keys(x.ch || {});
    if(x.taps){ st.tapsN.push(x.taps.n); const f = fields[0]; if(f) (st.tapsBy[f] ||= []).push(x.taps.n); }
    for(const f of fields){ const [a, b] = x.ch[f], p = lastVal[f];
      if(p && x.t - p.t < 20000 && String(p.from) === String(b)) bump(st.back, f);
      lastVal[f] = { t: x.t, from: a }; }
  }
  return st;
}
export function touchLines(st){
  if(!st.touches) return ['Touches: none yet.'];
  const ms = v => v < 1000 ? `${v} ms` : `${(v / 1000).toFixed(1)} s`;
  const L = st.layout, lines = [
    `Touches: ${st.fingers} by finger${st.mouse ? `, ${st.mouse} by mouse` : ''} · upright ${L.up || 0}, turned ${L.turned || 0}, sideways ${L.land || 0} · in Setup ${st.where.sheet || 0}, Layers ${st.where.layers || 0}, main ${st.where.main || 0}`,
  ];
  const g = st.grid.up;
  if(g.n){
    lines.push(`Upright, where the thumb lands (% of ${g.n}; ${st.right}% right of centre, ${st.bottom}% in the lower half):`);
    for(let r = 0; r < g.R; r++) lines.push('  ' + g.pc.slice(r * g.C, r * g.C + g.C).map(v => String(v).padStart(3)).join(' '));
  }
  const k = Object.entries(st.kinds).filter(([n]) => n !== 'none').sort((a, b) => b[1].n - a[1].n)
    .map(([n, v]) => `${n} ${v.n} (${ms(v.ms)}${v.moved ? `, ${v.rev} corrections, ${Math.round(v.over * 100)}% past` : ''})`);
  if(k.length) lines.push(`Controls: ${k.join(' · ')}${st.kinds.none ? ` · on nothing ${st.kinds.none.n}` : ''}`);
  const both = Object.entries(st.cmp).filter(([, c]) => Object.keys(c).length > 1);
  for(const [set, c] of both.slice(0, 4)) lines.push(`${set}: ` + Object.entries(c).map(([w, v]) => `${w} ${v.n} (${ms(med(v.ms))}, ${mean(v.rev).toFixed(1)} corrections)`).join(' vs '));
  if(st.tapsN.length){
    const by = Object.fromEntries(Object.entries(st.tapsBy).filter(([, a]) => a.length).map(([f, a]) => [f, +mean(a).toFixed(1)]));
    lines.push(`Taps to a change: typically ${med(st.tapsN)} · most taps: ${topN(by, 6)}`);
  }
  if(st.off) lines.push(`Just outside a control (the browser moved it on): ${st.off} · ${topN(st.offAt, 5)} · the finger fell ${topN(st.offSide, 4)}`);
  if(st.misses) lines.push(`Near misses: ${st.misses} · ${topN(st.missAt, 5)} · the finger fell ${topN(st.missSide, 4)}`);
  if(Object.keys(st.back).length) lines.push(`Changed back within 20 s: ${topN(st.back, 6)}`);
  lines.push(`Touched most: ${topN(st.controls, 8)}`);
  return lines;
}
