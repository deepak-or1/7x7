'use strict';
const path = require('node:path');
const { inputs, loadMap, loadRoads } = require('./source.cjs');

const { source, output } = inputs('check.cjs');
const { window, load } = loadMap();
for (const file of ['avenues.js', 'garden.js', 'rowdata.js']) load(path.join(output, file));
load('js/map3d/fabric.js');
const { Geom: G, M3D: { garden, avenues, fabric } } = window;
const HOODS = window.HP.filter(h => garden.names.includes(h.name)).map(h => ({
  ...h, region: 'sf', polys: h.polys.map(p => p.map(r => r.map(G.proj)))
}));
const generator = fabric.make({
  HOODS, BB: HOODS.map(h => G.bboxOf(h.polys.flat())), HT: HOODS.map(() => 0),
  proj: G.proj, look: 'a', inTop: (i, x, z) => G.inPolys(HOODS[i].polys, x, z)
});
// Check all main building boxes on flat ground before runtime exclusions.
for (let i = 0; i < HOODS.length; i++) {
  const plan = generator.plan(i, 'abcde');
  plan.avenues = avenues.names.includes(HOODS[i].name);
  plan.fronts = garden.lots[HOODS[i].name];
}

const roads = loadRoads(source, G.proj);
const index = new Map();
const key = (x, z) => x * 65536 + z;
for (const { line, name } of roads) {
  for (let j = 1; j < line.length; j++) {
    const a = line[j - 1], b = line[j];
    for (let x = Math.floor(Math.min(a[0], b[0]) - .5); x <= Math.max(a[0], b[0]) + .5; x++) {
      for (let z = Math.floor(Math.min(a[1], b[1]) - .5); z <= Math.max(a[1], b[1]) + .5; z++) {
        const cell = key(x, z);
        if (!index.has(cell)) index.set(cell, []);
        index.get(cell).push({ a, b, name });
      }
    }
  }
}

// Clip the centerline segment to the building's oriented footprint on both axes.
function crosses({ a, b }, x, z, axes) {
  let lo = 0, hi = 1;
  for (const [u, v, r] of axes) {
    const origin = (a[0] - x) * u + (a[1] - z) * v, slope = (b[0] - a[0]) * u + (b[1] - a[1]) * v;
    if (Math.abs(slope) < 1e-9) {
      if (Math.abs(origin) > r) return false;
      continue;
    }
    const start = (-r - origin) / slope, end = (r - origin) / slope;
    lo = Math.max(lo, Math.min(start, end));
    hi = Math.min(hi, Math.max(start, end));
    if (lo >= hi) return false;
  }
  return true;
}

const totals = {};
let buildings = 0, crossings = 0;
const right = garden.left + garden.width / garden.scale, bottom = garden.top + garden.height / garden.scale;
for (let i = Math.floor(garden.left / fabric.CS); i <= right / fabric.CS; i++) {
  for (let j = Math.floor(garden.top / fabric.CS); j <= bottom / fabric.CS; j++) {
    const { b, nb } = generator.chunk(i, j);
    for (let p = 0; p < nb; p++) {
      const [x, , z, angle, w, , d, , id] = b.subarray(fabric.NB * p, fabric.NB * p + 9);
      const c = Math.cos(angle), s = Math.sin(angle), axes = [[c, -s, w / 2], [s, c, d / 2]];
      const street = index.get(key(Math.floor(x), Math.floor(z))) || [];
      const name = HOODS[id].name, result = totals[name] ||= { count: 0, crossings: 0 };
      result.count++;
      buildings++;
      const hit = street.find(segment => crosses(segment, x, z, axes));
      if (!hit) continue;
      result.crossings++;
      crossings++;
      if (result.crossings <= 2) console.error(name, x, z, hit.name);
    }
  }
}
// The houses' rows (rowdata.js), unpacked by the map's own reader. There must be a city's worth of them, each of its kind's size, and they
// must stand clear of every centerline and of the other rows: no two more than 2 m into each other.
// REAL: metres a building of each kind may be wide (a house of a row, for homes), deep and high: a little past what tools/rows3d.js packs.
const METRES = 142.75, DEEP = 2 / METRES, LEAST = 50000, rows = [], unsized = [], across = [], overlaps = [];
const REAL = [[3.4, 16, 3.4, 36, 1.9, 18], [2, 48, 3, 65, 1.9, 41], [2, 16, 2, 36, 1.9, 16], [3, 100, 3, 66, 1.9, 41], [3, 100, 3, 66, 1.9, 41], [3, 100, 3, 66, 1.9, 41]];
const homes = { wide: [], deep: [], high: [] };
for (const [chunk, packed] of Object.entries(window.M3D.rowData.at || {})) {
  let runs = [];
  try { runs = fabric.rowRuns(Math.floor(chunk / 65536), chunk % 65536); } catch (error) { unsized.push({ chunk, error: String(error) }); }
  if (packed[0] && !runs.length) unsized.push({ chunk, error: 'no rows read' });
  for (const r of runs) {
    const { x, z, turn, w, dp, h, n, kind, age } = r, size = REAL[kind];
    const house = w * METRES / n, deep = dp * METRES;
    if (![x, z, turn].every(Number.isFinite) || !size || !(n >= 1 && n <= 8 && (n === 1 || !kind)) || !(age >= 0 && age <= 6)
      || !(house >= size[0] && house <= size[1] && deep >= size[2] && deep <= size[3] && h >= size[4] && h <= size[5])) {
      unsized.push({ x, z, kind, age, w: house, d: deep, h });
      continue;
    }
    if (!kind) for (let i = 0; i < n; i++) { homes.wide.push(house); homes.deep.push(deep); homes.high.push(h); }
    const c = Math.cos(turn), s = Math.sin(turn);
    // x, z is the middle of the front; the box lies behind it.
    rows.push({ x: x - c * dp / 2, z: z + s * dp / 2, axes: [[c, -s, dp / 2], [s, c, w / 2]] });
  }
}
const near = new Map();
rows.forEach((r, i) => {
  const reach = Math.hypot(r.axes[0][2], r.axes[1][2]);
  for (let x = Math.floor((r.x - reach) * 2); x <= (r.x + reach) * 2; x++) for (let z = Math.floor((r.z - reach) * 2); z <= (r.z + reach) * 2; z++) {
    const cell = key(x, z);
    if (!near.has(cell)) near.set(cell, []);
    near.get(cell).push(i);
  }
});
// How far two boxes stand into each other: the least any of their four sides' directions shows.
function into(a, b) {
  let least = Infinity;
  for (const [u, v] of [...a.axes, ...b.axes]) {
    const half = r => r.axes.reduce((sum, [p, q, size]) => sum + Math.abs(p * u + q * v) * size, 0);
    least = Math.min(least, half(a) + half(b) - Math.abs((b.x - a.x) * u + (b.z - a.z) * v));
  }
  return least;
}
const pairs = new Set();
for (const list of near.values()) for (const i of list) for (const j of list) {
  if (j <= i || pairs.has(i * rows.length + j)) continue;
  const depth = into(rows[i], rows[j]);
  if (depth <= DEEP) continue;
  pairs.add(i * rows.length + j);
  overlaps.push({ x: rows[i].x, z: rows[i].z, metres: depth * METRES });
}
for (const r of rows) {
  const hit = (index.get(key(Math.floor(r.x), Math.floor(r.z))) || []).find(segment => crosses(segment, r.x, r.z, r.axes));
  if (hit) across.push({ x: r.x, z: r.z, street: hit.name });
}
// Taken together: as many as the file has letters for, a city's worth, and the middle house as wide, deep and high as San Francisco's are.
const middle = list => list.sort((a, b) => a - b)[list.length >> 1], typical = Object.fromEntries(Object.entries(homes).map(([k, list]) => [k, middle(list)]));
const odd = [], packedRows = (window.M3D.rowData.what || '').length, within = { wide: [6, 10], deep: [12, 28], high: [5, 14] };
if (rows.length + unsized.length !== packedRows) odd.push({ read: rows.length + unsized.length, packed: packedRows });
for (const [k, v] of Object.entries(window.M3D.rowData)) if (typeof v === 'string' && /[^A-Za-z0-9_-]/.test(v)) odd.push({ part: k, error: 'a letter that is no number' });
if (rows.length < LEAST) odd.push({ rows: rows.length, least: LEAST });
for (const k in within) if (!(typical[k] >= within[k][0] && typical[k] <= within[k][1])) odd.push({ house: k, middle: typical[k], within: within[k] });
for (const [what, list] of Object.entries({ 'rows as a whole': odd, 'row with no size': unsized, 'row across a street': across, 'rows into each other': overlaps })) for (const item of list.slice(0, 5)) console.error(what, item);

const expected = window.GEO.hoods.filter(h => h.region === 'sf' && !garden.open.includes(h.name)).map(h => h.name);
const missing = expected.filter(name => !totals[name]);
console.log(JSON.stringify({ buildings, crossings, neighborhoods: Object.keys(totals).length, missing,
  rows: { count: rows.length, across: across.length, overlaps: overlaps.length, unsized: unsized.length, odd: odd.length, house: typical }, totals }, null, 2));
if (!buildings || missing.length || crossings || !rows.length || across.length || overlaps.length || unsized.length || odd.length) process.exitCode = 1;
