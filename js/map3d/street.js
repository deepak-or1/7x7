// Seven by Seven, the 3D map: life on the streets, seen only close in. Loaded only when the 3D map is wanted (index.html), after js/map3d/roads.js.
// What stands on a street: parked cars along the kerbs and a few in the lanes, crossings at the corners of the big streets, street trees and palms in
// rows, lamp posts, people, Market Street's old streetcars, the streetcars' tracks and the wires over them and over the trolleybuses' streets, the cable cars' rails, and in downtown Oakland and on the Las Vegas
// Strip, whose ground paints no streets, the asphalt itself. Everything stands still (the map sleeps at rest) and in the same place on every visit:
// where a thing stands comes from the street's own data, never from the clock.
// The streets: the highways that are streets in the rest of the Bay (El Camino Real: cars and lamps), San Francisco's surveyed centrelines (js/map3d/garden-worker.js, read by plan), the big streets drawn as ribbons (js/map3d/roads.js
// streets), the Strip's boulevard (js/map3d/models.js city) and downtown Oakland's grid (OAK below, read off the gaps between the real buildings).
// Two halves, as the fabric has. make(env) decides what stands where: plain numbers by square of the map (a chunk), no THREE in it; gl(THREE, U)
// draws: one instanced mesh a kind (cars, streetcars and buses, lamp posts, palms, people, and everything flat on the road with the wires over it), filled again as the camera moves.
// ?m3d-street=off: none of it; a: the calm version, fewer cars and trees; b (the default): the full one. ?m3d-people=off, ?m3d-wires=off: it without the people, without the wires
// and their posts. The wires and tracks: js/map3d/wiredata.js, from OpenStreetMap (tools/wires3d.js); the busy parts of town and the squares (BUSY, SQUARES) are set by hand.
// World frame: x = map x, z = map y (south), y = up; a unit is about 143 m. A street's right: (-tz, tx) for a heading (tx, tz).
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const K = 1 / land.UNIT_M, HV = M3D.hx(), CS = 1.5, NS = 12, NM = 12, NT = 8;   // a chunk's side; numbers per thing that stands, per flat mark, per tree (as js/map3d/parks.js)
  const MODE = (m => m ? m[1] : 'b')(/[?&]m3d-street=(off|a|b)(?:&|$)/.exec(location.search)), FULL = MODE !== 'a';
  const PEOPLE = !/[?&]m3d-people=off(?:&|$)/.test(location.search), WIRES = !/[?&]m3d-wires=off(?:&|$)/.test(location.search);
  const DEN = FULL ? { park: 0.72, alley: 0.4, lane: 0.30, tree: 0.42 } : { park: 0.42, alley: 0.2, lane: 0.55, tree: 0.24 };   // the share of kerb places taken; the units between two cars in a lane; the share of small streets with trees
  const FADE = [8.5, 12], BED = [26, 40];         // the camera's distances over which a thing (and the asphalt of BED's streets) goes
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix32 = (a, b, c) => { let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // the cars' colours (linear): mostly white, silver, grey and black, as on a real kerb, and a few muted ones
  const PAINT = [[.80, .79, .75], [.80, .79, .75], [.80, .79, .75], [.56, .58, .59], [.56, .58, .59], [.30, .33, .36], [.10, .115, .14], [.10, .115, .14], [.09, .20, .40], [.52, .09, .055], [.52, .09, .055], [.15, .30, .22], [.60, .47, .28], [.20, .42, .52], [.70, .33, .09]];
  const TAXI = [.86, .52, .05], TRAMS = [[.055, .22, .15], [.72, .22, .035], [.055, .22, .15], [.50, .055, .04], [.08, .20, .36]], BUS = [.66, .66, .63], CABLE = [.30, .04, .035];
  // Market Street, by a line along it [lon, lat]: a street of the data that runs within `tol` of it is it
  const NAMED = [{ id: 'market', tol: 0.17, pts: [[-122.3947, 37.7946], [-122.4351, 37.7626]] }];
  // where many people are on foot: [lon, lat, how far round in metres, how busy (1: as Market Street)], and the squares they stand about in [lon, lat, its radius in metres, how many]
  const BUSY = [[-122.4067, 37.7945, 330, 1], [-122.4075, 37.7878, 380, 1], [-122.4006, 37.7925, 480, .7], [-122.4092, 37.7995, 300, .75], [-122.4150, 37.8080, 520, .8], [-122.3945, 37.7950, 330, .9], [-122.4185, 37.7640, 260, .6], [-122.4210, 37.7600, 420, .55], [-122.4350, 37.7615, 260, .7], [-122.4245, 37.7765, 220, .6], [-122.4475, 37.7700, 380, .6], [-122.4335, 37.7885, 320, .5], [-122.4370, 37.8003, 330, .5], [-122.4137, 37.7800, 300, .6], [-122.4300, 37.7852, 220, .5], [-122.4030, 37.7850, 330, .7], [-122.4655, 37.7638, 230, .5]];
  const SQUARES = [[-122.4075, 37.7880, 45, 60], [-122.3950, 37.7953, 55, 46], [-122.3937, 37.7951, 40, 34], [-122.4139, 37.7800, 45, 32], [-122.4176, 37.7795, 75, 34], [-122.4051, 37.7948, 34, 34], [-122.4101, 37.8007, 60, 34], [-122.4026, 37.7852, 55, 32], [-122.4270, 37.7597, 120, 60], [-122.4243, 37.7763, 28, 14], [-122.4080, 37.7846, 25, 22], [-122.2725, 37.8052, 45, 30]];
  const WEAR = [[.055, .07, .12], [.055, .07, .12], [.03, .032, .04], [.03, .032, .04], [.33, .35, .38], [.70, .68, .63], [.70, .68, .63], [.52, .07, .05], [.72, .30, .05], [.10, .24, .42], [.13, .28, .19], [.74, .52, .13], [.42, .30, .19], [.45, .17, .28]];
  const EMB = [[-122.3880, 37.7815], [-122.3885, 37.7885], [-122.3922, 37.7938], [-122.3965, 37.7985], [-122.4035, 37.8065], [-122.4100, 37.8083]];   // the Embarcadero, for its palms
  // downtown Oakland's grid, read off the straight gaps the real buildings leave (js/map3d/buildings.js): the corner of Broadway and 14th Street, the angle of the
  // numbered streets, then each avenue [across, from, to, half its roadway, big] and each numbered street the same, in map units from that corner
  const OAK = { at: [522.34, 828.07], deg: 26.3,
    av: [[0.06, -3.5, 4.1, 0.074, 1], [0.88, -2.9, 3.9, 0.056, 0], [1.69, -2.9, 3.9, 0.056, 0], [2.49, -2.9, 3.9, 0.056, 0], [3.30, -1.2, 3.9, 0.056, 0], [-0.82, 1.28, 3.9, 0.056, 0], [-1.65, -1.92, 3.9, 0.056, 0], [-2.44, -1.92, 3.9, 0.056, 0]],
    nu: [[0.10, -2.6, 3.42, 0.066, 1], [0.70, -2.6, 3.42, 0.056, 0], [1.28, -2.6, 3.42, 0.056, 0], [1.88, -2.6, 3.42, 0.056, 0], [2.47, -2.6, 3.42, 0.056, 0], [3.08, -2.6, 3.42, 0.056, 0], [3.67, -2.6, 3.42, 0.056, 0], [-0.68, 0.06, 3.42, 0.056, 0], [-1.16, 0.06, 3.42, 0.056, 0], [-1.92, 0.06, 2.6, 0.056, 0], [-2.90, 0.06, 2.6, 0.056, 0]] };
  // San Francisco's road tunnels under a hill, mouth to mouth [lon, lat]: Broadway's and Stockton Street's. The centrelines hold each as a long line without a corner
  // (beside the streets on the hill, which are lines of their own): nothing stands on it between its mouths
  const TUNNELS = [[[-122.4109, 37.7973], [-122.4188, 37.7963]], [[-122.4071, 37.7904], [-122.4077, 37.7931]]], LONG = 2.6;   // LONG: a street longer than this is laid in pieces, each filed in its own square
  const SFB = [365, 795, 460, 908];               // San Francisco's box
  const SFH = 0.0605, WALK = 0.022;               // half a San Francisco street's roadway, as the ground paints it (js/map3d/fabric.js); a drawn sidewalk's width
  const WEST = 412;                               // west of here, the Sunset and the Richmond: few street trees, as in life
  const CAR = 4.5 * K, SLOT = 6.3 * K;

  // is a circle on a street of downtown Oakland's grid: what the made-up houses keep off (js/map3d.js road). From the table alone, so the answer is the same before the plan as after
  const OA = OAK.deg * Math.PI / 180, OC = Math.cos(OA), OS = Math.sin(OA);
  const oakEdge = (x, z) => { const dx = x - OAK.at[0], dz = z - OAK.at[1]; let m = 1; if (dx * dx + dz * dz > 40) return m; const u = dx * OC + dz * OS, v = dz * OC - dx * OS; for (const [f, a, b, h] of OAK.av) if (v > a && v < b) m = Math.min(m, Math.abs(u - f) - h); for (const [f, a, b, h] of OAK.nu) if (u > a && u < b) m = Math.min(m, Math.abs(v - f) - h); return m; };
  const oak = (x, z, r) => { const dx = x - OAK.at[0], dz = z - OAK.at[1]; if (dx * dx + dz * dz > 40) return false; const u = dx * OC + dz * OS, v = dz * OC - dx * OS; for (const [f, a, b, h] of OAK.av) if (Math.abs(u - f) < h + WALK + r && v > a - r && v < b + r) return true; for (const [f, a, b, h] of OAK.nu) if (Math.abs(v - f) < h + WALK + r && u > a - r && u < b + r) return true; return false; };

  // env: { lines(): the ribbons are made, or there are none to come; marks(): San Francisco's street paint has been made too, so gives can be asked; hood(x, z): the place at a point or -1; hAt(i, x, z): its ground; solid(x, z, r): a real building there; blocked(x, z, r, own): a landmark's model, a park, a highway (own 1: no highway or park; 2: no park, nor a highway that is a street),
  // water; streets(): the ribbons of js/map3d/roads.js; wires: js/map3d/wiredata.js or null; gives(x, z, ox, oz): a ribbon's point, its edges at (ox, oz) to its two sides, gives way to the painted ground; strip: the boulevard's points; bytes: the
  // centrelines (Uint8Array), city: their frame }
  function make(env) {
    const proj = land.proj, cells = new Map(), net = { ready: false, out: false, full: false, roads: 0, chunk, box: (ix, iz) => { const l = cells.get(ix * 65536 + iz); return l && l.length ? l.box : null; }, beds: [], CS }, key = (x, z) => Math.floor(x / CS) * 65536 + Math.floor(z / CS);
    const named = NAMED.map(n => ({ id: n.id, tol: n.tol, p: n.pts.map(proj) })), busyAt = BUSY.map(b => [...proj(b), b[2] * K, b[3]]), emb = EMB.map(proj), tuns = TUNNELS.map(t => t.map(proj));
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
    // (ready: the Strip and Oakland, their ground painted by nothing else; out: with the highways that are streets in the rest of the Bay, once env.lines(): the ribbons are made; full: San Francisco too, once env.marks(): its painted streets are known)
    net.plan = (function* () { tY = now(); strip(); squares(); yield* rest(); yield* oakland(); net.ready = true; yield; while (!env.lines()) yield; tY = now(); if (!env.marks()) { yield* rest(); yield* ribbons(true); net.out = true; yield; while (!env.marks()) yield; tY = now(); }
      yield* wired(); if (env.bytes) yield* survey(env.bytes, env.city); yield* ribbons(false); yield* tracks(); net.full = true; if (!net.out) { yield; tY = now(); yield* ribbons(true); net.out = true; } })();

    net.oakland = oakland;   // (asked for again, a generator, when what it is cut by has changed: js/map3d.js stStep)

    // points along lines, each with its line's direction, by square of the map: note files one; beside: is one of them abreast of a point, of a line that runs the same way
    // (or the other), within `tol` across. laid: along the streets something stands on
    const laid = new Map(), nk = (x, z) => Math.floor(x * 4) * 65536 + Math.floor(z * 4);
    function note(M, x, z, dx, dz, w) { const k = nk(x, z), l = M.get(k); if (l) l.push(x, z, dx, dz, w); else M.set(k, [x, z, dx, dz, w]); }
    function beside(M, x, z, dx, dz, tol) { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = M.get(nk(x + a / 4, z + b / 4)); if (l) for (let q = 0; q < l.length; q += 5) { const ox = l[q] - x, oz = l[q + 1] - z; if (Math.abs(ox * dx + oz * dz) < .06 && Math.abs(oz * dx - ox * dz) < tol + l[q + 4] && Math.abs(l[q + 2] * dx + l[q + 3] * dz) > .9) return true; } } return false; }
    const lay = R => { claim(R); if (R) for (let s = .04; s < R.L; s += .08) { const p = pos(R, s); note(laid, p[0], p[1], p[2], p[3], R.Y ? 0 : R.wide ? R.half : .1); } };

    // every roadway the ground paints and every ribbon laid on it, by square of the map: edge(x, z) is how far a point is from the nearest one's edge (less than 0: on it; .05: further
    // than that from any), so no tree, lamp post or parked car stands on a roadway of another street than its own
    const paved = new Map(), taken = new Map(); function pave(ax, az, bx, bz, h, M = paved, no = h) { const e = h + .05; for (let i = Math.floor((Math.min(ax, bx) - e) * 4); i <= Math.floor((Math.max(ax, bx) + e) * 4); i++) for (let j = Math.floor((Math.min(az, bz) - e) * 4); j <= Math.floor((Math.max(az, bz) + e) * 4); j++) { const k = i * 65536 + j, l = M.get(k); if (l) l.push(ax, az, bx, bz, no); else M.set(k, [ax, az, bx, bz, no]); } }
    const edge = (x, z) => { let m = Math.min(.05, oakEdge(x, z)); const l = paved.get(Math.floor(x * 4) * 65536 + Math.floor(z * 4)); if (l) for (let q = 0; q < l.length; q += 5) { const dx = l[q + 2] - l[q], dz = l[q + 3] - l[q + 1], l2 = dx * dx + dz * dz || 1e-12, t = clamp(((x - l[q]) * dx + (z - l[q + 1]) * dz) / l2, 0, 1), d = Math.hypot(l[q] + dx * t - x, l[q + 1] + dz * t - z) - l[q + 4]; if (d < m) m = d; } return m; };
    // the roadway cars may stand on, street by street in the order they are laid (its corners left out): where two overlap, as at the mouth of a street on a ribbon or where a road's two ways run close, the
    // later one's cars leave the first's free (first), so no two stand in each other
    const own = []; function claim(R) { if (!R) return; R.no = own.push(R); const a = R.s0, b = R.L - R.s1; let p = pos(R, a); for (let i = 1; i <= R.n; i++) { const s = i < R.n ? Math.min(b, R.S[i]) : b; if (s <= a) continue; const q = pos(R, s); pave(p[0], p[1], q[0], q[1], R.half, taken, R.no); p = q; if (s >= b) break; } }
    const first = (x, z, R) => { const l = R.no && taken.get(Math.floor(x * 4) * 65536 + Math.floor(z * 4)); if (l) for (let q = 0; q < l.length; q += 5) { const n = l[q + 4]; if (n >= R.no) continue; const dx = l[q + 2] - l[q], dz = l[q + 3] - l[q + 1], l2 = dx * dx + dz * dz || 1e-12, t = ((x - l[q]) * dx + (z - l[q + 1]) * dz) / l2; if (t > -.02 && t < 1.02 && Math.hypot(l[q] + dx * t - x, l[q + 1] + dz * t - z) < own[n - 1].half + .003) return false; } return true; };
    net.edge = edge; let heads = null; const streets = () => heads || (heads = env.streets ? env.streets() : []);   // (heads: the ribbons, asked for once)
    const busy = (x, z) => { let m = 0; for (const b of busyAt) { const d = Math.hypot(x - b[0], z - b[1]) / b[2]; if (d < 1) m = Math.max(m, b[3] * Math.min(1, (1 - d) * 2.5)); } return m; };

    // the streets with wires over them or tracks in them (js/map3d/wiredata.js): lines of three kinds, 0 trolleybus wires, 1 a streetcar's track, 2 a cable car's. wired reads them;
    // over(R): what a street has of them, a bit a kind: that whose line runs along it for most of its length; tracks: the streetcars' lines themselves (Market Street's own are its rails: market), which run on from street to street and between two roadways
    const LW = [new Map(), new Map(), new Map()], onTrack = new Map(), before = new Map(), ribs = new Map(), lines1 = [];
    function* wired() {
      const D = env.wires; if (!D) return; const s = atob(D.data), kx = 111320 * Math.cos(D.origin[1] * Math.PI / 180); let i = 0, x = 0, y = 0; const uv = () => { let v = 0, m = 1, b; do { b = s.charCodeAt(i++); v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
      while (i < s.length) { const h = uv(), kind = h % 3, n = (h - kind) / 3, P = []; if (n > 5000) throw new Error('the wires could not be read'); for (let q = 0; q < n; q++) { x += sv(); y += sv(); P.push(proj([D.origin[0] + x / kx, D.origin[1] + y / 111320])); } if (kind === 1) lines1.push(P);
        for (let q = 1; q < n; q++) { const [ax, az] = P[q - 1], dx = P[q][0] - ax, dz = P[q][1] - az, l = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(l / .08)); if (l) for (let e = 0; e < m; e++) { if (late()) yield* rest(); note(LW[kind], ax + dx * e / m, az + dz * e / m, dx / l, dz / l, 0); } } }
    }
    function over(R, tol, tol1) { if (!R || !env.wires) return R; const n = Math.max(3, Math.ceil(R.L / .15)), hit = [0, 0, 0]; for (let q = 0; q < n; q++) { const p = pos(R, R.L * (q + .5) / n); for (let k = 0; k < 3; k++) if (LW[k].size && beside(LW[k], p[0], p[1], p[2], p[3], k ? tol1 : tol)) hit[k]++; } R.over = 0; for (let k = 0; k < 3; k++) if (hit[k] > n * .6) R.over |= 1 << k;
      if (R.over & 2) for (let s = .04; s < R.L; s += .08) { const p = pos(R, s); note(onTrack, p[0], p[1], p[2], p[3], .03); } return R; }
    function* tracks() { for (const P of lines1) { const X = [P[0][0]], Z = [P[0][1]]; for (let q = 1; q < P.length; q++) { const [ax, az] = P[q - 1], dx = P[q][0] - ax, dz = P[q][1] - az, m = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .1)); for (let e = 1; e <= m; e++) { X.push(ax + dx * e / m); Z.push(az + dz * e / m); } }
        const mkt = named.find(q => q.id === 'market');
        let a = -1, l = 0; for (let q = 0; q < X.length; q++) { if (late()) yield* rest(); let ok = q + 1 < X.length; if (ok) { const x = (X[q] + X[q + 1]) / 2, z = (Z[q] + Z[q + 1]) / 2, dx = X[q + 1] - X[q], dz = Z[q + 1] - Z[q], d = Math.hypot(dx, dz) || 1, on = mkt && toLine(mkt.p, x, z); ok = !on || on[0] > .08 || Math.abs(on[1] * dx + on[2] * dz) / d < .9; if (ok) l += d; }
          if (ok) { if (a < 0) a = q; continue; } if (a >= 0 && l > .9) for (let n = Math.ceil((q - a) / 12), e = 0; e < n; e++) { const f = a + Math.round((q - a) * e / n), t = a + Math.round((q - a) * (e + 1) / n); road({ X: X.slice(f, t + 1), Z: Z.slice(f, t + 1), half: .024, id: 'track', over: 2 }); } a = -1; l = 0; } } }   // (not a turn from one street into another: a short one)

    // the squares people stand about in: filed as streets are, so each stands in its own square of the map
    function squares() { if (PEOPLE) for (const [lon, lat, m, n] of SQUARES) { const p = proj([lon, lat]), r = m * K; road({ X: [p[0] - r, p[0] + r], Z: [p[1], p[1]], half: r, id: 'square', many: n }); } }

    // San Francisco's centrelines, joined from corner to corner, each end set back clear of the streets it meets; the two roadways of a wide street, side by side, made one
    // (the rules of the road paint, js/map3d/garden-worker.js roadPaint, so what stands on a street agrees with its painted lines)
    function* survey(B, city) {
      const get = i => B[i] | (B[i + 1] << 8), U = city.unit, ids = new Map(), NX = [], NZ = [], adj = [], E = [], seen = new Set();
      const node = (x, z) => { const k = x * 65536 + z; let i = ids.get(k); if (i === undefined) { ids.set(k, i = NX.length); NX.push(city.left + x / U); NZ.push(city.top + z / U); adj.push([]); } return i; };
      for (let i = 0; i + 8 < B.length; i += 9) { const a = node(get(i), get(i + 2)), b = node(get(i + 4), get(i + 6)), k = Math.min(a, b) * 1e6 + Math.max(a, b); if (a === b || seen.has(k)) continue; seen.add(k); adj[a].push(E.length); adj[b].push(E.length); E.push([a, b, B[i + 8]]); pave(NX[a], NZ[a], NX[b], NZ[b], SFH + (B[i + 8] === 3 ? .012 : B[i + 8] === 4 ? .006 : 0)); if (!(i % 576) && late()) yield* rest(); }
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
      for (const c of big) { if (late()) yield* rest(); const m = Math.max(2, Math.ceil(c.L / .06)), Q = [], O = [], V = []; let hit = 0, sgn = 0;
        for (let i = 0; i <= m; i++) { const t = c.L * i / m, p = point(c, t), q = point(c, Math.min(c.L, t + .03)), r = point(c, Math.max(0, t - .03)), l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1, nx = (q[1] - r[1]) / l, nz = (r[0] - q[0]) / l; let off = 0, near = .04;
          for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of cell.get(ck(p[0] + a, p[1] + b)) || []) { if (o[2] === c) continue; const x = o[0] - p[0], z = o[1] - p[1], w = x * nx + z * nz, u = Math.abs(x * nz - z * nx); if (Math.abs(w) < .2 && Math.abs(w) > .015 && u < near) { near = u; off = w; } }
          if (off) { hit++; sgn += off * (nx + nz * .5 > 0 ? 1 : -1); O.push(off); } V.push(off); Q.push([p[0], p[1], nx, nz]); }
        if (hit < (m + 1) * .6) continue; O.sort((a, b) => a - b); const u = O[O.length >> 1]; if (Math.abs(u) > .115) { c.one = u > 0 ? 1 : -1; continue; }   // (u > 0: the other roadway on the left of the line as drawn, so its cars go the way it is drawn)
        if (sgn < 0) { c.skip = true; continue; }
        // (halfway to the other where it is beside, so the middle is straight although the two draw together at the corners; at a corner they share, there; else as at the points beside it)
        for (let i = 0; i <= m; i++) if (!V[i] || V[i] * u < 0) { let a = i, b = i; while (a >= 0 && !(V[a] * u > 0)) a--; while (b <= m && !(V[b] * u > 0)) b++; V[i] = a < 0 && b > m ? u : a < 0 ? V[b] * (i / b) : b > m ? V[a] * ((m - i) / (m - a)) : lerp(V[a], V[b], (i - a) / (b - a)); }
        const F = V.map((v, i) => i && i < m ? (V[i - 1] + v * 2 + V[i + 1]) / 4 : v); c.X = Q.map((q, i) => q[0] + q[2] * F[i] / 2); c.Z = Q.map((q, i) => q[1] + q[3] * F[i] / 2); c.S = Q.map((q, i) => c.L * i / m); c.wide = Math.abs(u) / 2; }
      // where a big street is drawn as a ribbon (js/map3d/roads.js), and does not give way to the painted ground: there what stands on it is the ribbon's (ribbons, below)
      streets(); yield* rest();
      for (const r of heads) { if (r.trunk) continue; r.own = new Uint8Array(r.X.length); const e = Math.max(r.hw, .06) + .03; let was = false; for (let i = 0; i < r.X.length; i++) { const g = env.gives(r.X[i], r.Z[i], r.NX[i] * e, r.NZ[i] * e), both = g && was; was = g; if (!i || both) continue;   // (it gives way between two of its points where it does at both: js/map3d.js rdGive)
          const dx = r.X[i] - r.X[i - 1], dz = r.Z[i] - r.Z[i - 1], l = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(l / .08)); r.own[i - 1] = 1; pave(r.X[i - 1], r.Z[i - 1], r.X[i], r.Z[i], r.hw); if (l) for (let q = 0; q < m; q++) { if (late()) yield* rest(); note(ribs, r.X[i - 1] + dx * q / m, r.Z[i - 1] + dz * q / m, dx / l, dz / l, 0); } } }
      // the stretches of a street that are its own, [from, to] along it: not where it is a ribbon's, nor in a tunnel
      const own = c => { const m = Math.max(3, Math.ceil(c.L / .1)), out = [], T = c.L > 2.2 ? tuns : []; let a = -1; for (let i = 0; i <= m; i++) { let ok = i < m; if (ok) { const t = c.L * (i + .5) / m, p = point(c, t), q = point(c, Math.min(c.L, t + .03)), r = point(c, Math.max(0, t - .03)), l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1; ok = !beside(ribs, p[0], p[1], (q[0] - r[0]) / l, (q[1] - r[1]) / l, .13) && !T.some(t => toLine(t, p[0], p[1])[0] < .13); }
        if (ok) { if (a < 0) a = i; } else if (a >= 0) { if (i - a === m || (i - a) * c.L / m > .25) out.push([c.L * a / m, c.L * i / m]); a = -1; } } return out; };
      const mk = []; for (const c of C) { if (late()) yield* rest(); if (c.skip || c.L < .1) continue; const p = point(c, c.L / 2), a = [c.X[0], c.Z[0]], b = [c.X[c.X.length - 1], c.Z[c.Z.length - 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (c.L > 1.12 * d && c.L < 2.2) continue;   // (a street that winds, as Lombard's crooked block does: nothing on it)
        const O = own(c); if (!O.length) continue;
        let id = '', dir = d ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [1, 0]; for (const N of named) { const l = toLine(N.p, p[0], p[1]); if (l[0] < N.tol && Math.abs(l[1] * dir[0] + l[2] * dir[1]) > .97) { id = N.id; break; } }
        if (id === 'market') { if (c.type <= 4 && O.reduce((n, o) => n + o[1] - o[0], 0) > c.L / 2) mk.push(c); continue; }
        for (const [f, t] of O) { const n = t - f > LONG ? Math.ceil((t - f) / 2.4) : 1; for (let q = 0; q < n; q++) { const e0 = lerp(f, t, q / n), e1 = lerp(f, t, (q + 1) / n), at0 = e0 < 1e-6, at1 = e1 > c.L - 1e-6; let X = c.X, Z = c.Z;
          if (!at0 || !at1) { X = []; Z = []; const put = p => { X.push(p[0]); Z.push(p[1]); }; put(point(c, e0)); c.S.forEach((v, i) => { if (v > e0 + .002 && v < e1 - .002) put([c.X[i], c.Z[i]]); }); put(point(c, e1)); }
          lay(over(road({ X, Z, half: half(c) + (c.wide || 0), wide: !!c.wide, big: c.type <= 4, s0: at0 ? c.s[0] : 0, s1: at1 ? c.s[1] : 0, w0: at0 && c.w[0], w1: at1 && c.w[1], one: c.one || 0, id, cls: c.type }), .07 + (c.wide || 0), c.one ? .03 : .06 + (c.wide || 0) / 2)); } } }
      market(mk);
    }
    // Market Street: dead straight in life, its roadways' lines not quite, so each block is laid on the one line through them all, and the two tracks run
    // along it from end to end, through the corners
    function market(L) {
      const Q = L.filter(c => c.wide).map(c => { const k = c.X.length >> 1; return [c.X[k], c.Z[k]]; }); if (Q.length < 3) return; let mx = 0, mz = 0, a = 0, b = 0, d = 0; for (const q of Q) { mx += q[0] / Q.length; mz += q[1] / Q.length; } for (const q of Q) { const x = q[0] - mx, z = q[1] - mz; a += x * x; b += x * z; d += z * z; }
      const t = Math.atan2(2 * b, a - d) / 2, ux = Math.cos(t), uz = Math.sin(t), on = (x, z) => (x - mx) * ux + (z - mz) * uz; let lo = Infinity, hi = -Infinity;
      for (const c of L) { const n = c.X.length - 1, p = on(c.X[0], c.Z[0]), q = on(c.X[n], c.Z[n]); lo = Math.min(lo, p, q); hi = Math.max(hi, p, q); lay(over(road({ X: [mx + ux * p, mx + ux * q], Z: [mz + uz * p, mz + uz * q], half: .099, big: true, s0: c.s[0], s1: c.s[1], w0: c.w[0], w1: c.w[1], id: 'market', cls: c.type }), .15, .12)); }
      for (let p = lo; p < hi; p += 1.2) { const q = Math.min(hi, p + 1.2); road({ X: [mx + ux * p, mx + ux * q], Z: [mz + uz * p, mz + uz * q], half: .099, id: 'rail' }); }
    }
    // the big streets drawn as ribbons, and the highways that are streets (js/map3d/roads.js streets): their own heights; in pieces, so each stands in its own square
    function* ribbons(out) {   // (out: those outside San Francisco; else those in it)
      streets(); yield* rest();
      for (const r of heads) { if (late()) yield* rest(); const m0 = r.X.length >> 1; if (out !== (r.trunk && !(r.X[m0] > SFB[0] && r.Z[m0] > SFB[1] && r.X[m0] < SFB[2] && r.Z[m0] < SFB[3]))) continue; if (r.trunk && r.full) { const g = r.full(); let q; while (!(q = g.next()).done) if (late()) yield* rest(); [r.X, r.Z, r.Y] = q.value; } const X = [], Z = [], Y = [], at = [], sp = r.trunk ? .5 : .1; for (let i = 0; i < r.X.length; i++) { if (i) { const l = Math.hypot(r.X[i] - r.X[i - 1], r.Z[i] - r.Z[i - 1]), m = Math.ceil(l / sp); for (let q = 1; q < m; q++) { X.push(lerp(r.X[i - 1], r.X[i], q / m)); Z.push(lerp(r.Z[i - 1], r.Z[i], q / m)); Y.push(lerp(r.Y[i - 1], r.Y[i], q / m)); at.push(i - 1); } } at.push(i); X.push(r.X[i]); Z.push(r.Z[i]); Y.push(r.Y[i]); }
        // (the other roadway: one going the other way within .7 of the middle of it)
        const m = X.length >> 1, mx = X[m], mz = Z[m], hx = X[X.length - 1] - X[0], hz = Z[Z.length - 1] - Z[0], hl = Math.hypot(hx, hz) || 1; let one = 0; for (const o of heads) { if (o === r) continue; for (let i = 1; i < o.X.length && !one; i++) { const ax = o.X[i - 1], az = o.Z[i - 1], dx = o.X[i] - ax, dz = o.Z[i] - az, l = Math.hypot(dx, dz) || 1, t = clamp(((mx - ax) * dx + (mz - az) * dz) / (l * l), 0, 1), d = Math.hypot(ax + dx * t - mx, az + dz * t - mz); if (d < .7 && d > .03 && (dx * hx + dz * hz) / l / hl < -.8) one = 1; } if (one) break; }
        // (laid where the ribbon is what is drawn, and where nothing of the survey is laid under it; not twice where a road's two ways are both drawn down its middle)
        const free = new Uint8Array(X.length), done = []; for (let i = 0; i + 1 < X.length; i++) { if (late()) yield* rest(); const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], l = Math.hypot(dx, dz); const x = (X[i] + X[i + 1]) / 2, z = (Z[i] + Z[i + 1]) / 2; free[i] = l && (r.trunk || ((r.own && r.own[at[i]]) || !beside(laid, x, z, dx / l, dz / l, .04)) && !beside(before, x, z, dx / l, dz / l, .03)) ? 1 : 0; }
        for (let i = 0; i + 1 < X.length;) { if (!free[i]) { i++; continue; } let j = i, l = 0; while (j < X.length - 1 && free[j] && (l < 1.2 || !j)) { l += Math.hypot(X[j + 1] - X[j], Z[j + 1] - Z[j]); j++; } if (l > .08 || r.trunk) { const p = [(X[i] + X[j]) / 2, (Z[i] + Z[j]) / 2], e = toLine(emb, p[0], p[1]);
          done.push(over(road({ X: X.slice(i, j + 1), Z: Z.slice(i, j + 1), Y: Y.slice(i, j + 1), half: r.hw, big: true, one, lanes: r.lanes, id: r.trunk ? 'trunk' : e[0] < .45 ? 'emb' : 'rib', lift: .0015, rib: r.trunk || !r.own ? null : r, at: at.slice(i, j + 1) }), .1, .03)); if (r.trunk) for (let q = i; q < j; q++) pave(X[q], Z[q], X[q + 1], Z[q + 1], r.hw); } i = j; }
        done.forEach(claim); if (!r.trunk) for (const R of done) if (R) for (let s = .04; s < R.L; s += .08) { const p = pos(R, s); note(before, p[0], p[1], p[2], p[3], 0); } }
    }
    // the Las Vegas Strip: the boulevard js/map3d/models.js draws, .28 wide, its top .035 over the ground at each of its points; where the ground between two of them stands higher
    // (by Harrah's) it would be buried, so the asphalt and all that stands on it go over the ground there. M3D.lvRoad: the Strip draws its own road, palms and cars (js/map3d/icons-lv2.js): lamp posts and people alone, at its kerb
    function strip() {
      const P = env.strip || [], lv = !!M3D.lvRoad, up = (x, z, nx, nz) => { let m = -Infinity; for (const e of [-.135, -.07, 0, .07, .135]) m = Math.max(m, env.ground(x + nx * e, z + nz * e)); return m; };
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], ya = env.ground(a[0], a[1]) + .035, yb = env.ground(b[0], b[1]) + .035, h = env.hood(a[0], a[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 1.2)), nx = (a[1] - b[1]) / l, nz = (b[0] - a[0]) / l; if (h < 0) continue;
        for (let q = 0; q < m; q++) { const X = [], Z = [], Y = []; for (let e = 0; e <= 4; e++) { const t = (q + e / 4) / m, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); X.push(x); Z.push(z); Y.push(lv ? env.ground(x, z) + .007 : Math.max(lerp(ya, yb, t), up(x, z, nx, nz) + .006)); }
          road({ X, Z, Y, half: lv ? .116 : .1305, big: true, id: 'strip', lift: .001, bare: lv }); if (!lv) for (let e = 0; e < 4; e++) net.beds.push(X[e], Y[e] + .0008, Z[e], 4, X[e + 1], Y[e + 1] + .0008, Z[e + 1], h, .1405, .1305, 0, 0); } }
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
      const out = { car: [], tram: [], lamp: [], palm: [], people: [], road: [], mark: [], wire: [], tree: [], glow: [], pool: [] };
      tY = now(); for (const R of cells.get(ix * 65536 + iz) || []) { yield* fill(R, out); yield* rest(); }
      // (the cars that stay furthest first: those far from the camera are left out from the end)
      const rows = []; for (let q = 0; q < out.car.length; q += NS) rows.push(out.car.slice(q, q + NS)); const rk = r => { const f = r[11] - Math.floor(r[11]); return f >= .5 ? f - .5 : f; }; rows.sort((a, b) => rk(b) - rk(a));
      const c = { ix, iz, rank: Float32Array.from(rows, r => rk(r) / .45), n: 0 }; c.car = new Float32Array(out.car.length); rows.forEach((r, i) => c.car.set(r, i * NS)); for (const k of ['tram', 'lamp', 'palm', 'people', 'road', 'mark', 'wire', 'tree', 'glow', 'pool']) c[k] = Float32Array.from(out[k]); c.n = rows.length; return c;
    }
    const pick = (l, r) => l[Math.min(l.length - 1, Math.floor(r * l.length))];
    // one who stands or walks about at q (spot), turned to yaw; quiet: not there by night
    const WM = 6 * K * HV;   // (how high the wires hang)
    const folk = (out, r, q, yaw, quiet) => { const c = pick(WEAR, r()); out.people.push(q[0], q[1], q[2], yaw, 0, 0, 1.15, .98 + .2 * r(), c[0], c[1], c[2], q[5] + (quiet ? .5 : 0) + (.5 + .36 * r()) * .449); };
    function* fill(R, out) {
      if (R.id === 'square') { const r = rng(R.seed), c = pos(R, R.L / 2); for (let q = 0; q < R.many; q++) { if (late()) yield* rest(); const a = r() * 6.2832, d = R.half * Math.sqrt(r()), x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d, i = env.hood(x, z); if (i < 0 || env.solid(x, z, .006) || edge(x, z) < .004 || env.blocked(x, z, .006, true)) continue;
          const n = r() < .35 ? 2 : 1, yaw = r() * 6.2832; for (let e = 0; e < n; e++) { const X = x + e * .0055 * Math.cos(yaw), Z = z + e * .0055 * Math.sin(yaw); folk(out, r, [X, env.hAt(i, X, Z), Z, 0, 0, i], yaw + e * 3.1, r() < .7); } } return; }
      const r = rng(R.seed), a = R.s0 + (R.w0 ? .034 : .01), b = R.L - R.s1 - (R.w1 ? .034 : .01), h = R.half, mk = R.id === 'market', strip = R.id === 'strip', street = !R.id || R.id === 'oak', track = R.id === 'track', rail = R.id === 'rail', tw = WIRES && (rail ? !!env.wires : !!(R.over & 1)), tc = !!(R.over & 2) || (rail && !!env.wires), cable = !!(R.over & 4) && !R.Y;
      const rib = !!R.Y && !strip, p0 = pos(R, 0), pm = pos(R, R.L / 2), p1 = pos(R, R.L), hs = [p0, pm, p1].map(p => env.hood(p[0], p[1])), same = hs[0] === hs[1] && hs[1] === hs[2] ? hs[0] : -2;
      // the ground at a point off the street's line (l to its right): [x, y, z, tx, tz, place], or null where nothing may stand
      const spot = (s, l, rad, any) => { const p = pos(R, s), x = p[0] - p[3] * l, z = p[1] + p[2] * l; let i = same; if (i === -2 || Math.abs(l) > h + .03) i = env.hood(x, z); if (i < 0) return null; if (!any && (env.solid(x, z, rad) || env.blocked(x, z, rad, track ? 1 : R.id === 'trunk' ? (Math.abs(l) > h ? 2 : 1) : 0))) return null; const on = R.Y && Math.abs(l) <= h + (strip && !R.bare ? .01 : .002); return [x, (on ? p[4] : env.hAt(i, x, z)) + (on || !R.Y ? R.lift : 0), z, p[2], p[3], i]; };
      const slope = (s, l, q, d) => { const e = .014; if (R.Y) { const m = pos(R, Math.min(R.L, s + e)), n = pos(R, Math.max(0, s - e)); return [(m[4] - n[4]) / (2 * e), 0]; } const g = (dx, dz) => env.hAt(q[5], q[0] + dx, q[2] + dz); return [(g(q[3] * e, q[4] * e) - g(-q[3] * e, -q[4] * e)) / (2 * e), (g(-q[4] * .006, q[3] * .006) - g(q[4] * .006, -q[3] * .006)) / .012]; };
      // the kerb on a side at s: at h, or, where the roadway as painted is wider there (Market Street's, a side street's mouth), as far out as that goes, to .04 more (beside a ribbon .13: the Embarcadero's is narrower than its street); NaN: further
      const kerb = (s, sd) => { const p = pos(R, s); for (let l = h; l < h + (R.Y && R.id !== 'trunk' ? .13 : .042); l += .005) if (edge(p[0] - p[3] * l * sd, p[1] + p[2] * l * sd) > -.0012) return l; return NaN; };
      // a thing on the road at s, l, heading along the street (d 1) or against it (-1): on (its lights by night), rank (0 to 1: how far off it is still drawn), its size along and up
      const put = (list, s, l, d, c, on, rank, k, ky, rad) => { const q = spot(s, l, rad); if (!q) return false; const g = slope(s, l, q); if (Math.abs(g[0]) > .4 || Math.abs(g[1]) > .3) return false; const jit = list === out.car && !on ? (r() - .5) * .05 : 0; list.push(q[0], q[1], q[2], Math.atan2(q[4] * d, q[3] * d) + jit, g[0] * d, g[1] * d, rib ? -k : k, ky, c[0], c[1], c[2], q[5] + (on ? .5 : 0) + rank * .449); return true; };
      const car = (s, l, d, on) => { const c0 = pos(R, s); if (!first(c0[0] - c0[3] * l, c0[1] + c0[2] * l, R)) return false; const t = r(), k = .94 + r() * .1, c = on && t < .1 && !strip ? TAXI : pick(PAINT, r()), van = r(); return put(out.car, s, l, d, c, on, r(), van > .9 ? k * 1.1 : k, van > .9 ? 1.42 : van > .6 ? 1.17 : 1, .007); };
      const mark = (q, w, type, half, x, s0) => (type === 8 ? out.road : out.mark).push(q[0][0], q[0][1] + .0012, q[0][2], type, q[1][0], q[1][1] + .0012, q[1][2], q[0][5], w, half || 0, x || 0, s0 || 0);

      // the crossings at its two ends: pale bars from kerb to kerb
      if (R.big || R.id === 'oak' || h > .06) for (const [w, s] of [[R.w0, R.s0 + .014], [R.w1, R.L - R.s1 - .014]]) if (w && R.L > R.s0 + R.s1 + .12) { const p = spot(s, -h + .006, 0, true), q = spot(s, h - .006, 0, true); if (p && q && p[5] === q[5] && !env.solid((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, .01) && !env.blocked((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, .02)) mark([p, q], .0105, 1); }
      // a ribbon's own asphalt and lane lines: the ribbon itself is one plain colour that no shadow falls on
      // (only where the ribbon is what is drawn; [8, how much of the ribbon's own quad lies before this mark, its lanes, how much after], each in the mark's lengths: below, the vertex shader)
      if (rib && R.rib) { const q = R.rib, X = R.X, Z = R.Z, n = X.length - 1; for (let i = 0; i < n;) { if (late()) yield* rest(); const k = R.at[i]; let j = i + 1; while (j < n && R.at[j] === k && Math.hypot(X[j] - X[i], Z[j] - Z[i]) < .35) j++; const l = Math.hypot(X[j] - X[i], Z[j] - Z[i]), a0 = env.hood(X[i], Z[i]), b0 = env.hood(X[j], Z[j]);
          if (q.own[k] && l > .002 && a0 >= 0 && b0 >= 0) mark([[X[i], R.Y[i] - .0002, Z[i], 0, 0, a0], [X[j], R.Y[j] - .0002, Z[j], 0, 0, b0]], h + .0015, 8, Math.hypot(X[i] - q.X[k], Z[i] - q.Z[k]) / l, (R.one ? -1 : 1) * Math.max(1, R.lanes || 2), Math.hypot(q.X[k + 1] - X[j], q.Z[k + 1] - Z[j]) / l); i = j; } }
      // the tracks: the streetcars' on Market Street, on their other streets and on ways of their own, the cable cars' on theirs with the slot between the rails; down the middle, through the corners
      // (long: a point of what runs on along the street; over the hairline between two places, which is no place's, as the ground a few metres on)
      const long = (s, l) => { const p = spot(s, l, 0, true); if (p) return p; for (const e of [.03, -.03]) { const n = s + e < 0 || s + e > R.L ? null : spot(s + e, l, 0, true); if (n) { const c = pos(R, s); n[0] = c[0] - c[3] * l; n[2] = c[1] + c[2] * l; return n; } } return null; };
      const gauge = R.id === 'rail' ? .0215 : .0125; if (R.id === 'rail' || track || cable) { const m = Math.max(1, Math.ceil(R.L / .16)); for (let i = 0; i < m; i++) for (const sd of [-1, 1]) { if (late()) yield* rest(); const p = long(R.L * i / m, gauge * sd), q = long(R.L * (i + 1) / m, gauge * sd), c = pos(R, R.L * (i + .5) / m); if (p && q && !env.solid(c[0], c[1], .004) && (!track || !env.blocked(c[0], c[1], .01, true))) mark([p, q], R.id === 'rail' ? .0125 : .0095, 2, cable ? .0044 : .0056, cable ? 1 : 0, track && (beside(before, c[0], c[1], c[2], c[3], .08) || beside(ribs, c[0], c[1], c[2], c[3], .08)) ? 10 : 0); } }   // (10: on a ribbon or at its edge, flat's shader)
      // the wires over it: one over each streetcar track, a pair over each trolleybus lane; what holds them up is with the lamp posts, below
      const wire = (p, q, thin) => out.wire.push(p[0], p[1], p[2], 9, q[0], q[1], q[2], p[5], 0, thin ? 1 : 0, 0, 0), lanesOf = []; if (WIRES && (track || rail)) lanesOf.push(-gauge, gauge); if (tw && !mk) for (const c of R.one ? [0] : rail ? [-(h - .02), h - .02] : h > .064 ? [-.041, .041] : [-.019, .019]) lanesOf.push(c - .0024, c + .0024);
      if (lanesOf.length) { const m = Math.max(1, Math.ceil(R.L / .22)), row = s => lanesOf.map(l => { const q = long(s, l); if (q) q[1] += WM; return q; }); let was = row(0); for (let i = 1; i <= m; i++) { if (late()) yield* rest(); const is = row(R.L * i / m), c = pos(R, R.L * (i - .5) / m), clear = !env.blocked(c[0], c[1], .004, true); for (let q = 0; q < is.length; q++) if (clear && was[q] && is[q]) wire(was[q], is[q]); was = is; } }
      if (b - a < .06 || R.id === 'rail') return;
      if (mk) { // Market Street: old streetcars at their stops, a boarding island beside each, buses and a few taxis; no parked cars, as in life
        const k = R.seed % 4; if (b - a > .45 && k < (FULL ? 3 : 2)) { const d = k & 1 ? 1 : -1, s = d > 0 ? b - .075 : a + .075; if (put(out.tram, s, .0215 * d, d, TRAMS[(R.seed >>> 4) % TRAMS.length], true, 1, 1, 1, .012)) { const e = spot(s - .06, .0405 * d, 0, true), f = spot(s + .06, .0405 * d, 0, true); if (e && f) mark([e, f], .0055, 5); } }
        if (b - a > .4) for (const d of [-1, 1]) if (r() < .5) put(out.tram, lerp(a + .08, b - .08, r()), (h - .017) * d, d, BUS, true, 1, .9, .98, .012);
        for (const d of [-1, 1]) for (const l of [.0215, h - .036]) for (let s = a + r() * .5; s < b; s += .16 + r() * .75) { car(s, l * d, d, true); if (late()) yield* rest(); }
      } else if (cable && b - a > .3 && R.seed % 5 < 2) { const d = R.seed & 8 ? 1 : -1; put(out.tram, lerp(a + .05, b - .05, r()), .0125 * d, d, CABLE, true, 1, .62, .86, .01); }
      // the cars in the lanes: on the right side of the street; both ways, or one on a roadway of its own
      if (!mk && !track && !R.bare) { const lanes = [];   // [from the middle, heading]
        if (strip) for (const d of [-1, 1]) for (const l of [.029, .0537, .078, .1023, .1222]) lanes.push([l * d, d]);
        else if (R.lanes) { const n = R.lanes, w = 2 * (h - .0125) / n; for (let q = 0; q < n; q++) { const l = -(h - .0125) + (q + .5) * w; if (R.one) lanes.push([l, 1]); else if (n > 1) lanes.push([l, l > 0 ? 1 : -1]); } }
        else if (R.one) lanes.push([-.012 * R.one, R.one], [.02 * R.one, R.one]); else if (R.big) for (const d of [-1, 1]) { lanes.push([.017 * d, d]); if (h > .064) lanes.push([(h > .085 ? .058 : .041) * d, d]); } else lanes.push([.02, 1], [-.02, -1]);
        const gap = (strip ? .16 : R.big ? DEN.lane : DEN.lane * 4.5) * (R.id === 'trunk' ? 1.15 : 1); for (const [l, d] of lanes) for (let s = a + r() * gap * 1.6; s < b; s += .055 + gap * (.25 + 1.5 * r())) { car(s, l, d, true); if (late()) yield* rest(); } }
      // the parked cars, bumper to bumper with gaps, both kerbs (one roadway of two: the outer one); none by a corner, on the highways, the ribbons or the Strip
      if (street) { const quiet = !R.big && R.L < .55, p = quiet ? DEN.alley : DEN.park * (.82 + .3 * r()); for (const sd of [-1, 1]) { if (R.one && sd !== R.one) continue; let run = 0, lx = Infinity, lz = 0; for (let s = a + .03; s < b - .02; s += SLOT * (.97 + .1 * r())) { if (late()) yield* rest(); if (run-- > 0) continue; if (r() > p) { if (r() < .3) run = 1 + Math.floor(r() * 2); continue; } const c = pos(R, s), l = (h - .0085) * sd, x = c[0] - c[3] * l, z = c[1] + c[2] * l; if (edge(x, z) < -.0125 || Math.hypot(x - lx, z - lz) < CAR * .95) continue; lx = x; lz = z; car(s, l, sd > 0 ? 1 : -1, false); } } }
      // the lamp posts: on alternate sides, facing the street; both sides on Market Street and the Strip. Under wires a post stands on both sides every 30 m, plain where no lamp is, and a wire
      // runs from the one to the other to hold them up (or, where only one can stand, from it to the furthest of them)
      { const up = lanesOf.length > 0 || (WIRES && !!env.wires && (mk || tc)), step = mk || strip ? .2 : up ? .21 : R.big ? .22 : .36, both = mk || strip, far = track ? .03 : strip ? (R.bare ? h + .006 : h + .004) : 0; let sd = R.seed & 1 ? 1 : -1; for (let s = a + step * .35; s < b; s += step) { sd = -sd; const held = []; for (const e of both || up ? [-1, 1] : [sd]) { if (late()) yield* rest(); if (track && beside(onTrack, pos(R, s)[0], pos(R, s)[1], pos(R, s)[2], pos(R, s)[3], .05)) continue; const plain = track || (!both && e !== sd); if (R.one && !both && !up && R.Y && e < 0) continue; const l = e * (far || kerb(s, e) + .008), q = l === l && spot(s, l, .004); if (!q || (!strip && edge(q[0], q[2]) < .003)) continue; held.push([q[0], q[1] + WM * 1.06, q[2], 0, 0, q[5], e]);
          if (plain) { out.lamp.push(q[0], q[1], q[2], 0, 0, 0, rib ? -.8 : .8, .82, .13, .15, .15, q[5] + .3); continue; }
        const yaw = Math.atan2(q[3] * -e, -q[4] * -e), k = R.big ? 1 : .8; out.lamp.push(q[0], q[1], q[2], yaw, 0, 0, rib ? -k : k, k, .10, .13, .14, q[5] + .5 + (R.big ? .449 : .25)); const g = pos(R, s), x = q[0] + Math.cos(yaw) * 1.9 * K * k, z = q[2] + Math.sin(yaw) * 1.9 * K * k; out.glow.push(x, q[1], z, 8.1 * K * HV * k, q[5], R.big ? 1 : .7, R.big ? 1 : .25 / .449, 0); const w = .052 * k, u = q[3] * w, v = q[4] * w, i = q[5], gy = (X, Z, e) => strip ? q[1] : rib ? Math.max(env.hAt(i, X, Z), pos(R, s + e)[4] + R.lift) : env.hAt(i, X, Z) + R.lift; out.pool.push(x - u, gy(x - u, z - v, -w) + .0016, z - v, 7, x + u, gy(x + u, z + v, w) + .0016, z + v, i, w, 0, rib ? 1 : 0, -w); }
          if (up && held.length) { const o = held[1] || spot(s, -held[0][6] * (Math.max(0, ...lanesOf) || (mk ? .079 : .0125)), 0, true); if (o && !held[1]) o[1] += WM; if (o) wire(held[0], o, 1); } } }
      // the trees: Market Street's planes, both sides; the palms down the middle of the Embarcadero and the Strip; a share of the small streets, one kind of row to a street
      const tree = (s, l, sd, w) => { const k = kerb(s, sd), q = k === k && spot(s, k * sd + l, .016); if (!q || edge(q[0], q[2]) < .004) return; let t = r(); for (let i = 0; i < 9 && (t * .999 * 77.31) % 1 < .21; i++) t = r(); out.tree.push(q[0], q[1], q[2], w, 1.95, q[5], t, 0); }, palm = (s, l, k) => { const q = spot(s, l, .004); if (!q || !(strip || edge(q[0], q[2]) > .002)) return false; out.palm.push(q[0], q[1], q[2], r() * 6.28, 0, 0, k, k * (.9 + .25 * r()), .1, .1, .1, q[5] + .449); return true; };
      if (mk) { for (const sd of [-1, 1]) for (let s = a + .05; s < b; s += .085 + .02 * r()) { if (r() < (FULL ? .85 : .5)) tree(s, sd * .021, sd, .035 + .009 * r()); if (late()) yield* rest(); } }
      else if (R.id === 'emb' ? !env.wires : track && toLine(emb, pm[0], pm[1])[0] < .45) for (let s = a; s < b; s += .085) { if (!track) palm(s, -(h + .026), 1.05); else for (const sd of [-1, 1]) for (const e of [.034, .029, .024]) if (palm(s, e * sd, 1.05)) break; if (late()) yield* rest(); }   // (the Embarcadero's: on either side of the streetcars' tracks, between its two roadways)
      else if (strip) { if (!R.bare) for (let s = a; s < b; s += .1) { palm(s, 0, 1.1); if (late()) yield* rest(); } if (!R.bare) for (const sd of [-1, 1]) for (let s = a + .07; s < b; s += .2) for (const e of [.0667, .1333]) { if (s + e < b) palm(s + e, (h + .004) * sd, .95); if (late()) yield* rest(); } }   // (at the boulevard's edge, on it, two between each two lamps: beside it the ground is .035 lower)
      else if (street && b - a > .3 && r() < DEN.tree * (R.big ? .8 : 1) * (R.id !== 'oak' && pm[0] < WEST ? .4 : 1)) for (const sd of [-1, 1]) { if (R.one && sd !== R.one) continue; const st = .1 + .05 * r(); for (let s = a + .06; s < b - .03; s += st * (.85 + .3 * r())) { if (r() < .8) tree(s, sd * .0155, sd, .026 + .011 * r()); if (late()) yield* rest(); } }
      // the people: along both sidewalks, alone or in twos, and a few on the crossings; many on Market Street, on the Strip and in the busy parts of town, one here and there by the houses, where none is by night
      if (PEOPLE && !track) { const f = busy(pm[0], pm[1]), many = mk ? 27 : strip ? 30 : R.id === 'oak' ? (R.big ? 20 : 11) : R.id === 'trunk' ? (f ? 9 : pm[0] < SFB[0] || pm[0] > SFB[2] || pm[1] < SFB[1] || pm[1] > SFB[3] ? 0 : 1.2) : lerp(R.id === 'emb' ? 9 : R.big ? 4 : 1.7, 25, f), quiet = many < 8, near = strip ? (R.bare ? .121 : .1325) : 0, wide = strip ? (R.bare ? .031 : .0065) : .0125;
        for (const sd of R.one && R.Y ? [1] : [-1, 1]) for (let s = a - Math.log(1 - r() * .999) / many; s < b; s -= Math.log(1 - r() * .999) / many) { if (late()) yield* rest(); const l = sd * ((near || kerb(s, sd) + .0055) + wide * r()), q = l === l && spot(s, l, .003), on = r(), two = r() < .3; if (!q || (!strip && edge(q[0], q[2]) < .0025)) continue; const way = (on < .5 ? 0 : Math.PI) + (on * 40 % 1 < .15 ? 1.57 : (r() - .5) * .5), yaw = Math.atan2(q[4], q[3]) + way, dim = quiet || r() < .5; folk(out, r, q, yaw, dim); if (two) { const e = spot(s + .0012, l + sd * .0048, .004); if (e && (strip || edge(e[0], e[2]) > .0025)) folk(out, r, e, yaw, dim); } }
        if (R.big || f > .3 || R.id === 'oak') for (const [w, s] of [[R.w0, R.s0 + .014], [R.w1, R.L - R.s1 - .014]]) if (w && !strip) for (let n = Math.floor(many / 9 + r()); n > 0; n--) { const q = spot(s + (r() - .5) * .014, (r() * 2 - 1) * (h - .008), .004); if (q) folk(out, r, q, Math.atan2(q[3], -q[4]) + (r() < .5 ? Math.PI : 0), quiet || r() < .5); } }
    }
    return net;
  }

  // ---- drawing ----
  // the shapes, in metres, x ahead, z to the right, each vertex with the part it is (the shader's colours): 0 the body's paint, 1 glass, 2 tyres and shade, 3 headlamps,
  // 4 tail lamps, 5 the trim, 6 the dark under a car, 7 a post, 8 a lamp's glass (7 and 8 beyond its post: only where it has a lamp), 9 a palm's trunk, 10 its leaves, 11 someone's legs, 12 their face,
  // 13 their hair, 14 their coat, 15 the dark at their feet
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
  SHAPES.people = (box, quad) => { quad(15, [-.42, .04, -.4], [.42, .04, -.4], [.42, .04, .4], [-.42, .04, .4], [0, 1, 0]); box(11, -.13, .13, .17, 0, .84, { X0: -.11, X1: .11, Z: .19 }); box(14, -.15, .15, .25, .8, 1.47, { X0: -.1, X1: .1, Z: .19, top: 14 }); box(12, -.11, .11, .105, 1.47, 1.7, { ends: true, top: 13 }); };
  const CAPS = { car: 3200, tram: 90, lamp: 1000, palm: 700, people: 1800, mark: 7000, tree: 1100, glow: 900 };
  // U: { uPlace, uTexW (the places' lift: js/map3d.js placeTex), uStK (how far all of it stands, 0 to 1), uStB (how far the asphalt of BED's streets is there), uStPx (the picture's size in dots, and the dots to a point) }
  function gl(THREE, U) {
    const f1 = v => v.toFixed(5), HEAD = `
uniform sampler2D uPlace; uniform float uTexW; uniform float uStK; uniform float uStB; uniform vec3 uStPx;
float stLift(float h) { return h < 0.0 ? 0.0 : texture2D(uPlace, vec2((floor(h) + 0.5) / uTexW, 0.25)).a; }
`;
    const PLACE = `
  vec3 stO = aA.xyz; stO.y += stLift(aC.w); float stF = fract(aC.w), stOn = step(0.5, stF), stR = clamp((stF - 0.5 * stOn) / 0.449, 0.0, 1.0);
  float stD = length((modelViewMatrix * vec4(stO, 1.0)).xyz), stE = mix(${f1(FADE[0] * .72)}, ${f1(FADE[1])}, stR), stG = uStK * (1.0 - smoothstep(stE - 0.7, stE, stD));
  vec3 fw = vec3(cos(aA.w), 0.0, sin(aA.w)), rt = vec3(-fw.z, 0.0, fw.x); fw = normalize(fw + vec3(0.0, aB.x, 0.0)); rt = normalize(rt + vec3(0.0, aB.y, 0.0)); vec3 up = normalize(cross(rt, fw)); float stX = aPart > 6.5 && aPart < 8.5 && stOn < 0.5 ? min(position.x, 0.12) : position.x;
`, POS = `vec3 transformed = stO + (fw * stX * abs(aB.z) + rt * position.z * abs(aB.z) + up * position.y * aB.w * ${f1(HV)}) * ${f1(K)} * stG;`;
    const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .62, side: THREE.DoubleSide }); mat.defines = Object.assign({}, mat.defines, { PAINT_BUILDING: 1 });
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), ATT = 'attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute float aPart;\n';
    mat.customProgramCacheKey = () => 'm3d-street'; depth.customProgramCacheKey = () => 'm3d-street-d';
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ATT + HEAD + 'varying vec3 vStC; varying vec3 vStE;').replace('#include <beginnormal_vertex>', PLACE + `
  vec3 objectNormal = normalize(fw * normal.x + rt * normal.z + up * normal.y); float nt = m3dS.x; vec3 bc = aC.rgb; vStE = vec3(0.0); if (aPart > 10.5) stG *= 1.0 - nt * stOn;
  float pale = step(0.5, min(bc.r, min(bc.g, bc.b))), p = floor(aPart + 0.5);
  if (p < 0.5) vStC = bc; else if (p < 1.5) { vStC = vec3(0.055, 0.105, 0.15); vStE = vec3(1.0, 0.70, 0.36) * 0.55 * nt * step(9.0, abs(position.x) + 9.0 * step(1.6, position.y)); }
  else if (p < 2.5) vStC = vec3(0.022, 0.025, 0.032); else if (p < 3.5) { vStC = vec3(0.80, 0.78, 0.68); vStE = vec3(1.0, 0.86, 0.58) * 1.5 * nt * stOn; }
  else if (p < 4.5) { vStC = vec3(0.42, 0.03, 0.02); vStE = vec3(1.0, 0.07, 0.03) * 0.9 * nt * stOn; } else if (p < 5.5) vStC = mix(vec3(0.72, 0.64, 0.45), vec3(0.50, 0.06, 0.05), pale * step(position.y, 2.0));
  else if (p < 6.5) vStC = vec3(0.075, 0.095, 0.115); else if (p < 7.5) vStC = bc; else if (p < 8.5) { vStC = vec3(0.80, 0.76, 0.64); vStE = vec3(1.0, 0.66, 0.30) * 1.7 * nt * stOn; }
  else if (p < 9.5) vStC = vec3(0.24, 0.165, 0.105); else if (p < 10.5) vStC = mix(vec3(0.045, 0.135, 0.05), vec3(0.20, 0.30, 0.07), smoothstep(7.4, 9.6, position.y));
  else { float who = fract(aB.w * 57.0 + aC.r * 7.0); vStC = p < 11.5 ? (who < 0.45 ? vec3(0.05, 0.075, 0.15) : who < 0.75 ? vec3(0.03, 0.032, 0.04) : vec3(0.30, 0.25, 0.17)) : p < 12.5 ? mix(vec3(0.62, 0.37, 0.24), vec3(0.17, 0.085, 0.05), fract(who * 5.0)) : p < 13.5 ? mix(vec3(0.03, 0.022, 0.02), vec3(0.26, 0.17, 0.08), step(0.72, fract(who * 11.0))) : p < 14.5 ? bc : vec3(0.075, 0.095, 0.115); }
  vStC *= mix(vec3(1.0), vec3(0.42, 0.46, 0.68), nt);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace('#include <begin_vertex>', POS).replace('#include <project_vertex>', '#include <project_vertex>\nif (aB.z < 0.0) { vec4 u2 = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, 0.0605, 0.0), 1.0); gl_Position.z = u2.z / u2.w * gl_Position.w; }');   // (on a ribbon: tested as from as far above it as the ribbon itself is, js/map3d.js rdFarMat, which would cover it)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStC; varying vec3 vStE;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vStC;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vStE;'); };
    depth.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + ATT + HEAD).replace('#include <begin_vertex>', PLACE.replace(/float stD = .*?stE = /, 'float stD = distance(stO, uStCam), stE = ') + POS).replace(HEAD, HEAD + 'uniform vec3 uStCam;\n'); };   // (the light's camera draws the shadows: how far a thing is from the eye comes from uStCam)

    // everything flat on the road: a quad from one point to another, half its width, and the kind of mark it is: 1 a crossing's bars, 2 a track, 3 a street's asphalt between
    // two sidewalks, 4 the Strip's boulevard, 5 a boarding island, 6 plain asphalt, 7 the pool of light under a lamp, 8 a ribbon's asphalt, 9 a wire (not flat on the road: a line on the picture, about a point wide). Each line is averaged over the ground a pixel covers, as the streets' own paint is
    const flat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .95, transparent: true, depthWrite: false }); flat.defines = Object.assign({}, flat.defines, { PAINT_TERRAIN: 1 }); flat.customProgramCacheKey = () => 'm3d-street-flat';
    flat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA; attribute vec4 aB; attribute vec4 aC;\nvarying vec4 vM; varying vec3 vN2;\n' + HEAD).replace('#include <beginnormal_vertex>', `
  vec3 stA = aA.xyz, stB = aB.xyz, dr = stB - stA; float ln = max(length(dr.xz), 1e-5); vec3 sd = vec3(-dr.z, 0.0, dr.x) / ln, objectNormal = normalize(cross(sd, dr / ln));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace('#include <begin_vertex>', `
  vec3 transformed = mix(stA, stB, position.x) + sd * position.z * aC.x; transformed.y += stLift(aB.w);
  float stD = length((modelViewMatrix * vec4(transformed, 1.0)).xyz), bed = step(2.5, aA.w) * step(aA.w, 4.5) + step(5.5, aA.w) * step(aA.w, 6.5);
  vM = vec4(position.z * aC.x, position.x * ln + aC.w, aA.w, mix(uStK * (1.0 - smoothstep(${f1(FADE[0])}, ${f1(FADE[1])}, stD)), uStB * (1.0 - smoothstep(${f1(BED[0])}, ${f1(BED[1])}, stD)), bed)); vN2 = vec3(aC.y, aC.z, aC.x); if (aA.w > 7.5 && aA.w < 8.5) { vM.y = (position.x + aC.y) * ln; vN2.x = aC.x - .0015; } if (aA.w > 8.5) { vN2.z = (vN2.x > 0.5 ? 0.22 : 0.32) * uStPx.z; vM.x = position.z * (vN2.z + 0.5); }
`).replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 u2 = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, aA.w > 7.5 || (aA.w > 6.5 && aC.z > 0.5) || (aA.w < 2.5 && aC.w > 9.0) ? 0.075 : aA.w > 1.5 && aA.w < 2.5 ? 0.009 : 0.002, 0.0), 1.0); gl_Position.z = u2.z / u2.w * gl_Position.w; }\nif (aA.w > 7.5 && aA.w < 8.5) { vec3 e = sd * position.z * aC.x + vec3(0.0, stLift(aB.w), 0.0), qa = stA - dr * aC.y + e, qb = stB + dr * aC.w + e; vec4 a0 = projectionMatrix * modelViewMatrix * vec4(qa, 1.0), a1 = projectionMatrix * modelViewMatrix * vec4(qa + vec3(0.0, 0.0605, 0.0), 1.0), b0 = projectionMatrix * modelViewMatrix * vec4(qb, 1.0), b1 = projectionMatrix * modelViewMatrix * vec4(qb + vec3(0.0, 0.0605, 0.0), 1.0); gl_Position.z = mix(a1.z / a1.w * a0.w, b1.z / b1.w * b0.w, (aC.y + position.x) / (aC.y + 1.0 + aC.w)); }\nif (aA.w > 8.5) { float li = stLift(aB.w); vec4 p0 = projectionMatrix * modelViewMatrix * vec4(stA.x, stA.y + li, stA.z, 1.0), p1 = projectionMatrix * modelViewMatrix * vec4(stB.x, stB.y + li, stB.z, 1.0); vec2 dp = (p1.xy / p1.w - p0.xy / p0.w) * uStPx.xy; dp /= max(length(dp), 1e-4); gl_Position = position.x > 0.5 ? p1 : p0; gl_Position.xy += vec2(dp.y, -dp.x) * vM.x * 2.0 / uStPx.xy * gl_Position.w; }');   // (tested as from a little above the ground, so the ground's own triangles never cut it, the tracks' long pieces from a little more; what lies on a ribbon, from as far up as the ribbon, and a little more, as one long quad of it comes out nearer in its middle than short ones there; a ribbon's asphalt as deep as the ribbon's own quad, so that it is hidden where that is)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vM; varying vec3 vN2;
float stLine(float x, float h, float w) { return (clamp(x + .5 * w, -h, h) - clamp(x - .5 * w, -h, h)) / w; }
float stSum(float x, float k) { return floor(x) * k + min(fract(x), k); }
float stDash(float s, float p, float k, float w) { return (stSum((s + .5 * w) / p, k) - stSum((s - .5 * w) / p, k)) * p / w; }`).replace('#include <color_fragment>', `#include <color_fragment>
{ float t = floor(vM.z + .5), x = vM.x, ax = abs(x), s = vM.y, wx = max(fwidth(x), 1e-5), ws = max(fwidth(s), 1e-5), nt = m3dS.x, a = 1.0;
  vec3 road = mix(vec3(.165, .202, .233), vec3(.067, .079, .13), nt), walk = mix(vec3(.492, .468, .411), vec3(.19, .215, .32), nt), pale = mix(vec3(.80, .77, .68), vec3(.30, .34, .45), nt), gold = mix(vec3(.76, .53, .19), vec3(.34, .29, .22), nt), c = road;
  if (t < 1.5) { a = stDash(s, .0108, .54, ws) * .86 * clamp((vN2.z - ax) / wx + .5, 0., 1.); c = pale; }
  else if (t < 2.5) { float rail = stLine(ax - vN2.x, .00105, wx), slot = vN2.y * stLine(x, .0008, wx), groove = stLine(ax - vN2.x + .0019, .0007, wx) * (1. - .7 * nt); vec3 slab = mix(vec3(.245, .25, .255), vec3(.09, .10, .15), nt); c = mix(mix(slab, vec3(.05, .06, .075), clamp(groove + slot, 0., 1.)), mix(vec3(.60, .62, .63), vec3(.26, .30, .42), nt), clamp(rail, 0., 1.)); a = mix(.62, .97, clamp(rail + groove + slot, 0., 1.)) * clamp((vN2.z - ax) / wx + .5, 0., 1.); }
  else if (t > 8.5) { c = mix(vec3(.05, .055, .07), vec3(.03, .035, .06), nt); a = clamp(vN2.z + .5 - ax, 0., 1.) * mix(.56, .4, nt); }
  else if (t > 7.5) { float h = vN2.x - .0125, n = abs(vN2.y), lw = 2. * h / n, k = x + h, thin = 1. - smoothstep(.005, .011, wx), d = stDash(s, .17, .5, ws) * (1. - smoothstep(.02, .06, ws)), q = floor(k / lw + .5), mid = step(.5, vN2.y) * step(abs(q * 2. - n), .5);
    float on = step(.5, q) * step(q, n - .5), l = k - q * lw; c = mix(road * mix(vec3(.95, .865, .89), vec3(1.95, 1.2, 1.), nt), pale, stLine(l, .0026, wx) * d * thin * .6 * on * (1. - mid)); c = mix(c, gold, stLine(l, .0032, wx) * thin * .6 * mid * on); a = .94 * clamp((vN2.z - ax) / wx + .5, 0., 1.); }
  else if (t < 3.5) { float in1 = clamp((vN2.x - ax) / wx + .5, 0., 1.), kerb = stLine(ax - vN2.x, .0022, wx), thin = 1. - smoothstep(.005, .011, wx), d = stDash(s, .17, .5, ws) * (1. - smoothstep(.02, .06, ws)); c = mix(walk, road, in1); c = mix(c, walk * 1.22, kerb * .7 * thin);
    float yl = vN2.y > 1.5 ? stLine(x, .0032, wx) : 0., wh = vN2.y > 1.5 ? stLine(ax - .034, .0026, wx) * d : stLine(x, .0028, wx) * d; c = mix(c, gold, yl * thin * .6); c = mix(c, pale, wh * thin * .6); a = .94 * clamp((vN2.z - ax) / wx + .5, 0., 1.); }
  else if (t < 4.5) { float thin = 1. - smoothstep(.006, .013, wx), d = stDash(s, .13, .42, ws) * (1. - smoothstep(.02, .06, ws)), l = 0.; for (int i = 0; i < 4; i++) l += stLine(ax - .0415 - float(i) * .0243, .0026, wx); c = mix(road * 1.06, pale, l * d * thin * .75);
    c = mix(c, gold, stLine(ax - .0165, .0017, wx) * thin * .8); float med = clamp((.0125 - ax) / wx + .5, 0., 1.); c = mix(c, mix(vec3(.35, .30, .20), vec3(.10, .115, .15), nt), med); c = mix(c, walk * 1.15, stLine(ax - .0125, .0016, wx) * thin); c = mix(c, walk, clamp((ax - vN2.x) / wx + .5, 0., 1.)); }
  else if (t < 5.5) { c = mix(walk * 1.12, walk * .62, 1. - clamp((vN2.z - .0014 - ax) / wx + .5, 0., 1.)); a = .97; }
  else if (t < 6.5) a = .94;
  else { float r = length(vec2(x, s)) / vN2.z; c = vec3(0.); a = 0.; float g = 1. - smoothstep(0., 1., r); stGlow = vec3(1., .56, .22) * g * g * .46 * nt * vM.w; }
  diffuseColor.rgb = c; diffuseColor.a = a * vM.w; }`).replace('void main() {', 'vec3 stGlow = vec3(0.0);\nvoid main() {').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (vM.z > 6.5 && vM.z < 7.5) { float g = max(stGlow.r, 0.0); gl_FragColor = vec4(stGlow / max(g, 1e-4), g); }'); };

    // the lamps' glows: points in the map's own light shader (L: js/map3d.js lightMat, its uniforms shared), each at the head of its post: as high as the post stands, gone at the
    // same distance, and lifted with its place, all in the shader, so nothing is filled again for any of it. aA: [the post's height, place, how far off it is still drawn]
    const glow = L => { const m = new THREE.ShaderMaterial({ uniforms: Object.assign({}, L.uniforms, U), transparent: true, depthWrite: false, blending: L.blending, fragmentShader: L.fragmentShader,
      vertexShader: 'attribute vec4 aA;' + HEAD + L.vertexShader.replace('void main(){', `void main(){ vec3 stP = position; stP.y += stLift(aA.y); float stE = mix(${f1(FADE[0] * .72)}, ${f1(FADE[1])}, aA.z), stG = uStK * (1.0 - smoothstep(stE - 0.7, stE, length((modelViewMatrix * vec4(stP, 1.0)).xyz))); stP.y += aA.x * stG;`).replace('vec4(position, 1.0)', 'vec4(stP, 1.0)').replace(/\}\s*$/, 'vFade *= stG; if (stG <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }') }); return m; };

    const inst = (k, geo, m, per, d) => { const cap = CAPS[k], g = new THREE.InstancedBufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); if (geo.index) g.setIndex(geo.index); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * per), per); ib.setUsage(THREE.DynamicDrawUsage); ['aA', 'aB', 'aC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, 4, i * 4))); g.instanceCount = 0;
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; o.receiveShadow = true; o.castShadow = !!d; if (d) o.customDepthMaterial = d; return { mesh: o, ib, cap, per, n: 0 }; };
    const K1 = {}; for (const k in SHAPES) K1[k] = inst(k, shape(THREE, SHAPES[k]), mat, NS, depth);
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); K1.mark = inst('mark', g, flat, NM, null); K1.mark.mesh.renderOrder = 1; }
    // parts: [[a list of numbers, how many of its things]] in the order they are drawn; keep(list, at): is this one of them wanted (all, without it)
    function fill(k, parts, keep) { const o = K1[k], a = o.ib.array; let n = 0; for (const [d, m] of parts) { const c = Math.min(m, o.cap - n); if (c <= 0) break; if (keep) { for (let q = 0; q < m && n < o.cap; q++) if (keep(d, q * o.per)) { for (let e = 0, i = q * o.per, j = n * o.per; e < o.per; e++) a[j + e] = d[i + e]; n++; } continue; } a.set(c * o.per === d.length ? d : d.subarray(0, c * o.per), n * o.per); n += c; } o.n = n; o.mesh.geometry.instanceCount = n; if (o.ib.clearUpdateRanges) { o.ib.clearUpdateRanges(); o.ib.addUpdateRange(0, Math.max(1, n) * o.per); } o.ib.needsUpdate = true; return n; }
    return { kinds: K1, fill, glow, mats: { mat, depth, flat } };
  }

  M3D.street = { make, gl, oak, MODE, WIRES, CS, NS, NM, NT, CAPS, FADE, BED };
})();
