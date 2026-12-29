#!/usr/bin/env node
// Build steps for Seven by Seven. No bundler: this merges the sub-area JSON files into data/subareas.js
// and writes dist/artifact.html, the single-file page used for the Claude artifact (CSS and JS inlined,
// no document wrapper, because the artifact host wraps the page itself).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// 1. sub-areas
const merged = {};
for (const f of ['data/subareas_sf.json', 'data/subareas_bay.json', 'data/subareas_south.json', 'data/subareas_eastbay.json', 'data/subareas_north.json', 'data/subareas_vegas.json']) {
  if (!fs.existsSync(path.join(root, f))) { console.warn('missing', f); continue; }
  Object.assign(merged, JSON.parse(read(f)));
}
const n = Object.values(merged).reduce((s, a) => s + a.length, 0);
fs.writeFileSync(path.join(root, 'data/subareas.js'), '// Sections inside each place: a seed point (lon, lat) plus a line. The map cuts the place polygon into\n// Voronoi cells around these seeds. Source files: data/subareas_{sf,bay,south,eastbay,north,vegas}.json; build with node tools/build.js\nwindow.SUBAREAS = ' + JSON.stringify(merged) + ';\n');
console.log(`subareas.js: ${Object.keys(merged).length} places, ${n} sections`);

// 2. the artifact page
let html = read('index.html');
// the fonts: a single file has nothing beside it to load, so the artifact takes the same two families from Google Fonts in place of the
// app's own files (vendor/fonts/), rather than carrying them inside it (about 140 KB more)
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=Figtree:wght@400;500;600;700&display=swap">`;
const swap = (s, re, to) => { if (!re.test(s)) throw new Error('build: no match for ' + re); return s.replace(re, () => to); }; // a missed match would ship links to files the artifact does not have
const css = swap(read('css/app.css'), /\/\* The two typefaces,[\s\S]*?\/\* end fonts \*\/\n/, '');
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
let body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('</body>'));
let top = swap(head, /(?:<link rel="preload" href="vendor\/fonts\/[^>]*>\s*)+/, FONTS + '\n')
  .replace(/<meta charset="utf-8">\s*/i, '')
  .replace(/<meta name="viewport"[^>]*>\s*/i, '')
  .replace(/<link rel="stylesheet" href="css\/app.css">/, () => '<style>\n' + css + '\n</style>');
// the <title> first, then the viewport-fit promise (the page keeps max(16px, safe-area) side gutters in its panel)
const inline = (m, src) => '<script>\n' + read(src.split('?')[0]).replace(/<\/script/gi, '<\\/script') + '\n</script>'; // a script file, written into the page
top = top.replace(/<script src="([^"]+)"><\/script>/g, inline); // (js/sky.js: read in the head, before the first paint's theme)
top = top.replace(/\s*<title>Seven by Seven<\/title>\s*/, '');
top = '<title>Seven by Seven</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n' + top.trim();
// the artifact keeps the flat map: the 3D map (beta) loads three.js from a CDN and its own files from beside the page, and a
// single file has neither (js/app.js makes the flat map when window.MapView3D is not there)
body = body.replace(/<script data-map3d>[\s\S]*?<\/script>\s*/, '').replace(/<script src="js\/(?:map3d|guard3d)\.js"><\/script>\s*/g, '');
body = body.replace(/<script src="([^"]+)"><\/script>/g, inline);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = top + '\n' + body.trim() + '\n';
fs.writeFileSync(path.join(root, 'dist/artifact.html'), out);
console.log(`dist/artifact.html: ${(out.length / 1024).toFixed(0)} KB`);
