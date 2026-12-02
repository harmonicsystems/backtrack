// Writes blender/sticking.json: every Machine beat's sticking (js/machine.js stickingOf), for Blender to read.
// The app stays the one source of truth: change a sticking there, run this again, and the Blender scene follows.
//   node blender/sticking-json.mjs
import { writeFileSync } from 'node:fs';
globalThis.window = globalThis;
const { BEATS, stickingOf } = await import('../js/machine.js');
const out = {};
for(const B of BEATS){
  const s = stickingOf(B.id); if(!s) continue;
  // each limb: strokes in time order, t in sixteenths into the bar (swing included), piece, level (.3 ghost … 1 accent)
  const limbs = Object.fromEntries(Object.entries(s.limbs).map(([k, v]) => [k, v.map(e => ({ t: +e.t.toFixed(4), piece: e.piece, code: e.code, lv: e.lv }))]));
  out[B.id] = { name: B.name, bpm: B.bpm, swing: B.swing, how: s.how, open: s.open, limbs };
}
const path = new URL('./sticking.json', import.meta.url);
// one stroke a line, so a changed sticking shows as a small diff
const text = JSON.stringify(out, null, 1).replace(/\{\s+("t"[^{}]*?)\s+\}/g, (m, body) => '{ ' + body.replace(/\s*\n\s*/g, ' ') + ' }');
writeFileSync(path, text + '\n');
console.log(`${Object.keys(out).length} beats → blender/sticking.json`);
