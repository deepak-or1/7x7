// Seven by Seven, the 3D map: life on the streets, seen only close in. Loaded only when the 3D map is wanted (index.html), after js/map3d/roads.js.
// What stands on a street: parked cars along the kerbs and a few in the lanes, crossings at the corners of the big streets, street trees and palms in
// rows, lamp posts, Market Street's two streetcar tracks with the old streetcars, the cable cars' rails, and in downtown Oakland and on the Las Vegas
// Strip, whose ground paints no streets, the asphalt itself. Everything stands still (the map sleeps at rest) and in the same place on every visit:
// where a thing stands comes from the street's own data, never from the clock.
// The streets: San Francisco's surveyed centrelines (js/map3d/garden-worker.js, read by plan), the big streets drawn as ribbons (js/map3d/roads.js
// streets), the Strip's boulevard (js/map3d/models.js city) and downtown Oakland's grid (OAK below, read off the gaps between the real buildings).
// Two halves, as the fabric has. make(env) decides what stands where: plain numbers by square of the map (a chunk), no THREE in it; gl(THREE, U)
// draws: one instanced mesh a kind (cars, streetcars and buses, lamp posts, palms, and everything flat on the road), filled again as the camera moves.
// ?m3d-street=off: none of it; a: the calm version, fewer cars and trees; b (the default): the full one.
// World frame: x = map x, z = map y (south), y = up; a unit is about 143 m. A street's right: (-tz, tx) for a heading (tx, tz).
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const K = 1 / land.UNIT_M, HV = M3D.hx(), CS = 3, NS = 12, NM = 12, NT = 8;   // a chunk's side; numbers per thing that stands, per flat mark, per tree (as js/map3d/parks.js)
  const MODE = (m => m ? m[1] : 'b')(/[?&]m3d-street=(off|a|b)(?:&|$)/.exec(location.search)), FULL = MODE !== 'a';
  const DEN = FULL ? { park: 0.72, alley: 0.4, lane: 0.30, tree: 0.42 } : { park: 0.42, alley: 0.2, lane: 0.55, tree: 0.24 };   // the share of kerb places taken; the units between two cars in a lane; the share of small streets with trees
  const FADE = [8.5, 12], BED = [26, 40];         // the camera's distances over which a thing (and the asphalt of BED's streets) goes
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix32 = (a, b, c) => { let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // the cars' colours (linear): mostly white, silver, grey and black, as on a real kerb, and a few muted ones
  const PAINT = [[.80, .79, .75], [.80, .79, .75], [.80, .79, .75], [.56, .58, .59], [.56, .58, .59], [.30, .33, .36], [.10, .115, .14], [.10, .115, .14], [.09, .20, .40], [.52, .09, .055], [.52, .09, .055], [.15, .30, .22], [.60, .47, .28], [.20, .42, .52], [.70, .33, .09]];
  const TAXI = [.86, .52, .05], TRAMS = [[.055, .22, .15], [.72, .22, .035], [.055, .22, .15], [.50, .055, .04], [.08, .20, .36]], BUS = [.66, .66, .63], CABLE = [.30, .04, .035];
  // the streets known by name: by a line along them [lon, lat], a street of the data that runs within `tol` of it is it
  const NAMED = [
    { id: 'market', tol: 0.17, pts: [[-122.3947, 37.7946], [-122.4351, 37.7626]] },
    { id: 'cable', tol: 0.1, pts: [[-122.4080, 37.7847], [-122.4105, 37.7965]] },                             // Powell Street
    { id: 'cable', tol: 0.1, pts: [[-122.3966, 37.7936], [-122.4222, 37.7904]] },                             // California Street
    { id: 'cable', tol: 0.1, pts: [[-122.4182, 37.7950], [-122.4204, 37.8056]] },                             // Hyde Street
  ];
  const EMB = [[-122.3880, 37.7815], [-122.3885, 37.7885], [-122.3922, 37.7938], [-122.3965, 37.7985], [-122.4035, 37.8065], [-122.4100, 37.8083]];   // the Embarcadero, for its palms
  // downtown Oakland's grid, read off the straight gaps the real buildings leave (js/map3d/buildings.js): the corner of Broadway and 14th Street, the angle of the
  // numbered streets, then each avenue [across, from, to, half its roadway, big] and each numbered street the same, in map units from that corner
  const OAK = { at: [522.34, 828.07], deg: 26.3,
    av: [[0.06, -3.5, 4.1, 0.074, 1], [0.88, -2.9, 3.9, 0.056, 0], [1.69, -2.9, 3.9, 0.056, 0], [2.49, -2.9, 3.9, 0.056, 0], [3.30, -1.2, 3.9, 0.056, 0], [-0.82, 1.28, 3.9, 0.056, 0], [-1.65, -1.92, 3.9, 0.056, 0], [-2.44, -1.92, 3.9, 0.056, 0]],
    nu: [[0.10, -2.6, 3.42, 0.066, 1], [0.70, -2.6, 3.42, 0.056, 0], [1.28, -2.6, 3.42, 0.056, 0], [1.88, -2.6, 3.42, 0.056, 0], [2.47, -2.6, 3.42, 0.056, 0], [3.08, -2.6, 3.42, 0.056, 0], [3.67, -2.6, 3.42, 0.056, 0], [-0.68, 0.06, 3.42, 0.056, 0], [-1.16, 0.06, 3.42, 0.056, 0], [-1.92, 0.06, 2.6, 0.056, 0], [-2.90, 0.06, 2.6, 0.056, 0]] };
  // Market Street's underground stations are outlines of the building data that lie across the roadway. They are not drawn (nor in the way of what stands on it),
  // but for any listed here, [from x, to x]: blocks that stand in the street. (Montgomery and Embarcadero stations were two, until they were taken out of the buildings)
  const STATIONS = [];
  // San Francisco's road tunnels under a hill, mouth to mouth [lon, lat]: Broadway's and Stockton Street's. The centrelines hold each as a long line without a corner
  // (beside the streets on the hill, which are lines of their own): nothing stands on it between its mouths
  const TUNNELS = [[[-122.4109, 37.7973], [-122.4188, 37.7963]], [[-122.4071, 37.7904], [-122.4077, 37.7931]]], LONG = 2.6;   // LONG: a street longer than this is laid in pieces, each filed in its own square
  const SFH = 0.0605, WALK = 0.022;               // half a San Francisco street's roadway, as the ground paints it (js/map3d/fabric.js); a drawn sidewalk's width
  const WEST = 412;                               // west of here, the Sunset and the Richmond: few street trees, as in life
  const CAR = 4.5 * K, SLOT = 6.3 * K;

  // is a circle on a street of downtown Oakland's grid: what the made-up houses keep off (js/map3d.js road). From the table alone, so the answer is the same before the plan as after
  const OA = OAK.deg * Math.PI / 180, OC = Math.cos(OA), OS = Math.sin(OA);
  const oak = (x, z, r) => { const dx = x - OAK.at[0], dz = z - OAK.at[1]; if (dx * dx + dz * dz > 40) return false; const u = dx * OC + dz * OS, v = dz * OC - dx * OS; for (const [f, a, b, h] of OAK.av) if (Math.abs(u - f) < h + WALK + r && v > a - r && v < b + r) return true; for (const [f, a, b, h] of OAK.nu) if (Math.abs(v - f) < h + WALK + r && u > a - r && u < b + r) return true; return false; };

  // env: { marks(): San Francisco's street paint has been made, so gives can be asked; hood(x, z): the place at a point or -1; hAt(i, x, z): its ground; solid(x, z, r): a real building there; blocked(x, z, r): a landmark's model, a highway,
  // water; streets(): the ribbons of js/map3d/roads.js; gives(x, z, ox, oz): a ribbon's point, its edges at (ox, oz) to its two sides, gives way to the painted ground; strip: the boulevard's points; bytes: the
  // centrelines (Uint8Array), city: their frame }
  function make(env) {
    const proj = land.proj, cells = new Map(), net = { ready: false, full: false, roads: 0, chunk, box: (ix, iz) => { const l = cells.get(ix * 65536 + iz); return l && l.length ? l.box : null; }, beds: [], CS }, key = (x, z) => Math.floor(x / CS) * 65536 + Math.floor(z / CS);
    const named = NAMED.map(n => ({ id: n.id, tol: n.tol, p: n.pts.map(proj) })), emb = EMB.map(proj), tuns = TUNNELS.map(t => t.map(proj));
    const toLine = (P, x, z) => { let best = null, bd = Infinity; for (let i = 1; i < P.length; i++) { const ax = P[i - 1][0], az = P[i - 1][1], dx = P[i][0] - ax, dz = P[i][1] - az, l2 = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; const l = Math.sqrt(l2); best = [d, dx / l, dz / l]; } } return best; };

    // a street: a line of points [x, z] (and heights y, where it is not the ground's), half its roadway, how much of each end is a corner (s0, s1), and what it is
    const road = o => file(line(o));
    function line(o) {
      const n = o.X.length, S = new Float32Array(n); for (let k = 1; k < n; k++) S[k] = S[k - 1] + Math.hypot(o.X[k] - o.X[k - 1], o.Z[k] - o.Z[k - 1]);
      const L = S[n - 1]; if (!(L > 0.04)) return null; const R = Object.assign({ s0: 0, s1: 0, w0: false, w1: false, one: 0, big: false, id: '', Y: null, n, S, L, lift: 0 }, o); R.seed = mix32(Math.round(R.X[0] * 300), Math.round(R.Z[0] * 300), Math.round(R.X[n - 1] * 300) ^ Math.round(R.Z[n - 1] * 77));
      return R;
    }
    // filed by the square its middle is in; the square's box (net.box) holds all that stands on its streets, so what of them reaches past the square is not lost with it
    function file(R) { if (!R) return null; const p = pos(R, R.L / 2), k = key(p[0], p[1]), e = R.half + .06; let l = cells.get(k); if (!l) { cells.set(k, l = []); l.box = [Infinity, Infinity, -Infinity, -Infinity]; }
      const b = l.box; for (let i = 0; i < R.n; i++) { b[0] = Math.min(b[0], R.X[i] - e); b[1] = Math.min(b[1], R.Z[i] - e); b[2] = Math.max(b[2], R.X[i] + e); b[3] = Math.max(b[3], R.Z[i] + e); } l.push(R); net.roads++; return R; }
    // the point at s along a street: [x, z, tx, tz, y]
    function pos(R, s) { const S = R.S; let a = 0, b = R.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const l = S[b] - S[a] || 1, t = clamp((s - S[a]) / l, 0, 1), dx = R.X[b] - R.X[a], dz = R.Z[b] - R.Z[a]; return [R.X[a] + dx * t, R.Z[a] + dz * t, dx / l, dz / l, R.Y ? lerp(R.Y[a], R.Y[b], t) : 0]; }

    // ---- the plan: every street of the map, a slice at a time ----
    let tY = 0; const now = () => performance.now(), late = () => now() - tY > 0.4; function* rest() { yield; tY = now(); }
    // (ready: the Strip and Oakland, their ground painted by nothing else; full: San Francisco too, once env.marks(): its painted streets are known)
    net.plan = (function* () { tY = now(); strip(); yield* rest(); yield* oakland(); net.ready = true; yield; while (!env.marks()) yield; tY = now(); if (env.bytes) yield* survey(env.bytes, env.city); yield* ribbons(); net.full = true; })();

    net.oakland = oakland;   // (asked for again, a generator, when what it is cut by has changed: js/map3d.js stStep)

    // points along lines, each with its line's direction, by square of the map: note files one; beside: is one of them abreast of a point, of a line that runs the same way
    // (or the other), within `tol` across. laid: along the streets something stands on
    const laid = new Map(), nk = (x, z) => Math.floor(x * 4) * 65536 + Math.floor(z * 4);
    function note(M, x, z, dx, dz, w) { const k = nk(x, z), l = M.get(k); if (l) l.push(x, z, dx, dz, w); else M.set(k, [x, z, dx, dz, w]); }
    function beside(M, x, z, dx, dz, tol) { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = M.get(nk(x + a / 4, z + b / 4)); if (l) for (let q = 0; q < l.length; q += 5) { const ox = l[q] - x, oz = l[q + 1] - z; if (Math.abs(ox * dx + oz * dz) < .06 && Math.abs(oz * dx - ox * dz) < tol + l[q + 4] && Math.abs(l[q + 2] * dx + l[q + 3] * dz) > .9) return true; } } return false; }
    const lay = R => { if (R) for (let s = .04; s < R.L; s += .08) { const p = pos(R, s); note(laid, p[0], p[1], p[2], p[3], R.Y ? 0 : R.wide ? R.half : .1); } };

    // San Francisco's centrelines, joined from corner to corner, each end set back clear of the streets it meets; the two roadways of a wide street, side by side, made one
    // (the rules of the road paint, js/map3d/garden-worker.js roadPaint, so what stands on a street agrees with its painted lines)
    function* survey(B, city) {
      const get = i => B[i] | (B[i + 1] << 8), U = city.unit, ids = new Map(), NX = [], NZ = [], adj = [], E = [], seen = new Set();
      const node = (x, z) => { const k = x * 65536 + z; let i = ids.get(k); if (i === undefined) { ids.set(k, i = NX.length); NX.push(city.left + x / U); NZ.push(city.top + z / U); adj.push([]); } return i; };
      for (let i = 0; i + 8 < B.length; i += 9) { const a = node(get(i), get(i + 2)), b = node(get(i + 4), get(i + 6)), k = Math.min(a, b) * 1e6 + Math.max(a, b); if (a === b || seen.has(k)) continue; seen.add(k); adj[a].push(E.length); adj[b].push(E.length); E.push([a, b, B[i + 8]]); if (!(i % 576) && late()) yield* rest(); }
      const used = new Uint8Array(E.length), C = [], at = adj.map(() => []);
      for (let n0 = 0; n0 < adj.length; n0++) { if (!(n0 & 63) && late()) yield* rest(); if (adj[n0].length !== 2) for (const e0 of adj[n0]) { if (used[e0]) continue;
        const P = [n0], S = [0]; let e = e0, n = n0, type = 9; for (;;) { used[e] = 1; type = Math.min(type, E[e][2]); const m = E[e][0] === n ? E[e][1] : E[e][0]; S.push(S[S.length - 1] + Math.hypot(NX[m] - NX[n], NZ[m] - NZ[n])); P.push(m); n = m; if (adj[n].length !== 2 || n === n0) break; e = adj[n][0] === e ? adj[n][1] : adj[n][0]; if (used[e]) break; }
        const c = { P, S, L: S[S.length - 1], type, s: [0, 0], w: [false, false], X: P.map(i => NX[i]), Z: P.map(i => NZ[i]) }; at[n0].push([c, 0]); at[n].push([c, 1]); C.push(c); } }
      const point = (c, t) => { let k = 1; while (k < c.X.length - 1 && c.S[k] < t) k++; const u = clamp((t - c.S[k - 1]) / (c.S[k] - c.S[k - 1] || 1), 0, 1); return [lerp(c.X[k - 1], c.X[k], u), lerp(c.Z[k - 1], c.Z[k], u)]; };
      const head = (c, e) => { const n = e ? c.P.length - 1 : 0, p = point(c, e ? Math.max(0, c.L - .16) : Math.min(c.L, .16)), x = p[0] - c.X[n], z = p[1] - c.Z[n], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }, half = c => SFH + (c.type === 3 ? .012 : c.type === 4 ? .006 : 0);
      for (let q0 = 0; q0 < C.length; q0++) { const c = C[q0]; if (!(q0 & 15) && late()) yield* rest();
        for (let e = 0; e < 2; e++) { const n = e ? c.P[c.P.length - 1] : c.P[0], h = head(c, e), near = [n], off = [0]; let back = 0, busy = c.type <= 4, arms = 0, on = null, cross = false;
          for (let q = 0; q < near.length && q < 6; q++) for (const [o, oe] of at[near[q]]) { if (o === c) continue; const far = oe ? o.P[0] : o.P[o.P.length - 1];
            if (o.L < .1) { if (!near.includes(far)) { near.push(far); off.push(Math.max(0, (NX[far] - NX[n]) * h[0] + (NZ[far] - NZ[n]) * h[1])); } continue; }
            arms++; if (o.type <= 4) busy = true; const d = head(o, oe), cos = d[0] * h[0] + d[1] * h[1], sin = Math.abs(d[0] * h[1] - d[1] * h[0]);
            if (cos < -.9) { if (o.type <= 4 && (!on || o.L < on.L)) on = o; continue; } if (cos > (c.type <= 4 && o.type === c.type ? .7 : q ? .9 : 2)) continue; if (cos < .9 && o.type <= 4) cross = true;
            back = Math.max(back, off[q] + Math.min(.34, (half(o) + half(c) * Math.max(0, cos)) / Math.max(.12, sin))); }
          if (back) back += .012; const past = c.type <= 4 && on && !cross && (c.L < .5 || on.L < .5); if (past) back = 0; c.s[e] = arms ? back : .03; c.w[e] = arms >= 2 && busy && !past; } }
      // the two roadways of a big street: close together one wide street, down the middle between them (from one of the two; the other gives nothing); further apart each its own, one way, the other on its left
      const big = C.filter(c => c.type <= 4 && c.L > .1), cell = new Map(), ck = (x, z) => Math.floor(x) * 4096 + Math.floor(z);
      for (const c of big) { for (let t = .01; t < c.L; t += .03) { const p = point(c, t), k = ck(p[0], p[1]); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([p[0], p[1], c]); } if (late()) yield* rest(); }
      for (const c of big) { if (late()) yield* rest(); const m = Math.max(2, Math.ceil(c.L / .06)), Q = [], O = []; let hit = 0, sgn = 0;
        for (let i = 0; i <= m; i++) { const t = c.L * i / m, p = point(c, t), q = point(c, Math.min(c.L, t + .03)), r = point(c, Math.max(0, t - .03)), l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1, nx = (q[1] - r[1]) / l, nz = (r[0] - q[0]) / l; let off = 0, near = .04;
          for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of cell.get(ck(p[0] + a, p[1] + b)) || []) { if (o[2] === c) continue; const x = o[0] - p[0], z = o[1] - p[1], w = x * nx + z * nz, u = Math.abs(x * nz - z * nx); if (Math.abs(w) < .2 && Math.abs(w) > .015 && u < near) { near = u; off = w; } }
          if (off) { hit++; sgn += off * (nx + nz * .5 > 0 ? 1 : -1); O.push(off); } Q.push([p[0], p[1], nx, nz]); }
        if (hit < (m + 1) * .6) continue; O.sort((a, b) => a - b); const u = O[O.length >> 1]; if (Math.abs(u) > .115) { c.one = u > 0 ? 1 : -1; continue; }   // (u > 0: the other roadway on the left of the line as drawn, so its cars go the way it is drawn)
        if (sgn < 0) { c.skip = true; continue; } c.X = Q.map(q => q[0] + q[2] * u / 2); c.Z = Q.map(q => q[1] + q[3] * u / 2); c.S = Q.map((q, i) => c.L * i / m); c.wide = Math.abs(u) / 2; }
      // where a big street is drawn as a ribbon (js/map3d/roads.js), and does not give way to the painted ground: there what stands on it is the ribbon's (ribbons, below)
      const lines = env.streets ? env.streets().filter(r => !r.trunk) : [], rib = new Map(); yield* rest();
      for (const r of lines) { const e = Math.max(r.hw, .06) + .03; let was = false; for (let i = 0; i < r.X.length; i++) { const g = env.gives(r.X[i], r.Z[i], r.NX[i] * e, r.NZ[i] * e), both = g && was; was = g; if (!i || both) continue;   // (it gives way between two of its points where it does at both: js/map3d.js rdGive)
          const dx = r.X[i] - r.X[i - 1], dz = r.Z[i] - r.Z[i - 1], l = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(l / .08)); if (l) for (let q = 0; q < m; q++) { if (late()) yield* rest(); note(rib, r.X[i - 1] + dx * q / m, r.Z[i - 1] + dz * q / m, dx / l, dz / l, 0); } } }
      // the stretches of a street that are its own, [from, to] along it: not where it is a ribbon's, nor in a tunnel
      const own = c => { const m = Math.max(3, Math.ceil(c.L / .1)), out = [], T = c.L > 2.2 ? tuns : []; let a = -1; for (let i = 0; i <= m; i++) { let ok = i < m; if (ok) { const t = c.L * (i + .5) / m, p = point(c, t), q = point(c, Math.min(c.L, t + .03)), r = point(c, Math.max(0, t - .03)), l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1; ok = !beside(rib, p[0], p[1], (q[0] - r[0]) / l, (q[1] - r[1]) / l, .13) && !T.some(t => toLine(t, p[0], p[1])[0] < .13); }
        if (ok) { if (a < 0) a = i; } else if (a >= 0) { if (i - a === m || (i - a) * c.L / m > .25) out.push([c.L * a / m, c.L * i / m]); a = -1; } } return out; };
      const mk = []; for (const c of C) { if (late()) yield* rest(); if (c.skip || c.L < .1) continue; const p = point(c, c.L / 2), a = [c.X[0], c.Z[0]], b = [c.X[c.X.length - 1], c.Z[c.Z.length - 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (c.L > 1.12 * d && c.L < 2.2) continue;   // (a street that winds, as Lombard's crooked block does: nothing on it)
        const O = own(c); if (!O.length) continue;
        let id = '', dir = d ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [1, 0]; for (const N of named) { const l = toLine(N.p, p[0], p[1]); if (l[0] < N.tol && Math.abs(l[1] * dir[0] + l[2] * dir[1]) > .97) { id = N.id; break; } }
        if (id === 'market') { if (c.type <= 4 && O.reduce((n, o) => n + o[1] - o[0], 0) > c.L / 2) mk.push(c); continue; }
        for (const [f, t] of O) { const n = t - f > LONG ? Math.ceil((t - f) / 2.4) : 1; for (let q = 0; q < n; q++) { const e0 = lerp(f, t, q / n), e1 = lerp(f, t, (q + 1) / n), at0 = e0 < 1e-6, at1 = e1 > c.L - 1e-6; let X = c.X, Z = c.Z;
          if (!at0 || !at1) { X = []; Z = []; const put = p => { X.push(p[0]); Z.push(p[1]); }; put(point(c, e0)); c.S.forEach((v, i) => { if (v > e0 + .002 && v < e1 - .002) put([c.X[i], c.Z[i]]); }); put(point(c, e1)); }
          lay(road({ X, Z, half: half(c) + (c.wide || 0), wide: !!c.wide, big: c.type <= 4, s0: at0 ? c.s[0] : 0, s1: at1 ? c.s[1] : 0, w0: at0 && c.w[0], w1: at1 && c.w[1], one: c.one || 0, id, cls: c.type })); } } }
      market(mk);
    }
    // Market Street: dead straight in life, its roadways' lines not quite, so each block is laid on the one line through them all, and the two tracks run
    // along it from end to end, through the corners
    function market(L) {
      const Q = L.filter(c => c.wide).map(c => { const k = c.X.length >> 1; return [c.X[k], c.Z[k]]; }); if (Q.length < 3) return; let mx = 0, mz = 0, a = 0, b = 0, d = 0; for (const q of Q) { mx += q[0] / Q.length; mz += q[1] / Q.length; } for (const q of Q) { const x = q[0] - mx, z = q[1] - mz; a += x * x; b += x * z; d += z * z; }
      const t = Math.atan2(2 * b, a - d) / 2, ux = Math.cos(t), uz = Math.sin(t), on = (x, z) => (x - mx) * ux + (z - mz) * uz; let lo = Infinity, hi = -Infinity;
      for (const c of L) { const n = c.X.length - 1, p = on(c.X[0], c.Z[0]), q = on(c.X[n], c.Z[n]); lo = Math.min(lo, p, q); hi = Math.max(hi, p, q); lay(road({ X: [mx + ux * p, mx + ux * q], Z: [mz + uz * p, mz + uz * q], half: .099, big: true, s0: c.s[0], s1: c.s[1], w0: c.w[0], w1: c.w[1], id: 'market', cls: c.type })); }
      for (let p = lo; p < hi; p += 1.6) { const q = Math.min(hi, p + 1.6); road({ X: [mx + ux * p, mx + ux * q], Z: [mz + uz * p, mz + uz * q], half: .099, id: 'rail' }); }
    }
    // the big streets drawn as ribbons, and the highways that are streets (js/map3d/roads.js streets): their own heights; in pieces, so each stands in its own square
    function* ribbons() {
      const heads = env.streets ? env.streets() : []; yield* rest();
      for (const r of heads) { if (late()) yield* rest(); const X = [], Z = [], Y = [], sp = r.trunk ? .5 : .1; for (let i = 0; i < r.X.length; i++) { if (i) { const l = Math.hypot(r.X[i] - r.X[i - 1], r.Z[i] - r.Z[i - 1]), m = Math.ceil(l / sp); for (let q = 1; q < m; q++) { X.push(lerp(r.X[i - 1], r.X[i], q / m)); Z.push(lerp(r.Z[i - 1], r.Z[i], q / m)); Y.push(lerp(r.Y[i - 1], r.Y[i], q / m)); } } X.push(r.X[i]); Z.push(r.Z[i]); Y.push(r.Y[i]); }
        // (the other roadway: one going the other way within .7 of the middle of it)
        const m = X.length >> 1, mx = X[m], mz = Z[m], hx = X[X.length - 1] - X[0], hz = Z[Z.length - 1] - Z[0], hl = Math.hypot(hx, hz) || 1; let one = 0; for (const o of heads) { if (o === r) continue; for (let i = 1; i < o.X.length && !one; i++) { const ax = o.X[i - 1], az = o.Z[i - 1], dx = o.X[i] - ax, dz = o.Z[i] - az, l = Math.hypot(dx, dz) || 1, t = clamp(((mx - ax) * dx + (mz - az) * dz) / (l * l), 0, 1), d = Math.hypot(ax + dx * t - mx, az + dz * t - mz); if (d < .7 && d > .03 && (dx * hx + dz * hz) / l / hl < -.8) one = 1; } if (one) break; }
        // (laid where no street of the survey is, and no ribbon before it on the same line, as where a road's two ways are both drawn down its middle)
        const free = new Uint8Array(X.length), done = []; for (let i = 0; i + 1 < X.length; i++) { if (late()) yield* rest(); const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], l = Math.hypot(dx, dz); free[i] = l && (r.trunk || !beside(laid, (X[i] + X[i + 1]) / 2, (Z[i] + Z[i + 1]) / 2, dx / l, dz / l, .03)) ? 1 : 0; }
        for (let i = 0; i + 1 < X.length;) { if (!free[i]) { i++; continue; } let j = i, l = 0; while (j < X.length - 1 && free[j] && (l < 1.6 || !j)) { l += Math.hypot(X[j + 1] - X[j], Z[j + 1] - Z[j]); j++; } if (l > .25 || r.trunk) { const p = [(X[i] + X[j]) / 2, (Z[i] + Z[j]) / 2], e = toLine(emb, p[0], p[1]);
          done.push(road({ X: X.slice(i, j + 1), Z: Z.slice(i, j + 1), Y: Y.slice(i, j + 1), half: r.hw, big: true, one, lanes: r.lanes, id: r.trunk ? 'trunk' : e[0] < .45 ? 'emb' : 'rib', lift: .0015 })); } i = j; }
        if (!r.trunk) done.forEach(lay); }
    }
    // the Las Vegas Strip: the boulevard js/map3d/models.js draws, .28 wide, its top .035 over the ground at each of its points
    function strip() {
      const P = env.strip || []; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ya = env.ground(a[0], a[1]) + .035, yb = env.ground(b[0], b[1]) + .035, h = env.hood(a[0], a[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 2.4)); if (h < 0) continue;
        for (let q = 0; q < m; q++) { const t0 = q / m, t1 = (q + 1) / m, x0 = lerp(a[0], b[0], t0), z0 = lerp(a[1], b[1], t0), x1 = lerp(a[0], b[0], t1), z1 = lerp(a[1], b[1], t1), y0 = lerp(ya, yb, t0), y1 = lerp(ya, yb, t1);
          road({ X: [x0, x1], Z: [z0, z1], Y: [y0, y1], half: .138, big: true, id: 'strip', lift: .001 }); net.beds.push(x0, y0 + .0008, z0, 4, x1, y1 + .0008, z1, h, .1405, .138, 0, 0); } }
    }
    // downtown Oakland: the grid's blocks, each its own bed of asphalt between two sidewalks with the corners plain, cut where a building stands in the way. Laid whole at its
    // end, in place of what was laid before: run again when the parks, the coast or the roads it is cut by have come (js/map3d.js stStep), it ends the same in whatever order they do
    function* oakland() {
      tY = now(); const B = [], L = [], W = (u, v) => [OAK.at[0] + u * OC - v * OS, OAK.at[1] + u * OS + v * OC];
      const free = (x, z, r) => env.hood(x, z) >= 0 && !env.solid(x, z, r) && !env.blocked(x, z, r), bed = (p, q, type, w, half, lanes, s0) => { const h = env.hood((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); if (h < 0) return; B.push(p[0], env.hAt(h, p[0], p[1]) + .0012, p[1], type, q[0], env.hAt(h, q[0], q[1]) + .0012, q[1], h, w, half, lanes, s0); };
      const run = function* (G, N, at) { for (const [f, e0, e1, half, big] of G) { const cuts = N.filter(o => o[0] > e0 - .02 && o[0] < e1 + .02 && f > o[1] - .02 && f < o[2] + .02).sort((p, q) => p[0] - q[0]);
        for (let i = 0; i + 1 < cuts.length; i++) { const A = cuts[i], B2 = cuts[i + 1], t0 = A[0] + A[3], t1 = B2[0] - B2[3], n = Math.max(1, Math.round((t1 - t0) / .12)); let g = -1;
          for (let q = 0; q <= n; q++) { if (late()) yield* rest(); const u0 = lerp(t0, t1, q / n), u1 = lerp(t0, t1, (q + 1) / n), m = at(f, (u0 + u1) / 2), ok = q < n && free(m[0], m[1], half * .8);
            if (ok) { if (g < 0) g = q; bed(at(f, u0), at(f, u1), 3, half + WALK, half, big ? 2 : 1, u0); }
            else if (g >= 0) { const v0 = lerp(t0, t1, g / n), v1 = lerp(t0, t1, q / n), p = at(f, v0), r = at(f, v1); if (v1 - v0 > .2) L.push(line({ X: [p[0], r[0]], Z: [p[1], r[1]], half, big: !!big, id: 'oak', s0: g ? 0 : .01, s1: q < n ? 0 : .01, w0: !g, w1: q === n, lift: .0012 })); g = -1; } } } } };
      if (env.hood(OAK.at[0], OAK.at[1]) >= 0) { yield* run(OAK.av, OAK.nu, (f, t) => W(f, t)); yield* run(OAK.nu, OAK.av, (f, t) => W(t, f));
        for (const A of OAK.av) for (const N of OAK.nu) { if (late()) yield* rest(); if (N[0] < A[1] - .02 || N[0] > A[2] + .02 || A[0] < N[1] - .02 || A[0] > N[2] + .02) continue; const m = W(A[0], N[0]); if (free(m[0], m[1], .03)) bed(W(A[0], N[0] - N[3]), W(A[0], N[0] + N[3]), 6, A[3], A[3], 0, 0); } }
      yield* rest(); for (const l of cells.values()) for (let q = l.length - 1; q >= 0; q--) if (l[q].id === 'oak') { l.splice(q, 1); net.roads--; } L.forEach(file); net.beds = net.beds.filter((v, i, A) => A[i - i % NM + 3] === 4).concat(B);
    }

    // ---- one chunk: what stands on its streets, a street a slice ----
    function* chunk(ix, iz) {
      const out = { car: [], tram: [], lamp: [], palm: [], mark: [], tree: [], glow: [], pool: [] };
      tY = now(); for (const R of cells.get(ix * 65536 + iz) || []) { yield* fill(R, out); yield* rest(); }
      // (the cars that stay furthest first: those far from the camera are left out from the end)
      const rows = []; for (let q = 0; q < out.car.length; q += NS) rows.push(out.car.slice(q, q + NS)); const rk = r => { const f = r[11] - Math.floor(r[11]); return f >= .5 ? f - .5 : f; }; rows.sort((a, b) => rk(b) - rk(a));
      const c = { ix, iz, rank: Float32Array.from(rows, r => rk(r) / .45), n: 0 }; c.car = new Float32Array(out.car.length); rows.forEach((r, i) => c.car.set(r, i * NS)); for (const k of ['tram', 'lamp', 'palm', 'mark', 'tree', 'glow', 'pool']) c[k] = Float32Array.from(out[k]); c.n = rows.length; return c;
    }
    const pick = (l, r) => l[Math.min(l.length - 1, Math.floor(r * l.length))];
    function* fill(R, out) {
      const r = rng(R.seed), a = R.s0 + (R.w0 ? .034 : .01), b = R.L - R.s1 - (R.w1 ? .034 : .01), h = R.half, mk = R.id === 'market', strip = R.id === 'strip', street = !R.id || R.id === 'oak' || R.id === 'cable';
      const rib = !!R.Y && !strip, p0 = pos(R, 0), pm = pos(R, R.L / 2), p1 = pos(R, R.L), hs = [p0, pm, p1].map(p => env.hood(p[0], p[1])), same = hs[0] === hs[1] && hs[1] === hs[2] ? hs[0] : -2;
      const built = (x, z, rad, l) => (mk || R.id === 'rail') && Math.abs(l) <= h ? STATIONS.some(q => x > q[0] - rad && x < q[1] + rad) : env.solid(x, z, rad);
      // the ground at a point off the street's line (l to its right): [x, y, z, tx, tz, place], or null where nothing may stand
      const spot = (s, l, rad, any) => { const p = pos(R, s), x = p[0] - p[3] * l, z = p[1] + p[2] * l; let i = same; if (i === -2 || Math.abs(l) > h + .03) i = env.hood(x, z); if (i < 0) return null; if (!any && (built(x, z, rad, l) || env.blocked(x, z, rad, R.id === 'trunk'))) return null; const on = R.Y && Math.abs(l) <= h + .002; return [x, (on ? p[4] : env.hAt(i, x, z)) + (on || !R.Y ? R.lift : 0), z, p[2], p[3], i]; };
      const slope = (s, l, q, d) => { const e = .014; if (R.Y) { const m = pos(R, Math.min(R.L, s + e)), n = pos(R, Math.max(0, s - e)); return [(m[4] - n[4]) / (2 * e), 0]; } const g = (dx, dz) => env.hAt(q[5], q[0] + dx, q[2] + dz); return [(g(q[3] * e, q[4] * e) - g(-q[3] * e, -q[4] * e)) / (2 * e), (g(-q[4] * .006, q[3] * .006) - g(q[4] * .006, -q[3] * .006)) / .012]; };
      // a thing on the road at s, l, heading along the street (d 1) or against it (-1): on (its lights by night), rank (0 to 1: how far off it is still drawn), its size along and up
      const put = (list, s, l, d, c, on, rank, k, ky, rad) => { const q = spot(s, l, rad); if (!q) return false; const g = slope(s, l, q); if (Math.abs(g[0]) > .4 || Math.abs(g[1]) > .3) return false; const jit = list === out.car && !on ? (r() - .5) * .05 : 0; list.push(q[0], q[1], q[2], Math.atan2(q[4] * d, q[3] * d) + jit, g[0] * d, g[1] * d, rib ? -k : k, ky, c[0], c[1], c[2], q[5] + (on ? .5 : 0) + rank * .449); return true; };
      const car = (s, l, d, on) => { const t = r(), k = .94 + r() * .1, c = on && t < .1 && !strip ? TAXI : pick(PAINT, r()), van = r(); return put(out.car, s, l, d, c, on, r(), van > .9 ? k * 1.1 : k, van > .9 ? 1.42 : van > .6 ? 1.17 : 1, .007); };
      const mark = (q, w, type, half, x, s0) => out.mark.push(q[0][0], q[0][1] + .0012, q[0][2], type, q[1][0], q[1][1] + .0012, q[1][2], q[0][5], w, half || 0, x || 0, s0 || 0);

      // the crossings at its two ends: pale bars from kerb to kerb
      if (R.big || R.id === 'oak' || h > .06) for (const [w, s] of [[R.w0, R.s0 + .014], [R.w1, R.L - R.s1 - .014]]) if (w && R.L > R.s0 + R.s1 + .12) { const p = spot(s, -h + .006, 0, true), q = spot(s, h - .006, 0, true); if (p && q && p[5] === q[5] && !built((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, .01, 0) && !env.blocked((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, .02)) mark([p, q], .0105, 1); }
      // the tracks: the streetcars' on Market Street, the cable cars' on their streets, down the middle, through the corners
      if (R.id === 'rail' || R.id === 'cable') { const mk = R.id === 'rail', off = mk ? .0215 : .0125, m = Math.max(1, Math.ceil(R.L / .16)); for (let i = 0; i < m; i++) for (const sd of [-1, 1]) { if (late()) yield* rest(); const p = spot(R.L * i / m, off * sd, 0, true), q = spot(R.L * (i + 1) / m, off * sd, 0, true), c = pos(R, R.L * (i + .5) / m); if (p && q && p[5] === q[5] && !built(c[0], c[1], .004, 0)) mark([p, q], mk ? .0125 : .0095, 2, mk ? .0056 : .0044, mk ? 0 : 1); } }
      // a ribbon's own asphalt and lane lines: the ribbon itself is one plain colour that no shadow falls on
      if (rib && R.id !== 'trunk') { const m = Math.max(1, Math.ceil(R.L / .2)); for (let i = 0; i < m; i++) { if (late()) yield* rest(); const s0 = R.L * i / m, p = spot(s0, 0, 0, true), q = spot(R.L * (i + 1) / m, 0, 0, true); if (p && q) mark([p, q], h + .0015, 8, h, R.one ? 1 : 2, s0); } }
      if (b - a < .06 || R.id === 'rail') return;
      if (mk) { // Market Street: old streetcars at their stops, a boarding island beside each, buses and a few taxis; no parked cars, as in life
        const k = R.seed % 4; if (b - a > .45 && k < (FULL ? 3 : 2)) { const d = k & 1 ? 1 : -1, s = d > 0 ? b - .075 : a + .075; if (put(out.tram, s, .0215 * d, d, TRAMS[(R.seed >>> 4) % TRAMS.length], true, 1, 1, 1, .012)) { const e = spot(s - .06, .0405 * d, 0, true), f = spot(s + .06, .0405 * d, 0, true); if (e && f) mark([e, f], .0055, 5); } }
        if (b - a > .4) for (const d of [-1, 1]) if (r() < .5) put(out.tram, lerp(a + .08, b - .08, r()), (h - .017) * d, d, BUS, true, 1, .9, .98, .012);
        for (const d of [-1, 1]) for (const l of [.0215, h - .036]) for (let s = a + r() * .5; s < b; s += .16 + r() * .75) { car(s, l * d, d, true); if (late()) yield* rest(); }
      } else if (R.id === 'cable' && b - a > .3 && R.seed % 5 < 2) { const d = R.seed & 8 ? 1 : -1; put(out.tram, lerp(a + .05, b - .05, r()), .0125 * d, d, CABLE, true, 1, .62, .86, .01); }
      // the cars in the lanes: on the right side of the street; both ways, or one on a roadway of its own
      if (!mk) { const lanes = [];   // [from the middle, heading]
        if (strip) for (const d of [-1, 1]) for (const l of [.029, .054, .078, .102, .125]) lanes.push([l * d, d]);
        else if (R.lanes) { const n = R.lanes, w = 2 * (h - .0125) / n; for (let q = 0; q < n; q++) { const l = -(h - .0125) + (q + .5) * w; if (R.one) lanes.push([l, 1]); else if (n > 1) lanes.push([l, l > 0 ? 1 : -1]); } }
        else if (R.one) lanes.push([-.012 * R.one, R.one], [.02 * R.one, R.one]); else if (R.big) for (const d of [-1, 1]) { lanes.push([.017 * d, d]); if (h > .064) lanes.push([(h > .085 ? .058 : .041) * d, d]); } else lanes.push([.02, 1], [-.02, -1]);
        const gap = (strip ? .16 : R.big ? DEN.lane : DEN.lane * 4.5) * (R.id === 'trunk' ? 1.15 : 1); for (const [l, d] of lanes) for (let s = a + r() * gap * 1.6; s < b; s += .055 + gap * (.25 + 1.5 * r())) { car(s, l, d, true); if (late()) yield* rest(); } }
      // the parked cars, bumper to bumper with gaps, both kerbs (one roadway of two: the outer one); none by a corner, on the highways, the ribbons or the Strip
      if (street) { const quiet = !R.big && R.L < .55, p = quiet ? DEN.alley : DEN.park * (.82 + .3 * r()); for (const sd of [-1, 1]) { if (R.one && sd !== R.one) continue; let run = 0; for (let s = a + .03; s < b - .02; s += SLOT * (.97 + .1 * r())) { if (late()) yield* rest(); if (run-- > 0) continue; if (r() > p) { if (r() < .3) run = 1 + Math.floor(r() * 2); continue; } car(s, (h - .0085) * sd, sd > 0 ? 1 : -1, false); } } }
      // the lamp posts: on alternate sides, facing the street; both sides on Market Street and the Strip
      { const step = mk || strip ? .2 : R.big ? .22 : .36, both = mk || strip; let sd = R.seed & 1 ? 1 : -1; for (let s = a + step * .35; s < b; s += step) for (const e of both ? [-1, 1] : [sd = -sd]) { if (late()) yield* rest(); if (R.one && !both && R.Y && e < 0) continue; const l = e * (h + (strip ? -.0035 : .008)), q = spot(s, l, .004); if (!q) continue;
        const yaw = Math.atan2(q[3] * -e, -q[4] * -e), k = R.big ? 1 : .8; out.lamp.push(q[0], q[1], q[2], yaw, 0, 0, rib ? -k : k, k, .10, .13, .14, q[5] + .5 + (R.big ? .449 : .25)); const g = pos(R, s), x = q[0] + Math.cos(yaw) * 1.9 * K * k, z = q[2] + Math.sin(yaw) * 1.9 * K * k; out.glow.push(x, q[1], z, 8.1 * K * HV * k, q[5], R.big ? 1 : .7, R.big ? 1 : .25 / .449, 0); const w = .052 * k, u = q[3] * w, v = q[4] * w, i = q[5], gy = (X, Z, e) => strip ? q[1] : rib ? Math.max(env.hAt(i, X, Z), pos(R, s + e)[4] + R.lift) : env.hAt(i, X, Z) + R.lift; out.pool.push(x - u, gy(x - u, z - v, -w) + .0016, z - v, 7, x + u, gy(x + u, z + v, w) + .0016, z + v, i, w, 0, rib ? 1 : 0, -w); } }
      // the trees: Market Street's planes, both sides; the palms down the middle of the Embarcadero and the Strip; a share of the small streets, one kind of row to a street
      const tree = (s, l, w) => { const q = spot(s, l, .016); if (!q) return; let t = r(); for (let i = 0; i < 9 && (t * .999 * 77.31) % 1 < .21; i++) t = r(); out.tree.push(q[0], q[1], q[2], w, 1.95, q[5], t, 0); }, palm = (s, l, k) => { const q = spot(s, l, .004); if (q) out.palm.push(q[0], q[1], q[2], r() * 6.28, 0, 0, k, k * (.9 + .25 * r()), .1, .1, .1, q[5] + .449); };
      if (mk) { for (const sd of [-1, 1]) for (let s = a + .05; s < b; s += .085 + .02 * r()) { if (r() < (FULL ? .85 : .5)) tree(s, (h + .021) * sd, .035 + .009 * r()); if (late()) yield* rest(); } }
      else if (R.id === 'emb') for (let s = a; s < b; s += .085) { palm(s, -(h + .026), 1.05); if (late()) yield* rest(); }
      else if (strip) { for (let s = a; s < b; s += .1) { palm(s, 0, 1.1); if (late()) yield* rest(); } for (const sd of [-1, 1]) for (let s = a + .07; s < b; s += .2) for (const e of [.0667, .1333]) { if (s + e < b) palm(s + e, (h - .0035) * sd, .95); if (late()) yield* rest(); } }   // (at the boulevard's edge, on it, two between each two lamps: beside it the ground is .035 lower)
      else if (street && b - a > .3 && r() < DEN.tree * (R.big ? .8 : 1) * (R.id !== 'oak' && pm[0] < WEST ? .4 : 1)) for (const sd of [-1, 1]) { if (R.one && sd !== R.one) continue; const st = .1 + .05 * r(); for (let s = a + .06; s < b - .03; s += st * (.85 + .3 * r())) { if (r() < .8) tree(s, (h + .0155) * sd, .026 + .011 * r()); if (late()) yield* rest(); } }
    }
    return net;
  }

  // ---- drawing ----
  // the shapes, in metres, x ahead, z to the right, each vertex with the part it is (the shader's colours): 0 the body's paint, 1 glass, 2 tyres and shade, 3 headlamps,
  // 4 tail lamps, 5 the trim, 6 the dark under a car, 7 a post, 8 a lamp's glass, 9 a palm's trunk, 10 its leaves
  function shape(THREE, fn) {
    const P = [], N = [], T = [], quad = (t, a, b, c, d, n) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...m) || 1; m = m.map(q => q / l); const f = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0; if (f) m = m.map(q => -q); for (const q of f ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) { P.push(...q); N.push(...m); T.push(t); } };
    // a box (or a tapered one: the top's own x and half width), its top and its two ends if asked
    const box = (t, x0, x1, z, y0, y1, o = {}) => { const X0 = o.X0 != null ? o.X0 : x0, X1 = o.X1 != null ? o.X1 : x1, Z = o.Z != null ? o.Z : z, c = o.cz || 0; for (const s of [-1, 1]) quad(t, [x0, y0, c + z * s], [x1, y0, c + z * s], [X1, y1, c + Z * s], [X0, y1, c + Z * s], [0, 0, s]); if (o.ends !== false) { quad(t, [x1, y0, c - z], [x1, y0, c + z], [X1, y1, c + Z], [X1, y1, c - Z], [1, 0, 0]); quad(t, [x0, y0, c - z], [x0, y0, c + z], [X0, y1, c + Z], [X0, y1, c - Z], [-1, 0, 0]); } if (o.top != null) quad(o.top, [X0, y1, c - Z], [X1, y1, c - Z], [X1, y1, c + Z], [X0, y1, c + Z], [0, 1, 0]); };
    fn(box, quad); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(T, 1)); return g;
  }
  const SHAPES = {
    car: (box, quad) => { quad(6, [-2.42, .03, -1.08], [2.42, .03, -1.08], [2.42, .03, 1.08], [-2.42, .03, 1.08], [0, 1, 0]); box(2, -2.0, 2.0, .84, 0, .4); box(0, -2.25, 2.25, .9, .34, .92, { X0: -2.2, X1: 2.1, Z: .86, top: 0 }); box(1, -1.85, .95, .8, .92, 1.45, { X0: -1.35, X1: .2, Z: .66, top: 0 });
      for (const s of [-1, 1]) { quad(3, [2.26, .56, s * .84], [2.26, .56, s * .46], [2.2, .76, s * .46], [2.2, .76, s * .84], [1, 0, 0]); quad(4, [-2.27, .6, s * .84], [-2.27, .6, s * .5], [-2.23, .8, s * .5], [-2.23, .8, s * .84], [-1, 0, 0]); } },
    tram: (box, quad) => { quad(6, [-7.2, .03, -1.5], [7.2, .03, -1.5], [7.2, .03, 1.5], [-7.2, .03, 1.5], [0, 1, 0]); box(2, -5.6, 5.6, 1.1, 0, .5); box(0, -7, 7, 1.3, .4, 1.45, { ends: false }); box(5, -7, 7, 1.31, 1.45, 1.7, { ends: false }); box(5, -7, 7, 1.3, 2.5, 2.9, { ends: false });
      for (const s of [-1, 1]) { quad(5, [-7, 1.7, s * 1.29], [7, 1.7, s * 1.29], [7, 2.5, s * 1.29], [-7, 2.5, s * 1.29], [0, 0, s]); for (let i = 0; i < 8; i++) { const x = -6.55 + i * 1.66; quad(1, [x, 1.76, s * 1.33], [x + 1.28, 1.76, s * 1.33], [x + 1.28, 2.48, s * 1.33], [x, 2.48, s * 1.33], [0, 0, s]); }
        // (the ends: a rounded nose of two faces, a windscreen, a lamp)
        for (const z of [-1, 1]) { quad(0, [s * 7, .4, z * 1.3], [s * 7.45, .4, 0], [s * 7.45, 1.7, 0], [s * 7, 1.7, z * 1.3], [s, 0, z * .3]); quad(1, [s * 7, 1.7, z * 1.3], [s * 7.45, 1.7, 0], [s * 7.38, 2.55, 0], [s * 7, 2.55, z * 1.3], [s, 0, z * .3]); quad(5, [s * 7, 2.55, z * 1.3], [s * 7.38, 2.55, 0], [s * 7.1, 2.95, 0], [s * 6.8, 2.95, z * 1.2], [s, .4, z * .3]); } quad(s > 0 ? 3 : 4, [s * 7.5, .95, -.22], [s * 7.5, .95, .22], [s * 7.5, 1.35, .22], [s * 7.5, 1.35, -.22], [s, 0, 0]); }
      box(0, -7, 7, 1.3, 2.9, 3.12, { X0: -6.7, X1: 6.7, Z: .95, top: 0 }); box(1, -4.6, 4.6, .55, 3.12, 3.38, { top: 5 }); box(2, -6.6, -1.2, .05, 3.4, 3.5, { top: 2 }); },
    lamp: (box, quad) => { box(7, -.3, .3, .3, 0, .9, { X0: -.18, X1: .18, Z: .18 }); box(7, -.17, .17, .17, .9, 8.3, { X0: -.12, X1: .12, Z: .12 }); box(7, -.1, 1.75, .09, 8.12, 8.32, { top: 7 }); box(8, 1.25, 2.35, .3, 7.86, 8.12, { top: 7 }); quad(8, [1.25, 7.86, -.3], [2.35, 7.86, -.3], [2.35, 7.86, .3], [1.25, 7.86, .3], [0, -1, 0]); },
    palm: (box, quad) => { box(9, -.34, .34, .34, 0, 8.2, { X0: -.2, X1: .2, Z: .2 }); for (let i = 0; i < 9; i++) { const a = i * 2.399, c = Math.cos(a), s = Math.sin(a), up = i % 3 === 0 ? .9 : i % 3 === 1 ? .35 : -.25, p = (d, y, w) => [d * c - w * s, y, d * s + w * c], y0 = 8.15; quad(10, p(.1, y0, -.2), p(1.9, y0 + .75 + up * .6, -.52), p(1.9, y0 + .75 + up * .6, .52), p(.1, y0, .2), [0, 1, 0]); quad(10, p(1.9, y0 + .75 + up * .6, -.52), p(3.5, y0 - .5 + up, -.12), p(3.5, y0 - .5 + up, .12), p(1.9, y0 + .75 + up * .6, .52), [0, 1, 0]); } },
  };
  const CAPS = { car: 3200, tram: 90, lamp: 900, palm: 700, mark: 5200, tree: 1100, glow: 900 };
  // U: { uPlace, uTexW (the places' lift: js/map3d.js placeTex), uStK (how far all of it stands, 0 to 1), uStB (how far the asphalt of BED's streets is there) }
  function gl(THREE, U) {
    const f1 = v => v.toFixed(5), HEAD = `
uniform sampler2D uPlace; uniform float uTexW; uniform float uStK; uniform float uStB;
float stLift(float h) { return h < 0.0 ? 0.0 : texture2D(uPlace, vec2((floor(h) + 0.5) / uTexW, 0.25)).a; }
`;
    const PLACE = `
  vec3 stO = aA.xyz; stO.y += stLift(aC.w); float stF = fract(aC.w), stOn = step(0.5, stF), stR = clamp((stF - 0.5 * stOn) / 0.449, 0.0, 1.0);
  float stD = length((modelViewMatrix * vec4(stO, 1.0)).xyz), stE = mix(${f1(FADE[0] * .72)}, ${f1(FADE[1])}, stR), stG = uStK * (1.0 - smoothstep(stE - 0.7, stE, stD));
  vec3 fw = vec3(cos(aA.w), 0.0, sin(aA.w)), rt = vec3(-fw.z, 0.0, fw.x); fw = normalize(fw + vec3(0.0, aB.x, 0.0)); rt = normalize(rt + vec3(0.0, aB.y, 0.0)); vec3 up = normalize(cross(rt, fw));
`, POS = `vec3 transformed = stO + (fw * position.x * abs(aB.z) + rt * position.z * abs(aB.z) + up * position.y * aB.w * ${f1(HV)}) * ${f1(K)} * stG;`;
    const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .62, side: THREE.DoubleSide }); mat.defines = Object.assign({}, mat.defines, { PAINT_BUILDING: 1 });
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), ATT = 'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute float aPart;\n';
    mat.customProgramCacheKey = () => 'm3d-street'; depth.customProgramCacheKey = () => 'm3d-street-d';
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ATT + HEAD + 'varying vec3 vStC; varying vec3 vStE;').replace('#include <beginnormal_vertex>', PLACE + `
  vec3 objectNormal = normalize(fw * normal.x + rt * normal.z + up * normal.y); float nt = m3dS.x; vec3 bc = aC.rgb; vStE = vec3(0.0);
  float pale = step(0.5, min(bc.r, min(bc.g, bc.b))), p = floor(aPart + 0.5);
  if (p < 0.5) vStC = bc; else if (p < 1.5) { vStC = vec3(0.055, 0.105, 0.15); vStE = vec3(1.0, 0.70, 0.36) * 0.55 * nt * step(9.0, abs(position.x) + 9.0 * step(1.6, position.y)); }
  else if (p < 2.5) vStC = vec3(0.022, 0.025, 0.032); else if (p < 3.5) { vStC = vec3(0.80, 0.78, 0.68); vStE = vec3(1.0, 0.86, 0.58) * 1.5 * nt * stOn; }
  else if (p < 4.5) { vStC = vec3(0.42, 0.03, 0.02); vStE = vec3(1.0, 0.07, 0.03) * 0.9 * nt * stOn; } else if (p < 5.5) vStC = mix(vec3(0.72, 0.64, 0.45), vec3(0.50, 0.06, 0.05), pale * step(position.y, 2.0));
  else if (p < 6.5) vStC = vec3(0.075, 0.095, 0.115); else if (p < 7.5) vStC = bc; else if (p < 8.5) { vStC = vec3(0.80, 0.76, 0.64); vStE = vec3(1.0, 0.66, 0.30) * 1.7 * nt; }
  else if (p < 9.5) vStC = vec3(0.24, 0.165, 0.105); else vStC = mix(vec3(0.045, 0.135, 0.05), vec3(0.20, 0.30, 0.07), smoothstep(7.4, 9.6, position.y));
  vStC *= mix(vec3(1.0), vec3(0.42, 0.46, 0.68), nt);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace('#include <begin_vertex>', POS).replace('#include <project_vertex>', '#include <project_vertex>\nif (aB.z < 0.0) { vec4 u2 = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, 0.0605, 0.0), 1.0); gl_Position.z = u2.z / u2.w * gl_Position.w; }');   // (on a ribbon: tested as from as far above it as the ribbon itself is, js/map3d.js rdFarMat, which would cover it)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStC; varying vec3 vStE;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vStC;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vStE;'); };
    depth.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ATT + HEAD).replace('#include <begin_vertex>', PLACE.replace(/float stD = .*?stE = /, 'float stD = distance(stO, uStCam), stE = ') + POS).replace(HEAD, HEAD + 'uniform vec3 uStCam;\n'); };   // (the light's camera draws the shadows: how far a thing is from the eye comes from uStCam)

    // everything flat on the road: a quad from one point to another, half its width, and the kind of mark it is: 1 a crossing's bars, 2 a track, 3 a street's asphalt between
    // two sidewalks, 4 the Strip's boulevard, 5 a boarding island, 6 plain asphalt, 7 the pool of light under a lamp, 8 a ribbon's asphalt. Each line is averaged over the ground a pixel covers, as the streets' own paint is
    const flat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .95, transparent: true, depthWrite: false }); flat.defines = Object.assign({}, flat.defines, { PAINT_TERRAIN: 1 }); flat.customProgramCacheKey = () => 'm3d-street-flat';
    flat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA; attribute vec4 aB; attribute vec4 aC;\nvarying vec4 vM; varying vec3 vN2;\n' + HEAD).replace('#include <beginnormal_vertex>', `
  vec3 stA = aA.xyz, stB = aB.xyz, dr = stB - stA; float ln = max(length(dr.xz), 1e-5); vec3 sd = vec3(-dr.z, 0.0, dr.x) / ln, objectNormal = normalize(cross(sd, dr / ln));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace('#include <begin_vertex>', `
  vec3 transformed = mix(stA, stB, position.x) + sd * position.z * aC.x; transformed.y += stLift(aB.w);
  float stD = length((modelViewMatrix * vec4(transformed, 1.0)).xyz), bed = step(2.5, aA.w) * step(aA.w, 4.5) + step(5.5, aA.w) * step(aA.w, 6.5);
  vM = vec4(position.z * aC.x, position.x * ln + aC.w, aA.w, mix(uStK * (1.0 - smoothstep(${f1(FADE[0])}, ${f1(FADE[1])}, stD)), uStB * (1.0 - smoothstep(${f1(BED[0])}, ${f1(BED[1])}, stD)), bed)); vN2 = vec3(aC.y, aC.z, aC.x);
`).replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 u2 = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, aA.w > 7.5 || (aA.w > 6.5 && aC.z > 0.5) ? 0.061 : 0.002, 0.0), 1.0); gl_Position.z = u2.z / u2.w * gl_Position.w; }');   // (tested as from a little above the ground, so the ground's own triangles never cut it; a ribbon's asphalt, and a pool of light on it, from as far up as the ribbon)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vM; varying vec3 vN2;
float stLine(float x, float h, float w) { return (clamp(x + .5 * w, -h, h) - clamp(x - .5 * w, -h, h)) / w; }
float stSum(float x, float k) { return floor(x) * k + min(fract(x), k); }
float stDash(float s, float p, float k, float w) { return (stSum((s + .5 * w) / p, k) - stSum((s - .5 * w) / p, k)) * p / w; }`).replace('#include <color_fragment>', `#include <color_fragment>
{ float t = floor(vM.z + .5), x = vM.x, ax = abs(x), s = vM.y, wx = max(fwidth(x), 1e-5), ws = max(fwidth(s), 1e-5), nt = m3dS.x, a = 1.0;
  vec3 road = mix(vec3(.165, .202, .233), vec3(.067, .079, .13), nt), walk = mix(vec3(.492, .468, .411), vec3(.19, .215, .32), nt), pale = mix(vec3(.80, .77, .68), vec3(.30, .34, .45), nt), gold = mix(vec3(.76, .53, .19), vec3(.34, .29, .22), nt), c = road;
  if (t < 1.5) { a = stDash(s, .0108, .54, ws) * .86 * clamp((vN2.z - ax) / wx + .5, 0., 1.); c = pale; }
  else if (t < 2.5) { float rail = stLine(ax - vN2.x, .00105, wx), slot = vN2.y * stLine(x, .0008, wx), groove = stLine(ax - vN2.x + .0019, .0007, wx) * (1. - .7 * nt); vec3 slab = mix(vec3(.245, .25, .255), vec3(.09, .10, .15), nt); c = mix(mix(slab, vec3(.05, .06, .075), clamp(groove + slot, 0., 1.)), mix(vec3(.60, .62, .63), vec3(.26, .30, .42), nt), clamp(rail, 0., 1.)); a = mix(.62, .97, clamp(rail + groove + slot, 0., 1.)) * clamp((vN2.z - ax) / wx + .5, 0., 1.); }
  else if (t < 3.5 || t > 7.5) { float in1 = clamp((vN2.x - ax) / wx + .5, 0., 1.), kerb = stLine(ax - vN2.x, .0022, wx), thin = 1. - smoothstep(.005, .011, wx), d = stDash(s, .17, .5, ws) * (1. - smoothstep(.02, .06, ws)); c = mix(walk, road, in1); c = mix(c, walk * 1.22, kerb * .7 * thin);
    float yl = vN2.y > 1.5 ? stLine(x, .0032, wx) : 0., wh = vN2.y > 1.5 ? stLine(ax - .034, .0026, wx) * d : stLine(x, .0028, wx) * d; c = mix(c, gold, yl * thin * .6); c = mix(c, pale, wh * thin * .6); a = .94 * clamp((vN2.z - ax) / wx + .5, 0., 1.); }
  else if (t < 4.5) { float thin = 1. - smoothstep(.006, .013, wx), d = stDash(s, .13, .42, ws) * (1. - smoothstep(.02, .06, ws)), l = 0.; for (int i = 0; i < 4; i++) l += stLine(ax - .0415 - float(i) * .0243, .0026, wx); c = mix(road * 1.06, pale, l * d * thin * .75);
    c = mix(c, gold, stLine(ax - .0165, .0017, wx) * thin * .8); float med = clamp((.0125 - ax) / wx + .5, 0., 1.); c = mix(c, mix(vec3(.35, .30, .20), vec3(.10, .115, .15), nt), med); c = mix(c, walk * 1.15, stLine(ax - .0125, .0016, wx) * thin); c = mix(c, walk, clamp((ax - vN2.x) / wx + .5, 0., 1.)); }
  else if (t < 5.5) { c = mix(walk * 1.12, walk * .62, 1. - clamp((vN2.z - .0014 - ax) / wx + .5, 0., 1.)); a = .97; }
  else if (t < 6.5) a = .94;
  else { float r = length(vec2(x, s)) / vN2.z; c = vec3(0.); a = 0.; float g = 1. - smoothstep(0., 1., r); stGlow = vec3(1., .56, .22) * g * g * .46 * nt * vM.w; }
  diffuseColor.rgb = c; diffuseColor.a = a * vM.w; }`).replace('void main() {', 'vec3 stGlow = vec3(0.0);\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (vM.z > 6.5) { float g = max(stGlow.r, 0.0); gl_FragColor = vec4(stGlow / max(g, 1e-4), g); }'); };

    // the lamps' glows: points in the map's own light shader (L: js/map3d.js lightMat, its uniforms shared), each at the head of its post: as high as the post stands, gone at the
    // same distance, and lifted with its place, all in the shader, so nothing is filled again for any of it. aA: [the post's height, place, how far off it is still drawn]
    const glow = L => { const m = new THREE.ShaderMaterial({ uniforms: Object.assign({}, L.uniforms, U), transparent: true, depthWrite: false, blending: L.blending, fragmentShader: L.fragmentShader,
      vertexShader: 'attribute vec4 aA;' + HEAD + L.vertexShader.replace('void main(){', `void main(){ vec3 stP = position; stP.y += stLift(aA.y); float stE = mix(${f1(FADE[0] * .72)}, ${f1(FADE[1])}, aA.z), stG = uStK * (1.0 - smoothstep(stE - 0.7, stE, length((modelViewMatrix * vec4(stP, 1.0)).xyz))); stP.y += aA.x * stG;`).replace('vec4(position, 1.0)', 'vec4(stP, 1.0)').replace(/\}\s*$/, 'vFade *= stG; if (stG <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }') }); return m; };

    const inst = (k, geo, m, per, d) => { const cap = CAPS[k], g = new THREE.InstancedBufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); if (geo.index) g.setIndex(geo.index); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * per), per); ib.setUsage(THREE.DynamicDrawUsage); ['aA', 'aB', 'aC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0;
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; o.receiveShadow = true; o.castShadow = !!d; if (d) o.customDepthMaterial = d; return { mesh: o, ib, cap, per, n: 0 }; };
    const K1 = {}; for (const k in SHAPES) K1[k] = inst(k, shape(THREE, SHAPES[k]), mat, NS, depth);
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); K1.mark = inst('mark', g, flat, NM, null); K1.mark.mesh.renderOrder = 1; }
    // parts: [[a list of numbers, how many of its things]] in the order they are drawn
    function fill(k, parts) { const o = K1[k], a = o.ib.array; let n = 0; for (const [d, m] of parts) { const c = Math.min(m, o.cap - n); if (c <= 0) break; a.set(c * o.per === d.length ? d : d.subarray(0, c * o.per), n * o.per); n += c; } o.n = n; o.mesh.geometry.instanceCount = n; if (o.ib.clearUpdateRanges) { o.ib.clearUpdateRanges(); o.ib.addUpdateRange(0, Math.max(1, n) * o.per); } o.ib.needsUpdate = true; return n; }
    return { kinds: K1, fill, glow, mats: { mat, depth, flat } };
  }

  M3D.street = { make, gl, oak, MODE, CS, NS, NM, NT, CAPS, FADE, BED };
})();
