// Only the part of a big mesh that is in view is sent (js/map3d/cut.js): nothing that could reach a pixel is ever left out, and what is sent stays in the mesh's own order; a mesh whose list or points change is sent whole until its
// boxes are made again; one whose arrays the page has let go stays whole; ?m3d-fast=old does without it all.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), map = read('js/map3d.js');
const load = (clock = performance, later = setTimeout, never = clearTimeout) => { const window = {}; new Function('window', 'performance', 'setTimeout', 'clearTimeout', read('js/map3d/cut.js'))(window, clock, later, never); return window.M3D.cut; }, C = load();
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const persp = (f, asp, n, z) => [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0], ortho = (w, h, d) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / d, 0, 0, 0, 0, 1];
const look = (e, t) => { const s = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const z = s([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), r = s(x([0, 1, 0], z)), u = x(z, r); return [r[0], u[0], z[0], 0, r[1], u[1], z[1], 0, r[2], u[2], z[2], 0, -d(r, e), -d(u, e), -d(z, e), 1]; };
// a hilly ground of n by n squares, 100 across, its triangles row by row
const ground = n => { const P = [], I = [], w = n + 1; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) P.push(i / n * 100, 3 * rnd(), j / n * 100); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } return { P: new Float32Array(P), I: new Uint32Array(I) }; };
const table = (g, stop = () => false) => { const n = g.I.length, runs = Math.ceil(n / C.RUN), t = { ix: g.I, P: g.P, st: 3, of: 0, k: 1, n, runs, i: 0, foot: Infinity, B: new Float32Array(runs * 6), S: new Float32Array(Math.ceil(runs / C.SET) * 6) }; let turns = 1; while (!C.boxes(t, stop)) turns++; t.turns = turns; return t; };
const clip = (m, P, v) => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return [0, 1, 2, 3].map(r => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]); };
const out = (m, g, k) => { const c = [0, 1, 2].map(q => clip(m, g.P, g.I[k + q])); return [0, 1].some(a => c.every(p => p[a] > p[3]) || c.every(p => p[a] < -p[3])); };

test('from any place a mesh is seen from, every triangle that could be in the picture is sent, once, in the order of the mesh', () => {
  const g = ground(120), t = table(g), P = new Float64Array(16), O = []; let least = 1;
  for (let q = 0; q < 120; q++) { const e = [rnd() * 100, 4 + rnd() * 40, rnd() * 100], to = [rnd() * 100, 0, rnd() * 100], m = mul(q % 4 ? persp(1 / Math.tan(0.4), 0.56, 0.1, 500) : ortho(5 + rnd() * 20, 5 + rnd() * 20, 300), look(e, to)), from = q % 3 ? 0 : 3 * Math.floor(rnd() * 5000), end = q % 5 ? g.I.length : from + 3 * Math.floor(rnd() * 20000);
    const n = C.pick(t, C.sides(m, 1.004, P), from, Math.min(end, g.I.length), {}, O), on = new Uint8Array(g.I.length / 3); let last = from, sum = 0;
    for (let i = 0; i < n; i++) { const a = O[i * 2], c = O[i * 2 + 1]; assert.ok(a >= last && c > 0 && a % 3 === 0 && c % 3 === 0 && a + c <= Math.min(end, g.I.length), 'a piece out of its place'); last = a + c; sum += c; on.fill(1, a / 3, (a + c) / 3); }
    for (let k = from; k < Math.min(end, g.I.length); k += 3) if (!on[k / 3]) assert.ok(out(m, g, k), 'a triangle in view was left out');
    if (!(q % 3) || !(q % 5)) continue; least = Math.min(least, sum / g.I.length); }
  assert.ok(least < 0.3, 'close in most of the ground is left out (' + least + ')');
});

test('what a shader moves is allowed for: up with its place, down while it grows, taller from afar, sideways, by pixels', () => {
  const g = ground(150), t = table(g), P = new Float64Array(16), O = [], m = mul(persp(1.5, 0.56, 0.1, 500), look([50, 9, 50], [58, 2, 30])), sent = how => { const n = C.pick(t, C.sides(m, 1.004 + (how.wide || 0), P), 0, g.I.length, how, O), on = new Uint8Array(g.I.length / 3); for (let i = 0; i < n; i++) on.fill(1, O[i * 2] / 3, (O[i * 2] + O[i * 2 + 1]) / 3); return on; };
  const moved = (f, how) => { const on = sent(how), h = { P: Float32Array.from(g.P), I: g.I }; for (let v = 0; v < h.P.length; v += 3) f(h.P, v); for (let k = 0; k < g.I.length; k += 3) if (!on[k / 3]) assert.ok(out(m, h, k)); };
  moved((p, v) => { p[v + 1] += 1.2; }, { up: 1.2 }); moved((p, v) => { p[v] += 0.5; p[v + 2] -= 0.5; }, { side: () => 0.5 }); moved((p, v) => { p[v + 1] = t.foot + (p[v + 1] - t.foot) * 0.1; }, { foot: true }); moved((p, v) => { p[v + 1] = t.foot + (p[v + 1] - t.foot) * 2.4; }, { foot: true, tall: () => 2.4 });
  const a = sent({}).reduce((s, x) => s + x, 0), b = sent({ wide: 1.5 }).reduce((s, x) => s + x, 0); assert.ok(b > a, 'a wider view takes in more');
});

// what js/map3d.js says of the meshes whose heights it writes again and again, as it says it
const LIFT = +/\bLIFT = ([\d.]+)/.exec(map)[1], LOW = +/\bLIFT_LOW = ([\d.]+)/.exec(map)[1], MATS = ['tileMat', 'deckMat', 'fwMat', 'fwFade', 'lvDeck', 'lvWalk', 'csMat', 'landMat', 'builtMat', 'lvMat'];
// (flat: the land without the waterfront's real height, where a place rises by all of LIFT)
const knows = flat => { const o = {}; new Function('CUT', 'LIFT', 'LIFT_LOW', 'land', ...MATS, map.split('\n').find(q => /CUT\.know\(m, /.test(q) && q.includes('tileMat')))({ know(m, how) { o[m] = how; } }, LIFT, LOW, { WATER: !flat, VALLEY: !flat }, ...MATS); return o; };
const rimHow = new Function('LIFT', 'lineW', 'return ' + /CUT\.know\(rim\.material, (\{[^{}]*\})\)/.exec(map)[1])(LIFT, { value: 0 }), said = [[knows().tileMat, LIFT], [rimHow, LIFT], [knows().csMat, LOW], [knows(true).csMat, LIFT]];
test('a place raised when the boxes were made and settled back since, or the other way about, is sent wherever it is in view, with the margins the map itself gives; so is what lies lower by no more than low', () => {
  assert.ok(said.every(q => q[0].moves), 'the ground with its decks, the rim and the coast'); assert.equal((map.match(/moves: true/g) || []).length, 3); const P = new Float64Array(16), O = [];
  const g = ground(110), sq = q => Math.floor(q / 110 / 10) * 1000 + Math.floor(q % 110 / 10); g.I = Uint32Array.from(Array.from({ length: 12100 }, (_, q) => q).sort((a, b) => sq(a) - sq(b) || a - b).flatMap(q => [...g.I.subarray(q * 6, q * 6 + 6)]));   // (laid out a small square at a time, as places are, so that a run has sides near every view)
  const gone = (was, is, how) => { const at = d => ({ P: g.P.map((q, k) => k % 3 === 1 ? q * 0.1 + (g.P[k + 1] > 30 && g.P[k + 1] < 70 ? d : 0) : q), I: g.I }), t = table(at(was)), h = at(is); let n = 0, all = 0; seed = 99;
    for (let q = 0; q < 90; q++) { const e = [rnd() * 100, 1.5 + rnd() * 3, 20 + rnd() * 60], m = mul(q % 4 ? persp(3 + rnd() * 4, 0.56, 0.1, 500) : ortho(2 + rnd() * 5, 2 + rnd() * 5, 300), look(e, [e[0] + rnd() * 16 - 8, 0, e[2] + rnd() * 16 - 8])), k0 = C.pick(t, C.sides(m, 1.004, P), 0, g.I.length, how, O), on = new Uint8Array(g.I.length / 3); for (let i = 0; i < k0; i++) on.fill(1, O[i * 2] / 3, (O[i * 2] + O[i * 2 + 1]) / 3);
      for (let k = 0; k < g.I.length; k += 3) if (!out(m, h, k)) { all++; if (!on[k / 3]) n++; } } assert.ok(all > 1000); return n; };
  assert.ok(gone(LIFT, 0, {}) > 0 && gone(0, LIFT, {}) > 0, 'without a margin some of it is missing: the views try it'); assert.equal(gone(LIFT, 0, { low: LIFT }), 0); assert.equal(gone(0, LIFT, { up: LIFT }), 0);
  for (const [how, UP] of said) { const PEAK = UP * 1.121; const num = v => typeof v === 'function' ? v() : v; assert.ok(num(how.up) >= PEAK && num(how.low) >= PEAK, 'the margin said reaches the peak of ' + UP + ': the views alone do not show a miss at the smaller lift'); for (const [was, is] of [[UP, 0], [PEAK, 0], [0, PEAK], [PEAK, UP]]) assert.equal(gone(was, is, how), 0, was + ' to ' + is + ': ' + JSON.stringify(how)); }   // (PEAK: as high as a place goes on its way up, js/map3d.js backOut)
});

test('the boxes are worked out in turns, and come out the same however short those are', () => { const g = ground(90), a = table(g), b = table(g, () => true); assert.ok(b.turns > 5 && a.turns === 1); assert.deepStrictEqual([...a.B, ...a.S, a.foot], [...b.B, ...b.S, b.foot]); });

// a renderer and a graphics card that only write down what they are asked to draw
const rig = (multi, o, C1 = C) => { seed = 7; class Matrix4 { constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; } multiplyMatrices(a, b) { this.elements = mul(a.elements, b.elements); return this; } multiply(b) { this.elements = mul(this.elements, b.elements); return this; } }
  const drawn = [], gl = { TRIANGLES: 4, UNSIGNED_INT: 5125, UNSIGNED_SHORT: 5123, drawElements: (_, c, ty, o2) => drawn.push([o2 / (ty === 5125 ? 4 : 2), c]), getExtension: n => multi && n === 'WEBGL_multi_draw' ? { multiDrawElementsWEBGL: (_, c, c0, ty, of, o0, n2) => { for (let i = 0; i < n2; i++) drawn.push([of[i] / (ty === 5125 ? 4 : 2), c[i]]); } } : null };
  const info = { render: { calls: 0, triangles: 0 }, update(c) { info.render.calls++; info.render.triangles += c / 3; } }, whole = (cam, sc, g, m, ob, gr) => { const a = Math.max(g.drawRange.start, gr ? gr.start : 0), e = Math.min(g.index.count, g.drawRange.start + g.drawRange.count, gr ? gr.start + gr.count : Infinity); drawn.push([a, e - a]); info.update(e - a); }, R = { getContext: () => gl, info, renderBufferDirect: whole };
  const heard = {}; R.domElement = { addEventListener: (n, f) => heard[n] = f, removeEventListener: n => delete heard[n] };
  const cut = C1.make({ Matrix4 }, R, o), mat = {}, G = ground(420), att = (a, s) => ({ array: a, itemSize: s, count: a.length / s, version: 0 }), g = { attributes: { position: att(G.P, 3) }, index: att(G.I, 1), drawRange: { start: 0, count: Infinity } }, id = new Matrix4(), cam = { projectionMatrix: new Matrix4(), matrixWorldInverse: new Matrix4() }; cam.projectionMatrix.elements = persp(7, 0.56, 0.1, 500); cam.matrixWorldInverse.elements = look([50, 20, 50], [50, 0, 44]);
  const mesh = { material: mat, matrixWorld: id }, draw = gr => { drawn.length = 0; info.render.calls = info.render.triangles = 0; R.renderBufferDirect(cam, {}, g, mat, mesh, gr || null); return drawn.map(q => q.slice()); }; return { cut, R, g, G, mat, draw, whole, info, cam, gl, heard }; };
const ready = async r => { for (let i = 0; i < 400 && (r.cut.busy || r.cut.waits(r.g)); i++) await new Promise(f => setTimeout(f, 5)); };

test('a mesh is sent whole until its boxes are made, then its pieces in view, by one call or by several, the same; again whole after its list or its points change, until they are made again', async () => {
  const got = []; for (const multi of [true, false]) { const r = rig(multi), all = [[0, r.G.I.length]]; assert.deepStrictEqual(r.draw(), all, 'a mesh nobody spoke for is left alone'); assert.ok(!r.cut.waits(r.g)); r.cut.know(r.mat, {}); assert.deepStrictEqual(r.draw(), all); assert.ok(r.cut.waits(r.g), 'its arrays are still wanted'); await ready(r); const d = r.draw(); got.push(d); assert.ok(d.length > 1 && r.info.render.triangles < r.G.I.length / 3 * 0.5, d.length + ' pieces, ' + r.info.render.triangles); assert.strictEqual(r.info.render.triangles, d.reduce((s, q) => s + q[1] / 3, 0)); assert.ok(multi ? r.info.render.calls === 2 : r.info.render.calls === d.length);
    { const g0 = r.g, keep = [g0.index, g0.attributes.position].map(q => [q, q.array]); for (const [q] of keep) Object.defineProperty(q, 'array', { configurable: true, get() { throw new Error('read back from the graphics card in a frame'); } }); assert.deepStrictEqual(r.draw(), d); for (const [q, A] of keep) Object.defineProperty(q, 'array', { configurable: true, writable: true, value: A }); }
    const some = r.draw({ start: 9000, count: 6000, materialIndex: 2 }); for (const [a, c] of some) assert.ok(a >= 9000 && a + c <= 15000);
    r.g.index.version++; assert.deepStrictEqual(r.draw(), all); await ready(r); assert.deepStrictEqual(r.draw(), d); r.g.attributes.position.version++; assert.deepStrictEqual(r.draw(), all); await ready(r); assert.deepStrictEqual(r.draw(), d);
    r.cut.stop(); assert.strictEqual(r.R.renderBufferDirect, r.whole); }
  assert.deepStrictEqual(got[0], got[1]);
});

test('heights written again and again within what was said do not undo the boxes; one whose arrays are gone too, and they are not asked back', async () => {
  const r = rig(true); r.cut.know(r.mat, { up: 2, moves: true }); r.draw(); await ready(r); const d = r.draw(); r.g.attributes.position.version++; assert.deepStrictEqual(r.draw(), d); r.cut.stale(r.g); assert.deepStrictEqual(r.draw(), [[0, r.G.I.length]]); await ready(r); assert.deepStrictEqual(r.draw(), d);
  r.cut.stop();
  const s = rig(true, { held: a => a !== s.g.attributes.position }); s.cut.know(s.mat, {}); s.draw(); Object.defineProperty(s.g.attributes.position, 'array', { get() { throw new Error('read back'); } }); await ready(s); assert.ok(!s.cut.waits(s.g)); assert.deepStrictEqual(s.draw(), [[0, s.G.I.length]]); s.cut.stop();
});

// one whose turns are taken by hand: every look at the clock is a millisecond later, so that a turn does a few runs and no more
const byHand = () => { let t = 0, f = null; const K = load({ now: () => t++ }, g => { f = g; return 1; }, () => { f = null; }); return { r: rig(true, {}, K), turn() { const g = f; f = null; if (g) g(); return !!g; } }; };
test('a mesh whose list goes on changing is sent whole while it does, and is cut again once it has stood still, however often it has changed', () => {
  const { r, turn } = byHand(), all = [[0, r.G.I.length]]; r.cut.know(r.mat, {}); r.draw(); while (turn()); const d = r.draw(); assert.ok(d.length > 1);
  for (let round = 0; round < 3; round++) { const was = r.cut.S.meshes; for (let k = 0; k < 200; k++) { r.g.index.version++; assert.deepStrictEqual(r.draw(), all); turn(); } assert.equal(r.cut.S.meshes, was, 'never made in vain'); while (turn()); assert.deepStrictEqual(r.draw(), d); }
  r.cut.stop();
});

// the map's own way with the two meshes, each with what the map says of it: a place raised a frame at a time and settled again (js/map3d.js stepLifts); the coast's list written again whenever the map has come to rest (js/map3d/coast.js view, fit), the close ground said to be stale where its shelves were laid (lipsUp)
test('twenty places picked and let go: the shore and the close ground are still sent in parts, as few as before the first, with nothing in view left out in any frame on the way', () => {
  const ease = p => 1 + 2.9 * Math.pow(p - 1, 3) + 1.9 * Math.pow(p - 1, 2);   // (js/map3d.js backOut)
  for (const [what, how] of [['the shore', knows().csMat], ['the close ground', knows().tileMat]]) { const { r, turn } = byHand(), A = r.g.attributes.position.array, I = r.G.I, n = I.length, y0 = A.filter((_, k) => k % 3 === 1), first = I.slice(), other = I.slice(); r.cut.know(r.mat, how);
    assert.equal(n % 2400, 0); for (let k = 0; k < n; k += 2400) { other.set(first.subarray(k, k + 1200), k + 1200); other.set(first.subarray(k + 1200, k + 2400), k); }   // (the same triangles in another order: a box from before is wrong)
    const near = Uint8Array.from(y0, (_, v) => Math.hypot(A[v * 3] - 50, A[v * 3 + 2] - 44) < 12);   // (the view is some 6 across, round (50, 44): what lies further off is not asked about)
    const m = mul(r.cam.projectionMatrix.elements, r.cam.matrixWorldInverse.elements), see = when => { const on = new Uint8Array(n / 3); let sent = 0; for (const [a, c] of r.draw()) { on.fill(1, a / 3, (a + c) / 3); sent += c; } if (sent < n) for (let k = 0; k < n; k += 3) if (!on[k / 3] && near[I[k]] && !out(m, r.G, k)) assert.fail(what + ', ' + when + ': a triangle in view was left out'); return sent; };
    const lift = (i, h) => { for (let v = i * 8000; v < (i + 1) * 8000; v++) A[v * 3 + 1] = y0[v] + h; r.g.attributes.position.version++; }, rest = (i, list) => { if (what === 'the shore') { I.set(list); r.g.index.version++; } else if (i % 5 === 0) r.cut.stale(r.g); see('at rest'); while (turn()); };
    see('first'); while (turn()); const before = see('before'); assert.ok(before < n * 0.5, what + ' is sent in parts to begin with');
    for (let i = 0; i < 20; i++) { for (let f = 1; f <= 6; f++) { lift(i, LOW * ease(f / 6)); see('place ' + i + ' rising'); turn(); } rest(i, other); for (let f = 1; f <= 4; f++) { lift(i, LOW * Math.pow(1 - f / 4, 3)); see('place ' + i + ' settling'); turn(); } rest(i, first); }
    assert.equal(see('after'), before, what + ' is sent in as few parts as before'); r.cut.stop(); }
});

test('heights written while the boxes are still being made, and said to be stale, are measured again, all of them; so are those of a mesh that has not had its turn', () => {
  for (const before of [1, 0]) { const { r, turn } = byHand(), p = r.g.attributes.position; r.cut.know(r.mat, { up: 0.1, low: 0.1, moves: true }); r.cam.matrixWorldInverse.elements = look([50, 31.5, -5], [50, 31.5, 0]); r.draw(); for (let i = 0; i < before; i++) turn(); assert.ok(r.cut.waits(r.g), 'not all made yet');
    for (let v = 1; v < p.array.length; v += 3) p.array[v] += 30; p.version++; r.cut.stale(r.g); assert.ok(r.cut.waits(r.g)); let n = 0; while (turn()) n++; assert.ok(n > 3 && !r.cut.waits(r.g) && r.cut.S.meshes === 1, 'made once, afresh');
    const d = r.draw(), on = new Uint8Array(r.G.I.length / 3), m = mul(r.cam.projectionMatrix.elements, r.cam.matrixWorldInverse.elements); for (const [a, c] of d) on.fill(1, a / 3, (a + c) / 3); let seen = 0; for (let k = 0; k < r.G.I.length; k += 3) if (!out(m, r.G, k)) { seen++; assert.ok(on[k / 3], 'a triangle in view was left out'); } assert.ok(seen > 0 && d.reduce((s, q) => s + q[1], 0) < r.G.I.length); r.cut.stop(); }
});

test('a mesh whose list, or points, are replaced by others while it waits its turn is asked again at its next draw, and cut then', () => {
  for (const what of ['index', 'position']) { const { r, turn } = byHand(), all = [[0, r.G.I.length]]; r.cut.know(r.mat, {}); r.draw(); const a = what === 'index' ? r.g.index : r.g.attributes.position, b = Object.assign({}, a, { array: a.array.slice() }); if (what === 'index') r.g.index = b; else r.g.attributes.position = b;
    while (turn()); assert.ok(!r.cut.waits(r.g), 'nothing holds its arrays for a turn that is over'); assert.deepStrictEqual(r.draw(), all); assert.ok(r.cut.waits(r.g), 'asked again'); while (turn()); assert.ok(r.draw().length > 1, 'cut again'); r.cut.stop(); }
});

test('wired in: ?m3d-fast=old makes none of it, the page keeps a mesh\'s arrays until its boxes are made, and every material that may be cut is one whose shader is known to stay within what is said', () => {
  assert.ok(map.includes("fast: qsv('fast') !== 'old'") && /const CUT = SW\.fast && M3D\.cut && window\.WeakRef \? M3D\.cut\.make\(/.test(map), 'nor where the browser has no WeakRef'); assert.ok(map.includes('wait: () => !CUT.waits(g)')); assert.ok(/waits:|wait: \(\) =>/.test(map));
  assert.ok(/A\[\(k \+ v\) \* 3 \+ 2\] = S\[v \* 3 \+ 2\];.*a\.needsUpdate = o\.needsUpdate = true; if \(CUT\) CUT\.stale\(m\.geometry\); \}\);/.test(map), 'the rim laid out again as the coast is given up is measured again');
  for (const l of map.split('\n').filter(q => q.includes('CUT.know('))) assert.ok(/if \(CUT\)/.test(l), 'asked only where there is one'); assert.ok(read('index.html').includes('js/map3d/cut.js')); assert.ok(/m3d-fast=old/.test(read('README.md')));
});

test('close in the nearest is drawn first and the ground last, whatever each is made of; three\'s own order from further off', () => {
  class Vector3 { copy(a) { Object.assign(this, { x: a.x, y: a.y, z: a.z }); return this; } applyMatrix4() { return this; } distanceTo(b) { return Math.hypot(this.x - b.x, this.y - b.y, this.z - b.z); } }
  let near = true; const set = [], step = C.order({ Vector3 }, { setOpaqueSort: f => set.push(f) }, { position: { x: 0, y: 0, z: 0 } }, () => near), it = (name, mat, x, r, o = {}) => ({ name, id: x, groupOrder: 0, renderOrder: o.ro || 0, material: Object.assign({ id: mat }, o.land ? { defines: { PAINT_TERRAIN: 1 } } : {}), object: { frustumCulled: !o.loose, geometry: { boundingSphere: o.loose ? null : { center: { x, y: 0, z: 0 }, radius: r } } } });
  const l = [it('ground', 0, 0, 90, { land: true }), it('far house', 1, 30, 2), it('wide', 2, 5, 80), it('trees', 9, 0, 0, { loose: true }), it('near house', 5, 4, 2), it('over all', 1, 1, 1, { ro: 2 }), it('mid', 3, 12, 2)]; step(); step(); assert.equal(set.length, 1, 'set once');
  assert.deepStrictEqual(l.slice().sort(set[0]).map(q => q.name), ['trees', 'near house', 'mid', 'far house', 'wide', 'ground', 'over all']); near = false; step(); step(); assert.deepStrictEqual(set.slice(1), [null]);
});

test('a place\'s part of a long list is sent alone; many of them, or one that rewrote the list, send it whole; ?m3d-fast=old names no part', () => {
  const line = map.split('\n').find(q => q.includes('const sendAll = ')), of = CUT => new Function('CUT', line + '\nreturn { sendAll, sendPart };')(CUT), att = () => ({ array: new Float32Array(3000), itemSize: 3, updateRanges: [], n: 0, addUpdateRange(start, count) { this.updateRanges.push({ start, count }); }, clearUpdateRanges() { this.updateRanges.length = 0; }, set needsUpdate(v) { this.n++; } });
  const s = of({}), a = att(); s.sendPart(a, 10, 20); s.sendPart(a, 50, 60); assert.deepStrictEqual(a.updateRanges, [{ start: 30, count: 30 }, { start: 150, count: 30 }]); assert.equal(a.n, 2); s.sendAll(a); s.sendPart(a, 1, 2); assert.deepStrictEqual(a.updateRanges, [{ start: 0, count: 3000 }], 'the whole stays the whole');
  const b = att(); for (let i = 0; i < 60; i++) s.sendPart(b, i, i + 1); assert.deepStrictEqual(b.updateRanges, [{ start: 0, count: 3000 }]); const c = att(); of(null).sendPart(c, 1, 2); assert.deepStrictEqual([c.updateRanges.length, c.n], [0, 1]);
});

test('after the graphics card was taken away and given back the several pieces are drawn by what it gives now, not by what it gave before', async () => {
  const r = rig(true), get = r.gl.getExtension; let life = 1; r.gl.getExtension = n => { const e = get(n), mine = life; return e && { multiDrawElementsWEBGL: (...a) => { if (mine === life) e.multiDrawElementsWEBGL(...a); } }; }; r.heard.webglcontextrestored();
  r.cut.know(r.mat, {}); r.draw(); await ready(r); const d = r.draw(); assert.ok(d.length > 1); life++; assert.ok(r.draw().length < d.length, 'the old one draws nothing'); r.heard.webglcontextrestored(); assert.deepStrictEqual(r.draw(), d);
  const now = r.R.info = { render: { calls: 0, triangles: 0 }, update(c) { now.render.triangles += c / 3; } }; r.draw(); assert.equal(now.render.triangles, d.slice(1).reduce((s, q) => s + q[1] / 3, 0), 'counted where three.js counts now: it makes its counts anew with the graphics'); r.cut.stop(); assert.ok(!r.heard.webglcontextrestored);
});
