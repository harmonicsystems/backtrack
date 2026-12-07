// Sync (2026-12-06, David: "two players, one groove"): two devices play one groove in time without talking to each
// other. Nothing is sent. Bar 0 is today's midnight (UTC) and the tempo and setup come from the shared link, so both
// devices know where every bar line falls on the wall clock, which iOS and macOS keep set from Apple's time servers.
// Each device works out which audio-clock time its speaker sounds at a wall-clock instant (the output timestamp, plus
// any latency the browser reports beyond it) and puts its bar lines there. What's left (a speaker's own delay, a
// clock a few ms off) is the Nudge, set by ear. The scheduler keeps re-measuring, so the audio clock can't drift away.
import { ctx } from './audio.js';

const DAY = 864e5, N = 40;
const offs = [];   // recent measurements: the audio-clock time heard at the epoch (seconds), one per scheduler pass

// Start of a synced session: today's midnight UTC (fixed for the session, so a session crossing midnight keeps going;
// two devices starting on either side of it would land on different grids).
export function syncBegin(){ offs.length = 0; const now = Date.now(); const epoch = now - now % DAY; syncSample(epoch); return epoch; }

// One measurement. ctx time of the sound heard at a performance.now() instant, against the wall clock at that instant.
export function syncSample(epoch){
  if(!ctx || ctx.state !== 'running') return;
  const pn = performance.now(), wall = Date.now(), rep = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
  let heard;
  try{
    const o = ctx.getOutputTimestamp && ctx.getOutputTimestamp();
    if(o && o.performanceTime > 0 && o.contextTime > 0 && pn - o.performanceTime < 500){
      const at = o.contextTime + (pn - o.performanceTime) / 1000;        // heard now, as the timestamp has it
      const gap = ctx.currentTime - at;                                    // how far the graph runs ahead of that
      heard = at - Math.max(0, rep - gap);                                 // (a browser reporting more latency than that: take it)
    }
  }catch(e){}
  if(heard == null) heard = ctx.currentTime - rep;
  offs.push(heard - (wall - epoch) / 1000); if(offs.length > N) offs.shift();
}
export function syncKeep(n){ if(offs.length > n) offs.splice(0, offs.length - n); }
// The audio-clock time of the epoch's heard line: the median of the recent measurements.
export function syncOffset(){
  if(!offs.length) return null;
  const s = [...offs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// Nudge choices (ms): fine near zero, coarser out to a Bluetooth speaker's delay.
export const NUDGES = (() => { const a = []; for(let v = -400; v <= 400; v += Math.abs(v) < 40 ? 2 : 10) a.push(v); return a; })();
