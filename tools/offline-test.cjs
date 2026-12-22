'use strict';
// The service worker's routing decisions (sw.js), as pure functions: which requests it answers, the name a response is saved
// under, and the files it saves at install. The site is served from a sub-path (GitHub Pages: /7x7/).
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { test } = require('node:test');
const SITE = 'https://example.github.io/7x7/';
global.self = { registration: { scope: SITE }, addEventListener() {} };
const { route, keyOf, coreOf } = require('../sw.js');

test('other hosts are never handled', () => {
  for (const u of ['https://sbs-log-default-rtdb.firebaseio.com/logs/abc.json', 'https://photos.someone.workers.dev/p/1.jpg', 'https://photon.komoot.io/api/?q=mission',
    'https://tiles.openfreemap.org/planet', 'https://fonts.googleapis.com/css2?family=Figtree', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js'])
    for (const mode of ['navigate', 'cors', 'no-cors']) assert.equal(route(u, 'GET', mode), null, u + ' ' + mode);
});

test('the page and the app\'s own files are handled; the rest of the site is not', () => {
  assert.equal(route(SITE, 'GET', 'navigate'), 'page');
  assert.equal(route(SITE + 'index.html', 'GET', 'navigate'), 'page');
  assert.equal(route(SITE + '?log=SECRETKEY#spot--s1', 'GET', 'navigate'), 'page');
  assert.equal(route(SITE + 'proto/x.html', 'GET', 'navigate'), null);
  assert.equal(route(SITE + 'js/app.js?v=shield1', 'GET', 'no-cors'), 'own');
  assert.equal(route(SITE + 'css/app.css', 'GET', 'no-cors'), 'own');
  assert.equal(route(SITE + 'vendor/maplibre-gl.js', 'GET', 'no-cors'), 'own');
  assert.equal(route(SITE + 'js/map3d/land.js', 'GET', 'no-cors'), null, 'the 3D map: network only');
  assert.equal(route(SITE + 'sw.js', 'GET', 'no-cors'), null, 'the worker itself is never served from its cache');
  assert.equal(route(SITE + 'js/app.js', 'POST', 'cors'), null);
  assert.equal(route('https://example.github.io/other/app.js', 'GET', 'no-cors'), null, 'outside the scope');
  assert.equal(route(SITE + 'data/x.json?log=SECRETKEY', 'GET', 'cors'), null, 'a file request with the key is never handled');
});

test('nothing is saved under a name with the key in it', () => {
  assert.equal(keyOf(SITE + '?log=SECRETKEY', 'page'), SITE);
  assert.equal(keyOf(SITE + 'index.html?log=SECRETKEY&sw=1', 'page'), SITE);
  assert.equal(keyOf(SITE + 'js/app.js?v=shield1', 'own'), SITE + 'js/app.js?v=shield1'); // a file under its whole address: a newer ?v= is never answered with the older copy
});

test('install saves the page\'s own scripts and styles, not the 3D map or other hosts', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), core = coreOf(html);
  assert.equal(core[0], SITE);
  for (const f of ['css/app.css', 'js/app.js?v=shield1', 'js/sky.js', 'js/offline.js', 'data/geo.js', 'js/map3d.js', 'manifest.webmanifest', 'icons/icon-180.png'])
    assert.ok(core.some(u => u.split('?')[0] === SITE + f.split('?')[0]), f);
  assert.ok(!core.some(u => u.includes('/js/map3d/')), 'no 3D map files');
  assert.ok(core.every(u => u.startsWith(SITE)), 'same origin and scope only');
  assert.ok(!core.some(u => u.endsWith('/sw.js')));
});
