// js/steady.js: what a turn of the phone leaves behind is put right, once the turn is over, and nothing else is touched. Every page has it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// a made-up iPhone: the sizes and places a page reads, what it moves, and the line that says how wide it is
const on = {}, seen = {}, moved = [], hooks = [], listen = to => (t, f) => { (to[t] ??= []).push(f); }, tell = (to, t, e = {}) => { for(const f of to[t] || []) f({ type:t, ...e }); };
const line = { said:[], text:'width=device-width, initial-scale=1', get content(){ return this.text; }, set content(t){ this.text = t; this.said.push(t); if(!this.deaf) visualViewport.scale = 1; if(this.talks) tell(seen, 'resize'); } };
let clock = 0, kept = {}, frames = true, wide = 402, tall = 812;      // wide, tall: the page's own size; innerWidth and innerHeight are what can be seen of it, less when someone zooms in
Object.defineProperty(globalThis, 'navigator', { configurable:true, value:{ standalone:true } });
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{ getItem:k => kept[k] ?? null, setItem:(k, v) => { kept[k] = v; } } });
Object.assign(globalThis, {
  innerWidth:402, innerHeight:812, scrollX:0, scrollY:0, addEventListener:listen(on), performance:{ now:() => clock },
  visualViewport:{ scale:1, offsetLeft:0, offsetTop:0, get height(){ return (this.seen ?? tall) / this.scale; }, addEventListener:listen(seen) },
  scrollTo:(x, y) => { moved.push([x, y]); Object.assign(globalThis, { scrollX:x, scrollY:y }); Object.assign(visualViewport, { offsetLeft:0, offsetTop:0 }); tell(on, 'scroll'); },
  document:{ hidden:false, documentElement:{ get clientWidth(){ return wide; }, get clientHeight(){ return tall; }, get scrollWidth(){ return wide; }, scrollHeight:2000 }, querySelector:() => line, addEventListener:listen(on) },
  location:{ pathname:'/backtrack/banjo-lab.html' }, requestAnimationFrame:f => setTimeout(() => frames && f(), 16),
});
test.mock.timers.enable({ apis:['setTimeout', 'Date'], now:1e12 });
const { turned, turns } = await import('../js/steady.js'); turned(y => hooks.push([wide, y]));
const pass = ms => { for(let i = 0; i < ms; i += 10){ clock += 10; test.mock.timers.tick(10); } };
const slip = y => { scrollY = y; tell(on, 'scroll'); }, finger = (x = 200, y = 300, id = 'neck') => tell(on, 'pointerdown', { clientX:x, clientY:y, target:{ tagName:'DIV', closest:() => id && { id } } });
const at = y => { pass(8000); slip(y); moved.length = hooks.length = line.said.length = 0; };                                                       // a page that has been still for a while, at y
const is = (w, h) => { innerWidth = wide = w; innerHeight = tall = h; };
const size = (w, h, late = 230) => { is(w, h); tell(seen, 'resize'); pass(100); tell(on, 'resize'); pass(late); tell(on, 'orientationchange'); };     // as iOS 27 tells of a turn
const side = late => size(874, 402, late), up = () => size(402, 812);

test('a turn that leaves nothing wrong moves nothing', () => {
  at(240); side(); pass(7000); assert.deepEqual(moved, []); assert.deepEqual(line.said, []); up(); pass(7000); assert.deepEqual(moved, []);
});
test('a page that was at its top goes back there: iOS 27 leaves it 62 px down, or up', () => {
  for(const y of [62, 116, -62]){ at(0); side(); slip(y); pass(3000); assert.deepEqual(moved, [[0, 0]], `${y}`); at(0); up(); pass(3000); }
});
test('one that was further down stays where iOS put it, as long as that is on the page', () => {
  at(500); side(); scrollY = 562; pass(3000); assert.deepEqual(moved, []); up();
  at(1188); side(); scrollY = 1660; pass(3000); assert.deepEqual(moved, [[0, 1598]], 'past its end: to its end'); up();
});
test('a page too short to scroll can only be at its top', () => {
  document.documentElement.scrollHeight = 402; at(0); side(); scrollY = 62; pass(3000); assert.deepEqual(moved, [[0, 0]]); document.documentElement.scrollHeight = 2000; up();
});
test('someone who has scrolled since the turn is not pulled back, and neither is a page read on with VoiceOver, which sends no touches', () => {
  at(0); side(); finger(); slip(80); pass(7000); assert.deepEqual(moved, []); up();
  at(0); side(); pass(1000); slip(700); pass(7000); assert.deepEqual(moved, []); up();
});
test('a slip that comes late, and from no finger, is put right too', () => {
  for(const ms of [700, 2000, 5000]){ at(0); side(); pass(ms); assert.deepEqual(moved, []); slip(-62); pass(400); assert.deepEqual(moved, [[0, 0]], `after ${ms} ms`); at(0); up(); pass(3000); }
});
test('a slip that iOS says nothing about is found by the two looks after the turn', () => {
  for(const [ms, by] of [[500, 200], [3000, 1600]]){ at(0); side(); pass(350 + ms); scrollY = 62; pass(by); assert.deepEqual(moved, [[0, 0]], `after ${ms} ms`); pass(5000); at(0); up(); pass(5000); }
});
test('however late it comes, the next touch finds a Home Screen app back in its place', () => {
  at(0); slip(-62); pass(9000); assert.deepEqual(moved, [], 'no turn: nothing looks'); finger(); assert.deepEqual(moved, [[0, 0]]); finger(); pass(3000); assert.equal(moved.length, 1);
  at(1188); slip(1300); finger(); assert.deepEqual(moved, [[0, 1188]], 'past its end: to its end');
  navigator.standalone = false; at(0); slip(-30); finger(); assert.deepEqual(moved, [], 'a tab in Safari, pulled down to load it again'); navigator.standalone = true;
});
test('left zoomed in: the line that says how wide the page is mends it, and is as it was after', () => {
  const was = line.text; at(0); side(); visualViewport.scale = 874 / 402; visualViewport.offsetLeft = 472; pass(3000);
  assert.deepEqual(line.said, [`${was},minimum-scale=1`, was]); assert.equal(visualViewport.scale, 1); assert.deepEqual(moved, [[0, 0]]); up();
});
test('someone who had zoomed in keeps that, and zooming in is no turn', () => {
  const pinch = z => { visualViewport.scale = z; innerWidth = Math.round(wide / z); innerHeight = Math.round(tall / z); tell(seen, 'resize'); };
  at(300); finger(); for(const z of [1.02, 1.4, 2]){ pinch(z); pass(50); } slip(340); pass(3000); assert.deepEqual([moved, line.said, hooks], [[], [], []]); finger(); pass(1000); assert.deepEqual([moved, line.said], [[], []]);
  side(); pinch(2); scrollY = 9000; pass(3000); assert.deepEqual([moved, line.said], [[], []]); up(); pinch(2); pass(3000); finger(); pinch(1); scrollY = 0;
});
test('a zoom that comes after the turn, and from no finger, is mended too, but not for ever', () => {
  const was = line.text; at(0); side(); pass(3000); visualViewport.scale = 874 / 402; tell(seen, 'resize'); pass(3000); assert.equal(line.said.length, 2); assert.equal(visualViewport.scale, 1); up();
  for(const talks of [false, true]){ at(0); side(); pass(3000); Object.assign(line, { deaf:true, talks }); visualViewport.scale = 2; tell(seen, 'resize'); pass(9000); const n = line.said.length; assert.ok(n >= 2 && n < 40, `${n}`); pass(20000); assert.equal(line.said.length, n); assert.equal(line.text, was); Object.assign(line, { deaf:false, talks:false }); visualViewport.scale = 1; tell(seen, 'resize'); up(); }
});
test('nothing while the keyboard holds the page up', () => {
  at(0); visualViewport.seen = 150; side(); scrollY = 62; pass(3000); finger(); assert.deepEqual(moved, []); delete visualViewport.seen; up();
});
test('what waits for the turn is told once, when it is over, and where the page was', () => {
  at(340); is(874, 402); tell(seen, 'resize'); slip(402); pass(300); assert.deepEqual(hooks, [], 'not yet'); tell(on, 'resize'); pass(200); tell(on, 'orientationchange'); pass(300); assert.deepEqual(hooks, [], 'not while iOS still says something');
  pass(100); assert.deepEqual(hooks, [[874, 340]]); tell(on, 'orientationchange'); pass(3000); assert.equal(hooks.length, 1, 'the same width: nothing new');
  for(let i = 0; i < 40; i++){ if(!i) is(402, 812); tell(i ? seen : on, 'resize'); pass(100); if(i === 13) assert.equal(hooks.length, 1); if(i === 16) assert.equal(hooks.length, 2, 'never longer than a second and a half'); } pass(3000);
});
test('a slow iPhone: orientationchange, near the end of a turn, is waited for, but not for ever', () => {
  at(0); side(580); assert.deepEqual(hooks, [], 'iOS 27.3 was seen to take 577 ms from one word to the next'); pass(300); assert.deepEqual(hooks, []); pass(100); assert.deepEqual(hooks, [[874, 0]]); pass(3000);
  at(0); is(402, 812); tell(on, 'resize'); pass(900); assert.deepEqual(hooks, []); pass(200); assert.deepEqual(hooks, [[402, 0]], 'it never came');
});
test('a height that changes by itself (Safari’s bars) is no turn', () => {
  at(-40); innerHeight = tall = 740; tell(on, 'resize'); pass(3000); assert.deepEqual([moved, hooks], [[], []]); innerHeight = tall = 812; tell(on, 'resize');
});
test('turned while it is still loading: iOS sends no resize then, and the turn after that one is put right all the same', () => {       // as iOS 27.3 was seen to tell of both
  for(const tells of [[seen, 'resize', seen, 'scroll', on, 'orientationchange'], [seen, 'resize'], [seen, 'scroll'], [on, 'scroll'], [on, 'orientationchange']]){
    const what = tells.filter((_, i) => i % 2).join(', '); at(0); is(874, 402); for(let i = 0; i < tells.length; i += 2){ tell(tells[i], tells[i + 1]); pass(150); } pass(7000); assert.deepEqual(hooks, [[874, 0]], what);
    is(402, 812); scrollY = 62; tell(seen, 'resize'); tell(seen, 'scroll'); tell(on, 'resize'); tell(on, 'scroll'); pass(270); tell(on, 'orientationchange'); pass(3000); assert.deepEqual(moved, [[0, 0]], what); assert.deepEqual(hooks, [[874, 0], [402, 0]], what);
  }
});
test('a page that begins in the middle of a turn does not take the turn’s zoom and place for someone’s', async () => {
  const both = [on, seen], was = both.map(o => ({ ...o })), clear = () => { for(const o of both) for(const k in o) delete o[k]; };
  for(const [name, y, late, touch, want] of [['begun', 62, 100, 0, [0, 1, 0]], ['begun-far', 700, 100, 0, [700, 1, 700]], ['opened', 62, 2500, 0, [62, 2, 62]], ['touched', 62, 100, 1, [62, 2, 62]]]){
    at(y); clear(); visualViewport.scale = 2; let told; (await import(`../js/steady.js?${name}`)).turned(y => { told = y; }); if(touch) finger();
    pass(late); is(874, 402); tell(on, 'orientationchange'); pass(3000); assert.deepEqual([scrollY, visualViewport.scale, told], want, name); visualViewport.scale = 1; up();
  }
  clear(); both.forEach((o, i) => Object.assign(o, was[i])); visualViewport.scale = 1; at(0);
});
test('turned while another app was in front: looked at on coming back', () => {
  at(0); document.hidden = true; tell(on, 'visibilitychange'); is(874, 402); scrollY = 62; pass(3000); assert.deepEqual([moved, hooks], [[], []]);
  document.hidden = false; tell(on, 'visibilitychange'); pass(3000); assert.deepEqual(moved, [[0, 0]]); assert.deepEqual(hooks, [[874, 0]]); up();
});
test('each turn is noted for the usage log: how the page was left, what was put right, the frames and the first touches', () => {
  at(0); pass(30000); turns(); const t = Date.now(); side(); slip(-62); pass(1000); finger(842, 32, 'sx'); finger(300, 200, ''); pass(6000); assert.deepEqual(turns(), [], 'not before it is over'); pass(20000); const [n, ...more] = turns();
  assert.deepEqual(more, []); assert.equal(n.page, 'banjo-lab.html'); assert.ok(n.at - t <= 100); assert.deepEqual(n.from, [402, 0]); assert.ok(n.took >= 580 && n.took < 800, `${n.took}`); assert.deepEqual(n.found, [874, 402, 0, -62, 0, 0, 1]);
  assert.deepEqual(n.put.map(p => p.slice(1)), [[874, 402, 0, -62, 0, 0, 1]]); assert.deepEqual(n.taps, [[842, 32, 'sx'], [300, 200, 'DIV']]); assert.deepEqual(n.left, [874, 402, 0, 0, 0, 0, 1]); assert.ok(n.fps > 40 && n.fps < 70, `${n.fps}`); assert.deepEqual(turns(), [], 'taken once'); up();
});
test('a turn is one turn, and one note, when orientationchange comes first, and when the phone goes back before it is over', () => {
  at(340); pass(30000); turns(); tell(on, 'orientationchange'); pass(50); is(874, 402); tell(seen, 'resize'); tell(on, 'resize'); pass(300); assert.deepEqual(hooks, []); pass(100); assert.deepEqual(hooks, [[874, 340]]); pass(30000); let [n, ...more] = turns(); assert.deepEqual([n.from, n.found[0], more], [[402, 340], 874, []]);
  hooks.length = 0; is(402, 812); tell(on, 'resize'); pass(200); is(874, 402); tell(on, 'resize'); tell(on, 'orientationchange'); pass(3000); assert.deepEqual(hooks, [], 'as it was'); pass(30000); [n, ...more] = turns(); assert.deepEqual([n.found[0], more], [874, []]); up();
});
test('a page that hangs, or is no longer drawn, leaves that behind', () => {
  at(0); pass(30000); turns(); side(); pass(1000); const hung = kept['backtrack-turns']; pass(8000); kept['backtrack-turns'] = hung; pass(20000); let [n] = turns(); assert.ok(n.found && !n.left, 'no end'); up();
  at(0); pass(30000); turns(); side(); pass(400); frames = false; pass(30000); frames = true; [n] = turns(); assert.ok(n.fps < 5, `${n.fps}`); up();
  at(0); kept['backtrack-turns'] = 'nonsense'; pass(30000); assert.deepEqual(turns(), []); for(let i = 0; i < 30; i++){ side(); pass(600); up(); pass(600); } assert.ok(JSON.parse(kept['backtrack-turns']).length <= 12);
});
test('only iPhones and iPads are moved or noted', () => {
  at(0); pass(30000); turns(); navigator.standalone = undefined; delete navigator.standalone; side(); scrollY = 5000; visualViewport.scale = 2; pass(30000); finger(); assert.deepEqual([moved, line.said, turns()], [[], [], []]); assert.equal(hooks.length, 1, 'but a page still learns of the turn');
});
test('every page has it, offline too', () => {
  const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8'), pages = readdirSync(root).filter(f => f.endsWith('.html'));
  assert.ok(pages.length >= 9); for(const f of pages){ assert.ok(read(f).includes('<script type="module" src="js/steady.js"></script>'), f); assert.match(read(f), /<meta name="viewport" content="[^"]*initial-scale=1/, f); }
  assert.ok(read('sw.js').includes("'js/steady.js'"));
});
