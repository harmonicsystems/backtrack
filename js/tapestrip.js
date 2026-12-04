// The tape strip on the main screen (2026-12-04, David: "a small bar of tape that runs with different levels of visual
// grain depending on the settings"). Shown while Tape is on (Groove): two reels and the tape between them, drawn from
// the five amounts: hiss = how many light grains, age = dark gaps (the dropouts) and a duller tape, saturation = a
// thicker tape, wow and flutter = the tape wavering up and down, slow and fast, at the effect's own rates. It runs
// while the groove plays (the reels turn, the grain travels from right to left, as tape passes a head) and stands
// still otherwise; under Reduce Motion it stays still. No sound, no settings: ui.js passes the spec.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const tau = 2 * Math.PI, SPEED = 28, LOOP = 1600;                   // px a second, and the length of the grain pattern before it repeats
let cv = null, spec = null, key = '', raf = 0, t = 0, last = 0, grain = null, gaps = null;

// a seeded field of grains and gaps along LOOP px of tape, rebuilt only when the amounts change
function field(s){
  let z = 0x2545f491;
  const rnd = () => { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; return (z >>> 0) / 4294967296; };
  const ng = Math.round(LOOP / 400 * (6 + 150 * s.hiss)), nd = Math.round(LOOP / 400 * 9 * s.age * s.age + (s.age > .05 ? 1 : 0));
  grain = Array.from({ length: ng }, () => [rnd() * LOOP, rnd(), .25 + rnd() * .6, rnd() < .2]);
  gaps = Array.from({ length: nd }, () => [rnd() * LOOP, 1 + rnd() * 3.5, .4 + rnd() * .5]);
}
const running = () => document.body.dataset.running === 'true';

function draw(){
  if(!cv || !spec) return;
  const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if(!W) return;
  if(cv.width !== Math.round(W * dpr)){ cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'), cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  const ink = v('--text'), muted = v('--text-muted'), bg = v('--bg');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const r = H / 2 - 1, cy = H / 2, x0 = r + 1, x1 = W - r - 1;
  // the reels: the wound tape (a dark pack), the hub and three spokes, turning while it plays
  for(const x of [x0, x1]){
    g.globalAlpha = .78 - .3 * spec.age; g.fillStyle = ink; g.beginPath(); g.arc(x, cy, r, 0, tau); g.fill();
    g.globalAlpha = 1; g.fillStyle = bg; g.beginPath(); g.arc(x, cy, r * .55, 0, tau); g.fill();
    g.strokeStyle = muted; g.lineWidth = 1.2; g.beginPath(); g.arc(x, cy, r * .2, 0, tau); g.stroke();
    const ang = -t * 2.2;   // turning anticlockwise: the tape runs right to left along the bottom
    g.beginPath();
    for(let k = 0; k < 3; k++){ const q = ang + k * tau / 3; g.moveTo(x + Math.cos(q) * r * .2, cy + Math.sin(q) * r * .2); g.lineTo(x + Math.cos(q) * r * .5, cy + Math.sin(q) * r * .5); }
    g.stroke();
  }
  // the tape: wow wanders slowly, flutter shivers (the same rates as the sound: 0.5 / 0.83 Hz, 6.3 / 9.7 Hz)

  const wob = s => spec.wow * 1.6 * (Math.sin(tau * .5 * t + s) + .5 * Math.sin(tau * .83 * t + 2 * s))
                 + spec.flut * .5 * (Math.sin(tau * 6.3 * t + 3 * s) + .5 * Math.sin(tau * 9.7 * t + s));
  const th = 3 + spec.sat * 2.5, by = cy + r - th / 2 - .5, cw = Math.sqrt(Math.max(0, r * r - (by - cy) * (by - cy))), a = x0 + cw, b = x1 - cw;   // the tape leaves the bottom of one reel for the bottom of the other
  g.save();
  g.beginPath();
  const N = 24;
  for(let i = 0; i <= N; i++){ const x = a + (b - a) * i / N, y = by - th / 2 + wob(i / N * 1.3) * Math.sin(Math.PI * i / N); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  for(let i = N; i >= 0; i--){ const x = a + (b - a) * i / N, y = by + th / 2 + wob(i / N * 1.3) * Math.sin(Math.PI * i / N); g.lineTo(x, y); }
  g.closePath();
  g.globalAlpha = .78 - .3 * spec.age; g.fillStyle = ink; g.fill();
  g.clip();
  // grain travels right to left with the tape; gaps are the dropouts
  const off = (t * SPEED) % LOOP;
  g.globalAlpha = 1;
  for(const [p, yy, al, big] of grain){
    const x = a + ((p - off) % LOOP + LOOP) % LOOP; if(x > b) continue;
    g.globalAlpha = al; g.fillStyle = bg; const s = big ? 1.5 : 1;
    g.fillRect(x, by - th / 2 + yy * th - s / 2 + wob((x - a) / (b - a) * 1.3) * Math.sin(Math.PI * (x - a) / (b - a)), s, s);
  }
  for(const [p, w, al] of gaps){
    const x = a + ((p - off) % LOOP + LOOP) % LOOP; if(x > b) continue;
    g.globalAlpha = al; g.fillStyle = bg; g.fillRect(x, 0, w, H);
  }
  g.restore();

}
function frame(now){
  raf = 0;
  if(!spec) return;
  const go = running() && !reduced;
  if(go){ if(last) t += Math.min(.1, (now - last) / 1000); last = now; } else last = 0;
  draw();
  if(go && !document.hidden) raf = requestAnimationFrame(frame);
}
const kick = () => { if(!raf) raf = requestAnimationFrame(frame); };

// spec: { where, hiss, wow, flut, sat, age } (0–1), or null to hide it
export function tapeStrip(canvas, s){
  if(!cv){
    cv = canvas;
    new MutationObserver(kick).observe(document.body, { attributes:true, attributeFilter:['data-running', 'data-theme'] });
    new MutationObserver(kick).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
    document.addEventListener('visibilitychange', kick);
  }
  const k = s ? JSON.stringify(s) : '';
  if(k === key) return;
  key = k; spec = s; cv.hidden = !s;
  if(!s) return;
  field(s);
  cv.setAttribute('aria-label', `Tape ${s.where === 'd' ? 'on the drone' : 'on the whole track'}: hiss ${Math.round(s.hiss * 100)}, wow ${Math.round(s.wow * 100)}, flutter ${Math.round(s.flut * 100)}, saturation ${Math.round(s.sat * 100)}, age ${Math.round(s.age * 100)}`);
  kick();
}
