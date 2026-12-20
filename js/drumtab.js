// The Desk's Drum tab (2026-12-20, David: "it would be really useful to have a Drum tab to adjust the kit, beat, etc").
// Since Dec 15 he had changed the beat 70 times and the machine 65, each through Setup ▸ Groove.
//   · Sound (Drums, Click, Machine), then the Beat and the Machine;
//   · the bar as 16 steps, a row per drum, the step sounding lit (a picture: it reads the beat, it doesn't edit it);
//   · the click pattern on top, and the Drums and Click levels.
// Like the rest of the Desk it mirrors Setup's controls and never writes S. Built with desk.js's helpers.
import { S } from './state.js';
import { LANES, beatOf, stepAt } from './machine.js';

const NAMES = { kick:'Kick', snare:'Snare', clap:'Clap', rim:'Rim', chh:'Hat', ohh:'Open hat', tom1:'Tom', cym:'Ride', perc1:'Shaker', perc2:'Cowbell' };
const HIT = { g:'soft', x:'hit', X:'loud' };

export function drumPanel({ el, mirrorSel, mirrorChips, levelRow, machine, clickMode }){
  const box = el('div', 'dpanel ddrum'); box.dataset.pane = 'drum';
  const sound = mirrorChips('soundsw', 'Sound');
  const beat = mirrorSel('mbeat', 'Beat'), kit = mirrorSel('mkit', 'Machine'), pat = mirrorSel('cpat', 'Click on top');
  const pick = el('div', 'ddpick'); pick.append(beat.node, kit.node);
  const grid = el('div', 'ddgrid'); grid.setAttribute('role', 'img');
  const note = el('p', 'dread');
  const drums = levelRow('beat', 'Drums'), click = levelRow('click', 'Click');
  box.append(sound.node, pick, grid, note, pat.node, drums.node, click.node);

  let drawn = null, lit = -1, cols = [];
  const light = i => { if(i === lit) return; for(const c of cols[lit] || []) c.classList.remove('now'); for(const c of cols[i] || []) c.classList.add('now'); lit = i; };
  function draw(B){
    drawn = B.id; lit = -1; cols = Array.from({ length:16 }, () => []);
    // cymbals at the top and the kick at the bottom, as drum music is written
    const rows = ['cym', 'ohh', 'chh', 'perc2', 'perc1', 'tom1', 'clap', 'rim', 'snare', 'kick'].filter(l => LANES.includes(l) && B.lanes[l]);
    grid.replaceChildren(...rows.flatMap(l => [el('span', 'ddname', NAMES[l]), ...Array.from({ length:16 }, (_, i) => {
      const c = el('i', 'ddstep ' + (HIT[B.lanes[l][i]] || '') + (i % 4 ? '' : ' beat')); cols[i].push(c); return c; })]));
    grid.setAttribute('aria-label', `${B.name}, one bar in sixteenths: ${rows.map(l => NAMES[l]).join(', ')}`);
  }
  const sync = () => {
    const on = machine(), B = on && beatOf(S.beat);
    sound.sync(); beat.sync(); kit.sync(); pat.sync(); drums.sync(); click.sync();
    pick.hidden = grid.hidden = !B; drums.node.hidden = clickMode();
    if(B && drawn !== B.id) draw(B);
    const txt = B ? B.note : clickMode() ? 'The click on its own.' : 'A recorded loop, chosen by the tempo. Machine lets you pick the beat and its sounds.';
    if(note.textContent !== txt) note.textContent = txt;
  };
  // per frame while the tab shows: w is the timeline's answer for the bar heard (null when stopped, bar < 0 in the count-in)
  const frame = w => { const B = machine() && beatOf(S.beat); light(w && B && w.bar >= 0 ? Math.min(15, Math.max(0, stepAt(w.frac * 16, B.swing))) : -1); };
  return { node:box, sync, frame };
}
