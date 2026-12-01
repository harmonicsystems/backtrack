// The quiet history: one entry per session of 20 s or more, kept on this phone in IndexedDB. Setup's Recents reads it
// (the last setups played). No streaks, no goals.
// (The database also holds the 'takes' and 'pcm' stores from when BackTrack recorded; they're left as they are.)
let dbp = null;
function db(){
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('backtrack', 2);
    r.onupgradeneeded = () => {                                        // v1: takes + pcm (recording, since removed) · v2: + sessions
      const d = r.result;
      if(!d.objectStoreNames.contains('takes')) d.createObjectStore('takes', { keyPath:'id' });
      if(!d.objectStoreNames.contains('pcm')) d.createObjectStore('pcm');
      if(!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath:'id' });
    };
    r.onsuccess = () => { const d = r.result; d.onclose = () => { dbp = null; }; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
  });
}
async function withDb(fn){
  try{ return await fn(await db()); }
  catch(e){
    if(!e || !/InvalidState|Unknown|TransactionInactive|Abort/.test(e.name || '')) throw e;
    dbp = null; return fn(await db());                    // the connection went away: reopen and try once more
  }
}
const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error || new DOMException('aborted', 'AbortError')); });
const ask = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const logSession = entry => withDb(async d => { const t = d.transaction('sessions', 'readwrite'); t.objectStore('sessions').put({ id:'s' + Date.now().toString(36), ...entry }); await done(t); });
export const listSessions = since => withDb(async d => (await ask(d.transaction('sessions').objectStore('sessions').getAll())).filter(x => x.start >= since));
