#!/usr/bin/env node
// Makes js/map3d/walldata.js: what the outer walls of each real building in the core of San Francisco are made of (brick, stone, concrete, stucco, ...), as far as public records tell, for js/map3d/close.js.
//
//   node tools/walls3d.js --raw <dir>
//
// --raw: where the records are: <dir>/<source>/*.json, each file the answer as it came. No network here: SOURCES below says what to ask for. The answers are treated as untrusted data: size limit, JSON only, type checks on every field used,
// nothing in them is ever run. Keep the folder outside the repository (the pages hold addresses): only the letters below go in, one an outline.
// Run it by hand after js/map3d/buildings.js, era.js or scan.js changes (close.js leaves a list made for other outlines unused). No packages.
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
const MAX = 120 << 20, str = v => typeof v === 'string' ? v.slice(0, 2000) : typeof v === 'number' ? String(v) : '', int = v => /^\d{1,7}$/.test(str(v)) ? +v : 0, isNum = v => typeof v === 'number' && Number.isFinite(v);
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
  return { B, area: a, WALLS: M.close.WALLS, at: r => r.map(q => [(q[0] - a.origin[0]) * kx, (q[1] - a.origin[1]) * 111320]) };
}

// ---------- the join: what each source has of an outline: { key, roll, permit, year, added, umb, soft, faced, mat, colour } ----------
function facts(raw, C) {
  const most = o => Object.keys(o).reduce((m, k) => m == null || o[k] > o[m] ? k : m, null), tally = (m, k, v, n) => { let o = m.get(k); if (!o) m.set(k, o = {}); o[v] = (o[v] || 0) + n; };
  const base = new Map(), lots = new Map(); for (const x of read(raw, 'parcels')) { const k = str(x.blklot); if (!k) continue; base.set(k, str(x.mapblklot) || k); const R = ringsOf(x.shape).map(C.at); if (R.length) lots.set(k, { k, R }); }
  const L = file([...lots.values()]), roll = new Map(), year = new Map(), kinds = new Map(), added = new Map(), umb = new Set(), soft = new Set(), lot = x => base.get(str(x.block) + str(x.lot));
  const CLASS = { D: 'wood', WOO: 'wood', C: 'brick', B: 'concrete', REI: 'concrete', A: 'steel', S: 'light', STE: 'light' };
  for (const x of read(raw, 'roll')) { const k = base.get(str(x.parcel_number)); if (!k) continue; const t = CLASS[str(x.construction_type)], y = int(x.year_property_built); if (t) tally(roll, k, t, 1); if (y > 1849 && y < 2027) tally(year, k, y, 1); }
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
const rgb = c => { c = c.split(';')[0].trim().toLowerCase(); c = NAMED[c] || c; return /^#[0-9a-f]{6}$/.test(c) ? [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)) : null; }, brick = q => q < 0.58 ? RED : BUFF;
function glass(f, q) { const c = rgb(f.colour); if (c && Math.max(...c) - Math.min(...c) > 12 && c[0] < 200) return c[0] >= c[2] || c[0] + c[1] + c[2] < 240 ? DARK : c[1] > c[2] ? GREEN : BLUE; return f.year && f.year < 1985 ? DARK : q < 0.55 ? BLUE : q < 0.8 ? GREEN : DARK; }
// a facing in words, to a kind (0: none of these)
function word(t, f, q) { t = t.toLowerCase().replace('garnite', 'granite').trim(); const first = t.split(/[,;]| and | over | with /)[0]; if (/light gauge/.test(t)) return 0; if (/granite/.test(t) && /^(granite|precast|light|ceramic)/.test(first) || /terra|stone|marble|granite|ceramic/.test(first)) return STONE;
  return /glass|glazed/.test(first) ? glass(f, q) : /alumin/.test(first) || first === 'metal' ? PANEL : /concrete|gfrc/.test(first) ? CONC : /brick/.test(first) ? brick(q) : /^(stucco|plaster|wood)$/.test(first) ? STUCCO : 0; }
// the frame, of the roll's class and the permits' type (3, 4: walls of brick or block; 5: wood; 1, 2: fire-resisting)
function frame(f, h) { let r = f.roll, p = f.permit; if (f.umb && h < 45) return 'umb'; if (f.soft && h < 25 && (!r || r === 'wood') && (!p || p === '5')) return 'soft'; if (h > 24) { if (r === 'wood') r = null; if (p === '5') p = null; }
  if (r === 'brick' || (p === '3' || p === '4') && (!r || r === 'wood')) return 'brick'; if (r === 'wood' || !r && p === '5') return 'wood'; return r || (p === '1' ? 'fire' : p === '2' ? 'noncomb' : null); }
function rule(f, b, told = TOLD) {
  const q = hash(f.key), h = b.h, use = b.use; let y = f.year, old = y > 1849 && y < 1936, s; if (told[f.key]) return [told[f.key], 1];
  if (f.faced && h > 30 && (s = word(f.faced, f, q))) return [s === CONC && old ? STONE : s, 1];
  if (f.mat && !/^(steel|metal)$/.test(f.mat) && (s = word(f.mat, f, q)) && !(s === CONC && old)) return [s, 1];
  let a = frame(f, h); if (!a) return null; if (a === 'umb') return [brick(q), 2]; if (a === 'soft') return [STUCCO, 2];
  if (f.added && !f.roll && f.added[0].slice(0, 4) >= '2000' && (!y || y >= 1998)) { a = [, 'fire', 'noncomb', 'brick', 'brick', 'wood'][f.added[1]]; y = y || int(f.added[0].slice(0, 4)); old = false; }   // (new since the roll: what it was built as)
  const plain = () => glass(f, (q * 7.7) % 1) === DARK ? DARK : PANEL;   // (no record says glass: never the bright blue or green for it)
  if (a === 'wood') return !y || y < 2000 || h < 11 ? [STUCCO, 3] : [q < 0.7 ? PANEL : STUCCO, 4];
  if (a === 'brick') return !y || y < 1918 ? [f.permit !== '5' ? brick(q) : STUCCO, 4] : y < 1936 ? [use === 5 ? LOFT : STUCCO, 4] : y < 2000 ? (use === 3 || use === 4 ? [STUCCO, 4] : [CONC, 3]) : [h >= 11 ? PANEL : CONC, 4];
  if (a === 'light') return [!y || y < 1985 ? CONC : PANEL, 4];
  if (old || !y && h < 45) return a === 'concrete' ? [use === 5 ? LOFT : use !== 1 || h < 20 ? STUCCO : STONE, 4] : use === 3 || use === 4 || use === 0 || h < 16 ? [y >= 1918 ? STUCCO : brick(q), 4] : [use === 5 ? LOFT : STONE, 4];   // (a frame of before 1936: its facing is not told)
  if (!y) return null; if (y < 2000) return a === 'concrete' || h < 30 ? [CONC, a === 'concrete' ? 3 : 4] : [q < 0.75 ? CONC : plain(), 4];
  return [h >= 30 && q < 0.75 ? plain() : h >= 11 ? PANEL : CONC, 4];
}
// the paint of WALLS nearest a colour OpenStreetMap has: its place in the kind's list, where it is near at all
const paint = (f, t, WALLS) => { const c = t && t[0] <= WALLS.length && rgb(f.colour); if (!c) return -1; const d = WALLS[t[0] - 1].map(w => Math.hypot(...rgb(w).map((v, k) => v - c[k]))), m = Math.min(...d); return m < 110 ? d.indexOf(m) : -1; };

function text(area, T, P) {
  const p = {}; P.forEach((v, i) => { if (v >= 0) p[i] = v; });
  return '// Generated by tools/walls3d.js; do not edit by hand. What the outer walls of San Francisco\'s real buildings are made of, for js/map3d/close.js, from the City and County of San Francisco\'s open data (DataSF, public domain, PDDL), three of its landmark reports,\n'
    + '// and the building tags of OpenStreetMap ((c) OpenStreetMap contributors, ODbL). No address, name or value is kept. One character an outline of js/map3d/buildings.js, in its order, a number by its place in A-Z a-z 0-9 - _ : 0 no record, 1 red brick, 2 brown and buff brick,\n'
    + '// 3 terracotta and stone, 4 concrete, 5 painted stucco or wood, 6 loft, 7 modern panels, 8 dark, 9 green, 10 blue glass. paint: the outlines whose colour OpenStreetMap has, and which of close.js\'s WALLS is nearest it; every other colour is close.js\'s choice. len: the length of the\n'
    + '// outlines\' own data, so a list made for other outlines is left unused.\n'
    + 'window.M3D = window.M3D || {}; window.M3D.wallData = ' + JSON.stringify({ areas: [{ name: area.name, count: T.length, len: area.data.length, data: T.map(t => A64[t ? t[0] : 0]).join(''), paint: p }] }) + ';\n';
}
function make(raw) { const C = city(), F = facts(raw, C), T = F.map((f, i) => rule(f, C.B[i])); return { C, F, T, text: text(C.area, T, F.map((f, i) => paint(f, T[i], C.WALLS))) }; }

module.exports = { rule, frame, word, paint, hash, outer, ringsOf, shares, file, points, text, make, city, TOLD, SOURCES, HOW };
if (require.main !== module) return;
const k = process.argv.indexOf('--raw'), raw = k > 0 && process.argv[k + 1]; if (!raw) { console.error('usage: node tools/walls3d.js --raw <dir> (<dir>/<source>/*.json; sources: ' + Object.keys(SOURCES).join(', ') + ')'); process.exit(2); }
try { const m = make(raw), n = {}, w = {}; m.T.forEach(t => { const h = HOW[t ? t[1] : 0]; n[h] = (n[h] || 0) + 1; w[t ? t[0] : 0] = (w[t ? t[0] : 0] || 0) + 1; }); fs.writeFileSync(path.join(root, 'js/map3d/walldata.js'), m.text); console.log(`${m.T.length} outlines, ${m.text.length} bytes\n  how sure: ${JSON.stringify(n)}\n  walls: ${JSON.stringify(w)}`); }
catch (e) { console.error('walls3d: ' + (e && e.message || e)); process.exit(1); }
