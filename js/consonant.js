// Consonants sliding into vowels, for the vowel lab (2026-12-22, David: "Consonants gliding into vowels": see and hear ba,
// da and ga move on the chart). A consonant is mostly where the mouth is coming from: at the release F1 F2 F3 stand at a
// starting place, then run to the vowel in about a twentieth of a second. Pure: no DOM, no Web Audio, no settings.
//
// F2's start for b, d and g is measured: Sussman, McCaffrey & Matthews (1991), ten men and ten women, several American
// dialects, F2 at the first voiced pulse = slope × the vowel's F2 + intercept (read from Reid 2016's Table 3, University of
// Georgia). p m f v borrow b's (the lips), t n s z d's (behind the teeth), k g's; the rest, and every F1 and F3 start, are
// typical textbook values. One set for every language: a real Spanish d or Russian l starts elsewhere.
export const LOCUS = { m:{ b:[.87, 106], d:[.43, 1073], g:[.66, 893] }, w:{ b:[.90, 91], d:[.41, 1349], g:[.75, 777] } };
const THROAT = { m:1, w:1.16, c:1.3 };                                       // as speech.js's WHO: how much shorter than a man's
// id: s = symbol, how = what the mouth does, f = [F1, F2 (Hz, or whose slope and intercept), F3] at the release, for a man (null: the
// vowel's own place), pre = seconds closed before the release, voice = the voice's level then, glide = seconds to arrive,
// late = the voice waits this long after the release (breath meanwhile), hiss = [centre Hz, Q, level (rms), from, to].
export const CONSONANTS = {
  b:{ s:'b', how:'Both lips shut, then let go', f:[250, 'b', 2200], pre:.08, voice:.16, glide:.045, hiss:[900, .7, .012, 0, .01] },
  d:{ s:'d', how:'Tongue tip shut behind the teeth, then let go', f:[250, 'd', 2650], pre:.08, voice:.16, glide:.055, hiss:[3700, 1.2, .028, 0, .014] },
  g:{ s:'g', how:'Back of the tongue shut against the roof, then let go', f:[250, 'g', 2300], pre:.08, voice:.16, glide:.07, hiss:[2100, 2, .028, 0, .02] },
  p:{ s:'p', how:'Lips shut in silence, then a puff of breath', f:[300, 'b', 2200], pre:.08, voice:0, glide:.05, late:.05, hiss:[900, .7, .018, 0, .012] },
  t:{ s:'t', how:'Tongue tip shut in silence, then a puff of breath', f:[300, 'd', 2650], pre:.08, voice:0, glide:.06, late:.06, hiss:[4200, 1.1, .045, 0, .022] },
  k:{ s:'k', how:'Back of the tongue shut in silence, then a puff of breath', f:[300, 'g', 2300], pre:.08, voice:0, glide:.07, late:.065, hiss:[2300, 1.8, .035, 0, .026] },
  m:{ s:'m', how:'Lips shut, the voice humming through the nose', f:[250, 'b', 2200], pre:.11, voice:.38, glide:.045 },
  n:{ s:'n', how:'Tongue tip shut, the voice humming through the nose', f:[250, 'd', 2650], pre:.11, voice:.38, glide:.055 },
  f:{ s:'f', how:'Lip on teeth, breath only', f:[300, 'b', 2300], pre:.13, voice:0, glide:.045, hiss:[5000, .5, .014, -.13, 0] },
  s:{ s:'s', how:'A narrow jet of breath behind the teeth', f:[300, 'd', 2650], pre:.14, voice:0, glide:.055, hiss:[6200, 1.8, .05, -.14, 0] },
  sh:{ s:'ʃ', how:'A wider jet of breath, further back', f:[300, 1850, 2500], pre:.14, voice:0, glide:.06, hiss:[3300, 1.4, .06, -.14, 0] },
  v:{ s:'v', how:'Lip on teeth, breath and voice', f:[280, 'b', 2300], pre:.1, voice:.3, glide:.045, hiss:[5000, .5, .009, -.1, 0] },
  z:{ s:'z', how:'A narrow jet of breath, with the voice', f:[280, 'd', 2650], pre:.12, voice:.26, glide:.055, hiss:[6200, 1.8, .024, -.12, 0] },
  l:{ s:'l', how:'Tongue tip up, the voice passing round its sides', f:[360, 1100, 2700], pre:.09, voice:.5, glide:.06 },
  r:{ s:'ɹ', how:'Tongue bunched, touching nothing (an English r)', f:[340, 1150, 1600], pre:.08, voice:.6, glide:.12 },
  w:{ s:'w', how:'Lips rounded, tongue back: an “oo” passed through', f:[300, 680, 2250], pre:.08, voice:.65, glide:.13 },
  y:{ s:'j', how:'Tongue high and forward: an “ee” passed through', f:[280, 2250, 3000], pre:.08, voice:.65, glide:.13 },
  h:{ s:'h', how:'No place of its own: breath through the vowel’s own shape', f:null, pre:0, voice:0, glide:0, late:.09 },
};
export const consonantOf = id => Object.hasOwn(CONSONANTS, id) ? CONSONANTS[id] : null;
// Where the slide into the vowel F (F1 F2 F3) starts, in that voice. A child's: the women's slope, in a shorter throat.
export function startOf(id, F, who){
  const c = consonantOf(id); if(!c || !c.f) return [...F];
  const k = THROAT[who], [f1, two, f3] = c.f, L = typeof two === 'string' && LOCUS[who === 'm' ? 'm' : 'w'][two];
  const f2 = L ? L[0] * F[1] + L[1] * (who === 'c' ? THROAT.c / THROAT.w : 1) : two * k, a = Math.min(f1 * k, L ? F[0] : 1e9);
  return [a, Math.max(f2, a * 1.35), Math.max(f3 * k, f2 + 250)].map(Math.round);
}
// Where F2's start comes from, in words.
export const sourceOf = id => { const f = consonantOf(id)?.f; return !f ? '' : id === f[1] ? 'measured' : typeof f[1] === 'string' ? `borrowed from ${f[1]}` : 'a typical value'; };
// Where the mouth is t seconds after the release (the speaker's own curve: 95 % there at `glide`).
export const slideAt = (from, F, glide, t) => t <= 0 || !glide ? (t < 0 ? from : F) : F.map((x, i) => x + (from[i] - x) * Math.exp(-3 * t / glide));
