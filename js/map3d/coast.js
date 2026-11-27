// Seven by Seven, the 3D map: the real coast. Loaded by js/map3d.js itself after the first 3D frame (with js/map3d/coastdata.js, from
// OpenStreetMap; its header has the format), never in the page's own chain. ?m3d-coast=off: none of it (the map as it was).
// All of it is drawn with the land's own material (no program of its own):
// - the real land, low and flat (the quiet land's height and tone) out to the real shoreline, in place of the quiet land's rough outline
//   wherever the data reaches (js/map3d.js takes those triangles out of the old mesh), a short bank down into the water along it close
//   in; it belongs to no place: a tap on it answers as the water there did;
// - water over a place's block (a channel, a cove, a harbour basin the place's outline covers): the place keeps its outline and its block;
//   the water is a shape of its own laid on the block's ground, cut at the real shoreline and at the block's edge (a canal at the place's
//   level). The lakes, ponds and reservoirs the same way: on a block's ground where a block holds them, flat on the low land elsewhere;
// - beaches as sand (flat on the low land, on a block's ground, a sand slope from a block's edge down to the water where a large beach
//   lies along it), a rock face over a block's wall where the data marks a cliff or the edge stands high over the sea, marsh and mud as
//   a wet tone, piers and breakwaters as low decks and rock ridges;
// - the questions the generators ask: wet(x, z, r), is this ground water (no house, tree or real building stands in it).
// make(data, env) gives C; C.job() is a generator that does the work in small steps (js/map3d.js runs it a few milliseconds at a time, at
// rest; plain numbers, no THREE). gl(THREE, C, mat, alpha) draws it, two meshes of the same vertices (sent once): the land and the larger flat
// shapes always drawn, the detail (banks, piers; and, in the second mesh, what lies on blocks) by square of the map near the view, their indices
// filled again when the view moves.
// World frame: x = map x, z = map y (south), y = up; one unit is one map unit, about 143 m. Defines window.M3D.coast.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const Geom = window.Geom, K = 1 / land.UNIT_M, LT = land.LAND_TOP, now = () => performance.now();
  const G = 2;                                    // the grid the shore's segments are filed on, and the cells the water over a block is cut in, in map units
  const CH = 16;                                  // a square of detail
  const O = 0.000137;                             // the grids' origin: off the round numbers a point of the data may sit on
  const LAND = 0, BANK = 1, SAND = 2, WET = 3, ROCK = 4, ROCKD = 5, MARSH = 6, MUD = 7, DECK = 8, SIDE = 9, BREAK = 10, WATER = 11, PAVED = 12;   // what a vertex is (its colour: PAL below)
  // the colours by kind, [light, dark]; null: the look's own (the land around the places, the water). park: the parks' green may lie on it
  const PAL = [null, ['#b9ab8e', '#33353a'], ['#eadfc2', '#6f6858'], ['#cdbf9c', '#504c44'], ['#a39a8a', '#44464b'], ['#857c6f', '#303237'], ['#9fae86', '#3b4a42'], ['#b3a68e', '#46464a'], ['#ddd6c6', '#59616c'], ['#8f8676', '#2d333a'], ['#aaa293', '#474c54'], null, ['#cbc9c4', '#4a5059']];
  const EPS = { [WATER]: 0.022, [SAND]: 0.026, [MARSH]: 0.019, [MUD]: 0.019, [DECK]: 0.034, [PAVED]: 0.017 };   // how far above a block's ground a shape lies on it
  const FLAT = { soft: 0.010, beach: 0.018, water: 0.028, deck: 0.04 };   // how far above the low land the flat shapes lie
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // The working waterfront: the data has no land use, so these terminals are drawn by hand (lon, lat; rough, from memory: to be checked): the Port of Oakland,
  // San Francisco's Piers 80 to 96, Richmond's Point Potrero. Inside one: no made-up house or tree, and on a block a plain paved tone
  const YARDS = [[[-122.3450, 37.8280], [-122.3130, 37.8280], [-122.3040, 37.8130], [-122.2960, 37.8010], [-122.2790, 37.7985], [-122.2790, 37.7930], [-122.3450, 37.7930]],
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
  const inBox = (p, x0, z0, x1, z1) => { p = half(p, 0, x0, -1); p = half(p, 0, x1, 1); p = half(p, 1, z0, -1); return half(p, 1, z1, 1); };
  // the part of a polygon inside a triangle (wound either way)
  function inTri(p, ax, az, bx, bz, cx, cz) {
    const w = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0 ? 1 : -1, T = [ax, az, bx, bz, cx, cz];
    for (let e = 0; e < 3 && p.length >= 6; e++) {
      const x0 = T[e * 2], z0 = T[e * 2 + 1], dx = T[(e + 1) % 3 * 2] - x0, dz = T[(e + 1) % 3 * 2 + 1] - z0, out = [], n = p.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const a = -w * (dx * (p[j + 1] - z0) - dz * (p[j] - x0)), b = -w * (dx * (p[i + 1] - z0) - dz * (p[i] - x0));
        if ((a <= 0) !== (b <= 0)) { const t = a / (a - b); out.push(p[j] + (p[i] - p[j]) * t, p[j + 1] + (p[i + 1] - p[j + 1]) * t); }
        if (b <= 0) out.push(p[i], p[i + 1]);
      }
      p = out;
    }
    return p.length >= 6 ? p : [];
  }
  // a polygon's triangles (three.js's triangulator, through land.js): [a, b, c, ...] indices of its points (holes: after the outer's)
  const pts2 = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
  function ears(p, holes) { const f = land.tri2(pts2(p), (holes || []).map(pts2)), o = []; for (const t of f) o.push(t[0], t[1], t[2]); return o; }
  // a segment's part in a box: [t0, t1] or null (Liang-Barsky)
  function seg(ax, az, bx, bz, x0, z0, x1, z1) {
    let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) { if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } } }
    return t1 - t0 > 1e-9 ? [t0, t1] : null;
  }

  // one list of an area of the data, read a few milliseconds a call: adds { a, name, p: [x, z, ...], list, area } to out; true when done (a bad record ends its list)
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

  // env: { n, BB, hoodAt(x, z), inTop(i, x, z), tops(i), hAt(i, x, z): the places, their boxes, the block at a point, a block's top, its outline, its ground; xe: the
  //   quiet land's east edge; farY: the far land's height; piers, sand, cliff: the switches }. make returns C: C.job() the work, C.asked once the questions can be asked
  function make(data, env) {
    if (!data || !Array.isArray(data.areas) || !Array.isArray(data.names)) throw new Error('the coast data is not there');
    const C = { asked: false, done: false, step: 'read', n: { edge: [0, 0, 0, 0] }, ms: 0, worst: 0 };
    const recs = [], R = {};                       // every record; by list: R.shore, R.water, ...
    // what is made: the vertices (pos, nor, kind, park) and the triangles, the always-drawn ones (base) and the detail by square
    const pos = [], nor = [], kind = [], base = [], det = [new Map(), new Map(), new Map()], lifts = []; let tier = 0;   // (det, by square: 0 the flat sand and water, 1 the banks and the piers (drawn only close in), 2 what lies on the blocks (a mesh of its own, drawn before the blocks))
    const liftW = [];
    const v = (x, y, z, nx, ny, nz, k, lw) => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k); liftW.push(lw || 0); return kind.length - 1; };
    const sinkAt = (x, z) => { const k = Math.floor(x / CH) * 8192 + Math.floor(z / CH), D = det[tier]; let s = D.get(k); if (!s) D.set(k, s = []); return s; };
    // a flat polygon at height y (its triangles into sink): the points of p, with holes
    function flat(p, y, k, sink, holes) {
      let f; try { f = ears(p, holes); } catch (e) { return 0; } const b = kind.length, all = holes && holes.length ? [p].concat(holes) : [p];
      for (const r of all) for (let i = 0; i < r.length; i += 2) v(r[i], y, r[i + 1], 0, 1, 0, k);
      for (let i = 0; i < f.length; i += 3) { const a = f[i], c = f[i + 1], d = f[i + 2], q = pos, ux = q[(b + c) * 3] - q[(b + a) * 3], uz = q[(b + c) * 3 + 2] - q[(b + a) * 3 + 2], wx = q[(b + d) * 3] - q[(b + a) * 3], wz = q[(b + d) * 3 + 2] - q[(b + a) * 3 + 2], cr = uz * wx - ux * wz; if (Math.abs(cr) < 1e-9) continue; if (cr > 0) sink.push(b + a, b + c, b + d); else sink.push(b + a, b + d, b + c); }
      return f.length / 3;
    }
    const tri = (sink, a, b, c) => { const q = pos, ux = q[b * 3] - q[a * 3], uy = q[b * 3 + 1] - q[a * 3 + 1], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wy = q[c * 3 + 1] - q[a * 3 + 1], wz = q[c * 3 + 2] - q[a * 3 + 2]; if (uz * wx - ux * wz > 0) sink.push(a, b, c); else sink.push(a, c, b); void uy; void wy; };   // (wound to face up)
    const triN = (sink, a, b, c, nx, nz) => { const q = pos, ux = q[b * 3] - q[a * 3], uy = q[b * 3 + 1] - q[a * 3 + 1], uz = q[b * 3 + 2] - q[a * 3 + 2], wx = q[c * 3] - q[a * 3], wy = q[c * 3 + 1] - q[a * 3 + 1], wz = q[c * 3 + 2] - q[a * 3 + 2]; if ((uy * wz - uz * wy) * nx + (ux * wy - uy * wx) * nz + (uz * wx - ux * wz) * 0.001 > 0) sink.push(a, b, c); else sink.push(a, c, b); };   // (wound to face out along (nx, nz))

    // ---- the shore: its rings (land inside, wound to a positive area), their segments filed on a grid, the land's own test ----
    let rings = [], SI = new Map(), bandZ0 = 0, bandN = 0, bands = null, E = null, zN = 0, zS = 0, xW = 0, xE = 0, hasShore = false;
    const sk = (i, j) => i * 8192 + j, ci = x => Math.floor((x - O) / G);
    function* shoreIndex() {
      const S = R.shore || [], main = S.filter(r => r.area === 'bay' && r.a === 0), isles = S.filter(r => r.area === 'bay' && r.a === 1 && r.p.length >= 6);
      if (main.length !== 1) { if (main.length) console.warn('3D map, the coast: ' + main.length + ' open shore lines (one is expected): the land as it was'); return; }
      const m = main[0].p, n = m.length / 2, a = [m[0], m[1]], b = [m[n * 2 - 2], m[n * 2 - 1]];
      zN = Math.min(a[1], b[1]); zS = Math.max(a[1], b[1]); xE = env.xe; xW = boxOf(m)[0] - 40;
      // the mainland: the line, closed along the quiet land's east edge by two points more (those edges are not shore: art, isArt)
      const mp = new Float32Array((n + 2) * 2); mp.set(m); mp[n * 2] = xE; mp[n * 2 + 1] = b[1]; mp[n * 2 + 2] = xE; mp[n * 2 + 3] = a[1];
      rings = [{ p: mp, art: n - 1, name: 'mainland' }].concat(isles.map(r => ({ p: r.p, art: -1, name: r.name })));
      for (const r of rings) { if (area2(r.p) < 0) { const q = new Float32Array(r.p.length), nn = r.p.length / 2; for (let k = 0; k < nn; k++) { q[k * 2] = r.p[(nn - 1 - k) * 2]; q[k * 2 + 1] = r.p[(nn - 1 - k) * 2 + 1]; } r.rev = true; r.p = q; } r.n = r.p.length / 2; r.box = boxOf(r.p); }

      let ne = 0; for (const r of rings) ne += r.n; E = new Float32Array(ne * 4); let e = 0;
      bandZ0 = zN - 1; bandN = Math.ceil(zS + 1 - bandZ0); const bl = Array.from({ length: bandN }, () => []), bk = z => clamp(Math.floor(z - bandZ0), 0, bandN - 1);
      for (let ri = 0; ri < rings.length; ri++) { const r = rings[ri]; for (let k = 0; k < r.n; k++) { if (!(k & 1023)) yield; const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1]; E[e * 4] = ax; E[e * 4 + 1] = az; E[e * 4 + 2] = bx; E[e * 4 + 3] = bz;
        for (let q = bk(Math.min(az, bz)); q <= bk(Math.max(az, bz)); q++) bl[q].push(e); e++;
        if (Math.min(ax, bx) > xE - 0.5) continue;   // (the closing edge down the east side: not filed, no cell reaches it)
        for (let i = ci(Math.min(ax, bx)); i <= ci(Math.max(ax, bx)); i++) for (let jz = ci(Math.min(az, bz)); jz <= ci(Math.max(az, bz)); jz++) { const kk = sk(i, jz); let l = SI.get(kk); if (!l) SI.set(kk, l = []); l.push(ri, k); } } }
      bands = bl.map(l => Int32Array.from(l)); hasShore = true;
    }
    const isArt = (r, k) => r.art >= 0 && (r.rev ? k < r.n - 1 - r.art || k === r.n - 1 : k >= r.art);   // a closing edge of the mainland, not shore
    // is this point real land (inside the data's reach: between its north and south ends, west of the quiet land's east edge)
    const reach = (x, z) => hasShore && z > zN && z < zS && x < xE - 1 && x > xW;
    function landAt(x, z) { const l = bands[clamp(Math.floor(z - bandZ0), 0, bandN - 1)]; let c = false; for (let q = 0; q < l.length; q++) { const e = l[q] * 4, zi = E[e + 1], zj = E[e + 3]; if ((zi > z) !== (zj > z) && x < (E[e + 2] - E[e]) * (z - zi) / (zj - zi) + E[e]) c = !c; } return c; }
    const nSeg = (x0, z0, x1, z1) => { let c = 0; for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) { const l = SI.get(sk(i, j)); if (l) c += l.length / 2; } return c; };
    // the shore in a box: its land (sea: its water) as polygons { p, holes }: each ring's segments in the box joined into chains; a polygon is a chain, then the box's
    // edge from where it leaves to the nearest point where a chain comes in, and so on round; a ring wholly inside is an island (land) or a hole (in the water)
    function cut(x0, z0, x1, z1, sea) {
      const by = new Map(); for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) { const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { let s = by.get(l[q]); if (!s) by.set(l[q], s = new Set()); s.add(l[q + 1]); } }
      const w = x1 - x0, h = z1 - z0, chains = [], loops = [];
      const uOf = (x, z) => { const dt = Math.abs(z - z0), dr = Math.abs(x - x1), db = Math.abs(z - z1), dl = Math.abs(x - x0), m = Math.min(dt, dr, db, dl); return m === dt ? clamp((x - x0) / w, 0, 1) : m === dr ? 1 + clamp((z - z0) / h, 0, 1) : m === db ? 2 + clamp((x1 - x) / w, 0, 1) : 3 + clamp((z1 - z) / h, 0, 1); };
      for (const [ri, set] of by) {
        const r = rings[ri], ks = [...set].sort((a, b) => a - b), parts = [];
        for (const k of ks) { const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1], t = seg(ax, az, bx, bz, x0, z0, x1, z1); if (t) parts.push({ k, t0: t[0], t1: t[1], sx: ax + (bx - ax) * t[0], sz: az + (bz - az) * t[0], ex: ax + (bx - ax) * t[1], ez: az + (bz - az) * t[1] }); }
        if (!parts.length) continue;
        const cs = []; let cur = null;
        for (const q of parts) { if (cur && cur.last.t1 === 1 && q.t0 === 0 && q.k === (cur.last.k + 1) % r.n) { cur.p.push(q.ex, q.ez); cur.last = q; } else { cur = { p: [q.sx, q.sz, q.ex, q.ez], first: q, last: q }; cs.push(cur); } }
        if (cs.length > 1 || parts.length < r.n) { const a = cs[0], z = cs[cs.length - 1]; if (cs.length > 1 && z.last.t1 === 1 && a.first.t0 === 0 && a.first.k === (z.last.k + 1) % r.n) { z.p.push(...a.p.slice(2)); z.last = a.last; cs.shift(); } }
        if (cs.length === 1 && parts.length === r.n && cs[0].first.t0 === 0 && cs[0].last.t1 === 1) { const p = cs[0].p; loops.push(p.slice(0, p.length - 2)); continue; }   // the whole ring is in the box
        for (const c of cs) { let p = c.p; if (sea) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q; } chains.push({ p, ui: uOf(p[0], p[1]), uo: uOf(p[p.length - 2], p[p.length - 1]), used: false }); }
      }
      const out = [], CX = [x0, x1, x1, x0], CZ = [z0, z0, z1, z1];
      if (!chains.length) { const ld = landAt(x0 + 1e-4, z0 + 1e-4); if (sea) { if (!ld) out.push({ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: loops }); } else { if (ld) out.push({ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: [] }); else for (const l of loops) out.push({ p: l, holes: [] }); } return out; }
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
      if (sea) { for (const l of loops) for (const o of out) if (pip(o.p, l[0], l[1])) { o.holes.push(l); break; } } else for (const l of loops) out.push({ p: l, holes: [] });
      return out;
    }

    // ---- the inland water, the beaches, the soft shore, the cliffs: filed on a coarse grid; the questions ----
    const nearShore = new Set();   // the grid's cells with shore in them or beside them
    const FG = 8, files = { water: new Map(), beach: new Map(), cliff: new Map(), deck: new Map(), yard: new Map() }, THIN = 0.14;   // THIN: a strip of water over a block narrower than about this (the block's edge a few metres past the real shore) is left out
    function file(key, r, pad) { const b = r.box, M = files[key]; for (let i = Math.floor((b[0] - pad) / FG); i <= Math.floor((b[2] + pad) / FG); i++) for (let j = Math.floor((b[1] - pad) / FG); j <= Math.floor((b[3] + pad) / FG); j++) { const k = sk(i, j); let l = M.get(k); if (!l) M.set(k, l = []); l.push(r); } }
    const filed = (key, x, z) => files[key].get(sk(Math.floor(x / FG), Math.floor(z / FG)));
    const inWater = (x, z) => { const l = filed('water', x, z); if (l) for (const r of l) { const b = r.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return true; } return false; };
    // the generators' question: is the circle r round (x, z) on water (a lake, a pond, or the real sea where a block lies over it)
    const onDeck = (x, z) => { const l = filed('deck', x, z); if (l) for (const r of l) { const b = r.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return true; } return false; };
    // the least squared distance from a point to the shore's segments filed in its cell and the eight round it (Infinity: none there)
    const shoreD2 = (x, z) => { let m = Infinity; const i0 = ci(x), j0 = ci(z); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = SI.get(sk(i, j)); if (l) for (let q = 0; q < l.length; q += 2) { const r = rings[l[q]], k = l[q + 1], k2 = (k + 1) % r.n, d = segD2(x, z, r.p[k * 2], r.p[k * 2 + 1], r.p[k2 * 2], r.p[k2 * 2 + 1]); if (d < m) m = d; } } return m; };
    const thin = p => { let P = 0; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) P += Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]); return 2 * Math.abs(area2(p)) < THIN * 0.8 * P; };   // (a strip's width is about twice its area over its edge's length; a channel's piece, wide as the channel, stays)
    const wet1 = (x, z) => inWater(x, z) || (reach(x, z) && !landAt(x, z) && !onDeck(x, z));
    const inYard = (x, z) => { const l = filed('yard', x, z); if (l) for (const r of l) { const b = r.box; if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && pip(r.p, x, z)) return true; } return false; };
    // (bare: also the working waterfront's yards, where no made-up house or tree stands)
    C.wet = (x, z, r, bare) => { if (!C.asked) return false; if (wet1(x, z) || (bare && inYard(x, z))) return true; if (!(r > 0)) return false; return wet1(x + r, z) || wet1(x - r, z) || wet1(x, z + r) || wet1(x, z - r); };
    // does a box of the map hold any shore or water (what was made there before the questions could be asked is made again)
    C.touches = (x0, z0, x1, z1) => { if (hasShore && x0 < xE && nSeg(Math.max(x0, xW), z0, x1, z1) > 0) return true; for (let i = Math.floor(x0 / FG); i <= Math.floor(x1 / FG); i++) for (let j = Math.floor(z0 / FG); j <= Math.floor(z1 / FG); j++) for (const r of files.water.get(sk(i, j)) || []) { const b = r.box; if (b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0) return true; } return false; };
    C.dry = (x, z) => C.asked && reach(x, z) && landAt(x, z) && !inWater(x, z);   // real land, and no lake: a real building may stand there
    C.reach = () => hasShore ? [xW, zN, xE - 1, zS] : null;

    // ---- the work ----
    C.job = function* () {
      // 1. the data, a list at a time
      for (const a of data.areas) for (const key of ['shore', 'water', 'beach', 'pier', 'cliff', 'soft']) { const rd = reader(a, key, data.names, recs); while (!rd(1.2)) yield; yield; }
      for (const r of recs) { (R[r.list] || (R[r.list] = [])).push(r); r.box = boxOf(r.p); }
      for (const k in R) C.n[k] = R[k].length;
      if (!recs.length) throw new Error('no shape of the coast could be read');
      yield; C.step = 'index'; yield* shoreIndex(); yield;
      // (a dry flood basin is no lake; water that lies on the sea side of the shore, a channel, is the sea's: only where a block lies over it, below)
      R.water = (R.water || []).filter(r => r.p.length >= 6 && !/detention basin/i.test(r.name));
      { let q = 0; for (const r of R.water) { if (!(q++ & 31)) yield; if (r.area === 'bay' && hasShore) { let on = 0, m = 0; for (let i = 0; i < r.p.length; i += 2) { if (!reach(r.p[i], r.p[i + 1])) continue; m++; if (landAt(r.p[i], r.p[i + 1])) on++; } r.sea = m > 0 && on < m * 0.5; } if (!r.sea) file('water', r, 0); } }
      yield;
      for (const r of R.beach || []) if (r.p.length >= 6) file('beach', r, 0.5);
      for (const r of R.cliff || []) file('cliff', r, 1.2);
      for (const r of R.pier || []) if ((r.a & 1) && !(r.a >> 1) && r.p.length >= 6 && r.area === 'bay') file('deck', r, 0);
      R.yard = env.yards === false ? [] : YARDS.map(l => { const p = new Float32Array(l.length * 2); l.forEach((q, k) => { const m = Geom.proj(q); p[k * 2] = m[0]; p[k * 2 + 1] = m[1]; }); return { p, a: 0, box: boxOf(p), area: 'bay', list: 'yard' }; }); for (const r of R.yard) file('yard', r, 0);
      for (const r of R.beach || []) r.big = Math.abs(area2(r.p)) > 1;   // (2 hectares: a beach this large gets a sand slope where it lies along a block's edge; a pocket beach under a cliff does not)
      { let q = 0; for (const k of SI.keys()) { if (!(q++ & 255)) yield; const i = Math.floor(k / 8192), j = k - i * 8192; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) nearShore.add(sk(i + a, j + b)); } }
      C.asked = true; yield;

      // 2. the real land, low and flat: from squares of 32 units down to the grid where the shore is busy; a square the shore does not
      // pass through is one quad, or water
      if (hasShore) { C.step = 'land'; let nt = 0;
        const stack = []; for (let x = Math.floor(xW / 32) * 32 + O; x < xE - 1; x += 32) for (let z = Math.floor(zN / 32) * 32 + O; z < zS; z += 32) stack.push([x, z, 32]);
        while (stack.length) { const [x, z, s] = stack.pop(), x1 = Math.min(x + s, xE - 1), c = nSeg(x, z, x1, z + s);
          if (c > 24 && s > G) { const hs = s / 2; for (const [dx, dz] of [[0, 0], [hs, 0], [0, hs], [hs, hs]]) if (x + dx < xE - 1) stack.push([x + dx, z + dz, hs]); continue; }
          for (const o of cut(x, z, x1, z + s, false)) nt += flat(o.p, LT, o.p.length <= 16 && Math.abs(area2(o.p)) < 0.06 ? ROCK : LAND, base, o.holes);   // (a rock in the sea: rock)
          yield; }
        C.n.landTris = nt;
        // the bank down into the water along the shore, close in (not under a block: there the block's own wall stands)
        C.step = 'bank'; tier = 1;
        for (const r of rings) { const sgn = (() => { for (let k = 0; k < r.n; k++) { const j = (k + 1) % r.n, dx = r.p[j * 2] - r.p[k * 2], dz = r.p[j * 2 + 1] - r.p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 0.2 || isArt(r, k)) continue; const mx = (r.p[k * 2] + r.p[j * 2]) / 2, mz = (r.p[k * 2 + 1] + r.p[j * 2 + 1]) / 2; return landAt(mx + dz / l * 0.03, mz - dx / l * 0.03) ? -1 : 1; } return 1; })();   // (which side the water is on)
          const bk = r.n <= 8 && Math.abs(area2(r.p)) < 0.06 ? ROCKD : BANK;   // (a rock in the sea)
          const W = 0.075, H = LT + 0.03, il = 1 / Math.hypot(W, H), pair = new Map(), at = k => { let q = pair.get(k); if (q) return q; const a = (k + r.n - 1) % r.n, c = (k + 1) % r.n; let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1, nx = sgn * dz / l, nz = -sgn * dx / l, x = r.p[k * 2], z = r.p[k * 2 + 1];
            q = [v(x, LT, z, nx * H * il, W * il, nz * H * il, bk), v(x + nx * W, -0.03, z + nz * W, nx * H * il, W * il, nz * H * il, bk), nx, nz]; pair.set(k, q); return q; };   // (a point's two vertices, shared by the segments that meet there)
          for (let k = 0; k < r.n; k++) { if (!(k & 63)) yield; if (isArt(r, k)) continue; const j = (k + 1) % r.n, ax = r.p[k * 2], az = r.p[k * 2 + 1], bx = r.p[j * 2], bz = r.p[j * 2 + 1]; if (Math.abs(bx - ax) + Math.abs(bz - az) < 1e-4) continue;
            const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (env.hoodAt(mx, mz) >= 0) continue;
            const A = at(k), Bq = at(j), s = sinkAt(mx, mz); triN(s, A[0], A[1], Bq[0], A[2], A[3]); triN(s, Bq[0], A[1], Bq[1], A[2], A[3]); } }
        tier = 0; yield;
      }

      // 3. the flat shapes on the low land (and over the water): marsh and mud, sand, lakes, then the piers
      C.step = 'flat';
      for (const r of R.soft || []) { if (r.p.length < 6) continue; flat(Array.from(r.p), LT + FLAT.soft, r.a === 0 ? MARSH : MUD, base); yield; }
      for (const r of R.beach || []) { if (r.p.length < 6) continue; const b = r.box; flat(Array.from(r.p), LT + FLAT.beach, SAND, sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)); yield; }
      for (const r of R.water) { if (r.sea) continue; const b = r.box, big = r.area === 'bay' && Math.abs(area2(r.p)) > 2, y = (r.area === 'bay' ? LT : env.farY) + FLAT.water; flat(Array.from(r.p), y, WATER, big ? base : sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)); yield; }
      const len = r => { if (r.len == null) { let l = 0; for (let i = 2; i < r.p.length; i += 2) l += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]); r.len = l; } return r.len; };
      C.step = 'piers'; tier = 1; { let np = 0;
        for (const r of R.pier || []) { if (!(np++ & 7)) yield; const shape = r.a & 1, kd = r.a >> 1, b = r.box, s = sinkAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2), yb = (r.area === 'bay' ? LT : env.farY), y = yb + FLAT.deck;
          if (shape) { if (r.p.length < 6) continue; const ar = Math.abs(area2(r.p)); if (env.piers === 'big' && ar < 0.05) continue;
            const p = Array.from(r.p), sg = area2(p) > 0 ? 1 : -1; flat(p, y, kd ? BREAK : DECK, s);
            for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], l = Math.hypot(dx, dz); if (l < 0.04) continue; const nx = sg * dz / l, nz = -sg * dx / l, mx = (p[i] + p[j]) / 2 + nx * 0.03, mz = (p[i + 1] + p[j + 1]) / 2 + nz * 0.03; if (r.area === 'bay' && reach(mx, mz) && landAt(mx, mz)) continue;   // (a side only where it stands in the water)
              const a = v(p[j], y, p[j + 1], nx, 0, nz, SIDE), c = v(p[i], y, p[i + 1], nx, 0, nz, SIDE), d = v(p[j], -0.03, p[j + 1], nx, 0, nz, SIDE), e = v(p[i], -0.03, p[i + 1], nx, 0, nz, SIDE); triN(s, a, d, c, nx, nz); triN(s, c, d, e, nx, nz); }
            continue; }
          // a line: a deck of its kind's width (a pier 9 m, a groyne 8), a breakwater a low rock ridge 14 m wide
          if (len(r) < (env.piers === 'big' ? 150 : 45) * K) continue;
          const hw = (kd === 1 ? 7 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, L = [], Rr = [], Cc = [];
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (kd === 1) { L.push(v(x - dz * hw, -0.03, z + dx * hw, -dz * 0.6, 0.8, dx * 0.6, BREAK)); Cc.push(v(x, yb + 0.02, z, 0, 1, 0, BREAK)); Rr.push(v(x + dz * hw, -0.03, z - dx * hw, dz * 0.6, 0.8, -dx * 0.6, BREAK)); }
            else { L.push(v(x - dz * hw, y, z + dx * hw, 0, 1, 0, kd ? BREAK : DECK)); Rr.push(v(x + dz * hw, y, z - dx * hw, 0, 1, 0, kd ? BREAK : DECK)); } }
          for (let k = 0; k + 1 < n; k++) { if (kd === 1) { tri(s, L[k], Cc[k], L[k + 1]); tri(s, Cc[k], Cc[k + 1], L[k + 1]); tri(s, Cc[k], Rr[k], Cc[k + 1]); tri(s, Rr[k], Rr[k + 1], Cc[k + 1]); } else { tri(s, L[k], Rr[k], L[k + 1]); tri(s, Rr[k], Rr[k + 1], L[k + 1]); } }
        } }
      yield;

      // 4. what lies on the blocks, a place at a time (its vertices together: they rise with it): the sea, the lakes, the sand and the marsh
      // on its ground, cut at its top's outline; the sand slopes and the rock faces along its edge
      tier = 2; C.step = 'places';
      for (let i = 0; i < env.n; i++) { const v0 = kind.length; yield* place(i); if (kind.length > v0) lifts.push([i, v0, kind.length]); }
      C.step = 'pack'; const n = kind.length, M = C._made = { n, lifts, liftW: Float32Array.from(liftW), kind: Uint8Array.from(kind) }; yield;
      M.P = new Float32Array(pos); yield; M.N = new Int8Array(n * 3); for (let k = 0; k < n * 3; k++) { if (!(k & 32767)) yield; M.N[k] = Math.round(clamp(nor[k], -1, 1) * 127); }
      M.base = Uint32Array.from(base); yield; M.squares = []; const nd = [0, 0, 0], E0 = new Uint32Array(0); let q = 0; for (const k of new Set([...det[0].keys(), ...det[1].keys(), ...det[2].keys()])) { if (!(q++ & 15)) yield; const t = det.map((D, m) => { const a = D.get(k); if (a) nd[m] += a.length / 3; return a ? Uint32Array.from(a) : E0; }); M.squares.push({ x: (Math.floor(k / 8192) + 0.5) * CH, z: (k % 8192 + 0.5) * CH, idx: t[0], fine: t[1], top: t[2] }); }
      C.step = 'done'; C.done = true; C.n.verts = n; C.n.base = base.length / 3; C.n.flat = nd[0]; C.n.fine = nd[1]; C.n.onBlocks = nd[2]; C.n.squares = M.squares.length;
    };

    // a shape p (a polygon in one cell) laid on place i's ground: its triangles, each split where the ground under it is not flat
    const convex4 = p => { let s = 0; for (let a = 0; a < 8; a += 2) { const b = (a + 2) % 8, c = (a + 4) % 8, cr = (p[b] - p[a]) * (p[c + 1] - p[b + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[b]); if (cr > 1e-9) { if (s < 0) return false; s = 1; } else if (cr < -1e-9) { if (s > 0) return false; s = -1; } } return s !== 0; };
    function lay(i, p, k, sink, holes) {
      let f; const hs = holes && holes.length;
      if (!hs && p.length === 6) f = [0, 1, 2]; else if (!hs && p.length === 8 && convex4(p)) f = [0, 1, 2, 0, 2, 3]; else try { f = ears(p, holes); } catch (e) { return; }
      const all = hs ? [].concat(p, ...holes) : p, e = EPS[k] || 0.02, ids = new Map();
      const vid = (x, z) => { const key = Math.round(x * 4096) * 8388608 + Math.round(z * 4096); let id = ids.get(key); if (id == null) { id = v(x, env.hAt(i, x, z) + e, z, 0, 1, 0, k, 1); ids.set(key, id); } return id; };
      const put = (ax, az, bx, bz, cx, cz, d) => {
        if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-7) return;
        if (d < 2) { const ya = env.hAt(i, ax, az), yb = env.hAt(i, bx, bz), yc = env.hAt(i, cx, cz), ym = env.hAt(i, (ax + bx + cx) / 3, (az + bz + cz) / 3), l = Math.max(Math.abs(bx - ax) + Math.abs(bz - az), Math.abs(cx - ax) + Math.abs(cz - az));
          if (l > 0.3 && (Math.abs(ym - (ya + yb + yc) / 3) > e * 0.4 || Math.abs(env.hAt(i, (ax + bx) / 2, (az + bz) / 2) - (ya + yb) / 2) > e * 0.4 || Math.abs(env.hAt(i, (bx + cx) / 2, (bz + cz) / 2) - (yb + yc) / 2) > e * 0.4 || Math.abs(env.hAt(i, (cx + ax) / 2, (cz + az) / 2) - (yc + ya) / 2) > e * 0.4)) { const abx = (ax + bx) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, caz = (cz + az) / 2; put(ax, az, abx, abz, cax, caz, d + 1); put(abx, abz, bx, bz, bcx, bcz, d + 1); put(cax, caz, bcx, bcz, cx, cz, d + 1); put(abx, abz, bcx, bcz, cax, caz, d + 1); return; } }
        tri(sink, vid(ax, az), vid(bx, bz), vid(cx, cz)); };
      for (let q = 0; q < f.length; q += 3) put(all[f[q] * 2], all[f[q] * 2 + 1], all[f[q + 1] * 2], all[f[q + 1] * 2 + 1], all[f[q + 2] * 2], all[f[q + 2] * 2 + 1], 0);
    }
    function* place(i) {
      const bb = env.BB[i], tops = env.tops(i); if (!tops || !tops.length) return;
      const bay = hasShore && bb[0] < xE - 1 && bb[2] > xW && bb[3] > zN && bb[1] < zS;
      // the place's top: its rings as flat arrays, and which cells its outline passes through
      const T = []; for (const piece of tops) for (let q = 0; q < piece.length; q++) { const r = piece[q], p = []; for (const pt of r) p.push(pt[0], pt[1]); if (p.length >= 6) T.push({ p, hole: q > 0, box: boxOf(p) }); }
      if (!T.length) return; const edge = new Set(); for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) for (let x = ci(Math.min(t.p[a], t.p[b])); x <= ci(Math.max(t.p[a], t.p[b])); x++) for (let z = ci(Math.min(t.p[a + 1], t.p[b + 1])); z <= ci(Math.max(t.p[a + 1], t.p[b + 1])); z++) edge.add(sk(x, z));
      const outer = T.filter(t => !t.hole), wb = [], bl = [], dk = [], yd = [];   // the water shapes, the beaches and the piers' decks whose box meets the place's
      { const seen = new Set(); for (let x = Math.floor(bb[0] / FG); x <= Math.floor(bb[2] / FG); x++) for (let z = Math.floor(bb[1] / FG); z <= Math.floor(bb[3] / FG); z++) { for (const [key, to] of [['water', wb], ['beach', bl], ['deck', dk], ['yard', yd]]) for (const r of files[key].get(sk(x, z)) || []) { if (seen.has(r)) continue; seen.add(r); const b = r.box; if (b[0] < bb[2] && b[2] > bb[0] && b[1] < bb[3] && b[3] > bb[1]) to.push(r); } } }
      const soft = (R.soft || []).filter(r => r.p.length >= 6 && r.box[0] < bb[2] && r.box[2] > bb[0] && r.box[1] < bb[3] && r.box[3] > bb[1]);
      // the piers that are lines: where one runs over this block (over the water that lies on it), its deck on the block's ground
      { let w = 0; for (const r of R.pier || []) { if ((r.a & 1) || r.box[0] > bb[2] || r.box[2] < bb[0] || r.box[1] > bb[3] || r.box[3] < bb[1] || (r.len || 0) < (env.piers === 'big' ? 150 : 45) * K) continue; if (++w > 6) { w = 0; yield; }
          const kd = r.a >> 1, hw = (kd === 1 ? 6 : kd === 2 ? 4 : 4.5) * K, n = r.p.length / 2, k2 = kd ? BREAK : DECK; let pa = null, pb = null;
          for (let k = 0; k < n; k++) { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); let dx = r.p[c * 2] - r.p[a * 2], dz = r.p[c * 2 + 1] - r.p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const x = r.p[k * 2], z = r.p[k * 2 + 1];
            if (!env.inTop(i, x, z)) { pa = pb = null; continue; } const y = env.hAt(i, x, z) + 0.034, qa = v(x - dz * hw, y, z + dx * hw, 0, 1, 0, k2, 1), qb = v(x + dz * hw, y, z - dx * hw, 0, 1, 0, k2, 1);
            if (pa != null) { const s = sinkAt(x, z); tri(s, pa, pb, qa); tri(s, pb, qb, qa); } pa = qa; pb = qb; } } }
      // a shape in a cell, cut at the top's outline: whole inside the top; where the outline passes, its part in each triangle of the top's part of the cell
      const onTop = (p, x0, z0, x1, z1, key) => {
        if (!edge.has(key)) return env.inTop(i, (x0 + x1) / 2, (z0 + z1) / 2) ? [p] : [];
        const out = []; for (const t of outer) { if (t.box[0] > x1 || t.box[2] < x0 || t.box[1] > z1 || t.box[3] < z0) continue; const c = inBox(t.p, x0, z0, x1, z1); if (c.length < 6) continue; let f; try { f = ears(c); } catch (e) { continue; }
          for (let q = 0; q < f.length; q += 3) { const s = inTri(p, c[f[q] * 2], c[f[q] * 2 + 1], c[f[q + 1] * 2], c[f[q + 1] * 2 + 1], c[f[q + 2] * 2], c[f[q + 2] * 2 + 1]); if (s.length >= 6 && Math.abs(area2(s)) > 2e-5) out.push(s); } }
        return out; };
      if (bay || wb.length || bl.length || soft.length || dk.length || yd.length) {
        // which cells have their middle inside the top: a scan line a row of cells (every ring of the top, even-odd)
        const cx0 = ci(bb[0]), cx1 = ci(bb[2]), cz0 = ci(bb[1]), cz1 = ci(bb[3]), rows = Array.from({ length: cz1 - cz0 + 1 }, () => []);
        for (const t of T) for (let a = 0, n = t.p.length, b = n - 2; a < n; b = a, a += 2) { const za = t.p[b + 1], zb = t.p[a + 1]; if (za === zb) continue; const lo = Math.min(za, zb), hi = Math.max(za, zb);
          for (let j = Math.max(cz0, Math.ceil((lo - O) / G - 0.5)); j <= cz1; j++) { const z = j * G + O + G / 2; if (z >= hi) break; if (z < lo) continue; rows[j - cz0].push(t.p[b] + (z - za) * (t.p[a] - t.p[b]) / (zb - za)); } }
        const feats = [[yd, PAVED], [wb, WATER], [bl, SAND], [soft, -1], [dk, DECK]].filter(f => f[0].length), ins = new Uint8Array(cx1 - cx0 + 1); let w = 0;
        for (let z = cz0; z <= cz1; z++) { const xs = rows[z - cz0].sort((u, q) => u - q), z0 = z * G + O, z1 = z0 + G, mz = z0 + G / 2; ins.fill(0);
          for (let m = 0; m + 1 < xs.length; m += 2) for (let x = Math.max(cx0, Math.ceil((xs[m] - O) / G - 0.5)); x <= cx1 && x * G + O + G / 2 < xs[m + 1]; x++) ins[x - cx0] = 1;
          let run = null; const flush = () => { if (run) { lay(i, [run.x0, z0, run.x1, z0, run.x1, z1, run.x0, z1], WATER, sinkAt(run.x0 + G / 2, mz)); run = null; } };   // (a run of whole cells of sea on level ground: one shape)
          for (let x = cx0; x <= cx1; x++) { const key = sk(x, z), has = edge.has(key); if (!has && !ins[x - cx0]) { flush(); continue; } if (++w > 12) { w = 0; yield; }
            const x0 = x * G + O, x1 = x0 + G, mx = x0 + G / 2, sink = sinkAt(mx, mz); let any = false;
            for (const [list] of feats) for (const r of list) { const b = r.box; if (!(b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0)) any = true; }
            // the sea
            if (bay && reach(mx, mz)) { const ns = SI.has(key);
              if (!ns && !has && !any && !landAt(mx, mz)) { const h = env.hAt(i, mx, mz); if (run && (Math.abs(h - run.h) > 0.004 || x1 - run.x0 > 16.5)) flush(); if (run) run.x1 = x1; else run = { x0, x1, h }; continue; }
              flush();
              if (ns || !landAt(mx, mz)) for (const o of ns ? cut(x0, z0, x1, z1, true) : [{ p: [x0, z0, x1, z0, x1, z1, x0, z1], holes: [] }]) {
                if (ns && !o.holes.length && thin(o.p)) continue; if (!has) lay(i, o.p, WATER, sink, o.holes); else for (const s of onTop(o.p, x0, z0, x1, z1, key)) if (!ns || !thin(s)) lay(i, s, WATER, sink); } }   // (where the top's outline passes too, an island in the cell is left under the water)
            // the lakes, the sand, the marsh, the piers' decks
            if (any) for (const [list, k] of feats) for (const r of list) { const b = r.box; if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue; const c = inBox(r.p, x0, z0, x1, z1); if (c.length < 6 || Math.abs(area2(c)) < 2e-5) continue;
              for (const s of has ? onTop(c, x0, z0, x1, z1, key) : [c]) lay(i, s, k < 0 ? (r.a === 0 ? MARSH : MUD) : k, sink); }
          }
          flush(); }
      }
      // along the top's outline: a sand slope down to the low land or the water where a beach lies beside it; a rock face over the wall where the data marks a cliff or
      // the edge stands high over the sea; where the edge itself stands in the real sea, the water goes on over it and down the wall (and into a hairline)
      const cl = (x, z) => { const l = filed('cliff', x, z); if (l) for (const r of l) { const b = r.box; if (x > b[0] - 1 && x < b[2] + 1 && z > b[1] - 1 && z < b[3] + 1 && edgeD2(r.p, x, z, true) < 1) return true; } return false; };   // (a cliff of the data within a unit, about 140 m: the blocks' outlines are smoothed)
      const bch = (x, z) => { const l = filed('beach', x, z); if (l) for (const r of l) { const b = r.box; if (r.big && x > b[0] - 0.3 && x < b[2] + 0.3 && z > b[1] - 0.3 && z < b[3] + 0.3 && (pip(r.p, x, z) || edgeD2(r.p, x, z) < 0.06)) return true; } return false; };
      const SR = env.sand === 'strong' ? 1.5 : 0.95;   // how far a sand slope runs out from the wall
      // per kind of edge (1 sand, 2 rock, 3 water): four points out from the outline, each [how far out, height, kind, share of the place's lift]; yt the top, yf the foot.
      // Sand under a high edge starts half a unit up the wall; a rock face lies close over the wall
      const B = land.BEV, rowsOf = (g, yt, yf) => { const H = yt - yf;
        if (g === 1) return H > 0.62 ? [[B + 0.004, yf + 0.53, SAND, 0], [B + 0.014, yf + 0.5, SAND, 0], [B + SR * 0.42, yf + 0.2, SAND, 0], [B + SR, yf, WET, 0]] : [[-0.16, null, SAND, 1], [-0.04, yt, SAND, 1], [B + SR * 0.42, yf + H * 0.4, SAND, 0.4], [B + SR, yf, WET, 0]];
        if (g === 2) { const run = 0.05 + 0.1 * H; return [[-0.1, null, ROCK, 1], [-0.02, yt, ROCK, 1], [B + run * 0.4, yf + H * 0.5, ROCK, 0.5], [B + run, yf, ROCKD, 0]]; }
        return [[-0.08, null, WATER, 1], [B * 0.5, yt - H * 0.01, WATER, 1], [B + 0.025, yt - H * 0.07, WATER, 0.93], [B + 0.07, yf, WATER, 0]]; };
      let w2 = 0;
      for (const t of outer) { const p = t.p, n = p.length / 2, sg = area2(p) > 0 ? 1 : -1, tag = new Uint8Array(n), NX = new Float32Array(n), NZ = new Float32Array(n);
        if (!bay && !files.beach.size && !files.cliff.size) break;
        for (let k = 0; k < n; k++) { if (++w2 > 40) { w2 = 0; yield; } const a = (k + n - 1) % n, c = (k + 1) % n; let dx = p[c * 2] - p[a * 2], dz = p[c * 2 + 1] - p[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const nx = NX[k] = sg * dz, nz = NZ[k] = -sg * dx, x = p[k * 2], z = p[k * 2 + 1]; if (!nearShore.has(sk(ci(x), ci(z))) && !(bay && reach(x, z) && !landAt(x, z))) continue;   // (far from every shore, and on land: none of the three)
          const sand = bch(x + nx * 0.2, z + nz * 0.2) || bch(x + nx * 0.5, z + nz * 0.5) || bch(x - nx * 0.05, z - nz * 0.05);
          // rock: a cliff of the data beside it; or (unless env.cliff is 'data') the edge stands high over the real sea: ground about 20 m up or more, the water within 170 m
          const rock = !sand && (cl(x, z) || (env.cliff !== 'data' && bay && reach(x, z) && env.hAt(i, x - nx * 0.04, z - nz * 0.04) > 0.74 && (!landAt(x + nx * 0.5, z + nz * 0.5) || !landAt(x + nx * 1.2, z + nz * 1.2))));
          const sea = !sand && !rock && bay && reach(x, z) && !landAt(x - nx * 0.1, z - nz * 0.1) && !landAt(x + nx * (land.BEV + 0.1), z + nz * (land.BEV + 0.1)) && !onDeck(x - nx * 0.1, z - nz * 0.1) && shoreD2(x - nx * 0.12, z - nz * 0.12) > THIN * THIN * 0.5;
          if (!sand && !rock && !sea) continue;
          tag[k] = sea ? 3 : env.hoodAt(x + nx * 0.27, z + nz * 0.27) >= 0 || env.hoodAt(x + nx * 0.5, z + nz * 0.5) >= 0 ? 0 : sand ? 1 : 2; }
        // (a short gap in a run of rock is rock; a run of sand under three points, of rock under four, is left out)
        for (let k = 0; k < n; k++) if (!tag[k] && tag[(k + n - 1) % n] === 2 && (tag[(k + 1) % n] === 2 || (!tag[(k + 1) % n] && tag[(k + 2) % n] === 2)) && env.hoodAt(p[k * 2] + NX[k] * 0.3, p[k * 2 + 1] + NZ[k] * 0.3) < 0) tag[k] = 2;
        for (const [g, least] of [[1, 3], [2, 4]]) for (let k = 0; k < n; k++) if (tag[k] === g && tag[(k + n - 1) % n] !== g) { let m = 1; while (m < n && tag[(k + m) % n] === g) m++; if (m < least) for (let q = 0; q < m; q++) tag[(k + q) % n] = 0; }
        for (let k = 0; k < n; k++) if (tag[k]) C.n.edge[tag[k]]++;
        const made = new Map(), rowOf = q => { let r = made.get(q); if (r) return r; const g = tag[q], nx = NX[q], nz = NZ[q], x = p[q * 2], z = p[q * 2 + 1], e = g >= 3 ? EPS[WATER] : 0.012, yt = env.hAt(i, x - nx * 0.04, z - nz * 0.04) + e;
          const fd = g === 1 ? B + SR : g === 2 ? B + 0.3 : B + 0.07, fx = x + nx * fd, fz = z + nz * fd, yf = g < 3 && (reach(fx, fz) ? landAt(fx, fz) : true) ? LT + 0.022 : -0.03, R = rowsOf(g, yt, yf), run = R[3][0] + 0.04, sl = Math.hypot(run, yt - yf) || 1, ux = nx * (yt - yf) / sl, uy = run / sl, uz = nz * (yt - yf) / sl;
          r = R.map(([d, y, k2, lw], m) => { const qx = x + nx * d, qz = z + nz * d; return y == null ? v(qx, env.hAt(i, qx, qz) + e, qz, 0, 1, 0, k2, 1) : v(qx, y, qz, m === 1 ? ux * 0.5 : ux, m === 1 ? 0.5 + uy * 0.5 : uy, m === 1 ? uz * 0.5 : uz, k2, lw); }); made.set(q, r); return r; };
        for (let k = 0; k < n; k++) { const c = (k + 1) % n; if (!tag[k] || tag[k] !== tag[c]) continue; const A = rowOf(k), B = rowOf(c), s = sinkAt(p[k * 2], p[k * 2 + 1]); for (let m = 0; m < 3; m++) { tri(s, A[m], A[m + 1], B[m]); tri(s, A[m + 1], B[m + 1], B[m]); } }
      }
    }
    return C;
  }

  // ---- drawing: one mesh; every vertex sent once, the index filled with the always-drawn triangles and the detail of the squares near the view ----
  // alpha: the land's material reads the parks' flag in the colour's alpha (js/map3d.js paintTile): 16-bit colours with one, else plain floats
  function gl(THREE, C, mat, alpha) {
    const { P, N, kind, base, squares, lifts, liftW, n } = C._made, CAP = 48000, CAPT = 120000, FINE_R = 70;   // CAP, CAPT: the most indices of detail drawn in each mesh; FINE_R: the banks and the piers are drawn while the view's radius is no more than this (the camera about 100 off)
    const col = alpha ? new Uint16Array(n * 4) : new Float32Array(n * 3), I = new Uint32Array(base.length + CAP), IT = new Uint32Array(CAPT); I.set(base);
    const baseY = new Float32Array(n); for (let k = 0; k < n; k++) baseY[k] = P[k * 3 + 1];
    const pa = new THREE.BufferAttribute(P, 3), ia = new THREE.BufferAttribute(I, 1), it = new THREE.BufferAttribute(IT, 1), ca = new THREE.BufferAttribute(col, alpha ? 4 : 3, !!alpha), na = new THREE.BufferAttribute(N, 3, true);
    // Two meshes of the same vertices: the land and the flat shapes (mesh; drawn after the blocks, as the old low land was, so what a block hides of it costs nothing), and what
    // lies on the blocks (top; drawn before the blocks, so the block's own ground under a lake is not shaded twice). Sent in three frames (stage): the positions as they join, with
    // a one-vertex normal and colour in their places so the program is the land's from the start; then those two; then the two indices
    const one = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(alpha ? new Uint16Array(4) : new Float32Array(3), alpha ? 4 : 3, !!alpha)); g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; return m; };
    const mesh = one(), top = one(), g = mesh.geometry, gt = top.geometry; top.renderOrder = -1;
    const range = (a, o, c) => { if (a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(o, c); } else a.updateRange = { offset: o, count: c }; a.needsUpdate = true; };
    const byPlace = new Map(); for (const l of lifts) byPlace.set(l[0], l);
    let key = -2, drawn = 0, drawnT = 0, staged = 0, wasBay = true;
    return { mesh, top, stage() { if (staged === 0) for (const q of [g, gt]) { q.setAttribute('normal', na); q.setAttribute('color', ca); } else if (staged === 1) { g.setIndex(ia); gt.setIndex(it); key = -2; } /* (the ranges drawn: set by the next view()) */ return ++staged >= 2; },
      tris: () => ((wasBay ? base.length : 0) + drawn + drawnT) / 3, bytes: P.byteLength + N.byteLength + col.byteLength + I.byteLength + IT.byteLength,
      // the colours: pal[kind] = [r, g, b] (linear); the parks' green only on the land
      paint(pal) { const q = alpha ? 65535 : 1, m = alpha ? 4 : 3; for (let k = 0; k < n; k++) { const c = pal[kind[k]] || pal[0]; col[k * m] = Math.min(q, c[0] * q); col[k * m + 1] = Math.min(q, c[1] * q); col[k * m + 2] = Math.min(q, c[2] * q); if (alpha) col[k * 4 + 3] = kind[k] === LAND ? 65535 : 0; } ca.needsUpdate = true; },
      // place i stands h higher: what lies on it with it
      lift(i, h) { const l = byPlace.get(i); if (!l) return false; for (let k = l[1]; k < l[2]; k++) if (liftW[k]) P[k * 3 + 1] = baseY[k] + h * liftW[k]; range(pa, l[1] * 3, (l[2] - l[1]) * 3); return true; },
      // the detail of the squares within r of (x, z), the nearest first, up to the caps (the nearest squares whole, then none: no square half drawn; the banks and piers only
      // close in); on: none (from afar); bay: the always-drawn triangles too (away from the Bay, on the Strip, they are not drawn). True when the indices were filled again
      view(x, z, r, on, bay) { if (bay !== wasBay) { wasBay = bay; key = -2; } const k = on ? (Math.round(x / (CH / 2)) + 2048) * 16777216 + (Math.round(z / (CH / 2)) + 2048) * 4096 + Math.round(r / 8) : -1; if (k === key) return false; key = k; let m = 0, mt = 0;
        if (on) { const near = []; for (const s of squares) { const d = Math.hypot(s.x - x, s.z - z); if (d < r + CH) near.push([d, s]); } near.sort((a, b) => a[0] - b[0]);
          for (const [, s] of near) { if (mt + s.top.length > CAPT) break; IT.set(s.top, mt); mt += s.top.length; }
          for (const [, s] of near) { if (m + s.idx.length > CAP) break; I.set(s.idx, base.length + m); m += s.idx.length; }
          if (r <= FINE_R) for (const [, s] of near) { if (m + s.fine.length > CAP) break; I.set(s.fine, base.length + m); m += s.fine.length; } }
        if (m) range(ia, base.length, m); if (mt) range(it, 0, mt); drawn = m; drawnT = mt; if (staged >= 2) { g.setDrawRange(bay ? 0 : base.length, bay ? base.length + m : m); gt.setDrawRange(0, mt); } return true; },
      free() { g.dispose(); gt.dispose(); } };
  }

  // the old low land and flat water (land.js): their triangles wholly inside box taken out of a geometry's index; returns how to put them back
  function carve(THREE, geo, box) {
    const ix = geo.index, a = ix.array, p = geo.attributes.position.array, keep = [], ins = k => { const x = p[k * 3], z = p[k * 3 + 2]; return x > box[0] && x < box[2] && z > box[1] && z < box[3]; };
    for (let q = 0; q < a.length; q += 3) if (!(ins(a[q]) && ins(a[q + 1]) && ins(a[q + 2]))) keep.push(a[q], a[q + 1], a[q + 2]);
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); return () => { geo.setIndex(ix); };
  }

  M3D.coast = { make: (data, env) => { const C = make(data, env); return C; }, gl, carve, PAL, CH };
})();
