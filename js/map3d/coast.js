// Seven by Seven, the 3D map: the real coast. Loaded by js/map3d.js itself after the first 3D frame (with js/map3d/coastdata.js, from
// OpenStreetMap; its header has the format), never in the page's own chain. ?m3d-coast=off: none of it (the map as it was).
// All of it but the lakes is drawn with the land's own material (no program of its own); the lakes with the sea's:
// - the real land out to the real shoreline, in place of the quiet land's rough outline wherever the data reaches (js/map3d.js takes those
//   triangles out of the old mesh). Along a quay or a seawall the land beside a block is built up to the block's own ground, in the place's
//   colours, and stands over the water on a quay wall (the waterfront flush with the city); along a beach, a marsh, a yard or where no block
//   is near it lies low (the quiet land's height) with a short bank down into the water. It belongs to no place: a tap on it answers as before;
// - water a block's outline covers (a channel, a harbour basin, a cove, a lake): the place keeps its outline, its tap and its lift, but the
//   block's own triangles over the water are taken out of its index (js/map3d.js, at rest) and the rest of each such triangle is drawn again
//   here in the place's colours, with a quay wall down to the water all round: the sea's own sheet shows in a channel at the sea's level (no
//   wall across its mouth); a lake lies a little below its banks (a mesh of the sea's material). ?m3d-sink=shallow: a channel too a little
//   below its banks, the block's wall kept across its mouth; ?m3d-sink=off: the prototype's water laid on the block's ground;
// - piers and wharves: flush with the ground they leave where that is a block or the built-up waterfront (a deck on a wall down to the
//   water, its pier sheds standing on it: C.y), low where they leave low land; breakwaters as low rock ridges;
// - beaches as sand, rock where the data marks a cliff or a block's edge stands high over the sea, marsh and mud as a wet, muted ground; the
//   working waterfront (the Port of Oakland, San Francisco's southern piers, Richmond) paved, with lanes and rows of containers;
// - the questions the generators ask: wet(x, z, r) (no house, tree or real building stands in water), dry(x, z) (a real building may stand on
//   real land or a pier beyond every block), y(x, z) (the ground there).
// make(data, env) gives C; C.job() is a generator that does the work in small steps (js/map3d.js runs it a few milliseconds at a time, at
// rest; plain numbers, no THREE). gl(THREE, C, mat, alpha, water, wbox) draws it: one mesh (the plain low land always drawn; the land the shore
// passes through exact near the view, simplified further off; the rest by square near the view) and the lakes near the view.
// World frame: x = map x, z = map y (south), y = up; one unit is one map unit, about 143 m. Defines window.M3D.coast.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const Geom = window.Geom, K = 1 / land.UNIT_M, LT = land.LAND_TOP, BEV = land.BEV, now = () => performance.now();
  const G = 2;                                    // the grid the shore's segments are filed on, and the cells the water over a block is cut in, in map units
  const CH = 8;                                   // a square of detail
  const O = 0.000137;                             // the grids' origin: off the round numbers a point of the data may sit on
  // what a vertex is (its colour: PAL below; TOPF, QUAY, COPE take the colours of the place they belong to, js/map3d.js paintTile)
  const LAND = 0, BANK = 1, SAND = 2, WET = 3, ROCK = 4, ROCKD = 5, MARSH = 6, MUD = 7, DECK = 8, SIDE = 9, BREAK = 10, WATER = 11, PAVED = 12, TOPF = 13, QUAY = 14, COPE = 15, PILE = 16, BOX1 = 17, BOX2 = 18, BOX3 = 19, LANE = 20;
  // the colours by kind, [light, dark]; null: the look's own (the land around the places, the water; a place's own)
  const PAL = [null, ['#b9ab8e', '#4b4a52'], ['#eadfc2', '#8a8270'], ['#cbbb96', '#6a6458'], ['#a39a8a', '#5e5c63'], ['#857c6f', '#45464e'], ['#a3b08a', '#4f5c55'], ['#b3a68e', '#5a5960'], ['#d3cfc6', '#a3a2ad'], ['#a49d90', '#6d6f7c'], ['#aaa293', '#5d6068'], null, ['#cfccc4', '#62666f'],
    null, null, null, ['#a09a8e', '#676977'], ['#b8907e', '#6a5452'], ['#8e9eab', '#525e6c'], ['#b5aa88', '#67625a'], ['#e9e6dc', '#80838b']];
  const EPS = { [WATER]: 0.022, [SAND]: 0.026, [MARSH]: 0.019, [MUD]: 0.019, [DECK]: 0.03, [PAVED]: 0.017, [TOPF]: 0.0015 };   // how far above a block's ground a shape lies on it
  const FLAT = { soft: 0.010, beach: 0.018, water: 0.028, deck: 0.04, paved: 0.006 };   // how far above the low land the flat shapes lie
  const RAISE_D = 0.5, RAISE_S = 0.75;            // the land beside a block is built up to it within this of the block's top (as the roads' ledges are, js/map3d/roads.js ground) and this of the real shore
  const W0 = 0.07;                                // water over a block wider than about twice this (a channel, a basin; a block's edge that far out over the sea) is cut out of it
  const LAKE_D = 0.035, CH_D = 0.055;             // how far a lake (?m3d-sink=shallow: a channel too) lies below its lowest bank
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // The working waterfront, drawn by hand (lon, lat; the edges on the water checked against the shoreline data, the fences from memory): the Port of
  // Oakland's Outer Harbor, Middle Harbor and Howard terminals, San Francisco's Piers 80 to 96, Richmond's Point Potrero. Inside: no made-up house
  // or tree; paved, with lanes and rows of containers
  const YARDS = [[[-122.3330, 37.8245], [-122.3220, 37.8255], [-122.3115, 37.8215], [-122.3050, 37.8150], [-122.3040, 37.8095], [-122.3150, 37.8090], [-122.3290, 37.8150], [-122.3345, 37.8195]],
    [[-122.3330, 37.8105], [-122.3170, 37.8070], [-122.3060, 37.8040], [-122.2990, 37.8020], [-122.3000, 37.7985], [-122.3160, 37.7985], [-122.3300, 37.8020], [-122.3345, 37.8060]],
    [[-122.2895, 37.7995], [-122.2830, 37.7980], [-122.2800, 37.7955], [-122.2850, 37.7940], [-122.2905, 37.7960]],
    [[-122.3860, 37.7535], [-122.3730, 37.7535], [-122.3630, 37.7480], [-122.3630, 37.7410], [-122.3790, 37.7410], [-122.3860, 37.7470]],
    [[-122.3780, 37.9160], [-122.3600, 37.9160], [-122.3600, 37.9040], [-122.3780, 37.9040]]];

  // ---- small geometry, on flat arrays [x, z, x, z, ...] ----
  const area2 = p => { let a = 0; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; };
  const boxOf = p => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += 2) { const x = p[i], z = p[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, z0, x1, z1]; };
  const pip = (p, x, z) => { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const segD2 = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - x, ez = az + dz * t - z; return ex * ex + ez * ez; };
  const edgeD2 = (p, x, z, open) => { let m = Infinity; for (let i = open ? 2 : 0, n = p.length, j = open ? 0 : n - 2; i < n; j = i, i += 2) { const d = segD2(x, z, p[j], p[j + 1], p[i], p[i + 1]); if (d < m) m = d; } return m; };
  // the part of a polygon on one side of a line (Sutherland-Hodgman): keep where s * (p[ax] - v) <= 0
  function half(p, ax, v, s) {
    const out = [], n = p.length; if (n < 6) return out;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const a = s * (p[j + ax] - v), b = s * (p[i + ax] - v);
      if ((a <= 0) !== (b <= 0)) { const t = a / (a - b); out.push(p[j] + (p[i] - p[j]) * t, p[j + 1] + (p[i + 1] - p[j + 1]) * t); }
      if (b <= 0) out.push(p[i], p[i + 1]);
    }
    return out;
  }
  // a square's land polygon simplified (Douglas-Peucker) between its points on the square's edge, which stay: the land as drawn from afar
  function simp(p, x0, z0, x1, z1, tol) {
    const n = p.length / 2; if (n < 6) return p; const e = 1e-6, fix = new Uint8Array(n); let nf = 0; for (let k = 0; k < n; k++) { const x = p[k * 2], z = p[k * 2 + 1]; if (Math.abs(x - x0) < e || Math.abs(x - x1) < e || Math.abs(z - z0) < e || Math.abs(z - z1) < e) { fix[k] = 1; nf++; } }
    if (nf < 2) { fix[0] = 1; let far = 0, fd = -1; for (let k = 1; k < n; k++) { const d = (p[k * 2] - p[0]) ** 2 + (p[k * 2 + 1] - p[1]) ** 2; if (d > fd) { fd = d; far = k; } } fix[far] = 1; }
    const keep = fix.slice(), t2 = tol * tol, fx = []; for (let k = 0; k < n; k++) if (fix[k]) fx.push(k);
    for (let q = 0; q < fx.length; q++) { const st = [[fx[q], fx[(q + 1) % fx.length] + (q + 1 === fx.length ? n : 0)]]; while (st.length) { const [a, b] = st.pop(); if (b - a < 2) continue; const A = a % n, B = b % n; let mi = -1, md = t2; for (let k = a + 1; k < b; k++) { const kk = k % n, d = segD2(p[kk * 2], p[kk * 2 + 1], p[A * 2], p[A * 2 + 1], p[B * 2], p[B * 2 + 1]); if (d > md) { md = d; mi = k; } } if (mi >= 0) { keep[mi % n] = 1; st.push([a, mi], [mi, b]); } } }
    const o = []; for (let k = 0; k < n; k++) if (keep[k]) o.push(p[k * 2], p[k * 2 + 1]); return o.length >= 6 ? o : p;
  }
  const inBox = (p, x0, z0, x1, z1) => { p = half(p, 0, x0, -1); p = half(p, 0, x1, 1); p = half(p, 1, z0, -1); return half(p, 1, z1, 1); };
  // the part of a polygon inside a convex polygon C (wound either way)
  function inConvex(p, C) {
    const n2 = C.length, w = area2(C) > 0 ? 1 : -1;
    for (let e = 0; e < n2 && p.length >= 6; e += 2) {
      const x0 = C[e], z0 = C[e + 1], dx = C[(e + 2) % n2] - x0, dz = C[(e + 3) % n2] - z0, out = [], n = p.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const a = w * (dx * (p[j + 1] - z0) - dz * (p[j] - x0)), b = w * (dx * (p[i + 1] - z0) - dz * (p[i] - x0));
        if ((a < 0) !== (b < 0)) { const t = a / (a - b); out.push(p[j] + (p[i] - p[j]) * t, p[j + 1] + (p[i + 1] - p[j + 1]) * t); }
        if (b >= 0) out.push(p[i], p[i + 1]);
      }
      p = out;
    }
    return p.length >= 6 ? p : [];
  }
  const inTri = (p, ax, az, bx, bz, cx, cz) => inConvex(p, [ax, az, bx, bz, cx, cz]);
  // a polygon's triangles (three.js's triangulator, through land.js): [a, b, c, ...] indices of its points (holes: after the outer's)
  const pts2 = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
  function ears(p, holes) { const f = land.tri2(pts2(p), (holes || []).map(pts2)), o = []; for (const t of f) o.push(t[0], t[1], t[2]); return o; }
  // a segment's part in a box: [t0, t1] or null (Liang-Barsky)
  function seg(ax, az, bx, bz, x0, z0, x1, z1) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) { if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } } }
    return t1 - t0 > 1e-9 ? [t0, t1] : null;
  }

  // one list of an area of the data, read a few ms a call, into out as { a, name, p, list, area }; true when done (a bad record ends its list)
  function reader(area, key, names, out) {
    const list = area[key]; if (!list || typeof list.data !== 'string' || !list.data) return () => true;
    let s = null, n = 0, i = 0, x = 0, y = 0; const o = area.origin, kx = 1 / (111320 * Math.cos(o[1] * Math.PI / 180)), t0 = out.length;
    const uv = () => { let v = 0, m = 1, b; do { if (i >= n) throw new Error('the coast data is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
    const sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
    return ms => { const t1 = now();
      try {
        if (!s) { const bin = atob(list.data); n = bin.length; s = new Uint8Array(n); for (let k = 0; k < n; k++) s[k] = bin.charCodeAt(k); }
        while (i < n && now() - t1 < ms) {
          const a = uv(), name = names[uv()] || '', np = uv(); if (!(np >= 2 && np <= 30000)) throw new Error('a shape of the coast is not whole');
          const p = new Float32Array(np * 2);
          for (let k = 0; k < np; k++) { x += sv(); y += sv(); if (!(Math.abs(x) < 2e6 && Math.abs(y) < 2e6)) throw new Error('a shape of the coast lies off the map'); const q = Geom.proj([o[0] + x * kx, o[1] + y / 111320]); p[k * 2] = q[0]; p[k * 2 + 1] = q[1]; }
          out.push({ a, name, p, list: key, area: area.name });
        }
      } catch (e) { console.warn('3D map, the coast: ' + key + ' of ' + area.name + ' after ' + (out.length - t0) + ' shapes left out: ' + (e && e.message || e)); i = n; }
      return i >= n; };
  }

  // env: the places (n, BB, hoodAt, inTop, tops, hAt), xe (the quiet land's east edge), farY, the switches (piers, sand, cliff, sink), mesh(name) (the
  //   blocks' meshes 'tile', 'fine': { idx, pos, nor, kind, range(i) }), fineBusy(). make returns C: C.job() the work; C.asked once its questions can be asked
  function make(data, env) {
    if (!data || !Array.isArray(data.areas) || !Array.isArray(data.names)) throw new Error('the coast data is not there');
    const C = { asked: false, done: false, step: 'read', n: { edge: [0, 0, 0, 0] }, ms: 0, worst: 0 };
    const SINK0 = env.sink === 'off' ? 0 : env.sink === 'shallow' ? 2 : 1, SINK = SINK0;   // 1: a channel at the sea's level; 2: a little below its banks; 0: the water laid on the block (the prototype)
    const recs = [], R = {};                       // every record; by list: R.shore, R.water, ...
    // what is made: vertices (pos, nor, kind, vp the place a tinted one takes its colours from, vs its shade, liftW its share of the lift); triangles: base
    // (always drawn), det by square (0 most, 1 banks and small piers close in, 2 what lies on the blocks), LS and roots (the land: exact near, simplified far)
    const pos = [], nor = [], kind = [], vp = [], vs = [], liftW = [], base = [], det = [new Map(), new Map(), new Map()], lifts = [], LS = [], roots = new Map(); let tier = 0, rk = -1;   // (roots: the far land, one simplified piece per square of 32, drawn when the whole square is far from the view)   // (LS: the squares of land the shore passes through, each exact and simplified: the exact near the view, gl view)
    const v = (x, y, z, nx, ny, nz, k, lw, p, sh) => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k); liftW.push(lw || 0); vp.push(p == null ? -1 : p); vs.push(sh == null ? 1 : sh); return kind.length - 1; };
    const sinkAt = (x, z, t) => { const k = Math.floor(x / CH) * 8192 + Math.floor(z / CH), D = det[t == null ? tier : t]; let s = D.get(k); if (!s) D.set(k, s = []); return s; };
    const LB = (() => { const a = Geom.proj([-122.53, 37.875]), b = Geom.proj([-122.215, 37.70]); return [a[0], a[1], b[0], b[1]]; })(), lamp = q => { if (q[0] > LB[0] && q[0] < LB[2] && q[2] > LB[1] && q[2] < LB[3]) lamps.push(q); };   // (lights on the city's waterfronts: San Francisco, Sausalito, Oakland, Alameda)
    const lake = { pos: [], idx: [], by: [] }, lamps = [], washL = [], seaL = [], rem = { tile: [], fine: [] };   // the lakes' surfaces (and their places, to rise with them); lights for the night; the wash's lines; the sea's shore lines; the blocks' triangles taken out
    // a flat polygon at height y (its triangles into sink): the points of p, with holes
    function flat(p, y, k, sink, holes, pl) {
      let f; try { f = ears(p, holes); } catch (e) { return 0; } const b = kind.length, all = holes && holes.length ? [p].concat(holes) : [p];
      for (const r of all) for (let i = 0; i < r.length; i += 2) v(r[i], y, r[i + 1], 0, 1, 0, k, 0, pl);
      for (let i = 0; i < f.length; i += 3) { const a = f[i], c = f[i + 1], d = f[i + 2], q = pos, ux = q[(b + c) * 3] - q[(b + a) * 3], uz = q[(b + c) * 3 + 2] - q[(b + a) * 3 + 2], wx = q[(b + d) * 3] - q[(b + a) * 3], wz = q[(b + d) * 3 + 2] - q[(b + a) * 3 + 2], cr = uz * wx - ux * wz; if (Math.abs(cr) < 1e-9) continue; if (cr > 0) sink.push(b + a, b + c, b + d); else sink.push(b + a, b + d, b + c); }
      return f.length / 3;
    }
    const tri = (sink, a, b, c) => { const q = pos, ux = q[b * 3] - q[a * 3], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wz = q[c * 3 + 2] - q[a * 3 + 2]; if (uz * wx - ux * wz > 0) sink.push(a, b, c); else sink.push(a, c, b); };   // (wound to face up)
    const triN = (sink, a, b, c, nx, nz) => { const q = pos, ux = q[b * 3] - q[a * 3], uy = q[b * 3 + 1] - q[a * 3 + 1], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wy = q[c * 3 + 1] - q[a * 3 + 1], wz = q[c * 3 + 2] - q[a * 3 + 2]; if ((uy * wz - uz * wy) * nx + (ux * wy - uy * wx) * nz + (uz * wx - ux * wz) * 0.001 > 0) sink.push(a, b, c); else sink.push(a, c, b); };   // (wound to face out along (nx, nz))
    // a wall from (ax, az) to (bx, bz) facing (nx, nz), its top at ya, yb, down to yf: a chamfer in kind kc (null: none), the wall in kw, darker at its foot
    function wall(sink, ax, az, bx, bz, nx, nz, ya, yb, yf, kc, kw, lw, pl) {
      const c = kc == null ? 0 : 0.014, ia = v(ax - nx * c, ya, az - nz * c, c ? nx * 0.5 : nx, c ? 0.86 : 0, c ? nz * 0.5 : nz, c ? kc : kw, lw, pl), ib = v(bx - nx * c, yb, bz - nz * c, c ? nx * 0.5 : nx, c ? 0.86 : 0, c ? nz * 0.5 : nz, c ? kc : kw, lw, pl);
      let ta = ia, tb = ib; if (c) { ta = v(ax, ya - c, az, nx, 0, nz, kw, lw, pl); tb = v(bx, yb - c, bz, nx, 0, nz, kw, lw, pl); triN(sink, ia, ta, ib, nx, nz); triN(sink, ib, ta, tb, nx, nz); }
      const fa = v(ax, yf, az, nx, 0, nz, kw, 0, pl, 0.62), fb = v(bx, yf, bz, nx, 0, nz, kw, 0, pl, 0.62); triN(sink, ta, fa, tb, nx, nz); triN(sink, tb, fa, fb, nx, nz);
    }

    // ---- the shore and the lakes in it: their rings (land inside, wound to a positive area; a lake wound the other way), their segments filed on a grid, the land's own test ----
    let rings = [], SI = new Map(), bandZ0 = 0, bandN = 0, bands = null, E = null, zN = 0, zS = 0, xW = 0, xE = 0, hasShore = false;
    const sk = (i, j) => i * 8192 + j, ci = x => Math.floor((x - O) / G);
    function* index() {
      SI = new Map(); let ne = 0; for (const r of rings) ne += r.n; E = new Float32Array(ne * 4); let e = 0;
      bandZ0 = zN - 1; bandN = Math.ceil(zS + 1 - bandZ0); const bl = Array.from({ length: bandN }, () => []), bk = z => clamp(Math.floor(z - bandZ0), 0, bandN - 1);
      for (let ri = 0; ri < rings.length; ri++) { const r = rings[ri]; for (let k = 0; k < r.n; k++) { if (!(k & 1023)) yield; const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1]; E[e * 4] = ax; E[e * 4 + 1] = az; E[e * 4 + 2] = bx; E[e * 4 + 3] = bz;
        for (let q = bk(Math.min(az, bz)); q <= bk(Math.max(az, bz)); q++) bl[q].push(e); e++;
        if (Math.min(ax, bx) > xE - 0.5) continue;   // (the closing edge down the east side: not filed, no cell reaches it)
        for (let i = ci(Math.min(ax, bx)); i <= ci(Math.max(ax, bx)); i++) for (let jz = ci(Math.min(az, bz)); jz <= ci(Math.max(az, bz)); jz++) { const kk = sk(i, jz); let l = SI.get(kk); if (!l) SI.set(kk, l = []); l.push(ri, k); } } }
      bands = bl.map(l => Int32Array.from(l)); hasShore = true;
    }
    const orient = (r, want) => { if ((area2(r.p) > 0) !== want) { const q = new Float32Array(r.p.length), nn = r.p.length / 2; for (let k = 0; k < nn; k++) { q[k * 2] = r.p[(nn - 1 - k) * 2]; q[k * 2 + 1] = r.p[(nn - 1 - k) * 2 + 1]; } r.rev = true; r.p = q; } r.n = r.p.length / 2; r.box = boxOf(r.p); };
    function* shoreIndex() {
      const S = R.shore || [], main = S.filter(r => r.area === 'bay' && r.a === 0), isles = S.filter(r => r.area === 'bay' && r.a === 1 && r.p.length >= 6);
      if (main.length !== 1) { if (main.length) console.warn('3D map, the coast: ' + main.length + ' open shore lines (one is expected): the land as it was'); return; }
      const m = main[0].p, n = m.length / 2, a = [m[0], m[1]], b = [m[n * 2 - 2], m[n * 2 - 1]];
      zN = Math.min(a[1], b[1]); zS = Math.max(a[1], b[1]); xE = env.xe; xW = boxOf(m)[0] - 40;
      // the mainland: the line, closed along the quiet land's east edge by two points more (those edges are not shore: art, isArt)
      const mp = new Float32Array((n + 2) * 2); mp.set(m); mp[n * 2] = xE; mp[n * 2 + 1] = b[1]; mp[n * 2 + 2] = xE; mp[n * 2 + 3] = a[1];
      rings = [{ p: mp, art: n - 1, name: 'mainland' }].concat(isles.map(r => ({ p: r.p, art: -1, name: r.name })));
      for (const r of rings) orient(r, true);
      yield* index();
    }
    const isArt = (r, k) => r.art >= 0 && (r.rev ? k < r.n - 1 - r.art || k === r.n - 1 : k >= r.art);   // a closing edge of the mainland, not shore
    // is this point real land (inside the data's reach: between its north and south ends, west of the quiet land's east edge; not in a lake the index holds)
    const reach = (x, z) => hasShore && z > zN && z < zS && x < xE - 1 && x > xW;
    function landAt(x, z) { const l = bands[clamp(Math.floor(z - bandZ0), 0, bandN - 1)]; let c = false; for (let q = 0; q < l.length; q++) { const e = l[q] * 4, zi = E[e + 1], zj = E[e + 3]; if ((zi > z) !== (zj > z) && x < (E[e + 2] - E[e]) * (z - zi) / (zj - zi) + E[e]) c = !c; } return c; }
    const nSeg = (x0, z0, x1, z1) => { let c = 0; for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) { const l = SI.get(sk(i, j)); if (l) c += l.length / 2; } return c; };
    // the shore in a box: its land (sea: its water) as polygons { p, holes }: each ring's segments joined into chains, the chains joined round the box's edge;
    // a ring wholly inside: an island is land or a hole in the water, a lake a hole in the land or water
    function cut(x0, z0, x1, z1, sea) {
      const by = new Map(); for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) { const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { let s = by.get(l[q]); if (!s) by.set(l[q], s = new Set()); s.add(l[q + 1]); } }
      const w = x1 - x0, h = z1 - z0, chains = [], isl = [], lks = [];
      const uOf = (x, z) => { const dt = Math.abs(z - z0), dr = Math.abs(x - x1), db = Math.abs(z - z1), dl = Math.abs(x - x0), m = Math.min(dt, dr, db, dl); return m === dt ? clamp((x - x0) / w, 0, 1) : m === dr ? 1 + clamp((z - z0) / h, 0, 1) : m === db ? 2 + clamp((x1 - x) / w, 0, 1) : 3 + clamp((z1 - z) / h, 0, 1); };
      for (const [ri, set] of by) {
        const r = rings[ri], ks = [...set].sort((a, b) => a - b), parts = [];
        for (const k of ks) { const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1], t = seg(ax, az, bx, bz, x0, z0, x1, z1); if (t) parts.push({ k, t0: t[0], t1: t[1], sx: ax + (bx - ax) * t[0], sz: az + (bz - az) * t[0], ex: ax + (bx - ax) * t[1], ez: az + (bz - az) * t[1] }); }
        if (!parts.length) continue;
        const cs = []; let cur = null;
        for (const q of parts) { if (cur && cur.last.t1 === 1 && q.t0 === 0 && q.k === (cur.last.k + 1) % r.n) { cur.p.push(q.ex, q.ez); cur.last = q; } else { cur = { p: [q.sx, q.sz, q.ex, q.ez], first: q, last: q }; cs.push(cur); } }
        if (cs.length > 1 || parts.length < r.n) { const a = cs[0], z = cs[cs.length - 1]; if (cs.length > 1 && z.last.t1 === 1 && a.first.t0 === 0 && a.first.k === (z.last.k + 1) % r.n) { z.p.push(...a.p.slice(2)); z.last = a.last; cs.shift(); } }
        if (cs.length === 1 && parts.length === r.n && cs[0].first.t0 === 0 && cs[0].last.t1 === 1) { const p = cs[0].p; (r.lake ? lks : isl).push(p.slice(0, p.length - 2)); continue; }   // the whole ring is in the box
        for (const c of cs) { let p = c.p; if (sea) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q; } chains.push({ p, ui: uOf(p[0], p[1]), uo: uOf(p[p.length - 2], p[p.length - 1]), used: false }); }
      }
      const out = [], CX = [x0, x1, x1, x0], CZ = [z0, z0, z1, z1], rv = l => { const q = []; for (let i = l.length - 2; i >= 0; i -= 2) q.push(l[i], l[i + 1]); return q; };
      if (!chains.length) { const ld = landAt(x0 + 1e-4, z0 + 1e-4);
        if (sea) { if (!ld) out.push({ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: isl }); else for (const l of lks) out.push({ p: rv(l), holes: [] }); }
        else { if (ld) out.push({ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: lks }); else for (const l of isl) out.push({ p: l, holes: [] }); } return out; }
      for (const c0 of chains) {
        if (c0.used) continue; const p = []; let ch = c0, guard = 0;
        while (ch && !ch.used && guard++ < 400) {
          ch.used = true; for (let i = 0; i < ch.p.length; i++) p.push(ch.p[i]);
          let best = null, bd = 9; for (const o of chains) { let d = o.ui - ch.uo; d -= Math.floor(d / 4) * 4; if (d < bd) { bd = d; best = o; } }
          for (let k = Math.floor(ch.uo) + 1; k <= ch.uo + bd; k++) p.push(CX[k & 3], CZ[k & 3]);
          ch = best;
        }
        if (p.length >= 6) out.push({ p, holes: [] });
      }
      const into = l => { for (const o of out) if (pip(o.p, l[0], l[1])) { o.holes.push(l); return; } };
      if (sea) { for (const l of isl) into(l); for (const l of lks) out.push({ p: rv(l), holes: [] }); } else { for (const l of isl) out.push({ p: l, holes: [] }); for (const l of lks) into(l); }
      return out;
    }

    // ---- the inland water, the beaches, the soft shore, the cliffs, the decks, the yards: filed on a coarse grid; the places' tops on the fine one; the questions ----
    const nearShore = new Set();   // the grid's cells with shore in them or beside them
    const FG = 8, files = { water: new Map(), beach: new Map(), cliff: new Map(), deck: new Map(), yard: new Map(), soft: new Map() }, THIN = 0.14;
    function file(key, r, pad) { const b = r.box, M = files[key]; for (let i = Math.floor((b[0] - pad) / FG); i <= Math.floor((b[2] + pad) / FG); i++) for (let j = Math.floor((b[1] - pad) / FG); j <= Math.floor((b[3] + pad) / FG); j++) { const k = sk(i, j); let l = M.get(k); if (!l) M.set(k, l = []); l.push(r); } }
    const filed = (key, x, z) => files[key].get(sk(Math.floor(x / FG), Math.floor(z / FG)));
    const inList = (key, x, z) => { const l = filed(key, x, z); if (l) for (const r of l) { const b = r.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return r; } return null; };
    const inWater = (x, z) => !!inList('water', x, z), onDeck = (x, z) => !!inList('deck', x, z), inYard = (x, z) => !!inList('yard', x, z);
    const nearList = (key, x, z, d) => { const l = filed(key, x, z); if (l) for (const r of l) { const b = r.box; if (x > b[0] - d && x < b[2] + d && z > b[1] - d && z < b[3] + d && (pip(r.p, x, z) || edgeD2(r.p, x, z) < d * d)) return true; } return false; };
    // the least squared distance from a point to the shore's segments filed in its cell and the eight round it (Infinity: none there)
    const shoreD2 = (x, z) => { let m = Infinity; const i0 = ci(x), j0 = ci(z); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1]; if (isArt(r, k)) continue; const k2 = (k + 1) % r.n, d = segD2(x, z, r.p[k * 2], r.p[k * 2 + 1], r.p[k2 * 2], r.p[k2 * 2 + 1]); if (d < m) m = d; } } return m; };
    const wet1 = (x, z) => inWater(x, z) || (reach(x, z) && !landAt(x, z) && !onDeck(x, z));
    // (bare: also the working waterfront's yards, where no made-up house or tree stands)
    C.wet = (x, z, r, bare) => { if (!C.asked) return false; if (wet1(x, z) || (bare && inYard(x, z))) return true; if (!(r > 0)) return false; return wet1(x + r, z) || wet1(x - r, z) || wet1(x, z + r) || wet1(x, z - r); };
    // does a box of the map hold any shore or water (what was made there before the questions could be asked is made again)
    C.touches = (x0, z0, x1, z1) => { if (hasShore && x0 < xE && nSeg(Math.max(x0, xW), z0, x1, z1) > 0) return true; for (let i = Math.floor(x0 / FG); i <= Math.floor(x1 / FG); i++) for (let j = Math.floor(z0 / FG); j <= Math.floor(z1 / FG); j++) for (const key of ['water', 'deck']) for (const r of files[key].get(sk(i, j)) || []) { const b = r.box; if (b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0) return true; } return false; };
    // real land (no lake) or a pier's deck: a real building may stand there; y: the ground there
    C.dry = (x, z) => C.asked && ((reach(x, z) && landAt(x, z) && !inWater(x, z)) || onDeck(x, z));
    C.y = (x, z) => { if (!C.asked) return LT + 0.04; const d = inList('deck', x, z); if (d) return d.y != null ? d.y : d.float ? 0.03 : LT + FLAT.deck; const q = raised(x, z); return q && q.i >= 0 ? q.y : LT + 0.04; };
    C.reach = () => hasShore ? [xW, zN, xE - 1, zS] : null;

    // the places' tops: their rings as flat arrays, every segment filed on the grid (the places of the Bay), for the nearest top to a point
    const TP = [], TI = new Map();
    function* topIndex() {
      for (let i = 0; i < env.n; i++) { const bb = env.BB[i]; if (!hasShore || !bb || !(bb[0] < xE + 2 && bb[2] > xW && bb[3] > zN - 2 && bb[1] < zS + 2)) continue; const tops = env.tops(i); if (!tops) continue; const T = TP[i] = [];
        for (const piece of tops) for (let q = 0; q < piece.length; q++) { const r = piece[q], p = []; for (const pt of r) p.push(pt[0], pt[1]); if (p.length < 6) continue; T.push({ p, hole: q > 0, box: boxOf(p) });
          for (let a = 0, n = p.length, b = n - 2; a < n; b = a, a += 2) { const ax = p[b], az = p[b + 1], bx = p[a], bz = p[a + 1]; for (let x = ci(Math.min(ax, bx)); x <= ci(Math.max(ax, bx)); x++) for (let z = ci(Math.min(az, bz)); z <= ci(Math.max(az, bz)); z++) { const k = sk(x, z); let l = TI.get(k); if (!l) TI.set(k, l = []); l.push(i, ax, az, bx, bz); } } }
        if (!(i & 7)) yield; }
    }
    const inTopAt = (i, x, z) => { const T = TP[i]; if (!T) return env.inTop(i, x, z); let c = false; for (const t of T) { const b = t.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(t.p, x, z)) c = !c; } return c; };
    // the nearest place's top within d of a point (its edge): [i, distance] or null
    function topNear(x, z, d) {
      let best = -1, bd = d * d; for (let i = ci(x - d); i <= ci(x + d); i++) for (let j = ci(z - d); j <= ci(z + d); j++) { const l = TI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 5) { const dd = segD2(x, z, l[q + 1], l[q + 2], l[q + 3], l[q + 4]); if (dd < bd) { bd = dd; best = l[q]; } } }
      return best >= 0 ? [best, Math.sqrt(bd)] : null;
    }
    // the real land's ground at a point: null water; { i: -1 } low; { i, y, top } built up to place i's ground (top: under its block)
    const RC = new Map(), LOWQ = { i: -1 }, SFC = Geom.proj([-122.44, 37.76]), NEAR_R = 150;   // (the land is built up only near the city, within about 21 km; further off the low land of the prototype)
    function raised(x, z) {
      const key = Math.round(x * 256) * 1048576 + Math.round(z * 256); let q = RC.get(key); if (q !== undefined) return q;
      q = null;
      if (reach(x, z) && landAt(x, z)) {
        const h = env.hoodAt(x, z);
        if (h >= 0 && TP[h] && inTopAt(h, x, z)) q = { i: h, y: env.hAt(h, x, z), top: true };
        else if (env.piers === 'low' || Math.hypot(x - SFC[0], z - SFC[1]) > NEAR_R || nearList('beach', x, z, 0.45) || nearList('soft', x, z, 0.16) || inYard(x, z) || shoreD2(x, z) > RAISE_S * RAISE_S || thinAt(x, z)) q = LOWQ;
        else { const t = topNear(x, z, RAISE_D); q = t ? { i: t[0], y: env.hAt(t[0], x, z), top: false } : LOWQ; }
      }
      if (RC.size > 400000) RC.clear(); RC.set(key, q); return q;
    }
    const TW = 0.062, thinAt = (x, z) => reach(x, z) && ((!landAt(x + TW, z) && !landAt(x - TW, z)) || (!landAt(x, z + TW) && !landAt(x, z - TW)) || (!landAt(x + TW * 0.7, z + TW * 0.7) && !landAt(x - TW * 0.7, z - TW * 0.7)) || (!landAt(x + TW * 0.7, z - TW * 0.7) && !landAt(x - TW * 0.7, z + TW * 0.7)));   // (a strip of land narrower than about 17 m between two waters: a dock or a pier the shoreline takes in, drawn low, not built up)
    const groundAt = (x, z) => { const q = raised(x, z); return q ? q.i >= 0 ? q.y : LT : null; };
    const len = r => { if (r.len == null) { let l = 0; for (let i = 2; i < r.p.length; i += 2) l += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]); r.len = l; } return r.len; };

    // ---- the work ----
    C.job = function* () {
      // 1. the data, a list at a time
      for (const a of data.areas) for (const key of ['shore', 'water', 'beach', 'pier', 'cliff', 'soft']) { const rd = reader(a, key, data.names, recs); while (!rd(1.2)) yield; yield; }
      for (const r of recs) { (R[r.list] || (R[r.list] = [])).push(r); r.box = boxOf(r.p); }
      for (const k in R) C.n[k] = R[k].length;
      if (!recs.length) throw new Error('no shape of the coast could be read');
      yield; C.step = 'index'; yield* shoreIndex(); yield;
      // (a dry flood basin is no lake; water that lies on the sea side of the shore, a channel, is the sea's)
      R.water = (R.water || []).filter(r => r.p.length >= 6 && !/detention basin/i.test(r.name));
      { let q = 0; for (const r of R.water) { if (!(q++ & 31)) yield; if (r.area === 'bay' && hasShore) { let on = 0, m = 0; for (let i = 0; i < r.p.length; i += 2) { if (!reach(r.p[i], r.p[i + 1])) continue; m++; if (landAt(r.p[i], r.p[i + 1])) on++; } r.sea = m > 0 && on < m * 0.5; r.inland = m * 2 === r.p.length && on === m; } } }
      // the lakes wholly on the real land, apart from each other: rings of the index (holes in the land: cut, landAt), lying below their banks
      if (hasShore) { const acc = []; for (const r of R.water) { if (r.sea || !r.inland || r.area !== 'bay' || Math.abs(area2(r.p)) < 0.004) continue; const b = r.box; if (acc.some(o => o.box[0] < b[2] && o.box[2] > b[0] && o.box[1] < b[3] && o.box[3] > b[1] && (pip(o.p, r.p[0], r.p[1]) || pip(r.p, o.p[0], o.p[1])))) continue; acc.push(r); }
        for (const r of acc) { const g = { p: r.p, art: -1, name: r.name, lake: r }; orient(g, false); r.ix = true; r.ring = g; rings.push(g); } C.n.lakesIx = acc.length; yield* index(); yield; }
      for (const r of R.water) if (!r.sea) file('water', r, 0);
      yield;
      for (const r of R.beach || []) if (r.p.length >= 6) file('beach', r, 0.5);
      for (const r of R.cliff || []) file('cliff', r, 1.2);
      for (const r of R.soft || []) if (r.p.length >= 6) file('soft', r, 0.3);
      for (const r of R.pier || []) if ((r.a & 1) && !(r.a >> 1) && r.p.length >= 6 && r.area === 'bay') file('deck', r, 0);
      R.yard = env.yards === false ? [] : YARDS.map(l => { const p = new Float32Array(l.length * 2); l.forEach((q, k) => { const m = Geom.proj(q); p[k * 2] = m[0]; p[k * 2 + 1] = m[1]; }); return { p, a: 0, box: boxOf(p), area: 'bay', list: 'yard' }; }); for (const r of R.yard) file('yard', r, 0);
      for (const r of R.beach || []) r.big = Math.abs(area2(r.p)) > 1;   // (2 hectares: a beach this large gets a sand slope where it lies along a block's edge; a pocket beach under a cliff does not)
      { let q = 0; for (const k of SI.keys()) { if (!(q++ & 255)) yield; const i = Math.floor(k / 8192), j = k - i * 8192; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) nearShore.add(sk(i + a, j + b)); } }
      C.step = 'tops'; yield* topIndex(); yield;
      // a pier's deck: flush with the ground it leaves where that is a block or the built-up waterfront, else low (each lake's level likewise: its lowest bank)
      { let q = 0; for (const r of R.pier || []) { if (!(q++ & 15)) yield; if (r.area !== 'bay' || (r.a >> 1) === 1) continue; let hi = -1; const n = r.p.length / 2, step = (r.a & 1) ? 1 : Math.max(1, n - 1);
          for (let k = 0; k < n; k += step) { const x = r.p[k * 2], z = r.p[k * 2 + 1]; for (const [dx, dz] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) { const g = raised(x + dx, z + dz); if (g && g.i >= 0 && g.y > hi) hi = g.y; } }
          const wide = (r.a & 1) && Math.abs(area2(r.p)) > 0.05 && 2 * Math.abs(area2(r.p)) / (len(r) + Math.hypot(r.p[0] - r.p[r.p.length - 2], r.p[1] - r.p[r.p.length - 1])) > 0.045;   // (a wharf at least about 13 m wide and 1,000 m² in area)
          r.y = hi > LT + 0.06 && wide && env.piers !== 'low' ? hi : null; r.float = !wide; } }   // (a dock, narrower or smaller: afloat at the water, as marinas' are; ?m3d-pier=low: every wharf low, as the prototype drew them)
      for (const g of rings) if (g.lake) { let lo = Infinity; for (let k = 0; k < g.n; k++) { const x = g.p[k * 2], z = g.p[k * 2 + 1]; for (const [dx, dz] of [[0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]]) { const y = groundAt(x + dx, z + dz); if (y != null && y < lo) lo = y; } if (!(k & 127)) yield; } g.lv = (lo < Infinity ? lo : LT) - LAKE_D; }
      C.asked = true; yield;

      // 2. the real land: squares of 32 cut down where the shore is busy; near a block along the shore, finer, each point on the ground it is built up to
      if (hasShore) { C.step = 'land'; let nt = 0;
        const nearTop = (x, z, s) => { for (let i = ci(x - RAISE_D); i <= ci(x + s + RAISE_D); i++) for (let j = ci(z - RAISE_D); j <= ci(z + s + RAISE_D); j++) if (TI.has(sk(i, j))) return true; return false; };
        const stack = []; for (let x = Math.floor(xW / 32) * 32 + O; x < xE - 1; x += 32) for (let z = Math.floor(zN / 32) * 32 + O; z < zS; z += 32) stack.push([x, z, 32]);
        const low = new Map(), lowV = (x, z) => { const key = Math.round(x * 65536) * 33554432 + Math.round(z * 65536); let id = low.get(key); if (id == null) { id = v(x, LT, z, 0, 1, 0, LAND); low.set(key, id); } return id; };
        const upV = (x, z, q) => { const key = (Math.round(x * 65536) * 33554432 + Math.round(z * 65536)) * 2 + (q.top ? 1 : 0); let id = low.get(key + 'u' + q.i); if (id == null) { const d = 0.03, gx = (env.hAt(q.i, x + d, z) - env.hAt(q.i, x - d, z)) / (2 * d), gz = (env.hAt(q.i, x, z + d) - env.hAt(q.i, x, z - d)) / (2 * d), l = Math.hypot(gx, 1, gz);
          id = v(x, q.top ? q.y - 0.012 : q.y, z, -gx / l, 1 / l, -gz / l, TOPF, 0, q.i); low.set(key + 'u' + q.i, id); } return id; };   // (a point of the built-up land, shared by its triangles of the same place)
        while (stack.length) { const [x, z, s] = stack.pop(), x1 = Math.min(x + s, xE - 1), c = nSeg(x, z, x1, z + s), fine = c > 0 && nearTop(x, z, s);
          if (s === 32) { rk = Math.round(x / 32) * 8192 + Math.round(z / 32); if (c > 0 && !roots.has(rk)) { const V = []; for (const o of cut(x, z, x1, z + s, false)) { if (Math.abs(area2(o.p)) < 0.4) continue; const holes = o.holes.filter(h => Math.abs(area2(h)) > 0.4).map(h => simp(h, x, z, x1, z + s, 0.4)); if (!flat(simp(o.p, x, z, x1, z + s, 0.4), LT - 0.003, LAND, V, holes)) flat(o.p, LT - 0.003, LAND, V, o.holes); } roots.set(rk, { x: x + 16, z: z + 16, v: V, leaves: [] }); yield; } }
          if ((c > 24 || fine) && s > G) { const hs = s / 2; for (const [dx, dz] of [[0, 0], [hs, 0], [0, hs], [hs, hs]]) if (x + dx < xE - 1) stack.push([x + dx, z + dz, hs]); continue; }
          const pcs = cut(x, z, x1, z + s, false), F = [], Cq = [], Vq = [], coarse = () => { for (const [to, tol, least] of [[Cq, 0.09, 0]]) for (const o of pcs) { const k = o.p.length <= 16 && Math.abs(area2(o.p)) < 0.06 ? ROCK : LAND; if (k === ROCK && s > 4) continue; if (least && Math.abs(area2(o.p)) < least) continue; const holes = o.holes.filter(h => !least || Math.abs(area2(h)) > least).map(h => simp(h, x, z, x1, z + s, tol)); if (!flat(simp(o.p, x, z, x1, z + s, tol), LT - 0.002, k, to, holes)) flat(o.p, LT - 0.002, k, to, o.holes); } };
          const under = (qx, qz) => { const h = env.hoodAt(qx, qz); return h >= 0 && TP[h] && inTopAt(h, qx, qz) ? h : -1; };
          if (!c || (pcs.length === 1 && pcs[0].p.length === 8 && !pcs[0].holes.length)) { if (pcs.length) { const h = under(x + s / 2, z + s / 2); if (h >= 0 && [[x, z], [x1, z], [x, z + s], [x1, z + s]].every(([qx, qz]) => under(qx + (x + s / 2 - qx) * 0.02, qz + (z + s / 2 - qz) * 0.02) === h)) { yield; continue; } }   // (wholly under one block: nobody sees it)
            if (roots.has(rk) && s < 32) { for (const o of pcs) nt += flat(o.p, LT, LAND, F, o.holes); if (F.length) LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: F, root: rk }); yield; continue; }
            for (const o of pcs) nt += flat(o.p, LT, LAND, base, o.holes); yield; continue; }   // (a square the shore does not pass through: land or water)
          if (!fine) { for (const o of pcs) nt += flat(o.p, LT, o.p.length <= 16 && Math.abs(area2(o.p)) < 0.06 ? ROCK : LAND, F, o.holes); yield; coarse(); LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: Cq, root: rk }); yield; continue; }   // (a rock in the sea: rock)
          low.clear(); let w = 0; const sq = sinkAt(x + s / 2, z + s / 2, 0);
          for (const o of cut(x, z, x1, z + s, false)) { let f; try { f = ears(o.p, o.holes); } catch (e) { continue; } const all = o.holes.length ? [].concat(o.p, ...o.holes) : o.p;
            const at = (px, pz, gx, gz) => raised(px, pz) || raised(px + (gx - px) * 0.04, pz + (gz - pz) * 0.04) || LOWQ;
            const put = (ax, az, bx, bz, cx, cz, d) => { if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-9) return;
              const l1 = (bx - ax) ** 2 + (bz - az) ** 2, l2 = (cx - bx) ** 2 + (cz - bz) ** 2, l3 = (ax - cx) ** 2 + (az - cz) ** 2, m = Math.max(l1, l2, l3), gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3;
              const P = [at(ax, az, gx, gz), at(bx, bz, gx, gz), at(cx, cz, gx, gz)];
              if (P[0].top && P[1].top && P[2].top) { if (m < 0.1 || d > 8) return; const g = raised(gx, gz); if (g && g.top) return; }   // (under a block: not drawn)
              if (P[0].i < 0 && P[1].i < 0 && P[2].i < 0) { const g = raised(gx, gz); if (m < 0.03 || d > 8 || !g || g.i < 0) { if (!g || g.i < 0 || m < 0.03 || d > 8) { tri(F, lowV(ax, az), lowV(bx, bz), lowV(cx, cz)); nt++; return; } } }
              if (m > 0.09 && d < 14) { if (m === l1) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; put(ax, az, mx, mz, cx, cz, d + 1); put(mx, mz, bx, bz, cx, cz, d + 1); } else if (m === l2) { const mx = (bx + cx) / 2, mz = (bz + cz) / 2; put(ax, az, bx, bz, mx, mz, d + 1); put(ax, az, mx, mz, cx, cz, d + 1); } else { const mx = (cx + ax) / 2, mz = (cz + az) / 2; put(ax, az, bx, bz, mx, mz, d + 1); put(mx, mz, bx, bz, cx, cz, d + 1); } return; }
              if (P[0].top && P[1].top && P[2].top) return; if (onDeck(gx, gz) && (P[0].i >= 0 || P[1].i >= 0 || P[2].i >= 0)) return;   // (a pier the shoreline takes in: its deck is drawn with the piers)
              nt++; if (P[0].i < 0 && P[1].i < 0 && P[2].i < 0) { tri(F, lowV(ax, az), lowV(bx, bz), lowV(cx, cz)); return; }
              const X = [ax, bx, cx], Z = [az, bz, cz], ids = P.map((q, k) => q.i < 0 ? lowV(X[k], Z[k]) : upV(X[k], Z[k], q)); tri(sq, ids[0], ids[1], ids[2]); };
            for (let q = 0; q < f.length; q += 3) { put(all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1], 0); if (++w > 4) { w = 0; yield; } } }
          coarse(); LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: Cq, root: rk }); yield; }
        C.n.landTris = nt;
        // the shore's edge: a quay wall where the land is built up (the place's colours; rock at a cliff), else a short bank; none under a block. The wash's
        // lines and the sea's shore lines for its texture
        C.step = 'bank';
        for (const r of rings) { const sgn = (() => { for (let k = 0; k < r.n; k++) { const j = (k + 1) % r.n, dx = r.p[j * 2] - r.p[k * 2], dz = r.p[j * 2 + 1] - r.p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 0.2 || isArt(r, k)) continue; const mx = (r.p[k * 2] + r.p[j * 2]) / 2, mz = (r.p[k * 2 + 1] + r.p[j * 2 + 1]) / 2; return landAt(mx + dz / l * 0.03, mz - dx / l * 0.03) ? -1 : 1; } return 1; })();   // (which side the water is on)
          const lv = r.lake ? r.lv : -0.03, bk = r.n <= 8 && Math.abs(area2(r.p)) < 0.06 ? ROCKD : BANK;   // (a rock in the sea)
          const W = 0.075, pair = new Map(), at = (k) => { let q = pair.get(k); if (q) return q; const a = (k + r.n - 1) % r.n, c = (k + 1) % r.n; let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1, nx = sgn * dz / l, nz = -sgn * dx / l, x = r.p[k * 2], z = r.p[k * 2 + 1], H = LT - lv, il = 1 / Math.hypot(W, H);
            q = [v(x, LT, z, nx * H * il, W * il, nz * H * il, bk), v(x + nx * W, lv, z + nz * W, nx * H * il, W * il, nz * H * il, bk), nx, nz]; pair.set(k, q); return q; };   // (a point's two vertices, shared by the segments that meet there)
          let run = null; const endRun = () => { if (run && run.p.length >= 4 && !r.lake) washL.push(run); run = null; }, sea = [];
          for (let k = 0; k < r.n; k++) { if (!(k & 63)) yield; if (isArt(r, k)) { endRun(); if (sea.length > 1) seaL.push(sea.splice(0)); else sea.length = 0; continue; } const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4) continue;
            if (!r.lake) { if (!sea.length) sea.push([ax, az]); sea.push([bx, bz]); }
            const mx = (ax + bx) / 2, mz = (az + bz) / 2, nx = sgn * dz / l, nz = -sgn * dx / l, g = raised(mx - nx * 0.03, mz - nz * 0.03) || raised(mx - nx * 0.08, mz - nz * 0.08);
            let kd = 0;   // 1 a quay, 2 a bank; (0: under a block, or a pier's edge: drawn with the piers)
            if ((g && g.top) || onDeck(mx - nx * 0.03, mz - nz * 0.03)) kd = 0; else if (g && g.i >= 0) kd = 1; else { const h = env.hoodAt(mx, mz); kd = h >= 0 && TP[h] && inTopAt(h, mx - nx * 0.03, mz - nz * 0.03) ? 0 : 2; }
            if (kd === 1) { const rock = nearList('cliff', mx, mz, 0.6), ya = env.hAt(g.i, ax, az), yb = env.hAt(g.i, bx, bz); wall(sinkAt(mx, mz, 0), ax, az, bx, bz, nx, nz, ya, yb, lv, rock ? null : COPE, rock ? ROCK : QUAY, 0, rock ? null : g.i);
              if (!r.lake && !rock && l > 0.02) { r.lampD = (r.lampD || 0) + l; if (r.lampD > 0.6) { r.lampD = 0; lamp([mx - nx * 0.025, Math.max(ya, yb) + 0.035, mz - nz * 0.025, 0.9]); } } }
            else if (kd === 2) { const A = at(k), Bq = at(j), s = sinkAt(mx, mz, 1); triN(s, A[0], A[1], Bq[0], A[2], A[3]); triN(s, Bq[0], A[1], Bq[1], A[2], A[3]); }
            // the wash: a soft band along the low shore (1), a thin dark line at a quay's foot (-1); s says which way the water lies
            const wk = kd === 2 ? 1 : -1; if (!run || run.k !== wk) { endRun(); run = { k: wk, s: sgn, p: [ax, az] }; } run.p.push(bx, bz); }
          endRun(); if (sea.length > 1) seaL.push(sea); }
        yield;
      }

      // 3. the flat shapes on the low land (and over the water): marsh and mud, sand, the yards, the lakes outside the index; the lakes of the index
      C.step = 'flat';
      for (const r of R.soft || []) { if (r.p.length < 6) continue; const b = r.box, big = Math.abs(area2(r.p)) > 6; flat(Array.from(r.p), LT + FLAT.soft, r.a === 0 ? MARSH : MUD, big ? base : sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield; }
      for (const r of R.beach || []) { if (r.p.length < 6) continue; const b = r.box; flat(Array.from(r.p), LT + FLAT.beach, SAND, sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield; }
      for (const r of R.yard) { yield* yard(r); }
      for (const r of R.water) { if (r.sea || r.ix) continue; const b = r.box, big = r.area === 'bay' && Math.abs(area2(r.p)) > 6, y = (r.area === 'bay' ? LT : env.farY) + FLAT.water; flat(Array.from(r.p), y, WATER, big ? base : sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield; }
      // the lakes of the index: their surfaces, below their banks (the sea's material: js/map3d.js); one on a block's top rises with it
      for (const g of rings) if (g.lake) { let f; try { f = ears(Array.from(g.p)); } catch (e) { continue; } const b = lake.pos.length / 3; for (let k = 0; k < g.n; k++) lake.pos.push(g.p[k * 2], g.lv, g.p[k * 2 + 1]); for (let q = 0; q < f.length; q += 3) lake.idx.push(b + f[q], b + f[q + 2], b + f[q + 1]);
        let h = -1; if (f.length) { const gx = (g.p[f[0] * 2] + g.p[f[1] * 2] + g.p[f[2] * 2]) / 3, gz = (g.p[f[0] * 2 + 1] + g.p[f[1] * 2 + 1] + g.p[f[2] * 2 + 1]) / 3; h = env.hoodAt(gx, gz); if (h >= 0 && !(TP[h] && inTopAt(h, gx, gz))) h = -1; } lake.by.push([h, b, lake.pos.length / 3, g.lv, lake.idx.length - f.length, f.length, (g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2, Math.hypot(g.box[2] - g.box[0], g.box[3] - g.box[1]) / 2]); yield; }
      yield;

      // 4. on the blocks, a place at a time (its vertices together: they rise with it): water cut out with quay walls, sand, marsh, decks, yards, slopes
      C.step = 'places'; while (env.fineBusy && env.fineBusy()) yield;
      const meshes = [['fine', env.mesh && env.mesh('fine')], ['tile', env.mesh && env.mesh('tile')]].filter(m => m[1]);
      for (let i = 0; i < env.n; i++) { const v0 = kind.length; tier = 2; yield* place(i, meshes); if (kind.length > v0) lifts.push([i, v0, kind.length]); }
      tier = 0;

      // 5. the piers: flush decks on walls with their lamps, low decks with low sides, rock ridges
      C.step = 'piers'; { let np = 0;
        for (const r of R.pier || []) { if (!(np++ & 3) || r.p.length > 120) yield; const shape = r.a & 1, kd = r.a >> 1, b = r.box, fl = r.y != null, fo = !!r.float && !kd, yb = (r.area === 'bay' ? LT : env.farY), y = fl ? r.y + 0.004 : fo ? 0.026 : yb + FLAT.deck;   // (fo: a dock afloat beside a quay)
          const big = fl || len(r) > 1.2 || (shape && Math.abs(area2(r.p)) > 0.02), s = sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, big ? 0 : 1);
          if (shape) { if (r.p.length < 6) continue; const ar = Math.abs(area2(r.p)); if (env.piers === 'big' && ar < 0.05) continue;
            const p = Array.from(r.p), sg = area2(p) > 0 ? 1 : -1; flat(p, y, kd ? BREAK : DECK, s); let ld = 0;
            for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { if (!((i >> 1) & 31) && i) yield; const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l < 0.012) continue; const nx = sg * dz / l, nz = -sg * dx / l, mx = (p[i] + p[j]) / 2 + nx * 0.03, mz = (p[i + 1] + p[j + 1]) / 2 + nz * 0.03; if (r.area === 'bay' && reach(mx, mz) && landAt(mx, mz)) continue;   // (a side only where it stands in the water)
              const h = env.hoodAt(mx, mz); if (h >= 0 && TP[h] && inTopAt(h, mx, mz) && !C.sunk(mx, mz)) continue; if (onDeck(mx, mz)) continue;
              wall(s, p[j], p[j + 1], p[i], p[i + 1], nx, nz, y, y, fo ? 0.004 : -0.03, fl ? DECK : null, fl ? PILE : SIDE, 0, null);
              if (fl && !kd) { ld += l; while (ld > 0.3) { ld -= 0.3; const t = 1 - ld / l; lamp([p[j] + dx * t - nx * 0.02, y + 0.03, p[j + 1] + dz * t - nz * 0.02, 1]); } } }
            continue; }
          // a line: a deck of its kind's width (a pier 9 m, a groyne 8), a breakwater a low rock ridge 14 m wide
          if (len(r) < (env.piers === 'big' ? 150 : 45) * K) continue;
          const hw = (kd === 1 ? 7 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, L = [], Rr = [], Cc = [];
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (kd === 1) { L.push(v(x - dz * hw, -0.03, z + dx * hw, -dz * 0.6, 0.8, dx * 0.6, BREAK)); Cc.push(v(x, yb + 0.02, z, 0, 1, 0, BREAK)); Rr.push(v(x + dz * hw, -0.03, z - dx * hw, dz * 0.6, 0.8, -dx * 0.6, BREAK)); }
            else { L.push(v(x - dz * hw, y, z + dx * hw, 0, 1, 0, kd ? BREAK : DECK)); Rr.push(v(x + dz * hw, y, z - dx * hw, 0, 1, 0, kd ? BREAK : DECK)); } }
          let ld = 0;
          for (let k = 0; k + 1 < n; k++) { if (kd === 1) { tri(s, L[k], Cc[k], L[k + 1]); tri(s, Cc[k], Cc[k + 1], L[k + 1]); tri(s, Cc[k], Rr[k], Cc[k + 1]); tri(s, Rr[k], Rr[k + 1], Cc[k + 1]); continue; }
            tri(s, L[k], Rr[k], L[k + 1]); tri(s, Rr[k], Rr[k + 1], L[k + 1]); const ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[k * 2 + 2], bz = r.p[k * 2 + 3], dl = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / dl, nz = -(bx - ax) / dl;
            if (r.area === 'bay' && reach(ax, az) && landAt((ax + bx) / 2, (az + bz) / 2)) continue;
            for (const sd of [1, -1]) wall(s, ax + nx * hw * sd, az + nz * hw * sd, bx + nx * hw * sd, bz + nz * hw * sd, nx * sd, nz * sd, y, y, fo ? 0.004 : -0.03, null, fl ? PILE : SIDE, 0, null);
            if (fl && !kd) { ld += dl; while (ld > 0.32) { ld -= 0.32; const t = 1 - ld / dl; lamp([ax + (bx - ax) * t + nx * hw * 0.6, y + 0.03, az + (bz - az) * t + nz * hw * 0.6, 1]); } } }
        } }
      yield;

      C.step = 'pack'; const n = kind.length, M = C._made = { n, lifts, liftW: Float32Array.from(liftW), kind: Uint8Array.from(kind), vp: Int16Array.from(vp), vs: Float32Array.from(vs), rem: { tile: Int32Array.from(rem.tile), fine: Int32Array.from(rem.fine) }, lake: { pos: Float32Array.from(lake.pos), idx: Uint32Array.from(lake.idx), by: lake.by }, lamps, wash: washL, sea: seaL, LS: LS.map(e => ({ x: e.x, z: e.z, s: e.s, f: Uint32Array.from(e.f), c: Uint32Array.from(e.c) })), roots: [...roots.values()].map(r => ({ x: r.x, z: r.z, v: Uint32Array.from(r.v), leaves: Int32Array.from(LS.map((e, q) => e.root === Math.round((r.x - 16) / 32) * 8192 + Math.round((r.z - 16) / 32) ? q : -1).filter(q => q >= 0)) })) }; yield;
      M.P = new Float32Array(pos); yield; M.N = new Int8Array(n * 3); for (let k = 0; k < n * 3; k++) { if (!(k & 32767)) yield; M.N[k] = Math.round(clamp(nor[k], -1, 1) * 127); }
      { const byP = new Map(); for (let k = 0; k < n; k++) { const p = vp[k]; if (!(k & 32767)) yield; if (p < 0) continue; let l = byP.get(p); if (!l) byP.set(p, l = []); l.push(k); } M.byP = new Map([...byP].map(([p, l]) => [p, Int32Array.from(l)])); }
      M.base = Uint32Array.from(base); yield; M.squares = []; const nd = [0, 0, 0], E0 = new Uint32Array(0); let q = 0; for (const k of new Set([...det[0].keys(), ...det[1].keys(), ...det[2].keys()])) { if (!(q++ & 15)) yield; const t = det.map((D, m) => { const a = D.get(k); if (a) nd[m] += a.length / 3; return a ? Uint32Array.from(a) : E0; }); M.squares.push({ x: (Math.floor(k / 8192) + 0.5) * CH, z: (k % 8192 + 0.5) * CH, idx: t[0], fine: t[1], top: t[2] }); }
      C.step = 'done'; C.done = true; C.n.verts = n; C.n.base = base.length / 3; C.n.flat = nd[0]; C.n.fine = nd[1]; C.n.onBlocks = nd[2]; C.n.squares = M.squares.length; C.n.removed = [rem.tile.length, rem.fine.length]; C.n.lamps = lamps.length; C.n.lakeTris = lake.idx.length / 3; C.n.chan = chan.size; C.n.lsFine = LS.reduce((a, e) => a + e.f.length / 3, 0); C.n.lsCoarse = LS.reduce((a, e) => a + e.c.length / 3, 0); C.n.lsFar = [...roots.values()].reduce((a, r) => a + r.v.length / 3, 0);
    };

    // a yard: the paved ground (on the low land; on a block, place lays it), lanes, and rows of container stacks along its long side
    function* yard(r) {
      const p = Array.from(r.p), b = r.box; flat(p, LT + FLAT.paved, PAVED, sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0));
      let best = 0, ux = 1, uz = 0; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l > best) { best = l; ux = dx / l; uz = dz / l; } }   // (the long axis: its longest edge)
      const wx = -uz, wz = ux, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, R2 = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2, SL = 110 * K, SW = 26 * K, GAPW = 12 * K, HT = 0.022;   // a block of stacks 110 m by 26, 12 m apart
      let seed = Math.round(cx * 977 + cz * 131) >>> 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; let w = 0;
      for (let a = -R2; a < R2; a += SW + GAPW) { const lane = Math.abs(Math.round(a / (SW + GAPW))) % 6 === 0;
        for (let t = -R2; t < R2; t += SL + 14 * K) { const x = cx + wx * a + ux * t, z = cz + wz * a + uz * t, x2 = x + ux * SL + wx * SW, z2 = z + uz * SL + wz * SW, mx = (x + x2) / 2, mz = (z + z2) / 2;
          if (!pip(r.p, x, z) || !pip(r.p, x2, z2) || !pip(r.p, x + ux * SL, z + uz * SL) || !pip(r.p, x + wx * SW, z + wz * SW)) continue; if (reach(mx, mz) && !landAt(mx, mz)) continue; if (++w > 40) { w = 0; yield; }
          const q = raised(mx, mz); if (!q) continue; const y0 = q.top ? q.y + EPS[PAVED] : q.i >= 0 ? q.y + FLAT.paved : LT + FLAT.paved, h = HT * (0.6 + Math.floor(rnd() * 3) * 0.33), k = lane ? LANE : [BOX1, BOX2, BOX3, BOX1][Math.floor(rnd() * 4)], s = sinkAt(mx, mz, 0);
          const P4 = [[x, z], [x + ux * SL, z + uz * SL], [x2, z2], [x + wx * SW, z + wz * SW]];
          if (lane) { flat([].concat(...P4), y0 + 0.002, LANE, s); continue; }
          const top = P4.map(([px, pz]) => v(px, y0 + h, pz, 0, 1, 0, k)); tri(s, top[0], top[1], top[2]); tri(s, top[0], top[2], top[3]);
          for (let e = 0; e < 4; e++) { const A = P4[e], B = P4[(e + 1) % 4], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1; let nx = dz / l, nz = -dx / l; if ((A[0] + dx / 2 - mx) * nx + (A[1] + dz / 2 - mz) * nz < 0) { nx = -nx; nz = -nz; }
            const a1 = v(A[0], y0 + h, A[1], nx, 0, nz, k, 0, null, 0.82), b1 = v(B[0], y0 + h, B[1], nx, 0, nz, k, 0, null, 0.82), a0 = v(A[0], y0, A[1], nx, 0, nz, k, 0, null, 0.6), b0 = v(B[0], y0, B[1], nx, 0, nz, k, 0, null, 0.6); triN(s, a1, a0, b1, nx, nz); triN(s, b1, a0, b0, nx, nz); } } }
    }

    // a shape p laid on place i's ground, its triangles split where the ground is not flat (norm: the ground's slope as the normal; skip(x, z): left out)
    const convex4 = p => { let s = 0; for (let a = 0; a < 8; a += 2) { const b = (a + 2) % 8, c = (a + 4) % 8, cr = (p[b] - p[a]) * (p[c + 1] - p[b + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[b]); if (cr > 1e-9) { if (s < 0) return false; s = 1; } else if (cr < -1e-9) { if (s > 0) return false; s = -1; } } return s !== 0; };
    function lay(i, p, k, sink, holes, norm, skip) {
      let f; const hs = holes && holes.length;
      if (!hs && p.length === 6) f = [0, 1, 2]; else if (!hs && p.length === 8 && convex4(p)) f = [0, 1, 2, 0, 2, 3]; else try { f = ears(p, holes); } catch (e) { return; }
      const all = hs ? [].concat(p, ...holes) : p, e = EPS[k] || 0.02, ids = new Map(), tinted = k === TOPF;
      const vid = (x, z) => { const key = Math.round(x * 4096) * 8388608 + Math.round(z * 4096); let id = ids.get(key); if (id == null) { const y = env.hAt(i, x, z); let nx = 0, ny = 1, nz = 0; if (norm) { const d = 0.02, gx = (env.hAt(i, x + d, z) - env.hAt(i, x - d, z)) / (2 * d), gz = (env.hAt(i, x, z + d) - env.hAt(i, x, z - d)) / (2 * d), l = Math.hypot(gx, 1, gz); nx = -gx / l; ny = 1 / l; nz = -gz / l; }
        id = v(x, y + e, z, nx, ny, nz, k, 1, tinted ? i : null); ids.set(key, id); } return id; };
      const put = (ax, az, bx, bz, cx, cz, d) => {
        if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-8) return;
        if (skip && d < 6) { const l = Math.max(Math.abs(bx - ax) + Math.abs(bz - az), Math.abs(cx - ax) + Math.abs(cz - az), Math.abs(cx - bx) + Math.abs(cz - bz)), s0 = skip((ax + bx + cx) / 3, (az + bz + cz) / 3);
          if (l > 0.05 && (s0 !== skip(ax, az) || s0 !== skip(bx, bz) || s0 !== skip(cx, cz) || s0 !== skip((ax + bx) / 2, (az + bz) / 2))) { const abx = (ax + bx) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, caz = (cz + az) / 2; put(ax, az, abx, abz, cax, caz, d + 1); put(abx, abz, bx, bz, bcx, bcz, d + 1); put(cax, caz, bcx, bcz, cx, cz, d + 1); put(abx, abz, bcx, bcz, cax, caz, d + 1); return; }
          if (s0) return; }
        if (d < 3) { const ya = env.hAt(i, ax, az), yb = env.hAt(i, bx, bz), yc = env.hAt(i, cx, cz), ym = env.hAt(i, (ax + bx + cx) / 3, (az + bz + cz) / 3), l = Math.max(Math.abs(bx - ax) + Math.abs(bz - az), Math.abs(cx - ax) + Math.abs(cz - az)), tol = Math.max(e * 0.4, 0.002);
          if (l > 0.1 && (Math.abs(ym - (ya + yb + yc) / 3) > tol || Math.abs(env.hAt(i, (ax + bx) / 2, (az + bz) / 2) - (ya + yb) / 2) > tol || Math.abs(env.hAt(i, (bx + cx) / 2, (bz + cz) / 2) - (yb + yc) / 2) > tol || Math.abs(env.hAt(i, (cx + ax) / 2, (cz + az) / 2) - (yc + ya) / 2) > tol)) { const abx = (ax + bx) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, caz = (cz + az) / 2; put(ax, az, abx, abz, cax, caz, d + 1); put(abx, abz, bx, bz, bcx, bcz, d + 1); put(cax, caz, bcx, bcz, cx, cz, d + 1); put(abx, abz, bcx, bcz, cax, caz, d + 1); return; } }
        tri(sink, vid(ax, az), vid(bx, bz), vid(cx, cz)); };
      for (let q = 0; q < f.length; q += 3) put(all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1], 0);
    }
    // the cells of the grid where water is cut out of a block: key → { the land pieces (once asked), the places whose tops are cut there }
    const chan = new Map();
    const waterAt = (x, z) => inWater(x, z) || (reach(x, z) && !landAt(x, z));
    // is the water at a point cut out of a block (js/map3d.js: the blocks' hairline rims over it are taken away)
    C.sunk = (x, z) => SINK > 0 && chan.has(sk(ci(x), ci(z))) && waterAt(x, z);
    const SINK_R = 140;   // (the water a block covers is cut out of it within about 20 km of the city; further off, where whole salt ponds and bays lie inside a town's outline, it is laid on the block's ground as before)
    function* place(i, meshes) {
      const bb = env.BB[i], tops = env.tops(i); if (!tops || !tops.length) return;
      const SINK = SINK0 && Math.hypot((bb[0] + bb[2]) / 2 - SFC[0], (bb[1] + bb[3]) / 2 - SFC[1]) < SINK_R ? SINK0 : 0;
      const bay = hasShore && !!TP[i] && bb[0] < xE - 1 && bb[2] > xW && bb[3] > zN && bb[1] < zS;
      // the place's top: its rings as flat arrays, and which cells its outline passes through
      const T = []; for (const piece of tops) for (let q = 0; q < piece.length; q++) { const r = piece[q], p = []; for (const pt of r) p.push(pt[0], pt[1]); if (p.length >= 6) T.push({ p, hole: q > 0, box: boxOf(p) }); }
      if (!T.length) return; const edge = new Set(); for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) for (let x = ci(Math.min(t.p[a], t.p[b])); x <= ci(Math.max(t.p[a], t.p[b])); x++) for (let z = ci(Math.min(t.p[a + 1], t.p[b + 1])); z <= ci(Math.max(t.p[a + 1], t.p[b + 1])); z++) edge.add(sk(x, z));
      const outer = T.filter(t => !t.hole), wb = [], bl = [], dk = [], yd = [];   // the water shapes, the beaches, the piers' decks and the yards whose box meets the place's
      { const seen = new Set(); for (let x = Math.floor(bb[0] / FG); x <= Math.floor(bb[2] / FG); x++) for (let z = Math.floor(bb[1] / FG); z <= Math.floor(bb[3] / FG); z++) { for (const [key, to] of [['water', wb], ['beach', bl], ['deck', dk], ['yard', yd]]) for (const r of files[key].get(sk(x, z)) || []) { if (seen.has(r)) continue; seen.add(r); const b = r.box; if (b[0] < bb[2] && b[2] > bb[0] && b[1] < bb[3] && b[3] > bb[1] && !(key === 'water' && r.ix) && !(key === 'deck' && SINK)) to.push(r); } } }
      const soft = (R.soft || []).filter(r => r.p.length >= 6 && r.box[0] < bb[2] && r.box[2] > bb[0] && r.box[1] < bb[3] && r.box[3] > bb[1]);
      const inT = (x, z) => { let c = false; for (const t of T) { const b = t.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(t.p, x, z)) c = !c; } return c; };
      // the piers that are lines: where one runs over this block, its deck on the block's ground
      { let w = 0; for (const r of R.pier || []) { if ((r.a & 1) || r.box[0] > bb[2] || r.box[2] < bb[0] || r.box[1] > bb[3] || r.box[3] < bb[1] || len(r) < (env.piers === 'big' ? 150 : 45) * K) continue; if (++w > 6) { w = 0; yield; }
          const kd = r.a >> 1, hw = (kd === 1 ? 6 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, k2 = kd ? BREAK : DECK; let pa = null, pb = null;
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (!inT(x, z) || (SINK && (chan.has(sk(ci(x), ci(z))) || waterAt(x, z)))) { pa = pb = null; continue; } const y = env.hAt(i, x, z) + 0.03, qa = v(x - dz * hw, y, z + dx * hw, 0, 1, 0, k2, 1), qb = v(x + dz * hw, y, z - dx * hw, 0, 1, 0, k2, 1);
            if (pa != null) { const s = sinkAt(x, z); tri(s, pa, pb, qa); tri(s, pb, qb, qa); } pa = qa; pb = qb; } } }
      // a shape in a cell, cut at the top's outline: whole inside the top; where the outline passes, its part in each triangle of the top's part of the cell
      const onTop = (p, x0, z0, x1, z1, key) => {
        if (!edge.has(key)) return inT((x0 + x1) / 2, (z0 + z1) / 2) ? [p] : [];
        const out = []; for (const t of outer) { if (t.box[0] > x1 || t.box[2] < x0 || t.box[1] > z1 || t.box[3] < z0) continue; const c = inBox(t.p, x0, z0, x1, z1); if (c.length < 6) continue; let f; try { f = ears(c); } catch (e) { continue; }
          for (let q = 0; q < f.length; q += 3) { const s = inTri(p, c[f[q] * 2], c[f[q] * 2 + 1], c[f[q + 1] * 2], c[f[q + 1] * 2 + 1], c[f[q + 2] * 2], c[f[q + 2] * 2 + 1]); if (s.length >= 6 && Math.abs(area2(s)) > 2e-5) out.push(s); } }
        return out; };
      const cx0 = ci(bb[0]), cx1 = ci(bb[2]), cz0 = ci(bb[1]), cz1 = ci(bb[3]);
      // the cells where the water this block covers is cut out of it: lake water in the top, or sea more than W0 from the shore (sampled along rows)
      const mine = [];
      if (bay && SINK) {
        const NS = 20, crossings = z => { const xs = []; for (const t of T) for (let a = 0, m = t.p.length, b = m - 2; a < m; b = a, a += 2) { const za = t.p[b + 1], zb = t.p[a + 1]; if ((za > z) !== (zb > z)) xs.push(t.p[b] + (z - za) * (t.p[a] - t.p[b]) / (zb - za)); } return xs.sort((u, q) => u - q); };
        for (let cz = cz0; cz <= cz1; cz++) { const z0 = cz * G + O; let rows = null;
          for (let cx = cx0; cx <= cx1; cx++) { const key = sk(cx, cz), x0 = cx * G + O;
            if (!SI.has(key) && !(edge.has(key) && reach(x0 + G / 2, z0 + G / 2)) && !(reach(x0 + G / 2, z0 + G / 2) && !landAt(x0 + G / 2, z0 + G / 2)) && !inWater(x0 + G / 2, z0 + G / 2)) continue;
            if (!rows) { rows = []; for (let j = 0; j < NS; j++) rows.push(crossings(z0 + (j + 0.5) * G / NS)); yield; }
            let hit = false; for (let j = 0; j < NS && !hit; j++) { const xs = rows[j], z = z0 + (j + 0.5) * G / NS; for (let q = 0; q < NS; q++) { const x = x0 + (q + 0.5) * G / NS; let c = false; for (const u of xs) { if (u > x) break; c = !c; } if (!c || !waterAt(x, z) || onDeck(x, z)) continue; if (inWater(x, z) || (shoreD2(x, z) >= W0 * W0 && !nearList('beach', x, z, 0.4))) { hit = true; break; } } }
            if (hit) { let c = chan.get(key); if (!c) chan.set(key, c = { land: null, x0, z0, ps: new Set() }); c.ps.add(i); mine.push(key); } } }
      }
      const landIn = c => c.land || (c.land = cut(c.x0, c.z0, c.x0 + G, c.z0 + G, false));
      if (mine.length) {
        const mset = new Set(mine);
        // the block's triangles over the water out of its index, the rest of each laid again in its colours (once: the close relief's when it has one); its
        // rounded edge and wall where they stand in the cut water (a channel's mouth; with SINK 2 a lake's only)
        let fineHas = false;
        for (const [name, M] of meshes) { const rg = M.range(i); if (!rg) continue; const [i0, i1] = rg, I = M.idx, Pq = M.pos, Kd = M.kind, Nr = M.nor, out = rem[name], layIt = !(name === 'tile' && fineHas); if (name === 'fine') fineHas = true; let w = 0;
          for (let t = i0; t + 2 < i1; t += 3) { if (++w > 60) { w = 0; yield; } const a = I[t], b = I[t + 1], c = I[t + 2]; if (a === b && b === c) continue;
            const ax = Pq[a * 3], az = Pq[a * 3 + 2], bx = Pq[b * 3], bz = Pq[b * 3 + 2], cx = Pq[c * 3], cz = Pq[c * 3 + 2];
            const X0 = ci(Math.min(ax, bx, cx)), X1 = ci(Math.max(ax, bx, cx)), Z0 = ci(Math.min(az, bz, cz)), Z1 = ci(Math.max(az, bz, cz)); let any = false;
            for (let x = X0; x <= X1 && !any; x++) for (let z = Z0; z <= Z1; z++) if (mset.has(sk(x, z))) { any = true; break; } if (!any) continue;
            if (Kd[a] === 0 && Kd[b] === 0 && Kd[c] === 0) {   // a triangle of the top
              const Tq = [ax, az, bx, bz, cx, cz], keep = []; let wa = 0;
              for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) { const x0 = x * G + O, z0 = z * G + O, P = inBox(Tq, x0, z0, x0 + G, z0 + G); if (P.length < 6) continue; const pa = Math.abs(area2(P));
                if (!mset.has(sk(x, z))) { keep.push(P); continue; } let la = 0;
                for (const o of landIn(chan.get(sk(x, z)))) { if (o.holes.length) { let f; try { f = ears(o.p, o.holes); } catch (e) { continue; } const all = [].concat(o.p, ...o.holes); for (let q = 0; q < f.length; q += 3) { const s = inConvex([all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1]], P); if (s.length >= 6) { la += Math.abs(area2(s)); keep.push(s); } } continue; }
                  const s = inConvex(o.p, P); if (s.length >= 6) { la += Math.abs(area2(s)); keep.push(s); } }
                wa += pa - la; }
              if (wa < 2e-5) continue; out.push(t); if (layIt) for (const s of keep) if (Math.abs(area2(s)) > 1e-7) lay(i, s, TOPF, sinkAt(s[0], s[1], 0), null, true, (x, z) => landAt(x, z) && thinAt(x, z));
            } else {
              const gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3; if (!mset.has(sk(ci(gx), ci(gz))) || !waterAt(gx, gz) || onDeck(gx, gz)) continue; if (SINK === 2 && !inWater(gx, gz)) continue;
              const nx = Nr[a * 3] + Nr[b * 3] + Nr[c * 3], nz = Nr[a * 3 + 2] + Nr[b * 3 + 2] + Nr[c * 3 + 2], nl = Math.hypot(nx, nz) || 1, qx = gx - nx / nl * (BEV + 0.06), qz = gz - nz / nl * (BEV + 0.06);
              if (inT(qx, qz) && waterAt(qx, qz)) out.push(t);
            } } }
        // the quay walls: along every stretch of shore in those cells whose land is on this top (or its rounded edge) and whose water is cut out, down to the water
        let chLv = Infinity; if (SINK === 2) { for (const key of mine) { const c = chan.get(key); for (let q = 0; q < 9; q++) { const x = c.x0 + (q % 3 + 0.5) * G / 3, z = c.z0 + (Math.floor(q / 3) + 0.5) * G / 3; if (inT(x, z)) chLv = Math.min(chLv, env.hAt(i, x, z)); } } chLv = (chLv < Infinity ? chLv : land.TOP0) - CH_D; }
        const chWater = [];   // (SINK 2: the channel's surface, its pieces in the top)
        for (const key of mine) { const c = chan.get(key), x0 = c.x0, z0 = c.z0, l = SI.get(key); let w = 0;
          const s0 = sinkAt(x0 + G / 2, z0 + G / 2, 0);
          if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1]; if (isArt(r, k)) continue; if (++w > 24) { w = 0; yield; } const k2 = (k + 1) % r.n; let ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[k2 * 2], bz = r.p[k2 * 2 + 1]; const tt = seg(ax, az, bx, bz, x0, z0, x0 + G, z0 + G); if (!tt) continue;
            const ex = ax + (bx - ax) * tt[1], ez = az + (bz - az) * tt[1]; ax += (bx - ax) * tt[0]; az += (bz - az) * tt[0]; bx = ex; bz = ez; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-5) continue;
            let nx = dz / L, nz = -dx / L; const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (landAt(mx + nx * 0.02, mz + nz * 0.02)) { nx = -nx; nz = -nz; }   // (out, towards the water)
            const li = inT(mx - nx * 0.03, mz - nz * 0.03) ? 0 : inT(mx - nx * (BEV + 0.05), mz - nz * (BEV + 0.05)) ? 1 : -1; if (li < 0 || onDeck(mx + nx * 0.03, mz + nz * 0.03)) continue;
            if (!r.lake && thinAt(mx - nx * 0.03, mz - nz * 0.03)) continue;   // (a dock the shoreline takes in: left to the water, its pier drawn afloat)
            const yf = r.lake ? r.lv : SINK === 2 ? chLv : -0.03, dr = li ? BEV * 0.6 : 0, ya = env.hAt(i, ax, az) - dr + 0.0015, yb = env.hAt(i, bx, bz) - dr + 0.0015, s = s0;
            const rock = !r.lake && nearList('cliff', mx, mz, 0.6); wall(s, ax, az, bx, bz, nx, nz, ya, yb, yf, rock ? null : COPE, rock ? ROCK : QUAY, 1, rock ? null : i);
            if (!r.lake && L > 0.02) { c.lampD = (c.lampD || 0) + L; if (c.lampD > 0.6) { c.lampD = 0; lamp([mx - nx * 0.025, Math.max(ya, yb) + 0.035, mz - nz * 0.025, 0.9]); } } }
          // where the water goes on into a cell of the top where it is not cut out (a narrow strip along the block's edge): a wall across it
          for (const [dx, dz, ax, az, bx, bz] of [[0, -1, x0, z0, x0 + G, z0], [1, 0, x0 + G, z0, x0 + G, z0 + G], [0, 1, x0 + G, z0 + G, x0, z0 + G], [-1, 0, x0, z0 + G, x0, z0]]) {
            if (mset.has(sk(ci(x0 + G / 2) + dx, ci(z0 + G / 2) + dz))) continue; const NSm = 40; let s0 = -1; yield;
            for (let q = 0; q <= NSm; q++) { const t = (q + 0.5) / NSm, x = ax + (bx - ax) * t, z = az + (bz - az) * t, on = q < NSm && inT(x - dx * 0.01, z - dz * 0.01) && waterAt(x, z) && !onDeck(x, z);
              if (on && s0 < 0) s0 = q; if (!on && s0 >= 0) { const t0 = s0 / NSm, t1 = q / NSm, px = ax + (bx - ax) * t0, pz = az + (bz - az) * t0, qx = ax + (bx - ax) * t1, qz = az + (bz - az) * t1; wall(sinkAt(px, pz, 0), px, pz, qx, qz, -dx, -dz, env.hAt(i, px, pz) + 0.0015, env.hAt(i, qx, qz) + 0.0015, SINK === 2 ? chLv : -0.03, COPE, QUAY, 1, i); s0 = -1; } } }
          if (SINK === 2) for (const o of cut(x0, z0, x0 + G, z0 + G, true)) for (const s of onTop(o.p, x0, z0, x0 + G, z0 + G, key)) if (!inWater(s[0] * 0.5 + s[2] * 0.25 + s[4] * 0.25, s[1] * 0.5 + s[3] * 0.25 + s[5] * 0.25)) chWater.push(s);
        }
        if (SINK === 2 && chWater.length) { const b0 = lake.pos.length / 3, ix0 = lake.idx.length; for (const s of chWater) { let f; try { f = ears(s); } catch (e) { continue; } const b = lake.pos.length / 3; for (let q = 0; q < s.length; q += 2) lake.pos.push(s[q], chLv, s[q + 1]); for (let q = 0; q < f.length; q += 3) lake.idx.push(b + f[q], b + f[q + 2], b + f[q + 1]); } const bb2 = env.BB[i]; lake.by.push([i, b0, lake.pos.length / 3, chLv, ix0, lake.idx.length - ix0, (bb2[0] + bb2[2]) / 2, (bb2[1] + bb2[3]) / 2, Math.hypot(bb2[2] - bb2[0], bb2[3] - bb2[1]) / 2]); }
      }

      if (bay || wb.length || bl.length || soft.length || dk.length || yd.length) {
        const rows = Array.from({ length: cz1 - cz0 + 1 }, () => []);
        for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) { const za = t.p[b + 1], zb = t.p[a + 1]; if (za === zb) continue; const lo = Math.min(za, zb), hi = Math.max(za, zb);
          for (let j = Math.max(cz0, Math.ceil((lo - O) / G - 0.5)); j <= cz1; j++) { const z = j * G + O + G / 2; if (z >= hi) break; if (z < lo) continue; rows[j - cz0].push(t.p[b] + (z - za) * (t.p[a] - t.p[b]) / (zb - za)); } }
        const feats = [[yd, PAVED], [wb, WATER], [bl, SAND], [soft, -1], [dk, DECK]].filter(f => f[0].length), ins = new Uint8Array(cx1 - cx0 + 1); let w = 0;
        for (let z = cz0; z <= cz1; z++) { const xs = rows[z - cz0].sort((u, q) => u - q), z0 = z * G + O, z1 = z0 + G, mz = z0 + G / 2; ins.fill(0);
          for (let m = 0; m + 1 < xs.length; m += 2) for (let x = Math.max(cx0, Math.ceil((xs[m] - O) / G - 0.5)); x <= cx1 && x * G + O + G / 2 < xs[m + 1]; x++) ins[x - cx0] = 1;
          for (let x = cx0; x <= cx1; x++) { const key = sk(x, z), has = edge.has(key); if (!has && !ins[x - cx0]) continue; if (++w > 12) { w = 0; yield; }
            const x0 = x * G + O, x1 = x0 + G, mx = x0 + G / 2, sink = sinkAt(mx, mz); let any = false;
            for (const [list] of feats) for (const r of list) { const b = r.box; if (!(b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0)) any = true; }
            // the sea laid on the block's ground (only with ?m3d-sink=off: else it is cut out, above, or a strip too narrow to show)
            if (!SINK && bay && reach(mx, mz)) { const ns = SI.has(key);
              if (ns || !landAt(mx, mz)) for (const o of ns ? cut(x0, z0, x1, z1, true) : [{ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: [] }]) {
                const th = q => { let P = 0; for (let i2 = 0, n = q.length, j = n - 2; i2 < n; j = i2, i2 += 2) P += Math.hypot(q[i2] - q[j], q[i2 + 1] - q[j + 1]); return 2 * Math.abs(area2(q)) < THIN * 0.8 * P; };
                if (ns && !o.holes.length && th(o.p)) continue; if (!has) lay(i, o.p, WATER, sink, o.holes); else for (const s of onTop(o.p, x0, z0, x1, z1, key)) if (!ns || !th(s)) lay(i, s, WATER, sink); } }
            // the lakes outside the index, the sand, the marsh, the piers' decks, the yards
            if (any) for (const [list, k] of feats) for (const r of list) { const b = r.box; if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue; const c = inBox(r.p, x0, z0, x1, z1); if (c.length < 6 || Math.abs(area2(c)) < 2e-5) continue;
              for (const s of has ? onTop(c, x0, z0, x1, z1, key) : [c]) lay(i, s, k < 0 ? (r.a === 0 ? MARSH : MUD) : k, sink); }
          } }
      }
      // along the top's outline: a sand slope where a beach lies beside it; a rock face where the data marks a cliff or the edge stands high over the sea
      const cl = (x, z) => { const l = filed('cliff', x, z); if (l) for (const r of l) { const b = r.box; if (x > b[0] - 1 && x < b[2] + 1 && z > b[1] - 1 && z < b[3] + 1 && edgeD2(r.p, x, z, true) < 1) return true; } return false; };   // (a cliff of the data within a unit, about 140 m: the blocks' outlines are smoothed)
      const bch = (x, z) => { const l = filed('beach', x, z); if (l) for (const r of l) { const b = r.box; if (r.big && x > b[0] - 0.3 && x < b[2] + 0.3 && z > b[1] - 0.3 && z < b[3] + 0.3 && (pip(r.p, x, z) || edgeD2(r.p, x, z) < 0.06)) return true; } return false; };
      const SR = env.sand === 'strong' ? 1.5 : 0.95;   // how far a sand slope runs out from the wall
      // per kind of edge (1 sand, 2 rock): four points out from the outline [how far out, height, kind, lift share]; yt the top, yf the foot
      const rowsOfE = (g, yt, yf) => { const H = yt - yf;
        if (g === 1) return H > 0.62 ? [[BEV + 0.004, yf + 0.53, SAND, 0], [BEV + 0.014, yf + 0.5, SAND, 0], [BEV + SR * 0.42, yf + 0.2, SAND, 0], [BEV + SR, yf, WET, 0]] : [[-0.16, null, SAND, 1], [-0.04, yt, SAND, 1], [BEV + SR * 0.42, yf + H * 0.4, SAND, 0.4], [BEV + SR, yf, WET, 0]];
        const run = 0.05 + 0.1 * H; return [[-0.1, null, ROCK, 1], [-0.02, yt, ROCK, 1], [BEV + run * 0.4, yf + H * 0.5, ROCK, 0.5], [BEV + run, yf, ROCKD, 0]]; };
      let w2 = 0;
      for (const t of outer) { const p = t.p, n = p.length / 2, sg = area2(p) > 0 ? 1 : -1, tag = new Uint8Array(n), NX = new Float32Array(n), NZ = new Float32Array(n);
        if (!bay && !files.beach.size && !files.cliff.size) break;
        for (let k = 0; k < n; k++) { if (++w2 > 40) { w2 = 0; yield; } const a = (k + n - 1) % n, c = (k + 1) % n; let dx = p[c * 2] - p[a * 2], dz = p[c * 2 + 1] - p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const nx = NX[k] = sg * dz, nz = NZ[k] = -sg * dx, x = p[k * 2], z = p[k * 2 + 1]; if (!nearShore.has(sk(ci(x), ci(z))) && !(bay && reach(x, z) && !landAt(x, z))) continue;   // (far from every shore, and on land: neither)
          const cc = chan.get(sk(ci(x), ci(z))); if (cc && cc.ps.has(i) && waterAt(x + nx * 0.05, z + nz * 0.05)) continue;   // (where the water is cut out: its quay wall)
          const sand = bch(x + nx * 0.2, z + nz * 0.2) || bch(x + nx * 0.5, z + nz * 0.5) || bch(x - nx * 0.05, z - nz * 0.05);
          // rock: a cliff of the data beside it; or (unless env.cliff is 'data') the edge stands high over the real sea: ground about 20 m up or more, the water within 170 m
          const rock = !sand && (cl(x, z) || (env.cliff !== 'data' && bay && reach(x, z) && env.hAt(i, x - nx * 0.04, z - nz * 0.04) > 0.74 && (!landAt(x + nx * 0.5, z + nz * 0.5) || !landAt(x + nx * 1.2, z + nz * 1.2))));
          if (!sand && !rock) continue;
          const g2 = raised(x + nx * (BEV + 0.08), z + nz * (BEV + 0.08)); if (g2 && g2.i >= 0 && !g2.top) continue;   // (beside it the land is built up to this block, flush: no slope)
          tag[k] = env.hoodAt(x + nx * 0.27, z + nz * 0.27) >= 0 || env.hoodAt(x + nx * 0.5, z + nz * 0.5) >= 0 ? 0 : sand ? 1 : 2; }
        // (a short gap in a run of rock is rock; a run of sand under three points, of rock under four, is left out)
        for (let k = 0; k < n; k++) if (!tag[k] && tag[(k + n - 1) % n] === 2 && (tag[(k + 1) % n] === 2 || (!tag[(k + 1) % n] && tag[(k + 2) % n] === 2)) && env.hoodAt(p[k * 2] + NX[k] * 0.3, p[k * 2 + 1] + NZ[k] * 0.3) < 0) tag[k] = 2;
        for (const [g, least] of [[1, 3], [2, 4]]) for (let k = 0; k < n; k++) if (tag[k] === g && tag[(k + n - 1) % n] !== g) { let m = 1; while (m < n && tag[(k + m) % n] === g) m++; if (m < least) for (let q = 0; q < m; q++) tag[(k + q) % n] = 0; }
        for (let k = 0; k < n; k++) if (tag[k]) C.n.edge[tag[k]]++;
        const made = new Map(), rowOf = q => { let r = made.get(q); if (r) return r; const g = tag[q], nx = NX[q], nz = NZ[q], x = p[q * 2], z = p[q * 2 + 1], e = 0.012, yt = env.hAt(i, x - nx * 0.04, z - nz * 0.04) + e;
          const fd = g === 1 ? BEV + SR : BEV + 0.3, fx = x + nx * fd, fz = z + nz * fd, yf = (reach(fx, fz) ? landAt(fx, fz) : true) ? LT + 0.022 : -0.03, Rw = rowsOfE(g, yt, yf), run = Rw[3][0] + 0.04, sl = Math.hypot(run, yt - yf) || 1, ux = nx * (yt - yf) / sl, uy = run / sl, uz = nz * (yt - yf) / sl;
          r = Rw.map(([d, y, k2, lw], m) => { const qx = x + nx * d, qz = z + nz * d; return y == null ? v(qx, env.hAt(i, qx, qz) + e, qz, 0, 1, 0, k2, 1) : v(qx, y, qz, m === 1 ? ux * 0.5 : ux, m === 1 ? 0.5 + uy * 0.5 : uy, m === 1 ? uz * 0.5 : uz, k2, lw); }); made.set(q, r); return r; };
        for (let k = 0; k < n; k++) { const c = (k + 1) % n; if (!tag[k] || tag[k] !== tag[c]) continue; const A = rowOf(k), B = rowOf(c), s = sinkAt(p[k * 2], p[k * 2 + 1]); for (let m = 0; m < 3; m++) { tri(s, A[m], A[m + 1], B[m]); tri(s, A[m + 1], B[m + 1], B[m]); } }
      }
    }
    C.dbg = { env, landAt: (x, z) => landAt(x, z), onDeck, inWater, reach: (x, z) => reach(x, z), shoreD2, R, raised, chan, rings: () => rings };   // (for the tests)
    return C;
  }

  // ---- drawing: one mesh of the vertices, sent once, its index the always-drawn triangles, the land and the squares near the view; the lakes ----
  // alpha: 16-bit colours with the parks' flag in the alpha (js/map3d.js paintTile), else floats; water: the sea's material; wbox: its texture's box
  function gl(THREE, C, mat, alpha, water, wbox) {
    const { P, N, kind, vs, base, squares, lifts, liftW, n, byP, LS } = C._made, CAP = 180000, CAPT = 3, FINE_R = 60, LSN = LS.reduce((a, e) => a + Math.max(e.f.length, e.c.length), 0) + C._made.roots.reduce((a, r) => a + r.v.length, 0), ROOTS = C._made.roots;   // CAP, CAPT: the most indices drawn by square in each mesh; FINE_R: the banks and the small piers are drawn while the view's radius is no more than this
    const col = alpha ? new Uint16Array(n * 4) : new Float32Array(n * 3), I = new Uint32Array(base.length + LSN + CAP), IT = new Uint32Array(CAPT); I.set(base);
    const baseY = new Float32Array(n); for (let k = 0; k < n; k++) baseY[k] = P[k * 3 + 1];
    const pa = new THREE.BufferAttribute(P, 3), ia = new THREE.BufferAttribute(I, 1), it = new THREE.BufferAttribute(IT, 1), ca = new THREE.BufferAttribute(col, alpha ? 4 : 3, !!alpha), na = new THREE.BufferAttribute(N, 3, true);
    // One mesh (drawn after the blocks, as the old low land was; top, of the same vertices, kept empty), sent over three frames (stage): the positions with
    // a one-vertex normal and colour (the land's program from the start), then those two, then the index. The lakes: a mesh of the sea's material
    const one = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(alpha ? new Uint16Array(4) : new Float32Array(3), alpha ? 4 : 3, !!alpha)); g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; return m; };
    const mesh = one(), top = one(), g = mesh.geometry, gt = top.geometry; top.renderOrder = -1;
    const L = C._made.lake, LP = L.pos, LI = new Uint32Array(L.idx.length); let lia = null, nli = 0; const lakeY = new Float32Array(LP.length / 3); for (let k = 0; k < lakeY.length; k++) lakeY[k] = LP[k * 3 + 1]; let lakes = null;
    if (water && L.idx.length) { const g2 = new THREE.BufferGeometry(), uv = new Float32Array(LP.length / 3 * 2), nn = new Float32Array(LP.length); for (let k = 0; k < LP.length / 3; k++) { uv[k * 2] = wbox[4]; uv[k * 2 + 1] = wbox[5]; /* (the lakes' own colour: a swatch in a corner of the sea's texture, js/map3d.js paintWater) */ nn[k * 3 + 1] = 1; }
      g2.setAttribute('position', new THREE.BufferAttribute(LP, 3)); g2.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g2.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g2.setIndex(lia = new THREE.BufferAttribute(LI, 1)); g2.setDrawRange(0, 0);
      lakes = new THREE.Mesh(g2, water); lakes.frustumCulled = false; lakes.receiveShadow = true; lakes.matrixAutoUpdate = false; }
    const range = (a, o, c) => { if (a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(o, c); } else a.updateRange = { offset: o, count: c }; a.needsUpdate = true; };
    const byPlace = new Map(); for (const l of lifts) byPlace.set(l[0], l);
    const tints = new Map(); let painted = false;   // each place's colours as last painted (paintTile)
    let key = -2, drawn = 0, drawnT = 0, staged = 0, wasBay = true, nl = 0;
    const setCol = (k, c, a) => { const q = alpha ? 65535 : 1, m = alpha ? 4 : 3, s = vs[k]; col[k * m] = Math.min(q, c[0] * s * q); col[k * m + 1] = Math.min(q, c[1] * s * q); col[k * m + 2] = Math.min(q, c[2] * s * q); if (alpha) col[k * 4 + 3] = a; };
    const tintOne = (p, t) => { const l = byP && byP.get(p); if (!l || !t) return false; const [top, bev, wall, al] = t; for (let q = 0; q < l.length; q++) { const k = l[q], kd = kind[k]; if (kd === TOPF) setCol(k, top, al); else if (kd === QUAY) setCol(k, wall, 0); else if (kd === COPE) setCol(k, bev, 0); } return true; };
    return { mesh, top, lakes, stage() { if (staged === 0) for (const q of [g, gt]) { q.setAttribute('normal', na); q.setAttribute('color', ca); } else if (staged === 1) { g.setIndex(ia); gt.setIndex(it); key = -2; } /* (the ranges drawn: set by the next view()) */ return ++staged >= 2; },
      tris: () => ((wasBay ? base.length + nl : 0) + drawn + drawnT + (lakes && staged >= 2 && wasBay ? nli : 0)) / 3, bytes: P.byteLength + N.byteLength + col.byteLength + I.byteLength + IT.byteLength + LP.byteLength * 2 + L.idx.byteLength,
      // the colours: pal[kind] = [r, g, b] (linear); the parks' green only on the land; a place's own kinds as tint() last set them
      paint(pal) { painted = true; for (let k = 0; k < n; k++) setCol(k, pal[kind[k]] || pal[0], kind[k] === LAND ? 65535 : 0); for (const [p, t] of tints) tintOne(p, t); ca.needsUpdate = true; },
      // place p's colours as its block is painted (its top, rounded edge, wall; the alpha its top carries, 16-bit): what is drawn in them
      tint(p, top, bev, wall, al) { if (!byP || !byP.has(p)) return false; const t = [top.slice(), bev.slice(), wall.slice(), al]; tints.set(p, t); if (!painted) return false; tintOne(p, t); ca.needsUpdate = true; return true; },
      has: p => !!(byP && byP.has(p)),
      // place i stands h higher: what lies on it with it
      lift(i, h) { let any = false; const l = byPlace.get(i); if (l) { for (let k = l[1]; k < l[2]; k++) if (liftW[k]) P[k * 3 + 1] = baseY[k] + h * liftW[k]; range(pa, l[1] * 3, (l[2] - l[1]) * 3); any = true; }
        if (lakes) for (const [p, a, b] of L.by) if (p === i) { for (let k = a; k < b; k++) LP[k * 3 + 1] = lakeY[k] + h; const at = lakes.geometry.attributes.position; if (at.addUpdateRange) { at.clearUpdateRanges(); at.addUpdateRange(a * 3, (b - a) * 3); } at.needsUpdate = true; any = true; } return any; },
      // the squares within r of (x, z), the nearest first, up to the caps (the nearest squares whole, then none: no square half drawn; the banks and small piers only close in);
      // on: none (from afar); bay: the always-drawn triangles too (away from the Bay, on the Strip, they are not drawn). True when the indices were filled again
      // rl: the radius of the exact land
      view(x, z, r, on, bay, rl) { if (bay !== wasBay) { wasBay = bay; key = -2; } const k = (on ? (Math.round(x / (CH / 2)) + 2048) * 16777216 + (Math.round(z / (CH / 2)) + 2048) * 4096 + Math.round(r / 4) : -1) * 64 + Math.min(63, Math.round(rl / 8)); if (k === key) return false; key = k; let m = 0, mt = 0;
        nl = 0; const far = rl * 2.5 + 20; for (const r of ROOTS) { if (Math.hypot(r.x - x, r.z - z) - 23 > far) { I.set(r.v, base.length + nl); nl += r.v.length; continue; } for (let q = 0; q < r.leaves.length; q++) { const e = LS[r.leaves[q]], a = Math.hypot(e.x - x, e.z - z) - e.s * 0.71 < rl ? e.f : e.c; I.set(a, base.length + nl); nl += a.length; } } const b0 = base.length + nl;
        if (lakes) { nli = 0; for (const e of L.by) if (e[5] && Math.hypot(e[6] - x, e[7] - z) - e[8] < rl) { LI.set(L.idx.subarray(e[4], e[4] + e[5]), nli); nli += e[5]; } if (nli) range(lia, 0, nli); }
        if (on) { const near = []; for (const s of squares) { const d = Math.hypot(s.x - x, s.z - z); if (d < r + CH * 0.71) near.push([d, s]); } near.sort((a, b) => a[0] - b[0]);
          for (const [, s] of near) { if (m + s.idx.length + s.top.length > CAP) break; I.set(s.idx, b0 + m); m += s.idx.length; I.set(s.top, b0 + m); m += s.top.length; }   // (what lies on the blocks' ground in the same mesh: one draw)
          if (r <= FINE_R) for (const [, s] of near) { if (m + s.fine.length > CAP) break; I.set(s.fine, b0 + m); m += s.fine.length; } }
        range(ia, base.length, nl + m); if (mt) range(it, 0, mt); drawn = m; drawnT = mt; if (staged >= 2) { g.setDrawRange(bay ? 0 : b0, bay ? b0 + m : m); gt.setDrawRange(0, mt); if (lakes) { lakes.visible = bay; lakes.geometry.setDrawRange(0, nli); } } return true; },
      free() { g.dispose(); gt.dispose(); if (lakes) lakes.geometry.dispose(); } };
  }

  // the old low land and flat water (land.js): their triangles wholly inside box taken out of a geometry's index; returns how to put them back
  function carve(THREE, geo, box) {
    const ix = geo.index, a = ix.array, p = geo.attributes.position.array, keep = [], ins = k => { const x = p[k * 3], z = p[k * 3 + 2]; return x > box[0] && x < box[2] && z > box[1] && z < box[3]; };
    for (let q = 0; q < a.length; q += 3) if (!(ins(a[q]) && ins(a[q + 1]) && ins(a[q + 2]))) keep.push(a[q], a[q + 1], a[q + 2]);
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); return () => { geo.setIndex(ix); };
  }
  // the blocks' triangles over the water out of a mesh's index (made degenerate, in place); returns how to put them back
  function cutOut(geo, list) {
    const ix = geo.index, a = ix.array, keep = new Uint32Array(list.length * 3); let lo = Infinity, hi = -1;
    for (let q = 0; q < list.length; q++) { const t = list[q]; keep[q * 3] = a[t]; keep[q * 3 + 1] = a[t + 1]; keep[q * 3 + 2] = a[t + 2]; a[t + 1] = a[t + 2] = a[t]; if (t < lo) lo = t; if (t + 3 > hi) hi = t + 3; }
    const up = () => { if (hi < 0) return; if (ix.addUpdateRange) { ix.clearUpdateRanges(); ix.addUpdateRange(lo, hi - lo); } else ix.updateRange = { offset: lo, count: hi - lo }; ix.needsUpdate = true; }; up();
    return () => { for (let q = 0; q < list.length; q++) { const t = list[q]; a[t] = keep[q * 3]; a[t + 1] = keep[q * 3 + 1]; a[t + 2] = keep[q * 3 + 2]; } up(); };
  }

  M3D.coast = { make: (data, env) => { const C = make(data, env); return C; }, gl, carve, cutOut, PAL, CH, KIND: { LAND, TOPF, QUAY, COPE, WATER } };
})();
