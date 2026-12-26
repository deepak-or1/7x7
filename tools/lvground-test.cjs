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
