'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const vm = require('node:vm');
const W = require('./walls3d.js');

// San Francisco close up (js/map3d/close.js, js/map3d/walldata.js made by tools/walls3d.js, and the lines of js/map3d/real.js, paint.js, post.js and js/map3d.js that ask it): its two switches, what is drawn when the wall data does not come,
// the line on the roofs, the street wall (worked out by the tool, laid on by the map), and the data itself
const FILES = ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/walldata.js', 'js/map3d/close.js', 'js/map3d/paint.js', 'js/map3d/buildings.js', 'js/map3d/era.js', 'js/map3d/roof.js', 'js/map3d/scan.js', 'js/map3d/real.js'];
const src = {}, read = f => src[f] || (src[f] = readFileSync(__dirname + '/../' + f, 'utf8'));
function load(search = '', without = []) {
  const window = { M3D: {} }, location = { search }, warned = [], ctx = vm.createContext({ window, location, performance, URLSearchParams, atob, console: { log() {}, warn: s => warned.push(String(s)) } });
  for (const f of FILES) { if (without.includes(f)) continue; if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25; vm.runInContext(read(f), ctx, { filename: f }); if (f === 'js/map3d/paint.js') window.M3D.paint.live = true; }
  const g = { M: window.M3D, proj: window.Geom.proj, warned, grid: null }, C = window.M3D.close; if (C) { const t = C.tidy; C.tidy = (grid, CELL, K) => { g.grid = grid; g.CELL = CELL; g.K = K; g.was = new Map(); for (const l of grid.values()) for (const b of l) if (b.town) g.was.set(b, Array.from(b.p.subarray(0, b.n * 2))); if (g.first) g.first(grid); return t(grid, CELL, K); }; }   // (was: each outline of the core as it is recorded)
  g.make = () => window.M3D.real.make(window.M3D.buildingData, { look: 'a', inTop: () => 0, inTopOf: () => true, nearTop: () => true, clear: () => true, by: () => 0, hAt: () => 0, ...g.env }); return g;
}
const KEYS = ['pos', 'nor', 'aG', 'aV', 'aI', 'idx'], bytes = c => Buffer.concat(KEYS.map(k => Buffer.from(c[k].buffer, c[k].byteOffset, c[k].byteLength)));
const spots = (made, proj, l) => l.map(q => proj(q)).map(([x, z]) => [Math.floor(x / made.CS), Math.floor(z / made.CS)]);
const SF = [[-122.4010, 37.7925], [-122.4120, 37.7990]], OUT = [[-122.2712, 37.8050], [-115.1700, 36.1100]];   // (downtown and Russian Hill; downtown Oakland and the Strip)
const coreOf = M => M.buildingData.areas.find(q => q.name === 'sf-core'), still = (g, why) => { for (const [b, P] of g.was) assert.ok(b.lay === null && b.n * 2 === P.length && P.every((v, i) => v === b.p[i]), why + ': outline ' + b.li); };   // (still: every outline of the core as it is recorded)
const shapes = (g, l) => spots(g.made, g.proj, l).map(([i, j]) => [g.made.chunk(i, j), g.made.chunk(i, j, 0)]).flat().filter(Boolean);
const city = (search, without) => { const g = load(search, without); g.made = g.make(); return g; };
// the wall a vertex carries: 0 none, 1 to 10 a material, 11 the wall it had
const walls = l => { const n = {}; for (const c of l) for (let i = 1; i < c.aG.length; i += 2) { const t = c.aG[i], k = t < 0 ? Math.floor(-t) : 0; n[k] = (n[k] || 0) + 1; } return n; };
// the shader of the real buildings, as js/map3d/real.js writes it into three's
const THREE = { ShaderLib: { standard: { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>' } }, MeshDepthMaterial: function () {} };
const shader = g => { const mats = [], T = Object.assign({}, THREE, { MeshStandardMaterial: function (o) { Object.assign(this, o); this.defines = {}; mats.push(this); } }); g.M.real.gl(T, { uHeroL: { value: 0 } }, 'a'); const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; mats[0].onBeforeCompile(s); return s.vertexShader + '\n=====\n' + s.fragmentShader; };

test('close up: index.html loads the two files before js/map3d/paint.js, and neither with ?m3d-close=old', () => {
  const js = /<script data-map3d>([\s\S]*?)<\/script>\s*<script src="js\/sheet/.exec(read('index.html'))[1], list = search => { let out = ''; const store = { getItem: () => null }; vm.runInNewContext(js, { location: { search }, window: {}, localStorage: store, sessionStorage: store, JSON, document: { head: { appendChild() {} }, createElement: () => ({}), write: t => { out += t; } } }); return [...out.matchAll(/<script src="(js\/[^"?]+)/g)].map(m => m[1]); };
  const l = list('?map=3d'), at = f => l.indexOf('js/map3d/' + f + '.js'); assert.ok(at('walldata') >= 0 && at('close') === at('walldata') + 1 && at('close') < at('paint') && at('close') < at('real'), l.join(' ')); for (const f of l) assert.ok(existsSync(__dirname + '/../' + f), f); assert.ok(FILES.filter(f => f.startsWith('js/map3d/')).every(f => l.includes(f)));
  assert.deepEqual(list('?map=3d&m3d-close=old'), l.filter(f => !/walldata|close/.test(f))); assert.deepEqual(list('?map=2d'), []);
});

test('close up: ?m3d-close=old gives the shapes and the shader there were without the two files', () => {
  const A = city('?m3d-close=old'), B = city('', ['js/map3d/close.js', 'js/map3d/walldata.js']); assert.equal(A.M.close, undefined);
  const a = shapes(A, SF.concat(OUT)), b = shapes(B, SF.concat(OUT)); assert.ok(a.length >= 6 && a.length === b.length); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
  assert.deepEqual(Object.keys(walls(a)), ['0']); assert.equal(shader(A), shader(B)); assert.ok(!/m3dWh|m3dHome/.test(shader(A)));
});

test('close up: Oakland and the Strip keep their shapes to the byte', () => {
  const A = city(''), B = city('?m3d-close=old'), a = shapes(A, OUT), b = shapes(B, OUT); assert.ok(a.length >= 3); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
});

test('close up: plain lists (?m3d-lists=old) and the pages give the same shapes to the byte, their walls with them', () => {
  const A = city(''), B = city('?m3d-lists=old'), a = shapes(A, SF.concat(OUT)), b = shapes(B, SF.concat(OUT)); assert.ok(a.length >= 6 && a.length === b.length); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
  assert.ok(Object.keys(walls(a)).length > 2, 'no wall of the records: ' + JSON.stringify(walls(a)));
});

test('close up: ?m3d-walls=old draws the walls there were on the new outlines', () => {
  const A = city('?m3d-walls=old'), n = walls(shapes(A, SF)); assert.ok(A.M.close && !A.M.close.walls); assert.deepEqual(Object.keys(n).filter(k => k !== '0'), ['11'], 'no material: ' + JSON.stringify(n)); assert.ok(!/terracotta and stone: upright/.test(shader(A))); assert.ok(A.M.close.report().closed > 1500);
});

test('close up: the wall data missing, cut short or made for other outlines: every wall is plain, none a guess, and every outline as it is recorded', () => {
  const none = city('', ['js/map3d/walldata.js']), s = shapes(none, SF); assert.deepEqual(Object.keys(walls(s)).filter(k => k !== '0'), ['11']); assert.equal(shader(none), shader(city('?m3d-walls=old'))); still(none, 'no file');
  for (const [why, spoil] of [['cut short', q => { q.data = q.data.slice(0, 500); }], ['another length', q => { q.len++; }], ['another count', q => { q.count--; }], ['no text', q => { q.data = 7; }], ['another sum', q => { q.sum++; }], ['a file of before there was a sum', q => { delete q.sum; }]]) { const g = load(''); spoil(g.M.wallData.areas[0]); g.made = g.make(); const l = shapes(g, SF); assert.equal(l.length, s.length); assert.deepEqual(Object.keys(walls(l)).filter(k => k !== '0'), ['11'], why); l.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(s[i])), 0, why + ': shape ' + i)); still(g, why); assert.equal(Object.keys(g.M.close.report().walls).length, 0, why + ': no material given'); assert.equal(g.warned.filter(w => /made for other outlines/.test(w)).length, 1, why + ': told once'); }
  const g = load(''), q = g.M.wallData.areas[0]; q.shut = q.shut.slice(0, 1000) + '!'; g.made = g.make(); still(g, 'the street wall spoiled'); assert.equal(g.warned.filter(w => /street walls left as they were/.test(w)).length, 1); assert.ok(walls(shapes(g, SF))[1] > 100, 'and the materials there still');
});

test('close up: one corner of one outline moved, with everything else as long as it was: no list made for the others is laid on them', () => {
  const g = load(''), a = coreOf(g.M), s = Buffer.from(a.data, 'base64'), n = a.data.length; s[s.length - 1] ^= 2; a.data = s.toString('base64'); assert.equal(a.data.length, n); g.made = g.make(); assert.equal(g.was.size, a.count); still(g, 'a corner moved'); assert.equal(g.warned.filter(w => /made for other outlines/.test(w)).length, 1); assert.deepEqual(Object.keys(walls(shapes(g, SF))).filter(k => k !== '0'), ['11']);
  const h = city(''); assert.deepEqual(h.warned.filter(w => /San Francisco close up|street walls/.test(w)), []); assert.ok(h.M.close.report().closed > 3000);
});

test('close up: a street wall worked out by other limits, cut short between two of its entries, or that breaks down on one building: every outline as it is recorded, one word in the console, the buildings and their materials still there', () => {
  const C = load('').M.close, all = load('').M.wallData.areas[0], told = s => { try { return C.told(s).size; } catch (e) { return 0; } }; assert.equal(told(all.shut), all.shuts); let cut = all.shut.length >> 1; while (!told(all.shut.slice(0, cut))) cut++; assert.ok(told(all.shut.slice(0, cut)) > 1000 && cut < all.shut.length - 1000);
  // (breaks down: on a building in the middle of the list, with a thousand before it that could be done)
  const amid = grid => { const M = C.told(all.shut), l = new Set(); for (const q of grid.values()) for (const b of q) if (b.town && M.has(b.li)) l.add(b); [...l][l.size >> 1].p.slice = () => { throw new Error('spoiled'); }; };
  for (const [why, q, first] of [['GAP', { gap: 2.5 }], ['JOG', { jog: 1 }], ['STEP', { step: 60 }], ['cut between two entries', { shut: all.shut.slice(0, cut) }], ['no text', { shut: 7 }], ['an error on the way', {}, amid]]) { const g = load(''); Object.assign(g.M.wallData.areas[0], q); g.first = first; g.made = g.make(); still(g, why); assert.equal(g.warned.filter(w => /street walls left as they were/.test(w)).length, 1, why); const r = g.M.close.report(); assert.equal(r.closed + r.jogged + r.filed, 0, why); assert.ok(walls(shapes(g, SF))[1] > 100, why + ': the materials there still'); }
});

test('close up: which outlines are one building goes by the outlines as they are recorded: closing a gap makes no two buildings one', () => {
  // (all of the core made, so each building has the number, the age and the wall it shares with its other pieces; the second with every outline left as it is recorded)
  const all = first => { const g = load(''); if (first) { const t = g.M.close.tidy; g.M.close.tidy = (grid, CELL, K) => { t(grid, CELL, K); for (const b of g.was.keys()) if (b.lay) { b.p = b.lay; b.n = b.p.length / 2; b.lay = null; } }; } g.made = g.make(); const at = new Set(); for (const b of g.was.keys()) if (b.h < g.made.TALL) at.add(Math.floor(b.cx / g.made.CS) + ',' + Math.floor(b.cz / g.made.CS)); for (const k of at) g.made.chunk(...k.split(',').map(Number)); for (let i = 0; i < g.made.tallBay; i++) g.made.tall(i); return new Map([...g.was.keys()].map(b => [b.li, [b.own, b.age, b.wall].join()])); };
  const a = all(false), b = all(true); assert.ok([...a.values()].filter(v => !v.startsWith(',')).length > 9000); assert.deepEqual([...a].filter(([k, v]) => b.get(k) !== v), []);
});

test('close up: the outlines the map says it leaves out are those on a road, not one a landmark stands for (tools/walls3d.js --check asks it)', () => {
  const g = load(''), [x, z] = g.proj([-122.4120, 37.7990]), on = b => b.cx > x - 0.3 && b.cx < x + 0.3 && b.cz > z - 0.3 && b.cz < z + 0.3; g.env = { road: (u, v) => Math.abs(u - x) < 0.3 && Math.abs(v - z) < 0.3, boxes: [] }; g.made = g.make(); const l = g.M.close.undrawn(), at = new Map([...g.was.keys()].map(b => [b.li, b])); assert.ok(l.length > 3, 'on the road: ' + l.length); for (const b of g.was.keys()) if (on(b) && !b.gone) assert.ok(l.includes(b.li)); for (const i of l) assert.ok(!(at.get(i).place >= 0));
  const b = at.get(l.find(i => on(at.get(i)))); g.env.boxes = [[b.cx - 0.01, b.cz - 0.01, b.cx + 0.01, b.cz + 0.01]]; g.made = g.make(); assert.ok(!g.M.close.undrawn().includes(b.li), 'a model stands for it');
});

test('close up: with the records every material is drawn, the same on every load, and the shader has all it looks for', () => {
  const A = city(''), B = city(''), a = shapes(A, SF), b = shapes(B, SF.slice().reverse()), n = walls(a); for (const k of [1, 2, 3, 4, 5]) assert.ok(n[k] > 100, 'material ' + k + ': ' + JSON.stringify(n)); assert.ok(!n[11]);
  a.forEach(c => assert.ok(b.some(d => Buffer.compare(bytes(c), bytes(d)) === 0), 'the same shape and the same colours whichever is made first')); const s = shader(A); assert.ok(/m3dWh < 2\.5/.test(s) && /whC < 1\.5/.test(s)); assert.deepEqual(A.warned.filter(q => /not found in the shader/.test(q)), []);
});

// how far any point of one outline's edge is from the other's, both ways, and how far the second reaches out of the first: in metres
const apart = (g, P, Q) => W.apart(P, Q, g.M.close, g.K).map(v => v / g.K), box = (li, x, z, w, d, h, o) => { const p = Float32Array.from([x, z, x, z + d, x + w, z + d, x + w, z].flatMap((v, i, l) => i % 2 ? [] : [l[i], l[i + 1]])); return Object.assign({ li, p, n: 4, x0: x, z0: z, x1: x + w, z1: z + d, area: w * d, h, base: 0, town: true }, o); };
// the street wall of a few made-up buildings, in metres: [their place in the list: what the tool says of it]
const solve = (g, L) => { const K = g.K, l = L.map(b => Object.assign(b, { p: b.p.map(v => v * K), x0: b.x0 * K, z0: b.z0 * K, x1: b.x1 * K, z1: b.z1 * K, area: b.area * K * K })); for (const b of l) { const P = Array.from(b.p); if (g.M.close.area(P) < 0) { const q = []; for (let i = P.length - 2; i >= 0; i -= 2) q.push(P[i], P[i + 1]); b.p = Float32Array.from(q); } }
  const s = W.streetWall({ L: l, C: g.M.close, K }), grid = new Map([[0, l]]), a = g.M.wallData.areas[0], keep = [a.shut, a.shuts]; l.forEach(b => { b.was = Array.from(b.p); b.lay = null; }); a.shut = s; a.shuts = g.M.close.told(s).size; assert.ok(g.M.close.records('sf-core', a.count, coreOf(g.M).data)); g.tidy(grid, 1e6, K); [a.shut, a.shuts] = keep; return l.map(b => apart(g, b.was, Array.from(b.p))[0]); };

test('close up: homes and hotels of stone or concrete are lit room by room at night, not in runs along a floor as offices are', () => {
  const { M } = load(''), C = M.close, a = M.wallData.areas[0], A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', kind = (wall, use) => { const b = { wall, rec: A64[8 + use] + 'A', tint: 0.3, h: 30 }; C.give(b, 'Financial District', 0.3, [{ name: 'black' }]); return b.kind; }; assert.ok(C.records('sf-core', a.count, coreOf(M).data));
  for (const w of [4, 7]) { assert.equal(kind(w, 1), 3); assert.equal(kind(w, 3), 1); assert.equal(kind(w, 4), 1); }
});

test('close up: the street wall in js/map3d/walldata.js is the one the tool works out from the outlines there are now', () => {
  assert.ok(load('').M.wallData.areas[0].shut === W.streetWall(), 'run tools/walls3d.js again');   // (js/map3d/buildings.js, scan.js, heroes.js, real.js or close.js has changed what it goes by)
});

test('close up: over the whole core no jog goes further than JOG or outwards, no corner further than GAP, and no two buildings are further into each other than recorded', () => {
  const g = city(''), C = g.M.close, r = C.report(); assert.equal(C.JOG, 1.2); assert.equal(C.GAP, 2.2); assert.ok(r.closed > 3000 && r.jogged > 10, JSON.stringify(r)); let n = 0; const M = new Map(), CE = g.K * 40, at = new Map();
  for (const [b, P] of g.was) { const Q = Array.from(b.p.subarray(0, b.n * 2)); M.set(b, [P, Q]); if (b.gone) continue; for (let i = Math.floor(b.x0 / CE); i <= Math.floor(b.x1 / CE); i++) for (let j = Math.floor(b.z0 / CE); j <= Math.floor(b.z1 / CE); j++) { const k = i + ',' + j; at.has(k) ? at.get(k).push(b) : at.set(k, [b]); }
    if (!b.lay) { assert.deepEqual(Q, P); continue; } n++; const lay = Array.from(b.lay); if (lay.length !== P.length) assert.fail('lay is the outline as recorded'); if (P.length === Q.length) { for (let k = 0; k < P.length; k += 2) assert.ok(Math.hypot(P[k] - Q[k], P[k + 1] - Q[k + 1]) < 2.21 * g.K, 'outline ' + b.li + ' corner ' + k / 2 + ': ' + Math.hypot(P[k] - Q[k], P[k + 1] - Q[k + 1]) / g.K); } else assert.ok(apart(g, P, Q)[0] < 3.4); }
  assert.equal(n, r.closed + r.jogged - [...g.was.keys()].filter(b => b.lay && b.n * 2 !== b.lay.length && apart(g, Array.from(b.lay), Array.from(b.p))[1] > 0.03).length); const S = W.stood(), jogged = []; for (const b of S.L) if (!b.gone && b.n > 5 && b.n <= 60 && b.hero == null && !(b.base > 0) && !(b.real && b.real.w) && b.h > 2.5) { let P = Array.from(b.p.subarray(0, b.n * 2)); const l = W.jogs(P, S.C, S.K); if (l.length) { let Q = P; for (const k of l) Q = Array.from(S.C.jog(Q, k, S.C.JOG * S.K)); jogged.push(W.apart(P, Q, S.C, S.K).map(v => v / S.K)); } }
  assert.equal(jogged.length, r.jogged); for (const [m, out] of jogged) assert.ok(m <= 1.2 && out < 0.021, m + ' ' + out);
  assert.equal(W.UNDRAWN.of, g.was.size, 'the list of outlines the map leaves out was read off for these'); const off = new Set(W.UNDRAWN.li); for (const b of g.was.keys()) if (off.has(b.li) || b.left) assert.equal(b.lay, null); assert.equal([...g.was.keys()].filter(b => b.left).length, 8);
  let pairs = 0; const seen = new Set(); for (const l of at.values()) for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { const a = l[i], b = l[j], k = a.li < b.li ? a.li * 16384 + b.li : b.li * 16384 + a.li; if (!a.lay && !b.lay || a.base >= b.h || b.base >= a.h || off.has(a.li) || off.has(b.li) || seen.has(k) || a.x0 > b.x1 || b.x0 > a.x1 || a.z0 > b.z1 || b.z0 > a.z1) continue; seen.add(k); pairs++; const [p, q] = M.get(a), [s, t] = M.get(b); assert.ok(W.shared(q, t) < W.shared(p, s) + 0.1 * g.K * g.K, 'outlines ' + a.li + ' and ' + b.li); } assert.ok(pairs > 3000, 'pairs: ' + pairs);
});

test('close up: a jog of one straight side in place of three, inwards; one over JOG stays', () => {
  const C = load('').M.close, step = d => [0, 0, 20, 0, 20, 10, 10, 10 + 0, 10, 10 + d, 0, 10 + d], P = step(1), k = [0, 1, 2, 3, 4, 5].find(k => C.jog(P, k, 1.2)); assert.ok(C.area(P) > 0); assert.ok(k >= 0); const Q = Array.from(C.jog(P, k, 1.2)); assert.equal(Q.length, 8); assert.ok(C.area(Q) < C.area(P) && C.area(Q) > C.area(P) * 0.94); const [m, out] = W.apart(P, Q, C, 1); assert.ok(m <= 1.2 && out < 1e-6, m + ' ' + out);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(k => C.jog(step(1.5), k, 1.2)), [null, null, null, null, null, null]);
});

test('close up: a wall goes up to one that looks back at it: not onto the podium a tower stands in, not to a part up in the air, not to one that is not there', () => {
  const g = city(''), at = (...l) => solve(g, l), near = (v, w) => assert.ok(Math.abs(v - w) < 0.06, v + ' is not ' + w); g.tidy = g.M.close.tidy;
  const [a, b] = at(box(0, 0, 0, 20, 20, 12), box(1, 21.5, 0, 15, 20, 12)); near(a, 1.5); near(b, 0);
  for (const v of at(box(0, 0, 0, 40, 40, 10), box(1, 1.5, 1.5, 20, 20, 80))) near(v, 0);                             // (a tower a metre and a half inside its podium's edge)
  for (const v of at(box(0, 0, 0, 20, 20, 30), box(1, 21.5, 0, 15, 20, 30, { base: 12 }))) near(v, 0); for (const v of at(box(0, 0, 0, 20, 20, 30), box(1, 21.5, 0, 15, 20, 30, { gone: true }))) near(v, 0); for (const v of at(box(0, 0, 0, 20, 20, 30), box(1, 21.5, 0, 15, 20, 30, { left: true }))) near(v, 0);   // (left: a station under the street, js/map3d/real.js LEFT)
  for (const v of at(box(0, 0, 0, 20, 20, 12), box(1, 22.5, 0, 15, 20, 12))) near(v, 0);                              // (past GAP: a passage)
  const [c, d, e] = at(box(0, 0, 0, 20, 20, 12), box(1, 21, 0, 15, 9, 12), box(2, 22, 10, 15, 10, 12)); assert.ok(c > 0.5 && c < 2.2 && d < 1.05 && e < 2.05);   // (two behind one wall, at one metre and at two: none is run into)
});

test('close up: a corner between two sides nearly in line goes as far as the one that goes less, and none further than GAP', () => {
  const C = load('').M.close, sh = (P, sides) => { const R = Array.from(C.shaped(Float64Array.from(P), { jogs: [], sides }, 1)); return P.map((v, i) => i % 2 ? 0 : Math.hypot(R[i] - v, R[i + 1] - P[i + 1])).filter((v, i) => i % 2 === 0); }, S = C.STEP / C.GAP;
  const flat = [0, 0, 10, 0.1, 20, 0, 20, 10, 0, 10], l = sh(flat, [[0, Math.round(0.5 * S), Math.round(0.5 * S)], [1, 63, 63]]); assert.ok(Math.abs(l[1] - 0.5) < 0.03, 'half a metre, not two: ' + l[1]); assert.ok(sh(flat, [[1, 63, 63]])[1] < 1e-5, 'the side beside it stays, and so does the corner');
  const sharp = [0, 0, 20, 0, 24, 10, 0, 10], m = sh(sharp, [[0, 63, 63], [1, 63, 63], [2, 63, 63]]); assert.ok(m.every(v => v <= C.GAP + 1e-6), m.join(' ')); assert.ok(m[2] > 2.19, 'the sharp corner is held: ' + m[2]);
});

test('close up: a building made larger is found wherever it now stands, and the outlines are the same each time they are made', () => {
  const g = city(''), f = v => Math.floor(v / g.CELL); let moved = 0; for (const b of g.was.keys()) if (b.lay) { moved++; for (let i = f(b.x0); i <= f(b.x1); i++) for (let j = f(b.z0); j <= f(b.z1); j++) assert.equal((g.grid.get(i * 8192 + j) || []).filter(c => c === b).length, 1, 'outline ' + b.li); } assert.ok(moved > 3000); assert.ok(g.M.close.report().filed > 0);
  const a = shapes(g, SF), P = new Map([...g.was.keys()].map(b => [b.li, Array.from(b.p)])), r = JSON.stringify([g.M.close.report().closed, g.M.close.report().jogged]); g.made = g.make(); shapes(g, SF).forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(a[i])), 0, 'made again, shape ' + i));   // (js/map3d.js standAgain)
  for (const b of g.was.keys()) assert.deepEqual(Array.from(b.p), P.get(b.li)); assert.equal(JSON.stringify([g.M.close.report().closed, g.M.close.report().jogged]), r);
});

test('close up: a building pulled back from a ramp takes along what stands on its roof', () => {
  // (a ramp of one lane laid past the longest side of one building after another, whose walls were carried out and whose roof has rooms from the scan, so near that it is drawn in from it: js/map3d/real.js roadside, drawIn)
  const g = load(''); let q = null, W2 = null; const off = (x, z) => { const dx = q.X[1] - q.X[0], dz = q.Z[1] - q.Z[0], t = Math.max(0, Math.min(1, ((x - q.X[0]) * dx + (z - q.Z[0]) * dz) / (dx * dx + dz * dz))); return Math.hypot(q.X[0] + dx * t - x, q.Z[0] + dz * t - z); };
  g.env = { road: (x, z, r) => !!q && off(x, z) < q.hw + 0.035 + r, ways: () => W2 }; g.made = g.make(); const C = g.M.close, K = g.K; let n = 0, tried = 0;
  // how many corners of the rooms on its roof stand at its wall, and the furthest any stands out over it (metres)
  const roof = (P, m) => { let on = 0, out = 0; for (const r of m) if (!r[5]) for (let k = 0; k < r[2].length; k += 2) { const d = C.reach(P, r[2][k], r[2][k + 1])[0] / K; if (d < 0.05) on++; else if (C.deep(P, r[2][k], r[2][k + 1]) < 0) out = Math.max(out, d); } return [on, out]; };
  const square = (P, n) => n === 4 && [0, 2, 4, 6].every(k => { const a = [P[(k + 2) % 8] - P[k], P[(k + 3) % 8] - P[k + 1]], b = [P[(k + 4) % 8] - P[(k + 2) % 8], P[(k + 5) % 8] - P[(k + 3) % 8]]; return Math.abs(a[0] * b[0] + a[1] * b[1]) < 0.015 * Math.hypot(...a) * Math.hypot(...b); });   // (one whose walls run aslant is not drawn in: inPlan there)
  for (const b of g.was.keys()) { if (n === 5 || !b.lay || b.gone || b.base > 0 || !b.real || b.real.w || !square(b.p, b.n) || !(b.area > 200 * K * K) || !b.scan.m.some(m => !m[5])) continue; const ci = Math.floor(b.cx / g.made.CS), cj = Math.floor(b.cz / g.made.CS); q = null; g.made.chunk(ci, cj); if (!b.led) continue; const v = roof(Array.from(b.p), b.real.m); if (!v[0]) continue;   // (first as it stands with no ramp)
    const P = Array.from(b.p), area = b.area, lay = Array.from(b.lay); let k = 0, l = 0; for (let i = 0; i < P.length; i += 2) { const j = (i + 2) % P.length, d = Math.hypot(P[j] - P[i], P[j + 1] - P[i + 1]); if (d > l) { l = d; k = i; } } const j = (k + 2) % P.length, ux = (P[j] - P[k]) / l, uz = (P[j + 1] - P[k + 1]) / l, a = [P[k] + uz * 1.75 * K, P[k + 1] - ux * 1.75 * K];
    q = { cls: 1, st: 1, area: 0, two: false, lanes: 1, n: 2, X: [a[0], a[0] + ux * l], Z: [a[1], a[1] + uz * l], Y: [0, 0], C: [0, 0], DK: [0, 0], NX: [uz, uz], NZ: [-ux, -ux], S: [0, l], len: l, hw: 1.8 * K, co: 0, n0: 0, n1: 0 }; W2 = { L: [q, Object.assign({}, q, { X: [0, 1], Z: [0, 0] })], nodes: [{ ends: [0, 0, 1, 0] }],   // (the second, far off, is what it goes on into: no mouth at a street)
      wet: () => false, earth: () => -5 };
    b.place = undefined; g.made.chunk(ci, cj); tried++; if (!(b.place >= 0) || !(b.area < area * 0.999)) continue; n++; const [on, out] = roof(Array.from(b.p), b.real.m); assert.ok(b.lay.some((r, i) => r !== lay[i]), 'the outline it goes by is drawn in too'); assert.equal(on, v[0], 'outline ' + b.li + ': corners at its wall'); assert.ok(out < v[1] + 0.05, 'outline ' + b.li + ': over its wall by ' + out); }
  assert.ok(n >= 3, n + ' drawn in of ' + tried);
});

test('close up: the line on a roof runs at one distance from every side, or there is none', () => {
  const C = load('').M.close, off = (P, x, z) => { let d = Infinity; for (let k = 0, n = P.length, j = n - 2; k < n; j = k, k += 2) { const dx = P[k] - P[j], dz = P[k + 1] - P[j + 1], l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - P[j]) * dx + (z - P[j + 1]) * dz) / l)); d = Math.min(d, Math.hypot(P[j] + dx * t - x, P[j + 1] + dz * t - z)); } return d; };
  const L = { square: [0, 0, .2, 0, .2, .2, 0, .2], long: [0, 0, .6, 0, .6, .09, 0, .09], triangle: [0, 0, .3, 0, 0, .3], sharp: [0, 0, .5, 0, 0, .16], ell: [0, 0, .3, 0, .3, .12, .12, .12, .12, .3, 0, .3], cut: [0, 0, .2, 0, .2, .19, .19, .2, 0, .2], bay: [0, 0, .08, 0, .08, .004, .12, .004, .12, 0, .2, 0, .2, .2, 0, .2] };
  // (what is drawn at a point of the roof is the distance its piece has there: asked all over it, and that the pieces fill it)
  const area = P => { let a = 0; for (let k = 0, n = P.length, j = n - 2; k < n; j = k, k += 2) a += P[j] * P[k + 1] - P[k] * P[j + 1]; return a / 2; };
  for (const k in L) { const P = L[k], n = P.length / 2, r = C.line(P, n); assert.ok(r, k + ' has a line'); const Q = P.concat(r.q), U = new Array(n).fill(0).concat(r.u); let A = r.mid ? area(r.q) : 0;
    for (let i = 0; i < r.tri.length; i += 3) { const [a, b, c] = r.tri.slice(i, i + 3), at = v => [Q[v * 2], Q[v * 2 + 1]], [p, q, s] = [at(a), at(b), at(c)], t = area([...p, ...q, ...s]); assert.ok(t > -1e-9, k + ': a piece turned over'); A += t;
      for (const [x, y] of [[.33, .33], [.1, .8], [.8, .1], [.1, .1], [.5, .5]]) { const z = 1 - x - y, X = p[0] * x + q[0] * y + s[0] * z, Z = p[1] * x + q[1] * y + s[1] * z, u = (U[a] * x + U[b] * y + U[c] * z) / r.s, d = off(P, X, Z); assert.ok(Math.abs(u - d) < 1e-6 || r.mid && u * r.s > 0.019 && d * r.s > 0.019 || Math.abs(u - d) < 0.3 * d, `${k}: drawn ${u}, is ${d}`); } }
    assert.ok(Math.max(...r.u) >= 0.0299 && r.u.every(u => u > 0.02), k + ': the middle is past the line'); assert.ok(Math.abs(A - area(P)) < 1e-6, k + ': all of the roof, once'); }
  for (const P of [[0, 0, .6, 0, .6, .02, 0, .02], [0, 0, .4, 0, 0, .03]]) assert.equal(C.line(P, P.length / 2), null, 'too narrow: a plain roof');
});

test('wall data: one letter an outline of the core, each a wall there is, its colours places in the lists', () => {
  const { M } = load(''), a = M.wallData.areas[0], b = M.buildingData.areas.find(q => q.name === 'sf-core'); assert.equal(M.wallData.areas.length, 1); assert.equal(a.name, 'sf-core'); assert.equal(a.count, b.count); assert.equal(a.len, b.data.length); assert.match(a.data, /^[A-K]+$/); assert.equal(a.data.length, b.count);
  const n = {}; for (const c of a.data) n[c] = (n[c] || 0) + 1; assert.ok(n.A < b.count * 0.08, 'few without a record: ' + n.A); assert.ok(n.B + n.C > 800 && n.F > 4000 && n.E > 400, JSON.stringify(n));
  for (const i in a.paint) { const k = a.data.charCodeAt(+i) - 65; assert.ok(k >= 1 && k <= 7 && a.paint[i] >= 0 && a.paint[i] < M.close.WALLS[k - 1].length, 'paint of ' + i); }
  assert.ok(!/(street| ave|clay|owner|\d{4} [A-Z])/i.test(JSON.stringify(a)), 'no address or name in it');
});

test('tools/walls3d.js: a told wall goes before every rule, a facing in words before a class, and no class makes a bright glass', () => {
  const f = o => Object.assign({ key: '0000001', roll: null, permit: null, year: 0, added: null, umb: false, soft: false, faced: '', mat: '', colour: '' }, o), b = (h, use = 3) => ({ h, use });
  assert.deepEqual(W.rule(f({ roll: 'wood', year: 1932 }), b(6)), [5, 3]); assert.deepEqual(W.rule(f({ key: 'x', roll: 'wood', year: 1932 }), b(6), { x: 1 }), [1, 1]); for (const k in W.TOLD) assert.ok(/^\d{7}$/.test(k) && W.TOLD[k] >= 1 && W.TOLD[k] <= 10);
  assert.equal(W.rule(f({ faced: 'terra cotta', roll: 'steel', year: 1926 }), b(80, 1))[0], 3); assert.equal(W.rule(f({ mat: 'brick', roll: 'wood' }), b(12))[1], 1); assert.ok(W.rule(f({ umb: true }), b(12))[0] < 3); assert.deepEqual(W.rule(f({ soft: true, roll: 'wood' }), b(12)), [5, 2]); assert.equal(W.rule(f({}), b(12)), null);
  for (let i = 0; i < 200; i++) assert.ok(W.rule(f({ key: String(i), permit: '1', year: 2010 }), b(70, 1))[0] < 9); assert.equal(W.word('light gauge steel', f({}), 0), 0); assert.equal(W.word('glass', f({ colour: '#3060a0' }), 0.9), 10); assert.equal(W.word('glass', f({ year: 1985 }), 0.1), 8); assert.equal(W.word('glass', f({ year: 2009 }), 0.1), 10);   // (a glass front whose colour is not told is dark to 1999)
});

test('tools/walls3d.js: a word of the downloads that is also a name JavaScript knows is no class, no colour and no told wall', () => {
  const f = o => Object.assign({ key: '0000001', roll: null, permit: null, year: 0, added: null, umb: false, soft: false, faced: '', mat: '', colour: '' }, o); for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) { assert.equal(W.rule(f({ key: k }), { h: 12, use: 3 }), null, k); assert.ok([8, 9, 10].includes(W.word('glass', f({ colour: k }), 0.1))); assert.equal(W.paint(f({ colour: k }), [1, 1], [['#7c4538']]), -1); }
  // (the whole tool on a folder with one lot over the core and one line of the roll)
  const dir = mkdtempSync(require('node:os').tmpdir() + '/walls3d-'), put = (n, v) => { mkdirSync(dir + '/' + n, { recursive: true }); writeFileSync(dir + '/' + n + '/1.json', JSON.stringify(v)); }, ring = [[-122.42, 37.77], [-122.38, 37.77], [-122.38, 37.81], [-122.42, 37.81], [-122.42, 37.77]];
  try { for (const n of Object.keys(W.SOURCES)) put(n, n === 'osm' ? { elements: [] } : []); put('parcels', [{ blklot: '0000001', mapblklot: '0000001', shape: { type: 'Polygon', coordinates: [ring] } }]); const told = c => { put('roll', [{ parcel_number: '0000001', construction_type: c, year_property_built: '1990' }]); return W.make(dir).T.filter(Boolean).length; }; assert.ok(told('C') > 1000); assert.equal(told('constructor'), 0); const { warn } = console, said = [], { of } = W.UNDRAWN; try { console.warn = s => said.push(s); assert.equal(told('__proto__'), 0); assert.deepEqual(said, []); W.UNDRAWN.of = of - 1; W.make(dir); assert.ok(said.length === 1 && /UNDRAWN.*left unused/.test(said[0]), 'a list left unused is said'); } finally { console.warn = warn; W.UNDRAWN.of = of; } } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('tools/walls3d.js: shapes on shapes, joined rings, and what it writes', () => {
  const S = W.file([{ R: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], n: 'left' }, { R: [[[10, 0], [40, 0], [40, 10], [10, 10], [10, 0]]], n: 'right' }]), l = W.shares(S, W.points([[5, 0], [25, 0], [25, 10], [5, 10]])); assert.equal(l[0][1].n, 'right'); assert.ok(Math.abs(l[0][0] - 0.75) < 0.03 && Math.abs(l[1][0] - 0.25) < 0.03);
  const g = l => l.map(([lon, lat]) => ({ lon, lat })), r = W.outer({ type: 'relation', members: [{ role: 'outer', geometry: g([[0, 0], [1, 0], [1, 1]]) }, { role: 'inner', geometry: g([[.4, .4], [.5, .4], [.5, .5]]) }, { role: 'outer', geometry: g([[0, 0], [0, 1], [1, 1]]) }] }); assert.equal(r.length, 1); assert.equal(r[0].length, 5);
  const box = { window: {} }, { M } = load(''); vm.runInNewContext(W.text({ name: 'x', data: 'abcd' }, [[1, 1], null, [10, 4]], [2, -1, -1], 'ABAAACBBAA', { sum: s => s.length, told: M.close.told, GAP: 2, JOG: 1, STEP: 63 }), box); assert.equal(JSON.stringify(box.window.M3D.wallData), '{"areas":[{"name":"x","count":3,"len":4,"sum":4,"data":"BAK","paint":{"0":2},"gap":2,"jog":1,"step":63,"shuts":2,"shut":"ABAAACBBAA"}]}'); assert.ok(read('js/map3d/walldata.js').startsWith('// Generated by tools/walls3d.js; do not edit by hand.'));
});
