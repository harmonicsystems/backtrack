// Layers (?layers, 2026-12-05, David: "a different type of layout for the home page where we can easily tweak various
// audio settings as a sort of layered stack"; he picked mockup A3: a row per layer with its level as a slider on the
// row, the finer controls inside as dials). Groove only.
//
// Every control here is a mirror of a Setup control: a change sets the Setup control's value (or clicks its chip) and
// fires the same event, so the app's own handlers do the work (update(), restarts, conform(), the usage log), and
// the rows read the Setup controls back to show what's set. Nothing here writes S, so the two can't disagree.
import { $, fill, openSheet, openSub } from './ui.js';

const KEY = 'backtrack-layers';
const ARC0 = -2.36, ARC1 = 2.36;   // a dial's travel: about 270°, from lower left round to lower right

// One layer: its level (a Setup range's id, or none), its controls, and where Setup has the rest.
// Controls: ['sel', id, label] a menu · ['chips', id, label] a chip group · ['dials', [[id, label], …]] a strip of dials
// · ['more', [[label, sub], …]] buttons that open Setup at a panel. `when` hides a control (a function of nothing).
const machine = () => !!document.querySelector('#soundsw [data-sound="machine"][aria-pressed="true"]');
const LAYERS = [
  { id:'click', name:'Click', color:'var(--text-muted)', level:'cvol',
    sum: () => opt('cpat'),
    body: [['sel', 'cpat', 'Pattern'], ['more', [['Count-in, meter, custom', 'click']]]] },
  { id:'beat', name:'Beat', color:'var(--rec)', level:'dvol',
    sum: () => machine() ? `${opt('mbeat')} · ${opt('mkit')}` : pressed('soundsw'),
    body: [['chips', 'soundsw', 'Sound'], ['sel', 'mbeat', 'Beat', machine], ['sel', 'mkit', 'Machine', machine], ['more', [['Tempo, loops, drop-out', 'groove']]]] },
  { id:'drone', name:'Drone', color:'var(--primary)', level:'wvol',
    sum: () => $('wash').value === 'off' ? 'Off' : [opt('wash'), $('prog').value === 'off' ? '' : opt('prog'), opt('key')].filter(Boolean).join(' · '),
    body: [['sel', 'wash', 'Drone'], ['sel', 'prog', 'Moves'], ['sel', 'ga4', 'Tuning'], ['sel', 'apat', 'Arpeggio'], ['chips', 'fxp', 'Pan, a side on each'], ['dials', [['fxpw', 'Width']]],
           ['more', [['Synth', 'synth'], ['Chords', 'chords'], ['Key, Sing', 'drone']]]] },
  { id:'fx', name:'Effects', color:'var(--accent)',
    sum: () => fxSum(),
    body: [['chips', 'fxc', 'Compression'], ['chips', 'fxr', 'Reverb'], ['chips', 'fxd', 'Echo'], ['chips', 'fxly', 'Levels for'], ['dials', [['fxrl', 'Reverb'], ['fxdl', 'Echo']]]] },
  { id:'tape', name:'Tape', color:'#9A6B2E',
    sum: () => pressed('fxt'),
    body: [['chips', 'fxt', 'Tape on'], ['dials', [['fxth', 'Hiss'], ['fxtw', 'Wow'], ['fxtf', 'Flutter'], ['fxts', 'Saturation'], ['fxta', 'Age']]]] },
  { id:'out', name:'Output', color:'var(--text)',
    sum: () => { const w = pressed('oeqout'); return !w || w === 'Off' ? 'EQ off' : 'EQ for ' + w.toLowerCase(); },
    body: [['chips', 'oeqout', 'Listening on (each keeps its own curve)'], ['more', [['Output EQ and spectrum', 'oeq']]]] },
];

const opt = id => { const s = $(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent.trim() : ''; };
const pressed = id => { const b = document.querySelector(`#${id} [aria-pressed="true"]`); return b ? b.textContent.trim() : ''; };
const fxSum = () => {
  const on = [['fxc', 'Comp'], ['fxr', ''], ['fxd', 'Echo']].map(([id, w]) => {
    const b = document.querySelector(`#${id} [aria-pressed="true"]`); if(!b || b.textContent.trim() === 'Off') return '';
    return w === 'Echo' ? b.textContent.trim() + ' echo' : w ? w + ' ' + b.textContent.trim().toLowerCase() : b.textContent.trim(); }).filter(Boolean);
  return on.length ? on.join(' · ') : 'Off';
};

const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
const fire = (src, ev) => src.dispatchEvent(new Event(ev, { bubbles:true }));

// A dial mirroring a Setup range: drag up/down (or sideways) to turn, arrows / Page / Home / End on the keyboard.
function makeDial(id, label, color){
  const src = $(id), min = +src.min, max = +src.max, step = +src.step || 1;
  const box = el('div', 'ldial');
  const k = el('div', 'lknob'); k.tabIndex = 0; k.dataset.for = id; k.setAttribute('role', 'slider'); k.setAttribute('aria-label', src.getAttribute('aria-label') || label);
  k.setAttribute('aria-valuemin', min); k.setAttribute('aria-valuemax', max);
  k.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="lt" fill="none"/><path class="lv" fill="none"/><line class="lp" x1="24" y1="24"/></svg>';
  const [pt, pv, pl] = k.querySelectorAll('path, line'); pv.style.stroke = color;
  const val = el('span', 'lval'), name = el('span', 'ldname', label);
  box.append(k, name, val);
  const arc = (a0, a1) => { const P = a => [24 + 18 * Math.sin(a), 24 - 18 * Math.cos(a)], s = P(a0), e = P(a1);
    return `M${s[0].toFixed(2)} ${s[1].toFixed(2)} A18 18 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${e[0].toFixed(2)} ${e[1].toFixed(2)}`; };
  pt.setAttribute('d', arc(ARC0, ARC1));
  const show = () => {
    const v = +src.value, a = ARC0 + (ARC1 - ARC0) * (v - min) / (max - min);
    pv.setAttribute('d', arc(ARC0, Math.max(a, ARC0 + .01)));
    pl.setAttribute('x2', (24 + 13 * Math.sin(a)).toFixed(2)); pl.setAttribute('y2', (24 - 13 * Math.cos(a)).toFixed(2));
    val.textContent = src.value; k.setAttribute('aria-valuenow', src.value);
  };
  const set = v => {
    v = Math.max(min, Math.min(max, Math.round(v / step) * step));
    if(String(v) === src.value) return;
    src.value = String(v); fire(src, 'input'); fire(src, 'change'); show();
  };
  let drag = null;
  k.addEventListener('pointerdown', e => { k.setPointerCapture(e.pointerId); drag = { x:e.clientX, y:e.clientY, v:+src.value }; k.classList.add('on'); e.preventDefault(); });
  k.addEventListener('pointermove', e => { if(!drag) return;   // 150 px of travel turns the dial end to end
    set(drag.v + ((drag.y - e.clientY) + (e.clientX - drag.x)) * (max - min) / 150); });
  const end = () => { drag = null; k.classList.remove('on'); };
  k.addEventListener('pointerup', end); k.addEventListener('pointercancel', end);
  k.addEventListener('keydown', e => {
    const big = (max - min) / 10, d = { ArrowUp:step, ArrowRight:step, ArrowDown:-step, ArrowLeft:-step, PageUp:big, PageDown:-big }[e.key];
    if(d != null){ e.preventDefault(); set(+src.value + d); }
    else if(e.key === 'Home' || e.key === 'End'){ e.preventDefault(); set(e.key === 'Home' ? min : max); }
  });
  show();
  return { node:box, sync:show };
}

// A menu mirroring a Setup select (its options copied whenever they change).
function makeSel(id, label){
  const src = $(id), f = el('label', 'lsel'), s = el('select');
  f.append(el('span', 'lk', label), s);
  let sig = '';
  const sync = () => {
    const now = [...src.options].map(o => o.value + '\u0001' + o.textContent + '\u0001' + (o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '')).join('\u0002');
    if(now !== sig){ sig = now; s.replaceChildren(...[...src.children].map(c => c.cloneNode(true))); }
    if(s.value !== src.value) s.value = src.value;
    s.disabled = src.disabled;
  };
  s.addEventListener('change', () => { src.value = s.value; fire(src, 'change'); });
  sync();
  return { node:f, sync };
}

// A chip row mirroring a Setup chip group: a tap clicks the Setup chip.
function makeChips(id, label){
  const src = $(id), f = el('div', 'lchipf'), row = el('div', 'lchips'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
  f.append(el('span', 'lk', label), row);
  let sig = '';
  const sync = () => {
    const bs = [...src.querySelectorAll('button')].filter(b => !b.hidden);
    const now = bs.map(b => b.textContent).join('\u0001');
    if(now !== sig){ sig = now; row.replaceChildren(...bs.map((b, i) => { const c = el('button', 'lchip', b.textContent.trim()); c.type = 'button'; c.addEventListener('click', () => { const t = [...src.querySelectorAll('button')].filter(x => !x.hidden)[i]; if(t) t.click(); }); return c; })); }
    [...row.children].forEach((c, i) => c.setAttribute('aria-pressed', bs[i] ? bs[i].getAttribute('aria-pressed') : 'false'));
  };
  sync();
  return { node:f, sync };
}

export function initLayers(){
  document.body.classList.add('layers');
  let open = null; try{ open = localStorage.getItem(KEY); }catch(e){}
  const root = el('section', 'lstack'); root.id = 'layers'; root.setAttribute('aria-label', 'Layers');
  const syncs = [];
  for(const L of LAYERS){
    const row = el('div', 'lrow'); row.dataset.layer = L.id; row.style.setProperty('--lc', L.color);
    const head = el('div', 'lhead');
    const btn = el('button', 'lname'); btn.type = 'button';
    const ttl = el('span', 'lt', L.name), sum = el('span', 'ls'); btn.append(el('i', 'ldot'), ttl, sum);
    const bodyId = 'lb-' + L.id; btn.setAttribute('aria-controls', bodyId);
    head.append(btn);
    if(L.level){
      const src = $(L.level), wrap = el('span', 'track'), r = el('input'), out = el('output', 'lout');
      Object.assign(r, { type:'range', min:src.min, max:src.max, step:src.step }); r.setAttribute('aria-label', L.name + ' level'); r.dataset.for = L.level;
      wrap.append(r); head.append(wrap, out);
      r.addEventListener('input', () => { src.value = r.value; fire(src, 'input'); out.textContent = Math.round(+r.value * 100); fill(r); });
      syncs.push(() => { if(document.activeElement !== r && r.value !== src.value) r.value = src.value; out.textContent = Math.round(+r.value * 100); fill(r); });
    } else head.append(el('span', 'lnolevel'));
    const body = el('div', 'lbody'); body.id = bodyId;
    const parts = [];
    for(const [kind, a, b, when] of L.body){
      let p = null;
      if(kind === 'sel') p = makeSel(a, b);
      else if(kind === 'chips') p = makeChips(a, b);
      else if(kind === 'dials'){ const strip = el('div', 'ldials'), ds = a.map(([id, lab]) => makeDial(id, lab, L.color)); strip.append(...ds.map(d => d.node)); p = { node:strip, sync:() => ds.forEach(d => d.sync()) }; }
      else if(kind === 'more'){ const m = el('div', 'lmore'); for(const [lab, tab] of a){ const x = el('button', 'lmorebtn', lab + ' ›'); x.type = 'button';
          x.addEventListener('click', () => { openSheet('setup'); const g = document.querySelector(`#glance [data-tab="${tab}"]`);
            if(g && !g.classList.contains('sub')) g.click(); else openSub(tab); }); m.append(x); }
        p = { node:m, sync:() => {} }; }
      else if(kind === 'note') p = { node:el('p', 'lnote', a), sync:() => {} };
      if(!p) continue;
      body.append(p.node); parts.push([p, when]);
    }
    row.append(head, body);
    root.append(row);
    const setOpen = on => { row.classList.toggle('open', on); btn.setAttribute('aria-expanded', on); body.hidden = !on; };
    btn.addEventListener('click', () => {
      const on = !row.classList.contains('open');
      root.querySelectorAll('.lrow.open').forEach(r => { if(r !== row) r.querySelector('.lname').click(); });
      setOpen(on); open = on ? L.id : null;
      try{ on ? localStorage.setItem(KEY, L.id) : localStorage.removeItem(KEY); }catch(e){}
    });
    setOpen(open === L.id);
    syncs.push(() => { sum.textContent = L.sum(); for(const [p, when] of parts){ p.sync(); p.node.hidden = !!when && !when(); } });
  }
  $('thumbs').before(root);
  // Read the Setup controls back: after anything the page does (a frame later, so the app's handlers have run), and
  // now and then for changes that arrive without an event (a link, Recents, the car's buttons).
  let raf = 0;
  const refresh = () => { raf = 0; for(const f of syncs) f(); };
  const soon = () => { if(!raf) raf = requestAnimationFrame(refresh); };
  for(const ev of ['input', 'change', 'click']) document.addEventListener(ev, soon, true);
  setInterval(() => { if(!document.hidden) soon(); }, 1000);
  refresh();
}
