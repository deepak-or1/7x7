'use strict';
// The 3D map's shaders made ahead of the frame that needs them (js/map3d/ahead.js): what is asked for, in what order, when a frame may be drawn, and that nothing ever waits for ever. The graphics card itself needs a browser.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const read = f => readFileSync(__dirname + '/../' + f, 'utf8'), FILE = read('js/map3d/ahead.js'), plain = v => JSON.parse(JSON.stringify(v));

// a page with a clock of its own, a renderer that notes what is compiled, and (worker: true) a worker that answers when told to. slow: how many looks a program takes to be translated. As three.js, it makes a program once for all that ask for the very same (a material's kin: what it shares one by, else its name)
function rig({ worker = true, ext = true, slow = 0, busy = () => 0, sharp = () => false } = {}) {
  let t = 0, n = 0; const timers = [], sent = [], linked = [], R = { t: () => t, sent, linked, ready: 0, did: 0, W: null, refuse: false }, programs = new Map();
  const gl = Object.assign(Object.create({ shaderSource() {} }), { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, SHADER_TYPE: 3, getAttachedShaders: p => p.shaders, getShaderParameter: s => s.type, getShaderSource: s => s.text, getExtension: k => (ext && k === 'KHR_parallel_shader_compile' ? {} : null), getContextAttributes: () => ({ alpha: true }) }), props = new Map();
  class Worker { constructor() { if (R.refuse) throw new Error('no more of them'); R.W = this; } postMessage(m) { if (m.open) return worker === 'silent' ? undefined : void timers.push({ at: t + 1, f: () => this.onmessage({ data: { open: worker !== 'no webgl' } }) }); sent.push(m); } terminate() { this.gone = true; } }
  const window = {}, ctx = { window, performance: { now: () => t }, setTimeout: (f, ms) => (timers.push({ id: ++n, at: t + ms, f }), n), clearTimeout: id => { const i = timers.findIndex(q => q.id === id && id); if (i >= 0) timers.splice(i, 1); }, URL: { createObjectURL: () => 'x', revokeObjectURL() {} }, Blob: class {} };
  if (worker) Object.assign(ctx, { Worker, OffscreenCanvas: class {} }); vm.runInNewContext(FILE, ctx);
  const THREE = { FrontSide: 0, BackSide: 1, DoubleSide: 2, WebGLRenderTarget: class { dispose() { R.nil = 'gone'; } } }, scene = { fog: { near: 1 }, list: [], traverseVisible(f) { this.list.forEach(f); } };
  const renderer = { getContext: () => gl, properties: { get: m => { if (!props.has(m)) props.set(m, {}); return props.get(m); } }, shadowMap: { needsUpdate: true }, to: null, getRenderTarget() { return this.to; }, setRenderTarget(q) { this.to = q; }, renderBufferDirect() { R.drawn = (R.drawn || 0) + 1; },
    compile(ob, cam, sc) { ob.traverse(o => { const m = o.material, key = [m.kin || m.name, m.side, !!sc.fog].join(); linked.push([m.name, m.side, !!sc.fog, m.forceSinglePass]); let p = programs.get(key), left = slow; if (!p) { const v = 'v ' + m.name, f = 'f ' + m.name + ' ' + m.side; gl.shaderSource(1, v); gl.shaderSource(2, f); programs.set(key, p = { id: programs.size + 1, program: { shaders: m.mute ? null : [{ type: 2, text: f }, { type: 1, text: v }] }, isReady: () => left-- <= 0, getUniforms() { R.asked = (R.asked || 0) + 1; }, getAttributes() {} }); } props.get(m) || props.set(m, {}); props.get(m).currentProgram = p; }); },
    render(s, c) { const d = { name: 'depth', side: 1, isMeshDepthMaterial: true }; for (const o of scene.list) if (o.castShadow) this.renderBufferDirect(c, null, o.geometry, d, o); for (const o of scene.list) this.renderBufferDirect(c, s, o.geometry, o.material, o); } };
  R.renderer = renderer; R.scene = scene; R.A = window.M3D.ahead; R.make = () => R.A.make(THREE, renderer, scene, {}, { ready: () => R.ready++, busy, sharp, did: () => R.did++, to: shade => (shade ? [['rgba', 0, 1]] : [['rgba', 4, 1], ['rgba', 2, 1]]) });
  // the clock run on; answer: the worker does each job as it comes
  R.run = (ms, answer = true) => { const end = t + ms; for (;;) { while (answer && sent.length > (R.done || 0)) { const j = sent[R.done = (R.done || 0)]; R.done++; R.W.onmessage({ data: { id: j.id, ms: 5 } }); } const q = timers.reduce((a, b) => (!a || b.at < a.at ? b : a), null); if (!q || q.at > end) { t = end; return R; } timers.splice(timers.indexOf(q), 1); t = Math.max(t, q.at); q.f(); } };
  R.idle = () => timers.length === 0; return R;
}
const thing = (name, o = {}) => { const g = { attributes: { position: { itemSize: 3, array: new Float32Array(9) } } }; return Object.assign({ isMesh: true, geometry: g, material: { name, side: 0, blending: 1 } }, o); };

test('shaders ahead: none of it where the browser cannot be asked without waiting', () => { assert.equal(rig({ ext: false }).make(), null); });

test('shaders ahead: the first frame waits until all it needs is translated and fitted, nothing is drawn meanwhile, and what was handed over is as it was', () => {
  const r = rig({ slow: 2 }), house = thing('house', { castShadow: true }), pane = thing('pane'); r.scene.list = [house, pane]; const draw = r.renderer.renderBufferDirect, A = r.make(); r.run(5);
  assert.equal(A.first(null), false); assert.equal(A.waiting, true); assert.equal(r.drawn, undefined); assert.equal(r.renderer.renderBufferDirect, draw); assert.equal(r.renderer.shadowMap.needsUpdate, true); assert.equal(r.renderer.to, null); assert.equal(r.nil, 'gone'); assert.ok(r.scene.fog);
  assert.deepEqual(r.linked.map(q => q.slice(0, 3)), [['depth', 1, false], ['house', 0, true], ['pane', 0, true]], 'the shadows\' own pass has no fog');
  r.run(200, false); assert.equal(r.sent.length, 1, 'one job at a time'); assert.equal(A.under, true); assert.equal(A.first(null), false); let told = 0; A.then(() => told++); assert.equal(told, 0);
  r.run(400); assert.equal(told, 1); assert.equal(A.first(null), true); assert.equal(A.waiting, false); assert.ok(r.ready > 0); assert.equal(r.did, r.sent.length); assert.equal(r.asked, 3, 'each one\'s names asked for once');
  assert.deepEqual(plain(r.sent.map(j => [j.vs, j.to[1]])).slice(0, 3), [['v depth', 0], ['v house', 4], ['v pane', 4]], 'the first picture\'s first'); r.run(30000); assert.deepEqual(plain(r.sent.map(j => j.to[1])).slice(3), [2, 2], 'then the sharp one\'s'); assert.equal(A.out, 0); assert.equal(A.sharp(), true);
});

test('shaders ahead: when all is made nothing goes on ticking, and the worker is let go', () => { const r = rig(); r.scene.list = [thing('a')]; const A = r.make(); r.run(5); A.first(null); r.run(60000); assert.equal(A.out, 0); assert.ok(r.idle(), 'no timer left'); assert.equal(r.W.gone, true); });

test('shaders ahead: what is in the scene as it is built is asked for once, before the first frame, and all handed over together', () => {
  const r = rig(), a = thing('a'), b = thing('b'); r.scene.list = [a, b]; const A = r.make(); r.run(5); A.early([[{ name: 'last stage', side: 0, blending: 1 }, thing('x'), { to: [['canvas', 0, 0]] }]]); A.early(null); r.run(30, false); assert.equal(r.linked.length, 3); assert.equal(r.sent.length, 3, 'while the page only builds, all at once');
  A.first(null); assert.equal(r.linked.length, 3, 'nothing twice'); r.run(400); assert.equal(A.first(null), true);
});

test('shaders ahead: a thing joins the map when its own are done; one that never gets there joins all the same', () => {
  const r = rig({ slow: 3 }); const A = r.make(); r.run(5); A.first(null); r.run(200); assert.equal(A.first(null), true);
  const o = thing('late', { castShadow: true, customDepthMaterial: { name: 'its shadow', side: 2 } }); let in1 = 0; assert.equal(A.has([o]), false); A.when([o], () => in1++); r.run(300); assert.equal(in1, 1); assert.equal(A.has([o]), true); assert.ok(r.linked.some(q => q[0] === 'its shadow')); assert.equal(A.S.late, 0);
  const stuck = rig({ slow: 1e9 }), B = stuck.make(); stuck.scene.list = [thing('stuck')]; stuck.run(5); assert.equal(B.first(null), false); stuck.run(14000); assert.equal(B.first(null), false); stuck.run(1200); assert.equal(B.first(null), true, 'after 15 s the frame is drawn, and waits for it as it used to'); assert.equal(B.S.late, 1);
  const p = thing('late too'); assert.equal(B.has([p]), false); assert.equal(B.sharp(), false); stuck.run(16000); assert.equal(B.has([p]), true);
  assert.equal(B.S.gaveUp, 2, 'given up'); assert.equal(B.sharp(), true, 'the sharp picture is not held back by them'); assert.equal(B.out, 0); stuck.run(30000); assert.ok(stuck.idle(), 'and nothing goes on asking');
  let busy = 2; const m = rig({ busy: () => busy }), D = m.make(); m.run(5); D.first(null); m.run(200); D.has([thing('drawn')]); m.run(20000); assert.equal(m.sent.length, 1); assert.equal(D.sharp(), false); busy = 0; m.run(300); assert.equal(m.sent.length, 2, 'one that is translated keeps its turn, however long the map moves'); assert.equal(D.sharp(), true); assert.equal(D.S.gaveUp, 0);
});

test('shaders ahead: with the sharp picture on the screen a thing waits for that one too; while the map moves nothing is fitted ahead', () => {
  let sharp = false, busy = 2; const r = rig({ sharp: () => sharp, busy: () => busy }), A = r.make(); r.run(5); A.first(null); r.run(200); const o = thing('o'); A.has([o]); r.run(300); assert.equal(A.has([o]), true); assert.equal(A.sharp(), false); assert.equal(r.sent.length, 1);
  sharp = true; assert.equal(A.has([o]), false); busy = 0; r.run(300); assert.equal(A.has([o]), true); assert.equal(A.sharp(), true); A.ahead(thing('perhaps')); busy = 1; r.run(300); assert.equal(r.sent.length, 2, 'what may never be drawn waits for a map with nothing to do'); busy = 0; r.run(300); assert.equal(r.sent.length, 4);
});

test('shaders ahead: without a worker, or one that has no WebGL or stops, the first part still is done ahead', () => {
  for (const worker of [false, 'no webgl']) { const r = rig({ worker }), A = r.make(); r.scene.list = [thing('a')]; r.run(5); assert.equal(A.first(null), false); r.run(100); assert.equal(A.first(null), true); assert.equal(r.sent.length, 0); assert.equal(A.under, false); r.run(100); assert.ok(r.idle()); }
  const r = rig(), A = r.make(); r.scene.list = [thing('a'), thing('b')]; r.run(5); A.first(null); r.run(50, false); assert.equal(A.under, true); let told = 0; A.then(() => told++); r.W.onerror(); assert.equal(told, 1); r.run(100, false); assert.equal(A.first(null), true); assert.equal(A.under, false);
});

test('shaders ahead: a worker that never answers, or never ends a job, is given up, and the map goes on without it', () => {
  const r = rig({ worker: 'silent' }), A = r.make(); r.scene.list = [thing('a')]; r.run(5); A.first(null); r.run(1200); assert.equal(A.first(null), false); r.run(600); assert.equal(A.first(null), true); assert.equal(A.S.worker, 'no answer'); assert.equal(r.W.gone, true); assert.equal(A.S.late, 0); r.run(200); assert.ok(r.idle());
  const q = rig(), B = q.make(); q.scene.list = [thing('a')]; q.run(5); B.first(null); q.run(4000, false); assert.equal(B.first(null), false); let told = 0; B.then(() => told++); q.run(1500, false); assert.equal(B.first(null), true); assert.equal(told, 1); assert.equal(B.S.worker, 'too slow');
});

test('shaders ahead: two materials that share a program wait for the one job, and both go on without it when the worker is given up', () => {
  const two = () => [thing('walls', { material: { name: 'walls', kin: 'w', side: 0, blending: 1 } }), thing('towers', { material: { name: 'towers', kin: 'w', side: 0, blending: 1 } })], r = rig(), A = r.make(); r.run(5); A.first(null); r.run(200); const [a, b] = two(); A.has([a]); A.has([b]); r.run(200, false);
  assert.equal(r.sent.length, 1, 'fitted once for both'); assert.equal(A.has([a]), false); assert.equal(A.has([b]), false, 'the second waits for it too'); r.run(300); assert.equal(A.has([a, b]), true); assert.equal(r.sent.length, 2, 'the sharp picture\'s: once as well'); assert.equal(A.sharp(), true); assert.equal(A.out, 0);
  const q = rig(), B = q.make(); q.run(5); B.first(null); q.run(200); const l = two(); B.has(l); q.run(200, false); assert.equal(B.has(l), false); q.W.onerror(); q.run(200, false); assert.equal(B.has([l[0]]), true); assert.equal(B.has([l[1]]), true); assert.equal(B.sharp(), true); assert.equal(B.out, 0); assert.ok(q.idle());
  const p = rig({ busy: () => 1 }), C = p.make(); p.run(5); C.first(null); p.run(200); const [c, d] = two(); C.ahead(c); p.run(300); assert.equal(p.sent.length, 0); C.has([d]); p.run(300); assert.equal(C.has([d]), true, 'the one that is wanted now takes the job along'); assert.equal(p.sent.length, 2);
});

test('shaders ahead: a thing with no points yet has its shader translated only; it is fitted for the first that has them, and waited for', () => {
  const r = rig(), A = r.make(); r.run(5); A.first(null); r.run(200); const o = thing('far away'), none = Object.assign({}, o, { geometry: { attributes: {} } }); A.ahead(none); r.run(300); assert.equal(r.linked.length, 1); assert.equal(r.sent.length, 0, 'not fitted to nothing'); assert.equal(A.has([none]), true); assert.equal(A.out, 0);
  assert.equal(A.has([o]), false); r.run(300); assert.equal(A.has([o]), true); assert.deepEqual(plain(r.sent.map(j => Object.keys(j.at))), [['position'], ['position']]); const n = r.linked.length; A.has([o]); A.has([none]); r.run(300); assert.equal(r.linked.length, n, 'and not asked for again'); assert.equal(r.sent.length, 2);
  // one that has only its places: the same, and two things that each have what the other has not are asked for once each
  const list = () => ({ itemSize: 3, array: new Float32Array(9) }), road = thing('road'), like = (...names) => Object.assign({}, road, { geometry: { attributes: Object.fromEntries(names.map(k => [k, list()])) } }), real = like('position', 'aLane'), other = like('position', 'glow'); A.ahead(road); r.run(300); assert.equal(A.has([road]), true); assert.equal(r.sent.length, 4);
  assert.equal(A.has([real]), false, 'waits for its own'); r.run(300); assert.equal(A.has([real]), true); assert.deepEqual(Object.keys(r.sent[4].at), ['position', 'aLane']); A.has([other]); r.run(300); const m = r.linked.length; for (const q of [road, real, other]) assert.equal(A.has([q]), true); r.run(300); assert.equal(r.linked.length, m); assert.equal(r.sent.length, 8);
});

test('shaders ahead: a program that was made without asking here is fitted from its own two texts, read back; with none to be had it is translated only', () => {
  const r = rig(), A = r.make(); r.run(5); A.first(null); r.run(200); const o = thing('port'), q = thing('mute', { material: { name: 'mute', mute: true, side: 0, blending: 1 } }); for (const t of [o, q]) r.renderer.compile({ traverse: f => f(t) }, {}, r.scene);
  assert.equal(A.has([o]), false); r.run(300); assert.equal(A.has([o]), true); assert.deepEqual(plain(r.sent.map(j => [j.vs, j.fs])), [['v port', 'f port 0'], ['v port', 'f port 0']]); A.has([q]); r.run(300); assert.equal(A.has([q]), true); assert.equal(r.sent.length, 2);
});

test('shaders ahead: a worker that was let go and cannot be had again is done without', () => {
  const r = rig(), A = r.make(); r.scene.list = [thing('a')]; r.run(5); A.first(null); r.run(60000); assert.equal(r.W.gone, true); r.refuse = true; const l = [thing('b'), thing('c')]; assert.equal(A.has(l), false); const n = r.sent.length; r.run(300); assert.equal(A.has(l), true); assert.equal(A.S.worker, 'none here'); assert.equal(r.sent.length, n); assert.equal(A.sharp(), true); assert.equal(A.out, 0); r.run(200); assert.ok(r.idle());
});

test('shaders ahead: stopped, it calls nobody', () => { const r = rig(), A = r.make(); r.scene.list = [thing('a')]; r.run(5); A.first(null); A.stop(); const n = r.ready; r.run(30000); assert.equal(r.ready, n); assert.ok(r.idle()); assert.equal(A.out, 0); });

test('shaders ahead: a thing seen through on both sides is asked for from its back and from its front, as three draws it', () => { const r = rig(), A = r.make(); A.has([thing('glass', { material: { name: 'glass', side: 2, transparent: true, blending: 1 } })]); assert.deepEqual(r.linked.map(q => q[1]), [1, 0]); const m = thing('g2', { material: { name: 'g2', side: 2, transparent: true, forceSinglePass: true, blending: 1 } }); A.has([m]); assert.deepEqual(r.linked.slice(2).map(q => q[1]), [2]); assert.equal(m.material.forceSinglePass, true); assert.equal(m.material.side, 2); });

test('shaders ahead: how points lie and how a colour is laid on, in WebGL\'s own numbers', () => {
  const A = rig().A, inter = { array: new Int16Array(16), stride: 4 }, ob = { isInstancedMesh: true, instanceMatrix: { isInstancedBufferAttribute: true, itemSize: 16, array: new Float32Array(16), meshPerAttribute: 1 }, geometry: { attributes: { position: { isInterleavedBufferAttribute: true, data: inter, itemSize: 3, offset: 1, normalized: true }, id: { itemSize: 1, array: new Uint32Array(3) }, gone: { itemSize: 1, array: new Float32Array(1) } } } };
  assert.deepEqual(plain(A.layout(ob, a => a !== ob.geometry.attributes.gone)), { position: [3, 5122, true, false, 8, 2, 0], id: [1, 5125, false, true, 0, 0, 0], instanceMatrix: [16, 5126, false, false, 64, 0, 1] });
  assert.equal(A.blend({ blending: 1, transparent: false }), null); assert.deepEqual(plain(A.blend({ blending: 1, transparent: true })), [770, 771, 1, 771, 32774, 32774]); assert.deepEqual(plain(A.blend({ blending: 2 })), [770, 1, 770, 1, 32774, 32774]); assert.deepEqual(plain(A.blend({ blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100 })), [1, 771, 1, 771, 32774, 32774]);
});

test('shaders ahead: the page loads it once, and the switch is told of', () => {
  const page = read('index.html'), map = read('js/map3d.js'); assert.equal(page.split('js/map3d/ahead.js').length, 2); assert.ok(/qsv\('ahead'\) !== 'old'/.test(map)); assert.ok(/m3d-ahead=old/.test(read('README.md'))); assert.doesNotThrow(() => new vm.Script('(' + rig().A.WORK + ')'));
  assert.ok(/if \(!AH\) for \(const m of b\.gl\.mats\)/.test(map) && /for \(const m of s\.gl\.meshes\) AH\.ahead\(m\)/.test(map), 'the port\'s and the lake\'s are asked for with their real meshes'); for (const l of ['[lvh.mesh]', '[gn.gl.mesh, gn.gl.shrubs]']) assert.ok(map.includes('while (AH && !AH.has(' + l + ')) yield'), l + ': compiled by itself, then waited for here'); assert.ok(/made: l => !AH \|\| AH\.has\(l\)/.test(map) && /env\.made && !env\.made\(\[mesh, flags\]\)/.test(read('js/map3d/lvground.js')), 'the golf courses\' too');
});
