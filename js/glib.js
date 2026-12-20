// Groove's library (Setup ▸ Recents ▸ All ›, 2026-12-20, David chose "two libraries, one look" over one shared with
// Noise or a plain list): the Noise library's shape (covers, an order, a page per setup) for Groove.
//   History    every distinct setup played for 20 s or more (history.js's sessions, this phone or shortcut only),
//              with how often and how long, and when last
//   Favorites  setups kept under a name with the heart (state.js `backtrack-groove-favs`), each with its mix
// A tap loads a setup (with its levels and A where the entry kept them: sessions since v127, every favorite); a tap on
// the one playing opens its page. Like the Desk, nothing here writes S: loading goes through app.js's loadPreset.
// A cover is drawn from the setup: the ring is one bar of the beat (kick big, snare middling, hats small; the click's
// beats when there's no machine), the arcs round it the progression's chords, the disc the key, the tint the tempo
// (slow toward the drone's blue, fast toward the beat's vermilion).
import { $, toast } from './ui.js';
import { S, presetString, parseGroove, gfavList, gfavNow, gfavFind, gfavAdd, gfavRename, gfavRemove, gfavRestore, soundKey, mixNow, mixRead,
         keyLabel, progOffs, progCode, chordSteps, lenLabel, NMAX } from './state.js';
import { beatOf, kitOf } from './machine.js';
import { track } from './usage.js';

const SV = 'http://www.w3.org/2000/svg';
const svg = (tag, a) => { const e = document.createElementNS(SV, tag); for(const k in a) e.setAttribute(k, a[k]); return e; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z';
const clock = d => d.toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
const year = d => d.getFullYear() !== new Date().getFullYear() ? { year:'numeric' } : {};
const today = d => d.toDateString() === new Date().toDateString();
const when = t => { if(!t) return ''; const d = new Date(t); return today(d) ? 'today, ' + clock(d) : d.toLocaleDateString([], { month:'short', day:'numeric', ...year(d) }) + ' · ' + clock(d); };
const whenLong = t => { if(!t) return ''; const d = new Date(t); return d.toLocaleDateString([], { weekday:'long', month:'long', day:'numeric', ...year(d) }) + ' at ' + clock(d); };
const mins = s => s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;
const cache = new Map();
const fields = p => { if(!cache.has(p)) cache.set(p, parseGroove(p)); return cache.get(p); };

// ---- a cover ----
const hits = g => {                                       // one bar of 16 steps: 3 kick, 2 snare or clap, 1 anything else, 0 rest
  const b = g.beat && beatOf(g.beat), out = new Array(16).fill(0);
  if(b){ for(const [lane, pat] of Object.entries(b.lanes)) for(let i = 0; i < 16; i++) if(pat[i] && pat[i] !== '.')
    out[i] = Math.max(out[i], pat[i] === "g" ? 1 : /^kick/.test(lane) ? 3 : /^(snare|clap|rim)/.test(lane) ? 2 : 1); return out; }
  if(g.sound === 'drums'){ for(let i = 0; i < 16; i += 4) out[i] = i % 8 ? 2 : 3; return out; }   // a loop: its beats, kick on 1 and 3
  const top = +g.meter || 4; return Array.from({ length:16 }, (_, i) => i % Math.max(1, Math.round(16 / top)) ? 0 : i ? 1 : 3);   // the click's pulses
};
export function cover(g){
  const s = svg('svg', { viewBox:'0 0 100 100', class:'ncover gcover', 'aria-hidden':'true' }), w = Math.max(0, Math.min(1, (+g.bpm - 60) / 100));
  s.style.setProperty('--ci', `color-mix(in srgb, var(--ch-beat) ${Math.round(w * 100)}%, var(--ch-drone))`);
  const h = hits(g);
  h.forEach((v, i) => { const a = -Math.PI / 2 + i / 16 * 2 * Math.PI, r = 31;
    s.append(svg('circle', { class: v ? 'gch' : 'gcr', cx:(50 + r * Math.cos(a)).toFixed(2), cy:(50 + r * Math.sin(a)).toFixed(2), r: [1.3, 2.4, 3.8, 5.2][v] })); });
  if(g.wash === 'on' && progCode(g) !== 'off'){                       // the chords: one arc per step, a minor one thinner
    const offs = progOffs(g), q = progCode(g) === 'x' ? chordSteps(g).map(x => x[1]) : [], n = Math.min(offs.length, 16), R = 44, gap = n > 1 ? .07 : 0;
    for(let i = 0; i < n; i++){ const a0 = -Math.PI / 2 + (i / n + gap / 2) * 2 * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / n - gap / 2) * 2 * Math.PI;
      const p = (a, r) => `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`, minor = /^[mohnpv]/.test(q[i] || '');
      s.append(svg('path', { class:'gca' + (minor ? ' m' : ''), d: n === 1 ? `M50,6 A44,44 0 1 1 49.9,6` : `M${p(a0, R)} A${R},${R} 0 0 1 ${p(a1, R)}` })); }
  }
  const k = keyLabel(g.key).split('/')[0], t = svg('text', { class:'nck', x:50, y:54.5, 'text-anchor':'middle', 'font-size': k.length > 1 ? 13 : 15 });
  t.textContent = k; s.append(svg('circle', { class: g.wash === 'on' ? 'ncd' : 'gcd', cx:50, cy:50, r:13 }), t);
  return s;
};

// ---- what a setup is, in a line and in rows ----
const beatName = g => g.beat && beatOf(g.beat) ? beatOf(g.beat).name + ' on ' + kitOf(g.kit).name : g.sound === 'drums' ? 'drum loop' : 'click';
const line = g => [`${g.bpm} bpm`, beatName(g)].join(' · ');
const levels = m => { const x = mixRead(m); if(!x) return 'as this phone has them (not kept)';
  const L = x.levels, bits = [`beat ${Math.round(L.dvol * 100)}`, `drone ${Math.round(L.wvol * 100)}`, `click ${Math.round(L.cvol * 100)}`, `bass ${Math.round(L.bvol * 100)}`, `arp ${Math.round(L.avol * 100)}`];
  return bits.join(' · ') + (x.a4 !== '440' ? ` · A = ${x.a4}` : ''); };

export function initLibrary(H){
  const box = $('panel-glib'); if(!box) return;
  const store = (() => { try{ return JSON.parse(localStorage.getItem('backtrack-glib') || '{}') || {}; }catch(e){ return {}; } })();
  const keep = () => { try{ localStorage.setItem('backtrack-glib', JSON.stringify(store)); }catch(e){} };
  let sessions = [], page = null, sig = '';

  // ---- the list: History (sessions grouped by setup) and Favorites ----
  const top = el('div', 'nlibtop'), seg = el('div', 'seg nlibseg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Which setups');
  const bh = el('button'), bf = el('button'); bh.type = bf.type = 'button'; seg.append(bh, bf);
  const sort = el('label', 'dsel nsort'), ssel = el('select'); ssel.setAttribute('aria-label', 'Order'); sort.append(ssel);
  const heart = el('button', 'dbtn nheart gheart'); heart.type = 'button';
  const hs = svg('svg', { viewBox:'0 0 24 24', 'aria-hidden':'true' }); hs.append(svg('path', { d:HEART })); heart.append(hs);
  top.append(seg, heart);
  const hint = el('p', 'dvnote nlibhint'), grid = el('div', 'ngrid glgrid');
  const list = el('div', 'glist'); list.append(top, sort, hint, grid);

  // ---- one setup's page ----
  const pg = el('div', 'glpage'); pg.hidden = true;
  const back = el('button', 'nback'); back.type = 'button'; back.addEventListener('click', () => { page = null; draw(true); });
  const art = el('div', 'nfart'), title = el('h3', 'glh'), nl = el('label', 'nname'), name = el('input');
  name.type = 'text'; name.maxLength = NMAX; name.autocomplete = 'off'; name.enterKeyHint = 'done'; nl.append(el('span', 'dk', 'Name'), name);
  const saved = el('p', 'nsaved'), rows = el('dl', 'nrows'), acts = el('div', 'nacts');
  const play = el('button', 'btn nplay', 'Play this'), keepb = el('button', 'btn'), share = el('button', 'btn', 'Share');
  play.type = keepb.type = share.type = 'button'; acts.append(play, keepb, share);
  pg.append(back, art, title, nl, saved, rows, acts);
  box.append(list, pg);

  const which = () => store.tab === 'fav' ? 'fav' : 'hist';
  const SORTS = { hist:[['new', 'Last played'], ['most', 'Most played'], ['name', 'By name']], fav:[['new', 'Newest first'], ['old', 'Oldest first'], ['name', 'By name']] };
  // History: one item per distinct setup, the newest entry's mix (older entries have none)
  const history = () => {
    const by = new Map();
    for(const x of sessions){ if(x.mode !== 'groove' || !x.preset || !fields(x.preset)) continue;
      const k = soundKey(x.preset), e = by.get(k) || { p:x.preset, name:x.home || x.name, n:0, sec:0, last:0, first:Infinity, m:'' };
      e.n++; e.sec += x.seconds || 0; e.first = Math.min(e.first, x.start);
      if(x.start > e.last){ e.last = x.start; e.p = x.preset; e.name = x.home || x.name; e.m = x.mix || ''; }
      by.set(k, e); }
    const out = [...by.values()], how = store.hsort || 'new';
    return how === 'most' ? out.sort((a, b) => b.sec - a.sec) : how === 'name' ? out.sort((a, b) => a.name.localeCompare(b.name)) : out.sort((a, b) => b.last - a.last);
  };
  const favs = () => { const f = [...gfavList()], how = store.fsort || 'new';
    return how === 'name' ? f.sort((a, b) => a.n.localeCompare(b.n)) : how === 'old' ? f.sort((a, b) => a.t - b.t) : f.sort((a, b) => b.t - a.t); };
  const items = () => which() === 'fav' ? favs().map(f => ({ fav:f, p:f.p, name:f.n, m:f.m })) : history();
  const isNow = x => S.mode === 'groove' && soundKey(x.p) === soundKey(presetString('groove'));

  const load = x => { track('desk', { what:'glib', tab:'load', from:which() }); H.load(x.p, x.m); sig = ''; draw(); };
  const tile = x => {
    const b = el('button', 'ntile'); b.type = 'button';
    const a = el('span', 'nart'); a.append(cover(fields(x.p)));
    b.append(a, el('span', 'ntn', x.name), el('span', 'nti', line(fields(x.p))));
    b.append(el('span', 'nti', x.fav ? 'Saved ' + when(x.fav.t) : `${x.n}× · ${mins(x.sec)} · ${when(x.last)}`));
    b.setAttribute('aria-current', isNow(x));
    b.addEventListener('click', () => { if(isNow(x)){ page = x; draw(true); return; } load(x); });
    return b;
  };

  function draw(force){
    const w = which(), its = items();
    bh.textContent = 'History · ' + (w === 'hist' ? its.length : history().length); bf.textContent = 'Favorites · ' + gfavList().length;
    bh.setAttribute('aria-pressed', w === 'hist'); bf.setAttribute('aria-pressed', w === 'fav');
    const sk = w === 'fav' ? 'fsort' : 'hsort', cur = store[sk] || 'new';
    if(ssel.dataset.w !== w){ ssel.dataset.w = w; ssel.replaceChildren(...SORTS[w].map(([v, n]) => { const o = el('option', null, n); o.value = v; return o; })); }
    if(ssel.value !== cur) ssel.value = cur; sort.hidden = its.length < 2;
    const f = gfavNow();
    heart.setAttribute('aria-pressed', !!f); heart.setAttribute('aria-label', f ? `“${f.n}” is in Favorites. Tap to remove it` : 'Keep the setup on screen in Favorites');
    list.hidden = !!page; pg.hidden = !page;
    if(page){ drawPage(); return; }
    const now = w + cur + S.acc + presetString('groove') + its.map(x => x.p + x.name + (x.fav ? x.fav.t : x.n)).join('|');
    if(!force && now === sig) return; sig = now;
    grid.replaceChildren(...its.map(tile));
    hint.textContent = w === 'fav' ? (its.length ? 'Tap a cover to load it. Tap the one on screen for its page.' : 'No favorites yet. The heart keeps the setup on screen, with its levels and A.')
      : its.length ? 'Every setup you’ve played for 20 s or more on this phone. Tap one to load it; tap the one on screen for its page.'
      : 'Setups you play for 20 s or more show up here.';
  }
  function drawPage(){
    const x = page, g = fields(x.p), f = x.fav || gfavFind(x.p);
    back.textContent = which() === 'fav' ? '‹ Favorites' : '‹ History';
    art.replaceChildren(cover(g));
    title.hidden = !!f; title.textContent = x.name; nl.hidden = !f;
    if(f && document.activeElement !== name) name.value = f.n;
    saved.textContent = f ? 'Saved ' + whenLong(f.t) : x.last ? `Last played ${whenLong(x.last)}` : '';
    const row = (k, v) => { const d = el('div'); d.append(el('dt', null, k), el('dd', null, v)); return d; };
    const h = history().find(y => soundKey(y.p) === soundKey(x.p));
    rows.replaceChildren(row('Setup', g.long ? `${g.bpm} bpm · ${g.long}` : g.home), row('Beat', beatName(g)), row('Key', keyLabel(g.key)),
      ...(g.len !== '0' ? [row('Session', lenLabel(g.len))] : []), row('Levels', levels(x.m || (f && f.m))),
      ...(h ? [row('Played', `${h.n} time${h.n > 1 ? 's' : ''}, ${mins(h.sec)} in all, first ${when(h.first)}`)] : []));
    keepb.textContent = f ? 'Remove' : 'Keep ♥';
  }

  // ---- the heart and keeping ----
  function forget(f){
    const gone = gfavRemove(f.t); if(!gone) return;
    track('desk', { what:'glib', tab:'remove' }); sig = '';
    if(page && page.fav === f) page = null;
    toast(`Removed “${f.n}” from Favorites`, { action:'Keep it', ms:6000, onAction: () => { gfavRestore(gone); sig = ''; draw(true); } });
    draw(true);
  }
  function add(p, m, nm){
    const made = gfavAdd(nm, p, m); if(!made){ toast('Favorites is full (60). Remove one to keep another.'); return null; }
    track('desk', { what:'glib', tab:'save' }); sig = ''; toast(`Saved to Favorites · ${when(made.t)}`); return made;
  }
  heart.addEventListener('click', () => { const f = gfavNow(); if(f){ forget(f); return; }
    const p = presetString('groove'), made = add(p, mixNow(), fields(p) ? fields(p).home : 'Groove');
    if(made){ store.tab = 'fav'; keep(); page = { fav:made, p:made.p, name:made.n, m:made.m }; draw(true); setTimeout(() => { name.focus(); name.select(); }, 60); } });
  keepb.addEventListener('click', () => { const x = page, f = x.fav || gfavFind(x.p); if(f){ forget(f); return; }
    const made = add(x.p, x.m || mixNow(), x.name); if(made){ page = { ...x, fav:made, name:made.n, m:made.m }; draw(true); } });
  name.addEventListener('change', () => { const f = page && (page.fav || gfavFind(page.p)); if(!f) return;
    if(gfavRename(f.t, name.value)){ page.name = f.n; track('desk', { what:'glib', tab:'name' }); } name.value = f.n; sig = ''; });
  name.addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); name.blur(); } else if(e.key === 'Escape'){ e.stopPropagation(); const f = page && gfavFind(page.p); name.value = f ? f.n : ''; name.blur(); } e.stopPropagation(); });
  play.addEventListener('click', () => { if(!page) return; if(!isNow(page)) H.load(page.p, page.m); if(!H.playing()) $('go').click(); });
  share.addEventListener('click', async () => { if(!page) return;
    const url = location.origin + location.pathname + '?p=' + page.p + '&d=' + (page.m || (page.fav && page.fav.m) || 'mix');
    track('desk', { what:'glib', tab:'share' });
    try{ if(navigator.share){ await navigator.share({ title:`BackTrack · ${page.name}`, url }); return; } }catch(e){ if(e && e.name === 'AbortError') return; }
    try{ await navigator.clipboard.writeText(url); toast('Link copied'); }catch(e){ toast('Couldn’t copy the link here'); } });

  bh.addEventListener('click', () => { store.tab = 'hist'; keep(); page = null; draw(true); });
  bf.addEventListener('click', () => { store.tab = 'fav'; keep(); page = null; draw(true); });
  ssel.addEventListener('change', () => { store[which() === 'fav' ? 'fsort' : 'hsort'] = ssel.value; keep(); draw(true); });

  // read the sessions whenever the panel is opened; follow the setup on screen while it shows
  const refresh = async () => { try{ sessions = await H.sessions(0); }catch(e){ sessions = []; } sig = ''; draw(true); };
  new MutationObserver(() => { if(!box.hidden && !box.classList.contains('behind')){ page = null; refresh(); } }).observe(box, { attributes:true, attributeFilter:['class', 'hidden'] });
  setInterval(() => { if(!box.hidden && !box.classList.contains('behind') && !document.hidden) draw(); }, 1000);
}
