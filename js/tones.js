// Setup ▸ Synth ▸ Tone, the picker (2026-12-20, from Astra's drone-sound.html mockup; David: "a good flow for changing
// the timbre", with the orbs' animations pared down). Pure but for localStorage and the canvases it's handed:
//   TLOOK    each preset's words and hue (Astra's)
//   shaped() Brightness and Body over a tone's levels (Astra's tilt: Brightness lifts the high harmonics, Body the 2nd–4th)
//   the store (backtrack-tones): the tone the picker is on, an edit per tone (its drafts, so each tone keeps its own),
//            and My sounds (up to 8, named)
//   toneNow() which tone S.stone is: a preset or one of yours, as it is or edited
//   drawOrb() the tone as a still orb: its outline is every harmonic on fixed phases, filled by the low ones
// Nothing moves: an orb is drawn again only when its levels or the theme change.
import { H, TONES, levelsOf, hexOf, tonePreset } from './synth.js';

export const TLOOK = {
  pure:['Clear and focused', 220], flute:['Soft and airy', 190], reed:['Hollow and woody', 276], strings:['Rich and textured', 337],
  organ:['Full and rounded', 249], glass:['Bright and shimmering', 205], sung:['Warm and vocal', 14],
};
export const MINE_MAX = 8;
const KEY = 'backtrack-tones', HEX = /^[0-9a-f]{1,16}$/;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : 0;
const okHex = h => typeof h === 'string' && HEX.test(h) && /[1-9a-f]/.test(h);

export const store = (() => {
  let d = null;
  try{ d = JSON.parse(localStorage.getItem(KEY)); }catch(e){}
  const s = { base:'reed', drafts:{}, undo:{}, mine:[] };
  if(d && typeof d === 'object'){
    if(Array.isArray(d.mine)) s.mine = d.mine.filter(m => m && typeof m.n === 'string' && m.n.trim() && okHex(m.h)).slice(0, MINE_MAX)
      .map(m => ({ n:m.n.slice(0, 20), h:m.h, b:TLOOK[m.b] ? m.b : 'reed' }));
    if(typeof d.base === 'string') s.base = d.base;
    if(d.drafts && typeof d.drafts === 'object') for(const [id, x] of Object.entries(d.drafts)){
      if(!x || !baseHexOf(id, s)) continue;
      const r = { bright:int(x.bright, -100, 100), body:int(x.body, -100, 100), hex:okHex(x.hex) ? x.hex : '' };
      if(r.bright || r.body || r.hex) s.drafts[id] = r;
    }
    if(!baseHexOf(s.base, s)) s.base = 'reed';
  }
  return s;
})();
export function keepStore(){ try{ localStorage.setItem(KEY, JSON.stringify({ base:store.base, drafts:store.drafts, mine:store.mine })); }catch(e){} }

// A tone's id: a preset's ('reed'), or one of yours ('m:Dusk')
function baseHexOf(id, s = store){
  if(id.startsWith('m:')){ const m = s.mine.find(x => 'm:' + x.n === id); return m ? m.h : null; }
  const p = TONES.find(t => t[0] === id); return p ? p[2] : null;   // (Sung's hex is the Voice's, kept current by state.js)
}
export const baseHex = id => baseHexOf(id);
export const mineOf = id => store.mine.find(x => 'm:' + x.n === id);
export const nameOf = id => id.startsWith('m:') ? id.slice(2) : (TONES.find(t => t[0] === id) || [, 'Tone'])[1];
export const hueOf = id => TLOOK[id.startsWith('m:') ? (mineOf(id) || {}).b || 'reed' : id]?.[1] ?? 276;
export const wordsOf = id => id.startsWith('m:') ? 'One of your sounds' : TLOOK[id]?.[0] || '';
export const edited = id => !!store.drafts[id];

// Brightness (−100…100) tilts the spectrum toward the high harmonics, Body toward the 2nd–4th; the loudest is then 1.
export function shaped(a, bright, body){
  if(!bright && !body) return a;
  const air = bright / 100, bod = body / 100;
  const out = Array.from(a, (x, j) => {
    const k = j + 1, high = Math.log2(k) / 4, low = Math.exp(-(((k - 2.7) / 1.65) ** 2));
    const tilt = Math.pow(2, air * high * 3.4 + bod * (low - .32 * high) * 1.65);
    return x * tilt + Math.max(0, bod) * low * .46 + Math.max(0, air) * high * .23;   // (a lift adds harmonics a tone lacks)
  });
  const top = Math.max(...out); return top > 0 ? out.map(x => x / top) : out;
}
// What a tone's edit sounds like (its hex), or its own hex with no edit
export function resultOf(id){
  const b = baseHexOf(id); if(!b) return null;
  const d = store.drafts[id]; if(!d) return b;
  return hexOf(shaped(levelsOf(d.hex || b), d.bright, d.body));
}
// Which tone S.stone is. edit: it's that tone's edit; orig: that tone as it is while an edit waits (Original pressed);
// loose: a sound from elsewhere (a link, the bars before this picker) read as an edit of the nearest preset.
export function toneNow(stone){
  const check = id => {
    if(!id || !baseHexOf(id)) return null;
    if(store.drafts[id] && resultOf(id) === stone) return { id, edit:true };
    if(baseHexOf(id) === stone) return { id, edit:false, orig:!!store.drafts[id] };
    return null;
  };
  const tp = tonePreset(stone);
  return check(store.base) || (tp && check(tp[0])) || check(store.mine.map(m => 'm:' + m.n).find(id => baseHexOf(id) === stone))
    || check(Object.keys(store.drafts).find(id => resultOf(id) === stone)) || { id:nearest(stone), edit:true, loose:true };
}
export function nearest(stone){
  const a = levelsOf(stone), na = Math.max(...a) || 1; let best = 'reed', bd = Infinity;
  for(const [id, , hex] of TONES){ const b = levelsOf(hex), nb = Math.max(...b) || 1; let d = 0; for(let i = 0; i < H; i++) d += (a[i] / na - b[i] / nb) ** 2; if(d < bd){ bd = d; best = id; } }
  return best;
}

// ---- The orb (Astra's, without its motion): drawn on a 160-unit square. ----
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function drawOrb(cv, hex, hue, look){                 // look: { dark, night, small }
  const g = cv.getContext('2d'), size = cv.width, small = look.small, a = levelsOf(hex);
  g.setTransform(size / 160, 0, 0, size / 160, 0, 0); g.clearRect(0, 0, 160, 160);
  const total = a.reduce((p, x) => p + x, 0), energy = Math.max(.8, total - a[0]);
  const sat = look.night ? .55 : 1, hh = look.night ? 4 : hue;
  const h = (s, l, al, dl = 0) => `hsla(${hh + (look.night ? 0 : dl)},${s * sat}%,${clamp(l + (look.dark ? 7 : 0) - (look.night ? 18 : 0), 0, 100)}%,${al})`;
  const r = small ? 58 : 57, count = small ? 96 : 180;
  const lobes = new Float32Array(count + 1), slow = new Float32Array(count + 1), ph = [];
  for(let j = 1; j < H; j++) if(a[j]) ph.push([j + 1, a[j] / energy, j * 2.39996]);
  for(let i = 0; i <= count; i++){
    const ang = Math.PI * 2 * i / count;
    for(const [k, lv, p] of ph){ const w = lv * Math.cos(ang * k + p); lobes[i] += w; if(k <= 5) slow[i] += w; }
  }
  const path = (rad, off, amt, smooth = 0, spin = 0) => {
    const p = new Path2D();
    for(let i = 0; i <= count; i++){
      const v = i / count * 2 * Math.PI + spin, j = (i + off + count) % count;
      const rr = rad * (1 + amt * (small ? .82 : .73) * (lobes[j] * (1 - smooth) + slow[j] * smooth));
      const x = 80 + rr * Math.cos(v), y = 80 + rr * Math.sin(v);
      i ? p.lineTo(x, y) : p.moveTo(x, y);
    }
    p.closePath(); return p;
  };
  if(!total){ g.strokeStyle = h(42, 57, .7); g.lineWidth = 2; g.setLineDash([5, 5]); g.stroke(path(r, 0, 0)); g.setLineDash([]); return; }
  const wash = g.createRadialGradient(71, 70, 2, 81, 79, 76);
  wash.addColorStop(0, h(89, 91, .82)); wash.addColorStop(.44, h(78, 76, .7, -5)); wash.addColorStop(.78, h(76, 60, .34, 7)); wash.addColorStop(1, h(76, 64, 0));
  g.fillStyle = wash; g.fill(path(r * 1.05, 1, .31, .58, .025));
  const fill = g.createLinearGradient(28, 36, 126, 129);
  fill.addColorStop(0, h(86, 64, .51, -9)); fill.addColorStop(.38, h(82, 81, .12, -6)); fill.addColorStop(.72, h(80, 62, .32, 11)); fill.addColorStop(1, h(80, 50, .63, 6));
  g.fillStyle = fill; g.fill(path(r, 0, .32, .2));
  g.lineJoin = 'round';
  const layers = small ? 5 : 10;                              // (Astra's 16 / 6, fewer for a lighter draw)
  for(let i = 0; i < layers; i++){
    const v = i / (layers - 1);
    g.strokeStyle = h(78, 53, small ? .24 + .17 * v : .15 + .24 * v, 12 * v - 8); g.lineWidth = small ? 1.8 : .85;
    g.stroke(path(r * (.72 + .32 * v), 0, .25 + .13 * v, .1, v * .62 - .42));
  }
  const rim = g.createLinearGradient(24, 42, 139, 106);
  rim.addColorStop(0, h(77, 46, .95, -6)); rim.addColorStop(.48, h(82, 60, .73)); rim.addColorStop(1, h(78, 48, .94, 11));
  g.strokeStyle = rim; g.lineWidth = small ? 4.4 : 1.85; g.stroke(path(r, 0, .355));
  const glow = g.createRadialGradient(75, 74, 0, 76, 76, r * (.47 + .35 * a[0] / total));
  glow.addColorStop(0, h(95, 98, look.night ? .35 : .89)); glow.addColorStop(.42, h(96, 93, look.night ? .18 : .44)); glow.addColorStop(1, h(95, 92, 0));
  g.fillStyle = glow; g.fillRect(0, 0, 160, 160);
}
