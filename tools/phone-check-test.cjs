'use strict';
// The phone check of the 3D map (?map=3d&m3d-bench=1, js/map3d/bench.js): its plan, how it carries on after a page the browser ended, what it sends and where. The measuring itself needs a browser.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const plain = v => JSON.parse(JSON.stringify(v)), T = Date.parse('2026-12-29T03:15:22.500Z'), KEY = 'a-made-up-key-0123456789', OTHER = 'some-other-made-up-key-987', RUN = '20261229T031522Z';
const FILE = readFileSync(__dirname + '/../js/map3d/bench.js', 'utf8');
// the file as the readout's switch loads it: the check's plan is there to look at, and nothing of it runs (nor does any timer: the readout would wait 30 s for a map)
function load(answer = () => ({ ok: true, status: 200 }), databaseURL = 'https://example.invalid/') {
  const calls = [], window = { SYNC_CONFIG: { databaseURL } };
  const fetch = async (url, o) => { calls.push({ url, method: o.method, body: JSON.parse(o.body) }); return answer(); };
  vm.runInNewContext(FILE, { window, location: { search: '?map=3d&m3d-stats=1' }, performance, fetch, AbortController, TextEncoder, setTimeout: () => 0, clearTimeout() {}, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: {}, addEventListener() {}, setInterval() {}, console });
  return { C: window.M3D.phoneCheck, calls };
}
// the file as the phone check itself, in a page of stand-ins with a clock of its own, so two minutes pass at once. `session` is the tab's storage (null: refused); the map answers, and fails each step that moves it with an
// error that names the page's whole address
class Storage { constructor(o) { this.m = new Map(Object.entries(o)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
function page(search, stored, session = null) {
  const calls = [], went = [], copied = [], jobs = [], heard = {}, page = { calls, went, copied, wakes: 0, released: 0 }; let t = 0, n = 0;
  const later = (f, ms, every) => { jobs.push({ id: ++n, at: t + Math.max(1, ms || 0), f, every }); return n; }, hear = (k, f) => (heard[k] = heard[k] || []).push(f);
  const el = tag => ({ tag, style: {}, kids: [], on: {}, text: '', get textContent() { return this.text + this.kids.map(k => k.textContent).join(' '); }, set textContent(v) { this.text = v; }, get firstChild() { return this.kids[0]; }, append(...k) { this.kids.push(...k); }, setAttribute() {}, contains: () => false, addEventListener(k, f) { this.on[k] = f; }, querySelector: () => null, focus() {}, select() {} });
  const body = el('body'), local = new Storage(stored ? { 'sbs-log-key': stored } : {}), refused = { getItem: () => null, setItem() { throw new Error('refused'); }, removeItem() {} };
  const location = { search, pathname: '/', href: 'https://map.example/' + search, replace(u) { went.push(u); } }, gl = { readPixels() {}, isContextLost: () => false };
  const map = { is3d: true, area: 'all', W: 402, H: 714, cam: { w: 50 }, landmarks: [1], landmarksShown: [1], roads: true, hold() {}, tune() {}, jumpTo() { throw new TypeError('cannot move at ' + location.href); }, stats: () => ({ ready: true, sinceNav: 900, gpu: 'a card', quality: 0, pr: 2, size: [402, 714], shadowDraws: 0, real: {}, fabric: {}, land: {}, sharp: {}, gov: { idle: true } }) };
  const window = { SYNC_CONFIG: { databaseURL: 'https://example.invalid' }, localStorage: local, addEventListener: hear, devicePixelRatio: 3, __sbs: { map, state: {}, go() {} } };
  const document = { hidden: false, body, documentElement: { getAttribute: () => null }, createElement: el, addEventListener: hear, dispatchEvent() {}, querySelector: () => ({ getContext: () => gl }), querySelectorAll: () => [] };
  vm.runInNewContext(FILE, { window, document, location, history: { state: null, replaceState(s, x, u) { location.search = u.slice(1); location.href = 'https://map.example' + u; } }, localStorage: local, sessionStorage: session || refused, Storage, performance: { now: () => t }, requestAnimationFrame: f => later(() => f(t), 16), setTimeout: (f, ms) => later(f, ms), clearTimeout: id => { const i = jobs.findIndex(j => j.id === id); if (i >= 0) jobs.splice(i, 1); }, setInterval: (f, ms) => later(f, ms, ms),
    fetch: async (url, o) => { calls.push({ url, body: o.body }); return { ok: true, status: 200 }; }, navigator: { userAgent: 'a phone', wakeLock: { request: async () => { page.wakes++; return { release() { page.released++; } }; } }, clipboard: { writeText: async s => { copied.push(s); } } }, screen: { width: 402, height: 874 }, innerWidth: 402, innerHeight: 714, matchMedia: () => ({ matches: false }), Geom: { proj: () => [0, 0] }, Event: class {}, URL, TextEncoder, AbortController, console });
  // let the clock run until something is so, or for so many seconds
  page.until = async (done, s = 900) => { const end = t + s * 1000; for (;;) { await new Promise(r => setImmediate(r)); if (done && done()) return true; const j = jobs.reduce((a, b) => !a || b.at < a.at ? b : a, null); if (!j || j.at > end) return false; t = j.at; if (j.every) j.at += j.every; else jobs.splice(jobs.indexOf(j), 1); j.f(); } };
  const box = () => body.kids.find(e => e.className === 'm3d-check'); page.says = () => box().firstChild.textContent; page.buttons = () => box().kids.slice(1).flatMap(r => r.kids); page.tap = name => page.buttons().find(b => b.textContent === name).on.click();
  page.shownAgain = () => { for (const f of heard.visibilitychange) f({ isTrusted: true }); }; return Object.assign(page, { window, local, location });
}
const { C } = load(), ids = C.STEPS.map(p => p.id);
// a run played through, each step by `how` (its end, or 'killed'); the ids in the order they were begun
function run(how, secs = p => p.s, S = C.newState(C.runId(T), T)) {
  const order = []; let t = T; if (!S.load) C.arrive(S, null, null);
  for (let p, n = 0; (p = C.next(S)); n++) { assert.ok(n < 60, 'it never ends'); order.push(p.id); C.begin(S, p.id, t); t += secs(p) * 1000; S.act += secs(p); const end = how(p, order); if (end === 'killed') C.arrive(S, { t, act: S.act }, null); else C.finishStep(S, p.id, end, secs(p)); }
  return { S, order };
}

test('phone check: the plan, the most important first, in about two minutes', () => {
  assert.deepEqual(plain(ids), ['open', 'near', 'far', 'parts', 'partsfar', 'move', 'move3', 'strip', 'old']);
  assert.ok(C.STEPS.reduce((a, p) => a + p.s, 0) <= 150);
  for (const p of C.STEPS) assert.ok(p.what && p.s > 0 && p.max >= p.s && p.max <= 45, p.id);
  assert.deepEqual(run(() => 'done').order, plain(ids));
});

test('phone check: on a slow phone the steps that can wait come after the others, and it stops when its time is up', () => {
  const slow = run(() => 'done', p => p.s * 1.4).order;
  assert.deepEqual(slow, ['open', 'near', 'far', 'parts', 'partsfar', 'move', 'old', 'move3', 'strip']);
  const { S, order } = run(() => 'cut at its time limit', p => p.max);
  assert.ok(order.length < ids.length); assert.ok(S.act <= C.BUDGET + 45);
  assert.ok(C.record(S).steps.some(s => s.end === 'not reached'));
});

test('phone check: a page ended in the middle of a step is noted, the next step follows, and that one is tried again at the end', () => {
  let first = true; const { S, order } = run(p => p.id === 'far' && first ? (first = false, 'killed') : 'done', p => p.s / 2);
  assert.deepEqual(order, [...plain(ids), 'far']);
  const r = C.record(S); assert.equal(r.ended.length, 1); assert.equal(r.ended[0].step, 'far'); assert.equal(r.ended[0].told, false); assert.equal(r.steps.find(s => s.step === 'far').end, 'done');
  assert.match(r.log, /THE PAGE WAS ENDED during step "far" \(try 1\), about 7 s into it; it was never told/);
});

test('phone check: a step that ends the page twice is given up, and a page that is always ended still comes to an end', () => {
  const one = run(p => p.id === 'parts' ? 'killed' : 'done', p => p.s / 2);
  assert.equal(one.order.filter(k => k === 'parts').length, C.TRIES);
  assert.equal(C.record(one.S).steps.find(s => s.step === 'parts').end, 'given up: the page was ended 2 times');
  const lost = run((p, o) => p.id === 'near' && o.length < 3 ? C.LOST : 'done', p => p.s / 2); assert.deepEqual(lost.order, [...plain(ids), 'near']); assert.equal(C.record(lost.S).steps[1].end, 'done');   // (a lost WebGL context: once more too)
  const all = run(() => 'killed', () => 1); assert.ok(all.order.length <= ids.length * C.TRIES); assert.ok(all.S.load <= 17);
});

test('phone check: which run a page belongs to', () => {
  const S = C.newState(C.runId(T), T); assert.equal(S.run, '20261229T031522Z');
  assert.equal(C.mine(null, null, '?map=3d&m3d-bench=1', T), false);
  assert.equal(C.mine(S, null, '?map=3d&m3d-bench=1&m3d-bench-run=' + S.run, T + 1e7), true);
  assert.equal(C.mine(S, { t: T }, '?map=3d&m3d-bench=1', T + 20000), true);    // the first address opened again at once
  assert.equal(C.mine(S, { t: T }, '?map=3d&m3d-bench=1', T + 90000), false);   // or much later: a new run
  assert.equal(C.mine({ ...S, done: true }, { t: T }, '?map=3d&m3d-bench=1', T + 20000), false);
  const at = '?map=3d&m3d-bench=1&m3d-bench-run=';
  assert.equal(C.start(null, null, '?map=3d&m3d-bench=1', T), 'new'); assert.equal(C.start(S, null, at + S.run, T), 'on');
  for (const s of [at + RUN, at, at + 'x', '?m3d-bench-run&m3d-bench=1']) assert.equal(C.start(null, null, s, T), 'cut', s);
  assert.equal(C.start(S, { t: T }, at + '20261230T000000Z', T + 1000), 'cut');   // (another run than the one the tab kept)
});

test('phone check: an address that names a run the tab knows nothing of starts nothing until it is asked to', async () => {
  const session = new Storage({}), p = page(`?map=3d&m3d-night=old&m3d-bench=1&m3d-far=old&m3d-bench-run=${RUN}&m3d-bench-load=4`, KEY, session); await p.until(null, 600);
  assert.match(p.says(), /^The check was interrupted\./); assert.deepEqual(p.buttons().map(b => b.textContent), ['Run the check again', 'Back to the map']);
  assert.equal(p.calls.length, 0); assert.equal(p.went.length, 0); assert.equal(p.wakes, 0); assert.equal(session.getItem('sbs-m3d-check'), null); assert.match(p.location.search, new RegExp(RUN));
  p.tap('Run the check again'); assert.deepEqual(p.went, ['/?map=3d&m3d-bench=1']);
  const q = page(p.went[0].slice(1), KEY, session); assert.ok(await q.until(() => q.calls.length > 0)); assert.match(q.says(), /^Checking the map/); assert.equal(q.wakes, 1);
});

test('phone check: a tab that keeps nothing from load to load does not go round for ever', async () => {
  let search = '?map=3d&m3d-bench=1', loads = 0; const runs = new Set();
  for (; loads < 10; loads++) { const p = page(search, KEY, new Storage({})); if (!await p.until(() => p.went.length > 0, 1200)) { assert.match(p.says(), /interrupted/); break; } p.calls.forEach(c => runs.add(c.url)); search = p.went[0].slice(1); }
  assert.equal(loads, 1); assert.equal(runs.size, 1);
});

test('phone check: the screen is let sleep once it is done', async () => {
  const p = page('?map=3d&m3d-bench=1', KEY); assert.ok(await p.until(() => p.window.__m3dCheck)); assert.equal(p.wakes, 1); assert.equal(p.released, 1);
  p.shownAgain(); await p.until(null, 5); assert.equal(p.wakes, 1);
});

test('phone check: the address of a load keeps the log and the other switches, and has the step\'s own', () => {
  const S = C.newState(C.runId(T), T), by = id => C.STEPS.find(p => p.id === id); S.load = 1;
  const a = C.address(`?log=${KEY}&map=3d&m3d-bench=1&m3d-roads=off`, by('old'), S);
  assert.equal(a, `?log=${KEY}&map=3d&m3d-bench=1&m3d-roads=off&m3d-night=old&m3d-far=old&m3d-bench-run=${S.run}&m3d-bench-load=2`); assert.equal(C.qOf(a), C.OLD);
  S.load = 2; const b = C.address(a, by('strip'), S); assert.equal(b, `?log=${KEY}&map=3d&m3d-bench=1&m3d-roads=off&m3d-bench-run=${S.run}&m3d-bench-load=3`); assert.equal(C.qOf(b), '');
  assert.match(b, /[?&]m3d-(bench|stats)=1(?:&|$)/);   // (index.html loads the file by this)
});

test('phone check: a step tried again puts its rows in place of the ones it left', () => {
  const S = C.newState(RUN, T), row = (view, ms) => ({ look: 'new', view, when: 'night', as: 'rest', ms: [ms, ms] });
  for (const r of [row('a', 1), row('b', 2), row('a', 3)]) C.putRow(S, 'cost', r); C.putRow(S, 'cost', { ...row('a', 4), when: 'day' }); C.putRow(S, 'cost', { ...row('a', 5), look: 'old' });
  assert.deepEqual(plain(S.rec.cost.map(r => r.ms[0])), [2, 3, 4, 5]);
  for (const off of ['as it is', 'no glow', 'as it is, again', 'no glow']) C.putRow(S, 'parts', { view: 'a', when: 'night', as: 'moving', off }); assert.deepEqual(plain(S.rec.parts.map(r => r.off)), ['as it is', 'as it is, again', 'no glow']);
  for (const [what, ratio] of [['drag', 'own'], ['drag', '3'], ['drag', 'own']]) C.putRow(S, 'moving', { what, when: 'night', ratio }); assert.deepEqual(plain(S.rec.moving.map(r => r.ratio)), ['3', 'own']);
});

test('phone check: a long piece of the opening says what it was: the map\'s own pieces in it, one within another once, and what nobody told of', () => {
  assert.equal(C.whatOf([1439, 3184], [[1460, 3150, 'the first picture drawn, its new shaders waited for'], [900, 300, 'making land']]), 'the first picture drawn, its new shaders waited for 3150');
  assert.equal(C.whatOf([100, 400], [[110, 300, 'making real'], [150, 100, 'sorted'], [480, 200, 'a frame drawn']]), 'making real 200, sorted 100, a frame drawn 20'); assert.equal(C.whatOf([0, 100], [[0, 40, 'a']]), "a 40, not the map's own (the page, the browser) 60"); assert.equal(C.whatOf([0, 60], []), "not the map's own (the page, the browser) 60");
  const { S } = run(() => 'done'); S.rec.opening = [{ load: 1, first: 2000, landmarks: 4000, buildings: 3900, settled: null, over50: 9, over200: 2, longest: [[1439, 3184, 'making real 900'], [5000, 210, '']], left: 'coast' }]; assert.match(C.record(S).log, /1 +2\.0 +4\.0 +3\.9 +- +9, 2; still being made: coast\n +3184 ms +at 1\.4 s +making real 900\n +210 ms/);
});

test('phone check: a row of the one-thing-off table stands beside the frame as it is, before and after it, and a disturbed one says so', () => {
  const { S } = run(() => 'done'), row = (off, ms, was) => ({ view: 'downtown', when: 'night', as: 'moving', off, ms: [ms, ms], wait: 1, n: 12, size: [1, 1], q: 0, tris: 1, calls: 1, shadow: 2, was });
  assert.equal(C.apart(row('x', 9, [15, 16])), false); assert.equal(C.apart(row('x', 9, [15, 40])), true); assert.equal(C.apart(row('x', 9, [4, 5.5])), false); assert.equal(C.apart({}), false);
  S.rec.parts = [row('as it is', 15), row('no shadows', 9, [15, 16]), row('no glow', 41, [15, 40])]; const log = C.record(S).log; assert.match(log, /no shadows .*15\.0 \/ 16\.0 +-6\.5/); assert.match(log, /no glow .*15\.0 \/ 40\.0 +DISTURBED/); assert.doesNotMatch(log.split('\n').find(l => /as it is  /.test(l) && /night/.test(l)), /DISTURBED/);
});

test('phone check: of an error that is not its own only the name is kept', () => {
  const e = m => new Error(m); for (const m of ['cut at its time limit', C.LOST, 'no 3D map']) assert.equal(C.endOf(e(m)), m);
  assert.equal(C.endOf(new TypeError(`cannot open ?log=${KEY}`)), 'TypeError'); assert.equal(C.endOf(e(KEY)), 'Error'); assert.equal(C.endOf(KEY), 'Error'); assert.equal(C.endOf(null), 'Error');
});

test('phone check: the table is measured with the map held, once nothing is being made, and lets it go again', () => {
  const src = FILE.slice(FILE.indexOf('async function parts('), FILE.indexOf('// ---- moving: a finger')); assert.ok(src.indexOf('settle(12000, 12000)') < src.indexOf('m.hold(true)')); assert.ok(/finally \{ m\.hold\(false\); \}/.test(src)); assert.ok(/r\.was = \[was, after\]/.test(src));
  assert.ok(/settle\(filled \? ms : Math\.max\(ms, 20000\)\)/.test(FILE), 'the first view of a load waits for the whole of it'); assert.ok(/b\('opening', s\.opening\)/.test(FILE)); assert.ok(/opening: !allMade/.test(readFileSync(__dirname + '/../js/map3d.js', 'utf8')));
});

test('phone check: the record is under its size however much was measured, and the database takes its names', () => {
  const { S } = run(() => 'done'), row = { view: 'downtown', when: 'night', as: 'moving', look: 'new', off: 'no glow', ms: [14.8, 18.3], wait: 12, n: 20, size: [804, 1428], q: 0, tris: 1592877, calls: 108, shadow: 3 };
  S.rec.cost = Array(30).fill(row); S.rec.parts = Array(30).fill(row); S.rec.moving = Array(20).fill({ what: 'drag', when: 'day', ratio: 'own', fps: 60, n: 100, gap: [16.7, 17, 33], o25: 1, o50: 0, shadow: 4, start: { q: 0, pr: 2 }, end: { q: 1, pr: 2 }, ms: [1, 2, 3, 4, 5, 6], long: Array(5).fill('é'.repeat(200)) }); S.rec.memory = [{ load: 1, step: 'near', geometry: 275, said: ['x'.repeat(3000)] }];
  const r = C.record(S); assert.ok(Buffer.byteLength(JSON.stringify(r)) <= C.MAX); assert.equal(r.moving[0].fps, 60); assert.match(r.log, /^3D map phone check, 2026-12-29T03:15:22\.500Z/); assert.match(r.log, /no glow/);
  S.rec.memory[0].said = ['x'.repeat(200000)]; const big = C.record(S); assert.ok(Buffer.byteLength(JSON.stringify(big)) <= C.MAX); assert.equal(big.cost.length, 30); assert.match(big.log, /\(cut\)$/);
  const names = o => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { assert.doesNotMatch(k, /[.$#[\]/]/); names(v); } }; names(plain(r));
});

test('phone check: it is put beside the log, whole, at the run\'s own name', async () => {
  const { C: D, calls } = load(), S = D.newState(D.runId(T), T); D.arrive(S, null, null);
  assert.equal(await D.send(D.record(S), KEY), 'sent');
  assert.equal(calls.length, 1); assert.equal(calls[0].method, 'PUT'); assert.equal(calls[0].url, `https://example.invalid/logs/${KEY}-bn/20261229T031522Z.json`);
  assert.equal(calls[0].body.run, '20261229T031522Z'); assert.equal(calls[0].body.steps.length, ids.length); assert.ok(!JSON.stringify(calls[0].body).includes(KEY));
});

test('phone check: no key is in what it sends or copies, and only the browser\'s own is where it sends it', async () => {
  for (const inAddress of [KEY, OTHER]) {
    const p = page(`?log=${inAddress}&map=3d&m3d-bench=1&m3d-stats=1`, KEY); assert.ok(await p.until(() => p.window.__m3dCheck)); p.tap('Copy'); await p.until(null, 1);
    assert.equal(p.says(), 'Done. The result was sent.'); assert.ok(p.calls.length >= ids.length); assert.equal(p.copied.length, 1);
    const rec = JSON.parse(p.calls[p.calls.length - 1].body); assert.match(rec.log, /switches in the address: m3d-bench=1 m3d-stats=1/); assert.equal(rec.steps.find(s => s.step === 'near').end, 'TypeError');   // (the page's facts are in it, and the map did fail with its address)
    for (const c of p.calls) assert.match(c.url, new RegExp(`^https://example\\.invalid/logs/${KEY}-bn/\\d{8}T\\d{6}Z\\.json$`));
    for (const s of [...p.calls.map(c => c.body), ...p.copied, p.window.__m3dBench, JSON.stringify(p.window.__m3dCheck)]) for (const k of [KEY, OTHER]) assert.ok(!s.includes(k));
    assert.equal(p.local.getItem('sbs-log-key'), KEY);
  }
});

test('phone check: a key that is only in the address is not used: nothing is sent, and Copy is offered', async () => {
  const p = page(`?log=${OTHER}&map=3d&m3d-bench=1`, null); assert.ok(await p.until(() => p.window.__m3dCheck)); assert.equal(p.calls.length, 0);
  assert.match(p.says(), /^Done\. The result was not sent \(no logbook is saved in this browser\)/); p.tap('Copy'); await p.until(null, 1); assert.match(p.copied[0], /^3D map phone check/);
});

test('phone check: the way back to the map takes a log named in the address along only where the browser has none of its own', () => {
  const { backOf } = C;
  assert.equal(backOf('?map=3d&m3d-bench=1&log=' + OTHER + '&m3d-bench-run=x', true), '?map=3d', 'a phone with its own log stays in it');
  assert.equal(backOf('?map=3d&m3d-bench=1&log=' + OTHER, false), '?map=3d&log=' + OTHER, 'a phone with none keeps the link it came by');
  assert.equal(backOf('?map=3d&m3d-bench=1', false), '?map=3d'); assert.equal(backOf('', true), '?map=3d');
});
test('phone check: the key is the browser\'s own, of a key\'s shape; without one, a database or a run\'s name nothing is sent', async () => {
  assert.equal(C.keyIn(KEY), KEY); for (const k of [null, undefined, '', 'short', KEY + '/..', 'x'.repeat(81), { length: 20 }]) assert.equal(C.keyIn(k), null);
  const { C: D, calls } = load(); assert.equal(await D.send({ run: RUN }, null), 'no key'); assert.equal(calls.length, 0);
  assert.equal(D.placeOf(KEY, D.runId(T)), `https://example.invalid/logs/${KEY}-bn/${RUN}.json`); assert.equal(D.placeOf('short', RUN), null);
  for (const run of ['', undefined, null, 'r', '..', RUN + '/x', 'x' + RUN, RUN + '\n']) { assert.equal(D.placeOf(KEY, run), null); assert.equal(await D.send({ run }, KEY), 'no database'); } assert.equal(calls.length, 0);
  const none = load(undefined, ''); assert.equal(await none.C.send({ run: RUN }, KEY), 'no database'); assert.equal(none.calls.length, 0);
});

test('phone check: index.html asks for the file only with m3d-bench=1 or m3d-stats=1 in the address', () => {
  const js = /<script data-map3d>([\s\S]*?)<\/script>\n/.exec(readFileSync(__dirname + '/../index.html', 'utf8'))[1];
  const asks = (search, prefs = '{}') => { const out = []; vm.runInNewContext(js, { window: {}, location: { search }, localStorage: { getItem: () => prefs }, sessionStorage: { getItem: () => null }, document: { head: { appendChild() {} }, createElement: () => ({}), write: s => out.push(s) } }); const all = out.join(''); return [/js\/map3d\/land\.js/.test(all), /bench\.js/.test(all)]; };
  for (const s of ['?map=3d&m3d-bench=1', '?m3d-stats=1&map=3d', `?log=${KEY}&map=3d&m3d-bench=1&m3d-bench-run=${RUN}`]) assert.deepEqual(asks(s), [true, true], s);
  for (const s of ['?map=3d', `?log=${KEY}&map=3d&m3d-night=old`, '?map=3d&m3d-bench=0', `?map=3d&m3d-bench-run=${RUN}`]) assert.deepEqual(asks(s), [true, false], s);
  assert.deepEqual(asks('', '{"map3d":true}'), [true, false]); assert.deepEqual(asks(''), [false, false]);
});

test('phone check: a send refused or never answered says so', async () => {
  assert.equal(await load(() => ({ ok: false, status: 401 })).C.send({ run: RUN }, KEY), 'refused 401');
  assert.equal(await load(() => { throw new Error('offline'); }).C.send({ run: RUN }, KEY), 'no answer');
});
