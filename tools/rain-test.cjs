'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');

// The rain over the 3D map (js/map3d.js, "the rain"): laid in the map's own frame, so that a map moved in the rain on a phone costs what it does in clear weather, and moved on over the finished frame
// whenever the scene is not drawn; with ?m3d-rain=old, or where a frame cannot hold it, on a canvas of its own as before. The engine's own lines are run here, cut out of the file: the rain, the frame loop
// (kick, draw, the sharp frames of a phone) and draw3, over the whole of js/map3d/post.js. The scene, the screen's refreshes, the page and the graphics card are stood in for
const src = readFileSync(__dirname + '/../js/map3d.js', 'utf8'), postSrc = readFileSync(__dirname + '/../js/map3d/post.js', 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, 'js/map3d.js holds the lines from "' + a.slice(0, 40) + '"'); assert.equal(src.indexOf(a, i + 1), -1, 'once: ' + a.slice(0, 40)); return src.slice(i, j); };
const CODE = [cut('    const RAINGL = ', '    // ---- the camera ----'), cut('    function ambArm(ms)', '\n'), cut('    // ---- the frame loop: drawn on demand ----', '    // ---- hit testing: the same hits'), cut('    const draw3 = () => {', '    // motion: a landmark\'s model that comes into sight')].join('\n');
const FRAME = 1000 / 60, SCENE = 70, TRIS = 5000;   // (what the stood-in scene counts: draw calls and triangles)

// the graphics card and three.js, as far as post.js and the rain ask. Each render is noted; canvas: what the canvas holds since the last refresh (which scene, and the streaks' places over it), seen: what the screen shows
function card(size) {
  class V { constructor(x = 0, y = 0, z = 0, w = 0) { this.set(x, y, z, w); } set(x = 0, y = 0, z = 0, w = 0) { Object.assign(this, { x, y, z, w }); return this; } }
  const G = { scenes: 0, again: 0, laid: 0, canvas: null, seen: null, open: false, to: null, geos: [], mats: [], targets: [], noShader: false, glError: 0, SCENE: { fog: null } };
  class Geo { constructor() { this.attributes = {}; G.geos.push(this); } setAttribute(k, a) { this.attributes[k] = a; return this; } setIndex() {} dispose() { this.gone = true; } }
  class Attr { constructor(array) { this.array = array; } setUsage() { return this; } }
  const THREE = { Vector2: V, Vector3: V, Vector4: V, BufferGeometry: Geo, InstancedBufferGeometry: Geo, BufferAttribute: Attr, InstancedBufferAttribute: Attr, DepthTexture: class { dispose() {} }, ShaderChunk: {}, RedFormat: 'r', RGFormat: 'rg', RGBAFormat: 'rgba',
    ShaderMaterial: class { constructor(o) { Object.assign(this, o); G.mats.push(this); } dispose() { this.gone = true; } }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }, Scene: class { constructor() { this.children = []; } add(m) { this.children.push(m); } }, Camera: class {},
    WebGLRenderTarget: class { constructor(w, h, o) { Object.assign(this, o, { isWebGLRenderTarget: true, width: w, height: h, texture: { format: o.format, of: this } }); G.targets.push(this); } dispose() { this.gone = true; } } };
  const gl = { getError: () => { const e = G.glError; G.glError = 0; return e; }, fenceSync: () => 1, deleteSync() {}, flush() {}, getSyncParameter: () => 1 };
  const renderer = { autoClear: true, capabilities: { isWebGL2: true }, info: { render: { calls: 0, triangles: 0 } }, getContext: () => gl, getDrawingBufferSize: v => v.set(...size()), setPixelRatio() {}, setSize() { G.canvas = null; }, setRenderTarget(t) { G.to = t; },
    properties: { get: m => ({ currentProgram: { diagnostics: G.noShader && m.uniforms.uPr ? { runnable: false } : undefined } }) },
    render(s) { const ir = this.info.render, to = G.to, put = n => { if (to) { assert.ok(!to.gone, 'not into a picture that was let go'); to.holds = n; } else { G.canvas = { scene: n, rain: null }; if (!G.open) G.again++; G.open = false; } };
      if (s === G.SCENE) { G.scenes++; G.open = true; ir.calls = SCENE; ir.triangles = TRIS; return put(G.scenes); }
      const q = s.children[0], a = q.geometry.attributes; ir.calls = 1;
      if (a.aAt) { assert.equal(to, null); assert.equal(this.autoClear, false, 'the map under it is not cleared'); assert.ok(G.canvas && !q.geometry.gone, 'laid over a whole picture, never over an empty canvas'); G.laid++; G.canvas.rain = Array.from(a.aAt.array); return; }
      const t = q.material.uniforms.tC; assert.ok(!t || !t.value.of.gone, 'not from a picture that was let go'); ir.triangles = 1; put(t ? t.value.of.holds : 0); } };
  return { G, THREE, renderer };
}
const stageOf = (THREE, renderer, o) => { const window = { M3D: {} }; new Function('window', 'location', 'console', postSrc)(window, { search: '' }, { warn: s => { throw new Error(s); } }); return window.M3D.post.make(THREE, renderer, o); };

// one map on one screen. fall(k): the weather turns; step(ms): one refresh of the screen; wait(ms): refreshes go by, 60 a second; drag(ms): a finger moves on the map meanwhile; S: what goes on in the map (names: names fade; pumps: buildings are being made; late: landmarks on their way; anim: the scene moves by itself; amb: the ambient motion; cost: how many ms a drawn scene takes)
function map({ old = false, W = 402, H = 714, dpr = 3, phone = true, coarse = phone, post = true, still = false } = {}) {
  const log = { own: 0, warned: [], streaks: [] }, cls = new Set(), heard = {}, canvases = [], S = { k: 0, names: false, pumps: false, late: false, anim: false, amb: false, cost: 0 }; let clock = 1000, beat = 1000, ids = 0, raf = [], timers = [], M = null;
  const { G, THREE, renderer } = card(() => [Math.round(W * M.pr), Math.round(H * M.pr)]), SHARP = post && coarse && dpr > 2, POST = post ? stageOf(THREE, renderer, { aa: true, own: SHARP, lean: SHARP }) : null;
  const g2 = { setTransform() {}, clearRect() { log.own++; log.streaks = []; }, createLinearGradient: (...a) => (log.streaks.push(a), { addColorStop() {} }), beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  const env = { W, H, dpr, POST, SHARP, S, THREE, renderer, coarse, scene: G.SCENE, now: () => clock, spend: () => { clock += S.cost; }, qsv: k => k === 'rain' && old ? 'old' : null, isPhone: () => phone, glc: { after: c => canvases.push(c) }, console: { warn: s => log.warned.push(s) }, window: { devicePixelRatio: dpr },
    document: { hidden: false, documentElement: { classList: { contains: c => cls.has(c) } }, createElement: () => { const c = { setAttribute() {}, getContext: () => g2, remove() { canvases.splice(canvases.indexOf(c), 1); } }; return c; } },
    requestAnimationFrame: f => (raf.push([++ids, f]), ids), cancelAnimationFrame: id => { raf = raf.filter(r => r[0] !== id); }, setTimeout: (f, ms) => (timers.push([++ids, clock + ms, f]), ids), clearTimeout: id => { timers = timers.filter(r => r[0] !== id); },
    MutationObserver: class { constructor(f) { heard.cls = f; } observe() {} disconnect() { heard.cls = null; } }, RM: { matches: still, addEventListener: (k, f) => { heard.rm = f; } } };
  M = new Function('env', `'use strict'; const { W, H, dpr, POST, SHARP, S, THREE, renderer, coarse, scene, now, qsv, isPhone, glc, console, window, document, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, MutationObserver, RM, spend } = env, no = () => {}, AH = null, M3D = {}, NAV = true, PH = true, CAP = 1, LG = null, HOODS = [], AMB_GAP = 1000 / 30, SW = { capOld: false, pumpOld: false, q: -1 }, T = {}, sig = null, o = {},
      Q = { level: 0, post: true, postOff: false, cap: [2, 3] }, gov = { idle: 16.7, cap: 0, probing: false, ts: [] }, wk = { n: 0 }, stat = { firstFrame: 0, frames: 0, amb: 0, busyAt: 0 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, sh = {}, addQ = [], upQ = [], fresh = [], pk = null, ptrs = new Map(), lblA = new Map(), lbl = {}, area = { id: 'bay' }, land = {}, fogBank = null, fogWide = null,
      cur = { cx: 0, cz: 0, w: 3, th: 0, off: 0, hk: 0, hs: false, hp: null }, goal = Object.assign({}, cur), north = { hidden: true, firstChild: { style: {} } }, camera = { position: { x: 0, y: 5, z: 0 }, fov: 40, aspect: W / H, near: 1, far: 99 }, camOf = () => ({ vex: 1, px: 0, py: 5, pz: 0 }), planeAt = () => [0, 0], focusY = () => 0, hid = () => document.hidden || held, ambOn = () => S.amb, giveUp = e => { throw e; };
    let pr = Math.min(dpr, 3), raf = 0, rafOwn = 0, lastT = 0, govT = 0, lastDraw = 0, needs = false, moving = false, dark = false, dead = false, held = false, ready = true, mode = 'still', fly = null, glide = null, tight = null, g2 = null, ptrMv = false, onDraw = null, EVa = null, fAcc = null, colAnim = false, colNow = [], colTo = [], paintAll = false, tiles = null, nLens = 1, pkLens = null, C = null, vex = 1, ambTick = false, ambLast = 0, ambT = 0, ambTimer = 0, olAnim = false, me = null, CUT = null, near3 = null, meTimer = 0, moreT = 0, firstFade = false, shadowDirty = false, softT = 0,
      skyS = { area: 'bay' }, skyDirty = false, skyKey = '0', sunKey = '', sunAt = 0;
    const applyLook = () => { rainSet(S.k); needs = true; }, refreshPalette = () => { skyKey = String(S.k); }, sync = no, worked = no, govern = no, probe = no, prepare = () => false, stepLifts = () => false, updateScene = () => { spend(); return S.anim; }, inView = no, lvSkip = no, upOne = () => null, offView = no, backView = no, addOne = () => 0, drawOverlay = () => S.names, byFrame = () => true, pumpWork = () => S.pumps, pumpTurn = no, pumpsGo = no, restArm = no, arDue = () => S.late, arFrame = no, arMine = () => false, lvDue = () => false, lvTurn = no;
    ${CODE}
    return { rain, rainSet, rainDraw, rainGo, rainFit, Q, SP, gov, stat, kick, ptrs, get pr() { return pr; }, get raf() { return raf; }, sky() { skyDirty = true; kick(); }, finger(on) { if (on) { ptrs.set(1, {}); ptrMv = true; needs = true; } else ptrs.clear(); kick(); }, dirty() { needs = true; kick(); }, set held(v) { held = v; }, restored() { SP.lost = true; SP.on = false; POST.freeSharp(); needs = true; kick(); } };`)(env);
  const step = (ms = FRAME) => { beat += ms; clock = Math.max(clock, beat); G.canvas = null; for (const t of timers.filter(t => t[1] <= clock)) { timers = timers.filter(q => q !== t); t[2](); } const l = raf; raf = []; for (const [, f] of l) f(beat); if (G.canvas) G.seen = G.canvas; };
  const m = { M, S, G, POST, env, log, canvases, cls, heard, step, get running() { return !!M.rain.raf; }, get at() { return M.rain.drops.map(d => [d.x, d.y]); }, get counts() { return [renderer.info.render.calls, renderer.info.render.triangles]; },
    fall(k) { S.k = k; M.sky(); M.dirty(); step(); return m; }, wait(ms, each) { for (let i = Math.round(ms / FRAME); i > 0; i--) { if (each) each(); step(); } return m; }, drag(ms) { m.wait(ms, () => M.finger(true)); return m; }, lift() { M.finger(false); return m; }, rest() { M.finger(false); return m.wait(1000); },
    // (for so long: the longest time the drops stood still, how much time they were moved on by for each second, and whether the screen then showed them where they are)
    watch(ms, each) { let last = beat, gap = 0, sum = 0, shown = true; const from = beat; m.wait(ms, () => { if (each) each(); const a = M.rain.drops.map(d => d.y); m.after = () => { const s = Math.max(0, ...M.rain.drops.map((d, i) => (d.y - a[i]) / d.v)); if (s > 0) { gap = Math.max(gap, beat - last); last = beat; sum += s; if (!M.rain.cv && !(G.seen.rain && Math.abs(G.seen.rain[1] - M.rain.drops[0].y) < 1e-3)) shown = false; } }; }); return { gap: Math.max(gap, beat - last), speed: sum * 1000 / (beat - from), shown }; } };
  const s0 = m.step; m.step = step; m.wait = (ms, each) => { for (let i = Math.round(ms / FRAME); i > 0; i--) { m.after = null; if (each) each(); s0(); if (m.after) m.after(); } return m; };
  return m;
}

test('the rain: how many streaks fall goes by the size of the map on the screen and how hard it rains, the same in the frame and on a canvas of its own', () => {
  for (const [W, H, k, n] of [[402, 714, 0.7, 112], [402, 714, 1, 138], [402, 714, 0.35, 81], [390, 844, 0.7, 128], [1180, 820, 0.7, 375]]) for (const old of [false, true]) { const m = map({ W, H, old }).fall(k); assert.equal(m.M.rain.drops.length, n, `${W}x${H} at ${k}${old ? ', old' : ''}`); }
  const m = map().fall(0.7), far = m.M.rain.drops.filter(d => d.w === 0.55), near = m.M.rain.drops.filter(d => d.w === 0.85); assert.deepEqual([far.length, near.length], [93, 19]);
  assert.ok(far.every(d => d.len >= 7 && d.len <= 14 && d.v >= 900 && d.v <= 1150)); assert.ok(near.every(d => d.len >= 16 && d.len <= 30 && d.v >= 1500 && d.v <= 1900));
});

test('the rain: no second canvas over the map; every frame of a map that moves holds it, in one draw call more than in clear weather, and no loop of its own runs meanwhile', () => {
  const m = map().fall(0.7), dry = map().fall(0); assert.equal(m.canvases.length, 0); m.drag(100); const n = m.G.laid, s = m.G.scenes, f = m.M.stat.rainFrames; m.wait(1000, () => { m.M.finger(true); assert.equal(m.running, false); });
  assert.equal(m.G.scenes - s, 60); assert.equal(m.G.laid - n, 60, 'in each of the 60 frames'); assert.equal(m.G.again, 0); assert.equal(m.log.own, 0); assert.equal(m.env.renderer.autoClear, true);
  dry.drag(100); assert.deepEqual(m.counts, [dry.counts[0] + 1, dry.counts[1] + 2 * 112], 'for stats(): the frame and the rain\'s one call, two triangles a streak');
  const moves = m.M.stat.rainFrames - f; assert.ok(moves >= 29 && moves <= 31, 'they move on 30 times in that second, not at every frame: ' + moves); const w = m.watch(2000, () => m.M.finger(true)); assert.ok(w.shown && w.gap <= 34 && w.speed > 0.97 && w.speed < 1.03, JSON.stringify(w));
});

test('the rain: the streaks are where they are on the canvas of its own, at the start and after they have fallen', () => {
  const a = map({ still: true }).fall(0.7), b = map({ still: true, old: true }).fall(0.7); assert.equal(b.log.streaks.length, 112);
  const heads = () => { const s = b.log.streaks; for (let i = 0; i < s.length; i++) for (const j of [0, 1]) assert.ok(Math.abs(s[i][2 + j] - a.G.seen.rain[i * 2 + j]) < 1e-3, `streak ${i}`); }; heads();
  for (let i = 0; i < 200; i++) { a.M.rainDraw(0.04); b.M.rainDraw(0.04); } a.M.dirty(); a.step(); heads();
});

test('the rain: over a map at rest it falls on by itself, over the finished frame and without the scene; 24 times a second at most', () => {
  for (const o of [{}, { phone: false, dpr: 2 }]) { const m = map(o).fall(0.7); m.drag(200); m.rest(); assert.equal(m.M.SP.on, !o.dpr, 'a phone\'s sharp frame'); const s = m.G.scenes, n = m.G.again, c = m.counts, w = m.watch(1000); assert.equal(m.G.scenes, s, 'the map sleeps'); assert.equal(m.G.seen.scene, s); assert.deepEqual(m.counts, c, 'stats() goes on giving the map\'s own frame');
    assert.ok(m.G.again - n >= 18 && m.G.again - n <= 24, String(m.G.again - n)); assert.ok(w.shown && w.gap <= 51 && w.speed > 0.97 && w.speed < 1.03, JSON.stringify(w)); }
  // (the ambient motion's frames hold it: between them it waits; where they do not come it goes on)
  const m = map().fall(0.7); m.S.amb = true; m.M.dirty(); m.wait(1000); const n = m.G.again, s = m.G.scenes, w = m.watch(1000); assert.ok(m.G.scenes - s >= 25); assert.equal(m.G.again, n); assert.ok(w.gap <= 51 && w.speed > 0.97 && w.speed < 1.03, JSON.stringify(w)); m.S.cost = 24; const late = m.watch(3000); assert.ok(late.gap <= 51 && late.speed > 0.97 && late.speed < 1.03, 'on a phone whose frames come late: ' + JSON.stringify(late)); m.S.amb = false; m.wait(500); assert.ok(m.G.again > n);
});

test('the rain: in the frames of the map that do not draw the scene it falls on as steadily as on a canvas of its own, and never at double speed', () => {
  // (names that fade, buildings in the making, landmarks on their way: each asks for frame after frame and the scene stands)
  const all = { names: true }, busy = [all, { pumps: true }, { late: true }, { names: true, amb: true }]; for (const why of busy) { const w = {}; for (const old of [false, true]) { const m = map({ old }).fall(0.7); m.drag(200); m.rest(); Object.assign(m.S, why); m.M.dirty(); m.wait(100); const s = m.G.scenes; w[old ? 'old' : 'now'] = m.watch(3000, () => { if (!why.amb) assert.ok(m.M.raf, 'the next frame is asked for'); }); if (!why.amb) assert.equal(m.G.scenes, s, 'the scene stands'); }
    const t = JSON.stringify([why, w]); assert.ok(w.now.gap <= w.old.gap + 1e-6 && w.now.gap <= 51, t); assert.ok(w.now.speed > 0.97 && w.now.speed < 1.03, t); assert.ok(w.now.shown, t); }
  // (now and then the scene is drawn in such a frame, and now and then no frame is asked for: still one mover at a time)
  const m = map().fall(0.7); m.rest(); let i = 0; const w = m.watch(5000, () => { i++; m.S.names = i % 40 < 25; if (i % 7 === 0) m.M.dirty(); else if (i % 11 === 0) m.M.kick(); }); assert.ok(w.gap <= 51 && w.speed > 0.97 && w.speed < 1.03 && w.shown, JSON.stringify(w));
  // (a pulse every other refresh or so, as the location's dot: a frame of the map's that draws no scene and asks for no next)
  const d = map().fall(0.7); d.rest(); i = 0; const v = d.watch(3000, () => { if (i++ % 2 === 0) d.M.kick(); }); assert.ok(v.gap <= 51 && v.speed > 0.97 && v.speed < 1.03, JSON.stringify(v));
  const still = map({ still: true }).fall(0.7); still.rest(); still.S.names = true; still.M.dirty(); const at = still.at; still.wait(500); assert.deepEqual(still.at, at, 'under reduced motion it stands');
});

test('the rain: with no finished frame to lay it over, the scene is drawn once more, which keeps one, and the drops go on', () => {
  for (const names of [false, true]) { const m = map().fall(0.7); m.rest(); m.S.names = names; m.M.dirty(); m.wait(500); assert.ok(m.POST.again()); m.POST.unkeep(); m.POST.freeSharp(); assert.equal(m.POST.again(), false); const s = m.G.scenes, w = m.watch(1000); assert.ok(m.G.scenes > s && m.G.scenes <= s + 2, 'drawn ' + (m.G.scenes - s)); assert.ok(w.gap <= 84 && w.shown, JSON.stringify(w)); }
});

test('the rain: it stops while the page is hidden, the map held or under the phone\'s full sheet, and starts again after', () => {
  for (const old of [false, true]) for (const [off, on] of [[m => { m.env.document.hidden = true; }, m => { m.env.document.hidden = false; m.M.rainGo(); }], [m => { m.M.held = true; }, m => { m.M.held = false; m.M.rainGo(); }], [m => m.cls.add('sheet-full'), m => { m.cls.delete('sheet-full'); m.heard.cls(); }]]) {
    const m = map({ old }).fall(0.7); m.rest(); assert.ok(m.running); off(m); m.wait(100); assert.equal(m.running, false); const n = [m.G.laid, m.log.own, m.G.again], at = m.at; m.wait(500); assert.deepEqual([m.G.laid, m.log.own, m.G.again], n); assert.deepEqual(m.at, at);
    on(m); assert.ok(m.running); m.wait(200); assert.ok(m.G.laid + m.log.own > n[0] + n[1]); }
  const wide = map({ phone: false, dpr: 2 }).fall(0.7); wide.cls.add('sheet-full'); wide.wait(200); assert.ok(wide.running, 'a wide screen has no such sheet');
});

test('the rain: under reduced motion one still picture of it, in every frame the map draws', () => {
  for (const old of [false, true]) { const m = map({ still: true, old }).fall(0.7); assert.equal(m.running, false); const at = m.at; m.drag(300); m.rest(); assert.deepEqual(m.at, at); assert.equal(m.running, false); if (old) assert.equal(m.log.own, 1); else { assert.equal(m.G.laid, m.G.scenes); assert.ok(m.G.seen.rain); } }
  const m = map().fall(0.7); m.wait(400); m.env.RM.matches = true; m.wait(50); assert.equal(m.running, false); m.env.RM.matches = false; m.heard.rm(); assert.ok(m.running);
});

test('the rain: it ends and nothing of it is left on the graphics card, however often it comes; in clear weather nothing of it is ever made', () => {
  for (const o of [{}, { old: true }, { phone: false, dpr: 2 }]) { const m = map(o).fall(0); m.drag(200); m.rest(); const left = () => [m.G.geos.filter(g => !g.gone).length, m.G.mats.filter(g => !g.gone).length, m.POST.bytes(), m.G.targets.filter(t => !t.gone).length], was = left();
    for (let i = 0; i < 4; i++) { m.fall(0.7); m.drag(200); m.rest(); assert.ok(o.old || left()[0] === was[0] + 1); m.fall(1); m.rest(); m.fall(0); assert.deepEqual(left(), was, 'at once'); m.rest(); assert.deepEqual(left(), was); }
    assert.equal(m.running, false); assert.equal(m.canvases.length, 0); assert.equal(m.M.rain.gl, null); assert.equal(m.M.rain.mo, null); assert.equal(m.POST.keep, false); const n = m.G.laid; m.drag(200); m.rest(); assert.equal(m.G.laid, n); assert.equal(m.G.seen.rain, null); }
  const m = map().fall(0); m.drag(200); m.rest(); assert.deepEqual([m.G.laid, m.G.again, m.log.own, m.canvases.length, m.running, m.M.rain.gl], [0, 0, 0, 0, false, null]);
});

test('the rain: the picture kept of a phone\'s sharp frame goes with the rain, or as soon as the rain is on its own canvas, though no sharp frame comes again; a light frame\'s stays', () => {
  const full = 1206 * 2142 * 4; for (const end of [m => { m.M.gov.idle = 33; m.fall(0); }, m => { m.M.gov.idle = 33; m.M.dirty(); }, m => { m.M.SP.off = true; m.M.SP.fails = 2; m.fall(0); }]) { const m = map().fall(0); m.drag(200); m.rest(); const dry = m.POST.bytes(); m.fall(0.7); m.rest(); assert.ok(m.M.SP.on); assert.equal(m.POST.bytes(), dry + full);
    end(m); m.rest(); assert.equal(m.M.SP.on, false); assert.ok(m.POST.bytes() <= dry, `${m.POST.bytes()} after, ${dry} before`); assert.equal(m.POST.again(), false); }
  // (at once, with no frame drawn after it; and where the frame turns out not to be able to hold the rain)
  for (const o of [{}, { phone: false, dpr: 2 }]) { const m = map(o).fall(0); m.drag(200); m.rest(); const dry = m.POST.bytes(); m.fall(0.7); m.rest(); assert.ok(m.POST.bytes() > dry); m.M.rainSet(0); assert.equal(m.POST.bytes(), dry); }
  const o = { phone: false, dpr: 2 }, bad = map(o), dry = map(o).fall(0); bad.G.noShader = true; bad.fall(0.7); assert.equal(bad.canvases.length, 1); assert.equal(bad.POST.bytes(), dry.POST.bytes());
});

test('the rain: where the frame cannot hold it as fine as the screen it has its own canvas, as before, and back', () => {
  const m = map().fall(0.7); m.rest(); m.M.Q.postOff = true; m.M.dirty(); m.step(); assert.equal(m.canvases.length, 1); assert.equal(m.canvases[0].width, 1206); assert.equal(m.canvases[0].height, 2142); assert.ok(m.running); assert.equal(m.POST.keep, false); m.wait(100);
  const n = m.G.laid, w = m.watch(1000); assert.equal(m.G.laid, n); assert.ok(w.gap <= 51 && w.speed > 0.9 && w.speed < 1.03, JSON.stringify(w)); m.M.Q.postOff = false; m.M.dirty(); m.step(); assert.equal(m.canvases.length, 0); assert.ok(m.G.laid > n); m.rest(); assert.ok(m.running);
  const none = map({ post: false }).fall(0.7); none.wait(200); assert.equal(none.canvases.length, 1); assert.equal(none.G.laid, 0); assert.ok(none.running);
  const bad = map(); bad.G.noShader = true; bad.fall(0.7); assert.equal(bad.canvases.length, 1); assert.equal(bad.log.warned.length, 1); bad.drag(200); assert.equal(bad.log.warned.length, 1); assert.ok(bad.running);
});

test('the rain: it asks for no finer canvas: on a phone whose sharp frames are off the canvas is the size it is in clear weather, and the rain on a canvas of its own', () => {
  for (const [name, off] of Object.entries({ 'a slowed screen': m => { m.M.gov.idle = 33; }, 'given up': m => { m.M.SP.off = true; m.M.SP.fails = 2; }, 'the graphics memory lost': m => m.M.restored(), 'a lower level': m => { m.M.Q.level = 1; } })) for (const k of [0, 0.7]) { const m = map().fall(k); m.rest(); assert.equal(m.M.pr, 3); off(m); m.M.dirty(); m.rest(); assert.equal(m.M.pr, 2, name); m.drag(200); m.rest(); assert.equal(m.M.pr, 2, name); assert.equal(m.canvases.length, k ? 1 : 0, name); assert.equal(m.POST.keep, false); if (k) assert.ok(m.watch(500).speed > 0.9); }
});

test('the rain: ?m3d-rain=old is the canvas of its own on its own loop, and asks nothing of the map\'s frames', () => {
  const m = map({ old: true }).fall(0.7), dry = map().fall(0); assert.equal(m.canvases.length, 1); const n = m.log.own; m.drag(1000); dry.drag(1000); assert.equal(m.G.laid, 0); assert.equal(m.G.again, 0); assert.equal(m.POST.keep, false); assert.ok(m.log.own - n >= 18 && m.log.own - n <= 25, String(m.log.own - n)); assert.ok(m.running); assert.deepEqual(m.counts, dry.counts);
  m.rest(); dry.rest(); assert.equal(m.POST.bytes(), dry.POST.bytes()); assert.equal(m.G.scenes, dry.G.scenes);
});

test('the last stage: again() lays the finished picture once more and draws nothing else, only where the frame before was kept whole', () => {
  for (const [light, sharp, one] of [[[804, 1428], false, 1], [[804, 1428], true, 1], [null, false, 1]]) { const { G, THREE, renderer } = card(() => [1206, 2142]), P = stageOf(THREE, renderer, { aa: true, own: true, lean: true }), cam = { position: { x: 0, y: 5, z: 0 }, fov: 40, aspect: 0.56, near: 1, far: 99 }, draw = (on = true) => P.draw(G.SCENE, cam, on, 1, 0, light, sharp);
    assert.equal(P.again(), false, 'nothing drawn yet'); draw(); const calls = renderer.info.render.calls, bytes = P.bytes(); assert.equal(P.again(), false, 'not asked for'); assert.equal(renderer.info.render.calls, calls);
    P.keep = true; draw(); assert.equal(renderer.info.render.calls, calls + (light && !sharp ? 0 : one), 'one copy more where the frame was drawn straight to the canvas'); const c = [renderer.info.render.calls, renderer.info.render.triangles], s = G.scenes; G.canvas = null;
    assert.equal(P.again(), true); assert.equal(G.canvas.scene, s, 'the last scene\'s picture'); assert.equal(G.scenes, s); assert.deepEqual([renderer.info.render.calls, renderer.info.render.triangles], c, 'counts as they were');
    draw(false); assert.equal(P.again(), false, 'a frame drawn without the stage: the one before is out of date'); draw(); assert.equal(P.again(), true); P.free(); G.canvas = null; assert.equal(P.again(), false, 'its pictures let go'); assert.equal(G.canvas, null);
    draw(); if (sharp) { P.freeSharp(); assert.equal(P.again(), false); draw(); } assert.equal(P.again(), true); P.unkeep(); assert.equal(P.keep, false); assert.equal(P.again(), false); assert.equal(P.bytes(), bytes, 'what was made for it is given back, and no more'); draw(); assert.equal(renderer.info.render.calls, calls); assert.equal(P.bytes(), bytes); assert.equal(P.again(), false); }
});
