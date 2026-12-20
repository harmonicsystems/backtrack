// Reads logs/<device>/*.json (the files BackTrack's Upload makes), joins them per device without repeats, and writes
// summary/README.md (a features table from features.json first, then each device in words) and summary/events.jsonl. No packages: `node summarize.mjs` works on any Node 18+.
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

// ---- Features: the register (features.json, kept in harmonicsystems/backtrack beside the code) against every device's
//      events. "Used" = an event the feature's `use` matchers name; "on" = a start whose preset or snapshot had it on. ----
const REG = existsSync('features.json') ? JSON.parse(readFileSync('features.json', 'utf8')) : null;
if(REG && all.length){
  const now = Date.now(), DAY = 864e5, WEEK = now - 7 * DAY;
  const re = s => new RegExp(s), dayOf = t => new Date(t).toISOString().slice(0, 10), md = t => new Date(t).toISOString().slice(5, 10);
  const used = (m, e) =>
    m.change ? e.e === 'change' && m.change.some(k => e.ch && k in e.ch && (!m.match || re(m.match).test(JSON.stringify(e.ch[k]))))
    : m.panel ? e.e === 'panel' && m.panel.includes(e.name)
    : m.e ? e.e === m.e && Object.entries(m.where || {}).every(([k, v]) => e[k] != null && re(v).test(String(e[k])))
    : false;
  const isOn = (on, e) => (!on.p || String(e.p || '').split('/').some(t => re(on.p).test(t)))
    && Object.entries(on.s || {}).every(([k, v]) => e.s && e.s[k] != null && re(v).test(String(e.s[k])));
  const starts = all.filter(e => e.e === 'start');
  const rows = REG.features.map(f => {
    const ts = all.filter(e => f.use.some(m => used(m, e))).map(e => e.t).sort((a, b) => a - b);
    const pool = f.on ? starts.filter(e => (!f.on.mode || e.mode === f.on.mode) && (!f.on.since || e.t >= Date.parse(f.on.since))) : [], onAt = pool.filter(e => isOn(f.on, e)).map(e => e.t);
    const shipped = Date.parse(f.shipped), early = ts.filter(t => t < ts[0] + 2 * DAY).length, recent = ts.filter(t => t >= WEEK).length;
    const onRecent = onAt.filter(t => t >= WEEK).length, poolRecent = pool.filter(e => e.t >= WEEK).length, days = new Set(ts.map(dayOf)).size;
    const state = !ts.length && !onAt.length ? (now - shipped < 7 * DAY ? 'new' : 'never used')
      : now - shipped < 7 * DAY ? 'new'
      : recent ? (days >= 3 ? 'kept' : 'now and then')
      : onRecent ? 'set and left' : 'tried and dropped';
    return { f, state, uses: ts.length, days, early, later: ts.length - early, last: ts.length ? md(ts.at(-1)) : '—',
      on: f.on ? `${onRecent} of ${poolRecent}` : '', onAll: onAt.length, lastOn: onAt.length ? md(Math.max(...onAt)) : '' };
  });
  const ORDER = ['kept', 'set and left', 'now and then', 'new', 'tried and dropped', 'never used'];
  const WHAT = { 'kept': 'touched in the last 7 days, and on 3 days or more', 'set and left': 'not touched in the last 7 days, but on when you pressed play',
    'now and then': 'touched in the last 7 days, on fewer than 3 days in all', 'new': 'shipped in the last 7 days',
    'tried and dropped': 'used before, not touched or on in the last 7 days', 'never used': 'no event names it, and it was never on' };
  const F = [`## Features`, ``, `Every device together, from features.json (${REG.features.length} features). **Uses** counts changes, panels opened and taps; **First 2 days** is the two days after the first use; **On at play** is how many of the last 7 days' starts had it on (what v126 added to the snapshot counts from Dec 20).`, ``];
  for(const st of ORDER){
    const list = rows.filter(r => r.state === st).sort((a, b) => b.uses - a.uses || b.onAll - a.onAll);
    if(!list.length) continue;
    F.push(`### ${st[0].toUpperCase() + st.slice(1)} (${list.length})`, ``, `${WHAT[st][0].toUpperCase() + WHAT[st].slice(1)}.`, ``,
      `| Feature | Shipped | Uses | Days | First 2 days | After | Last used | On at play, 7 days | Last on |`, `|---|---|---|---|---|---|---|---|---|`,
      ...list.map(r => `| ${r.f.name} | ${r.f.shipped.slice(5)} ${r.f.v} | ${r.uses} | ${r.days} | ${r.early} | ${r.later} | ${r.last} | ${r.on} | ${r.lastOn} |`), ``);
  }
  // what the log holds that no feature names: a reminder to add the entry
  const known = { change: new Set(REG.ignore?.change), panel: new Set(REG.ignore?.panel) };
  for(const f of REG.features) for(const m of f.use){ for(const k of m.change || []) known.change.add(k); for(const k of m.panel || []) known.panel.add(k); }
  const loose = { change: {}, panel: {} };
  for(const e of all){ if(e.e === 'change') for(const k of Object.keys(e.ch || {})){ if(!known.change.has(k)) add(loose.change, k); } else if(e.e === 'panel' && !known.panel.has(e.name)) add(loose.panel, e.name); }
  if(Object.keys(loose.change).length || Object.keys(loose.panel).length)
    F.push(`**Not in the register** (add an entry to features.json): settings ${top(loose.change, 20)} · panels ${top(loose.panel, 20)}`, ``);
  lines.splice(4, 0, ...F);
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'README.md'), lines.join('\n') + '\n');
writeFileSync(join(OUT, 'events.jsonl'), all.sort((a, b) => a.t - b.t).map(e => JSON.stringify(e)).join('\n') + (all.length ? '\n' : ''));
console.log(`${devices.size} devices, ${all.length} events`);
