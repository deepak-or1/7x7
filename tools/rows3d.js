#!/usr/bin/env node
// Makes js/map3d/rowdata.js: how big San Francisco's houses really are and how close they stand, by small square of the city, and where their rows run, for the rows of
// houses of the 3D map (js/map3d/fabric.js), and which ground is industrial. From public city records.
//
//   node tools/rows3d.js --raw <dir>
//
// --raw: where the records' pages live (<dir>/<source>/<page>.json). A page is asked for only when its file is missing, so a second run
// needs no network (delete the folder to ask again). The answers are treated as untrusted data: size limit, JSON only, type checks on every
// field used, nothing in them is ever run. One request at a time, half a second apart; the run stops at the first refusal, and the next one
// goes on from there. Keep the folder outside the repository: only the packed letters below go in: a row of houses as one front line, to the nearest 3 m, a large
// building as a plain rectangle; no house's own outline and no address.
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
    const req = https.get(url, { timeout: 180000, headers: { 'User-Agent': 'sbs-data/1.0', Accept: 'application/json' } }, res => {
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
// a table of data.sf.gov, a page at a time; each row to take
async function table(name, id, select, where, size, take) {
  for (let k = 0, n = 0; ; k++) { if (k > 60) throw new Error('too many pages');
    const l = await page(path.join(RAW, name, String(k).padStart(3, '0') + '.json'), `https://data.sf.gov/resource/${id}.json?` + new URLSearchParams({ $select: select, ...(where ? { $where: where } : {}), $order: ':id', $limit: size, $offset: n }));
    for (const r of l) take(r || {}); n += l.length; if (l.length < size) return n; }
}

// ---------- the numbers ----------
const isNum = v => typeof v === 'number' && Number.isFinite(v), num = v => { const n = isNum(v) ? v : typeof v === 'string' && /^\s*\d{1,9}(\.\d{1,20})?\s*$/.test(v) ? Number(v) : 0; return n > 0 ? n : 0; };
const ringOk = r => Array.isArray(r) && r.length >= 4 && r.length < 50000 && r.every(q => Array.isArray(q) && isNum(q[0]) && isNum(q[1]));
const polysOf = g => g && g.type === 'MultiPolygon' && Array.isArray(g.coordinates) ? g.coordinates.filter(p => Array.isArray(p) && ringOk(p[0])).map(p => p[0]) : [];   // (outer rings)
const at = (l, p) => { const a = l.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
const HOUSE_W = 12, HOUSE_D = 35, LEAST = 40;       // metres: a house is no wider and no deeper; an outline under LEAST square metres is a shed or a porch, not counted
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
const U = 142.75, KERB = [0, 0, 0.098, 0.084, 0.078, 0.073];   // metres in a map unit; how near the middle of a street a front may stand, by the street's class: the painted road and a pavement (tools/garden3d/paint.js), wider than life
const CORE = [-122.4245, 37.7655, -122.3855, 37.8115];
const CELL = 2.5, CS = 12, STEP = 0.021, GAP = 0.06;     // map units: a square of the numbers (357 m); a chunk of the map's houses (js/map3d/fabric.js); the grain along a street; the widest gap inside one row
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', c64 = v => A64[Math.max(0, Math.min(63, Math.round(v)))];
const pack = (v, n) => { let s = ''; for (let k = n - 1; k >= 0; k--) s += A64[Math.floor(v / 64 ** k) % 64]; return s; };

function streets(win) {
  const g = win.M3D.garden, a = win.M3D.avenues, b = Buffer.from(fs.readFileSync(path.join(root, 'js/map3d/garden-worker.js'), 'utf8').split('bytes=atob("')[1].split('"')[0], 'base64'), S = [];
  for (let n = 0; n + 9 <= b.length; n += 9) { const r = e => b.readUInt16LE(n + e) / g.unit; S.push([g.left + r(0), g.top + r(2), g.left + r(4), g.top + r(6), b[n + 8]]); }
  for (const q of a.quads) { const p = q.slice(0, 8).map((v, i) => v / 1e4 + (i % 2 ? a.top : a.left)); if (q[8] & 1) S.push([p[0], p[1], p[2], p[3], 2]); if (q[8] & 2) S.push([p[4], p[5], p[6], p[7], 2]); }   // (19th Avenue and Park Presidio: the worker's list leaves them out)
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

// Which street each building stands on: the side of the nearest straight piece its front lies along, narrow houses with their narrow side to it.
// Then the rows: on one side of one piece, buildings with no wider gap than GAP between them. { x, z: the middle of the front line; tx, tz along it; nx, nz out of the street; len; dp; kind: 0 homes, 1 industry, 2 one large building }
function rowsOf(B, S) {
  const near = index(0.5); for (const c of S) for (let t = 0; ; t += 0.4) { const u = Math.min(t, c.len), x = c.x + c.dx * u, z = c.z + c.dz * u; near.put(x - 0.45, z - 0.45, x + 0.45, z + 0.45, c); if (t >= c.len) break; }
  let off = 0; const rows = [], back = [];
  for (const b of B) { let best = null, low = 1e9; const w = b.w / U, d = b.d / U, ux = Math.cos(b.a * Math.PI / 180), uz = -Math.sin(b.a * Math.PI / 180);
    for (const c of near.get(b.x, b.z, b.x, b.z)) { const rx = b.x - c.x, rz = b.z - c.z, al = rx * c.dx + rz * c.dz, pe = rz * c.dx - rx * c.dz, cs = Math.abs(ux * c.dx + uz * c.dz), sn = Math.abs(ux * c.dz - uz * c.dx), hw = (cs * w + sn * d) / 2, hd = (sn * w + cs * d) / 2, f = Math.abs(pe) - hd, past = Math.max(0, -al, al - c.len);
      if (f < 0.02 || f > 0.19 || past > 0.12) continue; const s = f + Math.min(cs, sn) * 0.1 + (sn > cs && d > w * 1.25 ? 0.05 : 0) + past * 0.5; if (s < low) { low = s; best = { c, side: pe > 0 ? 1 : 0, b, al, hw, dp: hd * 2, f, w: sn > cs ? b.d : b.w, d: sn > cs ? b.w : b.d }; } }
    if (!best) { off++; if (!b.core && (b.area > 900 || (b.ind && b.area > 250))) back.push(b); continue; } best.c.sides[best.side].push(best); b.on = best; }
  for (const c of S) c.sides.forEach((l, side) => { l.sort((p, q) => p.al - q.al); let r = null; const sign = side ? 1 : -1, nx = -c.dz * sign, nz = c.dx * sign;
    for (const o of l) { const kind = o.b.ind ? 1 : o.b.area > 1500 ? 2 : 0; if (o.b.core) { r = null; continue; }
      if (!r || r.kind !== kind || kind === 2 || o.al - o.hw - r.t1 > GAP) rows.push(r = { c, kind, nx, nz, t0: o.al - o.hw, t1: o.al + o.hw, l: [] }); r.l.push(o); r.t1 = Math.max(r.t1, o.al + o.hw); } });
  // clear of every street: the front line no nearer than its pavement (and further back by whole steps of 2 m, so that the rows of one street share a line), the ends off the streets they reach
  const out = []; for (const r of rows) { const c = r.c, k0 = KERB[c.type], f = k0 + Math.max(0, Math.round((at(r.l.map(o => o.f), 0.5) - k0) / 0.014)) * 0.014, dp = Math.min(r.kind ? 0.45 : 0.24, at(r.l.flatMap(o => Array(Math.max(1, Math.round(o.hw * 100))).fill(o.d / U)), 0.5)); let a = r.t0, b = r.t1; const P = (t, o) => [c.x + c.dx * t + r.nx * o, c.z + c.dz * t + r.nz * o];
    const m = P((a + b) / 2, f), far = (b - a) / 2 + 0.3, others = [...near.get(m[0] - far, m[1] - far, m[0] + far, m[1] + far)].filter(q => q !== c), hit = t => Array.from({ length: Math.ceil(dp / 0.07) + 1 }, (_, i, n = Math.ceil(dp / 0.07)) => dp * i / n).some(o => { const [x, z] = P(t, f + o); return others.some(q => { const u = Math.max(0, Math.min(q.len, (x - q.x) * q.dx + (z - q.z) * q.dz)); return Math.hypot(x - q.x - q.dx * u, z - q.z - q.dz * u) < KERB[q.type] - 0.004; }); });
    let s = null; for (let t = a; ; t += 0.01) { const end = t > b, bad = end || hit(t); if (!bad && s === null) s = t; if (bad && s !== null) { const e = end ? b : t - 0.01; if (e - s > 0.035) { const [x, z] = P((s + e) / 2, f); out.push({ x, z, tx: c.dx, tz: c.dz, nx: r.nx, nz: r.nz, len: e - s, dp, kind: r.kind, l: r.l }); } s = null; } if (end) break; } }
  // the large buildings that stand on no street, in the middle of a block: each a row of its own, its long side the front (not where a street now runs through one: it is gone since the outlines were drawn)
  for (const b of back) { const t = b.a * Math.PI / 180, nx = Math.cos(t), nz = -Math.sin(t), w = b.d / U, dp = Math.min(0.45, b.w / U), h = Math.hypot(w, dp) / 2; let clear = true;
    for (const q of near.get(b.x - h, b.z - h, b.x + h, b.z + h)) for (let u = 0; u < q.len && clear; u += 0.03) { const x = q.x + q.dx * u - b.x, z = q.z + q.dz * u - b.z; clear = Math.abs(x * nx + z * nz) > dp / 2 + 0.04 || Math.abs(x * nz - z * nx) > w / 2 + 0.04; }
    if (clear) out.push({ x: b.x - nx * dp / 2, z: b.z - nz * dp / 2, nx, nz, tx: nz, tz: -nx, len: w, dp, kind: b.ind ? 1 : 2, l: [{ b, al: 0, hw: w / 2 }] }); }
  return { rows: out, off, back: back.length };
}
// No row through another: where two meet, the one that gives up least ground is cut back, at an end or from behind; two back to back meet half way
function apart(rows) {
  const ax = r => [[r.nx, r.nz, r.dp / 2], [r.tx, r.tz, r.len / 2]], mid = r => [r.x + r.nx * r.dp / 2, r.z + r.nz * r.dp / 2], EPS = 0.004; let cuts = 0;
  const over = (a, b) => { const [p, q] = [mid(a), mid(b)]; let m = 1e9; for (const [x, z] of [...ax(a), ...ax(b)]) { let r = 0; for (const [u, v, h] of [...ax(a), ...ax(b)]) r += Math.abs(u * x + v * z) * h; const g = r - Math.abs((p[0] - q[0]) * x + (p[1] - q[1]) * z); if (g < m) m = g; } return m; };
  // how much of r must go for it to clear q: from its far end, its near end, its back
  const need = (r, q) => { const m = mid(q); let t0 = 1e9, t1 = -1e9, o0 = 1e9; for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = m[0] + q.nx * q.dp / 2 * i + q.tx * q.len / 2 * j - r.x, z = m[1] + q.nz * q.dp / 2 * i + q.tz * q.len / 2 * j - r.z, t = x * r.tx + z * r.tz; t0 = Math.min(t0, t); t1 = Math.max(t1, t); o0 = Math.min(o0, x * r.nx + z * r.nz); }
    return [r.len / 2 - t0, t1 + r.len / 2, r.dp - o0]; };
  const cut = (r, k, v) => { v += 0.003; if (k === 2) r.dp -= v; else { r.len -= v; const s = k ? 1 : -1; r.x += r.tx * v / 2 * s; r.z += r.tz * v / 2 * s; } cuts++; };
  for (let pass = 0; pass < 6; pass++) { const G = index(1); rows = rows.filter(r => r.len > 0.034 && r.dp > 0.04); for (const r of rows) { const m = mid(r), h = Math.hypot(r.len, r.dp) / 2; r.bb = [m[0] - h, m[1] - h, m[0] + h, m[1] + h]; G.put(...r.bb, r); } let n = 0; rows.forEach((r, i) => { r.i = i; });
    for (const a of rows) for (const b of G.get(...a.bb)) { if (b.i <= a.i || !(a.len > 0.034 && b.len > 0.034) || over(a, b) < EPS) continue; n++;
      if (a.nx * b.nx + a.nz * b.nz < -0.9) { const g = need(a, b)[2] / 2; if (g < Math.min(a.dp, b.dp) * 0.6) { cut(a, 2, g); cut(b, 2, g); continue; } }
      let low = 1e9, how = null; for (const [r, q] of [[a, b], [b, a]]) need(r, q).forEach((v, k) => { const m = k === 2 ? r.dp : r.len, lost = v * (k === 2 ? r.len * 1.5 : r.dp); if (v < (k === 2 ? r.dp * (r.len < 0.12 ? 0.4 : 0.06) : m - 0.03) && lost < low) { low = lost; how = [r, k, v]; } });
      if (how) cut(...how); else { const r = a.len * a.dp < b.len * b.dp ? a : b; r.len = 0; } }
    if (!n) break; }
  return { rows: rows.filter(r => r.len > 0.034), cuts };
}

// The numbers of a square, 13 characters after its place in the grid (two): a house's width, how far widths spread, depth (the middle one, the one in ten and the nine in
// ten), height the same, the share of buildings wider than a house, their width, depth and height, and the share of a row that is built on
const FIELDS = ['w', 'wv', 'd', 'd0', 'd1', 'h', 'h0', 'h1', 'ws', 'ww', 'wd', 'wh', 'fill'], SCALE = [0.15, 0.1, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 1 / 63, 0.6, 0.6, 0.4, 1 / 63], BASE = [4, 0, 5, 5, 5, 2, 2, 2, 0, 12, 5, 2, 0];
function squares(B, rows, left, top, n) {
  const own = new Map(), key = (x, z) => Math.floor((z - top) / CELL) * n + Math.floor((x - left) / CELL), of = k => { if (!own.has(k)) own.set(k, { B: [], long: 0, built: 0 }); return own.get(k); };
  for (const b of B) if (b.on && !b.core && !b.ind && b.area <= 1500) of(key(b.x, b.z)).B.push(b);
  for (const r of rows) if (!r.kind) { const o = of(key(r.x, r.z)); o.long += r.len; let s = 0, e = -1e9; for (const p of r.l.slice().sort((p, q) => p.al - q.al)) { s += Math.max(0, p.al + p.hw - Math.max(e, p.al - p.hw)); e = Math.max(e, p.al + p.hw); } o.built += Math.min(r.len, s * r.len / (e - Math.min(...r.l.map(p => p.al - p.hw)))); }
  const out = []; for (const k of [...own.keys()].sort((a, b) => a - b)) { const o = own.get(k); if (!rows.some(r => key(r.x, r.z) === k)) continue; let L = o.B;
    for (let q = 1; q < 4 && L.length < 24; q++) { L = []; for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { const m = own.get(k + i * n + j); if (m) L = L.concat(m.B); } }   // (a square with few houses takes its neighbours' in)
    const H = L.filter(b => b.house), W = L.filter(b => !b.house); if (H.length < 5) continue; const w = H.map(b => b.on.w), v = [w.reduce((s, x) => s + x, 0) / w.length, at(w, 0.9) - at(w, 0.1), ...[0.5, 0.1, 0.9].map(p => at(H.map(b => b.on.d), p)), ...[0.5, 0.1, 0.9].map(p => at(H.map(b => b.h).filter(h => h > 2), p)),
      W.length / L.length, W.length ? at(W.map(b => b.on.w), 0.5) : 15, W.length ? at(W.map(b => b.on.d), 0.5) : 20, W.length ? at(W.map(b => b.h).filter(h => h > 2), 0.5) : 10, o.long ? o.built / o.long : 0.95];
    out.push(pack(k, 2) + v.map((x, i) => c64((x - BASE[i]) / SCALE[i])).join('')); }
  return out;
}
// The rows of a chunk, by the straight lines they stand on (a street's one side is one line from block to block). A line, five characters: which way its rows face, how far it lies from
// the chunk's middle, how many entries follow; an entry, three: how far from the end of the one before it, how long, how deep against the square's middle depth (DEEP; 6: industry, 7: one large
// building, and a fourth character then tells how deep); of no length: only further on
const DEEP = [0.45, 0.6, 0.75, 0.9, 1, 1.2];
function lines(rows, depthAt) {
  const by = new Map(); for (const r of rows) { const k = Math.floor((r.x + r.nx * 0.05) / CS) * 65536 + Math.floor((r.z + r.nz * 0.05) / CS); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const out = {}; let entries = 0, count = 0; for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) { const cx = (Math.floor(k / 65536) + 0.5) * CS, cz = (k % 65536 + 0.5) * CS, L = [];
    l.sort((a, b) => b.len - a.len || a.x - b.x || a.z - b.z);
    for (const r of l) { let best = null, low = 0.012; for (const q of L) { if (q.nx * r.nx + q.nz * r.nz < 0.99) continue; const d = Math.max(...[-1, 1].map(s => Math.abs((r.x + r.tx * r.len / 2 * s - cx) * q.nx + (r.z + r.tz * r.len / 2 * s - cz) * q.nz - q.o))); if (d < low) { low = d; best = q; } }
      if (!best) { const a = Math.round((Math.atan2(r.nz, r.nx) / (2 * Math.PI) + 1) * 4096) % 4096, t = a * Math.PI / 2048; best = { a, nx: Math.cos(t), nz: Math.sin(t), l: [] }; const o = Math.round(((r.x - cx) * best.nx + (r.z - cz) * best.nz + 9) / 18 * 4095); best.ob = o; best.o = o / 4095 * 18 - 9; L.push(best); } best.l.push(r); }
    let s = ''; for (const q of L) { const tx = q.nz, tz = -q.nx, span = r => { const m = (r.x - cx) * tx + (r.z - cz) * tz; return [m - r.len / 2, m + r.len / 2]; }; q.l.sort((a, b) => span(a)[0] - span(b)[0]); let p = -9, e = '', n = 0, all = '';
      const head = () => { if (n) { all += pack(q.a * 4096 * 64 + q.ob * 64 + n, 5) + e; count++; entries += n; } p = -9; e = ''; n = 0; };
      const add = (gap, len, d, dp) => { if (n === 63) { const at = p; head(); let g = at + 9 + gap * STEP; gap = Math.round(g / STEP); } while (gap > 511) { e += pack(511 * 512, 3); gap -= 511; p += 511 * STEP; n++; } e += pack(gap * 512 + len * 8 + d, 3) + (d > 5 ? c64(dp * 100) : ''); p += (gap + len) * STEP; n++; };
      for (const r of q.l) { const [a, b] = span(r); let g = Math.max(0, Math.ceil((a - p) / STEP - 0.3)), m = Math.floor((b - p) / STEP + 0.3) - g; if (m < 2) { if (b - a < 0.034) continue; m = 2; }
        const f = r.dp / depthAt(r.x, r.z), d = r.kind === 1 ? 6 : r.kind === 2 ? 7 : DEEP.reduce((s, v, i) => Math.abs(v - f) < Math.abs(DEEP[s] - f) ? i : s, 0);
        while (m > 63) { add(g, 60, d, r.dp); g = 0; m -= 60; } add(g, m, d, r.dp); }
      head(); s += all; }
    if (s) out[k] = s; }
  return { out, entries, count };
}

(async () => {
  const win = { M3D: {}, Worker: true }, ctx = vm.createContext({ window: win }); for (const f of ['data/geo.js', 'js/geom.js', 'js/map3d/avenues.js', 'js/map3d/garden.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });   // (the repository's own files)
  const G = win.Geom, proj = p => G.proj(p), left = win.M3D.garden.left, top = win.M3D.garden.top, n = 100 / CELL;
  // the ground of industry: a parcel where most of what is not homes makes, stores or mends things, and nobody lives
  const I = index(1), B = []; let parcels = 0;
  await table('industry', 'c5ge-t6pj', 'pdr,total_comm,resunits,the_geom', 'pdr > 0', 20000, r => { if (num(r.pdr) < 0.5 * num(r.total_comm) || num(r.resunits)) return; for (const q of polysOf(r.the_geom)) { const p = q.map(proj), X = p.map(v => v[0]), Z = p.map(v => v[1]); parcels++; I.put(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), p); } });
  const inside = (p, x, z) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; };
  const read = await table('footprints', 'ynuv-fyni', 'hgt_median_m,shape', null, 20000, r => { for (const q of polysOf(r.shape)) { const b = boxOf(q); if (!b) continue; [b.x, b.z] = proj([b.lon, b.lat]); b.h = num(r.hgt_median_m); b.house = b.w <= HOUSE_W && b.d <= HOUSE_D; b.core = b.lon > CORE[0] && b.lon < CORE[2] && b.lat > CORE[1] && b.lat < CORE[3]; b.ind = [...I.get(b.x, b.z, b.x, b.z)].some(p => inside(p, b.x, b.z)); B.push(b); } });
  const S = streets(win), first = rowsOf(B, S), { rows, cuts } = apart(first.rows), cells = squares(B, rows, left, top, n), D = new Map(cells.map(s => [A64.indexOf(s[0]) * 64 + A64.indexOf(s[1]), A64.indexOf(s[4]) * SCALE[2] + BASE[2]]));
  const depthAt = (x, z) => (D.get(Math.floor((z - top) / CELL) * n + Math.floor((x - left) / CELL)) || 16) / U, { out: chunks, entries, count } = lines(rows, depthAt);
  const kinds = [0, 1, 2].map(k => rows.filter(r => r.kind === k).length), text = '// Generated by tools/rows3d.js (do not edit by hand): the size of San Francisco\'s houses and the rows they stand in, for js/map3d/fabric.js.\n'
    + '// From San Francisco\'s Building Footprints (DataSF ynuv-fyni, public domain, PDDL: drawn in 2010, split and measured since) and San Francisco Land Use (DataSF c5ge-t6pj, CC0). Worked out from their\n'
    + '// shapes: a row is one front line to the nearest 3 m, a large building a plain rectangle; no house\'s own outline, address or name is kept. cells: squares of `cell` map units from left, top, 15 characters each (tools/rows3d.js FIELDS); rows: by chunk, the lines rows stand on (lines there).\n'
    + 'window.M3D = window.M3D || {}; window.M3D.rowData = ' + JSON.stringify({ left, top, cell: CELL, across: n, step: STEP, scale: SCALE.map(v => +v.toFixed(5)), base: BASE, deep: DEEP, cells: cells.join(''), rows: chunks }) + ';\n';
  fs.writeFileSync(path.join(root, 'js/map3d/rowdata.js'), text);
  console.log(`${read} records, ${B.length} outlines of ${LEAST} m2 or more (${B.filter(b => b.house).length} of a house's size, ${B.filter(b => b.core).length} in the core), ${parcels} industrial parcels; ${first.off} outlines on no street, ${first.back} of them large`);
  console.log(`${S.length} pieces of street; ${rows.length} rows (${kinds[0]} homes, ${kinds[1]} industry, ${kinds[2]} large buildings), ${cuts} cut back; ${entries} entries on ${count} lines in ${Object.keys(chunks).length} chunks; ${cells.length} squares`);
  console.log(`requests sent now: ${stats.asked} (${stats.bytes} bytes); pages read from disk: ${stats.fromDisk}`);
  console.log(`js/map3d/rowdata.js: ${text.length} bytes raw, ${zlib.gzipSync(Buffer.from(text), { level: 9 }).length} gzipped`);
})().catch(e => { console.error('rows3d: ' + e.stack); process.exit(1); });
