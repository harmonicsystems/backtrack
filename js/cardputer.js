// Send to Cardputer (Setup ▸ Save, 2026-12-28): the address of an M5 Cardputer in the home network, and the link that
// opens its page with the setup on screen, so its Groove app can take the beat from there. BackTrack comes over https
// and the Cardputer speaks only plain http, so nothing here can fetch from it or look whether it's there: it's a link
// you tap, everything travels behind its #, and the Cardputer's page says what it found and what can't come along.
//   - The address is kept in this browser only (backtrack-cardputer), never in S, so it can't get into a preset, a
//     shared link or the usage log.
//   - What's typed or pasted may be untidy: http:// in front, spaces, capitals, a slash or the page's own #groove
//     behind it. What comes out is a private IPv4 address, with its port when that isn't 80, put together anew from the
//     numbers that were understood. So nothing else can become part of the link, and a kept address is read the same way
//     again. No names (cardputer.local): the Cardputer has none, and refuses every order that reaches it under one.
// No DOM, no settings. Tests: tools/test-cardputer.mjs
const KEY = 'backtrack-cardputer';

const atHome = ([a, b]) => a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);   // the networks routers use (RFC 1918)
export const HINT = 'It looks like 192.168.1.50. You find it on the Cardputer: Settings, then the phone page.';
const JUST = 'Just the address in numbers, please. ' + HINT,
      FOUR = 'An address has four numbers from 0 to 255 with dots between them, such as 192.168.1.50.',
      AWAY = 'That isn’t an address in a home network. Those begin with 192.168, with 10, or with 172.16 to 172.31.',
      PLAIN = 'The Cardputer’s page is plain http, so leave out https://.';

// { address, why }: the address, tidied, or '' and the reason in words for beside the field. Both are '' for nothing typed.
export function readAddress(typed){
  const text = String(typed ?? '').toLowerCase().replace(/[\s\p{Cf}]/gu, '');   // (\p{Cf}: the invisible marks a paste can bring along)
  const no = why => ({ address:'', why });
  if(!text) return no('');
  const m = /^(?:https?:\/*)?([\d.]+?)\.?(?::(\d{1,5})?)?\/*(?:#.*)?$/.exec(text);
  if(!m) return no(JUST);
  const n = m[1].split('.').map(Number), port = +(m[2] ?? 80);
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(m[1]) || n.some(x => x > 255)) return no(FOUR);
  if(!atHome(n)) return no(AWAY);
  if(port < 1 || port > 65535) return no(JUST);
  if(text.startsWith('https:')) return no(PLAIN);        // (last: only when the rest would have done)
  return { address: n.join('.') + (port === 80 ? '' : ':' + port), why:'' };   // (n.join: without zeros in front, as a browser reads 050 as octal, 40)
}

export function cardAddress(){ try{ return readAddress(localStorage.getItem(KEY)).address; }catch(e){ return ''; } }
// '' forgets it. False when this browser keeps nothing.
export function keepAddress(address){
  try{ if(address) localStorage.setItem(KEY, address); else localStorage.removeItem(KEY); return true; }catch(e){ return false; }
}

// setup = presetString(), as it is after ?p= in BackTrack's own links
export const cardLink = (address, setup) => `http://${address}/#groove?p=${setup}`;
