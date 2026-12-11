// Upload: the usage log sends its new events to a private GitHub repository of David's, by itself, so he no longer
// copies and pastes it (2026-12-11, David: "Is there a better way to do automation of logging the app instead of
// copying and pasting? What's the cheapest option so we could set up some data pipelines?"; he chose "the GitHub
// version"). Off until he turns it on, in Setup ▸ Save ▸ Usage log ▸ Upload.
//   - Kept in this browser (localStorage 'backtrack-upload'): on, repo ("owner/name"), the token (a fine-grained token
//     that can only read and write that one repository's contents), `through` (the IndexedDB key of the last event
//     sent), `run` (a name for this log, new if the log was wiped), and the last try's time and error.
//   - Each upload is one new file, logs/<device id>/<run>-<first key>.json, holding the events after `through` (at most
//     BATCH), each with its key `seq` (not `k`: a touch event has its own `k`), under the same header as Copy new. A new file each time: nothing is rewritten, so
//     two shortcuts or two tries can never clash, and the repository's history is the log's.
//   - `through` moves only after GitHub says the file was made. If the answer was lost (offline, the app put away), the
//     next try makes the same file name, GitHub says it exists (422), and we read that file's last key and carry on
//     from it: nothing is sent twice, nothing is skipped.
//   - When: after a session stops, when the app goes to the background, at launch, and on Send now; the automatic ones
//     at most every MIN_GAP, and never while nothing is new.
// Each browser and each home-screen shortcut has its own log, device id and settings, so each needs the token once.
const KEY = 'backtrack-upload', BATCH = 3000, MIN_GAP = 5 * 60e3, API = 'https://api.github.com';
let read = null, header = null, busy = false, onState = () => {};

export function cfg(){
  let c = null; try{ c = JSON.parse(localStorage.getItem(KEY)); }catch(e){}
  c = Object.assign({ on: false, repo: '', token: '', through: 0, run: '', at: 0, sent: 0, err: '' }, c || {});
  // v85 read `through` from the last event's `k`, which a touch event's own `k` ('button') overwrote: start a new run
  if(typeof c.through !== 'number' || !isFinite(c.through)){ c.through = 0; c.run = ''; }
  return c;
}
export function setCfg(p){ const c = Object.assign(cfg(), p); try{ localStorage.setItem(KEY, JSON.stringify(c)); }catch(e){} onState(c); return c; }
export const repoOk = r => /^[\w.-]+\/[\w.-]+$/.test(r || '');
export const ready = (c = cfg()) => c.on && repoOk(c.repo) && !!c.token;

// UTF-8 text → base64, in pieces (a long log would overflow String.fromCharCode's arguments)
function b64(text){
  const u = new TextEncoder().encode(text); let s = '';
  for(let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
const pad = n => String(n).padStart(8, '0');
const say = (st, body) => st === 401 ? 'GitHub refused the token (expired or mistyped?)'
  : st === 403 ? 'The token can’t write there: it needs Contents: Read and write on this repository'
  : st === 404 ? 'No such repository, or the token can’t see it'
  : `GitHub said ${st}${body && body.message ? ': ' + body.message : ''}`;

async function gh(c, method, path, body, keepalive){
  return fetch(`${API}/repos/${c.repo}/contents/${path}`, { method, keepalive: !!keepalive, cache: 'no-store',
    headers: { Authorization: `Bearer ${c.token}`, Accept: method === 'GET' ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined });
}

// Send what's new. why: 'now' (the button: always), 'stop' (after a session), 'hide', 'open'. Returns
// { sent, err } (sent = events sent by this call).
export async function upload(why = 'now'){
  let c = cfg();
  if(!ready(c) || busy || !read) return { sent: 0, err: ready(c) ? '' : 'off' };
  if(why !== 'now' && why !== 'stop' && Date.now() - c.at < MIN_GAP) return { sent: 0, err: '' };
  busy = true; onState(c);
  let sent = 0, err = '';
  try{
    // the log was wiped (keys start again at 1): a new run, so file names can't meet the old ones
    const newest = await read.newest();
    if(!c.run || newest < c.through) c = setCfg({ run: Date.now().toString(36), through: 0 });
    for(let round = 0; round < 20; round++){
      const ev = await read.after(c.through, BATCH);
      if(!ev.length) break;
      const first = ev[0].seq, last = ev[ev.length - 1].seq, path = `logs/${read.deviceId()}/${c.run}-${pad(first)}.json`;
      const text = header(ev, { run: c.run, from: first, through: last });
      let r;
      try{ r = await gh(c, 'PUT', path, { message: `Usage ${read.deviceName()}: ${ev.length} events`, content: b64(text) }, why === 'hide' && text.length < 48000); }
      catch(e){ err = 'Offline: it will try again later'; break; }
      if(r.status === 201 || r.status === 200){ sent += ev.length; c = setCfg({ through: last }); continue; }
      if(r.status === 422){
        // the file is already there (an earlier try that got through without us hearing): go on after its last event
        const g = await gh(c, 'GET', path).catch(() => null);
        const had = g && g.ok ? await g.json().catch(() => null) : null;
        const k = had && had.through || (had && had.events && had.events.length && had.events[had.events.length - 1].seq);
        if(typeof k === 'number' && k >= first){ c = setCfg({ through: k }); continue; }
        err = say(422, { message: 'that file exists and couldn’t be read' }); break;
      }
      err = say(r.status, await r.json().catch(() => null)); break;
    }
  }catch(e){ err = String(e && e.message || e).slice(0, 120); }
  finally{ busy = false; }
  setCfg({ at: Date.now(), err, ...(sent ? { sent: Date.now() } : {}) });
  return { sent, err };
}
export const uploading = () => busy;

// usage.js gives: after(key, n) → the events after that key, each with seq; newest() → the last key; deviceId(),
// deviceName(); header(events, extra) → the JSON text, as Copy new writes it.
export function initUpload(r, h, stateFn){
  read = r; header = h; if(stateFn) onState = stateFn;
  addEventListener('online', () => upload('open'));
  setTimeout(() => upload('open'), 4000);   // after the launch's own events
}
