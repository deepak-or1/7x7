#!/usr/bin/env node
// Makes js/map3d/scan.js: how high the roofs of the real buildings of downtown San Francisco, downtown Oakland and the Las Vegas Strip are and what stands on them, measured by the federal laser scan, for
// js/map3d/real.js. Run it by hand after tools/scan (which measures; its README says how) or after js/map3d/buildings.js changes:
//
//   node tools/scan3d.js --data <dir>
//
// --data: the folder tools/scan/shapes.py wrote shapes.json to. Which area that is of, its sum says: that one is made again, the others stay as js/map3d/scan.js has them. Which heights are to be trusted is decided there, by what the scan saw; here only what it cannot
// know is held back (keep). shapes.json carries the sum of the outlines that were measured, which has to be that of js/map3d/buildings.js now; scan.js carries it on (sumOf), and real.js leaves
// it unused for any other. No packages, no network.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const root = path.join(__dirname, '..'), dir = process.argv[2] === '--data' && process.argv[3]; if (!dir) { console.error('usage: node tools/scan3d.js --data <dir>'); process.exit(2); }

// The lists below go by an outline's place in js/map3d/buildings.js, so each area's hold for one version of it: sum is that of its data (sumOf). For another, find each building again, then set it
// keep: what the scan cannot say: those keep the height js/map3d/buildings.js gives. First, buildings the plane passed over before they had their full height
// under: outlines inside a larger one that hid them and that the scan puts lower: just under its roof where they stand (metres), or they would come out of it
// take: outlines the rules leave out, taken all the same: each looked at beside its scan, the roof drawn from it nearer than the height it had, and no other building in the way
// park: parts of a ball park, each to the top the scan finds
// walls: what a building is faced with, where neither the scan nor the records say and the look its number gives it is plainly another: 'stone' (pale, of before 1930), 'pale glass' (its sloped sides too) or 'dark glass'
const AREAS = { 'sf-core': { sum: 3439256213,
  keep: {   // (the plane: April 20, 2023)
    2725: 'Verde, 1070 Bridgeview Way: 23 floors and 73 m, finished in 2024; the scan has it at 54 m',
    2737: '531 Bryant Street: 5 floors, on the roll from 2024; the scan has it at 12 m',
    2000: 'on the roll from 2024: 29 m; the scan has it at 27 m, its top not finished',
    5788: 'the Cathedral of Saint Mary: shells that no shape here comes near, and a model of its own (js/map3d/icons-sf.js)',
    7596: 'a tree over a third of a low house', 8926: 'a tree over a third of a low house', 9058: 'a tree over a third of a low house',
  },
  // (2651, a quarter outside: what the scan has there; 247 and 5795, large enough to be given a parapet and things on it: low enough that none of that shows either)
  under: { 1: 24.1, 42: 31.3, 59: 33.6, 246: 41.6, 247: 45, 2651: 7.7, 2672: 27.7, 2673: 27.7, 2674: 19.9, 3531: 16.7, 5641: 41.7, 5795: 2, 6476: 6.9, 6903: 5.3 },
  // Oracle Park's, where the scan sees lattice: its light towers (2782, 2784, 2785: the top of their steel; 57 m with the lamps, as in the park's model), clock tower (2780, 2786) and scoreboard (2787, 2788).
  // The park's model (js/map3d/icons-sf.js) stands in their place, so they show only without it
  park: { 2780: 34.9, 2782: 54.7, 2784: 53.1, 2785: 53.4, 2786: 35.1, 2787: 43, 2788: 19.9 },
  take: [340, 2808, 3740, 3743, 5981, 6345, 6352, 6689, 6690, 6695, 6820, 6996, 8913],
}, oakland: { sum: 3665655916,
  keep: {   // (the plane: 2019, but for the south edge: June and July 2021. The new buildings beside each: an air photo of May 2024)
    32: 'five floors, finished after the plane; the scan has the one floor that stood there',
    373: 'a tower of 120 m, on the roll from 2024; the scan has the low building before it',
    382: '51 m, finished after the plane; the scan has the houses before it',
    383: '32 m, being built in 2024; the scan has trees there and a crane beside them',
    385: 'finished after the plane; the scan has a yard and sheds', 386: 'finished after the plane; the scan has a shed that fills less of it',
    231: 'holds up a storey that starts at its 85 m (229); the scan has it at 83.6 m',
    2822: 'a tree over a third of a low house',
  },
  under: { 48: 85, 64: 85, 83: 28, 412: 15.5, 413: 41, 414: 15.5, 415: 15.5, 416: 15.5 },   // (48, 64: the towers of the Federal Building where their roofs, 47 and 63, start: flat there, or what a tall roof is given would come through those; 83: a second outline of the building 82; 412, 414 to 416: parts of City Hall, whose whole shape 411 has: tools/scan/shapes.py HAND; 413: 194's)
  park: {},
  take: [41, 47, 55, 63, 91, 134, 135, 136, 161, 163,
    456, 730, 837, 995, 1086, 1168, 1179, 1350, 1509, 1534, 1539, 1561, 1577, 1617, 1622, 1629, 1653, 1654, 1669, 1672, 1673, 1701, 1760, 1768, 1797, 1814, 1820, 1834, 1964, 1967, 2013, 2027, 2029, 2030, 2042, 2057, 2130, 2152, 2153, 2155, 2160, 2166, 2170, 2172, 2176,
    2185, 2186, 2189, 2190, 2196, 2199, 2201, 2202, 2208, 2209, 2220, 2223, 2229, 2246, 2252, 2276, 2279, 2282, 2284, 2297, 2301, 2307, 2312, 2313, 2324, 2328, 2344, 2345, 2355, 2358, 2360, 2368, 2371, 2372, 2375, 2388, 2416, 2430, 2460, 2509, 2526, 2566, 2568, 2571, 2580,
    2583, 2599, 2600, 2603, 2604, 2607, 2611, 2614, 2617, 2619, 2691, 2735, 2740, 2757, 2759, 2767, 2776, 2787, 2811, 2818, 2820, 2821, 2857, 2880, 2897, 2899, 2916, 2926, 2934, 3005, 3025, 3026, 3036, 3051, 3065, 3077, 3081, 3083, 3170, 3175, 3179, 3197, 3199, 3208, 3241,
    3322, 3323, 3328,
  ],   // (from 417 on: small houses, too few points for the rules, whose drawn roof comes within 1.2 m of the scan and a metre or more nearer than a height by size.)
  // (47, 63, 55: the pointed roofs of the Federal Building; 134 to 136: the steps of one building)
  walls: { 34: 'pale glass', 411: 'stone', 412: 'stone', 414: 'stone', 415: 'stone', 416: 'stone' },   // (34: the Cathedral of Christ the Light, a vessel of glass and timber; the others: City Hall, granite and terracotta, 1914)
}, vegas: { sum: 3049007630,
  keep: {   // (the plane: July 8 to August 1, 2022. The new buildings beside each: an air photo of May 2024)
    218: 'part of BLVD, the shops finished in 2023; the scan has what stood there before', 219: 'part of BLVD, finished in 2023; the scan has the shop before it', 222: 'part of BLVD, finished in 2023; the scan has the shops before it',
    224: 'the ballpark being built in 2025; the scan has the Tropicana, since taken down',
  },
  under: { 379: 20.7 },   // (a hand under the roof of 376, which it stands half in: level with it the two would flicker. Of what stands inside a larger outline, 781 needs none: it is low and mostly beside the tower it leans on)
  park: {},
  take: [336, 363, 372, 802, 1380, 915, 916, 985, 988, 989, 998, 1011, 1047, 1060, 1071, 1141, 1157, 1292, 1295, 1316, 1317, 1323, 1324, 1331, 1334, 1345, 1346, 1347, 1367],   // (336: the west tower of a pair, as its twin 333; 363: the Wells Fargo Tower, a pyramid on 66 m of walls; 372: the twin of 368; 802: a wall of a sign, 58 m, which is not drawn: js/map3d/real.js LEFT; the first three across the edge of a block: level there; 1380: flats round a court; from 915 on small houses and two shelters, by the same measure as Oakland's)
  walls: { 181: 'dark glass' },   // (the bowl of Allegiant Stadium, black glass; its number gave it gold)
} };

const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/buildings.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'buildings.js' });   // (the repository's own file)
const sumOf = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h >>> 0; };   // (FNV-1a, as real.js's)
const F = JSON.parse(fs.readFileSync(path.join(dir, 'shapes.json'), 'utf8')), S = F.outlines, num = v => { if (typeof v !== 'number' || !isFinite(v)) throw new Error('shapes.json: not a number'); return v; };
const all = win.M3D.buildingData.areas, area = all.find(a => sumOf(a.data) === F.sum); if (!S || !area) throw new Error('shapes.json was measured for other outlines than js/map3d/buildings.js has now: run tools/scan again (its README.md)');
if (!AREAS[area.name] || F.sum !== AREAS[area.name].sum) throw new Error('the lists of ' + area.name + ' were written for other outlines (their sum ' + (AREAS[area.name] || {}).sum + ', now ' + F.sum + '): find each of their buildings again in js/map3d/buildings.js, then set sum');
const { keep: KEEP, under: UNDER, park: PARK, take: TAKE, walls: WALLS = {} } = AREAS[area.name];
const L = (() => { const s = Buffer.from(area.data, 'base64'); let i = 0, px = 0, py = 0; const out = []; const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const h = uv(), base = uv(), roof = uv(), n = uv(), x0 = px + sv(), y0 = py + sv(); px = x0; py = y0; for (let k = 1; k < n; k++) { sv(); sv(); } out.push({ h, base, roof, x: x0, y: y0 }); } return out; })();
if (Object.keys(S).length !== L.length) throw new Error('shapes.json has ' + Object.keys(S).length + ' outlines, js/map3d/buildings.js ' + L.length);

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', dm = v => { const n = Math.round(num(v) * 10); if (!(n > 0 && n < 4096)) throw new Error('a height out of range: ' + v); return n; };
const out = [], uv = v => { v = Math.round(v); if (!(v >= 0)) throw new Error('below nothing'); while (v > 127) { out.push(v % 128 + 128); v = Math.floor(v / 128); } out.push(v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v);
let heights = '', last = -1, shaped = 0, taken = 0, second = 0, third = 0, hand = 0, masses = 0, gables = 0, hips = 0, tops = 0, wings = 0, winged = 0; const why = {}, change = [];
for (const i of TAKE) { const r = S[i]; if (!r || r.ok || !(r.h > 2.5)) throw new Error('TAKE ' + i + ': ' + (r && r.ok ? 'taken by the rules already' : 'the scan gives it no height')); }
for (const i in WALLS) if (KEEP[i] || !(UNDER[i] || S[i] && (S[i].ok || TAKE.includes(+i)))) throw new Error('walls ' + i + ': it keeps its old height, and only a building drawn from the scan takes its walls from here');
L.forEach((b, i) => { const r = UNDER[i] || PARK[i] ? { ok: 1, h: UNDER[i] || PARK[i] } : S[i], took = !r.ok && TAKE.includes(i), t = (r.ok || took) && !KEEP[i]; if (took) taken++; else if (t && r.ok === 2) second++; else if (t && r.ok === 3) hand++; else if (t && r.ok === 4) third++;
  if (!t) { const w = KEEP[i] ? 'by hand (keep)' : r.why; why[w] = (why[w] || 0) + 1; heights += 'AA'; return; }
  const h = dm(r.h); heights += A64[h >> 6] + A64[h & 63]; change.push([i, b.h, r.h, r.top || r.h]);
  if (r.h <= b.base || r.g && r.g[1] <= b.base) throw new Error('outline ' + i + ': its roof under where it starts (' + b.base + ' m)'); if (!r.g && !r.w && (r.top || r.h) < r.h - 1) throw new Error('outline ' + i + ': its main roof is not among its parts');   // (top: the highest of its large parts, so a small room does not hide that)
 
  if (r.w) winged++; const m = r.m || [], body = r.body ? dm(r.body) : h, top = Math.max(body, r.top ? dm(r.top) : 0); if (!m.length && !r.g && body === h) return;
  uv(i - last - 1); last = i; shaped++; uv((r.g ? 1 : 0) + (body !== h ? 2 : 0) + (top !== body ? 4 : 0) + 8 * m.length); if (body !== h) uv(body); if (top !== body) uv(top - body); uv(num(r.a));
  if (r.g) { gables++; uv(r.g[0]); uv(dm(r.g[1])); uv(dm(r.g[2])); if (r.g[0] === 2) { hips++; uv(dm(r.g[3])); } }
  let x = b.x * 2, y = b.y * 2; const pt = (p, q) => { p = Math.round(num(p) * 2); q = Math.round(num(q) * 2); sv(p - x); sv(q - y); x = p; y = q; }, up = [body];
  for (const q of m) { if (q[2] === 'w') { const z = dm(q[1]), cx = Math.round(num(q[3]) * 2), cy = Math.round(num(q[4]) * 2); if (z < body) throw new Error('outline ' + i + ': a wing under the walls\' top'); wings++; uv(8); uv(z - body); pt(q[3], q[4]); uv(q[7]); uv(dm(q[8])); sv(Math.round(q[3] * 10) - cx * 5); sv(Math.round(q[4] * 10) - cy * 5); uv(dm(q[5])); uv(dm(q[6])); uv(q[9] + 4 * q[10]); if (q[7] < 8) { uv(num(q[11]) * 10); uv(num(q[12]) * 10); } continue; }
    masses++; const n = q[2] === 'r' ? 0 : (q.length - 3) / 2, z = dm(q[1]); if (!(q[0] < up.length) || z <= up[q[0]]) throw new Error('outline ' + i + ': a mass under what it stands on'); up.push(z); const own = !n && q[7]; uv((own ? 1 : n) * 8 + q[0]); uv(z - up[q[0]]); pt(q[3], q[4]); if (own) { tops++; uv(own); uv(dm(q[8])); } if (!n) { uv(num(q[5]) * 2); uv(num(q[6]) * 2); } else for (let k = 1; k < n; k++) pt(q[3 + k * 2], q[4 + k * 2]); }
});
const made = { name: area.name, count: L.length, len: area.data.length, sum: sumOf(area.data), heights, shapes: Buffer.from(out).toString('base64'), ...(Object.keys(WALLS).length ? { walls: WALLS } : {}) };
// the other areas as js/map3d/scan.js has them; one made for other outlines than now goes, and is to be made again
const old = {}; if (fs.existsSync(path.join(root, 'js/map3d/scan.js'))) vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/scan.js'), 'utf8'), vm.createContext({ window: old }), { filename: 'scan.js' });
const had = old.M3D && old.M3D.scanData ? JSON.parse(JSON.stringify(old.M3D.scanData.areas)) : [], areas = all.map(a => { if (a === area) return made; const o = had.find(q => q.name === a.name); if (o && o.sum === sumOf(a.data)) return o; if (AREAS[a.name]) console.warn(`${a.name}: ${o ? 'measured for other outlines than now, left out' : 'not in js/map3d/scan.js'}: make it again (tools/scan/README.md)`); return null; }).filter(Boolean);
const file = `// Generated by tools/scan3d.js (do not edit by hand): how high each real building's roof is and what stands on it, for js/map3d/real.js.
// Measured in the laser scans of the U.S. Geological Survey's 3D Elevation Program (public domain): San Francisco's of April 20, 2023 (project CA_SanFrancisco_B23), and for Oakland that of Alameda
// County of 2019, its south edge of June and July 2021 (project CA_AlamedaCounty_2021_B21), and for Las Vegas that of Clark County of July 8 to August 1, 2022 (project NV_ClarkCounty_B22). Simplified, not the survey's own data, and not approved or endorsed by it. heights: two characters an outline of js/map3d/buildings.js, in their order, a number by their places in A-Z a-z 0-9 - _
// (first * 64 + second): the main roof, tenths of a metre above the ground at the building's middle; 0: not to be trusted, the height that file gives. shapes: base64 of varints (7 bits
// a byte, the lowest first; the high bit: more to come; signed: 0, -1, 1, -2, ...), for each outline that is not a plain flat roof: outlines passed over; 1 a gable + 2 a body + 4 a top + 8 *
// masses; [the body: where the walls stop, tenths]; [the top over it, tenths]; the bearing of its longest wall, degrees north of east; [gable: 0 along that, 1 across, 2 a slope from every side; eave, rise, tenths; for 2: how far in the slope goes, tenths]; then each
// mass: 8 * points + what it stands on (0 the body, 1 the first mass, ...), its height over that in tenths, its points in half metres east and north from the one before (the first: from
// the outline's first point); no points: the middle of an oblong along that wall, then its half length and half width in half metres; 1 point: an oblong or a round with a roof of its own: its middle, then the kind of that (1 a gable along that wall, 2 across, 3 to a point, 4 a dome, 5 an eight-sided cone) and its rise in tenths, then its halves (a round's: its radius, twice); a court in one: its points, joined to the edge by a cut there and back; 8 alone: a wing, a stretch of the walls with a roof of its own (no mass stands on one, and it is none in their count): its eave over the body, tenths, its middle, its kind (6 two slopes to a ridge, 7 a vault, 8 one slope), rise, what its middle is off those half metres east and north, half length and half width, tenths, its way (quarter turns from that wall) + 4 * its open sides (1, 2, 4, 8: it goes on to the outline there), and for 6 and 7 how far in from each end the ridge starts, tenths (0: a gable). walls: what a few buildings are faced with, by hand: an outline's place, then stone or pale glass. len, sum: of the outlines' own data, so a list made for others is left unused.
window.M3D = window.M3D || {}; window.M3D.scanData = ${JSON.stringify({ areas })};
`;
fs.writeFileSync(path.join(root, 'js/map3d/scan.js'), file);

const q = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))], d = change.map(c => c[2] - c[1]).sort((a, b) => a - b), ab = d.map(Math.abs).sort((a, b) => a - b);
console.log(`${area.name}: ${change.length} of ${L.length} outlines take the scan's height (${second} by the second rule, ${third} by the third, ${taken} by hand: take, ${hand} with a roof read by hand: shapes.py HAND); the others keep theirs: ${Object.keys(why).sort((a, b) => why[b] - why[a]).map(k => `${k} ${why[k]}`).join(', ')}`);
console.log(`  change in metres: median ${q(d, .5).toFixed(1)}, a tenth under ${q(d, .1).toFixed(1)}, a tenth over ${q(d, .9).toFixed(1)}; without sign: median ${q(ab, .5).toFixed(1)}, a quarter over ${q(ab, .75).toFixed(1)}, a tenth over ${q(ab, .9).toFixed(1)}`);
console.log(`  ${shaped} with a shape: ${masses} masses on ${shaped - gables} or fewer, ${gables} gables, ${hips} of them sloping from every side; ${tops} parts with a roof of their own; ${wings} wings on ${winged}`);
console.log(`  the most changed: ${change.slice().sort((a, b) => Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1])).slice(0, 30).map(c => `${c[0]} ${c[1]} to ${c[2]}${c[3] > c[2] + 2 ? ` (top ${c[3]})` : ''}`).join('; ')}`);
console.log(`js/map3d/scan.js: ${file.length} bytes raw, ${zlib.gzipSync(Buffer.from(file), { level: 9 }).length} gzipped`);
