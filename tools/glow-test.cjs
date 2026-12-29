// The glow of the night (js/map3d/glow.js) and its switch: ?m3d-glow=old leaves every shader as it was; so does a map without the night it belongs to; the bay's amount is 0 in Las Vegas and Las Vegas's 0 round the bay, both by day or under a lens; a sign's letters have a mark of their own and take no halo; the picture's alpha tells
// a source from a wall, from a wet street, from water, however many lamps lie over one another; the piers' light ends at the deck's edge; under a lens a lamp's pool is the one it was and a car throws no cone; the halo stays when the last stage
// is given up, and its pictures, and the one it is then read from, are alive only while a frame needs them.
//   node --test tools/glow-test.cjs
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const load = (search = '', files = ['glow', 'far']) => { const window = {}; class Image { set src(v) {} } for (const f of files) new Function('window', 'location', 'Image', 'console', read('js/map3d/' + f + '.js'))(window, { search }, Image, console); load.window = window; return window.M3D; };
const map = read('js/map3d.js'), post = read('js/map3d/post.js');

test('?m3d-glow=old, or a night that is not this one: nothing of it; c is a quieter set of the same; no other letter is one', () => {
  for (const s of ['?m3d-glow=old', '?map=3d&m3d-glow=old&x=1', '?m3d-night=old', '?m3d-night=2', '?m3d-look=0', '?m3d-ground=old', '?m3d-parks=off']) assert.equal(load(s).glow, null, s);
  const a = load().glow.K, c = load('?m3d-glow=c').glow.K; for (const k in a) assert.ok(c[k] < a[k], k); for (const s of ['?m3d-glow=d', '?m3d-glow=1', '?m3d-glow=older']) assert.deepEqual(load(s).glow.K, a, s);
});

test('with ?m3d-glow=old every shader piece of js/map3d/far.js is the one it is without the file, with the skipped steps and without them', () => {
  for (const f of ['', '&m3d-fast=old']) { const old = load('?m3d-glow=old' + f).far, none = load('?x' + f, ['far']).far, now = load('?x' + f).far; let n = 0; for (const k in none) if (typeof none[k] === 'string') { assert.equal(old[k], none[k], k); if (now[k] !== none[k]) n++; } assert.ok(n >= 3, 'and with the glow some differ'); assert.ok(!Object.values(old).some(v => typeof v === 'string' && /m3dGlu|m3dGs|m3dWs|m3dHeat/.test(v))); }
});

test('none of it by day or under a lens, round the bay or in Las Vegas, and never the two at once; the rain reaches it by night alone', () => {
  const M = load(), s = o => Object.assign({ dark: true, bay: true, plain: false, tw: 1, rain: 0, px: 0.001, d: 9, still: true }, o); M.far.step(s({ rain: 0.8 }), 16); assert.equal(M.far.F.w, 1); assert.equal(M.glow.U.x, 0.8);
  for (const o of [{ dark: false, rain: 1 }, { bay: false }, { plain: true }]) { M.far.step(s(o), 16); assert.equal(M.far.F.w, 0); } M.far.step(s({ dark: false, rain: 1 }), 16); assert.equal(M.glow.U.x, 0); assert.equal(M.glow.U.y, 0, 'no marks until the stage draws');
  M.far.step(s({}), 16); assert.equal(M.glow.U.z, 0, 'round the bay none of Las Vegas\'s'); M.far.step(s({ bay: false }), 16); assert.equal(M.glow.U.z, 1); assert.equal(M.far.F.w, 0); for (const o of [{ dark: false }, { plain: true }]) { M.far.step(s(Object.assign({ bay: false }, o)), 16); assert.equal(M.glow.U.z, 0); }
  assert.match(post, /const night = \(\) => GW && K\.glow > 0 && M3D\.far \? PT\.state\.x \* Math\.max\(M3D\.far\.F\.w, GLO\.U\.z\) : 0;/);
});

test('the marks in the alpha: each kind of thing has a range of its own, as js/map3d/glow.js MARK writes them and LAMPS and STREAKS read them, also in 8 bits', () => {
  const G = load().glow, m = /1\.0 - m3dGlu\.y \* mix\(([\d.]+) - ([\d.]+) \* clamp\(m3dGs, 0\.0, 1\.0\), ([\d.]+), m3dWs\)/.exec(G.MARK).slice(1).map(Number), a = (gs, ws) => Math.round(255 * (1 - (m[0] - m[1] * gs) * (1 - ws) - m[2] * ws)) / 255;
  const src = v => v < 0.35 ? 1 : Math.max(0, Math.min(1, (v - 0.9) * 10)), sm = (e, f, x) => { const t = Math.max(0, Math.min(1, (x - e) / (f - e))); return t * t * (3 - 2 * t); }, street = v => sm(0.42, 0.60, v) * (1 - sm(0.64, 0.84, v));
  assert.ok(G.LAMPS.includes('t.a < 0.35 ? 1.0 : clamp((t.a - 0.9) * 10.0, 0.0, 1.0)') && G.STREAKS.includes('smoothstep(0.42, 0.60, a4) * (1.0 - smoothstep(0.64, 0.84, a4))'), 'the numbers here are theirs');
  assert.ok(src(a(0, 0)) < 0.02, 'a wall is no source'); assert.ok(src(a(1, 0)) > 0.6 && src(a(1, 0)) < 0.74, 'a window is, and never of the wide halo'); assert.ok(src(1) > 0.999); assert.equal(src(a(0, 1)), 0); assert.ok(street(a(0, 1)) > 0.999); assert.equal(street(a(0, 0)), 0); assert.equal(street(0), 0);
  // a lamp's core laid over what is behind it, as its shader (LAMP) and its blending (lamp) do it, in 8 bits held between 0 and 1
  const T = { CustomBlending: 5, OneFactor: 'one', DstAlphaFactor: 'dst', ZeroFactor: 'zero' }, M = {}; load.window.THREE = T; G.lamp(M); const k = Number((/gl_FragColor\.a = (?:([\d.]+) \* )?m3dGlu\.y \* mix\(vMark \* clamp\(mix\(4\.0, 1\.4 \* h2 \* h2, m3dGlu\.x \* m3dGlu\.z\) \* h2 \* vFade, 0\.0, 1\.0\)/.exec(G.LAMP.light('')) || [])[1] || 1); assert.ok(G.LAMP.row.startsWith(' vMark = 1.0; vCar = 0.0; if (m3dGlu.z > 0.0 && '), 'round the bay the mark is whole, and none is a car\'s');
  const f = (n, s, d) => ({ one: 1, zero: 0, dst: d }[n]), over = (d, n = 1) => { for (; n > 0; n--) d = Math.round(255 * Math.min(1, k * f(M.blendSrcAlpha, k, d) + d * f(M.blendDstAlpha, k, d))) / 255; return d; };
  assert.ok(src(over(a(0, 0))) > 0.999, 'a lamp before a wall is a source'); assert.ok(src(over(a(0, 1))) > 0.999, 'and before a wet street'); assert.equal(street(over(a(0, 1))), 0, 'which is then not drawn out in it'); assert.ok(src(over(a(1, 0))) > 0.999);
  for (let n = 1; n < 12; n++) { assert.equal(src(over(0, n)), 1, n + ' lamps over one another on the water'); assert.equal(street(over(0, n)), 0); }
});

test('no smoothstep with its two edges the wrong way round, which GLSL leaves undefined', () => {
  const G = load().glow, all = [G.COMMON, G.MARK, G.WIN, G.LAMP.size, G.LAMP.row, G.LAMP.light(''), G.LVROAD.color, G.LVROAD.mark, G.LAMPS, G.HALO, G.STREAKS, G.LVWIN, G.LVPANE, G.LVMARK].join('\n'), num = '(?:vec2\\()?([\\d.]+)(?:, ([\\d.]+))?\\)?'; let n = 0;
  for (const m of all.matchAll(new RegExp('smoothstep\\(' + num.replace('?\\)?', '?\\)?') + ', (?:vec2\\()?([\\d.]+)', 'g'))) { n++; assert.ok(Number(m[1]) < Number(m[3]), m[0]); } assert.ok(n > 20);
});

test('under a lens (m3dFv.w 0) a lamp\'s pool is the one it was, to the number, and a car\'s cone is nothing; with the glow the pool is wider by the mix', () => {
  const street = read('js/map3d/street.js'), kinds = /GLO \? strip \|\| !R\.big \? ([\d.]+) : ([\d.]+) : 7,/.exec(street); assert.ok(kinds); kinds.splice(1, 2, kinds[2], kinds[1]); assert.ok(street.includes('const w = (R.big ? .088 : .092) * k, W = w * 1.45'), 'made at the size it had');
  const m = /aA\.w > 7\.01 && aA\.w < 7\.1 \? 1\.0 \+ \(aA\.w - 7\.0\) \* 10\.0 \* ' \+ GLO\.ON \+ ' : 1\.0, stT = 0\.5 \+ \(position\.x - 0\.5\) \* stK, stW = aC\.x \* stK;/.exec(street); assert.ok(m, 'the numbers here are its');
  const K = (kind, w) => { kind = Math.fround(kind); return kind > 7.01 && kind < 7.1 ? 1 + (kind - 7) * 10 * w : 1; }; for (const [q, by] of [[kinds[1], 1.65], [kinds[2], 1.35], [7, 1]]) { assert.equal(K(+q, 0), 1); assert.ok(Math.abs(K(+q, 1) - by) < 1e-4); assert.ok(+q < 7.1, 'no cone'); }
  assert.ok(street.includes('if (vM.z > 7.1) stGlow = vec3(0.);') && street.includes('stGlow = mix(stGlow, gc, ${GLO.ON})') && load().glow.ON === '(m3dFv.w + m3dGlu.z)' && street.includes('aA.w > 7.1 && aA.w < 7.4 && m3dFv.w <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0)'), 'a cone is laid from nothing, and not drawn at all at 0');
});

// the last stage itself (js/map3d/post.js), with the graphics card and three.js stood in for: which pictures are alive, and how many bytes they hold, from one frame to the next
function stage(o = {}, search = '') {
  class V { constructor(x = 0, y = 0, z = 0, w = 0) { this.set(x, y, z, w); } set(x = 0, y = 0, z = 0, w = 0) { return Object.assign(this, { x, y, z, w }); } copy(v) { return Object.assign(this, v); } toArray() { return [this.x, this.y, this.z, this.w]; } }
  const S = { size: [2560, 1600], picked: [], live: new Set(), made: 0, bad: null, lost: false, ran: new Set(), drawn: [] }, F = { w: 1 }, state = { x: 1, y: 0 };
  const THREE = { Vector2: V, Vector3: V, Vector4: V, Matrix4: V, Color: V, BufferGeometry: class { setAttribute() { return this; } dispose() {} }, BufferAttribute: class {}, DepthTexture: class { dispose() {} }, ShaderChunk: {}, RedFormat: 1, RGFormat: 2, RGBAFormat: 4, Scene: class { constructor() { this.children = []; } add(m) { this.children.push(m); } }, Camera: class {},
    ShaderMaterial: class { constructor(q) { Object.assign(this, q); } dispose() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }, WebGLRenderTarget: class { constructor(w, h, q) { Object.assign(this, q, { isWebGLRenderTarget: true, width: w, height: h, texture: { format: q.format, of: this }, viewport: new V(0, 0, w, h), scissor: new V(0, 0, w, h), scissorTest: false }); S.live.add(this); S.made++; } dispose() { S.live.delete(this); } } };
  const gl = { getError: () => 0, isContextLost: () => S.lost }, scene = { fog: null }; let to = null;
  const renderer = { capabilities: { isWebGL2: true }, info: { render: { calls: 0, triangles: 0 } }, getContext: () => gl, getDrawingBufferSize: v => v.set(...S.size), setRenderTarget(t) { assert.ok(!t || S.live.has(t), 'not into a picture let go'); to = t; }, properties: { get: m => ({ currentProgram: S.ran.has(m) ? { diagnostics: S.bad && S.bad(m) ? { runnable: false } : undefined } : undefined }) },
    render(s) { if (s === scene) { S.drawn.push(to); return; } const m = s.children[0].material; S.ran.add(m); if (/vec4 lm\(/.test(m.fragmentShader)) S.picked.push(m.uniforms.uSg.value); for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.of) assert.ok(S.live.has(v.of), 'no picture let go is read: ' + k); } } };
  const M = load(search), PO = { n: 1, tone: 0.5, ink: 1, k: 1, sun: null }; M.far = { F, blur: () => 1 }; M.paint = { live: true, PO, AU: 1, state, FOGH: '', FOGU: {}, STN: '', DAB: '' }; const said = []; new Function('window', 'location', 'console', post)({ M3D: M }, { search }, { warn: s => said.push(s) });
  const P = M.post.make(THREE, renderer, Object.assign({ aa: true, own: false, lean: false }, o)), cam = { position: { x: 440, y: 5, z: 840 }, fov: 40, aspect: 1.6, near: 1, far: 99, matrixWorld: { elements: new Array(16).fill(0) } };
  return { S, F, P, M, said, live: () => [...S.live], mb: () => +(P.bytes() / 1048576).toFixed(1), big: () => [...S.live].filter(t => t.samples > 0).length, frame(on = true, y = 5, light = null) { cam.position.y = y; S.drawn.length = 0; P.draw(scene, cam, on, 3, 0, light, false); return S.drawn[S.drawn.length - 1] || null; }, uni: k => { for (const m of S.ran) if (m.uniforms[k]) return m.uniforms[k].value; } };
}

test('on a computer: with the stage given up at night its pictures go before the halo\'s own is made; by day, under a lens and with the stage back that one goes too, and the halo\'s small ones with it', () => {
  const g = stage(); g.frame(); const on = g.mb(); assert.equal(g.big(), 1); assert.equal(g.P.state().halo.length, 6);
  g.frame(false); assert.equal(g.live().length, 7, 'the picture and the halo\'s six, and none of the stage\'s'); assert.ok(g.mb() < on); const was = g.S.made; g.frame(false); assert.equal(g.S.made, was, 'made once');
  g.P.free(); assert.equal(g.live().length, 0, 'given up for good: nothing is kept'); g.frame(false); assert.equal(g.live().length, 7, 'but what a night\'s frame needs');
  g.F.w = 0; assert.equal(g.frame(false), null, 'no halo: straight to the canvas'); assert.equal(g.live().length, 0, 'and no picture'); assert.equal(g.mb(), 0);
  g.F.w = 1; g.frame(false); g.frame(true); assert.equal(g.big(), 1, 'the stage back: its own alone'); g.F.w = 0; g.frame(true); assert.equal(g.P.state().halo, null); assert.ok(!g.live().some(t => t.width < 200), 'the halo\'s small ones go with the night'); assert.equal(g.uni('uGw').x, 0);
  g.F.w = 1; g.frame(true); g.P.free(); assert.equal(g.live().length, 0, 'a lost context, the stage given up: all of them'); assert.match(map, /webglcontextlost'[^\n]*POST\.free\(\)/);
});

test('the picture is not made anew each time the map starts and stops at a size of its own for each: a moving frame is drawn into a corner of it', () => {
  const g = stage(); const at = (w, h) => { g.S.size = [w, h]; return g.frame(false); }; at(1280, 800); at(1920, 1200); const n = g.S.made, t = at(1280, 800); assert.equal(g.S.made, n); assert.equal(t.width, 1920); assert.deepEqual([t.viewport.z, t.viewport.w, t.scissorTest], [1280, 800, true]); const b = g.uni('uBox'); assert.ok(Math.abs(b.x - 1280 / 1920) < 1e-9 && Math.abs(b.z - 1279.5 / 1920) < 1e-9);
  at(1920, 1200); assert.equal(g.S.made, n); assert.equal(t.scissorTest, false); assert.equal(g.uni('uBox').x, 1); at(900, 600); assert.ok(g.S.made > n, 'a much smaller window: a smaller one'); assert.equal(g.big(), 1);
});

test('a phone whose canvas has no antialiasing keeps its picture by day, as before, without the halo\'s', () => {
  const g = stage({ own: true, lean: true }); g.frame(false); assert.ok(g.P.state().halo); g.F.w = 0; assert.ok(g.frame(false)); assert.equal(g.P.state().halo, null); assert.equal(g.live().length, 1);
});

test('the lights drawn out on the bay fade with the height and are nothing where the water\'s mark ends, at 200', () => {
  const g = stage(), at = y => { g.frame(true, y); return g.uni('uGw').y; }, low = at(5); assert.ok(low > 1); assert.equal(at(60), low); let last = low; for (const y of [90, 120, 150, 180, 199]) { const v = at(y); assert.ok(v < last, 'at ' + y); last = v; } assert.ok(last < 0.001 * low); assert.equal(at(200), 0); assert.equal(at(260), 0); assert.ok(g.uni('uGw').x > 0, 'the halo is still there');
});

test('a program of the halo\'s that the graphics card refuses is found out the first night, not only at the first frame of the day', () => {
  for (const on of [true, false]) { const g = stage(); g.F.w = 0; g.frame(true); assert.equal(g.P.state().ok, true); g.S.bad = m => on ? /vec4 lm\(/.test(m.fragmentShader) : /knee\(mix\(halo\(c, vUv\)/.test(m.fragmentShader); g.F.w = 1; g.frame(on); assert.equal(g.P.state().ok, false, on ? 'the lamps\'' : 'the copy\'s'); assert.equal(g.said.length, 1); assert.equal(g.S.drawn[g.S.drawn.length - 1], null, 'that frame drawn again, straight to the canvas'); assert.equal(g.live().length, 0); g.frame(on); assert.equal(g.said.length, 1); }
  const g = stage(); g.F.w = 0; g.frame(true); g.S.lost = true; g.S.bad = () => true; g.F.w = 1; g.frame(true); assert.equal(g.P.state().ok, true, 'a lost context says nothing of a program');
});

test('a light never reaches white, and what is bright stays the colour it is: a window its own lamp\'s, amber, gold, a cool white', () => {
  const G = load().glow, [c, s, own] = /return ([\d.]+) \* mix\(l \* \(1\.0 - exp\(-1\.6 \* i\)\), 1\.0 - exp\(l \* \(-(1\.6) \* i\)\), ([\d.]+)\); \}/.exec(G.COMMON).slice(1).map(Number); assert.ok(c <= 0.95);
  const heat = (l, i) => l.map(v => c * ((1 - own) * v * (1 - Math.exp(-s * i)) + own * (1 - Math.exp(-v * s * i)))); for (const l of [[1, 0.47, 0.13], [1, 0.64, 0.27], [1, 0.81, 0.54], [1, 0.37, 0.22], [0.55, 0.80, 1], [0.82, 0.93, 1]]) for (const i of [0.3, 1, 2]) { const h = heat(l, i); for (let k = 0; k < 2; k++) assert.equal(Math.sign(h[k + 1] - h[k]), Math.sign(l[k + 1] - l[k]), 'warm stays warm, cool cool'); assert.ok(Math.max(...h) < 0.95); } const [a, b, d] = /\? c \* \(\(([\d.]+) \+ ([\d.]+) \* \(1\.0 - exp\(\([\d.]+ - m\) \/ ([\d.]+)\)\)\) \/ m\) : c/.exec(G.HALO).slice(1).map(Number); assert.ok(a + b <= 0.98 && b === d, 'under 250 of 255, and no step where it begins');
});

test('the light on a deck: a square under each lamp, level with the deck, and told where the edge is', () => {
  const G = load().glow, seen = {}; class Attr { constructor(a, n) { this.array = a; this.n = n; } } const THREE = { BufferAttribute: Attr, BufferGeometry: class { setAttribute(k, v) { seen[k] = v.array; } setIndex(i) { seen.index = i.array; } computeBoundingSphere() {} }, ShaderMaterial: class { constructor(o) { Object.assign(this, o); } }, Mesh: class { constructor(g, m) { this.material = m; } }, DoubleSide: 2, AdditiveBlending: 2 };
  const m = G.pools(THREE, [[10, 0.5, 20, 1, -1, 1, 0, 0.02, 9, 0.03], [0, 0.4, 0, 1, 3, 0, 1, 0.03, 0.05, 0.04]], {}, {}); assert.equal(seen.position.length, 24); assert.equal(seen.index.length, 12); assert.ok(m.material.transparent && !m.material.depthWrite);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(seen.position[i * 3 + 1] - 0.4722) < 1e-5); const w = seen.position[3] - seen.position[0]; assert.ok(w > 0.1 && w < 0.5, 'a few tens of metres across at most'); assert.ok(Math.abs(seen.aQ[2] * w / 2 - 0.02) < 1e-5, 'the edge, in its own measure');
});

test('wired in: the file before the night it belongs to; the halo in the frame without the stage too; the build is named', () => {
  const page = read('index.html'); assert.ok(page.indexOf('src="js/map3d/glow.js"') > 0 && page.indexOf('src="js/map3d/glow.js"') < page.indexOf('src="js/map3d/far.js"'));
  assert.ok(post.includes('plain(scene, camera, ok ? hk : 0, fair, g)')); assert.ok(/copyG\.uniforms\.tC\.value = pic; pass\(copyG, null\)/.test(post)); assert.ok(/dispose\(\) \{ free\(\); freePlain\(\); freeHalo\(\);/.test(post));
  assert.ok(map.startsWith("window.SBS_COMMIT = window.SBS_COMMIT || '3d 2026-12-29 night glow las vegas'"));
});

test('Las Vegas: what a point of the Strip\'s models is, in the alpha: a trim a source, a lit window one but never of the wide halo, a wall, a fountain, a screen and the Sphere none, and a name\'s strokes a mark no other thing has', () => {
  const G = load().glow, m = /lvSg > 1\.5 \? 0\.1 : lvSg > 0\.5 \? ([\d.]+) : vGlow < 0\.0 \? 0\.0 : twK > 6\.5 \? ([\d.]+) - ([\d.]+) \* clamp\(m3dGs, 0\.0, 1\.0\) : vGlow > 0\.0 \? ([\d.]+) : ([\d.]+)\);/.exec(G.LVMARK).slice(1).map(Number), b = v => Math.round(255 * (1 - v)) / 255, src = v => Math.max(0, Math.min(1, (v - 0.9) * 10));
  assert.ok(src(b(m[1])) < 0.02 && src(b(m[4])) < 0.02, 'a wall'); assert.ok(src(b(m[1] - m[2])) > 0.6 && src(b(m[1] - m[2])) < 0.74, 'a lit window'); assert.ok(src(b(m[3])) < 0.5); const sign = b(m[0]); assert.ok(Math.abs(sign - G.SIGN) < 0.003); assert.equal(src(sign), 0);
  for (const s of [G.HALO, G.LAMPS]) assert.ok(s.includes('- ' + G.SIGN + ')'), 'the number is theirs'); const letter = a => { const t = Math.max(0, Math.min(1, (Math.abs(a - G.SIGN) - 0.012) / 0.018)); return 1 - t * t * (3 - 2 * t); }; assert.ok(letter(sign) > 0.999, 'no halo on a letter'); for (const a of [1, b(m[1]), b(m[3]), b(m[1] - m[2]), 0.62, 0]) assert.equal(letter(a), 0, 'on all else there is: ' + a);
  assert.ok(G.LAMPS.includes('s = 0.2 * uSg') && G.HALO.includes('return uSg * ('), 'neither round the bay, where uSg is 0');
});

test('a stroke of a name says so in its light, only where the Strip\'s own walls are drawn, whose shader alone reads it', () => {
  const M = load(), G = M.glow; assert.equal(G.stroke(), 0); M.lvRoad = true; M.paint = { LVFACE: 'x' }; assert.equal(G.stroke(), G.STROKE); for (const lit of [0.3, 0.8, 1, 2.5]) { const g = Math.fround(-lit - G.STROKE); assert.ok(g < -0.5 * G.STROKE); assert.ok(Math.abs(g + G.STROKE + lit) < 1e-4, 'and its light comes back'); }
  for (const [f, n] of [['icons-lv2', 2], ['icons-lv4', 1]]) assert.equal((read('js/map3d/' + f + '.js').match(/ - (?:stroke\(\)|\(M3D\.glow \? M3D\.glow\.stroke\(\) : 0\))/g) || []).length, n, f); assert.ok(map.includes("GLO.LVMARK)") && map.includes('lvSg = max(0.0, floor(0.5 - vGlowA / ${GLO.STROKE}.0)); vGlow = vGlowA + ${GLO.STROKE}.0 * lvSg;'));
  // as that line reads it: 0 a thing with no mark, 1 a stroke, 2 a car's lamp, each with the light it carries back
  const S = G.STROKE, read1 = v => { v = Math.fround(v); const k = Math.max(0, Math.floor(0.5 - v / S)); return [k, v + S * k]; }; for (const [v, k, l] of [[0, 0, 0], [0.7, 0, 0.7], [70.5, 0, 70.5], [-2.5, 0, -2.5], [-2.5 - S, 1, -2.5], [-0.3 - S, 1, -0.3], [-3 - 2 * S, 2, -3], [-2.6 - 2 * S, 2, -2.6]]) { const [a, b] = read1(v); assert.equal(a, k, 'at ' + v); assert.ok(Math.abs(b - l) < 1e-4); }
  assert.ok(read('js/map3d/icons-lv2.js').includes('b.glow[i] = -g - 2 * stroke()'));
});

test('Las Vegas has a softer halo than the bay, lights drawn out on its streets only while they are wet, and its share of a wide light never passes 1, or the halo came to a hard ring', () => {
  const g = stage(); g.M.glow.U.x = 1; g.frame(true); const bay = Object.assign({}, g.uni('uGw')); assert.equal(g.uni('uSg'), 0); assert.ok(bay.y > 0); g.F.w = 0; g.M.glow.U.z = 1; g.frame(true); const lv = g.uni('uGw'); assert.equal(g.uni('uSg'), 1); assert.ok(lv.y > 0 && lv.z > 0, 'in rain'); assert.ok(Math.abs(lv.x / bay.x - g.M.glow.K.lv) < 1e-9 && g.M.glow.K.lv < 1);
  g.M.glow.U.x = 0; g.frame(true); assert.equal(g.uni('uGw').y, 0, 'dry: nothing'); assert.ok(g.uni('uGw').x > 0);
  assert.equal(g.P.state().halo.length, 6, 'the same six small pictures'); g.M.glow.U.z = 0; g.frame(true); assert.equal(g.P.state().halo, null);
  // the share of a wide light that is no window's, as HALO works it out: two lights of two colours blurred into one another, whose brightest parts add up to more than the brightest part of the sum
  const H = g.M.glow.HALO, q = Number(/float full = 1\.0 \/ \(1\.0 \+ ([\d.]+) \* max\(w\.r, max\(w\.g, w\.b\)\) \* \(1\.0 - kw\)\);/.exec(H)[1]), clamp = /if \(uSg > 0\.0\) \{ kb = min\(kb, 1\.0\); kw = min\(kw, 1\.0\); \}/.test(H); assert.ok(clamp);
  const full = (sg, rgb, a) => { let kw = a / Math.max(...rgb); if (sg > 0 && clamp) kw = Math.min(kw, 1); return 1 / (1 + q * Math.max(...rgb) * (1 - kw)); }, two = k => [k, 0.6 * k, k]; assert.ok(full(0, two(0.5), 0.5 + 1 / q) > 1e6, 'where the ring was'); for (const k of [0.02, 0.1, 0.5, 1]) for (const a of [0, 0.5 * k, k, k + 1 / q, 2 * k]) { const v = full(1, two(k), a); assert.ok(v > 0 && v <= 1, k + ' ' + a); }
});

test('Las Vegas with the last stage given up: the halo from the frame\'s own picture, at its softer strength; its small ones are told where they are before the lights are picked out, from the first frame; and all of it goes with the day', () => {
  for (const on of [false, true]) { const g = stage(); g.F.w = 0; g.M.glow.U.z = 1; g.frame(on); assert.deepEqual(g.S.picked, [1], 'as the lights are picked out in the first frame, ' + on); g.F.w = 1; g.M.glow.U.z = 0; g.frame(on); assert.deepEqual(g.S.picked, [1, 0], 'and in the first one back round the bay'); }
  const g = stage(); g.F.w = 0; g.M.glow.U.z = 1; g.M.glow.U.x = 1; const t = g.frame(false); assert.ok(t, 'into a picture, not straight to the canvas'); assert.equal(g.live().length, 7, 'the picture and the halo\'s six'); assert.equal(g.P.state().halo.length, 6); { const h = stage(); h.F.w = 0; h.M.glow.U.z = 1; h.frame(true); assert.ok(g.uni('uGw').x > 0 && Math.abs(g.uni('uGw').x - h.uni('uGw').x) < 1e-9, 'as strong as with the stage'); } assert.equal(g.uni('uSg'), 1); const n = g.S.made; g.frame(false); assert.equal(g.S.made, n);
  g.M.glow.U.z = 0; assert.equal(g.frame(false), null, 'by day straight to the canvas'); assert.equal(g.live().length, 0);
});

test('a row of the Strip\'s lamps that runs away from us: single lights at any distance, dark between them, and never a bar; from above, and round the bay, as they were', () => {
  const G = load().glow, r = G.LAMP.row, num = re => Number(re.exec(r)[1]), S = num(/log2\(([\d.]+) \* uMin/), top = num(/, 0\.0, ([\d.]+)\), room/), wide = num(/room = ([\d.]+) \* gap \* exp2\(thin\)/), least = num(/max\(room, ([\d.]+) \* uMin\)/), up = num(/exp2\(([\d.]+) \* thin\), max/), most = num(/max\(1\.0, ([\d.]+) \/ vFade\)/), uMin = 4;
  assert.ok(r.includes('vFade *= mix(1.0, min(min(1.0, room / gl_PointSize) * exp2(0.9 * thin), max(1.0, 0.85 / vFade)) * clamp((aRow.z - 1.0) * 10.0 + 1.0 - thin, 0.0, 1.0), m3dGlu.z)'), 'the numbers here are theirs'); const lamp = (gap, rank, was, F = 1) => { const thin = Math.max(0, Math.min(top, Math.log2(S * uMin / gap))), room = wide * gap * 2 ** thin, size = Math.min(was, Math.max(room, least * uMin)); return { thin, size, k: Math.min(Math.min(1, room / size) * 2 ** (up * thin), Math.max(1, most / F)) * Math.max(0, Math.min(1, rank + 1 - thin)) }; };
  // the light along the row, disc over disc, as LAMP.light draws one: how much is left halfway between two lights, of the brightest there is
  const sm = (e, f, x) => { const t = Math.max(0, Math.min(1, (x - e) / (f - e))); return t * t * (3 - 2 * t); }, disc = (r, D) => { if (r >= 1) return 0; const R = r * D, e = 1 - r * r, h = 1 - sm(0, 0.34, R), sk = e * e / (1 + 7 * R * R); return 0.8 * h * h + sk * (0.28 + G.K.air * sm(1.35, G.K.disc, D)); };
  const rank = k => k % 2 ? 0 : k % 4 ? 1 : k % 8 ? 2 : k % 16 ? 3 : 4, dark = (gap, D, made) => { const row = []; for (let k = -64; k <= 64; k++) row.push([k * gap, made(gap, rank(Math.abs(k)))]); let hi = 0, lo = 1e9; for (let x = 0; x < 16 * gap; x += 0.5) { let v = 0; for (const [at, q] of row) v += q.k * disc(Math.abs(x - at) / (q.size / 2), D); hi = Math.max(hi, v); lo = Math.min(lo, v); } return lo / hi; };
  for (const D of [1, G.K.disc]) for (const gap of [40, 28, 21, 15, 12, 8, 6, 4, 3, 1.5]) assert.ok(dark(gap, D, (g, q) => lamp(g, q, 60)) < 0.2, 'dark between them at ' + gap); assert.ok(dark(3, 1, () => ({ size: 60, k: 1 })) > 0.95, 'without it: a bar');
  const l = lamp(200, 0, 60); assert.equal(l.size, 60); assert.equal(l.k, 1); assert.ok(map.includes("l.row ? [l.row[0], l.row[1], 1 + 0.1 * l.row[2]] : [0, 0, l.car ? 2 : 0]")); assert.ok(read('js/map3d/icons-lv2.js').includes('k % 2 ? 0 : k % 4 ? 1 : k % 8 ? 2 : k % 16 ? 3 : 4]')); assert.deepEqual(G.LAMP.none, [0, 0, 0], 'any other light');
  // a far lamp's brightest point keeps its gold however many it stands for: red does not run over, and green stays well under it (#ffcf6b, as light adds up; LAMP.light at its middle, vDisc 1 as from afar)
  const q = /mix\(vTint, vec3\(1\.0, ([\d.]+), ([\d.]+)\), 0\.5 \* h2\) \* \(\.80 \* h2 \* h2\) \+ mix\(vTint \* vTint, vTint, 0\.45 \+ 0\.4 \* sk\) \* \(sk \* \(([\d.]+) \+/.exec(G.LAMP.light('')); assert.ok(q); const T = [1, 0.624, 0.147], hot = [1, +q[1], +q[2]], core = F => T.map((t, i) => Math.min(1, F * (0.8 * (t + hot[i]) / 2 + +q[3] * (0.15 * t * t + 0.85 * t))));
  for (const F of [0.12, 0.3, 0.6, 0.85, 1]) for (const gap of [40, 15, 8, 4, 2, 1]) { const v = F * lamp(gap, 4, 60, F).k; assert.ok(v <= Math.max(F, most) + 1e-9, 'never past a near lamp\'s, ' + F + ' ' + gap); if (gap < 15) { const [R, g] = core(v); assert.ok(R < 0.95 || F > most, 'red ' + R); assert.ok(g < 0.8 * R, 'gold, not a pale yellow'); } }
  assert.ok(core(0.85 * 2 ** (up * 2))[1] >= 1, 'without that: red and green both run over');
});

// the Strip's street as js/map3d/icons-lv2.js builds it, on level ground from one end of the land to the other: its parts, each with its lights and its lanes
function strip() {
  const window = { M3D: { hx: () => 1.25 } }, run = f => new Function('window', 'location', 'console', 'document', 'M3D', 'Geom', 'GEO', 'THREE', read(f))(window, { search: '' }, { log() {}, warn() {} }, undefined, window.M3D, window.Geom, window.GEO, { BufferAttribute: class { constructor(array, n) { this.array = array; this.n = n; } } }); for (const f of ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js', 'js/map3d/glow.js', 'js/map3d/icons-lv2.js']) run(f);
  const { Geom } = window, made = [], at = (x, z) => Geom.proj([-115.17 + x / (111320 * Math.cos(36.11 * Math.PI / 180)), 36.11 - z / 111320]), z0 = at(0, 3700)[1], z1 = at(0, -4400)[1];
  class B { constructor() { this.pos = []; this.uv = []; this.glow = []; this.names = []; this.lights = []; made.push(this); } id() { return 0; } circ() {} loft() {} lathe() {} light(p, kind, size) { this.lights.push({ x: p[0], y: p[1], z: p[2], kind, size }); } tri(m, a, b, c) { this.pos.push(...a, ...b, ...c); this.glow.push(0, 0, 0); this.uv.push(0, 0, 0, 0, 0, 0); } finish() { const attributes = { position: { array: Float32Array.from(this.pos) } }; return { lights: this.lights, geometry: { attributes, setAttribute(k, v) { attributes[k] = v; } } }; } }
  const parts = window.M3D.lvRoad(B, (x, z) => z < z0 && z > z1 ? 'P' : '', () => 0.1, []); return { parts, UM: Geom.UNIT_M };
}

test('how far apart a street\'s lamps are held to stand is how far apart they do: every 96 m on the Strip, every 256 m on each side of a street across it, and the ones that are left are evenly spread', () => {
  const G = load().glow, ROW = Number(/float gap = ([\d.]+) \* length\(cross\(vec3\(aRow\.x, 0\.0, aRow\.y\), sight\)\)/.exec(G.LAMP.row)[1]), { parts, UM } = strip(), kinds = {};
  for (const l of parts.flatMap(p => p.lights)) if (l.row) { const by = Math.hypot(l.row[0], l.row[1]), k = by.toFixed(2); (kinds[k] = kinds[k] || []).push(l); } const names = Object.keys(kinds).sort(); assert.deepEqual(names, ['1.00', '2.67']); assert.ok(kinds['1.00'].length > 100 && kinds['2.67'].length > 20);
  for (const k of names) { const by = Number(k) === 1 ? 1 : 8 / 3, L = kinds[k], step = []; for (const a of L) { const ux = a.row[0] / by, uz = a.row[1] / by; let best = 1e9; for (const b of L) { const dx = b.x - a.x, dz = b.z - a.z, along = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux); if (along > 0.05 && side < 0.12 * along && side < 0.09) best = Math.min(best, along); } if (best < 1e9) step.push(best); }
    step.sort((a, b) => a - b); const mid = step[step.length >> 1]; assert.ok(step.length > 0.6 * L.length); assert.ok(Math.abs(mid / (ROW * by) - 1) < 0.03, k + ': ' + (mid * UM).toFixed(0) + ' m, held to ' + (ROW * by * UM).toFixed(0)); for (const r of [0, 1, 2]) assert.ok(L.some(l => l.row[2] === r)); }
});

test('the wet of the Strip\'s road dries towards its kerbs, towards a crossing\'s outer edge, and before the pieces that fade out: no light drawn out in it stops on a line', () => {
  const G = load().glow, m = /smoothstep\(0\.0, vLane\.w > 0\.5 \? ([\d.]+) : ([\d.]+), vLane\.z - \(vLane\.w > 0\.5 \? abs\(vLane\.x\) : 0\.0\)\) \* smoothstep\(0\.0, ([\d.]+), vSide\.w\);/.exec(G.LVROAD.color); assert.ok(m); const [kerb, edge, end] = m.slice(1).map(Number), sm = (w, x) => { const t = Math.max(0, Math.min(1, x / w)); return t * t * (3 - 2 * t); };
  const { parts, UM } = strip(), wet = (L, S) => sm(L[3] > 0.5 ? kerb : edge, L[2] - (L[3] > 0.5 ? Math.abs(L[0]) : 0)) * sm(end, S[3]), at = (a, i) => [...a.array.slice(i * 4, i * 4 + 4)], road = parts.filter(p => p.geometry.attributes.aLane); let lanes = 0, cross = 0, wetEnough = 0;
  for (const p of road) { const { aLane, aSide, aEnd } = p.geometry.attributes, n = aLane.array.length / 4; for (let i = 0; i < n; i++) { const L = at(aLane, i), S = at(aSide, i); if (aEnd) { assert.ok(sm(end, S[3]) < 0.01, 'dry where it is see-through'); continue; } if (L[3] > 0.5) { lanes++; assert.ok(wet(L, S) < 1e-3, 'dry at the kerb'); if (wet([0, 0, L[2], L[3]], S) > 0.999) wetEnough++; } else { cross++; assert.equal(S[0], 1, 'every piece of a crossing says where its edge is'); assert.ok(L[2] > -1e-6 && L[2] * UM < 29); } } }
  assert.ok(road.some(p => p.geometry.attributes.aEnd) && lanes > 100 && cross > 40); assert.ok(wetEnough > 0.7 * lanes, 'and wet between: ' + wetEnough + ' of ' + lanes); assert.ok(road.filter(p => !p.geometry.attributes.aEnd).some(p => { const { aLane } = p.geometry.attributes; for (let i = 0; i < aLane.array.length; i += 4) if (aLane.array[i + 3] < 0.5 && Math.abs(aLane.array[i + 2]) < 1e-6) return true; return false; }), 'a crossing has an outer edge');
  // and what is hardly wet has the dry mark: on the way from the one to the other lies the mark of a name's strokes
  const [, lo, hi, , dry] = /m3dWs > ([\d.]+) \? mix\([\d.]+, ([\d.]+), (m3dWs)\) : ([\d.]+)\)/.exec(G.LVROAD.mark), a = 1 - (+dry + (+hi - +dry) * +lo); assert.ok(a < G.SIGN - 0.02 && a > 0.82, 'and there no light is drawn out yet: ' + a);
});

test('the Strip\'s road: every place its marks go into the shader is found, and one that is not is said', () => {
  const std = { vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n#include <dithering_fragment>\n}' };
  const a = map.indexOf('    const DECK_FN = `'), b = map.indexOf('    // the freeways\' close look', a), c = map.indexOf('    const lvRoadMark = '), d = map.indexOf('    // the Strip\'s street (its roadway', c); assert.ok(a > 0 && b > a && c > b && d > c);
  const G = load().glow, said = []; class Mat { constructor(o) { Object.assign(this, o); this.defines = {}; } clone() { return new Mat(this); } }
  const { deckMat, lvRoadMark } = new Function('THREE', 'M3D', 'PT', 'GLO', 'winTex', 'paneU', 'TWR_FN', 'land', 'location', 'console', map.slice(a, b) + map.slice(c, d) + '\nreturn { deckMat, lvRoadMark };')({ MeshStandardMaterial: Mat }, { glow: G }, { NROAD: () => '' }, G, null, {}, '', {}, { search: '' }, { warn: q => said.push(q) });
  const made = std => { const s = Object.assign({ uniforms: {} }, std); deckMat.onBeforeCompile(s); const was = Object.assign({}, s); lvRoadMark(s); return [s, was]; }, [s, was] = made(std), R = G.LVROAD; assert.deepEqual(said, []);
  for (const t of [R.color, R.mark]) { assert.ok(!was.fragmentShader.includes(t)); assert.equal(s.fragmentShader.split(t).length, 2, 'once'); } assert.ok(s.fragmentShader.indexOf(R.color) > s.fragmentShader.indexOf('diffuseColor.rgb, gold') && s.fragmentShader.indexOf(R.mark) > s.fragmentShader.indexOf('#include <opaque_fragment>'));
  for (const k of ['vertexShader', 'fragmentShader']) assert.ok(s[k].includes('varying vec4 vSide;') && !s[k].includes('varying vec3 vSide;')); assert.ok(s.vertexShader.includes('vSide = aSide;'));
  made(Object.assign({}, std, { fragmentShader: std.fragmentShader.replace('#include <dithering_fragment>', '') })); assert.equal(said.length, 1); made(Object.assign({}, std, { fragmentShader: std.fragmentShader.replace('#include <color_fragment>', '') })); assert.equal(said.length, 2);
});

test('the Strip\'s road is no source, dry or wet, and only wet has the mark the lights are drawn out on; a line or a logged road laid over the ground there leaves the mark under it as it is', () => {
  const G = load().glow, [d, w] = /mix\(([\d.]+), ([\d.]+), m3dWs\)/.exec(G.LVROAD.mark).slice(1).map(Number), src = v => v < 0.35 ? 1 : Math.max(0, Math.min(1, (v - 0.9) * 10)), sm = (e, f, x) => { const t = Math.max(0, Math.min(1, (x - e) / (f - e))); return t * t * (3 - 2 * t); }, street = v => sm(0.42, 0.60, v) * (1 - sm(0.64, 0.84, v)), b = v => Math.round(255 * (1 - v)) / 255;
  assert.ok(src(b(d)) < 0.02); assert.equal(street(b(d)), 0); assert.equal(src(b(w)), 0); assert.ok(street(b(w)) > 0.999); assert.ok(/m3dWs = m3dGlu\.x \* m3dGlu\.z \*/.test(G.LVROAD.color), 'by night, in rain, and there alone'); const T = { CustomBlending: 5, NormalBlending: 1, SrcAlphaFactor: 's', OneMinusSrcAlphaFactor: '1-s', ZeroFactor: 0, OneFactor: 1 }; load.window.THREE = T; const m = G.over({}); assert.deepEqual([m.blending, m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha], [5, 's', '1-s', 0, 1]); assert.equal(G.over({}, false).blending, 1);
  assert.ok(map.includes('if (GLO && i >= 0 && HOODS[i].cx > land.VEGAS_X) GLO.over(m)')); assert.ok(read('js/map3d/logroads.js').includes('if (env.keep) for (const m of ms) env.keep(m.material)'));
});

test('the Strip\'s lamp pools: its gold lamps alone, by night and near, and nothing with ?m3d-glow=old; from low over the road they fade, seen edge on', () => {
  const i = map.indexOf('function lvPools(p)'), body = map.slice(i, map.indexOf('\n    function ', i + 1)); assert.ok(map.includes('p.pools.visible = c.d < 16 && GLO.U.z > 0'));
  const run = (GLO, lights) => { made.length = 0; new Function('GLO', 'M3D', 'THREE', 'LVP', 'p', body + '\nlvPools(p);')(GLO, { far: {}, post: null }, {}, {}, { land: 1, lights, mesh: { add() {} } }); return made; }, made = [];
  const L = [{ x: 1, y: 2, z: 3, kind: 'gold', size: 0.5, row: [0, 1, 0] }, { x: 4, y: 5, z: 6, kind: 'white' }, { x: 7, y: 8, z: 9, kind: 'gold' }, { x: NaN, y: 0, z: 0, kind: 'gold' }], glo = { U: { z: 1 }, pools: (...a) => { made.push(a); return { visible: true, material: {} }; } };
  const [a] = run(glo, L); assert.deepEqual(a[1].map(q => q.slice(0, 3)), [[1, 2, 3], [7, 8, 9]], 'the gold ones that stand somewhere'); assert.ok(a[1].every(q => q.length === 10)); assert.match(a[7], /\* smoothstep\(0\.03, 0\.14, /); assert.equal(run(null, L).length, 0); assert.equal(run(glo, [L[1]]).length, 0, 'no gold lamp: no mesh');
});

test('with ?m3d-glow=old the shaders of the Strip\'s walls and of the measured buildings are, to the letter, the ones there are without the file', () => {
  const std = { vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>\n#include <dithering_fragment>\n}' };
  const world = (search, files) => { const window = {}, C = { log() {}, warn() {} }; class Image { set src(v) {} } window.M3D = { hx: () => 1.25 }; const run = f => new Function('window', 'location', 'Image', 'console', 'document', 'M3D', 'Geom', 'GEO', read(f))(window, { search }, Image, C, undefined, window.M3D, window.Geom, window.GEO); for (const f of files) run(f); return window; };
  const base = ['data/geo.js', 'data/info.js', 'js/geom.js', 'js/map3d/blocks.js', 'js/map3d/land.js'], tail = ['js/map3d/far.js', 'js/map3d/paint.js', 'js/map3d/buildings.js', 'js/map3d/real.js'];
  const texts = (search, glow) => { const w = world(search, [...base, ...(glow ? ['js/map3d/glow.js'] : []), ...tail]), M = w.M3D, out = { paint: M.paint.LVFACE }; assert.ok(out.paint.length > 1000);
    const mats = [], T = { ShaderLib: { standard: std }, MeshDepthMaterial: function () {}, MeshStandardMaterial: function (o) { Object.assign(this, o); this.defines = {}; mats.push(this); } }; M.real.gl(T, { uHeroL: { value: 0 } }, 'a'); const s = Object.assign({ uniforms: {} }, std); mats[0].onBeforeCompile(s); out.real = s.vertexShader + s.fragmentShader;
    const a = map.indexOf('    const builtMat = new THREE.MeshStandardMaterial('), b = map.indexOf('    // the roads\' structure: the same material', a), c = map.indexOf('    const lvMat = !(M3D.lvRoad'), d = map.indexOf('    const lvRoadMark', c); assert.ok(a > 0 && b > a && c > b && d > c);
    class Mat { constructor(o) { Object.assign(this, o); this.defines = {}; } clone() { return new Mat(this); } } M.lvRoad = true; const said = []; const made = new Function('THREE', 'M3D', 'PT', 'GLO', 'winTex', 'paneU', 'TWR_FN', 'console', map.slice(a, b) + map.slice(c, d) + '\nreturn { builtMat, lvMat };')({ MeshStandardMaterial: Mat }, M, M.paint, M.glow || null, null, {}, '', { warn: q => said.push(q) }); assert.deepEqual(said, [], 'every place found');
    for (const k of ['builtMat', 'lvMat']) { const q = Object.assign({ uniforms: {} }, std); made[k].onBeforeCompile(q); out[k] = q.vertexShader + q.fragmentShader; } return out; };
  const old = texts('?m3d-glow=old', true), none = texts('?x', false), now = texts('?x', true); for (const k in none) { assert.ok(old[k] === none[k], k); assert.ok(!/m3dGlu|m3dGs|m3dWs|m3dHeat|m3dRoom|lvSg|vGlowA/.test(old[k]), k); assert.ok(now[k] !== none[k], k + ' differs with the glow'); }
});

test("a car's lamps in Las Vegas keep their own size and a bright middle; that middle is a source of the halo on dry ground and on a wet road alike, and a small one beside a street lamp's", () => {
  const G = load().glow, m = /aRow\.z > 1\.5\) \{ float was = gl_PointSize \/ vDisc; gl_PointSize = mix\(gl_PointSize, (.*?)was, m3dGlu\.z\); vDisc = mix\(vDisc, ([\d.]+), m3dGlu\.z\); vMark = 1\.0 - ([\d.]+) \* m3dGlu\.z; vCar = m3dGlu\.x \* m3dGlu\.z; \}/.exec(G.LAMP.row); assert.ok(m, 'the car lamp line is as the test knows it'); assert.equal(m[1], '', 'its own size');
  const f = /mix\(vMark \* clamp\(mix\(([\d.]+), ([\d.]+) \* h2 \* h2, m3dGlu\.x \* m3dGlu\.z\) \* h2 \* vFade, 0\.0, 1\.0\), ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), h2 \* vFade\), vCar\)/.exec(G.LAMP.light('')); assert.ok(f); const [dry, wetK, whole, e0, e1] = f.slice(1).map(Number), cl = v => Math.max(0, Math.min(1, v)), sm = (e, g, x) => { const t = cl((x - e) / (g - e)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const src = v => v < 0.35 ? 1 : cl((v - 0.9) * 10), byte = v => Math.round(255 * Math.min(1, v)) / 255, blend = (mark, under) => byte(under * (1 + byte(mark)));   // (as LAMPS reads what lamp() has blended)
  // the light itself, over a road of 0.2 (LAMP.light), and what LAMPS makes of how bright it is
  assert.ok(G.LAMPS.includes('warm = smoothstep(0.10, 0.34, c.r - c.b)') && G.LAMPS.includes('(s * smoothstep(mix(0.72, 0.52, warm), mix(0.95, 0.88, warm), m))')); const bright = (q, r, F) => { const R = r * q.disc, e = 1 - r * r, h = 1 - sm(0, 0.34, R), sk = e * e / (1 + 7 * R * R), c = q.tint.map((t, i) => Math.min(1, 0.2 + F * (mix(t, [1, 0.9, 0.74][i], 0.5 * h) * 0.8 * h * h + mix(t * t, t, 0.45 + 0.4 * sk) * sk * (0.28 + G.K.air * sm(1.35, G.K.disc, q.disc))))), w = sm(0.10, 0.34, c[0] - c[2]); return sm(mix(0.72, 0.52, w), mix(0.95, 0.88, w), Math.max(...c)); };
  const at = (q, r, under, rain, F) => { const h = 1 - sm(0, 0.34, r * q.disc), a = q.mark * cl(mix(dry, wetK * h * h, rain) * h * F), b = whole * sm(e0, e1, h * F); return src(blend(mix(a, b, q.car ? rain : 0), under)); };
  // how much of the picture is a source, and how much of a one, in shares of the disc of a light of size 1 (a street lamp's is drawn vDisc wider, LAMP.size; a car's at its own size)
  const area = (q, F, under, rain) => { let s = 0; for (let i = 0; i < 400; i++) { const r = (i + 0.5) / 400; s += at(q, r, under, rain, F) * bright(q, r, F) * 2 * r / 400; } return s * (q.size * (q.car ? 1 : q.disc)) ** 2; }, ground = { dry: [0.9, 0], wet: [0.62, 1], 'its own body in rain': [0.9, 1], 'half wet': [0.76, 0.5], damp: [0.844, 0.2] };
  const lv = read('js/map3d/icons-lv2.js'), lamp = { disc: G.K.disc, mark: 1, tint: [1, 0.624, 0.147], size: +/i % 6 === 0 \? 0\.85 : ([\d.]+), q => junction/.exec(lv)[1] }, car = (k, tint) => ({ car: true, disc: +m[2], mark: 1 - +m[3], tint, size: +new RegExp("\\['" + k + "', -?1, [\\d.]+, '\\w+', ([\\d.]+)\\]").exec(lv)[1] }); assert.equal(lamp.size, 0.5);
  for (const q of [car('lvHead', [0.823, 0.888, 1]), car('lvTail', [1, 0.070, 0.042])]) for (const F of [0.81, 1]) { const one = area(q, F, ...ground.dry), most = area(lamp, F, ...ground.dry); assert.ok(one > 0, 'not none'); for (const [k, g] of Object.entries(ground)) { assert.ok(at(q, 0, ...g, F) > 0.99, 'a source at the core, ' + k); const A = area(q, F, ...g); assert.ok(A > 0.5 * one && A < 1.1 * one, 'about the same small glow as on dry ground, ' + k + ': ' + (A / one).toFixed(2)); assert.ok(A < 0.2 * most, 'well under a street lamp\'s, ' + k + ': ' + (A / most).toFixed(2)); }
    assert.equal(at(q, 0.34, ...ground.wet, F), 0, 'and the road round the car keeps its shine'); assert.ok(blend(whole * sm(e0, e1, (1 - sm(0, 0.34, 0.27 * q.disc)) * F), 0.62) < 0.64, 'no dark bubble'); }
});
