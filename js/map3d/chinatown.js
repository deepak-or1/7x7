// San Francisco's Chinatown dressed as Chinatown, for the 3D map (beta). Drawn by default; ?m3d-chinatown=old: this file does nothing and the map is as it was, to compare. ?m3d-chinatown=a: a lighter version.
// Both: the Dragon Gate at Grant Avenue and Bush Street made again at its real width; strings of red lanterns across Grant Avenue from Bush Street to Broadway, lit by night, each between two real walls that reach its height; awnings and
//   balcony bands in red, green and gold on the street walls of Grant Avenue and Stockton Street; tiers of tiled roofs on the Sing Chong and Sing Fat buildings (California Street).
// By default, not with =a: tiled eaves on two more buildings of Stockton Street, the old telephone exchange of 1909 on Washington Street (a small pagoda in a gap that the building data leaves), painted balconies on the west side of Waverly Place, dragon lamp posts on Grant Avenue, plain coloured blades for shop signs, and lanterns over Stockton Street.
// Nothing here has a word, a name or a mark on it. Where things stand: the walls are those of the real buildings (js/map3d/buildings.js, their heights js/map3d/scan.js, by real.js rings), read as the model is made; what is missing there is
// left undressed. The streets' middle lines are js/map3d/garden-worker.js's, laid out below in this file's own frame; which building is which is set by hand, by a point inside it.
// All but the gate hangs on the real buildings, so it is drawn only while those stand, whole and risen (js/map3d.js townUp): not without them, nor where a slow device leaves the lower ones out. The gate stands always, and should it fail the plainer one of js/map3d/icons-sf.js does.
// One model at its true size on the ground as drawn, as the city's squares are (js/map3d/icons-squares.js), so one draw call by day and one more for its lights by night; it clears no trees, people or buildings.
(() => {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land, WHICH = (m => m ? m[1] : 'b')(/[?&]m3d-chinatown=(a|b|old)(?:&|$)/.exec(location.search));
  if (!land || WHICH === 'old') return;
  const FULL = WHICH === 'b', X = M3D.extra = M3D.extra || [], U = land.UNIT_M, HX = M3D.hx(), D2R = Math.PI / 180, TAU = Math.PI * 2, O = { cap: false };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // the colours: [paper, night]
  const M = {
    ctRed: ['#d23a2a', '#5a2222'], ctRedD: ['#8f2a22', '#3a1a1e'], ctGold: ['#f2b632', '#7c5a28'], ctGreen: ['#1f9a68', '#174838'], ctTeal: ['#1f8fa0', '#1b4452'], ctPink: ['#ea6f8c', '#5a2f42'], ctCream: ['#f6e6c2', '#6a6058'],
    ctTile: ['#4e8874', '#1a4a3c'], ctTileL: ['#74aa92', '#235a47'], ctTileD: ['#14654a', '#123528'], ctLantern: ['#f03a26', '#ff5130'], ctGlow: ['#ffe9b8', '#ffd08a'], ctStone: ['#e6dcc8', '#6c6470'], ctStoneD: ['#bfb29c', '#4c4756'], ctBronze: ['#2f7a5c', '#1f4a3c'],
  };
  const TRIM = ['ctRed', 'ctGreen', 'ctGold'], SIGN = ['ctRed', 'ctGold', 'ctGreen', 'ctRed', 'ctTeal', 'ctGold', 'ctPink'];

  // ---- the frame: u runs east across Grant Avenue, v south along it, metres from AT (on Grant Avenue's roadway between Clay and Sacramento streets), turned RY degrees as the streets are ----
  const AT = [-122.40617, 37.79358], RY = 8.5, p0 = land.proj(AT), C = Math.cos(RY * D2R), S = Math.sin(RY * D2R);
  const xz = (u, v) => [p0[0] + (u * C + v * S) / U, p0[1] + (v * C - u * S) / U], uv = (x, z) => { const a = (x - p0[0]) * U, b = (z - p0[1]) * U; return [a * C - b * S, a * S + b * C]; }, at = (lon, lat) => uv(...land.proj([lon, lat]));
  // the middle of a street at v; the cross streets, Bush to Broadway, by the same lines, and half the room each takes
  const line = pts => v => { let i = 1; while (i < pts.length - 1 && v > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]]; return lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0])); };
  const Q0 = at(-122.406, 37.7936), GRANT = line([[-478, -18.8], [-276, -16.8], [-176, -16], [-28, -15.4], [127, -13.4], [234, -12.1], [340, -10.9]].map(([v, u]) => [v + Q0[1], u + Q0[0]])), STOCKTON = line([[-478, -161.3], [-274, -159.2], [-75, -157.8], [24, -157]].map(([v, u]) => [v + Q0[1], u + Q0[0]])), WAVERLY = line([[-178, -62.7], [-76, -61.4], [24, -60.6]].map(([v, u]) => [v + Q0[1], u + Q0[0]]));
  const CROSS = [334, 232, 125, 20, -78, -177, -275, -374, -478].map(v => v + Q0[1]), V0 = CROSS[8], [BUSH, , , SAC, , WASH] = CROSS, clearOf = (v, r) => CROSS.every(c => Math.abs(v - c) > r);
  // buildings that are named here, by a point inside each
  const PLACE = { singChong: [-33, 105], singFat: [-38, 149], six: [-188, -45], kong: [-176, -60], stmarys: [5, 85], wchurch: [-73, 5], schurch: [-178, -198] };

  // two outlines at Broadway, one on each side of Stockton Street, that the map does not draw (real.js settle: too much of each lies in the road): nothing hangs on them
  const UNDRAWN = [[-143, -457], [-186, -460]];

  // ---- the real walls that look on a street ----
  let G = () => 0, B = [];
  function* read() {
    B = []; const under = M3D.groundAt, gr = (x, z) => { const h = under ? under(x, z) * U : 0; return Number.isFinite(h) ? h : 0; }, g0 = gr(p0[0], p0[1]), raw = (u, v) => { const q = xz(u, v); return gr(q[0], q[1]) - g0; };
    G = (u, v) => { const h = raw(u, v), l = [h, raw(u - 7, v), raw(u + 7, v), raw(u, v - 7), raw(u, v + 7)].sort((a, b) => a - b); return Math.abs(h - l[2]) > 4 ? l[2] : h; };   // (over the hairline between two places it is the low land's: as icons-squares.js)
    let D = null; try { D = yield* M3D.real.rings(); } catch (e) { /* (the building data missing or not whole: real.js says so) */ } if (!D || !D.list || !D.origin) return;   // (no real buildings: nothing to hang on, and none of the model is drawn: js/map3d.js townUp)
    const o = D.origin, kx = 1 / (111320 * Math.cos(o[1] * D2R)), near = (lon, lat) => { const q = at(lon, lat); return q[0] > -240 && q[0] < 60 && q[1] > V0 - 20 && q[1] < BUSH + 20; };
    yield* M3D.each(D.list, 1024, (b, i) => { const P = []; if (!b || !b.pts || b.pts.length < 6 || b.base > 0 || !near(o[0] + b.pts[0] * kx, o[1] + b.pts[1] / 111320)) return; for (let k = 0; k < b.pts.length; k += 2) P.push(at(o[0] + b.pts[k] * kx, o[1] + b.pts[k + 1] / 111320)); let ar = 0, cu = 0, cv = 0; P.forEach((p, k) => { const q = P[(k + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; cu += p[0] / P.length; cv += p[1] / P.length; }); if (ar < 0) P.reverse();
      const all = D.scan && D.scan[i], as = D.as(b, all), s = as.whole ? all : null, h = as.h > 0 ? as.h : b.h;   // (h: how high its walls are drawn, whichever heights and roofs are asked for, ?m3d-scan; s: the scan's parts and gable, where those are drawn)
      if (h > 0 && Number.isFinite(cu + cv + ar)) B.push({ P, cu, cv, g: G(cu, cv), h, flat: !s, e: s && s.g ? Math.min(h, s.g[1]) : h, up: () => { const q = (x, y) => at(o[0] + x * kx, o[1] + y / 111320), R = [], c = s ? Math.cos(s.a) : 1, d = s ? Math.sin(s.a) : 0; for (const m of s && s.m || []) { const Q = []; for (let k = 0; k < m[2].length; k += 2) Q.push(q(m[2][k], m[2][k + 1])); R.push([m[1], Q]); }
          for (const w of s && s.w || []) R.push([w.y1, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => q(w.x + i * w.hx * c - j * w.hy * d, w.y + i * w.hx * d + j * w.hy * c))]); return R; }, seed: Math.abs(Math.round(cu * 7 + cv * 13)) }); });
    yield; B = B.filter(q => !UNDRAWN.some(([u, v]) => inside(q.P, u + Q0[0], v + Q0[1])));
    for (const k in PLACE) { const [u, v] = [PLACE[k][0] + Q0[0], PLACE[k][1] + Q0[1]], b = B.find(q => inside(q.P, u, v)); if (b) b.name = k; }
  }
  const inside = (P, u, v) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > v) !== (b[1] > v) && u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
  // the walls of the buildings beside a street from v0 to v1 (its middle line mid): each { b, a, c: its ends, a the northern one, L, n: the way it looks, out: metres from the street's middle }, no further back than reach
  function walls(mid, v0, v1, reach) {
    const W = []; for (const b of B) b.P.forEach((p, k) => { const q = b.P[(k + 1) % b.P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 2.6) return; const n = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (m[1] < v0 || m[1] > v1) return; const d = mid(m[1]) - m[0], out = Math.abs(d); if (out > reach || n[0] * Math.sign(d) < 0.9) return;
      const [a, c] = p[1] < q[1] ? [p, q] : [q, p]; W.push({ b, a, c, L, n, side: Math.sign(d), out, seed: b.seed + k * 5 }); }); return W; }
  const wallAt = (W, side, v) => W.reduce((r, w) => w.side === side && v >= w.a[1] + 0.5 && v <= w.c[1] - 0.5 && !(r && r.out <= w.out) ? w : r, null);   // (the one nearest the street, half a metre in from its ends)

  // ---- what things are made of ----
  let b = null; const UV = [0.0625, 0.0625];
  // a flat panel of three or more corners turned to look along out; lit: how much light of its own it gives by night
  function face(m, pts, out, lit = 0) { const P = pts.map(q => b.X(q)), a0 = b.X([0, 0, 0]), a1 = b.X(out), d = [0, 1, 2].map(i => a1[i] - a0[i]); let N = [0, 0, 0]; P.forEach((q, i) => { const r = P[(i + 1) % P.length]; N[0] += (q[1] - r[1]) * (q[2] + r[2]); N[1] += (q[2] - r[2]) * (q[0] + r[0]); N[2] += (q[0] - r[0]) * (q[1] + r[1]); }); const l = Math.hypot(...N); if (!(l > 1e-14)) return; const w = N[0] * d[0] + N[1] * d[1] + N[2] * d[2] < 0; N = N.map(q => (w ? -q : q) / l); const id = b.id(m); for (let i = 1; i + 1 < P.length; i++) b.tri(id, P[0], P[w ? i + 1 : i], P[w ? i : i + 1], N, N, N, UV, UV, UV, -lit); }
  const up = (u, y, v, ry, fn) => { b.push(new THREE.Matrix4().compose(new THREE.Vector3(u, y, v), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry * D2R), new THREE.Vector3(1, HX, 1))); try { fn(); } finally { b.pop(); } };   // (heights drawn as the buildings' are)
  // a tiled roof with its corners turned up, in the frame it stands in: w, d half its eaves; r, e half its top (a ridge where e is 0); y the eaves, h how high, lift how far the corners rise. rim: the gold edge; ends: gold along the four hips
  function roof(w, d, r, e, y, h, lift, n = 4, ends = true, tile = 'ctTile', x = 0, z = 0) {
    for (let q = 0; q < 4; q++) { const odd = q % 2, W = odd ? d : w, D = odd ? w : d, W1 = odd ? e : r, D1 = odd ? r : e, s = q > 1 ? -1 : 1, put = (a, c, y) => odd ? [x + s * c, y, z + a] : [x + a, y, z + s * c], bow = t => Math.pow(Math.abs(t * 2 - 1), 2.4), out = put(0, 200, 300), side = put(0, 400, 0).map((v, i) => i === 1 ? 0 : v);
      const E = t => put(lerp(-W, W, t), D, y + lift * bow(t)), I = t => put(lerp(-W, W, t) * 0.52 + lerp(-W1, W1, t) * 0.48, D * 0.52 + D1 * 0.48, y + h * 0.36 + lift * 0.2 * bow(t)), T = t => put(lerp(-W1, W1, t), D1, y + h), lo = p => [p[0], p[1] - 0.5, p[2]];
      for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n; face(tile, [E(a), E(c), I(c), I(a)], out, 0.05); face(tile, W1 > 0.01 ? [I(a), I(c), T(c), T(a)] : [I(a), I(c), T(0)], out, 0.05); face('ctGold', [E(a), E(c), lo(E(c)), lo(E(a))], side, 0.45); }
      if (ends) { b.beam('ctTileL', E(1), I(1), 0.42, 0.42, O); b.beam('ctTileL', I(1), T(1), 0.4, 0.4, O); } } }
  const ridge = (r, y) => { b.beam('ctGold', [-r, y + 0.1, 0], [r, y + 0.1, 0], 0.45, 0.5); for (const s of [-1, 1]) face('ctGold', [[s * r, y - 0.1, 0.2], [s * (r + 0.9), y + 1.1, 0.2], [s * r, y + 0.7, 0.2]], [0, 0, 400]), face('ctGold', [[s * r, y - 0.1, -0.2], [s * (r + 0.9), y + 1.1, -0.2], [s * r, y + 0.7, -0.2]], [0, 0, -400]); };
  const knob = y => b.lathe('ctGold', 0, 0, [[0.4, y - 0.2], [0.62, y + 0.4], [0.2, y + 0.9], [0, y + 2]], 5, { cap: false, lit: 0.4 });
  // a tiled eave along a wall, y metres up it, d out, its two ends turned up. (a wall: walls above; y in metres over the building's own ground)
  const on = (w, t, d) => [lerp(w.a[0], w.c[0], t) + w.n[0] * d, lerp(w.a[1], w.c[1], t) + w.n[1] * d];
  function eave(w, y, d, lift = 0.9, n = 4, h = 1.3) { const Y = w.b.g, P = (t, d, y) => { const q = on(w, t, d); return [q[0], Y + y * HX, q[1]]; }, e = d / w.L * 0.5, bow = t => Math.pow(Math.abs(t * 2 - 1), 3), out = [w.n[0] * 200, 300, w.n[1] * 200], side = [w.n[0] * 400, 0, w.n[1] * 400];
    for (let i = 0; i < n; i++) { const s = i / n, t = (i + 1) / n, E = q => P(lerp(-e, 1 + e, q), d, y + lift * bow(q)), T = q => P(q, 0.05, y + h), lo = p => [p[0], p[1] - 0.45 * HX, p[2]]; face('ctTile', [E(s), E(t), T(t), T(s)], out, 0.05); face('ctGold', [E(s), E(t), lo(E(t)), lo(E(s))], side, 0.45); } }
  // awnings over the shops of a wall, one to about 7 m, a little deeper than those of js/map3d/real.js, which they cover
  function awnings(w, d) { if (w.b.h < 3.6) return; const m = Math.max(1, Math.round(w.L / 7.1)), Y = w.b.g, out = [w.n[0] * 300, 300, w.n[1] * 300], side = [w.n[0] * 400, 0, w.n[1] * 400], along = [w.c[0] - w.a[0], 0, w.c[1] - w.a[1]], P = (t, d, y) => { const q = on(w, t, d); return [q[0], Y + y * HX, q[1]]; };
    for (let i = 0; i < m; i++) { const m0 = TRIM[(w.seed + i) % 3], m1 = m0 === 'ctGold' ? 'ctRed' : 'ctGold', a = (i + 0.07) / m, c = (i + 0.93) / m; face(m0, [P(a, 0.05, 4.4), P(c, 0.05, 4.4), P(c, d, 3.3), P(a, d, 3.3)], out, 0.16); face(m1, [P(a, d, 3.3), P(c, d, 3.3), P(c, d, 2.75), P(a, d, 2.75)], side, 0.3); for (const [t, s] of [[a, -1], [c, 1]]) face(m0, [P(t, 0.05, 4.4), P(t, d, 3.3), P(t, 0.05, 3.3)], along.map(v => v * s)); } }
  // a painted balcony right along a wall, its floor y up: the rail's front, its two ends, its floor's edge and a rail of another colour on top; posts: to the floor over it
  function balcony(w, y, d, m0, m1, t0 = 0.04, t1 = 0.96, posts = 0) { const Y = w.b.g, P = (t, d, y) => { const q = on(w, t, d); return [q[0], Y + y * HX, q[1]]; }, side = [w.n[0] * 400, 0, w.n[1] * 400], along = [w.c[0] - w.a[0], 0, w.c[1] - w.a[1]];
    face(m0, [P(t0, d, y), P(t1, d, y), P(t1, d, y + 0.95), P(t0, d, y + 0.95)], side, 0.14); face(m1, [P(t0, d + 0.06, y + 0.95), P(t1, d + 0.06, y + 0.95), P(t1, d + 0.06, y + 1.25), P(t0, d + 0.06, y + 1.25)], side, 0.3); face(m1, [P(t0, d - 0.35, y + 1.25), P(t1, d - 0.35, y + 1.25), P(t1, d + 0.06, y + 1.25), P(t0, d + 0.06, y + 1.25)], [0, 400, 0], 0.1);
    face('ctCream', [P(t0, 0, y + 0.1), P(t1, 0, y + 0.1), P(t1, d, y + 0.1), P(t0, d, y + 0.1)], [0, 400, 0], 0.22); for (const [t, s] of [[t0, -1], [t1, 1]]) face(m0, [P(t, 0, y), P(t, d, y), P(t, d, y + 1.1), P(t, 0, y + 1.1)], along.map(v => v * s));
    if (posts) { const k = Math.max(1, Math.round(w.L / 4)); for (let i = 0; i <= k; i++) { const t = lerp(t0, t1, i / k), e = 0.16 / w.L; face(m1, [P(t - e, d, y + 1.2), P(t + e, d, y + 1.2), P(t + e, d, y + posts), P(t - e, d, y + posts)], side, 0.1); } } }
  // a lantern: a fat red barrel, its middle at y; a string of them between two points, sagging
  const lantern = (u, y, v, r) => b.lathe('ctLantern', u, v, [[r * 0.45, y - r * 0.86], [r, y - r * 0.3], [r, y + r * 0.3], [r * 0.45, y + r * 0.86]], 6, { cap: false, lit: 1.15 });
  const hang = (p, q, sag, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - Math.sin(t * Math.PI) * sag, lerp(p[2], q[2], t)];
  function string(p, q, n, r, sag) { const m = n + 1; for (let i = 0; i < m; i++) b.beam('ctRedD', hang(p, q, sag, i / m), hang(p, q, sag, (i + 1) / m), 0.16, 0.16, O); for (let i = 1; i < m; i++) { const c = hang(p, q, sag, i / m); lantern(c[0], c[1] - r * 0.95, c[2], r); } const c = hang(p, q, sag, 0.5); b.light([c[0], c[1] - r, c[2]], 'warm', 0.32); }
  const garland = (p, q, sag, w) => { const n = 3, z = [0, 0, w / 2], P = (t, s) => hang(p, q, sag, t).map((c, i) => c + z[i] * s); for (let i = 0; i < n; i++) face('ctLantern', [P(i / n, -1), P((i + 1) / n, -1), P((i + 1) / n, 1), P(i / n, 1)], [0, 400, 0], 0.7); };
  // where the strings hang: every gap metres of a street, not over a crossing, from wall to wall, both of them real and reaching at least 0.8 m over the string's ends, which hang high metres over the street, or as low as least on a lower wall.
  // Where there are no two such walls it hangs a little way along the street, or not at all. (roofAt: how high a building stands a metre in from its wall at v, its own ground at 0: its walls, or a part of it that stands on them there, a corner's tower or a wing)
  const roofAt = (w, u, v) => { const x = u - w.n[0] * 1.2, y = v - w.n[1] * 1.2; return w.b.up().reduce((h, [top, Q]) => top > h && inside(Q, x, y) ? top : h, w.b.e); };
  function* strings(mid, W, v0, v1, gap, high, least) { const out = [], end = (side, v, g) => { const w = wallAt(W, side, v); if (!w) return null; const u = lerp(w.a[0], w.c[0], (v - w.a[1]) / (w.c[1] - w.a[1])), h = Math.min(high, (w.b.g - g) / HX + roofAt(w, u, v) - 0.8); return h < least ? null : [u, g + h * HX, v]; };
    for (let v = v1, last = Infinity; v >= v0; v -= gap) { yield; for (const s of [0, 0.2, -0.2, 0.4, -0.4]) { const y = v + s * gap; if (y > v1 || y < v0 || last - y < gap * 0.55 || !clearOf(y, 9.5)) continue; const g = G(mid(y), y), p = end(1, y, g), q = p && end(-1, y, g); if (q) { out.push([p, q]); last = y; break; } } } return out; }

  // ---- the named buildings ----
  // a corner tower of Sing Chong or Sing Fat over the real one's walls (its box by the scan): eaves round it at each stage, red corner posts between, a pointed tiled roof on top. In the frame of its middle, the building's ground at 0
  function tower(tiers, near) { tiers.forEach(([w, d, y], i) => { const last = i === tiers.length - 1, nx = tiers[i + 1]; if (last) { roof(w + 1.7, d + 1.7, 0.3, 0.3, y, 3.4, 1.3, near ? 4 : 2, near); knob(y + 3.4); return; }
      roof(w + 2, d + 2, nx[0] - 0.05, nx[1] - 0.05, y, 1.5, 1.2, near ? 4 : 2, near); b.box('ctCream', 0, y + 0.4, 0, nx[0] * 2 + 0.16, nx[1] * 2 + 0.16, nx[2] - y - 0.4, { win: [2, 1], glow: 0.9, cap: false }); if (near) for (const e of [-1, 1]) for (const f of [-1, 1]) b.box('ctRed', e * nx[0], y + 0.8, f * nx[1], 0.6, 0.6, nx[2] - y - 0.8, O); }); }
  function* buildings(near) {
    yield; const W = walls(GRANT, V0, BUSH, 9.5); yield; const Sx = walls(STOCKTON, V0, SAC, 15), by = n => B.find(q => q.name === n), stand = (n, on, u, v, fn) => { const q = by(n); if (q) up(u + Q0[0], q.g + (q.flat ? q.h - on : 0) * HX, v + Q0[1], 0, fn); }, front = (n, l) => l.filter(w => w.b.name === n && w.L > 5);
    // (stand: on, how high the part of the roof is that holds it, by the scan; where the scan's parts are not drawn it stands on the walls' top)
    // Sing Chong, the north-west corner of Grant Avenue and California Street, and Sing Fat, the south-west one, both of 1908: the scan has a tower on the corner of each, 23 and 24 m
    yield; stand('singChong', 15.5, -24.1, 110.5, () => tower([[3.1, 3.3, 15.6], [3.1, 3.3, 19.4], [2.7, 2.9, 23.1]], near)); yield; stand('singFat', 14.5, -24.7, 141.9, () => tower([[3.1, 3.2, 14.6], [3.1, 3.2, 19.4], [2.7, 2.6, 24.3]], near));
    const cal = CROSS[2]; for (const n of ['singChong', 'singFat']) for (const w of front(n, W).concat(front(n, walls2(n, cal)))) { yield; eave(w, w.b.h - 0.9, 1.5, 0.9, near ? 4 : 2); if (near) balcony(w, 7.6, 0.9, n === 'singFat' ? 'ctGreen' : 'ctRed', 'ctGold'); }
    if (!FULL) return; yield; exchange(near);
    // the Chinese Six Companies' hall, 843 Stockton Street (three storeys of 1908: eaves over its porch and under its roof, a painted balcony between), and the Kong Chow Temple over the post office at Clay and Stockton streets
    yield; for (const w of front('six', Sx)) { eave(w, 4.2, 1.6, 0.9, near ? 4 : 2); eave(w, w.b.h - 0.9, 1.9, 1.1, near ? 4 : 2, 1.7); if (near) balcony(w, 6.2, 0.9, 'ctRed', 'ctGold', 0.05, 0.95, 3); }
    yield; for (const w of front('kong', Sx)) eave(w, w.b.h - 0.7, 1.6, 0.9, near ? 4 : 2); yield; stand('kong', 16.7, -175.6, -53, () => { roof(10.8, 3.5, 8.4, 0.001, 16.7, 2.6, 1.2, near ? 4 : 2, near); ridge(8.4, 19.3); });
  }
  // the old telephone exchange of 1909, 743 Washington Street, a bank since: one low storey behind red columns, and over it a pagoda's roof in three tiers of green tiles with a red band between each two, its front to the north. js/map3d/buildings.js has no
  // outline for it: it stands in the 7.6 m that the two beside it leave free (37.79507, -122.40626), 6.8 m wide at its eaves and lower than both, on the ground at its middle, its walls going on down as theirs do
  const EX = [1.55 + Q0[0], -162.7 + Q0[1]]; if (FULL && !/[?&]m3d-small=old(?:&|$)/.test(location.search)) M3D.noAwning = (x, z) => { const [u, v] = uv(x, z); return Math.abs(u - EX[0]) < 3.6 && Math.abs(v - EX[1]) < 5.4; };   // (one on the side wall of the building east of it ran into its eaves: js/map3d/real.js leaves that one out; ?m3d-small=old: it hangs there)
  function exchange(near) { const [u, v] = EX, n = near ? 4 : 2; up(u, G(u, v), v, 0, () => {
    b.box('ctCream', 0, -5, 0, 6, 9.2, 9, O); roof(3.4, 5.2, 2.2, 3.6, 3.9, 1.2, 0.9, n, near); b.box('ctRed', 0, 4.7, 0, 4.3, 7.1, 2, { win: [3, 1], glow: 0.9, cap: false }); roof(2.75, 4.2, 1.6, 2.6, 6.5, 1.1, 0.85, n, near);
    b.box('ctRed', 0, 7.2, 0, 3.1, 5.1, 2, { win: [3, 1], glow: 0.9, cap: false }); roof(2.1, 3.2, 1.4, 0.001, 9, 1.9, 1, n, near); ridge(1.4, 10.9); if (!near) return;
    for (const [w, d, y] of [[3.4, 5.2, 3.9], [2.75, 4.2, 6.5], [2.1, 3.2, 9]]) b.box('ctRed', 0, y - 0.6, 0, w * 2 - 0.7, d * 2 - 0.7, 0.45, O);   // (the red under each eave)
    for (const x of [-2.8, -1, 1, 2.8]) b.box('ctRed', x, -3, -4.8, 0.42, 0.42, 6.9, O); const F = (m, x0, x1, y0, y1, z, lit) => face(m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, -400], lit);   // (its front: a green beam edged in gold on the columns, a red door between two lit windows)
    b.box('ctGreen', 0, 3.1, -4.85, 6.1, 0.4, 0.55, O); F('ctGold', -3.05, 3.05, 3.02, 3.2, -5.07, 0.45); F('ctRedD', -0.75, 0.75, -1, 2.6, -4.63, 0.1); for (const e of [-1, 1]) { F('ctRed', e * 1.9 - 0.72, e * 1.9 + 0.72, 0.5, 2.75, -4.63, 0.1); F('ctGlow', e * 1.9 - 0.52, e * 1.9 + 0.52, 0.7, 2.55, -4.66, 0.35); }
    b.light([0, 2.9, -5.8], 'warm', 0.3); }); }
  // a building's walls on a cross street whose middle line is at v
  const walls2 = (name, v) => { const q = B.find(q => q.name === name); if (!q) return []; return q.P.map((p, k) => { const c = q.P[(k + 1) % q.P.length], L = Math.hypot(c[0] - p[0], c[1] - p[1]), n = [(c[1] - p[1]) / L, -(c[0] - p[0]) / L]; return { b: q, a: p, c, L, n, side: 1, out: 0, seed: q.seed + k, look: n[1] * Math.sign(v - q.cv) }; }).filter(w => w.look > 0.9 && w.L > 5); };

  // ---- a lamp post of Grant Avenue: two dragons wound round it, a tiled hat over the light ----
  const post = (u, y, v, small) => up(u, y, v, 0, () => { if (!small) { b.cyl('ctBronze', 0, 0, 0, 0.5, 0.4, 0.8, 5, O); b.cyl('ctBronze', 0, 0.8, 0, 0.2, 0.16, 4, 4, O); b.lathe('ctGlow', 0, 0, [[0.4, 4.9], [0.62, 5.3], [0.55, 6]], 5, { cap: false, lit: 1.2 }); b.lathe('ctRed', 0, 0, [[1.15, 6.1], [0.45, 6.5], [0, 7.2]], 5, O); return; } for (const s of [0, Math.PI]) b.tube('ctGold', Array.from({ length: 9 }, (_, i) => { const a = s + i / 8 * TAU * 1.5; return [Math.cos(a) * 0.36, 0.9 + i * 0.46, Math.sin(a) * 0.36]; }), 0.13, 3); });
  // a blade for a shop's sign: a plain coloured board standing out from the wall, a paler panel on each face
  function blade(w, t, y, h, m) { const c = on(w, t, 0.95), Y = w.b.g + y * HX, H = h * HX, e = 0.17, d = 0.78, n = w.n, s = [-n[1], n[0]], P = (a, z, y) => [c[0] + n[0] * a + s[0] * z, Y + y, c[1] + n[1] * a + s[1] * z], q = (z, k) => [s[0] * z * k, 0, s[1] * z * k], pale = m === 'ctGold' ? 'ctRed' : 'ctGold';
    for (const z of [-1, 1]) { face(m, [P(-d, z * e, 0), P(d, z * e, 0), P(d, z * e, H), P(-d, z * e, H)], q(z, 400), 0.55); face(pale, [P(-d * 0.45, z * (e + 0.05), H * 0.1), P(d * 0.45, z * (e + 0.05), H * 0.1), P(d * 0.45, z * (e + 0.05), H * 0.9), P(-d * 0.45, z * (e + 0.05), H * 0.9)], q(z, 400), 0.8); }
    face(m, [P(d, -e, 0), P(d, e, 0), P(d, e, H), P(d, -e, H)], [n[0] * 400, 0, n[1] * 400], 0.55); face(m, [P(-d, -e, H), P(d, -e, H), P(d, e, H), P(-d, e, H)], [0, 400, 0], 0.3); }

  function* build(to) {
    b = to; yield* read(); b.box('ctStone', 0, -120, 0, 1, 1, 1, O);   // (a foot far below keeps the model at the height of its own point: js/map3d/models.js icons)
    yield; const W = walls(GRANT, V0 + 6, BUSH - 4, 9.5), Sx = walls(STOCKTON, V0 + 6, SAC - 4, 15); yield; const Wv = FULL ? walls(WAVERLY, WASH + 4, SAC - 4, 9).filter(w => w.side > 0 && w.b.h > 7.5 && w.b.name !== 'wchurch') : [];
    yield; const plain = w => !/church|stmarys|six/.test(w.b.name || ''), shops = [...W, ...Sx].filter(plain), lines = yield* strings(GRANT, W, V0 + 8, BUSH - 11, 14.5, 8.6, 6), linesS = FULL ? yield* strings(STOCKTON, Sx, V0 + 12, SAC - 12, 25, 9.4, 7.5) : [];
    // from afar: a stripe of colour over the shops of each building, the strings as red bands, the tiled roofs plain
    yield; for (const w of shops) { if (w.seed % 6 === 0) yield; const Y = w.b.g, P = (t, d, y) => { const q = on(w, t, d); return [q[0], Y + y * HX, q[1]]; }; face(TRIM[w.seed % 3], [P(0, 0.05, 4.6), P(1, 0.05, 4.6), P(1, 1.8, 3), P(0, 1.8, 3)], [w.n[0] * 300, 300, w.n[1] * 300], 0.2); }
    yield; for (const [p, q] of lines) garland(p, q, 1.2, 1.7); yield; for (const [p, q] of linesS) garland(p, q, 1.6, 1.8); yield; for (const w of Wv) { const P = (t, y) => { const q = on(w, t, 0.9); return [q[0], w.b.g + y * HX, q[1]]; }; face(TRIM[w.seed % 3], [P(0, 4), P(1, 4), P(1, 10), P(0, 10)], [w.n[0] * 400, 0, w.n[1] * 400], 0.1); }
    yield; yield* buildings(false); const far = b.pos.length / 3; b.lights.length = 0;
    // close in
    yield; b.box('ctStone', 0, -120, 0, 1, 1, 1, O); for (const w of shops) { yield; awnings(w, 1.75); if (w.b.name) continue; const f = Math.floor((w.b.h - 4.4) / 3.5); if (f < 1 || w.seed % 5 === 0) continue; const m0 = TRIM[(w.seed >> 1) % 3], m1 = m0 === 'ctGold' ? 'ctRed' : 'ctGold'; balcony(w, 4.9 + 3.4 * (f > 2 ? 1 : f - 1), 0.9, m0, m1); }
    yield; for (const [p, q] of lines) { yield; string(p, q, 5, 0.95, 1.2); } for (const [p, q] of linesS) { yield; string(p, q, 8, 1, 1.7); }
    yield; for (const w of Wv) { yield; const f = Math.min(4, Math.floor((w.b.h - 3.2) / 3.3)), k = w.seed % 3; for (let i = 0; i < f; i++) balcony(w, 3.9 + 3.3 * i, 1.15, TRIM[k], TRIM[(k + (k === 1 ? 1 : 2)) % 3] === TRIM[k] ? 'ctCream' : TRIM[(k + 2) % 3], 0.05, 0.95, 3.2); if (f && w.L > 6 && w.seed % 2) { const q = on(w, 0.5, 1.2); b.light([q[0], w.b.g + 5 * HX, q[1]], 'warm', 0.26); } }
    yield; yield* buildings(true);
    yield; const posts = []; if (FULL) { for (let v = BUSH - 20, i = 0; v > V0 + 10; v -= 21.75, i++) if (clearOf(v, 9)) for (const s of i % 2 ? [-1] : [1]) { const u = GRANT(v) + s * 4.3; posts.push([u, G(u, v), v]); } for (const p of posts) { yield; post(...p, false); b.light([p[0], p[1] + 5.4 * HX, p[2]], 'warm', 0.24); }
      for (const w of shops) { yield; if (w.b.h < 8 || w.b.name) continue; const m = Math.max(1, Math.round(w.L / 11)); for (let i = 0; i < m; i++) { const q = w.seed * 3 + i * 7; if (q % 4 === 0) continue; blade(w, (i + 0.5) / m + ((q % 5) - 2) * 0.03, 4.9, Math.min(4.6, w.b.h - 6) * (0.75 + (q % 3) * 0.12), SIGN[q % 7]); } } }
    yield; const small = b.pos.length / 3; for (const p of posts) { yield; post(...p, true); }   // (the dragons themselves: under a few pixels from any further off)
    yield; (M3D.lmSmall = M3D.lmSmall || {}).chinatown = [small, 62, far, 30];
    yield; if (M3D.real) { const CS = M3D.real.CS, on = new Map(); for (const q of new Set([...W, ...Sx, ...Wv].map(w => w.b).concat(B.filter(q => q.name)))) { const k = xz(q.cu, q.cv).map(a => Math.floor(a / CS)); on.set(k.join(), k); } M3D.lmTown.chinatown.on = [...on.values()]; }   // (the squares of js/map3d/real.js the dressed buildings stand in: the model waits for them, js/map3d.js townUp)
  }
  const done = () => { b = null; B = []; G = () => 0; };   // (the outlines read for it are let go: with one of them, or with the ground's heights, the whole list would stay)
  const bare = () => { for (const l of [M3D.lmSmall, M3D.lmTown, M3D.lmFeet, M3D.lmOpen]) if (l) delete l.chinatown; };
  (M3D.lmOpen = M3D.lmOpen || {}).chinatown = true; (M3D.lmFeet = M3D.lmFeet || {}).chinatown = () => false;   // (it clears no building, tree or walker)
  { const l = []; for (let v = V0; v <= BUSH; v += 60) { l.push([GRANT(v), v]); if (v < SAC + 30) l.push([STOCKTON(v), v]); } (M3D.lmTown = M3D.lmTown || {}).chinatown = { r: 75 / U, at: l.map(([u, v]) => xz(u, v).map((q, i) => q - p0[i])) }; }   // (it hangs on the real buildings, so it is drawn only where they stand, whole and risen, and only while some of it is in the view: js/map3d.js updateScene, townUp and townZ)
  X.push({ id: 'chinatown', lon: AT[0], lat: AT[1], ex: 1, ry: RY, label: '', flat: true, core: 58, lids: [], mats: M, * build(to) { try { yield* build(to); } catch (e) { bare(); throw e; } finally { done(); } } });

  // ---- the Dragon Gate, in place of the plainer one of js/map3d/icons-sf.js, on the same point: three openings between stone pillars, the middle one wide and high for the cars, each under a green-tiled roof with its corners turned up, gold beams
  // and a plain panel under the middle one, two dragons and a ball on its ridge, a stone lion at each side. 12.6 m across, as wide as the street between its corner buildings here (js/map3d/buildings.js) ----
  const gate = X.find(q => q.id === 'dragongate'); if (gate) { const plain = gate.build, L = ['pos', 'nor', 'uv', 'glow', 'mat', 'sh', 'names', 'lights', 'stack']; gate.mats = Object.assign({}, gate.mats, M);
    gate.build = to => { const n = L.map(k => to[k].length), at = to.M.clone(); b = to; try { gateOf(); } catch (e) { console.warn('3D map, the newer Dragon Gate left out for the one before: ' + (e && e.message || e)); L.forEach((k, i) => { to[k].length = n[i]; }); to.M.copy(at); plain.call(gate, to); } finally { b = null; } }; }   // (should it fail, what was made of it is taken back and the plainer one stands)
  function gateOf() {
    for (const [x, w, d, h] of [[-5.7, 1.1, 1.7, 5.1], [-2.75, 1.25, 2, 7], [2.75, 1.25, 2, 7], [5.7, 1.1, 1.7, 5.1]]) { b.box('ctStone', x, -8, 0, w, d, h + 8); b.box('ctStoneD', x, -8, 0, w + 0.5, d + 0.6, 9); }
    b.box('ctGold', 0, 5.6, 0, 4.4, 1.5, 0.35, { lit: 0.4 }); b.box('ctRed', 0, 5.95, 0, 4.4, 1.2, 1.1); for (const f of [-1, 1]) { b.box('ctTeal', 0, 6.05, f * 0.66, 3.1, 0.12, 0.85, { lit: 0.35 }); b.box('ctGold', 0, 6.25, f * 0.74, 2.5, 0.08, 0.45, { lit: 0.8 }); }
    for (const s of [-1, 1]) { b.box('ctGold', s * 4.2, 4, 0, 1.9, 1.2, 0.3, { lit: 0.4 }); b.box('ctRed', s * 4.2, 4.3, 0, 1.9, 1, 0.8); }
    const cap = (x, y, w, d, r, h, l) => { b.push(new THREE.Matrix4().makeTranslation(x, 0, 0)); b.box('ctGold', 0, y - 0.45, 0, w * 1.7, d * 1.2, 0.45, { lit: 0.3 }); roof(w, d, r, 0.001, y, h, l); ridge(r, y + h); b.pop(); };
    cap(0, 7.4, 4.5, 2.7, 2.5, 2.1, 0.9); for (const s of [-1, 1]) cap(s * 4.55, 5.5, 2.35, 2.2, 1.1, 1.5, 0.7);
    for (const s of [-1, 1]) { b.tube('ctGold', [[s * 2.3, 9.7, 0], [s * 1.9, 10.4, 0], [s * 1.45, 9.95, 0], [s * 1, 10.5, 0], [s * 0.7, 10.35, 0]], 0.22, 4, { cap: true, cap0: true }); }
    b.lathe('ctLantern', 0, 0, [[0, 10], [0.36, 10.3], [0.36, 10.6], [0, 10.95]], 6, { cap: false, lit: 0.6 });
    for (const s of [-1, 1]) { const x = s * 4.2, z = 2.3; b.box('ctStoneD', x, -6, z, 1.1, 1.3, 6.9); b.frustum('ctStone', x, 0.9, z - 0.1, 0.8, 1, 0.55, 0.5, 1.1); b.lathe('ctStone', x, z + 0.15, [[0.2, 1.7], [0.5, 2], [0.48, 2.4], [0.1, 2.7]], 6, O); }
    b.light([0, 6.4, 1.6], 'warm', 1); for (const s of [-1, 1]) b.light([s * 4.2, 4.2, 1.4], 'warm', 0.5);
  }
})();
