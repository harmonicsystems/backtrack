// The Desk's Drum tab (2026-12-20, David: "it would be really useful to have a Drum tab to adjust the kit, beat, etc").
// Since Dec 15 he had changed the beat 70 times and the machine 65, each through Setup ▸ Groove.
//   · Sound (Drums, Click, Machine), then the Beat and the Machine;
//   · the bar as 16 steps, a row per drum, the step sounding lit; a tap on a step edits the beat (2026-12-21, David:
//     "Could we make the Drum machine patterns editable?"): rest → hit → loud → soft → rest. The edit is a beat of its
//     own (machine.js beatId), written through Setup's hidden #mpat, so it plays from the next bar line and travels in
//     the link. Add a drum gives a row to a lane the beat doesn't use; Original puts the beat back;
//   · the click pattern on top, and the Drums and Click levels;
//   · how much reverb, echo and tape the beat and the bass each get (desk.js fxRow).
// Like the rest of the Desk it mirrors Setup's controls and never writes S. Built with desk.js's helpers.
import { S } from './state.js';
import { LANES, beatOf, beatId, stepAt } from './machine.js';

const NAMES = { kick:'Kick', snare:'Snare', clap:'Clap', rim:'Rim', chh:'Hat', ohh:'Open hat', tom1:'Tom', cym:'Ride', perc1:'Shaker', perc2:'Cowbell' };
const HIT = { g:'soft', x:'hit', X:'loud' };

export function drumPanel({ el, mirrorSel, mirrorChips, levelRow, machine, clickMode, fxRow }){
  const box = el('div', 'dpanel ddrum'); box.dataset.pane = 'drum';
  const sound = mirrorChips('soundsw', 'Sound');
  const beat = mirrorSel('mbeat', 'Beat'), kit = mirrorSel('mkit', 'Machine'), pat = mirrorSel('cpat', 'Click on top');
  const pick = el('div', 'ddpick'); pick.append(beat.node, kit.node);
  const grid = el('div', 'ddgrid'); grid.setAttribute('role', 'group');
  const tools = el('div', 'ddtools'), add = el('select', 'ddadd'), orig = el('button', 'dchip ddorig', 'Original');
  add.setAttribute('aria-label', 'Add a drum'); orig.type = 'button'; tools.append(add, orig);
  const note = el('p', 'dread');
  const drums = levelRow('beat', 'Drums'), click = levelRow('click', 'Click'), fx = fxRow(['beat', 'bass']);
  box.append(sound.node, pick, grid, tools, note, pat.node, drums.node, click.node, fx.node);

  // the rows: the lanes the beat plays, and any lane shown while editing this beat (a cleared row stays until another beat)
  let base = null, shown = [], rowsKey = '', lit = -1, cols = [], cells = {};
  const ORDER = ['cym', 'ohh', 'chh', 'perc2', 'perc1', 'tom1', 'clap', 'rim', 'snare', 'kick'];   // cymbals on top, the kick at the bottom, as drum music is written
  const NEXT = { '.':'x', x:'X', X:'g', g:'.' };
  const WORD = { '.':'rest', g:'soft', x:'hit', X:'loud' };
  const light = i => { if(i === lit) return; for(const c of cols[lit] || []) c.classList.remove('now'); for(const c of cols[i] || []) c.classList.add('now'); lit = i; };
  const laneOf = (B, l) => (B.lanes[l] || '').padEnd(16, '.');
  function write(B, lanes){ const v = beatId(B.base, lanes), f = document.getElementById('mpat'); f.value = v; f.dispatchEvent(new Event('change', { bubbles:true })); }
  function tap(l, i){
    const B = beatOf(S.beat); if(!B) return;
    const lanes = Object.fromEntries(LANES.map(x => [x, laneOf(B, x)])), st = lanes[l];
    lanes[l] = st.slice(0, i) + NEXT[st[i]] + st.slice(i + 1);
    write(B, lanes);
  }
  function draw(B){
    if(B.base !== base){ base = B.base; shown = []; }
    for(const l of LANES) if(/[gxX]/.test(B.lanes[l] || '') && !shown.includes(l)) shown.push(l);
    const rows = ORDER.filter(l => shown.includes(l)), key = rows.join();
    if(key !== rowsKey){
      rowsKey = key; lit = -1; cols = Array.from({ length:16 }, () => []); cells = {};
      grid.replaceChildren(...rows.flatMap(l => { cells[l] = []; return [el('span', 'ddname', NAMES[l]), ...Array.from({ length:16 }, (_, i) => {
        const c = el('button', 'ddstep' + (i % 4 ? '' : ' beat')); c.type = 'button'; c.dataset.lane = l; c.dataset.i = i;
        cols[i].push(c); cells[l].push(c); return c; })]; }));
      const left = LANES.filter(l => !rows.includes(l));
      const first = el('option', '', 'Add a drum…'); first.value = '';
      add.replaceChildren(first, ...ORDER.filter(l => left.includes(l)).map(l => { const o = el('option', '', NAMES[l]); o.value = l; return o; }));
      add.value = ''; add.hidden = !left.length;
    }
    for(const l of rows){ const st = laneOf(B, l); cells[l].forEach((c, i) => {
      const cls = 'ddstep ' + (HIT[st[i]] || '') + (i % 4 ? '' : ' beat') + (i === lit ? ' now' : '');
      if(c.className !== cls) c.className = cls;
      const lab = `${NAMES[l]}, step ${i + 1}: ${WORD[st[i]]}`; if(c.getAttribute('aria-label') !== lab) c.setAttribute('aria-label', lab); }); }
    grid.setAttribute('aria-label', `${B.name}, one bar in sixteenths. Tap a step: rest, hit, loud, soft.`);
    orig.hidden = !B.edited;
  }
  grid.addEventListener('click', e => { const c = e.target.closest('.ddstep'); if(c) tap(c.dataset.lane, +c.dataset.i); });
  add.addEventListener('change', () => { const l = add.value, B = beatOf(S.beat); if(!l || !B) return; shown.push(l); rowsKey = ''; draw(B); add.value = '';
    const c = cells[l] && cells[l][0]; if(c) c.focus(); });
  orig.addEventListener('click', () => { const B = beatOf(S.beat); if(B) write(B, beatOf(B.base).lanes); });
  const sync = () => {
    const on = machine(), B = on && beatOf(S.beat);
    sound.sync(); beat.sync(); kit.sync(); pat.sync(); drums.sync(); click.sync(); fx.sync();
    pick.hidden = grid.hidden = tools.hidden = !B; drums.node.hidden = clickMode();
    if(B) draw(B);
    const txt = B ? (B.edited ? B.note : B.note + ' Tap a step to change it: hit, loud, soft, rest.') : clickMode() ? 'The click on its own.' : 'A recorded loop, chosen by the tempo. Machine lets you pick the beat and its sounds.';
    if(note.textContent !== txt) note.textContent = txt;
  };
  // per frame while the tab shows: w is the timeline's answer for the bar heard (null when stopped, bar < 0 in the count-in)
  const frame = w => { const B = machine() && beatOf(S.beat); light(w && B && w.bar >= 0 ? Math.min(15, Math.max(0, stepAt(w.frac * 16, B.swing))) : -1); };
  return { node:box, sync, frame };
}
