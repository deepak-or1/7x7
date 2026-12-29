#!/usr/bin/env node
// Makes js/map3d/walldata.js: what the outer walls of each real building in the core of San Francisco are made of (brick, stone, concrete, stucco, ...), as far as public records tell, for js/map3d/close.js;
// and which of their walls are closed up to the building beside them (streetWall below, from the outlines alone: no record goes into that).
//
//   node tools/walls3d.js --raw <dir>
//   node tools/walls3d.js --check        says whether UNDRAWN below, the outlines the map does not draw, still holds, and writes nothing (exit code 1: it does not)
//
// --raw: where the records are: <dir>/<source>/*.json, each file the answer as it came. No network here: SOURCES below says what to ask for. The answers are treated as untrusted data: size limit, JSON only, type checks on every field used,
// nothing in them is ever run. Keep the folder outside the repository (the pages hold addresses): only the letters below go in, one an outline.
// Run it by hand after js/map3d/buildings.js, era.js, scan.js or heroes.js changes, or how js/map3d/real.js reads the outlines (close.js leaves a list made for other outlines unused; tools/close-test.cjs says when the street wall is out of date). No packages.
// After the roads change (js/map3d/roadfine.js, roaddata.js, roads.js, tunnels.js), a landmark's place, or which outlines real.js lets stand: --check first. It opens the map in headless Chrome, through tools/shot.js (three.js comes from its CDN, as on the page), and
// asks it which outlines it leaves out (real.js undrawn). Where that is another list than UNDRAWN it prints the one to put there; then run the tool again.
//
// What is a record and what a choice: the records tell a building's construction class, now and then its facing, never its paint. The class settles the wall of most (a wood frame here is stucco or painted wood; a listed brick building is brick), and only
// narrows it for the rest (rule: how sure, 1 to 4). Which of two bricks, or which glass, is picked by the parcel's number, the same every time; so is every colour (js/map3d/close.js), but for the few OpenStreetMap has (paint).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');

// all DataSF (data.sf.gov, the City and County of San Francisco's open data; public domain, PDDL) but osm; BOX: the core's box, with 'active=true' and intersects(shape, BOX)
const SOURCES = {
  parcels: 'acdm-wktn: blklot, mapblklot, and shape where blklot = mapblklot: the lots, and which lot each condominium is on',
  roll: "wv5m-vpq2, the Assessor's roll of 2025: parcel_number, construction_type, year_property_built",
  kinds: 'i98e-djp9, building permits: block, lot, existing_construction_type, count(*) as n, by those three',
  added: "i98e-djp9: block, lot, proposed_construction_type, max(completed_date) as done, of permit_type 1 and 2 (new buildings), status 'complete'",
  umb: 'i98e-djp9: block, lot, description, of those that name the ordinance on unreinforced brick buildings (UMB)',
  soft: 'beah-shgi, the soft-story list (wood frames of three floors and up): parcel_number',
  tall: '5kya-mfst, the Tall Building Inventory: polygon, facade_material',
  osm: "OpenStreetMap (ODbL), Overpass answers with 'out geom' of the box's building and building:part: the tags building:material, building:facade:material and building:colour" };
// Walls a written source names where the rules below had another: { base parcel: kind }. All three from the City's own landmark reports (sfplanning.org, Landmarks), looked up by hand; the facts only
const TOLD = {
  '0224079': 1,   // City Landmark 122, case report of 1980: "brick" (the gymnasium and centre; the roll has it a wood frame)
  '0224078': 2,   // the same report, the residence beside it: sandstone, brick and concrete
  '0191004': 2,   // City Landmark 235: yellow-brown brick (the class says brick, not which)
};
const [RED, BUFF, STONE, CONC, STUCCO, LOFT, PANEL, DARK, GREEN, BLUE] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], HOW = ['no record', 'told', 'on a City list', 'its class settles it', 'its class narrows it'];
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// ---------- the records ----------
const MAX = 120 << 20, str = v => typeof v === 'string' ? v.slice(0, 2000) : typeof v === 'number' ? String(v) : '', int = v => /^\d{1,7}$/.test(str(v)) ? +v : 0, isNum = v => typeof v === 'number' && Number.isFinite(v), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function read(raw, name) { const d = path.join(raw, name), out = []; for (const f of fs.readdirSync(d).filter(f => f.endsWith('.json')).sort()) { const p = path.join(d, f); if (fs.statSync(p).size > MAX) throw new Error(`${name}/${f} is over the size limit`); const j = JSON.parse(fs.readFileSync(p, 'utf8')), l = name === 'osm' ? j && j.elements : j; if (!Array.isArray(l)) throw new Error(`${name}/${f} is not a list`); for (const x of l) if (x && typeof x === 'object') out.push(x); } return out; }
const ring = r => Array.isArray(r) && r.length >= 4 && r.length < 50000 && r.every(q => Array.isArray(q) && isNum(q[0]) && isNum(q[1])) ? r : null;
const ringsOf = g => (g && g.type === 'Polygon' && Array.isArray(g.coordinates) ? g.coordinates : g && g.type === 'MultiPolygon' && Array.isArray(g.coordinates) ? [].concat(...g.coordinates.filter(Array.isArray)) : []).map(ring).filter(Boolean);
// the outer rings of an OpenStreetMap building: a way is its own; a relation's outer ways are joined end to end
function outer(e) { const line = g => (Array.isArray(g) ? g : []).filter(q => q && isNum(q.lon) && isNum(q.lat)).map(q => [q.lon, q.lat]); if (e.type === 'way') return [ring(line(e.geometry))].filter(Boolean);
  const same = (p, q) => p[0] === q[0] && p[1] === q[1], L = (Array.isArray(e.members) ? e.members : []).filter(m => m && (m.role === 'outer' || m.role === '')).map(m => line(m.geometry)).filter(l => l.length > 1), out = [];
  while (L.length) { let r = L.shift(); for (let hit = true; hit && !same(r[0], r[r.length - 1]);) { hit = false; for (let i = 0; i < L.length; i++) { const end = r[r.length - 1], l = L[i]; if (same(l[0], end)) r = r.concat(l.slice(1)); else if (same(l[l.length - 1], end)) r = r.concat(l.slice(0, -1).reverse()); else continue; L.splice(i, 1); hit = true; break; } } if (same(r[0], r[r.length - 1]) && ring(r)) out.push(r); } return out; }

// ---------- shapes on shapes, in metres ----------
const inside = (R, x, y) => { let c = false; for (const p of R) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const areaOf = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); }, boxOf = R => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of R) for (const q of p) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return b; };
// shapes filed by square, to be asked which of them share ground with an outline, and how much of it: points of the outline, some two hundred evenly over it, and those in each shape
const CELL = 60;
function file(shapes) { const grid = new Map(); shapes.forEach((s, k) => { const b = s.box = boxOf(s.R); for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++) for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++) { const g = i + ',' + j; let l = grid.get(g); if (!l) grid.set(g, l = []); l.push(k); } }); return { shapes, grid }; }
function points(p) { const b = boxOf([p]), out = []; for (let st = Math.max(0.3, Math.sqrt(areaOf(p) / 200)); ; st /= 2) { out.length = 0; for (let x = b[0] + st / 2; x < b[2]; x += st) for (let y = b[1] + st / 2; y < b[3]; y += st) if (inside([p], x, y)) out.push([x, y]); if (out.length >= 40 || st < 0.05) return out; } }
function shares(F, P) { const n = new Map(); for (const [x, y] of P) for (const k of F.grid.get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL)) || []) { const s = F.shapes[k], b = s.box; if (x > b[0] && x < b[2] && y > b[1] && y < b[3] && inside(s.R, x, y)) n.set(k, (n.get(k) || 0) + 1); } return [...n].map(([k, c]) => [c / P.length, F.shapes[k]]).sort((u, v) => v[0] - u[0]); }

// ---------- the outlines, and what the map already knows of each (the repository's own files) ----------
function city() {
  const w = { location: { search: '' } }, c = vm.createContext({ window: w, location: w.location }); for (const f of ['buildings.js', 'era.js', 'scan.js', 'close.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js/map3d', f), 'utf8'), c, { filename: f });
  const M = w.M3D, a = M.buildingData.areas.find(q => q.name === 'sf-core'), er = M.eraData.areas.find(q => q.name === a.name).data, sc = M.scanData.areas.find(q => q.name === a.name), s = Buffer.from(a.data, 'base64'), B = []; let i = 0, px = 0, py = 0;
  const uv = () => { let v = 0, m = 1, b; do { b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
  while (i < s.length) { const k = B.length, h = uv(); uv(); uv(); const n = uv(), p = [[px += sv(), py += sv()]]; for (let q = 1, x = px, y = py; q < n; q++) p.push([x += sv(), y += sv()]);   // (metres from the area's origin)
    B.push({ p, h: Math.max(h, (A64.indexOf(sc.heights[k * 2]) * 64 + A64.indexOf(sc.heights[k * 2 + 1])) / 10 || 0), use: A64.indexOf(er[k * 2]) & 7 }); }
  if (B.length !== a.count) throw new Error('the outlines were not read'); const kx = 111320 * Math.cos(a.origin[1] * Math.PI / 180);
  return { B, area: a, close: M.close, WALLS: M.close.WALLS, at: r => r.map(q => [(q[0] - a.origin[0]) * kx, (q[1] - a.origin[1]) * 111320]) };
}

// ---------- the join: what each source has of an outline: { key, roll, permit, year, added, umb, soft, faced, mat, colour } ----------
function facts(raw, C) {
  const most = o => Object.keys(o).reduce((m, k) => m == null || o[k] > o[m] ? k : m, null), tally = (m, k, v, n) => { let o = m.get(k); if (!o) m.set(k, o = {}); o[v] = (o[v] || 0) + n; };
  const base = new Map(), lots = new Map(); for (const x of read(raw, 'parcels')) { const k = str(x.blklot); if (!k) continue; base.set(k, str(x.mapblklot) || k); const R = ringsOf(x.shape).map(C.at); if (R.length) lots.set(k, { k, R }); }
  const L = file([...lots.values()]), roll = new Map(), year = new Map(), kinds = new Map(), added = new Map(), umb = new Set(), soft = new Set(), lot = x => base.get(str(x.block) + str(x.lot));
  const CLASS = { D: 'wood', WOO: 'wood', C: 'brick', B: 'concrete', REI: 'concrete', A: 'steel', S: 'light', STE: 'light' };
  for (const x of read(raw, 'roll')) { const k = base.get(str(x.parcel_number)); if (!k) continue; const c = str(x.construction_type), t = has(CLASS, c) ? CLASS[c] : '', y = int(x.year_property_built); if (t) tally(roll, k, t, 1); if (y > 1849 && y < 2027) tally(year, k, y, 1); }
  for (const x of read(raw, 'kinds')) { const k = lot(x), t = str(x.existing_construction_type); if (k && /^[1-5]$/.test(t)) tally(kinds, k, t, int(x.n)); }
  for (const x of read(raw, 'added')) { const k = lot(x), t = str(x.proposed_construction_type), d = str(x.done); if (k && /^[1-5]$/.test(t) && (!added.has(k) || d + t > added.get(k).join(''))) added.set(k, [d, t]); }
  for (const x of read(raw, 'umb')) { const k = lot(x), d = str(x.description).toLowerCase(); if (k && /\bumb\b|unreinforced (masonry|brick)/.test(d) && !/(not|non)[ -]*(a |an )?umb|foundation|chimney|remove .{0,20}umb|former/.test(d)) umb.add(k); }
  for (const x of read(raw, 'soft')) { const k = base.get(str(x.parcel_number)); if (k) soft.add(k); }
  const T = file(read(raw, 'tall').map(x => ({ R: ringsOf(x.polygon).map(C.at), faced: str(x.facade_material) })).filter(s => s.R.length)), seen = new Set(), S = [];
  for (const e of read(raw, 'osm')) { const t = e.tags; if (!t || typeof t !== 'object' || !('building' in t || 'building:part' in t) || seen.has(e.type + e.id)) continue; seen.add(e.type + e.id); for (const r of outer(e)) { const R = [C.at(r)], a = areaOf(R[0]); if (a > 1) S.push({ R, a, mat: str(t['building:material']), face: str(t['building:facade:material']), colour: str(t['building:colour']) }); } }
  const O = file(S), sum = (ks, m) => ks.reduce((o, k) => { const q = m.get(k); for (const v in q) o[v] = (o[v] || 0) + q[v]; return o; }, {});
  return C.B.map((b, i) => { const P = points(b.p), on = shares(L, P), ks = (on.some(q => q[0] > 0.3) ? on.filter(q => q[0] > 0.3) : on.filter(q => q[0] > 0.12)).map(q => q[1].k), three = ks.slice(0, 3), a = areaOf(b.p), n = three.map(k => added.get(k)).filter(Boolean).sort((u, v) => u.join('') < v.join('') ? 1 : -1)[0];
    const near = shares(O, P).filter(q => q[0] > 0.5).map(([s, o]) => [s * a / (o.a + a - s * a), o]).sort((u, v) => v[0] - u[0]).map(q => q[1]), tag = k => (near.find(o => o[k]) || {})[k] || '', tall = shares(T, P).find(q => q[0] > 0.5);
    return { key: ks[0] || String(i), roll: most(sum(three, roll)), permit: most(sum(three, kinds)), year: +most(sum(three, year)) || 0, added: n || null, umb: three.some(k => umb.has(k)), soft: three.some(k => soft.has(k)), faced: tall ? tall[1].faced : '', mat: tag('face') || tag('mat'), colour: tag('colour') }; });
}

// ---------- the rules: from what is known of a building to its wall: [kind, how sure (HOW)], or null ----------
const hash = s => { let h = 2166136261; for (const c of Buffer.from(s)) h = Math.imul(h ^ c, 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2654435761) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };   // (a parcel's own number, 0 to 1)
const NAMED = { white: '#ffffff', black: '#000000', grey: '#808080', gray: '#808080', orange: '#ffa500', yellow: '#ffff00', red: '#ff0000', blue: '#0000ff', aqua: '#00ffff', salmon: '#fa8072' };
const rgb = c => { c = c.split(';')[0].trim().toLowerCase(); c = has(NAMED, c) ? NAMED[c] : c; return /^#[0-9a-f]{6}$/.test(c) ? [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)) : null; }, brick = q => q < 0.58 ? RED : BUFF;
// (glass whose colour is not told: dark before the year dark, 2000 where a record says glass, as the glass fronts of those years mostly are)
function glass(f, q, dark = 2000) { const c = rgb(f.colour); if (c && Math.max(...c) - Math.min(...c) > 12 && c[0] < 200) return c[0] >= c[2] || c[0] + c[1] + c[2] < 240 ? DARK : c[1] > c[2] ? GREEN : BLUE; return f.year && f.year < dark ? DARK : q < 0.55 ? BLUE : q < 0.8 ? GREEN : DARK; }
// a facing in words, to a kind (0: none of these)
function word(t, f, q) { t = t.toLowerCase().replace('garnite', 'granite').trim(); const first = t.split(/[,;]| and | over | with /)[0]; if (/light gauge/.test(t)) return 0; if (/granite/.test(t) && /^(granite|precast|light|ceramic)/.test(first) || /terra|stone|marble|granite|ceramic/.test(first)) return STONE;
  return /glass|glazed/.test(first) ? glass(f, q) : /alumin/.test(first) || first === 'metal' ? PANEL : /concrete|gfrc/.test(first) ? CONC : /brick/.test(first) ? brick(q) : /^(stucco|plaster|wood)$/.test(first) ? STUCCO : 0; }
// the frame, of the roll's class and the permits' type (3, 4: walls of brick or block; 5: wood; 1, 2: fire-resisting)
function frame(f, h) { let r = f.roll, p = f.permit; if (f.umb && h < 45) return 'umb'; if (f.soft && h < 25 && (!r || r === 'wood') && (!p || p === '5')) return 'soft'; if (h > 24) { if (r === 'wood') r = null; if (p === '5') p = null; }
  if (r === 'brick' || (p === '3' || p === '4') && (!r || r === 'wood')) return 'brick'; if (r === 'wood' || !r && p === '5') return 'wood'; return r || (p === '1' ? 'fire' : p === '2' ? 'noncomb' : null); }
function rule(f, b, told = TOLD) {
  const q = hash(f.key), h = b.h, use = b.use; let y = f.year, old = y > 1849 && y < 1936, s; if (has(told, f.key)) return [told[f.key], 1];
  if (f.faced && h > 30 && (s = word(f.faced, f, q))) return [s === CONC && old ? STONE : s, 1];
  if (f.mat && !/^(steel|metal)$/.test(f.mat) && (s = word(f.mat, f, q)) && !(s === CONC && old)) return [s, 1];
  let a = frame(f, h); if (!a) return null; if (a === 'umb') return [brick(q), 2]; if (a === 'soft') return [STUCCO, 2];
  if (f.added && !f.roll && f.added[0].slice(0, 4) >= '2000' && (!y || y >= 1998)) { a = [, 'fire', 'noncomb', 'brick', 'brick', 'wood'][f.added[1]]; y = y || int(f.added[0].slice(0, 4)); old = false; }   // (new since the roll: what it was built as)
  const plain = () => glass(f, (q * 7.7) % 1, 1985) === DARK ? DARK : PANEL;   // (no record says glass: never the bright blue or green for it)
  if (a === 'wood') return !y || y < 2000 || h < 11 ? [STUCCO, 3] : [q < 0.7 ? PANEL : STUCCO, 4];
  if (a === 'brick') return !y || y < 1918 ? [f.permit !== '5' ? brick(q) : STUCCO, 4] : y < 1936 ? [use === 5 ? LOFT : STUCCO, 4] : y < 2000 ? (use === 3 || use === 4 ? [STUCCO, 4] : [CONC, 3]) : [h >= 11 ? PANEL : CONC, 4];
  if (a === 'light') return [!y || y < 1985 ? CONC : PANEL, 4];
  if (old || !y && h < 45) return a === 'concrete' ? [use === 5 ? LOFT : use !== 1 || h < 20 ? STUCCO : STONE, 4] : use === 3 || use === 4 || use === 0 || h < 16 ? [y >= 1918 ? STUCCO : brick(q), 4] : [use === 5 ? LOFT : STONE, 4];   // (a frame of before 1936: its facing is not told)
  if (!y) return null; if (y < 2000) return a === 'concrete' || h < 30 ? [CONC, a === 'concrete' ? 3 : 4] : [q < 0.75 ? CONC : plain(), 4];
  return [h >= 30 && q < 0.75 ? plain() : h >= 11 ? PANEL : CONC, 4];
}
// the paint of WALLS nearest a colour OpenStreetMap has: its place in the kind's list, where it is near at all
const paint = (f, t, WALLS) => { const c = t && t[0] <= WALLS.length && rgb(f.colour); if (!c) return -1; const d = WALLS[t[0] - 1].map(w => Math.hypot(...rgb(w).map((v, k) => v - c[k]))), m = Math.min(...d); return m < 110 ? d.indexOf(m) : -1; };

// ---------- the street wall: which jogs of an outline are squared up and which of its sides are carried out to the building beside it (js/map3d/close.js, the street wall: jog, shaped; told by shut) ----------
// The outlines as js/map3d/real.js has them, with its own files run here: { L: the core's, in their order, C: js/map3d/close.js, CELL: the squares they are looked up by, K: a metre in the map's units }
const FILES = ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/close.js', 'js/map3d/paint.js', 'js/map3d/buildings.js', 'js/map3d/era.js', 'js/map3d/roof.js', 'js/map3d/scan.js', 'js/map3d/heroes.js', 'js/map3d/real.js'];
function stood() {
  const w = { M3D: { hx: () => 1.25 } }, c = vm.createContext({ window: w, location: { search: '' }, performance, URLSearchParams, atob, console }); let grid, K; for (const f of FILES) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f }); if (f === 'js/map3d/paint.js') w.M3D.paint.live = true; if (f === 'js/map3d/close.js') w.M3D.close.tidy = (g, cell, k) => { grid = g; K = k; }; }
  w.M3D.real.make(w.M3D.buildingData, { look: 'a', inTop: () => 0, inTopOf: () => true, nearTop: () => true, clear: () => true, by: () => 0, hAt: () => 0 }); const L = new Set(); for (const l of grid.values()) for (const b of l) if (b.town) L.add(b);
  return { L: [...L].sort((a, b) => a.li - b.li), C: w.M3D.close, K };
}
// The outlines the map leaves out because a road, a ramp or the water runs where they stand (js/map3d/real.js settle, undrawn), read off the page on 2026-12-28 (--check), by their place in a list of `of`: no wall is closed up to one of these, as nothing is seen there. (One that a landmark's model stands in for is not among them: the model is there.)
// For a list of another length they are not used, and the tool says so (make): read them off again then
const UNDRAWN = { of: 10522, li: [246, 852, 904, 991, 998, 1359, 1840, 1970, 2033, 2084, 2160, 2166, 2167, 2168, 2597, 2604, 2605, 2606, 2607, 2608, 2609, 2610, 2611, 2612, 2624, 2675, 2684, 2701, 2796, 3243, 3351, 3756, 5255, 5525, 5700, 5701, 6453, 6643, 6644, 6689, 6723, 6899, 6903, 6966, 7018, 7091, 7139, 7148, 7150, 7151, 7152, 7153, 7176, 7179, 7181, 7200, 8586, 8598, 8599, 8606, 8608, 8610, 8629, 8632, 8634, 8636, 8637, 8669, 8675, 8694, 8697, 8699, 8709, 8712, 8714, 8730, 8735, 8740, 8741, 8742, 8743, 8745, 9738, 9740, 9752, 9757, 9761, 9764, 9778, 9794, 9856, 9857, 9858, 9859, 9860, 9862, 9863, 9864, 9891, 9892, 9931, 10069, 10083, 10123, 10124, 10188, 10199, 10200, 10209, 10434, 10435, 10495] };
// how much ground two outlines share (exact: cut into strips at every corner and crossing of the two)
function shared(P, Q) {
  const zs = [], n = P.length, m = Q.length; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, c0 = Infinity, c1 = -Infinity, d0 = Infinity, d1 = -Infinity; for (let i = 0; i < n; i += 2) { a0 = Math.min(a0, P[i + 1]); a1 = Math.max(a1, P[i + 1]); c0 = Math.min(c0, P[i]); c1 = Math.max(c1, P[i]); } for (let i = 0; i < m; i += 2) { b0 = Math.min(b0, Q[i + 1]); b1 = Math.max(b1, Q[i + 1]); d0 = Math.min(d0, Q[i]); d1 = Math.max(d1, Q[i]); }
  const lo = Math.max(a0, b0), hi = Math.min(a1, b1); if (!(hi > lo) || c0 >= d1 || d0 >= c1) return 0; for (const R of [P, Q]) for (let i = 1; i < R.length; i += 2) if (R[i] > lo && R[i] < hi) zs.push(R[i]); zs.push(lo, hi);
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) for (let k = 0, l = m - 2; k < m; l = k, k += 2) { const ux = P[i] - P[j], uz = P[i + 1] - P[j + 1], vx = Q[k] - Q[l], vz = Q[k + 1] - Q[l + 1], D = ux * vz - uz * vx; if (Math.abs(D) < 1e-14) continue; const t = ((Q[l] - P[j]) * vz - (Q[l + 1] - P[j + 1]) * vx) / D, s = ((Q[l] - P[j]) * uz - (Q[l + 1] - P[j + 1]) * ux) / D; if (t > 0 && t < 1 && s > 0 && s < 1) { const z = P[j + 1] + uz * t; if (z > lo && z < hi) zs.push(z); } }
  const cut = (R, z) => { const o = []; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) if ((R[i + 1] > z) !== (R[j + 1] > z)) o.push(R[j] + (R[i] - R[j]) * (z - R[j + 1]) / (R[i + 1] - R[j + 1])); return o.sort((a, b) => a - b); };
  zs.sort((a, b) => a - b); let sum = 0; for (let i = 0; i + 1 < zs.length; i++) { const h = zs[i + 1] - zs[i]; if (h < 1e-9) continue; const z = zs[i] + h / 2, A = cut(P, z), B = cut(Q, z); for (let a = 0; a + 1 < A.length; a += 2) for (let b = 0; b + 1 < B.length; b += 2) sum += Math.max(0, Math.min(A[a + 1], B[b + 1]) - Math.max(A[a], B[b])) * h; } return sum;
}
const crossed = P => { for (let n = P.length, i = 0, j = n - 2; i < n; j = i, i += 2) for (let k = 0, l = n - 2; k < i; l = k, k += 2) { if (k === j || l === i) continue; const X = (a, b, c) => (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]); if (X(j, i, k) * X(j, i, l) < 0 && X(l, k, i) * X(l, k, j) < 0) return true; } return false; };   // (does an outline cross itself)
// how far, at most, any point of one outline's edge is from the other's, both ways, and how far the second reaches out of the first (points every metre)
function apart(P, Q, C, K) { let m = 0, out = 0; for (const [a, b] of [[P, Q], [Q, P]]) for (let n = a.length, i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = a[i] - a[j], dz = a[i + 1] - a[j + 1], s = Math.ceil(Math.hypot(dx, dz) / K) || 1; for (let k = 0; k < s; k++) { const x = a[j] + dx * k / s, z = a[j + 1] + dz * k / s, d = C.reach(b, x, z)[0]; m = Math.max(m, d); if (a === Q && C.deep(P, x, z) < 0) out = Math.max(out, d); } } return [m, out]; }
// the jogs of an outline that go: one at a time, each only where what is left is still within JOG metres of the outline as it was, nowhere outside it, and has most of its ground
function jogs(P, C, K) { const o = []; for (let Q = P, hit = true; hit;) { hit = false; for (let k = 0; k * 2 < Q.length && !hit; k++) { const R = C.jog(Q, k, C.JOG * K); if (!R || crossed(R) || !(C.area(R) > C.area(P) * 0.85)) continue; const [m, out] = apart(P, R, C, K); if (m > C.JOG * K || out > 0.02 * K) continue; o.push(k); Q = R; hit = true; } } return o; }
function streetWall(S = stood()) {
  const { L, C, K } = S, G = C.GAP * K, CELL = 0.5, shaped = (P, t) => C.shaped(P, t, K);
  const own = b => b.hero == null && !b.deck && !(b.base > 0) && !(b.real && b.real.w) && b.n <= 60 && b.h > 2.5, T = new Map(), at = new Map(), was = new Map(), box = P => { const r = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 2) { r[0] = Math.min(r[0], P[i]); r[1] = Math.min(r[1], P[i + 1]); r[2] = Math.max(r[2], P[i]); r[3] = Math.max(r[3], P[i + 1]); } return r; };
  const off = new Set(L.length === UNDRAWN.of ? UNDRAWN.li : []), all = L.filter(b => !b.gone && !b.left && !off.has(b.li)), grid = new Map(), big = 2 * G; for (const b of all) { const P = Array.from(b.p.subarray(0, b.n * 2)); was.set(b, P); at.set(b, P); T.set(b, { jogs: [], sides: [] }); for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) { const g = i + ',' + j; let l = grid.get(g); if (!l) grid.set(g, l = []); l.push(b); } }
  for (const b of all) if (own(b) && b.n > 5) { const t = T.get(b); t.jogs = jogs(was.get(b), C, K); if (t.jogs.length) at.set(b, shaped(was.get(b), t)); }
  for (const b of all.filter(own).sort((u, v) => v.area - u.area || u.li - v.li)) {   // (the largest first, each going by where the others stand by then)
    const P = at.get(b), n = P.length / 2, near = new Set(); for (let i = Math.floor((b.x0 - big) / CELL); i <= Math.floor((b.x1 + big) / CELL); i++) for (let j = Math.floor((b.z0 - big) / CELL); j <= Math.floor((b.z1 + big) / CELL); j++) for (const c of grid.get(i + ',' + j) || []) if (c !== b && c.x0 < b.x1 + big && c.x1 > b.x0 - big && c.z0 < b.z1 + big && c.z1 > b.z0 - big) near.add(c);
    // what may stand in the way: every neighbour at the heights of this one; to: whether a side of it is one to go up to: on the ground, as tall as a building, and not the building this one stands in (a tower in its podium)
    const N = [...near].filter(c => !(c.base >= b.h)).map(c => { let k = 0; for (let i = 0; i < n; i++) if (C.deep(at.get(c), P[i * 2], P[i * 2 + 1]) >= 0) k++; return { c, Q: at.get(c), b: box(at.get(c)), to: !(c.base > 0) && c.h > 2.5 && k * 2 < n }; }), sides = []; if (!N.length) continue;
    for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = P[k * 2], az = P[k * 2 + 1], dx = P[c * 2] - ax, dz = P[c * 2 + 1] - az, l = Math.hypot(dx, dz); if (!(l > 2 * K)) continue; const nx = dz / l, nz = -dx / l, by = N.filter(q => q.b[0] < Math.max(ax, ax + dx) + G && q.b[2] > Math.min(ax, ax + dx) - G && q.b[1] < Math.max(az, az + dz) + G && q.b[3] > Math.min(az, az + dz) - G); if (!by.length) continue;
      // the way out from a point of it to the first side of a neighbour; Infinity where that is none to go up to: one that does not look back at this side
      const hit = t => { const x = ax + dx * t, z = az + dz * t; let d = Infinity, ok = false; for (const { Q, to } of by) for (let m = Q.length, i = 0, j = m - 2; i < m; j = i, i += 2) { const ex = Q[i] - Q[j], ez = Q[i + 1] - Q[j + 1], D = nx * ez - nz * ex; if (Math.abs(D) < 1e-9) continue; const px = Q[j] - x, pz = Q[j + 1] - z, h = (px * ez - pz * ex) / D, s = (px * nz - pz * nx) / D; if (s < 0 || s > 1 || !(h > -0.3 * K && h < d)) continue; d = h; ok = to && (nx * ez - nz * ex) / Math.hypot(ex, ez) < -0.7; } return [d, ok]; };
      const H = [0.08, 0.3, 0.5, 0.7, 0.92].map(t => [t, ...hit(t)]), good = H.filter(h => h[2] && h[1] <= G).map(h => Math.max(0, h[1])); if (good.length < 3) continue;
      // no further than any neighbour at the five points or at a corner of one between them, nor than the nearest where an end has none before it: [t, most] each. Of all the lines under those, the one that takes in most ground
      const lim = H.filter(h => h[1] <= G).map(h => [h[0], Math.max(0, h[1])]); lim.push([0, H[0][2] ? Math.max(...good) : Math.min(...good)], [1, H[4][2] ? Math.max(...good) : Math.min(...good)]); for (const { Q } of by) for (let i = 0; i < Q.length; i += 2) { const px = Q[i] - ax, pz = Q[i + 1] - az, t = (px * dx + pz * dz) / l / l, h = px * nx + pz * nz; if (t > 0 && t < 1 && h > -0.3 * K && h < G) lim.push([t, Math.max(0, h)]); }
      let best = null; const cap = t => Math.min(...lim.filter(q => q[0] === t).map(q => q[1])), tell = (a, b) => { a = Math.min(a, cap(0)); b = Math.min(b, cap(1)); if (a < 0 || b < 0 || lim.some(([t, h]) => a + (b - a) * t > h + 1e-9)) return; if (!best || a + b > best[0] + best[1]) best = [a, b]; };
      for (const [t, h] of lim) { tell(h, h); if (t < 1) tell(cap(0), (h - cap(0) * (1 - t)) / t || 0); if (t > 0 && t < 1) tell((h - cap(1) * t) / (1 - t), cap(1)); for (const [s, g] of lim) if (s > t + 1e-6) { const m = (g - h) / (s - t); tell(h - m * t, h + m * (1 - t)); } }
      if (!best) continue; const [u, v] = best.map(d => Math.min(C.STEP, Math.floor(d / G * C.STEP + 1e-6))); if (Math.max(u, v) * C.GAP / C.STEP > 0.05) sides.push([k, u, v]); }
    if (!sides.length) continue; if (n > 63) throw new Error('an outline of too many sides'); sides.length = Math.min(sides.length, 31);
    // is the outline with these sides carried out one that can stand: about as large, no side turned round, not crossing itself, and with no neighbour further into it than the two outlines of the records were
    const A = C.area(P), fine = l => { const R = shaped(P, { jogs: [], sides: l }), B = C.area(R); if (!(B > A * 0.98 && B < A * 1.5) || crossed(R)) return false; for (let k = 0; k < n; k++) { const c = (k + 1) % n; if ((R[c * 2] - R[k * 2]) * (P[c * 2] - P[k * 2]) + (R[c * 2 + 1] - R[k * 2 + 1]) * (P[c * 2 + 1] - P[k * 2 + 1]) <= 0) return false; }
      return N.every(({ c, Q }) => { const s = shared(R, Q); return s < 0.03 * K * K || s < shared(was.get(b), was.get(c)) + 0.03 * K * K; }); };
    let l = sides; if (!fine(l)) { l = []; for (const [k, u, v] of sides.slice().sort((p, q) => q[1] + q[2] - p[1] - p[2] || p[0] - q[0])) for (const m of [1, 0.75, 0.5, 0.25]) { const s = [k, Math.floor(u * m), Math.floor(v * m)]; if (Math.max(s[1], s[2]) > 1 && fine(l.concat([s]))) { l.push(s); break; } } l.sort((p, q) => p[0] - q[0]); }   // (else as many of them as can, the furthest first, each as far as it can go)
    if (l.length) { T.get(b).sides = l; at.set(b, shaped(P, { jogs: [], sides: l })); } }
  let s = '', last = -1; const ch = v => { if (!(v >= 0 && v < 64)) throw new Error('a number that does not fit'); return A64[v]; };
  for (const b of all) { const { jogs, sides } = T.get(b); if (!jogs.length && !sides.length) continue; let g = b.li - last - 1; last = b.li; for (; g >= 63; g -= 63) s += ch(63); s += ch(g) + ch(sides.length + (jogs.length ? 32 : 0)); if (jogs.length) s += ch(jogs.length) + jogs.map(ch).join(''); s += sides.map(q => q.map(ch).join('')).join(''); }
  return s;
}

function text(area, T, P, shut, C) {
  const p = {}; P.forEach((v, i) => { if (v >= 0) p[i] = v; });
  return '// Generated by tools/walls3d.js; do not edit by hand. What the outer walls of San Francisco\'s real buildings are made of, for js/map3d/close.js, from the City and County of San Francisco\'s open data (DataSF, public domain, PDDL), three of its landmark reports,\n'
    + '// and the building tags of OpenStreetMap ((c) OpenStreetMap contributors, ODbL). No address, name or value is kept. One character an outline of js/map3d/buildings.js, in its order, a number by its place in A-Z a-z 0-9 - _ : 0 no record, 1 red brick, 2 brown and buff brick,\n'
    + '// 3 terracotta and stone, 4 concrete, 5 painted stucco or wood, 6 loft, 7 modern panels, 8 dark, 9 green, 10 blue glass. paint: the outlines whose colour OpenStreetMap has, and which of close.js\'s WALLS is nearest it; every other colour is close.js\'s choice. len: the length of the\n'
    + '// outlines\' own data, and sum: its checksum, as in js/map3d/scan.js, so a list made for other outlines is left unused. shut: the street wall, which sides of which outline are carried out to the building beside it and which jogs go: js/map3d/close.js told; shuts: of how many outlines;\n'
    + '// gap, jog, step: close.js\'s GAP, JOG and STEP as they were for it\n'
    + 'window.M3D = window.M3D || {}; window.M3D.wallData = ' + JSON.stringify({ areas: [{ name: area.name, count: T.length, len: area.data.length, sum: C.sum(area.data), data: T.map(t => A64[t ? t[0] : 0]).join(''), paint: p, gap: C.GAP, jog: C.JOG, step: C.STEP, shuts: C.told(shut).size, shut }] }) + ';\n';
}
function make(raw) { const C = city(), F = facts(raw, C), T = F.map((f, i) => rule(f, C.B[i])), S = stood(); if (S.L.length !== UNDRAWN.of) console.warn(`walls3d: WARNING: UNDRAWN, the outlines the map does not draw, is of a list of ${UNDRAWN.of} outlines and there are ${S.L.length} now. It is left unused, so walls may be closed up to buildings that are not there: run node tools/walls3d.js --check, put the list it prints in this file, and run this again`);
  return { C, F, T, text: text(C.area, T, F.map((f, i) => paint(f, T[i], C.WALLS)), streetWall(S), C.close) }; }
// the outlines the page itself leaves out, once its roads, its coast and its buildings are there: [their places in the list, how many there are]
function undrawn() {
  const os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'walls3d-')); try {
    const setup = `const t0 = performance.now(); let last = ''; for (;;) { await new Promise(r => setTimeout(r, 1500)); const M = window.__sbs && __sbs.map, C = window.M3D && M3D.close, s = M && M.is3d && M.stats(true);
      if (s && s.ready && s.real.on && !s.real.queue && M.roads && !M.roads.busy && M.coast && M.coast.ready && C && C.undrawn) { const l = C.undrawn(), k = l.join(); if (k === last) return [l, M3D.buildingData.areas.find(q => q.name === 'sf-core').count]; last = k; } if (performance.now() - t0 > 60000) return null; }`;
    fs.writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify({ scenes: [{ name: 'undrawn', url: '/?map=3d', device: 'phone', themes: ['light'], setup }] }));
    const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'shot.js'), '--scenes', path.join(dir, 'scenes.json'), '--out', dir, '--root', root], { encoding: 'utf8', maxBuffer: 1 << 26 }), line = (r.stdout || '').split('\n').find(l => l.startsWith('  setup → ')), v = line && JSON.parse(line.slice(10));
    if (!Array.isArray(v) || !Array.isArray(v[0])) throw new Error('the map did not answer: ' + (r.stderr || r.stdout || '').slice(-600)); return v; } finally { fs.rmSync(dir, { recursive: true, force: true }); } }
function check() { const [li, of] = undrawn(), was = new Set(UNDRAWN.li), is = new Set(li), more = li.filter(i => !was.has(i)), less = UNDRAWN.li.filter(i => !is.has(i)); if (of === UNDRAWN.of && !more.length && !less.length) { console.log(`UNDRAWN holds: ${li.length} of ${of} outlines are not drawn`); return true; }
  console.log(`UNDRAWN in tools/walls3d.js does not hold. Not drawn now and not in it: ${more.join(', ') || 'none'}. In it and drawn now: ${less.join(', ') || 'none'}. Put this there and run the tool again with --raw:\nconst UNDRAWN = { of: ${of}, li: [${li.join(', ')}] };`); return false; }


module.exports = { rule, frame, word, paint, hash, outer, ringsOf, shares, file, points, text, make, city, stood, shared, apart, jogs, streetWall, UNDRAWN, TOLD, SOURCES, HOW };
if (require.main !== module) return;
if (process.argv.includes('--check')) { try { process.exit(check() ? 0 : 1); } catch (e) { console.error('walls3d: ' + (e && e.message || e)); process.exit(1); } }
const k = process.argv.indexOf('--raw'), raw = k > 0 && process.argv[k + 1]; if (!raw) { console.error('usage: node tools/walls3d.js --check, or --raw <dir> (<dir>/<source>/*.json; sources: ' + Object.keys(SOURCES).join(', ') + ')'); process.exit(2); }
try { const m = make(raw), n = {}, w = {}; m.T.forEach(t => { const h = HOW[t ? t[1] : 0]; n[h] = (n[h] || 0) + 1; w[t ? t[0] : 0] = (w[t ? t[0] : 0] || 0) + 1; }); fs.writeFileSync(path.join(root, 'js/map3d/walldata.js'), m.text); console.log(`${m.T.length} outlines, ${m.text.length} bytes\n  how sure: ${JSON.stringify(n)}\n  walls: ${JSON.stringify(w)}`); }
catch (e) { console.error('walls3d: ' + (e && e.message || e)); process.exit(1); }
