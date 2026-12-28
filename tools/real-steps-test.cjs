'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/map3d/real.js makes a shape of real buildings (a square, a quarter of one close in, a tall group) either in one piece (chunk, tall) or a step at a time (making, tallMaking: js/map3d.js
// rbAdvance, so no piece of the work holds a frame up). The two must give the same bytes, and a half-made shape that is dropped must leave nothing behind that changes the next one
function make(search = '') {
  const window = { M3D: {} }, location = { search };
  const ctx = vm.createContext({ window, location, performance, URLSearchParams, atob, console: { log() {}, warn() {} } });
  for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/buildings.js', 'js/map3d/real.js']) {
    if (f === 'js/map3d/land.js') window.M3D.hx = () => 1.25;
    vm.runInContext(readFileSync(__dirname + '/../' + f, 'utf8'), ctx, { filename: f });
  }
  const made = window.M3D.real.make(window.M3D.buildingData, { look: 'a', inTop: () => 0, inTopOf: () => true, nearTop: () => true, clear: () => true, by: () => 0, hAt: (i, x, z) => 0.02 * Math.sin(x * 3) * Math.cos(z * 2) });   // (every outline stands on place 0, on ground that rolls a little; the rest of the map's answers left out, as real.js allows)
  return { made, proj: window.Geom.proj };
}
const KEYS = ['pos', 'nor', 'aG', 'aV', 'aI', 'idx'], NUMS = ['ix', 'iz', 'count', 'n', 'quarter', 'half', 'y0', 'y1'];
const same = (a, b, what) => { assert.equal(a === null, b === null, what + ': both or neither'); if (!a) return 0; for (const k of NUMS) assert.equal(a[k], b[k], what + ' ' + k);
  for (const k of KEYS) { assert.equal(a[k].constructor.name, b[k].constructor.name, what + ' ' + k + ' type'); assert.equal(Buffer.compare(Buffer.from(a[k].buffer, a[k].byteOffset, a[k].byteLength), Buffer.from(b[k].buffer, b[k].byteOffset, b[k].byteLength)), 0, what + ' ' + k + ' bytes'); } return a.n; };
const steps = it => { let n = 0, r; do { r = it.next(); n++; } while (!r.done); return { c: r.value, n }; };
// the squares round downtown San Francisco that hold buildings
const squares = (made, proj) => { const [x, z] = proj([-122.4010, 37.7925]), i0 = Math.floor(x / made.CS), j0 = Math.floor(z / made.CS), out = []; for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) if (made.has(i, j)) out.push([i, j]); return out; };

test('real buildings in steps: a square made a step at a time is byte for byte the square made in one piece', () => {
  const A = make(), B = make(), sq = squares(A.made, A.proj); assert.ok(sq.length >= 6, 'squares with buildings downtown: ' + sq.length);
  let verts = 0, most = 0; for (const [i, j] of sq) { const one = A.made.chunk(i, j), s = steps(B.made.making(i, j)); verts += same(one, s.c, 'square ' + i + ',' + j); if (one) { most = Math.max(most, s.n); assert.ok(s.n > one.count, 'a step for each building and more: ' + s.n + ' steps, ' + one.count + ' buildings'); } }
  assert.ok(verts > 20000, 'vertices compared: ' + verts); assert.ok(most > 50, 'the fullest square takes many steps: ' + most);
});

test('real buildings in steps: the close-in quarters and the tall groups too', () => {
  const A = make(), B = make(), sq = squares(A.made, A.proj); let verts = 0;
  for (const [i, j] of sq.slice(0, 4)) { A.made.chunk(i, j); steps(B.made.making(i, j)); for (let q = 0; q < 4; q++) verts += same(A.made.chunk(i, j, q), steps(B.made.making(i, j, q)).c, 'quarter ' + q + ' of ' + i + ',' + j); }
  assert.ok(A.made.tallCount > 0); for (let g = 0; g < Math.min(3, A.made.tallCount); g++) { verts += same(A.made.tall(g), steps(B.made.tallMaking(g)).c, 'tall group ' + g); verts += same(A.made.tall(g, true), steps(B.made.tallMaking(g, true)).c, 'tall group ' + g + ' close in'); }
  assert.ok(verts > 20000, 'vertices compared: ' + verts);
});

test('real buildings in steps: a shape dropped half made changes nothing in the one made after it, nor in its neighbours', () => {
  const A = make(), B = make(), sq = squares(A.made, A.proj).slice(0, 6);
  for (const [i, j] of sq) { const it = B.made.making(i, j); for (let k = 0; k < 40; k++) if (it.next().done) break; }   // (40 steps of each, then left)
  for (const [i, j] of sq.slice().reverse()) same(A.made.chunk(i, j), steps(B.made.making(i, j)).c, 'square ' + i + ',' + j + ' after one dropped');
});

test('real buildings in steps: with the plain look and with no detail, as in one piece', () => {
  for (const search of ['?m3d-look=0', '?m3d-detail=0']) { const A = make(search), B = make(search), sq = squares(A.made, A.proj).slice(0, 3); for (const [i, j] of sq) same(A.made.chunk(i, j), steps(B.made.making(i, j)).c, search + ' square ' + i + ',' + j); }
});
