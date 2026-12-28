#!/usr/bin/env node
// Makes js/map3d/lvgrounddata.js: the drives, the side streets, the gardens and the still waters of the Las Vegas Strip's ground for the 3D map, from OpenStreetMap through the Overpass API.
//
//   node tools/lvground3d.js --raw <dir> [--fetch]
//
// --raw: where the answers of the other tools live: <dir>/overpass/vegas-parking.json (tools/lots3d.js), <dir>/overpass-parks/vegas.json (tools/parks3d.js), <dir>/overpass-coast/feat-vegas.json (tools/coast3d.js);
// and <dir>/overpass-roads/vegas-streets.json, which no other tool asks for, saved by hand, the answer to
//   [out:json][timeout:180];way["highway"~"^(primary|secondary|tertiary|unclassified|residential|living_street|primary_link|secondary_link|tertiary_link)$"](36.080,-115.185,36.150,-115.150);out geom;
// No network: a file that is missing stops the run (run its own tool first). They are treated as untrusted data: size limit, JSON only, type checks on every field used, nothing in them is ever run. The same answers always give the same file.
// Drives: every highway=service way (hotel drives, drop-off loops, back-of-house roads, the aisles of what is no drawn lot) that lies on the ground the map draws (js/map3d/blocks.js): not one in a tunnel, through a building, on a
// bridge or on another level, not the aisles of a garage, and not the parts inside a car park the map draws (js/map3d/lotdata.js), whose asphalt they are. Each with half its width: by its lanes, else by its kind.
// Streets: the streets of that last file, which the map does not draw (a stretch of another width shorter than 400 m takes its longer neighbour's: even), less the scraps the freeways' ramps cut off them (clear; the ramps as js/map3d/roads.js lays them): laid as drives are, asphalt in a kerb, so that a drive meets a street and does not end in the sand. By the same rules, and not where one of the Strip's own streets lies (js/map3d/icons-lv2.js lvWays: the
// boulevard and the six wide streets across it, with their sidewalks); over the grooves between the places too, where there is ground (js/map3d/lvground.js seams). As wide as their lanes, or their kind, say. And joins: where a drive or a street still ends a few metres short of another, ahead of
// it, the piece between them. Both are a list of their own in the file (streets), left out under ?m3d-lvstreets=old.
// Areas: leisure=garden (over 12 m2) as planted beds; a drive that closes on itself round a small piece of ground, that ground too, planted (the island of a drop-off loop); water, and the parks and golf courses, which
// js/map3d/coast.js and js/map3d/parks.js draw: there this ground gives way. No name, tag or number is kept. What of all this a building or a hotel's model covers is the map's own work (js/map3d/lvground.js).
// Golf (golf, packGolf below): the five courses of the valley, from <dir>/overpass-golf/vegas.json, which this tool asks for itself (--fetch, once: one request, only when the file is missing; it stops at any answer but a good one): each course's
// outline with the holes in it, its fairways, greens, tees, sand, ponds and desert, its cart paths and its flags, as the data has them, and its trees, which the data has only a few of: the others are set out here, by rule and always the same (plant).
// Run again after tools/lots3d.js, tools/blocks3d.js or tools/roads3d.js has made its file again. No packages.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), https = require('https');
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
// a street's: its lanes, a turning lane or two beside them left out, else as many as its kind has
function wide(t) { const h = str(t.highway), one = t.oneway === 'yes' || t.oneway === '-1', link = /_link$/.test(h), n = +str(t.lanes); if (link) return n >= 2 && n <= 9 ? 3.6 : 2.6; const usual = /^(primary|secondary)$/.test(h) ? (one ? 3 : 5) : h === 'tertiary' ? (one ? 2 : 4) : one ? 1.6 : 2.2; return (Math.min(one ? 4 : 5, n >= 1 && n <= 9 ? n : usual) * 3.3 + 0.8) / 2; }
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

const long = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
// how far a point is from a line, and the place on it that is nearest
const nearest = (x, y, p) => { let m = Infinity, q = null; for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0, d = Math.hypot(ax + dx * t - x, ay + dy * t - y); if (d < m) { m = d; q = [ax + dx * t, ay + dy * t]; } } return [m, q]; };

// the streets: { ways: [{ hw, aisle: false, p }], n }; drawn: the streets the map has, lines of [x, y, half as wide] in metres; onGround: as choose's, with the grooves. More than MOST of them are no answer for this box (it has some 2,800), and the steps that hold each against each other would take far too long: it stops
const MOST = 20000;
function streets(raw, lots, drawn, onGround) {
  const n = { all: 0, level: 0, off: 0, drawn: 0, lot: 0 }, L = lots.map(l => ({ l, b: boxOf(l[0]) })), W = drawn.map(w => ({ w, b: boxOf(w), r: Math.max(...w.map(p => p[2])) })), ways = [];
  const inLot = (x, y) => L.some(q => x > q.b[0] && x < q.b[2] && y > q.b[1] && y < q.b[3] && inside(q.l, x, y));
  // on one of the map's own streets, or within r of its side; not past its end, which is square: there the real one goes on as one of these
  const on = (x, y, r) => W.some(q => x > q.b[0] - q.r - r && x < q.b[2] + q.r + r && y > q.b[1] - q.r - r && y < q.b[3] + q.r + r && q.w.some((b, i) => { if (!i) return false; const a = q.w[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = ((x - a[0]) * dx + (y - a[1]) * dy) / l; if ((i === 1 && t < 3) || (i === q.w.length - 1 && t > l - 3)) return false; return toSeg(x, y, a, b) < Math.min(a[2], b[2]) + r; }));
  const all = []; for (const e of raw) { const t = tags(e); if (!e || e.type !== 'way' || !/^(?:(?:primary|secondary|tertiary)(?:_link)?|unclassified|residential|living_street)$/.test(str(t.highway)) || t.access === 'no') continue; if (++n.all > MOST) throw new Error(`overpass-roads/vegas-streets.json: more than ${MOST} street ways`); const p = line(e.geometry), up = !level(t); if (up) n.level++; if (p) all.push({ hw: wide(t), kind: t.highway + (t.oneway === 'yes' || t.oneway === '-1' ? 1 : 2), up, p }); }
  for (const { hw, kind, up, p: g } of even(all)) { if (up) continue;
    // (3 m in under the back of its sidewalk, so that no sand is left between; a piece that never gets clear of it is a carriageway or a turning lane of that street itself)
    const a = cutOut(g, onGround); if (!a.length) { n.off++; continue; } const b = a.flatMap(p => cutOut(p, (x, y) => !on(x, y, -3))).filter(p => p.some(q => !on(q[0], q[1], 7))); if (!b.length) { n.drawn++; continue; } const c = b.flatMap(p => cutOut(p, (x, y) => !inLot(x, y))); if (!c.length) { n.lot++; continue; }
    for (const p of c) ways.push({ hw, kind, aisle: false, p }); }
  return { ways: chain(ways, w => w.hw + w.kind).map(w => ({ hw: w.hw, aisle: false, p: simplify(w.p, 0.5) })).filter(w => long(w.p) > 3), n };
}
// a street comes in many pieces, one for each change of its tags: those as wide as each other (or alike by another word: like) that go on from each other, the straightest first, made one; l: the pieces it is made of, in order
function chain(ways, like = w => w.hw) {
  const ends = new Map(), next = new Map(), key = (w, e) => `${like(w)} ${w.p[e ? w.p.length - 1 : 0].map(v => Math.round(v * 10))}`, out = [], done = new Set(), id = (i, e) => i * 2 + e;
  const dir = (w, e) => { const n = w.p.length, a = w.p[e ? n - 1 : 0], b = w.p[e ? n - 2 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; };
  ways.forEach((w, i) => { for (const e of [0, 1]) { const k = key(w, e), l = ends.get(k); if (l) l.push([i, e]); else ends.set(k, [[i, e]]); } });
  for (const l of ends.values()) { const pairs = []; l.forEach(([i, e], n) => { for (const [j, f] of l.slice(n + 1)) { if (i === j) continue; const a = dir(ways[i], e), b = dir(ways[j], f), k = -a[0] * b[0] - a[1] * b[1]; if (k > 0.5) pairs.push([k, id(i, e), id(j, f)]); } }); pairs.sort((a, b) => b[0] - a[0]); for (const [, a, b] of pairs) if (!next.has(a) && !next.has(b)) { next.set(a, b); next.set(b, a); } }
  ways.forEach((w, i) => { if (done.has(i)) return; let at = id(i, 0); const seen = new Set([i]); while (next.has(at)) { const q = next.get(at) ^ 1; if (seen.has(q >> 1)) break; seen.add(q >> 1); at = q; }   // (back to where the street starts, then along it)
    const p = [], l = []; for (;;) { const k = at >> 1; if (done.has(k)) break; done.add(k); l.push(ways[k]); const q = at & 1 ? ways[k].p.slice().reverse() : ways[k].p; p.push(...(p.length ? q.slice(1) : q)); at ^= 1; if (!next.has(at)) break; at = next.get(at); } out.push({ hw: w.hw, p, l }); });
  return out;
}
// One street keeps one width. Its lanes change at every turning lane, and each change, drawn, is a step in its kerb with a round end: a street of blobs. So along a street, whatever its lanes, a stretch of one width shorter than EVEN is as wide as the longer
// of the two beside it, the shortest stretch first
const EVEN = 400;
function even(ways) {
  for (const c of chain(ways, w => w.kind)) { const r = []; for (const w of c.l) { const q = r[r.length - 1]; if (q && q.hw === w.hw) { q.m += long(w.p); q.l.push(w); } else r.push({ hw: w.hw, m: long(w.p), l: [w] }); }
    while (r.length > 1) { let k = 0; r.forEach((q, i) => { if (q.m < r[k].m) k = i; }); if (r[k].m >= EVEN) break; const a = r[k - 1], b = r[k + 1], to = !a || (b && b.m > a.m) ? b : a; to.m += r[k].m; to.l.push(...r[k].l); r.splice(k, 1); if (a && b && a.hw === b.hw) { a.m += b.m; a.l.push(...b.l); r.splice(k, 1); } }
    for (const q of r) for (const w of q.l) w.hw = q.hw; }
  return ways;
}

// The map draws no street where one of its highways lies on the ground (js/map3d/lvground.js, road): a ramp cuts the street, and what is left between two ramps, or between a ramp and the next street, can be a few metres of asphalt with two round ends. Those go.
// A clear stretch of a street (the map's own steps, STEP) has ends that meet something, a drive, another street, one of the map's own, a car park, and ends that a highway has cut, which meet nothing. A stretch that nothing meets at all, shorter than ISLE, is left out; one that
// something does meet loses what is past it, up to the cut, when that is shorter than SPUR. What met only what has gone is cut then too, and so on until nothing changes. An end that was a dead end before any of it stays one, and so does a stub that goes on beyond the ramp, within GAP: that gap is the map's to leave.
// road(x, y, r): is a highway within r metres. The streets again, a street with a stretch left out of its middle as two; and how many stretches and metres went
const STEP = 9, ISLE = 150, SPUR = 60, GAP = 40;
function clear(streets, drives, lots, drawn, road) {
  const cut = (w, a, b) => { const p = []; let s = 0; for (let i = 1; i < w.p.length; i++) { const u = w.p[i - 1], v = w.p[i], l = Math.hypot(v[0] - u[0], v[1] - u[1]), at = t => [u[0] + (v[0] - u[0]) * t / l, u[1] + (v[1] - u[1]) * t / l]; if (l && s + l > a && s < b) { if (!p.length) p.push(s < a ? at(a - s) : u); p.push(s + l > b ? at(b - s) : v); } s += l; } return p; };
  // where along a street w (metres) another line, o, touches it: at an end of the one or the other, or where they cross
  const touch = (w, o) => { const out = []; let s = 0; for (let i = 1; i < w.p.length; i++) { const u = w.p[i - 1], v = w.p[i], dx = v[0] - u[0], dy = v[1] - u[1], l = Math.hypot(dx, dy); if (!l) continue;
      for (const e of [o.p[0], o.p[o.p.length - 1]]) { const t = Math.max(0, Math.min(1, ((e[0] - u[0]) * dx + (e[1] - u[1]) * dy) / (l * l))); if (Math.hypot(u[0] + dx * t - e[0], u[1] + dy * t - e[1]) <= Math.max(2.5, w.hw)) out.push(s + t * l); }
      for (let k = 1; k < o.p.length; k++) { const a = o.p[k - 1], ex = o.p[k][0] - a[0], ey = o.p[k][1] - a[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const t = ((a[0] - u[0]) * ey - (a[1] - u[1]) * ex) / d, q = ((a[0] - u[0]) * dy - (a[1] - u[1]) * dx) / d; if (t >= 0 && t <= 1 && q >= 0 && q <= 1) out.push(s + t * l); } s += l; }
    if (nearest(...w.p[0], o.p)[0] <= Math.max(2.5, o.hw)) out.push(0); if (nearest(...w.p[w.p.length - 1], o.p)[0] <= Math.max(2.5, o.hw)) out.push(s); return out; };
  const rings = lots.map(l => l[0].concat([l[0][0]])), fast = drives.map(w => ({ hw: w.hw, p: w.p, b: boxOf(w.p) })), runs = []; let gone = 0, metres = 0;
  const run = (w, a, b) => { const p = cut(w, a, b); return { w, a, b, p, hw: w.hw, b0: boxOf(p) }; };
  streets.forEach(w => { const L = long(w.p); let s = 0, r = null; for (let i = 1; i < w.p.length; i++) { const u = w.p[i - 1], v = w.p[i], l = Math.hypot(v[0] - u[0], v[1] - u[1]), n = Math.max(1, Math.ceil(l / STEP)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (road(u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, w.hw)) r = null; else if (r) r[1] = s + l * (k + 1) / n; else runs.push(r = [s + l * k / n, s + l * (k + 1) / n, w, L]); } s += l; } });
  let list = runs.map(([a, b, w, L]) => { const r = run(w, a, b); r.cut = [a > 0.01, b < L - 0.01]; return r; }); const all = list.slice();
  const on = (r, e) => list.some(o => o.w === r.w && o !== r && (e ? o.a >= r.b && o.a - r.b < GAP : o.b <= r.a && r.a - o.b < GAP));
  for (let again = true, first = true; again; first = false) { again = false; for (const r of list.slice()) {
      const m = long(r.p), at = []; for (const o of fast) if (o.b[0] < r.b0[2] + 9 && o.b[2] > r.b0[0] - 9 && o.b[1] < r.b0[3] + 9 && o.b[3] > r.b0[1] - 9) at.push(...touch(r, o)); for (const o of list) if (o.w !== r.w && o.b0[0] < r.b0[2] + 9 && o.b0[2] > r.b0[0] - 9 && o.b0[1] < r.b0[3] + 9 && o.b0[3] > r.b0[1] - 9) at.push(...touch(r, o));
      [r.p[0], r.p[r.p.length - 1]].forEach((e, k) => { if (rings.some(q => nearest(e[0], e[1], q)[0] < 7) || drawn.some(q => nearest(e[0], e[1], q)[0] < q[0][2] + 14)) at.push(k ? m : 0); });
      const lo = at.length ? Math.min(...at) : m, hi = at.length ? Math.max(...at) : 0, off = [lo > Math.max(2.5, r.hw), m - hi > Math.max(2.5, r.hw)]; if (first) r.dead = [0, 1].map(k => off[k] && !r.cut[k] && !streets.some(o => o !== r.w && nearest(...r.p[k ? r.p.length - 1 : 0], o.p)[0] <= Math.max(2.5, o.hw)));
      if (!at.length) { if (m < ISLE && !(r.dead[0] && r.dead[1])) { list.splice(list.indexOf(r), 1); again = true; gone++; metres += m; } continue; }
      const a = off[0] && !r.dead[0] && !on(r, 0) && lo < SPUR ? lo : 0, b = off[1] && !r.dead[1] && !on(r, 1) && m - hi < SPUR ? hi : m; if (!a && b === m) continue; again = true; gone++; metres += m - Math.max(0, b - a); const k = list.indexOf(r); if (b - a < 3) { list.splice(k, 1); continue; } const q = run(r.w, r.a + a, r.a + b); q.cut = r.cut; q.dead = r.dead; list[k] = q; } }
  // the streets, each without what went; where nothing went, as it was, the ground under the highways too
  const ways = streets.flatMap(w => { const was = all.filter(r => r.w === w), now = list.filter(r => r.w === w); if (was.length === now.length && was.every((r, i) => r === now[i])) return [w]; const L = long(w.p), out = []; let q = null;
    was.forEach((r, i) => { const k = now.find(o => o.a >= r.a - 0.01 && o.b <= r.b + 0.01); if (!k) { q = null; return; } const a = k.a > r.a + 0.01 ? k.a : q ? null : i ? k.a : 0, b = k.b < r.b - 0.01 ? k.b : i === was.length - 1 ? L : k.b; if (a !== null) out.push(q = [a, b]); else q[1] = b; if (k.b < r.b - 0.01) q = null; });
    return out.map(([a, b]) => ({ hw: w.hw, aisle: false, p: cut(w, a, b) })).filter(o => o.p.length > 1 && long(o.p) > 3); });
  return { ways, gone, metres };
}

// where an end of one of these ways lies a few metres (JOIN) short of the side of another, more or less ahead of it: the piece between, [{ hw, aisle, p: [the end, the place on the other's middle line] }]. Not an end that touches one already, or lies at a car park; one with nothing near ahead is a dead end, and stays one.
// st: how many of the ways, the last ones, are streets: two ends of those that face each other over at most BRIDGE metres are one street, cut where it crosses a wash or a passage on a short bridge, and joined too
const JOIN = 7, BRIDGE = 26;
function joins(ways, lots, st = 0) {
  const loose = [], first = ways.length - st;
  const C = 40, by = new Map(), key = (i, j) => i * 100000 + j, out = [], L = lots.map(l => ({ r: l[0].concat([l[0][0]]), l, b: boxOf(l[0]) }));
  for (const w of ways) { const b = boxOf(w.p); for (let i = Math.floor((b[0] - 20) / C); i <= Math.floor((b[2] + 20) / C); i++) for (let j = Math.floor((b[1] - 20) / C); j <= Math.floor((b[3] + 20) / C); j++) { const k = key(i, j), l = by.get(k); if (l) l.push(w); else by.set(k, [w]); } }
  const atLot = (x, y, r) => L.some(q => x > q.b[0] - r && x < q.b[2] + r && y > q.b[1] - r && y < q.b[3] + r && (inside(q.l, x, y) || nearest(x, y, q.r)[0] < r));
  ways.forEach((w, k) => { if (closed(w.p)) return; for (const [e, f] of [[w.p[0], w.p[1]], [w.p[w.p.length - 1], w.p[w.p.length - 2]]]) {
    const l = Math.hypot(e[0] - f[0], e[1] - f[1]); if (!l) continue; let best = null, met = false; for (const o of by.get(key(Math.floor(e[0] / C), Math.floor(e[1] / C))) || []) { if (o === w) continue; const [d, q] = nearest(e[0], e[1], o.p); if (d <= Math.max(2.5, o.hw)) { met = true; break; } const ahead = ((q[0] - e[0]) * (e[0] - f[0]) + (q[1] - e[1]) * (e[1] - f[1])) / (d * l); if (d - o.hw <= JOIN && ahead > 0.5 && (!best || d < best[0])) best = [d, q]; }
    if (!met && !best && k >= first && !atLot(e[0], e[1], 5)) loose.push([w, e, [(e[0] - f[0]) / l, (e[1] - f[1]) / l]]);
    if (met || !best || atLot(e[0], e[1], 5) || atLot((e[0] + best[1][0]) / 2, (e[1] + best[1][1]) / 2, 0)) continue; out.push({ hw: w.hw, aisle: w.aisle, p: [e, best[1]] }); } });
  loose.forEach(([w, e, u], i) => { for (const [o, g, v] of loose.slice(i + 1)) { const x = g[0] - e[0], y = g[1] - e[1], l = Math.hypot(x, y); if (o !== w && l > 0 && l < BRIDGE && Math.min(x * u[0] + y * u[1], -x * v[0] - y * v[1]) > 0.94 * l) out.push({ hw: Math.min(w.hw, o.hw), aisle: false, p: [e, g] }); } });
  return out;
}

// the streets without those that nothing meets, at either end or between: the open cutting of a road that comes out of one tunnel and goes into the next
function reached(streets, others, lots, drawn, onGround) {
  const near = (p, q, r) => p.some(e => nearest(e[0], e[1], q)[0] < r), ends = w => [w.p[0], w.p[w.p.length - 1]], all = streets.concat(others).map(w => ({ w, b: boxOf(w.p), r: w.hw + 2 })), rings = lots.map(l => l[0].concat([l[0][0]]));
  return streets.filter(w => { const b = boxOf(w.p), r = w.hw + 2; return all.some(o => o.w !== w && o.b[0] < b[2] + 12 && o.b[2] > b[0] - 12 && o.b[1] < b[3] + 12 && o.b[3] > b[1] - 12 && (near(ends(o.w), w.p, r) || near(ends(w), o.w.p, o.r))) || rings.some(q => near(ends(w), q, 7)) || drawn.some(q => near(ends(w), q, q[0][2] + 14)) || ends(w).some(([x, y]) => [[-9, 0], [9, 0], [0, -9], [0, 9]].some(([i, j]) => !onGround(x + i, y + j))); });
}

// the map's own highways as it lays them: near(x, y, r in metres) of js/map3d/roads.js, asked in the metres of here. Only the Strip's are worked out (the Bay Area's list goes in empty)
function highways(c, run, to, list) {
  const { M3D, GEO, Geom } = c.window, land = M3D.land, b = GEO.regions.vegas; M3D.hx = () => land.HX; run('js/map3d/roads.js'); run(M3D.roads.DATA); const D = M3D.roadData, data = Object.assign({}, D, { areas: D.areas.map(a => a.name === 'vegas' ? a : Object.assign({}, a, { count: 0, data: '' })) }); delete data.primary;
  const hood = (x, y) => { const q = list.find(([, r, e]) => x > e[0] && x < e[2] && y > e[1] && y < e[3] && pip(r[0], x, y) && !r.slice(1).some(h => pip(h, x, y))); return q ? q[0] : -1; };
  const net = M3D.roads.make(data, { hood, hAt: i => land.topOf(i), step: () => 0, bridges: [], valley: [b[0] - 9, b[1] - 9, b[2] + 9, b[3] + 9], clips: [], lids: [], flat: false, streets: false }); for (const v of net.plan) if (v === 'far') break; if (net.lines < 500) throw new Error('js/map3d/roads.js: the highways could not be laid');
  return (x, y, r) => { const p = to(x, y); return net.near(p[0], p[1], r / Geom.UNIT_M); };
}

// the bytes: how many ways, each its half width in decimetres times two plus one for an aisle, its count of points and them; how many areas, each its kind, its count of points and them. Counts are unsigned varints, steps zigzag
// varints in decimetres, each from the point before
function pack({ ways, areas }) {
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v); let px = 0, py = 0; const at = ([x, y]) => { const a = Math.round(x * 10), b = Math.round(y * 10); sv(a - px); sv(b - py); px = a; py = b; };
  uv(ways.length); for (const w of ways) { uv(Math.round(w.hw * 10) * 2 + (w.aisle ? 1 : 0)); uv(w.p.length); w.p.forEach(at); } uv(areas.length); for (const a of areas) { uv(a.kind); uv(a.p.length); a.p.forEach(at); } return Buffer.from(bytes);
}

// ---------- the golf courses ----------
const GOLF = ['Wynn Golf Course', 'Bali Hai Golf Club', 'Las Vegas Golf Center', 'Las Vegas Country Club', 'Las Vegas National Golf Club'];   // by the names js/map3d/parkdata.js has them under
const GBOX = [[36.1217, -115.1652, 36.1300, -115.1545], [36.0741, -115.1808, 36.0848, -115.1724], [36.0658, -115.1728, 36.0716, -115.1667], [36.1302, -115.1524, 36.1411, -115.1375], [36.1184, -115.1279, 36.1300, -115.1183]];
const GQ = '[out:json][timeout:120];(' + GBOX.map(b => { const q = '(' + b.map(v => v.toFixed(4)).join(',') + ');'; return `nwr["golf"]${q}nwr["leisure"="golf_course"]${q}wr["natural"]${q}node["natural"="tree"]${q}wr["landuse"~"^(grass|forest)$"]${q}way["highway"]${q}way["barrier"]${q}way["waterway"]${q}`; }).join('') + ');out geom;';
const G = { fairway: 0, green: 1, sand: 2, water: 3, desert: 4, tee: 5 }, GU = 2, THIN = 5;   // the kinds of area; how many steps of the packed list to a metre; a pond's arm under twice this many metres wide is left out, as js/map3d/coast.js does: streams a few metres wide, simplified, were thin blue zigzags over the grass
function fetchGolf(file) {
  return new Promise((ok, no) => { const u = new URL('https://overpass-api.de/api/interpreter'), data = Buffer.from('data=' + encodeURIComponent(GQ)), q = https.request({ hostname: u.hostname, path: u.pathname, method: 'POST', timeout: 200000, headers: { 'User-Agent': 'map-data-fetch/1.0', 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': data.length } }, r => {
    const l = []; let n = 0; r.on('data', d => { n += d.length; if (n > MAX) return q.destroy(new Error('the answer is over the size limit')); l.push(d); }); r.on('error', no); r.on('end', () => { if (r.statusCode !== 200 || !/json/.test(String(r.headers['content-type']))) return no(new Error('the server answered ' + r.statusCode + ': stopped')); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file.replace(/json$/, 'query'), GQ); fs.writeFileSync(file + '.part', Buffer.concat(l)); fs.renameSync(file + '.part', file); ok(); }); });
    q.on('timeout', () => q.destroy(new Error('timeout'))); q.on('error', no); q.end(data); });
}
// the closed rings of a way or a relation: { out: [ring, ...], in: [...] } (first point not said again); a relation's ways joined end to end; a ring that does not close is left out
function ringsOf(e) {
  const o = { out: [], in: [] }; if (e.type === 'way') { const g = line(e.geometry); if (g && closed(g)) o.out.push(g.slice(0, -1)); return o; } if (e.type !== 'relation' || !Array.isArray(e.members)) return o;
  for (const role of ['outer', 'inner']) { const l = e.members.filter(m => m && m.type === 'way' && m.role === role).map(m => line(m.geometry)).filter(Boolean), same = (a, b) => a[0] === b[0] && a[1] === b[1]; while (l.length) { let r = l.shift(); for (let go = true; go && !closed(r);) { go = false; for (let i = 0; i < l.length; i++) { const q = l[i], z = r[r.length - 1]; if (same(q[0], z) || same(q[q.length - 1], z)) { r = r.concat((same(q[0], z) ? q : q.slice().reverse()).slice(1)); l.splice(i, 1); go = true; break; } } } if (closed(r)) o[role === 'outer' ? 'out' : 'in'].push(r.slice(0, -1)); } }
  return o;
}
const wound = (r, up) => (area(r) > 0) === up ? r : r.slice().reverse(), thin = (r, tol) => ring(r.concat([r[0]]), tol), mid = r => { const b = boxOf(r); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
// a number for a place, the same in every run (0 to 1)
const chance = (a, b, s) => { let h = (s ^ Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
const wave = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (chance(i, j, s) * (1 - a) + chance(i + 1, j, s) * a) * (1 - b) + (chance(i, j + 1, s) * (1 - a) + chance(i + 1, j + 1, s) * a) * b; };
// by course: how many trees of a hundred are palms, and how many of the others firs and pines; how thick they stand. A guess from what each course is known for: the Wynn's pines, Bali Hai's palms
const WOOD = { 'Wynn Golf Course': [6, 1.15], 'Bali Hai Golf Club': [72, 1.25], 'Las Vegas Golf Center': [30, 1.1], 'Las Vegas Country Club': [14, 1], 'Las Vegas National Golf Club': [12, 1] };

// the courses of an answer: { name, out: [ring, the holes ...], areas: [{ kind, r: [ring, the holes ...] }], lines: [{ hw, p }], pins: [[x, y]], trees: [{ palm, r: 0 to 3, p }], guessed: how many greens, tees and trees are not the data's }. F: js/map3d/land.js's field; lots: lotRings
function golf(list, F, lots = []) {
  const out = []; for (const name of GOLF) { const c = list.find(e => e && tags(e).leisure === 'golf_course' && tags(e).name === name); if (!c) throw new Error('no course by the name of ' + name); const R = ringsOf(c); if (!R.out.length) throw new Error(name + ': its outline does not close');
    const outer = R.out.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))), O1 = [...outer.map(r => wound(thin(r, .7), true)), ...R.in.map(r => wound(thin(r, .7), false))], isIn = (x, y) => outer.some(r => pip(r, x, y)) && !R.in.some(r => pip(r, x, y)), B = boxOf(outer.flat());
    const q = { name, out: O1, areas: [], lines: [], pins: [], trees: [], guessed: { greens: 0, tees: 0, trees: 0 } }, put = (kind, rings, tol, least) => { const o = rings.out.filter(r => isIn(...mid(r)) || r.some(p => isIn(...p))); for (const r of o) { const t = thin(r, tol); if (t.length < 3 || Math.abs(area(t)) < least) continue; q.areas.push({ kind, r: [wound(t, true), ...rings.in.filter(h => pip(r, ...h[0])).map(h => wound(thin(h, tol), false)).filter(h => h.length > 2 && -area(h) > least)] }); } }, holes = [], roads = [];
    for (const e of list) { const t = tags(e); if (e.type === 'node') { if (!num(e.lat) || !num(e.lon)) continue; const p = [(e.lon - O[0]) * KX, (e.lat - O[1]) * KY]; if (!isIn(...p)) continue; if (t.golf === 'pin') q.pins.push(p); else if (t.natural === 'tree') q.trees.push({ palm: t.leaf_type === 'palm', r: 1, p }); continue; }
      const g = str(t.golf), n = str(t.natural); if (g === 'fairway' || g === 'driving_range') put(G.fairway, ringsOf(e), .9, 60); else if (g === 'green') put(G.green, ringsOf(e), .5, 30); else if (g === 'tee') put(G.tee, ringsOf(e), .3, 12); else if (g === 'bunker' || n === 'sand') put(G.sand, ringsOf(e), .6, 12); else if (n === 'scrub' || n === 'bare_rock' || n === 'mud') put(G.desert, ringsOf(e), .8, 60);
      else if (n === 'water' || g === 'water_hazard' || g === 'lateral_water_hazard') { for (const r of ringsOf(e).out) { if (!isIn(...mid(r)) && !r.some(p => isIn(...p))) continue; const b = boxOf(r), h = THIN / 3, f = F.grid(b, h, 2 * THIN + 6), f0 = F.distTo(f, F.insideOf(f, [r]), F.ringSegs([r]), THIN + 2 * h), S = F.contour(f, f0, -THIN), f1 = F.distTo(f, F.insideBelow(f, f0, -THIN), S, THIN + 2 * h); for (const l of F.loopsOf(F.contour(f, f1, THIN))) if (l.length > 4) { const w = l.map(p => [p[0], p[1]]); if (Math.abs(area(w)) > 250) put(G.water, { out: [w], in: [] }, .7, 250); } } }
      if (e.type !== 'way') continue; const L = line(e.geometry); if (!L) continue; if (g === 'hole') { holes.push(L); continue; } if (t.highway === 'service' && level(t)) roads.push(L); const path = g === 'cartpath' || g === 'path' || /^(path|track|footway)$/.test(str(t.highway)), drive = t.highway === 'service' && level(t) && t.service !== 'driveway'; if (!path && !drive) continue;
      const m = drive && !path ? 4 : 2, W = [[m, 0], [-m, 0], [0, m], [0, -m]]; for (const p of cutOut(L, (x, y) => isIn(x, y) && W.every(([a, b]) => isIn(x + a, y + b)))) { const s = simplify(p, .8); let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (l > 8) q.lines.push({ hw: path ? 1.4 : 2.7, p: s }); } }
    // a course the data has flags but no greens, or no tees for: a green round each flag, and two tees at the start of each hole
    if (!q.areas.some(a => a.kind === G.green)) q.pins.forEach(([x, y], i) => { const r = []; for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, d = 10.5 + 2.6 * Math.sin(2 * a + i) + 1.4 * Math.sin(3 * a + 2 * i); r.push([x + d * Math.cos(a), y + d * Math.sin(a)]); } q.areas.push({ kind: G.green, r: [wound(r, true)] }); q.guessed.greens++; });
    if (!q.areas.some(a => a.kind === G.tee)) for (const h of holes) { const [a, b] = h, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; if (!isIn(...a)) continue; for (const s of [2, 24]) { const r = [[-6, -4], [6, -4], [6, 4], [-6, 4]].map(([e, f]) => [a[0] + u[0] * (s + e) - u[1] * f, a[1] + u[1] * (s + e) + u[0] * f]); q.areas.push({ kind: G.tee, r: [wound(r, true)] }); q.guessed.tees++; } }
    plant(q, { B, isIn, holes: holes.filter(h => h.some(p => isIn(...p))), roads, lots }); out.push(q); }
  return out;
}
// The trees the data has not: along the holes, where the rough is, in the gaps between the fairways and round the edge, thicker in drifts; few on a lawn no hole is near, and on the practice ground (the Golf Center, whose holes the data does not name) along the paths and the edge alone; none on or by what is mown, on sand, a path or a road, in a pond, or in the way of the ball from the tee.
function plant(q, { B, isIn, holes, roads, lots }) {
  const segs = [], add = (r, c, hw = 0, open) => { for (let i = open ? 1 : 0, j = open ? 0 : r.length - 1; i < r.length; j = i++) segs.push([r[j], r[i], c, hw]); }, C = 32, cells = new Map(), key = (i, j) => i * 65536 + j;
  // (c: 0 mown, 1 a green, 2 sand, 3 water, 4 a path or a road, 5 the line a hole is played along, 6 the course's own edge)
  for (const a of q.areas) if (a.kind !== G.desert) for (const r of a.r) add(r, { [G.fairway]: 0, [G.tee]: 0, [G.green]: 1, [G.sand]: 2, [G.water]: 3 }[a.kind]); for (const l of q.lines) add(l.p, 4, l.hw, true); for (const r of roads) add(r, 4, 3.5, true); for (const h of holes) add(h, 5, 0, true); for (const r of q.out) add(r, 6);
  for (const s of segs) { const x0 = Math.min(s[0][0], s[1][0]), x1 = Math.max(s[0][0], s[1][0]), y0 = Math.min(s[0][1], s[1][1]), y1 = Math.max(s[0][1], s[1][1]); for (let i = Math.floor((x0 - 40) / C); i <= Math.floor((x1 + 40) / C); i++) for (let j = Math.floor((y0 - 40) / C); j <= Math.floor((y1 + 40) / C); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); } }
  const far = (x, y) => { const d = [40, 40, 40, 40, 40, 40, 40]; for (const s of cells.get(key(Math.floor(x / C), Math.floor(y / C))) || []) { const e = toSeg(x, y, s[0], s[1]) - s[3]; if (e < d[s[2]]) d[s[2]] = e; } return d; }, solid = q.areas.filter(a => a.kind !== G.desert), dry = q.areas.filter(a => a.kind === G.desert), on = (l, x, y) => l.some(a => inside(a.r, x, y));
  const [palms, thick] = WOOD[q.name], took = q.trees.map(t => t.p), seed = GOLF.indexOf(q.name) + 90, ST = 8.5, near = (x, y, d) => took.some(p => Math.abs(p[0] - x) < d && Math.hypot(p[0] - x, p[1] - y) < d);
  for (let j = Math.floor(B[1] / ST); j * ST < B[3]; j++) for (let i = Math.floor(B[0] / ST); i * ST < B[2]; i++) { const x = (i + .1 + .8 * chance(i, j, seed)) * ST, y = (j + .1 + .8 * chance(i, j, seed + 50)) * ST; if (!isIn(x, y)) continue;
    const d = far(x, y), pal = chance(i, j, seed + 100) * 100 < palms, r = pal ? 1 : Math.min(3, Math.floor(chance(i, j, seed + 150) * 4)), R = pal ? 2.6 : 3.4 + r * .8; if (d[0] < R + 1.5 || d[1] < R + 4 || d[2] < R + 1 || d[3] < R + 1.5 || d[4] < R * .6 + .6 || d[5] < 11 || d[6] < R + .5) continue; if (on(solid, x, y) || lots.some(l => inside(l, x, y))) continue;
    const drift = wave(x / 46, y / 46, seed + 200), hole = !holes.length ? (d[4] < 13 ? .55 : 0) : d[0] > 39 && d[5] > 39 ? 0 : Math.max(0, 1 - Math.max(0, Math.min(d[0], d[5] - 14) - 5) / 30), edge = d[6] < 14 ? 1 : 0, p = thick * (.025 + .50 * hole * (.35 + 1.3 * drift) + .34 * edge) * (on(dry, x, y) ? .55 : 1); if (chance(i, j, seed + 250) > p || near(x, y, pal ? 6.5 : 8)) continue;
    took.push([x, y]); q.trees.push({ palm: pal, r, p: [x, y] }); q.guessed.trees++; }
}
// The bytes: how many courses; each its outline's rings (how many, each its count of points and them), its areas (each its kind, its rings), its lines (each half its width in decimetres, its points), its flags, its trees (each 8 for a palm plus its size, its point; row by row).
// Counts are unsigned varints, steps zigzag varints of half a metre, each from the point before
function packGolf(courses) {
  const bytes = [], uv = v => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; bytes.push(b); } while (v); }, sv = v => uv(v < 0 ? -2 * v - 1 : 2 * v); let px = 0, py = 0; const at = ([x, y]) => { const a = Math.round(x * GU), b = Math.round(y * GU); sv(a - px); sv(b - py); px = a; py = b; }, pts = p => { uv(p.length); p.forEach(at); }, rings = r => { uv(r.length); r.forEach(pts); };
  uv(courses.length); for (const c of courses) { rings(c.out); uv(c.areas.length); for (const a of c.areas) { uv(a.kind); rings(a.r); } uv(c.lines.length); for (const l of c.lines) { uv(Math.round(l.hw * 10)); pts(l.p); } pts(c.pins); const T = c.trees.map(t => [Math.floor(t.p[1] / 24), t]).sort((a, b) => a[0] - b[0] || (a[0] & 1 ? b[1].p[0] - a[1].p[0] : a[1].p[0] - b[1].p[0])); uv(T.length); for (const [, t] of T) { uv((t.palm ? 8 : 0) + t.r); at(t.p); } } return Buffer.from(bytes);
}

async function main() {
  const args = process.argv.slice(2), RAW = args[0] === '--raw' ? args[1] : null; if (!RAW) { console.error('usage: node tools/lvground3d.js --raw <dir> [--fetch]'); process.exit(2); }
  const gf = path.join(RAW, 'overpass-golf/vegas.json'); if (args.includes('--fetch') && !fs.existsSync(gf)) await fetchGolf(gf);
  const get = f => { const b = fs.readFileSync(path.join(RAW, f)); if (b.length > MAX) throw new Error(f + ': over size limit'); const j = JSON.parse(b.toString('utf8')); if (!j || !Array.isArray(j.elements) || /error|timed out|out of memory/i.test(str(j.remark))) throw new Error(f + ': not a whole answer'); return j.elements; };
  const parking = get('overpass/vegas-parking.json'), roads = get('overpass-roads/vegas-streets.json'), parks = get('overpass-parks/vegas.json'), water = get('overpass-coast/feat-vegas.json');
  // the ground the map draws: the places' blocks, as tools/lots3d.js asks for them
  const window = {}, c = vm.createContext({ window, console, performance, atob, location: { search: '' } }), run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/lotdata.js']) run(f);
  const proj = window.Geom.proj, lo = proj([BOX[1], BOX[2]]), hi = proj([BOX[3], BOX[0]]), list = window.M3D.land.blocks().blocks.flat().filter(r => r[0].some(q => q[0] > lo[0] && q[0] < hi[0] && q[1] > lo[1] && q[1] < hi[1])).map(r => [r, boxOf(r[0])]); if (!list.length) throw new Error('js/map3d/blocks.js: no block could be read');
  const onGround = (x, y) => { const [u, v] = proj([O[0] + x / KX, O[1] + y / KY]); return list.some(([r, b]) => u > b[0] && u < b[2] && v > b[1] && v < b[3] && pip(r[0], u, v) && !r.slice(1).some(h => pip(h, u, v))); };
  const got = choose(parking, parks, water, lotRings(window.M3D.lotData), onGround); if (got.ways.length < 400 || got.areas.length < 100) throw new Error(`only ${got.ways.length} drives and ${got.areas.length} areas: not whole answers`);
  const cs = golf(get('overpass-golf/vegas.json'), window.M3D.land.field, lotRings(window.M3D.lotData)), gb = packGolf(cs);
  // the streets the map has, and the grooves between the places, as the map itself makes them
  c.Geom = window.Geom; window.M3D.hx = () => 1; window.M3D.street = {}; for (const f of ['js/map3d/icons-lv2.js', 'js/map3d/lvground.js']) run(f);
  const metres = p => { const q = window.Geom.unproj(p[0], p[1]); return [(q[0] - O[0]) * KX, (q[1] - O[1]) * KY]; }, drawn = window.M3D.lvWays().map(w => w.map(p => [...metres(p), p[2] * window.Geom.UNIT_M])), more1 = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); return [a[0] + (a[0] - b[0]) / l * 1500, a[1] + (a[1] - b[1]) / l * 1500, a[2]]; }, seams = window.M3D.lvGround.seams(list.map(([r], i) => [i, [r]]), () => 0).map(s => s.ring.map(metres)); if (drawn.length < 7 || !seams.length) throw new Error('js/map3d/icons-lv2.js, js/map3d/lvground.js: the Strip\'s own streets or its grooves could not be read');
  { const w = drawn[0], n = w.length; drawn[0] = [more1(w[0], w[1]), ...w, more1(w[n - 1], w[n - 2])]; }   // (the boulevard goes straight on beyond both its ends)
  const lots = lotRings(window.M3D.lotData), ground = (x, y) => onGround(x, y) || seams.some(r => pip(r, x, y)), st = streets(roads, lots, drawn, ground);
  const road = highways(c, run, (x, y) => proj([O[0] + x / KX, O[1] + y / KY]), window.M3D.land.blocks().blocks.flatMap((l, i) => l.map(r => [i, r, boxOf(r[0])])).filter(q => q[2][0] > window.M3D.land.VEGAS_X)), cl = clear(st.ways, got.ways, lots, drawn, road), cut = cl.ways.length; st.ways = reached(cl.ways, got.ways, lots, drawn, ground); if (st.ways.length < 200) throw new Error(`only ${st.ways.length} streets: not a whole answer`); const jo = joins(got.ways.concat(st.ways), lots, st.ways.length), more = { ways: st.ways.concat(jo), areas: [] };
  const data = pack(got).toString('base64'), out = '// Generated by tools/lvground3d.js (do not edit by hand): the drives, gardens and still waters of the Las Vegas Strip, (streets) its side streets, and the valley\'s golf courses, from OpenStreetMap (Overpass API).\n// Read by js/map3d/lvground.js; asked for only once the Las Vegas map is open. The bytes: tools/lvground3d.js, pack and packGolf.\n'
    + 'window.M3D = window.M3D || {}; window.M3D.lvGroundData = ' + JSON.stringify({ origin: O, ways: got.ways.length, areas: got.areas.length, data, streets: { ways: more.ways.length, areas: 0, data: pack(more).toString('base64') }, golf: { names: GOLF, trees: cs.reduce((s, c) => s + c.trees.length, 0), data: gb.toString('base64') }, source: 'OpenStreetMap contributors, ODbL' }) + ';\n';
  const to = path.join(root, 'js/map3d/lvgrounddata.js'); fs.writeFileSync(to + '.part', out); fs.renameSync(to + '.part', to);
  const km = got.ways.reduce((s, w) => s + w.p.slice(1).reduce((q, b, i) => q + Math.hypot(b[0] - w.p[i][0], b[1] - w.p[i][1]), 0), 0) / 1000, k = v => got.areas.filter(a => a.kind === v).length;
  console.log(`service ways: ${got.n.service}; not at ground level: ${got.n.level}; a garage's aisles: ${got.n.garage}; off the map's ground: ${got.n.off}; all of it in a drawn lot: ${got.n.lot}; drives kept: ${got.ways.length} pieces, ${km.toFixed(1)} km, ${got.ways.reduce((s, w) => s + w.p.length, 0)} points`);
  console.log(`gardens: ${k(0)}; loops' islands: ${k(1)}; waters: ${k(2)}; parks and golf (left to js/map3d/parks.js): ${k(3)}`);
  console.log(`streets: ${st.n.all}; not at ground level: ${st.n.level}; off the map's ground: ${st.n.off}; the map's own already: ${st.n.drawn}; all of it in a drawn lot: ${st.n.lot}; cut short by a highway and left out: ${cl.gone} stretches, ${(cl.metres / 1000).toFixed(1)} km; met by nothing: ${cut - st.ways.length}; kept: ${st.ways.length} pieces, ${(st.ways.reduce((s, w) => s + long(w.p), 0) / 1000).toFixed(1)} km; ends joined: ${jo.length}`);
  for (const c of cs) { const k = v => c.areas.filter(a => a.kind === v).length; console.log(`${c.name}: fairways ${k(0)}, greens ${k(1)}, tees ${k(5)}, sand ${k(2)}, ponds ${k(3)}, desert ${k(4)}, paths ${c.lines.length}, flags ${c.pins.length}, trees ${c.trees.length} (${c.trees.filter(t => t.palm).length} palms); set out by rule: ${c.guessed.greens} greens, ${c.guessed.tees} tees, ${c.guessed.trees} trees`); } console.log(`golf: ${gb.length} bytes`);
  console.log(`js/map3d/lvgrounddata.js: ${out.length} bytes raw, ${zlib.gzipSync(Buffer.from(out), { level: 9 }).length} bytes gzipped`);
}
module.exports = { choose, streets, joins, reached, chain, even, clear, wide, pack, half, level, cutOut, lotRings, KIND, golf, packGolf, ringsOf, G, GOLF };
if (require.main === module) main().catch(e => { console.error('lvground3d: ' + e.message); process.exit(1); });
