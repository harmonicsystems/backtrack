// Grain on the main circle (2026-12-04, David: "add grain to the main circle of the Home Screen to match the amount of
// tape effect … animated like visual noise"). It replaces the tape strip. A canvas inside the circle's disc (.pulse),
// so it swells with the beat, drawn from the five tape amounts:
//   hiss       = how many light specks (the noise itself),
//   saturation = how hard they are (contrast),
//   age        = dark specks, a darker edge, and now and then a dropout: a pale streak across the disc,
//   wow        = the whole grain breathing slowly (0.5 / 0.83 Hz, the sound's own rates),
//   flutter    = a fast shimmer in its strength (6.3 / 9.7 Hz).
// While the groove plays it is fresh noise about 24 times a second, like film; stopped (or under Reduce Motion)
// it holds one still frame. No sound, no settings: ui.js passes the spec, or null to clear it.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tau = 2 * Math.PI, FPS = 24, CELL = 2;                         // css px per grain cell
let cv = null, spec = null, key = '', raf = 0, t = 0, last = 0, lastDraw = 0, img = null, small = null, seed = 1;

const running = () => document.body.dataset.running === 'true';
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
// a theme colour as [r, g, b] (canvas parses any CSS colour)
const probe = document.createElement('canvas').getContext('2d');
function rgb(css){ probe.fillStyle = '#000'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }

function draw(){
  if(!cv || !spec) return;
  const W = cv.clientWidth; if(!W) return;
  const n = Math.max(24, Math.round(W / CELL));
  if(!small || small.width !== n){ small = document.createElement('canvas'); small.width = small.height = n; img = small.getContext('2d').createImageData(n, n); }
  const dpr = Math.min(2, devicePixelRatio || 1), px = Math.round(W * dpr);
  if(cv.width !== px){ cv.width = cv.height = px; }
  const cs = getComputedStyle(document.documentElement), light = rgb(cs.getPropertyValue('--bg').trim()), dark = rgb(cs.getPropertyValue('--text').trim());
  const s = spec, night = document.documentElement.dataset.theme === 'night';   // the text is the night's bright colour: softer specks
  // the strength now: wow breathes, flutter shimmers
  const sway = 1 + .35 * s.wow * (Math.sin(tau * .5 * t) + .5 * Math.sin(tau * .83 * t))
                 + .12 * s.flut * (Math.sin(tau * 6.3 * t) + .5 * Math.sin(tau * 9.7 * t));
  const pl = (.03 + .32 * s.hiss) * sway, pd = (.02 + .22 * s.age * s.age) * sway;   // chance a cell is a light / dark speck
  const hard = (.3 + .45 * s.sat) * (night ? .7 : 1);                                   // how opaque a speck can be
  // a dropout now and then with age: one pale streak, a few cells tall
  const drop = s.age > .05 && rnd() < .06 * s.age ? [Math.floor(rnd() * n), 1 + Math.floor(rnd() * 3 * s.age + 1)] : null;
  const d = img.data, c = (n - 1) / 2, R2 = c * c;
  for(let y = 0, i = 0; y < n; y++){
    const inDrop = drop && y >= drop[0] && y < drop[0] + drop[1];
    for(let x = 0; x < n; x++, i += 4){
      const dx = x - c, dy = y - c, e = (dx * dx + dy * dy) / R2;   // 0 at the centre, 1 at the edge
      if(e > 1){ d[i + 3] = 0; continue; }
      const r = rnd();
      let col = null, a = 0;
      if(inDrop){ col = light; a = .55 * (.5 + .5 * rnd()); }
      else if(r < pl){ col = light; a = hard * (.3 + .7 * rnd()); }
      else if(r < pl + pd * (1 + 1.5 * e * s.age)){ col = dark; a = hard * (.15 + .45 * rnd()); }   // age darkens the edge
      if(!col){ d[i + 3] = 0; continue; }
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = Math.min(255, a * 255);
    }
  }
  small.getContext('2d').putImageData(img, 0, 0);
  const g = cv.getContext('2d');
  g.clearRect(0, 0, px, px); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, px, px);
}
function frame(now){
  raf = 0;
  if(!spec) return;
  const go = running() && !reduced;
  if(go){ if(last) t += Math.min(.1, (now - last) / 1000); last = now; } else last = 0;
  if(!go || now - lastDraw >= 1000 / FPS - 2){ lastDraw = now; draw(); }
  if(go && !document.hidden && cv.clientWidth) raf = requestAnimationFrame(frame);   // hidden circle (the Desk): no loop; its ResizeObserver kicks it when it shows
}
const kick = () => { if(!raf) raf = requestAnimationFrame(frame); };

// spec: { where, hiss, wow, flut, sat, age } (0–1), or null to clear it
export function tapeGrain(canvas, s){
  if(!cv){
    cv = canvas;
    new MutationObserver(kick).observe(document.body, { attributes:true, attributeFilter:['data-running'] });
    new MutationObserver(kick).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
    document.addEventListener('visibilitychange', kick);
    new ResizeObserver(kick).observe(canvas);
  }
  const k = s ? JSON.stringify(s) : '';
  if(k === key) return;
  key = k; spec = s; cv.hidden = !s;
  if(!s) return;
  seed = 0x2545f491;
  kick();
}
