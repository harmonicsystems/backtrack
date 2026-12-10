// Live spectrograms: what an analyser hears, scrolling right to left on a note axis (log frequency: an octave is the
// same height everywhere), brighter where it's louder. Tune draws one behind your pitch line from the mic; Groove's
// View ▸ Spectrogram draws one of the app's own output from the output EQ's analyser. Light on purpose: the browser's
// own FFT (getFloatFrequencyData) at most 30 times a second, one column of pixels written per read into a small
// ring canvas, and each frame one or two scaled drawImage calls. Nothing allocates per frame. No DOM, no settings.
const RATE = 30;                                   // columns a second
const DECAY = 6, RANGE = 54, FLOOR = -62;          // the brightest level falls 6 dB/s; 54 dB below it is dark; silence never brightens past −62

// lo, hi: the midi range kept (69 = A4); rps: rows a semitone; seconds: how much history is kept.
export function createSpectro({ lo, hi, rps = 3, seconds = 16 }){
  const R = Math.round((hi - lo) * rps), C = Math.ceil(seconds * RATE) + 2;
  const cv = document.createElement('canvas'); cv.width = C; cv.height = R;
  const cg = cv.getContext('2d'), col = cg.createImageData(1, R), lv = new Uint8Array(C * R), tmp = new Uint8Array(R);
  const b0 = new Float32Array(R), b1 = new Float32Array(R), dbs = new Float32Array(R);
  let head = 0, count = 0, lastT = -1, mapKey = '', fbuf = null, peak = FLOOR, rgb = [50, 106, 178];

  // which FFT bins each row covers (fractional), for this rate, size and tuning
  function mapFor(an, a4){
    const k = an.context.sampleRate + '/' + an.fftSize + '/' + a4; if(k === mapKey) return; mapKey = k;
    const hz = an.context.sampleRate / an.fftSize, f = m => a4 * Math.pow(2, (m - 69) / 12) / hz;
    for(let r = 0; r < R; r++){ const m = hi - (r + .5) / rps; b0[r] = f(m - .5 / rps); b1[r] = f(m + .5 / rps); }
    if(!fbuf || fbuf.length !== an.frequencyBinCount) fbuf = new Float32Array(an.frequencyBinCount);
  }
  function paint(i){                               // column i of the ring, from its levels, in the current colour
    const d = col.data, o = i * R;
    for(let r = 0; r < R; r++){ const q = r * 4; d[q] = rgb[0]; d[q + 1] = rgb[1]; d[q + 2] = rgb[2]; d[q + 3] = lv[o + r]; }
    cg.putImageData(col, i, 0);
  }
  function put(src){ lv.set(src, head * R); paint(head); head = (head + 1) % C; if(count < C) count++; }

  const S = {
    // Read the analyser (at most RATE times a second). now: seconds on the clock draw() is given.
    push(an, now, a4 = 440){
      if(!an || (lastT >= 0 && now - lastT < 1 / RATE - 1e-4)) return;
      mapFor(an, a4); an.getFloatFrequencyData(fbuf);
      const n = fbuf.length; let top = -Infinity;
      for(let r = 0; r < R; r++){
        const a = b0[r], b = b1[r]; let db;
        if(b - a < 1){                             // narrower than a bin: interpolate between the two nearest
          const x = (a + b) / 2, i = Math.min(n - 2, Math.floor(x)), t = x - i;
          db = i < 0 ? -200 : fbuf[i] + (fbuf[i + 1] - fbuf[i]) * t;
        } else {                                   // wider: the loudest bin in it
          db = -Infinity; for(let i = Math.ceil(a), e = Math.min(n - 1, Math.floor(b)); i <= e; i++) if(fbuf[i] > db) db = fbuf[i];
        }
        if(!(db > -200)) db = -200;
        if(db > top) top = db;
        dbs[r] = db;
      }
      const dt = lastT < 0 ? 0 : Math.min(1, now - lastT);
      peak = Math.max(FLOOR, top, peak - DECAY * dt);
      const base = peak - RANGE;
      for(let r = 0; r < R; r++){ const v = (dbs[r] - base) / RANGE; tmp[r] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(255 * Math.pow(v, 1.6)); }
      // columns stay on a grid of 1/RATE s; a gap (a frame or two dropped) repeats this column, a long one leaves dark
      let k = lastT < 0 ? 1 : Math.round((now - lastT) * RATE);
      if(k > RATE){ lv.fill(0); for(let i = 0; i < C; i++) paint(i); count = 0; k = 1; lastT = -1; }
      for(let j = 0; j < k; j++) put(tmp);
      lastT = lastT < 0 ? now : lastT + k / RATE;
    },
    // Draw the history into g's box (x, y, w, h) so its right edge is `now`: `seconds` across, midi mLo…mHi up the box.
    draw(g, x, y, w, h, now, mLo, mHi, seconds, alpha = 1){
      if(!count || lastT < 0 || w <= 0 || h <= 0) return;
      const pps = w / seconds, cw = pps / RATE, k = Math.min(count, Math.ceil(seconds * RATE) + 2);
      // rows of the store for the window (clamped to what's kept, with the box shrunk to match)
      let top = Math.max(lo, Math.min(hi, mHi)), bot = Math.max(lo, Math.min(hi, mLo)); if(top <= bot) return;
      const sy = (hi - top) * rps, sh = (top - bot) * rps, ky = h / (mHi - mLo), dy = y + (mHi - top) * ky, dh = (top - bot) * ky;
      const end = x + w - (now - lastT) * pps + cw;          // the right edge of the newest column
      const s = (head - k + C) % C, n1 = Math.min(k, C - s), n2 = k - n1;
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.globalAlpha = alpha; g.imageSmoothingEnabled = true;
      g.drawImage(cv, s, sy, n1, sh, end - k * cw, dy, n1 * cw, dh);
      if(n2) g.drawImage(cv, 0, sy, n2, sh, end - n2 * cw, dy, n2 * cw, dh);
      g.restore();
    },
    // The colour (any CSS colour); the history is repainted in it (night mode, light/dark).
    color(css){
      const t = document.createElement('canvas').getContext('2d'); t.fillStyle = '#000'; t.fillStyle = css || '#326AB2';
      const v = t.fillStyle, m = /^#([0-9a-f]{6})$/i.exec(v), q = /rgba?\(([^)]+)\)/.exec(v);
      const c = m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : q ? q[1].split(',').slice(0, 3).map(Number) : rgb;
      if(c.join() === rgb.join()) return; rgb = c;
      for(let i = 0; i < C; i++) paint(i);
    },
    clear(){ lv.fill(0); cg.clearRect(0, 0, C, R); head = count = 0; lastT = -1; peak = FLOOR; },
    get live(){ return count > 0; },
  };
  return S;
}
