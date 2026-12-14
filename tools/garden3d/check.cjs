'use strict';
const path = require('node:path');
const { inputs, loadMap, loadRoads } = require('./source.cjs');

const { source, output } = inputs('check.cjs');
const { window, load } = loadMap();
for (const file of ['avenues.js', 'garden.js']) load(path.join(output, file));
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
const expected = window.GEO.hoods.filter(h => h.region === 'sf' && !garden.open.includes(h.name)).map(h => h.name);
const missing = expected.filter(name => !totals[name]);
console.log(JSON.stringify({ buildings, crossings, neighborhoods: Object.keys(totals).length, missing, totals }, null, 2));
if (!buildings || missing.length || crossings) process.exitCode = 1;
