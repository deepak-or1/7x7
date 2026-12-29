// The glow of the night (js/map3d/glow.js) and its switch: ?m3d-glow=old leaves every shader as it was; so does a map without the night it belongs to; no part of it has an amount in Las Vegas, by day or under a lens; the picture's alpha tells
// a source from a wall, from a wet street, from water; the piers' light ends at the deck's edge; the halo stays when the last stage is given up.
//   node --test tools/glow-test.cjs
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const load = (search = '', files = ['glow', 'far']) => { const window = {}; class Image { set src(v) {} } for (const f of files) new Function('window', 'location', 'Image', 'console', read('js/map3d/' + f + '.js'))(window, { search }, Image, console); return window.M3D; };
const map = read('js/map3d.js'), post = read('js/map3d/post.js');

test('?m3d-glow=old, or a night that is not this one: nothing of it; c is a quieter set of the same; no other letter is one', () => {
  for (const s of ['?m3d-glow=old', '?map=3d&m3d-glow=old&x=1', '?m3d-night=old', '?m3d-night=2', '?m3d-look=0', '?m3d-ground=old', '?m3d-parks=off']) assert.equal(load(s).glow, null, s);
  const a = load().glow.K, c = load('?m3d-glow=c').glow.K; for (const k in a) assert.ok(c[k] < a[k], k); for (const s of ['?m3d-glow=d', '?m3d-glow=1', '?m3d-glow=older']) assert.deepEqual(load(s).glow.K, a, s);
});

test('with ?m3d-glow=old every shader piece of js/map3d/far.js is the one it is without the file, with the skipped steps and without them', () => {
  for (const f of ['', '&m3d-fast=old']) { const old = load('?m3d-glow=old' + f).far, none = load('?x' + f, ['far']).far, now = load('?x' + f).far; let n = 0; for (const k in none) if (typeof none[k] === 'string') { assert.equal(old[k], none[k], k); if (now[k] !== none[k]) n++; } assert.ok(n >= 3, 'and with the glow some differ'); assert.ok(!Object.values(old).some(v => typeof v === 'string' && /m3dGlu|m3dGs|m3dWs|m3dHeat/.test(v))); }
});

test('none of it by day, in Las Vegas or under a lens; the rain reaches it by night alone', () => {
  const M = load(), s = o => Object.assign({ dark: true, bay: true, plain: false, tw: 1, rain: 0, px: 0.001, d: 9, still: true }, o); M.far.step(s({ rain: 0.8 }), 16); assert.equal(M.far.F.w, 1); assert.equal(M.glow.U.x, 0.8);
  for (const o of [{ dark: false, rain: 1 }, { bay: false }, { plain: true }]) { M.far.step(s(o), 16); assert.equal(M.far.F.w, 0); } M.far.step(s({ dark: false, rain: 1 }), 16); assert.equal(M.glow.U.x, 0); assert.equal(M.glow.U.y, 0, 'no marks until the stage draws');
  assert.match(post, /const night = \(\) => GW && K\.glow > 0 && M3D\.far \? PT\.state\.x \* M3D\.far\.F\.w : 0;/);
});

test('the marks in the alpha: each kind of thing has a range of its own, as js/map3d/glow.js MARK writes them and LAMPS and STREAKS read them, also in 8 bits', () => {
  const G = load().glow, m = /1\.0 - m3dGlu\.y \* mix\(([\d.]+) - ([\d.]+) \* clamp\(m3dGs, 0\.0, 1\.0\), ([\d.]+), m3dWs\)/.exec(G.MARK).slice(1).map(Number), a = (gs, ws) => Math.round(255 * (1 - (m[0] - m[1] * gs) * (1 - ws) - m[2] * ws)) / 255;
  const src = v => v < 0.35 ? 1 : Math.max(0, Math.min(1, (v - 0.9) * 10)), sm = (e, f, x) => { const t = Math.max(0, Math.min(1, (x - e) / (f - e))); return t * t * (3 - 2 * t); }, street = v => sm(0.42, 0.60, v) * (1 - sm(0.64, 0.84, v));
  assert.ok(G.LAMPS.includes('t.a < 0.35 ? 1.0 : clamp((t.a - 0.9) * 10.0, 0.0, 1.0)') && G.STREAKS.includes('smoothstep(0.42, 0.60, a4) * (1.0 - smoothstep(0.64, 0.84, a4))'), 'the numbers here are theirs');
  assert.ok(src(a(0, 0)) < 0.02, 'a wall is no source'); assert.ok(src(a(1, 0)) > 0.6 && src(a(1, 0)) < 0.74, 'a window is, and never of the wide halo'); assert.ok(src(1) > 0.999); assert.equal(src(a(0, 1)), 0); assert.ok(street(a(0, 1)) > 0.999); assert.equal(street(a(0, 0)), 0); assert.equal(street(0), 0); assert.ok(src(a(0, 0) + 0.1) > 0.98, 'a lamp before a wall is one');
});

test('a light never reaches white, and what is bright stays the colour it is', () => {
  const G = load().glow, c = Number(/\* \(([\d.]+) \* \(1\.0 - exp\(-1\.6 \* i\)\)\)/.exec(G.COMMON)[1]); assert.ok(c <= 0.95); const [a, b, d] = /\? c \* \(\(([\d.]+) \+ ([\d.]+) \* \(1\.0 - exp\(\([\d.]+ - m\) \/ ([\d.]+)\)\)\) \/ m\) : c/.exec(G.HALO).slice(1).map(Number); assert.ok(a + b <= 0.98 && b === d, 'under 250 of 255, and no step where it begins');
});

test('the light on a deck: a square under each lamp, level with the deck, and told where the edge is', () => {
  const G = load().glow, seen = {}; class Attr { constructor(a, n) { this.array = a; this.n = n; } } const THREE = { BufferAttribute: Attr, BufferGeometry: class { setAttribute(k, v) { seen[k] = v.array; } setIndex(i) { seen.index = i.array; } computeBoundingSphere() {} }, ShaderMaterial: class { constructor(o) { Object.assign(this, o); } }, Mesh: class { constructor(g, m) { this.material = m; } }, DoubleSide: 2, AdditiveBlending: 2 };
  const m = G.pools(THREE, [[10, 0.5, 20, 1, -1, 1, 0, 0.02, 9, 0.03], [0, 0.4, 0, 1, 3, 0, 1, 0.03, 0.05, 0.04]], {}, {}); assert.equal(seen.position.length, 24); assert.equal(seen.index.length, 12); assert.ok(m.material.transparent && !m.material.depthWrite);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(seen.position[i * 3 + 1] - 0.4722) < 1e-5); const w = seen.position[3] - seen.position[0]; assert.ok(w > 0.1 && w < 0.5, 'a few tens of metres across at most'); assert.ok(Math.abs(seen.aQ[2] * w / 2 - 0.02) < 1e-5, 'the edge, in its own measure');
});

test('wired in: the file before the night it belongs to; the halo in the frame without the stage too, from pictures freeing the stage does not take; the build is named', () => {
  const page = read('index.html'); assert.ok(page.indexOf('src="js/map3d/glow.js"') > 0 && page.indexOf('src="js/map3d/glow.js"') < page.indexOf('src="js/map3d/far.js"'));
  assert.ok(post.includes('plain(scene, camera, ok ? hk : 0, fair, g)')); assert.ok(/copyG\.uniforms\.tC\.value = pic; pass\(copyG, null\)/.test(post)); const free = /function free\(\) \{[^\n]*/.exec(post) || /free = \(\) =>[^\n]*/.exec(post); assert.ok(free && !free[0].includes('HN'), 'free leaves the halo\'s pictures'); assert.ok(/dispose\(\) \{ free\(\); freePlain\(\); freeHalo\(\);/.test(post));
  assert.ok(map.startsWith("window.SBS_COMMIT = window.SBS_COMMIT || '3d 2026-12-29 night glow'"));
});
