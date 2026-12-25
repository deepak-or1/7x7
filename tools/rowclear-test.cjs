'use strict';
// The lists of js/map3d/rowdata.js that say which of the records' boxes the 3D map leaves out or draws as something else (clear, held, ladies, civic):
// every place in them is a box of its chunk, no box is in two, and tools/rows3d.js cleared, asked again from the repository's own files, gives the same lists.
// No records folder and no network: rowRuns unpacks the boxes from rowdata.js itself.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('fs'), path = require('path'), vm = require('vm');
const { cleared, listed } = require('./rows3d.js');

const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const win = { M3D: { hx: () => 1.25 }, Worker: true }, ctx = vm.createContext({ window: win, location: { search: '' }, URLSearchParams });
for (const f of ['data/geo.js', 'js/geom.js', 'js/map3d/avenues.js', 'js/map3d/garden.js', 'js/map3d/rowdata.js', 'js/map3d/fabric.js', 'js/map3d/parkdata.js']) vm.runInContext(read(f), ctx, { filename: f });
const data = win.M3D.rowData, NAMES = ['clear', 'held', 'ladies', 'civic'], placesOf = (name, l) => name === 'civic' ? l.filter((_, i) => i % 2 === 0) : l;

test('every place in the lists is a box of its chunk, in one list only', () => {
  const seen = new Set(); let n = 0;
  for (const name of NAMES) for (const [k, l] of Object.entries(data[name])) {
    assert.ok(data.at[k] !== undefined, `${name}: chunk ${k} has no boxes`);
    const count = win.M3D.fabric.rowRuns(Math.floor(k / 65536), k % 65536).length;
    if (name === 'civic') { assert.equal(l.length % 2, 0, `civic ${k}: a box and its look, in turn`); for (let i = 1; i < l.length; i += 2) assert.ok(Number.isInteger(l[i]) && l[i] >= 0 && l[i] < 9, `civic ${k}: look ${l[i]}`); }
    for (const i of placesOf(name, l)) { assert.ok(Number.isInteger(i) && i >= 0 && i < count, `${name} ${k}: place ${i} of ${count}`); assert.ok(!seen.has(k + ':' + i), `${k}:${i} is in two lists`); seen.add(k + ':' + i); n++; }
  }
  assert.ok(n > 200, `only ${n} places`);
});

test('the lists are what tools/rows3d.js makes of the files in the repository', () => {
  const { out } = cleared(win);
  for (const name of NAMES) assert.deepEqual(JSON.parse(JSON.stringify(data[name])), out[name], `${name}: run tools/rows3d.js again (js/map3d/rowdata.js, parkdata.js and the rules in cleared have moved apart)`);
  assert.ok(read('js/map3d/rowdata.js').endsWith(listed(out)), 'the last lines of rowdata.js');
});
