// Send to Cardputer, the address and the link: node --test tools/test-cardputer.mjs
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
  getItem: k => storage.get(k) ?? null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: k => storage.delete(k),
} });
globalThis.location = { search:'', hash:'' };
const { HINT, readAddress, cardAddress, keepAddress, cardLink } = await import('../js/cardputer.js');
const { S, applyPreset, deviceTokens, presetString, save } = await import('../js/state.js');
const defaults = { ...S }, KEY = 'backtrack-cardputer';

beforeEach(() => { storage.clear(); Object.assign(S, defaults); });

// typed or pasted → kept
const GOOD = {
  '192.168.1.50':'192.168.1.50', '192.168.4.1':'192.168.4.1', '10.0.0.7':'10.0.0.7', '10.255.255.254':'10.255.255.254',
  '172.16.0.1':'172.16.0.1', '172.31.255.254':'172.31.255.254',
  'http://192.168.1.50/':'192.168.1.50', 'HTTP://192.168.1.50':'192.168.1.50', 'http:/192.168.1.50':'192.168.1.50',
  'http://192.168.1.50/#groove':'192.168.1.50', 'http://192.168.1.50/#home':'192.168.1.50',          // copied from the Cardputer's own page
  'http://192.168.1.50/#groove?p=c96-E/gfunk':'192.168.1.50',
  '  192.168.1.50 \n':'192.168.1.50', '192.168. 1.50':'192.168.1.50', '192.168.1.50.':'192.168.1.50', // a keyboard's space, the end of a sentence
  '\u200b192.168.1.50\u200e\u00a0':'192.168.1.50',                                                    // invisible marks from a paste
  '192.168.001.050':'192.168.1.50',                                                                   // not 192.168.1.40
  '192.168.1.50:8080':'192.168.1.50:8080', 'http://192.168.1.50:8080/':'192.168.1.50:8080', '192.168.1.50:65535':'192.168.1.50:65535',
  '192.168.1.50:80':'192.168.1.50', '192.168.1.50:':'192.168.1.50',
};
const BAD = [
  // another scheme
  'https://192.168.1.50', 'https://192.168.1.50/#groove', 'javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)',
  'javascript://192.168.1.50/%0aalert(1)', 'javascript:alert(1)#192.168.1.50', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'file:///etc/hosts',
  'ftp://192.168.1.50', 'ws://192.168.1.50', 'blob:http://192.168.1.50/1', 'about:blank', '//192.168.1.50', 'http://http://192.168.1.50',
  // a user name, or what only looks like the host
  'user@192.168.1.50', 'http://user:pw@192.168.1.50/', 'http://192.168.1.50@evil.com/', 'http://192.168.1.50:80@evil.com', '192.168.1.50\\@evil.com',
  'http://evil.com\\@192.168.1.50', 'http://192.168.1.50%2f@evil.com', 'cardputer.local@evil.com',
  // out on the internet
  'evil.com', 'http://evil.com/192.168.1.50', 'http://evil.com/#192.168.1.50', 'http://evil.com?192.168.1.50', '192.168.1.50.evil.com', 'cardputer.local.evil.com',
  'https://harmonicsystems.github.io/backtrack/?p=c96-E/gfunk', '8.8.8.8', '11.0.0.1', '172.15.0.1', '172.32.0.1', '192.167.1.1', '192.169.1.1', '224.0.0.1', '255.255.255.255',
  // this device, or no network
  'localhost', 'localhost:8791', '127.0.0.1', '0.0.0.0', '169.254.1.1', '100.64.0.1', '::1', '[::1]', 'http://[fe80::1]/', '::ffff:192.168.1.50',
  // not quite an address
  '192.168.1', '192.168.1.256', '192.168.1.50.1', '192.168..50', '192.168.1.5o', '3232235826', '0xc0a80132', '0300.0250.1.50', '192.168.1.1/24', '192 168 1 50',
  // more than the address
  '192.168.1.50/groove', 'http://192.168.1.50/a/../', '192.168.1.50?x=1', '192.168.1.50/?x=1', '192.168.1.50 or so',
  '192.168.1.50:0', '192.168.1.50:65536', '192.168.1.50:999999', '192.168.1.50:80:80', '192.168.1.50:http', '192.168.1.50:-1',
  // a name: the Cardputer refuses every order that reaches it under one
  'cardputer', 'cardputer.local', 'http://Cardputer.local/', 'cardputer.local.', 'cardputer.local:8080', '192.168.1.50.local', 'cardputer.lan', 'cardputer.home.arpa',
  '"onmouseover="alert(1)', '<b>x</b>.local', '192.168.1.50"><script>', '.', '/', '#', 'http://', 'http:',
];
// what a browser makes of the link: only a home host on plain http, and the setup behind the #
function isHome(link){
  const u = new URL(link), n = u.hostname.split('.').map(Number);
  return u.protocol === 'http:' && !u.username && !u.password && u.pathname === '/' && !u.search
    && /^[\d.]+$/.test(u.hostname) && n.length === 4 && (n[0] === 10 || (n[0] === 172 && n[1] >= 16 && n[1] <= 31) || (n[0] === 192 && n[1] === 168));
}

test('a home address is taken however it was typed or pasted', () => {
  for(const [typed, address] of Object.entries(GOOD)) assert.deepEqual(readAddress(typed), { address, why:'' }, JSON.stringify(typed));
});
test('what was taken is the very host a browser opens', () => {
  for(const address of Object.values(GOOD)){
    const link = cardLink(address, 'c96-E/gfunk');
    assert.equal(new URL(link).host, address); assert.ok(isHome(link), link);
    assert.deepEqual(readAddress(address), { address, why:'' });       // reading it once more changes nothing
  }
});
test('anything else is refused, with a reason in words', () => {
  for(const typed of BAD){
    const { address, why } = readAddress(typed);
    assert.equal(address, '', JSON.stringify(typed)); assert.match(why, /^[A-Z].{20,}\.$/, JSON.stringify(typed));
  }
  for(const nothing of ['', '   ', '\u200b', null, undefined]) assert.deepEqual(readAddress(nothing), { address:'', why:'' });
});
test('the reason fits what is wrong', () => {
  for(const typed of ['https://192.168.1.50', 'https://10.0.0.7:8080/#home']) assert.match(readAddress(typed).why, /plain http/);
  assert.match(readAddress('192.168.1').why, /four numbers from 0 to 255/); assert.match(readAddress('192.168.1.500').why, /four numbers from 0 to 255/);
  for(const typed of ['8.8.8.8', 'https://8.8.8.8']) assert.match(readAddress(typed).why, /home network/);
  for(const typed of ['cardputer', 'cardputer.local', 'https://cardputer.local', 'evil.com', '192.168.1.50/groove', 'me@192.168.1.50', 'https://harmonicsystems.github.io/backtrack'])
    assert.equal(readAddress(typed).why, 'Just the address in numbers, please. ' + HINT);   // more than the hint the empty field shows, so it's seen (and heard) to have answered
});
test('no mix of parts gets anything but a home host into the link', () => {
  const heads = ['', 'http://', 'http:', 'https://', 'javascript:', '//', 'http://evil.com/', 'http://evil.com#', 'http://evil.com\\'],
        users = ['', 'me@', 'me:pw@', '192.168.1.50@', '192.168.1.50:80@', '192.168.1.50#@', '192.168.1.50/@', '@'],
        hosts = ['192.168.1.50', '10.1.2.3', 'cardputer.local', 'evil.com', '8.8.8.8', '192.168.1.50.evil.com', 'evil.com.local', '[::1]', '0xc0a80132', ''],
        ports = ['', ':8080', ':80', ':', ':0', ':80:80', ':x'], tails = ['', '/', '/#groove', '/x', '?x', '#@evil.com', '\\evil.com', '/..//evil.com', '.', '@evil.com', '.evil.com'];
  let taken = 0;
  for(const h of heads) for(const u of users) for(const x of hosts) for(const p of ports) for(const t of tails){
    const typed = h + u + x + p + t, { address, why } = readAddress(typed);
    if(address){ taken++; assert.ok(h !== 'https://' && isHome(cardLink(address, '96-C')) && /^[\d.]+(:\d+)?$/.test(address), typed); } else assert.ok(why || !typed, typed);
  }
  assert.ok(taken >= 72, taken + ' taken');   // both home addresses, with and without http://, a port and an ending
});

test('the link carries exactly presetString()', () => {
  const setups = ['c96-E/gfunk/lbeat/er', '72-Eb/b8/d4.1', 'c132-C/m7.223/k2/r2.8.160/t10', 'c120-C/gfunk-0c8800880/lwalk', 'n-brown/x50/e0.0.0.-2.-4/w6',
    'c104-Db/gtwostep.ace/ys/px2n7d0j.2~Café_d’Été_(♭)/arup.16.o2/zbrown,w6,s60/vpat.b.ma-me-mi/erl.55.0.33.33.10/ed8d/exlbd.60.50.40.60.70'];
  for(const p of setups){
    assert.ok(applyPreset(p), p);
    const setup = presetString(), link = cardLink('192.168.1.50', setup);
    assert.equal(link, `http://192.168.1.50/#groove?p=${setup}`);
    assert.equal(decodeURIComponent(new URL(link).hash.split('?p=')[1]), setup);   // as the Cardputer's page reads it from its address
  }
  assert.ok(presetString().includes('Café_d’Été_(♭)'));
});

test('an address is kept, changed and forgotten', () => {
  assert.equal(cardAddress(), '');
  assert.ok(keepAddress('192.168.1.50')); assert.equal(cardAddress(), '192.168.1.50');
  keepAddress('10.0.0.7:8080'); assert.equal(cardAddress(), '10.0.0.7:8080');
  keepAddress(''); assert.equal(cardAddress(), ''); assert.equal(storage.has(KEY), false);
});
test('something else in its place in the storage never becomes a link', () => {
  for(const v of ['javascript:alert(1)', 'evil.com', 'cardputer.local', '192.168.1.50/@evil.com', '{}', 'null']){ storage.set(KEY, v); assert.equal(cardAddress(), '', v); }
});
test('a browser that keeps nothing has no address, and says so', () => {
  const had = globalThis.localStorage, refuse = () => { throw new Error('denied'); };
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{ getItem:refuse, setItem:refuse, removeItem:refuse } });
  try{ assert.equal(cardAddress(), ''); assert.equal(keepAddress('192.168.1.50'), false); }
  finally{ Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:had }); }
});
test('the address stays out of presets, shared links and the saved setup', () => {
  keepAddress('192.168.1.50'); applyPreset('c96-E/gfunk'); save();
  assert.ok(![presetString(), ...deviceTokens(), JSON.stringify(S)].join(' ').includes('192.168'));
  for(const [k, v] of storage) assert.equal(v.includes('192.168'), k === KEY, k);
});
