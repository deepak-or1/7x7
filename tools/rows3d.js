#!/usr/bin/env node
// Makes js/map3d/rowdata.js: San Francisco's houses in the rows they stand in, for the 3D map (js/map3d/fabric.js): how wide, deep and tall they are, how old, which are flats or
// apartment houses, which small ones stand behind, and which ground is industrial. From public city records.
//
//   node tools/rows3d.js --raw <dir>
//
// --raw: where the records' pages live (<dir>/<source>/<page>.json). A page is asked for only when its file is missing, so a second run
// needs no network (delete the folder to ask again). The answers are treated as untrusted data: size limit, JSON only, type checks on every
// field used, nothing in them is ever run. One request at a time, more than half a second apart; the run stops at the first refusal, and the next one
// goes on from there. Keep the folder outside the repository (the roll's pages hold parcel numbers): only the packed letters below go in: up to eight houses that touch and are
// alike as one plain box with their middle width, depth and height and the age they are of, a larger building as a box of its own; no outline, no address, no parcel, no owner.
//
// Steps: read (outlines, industrial parcels, the assessor's roll) -> today (what was built and pulled down since the outlines were drawn in 2010) -> rowsOf (the street each building stands on,
// the houses that touch and are alike joined) -> apart (no box through another, none in a street) -> lines (packed) -> proof (unpacked again as the map does it, and checked).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), https = require('https');
const root = path.join(__dirname, '..');

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const RAW = arg('--raw');
if (!RAW) { console.error('usage: node tools/rows3d.js --raw <dir>'); process.exit(2); }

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
const HOUSE_W = 12, HOUSE_D = 35, LEAST = 40, SPLIT = [9, 7, 12, 0.3], CLOSE = 0.0115;       // metres: a house is no wider along its street and no deeper; an outline under LEAST square metres is a shed or a porch, not counted; how unlike in depth, height and width houses are that do not share a box, and what another age counts for (rowsOf); CLOSE (map units, 1.6 m): a gap no wider than this, a side passage, closes
// An outline as the narrowest rectangle round it: its middle, its short side w, its long side d, how the short side is turned (degrees from east, up to 180)
function boxOf(r) {
  const la = r[0][1], kx = 111320 * Math.cos(la * Math.PI / 180), P = r.map(q => [(q[0] - r[0][0]) * kx, (q[1] - la) * 111320]); let A = 0;
  for (let i = 0; i + 1 < P.length; i++) A += P[i][0] * P[i + 1][1] - P[i + 1][0] * P[i][1]; A = Math.abs(A / 2); if (A < LEAST) return null; let b = null;
  for (let a = 0; a < 90; a++) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of P) { const X = x * c + y * s, Y = y * c - x * s; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const w = x1 - x0, d = y1 - y0; if (b && w * d >= b.m) continue; const X = (x0 + x1) / 2, Y = (y0 + y1) / 2; b = { m: w * d, w: Math.min(w, d), d: Math.max(w, d), a: w < d ? a : a + 90, lon: r[0][0] + (X * c - Y * s) / kx, lat: la + (X * s + Y * c) / 111320, area: A }; }
  return b;
}

// The map's own: its projection (data/geo.js, js/geom.js), its streets (js/map3d/garden-worker.js, js/map3d/avenues.js: tools/garden3d makes both) and the
// core where every building is drawn from its outline (js/map3d/buildings.js, tools/buildings3d.js CORE), which needs no rows
const U = 142.75, KERB = [0, 0, 0.098, 0.084, 0.078, 0.073], SIDE = [0, 0, 0.094, 0.0755, 0.0695, 0.0635];   // metres in a map unit; how near the middle of a street a front may stand, by the street's class: the painted road (tools/garden3d/paint.js, wider than life) and room for front steps; and how near a side or a back wall may, clear of the painted road alone
const CORE = [-122.4245, 37.7655, -122.3855, 37.8115];
const CS = 12;     // map units: a chunk of the map's houses (js/map3d/fabric.js)
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const pack = (v, n) => { let s = ''; for (let k = n - 1; k >= 0; k--) s += A64[Math.floor(v / 64 ** k) % 64]; return s; };
// What a box is. HOME: up to 8 houses that touch; WIDE: flats, an apartment house, a corner shop: one building wider or deeper than a house; SMALL: one that stands behind another (a rear
// cottage); INDUSTRY; LARGE: a school, a hospital, a market
const HOME = 0, WIDE = 1, SMALL = 2, INDUSTRY = 3, LARGE = 4, MOST = 8;
// The age a house's looks go by: Victorian (to 1900), Edwardian (1901 to 1920), the stucco houses of the 1920s to the 1940s, the plain boxes of the 1950s, the 1960s to 2009, since 2010
const ageOf = y => y <= 1900 ? 0 : y <= 1920 ? 1 : y < 1950 ? 2 : y < 1960 ? 3 : y < 2010 ? 4 : 5, DETACHED = 6;   // (6: of the 1920s to 1940s and standing apart: a pitched roof)

function streets(win, wide) {
  const g = win.M3D.garden, a = win.M3D.avenues, b = Buffer.from(fs.readFileSync(path.join(root, 'js/map3d/garden-worker.js'), 'utf8').split('bytes=atob("')[1].split('"')[0], 'base64'), S = [];
  for (let n = 0; n + 9 <= b.length; n += 9) { const r = e => b.readUInt16LE(n + e) / g.unit; S.push([g.left + r(0), g.top + r(2), g.left + r(4), g.top + r(6), b[n + 8]]); }
  for (const q of a.quads) { const p = q.slice(0, 8).map((v, i) => v / 1e4 + (i % 2 ? a.top : a.left)); if (q[8] & 1) S.push([p[0], p[1], p[2], p[3], 2]); if (q[8] & 2) S.push([p[4], p[5], p[6], p[7], 2]); }   // (19th Avenue and Park Presidio: the worker's list leaves them out)
  const near2 = S.filter(s => s[4] === 2), close = (x, z) => near2.some(([a, b, c, d]) => { const L = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / L)); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 0.15; });
  for (const l of wide) for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, d] = l[i]; if (!close((a + c) / 2, (b + d) / 2)) S.push([a, b, c, d, 2]); }   // (the other state roads, Lombard Street and Van Ness Avenue among them: the map draws them as roads of their own)
  // from corner to corner, each a few straight pieces (as tools/garden3d/lots.cjs cuts them)
  const ids = new Map(), P = [], adj = [], E = [], seen = new Set(), out = [];
  const node = (x, z) => { const k = Math.round(x * 500) + ',' + Math.round(z * 500); let i = ids.get(k); if (i === undefined) { ids.set(k, i = P.length); P.push([x, z]); adj.push([]); } return i; };
  for (const s of S) { const i = node(s[0], s[1]), j = node(s[2], s[3]), k = Math.min(i, j) + '_' + Math.max(i, j); if (i === j || seen.has(k)) continue; seen.add(k); adj[i].push(E.length); adj[j].push(E.length); E.push([i, j, s[4]]); }
  const cut = (L, type, i, j) => { const [x, z] = L[i], dx = L[j][0] - x, dz = L[j][1] - z, len = Math.hypot(dx, dz); let at = 0, far = 0.023;
    for (let k = i + 1; k < j; k++) { const t = Math.max(0, Math.min(1, ((L[k][0] - x) * dx + (L[k][1] - z) * dz) / (len * len || 1))), d = Math.hypot(L[k][0] - x - dx * t, L[k][1] - z - dz * t); if (d > far) { far = d; at = k; } }
    if (at) { cut(L, type, i, at); cut(L, type, at, j); } else if (len > 0.05) out.push({ x, z, dx: dx / len, dz: dz / len, len, type, sides: [[], []] }); };
  const used = new Uint8Array(E.length);
  for (const ends of [true, false]) for (let n0 = 0; n0 < P.length; n0++) if (!ends || adj[n0].length !== 2) for (const e0 of adj[n0]) { if (used[e0]) continue; const L = [P[n0]]; let e = e0, n = n0, type = 9;
    for (;;) { used[e] = 1; type = Math.min(type, E[e][2]); n = E[e][0] === n ? E[e][1] : E[e][0]; L.push(P[n]); if (adj[n].length !== 2) break; e = adj[n][0] === e ? adj[n][1] : adj[n][0]; if (used[e]) break; } cut(L, type, 0, L.length - 1); }
  return out;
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

// The outlines are of 2010. Today's city, from the roll: a building the roll dates after 2010 stands on its lot in place of what the outlines have there, or where they have nothing, as large as its
// floor area says; and what stood on a lot the roll now calls vacant is gone. lots: { p: the lot's shape on the map, box: as boxOf, year, floors, area (square metres of floors) }
function today(B, lots, points, near) {
  const at = index(0.25), gone = new Set(), made = []; for (const b of B) at.put(b.x, b.z, b.x, b.z, b);
  const n = { added: 0, replaced: 0, kept: 0, vacant: 0, skipped: 0 };
  for (const t of lots) { const X = t.p.map(q => q[0]), Z = t.p.map(q => q[1]), on = [...at.get(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z))].filter(b => inside(t.p, b.x, b.z)), had = on.reduce((s, b) => s + b.area, 0), L = t.box;
    // (its floors where the roll does not say: as many as its area needs on three fifths of the lot)
    let F = t.floors >= 1 && t.floors < 60 ? t.floors : 0; const need = t.area / (L.area * 0.6); if (!F || F < need * 0.6) F = Math.max(1, Math.min(14, Math.ceil(need || 2.5))); if (t.homes && F < 2 && !t.floors) F = 3;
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
  let off = 0; const out = [], back = [], med = l => { const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  for (const c of S) c.sides = [[], []];
  for (const b of B) { b.on = facing(b, near, 0.4); if (b.on && b.on.f > 0.19 && b.area > 900) b.on = null; if (b.on) b.on.c.sides[b.on.side].push(b.on); else { off++; if (!b.core && (b.area > 900 || (b.ind && b.area > 250))) back.push(b); } }
  const aged = ages(B, B.points);
  const others = (x, z, far, c) => [...near.get(x - far, z - far, x + far, z + far)].filter(q => q !== c), hits = (l, x, z) => l.some(q => { const u = Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz)); return Math.hypot(x - q.x - q.dx * u, z - q.z - q.dz * u) < SIDE[q.type]; });
  const kindOf = o => o.b.ind ? INDUSTRY : o.b.area > 1500 ? LARGE : o.w * U <= HOUSE_W && o.d * U <= HOUSE_D ? HOME : WIDE;
  for (const c of S) c.sides.forEach((l, side) => { const sign = side ? 1 : -1, nx = -c.dz * sign, nz = c.dx * sign, k0 = KERB[c.type]; l.sort((p, q) => p.al - q.al || p.f - q.f);
    // those that stand behind another, and the rest in their order: where two overlap a little (a box is wider than its outline) they share the loss, a wider building giving no more than leaves it wider than a house, and a narrow gap (CLOSE) closes
    const front = []; for (const o of l) { o.k = kindOf(o); o.rear = l.some(p => p !== o && p.f < o.f - 0.035 && Math.min(p.al + p.w / 2, o.al + o.w / 2) - Math.max(p.al - p.w / 2, o.al - o.w / 2) > 0.5 * Math.min(o.w, p.w)); if (o.b.core) continue; o.t0 = o.al - o.w / 2; o.t1 = o.al + o.w / 2; if (o.rear) { if (o.k === HOME || o.k === WIDE) o.k = SMALL; } else front.push(o); }
    for (let i = 1; i < front.length; i++) { const p = front[i - 1], q = front[i], g = q.t0 - p.t1; if (Math.abs(p.f - q.f) < 0.12 && g < CLOSE && g > -0.6 * Math.min(p.w, q.w)) { const spare = e => { const w = e.t1 - e.t0; return e.k === HOME ? w * 0.25 : Math.max(0.0007, w - 0.0865); }, a = spare(p), b = spare(q); p.t1 += g > 0 ? g / 2 : g * a / (a + b); q.t0 = p.t1; q.met = true; } }
    // how far back each front line lies: the side's own middle where a house is within 3 m of it, else its own, by whole steps of 2 m, and never on the pavement
    const line = front.length ? med(front.map(o => o.f)) : 0, stepped = f => k0 + Math.max(0, Math.round((f - k0) / 0.014)) * 0.014; for (const o of l) o.fl = o.rear ? Math.max(k0, o.f) : stepped(Math.abs(o.f - line) < 0.021 ? line : o.f);
    const box = (o, more) => ({ c, nx, nz, tx: c.dx, tz: c.dz, t0: o.t0, t1: o.t1, f: o.fl, dp: o.d, h: o.b.h > 1.5 ? o.b.h : 0, n: 1, kind: o.k, age: o.b.age, hs: 0, ds: 0, ...more }), P = [];
    const alike = (p, q) => q.met && p.k === HOME && q.k === HOME && Math.abs(p.fl - q.fl) < 0.02, most = l => { const n = new Map(); let b = l[0], m = 0; for (const v of l) { const c = (n.get(v) || 0) + 1; n.set(v, c); if (c > m) { m = c; b = v; } } return b; };
    for (let i = 0; i < front.length;) { let j = i + 1; while (j < front.length && alike(front[j - 1], front[j])) j++;
      if (front[i].k !== HOME) { P.push(box(front[i])); i = j; continue; }
      // the houses i to j, cut into boxes: each box costs 1, and so does each house by how far it is from its box's middle
      const l = front.slice(i, j), cost = [0], from = [0]; for (let e = 1; e <= l.length; e++) { cost[e] = 1e9; for (let s = Math.max(0, e - MOST); s < e; s++) { const g = l.slice(s, e), D = med(g.map(o => o.d)), H = med(g.map(o => o.b.h)), W = (g[g.length - 1].t1 - g[0].t0) / g.length, a = most(g.map(o => o.b.age)), f = most(g.map(o => o.fl)); let v = cost[s] + 1; for (const o of g) v += (o.b.age !== a ? SPLIT[3] : 0) + (o.fl !== f ? 0.2 : 0) + Math.max(0, Math.abs(o.d - D) * U / SPLIT[0] - 0.15) + Math.max(0, Math.abs(o.b.h - H) / SPLIT[1] - 0.15) + Math.max(0, Math.abs(o.t1 - o.t0 - W) * U / SPLIT[2] - 0.1); if (v < cost[e] - 1e-9) { cost[e] = v; from[e] = s; } } }
      const cuts = []; for (let e = l.length; e > 0; e = from[e]) cuts.unshift([from[e], e]);
      for (const [s, e] of cuts) { const g = l.slice(s, e), hh = g.map(o => o.b.h).filter(v => v > 1.5), H = hh.length ? med(hh) : 0, D = med(g.map(o => o.d)), dev = (v, m) => v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length) / m * 3.46 : 0; P.push(box(g[0], { t1: g[g.length - 1].t1, n: g.length, f: most(g.map(o => o.fl)), age: most(g.map(o => o.b.age)), dp: D, h: H, hs: dev(hh, H), ds: dev(g.map(o => o.d), D) })); }
      i = j; }
    for (const o of l) if (o.rear && !o.b.core) P.push(box(o, { t0: o.al - o.w / 2, t1: o.al + o.w / 2 }));
    // clear of every other street: ends off the pavements they reach, the back off a lane behind
    for (const r of P) { const at = (t, o) => [c.x + c.dx * t + nx * o, c.z + c.dz * t + nz * o]; r.dp = Math.min(r.dp, r.kind > SMALL ? 0.45 : 0.4); const m = at((r.t0 + r.t1) / 2, r.f + r.dp / 2), l = others(m[0], m[1], Math.hypot(r.t1 - r.t0, r.dp) / 2 + 0.1, c), N = Math.ceil((r.t1 - r.t0) / 0.01), D = Math.ceil(r.dp / 0.03);
      if (l.length) { let won = null, high = 0; for (const set of [0, 0.014, 0.028, 0.042]) { const rows = []; for (let j = 0; j <= D; j++) { const g = []; for (let i = 0; i <= N; i++) g.push(hits(l, ...at(r.t0 + (r.t1 - r.t0) * i / N, r.f + set + r.dp * j / D))); rows.push(g); }
        // the largest clear box that starts at the front line, or a few steps behind it where a street cuts the corner off: for each depth, the longest stretch no street touches
        let best = null, low = 0; const bad = new Array(N + 1).fill(false); for (let j = 0; j <= D; j++) { rows[j].forEach((v, i) => { if (v) bad[i] = true; }); if (!j) continue; for (let i = 0, s = -1; i <= N + 1; i++) { if (i <= N && !bad[i]) { if (s < 0) s = i; continue; } if (s >= 0 && (i - 1 - s) * j > low) { low = (i - 1 - s) * j; best = [s, i - 1, j]; } s = -1; } }
          if (best && low * (1 - set * 5) > high * 1.02) { high = low * (1 - set * 5); won = [...best, set]; } if (!set && low >= N * D * 0.97) break; }
        const best = won; if (!best) continue; r.f += best[3]; const len = r.t1 - r.t0, a = r.t0; r.t0 = a + len * best[0] / N; r.t1 = a + len * best[1] / N; r.n = Math.max(1, Math.round(r.n * (r.t1 - r.t0) / len)); r.dp *= best[2] / D; if (r.t1 - r.t0 < 0.02 || r.dp < 0.028) continue; }
      const [x, z] = at((r.t0 + r.t1) / 2, r.f); out.push({ x, z, tx: r.tx, tz: r.tz, nx, nz, len: r.t1 - r.t0, dp: r.dp, h: r.h, n: r.n, kind: r.kind, age: r.age, hs: r.hs, ds: r.ds }); } });
  // the large buildings that stand on no street, in the middle of a block: each a box of its own, its long side the front (not where a street now runs through one: it is gone since the outlines were drawn)
  for (const b of back) { const t = b.a * Math.PI / 180, nx = Math.cos(t), nz = -Math.sin(t), w = b.d / U, dp = Math.min(0.45, b.w / U), h = Math.hypot(w, dp) / 2; let clear = true;
    for (const q of near.get(b.x - h, b.z - h, b.x + h, b.z + h)) for (let u = 0; u < q.len && clear; u += 0.03) { const x = q.x + q.dx * u - b.x, z = q.z + q.dz * u - b.z; clear = Math.abs(x * nx + z * nz) > dp / 2 + 0.04 || Math.abs(x * nz - z * nx) > w / 2 + 0.04; }
    if (clear) out.push({ x: b.x - nx * dp / 2, z: b.z - nz * dp / 2, nx, nz, tx: nz, tz: -nx, len: w, dp, h: b.h, n: 1, kind: b.ind ? INDUSTRY : LARGE, age: b.year ? ageOf(b.year) : 3, hs: 0, ds: 0 }); }
  // (a height the records lack: the middle one of the boxes round it)
  const tall = index(1); for (const r of out) if (r.h > 1.5) tall.put(r.x, r.z, r.x, r.z, r); for (const r of out) if (!(r.h > 1.5)) { const l = [...tall.get(r.x - 0.5, r.z - 0.5, r.x + 0.5, r.z + 0.5)].map(q => q.h); r.h = l.length ? med(l) : 7; }
  // (the 1920s to 1940s, standing apart on both sides: a house in its own garden)
  const ends = index(0.5); for (const r of out) for (const s of [-1, 1]) { const x = r.x + r.tx * r.len / 2 * s, z = r.z + r.tz * r.len / 2 * s; ends.put(x, z, x, z, r); } for (const r of out) if (r.kind === HOME && r.age === 2 && r.n < 3 && ![-1, 1].some(s => { const x = r.x + r.tx * r.len / 2 * s, z = r.z + r.tz * r.len / 2 * s; return [...ends.get(x - 0.03, z - 0.03, x + 0.03, z + 0.03)].some(q => q !== r && [-1, 1].some(e => Math.hypot(q.x + q.tx * q.len / 2 * e - x, q.z + q.tz * q.len / 2 * e - z) < 0.006)); })) r.age = DETACHED;
  return { rows: out, off, back: back.length, aged };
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

// Packed, by chunk, in lines (a street's one side is one line from block to block), by the way they face. A line: how many boxes follow (+ 32: it faces another way than the line before, two characters more),
// and two characters, how far it lies from the chunk's middle. A box,
// five and up to two more: [what it is (WHAT) + 16 * how the gap before it is told], the gap (none, one character or two, in steps of STEP), then how wide a house of it is (or the whole), how deep, how
// tall (each its own scale by what it is: SIZE, [least, step] in metres), and its age + 8 * how far the heights spread in it (by 0.14) + 32 * whether the depths do. (WHAT: 0 to 7, one to eight houses, then WIDE and the rest)
const STEP = 0.0045, TOL = [0.007, 0.02, 0.9995, 0.996], SIZE = [[[4, 0.15], [4, 0.5], [2, 0.25]], [[5, 0.65], [4, 0.75], [2, 0.5]], [[2.5, 0.2], [2.5, 0.3], [2, 0.2]], [[4, 1.5], [4, 1], [2, 0.5]], [[4, 1.5], [4, 1], [2, 0.5]]];
const inChunk = r => [Math.floor((r.x + r.nx * 0.05) / CS), Math.floor((r.z + r.nz * 0.05) / CS)];
function lines(rows) {
  const by = new Map(); for (const r of rows) { const [i, j] = inChunk(r), k = i * 65536 + j; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const out = {}; let entries = 0, count = 0; for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) { const cx = (Math.floor(k / 65536) + 0.5) * CS, cz = (k % 65536 + 0.5) * CS, L = [];
    l.sort((a, b) => b.len - a.len || a.x - b.x || a.z - b.z);
    for (const r of l) { let best = null, low = r.kind === SMALL ? TOL[1] : TOL[0]; for (const q of L) { if (q.nx * r.nx + q.nz * r.nz < (r.kind === SMALL ? TOL[3] : TOL[2])) continue; const d = Math.max(...[-1, 1].map(s => Math.abs((r.x + r.tx * r.len / 2 * s - cx) * q.nx + (r.z + r.tz * r.len / 2 * s - cz) * q.nz - q.o))); if (d < low) { low = d; best = q; } }
      if (!best) { let a = Math.round((Math.atan2(r.nz, r.nx) / (2 * Math.PI) + 1) * 4096) % 4096; for (const q of L) if (Math.abs(q.a - a) * Math.PI / 2048 * Math.max(r.len, 0.3) / 2 < 0.0025) { a = q.a; break; } const t = a * Math.PI / 2048; best = { a, nx: Math.cos(t), nz: Math.sin(t), l: [] }; const o = Math.round(((r.x - cx) * best.nx + (r.z - cz) * best.nz + 9) / 18 * 4095); best.ob = o; best.o = o / 4095 * 18 - 9; L.push(best); } best.l.push(r); }
    let s = '', was = -1; L.sort((p, q) => p.a - q.a || p.ob - q.ob); for (const q of L) { const tx = q.nz, tz = -q.nx, mid = r => (r.x - cx) * tx + (r.z - cz) * tz; q.l.sort((a, b) => mid(a) - mid(b)); let p = -9, e = '', n = 0;
      const head = () => { if (n) { s += pack(n + (q.a === was ? 0 : 32), 1) + (q.a === was ? '' : pack(q.a, 2)) + pack(q.ob, 2) + e; was = q.a; count++; entries += n; } p = -9; e = ''; n = 0; };
      for (const r of q.l) { if (n === 31) head(); const m = mid(r), a = m - r.len / 2, parts = r.kind > SMALL ? Math.ceil(r.len / 0.65) : r.kind === WIDE ? Math.ceil(r.len / 0.32) : 1; let ga = Math.round((a - p) / STEP); if (ga < 0) { if (n && a - p < -0.012) head(); ga = Math.max(0, Math.round((a - p) / STEP)); }
        for (let i = 0; i < parts; i++) { const Z = SIZE[r.kind], code = (v, [b, s], f = Math.round) => Math.max(0, Math.min(63, f((v - b) / s + 1e-9))), g = i ? 0 : ga, what = r.kind === HOME ? r.n - 1 : 7 + r.kind; p += g * STEP;
          const w = code((parts > 1 ? r.len / parts : m + r.len / 2 - p) * U / r.n, Z[0]), d = code(r.dp * U, Z[1], Math.floor), h = code(r.h, Z[2]);
          e += pack(what + 16 * (g ? g < 64 ? 1 : 2 : 0), 1) + (g ? pack(g, g < 64 ? 1 : 2) : '') + pack(w, 1) + pack(d, 1) + pack(h, 1) + pack(r.age + 8 * Math.min(3, Math.round(r.hs / 0.14)) + 32 * (r.ds > 0.12 ? 1 : 0), 1); n++; p += (Z[0][0] + w * Z[0][1]) * r.n / U; } }
      head(); }
    if (s) out[k] = s; }
  return { out, entries, count };
}

// Unpacked again by the map's own code (js/map3d/fabric.js rowRuns) and looked at as it will be drawn: { deep: pairs of boxes more than 2 m into each other, street: boxes on the middle of a street, bad: numbers no
// building has }. tools/garden3d/check.cjs asks the same of the finished file, with the City's own street lines
function proof(win, S) {
  const l = [], at = index(0.5), deep = [], street = [], bad = []; for (const k of Object.keys(win.M3D.rowData.rows)) for (const r of win.M3D.fabric.rowRuns(Math.floor(k / 65536), k % 65536)) l.push(r);
  for (const r of l) { r.c = Math.cos(r.turn); r.s = Math.sin(r.turn); r.X = r.x - r.c * r.dp / 2; r.Z = r.z + r.s * r.dp / 2; const h = Math.hypot(r.w, r.dp) / 2; r.bb = [r.X - h, r.Z - h, r.X + h, r.Z + h]; at.put(...r.bb, r); if (!(r.w > 0.013 && r.w < 0.8 && r.dp > 0.013 && r.dp < 0.52 && r.h > 1.9 && r.h < 40 && r.n >= 1 && r.n <= MOST)) bad.push(r); }
  const by = (a, b) => { let m = 1e9; const dx = b.X - a.X, dz = b.Z - a.Z; for (const q of [a, b]) for (const [u, v] of [[q.c, -q.s], [q.s, q.c]]) { const R = o => Math.abs(o.c * u - o.s * v) * o.dp / 2 + Math.abs(o.s * u + o.c * v) * o.w / 2; m = Math.min(m, R(a) + R(b) - Math.abs(dx * u + dz * v)); } return m; };
  l.forEach((r, i) => { r.i = i; }); for (const a of l) for (const b of at.get(...a.bb)) if (b.i > a.i) { const v = by(a, b); if (v > 0.0135) deep.push([a, b, v]); }
  for (const c of S) for (let t = 0; t <= c.len; t += 0.01) { const x = c.x + c.dx * t, z = c.z + c.dz * t; for (const r of at.get(x, z, x, z)) { const X = x - r.X, Z = z - r.Z; if (Math.abs(X * r.c - Z * r.s) < r.dp / 2 && Math.abs(X * r.s + Z * r.c) < r.w / 2 && !street.includes(r)) street.push(r); } }
  return { all: l, deep, street, bad };
}

(async () => {
  const win = { M3D: { hx: () => 1.25 }, Worker: true }, ctx = vm.createContext({ window: win, location: { search: '' }, URLSearchParams }), run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); for (const f of ['data/geo.js', 'js/geom.js', 'js/map3d/avenues.js', 'js/map3d/garden.js']) run(f);   // (the repository's own files)
  const proj = p => win.Geom.proj(p), isCore = (lon, lat) => lon > CORE[0] && lon < CORE[2] && lat > CORE[1] && lat < CORE[3], bounds = p => { const X = p.map(v => v[0]), Z = p.map(v => v[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; };
  // the ground of industry: a parcel where most of what is not homes makes, stores or mends things, and nobody lives
  const I = index(1), first = []; let parcels = 0;
  await table('industry', 'c5ge-t6pj', 'pdr,total_comm,resunits,the_geom', 'pdr > 0', 20000, 1500, r => { if (num(r.pdr) < 0.5 * num(r.total_comm) || num(r.resunits)) return; for (const q of polysOf(r.the_geom)) { const p = q.map(proj); parcels++; I.put(...bounds(p), p); } });
  const read = await table('footprints', 'ynuv-fyni', 'hgt_median_m,shape', null, 20000, 150000, r => { for (const q of polysOf(r.shape)) { const b = boxOf(q); if (!b) continue; [b.x, b.z] = proj([b.lon, b.lat]); b.h = num(r.hgt_median_m); b.core = isCore(b.lon, b.lat); first.push(b); } });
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
  const S = streets(win, wide), near = reach(S), { list: B, n: news } = today(first, [...lots.values()].filter(t => t.year), points, near); B.points = points; for (const b of B) b.ind = [...I.get(b.x, b.z, b.x, b.z)].some(p => inside(p, b.x, b.z));
  const { rows: all, off, back, aged } = rowsOf(B, S, near), { rows: apartRows, cuts, gone } = apart(all); let rows = apartRows; let text = '', packed = null, seen = null;
  for (let pass = 0; ; pass++) { packed = lines(rows);
    text = '// Generated by tools/rows3d.js (do not edit by hand): the rows San Francisco\'s houses stand in, for js/map3d/fabric.js.\n'
      + '// From San Francisco\'s Building Footprints (DataSF ynuv-fyni, public domain, PDDL: drawn in 2010, split and measured since), Assessor Historical Secured Property Tax Rolls (DataSF wv5m-vpq2, PDDL),\n'
      + '// Parcels (DataSF acdm-wktn, PDDL) and San Francisco Land Use (DataSF c5ge-t6pj, CC0). Worked out from them: up to eight houses that touch and are alike are one plain box of their middle size, a\n'
      + '// larger building a box of its own, each with the age it is of; no outline, address, parcel or name is kept. rows: by chunk, the lines the boxes stand on (tools/rows3d.js lines).\n'
      + 'window.M3D = window.M3D || {}; window.M3D.rowData = ' + JSON.stringify({ step: STEP, size: SIZE, rows: packed.out }) + ';\n';
    vm.runInContext(text, ctx); if (!pass) run('js/map3d/fabric.js'); seen = proof(win, S); console.log(`proof ${pass}: ${seen.all.length} boxes, ${seen.deep.length} pairs more than 2 m into each other, ${seen.street.length} on the middle of a street, ${seen.bad.length} of no building's size`);
    if (!seen.deep.length && !seen.street.length || pass > 5) break;
    // (what packing pushed together: the smaller of the two gives way, and goes if that was not enough)
    const home = index(0.1); for (const r of rows) home.put(r.x, r.z, r.x, r.z, r); const mine = q => { let b = null, m = 1; for (const r of home.get(q.x - 0.5, q.z - 0.5, q.x + 0.5, q.z + 0.5)) { const d = Math.hypot(r.x - q.x, r.z - q.z) + Math.abs(r.len - q.w) * 0.3 + Math.abs(r.dp - q.dp) * 0.3; if (d < m) { m = d; b = r; } } return b; };
    for (const [a, b, v] of seen.deep) { const r = mine(a.w * a.dp < b.w * b.dp ? a : b); if (r) { const k = pass > 1 ? 0 : 1 - Math.min(0.5, v / Math.max(0.05, Math.min(r.len, r.dp))); r.len *= k; r.dp *= k; } } for (const q of seen.street) { const r = mine(q); if (r) { r.len *= 0.85; r.dp *= 0.85; } } rows = rows.filter(r => r.len > 0.01); }
  if (seen.deep.length || seen.street.length || seen.bad.length) throw new Error('the packed rows do not pass their own check; nothing is written');
  const out = path.join(root, 'js/map3d/rowdata.js'); fs.writeFileSync(out + '.part', text); fs.renameSync(out + '.part', out);
  const kinds = [HOME, WIDE, SMALL, INDUSTRY, LARGE].map(k => seen.all.filter(r => r.kind === k)), houses = kinds[0].reduce((s, r) => s + r.n, 0);
  console.log(`${read} records, ${first.length} outlines of ${LEAST} m2 or more (${first.filter(b => b.core).length} in the core), ${parcels} industrial parcels; the roll of ${year}: ${rolled} rows at ${points.length} points`);
  console.log(`since 2010: ${news.added} buildings added, ${news.replaced} in place of older ones, ${news.kept} there already, ${news.skipped} left out; ${news.vacant} on lots now vacant dropped. Age known for ${aged.known} of ${aged.of}`);
  console.log(`${S.length} pieces of street; ${off} outlines on no street, ${back} of them large; ${houses} houses in ${kinds[0].length} boxes, ${kinds[1].length} wider buildings, ${kinds[2].length} small ones behind, ${kinds[3].length} industrial, ${kinds[4].length} large; ${cuts} cuts, ${gone} left out for want of room; ${packed.entries} entries on ${packed.count} lines in ${Object.keys(packed.out).length} chunks`);
  console.log(`requests sent now: ${stats.asked} (${stats.bytes} bytes); pages read from disk: ${stats.fromDisk}`);
  console.log(`js/map3d/rowdata.js: ${text.length} bytes raw, ${zlib.gzipSync(Buffer.from(text), { level: 9 }).length} gzipped`);
})().catch(e => { console.error('rows3d: ' + e.stack); process.exit(1); });
