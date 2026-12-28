#!/usr/bin/env node
// Makes js/map3d/lotdata.js, the surface parking lots of the Las Vegas Strip for the 3D map, and with --bay js/map3d/lotdata-bay.js, those of San Francisco and parts of Oakland; and where the rows of stalls lie in them, from OpenStreetMap through the Overpass API.
//
//   node tools/lots3d.js --raw <dir> [--bay]
//
// --raw: where the answers live (<dir>/overpass/vegas-parking.json, beside those of tools/buildings3d.js; with --bay sf-parking.json and oakland-parking.json). One that is missing is asked for, in one request to overpass-api.de, and saved there, so a second
// run needs no network; the requests go one after the other, and a refusal stops the run. The answer is treated as untrusted data: size limit, JSON only, type checks on every field used, nothing in it is ever run. The file is written only when all of it has been made, and the same answer always gives the same file.
// Kept: areas with amenity=parking that are parking=surface or say no kind, over LEAST square metres, a fifth of them or more on the ground the map draws (the places' blocks, js/map3d/blocks.js: most of the
// box is the open desert round the Strip); a lot of several pieces piece by piece, its holes with it. Left out: garages (multi-storey, underground, rooftop, or anything that is a building, covered, indoors or on another level),
// parking at the side of a street, a lot that lies in one already kept. No name, tag or number is kept.
// With --bay: over 600 square metres; on San Francisco's places, in Daly City by the Cow Palace, and in Oakland inside ZONES (downtown, the port's edge, the Coliseum); a lot on a block or within EDGE metres of one, as a waterfront
// one may be. Left out as well: one with a third or more of it under a raised road or railway (a way tagged as a bridge, as wide as its lanes). The number printed for each place is of the lots in the file; the map leaves out more, by what it draws.
// The rows: a stall is STALL metres wide. Along both sides of every service way in a lot (the aisles as they are mapped, the straightest and longest direction first), each stall whole on the lot, clear of the
// other ways and of the stalls laid before it; the aisle's width and the stall's depth are those of WAYS that give the lot the most stalls. A lot with no way mapped in it has rows along its long side instead.
// Which cars stand there, and what a building, a hotel's model or a street takes of a lot, is the map's own work (js/map3d/lots.js). Run again after tools/blocks3d.js has made other blocks for those places. No packages.
'use strict';
const fs = require('fs'), path = require('path'), https = require('https'), vm = require('vm'), zlib = require('zlib');
const root = path.join(__dirname, '..'), args = process.argv.slice(2), RAW = args[0] === '--raw' ? args[1] : null, BAY = args[2] === '--bay'; if (!RAW || (args[2] && !BAY)) { console.error('usage: node tools/lots3d.js --raw <dir> [--bay]'); process.exit(2); }
const BOX = BAY ? [37.700, -122.520, 37.835, -122.190] : [36.080, -115.185, 36.150, -115.150], LEAST = BAY ? 600 : 200, STALL = 2.75, RUN = 3, MAX = 60 << 20;   // [south, west, north, east], the Las Vegas box of tools/buildings3d.js; square metres; metres; the fewest stalls in a row; bytes
const WAYS = [[3.4, 5.3], [3.2, 5.0], [3.0, 4.7], [2.8, 4.4]], CLEAR = 2.7;   // [half an aisle, a stall's depth]; how near another way a stall may come (metres)
const UPS = b => `way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|tertiary|unclassified|residential)$"]["bridge"](${b});way["railway"~"^(rail|subway|light_rail)$"]["bridge"](${b});`;
const QUERY = b => `[out:json][timeout:180];(way["amenity"="parking"](${b});relation["amenity"="parking"](${b});way["highway"="service"](${b});${BAY ? UPS(b) : ''});out geom;`;
const ASK = BAY ? [['sf-parking.json', [37.700, -122.520, 37.835, -122.355]], ['oakland-parking.json', [37.740, -122.335, 37.822, -122.190]]] : [['vegas-parking.json', BOX]], SPAN = BAY ? 0.4 : 0.2;   // each answer and its box; how far from the corner a point may be (degrees)
const EDGE = 60, ZONES = [['downtown', [37.7900, -122.3000, 37.8180, -122.2450]], ['port edge', [37.7880, -122.3350, 37.8180, -122.3000]], ['Coliseum', [37.7420, -122.2150, 37.7620, -122.1900]]], COW = [37.7000, -122.4300, 37.7120, -122.4080];   // (metres; Oakland's parts, and Daly City's by the Cow Palace)
const post = body => new Promise((done, fail) => { const data = Buffer.from('data=' + encodeURIComponent(body)), req = https.request({ hostname: 'overpass-api.de', path: '/api/interpreter', method: 'POST', timeout: 200000, headers: { 'User-Agent': 'map-data-fetch/1.0', 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': data.length } }, r => {
  const p = []; let n = 0; r.on('data', d => { n += d.length; if (n > MAX) return req.destroy(new Error('answer over size limit')); p.push(d); }); r.on('end', () => r.statusCode === 200 ? done(Buffer.concat(p)) : fail(new Error('refused: HTTP ' + r.statusCode))); r.on('error', fail); });
  req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', fail); req.end(data); });

// ---------- geometry (metres east and north of the box's corner) ----------
const O = [BOX[1], BOX[0]], KY = 111320, KX = KY * Math.cos(O[1] * Math.PI / 180), num = v => typeof v === 'number' && Number.isFinite(v), str = v => typeof v === 'string' ? v : '';
const line = g => { if (!Array.isArray(g) || g.length < 2 || g.length > 5000) return null; const r = []; for (const p of g) { if (!p || !num(p.lat) || !num(p.lon) || Math.abs(p.lon - O[0]) > SPAN || Math.abs(p.lat - O[1]) > SPAN) return null; r.push([(p.lon - O[0]) * KX, (p.lat - O[1]) * KY]); } return r; };
const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const pip = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inLot = (l, x, y) => pip(l[0], x, y) && !l.slice(1).some(h => pip(h, x, y));
const toSeg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); };
const simplify = (p, tol) => { if (p.length < 3) return p; let w = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = toSeg(p[i][0], p[i][1], p[0], p[p.length - 1]); if (d > w) { w = d; k = i; } } return w > tol ? simplify(p.slice(0, k + 1), tol).slice(0, -1).concat(simplify(p.slice(k), tol)) : [p[0], p[p.length - 1]]; };
const closed = r => r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
const ring = (r, tol = 0.6) => { let k = 0, m = -1; r = r.slice(0, -1); r.forEach((p, i) => { const d = Math.hypot(p[0] - r[0][0], p[1] - r[0][1]); if (d > m) { m = d; k = i; } }); return simplify(r.slice(0, k + 1), tol).slice(0, -1).concat(simplify(r.slice(k).concat([r[0]]), tol).slice(0, -1)); };
// a relation's member ways of one role, end to end, as closed rings
function rings(members, role) {
  const S = members.filter(m => m && m.type === 'way' && (m.role === role || (role === 'outer' && m.role === ''))).map(m => line(m.geometry)).filter(Boolean), out = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (S.length) { let c = S.shift(); for (;;) { const e = c[c.length - 1]; if (same(c[0], e)) break; const i = S.findIndex(s => same(s[0], e) || same(s[s.length - 1], e)); if (i < 0) break; const s = S.splice(i, 1)[0]; c = c.concat((same(s[0], e) ? s : s.slice().reverse()).slice(1)); } if (closed(c)) out.push(c); }
  return out;
}
// the ground the map draws: the places' blocks, as tools/buildings3d.js asks for them
let blocks = null; function onGround(x, y) { const [u, v] = ground().proj([O[0] + x / KX, O[1] + y / KY]); return blocks.list.some(r => pip(r[0], u, v) && !r.slice(1).some(h => pip(h, u, v))); }
function ground() {
  if (!blocks) { const window = {}, c = vm.createContext({ window, console, performance, location: { search: '' } }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
    const p = window.Geom.proj, lo = p([BOX[1], BOX[2]]), hi = p([BOX[3], BOX[0]]); const all = window.M3D.land.blocks().blocks, inside = r => r[0].some(q => q[0] > lo[0] && q[0] < hi[0] && q[1] > lo[1] && q[1] < hi[1]); blocks = { proj: p, list: all.flat().filter(inside), places: all.map((l, i) => [window.GEO.hoods[i], l.filter(inside)]).filter(q => q[1].length), unit: window.M3D.land.UNIT_M }; if (!blocks.list.length) throw new Error('js/map3d/blocks.js: no block could be read'); }
  return blocks;
}
// --bay: the place a lot is counted to, or null: the one with most of its ground, else the nearest within EDGE of its middle; of Oakland and Daly City only the parts named above
function placeOf(l, b, S) {
  const { proj, places, unit } = ground(), n = new Map(), at = (x, y) => proj([O[0] + x / KX, O[1] + y / KY]); let m = 0, sx = 0, sy = 0; for (let x = b[0] + S / 2; x < b[2]; x += S) for (let y = b[1] + S / 2; y < b[3]; y += S) if (inLot(l, x, y)) { m++; sx += x; sy += y; const [u, v] = at(x, y), p = places.find(q => q[1].some(r => pip(r[0], u, v) && !r.slice(1).some(h => pip(h, u, v)))); if (p) n.set(p[0], (n.get(p[0]) || 0) + 1); }
  if (!m) return null; const mx = sx / m, my = sy / m, lon = O[0] + mx / KX, lat = O[1] + my / KY, on = q => lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3]; let hood = [...n].sort((p, q) => q[1] - p[1]).map(p => p[0])[0];
  if (!hood) { const [u, v] = at(mx, my); let d = EDGE / unit; for (const [h, list] of places) for (const r of list) for (let i = 0, j = r[0].length - 1; i < r[0].length; j = i++) { const e = toSeg(u, v, r[0][j], r[0][i]); if (e < d) { d = e; hood = h; } } }
  if (!hood) return null; if (hood.region === 'sf') return hood.name; if (hood.name === 'Oakland') { const z = ZONES.find(q => on(q[1])); return z ? 'Oakland, ' + z[0] : null; } return hood.name === 'Daly City' && on(COW) ? hood.name : null;
}

// ---------- the lots ----------
// (ups: the raised roads and railways, { p: points, b: box, half: half as wide })
// --bay: Marina Green's, long and narrow, lies all under a street of the ground's paint that is in life its own aisle: there the lot is drawn, not that street (js/map3d/lots.js own)
const OWN = [749262347];
function lots(elements, count, ups = []) {
  const out = [];
  for (const e of elements) {
    if (!e || typeof e !== 'object' || !num(e.id)) continue; const t = e.tags && typeof e.tags === 'object' ? e.tags : {}; if (t.amenity !== 'parking') continue; count.all++;
    const kind = str(t.parking); if ((kind && kind !== 'surface') || (t.building && t.building !== 'no') || (str(t.layer) && t.layer !== '0') || (str(t.level) && t.level !== '0') || t.covered === 'yes' || t.location === 'underground' || t.indoor === 'yes') { count.kind++; continue; }
    let P = []; if (e.type === 'way') { const g = line(e.geometry); if (g && closed(g)) P = [[g]]; } else if (e.type === 'relation' && Array.isArray(e.members)) { const h = rings(e.members, 'inner'); P = rings(e.members, 'outer').map(o => [o, ...h.filter(q => pip(o, q[0][0], q[0][1]))]); }
    if (!P.length) { count.broken++; continue; } let n = 0, off = 0, small = 0, deck = 0;
    for (const p of P) { const l = p.map(r => ring(r)).filter((r, i) => r.length > 2 && (!i || Math.abs(area(r)) > 30)), a = l.length ? Math.abs(area(l[0])) - l.slice(1).reduce((s, r) => s + Math.abs(area(r)), 0) : 0; if (a < LEAST) { small++; continue; }
      const X = l[0].map(q => q[0]), Y = l[0].map(q => q[1]), b = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], S = Math.max(2, Math.sqrt(a) / 30); let m = 0, on = 0; for (let x = b[0] + S / 2; x < b[2]; x += S) for (let y = b[1] + S / 2; y < b[3]; y += S) if (inLot(l, x, y)) { m++; if (onGround(x, y)) on++; }
      let place = null; if (BAY) { place = placeOf(l, b, S); if (!place) { off++; continue; } const near = ups.filter(u => u.b[0] - u.half < b[2] && u.b[2] + u.half > b[0] && u.b[1] - u.half < b[3] && u.b[3] + u.half > b[1]); let under = 0; if (near.length) for (let x = b[0] + S / 2; x < b[2]; x += S) for (let y = b[1] + S / 2; y < b[3]; y += S) if (inLot(l, x, y) && near.some(u => u.p.some((q, i) => i && toSeg(x, y, u.p[i - 1], q) < u.half))) under++; if (under > m / 3) { deck++; (count.under[place] = (count.under[place] || 0) + 1); continue; } } else if (on < m * 0.2) { off++; continue; }
      n++; out.push({ l: l.map((r, i) => (area(r) > 0) === !i ? r : r.slice().reverse()), a, b, id: e.id, place }); }   // (counter-clockwise, its holes the other way)
    if (n) count.kept++; else if (deck) count.deck++; else if (off) count.off++; else if (small) count.small++; }
  // the largest first; one with its middle ground in another that is kept is that one again, or a part of it
  out.sort((p, q) => q.a - p.a || p.id - q.id); const keep = []; for (const l of out) { let m = 0, on = 0; const S = Math.max(1.5, Math.sqrt(l.a) / 15); for (let x = l.b[0] + S / 2; x < l.b[2]; x += S) for (let y = l.b[1] + S / 2; y < l.b[3]; y += S) if (inLot(l.l, x, y)) { m++; if (keep.some(k => x > k.b[0] && x < k.b[2] && y > k.b[1] && y < k.b[3] && inLot(k.l, x, y))) on++; } if (on > m * 0.4) { count.twice++; continue; } keep.push(l); }
  return keep;
}

// ---------- the rows of stalls ----------
// the straight pieces of the ways in a lot: [ax, ay, bx, by, length, aisle], those that run on in one line joined
function pieces(l, ways) {
  const out = []; for (const w of ways) { if (w.b[0] > l.b[2] || w.b[2] < l.b[0] || w.b[1] > l.b[3] || w.b[3] < l.b[1]) continue; for (let i = 1; i < w.p.length; i++) { const a = w.p[i - 1], b = w.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const n = Math.ceil(L), at = k => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; let s = -1;
        for (let k = 0; k <= n; k++) { const q = at(Math.min(n, k + 0.5)), ok = k < n && inLot(l.l, q[0], q[1]); if (ok) { if (s < 0) s = k; } else if (s >= 0) { const p = at(s), q2 = at(k); if (k - s > 1) out.push([p[0], p[1], q2[0], q2[1], L * (k - s) / n, w.aisle]); s = -1; } } } }
  return out;
}
function lay(l, P, [half, deep]) {
  const cells = new Map(), rows = [], near = new Map(), beside = c => { const i = Math.floor(c[0] / 12), j = Math.floor(c[1] / 12), k = i * 65536 + j; let q = near.get(k); if (!q) near.set(k, q = P.filter(p => toSeg((i + 0.5) * 12, (j + 0.5) * 12, [p[0], p[1]], [p[2], p[3]]) < 16)); return q; }; let total = 0, inner = 0;
  const ck = (x, y) => Math.floor(x / 6) * 65536 + Math.floor(y / 6), meets = (c, u, v) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of cells.get(ck(c[0] + i * 6, c[1] + j * 6)) || []) { const dx = o[0] - c[0], dy = o[1] - c[1]; let apart = false; for (const [p, q] of [u, v, o[2], o[3]]) { const r = w => Math.abs(w[0] * p + w[1] * q), e = (r(u) + r(o[2])) * (STALL / 2 - 0.1) + (r(v) + r(o[3])) * (deep / 2 - 0.1); if (Math.abs(dx * p + dy * q) > e) { apart = true; break; } } if (!apart) return true; } return false; };
  // one stall: its middle, along the row (u), away from the aisle (v); whole on the lot, clear of the other ways and of every stall there is
  const fits = (c, u, v, own) => { const N = beside(c); for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) { const x = c[0] + u[0] * i * (STALL / 2 - 0.1) + v[0] * j * (deep / 2 - 0.15), y = c[1] + u[1] * i * (STALL / 2 - 0.1) + v[1] * j * (deep / 2 - 0.15); if (!inLot(l.l, x, y)) return false; for (const q of N) if (q !== own && toSeg(x, y, [q[0], q[1]], [q[2], q[3]]) < CLEAR) return false; } return !meets(c, u, v); };
  const run = (ax, ay, u, v, L, own) => { const n = Math.floor(L / STALL), s0 = (L - n * STALL) / 2; let a = -1; for (let k = 0; k <= n; k++) { const s = s0 + (k + 0.5) * STALL, c = [ax + u[0] * s + v[0] * (half + deep / 2), ay + u[1] * s + v[1] * (half + deep / 2)], ok = k < n && fits(c, u, v, own); if (ok) { if (a < 0) a = k; continue; } if (a >= 0 && k - a >= RUN) { const p = s0 + a * STALL; rows.push([ax + u[0] * p + v[0] * half, ay + u[1] * p + v[1] * half, u, v, k - a]); total += k - a; for (let q = a; q < k; q++) { const m = s0 + (q + 0.5) * STALL, d = [ax + u[0] * m + v[0] * (half + deep / 2), ay + u[1] * m + v[1] * (half + deep / 2), u, v], g = ck(d[0], d[1]); if (!cells.has(g)) cells.set(g, []); cells.get(g).push(d); } } a = -1; } };
  // the direction most of the ways' length runs in comes first, then the longest
  const main = P.reduce((m, p) => { const t = P.reduce((s, q) => { const c = Math.abs((p[2] - p[0]) * (q[2] - q[0]) + (p[3] - p[1]) * (q[3] - q[1])) / p[4] / q[4]; return s + (c > 0.985 ? q[4] * (q[5] ? 1 : 0.5) : 0); }, 0); return !m || t > m.t + 1e-6 ? { t, p } : m; }, null), rank = p => (p[5] ? 0 : 2) + (main && Math.abs((p[2] - p[0]) * (main.p[2] - main.p[0]) + (p[3] - p[1]) * (main.p[3] - main.p[1])) / p[4] / main.p[4] > 0.985 ? 0 : 1);
  for (const p of P.filter(q => q[4] > STALL * RUN).sort((a, b) => rank(a) - rank(b) || b[4] - a[4] || a[0] - b[0] || a[1] - b[1])) { const u = [(p[2] - p[0]) / p[4], (p[3] - p[1]) / p[4]]; for (const s of [1, -1]) run(p[0], p[1], u, [-u[1] * s, u[0] * s], p[4], p); }
  // no way in it, or next to nothing along those there are: rows along its longest wall, the first against it
  if (total * STALL * deep < l.a * 0.12) { inner = 1; const r = l.l[0]; let b = null; for (let i = 0; i < r.length; i++) { const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - r[i][0], q[1] - r[i][1]); if (!b || L > b.L) b = { L, a: r[i], u: [(q[0] - r[i][0]) / L, (q[1] - r[i][1]) / L] }; }
    const u = b.u, w = [-u[1], u[0]], S = r.map(q => (q[0] - b.a[0]) * u[0] + (q[1] - b.a[1]) * u[1]), T = r.map(q => (q[0] - b.a[0]) * w[0] + (q[1] - b.a[1]) * w[1]), s0 = Math.min(...S), L = Math.max(...S) - s0, top = Math.max(...T), M = 2 * (half + deep);
    for (let t = Math.min(...T) + 0.4 + deep + half; t + half < top; t += M) for (const s of [-1, 1]) { const e = 1.5; run(b.a[0] + u[0] * (s0 + e) + w[0] * t, b.a[1] + u[1] * (s0 + e) + w[1] * t, u, [w[0] * s, w[1] * s], L - 2 * e, null); } }
  return { rows, total, inner, half, deep };
}

(async () => {
  const elements = [], seen = new Set(), fresh = []; let asked = 0, read = 0;
  for (const [name, box] of ASK) { const file = path.join(RAW, 'overpass', name), there = fs.existsSync(file); let buf; if (there) buf = fs.readFileSync(file); else { asked++; buf = await post(QUERY(box)); }
    if (buf.length > MAX) throw new Error('answer over size limit'); const j = JSON.parse(buf.toString('utf8')); if (!j || !Array.isArray(j.elements)) throw new Error('answer has no elements list'); if (/error|timed out|out of memory/i.test(str(j.remark))) throw new Error('server remark: ' + j.remark.slice(0, 200));
    if (j.elements.filter(e => e && e.tags && e.tags.amenity === 'parking').length < 40) throw new Error('too few lots: not a whole answer'); read += buf.length; for (const e of j.elements) { const k = e && e.type + e.id; if (!seen.has(k)) { seen.add(k); elements.push(e); } }
    if (!there) fresh.push([file, buf]); }
  const boxed = p => { const X = p.map(q => q[0]), Y = p.map(q => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }, tagsOf = e => e && e.tags && typeof e.tags === 'object' ? e.tags : {};
  const ups = []; if (BAY) for (const e of elements) { const t = tagsOf(e), rail = !!t.railway; if (e.type !== 'way' || !t.bridge || t.bridge === 'no' || !(rail || t.highway) || t.highway === 'service') continue; const p = line(e.geometry); if (p) ups.push({ p, b: boxed(p), half: rail ? 5 : Math.min(8, Math.max(1, parseInt(t.lanes, 10) || 2)) * 1.85 + 2 }); }
  const count = { all: 0, kind: 0, broken: 0, small: 0, off: 0, deck: 0, kept: 0, twice: 0, under: {} }, L = lots(elements, count, ups); if (L.length < 40) throw new Error(`only ${L.length} lots: not a whole answer`);
  for (const [file, buf] of fresh) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.part', buf); fs.renameSync(file + '.part', file); }
  const ways = []; for (const e of elements) { const t = tagsOf(e); if (t.highway !== 'service' || (str(t.tunnel) && t.tunnel !== 'no') || (str(t.layer) && +t.layer !== 0) || (str(t.bridge) && t.bridge !== 'no') || t.indoor === 'yes') continue; const g = line(e.geometry); if (!g) continue; const p = simplify(g, 0.5); ways.push({ p, b: boxed(p), aisle: t.service === 'parking_aisle' }); }

  // ---------- packing: per lot: how many rings, each its count and its points; a stall's depth in decimetres; how many rows, each the step to its aisle-side corner, to its far end along the aisle and its count of stalls. Counts are unsigned varints,
  // steps zigzag varints, in decimetres, each from the point before (a row's far end: from its corner); a row's stalls lie on the left of the way from its corner to its far end
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v); let px = 0, py = 0, stalls = 0, nr = 0, made = 0, m2 = 0; const at = (x, y) => { const a = Math.round(x * 10), b = Math.round(y * 10); sv(a - px); sv(b - py); px = a; py = b; };
  for (const l of L) { const P = pieces(l, ways); let best = null; for (const w of WAYS) { const r = lay(l, P, w); if (!best || r.total > best.total * 1.04) best = r; } stalls += best.total; nr += best.rows.length; made += best.inner; m2 += l.a;
    uv(l.l.length); for (const r of l.l) { uv(r.length); for (const q of r) at(q[0], q[1]); } uv(Math.round(best.deep * 10)); uv(best.rows.length);
    for (const [x, y, u, v, n] of best.rows) { const left = u[0] * v[1] - u[1] * v[0] > 0, e = n * STALL, X = left ? x : x + u[0] * e, Y = left ? y : y + u[1] * e, s = left ? 1 : -1; at(X, Y); at(X + u[0] * e * s, Y + u[1] * e * s); uv(n); } }
  const data = Buffer.from(bytes).toString('base64'), out = '// Generated by tools/lots3d.js (do not edit by hand): the surface parking lots of ' + (BAY ? 'San Francisco and parts of Oakland' : 'the Las Vegas Strip') + ' and the rows of stalls in them, from OpenStreetMap (Overpass API).\n// Read by js/map3d/lots.js; asked for only once ' + (BAY ? 'the map is close in over the Bay Area' : 'the Las Vegas map is open') + '. The bytes: tools/lots3d.js, "packing".\n'
    + 'window.M3D = window.M3D || {}; window.M3D.' + (BAY ? 'lotBay' : 'lotData') + ' = ' + JSON.stringify({ origin: O, count: L.length, stalls, ...(BAY ? { far: 4e5, own: L.flatMap((l, i) => OWN.includes(l.id) ? [i] : []) } : {}), data, source: 'OpenStreetMap contributors, ODbL' }) + ';\n';
  const name = BAY ? 'js/map3d/lotdata-bay.js' : 'js/map3d/lotdata.js', to = path.join(root, name); fs.writeFileSync(to + '.part', out); fs.renameSync(to + '.part', to);
  console.log(`requests sent now: ${asked}; ${read} bytes read, ${elements.length} elements, ${ways.length} service ways`);
  console.log(`parking areas: ${count.all}; not a surface lot (garage, underground, by a street, on a level): ${count.kind}; not whole: ${count.broken}; under ${LEAST} m2: ${count.small}; off the map's ground${BAY ? ' or outside the parts drawn' : ''}: ${count.off};${BAY ? ` under a raised road or railway: ${count.deck};` : ''} kept: ${count.kept}, in ${L.length + count.twice} pieces, ${count.twice} of them another's ground again`);
  console.log(`lots: ${L.length}, ${(m2 / 1e4).toFixed(1)} ha; rows: ${nr}, stalls: ${stalls}; lots with rows of their own making (no way mapped in them): ${made}`);
  if (BAY) { const by = {}; for (const l of L) { const q = by[l.place] || (by[l.place] = [0, 0]); q[0]++; q[1] += l.a; } for (const k of [...new Set([...Object.keys(by), ...Object.keys(count.under)])].sort()) console.log(`  ${k}: ${(by[k] || [0])[0]} lots, ${((by[k] || [0, 0])[1] / 1e4).toFixed(1)} ha; under a raised road: ${count.under[k] || 0}`); }
  console.log(`${name}: ${out.length} bytes raw, ${zlib.gzipSync(Buffer.from(out), { level: 9 }).length} bytes gzipped`);
})().catch(e => { console.error('lots3d: ' + e.message); process.exit(1); });
