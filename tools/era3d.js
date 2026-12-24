#!/usr/bin/env node
// Makes js/map3d/era.js: how old each real building of the 3D map is, how many floors it has and what it is for, from public city records.
//
//   node tools/era3d.js --raw <dir>
//
// --raw: where the records' pages live (<dir>/<source>/<area>-<year>-<page>.json). A page is asked for only when its file is missing, so a
// second run needs no network (delete the folder to ask again for a newer year). The answers are treated as untrusted data: size limit, JSON
// only, type checks on every field used, nothing in them is ever run. One request at a time; the run stops at the first refusal, and the next
// one goes on from there. Keep the folder outside the repository: only the packed letters below go in.
//
// Three steps, kept apart so an area with records of another kind needs a source of its own and nothing else:
//   fetch   a source (SOURCES) gives an area's rows, each { lon, lat, year, floors, use }: a point, 0 for what is not known, use a number of USES
//   join    the rows are put on the outlines of js/map3d/buildings.js by where they stand, and each outline gets one age, use and floor count
//   pack    two characters an outline, in the order of the area's outlines
//
// sf-core  the dense core of San Francisco: the Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, public domain, PDDL), the
//          latest roll year, one row a parcel (so hundreds for a building of condominiums).
// What is not believed: a year no such building could have (OLDEST and impossible below), a floor count that does not fit the drawn height
// (fits), and over 40 m the rows that are of a lower building than the one that stands there (join). js/map3d/buildings.js must be made first; run this again after
// it changes (real.js leaves a list made for other outlines unused). No packages.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), https = require('https');
const root = path.join(__dirname, '..');

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const RAW = arg('--raw');
if (!RAW) { console.error('usage: node tools/era3d.js --raw <dir>'); process.exit(2); }

const USES = ['none', 'office', 'retail', 'residential', 'hotel', 'industrial', 'civic'], ERAS = ['none', 'to 1929', '1930-59', '1960-84', '1985 on'];
const eraOf = y => !y ? 0 : y < 1930 ? 1 : y < 1960 ? 2 : y < 1985 ? 3 : 4;
const OLDEST = 1850, THIS_YEAR = new Date().getFullYear();

// ---------- fetching (each page once, kept on disk) ----------
const MAX_BODY = 60 << 20, stats = { asked: 0, bytes: 0, fromDisk: 0 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 120000, headers: { 'User-Agent': 'map-data-fetch/1.0', Accept: 'application/json' } }, res => {
      const parts = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > MAX_BODY) { req.destroy(new Error('answer over size limit')); return; } parts.push(d); });
      res.on('end', () => resolve({ status: res.statusCode, type: String(res.headers['content-type'] || ''), body: Buffer.concat(parts) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}
const listOf = buf => { const j = JSON.parse(buf.toString('utf8')); if (!Array.isArray(j)) throw new Error('the answer is not a list'); return j; };
async function page(file, url) {
  if (fs.existsSync(file)) { stats.fromDisk++; return listOf(fs.readFileSync(file)); }
  if (stats.asked) await sleep(1000);   // be polite between requests
  stats.asked++;
  const r = await get(url); stats.bytes += r.body.length;
  if (r.status !== 200 || !/json/.test(r.type)) throw new Error(`refused: HTTP ${r.status} ${r.type} ${r.body.toString('utf8', 0, 160).replace(/\s+/g, ' ')}`);
  const j = listOf(r.body);   // throws before anything is saved
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.part', r.body); fs.renameSync(file + '.part', file);
  console.log(`  fetched ${path.basename(file)}: ${j.length} rows, ${r.body.length} bytes`);
  return j;
}
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const num = v => { const n = isNum(v) ? v : typeof v === 'string' && /^\s*\d{1,9}(\.\d{1,9})?\s*$/.test(v) ? Number(v) : 0; return n > 0 ? n : 0; }, str = v => typeof v === 'string' ? v.slice(0, 80) : '';

// San Francisco: what a parcel is for, from the assessor's own class first (it is finer), then its use. 0 (a lot, a parking stall, not said) is not a building's row
function sfUse(cl, u) {
  if (/vacant|parking lot|parking stall|possessory/i.test(cl)) return 0;
  if (/hotel|motel|timeshare|time share/i.test(cl) && !/residential hotel/i.test(cl)) return 4;
  if (/condo.*(bmr|economic)|^condominium|live\/work|coop|flat|apartment|dwelling|town house|tic bldg|residential hotel|TI Ap/i.test(cl)) return 3;
  if (/church|school|club|fire|hospital|gov|consulate|entertainment|theatre|convalescent/i.test(cl)) return 6;
  if (/office|bank/i.test(cl)) return 1;
  if (/industrial|garage|gas station|warehouse/i.test(cl)) return 5;
  if (/store|shopping|retail/i.test(cl)) return 2;
  return /Residential/.test(u) ? 3 : /Office/.test(u) ? 1 : /Retail/.test(u) ? 2 : /Hotel/.test(u) ? 4 : /Industrial/.test(u) ? 5 : /Government/.test(u) ? 6 : 0;
}
const SOURCES = {
  'sf-assessor': { credit: "San Francisco's Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, public domain, PDDL)", async rows(area) {
    const base = 'https://data.sf.gov/resource/wv5m-vpq2.json?', dir = path.join(RAW, 'sf-assessor'), LIMIT = 5000, EDGE = 1e-4, q = o => base + new URLSearchParams(o);
    const top = await page(path.join(dir, 'latest-year.json'), q({ $select: 'max(closed_roll_year) as y' })), year = str(top[0] && top[0].y);
    if (!/^20\d\d$/.test(year)) throw new Error('the latest roll year is not a year');
    const [w, s, e, n] = area.box, out = []; let read = 0;
    for (let k = 0; ; k++) { if (k > 200) throw new Error('too many pages');
      const j = await page(path.join(dir, `${area.name}-${year}-${String(k).padStart(3, '0')}.json`), q({ $select: 'year_property_built,number_of_stories,use_definition,property_class_code_definition,the_geom',
        $where: `within_box(the_geom,${n},${w},${s},${e}) AND closed_roll_year='${year}'`, $order: ':id', $limit: LIMIT, $offset: k * LIMIT }));
      for (const r of j) { read++; const c = r && r.the_geom && r.the_geom.type === 'Point' && r.the_geom.coordinates; if (!Array.isArray(c) || !isNum(c[0]) || !isNum(c[1]) || c[0] < w - EDGE || c[0] > e + EDGE || c[1] < s - EDGE || c[1] > n + EDGE) continue;   // (the server's own box is a hair wider at its sides)
        out.push({ lon: c[0], lat: c[1], year: num(r.year_property_built), floors: Math.round(num(r.number_of_stories)), use: sfUse(str(r.property_class_code_definition), str(r.use_definition)) }); }
      if (j.length < LIMIT) break; }
    return { rows: out, read, year }; } },
};
// (box: [west, south, east, north], a little wider than the outlines' own in tools/buildings3d.js)
const AREAS = [{ name: 'sf-core', source: 'sf-assessor', box: [-122.4256, 37.7645, -122.3845, 37.8125] }];

// ---------- the outlines, read as the map reads them (metres east and north of the area's origin) ----------
function outlines(area) {
  const s = Buffer.from(area.data, 'base64'), out = []; let i = 0, px = 0, py = 0;
  const uv = () => { let v = 0, m = 1, b; do { if (i >= s.length) throw new Error('the building data is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const h = uv(), base = uv(); uv(); const n = uv(), p = []; let x = px + sv(), y = py + sv(); px = x; py = y; p.push([x, y]); for (let k = 1; k < n; k++) { x += sv(); y += sv(); p.push([x, y]); } out.push({ h, base, p }); }
  if (out.length !== area.count) throw new Error(`${area.name}: ${out.length} outlines read, ${area.count} expected`);
  return out;
}
const pip = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const dist = (r, x, y) => { let m = 1e9; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[j], dx = r[i][0] - ax, dy = r[i][1] - ay, l = dx * dx + dy * dy; let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); m = Math.min(m, Math.hypot(ax + dx * t - x, ay + dy * t - y)); } return m; };

// ---------- the join: rows to outlines, whatever source the rows came from ----------
const NEAR = 6, G = 40;   // a point in no outline belongs to the nearest within NEAR metres (a parcel's point is often just off the simplified wall); G: the side of a square of the search grid
const fits = (b, v) => v > 0 && v <= 63 && b.h / v >= 2.6 && b.h / v <= 6;   // (a floor is 2.6 to 6 m; 63 is the most a character holds)
const impossible = (b, y) => (y <= 1900 && b.h > 45) || (y < 1930 && b.h > 135) || (y > 1930 && y < 1956 && b.h > 95);   // (nothing here over 45 m is from 1900 or before, which the roll writes for "not known"; over 135 m before 1930; over 95 m from 1931 to 1955)
const commonest = (l, tie) => { const m = new Map(); l.forEach(v => m.set(v, (m.get(v) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || (tie ? tie(a[0], b[0]) : 0))[0][0]; };
function join(B, rows, origin) {
  const kx = 111320 * Math.cos(origin[1] * Math.PI / 180), cell = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G), grid = new Map(), s = { points: rows.length, inside: 0, near: 0, out: 0, own: 0, adopted: 0, badYear: 0, badFloors: 0, other: 0, mixed: 0 };
  B.forEach((b, i) => { b.rows = []; const X = b.p.map(q => q[0]), Y = b.p.map(q => q[1]); for (let gx = Math.floor((Math.min(...X) - NEAR) / G); gx <= Math.floor((Math.max(...X) + NEAR) / G); gx++) for (let gy = Math.floor((Math.min(...Y) - NEAR) / G); gy <= Math.floor((Math.max(...Y) + NEAR) / G); gy++) { const k = gx + ',' + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  for (const r of rows) { const x = (r.lon - origin[0]) * kx, y = (r.lat - origin[1]) * 111320, l = grid.get(cell(x, y)) || [];
    let hit = l.filter(i => pip(B[i].p, x, y)); if (hit.length) s.inside++; else { let m = NEAR, k = -1; for (const i of l) { const d = dist(B[i].p, x, y); if (d < m) { m = d; k = i; } } if (k >= 0) { hit = [k]; s.near++; } else s.out++; }
    if (r.use) for (const i of hit) B[i].rows.push(r); }   // (every piece of a building that holds the point: a tower's parts stand on one another)
  // a piece of a building with no point of its own takes the rows of the piece it stands in, on or against: one holds the other's middle, or they touch (1.5 m) and one
  // of them starts above the ground (a building:part, never a separate house) or both are of one height (3 m, tall). Two rounds, so a piece reached through another is
  // reached. A tower's piece takes first of all a record whose floors fit its height, not the bank's at its foot
  B.forEach(b => { b.c = [b.p.reduce((a, q) => a + q[0], 0) / b.p.length, b.p.reduce((a, q) => a + q[1], 0) / b.p.length]; if (b.rows.length) s.own++; });
  for (let r = 0; r < 2; r++) { const add = [];
    B.forEach((b, i) => { if (b.rows.length) return; const near = new Set(); for (const q of b.p.concat([b.c])) (grid.get(cell(q[0], q[1])) || []).forEach(k => k !== i && B[k].rows.length && near.add(k)); let best = -1, bs = 0;
      for (const k of near) { const o = B[k], hold = pip(o.p, b.c[0], b.c[1]) || pip(b.p, o.c[0], o.c[1]), touch = b.p.some(q => dist(o.p, q[0], q[1]) < 1.5) || o.p.some(q => dist(b.p, q[0], q[1]) < 1.5), same = Math.abs(o.h - b.h) <= 3 && b.h >= 25;
        const sc = hold ? 3 : touch && (b.base > 0 || o.base > 0) ? 2 : touch && same ? 1 : 0, v = sc && sc * 1000 + (b.h >= 25 && o.rows.some(r => fits(b, r.floors)) ? 5000 : 0) - Math.abs(o.h - b.h); if (sc && v > bs) { bs = v; best = k; } }
      if (best >= 0) add.push([b, B[best].rows]); });
    add.forEach(([b, l]) => { b.rows = l; s.adopted++; }); }
  for (const b of B) { b.year = b.era = b.use = b.floors = 0; if (!b.rows.length) continue;
    // floors: the most any row gives that fits the drawn height (a condominium's row counts its own flat, often 1; a few rows hold an area by mistake)
    const given = b.rows.map(r => r.floors).filter(v => v > 0), ok = given.filter(v => fits(b, v)); if (ok.length) b.floors = Math.max(...ok); else if (given.length) s.badFloors++;
    // the year and the use: the commonest, the earlier of two as common. Over 40 m only of rows that are the building's own: where any row's floors fit, those that come near
    // the most (not a shop's at its foot); where none does, all but the ones with far too few floors for it (what stood there before, or stands at its foot), which a flat's
    // own count in a building of many homes is not
    const homes = b.rows.length > 20, l = b.h < 40 ? b.rows : b.floors ? b.rows.filter(r => fits(b, r.floors) && r.floors >= b.floors * 0.7) : b.rows.filter(r => !r.floors || b.h / r.floors <= 8 || (homes && r.use === 3)); if (!l.length) { s.other++; continue; }
    const ys = l.map(r => r.year).filter(y => y >= OLDEST && y <= THIS_YEAR && Number.isInteger(y));
    if (ys.length) { const y = commonest(ys, (p, q) => p - q); if (new Set(ys.map(eraOf)).size > 1) s.mixed++; if (impossible(b, y)) s.badYear++; else { b.year = y; b.era = eraOf(y); } }
    b.use = commonest(l.map(r => r.use)); }
  return s;
}

// ---------- packing ----------
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', pack = B => B.map(b => A64[b.era * 8 + b.use] + A64[b.floors]).join('');
const count = (l, f, names) => { const m = {}; l.forEach(b => { const k = names[f(b)]; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).sort((p, q) => names.indexOf(p) - names.indexOf(q)).map(k => `${k} ${m[k]}`).join(', '); };

(async () => {
  const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/buildings.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'buildings.js' });   // (the repository's own file)
  const areas = [], credits = new Map();
  for (const a of AREAS) {
    const fa = win.M3D.buildingData.areas.find(x => x.name === a.name); if (!fa) throw new Error('no outlines for ' + a.name);
    const src = SOURCES[a.source], { rows, read, year } = await src.rows(a), B = outlines(fa), s = join(B, rows, fa.origin); credits.set(src.credit, (credits.get(src.credit) || []).concat(`${a.name}, roll year ${year}`));
    areas.push({ name: a.name, count: B.length, len: fa.data.length, data: pack(B) });
    const cover = l => `${l.length} outlines: ${l.filter(b => b.rows.length).length} with a record, ${l.filter(b => b.era).length} with an age, ${l.filter(b => b.floors).length} with a floor count`;
    console.log(`${a.name}: roll year ${year}, ${read} rows read, ${s.points} with a point (${s.inside} in an outline, ${s.near} within ${NEAR} m of one, ${s.out} in none)`);
    console.log(`  all        ${cover(B)} (${s.own} by a point of their own, ${s.adopted} from the piece they stand on)`); for (const h of [40, 100]) console.log(`  ${h} m up   ${cover(B.filter(b => b.h >= h))}`);
    console.log(`  not believed: ${s.badYear} years, ${s.badFloors} floor counts, ${s.other} records of far too low a building; rows of more than one age: ${s.mixed}; over 20 rows: ${B.filter(b => b.rows.length > 20).length}`);
    console.log(`  age: ${count(B, b => b.era, ERAS)}\n  use: ${count(B, b => b.use, USES)}`);
  }
  const out = '// Generated by tools/era3d.js (do not edit by hand): how old each real building is, how many floors it has and what it is for, for js/map3d/real.js.\n'
    + [...credits].map(([c, l]) => `// From ${c}: ${l.join('; ')}.\n`).join('')
    + '// Joined to the outlines of js/map3d/buildings.js by where they stand; no address, name or value is kept. Two characters an outline, in the order of the\n'
    + '// area\'s outlines, each a number by its place in A-Z a-z 0-9 - _ : first age * 8 + use (age 0 not known, 1 to 1929, 2 to 1959, 3 to 1984, 4 since; use 0 not known,\n'
    + '// 1 office, 2 shops, 3 homes, 4 hotel, 5 industry, 6 civic), then the floors (0 not known). len: the length of the outlines\' own data, so a list made for other\n'
    + '// outlines is left unused.\n'
    + 'window.M3D = window.M3D || {}; window.M3D.eraData = ' + JSON.stringify({ areas }) + ';\n';
  fs.writeFileSync(path.join(root, 'js/map3d/era.js'), out);
  console.log(`requests sent now: ${stats.asked} (${stats.bytes} bytes); pages read from disk: ${stats.fromDisk}`);
  console.log(`js/map3d/era.js: ${out.length} bytes raw, ${zlib.gzipSync(Buffer.from(out), { level: 9 }).length} gzipped`);
})().catch(e => { console.error('era3d: ' + e.message); process.exit(1); });
