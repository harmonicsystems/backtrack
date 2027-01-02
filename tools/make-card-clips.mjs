// The Gap's spoken questions (js/cards.js) as clips: audio/cards/<id>.mp3, 24 kHz mono, trimmed at both ends, all about as
// loud as each other (-16 LUFS, peaks under -1.7 dBFS).
//   node tools/make-card-clips.mjs                 the questions that have no clip yet, in the stand-in voice: SVOX Pico,
//                                                  en-US (Apache 2.0; on Debian and Ubuntu: apt install libttspico-utils)
//   node tools/make-card-clips.mjs late take.m4a   one question from a recording: your own voice
// Needs ffmpeg. A phone keeps what it has fetched from /audio/ (sw.js), so after replacing a clip bump AUDIO there.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DECK } from '../js/cards.js';

const DIR = fileURLToPath(new URL('../audio/cards/', import.meta.url));
function run(cmd, args){ const r = spawnSync(cmd, args, { maxBuffer: 1 << 28 }); if(r.error || r.status){ console.error(`${cmd}: ${r.error?.message || r.stderr}`); process.exit(1); } return r; }
const ff = (...args) => run('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', ...args]);

// Where the words begin and end, in seconds: 12 dB over the quietest tenth of it (the room), with a little air each side.
function words(file){
  const b = ff('-v', 'error', '-i', file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-').stdout, x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))), r = [];
  for(let i = 0; i + 480 <= x.length; i += 480){ let s = 0; for(let j = i; j < i + 480; j++) s += x[j] * x[j]; r.push(Math.sqrt(s / 480)); }
  const top = Math.max(...r), room = [...r].sort((a, b) => a - b)[Math.floor(r.length / 10)], over = Math.min(top / 12, Math.max(top / 60, room * 4)), loud = (_, i) => r[i] > over && (r[i - 1] > over || r[i + 1] > over);
  return [Math.max(0, r.findIndex(loud) / 100 - .04), r.findLastIndex(loud) / 100 + .1];
}
function clip(id, file){
  const [a, z] = words(file), cut = `atrim=${a.toFixed(3)}:${z.toFixed(3)},asetpts=PTS-STARTPTS,afade=d=0.01`, out = join(DIR, id + '.mp3');
  const lufs = +ff('-i', file, '-ac', '1', '-af', cut + ',apad=pad_dur=1,ebur128=framelog=quiet', '-f', 'null', '-').stderr.toString().match(/I:\s+(-[\d.]+) LUFS/)[1];
  ff('-v', 'error', '-y', '-i', file, '-af', `${cut},volume=${(-16 - lufs).toFixed(2)}dB,aresample=96000,alimiter=limit=0.82:attack=1:release=40:level=false,aresample=24000`, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', out);
  console.log(`${id}.mp3  ${(z - a).toFixed(2)} s`);
}

const [id, file] = process.argv.slice(2);
if(id){
  if(!file || !DECK.some(c => c[0] === id)){ console.error(`Give a question and a recording. The questions: ${DECK.map(c => c[0]).join(' ')}`); process.exit(1); }
  clip(id, file);
} else {
  const tmp = mkdtempSync(join(tmpdir(), 'cards-'));
  for(const [id, text] of DECK) if(!existsSync(join(DIR, id + '.mp3'))){ const f = join(tmp, id + '.wav'); run('pico2wave', ['-l', 'en-US', '-w', f, text]); clip(id, f); }
  rmSync(tmp, { recursive:true });
}
