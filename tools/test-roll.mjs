// The MIDI picture (js/roll.js): the notes drawn are the notes the schedulers play. node --test tools/test-roll.mjs
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{ getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) } });
globalThis.location = { search:'', hash:'' };
const { S, applyPreset, droneAt, progChord, chordOf } = await import('../js/state.js');
const { setupOf, makeTimeline } = await import('../js/timeline.js');
const { scheduleBeat, beatOf, kitOf } = await import('../js/machine.js');
const { scheduleBass, lineFor, PC } = await import('../js/bass.js');
const { scheduleArp, arpFor } = await import('../js/arp.js');
const { createRoll, notesIn } = await import('../js/roll.js');
const defaults = { ...S };
beforeEach(() => Object.assign(S, defaults));

// A context that only writes down when each source starts, and at what pitch.
const param = () => new Proxy({ value:0 }, { get: (o, k) => k === 'value' ? o.value : () => {}, set: (o, k, v) => (o[k] = v, true) });
function recorder(){
  const starts = [];
  const node = kind => { const n = { kind, gain:param(), frequency:param(), Q:param(), detune:param(), playbackRate:param(), connect: x => x, disconnect(){}, stop(){}, start(t){ starts.push({ kind:n.type || kind, t, hz:n.frequency.value, buf:n.buffer }); } }; return n; };
  return { starts, currentTime:0, createOscillator: () => node('osc'), createGain: () => node('gain'), createBiquadFilter: () => node('biquad'), createBufferSource: () => node('buffer') };
}
const near = (a, b, what) => { assert.equal(a.length, b.length, what + ': how many'); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, `${what} ${i}: ${x} against ${b[i]}`)); };
const midi = hz => 69 + 12 * Math.log2(hz / 440);

for(const link of ['c100-A/gfunk.909/lfunk/arup.16/pmi.1', 'c92-Eb/gshuffle/lwalk/arud.o2/pmn.2', 'c104-C/gclave.909/lbeat/px2n7d0j.1/aralb.3', 'c120-D/m7.223/lplain/arup/p4.1']){
  test('drawn as scheduled: ' + link, () => {
    assert.ok(applyPreset(link));
    const tl = makeTimeline(setupOf(S)), at = (b, x) => tl.barStart(b) + x * tl.barSecOf(b), sw = S.beat ? beatOf(S.beat).swing : 50;
    const T = { t0:0, dest:{}, swing:sw, hz: m => 440 * Math.pow(2, (m - 69) / 12), chordAt: b => ({ pc:PC[droneAt(b, S).note], iv:chordOf(progChord(b, S))[2] }) };
    const drawn = l => [0, 1, 2, 3].flatMap(b => notesIn(b, tl).filter(n => n.l === l).map(n => ({ ...n, t:at(b, n.at) }))).sort((a, b) => a.t - b.t);
    let c = recorder(); scheduleBass({ ...T, c, line:lineFor(S) }, tl, 0, 4);
    let heard = c.starts.filter(s => s.kind === 'sine').sort((a, b) => a.t - b.t);
    assert.ok(heard.length); near(drawn('bass').map(n => n.t), heard.map(s => s.t), 'bass times'); near(drawn('bass').map(n => n.m), heard.map(s => midi(s.hz)), 'bass notes');
    c = recorder(); scheduleArp({ ...T, c, arp:arpFor(S, tl.meter) }, tl, 0, 4);
    heard = c.starts.filter(s => s.kind === 'triangle').sort((a, b) => a.t - b.t);
    assert.ok(heard.length); near(drawn('arp').map(n => n.t), heard.map(s => s.t), 'arp times'); near(drawn('arp').map(n => n.m), heard.map(s => midi(s.hz)), 'arp notes');
    if(!tl.setup.beat) return;
    c = recorder(); const kit = { count:9 }; for(const l of Object.keys(kitOf(tl.setup.kit).pads)) kit[l] = { k:1, buf:l };
    scheduleBeat({ c, dest:{}, t0:0, kit, open:[] }, tl, 0, 4);
    const row = x => x.t.toFixed(6) + ' ' + (x.lane || x.buf);
    assert.deepEqual(drawn('beat').map(row).sort(), c.starts.map(row).sort());
  });
}

test('a drum loop has no notes, a drop-out bar only the drone', () => {
  applyPreset('96-C/lplain/k1'); S.drop = '3-1'; const tl = makeTimeline(setupOf(S));
  assert.ok(!notesIn(0, tl).some(n => n.l === 'beat')); assert.ok(notesIn(0, tl).some(n => n.l === 'click'));
  assert.deepEqual([...new Set(notesIn(3, tl).map(n => n.l))], ['drone']);
});

test('stopped: the first page, held drone notes joined, muted layers left out', () => {
  applyPreset('c120-C/gfunk.909/lplain/p4.2'); const roll = createRoll(), read = () => roll.read(null, null, null, null, 4), st = roll.state();
  assert.ok(read()); assert.ok(!read(), 'nothing changed');
  assert.deepEqual(st.chords.map(c => [c.at, c.text]), [[0, 'C'], [2, 'F']]);
  assert.deepEqual(st.notes.filter(n => n.l === 'drone').map(n => [n.at, n.len]), [[0, 2], [2, 2]]);
  assert.ok(st.hi - st.lo >= 24); assert.equal(st.rows.at(-1)[0], 'kick');
  S.bvol = 0; assert.ok(read()); assert.ok(!st.notes.some(n => n.l === 'bass')); assert.equal(roll.words(null).bass, 'off');
});

test('playing: a change shows from where it is heard, and played bars stay as played', () => {
  applyPreset('c120-C/gfunk.909/lplain'); const roll = createRoll(), st = roll.state(), tl = makeTimeline(setupOf(S));
  const read = (bar, frac) => roll.read({ bar, frac }, 1, tl, null, 4), bass = b => st.notes.filter(n => n.l === 'bass' && Math.floor(n.at) === b).map(n => n.m % 12);
  read(0, .1); read(1, .4); assert.deepEqual([bass(0)[0], bass(2)[0]], [0, 0]);
  S.key = 'D'; assert.ok(read(1, .5));
  assert.ok(bass(0).every(p => p === 0) && bass(1).every(p => p === 0), 'the bars on the clock keep their bass'); assert.ok(bass(2).every(p => p === 2));
  const drone = st.notes.filter(n => n.l === 'drone'); assert.deepEqual(drone.map(n => [n.m % 12, n.at, n.len]), [[0, 0, 1.5], [2, 1.5, 2.5]]);
  S.bvol = 0; assert.ok(read(1, .5)); assert.equal(bass(1).length, 2, 'muted halfway: two beats were heard'); assert.equal(bass(2).length, 0);
  S.bvol = .8; read(1, .5); assert.equal(bass(1).length, 4);
  assert.ok(read(4, 0)); assert.equal(st.page, 1);
});

// The Bass and Arp tabs (js/lines.js): one layer of the same notes, each with its place in the chord.
globalThis.document ??= { documentElement:{ dataset:{} }, addEventListener(){}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
test('a note says what it is in its chord', async () => {
  const { roleOf } = await import('../js/lines.js');
  const roles = (link, l, b = 0) => { Object.assign(S, defaults); assert.ok(applyPreset(link)); return notesIn(b, makeTimeline(setupOf(S))).filter(n => n.l === l).map(n => roleOf(n, 'X')[0]).join(' '); };
  assert.equal(roles('c100-C/lwalk', 'bass'), 'R 3 5 6'); assert.equal(roles('c100-C/lwalk', 'bass', 1), '8 6 5 3');
  assert.equal(roles('c100-C/lwalk/px0m.1', 'bass'), 'R ♭3 5 ♭7');
  assert.equal(roles('c100-C/ltumbao/p4.1', 'bass'), '5 →', 'beat 4 already plays the next chord'); assert.equal(roles('c100-C/ltumbao', 'bass'), '5 R', 'the same chord: just its root');
  assert.equal(roles('c100-C/lfolk/p4.1', 'bass'), 'R 5 5 →'); assert.equal(roles('c100-C/lfolk', 'bass'), 'R 5 5 5');
  assert.equal(roles('c100-C/arup/px0n.1', 'arp'), 'R ♭3 5 ♭7 8 R ♭3 5'); assert.equal(roles('c100-C/arup/px0v.1', 'arp'), 'R ♭3 ♭5 °7 8 R ♭3 ♭5');
  assert.equal(roles('c100-C/arup/px0l.1', 'arp'), 'R 9 3 5 7 8 R 9');
});
test('one layer kept on its own, muted or not', () => {
  applyPreset('c100-C/gfunk.909/lfunk/arup/ys'); S.bvol = 0;
  const roll = createRoll(['bass', 'beat']); roll.read(null, null, null, null, 2);
  assert.deepEqual([...new Set(roll.state().notes.map(n => n.l))].sort(), ['bass', 'beat']);
  S.bass = 'off'; assert.ok(roll.read(null, null, null, null, 2)); assert.equal(roll.state().range, null);
});
