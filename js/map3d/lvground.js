// Seven by Seven, the 3D map: the ground of the Las Vegas Strip between its buildings, its car parks and its streets: drives with a kerb and a pavement, planted gardens and islands, paving by the buildings, gravel and desert beds elsewhere.
// Asked for, with its data js/map3d/lvgrounddata.js (from OpenStreetMap, made by tools/lvground3d.js), only once the Las Vegas map is open, beside the car parks (js/map3d/lots.js; js/map3d.js ltAsk): nothing of it is loaded, made or
// drawn for the Bay Area. ?m3d-lvground=old: none of it, the plain ground as it was.
// How: all that lies flat is one picture of distances, baked once on the graphics card (bake): at each two metres of the Strip how far it is to the nearest drive or car park, to what is built, to a garden, to water or a park. One flat
// mesh, the places' own tops again, a few hundred triangles, reads it and paints the ground by those distances (gl): so drives that meet are one asphalt with one kerb round it, and nothing is cut or laid by hand. A smaller copy of the
// picture, read back once, tells where a palm or a shrub may stand (plant): the palms stand in js/map3d/street.js's mesh, by its squares, as the car parks' do; the shrubs, agaves and stones have one instanced mesh of their own, near the camera.
// World frame: x = map x, z = map y (south), y = up; a unit is about 143 m. In here, plain metres from the corner of the Strip's ground: u east, v south.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land, S = M3D && M3D.street; if (!land || !S) return;
  const U = land.UNIT_M, K = 1 / U, CS = S.CS, NS = S.NS, NB = 8, CELL = 2, UP = .003, REACH = 5.2;   // NB: numbers per shrub; CELL: metres to a point of the picture; UP: how far this ground lies over the places' own (under js/map3d/lots.js's asphalt); REACH: how far from the camera, in map units, the last shrub stands
  const D = { road: 16, built: 40, plant: 8, shut: 8 };   // over how many metres each distance runs in its channel (road: from 4 m inside to 12 m outside)
  const mix32 = (a, b, c) => { let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const area = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
  const soft = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), h = (p, q) => mix32(s, p, q) / 4294967296; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };

  // the data: { ways: [{ hw: half its width in metres, aisle, p: [[x, z], ...] }], areas: [{ kind: 0 a garden, 1 the island of a loop, 2 water, 3 a park or a golf course, p }] }, in map units; throws where the list is cut short or a number is off the map
  function read(data) {
    const s = atob(data.data), kx = 111320 * Math.cos(data.origin[1] * Math.PI / 180); let i = 0, px = 0, py = 0;
    const uv = () => { let v = 0, m = 1, b; do { if (i >= s.length) throw new Error('the list is cut short'); b = s.charCodeAt(i++); v += (b & 127) * m; m *= 128; } while (b & 128); return v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; }, many = m => { const n = uv(); if (n > m) throw new Error('a count too large'); return n; };
    const at = () => { px += sv(); py += sv(); if (!(Math.abs(px) < 1e5 && Math.abs(py) < 1e5)) throw new Error('a point off the map'); return land.proj([data.origin[0] + px / 10 / kx, data.origin[1] + py / 10 / 111320]).slice(0, 2); }, pts = () => Array.from({ length: many(5000) }, at);
    const ways = [], areas = []; for (let n = many(20000); n > 0; n--) { const h = many(400); ways.push({ hw: (h >> 1) / 10, aisle: !!(h & 1), p: pts() }); } for (let n = many(5000); n > 0; n--) { const kind = many(3); areas.push({ kind, p: pts() }); }
    if (ways.length !== data.ways || areas.length !== data.areas || i !== s.length) throw new Error('the list is cut short'); return { ways, areas };
  }

  // env: { tops: [[place, its flat top's pieces: [[outer, hole, ...] of [x, z], ...]], ...], hAt(i, x, z): the ground's height; built(box): the real buildings in a box, a ring of [x, z] each; solid(x, z, r): one of them within r; tris(box): the hotels' models' triangles near the
  // ground there (js/map3d.js ltMake), a null for a stretch of none; ways: the Strip's own streets with their sidewalks, lines of [x, z, half as wide]; road(x, z, r): a highway there; wet(x, z, r): water; lots: the car parks' rings;
  // bake(wide, long, lines, areas): gl's, below, in a few slices: its value is at(u, v) }
  function make(data, env) {
    const G = read(data), B = [Infinity, Infinity, -Infinity, -Infinity]; for (const [, P] of env.tops) for (const p of P) for (const q of p[0]) { B[0] = Math.min(B[0], q[0]); B[1] = Math.min(B[1], q[1]); B[2] = Math.max(B[2], q[0]); B[3] = Math.max(B[3], q[1]); }
    const u = x => (x - B[0]) * U, v = z => (z - B[1]) * U, wide = (B[2] - B[0]) * U, long = (B[3] - B[1]) * U, net = { ready: false, drives: G.ways.length, segs: 0, fills: 0, palms: 0, shrubs: 0, box: B, B, plan, has, cell: (ix, iz) => { const c = net.ready && cells.get(ix * 65536 + iz); return c || null; }, sheet, field: null };
    let cells = new Map(), made = cells, tY = 0; const late = () => performance.now() - tY > .5; function* rest() { yield; tY = performance.now(); }
    // is a point within r of a drive as it is drawn (the trees of the made-up blocks: none stands on one)
    function has(x, z, r = 0) { const f = net.ready && net.field && net.field(u(x), v(z)); return !!f && f[0] < r * U; }

    // the places' tops as one flat mesh: { pos, idx, uv: metres from the corner and the place }
    function sheet() { const pos = [], aG = [], idx = []; for (const [i, P] of env.tops) for (const p of P) { const n = pos.length / 3, all = [].concat(...p); let T; try { T = land.tri2(p[0], p.slice(1)); } catch (e) { continue; } for (const q of all) { pos.push(q[0], env.hAt(i, q[0], q[1]) + UP, q[1]); aG.push(u(q[0]), v(q[1]), i); }
        for (const t of T) { const [a, b, c] = t.map(k => all[k]), f = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(f) > 1e-9) idx.push(n + t[0], n + (f > 0 ? t[2] : t[1]), n + (f > 0 ? t[1] : t[2])); } } return { pos: new Float32Array(pos), aG: new Float32Array(aG), idx: new Uint32Array(idx) }; }

    // ---- the plan, a slice at a time, again from nothing each time it is asked for (what stands there may have changed): what there is, as lines and areas; the picture; what grows ----
    function* plan() {
      tY = performance.now(); made = new Map(); const L = [], F = [], N = { stubs: 0, waters: 0, segs: 0, fills: 0, palms: 0, shrubs: 0 };   // (L: lines [u, v, u, v, half as wide, channel]; F: triangles' corners [u, v, channel, how full])
      const seg = (a, b, hw, c) => L.push(a[0], a[1], b[0], b[1], hw, c), fill = (r, c, k = 1) => { let T; try { T = land.tri2(r, []); } catch (e) { return; } for (const t of T) for (const q of t) F.push(r[q][0], r[q][1], c, k); }, loc = r => r.map(p => [u(p[0]), v(p[1])]), round = (r, c, hw = 0) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) seg(r[j], r[i], hw, c); };
      // the drives: where a highway runs over one, or water is, it stops
      // (one that leaves a drive or a car park and ends after a few metres in bare ground, at a street the map does not draw: left out)
      const by = new Map(), C = 24, ck = (a, b) => Math.floor(a / C) * 8192 + Math.floor(b / C); for (const w of G.ways) { if (late()) yield* rest(); for (let i = 1; i < w.p.length; i++) { const a = [u(w.p[i - 1][0]), v(w.p[i - 1][1])], b = [u(w.p[i][0]), v(w.p[i][1])], q = [w, w.p[i - 1], w.p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / C * 2) + 1; let was = -1; for (let e = 0; e <= n; e++) { const k = ck(a[0] + (b[0] - a[0]) * e / n, a[1] + (b[1] - a[1]) * e / n); if (k === was) continue; was = k; const l = by.get(k); if (l) l.push(q); else by.set(k, [q]); } } }
      const seg0 = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) * U; }, met = p => env.ways.some(w => w.some((b, i) => i && seg0(p[0], p[1], w[i - 1], b) < b[2] * U + 14)) || env.solid(p[0], p[1], 9 * K) || env.lots.some(r => r[0].some((b, i) => seg0(p[0], p[1], r[0][i ? i - 1 : r[0].length - 1], b) < 7));
      const joins = (p, w) => { const a = u(p[0]), b = v(p[1]); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [o, c, d] of by.get(ck(a + i * 4, b + j * 4)) || []) if (o !== w && seg0(p[0], p[1], c, d) < 2.5) return true; return false; };
      const stub = w => { let l = 0; for (let i = 1; i < w.p.length; i++) l += Math.hypot(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1]) * U; const m = [w.p[0], w.p[w.p.length - 1]].map(p => !joins(p, w) && !met(p)); return (l < 28 && (m[0] || m[1])) || (l < 260 && m[0] && m[1]); }; let gone = 0;
      for (const w of G.ways) { if (late()) yield* rest(); if (w.stub === undefined) w.stub = stub(w); if (w.stub) { gone++; continue; } for (let i = 1; i < w.p.length; i++) { const a = w.p[i - 1], b = w.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) * U, n = Math.max(1, Math.ceil(l / 9)); let g = -1; for (let k = 0; k <= n; k++) { const t = (k + .5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, ok = k < n && !env.road(x, z, w.hw * K) && !env.wet(x, z, .5 * K); if (ok) { if (g < 0) g = k; } else if (g >= 0) { const P = e => [u(a[0] + (b[0] - a[0]) * e / n), v(a[1] + (b[1] - a[1]) * e / n)]; seg(P(g), P(k), w.hw, 0); g = -1; } } } }
      // the car parks are asphalt of the same piece: a drive runs into one with no kerb between
      for (const r of env.lots) { if (late()) yield* rest(); const q = loc(r[0]); fill(q, 0, .8125); round(q, 0); }
      for (const a of G.areas) { if (late()) yield* rest(); const q = loc(a.p); if (a.kind < 2) { fill(q, 2); round(q, 2); continue; } if (a.kind === 2) { const c = a.p.reduce((s, p) => [s[0] + p[0] / a.p.length, s[1] + p[1] / a.p.length], [0, 0]); if (![c, ...a.p.filter((p, i) => !(i % 5)).map(p => [p[0] * .7 + c[0] * .3, p[1] * .7 + c[1] * .3])].some(p => env.wet(p[0], p[1], 0))) continue; } if (a.kind === 2) N.waters++; fill(q, 3); round(q, 3); }   // (a basin that is dry is no water)
      // what is built: the Strip's own streets, the real buildings, the hotels' models (their triangles, and those of their edges that are long enough to matter, each once)
      for (const w of env.ways) for (let i = 1; i < w.length; i++) seg([u(w[i - 1][0]), v(w[i - 1][1])], [u(w[i][0]), v(w[i][1])], Math.min(w[i - 1][2], w[i][2]) * U, 1);
      for (const r of env.built(B)) { if (late()) yield* rest(); const q = loc(r); fill(q, 1); round(q, 1); } yield* rest();
      const seen = new Set(), M = 2 ** 13, key = (a, b) => (Math.floor(a[0]) * M + Math.floor(a[1])) * M * M + Math.floor(b[0]) * M + Math.floor(b[1]); let n = 0;
      for (const t of env.tris(B)) { if ((!t || !(++n & 7)) && late()) yield* rest(); if (!t) continue; const p = [[u(t[0]), v(t[1])], [u(t[2]), v(t[3])], [u(t[4]), v(t[5])]], f = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]); if (Math.abs(f) > .4) for (const q of p) F.push(q[0], q[1], 1, 1);
        for (let e = 0; e < 3; e++) { let a = p[e], b = p[(e + 1) % 3]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1.2) continue; if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a]; if (a[0] < 0 || a[1] < 0 || b[0] < 0 || b[1] < 0) continue; const k = key(a, b); if (seen.has(k)) continue; seen.add(k); seg(a, b, 0, 1); } }
      yield* rest(); N.stubs = gone; N.segs = L.length / 6; N.fills = F.length / 12; const at = yield* env.bake(wide, long, new Float32Array(L), new Float32Array(F)); yield* rest(); yield* plant(at, N);
      cells = made; net.field = at; Object.assign(net, N); net.ready = true;
    }

    const pieces = env.tops.flatMap(([i, P]) => P.map(p => [i, p])), placeAt = (x, z) => { for (const [i, p] of pieces) if (inRing(p[0], x, z) && !p.slice(1).some(h => inRing(h, x, z))) return i; return -1; };
    // ---- what grows: made.get(square) = { palm: street.js's palms, shrub: [x, y, z, how large, turn, tint, kind (0 a round shrub, 1 an agave, 2 a stone), place, ...] } ----
    function* plant(at, N) {
      const cell = (x, z) => { const k = Math.floor(x / CS) * 65536 + Math.floor(z / CS); let c = made.get(k); if (!c) made.set(k, c = { box: [Infinity, Infinity, -Infinity, -Infinity], palm: [], shrub: [] }); const b = c.box; b[0] = Math.min(b[0], x - .05); b[1] = Math.min(b[1], z - .05); b[2] = Math.max(b[2], x + .05); b[3] = Math.max(b[3], z + .05); return c; };
      const free = (a, b, r) => { const f = at(a, b); return !!f && f[0] > r + .4 && f[1] > r + .5 && f[3] > r + 1 ? f : null; }, near = new Map(), apart = (a, b, d) => { const i = Math.floor(a / 16), j = Math.floor(b / 16); for (let e = -1; e < 2; e++) for (let g = -1; g < 2; g++) for (const p of near.get((i + e) * 65536 + j + g) || []) if (Math.hypot(p[0] - a, p[1] - b) < d) return false; const k = i * 65536 + j, l = near.get(k); if (l) l.push([a, b]); else near.set(k, [[a, b]]); return true; };
      const palm = (a, b, r, d) => { if (!free(a, b, .8) || !apart(a, b, d)) return false; const x = B[0] + a * K, z = B[1] + b * K, i = placeAt(x, z); if (i < 0) return false; cell(x, z).palm.push(x, env.hAt(i, x, z) + UP, z, r() * 6.28, 0, 0, .95 + .15 * r(), .8 + .4 * r(), .1, .1, .1, i + .40); N.palms++; return true; };
      const shrub = (a, b, r, size, kind) => { if (!free(a, b, size * .5)) return false; const x = B[0] + a * K, z = B[1] + b * K, i = placeAt(x, z); if (i < 0) return false; cell(x, z).shrub.push(x, env.hAt(i, x, z) + UP, z, size * K, r() * 6.28, r(), kind, i); N.shrubs++; return true; };
      // the gardens and the islands: palms, and shrubs close together
      for (const g of G.areas) { if (g.kind > 1) continue; if (late()) yield* rest(); const q = g.p.map(p => [u(p[0]), v(p[1])]), m = area(q), r = rng(mix32(Math.round(q[0][0]), Math.round(q[0][1]), 5)), X = q.map(p => p[0]), Y = q.map(p => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, some = n => { const l = []; for (let e = 0; e < n * 6 && l.length < n; e++) { const a = x0 + w * r(), b = y0 + h * r(); if (inRing(q, a, b)) l.push([a, b]); } return l; };
        for (const p of some(Math.min(60, Math.ceil(m / 130)))) palm(p[0], p[1], r, 6.5); for (const p of some(Math.min(260, Math.ceil(m / 16)))) { if (late()) yield* rest(); shrub(p[0], p[1], r, .8 + .9 * r(), r() < .78 ? 0 : 1); } }
      // along the drives, on some stretches of them: a row of palms, a hedge, or both
      for (const w of G.ways) { if (w.stub || w.aisle || w.hw < 2.5) continue; const q = w.p.map(p => [u(p[0]), v(p[1])]); let s = 6; for (let i = 1; i < q.length; i++) { if (late()) yield* rest(); const a = q[i - 1], b = q[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
          for (; s < l; s += 2.6) for (const sd of [1, -1]) { const x = a[0] + dx * s, y = a[1] + dy * s, r = rng(mix32(Math.round(x * 3), Math.round(y * 3), sd)), k = soft(x / 90, y / 90, 21), h = soft(x / 60, y / 60, 22 + sd), o = w.hw + 3.1; if (k > .60 && Math.floor(s / 2.6) % 5 === 0) palm(x - dy * o * sd, y + dx * o * sd, r, 9.5); if (h > .56) shrub(x - dy * o * sd, y + dx * o * sd, r, .95 + .35 * r(), 0); }
          s -= l; } }
      // the desert beds: in drifts, thin between
      const st = 6.5; for (let j = 0; j * st < long; j++) { for (let i = 0; i * st < wide; i++) { if (!(i & 15) && late()) yield* rest(); const r = rng(mix32(i, j, 77)), a = (i + r()) * st, b = (j + r()) * st, bed = net.bed(a, b), e = r(); if (e > (bed > 0 ? .62 : .045)) continue; const f = free(a, b, 1); if (!f || f[1] < 7 || f[0] < 3) continue; const t = r(); shrub(a, b, r, t > .9 ? .5 + .8 * r() : .7 + 1.0 * r(), f[1] < 27 && bed > 0 ? (t > .9 ? 1 : 0) : t > .9 ? 2 : t > .52 ? 1 : 0); if (bed > 0 && e < (f[1] < 27 ? .09 : .025)) palm(a + 2, b, r, 11); } }
    }
    // is a point (metres) in one of the desert beds: the same slow waves the shader draws them by
    net.bed = (a, b) => { const f = BED.reduce((s, [p, q, e, w]) => s + w * Math.sin(a * p + b * q + e), 0); return f - .42; };
    return net;
  }
  const BED = [[.061, .023, 1.3, .9], [-.031, .057, 4.1, .8], [.027, -.083, 2.2, .55], [.127, .049, .4, .35], [-.093, .121, 5.2, .3]];   // (waves: along u, along v, a start, a weight)

  // ---- drawing ---- st: street.js's uniforms (js/map3d.js st.U)
  function gl(THREE, renderer, st, lean) {   // lean: a phone's: the picture a third smaller each way, 20 MB of its memory and not 34
    const f1 = v => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; }, most = Math.min(4096, renderer.capabilities.maxTextureSize || 0); if (!renderer.capabilities.isWebGL2 || most < 2048) throw new Error('this graphics card cannot bake it');
    const uMap = { value: null }, uSize = { value: new THREE.Vector2(1, 1) }, uK = { value: 1 }, uAt = { value: new THREE.Vector2() }; let target = null, kept = null;   // (kept: the smaller copy while it waits to be read: a plan left off there leaves it to the next one, or to dispose)
    // the picture of distances: every line drawn as a strip as wide as the distance reaches, every area full, the greatest kept in each channel: 1 at the thing itself, down to 0 where it is out of reach
    let pic = null; function painter() {   // (its two programs: made once, at the start, so that they are there when it draws; uLgBake, uLgK, uLgFar: a shader that cannot be made is known by them for the ground's, js/map3d.js onShaderError)
      if (pic) return pic; const uLgBake = { value: new THREE.Vector2(1, 1) }, VS = 'uniform vec2 uLgBake; out vec2 vP; ', reach = `float reach(int c) { return c == 0 ? 12.0 : c == 1 ? ${f1(D.built)} : 8.0; }`, common = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { uLgBake }, glslVersion: THREE.GLSL3 };
      const out = 'vec4 put(int c, float v) { return vec4(c == 0 ? v : 0.0, c == 1 ? v : 0.0, c == 2 ? v : 0.0, c == 3 ? v : 0.0); }', scene = new THREE.Scene(), cam = new THREE.Camera();
      const m1 = new THREE.ShaderMaterial(Object.assign({}, common, { vertexShader: VS + `in vec4 aA; in vec2 aB; flat out vec4 vA; flat out vec2 vB; ${reach}
void main() { vec2 d = aA.zw - aA.xy; float l = length(d), r = aB.x + reach(int(aB.y + 0.5)) + 1.0; d = l > 1e-4 ? d / l : vec2(1.0, 0.0); vP = (aA.xy + aA.zw) * 0.5 + d * position.x * (l * 0.5 + r) + vec2(-d.y, d.x) * position.y * r; vA = aA; vB = aB; gl_Position = vec4(vP / uLgBake * 2.0 - 1.0, 0.0, 1.0); }`,
        fragmentShader: `in vec2 vP; flat in vec4 vA; flat in vec2 vB; out vec4 o; ${out} ${reach}
void main() { vec2 d = vA.zw - vA.xy, p = vP - vA.xy; float t = clamp(dot(p, d) / max(dot(d, d), 1e-6), 0.0, 1.0), e = length(p - d * t) - vB.x; int c = int(vB.y + 0.5); o = put(c, c == 0 ? clamp(0.75 - e / ${f1(D.road)}, 0.0, 1.0) : clamp(1.0 - max(e, 0.0) / reach(c), 0.0, 1.0)); }` }));
      const m2 = new THREE.ShaderMaterial(Object.assign({}, common, { vertexShader: VS + 'in float aK; flat out vec2 vB; void main() { vP = position.xy; vB = vec2(position.z, aK); gl_Position = vec4(vP / uLgBake * 2.0 - 1.0, 0.0, 1.0); }', fragmentShader: `in vec2 vP; flat in vec2 vB; out vec4 o; ${out} void main() { o = put(int(vB.x + 0.5), vB.y); }` }));
      const lines = (L) => { const g = new THREE.InstancedBufferGeometry(), ib = new THREE.InstancedInterleavedBuffer(L, 6); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.instanceCount = L.length / 6; return g; };
      const fills = F => { const g = new THREE.BufferGeometry(), fb = new THREE.InterleavedBuffer(F, 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(fb, 3, 0)); g.setAttribute('aK', new THREE.InterleavedBufferAttribute(fb, 1, 3)); return g; };
      const a = new THREE.Mesh(lines(new Float32Array(6)), m1), b = new THREE.Mesh(fills(new Float32Array(12)), m2); a.frustumCulled = b.frustumCulled = false; scene.add(a, b); renderer.compile(scene, cam);
      return pic = { load(w, h, L, F) { uLgBake.value.set(w, h); a.geometry.dispose(); b.geometry.dispose(); a.geometry = lines(L); b.geometry = fills(F); }, drop() { pic.load(1, 1, new Float32Array(6), new Float32Array(12)); }, dispose() { a.geometry.dispose(); b.geometry.dispose(); m1.dispose(); m2.dispose(); },
        draw(rt) { const was = renderer.getRenderTarget(), auto = renderer.autoClear, col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.autoClear = true; try { renderer.setRenderTarget(rt); renderer.render(scene, cam); } finally { renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.setClearColor(col, al); } } };
    }
    painter();
    const target2 = (w, h, mips) => new THREE.WebGLRenderTarget(w, h, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: mips ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1 });
    // answers at(u, v): [metres to the edge of the nearest drive or car park (below 0 on it), to what is built, to a garden, to water or a park], or null off the ground
    function* bake(w, h, L, F) {
      const c = Math.max(lean ? CELL * 1.3 : CELL, w / most, h / most), W = Math.ceil(w / c), H = Math.ceil(h / c), sw = Math.ceil(W / 2), sh = Math.ceil(H / 2); if (!target || target.width !== W || target.height !== H) { if (target) target.dispose(); target = target2(W, H, true); } const P = painter(); P.load(w, h, L, F); P.draw(target); yield;
      if (kept) kept.dispose(); const small = kept = target2(sw, sh, false), px = new Uint8Array(sw * sh * 4); P.draw(small); yield; renderer.readRenderTargetPixels(small, 0, 0, sw, sh, px); small.dispose(); kept = null; P.drop(); uMap.value = target.texture; uSize.value.set(w, h);
      return (a, b) => { const x = a / w * sw - .5, y = b / h * sh - .5; if (!(x >= 0 && y >= 0 && x < sw - 1 && y < sh - 1)) return null; const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = (j * sw + i) * 4, s = sw * 4, R = e => ((px[q + e] * (1 - f) + px[q + 4 + e] * f) * (1 - g) + (px[q + s + e] * (1 - f) + px[q + s + 4 + e] * f) * g) / 255; return [(.75 - R(0)) * D.road, (1 - R(1)) * D.built, (1 - R(2)) * D.plant, (1 - R(3)) * D.shut]; };
    }

    const PLACE = 'uniform sampler2D uPlace; uniform float uTexW;', LIFT = i => `texture2D(uPlace, vec2((floor(${i} + 0.5) + 0.5) / uTexW, 0.25)).a`;
    const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2.2, polygonOffsetUnits: -3 }); mat.defines = Object.assign({}, mat.defines, { PAINT_TERRAIN: 1 }); mat.customProgramCacheKey = () => 'm3d-lvground';
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, st, { uLgMap: uMap, uLgS: uSize, uLgK: uK });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aG; varying vec4 vG; ${PLACE}`).replace('#include <begin_vertex>', `
  vec3 transformed = position; float lgUp = ${LIFT('aG.z')}; transformed.y += lgUp; vG = vec4(aG.xy, length((modelViewMatrix * vec4(transformed, 1.0)).xyz), lgUp);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vG; uniform sampler2D uLgMap; uniform vec2 uLgS; uniform float uLgK;
float lgCov(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }   // (how much of a pixel lies where d is below 0)
float lgBand(float d, float a, float b, float px) { return lgCov(d - b, px) - lgCov(d - a, px); }
float lgRule(float x, float every, float w, float px) { float f = abs(fract(x / every + 0.5) - 0.5) * every; return mix(clamp((w - f) / px + 0.5, 0.0, 1.0), 2.0 * w / every, smoothstep(0.25, 0.7, px / every)); }   // (a line every so many metres, gone over to its mean before it is under a pixel)
vec4 lgH(vec2 p) { vec4 q = fract(p.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
// a drift of painted plants, one or none to a square of c metres: x how much of the pixel is plant, y its shade on the ground, z its tint
vec3 lgPlants(vec2 p, float c, float many, float r0, float px) { vec2 i = floor(p / c); vec4 h = lgH(i); if (h.x > many) return vec3(0.0); float r = r0 * (0.65 + 0.7 * h.y); vec2 q = p - (i + 0.5) * c - (h.zw - 0.5) * max(0.0, c - 2.6 * r); float a = lgCov(length(q) - r * (0.90 + 0.10 * sin(5.0 * atan(q.y, q.x) + h.z * 6.0)), px); return vec3(a, lgCov(length(q - vec2(0.45, -0.55) * r) - r, px) * (1.0 - a), fract(h.x * 57.0 + h.y * 13.0)); }`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 p = vG.xy; vec4 f = texture2D(uLgMap, p / uLgS); float px = max(length(vec2(length(dFdx(p)), length(dFdy(p)))) * 0.7071, 1e-3), nt = m3dS.x;
  float e = (0.75 - f.r) * ${f1(D.road)}, b = (1.0 - f.g) * ${f1(D.built)}, g = (1.0 - f.b) * ${f1(D.plant)}, w = (1.0 - f.a) * ${f1(D.shut)};
  float n1 = m3dBr(p / 43.0 + 3.0), n2 = m3dBr(p / 13.0 + 21.0), n3 = m3dBr(p / 3.4 + 47.0), near = 1.0 - smoothstep(0.35, 1.1, px);
  // gravel: a warm floor of crushed stone, with the darker planted beds of the desert in it, their edges a pale line of stones
  float bed = ${BED.map(([a, b, c, k]) => `${f1(k)} * sin(p.x * ${f1(a)} + p.y * ${f1(b)} + ${f1(c)})`).join(' + ')} - 0.42; float bd = -bed * 9.0;   // (about metres)
  vec3 grav = mix(vec3(0.520, 0.405, 0.285), vec3(0.380, 0.272, 0.178), smoothstep(0.3, 0.7, n1 * 0.55 + n2 * 0.45)) * (0.93 + 0.14 * n3);
  vec3 soil = mix(vec3(0.300, 0.215, 0.145), vec3(0.345, 0.262, 0.165), n2) * (0.92 + 0.16 * n3);
  float lush = 1.0 - smoothstep(20.0, 34.0, b + 14.0 * (n2 - 0.5)); soil = mix(soil, mix(vec3(0.120, 0.205, 0.055), vec3(0.165, 0.250, 0.075), n2) * (0.88 + 0.24 * n3), 0.92 * lush);   // (lush: near the hotels the beds are green ones)
  bd += 7.0 * (n2 - 0.5) + 2.5 * (n3 - 0.5); float inBed = lgCov(bd, max(px, 0.3)), afar = smoothstep(0.9, 2.6, px); vec3 c = mix(grav, soil, inBed * mix(1.0, mix(0.16, 0.45, lush), afar)); c = mix(c, vec3(0.470, 0.375, 0.270), 0.40 * afar); c = mix(c, vec3(0.60, 0.545, 0.46), 0.8 * lgBand(bd, -0.35, 0.35, max(px, 0.2)) * near);
  { vec3 q1 = lgPlants(p, 6.5, mix(0.36, 0.74, inBed), 1.45, px), q2 = lgPlants(p + 31.0, 3.7, mix(0.16, 0.55, inBed), 0.75, px); float sh = max(q1.y, q2.y) * (1.0 - 0.8 * nt), a = max(q1.x, q2.x), t = q1.x > q2.x ? q1.z : q2.z;
    float keep = 1.0 - smoothstep(0.7, 2.2, px); vec3 pl = lush * inBed > 0.5 ? (t < 0.62 ? vec3(0.075, 0.150, 0.040) : t < 0.80 ? vec3(0.50, 0.10, 0.22) : t < 0.90 ? vec3(0.60, 0.38, 0.06) : vec3(0.21, 0.31, 0.10)) : t < 0.45 ? vec3(0.165, 0.215, 0.085) : t < 0.8 ? vec3(0.255, 0.290, 0.170) : vec3(0.330, 0.300, 0.120); c = mix(c, mix(c * mix(vec3(1.0), vec3(0.50, 0.52, 0.62), sh), pl, a), keep); c = mix(c, mix(c, mix(vec3(0.24, 0.235, 0.130), vec3(0.12, 0.17, 0.06), lush), mix(0.08, mix(0.16, 0.30, lush), inBed)), 1.0 - keep); }
  // paving: by what is built, wider here and there, and as a pavement along the drives: slabs in a pale stone, a darker course along the walls
  float pv = min(b - mix(4.5, 11.0, smoothstep(0.42, 0.62, n1)), e - 2.3), big = 1.0 - smoothstep(0.5, 1.6, px); vec2 tl = floor(p / 4.8); float th = lgH(tl + 7.0).x;
  vec3 pave = mix(vec3(0.530, 0.520, 0.500), vec3(0.455, 0.445, 0.430), 0.55 * step(0.66, th) * big + 0.35 * n2); pave *= 1.0 - 0.20 * max(lgRule(p.x, 2.4, 0.05, px), lgRule(p.y, 2.4, 0.05, px)) * near;
  pave = mix(pave, vec3(0.360, 0.270, 0.215), 0.75 * lgBand(b, 2.6, 3.5, px)); c = mix(c, pave, lgCov(pv, px)); c = mix(c, vec3(0.62, 0.575, 0.50), 0.75 * lgBand(pv, 0.0, 0.35, max(px, 0.2)));
  // a garden: a lawn or a planted bed within a kerb
  float gd = g - 0.8, lawn = smoothstep(0.45, 0.55, m3dBr(p / 21.0 + 9.0)); vec3 gc = mix(mix(vec3(0.125, 0.235, 0.055), vec3(0.165, 0.290, 0.070), step(0.5, fract((p.x + p.y) / 5.0)) * big), vec3(0.150, 0.190, 0.075), 1.0 - lawn) * (0.90 + 0.22 * n3);
  { vec3 q = lgPlants(p + 11.0, 2.3, 0.62, 0.62, px); vec3 fl = q.z < 0.30 ? vec3(0.52, 0.10, 0.23) : q.z < 0.52 ? vec3(0.62, 0.40, 0.07) : vec3(0.090, 0.170, 0.050); gc = mix(gc, mix(gc * mix(1.0, 0.6, q.y), fl, q.x), (1.0 - lawn) * near); }
  c = mix(c, gc, lgCov(gd, min(px, 1.5))); c = mix(c, vec3(0.64, 0.60, 0.53), lgBand(gd, 0.0, 0.45, px));
  // the drives, and the car parks' own ground up to the walls: asphalt inside a pale kerb
  vec3 road = vec3(0.150, 0.168, 0.193) * (0.95 + 0.12 * n2); c = mix(c, road, lgCov(e, px)); c = mix(c, vec3(0.66, 0.625, 0.555), lgBand(e, 0.0, 0.42, px) * step(0.35, b));
  c = mix(c, vec3(0.60, 0.57, 0.50), lgBand(w, 0.2, 1.7, px));   // (the coping round water)
  c *= mix(0.74, 1.0, smoothstep(0.0, 2.6, b));   // (the foot of a wall)
  // by night: as dark as the ground was, warm light spilled round the buildings and along the drives
  float ro = lgCov(e, px); vec3 dk = c * mix(vec3(0.115, 0.118, 0.185), vec3(0.40, 0.42, 0.61), ro); c = mix(c, dk, nt);
  if (nt > 0.0) { vec2 li = floor(p / 26.0); vec2 lh = lgH(li + 3.0).xy; vec2 lp = p - (li + 0.3 + 0.4 * lh) * 26.0; float pool = exp(-dot(lp, lp) / 34.0) * exp(-max(e - 1.0, 0.0) / 3.0) * step(0.8, b);   // (pools of lamplight, only where a drive runs)
    totalEmissiveRadiance += nt * vec3(1.0, 0.50, 0.17) * ((0.120 * exp(-b / 6.0) + 0.040 * exp(-max(e, 0.0) / 4.0)) * (0.55 + 0.9 * smoothstep(0.3, 0.7, n2)) * (1.0 - 0.6 * ro) + 0.24 * pool + 0.007); }
  float a = (1.0 - lgCov(b - 0.25, min(px, 0.5))) * (1.0 - lgCov(w - 0.25, min(px, 0.5))) * (1.0 - smoothstep(26.0, 46.0, vG.z)) * uLgK * (1.0 - 0.5 * smoothstep(0.004, 0.03, vG.w));   // (a place that has risen, picked: half its own colour, as its ground shows it)
  { vec2 q = min(p, uLgS - p); a *= smoothstep(4.0, 62.0, min(q.x, q.y) - 26.0 * n1); }   // (where the places end the city's plain ground goes on: no hard line)
  diffuseColor = vec4(c, a); if (a < 0.004) discard; }`); };
    const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, mat); mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true; mesh.renderOrder = .4; mesh.frustumCulled = false;

    // the shrubs: a low dome of three rings; an agave is the same one with every other leaf drawn out; a stone the same one, grey
    const NR = 5, pos = [], leaf = [], idx = []; for (let k = 0; k < NR * 2; k++) { const a = (k % NR) * 2 * Math.PI / NR + (k < NR ? 0 : Math.PI / NR), r = k < NR ? .86 : .80, y = k < NR ? -.05 : .62; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); leaf.push(k < NR ? 0 : 1); } pos.push(0, 1, 0); leaf.push(2);
    for (let k = 0; k < NR; k++) { const n = (k + 1) % NR; idx.push(k, NR + k, n, n, NR + k, NR + n, NR + k, NR * 2, NR + n); }
    const CAP = 600, sg = new THREE.InstancedBufferGeometry(), data = new Float32Array(CAP * NB), ib = new THREE.InstancedInterleavedBuffer(data, NB); ib.setUsage(THREE.DynamicDrawUsage); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); sg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos), 3)); sg.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(leaf), 1)); sg.setIndex(idx); sg.setAttribute('aS', new THREE.InterleavedBufferAttribute(ib, 4, 0)); sg.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 4, 4)); sg.instanceCount = 0;
    const uFar = { value: REACH }, smat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: .95 }); smat.defines = Object.assign({}, smat.defines, { PAINT_FOLIAGE: 1 }); smat.customProgramCacheKey = () => 'm3d-lvshrub';
    smat.onBeforeCompile = s => { Object.assign(s.uniforms, st, { uLgFar: uFar });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aLeaf; attribute vec4 aS; attribute vec4 aT; varying vec4 vLg; ${PLACE} uniform vec3 uStCam; uniform float uStK; uniform float uLgFar;`).replace('#include <beginnormal_vertex>', `
  float lgA = step(0.5, aT.z) * step(aT.z, 1.5), lgC = cos(aT.x), lgSn = sin(aT.x); vec3 lgP = position; if (lgA > 0.5) { lgP *= aLeaf > 1.5 ? vec3(1.0, 0.42, 1.0) : aLeaf > 0.5 ? vec3(1.45, 1.35, 1.45) : vec3(0.62, 1.0, 0.62); } else lgP *= 1.0 + 0.16 * sin(aT.x * 7.0 + position.x * 9.0);
  vec3 objectNormal = normalize(vec3(lgP.x, lgP.y * 1.2 + 0.25, lgP.z)); objectNormal.xz = mat2(lgC, lgSn, -lgSn, lgC) * objectNormal.xz;`).replace('#include <begin_vertex>', `
  float lgD = distance(aS.xyz, uStCam), lgG = uStK * (1.0 - smoothstep(uLgFar * 0.72, uLgFar, lgD)) * aS.w; lgP.xz = mat2(lgC, lgSn, -lgSn, lgC) * lgP.xz; vec3 transformed = aS.xyz + lgP * lgG * vec3(1.0, aT.z > 1.5 ? 0.6 : 1.05, 1.0); transformed.y += ${LIFT('aT.w')}; vLg = vec4(lgP.y, aT.y, aT.z, aLeaf);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLg;').replace('#include <color_fragment>', `#include <color_fragment>
{ float t = vLg.y; vec3 c = vLg.z > 1.5 ? mix(vec3(0.42, 0.33, 0.25), vec3(0.50, 0.44, 0.37), t) : vLg.z > 0.5 ? mix(vec3(0.20, 0.30, 0.20), vec3(0.32, 0.38, 0.22), t) : t < 0.42 ? vec3(0.13, 0.215, 0.055) : t < 0.74 ? vec3(0.215, 0.265, 0.105) : t < 0.86 ? vec3(0.56, 0.12, 0.25) : vec3(0.56, 0.41, 0.09);
  c *= mix(0.42, 1.08, smoothstep(-0.05, 0.75, vLg.x)); diffuseColor.rgb = c * mix(vec3(1.0), vec3(0.24, 0.27, 0.42), m3dS.x); }`); };
    const smesh = new THREE.Mesh(sg, smat); smesh.frustumCulled = false; smesh.matrixAutoUpdate = false; smesh.visible = false; smesh.receiveShadow = true;
    // set: what has been planned; fill: the shrubs near the camera, those of the squares given that seen(a square's shrubs, where one starts) says are in the picture, the nearest first (list: [[a square's shrubs], ...])
    function set(net) { uAt.value.set(net.B[0], net.B[1]); const q = net.sheet(); geo.dispose(); geo.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); const n = new Float32Array(q.pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; geo.setAttribute('normal', new THREE.BufferAttribute(n, 3)); geo.setAttribute('aG', new THREE.BufferAttribute(q.aG, 3)); geo.setIndex(new THREE.BufferAttribute(q.idx, 1)); geo.computeBoundingSphere(); mesh.frustumCulled = true; }
    function fill(list, cam, seen) { const l = []; let far = REACH; for (const a of list) for (let i = 0; i < a.length; i += NB) { const d = Math.hypot(a[i] - cam.x, a[i + 1] - cam.y, a[i + 2] - cam.z); if (d < REACH + .5 && seen(a, i)) l.push([d, a, i]); } if (l.length > CAP) { l.sort((a, b) => a[0] - b[0]); far = l[CAP - 1][0] - .5; l.length = CAP; }
      l.forEach(([, a, i], k) => { for (let e = 0; e < NB; e++) data[k * NB + e] = a[i + e]; }); ib.needsUpdate = true; sg.instanceCount = l.length; uFar.value = Math.max(1, far); return l.length; }
    return { mesh, shrubs: smesh, bake, set, fill, map: uMap, size: uSize, at: uAt, show(on, near, away) { uK.value = away; mesh.visible = on && away > 0; smesh.visible = on && near && sg.instanceCount > 0; }, uK, dispose() { for (const m of [mesh, smesh]) m.removeFromParent(); geo.dispose(); sg.dispose(); mat.dispose(); smat.dispose(); if (target) target.dispose(); if (kept) kept.dispose(); if (pic) pic.dispose(); target = kept = null; uMap.value = null; } };
  }

  M3D.lvGround = { make, gl, read, REACH };
})();
