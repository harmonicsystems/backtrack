// The noise editor (2026-12-20 as the Noise Desk, David's pick "A with Favorites" of
// https://claude.ai/artifact/UycZDqwyfiSwMbypzSKuCd; 2026-12-21 it moved into the Desk, his pick "Rest beside Desk and
// Focus" with "One button by your thumb" of https://claude.ai/artifact/Fihyq5ZwA8ndRMwbKBAqJ1). One card, in two places:
//   the Desk's Noise tab   the noise under the groove (S.nlay, the switch beside its name)
//   Rest                   Noise by itself: the circle, a bar with Sound, the timer and the view button; Sound opens the card
// Its top row is ‹ the sound's name › (the library opens from it) and a heart; under it one of these panels:
//   Sound  an XY pad: the color across (brown … violet, a quarter of the way between neighbours at a time) and the
//          waves' depth up (the bottom is still), with the waves' period under it
//   EQ     the color chips (the source) and the five bands as dots on the spectrum (the filter)
//   Pace   still, waves or a breath (its pattern, cues and hum), the depth, and whether the groove's drone follows
//   Mixer  (Rest only: the Desk has its own) Noise and Drone faders with mute, and how the drone sits under the noise
//   Timer  the length (the groove's session under a groove) and where the sound moves to over it
// and the library: favorites and the built-in textures as covers drawn from the sound itself (the hill is the spectrum:
// color plus EQ; the line over it is the waves; the disc is the drone's key), each favorite with when it was saved, and
// one favorite's page (name, date, recipe, Play this, Share, Remove).
// Like desk.js, nothing here writes S: every control sets a Setup control (or the hidden #nlay / #nxy / #nfavp fields
// that app.js reads) and fires its event. The favorites are state.js's list (localStorage `backtrack-noise-favs`).
import { $, toast, paintNoiseSpectrum } from './ui.js';
import { S, TEXTURES, noisePos, colorWords, noiseName, textureOf, presetString, parseNoise, favList, favNow, favAdd, favRename, favRemove, favRestore,
         soundKey, noiseSlope, noiseTo, keyLabel, lenLabel, mixNext, NMAX, patternLabel, breathHome, npace, durs, fmtN } from './state.js';
import { BANDS, eqOf, eqLive, noiseLive } from './noise.js';

const SV = 'http://www.w3.org/2000/svg';
const svg = (tag, a) => { const e = document.createElementNS(SV, tag); for(const k in a) e.setAttribute(k, a[k]); return e; };
const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z';
const running = () => document.body.dataset.running === 'true';

// ---- what a preset is, in words ----
const eqWords = g => { const db = eqOf(g), on = db.map((v, i) => [v, BANDS[i][2]]).filter(([v]) => v);
  return on.length ? on.map(([v, l]) => `${l === 'Low' ? 'lows' : l === 'High' ? 'highs' : l} ${v > 0 ? '+' : '−'}${Math.abs(v)}`).join(', ') + ' dB' : 'flat'; };
const droneWords = g => g.ndrone === 'off' ? 'Off' : `Wash in ${keyLabel(g.key || S.key)}` + (g.nbr ? { on:', steady', with:', with the breath', gap:', against the breath' }[g.ndrone] : +g.nwave ? { on:', steady', with:', with the waves', gap:', between waves' }[g.ndrone] : '');
const line = (g, color = true) => [color ? (g.ncolor === 'grey' ? 'grey' : colorWords(g).toLowerCase()) : '', g.nbr ? breathHome(g.nbr) : +g.nwave ? `${g.nwave} s waves` : 'still', g.ndrone !== 'off' ? `in ${keyLabel(g.key || S.key)}` : ''].filter(Boolean).join(' · ');
const clock = d => d.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
const year = d => d.getFullYear() !== new Date().getFullYear() ? { year:'numeric' } : {};
const today = d => d.toDateString() === new Date().toDateString();
const savedShort = t => { if(!t) return ''; const d = new Date(t); return today(d) ? 'today, ' + clock(d) : d.toLocaleDateString([], { month:'short', day:'numeric', ...year(d) }) + ' · ' + clock(d); };
const savedLong = t => { if(!t) return ''; const d = new Date(t); return d.toLocaleDateString([], { weekday:'long', month:'long', day:'numeric', ...year(d) }) + ' at ' + clock(d); };

// ---- a cover, drawn from the sound: the hill is its spectrum (the color's slope plus the EQ, 20 Hz … 20 kHz, with a
//      little seeded grain so no two are quite alike), the line over it the waves (flat when still; fewer, taller
//      swells for slow, deep waves), the disc the drone with its key. The colors are theme tokens (--nc-…). ----
const hash = s => { let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const BF = BANDS.map(b => b[1]);
function eqAt(db, f){                                    // straight lines between the bands on a log axis, level past the shelves
  if(f <= BF[0]) return db[0]; if(f >= BF[4]) return db[4];
  for(let i = 0; i < 4; i++) if(f <= BF[i + 1]) return db[i] + (db[i + 1] - db[i]) * Math.log(f / BF[i]) / Math.log(BF[i + 1] / BF[i]);
  return 0;
}
export function cover(g, seed = ''){
  const s = svg('svg', { viewBox:'0 0 100 100', class:'ncover', 'aria-hidden':'true' }), next = +g.nmix && mixNext(g.ncolor);
  s.style.setProperty('--ci', next ? `color-mix(in srgb, var(--nc-${g.ncolor}) ${100 - g.nmix}%, var(--nc-${next}))` : `var(--nc-${g.ncolor})`);
  const r = rng(hash(seed || g.ncolor + g.neq)), db = eqLive(g), slope = noiseSlope(g), pts = [];
  for(let x = 0; x <= 100; x += 4){ const f = 20 * Math.pow(1000, x / 100), y = 64 - (slope * Math.log2(f / 1000) + eqAt(db, f)) * .75 + (r() * 2 - 1) * 1.6;
    pts.push(`${x},${Math.max(38, Math.min(95, y)).toFixed(1)}`); }
  let w = 'M0,30 L100,30';
  if(+g.nwave){ const n = Math.max(2, Math.round(34 / +g.nwave)), amp = +g.nswell * .2, q = [];
    for(let x = 0; x <= 100; x += 2) q.push(`${x},${(30 - amp * Math.pow(Math.sin(Math.PI * x * n / 100), 2)).toFixed(1)}`);
    w = 'M' + q.join(' L'); }
  s.append(svg('path', { class:'ncw', d:w }), svg('path', { class:'nch', d:`M${pts.join(' L')} L100,100 0,100Z` }));
  if(g.ndrone !== 'off'){ const k = keyLabel(g.key || S.key).split('/')[0], t = svg('text', { class:'nck', x:82, y:22.4, 'text-anchor':'middle', 'font-size': k.length > 1 ? 10 : 12 });
    t.textContent = k; s.append(svg('circle', { class:'ncd', cx:82, cy:18, r:11 }), t); }
  return s;
}

// ---- the editor and Rest's bar ----
// H: desk.js's own helpers (el, fire, clamp, mirrorSel, mirrorChips, proxy, pad, channel, store, keepStore, track)
export function initNoiseDesk(H){
  const { el, fire, clamp, mirrorSel, mirrorChips, proxy, pad, channel, store, keepStore, track, fill, viewMenu, fxRow } = H;
  const root = el('section', 'desk ndesk'); root.id = 'ndesk'; root.setAttribute('aria-label', 'Noise');
  const tab = el('div', 'nhost'); tab.dataset.pane = 'noise';                // the Desk's Noise tab
  const card = el('div', 'dpanel ndesk ncard'), panels = el('div', 'npanels');
  const rest = () => S.mode === 'noise', showing = () => rest() ? editing : store.space !== 'focus' && store.tab === 'noise';
  let editing = false;                                                       // Rest: the card is open in place of the circle
  const tabs = el('div', 'seg dtabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Noise');
  const send = (id, v, ev = 'change') => { const f = $(id); f.value = v; fire(f, ev); };
  // shaping or choosing a sound under a groove with the noise off turns it on, as the Tape pad does
  const rouse = () => { if(!rest() && S.nlay !== '1') send('nlay', '1'); };
  const lab = (name, note) => { const h = el('div', 'dphead nhead'); h.append(el('b', 'nlab', name)); if(note) h.append(el('span', 'dk', note)); return h; };

  const seg = (label, items, on, tap, cls = '') => { const w = el('div', 'seg ' + cls); w.setAttribute('role', 'group'); w.setAttribute('aria-label', label);
    for(const [v, n, say] of items){ const b = el('button', null, n); b.type = 'button'; b.dataset.v = v; if(say) b.setAttribute('aria-label', say); b.addEventListener('click', () => tap(v)); w.append(b); }
    return { node:w, sync(){ const now = on(); for(const b of w.children) b.setAttribute('aria-pressed', b.dataset.v === now); } }; };
  const waveSeg = () => seg('A wave every', ['6', '8', '10', '12', '16'].map((v, i) => [v, i ? v : '6 s', `A wave every ${v} seconds`]), () => S.nbr ? '' : S.nwave,
    v => send('nwave', S.nwave === v ? '0' : v), 'nwseg');

  // ---- Sound: color across, the waves' depth up ----
  const STILL = .06, Y0 = .13, YS = .82, X0 = .125, XS = .75;
  const sound = (() => {
    const box = el('div', 'dpanel nsound'); box.dataset.pane = 'sound';
    const read = el('span', 'dk nread'), head = lab('Sound'); head.append(read);
    const at = (x, y, phase) => {
      const pos = Math.round(clamp((x - X0) / XS, 0, 1) * 16), depth = y < Y0 - .03 ? 0 : clamp(Math.round((y - Y0) / YS * 19) * 5 + 5, 5, 100);
      const v = `${pos}.${depth}`, f = $('nxy');
      if(phase === 'start') rouse();
      if(phase === 'end'){ f.value = v; fire(f, 'change'); }
      else if(f.value !== v || phase === 'start'){ f.value = v; fire(f, 'input'); }
    };
    const dot = () => { const p = noisePos(), wave = +S.nwave;
      return [X0 + (p < 0 ? 4 : p) / 16 * XS, wave ? Y0 + (+S.nswell - 5) / 95 * YS : STILL, p < 0]; };   // grey sits off the line: shown hollow at pink
    const xy = pad('Sound: the color across, the waves’ depth up', 'dnoise', at, dot);
    const cols = el('div', 'ncols'); cols.setAttribute('aria-hidden', 'true');
    for(const [i, n] of ['Brown', 'Pink', 'White', 'Blue', 'Violet'].entries()){
      const x = (X0 + i / 4 * XS) * 100, ln = el('i', 'nvl'); ln.style.left = x + '%'; xy.node.append(ln);
      const c = el('span', null, n); c.style.left = x + '%'; cols.append(c);
    }
    const still = el('i', 'nhl'); still.style.bottom = ((Y0 - .03) * 100) + '%';
    xy.node.append(still, el('span', 'dax dax-y1', 'deeper waves'), el('span', 'dax dax-x1', 'still'));
    const wrow = el('div', 'nwrow'), wv = waveSeg();
    wrow.append(el('span', 'dk', 'A wave every'), wv.node);
    box.append(head, xy.node, cols, wrow);
    const sync = () => { xy.sync();
      wv.sync();
      read.textContent = (S.ncolor === 'grey' ? 'Grey (pink, its ends lifted)' : colorWords()) + ' · ' + (S.nbr ? `breath, depth ${S.nswell}` : +S.nwave ? `waves, depth ${S.nswell}` : 'still'); };
    return { node:box, sync };
  })();

  // ---- EQ: the color (the source), and the five bands as dots on the spectrum (the filter) ----
  const RANGE = 24, SHOWF = [32, 250, 1000, 4000, 16000];   // the shelves' dots sit where they reach full gain, as the output EQ's do
  const eq = (() => {
    const box = el('div', 'dpanel neqp'); box.dataset.pane = 'eq';
    const chips = mirrorChips('ncolors', 'Color'); chips.node.classList.add('ncolchips');
    const h2 = lab('EQ', 'the filter · drag a dot'), flat = proxy('neqflat', 'dchip nflat', 'Flat', 'Flat: every band at 0'); h2.append(flat);
    const wrap = el('div', 'neqbox'), cv = el('canvas'); cv.setAttribute('aria-hidden', 'true'); wrap.id = 'pad-neq';
    wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'EQ: five bands over the spectrum');
    const X = f => Math.log(f / 20) / Math.log(1000);
    const hs = BANDS.map((b, i) => { const h = el('button', 'oeqh neqh'); h.type = 'button'; h.tabIndex = 0; h.dataset.i = i; h.setAttribute('role', 'slider');
      h.setAttribute('aria-valuemin', -12); h.setAttribute('aria-valuemax', 12); h.setAttribute('aria-label', (b[2] === 'Low' ? 'Lows' : b[2] === 'High' ? 'Highs' : b[2] + ' hertz') + ', dB');
      h.style.left = (X(SHOWF[i]) * 100).toFixed(2) + '%'; return h; });
    wrap.append(cv, ...hs);
    const setBand = (i, db, ev = 'input') => { const f = $('neq' + i), v = String(clamp(Math.round(db), -12, 12)); if(f.value !== v || ev === 'change'){ f.value = v; fire(f, 'input'); if(ev === 'change') fire(f, 'change'); } };
    let drag = -1;
    const where = e => { const r = wrap.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    wrap.addEventListener('pointerdown', e => { const [x, y] = where(e); let best = 0;
      const own = e.target.closest('.neqh'); if(own) best = +own.dataset.i; else SHOWF.forEach((f, i) => { if(Math.abs(X(f) - x) < Math.abs(X(SHOWF[best]) - x)) best = i; });
      drag = best; wrap.setPointerCapture(e.pointerId); wrap.classList.add('on'); if(!own) setBand(best, (.5 - y) * 2 * RANGE); e.preventDefault(); hs[best].focus({ preventScroll:true }); });
    wrap.addEventListener('pointermove', e => { if(drag < 0) return; setBand(drag, (.5 - where(e)[1]) * 2 * RANGE); });
    const end = () => { if(drag < 0) return; const i = drag; drag = -1; wrap.classList.remove('on'); setBand(i, +$('neq' + i).value, 'change'); };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
    wrap.addEventListener('keydown', e => { const h = e.target.closest('.neqh'); if(!h) return; const i = +h.dataset.i, v = +$('neq' + i).value;
      const d = { ArrowUp:1, ArrowRight:1, ArrowDown:-1, ArrowLeft:-1, PageUp:3, PageDown:-3 }[e.key];
      if(d != null){ e.preventDefault(); setBand(i, v + d, 'change'); } else if(e.key === 'Home' || e.key === 'End'){ e.preventDefault(); setBand(i, e.key === 'Home' ? -12 : 12, 'change'); } });
    box.append(lab('Color', 'the source'), chips.node, h2, wrap, el('p', 'dvnote', 'While it plays, the picture is the noise itself, after the EQ and the waves.'));
    const sync = () => { chips.sync(); flat.disabled = S.neq === '0.0.0.0.0';
      eqOf().forEach((db, i) => { hs[i].style.top = ((.5 - db / (2 * RANGE)) * 100).toFixed(2) + '%'; hs[i].dataset.v = db ? (db > 0 ? '+' : '−') + Math.abs(db) : '';
        hs[i].setAttribute('aria-valuenow', db); hs[i].setAttribute('aria-valuetext', `${db > 0 ? '+' : ''}${db} dB`); });
      paintNoiseSpectrum(cv, RANGE, '--ch-noise'); };
    return { node:box, sync, paint: () => paintNoiseSpectrum(cv, RANGE, '--ch-noise') };
  })();

  // ---- Mixer: Noise and Drone, and how the drone sits under the noise ----
  const mix = (() => {
    const box = el('div', 'dpanel nmixp'); box.dataset.pane = 'mix';
    const strips = el('div', 'dmix nmix');
    const chans = [channel({ id:'noise', name:'Noise', level:'nvol', color:'var(--ch-noise)', nosolo:true, note: () => noiseName() }),
                   channel({ id:'ndrone', name:'Drone', level:'ndvol', color:'var(--ch-drone)', nosolo:true, note: () => S.ndrone === 'off' ? 'Off' : `Wash in ${keyLabel()}` })];
    strips.append(...chans.map(c => c.node));
    const feel = mirrorChips('ndrone', 'The drone under the noise'), key = mirrorSel('nkey', 'Key', 'dsel nkeysel'); feel.node.classList.add('nfeel');
    const dh = lab('Drone', 'how it sits under the noise'); dh.querySelector('.nlab').classList.add('ndl');
    key.node.querySelector('.dk').remove(); dh.append(key.node);
    box.append(strips, dh, feel.node);
    const sync = () => { for(const c of chans) c.sync(); feel.sync(); key.sync(); key.node.querySelector('select').disabled = S.ndrone === 'off'; };
    return { node:box, sync };
  })();

  // ---- Pace: what moves the noise, how deep, and whether the groove's drone goes with it ----
  const pace = (() => {
    const box = el('div', 'dpanel npacep'); box.dataset.pane = 'pace';
    const click = (id, sel) => { const b = $(id).querySelector(sel); if(b) b.click(); };
    const how = seg('Pace', [['still', 'Still'], ['waves', 'Waves'], ['breath', 'Breath']], () => npace(), v => click('npace', `[data-pace="${v}"]`));
    const wv = waveSeg(), wl = el('div', 'nrow'); wl.append(lab('A wave every'), wv.node);
    const br = el('div', 'nrow'), pats = mirrorChips('nbpat', 'Breath patterns'), nums = el('div', 'nnums');
    const secs = ['In', 'Hold', 'Out', 'Hold'].map((n, i) => { const f = el('label'), x = el('input'); x.type = 'number'; x.inputMode = 'decimal'; x.min = 0; x.max = 30; x.step = .5; x.setAttribute('aria-label', `${n}, seconds`);
      x.addEventListener('change', () => { $('nbd' + i).value = x.value; fire($('nbd' + i), 'change'); }); f.append(el('span', 'dk', n), x); nums.append(f); return x; });
    const cue = mirrorSel('ncue', 'Cues'), hum = mirrorSel('nhum', 'Hum'), two = el('div', 'ntwo'); two.append(cue.node, hum.node);
    br.append(lab('Breath', 'seconds'), pats.node, nums, two);
    const dep = el('label', 'slider ddlevel ndepth'), tr = el('span', 'track'), di = el('input'), dv = el('output'); di.type = 'range'; di.min = 0; di.max = 100; di.step = 5; di.setAttribute('aria-label', 'Depth');
    tr.append(di); dep.append(el('span', null, 'Depth'), tr, dv);
    di.addEventListener('input', () => { $('nswell').value = di.value; fire($('nswell'), 'input'); }); di.addEventListener('change', () => { $('nswell').value = di.value; fire($('nswell'), 'change'); });
    const dr = el('div', 'nrow'), note = el('p', 'dvnote');
    const goes = seg('The groove’s drone', [['off', 'Steady'], ['with', 'With'], ['gap', 'Between']], () => S.ndrone === 'on' ? 'off' : S.ndrone, v => click('ndrone', `[data-nd="${v}"]`), 'ndrseg');
    dr.append(lab('The groove’s drone'), goes.node, note);
    box.append(how.node, wl, br, dep, dr);
    const sync = () => { const p = npace(); how.sync(); wv.sync(); wl.hidden = p !== 'waves'; br.hidden = p !== 'breath'; dep.hidden = p === 'still'; dr.hidden = rest();
      if(p === 'breath'){ pats.sync(); cue.sync(); hum.sync(); durs(S.nbr).forEach((v, i) => { if(document.activeElement !== secs[i]) secs[i].value = fmtN(v); }); }
      if(di.value !== S.nswell) di.value = S.nswell; fill(di); dv.textContent = S.nswell;
      if(!dr.hidden){ goes.sync(); const w = p === 'breath' ? 'the breath' : 'the waves';
        note.textContent = S.ndrone === 'with' || S.ndrone === 'gap' ? (p === 'still' ? 'The noise is still, so for now the drone stays steady.' : S.ndrone === 'with' ? `The drone swells with ${w}.` : `The drone comes up between: as ${w} sink${p === 'breath' ? 's' : ''}.`) : 'The drone keeps one level.'; } };
    return { node:box, sync };
  })();

  // ---- Timer: how long, and where the sound moves to over it ----
  const timer = (() => {
    const box = el('div', 'dpanel ntimep'); box.dataset.pane = 'time';
    const mine = mirrorSel('nlen', 'Timer'), grooves = mirrorSel('len', 'The groove’s session'), note = el('p', 'dvnote');
    const to = [['tosound', 'Sound'], ['towave', 'Waves'], ['toswell', 'Depth']].map(([id, n]) => mirrorSel(id, n)), row = el('div', 'nthree'); row.append(...to.map(t => t.node));
    box.append(mine.node, grooves.node, lab('Over that time, move to'), row, note);
    const sync = () => { mine.sync(); grooves.sync(); for(const t of to) t.sync(); mine.node.hidden = !rest(); grooves.node.hidden = rest();
      const go = noiseTo(), named = lenLabel();
      note.textContent = S.len === '0' ? (rest() ? 'No timer: it plays until you stop it.' : 'No length: the noise plays as long as the groove.')
        : (rest() ? `The noise fades out over the last 30 seconds (${named}).` : `The noise ends with the groove (${named}).`) + (!go ? '' : S.len[0] === 'l' ? ' Moving needs minutes or a time of day, not loops.' : ` On the way it moves to ${go.line}.`); };
    return { node:box, sync };
  })();

  // ---- every sound there is to step through and browse: your favorites (newest first), then the built-in textures ----
  const texPreset = t => `n-${t[2]}` + (t[3] !== '0.0.0.0.0' ? '/e' + t[3] : '') + (t[4] !== '0' ? `/w${t[4]}` + (t[5] !== '50' ? '/s' + t[5] : '') : '');
  const sorted = () => { const f = [...favList()]; const how = store.nsort || 'new';
    return how === 'name' ? f.sort((a, b) => a.n.localeCompare(b.n)) : how === 'old' ? f.sort((a, b) => a.t - b.t) : f.sort((a, b) => b.t - a.t); };
  const loadFav = f => { rouse(); send('nfavp', `${f.p}|${f.nv}|${f.nd}`); track('desk', { what:'fav', tab:'load' }); };
  const loadTex = t => { rouse(); const b = $('ntex').querySelector(`[data-tex="${t[0]}"]`); if(b) b.click(); };
  const everything = () => [...sorted().map(f => ({ fav:f, name:f.n })), ...TEXTURES.map(t => ({ tex:t, name:t[1] }))];
  const nowAt = list => { const f = favNow(); if(f) return list.findIndex(x => x.fav === f); const t = textureOf(); return t ? list.findIndex(x => x.tex === t) : -1; };
  // ‹ ›: the next one that is a different sound. A texture keeps the drone and the timer you have, so it can come out
  // as the very favorite you were on ("Deep" under a drone in A is "Deep, late"): then the step goes one further.
  const step = d => { const list = everything(), n = list.length; let i = nowAt(list); if(i < 0) i = d > 0 ? -1 : n;
    for(let k = 0; k < n; k++){ i = (i + d + n) % n; const x = list[i]; if(x.fav) loadFav(x.fav); else loadTex(x.tex); if(nowAt(everything()) === i) break; } };
  const told = () => send('nfavp', '');                 // the list changed: the app writes the name again (title, lock screen)

  // ---- the heart: keep what plays now, or let it go ----
  function forget(f){
    const gone = favRemove(f.t); if(!gone) return;
    track('desk', { what:'fav', tab:'remove' }); told();
    toast(`Removed “${f.n}” from Favorites`, { action:'Keep it', ms:6000, onAction: () => { favRestore(gone); told(); soon(); } });
    if(store.ntab === 'fav') show('lib');
  }
  function heartTap(){
    const f = favNow();
    if(f){ forget(f); soon(); return; }
    const t = textureOf(), made = favAdd(t ? t[1] : noiseName().replace(/ noise$/, ''));
    if(!made){ toast('Favorites is full (60). Remove one to keep another.'); return; }
    track('desk', { what:'fav', tab:'save' }); told();
    toast(`Saved to Favorites · ${savedShort(made.t)}`, { action:'Name it', ms:6000, onAction: () => { detail.open(made, true); } });
    soon();
  }

  // ---- the library: covers to browse ----
  const lib = (() => {
    const box = el('div', 'dpanel nlib'); box.dataset.pane = 'lib';
    const top = el('div', 'nlibtop'), title = el('h2', 'nlibh', 'Sounds');
    const sort = el('label', 'dsel nsort'), ssel = el('select'); ssel.setAttribute('aria-label', 'Order');
    for(const [v, n] of [['new', 'Newest first'], ['old', 'Oldest first'], ['name', 'By name']]){ const o = el('option', null, n); o.value = v; ssel.append(o); }
    sort.append(ssel); ssel.addEventListener('change', () => { store.nsort = ssel.value; keepStore(); draw(true); });
    top.append(title, sort);
    const seg = el('div', 'seg nlibseg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Which sounds');
    const bf = el('button'), bb = el('button', null, `Built in · ${TEXTURES.length}`); bf.type = bb.type = 'button';
    bf.addEventListener('click', () => { store.nlib = 'fav'; keepStore(); draw(true); }); bb.addEventListener('click', () => { store.nlib = 'tex'; keepStore(); draw(true); });
    seg.append(bf, bb);
    const hint = el('p', 'dvnote nlibhint'), grid = el('div', 'ngrid');
    box.append(top, seg, hint, grid);
    let sig = '';
    const tile = (x, g, seed) => {
      const b = el('button', 'ntile'); b.type = 'button';
      const art = el('span', 'nart'); art.append(cover(g, seed));
      b.append(art, el('span', 'ntn', x.name), el('span', 'nti', line(g)));
      if(x.fav) b.append(el('span', 'nti', 'Saved ' + savedShort(x.fav.t)));
      b.addEventListener('click', () => {
        if(b.getAttribute('aria-current') === 'true' && x.fav){ detail.open(x.fav); return; }   // the one playing: a second tap opens its page
        if(x.fav) loadFav(x.fav); else loadTex(x.tex);
      });
      return b;
    };
    function draw(force){
      const which = store.nlib === 'tex' ? 'tex' : 'fav', favs = sorted();
      bf.textContent = `Favorites · ${favs.length}`; bf.setAttribute('aria-pressed', which === 'fav'); bb.setAttribute('aria-pressed', which === 'tex');
      sort.hidden = which !== 'fav' || favs.length < 2; if(ssel.value !== (store.nsort || 'new')) ssel.value = store.nsort || 'new';
      const now = which + '|' + (store.nsort || 'new') + '|' + S.acc + '|' + favs.map(f => f.t + f.n + f.p).join('|');
      if(force || now !== sig){ sig = now;
        grid.replaceChildren(...(which === 'fav' ? favs.map(f => tile({ fav:f, name:f.n }, parseNoise(f.p), soundKey(f.p)))
                                                  : TEXTURES.map(t => tile({ tex:t, name:t[1] }, { ...parseNoise(texPreset(t)), ndrone:'off' }, t[0])))); }
      hint.textContent = which === 'fav' ? (favs.length ? 'Tap a cover to hear it. Tap the one playing for its page.' : 'No favorites yet. The heart beside the sound’s name keeps what’s playing, with the date.')
                                         : 'The five textures BackTrack comes with. Change one and tap the heart to keep your own.';
      const cur = which === 'fav' ? favs.indexOf(favNow()) : TEXTURES.indexOf(favNow() ? undefined : textureOf());
      [...grid.children].forEach((b, i) => b.setAttribute('aria-current', i === cur));
    }
    return { node:box, sync: () => draw(false) };
  })();

  // ---- one favorite: its cover, its name, when it was saved, what it is ----
  const detail = (() => {
    const box = el('div', 'dpanel nfav'); box.dataset.pane = 'fav';
    const back = el('button', 'nback', '‹ Favorites'); back.type = 'button'; back.addEventListener('click', () => show('lib'));
    const art = el('div', 'nfart'), nl = el('label', 'nname'), name = el('input'); name.type = 'text'; name.id = 'nfname'; name.maxLength = NMAX; name.autocomplete = 'off'; name.enterKeyHint = 'done';
    nl.append(el('span', 'dk', 'Name'), name);
    const saved = el('p', 'nsaved'), rows = el('dl', 'nrows'), acts = el('div', 'nacts');
    const play = el('button', 'btn nplay', 'Play this'), share = el('button', 'btn', 'Share'), rem = el('button', 'btn', 'Remove'); play.type = share.type = rem.type = 'button';
    acts.append(play, share, rem);
    box.append(back, art, nl, saved, rows, acts);
    let f = null, sig = '';
    const row = (k, v) => { const d = el('div'); d.append(el('dt', null, k), el('dd', null, v)); return d; };
    const draw = () => {
      if(!f || !favList().includes(f)){ if(store.ntab === 'fav') show('lib'); return; }
      const g = parseNoise(f.p), now = f.p + f.n + f.t + S.acc;
      if(document.activeElement !== name && name.value !== f.n) name.value = f.n;
      if(now === sig) return; sig = now;
      art.replaceChildren(cover(g, soundKey(f.p)));
      saved.replaceChildren('Saved ', el('b', null, savedLong(f.t).split(' at ')[0]), ' at ' + savedLong(f.t).split(' at ')[1]);
      const to = noiseTo(g);
      rows.replaceChildren(row('Color', g.ncolor === 'grey' ? 'Grey' : colorWords(g)), row('EQ', eqWords(g)), row('Pace', g.nbr ? `breath ${patternLabel(g.nbr)}, depth ${g.nswell}` + (g.ncue === 'off' ? ', no cues' : g.ncue === 'count' ? ', counts' : ', cues') + (g.nhum === '1' ? ', hum' : '') : +g.nwave ? `waves every ${g.nwave} s, depth ${g.nswell}` : 'still'),
        row('Drone', droneWords(g)), row('Timer', lenLabel(g.len) + (to && g.len !== '0' ? `, moving to ${to.line}` : '')), row('Levels', `noise ${Math.round(f.nv * 100)}` + (g.ndrone !== 'off' ? ` · drone ${Math.round(f.nd * 100)}` : '')));
    };
    const rename = () => { if(!f) return; const ok = favRename(f.t, name.value); if(!ok) name.value = f.n; else { name.value = f.n; track('desk', { what:'fav', tab:'name' }); told(); } sig = ''; soon(); };
    name.addEventListener('change', rename);
    name.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); name.blur(); } else if(e.key === 'Escape'){ e.stopPropagation(); name.value = f ? f.n : ''; name.blur(); } e.stopPropagation(); });
    play.addEventListener('click', () => { if(!f) return; loadFav(f); if(!running()) $('go').click(); });
    share.addEventListener('click', async () => { if(!f) return;
      const url = location.origin + location.pathname + '?p=' + f.p + `&d=mix/nv${Math.round(f.nv * 100)}/nd${Math.round(f.nd * 100)}`;
      track('desk', { what:'fav', tab:'share' });
      try{ if(navigator.share){ await navigator.share({ title:`BackTrack · ${f.n}`, url }); return; } }catch(e){ if(e && e.name === 'AbortError') return; }
      try{ await navigator.clipboard.writeText(url); toast('Link copied'); }catch(e){ toast('Couldn’t copy the link here'); } });
    rem.addEventListener('click', () => { if(f) forget(f); });
    return { node:box, sync:draw, open(x, focus){ f = x; sig = ''; show('fav'); if(focus) setTimeout(() => { name.focus(); name.select(); }, 60); } };
  })();

  panels.append(sound.node, eq.node, pace.node, mix.node, timer.node, lib.node, detail.node);

  // any other control of the sound does too (a menu once it's changed, not when it opens)
  for(const p of [sound, eq, pace]){ p.node.addEventListener('click', e => { if(e.target.closest('button, .neqbox')) rouse(); }); p.node.addEventListener('change', rouse); }

  // ---- the card's top: ‹ name ›, the heart, and under a groove the switch ----
  const TABS = [['sound', 'Sound'], ['eq', 'EQ'], ['pace', 'Pace'], ['mix', 'Mixer'], ['time', 'Timer']];
  for(const [t, n] of TABS){ const b = el('button', null, n); b.type = 'button'; b.dataset.t = t;
    b.addEventListener('click', () => { if(store.ntab !== t) track('desk', { what:'tab', tab:'n-' + t }); show(t); }); tabs.append(b); }
  const prev = el('button', 'dbtn', '‹'), next = el('button', 'dbtn', '›'), nameb = el('button', 'nnameb'), nv = el('span', 'nnamev');
  prev.type = next.type = nameb.type = 'button'; prev.setAttribute('aria-label', 'Previous sound'); next.setAttribute('aria-label', 'Next sound');
  prev.id = 'nprev'; next.id = 'nnext'; nameb.id = 'nlibbtn'; nameb.append(nv);
  prev.addEventListener('click', () => step(-1)); next.addEventListener('click', () => step(1));
  nameb.addEventListener('click', () => { const open = store.ntab === 'lib' || store.ntab === 'fav'; if(!open) track('desk', { what:'tab', tab:'n-lib' }); show(open ? (store.nback || 'sound') : 'lib'); });
  const g1 = el('span', 'dgrp ngrp'); g1.append(prev, nameb, next);
  const heart = el('button', 'dbtn nheart'); heart.type = 'button'; heart.id = 'nheart';
  const hs = svg('svg', { viewBox:'0 0 24 24', 'aria-hidden':'true' }); hs.append(svg('path', { d:HEART })); heart.append(hs);
  heart.addEventListener('click', heartTap);
  const sw = el('button', 'nsw'); sw.type = 'button'; sw.id = 'nswitch'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', 'Noise under the groove'); sw.append(el('i'));
  sw.addEventListener('click', () => { const on = S.nlay !== '1'; send('nlay', on ? '1' : '0'); track('desk', { what:'nlay', on }); });
  const top = el('div', 'drow ntop'); top.append(g1, heart, sw);
  const fx = fxRow(['noise'], rouse);                       // under a groove: the noise's own reverb, echo and tape
  card.append(top, tabs, panels, fx.node);

  // ---- Rest's bar: Sound (the card, in place of the circle), the timer, the view button ----
  const bar = el('section', 'restbar'); bar.id = 'restbar'; bar.setAttribute('aria-label', 'Rest');
  const open = el('button', 'rpill rsound'); open.type = 'button'; open.id = 'rsound'; open.addEventListener('click', () => edit(!editing));
  // the timer: Setup's own menu, its Off spelled out (a bare "Off" on a pill says nothing)
  const tl = el('label', 'rpill rtimer'), tv = el('span'), tsel = el('select'); tsel.id = 'rtimer'; tsel.setAttribute('aria-label', 'Timer'); tl.append(tv, tsel);
  let tsig = '';
  const tsync = () => { const src = $('nlen'), now = [...src.options].map(o => o.value + o.textContent).join('|');
    if(now !== tsig){ tsig = now; tsel.replaceChildren(...[...src.options].map(o => { const x = el('option', null, o.value === '0' ? 'No timer' : o.textContent); x.value = o.value; return x; })); }
    if(tsel.value !== src.value) tsel.value = src.value;
    const o = tsel.selectedOptions[0], txt = S.len === '0' || !o ? 'No timer' : lenLabel(); if(tv.textContent !== txt) tv.textContent = txt; };
  tsel.addEventListener('change', () => send('nlen', tsel.value));
  const go = proxy('go', 'dgo rgo', '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pl" d="M8 5.5v13l11-6.5z"/><rect class="st" x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>', 'Start');
  const view = viewMenu('rview'); bar.append(open, tl, go, view.node, view.menu);
  function edit(on){ editing = on; if(on){ track('desk', { what:'tab', tab:'n-' + store.ntab }); if(store.ntab === 'fav') show('lib'); } place(); window.scrollTo(0, 0); soon(); }
  // the one card goes where it's needed: the Desk's tab under a groove, Rest's page in Noise
  function place(){
    const to = rest() ? root : tab; if(card.parentNode !== to) to.append(card);
    if(!rest()) editing = false;
    if(editing) document.body.dataset.redit = '1'; else delete document.body.dataset.redit;
    root.hidden = !editing; sw.hidden = fx.node.hidden = rest();
    tabs.querySelector('[data-t="mix"]').hidden = !rest();
    if(!rest() && store.ntab === 'mix') show('sound');
  }

  function show(t){
    if(t !== 'lib' && t !== 'fav') store.nback = t;
    store.ntab = t; keepStore();
    for(const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.t === t);
    for(const p of panels.children) p.hidden = p.dataset.pane !== t;
    nameb.setAttribute('aria-expanded', t === 'lib' || t === 'fav');
    soon();
  }

  const syncTop = () => {
    const f = favNow(), nm = noiseName(), named = !!f || !!textureOf(), short = named ? nm : nm.replace(/ noise$/, '');   // "Blue noise" is "Blue" on the button
    if(nv.textContent !== short) nv.textContent = short;
    nameb.setAttribute('aria-label', `${nm}: browse the sounds`);
    heart.setAttribute('aria-pressed', !!f); heart.setAttribute('aria-label', f ? `In Favorites, saved ${savedShort(f.t)}. Tap to remove` : 'Keep this sound in Favorites');
    const on = rest() || S.nlay === '1'; sw.setAttribute('aria-checked', on); card.classList.toggle('noff', !on);
  };
  const syncBar = () => {
    const run = running(); open.textContent = editing ? 'Done' : 'Sound'; open.setAttribute('aria-expanded', editing); open.classList.toggle('on', editing);
    tsync(); view.sync(); go.setAttribute('aria-label', run ? 'Stop' : 'Start'); go.dataset.run = run;
  };

  // while it plays and the EQ shows: the live spectrum, 30 times a second in Rest, 15 under a groove (which has the
  // strip's chords to draw too)
  let fr = 0;
  const loop = () => { if(fr) return; const stepf = () => { fr = 0; if(document.hidden || !showing() || store.ntab !== 'eq' || !noiseLive()) return;
    eq.paint(); fr = setTimeout(() => requestAnimationFrame(stepf), rest() ? 25 : 58); }; fr = requestAnimationFrame(stepf); };

  let raf = 0;
  function refresh(){
    raf = 0; place(); if(rest()) syncBar();
    if(!showing()) return;
    syncTop(); fx.sync();
    const t = store.ntab;
    (t === 'pace' ? pace : t === 'time' ? timer : t === 'eq' ? eq : t === 'mix' ? mix : t === 'lib' ? lib : t === 'fav' ? detail : sound).sync();
    loop();
  }
  function soon(){ if(!raf) raf = requestAnimationFrame(refresh); }
  show(['sound', 'eq', 'pace', 'mix', 'time', 'lib'].includes(store.ntab) ? store.ntab : 'sound');
  place();
  return { root, tab, bar, sync: refresh };
}
