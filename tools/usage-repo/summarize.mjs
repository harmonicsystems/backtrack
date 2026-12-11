// Reads logs/<device>/*.json (the files BackTrack's Upload makes), joins them per device without repeats, and writes
// summary/README.md and summary/events.jsonl. No packages: `node summarize.mjs` works on any Node 18+.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LOGS = 'logs', OUT = 'summary', DAYS = Number(process.env.DAYS || 7);
const devices = new Map();   // id → { name, ua, version, events: Map(run:k → event) }
if(existsSync(LOGS)) for(const id of readdirSync(LOGS)){
  const dir = join(LOGS, id);
  if(!statSync(dir).isDirectory()) continue;   // logs/.gitkeep
  for(const f of readdirSync(dir).filter(f => f.endsWith('.json'))){
    let j; try{ j = JSON.parse(readFileSync(join(dir, f), 'utf8')); }catch(e){ console.warn('skipped', f, e.message); continue; }
    const d = devices.get(id) || { id, name: j.device, ua: j.userAgent, version: j.appVersion, tz: j.tz, events: new Map() };
    d.name = j.device || d.name; d.version = j.appVersion || d.version; d.tz = j.tz || d.tz;
    if(typeof j.through !== 'number') continue;   // v85's files: keys lost (see upload.js)
    for(const e of j.events || []) d.events.set(`${j.run}:${e.seq}`, e);
    devices.set(id, d);
  }
}

const fmt = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const add = (o, k, v = 1) => { if(k != null && k !== '') o[k] = (o[k] || 0) + v; };
const top = (o, n = 6, f = String) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${f(v)}`).join(' · ') || '—';
const since = Date.now() - DAYS * 864e5;
const lines = [`# BackTrack usage`, ``, `Made ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · the last ${DAYS} days, then all time.`, ``];
const all = [];
for(const d of [...devices.values()].sort((a, b) => b.events.size - a.events.size)){
  const ev = [...d.events.values()].sort((a, b) => a.t - b.t);
  for(const e of ev) all.push({ device: d.name, deviceId: d.id, ...e });
  const block = (list, title) => {
    const st = { sec: 0, sessions: 0, mode: {}, key: {}, changed: {}, panel: {}, errors: {}, touches: 0, misses: 0, days: new Set() };
    let cur = null;
    for(const x of list){
      if(x.e === 'start'){ st.sessions++; cur = x.s || { m: x.mode }; st.days.add(new Date(x.t).toLocaleDateString('en-CA', { timeZone: d.tz || 'UTC' })); }
      else if(x.e === 'stop' && x.sec != null){ st.sec += x.sec; add(st.mode, x.mode, x.sec); if(cur) add(st.key, cur.k, x.sec); cur = null; }
      else if(x.e === 'change') for(const k of Object.keys(x.ch || {})) add(st.changed, k);
      else if(x.e === 'panel') add(st.panel, x.name);
      else if(x.e === 'error') add(st.errors, `${x.msg} (${x.at || '?'})`);
      else if(x.e === 'touch'){ st.touches++; if(x.miss || x.off) st.misses++; }
    }
    return [`### ${title}`, ``,
      `- ${st.days.size} days played · ${st.sessions} sessions · ${fmt(st.sec)}`,
      `- Modes: ${top(st.mode, 4, fmt)}`,
      `- Keys (time at the start key): ${top(st.key, 6, fmt)}`,
      `- Changed most: ${top(st.changed, 8)}`,
      `- Setup opened: ${top(st.panel, 8)}`,
      `- Touches: ${st.touches}${st.touches ? ` · ${st.misses} missed or outside the control` : ''}`,
      `- Errors: ${top(st.errors, 5)}`, ``];
  };
  lines.push(`## ${d.name || d.id}`, ``, `${d.events.size} events · ${d.version || '?'} · id ${d.id}`, ``,
    ...block(ev.filter(x => x.t >= since), `Last ${DAYS} days`), ...block(ev, 'All time'));
}
if(!devices.size) lines.push('Nothing sent yet.');
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'README.md'), lines.join('\n') + '\n');
writeFileSync(join(OUT, 'events.jsonl'), all.sort((a, b) => a.t - b.t).map(e => JSON.stringify(e)).join('\n') + (all.length ? '\n' : ''));
console.log(`${devices.size} devices, ${all.length} events`);
