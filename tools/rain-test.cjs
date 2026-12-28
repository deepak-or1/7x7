'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');

// The rain over the 3D map (js/map3d.js, "the rain"): laid in the map's own frame, so that a map moved in the rain on a phone costs what it does in clear weather, and moved on over the finished frame
// while the map sleeps; with ?m3d-rain=old, or where a frame cannot hold it, on a canvas of its own as before. The engine's own lines are run here, cut out of the file, with the map, the screen's
// frames, the canvas and the graphics card stood in for
const src = readFileSync(__dirname + '/../js/map3d.js', 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, 'js/map3d.js holds the lines from "' + a.slice(0, 40) + '"'); assert.equal(src.indexOf(a, i + 1), -1, 'once: ' + a.slice(0, 40)); return src.slice(i, j); };
const RAIN = cut('    const RAINGL = ', '    // ---- the camera ----');

// one map on one screen. fall(k): the weather; frame(): a frame of the map's own (moving: more to come, else the last before it rests); wait(ms): the screen's refreshes go by, 60 a second, with nothing asked of the map
function map({ old = false, W = 402, H = 714, dpr = 3, sharp = true, phone = true, post = true, still = false } = {}) {
  const log = { laid: 0, again: 0, own: 0, cleared: 0, kicks: 0, warned: [], streaks: [] }, cls = new Set(), raf = [], heard = {}, canvases = []; let clock = 1000;
  const g2 = { setTransform() {}, clearRect() { log.cleared++; log.own++; log.streaks = []; }, createLinearGradient: (...a) => (log.streaks.push(a), { addColorStop() {} }), beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  class V { set(...a) { this.v = a; return this; } }
  const geo = () => ({ attributes: {}, disposed: false, setAttribute(k, a) { this.attributes[k] = a; }, setIndex() {}, dispose() { this.disposed = true; } });
  const THREE = { Vector2: V, Vector3: V, BufferGeometry: function () { return geo(); }, InstancedBufferGeometry: function () { return geo(); }, BufferAttribute: function (array) { this.array = array; }, InstancedBufferAttribute: function (array) { this.array = array; this.setUsage = () => this; },
    ShaderMaterial: function (o) { Object.assign(this, o); this.dispose = () => { log.freed = (log.freed || 0) + 1; }; }, Mesh: function (g, m) { this.geometry = g; this.material = m; }, Scene: function () { this.children = []; this.add = m => this.children.push(m); }, Camera: function () {} };
  const env = { THREE, log, g2, W, H, dpr, pr: dpr, sharp, phone, still, old,
    POST: post ? { keep: false, on: true, kept: false, live() { return this.on; }, again() { if (!this.kept) return false; log.again++; return true; } } : null,
    renderer: { autoClear: true, bad: false, info: { render: { calls: 5, triangles: 100 } }, setRenderTarget() {}, render(s) { assert.equal(this.autoClear, false, 'the map under it is not cleared'); log.laid++; const a = s.children[0].geometry.attributes; log.at = Array.from(a.aAt.array); this.info.render.calls = 1; }, properties: { get: () => ({ currentProgram: { diagnostics: env.renderer.bad ? { runnable: false } : undefined } }) } },
    document: { hidden: false, documentElement: { classList: { contains: c => cls.has(c) } }, createElement: () => { const c = { setAttribute() {}, getContext: () => g2, remove() { canvases.splice(canvases.indexOf(c), 1); } }; return c; } },
    requestAnimationFrame: f => (raf.push(f), raf.length), cancelAnimationFrame: () => { raf.length = 0; }, MutationObserver: class { constructor(f) { heard.cls = f; } observe() {} disconnect() { heard.cls = null; } }, RM: { matches: still, addEventListener: (k, f) => { heard.rm = f; } } };
  const run = new Function('env', 'canvases', `'use strict'; const { THREE, POST, renderer, document, requestAnimationFrame, cancelAnimationFrame, MutationObserver, RM } = env, W = env.W, H = env.H, dpr = env.dpr, SHARP = env.sharp, Q = { post: true, postOff: false, level: 0 }, SP = { off: false }, gov = { probing: false }, stat = {}, sig = null, window = { devicePixelRatio: env.dpr };
    const qsv = k => k === 'rain' && env.old ? 'old' : null, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), isPhone = () => env.phone, glc = { after: c => canvases.push(c) }, console = { warn: s => env.log.warned.push(s) }; let pr = env.pr, dark = false, dead = false, held = false, raf = 0, ambTimer = 0, moving = false; const hid = () => document.hidden || held;
    ${RAIN}
    return { rain, rainSet, rainSize, rainDraw, rainFrame, rainGo, rainFit, rainBig, Q, SP, gov, stat, set(o) { if ('pr' in o) pr = o.pr; if ('dark' in o) dark = o.dark; if ('held' in o) held = o.held; if ('raf' in o) raf = o.raf; if ('amb' in o) ambTimer = o.amb; if ('moving' in o) moving = o.moving; } };`);
  const M = run(env, canvases);
  const step = ms => { clock += ms; const l = raf.splice(0); for (const f of l) f(clock); };
  const m = { M, env, log, raf, canvases, cls, heard, get running() { return raf.length > 0; }, step,
    fall(k) { M.rainSet(k); }, wait(ms) { for (let i = Math.round(ms * 0.06); i > 0; i--) step(1000 / 60); },
    frame(more) { M.set({ raf: 0 }); M.rain.t = clock; if (env.POST) { env.POST.keep = M.rain.k > 0 && M.rainFit(); env.POST.kept = env.POST.keep; } M.rainFrame(); M.set({ raf: more ? 1 : 0 }); if (!more) M.rainGo(); },
    move(ms) { for (let i = Math.round(ms * 0.06); i > 0; i--) { step(1000 / 60); m.frame(true); } }, get at() { return M.rain.drops.map(d => [d.x, d.y]); } };
  return m;
}

test('the rain: how many streaks fall goes by the size of the map on the screen and how hard it rains, the same in the frame and on a canvas of its own', () => {
  for (const [W, H, k, n] of [[402, 714, 0.7, 112], [402, 714, 1, 138], [402, 714, 0.35, 81], [390, 844, 0.7, 128], [1180, 820, 0.7, 375]]) for (const old of [false, true]) { const m = map({ W, H, old }); m.fall(k); assert.equal(m.M.rain.drops.length, n, `${W}x${H} at ${k}${old ? ', old' : ''}`); }
  const m = map(); m.fall(0.7); const far = m.M.rain.drops.filter(d => d.w === 0.55), near = m.M.rain.drops.filter(d => d.w === 0.85); assert.deepEqual([far.length, near.length], [93, 19]);
  assert.ok(far.every(d => d.len >= 7 && d.len <= 14 && d.v >= 900 && d.v <= 1150)); assert.ok(near.every(d => d.len >= 16 && d.len <= 30 && d.v >= 1500 && d.v <= 1900));
});

test('the rain: no second canvas over the map; every frame of a map that moves holds it, in one draw call more, and no loop of its own runs meanwhile', () => {
  const m = map(); m.fall(0.7); assert.equal(m.canvases.length, 0); m.frame(true); m.step(1000 / 60); assert.equal(m.running, false);
  const n = m.log.laid; m.move(1000); assert.equal(m.log.laid - n, 60, 'in each of the 60 frames'); assert.equal(m.log.again, 0); assert.equal(m.log.own, 0); assert.equal(m.env.renderer.autoClear, true);
  m.env.renderer.info.render.calls = 70; m.frame(true); assert.equal(m.env.renderer.info.render.calls, 71); assert.equal(m.running, false);
  assert.ok(m.M.stat.rainFrames >= 29 && m.M.stat.rainFrames <= 31, 'it moves on 30 times in that second, not at every frame: ' + m.M.stat.rainFrames);
});

test('the rain: the streaks are where they are on the canvas of its own, at the start and after they have fallen', () => {
  const a = map(), b = map({ old: true }); for (const m of [a, b]) m.fall(0.7); a.frame(false); assert.equal(b.log.streaks.length, 112);
  const heads = () => { const s = b.log.streaks; for (let i = 0; i < s.length; i++) for (const j of [0, 1]) assert.ok(Math.abs(s[i][2 + j] - a.log.at[i * 2 + j]) < 1e-3, `streak ${i}`); }; heads();
  for (let i = 0; i < 200; i++) { a.M.rainDraw(0.04); b.M.rainDraw(0.04); } a.frame(false); heads();
});

test('the rain: over a map at rest it falls on by itself, from the finished frame and with nothing asked of the map; 24 times a second at most', () => {
  const m = map(); m.fall(0.7); m.frame(false); const at = m.at; m.env.renderer.info.render.calls = 71; m.wait(1000); assert.equal(m.env.renderer.info.render.calls, 71, 'stats() goes on giving the map\'s own frame'); assert.ok(m.log.again >= 18 && m.log.again <= 24, String(m.log.again)); assert.equal(m.log.laid, m.log.again + 1); assert.notDeepEqual(m.at, at);
  // (the ambient motion's frames hold it: between them it waits; where they do not come it goes on)
  const n = m.log.again; m.M.set({ amb: 1 }); for (let i = 0; i < 30; i++) { m.step(1000 / 60); m.step(1000 / 60); m.frame(false); } assert.equal(m.log.again, n); m.wait(500); assert.ok(m.log.again > n);
  // no finished frame kept: nothing is laid over what is not there, and it goes on when there is one
  m.M.set({ amb: 0 }); m.env.POST.kept = false; const l = m.log.laid; m.wait(200); assert.equal(m.log.laid, l); assert.ok(m.running); m.env.POST.kept = true; m.wait(200); assert.ok(m.log.laid > l);
});

test('the rain: it stops while the page is hidden, the map held or under the phone\'s full sheet, and starts again after', () => {
  for (const old of [false, true]) for (const [off, on] of [[m => { m.env.document.hidden = true; }, m => { m.env.document.hidden = false; m.M.rainGo(); }], [m => m.M.set({ held: true }), m => { m.M.set({ held: false }); m.M.rainGo(); }], [m => m.cls.add('sheet-full'), m => { m.cls.delete('sheet-full'); m.heard.cls(); }]]) {
    const m = map({ old }); m.fall(0.7); m.frame(false); m.wait(300); assert.ok(m.running); off(m); m.wait(100); assert.equal(m.running, false); const n = [m.log.laid, m.log.own, m.log.again], at = m.at; m.wait(500); assert.deepEqual([m.log.laid, m.log.own, m.log.again], n); assert.deepEqual(m.at, at);
    on(m); assert.ok(m.running); m.wait(200); assert.ok(m.log.laid + m.log.own > n[0] + n[1]); }
  const wide = map({ phone: false, dpr: 2, sharp: false }); wide.fall(0.7); wide.frame(false); wide.cls.add('sheet-full'); wide.wait(200); assert.ok(wide.running, 'a wide screen has no such sheet');
});

test('the rain: under reduced motion one still picture of it, in every frame the map draws', () => {
  for (const old of [false, true]) { const m = map({ still: true, old }); m.fall(0.7); m.frame(false); assert.equal(m.running, false); const at = m.at; m.move(300); m.frame(false); assert.deepEqual(m.at, at); assert.equal(m.running, false); assert.ok(old ? m.log.own === 1 : m.log.laid > 10); }
  const m = map(); m.fall(0.7); m.frame(false); m.wait(100); m.env.RM.matches = true; m.wait(50); assert.equal(m.running, false); m.env.RM.matches = false; m.heard.rm(); assert.ok(m.running);
});

test('the rain: it ends and nothing of it is left; in clear weather nothing of it is ever made', () => {
  for (const old of [false, true]) { const m = map({ old }); m.fall(0.7); m.frame(false); m.wait(100); m.fall(0); assert.equal(m.running, false); assert.equal(m.canvases.length, 0); assert.equal(m.M.rain.gl, null); assert.equal(m.M.rain.mo, null); assert.equal(m.env.POST.keep, false); if (!old) assert.equal(m.log.freed, 1); const n = m.log.laid; m.frame(false); m.wait(100); assert.equal(m.log.laid, n); assert.equal(m.running, false); }
  const m = map(); m.fall(0); m.move(200); m.frame(false); m.wait(200); assert.deepEqual([m.log.laid, m.log.again, m.log.own, m.canvases.length, m.running, m.M.rain.gl, m.M.rainBig()], [0, 0, 0, 0, false, null, false]);
});

test('the rain: where the frame cannot hold it as fine as the screen it has its own canvas, as before, and back', () => {
  const m = map(); m.fall(0.7); m.frame(false); m.M.Q.postOff = true; m.M.set({ pr: 2 }); m.frame(true); assert.equal(m.canvases.length, 1); assert.equal(m.canvases[0].width, 1206); assert.equal(m.canvases[0].height, 2142); assert.ok(m.running); assert.equal(m.env.POST.keep, false);
  const n = m.log.laid; m.move(200); assert.equal(m.log.laid, n); assert.ok(m.log.own > 3); m.M.Q.postOff = false; m.M.set({ pr: 3 }); m.frame(true); assert.equal(m.canvases.length, 0); assert.ok(m.log.laid > n);
  const none = map({ post: false }); none.fall(0.7); none.frame(false); assert.equal(none.canvases.length, 1); assert.equal(none.log.laid, 0); assert.ok(none.running);
  const bad = map(); bad.env.renderer.bad = true; bad.fall(0.7); bad.frame(false); assert.equal(bad.canvases.length, 1); assert.equal(bad.log.warned.length, 1); bad.frame(false); assert.equal(bad.log.warned.length, 1); assert.ok(bad.running);
});

test('the rain: on a phone the canvas keeps the screen\'s full size for it where the sharp frames are off, but does not grow under a finger', () => {
  const m = map(); assert.equal(m.M.rainBig(), false); m.fall(0.7); m.M.SP.off = true; m.M.set({ pr: 2 }); assert.equal(m.M.rainBig(), true); m.M.set({ moving: true }); assert.equal(m.M.rainBig(), false); m.M.set({ pr: 3 }); assert.equal(m.M.rainBig(), true); m.M.Q.postOff = true; assert.equal(m.M.rainBig(), false);
  assert.match(src, /sharpCan\(\) \|\| rainBig\(\) \? 3 : 2/);
});

test('the rain: ?m3d-rain=old is the canvas of its own on its own loop, and asks nothing of the map\'s frames', () => {
  const m = map({ old: true }); m.fall(0.7); assert.equal(m.canvases.length, 1); m.move(1000); assert.equal(m.log.laid, 0); assert.equal(m.log.again, 0); assert.equal(m.env.POST.keep, false); assert.ok(m.log.own >= 18 && m.log.own <= 25, String(m.log.own)); assert.ok(m.running); assert.equal(m.M.rainBig(), false);
});
