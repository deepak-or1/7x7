// Roads: a road's shape from OpenStreetMap, one road at a time (no road database ships with the app). find() gathers the lines of
// one name around a point, from (1) OpenFreeMap's vector tiles (the street map's own source, read at zoom 14 from the seed's tile
// outwards; fast), or, when the tiles fail for any reason but an abort, (2) Overpass (the public servers; often slow or busy).
// build() turns Overpass-like way elements (the tiles' lines are converted to them) into a shape: { name, lines:
// [[[lon, lat], ...], ...], len, box: [w, s, e, n] }. lines[0] is the measuring line, one continuous path from one end of the road
// to the other: distances "along the road" (snap, at, the photo pins) are measured on it, and len is its length in metres. The
// other lines are drawn but not measured (the second loop of a figure-eight, a spur). pack() is the compact copy kept in the shared
// log (encoded polylines); unpack() reads one back and trusts nothing in it. nearby() finds names around a pin using tiles only.
(function () {
  'use strict';
  const R = 6371008.8, RAD = Math.PI / 180, MI = 1609.344, FT = 3.28084;
  // classes: car roads always count (tier 1); a few more only where they hang on the road (tier 2: Twin Peaks' car-free east
  // half is 'pedestrian'); the rest never (footways, steps and the like, and anything not named here)
  const TIER1 = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street']);
  const TIER2 = new Set(['pedestrian', 'service', 'cycleway', 'construction', 'track']);
  const MAXWAYS = 6000, MAXPTS = 200000, MAXLEN = 400000, MAXSEG = 10000; // refused past these many ways or points; a road stops at 400 km; a way with one segment over 10 km is dropped (real road segments are short)
  const JOIN = 15, PREFER = 60; // JOIN: ends this close are joined; PREFER: a car road this much further from the seed than the nearest way still wins
  const STEP = 8, SIDE = 30, PAR = 35, SHORT = 30, MEND = 45; // divided roads: one-way ways resampled every 8 m; a second carriageway within 30 m and 35 deg is dropped; leftovers under 30 m too; MEND: how far a torn end reaches for the kept line
  const TURN = 150, CAP = 200000, TOL = 2; // TURN: no turning back sharper than this at a junction; CAP: path search steps; TOL: simplify to 2 m
  const MAXL = 64, MAXP = 60000, MAXC = 12 * MAXP, NAME = 120; // a road: at most 64 lines, 60,000 points, 720,000 polyline characters; names up to 120 characters
  const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const TIMEOUT = 25000, ROUNDS = 2, PAUSE = [2000, 6000], BODY = 6 * 1048576; // PAUSE[r - 1]: the pause before round r (a third round would wait 6 s); BODY: the largest answer read

  // ---------- small geometry: [lon, lat] in degrees, metres on the ground ----------
  const hav = (a, b) => { const p1 = a[1] * RAD, p2 = b[1] * RAD, h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((b[0] - a[0]) * RAD / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(Math.min(1, h))); };
  const lenOf = l => { let s = 0; for (let i = 1; i < l.length; i++) s += hav(l[i - 1], l[i]); return s; };
  const key = p => Math.round(p[0] * 1e7) + ',' + Math.round(p[1] * 1e7); // the same OSM node comes back with the same coordinates
  const r5 = v => Math.round(v * 1e5) / 1e5;
  const frame = lat => { const kx = Math.cos(lat * RAD) * R * RAD, ky = R * RAD; return p => [p[0] * kx, p[1] * ky]; }; // local equirectangular metres
  const boxOf = lines => { let w = 180, s = 90, e = -180, n = -90; for (const l of lines) for (const p of l) { if (p[0] < w) w = p[0]; if (p[0] > e) e = p[0]; if (p[1] < s) s = p[1]; if (p[1] > n) n = p[1]; } return [w, s, e, n]; };
  // the foot of the perpendicular from p on segment a-b (all in metres): [t clamped to 0..1, squared distance]
  const foot = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1]; return [t, x * x + y * y]; };
  const okLL = (lon, lat) => typeof lon === 'number' && typeof lat === 'number' && isFinite(lon) && isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;
  const clean = s => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, '') : '';
  const tier = hw => typeof hw !== 'string' ? 0 : TIER1.has(hw.endsWith('_link') ? hw.slice(0, -5) : hw) ? 1 : TIER2.has(hw) ? 2 : 0;
  // west-to-east, or south-to-north when the line spans more north-south than east-west: the same road always comes out the same way round
  function flipped(l) {
    const [w, s, e, n] = boxOf([l]), a = l[0], b = l[l.length - 1], ew = (e - w) * Math.cos((s + n) / 2 * RAD) >= n - s;
    return ew ? a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]) : a[1] > b[1] || (a[1] === b[1] && a[0] > b[0]);
  }

  // ---------- build: an Overpass answer (out tags geom) and the point chosen -> a shape ----------
  // 1. ways of the kept classes, sorted by id so the answer's order never matters
  function parse(els) {
    let nw = 0, np = 0; const out = [];
    for (const e of els) {
      if (!e || typeof e !== 'object' || e.type !== 'way') continue;
      const g = e.geometry, t = e.tags; nw++; if (Array.isArray(g)) np += g.length;
      if (nw > MAXWAYS || np > MAXPTS) return null;
      if (!t || typeof t !== 'object' || !Array.isArray(g)) continue;
      const tr = tier(t.highway); if (!tr) continue;
      const pts = [];
      for (const q of g) if (q && okLL(q.lon, q.lat)) { const l = pts[pts.length - 1]; if (!l || l[0] !== q.lon || l[1] !== q.lat) pts.push([q.lon, q.lat]); }
      if (pts.length < 2) continue;
      let long = false; for (let k = 1; k < pts.length && !long; k++) long = hav(pts[k - 1], pts[k]) > MAXSEG; if (long) continue;
      const ow = typeof t.oneway === 'string' ? t.oneway : ''; let one = ow === 'yes' || ow === '1' || ow === 'true' || t.junction === 'roundabout';
      if (ow === '-1') { pts.reverse(); one = true; } // one-way against the drawing direction
      // maybe: the direction is not known (map tiles carry no one-way flag), so the way may be one carriageway of a divided road
      out.push({ id: typeof e.id === 'number' && isFinite(e.id) ? e.id : 0, tier: tr, one, maybe: !one && ow === 'maybe', pts, name: Array.from(clean(t.name)).slice(0, NAME).join('') });
    }
    return out.sort((a, b) => a.id - b.id || (key(a.pts[0]) < key(b.pts[0]) ? -1 : key(a.pts[0]) > key(b.pts[0]) ? 1 : a.pts.length - b.pts.length));
  }
  // 2. the ways that make up the chosen road: the way nearest the seed (a car road unless only paths are near), and every way
  // joined to it, through a shared node or ends within 15 m. Two roads of one name in two towns never touch, so they stay apart.
  function component(ways, seed, M) {
    const S = M(seed); let near = -1, nd = Infinity, car = -1, cd = Infinity;
    ways.forEach((w, i) => {
      const m = w.pts.map(M); let d = Infinity; for (let k = 1; k < m.length; k++) d = Math.min(d, foot(S, m[k - 1], m[k])[1]);
      d = Math.sqrt(d); w.m = m; if (d < nd) { nd = d; near = i; } if (w.tier === 1 && d < cd) { cd = d; car = i; }
    });
    const pick = car >= 0 && cd <= nd + PREFER ? car : near;
    const up = ways.map((w, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); };
    const at = new Map(); ways.forEach((w, i) => w.pts.forEach(p => { const k = key(p), j = at.get(k); if (j === undefined) at.set(k, i); else join(i, j); }));
    const grid = new Map(), gk = (x, y) => Math.floor(x / JOIN) + ',' + Math.floor(y / JOIN);
    ways.forEach((w, i) => [w.m[0], w.m[w.m.length - 1]].forEach(p => { const k = gk(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([i, p]); }));
    for (const [, list] of grid) for (const [i, p] of list) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const [j, q] of grid.get(gk(p[0] + dx * JOIN, p[1] + dy * JOIN)) || []) if (j !== i && Math.hypot(p[0] - q[0], p[1] - q[1]) <= JOIN) join(i, j);
    }
    const root = find(pick);
    return { ways: ways.filter((w, i) => find(i) === root), seedWay: ways[pick] };
  }
  // 3. divided roads: one line where two carriageways run side by side. Two-way ways go first (never cut: a two-way road is one
  // line already), then ways of unknown direction (oneway=maybe, from map tiles: cut like one-way ways), then one-way ways running
  // the road's main direction, then the reverse ones (longest first in each), so one carriageway is kept along the length
  // instead of a mix. A one-way (or maybe) way is resampled every 8 m and a point is dropped when a
  // line already kept runs beside it (the foot of the perpendicular inside a kept segment, so a way that only continues a kept
  // one end to end is not dropped), within 30 m, parallel within 35 deg. What is left of a cut way reaches one point into the
  // dropped stretch on either side, so it meets the kept line, and is kept when at least 30 m long.
  function dedupe(ways, M) {
    const cell = 2 * SIDE, grid = new Map(), gk = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
    const addSeg = (a, b) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell)), seen = new Set(); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = gk(x + dx * cell, y + dy * cell); if (seen.has(k)) continue; seen.add(k); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b]); } } };
    const beside = (p, hd) => { for (const [a, b] of grid.get(gk(p[0], p[1])) || []) { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; if (t <= 0 || t >= 1) continue; if (Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]) > SIDE) continue; let d = Math.abs(Math.atan2(dy, dx) - hd) % Math.PI; if (d > Math.PI / 2) d = Math.PI - d; if (d < PAR * RAD) return true; } return false; };
    // the road's main direction: the principal axis of all its points
    let n = 0, mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0; for (const w of ways) for (const p of w.m) { n++; mx += p[0]; my += p[1]; } mx /= n; my /= n;
    for (const w of ways) for (const p of w.m) { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); }
    const th = Math.atan2(2 * sxy, sxx - syy) / 2, ax = [Math.cos(th), Math.sin(th)];
    const grp = w => { if (!w.one) return w.maybe ? 1 : 0; const a = w.m[0], b = w.m[w.m.length - 1]; return (b[0] - a[0]) * ax[0] + (b[1] - a[1]) * ax[1] >= 0 ? 2 : 3; };
    const dense = pts => { const o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(hav(a, b) / STEP)); for (let q = 1; q <= k; q++) o.push(q === k ? b : [a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k]); } return o; };
    const len = ways.map(w => lenOf(w.pts)), order = ways.map((w, i) => i).sort((a, b) => grp(ways[a]) - grp(ways[b]) || len[b] - len[a] || a - b);
    const out = [];
    for (const i of order) {
      const w = ways[i]; let pieces = [w.pts], cut = false;
      if (w.one || w.maybe) {
        const pts = dense(w.pts), mp = pts.map(M);
        const dbl = mp.map((p, k) => { const a = mp[Math.max(0, k - 1)], b = mp[Math.min(mp.length - 1, k + 1)]; return beside(p, Math.atan2(b[1] - a[1], b[0] - a[0])); });
        if (dbl.some(Boolean)) {
          pieces = []; let k = 0;
          while (k < pts.length) { if (dbl[k]) { k++; continue; } let j = k; while (j + 1 < pts.length && !dbl[j + 1]) j++; pieces.push(pts.slice(Math.max(0, k - 1), Math.min(pts.length, j + 2))); k = j + 1; }
          pieces = pieces.filter(p => p.length >= 2 && lenOf(p) >= SHORT); cut = true;
        }
      }
      for (const p of pieces) { if (cut) p.cut = true; out.push(p); const m = p.map(M); for (let k = 1; k < m.length; k++) addSeg(m[k - 1], m[k]); }
    }
    return out;
  }
  // 3b. mend what that tore: an end left hanging where it was cut, or where it met ways that are now gone (the other carriageway
  // took them), joins the nearest other line within MEND m at the foot of the perpendicular, so the kept road has no gaps.
  // The road's real dead ends never met another way, so they stay as they are. joints: keys where two or more ways met.
  function mend(pieces, joints, M) {
    const use = new Map(); pieces.forEach(l => l.forEach(p => { const k = key(p); use.set(k, (use.get(k) || 0) + 1); }));
    const ends = new Map(), segs = new Map(), gk = (x, y, c) => Math.floor(x / c) + ',' + Math.floor(y / c), ms = pieces.map(l => l.map(M));
    pieces.forEach((l, i) => [0, l.length - 1].forEach(j => { const k = gk(ms[i][j][0], ms[i][j][1], JOIN); if (!ends.has(k)) ends.set(k, []); ends.get(k).push([i, ms[i][j]]); }));
    // each segment goes in the cells along it (a sample every MEND m, with its eight neighbours: a point within MEND m of the segment is
    // within 1.5 MEND of a sample, so the 3 x 3 cells round it reach one), so the work grows with the length and never with a box
    // round a segment; parse() has already dropped any way with a segment over MAXSEG
    ms.forEach((m, i) => { for (let s = 1; s < m.length; s++) { const a = m[s - 1], b = m[s], n = Math.max(1, Math.ceil(Math.min(MAXSEG, Math.hypot(b[0] - a[0], b[1] - a[1])) / MEND)), seen = new Set(); for (let q = 0; q <= n; q++) { const x = a[0] + (b[0] - a[0]) * q / n, y = a[1] + (b[1] - a[1]) * q / n; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = gk(x + dx * MEND, y + dy * MEND, MEND); if (seen.has(k)) continue; seen.add(k); if (!segs.has(k)) segs.set(k, []); segs.get(k).push([i, s]); } } } });
    const ins = pieces.map(() => []), add = pieces.map(() => [null, null]);
    pieces.forEach((l, i) => [0, l.length - 1].forEach((j, side) => {
      const p = l[j], P = ms[i][j], k = key(p);
      if (use.get(k) !== 1 || !(l.cut || joints.has(k))) return; // shared with another piece, or a real dead end
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [q, Q] of ends.get(gk(P[0] + dx * JOIN, P[1] + dy * JOIN, JOIN)) || []) if (q !== i && Math.hypot(P[0] - Q[0], P[1] - Q[1]) <= JOIN) return; // joined end to end later
      let best = null, bd = MEND * MEND;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [q, s] of segs.get(gk(P[0] + dx * MEND, P[1] + dy * MEND, MEND)) || []) {
        if (q === i) continue; const [t, d] = foot(P, ms[q][s - 1], ms[q][s]); if (d < bd) { bd = d; best = [q, s, t]; }
      }
      if (!best) return;
      const [q, s, t] = best, a = pieces[q][s - 1], b = pieces[q][s], L = hav(a, b);
      let f; if (t * L < 1) f = a; else if ((1 - t) * L < 1) f = b; else { f = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; ins[q].push([s, t, f]); }
      add[i][side] = f;
    }));
    return pieces.map((l, i) => {
      let o = l.slice(); ins[i].sort((x, y) => y[0] - x[0] || y[1] - x[1]).forEach(([s, , f]) => o.splice(s, 0, f));
      if (add[i][0]) o.unshift(add[i][0]); if (add[i][1]) o.push(add[i][1]);
      return o;
    });
  }
  // 4. the network: pieces split where they meet, ends within 15 m joined, chains through plain joins merged into one edge each
  function network(pieces, M) {
    const use = new Map(); pieces.forEach(l => l.forEach((p, i) => { const k = key(p); use.set(k, (use.get(k) || 0) + (i === 0 || i === l.length - 1 ? 2 : 1)); }));
    const ids = new Map(), pos = [], nid = p => { const k = key(p); let i = ids.get(k); if (i === undefined) { i = pos.length; ids.set(k, i); pos.push(p); } return i; };
    let edges = [];
    for (const l of pieces) { let cur = [l[0]]; for (let i = 1; i < l.length; i++) { cur.push(l[i]); if (i === l.length - 1 || use.get(key(l[i])) > 1) { edges.push({ a: nid(cur[0]), b: nid(cur[cur.length - 1]), pts: cur }); cur = [l[i]]; } } }
    // ends within 15 m of another end: one node
    const deg = new Array(pos.length).fill(0); edges.forEach(e => { deg[e.a]++; deg[e.b]++; });
    const up = pos.map((p, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const grid = new Map(), gk = (x, y) => Math.floor(x / JOIN) + ',' + Math.floor(y / JOIN), mp = pos.map(M);
    pos.forEach((p, i) => { if (deg[i] !== 1) return; const k = gk(mp[i][0], mp[i][1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
    pos.forEach((p, i) => { if (deg[i] !== 1) return; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(gk(mp[i][0] + dx * JOIN, mp[i][1] + dy * JOIN)) || []) if (j > i && Math.hypot(mp[i][0] - mp[j][0], mp[i][1] - mp[j][1]) <= JOIN) { const a = find(i), b = find(j); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); } });
    edges.forEach(e => { e.a = find(e.a); e.b = find(e.b); });
    edges = joinChains(edges, pos.length);
    edges.forEach(e => { e.m = lenOf(e.pts); });
    return { edges, n: pos.length };
  }
  // edges merged end to end through every node where exactly two of them meet (a closed chain becomes one edge from a node to itself).
  // The next edge's first point is skipped only when it is the same point: ends joined within 15 m keep both, a short step between them.
  function joinChains(edges, n) {
    const adj = Array.from({ length: n }, () => []); edges.forEach((e, i) => { adj[e.a].push(i); adj[e.b].push(i); });
    const used = new Uint8Array(edges.length), out = [];
    const grow = (line, v, last, z) => { for (;;) { if (adj[v].length !== 2) return v; const i = adj[v][0] === last ? adj[v][1] : adj[v][0]; if (used[i] || i === last) return v; used[i] = 1; const e = edges[i], fwd = e.a === v; const p = fwd ? e.pts : e.pts.slice().reverse(); for (let k = p[0][0] === z[0] && p[0][1] === z[1] ? 1 : 0; k < p.length; k++) line.push(p[k]); z = p[p.length - 1]; v = fwd ? e.b : e.a; last = i; } };
    for (let s = 0; s < edges.length; s++) {
      if (used[s]) continue; used[s] = 1; const e = edges[s], line = e.pts.slice();
      const b = grow(line, e.b, s, line[line.length - 1]); let a = e.a;
      if (b !== e.a || adj[e.a].length !== 2) { const back = []; a = grow(back, e.a, s, line[0]); if (back.length) { back.reverse(); line.unshift(...back); } }
      out.push({ a, b, pts: line });
    }
    return out;
  }
  // the measuring line: the longest simple path through the network (no node twice, no sharp turn back at a junction), by a
  // bounded depth-first search; past CAP steps, the longest single edge
  function longest(edges, n) {
    const adj = Array.from({ length: n }, () => []); edges.forEach((e, i) => { if (e.a !== e.b) { adj[e.a].push([i, true]); adj[e.b].push([i, false]); } });
    const dirAt = (pts, from) => { const a = pts[from ? 0 : pts.length - 1]; let b = a; for (let k = 1; k < pts.length; k++) { b = pts[from ? k : pts.length - 1 - k]; if (hav(a, b) >= 5) break; } return Math.atan2(b[1] - a[1], (b[0] - a[0]) * Math.cos(a[1] * RAD)); }; // the heading leaving a node
    const out = edges.map(e => [dirAt(e.pts, true), dirAt(e.pts, false)]); // heading out of a, heading out of b
    const seen = new Uint8Array(n); let steps = 0, best = { m: -1, path: [] }, over = false;
    for (let s = 0; s < n && !over; s++) {
      if (!adj[s].length) continue;
      const path = [], stack = [{ v: s, m: 0, k: 0, inH: null }]; seen[s] = 1;
      while (stack.length) {
        if (++steps > CAP) { over = true; break; }
        const f = stack[stack.length - 1];
        if (f.k === 0 && f.m > best.m + 1e-6) best = { m: f.m, path: path.slice() };
        if (f.k >= adj[f.v].length) { seen[f.v] = 0; stack.pop(); path.pop(); continue; }
        const [i, fwd] = adj[f.v][f.k++], e = edges[i], to = fwd ? e.b : e.a;
        if (seen[to]) continue;
        if (f.inH !== null && adj[f.v].length >= 3) { let t = Math.abs(out[i][fwd ? 0 : 1] - f.inH); if (t > Math.PI) t = 2 * Math.PI - t; if (Math.PI - t > TURN * RAD) continue; } // inH: heading back the way it came
        seen[to] = 1; path.push([i, fwd]); stack.push({ v: to, m: f.m + e.m, k: 0, inH: out[i][fwd ? 1 : 0] });
      }
      seen.fill(0);
    }
    if (over || !best.path.length) { let j = 0; edges.forEach((e, i) => { if (e.m > edges[j].m) j = i; }); return [[j, true]]; }
    return best.path;
  }
  // Douglas-Peucker in local metres, without recursion
  function simplify(l, tol) {
    if (l.length < 3) return l.slice();
    const M = frame(l.reduce((s, p) => s + p[1], 0) / l.length), m = l.map(M), keep = new Uint8Array(l.length), st = [[0, l.length - 1]], t2 = tol * tol;
    keep[0] = keep[l.length - 1] = 1;
    while (st.length) { const [a, b] = st.pop(); let w = -1, wd = t2; for (let i = a + 1; i < b; i++) { const d = foot(m[i], m[a], m[b])[1]; if (d > wd) { wd = d; w = i; } } if (w > 0) { keep[w] = 1; st.push([a, w], [w, b]); } }
    return l.filter((p, i) => keep[i]);
  }
  const tidy = (l, tol) => { const o = []; for (const p of simplify(l, tol)) { const q = [r5(p[0]), r5(p[1])], z = o[o.length - 1]; if (!z || z[0] !== q[0] || z[1] !== q[1]) o.push(q); } return o; }; // 5. simplify, round to 1e-5 degrees
  const cutAt = (l, max) => { let s = 0; for (let i = 1; i < l.length; i++) { const d = hav(l[i - 1], l[i]); if (s + d >= max) { const t = (max - s) / d, a = l[i - 1], b = l[i]; return l.slice(0, i).concat([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]); } s += d; } return l; };

  function make(els, seed) {
    if (!Array.isArray(els)) return { why: 'bad' };
    if (!Array.isArray(seed) || !okLL(seed[0], seed[1])) return { why: 'bad' };
    const all = parse(els); if (!all) return { why: 'bad' }; if (!all.length) return { why: 'none' };
    const M = frame(seed[1]), c = component(all, seed, M);
    const joints = new Map(); c.ways.forEach((w, i) => w.pts.forEach(p => { const k = key(p), j = joints.get(k); joints.set(k, j === undefined || j === i ? i : -1); }));
    const net = network(mend(dedupe(c.ways, M), new Set([...joints].filter(e => e[1] < 0).map(e => e[0])), M), M); if (!net.edges.length) return { why: 'bad' };
    const path = longest(net.edges, net.n), on = new Set(path.map(q => q[0]));
    let main = [];
    for (const [i, fwd] of path) { const p = fwd ? net.edges[i].pts : net.edges[i].pts.slice().reverse(), z = main[main.length - 1]; main.push(...(z && z[0] === p[0][0] && z[1] === p[0][1] ? p.slice(1) : p)); }
    if (flipped(main)) main.reverse();
    if (lenOf(main) > MAXLEN) main = cutAt(main, MAXLEN);
    let tol = TOL, ml = tidy(main, tol); while (ml.length > MAXP) ml = tidy(main, tol *= 2); // too many points even for one line: a coarser copy
    if (ml.length < 2) return { why: 'bad' };
    let left = MAXLEN - lenOf(ml), pts = ml.length; const lines = [ml];
    const rest = joinChains(net.edges.filter((e, i) => !on.has(i)), net.n).map(e => ({ l: tidy(e.pts, TOL), m: lenOf(e.pts) })).filter(x => x.l.length >= 2)
      .sort((a, b) => b.m - a.m || (key(a.l[0]) < key(b.l[0]) ? -1 : 1));
    for (const x of rest) { if (lines.length >= MAXL || pts + x.l.length > MAXP || x.m > left) continue; lines.push(x.l); pts += x.l.length; left -= x.m; }
    return { shape: { name: c.seedWay.name, lines, len: lenOf(ml), box: boxOf(lines) }, ids: c.ways.map(w => w.id) }; // ids: the ways of the chosen road (viaTiles reads their route numbers)
  }
  const build = (ways, seed) => make(ways, seed).shape || null;

  // ---------- the stored copy: standard encoded polylines (precision 5, lat then lon) ----------
  function enc(l) {
    let s = '', pa = 0, po = 0;
    const num = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } s += String.fromCharCode(v + 63); };
    for (const p of l) { const a = Math.round(p[1] * 1e5), o = Math.round(p[0] * 1e5); num(a - pa); num(o - po); pa = a; po = o; }
    return s;
  }
  const pack = shape => ({ l: shape.lines.map(enc), len: Math.round(shape.len) });
  // from the shared log, so nothing in it is trusted: own properties only, strings only, bounded sizes, coordinates in range
  function unpack(packed) {
    if (!packed || typeof packed !== 'object' || !Object.prototype.hasOwnProperty.call(packed, 'l')) return null;
    const ls = packed.l; if (!Array.isArray(ls) || !ls.length || ls.length > MAXL) return null;
    let chars = 0, total = 0; for (const s of ls) { if (typeof s !== 'string') return null; chars += s.length; } if (chars > MAXC) return null;
    const lines = [];
    for (const s of ls) {
      const l = []; let i = 0, a = 0, o = 0;
      const num = () => { let r = 0, sh = 0, b; do { if (i >= s.length || sh > 25) return null; b = s.charCodeAt(i++) - 63; if (b < 0 || b > 63) return null; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; };
      while (i < s.length) {
        const da = num(); if (da === null) return null; const dn = num(); if (dn === null) return null;
        a += da; o += dn; if (Math.abs(a) > 9e6 || Math.abs(o) > 18e6) return null;
        if (++total > MAXP) return null; l.push([o / 1e5, a / 1e5]);
      }
      if (l.length < 2) return null;
      lines.push(l);
    }
    return { lines, len: lenOf(lines[0]), box: boxOf(lines) };
  }

  // ---------- along the measuring line ----------
  const cums = new WeakMap(); // line -> its cumulative metres (shapes are not changed once made)
  function measure(l) { const c = new Float64Array(l.length); for (let i = 1; i < l.length; i++) c[i] = c[i - 1] + hav(l[i - 1], l[i]); return c; }
  const cum = l => { let c = cums.get(l); if (!c) { c = measure(l); cums.set(l, c); } return c; };
  // the nearest point of the measuring line: m metres along it, d metres away, and where it is
  function snap(shape, lon, lat) {
    const l = shape.lines[0], c = cum(l), M = frame(lat), P = M([lon, lat]); let bi = 0, bt = 0, bd = Infinity;
    for (let i = 1; i < l.length; i++) { const [t, d] = foot(P, M(l[i - 1]), M(l[i])); if (d < bd) { bd = d; bi = i; bt = t; } }
    if (l.length < 2) return { m: 0, d: hav([lon, lat], l[0]), lon: l[0][0], lat: l[0][1] };
    const a = l[bi - 1], b = l[bi], q = [a[0] + (b[0] - a[0]) * bt, a[1] + (b[1] - a[1]) * bt];
    return { m: c[bi - 1] + (c[bi] - c[bi - 1]) * bt, d: hav([lon, lat], q), lon: q[0], lat: q[1] };
  }
  function at(shape, m) {
    const l = shape.lines[0], c = cum(l), n = l.length;
    if (!(m > 0)) return l[0].slice(); if (m >= c[n - 1]) return l[n - 1].slice();
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= m) lo = mid; else hi = mid; }
    const t = c[hi] > c[lo] ? (m - c[lo]) / (c[hi] - c[lo]) : 0, a = l[lo], b = l[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  // plain compass words for the two ends, on the axis the measuring line spans most
  function ends(shape) {
    const l = shape.lines[0], [w, s, e, n] = boxOf([l]), a = l[0], b = l[l.length - 1];
    if ((e - w) * Math.cos((s + n) / 2 * RAD) >= n - s) return a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? ['west', 'east'] : ['east', 'west'];
    return a[1] < b[1] || (a[1] === b[1] && a[0] <= b[0]) ? ['south', 'north'] : ['north', 'south'];
  }
  const miles = m => { m = isFinite(m) && m > 0 ? m : 0; return m < 0.1 * MI ? Math.round(m * FT / 10) * 10 + ' ft' : (m / MI).toFixed(1) + ' mi'; };

  // ---------- Overpass ----------
  const deg6 = v => String(Math.round(v * 1e6) / 1e6);
  const query = {
    // null when refused: not a string, empty, over 120 characters, or a position out of range
    byName(name, lon, lat) {
      if (typeof name !== 'string' || !okLL(lon, lat)) return null;
      const n = clean(name); if (!n.trim() || Array.from(n).length > NAME) return null;
      return `[out:json][timeout:25];way(around:40000,${deg6(lat)},${deg6(lon)})["highway"]["name"="${n.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"];out tags geom;`;
    },
  };
  const fail = (code, msg) => Object.assign(new Error(msg || 'road ' + code), { code });
  const sleep = (ms, signal) => new Promise(res => setTimeout(res, ms, signal)); // the pause between rounds; stops via guard()
  // p, but rejected the moment the signal fires (an injected fetch or wait need not listen to it)
  const guard = (p, signal, code) => !signal ? p : new Promise((res, rej) => {
    const on = () => rej(fail(code)); if (signal.aborted) return on();
    signal.addEventListener('abort', on, { once: true });
    p.then(v => { signal.removeEventListener('abort', on); res(v); }, e => { signal.removeEventListener('abort', on); rej(e); });
  });
  // the body as text (or bytes when bin), or null past max bytes (read in pieces, so a huge answer is never read past the limit)
  async function read(res, max, bin) {
    const h = res.headers && typeof res.headers.get === 'function' ? +res.headers.get('content-length') : 0; if (h > max) return null;
    if (res.body && typeof res.body.getReader === 'function' && (bin || typeof TextDecoder === 'function')) {
      const rd = res.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > max) { rd.cancel().catch(() => {}); return null; } parts.push(value); }
      const all = new Uint8Array(n); let o = 0; for (const v of parts) { all.set(v, o); o += v.byteLength; }
      return bin ? all : new TextDecoder().decode(all);
    }
    if (bin) { const b = typeof res.arrayBuffer === 'function' ? await res.arrayBuffer() : null; return b && b.byteLength <= max ? new Uint8Array(b) : null; }
    const s = await res.text(); return typeof s === 'string' && s.length <= max ? s : null;
  }
  // one request once, ms to answer: { ok, body } or { why: 'gone' (404) | 'busy' (timed out, any other status) | 'net' | 'big' | 'stopped' }
  async function call(f, url, init, ms, max, bin, signal) {
    const ac = new AbortController(); let slow = false;
    const timer = setTimeout(() => { slow = true; ac.abort(); }, ms), stop = () => ac.abort();
    if (signal) signal.addEventListener('abort', stop, { once: true });
    try {
      const res = await guard(Promise.resolve(f(url, Object.assign({}, init, { referrerPolicy: 'no-referrer', credentials: 'omit', signal: ac.signal }))), ac.signal, 'abort');
      const st = res && typeof res.status === 'number' ? res.status : 0;
      if (st < 200 || st > 299) { try { if (res && res.body && res.body.cancel) res.body.cancel().catch(() => {}); } catch (e) {} return { why: st === 404 ? 'gone' : 'busy' }; }
      const b = await guard(read(res, max, bin), ac.signal, 'abort'); return b === null ? { why: 'big' } : { ok: true, body: b };
    } catch (e) {
      return signal && signal.aborted ? { why: 'stopped' } : slow ? { why: 'busy' } : { why: 'net' };
    } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', stop); }
  }
  // one Overpass server once: { ok, json } or { why: 'busy' | 'net' | 'big' | 'stopped' }; a 429, 5xx, anything else: the next server
  async function attempt(f, url, ql, signal) {
    const got = await call(f, url, { method: 'POST', body: 'data=' + encodeURIComponent(ql), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, TIMEOUT, BODY, false, signal);
    if (!got.ok) return { why: got.why === 'gone' ? 'busy' : got.why };
    let j; try { j = JSON.parse(got.body); } catch (e) { return { why: 'busy' }; }
    if (!j || typeof j !== 'object' || !Array.isArray(j.elements)) return { why: 'busy' };
    if (typeof j.remark === 'string' && /error/i.test(j.remark)) return { why: 'busy' }; // a timed-out query: the elements may be cut short
    return { ok: true, json: j };
  }
  // every server in order, two rounds, a pause between rounds; opts: { signal, fetch, wait(ms), onTry(n) }; from: tries already told
  async function ask(ql, opts, from) {
    const o = opts || {}, signal = o.signal, f = o.fetch || (typeof fetch === 'function' ? fetch : null), wait = o.wait || sleep;
    if (signal && signal.aborted) throw fail('stopped');
    if (offline() || !f) throw fail('offline');
    let n = 0, net = 0;
    for (let r = 0; r < ROUNDS; r++) {
      if (r) await guard(Promise.resolve(wait(PAUSE[r - 1], signal)), signal, 'stopped');
      for (const url of SERVERS) {
        if (signal && signal.aborted) throw fail('stopped');
        n++; tell(o, n + (from || 0));
        const got = await attempt(f, url, ql, signal);
        if (got.ok) return got.json;
        if (got.why === 'stopped') throw fail('stopped');
        if (got.why === 'big') throw fail('bad', 'the answer is too big');
        if (got.why === 'net') net++;
      }
    }
    throw fail(net === n ? 'offline' : 'busy');
  }
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const tell = (o, n) => { if (typeof o.onTry === 'function') { try { o.onTry(n); } catch (e) {} } };

  // ---------- map tiles: OpenFreeMap vector tiles (the OpenMapTiles schema, the street map's own source), asked first ----------
  const TJ = 'https://tiles.openfreemap.org/planet', TJBASE = 'https://tiles.openfreemap.org/', Z = 14, NT = 2 ** Z;
  const TJWAIT = 8000, TJBODY = 65536, TJAGE = 1800000, TWAIT = 10000, TBODY = 4 * 1048576, POOL = 6, MAXT = 120; // TileJSON: 8 s, 64 KB, kept 30 min; a tile: 10 s, 4 MB; 6 at a time, 120 a road
  const FEATS = 20000, LPTS = 20000, STR = 512; // per tile: features read, points a line, bytes a string
  const tpls = new WeakMap(); // fetch -> { tpl, at }: the tile URL template (versioned; the version changes weekly)
  const NOLINES = { ext: 4096, f: [] };
  // where a point is in tiles at zoom 14 (fractional: the whole part is the tile), and back
  const world = (lon, lat) => { const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * RAD); return [(lon + 180) / 360 * NT, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * NT]; };
  const toLL = (gx, gy) => [gx / NT * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * gy / NT))) / RAD];
  const fill = (t, x, y) => t.split('{z}').join(Z).split('{x}').join(x).split('{y}').join(y);
  function okTpl(t) {
    if (typeof t !== 'string' || t.length > 512 || !t.startsWith(TJBASE) || ['{z}', '{x}', '{y}'].some(p => !t.includes(p))) return false;
    try { const u = new URL(fill(t, 0, 0)); return u.protocol === 'https:' && u.host === 'tiles.openfreemap.org' && !u.username && !u.password; } catch (e) { return false; }
  }
  // one crawl's state: its own abort (the caller's signal, and everything left in flight once it ends), the requests and the network errors
  function open(o) {
    const ac = new AbortController(), outer = o.signal, stop = () => ac.abort();
    if (outer) outer.addEventListener('abort', stop, { once: true });
    return { f: o.fetch || fetch, signal: ac.signal, n: 0, nets: 0, tpl: null, renewed: null, close() { ac.abort(); if (outer) outer.removeEventListener('abort', stop); } };
  }
  const miss = (S, why) => fail(why === 'stopped' ? 'stopped' : S.nets === S.n ? 'offline' : 'busy');
  async function req(S, url, ms, max, bin) {
    if (S.signal.aborted) return { why: 'stopped' };
    S.n++; const g = await call(S.f, url, { method: 'GET' }, ms, max, bin, S.signal); if (g.why === 'net') S.nets++; return g;
  }
  async function template(S, fresh) {
    const c = tpls.get(S.f); if (!fresh && c && Date.now() - c.at < TJAGE) return c.tpl; if (fresh) tpls.delete(S.f);
    const g = await req(S, TJ, TJWAIT, TJBODY, false); if (!g.ok) throw miss(S, g.why);
    let t = null; try { const j = JSON.parse(g.body); t = j && Array.isArray(j.tiles) ? j.tiles[0] : null; } catch (e) {}
    if (!okTpl(t)) { tpls.delete(S.f); throw fail('busy', 'the tile index is not usable'); }
    tpls.set(S.f, { tpl: t, at: Date.now() }); return t;
  }
  // one tile's bytes, or null for no lines (missing even under a fresh template, or over 4 MB unless strict); one retry on failure.
  // A 404 under the remembered template asks the TileJSON again, once a crawl, and every tile that 404'd tries the new one.
  async function tile(S, x, y, strict) {
    for (let tries = 0; ;) {
      const tpl = S.tpl, g = await req(S, fill(tpl, x, y), TWAIT, TBODY, true);
      if (g.ok) return g.body;
      if (g.why === 'stopped') throw fail('stopped');
      if (g.why === 'big') { if (strict) throw fail('bad', 'the tile is too big'); return null; }
      if (g.why === 'gone') {
        if (!S.renewed) S.renewed = template(S, true).then(t => { S.tpl = t; });
        await S.renewed; if (S.tpl === tpl) return null; continue;
      }
      if (++tries > 1) throw miss(S, g.why);
    }
  }
  // runs each([x, y]) over a queue that grows as it goes, POOL at a time; rejects on the first failure or the caller's abort
  const pool = (S, queue, each) => new Promise((res, rej) => {
    let busy = 0, over = false;
    const next = () => {
      if (over) return;
      if (S.signal.aborted) { over = true; return rej(fail('stopped')); }
      while (busy < POOL && queue.length) { busy++; Promise.resolve(queue.shift()).then(each).then(() => { busy--; next(); }, e => { over = true; rej(e); }); }
      if (!busy) { over = true; res(); }
    };
    next();
  });

  // ---------- reading a vector tile (protobuf, Mapbox Vector Tile 2) ----------
  // Untrusted bytes: every read checks the end of its message, every loop moves forward through a bounded buffer, and any fault
  // (a length past the end, a varint over 10 bytes, a command count larger than its message) discards the whole tile.
  const BAD = new Error('tile');
  const no = () => { throw BAD; };
  function vi(r) { let v = 0, m = 1, c; do { if (r.p >= r.e || m > 1e19) no(); c = r.b[r.p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
  function skip(r, w) { if (w === 0) vi(r); else if (w === 1) r.p += 8; else if (w === 2) { const n = vi(r); r.p += n; } else if (w === 5) r.p += 4; else no(); if (r.p > r.e) no(); }
  function sub(r) { const n = vi(r); if (n > r.e - r.p) no(); const s = { b: r.b, p: r.p, e: r.p + n }; r.p += n; return s; }
  let utf = null;
  const str = r => { const s = sub(r); if (s.e - s.p > STR) return null; utf = utf || new TextDecoder(); return utf.decode(r.b.subarray(s.p, s.e)); };
  const field = r => { const t = vi(r), f = Math.floor(t / 8); if (!f) no(); return [f, t % 8]; };
  // the tile class -> the highway class build() keeps, or '' to drop it (footways, steps, bridleways, raceways, busways, the unknown)
  const kind = (c, s) => typeof c !== 'string' ? '' : /^(motorway|trunk|primary|secondary|tertiary|service|track)$/.test(c) ? c : c === 'minor' ? 'residential'
    : c === 'path' ? (s === 'pedestrian' || s === 'cycleway' ? s : '') : c.endsWith('_construction') ? 'construction' : '';
  // a route number as the tiles give it (ref, network, route_1_network) -> { net, ref } or null. Only 1 to 4 capital letters and digits,
  // at least one a digit, are taken (the number is drawn inside an SVG and on the map, and comes from an outside service; a name's
  // letters such as Las Vegas' 'FSE' are not a route); net: 'I' an Interstate, 'US' a US
  // route, 'CA' a California route, 'ST' any other numbered road
  const REF = /^(?=.*[0-9])[0-9A-Z]{1,4}$/, NETS = ['I', 'US', 'CA', 'ST'];
  const markOf = (ref, nw, r1) => { const f = typeof ref === 'string' ? ref.trim().toUpperCase() : ''; if (!REF.test(f)) return null; return { net: nw === 'us-interstate' ? 'I' : nw === 'us-highway' ? 'US' : nw === 'us-state' && r1 === 'US:CA' ? 'CA' : 'ST', ref: f }; };
  // the lines of the transportation_name layer whose name want() accepts (2: exactly, 1: once normalised): { ext, f: [{ name, hw,
  // exact, mk: its route number or null, lines: [[[x, y], ...], ...] }] } in tile units. Other layers are stepped over by their length, never decoded.
  function decode(b, want, strict) {
    try {
      const r = { b, p: 0, e: b.length }; let L = null;
      while (r.p < r.e) { const [f, w] = field(r); if (f === 3 && w === 2) { const s = sub(r); if (!L && layerName(s) === 'transportation_name') L = s; } else skip(r, w); } // the whole tile is walked, so a cut tile is caught
      return L ? layer(L, want) : NOLINES;
    } catch (e) { if (strict) throw fail('bad', 'the tile is not usable'); return NOLINES; }
  }
  function layerName(s) { const r = { b: s.b, p: s.p, e: s.e }; while (r.p < r.e) { const [f, w] = field(r); if (f === 1 && w === 2) return str(r); skip(r, w); } return ''; }
  function layer(s, want) {
    const r = { b: s.b, p: s.p, e: s.e }, feats = [], keys = [], vals = []; let ext = 4096;
    while (r.p < r.e) {
      const [f, w] = field(r);
      if (f === 2 && w === 2) { const q = sub(r); if (feats.length < FEATS) feats.push(q); }
      else if (f === 3 && w === 2) keys.push(str(r));
      else if (f === 4 && w === 2) { const q = sub(r); let v = null; while (q.p < q.e) { const [g, x] = field(q); if (g === 1 && x === 2) v = str(q); else skip(q, x); } vals.push(v); } // strings only; other values null
      else if (f === 5 && w === 0) { ext = vi(r); if (!(ext >= 1 && ext <= 1048576)) no(); }
      else skip(r, w);
    }
    const kn = keys.indexOf('name'), kc = keys.indexOf('class'), ks = keys.indexOf('subclass'), kr = keys.indexOf('ref'), kw = keys.indexOf('network'), k1 = keys.indexOf('route_1_network'), memo = new Map(), out = [];
    if (kn < 0) return { ext, f: out };
    for (const q of feats) {
      let tags = null, type = 0, geo = null;
      while (q.p < q.e) { const [f, w] = field(q); if (f === 2 && w === 2) tags = sub(q); else if (f === 3 && w === 0) type = vi(q); else if (f === 4 && w === 2) geo = sub(q); else skip(q, w); }
      if (type !== 2 || !tags || !geo) continue; // line strings only
      let nm = null, cl = null, sc = null, rf = null, nw = null, r1 = null;
      while (tags.p < tags.e) { const k = vi(tags), v = vi(tags), val = v < vals.length ? vals[v] : null; if (k === kn) nm = val; else if (k === kc) cl = val; else if (k === ks) sc = val; else if (k === kr) rf = val; else if (k === kw) nw = val; else if (k === k1) r1 = val; }
      if (typeof nm !== 'string' || !nm) continue;
      const hw = kind(cl, sc); if (!hw) continue;
      let m = memo.get(nm); if (m === undefined) memo.set(nm, m = want(nm)); if (!m) continue;
      const ls = geom(geo); if (ls && ls.length) out.push({ name: nm, hw, exact: m === 2, mk: sc === 'junction' ? null : markOf(rf, nw, r1), lines: ls }); // a junction's ref is an exit number
    }
    return { ext, f: out };
  }
  // MoveTo / LineTo commands with zigzag deltas -> lines; null (the feature is dropped) past LPTS points in one line
  function geom(g) {
    const ls = []; let x = 0, y = 0, cur = null;
    while (g.p < g.e) {
      const c = vi(g), id = c % 8, n = Math.floor(c / 8);
      if (id === 7) continue; // ClosePath: polygons only
      if ((id !== 1 && id !== 2) || n * 2 > g.e - g.p) no(); // each point takes two varints of at least a byte each
      for (let k = 0; k < n; k++) {
        const a = vi(g), b = vi(g); x += a % 2 ? -(a + 1) / 2 : a / 2; y += b % 2 ? -(b + 1) / 2 : b / 2;
        if (id === 1) { cur = [[x, y]]; ls.push(cur); } else { if (!cur) no(); if (cur.length >= LPTS) return null; cur.push([x, y]); }
      }
    }
    return ls.filter(l => l.length >= 2);
  }
  // a line in tile units cut to its own tile's square [0, E]: the pieces inside; a piece that leaves ends exactly on the edge. Each
  // segment is cut from its lower end (x, then y) and edge points are put exactly on the edge, so two tiles holding the same segment
  // compute the same point (the tile maker cuts each tile's copy at its own buffer edge, so they can differ by a few centimetres:
  // rejoin() and the 15 m join take that); a stretch lying along the right or bottom edge belongs to the tile beyond it.
  function clip(l, E) {
    const out = [], edge = v => v < 1e-9 ? 0 : v > E - 1e-9 ? E : v; let cur = null;
    for (let i = 1; i < l.length; i++) {
      let a = l[i - 1], b = l[i]; const sw = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]); if (sw) { const t = a; a = b; b = t; }
      const dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true;
      for (const [p, q] of [[-dx, a[0]], [dx, E - a[0]], [-dy, a[1]], [dy, E - a[1]]]) { if (p === 0) { if (q < 0) ok = false; } else { const t = q / p; if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; } } // Liang-Barsky
      if (!ok || t0 > t1) { cur = null; continue; }
      const at = t => t <= 0 ? a : t >= 1 ? b : [edge(a[0] + dx * t), edge(a[1] + dy * t)];
      let P = at(t0), Q = at(t1), s0 = t0, s1 = t1; if (sw) { const t = P; P = Q; Q = t; s0 = 1 - t1; s1 = 1 - t0; }
      if ((P[0] === E && Q[0] === E) || (P[1] === E && Q[1] === E)) { cur = null; continue; }
      if (!cur || s0 > 0) { cur = [P]; out.push(cur); }
      const z = cur[cur.length - 1]; if (z[0] !== Q[0] || z[1] !== Q[1]) cur.push(Q);
      if (s1 < 1) cur = null;
    }
    return out.filter(p => p.length >= 2);
  }
  // names compared once normalised: lower case, no full stops, single spaces, street abbreviations written out
  const ABBR = new Map([['st', 'street'], ['ave', 'avenue'], ['blvd', 'boulevard'], ['rd', 'road'], ['dr', 'drive'], ['hwy', 'highway'], ['ln', 'lane'], ['ct', 'court'], ['pl', 'place'], ['pkwy', 'parkway'], ['ter', 'terrace'], ['cir', 'circle']]);
  const norm = s => s.toLowerCase().replace(/\./g, ' ').trim().split(/\s+/).map(w => ABBR.get(w) || w).join(' ');
  const matcher = name => { const n = clean(name).trim(), nn = norm(n); return s => s === n ? 2 : norm(s) === nn ? 1 : 0; };

  // pieces that only continue each other (two ends within 1 m, the same class, no third end there: a seam, or where the map split a
  // line) joined back into one, so dedupe()'s longest first weighs whole carriageways, not tile-sized pieces (else the kept side of
  // a divided road can swap at every seam). Ends 0.1 m apart (each tile cuts its copy at its own buffer edge) keep both points.
  // Pieces join whatever their route numbers; each joined piece keeps its pieces with theirs (parts: [[mark or null, points], ...]) for viaTiles.
  function rejoin(list) {
    const cell = 1e-5, grid = new Map(), gk = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell), end = (g, s) => s ? g.pts[g.pts.length - 1] : g.pts[0];
    list.forEach((g, i) => [0, 1].forEach(s => { const p = end(g, s), k = gk(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([i, s]); }));
    const mate = list.map(() => [null, null]), near = (i, s) => { const p = end(list[i], s), o = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [j, t] of grid.get(gk(p[0] + dx * cell, p[1] + dy * cell)) || []) if ((j !== i || t !== s) && hav(p, end(list[j], t)) <= 1) o.push([j, t]); return o; };
    list.forEach((g, i) => [0, 1].forEach(s => { const o = near(i, s); if (o.length === 1 && o[0][0] !== i && list[o[0][0]].f.hw === g.f.hw && near(o[0][0], o[0][1]).length === 1) mate[i][s] = o[0]; }));
    const used = new Uint8Array(list.length), out = [];
    const walk = (i, s) => { // from piece i entered at end s, onwards through the mates
      const pts = [], f = list[i].f, parts = [];
      for (;;) {
        used[i] = 1; const p = s ? list[i].pts.slice().reverse() : list[i].pts, z = pts[pts.length - 1]; parts.push([list[i].f.mk || null, list[i].pts]);
        for (let k = z && z[0] === p[0][0] && z[1] === p[0][1] ? 1 : 0; k < p.length; k++) pts.push(p[k]);
        const m = mate[i][1 - s]; if (!m || used[m[0]]) break; i = m[0]; s = m[1];
      }
      out.push({ f, pts, parts });
    };
    list.forEach((g, i) => { if (!used[i] && !mate[i][0]) walk(i, 0); else if (!used[i] && !mate[i][1]) walk(i, 1); }); // chains from a free end
    list.forEach((g, i) => { if (!used[i]) walk(i, 0); }); // closed loops
    return out;
  }
  // the route number that runs along at least half of the kept shape's length, when one does (Mission Street carries US 101 for a few
  // blocks only): each stretch of the shape (10 m at most) takes the number of the nearest tile line of the chosen road (ways: rejoin()'s,
  // with their parts), found through a 20 m grid of their segments. -> the shape, with net and ref when one does
  function markRoad(shape, ways, lat) {
    const M = frame(lat), C = 20, grid = new Map(), gk = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C), segs = [];
    for (const g of ways) for (const [mk, pts] of g.parts) { const m = pts.map(M); for (let k = 1; k < m.length; k++) { const a = m[k - 1], b = m[k], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / C)), i = segs.push([a, b, mk]) - 1, seen = new Set(); for (let q = 0; q <= n; q++) { const key = gk(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n); if (seen.has(key)) continue; seen.add(key); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); } } }
    const n = new Map(); let all = 0;
    for (const l of shape.lines) for (let k = 1; k < l.length; k++) {
      const a = M(l[k - 1]), b = M(l[k]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(L / 10));
      for (let q = 0; q < steps; q++) {
        const t = (q + .5) / steps, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], cx = Math.floor(p[0] / C), cy = Math.floor(p[1] / C); let best = null, bd = Infinity;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of grid.get((cx + dx) + ',' + (cy + dy)) || []) { const d = foot(p, segs[i][0], segs[i][1])[1]; if (d < bd) { bd = d; best = segs[i][2]; } }
        all += L / steps; if (best) { const key = best.net + ' ' + best.ref; n.set(key, (n.get(key) || 0) + L / steps); }
      }
    }
    let top = null; for (const [key, m] of n) if (!top || m > top[1]) top = [key, m];
    if (!top || top[1] * 2 < all) return shape;
    const [net, ref] = top[0].split(' '); return Object.assign(shape, { ref, net });
  }
  // the road from tiles: the seed's tile, its eight neighbours when it holds no line of that name, then every tile a matching line
  // runs into (an edge touched or crossed: the neighbour on that side, the diagonal at a corner), at most 120 tiles; then the
  // lines named exactly when there are any, else the ones that match once normalised, as Overpass-like ways for build()
  async function viaTiles(name, lon, lat, o) {
    const S = open(o);
    try {
      const want = matcher(name), [gx, gy] = world(lon, lat), X = Math.floor(gx), Y = Math.floor(gy), queue = [], seen = new Set(), got = [];
      const add = (x, y) => { if (x < 0 || y < 0 || x >= NT || y >= NT) return; const k = x + ',' + y; if (seen.has(k) || seen.size >= MAXT) return; seen.add(k); queue.push([x, y]); };
      S.tpl = await template(S, false); add(X, Y);
      await pool(S, queue, async ([x, y]) => {
        const b = await tile(S, x, y), d = b ? decode(b, want) : NOLINES, E = d.ext; let i = 0;
        for (const f of d.f) for (const l of f.lines) {
          for (const p of clip(l, E)) got.push({ x, y, i: i++, f, pts: p.map(q => toLL(x + q[0] / E, y + q[1] / E)) });
          for (const p of l) { const dx = p[0] <= 0 ? -1 : p[0] >= E ? 1 : 0, dy = p[1] <= 0 ? -1 : p[1] >= E ? 1 : 0; if (dx) add(x + dx, y); if (dy) add(x, y + dy); if (dx && dy) add(x + dx, y + dy); }
        }
        if (!d.f.length && x === X && y === Y) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) add(X + dx, Y + dy);
      });
      got.sort((a, b) => a.x - b.x || a.y - b.y || a.i - b.i); // the order the tiles arrived in never matters
      const ex = got.some(g => g.f.exact), rejoined = rejoin(got.filter(g => g.f.exact || !ex)), els = rejoined.map((g, i) => ({ type: 'way', id: i + 1, tags: { name: g.f.name, highway: g.f.hw, oneway: 'maybe' }, geometry: g.pts.map(p => ({ lat: p[1], lon: p[0] })) }));
      if (!els.length) throw fail('none');
      const r = make(els, [lon, lat]); if (r.why) throw fail(r.why);
      return markRoad(r.shape, r.ids.map(id => id >= 1 && id <= els.length ? rejoined[id - 1] : null).filter(Boolean), lat);
    } finally { S.close(); }
  }
  // the lines want() accepts in the tiles intersecting a box radius metres round a point: each(f, d, q) with the feature, its distance
  // in metres and its nearest point [lon, lat], for every feature within radius. Rejects as nearby() does
  const within = (v, lo, hi, d) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  async function scan(lon, lat, radius, want, { signal, fetch: f } = {}, each) {
    if (signal && signal.aborted) throw fail('stopped');
    if (!okLL(lon, lat)) throw fail('bad', 'that position cannot be looked up');
    if (offline() || !(f || typeof fetch === 'function')) throw fail('offline');
    const angular = radius / R, dy = angular / RAD;
    if (Math.abs(lat) > toLL(0, 0)[1] + dy) return; // beyond the Mercator map
    const dx = Math.asin(Math.sin(angular) / Math.cos(lat * RAD)) / RAD;
    const [w, n] = world(lon - dx, lat + dy), [e, s] = world(lon + dx, lat - dy), queue = [];
    for (let x = Math.floor(w); x <= Math.floor(e); x++) {
      for (let y = Math.floor(n); y <= Math.floor(s); y++) queue.push([x, y]);
    }
    const S = open({ signal, fetch: f }), M = frame(lat), seed = [lon, lat], P = M(seed);
    try {
      S.tpl = await template(S, false);
      await pool(S, queue, async ([x, y]) => {
        // Wrap the requested tile but keep its geometry in the same longitude frame as the pin.
        const b = await tile(S, (x + NT) % NT, y, true);
        const { ext, f: features } = b ? decode(b, want, true) : NOLINES;
        for (const f of features) {
          let q = null, nearest = Infinity;
          for (const l of f.lines) for (const p of clip(l, ext)) {
            let a = toLL(x + p[0][0] / ext, y + p[0][1] / ext), A = M(a);
            for (let i = 1; i < p.length; i++) {
              const b = toLL(x + p[i][0] / ext, y + p[i][1] / ext), B = M(b), [t, d2] = foot(P, A, B);
              if (d2 < nearest) { nearest = d2; q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
              a = b; A = B;
            }
          }
          if (!q) continue;
          const d = hav(seed, q);
          if (d <= radius) each(f, d, q);
        }
      });
      if (S.signal.aborted) throw fail('stopped');
    } finally { S.close(); }
  }
  // Find names in the tiles intersecting the pin's search box. Measure to the actual lines, and keep the pin as the find() seed;
  // near: the closest point on that road (a better seed when the pin is far off it); ref, net: its route number, when its nearest
  // line has one (the nearest line only: a street's nearest piece unnumbered is unnumbered). radius: metres, 1..400 (default 30); limit: 1..8 (3)
  async function nearby(lon, lat, o = {}) {
    const radius = within(o.radius, 1, 400, 30), limit = Math.round(within(o.limit, 1, 8, 3)), seed = [lon, lat], got = new Map(), mks = new Map();
    const want = raw => { const name = clean(raw).trim(); return name && Array.from(name).length <= NAME ? 2 : 0; };
    const order = (a, b) => a.d - b.d || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    await scan(lon, lat, radius, want, o, (f, d, q) => {
      const name = clean(f.name).trim(), k = norm(name), result = { name, lon, lat, d, near: q }, prior = got.get(k);
      if (!prior || order(result, prior) < 0) { got.set(k, result); mks.set(k, f.mk); }
    });
    return [...got.entries()].map(([k, r]) => mks.get(k) ? Object.assign(r, { ref: mks.get(k).ref, net: mks.get(k).net }) : r).sort(order).slice(0, limit);
  }
  // A road's route number where it runs: the route number of the nearest line within 60 m of the point named as name (as find() matches
  // names) -> { net, ref }; false when that line has none; null when no line of that name is there. One tile in the usual case
  const REF_M = 60;
  async function refAt(name, lon, lat, o = {}) {
    if (typeof name !== 'string' || !clean(name).trim()) throw fail('bad', 'that name cannot be looked up');
    let best = null;
    await scan(lon, lat, REF_M, matcher(name), o, (f, d) => { if (!best || d < best.d) best = { d, mk: f.mk }; });
    return !best ? null : best.mk ? { net: best.mk.net, ref: best.mk.ref } : false;
  }
  // Tiles first; when they fail for any reason but an abort (unreachable, an unusable TileJSON, no line of that name, no shape),
  // Overpass. opts: { signal, fetch, wait, onTry, source: 'tiles' | 'overpass' to use only one }. onTry(1) is the tile attempt and
  // the Overpass attempts count on from there, so n > 1 always means it is taking longer than usual.
  async function either(o, tiles, overpass) {
    if (o.signal && o.signal.aborted) throw fail('stopped');
    if (offline() || !(o.fetch || typeof fetch === 'function')) throw fail('offline');
    if (o.source === 'overpass') return overpass(0);
    tell(o, 1);
    try { return await tiles(); } catch (e) { if (o.source === 'tiles' || e.code === 'stopped') throw e.code ? e : fail('bad'); }
    return overpass(1);
  }
  async function find(name, lon, lat, opts) {
    const ql = query.byName(name, lon, lat), o = opts || {}; if (!ql) throw fail('bad', 'that name cannot be looked up');
    return either(o, () => viaTiles(name, lon, lat, o), async from => {
      const r = make((await ask(ql, o, from)).elements, [lon, lat]);
      if (r.why) throw fail(r.why);
      return r.shape;
    });
  }
  // ---------- route shields: the real signs (js/shieldart.js: the outlines, and the figures as Overpass Bold outlines), one drawing for
  // the page (shield(): an inline SVG of filled paths, no text and no font) and the map (shieldArt(): the same parts, for a canvas)
  const ART = typeof ShieldArt !== 'undefined' ? ShieldArt : typeof require === 'function' ? (() => { try { return require('./shieldart.js'); } catch (e) { return null; } })() : null;
  const GAP = 110, LEG = 26; // the space between two figures (on their 1000 box); the legend (INTERSTATE, US, CALIFORNIA) from 26 px high up
  const okMark = (net, ref) => { const r = typeof ref === 'string' || typeof ref === 'number' ? String(ref).toUpperCase() : ''; return NETS.includes(net) && REF.test(r) ? { net, ref: r } : null; }; // a clean mark, or null
  // -> { w, h: the sign's box (600 high); parts: [{ d, fill, edge: the outer edge (drawn with a faint dark stroke), rule: a fill rule or
  // undefined, t: [sx, sy, tx, ty] or undefined, an SVG matrix(sx 0 0 sy tx ty) }] }, or null. One or two characters on the narrow sign,
  // three or four on the wide one; the figures squeezed across (never taller) when they would not fit. legend: the sign's word too
  function shieldArt(net, ref, legend) {
    const m = okMark(net, ref), A = m && ART && ART[m.net]; if (!A || !ART.G) return null;
    const v = A[m.ref.length > 2 ? 'w' : 'n'], ink = v.num[4], [cx, cy, nh, maxW] = legend || !v.sm ? v.num : v.sm, k = nh / 1000, parts = v.p.map(([d, fill, edge, rule]) => ({ d, fill, edge: !!edge, rule }));
    if (legend && A.leg) parts.push({ d: A.leg, fill: v.lg[1], t: [1, 1, v.lg[0], 0] });
    const gs = Array.from(m.ref, c => ART.G[c]).filter(Boolean); if (!gs.length) return { w: v.w, h: v.h, parts }; // (every character okMark lets through has a glyph)
    const w0 = gs.reduce((s, g) => s + g[1], 0) + GAP * (gs.length - 1), kx = Math.min(k, maxW / w0); let x = cx - w0 * kx / 2;
    for (const g of gs) { parts.push({ d: g[0], fill: ink, t: [+kx.toFixed(4), +k.toFixed(4), +x.toFixed(1), +(cy - nh / 2).toFixed(1)] }); x += (g[1] + GAP) * kx; }
    return { w: v.w, h: v.h, parts };
  }
  // the inline SVG, px high (8..96, default 24) and as wide as the sign is (a three-digit sign is wider than tall); '' when not clean
  function shield(net, ref, px) {
    const h = within(px, 8, 96, 24), a = shieldArt(net, ref, h >= LEG); if (!a) return ''; const w = +(h * a.w / a.h).toFixed(2);
    return `<svg class="shield" viewBox="-6 -6 ${a.w + 12} ${a.h + 12}" width="${w}" height="${h}" aria-hidden="true" focusable="false">` + a.parts.map(p => `<path d="${p.d}" fill="${p.fill}"${p.rule ? ` fill-rule="${p.rule}"` : ''}${p.edge ? ' stroke="rgba(0,0,0,.3)" stroke-width="10"' : ''}${p.t ? ` transform="matrix(${p.t[0]} 0 0 ${p.t[1]} ${p.t[2]} ${p.t[3]})"` : ''}/>`).join('') + '</svg>';
  }
  // the route in words, for a title or a label ('Interstate 280', 'US 101', 'California 1', 'Route 35'), '' when not clean
  const shieldLabel = (net, ref) => { const m = okMark(net, ref); return m ? { I: 'Interstate ', US: 'US ', CA: 'California ', ST: 'Route ' }[m.net] + m.ref : ''; };
  const Roads = { build, pack, unpack, measure, snap, at, ends, miles, query, find, nearby, refAt, shield, shieldArt, shieldLabel, shieldMark: okMark };
  if (typeof window !== 'undefined') window.Roads = Roads;
  if (typeof module !== 'undefined' && module.exports) module.exports = Roads;
})();
