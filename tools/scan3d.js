#!/usr/bin/env node
// Makes js/map3d/scan.js: how high the roofs of downtown San Francisco's real buildings are and what stands on them, measured by the federal laser scan, for
// js/map3d/real.js. Run it by hand after tools/scan (which measures; its README says how) or after js/map3d/buildings.js changes:
//
//   node tools/scan3d.js --data <dir>
//
// --data: the folder tools/scan/shapes.py wrote shapes.json to. Which heights are to be trusted is decided there, by what the scan saw; here only what it cannot
// know is held back (KEEP). shapes.json carries the sum of the outlines that were measured, which has to be that of js/map3d/buildings.js now; scan.js carries it on (sumOf), and real.js leaves
// it unused for any other. No packages, no network.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const root = path.join(__dirname, '..'), dir = process.argv[2] === '--data' && process.argv[3]; if (!dir) { console.error('usage: node tools/scan3d.js --data <dir>'); process.exit(2); }

// The three lists below go by an outline's place in js/map3d/buildings.js, so they hold for one version of it: this is the sum of its data (sumOf). For another, find each building again, then set it
const SUM = 3439256213;
// What the scan cannot say, by its number in js/map3d/buildings.js, area sf-core: those keep the height that file gives. First, buildings the plane passed over (April 20, 2023) before they had their full height
const KEEP = {
  2725: 'Verde, 1070 Bridgeview Way: 23 floors and 73 m, finished in 2024; the scan has it at 54 m',
  2737: '531 Bryant Street: 5 floors, on the roll from 2024; the scan has it at 12 m',
  2000: 'on the roll from 2024: 29 m; the scan has it at 27 m, its top not finished',
  5788: 'the Cathedral of Saint Mary: shells that no shape here comes near, and a model of its own (js/map3d/icons-sf.js)',
  7596: 'a tree over a third of a low house', 8926: 'a tree over a third of a low house', 9058: 'a tree over a third of a low house',
};
// Outlines inside a larger one that hid them and that the scan puts lower: just under its roof where they stand (metres), or they would come out of it. (2651, a quarter outside: what the scan has there; 247 and 5795, large enough to be given a parapet and things on it: low enough that none of that shows either)
const UNDER = { 1: 24.1, 42: 31.3, 59: 33.6, 246: 41.6, 247: 45, 2651: 7.7, 2672: 27.7, 2673: 27.7, 2674: 19.9, 3531: 16.7, 5641: 41.7, 5795: 2, 6476: 6.9, 6903: 5.3 };
// Oracle Park's own parts, where the scan sees lattice: its light towers (2782, 2784, 2785: the top of their steel; 57 m with the lamps, as in the park's model), clock tower (2780, 2786) and scoreboard (2787, 2788),
// each to the top the scan finds. The park's model (js/map3d/icons-sf.js) stands in their place, so they show only without it
const PARK = { 2780: 34.9, 2782: 54.7, 2784: 53.1, 2785: 53.4, 2786: 35.1, 2787: 43, 2788: 19.9 };
// Outlines the rules leave out, taken all the same: each looked at beside its scan, the roof drawn from it nearer than the height it had, and no other building in the way
const TAKE = [340, 2808, 3740, 3743, 5981, 6345, 6352, 6689, 6690, 6695, 6820, 6996, 8913];

const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/buildings.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'buildings.js' });   // (the repository's own file)
const area = win.M3D.buildingData.areas.find(a => a.name === 'sf-core'); if (!area) throw new Error('js/map3d/buildings.js has no area sf-core');
const sumOf = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0; };   // (FNV-1a, as real.js's)
if (sumOf(area.data) !== SUM) throw new Error('KEEP, UNDER and TAKE were written for other outlines (their sum ' + SUM + ', now ' + sumOf(area.data) + '): find each of their buildings again in js/map3d/buildings.js, then set SUM');
const L = (() => { const s = Buffer.from(area.data, 'base64'); let i = 0, px = 0, py = 0; const out = []; const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const h = uv(), base = uv(), roof = uv(), n = uv(), x0 = px + sv(), y0 = py + sv(); px = x0; py = y0; for (let k = 1; k < n; k++) { sv(); sv(); } out.push({ h, base, roof, x: x0, y: y0 }); } return out; })();
const F = JSON.parse(fs.readFileSync(path.join(dir, 'shapes.json'), 'utf8')), S = F.outlines, num = v => { if (typeof v !== 'number' || !isFinite(v)) throw new Error('shapes.json: not a number'); return v; };
if (!S || F.sum !== sumOf(area.data)) throw new Error('shapes.json was measured for other outlines than js/map3d/buildings.js has now: run tools/scan again (its README.md)');
if (Object.keys(S).length !== L.length) throw new Error('shapes.json has ' + Object.keys(S).length + ' outlines, js/map3d/buildings.js ' + L.length);

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', dm = v => { const n = Math.round(num(v) * 10); if (!(n > 0 && n < 4096)) throw new Error('a height out of range: ' + v); return n; };
const out = [], uv = v => { v = Math.round(v); if (!(v >= 0)) throw new Error('below nothing'); while (v > 127) { out.push(v % 128 + 128); v = Math.floor(v / 128); } out.push(v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v);
let heights = '', last = -1, shaped = 0, taken = 0, second = 0, third = 0, hand = 0, masses = 0, gables = 0, hips = 0, tops = 0, wings = 0, winged = 0; const why = {}, change = [];
for (const i of TAKE) { const r = S[i]; if (!r || r.ok || !(r.h > 2.5)) throw new Error('TAKE ' + i + ': ' + (r && r.ok ? 'taken by the rules already' : 'the scan gives it no height')); }
L.forEach((b, i) => { const r = UNDER[i] || PARK[i] ? { ok: 1, h: UNDER[i] || PARK[i] } : S[i], took = !r.ok && TAKE.includes(i), t = (r.ok || took) && !KEEP[i]; if (took) taken++; else if (t && r.ok === 2) second++; else if (t && r.ok === 3) hand++; else if (t && r.ok === 4) third++;
  if (!t) { const w = KEEP[i] ? 'by hand (KEEP)' : r.why; why[w] = (why[w] || 0) + 1; heights += 'AA'; return; }
  const h = dm(r.h); heights += A64[h >> 6] + A64[h & 63]; change.push([i, b.h, r.h, r.top || r.h]);
  if (r.h <= b.base || r.g && r.g[1] <= b.base) throw new Error('outline ' + i + ': its roof under where it starts (' + b.base + ' m)'); if (!r.g && !r.w && (r.top || r.h) < r.h - 1) throw new Error('outline ' + i + ': its main roof is not among its parts');   // (top: the highest of its large parts, so a small room does not hide that)
 
  if (r.w) winged++; const m = r.m || [], body = r.body ? dm(r.body) : h, top = Math.max(body, r.top ? dm(r.top) : 0); if (!m.length && !r.g && body === h) return;
  uv(i - last - 1); last = i; shaped++; uv((r.g ? 1 : 0) + (body !== h ? 2 : 0) + (top !== body ? 4 : 0) + 8 * m.length); if (body !== h) uv(body); if (top !== body) uv(top - body); uv(num(r.a));
  if (r.g) { gables++; uv(r.g[0]); uv(dm(r.g[1])); uv(dm(r.g[2])); if (r.g[0] === 2) { hips++; uv(dm(r.g[3])); } }
  let x = b.x * 2, y = b.y * 2; const pt = (p, q) => { p = Math.round(num(p) * 2); q = Math.round(num(q) * 2); sv(p - x); sv(q - y); x = p; y = q; }, up = [body];
  for (const q of m) { if (q[2] === 'w') { const z = dm(q[1]), cx = Math.round(num(q[3]) * 2), cy = Math.round(num(q[4]) * 2); if (z < body) throw new Error('outline ' + i + ': a wing under the walls\' top'); wings++; uv(8); uv(z - body); pt(q[3], q[4]); uv(q[7]); uv(dm(q[8])); sv(Math.round(q[3] * 10) - cx * 5); sv(Math.round(q[4] * 10) - cy * 5); uv(dm(q[5])); uv(dm(q[6])); uv(q[9] + 4 * q[10]); if (q[7] < 8) { uv(num(q[11]) * 10); uv(num(q[12]) * 10); } continue; }
    masses++; const n = q[2] === 'r' ? 0 : (q.length - 3) / 2, z = dm(q[1]); if (!(q[0] < up.length) || z <= up[q[0]]) throw new Error('outline ' + i + ': a mass under what it stands on'); up.push(z); const own = !n && q[7]; uv((own ? 1 : n) * 8 + q[0]); uv(z - up[q[0]]); pt(q[3], q[4]); if (own) { tops++; uv(own); uv(dm(q[8])); } if (!n) { uv(num(q[5]) * 2); uv(num(q[6]) * 2); } else for (let k = 1; k < n; k++) pt(q[3 + k * 2], q[4 + k * 2]); }
});
const areas = [{ name: 'sf-core', count: L.length, len: area.data.length, sum: sumOf(area.data), heights, shapes: Buffer.from(out).toString('base64') }];
const file = `// Generated by tools/scan3d.js (do not edit by hand): how high each real building's roof is and what stands on it, for js/map3d/real.js.
// Measured in the laser scan of San Francisco of April 20, 2023, by the U.S. Geological Survey's 3D Elevation Program (project CA_SanFrancisco_B23; public domain): simplified, not
// the survey's own data, and not approved or endorsed by it. heights: two characters an outline of js/map3d/buildings.js, in their order, a number by their places in A-Z a-z 0-9 - _
// (first * 64 + second): the main roof, tenths of a metre above the ground at the building's middle; 0: not to be trusted, the height that file gives. shapes: base64 of varints (7 bits
// a byte, the lowest first; the high bit: more to come; signed: 0, -1, 1, -2, ...), for each outline that is not a plain flat roof: outlines passed over; 1 a gable + 2 a body + 4 a top + 8 *
// masses; [the body: where the walls stop, tenths]; [the top over it, tenths]; the bearing of its longest wall, degrees north of east; [gable: 0 along that, 1 across, 2 a slope from every side; eave, rise, tenths; for 2: how far in the slope goes, tenths]; then each
// mass: 8 * points + what it stands on (0 the body, 1 the first mass, ...), its height over that in tenths, its points in half metres east and north from the one before (the first: from
// the outline's first point); no points: the middle of an oblong along that wall, then its half length and half width in half metres; 1 point: an oblong or a round with a roof of its own: its middle, then the kind of that (1 a gable along that wall, 2 across, 3 to a point, 4 a dome, 5 an eight-sided cone) and its rise in tenths, then its halves (a round's: its radius, twice); a court in one: its points, joined to the edge by a cut there and back; 8 alone: a wing, a stretch of the walls with a roof of its own (no mass stands on one, and it is none in their count): its eave over the body, tenths, its middle, its kind (6 two slopes to a ridge, 7 a vault, 8 one slope), rise, what its middle is off those half metres east and north, half length and half width, tenths, its way (quarter turns from that wall) + 4 * its open sides (1, 2, 4, 8: it goes on to the outline there), and for 6 and 7 how far in from each end the ridge starts, tenths (0: a gable). len, sum: of the outlines' own data, so a list made for others is left unused.
window.M3D = window.M3D || {}; window.M3D.scanData = ${JSON.stringify({ areas })};
`;
fs.writeFileSync(path.join(root, 'js/map3d/scan.js'), file);

const q = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))], d = change.map(c => c[2] - c[1]).sort((a, b) => a - b), ab = d.map(Math.abs).sort((a, b) => a - b);
console.log(`sf-core: ${change.length} of ${L.length} outlines take the scan's height (${second} by the second rule, ${third} by the third, ${taken} by hand: TAKE, ${hand} with a roof read by hand: shapes.py HAND); the others keep theirs: ${Object.keys(why).sort((a, b) => why[b] - why[a]).map(k => `${k} ${why[k]}`).join(', ')}`);
console.log(`  change in metres: median ${q(d, .5).toFixed(1)}, a tenth under ${q(d, .1).toFixed(1)}, a tenth over ${q(d, .9).toFixed(1)}; without sign: median ${q(ab, .5).toFixed(1)}, a quarter over ${q(ab, .75).toFixed(1)}, a tenth over ${q(ab, .9).toFixed(1)}`);
console.log(`  ${shaped} with a shape: ${masses} masses on ${shaped - gables} or fewer, ${gables} gables, ${hips} of them sloping from every side; ${tops} parts with a roof of their own; ${wings} wings on ${winged}`);
console.log(`  the most changed: ${change.slice().sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1])).slice(0, 30).map(c => `${c[0]} ${c[1]} to ${c[2]}${c[3] > c[2] + 2 ? ` (top ${c[3]})` : ''}`).join('; ')}`);
console.log(`js/map3d/scan.js: ${file.length} bytes raw, ${zlib.gzipSync(Buffer.from(file), { level: 9 }).length} gzipped`);
