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
  const T = { CustomBlending: 5, OneFactor: 'one', DstAlphaFactor: 'dst', ZeroFactor: 'zero' }, M = {}; load.window.THREE = T; G.lamp(M); const k = Number((/gl_FragColor\.a = (?:([\d.]+) \* )?m3dGlu\.y \* clamp\(4\.0 \* h2 \* vFade, 0\.0, 1\.0\)/.exec(G.LAMP.light('')) || [])[1] || 1);
  const f = (n, s, d) => ({ one: 1, zero: 0, dst: d }[n]), over = (d, n = 1) => { for (; n > 0; n--) d = Math.round(255 * Math.min(1, k * f(M.blendSrcAlpha, k, d) + d * f(M.blendDstAlpha, k, d))) / 255; return d; };
  assert.ok(src(over(a(0, 0))) > 0.999, 'a lamp before a wall is a source'); assert.ok(src(over(a(0, 1))) > 0.999, 'and before a wet street'); assert.equal(street(over(a(0, 1))), 0, 'which is then not drawn out in it'); assert.ok(src(over(a(1, 0))) > 0.999);
  for (let n = 1; n < 12; n++) { assert.equal(src(over(0, n)), 1, n + ' lamps over one another on the water'); assert.equal(street(over(0, n)), 0); }
});

test('no smoothstep with its two edges the wrong way round, which GLSL leaves undefined', () => {
  const G = load().glow, all = [G.COMMON, G.MARK, G.WIN, G.LAMP.size, G.LAMP.light(''), G.LAMPS, G.HALO, G.STREAKS, G.LVWIN, G.LVPANE, G.LVMARK].join('\n'), num = '(?:vec2\\()?([\\d.]+)(?:, ([\\d.]+))?\\)?'; let n = 0;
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
  const S = { size: [2560, 1600], live: new Set(), made: 0, bad: null, lost: false, ran: new Set(), drawn: [] }, F = { w: 1 }, state = { x: 1, y: 0 };
  const THREE = { Vector2: V, Vector3: V, Vector4: V, Matrix4: V, Color: V, BufferGeometry: class { setAttribute() { return this; } dispose() {} }, BufferAttribute: class {}, DepthTexture: class { dispose() {} }, ShaderChunk: {}, RedFormat: 1, RGFormat: 2, RGBAFormat: 4, Scene: class { constructor() { this.children = []; } add(m) { this.children.push(m); } }, Camera: class {},
    ShaderMaterial: class { constructor(q) { Object.assign(this, q); } dispose() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }, WebGLRenderTarget: class { constructor(w, h, q) { Object.assign(this, q, { isWebGLRenderTarget: true, width: w, height: h, texture: { format: q.format, of: this }, viewport: new V(0, 0, w, h), scissor: new V(0, 0, w, h), scissorTest: false }); S.live.add(this); S.made++; } dispose() { S.live.delete(this); } } };
  const gl = { getError: () => 0, isContextLost: () => S.lost }, scene = { fog: null }; let to = null;
  const renderer = { capabilities: { isWebGL2: true }, info: { render: { calls: 0, triangles: 0 } }, getContext: () => gl, getDrawingBufferSize: v => v.set(...S.size), setRenderTarget(t) { assert.ok(!t || S.live.has(t), 'not into a picture let go'); to = t; }, properties: { get: m => ({ currentProgram: S.ran.has(m) ? { diagnostics: S.bad && S.bad(m) ? { runnable: false } : undefined } : undefined }) },
    render(s) { if (s === scene) { S.drawn.push(to); return; } const m = s.children[0].material; S.ran.add(m); for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.of) assert.ok(S.live.has(v.of), 'no picture let go is read: ' + k); } } };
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
  const G = load().glow, m = /lvSg > 0\.5 \? ([\d.]+) : vGlow < 0\.0 \? 0\.0 : twK > 6\.5 \? ([\d.]+) - ([\d.]+) \* clamp\(m3dGs, 0\.0, 1\.0\) : vGlow > 0\.0 \? ([\d.]+) : ([\d.]+)\);/.exec(G.LVMARK).slice(1).map(Number), b = v => Math.round(255 * (1 - v)) / 255, src = v => Math.max(0, Math.min(1, (v - 0.9) * 10));
  assert.ok(src(b(m[1])) < 0.02 && src(b(m[4])) < 0.02, 'a wall'); assert.ok(src(b(m[1] - m[2])) > 0.6 && src(b(m[1] - m[2])) < 0.74, 'a lit window'); assert.ok(src(b(m[3])) < 0.5); const sign = b(m[0]); assert.ok(Math.abs(sign - G.SIGN) < 0.003); assert.equal(src(sign), 0);
  for (const s of [G.HALO, G.LAMPS]) assert.ok(s.includes('- ' + G.SIGN + ')'), 'the number is theirs'); const letter = a => { const t = Math.max(0, Math.min(1, (Math.abs(a - G.SIGN) - 0.012) / 0.018)); return 1 - t * t * (3 - 2 * t); }; assert.ok(letter(sign) > 0.999, 'no halo on a letter'); for (const a of [1, b(m[1]), b(m[3]), b(m[1] - m[2]), 0.62, 0]) assert.equal(letter(a), 0, 'on all else there is: ' + a);
  assert.ok(G.LAMPS.includes('s = 0.2 * uSg') && G.HALO.includes('return uSg * ('), 'neither round the bay, where uSg is 0');
});

test('a stroke of a name says so in its light, only where the Strip\'s own walls are drawn, whose shader alone reads it', () => {
  const M = load(), G = M.glow; assert.equal(G.stroke(), 0); M.lvRoad = true; M.paint = { LVFACE: 'x' }; assert.equal(G.stroke(), G.STROKE); for (const lit of [0.3, 0.8, 1, 2.5]) { const g = Math.fround(-lit - G.STROKE); assert.ok(g < -0.5 * G.STROKE); assert.ok(Math.abs(g + G.STROKE + lit) < 1e-4, 'and its light comes back'); }
  for (const [f, n] of [['icons-lv2', 2], ['icons-lv4', 1]]) assert.equal((read('js/map3d/' + f + '.js').match(/ - (?:stroke\(\)|\(M3D\.glow \? M3D\.glow\.stroke\(\) : 0\))/g) || []).length, n, f); assert.ok(map.includes("GLO.LVMARK)") && map.includes('lvSg = step(vGlowA, -0.5 * ${GLO.STROKE}.0)'));
});

test('Las Vegas has a softer halo than the bay, no light drawn out on wet streets, and its share of a wide light never passes 1, or the halo came to a hard ring', () => {
  const g = stage(); g.M.glow.U.x = 1; g.frame(true); const bay = Object.assign({}, g.uni('uGw')); assert.equal(g.uni('uSg'), 0); assert.ok(bay.y > 0); g.F.w = 0; g.M.glow.U.z = 1; g.frame(true); const lv = g.uni('uGw'); assert.equal(g.uni('uSg'), 1); assert.equal(lv.y, 0); assert.ok(Math.abs(lv.x / bay.x - g.M.glow.K.lv) < 1e-9 && g.M.glow.K.lv < 1);
  assert.equal(g.P.state().halo.length, 6, 'the same six small pictures'); g.M.glow.U.z = 0; g.frame(true); assert.equal(g.P.state().halo, null); assert.ok(g.M.glow.HALO.includes('if (uSg > 0.0) { kb = min(kb, 1.0); kw = min(kw, 1.0); }'));
});

test('the Strip\'s lamp pools: its gold lamps alone, by night and near, and nothing with ?m3d-glow=old', () => {
  assert.match(map, /function lvPools\(p\) \{ if \(!GLO \|\| !p\.land \|\| p\.pools\) return; const L = \(p\.lights \|\| \[\]\)\.filter\(l => l\.kind === 'gold'/); assert.ok(map.includes('p.pools.visible = c.d < 16 && GLO.U.z > 0'));
});
