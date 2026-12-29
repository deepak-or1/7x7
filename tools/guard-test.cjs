'use strict';
// The 3D map's safety net (js/guard3d.js): what a load does with the note the page before it left, and what a page writes in it. The file is run as it is, on a clock, a tab's storage and a page of the test's own.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const SRC = readFileSync(__dirname + '/../js/guard3d.js', 'utf8'), SEC = 1000, MIN = 60 * SEC, KEY = 'sbs-m3d-guard';

// a tab: its storage and its clock outlive its pages. load(search) opens a page and gives { flat, guard, run(ms), leave(), hide(), show() }; a page just dropped is one the phone ended
function tab({ blocked = false } = {}) {
  const store = new Map(), T = { t: 1.8e12, store, pass: ms => { T.t += ms; } };
  const refuse = () => { throw new Error('storage is blocked'); }, sessionStorage = blocked ? { getItem: refuse, setItem: refuse, removeItem: refuse } : { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } };
  T.load = (search = '?map=3d', { hidden = false, made = () => true } = {}) => {
    const on = {}, timers = new Map(); let id = 0, notice = null, reloads = 0; const listen = (k, f) => { (on[k] = on[k] || []).push(f); }, fire = (k, e = {}) => (on[k] || []).forEach(f => f(e));
    const el = () => { const e = { classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } }, on: {}, setAttribute() {}, addEventListener(k, f) { e.on[k] = f; }, replaceChildren(...c) { e.kids = c; }, after(x) { notice = x; } }; return e; }, toast = el();
    const document = { hidden, addEventListener: listen, getElementById: k => k === 'toast' ? toast : null, createElement: el }, start = T.t;
    const env = { location: { search, reload() { reloads++; } }, document, sessionStorage, addEventListener: listen, performance: { now: () => T.t - start }, Date: { now: () => T.t }, requestAnimationFrame: f => f(), setInterval: (f, ms) => { timers.set(++id, { f, ms, at: T.t + ms }); return id; }, clearInterval: i => timers.delete(i), JSON, Number, Array, Math }; env.window = env;
    vm.runInNewContext(SRC, env); const G = env.Guard3D, flat = !G.open(); if (!flat) G.up(made);
    return { flat, G, get notice() { return notice; }, get reloads() { return reloads; }, run(ms) { const end = T.t + ms; for (;;) { const n = [...timers.values()].sort((a, b) => a.at - b.at)[0]; if (!n || n.at > end) break; T.t = n.at; n.at += n.ms; n.f(); } T.t = end; }, hide() { document.hidden = true; fire('visibilitychange'); }, show() { document.hidden = false; fire('visibilitychange'); }, leave() { fire('pagehide'); document.hidden = true; fire('visibilitychange'); }, back() { document.hidden = false; fire('pageshow', { persisted: true }); } };
  };
  return T;
}
const G = tab().load().G, plain = d => JSON.parse(JSON.stringify(d)), NOW = 1.8e12, note = o => Object.assign({ t: NOW - 3 * SEC, on: true, up: false, ends: [] }, o), say = n => plain(G.decide(n, NOW));

test('the decision: no note, one that cannot be read and one too old open the 3D map', () => {
  for (const n of [null, undefined, 7, 'x', {}, [], { t: 'soon', on: true }, note({ t: NOW - 10 * MIN - 1 }), note({ t: NOW + MIN })]) assert.deepEqual(say(n), { flat: false, ends: [] }, JSON.stringify(n));
});
test('the decision: ended while opening is the flat map, for ten minutes', () => {
  assert.equal(say(note()).flat, true); assert.equal(say(note({ t: NOW - 10 * MIN })).flat, true);
});
test('the decision: ended later is the 3D map once, and the flat one the second time within five minutes', () => {
  assert.deepEqual(say(note({ up: true })), { flat: false, ends: [NOW - 3 * SEC] });
  assert.equal(say(note({ up: true, ends: [NOW - 3 * SEC - 5 * MIN] })).flat, true); assert.deepEqual(say(note({ up: true, ends: [NOW - 4 * SEC - 5 * MIN] })), { flat: false, ends: [NOW - 3 * SEC] });
});
test('the decision: a page that left, or was out of sight, was not ended; an end before it is remembered', () => {
  for (const up of [false, true]) assert.deepEqual(say(note({ on: false, up })), { flat: false, ends: [] });
  assert.deepEqual(say(note({ on: false, up: true, ends: [NOW - 2 * MIN, NOW - 6 * MIN] })), { flat: false, ends: [NOW - 2 * MIN] });
});
test('the clock of an opening: 45 s, and the first view made by then, or two minutes', () => {
  const run = made => { const c = G.clock(); let s = 0; while (!c(5000, made(s))) s += 5; return s + 5; };
  assert.equal(run(() => true), 45); assert.equal(run(s => s === 20), 45, 'made at 20 s, and moved about after that'); assert.equal(run(s => s >= 70), 75, 'a slow phone'); assert.equal(run(() => false), 120);
});

test('a page: opened, reloaded, left and come back to: the 3D map each time', () => {
  const T = tab(); let p = T.load(); assert.equal(p.flat, false); p.run(3 * SEC); p.leave(); p = T.load(); assert.equal(p.flat, false); p.run(2 * MIN); p.leave(); T.pass(MIN); p = T.load(); assert.equal(p.flat, false); assert.equal(p.notice, null);
  p.run(SEC); p.leave(); p.back(); p.run(SEC); assert.equal(T.load().flat, true, 'kept by the browser, shown again and then ended: ended');
});
test('a page ended while it opens: the flat map with the line, a reload of that too, and the button goes back', () => {
  const T = tab(); T.load().run(8 * SEC); let p = T.load(); assert.equal(p.flat, true); assert.equal(p.notice.kids[0].textContent, 'The 3D map was closed by this phone while opening, so this is the flat map.'); assert.ok(p.notice.classList.s.has('on'));
  p.G.stop(); p.run(MIN); p.leave(); p = T.load(); assert.equal(p.flat, true, 'the flat page wrote nothing over it'); assert.equal(p.notice.kids[1].textContent, 'Try 3D again'); p.notice.kids[1].on.click(); assert.equal(p.reloads, 1); assert.equal(T.store.size, 0); assert.equal(T.load().flat, false);
});
test('a page ended after a minute up: the 3D map, and the flat one if that ends too, soon or later', () => {
  for (const then of [10 * SEC, 70 * SEC]) { const T = tab(); T.load().run(70 * SEC); assert.equal(JSON.parse(T.store.get(KEY)).up, true); const p = T.load(); assert.equal(p.flat, false); p.run(then); assert.equal(T.load().flat, true, then + ' ms after'); }
  const T = tab(); T.load().run(70 * SEC); T.load().run(20 * MIN); assert.equal(T.load().flat, false, 'twenty minutes apart');
});
test('a page out of sight, or opened there, and ended: nothing', () => {
  const T = tab(); let p = T.load(); p.run(5 * SEC); p.hide(); p.run(5 * MIN); assert.equal(T.load(undefined, { hidden: true }).flat, false); T.pass(MIN); p = T.load(); assert.equal(p.flat, false); p.hide(); p.run(MIN); p.show(); assert.equal(T.load().flat, true, 'shown again and then ended');
});
test('the switches: off and the phone check neither write nor heed a note; storage that is blocked is no note', () => {
  for (const q of ['?map=3d&m3d-guard=off', '?map=3d&m3d-bench=1', '?m3d-bench=1&m3d-bench-run=a']) { const T = tab(); T.load(q).run(MIN); assert.equal(T.store.size, 0, q); T.load().run(SEC); assert.equal(T.load(q).flat, false, q); }
  const T = tab({ blocked: true }); T.load().run(MIN); assert.equal(T.load().flat, false);
});
test('a map that could not be made here takes its note away', () => { const T = tab(), p = T.load(); p.G.stop(); p.run(MIN); assert.equal(T.store.size, 0); assert.equal(T.load().flat, false); });
test('index.html asks it before the 3D map\'s files are, and the file is there by then', () => {
  const h = readFileSync(__dirname + '/../index.html', 'utf8'), at = s => { const i = h.indexOf(s); assert.ok(i > 0, s); return i; }; assert.ok(at('src="js/guard3d.js"') < at('Guard3D.open()')); assert.ok(at('Guard3D.open()') < at('three.min.js')); assert.ok(at('id="toast"') < at('src="js/guard3d.js"'));
});
