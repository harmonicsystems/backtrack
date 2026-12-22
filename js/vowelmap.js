// What the vowel lab (vowel-lab.html) says and shows, without its page: the vowels of every set in a man's, a woman's or a
// child's measured formants, one chart that holds them all, what each symbol asks of the mouth, one sound across every
// language, what each study leaves out, and the lab's links. Pure: no DOM, no Web Audio. Data and sources: vowel.js.
import { SETS, VOWELS, setOf, vowelOf, measured, hullOf } from './vowel.js';
import { WHO } from './speech.js';
import { consonantOf } from './consonant.js';

export const MAX = 4;                                                       // sets on the chart at once
export const bare = ipa => ipa.replace('ː', '');
export const hz = (v, who) => measured(v, WHO[who][0]).map(Math.round);
export const setIdOf = v => v.lang || 'en';
export const bark = f => 26.81 * f / (1960 + f) - .53;
export const apart = (a, b) => Math.hypot(bark(a[0]) - bark(b[0]), bark(a[1]) - bark(b[1]));

// The chart: F2 across (front, high, on the left), F1 down (close, low, at the top), both logarithmic, wide enough for every
// set in that voice. It never moves when a language is added, so outlines can be compared by eye.
const spans = {};
export function span(who){
  if(spans[who]) return spans[who];
  const f = SETS.flatMap(L => L.vowels.map(v => hz(v, who))), pick = i => f.map(x => x[i]);
  return spans[who] = { f1:[Math.min(...pick(0)) * .9, Math.max(...pick(0)) * 1.09], f2:[Math.min(...pick(1)) * .92, Math.max(...pick(1)) * 1.07] };
}
const lg = Math.log;
export const place = (f1, f2, who) => { const S = span(who); return [lg(S.f2[1] / f2) / lg(S.f2[1] / S.f2[0]), lg(f1 / S.f1[0]) / lg(S.f1[1] / S.f1[0])]; };   // → 0…1 from the left, 0…1 from the top
// A place on the chart → F1 F2 F3. No mouth has its second resonance under its first, so the empty corner is held off.
export function unplace(x, y, who){
  const S = span(who), c = z => Math.max(0, Math.min(1, z)), f1 = S.f1[0] * (S.f1[1] / S.f1[0]) ** c(y), f2 = Math.max(f1 * 1.35, S.f2[1] * (S.f2[0] / S.f2[1]) ** c(x));
  let s = 0, w = 0;                                                         // F3 from the American vowels around it, nearer ones counting more
  for(const v of VOWELS){ const F = hz(v, who), d = lg(F[0] / f1) ** 2 + lg(F[1] / f2) ** 2 + 1e-4; s += F[2] / d; w += 1 / d; }
  return [f1, f2, Math.max(f2 + 250, s / w)].map(Math.round);
}
export const outline = (id, who) => hullOf(setOf(id).vowels.map(v => { const F = hz(v, who); return place(F[0], F[1], who); }));
export function nearestIn(F, id, who){
  let best = null; for(const v of setOf(id).vowels){ const d = apart(F, hz(v, who)); if(!best || d < best.d) best = { v, d }; } return best;
}
// A distance in words (Bark: steps of about equal width to the ear). The cuts are ours, to read, not a measured threshold.
export const farWords = d => d < .5 ? 'almost the same place' : d < 1.2 ? 'close by' : d < 2.5 ? 'a clear step away' : 'far away';

// What a symbol asks of the mouth. The symbol is the study's own choice, so this describes the symbol; the dot is the measurement.
const MOUTH = {
  i:'Tongue high and forward, lips spread', y:'Tongue high and forward, lips rounded', 'ɨ':'Tongue high and central, lips relaxed', 'ʉ':'Tongue high and central, lips rounded',
  'ɯ':'Tongue high and back, lips unrounded', u:'Tongue high and back, lips rounded', 'ɪ':'Tongue fairly high and forward, lips relaxed', 'ʏ':'Tongue fairly high and forward, lips rounded',
  'ʊ':'Tongue fairly high and back, lips lightly rounded', e:'Tongue mid-high and forward, lips spread', 'ø':'Tongue mid-high and forward, lips rounded', 'ɤ':'Tongue mid-high and back, lips unrounded',
  o:'Tongue mid-high and back, lips rounded', 'ɛ':'Tongue mid-low and forward, lips relaxed', 'œ':'Tongue mid-low and forward, lips rounded', 'ɜ':'Tongue in the middle, lips relaxed',
  'ʌ':'Tongue mid-low and back, lips relaxed', 'ɔ':'Tongue mid-low and back, lips rounded', 'æ':'Mouth nearly open, tongue forward', a:'Mouth wide open, lips relaxed', 'ɑ':'Mouth wide open, tongue back',
  'ɒ':'Mouth wide open, tongue back, lips rounded', 'ɿ':'Tongue tip up behind the teeth, as if holding a z', 'ʅ':'Tongue tip curled up, as if holding an r',
};
export const mouthOf = ipa => MOUTH[bare(ipa)] || '';

// One sound across every language: [id in a link, the symbols it gathers, its name].
export const SOUNDS = [
  ['ee', 'i', 'ee, as in see'], ['ue', 'yʏ', 'ü, as in French tu'], ['oo', 'u', 'oo, as in boot'], ['ay', 'e', 'ay, held still'], ['oe', 'øœ', 'ö, as in French peu'],
  ['oh', 'o', 'oh, held still'], ['eh', 'ɛ', 'eh, as in bet'], ['uh', 'ʌ', 'uh, as in but'], ['aw', 'ɔɒ', 'aw, as in bought'], ['ae', 'æ', 'a, as in bat'], ['ah', 'aɑ', 'ah, as in father'],
  ['ih', 'ɪ', 'ih, as in bit'], ['uu', 'ʊ', 'oo, as in book'], ['ii', 'ɯɤ', 'oo or oh with flat lips'],
];
export const soundOf = id => SOUNDS.find(s => s[0] === id) || null;
export const everywhere = id => { const s = soundOf(id); return s ? SETS.flatMap(L => L.vowels.filter(v => s[1].includes(bare(v[2])))) : []; };

// What each study leaves out, in words. (Accents of English and Finnish: men only.)
const NO_F3 = { es:'English’s', ja:'English’s', wuu:'Mandarin’s' };
export const menOnly = id => id !== 'en' && setOf(id).vowels.some(v => v.length <= 8);
export function notes(id){
  const n = [], L = setOf(id);
  if(menOnly(id)) n.push('Only men were measured; the woman’s values are scaled from theirs.');
  if(L.accent === 'bi') n.push('F1 and F2 only; F3 is borrowed from American English, so the r in Glasgow, Dublin and Belfast is missing.');
  else if(NO_F3[id]) n.push(`F1 and F2 only; F3 is borrowed from ${NO_F3[id]}.`);
  if(id === 'ru') n.push('Two men and one woman, and no ы.');
  if(id === 'fi') n.push('Four men from Tampere, whose ɑː and oː sit further forward than elsewhere.');
  if(id === 'nl') n.push('eː, øː and oː are read early, before they glide.');
  return n;
}
export const estimated = (v, who) => who === 'c' ? !!v.lang : who === 'w' ? menOnly(setIdOf(v)) : false;

// A link holds the whole view: ?s=sv.fr (the sets) · v=sv-uu (the vowel chosen) · w=w|c (the voice; a man if left out) · one=oo (one sound everywhere) · c=b (a consonant before every vowel) · h=fr (sets kept but hidden from the chart).
export function readLink(q){
  const p = new URLSearchParams(q), one = soundOf(p.get('one')) ? p.get('one') : '', who = WHO[p.get('w')] ? p.get('w') : 'm';
  let sets = [...new Set((p.get('s') || '').split('.'))].filter(setOf).slice(0, MAX), v = vowelOf(p.get('v') || '');
  if(!sets.length) sets = v && !one ? [setIdOf(v)] : ['en', 'sv'];
  if(v && !(one ? everywhere(one).includes(v) : sets.includes(setIdOf(v)))) v = null;
  return { sets, off:[...new Set((p.get('h') || '').split('.'))].filter(id => sets.includes(id)), v: v ? v[0] : '', who, one, c: consonantOf(p.get('c')) ? p.get('c') : '' };
}
export function writeLink(st){
  const q = [st.one ? 'one=' + st.one : 's=' + st.sets.join('.')];
  if(st.one && st.sets.join('.') !== 'en.sv') q.push('s=' + st.sets.join('.'));
  if(st.v) q.push('v=' + st.v); if(st.who !== 'm') q.push('w=' + st.who); if(st.c) q.push('c=' + st.c); if(st.off.length) q.push('h=' + st.off.join('.'));
  return '?' + q.join('&');
}
export const onChart = st => st.sets.filter(id => !st.off.includes(id));
export const titleOf = st => { const on = onChart(st), n = (on.length ? on : st.sets).map(id => setOf(id).name); return st.one ? `“${soundOf(st.one)[2].split(',')[0]}” in every language` : `${n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0]} vowels`; };
