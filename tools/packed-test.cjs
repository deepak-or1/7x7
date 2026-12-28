'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// What the 3D map's coast and streets keep to answer with is held in typed arrays (js/map3d/land.js packed); with ?m3d-phone=old in Maps of plain arrays, as before. Here both forms are made from the
// real shore, the real street centrelines and the real blocks, and asked the same things: every answer, and every triangle, must be the same number
const FILES = ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/terrain.js', 'js/map3d/relief.js', 'js/map3d/paint.js', 'js/map3d/avenues.js', 'js/map3d/garden.js', 'js/map3d/rowdata.js', 'js/map3d/fabric.js', 'js/map3d/coastdata.js', 'js/map3d/coast.js', 'js/map3d/street.js', 'js/map3d/wiredata.js'];
function load(search) {
  const window = { M3D: {}, Worker: true }, ctx = vm.createContext({ window, location: { search }, performance, URLSearchParams, atob, console: { log() {}, warn() {} } });
  for (const f of FILES) { if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25; vm.runInContext(readFileSync(__dirname + '/../' + f, 'utf8'), ctx, { filename: f }); }
  return window;
}
const OLD = load('?m3d-phone=old'), NEW = load('');
const inRings = (P, x, z) => P.some(rs => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; });
const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// the blocks as made ahead of time, a hill for each place's ground
function ground(w) {
  const B = w.M3D.land.blocks().blocks, BB = B.map(P => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const rs of P) for (const [x, z] of rs[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; });
  return { B, BB, hAt: (i, x, z) => 0.05 + 0.04 * Math.sin(x * 0.7 + i) * Math.cos(z * 0.6), hoodAt: (x, z) => { for (let i = 0; i < B.length; i++) { const b = BB[i]; if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && inRings(B[i], x, z)) return i; } return -1; } };
}
const num = v => typeof v === 'boolean' ? +v : v === null ? 'null' : v === undefined ? 'none' : typeof v === 'number' ? v : Object.keys(v).sort().map(k => k + ':' + num(v[k])).join(' ');

function coast(w) {
  const G = ground(w), P = G.B, C = w.M3D.coast.make(w.M3D.coastData, { n: P.length, BB: G.BB, hoodAt: G.hoodAt, inTop: (i, x, z) => inRings(P[i], x, z), tops: i => P[i], hAt: G.hAt, xe: 620, farY: 0, piers: 'all', sand: 'soft', cliff: 'all', sink: 'sea', shore: 'c', look: 'a', rings: P, deck: () => Infinity, ends: [], fineBusy: () => false, mesh: () => null });
  let steps = 0; for (const it = C.job(); !it.next().done; steps++); return Object.assign(C, { steps });
}
let CO, CN; const coasts = () => CO ? [CO, CN] : [CO = coast(OLD), CN = coast(NEW)];

test('the coast: made with its lists in one pool, it has the same points and the same triangles, list by list and part by part', () => {
  const [a, b] = coasts(), A = a._made, B = b._made; assert.ok(a.done && b.done); assert.ok(A.n > 300000, 'points: ' + A.n); assert.equal(A.n, B.n); assert.equal(JSON.stringify(A.parts), JSON.stringify(B.parts));
  for (const k of ['P', 'N', 'kind', 'vp']) assert.equal(Buffer.compare(Buffer.from(A[k].buffer), Buffer.from(B[k].buffer)), 0, k);
  for (const k of ['vs', 'liftW']) { for (let q = 0; q < A.n; q++) if (A[k][q] !== B[k].at(q)) assert.fail(k + ' at ' + q); const R = dice(5); for (let q = 0; q < 20000; q++) { const i = Math.floor(R() * A.n); assert.equal(B[k].at(i), A[k][i]); } }   // (in order, and in none)
  let lists = 0, tris = 0; const same = (x, y, what) => { if (!x || !y) return assert.equal(!!x, !!y, what); const n = NEW.M3D.coast.len2(y), W = NEW.M3D.coast.wide(B, y); lists++; tris += n / 3; assert.equal(x.a.length, n, what); assert.equal(Buffer.compare(Buffer.from(x.a.buffer), Buffer.from(W.a.buffer)), 0, what); assert.deepEqual([...x.o], [...W.o], what); };
  same(A.base, B.base, 'base'); same(A.mid, B.mid, 'mid'); assert.equal(A.LS.length, B.LS.length); A.LS.forEach((e, i) => { same(e.f, B.LS[i].f, 'LS f ' + i); same(e.c, B.LS[i].c, 'LS c ' + i); }); A.roots.forEach((e, i) => same(e.v, B.roots[i].v, 'root ' + i));
  assert.equal(A.squares.length, B.squares.length); A.squares.forEach((s, i) => { const t = B.squares[i]; for (const k of ['idx', 'fine', 'low', 'own', 'dim', 'top', 'isle', 'was', 'neu']) same(s[k], t[k], 'square ' + i + ' ' + k); assert.equal(!!s.far, !!t.far); if (s.far) same(s.far.idx, t.far.idx, 'far ' + i); });
  assert.ok(lists > 10000 && tris > 200000, lists + ' lists, ' + tris + ' triangles');
});

test('the coast: every question about it has the same answer, asked by the shore, on the beaches and far off', () => {
  const [a, b] = coasts(); a.asked = b.asked = true; const p = OLD.Geom.proj, R = dice(7), pts = [], box = (lo, la, lo2, la2, n) => { const u = p([lo, la]), v = p([lo2, la2]); for (let q = 0; q < n; q++) pts.push([u[0] + (v[0] - u[0]) * R(), u[1] + (v[1] - u[1]) * R()]); };
  box(-122.53, 37.84, -122.35, 37.70, 25000); box(-122.514, 37.79, -122.502, 37.70, 20000); box(-122.75, 38.05, -121.9, 37.4, 20000); box(-122.41, 37.81, -122.38, 37.77, 10000); box(-115.21, 36.15, -115.13, 36.08, 1000);
  const E = [(C, x, z) => C.wet(x, z, 0.02, true), (C, x, z) => C.wet(x, z, 0, 2), (C, x, z) => C.up(x, z), (C, x, z) => C.y(x, z), (C, x, z) => C.dry(x, z), (C, x, z) => C.sand(x, z), (C, x, z) => C.lake(x, z), (C, x, z) => C.stood(x, z, 0.3, 0.05), (C, x, z) => C.pier(x, z), (C, x, z) => C.yardY(x, z), (C, x, z) => C.touches(x, z, x + 0.5, z + 0.5)];
  const seen = E.map(() => new Set()); for (let pass = 0; pass < 2; pass++) for (const [x, z] of pts) E.forEach((f, e) => { const u = num(f(a, x, z)), v = num(f(b, x, z)); if (u !== v) assert.fail('question ' + e + ' at ' + x + ', ' + z + ': ' + u + ' was, ' + v + ' is'); if (seen[e].size < 50) seen[e].add(u); });
  assert.ok(seen.every(s => s.size > 1), 'each question had more than one answer: ' + seen.map(s => s.size));
});

// as much of three.js as the coast's drawing asks for, so that the indices it writes can be read
const V3 = () => ({ set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, subScalar(d) { this.x -= d; this.y -= d; this.z -= d; return this; }, addScalar(d) { return this.subScalar(-d); } });
const T3 = { BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } }, BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, a) { this.attributes[k] = a; } setIndex(i) { this.index = i; } setDrawRange(a, b) { this.drawRange = { start: a, count: b }; } }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
  Matrix4: class { multiplyMatrices(a, b) { this.x = b.x; return this; } }, Box3: class { constructor() { this.min = V3(); this.max = V3(); } }, Frustum: class { setFromProjectionMatrix(m) { this.x = m.x; } intersectsBox(b) { return b.max.x > this.x - 15 && b.min.x < this.x + 15; } } };
test('the coast: drawn from the pool, its index, its colours and its heights are the same as the view goes round, and as places rise and sink', () => {
  const [a, b] = coasts(), g = [a, b].map((C, i) => { let r; for (const it = (i ? NEW : OLD).M3D.coast.glJob(T3, C, {}, true, null, null, null); !(r = it.next()).done;); r = r.value; while (!r.stage()); r.paint(Array.from({ length: 80 }, (_, k) => [k / 90, 0.5, 1 - k / 90])); r.show(); return r; }), p = OLD.Geom.proj;
  const same = what => { const [u, v] = g.map(G => G.meshes.map(m => [m.geometry.drawRange, m.geometry.index.array.subarray(0, m.geometry.drawRange.start + m.geometry.drawRange.count), m.geometry.attributes.position.array, m.geometry.attributes.color.array])); let n = 0; u.forEach((x, k) => { assert.equal(JSON.stringify(x[0]), JSON.stringify(v[k][0]), what); n += x[0].count / 3; for (let q = 1; q < 4; q++) assert.equal(Buffer.compare(Buffer.from(x[q].buffer, x[q].byteOffset, x[q].byteLength), Buffer.from(v[k][q].buffer, v[k][q].byteOffset, v[k][q].byteLength)), 0, what + ', part ' + k + ', ' + q); }); return n; };
  let tris = 0; for (const [lon, lat, r, on, bay, rl, simple] of [[-122.4, 37.8, 400, false, true, 40, true], [-122.4, 37.8, 60, true, true, 60, false], [-122.393, 37.796, 8, true, true, 60, false], [-122.508, 37.76, 12, true, true, 60, false], [-122.2, 37.75, 20, true, true, 60, false], [-115.17, 36.11, 20, true, false, 60, false], [-122.4, 37.8, 150, true, true, 60, false]]) { const [x, z] = p([lon, lat]);
    for (const G of g) { G.view(x, z, r, on, bay, rl, simple); if (bay) for (const mv of [false, true, false]) G.fit({ matrixWorld: { elements: Array.from({ length: 16 }, (_, k) => k === 12 ? x : k === 13 ? r / 4 : k === 14 ? z : 0.5) }, matrixWorldInverse: { x }, projectionMatrix: { elements: Array(16).fill(1) } }, mv, 1, 1e4); } tris += same('view at ' + lon + ', ' + lat); } assert.ok(tris > 50000, 'triangles drawn: ' + tris);
  for (const G of g) for (let i = 0; i < 171; i++) G.tint(i, [i / 200, 0.4, 0.3], [0.2, i / 200, 0.3], [0.1, 0.2, i / 200], 40000); same('tinted');
  const R = dice(15), box = [360, 780, 470, 900], pts = [], Q = a._made.P; while (pts.length < 3000) { const k = Math.floor(R() * a._made.n) * 3; if (Q[k] > box[0] && Q[k] < box[2] && Q[k + 2] > box[1] && Q[k + 2] < box[3]) pts.push([Q[k] + 0.01 * R(), Q[k + 2] + 0.01 * R()]); }   // (by its own points: it draws ground there)
  const ask = what => { let n = 0; for (const [x, z] of pts) { const u = a.drawn(x, z, box), v = b.drawn(x, z, box); assert.equal(!!u, !!v); if (u) { const y = u.at(x, z); if (y > -1) n++; assert.equal(v.at(x, z), y, what); } } return n; };
  for (let k = 0; k < 400; k++) { const i = Math.floor(R() * 171), h = R() < 0.4 ? 0 : R() * 0.3; assert.equal(g[0].lift(i, h), g[1].lift(i, h)); if (k % 50 === 9) same('after ' + k + ' lifts'); if (k === 200) { const n = ask('while places stand higher'); assert.ok(n > 1000, 'points on ground the coast draws: ' + n); } } for (const G of g) for (let i = 0; i < 171; i++) G.lift(i, 0); same('all let down'); ask('let down');
});

test('the coast: the old land cut out of an index and put back is the index it was', () => {
  for (const T of [Uint32Array, Uint16Array]) { const R = dice(3), n = 5000, pos = new Float32Array(n * 3).map(() => R() * 100), idx = new T(30000).map(() => Math.floor(R() * n)), geo = () => ({ index: { array: idx.slice(), needsUpdate: false, updateRange: {} }, attributes: { position: { array: pos } }, drawRange: { start: 0, count: 30000 }, setDrawRange(a, b) { this.drawRange = { start: a, count: b }; } }), a = geo(), b = geo(), box = [20, 20, 90, 90];
    const ua = OLD.M3D.coast.carve(null, a, box), ub = NEW.M3D.coast.carve(null, b, box), c = a.drawRange.count; assert.ok(c > 0 && c < 30000); assert.equal(b.drawRange.count, c); assert.deepEqual([...a.index.array.subarray(0, c)], [...b.index.array.subarray(0, c)]); ua(); ub(); assert.deepEqual([...a.index.array], [...idx]); assert.deepEqual([...b.index.array], [...idx]); assert.equal(b.drawRange.count, 30000); }
});

// San Francisco's centrelines, as the page takes them out of js/map3d/garden-worker.js
const BYTES = (() => { const s = atob(/atob\("([^"]+)"\)/.exec(readFileSync(__dirname + '/../js/map3d/garden-worker.js', 'utf8'))[1]); return Uint8Array.from(s, c => c.charCodeAt(0)); })();
// Three big streets as js/map3d/roads.js gives them (its streets): Geary Boulevard along the ground's own paint for a part of it, Van Ness Avenue, a highway drawn along all its points, and a highway south of the city
function ribbons(w) {
  const p = w.Geom.proj, of = (L, hw, trunk) => { const Q = L.map(p), X = [], Z = []; for (let i = 1; i < Q.length; i++) for (let k = i > 1 ? 1 : 0; k <= 12; k++) { X.push(Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * k / 12); Z.push(Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * k / 12); }
    const N = X.map((x, i) => { const a = Math.max(0, i - 1), b = Math.min(X.length - 1, i + 1), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]); return [-(Z[b] - Z[a]) / l, (X[b] - X[a]) / l]; }), Y = X.map((x, i) => 0.06 + 0.01 * Math.sin(i)); return { X, Z, Y, NX: N.map(n => n[0]), NZ: N.map(n => n[1]), hw, lanes: 3, trunk, full: function* () { yield; return [X, Z, Y]; } }; };
  return [of([[-122.4390, 37.7836], [-122.4640, 37.7812], [-122.4860, 37.7802]], 0.09, false), of([[-122.4194, 37.7752], [-122.4244, 37.8005]], 0.1, true), of([[-122.4300, 37.6800], [-122.4130, 37.6500], [-122.3950, 37.6100]], 0.1, true)];
}
function streets(w) {
  let marks = false, cut = false, k = 0; const G = ground(w), g = w.Geom.proj([-122.4640, 37.7812]), N = w.M3D.street.make({ bytes: BYTES, wires: w.M3D.wireData, lines: () => true, marks: () => marks, city: { left: 371, top: 804, unit: 600 }, hood: G.hoodAt, hAt: G.hAt, drawn: null, ground: (x, z) => 0.05, strip: [], walks: [], lots: null, streets: () => ribbons(w), motorways: () => [], gives: (x, z) => x > g[0], solid: () => false, house: null, kerbs: null, thin: null, model: () => false, blocked: (x, z) => cut && Math.sin(x * 3) * Math.sin(z * 3) > 0.5 });
  const turn = () => { assert.ok(k++ < 1e6, 'the plan ends'); return N.plan.next().done; }; while (!N.out) turn(); for (let q = 0; q < 5; q++) turn(); assert.ok(!N.full); marks = true; while (!turn()); assert.ok(N.full && N.out);   // (the highways outside the city first, its painted streets known later, as the page has it)
  return Object.assign(N, { recut: () => { cut = true; for (const it = N.oakland(); !it.next().done;); } });
}
test('the streets: laid with their roadways in typed lists, a point is as far from the nearest edge, and the same things stand in every square', () => {
  const a = streets(OLD), b = streets(NEW), R = dice(9), p = OLD.Geom.proj, u = p([-122.52, 37.82]), v = p([-122.36, 37.60]); assert.ok(a.full && b.full && a.roads === b.roads && a.roads > 5000, 'streets: ' + a.roads);
  let on = 0; for (let q = 0; q < 300000; q++) { const x = u[0] + (v[0] - u[0]) * R(), z = u[1] + (v[1] - u[1]) * R(), e = a.edge(x, z); if (e < 0) on++; if (e !== b.edge(x, z)) assert.fail('edge at ' + x + ', ' + z); } assert.ok(on > 10000, 'points on a roadway: ' + on);
  const run = (N, i, j) => { const g = N.chunk(i, j); let r; while (!(r = g.next()).done); return r.value; }, KEYS = ['car', 'rank', 'tram', 'lamp', 'palm', 'people', 'road', 'mark', 'wire', 'tree', 'glow', 'pool'];
  const same = (lon, lat, w, h, what) => { const [cx, cz] = p([lon, lat]), i0 = Math.floor(cx / a.CS), j0 = Math.floor(cz / a.CS), n = {}, all = []; for (let i = i0 - w; i <= i0 + w; i++) for (let j = j0 - h; j <= j0 + h; j++) { assert.equal(JSON.stringify(a.box(i, j)), JSON.stringify(b.box(i, j))); const x = run(a, i, j), y = run(b, i, j); for (const k of KEYS) { n[k] = (n[k] || 0) + x[k].length; all.push(...x[k]); assert.equal(Buffer.compare(Buffer.from(x[k].buffer), Buffer.from(y[k].buffer)), 0, what + ', square ' + i + ', ' + j + ' ' + k); } } n.all = all; return n; };
  const city = same(-122.4040, 37.7915, 6, 7, 'downtown'); assert.ok(city.car > 12000 && city.wire > 5000 && city.tram > 0, 'cars, wires and streetcars compared: ' + [city.car, city.wire, city.tram]); assert.ok(same(-122.4640, 37.7812, 5, 2, 'Geary').car > 1000); assert.ok(same(-122.4220, 37.7880, 2, 4, 'Van Ness').car > 1000); assert.ok(same(-122.4130, 37.6500, 3, 5, 'the highway south').car > 100);
  const was = same(-122.2710, 37.8040, 3, 3, 'Oakland').all; assert.ok(was.length > 10000); a.recut(); b.recut(); const now = same(-122.2710, 37.8040, 3, 3, 'Oakland laid again').all; assert.ok(now.length > 1000 && JSON.stringify(now) !== JSON.stringify(was), 'and it was laid otherwise'); same(-122.4040, 37.7915, 2, 2, 'downtown after it');
});

// San Francisco's houses by the City's records: which of them stands at a point (js/map3d/fabric.js filed), in both forms
test('the houses: the same ones stand at a point, in a box, and in the way of a row on steep ground, also over the sides of the chunks', () => {
  const make = w => { const G = ground(w), HOODS = w.GEO.hoods, dc = HOODS.findIndex(h => h.name === 'Daly City'), steep = (i, x, z) => 0.3 + 0.25 * Math.sin(x * 1.1) + 0.2 * Math.cos(z * 1.3), drawn = Object.assign((x, z) => steep(0, x, z), { DEEP: 1, plain: () => true, or: (x, z, y) => y, near: () => ({ plain: true, split: false }), on: (o, x, z) => steep(0, x, z) }); G.BB[dc][1] -= 3; return w.M3D.fabric.make({ rows: true, boxes: null, lanes: null, HOODS, BB: G.BB, HT: HOODS.map(() => 0.3), hAt: steep, stood: null, drawn, INFO: w.INFO, SUBD: {}, REGS: w.REGIONS || {}, proj: w.Geom.proj, inTop: (i, x, z) => inRings(G.B[i], x, z) || (i === dc && inRings(G.B[i], x, z + 3)), avoid: [], strip: [], solid: null, built: null, model: null, dense: null, planted: null, paved: null, look: 'a', isles: null, road: () => false, park: null }); };
  const A = make(OLD), B = make(NEW), CS = NEW.M3D.fabric.CS, D = NEW.M3D.rowData, keys = Object.keys(D.at).map(Number), R = dice(21), run = g => { let r; while (!(r = g.next()).done); return r.value; }; assert.ok(CS > 0 && keys.length > 50, 'chunks of houses: ' + keys.length);
  let hits = 0, n = 0; const ask = (x, z, r) => { const u = A.stands(x, z, r); n++; if (u) hits++; if (u !== B.stands(x, z, r)) assert.fail('stands at ' + [x, z, r]); };
  for (const k of keys) { const x0 = Math.floor(k / 65536) * CS, z0 = k % 65536 * CS; for (let q = 0; q < 700; q++) { const e = q % 4, x = x0 + (e === 1 ? Math.floor(R() * (CS + 1)) : R() * CS), z = z0 + (e === 2 ? Math.floor(R() * (CS + 1)) : e === 3 ? (R() < 0.5 ? 0 : CS) + (R() - 0.5) * 0.1 : R() * CS); ask(x, z, [0, 0.02, 0.1, 0.4][q >> 2 & 3]); } }
  assert.ok(hits > 5000 && n - hits > 5000, hits + ' of ' + n + ' in a house');
  let homes = 0; for (let q = 0; q < 400; q++) { const k = keys[Math.floor(R() * keys.length)], x = Math.floor(k / 65536) * CS + (q & 1 ? 0 : R() * CS), z = k % 65536 * CS + (q & 2 ? 0 : R() * CS), box = q & 4 ? [Math.floor(x), Math.floor(z), Math.floor(x) + 1, Math.floor(z) + 1] : [x, z, x + R() * 3, z + R() * 3], u = run(A.homes(box)), v = run(B.homes(box)); homes += u.length; assert.equal(JSON.stringify(u), JSON.stringify(v), 'houses in ' + box); } assert.ok(homes > 2000, 'houses in boxes: ' + homes);
  // (chunks all over the city, and those along its southern line, where the next town's made-up houses keep off the records': meets; Daly City is let reach three units over the line here, so that many of its houses would stand in one)
  const some = keys.filter((k, q) => q % Math.ceil(keys.length / 25) === 0).map(k => [Math.floor(k / 65536), k % 65536]), [lx, lz] = NEW.Geom.proj([-122.48, 37.7083]), [hx] = NEW.Geom.proj([-122.39, 37.7083]); for (let i = Math.floor(lx / CS); i <= Math.floor(hx / CS); i++) for (const d of [-1, 0, 1]) some.push([i, Math.floor(lz / CS) + d]);
  let rows = 0, more = 0; for (const [ix, iz] of some) { const u = A.chunk(ix, iz), v = B.chunk(ix, iz); rows += u.nr || 0; more += u.nb || 0; assert.equal(JSON.stringify(u), JSON.stringify(v), 'chunk ' + ix + ', ' + iz); } assert.ok(rows > 1000 && more > 100, 'on steep ground, rows made: ' + rows + ', other houses: ' + more);
});

test('triangles to stand things on: the same height out of the packed lists', () => {
  const P = NEW.M3D.relief.patch(0, 0, 40, 40), Q = NEW.M3D.relief.patch(0, 0, 40, 40), R = dice(11); for (let k = 0; k < 20000; k++) { const x = R() * 42 - 1, z = R() * 42 - 1, t = [x, R() * 0.2, z, x + R() - 0.5, R() * 0.2, z + R() - 0.5, x + R() - 0.5, R() * 0.2, z + R() - 0.5]; P.add(...t); Q.add(...t); } Q.pack();
  let hit = 0; for (let k = 0; k < 200000; k++) { const x = R() * 42 - 1, z = R() * 42 - 1, y = P.at(x, z); if (y > -1) hit++; if (y !== Q.at(x, z)) assert.fail('height at ' + x + ', ' + z); assert.equal(P.any(x, z, x + 1, z + 1, 0.1), Q.any(x, z, x + 1, z + 1, 0.1)); } assert.ok(hit > 50000);
});

test('the packed forms by themselves: lists as a Map of arrays holds them, flags, grids by squares, numbers coded', () => {
  const K = NEW.M3D.packed, R = dice(13), run = g => { let r; while (!(r = g.next()).done); return r.value; }; assert.equal(OLD.M3D.packed, null);
  const L = K.lists(), M = new Map(); for (let q = 0; q < 200000; q++) { const k = Math.floor(R() * 40000) * (R() < 0.5 ? 65536 : 1) - 5000; if (M.has(k | 0)) M.get(k | 0).push(q); else M.set(k | 0, [q]); L.add(k, q); }
  const check = () => { assert.equal(L.size, M.size); for (const [k, l] of M) { const o = []; for (let e = L.at(k); e; e = L.next(e)) o.push(L.ref(e)); assert.deepEqual(o, l); } for (let k = -9000; k < -5000; k++) assert.equal(L.at(k), 0); }; check(); run(L.pack()); check(); assert.throws(() => L.add(1, 1));
  const F = K.flags(), G = new Map(); for (let q = 0; q < 50000; q++) { const k = Math.floor(R() * 9e6) - 1000, v = R() < 0.5; F.set(k, v); G.set(k, v); } for (const [k, v] of G) assert.equal(F.get(k), v); assert.equal(F.get(12345678), undefined); F.clear(); for (const k of G.keys()) assert.equal(F.get(k), undefined);
  for (const [nx, nz] of [[100, 77], [16, 16], [33, 1], [300, 200]]) { const on = new Uint8Array(nx * nz).map(() => R() < 0.1), A = [new Float32Array(nx * nz).map(() => R()), new Int16Array(nx * nz).map(() => R() * 300)], T = run(K.tiled(nx, nz, k => on[k], A)); let n = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (on[j * nx + i]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (i + a < nx && j + b < nz) { const e = T.at(i + a, j + b); assert.ok(e > 0); n++; A.forEach((x, q) => assert.equal(T.G[q][e], x[(j + b) * nx + i + a])); } assert.ok(n); assert.equal(T.G[0][0], 0); }
  for (const many of [3, 200, 5000]) { const v = Float32Array.from({ length: many }, () => R()), a = Float32Array.from({ length: 70000 }, () => v[Math.floor(R() * R() * many)]), c = run(K.coded(a)); for (let k = 0; k < a.length; k++) assert.equal(c.at(k), a[k]); for (let q = 0; q < 50000; q++) { const k = Math.floor(R() * a.length); assert.equal(c.at(k), a[k]); } }
});
