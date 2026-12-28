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
    postMessage(d, t) { const e = { data: structuredClone(d, { transfer: t || [] }) }; setTimeout(() => { if (!this.dead) this.self.onmessage(e); }, 0); } terminate() { this.dead = true; } }
  const window = { M3D: {}, Worker, WeakRef, FinalizationRegistry, CompressionStream: o.old ? undefined : CompressionStream, DecompressionStream };
  const ctx = vm.createContext({ window, Worker, WeakRef, FinalizationRegistry, CompressionStream, DecompressionStream, Response, performance, setTimeout, clearTimeout, Blob: class { constructor(p) { this.text = p.join(''); } }, URL: { createObjectURL: b => b.text, revokeObjectURL() {} }, console: { warn: s => warned.push(s) },
    Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Map, Promise });
  vm.runInContext(part, ctx);
  // the graphics card: a buffer is what was last sent to it
  const gl = { ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_READ_BUFFER: 3, bound: {}, reads: 0, getParameter(k) { return this.bound[k]; }, isBuffer: b => !!b && !b.gone, bindBuffer(k, b) { this.bound[k] = b; }, getBufferSubData(k, at, A) { this.reads++; bytes(A).set(this.bound[k].bytes); } };
  const L = window.M3D.letGo.make({}, { getContext: () => gl, capabilities: { isWebGL2: true } });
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

test('arrays let go: a landmark\'s points are kept once each and give the same triangles', async () => {
  const w = world(), g = mesh(w), owner = { geometry: g }, was = Float32Array.from(g.attributes.position.array); w.L.let(g, { name: 'test', only: ['position'], weld: owner }); w.send(g.attributes.position); assert.ok(await gone([g.attributes.position])); const g2 = mesh(w), n2 = g2.attributes.normal, was2 = Buffer.from(bytes(n2.array)); w.L.let(g2, { name: 'test', only: ['normal'], table: ['normal'] }); w.send(n2); assert.ok(await gone([n2])); assert.equal(Buffer.compare(bytes(n2.array), was2), 0);
  assert.notEqual(owner.geometry, g); const P = owner.geometry.attributes.position, I = owner.geometry.index.array; assert.equal(P.count, 500); assert.equal(I.length, 3000); assert.equal(owner.geometry.boundingBox, g.boundingBox);
  for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) assert.ok(Object.is(P.array[I[i] * 3 + k], was[i * 3 + k])); assert.ok(Object.is(P.getY(3), P.array[10]));
  assert.equal(Buffer.compare(bytes(g.attributes.position.array), bytes(was)), 0, 'the whole array, made again'); assert.equal(w.gl.reads, 0, 'without asking the graphics card'); w.L.stop();
});

test('arrays let go: after a lost context every one of them comes back, before anything is drawn', async () => {
  const w = world(), g = mesh(w), l = [g.attributes.position, g.attributes.normal, g.index], was = l.map(a => Buffer.from(bytes(a.array))); w.L.let(g, { name: 'test', weld: { geometry: g } }); const bufs = l.map((a, i) => w.send(a, i === 2)); assert.ok(await gone(l));
  w.L.lose(); for (const b of bufs) b.gone = true; assert.equal(w.L.S.gone, true); const ok = await new Promise(r => w.L.regain(r)); assert.equal(ok, true); assert.equal(w.L.S.gone, false);
  l.forEach((a, i) => assert.equal(Buffer.compare(bytes(a.array), was[i]), 0)); assert.equal(w.gl.reads, 0); assert.equal(w.L.S.lost, 0); await sleep(2200); assert.ok(l.slice(1).every(held), 'none let go before it was sent again'); l.forEach((a, i) => w.send(a, i === 2)); assert.ok(await gone(l), 'and then again'); w.L.stop();
});

test('arrays let go: without the packer none is, and a worker that fails gives all of them back', async () => {
  assert.equal(world({ old: true }).L, null); const w = world(), g = mesh(w), a = g.attributes.normal, was = Buffer.from(bytes(a.array)); w.L.let(g, { name: 'test' }); w.send(a); assert.ok(await gone([a])); w.workers[0].onerror({ message: 'gone' });
  assert.ok(held(a)); assert.equal(Buffer.compare(bytes(a.array), was), 0); assert.equal(w.warned.length, 1); w.send(a); await sleep(2200); assert.ok(held(a), 'and kept from then on');
});
