'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');

function inputs(usage) {
  const [source, output, ...extra] = process.argv.slice(2);
  if (!source || extra.length) throw Error('Usage: node tools/garden3d/' + usage + ' <centerlines.json> [asset-directory]');
  return { source, output: output ? path.resolve(output) : path.join(root, 'js/map3d') };
}

// Use the app's projection and data directly. The layout check also loads fabric.js.
function loadMap() {
  const window = { M3D: { hx: () => 2.5 }, Worker: true };
  const context = vm.createContext({ window, location: { search: '' }, URLSearchParams, atob });
  const load = file => {
    const filename = path.resolve(root, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  };
  load('data/geo.js');
  load('js/geom.js');
  return { window, load };
}

function loadRoads(source, proj) {
  const rows = JSON.parse(fs.readFileSync(source, 'utf8'));
  if (!Array.isArray(rows)) throw Error('Expected a DataSF JSON array of centerline records');
  const roads = [];
  for (const { active, cnn, streetname, classcode, layer, line } of rows) {
    const type = Number(classcode);
    if (active !== true || layer !== 'STREETS' || ![2, 3, 4, 5].includes(type) || line?.type !== 'LineString') continue;
    const id = Number(cnn), points = line.coordinates;
    if (!Number.isSafeInteger(id) || id <= 0 || !Array.isArray(points) || points.length < 2 ||
        points.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) {
      throw Error('Invalid centerline ' + cnn);
    }
    roads.push({ cnn: id, name: streetname, type, line: points.map(proj) });
  }
  if (!roads.length) throw Error('No active STREETS centerlines in classes 2–5');
  // Process the local streets first, then the major roads, keeping numeric CNN order within each group.
  roads.sort((a, b) => Number(a.type === 2) - Number(b.type === 2) || a.cnn - b.cnn);
  return roads;
}

module.exports = { inputs, loadMap, loadRoads };
