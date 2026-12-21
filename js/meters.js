// The Output tab's other two pictures (2026-12-21, David: "Can we have options B and C added? I want to be able to
// switch between the three visuals quickly!"), beside scope.js's waveform. Read only: they change no sound.
//
// Meters: left and right from the output EQ's stereo tap (outeq.js stereo(), built only while Meters is chosen):
// each side's peak and its average (RMS over 300 ms), the loudness in LUFS (momentary, 400 ms, and since play:
// BS.1770's gated mean, from the K-weighted pair), an estimate of the true peak (four points between each two samples),
// how alike the two sides are (correlation, +1 = the same in both), and the momentary loudness over the waveform's
// 8-bar page.
//
// Keys: the output's spectrum (the same mono analyser as the waveform) folded onto a piano keyboard, C1 to C7, one
// level per semitone at the tuning's A, the loudest notes named, and how the sound splits between low, mid and high.
import { outAnalyser, outStereo, ctx } from './audio.js';
import { PAGE_BARS, PAGE_COLS } from './scope.js';

const db = v => v > 1e-9 ? 20 * Math.log10(v) : -Infinity;
const lufs = ms => ms > 1e-12 ? -0.691 + 10 * Math.log10(ms) : -Infinity;

export function createMeters(){
  let bufs = null, t0 = null, lastT = 0, page = null, col = -1;
  const hist = new Float32Array(PAGE_COLS).fill(NaN), prevHist = new Float32Array(PAGE_COLS).fill(NaN);
  const s = { pk:[0, 0], hold:[0, 0], holdT:[0, 0], rms:[0, 0], tp:0, mom:-Infinity, int:-Infinity, corr:null, live:false };
  let sub = [], acc = { e:0, n:0 }, blocks = [], ll = 0, rr = 0, lr = 0, ms = [[], []], intT = 0;
  const reset = () => { s.pk = [0, 0]; s.hold = [0, 0]; s.rms = [0, 0]; s.tp = 0; s.mom = s.int = -Infinity; s.corr = null;
    sub = []; acc = { e:0, n:0 }; blocks = []; ll = rr = lr = 0; ms = [[], []]; hist.fill(NaN); prevHist.fill(NaN); page = null; col = -1; };
  // a true-peak estimate: the samples, and three points between each two on a Catmull-Rom curve (4× oversampling, close)
  const truePeak = (x, from) => { let m = 0;
    for(let i = Math.max(1, from); i < x.length - 2; i++){ const a = x[i - 1], b = x[i], c = x[i + 1], d = x[i + 2];
      const ab = Math.abs(b); if(ab > m) m = ab;
      if(ab < m * .7 && Math.abs(c) < m * .7) continue;
      for(const t of [.25, .5, .75]){ const t2 = t * t, t3 = t2 * t;
        const v = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
        if(Math.abs(v) > m) m = Math.abs(v); } }
    return m; };
  // per frame while playing and Meters is chosen. Returns true when the readings moved.
  function read(w, session){
    const st = outStereo(true);
    if(!st || !ctx || !w) return false;
    if(session !== t0){ t0 = session; reset(); lastT = 0; }
    const now = ctx.currentTime, sr = ctx.sampleRate, N = st.L.fftSize;
    if(!bufs || bufs[0].length !== N) bufs = [0, 1, 2, 3].map(() => new Float32Array(N));
    const dt = lastT ? now - lastT : .05; if(lastT && dt <= 0) return false; lastT = now;
    const n = Math.max(64, Math.min(N, Math.round(dt * sr))), from = N - n;
    st.L.getFloatTimeDomainData(bufs[0]); st.R.getFloatTimeDomainData(bufs[1]); st.KL.getFloatTimeDomainData(bufs[2]); st.KR.getFloatTimeDomainData(bufs[3]);
    const [L, R, KL, KR] = bufs;
    let pl = 0, pr = 0, sl = 0, sr2 = 0, ek = 0, xl = 0, xr = 0, xlr = 0;
    for(let i = from; i < N; i++){ const l = L[i], r = R[i];
      const al = l < 0 ? -l : l, ar = r < 0 ? -r : r; if(al > pl) pl = al; if(ar > pr) pr = ar;
      sl += l * l; sr2 += r * r; xlr += l * r; ek += KL[i] * KL[i] + KR[i] * KR[i]; }
    xl = sl; xr = sr2;
    const tp = Math.max(truePeak(L, from), truePeak(R, from)); if(tp > s.tp) s.tp = tp;
    // peaks fall 20 dB a second; the hold marks the loudest of the last 2 s
    const fall = Math.pow(10, -20 * dt / 20);
    for(const [k, p] of [[0, pl], [1, pr]]){ s.pk[k] = Math.max(p, s.pk[k] * fall);
      if(p >= s.hold[k] || now - s.holdT[k] > 2){ s.hold[k] = p; s.holdT[k] = now; }
      ms[k].push([now, (k ? sr2 : sl) / n]); while(ms[k][0][0] < now - .3) ms[k].shift();
      s.rms[k] = Math.sqrt(ms[k].reduce((a, m) => a + m[1], 0) / ms[k].length); }
    // left–right: a running correlation over about half a second
    const keep = Math.exp(-dt / .5); ll = ll * keep + xl; rr = rr * keep + xr; lr = lr * keep + xlr;
    s.corr = ll > 1e-9 && rr > 1e-9 ? lr / Math.sqrt(ll * rr) : null;
    // loudness: 100 ms sub-blocks; momentary = the last four (400 ms); since play = BS.1770's gated mean of those blocks
    acc.e += ek; acc.n += n;
    while(acc.n >= sr * .1){ sub.push(acc.e / acc.n); acc = { e:0, n:0 }; if(sub.length > 4) sub.shift(); if(sub.length === 4) blocks.push(sub.reduce((a, b) => a + b) / 4); }
    if(sub.length) s.mom = lufs(sub.reduce((a, b) => a + b) / sub.length);
    if(now - intT > .5 && blocks.length){ intT = now;
      const abs = blocks.filter(b => lufs(b) > -70); if(abs.length){ const g = abs.reduce((a, b) => a + b) / abs.length, rel = lufs(g) - 10;
        const kept = abs.filter(b => lufs(b) > rel); s.int = kept.length ? lufs(kept.reduce((a, b) => a + b) / kept.length) : -Infinity; } }
    s.live = true;
    // the page's loudness line, on the waveform's 8 bars
    if(w.bar >= 0){ const p = Math.floor(w.bar / PAGE_BARS), c = Math.min(PAGE_COLS - 1, Math.floor(((w.bar - p * PAGE_BARS) + w.frac) / PAGE_BARS * PAGE_COLS));
      if(p !== page){ if(page !== null && p === page + 1) prevHist.set(hist); else prevHist.fill(NaN); hist.fill(NaN); page = p; col = -1; }
      const from2 = col < 0 || c < col ? c : col + 1; for(let k = from2; k <= c; k++) hist[k] = s.mom; col = c; }
    return true;
  }
  const off = () => outStereo(false);
  return { read, reset, off, state: () => ({ ...s, pkDb:s.pk.map(db), holdDb:s.hold.map(db), rmsDb:s.rms.map(db), tpDb:db(s.tp), col, page }), hist: () => hist, prevHist: () => prevHist };
}

// The spectrum on the keys: a level per semitone from C1 to C7, read from the mono analyser when drawn.
export const KEYLO = 24, KEYHI = 96;
const BLACK = [1, 3, 6, 8, 10];
const isBlack = m => BLACK.includes(((m % 12) + 12) % 12);
export function createKeys(){
  const lv = new Float32Array(KEYHI - KEYLO + 1).fill(-Infinity);
  const st = { live:false, low:0, mid:0, high:0, top:[] };
  let freq = null, map = null, mapKey = '', nread = 0;
  function read(a4 = 440){
    const an = outAnalyser(); if(!an || !ctx) return false;
    if(!freq || freq.length !== an.frequencyBinCount) freq = new Float32Array(an.frequencyBinCount);
    an.getFloatFrequencyData(freq);
    const hz = ctx.sampleRate / an.fftSize, k = a4 + '|' + hz;
    if(k !== mapKey){ mapKey = k; map = [];
      for(let m = KEYLO; m <= KEYHI; m++){ const f = a4 * Math.pow(2, (m - 69) / 12);
        map.push([Math.max(1, Math.floor(f * Math.pow(2, -1 / 24) / hz)), Math.max(1, Math.ceil(f * Math.pow(2, 1 / 24) / hz)), f / hz]); } }
    map.forEach(([a, b, c], i) => { let v = -Infinity;
      if(b - a < 2){ const j = Math.floor(c), t = c - j; v = freq[j] * (1 - t) + freq[j + 1] * t; }   // a low note: between two bins
      else for(let j = a; j < b; j++) if(freq[j] > v) v = freq[j];
      lv[i] = v; });
    if(!(nread++ % 3)){   // the balance (a power sum over every bin) three times a second is plenty for a number
      let lo = 0, mi = 0, hi = 0; const b1 = Math.ceil(250 / hz), b2 = Math.ceil(4000 / hz);
      for(let i = 1; i < freq.length; i++){ const v = freq[i]; if(v < -110) continue; const e = Math.exp(v * .2302585); if(i < b1) lo += e; else if(i < b2) mi += e; else hi += e; }
      const sum = lo + mi + hi || 1; st.low = lo / sum; st.mid = mi / sum; st.high = hi / sum; }
    // the loudest notes: semitones louder than both neighbours, within 30 dB of the loudest, at most five
    const mx = Math.max(...lv), peaks = [];
    for(let i = 0; i < lv.length; i++){ const v = lv[i]; if(v < -75 || v < mx - 30) continue;
      if((i === 0 || v >= lv[i - 1]) && (i === lv.length - 1 || v > lv[i + 1])) peaks.push([KEYLO + i, v]); }
    st.top = peaks.sort((x, y) => y[1] - x[1]).slice(0, 5);
    st.live = true; return true;
  }
  return { read, levels: () => lv, state: () => st };
}

// ---- drawing ----
let pal = null, palKey = '';
function palette(){
  const k = (document.documentElement.dataset.theme || '') + matchMedia('(prefers-color-scheme: dark)').matches;
  if(pal && palKey === k) return pal;
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  palKey = k;
  return pal = { low:v('--primary-strong'), mid:v('--ch-bass'), high:v('--primary'), line:v('--border-color'), text:v('--text-muted'), ink:v('--text'), hot:v('--ch-beat'), bg:v('--bg'), surface:v('--surface') };
}
function prep(cv){
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width), H = Math.round(r.height);
  if(!W || !H) return null;
  if(cv.width !== W * dpr || cv.height !== H * dpr){ cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  return { g, W, H, P:palette() };
}
const FLOOR = -60, dbX = (v, x0, w) => x0 + w * Math.max(0, Math.min(1, (v - FLOOR) / -FLOOR));

// The two sides as bars: average solid, peak lighter, the hold a tick (the beat's colour at full scale).
export function drawMeters(cv, m, { small = false } = {}){
  const c = prep(cv); if(!c) return; const { g, W, H, P } = c, s = m.state();
  const lab = small ? 0 : 16, x0 = lab, w = W - lab - 2, top = small ? 2 : 4, scale = small ? 0 : 14;
  const rowH = (H - top - scale - (small ? 2 : 6)) / 2;
  g.font = '500 11px Inter, system-ui, sans-serif'; g.textBaseline = 'middle';
  for(let k = 0; k < 2; k++){
    const y = top + k * (rowH + (small ? 2 : 6)), h = rowH;
    if(!small){ g.fillStyle = P.text; g.fillText(k ? 'R' : 'L', 2, y + h / 2); }
    g.fillStyle = P.line; g.globalAlpha = .35; g.fillRect(x0, y, w, h); g.globalAlpha = 1;
    if(!s.live) continue;
    const xp = dbX(s.pkDb[k], x0, w), xr = dbX(s.rmsDb[k], x0, w), xh = dbX(s.holdDb[k], x0, w);
    g.fillStyle = P.high; g.globalAlpha = .4; g.fillRect(x0, y, xp - x0, h); g.globalAlpha = 1;
    g.fillStyle = P.low; g.fillRect(x0, y, xr - x0, h);
    g.fillStyle = s.holdDb[k] > -0.1 ? P.hot : P.ink; g.fillRect(Math.min(x0 + w - 2, xh - 1), y, 2, h);
  }
  if(!small){ g.fillStyle = P.text; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for(const d of [-48, -24, -12, -6, 0]){ const x = dbX(d, x0, w); g.fillRect(x - .5, H - scale - 2, 1, 3); g.fillText(d ? String(d).replace('-', '−') : '0', Math.min(W - 6, Math.max(x0 + 8, x)), H - 2); }
    g.textAlign = 'start'; }
}

// The page's momentary loudness as a line (−40 to 0 LUFS), the page before faint to the right, as the waveform does.
export function drawLoud(cv, m){
  const c = prep(cv); if(!c) return; const { g, W, H, P } = c, { col } = m.state();
  const y = v => 2 + (H - 4) * Math.max(0, Math.min(1, v / -40)), cw = W / PAGE_COLS;
  g.strokeStyle = P.line; g.lineWidth = 1; g.font = '500 10px Inter, system-ui, sans-serif'; g.fillStyle = P.text; g.textBaseline = 'middle';
  for(const v of [-10, -20, -30]){ const yy = Math.round(y(v)) + .5; g.beginPath(); g.moveTo(26, yy); g.lineTo(W, yy); g.stroke(); g.fillText(String(v).replace('-', '−'), 2, yy); }
  for(let b = 1; b < PAGE_BARS; b++){ const x = Math.round(b * W / PAGE_BARS) + .5; g.globalAlpha = .5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.globalAlpha = 1; }
  const line = (data, a, b, alpha) => { g.globalAlpha = alpha; g.strokeStyle = P.low; g.lineWidth = 2; g.beginPath(); let pen = false;
    for(let i = a; i <= b; i++){ const v = data[i]; if(!(v > -70)){ pen = false; continue; } const x = (i + .5) * cw; if(pen) g.lineTo(x, y(v)); else { g.moveTo(x, y(v)); pen = true; } }
    g.stroke(); g.globalAlpha = 1; };
  line(m.hist(), 0, col, 1); line(m.prevHist(), col + 1, PAGE_COLS - 1, .3);
  if(col >= 0){ g.fillStyle = P.hot; g.fillRect(Math.min(W - 2, (col + 1) * cw), 0, 2, H); }
}

// The keyboard's geometry, C1 to C7: white keys equal, a black key on the line between its two white neighbours.
const WHITES = (() => { let n = 0; for(let m = KEYLO; m <= KEYHI; m++) if(!isBlack(m)) n++; return n; })();
const KX = (() => { const t = []; let n = 0; for(let m = KEYLO; m <= KEYHI; m++){ t.push(isBlack(m) ? n : n + .5); if(!isBlack(m)) n++; } return t; })();
const keyX = (m, ww) => KX[m - KEYLO] * ww;
export const noteName = (m, pcName) => pcName(m % 12) + (Math.floor(m / 12) - 1);

export function drawKeys(cv, k, { small = false, pcName = null } = {}){
  const c = prep(cv); if(!c) return; const { g, W, H, P } = c, st = k.state(), lv = k.levels();
  const ww = W / WHITES, kh = small ? 0 : Math.min(46, H * .3), sh = H - kh - (small ? 0 : 16), sy = small ? 0 : 16;
  const lvl = v => Math.max(0, Math.min(1, (v + 100) / 80));   // −100 … −20 dBFS
  const col = m => m < 60 ? P.low : P.mid;   // 250 Hz is just under middle C; 4 kHz (high) is past C7, so high shows only in the balance
  // octave lines and C names
  if(!small){ g.strokeStyle = P.line; g.lineWidth = 1; g.font = '500 10px Inter, system-ui, sans-serif'; g.fillStyle = P.text; g.textBaseline = 'alphabetic';
    for(let m = KEYLO; m <= KEYHI; m += 12){ const x = Math.round(keyX(m, ww) - ww / 2) + .5; g.globalAlpha = .5; g.beginPath(); g.moveTo(x, sy); g.lineTo(x, sy + sh); g.stroke(); g.globalAlpha = 1; } }
  if(st.live){
    const bw = Math.max(1, ww * .5);
    for(const [c, black] of [[P.low, false], [P.low, true], [P.mid, false], [P.mid, true]]){
      g.fillStyle = c; g.globalAlpha = black ? .7 : 1; g.beginPath();
      for(let i = 0; i < lv.length; i++){ const m = KEYLO + i; if(col(m) !== c || isBlack(m) !== black) continue; const h = lvl(lv[i]) * sh; if(h < .5) continue;
        g.rect(keyX(m, ww) - bw / 2, sy + sh - h, bw, h); }
      g.fill(); }
    g.globalAlpha = 1;
  }
  if(small) return;
  // the keyboard, drawn once per size and theme and copied in; then a key lights where its note is loud
  const ky = H - kh, dpr = cv.width / W, kk = W + 'x' + kh + palKey + dpr;
  if(!cv._kb || cv._kb.k !== kk){ const o = document.createElement('canvas'); o.width = cv.width; o.height = Math.ceil(kh * dpr); const q = o.getContext('2d'); q.scale(dpr, dpr);
    for(let m = KEYLO; m <= KEYHI; m++){ if(isBlack(m)) continue; const x = keyX(m, ww) - ww / 2;
      q.fillStyle = P.surface; q.fillRect(x, 0, ww, kh); q.strokeStyle = P.line; q.strokeRect(x + .5, .5, ww - 1, kh - 1); }
    for(let m = KEYLO; m <= KEYHI; m++){ if(!isBlack(m)) continue; const bw = ww * .62; q.fillStyle = P.ink; q.globalAlpha = .85; q.fillRect(keyX(m, ww) - bw / 2, 0, bw, kh * .6); q.globalAlpha = 1; }
    q.fillStyle = P.text; q.font = '500 10px Inter, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'alphabetic';
    for(let m = KEYLO; m <= KEYHI; m += 12) q.fillText('C' + (m / 12 - 1), Math.min(W - 8, Math.max(8, keyX(m, ww))), kh - 3);
    cv._kb = { k:kk, img:o }; }
  g.drawImage(cv._kb.img, 0, ky, W, kh);
  if(st.live) for(let m = KEYLO; m <= KEYHI; m++){ const a = lvl(lv[m - KEYLO]); if(a < .45) continue;
    const b = isBlack(m), w = b ? ww * .62 : ww * .8; g.fillStyle = col(m); g.globalAlpha = Math.min(1, (a - .45) * 2.5);
    g.fillRect(keyX(m, ww) - w / 2, b ? ky + kh * .6 - 5 : ky + kh - 18, w, 4); }
  g.globalAlpha = 1;
  // the loudest notes named above their bars
  if(st.live && pcName){ g.font = '600 11px Inter, system-ui, sans-serif'; g.fillStyle = P.ink; const used = [];
    for(const [m, v] of st.top){ const x = keyX(m, ww), y = Math.max(11, sy + sh - lvl(v) * sh - 4), t = noteName(m, pcName), tw = g.measureText(t).width;
      if(used.some(u => Math.abs(u[0] - x) < (tw + u[1]) / 2 + 3 && Math.abs(u[2] - y) < 12)) continue;
      used.push([x, tw, y]); g.fillText(t, Math.min(W - tw / 2, Math.max(tw / 2, x)), y); } }
  g.textAlign = 'start';
}
