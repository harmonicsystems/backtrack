// The questions the Gap asks (the Desk's fourth place, gap.js) and the round they're asked in: 4 bars of everything, a
// gap of 4, 8 or 16 bars with one layer left in the mix (or none), 4 bars of everything, and round again with the next
// question. David, 2027-01-01: "a mode where you play a set loop and then there's an oblique strategy question placed in
// the middle with options to drop out parts of the mix (e.g. strategy with drums in the mix only)"; of three mockups he
// chose "In the gap: card chooses".
//
// The questions are BackTrack's own, in the spirit of Oblique Strategies and none of them from it. Nothing is scored:
// a question has no right answer, and the app never asks for one.
//
// Pure: no DOM, no audio, no settings. Tests: node --test tools/test-cards.mjs
export const LAYERS = ['click', 'beat', 'bass', 'drone', 'arp', 'noise'];
export const GAPS = [4, 8, 16];
export const IN = 4, OUT = 4;                          // the bars of everything before the gap and after it

// [id (its clip: audio/cards/<id>.mp3), the question, the layers it makes sense to be left with ('none': silence)].
// A new question needs a clip; without one it's only shown.
export const DECK = [
  ['chord', 'Which chord are you in now?', ['beat', 'click']],
  ['home', 'Which note is home?', ['beat', 'click', 'none']],
  ['late', 'What if you came in late on purpose?', ['beat', 'click']],
  ['left', 'What would your left hand play, if it led?', ['beat', 'click', 'bass']],
  ['stop', 'What could you stop doing?', ['beat', 'click', 'bass']],
  ['least', 'How little could you play, and still have the song?', ['beat', 'click', 'bass']],
  ['solo', 'What if this were the solo?', ['beat', 'bass', 'arp']],
  ['who', 'Who is keeping time now?', ['bass', 'drone', 'arp']],
  ['one', 'Where is the one?', ['bass', 'arp', 'none']],
  ['hum', 'What would you hum, if no one were listening?', ['bass', 'drone', 'arp']],
  ['breathe', 'Where do you breathe?', ['bass', 'drone', 'noise']],
  ['foot', 'What is your foot doing?', ['drone', 'arp', 'noise']],
  ['hearing', 'What have you stopped hearing?', ['drone', 'noise']],
  ['asleep', 'Who is asleep next door?', ['drone', 'arp', 'none']],
  ['holds', 'What holds the time, when nothing tells you?', ['drone', 'noise', 'none']],
  ['nearest', 'Which sound is nearest to you?', ['noise', 'none']],
  ['room', 'What does the quiet make room for?', ['noise', 'none']],
  ['still', 'Is it still going?', ['none']],
];
// The phone's own settings for it (the Desk keeps them): the card decides which layer stays, or `keep` does ('none':
// silence); the gap's bars; the question read aloud and how loud; the questions asked lately. Anything odd is put right.
export function settings(s){
  s = s && typeof s === 'object' ? s : {};
  const vol = +s.vol;
  return { auto: s.auto !== false, keep: LAYERS.includes(s.keep) || s.keep === 'none' ? s.keep : 'beat', gap: GAPS.includes(s.gap) ? s.gap : 8,
    aloud: s.aloud !== false, vol: s.vol != null && vol >= 0 && vol <= 1 ? vol : .8, recent: [...new Set(Array.isArray(s.recent) ? s.recent : [])].filter(id => DECK.some(c => c[0] === id)) };
}
export const cardOf = id => DECK.find(c => c[0] === id) || DECK[0];
export const askOf = id => cardOf(id)[1];

const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
// What a question may leave, of the layers sounding. One layer alone can't be what's left: the gap would change nothing.
const may = (card, lanes) => card[2].filter(k => k === 'none' || lanes.length > 1 && lanes.includes(k));
// The layer chosen by hand, while it sounds ('none' always can); null when the card decides.
export const byHand = s => !s.auto && (s.keep === 'none' || s.lanes.includes(s.keep)) ? s.keep : null;

// The rounds of a session. `look()` answers, whenever it's asked, { lanes: the layers sounding, auto: the card decides,
// keep: the layer chosen by hand, gap: bars }. A round is { from, to, gap, id, own, keep }: its first bar, the bar after
// its last, the gap's bars, the question, the layer the card chose and the one that stays. Bars are the timeline's.
//
// A change lands in the round that's playing until its gap has closed, and after that in the next one. `cur` is the last
// bar before the line a change can still reach (gate.js landing()), or null while stopped.
// `recent`: the questions asked lately, oldest first (kept on the phone), so they don't come round again too soon.
export function createPlan(look, { recent = [], rnd = Math.random } = {}){
  let rounds = [], next = null, was = '';
  const last = () => rounds[rounds.length - 1], prev = () => rounds.length ? last().keep : was;
  const open = r => r.from + IN, shut = r => r.from + IN + r.gap;          // the gap's first bar, and the one after it
  const note = id => { forget(id); recent.push(id); while(recent.length > DECK.length) recent.shift(); };
  const forget = id => { const i = recent.indexOf(id); if(i >= 0) recent.splice(i, 1); };
  // the layer a question leaves: the one chosen by hand, else the card's own (not the one left last time, if it can)
  function fit(c){
    const s = look(), m = may(cardOf(c.id), s.lanes), p = prev();
    if(!m.includes(c.own)){ const other = m.filter(k => k !== p); c.own = pick(other.length ? other : m, rnd) || 'none'; }
    c.keep = byHand(s) || c.own;
    return c;
  }
  // a question that suits what sounds, and not one of the last few (half of those that suit). stay: the layer already
  // left alone, when the gap is open: another question then, not another mix
  function draw(stay = null){
    const s = look(), hand = byHand(s) || stay, suits = DECK.filter(c => hand ? c[2].includes(hand) : may(c, s.lanes).length).map(c => c[0]);
    const n = Math.floor(suits.length / 2), late = n ? recent.filter(id => suits.includes(id)).slice(-n) : [];
    return fit({ id: pick(suits.filter(id => !late.includes(id)), rnd), own: stay || '' });
  }
  const up = () => next ||= draw();                                        // drawn ahead: what shows while stopped is what will be asked
  function add(from){
    const c = fit(up()), gap = look().gap; next = null; note(c.id);
    rounds.push({ from, to: from + IN + gap + OUT, gap, id:c.id, own:c.own, keep:c.keep });
    if(rounds.length > 4) rounds.shift();
  }
  const back = r => { next = { id:r.id, own:r.own, keep:r.keep }; forget(r.id); };   // not asked after all: it waits
  const drop = cur => { while(rounds.length && last().from > cur) back(rounds.pop()); };   // rounds made ahead, not begun
  return {
    up,
    begin(from){ if(rounds.length && rounds[0].from === from) return; rounds = []; add(from); },   // (told twice: the same round)
    // bar b: { r, i } = its round and which bar of it. make: the scheduler asks ahead, so the next round is dealt then.
    at(b, make = false){
      if(make && rounds.length) while(b >= last().to) add(last().to);
      const r = rounds.find(x => b >= x.from && b < x.to);
      return r ? { r, i: b - r.from } : null;
    },
    // the layers, the keeping or the gap's length changed
    change(cur = null){
      if(cur !== null && rounds.length){
        drop(cur); const r = last(), s = look();
        if(r && cur < shut(r)){
          r.gap = Math.max(s.gap, cur - open(r) + 1); r.to = shut(r) + OUT;   // shorter than the gap has run: it closes now
          if(cur + 1 < shut(r)) fit(r);
        }
      }
      if(next) fit(next);
    },
    // another question: in this round until its gap has closed (true), else the next round begins at the next line
    another(cur = null){
      if(cur !== null && rounds.length){
        drop(cur); const r = last();
        if(r && cur < shut(r)){ const c = draw(cur >= open(r) ? r.keep : null); next = null; r.id = c.id; r.own = c.own; r.keep = c.keep; note(c.id); return true; }
        if(r) r.to = Math.min(r.to, cur + 1);
        return false;
      }
      note(up().id); next = draw(); return true;
    },
    // stopped in bar cur: a question whose gap hasn't closed waits for the next start; one that has been asked is done
    end(cur){
      if(!rounds.length) return;
      drop(cur); const r = last();
      if(r){ was = r.keep; if(cur < shut(r)) back(r); }
      rounds = []; up();
    },
  };
}
// Which layers sound in a bar of the plan (p = plan.at(bar), null outside a round): all of them but in the gap.
export const inGap = p => !!p && p.i >= IN && p.i < IN + p.r.gap;
export const sounds = (p, layer) => !inGap(p) || p.r.keep === layer;

// The line over the picture, in two parts. Stopped (p null): what play will do, from c = { keep } and the gap's bars.
const bars = n => n === 1 ? 'on the next bar' : `in ${n} bars`;
export function words(p, c, gap){
  if(!p) return [`${IN} bars of everything,`, c.keep === 'none' ? `then ${gap} of silence.` : `then ${gap} with only the ${c.keep}.`];
  const { r, i } = p;
  if(i < IN) return [`Question ${bars(IN - i)}.`, ''];
  if(i < IN + r.gap) return [r.keep === 'none' ? 'Silence now.' : `Only the ${r.keep} now.`, `All back ${bars(IN + r.gap - i)}.`];
  return ['Everything is back.', ''];
}
