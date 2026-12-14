'use strict';
const fs = require('node:fs');
const path = require('node:path');

const { inputs, loadMap, loadRoads } = require('./source.cjs');
const buildAvenues = require('./avenues.cjs');
const buildLots = require('./lots.cjs');
const buildPavement = require('./pavement.cjs');

const { source, output } = inputs('build.cjs');
const { window, load } = loadMap();
load('js/map3d/buildings.js');
const roads = loadRoads(source, window.Geom.proj);
const avenues = buildAvenues(window, roads);
const { garden, worker, lotCount } = buildLots(window, roads, avenues);
const pavement = buildPavement(window);
const assets = {
  'avenues.js': 'window.M3D.avenues=' + JSON.stringify(avenues) + ';\n',
  'garden.js': 'window.M3D.garden=' + JSON.stringify(garden) + ';\n',
  'garden-worker.js': worker,
  'pavement.deflate': pavement
};

fs.mkdirSync(output, { recursive: true });
for (const [name, data] of Object.entries(assets)) {
  fs.writeFileSync(path.join(output, name), data);
  console.log(name + ' (' + Buffer.byteLength(data) + ' bytes)');
}
console.log(roads.length + ' centerlines, ' + avenues.quads.length + ' western blocks, ' + lotCount + ' frontage lots');
