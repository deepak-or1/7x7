#!/usr/bin/env node
// Makes js/map3d/coastdata.js: the real coast of the 3D map's area (the shoreline, inland water, beaches, piers and breakwaters,
// the cliffs along the shore and the soft shore of marsh and mud flats), from OpenStreetMap through the Overpass API.
//
//   node tools/coast3d.js --raw <dir> [--pictures <dir>] [--far-m 30] [--mid-m 6] [--near-m 3] [--water-ha 25] [--soft-ha 25]
//     [--pier-m 100] [--beach-ha 0.5] [--rel-tol 0.05]
//
// --raw: where the Overpass answers live (<dir>/<piece>.json, with the query sent beside it as <piece>.query). A piece is
// queried only when its file is missing, so a second run needs no network. A piece the server refuses as too big (its answer
// says it timed out or ran out of memory) is asked again in four parts, and a <piece>.split file beside them records that, so a
// later run reads the parts. The answers are treated as untrusted data: size limit, JSON only, type checks on every field used,
// nothing in them is ever run.
// --pictures: also write the pictures there (bay.png, sf.png, vegas.png: shore lines with their land side marked, water by kind,
// beaches in sand, piers, cliffs, soft shore; sf-overlay.png: the map's blocks today in grey under the real shore in red) and
// print the checks (lengths and counts per kind and area, the named features, the land side at ten points, how far the blocks
// drawn today are from the real San Francisco shore, a round trip of the packed file).
// --far-m, --mid-m, --near-m: the Douglas-Peucker tolerances on the open coast and the far bays (default 30 m), along the bay's
// urban shore (Oakland, Alameda, Berkeley, Sausalito, Tiburon, the Peninsula's bay side; default 6 m), and inside San Francisco
// and on the Strip (default 3 m).
// --water-ha: the smallest water kept outside San Francisco and the Strip (default 25 ha; 0.5 ha inside them). --soft-ha: the
// smallest marsh or mud flat (default 25 ha). --pier-m, --beach-ha: the shortest pier and smallest unnamed beach kept on the far
// coast (defaults 100 m, 0.5 ha; 40 m and 0.2 ha in San Francisco, on the Strip and along the urban shore). --rel-tol: on the far
// coast a large water or soft shape is simplified to this share of its side (the square root of its area) when that is more
// than --far-m (default 0.05: 158 m for 1,000 ha, 450 m for Lake Berryessa's 8,000 ha).
// The task asked for 15 m on the far coast, 6 ha of water, 10 ha of soft shore, 40 m piers and 0.2 ha beaches everywhere; that
// makes the file about 266 KB (184 KB gzipped) against a budget of 220 KB (110 KB gzipped). The defaults above are what fits,
// with room to spare (gzip programs differ: macOS gzip -9 gives about 1.7 KB more than Node's zlib): about 151 KB (103 KB gzipped
// by Node's zlib at level 9).
//
// Areas (bounds from the places in data/geo.js, run in a sandbox: it is the repo's own file): bay (every place of the Bay plus
// 0.03 degrees) and vegas (the Strip plus 0.03 degrees). Asked for, per piece of the area:
//   coast  ways with natural=coastline, and the relations with place=island or islet that have them as members (for the names)
//   feat   natural=water and landuse=reservoir or salt_pond (ways at least 860 m round, the least a 6 ha shape can measure;
//          relations all), natural=beach, man_made=pier, breakwater, groyne, natural=cliff, natural=wetland or mud and tidal=yes
//          (ways at least 1,100 m round, the least for 10 ha; relations all)
//   sf     natural=water and landuse=reservoir ways at least 245 m round (0.5 ha) inside San Francisco (the Strip's feat piece
//          uses the same limit)
// What is kept:
//   shore  the coastline ways joined head to tail (OpenStreetMap draws a coastline way with the land on its left; a joined line
//          keeps that direction) into closed rings (islands) and open lines, clipped to the area's box; rings under 0.2 ha
//          dropped unless named (a ring's name: the place=island or islet relation, or the closed way's own name tag)
//   water  outer rings (holes dropped) of --water-ha or more, 0.5 ha in San Francisco and on the Strip (by the shape's centre);
//          kind from the tags: salt pond (landuse=salt_pond, water=salt_pond or salt_pool; salt=yes alone is not one: Lake
//          Merritt), reservoir, river or canal, lagoon, pond or basin, else lake; the same water mapped twice (bounding boxes and areas within 15%) keeps the one with more points
//   beach  natural=beach outer rings of 0.2 ha or more (--beach-ha on the far coast), or named
//   pier   man_made=pier, breakwater, groyne 40 m or longer (--pier-m on the far coast) (a line's length; an area's longest span): a closed way or a
//          multipolygon is an area, an open way a line
//   cliff  natural=cliff lines, only the stretches within 300 m of the shore (OpenStreetMap draws a cliff with its foot on the
//          right)
//   soft   natural=wetland (marsh), natural=mud or wetland=tidalflat (mud and tidal flats), other tidal=yes areas: outer rings of
//          --soft-ha or more with a point within 100 m of the shore
// Simplified (Douglas-Peucker, tolerance by where each point is; pier areas at most 3 m; --rel-tol for large far shapes). The
// queries ask for the task's own limits (6 ha, 10 ha), so the size options can be changed with no new fetch. No packages.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), https = require('https'), vm = require('vm');
const root = path.join(__dirname, '..');

const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const RAW = arg('--raw'), PICS = arg('--pictures'), FAR_M = +arg('--far-m', 30), MID_M = +arg('--mid-m', 6), NEAR_M = +arg('--near-m', 3);
const WATER_HA = +arg('--water-ha', 25), SOFT_HA = +arg('--soft-ha', 25), PIER_M = +arg('--pier-m', 100), BEACH_HA = +arg('--beach-ha', 0.5), REL = +arg('--rel-tol', 0.05);
const USAGE = 'usage: node tools/coast3d.js --raw <dir> [--pictures <dir>] [--far-m 30] [--mid-m 6] [--near-m 3] [--water-ha 25] [--soft-ha 25] [--pier-m 100] [--beach-ha 0.5] [--rel-tol 0.05]';
if (!RAW || ![FAR_M, MID_M, NEAR_M].every(v => v >= 0.5 && v <= 200) || !(WATER_HA >= 0.5 && WATER_HA <= 1000 && SOFT_HA >= 1 && SOFT_HA <= 1000 && PIER_M >= 1 && PIER_M <= 2000 && BEACH_HA >= 0 && BEACH_HA <= 100 && REL >= 0 && REL <= 0.1)) { console.error(USAGE); process.exit(2); }

// ---------- the map's areas (bbox: [west, south, east, north]) ----------
const win = {}; vm.runInContext(fs.readFileSync(path.join(root, 'data/geo.js'), 'utf8'), vm.createContext({ window: win }), { filename: 'data/geo.js' });
const region = {}; win.GEO.hoods.forEach(h => { region[h.name] = h.region; });
function boundsOf(test) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  win.HP.forEach(h => { if (!test(region[h.name])) return; h.polys.forEach(p => p.forEach(r => r.forEach(([x, y]) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }))); });
  return b;
}
const r4 = v => Math.round(v * 1e4) / 1e4, grow = (b, m) => [b[0] - m, b[1] - m, b[2] + m, b[3] + m].map(r4);
const BAY = grow(boundsOf(r => r && r !== 'vegas'), 0.03), LV = grow(boundsOf(r => r === 'vegas'), 0.03), SF = grow(boundsOf(r => r === 'sf'), 0);
const split = (b, nx, ny, name) => { const out = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ name: `${name}-${j}${i}`, bbox: [b[0] + (b[2] - b[0]) * i / nx, b[1] + (b[3] - b[1]) * j / ny, b[0] + (b[2] - b[0]) * (i + 1) / nx, b[1] + (b[3] - b[1]) * (j + 1) / ny].map(r4) }); return out; };
const inBox = (b, lon, lat) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
// tolerance zones: San Francisco (its places plus about 450 m, so the shore just past the places' edge counts) and the Strip; the
// bay's urban shore; the rest
const SF_FINE = grow(SF, 0.005);
const URBAN = [
  [-122.345, 37.695, -122.200, 37.905], // Oakland, Alameda, San Leandro's north shore, Emeryville, Berkeley, Albany
  [-122.530, 37.820, -122.420, 37.920], // Sausalito, the Marin Headlands' bay shore, Tiburon, Belvedere, Angel Island
  [-122.410, 37.480, -122.180, 37.712], // the Peninsula's bay side: Brisbane to Redwood City
];
const zoneOf = (lon, lat) => inBox(SF_FINE, lon, lat) || inBox(LV, lon, lat) ? 0 : URBAN.some(b => inBox(b, lon, lat)) ? 1 : 2; // 0 city, 1 urban shore, 2 far
const tolAt = (lon, lat) => [NEAR_M, MID_M, FAR_M][zoneOf(lon, lat)];
const fine = (lon, lat) => inBox(SF, lon, lat) || inBox(LV, lon, lat); // the 0.5 ha limit for water
const AREAS = [
  { name: 'bay', box: BAY, pieces: [...split(BAY, 3, 3, 'coast-bay').map(p => ({ ...p, q: 'coast' })), ...split(BAY, 3, 3, 'feat-bay').map(p => ({ ...p, q: 'feat', wmin: 860 })), { name: 'sf-water', bbox: grow(SF, 0.01), q: 'sfwater', wmin: 245 }] },
  { name: 'vegas', box: LV, pieces: [{ name: 'feat-vegas', bbox: LV, q: 'feat', wmin: 245 }] },
];
function query(p) {
  const b = `${p.bbox[1]},${p.bbox[0]},${p.bbox[3]},${p.bbox[2]}`; // Overpass order: south, west, north, east
  if (p.q === 'coast') return `[out:json][timeout:240];way["natural"="coastline"](${b})->.c;.c out geom;rel(bw.c)["place"~"^(island|islet)$"];out body;`;
  const w = p.wmin, water = [`way["natural"="water"](${b})(if:length() >= ${w});`, `way["landuse"~"^(reservoir|salt_pond)$"](${b})(if:length() >= ${w});`];
  if (p.q === 'sfwater') return `[out:json][timeout:240];(${water.join('')});out geom;`;
  const sets = [...water, `relation["natural"="water"](${b});`, `relation["landuse"~"^(reservoir|salt_pond)$"](${b});`,
    `way["natural"="beach"](${b});`, `relation["natural"="beach"](${b});`,
    `way["man_made"~"^(pier|breakwater|groyne)$"](${b});`, `relation["man_made"~"^(pier|breakwater|groyne)$"](${b});`,
    `way["natural"="cliff"](${b});`,
    `way["natural"~"^(wetland|mud)$"](${b})(if:length() >= 1100);`, `relation["natural"~"^(wetland|mud)$"](${b});`,
    `way["tidal"="yes"](${b})(if:length() >= 1100);`, `relation["tidal"="yes"](${b});`];
  return `[out:json][timeout:240];(${sets.join('')});out geom;`;
}

// ---------- fetching (each piece once, kept on disk) ----------
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const MAX_BODY = 300 << 20;
const stats = { queries: 0, answers: 0, bytesFetched: 0, fromDisk: 0, bytesDisk: 0, splits: [] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function post(url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url), data = Buffer.from('data=' + encodeURIComponent(body));
    const req = https.request({ hostname: u.hostname, path: u.pathname, method: 'POST', timeout: 360000,
      headers: { 'User-Agent': 'map-data-fetch/1.0', 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': data.length } }, res => {
      const parts = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > MAX_BODY) { req.destroy(new Error('answer over size limit')); return; } parts.push(d); });
      res.on('end', () => resolve({ status: res.statusCode, type: String(res.headers['content-type'] || ''), body: Buffer.concat(parts) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(data);
  });
}
const TOO_BIG = /timed out|out of memory|runtime limit/i;
function parseAnswer(buf) {
  if (buf.length > MAX_BODY) throw new Error('answer over size limit');
  const j = JSON.parse(buf.toString('utf8'));
  if (!j || typeof j !== 'object' || !Array.isArray(j.elements)) throw new Error('answer has no elements list');
  if (typeof j.remark === 'string' && /error|timed out|out of memory/i.test(j.remark)) { const e = new Error('server remark: ' + j.remark.slice(0, 200)); e.tooBig = TOO_BIG.test(j.remark); throw e; }
  return j;
}
let fetchedBefore = false;
async function piece(p, depth = 0) {
  const file = path.join(RAW, p.name + '.json'), splitFile = path.join(RAW, p.name + '.split'), q = query(p);
  if (fs.existsSync(file)) {
    const b = fs.readFileSync(file); stats.fromDisk++; stats.bytesDisk += b.length;
    const qf = file.replace(/\.json$/, '.query'); if (fs.existsSync(qf) && fs.readFileSync(qf, 'utf8') !== q) console.log(`  note: ${p.name}.json was fetched with another query (the bounds moved?); delete it to fetch again`);
    return parseAnswer(b).elements;
  }
  const parts = () => split(p.bbox, 2, 2, p.name).map(c => ({ ...p, ...c }));
  const inParts = async why => { stats.splits.push(`${p.name} (${why})`); const out = []; for (const c of parts()) out.push(...await piece(c, depth + 1)); return out; };
  if (fs.existsSync(splitFile)) return inParts('split before: ' + fs.readFileSync(splitFile, 'utf8').slice(0, 120));
  let lastErr;
  // A "busy" answer (429, 502, 503, 504: the server asks for backoff) is retried after 30, 60, 120 s; any other refusal, or a
  // fourth busy answer, moves on to the next server, and when both have refused the run stops. An answer that says the piece
  // is too big splits it in four (at most twice over).
  for (const url of SERVERS) for (let attempt = 0; attempt < 4; attempt++) {
    if (fetchedBefore) await sleep(attempt ? 30000 * 2 ** (attempt - 1) : 6000); // be polite between queries
    fetchedBefore = true;
    let r;
    try { r = await post(url, q); } catch (e) { lastErr = `${url}: ${e.message}`; console.log('  refused or failed: ' + lastErr); break; }
    stats.queries++; stats.bytesFetched += r.body.length;
    if (r.status !== 200 || !/json/.test(r.type)) {
      lastErr = `${url}: HTTP ${r.status} ${r.type} ${r.body.toString('utf8', 0, 160).replace(/\s+/g, ' ')}`; console.log(`  refused (try ${attempt + 1}): ` + lastErr);
      if ([429, 502, 503, 504].includes(r.status)) continue; break;
    }
    let j;
    try { j = parseAnswer(r.body); } catch (e) {
      if (!e.tooBig) throw e;
      if (depth >= 2) throw new Error(`piece ${p.name} is still too big after two splits; stopping. ${e.message}`);
      console.log(`  ${p.name} too big for the server (${e.message}); asking in four parts`);
      fs.mkdirSync(RAW, { recursive: true }); fs.writeFileSync(splitFile, e.message);
      return inParts(e.message);
    }
    stats.answers++;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file.replace(/\.json$/, '.query'), q);
    fs.writeFileSync(file + '.part', r.body); fs.renameSync(file + '.part', file);
    console.log(`  fetched ${p.name} from ${new URL(url).hostname}: ${r.body.length} bytes, ${j.elements.length} elements`);
    return j.elements;
  }
  throw new Error(`every server refused piece ${p.name}; stopping. Last: ${lastErr}`);
}

// ---------- geometry ----------
const KY = 111320, kxAt = lat => 111320 * Math.cos(lat * Math.PI / 180);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const str = (t, k, max) => typeof t[k] === 'string' ? t[k].trim().slice(0, max) : '';
const distLL = (a, b) => Math.hypot((b[0] - a[0]) * kxAt((a[1] + b[1]) / 2), (b[1] - a[1]) * KY); // metres
const lenLL = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += distLL(pts[i - 1], pts[i]); return s; };
const ringLen = r => lenLL(r) + (r.length > 1 ? distLL(r[r.length - 1], r[0]) : 0);
const key = p => p[0].toFixed(7) + ',' + p[1].toFixed(7);
const sArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
function pip(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function segDist2(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t - px, qy = ay + dy * t - py; return qx * qx + qy * qy; }
const local = ll => { const c = ll.reduce((s, p) => [s[0] + p[0] / ll.length, s[1] + p[1] / ll.length], [0, 0]), kx = kxAt(c[1]); return { c, m: ll.map(([lon, lat]) => [(lon - c[0]) * kx, (lat - c[1]) * KY]) }; };
const signedM2 = ll => sArea(local(ll).m); // > 0: counter-clockwise (x east, y north)
const hectares = ll => Math.abs(signedM2(ll)) / 1e4;
const bboxOf = ll => ll.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
function centreOf(ll) { const c = local(ll); let a = 0, cx = 0, cy = 0; const r = c.m; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; } a *= 3; const kx = kxAt(c.c[1]); return a ? [c.c[0] + cx / a / kx, c.c[1] + cy / a / KY] : ll[0]; }
// the longest span of a shape: the largest distance between two of its points (exact up to 3,000 points, else two sweeps)
function span(ll) {
  if (ll.length > 3000) { let a = ll[0], b = a, d = 0; for (let s = 0; s < 2; s++) { for (const p of ll) { const e = distLL(a, p); if (e > d) { d = e; b = p; } } a = b; d = 0; } let m = 0; for (const p of ll) m = Math.max(m, distLL(a, p)); return m; }
  let m = 0; for (let i = 0; i < ll.length; i++) for (let j = i + 1; j < ll.length; j++) m = Math.max(m, distLL(ll[i], ll[j])); return m;
}
// Douglas-Peucker in local metres with a tolerance per point: an open line keeps its ends; a ring (without its closing point)
// keeps the point farthest from the first as an anchor
function simplifyLine(ll, tolOf) {
  if (ll.length <= 2) return ll;
  const lat0 = ll[0][1], kx = kxAt(lat0), m = ll.map(([lon, lat]) => [(lon - ll[0][0]) * kx, (lat - lat0) * KY]);
  const n = ll.length, keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let mi = -1, worst = 0;
    for (let i = a + 1; i < b; i++) { const over = Math.sqrt(segDist2(m[i][0], m[i][1], m[a][0], m[a][1], m[b][0], m[b][1])) - tolOf(ll[i]); if (over > worst) { worst = over; mi = i; } }
    if (mi >= 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return ll.filter((_, i) => keep[i]);
}
function simplifyRing(ll, tolOf) {
  if (ll.length <= 4) return ll;
  const { m: r } = local(ll);
  let k = 0, md = -1; for (let i = 1; i < r.length; i++) { const d = (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2; if (d > md) { md = d; k = i; } }
  const n = r.length, keep = new Uint8Array(n); keep[0] = keep[k] = 1; const stack = [[0, k], [k, n]];
  while (stack.length) {
    const [a, b] = stack.pop(), A = r[a], B = r[b % n]; let mi = -1, worst = 0;
    for (let i = a + 1; i < b; i++) { const over = Math.sqrt(segDist2(r[i][0], r[i][1], A[0], A[1], B[0], B[1])) - tolOf(ll[i]); if (over > worst) { worst = over; mi = i; } }
    if (mi >= 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return ll.filter((_, i) => keep[i]);
}
const tolPt = p => tolAt(p[0], p[1]);
// [{lat, lon}, ...] -> [[lon, lat], ...] with type checks; null when unusable
function llLine(g) {
  if (!Array.isArray(g) || g.length < 2 || g.length > 200000) return null;
  const r = []; for (const p of g) { if (!p || !isNum(p.lat) || !isNum(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return null; r.push([p.lon, p.lat]); }
  return r;
}
const closedLL = r => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
// join a multipolygon's outer member ways into closed rings (holes, role "inner", are left out)
function joinRings(members) {
  const segs = []; for (const m of members) { if (!m || m.type !== 'way' || (m.role !== 'outer' && m.role !== '')) continue; const g = llLine(m.geometry); if (g) segs.push(g); }
  if (segs.length > 20000) return [];
  const rings = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (segs.length) {
    let cur = segs.shift(), guard = 0;
    while (!same(cur[0], cur[cur.length - 1]) && guard++ < 20000) {
      const end = cur[cur.length - 1]; const i = segs.findIndex(s => same(s[0], end) || same(s[s.length - 1], end));
      if (i < 0) break; const s = segs.splice(i, 1)[0]; cur = cur.concat((same(s[0], end) ? s : s.slice().reverse()).slice(1));
    }
    if (closedLL(cur)) rings.push(cur);
  }
  return rings;
}
// the runs of a line inside a box, each with one point beyond the box at either end so it reaches the edge
function segCrossesBox(a, c, b) { for (let k = 1; k < 16; k++) { const t = k / 16; if (inBox(b, a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t)) return true; } return false; }
function clip(pts, b) {
  const runs = []; let cur = null;
  for (let i = 0; i < pts.length; i++) {
    const inside = inBox(b, pts[i][0], pts[i][1]);
    if (inside) { if (!cur) { cur = i > 0 ? [pts[i - 1]] : []; runs.push(cur); } cur.push(pts[i]); }
    else if (cur) { cur.push(pts[i]); cur = null; }
    else if (i > 0 && segCrossesBox(pts[i - 1], pts[i], b)) runs.push([pts[i - 1], pts[i]]);
  }
  return runs.filter(r => r.length >= 2);
}
// a grid of segments in lon/lat for "how far to the nearest one" (metres), with a tag per segment
class SegIndex {
  constructor(G = 0.004) { this.G = G; this.cells = new Map(); this.segs = []; this.stamp = null; }
  add(a, b, tag) {
    const s = this.segs.length; this.segs.push([a, b, tag]); const G = this.G;
    for (let i = Math.floor(Math.min(a[0], b[0]) / G); i <= Math.floor(Math.max(a[0], b[0]) / G); i++) for (let j = Math.floor(Math.min(a[1], b[1]) / G); j <= Math.floor(Math.max(a[1], b[1]) / G); j++) { const k = i + ',' + j; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(s); }
  }
  addLine(pts, closed, tag) { for (let i = 1; i < pts.length; i++) this.add(pts[i - 1], pts[i], tag); if (closed && pts.length > 2) this.add(pts[pts.length - 1], pts[0], tag); }
  // the nearest segment within maxM: { d, s: [a, b, tag], t } or null
  nearest(lon, lat, maxM) {
    if (!this.stamp || this.stamp.length < this.segs.length) this.stamp = new Int32Array(this.segs.length + 1024);
    this.mark = (this.mark || 0) + 1;
    const G = this.G, kx = kxAt(lat), rx = Math.ceil(maxM / (G * kx)) + 1, ry = Math.ceil(maxM / (G * KY)) + 1, ci = Math.floor(lon / G), cj = Math.floor(lat / G);
    let best = null, bd = maxM * maxM;
    for (let i = ci - rx; i <= ci + rx; i++) for (let j = cj - ry; j <= cj + ry; j++) {
      const c = this.cells.get(i + ',' + j); if (!c) continue;
      for (const s of c) { if (this.stamp[s] === this.mark) continue; this.stamp[s] = this.mark; const [a, b] = this.segs[s], d = segDist2(0, 0, (a[0] - lon) * kx, (a[1] - lat) * KY, (b[0] - lon) * kx, (b[1] - lat) * KY); if (d <= bd) { bd = d; best = this.segs[s]; } }
    }
    return best ? { d: Math.sqrt(bd), s: best } : null;
  }
}

// ---------- the shoreline: coastline ways joined head to tail ----------
function shoreline(area, elements) {
  const ways = new Map(), islands = [];
  for (const e of elements) {
    if (!e || typeof e !== 'object' || !isNum(e.id)) continue;
    const t = e.tags && typeof e.tags === 'object' ? e.tags : {};
    if (e.type === 'way' && t.natural === 'coastline' && !ways.has(e.id)) { const pts = llLine(e.geometry); if (pts) ways.set(e.id, { id: e.id, pts, a: key(pts[0]), b: key(pts[pts.length - 1]), name: /^(island|islet)$/.test(t.place || '') || closedLL(pts) ? str(t, 'name', 80) : '', len: lenLL(pts) }); }
    else if (e.type === 'relation' && /^(island|islet)$/.test(t.place || '') && Array.isArray(e.members) && !islands.some(r => r.id === e.id)) islands.push({ id: e.id, name: str(t, 'name', 80), ways: new Set(e.members.filter(m => m && m.type === 'way' && isNum(m.ref)).map(m => m.ref)) });
  }
  const W = [...ways.values()], starts = new Map(), ends = new Map(), add = (m, k, w) => { if (!m.has(k)) m.set(k, []); m.get(k).push(w); };
  W.forEach(w => { add(starts, w.a, w); add(ends, w.b, w); });
  // a node where two ways start, or two end, is a way drawn the wrong way round (or a crossing): counted, not joined
  let clash = 0; for (const m of [starts, ends]) for (const v of m.values()) if (v.length > 1) clash++;
  const used = new Set(), chains = [];
  for (const w0 of W) {
    if (used.has(w0)) continue;
    let h = w0; const back = new Set([w0]);
    for (;;) { const p = (ends.get(h.a) || []).filter(o => !used.has(o)); if (p.length !== 1 || back.has(p[0])) break; back.add(p[0]); h = p[0]; }
    used.add(h); let pts = h.pts.slice(); const members = [h];
    for (;;) { const k = key(pts[pts.length - 1]); if (members.length > 1 && k === key(pts[0])) break; const nx = (starts.get(k) || []).filter(o => !used.has(o)); if (nx.length !== 1) break; used.add(nx[0]); members.push(nx[0]); pts = pts.concat(nx[0].pts.slice(1)); }
    chains.push({ pts, members, closed: closedLL(pts) });
  }
  // names of the closed rings: the island relations whose member ways make up 15% or more of the ring's length, else a way's own name
  const ringName = members => {
    const total = members.reduce((s, m) => s + m.len, 0), score = new Map();
    for (const r of islands) { let l = 0; for (const m of members) if (r.ways.has(m.id)) l += m.len; if (l > 0.15 * total && r.name) score.set(r.name, (score.get(r.name) || 0) + l); }
    const ns = [...score.entries()].sort((x, y) => y[1] - x[1]).map(x => x[0]);
    if (!ns.length) { const own = members.filter(m => m.name).sort((x, y) => y.len - x.len)[0]; if (own) ns.push(own.name); }
    return ns.slice(0, 2).join(' / ');
  };
  // clip to the area's box: a ring wholly inside stays a ring, everything else becomes open runs
  const raw = [];
  for (const c of chains) {
    if (c.closed && c.pts.every(p => inBox(area.box, p[0], p[1]))) { raw.push({ closed: true, ll: c.pts.slice(0, -1), name: ringName(c.members), ids: c.members.map(m => m.id), osmPts: c.pts.length - 1 }); continue; }
    let runs = clip(c.pts, area.box);
    // a ring cut by the box: its first and last runs meet at the ring's first point and are one run
    if (c.closed && runs.length > 1 && inBox(area.box, c.pts[0][0], c.pts[0][1])) { const f = runs.shift(), l = runs.pop(); runs.push(l.concat(f.slice(1))); }
    for (const r of runs) raw.push({ closed: false, ll: r, name: '', ids: c.members.map(m => m.id), osmPts: r.length });
  }
  // the box edge: the ends of a run that lie beyond the box (or within 200 m of its edge) are where it leaves the area
  const nearEdge = p => { const kx = kxAt(p[1]); return !inBox(area.box, p[0], p[1]) || (p[0] - area.box[0]) * kx < 200 || (area.box[2] - p[0]) * kx < 200 || (p[1] - area.box[1]) * KY < 200 || (area.box[3] - p[1]) * KY < 200; };
  const loose = []; raw.filter(r => !r.closed).forEach(r => { for (const [p, which] of [[r.ll[0], 'start'], [r.ll[r.ll.length - 1], 'end']]) if (!nearEdge(p)) loose.push({ p, which, ids: r.ids }); });
  for (const r of raw) { r.ha = r.closed ? hectares(r.ll) : 0; r.ccw = r.closed ? signedM2(r.ll) > 0 : null; r.lenM = r.closed ? ringLen(r.ll) : lenLL(r.ll); }
  const kept = [], dropped = [];
  for (const r of raw) {
    if (r.closed && r.ha < 0.2 && !r.name) { dropped.push(r); continue; }
    r.out = r.closed ? simplifyRing(r.ll, tolPt) : simplifyLine(r.ll, tolPt);
    if (r.closed && r.out.length < 3) { dropped.push(r); continue; }
    kept.push(r);
  }
  return { ways: W.length, islands, chains: chains.length, clash, raw, kept, dropped, loose };
}

// ---------- the features: water, beaches, piers, cliffs, soft shore ----------
const WATER_KIND = ['lake', 'reservoir', 'river or canal', 'salt pond', 'lagoon', 'pond or basin'];
const PIER_KIND = ['pier', 'breakwater', 'groyne'], SOFT_KIND = ['marsh', 'mud or tidal flat', 'other tidal'];
function waterKind(t) {
  const w = typeof t.water === 'string' ? t.water : '', lu = typeof t.landuse === 'string' ? t.landuse : '';
  if (lu === 'salt_pond' || /^(salt_pond|salt_pool|salt|evaporation_pond|salt_evaporation_pond)$/.test(w)) return 3; // (salt=yes alone is salt water, Lake Merritt, not a pond)
  if (w === 'reservoir' || lu === 'reservoir') return 1;
  if (/^(river|canal|stream|ditch|drain|oxbow|riverbank|rapids|tidal_channel|stream_pool)$/.test(w) || t.waterway === 'riverbank') return 2;
  if (w === 'lagoon') return 4;
  if (/^(pond|basin|wastewater|reflecting_pool|fountain|pool|fishpond|moat|lock|treatment|sewage)$/.test(w)) return 5;
  return 0;
}
// what an element is for this file, first match wins: pier, beach, water, cliff, soft
function classOf(t) {
  if (typeof t.man_made === 'string' && /^(pier|breakwater|groyne)$/.test(t.man_made)) return { list: 'pier', kind: PIER_KIND.indexOf(t.man_made) };
  if (t.natural === 'beach') return { list: 'beach', kind: 0 };
  if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'salt_pond') return { list: 'water', kind: waterKind(t) };
  if (t.natural === 'cliff') return { list: 'cliff', kind: 0 };
  if (t.natural === 'wetland') return { list: 'soft', kind: t.wetland === 'tidalflat' ? 1 : 0 };
  if (t.natural === 'mud') return { list: 'soft', kind: 1 };
  if (t.tidal === 'yes') return { list: 'soft', kind: 2 };
  return null;
}
function features(area, elements, shoreIx) {
  const L = { water: [], beach: [], pier: [], cliff: [], soft: [] }, gone = { water: [], beach: [], pier: [], cliff: [], soft: [] }, seen = new Set();
  const near = (p, m) => !!shoreIx.nearest(p[0], p[1], m);
  for (const e of elements) {
    if (!e || typeof e !== 'object' || (e.type !== 'way' && e.type !== 'relation') || !isNum(e.id)) continue;
    const id = e.type + '/' + e.id; if (seen.has(id)) continue; seen.add(id);
    const t = e.tags && typeof e.tags === 'object' ? e.tags : {}, c = classOf(t); if (!c) continue;
    const name = str(t, 'name', 80), line = e.type === 'way' ? llLine(e.geometry) : null;
    if (c.list === 'cliff') {
      if (!line) continue;
      // only the stretches within 300 m of the shore
      let run = []; const runs = []; for (const p of line) { if (near(p, 300)) run.push(p); else { if (run.length > 1) runs.push(run); run = []; } } if (run.length > 1) runs.push(run);
      const kept = runs.filter(r => lenLL(r) >= 30 && inBox(area.box, r[0][0], r[0][1]));
      if (!kept.length) { gone.cliff.push({ id, name, why: 'not within 300 m of the shore' }); continue; }
      kept.forEach((r, i) => L.cliff.push({ id, ring: i, a: 0, name, ll: r, closed: false, lenM: lenLL(r) }));
      continue;
    }
    if (c.list === 'pier' && line && !(closedLL(line) && t.area !== 'no')) { // an open pier or breakwater: a line
      const lenM = lenLL(line);
      const lim = zoneOf(line[0][0], line[0][1]) === 2 ? PIER_M : 40; if (lenM < lim) { gone.pier.push({ id, name, why: `under ${lim} m` }); continue; }
      if (!inBox(area.box, line[0][0], line[0][1])) continue;
      L.pier.push({ id, ring: 0, kind: c.kind, a: 2 * c.kind, name, ll: line, closed: false, lenM, osmPts: line.length });
      continue;
    }
    let rings;
    if (e.type === 'way') rings = line && closedLL(line) ? [line] : [];
    else rings = (t.type === 'multipolygon' || t.type === 'boundary') && Array.isArray(e.members) ? joinRings(e.members) : [];
    if (!rings.length) { gone[c.list].push({ id, name, why: e.type === 'way' ? 'not a closed way' : 'no closed outer ring' }); continue; }
    rings.forEach((r, i) => {
      const ll = r.slice(0, -1), ha = hectares(ll), ctr = centreOf(ll), s = { id, ring: i, kind: c.kind, name, ll, closed: true, ha, c: ctr, osmPts: ll.length, tags: t };
      if (!inBox(area.box, ctr[0], ctr[1])) return;
      if (c.list === 'water') { const lim = fine(ctr[0], ctr[1]) ? 0.5 : WATER_HA; if (ha < lim) { gone.water.push({ ...s, why: `under ${lim} ha` }); return; } s.a = c.kind; }
      if (c.list === 'beach') { const lim = zoneOf(ctr[0], ctr[1]) === 2 ? BEACH_HA : 0.2; if (ha < lim && !name) { gone.beach.push({ ...s, why: `under ${lim} ha, no name` }); return; } s.a = 0; }
      if (c.list === 'pier') { s.lenM = span(ll); const lim = zoneOf(ctr[0], ctr[1]) === 2 ? PIER_M : 40; if (s.lenM < lim) { gone.pier.push({ ...s, why: `under ${lim} m` }); return; } s.a = 2 * c.kind + 1; }
      if (c.list === 'soft') {
        if (ha < SOFT_HA) { gone.soft.push({ ...s, why: `under ${SOFT_HA} ha` }); return; }
        if (!ll.some(p => near(p, 100))) { gone.soft.push({ ...s, why: 'not within 100 m of the shore' }); return; }
        s.a = c.kind;
      }
      L[c.list].push(s);
    });
  }
  // the same water mapped twice (natural=water and landuse=reservoir, say): bounding boxes overlapping by 85% and areas within 15%
  const dups = [], w = L.water; w.forEach(s => { s.b = bboxOf(s.ll); }); w.sort((x, y) => x.b[0] - y.b[0]);
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length && w[j].b[0] <= w[i].b[2]; j++) {
    const a = w[i], b = w[j]; if (a.dup || b.dup) continue; const r = a.ha / b.ha; if (r < 0.85 || r > 1 / 0.85) continue;
    const ix = Math.max(0, Math.min(a.b[2], b.b[2]) - Math.max(a.b[0], b.b[0])), iy = Math.max(0, Math.min(a.b[3], b.b[3]) - Math.max(a.b[1], b.b[1]));
    const u = (Math.max(a.b[2], b.b[2]) - Math.min(a.b[0], b.b[0])) * (Math.max(a.b[3], b.b[3]) - Math.min(a.b[1], b.b[1])); if (!(u > 0) || ix * iy < 0.85 * u) continue;
    const [keep, drop] = a.osmPts >= b.osmPts ? [a, b] : [b, a]; drop.dup = true; if (!keep.name && drop.name) keep.name = drop.name; dups.push({ keep, drop });
  }
  L.water = w.filter(s => !s.dup);
  for (const k of Object.keys(L)) for (const s of L[k]) {
    // pier areas at most 3 m; with --rel-tol, a large water or soft shape on the far coast is simplified to that share of its side
    const big = REL * Math.sqrt((s.ha || 0) * 1e4);
    const tol = k === 'pier' && s.closed ? p => Math.min(3, tolPt(p)) : (k === 'water' || k === 'soft') && big > FAR_M ? p => zoneOf(p[0], p[1]) === 2 ? big : tolPt(p) : tolPt;
    s.out = s.closed ? simplifyRing(s.ll, tol) : simplifyLine(s.ll, tol);
  }
  for (const k of Object.keys(L)) L[k] = L[k].filter(s => s.out.length >= (s.closed ? 3 : 2));
  return { L, gone, dups };
}

// ---------- packing ----------
// One record format for all six lists: a (what it is, per list), the name index (into `names`, 0 is ''), the point count n, then
// n points as zigzag (dx, dy) in whole metres, each from the point before: the first from the previous record's last point (the
// area's origin for the first record of each list). All unsigned LEB128 varints except dx, dy; base64.
const FORMAT = 'per area, each of shore, water, beach, pier, cliff, soft is { count, data }: data is base64 bytes of varints (7 bits a byte, low first, high bit = more); per record: a, name index (into names, 0 = none), n, then n points as zigzag (dx, dy) in whole metres east and north, each from the point before, the first from the previous record\'s last point (the origin for the first record of the list); lon = origin[0] + x / (111320 cos(origin[1] deg)), lat = origin[1] + y / 111320. a: shore 1 a closed ring (island; not closed: the first point is not repeated) or 0 an open line, the land on the left of the direction of travel in both; water: the kind, 0 lake 1 reservoir 2 river or canal 3 salt pond 4 lagoon 5 pond or basin; beach: 0; pier: shape + 2 * kind, shape 0 a line 1 an area, kind 0 pier 1 breakwater 2 groyne; cliff: 0, a line with the top on the left and the foot on the right; soft: 0 marsh 1 mud or tidal flat 2 other tidal area. water, beach, soft and pier areas are rings, counter-clockwise, not closed';
function packList(a, recs, names) {
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v);
  const kx = kxAt(a.lat0), nameIx = s => { if (!s) return 0; let i = names.indexOf(s); if (i < 0) { names.push(s); i = names.length - 1; } return i; };
  let px = 0, py = 0; const out = [];
  for (const s of recs) {
    // whole metres; consecutive points that round to the same metre are one (`of`: which packed point stands for each source point)
    let pts = [], of = [];
    s.out.forEach(([lon, lat]) => { const q = [Math.round((lon - a.lon0) * kx), Math.round((lat - a.lat0) * KY)], z = pts[pts.length - 1]; if (!z || z[0] !== q[0] || z[1] !== q[1]) pts.push(q); of.push(pts.length - 1); });
    if (s.closed && pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) { pts.pop(); of = of.map(k => k >= pts.length ? 0 : k); }
    if (pts.length < (s.closed ? 3 : 2) || (s.closed && sArea(pts) === 0)) continue;
    s.m = pts; s.of = of; out.push(s);
    uv(s.a); uv(nameIx(s.name)); uv(pts.length);
    for (const p of pts) { sv(p[0] - px); sv(p[1] - py); px = p[0]; py = p[1]; }
  }
  return { count: out.length, data: Buffer.from(bytes).toString('base64'), recs: out, bytes: bytes.length };
}
// the reader, as the engine would write it (also in the file's header comment)
function unpack(list) {
  const s = Buffer.from(list.data, 'base64'); let i = 0, x = 0, y = 0; const out = [];
  const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const a = uv(), name = uv(), n = uv(), pts = []; while (pts.length < n) { x += sv(); y += sv(); pts.push([x, y]); } out.push({ a, name, pts }); }
  return out;
}
const LISTS = ['shore', 'water', 'beach', 'pier', 'cliff', 'soft'];

// ---------- tiny PNG writer, a polygon filler and a line drawer for the pictures ----------
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) { const t = Buffer.from(type, 'latin1'), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); }
function writePNG(file, w, h, rgb) {
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
function canvas(box, mpp, bg) {
  const kx = kxAt(box[1]), w = Math.ceil((box[2] - box[0]) * kx / mpp), h = Math.ceil((box[3] - box[1]) * KY / mpp);
  const c = { w, h, mpp, rgb: Buffer.alloc(w * h * 3, 0), P: ([lon, lat]) => [(lon - box[0]) * kx / mpp, (box[3] - lat) * KY / mpp] };
  for (let i = 0; i < w * h; i++) { c.rgb[i * 3] = bg[0]; c.rgb[i * 3 + 1] = bg[1]; c.rgb[i * 3 + 2] = bg[2]; }
  return c;
}
const put = (c, x, y, k) => { if (x < 0 || y < 0 || x >= c.w || y >= c.h) return; const o = (y * c.w + x) * 3; c.rgb[o] = k[0]; c.rgb[o + 1] = k[1]; c.rgb[o + 2] = k[2]; };
function fill(c, ring, col, edge) {
  const P = ring.map(c.P); let ya = Infinity, yb = -Infinity; P.forEach(p => { ya = Math.min(ya, p[1]); yb = Math.max(yb, p[1]); });
  for (let py = Math.max(0, Math.floor(ya)); py <= Math.min(c.h - 1, Math.ceil(yb)); py++) {
    const yc = py + 0.5, xs = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > yc) !== (yj > yc)) xs.push(xi + (yc - yi) / (yj - yi) * (xj - xi)); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let px = Math.max(0, Math.round(xs[k])); px < Math.min(c.w, Math.round(xs[k + 1])); px++) put(c, px, py, col);
  }
  if (edge) stroke(c, ring.concat([ring[0]]), edge, 0);
}
function stroke(c, pts, col, r, dash) {
  const dot = (x, y) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r + r) continue; put(c, Math.round(x) + dx, Math.round(y) + dy, col); } };
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = c.P(pts[i - 1]), [x1, y1] = c.P(pts[i]), L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L * 2));
    for (let k = 0; k <= n; k++) { const d = run + L * k / n; if (!dash || Math.floor(d / dash) % 2 === 0) dot(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); }
    run += L;
  }
}
// a dotted line `px` pixels to the left of a line (the land side of a shore line)
function leftMarks(c, pts, closed, col, px) {
  const q = closed ? pts.concat([pts[0]]) : pts, off = px * c.mpp;
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1], b = q[i], kx = kxAt(a[1]), dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * KY, L = Math.hypot(dx, dy); if (!L) continue;
    const nx = -dy / L * off, ny = dx / L * off, n = Math.max(1, Math.round(L / c.mpp / 1.5));
    for (let k = 0; k <= n; k++) { const t = (k + 0.5) / (n + 1), [x, y] = c.P([a[0] + (b[0] - a[0]) * t + nx / kx, a[1] + (b[1] - a[1]) * t + ny / KY]); put(c, Math.round(x), Math.round(y), col); }
  }
}
const C = { bg: [246, 244, 238], land: [236, 233, 224], shore: [20, 40, 120], side: [30, 160, 30], beach: [226, 196, 120], pier: [60, 45, 35], cliff: [200, 40, 40], soft: [150, 160, 90],
  water: [[120, 170, 220], [70, 120, 200], [90, 190, 200], [210, 130, 190], [120, 210, 230], [160, 200, 235]] };
function picture(file, box, mpp, back, opts = {}) {
  const c = canvas(box, mpp, C.bg), r = mpp <= 10 ? 1 : 0;
  // the app's own land (data/geo.js: the places and the land filler), very faint, for orientation
  if (box !== LV) [...win.HP.flatMap(h => h.polys), ...win.GEO.other].forEach(poly => fill(c, poly[0], C.land));
  back.soft.forEach(s => fill(c, s.ll, C.soft));
  back.water.map(s => ({ s, ha: hectares(s.ll) })).sort((x, y) => y.ha - x.ha).map(x => x.s).forEach(s => fill(c, s.ll, C.water[s.a] || C.water[0]));
  back.beach.forEach(s => fill(c, s.ll, C.beach, mpp <= 10 ? [190, 150, 70] : null));
  back.pier.forEach(s => s.a & 1 ? fill(c, s.ll, C.pier) : stroke(c, s.ll, C.pier, r));
  back.cliff.forEach(s => stroke(c, s.ll, C.cliff, r));
  back.shore.forEach(s => leftMarks(c, s.ll, s.a === 1, C.side, mpp <= 10 ? 4 : 2));
  back.shore.forEach(s => stroke(c, s.a === 1 ? s.ll.concat([s.ll[0]]) : s.ll, C.shore, r));
  writePNG(file, c.w, c.h, c.rgb);
  return `${c.w} x ${c.h}`;
}

(async () => {
  const results = [];
  for (const area of AREAS) {
    const coast = [], feat = [];
    for (const p of area.pieces) (p.q === 'coast' ? coast : feat).push(...await piece(p));
    const sh = shoreline(area, coast), ix = new SegIndex();
    sh.raw.forEach((r, k) => ix.addLine(r.ll, r.closed, k));
    const ft = features(area, feat, ix);
    results.push({ area, coastEls: coast.length, featEls: feat.length, sh, ft, ix });
  }
  const names = [''], packed = {};
  for (const r of results) {
    const lon0 = Math.round(r.area.box[0] * 1e4) / 1e4, lat0 = Math.round(r.area.box[1] * 1e4) / 1e4, kx = kxAt(lat0);
    r.lon0 = lon0; r.lat0 = lat0;
    const lists = { shore: r.sh.kept.map(s => ({ ...s, a: s.closed ? 1 : 0 })), ...r.ft.L };
    const pa = { name: r.area.name, origin: [lon0, lat0] }; r.packed = {};
    for (const k of LISTS) {
      // in 2 km rows from south to north, west to east in a row, so the first-point steps stay short
      const recs = lists[k].slice().sort((a, b) => (Math.floor((a.out[0][1] - lat0) * KY / 2000) - Math.floor((b.out[0][1] - lat0) * KY / 2000)) || ((a.out[0][0] - b.out[0][0]) * kx));
      const p = packList(r, recs, names); r.packed[k] = p; pa[k] = { count: p.count, data: p.data };
    }
    packed[r.area.name] = pa;
  }
  const coastData = { areas: [packed.bay, packed.vegas], names, format: FORMAT, source: 'OpenStreetMap contributors, ODbL' };
  const head = '// Generated by tools/coast3d.js (do not edit by hand): the real coast for the 3D map, from OpenStreetMap (Overpass API).\n'
    + '// areas: bay (every place of the Bay plus a margin) and vegas (the Strip plus a margin). Per area: shore (natural=coastline\n'
    + '// joined into open lines and closed rings, the land on the left), water (natural=water, reservoirs and salt ponds: ' + WATER_HA + ' ha or\n'
    + '// more, 0.5 ha in San Francisco and on the Strip, outer rings only), beach (natural=beach), pier (man_made=pier, breakwater,\n'
    + '// groyne, 40 m or longer, ' + PIER_M + ' m on the far coast, lines and areas), cliff (natural=cliff within 300 m of the shore, the foot on\n'
    + '// the right) and soft (marsh, mud and tidal flats of ' + SOFT_HA + ' ha or more on the shore).\n'
    + '// Simplified: ' + NEAR_M + ' m in San Francisco and on the Strip, ' + MID_M + ' m along the bay\'s urban shore, ' + FAR_M + ' m elsewhere (large far water\n'
    + '// and marsh to ' + (REL * 100) + '% of their side); rings under 0.2 ha dropped unless named. names: the name strings. Each list is base64\n'
    + '// of varints; see `format` for what `a` means in each. Unpack one list into [{ a, name, pts: [[x, y], ...] }] (x, y metres\n'
    + '// east, north of the area\'s origin):\n'
    + '//\n'
    + '//   function unpack(list, names) {\n'
    + '//     const bin = atob(list.data), s = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) s[k] = bin.charCodeAt(k);\n'
    + '//     let i = 0, x = 0, y = 0; const out = [];\n'
    + '//     const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };\n'
    + '//     const sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };\n'
    + '//     while (i < s.length) {\n'
    + '//       const a = uv(), name = names[uv()], n = uv(), pts = [];\n'
    + '//       while (pts.length < n) { x += sv(); y += sv(); pts.push([x, y]); } // each point from the one before, across records\n'
    + '//       out.push({ a, name, pts });\n'
    + '//     }\n'
    + '//     return out; // lon = origin[0] + x / (111320 * cos(origin[1] * PI / 180)), lat = origin[1] + y / 111320\n'
    + '//   }\n'
    + '//   // const bay = M3D.coastData.areas[0]; unpack(bay.shore, M3D.coastData.names), unpack(bay.water, M3D.coastData.names), ...\n';
  const out = head + 'window.M3D = window.M3D || {}; window.M3D.coastData = ' + JSON.stringify(coastData) + ';\n';
  fs.mkdirSync(path.join(root, 'js/map3d'), { recursive: true });
  fs.writeFileSync(path.join(root, 'js/map3d/coastdata.js'), out);
  const gz = zlib.gzipSync(Buffer.from(out), { level: 9 }).length;
  console.log(`requests sent now: ${stats.queries}, answered: ${stats.answers} (${stats.bytesFetched} bytes); pieces read from disk: ${stats.fromDisk} (${stats.bytesDisk} bytes)${stats.splits.length ? '; asked in parts: ' + stats.splits.join(', ') : ''}`);
  console.log(`boxes: bay ${BAY.join(', ')}; vegas ${LV.join(', ')}; San Francisco ${SF.join(', ')} (${NEAR_M} m tolerance zone: ${SF_FINE.join(', ')})`);
  for (const r of results) {
    console.log(`${r.area.name}: ${r.coastEls} coast elements (${r.sh.ways} coastline ways, ${r.sh.islands.length} island relations; ${r.sh.chains} joined chains, ${r.sh.clash} nodes where two ways start or two end), ${r.featEls} feature elements`);
    console.log('  ' + LISTS.map(k => `${k} ${r.packed[k].count} (${r.packed[k].bytes} bytes)`).join(', ') + `; shore rings dropped as under 0.2 ha and unnamed: ${r.sh.dropped.length}; water mapped twice: ${r.ft.dups.length}`);
  }
  console.log(`js/map3d/coastdata.js: ${out.length} bytes raw (${(out.length / 1024).toFixed(0)} KB), ${gz} bytes gzipped (${(gz / 1024).toFixed(0)} KB); ${names.length} names`);
  if (out.length > 220 * 1024 || gz > 110 * 1024) console.log('OVER BUDGET (220 KB raw, 110 KB gzipped)');
  if (!PICS) return;

  // ---------- checks ----------
  fs.mkdirSync(PICS, { recursive: true });
  const w2 = {}; vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d/coastdata.js'), 'utf8'), vm.createContext({ window: w2 }), { filename: 'coastdata.js' });
  const file = w2.M3D.coastData, km = m => (m / 1000).toFixed(1);
  // round trip first: everything after this reads the file
  console.log('\nround trip of js/map3d/coastdata.js (every source point of every record against the packed point that stands for it)');
  console.log('| Area | List | Count in file | Unpacked | Built | Fields equal | Worst point error (m) |'); console.log('|---|---|---|---|---|---|---|');
  for (const r of results) {
    const fa = file.areas.find(x => x.name === r.area.name), kx = kxAt(fa.origin[1]); r.back = {};
    for (const k of LISTS) {
      const back = unpack(fa[k]), built = r.packed[k].recs; let worst = 0, same = back.length === fa[k].count && back.length === built.length;
      built.forEach((s, j) => {
        const u = back[j]; if (!u || u.a !== s.a || file.names[u.name] !== s.name || u.pts.length !== s.m.length) { same = false; return; }
        s.out.forEach((p, q) => { const [x, y] = u.pts[s.of[q]]; worst = Math.max(worst, distLL(p, [fa.origin[0] + x / kx, fa.origin[1] + y / KY])); });
      });
      console.log(`| ${r.area.name} | ${k} | ${fa[k].count} | ${back.length} | ${built.length} | ${same} | ${worst.toFixed(2)} |`);
      r.back[k] = back.map((u, j) => ({ a: u.a, name: file.names[u.name], src: built[j], ll: u.pts.map(([x, y]) => [fa.origin[0] + x / kx, fa.origin[1] + y / KY]) }));
    }
  }
  const bay = results.find(x => x.area.name === 'bay'), B = bay.back;
  // San Francisco's shore: segments within 150 m of a place of San Francisco (or inside one)
  const sfIx = new SegIndex(), sfRings = [];
  win.HP.forEach(h => { if (region[h.name] !== 'sf') return; h.polys.forEach(p => { sfRings.push({ name: h.name, r: p[0], b: bboxOf(p[0]) }); sfIx.addLine(p[0], true, h.name); }); });
  const sfPlaceAt = (lon, lat) => { for (const s of sfRings) if (inBox(s.b, lon, lat) && pip(s.r, lon, lat)) return s.name; const n = sfIx.nearest(lon, lat, 150); return n ? n.s[2] : null; };
  const segsOf = s => { const q = s.a === 1 ? s.ll.concat([s.ll[0]]) : s.ll, out = []; for (let i = 1; i < q.length; i++) out.push([q[i - 1], q[i]]); return out; };
  let sfMain = 0, sfIsl = 0; const sfRingNames = new Map();
  B.shore.forEach(s => segsOf(s).forEach(([a, b]) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!inBox(SF_FINE, m[0], m[1])) return; const pl = sfPlaceAt(m[0], m[1]); if (!pl) return; const d = distLL(a, b); if (s.a === 1) { sfIsl += d; sfRingNames.set(s.name || '(no name)', (sfRingNames.get(s.name || '(no name)') || 0) + d); } else sfMain += d; }));
  console.log('\nlengths: shore km per area (from the file), and San Francisco alone (segments within 150 m of a place of the city)');
  console.log('| Area | Open lines | km | Rings | km | Total km |'); console.log('|---|---|---|---|---|---|');
  for (const r of results) { const sh = r.back.shore, op = sh.filter(s => s.a === 0), ri = sh.filter(s => s.a === 1), L = s => s.a === 1 ? ringLen(s.ll) : lenLL(s.ll); const a = op.reduce((t, s) => t + L(s), 0), b = ri.reduce((t, s) => t + L(s), 0); console.log(`| ${r.area.name} | ${op.length} | ${km(a)} | ${ri.length} | ${km(b)} | ${km(a + b)} |`); }
  console.log(`| San Francisco mainland | | ${km(sfMain)} | | | |`);
  console.log(`| San Francisco islands | | | ${sfRingNames.size} | ${km(sfIsl)} (${[...sfRingNames.entries()].map(([n, m]) => `${n} ${km(m)}`).join('; ')}) | |`);
  console.log(`| San Francisco all | | | | | ${km(sfMain + sfIsl)} |`);
  console.log('\ncounts and sizes per list and kind (from the file; ha for rings, km for lines)');
  console.log('| Area | List | Kind | Count | ha | km |'); console.log('|---|---|---|---|---|---|');
  const kindName = (k, a) => k === 'water' ? WATER_KIND[a] : k === 'pier' ? PIER_KIND[a >> 1] + (a & 1 ? ' area' : ' line') : k === 'soft' ? SOFT_KIND[a] : k === 'shore' ? (a ? 'ring' : 'line') : '-';
  for (const r of results) for (const k of LISTS.slice(1)) {
    const t = new Map(); r.back[k].forEach(s => { const e = t.get(s.a) || { n: 0, ha: 0, m: 0 }; e.n++; if (k === 'cliff' || (k === 'pier' && !(s.a & 1))) e.m += lenLL(s.ll); else e.ha += hectares(s.ll); t.set(s.a, e); });
    [...t.entries()].sort((x, y) => x[0] - y[0]).forEach(([a, e]) => console.log(`| ${r.area.name} | ${k} | ${kindName(k, a)} | ${e.n} | ${e.ha ? e.ha.toFixed(1) : ''} | ${e.m ? km(e.m) : ''} |`));
    if (!t.size) console.log(`| ${r.area.name} | ${k} | (none) | 0 | | |`);
  }
  // named features: every kept record whose name matches, with its size; islands by a point inside them
  console.log('\nnamed features (kept, from the file; size: ha of a ring, its longest span; a line\'s length)');
  console.log('| Check | List | Name in OSM | Kind | ha | Long (m) | Points | OSM |'); console.log('|---|---|---|---|---|---|---|---|');
  const LV_ = results.find(x => x.area.name === 'vegas').back;
  const row = (label, k, s) => console.log(`| ${label} | ${k} | ${s.name || '(no name)'} | ${kindName(k, s.a)} | ${s.a & 1 || k !== 'pier' ? (k === 'cliff' ? '' : hectares(s.ll).toFixed(1)) : ''} | ${Math.round(k === 'cliff' || (k === 'pier' && !(s.a & 1)) ? lenLL(s.ll) : span(s.ll))} | ${s.ll.length} | ${s.src.id || (s.src.ids || []).slice(0, 2).map(i => 'way/' + i).join(' ')} |`);
  const NAMED = [['Ocean Beach', 'beach', /^ocean beach$/i], ['Baker Beach', 'beach', /baker beach/i], ['China Beach', 'beach', /china beach/i], ['Crissy Field beach', 'beach', /crissy/i], ['Aquatic Park beach', 'beach', /aquatic park/i],
    ['Stinson Beach', 'beach', /stinson/i], ['Muir Beach', 'beach', /muir beach/i], ['Rodeo Beach', 'beach', /rodeo beach/i], ['Half Moon Bay beaches', 'beach', /half moon bay|francis beach|venice beach|dunes beach|roosevelt beach/i], ['Santa Cruz beaches', 'beach', /santa cruz main|^main beach|cowell|seabright/i],
    ['Lake Merced', 'water', /lake merced/i], ['Stow Lake (renamed Blue Heron Lake)', 'water', /stow lake|blue heron lake/i], ['Mountain Lake', 'water', /mountain lake/i], ['Lake Merritt', 'water', /lake merritt/i], ['Crystal Springs Reservoir', 'water', /crystal springs/i], ['San Andreas Lake', 'water', /san andreas/i],
    ['San Pablo Reservoir', 'water', /san pablo reservoir/i], ['Briones Reservoir', 'water', /briones/i], ['Calaveras Reservoir', 'water', /calaveras/i], ['Anderson Lake', 'water', /anderson/i], ['Lexington Reservoir', 'water', /lexington/i], ['Upper San Leandro Reservoir', 'water', /san leandro/i], ['Lake Chabot', 'water', /chabot/i],
    ['Pier 39', 'pier', /^pier 39$/i], ['Municipal Pier', 'pier', /municipal pier|aquatic park pier/i], ['Berkeley pier', 'pier', /berkeley/i], ['Santa Cruz wharf', 'pier', /santa cruz wharf|municipal wharf|^wharf$/i]];
  for (const [label, k, re] of NAMED) { const hits = B[k].filter(s => re.test(s.name)).sort((x, y) => y.ll.length - x.ll.length); if (!hits.length) console.log(`| ${label} | ${k} | MISSING | | | | | |`); hits.slice(0, 4).forEach(s => row(label, k, s)); if (hits.length > 4) console.log(`| ${label} | ${k} | ... ${hits.length - 4} more | | | | | |`); }
  const sp = B.water.filter(s => s.a === 3); console.log(`| Salt ponds | water | ${sp.length} kept | salt pond | ${sp.reduce((t, s) => t + hectares(s.ll), 0).toFixed(0)} | | | |`);
  for (const [label, re] of [['Bellagio lake', /bellagio/i], ['Venetian canals', /venetian|grand canal/i]]) { const hits = LV_.water.filter(s => re.test(s.name)); if (!hits.length) console.log(`| ${label} | water (vegas) | MISSING | | | | | |`); hits.forEach(s => row(label, 'water', s)); }
  const nearTo = (pt, m) => s => s.ll.some(p => distLL(p, pt) < m);
  for (const [label, pt] of [['beach at Crissy Field (by place, 300 m)', [-122.4600, 37.8055]], ['beach at Aquatic Park (by place, 300 m)', [-122.4225, 37.8070]], ['beaches at Half Moon Bay (by place, 1.5 km of Francis Beach)', [-122.4480, 37.4745]]]) {
    const r = label.includes('1.5 km') ? 1500 : 300, hits = B.beach.filter(nearTo(pt, r)); if (!hits.length) console.log(`| ${label} | beach | none kept | | | | | |`); hits.slice(0, 4).forEach(s => row(label, 'beach', s));
  }
  B.pier.filter(nearTo([-122.3937, 37.7955], 400)).forEach(s => row('Ferry Building piers (within 400 m)', 'pier', s));
  const oak = B.pier.filter(s => s.ll.some(([x, y]) => inBox([-122.335, 37.79, -122.27, 37.825], x, y)));
  console.log(`| Port of Oakland (lon -122.335 to -122.27, lat 37.79 to 37.825) | pier | ${oak.length} kept: ${oak.slice(0, 6).map(s => s.name || '(no name)').join('; ')} | | | | | |`);
  const ISL = [['Alcatraz', [-122.4229, 37.8267]], ['Angel Island', [-122.4320, 37.8610]], ['Treasure Island', [-122.3706, 37.8235]], ['Yerba Buena Island', [-122.3640, 37.8098]], ['Alameda', [-122.2550, 37.7650]], ['Brooks Island', [-122.3560, 37.8950]],
    ['Farallon Islands (Southeast Farallon)', [-123.0020, 37.6985]], ['Mare Island', [-122.2700, 38.0900]], ['Bay Farm Island', [-122.2480, 37.7380]], ['Red Rock', [-122.4310, 37.9295]]];
  for (const [label, pt] of ISL) {
    const hits = B.shore.filter(s => s.a === 1 && pip(s.ll, pt[0], pt[1])).sort((x, y) => hectares(x.ll) - hectares(y.ll));
    if (!hits.length) { const open = B.shore.some(s => s.a === 0 && bay.ix.nearest(pt[0], pt[1], 3000)); console.log(`| ${label} (point ${pt[1]}, ${pt[0]}) | shore | no ring holds it${open ? ' (on the mainland line or in the water)' : ''} | | | | | |`); continue; }
    const s = hits[0]; console.log(`| ${label} (point ${pt[1]}, ${pt[0]}) | shore | ${s.name || '(no name)'} | ring | ${hectares(s.ll).toFixed(1)} | ${Math.round(span(s.ll))} | ${s.ll.length} | ${(s.src.ids || []).length} ways |`);
  }
  // the land side: the nearest packed shore segment, and which side of it the point is on (at a vertex: the two segments' normals
  // added); rings are tested as a whole too (inside an island ring is land)
  const sideFor = SH => {
  const shoreSegs = new SegIndex(); SH.forEach((s, k) => { const q = s.a === 1 ? s.ll.concat([s.ll[0]]) : s.ll; for (let i = 1; i < q.length; i++) shoreSegs.add(q[i - 1], q[i], [k, i - 1]); });
  return function sideOf(lon, lat) {
    const n = shoreSegs.nearest(lon, lat, 30000); if (!n) return null;
    const [k, i] = n.s[2], s = SH[k], q = s.a === 1 ? s.ll.concat([s.ll[0]]) : s.ll, kx = kxAt(lat), M = p => [(p[0] - lon) * kx, (p[1] - lat) * KY];
    const a = M(q[i]), b = M(q[i + 1]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, (-a[0] * dx - a[1] * dy) / l2)) : 0;
    const nrm = (u, v) => { const ex = v[0] - u[0], ey = v[1] - u[1], L = Math.hypot(ex, ey) || 1; return [-ey / L, ex / L]; }; // the left normal
    let N = nrm(a, b), V = [a[0] + dx * t, a[1] + dy * t];
    const last = q.length - 2;
    if (t === 0 && (i > 0 || s.a === 1)) { const p = M(i > 0 ? q[i - 1] : q[last]), m = nrm(p, a); N = [N[0] + m[0], N[1] + m[1]]; }
    if (t === 1 && (i < last || s.a === 1)) { const p = M(i < last ? q[i + 2] : q[1]), m = nrm(b, p); N = [N[0] + m[0], N[1] + m[1]]; }
    const dot = (0 - V[0]) * N[0] + (0 - V[1]) * N[1];
    return { land: dot > 0, d: n.d, line: s.a === 1 ? 'ring ' + (s.name || '(no name)') : 'line', inRing: SH.filter(r => r.a === 1 && pip(r.ll, lon, lat)).map(r => r.name || '(no name)') };
  }; };
  const sideOf = sideFor(B.shore), sideRaw = sideFor(bay.sh.raw.map(r => ({ a: r.closed ? 1 : 0, name: r.name, ll: r.ll })));
  const TEST = [['Ferry Building', 37.7955, -122.3937, true], ['Fort Point', 37.8106, -122.4771, true], ['Jack London Square', 37.7946, -122.2764, true], ['Sausalito ferry', 37.8563, -122.4786, true], ['Half Moon Bay harbour land', 37.5027, -122.4813, true],
    ['mid Golden Gate', 37.8140, -122.4780, false], ['mid bay', 37.82, -122.35, false], ['off Ocean Beach', 37.76, -122.52, false], ['Richardson Bay', 37.87, -122.49, false], ['Oakland estuary', 37.789, -122.275, false]];
  console.log('\nthe land side (left of the packed shore line nearest the point)');
  console.log('| Point | lat, lon | Known | Nearest shore | m away | Side by the packed line | Inside island ring | Right | Side by the OSM line before simplifying (m away) |'); console.log('|---|---|---|---|---|---|---|---|---|');
  let right = 0;
  for (const [label, lat, lon, landK] of TEST) { const s = sideOf(lon, lat); const ok = s && s.land === landK; if (ok) right++; console.log(`| ${label} | ${lat}, ${lon} | ${landK ? 'land' : 'water'} | ${s ? s.line : 'none'} | ${s ? Math.round(s.d) : ''} | ${s ? (s.land ? 'land' : 'water') : ''} | ${s && s.inRing.length ? s.inRing.join(', ') : 'no'} | ${ok ? 'yes' : 'NO'} | ${(q => q ? (q.land ? 'land' : 'water') + ' (' + q.d.toFixed(1) + ')' : '')(sideRaw(lon, lat))} |`); }
  console.log(`${right} of ${TEST.length} right`);
  // three more points a little away from where the given ones sit on OpenStreetMap's line (the Ferry Building's coastline runs
  // through the building; the given harbour point is in Pillar Point Harbor's water; the estuary point is on Alameda's edge)
  const MORE = [['Embarcadero in front of the Ferry Building', 37.7955, -122.3952, true], ['Princeton, by Pillar Point Harbor', 37.5027, -122.4770, true], ['Oakland estuary mid channel', 37.7916, -122.2750, false]];
  console.log('controls added: | ' + MORE.map(([label, lat, lon, landK]) => { const s = sideOf(lon, lat); return `${label} (${lat}, ${lon}): known ${landK ? 'land' : 'water'}, the packed line says ${s ? (s.land ? 'land' : 'water') + ' at ' + Math.round(s.d) + ' m' : 'none'}, ${s && s.land === landK ? 'right' : 'WRONG'}`; }).join(' | ') + ' |');
  // today's blocks: js/map3d/blocks.js read by js/map3d/land.js's own code (map units back to lon/lat with js/geom.js)
  const w3 = {}, ctx = vm.createContext({ window: w3, console, performance, Math,Float32Array, Uint8Array, Int32Array, Map, Set });
  for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/land.js', 'js/map3d/blocks.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  const land = w3.M3D.land, ol = land.blocks(), unproj = w3.Geom.unproj, HOODS = w3.GEO.hoods;
  const blockIx = new SegIndex(), blockRings = [];
  ol.blocks.forEach((pieces, i) => pieces.forEach(rings => rings.forEach((r, k) => { const ll = r.map(([x, y]) => unproj(x, y)); blockIx.addLine(ll, true, HOODS[i].name); if (k === 0) blockRings.push({ name: HOODS[i].name, ll, b: bboxOf(ll), holes: rings.slice(1).map(h => h.map(([x, y]) => unproj(x, y))) }); })));
  const inBlock = (lon, lat) => blockRings.some(b => inBox(b.b, lon, lat) && pip(b.ll, lon, lat) && !b.holes.some(h => pip(h, lon, lat)));
  const geoIx = new SegIndex(); win.HP.forEach(h => h.polys.forEach(p => geoIx.addLine(p[0], true, h.name)));
  const samples = [];
  B.shore.forEach((s, k) => {
    let acc = 0, next = 0; const segs = segsOf(s);
    for (const [a, b] of segs) {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = distLL(a, b);
      if (!inBox(SF_FINE, m[0], m[1]) || !sfPlaceAt(m[0], m[1])) { acc += L; next = acc; continue; } // a new San Francisco stretch starts a new count
      while (next <= acc + L) { const t = L ? (next - acc) / L : 0, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; samples.push({ p, ring: s.a === 1 ? s.name || '(no name)' : '' }); next += 500; }
      acc += L;
    }
  });
  for (const q of samples) { const n = blockIx.nearest(q.p[0], q.p[1], 8000), g = geoIx.nearest(q.p[0], q.p[1], 8000); q.d = n ? n.d : 8000; q.place = n ? n.s[2] : '?'; q.inside = inBlock(q.p[0], q.p[1]); q.g = g ? g.d : 8000; }
  const pct = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * (s.length - 1) + 0.5))]; };
  const ds = samples.map(q => q.d), gs = samples.map(q => q.g);
  console.log(`\ntoday's coast against the real one: ${samples.length} points every 500 m along the real San Francisco shore (blocks from ${ol.from === 'file' ? 'js/map3d/blocks.js' : 'land.js (blocks.js did not match)'})`);
  console.log('| Measured to | Middle (m) | 90th percentile (m) | Worst (m) | Points on a block (block reaches past the real shore) | Points off the blocks (water drawn over land) |'); console.log('|---|---|---|---|---|---|');
  console.log(`| nearest block edge | ${Math.round(pct(ds, 0.5))} | ${Math.round(pct(ds, 0.9))} | ${Math.round(Math.max(...ds))} | ${samples.filter(q => q.inside).length} | ${samples.filter(q => !q.inside).length} |`);
  console.log(`| nearest place outline in data/geo.js | ${Math.round(pct(gs, 0.5))} | ${Math.round(pct(gs, 0.9))} | ${Math.round(Math.max(...gs))} | | |`);
  console.log('the worst ten (to the nearest block edge)');
  console.log('| m | lat, lon | Nearest block | On a block | Island | m to the geo.js outline |'); console.log('|---|---|---|---|---|---|');
  const worst = samples.slice().sort((x, y) => y.d - x.d).slice(0, 10);
  worst.forEach(q => console.log(`| ${Math.round(q.d)} | ${q.p[1].toFixed(4)}, ${q.p[0].toFixed(4)} | ${q.place} | ${q.inside ? 'yes' : 'no'} | ${q.ring || ''} | ${Math.round(q.g)} |`));
  const bands = [[0, 25], [25, 50], [50, 100], [100, 200], [200, 400], [400, Infinity]];
  console.log('spread: ' + bands.map(([a, b]) => `${a}-${b === Infinity ? '' : b} m: ${ds.filter(d => d >= a && d < b).length}`).join(', '));
  // where the tagged coastline stops: loose ends of the joined lines inside the area, and the river water it crosses or meets
  console.log('\nwhere the tagged coastline stops inside the bay area');
  console.log(`loose ends of joined lines more than 200 m inside the box: ${bay.sh.loose.length}${bay.sh.loose.length ? ': ' + bay.sh.loose.slice(0, 12).map(l => `${l.which} ${l.p[1].toFixed(4)}, ${l.p[0].toFixed(4)} (way ${l.ids[l.which === 'start' ? 0 : l.ids.length - 1]})`).join('; ') : ''}`);
  const east = []; bay.sh.raw.forEach(r => r.ll.forEach(p => east.push(p))); east.sort((a, b) => b[0] - a[0]);
  console.log(`the coastline's farthest east point: ${east[0][1].toFixed(4)}, ${east[0][0].toFixed(4)}; farthest north: ${east.slice().sort((a, b) => b[1] - a[1])[0].map(v => v.toFixed(4)).reverse().join(', ')}`);
  const rivers = []; for (const s of bay.ft.L.water.concat(bay.ft.gone.water.filter(g => g.ll))) { if (s.kind !== 2 && !/river|slough|creek|canal|channel|strait/i.test(s.name || '')) continue; let touch = null; for (const p of s.ll) { const n = bay.ix.nearest(p[0], p[1], 30); if (n) { touch = p; break; } } if (touch) rivers.push({ s, touch }); }
  console.log('river and channel water (natural=water) that meets the coastline (a point within 30 m): where the coastline crosses from bank to bank and the river is water of its own');
  console.log('| Name | Kind | ha | Meets the coastline at (lat, lon) | Kept |'); console.log('|---|---|---|---|---|');
  rivers.sort((a, b) => b.s.ha - a.s.ha).slice(0, 25).forEach(({ s, touch }) => console.log(`| ${s.name || '(no name)'} | ${WATER_KIND[s.kind]} | ${s.ha.toFixed(0)} | ${touch[1].toFixed(4)}, ${touch[0].toFixed(4)} | ${s.why ? 'no: ' + s.why : 'yes'} |`));
  console.log('\nleft out, per list: ' + LISTS.slice(1).map(k => `${k} ${bay.ft.gone[k].length}`).join(', ') + ' (bay); the reasons: ' + LISTS.slice(1).map(k => { const m = new Map(); bay.ft.gone[k].forEach(g => m.set(g.why, (m.get(g.why) || 0) + 1)); return `${k}: ` + [...m.entries()].map(([w, n]) => `${w} ${n}`).join(', '); }).join('; '));
  // pictures, drawn from the file
  const V = results.find(x => x.area.name === 'vegas').back, sfBox = grow(SF, 0.008);
  for (const [n, box, mpp, back] of [['bay', BAY, 70, B], ['sf', sfBox, 6, B], ['vegas', LV, 6, V]]) { const f = path.join(PICS, n + '.png'); console.log(`picture ${f}: ${picture(f, box, mpp, back)} px at ${mpp} m a pixel`); }
  {
    const c = canvas(sfBox, 6, [215, 228, 240]);
    blockRings.forEach(b => { fill(c, b.ll, [205, 205, 205], [140, 140, 140]); b.holes.forEach(h => fill(c, h, [215, 228, 240], [140, 140, 140])); });
    B.pier.forEach(s => s.a & 1 ? fill(c, s.ll, [240, 150, 40]) : stroke(c, s.ll, [240, 150, 40], 1));
    B.shore.forEach(s => stroke(c, s.a === 1 ? s.ll.concat([s.ll[0]]) : s.ll, [220, 20, 30], 1));
    worst.forEach(q => { const [x, y] = c.P(q.p); for (let k = -9; k <= 9; k++) for (const w of [-1, 0, 1]) { put(c, Math.round(x) + k, Math.round(y) + k + w, [200, 0, 200]); put(c, Math.round(x) + k, Math.round(y) - k + w, [200, 0, 200]); } });
    const f = path.join(PICS, 'sf-overlay.png'); writePNG(f, c.w, c.h, c.rgb); console.log(`picture ${f}: ${c.w} x ${c.h} px at 6 m a pixel (grey: the blocks today; red: the real shore; orange: piers; magenta crosses: the ten worst points)`);
  }
})().catch(e => { console.error('coast3d: ' + (e.stack || e.message)); process.exit(1); });
