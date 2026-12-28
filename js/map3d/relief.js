// Seven by Seven, the 3D map: the land's real shape. Loaded only when the 3D map is wanted (index.html), after js/map3d/land.js and
// js/map3d/terrain.js. With it each place keeps its own piece (its outline, its wall, the hairline to its neighbours: land.js), but
// the top of the piece is the real ground instead of one flat height.
//
// One height function is the source of everything: heightAt(x, z), in world units, from the two grids of js/map3d/terrain.js (the
// fine grid of San Francisco where it covers, about 56 m; the 250 m grid of the bay elsewhere; the first faded into the second over MARGIN
// units at its edge, so there is no step), read bilinearly in metres and mapped through curve(): the old TOP0 + KH * metres^KP,
// moved along by M0 metres so that it starts with a finite slope (a flat shore stays flat, and the grid's one-metre steps do not
// show), and retuned so the hills stand about where the plateaus did. Las Vegas has no grid: its places stay plateaus.
//
// A place reads that function on a lattice of its own (S apart: 0.4 units in San Francisco and the Marin Headlands, 1.6 to 6.4
// further out), and its ground is the lattice's triangles: h(i, x, z) is exactly the surface that is drawn, so what stands on a
// slope, and a tap on it, meet the ground where it is. Two neighbours read the same function, so across the hairline the ground
// meets. The places inside the fine grid have two meshes: one from every fourth point of the lattice for the far views (made
// before the first frame, with everything else), and the full one, made after it, a place at a time.
//
// World frame: x = map x, z = map y (south), y = up; one unit is one map unit, about 143 m. Defines window.M3D.relief.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const G = window.GEO, Geom = window.Geom, REG = window.REGIONS || {}, HOODS = G.hoods;
  const TOP0 = land.TOP0, FLOOR = land.FLOOR, LAND_TOP = land.LAND_TOP, BEV = land.BEV, KIND = land.KIND;
  // ---- the numbers ----
  const KH = 0.068, KP = 0.7, M0 = 15;    // height above TOP0 = KH * ((metres + M0)^KP - M0^KP): 10 m 0.15, 100 m 1.1, Twin Peaks (281 m) 2.5, Mount Tam 5.3
  const MARGIN = 5;                       // the fine grid fades into the coarse one over this many units inside its edge
  const SF = 0.4, SC = 1.6;               // a fine place's lattice, and the spacing of its far mesh (every fourth point)
  // the bare hills of Yerba Buena, Alcatraz and Kirby Cove: a block's rounded lip there goes down two thirds as steeply as the slope it ends on, never under that slope. Level, it stood out 30 m from a hillside that falls as far
  // as it is wide, and the fold where the two met drew a dark crease all along the foot of the slope. (Of Alcatraz the west only: at its south-east the land beside the block is held level with its edge, js/map3d/coast.js rimY, and a lip going down cut a fold in that lawn) (?m3d-ground2=old: level, as it was)
  const LIPS = /[?&]m3d-ground2=old(?:&|$)/.test(location.search) || !G.regions.sf ? [] : [[-122.3740, 37.8035, -122.3580, 37.8165], [-122.4280, 37.8235, -122.42157, 37.8300], [-122.4940, 37.8230, -122.4830, 37.8330]].map(b => { const p = Geom.proj([b[0], b[3]]), q = Geom.proj([b[2], b[1]]); return [p[0], p[1], q[0], q[1]]; });
  const lipOn = (x, z) => LIPS.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3]), eased = (y, h) => h < y ? y + (h - y) * 0.7 : y;
  // San Francisco's ground without steps: the two places over the City's line, Daly City and Brisbane, are read there as closely as the City is (seam, in make), a block's level lip never stands more than LIP_T
  // over the next block's ground (lipTo), and a gap between two blocks along that line that no lip covers is closed (?m3d-ground3=old: none of it, as it was)
  const G3 = !/[?&]m3d-ground3=old(?:&|$)/.test(location.search), LIP_T = 0.5 / land.UNIT_M;
  // the height of the lip's outer end, y the top's edge it hangs from at (x, z), h the ground there (js/map3d/coast.js: what stands on it)
  const lipEnd = (x, z, y, h, by) => { const d = BEV * (land.WATER ? Math.min(0.18, y * 2.4) : 0.18), e = y - d; return lipOn(x, z) ? eased(e, h) : by && G3 ? clamp(e, h - d, h + LIP_T) : e; };   // (by: another block lies beside it, and it keeps to the hill, as lipTo's)
  const NK = 1.5;                         // how much of a slope the light sees (1: all of it): softer, so a shaded slope keeps its place's colour
  const OX = 0.137, OZ = 0.071;           // the lattices' common origin: off the hundredths the outlines are written in
  // the first metres held down (land.js WATER): ground really 0 to 5 m above the sea is drawn 3 to 7 m above it, FLAT_K of its old rise. From there up the ground runs along its old
  // curve, FLAT_D under it (14 m), so a low slope is as steep as it was and the houses on it stand on the same foundations; that difference is let go from FLAT_0 to FLAT_1 metres, so
  // slowly that no slope is more than a ninth steeper: from there up the hills stand as high over the low ground as before (at 40 m an eighth lower, at 80 m a fortieth).
  // at(r): the height of the ground whose old rise over TOP0 was r (what was set against the old heights reads it, land.at)
  const FLAT_K = 0.18, FLAT_D = 0.10, FLAT_0 = 10, FLAT_1 = 120, P0 = Math.pow(M0, KP), rise = m => KH * (Math.pow(m + M0, KP) - P0);
  const less = m => { const x = (1 - FLAT_K) * rise(m), t = Math.min(1, Math.max(0, (m - FLAT_0) / (FLAT_1 - FLAT_0))); return x * FLAT_D / Math.pow(Math.pow(x, 4) + Math.pow(FLAT_D, 4), 0.25) * (1 - t * t * (3 - 2 * t)); };   // (the lesser of the two, rounded where they meet)
  const curve = land.WATER ? m => TOP0 + rise(m) - less(m) : m => TOP0 + rise(m);
  // land.lower(x, z): how high the ground at a point stands over the sea, against how high it stood (1: as before), for a model that holds the water at a depth of its own
  const at = r => curve(Math.pow(Math.max(0, r) / KH + P0, 1 / KP) - M0);
  const CT = new Float32Array(4002); for (let k = 0; k < CT.length; k++) CT[k] = curve(k * 0.5);   // the same by table, every half metre
  const curveT = m => { const f = m < 0 ? 0 : m > 2000 ? 4000 : m * 2, k = f | 0; return CT[k] + (CT[k + 1] - CT[k]) * (f - k); };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  // map units to lon/lat (as js/geom.js)
  const NX = G.nx, NY = G.ny, LON0 = G.bbox[0], LAT0 = G.bbox[1], LON1 = G.bbox[2], LAT1 = G.bbox[3];
  const mercY = lat => { const r = lat * Math.PI / 180; return Math.log(Math.tan(r) + 1 / Math.cos(r)); }, MY0 = mercY(LAT1), MY1 = mercY(LAT0);
  const lonOf = x => LON0 + x / NX * (LON1 - LON0), latOf = y => Math.atan(Math.sinh(MY0 + y / NY * (MY1 - MY0))) * 180 / Math.PI;
  const xOf = lon => (lon - LON0) / (LON1 - LON0) * NX, yOf = lat => (mercY(lat) - MY0) / (MY1 - MY0) * NY;

  // one grid of js/map3d/terrain.js, in metres; blur: where the ground is nearly level a light 1-2-1 pass each way takes the steps
  // out of a coarse grid's bytes (a plain would show them as terraces); ridges and valleys keep what the grid has
  function grid(g, blur) {
    if (!g || !(g.w > 1) || !(g.h > 1) || !(g.step > 0) || !g.bbox || typeof g.data !== 'string') throw new Error('the height grid is not there');
    const bb = g.bbox; if (!Number.isInteger(g.w) || !Number.isInteger(g.h) || !isFinite(g.step) || bb.length !== 4 || ![0, 1, 2, 3].every(k => typeof bb[k] === 'number' && isFinite(bb[k])) || !(bb[2] > bb[0]) || !(bb[3] > bb[1])) throw new Error('the height grid\'s header is not whole');
    const bin = atob(g.data), w = g.w, h = g.h, n = w * h; if (bin.length !== n) throw new Error('the height grid is cut short: ' + bin.length + ' of ' + n);
    let m = new Float32Array(n); for (let k = 0; k < n; k++) m[k] = bin.charCodeAt(k) * g.step;
    if (blur) { const t = new Float32Array(n), lo = g.step * 0.6, hi = g.step * 2.2;
      for (let r = 0; r < h; r++) for (let c = 0, k = r * w; c < w; c++, k++) t[k] = (m[c ? k - 1 : k] + 2 * m[k] + m[c < w - 1 ? k + 1 : k]) / 4;
      for (let r = 0; r < h; r++) for (let c = 0, k = r * w; c < w; c++, k++) { const b = (t[r ? k - w : k] + 2 * t[k] + t[r < h - 1 ? k + w : k]) / 4, d = Math.abs(m[k] - b), q = d <= lo ? 0 : d >= hi ? 1 : (d - lo) / (hi - lo); m[k] = b + (m[k] - b) * q * q * (3 - 2 * q); } }
    return { w, h, m, lon0: g.bbox[0], lat1: g.bbox[3], kx: (w - 1) / (g.bbox[2] - g.bbox[0]), ky: (h - 1) / (g.bbox[3] - g.bbox[1]), box: [xOf(g.bbox[0]), yOf(g.bbox[3]), xOf(g.bbox[2]), yOf(g.bbox[1])] };
  }
  function read(g, lon, lat) {
    const c = clamp((lon - g.lon0) * g.kx, 0, g.w - 1.0001), r = clamp((g.lat1 - lat) * g.ky, 0, g.h - 1.0001), i = c | 0, j = r | 0, fx = c - i, fy = r - j, k = j * g.w + i, m = g.m;
    const a = m[k] + (m[k + 1] - m[k]) * fx, b = m[k + g.w] + (m[k + g.w + 1] - m[k + g.w]) * fx; return a + (b - a) * fy;
  }

  // Twin Peaks. The fine grid (56 m a sample, smoothed) has the two tops, 200 m apart, as one long ridge with a dip of a few metres: here, and on this hill only, each top is
  // a round rise of its own on that ridge, up to its own height: Eureka Peak in the north a hair the higher, Noe Peak in the south a little broader, the saddle where the road's two loops meet at the
  // height the grid has. In life they are 277 and 276 m with the saddle some 20 m below, 0.17 units here; drawn TALL over the saddle, so the pair is told from across the city. The viewpoint north
  // of them stands on a shelf, level across and falling to the north with the road beside it. o: the middle, which the rest is measured from. c: the two tops [x, z, height, the ridge's own there, reach,
  // length north to south against width], each on a point of the lattice, so that it is drawn as high as it is; shelf: [the two ends of its middle line, the height at each, half its depth]; w(x, z): how far in the shaped ground a point is, 0 to 1 (its light is read from
  // closer steps there, nL); top(x, z, y): the ground there, y without it: outside the open tops it is not touched. in(x, z): whether a point is in the part the finer lattice is for. seam(x, z): beside
  // Market Street and Portola Drive, and Clarendon Avenue to the west, which run along the edge of this place's block: the lip of a block follows the slope there (addPiece), so that no wall shows along the road, and the road is the
  // ground's own paint across it (js/map3d.js rdGives). ?m3d-twin=old: all as it was; ?m3d-land=flat: none of it, as there is no ground to shape
  const TWIN = M3D.twin = /[?&](?:m3d-twin=old|m3d-land=flat)(?:&|$)/.test(location.search) || !G.regions.sf ? null : (() => {
    const o = Geom.proj([-122.4472, 37.7533]), sm = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    const SADDLE = 2.99, TALL = 0.30, C = [[-0.094, -0.058, SADDLE + TALL, 3.058, 0.62, 1.04], [-0.294, 1.342, SADDLE + TALL - 0.01, 3.122, 0.74, 1.08]].map(q => [o[0] + q[0], o[1] + q[1], q[2], q[3], q[4], q[5]]);
    const SHELF = [-0.21, -1.36, -0.03, -0.72, 2.955, 3.0, 0.11], box = [o[0] - 1.26, o[1] - 1.76, o[0] + 0.94, o[1] + 2.44];
    const up = (c, x, z) => { const dx = x - c[0], dz = (z - c[1]) / c[5], u = 1 - Math.sqrt(dx * dx + dz * dz) / c[4]; return u > 0 ? u : 0; };
    const HO = [0.46, 1.42, 0.36, 1.75, 0.2, 2.2];   // (the row of houses on the slope just east of the tops: under them and round them the ground is the one they had)
    const near = (R, x, z) => { let m = Infinity; for (let k = 0; k + 3 < R.length; k += 2) { const ax = R[k], az = R[k + 1], dx = R[k + 2] - ax, dz = R[k + 3] - az; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z)); } return m; };
    const hold = (x, z) => sm((near(HO, x - o[0], z - o[1]) - 0.13) / 0.42), flat = (x, z) => 1 - sm((near(SHELF.slice(0, 4), x - o[0], z - o[1]) - SHELF[6]) / 0.2);
    const inBox = (x, z) => x > box[0] && x < box[2] && z > box[1] && z < box[3], w = (x, z) => inBox(x, z) ? Math.max(sm(Math.max(up(C[0], x, z), up(C[1], x, z)) * 4) * hold(x, z), flat(x, z)) : 0;
    const R = [-2.9, 6.15, -1.9, 5.72, -1.25, 5.6, 0.27, 5.13, 1.5, 4.9, 1.72, 4.74, 1.87, 4.5, 1.84, 3.9, 2.24, 3.08, 2.37, 2.44, 2.58, 1.33, 2.91, -0.28, 3.28, -0.94, 3.43, -1.39, 3.74, -1.93, 3.77, -2.2, 3.65, -2.42, 3.2, -2.58, 2.98, -2.69, 2.6, -3.3, 2.1, -3.82],   // (the middle of Portola Drive and Market Street, js/map3d/roaddata.js)
      R2 = [-2.3, -4.23, -2.62, -4.12, -3.4, -3.78, -4.05, -3.22, -4.22, -2.98, -4.25, -2.56, -4.72, -1.7, -4.87, -1.35, -4.92, -0.8, -5.08, -0.45, -5.4, 0.2, -5.46, 0.95, -5.55, 1.25, -5.93, 1.46];   // (and of Clarendon Avenue and Laguna Honda Boulevard, along the block's western edge, js/map3d/garden-worker.js)
    return { o, c: C, shelf: SHELF, w, in: inBox, top(x, z, y) {
      if (!inBox(x, z)) return y; const s = flat(x, z); let h = y;
      for (const c of C) { const u = up(c, x, z); if (u > 0) h += (c[2] - c[3]) * sm(u) * hold(x, z); }
      if (s > 0) { const [ax, az, bx, bz, ya, yb] = SHELF, dx = bx - ax, dz = bz - az; let t = ((x - o[0] - ax) * dx + (z - o[1] - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; h += (ya + (yb - ya) * t - h) * s; }
      return h;
    }, seam(x, z, r = 0.3) { x -= o[0]; z -= o[1]; return (x > -3.4 && x < 4.3 && z > -4.4 && z < 6.6 && near(R, x, z) < r) || (x > -6.3 && x < -1.9 && z > -4.6 && z < 1.9 && near(R2, x, z) < r); } };
  })();

  // the triangles of a lattice at a point
  function hL(L, x, z) {
    const nx = L.nx, mx = nx - 1, mz = L.nz - 1; let fx = (x - L.x0) / L.S, fz = (z - L.z0) / L.S;
    fx = fx < 0 ? 0 : fx > mx ? mx : fx; fz = fz < 0 ? 0 : fz > mz ? mz : fz; let i = fx | 0, j = fz | 0; if (i >= mx) i = mx - 1; if (j >= mz) j = mz - 1; fx -= i; fz -= j;
    const k = j * nx + i, H = L.H, b = H[k + 1], c = H[k + nx];
    if (fx + fz <= 1) { const a = H[k]; return a + (b - a) * fx + (c - a) * fz; }
    const d = H[k + nx + 1]; return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  // the normal the light sees there: the slope across two cells, softened
  function nL(L, x, z, out) {
    const e = L.tw ? L.S + (L.tw - L.S) * (1 - TWIN.w(x, z)) : L.part ? L.S + (SC - L.S) * (1 - L.part.w(z)) : L.S, gx = (hL(L, x + e, z) - hL(L, x - e, z)) / (2 * e) * NK, gz = (hL(L, x, z + e) - hL(L, x, z - e)) / (2 * e) * NK, l = Math.sqrt(gx * gx + 1 + gz * gz);
    out[0] = -gx / l; out[1] = 1 / l; out[2] = -gz / l; return out;
  }

  // ---- a polygon cut along a lattice ----
  // rings: [[x, z], ...] each, the solid on the left of the direction of travel (land.js). Every ring gets a point wherever it
  // crosses a line of the lattice, so each of its segments lies in one cell; a cell the outline does not touch is two triangles or
  // nothing; in a cell it passes through, the pieces of outline (chains) are joined along the cell's sides into the polygons of
  // solid ground there, and those are cut into triangles. Returns P (x, z of every vertex), T (triangles: counter-clockwise as
  // land.js counts area, which is clockwise seen from above), R (per ring: the ids of its points in order, and where each came
  // from: the ring's point before it and how far along the edge to the next), LV (the lattice points used: P's id by lattice index)
  // fine(i, j): a whole cell drawn on the lattice of half its step (Twin Peaks), two triangles to each of its quarters; beside one that is not, a fan about its middle with no point on that side
  // L.part (seam, in make): from its row j on the lattice says no more than one four times as wide does, and is cut in cells that wide
  function tess(L, rings, fine) {
    const JC = L.part ? L.part.j : Infinity, S = L.S, x0 = L.x0, z0 = L.z0, nx = L.nx, nz = L.nz, cx = nx - 1, cz = nz - 1, P = [], T = [], R = [], LV = new Int32Array(nx * nz).fill(-1);
    const lat = (i, j) => { const k = j * nx + i; let v = LV[k]; if (v < 0) { v = LV[k] = P.length / 2; P.push(x0 + i * S, z0 + j * S); } return v; };
    const HV = new Map(), half = (i, j) => { const k = j * 2 * nx + i; let v = HV.get(k); if (v === undefined) { v = P.length / 2; HV.set(k, v); P.push(x0 + i * S / 2, z0 + j * S / 2); } return v; };   // (a point of the lattice of half the step)
    const cellOf = (x, z) => { let j = clamp(Math.floor((z - z0) / S), 0, cz - 1), i = clamp(Math.floor((x - x0) / S), 0, cx - 1); if (j >= JC) { j -= j % 4; i -= i % 4; } return j * cx + i; };
    const cells = new Map(), whole = [], ts = [];
    for (const r of rings) {
      const n = r.length, ids = [], src = [];
      for (let a = 0; a < n; a++) {
        const p = r[a], q = r[(a + 1) % n]; ids.push(P.length / 2); src.push(a, 0); P.push(p[0], p[1]); ts.length = 0;
        for (let ax = 0; ax < 2; ax++) { const f0 = (p[ax] - (ax ? z0 : x0)) / S, f1 = (q[ax] - (ax ? z0 : x0)) / S, lo = Math.min(f0, f1), hi = Math.max(f0, f1); for (let li = Math.ceil(lo); li <= hi; li++) { const t = (li - f0) / (f1 - f0); if (t > 1e-9 && t < 1 - 1e-9 && !(li % 4 && (ax ? li : (p[1] + (q[1] - p[1]) * t - z0) / S) > JC)) ts.push(t); } }
        if (ts.length > 1) ts.sort((u, v) => u - v);
        let last = 0; for (const t of ts) { if (t - last < 1e-9) continue; last = t; ids.push(P.length / 2); src.push(a, t); P.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); }
      }
      R.push({ ids, src });
      const m = ids.length, seg = new Int32Array(m); for (let k = 0; k < m; k++) { const a = ids[k] * 2, b = ids[(k + 1) % m] * 2; seg[k] = cellOf((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2); }
      let s0 = -1; for (let k = 0; k < m; k++) if (seg[k] !== seg[(k + m - 1) % m]) { s0 = k; break; }
      if (s0 < 0) { whole.push({ cell: seg[0], ids }); continue; }                       // a ring inside one cell
      for (let k = 0; k < m;) { const a = s0 + k, c = seg[a % m]; let len = 1; while (k + len < m && seg[(a + len) % m] === c) len++;
        const v = new Array(len + 1); for (let q = 0; q <= len; q++) v[q] = ids[(a + q) % m];
        let list = cells.get(c); if (!list) cells.set(c, list = []); list.push({ v, ui: 0, uo: 0, used: false }); k += len; }
    }
    // cut a simple polygon (ids of P, counter-clockwise) into triangles by its ears; a corner that lies on a straight run is never
    // dropped, only joined by a triangle with no area in plan (it may have one in height: the ground stays closed)
    const X = (a, b, c) => (P[b * 2] - P[a * 2]) * (P[c * 2 + 1] - P[b * 2 + 1]) - (P[b * 2 + 1] - P[a * 2 + 1]) * (P[c * 2] - P[b * 2]);
    function ears(v) {
      let guard = 0;
      while (v.length > 3 && guard++ < 4000) {
        const n = v.length; let cut = -1;
        for (let i = 0; i < n && cut < 0; i++) {
          const a = v[(i + n - 1) % n], b = v[i], c = v[(i + 1) % n]; if (!(X(a, b, c) > 1e-12)) continue;
          let ok = true; for (let k = 0; k < n && ok; k++) { const p = v[k]; if (p === a || p === b || p === c) continue; if (X(a, b, p) > 1e-12 && X(b, c, p) > 1e-12 && X(c, a, p) > 1e-12) ok = false; }
          if (ok) cut = i;
        }
        if (cut < 0) { let bm = Infinity; for (let i = 0; i < n; i++) { const m = Math.abs(X(v[(i + n - 1) % n], v[i], v[(i + 1) % n])); if (m < bm) { bm = m; cut = i; } } }
        const a = v[(cut + n - 1) % n], b = v[cut], c = v[(cut + 1) % n]; if (X(a, b, c) >= 0) T.push(a, b, c); v.splice(cut, 1);   // (never a triangle the wrong way round)
      }
      if (v.length === 3 && X(v[0], v[1], v[2]) >= 0) T.push(v[0], v[1], v[2]);
    }
    // a hole joined into the polygon round it (both lists of ids; the hole runs the other way): by the shortest join between a
    // point of each that crosses no edge of either, walked there and back
    const side = (a, b, p) => (P[b * 2] - P[a * 2]) * (P[p * 2 + 1] - P[a * 2 + 1]) - (P[b * 2 + 1] - P[a * 2 + 1]) * (P[p * 2] - P[a * 2]);
    const crossed = (a, b, ring) => { for (let k = 0, n = ring.length; k < n; k++) { const u = ring[k], w = ring[(k + 1) % n]; if (u === a || u === b || w === a || w === b) continue; if (side(a, b, u) * side(a, b, w) < 0 && side(u, w, a) * side(u, w, b) < 0) return true; } return false; };
    function bridge(poly, hole) {
      let bp = -1, bh = -1, bd = Infinity;
      for (let hi = 0; hi < hole.length; hi++) for (let pi = 0; pi < poly.length; pi++) { const a = hole[hi], b = poly[pi], d = (P[a * 2] - P[b * 2]) ** 2 + (P[a * 2 + 1] - P[b * 2 + 1]) ** 2; if (d < bd && !crossed(a, b, poly) && !crossed(a, b, hole)) { bd = d; bp = pi; bh = hi; } }
      if (bp < 0) return poly;
      const out = poly.slice(0, bp + 1); for (let k = 0; k <= hole.length; k++) out.push(hole[(bh + k) % hole.length]); for (let k = bp; k < poly.length; k++) out.push(poly[k]); return out;
    }
    const inPoly = (poly, x, z) => { let c = false; for (let k = 0, q = poly.length - 1; k < poly.length; q = k++) { const xi = P[poly[k] * 2], zi = P[poly[k] * 2 + 1], xj = P[poly[q] * 2], zj = P[poly[q] * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    // rings that lie inside one cell, by cell: islands (polygons of their own) and holes (cut out of the polygon round them)
    const isles = new Map(), holes = new Map();
    for (const w of whole) { let a = 0; for (let k = 0, n = w.ids.length; k < n; k++) { const p = w.ids[k] * 2, q = w.ids[(k + 1) % n] * 2; a += P[p] * P[q + 1] - P[q] * P[p + 1]; } const M = a > 0 ? isles : holes; if (!M.has(w.cell)) M.set(w.cell, []); M.get(w.cell).push(w.ids); }
    const finish = (c, polys) => { for (const hl of holes.get(c) || []) { const k = polys.findIndex(pl => inPoly(pl, P[hl[0] * 2], P[hl[0] * 2 + 1])); if (k >= 0) polys[k] = bridge(polys[k], hl); } polys.forEach(ears); };
    // the cells the outline passes through. A cell's sides, walked with the cell on the left: corner 0 (i, j), 1 (i + 1, j),
    // 2 (i + 1, j + 1), 3 (i, j + 1); u: how far round, 0 to 4
    for (const [c, list] of cells) {
      const i = c % cx, j = (c - i) / cx, ax = x0 + i * S, az = z0 + j * S, K = j >= JC ? 4 : 1, SK = S * K;
      const uOf = id => { const x = (P[id * 2] - ax) / SK, z = (P[id * 2 + 1] - az) / SK, d0 = z, d1 = 1 - x, d2 = 1 - z, d3 = x, m = Math.min(d0, d1, d2, d3); return m === d0 ? clamp(x, 0, 1) : m === d1 ? 1 + clamp(z, 0, 1) : m === d2 ? 2 + clamp(1 - x, 0, 1) : 3 + clamp(1 - z, 0, 1); };
      for (const ch of list) { ch.ui = uOf(ch.v[0]); ch.uo = uOf(ch.v[ch.v.length - 1]); }
      const polys = (isles.get(c) || []).map(r => r.slice());
      for (const c0 of list) {
        if (c0.used) continue; const poly = []; let ch = c0, guard = 0;
        while (ch && !ch.used && guard++ < 500) {
          ch.used = true; for (let q = poly.length && poly[poly.length - 1] === ch.v[0] ? 1 : 0; q < ch.v.length; q++) poly.push(ch.v[q]);
          // along the side from where this chain leaves to the nearest point where a chain comes in (its own start closes the polygon)
          let best = null, bd = 9; for (const o of list) { let d = o.ui - ch.uo; d -= Math.floor(d / 4) * 4; if (d > 4 - 1e-7) d = 0; if (d < bd) { bd = d; best = o; } }
          if (j === JC) for (let k = Math.floor(ch.uo * 4 + 1e-7) + 1; k < (ch.uo + bd) * 4 - 1e-7; k++) { const q = (k >> 2) & 3, f = k & 3; if (!f) poly.push(lat(i + (q === 1 || q === 2 ? K : 0), j + (q >= 2 ? K : 0))); else if (!q) poly.push(lat(i + f, j)); }   // (the closer cells' points along its north side)
          else for (let k = Math.floor(ch.uo + 1e-7) + 1; k < ch.uo + bd - 1e-7; k++) { const q = k & 3; poly.push(lat(i + (q === 1 || q === 2 ? K : 0), j + (q >= 2 ? K : 0))); }
          ch = best;
        }
        if (poly.length > 1 && poly[0] === poly[poly.length - 1]) poly.pop();
        polys.push(poly);
      }
      finish(c, polys);
    }
    // the cells with such rings that the outline does not pass through: whole (by a corner: is it in the place?) or empty round them
    const special = new Set();
    for (const c of new Set([...isles.keys(), ...holes.keys()])) {
      special.add(c); if (cells.has(c)) continue;
      const i = c % cx, j = (c - i) / cx, K = j >= JC ? 4 : 1, qx = x0 + i * S + 1e-7, qz = z0 + j * S + 1e-7, polys = (isles.get(c) || []).map(r => r.slice()); let ins = false;
      for (const r of rings) for (let k = 0, q = r.length - 1; k < r.length; q = k++) if ((r[k][1] > qz) !== (r[q][1] > qz) && qx < (r[q][0] - r[k][0]) * (qz - r[k][1]) / (r[q][1] - r[k][1]) + r[k][0]) ins = !ins;
      if (ins) polys.push([lat(i, j), ...(j === JC ? [lat(i + 1, j), lat(i + 2, j), lat(i + 3, j)] : []), lat(i + K, j), lat(i + K, j + K), lat(i, j + K)]);
      finish(c, polys);
    }
    // every other cell: whole or empty, by its middle (a scan line a row)
    const rows = Array.from({ length: cz }, () => []);
    for (const r of rings) for (let k = 0, q = r.length - 1; k < r.length; q = k++) {
      const a = r[q], b = r[k]; if (a[1] === b[1]) continue; const lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
      for (let j = Math.max(0, Math.ceil((lo - z0) / S - (JC < cz ? 2 : 0.5))); j < cz; j++) { if (j >= JC && j % 4) continue; const z = z0 + (j + (j >= JC ? 2 : 0.5)) * S; if (z >= hi) break; if (z < lo) continue; rows[j].push(a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
    }
    for (let j = 0; j < cz; j++) {
      const xs = rows[j]; if (xs.length < 2) continue; xs.sort((u, v) => u - v);
      if (j >= JC) { for (let m = 0; m + 1 < xs.length; m += 2) for (let i = Math.max(0, Math.ceil(((xs[m] - x0) / S - 2) / 4)) * 4; i < cx && x0 + (i + 2) * S < xs[m + 1]; i += 4) {
        const c = j * cx + i; if (cells.has(c) || special.has(c)) continue;
        const a = lat(i, j), b = lat(i + 4, j), d = lat(i + 4, j + 4), e = lat(i, j + 4); if (j > JC) { T.push(a, b, e, b, d, e); continue; }
        const p = [a, lat(i + 1, j), lat(i + 2, j), lat(i + 3, j), b, d]; for (let k = 0; k < 5; k++) T.push(p[k], p[k + 1], e);
      } continue; }
      for (let m = 0; m + 1 < xs.length; m += 2) for (let i = Math.max(0, Math.ceil((xs[m] - x0) / S - 0.5)); i < cx && x0 + (i + 0.5) * S < xs[m + 1]; i++) {
        const c = j * cx + i; if (cells.has(c) || special.has(c)) continue;
        const a = lat(i, j), b = lat(i + 1, j), d = lat(i + 1, j + 1), e = lat(i, j + 1); if (!fine || !fine(i, j)) { T.push(a, b, e, b, d, e); continue; }
        const m = half(2 * i + 1, 2 * j + 1), n = fine(i, j - 1) ? half(2 * i + 1, 2 * j) : -1, r = fine(i + 1, j) ? half(2 * i + 2, 2 * j + 1) : -1, s = fine(i, j + 1) ? half(2 * i + 1, 2 * j + 2) : -1, l = fine(i - 1, j) ? half(2 * i, 2 * j + 1) : -1;
        if (n >= 0 && r >= 0 && s >= 0 && l >= 0) T.push(a, n, l, n, m, l, n, b, m, b, r, m, l, m, e, m, s, e, m, r, s, r, d, s);
        else { const o = [a, n, b, r, d, s, e, l].filter(v => v >= 0); for (let k = 0; k < o.length; k++) T.push(m, o[k], o[(k + 1) % o.length]); }
      }
    }
    return { P, T, R, LV };
  }

  // Two blocks' lips lie over each other between their tops. A lip runs level from its own top's edge, 33 m, and so on a hillside the upper block's stood out over the lower one's ground, 12 to 29 m of wall at its end, and the lower one's ran into the hill.
  // Here a lip's outer end keeps to the hill: LIP_T over the ground there at most, and no deeper under it than a lip's end lies on level ground; between the two nothing is changed. Only where there is another block beside it (by): by a shore the coast meets the level lip.
  // And along the City's line, where two outlines stand further apart than two lips reach (a crack down to the low land, as much as 1.5 units long), the lip of the place over the line goes on to the other's. (x, z), y: the top's edge; (ox, oz): the way out; m: the corner's
  // stretch. Returns [how far out past the outline its end lies, how high, how high it would lie level], or null: as every lip. Past the City's line it is let go into the level one with that ground (part.w)
  const LIPO = 0.144, LIPX = 0.6, LIPN = 0.2, TUCK = 0.5 / land.UNIT_M, REACH = G3 ? 1.1 : 0.4;
  function lipTo(L, by, x, z, y, ox, oz, m) {
    const w = L.part ? L.part.w(z) : 1; if (!(w > 0)) return null;
    const X = d => x + ox * (BEV + d) * m, Z = d => z + oz * (BEV + d) * m, drop = BEV * (land.WATER ? Math.min(0.18, y * 2.4) : 0.18), top = y - drop; let d = LIPO;
    if (by.line(x, z)) { const open = e => [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4].some(t => !by.near(X(e) - oz * t, Z(e) + ox * t, LIPO - 0.02)); let e = d; while (e < LIPX && open(e)) e += 0.04; if (e < LIPX) d = e; }
    const g = hL(L, X(d), Z(d)), h = d > LIPO ? g - drop : clamp(top, g - drop, g + LIP_T); if (d === LIPO && (h === top || !by.near(X(d), Z(d), LIPN))) return null;
    return [d, top + (h - top) * w, top];
  }
  // A road lies level across, on the highest ground under it, and is not cut to the slope: under one the lip stands higher, never over the level one. Under a big street it is a shelf, from the street's upper side to its lower: its end goes to the upper, and the wall's first row, under
  // it, to the lower (no triangle more); under a motorway, whose lanes lie side by side at heights of their own, only its end is raised, to HIGHER over the highest ground within half a roadway. Known only once the roads are planned (js/map3d.js lipsUp).
  // lips: as addPiece lists them (a column: the vertices of one point of the rim, the top's edge first); near: js/map3d/roads.js, whose roads reach SIDE past their edges. A generator, for one place's took 35 ms on a slow phone: it
  // stops before every column, so that whoever runs it can go on in the next turn (js/map3d.js lipUp), and says true where what comes next may be long: near works out the earth under the roads there, a square of EARTH a side, when it is first asked in it. Its value: how many columns it changed
  const ROADW = 0.13, LANES = 0.08, SIDE = 0.035, UNDER = 1 / land.UNIT_M, HIGHER = 5 / land.UNIT_M, EARTH = 3.2, WARM = !/[?&]m3d-small=old(?:&|$)/.test(location.search); let FIRST = WARM ? [[465.6, 353.6], [312, 222.4], [344, 222.4]] : [];   // (FIRST: three small squares of that earth, by ramps on the edge of it, asked for before any other (not with ?m3d-small=old, nor the asking ahead below: the work as it was): a browser is slow at what it does for the first time, and a big square as the first was 12 ms on a slow phone, twice what it is as the fourth)
  function* shelves(S, L, lips, near) {
    let n = 0, sq = ''; const fresh = (x, z) => { const k = Math.floor(x / EARTH) + ',' + Math.floor(z / EARTH), f = k !== sq; sq = k; return f; };
    const put = (v, x, y, z, up) => { S.pos[v * 3] = x; S.pos[v * 3 + 1] = y; S.pos[v * 3 + 2] = z; if (up) for (let c = 0; c < 3; c++) S.nor[v * 3 + c] = up[c]; };
    for (const [x, z] of FIRST) { yield true; near(x, z, 0); } FIRST = [];
    for (const { v, nr, m, nb, hang } of lips) { const on = new Set(), at = q => v + (q + m) % m * nr;   // (at(q): the first vertex of a rim point's column, its top's edge)
      for (let k = 0; k < hang.length; k += 9) {
        const q = hang[k], x = hang[k + 1], z = hang[k + 2], y = hang[k + 3], ox = hang[k + 4], oz = hang[k + 5], end = hang[k + 6], h = hang[k + 7], top = hang[k + 8]; if (WARM) for (const t of [0, end + ROADW]) if (fresh(x + ox * t, z + oz * t)) { yield true; near(x + ox * t, z + oz * t, 0); } yield false; if (!near(x + ox * end / 2, z + oz * end / 2, end / 2)) continue;
        const g = t => hL(L, x + ox * t, z + oz * t), street = t => near(x + ox * t, z + oz * t, -SIDE) && !near(x + ox * t, z + oz * t, 0, true); let a = NaN, b = NaN;
        for (let t = 0; t < end + ROADW; t += 0.02) if (street(t)) { if (a !== a) a = t; b = t; } else if (b === b) break;
        if (!(a <= end)) { if (!near(x + ox * end, z + oz * end, 0, true)) continue; const to = Math.min(top - TUCK, Math.max(g(end), g(end - ROADW / 2), g(end + ROADW / 2)) + HIGHER); if (to > h) { S.pos[(at(q) + nb) * 3 + 1] = to; n++; } continue; }
        let r = g(a), c = a, e = -Infinity; if (!a) while (c > b - ROADW && street(c - 0.02)) r = Math.max(r, g(c -= 0.02)); for (let t = b; t > b - LANES && t >= c - 1e-9; t -= 0.02) e = Math.max(e, g(t));
        r = Math.min(r - UNDER, y); e = Math.min(e - UNDER, top - TUCK); if (b + 0.02 < end) { if (e <= h) continue; e += (h - e) * Math.min(1, (end - b - 0.02) / 0.08); } else if (e < g(b) + TUCK) continue;
        const u = at(q) + 1, ta = Math.max(0.01, a - 0.01), tb = Math.max(end, b + 0.02); nL(L, x, z, N3); put(u, x + ox * ta, r, z + oz * ta, N3); put(u + 1, x + ox * tb, e, z + oz * tb, N3); S.kind[u + 1] = KIND.wallTop; S.shade[u + 1] = 1; on.add(q); n++;
      }
      if (nb === 1) for (const q of on) for (const o of [q - 1, q + 1]) if (!on.has((o + m) % m)) { const u = at(o) + 1, p = u * 3; put(u + 1, S.pos[p], S.pos[p + 1] - 0.002, S.pos[p + 2], S.nor.slice(p, p + 3)); S.kind[u + 1] = KIND.wallTop; S.shade[u + 1] = 1; }   // (a column beside the shelf's last: its wall begins at the lip's end, lit as that is, or the shelf's side would lie open)
    }
    return n;
  }

  // ---- one place's piece on a lattice: the ground, then the rounded edge and the wall hung from its rim ----
  // S: land.js's sink. rings: the block's outline (the outer ring, then its holes). nb: segments in the rounded edge.
  // Returns tops (the outline of the top, as land.js's addBlock gives it) and edge (the rim as it lies: [x, y, z] per point, per ring)
  // pits: places in it that a model takes the ground away of and lays its own floor in (M3D.pits, below): the ground is drawn round each, and what lay in it, unless the model is known to stand, too, in triangles of its own
  // (pits[k] of the piece returned: the first of them in S.idx and the end), which js/map3d.js takes away once it does. The place's outline, its height at a point and all that asks for either stay as they are
  const N3 = [0, 1, 0];
  function addPiece(S, L, rings, tid, nb, sure, by, lips) {   // by: the blocks beside this one (beside, in make), for its lip; lips: a list for the points of it that hang lower than a level one, for the roads (shelves): per ring its first vertex, how many a rim point has (nr), how many points (m), and hang: the point, the top's edge x, z, y, the way out, how far and how high its end lies, how high level
    const frames = rings.map(r => {
      const n = r.length, nm = new Array(n), mi = new Array(n);
      for (let i = 0; i < n; i++) {
        const a = r[(i - 1 + n) % n], p = r[i], b = r[(i + 1) % n];
        let ex = p[0] - a[0], ey = p[1] - a[1], fx = b[0] - p[0], fy = b[1] - p[1]; const le = Math.hypot(ex, ey) || 1, lf = Math.hypot(fx, fy) || 1; ex /= le; ey /= le; fx /= lf; fy /= lf;
        let mx = ey + fy, my = -ex - fx; const ml = Math.hypot(mx, my); if (ml < 1e-6) { mx = ey; my = -ex; } else { mx /= ml; my /= ml; }
        nm[i] = [mx, my]; mi[i] = 1 / Math.max(0.55, mx * ey - my * ex);
      }
      return { r, nm, mi };
    });
    // (where the inset outline would run backwards, at a sharp corner between two near points, that edge is closed to a point)
    const tops = frames.map(f => { const r = f.r, n = r.length, t = r.map((p, i) => { const q = BEV * f.mi[i]; return [p[0] - f.nm[i][0] * q, p[1] - f.nm[i][1] * q]; });
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((t[j][0] - t[i][0]) * (r[j][0] - r[i][0]) + (t[j][1] - t[i][1]) * (r[j][1] - r[i][1]) <= 0) { const mx = (t[i][0] + t[j][0]) / 2, mz = (t[i][1] + t[j][1]) / 2; t[i] = [mx, mz]; t[j] = [mx, mz]; } }
      return t; });
    const c = L.whole, pits = c ? [] : pitsIn(rings), t = c ? tess(c, tops, (i, j) => { const x = c.x0 + i * c.S, z = c.z0 + j * c.S; return TWIN.in(x, z) && TWIN.in(x + c.S, z + c.S); }) : tess(L, pits.length ? tops.concat(pits.map(q => q.ring.slice().reverse())) : tops), P = t.P, base = S.n, nP = P.length / 2;
    for (let v = 0; v < nP; v++) { const x = P[v * 2], z = P[v * 2 + 1]; nL(L, x, z, N3); S.v(x, hL(L, x, z), z, N3[0], N3[1], N3[2], tid, 1, KIND.top); }
    for (let k = 0; k < t.T.length; k += 3) S.idx.push(base + t.T[k], base + t.T[k + 2], base + t.T[k + 1]);       // facing up
    const held = []; if (!sure) for (const q of pits) { const w = tess(L, [q.ring]), b0 = S.n, i0 = S.idx.length; for (let v = 0; v < w.P.length; v += 2) { nL(L, w.P[v], w.P[v + 1], N3); S.v(w.P[v], hL(L, w.P[v], w.P[v + 1]), w.P[v + 1], N3[0], N3[1], N3[2], tid, 1, KIND.top); } for (let k = 0; k < w.T.length; k += 3) S.idx.push(b0 + w.T[k], b0 + w.T[k + 2], b0 + w.T[k + 1]); held.push([i0, S.idx.length, q.id]); }
    const edge = [];
    frames.forEach((f, ri) => {
      const { r, nm, mi } = f, n = r.length, ids = t.R[ri].ids, src = t.R[ri].src, m = ids.length, ring3 = new Array(m);
      // rows from the rim down to the foot of the wall: [inset, drop below the rim, normal-out share, normal-up share, kind, shade]
      const rows = []; for (let k = nb; k >= 0; k--) { const th = k / nb * Math.PI / 2; rows.push([BEV * (1 - Math.cos(th)), BEV * (1 - Math.sin(th)), Math.cos(th), Math.sin(th), k ? KIND.bevel : KIND.wallTop, 1]); }
      rows.push([0, -1, 1, 0, KIND.contact, 0.86], [0, -2, 1, 0, KIND.foot, 0.6]);
      const NR = rows.length, rid = rows.map(() => new Int32Array(m)), hang = [];
      for (let q = 0; q < m; q++) {
        const a = src[q * 2], tt = src[q * 2 + 1], b = (a + 1) % n, v = ids[q], x = P[v * 2], z = P[v * 2 + 1], y = S.pos[(base + v) * 3 + 1];
        const nx = S.nor[(base + v) * 3], ny = S.nor[(base + v) * 3 + 1], nz = S.nor[(base + v) * 3 + 2];
        let ox = nm[a][0] + (nm[b][0] - nm[a][0]) * tt, oz = nm[a][1] + (nm[b][1] - nm[a][1]) * tt; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        // the outline's own point under this rim point, and from it each row's
        const pa = r[a], pb = r[b], qa = mi[a], qb = mi[b], na = nm[a], nb2 = nm[b];
        const on2 = L.S <= SF && lipOn(x, z);   // (the wall under such a lip starts below its end)
        const to = by && !on2 ? lipTo(L, by, x, z, y, ox, oz, mi[a] + (mi[b] - mi[a]) * tt) : null;   // (its lip's outer end: how far out past the outline, and how high)
        ring3[q] = [x, y, z]; rid[0][q] = S.v(x, y, z, nx, ny, nz, tid, 1, rows[0][4]);
        for (let k = 1; k < NR; k++) {
          const row = rows[k], // Carry the existing lip across the narrow subdivision cuts, following the slope.
          d = row[0] - (to ? to[0] : .144) * (1 - row[3]), drop = row[1] < 0 ? row[1] : row[1]*(land.WATER ? Math.min(.18, y * 2.4) : .18),
          co = row[1] < 0 ? 1 : row[2]*.085, up = row[1] < 0 ? 0 : 1, xa = pa[0] - na[0] * d * qa, za = pa[1] - na[1] * d * qa, xb = pb[0] - nb2[0] * d * qb, zb = pb[1] - nb2[1] * d * qb;
          const px = xa + (xb - xa) * tt, pz = za + (zb - za) * tt, on = row[1] >= 0 && TWIN && L.S <= SF && TWIN.seam(x, z) ? hL(L, px, pz) - drop - (L.tw ? 0 : 0.004) : NaN;   // (beside the road round Twin Peaks the lip runs on with the slope: two blocks' lips lie on one ground, the hill's own a hair on top)
          const yy = on === on ? on : drop === -1 ? land.WATER ? Math.min(y * 0.5, LAND_TOP + 0.16, on2 || to ? S.pos[rid[k - 1][q] * 3 + 1] - 0.02 : 1e9) : Math.min(y - BEV - 0.02, LAND_TOP + 0.16) : drop === -2 ? FLOOR : drop > 0 && on2 ? eased(y - drop, hL(L, px, pz)) : drop > 0 && to ? y - (y - to[1]) * (1 - row[3]) : y - drop, ax = ox * co + nx * up, ay = ny * up, az = oz * co + nz * up, al = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
          rid[k][q] = S.v(px, yy, pz, ax / al, ay / al, az / al, tid, row[5], row[4]);
        }
        if (lips && to && to[2] > to[1] + 0.002 && !(TWIN && TWIN.seam(x, z))) { const e = rid[nb][q] * 3, dx = S.pos[e] - x, dz = S.pos[e + 2] - z, l = Math.hypot(dx, dz) || 1; hang.push(q, x, z, y, dx / l, dz / l, l, to[1], to[2]); }
      }
      if (hang.length) lips.push({ v: rid[0][0], nr: NR, m, nb, hang });
      // winding: as land.js's addBlock, by the longest step of the wall
      let flip = false;
      { let best = 0, bi = 0; for (let q = 0; q < m; q++) { const a = ring3[q], b = ring3[(q + 1) % m], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l > best) { best = l; bi = q; } }
        const j = (bi + 1) % m, Pp = S.pos, v = id => [Pp[id * 3], Pp[id * 3 + 1], Pp[id * 3 + 2]], a = v(rid[nb][bi]), b = v(rid[nb + 1][bi]), c = v(rid[nb][j]);
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], wx = u[1] * w[2] - u[2] * w[1], wz = u[0] * w[1] - u[1] * w[0];
        const a0 = src[bi * 2], tt = src[bi * 2 + 1], b0 = (a0 + 1) % n; flip = wx * (nm[a0][0] + (nm[b0][0] - nm[a0][0]) * tt) + wz * (nm[a0][1] + (nm[b0][1] - nm[a0][1]) * tt) < 0; }
      for (let k = 0; k + 1 < rid.length; k++) { const U = rid[k], D = rid[k + 1]; for (let q = 0; q < m; q++) { const j = (q + 1) % m; if (flip) S.idx.push(U[q], U[j], D[q], U[j], D[j], D[q]); else S.idx.push(U[q], D[q], U[j], U[j], D[q], D[j]); } }
      edge.push(ring3);
    });
    return { tops, edge, tris: t.T.length / 3, pits: held };
  }
  // the pits that lie in a piece: M3D.pits, a list of { id, ring }, the ring in map units, solid on its left as every outline (js/map3d/icons-squares.js: the Music Concourse; none with ?m3d-parkbits=old)
  const pitsIn = rings => (M3D.pits || []).filter(q => q.ring.every(([x, z]) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }));

  // ---- triangles to stand things on: filed by square (GQ across) over a box, so that the highest of them over a point is found at once (patch; js/map3d.js drawn) ----
  // (pack: nothing more is added, its lists laid in one run a square, js/map3d/land.js packed; the same heights. ?m3d-phone=old: left as they grew)
  // add: a triangle's three corners [x, y, z]; one steeper than 85 degrees is a wall, and nothing stands on it. at: the height there, -Infinity where none lies
  const GQ = 0.25, WALL = 155;
  function patch(x0, z0, x1, z1) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / GQ)), nz = Math.max(1, Math.ceil((z1 - z0) / GQ)), high = new Float32Array(nx * nz).fill(-Infinity), cell = (v, n) => v < 0 ? 0 : v >= n ? n - 1 : v | 0;
    let head = new Int32Array(nx * nz).fill(-1), T = [], next = [], of = [];
    const P = {
      add(ax, ay, az, bx, by, bz, cx, cy, cz) {
        const lx = Math.min(ax, bx, cx), hx = Math.max(ax, bx, cx), lz = Math.min(az, bz, cz), hz = Math.max(az, bz, cz); if (hx < x0 || lx > x1 || hz < z0 || lz > z1) return;
        const ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az, d = ux * vz - vx * uz; if (Math.abs(d) < 1e-9) return;
        const gx = ((by - ay) * vz - (cy - ay) * uz) / d, gz = (ux * (cy - ay) - vx * (by - ay)) / d; if (gx * gx + gz * gz > WALL) return;
        const t = T.length, hy = Math.max(ay, by, cy); T.push(ax, az, ay, gx, gz, vz / d, vx / d, ux / d, uz / d);
        for (let i = cell((lx - x0) / GQ, nx), i1 = cell((hx - x0) / GQ, nx); i <= i1; i++) for (let j = cell((lz - z0) / GQ, nz), j1 = cell((hz - z0) / GQ, nz); j <= j1; j++) { const k = i * nz + j; next.push(head[k]); of.push(t); head[k] = of.length - 1; if (hy > high[k]) high[k] = hy; }
      },
      at(x, z) {
        let m = -Infinity; if (x < x0 || x > x1 || z < z0 || z > z1) return m;
        for (let q = head[cell((x - x0) / GQ, nx) * nz + cell((z - z0) / GQ, nz)]; q >= 0; q = next[q]) { const t = of[q], dx = x - T[t], dz = z - T[t + 1], u = dx * T[t + 5] - dz * T[t + 6], v = dz * T[t + 7] - dx * T[t + 8]; if (u > -1e-5 && v > -1e-5 && u + v < 1.00001) { const y = T[t + 2] + dx * T[t + 3] + dz * T[t + 4]; if (y > m) m = y; } }
        return m;
      },
      any(ax, az, bx, bz, y = -Infinity) { if (bx < x0 || ax > x1 || bz < z0 || az > z1) return false; for (let i = cell((ax - x0) / GQ, nx), i1 = cell((bx - x0) / GQ, nx); i <= i1; i++) for (let j = cell((az - z0) / GQ, nz), j1 = cell((bz - z0) / GQ, nz); j <= j1; j++) if (high[i * nz + j] > y) return true; return false; },   // (whether anything that reaches over y is filed in the squares a box touches)
      pack() {
        const F = new Int32Array(of.length), H = head, D = new Float64Array(T); let n = 0; for (let k = 0; k < H.length; k++) { let q = H[k]; if (q < 0) continue; H[k] = n; for (; q >= 0; q = next[q]) F[n++] = of[q]; F[n - 1] = ~F[n - 1]; } T = next = of = head = null;   // (F: where in D each square's triangles are, the last of a square's by its sign)
        P.add = null; P.at = (x, z) => { let m = -Infinity; if (x < x0 || x > x1 || z < z0 || z > z1) return m; let q = H[cell((x - x0) / GQ, nx) * nz + cell((z - z0) / GQ, nz)]; if (q < 0) return m;
          for (;; q++) { const f = F[q], t = f < 0 ? ~f : f, dx = x - D[t], dz = z - D[t + 1], u = dx * D[t + 5] - dz * D[t + 6], v = dz * D[t + 7] - dx * D[t + 8]; if (u > -1e-5 && v > -1e-5 && u + v < 1.00001) { const y = D[t + 2] + dx * D[t + 3] + dz * D[t + 4]; if (y > m) m = y; } if (f < 0) return m; } }; }
    };
    return P;
  }

  // ---- the relief of the map: every place's lattice, and the meshes made from them ----
  // TD: js/map3d/terrain.js's data. BB: each place's box in map units (the flat map's). Throws when the grids are not whole.
  function make(TD, BB) {
    const bay = grid(TD && TD.bay, true), sf = grid(TD && TD.sf, false), sb = sf.box;
    const metres0 = (x, y) => { const lon = lonOf(x), la = latOf(y), d = Math.min(x - sb[0], sb[2] - x, y - sb[1], sb[3] - y); if (d <= 0) return read(bay, lon, la); const m = read(sf, lon, la); if (d >= MARGIN) return m; const w = d / MARGIN, s = w * w * (3 - 2 * w), b = read(bay, lon, la); return b + (m - b) * s; }, EB = land.EB, metres = EB ? (x, y) => EB.low(x, y, metres0(x, y)) : metres0;   // (EB: the port's and the lake's low ground, js/map3d/land.js)
    const heightAt = (x, z) => TWIN ? TWIN.top(x, z, curve(metres(x, z))) : curve(metres(x, z)); land.at = at; land.lower = (x, z) => { const m = metres(x, z); return land.WATER ? curve(m) / (TOP0 + land.SHIFT + rise(m)) : 1; };
    const SFC = Geom.proj([-122.44, 37.76]), n = HOODS.length, LAT = new Array(n).fill(null), FAR = new Array(n).fill(null), max = new Float32Array(n), min = new Float32Array(n), fine = new Uint8Array(n), near = new Uint8Array(n);   // near: in or beside the city (its edge is rounded in two steps, further out in one)
    function lattice(b, S) {
      const pad = 1.3 + S, x0 = OX + Math.floor((b[0] - pad - OX) / SC) * SC, z0 = OZ + Math.floor((b[1] - pad - OZ) / SC) * SC; let nx = Math.ceil((b[2] + pad - x0) / S) + 1, nz = Math.ceil((b[3] + pad - z0) / S) + 1;
      if (S === SF) { nx += (4 - (nx - 1) % 4) % 4; nz += (4 - (nz - 1) % 4) % 4; }                      // so that every fourth point makes a whole lattice
      const H = new Float32Array(nx * nz), lons = new Float64Array(nx); for (let i = 0; i < nx; i++) lons[i] = lonOf(x0 + i * S);
      const inSf = x0 > sb[0] + MARGIN && x0 + (nx - 1) * S < sb[2] - MARGIN && z0 > sb[1] + MARGIN && z0 + (nz - 1) * S < sb[3] - MARGIN, out = x0 + (nx - 1) * S < sb[0] || x0 > sb[2] || z0 + (nz - 1) * S < sb[1] || z0 > sb[3];
      for (let j = 0, k = 0; j < nz; j++) { const z = z0 + j * S, la = latOf(z); for (let i = 0; i < nx; i++, k++) H[k] = curveT(inSf ? read(sf, lons[i], la) : out ? (EB ? EB.low(x0 + i * S, z, read(bay, lons[i], la)) : read(bay, lons[i], la)) : metres(x0 + i * S, z)); }
      return { S, x0, z0, nx, nz, H };
    }
    // the place of Twin Peaks on a lattice twice as fine, for its two tops: over the rest of it exactly the ground of the plain one (a half step along a triangle's edge lies on that edge), and
    // lit as that is (tw: its step, nL; whole: the plain one, which its mesh is made on but for the tops themselves: tess fine)
    function twin(L) {
      const S = L.S / 2, nx = (L.nx - 1) * 2 + 1, nz = (L.nz - 1) * 2 + 1, H = new Float32Array(nx * nz);
      for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) { const x = L.x0 + i * S, z = L.z0 + j * S; H[k] = TWIN.top(x, z, hL(L, x, z)); }
      return { S, x0: L.x0, z0: L.z0, nx, nz, H, tw: L.S, whole: L };
    }
    // The City's line. Every place over it is drawn on the City's own ground at the line itself, but Daly City's and Brisbane's lattice, four times as wide, cut the hills there short: up to 36 m off the ground the City's side met it with. Those two are read there on the
    // City's lattice, all of it to SEAM_0 past the line, let go into their own by the next of its rows past SEAM_1; from that row (part.j) on they are the ground they were, to the triangle (tess)
    const SEAM_0 = 0.4, SEAM_1 = 3.2, cityS = HOODS.reduce((m, h, i) => h.region === 'sf' && BB[i] ? Math.max(m, BB[i][3]) : m, -Infinity), onLine = G3 ? HOODS.map((h, i) => { const b = BB[i]; return h.region !== 'sf' && !!b && b[1] < cityS + 0.5 && b[3] > cityS + SEAM_1 && HOODS.some((g, k) => g.region === 'sf' && BB[k] && BB[k][3] > cityS - 1 && BB[k][0] < b[2] && BB[k][2] > b[0]); }) : [];
    function seam(C) {
      const S = SF, nx = (C.nx - 1) * 4 + 1, nz = (C.nz - 1) * 4 + 1, H = new Float32Array(nx * nz), j = Math.ceil((cityS + SEAM_1 - C.z0) / SC) * 4, za = cityS + SEAM_0, zb = C.z0 + j * S, w = z => { const t = clamp((zb - z) / (zb - za), 0, 1); return t * t * (3 - 2 * t); };
      for (let q = 0, k = 0; q < nz; q++) { const z = C.z0 + q * S, a = q < j ? w(z) : 0; for (let i = 0; i < nx; i++, k++) { const x = C.x0 + i * S, y = hL(C, x, z); H[k] = a > 0 ? y + (curveT(metres(x, z)) - y) * a : y; } }
      return { S, x0: C.x0, z0: C.z0, nx, nz, H, part: { j, w } };
    }
    // the blocks round place i's, for its lips: near(x, z, r), whether a point is on one or within r of it; line(x, z): whether it is one of the two places' own edge along the City's line
    function beside(i, blocks) {
      const b = BB[i], o = []; blocks.forEach((l, k) => { const q = BB[k]; if (k === i || !q || q[0] > b[2] + 1 || q[2] < b[0] - 1 || q[1] > b[3] + 1 || q[3] < b[1] - 1) return; for (const rs of l || []) { const r = rs[0], c = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of r) { c[0] = Math.min(c[0], p[0]); c[1] = Math.min(c[1], p[1]); c[2] = Math.max(c[2], p[0]); c[3] = Math.max(c[3], p[1]); } o.push({ r, c }); } });
      return { near(x, z, d) { for (const { r, c } of o) { if (x < c[0] - d || x > c[2] + d || z < c[1] - d || z > c[3] + d) continue; let inn = false; for (let k = 0, q = r.length - 1; k < r.length; q = k++) { const ax = r[q][0], az = r[q][1], bx = r[k][0], bz = r[k][1], ux = bx - ax, uz = bz - az; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inn = !inn;
        const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1), 0, 1), ex = ax + ux * t - x, ez = az + uz * t - z; if (ex * ex + ez * ez < d * d) return true; } if (inn) return true; } return false; }, line: (x, z) => !!onLine[i] && z < cityS + 1 };
    }
    HOODS.forEach((hd, i) => {
      const b = BB[i]; if (!b || (REG[hd.region] && REG[hd.region].away)) return;                          // no grid there: a plateau, as before
      // fine: the places the fine grid covers (three tenths of their box or more: the Headlands reach past its edge); the rest by how far from the city they are, and never too coarse for their size
      const ov = Math.max(0, Math.min(b[2], sb[2] - MARGIN) - Math.max(b[0], sb[0] + MARGIN)) * Math.max(0, Math.min(b[3], sb[3] - MARGIN) - Math.max(b[1], sb[1] + MARGIN)), area = (b[2] - b[0]) * (b[3] - b[1]) || 1;
      const inFine = ov / area >= 0.3, d = Math.hypot(hd.cx - SFC[0], hd.cy - SFC[1]), side = Math.sqrt(area);
      let S = inFine ? SF : d < 95 ? 1.6 : d < 230 ? 3.2 : 6.4; while (S > 1.6 && side < 7 * S) S /= 2;
      if (S > 1.6) { let lo = Infinity, hi = -Infinity; for (let q = 0; q <= 8; q++) for (let r = 0; r <= 8; r++) { const v = heightAt(b[0] + (b[2] - b[0]) * q / 8, b[1] + (b[3] - b[1]) * r / 8); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > (d < 260 ? 3.4 : 5.5)) S /= 2; } // hill country is read more closely than a plain
      let L = LAT[i] = lattice(b, S); if (TWIN && inFine && hd.name === 'Twin Peaks') L = LAT[i] = twin(L); fine[i] = inFine ? 1 : 0; near[i] = inFine || d < 95 ? 1 : 0;
      if (inFine) { const st = Math.round(SC / L.S), cnx = (L.nx - 1) / st + 1, cnz = (L.nz - 1) / st + 1, H = new Float32Array(cnx * cnz); for (let j = 0; j < cnz; j++) for (let k = 0; k < cnx; k++) H[j * cnx + k] = L.H[j * st * L.nx + k * st]; FAR[i] = { S: SC, x0: L.x0, z0: L.z0, nx: cnx, nz: cnz, H }; }
      if (onLine[i] && !inFine && S === SC) { FAR[i] = L; L = LAT[i] = seam(L); }   // (from afar, as every place of the City then, on the wide one)
      let lo = Infinity, hi = -Infinity; for (let k = 0; k < L.H.length; k++) { const v = L.H[k]; if (v < lo) lo = v; if (v > hi) hi = v; else if (v !== v) { hi = NaN; break; } } min[i] = lo; max[i] = hi;
      if (!isFinite(hi)) throw new Error('the ground of ' + hd.name + ' is not a number');   // (the map falls back to the plateaus)
    });
    // USE: the lattice each reader of the ground reads (h, ray, drape, fill): the full one, or, for a place with a far mesh whose full
    // mesh could not be made, that far one (coarse below), so that what stands on the place and what is drawn of it agree
    const USE = LAT.slice(), has = i => !!LAT[i], h = (i, x, z) => hL(USE[i], x, z);
    // the blocks of every place, as land.js's buildTiles gives them, the places with a far mesh last (so they can be left undrawn
    // while their full meshes are): tiles[i] also carries edge (the rim as it lies) and, for those, far: true. split: the index
    // count before them
    function buildTiles(o) {
      const S = land.sink(), tiles = new Array(n); let split = 0;
      const one = i => {
        const L = FAR[i] || LAT[i], t = { i, H: L ? max[i] : land.topOf(i), v0: S.n, i0: S.idx.length, tops: [], edge: [], rim: [], pits: [], far: !!FAR[i], relief: !!L }; let hi = -Infinity;
        for (const rings of o.blocks[i] || []) {
          if (!L) { try { const top = land.addBlock(S, rings, t.H, i); t.tops.push(top); t.edge.push(...top); top.forEach(r => t.rim.push(r.map(p => [p[0], t.H, p[1]]))); } catch (e) { /* a ring the triangulator refuses: that piece is left out */ } continue; }
          const pc = addPiece(S, L, rings, i, near[i] ? 2 : 1); t.tops.push(pc.tops); t.edge.push(...pc.tops); t.rim.push(...pc.edge); t.pits.push(...pc.pits);
        }
        if (L && !FAR[i]) { for (let v = t.v0; v < S.n; v++) if (S.kind[v] === KIND.top && S.pos[v * 3 + 1] > hi) hi = S.pos[v * 3 + 1]; if (hi > -Infinity) max[i] = t.H = hi; }   // the top of the piece itself (the lattice reaches past it)
        t.v1 = S.n; t.i1 = S.idx.length; tiles[i] = t;
      };
      for (let i = 0; i < n; i++) if (!FAR[i]) one(i); split = S.idx.length; for (let i = 0; i < n; i++) if (FAR[i]) one(i);
      return { tiles, mesh: S, split };
    }
    // the full piece of a fine place, into a sink of its own: { v0, v1, i0, i1, rim }
    // (a place over the City's line whose own close ground cannot be made is made here of its far one, and the City keeps its own)
    function buildFine(S, i, blocks) {
      if (!LAT[i].part) return piece(S, i, blocks); const at = [S.n, S.idx.length];
      try { return piece(S, i, blocks); } catch (e) { console.warn('3D map, the close relief of ' + HOODS[i].name + ' left out: ' + (e && e.stack || e)); S.n = at[0]; S.idx.length = at[1]; S.pos.length = S.nor.length = at[0] * 3; S.tid.length = S.shade.length = S.kind.length = at[0]; USE[i] = LAT[i] = FAR[i]; return piece(S, i, blocks); }
    }
    function piece(S, i, blocks) {
      const out = { v0: S.n, i0: S.idx.length, rim: [], lips: [] }, by = G3 && (HOODS[i].region === 'sf' || LAT[i].part) ? beside(i, blocks) : null; let hi = -Infinity;
      for (const rings of blocks[i] || []) out.rim.push(...addPiece(S, LAT[i], rings, i, LAT[i].part ? 2 : 1, true, by, out.lips).edge);
      for (let v = out.v0; v < S.n; v++) if (S.kind[v] === KIND.top && S.pos[v * 3 + 1] > hi) hi = S.pos[v * 3 + 1]; if (hi > -Infinity) max[i] = hi;
      out.v1 = S.n; out.i1 = S.idx.length; return out;
    }
    // place i's piece as it is drawn: a run of a mesh's index, a to b, over pos. Its ground is the lattice's own triangles only in whole cells (marked, and there it is hL): in a cell its outline cuts, it is cut another way,
    // as much as 5 m off the lattice's; and over its edge, and over the next place's, lies a lip that is level however the ground slopes. Those are filed (patch). Returns { at(x, z): the height drawn there, -Infinity where none of it lies; any(box): whether any of it there is filed, not the lattice's own; cells(box): how much of the box the lattice's own covers, 2 all, 1 some, 0 none }
    function laid(i, far, pos, idx, a, b) {
      const L0 = far && FAR[i] || USE[i], L = L0.whole || L0, S = L.S, mark = new Uint8Array(L.nx * L.nz), bb = BB[i], P = patch(bb[0] - REACH, bb[1] - REACH, bb[2] + REACH, bb[3] + REACH), e = S * 0.003;
      for (let t = a; t < b; t += 3) {
        const p = idx[t] * 3, q = idx[t + 1] * 3, r = idx[t + 2] * 3; if (p === q || q === r) continue;
        const ax = pos[p], az = pos[p + 2], bx = pos[q], bz = pos[q + 2], cx = pos[r], cz = pos[r + 2], lx = Math.min(ax, bx, cx), lz = Math.min(az, bz, cz), hx = Math.max(ax, bx, cx), hz = Math.max(az, bz, cz);
        if (Math.abs(hx - lx - S) < e && Math.abs(hz - lz - S) < e) {   // (half a cell, cut from its south-west corner to its north-east as hL has it: without its corner by (1, 1), or without that by (0, 0))
          const fi = (lx - L.x0) / S, fj = (lz - L.z0) / S, i0 = Math.round(fi), j0 = Math.round(fj), n = (x, z) => (Math.abs(ax - x) < e && Math.abs(az - z) < e) || (Math.abs(bx - x) < e && Math.abs(bz - z) < e) || (Math.abs(cx - x) < e && Math.abs(cz - z) < e);
          if (Math.abs(fi - i0) < 0.01 && Math.abs(fj - j0) < 0.01 && n(hx, lz) && n(lx, hz) && (n(lx, lz) || n(hx, hz))) { mark[j0 * L.nx + i0] |= n(lx, lz) ? 1 : 2; continue; } }
        P.add(ax, pos[p + 1], az, bx, pos[q + 1], bz, cx, pos[r + 1], cz);
      }
      if (M3D.packed) P.pack();
      const cells = (ax, az, bx, bz) => { let n = 0, m = 0; for (let i = Math.floor((ax - L.x0) / S), i1 = Math.floor((bx - L.x0) / S); i <= i1; i++) for (let j = Math.floor((az - L.z0) / S), j1 = Math.floor((bz - L.z0) / S); j <= j1; j++) { n++; const v = i >= 0 && j >= 0 && i < L.nx && j < L.nz ? mark[j * L.nx + i] : 0; if (v === 3) m += 1; else if (v) m += 0.5; } return m === n ? 2 : m ? 1 : 0; };
      return { any: P.any, cells, at: (x, z) => { const m = P.at(x, z), fx = (x - L.x0) / S, fz = (z - L.z0) / S, i0 = Math.floor(fx), j0 = Math.floor(fz); return i0 >= 0 && j0 >= 0 && i0 < L.nx && j0 < L.nz && mark[j0 * L.nx + i0] & (fx - i0 + fz - j0 <= 1 ? 1 : 2) ? Math.max(m, hL(L, x, z)) : m; } };
    }
    // lines laid on a place's ground: segs [ax, az, bx, bz, ...] cut wherever they cross a line or a diagonal of its lattice, so
    // each piece lies in one triangle. Returns { segs, hs: the height at each end }
    function drape(i, segs) {
      const L = USE[i], S = L.S, out = [], hs = [], ts = [];
      for (let s = 0; s < segs.length; s += 4) {
        const ax = segs[s], az = segs[s + 1], bx = segs[s + 2], bz = segs[s + 3], fa = [(ax - L.x0) / S, (az - L.z0) / S], fb = [(bx - L.x0) / S, (bz - L.z0) / S]; fa.push(fa[0] + fa[1]); fb.push(fb[0] + fb[1]); ts.length = 0;
        for (let q = 0; q < 3; q++) { const lo = Math.min(fa[q], fb[q]), hi = Math.max(fa[q], fb[q]); for (let li = Math.ceil(lo); li <= hi; li++) { const t = (li - fa[q]) / (fb[q] - fa[q]); if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); } }
        ts.sort((u, v) => u - v); ts.push(1); let px = ax, pz = az, ph = hL(L, ax, az);
        for (const t of ts) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t, hh = hL(L, x, z); if (Math.abs(x - px) + Math.abs(z - pz) > 1e-7) { out.push(px, pz, x, z); hs.push(ph, hh); } px = x; pz = z; ph = hh; }
      }
      return { segs: out, hs };
    }
    // a polygon laid on a place's ground (a section's tint): { pos: [x, y, z, ...], idx }
    function fill(i, ring) {
      const L = USE[i]; let a = 0; for (let k = 0, q = ring.length - 1; k < ring.length; q = k++) a += ring[q][0] * ring[k][1] - ring[k][0] * ring[q][1];
      const t = tess(L, [a > 0 ? ring : ring.slice().reverse()]), pos = [], idx = [];
      for (let v = 0; v < t.P.length; v += 2) pos.push(t.P[v], hL(L, t.P[v], t.P[v + 1]), t.P[v + 1]);
      for (let k = 0; k < t.T.length; k += 3) idx.push(t.T[k], t.T[k + 2], t.T[k + 1]);
      return { pos, idx };
    }
    // where a ray first goes under place i's ground between ta and tb (the point (ox, oy, oz) + t (dx, dy, dz); the ground stands
    // lift higher and is stretched by vex, as the scene draws it): walked from one line or diagonal of the lattice to the next, so
    // within each step the ground is one triangle and the crossing is exact. -1: it stays above
    function ray(i, ox, oy, oz, dx, dy, dz, ta, tb, lift, vex) {
      const L = USE[i], S = L.S, g = t => oy + dy * t - (hL(L, ox + dx * t, oz + dz * t) + lift) * vex; let t = ta, gp = g(t); if (gp <= 0) return ta;
      const a0 = (ox - L.x0) / S, a1 = (oz - L.z0) / S, a2 = a0 + a1, d0 = dx / S, d1 = dz / S, d2 = d0 + d1;
      const next = (a, d) => { if (Math.abs(d) < 1e-12) return Infinity; const v = a + d * t, k = d > 0 ? Math.floor(v + 1e-9) + 1 : Math.ceil(v - 1e-9) - 1; return (k - a) / d; };
      for (let q = 0; q < 30000; q++) {
        let tn = Math.min(next(a0, d0), next(a1, d1), next(a2, d2)); if (!(tn < tb)) tn = tb; const gn = g(tn);
        if (gn <= 0) return t + (tn - t) * gp / (gp - gn); if (tn >= tb) return -1; t = tn; gp = gn;
      }
      return -1;
    }
    const fineList = []; for (let i = 0; i < n; i++) if (FAR[i]) fineList.push(i);
    // the full meshes failed as they were made: the places with a far mesh keep it, and from here on their ground is read from it
    // (and their highest point is the far lattice's own)
    function coarse() { for (const i of fineList) { const F = FAR[i]; USE[i] = F; let hi = -Infinity; for (let k = 0; k < F.H.length; k++) if (F.H[k] > hi) hi = F.H[k]; max[i] = hi; } }
    return { heightAt, has, h, max, min, shelves: (S, i, lips, near) => shelves(S, LAT[i], lips, near), fine, fineList, step: i => USE[i].part ? SC : USE[i].S, reach: G3 ? 1 : 0.3, ray, buildTiles, buildFine, laid, drape, fill, coarse, lattices: LAT };
  }

  M3D.relief = { make, tess, curve, KH, KP, M0, G3, lipEnd, patch };
})();
