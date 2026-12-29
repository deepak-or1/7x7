// Seven by Seven, the 3D map: the log's own roads. Loaded only when the 3D map is wanted (index.html), with the other js/map3d files.
// The flat map (js/map.js) draws a logged road with its quiet rules, takes taps on it, shows the open road's photos as prints pinned to
// points on it and lets a print be dragged along it. This is the same on the 3D map (js/map3d.js makes it once and drives it: the
// block "the log's own roads" there), from the same five options the app passes either engine:
//   o.roads()          [{ id, xy, been, name, len }], xy the road's lines in map units; the same array until a road changes
//   o.selectedRoad()   the open road's id, or null
//   o.roadPins()       the open road's pins [{ pid, x, y, placed }], map units
//   o.roadPhoto(pid)   { d } the photo's thumb as a data URL, or null while it loads
//   o.onPinDrag(pid, phase, x, y)
// With no road in the log nothing is made here: no mesh, no material, no buffer, and the map draws exactly as it did.
//
// The drawing. Every road is one ribbon lying on the ground the engine draws: its lines are thinned to what the zoom can show
// (LV, four bands of zoom: a road far away costs a few points however long it is) and cut again where the ground between two points
// bends away from the straight line between them; close in (the last band, near the middle of the view) each piece is cut at the
// lines of the ground's own lattice (js/map3d/relief.js drape), so it lies in the very triangles that are drawn. A point carries the
// ground's height under it and the ground's slope out to either side (read under both edges), so the ribbon leans with a cross slope.
// The width is set in the vertex shader, as the highways' ribbons set theirs (js/map3d.js rdFarMat): a width in pixels times the ground
// a pixel covers at that vertex's own depth, divided by how much the view's tilt foreshortens that direction, so a road is as wide on
// screen at its far end as at the middle of the view, whatever way it runs. It is drawn a hair above the ground and as deep as a point
// a little higher, both growing with the distance (uLift), so it neither fights the ground's triangles nor floats.
// All the roads are one geometry and one draw call: their triangles stand in the buffer in the order the flat map strokes them
// (not explored: casings, lines; explored: casings, lines), and what the zoom decides (width, the casing from k 12, the roads not
// explored yet from k 13) is a few uniforms, so a zoom rebuilds nothing. The open road is drawn again above them by a second mesh on
// the same buffers (its own short index list), and left out of the first; a third, without the depth test and under both, draws
// faint dashes where a hill or a building hides the open road, and close in every road. Three draw calls at most.
// Made in slices of a few milliseconds from a timer, only while the map rests (never under a finger or in a flight), and again only
// when a road's shape or its explored state changes or the zoom enters another band; the theme is two colours in the uniforms.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {};
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), NONE = [], DEG = Math.PI / 180;
  // ---- the quiet rules, by the map's zoom k (screen px per map unit at the middle of the view): js/map.js RD_*, the same numbers ----
  const RD_W = [[0.7, 1.3], [6, 2.2], [20, 3.4], [80, 4.4]], RD_A = [[1, .9], [6, 1]];   // an explored road's width (px) and opacity
  const RD_CASE = [12, 14], RD_ND = [13, 14.5], RD_NAME_K = 14, RD_HIT_K = 6;            // the casing fades in over k 12-14; roads not explored yet over 13-14.5; names from 14; taps from 6
  const RD_BEND = .9, RD_GAP = 4, SEL_K = 1.25, SEL_MIN = 2.6, ND_W = .6, ND_A = .6;    // most bend over a name (rad), its clearance (px); the open road's width; a road not explored yet
  const byLogK = (pts, k) => { if (!(k > pts[0][0])) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (k <= pts[i][0]) { const a = Math.log(pts[i - 1][0]), t = (Math.log(k) - a) / (Math.log(pts[i][0]) - a); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; } return pts[pts.length - 1][1]; };
  const rampLog = (k, a, b) => k <= a ? 0 : k >= b ? 1 : Math.log(k / a) / Math.log(b / a);
  // ---- the look (the pick from the mock-ups): the paper casing each side of the line (the flat map's 2.5 px in all), a thin dark edge outside it ----
  const CASE = 1.25, EDGE = 1, EDGE_A = [.5, .6], EDGE_C = ['#5a2a12', '#05080c'];      // (light, dark)
  const GHOST_A = .5, GHOST_K = [22, 28], DASH = 7, NAME_FAR = 2.5;                     // the dashes where a road is hidden: their opacity; from which zoom every road has them; a dash in px; a road is named no further off than this many times the camera's distance (as the engine's own names: further is in the haze)
  const SEE = 0.01;                                                                     // a point of a road counts as in sight when no hill stands in the line from the eye to a point this far above it (about its own lift: what is drawn there)
  const LIFT = [0.002, 0.3, 0.02, 2];                                                   // above the ground: map units and pixels' worth of ground; drawn as deep as a point this much higher still
  // ---- sampling, per band of zoom (k under 2, 2 to 8, 8 to 32, 32 and over): tol, how far a line may be straightened (map units: under half a
  // pixel at the band's closest zoom); hTol, how far the ground may stand off a piece's straight line; min and max, a piece's length; e, how far out the
  // ground's slope is read. The last band is used only near the middle of the view (FINE), the band before it everywhere else ----
  const BAND = [2, 8, 32], LV = [{ tol: .2, hTol: .1, min: 2, max: 16, e: 1.5 }, { tol: .05, hTol: .03, min: .5, max: 4, e: .4 }, { tol: .0125, hTol: .012, min: .12, max: 1, e: .1 }, { tol: .003, hTol: .004, min: .03, max: .4, e: .04, drape: true }];
  const FINE = 6, FAR = 96, FARC = 32, TRI_MAX = 60000, SLICE = 2.5;                    // the fine ground's squares (map units); from the two closer bands a road wholly further than FAR from the view's middle (read in squares of FARC) is sampled as in the band of k 2 to 8: far off, a long road costs no more than a short one; the most triangles of all roads together; a slice of work (ms)
  const DK_STEP = 0.35, DK_SIDE = 600, DK_OVER = 0.12, DK_RUN = 0.35, DK_EASE = 300;    // a road on one of the map's bridges: a point at least this often beside a deck (map units); how far to the side of a deck's line a road may run and still be the road on it (metres; a tenth of the deck's length where that is more); the deck this far above the road's own ground (the water, a strait's low land) over this share of the deck's clear length; the longest way beyond a deck's end over which the road finds its own course again (metres)
  const CLEAR = 0.1, HC = 1;                                                            // houses and trees keep this far from a road's middle (about 14 m); the squares of that test's grid
  const STEMS = [34, 50, 66], LEANS = [0, -22, 22, -40, 40, -58, 58];                   // a print's stem (px) and how far it may lean from straight up (degrees)
  const f2 = v => v.toFixed(2);
  const VS = `#include <common>
#include <fog_pars_vertex>
attribute vec2 aN;   // out from the middle of the line, on the ground (x, z), a unit long
attribute vec4 aP;   // [the corner's miter, the ground's rise per unit out, the length along the line, -1 / 1 the cap before the first point / after the last]
attribute vec4 aQ;   // [0 casing left, 1 casing right, 2 line left, 3 line right; 1 explored; the road's number; the place it lies on (-1: none)]
uniform float uInvG, uVex, uW, uA, uND, uCase, uSel, uPass, uGhostAll, uGhostA, uTexW, uOff, uFar;
uniform vec2 uView;
uniform vec4 uLift;
uniform sampler2D uPlace;
varying vec4 vR;     // [across the line, past its end (px), 1 line / 0 casing, opacity]
varying vec3 vHw;    // half widths in px: the line, with its casing, with the edge
varying float vLen;
void main() {
  float side = mod(aQ.x, 2.0), layer = floor(aQ.x * 0.5 + 0.01), sg = 1.0 - 2.0 * side, w = uW, al = 1.0;
  bool sel = uSel >= 0.0 && abs(aQ.z - uSel) < 0.5;
  if (uPass < 0.5) {            // every road but the open one
    if (sel) al = 0.0;
    else if (aQ.y > 0.5) al = layer > 0.5 ? uA : uCase * 0.85;
    else { w *= ${f2(ND_W)}; al = (layer > 0.5 ? ${f2(ND_A)} : uCase * ${f2(ND_A)}) * uND; }
  } else if (uPass < 1.5) {     // the open road: as an explored one, bolder, its casing at every zoom
    w = max(${f2(SEL_MIN)}, uW * ${f2(SEL_K)}); al = layer > 0.5 ? uA : 0.85;
  } else {                      // the dashes where a road is hidden
    if (sel) { w = max(${f2(SEL_MIN)}, uW * ${f2(SEL_K)}) * 0.8; al = uGhostA; }
    else { w *= (aQ.y > 0.5 ? 1.0 : ${f2(ND_W)}) * 0.8; al = aQ.y > 0.5 ? uGhostA * uGhostAll : 0.0; }   // (none under a road not explored yet: under its faint line they would band it where it is in plain sight)
  }
  if (al < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vR = vec4(0.0); vHw = vec3(0.0); vLen = 0.0; return; }
  float hw0 = 0.5 * w, hw = (layer > 0.5 ? hw0 : hw0 + ${f2(CASE + EDGE)}) + 0.75;   // (0.75: room for the soft edge)
  vec3 p = position;
  if (aQ.w >= 0.0) p.y += texture2D(uPlace, vec2((aQ.w + 0.5) / uTexW, 0.25)).a;   // it rises with a selected place (the fabric's texture of lifts)
  else if (aQ.w < -2.5) { float e = -3.0 - aQ.w, i = floor(e); p.y += texture2D(uPlace, vec2((i + 0.5) / uTexW, 0.25)).a * (1.0 - e + i); }   // (on a beach's edge: by its share)
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 0.001), upp = d * uInvG;                                    // the ground a pixel covers at this depth
  if (uPass > 1.5) al *= 1.0 - smoothstep(uFar * 2.2, uFar * 3.6, d);               // (the dashes only near: far off they would be specks in the haze, of roads behind every hill)
  vec4 c0 = projectionMatrix * mv, c1 = projectionMatrix * (modelViewMatrix * vec4(p + vec3(aN.x, aP.y, aN.y) * upp, 1.0));
  float f = clamp(length((c1.xy / c1.w - c0.xy / c0.w) * uView), 0.3, 1.25);       // how many pixels that much ground, out from the line, covers on screen: the tilt shortens it
  float off = hw * aP.x / f * upp;
  p.xz += aN * off + sg * vec2(aN.y, -aN.x) * (aP.w * hw * upp);
  p.y += aP.y * min(off, uOff) + uLift.x + uLift.y * upp / uVex;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vec4 up = projectionMatrix * (modelViewMatrix * vec4(p + vec3(0.0, uLift.z + uLift.w * upp / uVex, 0.0), 1.0));
  gl_Position.z = up.z / up.w * gl_Position.w;                                    // drawn where it lies, as deep as a point a little above it: the ground's own triangles never cut it
  vR = vec4(sg * hw, abs(aP.w) * hw, layer, al); vHw = vec3(hw0, hw0 + ${f2(CASE)}, hw0 + ${f2(CASE + EDGE)}); vLen = aP.z;
  #include <fog_vertex>
}`;
  const FS = `#include <common>
#include <fog_pars_fragment>
uniform vec3 uRoad, uPaper, uEdge;
uniform float uPass, uDash, uEdgeA, uPr;
varying vec4 vR;
varying vec3 vHw;
varying float vLen;
void main() {
  float r = length(vR.xy), a; vec3 col;
  if (vR.z > 0.5) { col = uRoad; a = clamp((vHw.x - r) * uPr + 0.5, 0.0, 1.0); }
  else { float e = clamp((r - vHw.y) * uPr + 0.5, 0.0, 1.0); col = mix(uPaper, uEdge, e); a = clamp((vHw.z - r) * uPr + 0.5, 0.0, 1.0) * mix(1.0, uEdgeA, e); }
  a *= vR.w;
  if (uPass > 1.5) a *= step(0.5, fract(vLen / uDash));
#ifdef USE_FOG
  a *= 1.0 - smoothstep(mix(fogNear, fogFar, 0.6), fogFar, vFogDepth);   // gone where the land is all haze: a road far off never stands in the sky
#endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
  // a line's points thinned (Douglas-Peucker, no recursion): the indices kept
  function thin(p, n, tol) {
    const keep = new Uint8Array(n), st = [0, n - 1], t2 = tol * tol; keep[0] = keep[n - 1] = 1;
    while (st.length) {
      const b = st.pop(), a = st.pop(); if (b - a < 2) continue;
      const ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, L = dx * dx + dy * dy; let bi = -1, bd = t2;
      for (let i = a + 1; i < b; i++) { const px = p[i * 2] - ax, py = p[i * 2 + 1] - ay; let t = L ? (px * dx + py * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - dx * t, ey = py - dy * t, d = ex * ex + ey * ey; if (d > bd) { bd = d; bi = i; } }
      if (bi >= 0) { keep[bi] = 1; st.push(a, bi, bi, b); }
    }
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(i); return out;
  }
  const segD2 = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + t * dx - px, y = ay + t * dy - py; return x * x + y * y; };
  const segT = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; const t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; return t < 0 ? 0 : t > 1 ? 1 : t; };
  const hitBoxes = (x0, y0, x1, y1, list, gap, n) => { for (let i = 0, m = n == null ? list.length : n; i < m; i++) { const q = list[i]; if (x0 < q[2] + gap && x1 > q[0] - gap && y0 < q[3] + gap && y1 > q[1] - gap) return true; } return false; };
  const segBox = (ax, ay, bx, by, x0, y0, x1, y1) => { if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return false; const dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1; for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (p === 0) { if (q < 0) return false; } else { const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } } return true; };

  // env: what js/map3d.js hands over. THREE; parent (the group that stands on the land); o (the app's options); placeU (the fabric's
  // texture of lifts: { uPlace, uTexW }); ground(x, z, q) -> q.h the ground's height, q.i the place (-1 none; under -2.5 a beach's ground that rises with a place by a share, js/map3d.js lrLift); h(i, x, z) a place's ground;
  // drape(i, segs) a line cut at that place's lattice (null: it has none); lift(i) how far a point whose q.i is i is raised; liftSum() of all; ground also sets q.w (1: over
  // the water); unit (metres in a map unit), decks() (the frames of the map's own bridges, js/map3d/models.js bridges().list, or null) and deckRev() (another number when they, or the ground under them, are others);
  // hidden(c, x, y, z, up) is the point behind a hill from camera c; colors() { road, name (a road's name: the road colour, a little deeper by day so it reads on the bold place colours), paper, ink, accent, halo, dark }; quiz(); still() may work
  // be done now; quality() the governor's level; kick() ask for a frame; again(T) make what stands near the roads again (T.touches(x0, z0, x1, z1));
  // measure(text, weight, size); printTex(id, p), makePrint(sq, tilt, sc, two, R), prSide(), prR(), tiltOf(id), PR_EDGE, PR_HOT, old (the prints on the
  // names' canvas); RM the reduced-motion query; fail(e); keep(material), or null: how it is laid over the picture, by night in Las Vegas (js/map3d/glow.js over)
  function make(env) {
    const THREE = env.THREE, o = env.o, now = () => performance.now();
    if (!THREE || !env.parent || !o || typeof env.ground !== 'function') throw new Error('the log\'s roads: nothing to stand on');
    let dead = false, src = null, valid = NONE, drawn = [], rev = 0, builtRev = -1, band = -1, fineKey = '', fineBox = null, coarse = 1, job = null, timer = 0;
    let ms = null, fineCell = '', farAt = null, colKey = '', selE = null, selKey = '', ghostKey = '', allDash = 0, kNow = 1, quiz = false, camRev = 0, hashed = null, hash = new Map(), hashOf = new Map();
    const geoOf = new Map(), sampOf = new Map(), sigs = new WeakMap(), camK = new Float64Array(12), G = { h: 0, i: -1 }, built = { band: -1, fine: '' };   // built: the band and the fine ground the buffers on screen were made for
    const stat = { builds: 0, ms: 0, slices: 0, worst: 0, step: 0, stepAt: '', samples: 0, tris: 0, queries: 0, again: 0, sampled: 0, lastSampled: [], layouts: 0 }; let phase = '';   // (step, stepAt: the longest single piece of work, and what it was; sampled: roads sampled, all told, and in the last build; layouts: the pins' full layouts)
    // a road's shape by its content, not by its arrays (the app makes new arrays for every road when anything of any road changes): its id and, for each
    // line, how many points and its first and last; what is kept per road (its lines, its samples, its squares in the houses' grid) is kept by this
    const sig = r => { let s = sigs.get(r.xy); if (s != null) return s; s = String(r.id); for (const ln of r.xy) { const n = Array.isArray(ln) ? ln.length : 0, a = n ? ln[0] : null, b = n ? ln[n - 1] : null; s += '|' + n + (a ? ':' + a[0] + ',' + a[1] : '') + (b ? ':' + b[0] + ',' + b[1] : ''); } sigs.set(r.xy, s); return s; };
    const U = { uInvG: { value: .001 }, uVex: { value: 1 }, uView: { value: new THREE.Vector2(1, 1) }, uPr: { value: 1 }, uW: { value: 1 }, uA: { value: 1 }, uND: { value: 0 }, uCase: { value: 0 }, uSel: { value: -1 },
      uGhostAll: { value: 0 }, uGhostA: { value: GHOST_A }, uFar: { value: 100 }, uDash: { value: 1 }, uOff: { value: 1 }, uLift: { value: new THREE.Vector4(LIFT[0], LIFT[1], LIFT[2], LIFT[3]) }, uRoad: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() },
      uEdge: { value: new THREE.Color() }, uEdgeA: { value: .5 }, uPlace: env.placeU.uPlace, uTexW: env.placeU.uTexW };
    const matOf = (pass, extra) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), U, { uPass: { value: pass } }), vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }, extra));
    // the three meshes, made with the first road: [every road, the open road, the dashes] (the dashes under both, without the depth test); all three drawn
    // after the fog bank's sheets (js/map3d/air.js, render orders 6 to 8): a road shows through the fog over a foggy place, as it was picked from the mock-ups
    function meshes() {
      if (ms) return ms;
      ms = [matOf(0), matOf(1), matOf(2, { depthTest: false })].map((m, i) => { const me = new THREE.Mesh(new THREE.BufferGeometry(), m); me.frustumCulled = false; me.renderOrder = i === 2 ? 20 : i === 0 ? 21 : 22; me.visible = false; me.castShadow = me.receiveShadow = false; env.parent.add(me); return me; });
      return ms;
    }
    // ---- a road across one of the map's own bridges (env.decks(): the frames of js/map3d/models.js). A bridge model is one straight deck high over the
    // water; the real road bows up to some hundreds of metres off that line, and the ground under it is the water. So a stretch of a road's line that
    // runs along a deck, inside its corridor, with its own ground well under the deck for DK_RUN of the deck's clear length is laid on the deck: its points moved sideways onto the
    // deck's middle and as high as the roadway's top (the ride's g, in place of env.ground); beyond the deck's end the road comes back to its own course on the ground.
    // A second line of the same road beside that deck (the other carriageway, where the two stand apart) is laid on it too, however short. A road that only passes under a bridge is beside it for a short way, and keeps its ground. decked(p, n):
    // the line with a point at least every DK_STEP beside a deck, { p, n, dk: per point 0 or the number of its ride, rides }, or null (near no deck) ----
    const UM = +env.unit || 0, sstep = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); let spanOf = new WeakMap(), deckV = env.deckRev ? env.deckRev() : 0;
    // the stretch of a deck that stands clear of the land (metres along it; null: none): from each end in, the first station where its roadway is above the ground
    function clearOf(f) {
      let v = spanOf.get(f); if (v !== undefined) return v; const up = x => { const q = f.P(x, 0, 0); env.ground(q[0], q[2], G); return f.top(x) > (G.w ? 0 : G.h) + 0.004; };
      let a = 0, b = f.L; while (a < f.L && !up(a)) a += 20; while (b > a && !up(b)) b -= 20; v = b - a >= 100 ? [a, b] : null; spanOf.set(f, v); return v;
    }
    function decked(p, n, also) {   // also: the decks another line of the same road is laid on (a Set), or null: on those a short run counts too
      const F = UM && env.decks ? env.decks() : null; if (!F || !F.length) return null; let dk = null, rides = null;
      for (const f of F) {
        if (!f || !f.A || !f.u || !f.n || typeof f.top !== 'function' || !(f.L > 0)) continue;
        const C = Math.max(DK_SIDE, f.L * 0.1), A = f.A, u = f.u, nn = f.n, tOf = (x, z) => ((x - A[0]) * u[0] + (z - A[1]) * u[1]) * UM, lOf = (x, z) => ((x - A[0]) * nn[0] + (z - A[1]) * nn[1]) * UM;
        const by = (ta, la, tb, lb, pad) => Math.max(ta, tb) >= -pad && Math.min(ta, tb) <= f.L + pad && Math.max(la, lb) >= -C && Math.min(la, lb) <= C;   // (a piece of the line touches the corridor, pad metres past its ends)
        let near = false; for (let i = 1, ta = tOf(p[0], p[1]), la = lOf(p[0], p[1]); i < n && !near; i++) { const tb = tOf(p[i * 2], p[i * 2 + 1]), lb = lOf(p[i * 2], p[i * 2 + 1]); near = by(ta, la, tb, lb, 0); ta = tb; la = lb; }
        const V = near ? clearOf(f) : null; if (!V) continue;
        // a point at least every DK_STEP on the pieces beside the deck (a long straight road spans a whole deck in one step), and one where a piece passes an end of the deck's clear stretch
        const xs = [p[0]], zs = [p[1]], ds = [dk ? dk[0] : 0];
        for (let i = 1, ta = tOf(p[0], p[1]), la = lOf(p[0], p[1]); i < n; i++) {
          const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2], bz = p[i * 2 + 1], tb = tOf(bx, bz), lb = lOf(bx, bz), d = dk && dk[i - 1] === dk[i] ? dk[i] : 0;
          if (by(ta, la, tb, lb, DK_EASE)) { const m = Math.min(4000, Math.ceil(Math.hypot(bx - ax, bz - az) / DK_STEP)), cut = []; for (let q = 1; q < m; q++) cut.push(q / m); for (const v of V) { const s = (v - ta) / (tb - ta); if (s > 1e-6 && s < 1 - 1e-6) cut.push(s); }
            cut.sort((a, b) => a - b); let last = 0; for (const s of cut) { if (s - last < 1e-6) continue; last = s; xs.push(ax + (bx - ax) * s); zs.push(az + (bz - az) * s); ds.push(d); } }
          xs.push(bx); zs.push(bz); ds.push(dk ? dk[i] : 0); ta = tb; la = lb;
        }
        const m = xs.length, T = new Float64Array(m), W = new Float64Array(m), X0 = Float64Array.from(xs), Z0 = Float64Array.from(zs); let any = false;   // (X0, Z0: the line's own course, before any of it is moved)
        for (let i = 0; i < m; i++) { T[i] = tOf(xs[i], zs[i]); W[i] = lOf(xs[i], zs[i]); }
        const on = i => !ds[i] && T[i] >= V[0] - 0.01 && T[i] <= V[1] + 0.01 && Math.abs(W[i]) <= C;
        for (let i0 = 0; i0 < m; i0++) {
          if (!on(i0)) continue; let i1 = i0; while (i1 + 1 < m && on(i1 + 1)) i1++;
          let w0 = Infinity, w1 = -Infinity, lo = Infinity, hi = -Infinity;   // (w0 to w1: where the road's own ground, the water or a strait's low land, is well under the deck beside it; lo to hi: the run)
          for (let i = i0; i <= i1; i++) { const t = T[i]; if (t < lo) lo = t; if (t > hi) hi = t; env.ground(xs[i], zs[i], G); if (f.top(t) - (G.w ? 0 : G.h) >= DK_OVER) { if (t < w0) w0 = t; if (t > w1) w1 = t; } }
          if (i1 > i0 && (w1 - w0 >= DK_RUN * (V[1] - V[0]) || (also && also.has(f) && hi - lo > 20 && w1 - w0 >= 0.6 * (hi - lo)))) {
            // the run on the deck's middle; where the line goes on beyond an end of it, the line's own course moved over by what it stood off the middle there, less and less over
            // three times that distance: the road comes off the deck where the deck meets the land, and finds its own course on the ground beyond (ends: for the pins). Where a deck
            // ends above the ground (a model that stops short of the shore, a strait's low land), the road comes down from it over R, six times the drop, and those points are the ride's too
            const ends = [], id = (rides ? rides.length : 0) + 1, ramp = [];
            for (const [e, step] of [[i0, -1], [i1, 1]]) { const l0 = W[e], E = clamp(3 * Math.abs(l0), 40, DK_EASE); if (!(e + step >= 0 && e + step < m) || ds[e + step]) continue;
              const top = f.top(clamp(T[e], 0, f.L)); env.ground(A[0] + u[0] * T[e] / UM, A[1] + u[1] * T[e] / UM, G); const drop = top - G.h, R = drop > 0.004 ? clamp(drop * UM * 6, 40, DK_EASE) : 0;
              const ex = A[0] + u[0] * T[e] / UM, ez = A[1] + u[1] * T[e] / UM; ends.push({ t: T[e], l: l0, E, R, top, x: ex, z: ez, sg: T[e + step] >= T[e] ? 1 : -1 });
              for (let j = e + step, arc = 0; j >= 0 && j < m && !ds[j]; j += step) { arc += Math.hypot(X0[j] - X0[j - step], Z0[j] - Z0[j - step]) * UM; if (arc < E) { const sh = l0 * (1 - sstep(arc / E)) / UM; xs[j] = X0[j] - nn[0] * sh; zs[j] = Z0[j] - nn[1] * sh; }
                if (R) ramp.push(j); if (arc >= E && (Math.hypot(xs[j] - ex, zs[j] - ez) * UM >= R || arc >= 4 * R)) break; } }
            const ride = { f, lo, hi,
              // the ground under a point of the ride: the roadway's top, where it stands above the land; beyond an end, the way down from it (q.i -2: on a deck, or in the air off its end)
              g: (x, z, q) => { env.ground(x, z, q); const t = tOf(x, z); let y = -Infinity; if (t >= lo - 0.5 && t <= hi + 0.5) y = f.top(clamp(t, 0, f.L));
                else for (const o of ends) { if (!o.R || o.top <= q.h) continue; const d = Math.hypot(x - o.x, z - o.z) * UM; if (d < o.R) y = Math.max(y, q.h + (o.top - q.h) * (1 - sstep(d / o.R))); }
                if (y > q.h + 1e-4) { q.h = y; q.i = -2; } return q; },
              at: (x, z) => { const t = tOf(x, z), l = lOf(x, z); if (Math.abs(l) > C) return null; if (t >= lo && t <= hi) return [A[0] + u[0] * t / UM, A[1] + u[1] * t / UM];   // a point of the road's own line (a pin) where the ride has it: [x, z], or null
                for (const o of ends) { const d = (t - o.t) * o.sg; if (d > 0 && d < Math.max(o.E, o.R)) { const sh = d < o.E ? o.l * (1 - sstep(d / o.E)) / UM : 0; return [x - nn[0] * sh, z - nn[1] * sh]; } } return null; } };
            (rides || (rides = [])).push(ride); for (let i = i0; i <= i1; i++) { xs[i] = A[0] + u[0] * T[i] / UM; zs[i] = A[1] + u[1] * T[i] / UM; ds[i] = id; } for (const j of ramp) ds[j] = id; any = true;
          }
          i0 = i1;
        }
        if (!any) continue; n = m; p = new Float64Array(m * 2); dk = Uint8Array.from(ds); for (let i = 0; i < m; i++) { p[i * 2] = xs[i]; p[i * 2 + 1] = zs[i]; }
      }
      return rides ? { p, n, dk, rides } : null;
    }
    // a line's points thinned as thin() does, the two points at each end of a ride kept; and the ground under a point of the open road's own line (a pin): on a ride, where the ride has it (q.x, q.z)
    const thinned = (ln, tol) => { const keep = thin(ln.p, ln.n, tol); if (!ln.dk) return keep; const s = new Set(keep); for (let i = 1; i < ln.n; i++) if (ln.dk[i] !== ln.dk[i - 1]) { s.add(i - 1); s.add(i); } return [...s].sort((a, b) => a - b); };
    function pinGround(r, x, z, q) {
      const g = r ? geoOf.get(sig(r)) : null; if (g) for (const ln of g.lines) if (ln.rides) for (const R of ln.rides) { const w = R.at(x, z); if (w) { R.g(w[0], w[1], q); q.x = w[0]; q.z = w[1]; q.deck = q.i === -2; return q; } }
      env.ground(x, z, q); q.x = x; q.z = z; q.deck = false; return q;
    }
    // the height of the open road where it rides a deck over a point of the map (the roadway's top, or its way down off an end), or null where it is on the ground there: a pin dragged along a bridge
    function deckTop(x, z) { const r = selE && selE.r, g = r ? geoOf.get(sig(r)) : null; if (g) for (const ln of g.lines) if (ln.rides) for (const R of ln.rides) if (R.at(x, z)) { R.g(x, z, G); if (G.i === -2) return G.h; } return null; }
    // ---- a road's lines as flat arrays, each with its box: kept by the road's signature (sig) while its shape is unchanged ----
    function geo(r) {
      const key = sig(r), xy = r.xy; let g = geoOf.get(key); if (g) return g; const lines = [], box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const ln of xy) {
        if (!Array.isArray(ln) || ln.length < 2) continue; const p = new Float64Array(ln.length * 2); let n = 0;
        for (const q of ln) { const x = q && +q[0], y = q && +q[1]; if (!isFinite(x) || !isFinite(y) || (n && x === p[n * 2 - 2] && y === p[n * 2 - 1])) continue; p[n * 2] = x; p[n * 2 + 1] = y; n++; }
        if (n >= 2) lines.push({ p, n });
      }
      // (on a bridge: each line by itself; then, where one is laid on a deck, the road's other lines beside that deck with it)
      let dl = lines.map(l => decked(l.p, l.n, null)); const rode = new Set(); for (const l of dl) if (l) for (const R of l.rides) rode.add(R.f);
      if (rode.size && lines.length > 1) dl = lines.map(l => decked(l.p, l.n, rode)); for (let i = 0; i < lines.length; i++) if (dl[i]) lines[i] = dl[i];
      for (const l of lines) for (let i = 0; i < l.n; i++) { const x = l.p[i * 2], y = l.p[i * 2 + 1]; if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
      g = { lines, box }; geoOf.set(key, g); return g;
    }
    // ---- houses and trees keep clear: is the circle (x, z, r) within CLEAR of a road's middle? A grid of the roads' pieces, made with the roads ----
    const hk = (i, j) => (i + 32768) * 65536 + (j + 32768);
    function near(x, z, r) {
      if (!hash.size) return false; const R = r + CLEAR, R2 = R * R, i1 = Math.floor((x + R) / HC), j1 = Math.floor((z + R) / HC);
      for (let i = Math.floor((x - R) / HC); i <= i1; i++) for (let j = Math.floor((z - R) / HC); j <= j1; j++) { const c = hash.get(hk(i, j)); if (!c) continue; for (let q = 0; q < c.length; q += 4) if (segD2(x, z, c[q], c[q + 1], c[q + 2], c[q + 3]) < R2) return true; }
      return false;
    }
    function* rehash(list) { // the grid again from the roads' shapes; then what stands on the squares of a road that came, went or changed is made again
      const nh = new Map(), no = new Map(), dirty = new Set();
      for (const r of list) {
        const g = geo(r), key = sig(r), cells = new Set(); no.set(key, cells);
        for (const ln of g.lines) { const keep = thinned(ln, 0.01);
          for (let q = 1; q < keep.length; q++) { const ax = ln.p[keep[q - 1] * 2], az = ln.p[keep[q - 1] * 2 + 1], bx = ln.p[keep[q] * 2], bz = ln.p[keep[q] * 2 + 1];
            const i1 = Math.floor(Math.max(ax, bx) / HC), j1 = Math.floor(Math.max(az, bz) / HC);
            for (let i = Math.floor(Math.min(ax, bx) / HC); i <= i1; i++) for (let j = Math.floor(Math.min(az, bz) / HC); j <= j1; j++) { if (!segBox(ax, az, bx, bz, i * HC, j * HC, (i + 1) * HC, (j + 1) * HC)) continue; const k = hk(i, j); let c = nh.get(k); if (!c) nh.set(k, c = []); c.push(ax, az, bx, bz); cells.add(k); } }
          yield; }
        if (!hashOf.has(key)) for (const k of cells) dirty.add(k);
      }
      for (const [key, cells] of hashOf) if (!no.has(key)) for (const k of cells) dirty.add(k);
      hash = nh; hashOf = no; hashed = list.map(sig);
      if (dirty.size) { stat.again++; const m = CLEAR + 0.4; env.again({ touches: (x0, z0, x1, z1) => { const i1 = Math.floor((x1 + m) / HC), j1 = Math.floor((z1 + m) / HC); for (let i = Math.floor((x0 - m) / HC); i <= i1; i++) for (let j = Math.floor((z0 - m) / HC); j <= j1; j++) if (dirty.has(hk(i, j))) return true; return false; } }); }
    }
    // ---- sampling: one road's lines on the ground, for a band of zoom (and, in the last band, the fine ground near the view) ----
    const inFine = (x, z) => !!fineBox && x >= fineBox[0] && x <= fineBox[2] && z >= fineBox[1] && z <= fineBox[3];
    const farOf = g => { if (!farAt) return false; const dx = Math.max(g.box[0] - farAt[0], 0, farAt[0] - g.box[2]), dz = Math.max(g.box[1] - farAt[1], 0, farAt[1] - g.box[3]); return dx * dx + dz * dz > FAR * FAR; };
    const sampKey = g => band < 2 ? 'b' + band + '|' + coarse : farOf(g) ? 'b1|' + coarse : band === 3 && fineBox && g.box[2] >= fineBox[0] && g.box[0] <= fineBox[2] && g.box[3] >= fineBox[1] && g.box[1] <= fineBox[3] ? 'f' + fineCell + '|' + coarse : 'b2|' + coarse;
    function* sample(r) {
      const g = geo(r), key = sampKey(g), fine = key[0] === 'f', L0 = LV[fine ? 3 : key[0] === 'b' ? +key[1] : 2], L1 = LV[fine ? 2 : key[0] === 'b' ? +key[1] : 2]; // L0 inside the fine ground, L1 outside it
      const X = [], Z = [], Y = [], HD = [], ls = [0]; let nq = 0;
      const push = (x, z, h, i) => { const n = X.length; if (n > ls[ls.length - 1] && Math.abs(X[n - 1] - x) + Math.abs(Z[n - 1] - z) < 1e-6) return; X.push(x); Z.push(z); Y.push(h); HD.push(i); };
      // the ground between two points: cut in two while it is long, or while its middle stands off the straight line between its ends
      const span = (ax, az, ah, ai, bx, bz, bh, bi, lv, depth, gf) => {   // (gf: the ground there, env.ground or a ride's)
        const len = Math.hypot(bx - ax, bz - az);
        if (len > lv.min * coarse && depth < 14) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; gf(mx, mz, G); nq++; const mh = G.h, mi = G.i;
          if (len > lv.max * coarse || Math.abs(mh - (ah + bh) / 2) > lv.hTol * coarse || (ai !== bi && len > lv.min * coarse * 2)) { span(ax, az, ah, ai, mx, mz, mh, mi, lv, depth + 1, gf); span(mx, mz, mh, mi, bx, bz, bh, bi, lv, depth + 1, gf); return; } }
        push(bx, bz, bh, bi);
      };
      for (const ln of g.lines) {
        const keep = thinned(ln, L0.tol * coarse), gAt = k => ln.dk && ln.dk[k] ? ln.rides[ln.dk[k] - 1].g : env.ground;   // (gAt: the ground under a kept point: a ride's where the road is on a deck there)
        gAt(0)(ln.p[0], ln.p[1], G); nq++; let ax = ln.p[0], az = ln.p[1], ah = G.h, ai = G.i; push(ax, az, ah, ai);
        for (let q = 1; q < keep.length; q++) {
          const ex = ln.p[keep[q] * 2], ez = ln.p[keep[q] * 2 + 1], lv = fine && inFine((ax + ex) / 2, (az + ez) / 2) ? L0 : L1, len = Math.hypot(ex - ax, ez - az), np = lv.drape ? Math.max(1, Math.ceil(len / (lv.max * coarse))) : 1;
          const gb = gAt(keep[q]), gf = gb === gAt(keep[q - 1]) ? gb : env.ground;   // (gf: between the two: a ride's only where both ends are on it)
          for (let s = 1; s <= np; s++) {
            const bx = s === np ? ex : ax + (ex - ax) * s / np, bz = s === np ? ez : az + (ez - az) * s / np; let done = false;
            let up = ai === -2; if (lv.drape && !up && s === np && gb !== env.ground) { gb(bx, bz, G); nq++; up = G.i === -2; }   // (a piece that starts or ends on a deck is not laid on the ground's lattice)
            if (lv.drape && !up) { gf((ax + bx) / 2, (az + bz) / 2, G); nq++; const i = G.i, d = i >= 0 ? env.drape(i, [ax, az, bx, bz]) : null;   // cut at the lattice of the ground it lies on: each piece in one triangle
              if (d && d.hs.length) { for (let t = 0; t < d.hs.length; t += 2) { if (!t) push(d.segs[0], d.segs[1], d.hs[0], i); push(d.segs[t * 2 + 2], d.segs[t * 2 + 3], d.hs[t + 1], i); } ah = d.hs[d.hs.length - 1]; ai = i; done = true; } }
            if (!done) { (s === np ? gb : gf)(bx, bz, G); nq++; const bh = G.h, bi = G.i; span(ax, az, ah, ai, bx, bz, bh, bi, lv, 0, gf); ah = bh; ai = bi; }
            ax = bx; az = bz;
          }
          if (nq > 12) { stat.queries += nq; nq = 0; yield; }
        }
        if (X.length - ls[ls.length - 1] < 2) { X.length = Z.length = Y.length = HD.length = ls[ls.length - 1]; continue; }
        ls.push(X.length);
      }
      // each point: out from the line on the ground (the corner's bisector and its miter), the ground's rise out to either side, the length so far
      const n = X.length, S = { key, n, ls, X: Float32Array.from(X), Z: Float32Array.from(Z), Y: Float32Array.from(Y), HD: Float32Array.from(HD), NX: new Float32Array(n), NZ: new Float32Array(n), MI: new Float32Array(n), SL: new Float32Array(n), SR: new Float32Array(n), LN: new Float32Array(n), e: L1.e };
      for (let l = 0; l + 1 < ls.length; l++) { const a = ls[l], b = ls[l + 1]; let len = 0;
        for (let j = a; j < b; j++) {
          let n1x = 0, n1z = 0, n2x = 0, n2z = 0;
          if (j > a) { const dx = X[j] - X[j - 1], dz = Z[j] - Z[j - 1], d = Math.hypot(dx, dz) || 1; n1x = -dz / d; n1z = dx / d; len += d; }
          if (j < b - 1) { const dx = X[j + 1] - X[j], dz = Z[j + 1] - Z[j], d = Math.hypot(dx, dz) || 1; n2x = -dz / d; n2z = dx / d; }
          if (j === a) { n1x = n2x; n1z = n2z; } if (j === b - 1) { n2x = n1x; n2z = n1z; }
          let nx = n1x + n2x, nz = n1z + n2z; const d = Math.hypot(nx, nz); if (d < 0.2) { nx = n1x; nz = n1z; } else { nx /= d; nz /= d; }
          S.NX[j] = nx; S.NZ[j] = nz; S.MI[j] = 1 / Math.max(0.5, nx * n1x + nz * n1z); S.LN[j] = len;
          const e = (fine && inFine(X[j], Z[j]) ? L0 : L1).e, i = HD[j], hl = i >= 0 ? env.h(i, X[j] + nx * e, Z[j] + nz * e) : env.ground(X[j] + nx * e, Z[j] + nz * e, G).h, hr = i >= 0 ? env.h(i, X[j] - nx * e, Z[j] - nz * e) : env.ground(X[j] - nx * e, Z[j] - nz * e, G).h;
          S.SL[j] = i === -2 ? 0 : clamp((hl - Y[j]) / e, -1.2, 1.2); S.SR[j] = i === -2 ? 0 : clamp((hr - Y[j]) / e, -1.2, 1.2);   // (on a deck: level across, whatever is beside it)
          if ((nq += 2) > 12) { stat.queries += nq; nq = 0; yield; }
        } }
      stat.queries += nq; sampOf.set(sig(r), S); stat.sampled++; stat.lastSampled.push(r.id); return S;
    }
    // ---- one build: the grid for the houses, each road sampled (kept from the build before where nothing changed for it), the buffers ----
    function* build(spec) {
      const t0 = now(), list = spec.list; let same = hashed && hashed.length === list.length; for (let i = 0; same && i < list.length; i++) if (hashed[i] !== sig(list[i])) same = false;
      coarse = 1; stat.lastSampled = [];   // (each build from the finest sampling: a log that was over the most triangles and is no longer is sampled as finely as on a fresh page)
      phase = 'grid'; if (!same) yield* rehash(list);
      phase = 'sample';
      let ents = null, tris = 0;
      for (let round = 0; round < 5; round++) { // (over the most triangles: every road coarser, and again)
        ents = []; tris = 0;
        for (let q = 0; q < list.length; q++) { const r = list[q], g = geo(r); let S = sampOf.get(sig(r)); if (!S || S.key !== sampKey(g)) S = yield* sample(r); if (S.n >= 2) { ents.push({ r, sig: sig(r), been: !!r.been, S, box: g.box, rg: null, sRev: -1 }); for (let l = 0; l + 1 < S.ls.length; l++) tris += (S.ls[l + 1] - S.ls[l] + 1) * 4; } yield; }
        if (tris <= TRI_MAX) break; coarse *= 1.5;
      }
      const live = new Set(list.map(sig)); for (const m of [geoOf, sampOf]) for (const k of [...m.keys()]) if (!live.has(k)) m.delete(k);   // (a road gone or changed: what was kept for it goes)
      phase = 'buffers'; let nv = 0, nq = 0; for (const e of ents) for (let l = 0; l + 1 < e.S.ls.length; l++) { const m = e.S.ls[l + 1] - e.S.ls[l]; nv += (m + 2) * 4; nq += (m + 1) * 2; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 2), A = new Float32Array(nv * 4), Q = new Float32Array(nv * 4), I = new Uint32Array(nq * 6); let v = 0, ii = 0, maxOne = 0, fills = 0;
      // in the order the flat map strokes them: the roads not explored yet (their casings, then their lines), then the explored ones
      for (let cls = 0; cls < 2; cls++) for (let layer = 0; layer < 2; layer++) {
        for (let q = 0; q < ents.length; q++) { const e = ents[q], S = e.S; if (e.been !== (cls === 1)) continue; const i0 = ii;
          for (let l = 0; l + 1 < S.ls.length; l++) { const a = S.ls[l], b = S.ls[l + 1], v0 = v;
            for (let j = a - 1; j <= b; j++) { const s = j < a ? a : j >= b ? b - 1 : j, cap = j < a ? -1 : j >= b ? 1 : 0;
              for (let sd = 0; sd < 2; sd++) { const sg = sd ? -1 : 1; P[v * 3] = S.X[s]; P[v * 3 + 1] = S.Y[s]; P[v * 3 + 2] = S.Z[s]; N[v * 2] = S.NX[s] * sg; N[v * 2 + 1] = S.NZ[s] * sg; A[v * 4] = cap ? 1 : S.MI[s]; A[v * 4 + 1] = sd ? S.SR[s] : S.SL[s]; A[v * 4 + 2] = S.LN[s]; A[v * 4 + 3] = cap; Q[v * 4] = layer * 2 + sd; Q[v * 4 + 1] = cls; Q[v * 4 + 2] = q; Q[v * 4 + 3] = S.HD[s]; v++; } }
            for (let j = 0; j <= b - a; j++) { const p = v0 + j * 2; I[ii++] = p; I[ii++] = p + 1; I[ii++] = p + 2; I[ii++] = p + 1; I[ii++] = p + 3; I[ii++] = p + 2; } }
          (e.rg || (e.rg = [0, 0, 0, 0]))[layer * 2] = i0; e.rg[layer * 2 + 1] = ii - i0; if (layer) { fills += ii - i0; maxOne = Math.max(maxOne, e.rg[1] + e.rg[3]); } if (ii - i0 > 600) yield; }
        yield;
      }
      const samples = ents.reduce((s, e) => s + e.S.n, 0);
      return { spec, ents, P, N, A, Q, I, maxOne, fills, tris: I.length / 3, samples, ms: now() - t0 };
    }
    function finish(b) { // the new buffers in place of the old, all three meshes at once
      const M = meshes(), g = new THREE.BufferGeometry(), att = { position: new THREE.BufferAttribute(b.P, 3), aN: new THREE.BufferAttribute(b.N, 2), aP: new THREE.BufferAttribute(b.A, 4), aQ: new THREE.BufferAttribute(b.Q, 4) };
      for (const k in att) g.setAttribute(k, att[k]); g.setIndex(new THREE.BufferAttribute(b.I, 1));
      const share = n => { const h = new THREE.BufferGeometry(); for (const k in att) h.setAttribute(k, att[k]); h.setIndex(new THREE.BufferAttribute(new Uint32Array(Math.max(6, n)), 1)); h.setDrawRange(0, 0); return h; };
      const old = M.map(m => m.geometry); M[0].geometry = g; M[1].geometry = share(b.maxOne); M[2].geometry = share(b.fills); for (const h of old) h.dispose();
      // the dashes' index, made once here: every road's line, in the buffers' order (each road's at e.dOff); a zoom or the governor then only sets its draw range (step)
      const dI = M[2].geometry.index.array; allDash = 0; for (let cls = 0; cls < 2; cls++) for (const e of b.ents) if (e.been === (cls === 1)) { e.dOff = allDash; dI.set(b.I.subarray(e.rg[2], e.rg[2] + e.rg[3]), allDash); allDash += e.rg[3]; }
      drawn = b.ents; builtRev = b.spec.rev; built.band = b.spec.band; built.fine = b.spec.fine; selKey = ghostKey = ''; selE = null; stat.builds++; stat.ms = Math.round(b.ms); stat.samples = b.samples; stat.tris = b.tris; U.uOff.value = 3 * LV[Math.min(band, 2)].e; camRev++; camK[0] = NaN; env.kick();
    }
    const arm = ms2 => { if (!timer && !dead) timer = setTimeout(pump, ms2); };
    function pump() { // a slice of the build, only while the map rests
      timer = 0; if (dead) return; if (!job) return; if (!env.still()) return arm(120);
      if (job.spec.rev !== rev || job.spec.band !== band || job.spec.fine !== fineKey) job = { spec: specNow(), g: null };   // (the roads or the zoom's band changed meanwhile: from the start)
      if (!job.g) job.g = build(job.spec);
      const t0 = now(); let r;
      try { do { const t1 = now(); r = job.g.next(); const d1 = now() - t1; if (d1 > stat.step) { stat.step = +d1.toFixed(1); stat.stepAt = phase; } } while (!r.done && now() - t0 < SLICE); } catch (e) { job = null; env.fail(e); return; }
      const dt = now() - t0; stat.slices++; if (dt > stat.worst) stat.worst = +dt.toFixed(1);
      if (!r.done) return arm(16);
      job = null; try { finish(r.value); } catch (e) { env.fail(e); return; }
      if (builtRev !== rev || built.band !== band || built.fine !== fineKey) wantBuild();
    }
    const specNow = () => ({ rev, band, fine: fineKey, list: valid });
    function wantBuild() { if (!job) job = { spec: specNow(), g: null }; arm(0); }
    // ---- each frame (js/map3d.js updateScene): the uniforms the zoom and the look set, which meshes are drawn, and whether a build is owed ----
    function step(c, k, W, H, pr, focus) {
      if (dead) return; kNow = k; quiz = !!env.quiz();
      const roads = !o.roads ? NONE : (o.roads() || NONE);
      if (roads !== src) { src = roads; adopt(roads); }
      if (env.deckRev) { const dv = env.deckRev(); if (dv !== deckV) { deckV = dv; spanOf = new WeakMap(); if (geoOf.size) { geoOf.clear(); sampOf.clear(); hashed = null; rev++; } } }   // (the bridges made, or made again elsewhere, or the coast's ground now drawn: the roads laid again, and what keeps clear of them)
      if (!valid.length) { if (ms) for (const m of ms) m.visible = false; return; }   // no road in the log: nothing made, nothing drawn
      // the band of zoom the sampling is for (some slack, so a zoom that hovers at an edge rebuilds nothing), and close in the fine ground round the view's middle
      let b = band < 0 ? (k < BAND[0] ? 0 : k < BAND[1] ? 1 : k < BAND[2] ? 2 : 3) : band; while (b < 3 && k > BAND[b] * 1.1) b++; while (b > 0 && k < BAND[b - 1] / 1.1) b--;
      let fk = '', fc = ''; if (b >= 2) { const fi = Math.floor(focus[0] / FARC), fj = Math.floor(focus[1] / FARC); fk = fi + ',' + fj; if (!farAt || farAt[2] !== fk) farAt = [(fi + .5) * FARC, (fj + .5) * FARC, fk]; } else farAt = null;
      if (b === 3) { const n = Math.max(1, Math.ceil((W / k * 1.5 + 4) / FINE - 0.5)), ci = Math.floor(focus[0] / FINE), cj = Math.floor(focus[1] / FINE); fc = ci + ',' + cj + ',' + n; if (fc !== fineCell) fineBox = [(ci - n) * FINE, (cj - n) * FINE, (ci + n + 1) * FINE, (cj + n + 1) * FINE]; fk = fc + '|' + fk; } else fineBox = null;
      band = b; fineKey = fk; fineCell = fc;
      if (builtRev !== rev || built.band !== band || built.fine !== fineKey) wantBuild();
      if (!ms || !drawn.length) return;
      const cl = env.colors(), ck = cl.road + cl.paper + cl.dark; if (ck !== colKey) { colKey = ck; U.uRoad.value.set(cl.road); U.uPaper.value.set(cl.paper); U.uEdge.value.set(EDGE_C[cl.dark ? 1 : 0]); U.uEdgeA.value = EDGE_A[cl.dark ? 1 : 0]; }
      U.uInvG.value = 1 / c.g; U.uFar.value = c.d; U.uVex.value = c.vex; U.uView.value.set(W / 2, H / 2); U.uPr.value = pr;
      U.uW.value = byLogK(RD_W, k); U.uA.value = byLogK(RD_A, k); U.uND.value = rampLog(k, RD_ND[0], RD_ND[1]); U.uCase.value = rampLog(k, RD_CASE[0], RD_CASE[1]);
      U.uDash.value = Math.pow(2, Math.round(Math.log2(2 * DASH / k) * 2) / 2);       // a dash and its gap, in map units: in steps, so the dashes do not crawl as the map zooms
      const sid = o.selectedRoad ? o.selectedRoad() : null, sk = sid + '|' + stat.builds;
      if (sk !== selKey) { selKey = sk; const ne = sid == null ? null : drawn.find(e => e.r && e.r.id === sid) || null; if (ne !== selE) { selE = ne; U.uSel.value = selE ? drawn.indexOf(selE) : -1; ghostKey = '';   // (the same road open on the same buffers: nothing to send again; a build sets selE to none, finish)
        const ix = ms[1].geometry.index; if (selE) { ix.array.set(ms[0].geometry.index.array.subarray(selE.rg[0], selE.rg[0] + selE.rg[1]), 0); ix.array.set(ms[0].geometry.index.array.subarray(selE.rg[2], selE.rg[2] + selE.rg[3]), selE.rg[1]); ix.needsUpdate = true; ms[1].geometry.setDrawRange(0, selE.rg[1] + selE.rg[3]); } else ms[1].geometry.setDrawRange(0, 0); } }
      // the dashes: the open road's at every zoom, every road's close in; the first thing given up when frames run long (the governor's first step)
      const ga = env.quality() > 0 ? 0 : clamp((k - GHOST_K[0]) / (GHOST_K[1] - GHOST_K[0]), 0, 1), gk = env.quality() > 0 ? '' : ga > 0 ? 'all' : selE ? 'sel' + U.uSel.value : '';
      if (gk !== ghostKey) { ghostKey = gk; const g = ms[2].geometry; if (gk === 'all') g.setDrawRange(0, allDash); else if (gk) g.setDrawRange(selE.dOff, selE.rg[3]); else g.setDrawRange(0, 0); }   // (nothing sent to the GPU: the index was made with the build, finish)
      U.uGhostAll.value = ga;
      ms[0].visible = !quiz && drawn.length > (selE ? 1 : 0); ms[1].visible = !quiz && !!selE; ms[2].visible = !quiz && !!ghostKey; if (env.keep) for (const m of ms) env.keep(m.material);
    }
    // the roads as the app now lists them: the same shapes (by sig, whatever the arrays) in the same order with the same explored states are the same
    // drawing (a pin, a rename or a note changed: only the ids and names are read again); else a build is owed, and what is drawn keeps its roads meanwhile
    function adopt(roads) {
      valid = roads.filter(r => r && Array.isArray(r.xy)); let same = valid.length === drawn.length && builtRev === rev;
      for (let i = 0; same && i < valid.length; i++) if (drawn[i].sig !== sig(valid[i]) || drawn[i].been !== !!valid[i].been) same = false;
      if (same) { for (let i = 0; i < valid.length; i++) drawn[i].r = valid[i]; }
      else { rev++; const m = new Map(valid.map(r => [sig(r), r])); for (const e of drawn) e.r = m.get(e.sig) || null; }
      selKey = ''; nameK.length = 0; pinK.length = 0;
      if (!valid.length) { if (ms) { for (const m of ms) { m.visible = false; const old = m.geometry; m.geometry = new THREE.BufferGeometry(); old.dispose(); } } drawn = []; selE = null; builtRev = rev; built.band = band; built.fine = fineKey; job = null; stat.tris = stat.samples = 0;
        if (hash.size) { const g = rehash(valid); while (!g.next().done); } }   // (the last road gone: the houses come back)
    }
    // ---- on screen: a drawn road's points as the engine projects them (js/map3d.js project), again only when the camera moved ----
    let cW = 1, cH = 1, cC = null;
    function seen(c, W, H) {
      const v = [c.px, c.py, c.pz, c.fx, c.fy, c.fz, c.rx, c.rz, c.vex, W, H, env.liftSum()]; let same = true; for (let i = 0; i < 12; i++) if (camK[i] !== v[i]) { same = false; camK[i] = v[i]; }
      if (!same) camRev++; cW = W; cH = H; cC = c;
    }
    function screenOf(e) {
      if (e.sRev === camRev) return; e.sRev = camRev; const S = e.S, n = S.n, c = cC; if (!e.sx) { e.sx = new Float32Array(n); e.sy = new Float32Array(n); e.sd = new Float32Array(n); }
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let j = 0; j < n; j++) { const vx = S.X[j] - c.px, vy = (S.Y[j] + env.lift(S.HD[j])) * c.vex - c.py, vz = S.Z[j] - c.pz, zc = vx * c.fx + vy * c.fy + vz * c.fz, s = c.g / (zc > 1e-6 ? zc : 1e-6), x = cW / 2 + (vx * c.rx + vz * c.rz) * s, y = cH / 2 - (vx * c.ux + vy * c.uy + vz * c.uz) * s;
        e.sx[j] = x; e.sy[j] = y; e.sd[j] = zc; if (zc > 1e-6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      e.sb = [x0, y0, x1, y1];
    }
    const shown = e => !!e.r && (e === selE || e.been || rampLog(kNow, RD_ND[0], RD_ND[1]) > 0);
    const widthOf = (e, k) => { const w = byLogK(RD_W, k); return e === selE ? Math.max(SEL_MIN, w * SEL_K) : e.been ? w : w * ND_W; };
    const worldAt = (e, j, t) => { const S = e.S; return [S.X[j] + (S.X[j + 1] - S.X[j]) * t, S.Y[j] + (S.Y[j + 1] - S.Y[j]) * t + env.lift(S.HD[j]), S.Z[j] + (S.Z[j + 1] - S.Z[j]) * t]; };
    // a point between two of a road's samples lies on the straight line between them, and the ground may stand up to the sampling's tolerance above that line
    // (hTol, in the band the road was sampled in, times its coarseness; in the scene's heights, times the height stretch): a tap asks for the line from the eye to
    // a point that much above it, so a stretch in plain sight is never taken for one behind a hill
    const seeOn = (e, x, z, c) => { const k = e.S.key, cs = +k.slice(k.lastIndexOf('|') + 1) || 1, lv = k[0] === 'b' ? LV[+k[1]] : inFine(x, z) ? LV[3] : LV[2]; return Math.max(SEE, lv.hTol * cs * c.vex); };
    // ---- taps: a road drawn at this zoom within 12 px (a finger) or 6 px (a mouse) of the point, from k 6, the nearest whose stretch there is not behind a hill ----
    function roadAt(sx, sy, touch, c, k, W, H) {
      if (quiz || k < RD_HIT_K || !drawn.length || !ms) return null; kNow = k; seen(c, W, H); const cand = [];
      for (const e of drawn) {
        if (!shown(e)) continue; screenOf(e); const tol = (touch ? 12 : 6) + widthOf(e, k) / 2, b = e.sb; if (sx < b[0] - tol || sx > b[2] + tol || sy < b[1] - tol || sy > b[3] + tol) continue;
        const S = e.S, t2 = tol * tol;
        for (let l = 0; l + 1 < S.ls.length; l++) for (let j = S.ls[l]; j < S.ls[l + 1] - 1; j++) {
          if (e.sd[j] <= 1e-6 || e.sd[j + 1] <= 1e-6) continue; const ax = e.sx[j], ay = e.sy[j], bx = e.sx[j + 1], by = e.sy[j + 1];
          if (Math.max(ax, bx) < sx - tol || Math.min(ax, bx) > sx + tol || Math.max(ay, by) < sy - tol || Math.min(ay, by) > sy + tol) continue;
          const d = segD2(sx, sy, ax, ay, bx, by); if (d <= t2) cand.push([d, e, j, segT(sx, sy, ax, ay, bx, by)]);
        }
      }
      cand.sort((a, b) => a[0] - b[0]);
      for (let q = 0; q < cand.length && q < 24; q++) { const [, e, j, t] = cand[q], p = worldAt(e, j, t); if (!env.hidden(c, p[0], p[1], p[2], seeOn(e, p[0], p[2], c))) return e; }
      return null;
    }
    // ---- the open road's photos, pinned: each a print on a stem that stands straight up in the world from an ink dot on the road at the exact point ----
    // As the flat map (js/map.js placePins): shown once the road is at least 120 px long on screen (or wholly on screen and 60 px); smaller when there are more than
    // six; each tries its stems (three lengths, straight up first, then leaning) and takes the place that keeps off the chrome, the other prints and dots
    // and, best it can, the road's own line; with no place only its dot shows. A point behind a hill: a dashed stem and a faded dot. A pin not placed
    // yet: a dashed accent edge and a ring that pulses out from its point (a still ring with reduced motion). The hovered or dragged print last, larger
    let pinL = NONE, hoverPin = null, dragPin = null, dragKeep = null, sprites = NONE, pinN = 0, pinT = false; const pinK = [];
    const pinTex = pid => { const p = o.roadPhoto ? o.roadPhoto(pid) : null; return p && p.d ? env.printTex('r:' + pid, p) : null; };
    const pinHot = e => e.pid === hoverPin || e.pid === dragPin;
    function place(c, k, W, H, placed, I) {
      kNow = k; seen(c, W, H); const nOcc = placed.length;
      const pins = selE && !quiz && o.roadPins ? o.roadPins() : NONE;
      if (!pins || !pins.length) { pinL = NONE; pinK.length = 0; return; }
      let ready = 0; for (const p of pins) { const t = pinTex(p.pid); if (t && t.st === 1) ready++; }
      let oh = 0; for (let i = 0; i < nOcc; i++) oh = (oh * 31 + Math.round(placed[i][0] + placed[i][1] * 3 + placed[i][2] * 5 + placed[i][3] * 7)) % 1000000007;
      const key = [camRev, W, H, I.bottom, ready, oh, pins, selE, dragPin, env.prSide()]; let same = pinK.length === key.length; for (let i = 0; same && i < key.length; i++) if (pinK[i] !== key[i]) same = false;
      // (while the map moves each print keeps the stem it has, as the names keep their places: track above; the frame at rest lays them out in full)
      // (a pin dragged: the app hands a new list on every move; with all else the same the other prints keep their stems and only the dragged one moves)
      if (!same) { const sameBut = (skip) => pinK.length === key.length && key.every((v, i) => skip.includes(i) || pinK[i] === v), held = !!dragPin && pinL.length > 0 && sameBut([6]), light = held || (!env.still() && pinL.length && pinN < TRACK && sameBut([0, 5])); pinK.length = 0; pinK.push(...key);
        pinL = layoutPins(c, pins, placed, nOcc, I, W, H, light ? new Map(pinL.filter(e => e.drawn).map(e => [e.pid, e])) : null); pinN = light ? pinN + (held ? 0 : 1) : 0; pinT = !env.still(); }
      else if (pinT && env.still()) { pinL = layoutPins(c, pins, placed, nOcc, I, W, H, null); pinN = 0; pinT = false; }
      for (const e of pinL) { if (e.drawn) placed.push(e.box); if (e.on) placed.push(e.dot); }
    }
    function layoutPins(c, pins, placed, nOcc, I, W, H, keep) {
      if (!keep) stat.layouts++; const e0 = selE, S = e0.S; screenOf(e0); let onLen = 0, whole = true; const rs = [];   // rs: the road's own line on screen, a point every 4 px (prints keep off it)
      for (let l = 0; l + 1 < S.ls.length; l++) for (let j = S.ls[l]; j < S.ls[l + 1]; j++) {
        const x = e0.sx[j], y = e0.sy[j], inF = e0.sd[j] > 1e-6; if (!inF || x < 0 || x > W || y < 0 || y > H) whole = false;
        if (j === S.ls[l] || !inF || e0.sd[j - 1] <= 1e-6) continue; const ax = e0.sx[j - 1], ay = e0.sy[j - 1];
        if (Math.max(ax, x) < -80 || Math.min(ax, x) > W + 80 || Math.max(ay, y) < -80 || Math.min(ay, y) > H + 80) continue;
        const L = Math.hypot(x - ax, y - ay), m = Math.max(1, Math.ceil(L / 4)); if (!keep) for (let q = 0; q <= m; q++) rs.push(ax + (x - ax) * q / m, ay + (y - ay) * q / m);
        if (!(Math.max(ax, x) < 0 || Math.min(ax, x) > W || Math.max(ay, y) < 0 || Math.min(ay, y) > H)) onLen += L;
      }
      const n = pins.length; if (onLen < 120 && !(whole && onLen >= 60)) return NONE;   // a short road wholly on screen needs only 60 px
      const P0 = env.prSide(), side = whole && n > 6 ? Math.max(34, Math.round(P0 * Math.sqrt(6 / n))) : P0, sc = side / P0, T = side / 2 + env.PR_EDGE, bot = H - Math.max(0, I.bottom - 12) - 4;
      const hits = (b0, b1, b2, b3) => { let q = 0; for (let i = 0; i < rs.length; i += 2) { const x = rs[i], y = rs[i + 1]; if (x > b0 - 3 && x < b2 + 3 && y > b1 - 3 && y < b3 + 3) q++; } return q; };
      const at = (x, y, z) => { const vx = x - c.px, vy = y * c.vex - c.py, vz = z - c.pz, zc = vx * c.fx + vy * c.fy + vz * c.fz, s = c.g / (zc > 1e-6 ? zc : 1e-6); return [W / 2 + (vx * c.rx + vz * c.rz) * s, H / 2 - (vx * c.ux + vy * c.uy + vz * c.uz) * s, zc]; };
      const L = pins.map(p => { pinGround(e0.r, p.x, p.y, G); const px = G.x, pz = G.z, h = G.h + env.lift(G.i), s = at(px, h, pz), u = at(px, h + c.d * 0.08 / c.vex, pz); let ux = u[0] - s[0], uy = u[1] - s[1]; const ul = Math.hypot(ux, uy); if (ul > 1e-6) { ux /= ul; uy /= ul; } else { ux = 0; uy = -1; }
        return { pid: p.pid, x0: px, y0: pz, deck: G.deck, h, sx: s[0], sy: s[1], ux, uy, placed: p.placed !== false, on: s[2] > 1e-6 && s[0] > -10 && s[0] < W + 10 && s[1] > -10 && s[1] < H + 10, hid: false, drawn: false, dot: [s[0] - 6, s[1] - 6, s[0] + 6, s[1] + 6] }; });
      const dots = L.filter(e => e.on).map(e => e.dot), won = [], order = dragPin ? L.filter(e => e.pid === dragPin).concat(L.filter(e => e.pid !== dragPin)) : L;
      for (const e of order) {
        if (!e.on) continue; e.hid = env.hidden(c, e.x0, e.h, e.y0, SEE); const t = pinTex(e.pid); if (!t || t.st !== 1) continue;
        const tilt = env.tiltOf(e.pid), ex = T * (Math.abs(Math.cos(tilt)) + Math.abs(Math.sin(tilt))); let best = null;
        const tryAt = (len, lean) => { const ca = Math.cos(lean * DEG), sa = Math.sin(lean * DEG), dx = e.ux * ca - e.uy * sa, dy = e.ux * sa + e.uy * ca, cx = e.sx + dx * (len + T), cy = e.sy + dy * (len + T); return { len, lean, cx, cy, b: [cx - ex, cy - ex, cx + ex, cy + ex] }; };
        if (e.pid === dragPin && dragKeep) best = tryAt(dragKeep[0], dragKeep[1]);   // lifted: it keeps the stem it was picked up on
        else if (keep) { const kq = keep.get(e.pid); if (kq && kq.sc === sc) best = tryAt(kq.len, kq.lean); }
        else for (const l0 of STEMS) for (const lean of LEANS) {
          const q = tryAt(l0 * sc, lean), b = q.b; if (b[0] < 6 || b[2] > W - 6 || b[1] < 6 || b[3] > bot) continue;
          if (hitBoxes(b[0], b[1], b[2], b[3], placed, 0, nOcc) || hitBoxes(b[0], b[1], b[2], b[3], won, 4) || hitBoxes(b[0], b[1], b[2], b[3], dots, 4)) continue;
          q.sc = hits(b[0], b[1], b[2], b[3]) * 3 + Math.abs(lean) * .25 + (l0 - STEMS[0]) * .15; if (!best || q.sc < best.sc) best = q;
        }
        if (!best) continue;
        Object.assign(e, { drawn: true, x: best.cx, y: best.cy, len: best.len, lean: best.lean, tilt, T, ex, sc, box: best.b }); won.push(e.box);
      }
      return L;
    }
    // a print's sprite at its own size (smaller on a crowded road), the lifted one's, and one not placed yet with its dashed accent edge: each made once
    function pinSprite(t, e, hot, accent) {
      const s = (hot ? env.PR_HOT : 1) * e.sc, R = env.prR(), key = s + '|' + R + '|' + (e.placed ? '' : accent), slot = hot ? 'lrh' : 'lrs'; let c = t[slot]; if (c && c._k === key) return c;
      c = env.makePrint(t.sq, e.tilt, s, false, R);
      if (!e.placed) { const g = c.getContext('2d'), Tt = env.prSide() * s / 2 + env.PR_EDGE * s; g.setTransform(R, 0, 0, R, c.width / 2, c.height / 2); g.rotate(e.tilt); g.setLineDash([5, 4]); g.strokeStyle = accent; g.lineWidth = 2; g.lineCap = 'round'; const x = -Tt - 4, w = 2 * Tt + 8, r = 6;
        g.beginPath(); g.moveTo(x + r, x); g.arcTo(x + w, x, x + w, x + w, r); g.arcTo(x + w, x + w, x, x + w, r); g.arcTo(x, x + w, x, x, r); g.arcTo(x, x, x + w, x, r); g.closePath(); g.stroke(); }
      c._k = key; c._r = R; t[slot] = c; return c;
    }
    // ---- names: the explored roads' and the open road's, from k 14, in the names' own face in the road's colour, set along the line as it lies on
    // screen on a stretch that bends at most 0.9 rad over the name and is not behind a hill, 4 px clear of every box the engine reserved (placed) and of
    // the other road names; failing that, level beside the road; failing that, no name (js/map.js layoutNames, on the projected line) ----
    let names = NONE; const nameK = [], RA = [0, 0], RB = [0, 0], RC = [0, 0], RD = [0, 0];
    const runAt = (r, s, out) => { const cc = r.c, n = cc.length; s = s < 0 ? 0 : s > r.L ? r.L : s; let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cc[mid] <= s) lo = mid; else hi = mid; } const t = cc[hi] > cc[lo] ? (s - cc[lo]) / (cc[hi] - cc[lo]) : 0; out[0] = r.xs[lo] + (r.xs[hi] - r.xs[lo]) * t; out[1] = r.ys[lo] + (r.ys[hi] - r.ys[lo]) * t; return lo; };
    const runAng = (r, s) => { runAt(r, s - 5, RC); runAt(r, s + 5, RD); return Math.atan2(RD[1] - RC[1], RD[0] - RC[0]); };
    // a name's glyphs along a run from s (N: its characters ch, their widths cw, the whole width tw, how far off the line, half the height): each sits off the line
    // (side sd: above it as read, else below), turned with it; rv: the stretch runs right to left, so the name is set from its far end
    const glyphsOn = (r, s, rv, sd, N, emit) => { let acc = 0; for (let i = 0; i < N.ch.length; i++) { const u = rv ? s + N.tw - (acc + N.cw[i] / 2) : s + acc + N.cw[i] / 2; acc += N.cw[i]; runAt(r, u, RA); const a = runAng(r, u) + (rv ? Math.PI : 0), sn = Math.sin(a), cs = Math.cos(a), x = RA[0] + sn * N.off * sd, y = RA[1] - cs * N.off * sd, ex = Math.abs(cs) * N.cw[i] / 2 + Math.abs(sn) * N.hh, ey = Math.abs(sn) * N.cw[i] / 2 + Math.abs(cs) * N.hh; if (emit(i, x, y, a, ex, ey) === false) return false; } return true; };
    function runsOf(e, W, H) { // a road's line on screen: the runs of pieces that come near the screen, with their lengths
      screenOf(e); const S = e.S, runs = [], m = 40, far = cC.d * NAME_FAR; if (e.sb[2] < -m || e.sb[0] > W + m || e.sb[3] < -m || e.sb[1] > H + m) return runs;   // (wholly off screen)
      for (let l = 0; l + 1 < S.ls.length; l++) { let run = null;
        for (let j = S.ls[l] + 1; j < S.ls[l + 1]; j++) {
          const ax = e.sx[j - 1], ay = e.sy[j - 1], bx = e.sx[j], by = e.sy[j];
          if (e.sd[j - 1] <= 1e-6 || e.sd[j] <= 1e-6 || e.sd[j] > far || Math.max(ax, bx) < -m || Math.min(ax, bx) > W + m || Math.max(ay, by) < -m || Math.min(ay, by) > H + m) { run = null; continue; }
          if (!run) { run = { xs: [ax], ys: [ay], js: [j - 1], on: 0 }; runs.push(run); }
          run.xs.push(bx); run.ys.push(by); run.js.push(j); if (!(Math.max(ax, bx) < 0 || Math.min(ax, bx) > W || Math.max(ay, by) < 0 || Math.min(ay, by) > H)) run.on += Math.hypot(bx - ax, by - ay);
        } }
      for (const r of runs) { const n = r.xs.length, cc = new Float64Array(n); for (let i = 1; i < n; i++) cc[i] = cc[i - 1] + Math.hypot(r.xs[i] - r.xs[i - 1], r.ys[i] - r.ys[i - 1]); r.c = cc; r.L = cc[n - 1]; }
      return runs;
    }
    function layoutNames(c, k, W, H, placed, size) {
      const out = [], nb = [], all = drawn.filter(shown), off = size * .95, hh = size * .6;
      for (const e of all) e.runs = runsOf(e, W, H);
      const named = all.filter(e => (e === selE || e.been) && typeof e.r.name === 'string' && e.r.name).map(e => ({ e, on: e.runs.reduce((s, r) => s + r.on, 0) })).filter(x => x.on > 40).sort((a, b) => (b.e === selE) - (a.e === selE) || b.on - a.on);
      const clear = (x0, y0, x1, y1) => x0 >= 2 && y0 >= 2 && x1 <= W - 2 && y1 <= H - 2 && !hitBoxes(x0, y0, x1, y1, placed, RD_GAP) && !hitBoxes(x0, y0, x1, y1, nb, RD_GAP);
      const hidAt = (e, r, s) => { const lo = runAt(r, s, RA), j = r.js[lo], S = e.S; return env.hidden(c, S.X[j], S.Y[j] + env.lift(S.HD[j]), S.Z[j], SEE); };
      for (const { e } of named) {
        const text = e.r.name, ch = Array.from(text), cw = ch.map(q => env.measure(q, 600, size) + size * .02), tw = cw.reduce((s, x) => s + x, 0); let rec = null;
        // along the line: the straightest clear stretch of the longest run on screen that has one, and is in sight
        const N = { ch, cw, tw, off, hh }, glyphs = (r, s2, rv, sd, emit) => glyphsOn(r, s2, rv, sd, N, emit);
        for (const r of e.runs.slice().sort((a, b) => b.on - a.on)) {
          if (r.L < tw + 8 || r.on < 40) continue; let best = Infinity, bs = -1, brev = false, bside = 1;
          for (let s = 4; s + tw <= r.L - 4; s += 3) {
            runAt(r, s + tw / 2, RA); if (RA[0] < 8 || RA[0] > W - 8 || RA[1] < 8 || RA[1] > H - 8) continue;
            let bend = 0, prev = runAng(r, s); const lim = Math.min(best, RD_BEND);
            for (let u = 6; u <= tw && bend <= lim; u += 6) { const a = runAng(r, s + u); let d = Math.abs(a - prev); if (d > Math.PI) d = 2 * Math.PI - d; bend += d; prev = a; }
            if (bend > RD_BEND || bend >= best) continue;
            runAt(r, s, RA); const xa = RA[0]; runAt(r, s + tw, RB); const rv = RB[0] < xa;
            const sd = [1, -1].find(q => glyphs(r, s, rv, q, (i, x, y, a, ex, ey) => clear(x - ex, y - ey, x + ex, y + ey))); if (!sd) continue;
            if (hidAt(e, r, s) || hidAt(e, r, s + tw / 2) || hidAt(e, r, s + tw)) continue;
            best = bend; bs = s; brev = rv; bside = sd; if (best < .03) break;
          }
          if (bs < 0) continue;
          const q = new Float64Array(ch.length * 3), boxes = []; glyphs(r, bs, brev, bside, (i, x, y, a, ex, ey) => { q[i * 3] = x; q[i * 3 + 1] = y; q[i * 3 + 2] = a; boxes.push([x - ex, y - ey, x + ex, y + ey]); });
          const lo = runAt(r, bs + tw / 2, RA), jm = r.js[lo], tm = r.c[lo + 1] > r.c[lo] ? (bs + tw / 2 - r.c[lo]) / (r.c[lo + 1] - r.c[lo]) : 0, ja = r.js[runAt(r, bs - 12, RA)], jb = r.js[Math.min(r.js.length - 1, runAt(r, bs + tw + 12, RA) + 1)]; let l = 0; while (l + 2 < e.S.ls.length && e.S.ls[l + 1] <= jm) l++;
          rec = { id: e.r.id, text, ch, q, boxes, level: false, e, cw, tw, off, hh, sd: bside, jm, tm, span: Math.max(jm - ja, jb - jm) + 2, la: e.S.ls[l], lb: e.S.ls[l + 1] }; break;   // (e, jm, tm, span, la, lb: where on the road it stands, for track)
        }
        if (!rec) { // level, beside the road, outward from the middle of its part on screen, off every road
          const lw = env.measure(text, 600, size) + 2, lh = size * 1.3, pts = [];
          for (const r of e.runs) for (let i = 0; i < r.xs.length; i++) if (r.xs[i] > 20 && r.xs[i] < W - 20 && r.ys[i] > 20 && r.ys[i] < H - 20) pts.push([r.xs[i], r.ys[i], r, i]);
          if (pts.length) {
            const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length; pts.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
            const onRoad = (x0, y0, x1, y1) => { for (const u of all) for (const r of u.runs) for (let i = 1; i < r.xs.length; i++) if (segBox(r.xs[i - 1], r.ys[i - 1], r.xs[i], r.ys[i], x0 - 3, y0 - 3, x1 + 3, y1 + 3)) return true; return false; };
            search: for (let i = 0; i < pts.length && i < 400; i += 2) { const [x, y, r, ri] = pts[i]; for (const al of ['left', 'right']) { const bx = al === 'left' ? x + 8 : x - 8, b = al === 'left' ? [bx, y - lh / 2, bx + lw, y + lh / 2] : [bx - lw, y - lh / 2, bx, y + lh / 2]; if (b[0] < 6 || b[2] > W - 6 || !clear(b[0], b[1], b[2], b[3]) || onRoad(b[0], b[1], b[2], b[3])) continue; const j = r.js[ri], S = e.S; if (env.hidden(c, S.X[j], S.Y[j] + env.lift(S.HD[j]), S.Z[j], SEE)) continue; rec = { id: e.r.id, text, level: true, align: al, x: bx, y, boxes: [b], e, j, lw, lh }; break search; } }
          }
        }
        if (rec) { out.push(rec); for (const b of rec.boxes) nb.push(b); }
      }
      for (const e of all) e.runs = null;
      return out;
    }
    // While the map moves the names are not sought again in every frame: each keeps its place on its road (the point of the line its middle stands
    // at) and is set again along the line as it now lies on screen; one that no longer fits there (off screen, too bent, on a box, behind a hill) sends the
    // frame back to the full layout, as does every TRACK-th frame (a name that has become possible appears), and the frame at rest is always a full layout
    const TRACK = 12; let trackN = 0, tracked = false;
    function track(c, W, H, placed) {
      const nb = [], far = c.d * NAME_FAR, clear = (x0, y0, x1, y1) => x0 >= 2 && y0 >= 2 && x1 <= W - 2 && y1 <= H - 2 && !hitBoxes(x0, y0, x1, y1, placed, RD_GAP) && !hitBoxes(x0, y0, x1, y1, nb, RD_GAP);
      for (const rec of names) {
        const e = rec.e, S = e.S; if (!e.r || !shown(e) || drawn.indexOf(e) < 0) return false; screenOf(e);
        if (rec.level) { const j = rec.j, x = e.sx[j], y = e.sy[j]; if (e.sd[j] <= 1e-6 || e.sd[j] > far) return false; const bx = rec.align === 'left' ? x + 8 : x - 8, b = rec.align === 'left' ? [bx, y - rec.lh / 2, bx + rec.lw, y + rec.lh / 2] : [bx - rec.lw, y - rec.lh / 2, bx, y + rec.lh / 2]; if (b[0] < 6 || b[2] > W - 6 || !clear(b[0], b[1], b[2], b[3])) return false; rec.x = bx; rec.y = y; rec.boxes = [b]; nb.push(b); continue; }
        const a = Math.max(rec.la, rec.jm - rec.span), b = Math.min(rec.lb - 1, rec.jm + rec.span + 1), n = b - a + 1; if (n < 2 || rec.jm + 1 > b) return false;   // the stretch of the line round the name, as it lies on screen now
        const r = { xs: new Array(n), ys: new Array(n), c: new Float64Array(n), L: 0 };
        for (let j = a; j <= b; j++) { if (e.sd[j] <= 1e-6 || e.sd[j] > far) return false; r.xs[j - a] = e.sx[j]; r.ys[j - a] = e.sy[j]; if (j > a) r.c[j - a] = r.c[j - a - 1] + Math.hypot(e.sx[j] - e.sx[j - 1], e.sy[j] - e.sy[j - 1]); }
        r.L = r.c[n - 1]; const sc = r.c[rec.jm - a] + (r.c[rec.jm + 1 - a] - r.c[rec.jm - a]) * rec.tm, s0 = sc - rec.tw / 2; if (s0 < 2 || s0 + rec.tw > r.L - 2) return false;
        runAt(r, sc, RA); if (RA[0] < 8 || RA[0] > W - 8 || RA[1] < 8 || RA[1] > H - 8 || env.hidden(c, S.X[rec.jm], S.Y[rec.jm] + env.lift(S.HD[rec.jm]), S.Z[rec.jm], SEE)) return false;
        let bend = 0, prev = runAng(r, s0); for (let u = 6; u <= rec.tw && bend <= RD_BEND; u += 6) { const an = runAng(r, s0 + u); let d = Math.abs(an - prev); if (d > Math.PI) d = 2 * Math.PI - d; bend += d; prev = an; } if (bend > RD_BEND) return false;
        runAt(r, s0, RA); const xa = RA[0]; runAt(r, s0 + rec.tw, RB); const rv = RB[0] < xa, q = rec.q, boxes = [];
        if (!glyphsOn(r, s0, rv, rec.sd, rec, (i, x, y, an, ex, ey) => { if (!clear(x - ex, y - ey, x + ex, y + ey)) return false; q[i * 3] = x; q[i * 3 + 1] = y; q[i * 3 + 2] = an; boxes.push([x - ex, y - ey, x + ex, y + ey]); })) return false;
        rec.boxes = boxes; for (const bb of boxes) nb.push(bb);
      }
      return true;
    }
    // ---- the names' canvas, after the engine's own names are placed and drawn (js/map3d.js drawOverlay): the road names, then the pins' stems, rings and
    // dots; the prints themselves go to the engine's layer of prints (sprites), or with the prints on the names' canvas are drawn here. True while a ring pulses ----
    function draw(ctx, c, k, W, H, placed, t, pr, phone) {
      kNow = k; sprites = NONE; if (quiz || !drawn.length || !ms) { names = NONE; return false; } seen(c, W, H); const cl = env.colors(); let anim = false;
      if (k >= RD_NAME_K) {
        const size = phone ? 10.5 : 11.5; let h = 0; for (const b of placed) h = (h * 31 + Math.round(b[0] * 2) * 7 + Math.round(b[1] * 2) * 13 + Math.round(b[2] * 2) * 3 + Math.round(b[3] * 2)) % 1000000007;
        const key = [camRev, W, H, h, src, selE, stat.builds, size, document.fonts ? document.fonts.status : '']; let same = nameK.length === key.length; for (let i = 0; same && i < key.length; i++) if (nameK[i] !== key[i]) same = false;
        const full = () => { names = layoutNames(c, k, W, H, placed, size); trackN = 0; tracked = !env.still(); };
        if (!same) { const light = !env.still() && trackN < TRACK && nameK.length === key.length && [1, 2, 4, 5, 6, 7, 8].every(i => nameK[i] === key[i]); nameK.length = 0; nameK.push(...key); if (light && track(c, W, H, placed)) { trackN++; tracked = true; } else full(); }
        else if (tracked && env.still()) full();   // (at rest: the full layout, once)
        if (names.length) {
          ctx.font = `600 ${size}px Figtree, system-ui, sans-serif`; if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = cl.halo; ctx.fillStyle = cl.name; ctx.globalAlpha = 1;
          for (const rec of names) {
            for (const b of rec.boxes) placed.push(b);
            if (rec.level) { ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.textAlign = rec.align; ctx.strokeText(rec.text, rec.x, rec.y); ctx.fillText(rec.text, rec.x, rec.y); continue; }
            ctx.textAlign = 'center'; const q = rec.q;
            for (let i = 0; i < rec.ch.length; i++) { const cs = Math.cos(q[i * 3 + 2]), sn = Math.sin(q[i * 3 + 2]); ctx.setTransform(pr * cs, pr * sn, -pr * sn, pr * cs, pr * q[i * 3], pr * q[i * 3 + 1]); ctx.strokeText(rec.ch[i], 0, 0); ctx.fillText(rec.ch[i], 0, 0); }
          }
          ctx.setTransform(pr, 0, 0, pr, 0, 0);
        }
      } else { names = NONE; nameK.length = 0; }
      if (!pinL.length) return anim;
      ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.lineCap = 'round'; ctx.strokeStyle = cl.ink; ctx.lineWidth = 1.5;
      for (const e of pinL) { // stems: from the dot up to the print's nearest edge (dashed where the point is behind a hill)
        if (!e.drawn) continue; const T = e.T * (pinHot(e) ? env.PR_HOT : 1), dx = e.sx - e.x, dy = e.sy - e.y, cs = Math.cos(e.tilt), sn = Math.sin(e.tilt), m = Math.max(Math.abs(dx * cs + dy * sn), Math.abs(dy * cs - dx * sn)); if (m <= T) continue;
        ctx.globalAlpha = e.hid ? .45 : .8; ctx.setLineDash(e.hid ? [3, 3] : NONE); ctx.beginPath(); ctx.moveTo(e.x + dx * T / m, e.y + dy * T / m); ctx.lineTo(e.sx, e.sy); ctx.stroke();
      }
      ctx.setLineDash(NONE); ctx.globalAlpha = 1;
      const ph = env.RM.matches ? -1 : (now() % 1600) / 1600, sq = clamp(Math.cos(c.ph) + .25, .45, 1);   // (sq: a dot lies on the ground, squashed by the view's tilt)
      for (const e of pinL) { // a pin not placed yet: a ring pulses out from its point (a still ring with reduced motion)
        if (!e.on || e.placed) continue; ctx.strokeStyle = cl.accent; ctx.lineWidth = 1.5; ctx.beginPath();
        if (ph < 0) { ctx.globalAlpha = .55; ctx.ellipse(e.sx, e.sy, 11, 11 * sq, 0, 0, Math.PI * 2); } else { ctx.globalAlpha = .65 * (1 - ph); ctx.ellipse(e.sx, e.sy, 6 + 14 * ph, (6 + 14 * ph) * sq, 0, 0, Math.PI * 2); anim = true; }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      for (const e of pinL) { if (!e.on) continue; ctx.globalAlpha = e.hid ? .5 : 1; ctx.fillStyle = cl.paper; ctx.beginPath(); ctx.ellipse(e.sx, e.sy, 5.5, 5.5 * sq, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = e.placed ? cl.ink : cl.accent; ctx.beginPath(); ctx.ellipse(e.sx, e.sy, 3.6, 3.6 * sq, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1; const list = [];
      for (let pass = 0; pass < 2; pass++) for (const e of pinL) {
        if (!e.drawn || pinHot(e) !== (pass === 1)) continue; const tx = pinTex(e.pid); if (!tx || tx.st !== 1) continue; const cv = pinSprite(tx, e, pass === 1, cl.accent);
        if (!env.old) { list.push([cv, { x: e.x, y: e.y, a: 1 }]); continue; }
        const w = cv.width * pr / cv._r; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(cv, Math.round(e.x * pr - w / 2), Math.round(e.y * pr - w / 2), w, w);
      }
      ctx.setTransform(pr, 0, 0, pr, 0, 0); sprites = list.length ? list : NONE;
      return anim;
    }
    function pinAt(sx, sy) { // the open road's print under a point: the topmost drawn (the hovered or dragged one first)
      let top = null, topHot = false;
      for (const e of pinL) { if (!e.drawn) continue; const hot = pinHot(e), h = e.T * (hot ? env.PR_HOT : 1) + 1, dx = sx - e.x, dy = sy - e.y, cs = Math.cos(e.tilt), sn = Math.sin(e.tilt); if (Math.abs(dx * cs + dy * sn) <= h && Math.abs(dy * cs - dx * sn) <= h && (hot || !topHot)) { top = e; topHot = hot; } }
      return top;
    }
    // the two hits the roads add to the engine's hit test: first of all the open road's prints (which 0), and after the spots a road (which 1)
    function hit(which, sx, sy, touch, c, k, W, H) {
      if (!which) { const pe = pinL.length && !quiz ? pinAt(sx, sy) : null; return pe ? { type: 'roadpin', id: selE && selE.r ? selE.r.id : null, pid: pe.pid } : null; }
      const e = roadAt(sx, sy, touch, c, k, W, H); return e ? { type: 'road', id: e.r.id } : null;
    }
    function dispose() { dead = true; clearTimeout(timer); timer = 0; job = null; hash = new Map(); if (ms) for (const m of ms) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } ms = null; drawn = []; pinL = NONE; sprites = NONE; names = NONE; }
    return {
      step, place, draw, hit, pinAt, deckTop, near, dispose,
      get sprites() { return sprites; },
      hover(pid) { if (pid !== hoverPin) { hoverPin = pid; env.kick(); } },
      drag(pid) { const e = pid ? pinL.find(q => q.pid === pid && q.drawn) : null; dragPin = pid || null; dragKeep = e ? [e.len, e.lean] : null; pinK.length = 0; env.kick(); },   // lifted (it keeps its stem), or set down
      // for tests and the console: what is drawn and what it cost
      get info() {
        const ix = m => ms && m.visible ? m.geometry.drawRange.count === Infinity ? m.geometry.index.count : Math.min(m.geometry.drawRange.count, m.geometry.index.count) : 0, t = ms ? ms.map(ix) : [0, 0, 0];
        return { roads: drawn.length, band, fine: fineKey, coarse, sampled: stat.sampled, lastSampled: stat.lastSampled.slice(), layouts: stat.layouts, index: ms ? ms.map(m => m.geometry.index ? m.geometry.index.version : -1) : [], ranges: ms ? ms.map(m => [m.geometry.drawRange.start, m.geometry.drawRange.count]) : [], busy: !!job || builtRev !== rev || built.band !== band || built.fine !== fineKey, builds: stat.builds, buildMs: stat.ms, slices: stat.slices, worstSlice: stat.worst, worstStep: stat.step, worstStepAt: stat.stepAt, samples: stat.samples, queries: stat.queries, again: stat.again,
          dragging: dragPin, hovered: hoverPin, triangles: stat.tris, drawnTriangles: (t[0] + t[1] + t[2]) / 3, calls: ms ? ms.filter(m => m.visible).length : 0, meshes: ms ? ms.map(m => m.visible) : [], sel: selE && selE.r ? selE.r.id : null, dashes: ghostKey,
          rule: { k: kNow, w: byLogK(RD_W, kNow), a: byLogK(RD_A, kNow), casing: rampLog(kNow, RD_CASE[0], RD_CASE[1]), notExplored: rampLog(kNow, RD_ND[0], RD_ND[1]), sel: Math.max(SEL_MIN, byLogK(RD_W, kNow) * SEL_K), case: CASE, edge: EDGE },
          shown: drawn.filter(shown).map(e => e.r.id), names: names.map(r => ({ id: r.id, text: r.text, level: r.level, boxes: r.boxes.map(b => b.slice()) })),
          pins: pinL.map(e => ({ pid: e.pid, dot: [e.sx, e.sy], up: [e.ux, e.uy], at: e.drawn ? [e.x, e.y] : null, len: e.drawn ? e.len : 0, lean: e.drawn ? e.lean : 0, side: e.drawn ? e.T * 2 - 2 * env.PR_EDGE : 0, tilt: e.drawn ? e.tilt : 0, hot: pinHot(e), placed: e.placed, hidden: e.hid, on: e.on })) };
      },
      road(id) { const e = drawn.find(q => q.r && q.r.id === id); if (!e) return null; const S = e.S; return { n: S.n, ls: S.ls.slice(), x: Array.from(S.X), z: Array.from(S.Z), y: Array.from(S.Y), hood: Array.from(S.HD), sl: Array.from(S.SL), sr: Array.from(S.SR), key: S.key, been: e.been }; },
      lift: { ground: LIFT.slice(0, 2), depth: LIFT.slice(2) },
      ground(x, z) { const q = env.ground(x, z, { h: 0, i: -1 }); return { h: q.h, i: q.i, lift: env.lift(q.i), water: !!q.w }; },   // the ground a road lies on at a point, as the engine gives it
      hiddenAt(x, y, z) { return cC ? env.hidden(cC, x, y, z, SEE) : false; },                                       // is that point behind a hill, from the camera of the last frame
    };
  }
  M3D.logRoads = { make, RD_W, RD_CASE, RD_ND, RD_NAME_K, RD_HIT_K, CLEAR, TRI_MAX };
})();
