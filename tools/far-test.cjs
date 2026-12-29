// The night and the day from afar (js/map3d/far.js), its picture of the city's lights (tools/citylight3d.js) and its two switches: each puts back its own piece alone; the picture failing leaves a night to look at and the day as it was;
// neither piece is there under a lens or in Las Vegas; neighbours have tints of their own. And the map's own lines that drive it, cut out of js/map3d.js and run: one step a frame, before the places are painted; no amount goes by
// how finely the screen draws; the light goes with it; index.html asks for the picture only where it is drawn from.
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

test('a step back in time (a few ms, as a touch wakes the map) moves nothing that has come to rest, and nothing the wrong way', () => {
  const w = load(); w.far.texture(w.THREE); w.imgs[0].onload(); w.run({}); assert.equal(w.far.step(w.s(), -3), false, 'at rest'); assert.equal(w.far.F.w, 1); assert.equal(w.far.F.z, 1);
  w.run({ dark: false }); assert.equal(w.far.step(w.s({ dark: false }), -3), false); assert.equal(w.far.W.z, 1); w.run({ plain: true }); assert.equal(w.far.step(w.s({ plain: true }), -3), false); assert.equal(w.far.F.w, 0);
  w.far.step(w.s(), 100); const at = w.far.F.w; assert.ok(at > 0 && at < 1); assert.equal(w.far.step(w.s(), -12), true, 'still on its way'); assert.equal(w.far.F.w, at);
});

// ---- the map's own lines (js/map3d.js), cut out of the file and run round the real far.js; the scene, the places and three.js are stood in for ----
const map3d = read('js/map3d.js'), cut = (a, b) => { const i = map3d.indexOf(a), j = map3d.indexOf(b, i); assert.ok(i >= 0 && j > i, 'js/map3d.js holds the lines from "' + a.slice(0, 50) + '"'); assert.equal(map3d.indexOf(a, i + 1), -1, 'once: ' + a.slice(0, 50)); return map3d.slice(i, j); };
const WIRE = [cut('    const azMix = ', '\n'), cut('    // js/map3d/far.js\'s night: its moon', '    function applyLook()'), cut('    const alphaOf = [];', '    // ---- names, spots and the quiz\'s pills')].join('\n');
const FARLINE = cut('      if (M3D.far) M3D.far.ratio(', '\n'), MOON = { key: { c: 10, i: 2, az: 350, el: 40 }, hemi: { sky: 1, ground: 1, i: 3 } }, OWN = { key: { c: 20, i: 1, az: 10, el: 50 }, hemi: { sky: 2, ground: 2, i: 1 } };
function wired(search = '') {
  const w = load(search), log = { steps: 0, painted: [] }; if (w.far) { w.far.texture(w.THREE); w.imgs[0].onload(); const step = w.far.step; w.far.step = (s, dt) => { log.steps++; return step(s, dt); }; }
  class Color { set(v) { this.v = v; return this; } copy(c) { this.v = c.v; return this; } lerp(c, t) { this.v += (c.v - this.v) * t; return this; } } const light = () => ({ color: new Color(), groundColor: new Color(), intensity: 0 });
  const env = { far: w.far, log, old: /m3d-fast=old/.test(search), THREE: { Color }, hemi: light(), key: light(), waterU: { uSunC: { value: new Color() } } };
  const m = new Function('env', `'use strict'; const CUT = !env.old, { far, log, THREE, hemi, key, waterU } = env, M3D = { far }, FOV = 30, H = 0, RM = { matches: false }, lerp = (a, b, t) => a + (b - a) * t, streetReady = () => {}, planeAt = () => [0, 0], HOODS = [{ region: 'sf' }, { region: 'sf' }], BB = [[-1, -1, 1, 1], [-1, -1, 1, 1]], farA = [1], subF = [], subFactor = () => 0, flagNow = [0, 0], alphaNow = [1, 1], tiles = [1, 1], tileCol = {}, o = {};
    let size = 874, pr = 2, dpr = 3, C = { d: 126 }, W = 402, area = { id: 'bay' }, dark = true, quiz = null, pkLens = false, pkMood = false, skyS = null, LK = { own: null }, paintAll = false, needs = false, EVa = null, viewBB = null, userMoved = false, region = 'all', sel = -1, hover = -1, press = -1;
    const prS = () => pr, sendPart = () => {}, paintTile = i => { if (i === 0) log.painted.push(far ? far.F.w : 0); };
    ${WIRE.replace(/\bH\b/g, 'size')}
    return { frame(dt = 16) { needs = false; const on = prepare(dt); ${FARLINE.trim()} return on; }, farSun: () => farSun(LK), RM, o, get needs() { return needs; }, get mood() { return pkMood; },
      set(v) { ({ dark = dark, size = size, pr = pr, dpr = dpr, LK = LK, area = area, quiz = quiz, pkLens = pkLens } = v); if (v.d) C = { d: v.d }; if (v.look) paintAll = true; if ('alphaFor' in v) o.alphaFor = v.alphaFor; } }; `)(env);
  return Object.assign(m, { w, far: w.far, log, env, settle(n = 40) { for (let i = 0; i < n; i++) m.frame(); log.painted.length = 0; log.steps = 0; return m; } });
}

test('each frame of the map takes one step, before the places are painted, and asks for the next while something eases', () => {
  const m = wired(); m.set({ LK: Object.assign({ own: OWN }, MOON) }); m.settle(); for (let i = 1; i <= 5; i++) { assert.equal(m.frame(), false); assert.equal(m.log.steps, i); assert.equal(m.needs, false, 'the map sleeps'); } assert.equal(m.log.painted.length, 0);
  m.set({ pkLens: true }); let n = 0; while (m.frame()) { assert.ok(m.needs); assert.equal(m.log.painted.length, ++n, 'painted with each step of the night'); assert.equal(m.log.painted[n - 1], m.far.F.w, 'in the colours of that very step'); assert.ok(n < 60); } assert.ok(m.needs, 'the last step is drawn too'); assert.equal(m.log.painted.pop(), 0);
  m.set({ dark: false }); m.frame(); m.set({ pkLens: false }); n = 0; while (m.frame()) assert.ok(m.needs && ++n < 60); assert.equal(m.far.W.z, 1); assert.ok(m.needs, 'by day too, where no place is painted'); m.frame(); assert.equal(m.needs, false);
  const d = map3d.slice(map3d.indexOf('    function draw(t, direct) {')); assert.ok(d.indexOf('let anim = prepare(dt)') > 0 && d.indexOf('let anim = prepare(dt)') < d.indexOf('updateScene(t, vx, dt)'), 'draw(): prepare, then the scene'); assert.match(map3d, /prepare\(16\); updateScene\(t0, vx, 16\)/, 'and the speed test the same');
  assert.equal(map3d.split('farStep(').length, 3, 'called in one place');
});

test('a switch that takes effect at once is painted at once: light to dark, Las Vegas and back, a lens or a filter under reduced motion', () => {
  const m = wired(); m.set({ dark: false }); m.settle(); assert.equal(m.far.F.w, 0); m.set({ dark: true, look: true, LK: Object.assign({ own: OWN }, MOON) }); m.frame(); assert.deepEqual(m.log.painted, [1]); assert.equal(m.env.key.intensity, 2, 'and lit');
  m.set({ area: { id: 'vegas' } }); m.settle(); m.set({ area: { id: 'bay' }, look: true }); m.frame(); assert.deepEqual(m.log.painted, [1]);
  m.RM.matches = true; m.settle(); m.set({ pkLens: true }); m.frame(); assert.deepEqual(m.log.painted, [0]); m.set({ pkLens: false }); m.settle(); m.set({ alphaFor: i => i ? 0.2 : 1 }); m.frame(); assert.deepEqual(m.log.painted, [0], 'a filter: in the frame that finds it'); assert.ok(m.mood);
});

test('what comes to nothing is skipped only where the pixels beside it agree, and ?m3d-fast=old skips nothing', () => {
  const now = Object.values(load().far).filter(v => typeof v === 'string').join('\n'), old = Object.values(load('?map=3d&m3d-fast=old').far).filter(v => typeof v === 'string').join('\n'); assert.ok(old.length < now.length);
  for (const v of ['fnd', 'fin', 'rq', 'uq', 'on']) { assert.ok(now.includes(`if (${v} + fwidth(${v}) > 0.0)`), v); assert.ok(!old.includes(`fwidth(${v})`), v); } assert.equal(now.split('if (h < 1.0 - keep) return 0.0;').length, 2); assert.ok(!old.includes('return 0.0; float h2'));
});

test('how strong the look is goes by the distance and the height of the map, never by how finely it is drawn', () => {
  const m = wired(), all = () => JSON.stringify([m.far.F, m.far.W]); for (const dark of [true, false]) { m.set({ dark, pr: 2 }); m.settle(); const at2 = all(); assert.ok(Math.abs(m.far.F.x - 2 * Math.tan(Math.PI / 12) / (874 * 2)) < 1e-12, 'a pixel of ratio 2');
    for (const pr of [3, 1.5, 1]) { m.set({ pr }); m.frame(); assert.equal(all(), at2, 'drawn at ratio ' + pr); assert.equal(m.far.R.x, pr / 2); assert.equal(m.needs, false); } }
  const x = m.far.F.x; m.set({ size: 437 }); m.frame(); assert.ok(Math.abs(m.far.F.x / x - 2) < 1e-9, 'half as high: twice the size');
  // (the screen's own ratio, 2 at most, is what it goes by: a screen of ratio 1 has pixels twice the size, one of 1.5 a third larger, and no ratio a frame is drawn at changes that)
  m.set({ size: 874, dpr: 1, pr: 1 }); m.frame(); assert.ok(Math.abs(m.far.F.x / x - 2) < 1e-9, 'a screen of ratio 1'); assert.equal(m.far.R.x, 1); assert.equal(m.far.R.y, 1, 'its small lights as wide and as bright as on any other'); m.set({ pr: 0.75 }); m.frame(); assert.ok(Math.abs(m.far.F.x / x - 2) < 1e-9, 'drawn less finely'); assert.equal(m.far.R.x, 0.75); assert.equal(m.far.R.y, 0.75);
  m.set({ dpr: 1.5, pr: 1.5 }); m.frame(); assert.equal(m.far.R.y, 1); m.set({ pr: 1.2 }); m.frame(); assert.ok(Math.abs(m.far.R.y - 0.8) < 1e-9, 'drawn less finely than the screen'); m.set({ pr: 1.5 }); m.frame(); assert.ok(Math.abs(m.far.F.x / x - 4 / 3) < 1e-9, 'a screen of ratio 1.5'); m.set({ dpr: 3, pr: 3 }); m.frame(); assert.ok(Math.abs(m.far.F.x / x - 1) < 1e-9, 'a phone of ratio 3 goes by 2'); assert.equal(m.far.R.x, 1.5);
  m.set({ pr: 2 }); m.frame(); assert.deepEqual(m.far.R, { x: 1, y: 1 }); m.set({ pr: 3 }); m.frame(); assert.equal(m.far.R.y, 1); m.set({ pr: 1 }); m.frame(); assert.equal(m.far.R.y, 0.625);
  let rest = Object.values(m.far).filter(v => typeof v === 'string').join('\n').replace('uniform vec2 m3dFp;', ''); for (const [t, n] of [['length(d) * m3dFp.y)) * (m3dFp.y * m3dFp.y)', 1], ['fwidth(gSt) * m3dFp.x;', 1], ['fPx * 0.8 / m3dFp.x + 0.001', 1]]) { assert.equal(rest.split(t).length - 1, n, t); rest = rest.replace(t, ''); } assert.ok(!rest.includes('m3dFp'), 'the real pixel is for the edges only');
});

test('the light goes with the night: the moon, or under a lens the older night\'s light, where it stands and its glint too; with no older light at hand nothing is asked of it', () => {
  const m = wired(); m.set({ LK: Object.assign({ own: OWN }, MOON) }); m.settle(); assert.deepEqual(m.farSun(), MOON.key); m.set({ pkLens: true }); let last = 350; m.frame(); while (m.far.F.w > 0) { const s = m.farSun(), az = s.az < 180 ? s.az + 360 : s.az; assert.ok(az >= last && az <= 370 && s.el >= 40 && s.el <= 50, 'the short way round'); last = az; assert.equal(m.env.waterU.uSunC.value.v, m.env.key.color.v); m.frame(); }
  assert.deepEqual(m.farSun(), OWN.key); assert.equal(m.env.key.color.v, 20); assert.equal(m.env.waterU.uSunC.value.v, 20); assert.equal(m.env.hemi.intensity, 1);
  m.set({ pkLens: false }); m.settle(); m.env.key.intensity = 7; m.set({ area: { id: 'vegas' }, LK: Object.assign({ own: null }, MOON) }); assert.doesNotThrow(() => m.frame()); assert.equal(m.far.F.w, 0); assert.equal(m.env.key.intensity, 7, 'Las Vegas: left alone'); assert.deepEqual(m.farSun(), MOON.key);
  assert.ok(cut('      { const ky = farSun(L), az = ', '\n').includes('el = ky.el'), 'the shadows\' light stands there');
  // it turns in one step, half way, as each turn draws the shadows again; its colours go on easing. ?m3d-fast=old: a little each frame
  const stands = q => { const m = wired(q), at = new Set(), col = new Set(); m.set({ LK: Object.assign({ own: OWN }, MOON) }); m.settle(); m.set({ pkLens: true }); do { m.frame(); at.add(m.farSun().az); col.add(m.env.key.color.v); } while (m.far.F.w > 0); return [at.size, col.size]; }, [a, b] = stands(''), [a0, b0] = stands('?m3d-fast=old'); assert.equal(a, 2); assert.ok(b > 8 && a0 > 8 && b0 === b);
});

test('the page asks ahead for the picture where it is drawn from, and nowhere else', () => {
  const js = /<script data-map3d>\n([\s\S]*?)<\/script>/.exec(read('index.html'))[1], asked = search => { const got = [], put = l => got.push(l.href); new Function('window', 'location', 'document', 'localStorage', 'sessionStorage', js)({}, { search }, { head: { appendChild: put }, createElement: () => ({}), write() {} }, { getItem: () => null }, { getItem: () => null }); return got.map(h => h.split('/').pop()); };
  assert.deepEqual(asked('?map=2d'), []);
  for (const q of ['', '&m3d-night=old', '&m3d-far=old', '&m3d-night=old&m3d-far=old', '&m3d-far=old&x=1&m3d-night=old', '&m3d-night=0&m3d-far=old', '&m3d-night=3', '&m3d-look=0', '&m3d-ground=old', '&m3d-parks=off', '&m3d-nightmid=0&m3d-farther=old', '&m3d-night=older&m3d-far=old'])
    assert.deepEqual(asked('?map=3d' + q), load('?map=3d' + q).far ? ['bank.png', 'citylight.png'] : ['bank.png'], q || 'no switch');
});

test('the pieces of shader are whole, and hold what they are put beside', () => {
  const all = load().far; for (const k of [...NIGHT, ...DAY, 'COMMON', 'GROUND', 'WATER']) { const t = all[k].replace(/\/\/.*$/gm, ''); for (const [a, b] of ['()', '{}', '[]']) assert.equal(t.split(a).length, t.split(b).length, k + ' ' + a + b); assert.ok(!/undefined|NaN|\[object/.test(t), k); }
  assert.ok(read('index.html').indexOf('js/map3d/far.js') < read('index.html').indexOf('js/map3d/paint.js') && read('index.html').includes('js/map3d/far.js'));
});

test('the picture is the one its four files give (else: node tools/citylight3d.js)', () => {
  const b = fs.readFileSync(path.join(root, 'js/map3d/citylight.png')), idat = []; for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const px = light.picture(light.streets(read('js/map3d/garden-worker.js')), light.buildings()), again = light.png(px, light.N, light.N), raw = f => zlib.inflateSync(f); assert.ok(raw(Buffer.concat(idat)).equals(raw(again.subarray(41, again.length - 16))));
});
