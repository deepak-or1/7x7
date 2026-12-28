// The night and the day from afar (js/map3d/far.js), its picture of the city's lights (tools/citylight3d.js) and its two switches: each puts back its own piece alone; the picture failing leaves a night to look at and the day as it was;
// neither piece is there under a lens or in Las Vegas; neighbours have tints of their own.
//   node --test tools/far-test.cjs
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), zlib = require('zlib'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), src = read('js/map3d/far.js');
const light = require('./citylight3d.js');

function load(search = '') { const imgs = [], warned = [], window = {}; class Image { set src(v) { this.url = v; imgs.push(this); } } new Function('window', 'location', 'Image', 'console', src)(window, { search }, Image, { warn: m => warned.push(m) });
  const far = window.M3D.far, THREE = { Texture: class {}, LinearFilter: 1, LinearMipmapLinearFilter: 2 }, s = (o = {}) => Object.assign({ dark: true, bay: true, plain: false, tw: 1, dawn: false, rain: 0, px: 0.001, d: 126, still: false }, o); return { far, imgs, warned, THREE, s, run: (o, n = 40) => { let on = true; for (let i = 0; i < n; i++) on = far.step(s(o), 16); return on; } }; }
const NIGHT = ['NIGHTF', 'WIN', 'DOME', 'SKY'], DAY = ['DAYF', 'HAZE'];

test('?m3d-night=old takes the night away and leaves the far day; ?m3d-far=old the other way round; both leave nothing', () => {
  const all = load().far; for (const k of [...NIGHT, ...DAY]) assert.ok(all[k].length > 60, k); assert.ok(all.N && all.D);
  const day = load('?map=3d&m3d-night=old').far; assert.ok(!day.N && day.D); for (const k of NIGHT) assert.equal(day[k], '', k); for (const k of DAY) assert.equal(day[k], all[k], k); assert.equal(day.NROAD('a', 'b', 'c', 'd'), ''); assert.ok(!day.GROUND.includes('m3dFv.w') && all.GROUND.includes(day.GROUND));
  const night = load('?m3d-far=old&map=3d').far; assert.ok(night.N && !night.D); for (const k of DAY) assert.equal(night[k], '', k); for (const k of NIGHT) assert.equal(night[k], all[k], k); assert.ok(!night.GROUND.includes('m3dFw.z') && all.GROUND.includes(night.GROUND));
  assert.equal(load('?m3d-night=old&m3d-far=old').far, null); assert.equal(load('?m3d-look=0').far, null);
  for (const v of ['0', '1', '2', '3']) assert.equal(load('?m3d-night=' + v).far.N, false, 'the older nights are compared as they were'); assert.ok(load('?m3d-nightmid=0&m3d-farther=old').far.N);
});

test('a switched-off piece has no amount either: no night with ?m3d-night=old, no far day with ?m3d-far=old', () => {
  const a = load('?m3d-night=old'); a.far.texture(a.THREE); a.imgs[0].onload(); a.run({}); assert.equal(a.far.F.w, 0); a.run({ dark: false }); assert.equal(a.far.W.z, 1);
  const b = load('?m3d-far=old'); b.far.texture(b.THREE); b.imgs[0].onload(); b.run({ dark: false }); assert.equal(b.far.W.z, 0); b.run({}); assert.equal(b.far.F.w, 1);
});

test('the picture never comes: the night is drawn without it, the far day stays as it was, nothing is thrown or kept awake', () => {
  const w = load(); const t = w.far.texture(w.THREE); assert.equal(w.far.texture(w.THREE), t, 'asked for once'); assert.equal(w.imgs.length, 1); assert.equal(w.imgs[0].url, 'js/map3d/citylight.png'); assert.ok(fs.existsSync(path.join(root, w.imgs[0].url)));
  let asked = 0; w.far.redraw = () => asked++; w.imgs[0].onerror(); assert.equal(w.warned.length, 1); assert.equal(w.run({}), false, 'at rest'); assert.equal(asked, 0); assert.equal(w.far.F.z, 0); assert.equal(w.far.F.w, 1); w.run({ dark: false }); assert.equal(w.far.W.z, 0);
  assert.match(w.far.COMMON, /texture2D\(m3dCl, u\)\.rgb \* k; if \(k < 0\.99\)/, 'without it the lights go by the rough guess of the town');
});

test('the picture comes late: a frame is asked for, it is eased in, and the map rests again', () => {
  const w = load(); let asked = 0; w.far.texture(w.THREE); w.far.redraw = () => asked++; w.far.step(w.s({ dark: false }), 16); w.imgs[0].onload(); assert.equal(asked, 1); let last = 0, n = 0; while (w.far.step(w.s({ dark: false }), 16)) { assert.ok(w.far.W.z >= last && w.far.W.z - last < 0.1); last = w.far.W.z; assert.ok(++n < 60); } assert.equal(w.far.W.z, 1);
  const r = load(); r.far.texture(r.THREE); r.far.step(r.s({ still: true }), 16); r.imgs[0].onload(); assert.equal(r.far.step(r.s({ still: true, dark: false }), 16), false); assert.equal(r.far.W.z, 1, 'at once under reduced motion');
});

test('a lens, a filter or the quiz brings the older pictures back smoothly; Las Vegas never has these', () => {
  const w = load(); w.far.texture(w.THREE); w.imgs[0].onload(); w.run({}); let last = 1, n = 0; while (w.far.step(w.s({ plain: true }), 16)) { assert.ok(w.far.F.w <= last && last - w.far.F.w < 0.12); last = w.far.F.w; assert.ok(++n < 60); } assert.equal(w.far.F.w, 0); assert.ok(n > 8); w.run({ plain: true, dark: false }); assert.equal(w.far.W.z, 0);
  w.run({}); for (const dark of [true, false]) { w.far.step(w.s({ bay: false, dark }), 16); assert.equal(w.far.F.w, 0); assert.equal(w.far.W.z, 0); } w.far.step(w.s(), 16); assert.equal(w.far.F.w, 1, 'back at once, with the cut');
});

test('dusk and dawn: the lamps and windows come up with the dark, evenly, and never go out', () => {
  const w = load(); for (const dawn of [false, true]) { let was = null; for (let tw = 0; tw <= 1.0001; tw += 0.05) { w.far.step(w.s({ tw, dawn }), 16); const v = [w.far.W.x, w.far.W.y]; assert.ok(v.every(q => q >= 0.39 && q <= 1)); if (was) v.forEach((q, i) => assert.ok(q >= was[i] - 1e-9 && q - was[i] < 0.04)); was = v; } assert.deepEqual(was.map(q => +q.toFixed(6)), [1, 1]); }
  w.far.step(w.s({ dark: false, tw: 0 }), 16); assert.equal(w.far.F.w, 0);
});

test('by day the sea is as blue as the weather allows: all of it under a clear sky, little under cloud, rain or fog, half at the golden hour', () => {
  const w = load(), at = o => { w.far.step(w.s(Object.assign({ dark: false }, o)), 16); return w.far.W.w; }; assert.equal(at({ cloud: 0, rain: 0, fog: 0, gold: 0 }), 1); assert.ok(at({ cloud: 1 }) < 0.2 && at({ rain: 1, cloud: 1 }) < 0.2 && at({ fog: 1 }) < 0.5); assert.equal(at({ gold: 1 }), 0.5); assert.ok(at({ cloud: 0.5 }) > at({ cloud: 0.8 }));
});

test('by night neighbours of San Francisco have tints of their own', () => {
  const w = load(); w.run({}); const win = {}; new Function('window', read('data/geo.js'))(win); new Function('window', read('data/info.js'))(win); const css = read('css/app.css'), dark = css.slice(css.lastIndexOf('--v-fog: #')), of = n => { const h = new RegExp('--' + win.VIBES[win.INFO[n].vibe].cls + ': #(\\w{6})').exec(dark)[1]; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const H = win.GEO.hoods, T = w.far.TURN; for (const n in T) assert.ok(H.some(h => h.name === n && h.region === 'sf'), n); const d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])); let pairs = 0;
  for (const h of H) if (T[h.name]) for (const o of h.adj || []) if (T[o] && o > h.name) { pairs++; assert.ok(d(w.far.turn(h.name, of(h.name)), w.far.turn(o, of(o))) > 16, `${h.name} and ${o}: ${d(w.far.turn(h.name, of(h.name)), w.far.turn(o, of(o))).toFixed(0)}`); }
  assert.ok(pairs > 40, pairs + ' pairs'); const c = of('Mission'); w.run({ plain: true }); assert.equal(w.far.turn('Mission', c), c, 'under a lens the colour is the data'); w.run({}); assert.equal(w.far.turn('Oakland', c), c);
});

test('the pieces of shader are whole, and hold what they are put beside', () => {
  const all = load().far; for (const k of [...NIGHT, ...DAY, 'COMMON', 'GROUND', 'WATER']) { const t = all[k].replace(/\/\/.*$/gm, ''); for (const [a, b] of ['()', '{}', '[]']) assert.equal(t.split(a).length, t.split(b).length, k + ' ' + a + b); assert.ok(!/undefined|NaN|\[object/.test(t), k); }
  assert.ok(read('index.html').indexOf('js/map3d/far.js') < read('index.html').indexOf('js/map3d/paint.js') && read('index.html').includes('js/map3d/far.js'));
});

test('the picture is the one its two files give (else: node tools/citylight3d.js)', () => {
  const b = fs.readFileSync(path.join(root, 'js/map3d/citylight.png')), idat = []; for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const px = light.picture(light.streets(read('js/map3d/garden-worker.js')), light.buildings()), again = light.png(px, light.N, light.N), raw = f => zlib.inflateSync(f); assert.ok(raw(Buffer.concat(idat)).equals(raw(again.subarray(41, again.length - 16))));
});
