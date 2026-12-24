#!/usr/bin/env node
// Makes js/map3d/scan.js: how high the roofs of downtown San Francisco's real buildings are and what stands on them, measured by the federal laser scan, for
// js/map3d/real.js. Run it by hand after tools/scan (which measures; its README says how) or after js/map3d/buildings.js changes:
//
//   node tools/scan3d.js --data <dir>
//
// --data: the folder tools/scan/shapes.py wrote shapes.json to. Which heights are to be trusted is decided there, by what the scan saw; here only what it cannot
// know is held back (KEEP). The file carries a sum of the outlines it was made for (sumOf), and real.js leaves it unused for any other. No packages, no network.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const root = path.join(__dirname, '..'), dir = process.argv[2] === '--data' && process.argv[3]; if (!dir) { console.error('usage: node tools/scan3d.js --data <dir>'); process.exit(2); }

// Buildings the plane passed over (April 20, 2023) before they had their full height, by their number in js/map3d/buildings.js, area sf-core: they keep the height that file gives
const KEEP = {
  2725: 'Verde, 1070 Bridgeview Way: 23 floors and 73 m, finished in 2024; the scan has it at 54 m',
  2737: '531 Bryant Street: 5 floors, on the roll from 2024; the scan has it at 12 m',
};
// Outlines inside a larger one that the scan puts lower than they are drawn: just under that one's roof (metres)
const UNDER = { 1: 24.1, 42: 31.3, 2674: 19.9, 6903: 8.3 };
// Outlines the rule leaves out, taken all the same (most: many levels, none of them most of the roof): each looked at beside its scan, the roof drawn from it far closer than the height it had, and no other
// building in the way. First those of 40 m or more, then low parts of named buildings (tools/heroes3d.src.js) that are drawn from here
const TAKE = [73, 102, 195, 340, 569, 1833, 1877, 1882, 1911, 1979, 1984, 2069, 2097, 2173, 2182, 2227, 2622, 2654, 2707, 2816, 2819, 2864, 2910, 2997, 3061, 3316, 3322, 3577, 3589, 3739, 3740, 3743, 4391, 5559, 5591, 5670, 5684, 5693, 5694, 5742,
  5780, 5981, 6045, 6101, 6192, 6198, 6324, 6338, 6345, 6352, 6486, 6530, 6602, 6689, 6690, 6691, 6695, 6820, 6865, 6926, 6985, 8913, 8914,
  2, 14, 23, 60, 74, 2729, 2730, 2808, 2948, 5585, 5740, 5872, 5874, 5988, 6197, 6389, 6442, 6712, 6825, 6827, 6912, 6930, 6931, 6996, 10505];   // (230 and 240 Folsom Street and 555 Bryant Street were still at the ground: the scan gives them no height)

const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/buildings.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'buildings.js' });   // (the repository's own file)
const area = win.M3D.buildingData.areas.find(a => a.name === 'sf-core'); if (!area) throw new Error('js/map3d/buildings.js has no area sf-core');
const sumOf = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0; };   // (FNV-1a, as real.js's)
const L = (() => { const s = Buffer.from(area.data, 'base64'); let i = 0, px = 0, py = 0; const out = []; const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const h = uv(), base = uv(), roof = uv(), n = uv(), x0 = px + sv(), y0 = py + sv(); px = x0; py = y0; for (let k = 1; k < n; k++) { sv(); sv(); } out.push({ h, base, roof, x: x0, y: y0 }); } return out; })();
const S = JSON.parse(fs.readFileSync(path.join(dir, 'shapes.json'), 'utf8')), num = v => { if (typeof v !== 'number' || !isFinite(v)) throw new Error('shapes.json: not a number'); return v; };
if (Object.keys(S).length !== L.length) throw new Error('shapes.json has ' + Object.keys(S).length + ' outlines, js/map3d/buildings.js ' + L.length);

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', dm = v => { const n = Math.round(num(v) * 10); if (!(n > 0 && n < 4096)) throw new Error('a height out of range: ' + v); return n; };
const out = [], uv = v => { v = Math.round(v); if (!(v >= 0)) throw new Error('below nothing'); while (v > 127) { out.push(v % 128 + 128); v = Math.floor(v / 128); } out.push(v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v);
let heights = '', last = -1, shaped = 0, taken = 0, masses = 0, gables = 0; const why = {}, change = [];
L.forEach((b, i) => { const r = UNDER[i] ? { ok: 1, h: UNDER[i] } : S[i], took = !r.ok && r.h > 2.5 && TAKE.includes(i), t = (r.ok || took) && !KEEP[i]; if (took) taken++;
  if (!t) { const w = KEEP[i] ? 'not finished at the flight' : r.why; why[w] = (why[w] || 0) + 1; heights += 'AA'; return; }
  const h = dm(r.h); heights += A64[h >> 6] + A64[h & 63]; change.push([i, b.h, r.h, r.top || r.h]);
  const m = r.m || [], body = r.body ? dm(r.body) : h, top = Math.max(body, r.top ? dm(r.top) : 0); if (!m.length && !r.g && body === h) return;
  uv(i - last - 1); last = i; shaped++; uv((r.g ? 1 : 0) + (body !== h ? 2 : 0) + (top !== body ? 4 : 0) + 8 * m.length); if (body !== h) uv(body); if (top !== body) uv(top - body); uv(num(r.a));
  if (r.g) { gables++; uv(r.g[0]); uv(dm(r.g[1])); uv(dm(r.g[2])); }
  let x = b.x * 2, y = b.y * 2; const pt = (p, q) => { p = Math.round(num(p) * 2); q = Math.round(num(q) * 2); sv(p - x); sv(q - y); x = p; y = q; }, up = [body];
  for (const q of m) { masses++; const n = q[2] === 'r' ? 0 : (q.length - 3) / 2, z = dm(q[1]); if (!(q[0] < up.length) || z <= up[q[0]]) throw new Error('outline ' + i + ': a mass under what it stands on'); up.push(z); uv(n * 8 + q[0]); uv(z - up[q[0]]); pt(q[3], q[4]); if (!n) { uv(num(q[5]) * 2); uv(num(q[6]) * 2); } else for (let k = 1; k < n; k++) pt(q[3 + k * 2], q[4 + k * 2]); }
});
const areas = [{ name: 'sf-core', count: L.length, len: area.data.length, sum: sumOf(area.data), heights, shapes: Buffer.from(out).toString('base64') }];
const file = `// Generated by tools/scan3d.js (do not edit by hand): how high each real building's roof is and what stands on it, for js/map3d/real.js.
// Measured in the laser scan of San Francisco of April 20, 2023, by the U.S. Geological Survey's 3D Elevation Program (project CA_SanFrancisco_B23; public domain): simplified, not
// the survey's own data, and not approved or endorsed by it. heights: two characters an outline of js/map3d/buildings.js, in their order, a number by their places in A-Z a-z 0-9 - _
// (first * 64 + second): the main roof, tenths of a metre above the ground at the building's middle; 0: not to be trusted, the height that file gives. shapes: base64 of varints (7 bits
// a byte, the lowest first; the high bit: more to come; signed: 0, -1, 1, -2, ...), for each outline that is not a plain flat roof: outlines passed over; 1 a gable + 2 a body + 4 a top + 8 *
// masses; [the body: where the walls stop, tenths]; [the top over it, tenths]; the bearing of its longest wall, degrees north of east; [gable: 0 along that, 1 across; eave, rise, tenths]; then each
// mass: 8 * points + what it stands on (0 the body, 1 the first mass, ...), its height over that in tenths, its points in half metres east and north from the one before (the first: from
// the outline's first point); no points: the middle of an oblong along that wall, then its half length and half width in half metres. len, sum: of the outlines' own data, so a list made for others is left unused.
window.M3D = window.M3D || {}; window.M3D.scanData = ${JSON.stringify({ areas })};
`;
fs.writeFileSync(path.join(root, 'js/map3d/scan.js'), file);

const q = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))], d = change.map(c => c[2] - c[1]).sort((a, b) => a - b), ab = d.map(Math.abs).sort((a, b) => a - b);
console.log(`sf-core: ${change.length} of ${L.length} outlines take the scan's height (${taken} of them ones looked at: TAKE); the others keep theirs: ${Object.keys(why).sort((a, b) => why[b] - why[a]).map(k => `${k} ${why[k]}`).join(', ')}`);
console.log(`  change in metres: median ${q(d, .5).toFixed(1)}, a tenth under ${q(d, .1).toFixed(1)}, a tenth over ${q(d, .9).toFixed(1)}; without sign: median ${q(ab, .5).toFixed(1)}, a quarter over ${q(ab, .75).toFixed(1)}, a tenth over ${q(ab, .9).toFixed(1)}`);
console.log(`  ${shaped} with a shape: ${masses} masses on ${shaped - gables} or fewer, ${gables} gables`);
console.log(`  the most changed: ${change.slice().sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1])).slice(0, 30).map(c => `${c[0]} ${c[1]} to ${c[2]}${c[3] > c[2] + 2 ? ` (top ${c[3]})` : ''}`).join('; ')}`);
console.log(`js/map3d/scan.js: ${file.length} bytes raw, ${zlib.gzipSync(Buffer.from(file), { level: 9 }).length} gzipped`);
