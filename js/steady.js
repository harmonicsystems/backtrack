// What a turn of the phone can leave behind, put right. Every page has this; no settings.
// While iOS turns a page it works from the page as it was before. A page that changes its size or scrolls in that time can come out of it
// still counted as zoomed in, and iOS 27 can leave a Home Screen app scrolled past its edge by the status bar's height (62 px): then the
// picture and the touches no longer agree, and the app seems frozen. So what a page changes for a turn waits for turned(fn), and once the
// turn is over the zoom and the place are looked at, and for a few seconds more whenever something moves by itself (on iPhone and iPad only).
const QUIET = 350, LATE = 1000, MOST = 1500, WATCH = 6500, END = 4500;   // ms. QUIET without a word from the system and the turn is over; LATE while iOS hasn't said orientationchange, which comes near the end; MOST is the longest wait. WATCH: how long what moves by itself is still the turn's. END: the last look
const view = globalThis.visualViewport, root = document.documentElement, calls = [], edge = (at, all, seen) => Math.max(0, Math.min(at, all - seen)), off = (a, b = 0) => Math.abs(a - b) > 1;
const BAR = 150, now = () => performance.now(), ios = () => 'standalone' in navigator && !!view, broad = () => root.clientWidth;      // (innerWidth changes when someone zooms in)
let wide = broad(), told = wide, began = 0, until = 0, timer = 0, said = false, hand = false;      // said: orientationchange has come. hand: a finger since the last turn began
let y0 = scrollY, zoom = view ? view.scale : 1, young = now() + 2000;      // as they were before the turn. young: until then a page may have begun in the middle of one
const line = document.querySelector('meta[name=viewport]'), says = line?.content;
export const turned = fn => calls.push(fn);                           // fn(y) once the page has its new width; y: where it was scrolled to before

function right(){                                                     // put right what's wrong, and say where the page is then
  if(!ios() || root.clientHeight - view.height * view.scale > 150 || zoom > 1.01) return scrollY;      // the keyboard is up, and has moved the page on purpose; or someone has zoomed in
  const x = edge(scrollX, root.scrollWidth, innerWidth), y = y0 < 2 && !hand && scrollY < BAR ? 0 : edge(scrollY, root.scrollHeight, innerHeight);      // what was at the top goes back there when it's off by no more than the phone's bars
  const big = view.scale > 1.01, astray = off(scrollX, x) || off(scrollY, y) || off(view.offsetLeft) || off(view.offsetTop);
  if(big || astray) jot({ put:[...(note?.put || []), [Date.now() - (note?.at || 0), ...as()]].slice(0, 6) });
  if(big){ line.content = says + ',minimum-scale=1'; setTimeout(() => { line.content = says; }, 60); }   // iOS sets the zoom again when this line changes
  if(astray) scrollTo(x, y);
  return y;
}
const look = () => { if(!began && !hand) y0 = right(); };
function over(){
  began = 0; said = false; found(); right(); if(broad() !== told){ told = broad(); for(const fn of calls) fn(y0); }
  y0 = scrollY; setTimeout(look, 600); setTimeout(look, END);         // the height can follow the width late
}
function stir(){                                                      // something has moved
  if(began){ clearTimeout(timer); timer = setTimeout(over, Math.max(0, Math.min(said || !ios() ? QUIET : LATE, began + MOST - now()))); }
  else if(!hand && now() < until){ clearTimeout(timer); timer = setTimeout(look, QUIET); }
}
function turn(){
  if(!hand && now() < young){ zoom = 1; if(y0 < BAR) y0 = 0; }        // what it began with was the turn's
  begin(); wide = broad(); began = now(); until = began + WATCH; hand = false; stir();
}
const moved = () => broad() === wide ? stir() : turn(), still = () => !began && broad() === wide;      // a new width is a turn, whichever event tells of it: while a page is still loading, iOS sends no resize
addEventListener('resize', moved);
addEventListener('orientationchange', () => { said = true; turn(); });
document.addEventListener('visibilitychange', () => { if(!document.hidden){ said = true; turn(); } });      // it may have been turned meanwhile
addEventListener('scroll', () => { if(still() && (hand || now() > until)) y0 = scrollY; else moved(); }, { passive:true });
addEventListener('pointerdown', e => { if(navigator.standalone && !began) y0 = right(); hand = true; tap(e); }, { passive:true, capture:true });      // whatever moved a Home Screen app past its edge, and whenever: the next touch finds it back in its place
for(const t of ['wheel', 'keydown']) addEventListener(t, () => { hand = true; }, { passive:true, capture:true });
if(view){
  view.addEventListener('resize', () => { if(still()){ if(hand || view.scale < 1.01 || now() > until) zoom = view.scale; else { began = now(); said = true; } } moved(); });      // zoomed in and no finger did it: the turn's work, come late
  view.addEventListener('scroll', moved);
}

// The last turns, for the usage log (js/usage.js takes them along): how the phone left the page, what was put right, the frames a second
// after it and where the first touches landed. A page that hangs leaves a turn without an end. Kept in this browser; nothing is sent from here.
const KEEP = 'backtrack-turns', FRESH = 20000, read = () => { try{ return JSON.parse(localStorage.getItem(KEEP)) || []; }catch(e){ return []; } }, write = l => { try{ localStorage.setItem(KEEP, JSON.stringify(l.slice(-12))); }catch(e){} };
let note = null;
const as = () => [innerWidth, innerHeight, scrollX, scrollY, view.offsetLeft, view.offsetTop, view.scale].map(n => Math.round(n * 100) / 100);
const jot = d => { if(note && Date.now() - note.at < FRESH){ Object.assign(note, d); write([...read().filter(n => n.at !== note.at), note]); } };
function begin(){ if(ios() && broad() !== told && (!note || note.found)){ note = { at:Date.now(), page:location.pathname.split('/').pop() || 'index.html', from:[told, y0] }; jot({}); } }
function found(){
  const n = note; if(!n || n.found) return; let frames = 0; const count = () => { frames++; if(n === note && !n.left) requestAnimationFrame(count); };
  jot({ took:Date.now() - n.at, found:as() }); requestAnimationFrame(count); setTimeout(() => { if(n === note) jot({ left:as(), fps:Math.round(frames / END * 1000), ...(document.hidden ? { hidden:1 } : {}) }); }, END);
}
const tap = e => { if(note?.found && !(note.taps?.length > 5)) jot({ taps:[...(note.taps || []), [Math.round(e.clientX), Math.round(e.clientY), e.target?.closest?.('button,a,input,select,[id]')?.id || e.target?.tagName || '']] }); };
export function turns(){ const l = read(), old = n => Date.now() - n.at > FRESH; write(l.filter(n => !old(n))); return l.filter(old); }      // taken out of the store
