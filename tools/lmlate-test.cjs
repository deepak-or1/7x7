'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/map3d.js, the landmarks' models made on arrival: its own lines, run on stubs of the map round them. Eight small landmarks, five in the Bay Area and three in Las Vegas (x over 100), each made in four steps
const map = readFileSync(__dirname + '/../js/map3d.js', 'utf8'), line = s => { const l = map.split('\n').filter(q => q.trim().startsWith(s)); assert.equal(l.length, 1, s); return l[0]; }, between = (a, b) => { const i = map.indexOf(a), j = map.indexOf(b, i); assert.ok(i > 0 && j > i, a); return map.slice(i, j); };
const src = [line('const ar = {'), line('const lvDue = '), line('const dyeOf ='), between('    function* lvPart(p) {', '    function* lvFlood('), line('function lvPut(p)'), line('function lvTake(p)'), between('    const arSide =', '    // the ground a model lays its own floor in place of')].join('\n');
const AT = { near: 1, mid: 5, far: 20, pit: 60, end: 90, strip: 200, tower: 210, sign: 260 };
function world(o = {}) {
  const box = { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 } }, log = { began: [], ended: [], shut: [], warned: [], again: [], pits: [], units: [], pumps: 0 }, S = { t: 0, lost: false, moving: false, area: { id: 'bay' }, step: 1, bad: o.bad || null, size: {} };
  const geo = (id, n) => ({ id, n, attributes: Object.fromEntries(['position', 'color'].map(k => [k, { array: new Float32Array(n * 3) }])), boundingBox: box, setAttribute(k, a) { this.attributes[k] = a; }, deleteAttribute(k) { delete this.attributes[k]; }, setDrawRange() {}, dispose() { this.gone = true; } });
  const make = id => function* () { log.began.push(id); let whole = false; try { for (let i = 0; i < 4; i++) { S.t += S.step; if (i === 2 && S.bad === id) throw new Error('a hole in ' + id); if (i === 2 && S.loseAt === id) { S.lost = true; S.loseAt = null; throw new Error('read as nothing'); } yield; } whole = true; } finally { if (!whole) log.shut.push(id); }
    log.ended.push(id); const n = o.n || 30, g = geo(id, n); if (S.size[id]) g.boundingBox = { min: { ...box.min }, max: { x: 3, y: 9, z: 1 } }; return { geometry: g, mat: new Uint8Array(n), names: ['wall'], shade: new Float32Array(n).fill(1), lights: [id] }; };
  const icons = Object.entries(AT).map(([id, x]) => { const g = geo(id + ' stand-in', 1), ic = { id, x, z: 0, y: 0, h: 2, r: 1, hood: -1, late: true, geometry: g, mat: new Uint8Array(1), names: [], shade: null, lights: [], fact: { box: [-1, 0, -1, 1, 2, 1] }, make: make(id), fit: q => ({ y: 0, h: q.geometry.boundingBox.max.y, r: q.geometry.boundingBox.max.x }) }; ic.mesh = { geometry: g, material: {}, removeFromParent() { this.out = true; } }; return ic; });
  const built = icons.map(ic => ({ mesh: ic.mesh })), fresh = [], M3D = { lmAfter: o.after || {}, pits: [{ id: 'pit' }], lmFacts: {} };
  const T = new Function('S', 'icons', 'built', 'fresh', 'M3D', 'log', 'location', 'THREE', 'console', 'setTimeout', `const now = () => S.t, land = { VEGAS_X: 100 }, cur = { cx: 0, cz: 0 }, RL = true, LG = null, stat = {}, landG = { add() {} }, spanDay = {}, spanNight = {}, LK = { pal: {} }, col = () => [1, 1, 1], letGo = () => {}, lmHow = () => {}, lmPlans = new Map(), lightSets = [], MD = { standin: b => ({ geometry: { boundingBox: b } }) }, renderer = { getContext: () => ({ isContextLost: () => S.lost }) }, area = S.area, clearTimeout = () => {},
      halfDrop = () => {}, worked = () => {}, kick = () => {}, pumpsGo = () => { log.pumps++; }, paintBuilt = () => {}, standAgain = v => log.again.push(v), lmPit = id => log.pits.push(id), unit = (k, ms) => log.units.push([k, ms]), lmClear = () => 1, icFlood = () => {}, pointsOf = () => null; let ready = true, dead = false, dark = false, nightBuilt = false, needs, shadowDirty, cs = null, pk = null, fab = {}, rb = {}, lmAll = null, lvFloor = null;
    ${src.replace(/\bmoving\b/g, 'S.moving')}
    arPlan(); return { ar, arDue, arHolds, arWork, arSwap, arMake, arFrame, arNow, arStop, arKnown };`)(S, icons, built, fresh, M3D, log, { search: o.q || '' }, { Mesh: class { constructor(g) { this.geometry = g; } removeFromParent() {} } }, { warn: s => log.warned.push(s) }, f => { S.later = f; return 1; });
  const by = id => icons.find(q => q.id === id), up = () => icons.filter(q => !q.late && !q.gone).map(q => q.id).sort(), draw = () => { fresh.length = 0; };   // (draw: a frame is drawn, so what was laid out for it is on the graphics card)
  const frame = (ms = 7) => { if (T.ar.side !== (S.area.id === 'vegas')) T.arSwap(); draw(); T.arFrame(S.t + ms); }, all = () => { for (let i = 0; i < 300 && T.arDue(); i++) frame(); assert.ok(!T.arDue(), 'all of them stand'); };
  return { T, S, log, icons, built, fresh, by, up, draw, frame, all };
}
const BAY = ['end', 'far', 'mid', 'near', 'pit'], VEGAS = ['sign', 'strip', 'tower'];

test('landmarks on arrival: only those of the area on screen are made, the nearest first, and each is a stand-in until the graphics card has all of it', () => {
  const w = world(); assert.deepEqual(w.up(), []); assert.ok(w.T.arDue() && w.T.arHolds()); let shown = [];
  for (let i = 0; i < 300 && w.T.arDue(); i++) { w.frame(); const s = w.up().filter(id => !shown.includes(id)); for (const id of s) assert.ok(!w.fresh.some(m => m.geometry === w.by(id).mesh.geometry), id + ' was drawn once out of sight before it is shown'); shown = shown.concat(s); const n = w.up().length; w.T.arFrame(w.S.t); w.T.arFrame(w.S.t); assert.equal(w.up().length, n, 'nor before that frame is drawn'); for (const ic of w.icons) if (ic.late) assert.equal(ic.mesh.geometry.n, 1, 'nothing of ' + ic.id + ' in the picture'); }
  assert.deepEqual(w.log.began, ['pit', 'near', 'mid', 'far', 'end'], 'the one whose ground is cut out for it, then by distance'); assert.deepEqual(shown.slice().sort(), BAY); assert.deepEqual(w.log.pits, ['pit']); assert.deepEqual(w.log.again, []); assert.ok(!w.T.arHolds()); assert.ok(VEGAS.every(id => w.by(id).late));
});

test('landmarks on arrival: at rest they are shown in waves, so that few pictures are drawn while they are made; while the map moves each is shown as it comes', () => {
  const run = (moving, n) => { const w = world({ n }), at = []; w.S.moving = moving; w.S.step = 40; for (let i = 0; i < 300 && w.T.arDue(); i++) { const n = w.up().length; w.frame(); if (w.fresh.length) at.sent = (at.sent || 0) + 1; if (w.up().length > n) at.push([w.S.t, w.up().length - n]); } assert.deepEqual(w.up(), BAY); return at; };
  const rest = run(false), mov = run(true); assert.ok(rest.length < BAY.length && rest.some(q => q[1] > 1), 'several at once'); for (let i = 1; i < rest.length - 1; i++) assert.ok(rest[i][0] - rest[i - 1][0] >= 500); assert.deepEqual(mov.map(q => q[1]), [1, 1, 1, 1, 1]); assert.ok(rest.sent < mov.sent);
  const big = run(false, 120000); assert.ok(big.sent > big.length && big.length <= rest.length, 'a wave that takes several frames to send is shown at its end');
});

test('landmarks on arrival: a turn at making ends with its time, but for the one step it is in', () => {
  const w = world(); w.S.step = 3; w.T.arSwap(); for (let i = 0; i < 40 && w.T.arWork(); i++) { const t = w.S.t; w.T.arMake(t + 7); assert.ok(w.S.t - t <= 9, 'three steps of 3 ms and no more, took ' + (w.S.t - t)); } assert.equal(w.log.ended.length, 5); assert.ok(w.log.units.every(([, ms]) => ms <= 3), 'each step is told by itself');
});

test('landmarks on arrival: what stands round them waits for all of the area\'s, the Bay\'s real buildings not while the map moves', () => {
  const w = world(); w.frame(2); assert.ok(w.T.arHolds() && w.T.arHolds(1)); w.S.moving = true; assert.ok(w.T.arHolds()); assert.ok(!w.T.arHolds(1)); w.S.area.id = 'vegas'; assert.ok(w.T.arHolds(1), 'the Strip\'s wait: they ask after the models themselves'); w.S.area.id = 'bay'; w.S.moving = false; const n = w.log.pumps; while (w.T.arHolds()) w.frame(); assert.equal(w.log.ended.length, 5); assert.ok(w.log.pumps > n, 'and are told'); assert.ok(w.T.arDue(), 'the last still to be sent and shown');
});

test('landmarks on arrival: an area left half made or whole gives its models back and has them again, three times over', () => {
  const w = world(); w.S.step = 200; while (w.by('pit').late || !w.T.ar.job) w.frame(); w.S.step = 1; const half = w.T.ar.job.id; w.S.area.id = 'vegas'; w.frame(); assert.ok(w.log.shut.includes(half), 'the one in the making is closed'); w.all(); assert.deepEqual(w.up().filter(id => id !== 'pit'), VEGAS);
  for (let i = 0; i < 3; i++) for (const [id, mine, other] of [['bay', BAY, VEGAS], ['vegas', VEGAS, BAY]]) { const was = other.map(q => w.by(q)).filter(ic => ic.id !== 'pit' && !ic.late).map(ic => ic.mesh.geometry); w.S.area.id = id; w.all(); assert.ok(was.every(g => g.gone), 'given back'); assert.deepEqual(w.up().filter(q => id === 'bay' || q !== 'pit'), mine); for (const q of other) if (q !== 'pit') { assert.equal(w.by(q).mesh.geometry.n, 1); assert.equal(w.by(q).geometry, w.by(q).mesh.geometry); } }
  assert.equal(w.log.began.filter(id => id === 'pit').length, 1, 'the ground is cut for this one: it is kept'); assert.deepEqual(w.log.warned, []);
});

test('landmarks on arrival: whoever asks for a model before it is made has the model itself, made once; one of the other area is lent and let go again', () => {
  const w = world({ after: { far: 'end' } }); w.frame(2); const g = w.T.arNow(w.by('far')); assert.equal(g.id, 'far', 'not the stand-in'); assert.equal(g, w.by('far').geometry); assert.deepEqual(w.log.ended.slice(-2), ['end', 'far'], 'the one it needs first'); assert.equal(w.T.arNow(w.by('far')), g); assert.ok(w.by('far').late, 'but shown only once it is sent');
  const s = w.T.arNow(w.by('strip')); assert.equal(s.id, 'strip'); assert.equal(w.T.arNow(w.by('strip')), s); assert.equal(w.log.began.filter(q => q === 'strip').length, 1); assert.ok(w.by('strip').late && w.by('strip').geometry.n === 1); w.S.later(); assert.equal(w.T.ar.lent.size, 0);
  w.all(); assert.deepEqual(w.up(), BAY); assert.equal(w.by('far').mesh.geometry, g); assert.equal(w.log.ended.filter(q => q === 'far').length, 1);
});

test('landmarks on arrival: one that cannot be made does not take the others with it; the rest of both areas are made in one go, as before', () => {
  for (const bad of ['mid', 'tower']) { const w = world({ bad }); if (bad === 'tower') { w.all(); w.S.area.id = 'vegas'; } for (let i = 0; i < 300 && w.T.arDue(); i++) w.frame(); assert.ok(w.T.ar.old); assert.deepEqual(w.up(), Object.keys(AT).filter(id => id !== bad).sort()); const ic = w.by(bad); assert.ok(ic.gone && !ic.late && ic.mesh.out); assert.equal(w.built.length, 7); assert.equal(w.log.warned.length, 2); assert.deepEqual(w.log.again, [false, true], 'what stands round it is made again'); assert.ok(!w.T.arHolds() && !w.T.arDue());
    const g = w.by('near').mesh.geometry; w.S.area.id = bad === 'mid' ? 'vegas' : 'bay'; assert.ok(!w.T.arDue()); assert.equal(w.by('near').mesh.geometry, g); assert.ok(!g.gone, 'and kept'); }
});

test('landmarks on arrival: a throw with the graphics memory lost is the loss, not a fault: they are begun again', () => {
  const w = world(); w.S.loseAt = 'mid'; while (!w.S.lost) w.frame(); assert.ok(!w.T.ar.old); assert.equal(w.T.ar.job, null); w.S.lost = false; w.T.arStop(); w.all(); assert.deepEqual(w.up(), BAY); assert.deepEqual(w.log.warned, []);
});

test('landmarks on arrival: one that is not as large as the table has it stands as it is, and what is round it is made again once all are there', () => {
  const w = world(); w.S.size.far = 1; w.all(); assert.equal(w.by('far').h, 9); assert.equal(w.by('far').r, 3); assert.deepEqual(w.log.again, [false]); assert.equal(w.log.warned.length, 1); assert.equal(w.by('near').h, 2);
});

test('landmarks on arrival: ?m3d-lmlate=old asks for none of it, and a switch that changes a landmark has them made as the page opens', () => {
  const w = world({ q: '?map=3d&m3d-lmlate=old' }); assert.equal(w.T.arKnown(), null); assert.ok(world().T.arKnown()); assert.ok(!w.T.arDue() && !w.T.arHolds() && !w.T.arWork()); assert.equal(w.T.ar.parts.length, 0); assert.equal(world({ q: '?map=3d&m3d-chase=old' }).T.arKnown(), null);
});

test('landmarks on arrival: the table has the size of each, and the page loads it', () => {
  const ctx = { window: {} }; vm.runInNewContext(readFileSync(__dirname + '/../js/map3d/lmfacts.js', 'utf8'), ctx); const F = Object.entries(ctx.window.M3D.lmFacts); assert.ok(F.length > 100); for (const [id, f] of F) assert.ok(f.box.length === 6 && f.box.every(Number.isFinite) && [0, 1, 2].every(i => f.box[i] < f.box[i + 3]), id); assert.ok(readFileSync(__dirname + '/../index.html', 'utf8').includes('lmfacts'));
});
