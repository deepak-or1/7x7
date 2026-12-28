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
  const w = map(), cs = w.M3D.lvGolf.read(w.M3D.lvGroundData), parks = fs.readFileSync(path.join(root, 'js/map3d/parkdata.js'), 'utf8'); assert.equal(cs.length, 5); for (const c of cs) { assert.ok(c.out.slice(1).every(h => h.every(q => inR(c.out[0], q[0], q[1]))), c.name + ': one outline, and holes in it'); assert.ok(parks.includes(JSON.stringify(c.name)), c.name); const n = k => c.areas.filter(a => a.kind === k).length;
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
  assert.match(src, /M3D\.golfOn = !gf\.bad; M3D\.golfCut = null/); assert.match(src, /function gfStep\(c, dt\) \{ if \(gf\.bad\) return false;/); const parks = fs.readFileSync(path.join(root, 'js/map3d/parks.js'), 'utf8'); assert.match(parks, /to = k === 3 && p\.deep && M3D\.golfOn \? old : T;/); assert.match(parks, /p\.deep && M3D\.golfCut \?/);
});

// js/map3d.js's own lines of the courses (gf, lvFile, gfFail to gfStep) run here on a page, a graphics card, parks and a maker of courses of our own: what is asked for, made, given back and drawn again, and when
const map3d = fs.readFileSync(path.join(root, 'js/map3d.js'), 'utf8'), REAL = /let rbWait = (.*?);/.exec(map3d)[1];
function page(o = {}) {
  const tags = [], el = src => { const on = { load: [], error: [] }; return { src, addEventListener: (k, f) => on[k].push(f), remove() { tags.splice(tags.indexOf(this), 1); }, come(k = 'load') { on[k].forEach(f => f()); } }; };
  const document = { querySelector: q => tags.find(t => q === `script[src="${t.src}"]`) || null, createElement: k => (k === 'canvas' ? { getContext: () => ({ drawImage() {} }) } : el('')), head: { appendChild: t => tags.push(t) } }, timers = [], warned = [], n = { repaint: 0, plans: 0, disposed: 0 };
  const course = { name: 'A', box: [3000, 0, 3010, 10], out: ['its outline'] }, G = { courses: null, ready: false, step: '', *plan() { n.plans++; G.courses = [course]; yield; if (o.fails) throw new Error('no course'); G.ready = true; }, view: () => G.turned, free() { G.courses = null; G.ready = false; }, dispose() { n.disposed++; }, has: () => false };
  const M3D = Object.assign({ lvFix: true }, o.files === false ? {} : { lvGolf: { make: (T, env) => { assert.equal(env.solid(3001, 1, 1), !!o.built); return G; } }, lvGroundData: { golf: {} } }), cut = () => !!M3D.golfCut && !!M3D.golfCut('A'), at = [map3d.indexOf('    const gf = {'), map3d.indexOf('    // what only Las Vegas needs, given back')]; assert.ok(at[0] > 0 && at[1] > at[0]);
  // what the lines find round them: S, all of it open to a test
  const S = { M3D, document, dead: false, needs: false, shadowDirty: false, lmShade: false, moving: false, quiz: false, ready: true, tiles: [], dark: false, scatter: null, pkLens: false, pkMood: false, rbWait: false, rb: { gen: o.built ? { solid: () => true } : null }, area: { id: 'vegas' }, qsv: () => null, location: { search: '' }, land: { VALLEY: true, VEGAS_X: 2900, LOW_V: 0 }, PARKS: true, LOOK: { v: 'vivid' }, console: { warn: q => warned.push(q) },
    setTimeout: f => (timers.push(f), 1), clearTimeout() {}, kick() {}, worked() {}, now: () => performance.now(), lvDue: () => false, RM: { matches: false }, cur: { cx: 0, cz: 0 }, lightDir: {}, Q: { fab: 1, fabShadow: true }, HOODS: [], camera: {}, scene: {}, landG: { add() {} }, fabU: {}, coarse: true, THREE: { CanvasTexture: class { dispose() {} }, Vector2: class {} }, renderer: { copyTextureToTexture() {}, getContext: () => ({ isContextLost: () => false }) },
    pk: { ready: true, job: null, cj: 'a chunk in the making', key: 'k', chunks: new Map([[500 * 65536, 1], [10 * 65536, 2]]), tex: [{}, {}], repaint() { n.repaint++; n.painted = cut(); }, P: { boxes: () => [null, { box: [3000, 0, 3100, 100], w: 100, h: 100 }], paint: () => () => true } } };
  const T = new Function('S', `with (S) { ${map3d.slice(...at)} return { gf, lvFile, fail: gfFail, free: gfFree, step: gfStep }; }`)(S), frame = (dt = 50) => { S.shadowDirty = S.lmShade = false; T.step({}, dt); return S.shadowDirty ? 'now' : S.lmShade ? 'at rest' : ''; };   // (frame: one of the map's; when it asks for the shadows)
  return Object.assign(T, { S, M3D, G, tags, warned, n, cut, frame, run(k = 40) { for (; k > 0; k--) { frame(); for (const f of timers.splice(0)) f(); } } });
}

test('golf: a file two ask for is asked for once; one that comes and holds nothing, or does not come, is told to both and asked for anew by the next', () => {
  for (const [how, k] of [['load', 'ok'], ['error', 'no']]) { const p = page({ files: false }), said = [], ask = w => p.lvFile('lvGround', 'g.js', () => said.push(w + ' ok'), () => said.push(w + ' no')); ask('a'); ask('b'); assert.equal(p.tags.length, 1); p.tags[0].come(how); assert.deepEqual(said, ['a ' + k, 'b ' + k]); assert.equal(p.tags.length, 0);
    ask('c'); assert.equal(p.tags.length, 1, 'asked for anew'); assert.equal(said.length, 2); p.M3D.lvGround = {}; p.tags[0].come(); assert.deepEqual(said.slice(2), ['c ok']); assert.equal(p.tags.length, 1, 'what holds something stays'); ask('d'); assert.equal(said[3], 'd ok'); assert.equal(p.tags.length, 1); }
  const p = page({ files: false }); p.frame(); assert.deepEqual(p.tags.map(t => t.src), ['js/map3d/lvgrounddata.js', 'js/map3d/lvground.js']); for (const t of [...p.tags]) t.come(); assert.equal(p.gf.bad, true); assert.equal(p.M3D.golfOn, false, 'the plain greens and their trees');
});

test('golf: without the real buildings, by ?m3d-real=off or a failure, the courses are made all the same; while those are still to come they wait', () => {
  const wait = search => vm.runInNewContext(REAL, { RB: {}, location: { search } }); assert.equal(wait('?map=3d'), true); assert.equal(wait('?map=3d&m3d-real=off'), false);
  for (const built of [false, true]) { const p = page({ built }); p.S.rbWait = true; p.run(); assert.equal(p.n.plans, 0); p.S.rbWait = false; p.run(); assert.equal(p.n.plans, 1); assert.ok(p.G.ready && p.gf.k === 1 && p.gf.cut === 2 && p.M3D.golfOn); assert.equal(p.warned.length, 0); }
});

test('golf: a failure leaves whole greens and their own trees, before the green was cut and after', () => {
  const a = page({ fails: true }); a.run(); assert.equal(a.gf.bad, true); assert.equal(a.M3D.golfOn, false); assert.equal(a.n.repaint, 0, 'nothing to paint again');
  const p = page(); p.run(); assert.equal(p.gf.cut, 2); assert.ok(p.cut()); p.fail('late'); assert.equal(p.M3D.golfOn, false); assert.equal(p.gf.cut, 0); assert.equal(p.M3D.golfCut, null); assert.equal(p.n.repaint, 1); assert.equal(p.n.painted, false, 'painted whole');
  assert.equal(p.n.disposed, 1); assert.equal(p.S.pk.cj, null, 'the trees in the making too'); assert.equal(p.S.pk.key, ''); assert.deepEqual([...p.S.pk.chunks.values()], [2], 'the Bay\'s trees stay'); p.fail('again'); assert.equal(p.n.repaint, 1); assert.equal(p.warned.length, 1);
});

test('golf: given back, a green that was cut stays cut whoever paints the parks again meanwhile; one half cut, or lost with the graphics card\'s memory, is cut anew', () => {
  const p = page(); p.run(); p.S.area.id = 'bay'; p.run(5); p.free(); assert.equal(p.gf.cut, 2); p.S.pk.repaint(); assert.equal(p.n.painted, true); p.S.area.id = 'vegas'; p.run(); assert.equal(p.n.plans, 2); assert.ok(p.G.ready); assert.equal(p.gf.cut, 2); p.free(true); assert.equal(p.gf.cut, 0); assert.equal(p.M3D.golfCut, null);
  p.run(); assert.equal(p.gf.cut, 2); assert.ok(p.cut()); p.gf.cut = 1; p.free(); assert.equal(p.gf.cut, 0); assert.equal(p.M3D.golfCut, null);
});

test('golf: the shadows are drawn again once the courses\' trees have all come up or gone, and while the map moves only at the next rest', () => {
  for (const moving of [false, true]) { const p = page(), said = moving ? 'at rest' : 'now'; p.run(1); p.S.pkLens = true; p.run(10); p.S.pkLens = false; p.S.moving = moving; assert.equal(p.gf.k, 0); const up = Array.from({ length: 9 }, () => p.frame()); assert.deepEqual(up, ['', '', '', '', '', '', '', said, '']); assert.equal(p.gf.k, 1, 'and there it stays'); p.G.turned = true; assert.equal(p.frame(), said, 'other trees near the camera'); p.G.turned = false;
    p.S.pkLens = true; assert.deepEqual(Array.from({ length: 5 }, () => p.frame(62.5)), ['', '', '', said, '']); assert.equal(p.gf.plain, true, 'under a lens the plain green\'s own trees'); p.S.pkLens = false; p.frame(); assert.equal(p.gf.plain, false); }
});

test('golf: where the courses are drawn whole the plain green\'s few trees are kept apart for a lens, the same ones, and the parks round it keep theirs', () => {
  const w = map(), c = vm.createContext({ window: w, Geom: w.Geom, console, performance, atob, location: { search: '' } }); w.M3D.lvFix = {}; for (const f of ['js/map3d/parkdata.js', 'js/map3d/parks.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
  const P = w.M3D.parks.make(w.M3D.parkData, { HOODS: [], hoodAt: () => -1, landAt: () => true, landY: () => 0 }); while (!P.prep(50)); const rows = t => { const l = []; for (let i = 0; i < t.length; i += 8) l.push([...t.subarray(i, i + 8)].join()); return l; }; let few = 0;
  for (const q of P.parks.filter(q => q.deep)) for (let i = Math.floor(q.x0 / 6); i <= Math.floor(q.x1 / 6); i++) for (let j = Math.floor(q.z0 / 6); j <= Math.floor(q.z1 / 6); j++) { const made = on => { w.M3D.golfOn = on; const g = P.chunk(i, j); for (let r; ;) if ((r = g.next()).done) return r.value; }, a = made(false), b = made(true); assert.equal(a.old, null); const old = b.old ? rows(b.old.t) : []; if (b.old) assert.equal(b.old.n, old.length); few += old.length;
    assert.ok(old.every(t => t.endsWith(',3'))); assert.equal(b.n + old.length, a.n); assert.deepEqual([...rows(b.t), ...old].sort(), rows(a.t).sort()); }
  assert.ok(few > 100, few + ' trees');
});

test('golf: only the courses in the picture are drawn, each a little before it comes in', () => {
  // (three.js's own view test is not here: a picture that shows a rectangle of the ground stands in for it)
  const V = class { set(x, y, z) { Object.assign(this, { x, y, z }); } }, T = { Matrix4: class { multiplyMatrices(p) { this.shows = p; return this; } }, Box3: class { constructor() { this.min = new V(); this.max = new V(); } }, Frustum: class { setFromProjectionMatrix(m) { this.r = m.shows; return this; } intersectsBox(b) { const r = this.r; return b.max.x > r[0] && b.min.x < r[2] && b.max.z > r[1] && b.min.z < r[3]; } } };
  const cs = [[0, 0, 10, 10], [20, 0, 30, 10], [40, 0, 50, 10]].map((box, i) => ({ name: 'ABC'[i], box })), seen = (...r) => map().M3D.lvGolf.seen(T, { projectionMatrix: r }, cs).map(c => c.name).join(''); assert.equal(seen(12, 2, 18, 8), ''); assert.equal(seen(12, 2, 19.5, 8), 'B'); assert.equal(seen(5, 2, 25, 8), 'AB'); assert.equal(seen(10.5, 2, 45, 8), 'ABC'); assert.equal(seen(0, 12, 50, 20), '');
});
