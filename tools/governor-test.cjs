'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');

// The 3D map's governor (js/map3d.js: gov, probe, govern) lowers the picture's quality when frames take long to draw. It must not when what took long was the making of buildings, which goes on
// between the draws: on the phone that work is there in most frames of a map that is moved, and the owner will not have a lower picture for it. The engine's own lines are run here, cut out of the
// file by the lines they begin and end with, on a clock and a screen of the test's own; the map round them is stood in for
const src = readFileSync(__dirname + '/../js/map3d.js', 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, 'js/map3d.js holds the lines from "' + a.slice(0, 40) + '"'); assert.equal(src.indexOf(a, i + 1), -1, 'once: ' + a.slice(0, 40)); return src.slice(i, j); };
const GOV = cut("    const gov = { ts: []", '    // the next frame of ambient motion'), WK = cut('    const wk = { now: false', '\n');
const GIVE = cut('    function rbBegin(', '    // (rbDone:'), UP = cut('    function rbGiveUp(e) {', '    // ---- the parks (js/map3d/parks.js');

// one phone: its quality level, and frames given to the governor. frame(gap, made): the camera moved, gap ms after the frame before, and something was made in between or not
function phone({ PH = true, idle = 16.7, pinned = -1 } = {}) {
  let clock = 0; const raf = [], stored = [], env = { now: () => clock, stored };
  const run = new Function('env', `'use strict'; const PH = ${PH}, SW = { q: ${pinned}, shadows: true }, now = env.now, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), Q = { level: 0, cap: [2, 3] }, TQ = {}, key = {}, lvQ = {}, coarse = true, dead = false, ptrs = new Map(), SHARP = true, SHARP_PACE = 21,
    POST = { live: () => !Q.postOff && Q.post !== false, free() {}, freeSharp() {} }, SP = { off: false, fails: 0 }; Q.post = true; let needs = false, shadowDirty = false, pr = 3; const prOf = () => Q.level >= 6 ? 1.5 : Q.level === 0 && !SP.off && !Q.postOff ? 3 : 2, setPR = p => { pr = p; }, kick = () => {};
    const sessionStorage = { setItem: (k, v) => env.stored.push([k, v]) }, requestAnimationFrame = f => env.raf.push(f);
    const sharpDrop = () => { if (SP.off || pr <= 2) return false; SP.off = true; SP.fails++; setPR(2); gov.ts.length = 0; gov.good = 0; gov.skip = 10; gov.at = now(); gov.probeAt = 0; return true; };
    ${WK}\n${GOV}
    return { gov, Q, SP, worked, workT, govern, probe, get pr() { return pr; } };`);
  env.raf = raf; const M = run(env); M.gov.idle = idle; M.gov.min = idle || Infinity; clock = 1e5;   // (the screen's pace known, and drawn at once before)
  return { M, stored, raf, tick: ms => { clock += ms; }, frames(n, gap, made) { for (let i = 0; i < n; i++) { clock += gap; if (made) M.worked(); M.govern(gap, true, true); } }, get state() { return [M.Q.level, M.pr, !!M.SP.off, !!M.Q.postOff]; } };
}

test('the governor: frames made long by the making of buildings lower nothing, however many and however long', () => {
  for (const gap of [33.3, 50, 83.3]) { const p = phone(); p.frames(2000, gap, true); assert.deepEqual(p.state, [0, 3, false, false], 'gaps of ' + gap + ' ms'); assert.equal(p.M.gov.ts.length, 0, 'none was judged'); }
});

test('the governor: nor do the frames after one in which something was made, and those are not counted as fast', () => {
  const p = phone(); for (let i = 0; i < 1000; i++) { p.frames(1, 50, true); p.frames(1, 50, false); } assert.deepEqual(p.state, [0, 3, false, false]); assert.equal(p.M.gov.ts.length, 0);
  // (and a frame out of the reach of both is judged)
  p.frames(1, 16.7, false); assert.equal(p.M.gov.ts.length, 1);
});

test('the governor: slow drawing with nothing being made still steps down, in the same order, and comes back', () => {
  const p = phone(); p.frames(45, 33.3, false); assert.deepEqual(p.state, [0, 2, true, false], 'the sharp picture at rest first'); p.frames(36, 33.3, false); assert.deepEqual(p.state, [0, 2, true, true], 'then the last stage'); p.frames(36, 33.3, false); assert.equal(p.M.Q.level, 2, 'then a level');
  p.frames(3000, 16.7, false); assert.equal(p.M.Q.level, 0, 'back at the top');
});

test('the governor: eight very long frames in a row take two steps at once, but only where nothing was made in them', () => {
  const a = phone(), b = phone(); for (const p of [a, b]) { p.M.SP.off = true; p.M.Q.postOff = true; } a.frames(12, 90, false); b.frames(12, 90, true); assert.equal(a.M.Q.level, 2); assert.equal(b.M.Q.level, 0);
});

test('the governor: with ?m3d-phone=old it is as it was, work or none, and keeps its level for the next load of the tab', () => {
  const p = phone({ PH: false }); p.frames(150, 33.3, true); assert.ok(p.M.Q.level >= 2); assert.ok(p.stored.length > 0); assert.equal(p.stored[0][0], 'sbs-map3d-q2');
  const q = phone(); q.frames(150, 33.3, false); assert.ok(q.M.Q.level >= 2); assert.equal(q.stored.length, 0, 'the new one starts every load at the top');
});

test('the probe of the screen: a gap in which something was made is left out', () => {
  const go = (PH, made) => { const p = phone({ PH, idle: 0 }); p.M.probe(); let t = 0; for (let i = 0; i < 40 && p.raf.length; i++) { const busy = made(i); t += busy ? 50 : 16.7; if (busy) p.M.worked(); p.raf.shift()(t); } return [+p.M.gov.idle.toFixed(1), p.M.gov.probing]; };
  assert.deepEqual(go(true, i => i % 3 !== 0), [16.7, false]); assert.deepEqual(go(false, i => i % 3 !== 0), [50, false], 'as it was: the work read as a slow screen'); assert.deepEqual(go(true, () => true), [0, false], 'no clean gap in 30 frames: no reading, and another time');
});

test('a step of a shape of real buildings throws: the shape in the making is let go with the rest', () => {
  const said = [], rb = { job: null, gen: { STEPS: [] }, fresh: 0, queue: [{ k: 1 }], chunks: new Map(), tall: [], slots: [] };
  const M = new Function('rb', 'console', `'use strict'; const now = () => 0, unit = () => {}, landG = {}, placeData = [], TW = 0, placeTex = {}, fab = { chunks: new Map(), queue: [], key: '', fresh: {} }, nearDrop = () => {}, rbDrop = () => {}, fabDrop = () => {}; let shadowDirty = false;\n${GIVE}\n${UP}\nreturn { rbBegin, rbAdvance, rbGiveUp };`)(rb, { warn: s => said.push(s) });
  M.rbBegin('real', () => (function* () { yield 0; throw new Error('forced'); })(), () => assert.fail('nothing joins')); assert.ok(rb.job);
  try { M.rbAdvance(1e9); assert.fail('it throws'); } catch (e) { assert.equal(e.message, 'forced'); M.rbGiveUp(e); }
  assert.equal(rb.job, null); assert.equal(rb.gen, null); assert.equal(rb.queue.length + (rb.job ? 1 : 0), 0, 'what stats() gives as the queue'); assert.equal(said.length, 1); assert.equal(M.rbAdvance(1e9), true);
});
