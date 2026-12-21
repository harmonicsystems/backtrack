// Which tabs the Desk shows, and in what order (⋯ ▸ Edit tabs, 2026-12-20, David: "a setting that allows the user to
// choose which tabs are showing"; he chose Chords, Drum, Drone, Vowel, Mixer to start). Kept on the phone as `tabs` in
// `backtrack-desk`. Hiding a tab changes no sound: every tab mirrors Setup. No DOM and no settings here, so it's tested
// in tools/test-dtabs.mjs.
export const DTABS = [
  ['chords', 'Chords', 'Progression pads'],
  ['drum', 'Drum', 'Beat and machine'],
  ['drone', 'Drone', 'The Synth’s sound'],
  ['vowel', 'Vowel', 'A mouth shape'],
  ['mix', 'Mixer', 'Layer levels'],
  ['tape', 'Tape', 'Wobble and wear'],
  ['out', 'Output', 'What you hear, read only'],
];
export const DEFAULT_TABS = ['chords', 'drum', 'drone', 'vowel', 'mix'];
export const MAX_TABS = 5;   // what fits across a phone with room for a thumb
const known = id => DTABS.some(t => t[0] === id);

// What the phone kept, made safe: tabs we know, each once, at most five; nothing usable is the default five.
export function shownTabs(kept){
  const out = Array.isArray(kept) ? [...new Set(kept)].filter(known).slice(0, MAX_TABS) : [];
  return out.length ? out : [...DEFAULT_TABS];
}
// On or off. The last tab stays, and a sixth waits until one is off: both give the list back as it was.
export function toggleTab(list, id){
  if(list.includes(id)) return list.length > 1 ? list.filter(x => x !== id) : list;
  return known(id) && list.length < MAX_TABS ? [...list, id] : list;
}
export function moveTab(list, id, by){
  const i = list.indexOf(id), j = i + by; if(i < 0 || j < 0 || j >= list.length) return list;
  const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out;
}
