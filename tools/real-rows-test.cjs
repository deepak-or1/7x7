'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/map3d/real.js names a few outlines of js/map3d/buildings.js by hand (GONE, LEFT, MATE: area, middle, height, number of points). When that file is made again and one of them changes, its row quietly stops
// matching and what it kept out, an underground station say, stands as a building. The map warns of such a row as it loads (make): here none may be warned of
function warnings(search = '', edit = s => s) {
  const said = [], window = { M3D: {} }, location = { search };
  const ctx = vm.createContext({ window, location, performance, URLSearchParams, atob, console: { log() {}, warn: s => said.push(String(s)) } });
  for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/buildings.js', 'js/map3d/real.js']) {
    if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25;
    const text = readFileSync(__dirname + '/../' + f, 'utf8'); vm.runInContext(f === 'js/map3d/real.js' ? edit(text) : text, ctx, { filename: f });
  }
  const made = window.M3D.real.make(window.M3D.buildingData, { look: 'a', inTop: () => -1, hAt: () => 0 });
  assert.ok(made.total > 15000, 'the outlines were read: ' + made.total);
  return said.filter(s => /no outline/.test(s));
}

test('real buildings: every outline named by hand in js/map3d/real.js is one of js/map3d/buildings.js', () => {
  assert.deepEqual(warnings(), []);
  assert.deepEqual(warnings('?m3d-scale=big'), []);
});

test('real buildings: a row that matches no outline is warned of, once, by name', () => {
  const said = warnings('', s => { const t = s.replace('-122.406599, 37.785149, 12, 45', '-122.406599, 37.785149, 13, 45'); assert.notEqual(t, s); return t; });
  assert.equal(said.length, 1); assert.match(said[0], /sf-core matches -122\.406599 37\.785149 13 45 \(/);
});
