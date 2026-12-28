// The Las Vegas ground (tools/lvground3d.js, js/map3d/lvground.js): which service roads become drives, which streets are added to them, how wide, what of them is left out beside the freeways, and which ends joined, and that the map reads back exactly what the tool packed.
//   node --test tools/lvground-test.cjs
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { choose, streets, joins, reached, chain, even, clear, wide, pack, half, level, lotRings, KIND } = require('./lvground3d.js'), root = path.join(__dirname, '..');
const O = [-115.185, 36.080], KY = 111320, KX = KY * Math.cos(O[1] * Math.PI / 180), geo = p => p.map(([x, y]) => ({ lon: O[0] + x / KX, lat: O[1] + y / KY })), way = (tags, p) => ({ type: 'way', id: 1, tags, geometry: geo(p) }), all = () => true;
const near = (a, b, e = 0.2) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

function map(search = '') {
  const window = {}, c = vm.createContext({ window, console, performance, atob, location: { search } }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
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

const street = (kind, p, more) => way(Object.assign({ highway: kind }, more), p), one = (raw, lots = [], drawn = [], on = all) => streets(raw, lots, drawn, on);
test('a street is laid by the drives\' rules: not in a tunnel, on a bridge or off the ground, nor in a car park; no freeway, no service road', () => {
  const p = [[0, 0], [200, 0]]; assert.equal(one([street('secondary', p)]).ways.length, 1); for (const t of [{ tunnel: 'yes' }, { bridge: 'yes' }, { layer: '-2' }, { access: 'no' }]) assert.equal(one([street('secondary', p, t)]).ways.length, 0, JSON.stringify(t));
  for (const k of ['motorway', 'trunk_link', 'service', 'footway']) assert.equal(one([street(k, p)]).ways.length, 0, k); assert.equal(one([street('tertiary', p)], [], [], () => false).ways.length, 0);
  const w = one([street('tertiary', p)], [[[[80, -30], [120, -30], [120, 30], [80, 30]]]]).ways; assert.equal(w.length, 2); near(Math.max(...w.flatMap(q => q.p.map(e => e[0])).filter(x => x < 100)), 80, 5);
});

test('one of the Strip\'s own streets is not drawn twice: what crosses it stops at its sidewalk, what lies on it or beside it is left out, and past its end the real one goes on', () => {
  const own = [[[0, 0, 25], [300, 0, 25]]], w = one([street('primary', [[-20, 8], [320, 8]]), street('primary_link', [[100, 20], [130, 30], [160, 20]]), street('secondary', [[200, -200], [200, 200]])], [], own).ways.map(q => q.p);
  const cross = w.filter(p => p[0][0] === p[1][0]).map(p => p.map(q => Math.abs(q[1])).sort((a, b) => a - b)); assert.equal(cross.length, 2); for (const c of cross) { near(c[0], 22, 4.1); near(c[1], 200); }
  const rest = w.filter(p => p[0][0] !== p[1][0]); assert.equal(rest.length, 2); for (const p of rest) assert.ok(p.every(q => q[0] < 8 || q[0] > 292), JSON.stringify(p));
});

test('a street is as wide as its lanes, or its kind, says, within reason; the pieces of one street are made one', () => {
  near(wide({ highway: 'secondary', lanes: '4' }), 7); assert.ok(wide({ highway: 'primary', lanes: '9' }) < 9); assert.ok(wide({ highway: 'residential' }) < wide({ highway: 'primary' })); assert.ok(wide({ highway: 'primary', oneway: 'yes' }) < wide({ highway: 'primary' })); assert.ok(wide({ highway: 'primary_link', lanes: 'x' }) > 2);
  for (const highway of ['secondary', 'residential', 'primary_link']) for (const lanes of [3, ['3'], true, { valueOf: () => 3 }]) assert.equal(wide({ highway, lanes }), wide({ highway }), 'lanes that are no string');
  const c = chain([{ hw: 4, p: [[100, 0], [50, 0]] }, { hw: 4, p: [[0, 0], [50, 0]] }, { hw: 4, p: [[50, 0], [50, 90]] }, { hw: 6, p: [[100, 0], [150, 0]] }]); assert.equal(c.length, 3); assert.equal(c.reduce((s, w) => s + w.p.length, 0), 7); assert.ok(c.some(w => w.p.length === 3 && w.p.every(q => q[1] === 0)));
  const ringed = chain([{ hw: 4, p: [[0, 0], [9, 0], [9, 9]] }, { hw: 4, p: [[9, 9], [0, 9], [0, 0]] }]); assert.ok(ringed.length >= 1 && ringed.reduce((s, w) => s + w.p.length, 0) >= 5);
});

test('a street keeps one width past its turning lanes; a long stretch keeps its own, and so does a street of another kind', () => {
  const w = (hw, a, b, kind = 'secondary1') => ({ hw, kind, p: [[a, 0], [b, 0]] }), hw = l => even(l).map(q => q.hw); assert.deepEqual(hw([w(3.7, 0, 400), w(5.3, 400, 460), w(7, 460, 500), w(3.7, 500, 700)]), [3.7, 3.7, 3.7, 3.7]);
  assert.deepEqual(hw([w(3.7, 0, 400), w(7, 400, 900), w(5.3, 900, 950)]), [3.7, 7, 7]); assert.deepEqual(hw([w(3.7, 0, 400), w(2.6, 400, 460, 'secondary_link1')]), [3.7, 2.6]);
});

test('beside a freeway: a short stretch of street between two ramps is left out, and what met only that; the street stays where it is clear of them', () => {
  const s = (...p) => ({ hw: 4, aisle: false, p }), band = (...l) => (x, y, r) => l.some(([a, b]) => x > a - r && x < b + r), C = (l, road, drives = [], lots = [], drawn = []) => clear(l, drives, lots, drawn, road), xs = q => q.ways.map(w => [w.p[0][0], w.p[w.p.length - 1][0]].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
  const two = C([s([0, 0], [900, 0])], band([400, 420], [480, 500])), x = xs(two); assert.equal(two.gone, 1); assert.equal(x.length, 2); near(x[0][0], 0); near(x[0][1], 400, 10); near(x[1][0], 500, 10); near(x[1][1], 900);
  assert.deepEqual(C([s([0, 0], [900, 0])], band([400, 420])).ways, [s([0, 0], [900, 0])], 'one ramp over a long street: the gap is the map\'s to leave'); assert.equal(C([s([0, 0], [900, 0])], band([300, 320], [520, 540])).gone, 0, 'a long stretch between two ramps');
  // (a side street of 90 m that ran from the scrap to a third ramp: nothing meets it once the scrap has gone)
  const road = (x, y, r) => band([400, 420], [480, 500])(x, y, r) || y > 90 - r; assert.equal(C([s([0, 0], [900, 0]), s([450, 0], [450, 100])], road).ways.length, 2);
  // (past the last crossing, up to the ramp: a stub goes, but not where the street goes on beyond the ramp; a dead end that no ramp has cut stays)
  const cross = s([350, -300], [350, 300]), stub = C([s([0, 0], [410, 0]), cross], band([390, 500])); near(xs(stub)[0][1], 350); assert.equal(stub.ways.length, 2); assert.equal(C([s([0, 0], [900, 0]), cross], band([390, 410])).gone, 0); assert.equal(C([s([0, 0], [390, 0]), cross], () => false).gone, 0);
  // (a drive that comes out on it, or one of the map's own streets at its end, holds a stretch up to there)
  const held = C([s([0, 0], [300, 0])], band([-50, 100], [260, 400]), [{ hw: 3, aisle: false, p: [[150, 0], [150, 80]] }]); assert.equal(held.gone, 1); near(held.metres, 50, 10); assert.equal(held.ways.length, 1); near(xs(held)[0][0], 150); near(xs(held)[0][1], 300);   // (the 50 m before the drive go, the 110 past it stay, on under the ramp as every street does)
  assert.deepEqual(C([s([0, 0], [300, 0])], band([-50, 100], [200, 400]), [{ hw: 3, aisle: false, p: [[150, 0], [150, 80]] }]).ways.length, 0); assert.equal(C([s([0, 0], [300, 0])], band([-50, 100]), [], [], [[[320, -200, 15], [320, 200, 15]]]).gone, 0);
});

test('beside T-Mobile Arena the ramps leave no scrap of Frank Sinatra Drive, and the drive runs on where it is clear of them', () => {
  const w = map(), at = (a, b) => { const p = w.Geom.proj([a, b]); return [p[0], p[1]]; }, st = w.M3D.lvGround.read(w.M3D.lvGroundData).ways.filter(q => q.st), on = (a, b, c, d) => { const p = at(a, d), q = at(c, b); return st.filter(s => s.p.some((v, i) => { if (!i) return false; const u = s.p[i - 1]; for (let k = 0; k <= 20; k++) { const x = u[0] + (v[0] - u[0]) * k / 20, z = u[1] + (v[1] - u[1]) * k / 20; if (x > p[0] && x < q[0] && z > p[1] && z < q[1]) return true; } return false; })).length; };
  assert.equal(on(-115.1800, 36.1012, -115.1789, 36.1015), 0, 'between the ramp and Tropicana Avenue'); assert.equal(on(-115.1804, 36.0978, -115.1790, 36.0982), 1, 'south of it one way of the two is clear of the ramp'); assert.equal(on(-115.1802, 36.1045, -115.1790, 36.1047), 2, 'north of the ramp both are');
});

test('a drive that ends a few metres short of a street is joined to it; one that touches it, runs by it, ends at a car park or has nothing near ahead is not', () => {
  const st = { hw: 5, aisle: false, p: [[0, 0], [300, 0]] }, end = (...p) => ({ hw: 3, aisle: false, p }), J = (w, lots = []) => joins([w, st], lots, 1);
  const j = J(end([50, 80], [50, 10])); assert.equal(j.length, 1); assert.deepEqual(j[0], { hw: 3, aisle: false, p: [[50, 10], [50, 0]] });
  assert.equal(J(end([50, 80], [50, 0])).length, 0, 'touches'); assert.equal(J(end([50, 80], [50, 4])).length, 0, 'on its asphalt'); assert.equal(J(end([50, 80], [50, 20])).length, 0, 'a dead end'); assert.equal(J(end([120, 80], [120, 10], [90, 10])).length, 0, 'runs by it');
  assert.equal(J(end([50, 80], [50, 10]), [[[[40, 5], [60, 5], [60, 14], [40, 14]]]]).length, 0, 'at a car park');
});

test('one street cut by a short bridge is joined over it, two drives that face each other are not; a street nothing meets is left out', () => {
  const a = { hw: 4, aisle: false, p: [[0, 0], [100, 0]] }, b = { hw: 5, aisle: false, p: [[120, 0], [220, 0]] }; const j = joins([a, b], [], 2); assert.equal(j.length, 1); assert.equal(j[0].hw, 4); assert.deepEqual(j[0].p.map(q => q[0]).sort((x, y) => x - y), [100, 120]); assert.equal(joins([a, b], [], 0).length, 0);
  assert.equal(joins([a, { hw: 5, aisle: false, p: [[140, 0], [240, 0]] }], [], 2).length, 0); assert.equal(reached([a], [], [], [], all).length, 0); assert.equal(reached([a], [{ hw: 3, aisle: false, p: [[50, 80], [50, 0]] }], [], [], all).length, 1); assert.equal(reached([a], [], [], [], x => x < 100).length, 1);
});

test('an answer with more than 20000 streets stops the tool', () => {
  const none = { type: 'way', tags: { highway: 'residential' } }; assert.equal(one(Array(20000).fill(none)).n.all, 20000); assert.throws(() => one(Array(20001).fill(none)), /vegas-streets\.json: more than 20000 street ways/); assert.equal(one(Array(20001).fill({ type: 'way', tags: { highway: 'footway' } })).n.all, 0, 'what is no street is not counted');
});

test('a broken answer adds no street', () => {
  assert.equal(one([street('primary', [[0, 0], [NaN, 5]]), { type: 'way', tags: { highway: 'primary' } }, null, 5, { type: 'way', tags: 7, geometry: 'x' }, { type: 'node', tags: { highway: 'primary' }, geometry: geo([[0, 0], [9, 9]]) }]).ways.length, 0);
});

test('the streets are a list of their own, and ?m3d-lvstreets=old leaves the drives as they are without it', () => {
  const a = map().M3D, b = map('?map=3d&m3d-lvstreets=old').M3D, A = a.lvGround.read(a.lvGroundData), B = b.lvGround.read(b.lvGroundData), n = a.lvGroundData.streets.ways, plain = v => JSON.stringify(v); assert.ok(n > 400); assert.equal(B.ways.length, a.lvGroundData.ways); assert.equal(A.ways.length, B.ways.length + n); assert.equal(plain(A.ways.slice(0, B.ways.length)), plain(B.ways)); assert.equal(plain(A.areas), plain(B.areas)); assert.ok(A.ways.slice(B.ways.length).every(w => w.st) && !B.ways.some(w => w.st));
  const none = Object.assign({}, a.lvGroundData); delete none.streets; assert.equal(a.lvGround.read(none).ways.length, B.ways.length);
  // and what is planned of them. Metres east and south of a place's corner; the squares a drive is looked for in are 24 m wide, one corner of them at 480, 480. A short drive leaves another at 461, 461 and ends at 475, 475, 1.4 m from a long one that runs slantwise past that corner and is
  // filed only in the squares on either side: before the streets it was looked for 4 m round the end, was not found, and the short drive was left out as a stub; with them it is looked for further off. The street, 300 m east, touches none of the three
  const plan = (search, streets) => { const { Geom, M3D } = map(search), U = Geom.UNIT_M, [X, Z] = Geom.proj(O), z0 = Z - 8, way = (...p) => ({ hw: 3, aisle: false, p: p.map(([x, y]) => { const g = Geom.unproj(X + x / U, z0 + y / U); return [(g[0] - O[0]) * KX, (g[1] - O[1]) * KY]; }) }), e = 169.35, b64 = l => pack({ ways: l, areas: [] }).toString('base64');
    const data = { origin: O, ways: 3, areas: 0, data: b64([way([476 - e, 476 + e], [476 + e, 476 - e]), way([200, 461], [461.5, 461]), way([461, 461], [475, 475])]) }; if (streets) data.streets = { ways: 1, areas: 0, data: b64([way([800, 100], [800, 900])]) }; let lines = null;
    const net = M3D.lvGround.make(data, { tops: [[3, [[[[X, z0], [X + 8, z0], [X + 8, Z], [X, Z]]]]]], hAt: () => .07, built: () => [], solid: () => false, tris: () => [], ways: [], road: () => false, wet: () => false, lots: [], bake: function* (w, l, L) { lines = L.flatMap(q => [...q]); return { at: () => null, road: function* () { return () => 9; } }; } }), g = net.plan(); while (!g.next().done); return { stubs: net.stubs, lines: plain(lines), n: lines.length / 6 }; };
  const old = plan('?m3d-lvstreets=old', true), now = plan('', true); assert.deepEqual(old, plan('?m3d-lvstreets=old', false)); assert.equal(old.stubs, 1, 'left out as it was'); assert.equal(old.n, 2); assert.equal(now.stubs, 0); assert.equal(now.n, 4);
});

test('a list of streets that cannot be read is left out, and said so once; the drives and the gardens stay', t => {
  const warn = t.mock.method(console, 'warn', () => {}), old = map('?m3d-lvstreets=old').M3D, want = JSON.stringify(old.lvGround.read(old.lvGroundData)); assert.equal(warn.mock.callCount(), 0);
  for (const [why, bad] of [['cut short', s => ({ data: s.data.slice(0, s.data.length >> 3 << 2) })], ['no base64', () => ({ data: '***' })], ['a street too few', s => ({ ways: s.ways + 1 })], ['nothing', () => ({ data: undefined })]]) {
    const { lvGround: V, lvGroundData: D } = map().M3D, data = Object.assign({}, D, { streets: Object.assign({}, D.streets, bad(D.streets)) }); warn.mock.resetCalls(); for (let k = 0; k < 2; k++) assert.equal(JSON.stringify(V.read(data)), want, why);
    assert.equal(warn.mock.callCount(), 1, why); assert.match(warn.mock.calls[0].arguments[0], /^3D map, the side streets left out: ./); assert.throws(() => V.read(Object.assign({}, D, { data: D.data.slice(0, 1000) })), /cut short/, 'the drives themselves');
  }
});

test('the map reads back what the tool packed, and refuses a list cut short', () => {
  const w = map(), got = { ways: [{ hw: 3.3, aisle: false, p: [[10, 20], [110.5, 20], [110.5, 95.3]] }, { hw: 2.9, aisle: true, p: [[2000, 7000], [2100, 6900]] }], areas: [{ kind: 1, p: [[5, 5], [25, 5], [25, 30]] }] }, bytes = pack(got), data = { origin: O, ways: 2, areas: 1, data: bytes.toString('base64') }, r = w.M3D.lvGround.read(data);
  assert.equal(r.ways.length, 2); near(r.ways[0].hw, 3.3, .01); assert.equal(r.ways[1].aisle, true); assert.equal(r.areas[0].kind, 1); const p = w.Geom.proj([O[0] + 110.5 / KX, O[1] + 95.3 / KY]); near(r.ways[0].p[2][0], p[0], 1e-4); near(r.ways[0].p[2][1], p[1], 1e-4);
  assert.throws(() => w.M3D.lvGround.read(Object.assign({}, data, { data: bytes.subarray(0, bytes.length - 3).toString('base64') })), /cut short/); assert.throws(() => w.M3D.lvGround.read(Object.assign({}, data, { ways: 3 })), /cut short/);
});

test('the file in the repository is whole: drives, streets, gardens, no middle of a drive in a car park', () => {
  const w = map(), r = w.M3D.lvGround.read(w.M3D.lvGroundData); assert.ok(r.ways.length > 1000); assert.ok(r.areas.filter(a => a.kind < 2).length > 50); for (const q of r.ways) assert.ok(q.p.length > 1 && q.hw > 1 && q.hw < (q.st ? 9 : 8));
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
