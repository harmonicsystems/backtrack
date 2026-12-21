// The Desk's Chords tab (2026-12-20, David chose "Key pads" of four mockups, and asked for "What comes next" as a toggle on
// it: https://claude.ai/artifact/6qHDWB5EUtobkio3gY7hsG). Since Dec 15 he opened Setup ▸ Drone 121 times, mostly for chords,
// and made 130 chord edits, nearly all while playing: this builds the progression without leaving the Desk.
//
//   · the steps in order (tap one to choose it; the dashed + adds at the end), the one sounding underlined;
//   · Bars each (mirrors Setup's Every);
//   · pads: the key's seven, then four borrowed from the minor key (i, iv, ♭VI, ♭VII: his own progressions use them),
//     and All 12 (opens Setup ▸ Chords for any root). Pads play Triads, Sevenths (each degree's own: Imaj7, ii7, V7, viiø7)
//     or Sus;
//   · Guide: the pads regroup as Home · Away · Pull · Colour, and after the chosen step's chord the usual next one is
//     filled, a second choice dashed, with one line of why;
//   · Progressions › (2026-12-21, v141, David: "the chips for my progressions are way too small, we'll need to figure out
//     a better way to browse"): a list that opens in place of the pads, Yours · Built in, one full-width row per
//     progression with its chords and numerals, the one playing marked; a tap loads it (Moves) and closes the list.
//     Then Hold (repeat the chosen chord) and Remove.
// Like the rest of the Desk it writes nothing itself: edits go through ui.js chordEdit (Setup ▸ Chords' own hook), the
// Every and Yours through Setup's menus.
import { $, openSheet, openSub, chordEdit } from './ui.js';
import { S, PMAX, PROGS, chordSteps, seedChords, progCode, progOf, progEvery, degName, chordSuffix, numeral, minorThird, keptList } from './state.js';

// [offset, triad, seventh]
const KEYPADS = [[0,'','j'],[2,'m','n'],[4,'m','n'],[5,'','j'],[7,'','d'],[9,'m','n'],[11,'o','h']];
const BORROWED = [[0,'m','n'],[5,'m','n'],[8,'','j'],[10,'','d']];
// Guide's columns, by what each chord does in a major key (borrowed ones are colour)
const GROUPS = [['Home', 'rest', [[0,'','j'],[9,'m','n'],[4,'m','n']]], ['Away', 'move off', [[5,'','j'],[2,'m','n']]],
  ['Pull', 'lean home', [[7,'','d'],[11,'o','h']]], ['Colour', 'borrowed', [[10,'','d'],[8,'','j'],[5,'m','n'],[0,'m','n']]]];
// After a chord (its root, and m when its third is minor): the usual next, a second choice, and why
const NEXT = {
  '0':  [[7,''], [9,'m'], 'From home most songs step away, to IV or V; vi is the soft way out.'],
  '2m': [[7,''], [11,'o'], 'ii sets up V: ii–V–I is the strongest pull home in jazz and pop.'],
  '4m': [[9,'m'], [5,''], 'iii falls a fifth to vi, or slides up to IV.'],
  '5':  [[7,''], [0,''], 'IV climbs to V for tension, or goes straight home: the “amen”.'],
  '7':  [[0,''], [9,'m'], 'V leans home to I. vi instead is the surprise: the deceptive cadence.'],
  '9m': [[5,''], [2,'m'], 'vi moves to IV, as in I–V–vi–IV, or down a fifth to ii.'],
  '11m':[[0,''], [7,''], 'vii° is V without its root: it rises a half step to I.'],
  '0m': [[8,''], [5,'m'], 'From the minor home, ♭VI and ♭VII are the wide, epic steps; iv is the darker way out.'],
  '5m': [[0,''], [7,''], 'iv to I is the borrowed minor “amen”: warm and wistful.'],
  '8':  [[10,''], [5,'m'], '♭VI climbs to ♭VII, and ♭VII to I.'],
  '10': [[0,''], [8,''], '♭VII to I is the rock way home, without V.'],
};
const kind = (o, q) => o + (minorThird(q) ? 'm' : '');
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
const fire = (src, ev) => src.dispatchEvent(new Event(ev, { bubbles:true }));

export function chordsPanel({ store, keepStore, track }){
  const box = el('div', 'dpanel cpad'); box.dataset.pane = 'chords';
  let sel = -1;   // the chosen step; −1 (or past the end) = adding
  // What the lane shows: your own chords, or the built-in progression's (the first pad turns it into your own)
  const shown = () => { const c = progCode(S); if(c === 'x') return chordSteps(S);
    if(c === 'off' || c === 'ld' || progOf(c)[2].length > PMAX) return [];
    return chordSteps({ ...S, pcust: seedChords(c) }); };
  const commit = st => {
    if(progCode(S) !== 'x'){ const p = $('prog'); p.value = 'x'; fire(p, 'change'); }   // Moves ▸ Custom first, as Setup would
    chordEdit(st);
  };

  // head: how many chords, bars each
  const head = el('div', 'cphead'), count = el('span', 'cplab'), every = el('div', 'cpevery');
  every.setAttribute('role', 'group'); every.setAttribute('aria-label', 'Bars each chord lasts');
  every.append(el('span', 'cplab', 'bars each'));
  for(const n of ['1', '2', '4', '8']){ const b = el('button', 'cpchip', n); b.type = 'button'; b.dataset.n = n; b.setAttribute('aria-label', n === '1' ? '1 bar each' : `${n} bars each`);
    b.addEventListener('click', () => { const s = $('pbars'); if(s.value !== n){ s.value = n; fire(s, 'change'); } }); every.append(b); }
  head.append(count, every);

  const lane = el('div', 'cplane'); lane.setAttribute('role', 'group'); lane.setAttribute('aria-label', 'Your chords, in order');
  lane.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if(!b) return; const i = +b.dataset.i;
    sel = i === sel ? -1 : i; draw(true); });

  // the pads' row of switches
  const bar = el('div', 'cpbar'), quals = el('div', 'cpquals');
  quals.setAttribute('role', 'group'); quals.setAttribute('aria-label', 'Pads play');
  for(const [q, n] of [['t', 'Triads'], ['7', 'Sevenths'], ['s', 'Sus']]){ const b = el('button', 'cpchip', n); b.type = 'button'; b.dataset.q = q;
    b.addEventListener('click', () => { store.cq = q; keepStore(); draw(true); }); quals.append(b); }
  const guide = el('button', 'cpchip cpguide', 'Guide'); guide.type = 'button';
  guide.setAttribute('aria-label', 'Guide: group the pads by what they do and show the usual next chord');
  guide.addEventListener('click', () => { store.cguide = !store.cguide; keepStore(); track('desk', { what:'cguide', tab: store.cguide ? 'on' : 'off' }); draw(true); });
  bar.append(quals, guide);

  const pads = el('div', 'cppads'), why = el('p', 'cpwhy');
  pads.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.all != null){ track('desk', { what:'chords', tab:'all12' }); openSheet('setup'); openSub('chords'); return; }
    const st = shown(), c = [+b.dataset.o, b.dataset.q];
    if(sel >= 0 && sel < st.length){ st[sel] = c; sel = sel + 1 < st.length ? sel + 1 : -1; }
    else { if(st.length >= PMAX) return; st.push(c); }
    commit(st); draw(true);
  });

  const foot = el('div', 'cpfoot'), open = el('button', 'cpopen'), hold = el('button', 'cpchip', 'Hold'), del = el('button', 'cpchip', 'Remove');
  open.type = hold.type = del.type = 'button';
  const openT = el('b', null, 'Progressions'), openS = el('small'); open.append(openT, openS, el('span', 'cpchev', '›'));
  hold.setAttribute('aria-label', 'Hold: repeat the chosen chord'); del.setAttribute('aria-label', 'Remove the chosen chord');
  hold.addEventListener('click', () => { const st = shown(); if(!st.length || st.length >= PMAX) return;
    const i = sel >= 0 && sel < st.length ? sel : st.length - 1; st.splice(i + 1, 0, st[i].slice()); commit(st); draw(true); });
  del.addEventListener('click', () => { const st = shown(); if(st.length < 2) return;
    st.splice(sel >= 0 && sel < st.length ? sel : st.length - 1, 1); sel = -1; commit(st); draw(true); });
  const acts = el('div', 'cpacts'); acts.append(hold, del);
  foot.append(open, acts);

  // The progressions' list, in place of the pads while it's open
  let browsing = false;
  const list = el('div', 'cplist'), ltabs = el('div', 'cpltabs'), lrows = el('div', 'cprows'), done = el('button', 'cpchip', 'Done');
  list.hidden = true; done.type = 'button'; lrows.setAttribute('role', 'list');
  const tabYours = el('button', 'cpchip'), tabBuilt = el('button', 'cpchip', 'Built in');
  tabYours.type = tabBuilt.type = 'button'; tabYours.dataset.t = 'yours'; tabBuilt.dataset.t = 'built';
  ltabs.setAttribute('role', 'group'); ltabs.setAttribute('aria-label', 'Which progressions');
  ltabs.append(tabYours, tabBuilt);
  const lhead = el('div', 'cplhead'); lhead.append(ltabs, done); list.append(lhead, lrows);
  const setBrowse = on => { browsing = on; track('desk', { what:'cbrowse', tab: on ? 'open' : 'close' }); draw(true);
    if(on) lrows.querySelector('[aria-current="true"]')?.scrollIntoView({ block:'nearest' }); else open.focus(); };
  open.addEventListener('click', () => setBrowse(true));
  done.addEventListener('click', () => setBrowse(false));
  ltabs.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if(!b) return;
    store.cbt = b.dataset.t; keepStore(); track('desk', { what:'cbrowse', tab: b.dataset.t }); draw(true); lrows.scrollTop = 0; });
  lrows.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if(!b) return;
    const p = $('prog'); track('desk', { what:'cload', tab: b.dataset.v.startsWith('~') ? 'yours' : b.dataset.v });
    if(p.value !== b.dataset.v){ p.value = b.dataset.v; fire(p, 'change'); }
    sel = -1; browsing = false; draw(true); open.focus(); });
  box.addEventListener('keydown', e => { if(browsing && e.key === 'Escape'){ e.stopPropagation(); setBrowse(false); } });

  box.append(head, lane, bar, pads, why, list, foot);

  let now = -1, sig = '';
  const padBtn = ([o, t, s], hot) => {
    const q = store.cq === '7' ? s : store.cq === 's' && t !== 'o' ? 's' : t, b = el('button', 'cpad1' + (hot ? ' ' + hot : ''));
    b.type = 'button'; b.dataset.o = o; b.dataset.q = q;
    b.append(el('b', null, degName(o) + chordSuffix(q)), el('i', null, numeral(o, q)));
    if(hot) b.append(el('small', null, hot === 'often' ? 'often next' : 'or'));
    return b;
  };
  // the built-in progressions that are chords (not Off, the ladder or Custom)
  const BUILT = PROGS.filter(([c]) => !['off', 'ld', 'x'].includes(c));
  const MAXSHOW = 6;
  const row = (val, name, steps, bars, on) => {
    const b = el('button', 'cprow'); b.type = 'button'; b.dataset.v = val; b.setAttribute('role', 'listitem');
    if(on) b.setAttribute('aria-current', 'true');
    const few = steps.slice(0, MAXSHOW), more = steps.length - few.length;
    const names = few.map(([o, q]) => degName(o) + chordSuffix(q)).join('  ') + (more ? '  …' : '');
    const nums = few.map(([o, q]) => numeral(o, q)).join(' ') + (more ? ' …' : '');
    const top = el('div', 'cprowt'); top.append(el('b', null, name), el('small', null, (on ? 'playing · ' : '') + `${steps.length} chord${steps.length === 1 ? '' : 's'} · ${bars} bar${bars === '1' ? '' : 's'} each`));
    b.append(top, el('span', 'cprowc', names), el('i', null, nums));
    b.setAttribute('aria-label', `${name}: ${names}${on ? ', playing' : ''}`);
    return b;
  };
  const drawList = kept => {
    const t = store.cbt === 'built' || !kept.length ? 'built' : 'yours';
    tabYours.textContent = `Yours · ${kept.length}`; tabYours.disabled = !kept.length;
    tabYours.setAttribute('aria-pressed', t === 'yours'); tabBuilt.setAttribute('aria-pressed', t === 'built');
    lrows.replaceChildren(...(t === 'yours'
      ? kept.map(k => row('~' + k.n, k.n, chordSteps({ ...S, pcust: k.c }), k.b, S.prog === 'x' && S.pname === k.n))
      : BUILT.map(([c, l]) => row(c, l, chordSteps({ ...S, pcust: seedChords(c) }), String(progEvery({ ...S, prog: c })), S.prog === c))));
  };
  function draw(force){
    const st = shown(), n = st.length;
    if(sel >= n) sel = -1;
    const prev = sel >= 0 ? st[sel - 1] : st[n - 1], nx = prev ? NEXT[kind(prev[0], prev[1])] : null;
    const keptAll = keptList(), kept = keptAll.map(k => k.n);
    const k = [S.key, S.acc, S.prog, S.pname, S.pcust, S.pbars, sel, now, store.cq, store.cguide, store.cbt, browsing, JSON.stringify(keptAll)].join('|');
    if(!force && k === sig) return; sig = k;
    count.textContent = n ? `${n} chord${n === 1 ? '' : 's'}` : 'no chords yet';
    for(const b of every.querySelectorAll('[data-n]')) b.setAttribute('aria-pressed', b.dataset.n === String(progEvery({ ...S, prog:'x' })));
    lane.replaceChildren(...st.map(([o, q], i) => { const b = el('button', 'cpstep' + (i === now ? ' now' : ''));
      b.type = 'button'; b.dataset.i = i; b.setAttribute('aria-pressed', i === sel); b.setAttribute('aria-label', `${i + 1}: ${degName(o)}${chordSuffix(q)}`);
      b.append(el('b', null, degName(o) + chordSuffix(q)), el('i', null, numeral(o, q))); return b; }));
    if(n < PMAX){ const a = el('button', 'cpstep add'); a.type = 'button'; a.dataset.i = n; a.setAttribute('aria-pressed', sel < 0);
      a.setAttribute('aria-label', 'Add a chord at the end'); a.append(el('b', null, '+'), el('i', null, 'add')); lane.append(a); }
    if(!n){ const p = el('p', 'cpempty', progCode(S) === 'ld' ? 'The ladder is playing. A pad starts chords of your own.' : 'Tap a pad to start a progression.'); lane.append(p); }
    for(const b of quals.children) b.setAttribute('aria-pressed', b.dataset.q === (store.cq || 't'));
    guide.setAttribute('aria-pressed', !!store.cguide);
    const hot = p => !store.cguide || !nx ? '' : kind(p[0], p[1]) === kind(...nx[0]) ? 'often' : kind(p[0], p[1]) === kind(...nx[1]) ? 'also' : '';
    const all = () => { const b = el('button', 'cpad1 all'); b.type = 'button'; b.dataset.all = ''; b.append(el('b', null, 'All 12'), el('i', null, 'roots ›'));
      b.setAttribute('aria-label', 'All 12 roots: open Setup ▸ Chords'); return b; };
    pads.classList.toggle('byuse', !!store.cguide);
    if(store.cguide) pads.replaceChildren(...GROUPS.map(([t, sub, ps]) => { const col = el('div', 'cpcol');
      const h = el('div', 'cpcolh'); h.append(el('b', null, t), el('small', null, sub)); col.append(h, ...ps.map(p => padBtn(p, hot(p)))); return col; }));
    else { const lab = el('span', 'cplab cpwide', 'borrowed from the minor key');
      pads.replaceChildren(...KEYPADS.map(p => padBtn(p, '')), all(), lab, ...BORROWED.map(p => padBtn(p, ''))); }
    why.hidden = !store.cguide;
    why.textContent = !store.cguide ? '' : !prev ? 'Start anywhere; most songs start at home.' : nx ? `After ${degName(prev[0]) + chordSuffix(prev[1])}: ${nx[2]}` : `After ${degName(prev[0]) + chordSuffix(prev[1])}: no usual next move here, so let your ear choose.`;
    bar.hidden = pads.hidden = browsing; if(browsing) why.hidden = true;
    list.hidden = !browsing; acts.hidden = browsing; open.hidden = browsing;
    openS.textContent = (S.prog === 'x' && S.pname ? S.pname : progCode(S) === 'x' ? 'unnamed' : PROGS.find(p => p[0] === S.prog)?.[1] || '')
      + (kept.length ? ` · ${kept.length} yours` : '');
    if(browsing) drawList(keptAll);
    hold.disabled = !n || n >= PMAX; del.disabled = n < 2;
  }
  // the step sounding (desk.js, per frame while playing; −1 stopped)
  const frame = w => { const n = shown().length, i = w && n && progCode(S) !== 'off' ? (w.bar < 0 ? 0 : Math.floor(w.bar / progEvery(S)) % n) : -1;
    if(i !== now){ now = i; draw(); } };
  return { node:box, sync:() => draw(), frame };
}
