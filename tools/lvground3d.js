#!/usr/bin/env node
// Makes js/map3d/lvgrounddata.js: the drives, the gardens and the still waters of the Las Vegas Strip's ground for the 3D map, from OpenStreetMap through the Overpass API.
//
//   node tools/lvground3d.js --raw <dir>
//
// --raw: where the answers of the other tools live: <dir>/overpass/vegas-parking.json (tools/lots3d.js), <dir>/overpass-parks/vegas.json (tools/parks3d.js), <dir>/overpass-coast/feat-vegas.json (tools/coast3d.js). No network: a
// file that is missing stops the run (run its own tool first). They are treated as untrusted data: size limit, JSON only, type checks on every field used, nothing in them is ever run. The same answers always give the same file.
// Drives: every highway=service way (hotel drives, drop-off loops, back-of-house roads, the aisles of what is no drawn lot) that lies on the ground the map draws (js/map3d/blocks.js): not one in a tunnel, through a building, on a
// bridge or on another level, not the aisles of a garage, and not the parts inside a car park the map draws (js/map3d/lotdata.js), whose asphalt they are. Each with half its width: by its lanes, else by its kind.
// Areas: leisure=garden (over 12 m2) as planted beds; a drive that closes on itself round a small piece of ground, that ground too, planted (the island of a drop-off loop); water, and the parks and golf courses, which
// js/map3d/coast.js and js/map3d/parks.js draw: there this ground gives way. No name, tag or number is kept. What of all this a building or a hotel's model covers is the map's own work (js/map3d/lvground.js).
// Run again after tools/lots3d.js or tools/blocks3d.js has made its file again. No packages.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const BOX = [36.080, -115.185, 36.150, -115.150], MAX = 60 << 20, root = path.join(__dirname, '..');   // [south, west, north, east], the box of tools/lots3d.js; bytes
const O = [BOX[1], BOX[0]], KY = 111320, KX = KY * Math.cos(O[1] * Math.PI / 180), num = v => typeof v === 'number' && Number.isFinite(v), str = v => typeof v === 'string' ? v : '', tags = e => e && e.tags && typeof e.tags === 'object' ? e.tags : {};
const KIND = { garden: 0, island: 1, water: 2, green: 3 };

// ---------- geometry (metres east and north of the box's corner) ----------
const line = g => { if (!Array.isArray(g) || g.length < 2 || g.length > 5000) return null; const r = []; for (const p of g) { if (!p || !num(p.lat) || !num(p.lon) || Math.abs(p.lon - O[0]) > 0.2 || Math.abs(p.lat - O[1]) > 0.2) return null; r.push([(p.lon - O[0]) * KX, (p.lat - O[1]) * KY]); } return r; };
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const pip = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inside = (l, x, y) => pip(l[0], x, y) && !l.slice(1).some(h => pip(h, x, y));
const toSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); };
const simplify = (p, tol) => { if (p.length < 3) return p; let w = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = toSeg(p[i][0], p[i][1], p[0], p[p.length - 1]); if (d > w) { w = d; k = i; } } return w > tol ? simplify(p.slice(0, k + 1), tol).slice(0, -1).concat(simplify(p.slice(k), tol)) : [p[0], p[p.length - 1]]; };
const closed = r => r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
const ring = (r, tol) => { let k = 0, m = -1; r = r.slice(0, -1); r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > m) { m = d; k = i; } }); return simplify(r.slice(0, k + 1), tol).slice(0, -1).concat(simplify(r.slice(k).concat([r[0]]), tol).slice(0, -1)); };
const boxOf = r => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of r) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; };

// ---------- which ways are drives, and how wide ----------
// is a way at ground level under the open sky (or under a canopy, as a hotel's door has)
const level = t => !((str(t.tunnel) && t.tunnel !== 'no') || (str(t.bridge) && t.bridge !== 'no') || (str(t.layer) && +t.layer !== 0) || (str(t.level) && +t.level !== 0) || t.indoor === 'yes' || t.location === 'underground');
// half its width in metres
function half(t) { const n = +t.lanes; if (n >= 1 && n <= 6) return Math.min(7.5, (n * 3.2 + 0.8) / 2); if (t.service === 'parking_aisle') return 2.9; if (t.service === 'alley' || t.service === 'drive-through') return 2.2; if (t.service === 'emergency_access') return 1.8; return t.oneway === 'yes' ? 2.6 : 3.3; }
// a line without its pieces inside a set of areas (or, keep, only those inside): each piece whole or not by points STEP metres apart
function cutOut(p, test) { const out = []; let run = null; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 4)), at = k => k === 0 ? a : k === n ? b : [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
    for (let k = 0; k < n; k++) { const m = at(k + 0.5); if (test(m[0], m[1])) { if (!run) out.push(run = [at(k)]); if (k === n - 1) run.push(b); else if (!test(...at(k + 1.5))) run.push(at(k + 1)); } else run = null; } }
  return out.filter(r => r.length > 1); }

// the lots of js/map3d/lotdata.js, their rings in metres (its bytes: tools/lots3d.js "packing")
function lotRings(D) {
  const s = Buffer.from(D.data, 'base64'), out = []; let i = 0, px = 0, py = 0; const uv = () => { let v = 0, m = 1, b; do { if (i >= s.length) throw new Error('js/map3d/lotdata.js is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  const ox = (D.origin[0] - O[0]) * KX, oy = (D.origin[1] - O[1]) * KY, at = () => { px += sv(); py += sv(); return [ox + px / 10, oy + py / 10]; };
  while (i < s.length) { const l = []; for (let n = uv(); n > 0; n--) { const r = []; for (let m = uv(); m > 0; m--) r.push(at()); l.push(r); } uv(); for (let n = uv(); n > 0; n--) { at(); at(); uv(); } out.push(l); } if (out.length !== D.count) throw new Error('js/map3d/lotdata.js is cut short'); return out;
}

// what the map draws of the answers: { ways: [{ hw, aisle, p }], areas: [{ kind, p }] } in metres; lots: lotRings; onGround(x, y)
function choose(parking, parks, water, lots, onGround) {
  const n = { service: 0, level: 0, garage: 0, off: 0, lot: 0 }, L = lots.map(l => ({ l, b: boxOf(l[0]) })), inLot = (x, y) => L.some(q => x > q.b[0] && x < q.b[2] && y > q.b[1] && y < q.b[3] && inside(q.l, x, y));
  const garages = []; for (const e of parking) { const t = tags(e); if (t.amenity !== 'parking' || !/^(multi-storey|underground|rooftop)$/.test(str(t.parking)) || e.type !== 'way') continue; const g = line(e.geometry); if (g && closed(g)) garages.push(g); }
  const ways = [], areas = [], add = (kind, r, least, tol) => { const q = ring(r, tol); if (q.length < 3) return false; const a = area(q); if (Math.abs(a) < least) return false; const b = boxOf(q); let on = false; for (const [x, y] of q.concat([[(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]])) if (onGround(x, y)) { on = true; break; } if (!on) return false; areas.push({ kind, p: a > 0 ? q : q.reverse() }); return true; };
  for (const e of parking) { const t = tags(e); if (t.highway !== 'service' || e.type !== 'way') continue; n.service++; if (!level(t)) { n.level++; continue; } const g = line(e.geometry); if (!g) continue; const aisle = t.service === 'parking_aisle';
    const m = g[g.length >> 1]; if (aisle && garages.some(r => pip(r, m[0], m[1]))) { n.garage++; continue; }
    const on = cutOut(g, onGround); if (!on.length) { n.off++; continue; } const out = on.flatMap(p => cutOut(p, (x, y) => !inLot(x, y))); if (!out.length) { n.lot++; continue; }
    const hw = half(t); for (const p of out) { const q = simplify(p, 0.35); let l = 0; for (let i = 1; i < q.length; i++) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (l > 3) ways.push({ hw, aisle, p: q }); }
    if (!aisle && closed(g)) { const r = ring(g, 0.35), a = Math.abs(area(r)); if (a > 120 && a < 3500) add(KIND.island, g, 120, 0.35); } }
  for (const e of parks) { const t = tags(e); if (e.type !== 'way') continue; const g = line(e.geometry); if (!g || !closed(g)) continue; if (t.leisure === 'garden') { if (t['building:part'] || t.building) continue; add(KIND.garden, g, 12, 0.3); } else if (t.leisure === 'golf_course' || t.landuse === 'cemetery' || t.leisure === 'park' || (t.landuse === 'recreation_ground' && t.surface !== 'dirt')) { if (t.amenity === 'festival_grounds') continue; add(KIND.green, g, 200, 0.6); } }
  for (const e of water) { const t = tags(e); if (e.type !== 'way' || !(t.natural === 'water' || t.amenity === 'fountain')) continue; const g = line(e.geometry); if (g && closed(g)) add(KIND.water, g, 40, 0.3); }
  return { ways, areas, n };
}

// the bytes: how many ways, each its half width in decimetres times two plus one for an aisle, its count of points and them; how many areas, each its kind, its count of points and them. Counts are unsigned varints, steps zigzag
// varints in decimetres, each from the point before
function pack({ ways, areas }) {
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v); let px = 0, py = 0; const at = ([x, y]) => { const a = Math.round(x * 10), b = Math.round(y * 10); sv(a - px); sv(b - py); px = a; py = b; };
  uv(ways.length); for (const w of ways) { uv(Math.round(w.hw * 10) * 2 + (w.aisle ? 1 : 0)); uv(w.p.length); w.p.forEach(at); } uv(areas.length); for (const a of areas) { uv(a.kind); uv(a.p.length); a.p.forEach(at); } return Buffer.from(bytes);
}

function main() {
  const args = process.argv.slice(2), RAW = args[0] === '--raw' ? args[1] : null; if (!RAW) { console.error('usage: node tools/lvground3d.js --raw <dir>'); process.exit(2); }
  const get = f => { const b = fs.readFileSync(path.join(RAW, f)); if (b.length > MAX) throw new Error(f + ': over size limit'); const j = JSON.parse(b.toString('utf8')); if (!j || !Array.isArray(j.elements) || /error|timed out|out of memory/i.test(str(j.remark))) throw new Error(f + ': not a whole answer'); return j.elements; };
  const parking = get('overpass/vegas-parking.json'), parks = get('overpass-parks/vegas.json'), water = get('overpass-coast/feat-vegas.json');
  // the ground the map draws: the places' blocks, as tools/lots3d.js asks for them
  const window = {}, c = vm.createContext({ window, console, performance, location: { search: '' } }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/lotdata.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
  const proj = window.Geom.proj, lo = proj([BOX[1], BOX[2]]), hi = proj([BOX[3], BOX[0]]), list = window.M3D.land.blocks().blocks.flat().filter(r => r[0].some(q => q[0] > lo[0] && q[0] < hi[0] && q[1] > lo[1] && q[1] < hi[1])).map(r => [r, boxOf(r[0])]); if (!list.length) throw new Error('js/map3d/blocks.js: no block could be read');
  const onGround = (x, y) => { const [u, v] = proj([O[0] + x / KX, O[1] + y / KY]); return list.some(([r, b]) => u > b[0] && u < b[2] && v > b[1] && v < b[3] && pip(r[0], u, v) && !r.slice(1).some(h => pip(h, u, v))); };
  const got = choose(parking, parks, water, lotRings(window.M3D.lotData), onGround); if (got.ways.length < 400 || got.areas.length < 100) throw new Error(`only ${got.ways.length} drives and ${got.areas.length} areas: not whole answers`);
  const data = pack(got).toString('base64'), out = '// Generated by tools/lvground3d.js (do not edit by hand): the drives, gardens and still waters of the Las Vegas Strip, from OpenStreetMap (Overpass API).\n// Read by js/map3d/lvground.js; asked for only once the Las Vegas map is open. The bytes: tools/lvground3d.js, pack.\n'
    + 'window.M3D = window.M3D || {}; window.M3D.lvGroundData = ' + JSON.stringify({ origin: O, ways: got.ways.length, areas: got.areas.length, data, source: 'OpenStreetMap contributors, ODbL' }) + ';\n';
  const to = path.join(root, 'js/map3d/lvgrounddata.js'); fs.writeFileSync(to + '.part', out); fs.renameSync(to + '.part', to);
  const km = got.ways.reduce((s, w) => s + w.p.slice(1).reduce((q, b, i) => q + Math.hypot(b[0] - w.p[i][0], b[1] - w.p[i][1]), 0), 0) / 1000, k = v => got.areas.filter(a => a.kind === v).length;
  console.log(`service ways: ${got.n.service}; not at ground level: ${got.n.level}; a garage's aisles: ${got.n.garage}; off the map's ground: ${got.n.off}; all of it in a drawn lot: ${got.n.lot}; drives kept: ${got.ways.length} pieces, ${km.toFixed(1)} km, ${got.ways.reduce((s, w) => s + w.p.length, 0)} points`);
  console.log(`gardens: ${k(0)}; loops' islands: ${k(1)}; waters: ${k(2)}; parks and golf (left to js/map3d/parks.js): ${k(3)}`);
  console.log(`js/map3d/lvgrounddata.js: ${out.length} bytes raw, ${zlib.gzipSync(Buffer.from(out), { level: 9 }).length} bytes gzipped`);
}
module.exports = { choose, pack, half, level, cutOut, lotRings, KIND };
if (require.main === module) try { main(); } catch (e) { console.error('lvground3d: ' + e.message); process.exit(1); }
