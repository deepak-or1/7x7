// Seven by Seven, the 3D map: everything built. Loaded only when the 3D map is wanted (index.html), after js/map3d/land.js.
// A small mesh builder (lofts, boxes, tubes, all in code) and the stylised models made with it: the bridges, the San Francisco
// icons, the Las Vegas Strip icons, a generic skyline and the Strip's resorts, and the flag and the bookmark that mark a place.
// Dimensions are the real ones in metres, then enlarged per model so each reads on the map (see PLACED below).
// World frame: x = map x, z = map y (south), y = up; one unit is one map unit, about 143 m. Needs THREE. Defines window.M3D.models.
(function () {
  'use strict';
  const T = window.M3D.land, proj = T.proj, K = 1 / T.UNIT_M; // K: world units per metre
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RD_OFF = /[?&]m3d-roads=off(?:&|$)/.test(location.search);   // ?m3d-roads=off (js/map3d.js): no roads, and the seven bridges where they stood before the roads came (bridges below)
  const HS = window.M3D.hx() / 2.5;   // the heights' factor (js/map3d/land.js HX, ?m3d-tall) against the 2.5 the made-up skylines were drawn for
  // Base vertical exaggeration. The Golden Gate and both Bay Bridge spans
  // use 80% of it (spanScale). ?m3d-tall-bridge adjusts the base by HS^BE.
  const BE = (m => m && +m[1] >= 0 && +m[1] <= 2 ? +m[1] : 0)(/[?&]m3d-tall-bridge=([0-9.]+)(?:&|$)/.exec(location.search)), BV = 2.2 * Math.pow(HS, BE);
  const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cen = r => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return mul(c, 1 / r.length); };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  // ---------- the builder: flat triangles with a material name, a window UV and a glow factor per vertex ----------
  const allOf = it => { let r; do r = it.next(); while (!r.done); return r.value; };   // (what is made a piece at a time, made in one go)
  const CELL = 1 / 8; // the window texture is 8 x 8 cells; cell (0, 0) is always lit (solid glows sample its middle)
  const PHONE_OLD = typeof location !== 'undefined' && /[?&]m3d-phone=old(?:&|$)/.test(location.search);   // (the phone's smoothness, js/map3d.js PH: the map before it)
  // What a builder has made so far: its triangles in pages of PAGE, each a run of 33 numbers (three points, three normals, three window UVs, the glows, materials and shades), and not six plain lists, each copied whole to a larger one every time it was full: of all that opening the map
  // left behind for the browser to clear away, those were the largest part. A model's own file still finds the six lists on it (b.pos, b.nor, b.uv, b.glow, b.mat, b.sh): their length, and any number in them, read or written (view); one that does more with one (push, slice, a list of its own
  // put there) is given all six as the plain lists they were, from then on (lists). ?m3d-lists=old (js/map3d/land.js numbers): the plain lists from the start
  const LISTS_OLD = PHONE_OLD || (typeof location !== 'undefined' && /[?&]m3d-lists=old(?:&|$)/.test(location.search)), PAGE = 128, RUN = 33, SIX = ['pos', 'nor', 'uv', 'glow', 'mat', 'sh'], AT = [0, 9, 18, 24, 27, 30], WIDE = [9, 9, 6, 3, 3, 3];
  // (a finished model's pages go to the next one made: POOL of them at most, 8.7 MB, let go once none has been handed on for a while. Every number of a triangle is written when it is put down, so nothing of the model before is seen)
  const POOL = 256; let pool = [], poolT = 0; const pageOf = () => pool.pop() || new Float64Array(PAGE * RUN);
  const pagesBack = P => { for (const q of P) if (pool.length < POOL) pool.push(q); if (typeof setTimeout !== 'function') return; clearTimeout(poolT); poolT = setTimeout(() => { pool = []; }, 4000); };
  function view(b, i) {
    const w = WIDE[i], at = AT[i], v = { list: null }, num = p => { const k = typeof p === 'string' ? +p : NaN; return k >= 0 && k % 1 === 0 ? k : -1; }, all = () => { if (!v.list) b.lists(); return v.list; };
    v.it = new Proxy([], {
      get(_, p) { if (!v.list) { if (p === 'length') return b.n * w; const k = num(p); if (k >= 0) { const t = Math.floor(k / w); return t < b.n ? b.pages[t >> 7][(t & 127) * RUN + at + k - t * w] : undefined; } } const l = all(), q = l[p]; return typeof q === 'function' ? q.bind(l) : q; },
      set(_, p, x) { if (!v.list) { const k = num(p), t = Math.floor(k / w); if (k >= 0 && t < b.n) { b.pages[t >> 7][(t & 127) * RUN + at + k - t * w] = x; return true; } } all()[p] = x; return true; } });
    return v;
  }
  class Builder {
    constructor() { this.n = 0; this.pages = []; this.six = LISTS_OLD ? SIX.map(() => []) : null; this.views = []; this.names = []; this.lights = []; this.stack = []; this.M = new THREE.Matrix4(); this.v3 = new THREE.Vector3(); }
    lists() { if (this.six) return; const n = this.n, P = this.pages; this.six = SIX.map((_, i) => { const w = WIDE[i], l = []; for (let t = 0; t < n; t++) { const q = P[t >> 7], o = (t & 127) * RUN + AT[i]; for (let e = 0; e < w; e++) l.push(q[o + e]); } if (this.views[i]) this.views[i].list = l; return l; }); this.pages = []; this.n = 0; pagesBack(P); }
    // the three materials of the triangle just put down; and another glow for every corner that has the glow `from` and a material that `is` it
    mats(x, y, z) { if (this.six) { this.six[4].splice(-3, 3, x, y, z); return; } const t = this.n - 1, q = this.pages[t >> 7], o = (t & 127) * RUN + AT[4]; q[o] = x; q[o + 1] = y; q[o + 2] = z; }
    glows(from, is, to) { if (this.six) { const [, , , glow, mat] = this.six; for (let i = 0; i < mat.length; i++) if (glow[i] === from && is(mat[i])) glow[i] = to; return; } for (let t = 0; t < this.n; t++) { const q = this.pages[t >> 7], o = (t & 127) * RUN; for (let e = 0; e < 3; e++) if (q[o + AT[3] + e] === from && is(q[o + AT[4] + e])) q[o + AT[3] + e] = to; } }
    get corners() { return this.six ? this.six[3].length : this.n * 3; }   // (how many corners it has)
    id(name) { let i = this.names.indexOf(name); if (i < 0) { i = this.names.length; this.names.push(name); } return i; }
    push(m) { this.stack.push(this.M.clone()); this.M.multiply(m); } pop() { this.M.copy(this.stack.pop()); }
    // place(x, y, z, ryDeg, scale, fn): build inside a moved, turned and scaled frame
    frame(x, y, z, ry, s) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry * Math.PI / 180), new THREE.Vector3(s, s, s)); }
    place(x, y, z, ry, s, fn) { this.push(this.frame(x, y, z, ry, s)); fn(); this.pop(); }
    * placed(x, y, z, ry, s, fn) { this.push(this.frame(x, y, z, ry, s)); yield* window.M3D.steps(fn()); this.pop(); }   // (place, for a part made in steps)
    X(p) { const v = this.v3.set(p[0], p[1], p[2]).applyMatrix4(this.M); return [v.x, v.y, v.z]; }
    tri(m, a, b, c, na, nb, nc, ua, ub, uc, g, sa = 1, sb = 1, sc = 1) {
      if (!this.six) {
        const t = this.n++, e = t & 127; let q; if (e) q = this.pages[t >> 7]; else this.pages.push(q = pageOf()); let o = e * RUN;
        q[o++] = a[0]; q[o++] = a[1]; q[o++] = a[2]; q[o++] = b[0]; q[o++] = b[1]; q[o++] = b[2]; q[o++] = c[0]; q[o++] = c[1]; q[o++] = c[2]; q[o++] = na[0]; q[o++] = na[1]; q[o++] = na[2]; q[o++] = nb[0]; q[o++] = nb[1]; q[o++] = nb[2]; q[o++] = nc[0]; q[o++] = nc[1]; q[o++] = nc[2];
        q[o++] = ua[0]; q[o++] = ua[1]; q[o++] = ub[0]; q[o++] = ub[1]; q[o++] = uc[0]; q[o++] = uc[1]; q[o++] = g; q[o++] = g; q[o++] = g; q[o++] = m; q[o++] = m; q[o++] = m; q[o++] = sa; q[o++] = sb; q[o] = sc; return;
      }
      const [pos, nor, uv, glow, mat, sh] = this.six; sh.push(sa, sb, sc);
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); nor.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
      uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); glow.push(g, g, g); mat.push(m, m, m);
    }
    // rings of the same point count, skinned in order. o: { run (flat: the cells counted on from face to face), flat, cap (last ring, default true), cap0 (first ring), win: [across, up], lit: glow of a solid light }
    loft(mat, rings, o = {}) {
      const m = this.id(mat), R = rings.map(r => r.map(p => this.X(p))), n = R[0].length, nr = R.length, C = R.map(cen);
      let flip = false, found = false;
      for (let i = 0; i < nr - 1 && !found; i++) for (let j = 0; j < n && !found; j++) {
        const A = R[i][j], B = R[i][(j + 1) % n], D = R[i + 1][(j + 1) % n], N = cross(sub(B, A), sub(D, A)); if (len(N) < 1e-12) continue;
        const out = sub(mul(add(add(A, B), D), 1 / 3), mul(add(C[i], C[i + 1]), 0.5)); if (len(out) < 1e-9) continue;
        flip = dot(N, out) < 0; found = true;
      }
      const firstVertex = this.corners;
      const lit = o.lit != null, g = lit ? -o.lit : o.win ? (o.glow != null ? o.glow : 1) + (o.face || 0) * 10 : 0, solid = [CELL / 2, CELL / 2]; // a negative glow marks a solid light, tinted by its own colour
      const along = [0]; for (let i = 1; i < nr; i++) along.push(along[i - 1] + len(sub(C[i], C[i - 1]))); const tot = along[nr - 1] || 1;
      const ao = o.ao, shOf = i => ao ? lerp(ao[0], ao[1], along[i] / tot) : 1;
      const uvOf = (i, j, side) => lit ? solid : o.win ? [(o.flat ? (o.run ? j : side) * o.win[0] : j * o.win[0] / n) * CELL, along[i] / tot * o.win[1] * CELL] : [0, 0];
      // face normals, summed per vertex for the smooth case
      const acc = o.flat ? null : R.map(() => Array.from({ length: n }, () => [0, 0, 0]));
      const faces = [];
      for (let i = 0; i < nr - 1; i++) for (let j = 0; j < n; j++) {
        const k = (j + 1) % n, A = R[i][j], B = R[i][k], Cc = R[i + 1][k], D = R[i + 1][j];
        let N1 = cross(sub(B, A), sub(Cc, A)), N2 = cross(sub(Cc, A), sub(D, A)); if (flip) { N1 = mul(N1, -1); N2 = mul(N2, -1); }
        faces.push([i, j, k, N1, N2]);
        if (acc) { for (const [ii, jj] of [[i, j], [i, k], [i + 1, k]]) acc[ii][jj] = add(acc[ii][jj], N1); for (const [ii, jj] of [[i, j], [i + 1, k], [i + 1, j]]) acc[ii][jj] = add(acc[ii][jj], N2); }
      }
      for (const [i, j, k, N1, N2] of faces) {
        const A = R[i][j], B = R[i][k], Cc = R[i + 1][k], D = R[i + 1][j];
        const fn = norm(add(N1, N2)), nA = acc ? norm(acc[i][j]) : fn, nB = acc ? norm(acc[i][k]) : fn, nC = acc ? norm(acc[i + 1][k]) : fn, nD = acc ? norm(acc[i + 1][j]) : fn;
        const uA = uvOf(i, j, 0), uB = uvOf(i, j + 1, 1), uC = uvOf(i + 1, j + 1, 1), uD = uvOf(i + 1, j, 0);
        const s0 = shOf(i), s1 = shOf(i + 1);
        if (len(N1) > 1e-12) { if (flip) this.tri(m, A, Cc, B, nA, nC, nB, uA, uC, uB, g, s0, s1, s0); else this.tri(m, A, B, Cc, nA, nB, nC, uA, uB, uC, g, s0, s0, s1); }
        if (len(N2) > 1e-12) { if (flip) this.tri(m, A, D, Cc, nA, nD, nC, uA, uD, uC, g, s0, s1, s1); else this.tri(m, A, Cc, D, nA, nC, nD, uA, uC, uD, g, s0, s1, s1); }
      }
      const capAt = (i, other) => {
        const r = R[i], c = C[i]; let N = [0, 0, 0]; for (let j = 0; j < n; j++) N = add(N, cross(sub(r[j], c), sub(r[(j + 1) % n], c))); if (len(N) < 1e-12) return;
        let dir = sub(c, C[other]); if (len(dir) < 1e-9) dir = N; const f = dot(N, dir) < 0; N = norm(f ? mul(N, -1) : N);
        const u = lit ? solid : [0, 0], gg = lit ? g : 0;
        for (let j = 0; j < n; j++) { const a = r[j], b = r[(j + 1) % n]; if (f) this.tri(m, c, b, a, N, N, N, u, u, u, gg); else this.tri(m, c, a, b, N, N, N, u, u, u, gg); }
      };
      if (o.cap !== false) capAt(nr - 1, nr - 2); if (o.cap0) capAt(0, 1);
      // A lantern can glow more strongly at one end. Bake the ramp into its existing vertices.
      if (lit && o.litBase != null) {
        const h = C[nr - 1][1] - C[0][1];
        if (Math.abs(h) > 1e-8) for (let j = firstVertex, pos = this.pos, glow = this.glow, end = this.corners; j < end; j++) {
          const t = (pos[3 * j + 1] - C[0][1]) / h;
          glow[j] = -lerp(o.litBase, o.lit, Math.min(1, Math.max(0, t)));
        }
      }
    }
    // a flat wall of four corners with its own window cells at each (uv: [across, up], in cells), turned to look along out; face: the kind of facade (js/map3d.js TWR_FN)
    sheet(mat, pts, uvs, out, face, glow = 1) {
      const m = this.id(mat), P = pts.map(p => this.X(p)), o0 = this.X([0, 0, 0]), o1 = this.X(out), d = sub(o1, o0); let N = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))); const back = dot(N, d) < 0; if (back) N = mul(N, -1);
      const u = uvs.map(q => [q[0] * CELL, q[1] * CELL]), g = face * 10 + glow; for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) if (back) this.tri(m, P[i], P[k], P[j], N, N, N, u[i], u[k], u[j], g); else this.tri(m, P[i], P[j], P[k], N, N, N, u[i], u[j], u[k], g);
    }
    // a rectangle in plan, sx by sz, turned ry degrees about its centre
    rect(x, y, z, sx, sz, ry = 0) { const c = Math.cos(ry * Math.PI / 180), s = Math.sin(ry * Math.PI / 180); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const px = a * sx / 2, pz = b * sz / 2; return [x + px * c + pz * s, y, z - px * s + pz * c]; }); }
    frustum(mat, x, y, z, sx0, sz0, sx1, sz1, h, o = {}) { this.loft(mat, [this.rect(x, y, z, sx0, sz0, o.ry), this.rect(x, y + h, z, sx1, sz1, o.ry)], Object.assign({ flat: true }, o)); }
    box(mat, x, y, z, sx, sz, h, o) { this.frustum(mat, x, y, z, sx, sz, sx, sz, h, o); }
    circ(x, y, z, r, n, ph = 0, rz = r) { return Array.from({ length: n }, (_, j) => { const a = ph + j / n * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * rz]; }); }
    // a rounded square (superellipse) in plan
    sq(x, y, z, r, n, e = 4) { return Array.from({ length: n }, (_, j) => { const a = j / n * Math.PI * 2 + Math.PI / n, c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); return [x + c * k * r, y, z + s * k * r]; }); }
    cyl(mat, x, y, z, r0, r1, h, n = 10, o = {}) { this.loft(mat, [this.circ(x, y, z, r0, n), this.circ(x, y + h, z, r1, n)], o); }
    // revolve a profile [[r, y], ...] about the vertical through (x, z)
    lathe(mat, x, z, prof, n = 12, o = {}) { this.loft(mat, prof.map(([r, y]) => this.circ(x, y, z, r, n)), o); }
    frameOf(d) { let up = [0, 1, 0]; if (Math.abs(dot(norm(d), up)) > 0.97) up = [1, 0, 0]; const s = norm(cross(d, up)), u = norm(cross(s, d)); return [s, u]; }
    // a straight member of rectangular section from p to q
    beam(mat, p, q, w, h = w, o = {}) { const [s, u] = this.frameOf(sub(q, p)), a = mul(s, w / 2), b = mul(u, h / 2), ring = c => [sub(sub(c, a), b), sub(add(c, a), b), add(add(c, a), b), add(sub(c, a), b)]; this.loft(mat, [ring(p), ring(q)], Object.assign({ flat: true, cap0: true }, o)); }
    // a round member through points (cables, rings)
    tube(mat, pts, r, sides = 5, o = {}) {
      const rings = pts.map((p, i) => { const d = sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]), [s, u] = this.frameOf(d); return Array.from({ length: sides }, (_, j) => { const a = j / sides * Math.PI * 2; return add(p, add(mul(s, Math.cos(a) * r), mul(u, Math.sin(a) * r))); }); });
      this.loft(mat, rings, Object.assign({ cap: false }, o));
    }
    // a round member between two points with a radius at each end (columns at an angle, spokes, discs)
    rod(mat, p, q, r0, r1 = r0, sides = 8, o = {}) { const [s, u] = this.frameOf(sub(q, p)), ring = (c, r) => Array.from({ length: sides }, (_, j) => { const a = j / sides * Math.PI * 2; return add(c, add(mul(s, Math.cos(a) * r), mul(u, Math.sin(a) * r))); }); this.loft(mat, [ring(p, r0), ring(q, r1)], Object.assign({ cap0: true }, o)); }
    light(p, kind, size = 1) { const q = this.X(p); this.lights.push({ x: q[0], y: q[1], z: q[2], kind, size }); }
    finish() { return allOf(this.finishing()); }
    // finish, a piece at a time: it leaves off (yield) after every PIECE numbers written out, and gives the model
    * finishing() {
      const g = new THREE.BufferGeometry(), six = this.six, n = this.corners, P0 = this.pages, PIECE = 65536;
      const out = function* (k, T) { const j = SIX.indexOf(k), L = six && six[j], w = WIDE[j], A = new T(L ? L.length : n / 3 * w); if (L) for (let i = 0, m = L.length; i < m;) { const e = Math.min(m, i + PIECE); for (; i < e; i++) A[i] = L[i]; yield; }
        else for (let t = 0, i = 0, m = n / 3, y = Math.floor(PIECE / w); t < m;) { const e = Math.min(m, t + y); for (; t < e; t++) { const q = P0[t >> 7]; let o = (t & 127) * RUN + AT[j]; for (let c = 0; c < w; c++) A[i++] = q[o++]; } yield; } return A; };
      // (the lists it was made from are let go here: a model is finished once, and some builders are kept alive long after by a small function that can see them (the bridges', by nearParts;
      // each square's, by its lamplight), 63 MB of plain lists in all. ?m3d-phone=old: kept, as before)
      for (const [name, k, w] of [['position', 'pos', 3], ['normal', 'nor', 3], ['uv', 'uv', 2], ['glow', 'glow', 1]]) { g.setAttribute(name, new THREE.BufferAttribute(yield* out(k, Float32Array), w)); if (six && !PHONE_OLD) six[SIX.indexOf(k)] = []; }
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      // (the box and the ball round it as three.js works them out, a piece at a time)
      yield; const P = g.attributes.position, v = new THREE.Vector3(), box = g.boundingBox = new THREE.Box3(), ball = g.boundingSphere = new THREE.Sphere(); for (let i = 0; i < n; i++) { box.expandByPoint(v.fromBufferAttribute(P, i)); if (i % PIECE === PIECE - 1) yield; }
      box.getCenter(ball.center); let far = 0; for (let i = 0; i < n; i++) { far = Math.max(far, ball.center.distanceToSquared(v.fromBufferAttribute(P, i))); if (i % PIECE === PIECE - 1) yield; } ball.radius = Math.sqrt(far); yield;
      const o = { geometry: g, mat: yield* out('mat', Uint8Array), shade: yield* out('sh', Float32Array), names: this.names.slice(), lights: this.lights, tris: n / 3 };
      if (!PHONE_OLD) { if (six) six[4] = six[5] = []; else pagesBack(P0); this.pages = []; this.n = 0; }
      return o;
    }
  }
  SIX.forEach((k, i) => Object.defineProperty(Builder.prototype, k, { configurable: true, enumerable: true, get() { return this.six ? this.six[i] : (this.views[i] || (this.views[i] = view(this, i))).it; }, set(l) { this.lists(); this.six[i] = l; } }));

  // ---------- the bridges ----------
  // A bridge frame: x metres along the line from A to B, lat metres to the left (widened by wex), heights in metres above the
  // water (raised by vex) or above the deck. The deck meets the ground at an end where the ground is below it; where the hill is
  // higher it runs into the hillside, as the real roads do.
  function bridgeFrame(a, b, wex, vex, ground) {
    const A = proj(a), B = proj(b), Lw = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / Lw, (B[1] - A[1]) / Lw], n = [-u[1], u[0]];
    const f = { A, B, L: Lw / K, u, n, vex, wex };
    f.P = (x, lat, y) => [A[0] + u[0] * x * K + n[0] * lat * wex * K, y, A[1] + u[1] * x * K + n[1] * lat * wex * K];
    // the deck's height along it. At an end that reaches land: where the land's top at the shore stands above the deck (a block stands T.TOP0 above
    // the water even at sea level), the deck rises to it over its last stretch, eased, at about RG (so the road on the land meets it, as one
    // surface); where the land is lower, the deck comes to the ground at its end as before (blendA, blendB). Beyond the point where it runs into
    // the land it goes on just under the ground (so it never comes out again on the far side of a hill: deckRaw, js/map3d/roads.js, is the
    // height it would have, for the portal where it goes in). shores: per end, the shore's distance from that end and the rise there (metres, map units)
    f.setDeck = (zr, blendA, blendB) => {
      const g0 = x => { const p = f.P(x, 0, 0); return ground(p[0], p[2]); }, base = x => zr(x) * vex * K, RG = 0.06, LOW = T.LAND_TOP + 0.005;
      const ends = [0, 1].map(e => { const at = d => e ? f.L - d : d; let xs = null; for (let d = 0; d < f.L / 2; d += 10) if (g0(at(d)) <= LOW) { xs = d; break; }
        if (xs === 0) { for (let d = 10; d <= 300; d += 10) { const x = e ? f.L + d : -d; if (g0(x) > LOW) { let gL = -Infinity; for (let q = d; q <= d + 30; q += 10) gL = Math.max(gL, g0(e ? f.L + q : -q)); const rise = gL - 0.005 - base(at(0)); return rise > 0.005 ? { rise, xs: 0, R: clamp(rise / K / RG, 150, f.L * 0.4) } : { rise: 0 }; } } return { rise: 0 }; }   // (the end in the water short of the shore, as the Bay Bridge's at Oakland: the land just beyond it)
        if (!xs) return { rise: 0 };   // (none)
        let gS = -Infinity; for (let d = Math.max(0, xs - 30); d < xs; d += 10) gS = Math.max(gS, g0(at(d)));
        const rise = gS - 0.005 - base(at(xs)); if (!(rise > 0.005)) return { rise: 0, xs };
        return { rise, xs, R: clamp(rise / K / RG, 150, f.L * 0.4) }; });
      const gE = g => T.WATER && g <= LOW ? g + 0.005 : g - 0.03;   // (what an end comes down to: just under a block's ground; off the blocks, the shore at its real height, just over the low land: never under it, nor the sea)
      const yA = base(0), yB = base(f.L), gA = Math.min(gE(ground(A[0], A[1])), yA + 0.3), gB = Math.min(gE(ground(B[0], B[1])), yB + 0.3), [eA, eB] = ends;
      const raw = x => base(x) + (eA.rise ? eA.rise * (1 - sstep((x - eA.xs) / eA.R)) : blendA ? (gA - yA) * (1 - sstep(x / blendA)) : 0) + (eB.rise ? eB.rise * sstep((x - (f.L - eB.xs - eB.R)) / eB.R) : blendB ? (gB - yB) * sstep((x - (f.L - blendB)) / blendB) : 0);
      // (where it is in the land: from each end inwards up to the first point clear of the ground, the ground every 10 m)
      const cut = [0, 1].map(e => { const gs = []; for (let d = 0; d < f.L / 2; d += 10) { const x = e ? f.L - d : d, g = g0(x); if (g <= LOW || g <= raw(x) - 0.02) return { d, gs }; gs.push(g); } return { d: 0, gs: [] }; });
      const under = (e, d) => { const c = cut[e]; if (!(d < c.d)) return Infinity; const i = d / 10, j = Math.min(c.gs.length - 1, Math.floor(i)), t = Math.min(1, i - j); return lerp(c.gs[j], c.gs[Math.min(c.gs.length - 1, j + 1)], t) - 0.03; };
      f.visibleStart = cut[0].d; f.visibleEnd = f.L - cut[1].d;   // (where it comes out of the ground, and where it goes in)
      f.deckRaw = raw; f.shores = ends.map(o => o.xs != null ? [o.xs, o.rise / K] : null);
      f.deck = x => Math.min(raw(x), under(0, x), under(1, f.L - x));
    };
    f.H = (x, lat, hm) => f.P(x, lat, hm * vex * K);               // a height above the water
    f.D = (x, lat, dm) => f.P(x, lat, f.deck(x) + dm * vex * K);   // a height above the deck
    return f;
  }
  const range = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
  // the roadway's top as the mesh has it: dm metres above the deck at the stations it was made at, straight between them (f.top(x); for what is laid
  // on the roadway, js/map3d/logroads.js: the deck's own curve stands a little over or under the mesh between two stations)
  function roadTop(f, xs, dm) {
    const s = f.tops = (f.tops || []).concat(xs.map(x => [x, f.deck(x) + dm * f.vex * K])).sort((p, q) => p[0] - q[0]);
    f.top = x => { let a = 0, c = s.length - 1; if (x <= s[0][0]) return s[0][1]; if (x >= s[c][0]) return s[c][1]; while (c - a > 1) { const m = (a + c) >> 1; if (s[m][0] <= x) a = m; else c = m; } return lerp(s[a][1], s[c][1], (x - s[a][0]) / (s[c][0] - s[a][0] || 1)); };
  }
  // a deck slab between stations: lat half-width hw, from `under` below the deck to its top, with a darker road on it
  function deckSlab(b, f, mat, x0, x1, hw, under, step, road) {
    const xs = range(x0, x1, step); f.hw = Math.max(f.hw || 0, hw);   // (hw: the deck's half width, for the roads that meet it, js/map3d/roads.js)
    roadTop(f, xs, road ? 1.4 : 0);
    b.loft(mat, xs.map(x => [f.D(x, -hw, -under), f.D(x, hw, -under), f.D(x, hw, 0), f.D(x, -hw, 0)]), { flat: true, cap0: true });
    if (road) b.loft(road, xs.map(x => [f.D(x, -hw * 0.72, 0.2), f.D(x, hw * 0.72, 0.2), f.D(x, hw * 0.72, 1.4), f.D(x, -hw * 0.72, 1.4)]), { flat: true, cap0: true });
  }
  const bbox = (b, f, mat, x0, x1, l0, l1, p0, p1, o) => b.loft(mat, [[p0(x0, l0), p0(x1, l0), p0(x1, l1), p0(x0, l1)], [p1(x0, l0), p1(x1, l0), p1(x1, l1), p1(x0, l1)]], Object.assign({ flat: true, cap0: true }, o));
  // a hanging cable from p to q (world points), sagging `sag` world units below the straight line at the middle
  const cablePts = (p, q, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sag * 4 * t * (1 - t), lerp(p[2], q[2], t)]; });
  const cableY = (p, q, sag, t) => lerp(p[1], q[1], t) - sag * 4 * t * (1 - t);

  // Keep the road profile used for traffic and shore joins. Paint the walking edge,
  // roadway and steelwork into the bridge's existing mesh, with no overlapping surfaces.
  // Reduce the three landmark spans together. Road joins and deck lights use this same frame.
  const spanScale = BV * .80;
  function spanDeck(b,f,x0,x1,hw,depth,step,type) {
    const gate = type === 'gate', east = type === 'east';
    const rim = gate ? 'gateSun' : east ? 'bayWhite' : 'bayTrim';
    const frame = gate ? 'gateFrame' : east ? 'bayShade' : 'bayBeam';
    const line = gate ? 'gateShade' : 'bayDark';
    const xs = range(x0,x1,step);
    f.hw = Math.max(f.hw||0,hw);
    roadTop(f, xs, 1.35);
    const blank=[0,0];
    // Each strip goes along the deck between offsets (lateral, height).
    function strip(name,a,c,hint,shade=1) {
      const m=b.id(name);
      let p=f.D(x0,...a), q=f.D(x0,...c);
      for(let k=1;k<xs.length;k++){
        const r=f.D(xs[k],...a), t=f.D(xs[k],...c);
        let n=norm(cross(sub(q,p),sub(t,p)));
        const reverse=dot(n,hint)<0;
        if(reverse)n=mul(n,-1);
        function tri(i,j,k){ b.tri(m,i,reverse?k:j,reverse?j:k,n,n,n,blank,blank,blank,0,shade,shade,shade); }
        tri(p,q,t); tri(p,t,r);
        p=r; q=t;
      }
    }
    const up=[0,1,0], w=hw*(east ? .87 : .79);
    strip(line,[-hw,-depth],[hw,-depth],[0,-1,0]);
    const median=east?1.9:.29;
    strip(east?'bayTrim':'spanStripe',[-median,1.35],[median,1.35],up);
    for(const sign of [-1,1]){
      const e=hw*sign, a=w*sign, normal=[sign*f.n[0],0,sign*f.n[1]];
      strip('spanRoad',[sign*median,1.35],[a,1.35],up);
      strip(rim,[a,1.35],[e,1.7],up);
      strip(rim,[e,1.7],[e,0],normal);
      strip(frame,[e,0],[e,-depth*.8],normal,east ? .93 : .64);
      strip(line,[e,-depth*.8],[e,-depth],normal);
      if (!east) {
        // Flat diagonal webs on the side, recessed in color to stay quiet at distance.
        const bays=range(x0,x1,gate?26:30), m=b.id(gate?'gateWeb':'bayWeb');
        // The first and last diagonals end inside the sampled shore profile.
        const point=(x,y)=>f.D(clamp(x,x0,x1),e+sign*.12,y);
        for(let i=1;i<bays.length;i++){
          const x=bays[i-1],z=bays[i], a=i%2?0:-depth*.82, c=i%2?-depth*.82:0;
          const p=point(x-2.4,a), q=point(x+2.4,a), r=point(z+2.4,c), t=point(z-2.4,c);
          const tri=(A,B,C)=>b.tri(m,A,B,C,normal,normal,normal,blank,blank,blank,0);
          if(dot(cross(sub(q,p),sub(r,p)),normal)>0){tri(p,q,r);tri(p,r,t);}
          else {tri(p,r,q);tri(p,t,r);}
        }
      }
    }
  }

  function towerLeg(b,f,x,lat,rings,mat){
    const section=([h,w,t])=>[f.H(x-w,lat-t,h),f.H(x+w,lat-t,h),f.H(x+w,lat+t,h),f.H(x-w,lat+t,h)];
    b.loft(mat,rings.map(section),{flat:true,ao:[.76,1.05]});
  }
  // Art Deco reveals running up the two outside corners of each stepped upright.
  function gatePier(b,f,x,s) {
    const lat=s*13.7;
    const levels=[[12,10.7,4.6],[115,9.1,3.95],[118,8.1,3.6],[181,7.4,3.3],[184,6.9,3.1],[226,6.25,2.9],[231,4.6,2.2]];
    towerLeg(b,f,x,lat,levels,'gateFrame');
    for(const edge of [-1,1]){
      const rings=levels.slice(0,-1).map(([h,w,t])=>{
        const a=x+edge*w*.73,u=lat+s*t;
        return [f.H(a-1.4,u-s*.26,h),f.H(a+1.4,u-s*.26,h),f.H(a+1.4,u+s*.48,h),f.H(a-1.4,u+s*.48,h)];
      });
      b.loft('gateSun',rings,{flat:true,ao:[.78,1]});
    }
    bbox(b,f,'gateSun',x-5,x+5,lat-2.4,lat+2.4,(u,v)=>f.H(u,v,226),(u,v)=>f.H(u,v,232));
  }
  function portal(b,f,x,h) {
    const span=h>180?11.2:10.8;
    const end=(u,y)=>[f.H(x-5,u,y),f.H(x+5,u,y),f.H(x+5,u,h+3.7),f.H(x-5,u,h+3.7)];
    b.loft('gateFrame',[end(-span,h-9),end(-7.4,h-3.3),end(7.4,h-3.3),end(span,h-9)],{flat:true,cap:false});
  }

  // On the headlands, follow the edge of the raised relief with a battered
  // stone bank. All positions are fixed at build time in the bridge batch.
  function rockBank(b,f,ground,edge) {
    let prev;
    const uv=[0,0];
    function face(mat,a,c,d) {
      let n=norm(cross(sub(c,a),sub(d,a)));
      if(n[1]<0) { n=mul(n,-1); [c,d]=[d,c]; }
      b.tri(b.id(mat),a,c,d,n,n,n,uv,uv,uv,0);
    }
    for(let i=0;i<edge.length;i++){
      // Longitudinal and lateral metres, then the direction of the sea.
      const [x,l,dx,dl]=edge[i];
      const pos=(r,y)=>f.P(x+r*dx,(l+r*dl)/f.wex,y);
      const p=pos(-14,0), h=ground(p[0],p[2]);
      const cap=Math.min(.95,h*.87), run=Math.min(68,cap*74+11);
      const j=Math.sin(i*10.34), row=[pos(-16,cap),pos(5+3*j,cap*(.69+.16*j)),
        pos(run*(.59+.17*j),cap*(.35-.09*j)),pos(run,T.WATER?-.01:.013),pos(run+7+j*6,-.013)];
      // (at the waterfront's real height the rock goes straight into the water: its band of foam showed as pale slivers past the low bank)
      if(prev) for(let k=0;k<(T.WATER?3:4);k++) {
        const mat=k===3?'surf':k===2?'wetRock':'bluff';
        face(mat,prev[k],row[k],row[k+1]);
        face(mat,prev[k],row[k+1],prev[k+1]);
      }
      prev=row;
    }
  }
  function gateBanks(b, f, ground) {
    // Follow Fort Point around the corner to the beach, with a lower stone apron.
    rockBank(b,f,ground,[[116,-45,.18,-.64],[158,-20,.81,-.24],[163,5,.91,0],
      [157,31,.9,.12],[148,54,.94,.33],[142,77,.57,.8],[79,87,.2,.75],
      [26,103,.35,.8],[-6,127,.71,.62],[-17,155,.8,.36],[-32,180,.9,.3],
      [-46,201,.8,.21],[-52,230,.7,.24],[-57,255,.58,.1],[-62,284,.6,.16],
      [-66,310,.56,.08],[-68,335,.54,.1],[-74,370,.48,.1],[-81,405,.32,.1],[-92,443,0,0]]);
    // West of the Marin approach, then around the point to the north anchorage.
    const cliff = [[-1060,1990],[-942,1978],[-837,1968],[-755,1963],[-698,1961],[-638,1956],
      [-592,1950],[-518,1948],[-463,1944],[-405,1934],[-363,1918],[-311,1899],
      [-257,1878],[-214,1863],[-168,1844],[-130,1829],[-98,1818],[-75,1808]];
    rockBank(b,f,ground,cliff.map(([l,x])=>[x,l,-1,0]).concat([
      [1810,-60,-.62,.6],[1828,-48,-.23,.58],[1867,-40,0,.53],[1920,-35,0,.47],
      [1980,-30,0,.5],[2060,-26,0,.47],[2120,-24,0,.41],[2210,-21,0,.44],
      [2300,-18,0,.54],[2380,-10,0,.52],[2435,13,-.32,.72],[2492,40,-.7,.69],[2593,80,-1,.4],[2660,119,-1,.21],[2678,160,-.68,.1],[2700,201,0,0]]));
  }
  function goldenGate(b, ground) {
    const f = bridgeFrame([-122.4773, 37.8095], [-122.4790, 37.8335], 2.03, spanScale, ground), L = f.L;
    const xS = 0.19 * L, xN = xS + 1280, mid = (xS + xN) / 2, xa0 = xS - 343, xa1 = xN + 343;
    f.setDeck(x => Math.max(62, 75 - 5 * Math.pow((x - mid) / 640, 2)), xS - 120, L - xN - 120);
    gateBanks(b, f, ground);
    spanDeck(b,f,0,f.visibleEnd,13.7,8.2,70,'gate');
    for (const x of [xS, xN]) {
      for (const s of [-1,1]) gatePier(b,f,x,s);
      for (const h of [47,116,154,189,222]) portal(b,f,x,h);
      towerLeg(b,f,x,0,[[-4,24,24],[7,24,24],[10,19,21],[14,19,21]],'spanFoot');
      b.light(f.H(x, -13.7, 234), 'red', 1.5); b.light(f.H(x, 13.7, 234), 'red', 1.5);
      for (const hh of [47,116,154,189,222]) b.light(f.H(x, 0, hh), 'warm', 1.6);
    }
    // Approach supports and the arch below the Fort Point end.
    for (const a of [xa0,xa1]) {
      bbox(b,f,'spanFoot',a-15,a+15,-18,18,(x,l)=>f.H(x,l,-4),(x,l)=>f.D(x,l,-25),{ao:[.58,1]});
      bbox(b,f,'gateShade',a-8,a+8,-15,15,(x,l)=>f.D(x,l,-28),(x,l)=>f.D(x,l,-22));
    }
    for(const s of [-1,1]){
      const arch=range(10,xa0,16).map(x=>{
        const t=(x-10)/(xa0-10);
        return f.D(x,s*10.2,-42+31*4*t*(1-t));
      });
      b.tube('gateFrame',arch,.037,4);
      for(const p of arch.slice(1,-1)){
        const x=((p[0]-f.A[0])*f.u[0]+(p[2]-f.A[1])*f.u[1])/K;
        b.beam('gateShade',p,f.D(x,s*10.2,-8),.025,.025,{cap:false,cap0:false});
      }
      for(const x of range(xa1+78,f.visibleEnd-37,92)){
        bbox(b,f,'gateFrame',x-4,x+4,s*9-1.9,s*9+1.9,(u,l)=>f.H(u,l,-2),(u,l)=>f.D(u,l,-7),{cap:false,cap0:false});
      }
    }
    const top = 226 * f.vex * K, r = .029;
    for (const s of [-1, 1]) {
      const lat = s * 13.7, a0 = f.D(xa0, lat, 3), a1 = f.D(xa1, lat, 3), tS = f.P(xS, lat, top), tN = f.P(xN, lat, top), low = f.deck(mid) + 9 * f.vex * K;
      const sagMain = top - low, runs = [[a0, tS, 0.12, 8, xa0, xS], [tS, tN, sagMain, 26, xS, xN], [tN, a1, 0.12, 8, xN, xa1]];
      for (const [p, q, sag, n, x0, x1] of runs) {
        b.tube('gateWire', cablePts(p, q, sag, n), r, 4);
        for (const x of range(x0, x1, 53).slice(1, -1)) { const t = (x - x0) / (x1 - x0), y = cableY(p, q, sag, t), d = f.D(x, lat, 0); if (y - d[1] > 0.09) b.beam('gateWire', d, [d[0], y, d[2]], .015,undefined,{cap:false,cap0:false}); }
        for (const x of range(x0, x1, 64)) { const t = (x - x0) / (x1 - x0), d = f.D(x, lat, 0); b.light([d[0], cableY(p, q, sag, t) + 0.03, d[2]], 'warm', 0.8); }
      }
      // the anchorage pylons at the ends of the side spans
      for (const x of [xa0, xa1]) bbox(b, f, 'gateFrame', x - 7, x + 7, lat - 3, lat + 3, (xx, l) => f.D(xx, l, -30), (xx, l) => f.D(xx, l, 22));
      for (const x of range(0, f.visibleEnd, 90)) b.light(f.D(x, lat, 3), 'warm', 0.55);
    }
    return f;
  }

  function bayWest(b, ground, off) {
    const f = bridgeFrame(off ? [-122.3886, 37.7870] : [-122.38932, 37.78746], [-122.3668, 37.8085], 2.03, spanScale, ground), L = f.L;   // (its west end on the real I-80, js/map3d/roaddata.js: it stood 80 m south-east of it, and the road met no deck; ?m3d-roads=off: where it stood, RD_OFF)
    const a0 = Math.max(60, (L - 2824) * 0.55), W2 = a0 + 354, W3 = W2 + 704, W4 = W3 + 354, W5 = W4 + 354, W6 = W5 + 704, a1 = W6 + 354;
    const zr = x => x <= W2 ? lerp(T.WATER ? 30 : 50, 70, sstep(x / W2)) : 70;
    f.setDeck(zr, T.WATER ? 0 : a0 + 120, 0);   // (T.WATER: the shore no longer as high as the deck: it comes in over it, going down towards Rincon Hill, and the freeway carries it on)
    spanDeck(b,f,0,L,10.2,10,80,'west');
    for (const [x, H] of [[W2, 144], [W3, 158], [W5, 158], [W6, 144]]) {
      for(const s of [-1,1]) towerLeg(b,f,x,s*11.5,[[4,8.3,3.2],[72,6.7,2.5],[H+3,5.5,2.12]],'bayBeam');
      towerLeg(b,f,x,0,[[-4,15,18],[6,15,18],[10,12,16]],'spanFoot');
      // struts and the X bracing between the legs, above the roadway
      const zd = zr(x), lv = [zd + 22, zd + 22 + (H - zd - 22) / 2, H - 3];
      for (const zc of [zd - 16, lv[0], lv[1], lv[2]]) bbox(b, f, 'bayShade', x - 3, x + 3, -10, 10, (xx, l) => f.H(xx, l, zc - 2.5), (xx, l) => f.H(xx, l, zc + 2.5));
      for (let i = 0; i < 2; i++) for (const s of [-1, 1]) b.beam('bayShade', f.H(x, s * 10, lv[i] + 2), f.H(x, -s * 10, lv[i + 1] - 2), .023,.032,{cap:false,cap0:false});
      for(const s of [-1,1]) b.beam('bayShade',f.H(x,s*11,11),f.H(x,-s*11,zd-16),.03,.03,{cap:false,cap0:false});
      b.light(f.H(x, 0, H + 6), 'red', 1.3);
    }
    // the centre anchorage, a concrete monolith, and the San Francisco anchorage
    const za = zr(W4);
    towerLeg(b,f,W4,0,[[-4,39,19],[5,39,19],[8,34,17]],'bayShade');
    towerLeg(b,f,W4,0,[[za-16,31,16],[za-12,31,16],[za-9,29,15]],'bayTrim');
    b.loft('spanFoot', [[f.H(W4 - 33, -17, -4), f.H(W4 + 33, -17, -4), f.H(W4 + 33, 17, -4), f.H(W4 - 33, 17, -4)], [f.H(W4 - 30, -15, za - 9), f.H(W4 + 30, -15, za - 9), f.H(W4 + 30, 15, za - 9), f.H(W4 - 30, 15, za - 9)]], { flat: true });
    for (const s of [-1, 1]) b.loft('spanFoot', [[f.H(W4 - 26, s * 11.5 - 3, za - 9), f.H(W4 + 26, s * 11.5 - 3, za - 9), f.H(W4 + 26, s * 11.5 + 3, za - 9), f.H(W4 - 26, s * 11.5 + 3, za - 9)], [f.H(W4 - 8, s * 11.5 - 2.4, za + 17), f.H(W4 + 8, s * 11.5 - 2.4, za + 17), f.H(W4 + 8, s * 11.5 + 2.4, za + 17), f.H(W4 - 8, s * 11.5 + 2.4, za + 17)]], { flat: true });
    bbox(b, f, 'spanFoot', a0 - 30, a0 + 14, -15, 15, (xx, l) => f.H(xx, l, -4), (xx, l) => f.D(xx, l, -9));
    const r = .025, tp = (x, lat, h) => f.H(x, lat, h);
    for (const s of [-1, 1]) {
      const lat = s * 11.5, run = [[f.D(a0, lat, 3), tp(W2, lat, 143), 0.05, a0, W2, 8], [tp(W2, lat, 143), tp(W3, lat, 157), 0, W2, W3, 20], [tp(W3, lat, 157), tp(W4, lat, za + 16), 0.05, W3, W4, 8], [tp(W4, lat, za + 16), tp(W5, lat, 157), 0.05, W4, W5, 8], [tp(W5, lat, 157), tp(W6, lat, 143), 0, W5, W6, 20], [tp(W6, lat, 143), f.D(a1, lat, 3), 0.05, W6, a1, 8]];
      for (const [p, q, sg, x0, x1, n] of run) {
        let sag = sg; if (!sag) sag = (p[1] + q[1]) / 2 - (f.deck((x0 + x1) / 2) + 3.5 * f.vex * K);
        b.tube('bayWire', cablePts(p, q, sag, n), r, 4);
        for (const x of range(x0, x1, 50).slice(1, -1)) { const t = (x - x0) / (x1 - x0), y = cableY(p, q, sag, t), d = f.D(x, lat, 0); if (y - d[1] > 0.1) { b.beam('bayWire', d, [d[0], y, d[2]], .014,undefined,{cap:false,cap0:false}); if (s > 0) for (let k = 1; k <= 3; k++) { const yy = lerp(d[1], y, k / 3.4); if (yy - d[1] > 0.08) b.light([d[0], yy, d[2]], 'white', 0.75); } } } // the Bay Lights: white lights up the hangers of the north cable
        for (const x of range(x0, x1, 60)) { const t = (x - x0) / (x1 - x0), d = f.D(x, lat, 0); b.light([d[0], cableY(p, q, sag, t) + 0.03, d[2]], 'white', 0.8); }
      }
      for (const x of range(0, L, 100)) b.light(f.D(x, lat, 3), 'warm', 0.5);
    }
    return f;
  }

  function bayEast(b, ground, off) {
    const f = off ? bridgeFrame([-122.3590, 37.8135], [-122.3200, 37.8230], 1.36, spanScale, ground) : bridgeFrame([-122.3641, 37.8110], [-122.3277, 37.8220], 1.36, spanScale, ground), L = f.L;   // (?m3d-roads=off: where it stood before the roads, RD_OFF)
    const W2 = 300, Tx = 480, E2 = 865, sk1 = Math.min(L - 300, E2 + 160 * 13);
    const zr = x => x <= E2 ? 52 : x <= sk1 ? lerp(52, 12, sstep((x - E2) / (sk1 - E2))) : lerp(12, 6, (x - sk1) / (L - sk1));
    f.setDeck(zr, 0, 420);
    spanDeck(b,f,0,E2,36,6,80,'east'); spanDeck(b,f,E2,L,36,5,110,'east');
    for (const x of range(E2, sk1, 160).slice(1)) if (zr(x) > 14) bbox(b, f, 'spanFoot', x - 5, x + 5, -22, 22, (xx, l) => f.H(xx, l, -4), (xx, l) => f.D(xx, l, -5));
    for (const x of [W2, E2]) bbox(b, f, 'spanFoot', x - 7, x + 7, -30, 30, (xx, l) => f.H(xx, l, -4), (xx, l) => f.D(xx, l, -6));
    // the single white tower and its cable, looped down to both edges of the deck
    const H=160;
    for(const dx of [-1,1]) for(const dz of [-1,1]){
      const leg=(h,a,r,t)=>[[-r,-t],[r,-t],[r,t],[-r,t]].map(([i,j])=>f.H(Tx+dx*a+i,dz*a*.63+j,h));
      b.loft('bayWhite',[leg(4,6.1,2.9,1.86),leg(53,5.3,2.65,1.67),leg(156,2.4,2.25,1.42)],{flat:true,ao:[.68,1.]});
    }
    for(const y of [29,75,98,119,138]){
      const half=6.8-.027*y;
      bbox(b,f,'bayWhite',Tx-half,Tx+half,-half*.65,half*.65,(x,l)=>f.H(x,l,y-1.1),(x,l)=>f.H(x,l,y+1.1));
    }
    towerLeg(b,f,Tx,0,[[155,5,3.5],[160,4.6,3.2]],'bayWhite');
    bbox(b, f, 'spanFoot', Tx - 16, Tx + 16, -12, 12, (xx, l) => f.H(xx, l, -4), (xx, l) => f.H(xx, l, 6));
    b.light(f.H(Tx, 0, H + 5), 'red', 1.3);
    for (const s of [-1, 1]) {
      const top = f.H(Tx, s * 1.5, H - 3);
      for (const [xe, sag] of [[E2 - 12, 0.3], [W2 + 8, 0.08]]) {
        const e = f.D(xe, s * 35.5, 1.7), pts = cablePts(top, e, sag, 14); b.tube('bayWhite', pts, .028, 4);
        for (let i = 2; i < pts.length - 1; i += 1) { const t = i / (pts.length - 1), x = lerp(Tx, xe, t), d = f.D(x, s * 35.5, 1.2); if (pts[i][1] - d[1] > 0.1) b.beam('bayWhite', d, pts[i], .014,.014,{cap:false,cap0:false}); b.light(pts[i], 'white', 0.8); }
      }
      for (const x of range(0, L, 110)) b.light(f.D(x, s * 36, 3), 'white', 0.5);
    }
    return f;
  }

  // ---------- the three great bridges, closer to life (?m3d-bridge=old: as they were, the three functions above) ----------
  // What always shows (towers, roadway, piers) goes into the mesh first. What shows from afar only (a truss drawn flat, a few strong hangers) and what
  // shows close in only (the open truss, the hangers in their pairs, rails, lamps, lane marks, still cars) is kept in `late`, a stretch of a bridge at a
  // time, and comes after it in the same buffers; each stretch is then a mesh of its own over its part of them (nearParts), so nothing is sent or painted twice.
  const SFFIX = !/[?&]m3d-sffix=old(?:&|$)/.test(location.search);   // ?m3d-sffix=old: the Palace of Fine Arts on its dish of water and in the old brighter orange, the Salesforce Tower sky blue, as they were
  const BR_OLD = /[?&]m3d-bridge=old(?:&|$)/.test(location.search);   // ?m3d-bridge=old: the Golden Gate and the Bay Bridge as they were, to compare
  const BR_NEAR = 15;                                                 // the camera's distance to a stretch, in map units (about 2.1 km), inside which it is drawn close
  if (!BR_OLD) (window.M3D.extra = window.M3D.extra || []).push({ mats: {   // (their own colours: [paper, night], taken up with the landmarks', js/map3d.js adoptMats)
    brWalk: ['#c3b8ae', '#4a4c60'], brStone: ['#d8d5cd', '#58606f'], brStoneDk: ['#a3a09a', '#3a4252'], brLane: ['#f7f1de', '#8d96ab'], brLamp: ['#f3ecda', '#ffa650'],
    brSteel: ['#aebbc6', '#5f7894'], brSteelLt: ['#c6d2db', '#8fadcb'], brSteelDk: ['#7d8d98', '#35455b'], brWire: ['#c6d5de', '#7d9cbc'], brUnder: ['#4f5f6c', '#1f2c40'],
    brCarW: ['#fbfaf5', '#6d7685'], brCarS: ['#b9c1c6', '#535e6e'], brCarB: ['#3b6ea8', '#2a4568'], brCarR: ['#c8402f', '#6e2f31'], brCarK: ['#39424b', '#1d2530'], brCarY: ['#f0b73a', '#86683a']
  } });
  // The Palace of Fine Arts' exhibition hall, the long curved hall behind the colonnade: a ring of 122 degrees between 113.8 and 156.4 m about a point 56.5 m east of the rotunda, as the City's footprint has it (12,200 square metres, its
  // roof 13.8 m high), in the Palace's own colours. A part of the Palace at its true size at every distance (flat), as from afar the Palace itself is drawn larger than life and the hall so enlarged would cover the Marina (?m3d-scale=big, where it is so at every distance: no hall). lmOpen: the houses beside it stay
  const HALL_MATS = ['pfOchre', 'pfShade', 'pfSand', 'pfDome'];
  if (SFFIX && !/[?&]m3d-scale=big(?:&|$)/.test(location.search)) { window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { palacehall: true });
    (window.M3D.extra = window.M3D.extra || []).push({ id: 'palacehall', lon: -122.44836, lat: 37.80292, ex: 1, ry: 9, label: '', flat: true, core: 100, lids: [], mats: {},
      build(b) {
        const [OC, OS, SD, DM] = HALL_MATS, X = 56.5, Z = -1, R0 = 113.8, R1 = 156.4, RM = (R0 + R1) / 2, A0 = 118.8 * Math.PI / 180, A1 = 241.2 * Math.PI / 180, N = 26, V = window.M3D.hx ? window.M3D.hx() : 1.25;   // (V: heights as every building's)
        const P = (t, r, y) => [X + Math.cos(t) * r, y * V, Z + Math.sin(t) * r], run = (m, ring, a0 = A0, a1 = A1, n = N) => b.loft(m, Array.from({ length: n + 1 }, (_, i) => ring.map(([r, y]) => P(lerp(a0, a1, i / n), r, y))), { flat: true, cap0: true });
        const e = 0.6 / RM;
        run(OC, [[R0, -20], [R1, -20], [R1, 10.4], [R0, 10.4]]); run(SD, [[R0 - 0.7, 10.4], [R1 + 0.7, 10.4], [R1 + 0.7, 11.4], [R0 - 0.7, 11.4]], A0 - e, A1 + e); run(OS, [[R0 - 0.35, -20], [R1 + 0.35, -20], [R1 + 0.35, 1], [R0 - 0.35, 1]], A0 - e / 2, A1 + e / 2);
        run(SD, [[R0 + 0.5, 11.4], [R1 - 0.5, 11.4], [RM + 5.5, 13.4], [RM - 5.5, 13.4]]); run(SD, [[RM - 5, 13.2], [RM + 5, 13.2], [RM + 5, 14.4], [RM - 5, 14.4]], A0 + 0.03, A1 - 0.03); run(DM, [[RM - 5.6, 14.4], [RM + 5.6, 14.4], [RM, 15.2]], A0 + 0.026, A1 - 0.026);   // (the low roof, and the raised light along its ridge)
        // the walls: a flat pier between bays, a plain panel in each, three tall doors through to the colonnade and three to the road behind
        for (let i = 0; i <= N; i++) { const t = lerp(A0 + 0.012, A1 - 0.012, i / N), turn = 90 - t * 180 / Math.PI; b.place(X, 0, Z, turn, 1, () => { b.box(SD, 0, 0, R0 - 0.25, 1.5, 0.9, 10.4 * V); b.box(SD, 0, 0, R1 + 0.25, 1.5, 0.9, 10.4 * V); }); if (i === N) break;
          const u = lerp(A0 + 0.012, A1 - 0.012, (i + 0.5) / N), door = i === 4 || i === 13 || i === 21; b.place(X, 0, Z, 90 - u * 180 / Math.PI, 1, () => { for (const [r, s] of [[R0, -1], [R1, 1]]) { const w = r * (A1 - A0) / N; b.box(OS, 0, (door ? 1 : 3) * V, r + s * 0.1, w * (door ? 0.62 : 0.5), 0.4, (door ? 6.6 : 5.4) * V, door ? { lit: 0.25 } : {}); if (door) b.box(DM, 0, 7.6 * V, r + s * 0.3, w * 0.72, 0.9, 0.7 * V); } }); }
      } }); }
  const CAR = ['brCarW', 'brCarW', 'brCarS', 'brCarK', 'brCarK', 'brCarB', 'brCarR', 'brCarS', 'brCarW', 'brCarY'];
  // a point on the roadway as the mesh has it (straight between its stations), dm metres above the deck's line
  const onDeck = f => (x, lat, dm) => f.P(x, lat, f.top(x) + (dm - 1.35) * f.vex * K);
  // a flat strip along the deck through the stations xs, between two edges (lateral, height), looking along hint
  function deckStrip(b, f, xs, name, a, c, hint, shade = 1, P = f.D) {
    const m = b.id(name), z = [0, 0]; let p = P(xs[0], ...a), q = P(xs[0], ...c);
    for (let k = 1; k < xs.length; k++) {
      const r = P(xs[k], ...a), t = P(xs[k], ...c); let n = norm(cross(sub(q, p), sub(t, p))); const back = dot(n, hint) < 0; if (back) n = mul(n, -1);
      for (const [i, j, l] of [[p, q, t], [p, t, r]]) b.tri(m, i, back ? l : j, back ? j : l, n, n, n, z, z, z, 0, shade, shade, shade);
      p = r; q = t;
    }
  }
  // the part of the stations xs between a and c, cut there (null: none of it); and the part in the open air: what stands on the deck stops where the
  // deck runs into the ground, or its lamps and rails would come up through the hillside
  // (m: metres further in, for a deck that runs into a steep bank, which hides them itself)
  const within = (xs, a, c) => { a = Math.max(a, xs[0]); c = Math.min(c, xs[xs.length - 1]); return c - a > 1 ? [a, ...xs.filter(x => x > a && x < c), c] : null; };
  const inOpen = (f, xs, m = 0) => within(xs, f.visibleStart - m, f.visibleEnd + m), isOpen = (f, x, l = 0) => x >= f.visibleStart && x + l <= f.visibleEnd;
  // a rail or a chord: a bar along the deck at lat, from y0 to y1 above it, w wide (xs null: none)
  const deckBar = (b, f, xs, name, lat, y0, y1, w) => { const P = onDeck(f); if (xs) b.loft(name, xs.map(x => [P(x, lat - w / 2, y0), P(x, lat + w / 2, y0), P(x, lat + w / 2, y1), P(x, lat - w / 2, y1)]), { flat: true, cap: false }); };
// a thin member from p to q: three sides or four, no ends, each face flat (written straight into the mesh: there are thousands)
  function stick(b, name, p, q, r, sides = 3) {
    const m = b.id(name), z = [0, 0], [s, u] = b.frameOf(sub(q, p)), D = Array.from({ length: sides + 1 }, (_, j) => { const a = j / sides * Math.PI * 2, c = Math.cos(a) * r, d = Math.sin(a) * r; return [s[0] * c + u[0] * d, s[1] * c + u[1] * d, s[2] * c + u[2] * d]; });
    for (let j = 0; j < sides; j++) { const d = D[j], e = D[j + 1], N = norm(add(d, e)), A = add(p, d), B = add(p, e), C = add(q, e), E = add(q, d), ok = dot(cross(sub(B, A), sub(C, A)), N) > 0;
      if (ok) { b.tri(m, A, B, C, N, N, N, z, z, z, 0); b.tri(m, A, C, E, N, N, N, z, z, z, 0); } else { b.tri(m, A, C, B, N, N, N, z, z, z, 0); b.tri(m, A, E, C, N, N, N, z, z, z, 0); } }
  }
  // An upright with notched corners and a groove down the middle of each side, stepping in at its levels: [height, half along the bridge, half across, notch,
  // groove's half width], in metres (across: as the frame widens them). The bright ribs and the shaded recesses are told in the vertices' shade
  function fluted(b, f, x, lat, levels, rib, recess, ao = [.84, 1.08]) {
    const W = f.wex, A = b.id(rib), B = b.id(recess), H1 = levels[levels.length - 1][0], H0 = levels[0][0], z = [0, 0];
    const ring = ([h, w, t, c, g]) => { const T = t * W, d = c * .62, out = [], side = (a, e, tr) => { for (const [u, v] of [[-a + c, e], [-g, e], [-g, e - d], [g, e - d], [g, e], [a - c, e], [a - c, e - c]]) out.push(tr(u, v)); };
      side(w, T, (u, v) => [-u, v]); side(T, w, (u, v) => [-v, -u]); side(w, T, (u, v) => [u, -v]); side(T, w, (u, v) => [v, u]); return out.map(([u, v]) => [f.H(x + u, lat + v / W, h), u, v]); };
    const R = levels.map(ring), n = R[0].length, S = levels.map(l => lerp(ao[0], ao[1], (l[0] - H0) / (H1 - H0)));
    for (let i = 1; i < R.length; i++) for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, P = R[i - 1][j], Q = R[i - 1][k], U = R[i][k], V = R[i][j], du = Q[1] - P[1], dv = Q[2] - P[2], kind = j % 7, sh = kind === 0 || kind === 4 ? 1.1 : kind === 2 ? .6 : kind === 1 || kind === 3 ? .74 : .86;
      const out = [f.u[0] * dv - f.n[0] * du, .0001, f.u[1] * dv - f.n[1] * du]; let N = norm(cross(sub(Q[0], P[0]), sub(U[0], P[0]))); const back = dot(N, out) < 0; if (back) N = mul(N, -1);
      const m = kind === 0 || kind === 4 ? A : B, s0 = sh * S[i - 1], s1 = sh * S[i];
      if (back) { b.tri(m, P[0], U[0], Q[0], N, N, N, z, z, z, 0, s0, s1, s0); b.tri(m, P[0], V[0], U[0], N, N, N, z, z, z, 0, s0, s1, s1); } else { b.tri(m, P[0], Q[0], U[0], N, N, N, z, z, z, 0, s0, s0, s1); b.tri(m, P[0], U[0], V[0], N, N, N, z, z, z, 0, s0, s1, s1); }
    }
    const last = R[R.length - 1], c = f.H(x, lat, H1), up = [0, 1, 0]; for (let j = 0; j < n; j++) { const p = last[j][0], q = last[(j + 1) % n][0], back = cross(sub(p, c), sub(q, c))[1] < 0; b.tri(A, c, back ? q : p, back ? p : q, up, up, up, z, z, z, 0); }
  }
  const hBox = (b, f, mat, x0, x1, l0, l1, h0, h1, o) => bbox(b, f, mat, x0, x1, l0, l1, (x, l) => f.H(x, l, h0), (x, l) => f.H(x, l, h1), o);
  // the lane marks: dashes at the lanes' edges, a line along each side
  function laneMarks(b, f, xs, dashes, edges, dm, w, period) {
    if (!xs) return; const P = onDeck(f), m = b.id('brLane'), up = [0, 1, 0], z = [0, 0], h = dm + .13;
    const quad = (x0, x1, l) => { const p = P(x0, l - w, h), q = P(x0, l + w, h), r = P(x1, l + w, h), s = P(x1, l - w, h), back = cross(sub(q, p), sub(r, p))[1] < 0; for (const [i, j, k] of [[p, q, r], [p, r, s]]) b.tri(m, i, back ? k : j, back ? j : k, up, up, up, z, z, z, 0); };
    for (let i = Math.ceil(xs[0] / period); (i + .42) * period < xs[xs.length - 1]; i++) for (const l of dashes) quad(i * period, (i + .42) * period, l);
    for (const l of edges) deckStrip(b, f, xs, 'brLane', [l - w * .8, h], [l + w * .8, h], up, .92, P);
  }
  // a few still cars, each in its lane; dm: how high the roadway is on the deck's line; wide: a car's width across, in the frame's metres
  function stillCars(b, f, x0, x1, lanes, gap, dm, wide, seed) {
    const P = onDeck(f), R = rng(seed), box = (mat, xa, xb, xc, xd, l, h, y0, y1, k) => b.loft(mat, [[P(xa, l - h, y0), P(xb, l - h, y0), P(xb, l + h, y0), P(xa, l + h, y0)], [P(xc, l - h * k, y1), P(xd, l - h * k, y1), P(xd, l + h * k, y1), P(xc, l + h * k, y1)]], { flat: true });
    for (const l of lanes) for (let x = x0 + R() * gap; x < x1 - 14; x += gap * (.55 + R() * .9)) {
      const c = CAR[Math.floor(R() * CAR.length)], h = wide / 2, big = R() < .07; if (!isOpen(f, x, big ? 19 : 9)) continue;
      if (big) { box('brCarW', x, x + 15, x, x + 15, l, h * 1.1, dm + .5, dm + 3.6, 1); box(c, x + 15.4, x + 19, x + 15.6, x + 18.4, l, h, dm + .3, dm + 2.7, .9); }
      else { box(c, x, x + 8.6, x + .2, x + 8.3, l, h, dm + .22, dm + 1.05, .95); box('brCarK', x + 1.6, x + 6.6, x + 2.5, x + 5.6, l, h * .9, dm + 1.05, dm + 1.75, .82); }
    }
  }
  // a street lamp of the deck: a post at lat, its arm reaching in over the road, the lamp under it (lit by night, as every solid light)
  function deckLamp(b, f, x, lat, base, h, arm, mat) {
    if (!isOpen(f, x)) return; const P = onDeck(f), s = Math.sign(lat), e = lat - s * arm; stick(b, mat, P(x, lat, base), P(x, lat, base + h), .004, 4); stick(b, mat, P(x, lat, base + h), P(x, e, base + h + .7), .0032);
    const y = base + h; b.loft('brLamp', [[P(x - 1.3, e - .55, y), P(x + 1.3, e - .55, y), P(x + 1.3, e + .55, y), P(x - 1.3, e + .55, y)], [P(x - .9, e - .4, y + .8), P(x + .9, e - .4, y + .8), P(x + .9, e + .4, y + .8), P(x - .9, e + .4, y + .8)]], { flat: true, cap0: true, lit: .75 });
  }
  // the open side of a truss: uprights and leaning members between its two chords, seen through
  function openTruss(b, f, x0, x1, lat, y0, y1, bay, post, web, r0, r1) {
    const P = onDeck(f), n = Math.max(2, Math.round((x1 - x0) / bay)), at = i => x0 + (x1 - x0) * i / n;
    for (let i = 0; i <= n; i++) { stick(b, post, P(at(i), lat, y0), P(at(i), lat, y1), r0, 4); if (i < n) stick(b, web, P(at(i), lat, i % 2 ? y1 : y0), P(at(i + 1), lat, i % 2 ? y0 : y1), r1, 4); }
  }
  // the same side from afar: the members as flat bands, laid on what stands behind them
  function flatTruss(b, f, x0, x1, lat, y0, y1, bay, mat, w) {
    const P = onDeck(f), s = Math.sign(lat), n = Math.max(2, Math.round((x1 - x0) / bay)), m = b.id(mat), N = [s * f.n[0], 0, s * f.n[1]], z = [0, 0], c = x => clamp(x, x0, x1);
    for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, e = x0 + (x1 - x0) * (i + 1) / n, ya = i % 2 ? y1 : y0, ye = i % 2 ? y0 : y1, p = P(c(a - w), lat, ya), q = P(c(a + w), lat, ya), r = P(c(e + w), lat, ye), t = P(c(e - w), lat, ye);
      for (const [A, B, C] of [[p, q, r], [p, r, t]]) { const back = dot(cross(sub(B, A), sub(C, A)), N) < 0; b.tri(m, A, back ? C : B, back ? B : C, N, N, N, z, z, z, 0); } }
  }
  // the hangers of one run of cable within [a, c]; pair: how far apart the two ropes of a pair stand (0: one)
  function hangers(b, f, run, a, c, lat, step, r, pair, mat, least) {
    const [p, q, sag, , x0, x1] = run, P = onDeck(f), n = Math.max(1, Math.round((x1 - x0) / step));
    for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n; if (x < a || x >= c) continue;
      for (const d of pair ? [-pair, pair] : [0]) { const t = (x + d - x0) / (x1 - x0), y = cableY(p, q, sag, t), e = P(x + d, lat, 1); if (y - e[1] > least) stick(b, mat, e, [e[0], y, e[2]], r); } }
  }
  // the piece of a cable between two places along the bridge
  const cableRun = (run, a, c, n) => { const [p, q, sag, , x0, x1] = run, t0 = clamp((a - x0) / (x1 - x0), 0, 1), t1 = clamp((c - x0) / (x1 - x0), 0, 1); if (t1 - t0 < 1e-6) return null; const m = Math.max(2, Math.ceil(n * (t1 - t0))); return Array.from({ length: m + 1 }, (_, i) => { const t = lerp(t0, t1, i / m); return [lerp(p[0], q[0], t), cableY(p, q, sag, t), lerp(p[2], q[2], t)]; }); };
  // a bridge cut into n stretches at its stations: what each shows from afar and close in, made later (nearParts); both: what it shows either way
  function stretches(late, f, xs, n, far, near, both) {
    for (let i = 0; i < n; i++) { const a = Math.round(i * (xs.length - 1) / n), c = Math.round((i + 1) * (xs.length - 1) / n), s = xs.slice(a, c + 1), y = .6; late.push({ p: f.P(s[0], 0, y), q: f.P(s[s.length - 1], 0, y), far: far && (b => far(b, s, i)), near: b => near(b, s, i), both: both && (b => both(b, s, i)) }); }
  }

  function goldenGateNew(b, ground, late) {
    const f = bridgeFrame([-122.4773, 37.8095], [-122.4790, 37.8335], 2.03, spanScale, ground), L = f.L, xS = .19 * L, xN = xS + 1280, mid = (xS + xN) / 2, xa0 = xS - 343, xa1 = xN + 343;
    f.setDeck(x => Math.max(62, 75 - 5 * Math.pow((x - mid) / 640, 2)), xS - 120, L - xN - 120); gateBanks(b, f, ground);
    const hw = 13.7, curb = 9.9, walk = 12.4, dp = 8.2, xs = range(0, f.visibleEnd, 70), up = [0, 1, 0], down = [0, -1, 0], U = f.vex * K, hOf = x => f.top(x) / U - 1.35;   // (hOf: the deck's height in the frame's metres)
    f.hw = hw; roadTop(f, xs, 1.35);
    // the roadway, its footways a step up, the bright red edge, the dark floor beams underneath
    const S = (name, a, c, hint, sh) => deckStrip(b, f, xs, name, a, c, hint, sh); S('spanStripe', [-.3, 1.35], [.3, 1.35], up); S('gateShade', [-hw, -1.5], [hw, -1.5], down);
    for (const s of [-1, 1]) { const out = [s * f.n[0], 0, s * f.n[1]], inn = mul(out, -1); S('spanRoad', [s * .3, 1.35], [s * curb, 1.35], up); S('brWalk', [s * curb, 1.35], [s * curb, 1.8], inn, .8); S('brWalk', [s * curb, 1.8], [s * walk, 1.8], up); S('gateSun', [s * walk, 1.8], [s * hw, 2.1], up); S('gateFrame', [s * hw, 2.1], [s * hw, -1.5], out, .96); }
    for (const x of [xS, xN]) {
      // the legs: ribbed uprights that step in above each portal; a platform round each at the deck; the saddle on top
      const dk = hOf(x), lv = [[12, 10.6, 4.7, 2.5, 1.7], [119, 10.2, 4.55, 2.4, 1.6], [122, 9, 4.05, 2.1, 1.5], [157, 8.8, 3.95, 2.1, 1.45], [160, 7.7, 3.5, 1.8, 1.3], [192, 7.5, 3.4, 1.8, 1.25], [195, 6.4, 2.95, 1.5, 1.1], [223, 6.2, 2.85, 1.5, 1.05], [225, 4.9, 2.3, 1.1, .8], [230, 4.7, 2.2, 1.1, .8]];
      for (const s of [-1, 1]) { const lat = s * hw; fluted(b, f, x, lat, lv, 'gateFrame', 'gateFrame'); hBox(b, f, 'gateFrame', x - 3.4, x + 3.4, lat - 1.5, lat + 1.5, 230, 233);
        const e = s * hw, pl = (k, h) => [[-17 * k, 0], [17 * k, 0], [11.5 * k, 6.6 * k], [-11.5 * k, 6.6 * k]].map(([u, v]) => f.H(x + u, e + s * v, h)); b.loft('gateFrame', [pl(.74, dk - 5), pl(1, dk - 1.2), pl(1, dk + 2)], { flat: true, ao: [.6, 1] }); }
      // the portals over the road: a deep strut with upright ribs on both faces, stepped brackets in the corners of the opening under it
      for (const [h, d, t] of [[116, 6.4, 4.05], [154, 5.8, 3.55], [189, 5.4, 3.0], [221, 5.8, 2.5]]) {
        const w = hw - t * .5, op = hw - t; hBox(b, f, 'gateFrame', x - 4.6, x + 4.6, -w, w, h - d, h + d * .72, { ao: [.86, 1.02] }); hBox(b, f, 'gateSun', x - 5.4, x + 5.4, -w, w, h + d * .72, h + d * .72 + 1.5);
        for (const s of [-1, 1]) { hBox(b, f, 'gateFrame', x - 4.2, x + 4.2, s * op - 2.9, s * op + 2.9, h - d - 4.2, h - d, { ao: [.88, .94] }); hBox(b, f, 'gateFrame', x - 4, x + 4, s * op - 1.5, s * op + 1.5, h - d - 8.6, h - d - 4.2, { ao: [.86, .9] });
          for (const u of [-6.4, -3.2, 0, 3.2, 6.4]) hBox(b, f, 'gateSun', x + s * 4.6 - .55, x + s * 4.6 + .55, u - .42, u + .42, h - d + .6, h + d * .72, { cap: false, cap0: false }); }
      }
      // under the deck: two great crosses between the legs, a strut between them
      const y0 = 15, y1 = dk - 9.4, ym = (y0 + y1) / 2; for (const [a, c] of [[y0, ym - 1.6], [ym + 1.6, y1]]) for (const s of [-1, 1]) b.beam('gateFrame', f.H(x, s * 9.6, a), f.H(x, -s * 9.6, c), .034, .044, { cap: false, cap0: false });
      hBox(b, f, 'gateFrame', x - 4.4, x + 4.4, -10, 10, ym - 1.9, ym + 1.9); hBox(b, f, 'gateShade', x - 4.4, x + 4.4, -10, 10, y1, y1 + 3);
      towerLeg(b, f, x, 0, [[-4, 24, 24], [7, 24, 24], [10, 19, 21], [14, 19, 21]], 'spanFoot');
      b.light(f.H(x, -hw, 234), 'red', 1.5); b.light(f.H(x, hw, 234), 'red', 1.5); for (const hh of [47, 116, 154, 189, 222]) b.light(f.H(x, 0, hh), 'warm', 1.6);
    }
    // the concrete pylons, pale and stepped, either side of the deck: at the ends of the side spans and at the land end of the arch
    const xp = xa0 - 104, low = x => Math.min(...[-1, 0, 1].map(s => { const p = f.P(x, s * 17, 0); return ground(p[0], p[2]); })) / U;
    for (const x of [xp, xa0, xa1]) {
      const dk = hOf(x), g = Math.min(low(x) - 6, dk - 14), big = x !== xp;
      for (const s of [-1, 1]) fluted(b, f, x, s * 16.4, [[g, 9, 3.6, 1.8, 1.7], [dk - 11, 8, 3.3, 1.6, 1.5], [dk + 8, 7.6, 3.2, 1.6, 1.5], [dk + 8.6, 6.2, 2.7, 1.3, 1.2], [dk + (big ? 13 : 11), 6, 2.6, 1.3, 1.2], [dk + (big ? 13.6 : 11.6), 4.4, 1.9, 1, .9], [dk + (big ? 17 : 14), 4.2, 1.8, 1, .9]], 'brStone', 'brStone', [.7, 1.04]);
      hBox(b, f, 'brStoneDk', x - 5.5, x + 5.5, -14, 14, dk - 15, dk - 8.6);
    }
    // the steel arch over Fort Point, from pylon to pylon: a rib along each edge of the deck, braced up to it, in the place of the truss (sides: the deck's
    // stretches that have one). The fort's roof all but touches the roadway's floor here, so the arch is flat over the fort and comes down steeply past its
    // walls. Its feet are at a set depth under the deck, not at the ground's height: the bluff stands over the landward one
    const sides = s => [within(s, 0, xp), within(s, xa0, L)].filter(Boolean), P = onDeck(f);
    { const a0 = xp + 2, a1 = xa0 - 2, n = 15, at = i => lerp(a0, a1, i / n), under = x => { const t = (x - a0) / (a1 - a0) * 2 - 1; return -1.1 - (t < 0 ? 11 : 23) * t * t * t * t; };
      for (const s of [-1, 1]) { const l = s * (hw + .5); b.tube('gateSun', range(a0, a1, 3.4).map(x => P(x, l, under(x))), .0125, 4);
        for (let i = 1; i < n; i++) { const x = at(i), y = at(i + 1); if (under(x) < -3) stick(b, 'gateFrame', P(x, l, under(x)), P(x, l, -1.2), .0065, 4); if (i < n - 1 && Math.min(under(x), under(y)) < -4) stick(b, 'gateFrame', P(x, l, i * 2 < n ? under(x) : -1.2), P(y, l, i * 2 < n ? -1.2 : under(y)), .0055, 4); } } }
    for (const s of [-1, 1]) for (const x of range(xa1 + 78, f.visibleEnd - 37, 92)) bbox(b, f, 'gateFrame', x - 4, x + 4, s * 9 - 1.9, s * 9 + 1.9, (u, l) => f.H(u, l, -2), (u, l) => f.D(u, l, -7), { cap: false, cap0: false });
    const top = 226 * U, runs = [];
    for (const s of [-1, 1]) {
      const lat = s * hw, a0 = f.D(xa0, lat, 3), a1 = f.D(xa1, lat, 3), tS = f.P(xS, lat, top), tN = f.P(xN, lat, top), lo = f.deck(mid) + 9 * U;
      for (const r of [[a0, tS, .12, 8, xa0, xS], [tS, tN, top - lo, 26, xS, xN], [tN, a1, .12, 8, xN, xa1]]) { runs.push([lat, r]); const [p, q, sag, , x0, x1] = r; for (const x of range(x0, x1, 64)) { const d = f.D(x, lat, 0); b.light([d[0], cableY(p, q, sag, (x - x0) / (x1 - x0)) + .03, d[2]], 'warm', .8); } }
      for (const x of range(0, f.visibleEnd, 90)) b.light(f.D(x, lat, 3), 'warm', .55);
    }
    const lines = (b, s, r, n, step, w, pair) => { for (const [lat, run] of runs) { const c = cableRun(run, s[0], s[s.length - 1], n); if (c) b.tube('gateWire', c, r, 5); hangers(b, f, run, s[0], s[s.length - 1], lat, step, w, pair, 'gateWire', .05); } };
    stretches(late, f, xs, 5, (b, s) => {
      lines(b, s, .024, 34, 32, .0055, 0);
      for (const t of sides(s)) { deckStrip(b, f, t, 'gateShade', [-hw, -dp], [hw, -dp], down, 1, P);
        for (const e of [-1, 1]) { const N = [e * f.n[0], 0, e * f.n[1]]; deckStrip(b, f, t, 'gateFrame', [e * hw, -1.5], [e * hw, -dp * .8], N, .64, P); deckStrip(b, f, t, 'gateFrame', [e * hw, -dp * .8], [e * hw, -dp], N, .95, P); flatTruss(b, f, t[0], t[t.length - 1], e * (hw + .1), -1.5, -dp * .82, 26, 'gateWeb', 2.4); } }
    }, (b, s, i) => {
      const x0 = s[0], x1 = s[s.length - 1], P = onDeck(f), o = inOpen(f, s); lines(b, s, .0135, 60, 16, .0024, 1.15);
      for (const e of [-1, 1]) { for (const t of sides(s)) { openTruss(b, f, t[0], t[t.length - 1], e * (hw - .5), -1.6, -dp + .5, 11, 'gateFrame', 'gateFrame', .0036, .005); deckBar(b, f, t, 'gateFrame', e * (hw - .5), -dp - .3, -dp + 1, 1.1); }
        deckBar(b, f, o, 'gateSun', e * (hw - .55), 3.25, 3.6, .4); deckBar(b, f, o, 'gateFrame', e * (hw - .55), 2.55, 2.72, .2); deckBar(b, f, o, 'gateFrame', e * (curb + .25), 2.25, 2.75, .4);
        for (let k = Math.ceil(x0 / 8); k * 8 < x1; k++) if (isOpen(f, k * 8)) { stick(b, 'gateFrame', P(k * 8, e * (hw - .55), 2), P(k * 8, e * (hw - .55), 3.3), .0016); if (k % 2) stick(b, 'gateFrame', P(k * 8, e * (curb + .25), 1.8), P(k * 8, e * (curb + .25), 2.4), .0016); }
        for (let k = Math.ceil(x0 / 45); k * 45 < x1; k++) if (Math.min(Math.abs(k * 45 - xS), Math.abs(k * 45 - xN), Math.abs(k * 45 - xa0), Math.abs(k * 45 - xa1)) > 13) deckLamp(b, f, k * 45, e * 12.1, 1.8, 8.6, 2.6, 'gateFrame'); }
      for (let k = Math.ceil(x0 / 22); k * 22 < x1; k++) { const y = k * 22 > xp && k * 22 < xa0 ? -1.9 : -dp + .3; stick(b, 'gateShade', P(k * 22, -hw + .5, y), P(k * 22, hw - .5, y), .005, 4); }
      laneMarks(b, f, o, [-6.5, -3.3, 3.3, 6.5], [-9.5, 9.5], 1.35, .17, 17); stillCars(b, f, Math.max(x0, 40), x1, [-8, -4.9, -1.8, 1.8, 4.9, 8], 150, 1.35, 1.95, 41 + i);
    });
    return f;
  }

  function bayWestNew(b, ground, off, late) {
    const f = bridgeFrame(off ? [-122.3886, 37.7870] : [-122.38932, 37.78746], [-122.3668, 37.8085], 2.03, spanScale, ground), L = f.L, a0 = Math.max(60, (L - 2824) * .55), W2 = a0 + 354, W3 = W2 + 704, W4 = W3 + 354, W5 = W4 + 354, W6 = W5 + 704, a1 = W6 + 354;
    const zr = x => x <= W2 ? lerp(T.WATER ? 30 : 50, 70, sstep(x / W2)) : 70, U = f.vex * K; f.setDeck(zr, T.WATER ? 0 : a0 + 120, 0);
    const hw = 10.2, xs = range(0, L, 80), up = [0, 1, 0], down = [0, -1, 0], lowY = -8.1; f.hw = hw; f.lowY = lowY; roadTop(f, xs, 1.35);
    // two roadways, one over the other, between pale steel chords
    const S = (name, a, c, hint, sh) => deckStrip(b, f, xs, name, a, c, hint, sh); S('spanRoad', [-8.6, 1.35], [8.6, 1.35], up); S('brUnder', [-hw, -1.3], [hw, -1.3], down); S('spanRoad', [-hw, lowY], [hw, lowY], up, .86); S('brUnder', [-hw, -10], [hw, -10], down);
    for (const s of [-1, 1]) { const out = [s * f.n[0], 0, s * f.n[1]], inn = mul(out, -1); S('brSteelLt', [s * 8.6, 1.35], [s * 8.6, 2.1], inn, .85); S('brSteelLt', [s * 8.6, 2.1], [s * hw, 2.1], up); S('brSteelLt', [s * hw, 2.1], [s * hw, -1.3], out); S('brSteel', [s * hw, lowY + .5], [s * hw, -10], out); }
    for (const [x, H] of [[W2, 144], [W3, 158], [W5, 158], [W6, 144]]) {
      const zd = zr(x), y0 = zd + 5, y1 = H - 5, X = (a, c) => { for (const s of [-1, 1]) b.beam('brSteel', f.H(x, s * 9.8, a), f.H(x, -s * 9.8, c), .03, .036, { cap: false, cap0: false }); };
      for (const s of [-1, 1]) { fluted(b, f, x, s * 11.6, [[8, 8.2, 3.1, 1.9, 2.1], [zd, 7.1, 2.7, 1.7, 1.8], [H, 5.8, 2.2, 1.4, 1.5], [H + 1, 4.4, 1.7, 1, 1.1], [H + 4, 4.2, 1.6, 1, 1.1]], 'brSteel', 'brSteel', [.84, 1.05]); hBox(b, f, 'brSteelDk', x - 2.2, x + 2.2, s * 11.6 - .9, s * 11.6 + .9, H + 4, H + 7); }
      towerLeg(b, f, x, 0, [[-4, 16, 19], [5, 16, 19], [8, 13, 17], [10, 13, 17]], 'spanFoot');
      // four crosses, one over the other, from the roadway to the top; two below it; a strut at the top, at the deck and at the foot
      for (let i = 0; i < 4; i++) X(lerp(y0, y1, i / 4), lerp(y0, y1, (i + 1) / 4)); const u0 = 13, u1 = zd - 13; for (let i = 0; i < 2; i++) X(lerp(u0, u1, i / 2), lerp(u0, u1, (i + 1) / 2));
      hBox(b, f, 'brSteel', x - 3.4, x + 3.4, -10, 10, H - 5.5, H - .5); hBox(b, f, 'brSteel', x - 3.4, x + 3.4, -10, 10, zd - 14, zd - 10.2); hBox(b, f, 'brSteel', x - 3.4, x + 3.4, -10, 10, 10, 13.5);
      b.light(f.H(x, 0, H + 6), 'red', 1.3);
    }
    // the centre anchorage: one great block of pale concrete, ribbed, wider at its foot, the deck let into its head between two housings; and the San Francisco one
    const za = zr(W4); towerLeg(b, f, W4, 0, [[-4, 41, 22], [4.5, 41, 22], [6, 36, 19]], 'spanFoot'); fluted(b, f, W4, 0, [[5, 34, 17.4, 6, 7], [za - 12, 29, 15.4, 5.4, 6], [za - 10.4, 31, 16.2, 5.4, 6], [za - 9.4, 31, 16.2, 5.4, 6]], 'brStone', 'brStone', [.84, 1.05]);
    for (const s of [-1, 1]) b.loft('brSteel', [[-27, za - 9.6], [-24, za + 7], [-10, za + 17]].map(([w, h]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => f.H(W4 + i * w, s * 12.6 + j * 2.3, h))), { flat: true, ao: [.92, 1.04] });
    // (at the waterfront's real height the San Francisco one stands clear of the shore, its foot no longer in the ground: made as the centre one is, ribbed on a stepped foot, up to the deck)
    if (T.WATER) { const x = a0 - 8.5, h = f.deck(x) / U - 10.2; towerLeg(b, f, x, 0, [[-4, 29, 20], [5, 29, 20], [7, 25, 18]], 'spanFoot'); fluted(b, f, x, 0, [[6, 23.5, 16.6, 5, 5.6], [h - 4, 20.5, 15, 4.6, 5.2], [h - 2.6, 23, 16.2, 4.6, 5.2], [h, 23, 16.2, 4.6, 5.2]], 'brStone', 'brStone', [.84, 1.05]); }
    else bbox(b, f, 'brStone', a0 - 32, a0 + 15, -16, 16, (x, l) => f.H(x, l, -4), (x, l) => f.D(x, l, -10.2), { ao: [.8, 1] });
    for (const s of [-1, 1]) bbox(b, f, 'brStone', a0 - 26, a0 + 10, s * 12.4 - 2.1, s * 12.4 + 2.1, (x, l) => f.D(x, l, -10.4), (x, l) => f.D(x, l, 4.6));
    const runs = [], tp = (x, lat, h) => f.H(x, lat, h);
    for (const s of [-1, 1]) {
      const lat = s * 11.5;
      for (const [p, q, sg, x0, x1, n] of [[f.D(a0, lat, 3), tp(W2, lat, 143), .05, a0, W2, 8], [tp(W2, lat, 143), tp(W3, lat, 157), 0, W2, W3, 20], [tp(W3, lat, 157), tp(W4, lat, za + 16), .05, W3, W4, 8], [tp(W4, lat, za + 16), tp(W5, lat, 157), .05, W4, W5, 8], [tp(W5, lat, 157), tp(W6, lat, 143), 0, W5, W6, 20], [tp(W6, lat, 143), f.D(a1, lat, 3), .05, W6, a1, 8]]) {
        const sag = sg || (p[1] + q[1]) / 2 - (f.deck((x0 + x1) / 2) + 3.5 * U); runs.push([lat, [p, q, sag, n, x0, x1]]);
        // the Bay Lights: white lights up the hangers of the north cable; and along both cables
        if (s > 0) for (const x of range(x0, x1, 50).slice(1, -1)) { const y = cableY(p, q, sag, (x - x0) / (x1 - x0)), d = f.D(x, lat, 0); if (y - d[1] > .1) for (let k = 1; k <= 3; k++) { const yy = lerp(d[1], y, k / 3.4); if (yy - d[1] > .08) b.light([d[0], yy, d[2]], 'white', .75); } }
        for (const x of range(x0, x1, 60)) { const d = f.D(x, lat, 0); b.light([d[0], cableY(p, q, sag, (x - x0) / (x1 - x0)) + .03, d[2]], 'white', .8); }
      }
      for (const x of range(0, L, 100)) b.light(f.D(x, lat, 3), 'warm', .5);
    }
    const lines = (b, s, r, n, div, w, pair) => { for (const [lat, run] of runs) { const c = cableRun(run, s[0], s[s.length - 1], n); if (c) b.tube('brWire', c, r, 5); hangers(b, f, run, s[0], s[s.length - 1], lat, (run[5] - run[4]) / (Math.max(1, Math.round((run[5] - run[4]) / 50)) * div), w, pair, 'brWire', .06); } };   // (div: hangers to each one that carries the Bay Lights)
    stretches(late, f, xs, 5, (b, s) => {
      lines(b, s, .0185, 24, 2, .0045, 0); for (const e of [-1, 1]) { deckStrip(b, f, s, 'brSteelDk', [e * (hw - 1.6), -1.3], [e * (hw - 1.6), lowY + .5], [e * f.n[0], 0, e * f.n[1]], .85); flatTruss(b, f, s[0], s[s.length - 1], e * hw, -1.3, lowY + .5, 24, 'brSteel', 1.9); }
      laneMarks(b, f, s, [-3.4, 3.4], [], 1.35, .2, 44);
    }, (b, s, i) => {
      const x0 = s[0], x1 = s[s.length - 1], o = inOpen(f, s); lines(b, s, .0125, 48, 4, .0021, 1);
      for (const e of [-1, 1]) { openTruss(b, f, x0, x1, e * (hw - .4), -1.3, lowY + .3, 13, 'brSteel', 'brSteelLt', .0042, .0055); deckBar(b, f, o, 'brSteelLt', e * (hw - .5), 2.9, 3.2, .35);
        for (let k = Math.ceil(x0 / 56); k * 56 < x1; k++) if (Math.min(...[W2, W3, W5, W6].map(w => Math.abs(k * 56 - w))) > 12 && Math.abs(k * 56 - W4) > 30) deckLamp(b, f, k * 56, e * 9.5, 2.1, 8, 2.4, 'brSteel'); }
      laneMarks(b, f, o, [-5, -1.7, 1.7, 5], [-8.2, 8.2], 1.35, .16, 17); laneMarks(b, f, o, [-5, -1.7, 1.7, 5], [-8.2, 8.2], lowY, .16, 34);
      stillCars(b, f, Math.max(x0, 40), x1, [-6.7, -3.4, 0, 3.4, 6.7], 165, 1.35, 1.9, 61 + i); stillCars(b, f, Math.max(x0, 40), x1, [-6.7, 6.7], 120, lowY, 1.9, 81 + i);
    });
    return f;
  }

  function bayEastNew(b, ground, off, late) {
    const f = off ? bridgeFrame([-122.3590, 37.8135], [-122.3200, 37.8230], 1.36, spanScale, ground) : bridgeFrame([-122.3641, 37.8110], [-122.3277, 37.8220], 1.36, spanScale, ground), L = f.L, W2 = 300, Tx = 480, E2 = 865, sk1 = Math.min(L - 300, E2 + 160 * 13), H = 160;
    const zr = x => x <= E2 ? 52 : x <= sk1 ? lerp(52, 12, sstep((x - E2) / (sk1 - E2))) : lerp(12, 6, (x - sk1) / (L - sk1)); f.setDeck(zr, 0, 420);
    // two white decks side by side with the water between them, joined into one where the road comes ashore
    const hw = 36, gap = 6.6, xs = range(0, E2, 80).concat(range(E2, L, 110).slice(1)), up = [0, 1, 0], down = [0, -1, 0], g0 = 1, g1 = xs.findIndex(x => x > L - 520); f.hw = hw; roadTop(f, xs, 1.35);
    const S = (st, name, a, c, hint, sh) => deckStrip(b, f, st, name, a, c, hint, sh), ends = [xs.slice(0, g0 + 1), xs.slice(g1)], open = xs.slice(g0, g1 + 1);
    for (const e of ends) { S(e, 'brSteelLt', [-gap, 1.35], [gap, 1.35], up); S(e, 'brSteelDk', [-gap, -1.4], [gap, -1.4], down); }
    for (const x of [open[0], open[open.length - 1]]) bbox(b, f, 'bayWhite', x - 1.5, x + 1.5, -gap, gap, (u, l) => f.D(u, l, -5), (u, l) => f.D(u, l, 1.3));
    for (const s of [-1, 1]) { const out = [s * f.n[0], 0, s * f.n[1]], inn = mul(out, -1), P = (l, y) => [s * l, y];
      S(xs, 'spanRoad', P(gap + 1, 1.35), P(hw - 1.4, 1.35), up); S(xs, 'bayWhite', P(gap, 1.9), P(gap + 1, 1.35), up); S(xs, 'bayWhite', P(hw - 1.4, 1.35), P(hw, 1.9), up);
      S(xs, 'bayWhite', P(hw, 1.9), P(hw, -1.5), out); S(xs, 'bayTrim', P(hw, -1.5), P(28, -5.6), [out[0], -.4, out[2]], .8); S(xs, 'brSteelDk', P(28, -5.6), P(14, -5.6), down); S(xs, 'bayTrim', P(14, -5.6), P(gap, -1.5), [inn[0], -.4, inn[2]], .72); S(open, 'bayWhite', P(gap, -1.5), P(gap, 1.9), inn, .92); }
    for (const x of range(open[0] + 40, E2 + 40, 46)) if (Math.abs(x - Tx) > 14) bbox(b, f, 'bayTrim', x - 3, x + 3, -gap, gap, (u, l) => f.D(u, l, -4.6), (u, l) => f.D(u, l, -.8));
    // the piers: a pair of columns under each stretch, one to a deck, opening out to a head that carries it
    for (const x of [W2].concat(range(E2, sk1, 160))) if (zr(x) > 14) for (const s of [-1, 1]) { const c = s * 21, y = (u, l) => f.D(u, l, -5.4);
      const ring = (w, t, fn) => [[-w, -t], [w, -t], [w, t], [-w, t]].map(([i, j]) => fn(x + i, c + j)); b.loft('spanFoot', [ring(5.2, 6.4, (u, l) => f.H(u, l, -4)), ring(4.6, 5.6, (u, l) => { const p = y(u, l); p[1] = Math.max(p[1] - 9 * f.vex * K, .01); return p; }), ring(6, 10.5, y)], { flat: true, ao: [.8, 1] }); hBox(b, f, 'spanFoot', x - 9, x + 9, c - 9, c + 9, -4, 2.2); }
    // the single white tower and its cable, looped down to both edges of the deck
    // (M3D.ebTower, js/map3d/icons-eb2.js: the newer one, four close shafts; without that file, with ?m3d-eblm=old, or where it fails, which leaves nothing of it behind, the one below)
    let made = false; if (window.M3D.ebTower) { const L = ['pos', 'nor', 'uv', 'glow', 'mat', 'sh', 'names', 'lights'].map(k => [b[k], b[k].length]); try { window.M3D.ebTower(b, f, Tx, H); made = true; } catch (e) { for (const [l, n] of L) l.length = n; console.warn("3D map, the newer tower of the Bay Bridge's east span left out for the one before: " + (e && e.message || e)); } }
    if (!made) {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) { const leg = (h, a, r, t) => [[-r, -t], [r, -t], [r, t], [-r, t]].map(([i, j]) => f.H(Tx + dx * a + i, dz * a * .63 + j, h)); b.loft('bayWhite', [leg(4, 6.1, 2.9, 1.86), leg(53, 5.3, 2.65, 1.67), leg(156, 2.4, 2.25, 1.42)], { flat: true, ao: [.8, 1.03] }); }
      for (const y of [29, 66, 80, 94, 108, 122, 136, 148]) { const half = 6.8 - .027 * y; hBox(b, f, 'bayWhite', Tx - half, Tx + half, -half * .65, half * .65, y - 1.1, y + 1.1); }
      towerLeg(b, f, Tx, 0, [[155, 5, 3.5], [160, 4.6, 3.2]], 'bayWhite'); hBox(b, f, 'spanFoot', Tx - 16, Tx + 16, -12, 12, -4, 6); }
    b.light(f.H(Tx, 0, H + 5), 'red', 1.3);
    const loops = []; for (const s of [-1, 1]) { const t = f.H(Tx, s * 1.5, H - 3); for (const [xe, sag] of [[E2 - 12, .3], [W2 + 8, .08]]) { const e = f.D(xe, s * 35.5, 1.7); loops.push([s, t, e, sag, xe]); const p = cablePts(t, e, sag, 14); for (let i = 2; i < p.length - 1; i++) b.light(p[i], 'white', .8); } for (const x of range(0, L, 110)) b.light(f.D(x, s * 36, 3), 'white', .5); }
    const fan = (b, r, n, k, w) => { for (const [s, t, e, sag, xe] of loops) { const p = cablePts(t, e, sag, n); b.tube('bayWhite', p, r, 5); for (let i = Math.ceil(n * .12); i < n; i += k) { const x = lerp(Tx, xe, i / n), d = f.D(x, s * 35.5, 1.2); if (p[i][1] - d[1] > .06) stick(b, 'bayWhite', d, p[i], w); } } };
    const near0 = Math.max(0, xs.findIndex(x => x >= E2)), first = xs.slice(0, near0 + 1), rest = xs.slice(near0), span = [first];
    const small = (b, s, i) => { const x0 = s[0], x1 = s[s.length - 1], o = inOpen(f, s, 20); laneMarks(b, f, o, [-28, -23.4, -18.8, -14.2, 14.2, 18.8, 23.4, 28], [-33, -9.4, 9.4, 33], 1.35, .2, 26); stillCars(b, f, x0 + 20, x1, [-30.5, -25.7, -21, -16.4, -11.8, 11.8, 16.4, 21, 25.7, 30.5], 210, 1.35, 2.5, 101 + i);
      for (const e of [-1, 1]) { deckBar(b, f, o, 'bayWhite', e * (hw - .5), 2.7, 3, .4); for (let k = Math.ceil(x0 / 70); k * 70 < x1; k++) if (Math.abs(k * 70 - Tx) > 10 && isOpen(f, k * 70)) { const P = onDeck(f); stick(b, 'bayWhite', P(k * 70, e * (hw - .8), 1.6), P(k * 70, e * (hw - .8), 15), .0042, 4); deckLamp(b, f, k * 70, e * (hw - .8), 13.4, 1, 3, 'bayWhite'); } } };
    for (const s of span) stretches(late, f, s, 1, b => fan(b, .021, 20, 1, .0055), (b, q) => { fan(b, .014, 44, 1, .0026); small(b, q, 0); });
    stretches(late, f, rest, 3, null, (b, s, i) => small(b, s, i + 1));
    return f;
  }

  // ---------- the Richmond-San Rafael Bridge (?m3d-richmond=old, or ?m3d-bridge=old: the plain crossing it was, plainBridge below) ----------
  // Two roadways one over the other on closely spaced concrete bents, rising to a deep steel cantilever over each of the two ship channels, with truss spans
  // on tall piers up to them and in the dip between them. Real sizes: the main spans 326 m, their arms 163 m, 56 m clear under the western one and 41 m under
  // the eastern. Towards each shore the lower roadway comes out from under the upper one and up beside it, as the real one does, and the two meet the
  // land's two carriageways side by side (f.meet, js/map3d/roads.js pinOf). Made and drawn as the two great bridges above: stretches, near and far; but all
  // of it is in its stretches (their both, nearParts), so a view that has none of it in the picture carries none of it
  const RSR_OLD = BR_OLD || /[?&]m3d-richmond=old(?:&|$)/.test(location.search);
  if (!RSR_OLD) window.M3D.extra.push({ mats: { rsSteel: ['#7d93a8', '#536c86'], rsSteelLt: ['#95abbe', '#7793ae'], rsSteelDk: ['#465a70', '#26354a'] } });   // (its own grey steel, darker than the Bay Bridge's silver; SILVER below gives it the same light by day)
  function richmondNew(b, ground, off, late) {
    const f = bridgeFrame([-122.4778, 37.9426], [-122.4053, 37.9324], 2.03, spanScale, ground), L = f.L, U = f.vex * K, up = [0, 1, 0], down = [0, -1, 0];   // (with no roads too: the plain crossing's old ends, for that case, lay in the water off San Quentin and in the hill behind the Richmond shore)
    // where each cantilever's middle stands (the west one, then the east one), half its length, half its main span; the truss spans' two ends
    const XW = .555 * L, XE = .775 * L, HL = 326, MS = 163, T0 = XW - HL - 16 * 85, T1 = XE + HL + 2 * 85, d0 = [60, 520];   // (d0: from each end, how far in the two roadways still lie side by side: at Richmond all the way over the land)
    const ramp = t => { t = clamp(t, 0, 1); const a = .22, v = 1 / (1 - a); return t < a ? v * t * t / (2 * a) : t > 1 - a ? 1 - v * (1 - t) * (1 - t) / (2 * a) : v * (t - a / 2); };
    // (its ends: the roadway as high over the ground as the roads on the land lie, js/map3d/roads.js LIFT, and at Richmond clear of all the land it crosses up to there: 14 m, or more where the shore is drawn as high as it was, ?m3d-water=old)
    const gAt = (x, l) => { const p = f.P(x, l, 0); return ground(p[0], p[2]); }, gTop = (x0, x1) => Math.max(...range(x0, x1, 20).map(x => Math.max(gAt(x, -5.6), gAt(x, 2), gAt(x, 11.1)))), LIE = .022 - 1.35 * U, zA = (gTop(0, 0) + LIE) / U, zB = (gTop(L, L) + LIE) / U, zS = Math.max(14, (gTop(L - 480, L) + .012) / U);
    const prof = [[0, 12], [1150, 17], [XW, 68], [(XW + XE) / 2, 41], [XE, 54], [L - 540, zS], [L, zS]];
    f.setDeck(x => { let i = 1; while (i < prof.length - 1 && x > prof[i][0]) i++; const [p, q] = [prof[i - 1], prof[i]]; return lerp(p[1], q[1], ramp((x - p[0]) / (q[0] - p[0]))) + (zA - 12) * (1 - sstep(x / 240)) + (zB - zS) * sstep((x - L + 460) / 460); }, 0, 0); f.deck = f.deckRaw; f.visibleStart = 0; f.visibleEnd = L;   // (never in the land: setDeck's own rule for a deck that runs into a hill is not for this one)
    const e0 = d0[0] + 400, e1 = L - d0[1] - 400, xs = range(0, e0, 46).concat(range(e0, e1, 118).slice(1), range(e1, L - d0[1], 40).slice(1), range(L - d0[1], L, 86).slice(1)); f.hw = 11.2; roadTop(f, xs, 1.35);
    // the two roadways' own frames: the bridge's, moved sideways (c), narrowed (k) and lowered (h) as each station says, straight between them; within one of them everything is laid as on a deck of its own
    const at = x => { const west = x < L / 2, t = west ? x - d0[0] : L - x - d0[1]; return [1 - sstep((t - 110) / 280), 1 - sstep(t / 240)]; };   // (how far the two are apart sideways, and how far the lower one is up: 1 beside each other, 0 one over the other)
    const lane = (cE, kE, low) => { const tab = xs.map(x => { const [s, r] = at(x); return [cE * s, lerp(1, kE, s), low ? -7.95 * (1 - r) : 0]; }), v = (x, q) => { let a = 0, c = xs.length - 1; if (x <= xs[0]) return tab[0][q]; if (x >= xs[c]) return tab[c][q]; while (c - a > 1) { const m = (a + c) >> 1; if (xs[m] <= x) a = m; else c = m; } return lerp(tab[a][q], tab[c][q], (x - xs[a]) / (xs[c] - xs[a])); };
      const g = Object.create(f); g.c = x => v(x, 0); g.k = x => v(x, 1); g.h = x => v(x, 2); g.P = (x, l, y) => f.P(x, g.c(x) + l * g.k(x), y); g.top = x => f.top(x) + g.h(x) * U; g.D = (x, l, dm) => f.P(x, g.c(x) + l * g.k(x), f.deck(x) + (dm + g.h(x)) * U); return g; };
    const hi = lane(-2.2, .48, false), lo = lane(6.6, .645, true), HW = 6.9, TL = 7.6; f.meet = (x, east) => { const g = east ? lo : hi; return { lat: g.c(x), dm: g.h(x) }; };   // (upper roadway: to San Rafael; lower: to Richmond)
    f.lane = (x, dir, i) => dir > 0 ? lo.D(x, i % 2 ? -3.8 : 0, 2.2) : hi.D(x, i % 2 ? -.6 : 3.6, 2.2);
    const flushA = d0[0] + 1, flushB = L - d0[1] - 1, seam = (x, l, dm) => l ? lo.D(x, -6.5, dm) : hi.D(x, 6.5, dm), gy = p => ground(p[0], p[2]);
    const strips = (b, xs, look) => { for (const g of [hi, lo]) { const S = (name, a, c, hint, sh) => deckStrip(b, f, xs, name, a, c, hint, sh, g.D), low = g === lo;
      if (look === 'far') { for (const s of [-1, 1]) S('brSteelLt', [s * 6.2, 1.35], [s * HW, 2.4], up); continue; }   // (the barriers' inner faces and tops: from afar one slope)
      if (look) { for (const s of [-1, 1]) { S('brSteelLt', [s * 6.2, 1.35], [s * 6.2, 2.4], [-s * f.n[0], 0, -s * f.n[1]], .84); S('brSteelLt', [s * 6.2, 2.4], [s * HW, 2.4], up); } continue; }
      if (low) S('spanRoad', [-6.2, 1.35], [6.2, 1.35], up, .9); else { S('brWalk', [-6.2, 1.35], [-3.3, 1.35], up); S('spanRoad', [-3.3, 1.35], [6.2, 1.35], up); }   // (the upper one with the path for walking and cycling along its north side)
      S('brUnder', [-HW, -1.1], [HW, -1.1], down); for (const s of [-1, 1]) S(low ? 'brSteel' : 'brSteelLt', [s * HW, 2.4], [s * HW, -1.1], [s * f.n[0], 0, s * f.n[1]]); } };
    // where the two lie side by side: the strip between them, and walls down to the land under the outer edges
    const sides = (b, xs) => { for (const e of [xs.filter(x => x <= flushA), xs.filter(x => x >= flushB)]) { if (e.length < 2) continue; deckStrip(b, f, e, 'brStone', [0, 1.9], [1, 1.9], up, 1, seam);
      for (const [g, s] of [[hi, -1], [lo, 1]]) deckStrip(b, f, e, 'brStone', [s * HW, 0], [s * HW, 1], [s * f.n[0], 0, s * f.n[1]], .9, (x, l, t) => { const p = g.D(x, l, -1.1); if (!t) p[1] = Math.min(p[1], gy(p) - .03); return p; }); } };
    // each end of the deck closed: a wall from the ground up to the roadways, and the barriers' own ends; with no roads (off) a short slope from it down to the ground, which the road is otherwise
    const endWall = (b, x, s) => { const N = [s * f.u[0], 0, s * f.u[1]], z = [0, 0], face = (name, p, q, r, t, n) => { const m = b.id(name), back = dot(cross(sub(q, p), sub(r, p)), n) < 0; for (const [i, j, k] of [[p, q, r], [p, r, t]]) b.tri(m, i, back ? k : j, back ? j : k, n, n, n, z, z, z, 0, .9, .9, .9); };
      const foot = p => [p[0], Math.min(p[1], gy(p) - .03), p[2]], wall = (p, q) => face('brStone', foot(p), foot(q), q, p, N); wall(hi.D(x, -HW, 1.35), hi.D(x, HW, 1.35)); wall(lo.D(x, -HW, 1.35), lo.D(x, HW, 1.35)); wall(seam(x, 0, 1.9), seam(x, 1, 1.9));
      for (const g of [hi, lo]) for (const e of [-1, 1]) face('brSteelLt', g.D(x, e * 6.2, 1.35), g.D(x, e * HW, 1.35), g.D(x, e * HW, 2.4), g.D(x, e * 6.2, 2.4), N);
      if (off) { const o = x + s * 40, dn = p => [p[0], gy(p) - .004, p[2]], [p, q, r, t] = [hi.D(x, -HW, 1.35), lo.D(x, HW, 1.35), dn(f.P(o, lo.c(x) + HW * lo.k(x), 0)), dn(f.P(o, hi.c(x) - HW * hi.k(x), 0))]; face('spanRoad', p, q, r, t, up); for (const [a, c, e] of [[p, t, -1], [q, r, 1]]) face('brStone', a, c, [c[0], c[1] - .03, c[2]], foot(a), [e * f.n[0], 0, e * f.n[1]]); } };
    const shoreWall = b => { const x = L - d0[1], p = hi.D(x, -HW, 0), q = lo.D(x, HW, 0), y = Math.min(gy(p), gy(q), T.LAND_TOP) - .05, ring = d => [[x - d, hi, -HW], [x + d, hi, -HW], [x + d, lo, HW], [x - d, lo, HW]].map(([u, g, l]) => g.D(u, l, -.4)); const t = ring(3); b.loft('brStone', [t.map(c => [c[0], y, c[2]]), t], { flat: true, ao: [.8, 1] }); };   // (and across, at the Richmond shore)
    const hOf = x => f.top(x) / U - 1.35, col = (b, mat, x, l0, l1, w0, w1, t0, t1, y0, y1) => b.loft(mat, [[l0, w0, t0, y0], [l1, w1, t1, y1]].map(([l, w, t, y]) => [[-w, -t], [w, -t], [w, t], [-w, t]].map(([i, j]) => f.H(x + i, l + j, y))), { flat: true, cap: false, ao: [.8, 1.02] });
    // the concrete bents of the low approaches, one every 38 m: a column outside each edge; close in a beam under each roadway
    const bents = range(100, T0 - 12, 38).concat(range(T1 + 26, L - d0[1] - 24, 38));
    const bent = (b, x, near) => { const dk = hOf(x), [s] = at(x), a = hi.c(x) - 7.3 * hi.k(x), c = lo.c(x) + 7.3 * lo.k(x), yl = dk + lo.h(x), tall = s < .5; if (dk < 4) return;
      if (near) { hBox(b, f, 'brStoneDk', x - 1.5, x + 1.5, a, tall ? c : 1.6, dk - 3, dk - 1.1, { cap: false, cap0: false }); hBox(b, f, 'brStoneDk', x - 1.5, x + 1.5, tall ? a : 1.2, c, yl - 3, yl - 1.1, { cap: false, cap0: false }); return; }
      col(b, 'brStone', x, a, a, 2, 1.7, .85, .75, -3, dk + .4); col(b, 'brStone', x, c, c, 2, 1.7, .85, .75, -3, (tall ? dk : yl) + .4); if (s > .85) col(b, 'brStone', x, 1.4, 1.4, 1.7, 1.5, .7, .6, -3, dk - 1); };
    // the truss spans' piers: a concrete foot in the water, two tall legs on it, a cap under the steel
    const DP = -11, spans = [[T0, XW - HL], [XW + HL, XE - HL], [XE + HL, T1]], tall = [].concat(...spans.map(([a, c]) => range(a, c, 85)));
    const pier = (b, x) => { const y = hOf(x) + DP - 2; hBox(b, f, 'spanFoot', x - 6, x + 6, -8.6, 8.6, -4, 4.2, { ao: [.8, 1] }); for (const s of [-1, 1]) col(b, 'brStone', x, s * 6.4, s * 6.4, 3.2, 2.2, 1.5, 1.15, 4, y); hBox(b, f, 'brStoneDk', x - 2.8, x + 2.8, -7.9, 7.9, y - 2.4, y + .9); if (y > 26) hBox(b, f, 'brStoneDk', x - 1.7, x + 1.7, -6, 6, y * .5, y * .5 + 2.2, { cap0: true }); };
    // the four main piers: a wide stepped foot, four steel legs drawing in up to the truss, crossed on every side
    const arch = (u, end, top, pw) => lerp(end, top, Math.pow(1 - clamp(u / MS, 0, 1), pw)), topAt = d => { const u = Math.abs(Math.abs(d) - MS); return Math.abs(d) > MS ? arch(u, 2.2, 23, 1.25) : arch(u, 7.4, 23, 1.5); }, botAt = d => arch(Math.abs(Math.abs(d) - MS), DP, -25, 1.45);   // (d: metres from a cantilever's middle; its upper and its lower chord, over and under the deck)
    const mains = [XW - MS, XW + MS, XE - MS, XE + MS], main = (b, x) => {
      const dk = hOf(x), y1 = dk - 25, ym = (10 + y1) / 2, leg = (i, y) => lerp(8.4, 5, (y - 9) / Math.max(1, y1 - 9)) * i; towerLeg(b, f, x, 0, [[-4, 17, 14], [4.5, 17, 14], [5.5, 13, 11.5], [9.5, 12, 11]], 'spanFoot');
      for (const i of [-1, 1]) for (const s of [-1, 1]) b.beam('rsSteel', f.H(x + leg(i, 9), s * 8.4, 9), f.H(x + leg(i, y1), s * TL, y1), .032, .032, { cap: false, cap0: false });
      for (const [a, c] of y1 > 34 ? [[10, ym], [ym, y1]] : [[10, y1]]) { for (const s of [-1, 1]) { b.beam('rsSteel', f.H(x + leg(-1, a), s * 8, a), f.H(x + leg(1, c), s * 8, c), .016, .016, { cap: false, cap0: false }); b.beam('rsSteel', f.H(x + leg(1, a), s * 8, a), f.H(x + leg(-1, c), s * 8, c), .016, .016, { cap: false, cap0: false }); b.beam('rsSteel', f.H(x, -s * 7.8, a), f.H(x, s * 7.8, c), .02, .02, { cap: false, cap0: false }); } }
      hBox(b, f, 'rsSteel', x - 6.6, x + 6.6, -8.4, 8.4, y1 - 2.2, y1 + 1); hBox(b, f, 'rsSteel', x - 1.6, x + 1.6, -TL, TL, dk + 20.4, dk + 23);
    };
    // by night: lamps along both roadways, and a red beacon on each of the four peaks; the steel itself has no lights, as the real one has none
    for (const x of mains) b.light(f.H(x, 0, hOf(x) + 26), 'red', 1.4);
    for (const s of [-1, 1]) { for (const x of range(0, L, 100)) b.light(hi.D(x, s * 6.6, 3), 'warm', .55); for (const x of range(50, L - 50, 100)) b.light(lo.D(x, s * 6.6, 3), 'warm', .45); }
    const P = onDeck(f), NP = 36;
    // a cantilever's sides between two stations: chords, uprights and leaning members, every n-th panel; r: the members' thicknesses (upper and lower chord, upright, leaning)
    const cant = (b, s, n, r, sides) => { const x0 = s[0], x1 = s[s.length - 1]; for (const X of [XW, XE]) { if (X + HL < x0 || X - HL > x1) continue; const dx = 2 * HL / NP * n, m = NP / n;
      for (const e of [-1, 1]) { const HI = i => P(X - HL + i * dx, e * TL, topAt(-HL + i * dx)), LO = i => P(X - HL + i * dx, e * TL, botAt(-HL + i * dx)); for (let i = 0; i <= m; i++) { const x = X - HL + i * dx; if (x < x0 || (x >= x1 && x1 < L)) continue; stick(b, 'rsSteel', LO(i), HI(i), i * n % 9 === 0 && i * n % 18 ? r[2] * 1.9 : r[2], sides); if (i === m) continue;
        stick(b, 'rsSteelLt', HI(i), HI(i + 1), r[0], 4); stick(b, 'rsSteelLt', LO(i), LO(i + 1), r[1], 4); stick(b, 'rsSteelLt', i % 2 ? HI(i) : LO(i), i % 2 ? LO(i + 1) : HI(i + 1), r[3], sides); } } } };
    stretches(late, f, xs, 7, (b, s) => {
      strips(b, s, 'far'); cant(b, s, 3, [.0165, .0165, .010, .012], 3);
      for (const [a, c] of spans) { const o = within(s, a, c); if (!o) continue; for (const e of [-1, 1]) { const N = [e * f.n[0], 0, e * f.n[1]]; deckStrip(b, f, o, 'rsSteelDk', [e * 7.1, -1], [e * 7.1, -5.6], N, .9, P); deckStrip(b, f, o, 'rsSteel', [e * TL, DP + 1], [e * TL, DP - 1], N, 1, P); flatTruss(b, f, o[0], o[o.length - 1], e * TL, 1, DP, 28, 'rsSteelLt', 1.6); } }
      const o = inOpen(f, s); laneMarks(b, hi, o, [1.5], [], 1.35, .2, 44);
    }, (b, s, i) => {
      const x0 = s[0], x1 = s[s.length - 1], o = inOpen(f, s); strips(b, s, 'near'); for (const x of bents) if (x >= x0 && x < x1) bent(b, x, true); cant(b, s, 1, [.0125, .0125, .0062, .0074], 4);
      // (over the upper roadway, where the truss stands high enough: struts from side to side, and a cross at each peak)
      for (const X of [XW, XE]) for (let q = 1; q < NP; q++) { const d = -HL + q * 2 * HL / NP, x = X + d; if (x < x0 || x >= x1 || topAt(d) < 7.2) continue; stick(b, 'rsSteel', P(x, -TL, topAt(d)), P(x, TL, topAt(d)), .0058, 4); if (q % 2 === 0) { const y = topAt(d) - 3; if (y > 7) stick(b, 'rsSteel', P(x, -TL, y), P(x, TL, y), .0045); } if (q % 18 === 9) for (const w of [-1, 1]) stick(b, 'rsSteel', P(x, -w * TL, 8.4), P(x, w * TL, topAt(d) - 3), .0055); }
      for (const [a, c] of spans) { const t = within(s, a, c); if (!t) continue; for (const e of [-1, 1]) { openTruss(b, f, t[0], t[t.length - 1], e * TL, .6, DP + .5, 14.2, 'rsSteel', 'rsSteelLt', .0044, .0058); deckBar(b, f, t, 'rsSteelLt', e * TL, DP - .3, DP + .9, 1); } }
      { const t = within(s, T0, T1); if (t) for (let k = Math.ceil(t[0] / 42); k * 42 < t[t.length - 1]; k++) stick(b, 'brUnder', P(k * 42, -TL, DP + .4), P(k * 42, TL, DP + .4), .0055, 4); }
      deckBar(b, hi, o, 'brStone', -3.1, 1.35, 2.35, .4); for (const e of [-1, 1]) deckBar(b, hi, o, 'brSteelLt', e * 6.55, 3.1, 3.4, .3);
      for (let k = Math.ceil(x0 / 60); k * 60 < x1; k++) if (Math.min(...[XW - MS, XW + MS, XE - MS, XE + MS].map(w => Math.abs(k * 60 - w))) > 10) deckLamp(b, hi, k * 60, (k % 2 ? 1 : -1) * 6.5, 2.3, 7.4, 2.2, 'brSteel');
      laneMarks(b, hi, o, [1.5], [-2.6, 5.7], 1.35, .16, 17); laneMarks(b, lo, o, [-1.95, 1.95], [-5.7, 5.7], 1.35, .16, 30);
      stillCars(b, hi, Math.max(x0, 30), x1, [-.7, 3.6], 130, 1.35, 1.9, 141 + i); stillCars(b, lo, Math.max(x0, 30), x1, [-3.8, 0, 3.8], 190, 1.35, 1.9, 161 + i);
    }, (b, s) => {   // (near and far alike)
      const x0 = s[0], x1 = s[s.length - 1], mine = x => x >= x0 && x < x1; strips(b, s); sides(b, s); if (x0 === 0) endWall(b, 0, -1); if (x1 === L) endWall(b, L, 1); if (mine(L - d0[1])) shoreWall(b);
      for (const x of bents) if (mine(x)) bent(b, x, false); for (const x of tall) if (mine(x)) pier(b, x); for (const x of mains) if (mine(x)) main(b, x);
    });
    return f;
  }

  // The stretches kept for later, made into the end of the same mesh; out.mesh, set by the map (js/map3d.js), hangs a small mesh on it for each
  // of a stretch's two looks, and each asks the camera's distance as it is about to be drawn (or to throw its shadow): one of the two draws, the other nothing.
  // The Bay Bridge's steel keeps a little light of its own by day (the silver of js/map3d.js TWR_FN, kind 5), so its shaded sides stay pale against the water.
  const SILVER = ['brSteel', 'brSteelLt', 'brWire', 'rsSteel', 'rsSteelLt'];
  function nearParts(b, out, late) {
    const base = b.mat.length, parts = [];
    // (a stretch with a both: that lies in the buffers between its far look and its near one, and each of the two is drawn together with it, in one call)
    for (const s of late) if (s.both) { const v0 = b.mat.length; s.far(b); const v1 = b.mat.length; s.both(b); const v2 = b.mat.length; s.near(b); parts.push({ s, near: false, v0, n: v2 - v0 }, { s, near: true, v0: v1, n: b.mat.length - v1 }); } else for (const near of [false, true]) { const v0 = b.mat.length, make = near ? s.near : s.far; if (make) make(b); if (b.mat.length > v0) parts.push({ s, near, v0, n: b.mat.length - v0 }); }
    const pale = SILVER.map(n => b.names.indexOf(n)); b.glows(0, m => pale.includes(m), 50);
    Object.assign(out, b.finish()); const G = out.geometry; G.setDrawRange(0, base); let mesh = null; const all = [];
    // (is the camera within BR_NEAR of a stretch: asked for every part in every frame, so the stretch's direction, and the square of its length, are worked out once here)
    for (const { s } of parts) { s.d = sub(s.q, s.p); s.dd = dot(s.d, s.d); }
    const isNear = (c, { p, d, dd }) => { const x = c.x - p[0], y = c.y - p[1], z = c.z - p[2], t = clamp((x * d[0] + y * d[1] + z * d[2]) / dd, 0, 1), u = x - d[0] * t, v = y - d[1] * t, w = z - d[2] * t; return u * u + v * v + w * w < BR_NEAR * BR_NEAR; };
    for (const k of parts) { const g = k.g = new THREE.BufferGeometry(); for (const n in G.attributes) g.setAttribute(n, G.attributes[n]);   // (the same buffers, not copies: painted with the bridge, js/map3d.js paintBuilt)
      const bx = new THREE.Box3(), v = new THREE.Vector3(); for (let i = k.v0; i < k.v0 + k.n; i++) bx.expandByPoint(v.fromBufferAttribute(G.attributes.position, i)); g.boundingBox = bx; g.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); g.setDrawRange(k.v0, -1); all.push(g); }
    G.addEventListener('dispose', () => all.forEach(g => g.dispose()));
    Object.defineProperty(out, 'mesh', { configurable: true, enumerable: true, get: () => mesh, set: m => { mesh = m; if (m) for (const k of parts) { const c = new THREE.Mesh(k.g, m.material), pick = cam => { const n = isNear(cam.position, k.s) === k.near ? k.n : -1; if (n !== k.g.drawRange.count) { k.g.drawRange.count = n; return true; } };   // (-1: nothing drawn, no call)
      c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.onBeforeRender = (r, s, cam) => { if (pick(cam) && out.onSwap) out.onSwap(); }; c.onBeforeShadow = (r, o, cam) => { pick(cam); }; m.add(c); } } });
    return out;
  }

  // the other crossings, kept simple: a deck on piers that climbs over its shipping channel, with a truss or towers there
  function plainBridge(b, ground, a, c, o) {
    const f = bridgeFrame(a, c, o.wex || 2.4, BV, ground), L = f.L, humps = o.humps || [];
    const zr = x => { let z = o.low || 9; for (const [fr, w, h] of humps) z = Math.max(z, lerp(o.low || 9, h, sstep(1 - Math.abs(x / L - fr) / w))); return z; };
    f.setDeck(zr, Math.min(500, L * 0.2), Math.min(500, L * 0.2));
    deckSlab(b, f, o.mat || 'concreteLight', 0, L, 12, 4, Math.max(120, L / 40), 'roadLight');
    for (const x of range(0, L, o.pier || 320).slice(1, -1)) bbox(b, f, 'concrete', x - 5, x + 5, -8, 8, (xx, l) => f.H(xx, l, -4), (xx, l) => f.D(xx, l, -4));
    for (const [fr, w, h] of humps) {
      const x0 = (fr - w * 0.55) * L, x1 = (fr + w * 0.55) * L;
      if (o.towers) { // a suspension span
        const xa = (fr - w * 0.3) * L, xb = (fr + w * 0.3) * L, top = (h + 75) * f.vex * K;
        for (const x of [xa, xb]) { for (const s of [-1, 1]) bbox(b, f, 'steel', x - 5, x + 5, s * 12 - 2.4, s * 12 + 2.4, (xx, l) => f.H(xx, l, 0), (xx, l) => f.P(xx, l, top)); bbox(b, f, 'steelShade', x - 3, x + 3, -10, 10, (xx, l) => f.P(xx, l, top - 0.12), (xx, l) => f.P(xx, l, top - 0.03)); b.light(f.P(x, 0, top + 0.05), 'red', 1); }
        for (const s of [-1, 1]) { const lat = s * 12, P0 = f.D(x0, lat, 2), P1 = f.P(xa, lat, top), P2 = f.P(xb, lat, top), P3 = f.D(x1, lat, 2); b.tube('steelCable', cablePts(P0, P1, 0.04, 5), 0.04, 5); b.tube('steelCable', cablePts(P1, P2, top - f.deck((xa + xb) / 2) - 0.04, 14), 0.04, 5); b.tube('steelCable', cablePts(P2, P3, 0.04, 5), 0.04, 5); }
      } else { // a through truss: an arched top chord over the channel, with a few posts
        for (const s of [-1, 1]) {
          const xs = range(x0, x1, (x1 - x0) / 10), pts = xs.map((x, i) => { const t = i / 10; return f.D(x, s * 12, 6 + 34 * Math.sin(Math.PI * t)); });
          b.tube(o.truss || 'steel', pts, 0.045, 4);
          xs.forEach((x, i) => { if (i % 2 === 1) b.beam(o.truss || 'steel', f.D(x, s * 12, 0), pts[i], 0.03); });
        }
      }
    }
    for (const s of [-1, 1]) for (const x of range(0, L, 220)) b.light(f.D(x, s * 12, 3), 'warm', 0.45);
    return f;
  }

  function bridges(ground, off) { // off: where they stood before the roads (?m3d-roads=off, or the roads not there: js/map3d.js)
    if (off == null) off = RD_OFF; const b = new Builder();
    const out = { frames: {} }, late = [];
    if (BR_OLD) { out.frames.gg = goldenGate(b, ground); out.frames.bayWest = bayWest(b, ground, off); out.frames.bayEast = bayEast(b, ground, off); }
    else { out.frames.gg = goldenGateNew(b, ground, late); out.frames.bayWest = bayWestNew(b, ground, off, late); out.frames.bayEast = bayEastNew(b, ground, off, late); if (!RSR_OLD) out.frames.rich = richmondNew(b, ground, off, late); }
    out.list = [out.frames.gg, out.frames.bayWest, out.frames.bayEast]; // every deck, for the soft shadows painted on the water
    if (off) { // where they stood before the roads (the real network's ends, below, came with js/map3d/roads.js)
    out.list.push(out.frames.rich || plainBridge(b, ground, [-122.4800, 37.9405], [-122.3960, 37.9345], { humps: [[0.3, 0.09, 56], [0.62, 0.09, 56]] }));  // Richmond-San Rafael
    out.list.push(plainBridge(b, ground, [-122.2560, 37.5660], [-122.1200, 37.6080], { humps: [[0.12, 0.08, 41]], pier: 420 }));         // San Mateo
    out.list.push(plainBridge(b, ground, [-122.1290, 37.4980], [-122.1100, 37.5118], { humps: [[0.5, 0.3, 26]], pier: 260 }));           // Dumbarton
    out.list.push(plainBridge(b, ground, [-122.2262, 38.0562], [-122.2285, 38.0662], { humps: [[0.5, 0.42, 46]], towers: true, pier: 500 })); // Carquinez
    out.list.push(plainBridge(b, ground, [-122.1230, 38.0335], [-122.1265, 38.0470], { humps: [[0.5, 0.3, 42]], pier: 240 }));           // Benicia-Martinez
    out.list.push(plainBridge(b, ground, [-121.7518, 38.0122], [-121.7495, 38.0345], { humps: [[0.45, 0.3, 41]], pier: 300 }));          // Antioch
    return nearParts(b, out, late); }
    out.list.push(out.frames.rich || plainBridge(b, ground, [-122.4778, 37.9426], [-122.4053, 37.9324], { humps: [[0.3, 0.09, 56], [0.62, 0.09, 56]] }));  // Richmond-San Rafael
    out.list.push(plainBridge(b, ground, [-122.2632, 37.5729], [-122.1557, 37.6168], { humps: [[0.12, 0.08, 41]], pier: 420 }));         // San Mateo
    out.list.push(plainBridge(b, ground, [-122.1301, 37.4980], [-122.1084, 37.5141], { humps: [[0.5, 0.3, 26]], pier: 260 }));           // Dumbarton
    out.list.push(plainBridge(b, ground, [-122.2282, 38.0523], [-122.2267, 38.0659], { humps: [[0.5, 0.42, 46]], towers: true, pier: 500 })); // Carquinez
    out.list.push(plainBridge(b, ground, [-122.1171, 38.0326], [-122.1287, 38.0480], { humps: [[0.5, 0.3, 42]], pier: 240 }));           // Benicia-Martinez
    out.list.push(plainBridge(b, ground, [-121.7515, 38.0167], [-121.7516, 38.0427], { humps: [[0.45, 0.3, 41]], pier: 300 }));          // Antioch
    return nearParts(b, out, late);
  }

  // ---------- parts the ornate landmarks share. Local frame of each: x across, y up, z outwards ----------
  // an arched pane or door: w wide, from y0 up to a round head that springs at ys, d proud of z
  function archPane(b, mat, x, y0, ys, z, w, d, n = 6, o) {
    const r = w / 2, ring = zz => [[x - r, y0, zz], [x + r, y0, zz]].concat(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI; return [x + Math.cos(a) * r, ys + Math.sin(a) * r, zz]; }));
    b.loft(mat, [ring(z), ring(z + d)], Object.assign({ flat: true }, o));
  }
  // the wall over an arched opening w wide that springs at ys: from the curve of the arch up to yt, d deep about z
  function archHead(b, mat, x, ys, yt, z, w, d, n = 8) {
    const r = w / 2;
    b.loft(mat, Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), u = x + Math.cos(a) * r, y = ys + Math.sin(a) * r; return [[u, y, z - d / 2], [u, y, z + d / 2], [u, yt, z + d / 2], [u, yt, z - d / 2]]; }), { flat: true, cap: false });
  }
  // a classical column from y0 to y1: a square base, a tapering shaft, a flared capital
  function column(b, x, z, y0, y1, r, mat, trim, n = 8) {
    b.box(trim, x, y0, z, r * 2.7, r * 2.7, r * 0.9);
    b.cyl(mat, x, y0 + r * 0.9, z, r, r * 0.84, y1 - y0 - r * 2.7, n, { cap: false });
    b.frustum(trim, x, y1 - r * 1.8, z, r * 1.7, r * 1.7, r * 2.9, r * 2.9, r * 1.8);
  }

  // ---------- the icons (local metres: x east, z south, y up, origin on the ground) ----------
  const ICONS = {
    // Transamerica Pyramid, 260 m: white quartz walls with a fine grid of windows, standing on a ring of crossed concrete struts; the two wings (lift and stair) on the
    // upper floors, east and west; the louvred aluminium spire and the light at its point
    pyramid(b) {
      const Q = { win: [1, 1], face: 4, glow: 0 };   // (its plain stone, lit as its walls are)
      const Y0 = 15, Y1 = 212, hw = y => lerp(26.4, 3.3, (y - Y0) / (Y1 - Y0)), four = fn => { for (let i = 0; i < 4; i++) b.place(0, 0, 0, i * 90, 1, fn); };
      // the plaza (its foot in the hill: the widest part of the plan), the dark glazed lobby, the struts and the beam they carry
      b.frustum('stone', 0, -30, 0, 62, 62, 60, 60, 31.4); b.frustum('whiteShade', 0, 1.4, 0, 57.6, 57.6, 57, 57, 0.7);
      b.box('glassDark', 0, 2, 0, 43, 43, 12.6, { win: [12, 2], glow: 1.5 });
      four(() => {
        const n = 5, lo = 27.2, hi = 25.6, x = (i, h) => (i / n * 2 - 1) * h;
        for (let i = 0; i < n; i++) { b.beam('twQuartz', [x(i, lo), 2, lo], [x(i + 1, hi), Y0 - 0.8, hi], 1.7, 1.9, { cap: false, cap0: false, ...Q }); b.beam('twQuartz', [x(i + 1, lo), 2, lo], [x(i, hi), Y0 - 0.8, hi], 1.7, 1.7, { cap: false, cap0: false, ...Q }); }
      });
      b.box('twQuartz', 0, Y0 - 1.6, 0, 54.6, 54.6, 2.2, Q); b.box('whiteShade', 0, Y0 - 2.1, 0, 53, 53, 0.6);
      // the four faces: windows of one size all the way up, so the rows lose a window at a time to the slope, as in life; a plain pier down each corner
      const rows = 46, cw = 3.75;
      four(() => { const p = [[-1, Y0], [1, Y0], [1, Y1], [-1, Y1]].map(([sx, y]) => [sx * hw(y), y, hw(y)]); b.sheet('twQuartz', p, p.map(q => [q[0] / cw + 64, (q[1] - Y0) / (Y1 - Y0) * rows + 1]), [0, 0, 1], 1, 0.8);
        b.beam('twQuartz', [hw(Y0) - 0.35, Y0, hw(Y0) - 0.35], [hw(Y1) - 0.35, Y1, hw(Y1) - 0.35], 2.1, 2.1, { cap: false, cap0: false, ...Q }); });
      // the wings: upright outer faces from where they leave the slope, a dark slot of glass down each, a sloped head
      for (const s of [-1, 1]) {
        const ring = (y, x0, x1, z) => [[s * x0, y, -z], [s * x1, y, -z], [s * x1, y, z], [s * x0, y, z]];
        b.loft('twQuartz', [ring(108, 2, 15.4, 4.9), ring(196, 2, 13.6, 4.6), ring(209, 2, 7.6, 3.9)], { flat: true, ...Q });
        b.loft('glassDark', [ring(122, 14, 15.45, 0.95), ring(194, 13, 14.0, 0.95)], { flat: true });
        for (const z of [-4.4, 4.4]) b.beam('whiteShade', [s * 15.2, 112, z], [s * 13.5, 196, z * 0.96], 0.8, 0.8, { cap: false, cap0: false, ...Q });
      }
      // the spire: a collar, louvres in tiers, the beacon
      b.box('twQuartz', 0, Y1 - 0.6, 0, 7.6, 7.6, 1.6, Q);
      for (let i = 0; i < 9; i++) { const y = 213 + i * 4.4, w = t => lerp(6.4, 1.5, (t - 213) / 40); b.frustum('twAlu', 0, y, 0, w(y), w(y), w(y + 3.6), w(y + 3.6), 3.6); b.box('dark', 0, y + 3.6, 0, w(y + 3.6) * 0.8, w(y + 3.6) * 0.8, 0.8); }
      b.frustum('lamp', 0, 252.6, 0, 1.9, 1.9, 0.5, 0.5, 8, { lit: 1.5 });
      b.light([0, 259, 0], 'white', 2.2); b.light([0, 240, 0], 'warm', 1.0);
    },
    // Salesforce Tower, 326 m: a rounded square of pale blue-green glass behind a fine silver grid, tapering to an open lattice crown with the lit screen inside it
    * salesforce(b) {
      const GL = SFFIX ? 'swGlass' : 'twGlass', CR = SFFIX ? 'swCrown' : 'twCrown';   // (silver-white; as it was: sky blue)
      const Q = { win: [1, 1], face: 5, glow: 0 };   // (silver: a little light of its own by day)
      const N = 28, prof = [[25.4, 15], [25.4, 150], [24.6, 215], [22.8, 268], [20.6, 298]], R = [...prof, [18.6, 314], [17.0, 326]];
      const rad = y => { for (let i = 1; i < R.length; i++) if (y <= R[i][1]) return lerp(R[i - 1][0], R[i][0], clamp((y - R[i - 1][1]) / (R[i][1] - R[i - 1][1]), 0, 1)); return R[R.length - 1][0]; };
      const sq = (y, r) => b.sq(0, y, 0, r, N, 4.5), hoop = (mat, y, r, t, h) => b.loft(mat, [sq(y, r - t), sq(y, r), sq(y + h, r), sq(y + h, r - t)], { cap: false, ...Q });
      // the foot: the ground slab (the widest part of the plan), a tall clear lobby set back behind columns, a canopy over each side, the deck of the park's floor
      b.loft('stone', [sq(-30, 26), sq(1, 26)]); yield; b.loft('glassDark', [sq(1, 21.8), sq(14, 21.8)], { win: [28, 2], glow: 1.6 });
      for (let i = 0; i < N; i += 1) { const p = sq(0, 24.6)[i]; b.box('twFin', p[0], 1, p[2], 1.1, 1.1, 13.4); }
      b.loft('twFin', [sq(13.6, 26), sq(15.4, 26)], { cap0: true });
      for (let i = 0; i < 4; i++) b.place(0, 0, 0, i * 90, 1, () => { b.box('twFin', 0, 7, 27.2, 17, 5, 0.7); b.box('glassDark', 0, 1, 24.9, 10, 0.5, 6, { lit: 0.5 }); });
      // the shaft
      b.loft(GL, prof.map(([r, y]) => sq(y, r)), { win: [56, 62], face: 2, cap: false });
      const lines = !(window.M3D.paint && M3D.paint.GD && M3D.paint.GD.grid < 1);   // (?m3d-grid below 1: the silver members are told in tone on the skin itself, js/map3d.js twFace, the shaft's in front of its reflection. The crown's bars too: each stood a metre or two proud of the drum, a fold in the depths that the last stage, js/map3d/post.js, drew an ink line down on both sides, so the pale lattice came out dark grey)
      if (lines) for (let y = 25; y < 296; y += 10) hoop('twFin', y, rad(y) + 0.6, 0.8, 0.9);
      for (let j = 0; j < N; j += 2) if (lines) for (let i = 1; i < R.length; i++) b.beam('twFin', sq(R[i - 1][1], R[i - 1][0] + 0.1)[j], sq(R[i][1], R[i][0] + 0.1)[j], 0.45, 0.7, { cap: false, cap0: false, ...Q });
      // the crown: the skin goes on as an open lattice; inside it the drum that carries the light, and the hollow top
      yield; if (lines) { b.loft(CR, [sq(297, 18.6), sq(312, 17.2), sq(320, 15.8)], { litBase: 0.5, lit: 1.5, cap: false }); b.loft('glassDark', [sq(319.5, 15.7), sq(320, 15.7)]);
      hoop('twFin', 296, rad(296) + 0.6, 3.4, 1.8);
      for (let y = 300.4; y < 325; y += 3.1) hoop('twFin', y, rad(y) + 0.45, 0.9, 0.8);
      for (let j = 0; j < N; j++) { const q = y => { const s = sq(y, rad(y) + 0.1), a = s[j], c = s[(j + 1) % N]; return [(a[0] + c[0]) / 2, y, (a[2] + c[2]) / 2]; }; b.beam('twFin', q(297), q(314), 0.45, 0.45, { cap: false, cap0: false, ...Q }); b.beam('twFin', q(314), q(325.5), 0.45, 0.45, { cap: false, cap0: false, ...Q }); }
      } else { b.loft(CR, [297, 306, 314, 320, 325.5].map(y => sq(y, rad(y))), { win: [56, 10], face: 6, glow: 1, cap: false }); b.loft('glassDark', [sq(323.4, 16.4), sq(323.9, 16.4)]); hoop('twFin', 296, rad(296) + 0.6, 3.4, 1.8); }
      hoop('twFin', 325, 17.7, 1.4, 1.6);
      b.light([0, lines ? 316 : 327, 0], 'cool', lines ? 2.6 : 2.2);
    },
    // Coit Tower, 64 m: a fluted column on a square base, an arcade under a narrower crown
    * coit(b) {
      const D = 180 / Math.PI;
      // steps up to the door
      yield; for (let i = 0; i < 4; i++) b.box('stone', 0, 1 + i * 0.5, 14.5 - i * 0.3, 10 - i * 0.5, 1.0, 0.5);
      // the base: a podium, the hall above it under a cornice, tall dark windows between flat piers, the door in its porch
      b.box('stone', 0, -20, 0, 30, 30, 23); b.box('white', 0, 3, 0, 27, 23, 6.4); b.box('stone', 0, 9.4, 0, 28.6, 24.6, 0.8); b.box('white', 0, 10.2, 0, 26, 22, 0.9);
      for (const [fx, fz, n, half] of [[0, 1, 5, 13.5], [0, -1, 5, 13.5], [1, 0, 4, 11.5], [-1, 0, 4, 11.5]]) for (let k = 0; k < n; k++) {
        const u = (k - (n - 1) / 2) * (2 * half - 5) / n, front = fz === 1 && k === 2; if (front) continue;
        b.box('dark', fx ? fx * 13.45 : u, 4.3, fz ? fz * 11.45 : u, fx ? 0.35 : 1.5, fz ? 0.35 : 1.5, 3.9); b.box('stone', fx ? fx * 13.6 : u, 3.9, fz ? fz * 11.6 : u, fx ? 0.5 : 2.1, fz ? 0.5 : 2.1, 0.4);
      }
      b.box('white', 0, 3, 12.4, 7.4, 2.6, 6.9); b.box('stone', 0, 9.9, 12.4, 8.2, 3.2, 0.6); b.box('dark', 0, 3, 13.62, 2.9, 0.3, 4.9); b.box('bronze', 0, 3, 13.7, 2.3, 0.3, 4.3);
      b.box('white', 0, 11.1, 0, 16.5, 16.5, 1.5); b.box('stone', 0, 12.6, 0, 15, 15, 0.7);
      // the column: deep flutes, three bands of slit windows, a collar
      const flute = (y, r) => Array.from({ length: 36 }, (_, j) => { const t = j / 36 * Math.PI * 2, rr = r * (j % 2 ? 0.86 : 1); return [Math.cos(t) * rr, y, Math.sin(t) * rr]; });
      b.loft('white', [flute(13.3, 6.9), flute(48.4, 6.1)], { flat: true, cap: false });
      for (let i = 0; i < 4; i++) for (const y of [19, 28, 37]) { const t = i * Math.PI / 2 + Math.PI / 4, r = lerp(6.9, 6.1, (y - 13.3) / 35.1) - 0.05; b.box('dark', Math.cos(t) * r, y, Math.sin(t) * r, 0.7, 0.4, 3.4, { ry: 90 - t * D }); }
      b.cyl('white', 0, 13.3, 0, 7.6, 7.3, 1.3, 36); yield; b.cyl('stone', 0, 48.2, 0, 6.5, 7.2, 1.0, 36); b.cyl('white', 0, 49.2, 0, 7.2, 7.2, 1.0, 36);
      // the loggia: a dark room behind twelve piers, each opening closed by a stepped arch, under the first cornice
      b.cyl('dark', 0, 50.2, 0, 5.3, 5.3, 8.2, 18, { win: [9, 1], glow: 1.2 });
      for (let i = 0; i < 12; i++) {
        const t = i / 12 * Math.PI * 2, m = (i + 0.5) / 12 * Math.PI * 2, at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], [px, pz] = at(t, 6.25), [mx, mz] = at(m, 6.2);
        b.box('white', px, 50.2, pz, 1.25, 1.5, 6.6, { ry: 90 - t * D });
        b.box('white', mx, 55.0, mz, 2.6, 1.3, 0.8, { ry: 90 - m * D }); b.box('white', mx, 55.8, mz, 3.3, 1.3, 1.0, { ry: 90 - m * D });
        for (const sg of [-1, 1]) { const [hx, hz] = at(m + sg * 0.165, 6.22); b.box('white', hx, 54.1, hz, 0.75, 1.3, 0.9, { ry: 90 - (m + sg * 0.165) * D }); }
      }
      b.cyl('white', 0, 56.8, 0, 6.9, 6.9, 1.3, 36); b.cyl('stone', 0, 58.1, 0, 7.35, 7.35, 0.6, 36);
      // the crown: a narrower ring of small openings, its own cornice, the roof
      b.cyl('dark', 0, 58.7, 0, 4.4, 4.4, 3.4, 18);
      for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12 * Math.PI * 2; b.box('white', Math.cos(t) * 5.05, 58.7, Math.sin(t) * 5.05, 1.15, 1.0, 3.4, { ry: 90 - t * D }); }
      b.cyl('white', 0, 61.6, 0, 5.5, 5.5, 1.3, 36); b.cyl('stone', 0, 62.9, 0, 5.85, 5.85, 0.5, 36); b.cyl('whiteShade', 0, 63.4, 0, 4.6, 4.2, 0.8, 24);
    },
    // Sutro Tower, 298 m: three legs that pinch at a waist and open again, three masts banded red and white
    sutro(b) {
      const leg = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r], A = [0, 1, 2].map(i => Math.PI / 2 + i * Math.PI * 2 / 3);
      for (const a of A) {
        b.beam('white', leg(a, 46, -25), leg(a, 14, 150), 8, 8);
        b.beam('white', leg(a, 14, 150), leg(a, 19, 232), 6.5, 6.5);
        for (let i = 0; i < 5; i++) b.rod(i % 2 ? 'white' : 'red', leg(a, 19, 232 + i * 13.2), leg(a, 19, 232 + (i + 1) * 13.2), 2.6, 2.6, 6);
        b.light(leg(a, 19, 300), 'red', 1.2);
      }
      for (let i = 0; i < 3; i++) { const a = A[i], c = A[(i + 1) % 3]; b.beam('red', leg(a, 30, 72), leg(c, 30, 72), 3.6, 5); b.beam('white', leg(a, 16.3, 190), leg(c, 16.3, 190), 3.2, 4.5); }
      b.loft('red', [A.map(a => leg(a, 21, 143)), A.map(a => leg(a, 21, 153))], { flat: true, cap0: true });
      b.loft('red', [A.map(a => leg(a, 25, 228)), A.map(a => leg(a, 25, 236))], { flat: true, cap0: true });
    },
    // Ferry Building: the long hall with its skylight ridge and the 75 m clock tower
    * ferry(b) {
      // the hall: a plinth, the wall, a cornice; the tower side is -z (the city), the water side +z
      b.box('stoneShade', 0, -20, 0, 199, 45.4, 21.8); yield; b.box('stone', 0, 1.8, 0, 196, 42, 13.4);
      b.box('stone', 0, 15.2, 0, 198.4, 44.4, 0.9); b.box('white', 0, 16.1, 0, 200, 46, 1.1);
      // the pitched roof, and the long skylight on its ridge with its glazing bars
      b.frustum('roof', 0, 17.2, 0, 197, 43, 188, 13, 7.6);
      b.box('stone', 0, 23.6, 0, 176, 12.6, 2.2); b.loft('glassRoof', [[[-87, 25.8, -5.6], [-87, 25.8, 5.6], [-87, 30.2, 0]], [[87, 25.8, -5.6], [87, 25.8, 5.6], [87, 30.2, 0]]], { flat: true, cap0: true });
      for (let i = 0; i <= 16; i++) { const x = -87 + i * 10.875; for (const s of [-1, 1]) b.beam('white', [x, 25.9, s * 5.8], [x, 30.4, 0], 0.7, 0.5, { cap: false, cap0: false }); }
      b.box('white', 0, 30, 0, 175, 0.9, 0.7);
      // the arcade: arched windows between flat piers along both sides, a band of stone across them at the first floor
      for (const s of [-1, 1]) yield* b.placed(0, 0, 0, s > 0 ? 0 : 180, 1, function* () {
        for (const e of [-1, 1]) {
          for (let i = 0; i < 9; i++) { const x = e * (21.2 + i * 8.9); archPane(b, 'white', x, 2, 9.8, 20.8, 6.9, 0.5); archPane(b, 'glassDark', x, 2, 9.8, 20.9, 5.5, 0.6); b.box('white', x, 2, 21.5, 0.6, 0.4, 10.2); }
          for (let i = 0; i <= 9; i++) { yield; b.box('stone', e * (16.75 + i * 8.9), 1.8, 21.3, 1.5, 1.6, 13.4); }
          b.box('stone', e * 56.8, 5.4, 21.2, 81, 1.2, 1.1);
        }
        // the entrance pavilion in the middle: three tall arches, paired columns, a parapet
        b.box('stone', 0, -20, 21.2, 31, 3.2, 37.5); b.box('white', 0, 17.5, 21, 32.4, 4, 1.3); b.box('stone', 0, 18.8, 20.4, 28, 3, 2); b.box('white', 0, 20.8, 20.4, 29, 3.4, 0.6);
        for (const x of [-9, 0, 9]) { archPane(b, 'white', x, 1.8, 11, 22.4, 7, 0.3); archPane(b, 'dark', x, 1.8, 11, 22.5, 5.6, 0.35); }
        for (const x of [-14.2, -4.5, 4.5, 14.2]) b.box('white', x, 1.8, 22.3, 1.3, 1.4, 15.7);
      });
      // the two ends: three arches under a low gable
      for (const s of [-1, 1]) b.place(0, 0, 0, s * 90, 1, () => {
        for (const x of [-12.5, 0, 12.5]) { archPane(b, 'white', x, 2, 9.4, 97.8, 8.6, 0.5); archPane(b, 'glassDark', x, 2, 9.4, 97.9, 7, 0.6); }
        for (const x of [-19.9, -6.25, 6.25, 19.9]) b.box('stone', x, 1.8, 98.2, 1.7, 1.6, 13.4);
        b.loft('stone', [[[-15, 17.2, 95], [15, 17.2, 95], [0, 23.6, 95]], [[-15, 17.2, 99], [15, 17.2, 99], [0, 23.6, 99]]], { flat: true });
      });
      // the clock tower: a tall square shaft with corner strips and slit windows
      yield* b.placed(0, 0, -10, 0, 1, function* () {
        const four = fn => { for (let i = 0; i < 4; i++) b.place(0, 0, 0, i * 90, 1, fn); };
        b.box('stone', 0, 16, 0, 17.4, 17.4, 8.4); b.box('white', 0, 24.4, 0, 18.2, 18.2, 1);
        b.frustum('stone', 0, 25.4, 0, 13.8, 13.8, 13.2, 13.2, 19.6);
        four(() => { for (const x of [-5.9, 5.9]) b.box('stone', x, 25.4, 6.6, 2.4, 1.2, 19.4); for (const y of [28, 35]) for (const x of [-1.7, 1.7]) b.box('dark', x, y, 6.7, 1.1, 0.4, 4.4); });
        b.box('white', 0, 44.8, 0, 16, 16, 1.2);
        // the clock stage: a big face on each side, a dark rim, two hands at ten past ten
        b.box('stone', 0, 46, 0, 13.4, 13.4, 13.6);
        four(() => {
          for (const x of [-6.2, 6.2]) b.box('white', x, 46, 6.2, 1.7, 1.7, 13.6);
          b.rod('dark', [0, 52.8, 6.5], [0, 52.8, 7.2], 5.3, 5.3, 20); b.rod('clock', [0, 52.8, 7.0], [0, 52.8, 7.5], 4.6, 4.6, 20, { lit: 1.6 });
          b.beam('dark', [0, 52.8, 7.62], [-2.1, 54.6, 7.62], 0.3, 0.75); b.beam('dark', [0, 52.8, 7.62], [2.9, 55.4, 7.62], 0.3, 0.6);
        });
        yield; b.box('stone', 0, 59.6, 0, 15.2, 15.2, 0.9); b.box('white', 0, 60.5, 0, 16.6, 16.6, 1.2);
        // the belfry: three arches a side round a dark room
        b.box('dark', 0, 61.7, 0, 9, 9, 7.6, { win: [2, 1], glow: 1.3 });
        four(() => { for (const x of [-5, -1.75, 1.75, 5]) b.box('stone', x, 61.7, 5, 1.35, 1.35, 5.4); for (const x of [-3.4, 0, 3.4]) archHead(b, 'stone', x, 66, 69.3, 5, 2.2, 1.35, 5); });
        b.box('white', 0, 69.2, 0, 12.8, 12.8, 1.1);
        // a smaller round stage, a cornice, the dome, the flag
        b.cyl('dark', 0, 70.3, 0, 2.7, 2.7, 5.2, 10, { win: [4, 1], glow: 1.3 });
        for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * Math.PI * 2; b.box('stone', Math.cos(t) * 3.7, 70.3, Math.sin(t) * 3.7, 1.1, 1.1, 5, { ry: 90 - t * 180 / Math.PI }); }
        b.cyl('white', 0, 75.2, 0, 4.9, 4.9, 1.1, 16); b.lathe('roof', 0, 0, [[4.3, 76.3], [4.0, 78], [2.9, 79.7], [1.2, 80.8], [0.9, 82.4]], 12);
        b.rod('metal', [0, 82, 0], [0, 90, 0], 0.4, 0.3, 5); b.box('red', 2.4, 86.8, 0, 4.4, 0.25, 2.6);
      });
    },
    // Alcatraz, drawn along the island (z runs to its south-east end, x to the city's far side, where the ferry lands): the long cell house on the crown,
    // the lighthouse and the roofless warden's house at its door, the water tower, the barracks over the dock, the power house and its chimney, bare rock all round.
    // Heights in here are counted from 23 below the crown of the island (the model's own ground); the water is then at -46
    * alcatraz(b) { const al = proj([-122.423, 37.8267]), UP = T.lower ? 69 * (1 - T.lower(al[0], al[1])) : 0; yield* b.placed(0, -23, 0, 0, 1, function* () {   // (UP: how much nearer the water now is, js/map3d/land.js WATER: the dock and the stacks stand as high over it as before)
      // a lump of bare rock: seven rough sides, wider at the foot, a broken top
      const crag = (x, z, r, y0, y1, k) => b.loft('sfRock', [[1.2, 0], [1.08, 0.45], [0.82, 0.85], [0.4, 1]].map(([s, t], i) => Array.from({ length: 7 }, (_, j) => { const a = (j + k * 0.37) / 7 * Math.PI * 2, q = r * s * (1 + 0.16 * Math.sin(j * 2.7 + k * 1.9 + i)); return [x + Math.cos(a) * q, lerp(y0, y1, t) + (i > 1 ? Math.sin(j * 1.9 + k) * r * 0.1 : 0), z + Math.sin(a) * q * 1.15]; })), { flat: true });
      const bush = (x, y, z, r, m = 'sfTree') => b.lathe(m, x, z, [[r * 0.7, y - 3], [r, y + r * 0.5], [r * 0.7, y + r * 1.15], [0, y + r * 1.45]], 7, { cap: false });
      // the shore: a broken cliff of bare rock right round the island, [how far out, how high the ground is at its edge] at 36 bearings, and a few stacks standing off it
      const shore = [[101, -16, 54, -9], [104, -16, 60, -9], [111, -16, 63, -11], [123, -16, 74, -16], [132, -16, 92, -19], [133, -16, 103, -20], [138, -16, 116, -17], [144, -16, 138, -20], [149, -11, 145, -20], [151, -12, 147, -20], [139, -12, 135, -20], [118, -10, 114, -20], [104, -12, 87, -7], [99, -16, 70, -5], [98, -16, 58, -1], [99, -16, 57, -2], [104, -16, 57, -6], [105, -16, 55, -8], [105, -16, 54, -9], [110, -16, 51, -4], [118, -16, 49, 0], [132, -16, 49, 5], [148, -16, 64, -10], [152, -16, 83, -14], [160, -16, 102, -14], [174, -16, 137, -16], [157, -16, 153, -20], [160, -16, 156, -20], [142, -16, 138, -20], [126, -15, 120, -20], [115, -16, 97, -14], [108, -16, 86, -14], [106, -16, 70, -10], [106, -16, 62, -10], [104, -16, 57, -9], [101, -16, 55, -8]];
      b.loft('sfRock', [[13, 0, -58], [10, 0, -38], [4, 0, null], [0, 0.5, null], [-2, 1, null], [-12, 1, -14]].map(([d, k, y], i) => shore.map(([r, g, ri, gi], j) => {
        const a = j / 36 * Math.PI * 2, q = lerp(r, ri, k) + d + (i && i < 5 ? 2.4 * Math.sin(j * 2.4 + i * 1.7) : 0); return [Math.cos(a) * q, (y == null ? lerp(g, gi, k) - 2 + (T.WATER ? 6 - i : 0) : i === 5 ? gi + y : y) + (i && i < 5 ? 1.6 * Math.sin(j * 1.9 + i) : 0), Math.sin(a) * q]; })), { flat: true, cap: false });
      yield; [[-124, -34, 9, -32], [-108, 52, 9, -29], [-66, 126, 8, -31], [30, 172, 9, -29], [122, -40, 8, -31], [-26, -192, 9, -32]].forEach(([x, z, r, y], k) => crag(x, z, r, -62 + UP, y + UP, k));
      // the cell house: its terrace, the long pale block, a row of tall barred windows down each side, a cornice
      b.box('stoneShade', 0, -22, -8, 37, 106, 40); b.box('white', 0, -10, -8, 31, 100, 44.5); b.box('stone', 0, 34.5, -8, 33.4, 102.4, 1.5);
      for (const s of [-1, 1]) b.place(0, 0, -8, s * 90, 1, () => {
        for (let i = 0; i < 10; i++) { const x = -43 + i * 9.55; b.box('dark', x, 20.6, 15.5, 5, 0.5, 11, { win: [2, 4], glow: 0.9 }); b.box('whiteShade', x + 4.78, 18, 15.7, 1.7, 1, 16.5); }
        b.box('whiteShade', 0, 18, 15.7, 100, 1, 1.6);
      });
      // its roof: the raised skylight down the middle under glass, a block of vents towards each end
      b.box('concreteLight', 0, 36, -8, 30, 98, 0.6); b.box('white', 0, 36, -10, 11, 74, 3.6);
      b.loft('glassRoof', [[[-6.4, 39.6, -47.6], [6.4, 39.6, -47.6], [0, 43, -47.6]], [[-6.4, 39.6, 27.6], [6.4, 39.6, 27.6], [0, 43, 27.6]]], { flat: true, cap0: true });
      for (const z of [-28.5, -10, 8.5]) b.box('white', 0, 39.2, z, 13.4, 1.4, 4.2);
      for (const [x, z] of [[-10.6, -40], [10.6, -40], [-10.6, 20], [10.6, 20]]) b.box('concrete', x, 36, z, 4.4, 7, 2.6);
      // the front (south-east): the lower office wing, its door between two windows a side
      b.box('white', 0, -10, 47, 25, 12, 36.5); b.box('stone', 0, 26.5, 47, 27, 13.6, 1.3);
      yield* b.placed(0, 0, 53, 0, 1, function* () { archPane(b, 'stone', 0, 13, 20.5, 0, 6.4, 0.7); archPane(b, 'dark', 0, 13, 20.5, 0.2, 4.2, 0.8); yield; for (const x of [-9, -5.2, 5.2, 9]) b.box('dark', x, 16.5, 0.1, 2.1, 0.5, 6.4, { win: [1, 3], glow: 1.2 }); b.box('stone', 0, -14, 3.6, 25, 8, 26.6); });
      // the exercise yard behind: a high wall round a bare floor, a guard's box on the corner
      b.box('concrete', -4, -22, -74, 34, 28, 33); for (const [x, z, w, d] of [[-4, -88, 36, 2], [-21, -74, 2, 28], [13, -74, 2, 28]]) b.box('stone', x, -22, z, w, d, 43);
      b.box('white', -21, 20, -87, 5, 5, 6); b.box('dark', -21, 22, -87, 5.4, 5.4, 2.2); b.box('roof', -21, 26, -87, 6.6, 6.6, 0.9);
      // the lighthouse: an eight-sided white tower out of a small house, the dark gallery, the lamp
      b.box('white', -15, -10, 62, 12, 11, 27); b.box('dome', -15, 17, 62, 13.2, 12.2, 1);
      b.loft('white', [b.circ(-15, 10, 62, 4.7, 8, Math.PI / 8), b.circ(-15, 52, 62, 3.1, 8, Math.PI / 8)], { flat: true });
      for (const y of [25, 35, 45]) b.box('dark', -15, y, 62 + lerp(4.3, 2.9, (y - 10) / 42), 1.3, 0.8, 3);
      b.cyl('white', -15, 50, 62, 3.1, 4.8, 2.2, 12); b.cyl('dark', -15, 52.2, 62, 5.3, 5.3, 1.3, 12);
      b.cyl('lamp', -15, 53.5, 62, 2.9, 2.9, 5.6, 10, { lit: 2.2 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.box('dark', -15 + Math.cos(a) * 3, 53.5, 62 + Math.sin(a) * 3, 0.5, 0.5, 5.6); }
      b.lathe('red', -15, 62, [[4, 59.1], [3.4, 60.6], [1.2, 62.8], [0.5, 65.5]], 10); b.light([-15, 56.5, 62], 'beam', 5);
      // the warden's house: burnt out, four walls with empty windows, broken along the top, two chimneys left
      b.box('stoneShade', 18, -20, 68, 19, 17, 29);
      b.place(18, 9, 68, 0, 1, () => {
        for (const [ry, hw, d] of [[0, 8.5, 7.5], [180, 8.5, 7.5], [90, 7.5, 8.5], [270, 7.5, 8.5]]) b.place(0, 0, 0, ry, 1, () => {
          const t = [13.2, 15.4, 12, 14.6]; for (let i = 0; i < 4; i++) b.box('p4', -hw + 1 + i * (2 * hw - 2) / 3, 0, d - 0.6, 2, 1.2, t[(i + (ry / 90)) % 4]);
          b.box('p4', 0, 0, d - 0.6, hw * 2, 1.2, 2); b.box('p4', 0, 6.3, d - 0.6, hw * 2, 1.2, 1.8);
        });
        for (const s of [-1, 1]) b.box('rust', s * 5.4, 0, -2, 2.4, 2.4, 18.6);
      });
      // the water tower: a white tank with a red band on splayed legs, cross-braced
      yield* b.placed(33, 2, -42, 20, 1, function* () {
        const P = (dx, dz, y) => [dx * lerp(9, 6, (y + 14) / 48), y, dz * lerp(9, 6, (y + 14) / 48)], c = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
        c.forEach((q, i) => { const n = c[(i + 1) % 4]; b.beam('rust', P(...q, -22), P(...q, 34), 1.7); b.beam('rust', P(...q, 15), P(...n, 15), 1.1); b.beam('rust', P(...q, 15), P(...n, 33), 0.8); b.beam('rust', P(...n, -4), P(...q, 15), 0.8); });
        yield; b.cyl('rust', 0, 33.4, 0, 10, 10, 1.2, 14); b.cyl('white', 0, 34.6, 0, 9, 9, 5, 14, { cap: false }); b.cyl('red', 0, 39.6, 0, 9.15, 9.15, 3, 14, { cap: false }); b.cyl('white', 0, 42.6, 0, 9, 9, 4.4, 14); b.lathe('rust', 0, 0, [[10, 47], [5, 50.4], [0, 52]], 14, { cap: false });
        b.light([0, 53, 0], 'red', 1);
      });
      // the barracks over the dock: a tall cream block on a stone foot, windows on four floors, a gallery along each, a tiled roof
      b.box('stoneShade', 40, -50, 88, 21, 55, 39); b.box('p4', 40, -11, 88, 17, 51, 25);
      for (const s of [-1, 1]) for (let f = 0; f < 4; f++) { for (let i = 0; i < 8; i++) b.box('dark', 40 + s * 8.4, -8.6 + f * 6, 67 + i * 6, 0.6, 2.6, 3.6, { win: [1, 1], glow: 1.1 }); b.box('trim', 40 + s * 9, -11 + f * 6, 88, 2, 52, 0.8); }
      for (const s of [-1, 1]) for (let f = 0; f < 4; f++) for (const x of [-4.6, 0, 4.6]) b.box('dark', 40 + x, -8.6 + f * 6, 88 + s * 25.4, 2.4, 0.6, 3.6);
      b.box('trim', 40, 13.6, 88, 19.4, 53.4, 1.2); b.frustum('dome', 40, 14.8, 88, 19, 53, 5, 38, 5);
      // the dock: a planked deck on piles, a shed, the guard tower on its stilts, a lamp at each end
      yield; b.place(8, -3 + UP, 22, 0, 1, () => {
      b.box('sfWood', 100, -38, 62, 26, 62, 2.6); for (const x of [94, 111]) for (let i = 0; i < 6; i++) b.box('dark', x, -56, 35 + i * 10.8, 1.8, 1.8, 18);
      b.box('white', 94, -35.4, 78, 11, 20, 8); b.loft('dome', [[[87.4, -27.4, 67], [100.6, -27.4, 67], [94, -22.6, 67]], [[87.4, -27.4, 89], [100.6, -27.4, 89], [94, -22.6, 89]]], { flat: true, cap0: true }); for (const z of [72, 78, 84]) b.box('dark', 99.4, -35.4, z, 0.6, 3.4, 5.4);
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.beam('metal', [107 + dx * 3.4, -36, 44 + dz * 3.4], [107 + dx * 2.6, -13, 44 + dz * 2.6], 1);
      b.box('concrete', 107, -13.4, 44, 9.4, 9.4, 0.9); b.box('glassDark', 107, -12.5, 44, 6, 6, 5.4, { win: [2, 1], glow: 1.3 }); b.frustum('dome', 107, -7.1, 44, 8.6, 8.6, 1.4, 1.4, 3);
      b.light([111, -30, 34], 'warm', 1.6); b.light([111, -30, 90], 'warm', 1.6);
      });
      // the north-west end: the power house and its chimney, the long workshop
      b.box('sand', 14, -40, -104, 20, 24, 48); b.box('dome', 14, 8, -104, 21.6, 25.6, 1.4); for (const x of [-6, 0, 6]) b.box('dark', 14 + x, -4, -116, 3.4, 0.6, 8); for (const z of [-7, 0, 7]) b.box('dark', 24, -4, -104 + z, 0.6, 3.4, 8, { win: [1, 2], glow: 1 });
      b.cyl('stone', 8, 0, -110, 3, 2, 42, 10); b.cyl('dark', 8, 41, -110, 2.4, 2.4, 1.6, 10);
      b.box('white', -18, -40, -128, 20, 40, 43); yield; b.box('stone', -18, 3, -128, 21.4, 41.4, 1.3); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box('dark', -18 + s * 9.9, -6.5, -143 + i * 7.5, 0.6, 5, 6, { win: [2, 2], glow: 1 });
      // the gardens: round shrubs on the slopes, flowers in clumps below the cell house and by the barracks
      for (const [x, y, z, r] of [[-32, 5, -44, 6], [-38, 1, -14, 6.5], [-31, 6, 4, 5.5], [-39, 0, 20, 6.5], [-31, 6, 32, 6], [-37, -2, 52, 6], [-31, -3, 92, 6], [32, 4, 6, 6], [35, 6, 26, 6.5], [30, 6, -14, 5.5], [12, 0, 118, 6], [-12, -2, 124, 5.5], [-37, -5, -72, 6], ]) bush(x, y, z, r);
      for (const [x, y, z, m] of [[-26, 8, -28, 'lady2'], [-25, 11, 17, 'p1'], [-26, 8, 43, 'lady2'], [-2, 4, 88, 'p1'], [-14, 2, 90, 'lady2'], [10, 4, 92, 'lady2']]) bush(x, y, z, 3.8, m);
      b.light([0, 24, 58], 'warm', 1.6); for (const z of [-40, -8, 24]) for (const s of [-1, 1]) b.light([s * 19, 22, z], 'warm', 1.1);
    }); },
    // the Painted Ladies: seven gabled houses in a row, facing the park (west)
    ladies(b) {
      const cols = ['lady0', 'lady1', 'lady2', 'lady3', 'lady4', 'lady5', 'lady6'], doors = ['red', 'lady0', 'dark', 'lady2', 'red', 'lady1', 'red'], w = 8.4, W = w - 0.65, F = -5.6; // F: the front wall
      for (let i = 0; i < 7; i++) b.place(0, (i - 3) * 1.25, (i - 3) * w, -90, 1, () => { // the street climbs to the south, as the ground of the map does there: each house a step above the last. In here x runs along the street, z towards the park
        const m = cols[i], G = -20 - (i - 3) * 1.25, f = -F, B = 1.75, P = -2.1, bay = (y, g) => [[B - 2 - g, y, f - 0.3], [B - 1.15 - g * 0.7, y, f + 2.1 + g], [B + 1.15 + g * 0.7, y, f + 2.1 + g], [B + 2 + g, y, f - 0.3]];
        const frame = (x, y, z, ww, h, ry = 0) => { b.box('trim', x, y - 0.3, z, ww + 0.5, 0.3, h + 0.55, { ry }); b.box('dark', x, y, z, ww, 0.55, h, { ry }); };
        // the house on its basement, the bands at each floor
        b.box(m, 0, G, -1, W, 13.2, 10.4 - G, { win: [3, 2], glow: 0.9 }); b.box('stone', 0, G, f, W + 0.1, 0.5, 1.8 - G);
        b.box('trim', 0, 6, f, W + 0.15, 0.55, 0.45); b.box('trim', 0, 9.9, f + 0.1, W + 0.35, 1.1, 0.6);
        // the steep gable: the roof, its painted face, white boards down both edges, shingle bands and an attic window
        b.loft('roof', [[[-W / 2 - 0.1, 10.3, -7.6], [W / 2 + 0.1, 10.3, -7.6], [0, 18.3, -7.6]], [[-W / 2 - 0.1, 10.3, f + 0.2], [W / 2 + 0.1, 10.3, f + 0.2], [0, 18.3, f + 0.2]]], { flat: true, cap0: true });
        b.loft(m, [[[-W / 2 + 0.3, 10.6, f], [W / 2 - 0.3, 10.6, f], [0, 17.6, f]], [[-W / 2 + 0.3, 10.6, f + 0.35], [W / 2 - 0.3, 10.6, f + 0.35], [0, 17.6, f + 0.35]]], { flat: true });
        for (const s of [-1, 1]) b.beam('trim', [s * (W / 2 + 0.05), 10.4, f + 0.55], [0, 18.5, f + 0.55], 0.75, 0.55);
        b.loft('trim', [[[-0.95, 15.9, f + 0.3], [0.95, 15.9, f + 0.3], [0, 17.8, f + 0.3]], [[-0.95, 15.9, f + 0.6], [0.95, 15.9, f + 0.6], [0, 17.8, f + 0.6]]], { flat: true });
        archPane(b, 'trim', 0, 11, 13, f + 0.3, 2.5, 0.3); archPane(b, 'dark', 0, 11.3, 13, f + 0.4, 1.7, 0.35);
        for (const s of [-1, 1]) b.box('trim', s * 2.3, 11, f + 0.45, 0.35, 0.3, 1.7);
        b.box('trim', 0, 18, f + 0.55, 0.4, 0.4, 1.1);
        // the bay window: two floors, three sides, a white sill and head at each, a little hipped roof
        b.loft(m, [bay(G, 0), bay(9.4, 0)], { flat: true }); b.loft('stone', [bay(G, 0.12), bay(1.8, 0.12)], { flat: true });
        for (const [y, h] of [[1.8, 0.35], [5.6, 0.4], [9.3, 0.5]]) b.loft('trim', [bay(y, 0.3), bay(y + h, 0.3)], { flat: true, cap0: true });
        b.loft('roof', [bay(9.8, 0.2), bay(10.9, -0.9)], { flat: true });
        for (const y of [2.6, 6.45]) { frame(B, y, f + 2.1, 1.45, 2.4); for (const s of [-1, 1]) frame(B + s * 1.6, y, f + 0.95, 1.1, 2.4, s * 70); }
        // the porch: steps up from the street between low walls, the door, two posts and a pediment; a window above it
        for (let k = 0; k < 5; k++) b.box('stone', P, G, f + 1.5 + (4 - k) * 0.55, 2.1, 0.6, 0.1 + k * 0.42 - G); b.box('stone', P, G, f + 0.7, 2.9, 1.4, 2 - G);
        for (const s of [-1, 1]) { b.box(m, P + s * 1.25, G, f + 2.55, 0.4, 2.8, 1.2 - G); b.box('trim', P + s * 1.2, 2, f + 1.2, 0.38, 0.38, 3.2); }
        b.box('trim', P, 2, f + 0.15, 1.9, 0.4, 3.1); b.box(doors[i], P, 2, f + 0.25, 1.3, 0.45, 2.6);
        b.box('trim', P, 5.1, f + 0.8, 3.1, 1.6, 0.4);
        b.loft('trim', [[[P - 1.6, 5.5, f], [P + 1.6, 5.5, f], [P, 6.7, f]], [[P - 1.6, 5.5, f + 1.7], [P + 1.6, 5.5, f + 1.7], [P, 6.7, f + 1.7]]], { flat: true });
        frame(P, 7, f + 0.2, 1.3, 2.3);
      });
    },
    // the Palace of Fine Arts: the open rotunda under its dome, the colonnade curving behind it, the lagoon in front
    * palace(b) {
      const [OC, OS, SD, DM] = SFFIX ? ['pfOchre', 'pfShade', 'pfSand', 'pfOrange'] : ['ochre', 'ochreShade', 'sand', 'dome'];   // (its own colours: walls and columns a warm ochre-rose, the dome a weathered burnt orange, as it has been painted since 2007: duller than the map's old orange)
      const TAU = Math.PI * 2, deg = t => 90 - t * 180 / Math.PI, oct = (r, y) => b.circ(0, y, 0, r, 8, Math.PI / 8), ring8 = (mat, r0, y0, r1, y1, o) => b.loft(mat, [oct(r0, y0), oct(r1, y1)], Object.assign({ flat: true }, o));
      // (a dish of water at the foot of the open side: the map draws the real lagoon now, with the coast (js/map3d/coast.js FORMAL), and the dish floated over it. Without the coast, ?m3d-coast=off, there is no lagoon, and the dish is its water as before)
      if (!SFFIX || /[?&]m3d-coast=off(?:&|$)/.test(location.search)) { b.loft(OS, [b.circ(11, -4, 0, 16.4, 28, 0, 50), b.circ(11, 1.1, 0, 16.4, 28, 0, 50)]); b.loft('lagoon', [b.circ(11, 1.1, 0, 15.2, 28, 0, 48.4), b.circ(11, 1.5, 0, 15.2, 28, 0, 48.4)]); }
      // the rotunda: eight heavy piers on two steps, a tall arch in each side between them, all open to the middle
      yield* b.placed(-7, 0, 0, 0, 1, function* () {
      ring8(OS, 23.4, -15, 23.4, 1.7); ring8(SD, 22.2, 1.7, 22.2, 2.7);
      for (let i = 0; i < 8; i++) {
        const p = (i + 0.5) / 8 * TAU, a = i / 8 * TAU;
        b.place(0, 0, 0, deg(p), 1, () => { // a pier, and in front of it two columns under a block of their own, a figure on top
          b.box(OC, 0, 2.7, 15.8, 6, 5, 22.4); b.box(OS, 0, 6, 18.3, 1.5, 0.3, 14);
          for (const s of [-1, 1]) column(b, s * 1.95, 20.1, 2.7, 25, 0.98, SD, SD);
          b.box(SD, 0, 25, 19.5, 6.9, 4.2, 1.8); b.box(OC, 0, 26.8, 19.3, 6, 3.2, 1.2); b.frustum(SD, 0, 28, 19.9, 1.8, 1.4, 0.9, 0.9, 4);
        });
        yield* b.placed(0, 0, 0, deg(a), 1, function* () { // an arch, its moulding, the frieze panel over it
          archHead(b, OC, 0, 16.6, 25.1, 16.2, 9.6, 3.4, 10);
          yield; for (let k = 0; k < 8; k++) { const q = k / 8 * Math.PI, u = (k + 1) / 8 * Math.PI; b.beam(SD, [Math.cos(q) * 5.1, 16.6 + Math.sin(q) * 5.1, 17.9], [Math.cos(u) * 5.1, 16.6 + Math.sin(u) * 5.1, 17.9], 0.7, 0.9, { cap: false, cap0: false }); }
          b.box(OS, 0, 27.6, 17.75, 9.2, 0.5, 3.4); for (const x of [-3, -1, 1, 3]) b.box(SD, x, 27.9, 17.95, 0.9, 0.5, 2.6);
        });
      }
      ring8(OS, 18.6, 24.6, 18.6, 25.1, { cap0: true });
      ring8(SD, 19.9, 25, 19.9, 26.6); ring8(OC, 19.1, 26.6, 19.1, 31.6); ring8(SD, 20.2, 31.6, 21.4, 33); ring8(OC, 18.9, 33, 18.6, 36);
      // the dome: a stepped foot, then a shallow burnt-orange cap
      b.lathe(SD, 0, 0, [[18.5, 36], [18.5, 36.9]], 24); b.lathe(DM, 0, 0, [[17.8, 36.9], [17.8, 38], [16.9, 38], [15.9, 41], [13.2, 44.3], [9, 47], [4.4, 48.6], [0, 49.2]], 24, { cap: false });
      });
      // the colonnade: a curved walk of two rows of tall columns; at each group of four a big planter box stands on the entablature
      const CX = SFFIX ? 14 : 0, A0 = Math.PI * 0.645, A1 = Math.PI * 1.355, R0 = 55.6, R1 = 62, N = 7, arc = (y0, y1, r0, r1, a0 = A0 - 0.055, a1 = A1 + 0.055, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a0, a1, i / n), c = Math.cos(t), s = Math.sin(t); return [[c * r0 + CX, y0, s * r0 - 2], [c * r1 + CX, y0, s * r1 - 2], [c * r1 + CX, y1, s * r1 - 2], [c * r0 + CX, y1, s * r0 - 2]]; });   // (CX: 14 m nearer the rotunda, as it is in life, clear of the hall behind it)
      b.loft(OS, arc(-15, 1.6, 53.4, 64.2), { flat: true, cap0: true });
      yield; b.loft(SD, arc(18, 19.2, 53.9, 63.7), { flat: true, cap0: true }); b.loft(OC, arc(19.2, 21.6, 54.4, 63.2), { flat: true, cap0: true }); b.loft(SD, arc(21.6, 22.6, 53.4, 64.2), { flat: true, cap0: true });
      for (let i = 0; i < N; i++) {
        const t = lerp(A0, A1, i / (N - 1));
        yield* b.placed(CX, 0, -2, deg(t), 1, function* () {
          for (const x of [-2.1, 2.1]) for (const r of [R0, R1]) column(b, x, r, 1.6, 18, 1.15, OC, SD, 7);
          yield; b.box(OC, 0, 22.6, 58.8, 6.6, 7.4, 4.6); b.box(SD, 0, 27.2, 58.8, 7.6, 8.4, 0.9); for (const z of [55, 62.6]) b.box(OS, 0, 23.4, z, 4.4, 0.4, 3);
          for (const x of [-3.2, 3.2]) for (const z of [55.2, 62.4]) b.frustum(SD, x, 22.6, z, 1.5, 1.5, 0.9, 0.9, 4);
        });
        if (i < N - 1) for (const k of [1, 2]) { const u = lerp(t, lerp(A0, A1, (i + 1) / (N - 1)), k === 1 ? 0.39 : 0.61); b.place(CX, 0, -2, deg(u), 1, () => { for (const r of [R0, R1]) column(b, 0, r, 1.6, 18, 1.15, OC, SD, 7); }); }
      }
    },
    // Sphere, 112 m high and 157 m wide: a ball of light on a low round hall. Its skin is slow waves of colour, made up here (no picture and no
    // sign): each corner of the mesh takes one of the SPH_N colours of a ring that runs round into itself (sph0..: js/map3d/icons-lv2.js),
    // read from where the corner looks, so the waves run on with no seam and the colours melt into each other
    sphere(b) {
      const R = 78.5, cy = 112 - R, SPH_N = 48, NA = 64, NE = 34, e0 = -Math.asin((cy + 4) / R), C = b.X([0, cy, 0]), solid = [CELL / 2, CELL / 2];
      const dir = (i, j) => { const e = lerp(e0, Math.PI / 2, i / NE), a = j / NA * Math.PI * 2; return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; };
      const hue = ([x, y, z]) => { const t = 0.46 * y + 0.15 * Math.sin(2.1 * x + 1.2 * z + 0.6) + 0.07 * Math.sin(2.8 * z - 1.8 * y + 1.1 * x) + 0.36; return b.id('sph' + Math.floor((t - Math.floor(t)) * SPH_N)); };
      const at = Array.from({ length: NE + 1 }, (_, i) => Array.from({ length: NA + 1 }, (_, j) => { const d = dir(i, j), p = b.X([d[0] * R, cy + d[1] * R, d[2] * R]); return { p, n: norm(sub(p, C)), m: hue(d) }; }));
      const skin = (u, v, w) => { b.tri(0, u.p, v.p, w.p, u.n, v.n, w.n, solid, solid, solid, -0.5); b.mats(u.m, v.m, w.m); };
      for (let i = 0; i < NE; i++) for (let j = 0; j < NA; j++) { const p = at[i][j], q = at[i][j + 1], r = at[i + 1][j + 1], s = at[i + 1][j]; skin(p, s, q); if (i < NE - 1) skin(q, s, r); }
      // the hall round its foot: dark glass lit from inside, under a white roof edge
      b.cyl('glassDark', 0, -6, 0, 76, 76, 12, 40, { win: [48, 2], glow: 1.5 }); b.cyl('white', 0, 6, 0, 78, 78, 2.2, 40);
      b.light([0, cy, 0], 'sphere', 5);
    },
    // the Eiffel Tower at Paris Las Vegas, 165 m: four legs sweeping in to one shaft, two platforms
    eiffel(b) {
      const half = y => y < 35 ? lerp(31, 17, y / 35) : y < 70 ? lerp(17, 9.5, (y - 35) / 35) : lerp(9.5, 2.2, Math.pow((y - 70) / 80, 0.8));
      const ys = [-8, 12, 24, 35, 50, 62, 70];
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < ys.length - 1; i++) b.beam('bronze', [sx * half(ys[i]), ys[i], sz * half(ys[i])], [sx * half(ys[i + 1]), ys[i + 1], sz * half(ys[i + 1])], lerp(8, 5.5, i / 5), lerp(8, 5.5, i / 5));
      b.box('bronzeShade', 0, 33.5, 0, 42, 42, 4); b.box('bronzeShade', 0, 68.5, 0, 25, 25, 3.5);
      b.loft('bronze', [70, 90, 110, 130, 150].map(y => b.rect(0, y, 0, half(y) * 2 + 2.4, half(y) * 2 + 2.4)), { flat: true });
      b.box('bronzeShade', 0, 148, 0, 9, 9, 4); b.frustum('bronze', 0, 152, 0, 5, 5, 1, 1, 9); b.rod('bronze', [0, 161, 0], [0, 170, 0], 0.6, 0.3, 5);
      for (const y of [36, 71, 150]) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.light([sx * (half(y) + 3), y + 3, sz * (half(y) + 3)], 'gold', 1.6);
      b.light([0, 172, 0], 'gold', 2.4);
    },
    // the High Roller, 167 m: a thin rim, cables, 28 cabins, on a braced leg each side
    highroller(b) {
      const R = 79, cy = 88, n = 36, rim = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [0, cy + Math.sin(a) * R, Math.cos(a) * R]; });
      b.tube('wheel', rim, 2.6, 6);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, p = [0, cy + Math.sin(a) * R, Math.cos(a) * R]; b.beam('wheelShade', [0, cy, 0], p, 0.9); }
      for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * Math.PI * 2, y = cy + Math.sin(a) * (R + 5), z = Math.cos(a) * (R + 5); b.lathe('cabin', 0, z, [[0, y - 3.8], [3.5, y - 2.2], [4.1, y], [3.5, y + 2.2], [0, y + 3.8]], 6, { cap: false, lit: 0.7 }); }
      b.rod('wheelShade', [-9, cy, 0], [9, cy, 0], 5, 5, 10);
      for (const s of [-1, 1]) { b.beam('wheel', [s * 9, cy, 0], [s * 34, -10, 30], 4.5); b.beam('wheel', [s * 9, cy, 0], [s * 34, -10, -30], 4.5); }
      b.beam('wheel', [0, cy, 0], [58, -10, 0], 3.6);
      for (let i = 0; i < 28; i += 1) { const a = (i + 0.5) / 28 * Math.PI * 2; b.light([0, cy + Math.sin(a) * R, Math.cos(a) * R], i % 2 ? 'pink' : 'violet', 1.5); }
    },
    // the STRAT, 350 m: three concrete legs into one shaft, the pod, the mast
    strat(b) {
      for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 3; b.beam('white', [Math.cos(a) * 24, -20, Math.sin(a) * 24], [Math.cos(a) * 6, 96, Math.sin(a) * 6], 10, 10); }
      b.cyl('white', 0, 80, 0, 9.5, 8, 150, 10);
      b.lathe('white', 0, 0, [[8, 228], [15, 236], [26, 246], [29, 254]], 16, { cap: false });
      b.lathe('glassDark', 0, 0, [[29, 254], [29.5, 262], [26, 270]], 16, { cap: false, win: [30, 2], glow: 1.4 });
      b.lathe('white', 0, 0, [[26, 270], [16, 278], [7, 283], [4, 300]], 16, {});
      b.rod('red', [0, 300, 0], [0, 350, 0], 2, 0.8, 6);
      b.light([0, 352, 0], 'red', 2); b.light([0, 262, 0], 'gold', 5);
    },
    // Luxor, 107 m: the pyramid of dark bronze glass, ten bands of it between bronze ribs, a slanting sheen across each face, gold edges that
    // light up at night and the lamp room at the tip; on the east the way in, and the Sphinx lying before it, its head towards the Strip
    luxor(b) {
      const H = 107, S = 91.5, N = 10, half = y => S * (1 - y / H);
      b.frustum('stoneShade', 0, -20, 0, 196, 196, 194, 194, 21.2);
      for (let f = 0; f < 4; f++) b.place(0, 0, 0, f * 90, 1, () => {
        const P = (u, y) => [u * half(y), y, half(y)], cut = (y, k) => clamp((-52 + 0.55 * y + k) / half(y), -1, 1);   // (u: across the face, -1 to 1; cut: an edge of the sheen, k metres along, a straight line leaning with the height)
        for (let i = 0; i < N; i++) {
          const y0 = i * 10, y1 = y0 + 10, n = Math.round(half(y0) / 5), dark = i % 2 ? 'luxGlass1' : 'luxGlass0', row = i * 2 % 6;   // (row: never the window texture's one solid cell)
          for (const [m, l0, r0, l1, r1] of [[dark, -1, cut(y0, 0), -1, cut(y1, 0)], ['luxSheen', cut(y0, 0), cut(y0, 26), cut(y1, 0), cut(y1, 26)], [dark, cut(y0, 26), 1, cut(y1, 26), 1]])
            if (r0 - l0 > 1e-6) b.sheet(m, [P(l0, y0), P(r0, y0), P(r1, y1), P(l1, y1)], [[l0 * n, row], [r0 * n, row], [r1 * n, row + 2], [l1 * n, row + 2]], [0, 40, 400], 0, 0.55);
        }
      });
      for (let i = 1; i < N; i++) { const y = i * 10; b.frustum('luxRib', 0, y - 0.7, 0, half(y - 0.7) * 2 + 1.6, half(y - 0.7) * 2 + 1.6, half(y + 0.7) * 2 + 1.6, half(y + 0.7) * 2 + 1.6, 1.4); }
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.beam('luxEdge', [x * S, 0, z * S], [x * half(100), 100, z * half(100)], 4.4, 4.4, { lit: 0.8 });
      b.frustum('luxEdge', 0, 99, 0, half(99) * 2 + 3, half(99) * 2 + 3, 0.8, 0.8, 9, { lit: 1.1 });
      // the way in: a low hall out of the pyramid's foot, a dark door each side of the Sphinx
      b.box('sand', 91, -4, 0, 26, 58, 17); b.box('luxEdge', 91, 13, 0, 28, 60, 2, { lit: 0.35 }); for (const z of [-23, 23]) b.box('dark', 104, 1.2, z, 0.8, 8, 8.5);
      // the Sphinx: a plinth, the body and haunches, two long paws, the chest, and the head in its striped cloth of blue and gold
      b.box('stoneShade', 131, -20, 0, 60, 34, 22.5);
      const arch = (x, w, h) => Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [x, 2.4 + Math.pow(Math.sin(a), 0.6) * h, -Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.6) * w]; });
      b.loft('sand', [arch(103, 7, 11), arch(107, 10.5, 16), arch(118, 10, 16), arch(132, 9.5, 17.5), arch(143, 10, 21), arch(147, 8.5, 18)], { cap0: true });
      for (const s of [-1, 1]) {
        b.place(0, 0, s * 10.5, 0, 1, () => { b.loft('sand', [arch(104, 2.6, 7), arch(110, 4, 12), arch(118, 3.6, 10), arch(125, 2.4, 4.5)], { cap0: true }); });
        b.box('sand', 149, 2.4, s * 8.2, 19, 6.4, 5.6); b.box('sand', 159, 2.4, s * 8.2, 4, 7.4, 4.4);
      }
      for (let i = 0; i < 6; i++) { const y = 18 + i * 3.6, w = t => t < 17 ? lerp(25, 19, t / 17) : lerp(19, 14, (t - 17) / 5), d = 13; b.frustum(i % 2 ? 'luxCloth' : 'luxGold', 142.5, y, 0, d, w(i * 3.6), d, w(i * 3.6 + 3.6), 3.6); }
      b.box('luxGold', 143, 38.4, 0, 14.6, 16, 2); b.frustum('luxCloth', 142.5, 40.4, 0, 13, 14, 8, 9, 3.4);
      b.frustum('sand', 149, 23.5, 0, 5, 9, 6, 11.4, 15); b.box('sand', 152.6, 28.6, 0, 1.8, 2.4, 4.6); b.box('luxCloth', 151.4, 18.5, 0, 2.6, 3, 5.4);
      for (const s of [-1, 1]) b.box('dark', 152, 33, s * 3.1, 0.7, 2.6, 1.4);
      b.light([0, 109, 0], 'beam', 6);
    },
  };
  // where each icon stands: [id, lon, lat, enlargement, turn in degrees, label]. Positions are the app's (data/landmarks.js).
  const LM = Object.fromEntries((window.LANDMARKS || []).map(l => [l.id, l]));
  const at = (id, lon, lat) => LM[id] ? [LM[id].lon, LM[id].lat] : [lon, lat];
  const PLACED = [
    ['pyramid', ...at('pyramid', -122.4028, 37.7952), 2.5, 9, 'Transamerica Pyramid'],
    ['salesforce', ...at('salesforce', -122.3969, 37.7897), 2.5, 45, 'Salesforce Tower'],
    ['coit', ...at('coit', -122.4058, 37.8024), 5.2, 9, 'Coit Tower'],
    ['sutro', ...at('sutro', -122.4525, 37.7552), 2.6, 12, 'Sutro Tower'],
    ['ferry', ...at('ferry', -122.3937, 37.7955), 3.4, 126, 'Ferry Building'],   // (its long side along the Embarcadero, bearing 324, the clock tower to the city: OpenStreetMap)
    ['alcatraz', ...at('alcatraz', -122.423, 37.8267), 1.7, 50, 'Alcatraz'],
    ['ladies', -122.4329, 37.7763, 6.5, 9, 'Painted Ladies'],
    ['palace', ...at('palace', -122.4487, 37.802), 5.5, 9, 'Palace of Fine Arts'],   // (the open side east to the lagoon, the colonnade behind it to the west)
    ['sphere', ...at('sphere', -115.1621, 36.1212), 2.6, 0, 'Sphere'],
    ['eiffel', ...at('eiffel', -115.1722, 36.1125), 4.2, 0, 'Eiffel Tower'],
    ['highroller', ...at('highroller', -115.1681, 36.1176), 3.8, 0, 'High Roller'],
    ['strat', ...at('strat', -115.1556, 36.1475), 2.6, 0, 'The STRAT'],
    ['luxor', ...at('luxor', -115.1761, 36.0955), 3.0, 0, 'Luxor'],
  ];
  // more landmarks, from the files loaded after this one (js/map3d/icons-*.js): each pushes { id, lon, lat, ex, ry, label, build(b),
  // mats: { name: [paper colour, night colour] } } onto window.M3D.extra; taken up once, before the icons or the skylines are made
  let adopted = false;
  function adopt() { if (adopted) return; adopted = true; (window.M3D.extra || []).forEach(e => { if (!e || ICONS[e.id] || typeof e.build !== 'function') return; ICONS[e.id] = e.build; PLACED.push([e.id, e.lon, e.lat, e.ex, e.ry || 0, e.label, !!e.flat, e.core || 0]); }); }   // (flat: a park, not a tower: it keeps its size on the map and is named by its width. core: how far the landmark itself reaches from its point, in its own units, where part of the model lies well beyond it)
  // ground(x, z): the ground there. near(x, z, x0, z0): the ground at (x, z) where it is the same place's top as at (x0, z0), else
  // null. A model stands on the ground at its own point; on a slope the uphill side of its base is in the hill, as a real
  // building's is, and where the ground under its plan falls away further than its base reaches down (what it has built below
  // its own ground level), it is set down until the base still meets the lowest of it
  // (LV5, the Strip's lamps, ?m3d-lvfix5=old as before: each of the street's own lamps, till now a glow over the sidewalk with nothing under it, stands on a thin dark post; the one glow over the bare ground by T-Mobile Arena, where the map's data has nothing, is taken out)
  const LV5 = typeof location === 'undefined' || !/[?&]m3d-(?:vegas|lvedge|lvfix[345])=old(?:&|$)/.test(location.search);
  // for the models' own files: a model's build may be a generator, which leaves off (yield) every few milliseconds of its work: a phone makes the model over as many frames. steps(r): what a build gave back, gone through if it is one; each(list, n, fn):
  // list.forEach(fn), leaving off after every n
  Object.assign(window.M3D, { steps: function* (r) { if (r && r.next) return yield* r; return r; }, each: function* (list, n, fn) { for (let i = 0; i < list.length; i++) { fn(list[i], i); if (i % n === n - 1) yield; } } });
  class Posts extends Builder { light(p, kind, size) { super.light(p, kind, size); if (LV5 && kind === 'gold') this.rod('lvDark', [p[0], p[1] - 0.079, p[2]], [p[0], p[1], p[2]], 0.0034, 0.0022, 3, { cap: false, cap0: false }); } }
  // one model, a piece at a time (a generator: it leaves off, yield, now and then, as often as its build does and as its numbers are written out). Its build may be a plain function, made in one go, or a generator
  function* making([id, , , ex, ry]) {
    const lv = (window.M3D.lvOver || {})[id], lm = (window.M3D.lmOver || {})[id];   // (lvOver: the Strip's own newer models of these, js/map3d/icons-lv2.js; lmOver: San Francisco's, js/map3d/icons-lm5.js: { build, ry }, each at the point and the ex of the one before it, turned its own way)
    const make = function* (fn, turn = ry) { const b = new Builder(); b.push(b.frame(0, 0, 0, turn, ex * K)); yield* window.M3D.steps(fn(b)); b.pop(); yield; const o = yield* b.finishing(); if (LV5 && id === 'tmobile') o.lights = o.lights.filter(l => l.kind !== 'gold'); return o; };
    if (lv || lm) try { return yield* lv ? make(lv) : make(lm.build, lm.ry); } catch (e) { console.warn('3D map, the newer ' + id + ' left out for the one before: ' + (e && e.message || e)); delete (window.M3D.lmSmall || {})[id]; }
    return yield* make(ICONS[id]);
  }
  // a model still to be made: nothing of it yet but the space it will take up (box: west, foot, north, east, top, south, from its point, in map units)
  const standin = box => { const g = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['glow', 1], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(0), w)); g.boundingBox = new THREE.Box3(new THREE.Vector3(...box.slice(0, 3)), new THREE.Vector3(...box.slice(3))); g.boundingSphere = new THREE.Sphere(); g.boundingBox.getBoundingSphere(g.boundingSphere); return { geometry: g, mat: new Uint8Array(0), shade: new Float32Array(0), names: [], lights: [], tris: 0 }; };
  // (key: the id it has here, which one or two are renamed from once made: icons-sf.js ladies) known: what is known of the models before they are made (js/map3d/lmfacts.js), by that id: such a one is a stand-in, to be made later (its make: making, above). null: every model is made here, in one go
  function icons(ground, near, known) {
    adopt(); const T = window.M3D, tell = (k, id, v) => { if (v) (T[k] = T[k] || {})[id] = v; };
    return PLACED.map(P => {
      const [id, lon, lat, ex, , label, flat, core] = P, p = proj([lon, lat]), fact = known && known[id]; let out;
      if (fact) { out = Object.assign(standin(fact.box.map(Math.fround)), { fact }); tell('lmRows', id, fact.rows); tell('lmPlan', id, fact.plan); tell('lvR', id, fact.r); }   // (what the building of some models says of them, wanted before they are built)
      else try { out = allOf(making(P)); } catch (e) { console.warn('3D map, the landmark ' + id + ' left out: ' + (e && e.message || e)); return null; }   // (one model that fails is one landmark less, not the whole map)
      return Object.assign(out, { id, key: id, label, x: p[0], z: p[1], flat: !!flat, make: () => making(P), fit: o => fit(o, id, p, ex, core, ground, near) }, fit(out, id, p, ex, core, ground, near));
    }).filter(Boolean);
  }
  // how a model stands: the ground under it, its height and its reach (r: what keeps trees and houses clear of it, and its width on screen)
  function fit(out, id, p, ex, core, ground, near) {
    const bb = out.geometry.boundingBox;
    let y = ground(p[0], p[1]);
    if (near) { let low = y; for (const [fx, fz] of [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.max.x, bb.max.z], [bb.min.x, bb.max.z], [bb.min.x, 0], [bb.max.x, 0], [0, bb.min.z], [0, bb.max.z]]) { const g = near(p[0] + fx * 0.8, p[1] + fz * 0.8, p[0], p[1]); if (g != null && g < low) low = g; } y = Math.min(y, low + Math.max(0, -bb.min.y) * 0.85); }
    const far = Math.max(bb.max.x, bb.max.z, -bb.min.x, -bb.min.z);
    return { y, h: bb.max.y, r: (window.M3D.lvR || {})[id] || (core ? Math.min(far, core * ex * K) : far) };
  }

  // ---------- a generic skyline and the Strip's resorts ----------
  // Deliberate, not a scatter of boxes: fewer and cleaner masses in the palette's off-whites, laid out on the street grid of
  // their district, lower towards the edge of the cluster, a few with stepped tops (setbacks) and a slim crown, a faint window
  // rhythm, and every filler well below the named towers (Salesforce 326 m, Transamerica 260 m), which stand clear of them.
  function tower(b, m, x, g, z, w, dp, h, ry, R, kind) {
    const fl = 0.1 * HS, rows = k => Math.max(2, Math.round(k / fl)), cols = k => Math.max(2, Math.round(k / 0.12)), base = g - 0.5;
    if (kind === 'stepped' && h > 1.3 * HS) { // two setbacks and a slim crown
      const h1 = h * 0.58, h2 = h * 0.26, h3 = h - h1 - h2;
      b.box(m, x, base, z, w, dp, 0.5 + h1, { ry, win: [cols(w), rows(h1)], ao: [0.62, 1] });
      b.box(m, x, g + h1, z, w * 0.78, dp * 0.78, h2, { ry, win: [cols(w * 0.78), rows(h2)], ao: [0.9, 1] });
      b.frustum(m, x, g + h1 + h2, z, w * 0.56, dp * 0.56, w * 0.4, dp * 0.4, h3, { ry, win: [cols(w * 0.56), rows(h3)], ao: [0.94, 1] });
    } else if (kind === 'podium' && h > 1.0 * HS) { // a wide low base and a slimmer shaft
      const pd = 0.34 * HS; b.box('bldg1', x, base, z, w * 1.25, dp * 1.25, 0.5 + pd, { ry, win: [cols(w * 1.25), 3], ao: [0.62, 1] });
      b.box(m, x, g + pd, z, w * 0.8, dp * 0.8, h - pd, { ry, win: [cols(w * 0.8), rows(h - pd)], ao: [0.86, 1] });
      b.box('roofTop', x, g + h, z, w * 0.44, dp * 0.44, 0.06 * HS, { ry });
    } else { // a clean prism with a thin roof plate
      b.box(m, x, base, z, w, dp, 0.5 + h, { ry, win: [cols(w), rows(h)], ao: [0.62, 1] });
      if (R() < 0.6) b.box('roofTop', x, g + h, z, w * 0.5, dp * 0.42, 0.05 * HS, { ry });
    }
  }
  // placeAt(x, z): the name of the place there, or null; vegas: the Strip's sections by place (data/subareas.js), or null; lms: the
  // landmarks as icons() made them, or none. Returns one mesh per place that carries anything ({ place, geometry, ... }), so each
  // can rise with its block.
  // real: the real buildings are drawn (js/map3d/real.js): no filler towers in San Francisco or Oakland, no made-up resorts on the Strip
  function city(placeAt, ground, vegas, lms, real) {
    adopt();
    const parts = {}, of = place => parts[place] || (parts[place] = new Builder()), stand = (place, g) => { const b = of(place); b.gs = (b.gs || 0) + g; b.gn = (b.gn || 0) + 1; return b; }, hung = id => !!(window.M3D.lmTown || {})[id], placed = PLACED.filter(p => !hung(p[0])).map(p => proj([p[1], p[2]])), K25 = 2.5 * K * HS, foot = [];   // (K25: the fillers drawn whole at the buildings' HX, plan and height, as they were at 2.5) // foot: [x, z, radius] of everything stood here, for the city fabric to keep clear of. hung: a model that hangs on the real buildings of a neighbourhood (M3D.lmTown): without those it is not drawn, and nothing here keeps clear of it
    // a filler (a circle of radius r at x, z) stands clear of what each landmark has built: its plan box, at its own size, grown by 1.3
    const built = (lms || []).filter(l => !hung(l.id)).map(l => { const b = l.geometry.boundingBox; return [l.x + b.min.x * 1.3, l.z + b.min.z * 1.3, l.x + b.max.x * 1.3, l.z + b.max.z * 1.3]; });
    const onLm = (x, z, r) => built.some(b => Math.hypot(x - Math.min(b[2], Math.max(b[0], x)), z - Math.min(b[3], Math.max(b[1], z))) < r);
    const clusters = [
      { c: [-122.3990, 37.7918], r: 6.4, n: 40, hi: 205, lo: 42, ok: ['Financial District', 'South of Market', 'Downtown/Civic Center', 'Chinatown'], seed: 7, grid: 9, soma: 45, real: true },
      { c: [-122.2712, 37.8050], r: 4.4, n: 10, hi: 95, lo: 32, ok: ['Oakland'], seed: 11, grid: 26, real: true },
      { c: [-121.8890, 37.3335], r: 4.4, n: 9, hi: 80, lo: 30, ok: ['San Jose'], seed: 19, grid: 30 },
    ];
    const mats = ['bldg0', 'bldg0', 'bldg1', 'bldg2', 'bldg3'];
    for (const cl of clusters) {
      if (real && cl.real) continue;
      const R = rng(cl.seed), c = proj(cl.c), got = []; let tries = 0;
      while (got.length < cl.n && tries++ < 5000) {
        const a = R() * Math.PI * 2, d = Math.pow(R(), 0.9) * cl.r, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d * 0.85;
        const t = placeAt(x, z); if (!t || !cl.ok.includes(t)) continue;
        const fall = 1 - d / cl.r, h = (cl.lo + (cl.hi - cl.lo) * Math.pow(fall, 0.95) * (0.45 + 0.55 * R())) * K25;
        const w = (19 + R() * 11 + Math.min(8, h / HS * 2.5)) * K25, dp = w * (0.75 + R() * 0.35), r = Math.max(w, dp) * 0.62;
        if (got.some(g => Math.hypot(g[0] - x, g[1] - z) < g[2] + r + 0.06) || placed.some(g => Math.hypot(g[0] - x, g[1] - z) < 1.25 + r) || onLm(x, z, r)) continue;
        if ([[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].some(([dx, dz]) => placeAt(x + dx, z + dz) !== t)) continue; // clear of the block's edge
        got.push([x, z, r]); foot.push([x, z, r + 0.12]);
        const ry = (cl.soma && t === 'South of Market' ? cl.soma : cl.grid), kind = h > 2.2 * HS && R() < 0.4 ? 'stepped' : h > 1.4 * HS && R() < 0.35 ? 'podium' : 'prism';
        let g = ground(x, z); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (placeAt(x + p * w * 0.45, z + q * dp * 0.45) === t) g = Math.min(g, ground(x + p * w * 0.45, z + q * dp * 0.45)); // on a slope it stands on the lowest ground under it (its base is half a unit deeper still)
        tower(stand(t, g), mats[Math.floor(R() * mats.length)], x, g, z, w, dp, h, ry, R, kind);
      }
    }
    // the Strip: one tower on a podium for each resort (data/subareas_vegas.json): slabs, curved pairs and stepped tops in
    // white, cream and champagne glass
    if (vegas && !real) {
      const skip = ['The STRAT', 'Luxor', 'Sphere', 'Paris', 'The LINQ', 'LINQ'];
      Object.keys(vegas).forEach(place => vegas[place].forEach(s => {
        const p = proj([s.lon, s.lat]), R = rng(hash(s.name)), w = 0.95 + R() * 0.6; // the podium is w * 1.1 by w * 0.8: a circle of 0.68 w round it
        if (skip.some(k => s.name.indexOf(k) >= 0) || placed.some(g => Math.hypot(g[0] - p[0], g[1] - p[1]) < 1.5) || onLm(p[0], p[1], w * 0.68)) return;
        foot.push([p[0], p[1], 1.25]);
        const g = ground(p[0], p[1]), b = stand(place, g), dp = 0.26 + R() * 0.08, h = (1.3 + R() * 1.7) * HS, ry = [0, 90, 28, -28, 60][Math.floor(R() * 5)], m = 'resort' + Math.floor(R() * 5);
        const pd = 0.16 * HS, rf = 0.05 * HS; b.box('podium', p[0], g - 0.6, p[1], w * 1.1, w * 0.8, 0.6 + pd, { ry, ao: [0.7, 1] });   // (its podium, roof plates and storeys as tower()'s, HS)
        const cs = Math.cos(ry * Math.PI / 180), sn = Math.sin(ry * Math.PI / 180), rows = k => Math.round(k / (0.1 * HS)), win = (ww, hh) => [Math.round(ww / 0.12), rows(hh)];
        if (R() < 0.45) { for (const k of [-1, 1]) { const hh = h * (k > 0 ? 1 : 0.86); b.box(m, p[0] + cs * 0.22 * k, g + pd, p[1] - sn * 0.22 * k, w * 0.62, dp, hh, { ry: ry + k * 22, win: win(w * 0.62, hh), ao: [0.85, 1] }); b.box('roofTop', p[0] + cs * 0.22 * k, g + pd + hh, p[1] - sn * 0.22 * k, w * 0.5, dp * 0.6, 0.05, { ry: ry + k * 22 }); } }
        else { const h1 = h * 0.82; b.box(m, p[0], g + pd, p[1], w, dp, h1, { ry, win: win(w, h1), ao: [0.85, 1] }); b.box(m, p[0], g + pd + h1, p[1], w * 0.62, dp * 0.8, h - h1, { ry, win: win(w * 0.62, h - h1), ao: [0.95, 1] }); }
      }));
    }
    const blvd = [[-115.15383, 36.1505], [-115.15497, 36.1475], [-115.15682, 36.1445], [-115.15878, 36.1415], [-115.16075, 36.1385], [-115.16271, 36.1355], [-115.16467, 36.1325], [-115.16664, 36.1295], [-115.16862, 36.1265], [-115.1705, 36.1235], [-115.17193, 36.1205], [-115.17265, 36.1175], [-115.17287, 36.1145], [-115.17294, 36.1115], [-115.17298, 36.1085], [-115.17297, 36.1055], [-115.17296, 36.1025], [-115.17293, 36.0995], [-115.17291, 36.0965], [-115.17289, 36.0935], [-115.17287, 36.0905], [-115.17285, 36.0875], [-115.17281, 36.0845], [-115.17275, 36.0815], [-115.17273, 36.0795]].map(proj); // js/map.js ROADS
    const strip = blvd.map((p, i) => { const a = blvd[Math.max(0, i - 1)], c = blvd[Math.min(blvd.length - 1, i + 1)], d = [c[0] - a[0], c[1] - a[1]], l = Math.hypot(d[0], d[1]), n = [-d[1] / l * 0.14, d[0] / l * 0.14], y = ground(p[0], p[1]); return [[p[0] - n[0], y - 0.05, p[1] - n[1]], [p[0] + n[0], y - 0.05, p[1] + n[1]], [p[0] + n[0], y + 0.035, p[1] + n[1]], [p[0] - n[0], y + 0.035, p[1] - n[1]]]; });
    let street = null; if (window.M3D.lvRoad) { const n0 = foot.length; try { street = window.M3D.lvRoad(Posts, placeAt, ground, foot); } catch (e) { foot.length = n0; console.warn('3D map, the Strip\'s street left out, its older slab in its place: ' + (e && e.message || e)); } }
    if (street) { blvd.forEach((p, i) => { if (i) for (let t = 0; t < 1; t += 0.2) foot.push([blvd[i - 1][0] + (p[0] - blvd[i - 1][0]) * t, blvd[i - 1][1] + (p[1] - blvd[i - 1][1]) * t, 0.3]); });   // (the Strip as a street: js/map3d/icons-lv2.js; ?m3d-vegas=old the white slab below)
      const out = Object.keys(parts).map(place => Object.assign(parts[place].finish(), { place, g0: parts[place].gn ? parts[place].gs / parts[place].gn : null })).concat(street); out.foot = foot; out.strip = blvd; out.walks = street.walks || []; return out; }
    // the boulevard, cut where it passes from one place to the next
    const on = blvd.map(p => placeAt(p[0], p[1]) || ''); let i0 = 0;
    for (let i = 1; i <= blvd.length; i++) if (i === blvd.length || on[i] !== on[i0]) { const run = strip.slice(i0, Math.min(blvd.length, i + 1)); if (run.length > 1) of(on[i0]).loft('boulevard', run, { flat: true, cap0: true }); i0 = i; }
    blvd.forEach((p, i) => of(on[i]).light([p[0], ground(p[0], p[1]) + 0.12, p[1]], 'gold', 1.1));
    blvd.forEach((p, i) => { if (i) for (let t = 0; t < 1; t += 0.2) foot.push([blvd[i - 1][0] + (p[0] - blvd[i - 1][0]) * t, blvd[i - 1][1] + (p[1] - blvd[i - 1][1]) * t, 0.3]); });
    const out = Object.keys(parts).map(place => Object.assign(parts[place].finish(), { place, g0: parts[place].gn ? parts[place].gs / parts[place].gn : null })); out.foot = foot; out.strip = blvd; return out; // g0: the ground its towers stand on, about (its heights stretch from there)
  }

  // ---------- the flag and the bookmark (unit size: about one unit tall; scaled on the map to hold their size on screen) ----------
  function flag() {
    const b = new Builder();
    b.cyl('pole', 0, -0.05, 0, 0.022, 0.016, 1.1, 6); b.lathe('pole', 0, 0, [[0, 1.02], [0.035, 1.05], [0, 1.085]], 6, { cap: false });
    b.cyl('poleBase', 0, -0.02, 0, 0.09, 0.06, 0.05, 10);
    // a pennant with a soft wave, two faces
    const n = 7, rows = []; for (let i = 0; i <= n; i++) { const t = i / n, x = 0.02 + t * 0.56, wz = Math.sin(t * Math.PI * 1.7) * 0.035 * t, half = 0.17 * (1 - t * 0.9); rows.push([[x, 0.84 - half, wz - 0.006], [x, 0.84 + half, wz - 0.006], [x, 0.84 + half, wz + 0.006], [x, 0.84 - half, wz + 0.006]]); }
    b.loft('flag', rows, { flat: true, cap0: true });
    return b.finish();
  }
  // want to go: a bookmark, the ribbon with its notch, on a short pole (the app's flat mark, stood up)
  function bookmark() {
    const b = new Builder();
    b.cyl('pole', 0, -0.05, 0, 0.02, 0.016, 0.5, 6); b.cyl('poleBase', 0, -0.02, 0, 0.08, 0.055, 0.045, 10);
    const w = 0.2, y0 = 0.42, y1 = 1.02, t = 0.022, half = (x0, x1, yn0, yn1) => b.loft('ribbon', [[[x0, yn0, -t], [x0, y1, -t], [x0, y1, t], [x0, yn0, t]], [[x1, yn1, -t], [x1, y1, -t], [x1, y1, t], [x1, yn1, t]]], { flat: true, cap0: true });
    half(-w, 0, y0, y0 + 0.17); half(0, w, y0 + 0.17, y0);
    return b.finish();
  }

  window.M3D.models = { Builder, bridges, icons, standin, city, flag, bookmark, PLACED };
})();

// What the page lets go of. three.js keeps every vertex and index array in the page after it has sent it to the graphics card, which holds it from then on; on a phone that is as much memory again,
// for lists nobody reads. make(THREE, renderer) gives let(geometry, how), called once for a mesh that is made and stays as it is: some time after its arrays were sent, each is packed by a
// worker (about a tenth of its size) and the page's own copy is let go. The packed copy is only for a lost context: the browser may take the graphics card's memory away at any time, and the
// map must send everything again. An array is still there for whoever asks for it (attribute.array): read back from the graphics card, exact to the bit, and let go again after REST ms.
// how.weld: an object whose geometry is asked for its triangles while the map is used (a landmark's, by what is built round it): its points are kept, each once, with a list of which makes which
// corner, and stand in for its geometry; the full array is made again from those. how.table: names of others kept in the same way, for whoever reads them later at a moment when nothing may wait
// for the graphics card. how.ahead: a list to be worked out from them before they go (below). how.skip: names of the attributes that are written again and again: kept. how.only: just these. how.wait: not before this says so, or LAST ms (what it waits for may never come: then it is read back).
// Without a worker or the browser's own packer (CompressionStream, Safari 16.4) nothing is let go. js/map3d.js PH decides whether it is used at all (?m3d-phone=old: not)
(function () {
  'use strict';
  // (the worker: one job at a time, in the order asked)
  function work(self) {
    const kept = new Map(); let last = Promise.resolve();
    const through = (S, b) => { const w = S.writable.getWriter(); w.write(new Uint8Array(b)).catch(() => {}); w.close().catch(() => {}); return new Response(S.readable).arrayBuffer(); };
    const free = b => { try { if (b.transfer) b.transfer(0); } catch (e) {} };   // (what came is let go at once, not at the next collection)
    // (a list of points' numbers is laid out by its bytes first, all the lowest, then all the next: a sixth of the size it packs to as it is. No gain for the others)
    const planes = (b, z, back) => { const A = new Uint8Array(b), B = new Uint8Array(A.length); let o = 0; for (let k = 0; k < z; k++) for (let i = k; i < A.length; i += z) if (back) B[i] = A[o++]; else B[o++] = A[i]; return B.buffer; };
    // (each different point, or whatever w numbers make up, once, in the order they come, and the list of which one stands at each place: equal to the bit)
    const weld = (b, w) => { const A = new Uint32Array(b), n = A.length / w, I = new Uint32Array(n), P = new Uint32Array(A.length); let size = 1024; while (size < n * 2) size *= 2; const T = new Int32Array(size).fill(-1); let m = 0;
      for (let i = 0; i < n; i++) { const at = i * w; let h = 0; for (let k = 0; k < w; k++) h = Math.imul(h ^ A[at + k], 73856093) ^ (h >>> 13); h = (h ^ (h >>> 15)) & (size - 1); let k; for (; (k = T[h]) >= 0; h = (h + 1) & (size - 1)) { let e = 0; while (e < w && P[k * w + e] === A[at + e]) e++; if (e === w) break; } if (k < 0) { k = T[h] = m++; for (let e = 0; e < w; e++) P[k * w + e] = A[at + e]; } I[i] = k; }
      const z = m <= 256 ? 1 : m <= 65536 ? 2 : 4; return { P: P.slice(0, m * w).buffer, I: (z === 1 ? Uint8Array.from(I) : z === 2 ? Uint16Array.from(I) : I).buffer, z }; };
    const job = async d => {
      if (d.op === 'drop') { kept.delete(d.id); return; }
      if (d.op === 'put') { const p = await through(new CompressionStream('deflate-raw'), d.z ? planes(d.b, d.z) : d.b); free(d.b); kept.set(d.id, { p, z: d.z }); self.postMessage({ op: 'put', id: d.id, k: p.byteLength }); return; }
      if (d.op === 'weld') { const r = weld(d.b, d.w); free(d.b); self.postMessage(Object.assign({ op: 'weld', id: d.id, v: d.v }, r), [r.P, r.I]); return; }
      if (d.op === 'get') { for (const id of d.ids) { const e = kept.get(id); let b = e ? await through(new DecompressionStream('deflate-raw'), e.p) : null; if (b && e.z) b = planes(b, e.z, true); self.postMessage({ op: 'got', id, b }, b ? [b] : []); } self.postMessage({ op: 'all', n: d.n }); }
    };
    self.onmessage = e => { const d = e.data; last = last.then(() => job(d)).catch(err => self.postMessage({ op: 'fail', id: d.id, say: String(err) })); };
  }
  const BIG = 4096, REST = 1500, TURN = 200, STEP = 60, SLOW = 2000, LAST = 20000, WAIT = 6;
  // While the map opens (SOON ms from here) it makes shapes faster than they were let go at that pace: six seconds in, the page held 130 MB that the graphics card had too, and that was the height of the opening. So for that long an array goes after
  // REST0 ms, and the turns come every STEP0 ms, each as small as ever; not while the worker still has more than PEND bytes to pack (they are in the same page). One that was asked for again rests as long as before. ?m3d-letgo=old: the one pace throughout
  const SOON = 45000, REST0 = 400, STEP0 = 16, PEND = 8e6, EVEN = typeof location !== 'undefined' && /[?&]m3d-letgo=old(?:&|$)/.test(location.search);
  function make(THREE, renderer, o = {}) {
    if (!(window.WeakRef && window.FinalizationRegistry && window.CompressionStream && window.DecompressionStream && window.Worker && renderer.capabilities.isWebGL2)) return null;
    let W = null; try { const u = URL.createObjectURL(new Blob(['(' + work + ')(self)'], { type: 'text/javascript' })); W = new Worker(u); URL.revokeObjectURL(u); } catch (e) { return null; }
    const gl = renderer.getContext(), slots = new WeakMap(), all = new Map(), S = { on: false, gone: false, back: 0, backBytes: 0, backMs: 0, backBy: {}, lost: 0, packed: 0, lose: 0 }, sizes = new Map(); let Q = [], tm = 0, gap = TURN, n = 0, wait = null, late = 0, left = 0, dead = false, pend = 0; const born = performance.now(), sentTo = [];   // (pend, sentTo: the bytes the worker has yet to pack, in the order sent: it answers in that order, once for each)
    const post = (d, t) => { if (d.op === 'put' || d.op === 'weld') { sentTo.push(d.b.byteLength); pend += d.b.byteLength; } W.postMessage(d, t || []); }, stop = say => { if (dead) return; dead = true; S.on = false; Q = []; if (say) console.warn('3D map: the page keeps its arrays: ' + say); try { W.terminate(); } catch (e) {} if (wait) answer(false); };
    // (stop: what was let go stays so, and is read back one by one by whoever asks: all of it in one go would be the very peak this is here to avoid. A context lost after that cannot be made good: regain says so)
    const answer = ok => { const f = wait; wait = null; clearTimeout(late); f(ok); };
    const forget = new FinalizationRegistry(id => { all.delete(id); S.packed -= sizes.get(id) || 0; sizes.delete(id); if (!dead) post({ op: 'drop', id }); });
    W.onerror = e => stop(e && e.message || 'its worker failed');
    W.onmessage = e => { const d = e.data, r = d.id && all.get(d.id), a = r && r.deref(), s = a && slots.get(a); if (d.op === 'put' || d.op === 'weld') pend -= sentTo.shift() || 0;
      if (d.op === 'put') { if (!d.id) { S.on = true; arm(); } else if (s) { S.packed += d.k - (sizes.get(d.id) || 0); sizes.set(d.id, d.k); } }
      else if (d.op === 'weld' && d.id < 0) { const q = made.get(-d.id); if (q) { q.P = new Uint32Array(d.P); q.I = new (d.z === 1 ? Uint8Array : d.z === 2 ? Uint16Array : Uint32Array)(d.I); } }
      else if (d.op === 'weld') { if (!s) return; s.asked = false; if (s.v() !== d.v || s.free) return void rest(s); s.P = new Uint32Array(d.P); s.I = new (d.z === 1 ? Uint8Array : d.z === 2 ? Uint16Array : Uint32Array)(d.I); s.pv = d.v; if (s.owner) { const P = new Float32Array(d.P), g = s.owner.geometry; if (!g.boundingBox && g.computeBoundingBox) g.computeBoundingBox(); if (!g.boundingSphere && g.computeBoundingSphere) g.computeBoundingSphere(); s.owner.geometry = { boundingBox: g.boundingBox, boundingSphere: g.boundingSphere, attributes: { position: { array: P, count: P.length / 3, getX: i => P[i * 3], getY: i => P[i * 3 + 1], getZ: i => P[i * 3 + 2] } }, index: { array: s.I } }; } rest(s); }
      else if (d.op === 'got') { left = WAIT; if (s && s.free && d.b) put(s, new s.T(d.b)); }
      else if (d.op === 'all') { if (wait && d.n === S.lose) answer(true); }
      else if (d.op === 'fail') stop(d.say); };
    post({ op: 'put', id: 0, b: new ArrayBuffer(16) });
    // s: what is known of one array: h its holder and k its name there (an attribute's array, a picture's data), v its version, up the version on the graphics card, pv the version packed, buf its buffer there; free: let go
    const note = (h, k, v, el, x) => { const A = h[k], s = Object.assign({ id: ++n, h, k, v, el, T: A.constructor, len: A.length, n: A.byteLength, up: -1, pv: -1, at: 0, buf: null, free: false, q: false }, x); slots.set(h, s); all.set(s.id, new WeakRef(h)); forget.register(h, s.id); return s; };
    const sent = s => { if (dead) return; if (!all.has(s.id)) all.set(s.id, new WeakRef(s.h)); s.up = s.v(); if (s.el) s.buf = gl.getParameter(s.el); rest(s); };
    // a geometry given back (dispose): nothing more is packed for it, and what was packed goes at once, not when the collector finds it; sent again after all, it begins anew
    const ends = new WeakSet(),   // (geometries listened to, and hows whose list ahead is placed)
       ended = g => { for (const k of Object.keys(g.attributes).concat('index')) { let a = k === 'index' ? g.index : g.attributes[k]; if (a && a.isInterleavedBufferAttribute) a = a.data; const s = a && slots.get(a); if (!s) continue; s.buf = null; s.up = s.pv = -1; s.asked = false; if (!all.delete(s.id)) continue; S.packed -= sizes.get(s.id) || 0; sizes.delete(s.id); if (!dead) post({ op: 'drop', id: s.id }); } made.delete(madeOf.get(g)); madeOf.delete(g); };   // (made: its list worked out ahead, which nobody will ask for now)
    const rest = s => { s.at = performance.now(); if (!s.q && !dead) { s.q = true; Q.push(s); } arm(); };
    const arm = () => { if (!tm && Q.length && S.on) tm = setTimeout(turn, gap); };
    // a turn: the arrays that have lain REST ms since they were sent or asked for, one or a few, to 1 MB while the map moves and 2 at rest (what is done here is a copy for the worker). The next one STEP ms on; where
    // there was nothing to do yet, later and later, to SLOW
    function turn() { tm = 0; if (dead || S.gone) return; if (o.wait && o.wait()) return arm(); const t = performance.now(), most = o.busy && o.busy() ? 1e6 : 2e6, soon = !EVEN && t - born < SOON; let by = 0, did = false; if (soon && pend > PEND) { gap = STEP; return arm(); } const left = [];
      for (const s of Q) { if (by >= most || t - s.at < (soon && !s.again ? REST0 : REST) || (s.wait && t - s.at < LAST && !s.wait())) { left.push(s); continue; } s.q = false; if (s.free || s.asked || s.up !== s.v() || (s.el && !s.buf)) continue;   // (written since, and not sent yet: it comes back here when it is)
        by += s.ahead ? s.n * 3 : s.pv === s.up ? 0 : s.n; did = true; go(s); }
      if (did && o.did) o.did('let go', performance.now() - t); Q = left; gap = did ? soon ? STEP0 : STEP : Math.min(soon ? TURN : SLOW, gap * 1.5); arm(); }
    function go(s) { const A = s.h[s.k]; if (!A || A.length !== s.len) return; if (s.ahead) before(s);
      if (s.pv !== s.up) { const b = A.slice().buffer; if (s.w) { s.asked = true; s.P = s.I = null; post({ op: 'weld', id: s.id, v: s.up, w: s.w, b }, [b]); return; } post({ op: 'put', id: s.id, b, z: s.el === gl.ELEMENT_ARRAY_BUFFER_BINDING ? s.T.BYTES_PER_ELEMENT : 0 }, [b]); s.pv = s.up; }
      s.free = true; const get = () => { const B = read(s); return B ? put(s, B) : new s.T(s.len); }; get.bytes = s.n;   // (bytes: for the tools that count what is held, without asking for the array)
      Object.defineProperty(s.h, s.k, { configurable: true, enumerable: true, get, set: v => { put(s, v); } }); }
    const put = (s, A) => { s.free = false; s.again = true; Object.defineProperty(s.h, s.k, { configurable: true, enumerable: true, writable: true, value: A }); rest(s); return A; };
    // a list written out from its points, each once, into B (one: of three numbers a point that one alone, 0 to 2)
    const spread = (s, B, one = -1) => { const P = s.P, I = s.I, w = s.w, n = I.length; if (w === 3 && one >= 0) for (let i = 0, j = one; i < n; i++, j += 3) B[j] = P[I[i] * 3 + one]; else if (w === 3) for (let i = 0, j = 0; i < n; i++, j += 3) { const q = I[i] * 3; B[j] = P[q]; B[j + 1] = P[q + 1]; B[j + 2] = P[q + 2]; } else if (w === 1) for (let i = 0; i < n; i++) B[i] = P[I[i]]; else if (w === 2) for (let i = 0, j = 0; i < n; i++, j += 2) { const q = I[i] * 2; B[j] = P[q]; B[j + 1] = P[q + 1]; } else for (let i = 0, j = 0; i < n; i++) for (let q = I[i] * w, e = q + w; q < e;) B[j++] = P[q++]; };
    // how.ahead: a list worked out from the geometry's own arrays, wanted later in one go for many geometries (js/map3d.js: the landmarks' light, the first night). Worked out here, one geometry a turn, just before its arrays go, and kept as
    // its different values, each once, and which stands where; ahead(g) writes it out, once: null if it is not there
    const made = new Map(), madeOf = new WeakMap(); let mades = 0; const before = s => { const f = s.ahead; s.ahead = null; const A = f(); if (!A || A.byteLength < BIG) return; const id = ++mades, b = A.slice().buffer; made.set(id, { P: null, I: null, w: s.aheadW, T: A.constructor, len: A.length }); madeOf.set(s.aheadG, id); post({ op: 'weld', id: -id, v: 0, w: s.aheadW, b }, [b]); };
    const spare = new Map();
    function read(s) { const A = new s.T(s.len); if (s.P) { spread(s, new Uint32Array(A.buffer)); return A; }
      if (S.gone || !s.buf || !gl.isBuffer(s.buf)) { if (!S.lost++) console.warn('3D map: an array let go was asked for and could not be read back: ' + s.name); return null; }   // (null: it stays let go, the packed copy still good: whoever asked gets zeros for now, and regain brings it back)
      const t = performance.now(); gl.bindBuffer(gl.COPY_READ_BUFFER, s.buf); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, A); gl.bindBuffer(gl.COPY_READ_BUFFER, null); S.back++; S.backBytes += s.n; const ms = performance.now() - t; S.backMs += ms; if (o.did) o.did('read back', ms); S.backBy[s.name] = (S.backBy[s.name] || 0) + 1; return A; }
    return {
      S, busy: () => !dead && S.on && Q.length > 0,
      let(g, how = {}) { if (dead || !g) return; if (how.weld && g.index) how = Object.assign({}, how, { weld: null });   // (weld makes the list of corners: none may be there already)
         if (g.addEventListener && !ends.has(g)) { ends.add(g); g.addEventListener('dispose', () => ended(g)); } for (const k of Object.keys(g.attributes).concat('index')) { let a = k === 'index' ? g.index : g.attributes[k]; if (!a || (how.skip && how.skip.includes(k)) || (how.only && !how.only.includes(k))) continue; if (a.isInterleavedBufferAttribute) a = a.data; if (slots.has(a) || !a.array || a.array.byteLength < BIG) continue;
        const s = note(a, 'array', () => a.version, k === 'index' ? gl.ELEMENT_ARRAY_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING, { name: (how.name || '') + ' ' + k, owner: k === 'position' && how.weld || null, w: (k === 'position' && how.weld) || (how.table && how.table.includes(k)) ? a.itemSize * a.array.BYTES_PER_ELEMENT / 4 : 0, wait: how.wait }); if (how.ahead && !ends.has(how)) { ends.add(how); Object.assign(s, { ahead: how.ahead, aheadW: how.aheadW, aheadG: g }); } a.onUploadCallback = () => sent(s); } },
      ahead(g) { const id = madeOf.get(g), q = id && made.get(id); if (!q) return null; made.delete(id); if (!q.P) return null; const A = new q.T(q.len); spread(q, new Uint32Array(A.buffer)); return A; },
      picture(t, name) { if (dead || slots.has(t.image) || !t.image.data || t.image.data.byteLength < BIG) return; const s = note(t.image, 'data', () => t.version, 0, { name }); t.onUpdate = () => sent(s); },
      // the array to be written whole: a new one where it was let go, not the old one read back
      fresh(a) { const s = slots.get(a); return s && s.free ? put(s, new s.T(s.len)) : a.array; },
      // the arrays of a geometry to be read once and at once, written out into the same room for one after another: nothing comes back to the page (js/map3d.js buildNight: all the landmarks in one go). one: { name: which } where of three numbers a point only that one is wanted: the others are then anything. Good until the next one is lent; lend(null): done, the room is let go
      lend(g, names, one = {}) { if (!g) return void spare.clear(); const at = {}; for (const k of names) { const a = g.attributes[k], s = a && slots.get(a); if (!(s && s.free && s.P)) { at[k] = a; continue; }
        let b = spare.get(k); if (!b || b.constructor !== s.T || b.length < s.len) { let m = s.len; for (const r of all.values()) { const h = r.deref(), q = h && slots.get(h); if (q && q.P && q.T === s.T && q.w === s.w) m = Math.max(m, q.len); } spare.set(k, b = new s.T(m)); }   // (as long as the longest needs)
        spread(s, new Uint32Array(b.buffer, 0, s.n / 4), one[k]); at[k] = { array: b }; } return { attributes: at, boundingBox: g.boundingBox }; },
      key: a => slots.has(a) ? a : a.array, size(a) { const s = slots.get(a); return s ? s.n : a.array ? a.array.byteLength : 0; }, holds(a) { const s = slots.get(a); return s && s.free ? 0 : s ? s.n : a.array ? a.array.byteLength : 0; },
      kept() { let k = 0; for (const r of all.values()) { const h = r.deref(), s = h && slots.get(h); if (s && s.P) k += s.P.byteLength + s.I.byteLength; } for (const q of made.values()) if (q.P) k += q.P.byteLength + q.I.byteLength; return { packed: S.packed, points: k }; },
      // the context: lost, nothing can be read back; restored, every array is unpacked before anything is drawn, then done(whether they all came)
      lose() { S.gone = true; S.lose++; wait = null; clearTimeout(late); if (tm) { clearTimeout(tm); tm = 0; } },
      regain(done) { const ids = []; for (const [id, r] of all) { const h = r.deref(), s = h && slots.get(h); if (!s) continue; s.buf = null; s.up = -1; if (s.free && !s.P) ids.push(id); } const end = ok => { S.gone = false; arm(); done(ok); }; if (!ids.length) return void end(true); if (dead) return void end(false); wait = end; post({ op: 'get', ids, n: S.lose });
        left = WAIT; const tick = () => { if (!--left) answer(false); else late = setTimeout(tick, 1000); }; late = setTimeout(tick, 1000); },   // (n: which loss it is for: one lost again meanwhile is not answered by the one before. A browser may end the worker without a word: WAIT seconds without an array from it, counted one by one so that a page asleep does not count them, and the answer is no)
      stop() { stop(''); },
    };
  }
  window.M3D.letGo = { make, work };
})();
