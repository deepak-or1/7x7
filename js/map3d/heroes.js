// Seven by Seven, the 3D map: the named buildings of downtown San Francisco. Loaded only when the 3D map is wanted (index.html), with
// Made by tools/heroes3d.js from tools/heroes3d.src.js: edit that file, then run node tools/heroes3d.js (do not edit this one by hand).
// js/map3d/real.js, which calls it at three places (match, put, shade below) and stands without it.
// A table of real buildings, each given its own shape, top, colour and walls in place of the plain outline js/map3d/real.js would
// stand up there. A building of the table is still one of its chunk's buildings: its triangles go into the chunk's own mesh through
// real.js's own vert(), so there is no mesh, no draw call and no shader of its own, it rises and fades with its neighbours, and a
// tap finds what it found before. Nothing is added to what a vertex carries: a material's number (a whole number from 1, a byte's worth) rides in
// the whole part of the tint real.js already sends (the tint itself stays in the fraction), and the look's vertex shader, given one
// line here (shade), reads the colour and the kind of wall from a small table of its own (uHero) when that whole part is not 0.
// Each outline is named by what stays the same when js/map3d/buildings.js is made again: [lon, lat of a point inside it, its
// height in metres, its count of points, its area in square metres]. An outline that is not found (the data changed), or a
// building whose shape fails as it is made, stands as the plain outline it was. ?m3d-heroes=off: none of this.
// Heights: the data's own (H below), unless the entry's options give the height of its tallest outline in life (H: metres; every
// outline of the entry's own list is drawn that share taller, the outlines that go with it as they are, unless their own options give
// theirs the same way); a spire or a mast may stand above it. Drawn as real.js draws every height: times the factor it hands over (put's s). Shapes: from memory of each building, no survey.
// Defines window.M3D.heroes.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, Geom = window.Geom; if (!Geom || !Geom.UNIT_M) return;
  const ON = !/[?&]m3d-heroes=off(?:&|$)/.test(location.search), K = 1 / Geom.UNIT_M, UP = [0, 1, 0];
  // the materials: [red, green, blue as shares of the look's pale (1: as pale as the palest tower; the hour's light and the night
  // colour them as they do the others), the kind of wall the look draws: 0 punched windows, 1 vertical ribs, 2 bands, 3 a glass face, 4 a waffle (a deep
  // square window to each bay of each storey: walls of it give along the wall in bays, as spear below does), and for a tower of glass the kind of glass by its name in js/map3d/paint.js GTY
  // (its frame, how much of a mirror it is; its walls are then a glass face whatever the fourth number) and, where the real one is not quite that kind's, its own colour. ?m3d-glass=0: the first four alone]
  const MAT = {
    rf: [0.6, 0.62, 0.65, 0], wh: [1.12, 1.12, 1.1, 0], gb: [0.4, 0.62, 0.92, 3, 'sky', [0.03, 0.31, 0.66]], gd: [0.13, 0.24, 0.42, 3, 'band', [0.012, 0.1, 0.13]], gs: [0.66, 0.86, 1.04, 3, 'sky', [0.07, 0.43, 0.7]], gg: [0.42, 0.76, 0.8, 2, 'band', [0.1, 0.38, 0.36]], gl: [0.44, 0.78, 0.86, 3, 'band', [0.05, 0.32, 0.46]],
    gz: [0.22, 0.16, 0.12, 3, 'bronze'], gv: [0.76, 0.88, 0.84, 1, 'silver', [0.22, 0.42, 0.52]], cc: [1.05, 1.04, 1.0, 1], cb: [1.03, 1.0, 0.93, 2], cp: [0.98, 0.94, 0.86, 0], pk: [1.02, 0.82, 0.73, 0], gr: [0.84, 0.84, 0.82, 0],
    tc: [1.04, 0.86, 0.58, 1], sp: [0.88, 0.7, 0.46, 1], pb: [0.98, 0.96, 0.9, 1], mk: [0.92, 0.92, 0.9, 1], dk: [0.36, 0.34, 0.33, 1], gy: [0.64, 0.64, 0.65, 1], bk: [0.62, 0.27, 0.19, 0], tn: [0.86, 0.64, 0.42, 0],
    st: [0.86, 0.82, 0.7, 0], gn: [0.3, 0.6, 0.24, 0], cu: [0.36, 0.7, 0.56, 0], mm: [1.04, 0.84, 0.72, 2], mg: [0.3, 0.5, 0.72, 3, 'pale', [0.45, 0.66, 0.8]], rs: [0.6, 0.3, 0.22, 4], fx: [0.42, 0.4, 0.38, 2],
    sv: [0.8, 0.86, 0.92, 2], ad: [1.04, 0.94, 0.72, 1], rg: [0.7, 0.4, 0.34, 0], gp: [0.62, 0.86, 0.74, 3, 'teal', [0.06, 0.36, 0.3]], tg: [0.16, 0.42, 0.18, 0], bz: [0.42, 0.34, 0.27, 0],
    // (from a photograph of the block round One Sansome: its cold white, its glass and the panes of its top, dark grey ribs, pale stone, roof tile, brown brick, brown-pink granite twice, grey bands)
    ws: [1.12, 1.2, 1.24, 0], tq: [0.3, 0.7, 0.6, 3, 'teal'], dg: [0.2, 0.42, 0.36, 3], gk: [0.54, 0.56, 0.58, 1], ps: [0.9, 0.89, 0.87, 0], tl: [0.78, 0.4, 0.27, 0], mb: [0.82, 0.55, 0.35, 0], pn: [0.94, 0.71, 0.57, 0], pm: [0.86, 0.68, 0.58, 0], gt: [0.52, 0.53, 0.53, 2],
    // (the tall buildings matched by hand in batches, tools: each batch's own materials between its marks, the name beginning with its letter)
    // [A materials]
    // [A end]
    // [B materials]
    // [B end]
    // [C materials]
    // [C end]
    // [D materials]
    // [D end]
    // [E materials]
    // [E end]
    // [F materials]
    // [F end]
    // [G materials]
    // [G end]
    // (glass of one tower's own, where the kinds of glass told apart what shared a material: 181 Fremont, Millennium Tower, the Avery, One Bush Plaza, 45 Fremont)
    fm: [0.66, 0.86, 1.04, 3, 'fin', [0.09, 0.49, 0.52]], ml: [0.4, 0.62, 0.92, 3, 'fin', [0.03, 0.1, 0.19]], av: [0.66, 0.86, 1.04, 3, 'pale'], ob: [0.44, 0.78, 0.86, 3, 'teal'], fd: [0.22, 0.16, 0.12, 3, 'black'],
  };
  const GTY = M3D.paint && M3D.paint.GTY, MI = {}, PAL = []; Object.keys(MAT).forEach((k, i) => { MI[k] = i; const m = MAT[k], t = GTY && m[4] ? GTY.findIndex(g => g.name === m[4]) + 1 : 0, c = t ? m[5] || GTY[t - 1].c : m; PAL.push(c[0], c[1], c[2], t ? 3 + 8 * t : m[3]); });   // (the kind of glass above the kind of wall, in eights)
  if (!GTY) Object.assign(MI, { fm: MI.gs, ml: MI.gb, av: MI.gs, ob: MI.gl, fd: MI.gz });   // (as it was, to the pixel: a material's number shares a float with the building's own, so another number moves the clouds in its glass)
  const NM = PAL.length / 4, U = { value: new Float32Array(PAL) };
  const BW = 0.05;   // a bay of an ordinary wall, in map units (js/map3d/real.js BAY): the walls here are given whole ones too, so windows end at the corners
  const ST = 4.72, BAY = 2.95;   // the waffle's storey and 201 Spear's bay, in metres (the look's shader reads its walls by them: js/map3d/real.js WV, WG)
  // tone(s, v): the table's colours with more colour about their own grey (s) and more light (v), as js/map3d.js gives the night its richer colour; tone(1, 1): as above
  function tone(s, v) { const a = U.value; for (let i = 0; i < NM; i++) { const r = PAL[i * 4], g = PAL[i * 4 + 1], bl = PAL[i * 4 + 2], y = r * 0.3 + g * 0.59 + bl * 0.11; a[i * 4] = Math.max(0, (y + (r - y) * s) * v); a[i * 4 + 1] = Math.max(0, (y + (g - y) * s) * v); a[i * 4 + 2] = Math.max(0, (y + (bl - y) * s) * v); } }

  // ---- rings: [[x, z], ...] in map units, the solid on the left as real.js winds its outlines ----
  const area = r => { let s = 0; for (let k = 0, j = r.length - 1; k < r.length; j = k++) s += r[j][0] * r[k][1] - r[k][0] * r[j][1]; return s / 2; };
  const fix = r => area(r) < 0 ? r.slice().reverse() : r;
  function cen(r) { let s = 0, x = 0, z = 0; for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const c = r[j][0] * r[k][1] - r[k][0] * r[j][1]; s += c; x += (r[j][0] + r[k][0]) * c; z += (r[j][1] + r[k][1]) * c; } return Math.abs(s) > 1e-12 ? [x / (3 * s), z / (3 * s)] : r[0]; }
  const scl = (r, s, c) => { c = c || cen(r); return r.map(q => [c[0] + (q[0] - c[0]) * s, c[1] + (q[1] - c[1]) * s]); };
  function hull(r) { const p = r.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = [];
    for (const q of p) { while (h.length >= 2 && X(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } const t = h.length + 1;
    for (let i = p.length - 2; i >= 0; i--) { const q = p[i]; while (h.length >= t && X(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return fix(h); }
  // the ring drawn in by d (never past four fifths of the way from its nearest edge to its middle)
  function inset(r, d) { const n = r.length, out = [], C = cen(r); let r0 = Infinity; if (!(d > 0)) return r;
    for (let k = 0; k < n; k++) { const a = r[k], c = r[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l > 1e-7) r0 = Math.min(r0, (dx * (C[1] - a[1]) - dz * (C[0] - a[0])) / l); }
    if (!(r0 > 0)) return scl(r, 0.8, C); d = Math.min(d, r0 * 0.8);
    for (let k = 0; k < n; k++) { const p0 = r[(k + n - 1) % n], p1 = r[k], p2 = r[(k + 1) % n]; let ax = p1[0] - p0[0], az = p1[1] - p0[1], bx = p2[0] - p1[0], bz = p2[1] - p1[1]; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
      const den = 1 + ax * bx + az * bz; out.push(den > 0.2 ? [p1[0] + (-az - bz) * d / den, p1[1] + (ax + bx) * d / den] : [p1[0] - az * d, p1[1] + ax * d]); }
    const A0 = area(r), A1 = area(out); return A1 > A0 * 0.02 && A1 < A0 ? out : scl(r, 1 - d / r0, C); }
  // its corners cut by d
  function cham(r, d) { const n = r.length, out = []; for (let k = 0; k < n; k++) { const p0 = r[(k + n - 1) % n], p1 = r[k], p2 = r[(k + 1) % n], la = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lb = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (la < 1e-7 || lb < 1e-7) continue; const e = Math.min(d, la * 0.33) / la, f = Math.min(d, lb * 0.33) / lb;
      out.push([p1[0] + (p0[0] - p1[0]) * e, p1[1] + (p0[1] - p1[1]) * e], [p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f]); } return out; }

  // the ring without its small jogs: the point that makes the smallest triangle with its neighbours dropped, while that is under m square metres
  function plain(r, m) { r = r.slice(); while (r.length > 4) { let bi = -1, ba = m * K * K; for (let k = 0; k < r.length; k++) { const a = Math.abs(area([r[(k + r.length - 1) % r.length], r[k], r[(k + 1) % r.length]])); if (a < ba) { ba = a; bi = k; } } if (bi < 0) break; r.splice(bi, 1); } return r; }
  // every side of the ring moved in by d metres (out where d is under 0): as inset, for a ring with a court in it (no check: d less than half its narrowest wing)
  function move(r, d) { const n = r.length; return r.map((p, k) => { const a = r[(k + n - 1) % n], c = r[(k + 1) % n], la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1, ax = (p[0] - a[0]) / la, az = (p[1] - a[1]) / la, bx = (c[0] - p[0]) / lb, bz = (c[1] - p[1]) / lb, e = d * K / Math.max(0.2, 1 + ax * bx + az * bz); return [p[0] - (az + bz) * e, p[1] + (ax + bx) * e]; }); }
  // its corners rounded: d metres back from each, n flat pieces to a corner
  function round(r, d, n) { const out = []; r.forEach((p, k) => { const a = r[(k + r.length - 1) % r.length], c = r[(k + 1) % r.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(c[0] - p[0], c[1] - p[1]), e = Math.min(d * K, la * 0.4, lb * 0.4), A = [p[0] + (a[0] - p[0]) * e / la, p[1] + (a[1] - p[1]) * e / la], C = [p[0] + (c[0] - p[0]) * e / lb, p[1] + (c[1] - p[1]) * e / lb];
      for (let i = 0; i <= n; i++) { const t = i / n, u = (1 - t) * (1 - t), v = 2 * t * (1 - t), w = t * t; out.push([A[0] * u + p[0] * v + C[0] * w, A[1] * u + p[1] * v + C[1] * w]); } }); return out; }

  // ---- one building being made (B). Lengths given to B are metres; heights are metres above the ground at the outline's middle; rings are in map units.
  // One building at a time: b, real.js's record of the outline, and what real.js hands over with it (put below), are set by begin ----
  let b, vert, idx, ears, g, gc, sc, ring, u0, bot, px;
  const Y = m => gc + m * sc;
  function begin(rec, v, ix, er, gr, gm, s, H) { b = rec; vert = v; idx = ix; ears = er; g = gr; gc = gm; sc = s; ring = []; for (let k = 0; k < b.n; k++) ring.push([b.p[k * 2], b.p[k * 2 + 1]]); u0 = Math.floor(b.tint * 180) * BW; bot = (g - 0.02 - gc) / sc; px = []; B.ring = ring; B.H = H; B.bot = bot; return B; }
  // a material's number, and what real.js's vert() reads of a building for it: the place, and the tint with the number in its whole part
  const M = mat => { const m = MI[mat]; if (m == null) throw new Error('no material ' + mat); return px[m] || (px[m] = { place: b.place, tint: m + 1.25 + b.tint * 0.5 + 256 * litOf(b, mat) }); };   // (and 256 for each step of a lit top's number: LIT)
  // a flat face of four corners (x, y, z each, in turn round it), turned towards (wx, wy, wz); q: M(material); ua, ub: along the wall at the first and the second corner
  function quad(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3, wx, wy, wz, q, kind, hh, ua, ub) {
    let ex = x2 - x0, ey = y2 - y0, ez = z2 - z0, nx = (y1 - y0) * ez - (z1 - z0) * ey, ny = (z1 - z0) * ex - (x1 - x0) * ez, nz = (x1 - x0) * ey - (y1 - y0) * ex, l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-14)) { nx = ey * (z3 - z0) - ez * (y3 - y0); ny = ez * (x3 - x0) - ex * (z3 - z0); nz = ex * (y3 - y0) - ey * (x3 - x0); l = Math.hypot(nx, ny, nz); if (!(l > 1e-14)) return; }
    nx /= l; ny /= l; nz /= l; const back = nx * wx + ny * wy + nz * wz < 0; if (back) { nx = -nx; ny = -ny; nz = -nz; }
    const a = vert(x0, y0, z0, nx, ny, nz, g, q, ua, y0 - gc, kind, hh), c = vert(x1, y1, z1, nx, ny, nz, g, q, ub, y1 - gc, kind, hh), d = vert(x2, y2, z2, nx, ny, nz, g, q, ub, y2 - gc, kind, hh), e = vert(x3, y3, z3, nx, ny, nz, g, q, ua, y3 - gc, kind, hh);
    if (back) idx.push(a, d, c, a, e, d); else idx.push(a, c, d, a, d, e); }
  // a flat face of three or more corners [x, y, z], turned towards want; us: along the wall (or from the roof's edge) per corner
  function face(pts, want, mat, kind, hh, us) { const q = M(mat), a = pts[0], p = pts[1], c = pts[2]; let nx = (p[1] - a[1]) * (c[2] - a[2]) - (p[2] - a[2]) * (c[1] - a[1]), ny = (p[2] - a[2]) * (c[0] - a[0]) - (p[0] - a[0]) * (c[2] - a[2]), nz = (p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz); if (!(l > 1e-14)) return; nx /= l; ny /= l; nz /= l; const back = nx * want[0] + ny * want[1] + nz * want[2] < 0; if (back) { nx = -nx; ny = -ny; nz = -nz; }
    let i0 = -1, ip = -1; for (let k = 0; k < pts.length; k++) { const i = vert(pts[k][0], pts[k][1], pts[k][2], nx, ny, nz, g, q, us ? us[k] : 0, pts[k][1] - gc, kind, hh); if (k === 0) i0 = i; else if (k > 1) { if (back) idx.push(i0, i, ip); else idx.push(i0, ip, i); } ip = i; } }
  // the lengths of a ring's sides as the look's windows are counted along them: whole bays to a side; round a drum of many short sides, whole bays to the round
  function bays(r) { const n = r.length, L = []; let sum = 0; for (let k = 0; k < n; k++) { const c = r[(k + 1) % n], l = Math.hypot(c[0] - r[k][0], c[1] - r[k][1]); L.push(l); sum += l; }
    if (n > 8 && sum / n < BW * 1.1) { const f = Math.max(1, Math.round(sum / BW)) * BW / (sum || 1); return L.map(l => l * f); } return L.map(l => (l > BW * 0.4 ? Math.max(1, Math.round(l / BW)) : 0) * BW); }
  // walls from ring r at m0 up to m1 (a number, or a height for each point); o: { top: the ring they rise to (as many points), or s: r drawn in by this
  // share about c; kind: 1 with windows (the default), 2 bare; hh: the height its cornice is drawn at }
  function wall(r, m0, m1, mat, o) { o = o || {}; const t = o.top || (o.s != null ? scl(r, o.s, o.c) : r), n = r.length, LB = bays(r), f0 = typeof m0 === 'function' ? m0 : null, f1 = typeof m1 === 'function' ? m1 : null, q = M(mat), kind = o.kind || 1; let acc = u0, hh = o.hh;
    if (hh == null) { if (f1) { hh = -1e9; for (const p of t) hh = Math.max(hh, f1(p)); } else hh = m1; } hh *= sc; const ya = f0 ? 0 : Y(m0), yb = f1 ? 0 : Y(m1);
    if (t === r && !f0 && !f1) { const va = ya - gc, vb = yb - gc;   // (upright walls of one height, the most of them: the wall's own way out is its normal)
      for (let k = 0; k < n; k++) { const a = r[k], c = r[k + 1 < n ? k + 1 : 0], ax = a[0], az = a[1], cx = c[0], cz = c[1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 1e-7) continue; const nx = dz / l, nz = -dx / l, ub = acc + LB[k];
        const v0 = vert(ax, ya, az, nx, 0, nz, g, q, acc, va, kind, hh), v1 = vert(cx, ya, cz, nx, 0, nz, g, q, ub, va, kind, hh), v2 = vert(cx, yb, cz, nx, 0, nz, g, q, ub, vb, kind, hh), v3 = vert(ax, yb, az, nx, 0, nz, g, q, acc, vb, kind, hh); idx.push(v0, v2, v1, v0, v3, v2); acc = ub; } return; }
    for (let k = 0; k < n; k++) { const a = r[k], c = r[k + 1 < n ? k + 1 : 0], ta = t[k], tc = t[k + 1 < n ? k + 1 : 0], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-7) continue;
      quad(a[0], f0 ? Y(f0(a)) : ya, a[1], c[0], f0 ? Y(f0(c)) : ya, c[1], tc[0], f1 ? Y(f1(tc)) : yb, tc[1], ta[0], f1 ? Y(f1(ta)) : yb, ta[1], dz / l, 0, -dx / l, q, kind, hh, acc, acc + LB[k]); acc += LB[k]; } }
  // a roof on ring r at m: a fan about its middle with the look's coping where every edge is seen from there, else cut by its ears
  function lid(r, m, mat, o) { const n = r.length, f = typeof m === 'function' ? m : null, C = cen(r), he = [], hh = (f ? f(C) : m) * sc, q = M(mat), plain = o && o.plain, y = f ? 0 : Y(m); let star = n <= 48;
    for (let k = 0; k < n; k++) { const a = r[k], c = r[k + 1 < n ? k + 1 : 0], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz), h = l > 1e-7 ? (dx * (C[1] - a[1]) - dz * (C[0] - a[0])) / l : NaN; he.push(h); if (h <= 2e-3) star = false; }
    if (star) { const yc = f ? Y(f(C)) : y; let i0 = -1;   // (the outline's points once, and the middle once for each edge, as far from the edge as it is)
      for (let k = 0; k < n; k++) { const a = r[k], i = vert(a[0], f ? Y(f(a)) : y, a[1], 0, 1, 0, g, q, plain ? 9 : 0, (f ? Y(f(a)) : y) - gc, 0, hh); if (k === 0) i0 = i; }
      for (let k = 0; k < n; k++) if (he[k] > 0) idx.push(i0 + k, vert(C[0], yc, C[1], 0, 1, 0, g, q, plain ? 9 : he[k], yc - gc, 0, hh), i0 + (k + 1 < n ? k + 1 : 0)); return; }
    const fl = [], tri = []; for (const p of r) fl.push(p[0], p[1]); ears(fl, n, tri); const P = i => [r[i][0], f ? Y(f(r[i])) : y, r[i][1]];
    for (let k = 0; k + 2 < tri.length; k += 3) face([P(tri[k]), P(tri[k + 1]), P(tri[k + 2])], UP, mat, 0, hh, [9, 9, 9]); }
  const ext = (r, m0, m1, mat, o) => { wall(r, m0, m1, mat, o); lid(o && o.top || (o && o.s != null ? scl(r, o.s, o.c) : r), m1, o && o.r || 'rf', o); };
  // ---- what finishes a top, in paints (kind 3: js/map3d/paint.js PAINTS, by number) ----
  // walls of one paint from ring r at m0 to ring t (or r) at m1
  function skirt(r, m0, m1, paint, mat, t) { const q = M(mat), n = r.length; t = t || r; for (let k = 0; k < n; k++) { const c = (k + 1) % n, a = r[k], d = r[c], dx = d[0] - a[0], dz = d[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-6) continue;
    quad(a[0], Y(m0), a[1], d[0], Y(m0), d[1], t[c][0], Y(m1), t[c][1], t[k][0], Y(m1), t[k][1], dz / l, 0, -dx / l, q, 3, H3, paint * 2, paint * 2 + 1); } }
  const H3 = 1;
  function top3(r, m, paint, mat) { face(r.map(q => [q[0], Y(m), q[1]]), UP, mat, 3, H3, r.map(() => paint * 2 + 0.5)); }
  const block = (r, m0, m1, side, top, mat) => { skirt(r, m0, m1, side, mat); top3(hull(r), m1, top, mat); };
  // the top of a tower: the wall carried up as a parapet with a chamfered cap round a sunk roof, and on a roof with room for it a louvred screen with the plant inside
  function crown(r, m, mat, o) { o = o || {}; const up = o.up || (B.H > 60 ? 2.6 : 1.3), q = inset(r, (B.H > 60 ? 1.7 : 1.1) * K), ar = area(r) / (K * K), full = ar / (area(hull(r)) / (K * K));
    if (q.length !== r.length || !(area(q) > 0)) { lid(r, m, o.r || 'rf'); return; }
    wall(r, m, m + up, mat, { kind: 1, hh: m }); wall(r, m + up, m + up + 0.5, mat, { top: q, kind: 2 }); wall(q.slice().reverse(), m, m + up + 0.5, mat, { kind: 2 }); lid(q, m, o.r || 'rf', { plain: 1 });
    if (o.bare || !(ar > 330) || full < 0.8) return; const h = o.scr || (B.H > 60 ? 6.5 : 3.2), s = hull(scl(r, 0.62));
    if (B.H > 60) { block(s, m, m + h, 3, 4, mat); const f = fr(r, cen(r)); block(box(f, -f.l * 0.12, 0, Math.min(5, f.l * 0.11), 3.4), m + h, m + h + 2.6, 0, 5, mat); block(box(f, f.l * 0.1, 0, 2.6, 2.6), m + h, m + h + 1.6, 3, 5, mat); }
    else { const f = fr(r, cen(r)); block(box(f, 0, 0, Math.min(6, f.l * 0.14), 3.6), m, m + h, 2, 1, mat); if (f.l > 34) for (const e of [-0.24, 0.24]) block(box(f, f.l * e, 0, 2.6, 2.2), m, m + 1.9, 3, 4, mat); } }
  // an upright pier w wide and d proud, on the wall at p (a point), facing nr, from m0 to m1
  function pier(p, nr, w, d, m0, m1, mat, pt) { const tx = -nr[1], tz = nr[0], P = (a, o) => [p[0] + (tx * a + nr[0] * o) * K, p[1] + (tz * a + nr[1] * o) * K], r = fix([P(-w / 2, -0.3), P(w / 2, -0.3), P(w / 2, d), P(-w / 2, d)]); if (pt != null) block(r, m0, m1, pt, pt, mat); else { wall(r, m0, m1, mat, { kind: 2 }); lid(r, m1, mat, { plain: 1 }); } }
  // a pier at each corner of r sharper than a slight turn
  function corners(r, w, d, m0, m1, mat, pt) { const n = r.length, c = cen(r); const f = typeof m1 === 'function' ? m1 : () => m1; for (let k = 0; k < n; k++) { const a = r[(k + n - 1) % n], p = r[k], e = r[(k + 1) % n], ux = p[0] - a[0], uz = p[1] - a[1], vx = e[0] - p[0], vz = e[1] - p[1], lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1; if ((ux * vx + uz * vz) / lu / lv > 0.9) continue;
    let nx = uz / lu + vz / lv, nz = -ux / lu - vx / lv; const l = Math.hypot(nx, nz) || 1; pier(p, [nx / l, nz / l], w, d, m0, f(p), mat, pt); } }
  // the longest edge of r: its middle (or c), the way along it, the way in from it
  function fr(r, c) { let bl = -1, f = null; for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], dx = d[0] - a[0], dz = d[1] - a[1], l = Math.hypot(dx, dz); if (l > bl) { bl = l; f = { m: c || [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], u: [dx / l, dz / l], w: [-dz / l, dx / l], l: l / K }; } } return f; }
  const at = (f, a, c) => [f.m[0] + (a * f.u[0] + c * f.w[0]) * K, f.m[1] + (a * f.u[1] + c * f.w[1]) * K];
  const box = (f, a, c, ha, hc) => fix([at(f, a - ha, c - hc), at(f, a + ha, c - hc), at(f, a + ha, c + hc), at(f, a - ha, c + hc)]);
  const ngon = (c, rad, n, rot) => { const q = []; for (let k = 0; k < n; k++) { const t = (rot || 0) + k / n * 6.283185307; q.push([c[0] + Math.cos(t) * rad * K, c[1] + Math.sin(t) * rad * K]); } return fix(q); };
  // a flat bar w wide from a to c ([x, y, z]) lying on a wall that faces nr
  function beam(a, c, w, nr, mat) { const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2]; let tx = nr[1] * dz - nr[2] * dy, ty = nr[2] * dx - nr[0] * dz, tz = nr[0] * dy - nr[1] * dx; const l = Math.hypot(tx, ty, tz) || 1, h = w * K / 2 / l, e = 0.5 * K; tx *= h; ty *= h; tz *= h;
    const ox = nr[0] * e, oz = nr[2] * e; face([[a[0] - tx + ox, a[1] - ty, a[2] - tz + oz], [c[0] - tx + ox, c[1] - ty, c[2] - tz + oz], [c[0] + tx + ox, c[1] + ty, c[2] + tz + oz], [a[0] + tx + ox, a[1] + ty, a[2] + tz + oz]], nr, mat, 2, 0); }
  // half a disc of radius R standing on the line through at(f, a, c) at height m, facing sg times the way in
  function fan(f, a, c, m, R, sg, mat) { const pts = [], p0 = at(f, a, c); pts.push([p0[0], Y(m), p0[1]]); for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI, q = at(f, a + Math.cos(t) * R, c); pts.push([q[0], Y(m + Math.sin(t) * R), q[1]]); } face(pts, [f.w[0] * sg, 0, f.w[1] * sg], mat, 2, 0); }
  // the outline as it is, in a material, with what the options add: o: { m: the walls, r: the roof, hull: its dents filled, c: corners cut by this,
  // fl: [share, m]: the foot spread to that share up to m, st: [[share of H, drawn in by m, material], ...]: the steps of its top, from the lowest }
  function skin(o, r, H) { r = r || ring; H = H || B.H; if (o.hull) r = hull(r); if (o.c) r = cham(r, o.c * K);
    const st = o.st || []; let m0 = b.base > 0 && b.base < H ? b.base : bot, cur = r, mat = o.m;
    if (o.fl) { wall(scl(r, o.fl[0]), m0, o.fl[1], mat, { top: r, hh: H }); m0 = o.fl[1]; }
    for (let i = 0; i <= st.length; i++) { const m1 = i < st.length ? st[i][0] * H : H; if (i < st.length) ext(cur, m0, m1, mat, { r: o.r }); else { wall(cur, m0, m1, mat); crown(cur, m1, mat, o); } if (i < st.length) { cur = inset(r, st[i][1] * K); m0 = m1; mat = st[i][2] || o.m; } }
    return cur; }
  const B = { ring: null, H: 0, bot: 0, Y, face, wall, lid, ext, fr, at, box, ngon, beam, fan, skin, crown, skirt, block, pier, corners };

  // ---- the shapes that are more than a skin: f(B, r: the outline, H: its height in the data, o: the entry's options) ----
  const F = {
    // 181 Fremont: the shaft leaning in on every side, the zig-zag of its braces outside the glass, the faces folding to a point and the spire
    f181(B, r, H) { r = hull(r); const c = cen(r), n = r.length, Hr = H * 0.84, pt = (k, m) => { const q = r[(k % n + n) % n], s = 1 - 0.2 * m / Hr; return [c[0] + (q[0] - c[0]) * s, B.Y(m), c[1] + (q[1] - c[1]) * s]; };
      B.wall(r, B.bot, Hr, 'fm', { s: 0.8, c });
      for (let k = 0; k < n; k++) { const a = r[k], d = r[(k + 1) % n], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nr = [(d[1] - a[1]) / l, 0, -(d[0] - a[0]) / l]; for (let i = 0; i < 5; i++) B.beam(pt(k + (i & 1), Hr * i / 5), pt(k + 1 - (i & 1), Hr * (i + 1) / 5), 3, nr, 'wh'); }
      const t = scl(r, 0.8, c); B.wall(t, Hr, H * 0.9, 'fm', { s: 0.4, c, hh: Hr }); B.lid(scl(t, 0.4, c), H * 0.9, 'wh', { plain: 1 }); B.wall(B.ngon(c, 1.7, 4), H * 0.9, H, 'wh', { s: 0.05, kind: 2 });
      // the open sky-terrace floor two thirds up, the belts the braces are pinned to, white edges up the folded crown, a taller mast
      const lev = m => scl(r, 1 - 0.2 * m / Hr, c); for (const m of [Hr / 5, Hr * 2 / 5, Hr * 4 / 5]) B.skirt(scl(lev(m), 1.012), m - 0.8, m + 0.8, 22, 'wh'); B.skirt(scl(lev(Hr * 0.6), 1.012), Hr * 0.6 - 3, Hr * 0.6 + 3, 4, 'wh'); for (const e of [-3.6, 3]) B.skirt(scl(lev(Hr * 0.6), 1.02), Hr * 0.6 + e, Hr * 0.6 + e + 0.9, 22, 'wh');
      B.skirt(scl(t, 1.012), Hr - 1, Hr + 1, 22, 'wh'); B.block(B.ngon(c, 0.7, 6), H, H + 9, 15, 22, 'wh'); },
    // a top cut on the slant, the high end at one end of the longest side (One Rincon Hill)
    slant(B, r, H, o) { const f = B.fr(r), c = cen(r), pr = q => (q[0] - c[0]) * f.u[0] + (q[1] - c[1]) * f.u[1]; let lo = Infinity, hi = -Infinity; for (const q of r) { const t = pr(q); lo = Math.min(lo, t); hi = Math.max(hi, t); }
      const top = q => H * (1 - o.d * (hi - pr(q)) / (hi - lo)); B.wall(r, B.bot, top, o.m, { hh: H });
      // a pale rim along the slant round a sunk roof, white piers up the corners, white belts every ten storeys or so
      const q = inset(r, 1.8 * K), rise = v => top(v) + 2.6; if (q.length === r.length) { B.wall(r, top, rise, 'wh', { kind: 2 }); B.wall(r, rise, v => rise(v) + 0.5, 'wh', { top: q, kind: 2 }); B.wall(q.slice().reverse(), top, v => rise(v) + 0.5, 'wh', { kind: 2 }); } B.lid(q.length === r.length ? q : r, top, 'gy', { plain: 1 });
      B.corners(r, 1.5, 0.7, B.bot, rise, 'wh', 22); for (let m = H * 0.2; m < H * (0.96 - o.d); m += H * 0.25) B.skirt(scl(r, 1.014), m, m + 1.1, 22, 'wh'); },
    // a glass roof leaning up against a tower at o.to (the atrium of 101 California)
    lean(B, r, H, o) { const p = Geom.proj(o.to); let far = 0; const d = q => Math.hypot(q[0] - p[0], q[1] - p[1]); for (const q of r) far = Math.max(far, d(q)); const top = q => o.h1 - (o.h1 - o.h0) * Math.min(1, d(q) / far); B.wall(r, B.bot, top, o.m, { hh: o.h1 }); B.lid(r, top, o.m, { plain: 1 }); },
    // 101 California: the saw-toothed glass drum, its teeth stepping in at the top
    drum(B, r, H, o) { r = hull(r); const c = cen(r); let R = 0; for (const q of r) R += Math.hypot(q[0] - c[0], q[1] - c[1]) / r.length / K; const N = 24, tooth = (s, d) => { const q = []; for (let k = 0; k < N; k++) for (const j of [0, 1]) { const t = (k + j * 0.5) / N * 6.283185307, l = (R * s - (j ? d : 0)) * K; q.push([c[0] + Math.cos(t) * l, c[1] + Math.sin(t) * l]); } return fix(q); };
      const a = tooth(1.02, 2.6), e = tooth(0.88, 2.2); B.wall(a, B.bot, H * 0.955, o.m); B.lid(a, H * 0.955, 'gy', { plain: 1 }); B.skirt(tooth(1.03, 2.6), H * 0.955 - 1.4, H * 0.955 + 0.6, 22, o.m); B.wall(e, H * 0.955, H, o.m); B.lid(e, H, 'gy', { plain: 1 }); B.block(B.ngon(c, R * 0.5, 16), H, H + 5, 3, 4, o.m); },
    // Millennium Tower: pale piers up the cut corners, a belt at the shoulder and a glass screen standing round the roof
    mill(B, r, H, o) { r = cham(hull(r), 5 * K); const t = inset(r, 2.5 * K), m1 = H * 0.955; B.wall(r, B.bot, m1, o.m); B.lid(r, m1, 'gy', { plain: 1 }); B.skirt(scl(r, 1.012), m1 - 1.6, m1 + 0.6, 22, o.m); B.wall(t, m1, H, o.m); B.crown(t, H, o.m, { up: 5.5, scr: 4 });
      for (let k = 0; k < r.length; k++) { const p = r[k], nr = [p[0] - cen(r)[0], p[1] - cen(r)[1]], l = Math.hypot(nr[0], nr[1]); B.pier(p, [nr[0] / l, nr[1] / l], 1.5, 0.7, B.bot, m1, o.m, 22); } },
    // a spire of 345 California: the data's small square carried up to a point (o.tip: the point's height in metres)
    spire(B, r, H, o) { B.wall(r, H * 0.7, H, 'pk', { kind: 2 }); B.wall(r, H, o && o.tip > H ? o.tip : H + 36, 'wh', { s: 0.05, kind: 2 }); },
    // the Hyatt Regency's tallest part and the drum of the restaurant that turned on its roof
    hyatt(B, r, H) { B.skin({ m: 'cb' }); B.ext(B.ngon(cen(r), 12, 20), H, H + 6.5, 'cb'); },
    // the Marriott Marquis: the stepped middle and the fan windows of its top (the "jukebox")
    marriott(B, r, H) { const f = B.fr(r, cen(r)); B.ext(r, B.bot, H * 0.6, 'mm');
      const tier = (hu, hw, m0, m1, R) => { B.ext(B.box(f, 0, 0, hu, hw), m0, m1, 'mm'); for (const sg of [1, -1]) B.fan(f, 0, sg * (hw + 0.4), m1 - R - 2, R, sg, 'mg'); };
      tier(27, 15, H * 0.6, H * 0.84, 11); tier(17, 11, H * 0.84, H, 9); },
    // 140 New Montgomery: the L of its floors, and over the middle of its long front the tower stepping in three times
    pacbell(B, r, H) { const f = B.fr(r); B.ext(r, B.bot, H * 0.74, 'pb'); B.ext(B.box(f, 0, 8, 12, 7), H * 0.74, H * 0.89, 'pb'); B.ext(B.box(f, 0, 8, 9, 5.5), H * 0.89, H * 0.97, 'pb'); B.ext(B.box(f, 0, 8, 5.5, 4), H * 0.97, H, 'pb');
      // the Art Deco top: a stout corner block with a low point on every step, a pale coping, and tall piers up the middle of the front
      const pin = (rr, m, w, h) => { for (const p of rr) { const q = B.ngon(p, w, 4, 0.785); B.block(q, m - 7, m + h, 0, 15, 'pb'); B.wall(scl(q, 0.72), m + h, m + h + w, 'pb', { s: 0.3, kind: 2 }); B.lid(scl(q, 0.22), m + h + w, 'pb', { plain: 1 }); } }; pin(B.box(f, 0, 8, 11, 6), H * 0.89, 1.9, 0.5); pin(B.box(f, 0, 8, 8.1, 4.6), H * 0.97, 1.6, 0.5); pin(B.box(f, 0, 8, 4.7, 3.2), H, 1.4, 0.7);
      B.skirt(scl(r, 1.012), H * 0.74 - 1.4, H * 0.74 + 1.2, 15, 'pb'); for (let i = -3; i <= 3; i++) B.pier(B.at(f, i * 3.6, 0), [-f.w[0], -f.w[1]], 1.1, 0.8, B.bot, H * (0.74 + 0.02 * (3 - Math.abs(i))) + 2, 'pb', 15); },
    // the Salesforce Transit Center: the white skin round its sides, the park on its roof and the park's trees
    deck(B, r, H) { const f = B.fr(r, cen(r)), n = Math.floor(f.l / 26); B.wall(r, 4, H, 'wh', { kind: 2 }); B.lid(r, H, 'gn');
      for (let i = 0; i < n; i++) { const q = B.ngon(B.at(f, (i + 0.5 - n / 2) * 26, i & 1 ? 9 : -9), 5, 5, i); B.wall(q, H, H + 5, 'tg', { s: 0.1, kind: 2 }); } },
    // One Maritime Plaza: the dark slab and the crossed braces outside its long sides
    xbrace(B, r, H) { B.skin({ m: 'gz' }); const n = r.length, P = (q, m) => [q[0], B.Y(m), q[1]];
      for (let k = 0; k < n; k++) { const a = r[k], d = r[(k + 1) % n], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nr = [(d[1] - a[1]) / l, 0, -(d[0] - a[0]) / l], w = l / K > 50 ? 2 : 1;
        for (let i = 0; i < 4; i++) for (let j = 0; j < w; j++) { const p = [a[0] + (d[0] - a[0]) * j / w, a[1] + (d[1] - a[1]) * j / w], q = [a[0] + (d[0] - a[0]) * (j + 1) / w, a[1] + (d[1] - a[1]) * (j + 1) / w]; B.beam(P(p, H * i / 4), P(q, H * (i + 1) / 4), 1.6, nr, 'bz'); B.beam(P(q, H * i / 4), P(p, H * (i + 1) / 4), 1.6, nr, 'bz'); } } },
    // a tower under a pointed roof (Hills Plaza)
    pyr(B, r, H, o) { B.skin({ m: o.m }); B.wall(r, H, H + o.up, o.r, { s: 0.03, kind: 2 }); },
    // 201 Spear, at Spear and Howard: a slab of red-brown stone (rs, the waffle's deep square windows) along Spear Street, to its south-west, every wall
    // saw-toothed: a tooth to each TW of wall, its point on the outline, its two faces each a bay (BAY) wide with a column of windows. The data has it in three
    // outlines side by side: the tower, a strip across its south-east end and a low wing beyond that. The tower is drawn over the first two in one slab (o.on:
    // metres it runs on past its own outline's south-east end; the strip itself is not drawn), its last bays, over the strip, a storey lower, as in life (the
    // data: 54 m). A flat roof with a long grey plant room. Bays across the slab, a tooth on each long side, each of one height: its teeth, a wall where it
    // stands over its neighbour, the roofs of bays of one height together. o.terr: the low wing at the foot of the tower at o.to, its roof planted
    spear(B, r, H, o) { const sc = B.Y(1) - B.Y(0), hh = H * sc, TW = BAY * Math.SQRT2;
      const wq = (p0, p1, m0, m1, out, u0, u1) => B.face([[p0[0], B.Y(m0), p0[1]], [p1[0], B.Y(m0), p1[1]], [p1[0], B.Y(m1), p1[1]], [p0[0], B.Y(m1), p0[1]]], [out[0], 0, out[1]], 'rs', 1, hh, [u0, u1, u1, u0]);
      const dist = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) / K, away = (p0, p1, c) => [(p0[0] + p1[0]) / 2 - c[0], (p0[1] + p1[1]) / 2 - c[1]];
      // the points of a toothed edge from a towards c (c left out): a point, then a notch d metres in towards m, a tooth to each TW
      const zig = (a, c, m, d) => { const l = dist(a, c), n = Math.max(1, Math.round(l / TW)), dx = c[0] - a[0], dz = c[1] - a[1], ll = Math.hypot(dx, dz) || 1; let ix = -dz / ll, iz = dx / ll; const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
        if (ix * (m[0] - mx) + iz * (m[1] - mz) < 0) { ix = -ix; iz = -iz; } const dd = Math.min(d, l / n / 2) * K, out = [];
        for (let j = 0; j < n; j++) out.push([a[0] + dx * j / n, a[1] + dz * j / n], [a[0] + dx * (j + 0.5) / n + ix * dd, a[1] + dz * (j + 0.5) / n + iz * dd]); return out; };
      // the walls of a run of toothed points from m0 up to m1, a bay of windows to each face: the whole run turned one way, out from the line of
      // its ends on the side away from c; fu counts the bays along the building's walls, so that each window has its own place (lit at night by itself)
      let fu = 0; const run = (p0, p1, m0, m1, out, l) => { const u = fu; fu += Math.ceil(l - 1e-6); wq(p0, p1, m0, m1, out, u, u + l); };
      const teeth = (pts, last, m0, m1, c) => { const q = pts.concat([last]), a = q[0], dx = last[0] - a[0], dz = last[1] - a[1], w = away(a, last, c); let out = [dz, -dx]; if (out[0] * w[0] + out[1] * w[1] < 0) out = [-dz, dx];
        for (let j = 0; j + 1 < q.length; j++) run(q[j], q[j + 1], m0, m1, out, 1); };
      if (o.terr) { const p = Geom.proj(o.to), f = B.fr(r), C = cen(r), sd = f.w[0] * (C[0] - p[0]) + f.w[1] * (C[1] - p[1]) < 0 ? -1 : 1, u = [f.w[0] * sd, f.w[1] * sd];   // (u: across the wing, away from the tower)
        const tq = q => (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]; let t0 = Infinity, t1 = -Infinity; for (const q of r) { t0 = Math.min(t0, tq(q)); t1 = Math.max(t1, tq(q)); }
        // its points on the tower's side drawn in under the tower by half a tooth, so its roof fills the notches of the tower's wall
        const by = q => tq(q) < t0 + (t1 - t0) * 0.45, q = r.map(v => { const d = tq(v) - t0 + TW / 2 * K; return by(v) ? [v[0] - u[0] * d, v[1] - u[1] * d] : v; }), h = Math.round(H / (ST / 2)) * ST / 2, ring = [];
        for (let j = 0; j < q.length; j++) { const s0 = q[j], s1 = q[(j + 1) % q.length], l = dist(s0, s1); if (l < 0.3) continue; const ox = s1[1] - s0[1], oz = s0[0] - s1[0], out = [ox, oz];
          if (by(r[j]) && by(r[(j + 1) % r.length])) { ring.push(s0); continue; }   // (inside the tower: no wall)
          if (l < 2 * TW) { ring.push(s0); run(s0, s1, B.bot, h, out, l / BAY); continue; }
          // the teeth kept half a tooth from each corner (a plain piece of wall either side), so two edges' teeth never meet in a sliver
          const g = TW / 2 / l, m0 = [s0[0] + (s1[0] - s0[0]) * g, s0[1] + (s1[1] - s0[1]) * g], m1 = [s1[0] + (s0[0] - s1[0]) * g, s1[1] + (s0[1] - s1[1]) * g], c = [(s0[0] + s1[0]) / 2 - ox, (s0[1] + s1[1]) / 2 - oz], z = zig(m0, m1, c, TW / 2);
          run(s0, m0, B.bot, h, out, 0.5 * TW / BAY); teeth(z, m1, B.bot, h, c); run(m1, s1, B.bot, h, out, 0.5 * TW / BAY); ring.push(s0, ...z, m1); }
        B.lid(fix(ring), h, 'gn'); for (const e of [-1, 0, 1]) B.wall(B.ngon(B.at({ m: C, u: f.u, w: f.w }, e * f.l * 0.3, 0), 1.8, 5, e), h, h + 2.6, 'tg', { s: 0.15, kind: 2 });
        return; }
      r = plain(r, 25); if (r.length !== 4) throw new Error('201 Spear: an outline of ' + r.length + ' corners');   // (the data cuts its south corner by 3 m)
      // its corners: of the two long sides the one to the south-west (x east, z south: x - z the least) on Spear Street, D its north-west end (x + z the least), then A, B, C round
      let best = null; for (let k = 0; k < 4; k++) { const a = r[k], c = r[(k + 1) % 4], l = dist(a, c), w = (a[0] + c[0]) / 2 - (a[1] + c[1]) / 2; if (dist(r[(k + 1) % 4], r[(k + 2) % 4]) < l && (!best || w < best.w)) best = { k, w }; }
      if (!best) best = { k: 0 }; let iD = best.k, iA = (best.k + 1) % 4; if (r[iA][0] + r[iA][1] < r[iD][0] + r[iD][1]) [iD, iA] = [iA, iD];
      const on = (a, c) => { const e = o.on * K / Math.hypot(c[0] - a[0], c[1] - a[1]); return [c[0] + (c[0] - a[0]) * e, c[1] + (c[1] - a[1]) * e]; };   // (the line from a to c run on past c)
      const D = r[iD], Cq = r[(iD + (iA === (iD + 1) % 4 ? 3 : 1)) % 4], A = on(D, r[iA]), Bq = on(Cq, r[(iA + (iA === (iD + 1) % 4 ? 1 : 3)) % 4]);
      const L = dist(D, A), W = dist(D, Cq), n = Math.max(4, Math.round(L / TW)), SE = Math.max(1, Math.round(o.on / TW));
      // a point of the slab: s along it from the north-west end, t across from Spear Street (shares)
      const P = (s, t) => [(1 - s) * (1 - t) * D[0] + s * (1 - t) * A[0] + s * t * Bq[0] + (1 - s) * t * Cq[0], (1 - s) * (1 - t) * D[1] + s * (1 - t) * A[1] + s * t * Bq[1] + (1 - s) * t * Cq[1]];
      const dt = TW / 2 / W, tS = i => P(i / n, 0), vS = i => P((i + 0.5) / n, dt), tN = i => P(i / n, 1), vN = i => P((i + 0.5) / n, 1 - dt), mid = i => P((i + 0.5) / n, 0.5);
      const ht = i => i < n - SE ? H : H - ST;
      // the ends' teeth between the long sides' first notches: the corner's point and the two notches beside it (all but one place) left out, so
      // each corner is a notch of two whole faces, no sliver and no faces crossing
      const end = (a, c, m, va) => [va].concat(zig(a, c, m, TW / 2).slice(2, -1)), endNW = end(tN(0), tS(0), mid(0), vN(0)), endSE = end(tS(n), tN(n), mid(n - 1), vS(n - 1));
      for (let i = 0; i < n; i++) { const h = ht(i), c = mid(i);
        if (i === 0) teeth([vS(0)], tS(1), B.bot, h, c); else if (i === n - 1) teeth([tS(i)], vS(i), B.bot, h, c); else teeth([tS(i), vS(i)], tS(i + 1), B.bot, h, c);
        if (i === 0) teeth([tN(1)], vN(0), B.bot, h, c); else if (i === n - 1) teeth([vN(i)], tN(i), B.bot, h, c); else teeth([tN(i + 1), vN(i)], tN(i), B.bot, h, c);
        if (i === 0) teeth(endNW, vS(0), B.bot, h, P(0.5, 0.5)); if (i === n - 1) teeth(endSE, vN(n - 1), B.bot, h, P(0.5, 0.5));   // (out from the slab's middle: the run's own line passes through its bay's)
        if (i > 0 && ht(i - 1) !== h) { const hi = Math.max(h, ht(i - 1)), up = h > ht(i - 1) ? c : mid(i - 1); run(tS(i), tN(i), Math.min(h, ht(i - 1)), hi, away(tS(i), tN(i), up), dist(tS(i), tN(i)) / BAY); } }
      // the roofs: each run of bays of one height in one; on the long run, at the full height, the plant room, its corners cut
      for (let i0 = 0; i0 < n; ) { const h = ht(i0); let i1 = i0; while (i1 + 1 < n && ht(i1 + 1) === h) i1++; const ring = [];
        for (let i = i0; i <= i1; i++) { if (i > 0) ring.push(tS(i)); ring.push(vS(i)); } if (i1 === n - 1) ring.push(...endSE.slice(1)); else ring.push(tS(i1 + 1));
        for (let i = i1; i >= i0; i--) { if (i < n - 1) ring.push(tN(i + 1)); ring.push(vN(i)); } if (i0 === 0) ring.push(...endNW.slice(1)); else ring.push(tN(i0));
        B.lid(fix(ring), h, 'rf', { plain: 1 });
        if (h === H && i1 > i0) { const s0 = (i0 + (i1 + 1 - i0) * 0.15) / n, s1 = (i0 + (i1 + 1 - i0) * 0.85) / n, bx = cham(fix([P(s0, 1 / 3), P(s1, 1 / 3), P(s1, 2 / 3), P(s0, 2 / 3)]), 3 * K); B.wall(bx, H, H + 4.5, 'gy', { kind: 2 }); B.lid(bx, H + 4.5, 'gy', { plain: 1 }); }
        i0 = i1 + 1; } },
    // the banking hall at the foot of One Sansome: stone walls and the glass roof put over it
    hall(B, r, H) { B.ext(r, B.bot, H, 'st'); const q = inset(r, 3 * K); B.wall(q, H, H + 5, 'gs', { s: 0.45, kind: 2 }); B.lid(scl(q, 0.45), H + 5, 'gs', { plain: 1 }); },
    // One Sansome: a white shaft with rounded corners and ribbons of blue-green glass (a glass wall, and over it a white belt to each of its floors as the look
    // counts them and white piers between the windows), a square white top with leaning panes set in it, and a white screen drawn in round the roof
    sansome(B, r, H) { r = plain(r, 8); const S = H * 0.905, T = H * 0.97, G = S + (T - S) * 0.7, c = round(r, 4.5, 3), U = 2.5 * K, hb = 0.18, top = S * U - 0.012, n = Math.floor((top - 0.012 - hb) / 0.058 + 0.5), rh = (top - 0.012 - hb) / n, out = move(c, -0.3);
      B.wall(c, B.bot, S, 'tq'); for (let j = 0; j < n; j++) B.wall(out, (hb + rh * (j + 0.52)) / U, (hb + rh * (j + 1.06)) / U, 'ws', { kind: 2 }); B.lid(c, S, 'ws', { plain: 1 });
      const inn = move(r, 2.6); for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), L = l / K, u = [(d[0] - a[0]) / l, (d[1] - a[1]) / l], nr = [u[1], -u[0]], P = (s, o) => [a[0] + (u[0] * s + nr[0] * o) * K, a[1] + (u[1] * s + nr[1] * o) * K];
        const m = Math.round((L - 9) / 6.6); for (let i = 0; i <= m; i++) B.pier(P(4.5 + (L - 9) * i / m, 0), nr, 1.9, 0.4, hb / U, S, 'ws');
        const e = 4.6, w = Math.round((L - 2 * e) / 6.6); B.face([[...P(e, -0.2)], [...P(L - e, -0.2)], [...P(L - e, -2.6)], [...P(e, -2.6)]].map((q, i) => [q[0], B.Y(i < 2 ? S + 0.6 : G), q[1]]), [nr[0], 0.2, nr[1]], 'dg', 2, 0);
        for (const s of [e / 2, L - e / 2]) B.pier(P(s, -2.6), nr, e, 2.6, S, G, 'ws'); for (let i = 1; i < w; i++) B.pier(P(e + (L - 2 * e) * i / w, -2.6), nr, 1.6, 2.6, S, G, 'ws'); }
      B.wall(r, G, T, 'ws', { kind: 2 }); B.lid(r, T, 'rf', { plain: 1 }); const q = move(r, 4), f = B.fr(q, cen(q)); B.wall(q, T, H, 'ws', { kind: 2 }); B.crown(q, H, 'ws', { bare: 1, r: 'gy' });
      B.block(B.box(f, -f.l * 0.2, 0, 4, 5), H, H + 3, 3, 22, 'ws'); B.block(B.box(f, f.l * 0.2, 0, 3, 4), H, H + 2.2, 3, 22, 'ws'); },
    // 225 Bush: stone round a court open to the south, an open gallery of piers under the eaves, and a hipped roof of red tile over every wing (o.j: the jogs left out, plain above)
    tile(B, r, H, o) { r = plain(r, o.j); const C = H * 0.76, L = H * 0.8, E = H * 0.885, inn = move(r, 1.4); B.wall(r, B.bot, C, o.m); B.wall(move(r, -0.8), C - 0.8, C + 0.9, o.m, { kind: 2 }); B.wall(r, C, L, o.m, { kind: 2 }); B.lid(r, L, o.m, { plain: 1 }); B.skirt(inn, L, E, 4, o.m);
      for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), w = Math.max(1, Math.round(l / K / 4.4)); for (let i = 0; i <= w; i++) B.pier([a[0] + (d[0] - a[0]) * i / w, a[1] + (d[1] - a[1]) * i / w], [(d[1] - a[1]) / l, -(d[0] - a[0]) / l], i % w ? 1.1 : 5, 0.1, L, E, o.m); }
      B.wall(r, E - 1.4, E, o.m, { kind: 2 }); B.wall(move(r, -1.1), E, H * 0.95, 'tl', { top: move(r, 7), kind: 2 }); B.lid(move(r, 7), H * 0.95, 'tl', { plain: 1 }); },
    // 333 Bush: the data has its topmost part only; the tower under it comes out in steps, o.st: [[times the outline's width, up to this share of H], ...] from the lowest
    stair(B, r, H, o) { let m = B.bot; for (const [s, h] of o.st) { B.ext(scl(r, s), m, H * h, o.m, { r: o.r }); m = H * h; } B.wall(r, m, H, o.m); B.crown(r, H, o.m, { r: o.r }); },
    // 101 Montgomery: a pale slab with rounded ends, deep windows, and a blank band of wall over the last of them
    blank(B, r, H, o) { r = round(r, o.c, 3); B.wall(r, B.bot, H * 0.93, o.m); B.wall(r, H * 0.93, H, o.m, { kind: 2 }); B.crown(r, H, o.m); },
    // the Hobart Building: the block on its lot, and over the Market Street end of it (o.at) the round tower, its belts and its little pointed roof
    hobart(B, r, H, o) { const p = Geom.proj(o.at), N = 18, t = B.ngon(p, 8.8, N); B.ext(r, B.bot, H * 0.53, o.m); B.wall(t, H * 0.53, H * 0.9, o.m); B.lid(t, H * 0.9, 'rf', { plain: 1 }); for (const m of [0.57, 0.75, 0.89]) B.skirt(B.ngon(p, 9.4, N), H * m - 0.6, H * m + 0.7, 15, o.m);
      const q = B.ngon(p, 6.4, 8); B.wall(q, H * 0.9, H * 0.95, o.m, { kind: 2 }); B.wall(B.ngon(p, 7, 8), H * 0.95, H + 2, 'bz', { s: 0.06, kind: 2 }); },
    // (the batches' own shapes)
    // [A shapes]
    // [A end]
    // [B shapes]
    // [B end]
    // [C shapes]
    // [C end]
    // [D shapes]
    // [D end]
    // [E shapes]
    // [E end]
    // [F shapes]
    // [F end]
    // [G shapes]
    // [G end]
  };

  // ---- the table: [name, the outline or outlines that take the shape, the shape (a skin's options, or [a shape of F, options], or 0: not
  // drawn), and what else goes with it: [[outline or outlines, shape], ...]] ----
  const T101 = [-122.39798, 37.79289], T201 = [-122.392046, 37.791294];
  const TABLE = [
    ['181 Fremont', [-122.395376, 37.789748, 244, 6, 1288], ['f181']],
    ['Millennium Tower', [-122.396171, 37.790395, 197, 8, 1498], ['mill', { m: 'ml' }], [[[-122.395836, 37.790687, 44, 6, 2760], { m: 'ml' }]]],
    ['One Rincon Hill', [[-122.392171, 37.785773, 195, 10, 607], [-122.392023, 37.786420, 165, 7, 605]], ['slant', { m: 'gd', d: 0.09 }]],
    ['One Embarcadero Center', [[-122.399410, 37.794514, 173, 8, 671], [-122.399370, 37.794595, 134, 4, 363], [-122.399893, 37.794577, 112, 4, 232], [-122.399262, 37.794460, 134, 4, 453], [-122.399773, 37.794343, 112, 4, 204]], { m: 'cc' }],
    ['Two Embarcadero Center', [[-122.398256, 37.795026, 130, 6, 952], [-122.398705, 37.794860, 93, 6, 740], [-122.398160, 37.795143, 93, 6, 808]], { m: 'cc' }],
    ['Three Embarcadero Center', [[-122.397097, 37.795057, 93, 7, 997], [-122.397739, 37.795192, 93, 6, 697], [-122.397091, 37.795179, 130, 6, 903]], { m: 'cc' }],
    ['Four Embarcadero Center', [[-122.395961, 37.795336, 144, 6, 713], [-122.396387, 37.795363, 134, 4, 416], [-122.396194, 37.795165, 128, 4, 410], [-122.396216, 37.795444, 128, 4, 314], [-122.395927, 37.795260, 134, 4, 393]], { m: 'cc', H: 174 }],   // (the data: 144 m; in life 571 ft)
    ['Hyatt Regency', [[-122.396319, 37.794456, 61, 8, 880], [-122.396182, 37.794505, 19, 6, 127], [-122.396001, 37.794559, 16, 6, 127], [-122.396234, 37.794559, 13, 5, 110], [-122.396234, 37.794590, 10, 4, 76], [-122.395296, 37.794532, 61, 7, 1892], [-122.395944, 37.794209, 58, 6, 280], [-122.396046, 37.794227, 54, 6, 319], [-122.396171, 37.794240, 51, 6, 237], [-122.395415, 37.794689, 48, 6, 169], [-122.396029, 37.794303, 45, 6, 250], [-122.396143, 37.794316, 42, 6, 194], [-122.396148, 37.794343, 38, 6, 221], [-122.396154, 37.794370, 35, 6, 171], [-122.396194, 37.794397, 32, 6, 206], [-122.395949, 37.794451, 29, 6, 136], [-122.396171, 37.794451, 26, 6, 163], [-122.396177, 37.794478, 22, 6, 128]], { m: 'cb' }, [[[-122.396006, 37.794038, 83, 4, 933], ['hyatt']]]],
    ['101 California', [-122.397921, 37.792870, 183, 17, 2416], ['drum', { m: 'gv' }], [[[-122.398336, 37.792794, 183, 6, 237], { m: 'gv' }], [[-122.398427, 37.792978, 13, 7, 2012], ['lean', { m: 'gs', to: T101, h0: 6, h1: 22 }]]]],
    ['345 California Center', [[-122.400711, 37.792574, 150, 4, 344], [-122.400341, 37.792533, 115, 6, 268], [-122.400245, 37.792628, 150, 4, 371], [-122.400620, 37.792663, 115, 6, 258]], { m: 'pk' }, [[[[-122.400574, 37.792592, 154, 4, 73], [-122.400381, 37.792614, 154, 4, 79]], ['spire', { tip: 212 }]]]],   // (the spires' points: 212 m, 695 ft, in life)
    ['44 Montgomery', [-122.401938, 37.789870, 172, 6, 1550], { m: 'gk', r: 'bz' }],
    ['One Market Plaza', [[-122.394461, 37.793234, 172, 4, 1783], [-122.393842, 37.793355, 111, 4, 1464]], { m: 'cc', c: 4, st: [[0.96, 3]] }, [[[-122.394813, 37.793818, 60, 4, 5616], { m: 'bk' }]]],
    ['50 Fremont (Salesforce West)', [-122.397194, 37.790467, 183, 8, 1916], { m: 'pk', st: [[0.8, 3], [0.88, 6], [0.95, 10]] }],
    ['Park Tower at Transbay', [[-122.394518, 37.790350, 86, 4, 570], [-122.394182, 37.790301, 183, 4, 862], [-122.394018, 37.790431, 35, 7, 1354]], { m: 'gs' }],
    ['Salesforce East (350 Mission)', [-122.396716, 37.790867, 129, 4, 1457], { m: 'gb', st: [[0.97, 2.5]] }],
    ['The Avery', [-122.394563, 37.787750, 188, 4, 1196], { m: 'av' }],
    ['LUMINA', [[-122.392200, 37.788697, 120, 9, 1209], [-122.391495, 37.788702, 110, 12, 1164]], { m: 'gl', st: [[0.96, 2.5]] }],
    ['The Infinity', [[-122.390648, 37.789421, 132, 13, 1042], [-122.391393, 37.789380, 117, 13, 1032]], { m: 'gg', st: [[0.96, 3]] }],
    ['Four Seasons (757 Market)', [-122.404358, 37.786438, 121, 9, 1852], { m: 'st', st: [[0.93, 3]] }],
    ['Marriott Marquis', [-122.404256, 37.785329, 137, 16, 3144], ['marriott']],
    ['140 New Montgomery', [-122.399796, 37.786613, 83, 12, 1361], ['pacbell', { H: 133 }]],   // (the data: 83 m; in life 435 ft)
    ['Russ Building', [-122.402728, 37.791433, 127, 12, 552], { m: 'tc', st: [[0.9, 1.5], [0.955, 3.5]] }, [[[[-122.402898, 37.791401, 77, 4, 237], [-122.402779, 37.791716, 51, 6, 765], [-122.402648, 37.791123, 51, 6, 591], [-122.402756, 37.791244, 70, 4, 75], [-122.402762, 37.791581, 70, 4, 98]], { m: 'tc' }]]],
    ['Shell Building', [-122.399910, 37.791509, 115, 4, 692], { m: 'sp', st: [[0.74, 2], [0.84, 4.5], [0.93, 7.5]] }],
    ['One Sansome', [-122.401296, 37.790418, 171, 5, 1732], ['sansome'], [[[[-122.401268, 37.790413, 171, 4, 1227], [-122.401444, 37.790445, 171, 6, 70], [-122.401171, 37.790404, 171, 8, 80], [-122.401324, 37.790413, 171, 5, 1297]], 0], [[-122.400927, 37.790557, 14, 4, 1158], ['hall']]]],
    ['McKesson Plaza (One Post)', [-122.402660, 37.788783, 161, 8, 1138], { m: 'dk', fl: [1.22, 14], st: [[0.965, 2]] }],
    ['100 First Plaza', [-122.397597, 37.789304, 136, 10, 991], { m: 'sv', st: [[0.74, 2.5], [0.83, 5.5], [0.91, 9]] }],
    ['333 Bush', [-122.403091, 37.790606, 151, 20, 365], ['stair', { m: 'pn', r: 'mb', st: [[1.85, 0.76], [1.6, 0.86], [1.28, 0.94]] }]],
    // the rest of the block round One Sansome, by a photograph of it
    ['225 Bush', [-122.401654, 37.790876, 100, 12, 2678], ['tile', { m: 'ps', j: 70 }]],
    ['101 Montgomery', [-122.402535, 37.790570, 123, 4, 1088], ['blank', { m: 'ps', c: 6 }]],
    ['120 Kearny (One Montgomery Tower)', [-122.403336, 37.789192, 152, 8, 2078], { m: 'pm', r: 'wh' }],
    ['the grey block at Bush and Montgomery, its south-east corner', [-122.402052, 37.790746, 104, 4, 1251], { m: 'gt' }],
    ['the pale block between that and Sutter', [-122.401773, 37.790355, 108, 4, 1780], { m: 'ps' }],   // (the photograph shows a corner of it only: its colour, not its shape)
    ['Hobart Building', [-122.401625, 37.789434, 86, 8, 698], ['hobart', { m: 'st', at: [-122.401681, 37.789376] }]],
    ['Mills Tower', [-122.401302, 37.791424, 92, 4, 616], { m: 'mb' }],
    ['the two small blocks on Market Street north-east of the Hobart Building', [[-122.400813, 37.790054, 38, 4, 291], [-122.401188, 37.789780, 32, 10, 698]], { m: 'gr' }],
    ['45 Fremont', [-122.397182, 37.791258, 149, 4, 1782], { m: 'fd', st: [[0.97, 3]] }],
    ['201 Spear', [-122.392046, 37.791294, 81, 5, 1148], ['spear', { on: 8.5 }], [[[-122.391779, 37.791199, 54, 7, 243], 0], [[-122.391864, 37.791029, 16, 5, 192], ['spear', { terr: 1, to: T201, H: 21 }]]]],   // (the tower, the strip at its south-east end, drawn with it, and the low wing: the data's 16 m, in life about five storeys)
    // lower, or not asked for by name
    ['Salesforce Transit Center', [-122.396876, 37.789120, 13, 4, 19630], ['deck']],
    ['One Maritime Plaza', [-122.399279, 37.795763, 121, 4, 2098], ['xbrace'], [[[-122.399273, 37.795722, 121, 4, 558], 0]]],
    ['388 Market', [-122.398228, 37.792214, 118, 9, 1336], { m: 'rg' }],
    ['One Bush Plaza', [-122.400103, 37.790993, 99, 12, 1729], { m: 'ob' }],
    ['555 Mission', [-122.398574, 37.788536, 148, 8, 2004], { m: 'gp' }],
    ['Hilton Union Square', [-122.410949, 37.785315, 150, 4, 875], { m: 'cc' }, [[[[-122.411063, 37.785859, 106, 7, 1666], [-122.410642, 37.785630, 31, 6, 2859]], { m: 'cp' }]]],
    ['Westin St. Francis', [-122.408659, 37.788060, 60, 24, 3304], { m: 'st' }, [[[-122.409341, 37.787786, 120, 10, 1700], { m: 'dk' }]]],
    ['Flood Building', [-122.407398, 37.785050, 49, 9, 3180], { m: 'st' }],
    ['Palace Hotel', [-122.402046, 37.788293, 37, 8, 4452], { m: 'tn' }],
    ['Old Mint', [-122.407245, 37.782719, 16, 24, 3207], { m: 'st' }],
    ['Federal Building (7th and Mission)', [-122.412654, 37.779193, 58, 7, 3011], { m: 'sv', H: 71 }],   // (the data: 58 m; in life 18 storeys, 234 ft)
    ['Market Square (1355 Market)', [[-122.416824, 37.776530, 45, 6, 7446], [-122.416921, 37.776534, 45, 4, 624]], { m: 'ad' }],
    ['Fox Plaza', [-122.417716, 37.777311, 126, 12, 1753], { m: 'fx', H: 117 }],   // (the data: 126 m; in life 384 ft)
    ['100 Van Ness', [-122.419188, 37.776696, 122, 4, 1351], { m: 'gb' }],
    ['War Memorial Opera House and Veterans Building', [[-122.420688, 37.778605, 44, 20, 5947], [-122.420898, 37.779562, 28, 16, 4406]], { m: 'st' }],
    ['Davies Symphony Hall', [-122.420489, 37.777666, 27, 10, 2838], { m: 'cp' }],
    ['Asian Art Museum and the Main Library', [[-122.416233, 37.780249, 46, 10, 4915], [-122.416046, 37.779095, 46, 4, 6081], [-122.415960, 37.779072, 46, 4, 313]], { m: 'st' }],
    ['Bill Graham Civic Auditorium', [-122.417097, 37.778079, 37, 30, 9385], { m: 'st' }],
    ['Moscone West', [-122.404029, 37.783114, 50, 22, 16985], { m: 'mg' }],
    ['Metreon', [-122.403552, 37.784502, 50, 15, 9735], { m: 'sv' }],
    ['Rincon Center towers', [[-122.392455, 37.791716, 93, 9, 883], [-122.392131, 37.791967, 93, 9, 803]], { m: 'mm' }],
    ['Hills Plaza', [[-122.390109, 37.790072, 16, 28, 7158], [-122.389921, 37.790135, 19, 4, 336], [-122.390126, 37.789735, 19, 12, 1014], [-122.390126, 37.789735, 22, 4, 577]], { m: 'bk' }, [[[-122.390563, 37.790076, 48, 4, 841], ['pyr', { m: 'bk', r: 'cu', up: 14 }]]]],
    // the tall buildings matched by hand, by a description of each from pictures (the batches)
    // [A rows]
    // [A end]
    // [B rows]
    // [B end]
    // [C rows]
    // [C end]
    // [D rows]
    // [D end]
    // [E rows]
    // [E end]
    // [F rows]
    // [F end]
    // [G rows]
    // [G end]
  ];

  // ---- the tops lit by night in life (with the skyline's pop: js/map3d/paint.js PO; ?m3d-pop=0 none): only these, no top by chance. To add one, give it a line. ----
  // name: its name in TABLE; of: the outline or outlines of it that are lit (left out: all); from, to: the light begins and is whole at these heights (metres over the ground); mat: the material
  // that is lit (left out: every one), the others then taking wash of it; c: the light's colour (linear); k: how bright; up: it falls to two fifths over this many metres more (light thrown up from below); rows: a dark bar at every so many metres. How sure each is, as its line says.
  // Not here: Salesforce Tower, whose crown has its own light (js/map3d/models.js); the landmarks' floodlights (theirs too); Embarcadero Center One to Four, edged in white lights from late November to early
  // January in life: the corners of a wall are not known to the wall's shader, so it would take piers of their own
  const LIT = !(M3D.paint && M3D.paint.PO) ? [] : [
    { name: 'One Rincon Hill', of: [-122.392171, 37.785773, 195, 10, 607], from: 172, to: 178, mat: 'wh', wash: 0.16, c: [1.0, 0.56, 0.18], k: 0.9 },   // (sure: the band round the crown of the south tower, amber as it stands on a night with no change of weather)
    { name: '345 California Center', of: [[-122.400574, 37.792592, 154, 4, 73], [-122.400381, 37.792614, 154, 4, 79]], from: 146, to: 158, mat: 'wh', wash: 0.5, up: 52, c: [1.0, 0.72, 0.40], k: 0.52 },   // (fairly sure: the twin spires)
    { name: 'Marriott Marquis', from: 0, to: 1, mat: 'mg', wash: 0, rows: 3.6, c: [1.0, 0.68, 0.34], k: 0.55 },   // (fairly sure: the fan windows of its top, lit from inside)
    { name: '181 Fremont', from: 203, to: 216, mat: 'wh', wash: 0.45, up: 40, c: [0.86, 0.93, 1.0], k: 0.52 },   // (moderately sure: the folded top and the spire, softly)
  ];
  // what a lit building's walls carry over their own number (M, above): twice its line's place in LIT, one less where the material is the lit one; and the same as a line of js/map3d/real.js's shader. hk: real.js's heights to a map unit's
  const litOf = (b, mat) => { const l = b.lit > 0 && LIT[b.lit - 1]; return !l ? 0 : !l.mat || l.mat === mat ? 2 * b.lit - 1 : l.wash > 0 ? 2 * b.lit : 0; };
  const lit = hk => !ON || !LIT.length ? '' : 'if (uWin.r + uWin.g + uWin.b > 0.0 && m3dLt > 0.5) { float lf = 0.62 + 0.38 * clamp(0.5 + 0.9 * normalize(vNormal).x, 0.0, 1.0); ' + LIT.map((l, i) => `${i < LIT.length - 1 ? `if (m3dLt < ${2 * i + 2}.5) ` : ''}totalEmissiveRadiance += vec3(${l.c.map(v => (v * l.k).toFixed(3)).join(', ')}) * (smoothstep(${(l.from * K * hk).toFixed(4)}, ${(l.to * K * hk).toFixed(4)}, vWin.y)${l.up ? ` * mix(1.0, 0.4, smoothstep(${(l.to * K * hk).toFixed(4)}, ${((l.to + l.up) * K * hk).toFixed(4)}, vWin.y))` : ''} * lf${l.rows ? ` * (1.0 - 0.55 * m3dBox(fract(vWin.y / ${(l.rows * K * hk).toFixed(4)}), 0.0, 0.14, fwidth(vWin.y) / ${(l.rows * K * hk).toFixed(4)}))` : ''} * (m3dLt < ${2 * i + 1}.5 ? 1.0 : ${(l.wash || 0).toFixed(2)}));`).join(' else ') + ' }';

  // ---- the three calls of js/map3d/real.js ----
  const found = []; let ok = null;   // ok: whether the look's vertex shader can read the table (shade), null until it has been asked: no building is made here before it is true
  // the shape of an entry's own outlines: with its height in life (H), its options also carry the share (k) its outlines are drawn taller by, from the tallest of them
  const own = e => { const sh = e[2], o = Array.isArray(sh) ? sh[1] : sh; if (!o || !(o.H > 0)) return sh; const ks = typeof e[1][0] === 'number' ? [e[1]] : e[1], k = o.H / Math.max(...ks.map(q => q[2]));
    return Array.isArray(sh) ? [sh[0], Object.assign({}, o, { k })] : Object.assign({}, o, { k }); };
  // match(grid, ck): once, as real.js has sorted the outlines; grid.get(ck(x, z)): the outlines about a point. Each outline of the table gets its shape (b.hero).
  // Should it fail as a whole (not one entry: that entry alone is left out), no outline keeps a shape
  function match(grid, ck) { found.length = 0; if (!ON) return; const find = (x, z) => grid.get(ck(x, z)); for (const l of grid.values()) for (const b of l) { b.hero = undefined; if (LIT.length) b.lit = 0; }   // (every record gets the member, so they all stay of one kind for the engine)
    const inRing = (p, n, x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const one = (k, shape, row) => { const p = Geom.proj(k), l = find(p[0], p[1]) || []; let best = null, bd = 0.12; row.want++;
      for (const b of l) { if (b.h !== k[2] || b.n !== k[3] || b.hero !== undefined || !inRing(b.p, b.n, p[0], p[1])) continue; const d = Math.abs(b.area / (K * K) / k[4] - 1); if (d < bd) { bd = d; best = b; } }
      if (best) { best.hero = shape; row.got++; const i = LIT.findIndex(l => l.name === row.name && (!l.of || (typeof l.of[0] === 'number' ? [l.of] : l.of).some(q => q[0] === k[0] && q[1] === k[1]))); if (i >= 0) { best.lit = i + 1; row.lit = (row.lit || 0) + 1; } } };
    const all = (ks, shape, row) => { if (typeof ks[0] === 'number') one(ks, shape, row); else for (const k of ks) one(k, shape, row); };
    try { for (const e of TABLE) { const row = { name: e[0], want: 0, got: 0 }; try { all(e[1], own(e), row); for (const x of e[3] || []) all(x[0], own([0, x[0], x[1]]), row); } catch (err) { row.err = String(err && err.message || err); } found.push(row); } }
    catch (e) { ok = false; for (const l of grid.values()) for (const b of l) b.hero = undefined; console.warn('3D map, the named buildings left out: ' + (e && e.message || e)); }
  }
  // put(b, …): as real.js makes the shape of outline b (b.hero set): true when the building is made here (or is not drawn), false to have the outline as the look
  // makes it; a shape that fails throws, into real.js's own catch (b.hero null: real.js makes it as the look makes an outline).
  // vert, idx, ears: real.js's own; g: the ground it grows from; gc: the ground at its middle; s: map units of height per metre (real.js's K times its factor)
  function put(b, vert, idx, ears, g, gc, s) { const h = b.hero; if (!ON || ok !== true || h == null) return false; if (h === 0) return true;
    const o = Array.isArray(h) ? h[1] || {} : h, H = b.h * (o.k || 1);
    try { begin(b, vert, idx, ears, g, gc, s, H); if (Array.isArray(h)) F[h[0]](B, B.ring, H, o); else B.skin(h); return true; }
    catch (e) { b.hero = null; console.warn('3D map, a named building stands as its outline: ' + (e && e.message || e)); throw e; } }   // (real.js takes back what was made of it and makes it again as any outline)
  // shade(s): the look's shaders as real.js has written them, given the table of materials and the line that reads it. real.js asks it once on its own copy of
  // the look's shader text as soon as it makes the look's material, before any building is made, then again as each program is made. Should that text not
  // have everything the line reads (or real.js give no height factor), the named buildings are left out (said once) and every outline stands as the look makes it.
  // The line: a named building's colour is the look's pale (here times its material's colour) with a share of its place's colour: a tenth in the plain view (the
  // look its pictures were approved in), and while a lens, the quiz, a selection or a fade recolours the places (uHeroL, eased to 1 by js/map3d.js) the share a real
  // building of its height takes, so it moves as its neighbours do; its walls a little darker below about 15 m, as real.js's are (aW.y: heights as real.js sends them, divided by its SV)
  const NEED = ['#include <common>', 'vFab = ', 'float ft', 'bool top', 'tall = ', 'st = r1', 'vec3 fc = ', 'vec4 fpl', ' aW = ', 'uniform vec3 uPale', 'uniform float uRoofK', 'uniform float uWallK'];
  function shade(s) { if (!ON) return;
    try { const v = s && s.vertexShader, gt = typeof v === 'string' && v.indexOf('float gT') >= 0, V = M3D.real && M3D.real.V, miss = NEED.filter(t => typeof v !== 'string' || v.indexOf(t) < 0);
      if (miss.length || !(V > 0)) throw new Error('the look\'s vertex shader has no ' + (miss.length ? miss.join(', ') : 'height factor'));
      const vs = v.replace('#include <common>', '#include <common>\nuniform vec4 uHero[' + NM + '];\nuniform float uHeroL;')
        .replace('vFab = ', 'if (ft >= 1.0) { vec4 hm = uHero[int(ft) - 1]; ft = fract(ft); ' + (gt ? 'st = mod(hm.a, 8.0); gT = floor(hm.a / 8.0);' : GTY ? 'st = mod(hm.a, 8.0);' : 'st = hm.a;') + ' fc = mix(fpl.rgb, uPale * hm.rgb, mix(0.9, top ? uRoofK + (0.82 - uRoofK) * 0.7 * tall : uWallK + (0.86 - uWallK) * 0.72 * tall, uHeroL)) * (top ? 1.0 : 0.86 + 0.14 * smoothstep(0.0, ' + (14.85 * K * V / (M3D.real.SV || 1)).toFixed(3) + ', aW.y)); }\nvFab = ');
      if (ok === false) return; s.vertexShader = vs; if (s.uniforms) s.uniforms.uHero = U; ok = true; }
    catch (e) { if (ok !== false) console.warn('3D map, the named buildings left out: ' + (e && e.message || e)); ok = false;
      // (a building made here before this is known carries a material's number in its tint: where the text allows, the line that drops it, so it stands in the look's own colours)
      try { const v = s.vertexShader; if (v.indexOf('vFab = ') >= 0 && v.indexOf('float ft') >= 0) s.vertexShader = v.replace('vFab = ', 'if (ft >= 1.0) ft = fract(ft);\nvFab = '); } catch (e2) {} } }

  M3D.heroes = { on: ON, match, put, shade, tone, found, TABLE, MAT, F, LIT, lit, pal: U, get ok() { return ok; } };
})();
