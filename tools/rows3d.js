#!/usr/bin/env node
// Makes js/map3d/rowdata.js: San Francisco's houses in the rows they stand in, for the 3D map (js/map3d/fabric.js): how wide, deep and tall they are, how old, which are flats or
// apartment houses, which small ones stand behind, and which ground is industrial. From public city records.
//
//   node tools/rows3d.js --fetch <dir>     the first run: asks for the pages <dir> does not have yet
//   node tools/rows3d.js --raw <dir>       from the pages in <dir> alone: no request is ever sent, and a missing page stops the run
//
// <dir>: where the records' pages live (<dir>/<source>/<page>.json). With --fetch a page is asked for only when its file is missing (delete the folder to ask again).
// The answers are treated as untrusted data: size limit, JSON only, type checks on every
// field used, nothing in them is ever run. One request at a time, more than half a second apart; the run stops at the first refusal, and the next one
// goes on from there. Keep the folder outside the repository (the roll's pages hold parcel numbers): only the packed letters below go in: up to eight houses that touch and are
// alike as one plain box with their middle width, depth and height and the age they are of, a larger building as a box of its own (or a few, where it is an L or a U), and whether a house has a light well, a narrower back or a corner; no outline, no address, no parcel, no owner.
//
// Steps: read (outlines, industrial parcels, the assessor's roll) -> today (what was built and pulled down since the outlines were drawn in 2010) -> rowsOf (the street each building stands on,
// the houses that touch and are alike joined) -> apart (no box through another, none in a street) -> lines (packed) -> proof (unpacked again as the map does it, and checked).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), https = require('https');
const root = path.join(__dirname, '..');

// Which boxes the map leaves out, and which it draws as something else: lists of places in fabric.js rowRuns, by chunk. The City's footprints hold everything with a roof, so they also hold what is no house: a park's sheds and
// clubhouses, and the landmarks themselves (the Palace of Fine Arts' own columns and hall, the de Young, the shells of Saint Mary's, the Painted Ladies), which the map has models of; as rows they came out as flats on a lawn or in front
// of a landmark. What is looked at is a whole building: the boxes it was packed in go or stay together (whole, below), by the share of all of them that is in a park of js/map3d/parkdata.js. In a park: CLEAR of it or more (less is a house
// of the street beside it, over the park's drawn edge). Of those, one of CIVIC square metres or more is a real public building, a recreation centre or a clubhouse: civic, drawn plain; a smaller one is a shed: clear, not drawn.
// held: a landmark's own walls (GROUND), and what stands there that is no building: not drawn, and trees keep off it as off any box. ladies: the houses of the Painted Ladies' block, not drawn while its model is (js/map3d/icons-sf.js).
// Kept as they are in a park: the army's old posts, the homes in the Mount Sutro reserve (KEEP) and the Navy's quarters and halls on Treasure Island and Yerba Buena (ISLES), real buildings of the kind the rows draw, where they stand
const CLEAR = 0.4, CIVIC = 150, KEEP = /Presidio|Fort Mason|Fort Point|National Cemetery|Mount Sutro/, ISLES = [-122.379, 37.803, -122.355, 37.835];
// (a point, degrees its frame is turned, and from there metres east from and to, south from and to: the Palace, the cathedral, the pagoda, the de Young, the Academy of Sciences, the Conservatory, the Dutch and the Murphy windmill, the two
// round reservoirs and the water tower in McLaren Park; last the Painted Ladies' block, whose model draws all its houses)
const GROUND = [[-122.44836, 37.80292, 0, -130, 50, -115, 115], [-122.4256, 37.7845, 9, -55, 90, -50, 45], [-122.43, 37.7852, 9, -30, 30, -30, 30], [-122.46869, 37.771485, 0, -45, 45, -45, 45], [-122.46598, 37.769715, 0, -45, 45, -45, 45],
  [-122.4602, 37.7726, 0, -37, 40, -16, 16], [-122.50942, 37.77043, 0, -12, 12, -12, 12], [-122.50869, 37.76499, 0, -10, 10, -10, 10], [-122.419105, 37.718115, 0, -30, 30, -40, 40], [-122.42421, 37.72315, 0, -10, 10, -10, 10], [-122.43298, 37.776127, 9, 18.5, 74, -32, 41.5]];
// The boxes that are one building: those that go on in the one before (more), and larger ones (industry, large, in grounds) as tall, of one age and one direction, less than 2.5 m apart. Each list: boxes of all
function whole(all) {
  const up = all.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, near = new Map(); all.forEach((r, i) => { if (r.more) up[top(i)] = top(i - 1); });
  all.forEach((r, i) => { if (r.kind < INDUSTRY) return; const R = Math.hypot(r.w, r.dp) / 2 + 0.03; for (let a = Math.floor(r.X - R); a <= r.X + R; a++) for (let b = Math.floor(r.Z - R); b <= r.Z + R; b++) { const k = a * 65536 + b, l = near.get(k); if (!l) { near.set(k, [i]); continue; }
    for (const j of l) { const q = all[j]; if (q.kind !== r.kind || q.h !== r.h || q.age !== r.age || Math.abs(Math.sin(2 * (q.turn - r.turn))) > 0.02 || top(i) === top(j)) continue; let gap = -1;
      for (const o of [q, r]) for (const [u, v] of [[o.c, -o.t], [o.t, o.c]]) { const reach = p => Math.abs(p.c * u - p.t * v) * p.dp / 2 + Math.abs(p.t * u + p.c * v) * p.w / 2; gap = Math.max(gap, Math.abs((q.X - r.X) * u + (q.Z - r.Z) * v) - reach(q) - reach(r)); }
      if (gap * U < 2.5) up[top(i)] = top(j); } l.push(i); } });
  const by = new Map(); all.forEach((r, i) => { const k = top(i); if (by.has(k)) by.get(k).push(r); else by.set(k, [r]); }); return [...by.values()];
}
// civic holds two numbers to a box, its place and its look: 0 to 2 the wall's shade (js/map3d/fabric.js), and 3 more for a hipped roof of grey tile, 6 of dull red; under 3 a flat one (a building of more than one box, or more than 22 m deep)
function cleared(win) {
  const proj = p => win.Geom.proj(p), bounds = p => { const X = p.map(v => v[0]), Z = p.map(v => v[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; };
  const PD = win.M3D.parkData, A = PD.areas[0], o = A.origin, kx = 1 / (111320 * Math.cos(o[1] * Math.PI / 180)), s = Buffer.from(A.data, 'base64'), parks = []; let i = 0, px = 0, py = 0;
  const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { uv(); const name = PD.names[uv()] || '', ha = uv() / 10, n = uv(), p = []; let x = px, y = py; for (let k = 0; k < n; k++) { x += sv(); y += sv(); if (!k) { px = x; py = y; } p.push(proj([o[0] + x * kx, o[1] + y / 111320])); } parks.push({ p, name, ha, bb: bounds(p), keep: KEEP.test(name) }); }
  const ground = GROUND.map(([lon, lat, a, ...q]) => ({ at: proj([lon, lat]), c: Math.cos(a * Math.PI / 180), s: Math.sin(a * Math.PI / 180), q })), [w, n0] = proj([ISLES[0], ISLES[3]]), [e0, s0] = proj([ISLES[2], ISLES[1]]);
  const out = { clear: {}, held: {}, ladies: {}, civic: {} }, count = { shed: 0, held: 0, ladies: 0, civic: 0, buildings: 0, kept: 0, isles: 0 }, names = [], all = [];
  for (const k of Object.keys(win.M3D.rowData.at)) win.M3D.fabric.rowRuns(Math.floor(k / 65536), k % 65536).forEach((r, at) => { const c = Math.cos(r.turn), t = Math.sin(r.turn); all.push({ ...r, k, at, c, t, X: r.x - c * r.dp / 2, Z: r.z + t * r.dp / 2 }); });
  const put = (l, r, ...v) => (out[l][r.k] = out[l][r.k] || []).push(r.at, ...v);
  for (const b of whole(all)) {
    const rest = b.filter(r => { const j = ground.findIndex(g => { const x = (r.X - g.at[0]) * U, z = (r.Z - g.at[1]) * U, e = x * g.c - z * g.s, d = x * g.s + z * g.c; return e > g.q[0] && e < g.q[1] && d > g.q[2] && d < g.q[3]; }), l = j < 0 ? '' : j === GROUND.length - 1 ? 'ladies' : 'held'; if (l) { put(l, r); count[l]++; } return !l; }); if (!rest.length) continue;
    const area = rest.reduce((v, r) => v + r.w * r.dp, 0), of = new Map(); let inn = 0, keep = 0;
    for (const r of rest) { const R = Math.hypot(r.w, r.dp) / 2, l = parks.filter(p => p.bb[0] < r.X + R && p.bb[2] > r.X - R && p.bb[1] < r.Z + R && p.bb[3] > r.Z - R), m = r.w * r.dp / area / 64; if (l.length) for (let a = 0; a < 64; a++) { const u = ((a % 8 + 0.5) / 8 - 0.5) * r.dp, v = ((Math.floor(a / 8) + 0.5) / 8 - 0.5) * r.w, h = l.filter(p => inside(p.p, r.X + u * r.c + v * r.t, r.Z - u * r.t + v * r.c)); if (h.length) inn += m; if (h.some(p => p.keep)) keep += m; for (const p of h) of.set(p, (of.get(p) || 0) + m); } }
    if (inn < CLEAR - 1e-9) continue; const { X, Z } = rest[0]; if (keep >= CLEAR - 1e-9) { count.kept += rest.length; continue; } if (X > w && X < e0 && Z > n0 && Z < s0) { count.isles += rest.length; continue; }
    if (area * U * U < CIVIC) { for (const r of rest) put('clear', r); count.shed += rest.length; continue; }
    const v = Math.abs(Math.round(X * 1000) * 7 + Math.round(Z * 1000) * 13), look = v % 3 + (rest.length > 1 || Math.min(rest[0].w, rest[0].dp) * U > 22 ? 0 : v % 5 < 2 ? 6 : 3); for (const r of rest) put('civic', r, look); count.civic += rest.length; count.buildings++;
    const p = [...of].sort((a, c) => c[1] - a[1] || a[0].ha - c[0].ha)[0][0]; names.push([p.name || 'a park without a name', Math.round(area * U * U), X, Z]);
  }
  return { out, count, names };
}
// (the last lines of rowdata.js; tools/rowclear-test.cjs makes them again from the files alone)
const LISTS = '// What the map leaves out or draws as something else, by chunk, as the boxes come out of rowRuns (tools/rows3d.js cleared). clear: a park\'s sheds. held: a landmark\'s own walls, not drawn, but trees keep off them. ladies: the Painted Ladies\' block,\n// not drawn while its model is. civic: a park\'s real public buildings, drawn plain: a box and its look, in turn.\n';
const listed = out => LISTS + 'Object.assign(window.M3D.rowData, ' + JSON.stringify(out) + ');\n';

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const RAW = arg('--raw') || arg('--fetch'), ASK = !args.includes('--raw');   // (ASK: a missing page may be asked for)
if (!RAW && require.main === module) { console.error('usage: node tools/rows3d.js --raw <dir> (no network) | --fetch <dir> (asks for the pages it does not have)'); process.exit(2); }

// ---------- fetching (each page once, kept on disk) ----------
const MAX_BODY = 80 << 20, stats = { asked: 0, bytes: 0, fromDisk: 0 };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 180000, headers: { 'User-Agent': 'map-data-fetch/1.0', Accept: 'application/json' } }, res => {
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
  if (!ASK) throw new Error(`${file} is missing, and --raw sends no request: put the file there, or run with --fetch ${RAW} to ask data.sf.gov for it`);
  if (stats.asked) await sleep(600);   // be polite between requests
  stats.asked++;
  const r = await get(url); stats.bytes += r.body.length;
  if (r.status !== 200 || !/json/.test(r.type)) throw new Error(`refused: HTTP ${r.status} ${r.type} ${r.body.toString('utf8', 0, 160).replace(/\s+/g, ' ')}`);
  const j = listOf(r.body);   // throws before anything is saved
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.part', r.body); fs.renameSync(file + '.part', file);
  console.log(`  fetched ${path.basename(file)}: ${j.length} rows, ${r.body.length} bytes`);
  return j;
}
// a table of data.sf.gov, a page at a time; each row to take; least: with fewer rows than this the answer is not the whole table, and nothing is written
async function table(name, id, select, where, size, least, take) {
  for (let k = 0, n = 0; ; k++) { if (k > 60) throw new Error('too many pages');
    const l = await page(path.join(RAW, name, String(k).padStart(3, '0') + '.json'), `https://data.sf.gov/resource/${id}.json?` + new URLSearchParams({ $select: select, ...(where ? { $where: where } : {}), $order: ':id', $limit: size, $offset: n }));
    for (const r of l) take(r || {}); n += l.length; if (l.length < size) { if (n < least) throw new Error(`${name}: only ${n} rows, at least ${least} expected (delete ${path.join(RAW, name)} and ask again)`); return n; } }
}

// ---------- the numbers ----------
const isNum = v => typeof v === 'number' && Number.isFinite(v), num = v => { const n = isNum(v) ? v : typeof v === 'string' && /^\s*\d{1,9}(\.\d{1,20})?\s*$/.test(v) ? Number(v) : 0; return n > 0 ? n : 0; };
const CITY = [-122.53, 37.69, -122.34, 37.85], inCity = q => Array.isArray(q) && isNum(q[0]) && isNum(q[1]) && q[0] > CITY[0] && q[0] < CITY[2] && q[1] > CITY[1] && q[1] < CITY[3];   // (a point outside San Francisco is a mistake: a shape with one is left out)
const ringOk = r => Array.isArray(r) && r.length >= 4 && r.length < 50000 && r.every(inCity), str = v => typeof v === 'string' ? v.slice(0, 80) : '';
const polysOf = g => g && g.type === 'MultiPolygon' && Array.isArray(g.coordinates) ? g.coordinates.filter(p => Array.isArray(p) && ringOk(p[0])).map(p => p[0]) : [];   // (outer rings)
const at = (l, p) => { const a = l.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
const HOUSE_W = 12, HOUSE_D = 35, HOUSE_H = 15, LEAST = 40, SPLIT = [9, 7, 12, 0.3, 0.6, 1.05], TALLER = 4, CLOSE = 0.0115;       // metres: a house is no wider along its street, no deeper and no taller; an outline under LEAST square metres is a shed or a porch, not counted; how unlike in depth, height and width houses are that do not share a box, what another age counts for, by how unlike the houses of the two look (KIN: the same kind of house; two kinds later than 1920; one of them a Victorian or an Edwardian), all against 1 for one more box (rowsOf); TALLER: neighbours further apart in height than this never share one; CLOSE (map units, 1.6 m): a gap no wider than this, a side passage, closes
// An outline as the narrowest rectangle round it: its middle, its short side w, its long side d, how the short side is turned (degrees from east, up to 180)
function boxOf(r) {
  const la = r[0][1], kx = 111320 * Math.cos(la * Math.PI / 180), P = r.map(q => [(q[0] - r[0][0]) * kx, (q[1] - la) * 111320]); let A = 0;
  for (let i = 0; i + 1 < P.length; i++) A += P[i][0] * P[i + 1][1] - P[i + 1][0] * P[i][1]; A = Math.abs(A / 2); if (A < LEAST) return null; let b = null;
  for (let a = 0; a < 90; a++) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of P) { const X = x * c + y * s, Y = y * c - x * s; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const w = x1 - x0, d = y1 - y0; if (b && w * d >= b.m) continue; const X = (x0 + x1) / 2, Y = (y0 + y1) / 2; b = { m: w * d, w: Math.min(w, d), d: Math.max(w, d), a: w < d ? a : a + 90, lon: r[0][0] + (X * c - Y * s) / kx, lat: la + (X * s + Y * c) / 111320, area: A }; }
  return b;
}
// An outline that fills little of its box (an L, a U, a building round a court): the few boxes that fill it, along the same two directions, the largest first; null where its one box will do
const PART = 500, FILLED = 0.74;   // (square metres; the share of its box)
function partsOf(ring, b) {
  if (b.area < PART || b.area > b.w * b.d * FILLED) return null;
  const la = b.lat, kx = 111320 * Math.cos(la * Math.PI / 180), c = Math.cos(b.a * Math.PI / 180), s = Math.sin(b.a * Math.PI / 180), P = ring.map(q => { const x = (q[0] - b.lon) * kx, y = (q[1] - la) * 111320; return [x * c + y * s, y * c - x * s]; });
  const m = Math.max(1.5, Math.sqrt(b.w * b.d) / 60), nx = Math.max(2, Math.round(b.w / m)), ny = Math.max(2, Math.round(b.d / m)), mx = b.w / nx, my = b.d / ny, on = []; let left = 0;
  for (let j = 0; j < ny; j++) { on.push(new Uint8Array(nx)); for (let i = 0; i < nx; i++) if (inside(P, (i + 0.5) * mx - b.w / 2, (j + 0.5) * my - b.d / 2)) { on[j][i] = 1; left++; } }
  const all = left, out = [];
  while (out.length < 6 && left > all * 0.08) { let best = null, low = 0; const up = new Uint16Array(nx);   // (the largest rectangle of cells still to be covered)
    for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) up[i] = on[j][i] ? up[i] + 1 : 0; for (let i = 0; i < nx; i++) { let h = up[i]; for (let k = i; k < nx && h; k++) { h = Math.min(h, up[k]); if (h * (k - i + 1) > low) { low = h * (k - i + 1); best = [i, j - h + 1, k + 1, j + 1]; } } } }
    if (!best) break; const [i0, j0, i1, j1] = best; for (let j = j0; j < j1; j++) on[j].fill(0, i0, i1); left -= low;
    const w = (i1 - i0) * mx, d = (j1 - j0) * my; if (Math.min(w, d) < 4.5 || w * d < LEAST) continue; const X = (i0 + i1) / 2 * mx - b.w / 2, Y = (j0 + j1) / 2 * my - b.d / 2;
    out.push({ lon: b.lon + (X * c - Y * s) / kx, lat: la + (X * s + Y * c) / 111320, w: Math.min(w, d), d: Math.max(w, d), a: w < d ? b.a : (b.a + 90) % 180, area: w * d, part: true }); }
  return out.length > 1 ? out : null;
}

// The map's own: its projection (data/geo.js, js/geom.js), its streets (js/map3d/garden-worker.js, js/map3d/avenues.js: tools/garden3d makes both) and the
// core where every building is drawn from its outline (js/map3d/buildings.js, tools/buildings3d.js CORE), which needs no rows
const U = 142.75, NARROW = 6, KERB = [0, 0, 0.098, 0.084, 0.078, 0.073, 0.050], SIDE = [0, 0, 0.094, 0.0755, 0.0695, 0.0635, 0.042], PAINTED = [0, 0, 0.091, 0.0725, 0.0665, 0.0605, 0.0385];   // metres in a map unit; how near the middle of a street a front may stand, by the street's class: the painted road (tools/garden3d/paint.js, wider than life) and room for front steps; and how near a side or a back wall may, clear of the painted road alone; and half that road. NARROW: a small street whose houses stand closer than its painted width leaves room for, most of them within NEAR of its middle (narrowed): the map paints it narrower
const NEAR = 0.0665;
const CORE = [-122.4245, 37.7655, -122.3855, 37.8115];
const CS = 12;     // map units: a chunk of the map's houses (js/map3d/fabric.js)
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const pack = (v, n) => { let s = ''; for (let k = n - 1; k >= 0; k--) s += A64[Math.floor(v / 64 ** k) % 64]; return s; };
// What a box is. HOME: up to 8 houses that touch; WIDE: flats, an apartment house, a corner shop: one building wider or deeper than a house; SMALL: one that stands behind another (a rear
// cottage); INDUSTRY; LARGE: a school, a hospital, a market
// (and shops with homes over them); GROUNDS: a building that stands on no street, in the grounds of a base, a school, a hospital, a housing estate, whatever its size: a box of its own
const HOME = 0, WIDE = 1, SMALL = 2, INDUSTRY = 3, LARGE = 4, GROUNDS = 5, MOST = 8;
// The age a house's looks go by: Victorian (to 1900), Edwardian (1901 to 1920), the stucco houses of the 1920s to the 1940s, the plain boxes of the 1950s, the 1960s to 2009, since 2010
const ageOf = y => y <= 1900 ? 0 : y <= 1920 ? 1 : y < 1950 ? 2 : y < 1960 ? 3 : y < 2010 ? 4 : 5, KIN = [0, 0, 1, 2, 2, 3], DETACHED = 6;   // (6: of the 1920s to 1940s and standing apart: a pitched roof)

function streets(win, wide) {
  const g = win.M3D.garden, a = win.M3D.avenues, b = Buffer.from(fs.readFileSync(path.join(root, 'js/map3d/garden-worker.js'), 'utf8').split('bytes=atob("')[1].split('"')[0], 'base64'), S = [];
  for (let n = 0; n + 9 <= b.length; n += 9) { const r = e => b.readUInt16LE(n + e) / g.unit; S.push([g.left + r(0), g.top + r(2), g.left + r(4), g.top + r(6), b[n + 8]]); }
  S.small = S.length; for (const q of a.quads) { const p = q.slice(0, 8).map((v, i) => v / 1e4 + (i % 2 ? a.top : a.left)); if (q[8] & 1) S.push([p[0], p[1], p[2], p[3], 2]); if (q[8] & 2) S.push([p[4], p[5], p[6], p[7], 2]); }   // (19th Avenue and Park Presidio: the worker's list leaves them out)
  const near2 = S.filter(s => s[4] === 2), close = (x, z) => near2.some(([a, b, c, d]) => { const L = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / L)); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 0.15; });
  for (const l of wide) for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, d] = l[i]; if (!close((a + c) / 2, (b + d) / 2)) S.push([a, b, c, d, 2]); }   // (the other state roads, Lombard Street and Van Ness Avenue among them: the map draws them as roads of their own)
  // from corner to corner, each a few straight pieces (as tools/garden3d/lots.cjs cuts them)
  const ids = new Map(), P = [], adj = [], E = [], seen = new Set(), out = [];
  const node = (x, z) => { const k = Math.round(x * 500) + ',' + Math.round(z * 500); let i = ids.get(k); if (i === undefined) { ids.set(k, i = P.length); P.push([x, z]); adj.push([]); } return i; };
  for (const s of S) { const i = node(s[0], s[1]), j = node(s[2], s[3]), k = Math.min(i, j) + '_' + Math.max(i, j); if (i === j || seen.has(k)) continue; seen.add(k); adj[i].push(E.length); adj[j].push(E.length); E.push([i, j, s[4]]); }
  let run = 0;   // (run: which street, from corner to corner, a piece is of)
  const cut = (L, type, i, j) => { const [x, z] = L[i], dx = L[j][0] - x, dz = L[j][1] - z, len = Math.hypot(dx, dz); let at = 0, far = 0.023;
    for (let k = i + 1; k < j; k++) { const t = Math.max(0, Math.min(1, ((L[k][0] - x) * dx + (L[k][1] - z) * dz) / (len * len || 1))), d = Math.hypot(L[k][0] - x - dx * t, L[k][1] - z - dz * t); if (d > far) { far = d; at = k; } }
    if (at) { cut(L, type, i, at); cut(L, type, at, j); } else if (len > 0.05) out.push({ x, z, dx: dx / len, dz: dz / len, len, type, run, sides: [[], []] }); };
  const used = new Uint8Array(E.length);
  for (const ends of [true, false]) for (let n0 = 0; n0 < P.length; n0++) if (!ends || adj[n0].length !== 2) for (const e0 of adj[n0]) { if (used[e0]) continue; const L = [P[n0]]; let e = e0, n = n0, type = 9;
    for (;;) { used[e] = 1; type = Math.min(type, E[e][2]); n = E[e][0] === n ? E[e][1] : E[e][0]; L.push(P[n]); if (adj[n].length !== 2) break; e = adj[n][0] === e ? adj[n][1] : adj[n][0]; if (used[e]) break; } cut(L, type, 0, L.length - 1); run++; }
  out.small = S.slice(0, S.small); return out;
}
// things by the square they stand in: put(x0, z0, x1, z1, thing), get(x0, z0, x1, z1): what may lie there
function index(size) { const M = new Map(), each = (x0, z0, x1, z1, f) => { for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++) for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++) f(i * 65536 + j); };
  return { put: (a, b, c, d, o) => each(a, b, c, d, k => { if (!M.has(k)) M.set(k, []); M.get(k).push(o); }), get: (a, b, c, d) => { const s = new Set(); each(a, b, c, d, k => { for (const o of M.get(k) || []) s.add(o); }); return s; } }; }

// Which street a building stands on: the side of the nearest straight piece its front lies along, narrow houses with their narrow side to it. { c: the piece, side, al: its middle along it,
// f: its front from the street's middle, w: its width along the street, d: its depth }; far: how far back it may stand
function facing(b, near, far) {
  let best = null, low = 1e9; const w = b.w / U, d = b.d / U, ux = Math.cos(b.a * Math.PI / 180), uz = -Math.sin(b.a * Math.PI / 180);
  for (const c of near.get(b.x, b.z, b.x, b.z)) { const rx = b.x - c.x, rz = b.z - c.z, al = rx * c.dx + rz * c.dz, pe = rz * c.dx - rx * c.dz, cs = Math.abs(ux * c.dx + uz * c.dz), sn = Math.abs(ux * c.dz - uz * c.dx), hd = (sn * w + cs * d) / 2, f = Math.abs(pe) - hd, past = Math.max(0, -al, al - c.len);
    if (f < 0.02 || f > far || past > 0.12) continue; const s = f + Math.min(cs, sn) * 0.1 + (sn > cs && d > w * 1.25 ? 0.05 : 0) + past * 0.5; if (s < low) { low = s; best = { c, side: pe > 0 ? 1 : 0, b, al, f, w: (sn > cs ? d : w), d: (sn > cs ? w : d) }; } }
  return best;
}
const reach = S => { const near = index(0.5); for (const c of S) for (let t = 0; ; t += 0.4) { const u = Math.min(t, c.len), x = c.x + c.dx * u, z = c.z + c.dz * u; near.put(x - 0.45, z - 0.45, x + 0.45, z + 0.45, c); if (t >= c.len) break; } return near; };
const inside = (p, x, z) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; };

// A corner has nothing beside it: a row keeps the mark only at an end where no other building stands within 4 m of its front half (a street that ends there, or one crossing behind a neighbour, is no corner)
const opened = rows => { const near = index(0.5); for (const r of rows) { const x = r.x + r.nx * r.dp / 2, z = r.z + r.nz * r.dp / 2, R = Math.hypot(r.len, r.dp) / 2; near.put(x - R, z - R, x + R, z + R, { r, x, z }); }
  for (const r of rows) for (const e of [1, 2]) if (r.corner & e) { const u = (r.len / 2 + 0.028) * (e === 1 ? -1 : 1); if ([0.03, r.dp * 0.25, r.dp * 0.5].some(d => { const x = r.x + r.tx * u + r.nx * d, z = r.z + r.tz * u + r.nz * d; return [...near.get(x, z, x, z)].some(q => q.r !== r && Math.abs((x - q.x) * q.r.tx + (z - q.z) * q.r.tz) < q.r.len / 2 && Math.abs((x - q.x) * q.r.nx + (z - q.z) * q.r.nz) < q.r.dp / 2); })) r.corner &= ~e; }
  return rows; };

// Where the map plants no tree: lane 1 where one before the front would stand on the painted road (a front pushed close by a corner or a bend), 2 where a street runs through the yards behind, or past an end of them
const planted = (rows, near) => { const on = (x, z, more) => [...near.get(x - 0.1, z - 0.1, x + 0.1, z + 0.1)].some(q => { const a = Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz)); return Math.hypot(x - q.x - q.dx * a, z - q.z - q.dz * a) < PAINTED[q.type] + more; });
  for (const r of rows) { const k = Math.max(1, Math.ceil(r.len / 0.05)), any = (d, more, f) => { for (let i = 0; i <= k; i++) { const u = (i / k - 0.5) * r.len * f; if (on(r.x + r.tx * u + r.nx * d, r.z + r.tz * u + r.nz * d, more)) return true; } return false; };
    r.lane = (any(-0.0135, -0.003, 1) ? 1 : 0) + ([0.045, 0.0875, 0.13].some(d => any(r.dp + d, -0.004, 1)) ? 2 : 0); } return rows; };

// The small streets narrower in life than the map paints them (NARROW): from corner to corner, where the middle one of the fronts along it stands nearer than NEAR; one the whole block of whose houses
// stands as near as the painted road's own edge is what the City calls a lane. Told to the map by their number in its own list (js/map3d/garden-worker.js): six to a letter
function narrowed(S, near) {
  const by = new Map(); for (const c of S) if (c.type === 5) { if (!by.has(c.run)) by.set(c.run, { f: [], c: [] }); const q = by.get(c.run); q.c.push(c); for (const l of c.sides) for (const o of l) if (o.b.area > 60) q.f.push(o.f); }
  let n = 0; for (const q of by.values()) if (q.f.length > 3 && at(q.f, 0.5) < NEAR) { for (const c of q.c) c.type = NARROW; n++; }
  let s = '', v = 0; S.small.forEach((q, i) => { let on = 0; if (q[4] === 5) { const x = (q[0] + q[2]) / 2, z = (q[1] + q[3]) / 2; let low = 0.03; for (const c of near.get(x, z, x, z)) { const t = Math.max(0, Math.min(c.len, (x - c.x) * c.dx + (z - c.z) * c.dz)), d = Math.hypot(x - c.x - c.dx * t, z - c.z - c.dz * t); if (d < low) { low = d; on = c.type === NARROW ? 1 : 0; } } } v |= on << (i % 6); if (i % 6 === 5 || i === S.small.length - 1) { s += A64[v]; v = 0; } });
  return { n, list: s.replace(/A+$/, '') };
}

// The streets of Treasure Island and Yerba Buena, which the map's own list of streets leaves out (js/map3d/garden-worker.js: the City keeps them in a layer of their own), as that list has its streets, nine numbers
// to a piece: [x, z, x, z in steps of the map's unit, two bytes each, the class], in base64 with this file's 64 letters. A piece that runs through a building here is left out: one or the other is of another year
function islands(win, list, boxes) {
  const g = win.M3D.garden, at = index(0.5), out = []; let left = 0; for (const r of boxes) at.put(...r.bb, r);
  for (const l of list) for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, d] = l[i], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 0.015)), q = [a - g.left, b - g.top, c - g.left, d - g.top].map(v => Math.round(v * g.unit)); if (q.some(v => v < 0 || v > 65535) || (q[0] === q[2] && q[1] === q[3])) continue;
    let hit = false; for (let k = 0; k <= n && !hit; k++) { const x = a + (c - a) * k / n, z = b + (d - b) * k / n; hit = [...at.get(x - 0.03, z - 0.03, x + 0.03, z + 0.03)].some(r => { const X = x - r.X, Z = z - r.Z; return Math.abs(X * r.c - Z * r.s) < r.dp / 2 + 0.02 && Math.abs(X * r.s + Z * r.c) < r.w / 2 + 0.02; }); }
    if (hit) { left++; continue; } const e = Buffer.alloc(9); q.forEach((v, k) => e.writeUInt16LE(v, k * 2)); e[8] = 5; out.push(e); }
  return { n: out.length, left, text: Buffer.concat(out).toString('base64url') };
}

// The outlines are of 2010. Today's city, from the roll: a building the roll dates after 2010 stands on its lot in place of what the outlines have there, or where they have nothing, as large as its
// floor area says; and what stood on a lot the roll now calls vacant is gone. lots: { p: the lot's shape on the map, box: as boxOf, year, floors, area (square metres of floors) }
function today(B, lots, points, near) {
  const at = index(0.25), gone = new Set(), made = []; for (const b of B) at.put(b.x, b.z, b.x, b.z, b);
  const n = { added: 0, replaced: 0, kept: 0, vacant: 0, skipped: 0 };
  for (const t of lots) { const X = t.p.map(q => q[0]), Z = t.p.map(q => q[1]), on = [...at.get(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z))].filter(b => inside(t.p, b.x, b.z)), had = on.reduce((s, b) => s + b.area, 0), L = t.box;
    // (its floors where the roll does not say: as many as its area needs on three fifths of the lot)
    let F = t.floors >= 1 && t.floors < 60 ? t.floors : 0; const need = t.area / (L.area * 0.6); if (!F || F < need * 0.6) F = Math.max(1, Math.min(14, Math.ceil(need || 2.5))); F = t.area ? Math.min(F, Math.max(1, Math.ceil(t.area / Math.min(90, L.area * 0.35)))) : Math.min(F, 4);   // (and never more than its area fills on the least ground a building has here: a slip of the pen in the roll is no tower)
    let E = t.area ? t.area / F / 0.88 : L.area * 0.55; E = Math.max(Math.min(E, L.area * 0.92), Math.min(L.area * 0.35, 90)); const h = F * 3.05 + (F > 4 ? 1.5 : 0.6);
    if (L.area > 30000 || E < LEAST) { n.skipped++; continue; }
    if (had > L.area * 0.12) { const H = on.reduce((s, b) => s + b.h * b.area, 0) / had; if (t.year < 2011 || (Math.abs(had - E) < 0.35 * Math.max(had, E) && Math.abs(H - h) < 0.35 * Math.max(H, h))) { n.kept++; for (const b of on) b.year = t.year; continue; } }
    const o = facing({ ...L, x: t.x, z: t.z }, near, 0.3); if (!o) { n.skipped++; continue; }   // (its lot's box, turned to its street)
    const lw = o.w * U, ld = o.d * U; let w = lw < 16 ? lw : lw * 0.94, d = E / w; if (d > ld * 0.94) d = ld * 0.94; if (d < Math.min(9, ld * 0.8)) { d = Math.min(9, ld * 0.8); w = Math.min(w, E / d); }
    for (const b of on) gone.add(b); const c = o.c, s = o.side ? 1 : -1, nx = -c.dz * s, nz = c.dx * s, pe = o.f + d / U / 2, turn = Math.atan2(-c.dz, c.dx) * 180 / Math.PI, along = w <= d;
    const x = c.x + c.dx * o.al + nx * pe, z = c.z + c.dz * o.al + nz * pe; made.push({ x, z, w: Math.min(w, d), d: Math.max(w, d), a: ((along ? turn : turn + 90) + 360) % 180, area: w * d, h, year: t.year, core: false }); if (on.length) n.replaced++; else n.added++; }
  const some = index(0.25); for (const r of points) some.put(r.x, r.z, r.x, r.z, r);
  for (const b of B) { if (gone.has(b) || b.core) continue; const r = Math.hypot(b.w, b.d) / 2 / U, c = Math.cos(b.a * Math.PI / 180), s = -Math.sin(b.a * Math.PI / 180), on = [...some.get(b.x - r, b.z - r, b.x + r, b.z + r)].filter(q => { const x = q.x - b.x, z = q.z - b.z; return Math.abs(x * c + z * s) < b.w / 2 / U && Math.abs(-x * s + z * c) < b.d / 2 / U; }); if (on.length && on.every(q => q.vacant)) { gone.add(b); n.vacant++; } }
  return { list: B.filter(b => !gone.has(b)).concat(made), n };
}

// What an outline leaves out of its box, by the way it faces: 1: a light well, a notch in the side between front and back; 2: a wing behind, the back part narrower than the rest; 3: both; 0: neither
function cutOf(b) {
  const o = b.on; if (!o || !b.p || b.area > b.w * b.d * 0.95) return 0; const c = o.c, s = o.side ? 1 : -1, nx = -c.dz * s, nz = c.dx * s, N = 8, M = 16, row = [];
  for (let j = 0; j < M; j++) { const l = []; for (let i = 0; i < N; i++) { const a = o.al + ((i + 0.5) / N - 0.5) * o.w, f = o.f + (j + 0.5) / M * o.d; l.push(inside(b.p, c.x + c.dx * a + nx * f, c.z + c.dz * a + nz * f) ? 1 : 0); } row.push(l); }
  const full = (j0, j1) => { let n = 0; for (let j = j0; j < j1; j++) for (const v of row[j]) n += v; return n / (j1 - j0) / N; }, front = full(1, 5); if (front < 0.8) return 0;
  let well = 1; for (let j = 5; j < 11; j++) well = Math.min(well, full(j, j + 2)); return (well < front - 0.13 && full(11, 13) > well + 0.08 ? 1 : 0) + (full(12, 16) < front - 0.16 ? 2 : 0);
}

// How old each building on a street is: its own lot's row of the roll (the lot's middle lies behind the front, within the building's width). A year of 1900 is the roll's word for "before the records
// were lost" where the houses round about are old, and for "not known" where they are not. What stays unknown takes the age of the nearest one known on its side of the street, else round about
function ages(B, points) {
  const at = index(0.25), seen = index(0.7); for (const r of points) if (r.year) at.put(r.x, r.z, r.x, r.z, r); const on = B.filter(b => b.on && !b.core);
  for (const b of on) { const o = b.on, c = o.c, s = o.side ? 1 : -1; let best = null, low = 1e9; if (b.year) continue;
    for (const r of at.get(b.x - 0.3, b.z - 0.3, b.x + 0.3, b.z + 0.3)) { const rx = r.x - c.x, rz = r.z - c.z, pe = (rz * c.dx - rx * c.dz) * s, al = Math.abs(rx * c.dx + rz * c.dz - o.al); if (al > o.w / 2 + 0.004 || pe < o.f - 0.01 || pe > o.f + 0.3) continue; const m = al + Math.max(0, pe - o.f - o.d) * 0.1; if (m < low) { low = m; best = r; } }
    b.year = best ? best.year : 0; }
  for (const b of on) if (b.year && b.year !== 1900) seen.put(b.x, b.z, b.x, b.z, b); const round = b => [...seen.get(b.x - 0.7, b.z - 0.7, b.x + 0.7, b.z + 0.7)]; let known = 0;
  for (const b of on) if (b.year === 1900) { const l = round(b); if (l.filter(q => q.year <= 1920).length * 2 < l.length) b.year = 0; } for (const b of on) if (b.year) known++;
  for (const b of on) { if (b.year) { b.age = ageOf(b.year); continue; } let best = null, low = 1e9; for (const q of b.on.c.sides[b.on.side]) if (q.b.year && Math.abs(q.al - b.on.al) < low) { low = Math.abs(q.al - b.on.al); best = q.b; } if (!best) for (const q of round(b)) { const d = Math.hypot(q.x - b.x, q.z - b.z); if (d < low) { low = d; best = q; } } b.age = best ? ageOf(best.year) : 2; }
  return { known, of: on.length };
}

// The boxes of one side of one straight piece of a street: { x, z: the middle of the front line; tx, tz along it; nx, nz out of the street; len, dp, h: map units, metres high; n: how many
// houses; kind; age; hs, ds: how far heights and depths spread in it }
function rowsOf(B, S, near) {
  let off = 0, through = 0; const out = [], back = [], med = l => { const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  for (const c of S) c.sides = [[], []];
  for (const b of B) if (b.on) b.on.c.sides[b.on.side].push(b.on); else { off++; if (!b.core) back.push(b); }
  const aged = ages(B, B.points), crossed = (x, z, c) => [...near.get(x, z, x, z)].some(q => q !== c && Math.abs(q.dx * c.dz - q.dz * c.dx) > 0.5 && Math.hypot(x - q.x - q.dx * Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz)), z - q.z - q.dz * Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz))) < KERB[q.type] + 0.05);   // (crossed: another street runs just past this point: a corner)
  const others = (x, z, far, c) => [...near.get(x - far, z - far, x + far, z + far)].filter(q => q !== c), hits = (l, x, z) => l.some(q => { const u = Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz)); return Math.hypot(x - q.x - q.dx * u, z - q.z - q.dz * u) < SIDE[q.type]; });
  const SMALLS = [15.1, 21.4, 14.6], fits = o => [o.w * U, o.d * U, o.b.h].every((v, i) => v < SMALLS[i]);   // (a wide building behind another that is no larger than the scale of the small ones: the rest keep their own)
  const kindOf = o => o.b.ind ? INDUSTRY : o.b.area > 1500 ? LARGE : o.w * U <= HOUSE_W && o.d * U <= HOUSE_D && o.b.h < HOUSE_H ? HOME : WIDE;
  for (const c of S) c.sides.forEach((l, side) => { const sign = side ? 1 : -1, nx = -c.dz * sign, nz = c.dx * sign, k0 = KERB[c.type]; l.sort((p, q) => p.al - q.al || p.f - q.f);
    // those that stand behind another, and the rest in their order: where two overlap a little (a box is wider than its outline) they share the loss, a wider building giving no more than leaves it wider than a house, and a narrow gap (CLOSE) closes
    const front = []; for (const o of l) { o.k = kindOf(o); o.rear = l.some(p => p !== o && p.f < o.f - 0.035 && Math.min(p.al + p.w / 2, o.al + o.w / 2) - Math.max(p.al - p.w / 2, o.al - o.w / 2) > 0.5 * Math.min(o.w, p.w)); if (o.b.core) continue; o.t0 = o.al - o.w / 2; o.t1 = o.al + o.w / 2; if (o.rear) { if (o.k === HOME || (o.k === WIDE && fits(o))) o.k = SMALL; } else front.push(o); }
    for (let i = 1; i < front.length; i++) { const p = front[i - 1], q = front[i], g = q.t0 - p.t1; if (Math.abs(p.f - q.f) < 0.12 && g < CLOSE && g > -0.6 * Math.min(p.w, q.w)) { const spare = e => { const w = e.t1 - e.t0; return e.k === HOME ? w * 0.25 : Math.max(0.0007, w - 0.0865); }, a = spare(p), b = spare(q); p.t1 += g > 0 ? g / 2 : g * a / (a + b); q.t0 = p.t1; q.met = true; } }
    // how far back each front line lies: the side's own middle where a house is within 3 m of it, else its own, by whole steps of 2 m, and never on the pavement
    const line = front.length ? med(front.map(o => o.f)) : 0, stepped = f => k0 + Math.max(0, Math.round((f - k0) / 0.014)) * 0.014; for (const o of l) o.fl = o.rear ? Math.max(k0, o.f) : stepped(Math.abs(o.f - line) < 0.021 ? line : o.f);
    const box = (o, more) => ({ c, nx, nz, tx: c.dx, tz: c.dz, t0: o.t0, t1: o.t1, f: o.fl, dp: o.d, h: o.b.h > 1.5 ? o.b.h : 0, n: 1, kind: o.k, age: o.b.age, hs: 0, ds: 0, cut: o.b.cut || 0, corner: 0, ...more }), P = [];
    const alike = (p, q) => q.met && p.k === HOME && q.k === HOME && Math.abs(p.fl - q.fl) < 0.02 && !(p.b.h > 1.5 && q.b.h > 1.5 && Math.abs(p.b.h - q.b.h) > TALLER), most = l => { const n = new Map(); let b = l[0], m = 0; for (const v of l) { const c = (n.get(v) || 0) + 1; n.set(v, c); if (c > m) { m = c; b = v; } } return b; };
    for (let i = 0; i < front.length;) { let j = i + 1; while (j < front.length && alike(front[j - 1], front[j])) j++;
      if (front[i].k !== HOME) { P.push(box(front[i])); i = j; continue; }
      // the houses i to j, cut into boxes: each box costs 1, and so does each house by how far it is from its box's middle
      const l = front.slice(i, j), cost = [0], from = [0]; for (let e = 1; e <= l.length; e++) { cost[e] = 1e9; for (let s = Math.max(0, e - MOST); s < e; s++) { const g = l.slice(s, e), D = med(g.map(o => o.d)), H = med(g.map(o => o.b.h)), W = (g[g.length - 1].t1 - g[0].t0) / g.length, a = most(g.map(o => o.b.age)), f = most(g.map(o => o.fl)); let v = cost[s] + 1; for (const o of g) v += (o.b.age === a ? 0 : KIN[o.b.age] === KIN[a] ? SPLIT[3] : KIN[o.b.age] && KIN[a] ? SPLIT[4] : SPLIT[5]) + (o.fl !== f ? 0.2 : 0) + Math.max(0, Math.abs(o.d - D) * U / SPLIT[0] - 0.15) + Math.max(0, Math.abs(o.b.h - H) / SPLIT[1] - 0.15) + Math.max(0, Math.abs(o.t1 - o.t0 - W) * U / SPLIT[2] - 0.1); if (v < cost[e] - 1e-9) { cost[e] = v; from[e] = s; } } }
      const cuts = []; for (let e = l.length; e > 0; e = from[e]) cuts.unshift([from[e], e]);
      for (const [s, e] of cuts) { const g = l.slice(s, e), hh = g.map(o => o.b.h).filter(v => v > 1.5), H = hh.length ? med(hh) : 0, D = med(g.map(o => o.d)), dev = (v, m) => v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length) / m * 3.46 : 0; P.push(box(g[0], { t1: g[g.length - 1].t1, n: g.length, f: most(g.map(o => o.fl)), age: most(g.map(o => o.b.age)), dp: D, h: H, hs: dev(hh, H), ds: dev(g.map(o => o.d), D), cut: most(g.map(o => o.b.cut || 0)) })); }
      i = j; }
    for (const r of P) if (r.kind === HOME || r.kind === WIDE) [r.t0 - 0.02, r.t1 + 0.02].forEach((t, e) => { if (crossed(c.x + c.dx * t + nx * (r.f + 0.03), c.z + c.dz * t + nz * (r.f + 0.03), c)) r.corner |= 1 << e; });   // (1: a street past its first end, 2: past its last)
    for (const o of l) if (o.rear && !o.b.core) P.push(box(o, { t0: o.al - o.w / 2, t1: o.al + o.w / 2 }));
    // clear of every other street: ends off the pavements they reach, the back off a lane behind
    for (const r of P) { const at = (t, o) => [c.x + c.dx * t + nx * o, c.z + c.dz * t + nz * o]; r.dp = Math.min(r.dp, r.kind > SMALL ? 0.45 : 0.4); const m = at((r.t0 + r.t1) / 2, r.f + r.dp / 2), l = others(m[0], m[1], Math.hypot(r.t1 - r.t0, r.dp) / 2 + 0.1, c), N = Math.ceil((r.t1 - r.t0) / 0.01), D = Math.ceil(r.dp / 0.03);
      if (l.length) { let won = null, high = 0; for (const set of [0, 0.014, 0.028, 0.042]) { const rows = []; for (let j = 0; j <= D; j++) { const g = []; for (let i = 0; i <= N; i++) g.push(hits(l, ...at(r.t0 + (r.t1 - r.t0) * i / N, r.f + set + r.dp * j / D))); rows.push(g); }
        // the largest clear box that starts at the front line, or a few steps behind it where a street cuts the corner off: for each depth, the longest stretch no street touches
        let best = null, low = 0; const bad = new Array(N + 1).fill(false); for (let j = 0; j <= D; j++) { rows[j].forEach((v, i) => { if (v) bad[i] = true; }); if (!j) continue; for (let i = 0, s = -1; i <= N + 1; i++) { if (i <= N && !bad[i]) { if (s < 0) s = i; continue; } if (s >= 0 && (i - 1 - s) * j > low) { low = (i - 1 - s) * j; best = [s, i - 1, j]; } s = -1; } }
          if (best && low * (1 - set * 5) > high * 1.02) { high = low * (1 - set * 5); won = [...best, set]; } if (!set && low >= N * D * 0.97) break; }
        const best = won; if (!best) continue; r.f += best[3]; const len = r.t1 - r.t0, a = r.t0; r.t0 = a + len * best[0] / N; r.t1 = a + len * best[1] / N; r.n = Math.max(1, Math.round(r.n * (r.t1 - r.t0) / len)); r.dp *= best[2] / D; if (r.t1 - r.t0 < 0.02 || r.dp < 0.028) continue; }
      const [x, z] = at((r.t0 + r.t1) / 2, r.f); out.push({ x, z, tx: r.tx, tz: r.tz, nx, nz, len: r.t1 - r.t0, dp: r.dp, h: r.h, n: r.n, kind: r.kind, age: r.age, hs: r.hs, ds: r.ds, cut: r.cut, corner: r.corner }); } });
  // the buildings that stand on no street, in the middle of a block or in grounds of their own: each a box of its own, its long side the front (not where a street now runs through one: it is gone since the outlines were drawn)
  for (const b of back) { const t = b.a * Math.PI / 180, nx = Math.cos(t), nz = -Math.sin(t), w = b.d / U, dp = Math.min(0.45, b.w / U), h = Math.hypot(w, dp) / 2; let clear = true;
    for (const q of near.get(b.x - h, b.z - h, b.x + h, b.z + h)) for (let u = 0; u < q.len && clear; u += 0.03) { const x = q.x + q.dx * u - b.x, z = q.z + q.dz * u - b.z; clear = Math.abs(x * nx + z * nz) > dp / 2 + 0.04 || Math.abs(x * nz - z * nx) > w / 2 + 0.04; }
    if (clear) out.push({ x: b.x - nx * dp / 2, z: b.z - nz * dp / 2, nx, nz, tx: nz, tz: -nx, len: w, dp, h: b.h, n: 1, kind: b.ind ? INDUSTRY : GROUNDS, age: b.year ? ageOf(b.year) : 3, hs: 0, ds: 0, cut: 0, corner: 0 }); else through++; }
  // (a height the records lack: the middle one of the boxes round it)
  const tall = index(1); for (const r of out) if (r.h > 1.5) tall.put(r.x, r.z, r.x, r.z, r); for (const r of out) if (!(r.h > 1.5)) { const l = [...tall.get(r.x - 0.5, r.z - 0.5, r.x + 0.5, r.z + 0.5)].map(q => q.h); r.h = l.length ? med(l) : 7; }
  // (the 1920s to 1940s, standing apart on both sides: a house in its own garden)
  const ends = index(0.5); for (const r of out) for (const s of [-1, 1]) { const x = r.x + r.tx * r.len / 2 * s, z = r.z + r.tz * r.len / 2 * s; ends.put(x, z, x, z, r); } for (const r of out) if (r.kind === HOME && r.age === 2 && r.n < 3 && ![-1, 1].some(s => { const x = r.x + r.tx * r.len / 2 * s, z = r.z + r.tz * r.len / 2 * s; return [...ends.get(x - 0.03, z - 0.03, x + 0.03, z + 0.03)].some(q => q !== r && [-1, 1].some(e => Math.hypot(q.x + q.tx * q.len / 2 * e - x, q.z + q.tz * q.len / 2 * e - z) < 0.006)); })) r.age = DETACHED;
  return { rows: out, off, back: back.length, through, aged };
}
// No box through another: where two meet, the one that gives up least ground is cut back (a wider building last, where it would end no wider than a house), at an end or from behind; two back to back meet half way; what cannot be cut goes, the smaller first
function apart(rows) {
  const ax = r => [[r.nx, r.nz, r.dp / 2], [r.tx, r.tz, r.len / 2]], mid = r => [r.x + r.nx * r.dp / 2, r.z + r.nz * r.dp / 2], EPS = 0.007; let cuts = 0, gone = 0;
  const over = (a, b) => { const [p, q] = [mid(a), mid(b)]; let m = 1e9; for (const [x, z] of [...ax(a), ...ax(b)]) { let r = 0; for (const [u, v, h] of [...ax(a), ...ax(b)]) r += Math.abs(u * x + v * z) * h; const g = r - Math.abs((p[0] - q[0]) * x + (p[1] - q[1]) * z); if (g < m) m = g; } return m; };
  // how much of r must go for it to clear q: from its far end, its near end, its back
  const need = (r, q) => { const m = mid(q); let t0 = 1e9, t1 = -1e9, o0 = 1e9; for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = m[0] + q.nx * q.dp / 2 * i + q.tx * q.len / 2 * j - r.x, z = m[1] + q.nz * q.dp / 2 * i + q.tz * q.len / 2 * j - r.z, t = x * r.tx + z * r.tz; t0 = Math.min(t0, t); t1 = Math.max(t1, t); o0 = Math.min(o0, x * r.nx + z * r.nz); }
    return [r.len / 2 - t0, t1 + r.len / 2, r.dp - o0]; };
  const cut = (r, k, v) => { v -= 0.002; if (k === 2) r.dp -= v; else { const l = r.len; r.len -= v; r.n = Math.max(1, Math.round(r.n * Math.max(0, r.len) / l)); const s = k ? 1 : -1; r.x += r.tx * v / 2 * s; r.z += r.tz * v / 2 * s; } cuts++; };
  for (let pass = 0; pass < 12; pass++) { const G = index(1); rows = rows.filter(r => r.len > 0.02 && r.dp > 0.028); for (const r of rows) { const m = mid(r), h = Math.hypot(r.len, r.dp) / 2; r.bb = [m[0] - h, m[1] - h, m[0] + h, m[1] + h]; G.put(...r.bb, r); } let n = 0; rows.forEach((r, i) => { r.i = i; });
    for (const a of rows) for (const b of G.get(...a.bb)) { if (b.i <= a.i || !(a.len > 0.02 && b.len > 0.02) || over(a, b) < EPS) continue; n++;
      if (a.nx * b.nx + a.nz * b.nz < -0.9) { const g = need(a, b)[2] / 2; if (g < Math.min(a.dp, b.dp) * 0.6) { cut(a, 2, g); cut(b, 2, g); continue; } }
      let low = 1e9, how = null; for (const [r, q] of [[a, b], [b, a]]) need(r, q).forEach((v, k) => { const m = k === 2 ? r.dp : r.len, lost = v * (k === 2 ? r.len * 1.5 : r.dp) * (r.kind === WIDE && (m > 0.084 && m - v < 0.086) ? 3 : 1); if (v < m * (k === 2 ? 0.5 : 0.6) && lost < low) { low = lost; how = [r, k, v]; } });
      if (how) cut(...how); else { const r = a.len * a.dp < b.len * b.dp ? a : b; r.len = 0; gone++; } }
    if (!n) break; }
  return { rows: rows.filter(r => r.len > 0.02 && r.dp > 0.028), cuts, gone };
}

// Packed, by chunk (inChunk), in lines (a street's one side is one line from block to block), by the way they face. Each kind of number has a string of its own for the whole city, one letter to 64 of it, so that
// the file's own compression finds like beside like; at: by chunk, how many lines it has and where in each string (PARTS) it begins.
//   line   how many boxes follow, + 32: it faces another way than the line before    turn  (then) by how much, two letters    far  how far it lies from the chunk's middle, two letters: the first counted on from
//   the line before's where both face one way    first  where along it its first box begins, two letters    back  how much further back each box stands than the one before it, in steps of BACK, + 31 (the first: than the line)    gap  before each other box (one letter to 39 steps of STEP, two to 1,471, else three)
//   what   0 to 7 one to eight houses, then WIDE and the rest, + 16 * what is cut out of it (cutOf)    age  + 8 * the corners it stands on (1 at its first end, 2 at its last) + 32 where there is a letter of lane
//   wide, deep, tall  how wide a house of it is (or the whole), how deep, how tall, each on its own scale by what it is (SIZE, [least, step] in metres): the houses in strings of their own (home...)
//   vary   for two houses and more: how far the heights spread (by 0.14), + 4 where the depths do    lane   where no tree is planted: 1 before it, 2 behind it, 3 both
const PARTS = ['line', 'turn', 'far', 'fine', 'first', 'back', 'gap', 'what', 'age', 'homeWide', 'homeDeep', 'homeTall', 'wide', 'deep', 'tall', 'vary', 'lane'];
const STEP = 0.0045, TOL = [0.06, 0.02, 0.9995, 0.996], BACK = 0.007, SIZE = [[[4, 0.25], [4, 1], [2, 0.4]], [[5, 0.8], [4, 1], [2, 0.6]], [[2.5, 0.4], [2.5, 0.5], [2, 0.4]], [[4, 1.5], [4, 1], [2, 0.6]], [[4, 1.5], [4, 1], [2, 0.6]], [[4, 1.5], [4, 1], [2, 0.6]]];
const inChunk = r => [Math.floor((r.x + r.nx * 0.05) / CS), Math.floor((r.z + r.nz * 0.05) / CS)];
function lines(rows) {
  const by = new Map(); for (const r of rows) { const [i, j] = inChunk(r), k = i * 65536 + j; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const out = { at: {} }, src = []; for (const p of PARTS) out[p] = ''; let count = 0; for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) { const cx = (Math.floor(k / 65536) + 0.5) * CS, cz = (k % 65536 + 0.5) * CS, L = [];
    l.sort((a, b) => b.len - a.len || a.x - b.x || a.z - b.z);
    for (const r of l) { let best = null, low = r.kind === SMALL ? TOL[1] : TOL[0]; for (const q of L) { if (q.small !== (r.kind === SMALL) || q.nx * r.nx + q.nz * r.nz < (r.kind === SMALL ? TOL[3] : TOL[2])) continue; const d = Math.abs((r.x - cx) * q.nx + (r.z - cz) * q.nz - q.o); if (d < low) { low = d; best = q; } }
      if (!best) { let a = Math.round((Math.atan2(r.nz, r.nx) / (2 * Math.PI) + 1) * 4096) % 4096; for (const q of L) if (Math.abs(q.a - a) * Math.PI / 2048 * Math.max(r.len, 0.3) / 2 < 0.0025) { a = q.a; break; } const t = a * Math.PI / 2048; best = { a, nx: Math.cos(t), nz: Math.sin(t), small: r.kind === SMALL, l: [] }; const o = Math.round(((r.x - cx) * best.nx + (r.z - cz) * best.nz + 9) / 18 * 4095); best.ob = o; best.o = o / 4095 * 18 - 9; L.push(best); } best.l.push(r); }
    let was = 0, far = 0, first = true, n0 = count; const from = PARTS.map(p => out[p].length); L.sort((p, q) => p.a - q.a || p.ob - q.ob); for (const q of L) { const tx = q.nz, tz = -q.nx, mid = r => (r.x - cx) * tx + (r.z - cz) * tz; q.l.sort((a, b) => mid(a) - mid(b)); let p = -9, n = 0, set = 0;
      const start = () => { n = 0; p = -9; set = 0; }, end = () => { if (!n) return; const on = first || q.a !== was; out.line += pack(n + (on ? 32 : 0), 1); if (on) { out.turn += pack(q.a - was, 2); far = 0; } const f = q.ob >> 6; out.far += pack(f - far, 1); out.fine += pack(q.ob & 63, 1); was = q.a; far = f; first = false; count++; start(); };
      for (const r of q.l) { const m = mid(r), a = m - r.len / 2, parts = r.kind > SMALL ? Math.ceil(r.len / 0.65) : r.kind === WIDE ? Math.ceil(r.len / 0.32) : 1; if (n + parts > 31) end(); let ga = Math.round((a - p) / STEP); if (n && a - p < 0.006) ga = Math.min(0, ga); if (ga < 0) { if (n && a - p < -0.012) end(); ga = Math.max(0, Math.round((a - p) / STEP)); }
        const ends = r.tx * tx + r.tz * tz > 0 ? r.corner : (r.corner & 1) * 2 + (r.corner >> 1);
        for (let i = 0; i < parts; i++) { const Z = SIZE[r.kind], home = r.kind === HOME, code = (v, [b, s], f = Math.round) => Math.max(0, Math.min(63, f((v - b) / s + 1e-9))), g = i ? 0 : ga, what = home ? r.n - 1 : 7 + r.kind; p += g * STEP;
          const w = code((parts > 1 ? r.len / parts : m + r.len / 2 - p) * U / r.n, Z[0]), d = code(r.dp * U, Z[1], Math.floor), h = code(r.h, Z[2]), wide = (Z[0][0] + w * Z[0][1]) * r.n / U;
          const back = i ? set : Math.max(set - 31, Math.min(set + 32, Math.round(((r.x - cx) * q.nx + (r.z - cz) * q.nz - q.o) / BACK))); out.back += pack(back - set + 31, 1); set = back;
          if (!n) out.first += pack(g, 2); else out.gap += g < 40 ? pack(g, 1) : g < 1472 ? A64[40 + (g >> 6)] + A64[g & 63] : A64[63] + pack(g, 2);
          out.what += pack(what + 16 * r.cut, 1); out.age += pack(r.age + 8 * ((i ? 0 : ends & 1) + (i === parts - 1 ? ends & 2 : 0)) + (r.lane ? 32 : 0), 1); if (r.lane) out.lane += pack(r.lane, 1); out[home ? 'homeWide' : 'wide'] += pack(w, 1); out[home ? 'homeDeep' : 'deep'] += pack(d, 1); out[home ? 'homeTall' : 'tall'] += pack(h, 1);
          if (home && r.n > 1) out.vary += pack(Math.min(3, Math.round(r.hs / 0.14)) + 4 * (r.ds > 0.12 ? 1 : 0), 1);
          src.push({ x: r.x + tx * ((i + 0.5) / parts - 0.5) * r.len, z: r.z + tz * ((i + 0.5) / parts - 0.5) * r.len, len: r.len / parts, dp: r.dp, h: r.h, n: r.n, kind: r.kind, age: r.age, k: r.kind === SMALL ? 2 : 1, row: r }); n++; p += wide; } }
      end(); }
    out.at[k] = [count - n0, ...from]; }
  return { out, src, count };
}

// Unpacked again by the map's own code (js/map3d/fabric.js rowRuns) and looked at as it will be drawn: { deep: pairs of boxes more than 2 m into each other, street: boxes on the middle of a street, bad: numbers no
// building of its kind has (REAL), moved: boxes that came back as something else than was packed }. tools/garden3d/check.cjs asks the same of the finished file, with the City's own street lines
const REAL = [[3.4, 16, 3.4, 36, 1.9, 18], [2, 48, 3, 65, 1.9, 41], [2, 16, 2, 36, 1.9, 16], [3, 100, 3, 66, 1.9, 41], [3, 100, 3, 66, 1.9, 41], [3, 100, 3, 66, 1.9, 41]];   // (by kind, metres: a house's width or the whole's, the depth, the height, each from and to)
function proof(win, S, src) {
  const l = [], at = index(0.5), deep = [], street = [], bad = [], moved = []; for (const k of Object.keys(win.M3D.rowData.at)) for (const r of win.M3D.fabric.rowRuns(Math.floor(k / 65536), k % 65536)) l.push(r);
  for (const r of l) { r.c = Math.cos(r.turn); r.s = Math.sin(r.turn); r.X = r.x - r.c * r.dp / 2; r.Z = r.z + r.s * r.dp / 2; const h = Math.hypot(r.w, r.dp) / 2, R = REAL[r.kind], w = r.w * U / r.n, d = r.dp * U; r.bb = [r.X - h, r.Z - h, r.X + h, r.Z + h]; at.put(...r.bb, r); if (!(R && w > R[0] && w < R[1] && d > R[2] && d < R[3] && r.h > R[4] && r.h < R[5] && r.n >= 1 && r.n <= MOST && (r.kind === HOME || r.n === 1) && r.age <= DETACHED)) bad.push(r); }
  src.forEach((q, i) => { const r = l[i]; if (!r || r.kind !== q.kind || r.n !== q.n || r.age !== q.age || Math.hypot(r.x - q.x, r.z - q.z) > 0.016 * q.k || Math.abs(r.w - q.len) > 0.03 && q.len < 0.5 && q.len * U / q.n > SIZE[q.kind][0][0] || Math.abs(r.h - q.h) > 0.6 && q.h < 14) moved.push([q, r]); }); if (l.length !== src.length) moved.push(['count', src.length, l.length]);
  const by = (a, b) => { let m = 1e9; const dx = b.X - a.X, dz = b.Z - a.Z; for (const q of [a, b]) for (const [u, v] of [[q.c, -q.s], [q.s, q.c]]) { const R = o => Math.abs(o.c * u - o.s * v) * o.dp / 2 + Math.abs(o.s * u + o.c * v) * o.w / 2; m = Math.min(m, R(a) + R(b) - Math.abs(dx * u + dz * v)); } return m; };
  l.forEach((r, i) => { r.i = i; }); for (const a of l) for (const b of at.get(...a.bb)) if (b.i > a.i) { const v = by(a, b); if (v > 0.0135) deep.push([a, b, v]); }
  for (const c of S) for (let t = 0; t <= c.len; t += 0.01) { const x = c.x + c.dx * t, z = c.z + c.dz * t; for (const r of at.get(x, z, x, z)) { const X = x - r.X, Z = z - r.Z; if (Math.abs(X * r.c - Z * r.s) < r.dp / 2 && Math.abs(X * r.s + Z * r.c) < r.w / 2 && !street.includes(r)) street.push(r); } }
  return { all: l, deep, street, bad, moved };
}

module.exports = { cleared, listed };
if (require.main === module) (async () => {
  const win = { M3D: { hx: () => 1.25 }, Worker: true }, ctx = vm.createContext({ window: win, location: { search: '' }, URLSearchParams }), run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); for (const f of ['data/geo.js', 'js/geom.js', 'js/map3d/avenues.js', 'js/map3d/garden.js']) run(f);   // (the repository's own files)
  const proj = p => win.Geom.proj(p), isCore = (lon, lat) => lon > CORE[0] && lon < CORE[2] && lat > CORE[1] && lat < CORE[3], bounds = p => { const X = p.map(v => v[0]), Z = p.map(v => v[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; };
  // the ground of industry: a parcel where most of what is not homes makes, stores or mends things, and nobody lives
  const I = index(1), first = [], cityOf = win.HP.filter(h => (win.GEO.hoods.find(q => q.name === h.name) || {}).region === 'sf').map(h => h.polys.map(p => p[0].map(q => win.Geom.proj(q)))).flat().map(p => ({ p, b: null })); let parcels = 0, away = 0;
  await table('industry', 'c5ge-t6pj', 'pdr,total_comm,resunits,the_geom', 'pdr > 0', 20000, 1500, r => { if (num(r.pdr) < 0.5 * num(r.total_comm) || num(r.resunits)) return; for (const q of polysOf(r.the_geom)) { const p = q.map(proj); parcels++; I.put(...bounds(p), p); } });
  // (the records run on past the City's south line, into Daly City and Brisbane: what stands more than a lot's depth beyond it is left to those towns' own houses)
  for (const c of cityOf) c.b = bounds(c.p); const inTown = (x, z) => [[0, 0], [0, -0.25]].some(([a, b]) => cityOf.some(c => x + a > c.b[0] && x + a < c.b[2] && z + b > c.b[1] && z + b < c.b[3] && inside(c.p, x + a, z + b)));
  const read = await table('footprints', 'ynuv-fyni', 'hgt_median_m,shape', null, 20000, 150000, r => { for (const q of polysOf(r.shape)) { const one = boxOf(q); if (!one) continue; const h = num(r.hgt_median_m), core = isCore(one.lon, one.lat); if (!inTown(...proj([one.lon, one.lat]))) { away++; continue; }
    for (const b of !core && partsOf(q, one) || [one]) { [b.x, b.z] = proj([b.lon, b.lat]); b.h = h; b.core = core; if (!core && b.w <= HOUSE_W && !b.part) b.p = q.map(proj); first.push(b); } } });
  // the assessor's roll, its latest year: a point for each parcel (an apartment owned on its own is a parcel too: many at one point)
  const ROLL = 'wv5m-vpq2', y = await page(path.join(RAW, 'roll-year.json'), `https://data.sf.gov/resource/${ROLL}.json?` + new URLSearchParams({ $select: 'max(closed_roll_year) as y' })), year = str(y[0] && y[0].y); if (!/^20\d\d$/.test(year)) throw new Error('the latest roll year is not a year');
  const P = new Map(), fresh = new Map(); const rolled = await table('roll-' + year, ROLL, 'parcel_number,year_property_built,number_of_stories,number_of_units,property_area,lot_area,use_definition,property_class_code_definition,the_geom', `closed_roll_year='${year}'`, 30000, 150000, r => {
    const g = r.the_geom && r.the_geom.type === 'Point' ? r.the_geom.coordinates : null; if (!inCity(g)) return; const k = g[0].toFixed(6) + ',' + g[1].toFixed(6), cl = str(r.property_class_code_definition); let p = P.get(k); if (!p) { const [x, z] = proj(g); P.set(k, p = { x, z, core: isCore(g[0], g[1]), built: new Map(), empty: 0, rows: 0, floors: 0, area: 0, ind: false }); }
    const b = Math.round(num(r.year_property_built)), ok = b >= 1850 && b <= +year + 1; p.rows++; if (/^vacant/i.test(cl) && !/public|gov|street/i.test(cl)) p.empty++; if (ok) p.built.set(b, (p.built.get(b) || 0) + 1);
    if (ok && b >= 2010 && !/^vacant|parking stall/i.test(cl)) { p.floors = Math.max(p.floors, Math.round(num(r.number_of_stories))); p.area += num(r.property_area) * 0.0929; p.ind = p.ind || /industrial|warehouse/i.test(cl); const id = str(r.parcel_number); if (!p.core && /^[0-9A-Z]{5,12}$/i.test(id) && (!p.id || id < p.id)) p.id = id; } });
  const points = [...P.values()]; for (const p of points) { p.year = 0; let n = 0; for (const [y, c] of [...p.built].sort((a, b) => b[0] - a[0])) if (c > n) { n = c; p.year = y; } p.vacant = p.empty === p.rows; if (p.year >= 2010 && p.id && !p.core) fresh.set(p.id, p); }
  // the lots of the buildings since, by number
  const lots = new Map(), ids = [...fresh.keys()].sort(); for (let i = 0; i < ids.length; i += 150) for (const r of await page(path.join(RAW, 'lots-' + year, String(i / 150).padStart(3, '0') + '.json'), 'https://data.sf.gov/resource/acdm-wktn.json?' + new URLSearchParams({ $select: 'blklot,shape', $where: `blklot in(${ids.slice(i, i + 150).map(q => `'${q}'`).join(',')})`, $order: 'blklot,:id', $limit: 5000 }))) {
    for (const q of polysOf(r && r.shape)) { const box = boxOf(q); if (!box) continue; const p = q.map(proj), k = box.lon.toFixed(6) + box.lat.toFixed(6); if (!lots.has(k)) { const [x, z] = proj([box.lon, box.lat]); lots.set(k, { p, box, x, z, year: 0, floors: 0, area: 0 }); } } }
  const placed = index(0.5); for (const p of fresh.values()) placed.put(p.x, p.z, p.x, p.z, p); for (const t of lots.values()) for (const p of placed.get(...bounds(t.p))) if (!p.used && inside(t.p, p.x, p.z)) { p.used = true; t.year = Math.max(t.year, p.year); t.floors = Math.max(t.floors, p.floors); t.area += p.area; }
  const wide = []; await table('state-roads', '3psu-pn9h', 'line', "active=true AND layer='STREETS' AND classcode='2'", 20000, 150, r => { if (r.line && r.line.type === 'LineString' && Array.isArray(r.line.coordinates) && r.line.coordinates.every(inCity)) wide.push(r.line.coordinates.map(proj)); });
  const isles = [], layers = { STREETS_TI: 0, STREETS_YBI: 0 }; for (const r of await page(path.join(RAW, 'centerlines.json'), 'https://data.sf.gov/resource/3psu-pn9h.json?' + new URLSearchParams({ $select: 'cnn,streetname,classcode,layer,active,line,data_as_of', $where: 'active=true AND line IS NOT NULL', $order: 'cnn', $limit: 50000 }))) if (r && r.active === true && /^STREETS_(TI|YBI)$/.test(str(r.layer)) && r.line && r.line.type === 'LineString' && Array.isArray(r.line.coordinates) && r.line.coordinates.every(inCity)) { layers[r.layer]++; isles.push(r.line.coordinates.map(proj)); }
  if (layers.STREETS_TI < 70 || layers.STREETS_YBI < 14) throw new Error(`${path.join(RAW, 'centerlines.json')} has ${layers.STREETS_TI} streets of Treasure Island (layer STREETS_TI, at least 70 expected) and ${layers.STREETS_YBI} of Yerba Buena (STREETS_YBI, at least 14): not the whole list, and the islands would lose their streets; nothing is written`);
  const S = streets(win, wide), near = reach(S), { list: B, n: news } = today(first, [...lots.values()].filter(t => t.year), points, near); B.points = points; for (const b of B) b.ind = [...I.get(b.x, b.z, b.x, b.z)].some(p => inside(p, b.x, b.z));
  for (const b of B) { b.on = b.part ? null : facing(b, near, 0.4); if (b.on && b.on.f > 0.19 && b.area > 900) b.on = null; if (b.on) b.on.c.sides[b.on.side].push(b.on); } const { n: lanes, list: narrow } = narrowed(S, near); for (const b of B) { b.cut = cutOf(b); b.p = null; }
  const { rows: all, off, back, through, aged } = rowsOf(B, S, near), { rows: apartRows, cuts, gone } = apart(all); let rows = planted(opened(apartRows), near); let text = '', packed = null, seen = null, treed = false;
  for (let pass = 0; ; pass++) { packed = lines(rows);
    text = '// Generated by tools/rows3d.js (do not edit by hand): the rows San Francisco\'s houses stand in, for js/map3d/fabric.js.\n'
      + '// From San Francisco\'s Building Footprints (DataSF ynuv-fyni, public domain, PDDL: drawn in 2010, split and measured since), Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, PDDL),\n'
      + '// Parcels (DataSF acdm-wktn, PDDL) and San Francisco Land Use (DataSF c5ge-t6pj, CC0). Worked out from them: up to eight houses that touch and are alike are one plain box of their middle size, a\n'
      + '// larger building a box or a few of its own, each with the age it is of; no outline, address, parcel or name is kept. at, line and the rest: tools/rows3d.js lines. narrow: which of the streets of\n'
      + '// js/map3d/garden-worker.js are narrower than it paints them, six to a letter.\n'
      + 'window.M3D = window.M3D || {}; window.M3D.rowData = ' + JSON.stringify({ step: STEP, set: BACK, size: SIZE, narrow, ...packed.out }) + ';\n';
    vm.runInContext(text, ctx); if (!pass) run('js/map3d/fabric.js'); seen = proof(win, S, packed.src); console.log(`proof ${pass}: ${seen.all.length} boxes, ${seen.deep.length} pairs more than 2 m into each other, ${seen.street.length} on the middle of a street, ${seen.bad.length} of no building's size, ${seen.moved.length} not where they were packed`);
    if (!seen.deep.length && !seen.street.length || pass > 7) { if (treed) break; treed = true;
      // (where no tree is planted, asked again of the boxes as they come back: packing moves a front by up to 2 m, which is a tree on the pavement or on the road. Then packed once more, with that)
      const piece = (a, b, c, d, type) => { const len = Math.hypot(c - a, d - b); return len > 0 ? [{ x: a, z: b, dx: (c - a) / len, dz: (d - b) / len, len, type }] : []; };   // (and of the streets as they are painted, one by one: the narrow ones by the list the map reads, and the islands')
      const paint = reach([...S.small.flatMap((q, i) => piece(q[0], q[1], q[2], q[3], q[4] === 5 && A64.indexOf(narrow[i / 6 | 0] || 'A') >> i % 6 & 1 ? NARROW : q[4])), ...S.filter(c => c.type === 2), ...isles.flatMap(l => l.slice(1).flatMap((q, i) => piece(l[i][0], l[i][1], q[0], q[1], 5)))]);
      for (const q of packed.src) q.row.lane = 0; planted(seen.all.map((r, i) => ({ x: r.x, z: r.z, nx: -r.c, nz: r.s, tx: r.s, tz: r.c, len: r.w, dp: r.dp, row: packed.src[i].row })), paint).forEach(q => { q.row.lane |= q.lane; }); continue; }
    // (what packing pushed together: the smaller of the two gives way, and goes if that was not enough)
    const home = index(0.1); for (const r of rows) home.put(r.x, r.z, r.x, r.z, r); const mine = q => { let b = null, m = 1; for (const r of home.get(q.x - 0.5, q.z - 0.5, q.x + 0.5, q.z + 0.5)) { const d = Math.hypot(r.x - q.x, r.z - q.z) + Math.abs(r.len - q.w) * 0.3 + Math.abs(r.dp - q.dp) * 0.3; if (d < m) { m = d; b = r; } } return b; };
    for (const [a, b, v] of seen.deep) { const r = mine(a.w * a.dp < b.w * b.dp ? a : b); if (r) { const k = pass > 1 ? 0 : 1 - Math.min(0.5, v / Math.max(0.05, Math.min(r.len, r.dp))); r.len *= k; r.dp *= k; } } for (const q of seen.street) { const r = mine(q); if (r) { r.len *= 0.85; r.dp *= 0.85; } } rows = rows.filter(r => r.len > 0.01); }
  if (seen.deep.length || seen.street.length || seen.bad.length || seen.moved.length) { console.error(JSON.stringify(seen.bad.slice(0, 5)), JSON.stringify(seen.moved.slice(0, 5))); throw new Error('the packed rows do not pass their own check; nothing is written'); }
  const isle = islands(win, isles, seen.all); text = text.replace('"narrow":', () => `"isles":"${isle.text}","narrow":`).replace(' six to a letter.\n', ' six to a letter. isles: the streets of Treasure\n// Island and Yerba Buena, which that list leaves out: tools/rows3d.js islands.\n');
  run('js/map3d/parkdata.js'); const none = cleared(win); text += listed(none.out);
  // (an answer that came back empty, or in another shape than before, makes no city)
  if (first.length < 100000 || seen.all.length < 50000 || lots.size < ids.length * 0.6) throw new Error(`only ${first.length} outlines, ${seen.all.length} boxes, ${lots.size} lots of ${ids.length}: the records are not whole; nothing is written`);
  const out = path.join(root, 'js/map3d/rowdata.js'); fs.writeFileSync(out + '.part', text); fs.renameSync(out + '.part', out);
  const kinds = [HOME, WIDE, SMALL, INDUSTRY, LARGE, GROUNDS].map(k => seen.all.filter(r => r.kind === k)), houses = kinds[0].reduce((s, r) => s + r.n, 0);
  console.log(`${read} records, ${first.length} boxes of outlines of ${LEAST} m2 or more (${first.filter(b => b.core).length} in the core; ${first.filter(b => b.part).length} are parts of a building), ${away} outlines beyond the City's line, ${parcels} industrial parcels; the roll of ${year}: ${rolled} rows at ${points.length} points`);
  console.log(`since 2010: ${news.added} buildings added, ${news.replaced} in place of older ones, ${news.kept} there already, ${news.skipped} left out; ${news.vacant} on lots now vacant dropped. Age known for ${aged.known} of ${aged.of}`);
  console.log(`${S.length} pieces of street, ${lanes} streets narrower than painted; ${off} buildings on no street, ${back} outside the core, ${through} of them across a street that now runs there; ${houses} houses in ${kinds[0].length} boxes, ${kinds[1].length} wider buildings, ${kinds[2].length} small ones behind, ${kinds[3].length} industrial, ${kinds[4].length} large, ${kinds[5].length} in grounds; ${cuts} cuts, ${gone} left out for want of room; ${seen.all.length} entries on ${packed.count} lines in ${Object.keys(packed.out.at).length} chunks`);
  console.log(`${isle.n} pieces of street on Treasure Island and Yerba Buena, ${isle.left} left out where a building stands`);
  console.log(`cut out of the boxes: ${[1, 2, 3].map(k => seen.all.filter(r => r.cut === k).length).join(', ')} (a light well, a wing behind, both); ${seen.all.filter(r => r.corner).length} on a corner`);
  console.log(`in parks: ${none.count.shed} sheds left out; ${none.count.civic} boxes of ${none.count.buildings} public buildings of ${CIVIC} m2 or more drawn plain; ${none.count.kept} boxes kept on the old army posts and in the Mount Sutro reserve, ${none.count.isles} on Treasure Island and Yerba Buena; ${none.count.held} on a landmark's own ground, ${none.count.ladies} of the Painted Ladies' block`);
  const byPark = new Map(); for (const [name, m] of none.names) byPark.set(name, [...(byPark.get(name) || []), m]); console.log('public buildings by park (m2): ' + [...byPark].sort().map(([name, l]) => `${name} ${l.sort((a, b) => b - a).join(' ')}`).join('; '));
  console.log(`requests sent now: ${stats.asked} (${stats.bytes} bytes); pages read from disk: ${stats.fromDisk}`);
  console.log(`js/map3d/rowdata.js: ${text.length} bytes raw, ${zlib.gzipSync(Buffer.from(text), { level: 9 }).length} gzipped`);
  if (process.env.ROWS_DEBUG) fs.writeFileSync(process.env.ROWS_DEBUG, JSON.stringify({ B: B.map(b => [b.x, b.z, b.w, b.d, b.a, b.area, b.h, b.year || 0, b.core ? 1 : 0, b.on ? 1 : 0, b.part ? 1 : 0, b.ind ? 1 : 0]), seen: seen.all.map(r => [r.x, r.z, r.turn, r.w, r.dp, r.h, r.n, r.kind, r.age, r.cut, r.corner]) }));   // (for looking into it: what went in, and what came out)
})().catch(e => { console.error('rows3d: ' + e.stack); process.exit(1); });
