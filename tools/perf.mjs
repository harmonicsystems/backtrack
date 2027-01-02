// The performance check (`npm run perf`, 2026-12-20 performance audit). Serves the folder, opens BackTrack in headless
// Chromium at a phone's size (390 × 844 at 3× pixels; landscape 844 × 390 for the full-screen views), plays each
// scenario for 4 s, then measures 6 s: how many ms of each second the page's main thread was busy (script, layout,
// drawing: CDP's TaskDuration), animation frames a second, Web Audio nodes made, and page errors. Each scenario has a
// budget in main-thread ms per second; the check fails when one is over, or when the page throws.
//
// Not an iPhone measurement: it ranks costs and catches a new view or loop that runs when it shouldn't. On the phone,
// use Safari's Web Inspector ▸ Timelines (see the audit doc). Budgets are set for a few desktop cores with no GPU,
// with room to spare; a busy machine reads higher, so rerun before believing a small miss. Without a GPU, a big
// canvas still costs ~35 ms/s on screen even when nothing redraws it (software compositing), which is why the chord
// pictures' budgets sit above the Grid's; on the phone that part is the GPU's.
//
//   npm run perf                 every scenario
//   npm run perf -- keys spectro only the scenarios whose name has one of these words
//
// Needs Playwright with its Chromium (`npm i --no-save playwright && npx playwright install chromium` once, if
// `import('playwright')` fails). archive.org is blocked, so machine beats aren't measured (the click plays instead).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.svg':'image/svg+xml', '.m4a':'audio/mp4', '.wav':'audio/wav', '.woff2':'font/woff2', '.webmanifest':'application/manifest+json' };
const PHONE = { width:390, height:844 }, SIDE = { width:844, height:390 }, DESK = { 'backtrack-desk-on':'1' };
// name · link · budget (main-thread ms per second) · options
const SCENARIOS = [
  ['stopped main screen',        '?p=c96-C/ys',                     5],
  ['stopped desk',               '?p=c96-C/ys',                    10, { ls:DESK }],
  ['stopped status bar',         '?p=c96-C/ys/eh.20/ed8d/ext',     45, { ls:DESK }],                    // Full glides (js/fxbar.js)
  ['playing status bar',         '?p=c96-C/ys/eh.20/ed8d/ext',     95, { play:true, ls:DESK }],              // on the Mixer, so its meter (~30) and the glide (~15)
  ['playing main screen',        '?p=c96-C/ys',                    35, { play:true }],
  ['playing wash',               '?p=c96-C',                       35, { play:true }],
  ['playing desk mixer',         '?p=c96-C/ys',                    70, { play:true, ls:DESK }],
  ['playing desk mixer, all six', '?p=c96-C/ys/arup/lplain/k1/zbrown', 130, { play:true, ls:DESK }],
  ['playing focus clock',        '?p=c96-C/ys/pmi',                60, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"space":"focus"}' } }],
  ['playing focus piano',        '?p=c96-C/ys/pmi',                60, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"space":"focus","fpick":"chords","fpic":{"chords":"keys"}}' } }],
  ['playing the gap',            '?p=c96-C/ys/pmi/arup/lplain/k1/zbrown', 80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"space":"gap"}' } }],   // the intro, then the gap opens
  ['playing desk output',        '?p=c96-C/ys/pmi',                70, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"out","tabs":["chords","drum","drone","vowel","out"],"scopeStrip":true}' } }],
  ['playing desk meters',        '?p=c96-C/ys/pmi',                80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"out","tabs":["chords","drum","drone","vowel","out"],"scopeStrip":true,"scopeView":"meters"}' } }],
  ['playing desk keys',          '?p=c96-C/ys/pmi',                80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"out","tabs":["chords","drum","drone","vowel","out"],"scopeStrip":true,"scopeView":"keys"}' } }],
  ['playing desk midi',          '?p=c96-C/ys/pmi/arup/lplain',                80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"out","tabs":["chords","drum","drone","vowel","out"],"scopeStrip":true,"scopeView":"midi"}' } }],
  ['playing desk bass',          '?p=c96-C/ys/pmi/arup/lfunk',                 80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"bass","tabs":["chords","bass","arp"]}' } }],
  ['playing desk arp',           '?p=c96-C/ys/pmi/arup.16/lfunk',              80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"arp","tabs":["chords","bass","arp"]}' } }],
  ['playing tape grain',         '?p=c96-C/ys/ext',               100, { play:true }],
  ['playing tape on the desk',   '?p=c96-C/ys/ext',                65, { play:true, ls:DESK }],
  ['playing everything',         '?p=c96-C/ys/pmi/eh/ext/vah/arup/lplain', 100, { play:true }],
  ['playing setup output eq',    '?p=c96-C/ys',                   100, { play:true, after:"document.getElementById('setupbtn').click(); setTimeout(() => document.querySelector('[data-tab=oeq]').click(), 300)" }],
  ['full screen grid',           '?p=c96-C/ys',                    50, { play:true, vp:SIDE }],
  ['full screen ring',           '?p=c96-C/ys&d=vs-ring',         120, { play:true, vp:SIDE }],
  ['full screen staff',          '?p=c96-C/ys/pmi&d=vs-staff',     70, { play:true, vp:SIDE }],
  ['full screen keys',           '?p=c96-C/ys/pmi&d=vs-keys',      70, { play:true, vp:SIDE }],
  ['full screen keys upright',   '?p=c96-C/ys/pmi&d=vs-keys/vf-always', 80, { play:true }],
  ['full screen frets',          '?p=c96-C/ys/pmi&d=vs-fret',      70, { play:true, vp:SIDE }],
  ['full screen spectro',        '?p=c96-C/ys&d=vs-spectro',      150, { play:true, vp:SIDE }],
  ['playing noise',              '?p=n-brown/w10/ds.C',            45, { play:true }],
  ['playing noise under groove', '?p=c96-C/ys/pmi/zbrown,w10,s60', 80, { play:true, ls:{ ...DESK, 'backtrack-desk':'{"tab":"noise","ntab":"eq","nseen":1}' } }],
  ['playing rest',               '?p=n-brown/w10/ds.C',            45, { play:true, ls:DESK }],
];

let pw;
try{ pw = await import('playwright'); }catch(e){ console.error('Playwright is missing: npm i --no-save playwright && npx playwright install chromium'); process.exit(2); }
const { chromium } = pw.default || pw;

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
  try{ const b = await readFile(file); res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }); res.end(b); }
  catch(e){ res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const want = process.argv.slice(2).map(w => w.toLowerCase());
const list = SCENARIOS.filter(([name]) => !want.length || want.some(w => name.includes(w)));
const browser = await chromium.launch({ args:['--autoplay-policy=no-user-gesture-required'] });
const rows = []; let fail = 0;
for(const [name, link, budget, o = {}] of list){
  const ctx = await browser.newContext({ serviceWorkers:'block', viewport:o.vp || PHONE, deviceScaleFactor:3, isMobile:true, hasTouch:true });
  await ctx.route(/archive\.org|fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(ls => {
    for(const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
    const count = { raf:0, nodes:0 }; window.__perf = count;
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = f => { count.raf++; return raf(f); };
    for(const m of Object.getOwnPropertyNames(BaseAudioContext.prototype)) if(/^create/.test(m)){
      const f = BaseAudioContext.prototype[m];
      BaseAudioContext.prototype[m] = function(...a){ if(!(this instanceof OfflineAudioContext)) count.nodes++; return f.apply(this, a); };
    }
  }, o.ls || {});
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + link, { waitUntil:'load' }); await page.waitForTimeout(1200);
  await page.evaluate(() => { try{ navigator.mediaSession.setActionHandler('pause', null); }catch(e){} });   // (a hidden pane's "pause" would hold it)
  if(o.play) await page.evaluate(() => document.getElementById('go').click());
  if(o.after) await page.evaluate(o.after);
  await page.waitForTimeout(4000);
  const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable');
  const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value;
  const T = 6, a = await busy(), c0 = await page.evaluate(() => ({ ...window.__perf }));
  await page.waitForTimeout(T * 1000);
  const b = await busy(), c1 = await page.evaluate(() => ({ ...window.__perf, running: document.body.dataset.running }));
  const ms = Math.round((b - a) / T * 1000), ok = ms <= budget && !errors.length && (!o.play || c1.running === 'true');
  if(!ok) fail++;
  rows.push({ scenario:name, 'main ms/s':ms, budget, 'frames/s':Math.round((c1.raf - c0.raf) / T), 'audio nodes':c1.nodes, result: ok ? 'ok' : errors.length ? 'ERROR ' + errors[0].slice(0, 60) : o.play && c1.running !== 'true' ? 'NOT PLAYING' : 'OVER' });
  await ctx.close();
}
await browser.close(); server.close();
console.table(rows);
console.log(fail ? `${fail} of ${rows.length} over budget or failing` : `All ${rows.length} within budget`);
process.exit(fail ? 1 : 0);
