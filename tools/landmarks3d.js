#!/usr/bin/env node
// Makes js/map3d/lmfacts.js: what the 3D map knows of a landmark before its model is made (js/map3d.js, "the landmarks' models, made on arrival").
//
//   node tools/landmarks3d.js            writes the file
//   node tools/landmarks3d.js --check    says whether it still holds, and writes nothing (exit code 1: it does not)
//
// Run it after any change to a landmark's model, its place or its size (js/map3d/models.js, icons-*.js, chinatown.js), or to the ground under one that lies on it (relief.js, terrain.js). It opens the map with every model made at
// once (?m3d-lmlate=old) in headless Chrome, through tools/shot.js, and asks each for its size (js/map3d.js landmarkFacts). three.js comes from its CDN, as on the page; nothing else is asked of the network. A table that does not hold does no
// lasting harm: the map says so in the console, and makes what stands round that landmark again (arFit).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), file = path.join(root, 'js/map3d/lmfacts.js'), check = process.argv.includes('--check');
const HEAD = `// The space each landmark of the 3D map takes up, known before its model is made (js/map3d.js, "the landmarks' models, made on arrival"). Made by tools/landmarks3d.js: run it again after a change to a model, never edit this.
// By id: box, the model's bounds from its point (west, foot, north, east, top, south, in map units, at the size it is built); foot, for one the houses' rows come up to, the bounds of what of it stands higher than a man (west, north, east,
// south); r, how far others keep clear of it, where its own file says so; rows, plan: what its building says of the ground it clears (M3D.lmRows, lmPlan); amid: 1 where tall real buildings stand round it (js/map3d.js LM_AMID)
`;
const tidy = f => { const n = a => a.map(v => +Math.fround(v).toPrecision(9)), o = { box: n(f.box) }; if (f.foot) o.foot = n(f.foot); for (const k of ['r', 'rows', 'plan']) if (f[k]) o[k] = f[k]; if (f.amid != null) o.amid = +f.amid; return o; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'landmarks3d-'));
try {
  const setup = "const t0 = performance.now(), m = () => window.__sbs && __sbs.map; for (;;) { await new Promise(r => setTimeout(r, 400)); const M = m(); if (M && M.is3d && M.stats(true).ready && M.stats(true).real.on && M.landmarks.length) { const l = M.landmarkFacts; if (l.filter(f => f.amid != null).length > l.length / 2) return l; } if (performance.now() - t0 > 60000) return null; }";
  fs.writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify({ scenes: [{ name: 'facts', url: '/?map=3d&m3d-lmlate=old', device: 'phone', themes: ['light'], setup }] }));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'shot.js'), '--scenes', path.join(dir, 'scenes.json'), '--out', dir, '--root', root], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const line = (r.stdout || '').split('\n').find(l => l.startsWith('  setup → ')), list = line && JSON.parse(line.slice(10)); if (!list || list.length < 50) throw new Error('the map did not answer: ' + (r.stderr || r.stdout || '').slice(-600));
  const text = HEAD + 'window.M3D = window.M3D || {};\nwindow.M3D.lmFacts = {\n' + list.map(f => '  ' + JSON.stringify(f.id) + ': ' + JSON.stringify(tidy(f))).join(',\n') + '\n};\n';
  if (check) { const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text; console.log(same ? 'js/map3d/lmfacts.js holds: ' + list.length + ' landmarks' : 'js/map3d/lmfacts.js does not hold: run node tools/landmarks3d.js'); process.exitCode = same ? 0 : 1; }
  else { fs.writeFileSync(file, text); console.log('js/map3d/lmfacts.js: ' + list.length + ' landmarks, ' + (text.length / 1024).toFixed(1) + ' KB'); }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
