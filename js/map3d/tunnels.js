// Seven by Seven, the 3D map: the road tunnels. Loaded only when the 3D map is wanted (index.html), before js/map3d/roads.js, which plans the roads
// that run into them. A tunnel is drawn as it is met in life: the ground over it is whole, with its trees, streets and houses, and at each end
// the road goes down (or straight in) to a modelled mouth: a headwall with its openings, the walls of the cutting that leads to it, and a
// stretch of lit road inside.
//   cut(ctx), site(ctx)   two steps of the roads' plan (js/map3d/roads.js plan): where each mouth stands and how deep, the roads that run up to
//                  it let down into the ground (their own heights, so their lanes, cars and lamps go with them), what nothing else may stand on
//   build(m)       one mouth as a mesh, made only near the camera; own streets (STREET below: Broadway, Stockton Street, Geary) are drawn whole
//   manager(env)   which mouths stand now (js/map3d.js calls step each frame), and the holes they need in the ground
//   hole(mat), material(...)   the ground's shaders with those holes left out; the mouths' own material: built things' (js/map3d.js builtMat),
//                  with cast concrete, stone, tile and lanes drawn from the surface's own metres, and the inside lit by its lamps by day and by night
//   streets(bytes), hash()     San Francisco's centrelines (js/map3d/garden-worker.js) hold the tunnels as streets on the hill: taken out, so that
//                  no street is painted over a tunnel but the one that is there
// The kinds of mouth are STYLE, the tunnels that have one of their own NAMED; any other tunnel of the data gets the plain modern one.
// ?m3d-roads=old: the tunnels and roads as they were before this file (also off, flat: none of it). Widths are drawn as the roads' are, heights as the buildings'.
// World frame: x = map x, z = map y (south), y = up; a unit is about 143 m. A mouth's own frame: s into the hill, l to the right of that, h up from the roadway.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  if (/[?&]m3d-roads=(old|off|flat)(?:&|$)/.test(location.search)) return;
  const K = 1 / land.UNIT_M, V = M3D.hx() * K, A = 1.24 * K, LIFT = 0.022, proj = land.proj;   // a metre along, up, and across as drawn; the roadway over its ground (js/map3d/roads.js)
  const SHEET = 0.02;   // (Las Vegas outside its blocks: the desert is one flat sheet, this much under the height its roads lie on, js/map3d.js)
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const DMAX = 1.3, GUP = 0.095, GDN = 0.35;   // how far out a road may be let down; its climb out of the ground, at most; how steeply the ground may fall away from a mouth without the mouth going deeper

  // the kinds of mouth. shape: arch (straight sides to `spring`, then a half ellipse) or rect (corners rounded, rc); h: the crown over the roadway, head: from there to
  // the ground on top, side: from the roadway's edge to the wall; mid: between two bores; wing: how far the face runs on past the cutting on each side, all in metres
  const STYLE = {
    modern: { shape: 'rect', h: 5.0, rc: 0.5, head: 1.5, side: 1.0, mid: 1.1, wing: 2.2, mat: 'tnPale', kind: 1, rail: 'bars', rings: [[0.35, 0.5]], lamp: 'white' },
    presidio: { shape: 'rect', h: 5.2, rc: 0.35, head: 1.7, side: 1.4, mid: 1.4, wing: 5, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.6, 0.9]], lamp: 'white', smooth: true, slope: true, trees: 9, pine: 0.7 },
    lid: { shape: 'rect', h: 5.4, rc: 0.35, head: 6.4, side: 1.4, mid: 1.4, wing: 3, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.6, 0.9]], lamp: 'white', smooth: true, natural: true, slope: true },
    vegas: { shape: 'rect', h: 5.2, rc: 0.3, head: 1.6, side: 1.4, mid: 1.6, wing: 4, mat: 'tnSand', kind: 1, rail: 'solid', rings: [[0.5, 0.7]], lamp: 'warm' },
    broadway: { shape: 'rect', h: 4.7, rc: 1.5, head: 1.7, side: 0.75, mid: 1.3, wing: 1.2, mat: 'tnPale', kind: 1, rail: 'bars', rings: [[0.35, 0.45], [0.3, 0.45]], lamp: 'warm', lane: 3.0 },
    stockton: { shape: 'arch', h: 7.4, spring: 2.6, head: 2.6, side: 2.5, mid: 1, wing: 2.4, mat: 'tnStone', kind: 2, rail: 'balustrade', rings: [[0.5, 0.55], [0.45, 0.5]], lamp: 'warm', lane: 3.4, walk: 2.1, stones: true, globes: true },
    deco: { shape: 'arch', h: 7.0, spring: 2.9, head: 2.6, side: 1.3, mid: 2.6, wing: 3.6, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.45, 0.6], [0.45, 0.6], [0.4, 0.5]], lamp: 'warm', deco: 1.7, trees: 15, pine: 0.6 },
    caldecott: { shape: 'arch', h: 7.2, spring: 2.8, head: 3.4, side: 1.2, mid: 2.4, wing: 4.5, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.5, 0.7], [0.5, 0.6], [0.4, 0.5]], lamp: 'warm', deco: 1.6, house: true, trees: 12, pine: 0.2 },
    yerba: { shape: 'arch', h: 20.5, spring: 12.4, head: 5, side: 1.5, mid: 3, wing: 6, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.7, 1.0], [0.7, 0.9], [0.6, 0.8]], lamp: 'warm', deco: 3.4, trees: 16, pine: 0.4 },
    rainbow: { shape: 'arch', h: 7.4, spring: 2.8, head: 2.6, side: 1.4, mid: 2.6, wing: 4, mat: 'tnPale', kind: 1, rail: 'solid', rings: [[0.3, 0.4]], lamp: 'warm', bows: true },
    rock: { shape: 'arch', h: 7.0, spring: 2.8, head: 3.2, side: 1.4, mid: 3, wing: 6, mat: 'tnRock', kind: 4, rail: 'none', rings: [[0.5, 0.8]], lamp: 'white' },
    under: { shape: 'rect', h: 4.7, rc: 0.25, head: 1.2, side: 0.6, mid: 0.8, wing: 0.9, mat: 'tnConc', kind: 1, rail: 'bars', rings: [[0.25, 0.3]], lamp: 'white', lane: 3.1 },
  };
  // the tunnels known by name: a mouth of the data within `r` metres of a point is of that kind
  const NAMED = [
    { id: 'macarthur', style: 'deco', at: [[-122.46954, 37.79616], [-122.46961, 37.79259]], r: 260 },
    { id: 'battery', style: 'presidio', at: [[-122.46444, 37.80198], [-122.46153, 37.80162]], r: 200 },
    { id: 'mainpost', style: 'lid', at: [[-122.45748, 37.80267], [-122.45423, 37.8032]], r: 160 },
    { id: 'yerbabuena', style: 'yerba', at: [[-122.36634, 37.80893], [-122.36504, 37.81013], [-122.3641, 37.811]], r: 260 },
    { id: 'robinwilliams', style: 'rainbow', at: [[-122.48574, 37.84322], [-122.48644, 37.84593]], r: 700 },
    { id: 'caldecott', style: 'caldecott', at: [[-122.21808, 37.85475], [-122.20985, 37.86165]], r: 700 },
    { id: 'devilsslide', style: 'rock', at: [[-122.50977, 37.58248], [-122.5156, 37.57183]], r: 400 },
    { id: 'airport', style: 'vegas', at: [[-115.14619, 36.0714], [-115.14334, 36.0797]], r: 500 },
  ];
  // the streets' own tunnels, drawn whole by this file: a line from one mouth's face to the other's; mouths: how far along it each face is, how far out from the face
  // its road may be let down (to the next crossing), how far to the left of the line it lies at the face and there, how far out the street's own paint takes over from its ribbon, and how far this file draws its roadway on along the street, if less; bores: [half a roadway's lanes, which way they go: 1 in at the first mouth]
  const STREET = [
    { id: 'broadway', style: 'broadway', a: [-122.41129, 37.79727], b: [-122.41785, 37.79641], ends: [[0, 0.5, 0.045, 0.05, 0.66], [4.09, 0.31, 0.04, 0.03, 1.44, 0.5]], bores: [[2, 1], [2, -1]], ribbon: 1 },
    { id: 'stockton', style: 'stockton', a: [-122.4071, 37.7904], b: [-122.4077, 37.7931], ends: [[-0.105, 0.5, 0.012, 0.03], [1.9, 0.18, 0.008, 0.004]], bores: [[2, 0]] },
    { id: 'geary-masonic', style: 'under', a: [-122.4457, 37.78253], b: [-122.44757, 37.78242], ends: [[0, 0.62, 0.008, -0.04, 0.6], [1.12, 0.6, 0.002, 0.03, 0.6]], bores: [[2, 1], [2, -1]], ribbon: 1, gup: 0.075 },
    { id: 'geary-fillmore', style: 'under', a: [-122.4328, 37.78438], b: [-122.43308, 37.78434], ends: [[-0.012, 0.86, 0.004, 0.022], [0.152, 0.84, 0.004, -0.012]], bores: [[2, 1], [2, -1]], ribbon: 1, through: true },
  ];
  // San Francisco's centrelines (js/map3d/garden-worker.js) that run in a tunnel or its cutting: the piece's number alone, left out; or with the shares of the way along it between
  // which it is still a street, in thousandths. Broadway's two bores, Stockton's one, Geary's middle lanes under Masonic Avenue and Fillmore Street
  const LINES = [4692, 4693, 4698, 4699, [4694, 775, 1000], [4700, 775, 1000], [21389, 0, 610], 21390, 21391, [21392, 800, 1000], [10185, 0, 900], 10186, 10187, [10188, 60, 1000], 9794, 9803];
  const hash = () => LINES.map(l => Array.isArray(l) ? l.join('-') : l).join(',');
  // (a piece whose two ends are one point is no street: js/map3d/garden-worker.js paint, street.js survey)
  const streets = b => { const g = i => b[i] | b[i + 1] << 8, w = (i, v) => { b[i] = v & 255; b[i + 1] = v >> 8; }; for (const e of LINES) { const [i, u0, u1] = Array.isArray(e) ? e : [e, 0, 0], o = i * 9; if (o + 8 >= b.length) continue; const P = [g(o), g(o + 2)], Q = [g(o + 4), g(o + 6)]; for (let q = 0; q < 2; q++) { w(o + q * 2, Math.round(P[q] + (Q[q] - P[q]) * u0 / 1000)); w(o + 4 + q * 2, Math.round(P[q] + (Q[q] - P[q]) * u1 / 1000)); } } return b; };

  // ---- the plan ----
  const right = t => [-t[1], t[0]];
  const styleAt = (x, z) => { let best = null, bd = 1; for (const n of NAMED) for (const p of n.at) { const q = n.p || (n.p = n.at.map(proj)), d = Math.min(...q.map(e => Math.hypot(e[0] - x, e[1] - z))) / (n.r * K); if (d < bd) { bd = d; best = n; } } return best; };
  const boreHalf = (st, hw) => hw + st.side * A, laneHalf = (st, n) => (n * st.lane + 0.5) / 2 * A;

  const bare = ctx => { const g = ctx.gp, h = ctx.hood; return (x, z) => x > land.VEGAS_X && h(x, z) < 0 ? g(x, z) - SHEET : g(x, z); };

  // 1. the tunnels of the data, before anything else is worked out from the lines. ctx: { L, nodes, net, addLine, cutLine, drop1, gOf, gp, hood, lids, late, pause }
  function* cut(ctx) {
    const { L, nodes, net, cutLine, gOf, late, pause } = ctx, gp = ctx.gp = bare(ctx), ends = []; net.tunnels = [0, 0, 0]; net.mouths = [];
    const live = (nd, no) => { const l = []; for (let q = 0; q < nd.ends.length; q += 2) { const o = L[nd.ends[q]]; if (!o.dead && o !== no) l.push([o, nd.ends[q + 1]]); } return l; };
    // the streets' own: the ribbon that stands for the street (the data's big streets) left out where the mouths' roads and the tunnel are
    for (const sd of STREET) sd.line = [proj(sd.a), proj(sd.b)];
    for (const sd of STREET) { if (!sd.ribbon) continue; const [a, b] = sd.line, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s0 = sd.ends[0][0] - reach(sd, 0, gp), s1 = sd.ends[1][0] + reach(sd, 1, gp);
      const at = (x, z) => [(x - a[0]) * t[0] + (z - a[1]) * t[1], Math.abs((x - a[0]) * t[1] - (z - a[1]) * t[0])], ins = (x, z) => { const q = at(x, z); return q[0] > s0 && q[0] < s1 && q[1] < 0.16; };
      for (const o of L.slice()) { if (o.dead || !o.prim) continue; if (late()) yield* pause(); if (o.st === 2) continue; const cs = []; let any = false;
        for (let k = 0; k < o.n - 1; k++) { const p = at(o.X[k], o.Z[k]), q = at(o.X[k + 1], o.Z[k + 1]); if (Math.min(p[1], q[1]) > 0.16) continue; if (ins((o.X[k] + o.X[k + 1]) / 2, (o.Z[k] + o.Z[k + 1]) / 2)) any = true; const ts = []; for (const s of [s0, s1]) { const d = q[0] - p[0], u = (s - p[0]) / (d || 1e-9); if (Math.abs(d) > 1e-6 && u > 0.001 && u < 0.999) ts.push(u); } ts.sort((x, y) => x - y); for (const u of ts) cs.push([k, u]); }
        const ps = cs.length ? cutLine(o, cs) : any ? [o] : null; if (!ps) continue;
        for (const p of ps) { const m = p.n >> 1, q = p.n > 2 ? [p.X[m], p.Z[m]] : [(p.X[0] + p.X[p.n - 1]) / 2, (p.Z[0] + p.Z[p.n - 1]) / 2]; if (ins(q[0], q[1])) { p.st = 2; p.street = true; } else if (ps.length > 1) p.st = o.st; } } }
    // Yerba Buena Island: the whole of the road between the Bay Bridge's two decks is this file's (yerba): the one great bore, its decks one over the other
    if (ctx.F && ctx.F[1] && ctx.F[2]) for (const o of L) if (!o.dead && !o.prim && o.area === 0 && o.cls === 0) { let on = true; for (let k = 0; k < o.n && on; k++) on = o.X[k] > 463.3 && o.X[k] < 465.95 && o.Z[k] > 822.6 && o.Z[k] < 825.2; if (on) { o.dead = true; ctx.drop1(nodes[o.n0], o.i); ctx.drop1(nodes[o.n1], o.i); net.metres -= o.len / K; } }
    // the ends of the others: a point on the tunnel (its end, or, where it comes out at the foot of a block's wall further in, that foot) and its heading in
    for (const o of L.slice()) { if (o.dead || o.st !== 2 || o.prim || !o.src) continue; if (late()) yield* pause(); net.tunnels[0]++; const cs = [], my = [];
      const at = s => { let k = 0; while (k < o.n - 2 && o.S[k + 1] < s) k++; const u = clamp((s - o.S[k]) / Math.max(1e-6, o.S[k + 1] - o.S[k]), 0, 1); return [lerp(o.X[k], o.X[k + 1], u), lerp(o.Z[k], o.Z[k + 1], u), k, u]; };
      for (const e of [0, 1]) { const nd = nodes[e ? o.n1 : o.n0], on = live(nd, o); if (!on.length || on.some(q => q[0].st === 2)) continue; const S = d => at(e ? o.len - d : d), g = d => { const p = S(d); return gp(p[0], p[1]); }; let s = 0;
        const g0 = g(0); if (ctx.hood(o.X[e ? o.n - 1 : 0], o.Z[e ? o.n - 1 : 0]) < 0) for (let d = 0; d < Math.min(o.len * 0.8, 6.5); d += 0.03) if (g(d + 0.1) > g0 + 0.5) { while (g(d + 0.02) < g0 + 0.3) d += 0.01; s = d + 0.005; break; }
        const p = S(s), q = S(s + 0.3), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; my.push({ e, s, x: p[0], z: p[1], t: [(q[0] - p[0]) / l, (q[1] - p[1]) / l], hw: o.hw, lanes: o.lanes, area: o.area, cliff: s > 0.02, dir: e ? -1 : 1 }); if (s > 0.02) cs.push([e ? o.len - s : s, e]); }
      let ps = [o]; if (cs.length) { cs.sort((a, b) => a[0] - b[0]); const c2 = cutLine(o, cs.map(c => at(c[0]).slice(2))); if (c2) { ps = c2; net.tunnels[2]++; } else for (const m of my) m.s = 0; }
      const cov = cs.length && ps.length > 1 && cs[0][1] === 0 ? 1 : 0; if (ps.length > 1) ps.forEach((p, i) => { p.st = i === cov ? 2 : 0; if (i !== cov) p.plain = true; });
      for (const m of my) { m.o = ps[cov]; ends.push(m); } }
    // bores that open side by side are one mouth
    const G = []; for (const m of ends) { const nm = styleAt(m.x, m.z); m.nm = nm; const g = G.find(g => g[0].nm === nm && g[0].area === m.area && g.some(q => Math.hypot(q.x - m.x, q.z - m.z) < 0.55 && q.t[0] * m.t[0] + q.t[1] * m.t[1] > 0.8 && Math.abs((q.x - m.x) * m.t[0] + (q.z - m.z) * m.t[1]) < 0.17)); if (g) g.push(m); else G.push([m]); }
    for (const g of G) { yield* pause(); const nm = g[0].nm, st = STYLE[nm ? nm.style : 'modern'], M = frame(g, st); M.id = nm ? nm.id : 'tunnel'; M.style = nm ? nm.style : 'modern'; M.lid = !!st.natural; const nat = st.natural || g.some(m => m.cliff);
      // the road let down to it: how deep, from the ground over the face; then each road's own line, laid again with points close enough to follow the slope
      const deep = (st.h + st.head) * V, B = M.bores, gF = Math.min(...B.flatMap(b => [-1, 0, 1].map(e => faceG(M, b.l + e * b.w, gp))));
      const W = B.map(b => walk(ctx, live, b.end.o, b.end.e, b)); let yF = nat ? Infinity : gF - deep;
      if (!nat) B.forEach((b, i) => { for (const [x, z, d] of W[i].pts) yF = Math.min(yF, gp(x, z) + GDN * d); }); M.yF = yF; M.nat = nat;
      for (let i = 0; i < B.length; i++) { const b = B[i]; for (const p of W[i].lines) { yield* pause(); const ln = lay(ctx, p, b, M); if (!ln) continue;
        if (!nat) sink(ctx, ln, k => yF - LIFT + GUP * (p.d0 + (p.e ? ln.len - ln.S[k] : ln.S[k]))); }
        b.first = W[i].lines.length ? W[i].lines[0] : null; }
      net.mouths.push(M); }
  }
  // a road let down to a height at each of its points, h(k), where the ground is above that (kept, sink: a line's heights can be worked out again after this, js/map3d/roads.js)
  function sink(ctx, ln, h) { if (!ln.sink) ln.sink = new Float32Array(ln.n).fill(Infinity); for (let k = 0; k < ln.n; k++) { ln.sink[k] = Math.min(ln.sink[k], h(k)); if (ln.sink[k] < ctx.gOf(ln, k)) ln.G[k] = ln.sink[k]; } }
  // (a piece of line o, from s0 along it, kept down to the heights H worked out for o's own points)
  const level = (ctx, p, o, H, s0) => sink(ctx, p, k => { const s = s0 + p.S[k]; let i = 0; while (i < o.n - 2 && o.S[i + 1] < s) i++; const u = clamp((s - o.S[i]) / Math.max(1e-6, o.S[i + 1] - o.S[i]), 0, 1), a = H[i], b = H[i + 1]; return (isFinite(a) && isFinite(b) ? lerp(a, b, u) : Math.min(a, b)) - LIFT; });
  // the frame of a mouth: the way in, its face's middle, and its bores from left to right, moved apart where the data has them closer than they are drawn wide
  function frame(g, st) {
    let tx = 0, tz = 0; for (const m of g) { tx += m.t[0]; tz += m.t[1]; } const l = Math.hypot(tx, tz) || 1, t = [tx / l, tz / l], r = right(t), O = [0, 0], area = g[0].area;
    if (st === STYLE.yerba && g.length > 1) { const w = Math.max(...g.map(m => m.hw)); g = [Object.assign({}, g[0], { x: (g[0].x + g[1].x) / 2, z: (g[0].z + g[1].z) / 2, hw: w, all: g })]; }   // (the one great bore: the two carriageways lie one over the other)
    for (const m of g) { O[0] += m.x / g.length; O[1] += m.z / g.length; } const s = Math.min(...g.map(m => (m.x - O[0]) * t[0] + (m.z - O[1]) * t[1])); if (st.natural) { O[0] -= t[0] * 2.6 * K; O[1] -= t[1] * 2.6 * K; } O[0] += t[0] * s; O[1] += t[1] * s;   // (the park's lawn ends a little out over the mouths: the face stands clear of it)
    // (two roads the data lays one on the other, as where both ways of US 101 meet the Golden Gate's one deck: one bore)
    const all = g; g = g.filter((m, i) => !g.some((q, j) => j < i && Math.abs((q.x - m.x) * r[0] + (q.z - m.z) * r[1]) < 0.4 * m.hw)); const B = g.map(m => ({ l: (m.x - O[0]) * r[0] + (m.z - O[1]) * r[1], s: (m.x - O[0]) * t[0] + (m.z - O[1]) * t[1], hw: m.hw, w: boreHalf(st, m.hw), lanes: m.lanes, dir: m.dir, end: m })).sort((a, b) => a.l - b.l), l0 = B.map(b => b.l);
    for (let it = 0; it < 30; it++) for (let i = 1; i < B.length; i++) { const need = B[i - 1].w + B[i].w + st.mid * A, d = need - (B[i].l - B[i - 1].l); if (d > 1e-5) { B[i - 1].l -= d / 2; B[i].l += d / 2; } }
    B.forEach((b, i) => { b.push = b.l - l0[i]; }); return { O, t, r, bores: B, area, all };
  }
  const at = (M, s, l) => [M.O[0] + M.t[0] * s + M.r[0] * l, M.O[1] + M.t[1] * s + M.r[1] * l];
  const faceG = (M, l, gp) => { let g = Infinity; for (const s of [0.01, 0.04, 0.07]) { const p = at(M, s, l); g = Math.min(g, gp(p[0], p[1])); } return g; };
  // the road outward from a mouth: the lines that carry straight on from it, and its points { x, z, how far from the face }
  function walk(ctx, live, o, e, b) {
    const lines = [], pts = []; let ni = e ? o.n1 : o.n0, from = o, d = 0, u = [-(e ? -o.TX[o.n - 1] : o.TX[0]), -(e ? -o.TZ[o.n - 1] : o.TZ[0])]; const seen = new Set([o]);
    while (d < DMAX) { let best = null, bd = 0.5; for (const [n, q] of live(ctx.nodes[ni], from)) { if (seen.has(n) || n.st === 2 || n.prim) continue; const k = q ? n.n - 1 : 0, sg = q ? -1 : 1, c = (n.TX[k] * u[0] + n.TZ[k] * u[1]) * sg - (n.cls === 1 ? 0.05 : 0); if (c > bd) { bd = c; best = [n, q]; } }
      if (!best) break; const [n, q] = best; seen.add(n); lines.push({ ln: n, e: q, d0: d }); const S = s => q ? n.len - s : s; for (let s = 0; s <= n.len && d + s < DMAX; s += 0.1) { let k = 0; const w = S(s); while (k < n.n - 2 && n.S[k + 1] < w) k++; const v = clamp((w - n.S[k]) / Math.max(1e-6, n.S[k + 1] - n.S[k]), 0, 1); pts.push([lerp(n.X[k], n.X[k + 1], v), lerp(n.Z[k], n.Z[k + 1], v), d + s]); }
      d += n.len; const k = q ? 0 : n.n - 1, sg = q ? -1 : 1; u = [n.TX[k] * sg, n.TZ[k] * sg]; ni = q ? n.n0 : n.n1; from = n; }
    return { lines, pts };
  }
  // a road near a mouth laid again: a point every tenth of a unit, moved over to its bore (eased out along it)
  function lay(ctx, p, b, M) {
    while (p.ln.re) p.ln = p.ln.re; if (p.ln.laid) return p.ln; const { L, nodes, net, addLine, drop1 } = ctx, o = p.ln, xs = [], zs = [], add = (x, z) => { const n = xs.length; if (n && Math.hypot(x - xs[n - 1], z - zs[n - 1]) < 1e-5) return; xs.push(x); zs.push(z); };
    const D = s => p.d0 + (p.e ? o.len - s : s); if (D(0) > DMAX && D(o.len) > DMAX) return null; const push = b.push;
    const put = (x, z, s) => { const w = push * (1 - sstep(D(s) / 0.9)); add(x + M.r[0] * w, z + M.r[1] * w); };
    for (let k = 0; k < o.n; k++) { if (k) { const s0 = o.S[k - 1], s1 = o.S[k], m = Math.min(D(s0), D(s1)) < DMAX ? Math.ceil((s1 - s0) / 0.1) : 1; for (let q = 1; q < m; q++) put(lerp(o.X[k - 1], o.X[k], q / m), lerp(o.Z[k - 1], o.Z[k], q / m), lerp(s0, s1, q / m)); } if ((o.FL[k] & 1) || k === 0 || k === o.n - 1 || Math.min(D(o.S[k]), 9) < DMAX) put(o.X[k], o.Z[k], o.S[k]); }
    const n0 = L.length, src = o.src; if (!src || xs.length < 2) return null;
    addLine(src, xs, zs, nodes[o.n0].key, nodes[o.n1].key, o.pin0, o.pin1); if (L.length !== n0 + 1) return null; const n = L[n0]; n.st = o.st; if (o.plain) n.plain = true; o.dead = true; drop1(nodes[o.n0], o.i); drop1(nodes[o.n1], o.i); net.metres -= o.len / K; o.re = n; n.laid = true; p.ln = n; return n;
  }
  // a street's own mouth: how deep and how far out its road goes (the same rule, on the ground along its line)
  function own(sd, e, gp) {
    const st = STYLE[sd.style], [a, b] = sd.line, len = Math.hypot(b[0] - a[0], b[1] - a[1]), t0 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], sg = e ? -1 : 1, [s, dm, l0, l1] = sd.ends[e], left = [t0[1], -t0[0]];
    const P = d => { const w = lerp(l0, l1, d / dm), q = s - sg * d; return [a[0] + t0[0] * q + left[0] * w, a[1] + t0[1] * q + left[1] * w]; }, O = P(0), q = P(dm), l = Math.hypot(O[0] - q[0], O[1] - q[1]), t = [(O[0] - q[0]) / l, (O[1] - q[1]) / l], r = right(t), M = { id: sd.id, style: sd.style, O, t, r, area: 0, bores: [], own: true, dm, walk: st.walk || 0, through: sd.through ? sd.ends[1][0] - sd.ends[0][0] : 0, end: e };
    const hw = laneHalf(st, sd.bores[0][0]), w = boreHalf(st, hw), n = sd.bores.length, step = 2 * w + st.mid * A; sd.bores.forEach(([lanes, dir], i) => M.bores.push({ l: (i - (n - 1) / 2) * step * (e ? -1 : 1), s: 0, hw, w, lanes, dir: dir * sg })); M.bores.sort((p, q) => p.l - q.l);
    const half = M.bores[n - 1].l + w; M.half = half; const gF = Math.min(...[-1, -0.5, 0, 0.5, 1].map(q => faceG(M, q * half, gp))), g = d => { const p = P(d); return Math.min(...[-0.7, 0, 0.7].map(q => gp(p[0] + r[0] * half * q, p[1] + r[1] * half * q))); }, gx = d => { const p = P(d); return Math.max(...[-0.9, -0.45, 0, 0.45, 0.9].map(q => gp(p[0] + r[0] * half * q, p[1] + r[1] * half * q))); };   // (the lowest ground across the road, and the highest)
    let yF = gF - (st.h + st.head) * V; for (let d = 0; d <= dm; d += 0.05) yF = Math.min(yF, g(d) + GDN * d); const out = g(dm); yF = Math.max(yF, out - 0.13 * dm);   // (it must be up at the street by the next crossing: the face then stands out of the ground)
    const up = Math.max(sd.gup || GUP, (gx(dm) - yF) / dm); let D = dm; for (let d = 0.03; d <= dm; d += 0.02) if (yF + up * d >= gx(d) - 0.002) { D = d; break; }
    M.yF = yF; M.D = D; M.P = P; M.yd = d => Math.min(yF + up * d, d >= D ? gx(d) : Infinity); return M;
  }
  const reach = (sd, e, gp) => Math.max(own(sd, e, gp).D + 0.02, sd.ends[e][4] || 0);

  // 2. the mouths as they will be built, once every road has its height. ctx also: { yAt, disc, FP: the bridges' own portals, F }
  function* site(ctx) {
    const { L, nodes, net, late, pause, yAt, disc, hood } = ctx, gp = ctx.gp = bare(ctx), ms = net.mouths || [], done = new Set();
    const live = (nd, no) => { const l = []; for (let q = 0; q < nd.ends.length; q += 2) { const o = L[nd.ends[q]]; if (!o.dead && o !== no) l.push([o, nd.ends[q + 1]]); } return l; };
    for (const M of ms) for (const m of M.all) if (!m.o.dead) done.add(m.o.i * 2 + m.e);
    // a tunnel the plan made itself, where a road that meets a bridge's deck runs into a hill (js/map3d/roads.js INTO): its mouths where the road goes in as it lies
    const more = []; for (const o of L) { if (o.dead || o.st !== 2 || o.prim || !o.bur) continue; for (const e of [0, 1]) { const nd = nodes[e ? o.n1 : o.n0], l = live(nd, o); if (done.has(o.i * 2 + e) || nd.pin || l.some(q => q[0].st === 2)) continue; if (!l.length) continue; const k = e ? o.n - 1 : 0, sg = e ? -1 : 1; more.push({ e, s: 0, x: o.X[k], z: o.Z[k], t: [o.TX[k] * sg, o.TZ[k] * sg], hw: o.hw, lanes: o.lanes, area: o.area, dir: sg, o, nm: styleAt(o.X[k], o.Z[k]) }); } }
    // (a mouth of the first step whose tunnel was made longer since: gone from there)
    for (let i = ms.length - 1; i >= 0; i--) { const M = ms[i]; if (M.bores.some(b => { const o = b.end.o; return o.dead || live(nodes[b.end.e ? o.n1 : o.n0], o).some(q => q[0].st === 2); })) ms.splice(i, 1); }
    for (const o of L) if (!o.dead && o.sink) { for (let k = 0; k < o.n; k++) if (o.sink[k] < ctx.gOf(o, k)) o.G[k] = o.sink[k]; if (o.Y) o.Y.fill(NaN); }
    const G = []; for (const m of more) { const g = G.find(g => g[0].nm === m.nm && g.some(q => Math.hypot(q.x - m.x, q.z - m.z) < 0.6 && q.t[0] * m.t[0] + q.t[1] * m.t[1] > 0.8)); if (g) g.push(m); else G.push([m]); }
    for (const g of G) { const nm = g[0].nm, M = frame(g, STYLE[nm ? nm.style : 'modern']); M.id = nm ? nm.id : 'tunnel'; M.style = nm ? nm.style : 'modern'; M.nat = true; for (const b of M.bores) { b.push = 0; } ms.push(M); }
    // the roads' heights at each mouth, and their way out
    for (const M of ms) { yield* pause(); const st = STYLE[M.style]; M.D = 0;
      for (const b of M.bores) { const w = walk(ctx, live, b.end.o, b.end.e, b); b.path = [];
        // (two pieces of a road that meet at different heights, each on its own reading of a slope: the higher one brought down to the other over a third of a unit, or the step shows)
        for (let i = 1; i < w.lines.length; i++) { const p = w.lines[i - 1], q = w.lines[i], kp = p.e ? 0 : p.ln.n - 1, kq = q.e ? q.ln.n - 1 : 0, d = yAt(p.ln, kp) - yAt(q.ln, kq); if (Math.abs(d) < 4e-4 || Math.abs(d) > 0.12) continue; const [o, k0] = d > 0 ? [p.ln, kp] : [q.ln, kq]; for (let k = 0; k < o.n; k++) { const f = 1 - sstep(Math.abs(o.S[k] - o.S[k0]) / 0.33); if (f > 0) o.G[k] = ctx.gOf(o, k) - Math.abs(d) * f; } o.Y.fill(NaN); }
        for (const p of w.lines) { const ln = p.ln; for (let i = 0; i < ln.n; i++) { const k = p.e ? ln.n - 1 - i : i, d = p.d0 + (p.e ? ln.len - ln.S[k] : ln.S[k]); if (b.path.length && d <= b.path[b.path.length - 1][3] + 1e-5) continue; b.path.push([ln.X[k], ln.Z[k], yAt(ln, k), d]); if (d > DMAX) break; } }
        if (!b.path.length) { const p = at(M, 0, b.l); b.path.push([p[0], p[1], gp(p[0], p[1]) + LIFT, 0]); } if (b.path.length < 2) { const p = b.path[0]; b.path.push([p[0] - M.t[0], p[1] - M.t[1], p[2], 1]); }
        // (a bore whose line starts further in than the face: from the face on)
        { const P = b.path, S = p => (p[0] - M.O[0]) * M.t[0] + (p[1] - M.O[1]) * M.t[1]; while (P.length > 2 && S(P[1]) > 0) P.shift(); const a = S(P[0]), c = S(P[1]); if (a > 1e-4 && c < 0) { const u = a / (a - c); P[0] = P[0].map((v, i) => lerp(v, P[1][i], u)); } const d0 = P[0][3]; for (const p of P) p[3] -= d0; }
        b.y = b.path[0][2]; }
      M.y = Math.min(...M.bores.map(b => b.y)); }
    ms.push(...yerba(ctx));
    for (const sd of STREET) for (const e of [0, 1]) { yield* pause(); const M = own(sd, e, gp); for (const b of M.bores) { b.path = []; for (let d = 0; d <= M.D + 0.021; d += 0.05) { const p = M.P(d), y = M.yd(d) + LIFT * 0.4; b.path.push([p[0] + M.r[0] * b.l, p[1] + M.r[1] * b.l, y, d]); } b.y = b.path[0][2]; } M.y = M.bores[0].y; ms.push(M); }
    // the cutting: its two edges out from the face, for as far as the ground stands over the road
    for (const M of ms) { yield* pause(); M.hood = hood(...at(M, 0.02, 0)); if (M.hood < 0) M.hood = hood(...at(M, -0.05, 0)); if (!M.cut) edges(M, gp); M.wL = M.wR = 1;
      for (let i = 0; i < M.cut.length; i++) { const c = M.cut[i], x = (c.L[0] + c.R[0]) / 2, z = (c.L[1] + c.R[1]) / 2, h = Math.hypot(c.L[0] - c.R[0], c.L[1] - c.R[1]) / 2 + 0.012; disc(x, z, h); if (i && Math.abs(c.d - M.cut[i - 1].d) > h) { const p = M.cut[i - 1]; disc((x + (p.L[0] + p.R[0]) / 2) / 2, (z + (p.L[1] + p.R[1]) / 2) / 2, h); } } }
    // (a face's end that would stand on another tunnel's road: cut short)
    for (const M of ms) { const st = STYLE[M.style], B = M.bores, w = st.wing * A; for (const sd of [-1, 1]) { const e = sd < 0 ? B[0].l - B[0].w : B[B.length - 1].l + B[B.length - 1].w; let k = 1; for (; k > 0.05; k -= 0.1) { const p = at(M, 0.004, e + sd * w * k); let hit = false; for (const N of ms) if (N !== M && Math.abs(N.O[0] - M.O[0]) + Math.abs(N.O[1] - M.O[1]) < 3) for (const b of N.bores) for (let i = 1; i < b.path.length && !hit; i++) { const a = b.path[i - 1], c = b.path[i], dx = c[0] - a[0], dz = c[1] - a[1], u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1e-12), 0, 1); if (Math.hypot(a[0] + dx * u - p[0], a[1] + dz * u - p[1]) < b.hw + 0.006) hit = true; } if (!hit) break; } if (sd < 0) M.wL = Math.max(k, 0); else M.wR = Math.max(k, 0); } }
    net.portals = ms.length; for (const M of ms) M.gp = gp; T.all = ms; index(ms);
  }
  // Yerba Buena Tunnel: from the west span's end its two decks run on, one over the other, into the hill; at the other end they part, the upper one down on the north side, to the
  // two side by side of the east span. Between the two faces the hill is whole
  function yerba(ctx) {
    const [, W, E] = ctx.F || []; if (!W || !E || !W.u || !E.u) return []; const gp = ctx.gp, out = [], st = STYLE.yerba, hw = 8.6 * W.wex * K, w = hw + 3 * A, dy = -W.lowY * W.vex * K || 0.1;
    const make = (P0, t, yl, dm, dMax, lat) => { let D = dm; { const n0 = yl + (st.h + st.head) * V; const r = right(t); for (; D < dMax; D += 0.02) { let g = Infinity; for (const l of [-w, -w / 2, 0, w / 2, w]) g = Math.min(g, gp(P0[0] + t[0] * (D + 0.02) + r[0] * l, P0[1] + t[1] * (D + 0.02) + r[1] * l)); if (g > n0) break; } }
      const O = [P0[0] + t[0] * D, P0[1] + t[1] * D], r = right(t), M = { id: 'yerbabuena', style: 'yerba', O, t, r, area: 0, y: yl, yu: dy, double: true, own: true, open: true, nat: true, D, bores: [{ l: 0, s: 0, hw, w, lanes: 5, dir: 0, y: yl, path: [] }], decks: [] }, N = Math.ceil(D / 0.035), up = r[1] < 0 ? 1 : -1, C = []; const U = [], Lw = [];
      for (let i = 0; i <= N; i++) { const d = D * i / N, a = lat ? lat * sstep(d / D) : 0, x = O[0] - t[0] * d, z = O[1] - t[1] * d, h = lat ? dy * (1 - sstep((d / D - 0.25) / 0.75)) : dy, e = Math.abs(a) + w; U.push([x + r[0] * a * up, z + r[1] * a * up, yl + h, d]); Lw.push([x - r[0] * a * up, z - r[1] * a * up, yl, d]);
        const eL = [x - r[0] * e, z - r[1] * e], eR = [x + r[0] * e, z + r[1] * e]; C.push({ d, L: eL, R: eR, y: yl, yl, yr: yl, gl: gp(eL[0], eL[1]), gr: gp(eR[0], eR[1]), u: [-t[0], -t[1]], r, Q: [[x, z, yl, -t[0], -t[1]]] }); M.bores[0].path.push([x, z, yl, d]); }
      M.cut = C; M.decks = [{ P: U, up: true, fill: !!lat }, { P: Lw, up: false }]; M.D = D; return M; };
    const pw = W.P(W.visibleEnd != null ? W.visibleEnd : W.L, 0, 0), yw = W.deck(W.L) + (1.35 * W.vex * K) - dy; out.push(make([pw[0], pw[2]], W.u, yw, 0.24, 0.62, 0));
    const x0 = E.visibleStart || 0, pe = E.P(x0, 0, 0), ye = E.deck(x0) + 1.35 * E.vex * K; out.push(make([pe[0], pe[2]], [-E.u[0], -E.u[1]], ye, 0.5, 0.95, 21.1 * E.wex * K));
    return out;
  }
  const pathAt = (P, d) => { let i = 0; while (i < P.length - 2 && P[i + 1][3] < d) i++; const a = P[i], b = P[i + 1], u = (d - a[3]) / Math.max(1e-6, b[3] - a[3]), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), (a[0] - b[0]) / l, (a[1] - b[1]) / l]; };
  function edges(M, gp) {
    const st = STYLE[M.style], C = [], B = M.bores, end = M.own ? M.D : DMAX; let last = 0;
    for (let i = 0; ; i++) { const d = i * 0.05; if (d > end + 1e-6) break; const Q = B.map(b => pathAt(b.path, d)); let ux = 0, uz = 0; for (const q of Q) { ux += q[3]; uz += q[4]; } const l = Math.hypot(ux, uz) || 1, k = d < 0.12 ? 1 - d / 0.12 : 0; ux = lerp(ux / l, M.t[0], k); uz = lerp(uz / l, M.t[1], k); const r = right([ux, uz]);
      let lo = Infinity, hi = -Infinity, il = 0, ir = 0; Q.forEach((q, j) => { const v = (q[0] - M.O[0]) * r[0] + (q[1] - M.O[1]) * r[1]; if (v - B[j].w < lo) { lo = v - B[j].w; il = j; } if (v + B[j].w > hi) { hi = v + B[j].w; ir = j; } });
      const eL = [Q[il][0] - r[0] * B[il].w, Q[il][1] - r[1] * B[il].w], eR = [Q[ir][0] + r[0] * B[ir].w, Q[ir][1] + r[1] * B[ir].w], y = Math.min(...Q.map(q => q[2])), gl = gp(eL[0], eL[1]), gr = gp(eR[0], eR[1]), gm = Math.max(gl, gr), gq = Math.max(...Q.map((q, j) => Math.max(...[-0.95, -0.4, 0.4, 0.95].map(e => gp(q[0] + r[0] * B[j].hw * e, q[1] + r[1] * B[j].hw * e)) ) - q[2])); C.push({ d, L: eL, R: eR, y, yl: Q[il][2], yr: Q[ir][2], gl, gr, u: [ux, uz], r, Q });
      if (gq > -0.005 || gm > y + 0.02) last = i; else if (i - last > 2) break; }
    M.cut = C.slice(0, Math.min(C.length, last + 2)); if (M.cut.length < 2) M.cut = C.slice(0, 2); M.open = last > 0; M.D = M.cut[M.cut.length - 1].d;
  }

  // ---- the holes in the ground: is a point in a cutting (for a car on the road there: js/map3d/street.js) ----
  let near = new Map(); const nk = (x, z) => Math.floor(x / 2) * 65536 + Math.floor(z / 2);
  function index(ms) { near = new Map(); for (const M of ms) if (M.cut) { const s = new Set(); for (const c of M.cut) for (const p of [c.L, c.R]) for (const a of [-0.1, 0.1]) for (const b of [-0.1, 0.1]) s.add(nk(p[0] + a, p[1] + b)); for (const k of s) { const l = near.get(k); if (l) l.push(M); else near.set(k, [M]); } } }
  const cr = (a, b, x, z) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const inQuad = (a, b, x, z) => { const s = [cr(a.L, a.R, x, z), cr(a.R, b.R, x, z), cr(b.R, b.L, x, z), cr(b.L, a.L, x, z)]; return s.every(v => v >= 0) || s.every(v => v <= 0); };
  const open = (x, z) => { const l = near.get(nk(x, z)); if (l) for (const M of l) for (let i = 1; i < M.cut.length; i++) if (inQuad(M.cut[i - 1], M.cut[i], x, z)) return true; return false; };

  // ---- a mouth's mesh ----
  const NAMES = ['tnPale', 'tnConc', 'tnShade', 'tnStone', 'tnTrim', 'tnSand', 'tnRock', 'tnRoad', 'tnFloor', 'tnRail', 'tnTile', 'tnBand', 'tnCeil', 'tnLamp', 'tnLampW', 'tnBlack', 'tnR1', 'tnR2', 'tnR3', 'tnR4', 'tnR5', 'tnR6', 'tnTin', 'tnGreen', 'tnGlass', 'tnCarW', 'tnCarR', 'tnCarB', 'tnCarY', 'tnRed', 'tnTurf', 'tnEarth', 'tnLeaf', 'tnLeafL', 'tnBark'];
  const ID = {}; NAMES.forEach((n, i) => { ID[n] = i; });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len3 = a => Math.hypot(a[0], a[1], a[2]);
  function Mesh() { this.P = []; this.N = []; this.m = []; this.T = []; this.U = []; this.n = 0; }
  // o: { k: the surface (0 plain, 1 cast concrete, 2 stone, 3 tile, 4 rock, 5 ribbed metal, 10 + lanes: a roadway), i: how far inside (0 to 1), a: its light there, or its shade outside, g: a lamp's own light (over 0), or the light that falls on it from the mouth by night (under 0) }, each one number or one a corner; uv: metres
  Mesh.prototype = {
    tri(a, b, c, n, m, T, U) { const f = cross(sub(b, a), sub(c, a)), l = len3(f); if (l < 1e-14) return; const d = f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0, q = d ? [0, 2, 1] : [0, 1, 2], p = [a, b, c], s = d ? -1 / l : 1 / l, N = n[3] === 1 ? n : [f[0] * s, f[1] * s, f[2] * s]; for (const i of q) { this.P.push(p[i][0], p[i][1], p[i][2]); this.N.push(N[0], N[1], N[2]); this.T.push(...T[i]); this.U.push(U[i][0], U[i][1]); this.m.push(m); this.n++; } },
    quad(a, b, c, d, n, name, o = {}) { const g = (v, i, z) => v == null ? z : typeof v === 'number' ? v : v[i], k = o.k || 0, T = [0, 1, 2, 3].map(i => [g(o.i, i, 0), g(o.a, i, 1), k, g(o.g, i, 0)]), U = o.uv || [[0, 0], [0, 0], [0, 0], [0, 0]], m = ID[name]; this.tri(a, b, c, n, m, [T[0], T[1], T[2]], [U[0], U[1], U[2]]); this.tri(a, c, d, n, m, [T[0], T[2], T[3]], [U[0], U[2], U[3]]); },
  };

  function build(M, env) {
    const st = STYLE[M.style], B = new Mesh(), gp = M.gp, y0 = M.y, t = M.t, r = M.r, lights = [], C = M.cut, B0 = M.bores, nB = B0.length;
    const F = (s, l, h) => [M.O[0] + t[0] * s + r[0] * l, y0 + h, M.O[1] + t[1] * s + r[1] * l], OUT = [-t[0], 0, -t[1]], IN = [t[0], 0, t[1]], UP = [0, 1, 0], DN = [0, -1, 0], RT = [r[0], 0, r[1]], LF = [-r[0], 0, -r[1]];
    const G = (s, l) => { const p = at(M, s, l); return gp(p[0], p[1]) - y0; };
    let seed = Math.round(Math.abs(M.O[0] * 131 + M.O[1] * 77)) % 9973 + 7; const R = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
    // a box in the mouth's frame, from (s0, l0, h0) to (s1, l1, h1); skip: faces left out by letter (f front, b back, l, r, t top), d: its underside too
    const box = (s0, s1, l0, l1, h0, h1, name, o = {}) => { const sk = o.skip || '', U = (a0, b0, a1, b1) => ({ uv: [[a0 / A, b0 / V], [a1 / A, b0 / V], [a1 / A, b1 / V], [a0 / A, b1 / V]] }), q = (a, b, c, d, n, u) => B.quad(a, b, c, d, n, name, Object.assign({}, o, u));
      if (!sk.includes('f')) q(F(s0, l0, h0), F(s0, l1, h0), F(s0, l1, h1), F(s0, l0, h1), OUT, U(l0, h0, l1, h1)); if (!sk.includes('b')) q(F(s1, l0, h0), F(s1, l1, h0), F(s1, l1, h1), F(s1, l0, h1), IN, U(l0, h0, l1, h1));
      if (!sk.includes('l')) q(F(s0, l0, h0), F(s1, l0, h0), F(s1, l0, h1), F(s0, l0, h1), LF, U(s0, h0, s1, h1)); if (!sk.includes('r')) q(F(s0, l1, h0), F(s1, l1, h0), F(s1, l1, h1), F(s0, l1, h1), RT, U(s0, h0, s1, h1));
      if (!sk.includes('t')) q(F(s0, l0, h1), F(s0, l1, h1), F(s1, l1, h1), F(s1, l0, h1), UP, U(l0, s0, l1, s1)); if (o.d) q(F(s0, l0, h0), F(s0, l1, h0), F(s1, l1, h0), F(s1, l0, h0), DN, U(l0, s0, l1, s1)); };
    // a straight bar of w across and h up, from p to q (points of the world, its underside's middle)
    const bar = (p, q, w, h, name, o = {}) => { const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, a = [-dz / l * w / 2, dx / l * w / 2], c = (e, sd, u) => [e[0] + a[0] * sd, e[1] + u, e[2] + a[1] * sd], n = [-dz / l, 0, dx / l], lm = l / A, uv = [[0, 0], [lm, 0], [lm, h / V], [0, h / V]];
      B.quad(c(p, 1, 0), c(q, 1, 0), c(q, 1, h), c(p, 1, h), n, name, Object.assign({ uv }, o)); B.quad(c(p, -1, 0), c(q, -1, 0), c(q, -1, h), c(p, -1, h), [-n[0], 0, -n[2]], name, Object.assign({ uv }, o)); B.quad(c(p, 1, h), c(q, 1, h), c(q, -1, h), c(p, -1, h), UP, name, o); if (!o.noEnds) { const u = [dx / l, 0, dz / l]; B.quad(c(p, 1, 0), c(p, -1, 0), c(p, -1, h), c(p, 1, h), [-u[0], 0, -u[2]], name, o); B.quad(c(q, 1, 0), c(q, -1, 0), c(q, -1, h), c(q, 1, h), u, name, o); } };
    // an upright of n sides, w0 half across at its foot and w1 at its top, turned with the mouth
    const post = (p, w, h, name, o, w1 = w) => { const a = w / 2, a1 = w1 / 2, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [t[0] * i + r[0] * j, t[1] * i + r[1] * j]); for (let i = 0; i < 4; i++) { const u = c[i], v = c[(i + 1) % 4]; B.quad([p[0] + u[0] * a, p[1], p[2] + u[1] * a], [p[0] + v[0] * a, p[1], p[2] + v[1] * a], [p[0] + v[0] * a1, p[1] + h, p[2] + v[1] * a1], [p[0] + u[0] * a1, p[1] + h, p[2] + u[1] * a1], [u[0] + v[0], 0, u[1] + v[1]], name, o); } B.quad(...c.map(u => [p[0] + u[0] * a1, p[1] + h, p[2] + u[1] * a1]), UP, name, o); };
    const lift = (p, v) => [p[0], p[1] + v, p[2]];
    // the outline of an opening w wide each way, from its left foot over the crown to the right: { l, h, n: the way out of it, u: along it }; grown by `by`
    const outline = (w, by = 0) => { const out = [], h = st.h * V, put = (l, y, nl, nh) => out.push({ l: l + nl * by, h: y + nh * by, nl, nh });
      if (st.shape === 'arch') { const sp = st.spring * V, ri = h - sp, n = 36; put(-w, 0, -1, 0); for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n), c = Math.cos(a), s = Math.sin(a), nl = c / w, nh = s / ri, q = Math.hypot(nl, nh); put(w * c, sp + ri * s, nl / q, nh / q); } put(w, 0, 1, 0); }
      else { const rc = Math.min(st.rc * V, w * 0.6), n = 8; put(-w, 0, -1, 0); for (let i = 0; i <= n; i++) { const a = Math.PI - Math.PI / 2 * i / n; put(-w + rc + rc * Math.cos(a), h - rc + rc * Math.sin(a), Math.cos(a), Math.sin(a)); } for (let i = 0; i <= n; i++) { const a = Math.PI / 2 - Math.PI / 2 * i / n; put(w - rc + rc * Math.cos(a), h - rc + rc * Math.sin(a), Math.cos(a), Math.sin(a)); } put(w, 0, 1, 0); }
      let u = 0; out.forEach((p, i) => { if (i) u += Math.hypot(p.l - out[i - 1].l, p.h - out[i - 1].h); p.u = u; }); return out; };
    const lA = B0[0].l - B0[0].w, lB = B0[nB - 1].l + B0[nB - 1].w, TH = 1.5 * A, rs = st.rings.reduce((q, e) => q + e[0], 0) * A;   // (rs: how much wider the steps round an opening are at the face)
    const l0 = lA - rs - st.wing * A * M.wL, l1 = lB + rs + st.wing * A * M.wR, crown = st.h * V, cop = (st.rail === 'none' ? 0.3 : 0.5) * V, headTop = (st.h + st.head) * V, inA = lA - rs - 0.3 * A, inB = lB + rs + 0.3 * A;
    // the top of the face: level over the openings, falling to the ground (or rising with it) along the walls beside them
    // (where the ground there is the wall of a block's edge, far over the mouth, the face keeps its own height against it: Caldecott's east end)
    const CLIFF = headTop + 0.4, gTop = l => { const a = G(0.004, l), b = G(TH + 0.006, l), c = a > CLIFF ? -1 : a, d = b > CLIFF ? -1 : b; return Math.max(c, d, -0.02) + cop; }, cliff = [0, 0.25, 0.5, 0.75, 1].some(e => G(0.05, lerp(lA, lB, e)) > CLIFF); let Tc = headTop; for (let i = 0; i <= 12; i++) Tc = Math.max(Tc, Math.min(gTop(lerp(inA, inB, i / 12)), headTop + 0.06));
    const topOf = l => { const o = l < inA ? (inA - l) / Math.max(1e-6, inA - l0) : l > inB ? (l - inB) / Math.max(1e-6, l1 - inB) : 0; if (!o) return Math.max(Tc, gTop(l)); const g = gTop(l); return Math.max(g, lerp(Tc, Math.max(g, headTop * 0.45), st.slope ? o : Math.max(0, o * 1.6 - 0.6))); };
    // where the ground closes over the bores: from there in, the hill; before it a bank of earth is laid over them (mound)
    let sc = TH; if (!M.through && st.head < 6) { sc = -1; for (let q = TH; q < 0.9 && sc < 0; q += 0.02) { let g = Infinity; for (const b of B0) for (const e of [-1, -0.5, 0, 0.5, 1]) g = Math.min(g, G(q, b.l + e * b.w)); if (g > crown + 0.004) sc = q; } }
    const earth = !M.own && !cliff && (sc < 0 || sc > TH + 0.012), sm = sc < 0 ? 0.34 : sc + 0.02;
    face(); for (const b of B0) bore(b); walls(); if (earth) mound(); if (cliff) lidTo(); trim(); if (st.trees) woods();
    return finish();

    // the face: concrete or stone between the openings and the top, with its coping; its wings reach down into the ground
    function face() {
      const foot = l => l < lA || l > lB ? Math.min(-0.03, Math.min(G(0, l), G(-0.02, l)) - 0.05) : -0.03, cols = [], step = 0.03;
      const span = (a, b) => { const n = Math.max(1, Math.ceil((b - a) / step)); for (let i = 0; i < n; i++) { const p = lerp(a, b, i / n), q = lerp(a, b, (i + 1) / n); cols.push([p, q, foot(p), foot(q)]); } };
      let at0 = l0; for (const b of B0) { const O = outline(b.w, rs); for (const e of [inA, inB]) if (e > at0 + 1e-5 && e < b.l + O[0].l) { span(at0, e); at0 = e; } span(at0, b.l + O[0].l); for (let i = 1; i < O.length; i++) if (O[i].l - O[i - 1].l > 1e-6) cols.push([b.l + O[i - 1].l, b.l + O[i].l, O[i - 1].h, O[i].h]); at0 = b.l + O[O.length - 1].l; } if (inB > at0) { span(at0, inB); at0 = inB; } if (l1 > at0) span(at0, l1);
      for (const [p, q, h0, h1] of cols) { const a = topOf(p), c = topOf(q); B.quad(F(0, p, h0), F(0, q, h1), F(0, q, c), F(0, p, a), OUT, st.mat, { k: st.kind, a: [0.84, 0.84, 1, 1], g: [-0.2, -0.2, -0.05, -0.05], uv: [[p / A, h0 / V], [q / A, h1 / V], [q / A, c / V], [p / A, a / V]] });
        B.quad(F(0, p, a), F(0, q, c), F(TH, q, c), F(TH, p, a), UP, 'tnTrim', {}); const bk = Math.min(G(TH, p), G(TH, q), a) - 0.05; if (a - G(TH + 0.01, p) > 0.004 || cliff) B.quad(F(TH, p, bk), F(TH, q, bk), F(TH, q, c), F(TH, p, a), IN, st.mat, { k: st.kind, uv: [[p / A, bk / V], [q / A, bk / V], [q / A, c / V], [p / A, a / V]] }); }
      for (const [l, n] of [[l0, LF], [l1, RT]]) { const b = foot(l), a = topOf(l); B.quad(F(0, l, b), F(TH, l, b), F(TH, l, a), F(0, l, a), n, st.mat, { k: st.kind, uv: [[0, b / V], [TH / A, b / V], [TH / A, a / V], [0, a / V]] }); }
      // the coping: a band along the top, a little proud of the face
      const pr = 0.25 * A, ch = (st.smooth ? 0.45 : 0.75) * V, ls = [l0 - pr, inA, inB, l1 + pr]; for (let e = 0; e < 3; e++) { const n = Math.max(1, Math.ceil((ls[e + 1] - ls[e]) / (e === 1 ? 0.03 : 0.04))); for (let i = 0; i < n; i++) { const p = lerp(ls[e], ls[e + 1], i / n), q = lerp(ls[e], ls[e + 1], (i + 1) / n), a = topOf(p), c = topOf(q); band(-pr, TH + pr, p, q, a - ch * 0.5, c - ch * 0.5, a + ch * 0.5, c + ch * 0.5, 'tnTrim', e === 0 && i === 0, e === 2 && i === n - 1); } }
    }
    // a length of moulding between p and q along the face, sloping from (a, a1) to (c, c1)
    function band(s0, s1, p, q, a, c, a1, c1, name, e0, e1, o = {}) { B.quad(F(s0, p, a), F(s0, q, c), F(s0, q, c1), F(s0, p, a1), OUT, name, o); B.quad(F(s0, p, a1), F(s0, q, c1), F(s1, q, c1), F(s1, p, a1), UP, name, o); B.quad(F(s0, p, a), F(s0, q, c), F(s1, q, c), F(s1, p, a), DN, name, Object.assign({}, o, { a: 0.6 })); B.quad(F(s1, p, a), F(s1, q, c), F(s1, q, c1), F(s1, p, a1), IN, name, o); if (e0) B.quad(F(s0, p, a), F(s1, p, a), F(s1, p, a1), F(s0, p, a1), LF, name, o); if (e1) B.quad(F(s0, q, c), F(s1, q, c), F(s1, q, c1), F(s0, q, c1), RT, name, o); }

    // one bore: the steps in from the face, then the lit inside: its walls and roof, the roadway (two, one over the other, where the tunnel has two decks), a walk along each side, rows of lamps
    function bore(b) {
      const yb = b.y - y0, at = (s, l, h) => F(s, b.l + l, h); let s = 0, by = rs; const side = m => [-(r[0] * m[0]), -m[1], -(r[1] * m[0])];
      const ring = (s0, s1, b0, b1, name, o0, out) => { const P0 = outline(b.w, b0), P1 = outline(b.w, b1); for (let i = 1; i < P0.length; i++) { const p = P0[i - 1], q = P0[i], u = P1[i - 1], v = P1[i], m = [(p.nl + q.nl) / 2, (p.nh + q.nh) / 2], n = s0 === s1 ? OUT : out ? side(m).map(v => -v) : side(m); B.quad(at(s0, p.l, p.h), at(s0, q.l, q.h), at(s1, v.l, v.h), at(s1, u.l, u.h), n, name, Object.assign({ uv: [[p.u / A, 0], [q.u / A, 0], [q.u / A, 0.5], [p.u / A, 0.5]] }, o0)); } };
      st.rings.forEach(([dw, dd], i) => { const s1 = s + dd * A, nx = by - dw * A; ring(s, s1, by, by, st.mat, { a: 0.82, g: -0.4 }); ring(s1, s1, by, nx, i % 2 ? st.mat : 'tnTrim', { a: 0.92, g: -0.5 }); s = s1; by = nx; });
      // round the opening: the rainbow, a ring of cut stones with a keystone, or a raised moulding
      const pr = 0.16 * A, proud = (o0, o1, name, o) => { ring(-pr, -pr, o0, o1, name, o); ring(-pr, 0.001, o0, o0, name, {}, true); ring(-pr, 0.001, o1, o1, name, { a: 0.8, g: -0.3 }); };
      if (st.bows) { const w = 0.46 * A; for (let i = 0; i < 6; i++) { ring(-pr, -pr, rs + (6 - i) * w, rs + (5 - i) * w, 'tnR' + (i + 1), { g: -0.12 }); } ring(-pr, 0.001, rs + 6 * w, rs + 6 * w, 'tnR1', {}, true); ring(-pr, 0.001, rs, rs, 'tnR6', { a: 0.8, g: -0.3 }); }
      else if (st.stones) { const w = 1.15 * A, P0 = outline(b.w, rs + w), P1 = outline(b.w, rs); for (let i = 2; i < P0.length - 1; i++) { const p = P0[i - 1], q = P0[i], u = P1[i - 1], v = P1[i], k = Math.floor((i - 2) / 2) % 2, d = pr * (k ? 1.25 : 0.7); B.quad(at(-d, p.l, p.h), at(-d, q.l, q.h), at(-d, v.l, v.h), at(-d, u.l, u.h), OUT, k ? 'tnTrim' : 'tnStone', { g: -0.14 }); B.quad(at(-d, p.l, p.h), at(-d, q.l, q.h), at(0, q.l, q.h), at(0, p.l, p.h), side([p.nl, p.nh]).map(v => -v), 'tnStone', {}); B.quad(at(-d, u.l, u.h), at(-d, v.l, v.h), at(0, v.l, v.h), at(0, u.l, u.h), side([p.nl, p.nh]), 'tnStone', { a: 0.8, g: -0.3 }); if (i > 2 && (i - 2) % 2 === 0) { const e = pr * 0.7, f = pr * 1.25, m = [q.l - p.l, q.h - p.h], sg = k ? -1 : 1; B.quad(at(-e, p.l, p.h), at(-f, p.l, p.h), at(-f, u.l, u.h), at(-e, u.l, u.h), [r[0] * m[0] * sg, m[1] * sg, r[1] * m[0] * sg], 'tnStone', { a: 0.75 }); } }
        for (const sd of [-1, 1]) for (let h = 0; h < 4; h++) { const a = st.spring * V / 4, e = sd * (b.w + rs), f = sd * (b.w + rs + (h % 2 ? 1.0 : 1.35) * A); box(-pr * (h % 2 ? 0.7 : 1.25), 0.001, b.l + Math.min(e, f), b.l + Math.max(e, f), h * a, (h + 1) * a, h % 2 ? 'tnStone' : 'tnTrim', { skip: 'b', g: -0.1 }); }
        const kh = crown + rs; B.quad(at(-pr * 2.4, -0.42 * A, kh - 0.15 * V), at(-pr * 2.4, 0.42 * A, kh - 0.15 * V), at(-pr * 2.4, 0.62 * A, kh + 1.6 * V), at(-pr * 2.4, -0.62 * A, kh + 1.6 * V), OUT, 'tnTrim', {}); for (const e of [-1, 1]) B.quad(at(-pr * 2.4, e * 0.42 * A, kh - 0.15 * V), at(0, e * 0.42 * A, kh - 0.15 * V), at(0, e * 0.62 * A, kh + 1.6 * V), at(-pr * 2.4, e * 0.62 * A, kh + 1.6 * V), e < 0 ? LF : RT, 'tnTrim', { a: 0.85 }); B.quad(at(-pr * 2.4, -0.62 * A, kh + 1.6 * V), at(-pr * 2.4, 0.62 * A, kh + 1.6 * V), at(0, 0.62 * A, kh + 1.6 * V), at(0, -0.62 * A, kh + 1.6 * V), UP, 'tnTrim', {}); }
      else proud(rs + (st.shape === 'arch' ? 0.75 : 0.4) * A, rs, 'tnTrim', { g: -0.12 });
      const s0 = s; let L = M.through ? M.through / 2 : 1.15; if (!M.through) for (let q = Math.max(0.1, sm); q <= 1.15; q += 0.05) { let g = Infinity; for (const l of [b.l - b.w, b.l, b.l + b.w]) g = Math.min(g, G(q, l)); if (g < crown + 0.006 && !M.lid) { L = Math.max(sc < 0 ? 0.32 : 0.16, q - 0.06); break; } } if (M.lid) L = 0.9;
      const seg = 0.045, n = Math.max(3, Math.ceil((L - s0) / seg)), O = outline(b.w, 0), day = q => Math.exp(-Math.max(0, q) / 0.05), lampP = 0.075;
      // (by the way in, daylight; further on the lamps', a pool under each pair, falling off to dark; h: how high up the wall)
      const inside = q => sstep((q - s0) / 0.03 + 0.25), lit = (q, h) => { const p = 0.5 + 0.5 * Math.cos((q - s0) / lampP * Math.PI * 2), far = M.through ? 1 : Math.pow(clamp(1 - (q - s0) / (L - s0), 0, 1), 0.7); return (0.5 * day(q - s0) + (0.42 + 0.34 * p * clamp(h / crown, 0.3, 1)) * (0.08 + 0.92 * far)) * (M.through ? 1 : sstep((L - q) / 0.12)); };
      const dbl = M.double ? M.yu : 0, wk = (M.walk ? M.walk : st.side * 0.75) * A, wh = (M.walk ? 0.9 : 0.35) * V, tileH = dbl ? Infinity : Math.min(3.0 * V, crown * 0.62), wide = h => { if (st.shape !== 'arch' || h <= st.spring * V) return b.w; const e = (h - st.spring * V) / (crown - st.spring * V); return b.w * Math.sqrt(Math.max(0, 1 - e * e)); };
      const split = (u, v) => { const f = (tileH - u.h) / (v.h - u.h), m = { l: lerp(u.l, v.l, f), h: tileH, nl: lerp(u.nl, v.nl, f), nh: lerp(u.nh, v.nh, f), u: lerp(u.u, v.u, f) }; return [[u, m], [m, v]]; };
      const way = (p, q, la, lb, ip, iq, y, hw) => B.quad(at(p, -hw, y), at(p, hw, y), at(q, hw, y), at(q, -hw, y), UP, 'tnRoad', { k: 10 + b.lanes, i: [ip, ip, iq, iq], a: [la, la, lb, lb], uv: [[0, p / K], [b.lanes, p / K], [b.lanes, q / K], [0, q / K]] });
      { const d = lit(s0, 0.01); way(-0.0005, s0, 0.95, d + 0.2, 0, inside(s0), yb + 0.0003, b.hw); for (const sd of [-1, 1]) B.quad(at(-0.0005, sd * b.hw, yb), at(-0.0005, sd * (b.w + rs), yb), at(s0, sd * (b.w + rs), yb), at(s0, sd * b.hw, yb), UP, 'tnFloor', { a: 0.8, g: -0.3 }); 
        B.quad(at(-0.0008, -b.w - rs, yb - 0.02), at(-0.0008, b.w + rs, yb - 0.02), at(-0.0008, b.w + rs, yb + 0.0002), at(-0.0008, -b.w - rs, yb + 0.0002), OUT, 'tnFloor', { a: 0.8, g: -0.3 }); for (const sd of [-1, 1]) B.quad(at(s0, sd * b.hw, yb), at(s0, sd * b.w, yb), at(s0, sd * b.w, yb + wh), at(s0, sd * b.hw, yb + wh), OUT, 'tnTrim', { a: 0.85, g: -0.3 });
        if (dbl) { const e = 1.1 * V, wu = b.w + rs; B.quad(at(-0.0008, -wu, dbl - 0.0004), at(-0.0008, wu, dbl - 0.0004), at(s0, wu, dbl - 0.0004), at(s0, -wu, dbl - 0.0004), UP, 'tnFloor', { a: 0.85, g: -0.3 }); way(-0.0008, s0, 0.95, d + 0.2, 0, inside(s0), dbl, b.hw); B.quad(at(-0.0008, -wu, dbl - e), at(-0.0008, wu, dbl - e), at(-0.0008, wu, dbl - 0.0002), at(-0.0008, -wu, dbl - 0.0002), OUT, 'tnTrim', { a: 0.9, g: -0.2 }); B.quad(at(-0.0008, -wu, dbl - e), at(-0.0008, wu, dbl - e), at(s0, wu, dbl - e), at(s0, -wu, dbl - e), DN, 'tnShade', { a: 0.7 }); } }   // (under the steps of the opening, and up from the cutting's floor to there)
      for (let i = 0; i < n; i++) { const p = lerp(s0, L, i / n), q = lerp(s0, L, (i + 1) / n), ip = inside(p), iq = inside(q);
        for (let j = 1; j < O.length; j++) { const u = O[j - 1], v = O[j], parts = (u.h < tileH) !== (v.h < tileH) ? split(u, v) : [[u, v]]; for (const [e, f] of parts) { const m = [(e.nl + f.nl) / 2, (e.nh + f.nh) / 2], low = (e.h + f.h) / 2 < tileH && (!dbl || m[1] < 0.75), k = m[1] > 0.6 ? 0.8 : 1; B.quad(at(p, e.l, e.h), at(p, f.l, f.h), at(q, f.l, f.h), at(q, e.l, e.h), side(m), low ? 'tnTile' : 'tnCeil', { k: low ? 3 : 0, i: [ip, ip, iq, iq], a: [lit(p, e.h) * k, lit(p, f.h) * k, lit(q, f.h) * k, lit(q, e.h) * k], uv: [[p / K, e.h / V], [p / K, f.h / V], [q / K, f.h / V], [q / K, e.h / V]] }); } }
        const la = lit(p, 0.012) * 0.95, lb = lit(q, 0.012) * 0.95; way(p, q, la, lb, ip, iq, yb, b.hw); B.quad(at(p, -b.w, yb - 0.0004), at(p, b.w, yb - 0.0004), at(q, b.w, yb - 0.0004), at(q, -b.w, yb - 0.0004), UP, 'tnFloor', { i: [ip, ip, iq, iq], a: [la * 0.9, la * 0.9, lb * 0.9, lb * 0.9] });
        for (const sd of [-1, 1]) { const wl = Math.max(b.w - Math.min(wk, b.w - b.hw + 0.4 * A), b.hw - 0.2 * A), fc = [-sd * r[0], 0, -sd * r[1]]; B.quad(at(p, sd * wl, yb + wh), at(p, sd * b.w, yb + wh), at(q, sd * b.w, yb + wh), at(q, sd * wl, yb + wh), UP, 'tnFloor', { i: [ip, ip, iq, iq], a: [la * 1.25, la * 1.25, lb * 1.25, lb * 1.25] }); B.quad(at(p, sd * wl, yb), at(q, sd * wl, yb), at(q, sd * wl, yb + wh), at(p, sd * wl, yb + wh), fc, 'tnTrim', { i: [ip, iq, iq, ip], a: [la * 0.8, lb * 0.8, lb, la] });
          if (M.walk) { const hr = yb + wh + 0.95 * V; B.quad(at(p, sd * wl, hr), at(q, sd * wl, hr), at(q, sd * wl, hr + 0.12 * V), at(p, sd * wl, hr + 0.12 * V), fc, 'tnRail', { i: [ip, iq, iq, ip], a: [la, lb, lb, la] }); B.quad(at(p, sd * wl, yb + wh), at(p + 0.0012, sd * wl, yb + wh), at(p + 0.0012, sd * wl, hr), at(p, sd * wl, hr), fc, 'tnRail', { i: ip, a: la }); } }
        if (dbl) { const e = 1.1 * V, wu = wide(dbl) - 0.0005; way(p, q, la, lb, ip, iq, dbl, Math.min(b.hw, wu - 0.004)); B.quad(at(p, -b.w, dbl - e), at(p, b.w, dbl - e), at(q, b.w, dbl - e), at(q, -b.w, dbl - e), DN, 'tnCeil', { i: [ip, ip, iq, iq], a: [la * 0.9, la * 0.9, lb * 0.9, lb * 0.9] }); for (const sd of [-1, 1]) B.quad(at(p, sd * Math.min(b.hw, wu - 0.004), dbl), at(p, sd * wu, dbl + wh), at(q, sd * wu, dbl + wh), at(q, sd * Math.min(b.hw, wu - 0.004), dbl), UP, 'tnFloor', { i: [ip, ip, iq, iq], a: [la * 1.2, la * 1.2, lb * 1.2, lb * 1.2] }); if (!i) B.quad(at(s0, -b.w, dbl - e), at(s0, b.w, dbl - e), at(s0, wide(dbl), dbl), at(s0, -wide(dbl), dbl), OUT, 'tnTrim', { a: 0.9, g: -0.3 }); } }
      // the lamps: two rows up on the shoulders of the roof (and under the upper deck)
      const nm = st.lamp === 'warm' ? 'tnLamp' : 'tnLampW', rowL = (lh, lp) => { for (let q = s0 + 0.03; q < L - 0.03; q += lampP) { const far = M.through ? 1 : 1 - (q - s0) / (L - s0), g = (0.35 + 0.65 * far) * 1.25; for (const sd of [-1, 1]) { const l = sd * lp * b.w, w = 0.24 * A, hl = 0.018, o = { i: 1, a: 1, g }; B.quad(at(q - hl, l - w, lh), at(q - hl, l + w, lh), at(q + hl, l + w, lh), at(q + hl, l - w, lh), DN, nm, o); B.quad(at(q - hl, l - w, lh), at(q - hl, l + w, lh), at(q - hl, l + w, lh + 0.16 * V), at(q - hl, l - w, lh + 0.16 * V), OUT, nm, o); for (const e of [-1, 1]) B.quad(at(q - hl, l + e * w, lh), at(q + hl, l + e * w, lh), at(q + hl, l + e * w, lh + 0.16 * V), at(q - hl, l + e * w, lh + 0.16 * V), [r[0] * e, 0, r[1] * e], nm, o); } } };
      const lp = st.shape === 'arch' ? 0.6 : 0.55; rowL(st.shape === 'arch' ? (st.spring + (st.h - st.spring) * Math.sqrt(1 - lp * lp)) * V - 0.25 * V : crown - 0.14 * V, lp); if (dbl) rowL(dbl - 1.35 * V, 0.5);
      // the dark at the end
      if (!M.through) for (let j = 1; j <= O.length; j++) { const u = O[j - 1], v = O[j % O.length]; B.quad(at(L, u.l, u.h), at(L, v.l, v.h), at(L, 0, crown * 0.4), at(L, 0, crown * 0.4), OUT, 'tnBlack', { i: 1, a: 0.5 }); }
      // cars, a few, on their way through
      for (const [y, dr] of dbl ? [[yb, 0], [dbl, 0]] : [[yb, 0]]) for (let ln = 0; ln < b.lanes; ln++) for (let q = s0 + 0.05 + R() * 0.12; q < L * 0.72; q += 0.13 + R() * 0.25) { const e = M.double ? (y ? 1 : -1) * (M.decks[0].fill ? -1 : 1) : 0, dir = e || dr || b.dir || (ln < b.lanes / 2 ? -1 : 1), l = -b.hw + (ln + 0.5) * 2 * b.hw / b.lanes; car((u, v, h) => at(q + u, l + v, y + h), OUT, IN, RT, dir, lit(q, 0.02) * 1.1, 1); }
      const c = at(s0 - 0.01, 0, crown * 0.5); lights.push({ x: c[0], y: c[1], z: c[2], kind: st.lamp === 'warm' ? 'warm' : 'white', size: Math.min(0.5, b.w * 6) });
    }
    // a car: P(ahead, across, up) in its own frame; dir: 1 away from us (its tail lights), -1 towards us; i: inside, a: the light there
    function car(P, back, fore, right, dir, a, i) { const m = K, L1 = 2.2 * m, W = 0.9 * m, H = V, left = right.map(v => -v), name = ['tnCarW', 'tnTin', 'tnCarB', 'tnCarR', 'tnCarW', 'tnCarY'][Math.floor(R() * 6)], q = (s0, s1, w, h0, h1, nm, o) => { B.quad(P(s0, -w, h0), P(s0, w, h0), P(s0, w, h1), P(s0, -w, h1), back, nm, o); B.quad(P(s1, -w, h0), P(s1, w, h0), P(s1, w, h1), P(s1, -w, h1), fore, nm, o); for (const e of [-1, 1]) B.quad(P(s0, e * w, h0), P(s1, e * w, h0), P(s1, e * w, h1), P(s0, e * w, h1), e < 0 ? left : right, nm, o); B.quad(P(s0, -w, h1), P(s0, w, h1), P(s1, w, h1), P(s1, -w, h1), UP, nm, o); };
      const o = { i, a }; q(-L1, L1, W, 0.25 * H, 0.85 * H, name, o); q(-L1 * 0.55, L1 * 0.4, W * 0.84, 0.85 * H, 1.35 * H, 'tnBlack', o); q(-L1 * 0.45, L1 * 0.3, W * 0.8, 1.35 * H, 1.42 * H, name, o); const nm = dir > 0 ? 'tnRed' : 'tnLampW', g = dir > 0 ? 1 : 1.4; for (const e of [-1, 1]) B.quad(P(-L1 - 0.0003, e * W * 0.55, 0.5 * H), P(-L1 - 0.0003, e * W * 0.95, 0.5 * H), P(-L1 - 0.0003, e * W * 0.95, 0.72 * H), P(-L1 - 0.0003, e * W * 0.55, 0.72 * H), back, nm, { i: 1, a: 1, g }); }

    // the cutting's walls from the face out to where the road is up on the ground, a floor between them and what lies between the roads
    function walls() {
      if (!M.open && !M.own) return; const cap = st.rail === 'solid' ? 0.95 : st.rail === 'none' ? 0.35 : 0.3, wt = 0.42 * A, N = C.length, yw = c => c.y - y0 - (M.own ? 0.0045 : 0.012), sp = d => -0.55 * Math.exp(-d / 0.09), W = (p, h) => [p[0], y0 + h, p[1]];
      for (let i = 1; i < N; i++) { const a = C[i - 1], c = C[i];
        B.quad(W(a.L, yw(a)), W(a.R, yw(a)), W(c.R, yw(c)), W(c.L, yw(c)), UP, M.own ? 'tnRoad' : 'tnFloor', { a: 0.95, g: [sp(a.d), sp(a.d), sp(c.d), sp(c.d)] });
        if (i === N - 1) B.quad(W(c.L, yw(c)), W(c.R, yw(c)), W(c.R, Math.max(yw(c), (M.own ? c.gr : Math.min(c.gr, c.yr - 0.004)) - y0)), W(c.L, Math.max(yw(c), (M.own ? c.gl : Math.min(c.gl, c.yl - 0.004)) - y0)), [-c.u[0], 0, -c.u[1]], 'tnTrim', {});
        for (const sd of [-1, 1]) { const p = sd < 0 ? a.L : a.R, q = sd < 0 ? c.L : c.R, ga = (sd < 0 ? a.gl : a.gr) - y0, gc = (sd < 0 ? c.gl : c.gr) - y0, ya = (sd < 0 ? a.yl : a.yr) - y0, yc = (sd < 0 ? c.yl : c.yr) - y0, ends = (g, y, d) => { const v = Math.max(g, y + 0.25 * V) + cap * V; return d < 0.1 ? Math.max(v, lerp(Math.min(Tc, g + cop + 1.6 * V), v, d / 0.1)) : v; }, ta = ends(ga, ya, a.d), tc = ends(gc, yc, c.d), n = [-sd * a.r[0], 0, -sd * a.r[1]], o = (e, w) => [e[0] + sd * a.r[0] * w, e[1] + sd * a.r[1] * w], P = o(p, wt), Q = o(q, wt), f0 = Math.min(ya, ga) - 0.03, f1 = Math.min(yc, gc) - 0.03;
          B.quad(W(p, ya - 0.01), W(q, yc - 0.01), W(q, tc), W(p, ta), n, st.mat, { k: st.kind, a: [0.8, 0.8, 1, 1], g: [sp(a.d), sp(c.d), sp(c.d) * 0.4, sp(a.d) * 0.4], uv: [[a.d / K, 0], [c.d / K, 0], [c.d / K, (tc - yc) / V], [a.d / K, (ta - ya) / V]] });
          B.quad(W(P, f0), W(Q, f1), W(Q, tc), W(P, ta), [-n[0], 0, -n[2]], st.mat, { k: st.kind, a: [0.85, 0.85, 1, 1], uv: [[a.d / K, f0 / V], [c.d / K, f1 / V], [c.d / K, tc / V], [a.d / K, ta / V]] });
          // the coping, and what keeps people from the edge: bars, or a balustrade
          const e = 0.12 * A, ca = o(p, -e), cb = o(q, -e), cc = o(q, wt + e), cd = o(p, wt + e), ct = 0.16 * V; B.quad(W(ca, ta + ct), W(cb, tc + ct), W(cc, tc + ct), W(cd, ta + ct), UP, 'tnTrim', {}); B.quad(W(ca, ta - ct * 0.4), W(cb, tc - ct * 0.4), W(cb, tc + ct), W(ca, ta + ct), n, 'tnTrim', {}); B.quad(W(cd, ta - ct * 0.4), W(cc, tc - ct * 0.4), W(cc, tc + ct), W(cd, ta + ct), [-n[0], 0, -n[2]], 'tnTrim', {});
          const mid = w => o([lerp(p[0], q[0], w), lerp(p[1], q[1], w)], wt / 2), h = w => lerp(ta, tc, w) + ct, hr = 1.05 * V, R0 = W(mid(0), h(0)), R1 = W(mid(1), h(1));
          if (st.rail === 'bars') { bar(lift(R0, hr), lift(R1, hr), 0.13 * A, 0.1 * V, 'tnRail', { noEnds: true }); bar(lift(R0, hr * 0.5), lift(R1, hr * 0.5), 0.08 * A, 0.06 * V, 'tnRail', { noEnds: true }); for (let w = 0; w < 1; w += 0.34) post(W(mid(w), h(w)), 0.11 * A, hr, 'tnRail'); }
          else if (st.rail === 'balustrade') { bar(lift(R0, hr * 0.85), lift(R1, hr * 0.85), 0.42 * A, 0.18 * V, 'tnTrim', { noEnds: true }); for (let w = 0.05; w < 1; w += 0.11) post(W(mid(w), h(w)), 0.2 * A, hr * 0.86, 'tnStone'); }
          // (lamps set in the long walls, every fourth step: by night they light the roadway beside them)
          if (i % 3 === 1 && a.d > 0.03 && ta - ya > 1.6 * V) { const m = [lerp(p[0], q[0], 0.5), lerp(p[1], q[1], 0.5)], y = lerp(ya, yc, 0.5) + 1.1 * V, u = c.u, f = 0.35 * A, z = o(m, -0.0006); B.quad([z[0] - u[0] * f, y0 + y, z[1] - u[1] * f], [z[0] + u[0] * f, y0 + y, z[1] + u[1] * f], [z[0] + u[0] * f, y0 + y + 0.22 * V, z[1] + u[1] * f], [z[0] - u[0] * f, y0 + y + 0.22 * V, z[1] - u[1] * f], n, 'tnTrim', { g: -1 }); } }
        // between two roads: a low wall in the middle where they run close, down the whole cutting
        for (let j = 1; j < nB; j++) { const f = c => { const u = c.Q[j - 1], v = c.Q[j], w = [v[0] - u[0], v[1] - u[1]], l = Math.hypot(w[0], w[1]) || 1, g = l - B0[j - 1].hw - B0[j].hw, m = (B0[j - 1].hw + g / 2) / l; return { p: [u[0] + w[0] * m, u[1] + w[1] * m], y: (u[2] + v[2]) / 2 - y0, g }; }, p = f(a), q = f(c); if (p.g < 0.0015 || p.g > 0.16) continue; bar(W(p.p, p.y - 0.004), W(q.p, q.y - 0.004), Math.min(0.5 * A, p.g * 0.8), 1.0 * V, 'tnTrim', { noEnds: i < N - 1 && i > 1, g: sp(a.d) * 0.5 }); } }
      // the end of each wall: a pier
      for (const sd of [-1, 1]) { const c = C[N - 1], p = sd < 0 ? c.L : c.R, g = Math.max(sd < 0 ? c.gl : c.gr, sd < 0 ? c.yl : c.yr) - y0, e = [p[0] + sd * c.r[0] * wt / 2, y0 + g - 0.04, p[1] + sd * c.r[1] * wt / 2], ph = (st.rail === 'none' ? 0.6 : 1.7) * V; post(e, 0.95 * A, 0.04 + ph, st.mat, {}); post([e[0], y0 + g + ph, e[2]], 1.2 * A, 0.22 * V, 'tnTrim'); if (st.globes) { const q = [e[0], y0 + g + ph + 0.22 * V, e[2]]; post(q, 0.22 * A, 1.5 * V, 'tnRail'); globe(lift(q, 1.9 * V), 0.42 * V); } }
      // a street's own roadways, down the cutting to the bores
      const e = (q, v, r, h = 0) => [q[0] + r[0] * v, q[2] + h, q[1] + r[1] * v];
      if (M.own && !M.double) for (const b of B0) { for (let i = 1; i < N; i++) { const a = C[i - 1], c = C[i], qa = pathAt(b.path, a.d), qc = pathAt(b.path, c.d); B.quad(e(qa, -b.hw, a.r), e(qa, b.hw, a.r), e(qc, b.hw, c.r), e(qc, -b.hw, c.r), UP, 'tnRoad', { k: 10 + b.lanes, g: [sp(a.d), sp(a.d), sp(c.d), sp(c.d)], uv: [[0, -a.d / K], [b.lanes, -a.d / K], [b.lanes, -c.d / K], [0, -c.d / K]] });
        if (M.walk) for (const sd of [-1, 1]) { const h = 0.16 * V; B.quad(e(qa, sd * b.hw, a.r, h), e(qa, sd * b.w, a.r, h), e(qc, sd * b.w, c.r, h), e(qc, sd * b.hw, c.r, h), UP, 'tnTrim', { a: 0.86, g: [sp(a.d), sp(a.d), sp(c.d), sp(c.d)] }); B.quad(e(qa, sd * b.hw, a.r), e(qc, sd * b.hw, c.r), e(qc, sd * b.hw, c.r, h), e(qa, sd * b.hw, a.r, h), [-sd * a.r[0], 0, -sd * a.r[1]], 'tnTrim', { a: 0.7 }); } }
        for (let ln = 0; ln < b.lanes; ln++) for (let d = 0.04 + R() * 0.15; d < M.D - 0.03; d += 0.16 + R() * 0.3) { const q = pathAt(b.path, d), q2 = pathAt(b.path, d + 0.02), pitch = (q2[2] - q[2]) / 0.02, f = [-q[3], -q[4]], v = -b.hw + (ln + 0.5) * 2 * b.hw / b.lanes, dir = b.dir || (ln < b.lanes / 2 ? -1 : 1), rr = right([q[3], q[4]]); car((u, w, h) => [q[0] + q[3] * u + rr[0] * (v + w), q[2] - pitch * u + h, q[1] + q[4] * u + rr[1] * (v + w)], [f[0], 0, f[1]], [-f[0], 0, -f[1]], [rr[0], 0, rr[1]], dir, 1, 0); } }
      // (Broadway: on up the street as its own roadway, to where the street's painted lanes begin)
      const far = M.own && STREET.find(q => q.id === M.id), fe = far && far.ends[M.end] || [], D1 = fe[5] || fe[4] || 0;
      if (D1 > M.D + 0.06) { const u = C[N - 1].u, r1 = C[N - 1].r, n = Math.ceil((D1 - M.D) / 0.04); for (const b of B0) { const o = pathAt(b.path, M.D), P = (d, l) => { const x = o[0] - u[0] * (d - M.D) + r1[0] * l, z = o[1] - u[1] * (d - M.D) + r1[1] * l; const k = clamp((d - M.D) / 0.08, 0, 1); return [x, Math.max(lerp(o[2], hs(d) + LIFT, k), gp(x, z) + LIFT * 0.4), z]; }, hs = d => { let g = -Infinity; for (const f of [-0.06, -0.03, 0, 0.03, 0.06]) for (const e of [-1, -0.5, 0, 0.5, 1]) { const q = Math.max(0, d - M.D + f); g = Math.max(g, gp(o[0] - u[0] * q + r1[0] * b.hw * e, o[1] - u[1] * q + r1[1] * b.hw * e)); } return g; };
        for (let i = 0; i < n; i++) { const a = lerp(M.D, D1, i / n), c = lerp(M.D, D1, (i + 1) / n); for (const [l0, l1, v0, v1] of [[-b.hw, 0, 0, b.lanes / 2], [0, b.hw, b.lanes / 2, b.lanes]]) B.quad(P(a, l0), P(a, l1), P(c, l1), P(c, l0), UP, 'tnRoad', { k: 10 + b.lanes, uv: [[v0, -a / K], [v1, -a / K], [v1, -c / K], [v0, -c / K]] }); } } }
      // the two decks of a double tunnel: the upper one on columns over the lower, or coming down beside it on a wall of its own
      if (M.double) for (const D of M.decks) { const P = D.P, hw = B0[0].hw, sl = 1.1 * V; for (let i = 1; i < P.length; i++) { const a = P[i - 1], c = P[i], ra = C[i - 1].r, rc = C[i].r, x = (q, v, rr, h) => [q[0] + rr[0] * v, q[2] + h, q[1] + rr[1] * v], ga = [sp(a[3]), sp(a[3]), sp(c[3]), sp(c[3])]; B.quad(x(a, -hw, ra, 0.0003), x(a, hw, ra, 0.0003), x(c, hw, rc, 0.0003), x(c, -hw, rc, 0.0003), UP, 'tnRoad', { k: 15, g: ga, uv: [[0, -a[3] / K], [5, -a[3] / K], [5, -c[3] / K], [0, -c[3] / K]] }); if (!D.up) continue;
          for (const sd of [-1, 1]) { const w = hw + 0.7 * A, nn = [sd * ra[0], 0, sd * ra[1]], f0 = D.fill ? yFloor(a) : -sl, f1 = D.fill ? yFloor(c) : -sl; B.quad(x(a, sd * w, ra, f0), x(c, sd * w, rc, f1), x(c, sd * w, rc, 1.0 * V), x(a, sd * w, ra, 1.0 * V), nn, 'tnPale', { k: 1, uv: [[a[3] / K, f0 / V], [c[3] / K, f1 / V], [c[3] / K, 1], [a[3] / K, 1]] }); B.quad(x(a, sd * hw, ra, 0), x(c, sd * hw, rc, 0), x(c, sd * hw, rc, 1.0 * V), x(a, sd * hw, ra, 1.0 * V), [-nn[0], 0, -nn[2]], 'tnTrim', { a: 0.85, g: ga[0] * 0.6 }); B.quad(x(a, sd * hw, ra, 1.0 * V), x(a, sd * w, ra, 1.0 * V), x(c, sd * w, rc, 1.0 * V), x(c, sd * hw, rc, 1.0 * V), UP, 'tnTrim', {}); if (!D.fill && i % 2) { const q = x(a, sd * (hw - 0.2 * A), ra, 0); post([q[0], y0 - 0.004, q[2]], 1.0 * A, a[2] - y0 - sl, 'tnTrim'); } }
          if (!D.fill) B.quad(x(a, -hw - 0.7 * A, ra, -sl), x(a, hw + 0.7 * A, ra, -sl), x(c, hw + 0.7 * A, rc, -sl), x(c, -hw - 0.7 * A, rc, -sl), DN, 'tnShade', { a: 0.7 }); }
        for (let ln = 0; ln < 5; ln++) for (let d = 0.05 + R() * 0.2; d < M.D - 0.04; d += 0.2 + R() * 0.35) { const q = pathAt(P, d), q2 = pathAt(P, d + 0.02), pitch = (q2[2] - q[2]) / 0.02, rr = right([q[3], q[4]]), v = -hw + (ln + 0.5) * 2 * hw / 5, dir = (D.up ? 1 : -1) * (D.fill ? 1 : -1) * 1; car((u, w, h) => [q[0] + q[3] * u + rr[0] * (v + w), q[2] - pitch * u + h, q[1] + q[4] * u + rr[1] * (v + w)], OUT, IN, RT, dir, 1, 0); } }
      function yFloor(q) { return y0 - 0.01 - q[2]; }
    }
    function globe(c, rr) { const n = 6, P = [[0, 1, 0]]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; P.push([Math.cos(a), 0, Math.sin(a)]); } P.push([0, -1, 0]); const X = q => [c[0] + q[0] * rr, c[1] + q[1] * rr, c[2] + q[2] * rr]; for (let i = 0; i < n; i++) for (const e of [0, n + 1]) { const u = P[1 + i], v = P[1 + (i + 1) % n], w = P[e]; B.quad(X(u), X(v), X(w), X(w), [u[0] + v[0] + w[0], u[1] + v[1] + w[1], u[2] + v[2] + w[2]], 'tnLamp', { i: 1, a: 1, g: 1.1 }); } lights.push({ x: c[0], y: c[1], z: c[2], kind: 'warm', size: 0.12 }); }
    // where the face stands out from a block's wall: a plain roof over the bores, back to it
    function lidTo() { let q = TH; const e0 = lA - rs - 0.4 * A, e1 = lB + rs + 0.4 * A; while (q < 1.4 && [0, 0.25, 0.5, 0.75, 1].some(e => G(q, lerp(e0, e1, e)) < CLIFF)) q += 0.02; box(TH - 0.001, q + 0.12, e0, e1, -0.03, headTop - 0.3 * V, 'tnPale', { k: 1, skip: 'fb' }); }
    // the bank of earth over the bores where the hill does not reach their roof yet, planted: from the back of the face to where the ground is above it
    function mound() {
      const name = M.area ? 'tnSand' : M.hood >= 0 ? 'tnTurf' : 'tnEarth', top = Tc - cop - 0.2 * V, m0 = lA - rs, m1 = lB + rs, NS = Math.max(3, Math.ceil((sm - TH) / 0.05)), NL = 22, H = (s, l) => { const e = l < m0 ? m0 - l : l > m1 ? l - m1 : 0, f = sc < 0 ? sstep((s - TH - 0.02) / (sm - TH - 0.02)) : 0; return Math.max(G(s, l) - 0.012, lerp(top, G(s, l) - 0.012, f) - e * 0.62 - (e ? 0.004 : 0)); };
      let gm = Infinity; for (const l of [m0, m1]) for (const s of [TH, sm]) gm = Math.min(gm, G(s, l)); const ex = clamp((top - gm) / 0.62 + 0.02, 0.03, 0.4), P = (i, j) => { const s = lerp(TH - 0.001, sm, i / NS), l = j < 5 ? lerp(m0 - ex, m0, j / 5) : j > NL - 5 ? lerp(m1, m1 + ex, (j - NL + 5) / 5) : lerp(m0, m1, (j - 5) / (NL - 10)); return F(s, l, H(s, l)); };
      for (let i = 0; i < NS; i++) for (let j = 0; j < NL; j++) B.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), UP, name, { k: name === 'tnEarth' ? 4 : 6, uv: [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => { const p = P(a, b); return [p[0] / K, p[2] / K]; }) });
      if (name !== 'tnSand') for (let q = 0; q < 26; q++) { const s = lerp(TH + 0.012, sm - 0.01, R()), l = lerp(m0 - ex * 0.5, m1 + ex * 0.5, R()); shrub(F(s, l, H(s, l) - 0.001), (0.8 + R() * 0.9) * V); }
    }
    function shrub(p, h) { const n = 6, w = h * 1.05, a0 = R() * 6, nm = R() < 0.5 ? 'tnLeaf' : 'tnLeafL', ring = (rr, y) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 6.2832, k = 0.85 + ((i * 7) % 5) * 0.07; return [p[0] + Math.cos(a) * rr * k, p[1] + y, p[2] + Math.sin(a) * rr * k]; }), P0 = ring(w * 0.7, 0), P1 = ring(w, h * 0.45), top = [p[0], p[1] + h, p[2]], c = [p[0], p[1] + h * 0.3, p[2]]; for (let i = 0; i < n; i++) { const j = (i + 1) % n, N = q => sub(q, c), a = P1[i], b = P1[j]; B.quad(P0[i], P0[j], b, a, N([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]), nm, { a: 0.75 }); B.quad(a, b, top, top, N([(a[0] + b[0]) / 2, top[1], (a[2] + b[2]) / 2]), i % 3 ? nm : 'tnLeafL', {}); } }
    // a tree close over the mouth: tiers of dark boughs (a cypress or a pine), or a round crown
    function tree(p, h, tall) { const n = 7, a0 = R() * 6, ring = (rr, y, j) => Array.from({ length: n }, (_, i) => { const a = a0 + j + i / n * 6.2832, k = 0.8 + ((i * 5 + j * 3) % 4) * 0.12; return [p[0] + Math.cos(a) * rr * k, p[1] + y, p[2] + Math.sin(a) * rr * k]; }); post(lift(p, -0.01), h * 0.07, h * 0.4 + 0.01, 'tnBark', { a: 0.9 }, h * 0.04);
      const tiers = tall ? [[0.16, 0.3, 0.52], [0.36, 0.24, 0.72], [0.56, 0.16, 1]] : [[0.3, 0.34, 0.98]]; tiers.forEach(([y, w, y1], j) => { const c = [p[0], p[1] + h * (y + 0.12), p[2]], P0 = ring(h * w, h * (y + (tall ? 0.02 : 0.24)), j), top = [p[0], p[1] + h * y1, p[2]], low = [p[0], p[1] + h * (tall ? y + 0.05 : y), p[2]], P1 = tall ? null : ring(h * w * 0.78, h * 0.78, j + 0.4); for (let i = 0; i < n; i++) { const q = (i + 1) % n, a = P0[i], b = P0[q], N = v => sub(v, c), nm = (i + j) % 3 === 0 ? 'tnLeafL' : 'tnLeaf'; B.quad(a, b, low, low, [0, -1, 0], 'tnLeaf', { a: 0.6 }); if (tall) B.quad(a, b, top, top, N([(a[0] + b[0]) / 2, a[1] + h * 0.1, (a[2] + b[2]) / 2]), nm, {}); else { B.quad(a, b, P1[q], P1[i], N([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]), nm, { a: 0.95 }); B.quad(P1[i], P1[q], top, top, N([(P1[i][0] + P1[q][0]) / 2, top[1], (P1[i][2] + P1[q][2]) / 2]), i % 2 ? 'tnLeafL' : nm, {}); } } }); }
    function woods() { const near = env && env.near, put = []; for (let q = 0; q < 90 && put.length < st.trees; q++) { const beside = R() < 0.35, s = beside ? -0.12 + R() * 0.2 : 0.07 + R() * 0.42, l = beside ? (R() < 0.5 ? l0 - 0.04 - R() * 0.25 : l1 + 0.04 + R() * 0.25) : lerp(l0 - 0.2, l1 + 0.2, R()), p = at(M, s, l), h = (9 + R() * 9) * V; if (near && near(p[0], p[1], 0.05, 0)) continue; if (open(p[0], p[1]) || put.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.055)) continue; if (C.some(c => Math.hypot((c.L[0] + c.R[0]) / 2 - p[0], (c.L[1] + c.R[1]) / 2 - p[1]) < Math.hypot(c.L[0] - c.R[0], c.L[1] - c.R[1]) / 2 + 0.03)) continue; put.push(p); const g = earth && s > 0 && s < sm ? Math.max(G(s, l), l > lA - rs && l < lB + rs ? Tc - cop - 0.2 * V : -9) : G(s, l); tree([p[0], y0 + g, p[1]], h, R() < (st.pine == null ? 0.5 : st.pine)); } }
    // what each kind of face carries: railings, pilasters, mouldings, the building over the Caldecott's older bores
    function trim() {
      const railOn = (a0, a1, s, kind) => { const n = Math.max(1, Math.ceil((a1 - a0) / 0.03)); for (let i = 0; i < n; i++) { const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n), a = topOf(p) + 0.38 * V, c = topOf(q) + 0.38 * V, P = F(s, p, a), Q = F(s, q, c), hr = 1.05 * V; if (kind === 'bars') { bar(lift(P, hr), lift(Q, hr), 0.13 * A, 0.1 * V, 'tnRail', { noEnds: true }); bar(lift(P, hr * 0.5), lift(Q, hr * 0.5), 0.08 * A, 0.06 * V, 'tnRail', { noEnds: true }); post(P, 0.12 * A, hr, 'tnRail'); } else { bar(lift(P, hr * 0.85), lift(Q, hr * 0.85), 0.5 * A, 0.2 * V, 'tnTrim', { noEnds: true }); for (let w = 0.08; w < 1; w += 0.17) post([lerp(P[0], Q[0], w), lerp(P[1], Q[1], w), lerp(P[2], Q[2], w)], 0.2 * A, hr * 0.86, 'tnStone'); } } };
      if (st.rail === 'bars') railOn(l0, l1, TH * 0.5, 'bars'); if (st.rail === 'balustrade') railOn(l0, l1, TH * 0.4, 'bal');
      const pil = (l, w, d, h0, h1, o = {}) => { box(-d, 0.002, l - w / 2, l + w / 2, h0, h1, o.name || st.mat, { k: st.kind, skip: 'b', g: -0.08 }); if (o.cap) box(-d - 0.12 * A, 0.002, l - w / 2 - 0.12 * A, l + w / 2 + 0.12 * A, h1, h1 + 0.35 * V, 'tnTrim', { skip: 'b', d: true }); }, foot = l => Math.min(-0.02, G(-0.01, l) - 0.03);
      const line = (h, d, th, name = 'tnTrim') => { const pr = d * A; box(-pr, 0.002, inA - 0.2 * A, inB + 0.2 * A, h, h + th * V, name, { skip: 'b', d: true }); };
      if (st.deco) { // Art Deco: stepped, fluted pilasters between and beside the arches, rising over a coping in steps
        const at = [], w = st.deco * A; for (let i = 1; i < nB; i++) at.push([(B0[i - 1].l + B0[i - 1].w + B0[i].l - B0[i].w) / 2, Math.min(w, (B0[i].l - B0[i].w) - (B0[i - 1].l + B0[i - 1].w) - 2 * rs)]); at.push([inA - w * 0.55, w], [inB + w * 0.55, w]);
        for (const [l, pw] of at) { if (pw < 0.4 * A) continue; const h0 = foot(l), h1 = Tc + 0.9 * V; pil(l, pw, 0.5 * A, h0, h1, { cap: true }); pil(l, pw * 0.62, 0.8 * A, h0, h1 + 0.7 * V, { cap: true }); for (const e of [-0.2, 0, 0.2]) box(-0.94 * A, -0.79 * A, l + (e - 0.035) * pw, l + (e + 0.035) * pw, Math.max(h0, 0.8 * V), h1 - 0.3 * V, 'tnTrim', { skip: 'b' }); }
        line(crown + rs + 0.9 * V, 0.2, 0.28); line(crown + rs + 1.45 * V, 0.2, 0.16); if (st.head > 4) { line(Tc - 1.7 * V, 0.24, 0.3); for (let l = inA + 0.6 * A; l < inB - 0.5 * A; l += 1.15 * A) if (!at.some(q => Math.abs(q[0] - l) < q[1])) box(-0.2 * A, 0.002, l, l + 0.42 * A, Tc - 1.35 * V, Tc - 0.5 * V, 'tnTrim', { skip: 'b', d: true }); } }
      if (st.stones) { // the classical front of 1914: rusticated piers, a cornice on dentils
        for (const l of [inA - 1.0 * A, inB + 1.0 * A]) { for (let h = foot(l), i = 0; h < Tc; h += 0.85 * V, i++) box(-(i % 2 ? 0.34 : 0.46) * A, 0.002, l - 0.85 * A, l + 0.85 * A, h, Math.min(Tc, h + 0.85 * V), i % 2 ? 'tnStone' : 'tnTrim', { skip: 'b', g: -0.08 }); box(-0.62 * A, TH * 0.9, l - 1.05 * A, l + 1.05 * A, Tc + 0.3 * V, Tc + 1.75 * V, 'tnTrim', {}); const p = F(TH * 0.25, l, Tc + 1.75 * V); post(p, 0.3 * A, 1.4 * V, 'tnRail'); globe(lift(p, 1.85 * V), 0.45 * V); }
        line(Tc - 1.0 * V, 0.42, 0.3); for (let l = inA; l < inB; l += 0.62 * A) box(-0.36 * A, 0.002, l, l + 0.3 * A, Tc - 1.35 * V, Tc - 1.0 * V, 'tnTrim', { skip: 'b', d: true });
        // the stairs up each side, from the walk below to the street on top
        if (M.end === 0) for (const sd of [-1, 1]) { const N = 11, hT = Tc - 0.1 * V, w0 = 0.5 * A, w1 = 2.4 * A, d0 = 0.16; const lw = sd < 0 ? lA : lB; for (let i = 0; i < N; i++) { const s0 = lerp(-d0, -0.004, i / N), s1 = lerp(-d0, -0.004, (i + 1) / N), g = Math.min(G(s0, lw + sd * w1), G(s1, lw + sd * w0)), h = lerp(Math.max(0, G(-d0, lw + sd * w1)), hT, (i + 1) / N); if (h <= g + 0.001) continue; box(s0, s1, lw + Math.min(sd * w0, sd * w1), lw + Math.max(sd * w0, sd * w1), g - 0.03, h, i % 2 ? 'tnStone' : 'tnTrim', { skip: 'b' }); post(F((s0 + s1) / 2, lw + sd * w1, h), 0.1 * A, 1.0 * V, 'tnRail'); if (i) bar(F(lerp(-d0, -0.004, (i - 0.5) / N), lw + sd * w1, lerp(0, hT, i / N) + 1.0 * V), F((s0 + s1) / 2, lw + sd * w1, h + 1.0 * V), 0.1 * A, 0.1 * V, 'tnRail', { noEnds: true }); } } }
      if (M.style === 'broadway') { line(crown + rs + 0.55 * V, 0.16, 0.2); for (const l of [inA + 0.1 * A, inB - 0.1 * A]) pil(l, 1.1 * A, 0.3 * A, foot(l), Tc + 0.3 * V, { cap: true }); if (nB > 1) { const l = (B0[0].l + B0[1].l) / 2; pil(l, 1.0 * A, 0.42 * A, -0.02, Tc + 0.2 * V, { cap: true }); } plate((lA + lB) / 2, crown + rs + 1.05 * V, 7.5 * A, 0.62 * V); }
      if (st.house && nB > 1) { // the ventilation building across the two older bores, its tall windows lit at night
        const mid = (B0[0].l + B0[nB - 1].l) / 2, w = Math.min(15 * A, (l1 - l0) * 0.36), h0 = Math.min(G(0.02, mid), Tc) - 0.02, h1 = Tc + 6.5 * V, d = 0.07; box(0.004, d, mid - w, mid + w, h0, h1, 'tnPale', { k: 1 }); box(0.012, d - 0.008, mid - w * 0.62, mid + w * 0.62, h1, h1 + 2.4 * V, 'tnPale', { k: 1 }); box(0.002, d + 0.002, mid - w - 0.2 * A, mid + w + 0.2 * A, h1, h1 + 0.4 * V, 'tnTrim', { d: true }); box(0.01, d - 0.006, mid - w * 0.62 - 0.2 * A, mid + w * 0.62 + 0.2 * A, h1 + 2.4 * V, h1 + 2.8 * V, 'tnTrim', { d: true });
        for (let i = 0; i < 9; i++) { const l = mid + (i - 4) / 4.5 * w; box(0.0032, 0.0041, l - w * 0.055, l + w * 0.055, Tc + 1.4 * V, h1 - 1.0 * V, 'tnGlass', { skip: 'b', g: -0.6 }); if (i < 8) box(-0.001, 0.004, l + w * 0.09, l + w * 0.135, Tc + 0.4 * V, h1 - 0.2 * V, 'tnTrim', { skip: 'b' }); } }
      if (M.lid || (M.nat && !M.open && st.slope)) for (const sd of [-1, 1]) { // long wing walls that fall away along the road
        const l = sd < 0 ? lA - 0.1 * A : lB + 0.1 * A, w = 0.6 * A, N = 8, len = 0.24, hh = q => lerp(headTop * 0.8, 1.1 * V, Math.pow(q, 0.8)); if ((sd < 0 ? M.wL : M.wR) < 0.5) continue;
        for (let i = 0; i < N; i++) { const a = -len * i / N, c = -len * (i + 1) / N, P = (s, v, h) => F(s, l + sd * (v + (-s) * 0.12), h), ta = hh(i / N) , tc = hh((i + 1) / N), g = s => Math.min(-0.01, G(s, l + sd * w) - 0.03), uv = [[a / K, 0], [c / K, 0], [c / K, tc / V], [a / K, ta / V]]; B.quad(P(a, 0, -0.02), P(c, 0, -0.02), P(c, 0, tc), P(a, 0, ta), sd < 0 ? RT : LF, st.mat, { k: 1, uv, a: [0.85, 0.85, 1, 1] }); B.quad(P(a, w, g(a)), P(c, w, g(c)), P(c, w, tc), P(a, w, ta), sd < 0 ? LF : RT, st.mat, { k: 1, uv }); B.quad(P(a, -0.1 * A, ta), P(c, -0.1 * A, tc), P(c, w + 0.1 * A, tc), P(a, w + 0.1 * A, ta), UP, 'tnTrim', {}); if (i === N - 1) B.quad(P(c, 0, -0.02), P(c, w, g(c)), P(c, w, tc), P(c, 0, tc), OUT, 'tnTrim', {}); } }
      if (M.style === 'presidio' || M.style === 'lid') line(Tc - 1.1 * V, 0.08, 0.12, 'tnShade');
    }
    // a name board over the openings: pale letters, too small to read, on the dark
    function plate(l, h, w, hh) { box(-0.1 * A, 0.002, l - w / 2, l + w / 2, h, h + hh, 'tnRail', { skip: 'b' }); for (let i = 0; i < 15; i++) { if (i === 8) continue; const x = l - w * 0.46 + w * 0.92 * i / 15; box(-0.14 * A, -0.09 * A, x, x + w * 0.036, h + hh * 0.22, h + hh * 0.78, 'tnTrim', { skip: 'b', g: -0.4 }); } }
    function finish() {
      const T3 = window.THREE, g = new T3.BufferGeometry(), n = B.n; g.setAttribute('position', new T3.BufferAttribute(new Float32Array(B.P), 3)); g.setAttribute('normal', new T3.BufferAttribute(new Float32Array(B.N), 3)); g.setAttribute('aTn', new T3.BufferAttribute(new Float32Array(B.T), 4)); g.setAttribute('aTu', new T3.BufferAttribute(new Float32Array(B.U), 2));
      g.setAttribute('uv', new T3.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('glow', new T3.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('color', new T3.BufferAttribute(new Float32Array(n * 3), 3)); g.computeBoundingSphere(); g.computeBoundingBox();
      return { geometry: g, mat: Uint8Array.from(B.m), names: NAMES, tris: n / 3, lights };
    }
  }

  // ---- the shaders ----
  const TW = 40, TH0 = 32, U = { uTn: { value: null }, uTnB: { value: null } };
  // the ground (and the water under it) with the cuttings left out: one row a mouth, its circle, then the two edges of its cutting, station by station
  const HOLE = `uniform sampler2D uTn; uniform vec4 uTnB;
float tnX(vec2 a, vec2 b, vec2 p) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
bool tnHole(vec3 w) { if (uTnB.w < 0.5 || distance(w.xz, uTnB.xy) > uTnB.z) return false;
  for (int r = 0; r < ${TH0}; r++) { if (r >= int(uTnB.w)) break; vec4 h = texelFetch(uTn, ivec2(0, r), 0); if (distance(w.xz, h.xy) > h.z) continue; vec4 q = texelFetch(uTn, ivec2(1, r), 0); if (w.y > q.x) continue; vec4 a = texelFetch(uTn, ivec2(2, r), 0); int n = int(h.w);
    for (int i = 1; i < ${TW - 2}; i++) { if (i >= n) break; vec4 b = texelFetch(uTn, ivec2(2 + i, r), 0); float s0 = tnX(a.xy, a.zw, w.xz), s1 = tnX(a.zw, b.zw, w.xz), s2 = tnX(b.zw, b.xy, w.xz), s3 = tnX(b.xy, a.xy, w.xz); if ((s0 >= 0. && s1 >= 0. && s2 >= 0. && s3 >= 0.) || (s0 <= 0. && s1 <= 0. && s2 <= 0. && s3 <= 0.)) return true; a = b; } }
  return false; }
`;
  // (at: where the shader has the point's place in the world, for a material that is not one of three.js's own)
  function hole(m, at = '(cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz)') {
    const f = m.onBeforeCompile, k = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : () => f.toString(); m.customProgramCacheKey = () => k.call(m) + '|tn';
    m.onBeforeCompile = function (s, r) { f.call(m, s, r); if (s.uniforms.uTn) return; if (!U.uTn.value) blank(); s.uniforms.uTn = U.uTn; s.uniforms.uTnB = U.uTnB;
  s.fragmentShader = s.fragmentShader.replace(/void main\(\)\s*\{/, HOLE + 'void main() {\nif (tnHole(' + at + ')) discard;'); };
  }
  function blank() { const T3 = window.THREE, t = new T3.DataTexture(new Float32Array(TW * TH0 * 4), TW, TH0, T3.RGBAFormat, T3.FloatType); t.needsUpdate = true; U.uTn.value = t; U.uTnB.value = new T3.Vector4(0, 0, 0, 0); }
  const SURF = `
float tnH(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tnN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(tnH(i), tnH(i + vec2(1., 0.)), f.x), mix(tnH(i + vec2(0., 1.)), tnH(i + vec2(1., 1.)), f.x), f.y); }
float tnL(float x, float p, float h, float w) { float d = abs(fract(x / p + .5) - .5) * p; return clamp((h + .5 * w - d) / w, 0., 1.) * min(1., 2. * h / w) * (1. - smoothstep(.12 * p, .45 * p, w)); }
void tnSurf(float k, vec2 u, float night, inout vec3 c) { vec2 w = max(fwidth(u), vec2(1e-3)); float ww = max(w.x, w.y);
  if (k > .5 && k < 1.5) { float j = max(tnL(u.x, 3.6, .035, w.x), tnL(u.y, 1.8, .03, w.y)); vec2 q = floor(vec2(u.x / 3.6, u.y / 1.8) + .5); c *= 1. + .07 * (tnH(q) - .5); c *= 1. - .30 * j; float st = tnN(vec2(u.x * 1.7, u.y * .16)) * tnN(vec2(u.x * .5 + 7., u.y * .07)); c *= 1. - .30 * smoothstep(.22, .75, st); c *= .965 + .07 * tnN(u * .8); }
  else if (k < .5) { }
  else if (k < 2.5) { float r = floor(u.y / .75), x = u.x + .75 * mod(r, 2.); c *= 1. + .14 * (tnH(vec2(floor(x / 1.5), r)) - .5); float j = max(tnL(x - .75, 1.5, .045, w.x), tnL(u.y - .375, .75, .045, w.y)); c *= 1. - .36 * j; c *= .96 + .08 * tnN(u * 1.4); }
  else if (k < 3.5) { float j = max(tnL(u.x, .9, .03, w.x), tnL(u.y, .6, .025, w.y)); c *= 1. - .22 * j; c = mix(c, vec3(.10, .24, .30), .8 * smoothstep(w.y, 0., abs(u.y - 2.75) - .13)); }
  else if (k < 4.5) { float n = tnN(u * .35) * .55 + tnN(u * 1.1) * .3 + tnN(u * 2.9) * .15; c *= .62 + .72 * n; }
  else if (k > 5.5 && k < 6.5) { float n = tnN(u * .06) * .6 + tnN(u * .3) * .4; c *= mix(vec3(.84, .92, .86), vec3(1.12, 1.07, .92), n); }
  else if (k < 5.5) { c *= 1. - .25 * tnL(u.x, .5, .08, w.x); }
  else if (k > 9.5) { float n = k - 10., x = u.x, l = floor(x + .5), wx = w.x * 3.4, d = abs(x - l) * 3.4, ln = clamp((.085 + .5 * wx - d) / wx, 0., 1.) * min(1., .17 / wx), ds = step(fract(u.y / 11.), .36); float in1 = step(.5, l) * step(l, n - .5), mid = in1 * ds; float e = min(x, n - x) * 3.4 - .35, ed = clamp((.08 + .5 * wx - abs(e)) / wx, 0., 1.) * min(1., .16 / wx); c *= .95 + .09 * tnN(vec2(u.x * 2.3, u.y * .12)); vec3 pale = mix(vec3(.80, .765, .66), vec3(.42, .43, .46), night * .6); c = mix(c, pale, clamp(ln * mid + ed, 0., 1.) * .8 * (1. - smoothstep(.5, 1.6, ww))); } }
`;
  function material(builtMat) {
    const m = builtMat.clone(); m.defaultAttributeValues = builtMat.defaultAttributeValues; m.customProgramCacheKey = () => 'm3d-tunnel';
    m.onBeforeCompile = s => { builtMat.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTn; attribute vec2 aTu; varying vec4 vTn; varying vec2 vTu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTn = aTn; vTu = aTu;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTn; varying vec2 vTu;\n' + SURF).replace('#include <color_fragment>', '#include <color_fragment>\ntnSurf(floor(vTn.z + .5), vTu, m3dS.x, diffuseColor.rgb); vec3 tnC = diffuseColor.rgb; diffuseColor.rgb *= mix(vTn.y, 1., vTn.x);')
        .replace('#include <lights_physical_fragment>', 'vec3 tnD = diffuseColor.rgb;\n#include <lights_physical_fragment>\nif (abs(vTn.z - 6.) < .5) { diffuseColor.rgb = tnD * mix(1., .12, m3dS.x); material.diffuseColor = diffuseColor.rgb; }')   // (a bank of turf: the ground's own colour, without the painted flecks of leaves)
        .replace('#include <opaque_fragment>', `{ vec3 tnI = tnC * vTn.y * mix(vec3(1.02, .95, .84), vec3(1.0, .80, .56) * 1.05, m3dS.x) * 1.25;
  if (vTn.w > 0.) tnI = tnC * vTn.w * 1.15; outgoingLight = mix(outgoingLight, tnI, vTn.x); if (vTn.w < 0.) outgoingLight += tnC * vec3(1., .72, .42) * -vTn.w * m3dS.x * .75;
  if (vTn.z > 9.5) { float tnX = 2. * vTu.x / (floor(vTn.z + .5) - 10.) - 1.; outgoingLight += vec3(.150, .066, .018) * (1. - .85 * tnX * tnX) * m3dS.x * (1. - vTn.x); } }\n#include <opaque_fragment>`); };
    return m;
  }

  // ---- which mouths stand: made one a frame, the nearest first, dropped well after they are out of sight ----
  // env: { mouths, add(v): a mesh in the scene, painted; drop(o); lift(place): how far a place is raised; turf(place): its ground's colour, which the bank over a mouth takes; changed() }
  function manager(env) {
    const R0 = 15, R1 = 20, on = new Map();
    function rows() { const d = U.uTn.value.image.data; let n = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [M, o] of on) { const l = M.cut && (M.open || M.own) ? [holeOf(M)] : []; for (const h of l) { if (!h || n >= TH0) continue; const S = h.S.slice(0, TW - 2); let cx = 0, cz = 0, r = 0; for (const s of S) { cx += (s[0] + s[2]) / 2 / S.length; cz += (s[1] + s[3]) / 2 / S.length; } for (const s of S) r = Math.max(r, Math.hypot(s[0] - cx, s[1] - cz), Math.hypot(s[2] - cx, s[3] - cz)); const p = n * TW * 4; d.set([cx, cz, r + 0.01, S.length, h.y, 0, 0, 0], p); S.forEach((s, i) => d.set(s, p + 8 + i * 4)); x0 = Math.min(x0, cx - r); x1 = Math.max(x1, cx + r); z0 = Math.min(z0, cz - r); z1 = Math.max(z1, cz + r); n++; } }
      U.uTn.value.needsUpdate = true; U.uTnB.value.set((x0 + x1) / 2, (z0 + z1) / 2, n ? Math.hypot(x1 - x0, z1 - z0) / 2 + 0.05 : 0, n); }
    const holeOf = M => { const S = M.cut.map(c => [...c.L, ...c.R]), f = M.cut[0], e = 0.004; S.unshift([f.L[0] + M.t[0] * e, f.L[1] + M.t[1] * e, f.R[0] + M.t[0] * e, f.R[1] + M.t[1] * e]); return { S, y: 1e3 }; };
    return { on, step(show, x, z) {
      let ch = false; for (const [M, o] of on) if (!show || Math.hypot(M.O[0] - x, M.O[1] - z) > R1) { env.drop(o); on.delete(M); ch = true; }
      if (show) { let best = null, bd = R0; for (const M of env.mouths) { if (on.has(M)) continue; const d = Math.hypot(M.O[0] - x, M.O[1] - z); if (d < bd) { bd = d; best = M; } } if (best) { const v = build(best, env); const o = v.tris ? env.add(v, best) : {}; if (o.mesh && best.hood >= 0) { const l = []; for (let i = 0; i < v.mat.length; i++) if (v.mat[i] === ID.tnTurf) l.push(i); if (l.length) o.turf = l; } on.set(best, o); ch = true; } }
      for (const [M, o] of on) if (o.mesh && M.hood >= 0) { const h = env.lift(M.hood); if (o.mesh.position.y !== h) { o.mesh.position.y = h; o.mesh.updateMatrix(); } }
      for (const [M, o] of on) if (o.turf && M.hood >= 0) { const c = env.turf(M.hood), k = c.join(); if (k !== o.tk) { o.tk = k; const a = o.mesh.geometry.attributes.color; for (const i of o.turf) for (let q = 0; q < 3; q++) a.array[i * a.itemSize + q] = Math.min(1, c[q] * [0.34, 0.55, 0.36][q]) * (a.normalized ? a.array instanceof Uint8Array ? 255 : 65535 : 1); a.needsUpdate = true; ch = true; } }
      if (ch) { rows(); env.changed(); } return ch; },
      clear() { for (const o of on.values()) env.drop(o); on.clear(); if (U.uTn.value) rows(); } };
  }

  (M3D.extra = M3D.extra || []).push({ mats: {
    tnPale: ['#d3ccbc', '#5a6074'], tnConc: ['#bdb8aa', '#4c5873'], tnShade: ['#98968c', '#3c4762'], tnStone: ['#dccfb2', '#5e647c'], tnTrim: ['#e6e0d0', '#6e7387'], tnSand: ['#dcc49c', '#6b6472'], tnRock: ['#b9a283', '#4e5164'],
    tnRoad: ['#77848a', '#2a2b30'], tnFloor: ['#9a9b94', '#364360'], tnRail: ['#4e5a5e', '#28344c'], tnTile: ['#ece4d0', '#ece4d0'], tnBand: ['#2f6d7c', '#2f6d7c'], tnCeil: ['#a39c8c', '#a39c8c'], tnLamp: ['#ffe2ae', '#ffd694'], tnLampW: ['#fff3dc', '#ffeccb'], tnBlack: ['#1b2026', '#141922'],
    tnR1: ['#d8402f', '#7a2f3c'], tnR2: ['#ee8a2b', '#86543a'], tnR3: ['#f2cb3d', '#8a7a48'], tnR4: ['#55a24b', '#345a4c'], tnR5: ['#3673b8', '#2b4478'], tnR6: ['#7a4a9c', '#463566'],
    tnTin: ['#9aa1a4', '#9aa1a4'], tnGreen: ['#6f8f4e', '#2c4640'], tnGlass: ['#3c5560', '#e0b878'], tnCarW: ['#e8e6df', '#e8e6df'], tnCarR: ['#a93226', '#a93226'], tnCarB: ['#2f4f78', '#2f4f78'], tnCarY: ['#d99a2b', '#d99a2b'], tnRed: ['#ff4a30', '#ff4a30'],
    tnTurf: ['#86b04a', '#24463f'], tnEarth: ['#c0ab83', '#3f455c'], tnLeaf: ['#2f6b3f', '#173632'], tnLeafL: ['#6f9a3c', '#26493c'], tnBark: ['#8a5f3c', '#3a3440'],
  } });
  const T = M3D.tunnels = { STYLE, STREET, NAMED, cut, site, level, build, manager, hole, material, streets, hash, open, U, all: [] };
})();
