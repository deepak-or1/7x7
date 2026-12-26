'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/map3d/real.js names a few outlines of js/map3d/buildings.js by hand (GONE, LEFT, MATE: area, middle, height, number of points). When that file is made again and one of them changes, its row quietly stops
// matching and what it kept out, an underground station say, stands as a building. The map warns of such a row as it loads (make): here none may be warned of
function make(search = '', edit = s => s, env = {}) {
  const said = [], window = { M3D: {} }, location = { search };
  const ctx = vm.createContext({ window, location, performance, URLSearchParams, atob, console: { log() {}, warn: s => said.push(String(s)) } });
  for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/buildings.js', 'js/map3d/real.js']) {
    if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25;
    const text = readFileSync(__dirname + '/../' + f, 'utf8'); vm.runInContext(f === 'js/map3d/real.js' ? edit(text) : text, ctx, { filename: f });
  }
  const made = window.M3D.real.make(window.M3D.buildingData, { look: 'a', inTop: () => -1, hAt: () => 0, ...env });
  assert.ok(made.total > (/vegaslow=old/.test(search) ? 14000 : 15000), 'the outlines were read: ' + made.total);
  return { said, made, proj: window.Geom.proj };
}
const warnings = (search, edit) => make(search, edit).said.filter(s => /no outline|the sign on the stadium/.test(s));

test('real buildings: every outline named by hand in js/map3d/real.js is one of js/map3d/buildings.js', () => {
  assert.deepEqual(warnings(), []);
  assert.deepEqual(warnings('?m3d-scale=big'), []);
});

test('real buildings: a row that matches no outline is warned of, once, by name', () => {
  const said = warnings('', s => { const t = s.replace('-122.406599, 37.785149, 12, 45', '-122.406599, 37.785149, 13, 45'); assert.notEqual(t, s); return t; });
  assert.equal(said.length, 1); assert.match(said[0], /sf-core matches -122\.406599 37\.785149 13 45 \(/);
});

// the letters and the mark on the football stadium in Las Vegas (SIGN in js/map3d/real.js): 28 outlines that stand nowhere, told by their height and by lying close round the stadium's roof, whose own outline is not one of them
test('real buildings: the 28 outlines of the stadium sign are refused, and the stadium roof is not one of them', () => {
  const floor = { valley: () => true, clear: () => true, pierPlace: 999, lift: () => 0 };   // (nothing but the valley's floor, where every outline of the Strip may stand)
  const near = edit => { const { made, proj, said } = make('', edit, floor), [x, z] = proj([-115.18325, 36.0907]); return { said, rings: made.within([x - 1.4, z - 1.4, x + 1.4, z + 1.4]) }; };
  const roof = r => { const x = r.map(p => p[0]), z = r.map(p => p[1]); return r.length === 27 && Math.max(...x) - Math.min(...x) > 1 && Math.max(...z) - Math.min(...z) > 1; };   // (143 m to a unit)
  const now = near(), all = near(s => { const t = s.replace('h: 67, r: 200 * K, n: 28', 'h: 67, r: 0, n: 28'); assert.notEqual(t, s); return t; });
  assert.equal(all.rings.length - now.rings.length, 28); assert.equal(now.rings.filter(roof).length, 1);
  assert.equal(now.said.filter(s => /the sign on the stadium/.test(s)).length, 0); assert.ok(all.said.some(s => /: 0 outlines of vegas .* not 28/.test(s)));
});

test('real buildings: when not all the outlines of the stadium sign are found, it is warned of; and with ?m3d-vegaslow=old they are all there still', () => {
  const said = warnings('', s => { const t = s.replace('h: 67, r: 200 * K', 'h: 67, r: 110 * K'); assert.notEqual(t, s); return t; });
  assert.equal(said.length, 1); assert.match(said[0], /outlines of vegas are taken for the sign on the stadium, not 28/);
  assert.deepEqual(warnings('?m3d-vegaslow=old'), []);
});
