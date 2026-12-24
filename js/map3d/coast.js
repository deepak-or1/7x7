// Seven by Seven, the 3D map: the real coast, from OpenStreetMap (js/map3d/coastdata.js; its header has the format). Loaded by js/map3d.js
// after the first 3D frame, never in the page's chain. ?m3d-coast=off: none of it. All but the lakes in the land's own material (the lakes the sea's):
// - the real land to the real shoreline, in place of the quiet land's outline where the data reaches (js/map3d.js takes those triangles out).
//   Along a quay or seawall the land beside a block is built up to its ground, in its colours, on a quay wall (the waterfront flush with the
//   city); by a beach, a marsh, a yard or no block it lies low with a short bank. It belongs to no place: a tap on it answers as before;
// - water a block's outline covers (a channel, a basin, a cove, a lake): the place keeps its outline, tap and lift; its triangles over the
//   water leave its index (js/map3d.js, at rest), the rest of each drawn here in its colours, a quay wall all round: a channel shows the sea's
//   sheet at the sea's level (no wall across its mouth); a lake lies a little below its banks. ?m3d-sink=shallow: a channel too, the block's
//   wall kept across its mouth; ?m3d-sink=off: the prototype's water laid on the block;
// - piers and wharves: flush with the ground they leave where that is a block or the built-up waterfront (a deck on a wall, its sheds on it:
//   C.y), low where they leave low land; breakwaters as low rock ridges;
// - beaches as sand, rock at the data's cliffs or a block's edge high over the sea, marsh and mud a wet, muted ground; the working waterfront
//   (the Port of Oakland, San Francisco's southern piers, Richmond) paved, with lanes and rows of containers;
// - the questions: wet(x, z, r) (no house, tree or real building in water), dry(x, z) (a real building may stand on real land or a pier
//   beyond every block), y(x, z) (the ground there).
// make(data, env) gives C; C.job() a generator doing the work in small steps (js/map3d.js runs it a few ms at a time, at rest; plain numbers,
// no THREE). gl(THREE, C, mat, alpha, water, wbox) draws it: one mesh (the low land always; the land the shore passes through exact near the
// view, simpler further off; the rest by square near the view) and the lakes. World frame: x = map x, z = map y (south), y = up; a unit is a
// map unit, about 143 m. Defines window.M3D.coast.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const Geom = window.Geom, K = 1 / land.UNIT_M, LT = land.LAND_TOP, BEV = land.BEV, now = () => performance.now();
  const G = 2;                                    // the grid the shore is filed on, and the cells water over a block is cut in, in map units
  const CH = 8;                                   // a square of detail
  const O = 0.000137;                             // the grids' origin: off the round numbers a point of the data may sit on
  // what a vertex is (its colour: PAL below; TOPF, QUAY, COPE take the colours of the place they belong to, js/map3d.js paintTile)
  // (QUAY: a seawall's stone face, towards the place's wall colour; WLINE its waterline band; DECKE a pier's edge course and face; UNDER the
  // shadow under a deck; LANDP low land near a place, towards its ground by its weight (vs); CHAN a marsh's channels, PICK its pickleweed, STRAW its paler dry grass;
  // WALLP a block's own wall laid again where the water cut out of it ends part way along; SHOAL the water a quay fades to, BANKP, BANKL a soft bank, BANKD its damp foot: the low land's colour by its shade; LAKEF the lakes' own water, as SHOAL)
  const LAND = 0, BANK = 1, SAND = 2, WET = 3, ROCK = 4, ROCKD = 5, MARSH = 6, MUD = 7, DECK = 8, SIDE = 9, BREAK = 10, WATER = 11, PAVED = 12, TOPF = 13, QUAY = 14, COPE = 15, PILE = 16, BOX1 = 17, BOX2 = 18, BOX3 = 19, LANE = 20, WLINE = 21, DECKE = 22, UNDER = 23, LANDP = 24, CHAN = 25, PICK = 26, WALLP = 27, STRAW = 28, SHOAL = 29, BANKP = 30, BANKL = 31, BANKD = 32, LAKEF = 33, SHEET = 34, TUFT = 35, WALLC = 36, PROM = 37;
  // (SHEET: a beach's one surface, its vs how far from the water's edge it lies and how much dune it is, for the ground's shader; TUFT its dune grass, WALLC, PROM a seawall and the walk behind it)
  // the colours by kind, [light, dark]; null: the look's own (the land around the places, the water; a place's own)
  const PAL = [null, ['#b9ab8e', '#4b4a52'], ['#e6dcc0', '#625a4c'], ['#bfb08e', '#4c4740'], ['#9d9385', '#5e5c63'], ['#7a7166', '#43444c'], ['#9a9d76', '#3f5a44'], ['#aaa595', '#5c5a50'], ['#cfc9bd', '#7c7e8b'], ['#8d877b', '#585a66'], ['#aaa293', '#5d6068'], null, ['#cfccc4', '#62666f'],
    null, ['#aba89f', '#5f626e'], ['#c9c3b6', '#767987'], ['#8a8378', '#474a54'], ['#b8907e', '#6a5452'], ['#8e9eab', '#525e6c'], ['#b5aa88', '#67625a'], ['#e9e6dc', '#80838b'], ['#6b6c5c', '#30373a'], ['#a39c8f', '#595c69'], ['#4f4c47', '#22252c'], null, ['#5f7a88', '#23415a'], ['#7d914f', '#34583a'], null, ['#aeaa83', '#5e6246'], null, null, null, null, null, ['#cfcac1', '#5d5a56'], ['#a3a565', '#3b4a35'], ['#d3cdc0', '#6f717b'], ['#bfb9ad', '#62656f']];
  const hs = (x, z, s) => { const h = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; };   // a point's own number in -1..1 (the same wherever asked)
  const sn = (x, z, s) => { const u = x / 0.09, w = z / 0.09, i = Math.floor(u), j = Math.floor(w), fu = u - i, fw = w - j, a = fu * fu * (3 - 2 * fu), b = fw * fw * (3 - 2 * fw); return (hs(i, j, s) * (1 - a) + hs(i + 1, j, s) * a) * (1 - b) + (hs(i, j + 1, s) * (1 - a) + hs(i + 1, j + 1, s) * a) * b; };   // the same, smooth over 13 m (a rock face's facets broad, not streaks)
  const EPS = { [WATER]: 0.022, [SAND]: 0.026, [MARSH]: 0.019, [MUD]: 0.019, [DECK]: 0.03, [PAVED]: 0.017, [TOPF]: 0.0015 };   // how far above a block's ground a shape lies on it
  const FLAT = { soft: 0.010, beach: 0.018, water: 0.028, deck: 0.04, paved: 0.006 };   // how far above the low land the flat shapes lie
  const RAISE_D = 0.5, RAISE_S = 0.75;            // land beside a block is built up to it within this of its top (as the roads' ledges, js/map3d/roads.js ground) and this of the shore
  const W0 = 0.07;                                // water over a block wider than about twice this (a channel, a basin; an edge that far out over the sea) is cut out of it
  const LAKE_D = 0.035, CH_D = 0.055;             // how far a lake (?m3d-sink=shallow: a channel too) lies under its lowest bank
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // The working waterfront by hand (lon, lat; its water edges checked against the shoreline data, the fences from memory): the Port of Oakland's
  // Outer Harbor, Middle Harbor and Howard terminals, San Francisco's Piers 80 to 96, Richmond's Point Potrero. Inside: no made-up house or tree;
  // paved, with lanes and rows of containers
  const YARDS = [[[-122.3330, 37.8245], [-122.3220, 37.8255], [-122.3115, 37.8215], [-122.3050, 37.8150], [-122.3040, 37.8095], [-122.3150, 37.8090], [-122.3290, 37.8150], [-122.3345, 37.8195]],
    [[-122.3330, 37.8105], [-122.3170, 37.8070], [-122.3060, 37.8040], [-122.2990, 37.8020], [-122.3000, 37.7985], [-122.3160, 37.7985], [-122.3300, 37.8020], [-122.3345, 37.8060]],
    [[-122.2895, 37.7995], [-122.2830, 37.7980], [-122.2800, 37.7955], [-122.2850, 37.7940], [-122.2905, 37.7960]],
    [[-122.3860, 37.7535], [-122.3730, 37.7535], [-122.3630, 37.7480], [-122.3630, 37.7410], [-122.3790, 37.7410], [-122.3860, 37.7470]],
    [[-122.3780, 37.9160], [-122.3600, 37.9160], [-122.3600, 37.9040], [-122.3780, 37.9040]]];
  // Decks by hand under what stands beyond the data's pier (lon, lat): the Ferry Building's plan as placed (js/map3d/icons-sf.js), 6 m grown, so
  // no end of it hangs over the water
  const FEET = [[[-122.39249, 37.7949], [-122.39392, 37.79644], [-122.39445, 37.79613], [-122.39303, 37.79459]]];
  // Dunes behind a beach by hand (lon, lat boxes: west, south, east, north): Ocean Beach south of Lincoln Way, Crissy Field; and the seawall and its walk along Ocean Beach north of it
  const DUNES = [[-122.520, 37.7215, -122.500, 37.7640], [-122.4690, 37.8020, -122.4540, 37.8080]], SEAWALL = [-122.520, 37.7647, -122.505, 37.7757], RIM = [-122.520, 37.7215, -122.500, 37.7777], ROCKY = [-122.560, 37.7000, -122.4760, 37.8400], CITY = [-122.530, 37.7050, -122.350, 37.8130];   // (CITY: the ground is cut out under the beaches here, their water's edge at the mapped shore; elsewhere the sand lies over the blocks, whole from any distance; RIM: where the blocks' rims are looked for under the sand, place; ROCKY: the ocean's side of the city and the Golden Gate: broken rocks and white water there)
  // Pools with a built edge by hand (lon, lat: a point in each): the Palace of Fine Arts' lagoon. They, the data's reservoirs, ponds and basins,
  // lagoons (Lake Merritt's wall, the bay's bulkheaded ones), pools and fountains and every lake on the Strip keep a quay's edge where the other lakes have soft banks
  const FORMAL = [[-122.4476, 37.8028]];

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

  // one list of an area of the data, read a few ms a call, into out as { a, name, p, list, area }; true when done. A bad record, or a count
  // other than the list's, throws: the coast is left out (a ring missing would turn an island to sea)
  function reader(area, key, names, out) {
    const list = area[key]; if (!list || typeof list.data !== 'string' || !list.data) return () => true;
    let s = null, n = 0, i = 0, x = 0, y = 0; const o = area.origin, kx = 1 / (111320 * Math.cos(o[1] * Math.PI / 180)), t0 = out.length;
    const uv = () => { let v = 0, m = 1, b; do { if (i >= n) throw new Error('the coast data is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
    const sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
    return ms => { const t1 = now();
      {
        if (!s) { const bin = atob(list.data); n = bin.length; s = new Uint8Array(n); for (let k = 0; k < n; k++) s[k] = bin.charCodeAt(k); }
        while (i < n && now() - t1 < ms) {
          const a = uv(), name = names[uv()] || '', np = uv(); if (!(np >= 2 && np <= 30000)) throw new Error('a shape of the coast is not whole');
          const p = new Float32Array(np * 2);
          for (let k = 0; k < np; k++) { x += sv(); y += sv(); if (!(Math.abs(x) < 2e6 && Math.abs(y) < 2e6)) throw new Error('a shape of the coast lies off the map'); const q = Geom.proj([o[0] + x * kx, o[1] + y / 111320]); p[k * 2] = q[0]; p[k * 2 + 1] = q[1]; }
          out.push({ a, name, p, list: key, area: area.name });
        }
      }
      if (i >= n && list.count != null && out.length - t0 !== list.count) throw new Error('the coast data\'s ' + key + ' of ' + area.name + ': ' + (out.length - t0) + ' shapes, ' + list.count + ' expected');
      return i >= n; };
  }

  // env: the places (n, BB, hoodAt, inTop, tops, hAt), xe (the quiet land's east edge), farY, the switches (piers, sand, cliff, sink, shore), mesh(name)
  //   (the blocks' meshes 'tile', 'fine': { idx, pos, nor, kind, range(i) }), fineBusy(). make returns C: C.job() the work; C.asked once it can be asked
  function make(data, env) {
    if (!data || !Array.isArray(data.areas) || !Array.isArray(data.names)) throw new Error('the coast data is not there');
    const C = { asked: false, done: false, step: 'read', n: { edge: [0, 0, 0, 0] } };
    const SINK0 = env.sink === 'off' ? 0 : env.sink === 'shallow' ? 2 : 1;   // 1: a channel at the sea's level; 2: a little below its banks; 0: the water laid on the block
    const FADE = env.shore !== 'a', SOFT = env.shore !== 'a' && env.shore !== 'b', BEACH = env.shore === 'c';   // a quay's face fades into the water, the banks soft (?m3d-shore=a: neither; b: the fade only); BEACH: the beaches as one surface each, with surf (?m3d-shore=old, a, b: as plates, as before)
    const recs = [], R = {};                       // every record; by list: R.shore, R.water, ...
    // what is made: vertices (pos, nor, kind, vp the place a tinted one takes its colours from, vs its shade, liftW its lift share); triangles: base
    // (always drawn), det by square (0 most, 1 banks and small piers close in, 2 what lies on the blocks), LS and roots (the land: exact near, simplified far)
    const pos = [], nor = [], kind = [], vp = [], vs = [], liftW = [], base = [], mid = [], det = [new Map(), new Map(), new Map()], lifts = [], LS = [], roots = new Map(), safe = [], pc = new Map(), cut0 = () => { safe.push(kind.length); pc.clear(); }; let rk = -1;   // (roots: the far land, a simple piece per square of 32; LS: the squares the shore passes through, exact and simple, gl view; pc: a point's vertices, shared by the walls meeting there, let go at each safe point)
    const v = (x, y, z, nx, ny, nz, k, lw, p, sh) => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k); liftW.push(lw || 0); vp.push(p == null ? -1 : p); vs.push(sh == null ? 1 : sh); return kind.length - 1; };
    const sinkAt = (x, z, t) => { const k = (Math.floor(x / CH) + 4096) * 8192 + Math.floor(z / CH) + 4096, D = det[t || 0]; let s = D.get(k); if (!s) D.set(k, s = []); return s; };
    const LB = (() => { const a = Geom.proj([-122.53, 37.875]), b = Geom.proj([-122.215, 37.70]); return [a[0], a[1], b[0], b[1]]; })(), lamp = q => { if (q[0] > LB[0] && q[0] < LB[2] && q[2] > LB[1] && q[2] < LB[3]) lamps.push(q); };   // (lights on the waterfronts of San Francisco, Sausalito, Oakland, Alameda)
    const lake = { pos: [], idx: [], by: [] }, lamps = [], washL = [], seaL = [], rem = { tile: [], fine: [] };   // the lakes (and their places, to rise with them); night lights; the wash's lines; the sea's shore lines; the blocks' triangles taken out
    // a flat polygon at height y (triangles into sink): the points of p, with holes
    function flat(p, y, k, sink, holes, pl) {
      let f; try { f = ears(p, holes); } catch (e) { return 0; } const b = kind.length, all = holes && holes.length ? [p].concat(holes) : [p];
      for (const r of all) for (let i = 0; i < r.length; i += 2) if (k === LAND) landV(r[i], y, r[i + 1]); else v(r[i], y, r[i + 1], 0, 1, 0, k, 0, pl);
      for (let i = 0; i < f.length; i += 3) { const a = f[i], c = f[i + 1], d = f[i + 2], q = pos, ux = q[(b + c) * 3] - q[(b + a) * 3], uz = q[(b + c) * 3 + 2] - q[(b + a) * 3 + 2], wx = q[(b + d) * 3] - q[(b + a) * 3], wz = q[(b + d) * 3 + 2] - q[(b + a) * 3 + 2], cr = uz * wx - ux * wz; if (Math.abs(cr) < 1e-9) continue; if (cr > 0) sink.push(b + a, b + c, b + d); else sink.push(b + a, b + d, b + c); }
      return f.length / 3;
    }
    // a point of the low land: within RCH of a place's top it takes its ground, the more the nearer (LANDP, its weight in vs)
    const RCH = 1.2, landV = (x, y, z) => { const t = TI.size ? topNear(x, z, RCH) : null; return t ? v(x, y, z, 0, 1, 0, LANDP, 0, t[0], 0.72 * (1 - t[1] / RCH)) : v(x, y, z, 0, 1, 0, LAND); };
    const tri = (sink, a, b, c) => { const q = pos, ux = q[b * 3] - q[a * 3], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wz = q[c * 3 + 2] - q[a * 3 + 2]; if (uz * wx - ux * wz > 0) sink.push(a, b, c); else sink.push(a, c, b); };   // (wound to face up)
    const triN = (sink, a, b, c, nx, nz) => { const q = pos, ux = q[b * 3] - q[a * 3], uy = q[b * 3 + 1] - q[a * 3 + 1], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wy = q[c * 3 + 1] - q[a * 3 + 1], wz = q[c * 3 + 2] - q[a * 3 + 2]; if ((uy * wz - uz * wy) * nx + (ux * wy - uy * wx) * nz + (uz * wx - ux * wz) * 0.001 > 0) sink.push(a, b, c); else sink.push(a, c, b); };   // (wound to face out along (nx, nz))
    // a wall from (ax, az) to (bx, bz) facing (nx, nz), top at ya, yb, down to yf: a chamfer in kind kc (null: none), the wall in kw, darker at its foot
    function wall(sink, ax, az, bx, bz, nx, nz, ya, yb, yf, kc, kw, lw, pl) {
      const c = kc == null ? 0 : 0.014, ia = v(ax - nx * c, ya, az - nz * c, c ? nx * 0.5 : nx, c ? 0.86 : 0, c ? nz * 0.5 : nz, c ? kc : kw, lw, pl), ib = v(bx - nx * c, yb, bz - nz * c, c ? nx * 0.5 : nx, c ? 0.86 : 0, c ? nz * 0.5 : nz, c ? kc : kw, lw, pl);
      let ta = ia, tb = ib; if (c) { ta = v(ax, ya - c, az, nx, 0, nz, kw, lw, pl); tb = v(bx, yb - c, bz, nx, 0, nz, kw, lw, pl); triN(sink, ia, ta, ib, nx, nz); triN(sink, ib, ta, tb, nx, nz); }
      const fa = v(ax, yf, az, nx, 0, nz, kw, 0, pl, 0.62), fb = v(bx, yf, bz, nx, 0, nz, kw, 0, pl, 0.62); triN(sink, ta, fa, tb, nx, nz); triN(sink, tb, fa, fb, nx, nz);
    }
    // a seawall the same way, down to the water at yf: a coping band in kc (COPE: the place pl's edge colour) under a rounded lip, the stone face (QUAY)
    // upright (two places' faces battered each its own way would part at a shared point), a dark band at the waterline. SEA: [out (rows 3 on: a share of the batter), y (from the top; rows 3 on: above the foot), kind, normal out, up, shade]
    const SEA = [[0, 0.001, 0, 0.6, 0.8, 1.04], [0, -0.03, 0, 1, 0, 0.88], [0, -0.03, 1, 1, 0.08, 0.98], [0.85, 0.07, 1, 0.96, 0.25, 0.8], [0.85, 0.07, 2, 0.96, 0.25, 0.95], [1, 0, 2, 0.96, 0.25, 0.6]];
    function sea(sink, ax, az, bx, bz, nx, nz, ya, yb, yf, kc, lw, pl) {
      const bt = 0, K = [kc, QUAY, WLINE], row = (x, z, y) => SEA.map(([o, dy, k, no, up, sh], m) => { const f = m > 2; return v(x + nx * (f ? o * bt : o), f ? yf + dy : y + dy, z + nz * (f ? o * bt : o), nx * no, up, nz * no, K[k], f ? 0 : lw, pl, sh); });
      const rowF = (x, z, y) => { const r = SEA.slice(0, 3).map(([o, dy, k, no, up, sh]) => v(x, y + dy, z, nx * no, up, nz * no, K[k], lw, pl, sh)), t = v(x + nx * 0.3 * bt, y - 0.03 - (y - 0.03 - yf) / 3, z + nz * 0.3 * bt, nx * 0.96, 0.25, nz * 0.96, QUAY, lw * 0.6, pl, 0.86);
        return r.concat(t, t, v(x + nx * bt, yf, z + nz * bt, nx * 0.6, 0.8, nz * 0.6, yf > -0.02 ? LAKEF : SHOAL)); };   // (FADE: stone a third down, then the water's colour: a lake's own over its level)
      const A = rowAt(ax, az, ya, kc, FADE ? rowF : row), B = rowAt(bx, bz, yb, kc, FADE ? rowF : row); for (let m = 0; m < 5; m++) if (m !== 1 && m !== 3) { triN(sink, A[m], A[m + 1], B[m], nx, nz); triN(sink, B[m], A[m + 1], B[m + 1], nx, nz); }
    }
    const rowAt = (x, z, y, k, row) => { const key = Math.round(x * 8192) * 16777216 + Math.round(z * 8192) + '|' + k + '|' + Math.round(y * 2000); let r = pc.get(key); if (!r) pc.set(key, r = row(x, z, y)); return r; };
    // a deck's edge over the water at y: an edge course (ke; COPE with a place pl) up to a kerb, its face (a coping line in the place's edge
    // colour), under it a quay face set in, concrete grey (QUAY: a touch of the place's wall) with a soft shadow under the lip and a darker wet
    // band in its lowest fifth, piles in front of it down to the water at yf about every 13 m (fine: close in)
    function piles(sink, fine, ax, az, bx, bz, nx, nz, y, yf, ke, pl) {
      const H = y - 0.03 - yf, sd = Math.min(0.03, H * 0.14), wl = Math.max(0.012, H * 0.2);
      const E = (x, z, o, yy, k, no, up, sh) => v(x + nx * o, yy, z + nz * o, nx * no, up, nz * no, k, 0, pl, sh), row = (x, z) => [E(x, z, -0.016, y + 0.0005, ke, 0, 1, 0.97), E(x, z, 0, y + 0.004, ke, 0.3, 0.95, 1.04), E(x, z, 0, y + 0.004, ke, 1, 0, 0.94), E(x, z, 0, y - 0.03, ke, 1, 0, 0.8),
        E(x, z, -0.024, y - 0.03, UNDER, 1, 0, 1.25), E(x, z, -0.024, y - 0.03 - sd, QUAY, 1, 0, 0.66)].concat(FADE ? [E(x, z, -0.024, y - 0.03 - sd - (y - 0.03 - sd - yf) / 3, QUAY, 1, 0, 0.8), E(x, z, -0.024, Math.max(yf + 0.006, 0.002), SHOAL, 0.6, 0.8, 1), E(x, z, -0.024, yf, SHOAL, 0.6, 0.8, 1)] :
        [E(x, z, -0.024, yf + wl, QUAY, 1, 0, 0.84), E(x, z, -0.024, yf + wl * 0.55, WLINE, 1, 0, 1.15), E(x, z, -0.024, yf, WLINE, 1, 0, 0.8)]);
      const A = rowAt(ax, az, y, 100 + ke, row), B = rowAt(bx, bz, y, 100 + ke, row); tri(sink, A[0], A[1], B[0]); tri(sink, B[0], A[1], B[1]); for (const m of [2, 4, 5, 6, 7]) { triN(sink, A[m], A[m + 1], B[m], nx, nz); triN(sink, B[m], A[m + 1], B[m + 1], nx, nz); }
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, w = 0.0065;
      const face = (x0, z0, x1, z1, fx, fz) => { const a = v(x0, y - 0.03, z0, fx, 0, fz, QUAY, 0, pl, 1.02), b = v(x1, y - 0.03, z1, fx, 0, fz, QUAY, 0, pl, 1.02), c = FADE ? v(x0, yf, z0, fx * 0.6, 0.8, fz * 0.6, SHOAL) : v(x0, yf, z0, fx, 0, fz, WLINE, 0, pl, 0.9), d = FADE ? v(x1, yf, z1, fx * 0.6, 0.8, fz * 0.6, SHOAL) : v(x1, yf, z1, fx, 0, fz, WLINE, 0, pl, 0.9); triN(fine, a, c, b, fx, fz); triN(fine, b, c, d, fx, fz); };
      for (let t = (l % 0.09) / 2 + 0.008; t < l - 0.006; t += 0.09) { const cx = ax + ux * t - nx * 0.004, cz = az + uz * t - nz * 0.004, px = ux * w, pz = uz * w; face(cx - px, cz - pz, cx + px, cz + pz, nx, nz); }
    }
    // a rock face the same way, in facets (each point its own jitter: two faces meeting at a point agree), its foot out in the water
    function crag(sink, ax, az, bx, bz, nx, nz, ya, yb, yf, lw, pl, sl, sw) {   // (sl: a slope, its foot out by sl of its height; sw: no further than this)
      const row = (x, z, y) => { const H = y - yf, ks = sl ? Math.max(1, Math.min(0.05 + sl * H, sw || 1) / 0.085) : 1, j = [1, 2, 3, 4].map(s => sn(x, z, s)), tx = nz, tz = -nx, R = (o, yy, k, no, up, jt, w, sh) => v(x + nx * o, yy, z + nz * o, nx * no + tx * jt, up, nz * no + tz * jt, k, w, w ? pl : null, sh);   // (pl: the place whose built-up land it edges, which it rises with)
        return [R(-0.012, y, ROCK, 0.3, 0.95, 0, lw, 1.04), R((0.012 + 0.012 * j[0]) * ks, y - H * (0.3 + 0.08 * j[1]), ROCK, ks > 1 ? 0.6 : 0.85, ks > 1 ? 0.7 + 0.2 * j[2] : 0.4 + 0.25 * j[2], 0.35 * j[3], lw * 0.5, 0.9 + 0.12 * j[2]), R((0.05 + 0.02 * j[1]) * ks, yf + H * (0.18 + 0.06 * j[0]), ROCKD, ks > 1 ? 0.55 : 0.8, ks > 1 ? 0.8 : 0.5 + 0.2 * j[3], 0.3 * j[2], 0, 0.85 + 0.1 * j[0]), R(0.085 * ks, yf, ROCKD, 0.6, 0.8, 0, 0, 0.62)]; };   // (ks: a bank's slope, its points further out)
      const A = rowAt(ax, az, ya, -1, row), B = rowAt(bx, bz, yb, -1, row); for (let m = 0; m < 3; m++) { triN(sink, A[m], A[m + 1], B[m], nx, nz); triN(sink, B[m], A[m + 1], B[m + 1], nx, nz); }
    }
    // (c) a natural bank: its place pl's ground (BANKP; pl null, BANKL, the low land's) out by run to a pale mud rim at the water at ws, its slope
    // in a darker damp band (BANKD, or the place's ground shaded); each row's lines out by its own amount, its facets turned its own way (sn: smooth
    // over 13 m, the lines wander, never in a pattern). On a block (a lake's, a far place's) a darkest foot too
    function bank(sink, ax, az, bx, bz, nx, nz, ya, yb, ws, run, lw, pl) {
      const R5 = pl != null, row = (x, z, y) => { const H = Math.max(0.01, y - ws), t = pl == null && TI.size ? topNear(x, z, RCH) : null, w = t ? 0.72 * (1 - t[1] / RCH) : 0, P = pl == null ? (t ? t[0] : null) : pl, K0 = pl == null ? BANKL : BANKP, KD = pl == null ? BANKD : BANKP, j = [9, 10, 11, 12].map(q => sn(x, z, q));
        const D = R5 ? [0, run * (0.42 + 0.2 * j[1]), run * (0.82 + 0.16 * j[2])] : [0, run * (0.62 + 0.12 * j[1])], Y = R5 ? [y, ws + H * (0.36 + 0.18 * j[2]), ws + 0.012] : [y, ws + H * (0.12 + 0.08 * j[2])]; D.push(D[D.length - 1] + 0.015 + run * (0.1 + 0.08 * j[3]) * (R5 ? 1 : 2.2)); Y.push(ws - 0.01);
        const N = D.length - 1, nr = m => { const a = Math.max(0, m - 1), b = Math.min(N, m + 1), dy = Y[a] - Y[b], dd = D[b] - D[a], l = Math.hypot(dy, dd) || 1, tj = (R5 ? 0.4 : 0.25) * j[(m + 1) & 3], u = R5 ? 0.35 : 0.6; return [u * nx * dy / l + nz * tj, dd / l, u * nz * dy / l - nx * tj]; };   // (lit flatter than it lies on a block: the ground going down, its colour darkening)
        const S = R5 ? [1, 0.9, 0.78, 1.14] : [w, 0.82, 1.14], Kq = R5 ? [K0, KD, KD, MUD] : [K0, KD, MUD];
        return D.map((d, m) => { const q = nr(m); return v(x + nx * d, Y[m], z + nz * d, q[0], q[1], q[2], Kq[m], m ? 0 : lw, m === N || (m && pl == null) ? null : P, S[m]); }); };
      const A = rowAt(ax, az, ya, -3, row), B = rowAt(bx, bz, yb, -3, row); for (let m = 0; m + 1 < A.length; m++) { triN(sink, A[m], A[m + 1], B[m], nx, nz); triN(sink, B[m], A[m + 1], B[m + 1], nx, nz); }
    }
    const formal = w => w.formal != null ? w.formal : (w.formal = !!w.far || w.a === 1 || w.a === 4 || w.a === 5 || /pool|fountain/i.test(w.name) || FORMAL.some(q => { const m = Geom.proj(q); return pip(w.p, m[0], m[1]); }));
    const room = (x, z, nx, nz, m) => { let d = 0.04; while (d < m && waterAt(x + nx * d, z + nz * d)) d += 0.05; return d; };

    // ---- the shore and its lakes: their rings (land inside, wound to a positive area; a lake the other way), segments filed on a grid, the land's test ----
    let rings = [], SI = new Map(), bandZ0 = 0, bandN = 0, bands = null, E = null, zN = 0, zS = 0, xW = 0, xE = 0, hasShore = false;
    const sk = (i, j) => i * 8192 + j, ci = x => Math.floor((x - O) / G);
    function* index() {
      SI = new Map(); cellL.clear(); let ne = 0; for (const r of rings) ne += r.n; E = new Float32Array(ne * 4); let e = 0;
      bandZ0 = zN - 1; bandN = Math.ceil(zS + 1 - bandZ0); const bl = Array.from({ length: bandN }, () => []), bk = z => clamp(Math.floor(z - bandZ0), 0, bandN - 1);
      for (let ri = 0; ri < rings.length; ri++) { const r = rings[ri]; for (let k = 0; k < r.n; k++) { if (!(k & 1023)) yield; const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1]; E[e * 4] = ax; E[e * 4 + 1] = az; E[e * 4 + 2] = bx; E[e * 4 + 3] = bz;
        if (!r.far) for (let q = bk(Math.min(az, bz)); q <= bk(Math.max(az, bz)); q++) bl[q].push(e); e++;   // (a lake on the Strip: not in the Bay's bands, landAt)
        if (!r.far && Math.min(ax, bx) > xE - 0.5) continue;   // (the closing edge down the east: not filed, no cell reaches it)
        for (let i = ci(Math.min(ax, bx)); i <= ci(Math.max(ax, bx)); i++) for (let jz = ci(Math.min(az, bz)); jz <= ci(Math.max(az, bz)); jz++) { const kk = sk(i, jz); let l = SI.get(kk); if (!l) SI.set(kk, l = []); l.push(ri, k); } } }
      bands = bl.map(l => Int32Array.from(l)); hasShore = true;
    }
    const orient = (r, want) => { if ((area2(r.p) > 0) !== want) { const q = new Float32Array(r.p.length), nn = r.p.length / 2; for (let k = 0; k < nn; k++) { q[k * 2] = r.p[(nn - 1 - k) * 2]; q[k * 2 + 1] = r.p[(nn - 1 - k) * 2 + 1]; } r.rev = true; r.p = q; } r.n = r.p.length / 2; r.box = boxOf(r.p); };
    function* shoreIndex() {
      const S = R.shore || [], main = S.filter(r => r.area === 'bay' && r.a === 0), isles = S.filter(r => r.area === 'bay' && r.a === 1 && r.p.length >= 6);
      if (main.length !== 1) { if (main.length) console.warn('3D map, the coast: ' + main.length + ' open shore lines (one is expected): the land as it was'); return; }
      const m = spikes(main[0].p, false), n = m.length / 2, a = [m[0], m[1]], b = [m[n * 2 - 2], m[n * 2 - 1]];
      zN = Math.min(a[1], b[1]); zS = Math.max(a[1], b[1]); xE = env.xe; xW = boxOf(m)[0] - 40;
      // the mainland: the line, closed along the quiet land's east edge by two more points (not shore: art, isArt)
      const mp = new Float32Array((n + 2) * 2); mp.set(m); mp[n * 2] = xE; mp[n * 2 + 1] = b[1]; mp[n * 2 + 2] = xE; mp[n * 2 + 3] = a[1];
      rings = [{ p: mp, art: n - 1, name: 'mainland' }].concat(isles.map(r => ({ p: spikes(r.p, true), art: -1, name: r.name })));
      for (const r of rings) orient(r, true);
      yield* index();
    }
    // a shore line without spikes: a point where it turns back (under 25 degrees) across less than 57 m goes (a sliver the simplified data
    // leaves of a jetty or a fill: a loose slab of bank in the water); an open line keeps its ends
    function spikes(p, closed) {
      let q = Array.from(p); for (let pass = 0; pass < 3; pass++) { const n = q.length / 2, keep = new Uint8Array(n).fill(1); let cut = 0;
        for (let k = closed ? 0 : 1; k < (closed ? n : n - 1); k++) { const a = (k + n - 1) % n, c = (k + 1) % n; if (!keep[a]) continue; const ux = q[a * 2] - q[k * 2], uz = q[a * 2 + 1] - q[k * 2 + 1], wx = q[c * 2] - q[k * 2], wz = q[c * 2 + 1] - q[k * 2 + 1], lu = Math.hypot(ux, uz), lw = Math.hypot(wx, wz);
          if (lu > 1e-6 && lw > 1e-6 && (ux * wx + uz * wz) / (lu * lw) > 0.906 && Math.hypot(q[a * 2] - q[c * 2], q[a * 2 + 1] - q[c * 2 + 1]) < 0.4) { keep[k] = 0; cut++; } }
        if (!cut || n - cut < (closed ? 4 : 2)) break; q = q.filter((u, i) => keep[i >> 1]); }
      return q.length === p.length ? p : Float32Array.from(q);
    }
    const isArt = (r, k) => r.art >= 0 && (r.rev ? k < r.n - 1 - r.art || k === r.n - 1 : k >= r.art);   // a closing edge of the mainland, not shore
    // is this point real land (within the data's reach: between its ends, west of the quiet land's east edge; not in a lake of the index)
    const reach = (x, z) => hasShore && z > zN && z < zS && x < xE - 1 && x > xW;
    // (landAt: from a cell's middle, its answer kept, across the cell's segments to the point, each crossing turning it over; near the data's
    // ends, the east edge or with no grid, the band's own test, landAt0)
    function landAt(x, z) { if (!hasShore || !(z > zN && z < zS) || x > xE - 3 || x < xW + 1) return landAt0(x, z); const i = ci(x), j = ci(z), k = sk(i, j), cx = (i + 0.5) * G + O, cz = (j + 0.5) * G + O; let c = cellL.get(k); if (c === undefined) cellL.set(k, c = landAt0(cx, cz)); const l = SI.get(k); if (!l) return c;
      const ux = x - cx, uz = z - cz; for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], a = l[q + 1], b = (a + 1) % r.n, px = r.p[a * 2], pz = r.p[a * 2 + 1], qx = r.p[b * 2], qz = r.p[b * 2 + 1];
        if (((px - cx) * uz - (pz - cz) * ux >= 0) === ((qx - cx) * uz - (qz - cz) * ux >= 0)) continue; const wx = qx - px, wz = qz - pz; if (((cx - px) * wz - (cz - pz) * wx >= 0) !== ((x - px) * wz - (z - pz) * wx >= 0)) c = !c; } return c; }
    function landAt0(x, z) { if (!(z > zN - 1 && z < zS + 1)) { for (const g of rings) if (g.far && x >= g.box[0] && x <= g.box[2] && z >= g.box[1] && z <= g.box[3] && pip(g.p, x, z)) return false; return true; } const l = bands[clamp(Math.floor(z - bandZ0), 0, bandN - 1)]; let c = false; for (let q = 0; q < l.length; q++) { const e = l[q] * 4, zi = E[e + 1], zj = E[e + 3]; if ((zi > z) !== (zj > z) && x < (E[e + 2] - E[e]) * (z - zi) / (zj - zi) + E[e]) c = !c; } return c; }
    const nSeg = (x0, z0, x1, z1) => { let c = 0; for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) { const l = SI.get(sk(i, j)); if (l) c += l.length / 2; } return c; };
    // the shore in a box: its land (sea: its water) as polygons { p, holes }: each ring's segments in chains, joined round the box's edge;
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

    // ---- the inland water, beaches, soft shore, cliffs, decks, yards: filed on a coarse grid; the places' tops on the fine one; the questions ----
    const nearShore = new Set();   // the grid's cells with shore in them or beside them
    const FG = 8, files = { water: new Map(), beach: new Map(), cliff: new Map(), deck: new Map(), yard: new Map(), soft: new Map() }, THIN = 0.14;
    function file(key, r, pad) { const b = r.box, M = files[key]; for (let i = Math.floor((b[0] - pad) / FG); i <= Math.floor((b[2] + pad) / FG); i++) for (let j = Math.floor((b[1] - pad) / FG); j <= Math.floor((b[3] + pad) / FG); j++) { const k = sk(i, j); let l = M.get(k); if (!l) M.set(k, l = []); l.push(r); } }
    const filed = (key, x, z) => files[key].get(sk(Math.floor(x / FG), Math.floor(z / FG)));
    const inList = (key, x, z) => { const l = filed(key, x, z); if (l) for (const r of l) { const b = r.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return r; } return null; };
    const inWater = (x, z) => !!inList('water', x, z), onDeck = (x, z) => !!inList('deck', x, z), onDataDeck = (x, z, fl) => { const l = filed('deck', x, z); if (l) for (const r of l) { const b = r.box; if (!r.hand && (!fl || r.y != null) && x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return true; } return false; }, inYard = (x, z) => !!inList('yard', x, z);
    // (a segment on a deck all along: at its quarter points)
    const deckOn = (ax, az, bx, bz, ox, oz) => [0.25, 0.75].every(t => onDeck(ax + (bx - ax) * t + ox, az + (bz - az) * t + oz));
    const nearList = (key, x, z, d) => { const l = filed(key, x, z); if (l) for (const r of l) { const b = r.box; if (x > b[0] - d && x < b[2] + d && z > b[1] - d && z < b[3] + d && (pip(r.p, x, z) || edgeD2(r.p, x, z) < d * d)) return true; } return false; };
    // the least squared distance from a point to the shore's segments in its cell and the eight round it (Infinity: none; SX, SZ that segment's run)
    let SX = 0, SZ = 0; const shoreD2 = (x, z) => { let m = Infinity; const i0 = ci(x), j0 = ci(z); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1]; if (isArt(r, k)) continue; const k2 = (k + 1) % r.n, d = segD2(x, z, r.p[k * 2], r.p[k * 2 + 1], r.p[k2 * 2], r.p[k2 * 2 + 1]); if (d < m) { m = d; SX = r.p[k2 * 2] - r.p[k * 2]; SZ = r.p[k2 * 2 + 1] - r.p[k * 2 + 1]; } } } return m; };
    // (landQ: landAt, answered once for a cell no shore crosses: the houses' and trees' many questions)
    const cellL = new Map(), landQ = (x, z) => { const k = sk(ci(x), ci(z)); if (SI.has(k) || x > xE - 3) return landAt(x, z); let v = cellL.get(k); if (v === undefined) cellL.set(k, v = landAt0((ci(x) + 0.5) * G + O, (ci(z) + 0.5) * G + O)); return v; };
    const wet1 = (x, z) => inWater(x, z) || (reach(x, z) && !landQ(x, z) && !onDeck(x, z));
    // (bare: also the working waterfront's yards and the marshes, where no made-up house or tree stands)
    C.wet = (x, z, r, bare) => { if (!C.asked) return false; if (wet1(x, z) || (bare && (inYard(x, z) || inList('soft', x, z) || onSand(x, z)))) return true; if (!(r > 0)) return false; return wet1(x + r, z) || wet1(x - r, z) || wet1(x, z + r) || wet1(x, z - r); };
    // does a box of the map hold any shore or water (what was made there before the questions could be asked is made again)
    C.touches = (x0, z0, x1, z1) => { if (hasShore && x0 < xE && nSeg(Math.max(x0, xW), z0, x1, z1) > 0) return true; for (let i = Math.floor(x0 / FG); i <= Math.floor(x1 / FG); i++) for (let j = Math.floor(z0 / FG); j <= Math.floor(z1 / FG); j++) for (const key of ['water', 'deck']) for (const r of files[key].get(sk(i, j)) || []) { const b = r.box; if (b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0) return true; } return false; };
    // real land (no lake) or a pier's deck: a real building may stand there; y: the ground there
    C.dry = (x, z) => C.asked && ((reach(x, z) && landQ(x, z) && !inWater(x, z)) || onDeck(x, z));
    C.y = (x, z) => { if (!C.asked) return LT + 0.04; const d = inList('deck', x, z); if (d) return d.y != null ? d.y : d.float ? 0.03 : LT + FLAT.deck; const q = raised(x, z); return q && q.i >= 0 ? q.y : LT + 0.04; };
    C.reach = () => hasShore ? [xW, zN, xE - 1, zS] : null;
    C.lake = (x, z) => { const r = C.asked && inList('water', x, z); return r && r.ring ? r.ring.lv : null; };   // the level of a lake the coast sets below its banks at a point, or null
    // the ground the coast built at a point: the place whose land is built up there (beyond its block), -2 a pier's deck, -1 neither
    C.up = (x, z) => { if (!C.asked) return -1; if (onDeck(x, z)) return -2; const q = raised(x, z); return q && q.i >= 0 && !q.top ? q.i : -1; };

    // the places' tops: their rings as flat arrays, each segment filed on the grid (the Bay's places), for the nearest top to a point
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
    const RC = new Map(), LOWQ = { i: -1 }, SFC = Geom.proj([-122.44, 37.76]), NEAR_R = 150;   // (land is built up only within about 21 km of the city; further off, the prototype's low land)
    function raised(x, z) {
      const key = Math.round(x * 256) * 1048576 + Math.round(z * 256); let q = RC.get(key); if (q !== undefined && !(q && q.mk)) return q;
      const mk = q; if (mk) { x = mk.x; z = mk.z; } q = null;   // (a point only marked: answered now, for the point that marked it)
      if (reach(x, z) && landQ(x, z)) {
        const h = env.hoodAt(x, z);
        if (h >= 0 && TP[h] && inTopAt(h, x, z)) q = { i: h, y: env.hAt(h, x, z), top: true };
        else if (env.piers === 'low' || Math.hypot(x - SFC[0], z - SFC[1]) > NEAR_R || nearList('beach', x, z, 0.45) || nearList('soft', x, z, 0.16) || inYard(x, z) || shoreD2(x, z) > RAISE_S * RAISE_S || thinAt(x, z) || nearEnd(x, z)) q = LOWQ;
        else { const t = topNear(x, z, RAISE_D) || gapTop(x, z); q = t ? { i: t[0], y: env.hAt(t[0], x, z), top: false } : LOWQ; }
      }
      if (!mk && RC.size > 400000) RC.clear(); RC.set(key, q); return q;
    }
    // (a point asked where the answer cannot be built-up land: its key taken as raised would, the answer left until asked)
    const mark = (x, z) => { const key = Math.round(x * 256) * 1048576 + Math.round(z * 256); if (!RC.has(key)) { if (RC.size > 400000) RC.clear(); RC.set(key, { mk: 1, x, z }); } };
    const TW = 0.062, BW = 0.26, thinW = (x, z, t) => reach(x, z) && ((!landAt(x + t, z) && !landAt(x - t, z)) || (!landAt(x, z + t) && !landAt(x, z - t)) || (!landAt(x + t * 0.7, z + t * 0.7) && !landAt(x - t * 0.7, z - t * 0.7) && landAt(x + t * 0.7, z - t * 0.7) && landAt(x - t * 0.7, z + t * 0.7)) || (!landAt(x + t * 0.7, z - t * 0.7) && !landAt(x - t * 0.7, z + t * 0.7) && landAt(x + t * 0.7, z + t * 0.7) && landAt(x - t * 0.7, z - t * 0.7))), thinAt = (x, z) => thinW(x, z, TW);   // (a strip of land under about 17 m wide between two waters: a dock or pier the shoreline takes in, drawn low, not built up; diagonally only with land along it)
    let ENDS = null; const nearEnd = (x, z) => { if (!ENDS) ENDS = (env.ends || []).filter(e => { const h = env.hoodAt(e[0], e[1]); return !(h >= 0 && env.inTop(h, e[0], e[1])) || Math.hypot(e[0] - SFC[0], e[1] - SFC[1]) > 60; }); for (const e of ENDS) if ((x - e[0]) ** 2 + (z - e[1]) ** 2 < 6.25) return true; return false; };   // (within 360 m of a bridge's end off every block (a causeway, a toll plaza's fill) or on one 9 km out: none built up, no quay by the approach; its block keeps its wall)
    // (land beyond RAISE_D of every top, one place's within it on two opposite sides, 64 m off at most: built up, no low strip in a slip)
    const nearT = (x, z, dx, dz) => { for (let o = 0.15; o < 0.5; o += 0.15) { const t = topNear(x + dx * o, z + dz * o, RAISE_D); if (t && landQ(x + dx * o, z + dz * o)) return t; } }, gapTop = (x, z) => { for (const [dx, dz] of [[1, 0], [0, 1]]) { const a = nearT(x, z, dx, dz), b = a && nearT(x, z, -dx, -dz); if (b && a[0] === b[0]) return a; } return null; };
    const groundAt = (x, z) => { const q = raised(x, z); return q ? q.i >= 0 ? q.y : LT : null; };
    const len = r => { if (r.len == null) { let l = 0; for (let i = 2; i < r.p.length; i += 2) l += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]); r.len = l; } return r.len; };

    // ---- the beaches, one surface each (BEACH) ----
    // The beaches near each other are one: on a grid, how far each point lies inland of the shoreline (u, below 0 out at sea), its height by that at a beach's slope, so the
    // sand meets the water where the shoreline is. The blocks and the low land stand higher: under the sand they are cut out (deepBox: the squares wholly inside, a little off
    // its inland edge; sheetGrid, before the land and the blocks are laid), and at that edge the sand climbs a steep bank to them. It ends inland along the data's own outline
    // (f: below 0 on the beach). Behind it by hand (DUNES, SEAWALL) low dunes with grass, a wall and a walk. surfP..: the surf on the shallows off it (gl's surf; its edge:
    // how far out, how far along, how open the sea is, how whole it is: 0 where the sheet ends)
    const SHT = new Map(), SC = new Set(), FINE = new Set(), DB1 = 0.08, surfP = [], surfE = [], surfI = [], UN = 16, ll = q => { const a = Geom.proj([q[0], q[3]]), b = Geom.proj([q[2], q[1]]); return [a[0], a[1], b[0], b[1]]; }, DB = DUNES.map(ll), WB = ll(SEAWALL), KB = ll(ROCKY), RB = ll(RIM), CB = ll(CITY);
    const inB = (b, x, z) => x > b[0] && x < b[2] && z > b[1] && z < b[3], ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
    const vn = (x, z, w, s) => sn(x * 0.09 / w, z * 0.09 / w, s);   // (the smooth noise at a size w)
    const isRock = r => !r.lake && r.art < 0 && r.n <= 24 && Math.abs(area2(r.p)) < 0.2 && inB(KB, r.p[0], r.p[1]);
    // (under the sand: a point of a beach's grid well inside its inland edge, or the sea before it; a square of DB1 wholly so)
    const sandIn = (x, z, s) => { for (let a = x + 1; a < x + s; a += G) for (let b = z + 1; b < z + s; b += G) if (SC.has(sk(ci(a), ci(b)))) return true; return false; };   // (Ocean Beach's squares of low land: cut finely under the sand)
    const deepAt = (x, z) => { const l = SHT.get(sk(Math.floor(x / UN), Math.floor(z / UN))); if (l) for (const S of l) { const i = Math.round((x - S.x0) / S.s), j = Math.round((z - S.z0) / S.s); if (i >= 0 && j >= 0 && i < S.nx && j < S.nz && S.deep[j * S.nx + i]) return true; } return false; };
    const deepBox = (x, z) => { const a = Math.floor(x / DB1) * DB1, b = Math.floor(z / DB1) * DB1; return SC.has(sk(ci(x), ci(z))) && deepAt(a + DB1 / 2, b + DB1 / 2) && deepAt(a, b) && deepAt(a + DB1, b) && deepAt(a, b + DB1) && deepAt(a + DB1, b + DB1); };
    // (a block's convex pieces without those squares; the area gone)
    const bare = keep => { let wa = 0; const o = []; for (const s of keep) { let X0 = 1e9, X1 = -1e9, Z0 = 1e9, Z1 = -1e9; for (let q = 0; q < s.length; q += 2) { X0 = Math.min(X0, s[q]); X1 = Math.max(X1, s[q]); Z0 = Math.min(Z0, s[q + 1]); Z1 = Math.max(Z1, s[q + 1]); } const i0 = Math.floor(X0 / DB1), i1 = Math.floor(X1 / DB1), j0 = Math.floor(Z0 / DB1), j1 = Math.floor(Z1 / DB1), mine = []; let gone = 0;
      for (let j = j0; j <= j1; j++) { let from = i0, was = null; for (let i = i0; i <= i1 + 1; i++) { const d = i > i1 ? null : deepBox((i + 0.5) * DB1, (j + 0.5) * DB1); if (d === was) continue; if (was != null) { const P = inBox(s, from * DB1, j * DB1, i * DB1, (j + 1) * DB1); if (P.length >= 6) { if (was) gone += Math.abs(area2(P)); else mine.push(P); } } from = i; was = d; } }
      if (gone > 0) { wa += gone; o.push(...mine); } else o.push(s); } keep.length = 0; for (const s of o) keep.push(s); return wa; };
    const onSand = (x, z, m = 0) => { const l = SHT.get(sk(Math.floor(x / UN), Math.floor(z / UN))); if (l) for (const S of l) { const i = Math.round((x - S.x0) / S.s), j = Math.round((z - S.z0) / S.s); if (i < 0 || j < 0 || i >= S.nx || j >= S.nz) continue; const k = j * S.nx + i; if (S.f[k] < 0 && S.u[k] > -m) return true; } return false; };
    const GRIDS = [];
    function* sheetGrids() {
      const todo = (R.beach || []).filter(r => r.sheet), groups = [];
      for (const r of todo) { const m = [r]; let b = r.box.slice(); for (let q = groups.length - 1; q >= 0; q--) { const g = groups[q]; if (g.m.some(o => m.some(p => o.box[0] < p.box[2] + 0.9 && o.box[2] > p.box[0] - 0.9 && o.box[1] < p.box[3] + 0.9 && o.box[3] > p.box[1] - 0.9))) { m.push(...g.m); b = [Math.min(b[0], g.b[0]), Math.min(b[1], g.b[1]), Math.max(b[2], g.b[2]), Math.max(b[3], g.b[3])]; groups.splice(q, 1); } } groups.push({ m, b }); }
      C.n.sheets = groups.length; for (const g of groups) { const S = yield* sheetGrid(g); if (S) GRIDS.push(S); }
    }
    function* sheets() {
      C.n.sheetTris = 0; for (const S of GRIDS) { cut0(); yield* sheet(S); }
      C.n.surfTris = surfI.length / 3;
    }
    // the ground of a block at the nearest point of its top's edge, within d (null: none so near)
    function edgeY(x, z, d) { let bd = d * d, bi = -1, ex = 0, ez = 0; for (let i = ci(x - d); i <= ci(x + d); i++) for (let j = ci(z - d); j <= ci(z + d); j++) { const l = TI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 5) { const ax = l[q + 1], az = l[q + 2], dx = l[q + 3] - ax, dz = l[q + 4] - az, l2 = dx * dx + dz * dz, t = l2 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0, px = ax + dx * t, pz = az + dz * t, dd = (px - x) ** 2 + (pz - z) ** 2; if (dd < bd) { bd = dd; bi = l[q]; ex = px; ez = pz; } } } return bi >= 0 ? env.hAt(bi, ex, ez) : null; }
    function* sheetGrid({ m: list, b }) {
      const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, cutIt = inB(CB, cx, cz), near = Math.hypot(cx - SFC[0], cz - SFC[1]) < 90, s = near ? 0.08 : 0.18;
      // how open the sea before it is (oc, 0 to 1): of 24 bearings, those with no land for 13 km
      let tq = now(); const late = () => now() - tq > 2.5; let seen = 0; for (let q = 0; q < 24; q++) { if (late()) { yield; tq = now(); } const a = q * Math.PI / 12; let o = true; for (let d = 3; d < 90 && o; d += 3) if (landAt(cx + Math.cos(a) * d, cz + Math.sin(a) * d)) o = false; if (o) seen++; } const oc = clamp((seen / 24 - 0.1) / 0.2, 0, 1);
      const A = 0.42 - 0.2 * oc, B = 0.85 - 0.33 * oc, KW = 0.45 * 0.1 / A, SP = u => KW * Math.log(1 + Math.exp((u - 0.1 / A) / KW)), S0 = SP(0), Hh = u => u * A + (u > -1 ? (B - A) * (SP(u) - S0) : 0), U = h => { if (h <= 0) return h / A; let lo = 0, hi = h / A; for (let q = 0; q < 18; q++) { const m = (lo + hi) / 2; if (Hh(m) < h) lo = m; else hi = m; } return hi; }, OUT = 0.45 + 1.15 * oc, pad = 0.6 + OUT;
      const x0 = b[0] - pad, z0 = b[1] - pad, nx = Math.ceil((b[2] - b[0] + pad * 2) / s) + 1, nz = Math.ceil((b[3] - b[1] + pad * 2) / s) + 1, N = nx * nz; if (N > 4e6) return;
      const sb = new Float32Array(N).fill(1e9), ld = new Float32Array(N).fill(1e9), ls = new Float32Array(N).fill(1e9), ins = new Uint8Array(N); let w = 0; yield;
      const seg2 = (D, ax, az, bx, bz, p) => { const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - p - x0) / s)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + p - x0) / s)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - p - z0) / s)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + p - z0) / s)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = segD2(x0 + i * s, z0 + j * s, ax, az, bx, bz), k = j * nx + i; if (d < D[k]) D[k] = d; } w += (i1 - i0 + 1) * (j1 - j0 + 1); };
      const bd = new Float32Array(N).fill(1e9), inA = (x, z) => list.some(o => x > o.box[0] && x < o.box[2] && z > o.box[1] && z < o.box[3] && pip(o.p, x, z));   // (bd: how far from its inland edge)
      for (const r of list) { const p = r.p; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { if (late()) { yield; tq = now(); } seg2(sb, p[j], p[j + 1], p[i], p[i + 1], pad); { const mx = (p[i] + p[j]) / 2, mz = (p[i + 1] + p[j + 1]) / 2, l = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]) || 1, ox = (p[i + 1] - p[j + 1]) / l * 0.02, oz = -(p[i] - p[j]) / l * 0.02; if (shoreD2(mx, mz) > 0.012 && !(inA(mx + ox, mz + oz) && inA(mx - ox, mz - oz))) seg2(bd, p[j], p[j + 1], p[i], p[i + 1], 0.6); } if (w > 12000) { w = 0; yield; } }
        for (let j = Math.max(0, Math.floor((r.box[1] - z0) / s)); j <= Math.min(nz - 1, Math.ceil((r.box[3] - z0) / s)); j++) for (let i = Math.max(0, Math.floor((r.box[0] - x0) / s)); i <= Math.min(nx - 1, Math.ceil((r.box[2] - x0) / s)); i++) { if (!(i & 15) && late()) { yield; tq = now(); } if (pip(p, x0 + i * s, z0 + j * s)) ins[j * nx + i] = 1; } }
      { const seenS = new Set(); for (let i = ci(x0); i <= ci(x0 + nx * s); i++) for (let j = ci(z0); j <= ci(z0 + nz * s); j++) { if (late()) { yield; tq = now(); } const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1], id = l[q] * 65536 + k; if (r.lake || isArt(r, k) || seenS.has(id) || isRock(r)) continue; seenS.add(id); const c = (k + 1) % r.n; { const ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[c * 2], bz = r.p[c * 2 + 1]; seg2(nearList('beach', (ax + bx) / 2, (az + bz) / 2, near ? 0.1 : 0.35) ? ls : ld, ax, az, bx, bz, pad); } if (w > 12000) { w = 0; yield; } } } }   // (ls: the shore along the beach, ld: beside it)
      const rk = rings.filter(r => isRock(r) && r.p[0] > x0 && r.p[0] < x0 + nx * s && r.p[1] > z0 && r.p[1] < z0 + nz * s), lr = new Float32Array(rk.length ? N : 0).fill(1e9); for (const r of rk) for (let k = 0; k < r.n; k++) { if (late()) { yield; tq = now(); } const c = (k + 1) % r.n; seg2(lr, r.p[k * 2], r.p[k * 2 + 1], r.p[c * 2], r.p[c * 2 + 1], 0.35); }   // (a rock in the sea before it: water round it)
      const sea1 = new Uint8Array(N), act = new Uint8Array(N), deep = new Uint8Array(N), mg = near ? 0.05 : 0.09, u = new Float32Array(N).fill(-99), f = new Float32Array(N).fill(1); w = 0;
      for (let k = 0; k < N; k++) { if (!(k & 32767)) yield; if (sb[k] > 1e8 || (sb[k] > pad * pad && !ins[k])) continue; act[k] = 1; if (!(++w & 15) && late()) { yield; tq = now(); } const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s; if (!(landAt(x, z) && !rk.some(r => pip(r.p, x, z))) && !inWater(x, z)) sea1[k] = 1;
        if (cutIt && bd[k] > mg * mg && (ins[k] || (sea1[k] && ls[k] < 0.09))) { deep[k] = 1; if (ins[k]) SC.add(sk(ci(x), ci(z))); } }
      // (a seam between two of the data's outlines, sand on both sides: under the sand too)
      { const d0 = deep.slice(); for (const o of [1, nx, nx + 1, nx - 1]) for (let k = 0; k < N; k++) if (!(k & 32767) && k) yield; else if (act[k] && !deep[k] && sb[k] < 0.02) { let a = 0, c = 0; for (let q = 1; q < 7; q++) { if (k - o * q >= 0 && d0[k - o * q]) a = a || q; if (k + o * q < N && d0[k + o * q]) c = c || q; } if (a && c && a + c < 9) { deep[k] = 1; if (!sea1[k]) SC.add(sk(ci(x0 + (k % nx) * s), ci(z0 + Math.floor(k / nx) * s))); } } yield; }
      const S = { cutIt, x0, z0, s, nx, nz, u, f, deep, sea1, act, list, near, oc, cx, cz, A, U, Hh, OUT, pad, sb, ld, ls, lr, rk, bd, ins, N }; for (let i = Math.floor(x0 / UN); i <= Math.floor((x0 + nx * s) / UN); i++) for (let j = Math.floor(z0 / UN); j <= Math.floor((z0 + nz * s) / UN); j++) { const k = sk(i, j); let l = SHT.get(k); if (!l) SHT.set(k, l = []); l.push(S); }
      return S;
    }
    function* sheet({ cutIt, x0, z0, s, nx, nz, u, f, sea1, act, list, near, oc, cx, cz, A, U, Hh, OUT, pad, sb, ld, ls, lr, rk, bd, ins, N }) {
      let w = 0;
      // the ground at each point, and whether it is sand; free: none under it
      const u0 = new Float32Array(N).fill(-99), gy = new Float32Array(N).fill(-1), ub = new Float32Array(N).fill(-99), gap = near ? 0 : 0.4;
      const topAt = (x, z) => { if (C.sunk(x, z)) return null; if (deepBox(x - 0.04, z - 0.04) && deepBox(x + 0.04, z - 0.04) && deepBox(x - 0.04, z + 0.04) && deepBox(x + 0.04, z + 0.04)) return -1; const h = env.hoodAt(x, z); if (h >= 0 && TP[h] && inTopAt(h, x, z)) return env.hAt(h, x, z); return edgeY(x, z, BEV + s * 0.8); };
      w = 0; for (let k = 0; k < N; k++) { const d2 = sb[k]; if (!act[k]) continue; if (!(++w & 127)) yield; const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s, d = Math.sqrt(d2), l = Math.min(0.8, Math.sqrt(Math.min(ld[k], ls[k]))), wat = !!sea1[k], land = !wat && landAt(x, z), lake = !wat && !land, close = ins[k] || d < 1;
        const t = close ? topAt(x, z) : null, free = t === -1 || (cutIt && t == null && FINE.has(sk(ci(x), ci(z))) && bd[k] > 0.03 && (ins[k] || ls[k] < 0.02)), q = close && land && t == null && !free ? raised(x, z) : null; gy[k] = t != null ? t : free ? -1 : land ? q && q.i >= 0 ? q.y : LT : lake ? LT : -1; sea1[k] = wat ? 1 : 0;
        const sandy = lake ? false : ins[k] ? true : land ? (d < 0.2 && l < 0.15) || d + l < gap : t != null && t >= 0 && d < 0.9;
        const m = Math.sqrt(Math.min(ld[k], ls[k], 4)); ub[k] = wat ? -Math.sqrt(Math.min(ls[k], 9)) : m; if (sandy && gy[k] >= 0) u0[k] = U(gy[k] + 0.02);
        f[k] = Math.min(ins[k] ? -d : sandy ? -0.05 : d, wat ? -l : lake ? 1 : l); u[k] = Math.max(u0[k], ub[k]); }
      const nb = [-1, 1, -nx, nx, -nx - 1, -nx + 1, nx - 1, nx + 1];
      const DN = (k, x, z) => f[k] < 0.3 && bd[k] < 0.4 && !sea1[k] && DB.some(q => inB(q, x, z));   // (among the dunes: the sand's own edge there ragged)
      for (let k = 0; k < N; k++) { if (!(k & 4095)) yield; if (!act[k]) continue; const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s; if (DN(k, x, z)) f[k] += 0.05 * vn(x, z, 0.3, 21); }
      // (small gaps shut in by the sand, where the data's outlines do not quite meet: sand too)
      { const seen = new Uint8Array(N); for (let k = nx; k < N - nx; k++) { if (!(k & 32767)) yield; if (!act[k] || f[k] < 0 || seen[k]) continue; const st = [k]; let open = false; seen[k] = 1; for (let q = 0; q < st.length; q++) { const a = st[q]; if (a < nx || a >= N - nx || a % nx === 0 || a % nx === nx - 1) { open = true; continue; } for (const o of [-1, 1, -nx, nx]) { const c = a + o; if (!act[c]) open = true; else if (f[c] >= 0 && !seen[c]) { seen[c] = 1; st.push(c); } } if (!(q & 4095)) yield; }
        if (!open && st.length * s * s < 0.3) for (const a of st) { f[a] = -0.05; if (gy[a] >= 0) u0[a] = U(gy[a] + 0.02); u[a] = Math.max(ub[a], u0[a]); } } }
      { const q = u0.slice(); for (let k = nx + 1; k < N - nx - 1; k++) { if (!act[k]) continue; let m = q[k]; for (const o of nb) if (q[k + o] > m) m = q[k + o]; if (m > Math.max(q[k], ub[k]) + 0.16) { u0[k] = m; if (m > u[k]) u[k] = m; } } }   // (beside a step up, as high as it: no ground between two points shows through)
      yield;
      { const s1 = s * (near ? 3.6 : 2), r2 = s1 * Math.SQRT2; for (let q = 0; q < 2; q++) { for (let t = 0; t < N; t++) { const k = q ? N - 1 - t : t, i = k % nx, e = q ? -1 : 1; if (!(t & 32767)) yield; if (!act[k]) continue; const a = i - e >= 0 && i - e < nx, c = i + e >= 0 && i + e < nx, p = k - e * nx, P = p >= 0 && p < N; let v0 = u[k];
        if (a && u[k - e] - s1 > v0) v0 = u[k - e] - s1; if (P) { if (u[p] - s1 > v0) v0 = u[p] - s1; if (a && u[p - e] - r2 > v0) v0 = u[p - e] - r2; if (c && u[p + e] - r2 > v0) v0 = u[p + e] - r2; } u[k] = v0; } } }
      const T = new Float32Array(N), Uu = u, blur = function* (n, u = Uu) { for (let q = 0; q < n * 2; q++) { const o = q & 1 ? nx : 1; T.set(u); for (let k = o; k < N - o; k++) { if (!(k & 32767)) yield; if (!act[k]) continue; const a = act[k - o] && T[k - o] > -50 ? T[k - o] : T[k], c = act[k + o] && T[k + o] > -50 ? T[k + o] : T[k]; u[k] = (a + 2 * T[k] + c) / 4; } } };
      yield* blur(near ? 5 : 1);
      // (raised where the smoothing left it under the ground, by a smooth amount: no less than is missing anywhere)
      { const e = new Float32Array(N); for (let k = 0; k < N; k++) e[k] = act[k] && u0[k] > u[k] ? u0[k] - u[k] : 0; for (let q = 0; q < 3; q++) { T.set(e); for (let k = nx + 1; k < N - nx - 1; k++) { if (!(k & 16383)) yield; if (!act[k]) continue; let m = T[k]; for (const o of nb) if (T[k + o] > m) m = T[k + o]; e[k] = m; } } yield* blur(4, e); for (let k = 0; k < N; k++) if (act[k]) { u[k] += e[k]; if (sea1[k]) { const a = Math.min(pad, Math.sqrt(ls[k])), c = Math.min(pad, Math.sqrt(ld[k])); if (a > c - 0.05) u[k] -= 1.5 * (a - c + 0.05); if (rk.length && lr[k] < 0.1225) { const w = 1 - Math.sqrt(lr[k]) / 0.35; u[k] = Math.min(u[k], u[k] * (1 - ss(0, 0.6, w)) - 0.12 * ss(0, 0.6, w)); } } } yield* blur(1); }   // (at sea nearer the shore beside the beach than the beach's own it gives way: no sand round a headland)
      // the dunes: low humps along the inland edge
      const G1 = new Float32Array(N), H = new Float32Array(N); for (let k = 0; k < N; k++) { if (!act[k]) { H[k] = -1; continue; } if (!(k & 4095)) yield; const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s; let h = Hh(u[k]);
        if (DN(k, x, z)) { const g1 = ss(0.12, 0.3, u[k]) * (1 - ss(0.13, 0.27, Math.sqrt(bd[k]) + 0.07 * vn(x, z, 0.5, 22))); G1[k] = g1; h += g1 * ss(0, 0.07, -f[k]) * (0.05 + 0.04 * vn(x, z, 0.22, 23) + 0.02 * vn(x, z, 0.7, 24)); }
        if (gy[k] >= 0 && f[k] >= 0) h = clamp(gy[k] + 0.004, h, h + 0.12);
        H[k] = h; }
      // the surface: each cell's two triangles, cut where f is 0
      const ids = new Int32Array(N).fill(-1), cuts = new Map(), un = 1 + 1.1 * (1 - oc), code = (uu, g) => 0.01 + 0.1 * Math.max(clamp(uu * un, 0, 1), ss(0, 0.2, g)) + 0.07 * g, W = [], GR = k => { const i = k % nx, x1 = i > 0 && act[k - 1] ? k - 1 : k, x2 = i < nx - 1 && act[k + 1] ? k + 1 : k, z1 = k >= nx && act[k - nx] ? k - nx : k, z2 = k + nx < N && act[k + nx] ? k + nx : k; return [(H[x2] - H[x1]) / (Math.max(1, x2 - x1) * s), (H[z2] - H[z1]) / (Math.max(1, (z2 - z1) / nx) * s)]; };
      const vk = k => { if (ids[k] >= 0) return ids[k]; const [a, c] = GR(k), n = Math.hypot(a * 0.7, 1, c * 0.7); return ids[k] = v(x0 + (k % nx) * s, H[k], z0 + Math.floor(k / nx) * s, -a * 0.7 / n, 1 / n, -c * 0.7 / n, SHEET, 0, null, code(u[k], G1[k])); };
      const ve = (a, c) => { if (a > c) { const q = a; a = c; c = q; } const key = a * 4 + (c - a === 1 ? 0 : c - a === nx ? 1 : c - a === nx + 1 ? 2 : 3); let id = cuts.get(key); if (id != null) return id; const t = f[a] / (f[a] - f[c]), L = q => q[a] + (q[c] - q[a]) * t, xa = x0 + (a % nx) * s, za = z0 + Math.floor(a / nx) * s, xc = x0 + (c % nx) * s, zc = z0 + Math.floor(c / nx) * s, g1 = GR(a), g2 = GR(c), gx = (g1[0] + (g2[0] - g1[0]) * t) * 0.7, gz = (g1[1] + (g2[1] - g1[1]) * t) * 0.7, n = Math.hypot(gx, 1, gz);
        id = v(xa + (xc - xa) * t, L(H), za + (zc - za) * t, -gx / n, 1 / n, -gz / n, SHEET, 0, null, code(L(u), L(G1))); cuts.set(key, id); return id; };
      w = 0; for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const k = j * nx + i, q = [k, k + 1, k + nx + 1, k + nx]; if (!act[q[0]] || !act[q[1]] || !act[q[2]] || !act[q[3]] || Math.max(H[q[0]], H[q[1]], H[q[2]], H[q[3]]) < -0.05 || (f[q[0]] >= 0 && f[q[1]] >= 0 && f[q[2]] >= 0 && f[q[3]] >= 0)) continue;
        if (!(++w & 63)) yield; const sink = sinkAt(x0 + (i + 0.5) * s, z0 + (j + 0.5) * s, 0);
        for (const t of Math.abs(H[q[0]] - H[q[2]]) < Math.abs(H[q[1]] - H[q[3]]) ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) { const P = [], E1 = []; for (let e = 0; e < 3; e++) { const a = q[t[e]], c = q[t[(e + 1) % 3]]; if (f[a] < 0) P.push(vk(a)); if ((f[a] < 0) !== (f[c] < 0)) { const id = ve(a, c); P.push(id); E1.push(id, f[a] < 0 ? c : a); } }
          for (let e = 1; e + 1 < P.length; e++) { tri(sink, P[0], P[e], P[e + 1]); C.n.sheetTris++; } if (E1.length === 4 && E1[0] !== E1[2]) W.push(E1); } }
      // the same, simple: squares of it from its own points, drawn by square where the whole is too far off to be (gl view): the ground is cut out under it
      { const big = near ? 8 : 4, st = []; for (let j = 0; j < nz - 1; j += big) for (let i = 0; i < nx - 1; i += big) st.push([i, j, big]); w = 0;
        while (cutIt && st.length) { if (!(++w & 63)) yield; const [i, j, e] = st.pop(); if (i >= nx - 1 || j >= nz - 1) continue; let a = 0, c = 0; for (let y = j; y <= Math.min(nz - 1, j + e); y++) for (let x = i; x <= Math.min(nx - 1, i + e); x++) { const k = y * nx + x; c++; if (act[k] && f[k] < 0 && H[k] > -0.02) a++; } if (!a) continue;
          if (a === (e + 1) * (e + 1)) { const q = [j * nx + i, j * nx + i + e, (j + e) * nx + i + e, (j + e) * nx + i].map(vk), S2 = sinkAt(x0 + (i + e / 2) * s, z0 + (j + e / 2) * s, 2); tri(S2, q[0], q[1], q[2]); tri(S2, q[0], q[2], q[3]); }
          else if (e > (near ? 2 : 1)) { const h = e / 2; st.push([i, j, h], [i + h, j, h], [i, j + h, h], [i + h, j + h, h]); } } }
      // its inland edge: a skirt down to lower ground behind it; the seawall, its walk
      for (const [a, ka, c, kc] of W) { if (!(++w & 127)) yield; const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2], bx = pos[c * 3], by = pos[c * 3 + 1], bz = pos[c * 3 + 2], g = Math.min(gy[ka], gy[kc]), l = Math.hypot(bx - ax, bz - az); if (l < 1e-5 || Math.max(ay, by) < 0.01) continue; let ox = (bz - az) / l, oz = -(bx - ax) / l; const kx = x0 + (ka % nx) * s, kz = z0 + Math.floor(ka / nx) * s; if ((kx - ax) * ox + (kz - az) * oz < 0) { ox = -ox; oz = -oz; }
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, sk1 = sinkAt(mx, mz, 0);
        if (g < Math.max(ay, by) - 0.012) { const y1 = Math.max(-0.03, g - 0.01), q = [v(ax, ay, az, ox * 0.3, 0.95, oz * 0.3, SHEET, 0, null, vs[a]), v(bx, by, bz, ox * 0.3, 0.95, oz * 0.3, SHEET, 0, null, vs[c]), v(ax, y1, az, ox * 0.6, 0.8, oz * 0.6, SHEET, 0, null, vs[a]), v(bx, y1, bz, ox * 0.6, 0.8, oz * 0.6, SHEET, 0, null, vs[c])]; triN(sk1, q[0], q[2], q[1], ox, oz); triN(sk1, q[1], q[2], q[3], ox, oz); }
        if (inB(WB, mx, mz) && u[ka] > 0.12 && Math.min(ld[ka], ls[ka]) > 0.04) { const GN = (k0, x, z) => { let gx = 0, gz = 0; for (const [di, dj] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { const v1 = f[k0 + dj * nx + di] || 0; gx += v1 * Math.sign(di); gz += v1 * Math.sign(dj); } const n = Math.hypot(gx, gz) || 1; return [gx / n, gz / n]; }, na = GN(ka, ax, az), nb = GN(kc, bx, bz), hw = 0.045, tw = 0.022, pw = 0.11;
          const row = (x, y, z, n) => [[0, -0.03, WALLC, -1, 0.1, 0.8], [0.006, hw, WALLC, -1, 0.1, 1], [0.006, hw, WALLC, 0, 1, 1.1], [tw, hw, WALLC, 0, 1, 1.1], [tw, hw, WALLC, 1, 0, 0.8], [tw, 0.02, WALLC, 1, 0, 0.8], [tw, 0.02, PROM, 0, 1, 1], [pw, 0.02, PROM, 0, 1, 1], [pw + 0.004, 0, PROM, 1, 0.3, 0.8]].map(([o, dy, kd, h, up, sh]) => v(x + n[0] * o, y + dy, z + n[1] * o, n[0] * h, up, n[1] * h, kd, 0, null, sh)), R1 = row(ax, ay, az, na), R2 = row(bx, by, bz, nb);
          for (const e of [0, 2, 4, 6, 7]) { const h = e === 0 ? -1 : e === 4 || e === 7 ? 1 : 0; if (h) { triN(sk1, R1[e], R1[e + 1], R2[e], h * ox, h * oz); triN(sk1, R2[e], R1[e + 1], R2[e + 1], h * ox, h * oz); } else { tri(sk1, R1[e], R1[e + 1], R2[e]); tri(sk1, R2[e], R1[e + 1], R2[e + 1]); } } } }
      // dune grass: small tufts of three leaning blades (close in)
      { let seed = Math.round(cx * 977 + cz * 131) >>> 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; for (let k = 0; k < N; k++) { if (G1[k] < 0.3 || f[k] > -0.03) continue; if (!(++w & 63)) yield; const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s; if (rnd() > 0.95 * ss(-0.35, 0.35, vn(x, z, 0.3, 25)) * G1[k]) continue;
          const px = x + (rnd() - 0.5) * s, pz = z + (rnd() - 0.5) * s, y = H[k] - 0.006, sz = 0.013 + 0.010 * rnd(), a0 = rnd() * 6.283, sink = sinkAt(px, pz, 1); for (let e = 0; e < 4; e++) { const a = a0 + e * 1.571 + rnd() * 0.5, dx = Math.cos(a), dz = Math.sin(a), sh = 0.8 + 0.35 * rnd(), l = v(px - dz * sz * 0.5, y, pz + dx * sz * 0.5, dx * 0.3, 0.9, dz * 0.3, TUFT, 0, null, sh * 0.8), r = v(px + dz * sz * 0.5, y, pz - dx * sz * 0.5, dx * 0.3, 0.9, dz * 0.3, TUFT, 0, null, sh * 0.8), t = v(px + dx * sz * 0.55, y + sz * 2.1, pz + dz * sz * 0.55, 0, 1, 0, TUFT, 0, null, sh * 1.2); sink.push(l, r, t, l, t, r); } C.n.tufts = (C.n.tufts || 0) + 1; } }
      // the surf: the shallows before it, in cells twice the size
      { let mx = 0, mz = 0, xx = 0, zz = 0, xz = 0, n = 0; for (const r of list) for (let i = 0; i < r.p.length; i += 2) { mx += r.p[i]; mz += r.p[i + 1]; n++; } mx /= n; mz /= n; for (const r of list) for (let i = 0; i < r.p.length; i += 2) { const a = r.p[i] - mx, c = r.p[i + 1] - mz; xx += a * a; zz += c * c; xz += a * c; } const an = 0.5 * Math.atan2(2 * xz, xx - zz), ca = Math.cos(an), sa = Math.sin(an), id = new Map();
        const at = k => { let q = id.get(k); if (q == null) { const x = x0 + (k % nx) * s, z = z0 + Math.floor(k / nx) * s; id.set(k, q = surfP.length / 3); surfP.push(x, 0, z); surfE.push(-u[k], x * ca + z * sa, oc, ins[k] ? 1 : 1 - ss(pad * 0.72, pad * 0.96, Math.sqrt(sb[k]))); } return q; };
        // (cells of two along the water's edge, of four further out, or far from the city: lying flat, they meet without a gap)
        const far = !near && oc < 0.3 ? 4 : 2, cell = (i, j, m) => { const k = j * nx + i, q = [k, k + m, k + nx * m + m, k + nx * m]; if (q.some(a => !act[a] || u[a] < -50)) return 2; const a = u[q[0]], b = u[q[1]], c = u[q[2]], d = u[q[3]], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); if (lo > 0.25 || hi < -OUT || !q.some(a => sea1[a])) return m > far ? 2 : 0; if (m > far && hi > -0.2) return 2; const I = q.map(at); surfI.push(I[0], I[2], I[1], I[0], I[3], I[2]); return 0; };
        for (let j = 0; j + 4 < nz; j += 4) for (let i = 0; i + 4 < nx; i += 4) { if (!(++w & 63)) yield; if (cell(i, j, 4) === 2) for (const [e, g] of [[0, 0], [2, 0], [0, 2], [2, 2]]) cell(i + e, j + g, 2); } }
      yield;
    }
    // a rock in the sea: a broken crag on its outline, and a ring of white water round it
    function rockAt(r) {
      const p = r.p, n = r.n, ar = Math.abs(area2(p)); let cx = 0, cz = 0; for (let k = 0; k < n; k++) { cx += p[k * 2] / n; cz += p[k * 2 + 1] / n; } const hh = clamp(0.8 * Math.sqrt(ar), 0.17, 0.28), M1 = 13, sink = sinkAt(cx, cz, 0), R0 = [];
      const ray = a => { const dx = Math.cos(a), dz = Math.sin(a); let m = 0; for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = p[k * 2] - cx, az = p[k * 2 + 1] - cz, ex = p[c * 2] - cx - ax, ez = p[c * 2 + 1] - cz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = (ax * ez - az * ex) / den, q = (ax * dz - az * dx) / den; if (t > m && q >= 0 && q <= 1) m = t; } return Math.max(m, 0.02); };
      for (let e = 0; e < M1; e++) { const a = (e + 0.3 * hs(cx, e, 1)) / M1 * 6.2832, d = ray(a), j = q => hs(cx + e, cz, q), pt = (o, y) => [cx + Math.cos(a) * o, y, cz + Math.sin(a) * o]; R0.push([pt(d * 1.12 + 0.05, -0.03), pt(d * (1.1 + 0.05 * j(2)), Math.max(0.1, hh * (0.6 + 0.16 * j(3)))), pt(d * (0.55 + 0.16 * j(4)), hh * (0.92 + 0.2 * j(5))), a, d]); }
      const pk = [cx + 0.2 * R0[0][4] * hs(cx, cz, 6), hh * 1.12, cz + 0.2 * R0[3][4] * hs(cx, cz, 7)], face = (a, c, d, k, sh) => { const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let X = uy * wz - uz * wy, Y = uz * wx - ux * wz, Z = ux * wy - uy * wx; const l = (Math.hypot(X, Y, Z) || 1) * (Y < 0 ? -1 : 1); X /= l; Y /= l; Z /= l; const q = [a, c, d].map(o => v(o[0], o[1], o[2], X, Y, Z, k, 0, null, o[1] < 0.02 ? sh * 0.7 : sh)); tri(sink, q[0], q[1], q[2]); };
      for (let e = 0; e < M1; e++) { const A = R0[e], Q = R0[(e + 1) % M1], sh = q => 0.95 + 0.16 * hs(cx + e, cz + q, 8); face(A[0], Q[0], A[1], ROCKD, sh(1)); face(Q[0], Q[1], A[1], ROCKD, sh(2)); face(A[1], Q[1], A[2], ROCKD, sh(3)); face(Q[1], Q[2], A[2], ROCK, sh(4)); face(A[2], Q[2], pk, ROCK, sh(5)); }
      const b0 = surfP.length / 3, NR = 24, dr = []; for (let e = 0; e < NR; e++) dr.push(ray(e / NR * 6.2832)); for (let q = 0; q < 2; q++) { const o = dr.slice(); for (let e = 0; e < NR; e++) dr[e] = Math.max(o[e], (o[(e + NR - 1) % NR] + 2 * o[e] + o[(e + 1) % NR]) / 4); }
      for (let e = 0; e < NR; e++) { const a = e / NR * 6.2832, d = dr[e]; for (const o of [-0.02, 0.24]) { surfP.push(cx + Math.cos(a) * (d + o), 0, cz + Math.sin(a) * (d + o)); surfE.push(o, cx + cz + e * 0.2, 2, 1); } } for (let e = 0; e < NR; e++) { const a = b0 + e * 2, c = b0 + (e + 1) % NR * 2; surfI.push(a, c, a + 1, c, c + 1, a + 1); }
      C.n.rocks = (C.n.rocks || 0) + 1;
    }
    // is the shore here the foot of a bluff (a cliff of the data's, or ground 25 m up or more just inland); boulders in the water along it, near the city
    const steep = (x, z, nx, nz) => { if (!inB(KB, x, z)) return false; if (nearList('cliff', x, z, 1.2)) return true; const h = env.hoodAt(x - nx * 0.3, z - nz * 0.3); return h >= 0 && env.hAt(h, x - nx * 0.3, z - nz * 0.3) > land.TOP0 + 0.4; };
    function boulders(ax, az, bx, bz, nx, nz) {
      const l = Math.hypot(bx - ax, bz - az); for (let t = 0.05 + 0.05 * hs(ax, az, 31); t < l; t += 0.13) { const x = ax + (bx - ax) * t / l, z = az + (bz - az) * t / l, q = j => hs(x, z, 32 + j), o = 0.06 + 0.05 * q(1), r = 0.028 + 0.016 * q(2), h = r * (1.1 + 0.4 * q(3)), px = x + nx * o, pz = z + nz * o; if (landAt(px, pz) || onDeck(px, pz)) continue; const sink = sinkAt(px, pz, 1), P = []; for (let e = 0; e < 5; e++) { const a = e * 1.2566 + q(4), d = r * (1 + 0.3 * q(5 + e)); P.push([px + Math.cos(a) * d, pz + Math.sin(a) * d]); }
        for (let e = 0; e < 5; e++) { const A = P[e], Q = P[(e + 1) % 5], X = (A[0] + Q[0]) / 2 - px, Z = (A[1] + Q[1]) / 2 - pz, m = Math.hypot(X, Z) || 1, sh = 0.95 + 0.2 * q(10 + e), a = v(A[0], -0.02, A[1], X / m * 0.7, 0.7, Z / m * 0.7, ROCKD, 0, null, sh * 0.75), c = v(Q[0], -0.02, Q[1], X / m * 0.7, 0.7, Z / m * 0.7, ROCKD, 0, null, sh * 0.75), d = v(px + 0.3 * r * q(16), h, pz + 0.3 * r * q(17), X / m * 0.7, 0.7, Z / m * 0.7, ROCK, 0, null, sh); triN(sink, a, c, d, X / m, Z / m); } }
    }
    // ---- the work ----
    C.job = function* () {
      // 1. the data, a list at a time
      for (const a of data.areas) for (const key of ['shore', 'water', 'beach', 'pier', 'cliff', 'soft']) { const rd = reader(a, key, data.names, recs); while (!rd(1.2)) yield; yield; }
      for (const r of recs) { (R[r.list] || (R[r.list] = [])).push(r); r.box = boxOf(r.p); }
      for (const k in R) C.n[k] = R[k].length;
      for (const l of FEET) { const p = new Float32Array(l.length * 2); l.forEach((q, k) => { const m = Geom.proj(q); p[k * 2] = m[0]; p[k * 2 + 1] = m[1]; }); (R.pier || (R.pier = [])).push({ a: 1, name: '', p, list: 'pier', area: 'bay', box: boxOf(p), hand: true }); }
      if (!recs.length) throw new Error('no shape of the coast could be read');
      yield; C.step = 'index'; yield* shoreIndex(); yield;
      // (a dry flood basin is no lake; water on the sea side of the shore, a channel, is the sea's)
      R.water = (R.water || []).filter(r => r.p.length >= 6 && !/detention basin/i.test(r.name));
      { let q = 0; for (const r of R.water) { if (!(q++ & 31)) yield; if (r.area === 'bay' && hasShore) { let on = 0, m = 0; for (let i = 0; i < r.p.length; i += 2) { if (!reach(r.p[i], r.p[i + 1])) continue; m++; if (landAt(r.p[i], r.p[i + 1])) on++; } r.sea = m > 0 && on < m * 0.5; r.inland = m * 2 === r.p.length && on === m; } } }
      // the lakes wholly on the real land, apart from each other: rings of the index (holes in the land: cut, landAt), below their banks
      if (hasShore) { const acc = []; for (const r of R.water) { if (r.sea || !r.inland || r.area !== 'bay' || Math.abs(area2(r.p)) < 0.004) continue; const b = r.box; if (acc.some(o => o.box[0] < b[2] && o.box[2] > b[0] && o.box[1] < b[3] && o.box[3] > b[1] && (pip(o.p, r.p[0], r.p[1]) || pip(r.p, o.p[0], o.p[1])))) continue; acc.push(r); }
        // (and on the Strip, a lake wholly on a place's top: Bellagio's; none with ?m3d-sink=off, no water cut out of a block)
        if (SINK0) for (const r of R.water) { if (r.area === 'bay' || /detention basin/i.test(r.name) || !r.p.every((q, k) => k & 1 || (() => { const h = env.hoodAt(r.p[k], r.p[k + 1]); return h >= 0 && env.inTop(h, r.p[k], r.p[k + 1]); })())) continue; r.far = true; acc.push(r); }
        for (const r of acc) { const g = { p: r.p, art: -1, name: r.name, lake: r, far: r.far }; orient(g, false); r.ix = true; r.ring = g; rings.push(g); } C.n.lakesIx = acc.length; yield* index(); yield; }
      for (const r of R.water) if (!r.sea) file('water', r, 0);
      yield;
      for (const r of R.beach || []) if (r.p.length >= 6) file('beach', r, 0.5);
      for (const r of R.cliff || []) file('cliff', r, 1.2);
      for (const r of R.soft || []) if (r.p.length >= 6) file('soft', r, 0.3);
      for (const r of R.pier || []) { const ar = (r.a & 1) ? Math.abs(area2(r.p)) : 0, sm = (r.a & 1) ? ar < 0.2 || (ar < 0.6 && !r.p.some((u, k) => !(k & 1) && [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]].some(([dx, dz]) => reach(u + dx, r.p[k + 1] + dz) && landAt(u + dx, r.p[k + 1] + dz)))) : len(r) < 2; if (env.deck) for (let k = 0, n = r.p.length / 2, st = Math.max(1, Math.floor(n / 12)); k < n && !r.gone; k += st) r.gone = env.deck(r.p[k * 2], r.p[k * 2 + 1], sm ? 90 : 0) < Infinity; if (r.gone) continue;   // (a pier under a bridge's deck or end, or a small one within 90 m: the bridge's, none drawn)
        if ((r.a & 1) && !(r.a >> 1) && r.p.length >= 6 && r.area === 'bay') file('deck', r, 0); }
      R.yard = YARDS.map(l => { const p = new Float32Array(l.length * 2); l.forEach((q, k) => { const m = Geom.proj(q); p[k * 2] = m[0]; p[k * 2 + 1] = m[1]; }); return { p, a: 0, box: boxOf(p), area: 'bay', list: 'yard' }; }); for (const r of R.yard) file('yard', r, 0);
      for (const r of R.beach || []) r.sheet = BEACH && r.area === 'bay' && r.p.length >= 6 && r.p.every((u, k) => k & 1 || reach(u, r.p[k + 1]));   // (drawn as one surface: sheets)
      for (const r of R.beach || []) r.big = Math.abs(area2(r.p)) > 1;   // (2 hectares: a beach this large gets a sand slope along a block's edge; a pocket beach under a cliff none)
      { let q = 0; for (const k of SI.keys()) { if (!(q++ & 255)) yield; const i = Math.floor(k / 8192), j = k - i * 8192; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) nearShore.add(sk(i + a, j + b)); } }
      C.step = 'tops'; yield* topIndex(); yield;
      // a pier's deck: flush with the ground it leaves where that is a block or the built-up waterfront, else low (a lake's level: its lowest bank)
      { let q = 0; for (const r of R.pier || []) { if (!(q++ & 15)) yield; if (r.area !== 'bay' || (r.a >> 1) === 1) continue; let hi = -1; const n = r.p.length / 2, step = (r.a & 1) ? 1 : Math.max(1, n - 1);
          for (let k = 0; k < n; k += step) { const x = r.p[k * 2], z = r.p[k * 2 + 1]; for (const [dx, dz] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) { const g = raised(x + dx, z + dz); if (g && g.i >= 0 && g.y > hi) { hi = g.y; r.pi = g.i; } } }
          const wide = (r.a & 1) && Math.abs(area2(r.p)) > 0.05 && 2 * Math.abs(area2(r.p)) / (len(r) + Math.hypot(r.p[0] - r.p[r.p.length - 2], r.p[1] - r.p[r.p.length - 1])) > 0.045;   // (a wharf at least about 13 m wide and 1,000 m² in area)
          r.y = hi > LT + 0.06 && wide && env.piers !== 'low' && Math.hypot((r.box[0] + r.box[2]) / 2 - SFC[0], (r.box[1] + r.box[3]) / 2 - SFC[1]) < SINK_R ? hi : null; r.float = !wide; }   // (a dock, narrower or smaller: afloat, as marinas'; ?m3d-pier=low: every wharf low, as the prototype's)
        for (const r of R.pier || []) if (r.hand && !r.gone) { const cx = (r.box[0] + r.box[2]) / 2, cz = (r.box[1] + r.box[3]) / 2; for (const o of filed('deck', cx, cz) || []) if (o !== r && o.y != null && pip(o.p, cx, cz)) { r.y = o.y; r.pi = o.pi; } } }   // (a deck by hand: at the height of the one it lies on)
      for (const g of rings) if (g.lake) { let lo = Infinity; for (let k = 0; k < g.n; k++) { const x = g.p[k * 2], z = g.p[k * 2 + 1]; for (const [dx, dz] of [[0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]]) { const qx = x + dx, qz = z + dz, h = g.far && env.hoodAt(qx, qz), y = g.far ? (h >= 0 ? env.hAt(h, qx, qz) : null) : groundAt(qx, qz); if (y != null && y < lo) lo = y; } if (!(k & 127)) yield; } g.lv = (lo < Infinity ? lo : LT) - LAKE_D; }
      C.asked = true; yield;

      // 2. the real land: squares of 32 cut down where the shore is busy; near a block along the shore finer, each point on the ground it is built up to
      if (BEACH) { C.step = 'beaches: under'; yield* sheetGrids(); }
      if (hasShore) { C.step = 'land'; let nt = 0;
        const nearTop = (x, z, s) => { for (let i = ci(x - RAISE_D); i <= ci(x + s + RAISE_D); i++) for (let j = ci(z - RAISE_D); j <= ci(z + s + RAISE_D); j++) if (TI.has(sk(i, j))) return true; return false; };
        const stack = []; for (let x = Math.floor(xW / 32) * 32 + O; x < xE - 1; x += 32) for (let z = Math.floor(zN / 32) * 32 + O; z < zS; z += 32) stack.push([x, z, 32]);
        const low = new Map(), look = new Map(), lowV = (x, z) => { const key = Math.round(x * 65536) * 33554432 + Math.round(z * 65536); let id = low.get(key); if (id == null) { id = landV(x, LT, z); low.set(key, id); } return id; };
        const upV = (x, z, q) => { const key = (Math.round(x * 65536) * 33554432 + Math.round(z * 65536)) * 2 + (q.top ? 1 : 0); let id = low.get(key + 'u' + q.i); if (id == null) { const d = 0.03, gx = (env.hAt(q.i, x + d, z) - env.hAt(q.i, x - d, z)) / (2 * d), gz = (env.hAt(q.i, x, z + d) - env.hAt(q.i, x, z - d)) / (2 * d), l = Math.hypot(gx, 1, gz);
          id = v(x, q.top ? q.y - 0.012 : q.y, z, -gx / l, 1 / l, -gz / l, TOPF, 1, q.i); low.set(key + 'u' + q.i, id); } return id; };   // (a point of the built-up land, shared by its place's triangles: it rises with it, gl lift)
        while (stack.length) { cut0(); const [x, z, s] = stack.pop(), x1 = Math.min(x + s, xE - 1), c = nSeg(x, z, x1, z + s), sbch = SC.size > 0 && s <= 32 && inB(RB, x + s / 2, z + s / 2) && sandIn(x, z, s), fine = (c > 0 && nearTop(x, z, s)) || sbch;
          if (s === 32) { rk = Math.round(x / 32) * 8192 + Math.round(z / 32); if (c > 0 && !roots.has(rk)) { const V = []; for (const o of cut(x, z, x1, z + s, false)) { if (Math.abs(area2(o.p)) < 0.4) continue; const holes = o.holes.filter(h => Math.abs(area2(h)) > 0.4).map(h => simp(h, x, z, x1, z + s, 0.4)); if (!flat(simp(o.p, x, z, x1, z + s, 0.4), LT - 0.003, LAND, V, holes)) flat(o.p, LT - 0.003, LAND, V, o.holes); } roots.set(rk, { x: x + 16, z: z + 16, v: V, leaves: [] }); yield; } }
          if ((c > 24 || fine) && s > G) { const hs = s / 2; for (const [dx, dz] of [[0, 0], [hs, 0], [0, hs], [hs, hs]]) if (x + dx < xE - 1) stack.push([x + dx, z + dz, hs]); continue; }
          const pcs = cut(x, z, x1, z + s, false), F = [], Cq = [], Vq = [], coarse = () => { for (const o of pcs) { const k = o.p.length <= 16 && Math.abs(area2(o.p)) < 0.06 ? ROCK : LAND; if (k === ROCK && s > 4) continue; const holes = o.holes.map(h => simp(h, x, z, x1, z + s, 0.09)); if (!flat(simp(o.p, x, z, x1, z + s, 0.09), LT - 0.002, k, Cq, holes)) flat(o.p, LT - 0.002, k, Cq, o.holes); } };
          const under = (qx, qz) => { const h = env.hoodAt(qx, qz); return h >= 0 && TP[h] && inTopAt(h, qx, qz) ? h : -1; };
          if ((!c && !sbch) || (!sbch && pcs.length === 1 && pcs[0].p.length === 8 && !pcs[0].holes.length && Math.abs(area2(pcs[0].p)) > (x1 - x) * s * 0.99)) { if (pcs.length) { const h = under(x + s / 2, z + s / 2); if (h >= 0 && [[x, z], [x1, z], [x, z + s], [x1, z + s]].every(([qx, qz]) => under(qx + (x + s / 2 - qx) * 0.02, qz + (z + s / 2 - qz) * 0.02) === h)) { yield; continue; } }   // (wholly under one block: nobody sees it)
            if (roots.has(rk) && s < 32) { for (const o of pcs) nt += flat(o.p, LT, LAND, F, o.holes); if (F.length) LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: F, root: rk }); yield; continue; }
            for (const o of pcs) nt += flat(o.p, LT, LAND, base, o.holes); yield; continue; }   // (a square the shore does not pass through: land or water; not a smaller piece of four points)
          if (!fine) { for (const o of pcs) nt += flat(o.p, LT, o.p.length <= 16 && Math.abs(area2(o.p)) < 0.06 ? ROCK : LAND, F, o.holes); yield; coarse(); LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: Cq, root: rk }); yield; continue; }   // (a rock in the sea: rock)
          if (s <= G) FINE.add(sk(ci(x + s / 2), ci(z + s / 2))); low.clear(); look.clear(); let w = 0; const sq = sinkAt(x + s / 2, z + s / 2, 0);
          for (const o of cut(x, z, x1, z + s, false)) { let f; try { f = ears(o.p, o.holes); } catch (e) { continue; } const all = o.holes.length ? [].concat(o.p, ...o.holes) : o.p;
            const at = (px, pz, gx, gz) => { const a = raised(px, pz); if (a && a.i >= 0) return a; const key = Math.round(px * 65536) * 33554432 + Math.round(pz * 65536); let u = look.get(key); if (u === undefined) { u = null; if (shoreD2(px, pz) < 1e-4) for (let k = 0; k < 8 && !u; k++) { const lx = px + 0.03 * Math.cos(k * 0.785), lz = pz + 0.03 * Math.sin(k * 0.785); if (Math.hypot(lx - SFC[0], lz - SFC[1]) > NEAR_R) { mark(lx, lz); continue; } const c = raised(lx, lz); if (c && c.i >= 0 && !c.top) u = c; } look.set(key, u); } return u || a || raised(px + (gx - px) * 0.04, pz + (gz - pz) * 0.04) || LOWQ; };   // (a shore point read low, built-up land 4 m off: built up, alike in every triangle; asked once a point)
            const put = (ax, az, bx, bz, cx, cz, d) => { if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-9) return;
              const l1 = (bx - ax) ** 2 + (bz - az) ** 2, l2 = (cx - bx) ** 2 + (cz - bz) ** 2, l3 = (ax - cx) ** 2 + (az - cz) ** 2, m = Math.max(l1, l2, l3), gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3;
              if (SC.has(sk(ci(gx), ci(gz)))) { const q = deepAt(ax, az) + deepAt(bx, bz) + deepAt(cx, cz) + deepAt(gx, gz); if (q === 4 && m < 0.09) return; if (q && m > 0.006 && d < 14) { const [ux, uz, vx, vz, tx, tz] = m === l1 ? [ax, az, bx, bz, cx, cz] : m === l2 ? [bx, bz, cx, cz, ax, az] : [cx, cz, ax, az, bx, bz], hx = (ux + vx) / 2, hz = (uz + vz) / 2; put(ux, uz, hx, hz, tx, tz, d + 1); put(hx, hz, vx, vz, tx, tz, d + 1); return; } }   // (under a beach: none; across its inland edge, finer)
              const P = [at(ax, az, gx, gz), at(bx, bz, gx, gz), at(cx, cz, gx, gz)];
              if (P[0].top && P[1].top && P[2].top) { if (m < 0.1 || d > 8) return; const g = raised(gx, gz); if (g && g.top) return; }   // (under a block: not drawn)
              const ft = () => { if (Math.hypot(gx - SFC[0], gz - SFC[1]) < SINK_R) { mark(gx, gz); return false; } const g = raised(gx, gz); return g && g.top; };   // (far off, its middle under a block: the block's ground or crest)
              if (P[0].i < 0 && P[1].i < 0 && P[2].i < 0) { const g = raised(gx, gz); if (ft()) return; if (m < 0.03 || d > 8 || !g || g.i < 0) { if (!g || g.i < 0 || m < 0.03 || d > 8) { tri(F, lowV(ax, az), lowV(bx, bz), lowV(cx, cz)); nt++; return; } } }
              // (up: a point on built-up land; under a block beside low land it counts as low, the block's wall hides the step. A triangle with both,
              // finer, then cut at its edges' middles: the up part at the place's ground, the low part low, a retaining wall between: no ramp)
              const lowAny = P[0].i < 0 || P[1].i < 0 || P[2].i < 0, U = P.map(q => q.i >= 0 && !(q.top && lowAny)), mixed = (U[0] || U[1] || U[2]) && !(U[0] && U[1] && U[2]);
              if ((m > 0.09 || (mixed && m > 0.012)) && d < 14) { if (m === l1) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; put(ax, az, mx, mz, cx, cz, d + 1); put(mx, mz, bx, bz, cx, cz, d + 1); } else if (m === l2) { const mx = (bx + cx) / 2, mz = (bz + cz) / 2; put(ax, az, bx, bz, mx, mz, d + 1); put(ax, az, mx, mz, cx, cz, d + 1); } else { const mx = (cx + ax) / 2, mz = (cz + az) / 2; put(ax, az, bx, bz, mx, mz, d + 1); put(mx, mz, bx, bz, cx, cz, d + 1); } return; }
              if (P[0].top && P[1].top && P[2].top) return; if (onDeck(gx, gz) && (P[0].i >= 0 || P[1].i >= 0 || P[2].i >= 0)) return;   // (a pier the shoreline takes in: its deck drawn with the piers)
              if (!U[0] && !U[1] && !U[2] && ft()) return; nt++; if (!U[0] && !U[1] && !U[2]) { tri(F, lowV(ax, az), lowV(bx, bz), lowV(cx, cz)); return; }
              const X = [ax, bx, cx], Z = [az, bz, cz]; if (!mixed) { const ids = P.map((q, k) => upV(X[k], Z[k], q)); tri(sq, ids[0], ids[1], ids[2]); return; }
              const o = U[0] === U[1] ? 2 : U[0] === U[2] ? 1 : 0, o1 = (o + 1) % 3, o2 = (o + 2) % 3, mid = (k, q) => { const x = (X[o] + X[k]) / 2, z = (Z[o] + Z[k]) / 2; return [x, z, { i: q.i, y: env.hAt(q.i, x, z), top: false }]; };
              const qa = U[o] ? P[o] : P[o1], qb = U[o] ? P[o] : P[o2], A = mid(o1, qa), Bm = mid(o2, qb);
              if (U[o]) { tri(sq, upV(X[o], Z[o], P[o]), upV(A[0], A[1], A[2]), upV(Bm[0], Bm[1], Bm[2])); const la = lowV(A[0], A[1]), lb = lowV(Bm[0], Bm[1]), l1v = lowV(X[o1], Z[o1]); tri(F, la, l1v, lowV(X[o2], Z[o2])); tri(F, la, lowV(X[o2], Z[o2]), lb); }
              else { tri(F, lowV(X[o], Z[o]), lowV(A[0], A[1]), lowV(Bm[0], Bm[1])); const u1 = upV(X[o1], Z[o1], P[o1]), u2 = upV(X[o2], Z[o2], P[o2]), ub = upV(Bm[0], Bm[1], Bm[2]); tri(sq, u1, u2, ub); tri(sq, u1, ub, upV(A[0], A[1], A[2])); }
              const ex = Bm[0] - A[0], ez = Bm[1] - A[1], el = Math.hypot(ex, ez); if (el < 1e-6) return; let nx = ez / el, nz = -ex / el; const lx = U[o] ? (X[o1] + X[o2]) / 2 : X[o], lz = U[o] ? (Z[o1] + Z[o2]) / 2 : Z[o]; if ((lx - A[0]) * nx + (lz - A[1]) * nz < 0) { nx = -nx; nz = -nz; }   // (the wall faces the low side)
              if (shoreD2((A[0] + Bm[0]) / 2, (A[1] + Bm[1]) / 2) > 0.0016 || Math.abs(ex * SZ - ez * SX) > 0.7 * el * Math.hypot(SX, SZ)) wall(sq, A[0], A[1], Bm[0], Bm[1], nx, nz, A[2].y, Bm[2].y, LT, COPE, QUAY, 1, A[2].i); };   // (along the shore its own face stands; across a strip none)
            for (let q = 0; q < f.length; q += 3) { put(all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1], 0); if (++w > 4) { w = 0; yield; } } }
          if (!sbch) coarse(); LS.push({ x: x + s / 2, z: z + s / 2, s, f: F, c: sbch ? F : Cq, root: rk }); yield; }
        C.n.landTris = nt;
        // the shore's edge: a quay wall where the land is built up (the place's colours; rock at a cliff), else a short bank; none under a block. The
        // wash's lines and the sea's shore lines for its texture
        C.step = 'bank';
        for (const r of rings) { cut0(); const sgn = (() => { for (let k = 0; k < r.n; k++) { const j = (k + 1) % r.n, dx = r.p[j * 2] - r.p[k * 2], dz = r.p[j * 2 + 1] - r.p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 0.2 || isArt(r, k)) continue; const mx = (r.p[k * 2] + r.p[j * 2]) / 2, mz = (r.p[k * 2 + 1] + r.p[j * 2 + 1]) / 2; return landAt(mx + dz / l * 0.03, mz - dx / l * 0.03) ? -1 : 1; } return 1; })();   // (which side the water is on)
          const lv = r.lake ? r.lv : -0.03, bk = r.n <= 8 && Math.abs(area2(r.p)) < 0.06 ? ROCKD : BANK;   // (a rock in the sea)
          if (BEACH && isRock(r)) { rockAt(r); continue; }   // (broken rock, white water round it)
          // (a point's vertices, shared by the segments meeting there: the bank's top and foot; on a beach (b) it starts at the sand's height, in wet
          // sand, a band of wet sand above it, darkest at the water)
          const W = 0.11, pair = new Map(), yB = LT + FLAT.beach + 0.003, yM = LT + FLAT.soft + 0.002, at = (k, b) => { let q = pair.get(k * 3 + b); if (q) return q; const a = (k + r.n - 1) % r.n, c = (k + 1) % r.n; let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1, nx = sgn * dz / l, nz = -sgn * dx / l, x = r.p[k * 2], z = r.p[k * 2 + 1], y0 = b === 1 ? yB : b ? yM : LT, H = y0 - lv, il = 1 / Math.hypot(W, H), kk = b === 1 ? WET : b ? MUD : bk, sb = SOFT && b === 1, ux = sb ? nx * 0.3 : nx * H * il, uy = sb ? 1 : 2 * W * il, uz = sb ? nz * 0.3 : nz * H * il, ks = sb ? SAND : kk;   // (c: a beach's bank dry sand down to the wet, lit as the beach: no dark face)
            q = [v(x, y0, z, ux, uy, uz, ks), v(x + nx * W, lv, z + nz * W, ux, uy, uz, kk, 0, null, b ? 0.86 : 0.8), nx, nz]; if (b) q.push(v(x, y0, z, 0, 1, 0, ks), v(x - nx * (b === 1 ? 0.085 : 0.13), y0, z - nz * (b === 1 ? 0.085 : 0.13), 0, 1, 0, b === 1 ? SAND : MARSH)); pair.set(k * 3 + b, q); return q; };   // (a marsh's edge, b 2: pale mud at the water, into the marsh)
          let run = null; const endRun = () => { if (run && run.p.length >= 4 && !r.lake) washL.push(run); run = null; }, sl = [];
          for (let k = 0; k < r.n; k++) { if (!(k & 63)) yield; if (!(k & 1023)) { pair.clear(); cut0(); } if (isArt(r, k)) { endRun(); if (sl.length > 1) seaL.push(sl.splice(0)); else sl.length = 0; continue; } const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4) continue;
            if (!r.lake) { if (!sl.length) sl.push([ax, az]); sl.push([bx, bz]); }
            const mx = (ax + bx) / 2, mz = (az + bz) / 2, nx = sgn * dz / l, nz = -sgn * dx / l, g = raised(mx - nx * 0.03, mz - nz * 0.03) || raised(mx - nx * 0.08, mz - nz * 0.08);
            let kd = 0;   // 1 a quay, 2 a bank; (0: under a block, or a pier's edge: drawn with the piers)
            if ((g && g.top) || deckOn(ax, az, bx, bz, -nx * 0.03, -nz * 0.03)) kd = 0; else if (g && g.i >= 0) kd = 1; else { const h = env.hoodAt(mx, mz); kd = h >= 0 && TP[h] && inTopAt(h, mx - nx * 0.03, mz - nz * 0.03) ? 0 : 2; }
            if (BEACH && !r.lake && kd !== 1 && nearList('beach', mx, mz, 0.1)) { endRun(); continue; }   // (a beach: its own surface runs down into the water)
            const bluff = BEACH && !r.lake && kd !== 2 && steep(mx, mz, nx, nz); if (bluff) boulders(ax, az, bx, bz, nx, nz);
            if (kd === 1) { const rock = nearList('cliff', mx, mz, 0.6) || bluff, sm = (x, z) => rock ? [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].reduce((a, d) => a + env.hAt(g.i, x + d[0], z + d[1]) / 5, 0) : env.hAt(g.i, x, z), ya = sm(ax, az), yb = sm(bx, bz); if (rock) crag(sinkAt(mx, mz, 0), ax, az, bx, bz, nx, nz, ya, yb, lv, 1, g.i, .5, .38); else sea(sinkAt(mx, mz, 0), ax, az, bx, bz, nx, nz, ya, yb, lv, COPE, 1, g.i);   // (its top rises with the place, its foot stays in water)
              if (!r.lake && !rock && l > 0.02) { r.lampD = (r.lampD || 0) + l; if (r.lampD > 0.6) { r.lampD = 0; lamp([mx - nx * 0.025, Math.max(ya, yb) + 0.035, mz - nz * 0.025, 0.9, g.i]); } } }
            else if (kd === 2) { const b = r.lake ? 0 : !BEACH && nearList('beach', mx - nx * 0.05, mz - nz * 0.05, 0.6) ? 1 : nearList('soft', mx - nx * 0.05, mz - nz * 0.05, 0.12) ? 2 : 0, s = sinkAt(mx, mz, b ? 0 : 1);
              if (SOFT && !b && bk === BANK && !(r.lake && formal(r.lake)) && !thinW(mx - nx * 0.1, mz - nz * 0.1, 0.3)) {   // (a pier's strip keeps its short bank)
                const ws = r.lake ? r.lv : 0, H = LT - ws; bank(s, ax, az, bx, bz, nx, nz, LT, LT, ws, Math.max(0.11, Math.min(0.36, H * 2.5, room(mx, mz, nx, nz, 0.9) * 0.4)), 0, null); }   
              else { const A = at(k, b), Bq = at(j, b); triN(s, A[0], A[1], Bq[0], A[2], A[3]); triN(s, Bq[0], A[1], Bq[1], A[2], A[3]); if (b) { tri(s, A[4], A[5], Bq[4]); tri(s, Bq[4], A[5], Bq[5]); } } }
            // the wash: a soft band along the low shore (1), a thin dark line at a quay's foot (-1); s says which way the water lies
            const wk = kd === 2 || bluff ? 1 : -1; if (!run || run.k !== wk) { endRun(); run = { k: wk, s: sgn, p: [ax, az] }; } run.p.push(bx, bz); }
          endRun(); if (sl.length > 1) seaL.push(sl); }
        yield;
      }

      // 3. the flat shapes on the low land (and the water): marsh and mud, sand, yards, the lakes outside the index; the lakes of the index
      C.step = 'flat';
      for (const r of R.soft || []) { if (r.p.length < 6) continue; cut0(); const b = r.box, ar = Math.abs(area2(r.p)), big = ar > 6; flat(Array.from(r.p), LT + FLAT.soft, r.a === 0 ? MARSH : MUD, big ? base : sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield;
        // where its edge on the low land meets open water (a tidal flat, as Napa's): a pale mud rim sloping into the water, not a cut edge afloat
        const mouths = [];   // (its creeks' mouths: each 2.5 units of its edge on open water)
        if (hasShore && r.area === 'bay') { const p = r.p, n = p.length / 2, sg = area2(p) > 0 ? 1 : -1, yT = LT + FLAT.soft, wetE = new Uint8Array(n), NX = new Float32Array(n), NZ = new Float32Array(n), VS = new Map(), kb = r.a === 0 ? MARSH : MUD;
          for (let k = 0; k < n; k++) { const j = (k + 1) % n, dx = p[j * 2] - p[k * 2], dz = p[j * 2 + 1] - p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 1e-4) continue; NX[k] = sg * dz / l; NZ[k] = -sg * dx / l; const ox = (p[k * 2] + p[j * 2]) / 2 + NX[k] * 0.06, oz = (p[k * 2 + 1] + p[j * 2 + 1]) / 2 + NZ[k] * 0.06; wetE[k] = reach(ox, oz) && !landAt(ox, oz) && env.hoodAt(ox, oz) < 0 && env.hoodAt(ox - NX[k] * 0.12, oz - NZ[k] * 0.12) < 0 ? 1 : 0; }
          const at = k => { let q = VS.get(k); if (q) return q; const a = (k + n - 1) % n; let nx = NX[a] * wetE[a] + NX[k] * wetE[k], nz = NZ[a] * wetE[a] + NZ[k] * wetE[k]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const x = p[k * 2], z = p[k * 2 + 1];
            q = [v(x - nx * 0.1, yT + 0.0006, z - nz * 0.1, 0, 1, 0, kb), v(x, yT + 0.0006, z, 0, 1, 0, MUD, 0, null, 1.08), v(x + nx * 0.1, -0.03, z + nz * 0.1, nx * 0.6, 0.8, nz * 0.6, MUD, 0, null, 0.82)]; VS.set(k, q); return q; };
          let ml = 1.2; for (let k = 0; k < n; k++) { if (!wetE[k]) continue; const j = (k + 1) % n, l = Math.hypot(p[j * 2] - p[k * 2], p[j * 2 + 1] - p[k * 2 + 1]); ml += l; if (ml > 2.5 && r.a === 0) { ml = 0; mouths.push([(p[k * 2] + p[j * 2]) / 2 - NX[k] * 0.12, (p[k * 2 + 1] + p[j * 2 + 1]) / 2 - NZ[k] * 0.12, Math.atan2(-NZ[k], -NX[k])]); } }
          for (let k = 0; k < n; k++) { if (!wetE[k]) continue; const A = at(k), B = at((k + 1) % n), sk2 = sinkAt(p[k * 2], p[k * 2 + 1], 0); tri(sk2, A[0], A[1], B[0]); tri(sk2, B[0], A[1], B[1]); triN(sk2, A[1], A[2], B[1], NX[k], NZ[k]); triN(sk2, B[1], A[2], B[2], NX[k], NZ[k]); if (!(k & 255)) yield; } }
        // its tidal creeks: winding, narrowing, branching, water between pale mud banks: from its mouths on open water in, and some within it
        let seed = Math.round(b[0] * 977 + b[1] * 131) >>> 0; const fr = Math.min(12, (b[2] - b[0]) * (b[3] - b[1]) / ar), rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, ok = (x, z, h) => pip(r.p, x, z) && !inWater(x, z) && env.hoodAt(x, z) === h && (h < 0 || env.inTop(h, x, z));   // (on the low land, or the one block it starts on: a far town's outline holds its marsh)
        const creek = (x, z, a, w, n, br) => { let pv = null; const h = env.hoodAt(x, z); for (let q = 0; q < n && w > 0.007; q++) { if (!ok(x, z, h)) break; const y = h < 0 ? LT + FLAT.soft + 0.002 : env.hAt(h, x, z) + EPS[MARSH] + 0.002, px = -Math.sin(a) * w, pz = Math.cos(a) * w, s = sinkAt(x, z, 0);
          const L = v(x + px, y, z + pz, 0, 1, 0, MUD, 0, null, 0.96), Cc = v(x, y, z, 0, 1, 0, CHAN), Rr = v(x - px, y, z - pz, 0, 1, 0, MUD, 0, null, 0.96); if (pv) { tri(s, pv[0], pv[1], L); tri(s, pv[1], Cc, L); tri(s, pv[1], pv[2], Cc); tri(s, pv[2], Rr, Cc); } pv = [L, Cc, Rr];
          if (br > 0 && (q === 4 || q === 10) && n - q > 5) creek(x, z, a + (rnd() < 0.5 ? 1 : -1) * (0.7 + 0.4 * rnd()), w * 0.68, Math.round((n - q) * 0.7), br - 1); a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * 0.16; z += Math.sin(a) * 0.16; w *= 0.93; } };
        if (r.a === 0 && ar > 0.4) { for (let q = 0; q < Math.min(mouths.length, 400); q++) { const [x, z, a] = mouths[q]; creek(x, z, a, 0.08 + rnd() * 0.05, 18, 1); if (!(q & 7)) yield; }
          for (let q = Math.round(Math.min(800, ar / 4.5) * fr), c = Math.max(Math.round(Math.min(800, ar / 4.5) / fr), Math.min(800, Math.round(ar / 15))); q > 0 && c > 0; q--) { const x = b[0] + rnd() * (b[2] - b[0]), z = b[1] + rnd() * (b[3] - b[1]), a = rnd() * 6.283, w = 0.06 + rnd() * 0.05; if (ok(x, z, env.hoodAt(x, z))) { c--; creek(x, z, a, w, 13, 1); } if (!(q & 7)) yield; } }   // (within: one every 4.5 units² of its box, 9 hectares, and at least one every 15 of its own: several in sight at mid zoom)
        // patches of greener pickleweed and paler dry grass on the marsh: ragged blobs wholly in it, a core fading to the marsh's colour at the rim
        // (no edge to see), none over another (a grid; a step of height each); drawn close in (fine)
        const PG = new Map(), pk = (x, z) => Math.floor(x / 2.2) * 65536 + Math.floor(z / 2.2);
        let left = Math.min(3000, Math.round(ar / 1.5)); if (r.a === 0) for (let q = Math.round(left * fr); q > 0 && left > 0; q--) { const x = b[0] + rnd() * (b[2] - b[0]), z = b[1] + rnd() * (b[3] - b[1]), rr = 0.2 + rnd() ** 2 * 0.8, h = env.hoodAt(x, z), P = [], ph = rnd() * 6.283, kp = rnd() < 0.7 ? PICK : STRAW; if (!(q & 31)) yield;
          let clash = false; for (let i = -1; i <= 1 && !clash; i++) for (let j = -1; j <= 1; j++) for (const o of PG.get(pk(x + i * 2.2, z + j * 2.2)) || []) if (Math.hypot(o[0] - x, o[1] - z) < (o[2] + rr) * 1.1) { clash = true; break; } if (clash) continue;
          for (let e = 0; e < 7; e++) { const a = ph + (e + rnd() * 0.7) * 0.8976, f = rr * (0.7 + 0.6 * rnd()), g = f * (0.55 + 0.25 * rnd()); P.push(x + Math.cos(a) * f * 1.3, z + Math.sin(a) * f * 1.3, x + Math.cos(a + 0.2) * g, z + Math.sin(a + 0.2) * g); } if (!ok(x, z, h) || !P.every((u, e) => e & 1 || e % 4 === 2 || ok(u, P[e + 1], h))) continue;
          { const l = PG.get(pk(x, z)); if (l) l.push([x, z, rr]); else PG.set(pk(x, z), [[x, z, rr]]); left--; }
          const y = (h < 0 ? LT + FLAT.soft + 0.001 : env.hAt(h, x, z) + EPS[MARSH] + 0.001) + (q & 3) * 0.00015, k0 = kind.length, s = sinkAt(x, z, 1); v(x, y, z, 0, 1, 0, kp, 0, null, 0.94); for (let e = 0; e < 28; e += 4) v(P[e], y, P[e + 1], 0, 1, 0, MARSH);
          for (let e = 0; e < 7; e++) tri(s, k0, k0 + 1 + e, k0 + 1 + (e + 1) % 7); C.n.pk = (C.n.pk || 0) + 1; } }
      for (const r of R.beach || []) { if (r.p.length < 6 || r.sheet) continue; cut0(); const b = r.box; flat(Array.from(r.p), LT + FLAT.beach, SAND, sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield; }
      for (const r of R.yard) { cut0(); yield* yard(r); }
      for (const r of R.water) { if (r.sea || r.ix) continue; cut0(); const b = r.box, big = r.area === 'bay' && Math.abs(area2(r.p)) > 6, y = (r.area === 'bay' ? LT : env.farY) + FLAT.water; flat(Array.from(r.p), y, WATER, big ? base : sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0)); yield; }
      // the lakes of the index: their surfaces, below their banks (the sea's material: js/map3d.js); one on a block's top rises with it
      for (const g of rings) if (g.lake) { let f; try { f = ears(Array.from(g.p)); } catch (e) { continue; } const b = lake.pos.length / 3; for (let k = 0; k < g.n; k++) lake.pos.push(g.p[k * 2], g.lv, g.p[k * 2 + 1]); for (let q = 0; q < f.length; q += 3) lake.idx.push(b + f[q], b + f[q + 2], b + f[q + 1]);
        let h = -1; if (f.length) { const gx = (g.p[f[0] * 2] + g.p[f[1] * 2] + g.p[f[2] * 2]) / 3, gz = (g.p[f[0] * 2 + 1] + g.p[f[1] * 2 + 1] + g.p[f[2] * 2 + 1]) / 3; h = env.hoodAt(gx, gz); if (h >= 0 && !inTopAt(h, gx, gz)) h = -1; }   /* (the Strip's places too: inTopAt asks env.inTop for one with no TP) */ lake.by.push([h, b, lake.pos.length / 3, g.lv, lake.idx.length - f.length, f.length, (g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2, Math.hypot(g.box[2] - g.box[0], g.box[3] - g.box[1]) / 2, g.far ? 1 : 0]); yield; }
      yield;

      // 4. on the blocks, a place at a time (its vertices together: they rise with it): water cut out, quay walls, sand, marsh, decks, yards, slopes
      C.step = 'places'; for (let q = 0; q < 200 && env.fineBusy && env.fineBusy(); q++) yield 'wait';   // (the close relief, its triangles cut too: waited for, a tenth of a second a turn, 20 s at most)
      const meshes = [['fine', env.mesh && env.mesh('fine')], ['tile', env.mesh && env.mesh('tile')]].filter(m => m[1]);
      // (every place's cut cells first; then a cell its edge stands in water in, a neighbour's cut cell or open water, cut for it too; then the work)
      for (let i = 0; i < env.n; i++) yield* place(i, meshes, 1);
      for (const [i, mine] of MINE) { const mset = new Set(mine), add = new Set(), bb = env.BB[i], far = Math.hypot((bb[0] + bb[2]) / 2 - SFC[0], (bb[1] + bb[3]) / 2 - SFC[1]) >= SINK_R; for (const t of EDGE.get(i)) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) for (let f = 0.125; f < 1; f += 0.25) { const x = t.p[b] + (t.p[a] - t.p[b]) * f, z = t.p[b + 1] + (t.p[a + 1] - t.p[b + 1]) * f;
          for (const [dx, dz] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]]) { const qx = x + dx, qz = z + dz, key = sk(ci(qx), ci(qz)); if (!mset.has(key) && !add.has(key) && waterAt(qx, qz) && !onDataDeck(qx, qz) && (chan.has(key) || (far && shoreD2(qx, qz) >= W0 * W0 * 4))) add.add(key); } }   // (far off also in open water: a thin corner)
        for (const key of add) { let c = chan.get(key); if (!c) chan.set(key, c = { land: null, x0: Math.floor(key / 8192) * G + O, z0: (key % 8192) * G + O, ps: new Set() }); c.ps.add(i); mine.push(key); } yield; }
      if (BEACH) { C.step = 'beaches'; yield* sheets(); C.step = 'places'; }
      for (let i = 0; i < env.n; i++) { cut0(); const v0 = kind.length; yield* place(i, meshes, 2); if (kind.length > v0) lifts.push([i, v0, kind.length]); }

      // 5. the piers: flush decks on walls with their lamps, low decks with low sides, rock ridges
      C.step = 'piers'; { let np = 0;
        for (const r of R.pier || []) { cut0(); if (r.gone) continue; yield;   // (a pier a step: faces on piles are the heaviest)
          const shape = r.a & 1, kd = r.a >> 1, b = r.box, fl = r.y != null, fo = !!r.float && !kd, yb = (r.area === 'bay' ? LT : env.farY), y = fl ? r.y + 0.004 : fo ? 0.026 : kd && r.area === 'bay' ? 0.05 : yb + FLAT.deck;   // (fo: a dock afloat beside a quay; a breakwater or groyne a little over the water, not at the land's)
          const big = fl || len(r) > 1.2 || (shape && Math.abs(area2(r.p)) > 0.02), s = sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, big ? 0 : 1);
          if (shape) { if (r.p.length < 6) continue; const ar = Math.abs(area2(r.p)); if (env.piers === 'big' && ar < 0.05) continue;
            // (a breakwater rock; its sides: in the water, or against the land; a flush deck held to the land along a fifth of its outline or more is the city's own ground, a plaza
            // or a promenade, in the place's colours; the rest are piers, concrete with a darker edge)
            const p = Array.from(r.p), sg = area2(p) > 0 ? 1 : -1, sd = []; let ld = 0, held = 0, all = 0;
            for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l < 0.012) continue; const nx = sg * dz / l, nz = -sg * dx / l, mx = (p[i] + p[j]) / 2 + nx * 0.03, mz = (p[i + 1] + p[j + 1]) / 2 + nz * 0.03; all += l;
              const h = env.hoodAt(mx, mz); if (r.hand) { if (onDataDeck(mx, mz)) continue; } else { if ((r.area === 'bay' && reach(mx, mz) && landAt(mx, mz)) || (h >= 0 && TP[h] && inTopAt(h, mx, mz) && !C.sunk(mx, mz))) { held += l; continue; } if (onDataDeck(mx, mz)) continue; }   // (a side only where it stands in water; by hand: where no data deck goes on)
              sd.push(i, j, dx, dz, l, nx, nz); }
            const pz = fl && !kd && r.pi != null && (held > all * 0.2 || r.hand); flat(p, y, pz ? TOPF : kd === 1 ? ROCK : kd ? BREAK : DECK, s, null, pz ? r.pi : null);
            for (let q = 0; q < sd.length; q += 7) { if (!(q % 56) && q) yield; const [i, j, dx, dz, l, nx, nz] = sd.slice(q, q + 7);
              if (fl) piles(s, sinkAt(p[i], p[i + 1], 1), p[j], p[j + 1], p[i], p[i + 1], nx, nz, y, -0.03, pz ? COPE : DECKE, pz ? r.pi : null); else if (kd === 1) crag(s, p[j], p[j + 1], p[i], p[i + 1], nx, nz, y, y, -0.03, 0, null, 0.45, 0.06); else wall(s, p[j], p[j + 1], p[i], p[i + 1], nx, nz, y, y, fo ? 0.004 : -0.03, null, SIDE, 0, null);
              if (fl && !kd) { ld += l; while (ld > 0.3) { ld -= 0.3; const t = 1 - ld / l; lamp([p[j] + dx * t - nx * 0.02, y + 0.03, p[j + 1] + dz * t - nz * 0.02, 1]); } } }
            continue; }
          // a line: a deck of its kind's width (a pier 9 m, a groyne 8), a breakwater a low rough ridge of rock 20 m wide, its crest a little over the water
          if (len(r) < (env.piers === 'big' ? 150 : 45) * K) continue;
          const hw = (kd === 1 ? 10 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, L = [], Rr = [], Cc = [], Ls = [], Rs = [];
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (kd === 1) { const yc = (r.area === 'bay' ? 0.045 : yb + 0.02) + 0.01 * hs(x, z, 3), j1 = hs(x, z, 5), j2 = hs(x, z, 6); L.push(v(x - dz * hw, -0.03, z + dx * hw, -dz * 0.6, 0.8, dx * 0.6, ROCKD, 0, null, 0.7)); Ls.push(v(x - dz * hw * (0.5 + 0.1 * j1), yc * 0.55, z + dx * hw * (0.5 + 0.1 * j1), -dz * 0.65, 0.75, dx * 0.65, ROCK, 0, null, 0.85 + 0.12 * j1));
              Cc.push(v(x, yc, z, 0, 1, 0, ROCK, 0, null, 1 + 0.1 * j2)); Rs.push(v(x + dz * hw * (0.5 + 0.1 * j2), yc * 0.55, z - dx * hw * (0.5 + 0.1 * j2), dz * 0.65, 0.75, -dx * 0.65, ROCK, 0, null, 0.85 + 0.12 * j2)); Rr.push(v(x + dz * hw, -0.03, z - dx * hw, dz * 0.6, 0.8, -dx * 0.6, ROCKD, 0, null, 0.7)); }
            else { L.push(v(x - dz * hw, y, z + dx * hw, 0, 1, 0, kd ? BREAK : DECK)); Rr.push(v(x + dz * hw, y, z - dx * hw, 0, 1, 0, kd ? BREAK : DECK)); } }
          let ld = 0;
          for (let k = 0; k + 1 < n; k++) { if (kd === 1) { for (const [A, B] of [[L, Ls], [Ls, Cc], [Cc, Rs], [Rs, Rr]]) { tri(s, A[k], B[k], A[k + 1]); tri(s, B[k], B[k + 1], A[k + 1]); } continue; }
            tri(s, L[k], Rr[k], L[k + 1]); tri(s, Rr[k], Rr[k + 1], L[k + 1]); const ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[k * 2 + 2], bz = r.p[k * 2 + 3], dl = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / dl, nz = -(bx - ax) / dl;
            if (r.area === 'bay' && reach(ax, az) && landAt((ax + bx) / 2, (az + bz) / 2)) continue;
            for (const sd of [1, -1]) { const qa = [ax + nx * hw * sd, az + nz * hw * sd], qb = [bx + nx * hw * sd, bz + nz * hw * sd]; if (fl && !kd) piles(s, sinkAt(ax, az, 1), qa[0], qa[1], qb[0], qb[1], nx * sd, nz * sd, y, -0.03, DECKE, null); else wall(s, qa[0], qa[1], qb[0], qb[1], nx * sd, nz * sd, y, y, fo ? 0.004 : -0.03, null, fl ? PILE : SIDE, 0, null); }   // (a flush pier on piles: its face as a wharf's)
            if (fl && !kd) { ld += dl; while (ld > 0.32) { ld -= 0.32; const t = 1 - ld / dl; lamp([ax + (bx - ax) * t + nx * hw * 0.6, y + 0.03, az + (bz - az) * t + nz * hw * 0.6, 1]); } } }
        } }
      yield;

      // the wash along the blocks' outlines (env.rings): a soft band outside the data's reach, a thin dark line where a block's wall stands in the water
      C.step = 'wash'; const wash2 = [], bx = C.reach(), inR = (x, z) => bx && x > bx[0] && x < bx[2] && z > bx[1] && z < bx[3]; let wq = 0;
      for (const pieces of env.rings || []) for (const rs of pieces) for (const r of rs) { let run = null; const n = r.length, end = () => { if (run && run.p.length > 1) wash2.push(run); run = null; }; if (!(wq++ & 15)) yield;
        for (let q = 0; q <= n; q++) { const a = r[q % n], b2 = r[(q + 1) % n], mx = (a[0] + b2[0]) / 2, mz = (a[1] + b2[1]) / 2, l = Math.hypot(b2[0] - a[0], b2[1] - a[1]) || 1, ox = (b2[1] - a[1]) / l, oz = -(b2[0] - a[0]) / l, k = !inR(mx, mz) ? 1 : C.wet(mx + ox * 0.06, mz + oz * 0.06, 0) && !C.sunk(mx + ox * 0.06, mz + oz * 0.06) && !onSand(mx + ox * 0.06, mz + oz * 0.06) ? -1 : 0;
          if (q === n || !k || (run && run.k !== k)) end(); if (q === n || !k) continue; if (!run) run = { p: [a], k }; run.p.push(b2); } end(); }
      // the vertices in parts of at most PV, cut where no triangle reaches across (a safe point): each part its own buffers, sent in frames of
      // their own (gl). Every list of triangles split by part, each run rebased to its part's first vertex: { a, o } (part p: a[o[p] .. o[p + 1]])
      C.step = 'pack'; const n = kind.length, PV = 210000, parts = []; { safe.push(n); let a = 0, l = 0; for (const s of safe) { if (s - a > PV && l > a) { parts.push([a, l]); a = l; } l = s; } parts.push([a, n]); }
      const NP = parts.length, PS = parts.map(p => p[0]), pOf = k => { let lo = 0, hi = NP - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (PS[m] <= k) lo = m; else hi = m - 1; } return lo; }; C.n.cross = 0;
      function* split(l) { const c = new Int32Array(NP + 1), pk = new Uint8Array(l.length / 3); for (let t = 0; t < l.length; t += 3) { if (!(t & 32767) && t) yield; const p = pOf(l[t]); if (pOf(l[t + 1]) !== p || pOf(l[t + 2]) !== p) { pk[t / 3] = 255; C.n.cross++; continue; } pk[t / 3] = p; c[p + 1] += 3; }
        for (let p = 0; p < NP; p++) c[p + 1] += c[p]; const a = new Uint32Array(c[NP]), w = c.slice(0, NP); for (let t = 0; t < l.length; t += 3) { const p = pk[t / 3]; if (p === 255) continue; const b = PS[p]; a[w[p]++] = l[t] - b; a[w[p]++] = l[t + 1] - b; a[w[p]++] = l[t + 2] - b; } return { a, o: c }; }
      const typed = function* (T, src, m) { const o = new T(src.length); for (let k = 0; k < src.length; k++) { if (!(k & 65535) && k) yield; o[k] = m ? m(src[k]) : src[k]; } return o; };
      if (BEACH) { const l = washL.splice(0); for (const r of l) { let q = null; for (let k = 0; k + 3 < r.p.length; k += 2) { const a = r.p[k], b = r.p[k + 1], c = r.p[k + 2], d = r.p[k + 3], dx = c - a, dz = d - b, ln = Math.hypot(dx, dz) || 1, on = onSand((a + c) / 2 + r.s * dz / ln * 0.04, (b + d) / 2 - r.s * dx / ln * 0.04); if (on) { q = null; continue; } if (!q) washL.push(q = { k: r.k, s: r.s, p: [a, b] }); q.p.push(c, d); } }   // (no wash where a beach has its own surf, nor a lamp on a quay under it)
        for (let k = lamps.length - 1; k >= 0; k--) if (onSand(lamps[k][0], lamps[k][2])) lamps.splice(k, 1); }
      const M = C._made = { n, parts, lifts, lamps, surf: surfI.length ? { pos: Float32Array.from(surfP), edge: Float32Array.from(surfE), idx: Uint32Array.from(surfI) } : null, wash: washL, wash2, sea: seaL, rem: { tile: Int32Array.from(rem.tile), fine: Int32Array.from(rem.fine) }, lake: { pos: Float32Array.from(lake.pos), idx: Uint32Array.from(lake.idx), by: lake.by } }; yield;
      M.P = yield* typed(Float32Array, pos); M.N = yield* typed(Int8Array, nor, x => Math.round(clamp(x, -1, 1) * 127)); M.liftW = yield* typed(Float32Array, liftW); M.kind = yield* typed(Uint8Array, kind); M.vp = yield* typed(Int16Array, vp); M.vs = yield* typed(Float32Array, vs);
      { const byP = new Map(); for (let k = 0; k < n; k++) { const p = vp[k]; if (!(k & 32767)) yield; if (p < 0) continue; let l = byP.get(p); if (!l) byP.set(p, l = []); l.push(k); } M.byP = new Map([...byP].map(([p, l]) => [p, Int32Array.from(l)])); }
      M.base = yield* split(base); M.mid = yield* split(mid); M.LS = []; const lv = new Map(); for (let q = 0; q < LS.length; q++) { const e = LS[q]; if (!(q & 31)) yield; M.LS.push({ x: e.x, z: e.z, s: e.s, f: yield* split(e.f), c: yield* split(e.c) }); let l = lv.get(e.root); if (!l) lv.set(e.root, l = []); l.push(q); }
      M.roots = []; for (const [k, r] of roots) { M.roots.push({ x: r.x, z: r.z, v: yield* split(r.v), leaves: Int32Array.from(lv.get(k) || []) }); yield; }
      M.squares = []; const nd = [0, 0, 0], E0 = []; let q = 0; for (const k of new Set([...det[0].keys(), ...det[1].keys(), ...det[2].keys(), ...fsq.keys()])) { if (!(q++ & 15)) yield; const t = []; for (let m = 0; m < 3; m++) { const a = det[m].get(k) || E0; if (m < 2) nd[m] += a.length / 3; else C.n.low = (C.n.low || 0) + a.length / 3; t.push(yield* split(a)); } const f = fsq.get(k);
        M.squares.push({ x: (Math.floor(k / 8192) - 4096 + 0.5) * CH, z: (k % 8192 - 4096 + 0.5) * CH, idx: t[0], fine: t[1], low: t[2], far: f && (f.tile.length || f.fine.length) ? (nd[2] += f.idx.length / 3, { idx: yield* split(f.idx), tile: Int32Array.from(f.tile), fine: Int32Array.from(f.fine) }) : null }); }
      Object.assign(C.n, { verts: n, parts: NP, base: base.length / 3, mid: mid.length / 3, flat: nd[0], fine: nd[1], squares: M.squares.length, farTris: nd[2], farSquares: fsq.size, removed: [rem.tile.length, rem.fine.length], lamps: lamps.length, lakeTris: lake.idx.length / 3, chan: chan.size, lsFine: LS.reduce((a, e) => a + e.f.length / 3, 0), lsCoarse: LS.reduce((a, e) => a + e.c.length / 3, 0), lsFar: [...roots.values()].reduce((a, r) => a + r.v.length / 3, 0) });
      // (what was built with, let go: the questions keep only their own files and caches)
      for (const l of [pos, nor, kind, vp, vs, liftW, base, mid, LS, safe, rem.tile, rem.fine, lake.pos, lake.idx]) l.length = 0; det.forEach(d => d.clear()); fsq.clear(); roots.clear(); RC.clear(); chan.forEach(c => { c.land = null; });
      C.step = 'done'; C.done = true;
    };

    // a yard: the paved ground (on the low land; on a block, place lays it), lanes, rows of container stacks along its long side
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

    // a shape p laid on place i's ground, split where the ground is not flat (norm: the ground's slope as the normal; skip(x, z): left out)
    const convex4 = p => { let s = 0; for (let a = 0; a < 8; a += 2) { const b = (a + 2) % 8, c = (a + 4) % 8, cr = (p[b] - p[a]) * (p[c + 1] - p[b + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[b]); if (cr > 1e-9) { if (s < 0) return false; s = 1; } else if (cr < -1e-9) { if (s > 0) return false; s = -1; } } return s !== 0; };
    function lay(i, p, k, sink, holes, norm, skip) {
      let f; const hs = holes && holes.length;
      if (!hs && p.length === 6) f = [0, 1, 2]; else if (!hs && p.length === 8 && convex4(p)) f = [0, 1, 2, 0, 2, 3]; else try { f = ears(p, holes); } catch (e) { return; }
      const all = hs ? [].concat(p, ...holes) : p, e = EPS[k] || 0.02, ids = new Map(), tinted = k === TOPF;
      const vid = (x, z) => { const key = Math.round(x * 4096) * 8388608 + Math.round(z * 4096); let id = ids.get(key); if (id == null) { const y = env.hAt(i, x, z); let nx = 0, ny = 1, nz = 0; if (norm) { const d = 0.02, gx = (env.hAt(i, x + d, z) - env.hAt(i, x - d, z)) / (2 * d), gz = (env.hAt(i, x, z + d) - env.hAt(i, x, z - d)) / (2 * d), l = Math.hypot(gx, 1, gz); nx = -gx / l; ny = 1 / l; nz = -gz / l; }
        id = v(x, y + e, z, nx, ny, nz, k, 1, tinted ? i : null); ids.set(key, id); } return id; };
      const put = (ax, az, bx, bz, cx, cz, d) => {
        if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-8) return;
        if (skip && d < 4) { const l = Math.max(Math.abs(bx - ax) + Math.abs(bz - az), Math.abs(cx - ax) + Math.abs(cz - az), Math.abs(cx - bx) + Math.abs(cz - bz)), s0 = skip((ax + bx + cx) / 3, (az + bz + cz) / 3);
          if (l > 0.05 && (s0 !== skip(ax, az) || s0 !== skip(bx, bz) || s0 !== skip(cx, cz) || s0 !== skip((ax + bx) / 2, (az + bz) / 2))) { const abx = (ax + bx) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, caz = (cz + az) / 2; put(ax, az, abx, abz, cax, caz, d + 1); put(abx, abz, bx, bz, bcx, bcz, d + 1); put(cax, caz, bcx, bcz, cx, cz, d + 1); put(abx, abz, bcx, bcz, cax, caz, d + 1); return; }
          if (s0) return; }
        if (d < 3) { const ya = env.hAt(i, ax, az), yb = env.hAt(i, bx, bz), yc = env.hAt(i, cx, cz), ym = env.hAt(i, (ax + bx + cx) / 3, (az + bz + cz) / 3), l = Math.max(Math.abs(bx - ax) + Math.abs(bz - az), Math.abs(cx - ax) + Math.abs(cz - az)), tol = Math.max(e * 0.4, 0.002);
          if (l > 0.1 && (Math.abs(ym - (ya + yb + yc) / 3) > tol || Math.abs(env.hAt(i, (ax + bx) / 2, (az + bz) / 2) - (ya + yb) / 2) > tol || Math.abs(env.hAt(i, (bx + cx) / 2, (bz + cz) / 2) - (yb + yc) / 2) > tol || Math.abs(env.hAt(i, (cx + ax) / 2, (cz + az) / 2) - (yc + ya) / 2) > tol)) { const abx = (ax + bx) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, caz = (cz + az) / 2; put(ax, az, abx, abz, cax, caz, d + 1); put(abx, abz, bx, bz, bcx, bcz, d + 1); put(cax, caz, bcx, bcz, cx, cz, d + 1); put(abx, abz, bcx, bcz, cax, caz, d + 1); return; } }
        tri(sink, vid(ax, az), vid(bx, bz), vid(cx, cz)); };
      for (let q = 0; q < f.length; q += 3) put(all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1], 0);
    }
    // the grid's cells where water is cut out of a block: key → { the land pieces (once asked), the places whose tops are cut there }
    const chan = new Map();
    const waterAt = (x, z) => inWater(x, z) || (reach(x, z) && !landAt(x, z));
    const waterIn = (x0, z0) => { for (let i = Math.floor(x0 / FG); i <= Math.floor((x0 + G) / FG); i++) for (let j = Math.floor(z0 / FG); j <= Math.floor((z0 + G) / FG); j++) for (const r of files.water.get(sk(i, j)) || []) { const b = r.box; if (b[0] < x0 + G && b[2] > x0 && b[1] < z0 + G && b[3] > z0) return true; } return false; };   // (a lake's box meets a cell)
    // is the water at a point cut out of a block (js/map3d.js: the blocks' hairline rims over it go)
    C.sunk = (x, z) => SINK0 > 0 && chan.has(sk(ci(x), ci(z))) && waterAt(x, z);
    // (the water a block covers is cut out for good within about 20 km of the city, SINK_R; further off, where salt ponds and bays lie in a town's
    // outline, by square: a square's block triangles out only while it is drawn near the view, with its banks (fsq; glJob view))
    const SINK_R = 140, fsq = new Map(), fq = (x, z) => { const k = (Math.floor(x / CH) + 4096) * 8192 + Math.floor(z / CH) + 4096; let s = fsq.get(k); if (!s) fsq.set(k, s = { tile: [], fine: [], idx: [] }); return s; };
    const MINE = new Map(), EDGE = new Map();   // (each place's cut cells and top's rings: place's first pass)
    function* place(i, meshes, pass) {
      const bb = env.BB[i], tops = env.tops(i); if (!tops || !tops.length) return;
      const far = rings.some(g => g.far && g.box[0] < bb[2] && g.box[2] > bb[0] && g.box[1] < bb[3] && g.box[3] > bb[1]), SINK = SINK0, lod = !far && Math.hypot((bb[0] + bb[2]) / 2 - SFC[0], (bb[1] + bb[3]) / 2 - SFC[1]) >= SINK_R;   // (far: a lake of the Strip's on it; lod: by square, fsq)
      const bay = hasShore && !!TP[i] && bb[0] < xE - 1 && bb[2] > xW && bb[3] > zN && bb[1] < zS;
      // the place's top: its rings as flat arrays, and which cells its outline passes through
      const T = []; for (const piece of tops) for (let q = 0; q < piece.length; q++) { const r = piece[q], p = []; for (const pt of r) p.push(pt[0], pt[1]); if (p.length >= 6) T.push({ p, hole: q > 0, box: boxOf(p) }); }
      if (!T.length) return; const edge = new Set(); for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) for (let x = ci(Math.min(t.p[a], t.p[b])); x <= ci(Math.max(t.p[a], t.p[b])); x++) for (let z = ci(Math.min(t.p[a + 1], t.p[b + 1])); z <= ci(Math.max(t.p[a + 1], t.p[b + 1])); z++) edge.add(sk(x, z));
      const outer = T.filter(t => !t.hole), wb = [], bl = [], dk = [], yd = [];   // the water shapes, beaches, piers' decks and yards whose box meets the place's
      { const seen = new Set(); for (let x = Math.floor(bb[0] / FG); x <= Math.floor(bb[2] / FG); x++) for (let z = Math.floor(bb[1] / FG); z <= Math.floor(bb[3] / FG); z++) { for (const [key, to] of [['water', wb], ['beach', bl], ['deck', dk], ['yard', yd]]) for (const r of files[key].get(sk(x, z)) || []) { if (seen.has(r)) continue; seen.add(r); const b = r.box; if (b[0] < bb[2] && b[2] > bb[0] && b[1] < bb[3] && b[3] > bb[1] && !(key === 'water' && r.ix) && !(key === 'deck' && SINK) && !r.sheet) to.push(r); } } }
      const soft = (R.soft || []).filter(r => r.p.length >= 6 && r.box[0] < bb[2] && r.box[2] > bb[0] && r.box[1] < bb[3] && r.box[3] > bb[1]);
      const inT = (x, z) => { let c = false; for (const t of T) { const b = t.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(t.p, x, z)) c = !c; } return c; };
      // the piers that are lines: where one runs over this block, its deck on the block's ground
      if (pass === 2) { let w = 0; for (const r of R.pier || []) { if (r.gone || (r.a & 1) || r.box[0] > bb[2] || r.box[2] < bb[0] || r.box[1] > bb[3] || r.box[3] < bb[1] || len(r) < (env.piers === 'big' ? 150 : 45) * K) continue; if (++w > 6) { w = 0; yield; }
          const kd = r.a >> 1, hw = (kd === 1 ? 6 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, k2 = kd ? BREAK : DECK; let pa = null, pb = null;
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (!inT(x, z) || (SINK && (chan.has(sk(ci(x), ci(z))) || waterAt(x, z)))) { pa = pb = null; continue; } const y = env.hAt(i, x, z) + 0.03, qa = v(x - dz * hw, y, z + dx * hw, 0, 1, 0, k2, 1), qb = v(x + dz * hw, y, z - dx * hw, 0, 1, 0, k2, 1);
            if (pa != null) { const s = sinkAt(x, z); tri(s, pa, pb, qa); tri(s, pb, qb, qa); } pa = qa; pb = qb; } } }
      // a shape in a cell, cut at the top's outline: whole inside it; where the outline passes, its part in each triangle of the top's part of the cell
      const onTop = (p, x0, z0, x1, z1, key) => {
        if (!edge.has(key)) return inT((x0 + x1) / 2, (z0 + z1) / 2) ? [p] : [];
        const out = []; for (const t of outer) { if (t.box[0] > x1 || t.box[2] < x0 || t.box[1] > z1 || t.box[3] < z0) continue; const c = inBox(t.p, x0, z0, x1, z1); if (c.length < 6) continue; let f; try { f = ears(c); } catch (e) { continue; }
          for (let q = 0; q < f.length; q += 3) { const s = inTri(p, c[f[q] * 2], c[f[q] * 2 + 1], c[f[q + 1] * 2], c[f[q + 1] * 2 + 1], c[f[q + 2] * 2], c[f[q + 2] * 2 + 1]); if (s.length >= 6 && Math.abs(area2(s)) > 2e-5) out.push(s); } }
        return out; };
      const cx0 = ci(bb[0]), cx1 = ci(bb[2]), cz0 = ci(bb[1]), cz1 = ci(bb[3]);
      // the cells where the water this block covers is cut out: lake water in the top, or sea more than W0 from the shore (sampled along rows)
      const mine = pass === 2 ? MINE.get(i) || [] : [];
      C.step = 'places: water'; if ((bay || far) && SINK && pass === 1) {
        const NS = lod ? 12 : 20, crossings = z => { const xs = []; for (const t of T) for (let a = 0, m = t.p.length, b = m - 2; a < m; b = a, a += 2) { const za = t.p[b + 1], zb = t.p[a + 1]; if ((za > z) !== (zb > z)) xs.push(t.p[b] + (z - za) * (t.p[a] - t.p[b]) / (zb - za)); } return xs.sort((u, q) => u - q); };
        for (let cz = cz0; cz <= cz1; cz++) { const z0 = cz * G + O; let rows = null;
          for (let cx = cx0; cx <= cx1; cx++) { const key = sk(cx, cz), x0 = cx * G + O;
            const sc = SC.has(key); if (!sc && !SI.has(key) && !(edge.has(key) && reach(x0 + G / 2, z0 + G / 2)) && !(reach(x0 + G / 2, z0 + G / 2) && !landAt(x0 + G / 2, z0 + G / 2)) && !inWater(x0 + G / 2, z0 + G / 2)) continue;
            if (!sc && !SI.has(key) && x0 > xW + 1 && x0 + G < xE - 3 && z0 > zN && z0 + G < zS && landAt(x0 + G / 2, z0 + G / 2) && !waterIn(x0, z0)) continue;   // (land all through, no lake: no water to cut)
            if (!rows) { rows = []; for (let j = 0; j < NS; j++) { rows.push(crossings(z0 + (j + 0.5) * G / NS)); if (j % 5 === 4) yield; } }
            let hit = false; for (let j = 0; j < NS && !hit; j++) { const xs = rows[j], z = z0 + (j + 0.5) * G / NS; for (let q = 0; q < NS; q++) { const x = x0 + (q + 0.5) * G / NS; let c = false; for (const u of xs) { if (u > x) break; c = !c; } if (c && sc) { hit = true; break; } if (!c || !waterAt(x, z) || onDataDeck(x, z)) continue; if (inWater(x, z) || (shoreD2(x, z) >= W0 * W0 && ((BEACH && inB(CB, x, z)) || !nearList('beach', x, z, 0.4)))) { hit = true; break; } } }
            yield; if (hit) { let c = chan.get(key); if (!c) chan.set(key, c = { land: null, x0, z0, ps: new Set() }); c.ps.add(i); mine.push(key); } } }
      }
      // (and those where a low triangle of the block, its rim or its wall, stands under Ocean Beach or in the sea before it: missed between the samples, or beyond its top)
      if (pass === 1 && SC.size && bay && SINK && bb[0] < RB[2] && bb[2] > RB[0] && bb[1] < RB[3] && bb[3] > RB[1]) for (const [, M] of meshes) { const rg = M.range(i); if (!rg) continue; let w = 0; for (let q = rg[0]; q + 2 < rg[1]; q += 3) { if (!(++w & 255)) yield; const A = M.idx[q] * 3, B = M.idx[q + 1] * 3, D = M.idx[q + 2] * 3, Q = M.pos; if (Math.max(Q[A + 1], Q[B + 1], Q[D + 1]) > 0.5) continue;
        for (const [r, s, u] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) { const x = Q[A] * r + Q[B] * s + Q[D] * u, z = Q[A + 2] * r + Q[B + 2] * s + Q[D + 2] * u, key = sk(ci(x), ci(z)); let c = chan.get(key); if ((c && c.ps.has(i)) || !inB(RB, x, z) || !(deepAt(x, z) || (waterAt(x, z) && nearList('beach', x, z, 0.8))) || onDataDeck(x, z)) continue; if (!c) chan.set(key, c = { land: null, x0: ci(x) * G + O, z0: ci(z) * G + O, ps: new Set() }); c.ps.add(i); mine.push(key); } } }
      if (pass === 1) { if ((bay || far) && SINK) { MINE.set(i, mine); EDGE.set(i, T); } return; }
      const landIn = c => c.land || (c.land = cut(c.x0, c.z0, c.x0 + G, c.z0 + G, false));
      C.step = 'places: cut'; if (mine.length) {
        for (const key of mine) { const c = chan.get(key); if (!c.land) { landIn(c); yield; } } C.step = 'places: cut, triangles';   // (each cell's land cut out of the shore, a step each)
        const mset = new Set(mine);
        // the block's triangles over the water out of its index, the rest of each laid again in its colours (once: the close relief's if any); its
        // rounded edge and wall where they stand in the cut water (a channel's mouth; with SINK 2 a lake's only)
        let fineHas = false;
        for (const [name, M] of meshes) { const rg = M.range(i); if (!rg) continue; const [i0, i1] = rg, I = M.idx, Pq = M.pos, Kd = M.kind, Nr = M.nor, Sh = M.shade, out = rem[name], lodT = (t, x, z) => { const g = fq(x, z); g[name].push(t); return g.idx; }, layIt = !(name === 'tile' && fineHas); if (name === 'fine') fineHas = true; let w = 0;
          for (let t = i0; t + 2 < i1; t += 3) { if (++w > 16) { w = 0; yield; } const a = I[t], b = I[t + 1], c = I[t + 2]; if (a === b && b === c) continue;
            const ax = Pq[a * 3], az = Pq[a * 3 + 2], bx = Pq[b * 3], bz = Pq[b * 3 + 2], cx = Pq[c * 3], cz = Pq[c * 3 + 2];
            const X0 = ci(Math.min(ax, bx, cx)), X1 = ci(Math.max(ax, bx, cx)), Z0 = ci(Math.min(az, bz, cz)), Z1 = ci(Math.max(az, bz, cz)); let any = false;
            for (let x = X0; x <= X1 && !any; x++) for (let z = Z0; z <= Z1; z++) if (mset.has(sk(x, z))) { any = true; break; } if (!any) continue;
            const flatB = () => { if (!SC.size) return false; let sc = false; for (let x = X0; x <= X1 && !sc; x++) for (let z = Z0; z <= Z1; z++) if (SC.has(sk(x, z))) { sc = true; break; } if (!sc) return false; const Q = [a, b, c].map(k => Pq[k * 3 + 1]), ux = bx - ax, uy = Q[1] - Q[0], uz = bz - az, wx = cx - ax, wy = Q[2] - Q[0], wz = cz - az, ny = Math.abs(uz * wx - ux * wz); return ny > 0.9 * Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) && ny > 1e-6; };   // (by a beach, one reaching to the top's rim is of the top too: the ground's paint on it)
            if ((Kd[a] === 0 && Kd[b] === 0 && Kd[c] === 0) || flatB()) {   // a triangle of the top
              const Tq = [ax, az, bx, bz, cx, cz], keep = []; let wa = 0;
              for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) { if (++w > 16) { w = 0; yield; } const x0 = x * G + O, z0 = z * G + O, P = inBox(Tq, x0, z0, x0 + G, z0 + G); if (P.length < 6) continue; const pa = Math.abs(area2(P));
                if (!mset.has(sk(x, z))) { keep.push(P); continue; } let la = 0;
                for (const o of landIn(chan.get(sk(x, z)))) { if (o.holes.length) { if (!o.f) { try { o.f = ears(o.p, o.holes); } catch (e) { o.f = []; } o.all = [].concat(o.p, ...o.holes); } const f = o.f, all = o.all; for (let q = 0; q < f.length; q += 3) { const s = inConvex([all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1]], P); if (s.length >= 6) { la += Math.abs(area2(s)); keep.push(s); } } continue; }   // (a piece's triangles: once)
                  const s = inConvex(o.p, P); if (s.length >= 6) { la += Math.abs(area2(s)); keep.push(s); } }
                wa += pa - la; }
              if (SC.size) wa += bare(keep);
              if (wa < 2e-5) continue; const tg = lod ? lodT(t, (Math.min(ax, bx, cx) + Math.max(ax, bx, cx)) / 2, (Math.min(az, bz, cz) + Math.max(az, bz, cz)) / 2) : (out.push(t), null), far1 = !layIt && !lod && SC.size > 0 && Math.max(ax, bx, cx) - Math.min(ax, bx, cx) + Math.max(az, bz, cz) - Math.min(az, bz, cz) > 1.2; if (layIt || far1) { const yOf = (k, x, z) => Kd[k] === 0 ? env.hAt(i, x, z) : Pq[k * 3 + 1], A = [ax, yOf(a, ax, az), az], Bv = [bx, yOf(b, bx, bz), bz], Cv = [cx, yOf(c, cx, cz), cz], d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az), ux = bx - ax, uy = Bv[1] - A[1], uz = bz - az, wx = cx - ax, wy = Cv[1] - A[1], wz = cz - az; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const nl = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1; nx /= nl; ny /= nl; nz /= nl; const tv = new Map();   // (tv: the triangle's points, shared by its pieces: a plane)
                for (const s of keep) { if (Math.abs(area2(s)) < 1e-7 || Math.abs(d) < 1e-12) continue; if (++w > 16) { w = 0; yield; } let gx = 0, gz = 0; for (let q = 0; q < s.length; q += 2) { gx += s[q]; gz += s[q + 1]; } gx /= s.length / 2; gz /= s.length / 2; if (landAt(gx, gz) && thinAt(gx, gz)) continue;   // (a dock the shoreline takes in: left to the water)
                  let f; if (s.length === 6) f = [0, 1, 2]; else try { f = ears(s); } catch (e) { continue; } const ids = [], lo = [], sink = far1 ? mid : tg || (bay ? base : sinkAt(gx, gz));   // (far1: what is left of a big triangle of a hill's simple surface, drawn while the close relief is not)
                 
                  for (let q = 0; q < s.length; q += 2) { const x = s[q], z = s[q + 1], u = ((x - ax) * wz - wx * (z - az)) / d, t2 = (ux * (z - az) - (x - ax) * uz) / d; const pk = Math.round(x * 16384) * 33554432 + Math.round(z * 16384); let id = tv.get(pk); if (id == null) tv.set(pk, id = v(x, A[1] + uy * u + wy * t2 + 0.0015, z, nx, ny, nz, TOPF, 1, i)); ids.push(id); }
                  for (let q = 0; q < f.length; q += 3) { const a3 = f[q] * 2, b3 = f[q + 1] * 2, c3 = f[q + 2] * 2; const mx3 = (s[a3] + s[b3] + s[c3]) / 3, mz3 = (s[a3 + 1] + s[b3 + 1] + s[c3 + 1]) / 3; if (waterAt(mx3, mz3)) continue;
                    if (lod && thinW(mx3, mz3, BW)) { const L = [f[q], f[q + 1], f[q + 2]].map(k => lo[k] != null ? lo[k] : (lo[k] = v(s[k * 2], 0.05 + 0.008 * hs(s[k * 2], s[k * 2 + 1], 7), s[k * 2 + 1], 0, 1, 0, ROCK, 0, null, 0.8))); tri(sink, L[0], L[1], L[2]); continue; }   // (far off, a breakwater: a low crest)
                    tri(sink, ids[f[q]], ids[f[q + 1]], ids[f[q + 2]]); } } }   // (a sliver across the water left out; the rest on the triangle's plane, drawn as its block is)
            } else {   // a triangle of the rounded edge or the wall: if any of its run in plan (its two points farthest apart, as its quad's other's) stands over the
              // water cut out here it goes (no sliver of wall beside the quay face); what of it stands on land is laid again in the place's colours (WALLP; COPE)
              const V3 = [a, b, c]; let e0 = 0, e1 = 1, bd = -1; for (const [u, q] of [[0, 1], [1, 2], [0, 2]]) { const d = (Pq[V3[u] * 3] - Pq[V3[q] * 3]) ** 2 + (Pq[V3[u] * 3 + 2] - Pq[V3[q] * 3 + 2]) ** 2; if (d > bd) { bd = d; e0 = u; e1 = q; } }
              const px = Pq[V3[e0] * 3], pz = Pq[V3[e0] * 3 + 2], dx = Pq[V3[e1] * 3] - px, dz = Pq[V3[e1] * 3 + 2] - pz, NW = 8, st = [];
              const gone = s => { const x = px + dx * s, z = pz + dz * s; return mset.has(sk(ci(x), ci(z))) && ((waterAt(x, z) && !onDataDeck(x, z)) || deepAt(x, z) || (inB(CB, x, z) && onSand(x, z)) || onDataDeck(x, z, 1)); }; for (let q = 0; q <= NW; q++) st.push(gone(q / NW));   // (on a deck flush with the block too)
              const gx = (Math.min(ax, bx, cx) + Math.max(ax, bx, cx)) / 2, gz = (Math.min(az, bz, cz) + Math.max(az, bz, cz)) / 2; if (!st.some(Boolean)) continue; const tg = lod ? lodT(t, gx, gz) : (out.push(t), null); if (!layIt || st.every(Boolean) || bd < 1e-10) continue;
              const edgeAt = (lo, hi) => { const g0 = gone(lo); for (let m = 0; m < 8; m++) { const md = (lo + hi) / 2; if (gone(md) === g0) lo = md; else hi = md; } return (lo + hi) / 2; }, runs = []; let s0 = st[0] ? null : -1e9;
              for (let q = 1; q <= NW; q++) if (st[q] !== st[q - 1]) { const e = edgeAt((q - 1) / NW, q / NW); if (st[q]) { runs.push([s0, e]); s0 = null; } else s0 = e; } if (s0 != null) runs.push([s0, 1e9]);
              const pt = k => [Pq[k * 3], Pq[k * 3 + 1], Pq[k * 3 + 2], Nr[k * 3], Nr[k * 3 + 1], Nr[k * 3 + 2], Kd[k] === 1 ? 1 : 0, Kd[k] === 3 || Kd[k] === 4 ? 0 : 1, Sh ? Sh[k] : 1], sOf = q => ((q[0] - px) * dx + (q[2] - pz) * dz) / bd;   // (a point: position, normal, edge or wall, lift share (not the foot), shade)
              const clip = (P, f) => { const o = []; for (let m = 0; m < P.length; m++) { const A = P[m], B = P[(m + 1) % P.length], fa = f(A), fb = f(B); if (fa >= 0) o.push(A); if ((fa >= 0) !== (fb >= 0)) { const u = fa / (fa - fb); o.push(A.map((x, j) => x + (B[j] - x) * u)); } } return o; };
              const ws = tg || sinkAt(gx, gz, 0);   // (near the view, as the quay faces beside it are)
              for (const [r0, r1] of runs) { const P = clip(clip([pt(a), pt(b), pt(c)], q => sOf(q) - r0), q => r1 - sOf(q)); if (P.length < 3) continue; const sm = (Math.max(0, r0) + Math.min(1, r1)) / 2, wx = px + dx * sm + Nr[a * 3] * 0.03, wz = pz + dz * sm + Nr[a * 3 + 2] * 0.03, g = raised(wx, wz), wq = waterAt(wx, wz) && !onDataDeck(wx, wz), hx = wx - Nr[a * 3] * 0.15, hz = wz - Nr[a * 3 + 2] * 0.15; if ((g && g.i === i && !g.top) || (lod && wq && (thinW(hx, hz, BW) || !(inT(hx, hz) && !(mset.has(sk(ci(hx), ci(hz))) && waterAt(hx, hz)))))) continue;   // (water before it: a quay; own land flush, or far off no top behind it or a breakwater: none)
                const ids = P.map(q => v(q[0], q[1], q[2], q[3], q[4], q[5], q[6] > 0.5 ? COPE : wq ? QUAY : WALLP, q[7], i, q[8])); for (let m = 1; m + 1 < ids.length; m++) ws.push(ids[0], ids[m], ids[m + 1]); }
            } } }
        C.step = 'places: walls';
        // the quay walls: along the shore in those cells whose land is on this top (or its rounded edge) and whose water is cut out
        let chLv = Infinity; if (SINK === 2) { for (const key of mine) { const c = chan.get(key); for (let q = 0; q < 9; q++) { const x = c.x0 + (q % 3 + 0.5) * G / 3, z = c.z0 + (Math.floor(q / 3) + 0.5) * G / 3; if (inT(x, z)) chLv = Math.min(chLv, env.hAt(i, x, z)); } } chLv = (chLv < Infinity ? chLv : land.TOP0) - CH_D; }
        const chWater = [];   // (SINK 2: the channel's surface, its pieces in the top)
        for (const key of mine) { const c = chan.get(key), x0 = c.x0, z0 = c.z0, l = SI.get(key); let w = 0;
          const s0 = lod ? fq(x0 + G / 2, z0 + G / 2).idx : sinkAt(x0 + G / 2, z0 + G / 2, 0);
          if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1]; if (isArt(r, k)) continue; if (++w > 8) { w = 0; yield; } const k2 = (k + 1) % r.n; let ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[k2 * 2], bz = r.p[k2 * 2 + 1]; const tt = seg(ax, az, bx, bz, x0, z0, x0 + G, z0 + G); if (!tt) continue;
            const ex = ax + (bx - ax) * tt[1], ez = az + (bz - az) * tt[1]; ax += (bx - ax) * tt[0]; az += (bz - az) * tt[0]; bx = ex; bz = ez; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-5) continue;
            let nx = dz / L, nz = -dx / L; const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (landAt(mx + nx * 0.02, mz + nz * 0.02)) { nx = -nx; nz = -nz; }   // (out, towards the water)
            const li = inT(mx - nx * 0.03, mz - nz * 0.03) ? 0 : inT(mx - nx * (BEV + 0.05), mz - nz * (BEV + 0.05)) ? 1 : -1; if (li < 0 || deckOn(ax, az, bx, bz, nx * 0.03, nz * 0.03)) continue;
            if (li) { const g = raised(mx - nx * 0.03, mz - nz * 0.03); if (g && g.i >= 0 && !g.top) continue; }   // (land built up beyond the block: its quay is there, 2 above; two faces at one height flicker)
            if (!r.lake && thinAt(mx - nx * 0.03, mz - nz * 0.03)) continue;   // (a dock the shoreline takes in: left to the water)
            if (BEACH && !r.lake && onSand(mx, mz, 0.2)) continue;   // (under a beach)
            const yf = r.lake ? r.lv : SINK === 2 ? chLv : -0.03, dr = li ? BEV * 0.6 : 0, ya = env.hAt(i, ax, az) - dr + 0.0015, yb = env.hAt(i, bx, bz) - dr + 0.0015, s = s0;
            const bw = lod && !r.lake && thinW(mx - nx * 0.05, mz - nz * 0.05, BW), rk = !r.lake && (nearList('cliff', mx, mz, 0.6) || (BEACH && steep(mx, mz, nx, nz))), bh = lod || (SOFT && r.lake) ? (() => { let d = 0.04; while (d < 0.6 && !waterAt(mx - nx * d, mz - nz * d)) d += 0.04; return d; })() : 0;
            if (bw) crag(s, ax, az, bx, bz, nx, nz, 0.055, 0.055, yf, 0, null, 0.45, 0.085); else if (SOFT && !rk && (lod || (r.lake && !formal(r.lake)))) { const ws = r.lake ? r.lv : 0, H = Math.max(ya, yb) - ws; bank(s, ax, az, bx, bz, nx, nz, ya, yb, ws, Math.max(lod ? Math.max(0.085, Math.min(0.05 + 0.45 * H, Math.max(0.085, bh * 0.35))) : 0.03, Math.min(0.42, H * 2.5, room(mx, mz, nx, nz, 1) * 0.4, bh * 0.5)), 1, i); }
            else if (!r.lake && (lod || rk)) crag(s, ax, az, bx, bz, nx, nz, ya, yb, yf, 1, null, lod ? 0.45 : .58, lod ? Math.max(0.085, bh * 0.35) : .42); else sea(s,   // (far off: a bank of rock, as a levee's)
              ax, az, bx, bz, nx, nz, ya, yb, yf, COPE, 1, i);
            if (!r.lake && L > 0.02 && !lod) { c.lampD = (c.lampD || 0) + L; if (c.lampD > 0.6) { c.lampD = 0; lamp([mx - nx * 0.025, Math.max(ya, yb) + 0.035, mz - nz * 0.025, 0.9, i]); } } }   // (a quay's lamp on a block rises with it)
          // where the water goes on into a cell of the top not cut out (a narrow strip along its edge): a wall across it
          for (const [dx, dz, ax, az, bx, bz] of [[0, -1, x0, z0, x0 + G, z0], [1, 0, x0 + G, z0, x0 + G, z0 + G], [0, 1, x0 + G, z0 + G, x0, z0 + G], [-1, 0, x0, z0 + G, x0, z0]]) {
            if (mset.has(sk(ci(x0 + G / 2) + dx, ci(z0 + G / 2) + dz))) continue; const NSm = 40; let s0 = -1; yield;
            for (let q = 0; q <= NSm; q++) { const t = (q + 0.5) / NSm, x = ax + (bx - ax) * t, z = az + (bz - az) * t, on = q < NSm && inT(x - dx * 0.01, z - dz * 0.01) && waterAt(x, z) && !onDeck(x, z);
              if (on && s0 < 0) s0 = q; if (!on && s0 >= 0) { const t0 = s0 / NSm, t1 = q / NSm, px = ax + (bx - ax) * t0, pz = az + (bz - az) * t0, qx = ax + (bx - ax) * t1, qz = az + (bz - az) * t1; sea(lod ? fq(px, pz).idx : sinkAt(px, pz, 0), px, pz, qx, qz, -dx, -dz, env.hAt(i, px, pz) + 0.0015, env.hAt(i, qx, qz) + 0.0015, SINK === 2 ? chLv : -0.03, COPE, 1, i); s0 = -1; } } }
          if (SINK === 2) for (const o of cut(x0, z0, x0 + G, z0 + G, true)) for (const s of onTop(o.p, x0, z0, x0 + G, z0 + G, key)) if (!inWater(s[0] * 0.5 + s[2] * 0.25 + s[4] * 0.25, s[1] * 0.5 + s[3] * 0.25 + s[5] * 0.25)) chWater.push(s);
        }
        if (SINK === 2 && chWater.length) { const b0 = lake.pos.length / 3, ix0 = lake.idx.length; for (const s of chWater) { let f; try { f = ears(s); } catch (e) { continue; } const b = lake.pos.length / 3; for (let q = 0; q < s.length; q += 2) lake.pos.push(s[q], chLv, s[q + 1]); for (let q = 0; q < f.length; q += 3) lake.idx.push(b + f[q], b + f[q + 2], b + f[q + 1]); } const bb2 = env.BB[i]; lake.by.push([i, b0, lake.pos.length / 3, chLv, ix0, lake.idx.length - ix0, (bb2[0] + bb2[2]) / 2, (bb2[1] + bb2[3]) / 2, Math.hypot(bb2[2] - bb2[0], bb2[3] - bb2[1]) / 2]); }
      }

      C.step = 'places: lay'; if (bay || wb.length || bl.length || soft.length || dk.length || yd.length) {
        const rows = Array.from({ length: cz1 - cz0 + 1 }, () => []);
        for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) { const za = t.p[b + 1], zb = t.p[a + 1]; if (za === zb) continue; const lo = Math.min(za, zb), hi = Math.max(za, zb);
          for (let j = Math.max(cz0, Math.ceil((lo - O) / G - 0.5)); j <= cz1; j++) { const z = j * G + O + G / 2; if (z >= hi) break; if (z < lo) continue; rows[j - cz0].push(t.p[b] + (z - za) * (t.p[a] - t.p[b]) / (zb - za)); } }
        const feats = [[yd, PAVED], [wb, WATER], [bl, SAND], [soft, -1], [dk, DECK]].filter(f => f[0].length), ins = new Uint8Array(cx1 - cx0 + 1); let w = 0;
        for (let z = cz0; z <= cz1; z++) { const xs = rows[z - cz0].sort((u, q) => u - q), z0 = z * G + O, z1 = z0 + G, mz = z0 + G / 2; ins.fill(0);
          for (let m = 0; m + 1 < xs.length; m += 2) for (let x = Math.max(cx0, Math.ceil((xs[m] - O) / G - 0.5)); x <= cx1 && x * G + O + G / 2 < xs[m + 1]; x++) ins[x - cx0] = 1;
          for (let x = cx0; x <= cx1; x++) { const key = sk(x, z), has = edge.has(key); if (!has && !ins[x - cx0]) continue; if (++w > 3) { w = 0; yield; }
            const x0 = x * G + O, x1 = x0 + G, mx = x0 + G / 2, sink = sinkAt(mx, mz); let any = false;
            for (const [list] of feats) for (const r of list) { const b = r.box; if (!(b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0)) any = true; }
            // the sea laid on the block's ground (only with ?m3d-sink=off: else cut out, above, or a strip too narrow to show); beside a beach, where
            // the block's edge stands out over the sea, wet sand laid on it to its edge (wk)
            const cc = chan.get(key), wk = SINK ? WET : WATER, wet2 = !BEACH && !(cc && cc.ps.has(i)) && nearList('beach', mx, mz, 1.2);
            if (bay && reach(mx, mz) && (!SINK || wet2)) { const ns = SI.has(key);
              if (ns || !landAt(mx, mz)) for (const o of ns ? cut(x0, z0, x1, z1, true) : [{ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: [] }]) {
                const th = q => { let P = 0; for (let i2 = 0, n = q.length, j = n - 2; i2 < n; j = i2, i2 += 2) P += Math.hypot(q[i2] - q[j], q[i2 + 1] - q[j + 1]); return 2 * Math.abs(area2(q)) < THIN * 0.8 * P; };
                if (!SINK && ns && !o.holes.length && th(o.p)) continue; if (!has) lay(i, o.p, wk, sink, o.holes); else for (const s of onTop(o.p, x0, z0, x1, z1, key)) if (SINK || !ns || !th(s)) lay(i, s, wk, sink); } }
            // the lakes outside the index, the sand, the marsh, the piers' decks, the yards
            if (any) for (const [list, k] of feats) for (const r of list) { const b = r.box; if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue; const c = inBox(r.p, x0, z0, x1, z1); if (c.length < 6 || Math.abs(area2(c)) < 2e-5) continue;
              for (const s of has ? onTop(c, x0, z0, x1, z1, key) : [c]) lay(i, s, k < 0 ? (r.a === 0 ? MARSH : MUD) : k, sink); }
          } }
      }
      // along the top's outline: a sand slope where a beach lies beside it; rock at the data's cliffs or an edge high over the sea
      const cl = (x, z) => { const l = filed('cliff', x, z); if (l) for (const r of l) { const b = r.box; if (x > b[0] - 1 && x < b[2] + 1 && z > b[1] - 1 && z < b[3] + 1 && edgeD2(r.p, x, z, true) < 1) return true; } return false; };   // (a cliff of the data within 140 m: the blocks' outlines are smoothed)
      const bch = (x, z) => { const l = filed('beach', x, z); if (l) for (const r of l) { const b = r.box; if (r.big && !r.sheet && x > b[0] - 0.3 && x < b[2] + 0.3 && z > b[1] - 0.3 && z < b[3] + 0.3 && (pip(r.p, x, z) || edgeD2(r.p, x, z) < 0.06)) return true; } return false; };
      const SR = env.sand === 'strong' ? 1.5 : 0.95;   // how far a sand slope runs out from the wall
      // per kind of edge (1 sand, 2 rock): four points out from the outline [how far out, height, kind, lift share]; yt the top, yf the foot
      const rowsOfE = (g, yt, yf) => { const H = yt - yf;
        if (g === 1) return H > 0.62 ? [[BEV + 0.004, yf + 0.53, SAND, 0], [BEV + 0.014, yf + 0.5, SAND, 0], [BEV + SR * 0.42, yf + 0.2, SAND, 0], [BEV + SR, yf, WET, 0]] : [[-0.16, null, SAND, 1], [-0.04, yt, SAND, 1], [BEV + SR * 0.42, yf + H * 0.4, SAND, 0.4], [BEV + SR, yf, WET, 0]];
        const run = 0.07 + Math.min(.38, .5 * H); return [[-0.1, null, ROCK, 1], [-0.02, yt, ROCK, 1], [BEV + run * 0.22, yf + H * 0.7, ROCK, 0.6], [BEV + run * 0.6, yf + H * 0.32, ROCKD, 0.3], [BEV + run, yf, ROCKD, 0]]; };
      let w2 = 0; C.step = 'places: edge'; const F3 = [];   // (the seawall faces laid on its wall: ends, out)
      for (const t of outer) { const p = t.p, n = p.length / 2, sg = area2(p) > 0 ? 1 : -1, tag = new Uint8Array(n), NX = new Float32Array(n), NZ = new Float32Array(n);
        if (!bay && !files.beach.size && !files.cliff.size) break;
        for (let k = 0; k < n; k++) { if (++w2 > 16) { w2 = 0; yield; } const a = (k + n - 1) % n, c = (k + 1) % n; let dx = p[c * 2] - p[a * 2], dz = p[c * 2 + 1] - p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const nx = NX[k] = sg * dz, nz = NZ[k] = -sg * dx, x = p[k * 2], z = p[k * 2 + 1]; if (!nearShore.has(sk(ci(x), ci(z))) && !(bay && reach(x, z) && !landAt(x, z))) continue;   // (far from every shore, and on land: neither)
          const cc = chan.get(sk(ci(x), ci(z))); if (cc && cc.ps.has(i) && waterAt(x - nx * 0.03, z - nz * 0.03)) continue;   // (the water cut out of the block behind its edge: its quay wall)
          if (BEACH && (onSand(x + nx * 0.2, z + nz * 0.2) || onSand(x + nx * 0.05, z + nz * 0.05))) continue;   // (a beach lies over its edge)
          const sand = bch(x + nx * 0.2, z + nz * 0.2) || bch(x + nx * 0.5, z + nz * 0.5) || bch(x - nx * 0.05, z - nz * 0.05);
          // rock: a cliff of the data beside it; or (env.cliff not 'data') the edge high over the real sea: ground 20 m up or more, the water within 170 m
          const rock = !sand && (cl(x, z) || (env.cliff !== 'data' && bay && reach(x, z) && env.hAt(i, x - nx * 0.04, z - nz * 0.04) > land.TOP0 + .24 && (!landAt(x + nx * 0.5, z + nz * 0.5) || !landAt(x + nx * 1.2, z + nz * 1.2))));
          // (neither, and the block's own wall stands in the real sea: a seawall's face laid on that wall, under its rounded edge)
          if (!sand && !rock) { const ox = x + nx * (BEV + 0.05), oz = z + nz * (BEV + 0.05); if (bay && SINK && reach(ox, oz) && !landAt(ox, oz) && !inWater(ox, oz) && !onDataDeck(ox, oz) && env.hoodAt(x + nx * 0.27, z + nz * 0.27) < 0) tag[k] = 3; continue; }
          const g2 = raised(x + nx * (BEV + 0.08), z + nz * (BEV + 0.08)); if (g2 && g2.i >= 0 && !g2.top) continue;   // (the land beside it built up flush to this block: no slope)
          if (rock && g2) continue;   // (real land beside its edge, as on Yerba Buena Island: the shore's rock face stands further out; a second breaks the edge into teeth)
          tag[k] = env.hoodAt(x + nx * 0.27, z + nz * 0.27) >= 0 || env.hoodAt(x + nx * 0.5, z + nz * 0.5) >= 0 ? 0 : sand ? 1 : 2; }
        // (a short gap in a run of rock is rock; a run of sand under three points, of rock under four, left out)
        for (let k = 0; k < n; k++) if (!tag[k] && tag[(k + n - 1) % n] === 2 && (tag[(k + 1) % n] === 2 || (!tag[(k + 1) % n] && tag[(k + 2) % n] === 2)) && env.hoodAt(p[k * 2] + NX[k] * 0.3, p[k * 2 + 1] + NZ[k] * 0.3) < 0) tag[k] = 2;
        for (const [g, least] of [[1, 3], [2, 4], [3, 2]]) for (let k = 0; k < n; k++) if (tag[k] === g && tag[(k + n - 1) % n] !== g) { let m = 1; while (m < n && tag[(k + m) % n] === g) m++; if (m < least) for (let q = 0; q < m; q++) tag[(k + q) % n] = 0; }
        for (let k = 0; k < n; k++) if (tag[k]) C.n.edge[tag[k]]++;
        const YT = new Map(), ytOf = q => { let y = YT.get(q); if (y === undefined) YT.set(q, y = env.hAt(i, p[q * 2] - NX[q] * 0.04, p[q * 2 + 1] - NZ[q] * 0.04) + 0.012); return y; };   // (rock: its top smoothed)
        const made = new Map(), rowOf = q => { let r = made.get(q); if (r) return r; const g = tag[q], nx = NX[q], nz = NZ[q], x = p[q * 2], z = p[q * 2 + 1], e = 0.012, y0 = ytOf(q); let yt = y0; if (g === 2) { yt = 0; for (let o = -2; o <= 2; o++) yt += ytOf((q + o + n) % n) / 5; }
          const fd = g === 1 ? BEV + SR : BEV + 0.3, fx = x + nx * fd, fz = z + nz * fd, yf = (reach(fx, fz) ? landAt(fx, fz) : true) ? LT + 0.022 : -0.03, Rw = rowsOfE(g, yt, yf); if (g === 2) Rw[1] = [Rw[1][0], y0, Rw[1][2], Rw[1][3]]; const run = Rw[Rw.length - 1][0] + 0.04, sl = Math.hypot(run, yt - yf) || 1, ux = nx * (yt - yf) / sl, uy = run / sl, uz = nz * (yt - yf) / sl;
          r = Rw.map(([d, y, k2, lw], m) => { const j = g === 2 && m > 1 ? sn(x, z, m) : 0, j2 = j && sn(x, z, m + 4), qx = x + nx * d * (1 + 0.45 * j), qz = z + nz * d * (1 + 0.45 * j);   // (rock: each point pushed in or out, its facet turned, its shade its own)
            return y == null ? v(qx, env.hAt(i, qx, qz) + e, qz, 0, 1, 0, k2, 1) : v(qx, y + (m === 2 || m === 3 ? 0.07 * (yt - yf) * j2 : 0), qz, (m === 1 ? ux * 0.5 : ux) + 0.7 * j2 * nz, m === 1 ? 0.5 + uy * 0.5 : uy, (m === 1 ? uz * 0.5 : uz) - 0.7 * j2 * nx, k2, lw, null, 1 + 0.22 * j); }); made.set(q, r); return r; };
        for (let k = 0; k < n; k++) { const c = (k + 1) % n; if (!tag[k] || tag[k] !== tag[c]) continue; if (tag[k] === 3) { const o = BEV + 0.004, ax = p[k * 2] + NX[k] * o, az = p[k * 2 + 1] + NZ[k] * o, bx = p[c * 2] + NX[c] * o, bz = p[c * 2 + 1] + NZ[c] * o, l = Math.hypot(bx - ax, bz - az); if (l > 1e-4) { sea(sinkAt(ax, az), ax, az, bx, bz, sg * (bz - az) / l, -sg * (bx - ax) / l, env.hAt(i, p[k * 2], p[k * 2 + 1]) - BEV, env.hAt(i, p[c * 2], p[c * 2 + 1]) - BEV, -0.03, COPE, 1, i); F3.push(ax, az, bx, bz, sg * (bz - az) / l, -sg * (bx - ax) / l); } continue; } const A = rowOf(k), B = rowOf(c), s = sinkAt(p[k * 2], p[k * 2 + 1]); for (let m = 0; m < A.length - 1; m++) { tri(s, A[m], A[m + 1], B[m]); tri(s, A[m + 1], B[m + 1], B[m]); } }
      }
      // (where the block's own wall stands a hair in front of such a face, its outline holding a point the top's does not: that wall's triangles
      // out, the face shows)
      if (F3.length && !lod) for (const [name, M] of meshes) { const rg = M.range(i); if (!rg) continue; const I = M.idx, Pq = M.pos, Kd = M.kind, Nr = M.nor, mset = new Set(mine);
        for (let t = rg[0]; t + 2 < rg[1]; t += 3) { if (!(t % 6000)) yield; const V3 = [I[t], I[t + 1], I[t + 2]]; if (V3[0] === V3[1] || V3.some(k => Kd[k] < 2)) continue;
          if (V3.some(k => mset.has(sk(ci(Pq[k * 3]), ci(Pq[k * 3 + 2]))))) continue;   // (cut with the water already)
          const near = k => { const x = Pq[k * 3], z = Pq[k * 3 + 2]; for (let q = 0; q < F3.length; q += 6) { const ox = F3[q + 4], oz = F3[q + 5], o = (x - F3[q]) * ox + (z - F3[q + 1]) * oz; if (o > -0.0005 && o < 0.012 && Nr[k * 3] * ox + Nr[k * 3 + 2] * oz > 0.5 && segD2(x, z, F3[q], F3[q + 1], F3[q + 2], F3[q + 3]) < 1.44e-4) return true; } return false; };
          if (V3.every(near)) rem[name].push(t); } }
    }
    return C;
  }

  // ---- drawing: a mesh per part of the vertices (make), each its own buffers; each part's index: the always-drawn triangles, the land (exact
  // near the view, simpler further off) and the squares near the view; the lakes, all of them, in the sea's material ----
  // alpha: 16-bit colours with the parks' flag in the alpha (js/map3d.js paintTile), else floats; water: the sea's material; wbox: its texture's box
  // (glJob: the same as a generator, a few ms a step, js/map3d.js running it a turn a step: gl runs it through)
  function* glJob(THREE, C, mat, alpha, water, wbox, sea) {
    const M = C._made, { P, N, kind, vs, liftW, n, byP, LS, base, squares, lifts, parts } = M, ROOTS = M.roots, CAP = 180000, FINE_R = 60, cn = alpha ? 4 : 3;   // CAP: the most indices drawn by square, all parts; FINE_R: the banks, piles and small piers drawn while the view's radius is at most this
    const col = alpha ? new Uint16Array(n * 4) : new Float32Array(n * 3), baseY = new Float32Array(n); for (let k = 0; k < n; k++) baseY[k] = P[k * 3 + 1];
    const run = (L, p) => L.a.subarray(L.o[p], L.o[p + 1]), pOf = k => { let p = 0; while (p + 1 < parts.length && parts[p + 1][0] <= k) p++; return p; };
    // (ranges only added: three.js uploads and clears them; full: the whole buffer)
    const range = (a, o, c) => { if (a.addUpdateRange) a.addUpdateRange(o, c); else a.updateRange = { offset: o, count: c }; a.needsUpdate = true; }, full = a => { if (a.clearUpdateRanges) a.clearUpdateRanges(); else a.updateRange = { offset: 0, count: -1 }; a.needsUpdate = true; };
    const ph = (g, k, a) => g.setAttribute(k, new THREE.BufferAttribute(a, a.length === 3 ? 3 : 4, a instanceof Uint16Array || a instanceof Int8Array));   // (a one-vertex stand-in: the part has the land's program from the start)
    yield; const PT = []; for (let p = 0; p < parts.length; p++) { const [v0, v1] = parts[p]; PT.push((() => {
      let ls = 0, sq = 0; for (const r of ROOTS) { let b = 0; for (const q of r.leaves) b += Math.max(run(LS[q].f, p).length, run(LS[q].c, p).length); ls += Math.max(run(r.v, p).length, b); } for (const s of squares) sq += run(s.idx, p).length + run(s.fine, p).length + run(s.low, p).length + (s.far ? run(s.far.idx, p).length : 0);   // (the far places' own too: view writes them once they are on)
      const nb = run(base, p).length, I = new Uint32Array(nb + run(M.mid, p).length + squares.reduce((a, s) => a + run(s.low, p).length, 0) + ls + Math.min(CAP, sq)), g = new THREE.BufferGeometry(); I.set(run(base, p));
      g.setAttribute('position', new THREE.BufferAttribute(P.subarray(v0 * 3, v1 * 3), 3)); ph(g, 'normal', new Int8Array(3)); ph(g, 'color', alpha ? new Uint16Array(4) : new Float32Array(3)); g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false;
      return { v0, v1, I, g, m, na: new THREE.BufferAttribute(N.subarray(v0 * 3, v1 * 3), 3, true), ca: new THREE.BufferAttribute(col.subarray(v0 * cn, v1 * cn), cn, !!alpha), ia: new THREE.BufferAttribute(I, 1), nb, segs: [], len: nb, b0: nb, on: false, bytes: (v1 - v0) * 12 };
    })()); yield; }
    // (the lakes and the sea's sheet in one mesh, one draw: the Bay's lakes, the sea, the Strip's lakes; each area draws its lakes and the sea; the
    // sea's mesh hidden while it is shown, js/map3d.js seaMesh)
    const L = M.lake, sg = water && L.idx.length && sea && sea.geometry && sea.geometry.index ? sea.geometry : null, ns = sg ? sg.attributes.position.count : 0, nl = L.pos.length / 3, LP = new Float32Array(L.pos.length + ns * 3); LP.set(L.pos); if (sg) LP.set(sg.attributes.position.array, L.pos.length);
    const si = sg ? Array.from(sg.index.array, k => k + nl) : [], nS = si.length, LI = new Uint32Array(L.idx.length + nS); let nBay = 0; { let o = 0; for (const f of [0, 1]) { for (const e of L.by) if ((e[9] || 0) === f) { LI.set(L.idx.subarray(e[4], e[4] + e[5]), o); o += e[5]; } if (!f) { nBay = o; LI.set(si, o); o += nS; } } }
    const lakeY = new Float32Array(LP.length / 3); for (let k = 0; k < lakeY.length; k++) lakeY[k] = LP[k * 3 + 1]; let lakes = null;
    if (water && L.idx.length) { const g2 = new THREE.BufferGeometry(), uv = new Float32Array(LP.length / 3 * 2), nn = new Float32Array(LP.length); for (let k = 0; k < nl; k++) { uv[k * 2] = wbox[4]; uv[k * 2 + 1] = wbox[5]; /* (the lakes' own colour: a swatch in a corner of the sea's texture, js/map3d.js paintWater) */ nn[k * 3 + 1] = 1; } if (sg) { uv.set(sg.attributes.uv.array, nl * 2); nn.set(sg.attributes.normal.array, nl * 3); }
      g2.setAttribute('position', new THREE.BufferAttribute(LP, 3)); g2.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g2.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g2.setIndex(new THREE.BufferAttribute(LI, 1)); g2.setDrawRange(0, 0);
      lakes = new THREE.Mesh(g2, water); lakes.frustumCulled = false; lakes.receiveShadow = true; lakes.matrixAutoUpdate = false; lakes.visible = false; }
    const byPlace = new Map(); for (const l of lifts) byPlace.set(l[0], l);
    // (a place's vertices that rise with it made outside its run, the built-up land beside its block and its walls: by part, [part, first, last, k...])
    yield; const xl = new Map(); if (byP) for (const [p, l] of byP) { const r = byPlace.get(p), o = []; for (let j = 0; j < l.length; j++) { const k = l[j]; if (liftW[k] && !(r && k >= r[1] && k < r[2])) o.push(k); } if (o.length) xl.set(p, Int32Array.from(o)); }
    // each place's tinted vertices as runs in a part: [part, first, last] (local)
    yield; const spans = new Map(); for (const [p, l] of byP) { const o = []; let q = -1, a = 0, b = 0; for (let j = 0; j < l.length; j++) { const k = l[j], t = pOf(k); if (t !== q || k - PT[t].v0 > b + 64) { if (q >= 0) o.push(q, a, b); q = t; a = k - PT[t].v0; } b = k - PT[t].v0; } if (q >= 0) o.push(q, a, b); spans.set(p, o); }
    const tints = new Map(); let painted = false, P0 = null, key = -2, staged = 0, wasBay = true, used = 0;   // (used: the indices drawn by square at the last view, against CAP; tints: each place's colours as last painted, paintTile)
    const setCol = (k, c, a, s = vs[k]) => { const q = alpha ? 65535 : 1; col[k * cn] = Math.min(q, c[0] * s * q); col[k * cn + 1] = Math.min(q, c[1] * s * q); col[k * cn + 2] = Math.min(q, c[2] * s * q); if (alpha) col[k * 4 + 3] = a; };
    const tintOne = (p, t) => { const l = byP && byP.get(p); if (!l || !t) return false; const [top, bev, wall, al] = t, mx = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
      for (let q = 0; q < l.length; q++) { const k = l[q], kd = kind[k]; if (kd === TOPF) setCol(k, top, al); else if (kd === QUAY) setCol(k, mx(wall, P0[QUAY], 0.93), 0); else if (kd === COPE) setCol(k, bev, 0); else if (kd === WALLP) setCol(k, wall, 0); else if (kd === LANDP) setCol(k, mx(P0[0], top, vs[k]), 65535, 1); else if (kd === BANKP) setCol(k, top, al); else if (kd === BANKL) setCol(k, mx(P0[0], top, vs[k]), 65535, 0.86); } return true; };   // (a seawall: grey stone, a touch towards the place's wall; low land towards its ground; a bank green in a park as its ground)
    const lakeR = () => lakes.geometry.setDrawRange(wasBay ? 0 : nBay, wasBay ? nBay + nS : LI.length - nBay);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    const segOf = (Ls, p) => { const o = []; for (const l of Ls) if (l.o[p + 1] > l.o[p]) o.push(l); return o; };
    // the far squares (make, fsq): their blocks' triangles over the water out of the blocks' meshes (farG, from csOn 3) while the square is drawn,
    // back when not (degenerate in place, the square's run of the index sent); cutNow: those out now
    let farG = null; const cutNow = new Set();
    const farSet = (s, on) => { const f = s.far; for (const nm of ['tile', 'fine']) { const geo = farG[nm], l = f[nm]; if (!geo || !l.length) continue; const a = geo.index.array, kp = f[nm + 'K'] || (f[nm + 'K'] = new Uint32Array(l.length * 3)); let lo = Infinity, hi = -1;
      for (let q = 0; q < l.length; q++) { const t = l[q]; if (on) { kp[q * 3] = a[t]; kp[q * 3 + 1] = a[t + 1]; kp[q * 3 + 2] = a[t + 2]; a[t + 1] = a[t + 2] = a[t]; } else { a[t] = kp[q * 3]; a[t + 1] = kp[q * 3 + 1]; a[t + 2] = kp[q * 3 + 2]; } if (t < lo) lo = t; if (t + 3 > hi) hi = t + 3; }
      range(geo.index, lo, hi - lo); } };
    return { lakes, meshes: PT.map(T => T.m).concat(lakes || []), parts: PT.map((T, p) => ({ m: p ? [T.m] : [T.m].concat(lakes || []), bytes: T.bytes + (p ? 0 : LP.byteLength * 2) })),
      // a step a frame at rest: a part's normals and colours, then its index (its positions went as it joined), not yet drawn; true when all sent
      stage() { const T = PT[staged >> 1]; if (T) { if (staged & 1) { if (T.ia.clearUpdateRanges) T.ia.clearUpdateRanges(); T.g.setIndex(T.ia); } else { T.g.setAttribute('normal', T.na); T.g.setAttribute('color', T.ca); } staged++; }
        return staged >= PT.length * 2; },
      // drawn, all at once (js/map3d.js csOn 1, as the old land gives way): each part's range as view last left it, and the lakes
      show() { for (const T of PT) { T.on = true; T.g.setDrawRange(wasBay ? 0 : T.b0, wasBay ? T.len : T.len - T.b0); } if (lakes && !lakes.visible) { lakeR(); lakes.visible = true; if (sg) sea.visible = false; } },
      tris: () => { let t = lakes && lakes.visible ? lakes.geometry.drawRange.count : 0; for (const T of PT) if (T.on) t += wasBay ? T.len : T.len - T.b0; return t / 3; },
      get used() { return used; }, CAP,
      bytes: P.byteLength + N.byteLength + col.byteLength + PT.reduce((a, T) => a + T.I.byteLength, 0) + LP.byteLength * 2 + L.idx.byteLength,
      // the colours: pal[kind] = [r, g, b] (linear); the parks' green only on the land; a place's kinds as tint() last set them
      paint(pal, a = 0, b = n) { painted = true; P0 = pal; for (let k = a; k < Math.min(b, n); k++) { const kd = kind[k]; if (kd === LANDP) setCol(k, pal[0], 65535, 1); else if (kd === BANKL) setCol(k, pal[0], 65535, 0.86); else if (kd === SHEET) setCol(k, pal[SHEET], Math.round(vs[k] * 65535), 1); else setCol(k, pal[kd] || pal[0], kd === LAND || kd === BANKD ? 65535 : 0); } if (b < n) return false; for (const [p, t] of tints) tintOne(p, t); for (const T of PT) full(T.ca); return true; },   // (a, b: a run of the vertices, painted in slices; at the last: the places' own and the upload)
      // place p's colours as its block is painted (its top, rounded edge, wall; its top's alpha, 16-bit): what is drawn in them (unchanged: nothing sent)
      tint(p, top, bev, wall, al) { if (!byP || !byP.has(p)) return false; const o = tints.get(p); if (o && o[3] === al && same(o[0], top) && same(o[1], bev) && same(o[2], wall)) return true; const t = [top.slice(), bev.slice(), wall.slice(), al]; tints.set(p, t); if (!painted) return false; tintOne(p, t);
        const sp = spans.get(p); for (let q = 0; q < sp.length; q += 3) range(PT[sp[q]].ca, sp[q + 1] * cn, (sp[q + 2] - sp[q + 1] + 1) * cn); return true; },
      // place i stands h higher: what lies on it with it
      lift(i, h) { let any = false; const l = byPlace.get(i); if (l) { for (let k = l[1]; k < l[2]; k++) if (liftW[k]) P[k * 3 + 1] = baseY[k] + h * liftW[k]; const T = PT[pOf(l[1])]; range(T.g.attributes.position, (l[1] - T.v0) * 3, (l[2] - l[1]) * 3); any = true; }
        const x = xl.get(i); if (x) { let p = -1, a = 0, b = 0; const send = () => { if (p >= 0) range(PT[p].g.attributes.position, (a - PT[p].v0) * 3, (b - a + 1) * 3); }; for (let j = 0; j < x.length; j++) { const k = x[j], t = pOf(k); P[k * 3 + 1] = baseY[k] + h * liftW[k]; if (t !== p || k - b > 64) { send(); p = t; a = k; } b = k; } send(); any = true; }   // (in runs: vertices between its runs are other places')
        if (lakes) for (const [p, a, b] of L.by) if (p === i) { for (let k = a; k < b; k++) LP[k * 3 + 1] = lakeY[k] + h; range(lakes.geometry.attributes.position, a * 3, (b - a) * 3); any = true; } return any; },
      // the squares within r of (x, z), the nearest first, up to the cap (the nearest whole, then none: no square half drawn; the banks, piles and
      // small piers only close in); on: none (from afar); bay: the always-drawn triangles and the land too (on the Strip they are not drawn); rl:
      // the radius of the exact land. Each part's index rewritten from the first list that differs from the last time. True when any was
      view(x, z, r, on, bay, rl, simple) { if (bay !== wasBay) { wasBay = bay; key = -2; if (lakes && lakes.visible) lakeR(); } const k = (on ? (Math.round(x / (CH / 2)) + 2048) * 16777216 + (Math.round(z / (CH / 2)) + 2048) * 4096 + Math.round(r / 4) : -1) * 64 + Math.min(63, Math.round(rl / 8)) + (simple && bay && M.mid.a.length ? 0.5 : 0); if (k === key) return false; key = k;   // (simple: the blocks' close relief not drawn)
        const far = rl * 2.5 + 20, land = [], sq = [], want = new Set(), full = new Set(); let m = 0;
        for (const rt of ROOTS) { if (Math.hypot(rt.x - x, rt.z - z) - 23 > far) { land.push(rt.v); continue; } for (let q = 0; q < rt.leaves.length; q++) { const e = LS[rt.leaves[q]]; land.push(Math.hypot(e.x - x, e.z - z) - e.s * 0.71 < rl ? e.f : e.c); } }
        if (on) { const near = []; for (const s of squares) { const d = Math.hypot(s.x - x, s.z - z); if (d < r + CH * 0.71) near.push([d, s]); } near.sort((a, b) => a[0] - b[0]);
          for (const [, s] of near) { const fa = farG && s.far ? s.far.idx : null, n2 = s.idx.a.length + (fa ? fa.a.length : 0); if (m + n2 > CAP) break; sq.push(s.idx); full.add(s); if (fa) { sq.push(fa); want.add(s); } m += n2; }
          if (r <= FINE_R) for (const [, s] of near) { if (m + s.fine.a.length > CAP) break; sq.push(s.fine); m += s.fine.a.length; } }
        if (farG) { for (const s of cutNow) if (!want.has(s)) { farSet(s, false); cutNow.delete(s); } for (const s of want) if (!cutNow.has(s)) { farSet(s, true); cutNow.add(s); } }
        if (bay) for (const s of squares) if (s.low.a.length && !full.has(s)) sq.push(s.low);   // (a beach too far off for its own surface: the simple one)
        if (simple && bay && M.mid.a.length) sq.push(M.mid); used = m; for (let p = 0; p < PT.length; p++) { const T = PT[p], ld = segOf(land, p), sg = ld.concat(segOf(sq, p)); let i = 0, o = T.nb; while (i < sg.length && i < T.segs.length && sg[i] === T.segs[i]) { o += sg[i].o[p + 1] - sg[i].o[p]; i++; }
          const o0 = o; for (; i < sg.length; i++) { const a = run(sg[i], p); T.I.set(a, o); o += a.length; } if (o > o0) range(T.ia, o0, o - o0); T.segs = sg; T.len = o; T.b0 = T.nb; for (const l of ld) T.b0 += l.o[p + 1] - l.o[p];
          if (T.on) T.g.setDrawRange(bay ? 0 : T.b0, bay ? T.len : T.len - T.b0); }
        return true; },
      // the far squares' cutting on (js/map3d.js csOn 3: the blocks' two meshes); returns how to put every square's triangles back
      far(tile, fine) { if (!squares.some(s => s.far)) return () => {}; farG = { tile, fine }; key = -2; return () => { for (const s of cutNow) farSet(s, false); cutNow.clear(); farG = null; key = -2; }; },
      free() { for (const T of PT) T.g.dispose(); if (lakes) lakes.geometry.dispose(); if (sg) sea.visible = true; } };
  }

  // the old low land and flat water (land.js): their triangles wholly inside box out of a geometry's index (the rest moved to its front, in
  // place, only they drawn: no buffer replaced, none to free); returns how to put them back
  function carve(THREE, geo, box) {
    const ix = geo.index, a = ix.array, old = a.slice(), p = geo.attributes.position.array, dr = geo.drawRange.count, ins = k => { const x = p[k * 3], z = p[k * 3 + 2]; return x > box[0] && x < box[2] && z > box[1] && z < box[3]; }; let o = 0;
    for (let q = 0; q < a.length; q += 3) if (!(ins(old[q]) && ins(old[q + 1]) && ins(old[q + 2]))) { a[o] = old[q]; a[o + 1] = old[q + 1]; a[o + 2] = old[q + 2]; o += 3; }
    const up = n => { if (ix.clearUpdateRanges) { ix.clearUpdateRanges(); ix.addUpdateRange(0, n); } else ix.updateRange = { offset: 0, count: n }; ix.needsUpdate = true; };
    up(o); geo.setDrawRange(0, o); return () => { a.set(old); up(a.length); geo.setDrawRange(0, dr); };
  }
  // the blocks' triangles over the water out of a mesh's index (made degenerate, in place); returns how to put them back
  function cutOut(geo, list) {
    const ix = geo.index, a = ix.array, keep = new Uint32Array(list.length * 3); let lo = Infinity, hi = -1;
    for (let q = 0; q < list.length; q++) { const t = list[q]; keep[q * 3] = a[t]; keep[q * 3 + 1] = a[t + 1]; keep[q * 3 + 2] = a[t + 2]; a[t + 1] = a[t + 2] = a[t]; if (t < lo) lo = t; if (t + 3 > hi) hi = t + 3; }
    const up = () => { if (hi < 0) return; if (ix.addUpdateRange) ix.addUpdateRange(lo, hi - lo); else ix.updateRange = { offset: lo, count: hi - lo }; ix.needsUpdate = true; }; up();
    return () => { for (let q = 0; q < list.length; q++) { const t = list[q]; a[t] = keep[q * 3]; a[t + 1] = keep[q * 3 + 1]; a[t + 2] = keep[q * 3 + 2]; } up(); };
  }

  const gl = (...a) => { const g = glJob(...a); let r; while (!(r = g.next()).done); return r.value; };
  // the beaches' surf (make's M.surf): one mesh a hair over the water, white and see-through, lit and hazed as everything is; what is drawn on it is js/map3d/paint.js
  // SURF. U: the wash's uniforms (js/map3d/air.js: uT the ambient motion's seconds, uK how much of it the zoom shows), noise: the water's texture
  function surf(THREE, S, U, noise) {
    const PT = M3D.paint; if (!S || !PT || !PT.live || !PT.SURF) return null; const g = new THREE.BufferGeometry(), n = S.pos.length / 3, nn = new Float32Array(n * 3); for (let k = 0; k < n; k++) nn[k * 3 + 1] = 1;
    g.setAttribute('position', new THREE.BufferAttribute(S.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('aSurf', new THREE.BufferAttribute(S.edge, 4)); g.setIndex(new THREE.BufferAttribute(S.idx, 1)); g.computeBoundingSphere();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.defines.PAINT_TERRAIN = 1;
    m.customProgramCacheKey = () => 'm3d-surf'; m.onBeforeCompile = s => { s.uniforms.uSfT = U.uT; s.uniforms.uSfK = U.uK; s.uniforms.uSfN = noise;
      s.vertexShader = 'attribute vec4 aSurf; varying vec4 vSf; varying vec2 vSp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSf = aSurf; vSp = position.xz;');
      s.fragmentShader = 'varying vec4 vSf; varying vec2 vSp; uniform float uSfT; uniform float uSfK; uniform sampler2D uSfN;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + PT.SURF); };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 1; return mesh;
  }
  M3D.coast = { make, gl, glJob, surf, carve, cutOut, PAL, WATER, SHOAL, LAKEF };
})();
