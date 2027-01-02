// The Gap's questions and rounds (js/cards.js). node --test tools/test-cards.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { DECK, LAYERS, GAPS, IN, OUT, createPlan, askOf, cardOf, inGap, sounds, words, byHand, settings } from '../js/cards.js';

// a seeded chance, so a failure can be run again
const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const make = (s = {}, seed = 1, recent = []) => { const now = { lanes:['beat', 'bass', 'drone', 'arp'], auto:true, keep:'beat', gap:8, ...s }; return { now, recent, plan: createPlan(() => now, { recent, rnd: seeded(seed) }) }; };
// play bars a … b − 1 as the scheduler asks for them, two bars ahead
const play = (plan, a, b) => { for(let x = a; x < b; x++) plan.at(x + 2, true); };

test('the deck: every question has a clip, its own words and layers that exist; every layer and silence has several', () => {
  assert.equal(new Set(DECK.map(c => c[0])).size, DECK.length); assert.equal(new Set(DECK.map(c => c[1])).size, DECK.length);
  for(const [id, text, keep] of DECK){
    assert.ok(existsSync(new URL(`../audio/cards/${id}.mp3`, import.meta.url)), id + ' has no clip');
    assert.match(text, /^[A-Z].*\?$/); assert.ok(text.length <= 52, text);
    assert.ok(keep.length && keep.every(k => k === 'none' || LAYERS.includes(k)), id);
  }
  for(const k of [...LAYERS, 'none']) assert.ok(DECK.filter(c => c[2].includes(k)).length >= 5, k);
  assert.equal(readdirSync(new URL('../audio/cards/', import.meta.url)).filter(f => f.endsWith('.mp3')).length, DECK.length);
});

test('a round: 4 bars of everything, the gap with one layer, 4 bars of everything, then the next question', () => {
  for(const gap of GAPS){
    const { plan } = make({ gap }); plan.begin(0); play(plan, 0, 3 * (gap + 8));
    let p = plan.at(0); const first = p.r;
    for(let b = 0; b < gap + 8; b++){
      p = plan.at(b); assert.equal(p.r, first); assert.equal(p.i, b); assert.equal(inGap(p), b >= IN && b < IN + gap);
      const on = LAYERS.filter(l => sounds(p, l)); assert.deepEqual(on, inGap(p) ? LAYERS.filter(l => l === first.keep) : LAYERS);
    }
    const second = plan.at(gap + 8); assert.equal(second.i, 0); assert.notEqual(second.r.id, first.id);
    assert.equal(first.to - first.from, IN + gap + OUT);
  }
});

test('the question that shows while stopped is the one asked first', () => {
  for(let s = 1; s < 30; s++){ const { plan } = make({}, s), c = { ...plan.up() }; plan.begin(7); const r = plan.at(7).r; assert.equal(r.id, c.id); assert.equal(r.keep, c.keep); }
});

test('the card leaves a layer that sounds and that it asks for, and not the same one twice running when it has another', () => {
  for(let s = 1; s < 40; s++){
    const { plan, now } = make({ lanes:['click', 'bass', 'noise'] }, s); plan.begin(0); let was = '';
    for(let b = 0; b < 400; b++){ plan.at(b, true); const { r, i } = plan.at(b); if(i) continue;
      const can = cardOf(r.id)[2].filter(k => k === 'none' || now.lanes.includes(k));
      assert.ok(can.includes(r.keep), r.id + ' left ' + r.keep); if(can.length > 1) assert.notEqual(r.keep, was); was = r.keep; }
  }
});

test('no question comes round again until half of those that suit have been asked', () => {
  for(const s of [{}, { auto:false, keep:'arp' }, { lanes:['drone'] }, { lanes:[] }]){
    const { plan, now } = make(s, 5), hand = byHand(now), suits = DECK.filter(c => hand ? c[2].includes(hand) : c[2].some(k => k === 'none' || now.lanes.length > 1 && now.lanes.includes(k))).length;
    const asked = []; plan.begin(0); for(let b = 0; b < 1600; b++){ plan.at(b, true); const p = plan.at(b); if(!p.i) asked.push(p.r.id); }
    asked.forEach((id, i) => { const j = asked.indexOf(id, i + 1); if(j > 0) assert.ok(j - i > Math.floor(suits / 2), `${id} after ${j - i} of ${suits}`); });
    assert.equal(new Set(asked).size, suits);
  }
});

test('what was asked last time is remembered', () => {
  const recent = []; const a = make({}, 3, recent); a.plan.begin(0); for(let b = 0; b < 80; b++) a.plan.at(b, true);
  const late = recent.slice(-5); const b = make({}, 3, recent); assert.ok(!late.includes(b.plan.up().id)); assert.ok(recent.length <= DECK.length);
});

test('one layer alone, or none: the gap is silence when the card decides; a layer tapped still stays', () => {
  for(const lanes of [['drone'], []]){ const { plan } = make({ lanes }, 2); plan.begin(0); for(let b = 0; b < 200; b++){ plan.at(b, true); assert.equal(plan.at(b).r.keep, 'none'); } }
  const { plan } = make({ lanes:['drone'], auto:false, keep:'drone' }); plan.begin(0); assert.equal(plan.at(0).r.keep, 'drone');
});

test('a layer tapped stays, whatever the question; the question on show does not change; the card takes over again', () => {
  const { plan, now } = make({}, 4), id = plan.up().id, own = plan.up().keep;
  Object.assign(now, { auto:false, keep:'arp' }); plan.change(); assert.equal(plan.up().id, id); assert.equal(plan.up().keep, 'arp');
  now.keep = 'none'; plan.change(); assert.equal(plan.up().keep, 'none');
  now.auto = true; plan.change(); assert.equal(plan.up().id, id); assert.equal(plan.up().keep, own);
});

test('tapped while playing: this round until the gap closes, the next round after that', () => {
  const { plan, now } = make({}, 6); plan.begin(0); play(plan, 0, 7);
  const r = plan.at(6).r; Object.assign(now, { auto:false, keep:'bass' }); plan.change(6); assert.equal(r.keep, 'bass');
  play(plan, 7, 15); const two = plan.at(16).r.id;                                // the next round, dealt two bars ahead
  now.keep = 'drone'; plan.change(14); assert.equal(r.keep, 'bass');              // everything is back: this round is done
  assert.equal(plan.at(16), null); play(plan, 14, 16); assert.equal(plan.at(16).r.keep, 'drone'); assert.equal(plan.at(16).r.id, two);   // the same question, its layer changed
});

test('the gap made longer or shorter', () => {
  const long = make({ gap:4 }, 1); long.plan.begin(0); play(long.plan, 0, 6); long.now.gap = 16; long.plan.change(6);
  assert.equal(long.plan.at(6).r.gap, 16); assert.equal(long.plan.at(6).r.to, 24);
  // shorter than it has already run: it closes at the next line
  const cut = make({ gap:16 }, 1); cut.plan.begin(0); play(cut.plan, 0, 9); cut.now.gap = 4; cut.plan.change(9);
  assert.ok(inGap(cut.plan.at(9))); assert.ok(!inGap(cut.plan.at(10))); assert.equal(cut.plan.at(9).r.to, 14);
  cut.plan.change(9); cut.plan.change(10); cut.plan.change(11); assert.equal(cut.plan.at(9).r.gap, 6);   // asked again, nothing moves
  // before the gap: simply the new length
  const soon = make({ gap:16 }, 1); soon.plan.begin(100); play(soon.plan, 100, 101); soon.now.gap = 4; soon.plan.change(101); assert.equal(soon.plan.at(101).r.to, 112);
});

test('another question: at once until the gap closes, else the next round begins on the next line', () => {
  const { plan } = make({}, 9); plan.begin(0); play(plan, 0, 6); const r = plan.at(5).r, id = r.id;
  assert.equal(plan.another(5), true); assert.notEqual(r.id, id); assert.equal(plan.at(5).r, r);
  play(plan, 6, 13); assert.equal(plan.another(13), false); assert.equal(r.to, 14);
  plan.at(14, true); assert.equal(plan.at(14).i, 0); assert.notEqual(plan.at(14).r.id, r.id);
  const still = make({}, 9), a = still.plan.up().id; assert.equal(still.plan.another(), true); assert.notEqual(still.plan.up().id, a);
});

test('another question with the gap open leaves the layer that is playing alone: only the words change', () => {
  for(let s = 1; s < 30; s++){
    const { plan, now } = make({}, s); plan.begin(0); play(plan, 0, 7); const r = plan.at(6).r, keep = r.keep, id = r.id;
    assert.equal(plan.another(6), true); assert.equal(r.keep, keep); assert.notEqual(r.id, id); assert.ok(cardOf(r.id)[2].includes(keep));
    plan.change(7); assert.equal(r.keep, keep); assert.ok(now.auto);
  }
});

test('a round begun twice on the same bar is one round (bars are told again when the plan changes)', () => {
  const { plan, recent } = make({}, 3); plan.begin(0); const r = plan.at(0).r; plan.begin(0); assert.equal(plan.at(0).r, r); assert.equal(recent.length, 1);
  plan.begin(40); assert.notEqual(plan.at(40).r, r); assert.equal(plan.at(0), null);                  // a new song
});

test('stopped: a question not answered yet waits, one that has been asked is done', () => {
  for(const [at, same] of [[-1, true], [2, true], [9, true], [13, false], [15, false]]){
    const { plan, recent } = make({}, 8); plan.begin(0); play(plan, 0, 14); const id = plan.at(0).r.id; plan.end(at);
    assert.equal(plan.up().id === id, same, 'bar ' + at); assert.equal(plan.at(0), null); assert.equal(recent.includes(id), !same);
  }
});

test('a layer turned off elsewhere: the plan moves to one that sounds', () => {
  const { plan, now } = make({ auto:false, keep:'arp' }, 2); plan.begin(0); play(plan, 0, 2); assert.equal(plan.at(2).r.keep, 'arp');
  now.lanes = ['beat', 'bass', 'drone']; plan.change(2); assert.notEqual(plan.at(2).r.keep, 'arp');
  now.lanes.push('arp'); plan.change(2); assert.equal(plan.at(2).r.keep, 'arp');
});

test('the phone\'s settings: what was kept comes back, anything odd is put right', () => {
  const fresh = { auto:true, keep:'beat', gap:8, aloud:true, vol:.8, recent:[] };
  for(const s of [undefined, null, 'x', {}, { keep:'tuba', gap:5, vol:7, recent:'late' }, { vol:'loud', gap:'8', recent:[1, null, 'gone'] }, { vol:null }]) assert.deepEqual(settings(s), fresh);
  const mine = { auto:false, keep:'none', gap:16, aloud:false, vol:0, recent:['late', 'who'] }; assert.deepEqual(settings(JSON.parse(JSON.stringify(mine))), mine);
  assert.deepEqual(settings({ recent:['who', 'late', 'who'] }).recent, ['who', 'late']);
});

test('the words', () => {
  const r = { from:0, gap:8, keep:'beat' }, say = (i, k = 'beat') => words({ r:{ ...r, keep:k }, i }).join(' ').trim();
  assert.deepEqual(words(null, { keep:'beat' }, 8), ['4 bars of everything,', 'then 8 with only the beat.']);
  assert.deepEqual(words(null, { keep:'none' }, 16), ['4 bars of everything,', 'then 16 of silence.']);
  assert.equal(say(0), 'Question in 4 bars.'); assert.equal(say(3), 'Question on the next bar.');
  assert.equal(say(4), 'Only the beat now. All back in 8 bars.'); assert.equal(say(11), 'Only the beat now. All back on the next bar.');
  assert.equal(say(5, 'none'), 'Silence now. All back in 7 bars.'); assert.equal(say(12), 'Everything is back.');
  assert.equal(askOf('who'), 'Who is keeping time now?');
});
