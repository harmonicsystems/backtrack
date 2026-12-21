// The pitch orb (Setup ▸ Drone ▸ Sing, 2026-12-20, David chose "Shimmer" from orb-lab.html): your voice as an orb that
// stays put and grows with your level; its edge ripples at the rate your voice beats against the nearest drone note,
// and goes still, a clean circle, when they agree. Nothing names the note unless you tap it (Sing shows it ~3 s).
// Never "sharp" or "flat", never red/green: the ripple is a beat rate, not a grade. Optional **colour by note** (off by
// default, kept on the phone): one hue per pitch class round the wheel (C red … E green … A♭ blue), blending between
// notes; it never says how close you are. Night is red only, so there the orb keeps the theme's colour.
// No DOM beyond the canvas it's handed, no settings, no Web Audio: sing.js feeds it { midi, level } and the drone's notes.

const KEY = 'backtrack-orb';
export const orbColour = () => { try{ return JSON.parse(localStorage.getItem(KEY) || '{}').colour === true; }catch(e){ return false; } };
export const setOrbColour = on => { try{ localStorage.setItem(KEY, JSON.stringify({ colour: !!on })); }catch(e){} };

// The drone note (any octave) nearest a voice at `m` (midi), from the drone's pitch classes.
export function nearestTone(m, pcs){
  let best = null;
  for(const pc of pcs){ const t = pc + 12 * Math.round((m - pc) / 12); if(best == null || Math.abs(m - t) < Math.abs(m - best)) best = t; }
  return best;
}
// How fast two pitches beat, in Hz, at A = a4 (midi on that A's grid).
export const beatHz = (m, t, a4) => Math.abs(a4 * (2 ** ((m - 69) / 12) - 2 ** ((t - 69) / 12)));

export function createOrb(canvas){
  const g = canvas.getContext('2d');
  let W = 0, H = 0, col = { p:'50,106,178' }, night = false, colour = orbColour();
  const o = { r:.3, a:.25, amp:0, ph:0, hue:25 };
  let prev = 0;
  function size(){
    const d = devicePixelRatio || 1; W = canvas.clientWidth; H = canvas.clientHeight;
    if(!W || !H) return;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
  }
  function theme(){                                              // the theme's --primary, read through a probe (custom properties read back as text)
    const e = document.createElement('i'); canvas.parentNode.append(e); e.style.color = 'var(--primary)';
    const m = getComputedStyle(e).color.match(/[\d.]+/g); if(m) col.p = m.slice(0, 3).join(','); e.remove();
    night = document.documentElement.dataset.theme === 'night';
  }
  new ResizeObserver(size).observe(canvas); size(); theme();
  // One frame. v = { midi (null when not singing), level 0–1 }, pcs = the drone's pitch classes, a4 = the tuning.
  function frame(now, v, pcs, a4){
    if(!W || !H){ size(); if(!W || !H) return; }
    const dt = prev ? Math.min(.1, (now - prev) / 1000) : 0; prev = now;
    const k = tau => 1 - Math.exp(-dt / tau), on = v && v.midi != null;
    let beat = 0;
    if(on){
      o.hue += ((((25 + 30 * v.midi - o.hue) % 360) + 540) % 360 - 180) * k(.15);
      const t = pcs && pcs.length ? nearestTone(v.midi, pcs) : null;
      if(t != null) beat = beatHz(v.midi, t, a4);
    }
    o.r += ((on ? .5 + .5 * v.level : .3) - o.r) * k(on ? .1 : .5);
    o.a += ((on ? .9 : .25) - o.a) * k(on ? .08 : .6);
    o.amp += ((on ? Math.min(1, beat / 5) : 0) - o.amp) * k(.15);
    o.ph += 2 * Math.PI * Math.min(beat, 12) * dt;
    g.clearRect(0, 0, W, H);
    const R = Math.min(W, H) * .48 * o.r, x = W / 2, y = H / 2;
    g.beginPath();
    for(let i = 0; i <= 96; i++){
      const th = i / 96 * 2 * Math.PI, r = R * (1 + o.amp * (.07 * Math.sin(6 * th + o.ph) + .035 * Math.sin(3 * th - o.ph * .5)));
      g[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(th), y + r * Math.sin(th));
    }
    const hue = ((o.hue % 360) + 360) % 360;
    const c = a => colour && !night ? `oklch(.64 .12 ${hue} / ${a})` : `rgba(${col.p},${a})`;   // muted on purpose
    const gr = g.createRadialGradient(x, y - R * .15, R * .05, x, y, R * 1.08);
    gr.addColorStop(0, c(1)); gr.addColorStop(.7, c(.8)); gr.addColorStop(1, c(.13));
    g.globalAlpha = o.a; g.fillStyle = gr; g.shadowColor = c(1); g.shadowBlur = R * .5; g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
  }
  return {
    frame, theme, size,
    get colour(){ return colour; },
    set colour(on){ colour = !!on; setOrbColour(colour); },
    rest(){ prev = 0; },                                         // after a gap, don't jump
  };
}
