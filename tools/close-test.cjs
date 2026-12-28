'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const W = require('./walls3d.js');

// San Francisco close up (js/map3d/close.js, js/map3d/walldata.js made by tools/walls3d.js, and the lines of js/map3d/real.js, paint.js, post.js and js/map3d.js that ask it): its two switches, what is drawn when the wall data does not come,
// the line on the roofs, the street wall made a slice at a time, and the data itself
const FILES = ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/walldata.js', 'js/map3d/close.js', 'js/map3d/paint.js', 'js/map3d/buildings.js', 'js/map3d/era.js', 'js/map3d/roof.js', 'js/map3d/scan.js', 'js/map3d/real.js'];
const src = {}, read = f => src[f] || (src[f] = readFileSync(__dirname + '/../' + f, 'utf8'));
function load(search = '', without = []) {
  const window = { M3D: {} }, location = { search }, warned = [], ctx = vm.createContext({ window, location, performance, URLSearchParams, atob, console: { log() {}, warn: s => warned.push(String(s)) } });
  for (const f of FILES) { if (without.includes(f)) continue; if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25; vm.runInContext(read(f), ctx, { filename: f }); if (f === 'js/map3d/paint.js') window.M3D.paint.live = true; }
  return { M: window.M3D, proj: window.Geom.proj, warned, make: () => window.M3D.real.make(window.M3D.buildingData, { look: 'a', inTop: () => 0, inTopOf: () => true, nearTop: () => true, clear: () => true, by: () => 0, hAt: () => 0 }) };
}
const KEYS = ['pos', 'nor', 'aG', 'aV', 'aI', 'idx'], bytes = c => Buffer.concat(KEYS.map(k => Buffer.from(c[k].buffer, c[k].byteOffset, c[k].byteLength)));
const spots = (made, proj, l) => l.map(q => proj(q)).map(([x, z]) => [Math.floor(x / made.CS), Math.floor(z / made.CS)]);
const SF = [[-122.4010, 37.7925], [-122.4120, 37.7990]], OUT = [[-122.2712, 37.8050], [-115.1700, 36.1100]];   // (downtown and Russian Hill; downtown Oakland and the Strip)
const shapes = (g, l) => spots(g.made, g.proj, l).map(([i, j]) => [g.made.chunk(i, j), g.made.chunk(i, j, 0)]).flat().filter(Boolean);
const city = (search, without) => { const g = load(search, without); g.made = g.make(); return g; };
// the wall a vertex carries: 0 none, 1 to 10 a material, 11 the wall it had
const walls = l => { const n = {}; for (const c of l) for (let i = 1; i < c.aG.length; i += 2) { const t = c.aG[i], k = t < 0 ? Math.floor(-t) : 0; n[k] = (n[k] || 0) + 1; } return n; };
// the shader of the real buildings, as js/map3d/real.js writes it into three's
const THREE = { ShaderLib: { standard: { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>' } }, MeshDepthMaterial: function () {} };
const shader = g => { const mats = [], T = Object.assign({}, THREE, { MeshStandardMaterial: function (o) { Object.assign(this, o); this.defines = {}; mats.push(this); } }); g.M.real.gl(T, { uHeroL: { value: 0 } }, 'a'); const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; mats[0].onBeforeCompile(s); return s.vertexShader + '\n=====\n' + s.fragmentShader; };

test('close up: ?m3d-close=old gives the shapes and the shader there were without the two files', () => {
  const A = city('?m3d-close=old'), B = city('', ['js/map3d/close.js', 'js/map3d/walldata.js']); assert.equal(A.M.close, undefined);
  const a = shapes(A, SF.concat(OUT)), b = shapes(B, SF.concat(OUT)); assert.ok(a.length >= 6 && a.length === b.length); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
  assert.deepEqual(Object.keys(walls(a)), ['0']); assert.equal(shader(A), shader(B)); assert.ok(!/m3dWh|m3dHome/.test(shader(A)));
});

test('close up: Oakland and the Strip keep their shapes to the byte', () => {
  const A = city(''), B = city('?m3d-close=old'), a = shapes(A, OUT), b = shapes(B, OUT); assert.ok(a.length >= 3); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
});

test('close up: ?m3d-walls=old, and the wall data missing, cut short or made for other outlines, draw the walls there were on the new outlines', () => {
  const A = city('?m3d-walls=old'), a = shapes(A, SF), n = walls(a); assert.ok(A.M.close && !A.M.close.walls); assert.deepEqual(Object.keys(n).filter(k => k !== '0'), ['11'], 'no material: ' + JSON.stringify(n));
  const none = city('', ['js/map3d/walldata.js']), s = shapes(none, SF); assert.equal(s.length, a.length); s.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(a[i])), 0, 'without the file, shape ' + i)); assert.equal(shader(none), shader(A)); assert.ok(!/terracotta and stone: upright/.test(shader(A)));
  for (const spoil of [q => { q.data = q.data.slice(0, 500); }, q => { q.len++; }, q => { q.data = 7; }]) { const g = load(''); spoil(g.M.wallData.areas[0]); g.made = g.make(); const l = shapes(g, SF.slice(0, 1)); assert.ok(l.length, 'the map is drawn'); assert.ok(l.every(c => c.n > 0)); assert.equal(g.M.close.report().records, 0, 'and no record of a list that does not fit is used'); }
});

test('close up: with the records every material is drawn, the same on every load, and the shader has all it looks for', () => {
  const A = city(''), B = city(''), a = shapes(A, SF), b = shapes(B, SF.slice().reverse()), n = walls(a); for (const k of [1, 2, 3, 4, 5]) assert.ok(n[k] > 100, 'material ' + k + ': ' + JSON.stringify(n)); assert.ok(!n[11]);
  a.forEach(c => assert.ok(b.some(d => Buffer.compare(bytes(c), bytes(d)) === 0), 'the same shape and the same colours whichever is made first')); const s = shader(A); assert.ok(/m3dWh < 2\.5/.test(s) && /whC < 1\.5/.test(s)); assert.deepEqual(A.warned.filter(q => /not found in the shader/.test(q)), []);
});

test('close up: the street wall closed a slice at a time is the one closed in one go', () => {
  const A = city(''), B = city(''); let n = 0; while (!B.made.tidied(0)) n++; assert.ok(n > 1000, 'many short slices: ' + n); const a = shapes(A, SF), b = shapes(B, SF); a.forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(b[i])), 0, 'shape ' + i));
  const r = A.M.close.report(); assert.ok(r.closed > 1500 && r.jogged > 100, JSON.stringify(r));
  A.made = A.make(); shapes(A, SF).forEach((c, i) => assert.equal(Buffer.compare(bytes(c), bytes(a[i])), 0, 'made again, shape ' + i));   // (js/map3d.js standAgain: the outlines kept from the first time)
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
  for (let i = 0; i < 200; i++) assert.ok(W.rule(f({ key: String(i), permit: '1', year: 2010 }), b(70, 1))[0] < 9); assert.equal(W.word('light gauge steel', f({}), 0), 0); assert.equal(W.word('glass', f({ colour: '#3060a0' }), 0.9), 10);
});

test('tools/walls3d.js: shapes on shapes, joined rings, and what it writes', () => {
  const S = W.file([{ R: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]], n: 'left' }, { R: [[[10, 0], [40, 0], [40, 10], [10, 10], [10, 0]]], n: 'right' }]), l = W.shares(S, W.points([[5, 0], [25, 0], [25, 10], [5, 10]])); assert.equal(l[0][1].n, 'right'); assert.ok(Math.abs(l[0][0] - 0.75) < 0.03 && Math.abs(l[1][0] - 0.25) < 0.03);
  const g = l => l.map(([lon, lat]) => ({ lon, lat })), r = W.outer({ type: 'relation', members: [{ role: 'outer', geometry: g([[0, 0], [1, 0], [1, 1]]) }, { role: 'inner', geometry: g([[.4, .4], [.5, .4], [.5, .5]]) }, { role: 'outer', geometry: g([[0, 0], [0, 1], [1, 1]]) }] }); assert.equal(r.length, 1); assert.equal(r[0].length, 5);
  const box = { window: {} }; vm.runInNewContext(W.text({ name: 'x', data: 'abcd' }, [[1, 1], null, [10, 4]], [2, -1, -1]), box); assert.equal(JSON.stringify(box.window.M3D.wallData), '{"areas":[{"name":"x","count":3,"len":4,"data":"BAK","paint":{"0":2}}]}'); assert.ok(read('js/map3d/walldata.js').startsWith('// Generated by tools/walls3d.js; do not edit by hand.'));
});
