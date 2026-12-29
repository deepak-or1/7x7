'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/map3d/models.js letGo: once the graphics card has a mesh's arrays the page lets its own copies go (packed by a worker, for a lost context). Whoever asks for one must still get the same bytes,
// from the graphics card while it is there and from the packed copy after it was taken away. Here with a graphics card and a worker of our own
const src = readFileSync(__dirname + '/../js/map3d/models.js', 'utf8'), part = src.slice(src.indexOf('// What the page lets go of'));
const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength), sleep = ms => new Promise(r => setTimeout(r, ms));
function world(o = {}) {
  const warned = [], workers = [];
  class Worker { constructor(text) { const self = { postMessage: (d, t) => setTimeout(() => { if (!this.dead) this.onmessage({ data: d }); }, 0) }; this.self = self; workers.push(this); vm.runInContext(text, Object.assign(ctx, { self })); }
    postMessage(d, t) { this.ops = this.ops || []; this.ops.push(d.op); const e = { data: structuredClone(d, { transfer: t || [] }) }; setTimeout(() => { if (!this.dead) this.self.onmessage(e); }, 0); } terminate() { this.dead = true; } }
  const window = { M3D: {}, Worker, WeakRef, FinalizationRegistry, CompressionStream: o.old ? undefined : CompressionStream, DecompressionStream };
  const ctx = vm.createContext({ window, Worker, WeakRef, FinalizationRegistry, CompressionStream, DecompressionStream, Response, performance, setTimeout, clearTimeout, Blob: class { constructor(p) { this.text = p.join(''); } }, URL: { createObjectURL: b => b.text, revokeObjectURL() {} }, console: { warn: s => warned.push(s) },
    Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Map, Promise });
  vm.runInContext(part, ctx);
  // the graphics card: a buffer is what was last sent to it
  const gl = { ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_READ_BUFFER: 3, bound: {}, reads: 0, getParameter(k) { return this.bound[k]; }, isBuffer: b => !!b && !b.gone, bindBuffer(k, b) { this.bound[k] = b; }, getBufferSubData(k, at, A) { this.reads++; bytes(A).set(this.bound[k].bytes); } };
  const L = window.M3D.letGo.make({}, { getContext: () => gl, capabilities: { isWebGL2: true } }, o.opts);
  const attr = (array, itemSize = 3) => ({ array, itemSize, version: 0, onUploadCallback() {} }), send = (a, el) => { const b = { bytes: Buffer.from(bytes(a.array)) }; gl.bound[el ? 2 : 1] = b; a.onUploadCallback(); return b; };
  return { L, gl, attr, send, warned, workers };
}
const mesh = w => { const n = 3000, P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint32Array(n * 2); for (let i = 0; i < n; i++) { const k = i % 500; P.set([Math.sin(k), k * 0.1, k % 7 ? -0 : 0], i * 3); N.set([Math.cos(i), Math.sin(i), i % 2], i * 3); } for (let i = 0; i < I.length; i++) I[i] = i % n;
  return { attributes: { position: w.attr(P), normal: w.attr(N) }, index: w.attr(I), boundingBox: { of: 'the mesh' } }; };
const held = a => { const d = Object.getOwnPropertyDescriptor(a, 'array'); return !d.get; };
const gone = async (l, ms = 8000) => { const t = Date.now(); while (l.some(held) && Date.now() - t < ms) await sleep(50); return !l.some(held); };

test('arrays let go: read back from the graphics card they are the same bytes, and are let go again', async () => {
  const w = world(), g = mesh(w), all = [g.attributes.normal, g.index], was = all.map(a => Buffer.from(bytes(a.array))); w.L.let(g, { name: 'test', skip: ['position'] }); all.forEach((a, i) => w.send(a, i === 1)); w.send(g.attributes.position);
  assert.ok(held(all[0]), 'not at once'); assert.ok(await gone(all), 'let go'); assert.ok(held(g.attributes.position), 'one that is to be kept is kept'); assert.equal(w.L.size(all[0]), was[0].length); assert.equal(w.L.holds(all[0]), 0);
  all.forEach((a, i) => assert.equal(Buffer.compare(bytes(a.array), was[i]), 0)); assert.equal(w.gl.reads, 2); assert.ok(held(all[0]), 'there again for whoever asked'); assert.ok(await gone(all), 'and let go again');
  const A = all[0].array; A[5] = 42; all[0].version++; assert.ok(held(all[0])); const b = w.send(all[0]); assert.ok(await gone([all[0]])); assert.equal(new Float32Array(b.bytes.buffer, b.bytes.byteOffset, 6)[5], 42); assert.equal(all[0].array[5], 42, 'what was written since is there'); w.L.stop();
});

test('arrays let go: soon while the map opens, one asked for again after a longer rest, and none more while the worker has much to pack', async () => {
  const w = world(), a = mesh(w).attributes.normal; w.L.let({ attributes: { a } }, { name: 'test' }); let t = Date.now(); w.send(a); assert.ok(await gone([a], 1300), 'sooner than its longer rest'); void a.array; t = Date.now(); assert.ok(held(a)); assert.ok(await gone([a])); assert.ok(Date.now() - t >= 1400, 'the longer rest'); w.L.stop();
  const v = world(), big = v.attr(new Float32Array(2.5e6)), b = mesh(v).attributes.normal; v.L.let({ attributes: { big } }, { name: 'test' }); v.L.let({ attributes: { b } }, { name: 'test' }); await sleep(100); const self = v.workers[0].self, does = self.onmessage, kept = []; self.onmessage = e => kept.push(e);   // (a worker that is busy)
  v.send(big); assert.ok(await gone([big], 1300)); v.send(b); await sleep(1000); assert.ok(held(b), 'not while 10 MB wait there'); self.onmessage = does; kept.forEach(does); assert.ok(await gone([b], 1300), 'then it goes'); v.L.stop();
});

test('arrays let go: a landmark\'s points are kept once each and give the same triangles', async () => {
  const w = world(), g = Object.assign(mesh(w), { index: null }), owner = { geometry: g }, was = Float32Array.from(g.attributes.position.array); w.L.let(g, { name: 'test', only: ['position'], weld: owner }); w.send(g.attributes.position); assert.ok(await gone([g.attributes.position])); const g2 = mesh(w), n2 = g2.attributes.normal, was2 = Buffer.from(bytes(n2.array)); w.L.let(g2, { name: 'test', only: ['normal'], table: ['normal'] }); w.send(n2); assert.ok(await gone([n2])); assert.equal(Buffer.compare(bytes(n2.array), was2), 0);
  assert.notEqual(owner.geometry, g); const P = owner.geometry.attributes.position, I = owner.geometry.index.array; assert.equal(P.count, 500); assert.equal(I.length, 3000); assert.equal(owner.geometry.boundingBox, g.boundingBox);
  for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) assert.ok(Object.is(P.array[I[i] * 3 + k], was[i * 3 + k])); assert.ok(Object.is(P.getY(3), P.array[10]));
  assert.ok(await gone([n2])); const lent = w.L.lend(g, ['position']), lent2 = w.L.lend(g2, ['normal', 'position']); assert.equal(Buffer.compare(bytes(lent.attributes.position.array).subarray(0, was.byteLength), bytes(was)), 0, 'lent, equal to the bit'); assert.equal(Buffer.compare(bytes(lent2.attributes.normal.array), was2), 0); assert.equal(lent2.attributes.position, g2.attributes.position, 'what is still held, as it is'); assert.ok(!held(g.attributes.position) && !held(n2), 'and nothing came back to the page'); const y = w.L.lend(g, ['position'], { position: 1 }).attributes.position.array; for (let i = 0; i < 3000; i++) assert.ok(Object.is(y[i * 3 + 1], was[i * 3 + 1])); w.L.lend(null); const y2 = w.L.lend(g, ['position'], { position: 1 }).attributes.position.array; assert.ok(Object.is(y2[4], was[4]) && y2[3] === 0, 'that number alone'); w.L.lend(null);
  assert.equal(Buffer.compare(bytes(g.attributes.position.array), bytes(was)), 0, 'the whole array, made again'); assert.equal(w.gl.reads, 0, 'without asking the graphics card'); w.L.stop();
});

test('arrays let go: after a lost context every one of them comes back, before anything is drawn', async () => {
  const w = world(), g = mesh(w), l = [g.attributes.position, g.attributes.normal, g.index], was = l.map(a => Buffer.from(bytes(a.array))); w.L.let(g, { name: 'test', weld: { geometry: g } }); const bufs = l.map((a, i) => w.send(a, i === 2)); assert.ok(await gone(l));
  w.L.lose(); for (const b of bufs) b.gone = true; assert.equal(w.L.S.gone, true); const ok = await new Promise(r => w.L.regain(r)); assert.equal(ok, true); assert.equal(w.L.S.gone, false);
  l.forEach((a, i) => assert.equal(Buffer.compare(bytes(a.array), was[i]), 0)); assert.equal(w.gl.reads, 0); assert.equal(w.L.S.lost, 0); await sleep(2200); assert.ok(l.slice(1).every(held), 'none let go before it was sent again'); l.forEach((a, i) => w.send(a, i === 2)); assert.ok(await gone(l), 'and then again'); w.L.stop();
});

test('arrays let go: without the packer none is; a worker that fails gives nothing back by itself, each array is read back by whoever asks, and a context lost after that is not made good', async () => {
  assert.equal(world({ old: true }).L, null); const w = world(), g = mesh(w), l = [g.attributes.normal, g.index], was = l.map(a => Buffer.from(bytes(a.array))), a = l[0]; w.L.let(g, { name: 'test', skip: ['position'] }); l.forEach((q, i) => w.send(q, i === 1)); assert.ok(await gone(l)); w.workers[0].onerror({ message: 'gone' });
  assert.equal(w.gl.reads, 0, 'not all of them in one go'); assert.ok(!held(l[0]) && !held(l[1])); assert.equal(Buffer.compare(bytes(a.array), was[0]), 0); assert.equal(w.gl.reads, 1); assert.ok(held(a)); assert.equal(w.warned.length, 1); w.send(a); await sleep(2200); assert.ok(held(a), 'and kept from then on');
  w.L.lose(); assert.equal(await new Promise(q => w.L.regain(q)), false, 'the index cannot come back');
});

test('arrays let go: one asked for while the context is lost is blank for that moment only, a picture too, and both come back', async () => {
  const w = world(), g = mesh(w), a = g.attributes.normal, t = { image: { data: Uint8Array.from({ length: 20000 }, (_, i) => i * 7) }, version: 1 }, was = Buffer.from(bytes(a.array)), wasT = Buffer.from(bytes(t.image.data)); w.L.let(g, { name: 'test', only: ['normal'] }); w.L.picture(t, 'picture'); const b = w.send(a); t.onUpdate();
  const inPage = () => !Object.getOwnPropertyDescriptor(t.image, 'data').get; for (const t0 = Date.now(); (inPage() || held(a)) && Date.now() - t0 < 8000;) await sleep(50); assert.ok(!inPage() && !held(a));
  w.L.lose(); b.gone = true; assert.ok(a.array.every(v => v === 0) && a.array.length === 9000); assert.ok(t.image.data.every(v => v === 0)); assert.ok(!held(a) && !inPage(), 'the blanks are not kept'); assert.equal(await new Promise(q => w.L.regain(q)), true);
  assert.equal(Buffer.compare(bytes(a.array), was), 0); assert.equal(Buffer.compare(bytes(t.image.data), wasT), 0); w.L.stop();
});

test('arrays let go: a worker that failed has the pictures with it: the next lost context says so, and nothing blank passes for them', async () => {
  const w = world(), t = { image: { data: new Uint8Array(20000).fill(9) }, version: 1 }; w.L.picture(t, 'picture'); t.onUpdate(); const inPage = () => !Object.getOwnPropertyDescriptor(t.image, 'data').get; for (const t0 = Date.now(); inPage() && Date.now() - t0 < 8000;) await sleep(50); assert.ok(!inPage());
  w.workers[0].onerror({ message: 'gone' }); assert.ok(!inPage()); w.L.lose(); assert.equal(await new Promise(q => w.L.regain(q)), false);
});

test('arrays let go: the context lost again while they come back, and a worker that ended without a word', async () => {
  const w = world(), g = mesh(w), l = [g.attributes.position, g.attributes.normal, g.index], was = l.map(a => Buffer.from(bytes(a.array))); w.L.let(g, { name: 'test' }); l.forEach((a, i) => w.send(a, i === 2)); assert.ok(await gone(l)); const said = [];
  w.L.lose(); w.L.regain(ok => said.push('first ' + ok)); w.L.lose(); assert.equal(await new Promise(q => w.L.regain(q)), true); l.forEach((a, i) => assert.equal(Buffer.compare(bytes(a.array), was[i]), 0)); await sleep(100); assert.deepEqual(said, []);
  l.forEach((a, i) => w.send(a, i === 2)); assert.ok(await gone(l)); w.workers[0].dead = true; w.L.lose(); const t = Date.now(); assert.equal(await new Promise(q => w.L.regain(q)), false); assert.ok(Date.now() - t < 9000);
});

test('arrays let go: of a geometry given back nothing is packed, and what was packed goes with it', async () => {
  const w = world(), of = () => { const g = mesh(w); g.on = []; g.addEventListener = (k, f) => { assert.equal(k, 'dispose'); g.on.push(f); }; g.dispose = () => g.on.forEach(f => f()); return g; }, a = of(), b = of(), all = g => [g.attributes.position, g.attributes.normal, g.index];
  for (const g of [a, b]) { w.L.let(g, { name: 'test' }); w.L.let(g, { name: 'test' }); assert.equal(g.on.length, 1); all(g).forEach((q, i) => w.send(q, i === 2)); } a.dispose(); assert.ok(await gone(all(b))); await sleep(300); assert.ok(all(a).every(held), 'given back before its turn'); const n = w.workers[0].ops.filter(k => k === 'put').length; assert.equal(n, 1 + 3); assert.ok(w.L.kept().packed > 0);
  b.dispose(); await sleep(100); assert.equal(w.L.kept().packed, 0); assert.equal(w.workers[0].ops.filter(k => k === 'drop').length, 6); w.L.lose(); assert.equal(await new Promise(q => w.L.regain(q)), true, 'and nothing to ask for'); w.L.stop();
});

test('arrays let go: what is done for it is told with how long it took, and it waits where it is asked to', async () => {
  const told = []; let on = true; const w = world({ opts: { did: (k, ms) => told.push([k, ms]), wait: () => on } }), g = mesh(w), a = g.attributes.normal; w.L.let(g, { name: 'test', only: ['normal'] }); w.send(a); await sleep(2500); assert.ok(held(a), 'not while something else wants the page idle'); assert.equal(told.length, 0);
  on = false; assert.ok(await gone([a])); assert.deepEqual(told.map(q => q[0]), ['let go']); a.array; assert.deepEqual(told.map(q => q[0]), ['let go', 'read back']); assert.ok(told.every(q => q[1] >= 0)); w.L.stop();
});

test('arrays let go: a list worked out ahead, before the arrays it comes from go, is the list it would have been, and is given out once', async () => {
  const w = world(), g = Object.assign(mesh(w), { index: null }), P = g.attributes.position.array.slice(), N = g.attributes.normal.array.slice(), light = q => { const A = new Int16Array(12000), p = q.attributes.position.array, n = q.attributes.normal.array; for (let i = 0; i < 3000; i++) for (let k = 0; k < 4; k++) A[i * 4 + k] = p[i * 3 + 1] * 100 * (k + 1) - n[i * 3 + 2] * 50; return A; }, was = light({ attributes: { position: { array: P }, normal: { array: N } } }); let asked = 0;
  w.L.let(g, { name: 'test', weld: { geometry: g }, table: ['normal'], ahead: () => { asked++; return light(g); }, aheadW: 2 }); assert.equal(w.L.ahead(g), null, 'not there yet'); const l = [g.attributes.position, g.attributes.normal]; l.forEach(a => w.send(a)); assert.ok(await gone(l)); await sleep(100); const kept = w.L.kept().points;
  const A = w.L.ahead(g); assert.equal(asked, 1); assert.equal(A.constructor.name, 'Int16Array'); assert.equal(Buffer.compare(bytes(A), bytes(was)), 0); assert.ok(l.every(a => !held(a)), 'and its arrays stay let go'); assert.equal(w.gl.reads, 0); assert.equal(w.L.ahead(g), null, 'once'); assert.ok(w.L.kept().points < kept); w.L.stop();
});

// what js/map3d.js does with a model made late (js/map3d/icons-lv3.js: Las Vegas's airport and stadium), its own lines run here on three.js's few parts they use: a stand-in of one triangle, the model made and sent, shown, given back, and made again
const map = readFileSync(__dirname + '/../js/map3d.js', 'utf8'), lines = (...starts) => starts.map(s => { const l = map.split('\n').filter(q => q.trim().startsWith(s)); assert.equal(l.length, 1, s); return l[0]; }).join('\n');
function late(w, floor = null, big = 3000) {
  class Geo { constructor() { this.attributes = {}; this.index = null; this.on = []; this.boundingBox = this.boundingSphere = { of: 'it' }; } setAttribute(k, a) { this.attributes[k] = a; return this; } deleteAttribute(k) { delete this.attributes[k]; } addEventListener(k, f) { assert.equal(k, 'dispose'); this.on.push(f); } dispose() { this.gone = true; this.on.forEach(f => f()); } setDrawRange() {} }
  const attr = (a, n) => w.attr(a, n), THREE = { Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } removeFromParent() {} }, BufferAttribute: function (a, n) { return attr(a, n); } };
  const geo = (n, k) => { const g = new Geo(), P = new Float32Array(n * 3); for (let i = 0; i < n; i++) P.set([Math.sin(i % 500) * k, (i % 500) * 0.1, k], i * 3); for (const [q, m, a] of [['position', 3, P], ['normal', 3, P.slice()], ['uv', 2, new Float32Array(n * 2)], ['glow', 1, new Float32Array(n).fill(k)], ['color', 3, new Float32Array(n * 3)]]) g.setAttribute(q, attr(a, m)); return g; };
  const small = geo(3, 9), ic = { id: 'late', late: true, names: ['small'], mat: new Uint8Array(3), shade: null, geometry: small }; let k = 0; const models = [];
  const part = { id: 'late', model: true, *make() { const g = geo(big, ++k); models.push(g); yield; return { geometry: g, mat: new Uint8Array(big), names: ['wall' + k], shade: new Float32Array(big).fill(1) }; } }, hold = { id: 'hold', on: false, *make() { while (hold.on) yield 1; return {}; }, put() {} }, M3D = { lvLate: { parts: [part, hold], show() {} } };   // (hold: something else of the late things, not made yet while it is on)
  const built = [], T = new Function('THREE', 'M3D', 'LG', 'letGo', 'ic', 'built', 'floor', 'lost', `let nightBuilt = false, dark = false, needs, shadowDirty, dead = false; const icons = [ic], landG = { add() {} }, fresh = [], builtMat = {}, spanDay = {}, spanNight = {}, LK = { pal: {} }, col = () => [1, 1, 1], lin = col, BUILT = { paper: {} }, REGS = {}, HOODS = [], area = { id: 'vegas' }, lvFloor = floor, now = () => performance.now(), unit = () => {}, worked = () => {}, pumpsGo = () => {}, paintBuilt = () => {}, renderer = { initTexture() {}, getContext: () => ({ isContextLost: lost }) }, lvBack = e => { throw e; };
    const PT = { light: (id, g, names, mat) => { const n = mat.length, A = new Int16Array(n * 4), P = g.attributes.position.array, N = g.attributes.glow.array; for (let i = 0; i < n; i++) A[i * 4] = P[i * 3 + 1] * 100 + N[i] + names[0].length; return n > 3 || !g.attributes.uv || g.attributes.uv.array.length < 100 ? A : new Int16Array(12000); } };
    ${lines('const addBuilt =', 'const lmHow =', 'const dyeOf =', 'const lmLight =', 'const icFlood =')}
    ${map.slice(map.indexOf('    function* lvPart(p) {'), map.indexOf('    function lvNoPaint() {')).replace('area.id !== \'vegas\'', 'false')}
    ic.mesh = ${(/addBuilt\(ic, .*?ic\.geometry\)\)/.exec(map) || [])[0]}; return { fresh, turn: () => lvTurn(now() + 7), free: lvFree, night: () => { nightBuilt = true; icFlood(ic); if (LG) LG.lend(null); } };`)(THREE, M3D, w.L, (g, how) => { if (w.L) w.L.let(g, how); }, ic, built, floor, () => !!w.lost);
  // a frame: what is there of the model's arrays is sent
  const sentTo = new Set(), frame = () => { for (const m of T.fresh.splice(0).concat(ic.late ? [] : [ic.mesh])) for (const a of Object.values(m.geometry.attributes)) if (!sentTo.has(a)) { sentTo.add(a); w.send(a); } };
  return { T, lvLate: M3D.lvLate, ic, small, part, hold, models, built, frame, make(to = () => M3D.lvLate.whole) { for (let i = 0; i < 500 && !to(); i++) { T.turn(); frame(); } assert.ok(to()); } };
}

test('arrays let go, a model made late: its stand-in never is, and what was to be let go of one given back touches nothing of the next', async () => {
  const w = world(), l = late(w), { ic, small } = l, ops = k => w.workers[0].ops.filter(q => q === k).length, all = g => ['position', 'normal', 'uv', 'glow', 'color'].map(k => g.attributes[k]); Object.values(small.attributes).forEach(a => w.send(a)); await sleep(2200);
  assert.ok(all(small).every(held)); assert.equal(small.on.length, 0, 'the stand-in is not even listened to'); assert.equal(ops('put'), 1, 'the worker\'s own first word alone');
  // given back while its turn is still to come, and while the worker has its points: both answers come too late
  l.make(); assert.equal(ic.mesh.geometry, l.models[0]); l.T.free(); assert.ok(l.models[0].gone); assert.equal(ic.geometry, small); assert.equal(ic.mesh.geometry, small); assert.equal(ic.late, true); await sleep(2200); assert.equal(ops('weld') + ops('put'), 1, 'nothing of it was packed'); assert.ok(all(l.models[0]).every(held));
  l.make(); for (const t = Date.now(); !ops('weld') && Date.now() - t < 8000;) await sleep(1); l.T.free(); await sleep(300); assert.equal(ic.geometry, small, 'its points do not take the stand-in\'s place'); assert.equal(w.L.kept().points, 0); assert.equal(w.L.kept().packed, 0);
  // the next one: let go in its turn, asked for its triangles, and all of it gone when it is given back
  l.make(); const g = l.models[2], was = Buffer.from(bytes(g.attributes.position.array)); assert.ok(await gone(all(g))); assert.notEqual(ic.geometry, g); assert.equal(ic.mesh.geometry, g); assert.equal(ic.geometry.attributes.position.array[2], 3, 'the third one\'s own points'); assert.equal(Buffer.compare(bytes(g.attributes.position.array), was), 0); assert.ok(all(small).every(held));
  assert.ok(w.L.kept().points > 0 && w.L.kept().packed > 0); l.T.free(); await sleep(100); assert.equal(ic.geometry, small); assert.deepEqual([w.L.kept().points, w.L.kept().packed], [0, 0], 'the light worked out ahead too'); w.L.lose(); assert.equal(await new Promise(q => w.L.regain(q)), true); assert.equal(ops('get'), 0, 'nothing to ask for'); assert.equal(w.L.S.lost, 0); w.L.stop();
});

test('arrays let go, a model made late: its light is the same by whichever way it comes, and its arrays stay let go', async () => {
  const light = async (packer, order) => { const w = world({ old: !packer }), l = late(w); await order(l, g => packer ? gone(['position', 'normal', 'glow'].map(k => g.attributes[k])) : null); const g = l.models[l.models.length - 1], A = g.attributes.flood.array, r = Buffer.from(bytes(A)); if (packer) { assert.ok(!held(g.attributes.position), 'its points still let go'); w.L.stop(); } return r; };
  const day = async (l, let0) => { l.make(); await let0(l.models[0]); l.T.night(); }, before = async (l, let0) => { l.T.night(); l.make(); await let0(l.models[0]); }, between = async (l, let0) => { l.hold.on = true; l.make(() => l.part.done); await let0(l.models[0]); assert.ok(l.ic.late, 'let go before it is shown'); l.T.night(); assert.ok(!l.models[0].attributes.flood); l.hold.on = false; l.make(); }, again = async (l, let0) => { await day(l, let0); l.T.free(); l.make(); await let0(l.models[1]); };
  for (const order of [day, before, between]) assert.equal(Buffer.compare(await light(true, order), await light(false, order)), 0); const a = await light(true, again); assert.equal(Buffer.compare(a, await light(false, again)), 0); assert.notEqual(Buffer.compare(a, await light(false, day)), 0, 'the second one\'s own');
});

test('arrays let go, the floor under a model made late: with the graphics card\'s memory gone and the page not told yet, no floor is made of the blanks it then reads', async () => {
  const w = world(), P = new Float32Array(6000).map((_, i) => i), geo = A => ({ attributes: { position: w.attr(A) }, index: null, userData: {}, on: [], addEventListener(k, f) { this.on.push(f); }, dispose() { this.on.forEach(f => f()); }, setDrawRange() {} }), floor = { geometry: geo(P.slice()) }, g0 = floor.geometry, a0 = g0.attributes.position;
  w.L.let(g0, { name: 'floor' }); const b = w.send(a0); assert.ok(await gone([a0])); const l = late(w, floor); l.lvLate.parts.push({ id: 'corner', once: true, *make(g) { return geo(Float32Array.from(g.attributes.position.array)); } });
  l.make(() => l.part.done); w.lost = b.gone = true; for (let i = 0; i < 5; i++) l.T.turn(); assert.equal(floor.geometry, g0, 'the floor it was'); assert.equal(l.lvLate.whole, false);
  w.L.lose(); l.T.free(); assert.equal(await new Promise(q => w.L.regain(q)), true); w.lost = b.gone = false; w.send(a0); l.make(); assert.notEqual(floor.geometry, g0); assert.equal(Buffer.compare(bytes(floor.geometry.attributes.position.array), bytes(P)), 0); w.L.stop();
});

test('arrays let go, a model made late and sent a part at a time: with the frames stopped between two parts, its light is worked out ahead from all of it', async () => {
  // (30,000 corners: its points and normals are one frame's 0.8 MB, its glow comes with the next; the page hidden or held meanwhile, the timer that lets go still runs)
  const light = async packer => { const w = world({ old: !packer }), l = late(w, null, 30000), half = () => { const g = l.models[0]; return !!g && !!g.attributes.position && !g.attributes.glow; }; l.make(half); const g = l.models[0]; assert.ok(!g.attributes.glow && !g.attributes.normal === false, 'points and normals sent, the glow not yet');
    await sleep(2200); if (packer) assert.ok(await gone([g.attributes.position]), 'its points let go in their turn'); l.make(); if (packer) assert.ok(await gone(['normal', 'glow'].map(k => g.attributes[k]))); l.T.night(); const r = Buffer.from(bytes(g.attributes.flood.array)); if (packer) { assert.ok(!held(g.attributes.position)); assert.equal(w.gl.reads, 0, 'worked out ahead: nothing read back'); w.L.stop(); } return r; };
  assert.equal(Buffer.compare(await light(true), await light(false)), 0);
});
