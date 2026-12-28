// The Las Vegas ground (tools/lvground3d.js, js/map3d/lvground.js): which service roads become drives, and that the map reads back exactly what the tool packed.
//   node --test tools/lvground-test.cjs
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { choose, pack, half, level, lotRings, KIND } = require('./lvground3d.js'), root = path.join(__dirname, '..');
const O = [-115.185, 36.080], KY = 111320, KX = KY * Math.cos(O[1] * Math.PI / 180), geo = p => p.map(([x, y]) => ({ lon: O[0] + x / KX, lat: O[1] + y / KY })), way = (tags, p) => ({ type: 'way', id: 1, tags, geometry: geo(p) }), all = () => true;
const near = (a, b, e = 0.2) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

function map() {
  const window = {}, c = vm.createContext({ window, console, performance, atob, location: { search: '' } }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
  window.M3D.street = { CS: 1.5, NS: 12 }; for (const f of ['js/map3d/lotdata.js', 'js/map3d/lvgrounddata.js', 'js/map3d/lvground.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f }); return window;
}

test('a way in a tunnel, on a bridge or on another level is no drive', () => {
  assert.ok(level({ highway: 'service' })); assert.ok(level({ covered: 'yes' })); for (const t of [{ tunnel: 'building_passage' }, { bridge: 'yes' }, { layer: '-1' }, { indoor: 'yes' }]) assert.ok(!level(t), JSON.stringify(t));
});

test('a drive is as wide as its lanes, or its kind, says', () => {
  near(half({ lanes: '2' }), 3.6); assert.ok(half({ oneway: 'yes' }) < half({})); assert.ok(half({ lanes: '99' }) < 4);
});

test('the part of a drive in a car park is left out, the rest is kept; a garage\'s aisles go', () => {
  const lot = [[[100, 0], [200, 0], [200, 60], [100, 60]]], garage = way({ amenity: 'parking', parking: 'multi-storey' }, [[300, 0], [360, 0], [360, 60], [300, 60], [300, 0]]);
  const g = choose([garage, way({ highway: 'service' }, [[20, 30], [250, 30]]), way({ highway: 'service', service: 'parking_aisle' }, [[110, 10], [190, 10]]), way({ highway: 'service', service: 'parking_aisle' }, [[310, 30], [350, 30]])], [], [], [lot], all);
  assert.equal(g.ways.length, 2); assert.equal(g.n.lot, 1); assert.equal(g.n.garage, 1); near(g.ways[0].p[0][0], 20); near(g.ways[0].p[1][0], 100, 5); near(g.ways[1].p[0][0], 200, 5); near(g.ways[1].p[1][0], 250);
});

test('the ground inside a drop-off loop is planted; a garden that is part of a building is not', () => {
  const loop = Array.from({ length: 17 }, (_, i) => [500 + 12 * Math.cos(i % 16 * Math.PI / 8), 500 + 12 * Math.sin(i % 16 * Math.PI / 8)]), sq = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  const g = choose([way({ highway: 'service' }, loop)], [way({ leisure: 'garden' }, sq), way({ leisure: 'garden', 'building:part': 'roof' }, sq)], [], [], all); assert.deepEqual(g.areas.map(a => a.kind).sort(), [KIND.garden, KIND.island]);
});

test('a broken answer is left out, not drawn', () => {
  const g = choose([way({ highway: 'service' }, [[0, 0], [NaN, 5]]), { type: 'way', tags: { highway: 'service' } }, null, { type: 'way', tags: 7, geometry: 'x' }].filter(Boolean), [], [], [], all); assert.equal(g.ways.length, 0);
});

test('the map reads back what the tool packed, and refuses a list cut short', () => {
  const w = map(), got = { ways: [{ hw: 3.3, aisle: false, p: [[10, 20], [110.5, 20], [110.5, 95.3]] }, { hw: 2.9, aisle: true, p: [[2000, 7000], [2100, 6900]] }], areas: [{ kind: 1, p: [[5, 5], [25, 5], [25, 30]] }] }, bytes = pack(got), data = { origin: O, ways: 2, areas: 1, data: bytes.toString('base64') }, r = w.M3D.lvGround.read(data);
  assert.equal(r.ways.length, 2); near(r.ways[0].hw, 3.3, .01); assert.equal(r.ways[1].aisle, true); assert.equal(r.areas[0].kind, 1); const p = w.Geom.proj([O[0] + 110.5 / KX, O[1] + 95.3 / KY]); near(r.ways[0].p[2][0], p[0], 1e-4); near(r.ways[0].p[2][1], p[1], 1e-4);
  assert.throws(() => w.M3D.lvGround.read(Object.assign({}, data, { data: bytes.subarray(0, bytes.length - 3).toString('base64') })), /cut short/); assert.throws(() => w.M3D.lvGround.read(Object.assign({}, data, { ways: 3 })), /cut short/);
});

test('the file in the repository is whole: drives, gardens, no middle of a drive in a car park', () => {
  const w = map(), r = w.M3D.lvGround.read(w.M3D.lvGroundData); assert.ok(r.ways.length > 1000); assert.ok(r.areas.filter(a => a.kind < 2).length > 50); for (const q of r.ways) assert.ok(q.p.length > 1 && q.hw > 1 && q.hw < 8);
  const lots = lotRings(w.M3D.lotData).map(l => l.map(g => g.map(([x, y]) => w.Geom.proj([O[0] + x / KX, O[1] + y / KY])))), pip = (g, x, z) => { let c = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const a = g[i], b = g[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  let n = 0, inn = 0; for (const q of r.ways) for (let i = 1; i < q.p.length; i++) { const x = (q.p[i][0] + q.p[i - 1][0]) / 2, z = (q.p[i][1] + q.p[i - 1][1]) / 2; n++; if (lots.some(l => pip(l[0], x, z) && !l.slice(1).some(h => pip(h, x, z)))) inn++; } assert.ok(inn < n * .02, `${inn} of ${n} in a car park`);
});

// the drawing with a three.js that only takes down what it is given: every shader made, every render target and whether it was let go
function drawn() {
  const w = map(), shaders = [], targets = [], any = () => class { constructor(...a) { this.a = a; this.children = []; } setAttribute() {} deleteAttribute() {} setIndex() {} setUsage() {} add() {} removeFromParent() {} dispose() {} set() {} };
  const THREE = new Proxy({ Mesh: class { constructor(geometry, material) { Object.assign(this, { geometry, material }); } removeFromParent() {} }, ShaderMaterial: class { constructor(o) { shaders.push(o.vertexShader + o.fragmentShader); } dispose() {} }, MeshStandardMaterial: class { constructor() { const m = this; shaders.push(() => { const s = { uniforms: {}, vertexShader: '#include <common>', fragmentShader: '#include <common>' }; m.onBeforeCompile(s); return s.vertexShader + s.fragmentShader; }); } dispose() {} },
    WebGLRenderTarget: class { constructor(width, height) { Object.assign(this, { width, height, live: true, texture: {} }); targets.push(this); } dispose() { this.live = false; } } }, { get: (t, k) => t[k] || (t[k] = any()) });
  const renderer = { capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 }, compile() {}, getRenderTarget: () => null, getClearColor: c => c, getClearAlpha: () => 0, setClearColor() {}, setRenderTarget() {}, render() {}, readRenderTargetPixels() {} };
  return { gl: w.M3D.lvGround.gl(THREE, renderer, {}, false), shaders: shaders.map(s => typeof s === 'function' ? s() : s), live: () => targets.filter(t => t.live).length };
}

test('each of its four shaders is known for the ground\'s own by the map\'s shader error handler', () => {
  const m = /if \(\/(\S+)\/\.test\(src\)\) gnFail\(/.exec(fs.readFileSync(path.join(root, 'js/map3d.js'), 'utf8')); assert.ok(m, 'the handler asks for the ground'); const { shaders } = drawn(); assert.equal(shaders.length, 4); for (const s of shaders) assert.match(s, new RegExp(m[1]));
});

test('a bake left off half way leaves no picture behind: the next one, or dispose, lets it go', () => {
  const d = drawn(), L = new Float32Array(6), F = new Float32Array(12), b = () => d.gl.bake(100, 200, [L, L], [F]), whole = g => { while (!g.next().done); };
  whole(b()); assert.equal(d.live(), 1); const half = b(); half.next(); half.next(); assert.equal(d.live(), 2); whole(b()); assert.equal(d.live(), 1); const last = b(); last.next(); last.next(); d.gl.dispose(); assert.equal(d.live(), 0);
});

test('away from Las Vegas its picture is let go, and the next visit bakes it again', () => {
  const d = drawn(), b = () => { const g = d.gl.bake(100, 200, [new Float32Array(6)], [new Float32Array(12)]); while (!g.next().done); }; b(); assert.equal(d.live(), 1); d.gl.free(); assert.equal(d.live(), 0); b(); assert.equal(d.live(), 1);
});

// two places side by side with a groove of 40 m between them, in map units (a unit is about 143 m), and what stands there
const U = 143, sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], TOPS = [[3, [[sq(4000, 0, 4004, 4)]]], [4, [[sq(4000, 4 + 40 / U, 4004, 8)]]]];
test('the groove between two places is ground, and a drive cut at it goes on over it; two that do not line up are left as they are', () => {
  const { lvGround: V } = map().M3D, s = V.seams(TOPS, () => .07); assert.equal(s.length, 1); near(Math.abs(s[0].d) * U, 40, .1); near(s[0].l, 4, .01); assert.equal(V.seams([TOPS[0], [4, [[sq(4000, 5, 4004, 8)]]]], () => 0).length, 0);
  const z0 = 4 + 5 / U, z1 = 4 + 35 / U, way = (hw, ...p) => ({ hw, aisle: false, p }), m = V.mend([way(3, [4001, 2], [4001, z0]), way(3, [4001, 6], [4001, z1]), way(3, [4002, 2], [4002, z0]), way(3, [4002.5, 6], [4002.2, z1]), way(3, [4003, 2], [4003, z0]), way(5, [4003, 6], [4003, z1])], s);
  assert.equal(m.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(m[0].p)).map(p => +p[1].toFixed(3)).sort(), [+z0.toFixed(3), +z1.toFixed(3)]); assert.equal(m[0].p[0][0], 4001);
});

test('no palm and no shrub stands under a roof, however high, and no crown reaches into a wall', () => {
  const w = map(), V = w.M3D.lvGround; w.M3D.land.tri2 = r => r.slice(2).map((_, i) => [0, i + 1, i + 2]); w.M3D.hx = () => 1.25;
  // one garden all over a place 4 units wide; a roof 20 m up over its west half, a wall 30 m tall 3 units in
  const bytes = pack({ ways: [], areas: [0, 1, 2, 3, 4, 5].map(k => ({ kind: 0, p: [[5, 5 + 90 * k], [560, 5 + 90 * k], [560, 90 + 90 * k], [5, 90 + 90 * k]] })) }), data = { origin: O, ways: 0, areas: 6, data: bytes.toString('base64') }, [X, Z] = w.Geom.proj(O), x2 = X + 2, x3 = X + 3, n0 = Z - 4;
  const y = m => .07 + m / U, over = function* (b, put) { put(X, y(20), n0, x2, y(20), n0, x2, y(20), Z); yield; put(X, y(20), n0, x2, y(20), Z, X, y(20), Z); put(x3, y(0), n0, x3, y(30), n0, x3, y(30), Z); put(x3, y(0), n0, x3, y(30), Z, x3, y(0), Z); };
  const run = env => { const n = V.make(data, Object.assign({ tops: [[3, [[sq(X, n0, X + 4, Z)]]]], hAt: () => .07, built: () => [], solid: () => false, tris: () => [], ways: [], road: () => false, wet: () => false, lots: [], bake: function* () { return { at: () => [9, 20, 9, 9], road: function* () { return () => 9; } }; } }, env)), g = n.plan(); while (!g.next().done); const l = { palm: [], shrub: [] }; for (let i = Math.floor(X / 1.5) - 1; i < X / 1.5 + 5; i++) for (let j = Math.floor(n0 / 1.5) - 1; j < Z / 1.5 + 1; j++) { const c = n.cell(i, j); if (c) for (const [k, m] of [['palm', 12], ['shrub', 8]]) for (let q = 0; q < c[k].length; q += m) l[k].push(c[k][q]); } return l; };
  const a = run({}), b = run({ over }), far = x => Math.abs(x - x3) * U; assert.ok(a.palm.some(x => x < x2) && a.palm.some(x => far(x) < 3) && a.shrub.some(x => x < x2)); assert.ok(b.palm.length > 5 && b.shrub.length > 50);
  assert.ok(b.palm.every(x => x > x2 && far(x) > 3.3), 'a palm'); assert.ok(b.shrub.every(x => x > x2), 'a shrub'); assert.ok(b.shrub.some(x => far(x) < 3), 'shrubs may stand by a wall'); assert.ok(b.palm.every(x => a.palm.includes(x)), 'the others stand where they stood');
  assert.ok(run({ wall: (x, z, r) => (x > x3 - r ? 12 : 0) }).palm.every(x => x < x3));
});

// ---- the golf courses ----
const { packGolf, G } = require('./lvground3d.js'), inR = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }, inP = (rs, x, y) => inR(rs[0], x, y) && !rs.slice(1).some(h => inR(h, x, y));

test('golf: the map reads back what the tool packed, and refuses a list cut short', () => {
  const w = map(), box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], one = { name: 'A', out: [box(0, 0, 400, 300)], areas: [{ kind: G.fairway, r: [box(20, 20, 60, 200)] }, { kind: G.sand, r: [box(70, 20, 80, 30)] }], lines: [{ hw: 1.2, p: [[5, 5], [100, 90.5]] }], pins: [[40, 190]], trees: [{ palm: true, r: 0, p: [200, 200] }, { palm: false, r: 3, p: [210, 180] }] };
  const bytes = packGolf([one]), data = { origin: O, golf: { names: ['A'], trees: 2, data: bytes.toString('base64') } }, [c] = w.M3D.lvGolf.read(data); assert.equal(c.name, 'A'); assert.deepEqual([...c.areas.map(a => a.kind)], [G.fairway, G.sand]); near(c.lines[0].hw, 1.2, .01); assert.deepEqual([...c.trees.map(t => t.palm + ' ' + t.r)].sort(), ['false 3', 'true 0']);
  const p = w.Geom.proj([O[0] + 100 / KX, O[1] + 90.5 / KY]); near(c.lines[0].p[1][0], p[0], 1e-4); near(c.lines[0].p[1][1], p[1], 1e-4); assert.throws(() => w.M3D.lvGolf.read({ origin: O, golf: Object.assign({}, data.golf, { data: bytes.subarray(0, bytes.length - 3).toString('base64') }) }), /cut short/); assert.throws(() => w.M3D.lvGolf.read({ origin: O, golf: Object.assign({}, data.golf, { trees: 5 }) }), /cut short/);
});

test('golf: the file in the repository holds the five courses whole, each named as the parks\' own, and no tree stands on what is mown, on sand or in water', () => {
  const w = map(), cs = w.M3D.lvGolf.read(w.M3D.lvGroundData), parks = fs.readFileSync(path.join(root, 'js/map3d/parkdata.js'), 'utf8'); assert.equal(cs.length, 5); for (const c of cs) { assert.ok(parks.includes(JSON.stringify(c.name)), c.name); const n = k => c.areas.filter(a => a.kind === k).length;
    assert.ok(n(G.fairway) >= 15 && n(G.green) >= 14 && n(G.tee) >= 25 && n(G.sand) >= 20, c.name); assert.ok(c.pins.length === (c.name === 'Las Vegas Golf Center' ? 0 : 18), c.name); assert.ok(c.trees.length > 150, c.name);
    let bad = 0; for (const t of c.trees) if (!inP(c.out, t.p[0], t.p[1]) || c.areas.some(a => a.kind !== G.desert && inP(a.r, t.p[0], t.p[1]))) bad++; assert.ok(bad <= c.trees.length * .005, `${c.name}: ${bad} trees where none should be`); }
});

test('golf: a course is cut at a place\'s edge with nothing lost and nothing twice', () => {
  // (tri2 is three.js's: the square with its hole is given to it here already cut in triangles)
  const w = map(); w.M3D.land.tri2 = () => [[0, 1, 4], [1, 5, 4], [1, 2, 5], [2, 6, 5], [2, 3, 6], [3, 7, 6], [3, 0, 7], [0, 4, 7]]; const out = [sq(4000, 0, 4010, 10), sq(4004, 4, 4006, 6)], tops = [[7, [[[3998, 2], [4005, 2], [4005, 8]], [[3998, 2], [4005, 8], [3998, 8]]]]], ps = w.M3D.lvGolf.pieces(out, tops, 9), ar = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2), sum = k => ps.filter(p => p[0] === k).reduce((s, p) => s + ar(p[1]), 0); near(sum(7), 28, .01); near(sum(9), 68, .01);
});

test('golf: ?m3d-lvgolf=old, and each older look it has no ground in, leaves the courses as they were; the plain address has them', () => {
  const src = fs.readFileSync(path.join(root, 'js/map3d.js'), 'utf8'), m = /const gf = \{[^\n]*?bad: ([^\n]*?), timer:/.exec(src); assert.ok(m, 'the switch is read'); const bad = (search, o = {}) => vm.runInNewContext(m[1], Object.assign({ location: { search }, qsv: k => { const q = new RegExp('[?&]m3d-' + k + '=([^&]*)').exec(search); return q ? q[1] : null; }, land: { VALLEY: true }, PARKS: true, LOOK: { v: 'vivid' }, M3D: { lvFix: true } }, o));
  assert.equal(bad(''), false); assert.equal(bad('?m3d-lvgolf=old'), true); assert.equal(bad('?m3d=1&m3d-lvfix5=old'), true); assert.equal(bad('?m3d-lvedge=old'), true); assert.equal(bad('', { PARKS: false }), true); assert.equal(bad('', { land: { VALLEY: false } }), true);
  assert.match(src, /M3D\.golfOn = !gf\.bad; M3D\.golfCut = null/); assert.match(src, /function gfStep\(c, dt\) \{ if \(gf\.bad\) return false;/); const parks = fs.readFileSync(path.join(root, 'js/map3d/parks.js'), 'utf8'); assert.match(parks, /p\.deep && M3D\.golfOn\) continue/); assert.match(parks, /p\.deep && M3D\.golfCut \?/);
});
