// Seven by Seven, the 3D map: the surface parking lots of the Las Vegas Strip. Asked for, with its data js/map3d/lotdata.js (from OpenStreetMap, made by tools/lots3d.js), only once the Las Vegas map is open
// (js/map3d.js ltAsk): nothing of it is loaded, made or drawn for the Bay Area.
// A lot is asphalt with a pale kerb, cut to its block and to what stands on it, and rows of painted stalls with cars in some of them. Two halves, as js/map3d/street.js has. make(env) decides what lies where, plain
// numbers with no THREE in them: plan() cuts the lots, a slice at a time; fill() gives a square's lamps and palms, which stand in street.js's meshes, after all that is on its streets, and parked() its cars, which have a mesh of their own there. gl(THREE, U) draws all that lies flat as one mesh:
// a few triangles a lot and two a row, the stalls' lines and, further off than street.js shows its cars, the cars too, as painted ones, by the shader from a small picture with a dot for each stall.
// ?m3d-lots=off: none of it; a: sparse cars, nothing else; b (the default): fuller lots, with lamps, islands at the rows' ends and palms on them.
// World frame: x = map x, z = map y (south), y = up; a unit is about 143 m.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land, S = M3D && M3D.street; if (!land || !S) return;
  const K = 1 / land.UNIT_M, HV = M3D.hx(), CS = S.CS, NS = S.NS, STALL = 2.75, UP = .006;   // (UP: how far the asphalt lies over the ground)
  const MODE = (m => m ? m[1] : 'b')(/[?&]m3d-lots=(off|a|b)(?:&|$)/.exec(location.search)), FULL = MODE === 'b';
  const CARS = FULL ? .60 : .24, G = 2.1 * K;     // the share of stalls with a car (more by the buildings' doors, and from lot to lot); the squares a hotel's model is read in (footing)
  const mix32 = (a, b, c) => { let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
  const nearRing = (r, x, z, d) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (segD(x, z, r[j], r[i]) < d) return true; return false; };
  const boxOf = r => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of r) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; }, meet = (a, b, d = 0) => a[0] < b[2] + d && a[2] > b[0] - d && a[1] < b[3] + d && a[3] > b[1] - d;

  // the lots of the data: [{ rings: [outer, hole, ...], box, deep: a stall's depth, rows: [[corner by the aisle, far end, stalls], ...] }], in map units; throws where the list is cut short or a number is off the map
  function read(D) {
    const s = atob(D.data), kx = 111320 * Math.cos(D.origin[1] * Math.PI / 180), out = []; let i = 0, px = 0, py = 0;
    const uv = () => { let v = 0, m = 1, b; do { if (i >= s.length) throw new Error('the list is cut short'); b = s.charCodeAt(i++); v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
    const at = () => { px += sv(); py += sv(); if (!(Math.abs(px) < 1e5 && Math.abs(py) < 1e5)) throw new Error('a point off the map'); return land.proj([D.origin[0] + px / 10 / kx, D.origin[1] + py / 10 / 111320]); }, many = m => { const n = uv(); if (n > m) throw new Error('a count too large'); return n; };
    while (i < s.length) { const rings = [], rows = []; for (let n = many(200); n > 0; n--) { const r = []; for (let m = many(2000); m > 0; m--) r.push(at()); rings.push(r); } const deep = many(100) / 10 * K; for (let n = many(2000); n > 0; n--) rows.push([at(), at(), many(400)]); out.push({ no: out.length, rings, box: boxOf(rings[0]), deep, rows }); }
    if (out.length !== D.count) throw new Error('the list is cut short'); return out;
  }

  // what is left of a set of rings (id 0) inside another (id 1) and outside all the others (id 2 and on), as pieces with two level sides: [xl0, xr0, y0, xl1, xr1, y1, ...]. E: [ax, ay, bx, by, id], each with ay < by. In bands
  // between the heights of all their corners and crossings no two edges cross, so each band is cut by going along it once; a piece whose two edges go on into the next band goes on with them. (e: 6 cm over the level ends, so that no hairline of ground shows between two pieces)
  function* cut(E, ids) {
    const Y = []; let y0 = Infinity, y1 = -Infinity; for (const e of E) if (!e[4]) { y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[3]); }
    E = E.filter(e => e[3] > y0 && e[1] < y1).sort((a, b) => a[1] - b[1]); for (let i = 0; i < E.length; i++) { const a = E[i]; Y.push(a[1], a[3]); if (!(i & 7)) yield; for (let j = i + 1; j < E.length && E[j][1] < a[3]; j++) { const b = E[j], ux = a[2] - a[0], uy = a[3] - a[1], vx = b[2] - b[0], vy = b[3] - b[1], d = ux * vy - uy * vx; if (Math.abs(d) < 1e-14) continue; const t = ((b[0] - a[0]) * vy - (b[1] - a[1]) * vx) / d, u = ((b[0] - a[0]) * uy - (b[1] - a[1]) * ux) / d; if (t > 0 && t < 1 && u > 0 && u < 1) Y.push(a[1] + uy * t); } }
    Y.sort((a, b) => a - b); const X = (e, y) => e[0] + (e[2] - e[0]) * (y - e[1]) / (e[3] - e[1]), out = [], inn = new Uint8Array(ids); let was = [], from = 0, p = Math.max(y0, Y[0]);
    for (const y of Y) { if (y <= p + 1e-6 || y > y1 + 1e-9) continue; const m = (p + y) / 2, act = []; while (from < E.length && E[from][3] <= p) from++; for (let i = from; i < E.length && E[i][1] < m; i++) if (E[i][3] > m) act.push([X(E[i], m), E[i]]); act.sort((a, b) => a[0] - b[0]);
      const is = []; inn.fill(0); let no = 0, l = null; for (const [, e] of act) { const k = e[4]; inn[k] ^= 1; if (k > 1) no += inn[k] ? 1 : -1; const ok = inn[0] && inn[1] && !no; if (ok && !l) l = e; else if (!ok && l) { const o = was.find(q => q.l === l && q.r === e); if (o) { o.y1 = y; is.push(o); } else is.push({ l, r: e, y0: p, y1: y }); l = null; } }
      for (const o of was) if (!is.includes(o)) out.push(o); was = is; p = y; yield; }
    const e = .06 * K; return out.concat(was).map(o => [X(o.l, o.y0), X(o.r, o.y0), o.y0, X(o.l, o.y1), X(o.r, o.y1), o.y1]).filter(q => (q[1] - q[0] + q[4] - q[3]) * (q[5] - q[2]) > .4 * K * K).map(q => [q[0], q[1], q[2] - e, q[3], q[4], q[5] + e]);
  }

  // a ring of footing's with its shallow notches filled, the smallest first, so that a lot ends at a bank or a wall along a line and not in teeth: a corner turned away from what is filled (on the left) goes, which only ever adds to it
  function fair(p) {
    for (;;) { let k = -1, m = 120 * K * K; const n = p.length; if (n < 4) return p; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], f = ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / 2; if (!(f > 0 && f < m) || segD(b[0], b[1], a, c) > 3 * G || p.some(q => q !== a && q !== b && q !== c && inRing([a, b, c], q[0], q[1]))) continue; m = f; k = i; }
      if (k < 0) return p; p.splice(k, 1); }
  }

  // the plan of what a hotel's model has on the ground in a box, as rings: its triangles up to 11 m high read into squares of G, and what shut(x, z, r) says (a highway, water), one more all round, their outline drawn straight again.
  // tris(box): js/map3d.js ltMake; a null from it is a stretch of triangles that are none of them there: a turn may end at it
  function* footing(box, tris, shut) {
    const x0 = box[0] - G * 4, z0 = box[1] - G * 4, w = Math.ceil((box[2] - x0) / G) + 5, h = Math.ceil((box[3] - z0) / G) + 5, A = new Uint8Array(w * h); let any = false, n = 0;
    for (const t of tris([x0, z0, x0 + w * G, z0 + h * G])) { if (!t || !(++n & 63)) yield; if (!t) continue; const [ax, az, bx, bz, cx, cz] = t, l = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)), s = Math.min(1500, Math.max(1, Math.ceil(l / G * 1.5)));
      for (let i = 0; i <= s; i++) { if ((i & 15) === 15) yield; for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, t = 1 - u - v, q = Math.floor((ax * t + bx * u + cx * v - x0) / G), r = Math.floor((az * t + bz * u + cz * v - z0) / G); if (q > 0 && r > 0 && q < w - 1 && r < h - 1) { A[r * w + q] = 1; any = true; } } } }
    for (let r = 1; r < h - 1; r += 4) { yield; for (let q = 1; q < w - 1; q += 4) if (shut(x0 + (q + 2) * G, z0 + (r + 2) * G, 2.9 * G)) for (let i = r; i < Math.min(r + 4, h - 1); i++) for (let j = q; j < Math.min(q + 4, w - 1); j++) if (shut(x0 + (j + .5) * G, z0 + (i + .5) * G, .71 * G)) { A[i * w + j] = 1; any = true; } }
    if (!any) return []; yield; const B = new Uint8Array(w * h); for (let r = 1; r < h - 1; r++) for (let q = 1; q < w - 1; q++) if (A[r * w + q]) for (const e of [0, 1, -1, w, -w]) B[r * w + q + e] = 1; yield; for (let q = 0; q < w; q++) B[q] = B[(h - 1) * w + q] = 0; for (let r = 0; r < h; r++) B[r * w] = B[r * w + w - 1] = 0;
    // (the sides of the squares between one that is filled and one that is not, each from corner to corner with the filled on its left, end to end; at a corner where two squares touch, on round the same one)
    const next = new Map(), put = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }, W = w + 1; for (let r = 1; r < h - 1; r++) for (let q = 1; q < w - 1; q++) if (B[r * w + q]) { const c = r * W + q; if (!B[r * w + q - w]) put(c + 1, c); if (!B[r * w + q + w]) put(c + W, c + W + 1); if (!B[r * w + q - 1]) put(c, c + W); if (!B[r * w + q + 1]) put(c + W + 1, c + 1); }
    const out = [], P = c => [x0 + (c % W) * G, z0 + Math.floor(c / W) * G]; for (const [a, l] of next) { yield; while (l.length) { const r = [a]; let c = l.pop(); while (c !== a) { r.push(c); c = next.get(c).pop(); } let p = r.map(P); if (p.length < 5) continue; let k = 0, m = -1; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > m) { m = d; k = i; } });
      const slim = (a, b) => { let w = 0, f = 0; for (let i = a + 1; i < b; i++) { const d = segD(p[i][0], p[i][1], p[a], p[b % p.length]); if (d > w) { w = d; f = i; } } return w > G * 1.05 ? slim(a, f).concat(slim(f, b)) : [p[a]]; }; p = fair(slim(0, k).concat(slim(k, p.length))); if (p.length > 2) out.push(p); } }
    return out;
  }

  // env: { tops: [[place, its flat top's pieces: [[outer, hole, ...] of [x, z], ...]], ...] of Las Vegas, hAt(i, x, z): its ground; built(box): the real buildings that stand in a box, a ring of [x, z] each; solid(x, z, r): one of them within r;
  // tris(box): the hotels' models' triangles there (footing); ways: the Strip's own streets with their sidewalks, lines of [x, z, half as wide] (js/map3d/icons-lv2.js); road(x, z, r): a highway there; wet(x, z, r): water }
  function make(data, env) {
    const lots = read(data), net = { ready: false, lots: 0, traps: 0, rows: 0, stalls: 0, cars: 0, lamps: 0, palms: 0, has, touches, plan, fill, parked, box, rings: lots.map(l => l.rings), flat: null, dots: null, debug: null }; let cells = new Map(), ground = [], made = cells, tY = 0;   // (cells, ground: as last planned, made: the squares of the plan being made)
    const late = () => performance.now() - tY > .5; function* rest() { yield; tY = performance.now(); } function* slow(g) { for (;;) { const r = g.next(); if (r.done) return r.value; if (late()) yield* rest(); } }
    // is a point on a lot as it is drawn, or within r of one: no tree of the made-up blocks stands there (js/map3d/fabric.js paved); touches: does one's box meet another
    function has(x, z, r = 0) { for (const [b, P] of ground) { if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue; for (const q of P) if (inRing(q, x, z) || (r && nearRing(q, x, z, r))) return true; } return false; }
    function touches(x0, z0, x1, z1) { return ground.some(g => meet(g[0], [x0, z0, x1, z1])); }
    const ways = env.ways.flatMap(w => w.slice(1).map((b, i) => { const a = w[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, e = 3 * K; return [[a[0] - ux * e - uz * a[2], a[1] - uz * e + ux * a[2]], [b[0] + ux * e - uz * b[2], b[1] + uz * e + ux * b[2]], [b[0] + ux * e + uz * b[2], b[1] + uz * e - ux * b[2]], [a[0] - ux * e + uz * a[2], a[1] - uz * e - ux * a[2]]]; })).map(r => [r, boxOf(r)]);
    const tops = env.tops.flatMap(([i, polys]) => polys.map(p => [i, p, boxOf(p[0])])), key = (x, z) => Math.floor(x / CS) * 65536 + Math.floor(z / CS), cell = (x, z) => { const k = key(x, z); let c = made.get(k); if (!c) made.set(k, c = { box: [Infinity, Infinity, -Infinity, -Infinity], rows: [], lamp: [], palm: [] }); const b = c.box; b[0] = Math.min(b[0], x - .16); b[1] = Math.min(b[1], z - .16); b[2] = Math.max(b[2], x + .16); b[3] = Math.max(b[3], z + .16); return c; };

    // ---- the plan: again from nothing each time it is asked for (what the lots keep clear of may have changed), the last one there until it is done ----
    function* plan() {
      made = new Map(); tY = performance.now(); const dots = [], under = [], N = { lots: 0, traps: 0, rows: 0, stalls: 0, cars: 0, lamps: 0, palms: 0 }, shut = (x, z, r) => env.road(x, z, r) || env.wet(x, z, r), pos = [], nor = [], aL = [], aP = [], idx = [], dbg = [];
      const quad = (q, i, L, d) => { const n = pos.length / 3; q.forEach((p, k) => { pos.push(p[0], env.hAt(i, p[0], p[1]) + UP, p[1]); nor.push(0, 1, 0); aL.push(...L[k]); aP.push(i, d); }); const t = (a, b, c) => { const f = (q[b][0] - q[a][0]) * (q[c][1] - q[a][1]) - (q[b][1] - q[a][1]) * (q[c][0] - q[a][0]); if (Math.abs(f) > 1e-9) idx.push(n + a, n + (f > 0 ? c : b), n + (f > 0 ? b : c)); }; t(0, 1, 2); t(0, 2, 3); };   // (each half by itself: a piece that starts from a point has only one)
      const lampAt = new Map(), apart = (x, z, d) => { const c = Math.floor(x / d) * 65536 + Math.floor(z / d); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of lampAt.get(c + i * 65536 + j) || []) if (Math.hypot(p[0] - x, p[1] - z) < d) return false; const l = lampAt.get(c); if (l) l.push([x, z]); else lampAt.set(c, [[x, z]]); return true; };
      for (const l of lots) { yield* rest(); const R0 = rng(mix32(l.no, 7, 3)), tone = R0(), full = CARS + (R0() - .5) * (FULL ? .24 : .10);
        const no = env.built(l.box).concat(ways.filter(w => meet(w[1], l.box)).map(w => w[0])); if (late()) yield* rest(); const feet = yield* slow(footing(l.box, env.tris, shut)); no.push(...feet); const nb = no.map(boxOf), P0 = []; let drawn = 0;
        // (the frame it is cut in: along its longest row, or its longest wall, so that its own sides are level or upright in it and its pieces few)
        const L = l.rows.reduce((m, r) => !m || r[2] > m[2] ? r : m, null) || [l.rings[0][0], l.rings[0][1]], a = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]), c = Math.cos(a), s = Math.sin(a), E = [], add = (r, id) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = [r[j][0] * c + r[j][1] * s, r[j][1] * c - r[j][0] * s], q = [r[i][0] * c + r[i][1] * s, r[i][1] * c - r[i][0] * s]; if (Math.abs(p[1] - q[1]) > 1e-9) E.push(p[1] < q[1] ? [p[0], p[1], q[0], q[1], id] : [q[0], q[1], p[0], p[1], id]); } };
        for (const [i, poly, tb] of tops) { if (!meet(tb, l.box)) continue; E.length = 0; for (const r of l.rings) add(r, 0); for (const r of poly) add(r, 1); no.forEach((r, k) => add(r, 2 + k)); const T = yield* slow(cut(E.slice(), 2 + no.length)); if (!T.length) continue; drawn++; const W = (x, y) => [x * c - y * s, x * s + y * c];
          for (const q of T) { const p = [W(q[0], q[2]), W(q[1], q[2]), W(q[4], q[5]), W(q[3], q[5])]; quad(p, i, [0, 0, 0, 0].map(() => [0, tone, 0, 0]), 0); P0.push(p); N.traps++; }
          // whether a stall, or anything round a point, is all on the lot as it is cut
          const on = (x, z) => inRing(poly[0], x, z) && !poly.slice(1).some(h => inRing(h, x, z)), hit = (x, z, r) => { for (let k = 0; k < no.length; k++) { const b = nb[k]; if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r && (inRing(no[k], x, z) || nearRing(no[k], x, z, r))) return true; } return shut(x, z, r); };
          // the kerb: along the lot's own walls, where there is asphalt behind it
          for (const r of l.rings) for (let e = 0; e < r.length; e++) { if (late()) yield* rest(); const p = r[e], q = r[(e + 1) % r.length], D = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(D / (4 * K))), ux = (q[0] - p[0]) / D, uz = (q[1] - p[1]) / D, w = .55 * K, sd = inRing(l.rings[0], (p[0] + q[0]) / 2 - uz * w, (p[1] + q[1]) / 2 + ux * w) === (r === l.rings[0]) ? 1 : -1, nx = -uz * w * sd, nz = ux * w * sd; let g = -1;
            for (let k = 0; k <= n; k++) { const at = t => [p[0] + ux * D * t / n, p[1] + uz * D * t / n]; let ok = k < n; if (ok) for (const t of [k, k + .5, k + 1]) { const m = at(t); if (!on(m[0] + nx, m[1] + nz) || hit(m[0] + nx, m[1] + nz, w * .9)) { ok = false; break; } } if (ok) { if (g < 0) g = k; } else if (g >= 0) { const A = at(g), B = at(k); quad([A, B, [B[0] + nx, B[1] + nz], [A[0] + nx, A[1] + nz]], i, [0, 0, 0, 0].map(() => [2, tone, 0, 0]), 0); g = -1; } } }
          // the rows: each cut where a stall is not whole
          for (const [A, B, n] of l.rows) { if (late()) yield* rest(); const D = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / D, uz = (B[1] - A[1]) / D, st = D / n, vx = uz, vz = -ux, P = (u, v) => [A[0] + ux * u * st + vx * v, A[1] + uz * u * st + vz * v];
            const whole = k => { for (const u of [.04, .5, .96]) for (const v of [.02, .5, .98]) { const p = P(k + u, v * l.deep); if (!on(p[0], p[1]) || hit(p[0], p[1], .35 * K)) return false; } return true; }; let g = -1;
            for (let k = 0; k <= n; k++) { if (k < n && whole(k)) { if (g < 0) g = k; continue; } if (g >= 0 && k - g > 1) row(i, l, P, g, k - g, [ux, uz, vx, vz], full); g = -1; } }
        }
        if (drawn) { N.lots++; under.push([boxOf(P0.flat()), P0]); } dbg.push({ no: l.no, drawn, over: no.length }); }
      cells = made; ground = under; Object.assign(net, N); net.flat = { pos: new Float32Array(pos), nor: new Float32Array(nor), aL: new Float32Array(aL), aP: new Float32Array(aP), idx: new Uint32Array(idx) }; net.dots = dots; net.debug = dbg; net.ready = true;

      // one row of n whole stalls from its g-th: its paint, and what stands in each
      function row(i, l, P, g, n, d, full) {
        const p0 = P(g, 0), r = rng(mix32(Math.round(p0[0] * 700), Math.round(p0[1] * 700), n)), mid = P(g + n / 2, l.deep / 2), share = full + (env.solid(mid[0], mid[1], .3) ? .12 : -.04), y = env.hAt(i, mid[0], mid[1]) + UP, at = dots.length / 4, C = [];
        // (an island at an end of a longer row, a palm on most; a lamp between two stalls, by their heads, none within 34 m of another)
        const isle = new Set(); if (FULL && n > 11) for (const e of [0, n - 1]) if (r() < .45) isle.add(e);
        for (let k = 0; k < n; k++) { if (isle.has(k)) { dots.push(0, 0, 0, 128); if (r() < .8) { const q = P(g + k + .5, l.deep * .5); cell(q[0], q[1]).palm.push(q[0], y, q[1], r() * 6.28, 0, 0, .95 + .1 * r(), .85 + .3 * r(), .1, .1, .1, i + .40); N.palms++; } continue; }
          if (r() > share) { dots.push(0, 0, 0, 0); continue; } const c = S.PAINT[Math.min(S.PAINT.length - 1, Math.floor(r() * S.PAINT.length))], big = r(), f = Math.min(.94 + r() * .1, (l.deep / K - .15) / 4.84), q = P(g + k + .5 + (r() - .5) * .08, l.deep * .5), back = r() < .25;
          dots.push(...c.map(v => Math.round(Math.sqrt(v) * 255)), back ? 235 : 255); C.push(q[0], y, q[1], Math.atan2(back ? -d[3] : d[3], back ? -d[2] : d[2]) + (r() - .5) * .05, 0, 0, f, big > .9 ? 1.42 : big > .6 ? 1.17 : 1, c[0], c[1], c[2], i + S.NEAR); N.cars++; }
        if (FULL && n > 7) for (let k = 4 + Math.floor(r() * 3); k < n - 2; k += 6) { const q = P(g + k, l.deep - .4 * K); if (!apart(q[0], q[1], 34 * K)) continue; const yaw = Math.atan2(-d[3], -d[2]), c = cell(q[0], q[1]); c.lamp.push(q[0], y, q[1], yaw, i); N.lamps++; }
        const e = [P(g, 0), P(g + n, 0), P(g + n, l.deep), P(g, l.deep)], m = l.deep / K; quad(e, i, [[1, 0, 0, at], [1, n, 0, at], [1, n, m, at], [1, 0, m, at]], m); for (let q = 0; q < C.length; q += NS) { const b = cell(C[q], C[q + 2]); for (let e = 0; e < NS; e++) b.rows.push(C[q + e]); } N.rows++; N.stalls += n; }
    }

    // what stands in a square but its cars, in lists as street.js's own, or null
    function fill(ix, iz) {
      const c = net.ready && cells.get(ix * 65536 + iz), out = { lamp: [], palm: [], glow: [], pool: [] }; if (!c) return null; out.palm = c.palm;
      for (let q = 0; q < c.lamp.length; q += 5) { const [x, y, z, yaw, i] = c.lamp.slice(q, q + 5), X = x + Math.cos(yaw) * 1.9 * K, Z = z + Math.sin(yaw) * 1.9 * K, w = .125; out.lamp.push(x, y, z, yaw, 0, 0, 1, 1, .10, .13, .14, i + .5 + .25); out.glow.push(X, y, Z, 8.1 * K * HV, i, .85, .25 / .449, 0); out.pool.push(X - w * 1.45, y + .012, Z, 7, X + w * 1.45, y + .012, Z, i, w, 0, 0, -w * 1.45); }
      for (const k in out) out[k] = Float32Array.from(out[k]); return out;
    }
    // a square's cars, in such a list (js/map3d.js stParked). A car goes sooner than any on a street (S.NEAR): from there on it is the painted one (gl)
    function parked(ix, iz) { const c = cells.get(ix * 65536 + iz); return c.car || (c.car = Float32Array.from(c.rows)); }
    function box(ix, iz) { const c = net.ready && cells.get(ix * 65536 + iz); return c ? c.box : null; }
    return net;
  }

  // ---- drawing ---- U: street.js's (js/map3d.js st.U)
  function gl(THREE, U, near) {   // near: { map, size, at }: the picture of distances of js/map3d/lvground.js, its size in metres and the corner it starts from, or none: where a drive comes in, the kerb stops
    const uN = near ? { uLgMap: near.map, uLgS: near.size, uLgO: near.at } : null;
    const f1 = v => v.toFixed(5), W = 256, uDots = { value: null }, uLtK = { value: 1 }, mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2.5, polygonOffsetUnits: -4 }); mat.defines = Object.assign({}, mat.defines, { PAINT_TERRAIN: 1 }); mat.customProgramCacheKey = () => 'm3d-lots';
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uDots, uLtK }, uN);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aL; attribute vec2 aP; varying vec4 vL; varying vec4 vF;
uniform sampler2D uPlace; uniform float uTexW; uniform vec3 uStCam;`).replace('#include <begin_vertex>', `
  vec3 transformed = position; transformed.y += texture2D(uPlace, vec2((floor(aP.x) + 0.5) / uTexW, 0.25)).a; vL = aL; vF = vec4(aP.y, length((modelViewMatrix * vec4(transformed, 1.0)).xyz), transformed.xz - uStCam.xz);`);
      // vL: the kind (0 asphalt, 1 a row, 2 kerb); a row: stalls along it, metres from the aisle, its first dot; vF: a row's depth in metres, how far off it is, and which way from the camera
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vL; varying vec4 vF; ${near ? 'uniform sampler2D uLgMap; uniform vec2 uLgS; uniform vec2 uLgO; ' : ''}uniform sampler2D uDots; uniform float uLtK; uniform float uStK; uniform float uStN; uniform vec3 uStCam;
float ltBox(float x, float h, float w) { return clamp((h - abs(x)) / w + .5, 0., 1.); }
float ltLine(float x, float h, float w) { return (clamp(x + .5 * w, -h, h) - clamp(x - .5 * w, -h, h)) / w; }`).replace('#include <color_fragment>', `#include <color_fragment>
{ float nt = m3dS.x, wu = max(fwidth(vL.y) * ${f1(STALL)}, 1e-4), wv = max(fwidth(vL.z), 1e-4), a = 1.; vec2 rx = dFdx(vF.zw), ry = dFdy(vF.zw), gx = dFdx(vec2(vL.y * ${f1(STALL)}, vL.z)), gy = dFdy(vec2(vL.y * ${f1(STALL)}, vL.z));   // (out here: in a branch a pixel's neighbours may not take, what these give is not defined)
  vec3 pale = mix(vec3(.80, .77, .68), vec3(.30, .34, .45), nt), c = mix(vec3(.138, .160, .190), vec3(.060, .071, .118), nt) * mix(.94, 1.14, vL.y);
  if (vL.x > 1.5) { c = mix(vec3(.60, .57, .50), vec3(.22, .25, .35), nt);${near ? ` if ((.75 - texture2D(uLgMap, (vF.zw + uStCam.xz - uLgO) * ${f1(land.UNIT_M)} / uLgS).r) * 16. < -1.5) a = 0.;` : ''} }
  else if (vL.x > .5) { a = 0.; c = pale; float u = (fract(vL.y) - .5) * ${f1(STALL)}, v = vL.z - vF.x * .5, m = floor(vL.w + .5) + floor(vL.y), far = smoothstep(.45, 1., wu / ${f1(STALL)});
    a = max(mix(ltLine(${f1(STALL / 2)} - abs(u), .09, wu), ${f1(.18 / STALL)}, far), ltLine(vF.x - vL.z, .1, wv)) * .85;
    vec4 d = texture2D(uDots, vec2((mod(m, ${W}.) + .5) / ${W}., (floor(m / ${W}.) + .5) / uLtH));
    if (d.a > .3 && d.a < .7) { float k = ltBox(u, 1.28, wu) * ltBox(v, vF.x * .5 - .1, wv), in1 = ltBox(u, 1.0, wu) * ltBox(v, vF.x * .5 - .4, wv); c = mix(c, mix(mix(vec3(.60, .57, .50), vec3(.22, .25, .35), nt), mix(vec3(.23, .33, .10), vec3(.05, .09, .075), nt), in1), k); a = max(a, k); }
    else if (d.a > .7) { float on = mix(1., smoothstep(uStN - .75, uStN - .3, vF.y), uStK), e = d.a > .96 ? 1. : -1., dk = ltBox(u, 1.12, wu) * ltBox(v, 2.45, wv);
      // (on: near by they are street.js's, but for the dark under them, unless those are not drawn: a slow phone's)
      // (its height: what is higher on it is seen further from the camera, as on a car that stands, but no more than stays in the stall: hi, the way a metre up goes along the stalls and in from the aisle)
      vec2 w = vF.zw * ${f1(HV)} / max(uStCam.y, .1); float dt = rx.x * ry.y - ry.x * rx.y; vec2 hi = abs(dt) > 1e-14 ? (gx * (w.x * ry.y - ry.x * w.y) + gy * (rx.x * w.y - rx.y * w.x)) / dt : vec2(0.); hi *= min(1., .52 / max(length(hi), 1e-3));
      vec2 b = vec2(u, v) - hi * .35, t = vec2(u, v) - hi * .8, r = vec2(u, v) - hi * 1.25; float top = ltBox(b.x, .9, wu) * ltBox(b.y, 2.2, wv), body = max(top, ltBox(u + hi.x * .15, .9, wu) * ltBox(v + hi.y * .15, 2.2, wv)), glass = max(ltBox(b.x, .8, wu) * ltBox(b.y * e + .45, 1.45, wv), ltBox(t.x, .75, wu) * ltBox(t.y * e + .47, 1.27, wv)), cab = ltBox(r.x, .7, wu) * ltBox(r.y * e + .5, .92, wv);
      vec3 p = d.rgb * d.rgb; p = mix(vec3(dot(p, vec3(.3, .59, .11))), p, .78) * .84 * mix(vec3(1.), vec3(.42, .46, .68), nt); vec3 q = p; p *= mix(.62, 1., top); p = mix(p, vec3(.055, .105, .15) * mix(1., .6, nt), glass * .92); p = mix(p, q * 1.08, cab);
      c = mix(c, mix(vec3(.075, .095, .115) * mix(1., .6, nt), p, body * on), dk); a = max(a, max(dk * mix(.8, .55, on), body * on)); }
    // (so far off that a stall is no wider than a point of the picture: the row as one tone, not a sparkle of single cars)
    float dim = smoothstep(.6, 1.3, wu / ${f1(STALL)}); c = mix(c, mix(vec3(.33, .32, .31), vec3(.13, .15, .23), nt), dim); a = mix(a, ltBox(v, 2.4, wv) * ${f1(CARS * .6)}, dim); }
  diffuseColor.rgb = c; diffuseColor.a = a * uLtK; }`).replace('uniform sampler2D uDots;', 'uniform sampler2D uDots; uniform float uLtH;'); s.uniforms.uLtH = uLtH; };
    const uLtH = { value: 1 }, g = new THREE.BufferGeometry(), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true; mesh.renderOrder = .5;   // (under street.js's flat marks: the pools of light lie on it)
    function set(net) { const F = net.flat, h = Math.max(1, Math.ceil(net.dots.length / 4 / W)), D = new Uint8Array(W * h * 4); D.set(net.dots); const t = new THREE.DataTexture(D, W, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.needsUpdate = true; if (uDots.value) uDots.value.dispose(); uDots.value = t; uLtH.value = h; g.dispose();
      for (const [k, a, n] of [['position', F.pos, 3], ['normal', F.nor, 3], ['aL', F.aL, 4], ['aP', F.aP, 2]]) g.setAttribute(k, new THREE.BufferAttribute(a, n)); g.setIndex(new THREE.BufferAttribute(F.idx, 1)); g.computeBoundingSphere(); mesh.frustumCulled = true; }
    return { mesh, set, away: d => { const t = Math.min(1, Math.max(0, (d - 34) / 6)); uLtK.value = 1 - t * t * (3 - 2 * t); }, dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); if (uDots.value) uDots.value.dispose(); } };
  }

  M3D.lots = { make, gl, MODE };
})();
