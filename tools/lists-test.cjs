'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// The lists the 3D map's shapes are made in, in pages instead of plain lists that are copied whole each time they are full (js/map3d/land.js numbers, js/map3d/models.js Builder): the same numbers as with ?m3d-lists=old
const read = f => readFileSync(__dirname + '/../js/map3d/' + f, 'utf8'), cut = (t, a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); assert.ok(i > 0 && j > i, a); return t.slice(i, j); };
const V = class { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } applyMatrix4() { return this; } fromBufferAttribute(a, i) { return this.set(a.array[i * 3], a.array[i * 3 + 1], a.array[i * 3 + 2]); } distanceToSquared(v) { return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2; } };
const THREE = { Vector3: V, Matrix4: class { clone() { return this; } copy() { return this; } multiply() { return this; } identity() { return this; } }, Sphere: class { constructor() { this.center = new V(); } }, BufferAttribute: class { constructor(array) { this.array = array; } }, BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, a) { this.attributes[k] = a; } },
  Box3: class { constructor() { this.a = [Infinity, Infinity, Infinity]; this.b = [-Infinity, -Infinity, -Infinity]; } expandByPoint(v) { [v.x, v.y, v.z].forEach((q, i) => { this.a[i] = Math.min(this.a[i], q); this.b[i] = Math.max(this.b[i], q); }); } getCenter(c) { c.set(...this.a.map((q, i) => (q + this.b[i]) / 2)); } } };
const load = search => { const ctx = vm.createContext({ window: { M3D: { hx: () => 1.25 } }, location: { search }, THREE, console: { warn() {} } }), models = read('models.js');
  vm.runInContext(models.slice(models.indexOf('  const lerp = '), models.indexOf('  // ---------- the bridges ----------')) + cut(read('icons-sf.js'), '  const part = (b, name, fn)', '\n') + cut(read('land.js'), "  const LISTS_OLD = ", '  window.M3D.numbers').replace('LISTS_OLD =', 'LO =').replace('if (LISTS_OLD)', 'if (LO)') + '; this.out = { Builder, numbers, part };', ctx); return ctx.out; };
const NEW = load(''), OLD = load('?m3d-lists=old'), run = g => { let r; while (!(r = g.next()).done); return r.value; }, plain = a => Array.from(a);
const dice = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('numbers: added, read, written over and given out as with a plain list, at and round the end of a page', () => {
  for (const n of [0, 1, 65535, 65536, 65537, 140000]) { const [a, b] = [NEW, OLD].map(w => { const R = dice(5), l = w.numbers(Float64Array); for (let i = 0; i < n; i++) l.add(R() * 1e3 - 500); for (let i = 0; i < n; i += 997) l.put(i, l.at(i) + l.at(n - 1 - i)); return l; });
    assert.equal(a.length, n); for (let i = 0; i < n; i++) if (a.at(i) !== b.at(i)) assert.fail('number ' + i + ' of ' + n);
    const f = v => Math.round(v * 2); assert.deepEqual(plain(run(a.copy(Float32Array))), plain(run(b.copy(Float32Array)))); assert.equal(a.length, n); assert.deepEqual(plain(run(a.take(Int16Array, f))), plain(run(b.take(Int16Array, f)))); assert.equal(a.length, 0); a.add(3); assert.equal(a.at(0), 3); }
});

const make = (w, n, more) => { const b = new w.Builder(), R = dice(11), p = () => [R() * 9, R() * 9, R() * 9], q = () => [R(), R()]; b.id('a'); b.id('b'); for (let i = 0; i < n; i++) b.tri(i % 2, p(), p(), p(), p(), p(), p(), q(), q(), q(), i % 3 ? 0 : -1.5, R(), 1, R()); if (more) more(b, w); return b; };
const given = b => { const o = b.finish(), A = o.geometry.attributes; return { pos: plain(A.position.array), nor: plain(A.normal.array), uv: plain(A.uv.array), glow: plain(A.glow.array), mat: plain(o.mat), shade: plain(o.shade), tris: o.tris, names: o.names.join(), r: o.geometry.boundingSphere.radius }; };
const same = (n, more) => assert.deepEqual(given(make(NEW, n, more)), given(make(OLD, n, more)));
test('a model: the same out of pages as out of plain lists, whatever its size', () => { for (const n of [1, 127, 128, 129, 300, 8000]) same(n); });
test('a model: made in the pages of one before it, and beside another in the making, it has nothing of theirs', () => {
  const two = w => { const a = make(w, 700), one = given(a); assert.equal(a.pos.length, 0); const b = make(w, 90), c = make(w, 500, q => q.lists()), d = make(w, 260); return [one, given(d), given(b), given(c)]; }; assert.deepEqual(two(NEW), two(OLD));
});
test('a model: numbers of its lists read and written by place, materials and glows changed after', () => {
  same(300, b => { for (let i = b.glow.length - 9; i < b.glow.length; i++) { b.glow[i] = -b.pos[i * 3 + 1]; b.uv[i * 2] = b.nor[i * 3]; b.sh[i] = 1.9; } b.mat[b.mat.length - 3 + 1] = 0; b.mats(1, 0, 1); b.glows(0, m => m === 1, 50); });
  const b = make(NEW, 300); assert.equal(b.six, null); assert.equal(b.pos.length, 2700); assert.equal(b.pos[2700], undefined); assert.equal(b.corners, 900);
});
test('a model: a part that fails is taken back, and a file that does more with a list, or puts its own there, has plain lists from then on', () => {
  const t = [1, 2, 3], z = [0, 0], one = b => b.tri(0, t, t, t, t, t, t, z, z, z, 0);
  same(200, (b, w) => { w.part(b, 'a part', () => { one(b); one(b); throw new Error('it fails'); }); one(b); });
  same(200, b => { const held = b.mat; b.mat.splice(-3, 3, 1, 1, 0); assert.equal(held.length, 600); one(b); assert.equal(held.length, 603); assert.equal(b.pos.slice(0, 4).length, 4); });
  same(200, b => { b.glow = plain(b.glow).map(v => v + 1); one(b); });
});
