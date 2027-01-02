// BackTrack service worker: the app shell is precached so it opens offline;
// Google Fonts and the drum/wash loops are cached as they're fetched, and a drum machine's samples (archive.org) once played. Bump VERSION on every deploy;
// bump AUDIO only if the loop files themselves change (so phones don't redownload them).
const VERSION = 'backtrack-v165';
const AUDIO = 'backtrack-audio-v1';
const KITS = 'backtrack-kits-v1';   // the drum machines' samples: they never change, so kept across deploys
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'js/app.js', 'js/arp.js', 'js/audio.js', 'js/breath.js', 'js/cardputer.js', 'js/clock.js', 'js/consonant.js', 'js/export.js', 'js/fx.js', 'js/grid.js', 'js/groove.js', 'js/history.js', 'js/lab.js', 'js/machine.js', 'js/mic.js', 'js/noise.js', 'js/pitch.js', 'js/render.js', 'js/sing.js', 'js/orb.js', 'js/state.js', 'js/steady.js', 'js/synth.js', 'js/timeline.js', 'js/ui.js', 'js/views.js', 'js/viewer.js', 'js/staff.js', 'js/fret.js', 'js/keys.js', 'js/wind.js', 'js/xray.js', 'js/tap.js', 'js/tapclock.js', 'js/feel.js', 'js/feelmath.js', 'js/usage.js', 'js/upload.js', 'js/tapegrain.js', 'js/outeq.js', 'js/scope.js', 'js/meters.js', 'js/cards.js', 'js/gate.js', 'js/gap.js', 'js/layers.js', 'js/lines.js', 'js/desk.js', 'js/depth.js', 'js/roll.js', 'js/fxbar.js', 'js/ndesk.js', 'js/glib.js', 'js/cpad.js', 'js/drumtab.js', 'js/dtabs.js', 'js/reach.js', 'js/sync.js', 'js/spectro.js', 'js/shuffle.js', 'js/bass.js', 'js/banjo.js', 'js/banjo-words.js', 'js/banjo-folk.js', 'js/midi.js', 'js/vowel.js', 'js/spondee.js', 'js/tones.js', 'js/formant.js', 'js/ear.js', 'js/glossary.js', 'about.html', 'sound.html', 'formant-lab.html', 'vowel-lab.html', 'banjo-lab.html', 'js/vowelmap.js', 'js/speech.js', 'timbre-lab.html', 'timbre.html', 'orb-lab.html',
               'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== AUDIO && k !== KITS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // A drum machine's samples, out of archive.org's zips: cache first, a plain copy keyed by the URL the page asked
  // for (the live response is a redirect to a storage node). As in Drum Keys.
  if (url.hostname === 'archive.org' || url.hostname.endsWith('.archive.org')) { e.respondWith(sample(req)); return; }

  // Page navigations: network first (fresh deploys win), cache when offline. Each page is kept under its own address
  // without the query (the app's is './'), so a page beside the app never replaces the app and opens offline itself.
  if (req.mode === 'navigate') {
    const page = url.origin + url.pathname;
    e.respondWith(
      fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(page, copy)); } return res; })
        .catch(() => caches.match(page).then(hit => hit || caches.match('./')))
    );
    return;
  }

  // The page's modules too: network first, so fresh HTML never runs with the previous deploy's code
  // (cache-first here paired new markup with old modules on the first launch after an update).
  if (url.origin === location.origin && url.pathname.endsWith('.js')) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Everything else (shell files, fonts, loops): cache first, fill the cache on miss.
  if (url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        const bucket = url.pathname.includes('/audio/') ? AUDIO : VERSION;
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(bucket).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
});

async function sample(req) {
  const cache = await caches.open(KITS);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const body = await res.clone().arrayBuffer();
    await cache.put(req.url, new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/wav' } }));
  }
  return res;
}
