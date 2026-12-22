// The status bar on top of the Desk and Focus (2026-12-21, David: "If the transport bar is the dock, then the effects
// should be like a status bar", "always on, like a marquee, with options for icons only, verbose, simplified"). It says
// what every layer lives inside: the room, the echo, the tape and the tuning. A tap on one opens its settings under it,
// and there the bar's own look: Icons · Simple · Full. Full names every layer's amount: one line that glides past when it
// is wider than the screen, or two still columns when the phone's Reduce Motion is on (read live, since David switches it).
// It holds still under a finger, while its settings are open and for the keyboard. How much of each a layer gets is set on
// the layer's widget (desk.js fxRow). Every control mirrors a Setup control, so nothing here writes S.
import { S } from './state.js';
import { ROOMS, DELAYS } from './fx.js';
import { $, amountsLine, tapeWords, turned } from './ui.js';
import { lift, corners } from './depth.js';

const ICON = {
  room:'<path d="M3 17V7l7-4 7 4v10z"/><path d="M8 17v-5h4v5"/>',
  echo:'<path d="M4 5v10"/><path d="M8.5 6.5v7M12.5 8v4M16 9.3v1.4"/>',
  tape:'<rect x="2" y="4.5" width="16" height="11" rx="2"/><circle cx="7" cy="9.5" r="1.8"/><circle cx="13" cy="9.5" r="1.8"/><path d="M6.5 15.5l1-2h5l1 2"/>',
  tune:'<path d="M7 2.5v7a3 3 0 0 0 6 0v-7M10 12.5v5"/>',
};
const PXS = 26;   // how fast Full glides, px a second
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SHOWS = [['icons', 'Icons'], ['simple', 'Simple'], ['full', 'Full']];
const cap = s => s[0].toUpperCase() + s.slice(1);

export function statusBar({ el, mirrorChips, fire, store, keepStore, track, openFx }){
  const bar = el('section', 'fxbar'), view = el('div', 'fxbv'), run = el('div', 'fxbt'), line = el('div', 'fxbl'), twin = el('div', 'fxbl'), pop = el('div', 'fxbpop lift'); bar.id = 'fxbar'; bar.setAttribute('aria-label', 'What every layer shares');
  pop.id = 'fxbpop'; pop.hidden = true; pop.setAttribute('role', 'group'); twin.setAttribute('aria-hidden', 'true'); run.append(line, twin); view.append(run);
  const word = (list, v) => (list.find(x => x[0] === v) || [, ''])[1];
  const ITEMS = [
    { id:'room', name:'Reverb', on: () => S.fxr !== '0', word: () => word(ROOMS, S.fxr), full: () => amountsLine('r') || 'no layer sends to it' },
    { id:'echo', name:'Echo', on: () => S.fxd !== '0', word: () => word(DELAYS, S.fxd), full: () => amountsLine('e') || 'no layer sends to it' },
    { id:'tape', name:'Tape', on: () => S.fxt !== '0', word: () => 'Tape', full: () => tapeWords() },
    { id:'tune', name:'Tuning', on: () => true, word: () => 'A ' + S.a4, full: () => S.a4 === S.a4mine ? 'matched to a note' : '' },
  ];
  // the settings under each: the same chips as Setup's
  const chips = (label, m) => { const d = el('div', 'dfxsec'); d.append(el('span', 'dk', label), m.node); return d; };
  const room = mirrorChips('fxr', 'Reverb: the room'), echo = mirrorChips('fxd', 'Echo: its time'), tape = mirrorChips('fxt', 'Tape on');
  const tune = (() => { const row = el('div', 'dchips'), src = $('ga4'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Tuning'); let sig = '';
    const sync = () => { const now = [...src.options].map(o => o.value + o.textContent).join();
      if(now !== sig){ sig = now; row.replaceChildren(...[...src.options].map(o => { const b = el('button', 'dchip', o.textContent.trim()); b.type = 'button'; b.dataset.v = o.value;
        b.addEventListener('click', () => { if(src.value !== b.dataset.v){ src.value = b.dataset.v; fire(src, 'change'); } }); return b; })); }
      for(const b of row.children) b.setAttribute('aria-pressed', b.dataset.v === src.value); };
    sync(); return { node:row, sync }; })();
  const dials = el('button', 'linkbtn', 'Tape dials ›'); dials.type = 'button'; dials.addEventListener('click', () => { open(null); openFx(); });
  const body = { room:chips('Reverb: the room every layer shares', room), echo:chips('Echo: how far apart it repeats', echo), tape:chips('Tape on', tape), tune:chips('Tuning: the A everything is tuned to', tune) };
  body.tape.append(dials);
  const read = el('p', 'dread'), foot = el('div', 'fxbfoot'), shows = el('div', 'dchips'); shows.setAttribute('role', 'group'); shows.setAttribute('aria-label', 'This bar shows');
  for(const [k, n] of SHOWS){ const b = el('button', 'dchip', n); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => { store.fxbar = k; keepStore(); track('desk', { what:'fxbar', tab:k }); sync(); }); shows.append(b); }
  foot.append(el('span', 'dk', 'This bar'), shows); pop.append(...Object.values(body), read, foot);

  let at = null;
  const btns = ITEMS.map(it => { const b = el('button', 'fxbi lift'); b.type = 'button'; b.id = 'fxb-' + it.id; b.setAttribute('aria-controls', pop.id);
    b.addEventListener('click', () => open(at === it.id ? null : it.id)); line.append(b); return b; });
  // the second copy, which follows the first round so the line has no end
  const twins = ITEMS.map(it => { const b = el('button', 'fxbi lift'); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => open(at === it.id ? null : it.id)); twin.append(b); return b; });
  function open(id){ if(id && id !== at) track('desk', { what:'fxbar', tab:id }); at = id; pop.hidden = !id; lift(bar, !!id); if(!id && !view.contains(document.activeElement)) keys = false; sync(); }
  document.addEventListener('pointerdown', e => { if(at && !bar.contains(e.target)) open(null); }, true);
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && at){ e.stopPropagation(); const b = $('fxb-' + at); open(null); b.focus(); } }, true);
  bar.append(view, pop);

  // ---- Full's glide: a transform the browser runs by itself, no frame loop here ----
  let glide = null, wide = 0, held = false, keys = false;
  const still = fits => { if(glide){ glide.cancel(); glide = null; } wide = 0; if(fits) bar.dataset.line = 'fits'; else delete bar.dataset.line; };
  function motion(){
    if(bar.dataset.show !== 'full' || !view.clientWidth) return still();
    if(!bar.dataset.line) bar.dataset.line = 'fits';           // laid out as one line, to measure it
    const w = line.offsetWidth; if(w <= view.clientWidth) return still(true);
    if(calm.matches || keys) return still();
    bar.dataset.line = 'glides';
    if(w !== wide){                                            // new words: go on from the same place in the line
      const from = glide ? (glide.currentTime || 0) % (wide / PXS * 1000) / 1000 * PXS : 0;
      if(glide) glide.cancel();
      glide = run.animate([{ transform:'translateX(0)' }, { transform:`translateX(${-w}px)` }], { duration:w / PXS * 1000, iterations:Infinity });
      glide.currentTime = Math.min(from, w - 1) / PXS * 1000; wide = w;
    }
    // (under the full-screen view nobody sees it: rest until the next look, once a second)
    if(held || at || $('beats').offsetWidth) glide.pause(); else if(glide.playState === 'paused') glide.play();
  }
  calm.addEventListener('change', () => sync()); new ResizeObserver(motion).observe(view); if(document.fonts) document.fonts.addEventListener('loadingdone', motion);
  const hold = on => { held = on; motion(); };
  view.addEventListener('pointerdown', () => hold(true)); for(const e of ['pointerup', 'pointercancel']) window.addEventListener(e, () => { if(held) hold(false); });
  view.addEventListener('pointerenter', e => { if(e.pointerType === 'mouse') hold(true); }); view.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse') hold(false); });
  view.addEventListener('focusin', e => { if(e.target.matches(':focus-visible')){ keys = true; motion(); } }); view.addEventListener('focusout', () => { if(keys && !at){ keys = false; motion(); } });   // (never while the settings are open: they would move under the finger)

  // the button and its settings as one drawer: joined where the button sits right over them. (In Full's two columns the
  // top row isn't, and there the shared shade alone says it. Gliding, the copy on screen is the one that was tapped.)
  function tie(){
    const side = turned(), box = e => { const r = e.getBoundingClientRect(); return side ? [r.top, r.bottom, -r.left] : [r.left, r.right, r.bottom]; };
    const [l, r, foot] = box(view), i = ITEMS.findIndex(x => x.id === at), seen = b => { const q = box(b); return Math.min(q[1], r) - Math.max(q[0], l); };
    const b = i < 0 ? null : bar.dataset.line === 'glides' && seen(twins[i]) > seen(btns[i]) ? twins[i] : btns[i], w = b ? seen(b) : 0, on = w > 0 && Math.abs(box(b)[2] - foot) < 3;
    for(const x of [...btns, ...twins]){ x.classList.toggle('src', i >= 0 && (x === btns[i] || x === twins[i])); x.classList.toggle('tied', on && x === b); }
    pop.classList.toggle('tied', on); const x = b ? Math.max(box(b)[0], l) - l : 0;
    if(on){ pop.style.setProperty('--sx', x + 'px'); pop.style.setProperty('--sw', w + 'px'); }
    corners(pop, on ? x : null, w);
  }
  function sync(){
    const pick = SHOWS.some(s => s[0] === store.fxbar) ? store.fxbar : 'full';
    // Full with nothing on has nothing more to say than Simple, and turned on its side a phone has room for one line only
    const show = pick === 'full' && (!ITEMS.some(it => it.id !== 'tune' && it.on()) || calm.matches && document.documentElement.dataset.turn) ? 'simple' : pick, slim = view.clientWidth < 330; bar.dataset.show = show;
    ITEMS.forEach((it, i) => { const b = btns[i], on = it.on(), w = !on ? it.name : show === 'simple' && slim ? it.word().replace('Dotted 8th', 'Dotted') : it.word(), d = on ? it.full() : 'off';
      const html = `<svg viewBox="0 0 20 20" aria-hidden="true">${ICON[it.id]}${on ? '' : '<path d="M2.5 17.5l15-15"/>'}</svg>` + (show === 'icons' ? (it.id === 'tune' ? `<span>${S.a4}</span>` : '') : `<span>${show === 'full' && on && it.id !== 'tape' && it.id !== 'tune' ? `${w} ${it.name.toLowerCase()}` : w}${show === 'full' && on ? `<small>${d}</small>` : ''}</span>`);
      for(const x of [b, twins[i]]){ if(x.dataset.html !== html){ x.dataset.html = html; x.innerHTML = html; } x.classList.toggle('off', !on); }
      b.setAttribute('aria-expanded', at === it.id); b.setAttribute('aria-label', `${it.name}: ${on ? w + (d ? ', ' + d : '') : 'off'}`); });
    motion(); tie();
    if(!at) return;
    for(const k in body) body[k].hidden = k !== at;
    const it = ITEMS.find(x => x.id === at); pop.setAttribute('aria-label', it.name);
    const t = at === 'tune' ? 'The bass, drone and arpeggio follow it. Drums and noise have no pitch to move.' : it.on() ? cap(it.full()) + (at === 'tape' ? '.' : '. Each layer’s amount is on its widget.') : '';
    if(read.textContent !== t) read.textContent = t; read.hidden = !t;
    room.sync(); echo.sync(); tape.sync(); tune.sync(); for(const b of shows.children) b.setAttribute('aria-pressed', b.dataset.k === pick);
  }
  sync();
  return { node:bar, sync };
}
