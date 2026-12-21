// The output scope (Desk ▸ Output, and a row on the strip; 2026-12-21, David: "an audio waveform output widget so we
// can see the entirety … This particular EQ should not be editable: it is static and should be the source of auditory
// truth for any output"; he chose the Waveform of three mockups). Read only: it changes no sound.
//
// It reads the output EQ's analyser (outeq.js), the last node before the speakers: after the effects, Tape, the
// session fade and the Output EQ, so it draws what is heard. Nothing new is built in the audio graph.
//
// A page is 8 bars of the timeline (bars 0–7, 8–15 …), PAGE_COLS columns, each the loudest sample heard in its slice
// (linear, 1 = full scale) split by how its sound divides between low (< 250 Hz), mid and high (> 4 kHz). The page
// fills left to right under the playhead; to the right of it the previous page still shows, faded, so the whole
// 8 bars are always on screen and nothing scrolls (so it suits Reduce Motion). It reads while Groove plays with the
// Desk on, so opening the tab mid-song shows the page so far.
import { outAnalyser, ctx } from './audio.js';

export const PAGE_BARS = 8, PAGE_COLS = 240;
const LOW = 250, HIGH = 4000;

export function createScope(){
  let cur = new Float32Array(PAGE_COLS * 4), prev = new Float32Array(PAGE_COLS * 4);   // per column: peak, low, mid, high
  let page = null, col = -1, t0 = null, lastT = 0, time = null, freq = null;
  const st = { peak:0, clips:0, ms:[], col:-1, page:null };
  const reset = () => { cur.fill(0); prev.fill(0); page = null; col = -1; st.peak = 0; st.clips = 0; st.ms = []; };
  // w = clock.tl.at(heard position), session = clock.t0 (a new start begins clean). Returns true when a column changed.
  // Cheap: the analyser holds the last 8192 samples (~170 ms), so reading when the column moves or every 100 ms sees
  // every sample; the spectrum (for the colours) only when the column moves.
  let bins = null;
  function read(w, session){
    const an = outAnalyser();
    if(!an || !ctx || !w || w.bar < 0) return false;
    if(session !== t0){ t0 = session; reset(); lastT = 0; }
    const p = Math.floor(w.bar / PAGE_BARS), c = Math.min(PAGE_COLS - 1, Math.floor(((w.bar - p * PAGE_BARS) + w.frac) / PAGE_BARS * PAGE_COLS));
    const now = ctx.currentTime;
    if(p === page && c === col && now - lastT < .15) return false;
    if(p !== page){ if(page !== null && p === page + 1){ [prev, cur] = [cur, prev]; } else prev.fill(0); cur.fill(0); page = p; col = -1; st.peak = 0; }
    if(!time || time.length !== an.fftSize){ time = new Float32Array(an.fftSize); freq = new Float32Array(an.frequencyBinCount); bins = null; }
    an.getFloatTimeDomainData(time);
    const n = Math.max(128, Math.min(time.length, lastT ? Math.round((now - lastT) * ctx.sampleRate) : time.length)); lastT = now;
    let pk = 0, sq = 0;
    for(let i = time.length - n; i < time.length; i++){ const a = Math.abs(time[i]); if(a > pk) pk = a; sq += time[i] * time[i]; }
    if(pk >= 1) st.clips++;
    st.ms.push([now, sq / n]); while(st.ms.length && st.ms[0][0] < now - 3) st.ms.shift();
    if(pk > st.peak) st.peak = pk;
    if(c === col){ const j = c * 4; if(pk > cur[j]) cur[j] = pk; return false; }
    an.getFloatFrequencyData(freq);
    if(!bins){ const hz = ctx.sampleRate / an.fftSize; bins = [Math.ceil(LOW / hz), Math.ceil(HIGH / hz)]; }
    let lo = 0, mi = 0, hi = 0;
    for(let i = 1; i < freq.length; i++){ const e = Math.pow(10, freq[i] / 10); if(i < bins[0]) lo += e; else if(i < bins[1]) mi += e; else hi += e; }
    lo = Math.sqrt(lo); mi = Math.sqrt(mi); hi = Math.sqrt(hi); const sum = lo + mi + hi || 1;
    const from = col < 0 || c < col ? c : col + 1;   // fill any columns a slow frame skipped
    for(let k = from; k <= c; k++){ const j = k * 4; cur[j] = pk; cur[j + 1] = lo / sum; cur[j + 2] = mi / sum; cur[j + 3] = hi / sum; }
    col = c; st.col = c; st.page = p;
    return true;
  }
  // dB readouts: the loudest sample on this page, and the average (RMS) over the last 3 s
  const db = v => v > 1e-6 ? 20 * Math.log10(v) : -Infinity;
  const level = () => { if(!st.ms.length) return -Infinity; let s = 0; for(const m of st.ms) s += m[1]; return 10 * Math.log10(s / st.ms.length || 1e-12); };
  return { read, reset, page: () => page, cols: () => cur, prevCols: () => prev, state: () => ({ col, page, peak:db(st.peak), level:level(), clips:st.clips }) };
}

// The theme's colours, read once per theme (night mode, or the system's light/dark).
let pal = null, palKey = '';
function palette(){
  const k = (document.documentElement.dataset.theme || '') + matchMedia('(prefers-color-scheme: dark)').matches;
  if(pal && palKey === k) return pal;
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  palKey = k;
  return pal = { low:v('--primary-strong'), mid:v('--ch-bass'), high:v('--primary'), line:v('--border-color'), text:v('--text-muted'), head:v('--ch-beat'), bg:v('--surface') };
}

// One page on a canvas. labels: [{ col, text }] (the chords at their bars), small: no labels or bar lines.
export function drawScope(cv, scope, { labels = [], small = false, force = false } = {}){
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(r.width), H = Math.round(r.height); if(!W || !H) return;
  if(cv.width !== W * dpr || cv.height !== H * dpr){ cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext('2d'), P = palette(), { col, page } = scope.state();
  const top = small ? 1 : 16, mid = top + (H - top) / 2, half = (H - top) / 2 - 1, cw = W / PAGE_COLS;
  // Only the strip the playhead crossed is painted again (a whole repaint costs far more on a phone without a GPU
  // canvas); anything else (a new page, a resize, a theme, the labels) paints it all.
  const was = cv._sc, sig = W + 'x' + H + palKey + (small ? '' : labels.map(l => l.col + l.text).join());
  const part = !force && was && was.sig === sig && was.page === page && col >= was.col && col - was.col < PAGE_COLS / 4;
  cv._sc = { sig, page, col };
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.save();
  if(part){ const x0 = Math.max(0, Math.floor(was.col * cw) - 1), x1 = Math.min(W, Math.ceil((col + 1) * cw) + 3);
    if(x1 <= x0){ g.restore(); return; } g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip(); g.clearRect(x0, 0, x1 - x0, H); }
  else g.clearRect(0, 0, W, H);
  if(!small){
    g.strokeStyle = P.line; g.lineWidth = 1; g.font = '500 11px Inter, system-ui, sans-serif'; g.fillStyle = P.text; g.textBaseline = 'alphabetic';
    for(let b = 0; b < PAGE_BARS; b++){ const x = Math.round(b * W / PAGE_BARS) + .5; g.beginPath(); g.moveTo(x, top); g.lineTo(x, H); g.stroke(); }
    let right = -1;
    for(const l of labels){ const x = l.col * cw + 3; if(x < right) continue; g.fillText(l.text, x, 11); right = x + g.measureText(l.text).width + 6; }
  }
  const layer = (data, from, to, alpha) => {
    if(to < from) return;
    g.globalAlpha = alpha;
    for(const [k, color] of [[3, P.high], [2, P.mid], [1, P.low]]){
      g.fillStyle = color; g.beginPath();
      for(let i = from; i <= to; i++){ const j = i * 4, pk = Math.min(1, data[j]); if(!pk) continue;
        let s = 0; for(let q = 1; q <= k; q++) s += data[j + q];
        const h = Math.max(.5, pk * s * half); g.rect(i * cw, mid - h, Math.max(cw, 1), h * 2); }
      g.fill();
    }
    g.globalAlpha = 1;
  };
  layer(scope.cols(), 0, col, 1);
  layer(scope.prevCols(), col + 1, PAGE_COLS - 1, .3);
  if(col >= 0){ g.fillStyle = P.head; g.fillRect(Math.min(W - 2, (col + 1) * cw), top, 2, H - top); }
  g.restore();
}
