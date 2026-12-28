// More 3D landmarks for the 3D map (beta): San Francisco. Each entry is pushed onto window.M3D.extra and taken up by js/map3d/models.js.
(() => {
  const X = window.M3D.extra = window.M3D.extra || [];
  // Each landmark at its true size close in (js/map3d.js lmTrue): the factor that takes a model as built (its real size times its ex) to its
  // real plan, its heights then drawn as the real buildings' are; [plan, heights] where a model is not its real size times ex. A model of
  // this file or icons-away.js left out of the list is built to its real size, checked against the real dimensions: 1 / ex. The real sizes:
  // the first 13 are js/map3d/models.js's own models (their ex is in its list PLACED). A round one (a dome, a wheel, a sphere) would turn into
  // an egg if its heights alone were drawn HX times (js/map3d/land.js, 1.25; ?m3d-tall): it keeps its shape, drawn as a whole sqrt(HX) times its
  // true size (RD). A pair's heights were set for HX 2.5 (2.5 / ex): HS takes them to HX
  const HX = window.M3D.hx(), RD = Math.sqrt(HX), HS = HX / 2.5;
  window.M3D.lmTrue = Object.assign(window.M3D.lmTrue || {}, {
    pyramid: 1 / 2.5,       // Transamerica Pyramid: 260 m to its spire, 53 m at the base
    salesforce: 1 / 2.5,    // Salesforce Tower: 326 m
    coit: 1 / 5.2,          // Coit Tower: 64 m, 11 m across the shaft
    sutro: 1 / 2.6,         // Sutro Tower: 298 m
    ferry: 1 / 3.4,         // Ferry Building: 200 m long, the clock tower 75 m
    alcatraz: [1, 1],       // the island is a block of the map at its own real size: the cell house and lighthouse on it stay as drawn
    ladies: 1 / 6.5,        // Painted Ladies: seven houses 7.6 m wide, about 13 m to the ridge, 53 m in all
    palace: [RD / 5.5, RD / 5.5], // Palace of Fine Arts: the rotunda 49 m, round: its shape kept (the model's colonnades run shorter than the real 300 m arc)
    pier39: [0.93, 0.76 * HS],   // Pier 39: the model is the head of the pier; the real one is 300 m long, its buildings two storeys
    teagarden: [0.6, 0.54 * HS], // Japanese Tea Garden: the model gathers its gate and pagoda (15 m) on 50 m; the real garden is 140 m across
    bison: [0.9, 0.62 * HS],     // Bison Paddock: about 300 m long in life, the model's 82 m paddock drawn four times
    windmill: [RD / 5.5, RD / 5.5], // Dutch Windmill: the tower 23 m, its sails a circle 31 m across: its shape kept
  });
  // where a model stands when landmarks are at their true size (?m3d-scale=true, the default), where that is not where it stands as drawn
  // large: the Palace of Fine Arts as built stands south of the rotunda, over its lagoon; at true size it would stand off its own place, beside
  // the real rotunda's outline (js/map3d/real.js), so it stands on the rotunda (OpenStreetMap); the Ferry Building on the middle of its hall's outline
  window.M3D.lmAt = Object.assign(window.M3D.lmAt || {}, { palace: [-122.44836, 37.80292], ferry: [-122.39347, 37.79551] });
  const SHORE_OLD = /[?&](?:m3d-shore=(?:old|a|b)|m3d-sink=off|m3d-coast=off)(?:&|$)/.test(location.search);   // ?m3d-shore=old (a, b), ?m3d-sink=off, ?m3d-coast=off: the Cliff House's headland as it was too (js/map3d/coast.js)
  const OLD = /[?&]m3d-place=old(?:&|$)/.test(location.search);   // ?m3d-place=old: the Dragon Gate, Cupid's Span, the Castro Theatre and Fort Point where they stood before (beside Grant Avenue, behind the Embarcadero, with its back to Castro Street, on the bridge's approach), to compare; their places since are OpenStreetMap's
  const FIX3 = !/[?&]m3d-sffix3=old(?:&|$)/.test(location.search);   // ?m3d-sffix3=old: the bays of 555 California Street as they were
  const FIX = !/[?&]m3d-sffix=old(?:&|$)/.test(location.search);   // ?m3d-sffix=old: the colours of the Conservatory, 555 California, the Castro Theatre and Mission Dolores, Haight and Ashbury's ground, Chase Center's name on the bands over its screen too, and City Hall's and the Conservatory's lamps as they were
  const SFG = !/[?&]m3d-sfglitch=old(?:&|$)/.test(location.search);   // ?m3d-sfglitch=old: the lamp on 555 California, the buildings that stood into the Conservatory of Flowers and the ground at Haight and Ashbury as they were
  const PB = !/[?&]m3d-parkbits=old(?:&|$)/.test(location.search);   // ?m3d-parkbits=old: no Murphy Windmill, no tanks and no water tower in McLaren Park, no radio station on Twin Peaks, the de Young's roof and courts as they were (the Music Concourse: js/map3d/icons-squares.js)
  const D2R = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t;
  const GLI = !/[?&]m3d-glitch=old(?:&|$)/.test(location.search);   // ?m3d-glitch=old: Saint Mary's shells in flat facets, as they were
  // the colours this file adds: [paper, night]
  const M = {
    sfGold: ['#d6b25c', '#a3833f'], sfDome: ['#c2cbc6', '#56626e'], sfLawn: ['#aac190', '#3d5142'], sfTurf: ['#90b27b', '#3a5a3e'], sfSeat: ['#5f7a74', '#28383b'],
    sfHedge: ['#8aa877', '#33483a'], sfTree: ['#7d9a6c', '#2e4034'], sfJade: ['#78a891', '#3e5e53'], sfMaroon: ['#9b4b44', '#5c3030'], sfCopper: ['#a28b6b', '#55493a'],
    sfPatina: ['#8db3a0', '#46645a'], sfGranite: ['#955a4c', '#4d2f30'], sfGraniteD: ['#5d3a35', '#2a1d22'], sfRose: ['#5e6c82', '#e2aa6a'], sfWood: ['#b9a385', '#584b3d'], sfSign: ['#f3ecda', '#ffe2a8'],
    dwShingle: ['#a8693f', '#6b4a35'], dwCap: ['#3f7a5c', '#2b5042'], cfGlass: ['#a4d6cd', '#7fa39a'], cfPurple: ['#a67fd0', '#6d5590'], cfPink: ['#f28fa6', '#96566a'],
    sfStucco: ['#e3cfb2', '#5e564b'], sfRock: ['#8e7c6b', '#3d3732'], chRock: ['#8f8a80', '#3b3a3b'], chFoot: ['#55514d', '#26272b'], chScrub: ['#93a06d', '#3b4a38'],
    ttLawn: ['#b3c692', '#40574a'], ttMeadow: ['#cbc893', '#4f5946'], ttPath: ['#f0e6d0', '#7a7362'], ttTile: ['#c9705a', '#7c4a40'],
    sfTile: ['#7e5749', '#523a33'], cfGlassW: ['#dfe7e6', '#93a19d'], sfBrown: ['#74483f', '#3b2828'], sfBrownD: ['#4c302c', '#241a1c'],   // (dull red roof tiles; whitewashed glass; 555 California's dark red-brown granite (polished red carnelian))
    sfR1: ['#d9614f', '#b4473b'], sfR2: ['#e8964f', '#c27639'], sfR3: ['#ecd06a', '#c6ac4e'], sfR4: ['#79b071', '#548c55'], sfR5: ['#5f8fc4', '#40699c'], sfR6: ['#8c6fb3', '#674f8c'],
  };
  const mats = (...names) => Object.fromEntries(names.map(n => [n, M[n]]));
  // a part added to a model: if it cannot be built, what it had put down is taken back and the model stands without it
  const part = (b, name, fn) => { const L = [b.pos, b.nor, b.uv, b.glow, b.mat, b.sh, b.lights, b.stack], n = L.map(l => l.length), M0 = b.M.clone(); try { fn(); } catch (e) { L.forEach((l, i) => { l.length = n[i]; }); b.M.copy(M0); console.warn('3D map, ' + name + ' left out: ' + (e && e.message || e)); } };
  // a gabled roof along x (ridge h above the eaves at y, half-width hw), and one along z
  const gableX = (b, m, x0, x1, y, z, hw, h) => b.loft(m, [[[x0, y, z - hw], [x0, y, z + hw], [x0, y + h, z]], [[x1, y, z - hw], [x1, y, z + hw], [x1, y + h, z]]], { flat: true, cap0: true });
  const gableZ = (b, m, z0, z1, y, x, hw, h) => b.loft(m, [[[x - hw, y, z0], [x + hw, y, z0], [x, y + h, z0]], [[x - hw, y, z1], [x + hw, y, z1], [x, y + h, z1]]], { flat: true, cap0: true });
  // a rounded rectangle (superellipse) in plan, half sizes rx by rz
  const se = (x, y, z, rx, rz, n, e = 4) => Array.from({ length: n }, (_, j) => { const a = j / n * Math.PI * 2 + Math.PI / n, c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); return [x + c * k * rx, y, z + s * k * rz]; });
  // a lathe about any axis from p towards q: prof [[radius, metres along the axis], ...]
  function axial(b, m, p, q, prof, n, o) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(d[0], d[1], d[2]), u = d.map(v => v / L), [s, w] = b.frameOf(d);
    b.loft(m, prof.map(([r, t]) => Array.from({ length: n }, (_, j) => { const a = j / n * Math.PI * 2, c = Math.cos(a) * r, si = Math.sin(a) * r; return [0, 1, 2].map(k => p[k] + u[k] * t + s[k] * c + w[k] * si); })), o || {});
  }
  // a thin sheet through rows of points (both faces), t thick, straight down
  const sheet = (b, m, G, t, o) => b.loft(m, G.map(row => [...row, ...row.slice().reverse().map(p => [p[0], p[1] - t, p[2]])]), Object.assign({ flat: true, cap: false }, o));
  // a round tree crown on a short trunk
  const tree = (b, x, z, r, h, y0 = 0, m = 'sfTree') => b.lathe(m, x, z, [[0.3, y0], [r * 0.8, y0 + h * 0.3], [r, y0 + h * 0.6], [r * 0.6, y0 + h * 0.9], [0, y0 + h]], 6, { cap: false });
  const lawn = (b, m, x, z, rx, rz, n = 14) => b.loft(m, [se(x, -1, z, rx, rz, n, 2.4), se(x, 0.5, z, rx, rz, n, 2.4)]);
  // a flat one-sided panel through a ring of points (a fan from its middle), turned to face n
  const panel = (b, m, pts, n, o) => {
    const c = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length); let d = 0;
    pts.forEach((p, j) => { const q = pts[(j + 1) % pts.length], u = [0, 1, 2].map(k => p[k] - c[k]), v = [0, 1, 2].map(k => q[k] - c[k]); d += (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; });
    const r = d < 0 ? pts.slice().reverse() : pts; b.loft(m, [r, r], o || {});
  };
  // an upright arch outline through (x, z) along (ax, az): straight sides from y0 to y1 and a half circle of radius r on top (y0 = y1: the half circle only)
  const archP = (x, z, ax, az, y0, y1, r, n = 6) => [...(y1 > y0 ? [[x - ax * r, y0, z - az * r], [x + ax * r, y0, z + az * r]] : []), ...Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI, c = Math.cos(a) * r; return [x + ax * c, y1 + Math.sin(a) * r, z + az * c]; })];
  // an upright rectangle centred on (x, y, z), w wide along (ax, az) and h tall
  const vrect = (x, y, z, ax, az, w, h) => [[x - ax * w / 2, y - h / 2, z - az * w / 2], [x + ax * w / 2, y - h / 2, z + az * w / 2], [x + ax * w / 2, y + h / 2, z + az * w / 2], [x - ax * w / 2, y + h / 2, z - az * w / 2]];

  // ---------- four landmarks made again: the Sentinel Building, the de Young and the Academy of Sciences here, the Marriott Marquis in js/map3d/heroes.js ----------
  // ?m3d-lm4=old: all four as they were. What the three here share, and their colours [paper, night]; a name that ends in W is lit by night
  const LM4_OLD = /[?&]m3d-lm4=old(?:&|$)/.test(location.search), clampF = (v, a, c) => Math.min(c, Math.max(a, v)), clampI = clampF;
  const UV4 = [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], L4 = {
    // a flat face of four corners, turned towards out; lit: how strongly it glows by night
    quad: (b, m, p, out, lit) => b.sheet(m, p, UV4, out, 0, lit ? -lit : 0),
    // the way out of the wall from p to q ([x, z]) of a plan listed clockwise as seen on the map (x east, z south): (1, 0) for a wall that runs south
    out: (p, q) => { const x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; },
    // a level floor or roof over a plan of any shape, with holes in it
    floor(b, m, plan, holes, y) { const V = l => l.map(p => new THREE.Vector2(p[0], p[1])), P = plan.concat(...holes), i = b.id(m), u = [0, 0], N = [0, 1, 0], W = P.map(p => b.X([p[0], y, p[1]])); for (const t of THREE.ShapeUtils.triangulateShape(V(plan), holes.map(V))) { let [a, c, d] = t; const A = P[a], C = P[c], D = P[d]; if ((C[1] - A[1]) * (D[0] - A[0]) - (C[0] - A[0]) * (D[1] - A[1]) < 0) [c, d] = [d, c]; b.tri(i, W[a], W[c], W[d], N, N, N, u, u, u, 0); } },
    // the ground round a model that stands at at, turned ry degrees: metres over its own, at (x, z) of its plan, as the model's heights are drawn
    ground(at, ry) { const land = window.M3D.land, hA = window.M3D.groundAt, o = land.proj(at), y0 = hA(o[0], o[1]), c = Math.cos(ry * D2R), s = Math.sin(ry * D2R), U = land.UNIT_M; return (x, z) => (hA(o[0] + (x * c + z * s) / U, o[1] + (z * c - x * s) / U) - y0) * U / HX; },
    // a tall palm: its trunk, a crown of eight bent fronds
    palm(b, x, y, z, h) { b.rod('dyTrunk', [x, y - 1.5, z], [x, y + h, z], 0.5, 0.36, 5, { cap: false, cap0: false }); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + x, c = Math.cos(a), s = Math.sin(a), at = (r, u, w) => [x + c * r - s * w, y + h + u, z + s * r + c * w], m = i & 1 ? 'dyPalm' : 'dyPalmD'; b.loft(m, [[at(0, 0.2, -0.3), at(0, 0.6, 0), at(0, 0.2, 0.3)], [at(2.1, 1.0, -0.75), at(2.1, 1.35, 0), at(2.1, 1.0, 0.75)], [at(4.1, -0.7, -0.12), at(4.1, -0.5, 0), at(4.1, -0.7, 0.12)]], { flat: true, cap: false }); } },
    sentinel: { sfGold: M.sfGold, seCopper: ['#648f82', '#2f5a51'], seTrim: ['#8db5a5', '#55877a'], seDeep: ['#42655b', '#1f3933'], seDome: ['#9cc4b4', '#6aa08e'], seWall: ['#efe7d6', '#8b8676'], seGlass: ['#33434c', '#151f2b'], seLamp: ['#47545a', '#ffc27c'], seRoof: ['#a49d90', '#3b3c42'], seIron: ['#27302f', '#141a1c'] },
    deyoung: { ttPath: M.ttPath, dyDark: ['#65574e', '#352a25'], dyBrown: ['#776960', '#443630'], dyRust: ['#857368', '#4e3e35'], dyGreen: ['#6d7a6e', '#3a453f'], dyEdge: ['#a08a78', '#5a493d'], dyRoof: ['#81756b', '#3d3630'], dyRoofG: ['#7d7a6c', '#393b35'], dyRoofB: ['#897a6d', '#433a32'], dyDot: ['#b59a86', '#5c4a3e'], dyPin: ['#3a2a22', '#e0904a'], dyGlass: ['#35454b', '#ffc684'], dySky: ['#c8d6d4', '#cfae7c'], dyVoid: ['#2a211d', '#1b1614'],
      dyFern: ['#6f9455', '#2c4634'], dyTree: ['#4f8450', '#22402f'], dyTrunk: ['#8b7259', '#40362d'], dyPalm: ['#5f9a4c', '#28483a'], dyPalmD: ['#3f7a45', '#1f3c30'] },
    calacademy: { ttPath: M.ttPath, caLawn: ['#8fa869', '#36503a'], caMeadow: ['#aab27a', '#46583a'], caMoss: ['#749067', '#2b4635'], caLine: ['#8d8a72', '#3b423a'], caFrame: ['#f1efe6', '#8f97a0'], caSolar: ['#2f4a6b', '#182740'], caGlass: ['#7fb0bd', '#4d6a78'], caGlassW: ['#94bcc2', '#ffcf90'], caPort: ['#6d9fb6', '#7d9fb0'], caPortW: ['#86b4c6', '#ffdfa8'], caInside: ['#5d8290', '#33434e'], caStone: ['#d9cdb4', '#68624f'], caStoneL: ['#ece3cf', '#7f7866'] },
  };

  // (the de Young's copper as it is now, by written accounts: umber when it was new, by about 2015 a mulberry violet with hints of turquoise: a dull dark brown with a violet cast, one plate in some few greened)
  if (PB) Object.assign(L4.deyoung, { dyDark: ['#514a4d', '#322b2f'], dyBrown: ['#645c5d', '#3f363a'], dyRust: ['#6d6263', '#483d41'], dyGreen: ['#5f6f6c', '#374644'], dyEdge: ['#7b7072', '#50454a'], dyRoof: ['#676061', '#383236'], dyRoofG: ['#636766', '#363c3c'], dyRoofB: ['#6d6567', '#3c3539'], dyDot: ['#958789', '#53474c'], dyLawn: ['#93a96f', '#2f4636'], dyPale: ['#d8cfbf', '#5a5662'], dyPaleS: ['#aaa090', '#3e3c48'] });

  // ---------- Golden Gate Park and the ocean edge ----------
  X.push({ id: 'windmill', lon: -122.5085, lat: 37.7707, ex: 5.5, ry: 45, label: 'Dutch Windmill', mats: mats('sfLawn', 'sfHedge', 'sfR1', 'sfR3', 'dwShingle', 'dwCap', 'cfPink', 'ttPath'),
    // the Dutch Windmill, 23 m tower and 31 m sails: a tapering eight-sided tower in brown shingles on a pale base, a white balcony round it, a green cap,
    // four white lattice sails turned to the sea, and the tulip garden in rings at its foot
    * build(b) {
      const TAU = Math.PI * 2, oct = (r, y) => b.circ(0, y, 0, r, 8, Math.PI / 8), eight = (m, r0, y0, r1, y1, o) => b.loft(m, [oct(r0, y0), oct(r1, y1)], Object.assign({ flat: true }, o));
      // the garden: a lawn, tulips in two rings of beds, one colour to a bed, four paths between them
      b.loft('sfLawn', [se(0, -3, 0, 16.4, 16.4, 20, 2), se(0, 0.7, 0, 16.4, 16.4, 20, 2)]); b.cyl('ttPath', 0, 0, 0, 9.9, 9.9, 1.0, 16);
      const tulips = ['sfR1', 'sfR3', 'cfPink', 'sfR3', 'sfR1', 'cfPink', 'sfR3', 'cfPink'];
      for (let i = 0; i < 4; i++) for (const [k, r0, r1] of [[0, 10.7, 12.7], [1, 13.4, 15.4]]) {
        const a0 = i * TAU / 4 + 0.15 + 0.785, a1 = a0 + TAU / 4 - 0.3, bed = (m, g, y0, y1, e) => b.loft(m, Array.from({ length: 7 }, (_, j) => { const a = lerp(a0 - e, a1 + e, j / 6), c = Math.cos(a), s = Math.sin(a); return [[r0 - g, y0], [r1 + g, y0], [r1 + g * 0.4, y1], [r0 - g * 0.4, y1]].map(([r, y]) => [c * r, y, s * r]); }), { flat: true, cap0: true });
        bed('sfHedge', 0.3, 0, 1.1, 0.03); bed(tulips[i * 2 + k], 0, 0.9, 1.8, 0);
      }
      // the base: pale plaster, a green door towards the sea, a window on each other side
      yield; eight('stone', 8.5, -20, 8.1, 5.4); eight('stoneShade', 8.8, -20, 8.8, 1.5);
      for (let i = 0; i < 8; i++) b.place(0, 0, 0, i * 45, 1, () => { if (i === 6) { b.box('trim', 0, 1, 7.6, 3.6, 0.8, 3.9); b.box('dwCap', 0, 1, 7.75, 2.5, 0.8, 3.3); } else { b.box('trim', 0, 2.1, 7.6, 2.2, 0.6, 2.5); b.box('dark', 0, 2.4, 7.7, 1.5, 0.7, 1.9, { win: [1, 1], glow: 1.2 }); } });
      // the balcony: a white deck on brackets, posts and a rail
      eight('white', 8.2, 4.4, 9.7, 5.4, { cap0: true }); eight('trim', 9.9, 5.4, 9.9, 5.9);
      for (let i = 0; i < 8; i++) { const p = oct(9.6, 0)[i], q = oct(9.6, 0)[(i + 1) % 8]; b.beam('trim', [p[0], 7.6, p[2]], [q[0], 7.6, q[2]], 0.4, 0.4); b.box('trim', p[0], 5.9, p[2], 0.5, 0.5, 1.9); b.box('trim', (p[0] + q[0]) / 2, 5.9, (p[2] + q[2]) / 2, 0.4, 0.4, 1.7); }
      // the tower: shingles, a white board down each corner, two small windows a side on every other face
      eight('dwShingle', 7.1, 5.8, 4.5, 21, { cap: false });
      for (let i = 0; i < 8; i++) { const p = oct(7.15, 5.8)[i], q = oct(4.55, 21)[i]; b.beam('trim', p, q, 0.55, 0.55, { cap: false, cap0: false }); }
      for (let i = 0; i < 4; i++) b.place(0, 0, 0, i * 90, 1, () => { for (const y of [8.6, 14.4]) { const z = lerp(7.1, 4.5, (y - 5.8) / 15.2) * 0.924; b.box('trim', 0, y, z - 0.35, 1.9, 0.8, 2.8); b.box('dark', 0, y + 0.35, z - 0.2, 1.15, 0.8, 2.1, { win: [1, 1], glow: 1.3 }); } });
      // the cap: a white skirt under a rounded green roof, longer fore and aft
      yield; eight('trim', 5.3, 20.6, 5.5, 21.7, { cap0: true });
      b.loft('dwCap', [[5.7, 5.2, 21.7], [5.5, 4.9, 23.6], [4.7, 3.9, 25.4], [3, 2.2, 26.8], [1, 0.6, 27.3]].map(([rx, rz, y]) => se(0, y, 0, rx, rz, 12, 2.6)));
      b.box('trim', -5.3, 21.6, 0, 0.8, 3.4, 3.4);
      // the sails: a stock right across, on each arm a white frame laced with laths
      yield; const hub = [-7.3, 23.2, 0], F = -7.7; b.rod('dark', [-4.8, 23.2, 0], hub, 0.8, 0.8, 8); b.rod('sfR1', hub, [-8.5, 23.2, 0], 1.25, 0.8, 8);
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, dy = Math.sin(a), dz = Math.cos(a), P = (r, o) => [F, hub[1] + dy * r + dz * o, hub[2] + dz * r - dy * o], O = { cap: false, cap0: false };
        b.beam('dwShingle', [F + 0.3, hub[1], hub[2]], [F + 0.3, ...P(15.7, 0).slice(1)], 0.75, 0.75);
        for (const o of [2.1, 4]) b.beam('trim', P(3.2, o), P(15.5, o), 0.6, 0.5, O); for (let i = 0; i <= 5; i++) b.beam('trim', P(3.5 + i * 2.34, 0), P(3.5 + i * 2.34, 4.2), 0.6, 0.5);
        b.beam('trim', P(3.2, -0.85), P(15.5, -0.85), 0.8, 0.5, O);
      }
      b.light([-8.9, 23.2, 0], 'warm', 1.2); for (const s of [-1, 1]) b.light([-8.6, 5, s * 5], 'warm', 0.8);
    } });

  // The Murphy Windmill in the park's south-west corner (1908, restored 2011), the larger of the two: 29 m to the top of its cap, sails 34.7 m across. The City's outline of it is an eight-sided ring 25 m across, 10 m up, one corner
  // 5 degrees south of east: the gallery on its base. Written sources give the pink concrete of the base, the slates of the tower and the copper of
  // the cap (still brown: it was made new in 2011); the shapes of the three and the sails, set as the Dutch Windmill's are, are from general knowledge of it. It stands in a clearing: no tree of the park between it and the ocean's road, nor south of it, and those behind it stand back (lmBare)
  if (PB) {
    window.M3D.lmTrue.murphywindmill = [RD / 5.5, RD / 5.5];
    { const land = window.M3D.land, o = land.proj([-122.508696, 37.764991]), U = land.UNIT_M; window.M3D.lmBare = Object.assign(window.M3D.lmBare || {}, { murphywindmill: { tops: [[0, 0, 46], [-50, 6, 44], [-100, 6, 40], [-50, 62, 42], [-100, 62, 40], [4, 56, 42], [40, 50, 34]].map(([e, z, r]) => [o[0] + e / U, o[1] + z / U, r / U]), way: [], boxes: [] } }); }   // (metres east and south of it, and across)
    X.push({ id: 'murphywindmill', lon: -122.508696, lat: 37.764991, ex: 5.5, ry: 20, label: 'Murphy Windmill', mats: { muWall: ['#d3b2ad', '#6b5a66'], muWallD: ['#b1918e', '#51434f'], muShingle: ['#737a83', '#3f4452'], muShingleD: ['#646b75', '#353a48'], muCopper: ['#75503f', '#48342d'], muCopperD: ['#5b3f33', '#37292a'], muTrim: ['#f4ecdc', '#8b8790'], muSpar: ['#57402f', '#2e2520'], muPath: ['#d9ccb2', '#4d4857'] },
      * build(b) {
        const PH = 25 * D2R, oct = (r, y) => b.circ(0, y, 0, r, 8, PH), eight = (m, r0, y0, r1, y1, o) => b.loft(m, [oct(r0, y0), oct(r1, y1)], Object.assign({ flat: true }, o)), TW = [[7.6, 9.4], [5.2, 23.6]], rAt = y => lerp(TW[0][0], TW[1][0], (y - TW[0][1]) / (TW[1][1] - TW[0][1])), HUB = 26.2, F = -8.9, R = 17.35;
        const sail = (k, fn) => { const a = Math.PI / 4 + k * Math.PI / 2, dy = Math.sin(a), dz = Math.cos(a); fn((r, o, d = 0) => [F + d, HUB + dy * r + dz * o, dz * r - dy * o]); }, cap = n => b.loft('muCopper', [[6.0, 5.7, 24.2], [6.1, 5.7, 25.4], [5.4, 5.0, 27.4], [3.7, 3.3, 28.9], [1.3, 1.1, 29.5], [0.25, 0.2, 30.1]].map(([rx, rz, y]) => se(0, y, 0, rx, rz, n, 2.3)));
        // ---- from afar: the base, the tower, the cap, four plain sails (js/map3d.js, lmSmall: these vertices alone under so many pixels) ----
        eight('muWall', 11.4, -20, 12.4, 10); eight('muShingle', TW[0][0], 10, TW[1][0], 24.2, { cap: false }); cap(8);
        for (let k = 0; k < 4; k++) sail(k, P => { for (const e of [0, 0.5]) b.sheet('muTrim', [P(3, 0, e), P(R, 0, e), P(R, 3.4, e), P(3, 3.4, e)], UV4, [e ? 400 : -400, 0, 0], 0, 0); });
        const far = b.pos.length / 3;
        // ---- close by ----
        // the base: battered concrete, a plinth, a door towards the city, tall windows; over it the gallery on brackets, its rail
        yield; eight('muWallD', 12.2, -20, 12.0, 1.3); eight('muWall', 11.5, 1.3, 10.9, 8.6); eight('muWallD', 11.2, 7.9, 11.2, 8.5, { cap0: true });
        const face = (i, r, fn) => b.place(0, 0, 0, -(i + 0.5) * 45 - 25 + 90, 1, () => fn(r * Math.cos(Math.PI / 8)));   // (a face of the eight, its way out along z)
        for (let i = 0; i < 8; i++) face(i, 11.2, d => { if (i === 0) { b.box('muTrim', 0, 1.2, d, 4.2, 0.8, 5); b.box('muSpar', 0, 1.2, d + 0.12, 3, 0.8, 4.2); return; } for (const x of [-2.2, 2.2]) { b.box('muTrim', x, 2.6, d, 2.1, 0.7, 4); b.box('dark', x, 2.95, d + 0.1, 1.4, 0.7, 3.2, { win: [1, 2], glow: 1.2 }); } });
        eight('muTrim', 11.3, 8.6, 12.7, 9.5, { cap0: true }); eight('muSpar', 12.8, 9.5, 12.8, 9.9);
        // the tower in slates, a broad skirt at its foot, a board down each corner, windows on four faces in three rows
        yield; eight('muShingleD', 8.5, 9.9, 7.5, 11.2, { cap: false }); for (let i = 0; i < 4; i++) { const y0 = lerp(10.8, 23.8, i / 4), y1 = lerp(10.8, 23.8, (i + 1) / 4); eight(i % 2 ? 'muShingleD' : 'muShingle', rAt(y0), y0, rAt(y1), y1, { cap: false }); }
        for (let i = 0; i < 4; i++) face(i * 2, 1, () => { for (const y of [12.4, 16.6, 20.4]) { const z = rAt(y + 1.2) * Math.cos(Math.PI / 8); b.box('muTrim', 0, y, z - 0.4, 1.9, 0.9, 2.7); b.box('dark', 0, y + 0.35, z - 0.25, 1.2, 0.9, 2, { win: [1, 1], glow: 1.3 }); } });
        // the cap: a pale kerb, a dome of dark copper drawn up to a point, its dormer on the windshaft
        yield; eight('muTrim', 5.7, 23.4, 6.0, 24.3, { cap0: true }); cap(14); b.box('muCopperD', -5.4, 24.4, 0, 2.6, 3.8, 3.6); b.rod('muSpar', [-6.4, HUB, 0], [F, HUB, 0], 0.85, 0.85, 8); b.rod('muCopperD', [F + 0.4, HUB, 0], [F - 0.9, HUB, 0], 1.35, 0.9, 8);
        // the sails: a dark stock on each arm, on it a pale lattice, a narrow leading board
        yield; for (let k = 0; k < 4; k++) sail(k, P => { const O = { cap: false, cap0: false }; b.beam('muSpar', P(0, 0, 0.3), P(R, 0, 0.3), 0.8, 0.8); for (const o of [2.2, 4.2]) b.beam('muTrim', P(3.4, o), P(R - 0.2, o), 0.5, 0.45, O); for (let i = 0; i <= 6; i++) b.beam('muTrim', P(3.6 + i * 2.23, 0), P(3.6 + i * 2.23, 4.4), 0.5, 0.45, O); b.beam('muTrim', P(3.4, -0.9), P(R - 0.2, -0.9), 0.8, 0.45, O); });
        const small = b.pos.length / 3;
        // ---- small parts: the gallery's rail, the corner boards, the tail pole ----
        yield; for (let i = 0; i < 8; i++) { const p = oct(12.4, 0)[i], q = oct(12.4, 0)[(i + 1) % 8], O = { cap: false, cap0: false }; for (const y of [10.7, 11.4]) b.beam('muTrim', [p[0], y, p[2]], [q[0], y, q[2]], 0.22, 0.22, O); for (let j = 0; j < 4; j++) b.box('muTrim', lerp(p[0], q[0], j / 4), 9.9, lerp(p[2], q[2], j / 4), 0.26, 0.26, 1.5); const u = oct(TW[0][0] + 0.05, 9.9)[i], v = oct(TW[1][0] + 0.05, 23.6)[i]; b.beam('muTrim', u, v, 0.42, 0.42, O); b.beam('muWallD', oct(10.9, 6.4)[i], oct(12.4, 8.8)[i], 0.5, 0.5, O); }
        for (const s of [-1, 1]) b.beam('muSpar', [4.6, 24.6, s * 2.6], [11.4, 10.6, s * 0.4], 0.45, 0.45, { cap: false, cap0: false });
        for (let i = 0; i < 10; i++) b.lathe('muPath', Math.cos(i * 0.62) * 14.6, Math.sin(i * 0.62) * 14.6, [[0.5, -0.6], [0.5, 0.5], [0, 0.7]], 5, { cap: false });
        window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { murphywindmill: [small, 90, far, 34] });
        b.light([-9.6, HUB, 0], 'warm', 1); for (const a of [0.6, 2.7, 4.8]) b.light([Math.cos(a) * 13.4, 3.4, Math.sin(a) * 13.4], 'warm', 0.8);
      } });

    { const L = X[X.length - 1], build = L.build; L.build = function* (b) { try { yield* build(b); } catch (e) { delete window.M3D.lmBare.murphywindmill; throw e; } }; }   // (one that cannot be built: the park's trees stand there again)

    // ---------- McLaren Park: the blue water tower and the two tanks ----------
    // The tower on its hill over the Excelsior: in the City's outlines a drum 11 m across with a ring 14.5 m across round its head, both 23.1 m up (written sources, which call its blue Tiffany's and give 1956 for it, say 80 feet: 24.4 m to its top); and 750 m south-east of it the two reservoirs, which are no basins but covered steel drums, each 40 m
    // across and 13 m high, side by side on their bench. The ladder, the ribs under the ring, the tanks' pale green and their stairs are from general knowledge of them. At their true size, heights as every building's (HX)
    const ringOf = (b, m, r0, r1, y0, y1, n) => b.loft(m, [b.circ(0, y0, 0, r0, n), b.circ(0, y1, 0, r1, n)], { cap0: true, cap: true });
    X.push({ id: 'mclarentower', lon: -122.424212, lat: 37.723149, ex: 1, ry: 0, label: '', flat: true, lids: [], mats: { mtBlue: ['#8ac2cb', '#3a5c67'], mtBlueD: ['#6fa8b2', '#2b4852'], mtBlueL: ['#9accdb', '#4f7680'], mtBase: ['#c9c0b0', '#4a4756'], mtRail: ['#dfe6ea', '#6c7488'], mtDark: ['#33414e', '#171d29'] },
      * build(b) {
        const H = 23.4 * HX, C = O => Object.assign({ cap: false }, O), drum = n => { b.lathe('mtBlue', 0, 0, [[5.5, -14], [5.5, H - 1.2]], n, C()); b.lathe('mtBlueL', 0, 0, [[5.5, H - 0.6], [3.4, H + 0.75], [0, H + 1.25]], n, C()); };   // (24.4 m to the top of its lid)
        drum(8); ringOf(b, 'mtBlueD', 6.2, 7.25, H - 3.2, H - 0.4, 8); const far = b.pos.length / 3;
        drum(24); b.lathe('mtBase', 0, 0, [[6.3, -14], [6.3, 0.7], [5.4, 1]], 20, C());
        for (const y of [0.25, 0.5, 0.75]) b.lathe('mtBlueD', 0, 0, [[5.5, H * y - 0.25], [5.66, H * y - 0.12], [5.66, H * y + 0.12], [5.5, H * y + 0.25]], 24, C());
        yield; ringOf(b, 'mtBlueD', 5.5, 7.25, H - 4.4, H - 3.3, 24); ringOf(b, 'mtBlueL', 7.25, 7.25, H - 3.3, H - 0.5, 24);   // (the ring round its head)
        const small = b.pos.length / 3;
        for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.beam('mtBlueD', [c * 7.3, H - 3.3, s * 7.3], [c * 7.3, H - 0.5, s * 7.3], 0.24, 0.2, { cap: false, cap0: false }); if (i % 2) continue; b.beam('mtRail', [c * 7.1, H - 0.5, s * 7.1], [c * 7.1, H + 0.9, s * 7.1], 0.12, 0.12, { cap: false, cap0: false }); const e = (i + 2) / 24 * Math.PI * 2; b.beam('mtRail', [c * 7.1, H + 0.9, s * 7.1], [Math.cos(e) * 7.1, H + 0.9, Math.sin(e) * 7.1], 0.14, 0.14, { cap: false, cap0: false }); }
        for (const x of [-0.5, 0.5]) b.beam('mtRail', [x, 0.8, 6], [x, H - 3.4, 6], 0.16, 0.16, { cap: false, cap0: false }); for (let i = 0; i < 16; i++) b.beam('mtRail', [-0.5, lerp(1.6, H - 4, i / 15), 6], [0.5, lerp(1.6, H - 4, i / 15), 6], 0.12, 0.12, { cap: false, cap0: false });
        b.box('mtDark', 5.5, 0.6, 0, 0.5, 1.6, 2.6 * HX); b.cyl('mtRail', 0.6, H + 1, 0.4, 0.1, 0.06, 3.4, 4); for (const a of [0.8, 2.9, 5]) b.box('mtRail', Math.cos(a) * 6.8, H - 0.2, Math.sin(a) * 6.8, 0.4, 0.4, 2.2, { ry: -a / D2R });
        window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { mclarentower: [small, 46, far, 14] });
        b.light([0.6, H + 4.6, 0.4], 'red', 0.8); b.light([7, 3.4, 0], 'warm', 0.5);
      } });
    X.push({ id: 'mclarentanks', lon: -122.419111, lat: 37.718113, ex: 1, ry: 0, label: '', flat: true, lids: [], mats: { mkWall: ['#b4c0a6', '#46524e'], mkWallD: ['#9cab91', '#3a4644'], mkRoof: ['#c6cdb9', '#4c5752'], mkRoofD: ['#bec6b1', '#475250'], mkRail: ['#e4e6da', '#69707a'], mkPad: ['#b9b3a4', '#403e4a'], mkDark: ['#4c574e', '#1f2729'] },
      * build(b) {
        const H = 12.2 * HX, G = L4.ground([-122.419111, 37.718113], 0), AT = [[-11.9, 20.7], [11.9, -20.7]], C = { cap: false }, drum = (n, x, z) => b.lathe('mkWall', x, z, [[20, -20], [20, H]], n, C);   // (13.0 m to the top of the roof)
        for (const [x, z] of AT) { drum(12, x, z); b.lathe('mkRoof', x, z, [[20.2, H], [0, H + 1]], 12, C); } const far = b.pos.length / 3;
        for (const [x, z] of AT) { drum(40, x, z); for (let i = 0; i < 24; i++) { const P = (v, r) => { const px = x + Math.cos(v) * r, pz = z + Math.sin(v) * r; return [px, G(px, pz) * HX + 0.35, pz]; }, a = i / 24 * Math.PI * 2, e = (i + 1) / 24 * Math.PI * 2; b.sheet('mkPad', [P(a, 23), P(e, 23), P(e, 19.8), P(a, 19.8)], UV4, [0, 400, 0], 0, 0); }   // (a paved walk round each, on the ground as it falls)
          for (let i = 1; i < 5; i++) { yield; b.lathe('mkWallD', x, z, [[20.03, H * i / 5 - 0.16], [20.14, H * i / 5], [20.03, H * i / 5 + 0.16]], 40, C); } b.lathe('mkWallD', x, z, [[20, H - 0.5], [20.5, H - 0.3], [20.5, H + 0.15], [19.6, H + 0.2]], 40, C);
          yield; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, e = (i + 1) / 20 * Math.PI * 2, P = (v, r, y) => [x + Math.cos(v) * r, y, z + Math.sin(v) * r]; b.sheet(i % 2 ? 'mkRoof' : 'mkRoofD', [P(a, 19.9, H + 0.15), P(e, 19.9, H + 0.15), P(e, 1.2, H + 1), P(a, 1.2, H + 1)], UV4, [0, 400, 0], 0, 0); } b.cyl('mkRail', x, H + 0.8, z, 1.5, 1.3, 1.3, 10); }
        const small = b.pos.length / 3;
        // the stair that climbs round each, the rail round its roof, a hatch
        yield* window.M3D.each(AT, 1, ([x, z], q) => { const O = { cap: false, cap0: false }, P = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r], a0 = q ? 2.2 : 5.1, n = 16; for (let i = 0; i < n; i++) { const a = a0 + i * 0.055, e = a + 0.055, y = lerp(0.6, H, i / n), y1 = lerp(0.6, H, (i + 1) / n); b.beam('mkRail', P(a, 20.8, y), P(e, 20.8, y1), 1.3, 0.25, O); b.beam('mkRail', P(a, 21.4, y + 1.3), P(e, 21.4, y1 + 1.3), 0.12, 0.12, O); }
          for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, e = (i + 1) / 28 * Math.PI * 2; b.beam('mkRail', P(a, 19.7, H + 1.4), P(e, 19.7, H + 1.4), 0.13, 0.13, O); b.beam('mkRail', P(a, 19.7, H + 0.1), P(a, 19.7, H + 1.4), 0.13, 0.13, O); } b.box('mkDark', x + 9, H + 0.5, z + 4, 2, 2, 0.7); });
        window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { mclarentanks: [small, 90, far, 26] });
        b.light([0, 5, 0], 'warm', 0.7);
      } });
  }

  X.push({ id: 'conservatory', lon: -122.4603, lat: 37.7725, ex: 4.2, ry: 0, label: 'Conservatory of Flowers', mats: mats('sfLawn', 'sfHedge', 'sfGold', 'sfR3', FIX ? 'cfGlassW' : 'cfGlass', 'cfPurple', 'cfPink', 'ttPath'),
    // the Conservatory of Flowers, 18 m: a white Victorian glasshouse, the great ribbed dome with a smaller one on its lantern, two long vaulted wings, each
    // turning forward into an end pavilion, the porch and its steps, and the lawn with its flower beds falling away in front
    * build(b) {
      if (SFG) window.M3D.lmRows = Object.assign(window.M3D.lmRows || {}, { conservatory: [[-64, -34, 64, 46]] });   // (its whole terrace, in metres from its point: a shed and a house of the City's records stood into its wings, which are drawn wider than their own outline)
      const TAU = Math.PI * 2, Y = 2.2, G = FIX ? 'cfGlassW' : 'cfGlass', L = { lit: 0.08 };
      b.box('stone', 0, -20, -1, 86, 23, 20 + Y); b.box('white', 0, Y - 0.6, -1, 87, 24, 0.6);
      // an arched pane w wide in the wall at z, from the floor to a round head
      const pane = (x, z, w, h) => { b.loft('white', [archP(x, z, 1, 0, Y, Y + h - w / 2, w / 2 + 0.35, 4), archP(x, z + 0.3, 1, 0, Y, Y + h - w / 2, w / 2 + 0.35, 4)], { flat: true }); b.loft(G, [archP(x, z, 1, 0, Y + 0.9, Y + h - w / 2, w / 2 - 0.15, 4), archP(x, z + 0.5, 1, 0, Y + 0.9, Y + h - w / 2, w / 2 - 0.15, 4)], { flat: true, lit: 0.22 }); };
      // the middle: a round wall of tall panes, the great dome with its white ribs, the lantern, the small dome, the gold finial
      b.lathe('white', 0, 0, [[11.6, 0], [11.6, 10]], 24, { cap: false }); for (let i = 0; i < 12; i++) b.place(0, 0, 0, i * 30, 1, () => { if (i) pane(0, 11.35, 4, 7); });
      b.lathe('white', 0, 0, [[12.5, 9.6], [12.9, 10.4], [12.2, 11]], 24);
      const dome = [[11.9, 11], [11.5, 13], [10.2, 15.4], [8, 17.4], [5.8, 18.5]], top = [[5.5, 21.6], [5.1, 23.2], [3.6, 24.9], [1.3, 25.9]], ribs = (pr, n, w) => { for (let i = 0; i < n; i++) { const a = i / n * TAU; b.tube('white', pr.map(([r, y]) => [Math.cos(a) * (r + 0.08), y, Math.sin(a) * (r + 0.08)]), w, 3); } };
      b.lathe(G, 0, 0, dome, 24, L); yield; ribs(dome, 12, 0.36); b.lathe('white', 0, 0, [[10.4, 15], [10.65, 15.5], [10.1, 15.7]], 16, { cap: false });
      b.cyl('white', 0, 18.2, 0, 6.2, 6.2, 0.7, 16); b.cyl(G, 0, 18.9, 0, 5, 5, 2.1, 16, { lit: 0.3, cap: false }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.cyl('white', Math.cos(a) * 5.1, 18.9, Math.sin(a) * 5.1, 0.35, 0.35, 2.1, 4, { cap: false }); }
      b.cyl('white', 0, 20.9, 0, 6, 6, 0.7, 16); b.lathe(G, 0, 0, top, 16, L); ribs(top, 8, 0.26);
      b.lathe('sfGold', 0, 0, [[1.5, 25.8], [0.6, 26.6], [0.9, 27.3], [0.15, 29.4]], 8);
      // a glass vault between two stations, r half wide, its white hoops: along x, or along z
      const vault = (y, r, h, n, P) => { const arc = (t, g) => Array.from({ length: 9 }, (_, j) => { const a = j / 8 * Math.PI; return P(t, Math.cos(a) * (r + g), y + Math.sin(a) * (h + g)); }); b.loft(G, [arc(0, 0), arc(1, 0)], { flat: true, cap0: true, ...L }); for (let i = 0; i <= n; i++) b.tube('white', arc(i / n, 0.05), 0.34, 3); };
      for (const s of [-1, 1]) {
        // a wing: its wall of panes under the vault, a white ridge
        b.box('white', s * 22, 0, 0, 23, 10.6, 8.4); b.box('white', s * 22, 8.2, 0, 23, 11.6, 0.7); for (let i = 0; i < 5; i++) pane(s * (14.6 + i * 4.05), 5.2, 2.7, 5.4);
        vault(8.9, 5.2, 4, 6, (t, u, y) => [s * lerp(10.5, 33.5, t), y, u]); yield; b.box('white', s * 22, 12.7, 0, 23, 0.7, 0.8);
        // the end pavilion, turned to the front: a great round-headed window under its gable vault
        b.box('white', s * 37.6, 0, 1.5, 9.4, 17, 8.8); b.box('white', s * 37.6, 8.6, 1.5, 10.4, 18, 0.7); for (const u of [-2.5, 2.5]) pane(s * 37.6 + u, 9.9, 3, 5.8);
        for (let i = 0; i < 3; i++) b.place(s * 42.2, 0, 1.5 + (i - 1) * 5, s * 90, 1, () => pane(0, 0, 3, 5.8));
        vault(9.3, 4.6, 4.4, 4, (t, u, y) => [s * 37.6 + u, y, lerp(-6.8, 9.8, t)]); b.box('white', s * 37.6, 13.5, 1.5, 0.7, 17, 0.8); b.lathe('sfGold', s * 37.6, 9.8, [[0.5, 14], [0.6, 14.9], [0.1, 16.2]], 6);
      }
      // the porch: a gable over an arched door, broad steps
      b.box('white', 0, 0, 13, 8, 6, 9.2); gableZ(b, 'white', 10.5, 16.8, 9.2, 0, 4.7, 3.4); b.loft('dark', [archP(0, 16, 1, 0, Y, 6.2, 1.7), archP(0, 16.4, 1, 0, Y, 6.2, 1.7)], { flat: true, win: [2, 3], glow: 1.4 }); b.loft('white', [archP(0, 15.9, 1, 0, Y, 6.2, 2.3), archP(0, 16.2, 1, 0, Y, 6.2, 2.3)], { flat: true });
      b.loft(G, [archP(0, 16.8, 1, 0, 10, 10, 1.4), archP(0, 17, 1, 0, 10, 10, 1.4)], { flat: true, lit: 0.3 });
      for (let i = 0; i < 4; i++) b.box('stone', 0, -8, 16.6 + i * 0.9, 9, 2.4, 8 + Y - 0.2 - i * 0.85);
      // the lawn, following the ground down, and on it: a round bed each side planted as one great flower, a long ribbon along the terrace, a hedge at the foot, the path
      const gy = (x, z) => -1.45 - 0.021 * x - 0.08 * (z - 24), lay = (m, ring, h) => b.loft(m, [ring.map(([x, z]) => [x, gy(x, z) - 4, z]), ring.map(([x, z]) => [x, gy(x, z) + h, z])], { flat: true });
      const box = (x0, x1, z0, z1) => [0, 0.25, 0.5, 0.75, 1].map(t => [lerp(x0, x1, t), z0]).concat([1, 0.75, 0.5, 0.25, 0].map(t => [lerp(x0, x1, t), z1])), oval = (x, z, r, q) => se(x, 0, z, r, q, 18, 2).map(p => [p[0], p[2]]);
      lay('ttPath', box(-3.6, 3.6, 19, 41), 0.35);
      for (const s of [-1, 1]) {
        lay('sfLawn', box(s * 4, s * 41, 15, 41), 0.2); yield; lay('sfHedge', box(s * 5, s * 40, 39, 40.4), 1.5);
        lay('cfPink', box(s * 6.5, s * 40, 13.5, 15.4), 1.7); lay('cfPurple', box(s * 6.5, s * 40, 15.4, 17.3), 1.2);
        lay('sfHedge', oval(s * 22, 28.4, 13.6, 9), 0.75); // a great flower laid out in flowers: six petals round a gold heart
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.52, c = Math.cos(a), n = Math.sin(a); lay(i % 2 ? 'cfPink' : 'white', oval(s * 22, 28.4, 1, 1).map((_, k) => { const t = k / 18 * TAU, u = 7.2 + Math.cos(t) * 4.2, v = Math.sin(t) * 2.7; return [s * 22 + c * u - n * v, 28.4 + (n * u + c * v) * 0.66]; }), 1.25); }
        lay('sfR3', oval(s * 22, 28.4, 3.4, 2.3), 1.6);
      }
      // (softly lit from within: larger lamps burnt the whole house out to one white glare, ?m3d-sffix=old)
      const [Q0, Q1, Q2, Q3] = FIX ? [0.9, 0.45, 0.35, 0.5] : [4, 2, 1.4, 1.2]; b.light([0, 15, 0], 'warm', Q0); for (const s of [-1, 1]) { b.light([s * 22, 9, 6], 'warm', Q1); b.light([s * 37.6, 9, 11], 'warm', Q2); } b.light([0, 8, 18], 'warm', Q3);
    } });

  X.push({ id: 'cliffhouse', lon: -122.5138, lat: 37.7784, ex: 3.4, ry: 0, label: 'Cliff House & Sutro Baths', mats: SHORE_OLD ? mats('sfRock', 'sfR3') : mats('sfRock', 'sfR3', 'chRock', 'chFoot', 'chScrub'), core: 92,   // (core: the house and its rock; the baths lie beyond, at the water, and clear no trees inland)
    // the Cliff House and the Sutro Baths: the low white 1909 house along the edge of its rock, two storeys of tall windows to the sea (west, -x), the glass Sutro wing at
    // its north end, the terrace below with the Giant Camera, the flooded ruins of the baths at the foot of the slope to the north (Seal Rocks are the map's own, js/map3d/coast.js)
    // (the ground here climbs to the east, from 30 below the model's own ground at the shore to 14 above it behind the house; the water is at -68)
    * build(b) {
      const wl = window.M3D.land.proj([-122.5138, 37.7784]), LK = window.M3D.land.lower ? window.M3D.land.lower(wl[0], wl[1]) : 1, SY = y => LK === 1 ? y : y > -68 ? y * LK : y + 68 - 68 * LK;   // (SY: a height between the model's ground and the water, or under it, where the ground now stands lower over the sea, js/map3d/land.js WATER)
      const rough = (m, pts, rows, amp = 1) => b.loft(m, rows.map((row, i) => pts.map(([x, z], j) => { const [px, pz] = row.at(x, z); return [px + Math.sin(j * 2.3 + i * 1.7) * 1.4 * amp, row.y + (i && i < rows.length - 1 ? Math.sin(j * 1.7 + i) * 2 * amp : 0), pz + Math.cos(j * 2.9 + i) * 1.4 * amp]; })), { flat: true });
      if (SHORE_OLD) {
      // the headland, as it was: one face of bare rock from the terrace out to the map's own cliff edge and down it to the beach; each point is [its place under the terrace, its place at the edge, the edge's height]
      const crag = [[-33, -46, -79.0, -56, -27], [-35.0, -41.0, -78.7, -47.5, -25.0], [-37, -36, -90.4, -39, -23], [-37.5, -30.0, -89.0, -31.5, -22.0], [-38, -24, -85.2, -24, -21], [-37.0, -17.0, -91.9, -17.0, -21.0], [-36, -10, -89.0, -10, -21], [-36.5, -4.0, -80.7, -1.5, -20.0], [-37, 2, -84.4, 7, -19], [-37.0, 7.5, -77.5, 14.5, -18.0], [-37, 13, -68.2, 22, -17], [-35.0, 18.5, -69.4, 29.0, -16.0], [-33, 24, -61.0, 36, -15], [-28.0, 28.0, -46.7, 39.0, -16.0], [-23, 32, -44.4, 42, -17], [-17.5, 33.0, -32.0, 42.0, -18.0], [-12, 34, -22, 42, -19], [0, 31, -4, 38, -18], [12, 20, 12, 20, -18], [12, -30, 12, -30, -18], [0, -52, 0, -52, -18], [-20, -52, -32, -58, -24]];
      b.loft('sfRock', [[1.2, SY(-78)], [1.14, SY(-58)], [1.16, SY(LK === 1 ? -47 : -64)], [1.04, SY(-43)], [1, 0], [0.6, 0], [0, -7.4]].map(([k, y], i) => crag.map(([x, z, u, v, e], j) => [x + (u - x) * k + Math.sin(j * 2.3 + i * 1.7) * (i && i < 6 ? 2.2 : 1), (y || lerp(-5.5, LK === 1 ? e + 1.5 : Math.min(SY(e), -13) + 1.5, k)) + (i && i < 6 ? Math.sin(j * 1.7 + i) * 2 : 0), z + (v - z) * k + Math.cos(j * 2.9 + i) * 1.3])), { flat: true });
      } else {
      // the headland: a broken bluff from the terrace out to the map's own cliff edge and down it to the sea; each point is [its place under the terrace, its place at the edge, the edge's height]
      const crag = [[-33, -46, -79.0, -56, -27], [-35.0, -41.0, -78.7, -47.5, -25.0], [-37, -36, -90.4, -39, -23], [-37.5, -30.0, -89.0, -31.5, -22.0], [-38, -24, -85.2, -24, -21], [-37.0, -17.0, -91.9, -17.0, -21.0], [-36, -10, -89.0, -10, -21], [-36.5, -4.0, -80.7, -1.5, -20.0], [-37, 2, -84.4, 7, -19], [-37.0, 7.5, -77.5, 14.5, -18.0], [-37, 13, -70.2, 24, -17], [-35.0, 18.5, -70.4, 33.0, -16.0], [-33, 24, -62.0, 42, -15], [-28.0, 28.0, -48.7, 47.0, -16.0], [-23, 32, -44.4, 49, -17], [-17.5, 33.0, -31.0, 49.0, -18.0], [-12, 34, -20, 48, -19], [0, 31, -3, 43, -18], [12, 20, 12, 20, -18], [12, -30, 12, -30, -18], [0, -52, 0, -52, -18], [-20, -52, -32, -58, -24]];
      // (twice the points: buttresses and gullies down the face, ledges across it, the foot dark where the sea wets it, scrub on the lip)
      const nz = (j, s) => { const h = Math.sin(j * 12.9898 + s * 78.233) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; }, rim2 = []; crag.forEach((p, j) => { const q = crag[(j + 1) % crag.length]; rim2.push(p, p.map((c, m) => (c + q[m]) / 2)); });
      const ringAt = (k, y, i) => rim2.map(([x, z, u, v, e], j) => { const wall = j < 36, gl = wall ? (nz(j, 1) * 0.09 - (nz(j, 2) > 0.45 ? 0.10 : 0)) * (i > 0 ? 1 : 0) * Math.min(1, Math.max(0, (k - 0.7) * 5)) : 0, K = k + gl, jt = LK !== 1 && (!i || i > 11) ? 0.2 : 1, ex = wall ? nz(j, 3 + i) * 2.4 * jt : 0; return [x + (u - x) * K + ex, y == null ? lerp(-5.5, LK === 1 ? e + 1.5 : Math.min(SY(e), -13) + 1.5, k) + (wall ? nz(j, 9 + i) * 1.6 * k * jt : 0) : y + (wall ? nz(j, 20 + i) * 3.2 * jt : 0), z + (v - z) * K + (wall ? nz(j, 40 + i) * 2 * jt : 0)]; });   // (jt: where its top lies flatter over the sea, the scrub's own rings shaken less: a fold in it showed as a dark slit)
      const bluff = [[1.24, -78], [1.20, -67], [1.13, -60], [1.14, -52], [1.07, -47], [1.08, -39], [1.02, -33], [1.0, null], [0.9, null]].map(([k, y], i) => ringAt(k, y == null ? y : SY(y), i + 1));
      b.loft('chFoot', bluff.slice(0, 3), { flat: true }); b.loft('chRock', bluff.slice(2), { flat: true }); yield; b.loft('chScrub', [bluff[8], ringAt(0.72, null, 12), ringAt(0.5, null, 13), ringAt(0, -7.4, 0)], { flat: true });
      for (const [x, z, r, h] of [[-104, -20, 6, 13], [-99, 2, 4.5, 9], [-88, 26, 5, 11], [-76, 46, 4, 8], [-109, -33, 4, 8]]) b.loft('chFoot', [[1, SY(-72)], [0.85, SY(-68) + h * 0.45], [0.45, SY(-68) + h * 0.85], [0.1, SY(-68) + h]].map(([k, y], i) => Array.from({ length: 7 }, (_, j) => [x + Math.cos(j * 0.898) * r * k * (1 + 0.25 * nz(j + x, i)), y, z + Math.sin(j * 0.898) * r * k * (1 + 0.25 * nz(j + z, i))])), { flat: true });   // (boulders off its foot)
      }
      b.box('concreteLight', -21, -12, -14, 18, 58, 5.4); for (const [x, z, w, d] of [[-29.6, -14, 0.7, 58], [-21, -42.7, 18, 0.7], [-21, 14.7, 18, 0.7]]) { b.box('white', x, -4.9, z, w, d, 0.6); }
      for (let i = 0; i <= 10; i++) b.box('white', -29.6, -6.6, -42.4 + i * 5.7, 0.7, 0.7, 2);
      // the house: two storeys, tall windows between flat piers, a band at the floor, a deep cornice, a set-back top storey, the flag
      b.box('white', -2, -20, -2, 24, 36, 28.5); b.box('stone', -2, 8.5, -2, 27, 39, 1.2); b.box('white', -2, 9.7, -2, 25, 37, 1.3); b.box('concreteLight', -2, 11, -2, 23.6, 35.6, 0.3);
      b.box('white', 0, 11, -2, 13, 22, 3.4); b.box('stone', 0, 14.4, -2, 14.6, 23.6, 0.8); for (let i = 0; i < 5; i++) b.box('dark', -6.4, 11.8, -10.4 + i * 4.2, 0.5, 2.8, 2, { win: [2, 1], glow: 1.2 });
      const face = (x, z, ry, n, w, fn) => b.place(x, 0, z, ry, 1, () => { for (let i = 0; i < n; i++) fn((i - (n - 1) / 2) * w, i); });
      const bays = (x, z, ry, n, w) => { face(x, z, ry, n, w, u => { b.box('glassDark', u, -5, 0.1, w - 1.9, 0.5, 5.2, { win: [2, 2], glow: 1.3 }); b.box('glassDark', u, 2, 0.1, w - 1.9, 0.5, 5.2, { win: [2, 2], glow: 1.3 }); }); face(x, z, ry, n + 1, w, u => b.box('white', u, -8, 0.4, 1.3, 1.1, 16.6)); b.place(x, 0, z, ry, 1, () => b.box('stone', 0, 0.6, 0.5, n * w + 1.4, 1.5, 0.9)); };
      bays(-14, -2, -90, 7, 4.95); bays(-2, 16, 0, 4, 5.6); bays(10, -2, 90, 7, 4.95);
      yield; b.rod('metal', [4, 15, 4], [4, 26, 4], 0.35, 0.25, 5); b.box('red', 4, 22.4, 6.6, 0.3, 5, 3.2);
      // the Sutro wing: a tall room of glass in a white frame under a broad flat roof
      b.box('concreteLight', -4, -20, -32, 23, 24, 14.4); b.box('glass', -4, -5.6, -32, 21.6, 22.6, 12.4, { win: [5, 3], glow: 1.4 });
      for (const y of [-5.8, 0.4]) b.box('white', -4, y, -32, 22.6, 23.6, 0.8); b.box('white', -5, 6.8, -32, 27, 26.6, 1.4);
      for (let i = 0; i < 5; i++) b.box('white', -15.2, -5.6, -43 + i * 5.5, 0.8, 0.8, 12.4); for (let i = 0; i < 5; i++) b.box('white', -15 + i * 5.5, -5.6, -43.7, 0.8, 0.8, 12.4);
      // the Giant Camera on the terrace: a little yellow camera of a house, its lens to the sea, the pointed hood on top
      b.box('sfR3', -23.5, -12, 21.5, 8, 9, 11.4); b.box('white', -23.5, -0.6, 21.5, 9, 10, 0.8); b.rod('dark', [-27.4, -3.6, 21.5], [-30, -3.6, 21.5], 2.5, 2.1, 12); b.rod('glass', [-29.8, -3.6, 21.5], [-30.2, -3.6, 21.5], 1.5, 1.5, 10);
      b.frustum('dark', -23.5, 0.2, 21.5, 5, 5, 1.8, 1.8, 3.2);
      // the baths: a shelf of rock at the water's edge, three flooded pools in broken concrete walls, the stub of the old engine house
      b.place(-26, 0, -14, 0, 1, () => {
      const yb = SY(-68) + 3; rough(SHORE_OLD ? 'sfRock' : 'chRock', [[-104, -84], [-84, -92], [-62, -90], [-54, -74], [-54, -44], [-62, -24], [-84, -22], [-102, -34], [-108, -58]], [[SY(-82), 1.12], [SY(-70), 1.06], [yb, 1]].map(([y, k]) => ({ y, at: (x, z) => [-80 + (x + 80) * k, -56 + (z + 56) * k] })), 0.7);
      for (const [x, z, w, d] of [[-86, -63, 25, 34], [-66, -63, 9, 34], [-79, -34.5, 37, 14]]) {
        b.box('lagoon', x, yb - 1, z, w, d, 2); for (const s of [-1, 1]) { b.box('concreteLight', x, yb - 1, z + s * (d / 2 + 0.6), w + 3, 1.8, 3.2); b.box('concreteLight', x + s * (w / 2 + 0.6), yb - 1, z, 1.8, d, 3.2); }
      }
      for (const [x, z, w, d, h] of [[-60, -80, 2, 9, 10], [-64, -84.4, 9, 2, 7], [-58, -52, 2, 7, 8], [-58, -40, 2, 5, 5]]) b.box('stoneShade', x, yb, z, w, d, h);
      });
      b.light([-17, 2, -32], 'warm', 1.8); for (const z of [-12, 8]) b.light([-16.5, 2, z], 'warm', 1.5); b.light([-24, 2.6, 21.5], 'warm', 0.9);
    } });

  // ---------- Nob Hill, Civic Center, Japantown ----------
  // (Grace Cathedral here, and the Legion of Honor below, as they were: js/map3d/icons-lm5.js has the newer model of each (M3D.lmOver), and these stand with ?m3d-lm5=old, or where that file or its model fails)
  X.push({ id: 'gracecathedral', lon: -122.413, lat: 37.7919, ex: 3.2, ry: 9, label: 'Grace Cathedral', mats: mats('sfRose'),
    // Grace Cathedral, towers 53 m: a long French Gothic nave and transept, the twin square towers of the east front with the rose window, a slim flèche over the crossing
    build(b) {
      b.box('stone', -4, -20, 0, 80, 16, 46, { win: [14, 1], glow: 0.9 });
      gableX(b, 'roof', -44, 38, 26, 0, 8.6, 9);
      for (const s of [-1, 1]) { b.box('stoneShade', -4, -20, s * 12, 76, 8, 34, { win: [14, 1], glow: 0.7 }); b.box('roof', -4, 14, s * 12, 76, 8.6, 1); }
      b.box('stone', -16, -20, 0, 16, 46, 46, { win: [3, 1], glow: 0.9 });
      gableZ(b, 'roof', -23.5, 23.5, 26, -16, 8.6, 9);
      b.cyl('stone', -44, -20, 0, 8, 8, 46, 8, { flat: true, win: [8, 1], glow: 0.9 }); b.lathe('roof', -44, 0, [[8.6, 26], [0, 34]], 8, { cap: false });
      b.box('roof', -16, 30, 0, 5.5, 5.5, 7); b.frustum('roof', -16, 37, 0, 5, 5, 0.3, 0.3, 30);
      for (const s of [-1, 1]) {
        b.box('stone', 42, -20, s * 10.5, 12, 12, 66);
        b.box('stoneShade', 42, 34, s * 10.5, 12.4, 12.4, 9, { win: [2, 1], glow: 1 });
        b.box('stone', 42, 46, s * 10.5, 12.8, 12.8, 1.5);
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cyl('stone', 42 + dx * 5.6, 47.5, s * 10.5 + dz * 5.6, 0.9, 0.1, 5.5, 4);
      }
      b.box('stone', 42, -20, 0, 10, 9.5, 51); gableX(b, 'stone', 37, 47, 31, 0, 4.8, 6);
      b.rod('sfRose', [46.8, 21, 0], [48, 21, 0], 4, 4, 12, { lit: 1.1 });
      b.light([49, 21, 0], 'warm', 1.4);
    } });

  X.push({ id: 'cityhall', lon: -122.4193, lat: 37.7793, ex: 2.9, ry: 9, label: 'City Hall', mats: mats('sfGold', 'sfDome'),
    // San Francisco City Hall, 94 m: a long Beaux-Arts block with corner pavilions and columned porticos east and west, the colonnaded drum and the tall dome with gilded ribs and lantern
    * build(b) {
      b.box('stone', 0, -20, 0, 80, 118, 43, { win: [16, 4], glow: 0.6 });
      b.box('stoneShade', 0, 23, 0, 70, 108, 2.5);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('stone', sx * 33, -20, sz * 52, 17, 17, 47, { win: [3, 4], glow: 0.6 });
      for (const s of [-1, 1]) {
        b.box('stoneShade', s * 44, -20, 0, 8, 42, 23.5);
        for (let i = 0; i < 6; i++) b.cyl('white', s * 45.5, 3.5, -17.5 + i * 7, 1.3, 1.2, 18, 5);
        b.box('stone', s * 44, 21.5, 0, 7, 42, 3);
        b.loft('stone', [[[s * 40.5, 24.5, -21], [s * 40.5, 24.5, 21], [s * 40.5, 31, 0]], [[s * 47.5, 24.5, -21], [s * 47.5, 24.5, 21], [s * 47.5, 31, 0]]], { flat: true, cap0: true });
      }
      b.cyl('stone', 0, 23, 0, 23, 23, 7, 16);
      b.cyl('stoneShade', 0, 30, 0, 17.5, 17.5, 15, 16, { win: [16, 1], glow: 1 });
      for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; b.cyl('white', Math.cos(a) * 19.5, 30, Math.sin(a) * 19.5, 1, 0.95, 15, 5); }
      b.cyl('stone', 0, 45, 0, 21, 21, 3, 16, { lit: .19 });
      b.cyl('stone', 0, 48, 0, 18.5, 18, 4.5, 16);
      const dome = [[17.2, 52.5], [16.6, 57.5], [14.8, 63], [11.6, 68], [7, 72], [3.7, 73.6]];
      b.lathe('sfDome', 0, 0, dome, 16, { cap: false, litBase: .28, lit: .044 });
      yield; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.tube('sfGold', dome.map(([r, y]) => [Math.cos(a) * (r + 0.3), y, Math.sin(a) * (r + 0.3)]), 0.55, 3); }
      b.cyl('stone', 0, 73.6, 0, 3.8, 3.6, 6.5, 8, { win: [8, 1], glow: 1.2 });
      b.lathe('sfGold', 0, 0, [[4.2, 80.1], [3, 82.5], [1, 84.5], [0.6, 85.5]], 8, { cap: false });
      b.rod('sfGold', [0, 85.3, 0], [0, 94, 0], 0.55, 0.15, 5);
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI * 2; b.light([Math.cos(a) * 24, 50, Math.sin(a) * 24], 'gold', FIX ? 0.55 : 2.2); }   // (small lamps at the dome's foot: large, their glow stood as four white discs before it)
      b.light([0, 80, 0], 'gold', FIX ? 0.9 : 1.6);
      if (SFG) b.light([0, 86, 0], 'gold', -1);   // (a light from afar only, js/map3d.js lightMat: the haze takes the lit dome's own light from across the city. Over the lantern: inside the dome, which from afar is drawn several times its size, the dome's own front hid it)
    } });

  X.push({ id: 'peacepagoda', lon: -122.4300, lat: 37.7852, ex: 4.6, ry: 9, label: 'Peace Pagoda',
    // the Peace Pagoda, Japantown, 30 m: five concrete tiers under wide dark roofs and a bronze spire, on the paved Peace Plaza
    build(b) {
      b.box('concreteLight', 0, -20, 0, 34, 30, 20.6);
      b.box('concreteLight', 0, 0.6, 0, 11, 11, 1.6);
      for (let i = 0; i < 5; i++) {
        const s = 7.4 - i * 0.85, y = 2.2 + i * 4.9;
        b.box('white', 0, y, 0, s, s, 3.2, { win: [2, 1], glow: 0.6 });
        b.frustum('dark', 0, y + 3.2, 0, s + 5.2, s + 5.2, s * 0.7, s * 0.7, 1.7);
      }
      b.cyl('bronze', 0, 26.4, 0, 0.9, 0.7, 1.4, 6);
      b.rod('bronze', [0, 27.8, 0], [0, 33, 0], 0.45, 0.2, 5);
      for (const y of [28.8, 30, 31.2]) b.cyl('bronze', 0, y, 0, 1, 1, 0.35, 6);
      b.light([0, 33.5, 0], 'warm', 0.8);
    } });

  X.push({ id: 'stmarys', lon: -122.4256, lat: 37.7845, ex: 2.6, ry: 9, label: 'Cathedral of Saint Mary', mats: mats('sfRose'),
    // the Cathedral of Saint Mary of the Assumption, 58 m and a 16 m cross: eight white hyperbolic-paraboloid shells whose sections run from a square at the base to a cross at the top, a stained-glass strip up the middle of each face
    * build(b) {
      b.box('concreteLight', 0, -20, 0, 84, 84, 21.5);
      b.box('glass', 0, 1.5, 0, 77, 77, 7, { win: [16, 1], glow: 0.9 });
      const S = 38.5, a = 30, e = 2.6, y0 = 8.5, y1 = 58;
      const base = [], top = [];
      for (let k = 0; k < 4; k++) {
        const c = Math.cos(k * Math.PI / 2), s = Math.sin(k * Math.PI / 2), R = ([x, z]) => [x * c - z * s, z * c + x * s];
        for (const [bp, tp] of [[[S, 0], [a, 0]], [[S, S / 2], [(a + e) / 2, e / 2]], [[S, S], [e, e]], [[S / 2, S], [e / 2, (a + e) / 2]]]) { base.push(R(bp)); top.push(R(tp)); }
      }
      const rings = [0, 0.25, 0.5, 0.72, 0.88, 1].map(t => base.map((p, i) => [lerp(p[0], top[i][0], t), lerp(y0, y1, t), lerp(p[1], top[i][1], t)]));
      const n0 = b.nor.length; b.loft('white', rings, { flat: true });
      // each shell one smooth surface, creased only where two meet (at the corners and the windows): its own normal at each point, not one a facet, which the light drew as squares of cream, white and lilac
      if (GLI) { const P = (j, v, t) => { const i = j & ~1, q = (i + 2) % 16, f = r => r.map(p => lerp(p[i][0], p[q][0], v)).concat(r.map(p => lerp(p[i][1], p[q][1], v))), [bx, tx, bz, tz] = f([base, top]); return b.X([lerp(bx, tx, t), lerp(y0, y1, t), lerp(bz, tz, t)]); }, TS = [0, 0.25, 0.5, 0.72, 0.88, 1], D3 = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
        for (let f = 0; f < 160; f++) { const i = Math.floor(f / 32), j = Math.floor(f / 2) % 16, v0 = (j & 1) / 2, C = [[v0, TS[i]], [v0 + 0.5, TS[i]], [v0 + 0.5, TS[i + 1]], [v0, TS[i + 1]]].map(([v, t]) => { const o = P(j, v, t), a = D3(P(j, v + 0.01, t), P(j, v - 0.01, t)), c = D3(P(j, v, t + 0.01), P(j, v, t - 0.01)), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) || 1; return [o, n.map(q => q / l)]; });
          for (let e = 0; e < 3; e++) { yield; const k = n0 + f * 9 + e * 3, x = b.pos[k], y = b.pos[k + 1], z = b.pos[k + 2]; let m = null, bd = Infinity; for (const c of C) { const d = Math.hypot(c[0][0] - x, c[0][1] - y, c[0][2] - z); if (d < bd) { bd = d; m = c[1]; } } const g = m[0] * b.nor[k] + m[1] * b.nor[k + 1] + m[2] * b.nor[k + 2] < 0 ? -1 : 1; for (let w = 0; w < 3; w++) b.nor[k + w] = m[w] * g; } } }
      for (let k = 0; k < 4; k++) { const c = Math.round(Math.cos(k * Math.PI / 2)), s = Math.round(Math.sin(k * Math.PI / 2)); b.beam('sfRose', [c * (S + 0.4), y0, s * (S + 0.4)], [c * (a + 0.5), y1 + 0.4, s * (a + 0.5)], 2.4, 0.8, { lit: 0.9 }); }
      b.box('metal', 0, y1, 0, 1.4, 1.4, 16); b.box('metal', 0, y1 + 10, 0, 7, 1.2, 1.2);
    } });

  // ---------- Alamo Square ----------
  // The Painted Ladies, 722 to 710 Steiner Street, at their true size on the drawn slope, and the block they stand on. The lots' widths, the roofs' heights and the
  // corner house's bay and porch are the city's own records (DataSF's parcels acdm-wktn and building footprints ynuv-fyni, public domain, PDDL); the colours are by eye.
  // The map draws its streets wider than they are, so the row stands some 3 m further back and 6 m further up the street than in life, clear of the drawn
  // pavements, and the apartments at its end are narrower. The frame: x (e) east by north, 9 degrees, z (s) south up Steiner Street, metres from the old model's
  // point. Two models: the row, which grows as the map zooms out as the landmarks do, its middle (PL) out in the street, so that the circle it keeps clear takes away
  // the two made-up lots its block stood on and no others; and the rest of its block (js/map3d/buildings.js ends short of it), always at its true size, its
  // middle (LAWN) on the lawn across the street, whose circle keeps trees out of the postcard view, as in life. ?m3d-ladies=old: the row as it was (js/map3d/models.js)
  const PL_OLD = /[?&]m3d-ladies=old(?:&|$)/.test(location.search);
  if (!PL_OLD) {
    const EX = 3.5, PL = [-122.43298, 37.776127], PE = -10, PS = 18, LAWN = [-122.433725, 37.776051], LE = -76, LS = 16, MD = window.M3D.models, was = MD.PLACED.findIndex(p => p[0] === 'ladies'), icons = MD.icons, C9 = Math.cos(9 * D2R), S9 = Math.sin(9 * D2R), UV = [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]];
    // js/map3d/models.js keeps the name 'ladies' for its own row: that is taken off its list, this one is built as 'postcard' and handed on as 'ladies', the landmark's name to the rest of the map (its tap, its label)
    if (was >= 0) MD.PLACED.splice(was, 1); MD.icons = (...a) => { const l = icons(...a); for (const ic of l) if (ic.id === 'postcard') ic.id = 'ladies'; return l; };
    window.M3D.lmTrue.ladies = 1 / EX; window.M3D.lmAt.ladies = PL; window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { ladies: true, postcardblock: true });
    window.M3D.lmMid = Object.assign(window.M3D.lmMid || {}, { ladies: [26, -9, 47] });   // (js/map3d.js: just behind the middle of the row's front walls, not the model's point in the street: the row grows from there, over its block and not back through it, and a tap is on the houses)
    Object.assign(M, {
      plSage: ['#b0c0a8', '#4f6a50'], plSageD: ['#98a990', '#3f5640'], plButter: ['#f0e2b4', '#8a7748'], plButterD: ['#e0cf9d', '#73623d'], plLilac: ['#bab1cb', '#5b5474'], plLilacD: ['#a49bb5', '#4a4460'], plCream: ['#f3ecdd', '#827c6e'], plCreamD: ['#ddd2bb', '#6a6455'],
      plPink: ['#e3bcb7', '#82565b'], plPinkD: ['#cfa5a0', '#6a464c'], plBlue: ['#9cb7cd', '#425f85'], plBlueD: ['#849fb5', '#344d6e'], plClay: ['#cda88f', '#72523f'], plClayD: ['#b8937a', '#5d4232'],
      plTrim: ['#fbf6ea', '#868996'], plStep: ['#d3cbbd', '#565867'], plRiser: ['#aba193', '#3f4250'], plNavy: ['#3d566f', '#22344c'], plRust: ['#8b6152', '#5a332c'], plWine: ['#7d434c', '#4a2430'], plPine: ['#48645a', '#253c36'], plTeal: ['#5b8485', '#2c4a50'], plPlum: ['#6b5160', '#3c2c3e'],
      plRoof: ['#a1978e', '#3a3843'], plRoofD: ['#918a86', '#32313c'], plBrick: ['#97827a', '#4b3a3c'], plGlass: ['#4a5c6e', '#1c2738'], plWarm: ['#4a5c6e', '#ffc27c'], plHedge: ['#5d8347', '#28443a'], plYard: ['#93a67c', '#304e40'], plApt: ['#ddcfb6', '#5f5850'], plAptT: ['#f0e6d2', '#777480'], plFlat: ['#b9b2a8', '#43454f'],
      plCar: ['#e9e7e1', '#777b8a'], plCarB: ['#6f8596', '#35465a'], plCarR: ['#8a6a64', '#503238'],
    });
    const ground = (at, PE, PS) => { const land = window.M3D.land, hA = window.M3D.groundAt, o = land.proj(at), y0 = hA(o[0], o[1]), U = land.UNIT_M; return (e, s) => { const x = e - PE, z = s - PS; return (hA(o[0] + (x * C9 + z * S9) / U, o[1] + (z * C9 - x * S9) / U) - y0) * U; }; };
    // the houses from Grove Street (722, the north end) up to Hayes (710): each its own colour, 712 the blue one and 714 the pink as in life, the others by eye: [the lot's width, its porch to the north (-1) or the south, height of the eaves, of the gable's point, wall, darker wall and shingles, ornament, door, roof, a garage under the bay]
    const ROW = [[9.5, -1, 9.7, 15, 'plSage', 'plSageD', 'plPine', 'plWine', 'plRoofD', 0], [7.15, 1, 8.9, 13.3, 'plButter', 'plButterD', 'plRust', 'plRust', 'plRoof', 1], [7.15, 1, 8.9, 13.5, 'plLilac', 'plLilacD', 'plPlum', 'plPlum', 'plRoofD', 0], [7.15, 1, 8.9, 13.3, 'plCream', 'plCreamD', 'plTeal', 'plTeal', 'plRoof', 1],
      [7.15, 1, 8.9, 13.1, 'plPink', 'plPinkD', 'plWine', 'plPlum', 'plRoofD', 0], [7.15, 1, 8.9, 13.2, 'plBlue', 'plBlueD', 'plNavy', 'plNavy', 'plRoof', 1], [7.15, 1, 8.9, 13.4, 'plClay', 'plClayD', 'plRust', 'plPine', 'plRoofD', 0]], FRONT = 12, NORTH = -14;
    // one house. In here x runs along the street, away from the bay towards the porch, y from the ground at its door, z out to the street, 0 the front wall. small: its small parts
    function lady(b, h, n, small) {
      const [lot, m, E, T, wall, deep, orn, door, roof, garage] = h, W = lot - 0.3, hw = W / 2, F = 2.15, D = 17, px = hw - 1.3, bw = W * 0.57, bx = -hw + 0.28, ZG = 1.15;
      const P = (x, y, z) => [x * m, y, z], quad = (mat, pts, out, lit) => b.sheet(mat, pts.map(p => P(...p)), UV, P(...out), 0, lit ? -lit : 0), box = (mat, x, y, z, sx, sz, hh, o) => b.box(mat, x * m, y, z, sx, sz, hh, o), poly = (mat, rings, o) => b.loft(mat, rings.map(r => r.map(p => P(...p))), Object.assign({ flat: true }, o));
      const bay = (y, g) => [[bx - g, y, -0.1], [bx + bw * 0.22 - g * 0.6, y, 1.2 + g], [bx + bw * 0.78 + g * 0.6, y, 1.2 + g], [bx + bw + g, y, -0.1]], tri = (w, y0, y1, z) => [[-w, y0, z], [w, y0, z], [0, y1, z]];
      // a window: a white frame standing out of the wall and its pane; (x, z) its middle, (ax, az) along the wall
      let k = n * 5 + 3; const lamp = () => (k = (k * 7 + 5) % 11) < 6, pane = (x, y, z, ax, az, w, hh, f = 0.17) => {
        const nx = -az, nz = ax, at = (u, v, d) => [x + ax * u + nx * d, y + v, z + az * u + nz * d], ring = d => [at(-w / 2 - f, -f, d), at(w / 2 + f, -f, d), at(w / 2 + f, hh + f * 1.5, d), at(-w / 2 - f, hh + f * 1.5, d)], on = lamp();
        if (small) { quad('plTrim', [at(-w / 2, hh * 0.5 - 0.06, 0.22), at(w / 2, hh * 0.5 - 0.06, 0.22), at(w / 2, hh * 0.5 + 0.06, 0.22), at(-w / 2, hh * 0.5 + 0.06, 0.22)], [nx, 0, nz]); return; }
        poly('plTrim', [ring(0), ring(0.14)]); quad(on ? 'plWarm' : 'plGlass', [at(-w / 2, 0, 0.18), at(w / 2, 0, 0.18), at(w / 2, hh, 0.18), at(-w / 2, hh, 0.18)], [nx, 0, nz], on ? 0.42 : 0);
      };
      const y1 = F + 0.8, y2 = 6.1 * E / 8.9, wh = 1.95, bf = bx + bw / 2, sl = Math.hypot(bw * 0.22, 1.3), sx = bw * 0.22 / sl, sz = 1.3 / sl;
      for (const y of [y1, y2]) { for (const s of [-1, 1]) pane(bf + s * bw * 0.135, y, 1.2, 1, 0, bw * 0.18, wh); pane(bx + bw * 0.11, y, 0.55, sx, sz, sl * 0.5, wh); pane(bx + bw * 0.89, y, 0.55, sx, -sz, sl * 0.5, wh); }
      pane(px, y2 + 0.1, 0, 1, 0, 1.05, wh - 0.15); for (const s of [-1, 1]) pane(s * 1.18, E + 0.85, ZG, 1, 0, 0.5, 0.85, 0.14);
      if (!small) for (const y of [y1, y2]) for (const s of [-1, 1]) { pane(s * hw * 0.5, y, -D, -1, 0, 1.1, 1.7); if (!n) pane(hw, y, -8.5 + s * 4, 0, -1, 1.1, 1.8); }   // (the back; and Grove Street's side of the corner house)
      if (!small) {
        box(wall, 0, -7, -D / 2, W, D, 7 + E); box(deep, 0, -7, -D / 2 + 0.05, W + 0.14, D + 0.2, 7 + F - 0.15);
        // the roof along the house, its broad gable carried out over the bay on a deep white cornice, white boards down both edges, the face in shingles, the point in the ornament's colour
        poly(roof, [tri(hw + 0.2, E + 0.3, T, -D - 0.2), tri(hw + 0.2, E + 0.3, T, ZG - 0.05)], { cap0: true }); box('plTrim', 0, E - 0.12, 0.55, W + 0.5, 1.9, 0.5, { cap0: true });
        poly(deep, [tri(hw - 0.1, E + 0.35, T - 0.15, ZG - 0.1), tri(hw - 0.1, E + 0.35, T - 0.15, ZG)]); const cut = E + (T - E) * 0.62, cw = (hw - 0.1) * 0.36;
        poly(orn, [tri(cw, cut, T - 0.3, ZG), tri(cw, cut, T - 0.3, ZG + 0.12)]); box('plTrim', 0, cut - 0.2, ZG + 0.05, cw * 2 + 0.5, 0.3, 0.24);
        for (const s of [-1, 1]) b.beam('plTrim', P(s * (hw + 0.28), E + 0.3, ZG + 0.12), P(0, T + 0.1, ZG + 0.12), 0.5, 0.46);
        poly('plTrim', [archP(0, ZG, 1, 0, E + 0.7, E + 1.55, 0.72, 5), archP(0, ZG + 0.14, 1, 0, E + 0.7, E + 1.55, 0.72, 5)]); poly('plWarm', [archP(0, ZG + 0.1, 1, 0, E + 0.85, E + 1.55, 0.52, 5), archP(0, ZG + 0.19, 1, 0, E + 0.85, E + 1.55, 0.52, 5)], { lit: 0.42 });
        if (n % 2 || !n) box('plBrick', hw - 1.1, E, -9, 0.7, 1.1, (T - E) * 0.92);
        // the bay, three sides and two floors: a white sill and head at each, a band of the ornament's colour under each row of windows
        poly(wall, [bay(-7, 0), bay(E, 0)]); poly(deep, [bay(-7, 0.07), bay(F - 0.15, 0.07)], { cap: false });
        for (const [mat, y, hh, g] of [['plTrim', F - 0.2, 0.28, 0.16], ['plTrim', y1 + wh + 0.35, 0.3, 0.2], [orn, y2 - 0.72, 0.4, 0.05], [orn, E - 0.62, 0.42, 0.05]]) poly(mat, [bay(y, g), bay(y + hh, g)], { cap0: true });
        // the porch: a stoop with cheek walls, two posts, a little gable, the door and the lit pane over it
        box(deep, px, -7, 0.75, 2.35, 1.5, 7 + F); for (let i = 0; i < 8; i++) { const y = F * (1 - (i + 1) / 9), z = 1.5 + i * 0.33, l = i === 7 ? -2 : F * (1 - (i + 2) / 9); quad('plStep', [[px - 0.95, y, z], [px + 0.95, y, z], [px + 0.95, y, z + 0.33], [px - 0.95, y, z + 0.33]], [0, 1, 0]); quad('plRiser', [[px - 0.95, y, z + 0.33], [px + 0.95, y, z + 0.33], [px + 0.95, l, z + 0.33], [px - 0.95, l, z + 0.33]], [0, 0, 1]); }
        quad('plRiser', [[px - 0.95, F, 1.5], [px + 0.95, F, 1.5], [px + 0.95, F * 8 / 9, 1.5], [px - 0.95, F * 8 / 9, 1.5]], [0, 0, 1]); quad('plStep', [[px - 1.17, F + 0.02, 0], [px + 1.17, F + 0.02, 0], [px + 1.17, F + 0.02, 1.5], [px - 1.17, F + 0.02, 1.5]], [0, 1, 0]);
        for (const s of [-1, 1]) { const side = x => [[x, -7, 1.4], [x, F + 0.75, 1.4], [x, 0.7, 4.25], [x, -7, 4.25]]; poly(wall, [side(px + s * 1.07 - 0.13), side(px + s * 1.07 + 0.13)], { cap0: true }); b.beam('plTrim', P(px + s * 1.07, F + 0.8, 1.3), P(px + s * 1.07, 0.75, 4.35), 0.36, 0.16); box('plTrim', px + s * 1.0, F, 1.32, 0.24, 0.24, 2.7); }
        box('plTrim', px, F + 2.65, 0.8, 2.6, 1.7, 0.32, { cap0: true }); poly('plTrim', [[[px - 1.3, F + 2.97, 0], [px + 1.3, F + 2.97, 0], [px, F + 3.8, 0]], [[px - 1.3, F + 2.97, 1.65], [px + 1.3, F + 2.97, 1.65], [px, F + 3.8, 1.65]]]);
        box('plTrim', px, F, 0.05, 1.6, 0.2, 2.6); quad(door, [[px - 0.52, F, 0.2], [px + 0.52, F, 0.2], [px + 0.52, F + 1.95, 0.2], [px - 0.52, F + 1.95, 0.2]], [0, 0, 1]); quad('plWarm', [[px - 0.52, F + 2.03, 0.2], [px + 0.52, F + 2.03, 0.2], [px + 0.52, F + 2.42, 0.2], [px - 0.52, F + 2.42, 0.2]], [0, 0, 1], 0.7);
        if (garage) { box('plTrim', bf, -0.6, 1.2, bw * 0.5, 0.36, 2.35); quad(deep, [[bf - bw * 0.21, -0.6, 1.4], [bf + bw * 0.21, -0.6, 1.4], [bf + bw * 0.21, 1.6, 1.4], [bf - bw * 0.21, 1.6, 1.4]], [0, 0, 1]); } else box('plHedge', bf, -1.5, 2.05, bw * 0.8, 1.0, 2.5);
      } else {
        // brackets under the cornice, a ray or five in the gable's point, boards across the shingles, a newel post at the foot of the steps, the porch's painted gable, panels on the door and the garage
        for (let i = 0; i < 9; i++) { const x = lerp(-hw + 0.1, hw - 0.1, i / 8); quad(orn, [[x - 0.12, E - 0.02, 1.53], [x + 0.12, E - 0.02, 1.53], [x + 0.12, E + 0.24, 1.53], [x - 0.12, E + 0.24, 1.53]], [0, 0, 1]); }
        const cy = E + (T - E) * 0.64, R = (T - E) * 0.2; for (let i = 0; i < 5; i++) { const a = (i + 1) / 6 * Math.PI, c = Math.cos(a), q = Math.sin(a), r = R * (0.75 + 0.5 * q); quad('plTrim', [[-q * 0.03, cy + c * 0.03, ZG + 0.16], [q * 0.03, cy - c * 0.03, ZG + 0.16], [c * r + q * 0.07, cy + q * r - c * 0.07, ZG + 0.16], [c * r - q * 0.07, cy + q * r + c * 0.07, ZG + 0.16]], [0, 0, 1]); }
        for (const f of [0.17, 0.29, 0.41, 0.53]) { const y = E + (T - E) * f, w = (hw - 0.3) * (1 - f) - 0.25; for (const s of [-1, 1]) if (w > 1.7) quad(wall, [[s * 1.62, y, ZG + 0.03], [s * w, y, ZG + 0.03], [s * w, y + 0.07, ZG + 0.03], [s * 1.62, y + 0.07, ZG + 0.03]], [0, 0, 1]); }
        for (const s of [-1, 1]) { box('plTrim', px + s * 1.07, -1, 4.3, 0.36, 0.36, 2.15); quad(orn, [[px + s * 1.0 - 0.13, F + 2.2, 1.46], [px + s * 1.0 + 0.13, F + 2.2, 1.46], [px + s * 1.0 + 0.13, F + 2.4, 1.46], [px + s * 1.0 - 0.13, F + 2.4, 1.46]], [0, 0, 1]); }
        b.loft(orn, [[P(px - 0.85, F + 3.08, 1.66), P(px + 0.85, F + 3.08, 1.66), P(px, F + 3.6, 1.66)], [P(px - 0.85, F + 3.08, 1.7), P(px + 0.85, F + 3.08, 1.7), P(px, F + 3.6, 1.7)]], { flat: true });
        for (const y of [0.25, 1.1]) quad('plTrim', [[px - 0.34, F + y, 0.24], [px + 0.34, F + y, 0.24], [px + 0.34, F + y + 0.1, 0.24], [px - 0.34, F + y + 0.1, 0.24]], [0, 0, 1]);
        if (garage) for (const y of [0.45, 1.0]) quad('plTrim', [[bf - bw * 0.21, y, 1.44], [bf + bw * 0.21, y, 1.44], [bf + bw * 0.21, y + 0.08, 1.44], [bf - bw * 0.21, y + 0.08, 1.44]], [0, 0, 1]);
        b.cyl('plTrim', 0, T, ZG + 0.1, 0.12, 0.03, 0.9, 5, { cap: false });
      }
    }
    X.push({ id: 'postcard', lon: PL[0], lat: PL[1], ex: EX, ry: 9, core: 27, label: 'Painted Ladies', mats: mats(...Object.keys(M).filter(k => k.startsWith('pl'))),
      * build(b) {
        const G = ground(PL, PE, PS), at = []; let s = NORTH; ROW.forEach((h, i) => { at.push(s + h[0] / 2); s += h[0]; });
        const run = small => window.M3D.each(ROW, 1, (h, i) => b.place(FRONT - PE, G(FRONT - 3, at[i]) / HX, at[i] - PS, -90, 1, () => { lady(b, h, i, small); if (small && i % 2) b.light([(h[0] / 2 - 1.45) * h[1], 4.4, 1.5], 'warm', 0.3); }));
        // (a speck of no size at 23 m, the height the old model had: the map names a landmark, and draws its small parts, by its height on screen, js/map3d.js)
        b.tri(b.id('plTrim'), ...Array(3).fill(b.X([14 - PE, 23, 0])), ...Array(3).fill([0, 1, 0]), ...Array(3).fill([0, 0]), 0);
        yield* run(false); window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { ladies: b.pos.length / 3 }); yield* run(true);
      } });
    // the rest of the block, plainer: the tall apartments at Hayes Street, the backs and roofs of the houses on Grove and on Hayes, the gardens between them (not beside a row held as large as from afar, ?m3d-scale=big)
    if (!/[?&]m3d-scale=big(?:&|$)/.test(location.search)) X.push({ id: 'postcardblock', lon: LAWN[0], lat: LAWN[1], ex: 1, ry: 9, label: '', flat: true, core: 56, lids: [],
      * build(b) {
        const G = ground(LAWN, LE, LS), PE = LE, PS = LS, P = (e, s, y) => [e - PE, y, s - PS];
        b.box('plYard', 0, -60, 0, 1, 1, 1);   // (a foot far below: the model stands at the height of its own middle, js/map3d/models.js icons)
        const lay = (m, e0, e1, s0, s1, h, n) => b.loft(m, Array.from({ length: n + 1 }, (_, i) => { const s = lerp(s0, s1, i / n), es = [0, 0.25, 0.5, 0.75, 1].map(t => lerp(e0, e1, t)); return [P(e0, s, G(e0, s) - 3), ...es.map(e => P(e, s, G(e, s) + h)), P(e1, s, G(e1, s) - 3)]; }), { flat: true, cap0: true });
        lay('plYard', 8.6, 64, -14, 59.4, 0.35, 14); lay('plStep', 6.4, 8.7, -16.4, 61, 0.35, 14); lay('plStep', 8.7, 49.4, -16.4, -13.9, 0.35, 2); yield; lay('plStep', 8.7, 64, 59.3, 61, 0.35, 2);   // (the gardens; the inner edge of the pavement on three sides)
        // cars at the kerb
        for (const [s, m] of [[-9, 'plCar'], [-2.8, 'plCarB'], [10.5, 'plCar'], [22, 'plCarR'], [28.2, 'plCar'], [46, 'plCarB'], [52.2, 'plCar']]) { const slab = (mat, w0, l0, h0, w1, l1, h1, d = 0) => b.loft(mat, [[w0, l0, h0], [w1, l1, h1]].map(([w, l, h]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => P(1 + u * w, s + d + v * l, G(1, s + v * 2.2) + h * HX))), { flat: true }); slab(m, 0.95, 2.25, 0.25, 0.92, 2.15, 1.0); slab('plGlass', 0.85, 1.4, 1.0, 0.7, 0.95, 1.55, 0.2); slab(m, 0.72, 0.97, 1.55, 0.68, 0.9, 1.62, 0.2); }
        // a house or a block of flats: four walls with their own windows, a cornice, a flat roof inside its edge
        const flats = (e0, e1, s0, s1, h, m, t, rows, ce, cs) => {
          const c = [[e0, s0], [e1, s0], [e1, s1], [e0, s1]], lo = Math.min(...c.map(p => G(...p))), y = lo + h * HX;
          c.forEach((p, i) => { const q = c[(i + 1) % 4], n = i % 2 ? cs : ce, out = [[0, 0, -400], [400, 0, 0], [0, 0, 400], [-400, 0, 0]][i], f = rows * 3 / h; b.sheet(m, [P(...p, lo - 3), P(...q, lo - 3), P(...q, y), P(...p, y)], [[0, -f], [n, -f], [n, rows], [0, rows]], out, 1, 0.8); });
          const me = (e0 + e1) / 2 - PE, ms = (s0 + s1) / 2 - PS; b.box(t, me, y, ms, e1 - e0 + 0.7, s1 - s0 + 0.7, 0.7, { cap0: true }); b.box('plFlat', me, y + 0.7, ms, e1 - e0 - 0.7, s1 - s0 - 0.7, 0.08);
          return y; };
        const top = flats(10.5, 25, 40.4, 58.5, 24, 'plApt', 'plAptT', 8, 4, 5); b.box('plApt', 20 - PE, top, 50 - PS, 5, 4.5, 3.2 * HX);
        for (const [e0, e1, s0, s1, h, m, r] of [[36.4, 42.8, -13, 6.5, 7, 'plCream', 2], [42.9, 49.4, -13, 8.5, 11.6, 'plSageD', 3], [36.4, 43.2, 37.5, 58.5, 13.2, 'plBlueD', 4], [43.3, 50, 38.5, 58.5, 10, 'plCreamD', 3], [50.1, 56.8, 36.5, 58.5, 13.9, 'plPinkD', 4], [56.9, 63.6, 37, 58.5, 12.8, 'plButterD', 4]]) flats(e0, e1, s0, s1, h, m, 'plTrim', r, 2, 5);
        for (const [e, s, r, h] of [[40, 18, 2.6, 7], [46.5, 25, 3, 8.5], [55, 27, 2.8, 7.5], [36.8, 29, 2.2, 6]]) { const y = G(e, s); b.cyl('plBrick', e - PE, y - 1, s - PS, 0.3, 0.2, h * 0.5, 5, { cap: false }); b.lathe('plHedge', e - PE, s - PS, [[r * 0.7, y + h * 0.3], [r, y + h * 0.6], [r * 0.65, y + h * 0.92], [0, y + h]], 8, { cap: false }); }
      } });
  }

  // ---------- Twin Peaks ----------
  // What lies on the hill whose two tops js/map3d/relief.js shapes (M3D.twin): Twin Peaks Boulevard from Clarendon up its hairpins, past the viewpoint and down round both tops, in a figure of eight:
  // the west side of it has the cars, two lanes with a yellow line; the east side has been the walkers' and riders' since 2016, a narrower path with a white one. Then the viewpoint at Christmas
  // Tree Point: a crescent of car park beside the road on its city side, 100 m long and 18 deep, a row of slanting stalls each side of its lane, a paved strip along the outer edge with a low stone wall, telescopes and lamps; the steps up each top, the worn paths over them, and the rim of the reservoir below. The road's line is the City's (js/map3d/garden-worker.js; the
  // ground leaves the streets in a park unpainted), the east side, the car park and the steps from knowledge of the place (the City's line has a wider loop at the viewpoint). True size, on the ground as drawn; the road, 9 m in life, 11. lmBare: what keeps
  // clear of it: tops (houses and trees), way (trees), boxes (the rows of houses). ?m3d-twin=old: none of it
  if (window.M3D.twin) {
    const T = window.M3D.twin;
    const WEST = [[0.05, -2.78], [0.15, -2.53], [0.26, -2.33], [0.53, -2.03], [0.66, -1.95], [0.78, -1.97], [1.07, -2.09], [1.19, -2.04], [1.22, -1.9], [1.14, -1.81], [0.87, -1.72], [0.64, -1.68], [0.39, -1.6], [0.24, -1.6], [0.12, -1.66], [-0.2, -1.96], [-0.3, -2], [-0.4, -1.96], [-0.47, -1.85], [-0.46, -1.74], [-0.33, -1.19], [-0.23, -0.86], [-0.18, -0.65],
      [-0.24, -0.47], [-0.4, -0.36], [-0.54, -0.25], [-0.59, -0.1], [-0.54, 0.06], [-0.46, 0.18], [-0.35, 0.4], [-0.25, 0.6], [-0.29, 0.74], [-0.45, 0.88], [-0.67, 1.03], [-0.78, 1.25], [-0.82, 1.55], [-0.94, 1.87], [-1.22, 2.07], [-1.37, 2.25], [-1.53, 2.71], [-1.55, 2.93], [-1.5, 3.1], [-1.35, 3.25], [-1.2, 3.23], [-1.04, 3.08], [-0.65, 2.44], [-0.57, 2.37], [-0.47, 2.36], [0.09, 2.57], [0.17, 2.6], [0.86, 3.12], [0.95, 3.24], [0.96, 3.36], [0.93, 3.46], [0.8, 3.53], [0.65, 3.55], [0.42, 3.44], [0.03, 3.08], [-0.09, 2.99], [-0.22, 2.95], [-0.31, 2.97], [-0.37, 3.03], [-0.47, 3.25]];
    const EAST = [[-0.17, -0.56], [0.08, -0.53], [0.3, -0.42], [0.43, -0.21], [0.44, 0.04], [0.33, 0.26], [0.15, 0.42], [-0.07, 0.54], [-0.21, 0.64], [-0.14, 0.77], [0, 0.93], [0.11, 1.14], [0.15, 1.4], [0.1, 1.68], [-0.04, 1.93], [-0.3, 2.08], [-0.6, 2.08], [-0.86, 1.95], [-0.95, 1.86]];
    // a line through the points, rounded (Catmull-Rom), a point every step units
    const curve = (P, step) => { const out = [P[0].slice()]; let left = step; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.01)); let px = b[0], pz = b[1];
      for (let q = 1; q <= n; q++) { const t = q / n, f = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t), x = f(0), z = f(1), l = Math.hypot(x - px, z - pz); left -= l; if (left <= 0) { out.push([x, z]); left += step; } px = x; pz = z; } } return out; };
    const at = (x, z, r) => [T.o[0] + x, T.o[1] + z, r];
    // (what the streets put out, js/map3d/street.js: no lamp, tree or parked car of theirs on the car park or these roads)
    const LINES = [WEST, EAST].map(P => curve(P, 0.05)); T.clear = (x, z, r = 0) => { x -= T.o[0]; z -= T.o[1]; if (x < -1.7 || x > 1.4 || z < -2.9 || z > 3.7) return false; if (Math.hypot((x - 0.2) / 0.46, (z + 1) / 0.45) < 1 + r) return true; const q = (0.06 + r) ** 2; return LINES.some(C => C.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < q)); };
    window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { twinpeaks: true });
    window.M3D.lmBare = Object.assign(window.M3D.lmBare || {}, { twinpeaks: {
      tops: [at(0.2, -1.0, 0.5)], boxes: [[-0.2, -1.36, 0.56, -0.56]].map(q => [T.o[0] + q[0], T.o[1] + q[1], T.o[0] + q[2], T.o[1] + q[3]]),
      way: [at(-0.03, -0.05, 0.5), at(0.16, 0.05, 0.36), at(-0.28, 1.36, 0.5), at(-0.22, 1.65, 0.42), at(-0.5, 1.5, 0.36), at(-0.2, 0.66, 0.2), at(-0.35, -1.45, 0.42), at(0.6, -1.5, 0.35), at(-1.0, 2.6, 0.42)].concat(LINES.map(P => P.filter((p, i) => i % 3 === 0).map(p => at(p[0], p[1], 0.11))).flat()) } });
    // (a colour in 12 steps from out of the lamps' light into the middle of it, by night; by day all one: each corner of the car park has its own, so the light falls off smoothly)
    const hex = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), ramp = (name, day, night) => Object.fromEntries(Array.from({ length: 12 }, (_, k) => { const t = k / 11 * (night.length - 1), i = Math.min(night.length - 2, Math.floor(t)), a = hex(night[i]), c = hex(night[i + 1]); return [name + k, [day, '#' + a.map((v, q) => Math.round(v + (c[q] - v) * (t - i)).toString(16).padStart(2, '0')).join('')]]; }));
    Object.assign(M, {
      tpRoad: ['#6d7073', '#23293a'], tpEdge: ['#e9e4d6', '#5d6479'], tpGold: ['#e3ab3c', '#5f5648'], tpWalk: ['#9b958b', '#333a4c'], tpEarth: ['#878050', '#08130f'], tpEarthD: ['#7c764e', '#08120f'], ...ramp('tpLot', '#7b7d7f', ['#2a3042', '#3e3b43', '#5e4e46', '#8f6e4c']), ...ramp('tpPave', '#c9bda6', ['#4a5064', '#63584f', '#86694c', '#b08a5a']), tpTrail: ['#d2b98a', '#454959'], tpWall: ['#d9cdb8', '#565c70'], tpWallD: ['#a3927a', '#3a3f51'],
      ...(PB ? { tpHouse: ['#d8cebb', '#4e5062'], tpHouseD: ['#b0a491', '#3a3d4e'], tpDeck: ['#a39d92', '#343848'], tpMast: ['#9aa2a6', '#3a4252'], tpPane: ['#4a5a66', '#e0a766'] } : null),
      tpStep: ['#c2ab86', '#4b4b57'], tpRise: ['#6f5236', '#25262f'], tpRock: ['#83604f', '#39313a'], tpRockL: ['#a58872', '#4b414a'], tpRim: ['#d8d3c6', '#4f566a'], tpRimD: ['#a39c8c', '#363c4e'], tpPost: ['#4b5557', '#1d222c'], tpLamp: ['#fff0cc', '#ffd08a'], tpSign: ['#2f6d4c', '#1e3a34'],
      tpCarR: ['#c8402f', '#5c2a2c'], tpCarW: ['#f4f1ea', '#83869a'], tpCarB: ['#3d6ea6', '#2a4163'], tpCarK: ['#3b4046', '#1a1d26'], tpCarY: ['#e6b541', '#7a6338'], tpGlass: ['#33424e', '#151c26'], tpSkin: ['#e0ab83', '#5f5058'], tpCoat: ['#d4553d', '#5a2f35'], tpCoat2: ['#2f5f8f', '#22364f'], tpCoat3: ['#efe6d2', '#6b6e7e'],
    });
    X.push({ id: 'twinpeaks', lon: -122.4472, lat: 37.7533, ex: 1, ry: 0, label: '', flat: true, core: 86, lids: [], mats: mats(...Object.keys(M).filter(k => /^tp[A-Z]/.test(k))),
      * build(b) {
        const U = window.M3D.land.UNIT_M, hA = window.M3D.groundAt, UP = [0, 1, 0], Z4 = [[0, 0], [0, 0], [0, 0], [0, 0]], g0 = hA(T.o[0], T.o[1]) * U;
        yield; const G = (x, z) => hA(T.o[0] + x / U, T.o[1] + z / U) * U - g0, m = q => [q[0] * U, q[1] * U];   // the ground as drawn at a point, in metres, over the ground at the middle; the lists above in metres
        yield; const quad = (mat, pts, lit = 0, out = UP) => b.sheet(mat, pts, Z4, out, 0, -lit), dirs = C => C.map((p, i) => { const q = C[Math.min(C.length - 1, i + 1)], r = C[Math.max(0, i - 1)], l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1; return [(q[0] - r[0]) / l, (q[1] - r[1]) / l]; });
        yield; let seed = 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        // four corners in order, each with its own way up, colour and light (n, mat, lit: one for all, or four)
        yield; const none = [0, 0], face = (mat, pts, n, lit = 0) => { const P = pts.map(p => b.X(p)), N = Array.isArray(n[0]) ? n : [n, n, n, n], id = [].concat(mat).map(q => b.id(q)), g = [].concat(lit), at = (a, k) => a[a.length > 1 ? k : 0], [u, v] = [1, 2].map(k => P[k].map((q, e) => q - P[0][e])), c = (u[1] * v[2] - u[2] * v[1]) * N[0][0] + (u[2] * v[0] - u[0] * v[2]) * N[0][1] + (u[0] * v[1] - u[1] * v[0]) * N[0][2];
          for (let [i, j, k] of [[0, 1, 2], [0, 2, 3]]) { if (c < 0) [j, k] = [k, j]; b.tri(id[0], P[i], P[j], P[k], N[i], N[j], N[k], none, none, none, 0); [i, j, k].forEach((q, e) => { b.mat[b.mat.length - 3 + e] = at(id, q); b.glow[b.glow.length - 3 + e] = -at(g, q); }); } };
        yield; b.box('tpEarthD', 0, -330, 0, 1, 1, 1);   // (a foot far below: the model stands at the height of its own middle, js/map3d/models.js icons)
        // a road on the hillside: it leans with the slope across it by most of it, on a bank of earth on the low side; strips: [from, to (metres from the middle), colour, colour of every third piece (or none)]; bank: how far out that may reach (0: none)
        yield; const lay = function* (P, step, hw, strips, bank, lift = 0.9) {
          const C = curve(P, step / U).map(m), D = dirs(C), S = C.map((p, i) => { const [dx, dz] = D[i], q = l => [p[0] - dz * l, p[1] + dx * l], gs = [-1, -0.5, 0, 0.5, 1].map(f => [f * hw, G(...q(f * hw))]), t = 0.85 * (gs[4][1] - gs[0][1]) / (2 * hw), y = Math.max(...gs.map(([l, g]) => g - t * l)) + lift, l = Math.hypot(t, 1); return { q, t, y, n: [dz * t / l, 1 / l, -dx * t / l] }; });
          yield; for (let k = 0; k < 2; k++) { for (let i = 1; i + 1 < S.length; i++) S[i].ys = Math.max(S[i].y, (S[i - 1].y + S[i].y + S[i + 1].y) / 3); S.forEach(s => { s.y = s.ys || s.y; }); }
          for (const s of [-1, 1]) { yield; const L = []; for (const v of S) { if (L.length % 12 === 11) yield; const top = v.y + v.t * s * hw; let l = 0.8; for (; l < bank; l += 0.3) { const p = v.q(s * (hw + l)); if (G(p[0], p[1]) >= top - l * 0.9) break; } L.push(l); } S.forEach((v, i) => { let n = 0, t = 0; for (let q = Math.max(0, i - 2); q <= Math.min(L.length - 1, i + 2); q++) { t += L[q]; n++; } v[s] = t / n; }); }   // (how far out the bank's foot is on each side: a slope of its own down to the hill)
          const at = (s, l, h = 0) => { const p = s.q(l); return [p[0], s.y + s.t * l + h, p[1]]; };
          for (let i = 0; i + 1 < S.length; i++) { if (i % 8 === 0) yield; const a = S[i], c = S[i + 1], n = [a.n, c.n, c.n, a.n];
            for (const [l0, l1, mat, dash] of strips) face(dash && i % 3 === 2 ? dash : mat, [at(a, l0), at(c, l0), at(c, l1), at(a, l1)], n);
            if (bank) for (const s of [-1, 1]) { const foot = v => { const p = v.q(s * (hw + v[s])); return [p[0], Math.min(G(p[0], p[1]) - 0.3, v.y + v.t * s * hw - 0.2), p[1]]; }; const u = [a, c].map((v, k) => { const d = D[i + k], l = Math.hypot(0.3, 1); return [-d[1] * s * 0.3 / l, 1 / l, d[0] * s * 0.3 / l]; }); face(['tpEarthD', 'tpEarthD', 'tpEarth', 'tpEarth'], [at(a, s * hw), at(c, s * hw), foot(c), foot(a)], [u[0], u[1], UP, UP]); } }
          return { C, D, S, at };
        };
        // the City's radio station, just east of the viewpoint's car park: a low building of two parts with a walled yard between them, and the foot of its mast, all three on the City's own outlines, in metres from the middle (east, south). The records have no
        // height for the building (the packed rows say 5.6 m) and 21.6 m for the mast; what they are made of is from general knowledge of the place. Each part stands level on the hill: its floor half way up the ground's fall under it, its foot down to the lowest
        yield; const HOUSES = [[[24.7, -135.1], [37.9, -154.6], [42.5, -151.4], [43.8, -153.2], [45.2, -152.2], [43.9, -150.5], [53.6, -143.8], [39.8, -123.7], [31.1, -129.7], [29.7, -127.6], [25.2, -130.6], [26.6, -132.7]], [[13.1, -154.6], [14, -156.3], [23, -155.7], [23.5, -154.7], [19.2, -146.8], [16.7, -148.4]]], YARD = [[16.3, -148.2], [24.9, -133.8]];
        yield; const station = near => { let floor = 0; HOUSES.forEach((HOUSE, h) => { const hs = HOUSE.map(q => G(q[0], q[1])), lo = Math.min(...hs), hi = Math.max(...hs), y0 = Math.max((lo + hi) / 2 + 0.6, hi - 3.2), y1 = y0 + (h ? 4.4 : 5.6) * HX, sides = HOUSE.map((p, i) => [p, HOUSE[(i + 1) % HOUSE.length]]), n = sides.map(([p, q]) => L4.out(p, q)); if (!h) floor = y0;
            const wall = (m, f0, f1, d = 0, lit = 0, t0 = 0, t1 = 1, only = -1) => sides.forEach(([p, q], i) => { if (only >= 0 && only !== i) return; const at = (t, y) => [lerp(p[0], q[0], t) + n[i][0] * d, y, lerp(p[1], q[1], t) + n[i][1] * d]; quad(m, [at(t0, f0), at(t1, f0), at(t1, f1), at(t0, f1)], lit, [n[i][0] * 400, 0, n[i][1] * 400]); });
            wall('tpWallD', lo - 2, y0); wall('tpHouse', y0, y1); L4.floor(b, 'tpDeck', HOUSE, [], near ? y1 - 0.4 : y1); if (!near) return;
            wall('tpWall', y1 - 0.5, y1 + 0.3, 0.14); wall('tpHouseD', y0, y0 + 0.5, 0.06);
            // its few windows and doors
            sides.forEach(([p, q], i) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.floor(L / 4.2); if (L < 6) return; for (let k = 0; k < m; k++) { const c = (k + 0.5) / m, w = 0.95 / L, door = k === 1 && i % 3 === 0; wall(door ? 'tpSign' : 'tpPane', y0 + (door ? 0.2 : 2 * HX), y0 + (door ? 2.6 : 3.4) * HX, 0.1, door ? 0 : (i + k) % 3 ? 0.1 : 0.55, c - w, c + w, i); } });
            // the plant on its roof, two dishes
            for (const [x, z, w, d, t] of h ? [[18.5, -151.5, 2.6, 2.6, 1.4]] : [[38, -143, 6, 4, 2.2], [44, -141, 3, 3, 1.5], [33.5, -136, 3.4, 2.6, 1.7]]) b.box('tpHouseD', x, y1 - 0.4, z, w, d, t * HX, { ry: 55 });
            if (!h) for (const [x, z, r] of [[47.5, -145, 1.7], [30, -133, 1.3]]) { b.cyl('tpMast', x, y1 - 0.4, z, 0.25, 0.2, 3, 5); axial(b, 'tpEdge', [x, y1 + 2.7, z], [x + 0.8, y1 + 3.1, z - 0.5], [[0.1, 0], [r * 0.7, 0.25], [r, 0.8], [r * 0.9, 0.8], [0.1, 0.3]], 10, { cap: false }); } });
          // the mast: four legs drawn together, crossed bracing, a platform with drums on it, a red lamp
          const M0 = [56.4, -132.6], g = Math.min(...[-4, 4].map(d => G(M0[0] + d, M0[1]))), top = G(...M0) + 21.6 * HX, leg = (k, y) => { const a = 0.4 + k * Math.PI / 2, r = lerp(4.6, 1.1, (y - g) / (top - g)); return [M0[0] + Math.cos(a) * r, y, M0[1] + Math.sin(a) * r]; }, O = { cap: false, cap0: false };
          if (!near) { for (let k = 0; k < 4; k++) b.beam('tpMast', leg(k, g - 1), leg(k, top), 0.6, 0.6, O); return; }
          { const [p, q] = YARD, m = 4, d = L4.out(p, q); for (let i = 0; i < m; i++) { const at = (t, e, y) => { const x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t); return [x + d[0] * e, G(x, z) + y, z + d[1] * e]; }; b.loft('tpWall', [i / m, (i + 1) / m].map(t => [at(t, -0.2, -1.5), at(t, 0.2, -1.5), at(t, 0.2, 2.6), at(t, -0.2, 2.6)]), { flat: true, cap: false }); } }
          const N = 6, yk = i => lerp(g, top, 1 - Math.pow(1 - i / N, 1.25)); for (let k = 0; k < 4; k++) { b.beam('tpMast', leg(k, g - 2), leg(k, top), 0.42, 0.42, O); for (let i = 0; i < N; i++) { b.beam('tpMast', leg(k, yk(i)), leg((k + 1) % 4, yk(i + 1)), 0.2, 0.2, O); b.beam('tpMast', leg((k + 1) % 4, yk(i)), leg(k, yk(i + 1)), 0.2, 0.2, O); if (i) b.beam('tpMast', leg(k, yk(i)), leg((k + 1) % 4, yk(i)), 0.24, 0.24, O); } }
          b.cyl('tpMast', M0[0], top - 0.2, M0[1], 1.9, 1.9, 0.35, 8, { cap0: true }); b.cyl('tpMast', M0[0], top, M0[1], 0.16, 0.08, 7, 5); for (const [a, y] of [[0.3, top - 3], [2.2, top - 5.6], [4.4, top - 4]]) { const c = Math.cos(a), s = Math.sin(a); b.rod('tpEdge', [M0[0] + c * 1.7, y, M0[1] + s * 1.7], [M0[0] + c * 2.5, y, M0[1] + s * 2.5], 1.05, 1.05, 10); }
          b.light([M0[0], top + 7.2, M0[1]], 'red', 0.35); b.light([24, floor + 3 * HX, -139], 'warm', 0.4); };
        yield; const HW = 5.4, EW = 3.7, line = 0.36, wide = [[-HW, HW, 'tpRoad']];
        // ---- from afar only the two roads and the viewpoint, plain (js/map3d.js, lmSmall: the vertices up to there are drawn instead of the rest, not with it) ----
        yield; yield* lay(WEST, 17, HW, wide, 0, 1.6); yield* lay(EAST, 17, EW, [[-EW, EW, 'tpWalk']], 0, 1.6);
        // ---- the viewpoint's crescent: p(t, l): the point t of the way along it from its north end, l metres out from the middle of the road, whose line it follows; at its ends the lane runs into the road ----
        yield; const sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, SIDE = curve(WEST, 0.02).filter(p => p[1] > -1.4 && p[1] < -0.68 && p[0] < 0), SD = dirs(SIDE), on = t => { const f = Math.min(1, Math.max(0, t)) * (SIDE.length - 1), i = Math.min(SIDE.length - 2, Math.floor(f)), k = f - i, x = lerp(SIDE[i][0], SIDE[i + 1][0], k), z = lerp(SIDE[i][1], SIDE[i + 1][1], k), dx = lerp(SD[i][0], SD[i + 1][0], k), dz = lerp(SD[i][1], SD[i + 1][1], k), l = Math.hypot(dx, dz); return [x * U, z * U, dx / l, dz / l]; };
        yield; const bow = t => Math.sin(Math.PI * Math.min(1, Math.max(0, t))), inner = t => 4.6 + 9 * bow(t), depth = t => 7 + 11 * sm(bow(t) * 1.5), strip = t => 5 * sm(bow(t) * 2.6), xz = (t, l) => { const q = on(t); return [q[0] + q[3] * l, q[1] - q[2] * l]; };
        yield; const NT = 40, YS = Array.from({ length: NT + 1 }, (_, i) => { const t = i / NT; let y = -Infinity; for (let k = 0; k <= 8; k++) y = Math.max(y, G(...xz(t, lerp(inner(t), inner(t) + depth(t) + strip(t), k / 8)))); return y + 0.7; });
        yield; for (let k = 0; k < 3; k++) for (let i = 1; i < NT; i++) YS[i] = Math.max(YS[i], (YS[i - 1] + YS[i + 1]) / 2);
        yield; const Yt = t => { const f = Math.min(1, Math.max(0, t)) * NT, i = Math.min(NT - 1, Math.floor(f)); return lerp(YS[i], YS[i + 1], f - i); }, p = (t, l, h = 0) => { const q = xz(t, l); return [q[0], Yt(t) + h, q[1]]; }, out = t => inner(t) + depth(t), edge = t => out(t) + strip(t);
        yield; for (let i = 0; i < 6; i++) { const t = i / 6, u = (i + 1) / 6; face('tpLot0', [p(t, inner(t), 0.5), p(u, inner(u), 0.5), p(u, out(u), 0.5), p(t, out(t), 0.5)], UP); if (i % 5) face('tpPave0', [p(t, out(t), 0.5), p(u, out(u), 0.5), p(u, edge(u), 1), p(t, edge(t), 1)], UP); }
        // the reservoir's pale concrete rim, below to the north-west, one level all round, on a foot of its own down to the ground each side (the water is the coast's, js/map3d/coast.js)
        yield; const rim = function* (n) { const e = (k, r, y) => { const v = k / n * Math.PI * 2; return [(-0.823 + Math.cos(v) * 0.384 * r) * U, y, (-2.293 + Math.sin(v) * 0.29 * r) * U]; }; let H = Array.from({ length: n }, (_, k) => Math.max(...[1.03, 1.07, 1.11].map(r => { const q = e(k, r, 0); return G(q[0], q[2]); })) + 1.7); yield; for (let q = 0; q < n / 4; q++) H = H.map((h, k) => Math.max(h, (H[(k + n - 1) % n] + H[(k + 1) % n]) / 2));
          for (let k = 0; k < n; k++) { if (k % 12 === 0) yield; const a = H[k], c = H[(k + 1) % n]; face('tpRim', [e(k, 1.03, a), e(k + 1, 1.03, c), e(k + 1, 1.11, c), e(k, 1.11, a)], UP); if (n > 20) for (const [r, f] of [[1.03, 1.0], [1.11, 1.15]]) { const g = (j, y) => { const q = e(j, f, 0); q[1] = Math.min(y - 0.5, G(q[0], q[2]) - 0.3); return q; }; quad('tpRimD', [e(k, r, a), e(k + 1, r, c), g(k + 1, c), g(k, a)], 0, [Math.cos(k / n * 6.283) * (f - r) * 900, 30, Math.sin(k / n * 6.283) * (f - r) * 900]); } } };
        yield; yield* rim(20);
        yield; if (PB) part(b, 'the radio station on Twin Peaks', () => station(false));
        yield; window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { twinpeaks: [b.pos.length / 3, 0, b.pos.length / 3, 26] });
        // ---- close in ----
        yield; if (PB) part(b, 'the radio station on Twin Peaks', () => station(true));
        yield; const west = yield* lay(WEST, 5, HW, [[-HW, -HW + 0.5, 'tpRoad'], [-HW + 0.5, -HW + 0.5 + line, 'tpEdge'], [-HW + 0.5 + line, -0.24, 'tpRoad'], [-0.24, 0.24, 'tpGold', 'tpRoad'], [0.24, HW - 0.5 - line, 'tpRoad'], [HW - 0.5 - line, HW - 0.5, 'tpEdge'], [HW - 0.5, HW, 'tpRoad']], 9.6);
        yield; const east = yield* lay(EAST, 5, EW, [[-EW, -0.2, 'tpWalk'], [-0.2, 0.2, 'tpEdge', 'tpWalk'], [0.2, EW, 'tpWalk']], 8.4, 0.75); yield* rim(48);
        // the car park and the paved strip, each corner in the lamps' light as it lies
        yield; const LT = [0.16, 0.39, 0.62, 0.85], LAMPS = LT.map(t => p(t, out(t) + 0.8)), warm = q => { let v = 0; for (const a of LAMPS) v = Math.max(v, Math.exp(-((a[0] - q[0]) ** 2 + (a[2] - q[2]) ** 2) / 150)); return v; };
        yield; const paved = (name, t, u, l0, l1, n, h0 = 0, h1 = 0) => { for (let k = 0; k < n; k++) { const c = [[t, k], [u, k], [u, k + 1], [t, k + 1]].map(([s, j]) => p(s, lerp(l0(s), l1(s), j / n), lerp(h0, h1, j / n))), w = c.map(warm); face(w.map(v => name + Math.round(v * 11)), c, UP, w.map(v => 0.42 * v ** 1.4)); } };
        yield; for (let i = 0; i < NT; i++) { if (i % 4 === 0) yield; const t = i / NT, u = (i + 1) / NT; paved('tpLot', t, u, inner, out, 8); if (strip(t) + strip(u) > 0.2) paved('tpPave', t, u, out, edge, 2, 0.3, 0.3);
          // the kerb and the bank of earth under it, and the low stone wall along the outer edge with its coping
          const n = on(t), o = [n[3] * 400, 0, -n[2] * 400], foot = (s, l) => { const q = xz(s, l); return [q[0], Math.min(G(q[0], q[1]) - 0.4, Yt(s) - 0.3), q[1]]; };
          quad('tpEarth', [p(t, edge(t)), p(u, edge(u)), foot(u, edge(u) + 5), foot(t, edge(t) + 5)], 0, [o[0] / 8, 40, o[2] / 8]); if (i > 1 && i < NT - 2) quad('tpEarthD', [p(t, inner(t)), p(u, inner(u)), foot(u, inner(u) - 1.6), foot(t, inner(t) - 1.6)], 0, [-o[0], 100, -o[2]]);
          if (i < 3 || i >= NT - 3) continue; const h = 1.05 * HX, w = [p(t, edge(t) - 0.4, 0), p(u, edge(u) - 0.4, 0)].map(q => 0.4 * warm(q)), y = v => [p(t, edge(t) + v[0], v[1]), p(u, edge(u) + v[0], v[1]), p(u, edge(u) + v[2], v[3]), p(t, edge(t) + v[2], v[3])];
          quad('tpWallD', y([0.4, -1.2, 0.4, h]), 0, o); face('tpWall', y([-0.4, 0, -0.4, h]), [-n[3], 0, n[2]], [w[0], w[1], w[1], w[0]]); face('tpWall', y([-0.6, h, 0.6, h]), UP, [w[0], w[1], w[1], w[0]]); }
        // the painted stalls, a slanting row each side of the lane; cars in most of them
        yield; const STALLS = [], long = SIDE.length * 0.02 * U; for (const s of [-1, 1]) { const back = t => s < 0 ? inner(t) + 0.5 : out(t) - 0.4, n = Math.floor(long * 0.66 / 3.5); for (let k = 0; k <= n; k++) { const t = 0.17 + 0.66 * k / n, st = 2.7 / long, a = p(t, back(t), 0.12), c = p(t + st, back(t + st) - s * 5, 0.12), l = Math.hypot(c[0] - a[0], c[2] - a[2]), ex = -(c[2] - a[2]) / l * 0.16, ez = (c[0] - a[0]) / l * 0.16; face('tpEdge', [[a[0] - ex, a[1], a[2] - ez], [a[0] + ex, a[1], a[2] + ez], [c[0] + ex, c[1], c[2] + ez], [c[0] - ex, c[1], c[2] - ez]], UP, 0.3 * warm(a)); if (k < n) { const g = 0.33 / n; STALLS.push([lerp(a[0], c[0], 0.5) + on(t)[2] * g * long, a[1], lerp(a[2], c[2], 0.5) + on(t)[3] * g * long, [(a[0] - c[0]) / l, (a[2] - c[2]) / l]]); } } }
        // the steps up the two tops: from the road at the viewpoint and from the saddle, timber treads on worn earth; and the paths that go on along the ridge
        yield; const trail = (P, w, mat = 'tpTrail', lift = 0.45) => { const C = curve(P, 6 / U).map(m), D = dirs(C), e = (i, l) => { const x = C[i][0] - D[i][1] * l, z = C[i][1] + D[i][0] * l; return [x, G(x, z) + lift, z]; }; for (let i = 0; i + 1 < C.length; i++) quad(mat, [e(i, -w), e(i + 1, -w), e(i + 1, w), e(i, w)]); };
        yield; const TOPS = T.c.map(q => [q[0] - T.o[0], q[1] - T.o[1]]), STEPS = [[[0.03, -0.47], [0.01, -0.3], [-0.07, -0.12]], [[-0.17, 0.58], [-0.14, 0.32], [-0.1, 0]], [[-0.24, 0.76], [-0.22, 1.02], [-0.28, 1.28]], [[-0.38, 2.06], [-0.34, 1.7], [-0.3, 1.41]]];
        yield; for (const P of STEPS) { yield; const C = curve(P, 1.7 / U).map(m), D = dirs(C), w = 2.3; trail(P, w + 0.9, 'tpEarth', 0.35);
          for (let i = 0; i + 1 < C.length; i++) { if (i % 8 === 0) yield; const e = (k, l) => [C[k][0] - D[i][1] * l, C[k][1] + D[i][0] * l], a = e(i, -w), c = e(i + 1, -w), d = e(i + 1, w), f = e(i, w), up = G(...C[i + 1]) > G(...C[i]), y = Math.max(G(...a), G(...c), G(...d), G(...f)) + 0.5, lo = up ? [a, f] : [c, d]; quad('tpStep', [a, c, d, f].map(p => [p[0], y, p[1]])); quad('tpRise', [[lo[0][0], y, lo[0][1]], [lo[1][0], y, lo[1][1]], [lo[1][0], y - 2.2, lo[1][1]], [lo[0][0], y - 2.2, lo[0][1]]], 0, [D[i][0] * (up ? -400 : 400), 0, D[i][1] * (up ? -400 : 400)]); } }
        yield; trail([[-0.12, -0.1], [-0.3, -0.16], [-0.53, -0.26]], 1.3); trail([[-0.4, 1.36], [-0.58, 1.3], [-0.78, 1.34]], 1.3);
        // each top: a worn round with rocks of red chert about it
        yield; const rock = (x, z, r, h, mat) => { const y = G(x, z) - 0.6, a = R() * 6; b.loft(mat, [0, 0.55, 1].map((t, k) => Array.from({ length: 6 }, (_, j) => { const v = a + j / 6 * Math.PI * 2, q = r * [1, 0.84, 0.36][k] * (0.8 + 0.4 * Math.abs(Math.sin(v * 2.3 + a))); return [x + Math.cos(v) * q, y + h * t, z + Math.sin(v) * q]; })), { flat: true }); };
        yield; yield* window.M3D.each(TOPS, 1, ([x0, z0], q) => { const x = x0 * U, z = z0 * U; for (let j = 0; j < 12; j++) { const p = k => { const v = k / 12 * Math.PI * 2, r = 7.5 + Math.sin(k * 2.1 + q) * 1.2, a = x + Math.cos(v) * r, c = z + Math.sin(v) * r; return [a, G(a, c) + 0.5, c]; }, c = [x, G(x, z) + 0.6, z]; quad('tpTrail', [c, c, p(j), p((j + 1) % 12)].slice(1).concat([c])); }
          for (let j = 0; j < 7; j++) { const v = q * 0.7 + j / 7 * 6.28 + R() * 0.5, r = 11 + R() * 14; rock(x + Math.cos(v) * r, z + Math.sin(v) * r, 1.8 + R() * 2.6, 1.8 + R() * 2.4, j % 3 ? 'tpRock' : 'tpRockL'); } });
        yield; const car = (x, y, z, d, mat, tilt = 0, s = 1.12) => { const Q = (l, w, h) => [x + (d[0] * l - d[1] * w) * s, y + tilt * l * s + h * s, z + (d[1] * l + d[0] * w) * s], slab = (mt, l0, l1, w0, h0, k0, k1, w1, h1) => b.loft(mt, [[Q(l0, -w0, h0), Q(l1, -w0, h0), Q(l1, w0, h0), Q(l0, w0, h0)], [Q(k0, -w1, h1), Q(k1, -w1, h1), Q(k1, w1, h1), Q(k0, w1, h1)]], { flat: true });
          slab(mat, -2.2, 2.2, 0.98, 0.25, -2.15, 2.05, 0.92, 1.05); slab('tpGlass', -1.75, 1.05, 0.86, 1.05, -1.35, 0.4, 0.72, 1.62); slab(mat, -1.4, 0.45, 0.74, 1.6, -1.35, 0.4, 0.7, 1.72); };
        yield; const PAINT = ['tpCarW', 'tpCarB', 'tpCarK', 'tpCarW', 'tpCarR', 'tpCarK', 'tpCarY', 'tpCarW'];
        yield; STALLS.forEach(([x, y, z, d]) => { if (R() < 0.3) return; car(x, y, z, d, PAINT[Math.floor(R() * 8)]); });
        // a few cars on the road, a tour bus at the viewpoint
        yield; for (const [f, s] of [[0.09, 1], [0.2, -1], [0.31, 1], [0.415, -1], [0.5, 1], [0.6, -1], [0.72, 1], [0.86, -1]]) { const i = Math.round(f * (west.C.length - 2)), d = west.D[i].map(v => v * s), p = west.at(west.S[i], s * 2.5, 0.05), t = (west.S[i + 1].y - west.S[i].y) / 5 * s; car(p[0], p[1], p[2], d, PAINT[(i * 5) % 8], t); }
        yield; { const q = p(0.44, inner(0.44) + depth(0.44) / 2 - 0.2), n = on(0.44), a = Math.atan2(-n[3], n[2]) * 180 / Math.PI, [x, y, z] = q; b.box('tpCarR', x, y + 0.2, z, 11.5, 2.6, 1.5, { ry: a }); b.box('tpGlass', x, y + 1.7, z, 11.1, 2.5, 0.95, { ry: a }); b.box('tpCarW', x, y + 2.65, z, 11.5, 2.6, 0.75, { ry: a }); }
        // people: along the wall, on the steps, on the two tops, on the east side of the loop
        yield; const who = (x, y, z, k) => { const c = ['tpCoat', 'tpCoat2', 'tpCoat3', 'tpCarK'][k % 4]; b.frustum('tpCarK', x, y, z, 0.42, 0.42, 0.5, 0.5, 0.85, { cap: false }); b.frustum(c, x, y + 0.85, z, 0.66, 0.5, 0.5, 0.4, 0.75); b.box('tpSkin', x, y + 1.62, z, 0.3, 0.3, 0.32); };
        yield; for (let i = 0; i < 46; i++) { const t = 0.12 + 0.76 * i / 45; if (R() < 0.4) continue; const l = edge(t) - 1.1 - R() * 1.8; who(...p(t, l, 0.3), i); if (R() < 0.35) who(...p(t + 0.012, l - 0.3, 0.3), i + 1); }
        yield; STEPS.forEach((P, j) => curve(P, 0.075).forEach((p, i) => { if (i && (i + j) % 2) who(p[0] * U + 0.6, G(p[0] * U, p[1] * U) + 0.9, p[1] * U, i + j); })); TOPS.forEach(([x, z], q) => { for (let i = 0; i < 5; i++) { const v = i * 1.3 + q, r = 2.5 + R() * 3.5, a = x * U + Math.cos(v) * r, c = z * U + Math.sin(v) * r; who(a, G(a, c) + 0.5, c, i + q); } });
        yield; for (let i = 6; i < east.S.length - 3; i += 9) { const p = east.at(east.S[i], (i % 2 ? 1 : -1) * 1.7, 0.05); who(p[0], p[1], p[2], i); if (i % 4 === 2) who(p[0] + 1, p[1], p[2] + 0.7, i + 1); }
        // the telescopes at the wall, the lamps, a green sign where the road comes to the car park, bollards where the east side is closed to cars
        yield; for (const t of [0.3, 0.5, 0.7]) { const [x, y, z] = p(t, edge(t) - 1.2, 0.3); b.cyl('tpPost', x, y, z, 0.16, 0.12, 1.5, 5); b.box('tpCarB', x, y + 1.5, z, 0.5, 0.8, 0.5); }
        yield; for (const [x, y, z] of LAMPS) { b.cyl('tpPost', x, y, z, 0.17, 0.11, 6.4, 5, { cap: false }); b.lathe('tpLamp', x, z, [[0.2, y + 6.3], [0.5, y + 6.7], [0.4, y + 7.1], [0, y + 7.3]], 6, { cap: false, lit: 1.1 }); b.light([x, y + 6.8, z], 'warm', 0.42); }
        yield; { const p = west.at(west.S[Math.round(west.S.length * 0.3)], 8, 0); b.box('tpPost', p[0], p[1] - 1.5, p[2], 0.3, 0.3, 3.6); b.box('tpSign', p[0], p[1] + 1.6, p[2], 4, 0.25, 1.5, { ry: 25 }); }
        yield; for (const i of [2, east.S.length - 4]) for (const l of [-2.6, -0.9, 0.9, 2.6]) { const p = east.at(east.S[i], l, 0); b.cyl('tpCarY', p[0], p[1] - 0.2, p[2], 0.2, 0.2, 1.4, 5); }
      } });
  }

  // ---------- Russian Hill, the waterfront ----------
  // The crooked block of Lombard Street, Hyde to Leavenworth, at its true size on the real ground (drawn 1:1, always: flat). Its frame runs down the
  // block: x east by north (9 degrees), z south. The road's eight turns stand where OpenStreetMap has them, swung a little wider so they fill
  // the block between the two flights of steps; the houses either side are the real outlines (js/map3d/real.js), which stand up to the steps:
  // lmOpen tells js/map3d.js not to clear them away. ?m3d-lombard=old: the block as it was
  const LOMBARD_OLD = /[?&]m3d-lombard=old(?:&|$)/.test(location.search), LOMBARD = [-122.4187, 37.8021];
  if (!LOMBARD_OLD) {
    window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { lombard: true });
    Object.assign(M, {
      loBrick: ['#a05347', '#563536'], loBrickD: ['#8c453b', '#4b2e31'], loKerb: ['#e2d3bd', '#6d6a72'], loHedge: ['#3f7038', '#1f3d31'], loLeaf: ['#6a9a4c', '#2d5140'], loLawn: ['#7f9f5e', '#2f4e3f'],
      loStep: ['#dccdb6', '#615f6c'], loRiser: ['#a18f7b', '#43434f'], loDrive: ['#b5afa6', '#4b4f5e'], loWhite: ['#fbf4ea', '#77798f'], loPink: ['#f093b4', '#7d4c70'], loBlue: ['#a596dd', '#514d85'], loMagenta: ['#d3387f', '#6b294f'],
      loTree: ['#4f8444', '#27473a'], loTreeL: ['#76a550', '#33573f'], loTrunk: ['#7d6350', '#3f3737'], loLamp: ['#fff0cc', '#ffd08a'], loPost: ['#3c4a48', '#1b2328'], loCarR: ['#e8b844', '#80683a'], loCarB: ['#3f6fa8', '#2c4466'], loCarW: ['#f5f2ea', '#8b8d9b'], loGlass: ['#33424e', '#151c26'],
    });
    X.push({ id: 'lombard', lon: LOMBARD[0], lat: LOMBARD[1], ex: 1, ry: 9, label: 'Lombard Street', flat: true, core: 74, lids: [], mats: mats('loBrick', 'loBrickD', 'loKerb', 'loHedge', 'loLeaf', 'loLawn', 'loStep', 'loRiser', 'loDrive', 'loWhite', 'loPink', 'loBlue', 'loMagenta', 'loTree', 'loTreeL', 'loTrunk', 'loLamp', 'loPost', 'loCarR', 'loCarB', 'loCarW', 'loGlass'),
      * build(b) {
        const land = window.M3D.land, hA = window.M3D.groundAt, o = land.proj(LOMBARD), UP = [0, 1, 0], Z4 = [[0, 0], [0, 0], [0, 0], [0, 0]];
        yield; const at = (x, z) => { const p = b.X([x, 0, z]); return hA(o[0] + p[0], o[1] + p[2]) * land.UNIT_M; }, g0 = at(0, 0), G = (x, z) => at(x, z) - g0;   // the ground as drawn at a point, in metres above the ground at the middle
        yield; const P = (x, z, h) => [x, G(x, z) + h * HX, z], quad = (m, pts, lit = 0, out = UP) => b.sheet(m, pts, Z4, out, 0, -lit);
        yield; let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        yield; const X0 = -73.5, X1 = 57.5, N0 = -12, N1 = -10.7, S1 = 6.6, S0 = 7.8, MID = -2, A = 6, HW = 2.35, KW = 2.75;   // the block's two ends; the steps on the north side and on the south; the road's middle, how far it swings, half its width, and with its kerbs
        // the road: arcs from turn to turn, then stepped off evenly
        yield; const T = [[-57.3, -1], [-44.3, 1], [-28.8, -1], [-15.4, 1], [0.6, -1], [13.4, 1], [29.6, -1], [42.3, 1]].map(([x, s]) => [x, MID + s * A]), raw = [[X0 - 0.5, 1]];
        yield; const swing = (p, q) => { const hx = (q[0] - p[0]) / 2, hz = (q[1] - p[1]) / 2, th = 2 * Math.atan2(Math.abs(hz), hx), r = hx / Math.sin(th), s = Math.sign(hz), n = 12;
          for (let i = 1; i <= n; i++) { const a = th * i / n; raw.push([p[0] + r * Math.sin(a), p[1] + s * r * (1 - Math.cos(a))]); } for (let i = n - 1; i >= 0; i--) { const a = th * i / n; raw.push([q[0] - r * Math.sin(a), q[1] - s * r * (1 - Math.cos(a))]); } };
        yield; let last = raw[0]; for (const t of [...T, [56, -4.5]]) { swing(last, t); last = t; } raw.push([X1 + 0.5, -4.5]);
        yield; const C = [raw[0]]; { let left = 1.3; for (let i = 1; i < raw.length; i++) { let [x, z] = raw[i - 1]; const [u, v] = raw[i]; for (;;) { const d = Math.hypot(u - x, v - z); if (d < left) { left -= d; break; } x += (u - x) * left / d; z += (v - z) * left / d; C.push([x, z]); left = 1.3; } } }
        yield; const dir = C.map((p, i) => { const q = C[Math.min(C.length - 1, i + 1)], r = C[Math.max(0, i - 1)], l = Math.hypot(q[0] - r[0], q[1] - r[1]); return [(q[0] - r[0]) / l, (q[1] - r[1]) / l]; }), off = (i, d, h) => P(C[i][0] - dir[i][1] * d, C[i][1] + dir[i][0] * d, h);
        yield; const near = (x, z) => { let m = 1e9; for (const c of C) if (Math.abs(c[0] - x) < 12) m = Math.min(m, Math.hypot(c[0] - x, c[1] - z)); return m; };
        // lamps, in the crook of a turn by the steps: their light lies on the bricks and the flowers round them
        yield; const LAMPS = [[-65, -10.2], [-50.6, -10.2], [-36.5, 6.1], [-7.4, 6.1], [-7, -10.2], [21.5, 6.1], [21.5, -10.2], [36, -10.2], [50.5, 6.1]], warm = (x, z, k) => { let v = 0; for (const [a, c] of LAMPS) v = Math.max(v, Math.exp(-((a - x) ** 2 + (c - z) ** 2) / 60)); return v < 0.05 ? 0 : v * k; };
        yield; b.box('loRiser', 0, -90, 0, 1, 1, 1);   // (a foot far below: the model stands at the height of its own middle, js/map3d/models.js icons)
        // the planted ground from the one flight of steps to the other, and the gardens in the gaps between the houses
        yield; const bed = (m, x0, x1, z0, z1, h, n) => { const zs = [z0, lerp(z0, z1, 1 / 3), lerp(z0, z1, 2 / 3), z1]; b.loft(m, Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, x1, i / n); return [P(x, z0, -3), ...zs.map(z => P(x, z, h)), P(x, z1, -3)]; }), { flat: true, cap0: true }); };
        yield; bed('loLawn', X0, X1, N0, S0, 0.45, 32);
        yield; const GAPS = [[-49, -35, -25, N0], [20, 30, -20, N0], [43.5, 57, -27, N0], [-72, -56, S0, 22], [-35, -23.5, S0, 25]];
        yield; for (const [x0, x1, z0, z1] of GAPS) { yield; bed('loLawn', x0, x1, z0, z1, 0.4, 4); const far = z0 < N0 ? z0 : z1 - 1.1; bed('loHedge', x0, x1, far, far + 1.1, 1.7, 4); if (z1 - z0 > 6) for (const x of [x0, x1 - 1.1]) bed('loHedge', x, x + 1.1, z0, z1, 1.7, 2); }   // (a clipped hedge round each garden)
        // the bricks, a course of one red and a course of the other, between pale kerbs
        yield; for (let i = 0; i < C.length - 1; i++) { if (i % 12 === 0) yield;
          const [x, z] = C[i]; quad(i % 2 ? 'loBrick' : 'loBrickD', [off(i, -HW, 0.8), off(i + 1, -HW, 0.8), off(i + 1, HW, 0.8), off(i, HW, 0.8)], warm(x, z, 0.4));
          for (const s of [-1, 1]) { const a = off(i, s * HW, 0.95), c = off(i + 1, s * HW, 0.95), d = off(i + 1, s * KW, 0.95), e = off(i, s * KW, 0.95), w = warm(x, z, 0.25); quad('loKerb', [a, c, d, e], w); quad('loKerb', [e, d, off(i + 1, s * KW, 0.2), off(i, s * KW, 0.2)], w, [-dir[i][1] * s * 400, 0, dir[i][0] * s * 400]); }
        }
        // the drive to Montclair Terrace, north from the third turn
        yield; { const D = [[-29.5, -9.6, 3.4], [-27, -13, 3.2], [-21.5, -17.5, 3.1], [-17.5, -22, 3.1]]; for (let i = 0; i < 3; i++) { const e = [D[i], D[i + 1]].map(([x, z, w], j) => { const k = Math.min(2, i + j), l = Math.hypot(D[k + 1][0] - D[k][0], D[k + 1][1] - D[k][1]), nx = -(D[k + 1][1] - D[k][1]) / l * w, nz = (D[k + 1][0] - D[k][0]) / l * w; return [P(x - nx, z - nz, 1.0), P(x + nx, z + nz, 1.0)]; }); quad('loDrive', [e[0][0], e[1][0], e[1][1], e[0][1]]); } }
        // the steps, straight down both sides
        yield; for (const [z0, z1] of [[N0, N1], [S1, S0]]) { const n = 86, zc = (z0 + z1) / 2, Y = i => G(lerp(X0, X1, (i + 0.5) / n), zc) + 0.95 * HX;
          for (let i = 0; i < n; i++) { if (i % 12 === 0) yield; const a = lerp(X0, X1, i / n), c = lerp(X0, X1, (i + 1) / n), y = Y(i), y1 = i < n - 1 ? Y(i + 1) : y - 0.6, w = warm(a, zc, 0.18); quad('loStep', [[a, y, z0], [c, y, z0], [c, y, z1], [a, y, z1]], w); quad('loRiser', [[c, y, z0], [c, y, z1], [c, y1 - 0.05, z1], [c, y1 - 0.05, z0]], w, [400, 0, 0]); } }
        // the beds: in the crook of each turn (and at the two ends) a clipped hedge all round, a bank of leaves in it, and hydrangeas heaped on the bank, two colours to a bed
        yield; const dome = (m, x, z, y, r, h, n = 7, lit = 0) => b.lathe(m, x, z, [[r * 0.8, y], [r, y + h * 0.4], [r * 0.66, y + h * 0.82], [0, y + h]], n, lit ? { cap: false, lit } : { cap: false });
        yield; const heads = [], HUES = [['loWhite', 'loPink'], ['loBlue', 'loWhite'], ['loPink', 'loWhite'], ['loWhite', 'loBlue'], ['loPink', 'loBlue']];
        yield; yield* window.M3D.each([[-70.5, 1], ...T, [55, -4.5]], 1, ([tx, tz], q) => {
          const s = tz > MID ? -1 : 1, z0 = tz + s * (KW + 0.1), z1 = s < 0 ? N1 - 0 + 0.15 : S1 - 0.15, rows = [], lo = q ? (q > 1 ? T[q - 2][0] : X0 + 0.6) : X0 + 0.6, hi = q < 8 ? T[Math.min(7, q)][0] : X1 - 0.4;
          for (let i = 0; i <= 9; i++) { const z = lerp(z0 + s * 0.4, z1, i / 9); let a = tx, c = tx; if (near(tx, z) < KW + 0.1) continue; while (a > lo && near(a - 0.25, z) > KW + 0.15) a -= 0.25; while (c < hi && near(c + 0.25, z) > KW + 0.15) c += 0.25; if (c - a > 1.4) rows.push([z, a, c]); }
          if (rows.length < 3) return;
          const bank = (m, rs, e, h0, h1, rise) => b.loft(m, rs.map(([z, a, c]) => { const w = c - a - 2 * e; return [P(a + e, z, 0.3), P(a + e + 0.12, z, h0), ...(rise ? [P(a + e + w * 0.25, z, h1 + rise * 0.7), P(a + e + w * 0.5, z, h1 + rise), P(a + e + w * 0.75, z, h1 + rise * 0.7)] : []), P(c - e - 0.12, z, h0), P(c - e, z, 0.3)]; }), { flat: true, cap0: true });
          bank('loHedge', rows, 0, 1.35, 1.35, 0);
          const inn = rows.filter(r => r[2] - r[1] > 3.4).map(r => r.slice()); if (inn.length < 2) return; inn[0][0] += s * 0.6; inn[inn.length - 1][0] -= s * 0.7;
          bank('loLeaf', inn, 0.75, 1.45, 1.5, 0.4);
          const hue = HUES[q % 5], got = [];
          for (let k = 0; k < 140 && got.length < 16; k++) { const f = R() * (inn.length - 1.001), i = Math.floor(f), g = f - i, z = lerp(inn[i][0], inn[i + 1][0], g), a = lerp(inn[i][1], inn[i + 1][1], g) + 1.6, c = lerp(inn[i][2], inn[i + 1][2], g) - 1.6; if (c < a) continue; const x = lerp(a, c, R()), r = 1.15 + R() * 0.65; if (got.some(p => Math.hypot(p[0] - x, p[1] - z) < (p[2] + r) * 0.66)) continue; got.push([x, z, r]);
            heads.push([hue[(x - tx) * 0.6 + (z - tz) * s * 0.35 > 1.4 ? 1 : 0], x, z, r]); }
        });
        // trees in the gardens and by the steps, a magnolia in flower, bougainvillea on the walls
        yield; const crown = (x, z, r, h, m = 'loTree', l = 'loTreeL') => { const y = G(x, z); b.cyl('loTrunk', x, y, z, 0.28, 0.2, h * 0.5, 5, { cap: false }); dome(m, x, z, y + h * 0.32, r, h * 0.68, 8); dome(l, x + r * 0.42, z + r * 0.3, y + h * 0.5, r * 0.62, h * 0.42, 7); dome(m, x - r * 0.5, z - r * 0.25, y + h * 0.36, r * 0.66, h * 0.42, 7); };
        yield; { let n = 0; for (const t of [[-45.5, -16, 3, 8.5], [-39, -20, 3.4, 10], [-41, -14.4, 2, 5.5], [24.6, -15.5, 2.8, 8], [47, -15.5, 2.8, 7.5], [53, -18, 3.2, 9.5], [48.5, -22.5, 3, 9], [-68, 11.5, 3, 8.5], [-61, 12.5, 2.8, 8], [-64.5, 17.5, 3.4, 10], [-29.5, 12.5, 3, 9], [-28, 19, 3, 9]]) { if (n++ % 4 === 0) yield; crown(...t); } }
        yield; crown(53.5, 5, 1.9, 5, 'loPink', 'loWhite'); crown(-66, -7.2, 1.9, 5, 'loPink', 'loWhite');
        yield; for (const [x, z] of [[-56, 8.6], [44, -12.8], [28.5, -12.9], [-12.4, -13]]) { const y = G(x, z); dome('loMagenta', x, z, y + 0.6, 1.5, 3, 7); dome('loMagenta', x + 1.5, z, y + 0.5, 1.1, 2.1, 7); }
        // from here on what is a pixel or less from afar: drawn only close in (js/map3d.js, lmSmall: the vertices up to here are drawn always)
        yield; window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { lombard: b.pos.length / 3 });
        yield; let n = 0; for (const [m, x, z, r] of heads) { if (n++ % 12 === 0) yield; const y = G(x, z) + 1.45 * HX, lit = warm(x, z, 0.12); b.lathe(m, x, z, [[r * 0.92, y], [r * 0.84, y + r * 0.5], [r * 0.4, y + r * 0.86], [0, y + r * 0.92]], 6, lit ? { cap: false, lit } : { cap: false }); }
        // cars going down, one behind another
        yield; for (const [f, m] of [[0.05, 'loCarR'], [0.19, 'loCarW'], [0.33, 'loCarB'], [0.5, 'loCarW'], [0.66, 'loCarR'], [0.79, 'loCarW'], [0.93, 'loCarB']]) { yield;
          const i = Math.round(f * (C.length - 1)), d = dir[i], tilt = (G(C[i][0] + d[0] * 2, C[i][1] + d[1] * 2) - G(C[i][0] - d[0] * 2, C[i][1] - d[1] * 2)) / 4, y0 = G(C[i][0], C[i][1]) + 0.8 * HX, Q = (l, w, h) => [C[i][0] + d[0] * l - d[1] * w, y0 + tilt * l + h, C[i][1] + d[1] * l + d[0] * w];
          const slab = (m, l0, l1, w0, h0, k0, k1, w1, h1) => b.loft(m, [[Q(l0, -w0, h0), Q(l1, -w0, h0), Q(l1, w0, h0), Q(l0, w0, h0)], [Q(k0, -w1, h1), Q(k1, -w1, h1), Q(k1, w1, h1), Q(k0, w1, h1)]], { flat: true });
          slab('loGlass', -1.9, 1.9, 0.92, 0.05, -1.9, 1.9, 0.92, 0.45); slab(m, -2.2, 2.2, 0.98, 0.42, -2.15, 2.05, 0.92, 1.05); slab('loGlass', -1.75, 1.05, 0.86, 1.05, -1.35, 0.4, 0.72, 1.62); slab(m, -1.4, 0.45, 0.74, 1.6, -1.35, 0.4, 0.7, 1.72);
        }
        yield; for (const [x, z] of LAMPS) { const y = G(x, z); b.cyl('loPost', x, y, z, 0.16, 0.1, 4.6, 5, { cap: false }); b.lathe('loLamp', x, z, [[0.16, y + 4.5], [0.42, y + 4.95], [0.34, y + 5.45], [0, y + 5.7]], 6, { cap: false, lit: 1.3 }); b.light([x, y + 5.1, z], 'warm', 0.5); }
        // the crossings at Hyde and at Leavenworth
        yield; for (const [x, z] of [[X0 - 2.6, -2], [X1 + 2.8, -3]]) for (let k = -4; k <= 4; k++) quad('loWhite', [P(x - 1.6, z + k * 1.5 - 0.4, 0.35), P(x + 1.6, z + k * 1.5 - 0.4, 0.35), P(x + 1.6, z + k * 1.5 + 0.4, 0.35), P(x - 1.6, z + k * 1.5 + 0.4, 0.35)]);
      } });
  }
  // <old>
  if (LOMBARD_OLD) X.push({ id: 'lombard', lon: -122.4187, lat: 37.8021, ex: 2.6, ry: 9, label: 'Lombard Street', mats: mats('sfHedge'),
    // the crooked block of Lombard Street, 180 m: the red brick road in eight hairpins down a planted slope from Hyde to Leavenworth, low houses either side
    build(b) {
      const y = x => x < -88 ? 24 : 24 * (88 - x) / 176;
      const sec = (x, w) => [[x, -20, -w], [x, -20, w], [x, y(x), w], [x, y(x), -w]];
      b.loft('sfHedge', [sec(-104, 19), sec(-88, 19), sec(92, 19)], { flat: true, cap0: true });
      const pts = [[-104, 0]]; for (let i = 0; i <= 8; i++) pts.push([-88 + i * 22, i === 0 || i === 8 ? 0 : i % 2 ? -11 : 11]); pts.push([104, 0]);
      const P = ([x, z]) => [x, Math.max(0, y(Math.min(x, 88))) + 0.6, z];
      for (let i = 0; i < pts.length - 1; i++) b.beam('rust', P(pts[i]), P(pts[i + 1]), 6, 1.4);
      for (let i = 1; i < pts.length - 1; i++) { const p = P(pts[i]); b.cyl('rust', p[0], p[1] - 1.2, p[2], 3.3, 3.3, 1.9, 8); }
      const cols = ['p4', 'white', 'p0', 'p1', 'whiteShade', 'p2'];
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -86 + i * 34, h = 7 + ((i * 7 + (s > 0 ? 3 : 0)) % 4) * 1.2; b.box(cols[(i + (s > 0 ? 2 : 0)) % 6], x, -20, s * 27, 22, 12, y(Math.min(x, 88)) + 20 + h, { win: [4, 2], glow: 0.8 }); }
    } });

  X.push({ id: 'ghirardelli', lon: -122.4229, lat: 37.8058, ex: 3.4, ry: 9, label: 'Ghirardelli Square', mats: mats('sfSign'),
    // Ghirardelli Square: the old brick chocolate works around a square, the clock tower, and the big lit GHIRARDELLI sign on the roof facing the bay
    build(b) {
      b.box('rust', 0, -20, 24, 76, 22, 36, { win: [12, 3], glow: 0.8 });
      for (const s of [-1, 1]) b.box('rust', s * 29, -20, -1, 18, 30, 31, { win: [3, 2], glow: 0.8 });
      b.box('rust', -4, -20, -24, 68, 16, 35, { win: [11, 3], glow: 0.8 });
      b.box('concreteLight', 0, -20, 0, 42, 30, 21.2);
      b.box('roof', 0, 16, 24, 74, 20, 1); b.box('roof', -4, 15, -24, 66, 14, 1);
      b.box('rust', 33, -20, -26, 10, 10, 54);
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) b.rod('clock', [33 + dx * 5, 28, -26 + dz * 5], [33 + dx * 5.5, 28, -26 + dz * 5.5], 2.6, 2.6, 10, { lit: 1.4 });
      b.frustum('roof', 33, 34, -26, 11, 11, 1, 1, 11);
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cyl('roof', 33 + dx * 5, 34, -26 + dz * 5, 1.3, 0, 5, 5);
      b.box('dark', -4, 16, -30, 56, 1.2, 1);
      for (const x of [-30, -4, 22]) b.box('dark', x, 16, -30, 1, 1, 8);
      const L = 'GHIRARDELLI'; for (let i = 0; i < L.length; i++) b.box('sfSign', -4 + (i - 5) * 4.8, 17, -30.6, L[i] === 'I' ? 1.4 : 3.6, 0.8, 6.5, { lit: 1.5 });
      b.light([-4, 24, -32], 'warm', 2.2);
    } });

  X.push({ id: 'cablecar', lon: -122.4205, lat: 37.8065, ex: 6.5, ry: 9, label: 'Powell-Hyde cable car', mats: mats('sfMaroon'),
    // a Powell-Hyde cable car on the turntable at Hyde and Beach: maroon and cream, an open bench at each end, the closed cabin in the middle, a clerestory roof, the track running up Hyde
    build(b) {
      b.cyl('concrete', 0, -1, 0, 5.4, 5.4, 1.5, 16);
      for (const s of [-0.75, 0.75]) b.beam('metal', [s, 0.55, 5.4], [s, 0.55, 40], 0.3, 0.2);
      b.box('roadLight', 0, -1, 23, 6, 34, 1.45);
      b.box('dark', 0, 0.5, 0, 2.1, 7.4, 0.7);
      b.box('sfMaroon', 0, 1.2, 0, 2.5, 8.4, 1.1);
      b.box('trim', 0, 2.3, 0, 2.5, 4, 1.3, { win: [4, 1], glow: 1.1 });
      for (const zz of [-4, -2.4, 2.4, 4]) for (const xx of [-1.1, 1.1]) b.box('trim', xx, 2.3, zz, 0.25, 0.25, 1.3);
      b.box('sfMaroon', 0, 3.6, 0, 2.8, 8.8, 0.35);
      b.box('trim', 0, 3.95, 0, 1.3, 6.6, 0.45, { win: [6, 1], glow: 1 });
      b.light([0, 3, -4.4], 'warm', 0.6); b.light([0, 3, 4.4], 'warm', 0.6);
    } });

  // Pier 39 at its true place (just east of Pier 41 and Fisherman's Wharf), size and angle, drawn 1:1, always (flat), with a marina on either side.
  // Its plan is OpenStreetMap's: the deck, buildings A to Q, the docks and their fingers, the sea lions' floats. Its frame: c metres across
  // (east by south), a metres out into the bay from the Embarcadero, heights in metres above the water. The place's block runs out under the pier as a high
  // plinth (the ground here is drawn some 40 m above the water): the deck goes a little wider than it all round, and its piles stand in front of the plinth's walls.
  // The real outlines it stands for give way to it (js/map3d.js boxes: the plan's box, grown a little from the model's point; the point is chosen so
  // that the Pier 41 shed and the garage stay). ?m3d-pier39=old: the pier as it was, 300 m further east on Pier 35, and plain outlines here
  const PIER39_OLD = /[?&]m3d-pier39=old(?:&|$)/.test(location.search), PIER39 = [-122.410909, 37.810347];
  if (!PIER39_OLD) {
    window.M3D.lmTrue.pier39 = 1;
    Object.assign(M, {
      p3Deck: ['#c0ad95', '#5a5152'], p3DeckB: ['#b19d86', '#50484a'], p3Edge: ['#96795f', '#463c40'], p3Pile: ['#8f7359', '#40373b'], p3Under: ['#57576a', '#141825'], p3Pave: ['#ddd6ca', '#5f606d'],
      p3Roof: ['#7c8696', '#2e3646'], p3RoofB: ['#8a94a3', '#353e4f'], p3RoofC: ['#9aa1ac', '#3c4556'], p3RoofD: ['#6a7384', '#272e3d'],
      p3Wood: ['#a08a76', '#4d4648'], p3WoodD: ['#83705f', '#403b40'], p3WoodL: ['#c2b09a', '#5f5a5e'], p3Blue: ['#7f9db4', '#3b4d61'], p3Red: ['#a9634c', '#533a3c'], p3Trim: ['#f7f2e6', '#8c90a0'],
      p3Win: ['#3d4d5f', '#ffc574'], p3WinD: ['#3d4d5f', '#1d2532'], p3Sign: ['#1f5fae', '#224a86'], p3Let: ['#fffdf6', '#fff1cf'], p3Metal: ['#5b8fb8', '#26405f'], p3MetalB: ['#6f9fc4', '#2c4a6c'], p3Cream: ['#f1e6d2', '#77778a'], p3Sea: ['#2aa3b5', '#2d6f86'],
      p3Hull: ['#fbfaf6', '#77809a'], p3Navy: ['#2c4a78', '#1c2b46'], p3Glass: ['#33424e', '#161d28'], p3Mast: ['#efeae0', '#7d8494'], p3Float: ['#d6ccba', '#4c4e5c'], p3Seal: ['#6d452a', '#33272a'], p3SealL: ['#a87848', '#4d3c38'], p3SealD: ['#3f2d26', '#201b20'],
      p3Palm: ['#5f9a4a', '#2c4d3d'], p3Lamp: ['#fff0cc', '#ffd08a'], p3Flag: ['#2f86d6', '#2b5c96'],
    });
    // the frame, from metres east and south of 122.41 W 37.809 N; the deck's outline up either side to the bay end, and its sides (wet: over the water)
    const FR = (x, z) => [(x + 20) * 0.9026 - z * 0.4305, -(x + 20) * 0.4305 - z * 0.9026], Z4 = [[0, 0], [0, 0], [0, 0], [0, 0]], P = (c, a, h) => [c, h, -a], WATER = [-122.409204, 37.810437];
    const WEST = [[66, -103], [-47.5, -29.5], [-34, 21], [-22, 36], [-12.5, 46], [-10.5, 80], [-9, 145], [-5, 210], [-3.5, 244.5], [30.5, 263]], EAST = [[66, -103], [83, -75], [83, -37], [88.5, -25.5], [79, -14], [64.5, -4], [64.5, 13], [69, 56], [74.5, 110], [106, 159], [126, 191.5], [127, 234.5], [95, 263]];
    const RIM = [...WEST, ...EAST.slice(1).reverse()], SEGS = RIM.map((p, i) => { const q = RIM[(i + 1) % RIM.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; return { p, q, l, u, out: [-u[1], u[0]], wet: i >= 2 && i < RIM.length - 2 }; }).slice(1, -1);
    const tools = (b, seed) => { const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; return { R, pick: l => l[Math.floor(R() * l.length)], quad: (m, pts, out = [0, 1, 0], lit = 0) => b.sheet(m, pts, Z4, out, 0, -lit) }; };
    X.push({ id: 'pier39', lon: PIER39[0], lat: PIER39[1], ex: 1, ry: 25.5, label: 'Pier 39', flat: true, core: 150, lids: [], mats: mats('p3Deck', 'p3DeckB', 'p3Edge', 'p3Pile', 'p3Under', 'p3Pave', 'p3Roof', 'p3RoofB', 'p3RoofC', 'p3RoofD', 'p3Wood', 'p3WoodD', 'p3WoodL', 'p3Blue', 'p3Red', 'p3Trim', 'p3Win', 'p3WinD', 'p3Sign', 'p3Let', 'p3Metal', 'p3MetalB', 'p3Cream', 'p3Sea', 'p3Hull', 'p3Navy', 'p3Glass', 'p3Mast', 'p3Float', 'p3Seal', 'p3SealL', 'p3SealD', 'p3Palm', 'p3Lamp', 'p3Flag', 'sfR1', 'sfR3', 'sfR4'),
      * build(b) {
        const land = window.M3D.land, hA = window.M3D.groundAt, o = land.proj(PIER39);
        yield; const g0 = hA(o[0], o[1]) * land.UNIT_M;
        yield; b.box('p3Under', 0, -90, 0, 1, 1, 1);   // (a foot far below: the model stands at the height of its own point, js/map3d/models.js icons)
        yield; b.push(b.frame(-10.4, -g0, 161.2, 0, 1)); {
          const { R, pick, quad } = tools(b, 39);
          yield; const G = (c, a) => { const p = b.X([c, 0, -a]); return hA(o[0] + p[0], o[1] + p[2]) * land.UNIT_M; };   // the ground as drawn there
          // ---- the deck: from its south-east corner up either side to the bay end; planks laid across, paving on the Embarcadero side
          yield; const along = (E, a) => { for (let i = 1; i < E.length; i++) if (a <= E[i][1]) { const [c0, a0] = E[i - 1], [c1, a1] = E[i]; return lerp(c0, c1, (a - a0) / (a1 - a0)); } return E[E.length - 1][0]; };
          yield; const paved = (c, a) => a < -30.5 - (c + 47.5) * 0.6476, H = (c, a) => paved(c, a) ? G(c, a) + 0.8 : Math.max(G(c, a) + 1, land.WATER ? 9 : 46);
          yield; { const as = [...new Set([...WEST, ...EAST].map(p => p[1]))].sort((p, q) => p - q), rows = []; as.forEach((a, i) => { if (!i) return; const p = as[i - 1], n = Math.max(1, Math.round((a - p) / 3)); for (let k = 0; k < n; k++) rows.push([lerp(p, a, k / n), lerp(p, a, (k + 1) / n)]); });
            yield* window.M3D.each(rows, 6, ([a, e], i) => { const l0 = along(WEST, a), l1 = along(WEST, e), r0 = along(EAST, a), r1 = along(EAST, e), n = Math.max(1, Math.ceil(Math.max(r0 - l0, r1 - l1) / 10));
              for (let k = 0; k < n; k++) { const c0 = lerp(l0, r0, k / n), c1 = lerp(l0, r0, (k + 1) / n), d0 = lerp(l1, r1, k / n), d1 = lerp(l1, r1, (k + 1) / n); quad(i % 2 ? 'p3Deck' : 'p3DeckB', [P(d0, e, H(d0, e)), P(d1, e, H(d1, e)), P(c1, a, H(c1, a)), P(c0, a, H(c0, a))]); } }); }
          yield; for (let i = 0; i < 14; i++) { const S = (t, e) => { const c = lerp(-47.5, 66, t) + e * -4, a = lerp(-29.5, -103, t) + e * -13; return P(c, a, e ? G(c, a) + 0.8 : H(c, a)); }; quad('p3Pave', [S(i / 14, 0), S((i + 1) / 14, 0), S((i + 1) / 14, 1), S(i / 14, 1)]); }
          yield; quad('p3Pave', [P(66, -103, H(66, -103)), P(62, -116, G(62, -116) + 0.8), P(90, -86, G(90, -86) + 0.8), P(83, -75, H(83, -75))]);   // (the pavement down to the Embarcadero's)
          // its edge, and under it a dark wall over the plinth's, set back, darker towards the water
          yield; for (const { p, q, l, out, wet } of SEGS) { const n = Math.max(1, Math.round(l / 12)), D3 = [out[0] * 400, 0, -out[1] * 400];
            for (let k = 0; k < n; k++) { const a = [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)], e = [lerp(p[0], q[0], (k + 1) / n), lerp(p[1], q[1], (k + 1) / n)], A = H(...a), E = H(...e), f = wet ? 2.4 : 1;
              const ew = (c, d) => [c[0] + out[0] * d, c[1] + out[1] * d];
              quad('p3Edge', [P(...ew(a, 0.9), A + 0.25), P(...ew(e, 0.9), E + 0.25), P(...ew(e, 0.9), E - f), P(...ew(a, 0.9), A - f)], D3); quad('p3Edge', [P(...ew(a, 0.9), A + 0.25), P(...ew(e, 0.9), E + 0.25), P(...ew(e, -0.5), E + 0.25), P(...ew(a, -0.5), A + 0.25)]);
              const back = (y0, y1, ao) => b.loft(wet ? 'p3Under' : 'p3Edge', [y0, y1].map((y, w) => [P(...ew(a, 0), w ? y1 : A + y), P(...ew(e, 0), w ? y1 : E + y), P(...ew(e, -0.3), w ? y1 : E + y), P(...ew(a, -0.3), w ? y1 : A + y)]), { flat: true, cap: false, ao });
              if (wet) { back(-1, -6, [1.25, 0.5]); back(land.WATER ? -13 : -50, -130, [0.5, 0.5]); } else back(-1, land.WATER ? -13 : 24, [1, 0.7]); } }   // (down past the water: the place's block, and the pier on it, rise when the place is picked)
          // ---- the buildings: walls, and a roof of shingle in courses; o: r the roof's rise, ax its ridge ('a' out to the bay, 'c' across), hip, ry
          yield; const GREY = ['p3Roof', 'p3RoofB', 'p3RoofC', 'p3RoofD'], WINS = [];
          yield; const slope = (m, p0, p1, q0, q1, out) => { const i = GREY.indexOf(m), L = (p, q, t) => [0, 1, 2].map(k => lerp(p[k], q[k], t)), n = i < 0 ? 1 : 3; for (let k = 0; k < n; k++) quad(k % 2 ? GREY[(i + 1) % 4] : m, [L(p0, q0, k / n), L(p1, q1, k / n), L(p1, q1, (k + 1) / n), L(p0, q0, (k + 1) / n)], out); };
          // a roof on the rectangle hc by ha (half sizes) round the frame's middle, its eaves at y
          yield; const roof = (m, hc, ha, y, r, ax, hip) => { const v = 0.7, a = hc + v, z = ha + v, lng = ax === 'a', w = lng ? a : z, L = lng ? z : a, k = hip ? Math.min(L, w) : 0, S = (s, t, h) => lng ? [s, h, t] : [t, h, s], D = (s, t) => lng ? [s * 400, 300, t * 400] : [t * 400, 300, s * 400];
            for (const s of [-1, 1]) { slope(m, S(s * w, -L, y - 0.3), S(s * w, L, y - 0.3), S(0, -L + k, y + r), S(0, L - k, y + r), D(s, 0)); quad('p3Trim', [S(s * w, -L, y - 0.3), S(s * w, L, y - 0.3), S(s * w, L, y - 0.95), S(s * w, -L, y - 0.95)], lng ? [s * 400, 0, 0] : [0, 0, s * 400]);
              if (hip) { slope(m, S(-w, s * L, y - 0.3), S(w, s * L, y - 0.3), S(0, s * (L - k), y + r), S(0, s * (L - k), y + r), D(0, s)); quad('p3Trim', [S(-w, s * L, y - 0.3), S(w, s * L, y - 0.3), S(w, s * L, y - 0.95), S(-w, s * L, y - 0.95)], lng ? [0, 0, s * 400] : [s * 400, 0, 0]); }
              else for (const t of [-1, 1]) quad('p3Trim', [S(t * w, s * L, y - 0.3), S(0, s * L, y + r), S(0, s * L, y + r - 0.9), S(t * w, s * L, y - 1.1)], lng ? [0, 0, s * 400] : [s * 400, 0, 0]); } };
          yield; const house = (c0, c1, a0, a1, h, m, o = {}) => { const cc = (c0 + c1) / 2, ca = (a0 + a1) / 2, hc = (c1 - c0) / 2, ha = (a1 - a0) / 2, r = (o.r == null ? 3 : o.r) * HX, ax = o.ax || (ha > hc ? 'a' : 'c'), y0 = o.y || H(cc, ca), y = y0 + h * HX;
            b.place(cc, 0, -ca, o.ry || 0, 1, () => {
              b.box(m, 0, y0 - 5, 0, 2 * hc, 2 * ha, y - y0 + 5, { cap: false }); roof(o.roof || pick(GREY), hc, ha, y, r, ax, o.hip);
              if (!o.hip) for (const s of [-1, 1]) { const t = ax === 'a' ? [[-hc, y, s * ha], [hc, y, s * ha], [0, y + r - 0.4, s * ha]] : [[s * hc, y, -ha], [s * hc, y, ha], [s * hc, y + r - 0.4, 0]]; quad(m, [t[0], t[1], t[2], t[2]], ax === 'a' ? [0, 0, s * 400] : [s * 400, 0, 0]); }
              if (!o.blind) WINS.push([b.M.clone(), hc, ha, y0, y, o]); }); };
          // west of the court, from the bay back to the Embarcadero (OpenStreetMap's K, J, I, G, H, F, E, C, D, B)
          yield; house(17, 44, 216, 242.5, 8, 'p3Wood', { hip: true, r: 4.6 }); house(4.5, 24, 206.5, 229, 7, 'p3Blue', { ax: 'c', r: 4 }); house(10.5, 29, 202.5, 214, 6, 'p3WoodL', { ax: 'a', r: 3.6 }); house(38, 48.5, 217.5, 234.5, 6.4, 'p3Red', { ax: 'a', r: 3 });
          yield; house(13.5, 33, 191, 200.5, 6, 'p3WoodD', { ax: 'c' }); house(12.5, 34, 181, 190.5, 6.8, 'p3Blue', { ax: 'c', r: 3.4 }); house(8, 23, 167, 179.3, 6, 'p3WoodL', { ax: 'a', r: 3.6 });
          yield; house(7.2, 19, 139, 163.5, 7.2, 'p3Wood', { ax: 'a', r: 3.6 }); house(8, 30, 125.5, 141.5, 8.2, 'p3WoodD', { hip: true, r: 4.4 }); house(1.8, 11, 111, 135.5, 6, 'p3WoodL', { ax: 'a' }); house(25.2, 36, 148.5, 168, 6, 'p3Red', { ax: 'a', r: 3.4 });
          yield; house(7, 24, 93, 108.5, 7, 'p3Blue', { ax: 'a', r: 4 }); house(13.6, 24.4, 107, 119.5, 6, 'p3Wood', { ax: 'a', r: 3 }); house(0, 18.8, 80.5, 91.5, 6.4, 'p3WoodL', { ax: 'c', r: 3.4 }); house(0.5, 16, 70, 81, 7, 'p3WoodD', { ax: 'c', r: 3.6 });
          yield; house(0, 12.5, 37, 60, 6.4, 'p3Wood', { ax: 'a', r: 3.6 }); house(14, 26.2, 43, 65.5, 7, 'p3Red', { hip: true, r: 3.6 }); house(9.5, 27.5, 21.5, 38, 7, 'p3WoodL', { ax: 'c', r: 4 }); house(4.8, 22, 13, 25, 5.6, 'p3Blue', { ax: 'a', r: 3.6 });
          // east of it (M, L, N, O, P)
          yield; house(66, 104.5, 205, 240.5, 11, 'p3Red', { hip: true, r: 6 }); house(59, 79, 221.5, 238, 8, 'p3Wood', { ax: 'c', r: 4 }); house(75, 101, 175, 206, 9, 'p3Wood', { ax: 'a', r: 5 }); house(66.6, 82.5, 183, 196, 7, 'p3WoodL', { ax: 'c', r: 3.4 }); house(57.5, 74.5, 199.5, 217.5, 7, 'p3Blue', { hip: true, r: 4 });
          yield; house(39, 52, 101.3, 126, 6.6, 'p3WoodD', { ax: 'a', r: 3.6 }); house(34, 48.4, 41, 63, 7, 'p3Blue', { ax: 'a', r: 3.6 }); house(33, 50, 62, 81, 8.4, 'p3Wood', { ax: 'c', r: 4.4 }); house(36.6, 50.4, 80, 97.2, 6.6, 'p3WoodL', { ax: 'a', r: 3.6 });
          // N, the big restaurant: a round front to the marina under a skirt of roof, two rows of white-framed panes, a hipped roof behind
          yield; { const y0 = H(62, 152), yA = y0 + 9 * HX, arc = d => [[48, 131.5], ...Array.from({ length: 8 }, (_, i) => { const t = -Math.PI / 2 + i / 7 * Math.PI / 2; return [55 + Math.cos(t) * (19 + d), 151 + Math.sin(t) * (19.6 + d)]; }), [74 + d, 166], [48, 172.5]], rg = (d, y) => arc(d).map(([c, a]) => P(c, a, y));
            b.loft('p3Cream', [rg(0, y0 - 5), rg(0, yA)], { flat: true, cap: false }); b.loft('p3Roof', [rg(1.2, yA - 0.3), rg(-5, yA + 3 * HX)], { flat: true }); b.loft('p3Trim', [rg(1.2, yA - 1.1), rg(1.2, yA - 0.3)], { flat: true, cap: false });
            for (let i = 1; i < 10; i++) { const f = arc(0.15), [p, q] = [f[i], f[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), out = [(q[1] - p[1]) * 400, 0, (q[0] - p[0]) * 400], n = Math.max(1, Math.round(l / 3)); for (const [h0, h1] of [[1, 3.8], [5.2, 8.2]]) for (let k = 0; k < n; k++) { const a = (k + 0.14) / n, e = (k + 0.86) / n; quad('p3Win', [P(lerp(p[0], q[0], a), lerp(p[1], q[1], a), y0 + h0 * HX), P(lerp(p[0], q[0], e), lerp(p[1], q[1], e), y0 + h0 * HX), P(lerp(p[0], q[0], e), lerp(p[1], q[1], e), y0 + h1 * HX), P(lerp(p[0], q[0], a), lerp(p[1], q[1], a), y0 + h1 * HX)], out, 0.75); } }
            house(49, 67, 137, 172, 11, 'p3WoodL', { hip: true, r: 4, y: y0, blind: true }); }
          // the Embarcadero end: Fog Harbor and the shop before it (A), the theatre and shops of Q
          yield; house(-16.3, 4.7, -12, 18.5, 7, 'p3Wood', { ry: -34, hip: true, r: 4.6 }); house(-31.5, -18, -28, -13.5, 6, 'p3WoodL', { ry: -34, ax: 'a', r: 3.6 });
          yield; house(14, 38, -38, -14, 10.5, 'p3WoodD', { ry: -34, hip: true, r: 3.6 }); house(33, 49, -16, 12.5, 9, 'p3Red', { ax: 'a', r: 4 });
          // the white many-sided pavilion at the corner, its low tent roof, lantern and flag, the mural of the bay round its foot
          yield; const V = [15, -50], vy = H(...V), ring = (r, y) => b.circ(V[0], y, -V[1], r, 12, Math.PI / 12);
          yield; b.loft('p3Cream', [ring(14.2, vy - 5), ring(14.2, vy + 9 * HX)], { flat: true, cap: false }); b.loft('p3Sea', [ring(14.35, vy + 0.6), ring(14.35, vy + 5 * HX)], { flat: true, cap: false }); b.loft('p3Trim', [ring(15.4, vy + 8.6 * HX), ring(15.4, vy + 9.4 * HX), ring(4, vy + 13 * HX)], { flat: true }); b.loft('p3Win', [ring(3, vy + 12.6 * HX), ring(3, vy + 14.4 * HX)], { flat: true, lit: 0.8, cap: false }); b.loft('p3Trim', [ring(3.9, vy + 14.4 * HX), ring(0.2, vy + 16.6 * HX)], { flat: true });
          // the Aquarium of the Bay: a deep blue ground floor, cream above, sheds of blue metal roof at two heights
          yield; { const metal = { ry: -34, roof: 'p3Metal', blind: true }; house(45, 76, -86, -52, 8.6, 'p3Cream', { ...metal, ry: 0, ax: 'a', r: 3.6 }); house(57, 78, -56, -24, 10.6, 'p3Cream', { ...metal, ry: 0, ax: 'c', r: 4, roof: 'p3MetalB' });
            const y = H(60.5, -69); b.box('p3Sign', 60.5, y - 5, 69, 32, 35, 5 + 4 * HX, { cap: false }); b.box('p3Trim', 60.5, y + 4 * HX, 69, 32.4, 35.4, 0.7); b.box('p3Sign', 67.5, y - 5, 40, 22, 33, 5 + 4 * HX, { cap: false });
            for (let i = 0; i < 8; i++) for (const s of [-1, 1]) quad(R() < 0.7 ? 'p3Win' : 'p3WinD', [[60.5 + s * 15.7, y + 5.4 * HX, 53.4 + i * 4.1], [60.5 + s * 15.7, y + 5.4 * HX, 55.8 + i * 4.1], [60.5 + s * 15.7, y + 7.4 * HX, 55.8 + i * 4.1], [60.5 + s * 15.7, y + 7.4 * HX, 53.4 + i * 4.1]], [s * 400, 0, 0], 0.7);
            for (let i = 0; i < 7; i++) quad(R() < 0.7 ? 'p3Win' : 'p3WinD', [[47.3 + i * 4, y + 5.4 * HX, 86.2], [49.8 + i * 4, y + 5.4 * HX, 86.2], [49.8 + i * 4, y + 7.4 * HX, 86.2], [47.3 + i * 4, y + 7.4 * HX, 86.2]], [0, 0, 400], 0.7); }
          // the carousel: two decks under a striped tent
          yield; { const c = 47.5, a = 187.5, y = H(c, a), n = 16; b.cyl('p3Trim', c, y, -a, 5.6, 5.6, 0.8, n); b.cyl('p3Lamp', c, y + 0.8, -a, 2.4, 2.4, 7 * HX, 10, { cap: false, lit: 0.9 }); b.cyl('sfR3', c, y + 4.4 * HX, -a, 5.5, 5.5, 0.7, n, { cap0: true });
            for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * Math.PI * 2; b.box(i % 2 ? 'sfR1' : 'p3Flag', c + Math.cos(t) * 4.2, y + 0.8, -a + Math.sin(t) * 4.2, 0.9, 0.9, 7 * HX, { cap: false }); }
            for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, u = (i + 1) / n * Math.PI * 2, Q = (r, h, w) => [c + Math.cos(w) * r, y + h * HX, -a + Math.sin(w) * r], out = [Math.cos((t + u) / 2) * 400, 500, Math.sin((t + u) / 2) * 400], m = i % 2 ? 'p3Trim' : 'p3Flag'; quad(m, [Q(6.6, 7.8, t), Q(6.6, 7.8, u), Q(2.2, 10.4, u), Q(2.2, 10.4, t)], out, 0.25); quad(i % 2 ? 'sfR3' : 'sfR1', [Q(6.6, 7.8, t), Q(6.6, 7.8, u), Q(6.6, 6.9, u), Q(6.6, 6.9, t)], [out[0], 0, out[2]], 0.5); quad(m, [Q(2.2, 10.4, t), Q(2.2, 10.4, u), Q(0, 14, u), Q(0, 14, u)], out, 0.25); }
            b.light(P(c, a, y + 7), 'gold', 1.6); }
          // the entrance: a blue PIER 39 board on two posts over the way in, white letters lit by night; the same on the pavilion
          yield; const FONT = { P: [7, 5, 7, 4, 4], I: [1, 1, 1, 1, 1], E: [7, 4, 6, 4, 7], R: [7, 5, 6, 5, 5], 3: [7, 1, 3, 1, 7], 9: [7, 5, 7, 1, 7] };
          yield; const word = (s, x, y, z, q) => { let w = 0; const L = [...s].map(k => { const at = w; w += k === ' ' ? 2 : k === 'I' ? 2 : 4; return [k, at]; }); w -= 1; for (const [k, at] of L) if (FONT[k]) FONT[k].forEach((bits, r) => { const n = k === 'I' ? 1 : 3; for (let i = 0; i < n; i++) if (bits >> (n - 1 - i) & 1) { let j = i; while (j + 1 < n && bits >> (n - 2 - j) & 1) j++; const x0 = x + (at + i - w / 2) * q, x1 = x + (at + j + 1 - w / 2) * q, y0 = y + (4 - r) * q; quad('p3Let', [[x0, y0, z], [x1, y0, z], [x1, y0 + q * 1.02, z], [x0, y0 + q * 1.02, z]], [0, 0, 400], 1.1); i = j; } }); };
          yield; b.place(-11.5, 0, 36, -34, 1, () => { const y = H(-11.5, -36); for (const s of [-1, 1]) { b.box('p3Wood', s * 12.4, y - 4, 0, 1.7, 1.7, 4 + 13.4 * HX); b.box('p3Trim', s * 12.4, y + 13.4 * HX, 0, 2.3, 2.3, 0.7); } b.box('p3Trim', 0, y + 7.2 * HX, 0, 24, 0.9, 5.6 * HX); b.box('p3Sign', 0, y + 7.5 * HX, 0, 23.2, 1.3, 5 * HX); word('PIER 39', 0, y + 8.05 * HX, 0.8, 0.98); });
          yield; b.place(V[0], 0, -V[1], -15, 1, () => { b.box('p3Sign', 0, vy + 5.4 * HX, 14, 13, 1, 3 * HX); word('PIER 39', 0, vy + 5.8 * HX, 14.6, 0.52); });
          // from here on what is small from afar: drawn only close in (js/map3d.js, lmSmall: the vertices up to here are drawn always)
          yield; window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { pier39: b.pos.length / 3 });
          // the piles before the wall, a beam along them and cross-braces, every other bay
          yield; for (const { p, u, l, out, wet } of SEGS) { if (!wet) continue; yield; const n = Math.max(1, Math.round(l / 6.5)), Q = (d, h, w) => { const c = p[0] + u[0] * d + out[0] * w, a = p[1] + u[1] * d + out[1] * w; return P(c, a, h); }, D3 = [out[0] * 400, 0, -out[1] * 400];
            for (let k = 0; k < n; k++) { if (k % 6 === 5) yield; const d = (k + 0.5) * l / n, q = Q(d, 0, 0.55), h = H(p[0] + u[0] * d, p[1] + u[1] * d) - 2; b.cyl('p3Pile', q[0], -130, q[2], 0.95, 0.8, h + 130, 5, { cap: false });
              if (k < n - 1) { const e = d + l / n; if (k % 2 === 0) for (const [y0, y1] of [[6, h - 4], [h - 4, 6]]) quad('p3Pile', [Q(d, y0 - 0.4, 0.5), Q(e, y1 - 0.4, 0.5), Q(e, y1 + 0.4, 0.5), Q(d, y0 + 0.4, 0.5)], D3); } }
            for (const y of [-88, -58, -28, 13, 28]) quad('p3Pile', [Q(0, y, 0.6), Q(l, y, 0.6), Q(l, y + 0.9, 0.6), Q(0, y + 0.9, 0.6)], D3); }
          // the rail round the deck
          yield; for (const { p, u, l, out, wet } of SEGS) { if (!wet) continue; const n = Math.max(1, Math.round(l / 5)), Q = (d, dh) => { const c = p[0] + u[0] * d + out[0] * 0.3, a = p[1] + u[1] * d + out[1] * 0.3; return P(c, a, H(c, a) + dh); }; for (let k = 0; k < n; k++) { if (k % 6 === 0) yield; const d = k * l / n, e = (k + 1) * l / n; for (const s of [-400, 400]) quad('p3Trim', [Q(d, 1.35), Q(e, 1.35), Q(e, 1.65), Q(d, 1.65)], [out[0] * s, 0, -out[1] * s]); b.box('p3Trim', Q(d, 0)[0], Q(d, 0)[1], Q(d, 0)[2], 0.3, 0.3, 1.6, { cap: false }); } }
          // windows in white frames, two rows, the lower ones shopfronts under awnings here and there
          yield; for (const [m4, hc, ha, y0, y, o] of WINS) { yield; b.stack.push(b.M.clone()); b.M.copy(m4);
            for (const [L, D, at] of [[hc, ha, (s, h, d) => [s, h, ha + d]], [hc, ha, (s, h, d) => [s, h, -ha - d]], [ha, hc, (s, h, d) => [hc + d, h, s]], [ha, hc, (s, h, d) => [-hc - d, h, s]]]) { const z = at(0, 0, 400), out = [z[0], 0, z[2]], n = Math.max(2, Math.round(L * 2 / 3.6)), up = (y - y0) / HX > 5.8, q = (m, s0, s1, h0, h1, d, lit) => quad(m, [at(s0, h0, d), at(s1, h0, d), at(s1, h1, d), at(s0, h1, d)], out, lit);
              if (up) q('p3Trim', -L, L, y0 + 3.55 * HX, y0 + 3.85 * HX, 0.12, 0);
              for (let i = 0; i < n; i++) { const s = (i + 0.5) / n * 2 * L - L, w = L / n * 0.62, lit = R() < 0.75; q('p3Trim', s - w - 0.22, s + w + 0.22, y0 + 0.3, y0 + 3.1 * HX, 0.08, 0); q(lit ? 'p3Win' : 'p3WinD', s - w, s + w, y0 + 0.7, y0 + 2.9 * HX, 0.16, lit ? 0.8 : 0);
                if (up) { const e = R() < 0.55, w2 = w * 0.7; q('p3Trim', s - w2 - 0.22, s + w2 + 0.22, y0 + 4.3 * HX, y - 0.9, 0.08, 0); q(e ? 'p3Win' : 'p3WinD', s - w2, s + w2, y0 + 4.5 * HX, y - 1.15, 0.16, e ? 0.65 : 0); }
                if (R() < 0.3) quad(pick(['sfR1', 'p3Flag', 'sfR3', 'sfR4']), [at(s - w - 0.4, y0 + 3.2 * HX, 0.1), at(s + w + 0.4, y0 + 3.2 * HX, 0.1), at(s + w + 0.4, y0 + 2.4 * HX, 1.7), at(s - w - 0.4, y0 + 2.4 * HX, 1.7)], [out[0], 300, out[2]]); } }
            b.M.copy(b.stack.pop()); }
          // the upper walk along the court and the two bridges over it, with stairs down
          yield; const walk = (c0, a0, c1, a1, w) => { const l = Math.hypot(c1 - c0, a1 - a0), u = [(c1 - c0) / l, (a1 - a0) / l], n = [-u[1] * w / 2, u[0] * w / 2], y = Math.max(H(c0, a0), H(c1, a1)) + 3.7 * HX, k = Math.max(2, Math.round(l / 5)), Q = (t, s, h) => P(lerp(c0, c1, t) + n[0] * s, lerp(a0, a1, t) + n[1] * s, y + h);
            quad('p3Deck', [Q(0, -1, 0), Q(1, -1, 0), Q(1, 1, 0), Q(0, 1, 0)]); for (const s of [-1, 1]) { const D3 = [n[0] * s * 400, 0, -n[1] * s * 400]; quad('p3Edge', [Q(0, s, 0), Q(1, s, 0), Q(1, s, -0.7), Q(0, s, -0.7)], D3); for (const f of [-1, 1]) quad('p3Trim', [Q(0, s, 1.1), Q(1, s, 1.1), Q(1, s, 1.4), Q(0, s, 1.4)], D3.map(v => v * f)); for (let i = 0; i <= k; i++) { const p = Q(i / k, s * 0.94, 0); b.box('p3WoodD', p[0], p[1] - 4.8, p[2], 0.4, 0.4, 6.2, { cap: false }); } } };
          yield; walk(25.6, 95, 25.6, 121, 2.4); walk(32, 126, 32, 146, 2.6); walk(37.4, 100, 37.4, 126, 2.4); walk(47, 133, 47, 172, 2.4); walk(27.6, 44, 27.6, 65, 2.4); walk(32.2, 42, 32.2, 62, 2.2); walk(26, 108, 37.5, 108, 3); walk(27.6, 54, 32.2, 54, 3); walk(33.5, 143, 46, 143, 3);
          yield; for (const [c, a, d] of [[29, 99, -1], [40.5, 146, 1], [30, 69, 1], [44, 175.5, 1]]) { const y = H(c, a), top = 3.7 * HX, n = 7; for (let i = 0; i < n; i++) b.box(i % 2 ? 'p3Deck' : 'p3DeckB', c, y, -(a + d * i * 0.95), 2.6, 0.95, top * (n - i) / n); }
          // flags: along the way in, round the deck and on the ridges
          yield; const flag = (c, a, y, h, m, l = 3) => { const t = y + h * HX; b.cyl('p3Trim', c, y - 1, -a, 0.17, 0.12, h * HX + 1, 4, { cap: false }); for (const f of [-1, 1]) { quad(m, [[c, t, -a], [c + l * 0.55, t + 0.25, -a - 0.5], [c + l * 0.55, t - 1.65, -a - 0.5], [c, t - 1.9, -a]], [0, 0, f * 400]); quad(m === 'p3Flag' ? 'p3Let' : m, [[c + l * 0.55, t + 0.25, -a - 0.5], [c + l, t - 0.05, -a], [c + l, t - 1.95, -a], [c + l * 0.55, t - 1.65, -a - 0.5]], [0, 0, f * 400]); } };
          yield; for (const i of [0, 1, 2, 3, 4, 5, 9, 11, 13]) { const c = -44 + i * 7.6, a = -35.5 - i * 5; flag(c, a, H(c, a), 9.5, i % 3 === 1 ? 'sfR3' : 'p3Flag', 4); }
          yield; for (const [c, a, m] of [[-7, 60, 'p3Flag'], [-6, 104, 'sfR1'], [-5, 150, 'p3Flag'], [-1, 200, 'sfR3'], [2, 240, 'p3Flag'], [40, 259, 'p3Flag'], [56, 259, 'sfR1'], [72, 259, 'p3Flag'], [120, 232, 'p3Flag'], [118, 200, 'sfR3'], [94, 160, 'p3Flag'], [68, 112, 'sfR1'], [63, 66, 'p3Flag'], [60, 22, 'sfR3']]) { yield; flag(c, a, H(c, a), 10, m); }
          yield; for (const [c, a, h] of [[30, 229, 12.4], [85, 223, 16.6], [58, 154, 14.6], [20, 134, 12.4], [40, 73, 12.4], [18, 30, 10.8], [26, -26, 14]]) flag(c, a, H(c, a) + h * HX, 5, c > 80 || c === 26 ? 'sfR1' : 'p3Flag', 3.4);
          yield; flag(V[0], V[1], vy + 16.4 * HX, 5, 'sfR1', 4);
          // lamps on the way out through the court and round the deck
          yield; const lamp = (c, a, big) => { const y = H(c, a); b.cyl('p3WoodD', c, y, -a, 0.2, 0.14, 4.4 * HX, 4, { cap: false }); b.lathe('p3Lamp', c, -a, [[0.2, y + 4.3 * HX], [0.6, y + 4.7 * HX], [0.45, y + 5.2 * HX], [0, y + 5.4 * HX]], 6, { cap: false, lit: 1.3 }); b.light(P(c, a, y + 4.8 * HX), 'warm', big ? 0.8 : 0.45); };
          yield; for (const [c, a] of [[30, 20], [30, 38], [29.5, 72], [31, 90], [31.5, 116], [40.5, 134], [42, 152], [41, 168], [38, 192], [54, 192], [53, 212], [54, 236], [54, 252], [2, -8]]) lamp(c, a, true);
          yield; for (const [c, a] of [[-6, 70], [-5, 122], [-2, 176], [0, 222], [18, 250], [84, 256], [118, 214], [108, 170], [76, 122], [64, 80], [60, 34], [-34, -30], [-14, -52], [30, -76]]) lamp(c, a);
          // people, thickest in the court and at the way in
          yield; { const spots = [[30, 0, 6, 90, 60], [42, 178, 9, 14, 34], [55, 226, 3, 26, 16], [-18, -44, 18, 9, 40], [40, 256, 30, 3, 14], [-5, 190, 2.5, 50, 26]]; for (const [c, a, w, l, n] of spots) for (let i = 0; i < n; i++) { if (i % 10 === 0) yield; const pc = c + (R() - 0.5) * 2 * w * 0.5, pa = w === 6 ? a + R() * l : a + (R() - 0.5) * 2 * l, y = H(pc, pa); b.cyl(pick(['sfR1', 'p3Flag', 'p3Trim', 'sfR3', 'p3Navy', 'sfR4']), pc, y, -pa, 0.42, 0.3, 1.5 * HX, 3, { cap: false }); b.cyl('p3SealL', pc, y + 1.5 * HX, -pa, 0.3, 0.05, 0.7, 3, { cap: false }); } }
          // parasols and tables on the wide walks over the marina
          yield; for (const [c, a] of [[89, 158], [95, 164], [101, 170], [83, 152], [84, 141], [78, 134], [73, 126], [67, 118], [112, 188], [113, 197], [114, 224], [112, 233], [104, 247], [62, 96], [60, 84], [58, 50], [57, 38], [8, 249], [-3, 172], [-4, 160]]) { yield; const y = H(c, a), t = R() * 2; b.cyl('p3Trim', c, y, -a, 0.12, 0.12, 3.4, 3, { cap: false }); b.cyl('p3WoodL', c, y + 0.9, -a, 0.9, 0.9, 0.15, 6); b.lathe(pick(['p3Flag', 'p3Trim', 'sfR1']), c, -a, [[2.1, y + 3], [0, y + 4.1]], 8, { cap: false }); }
          // palms along the Embarcadero
          yield; for (const [c, a] of [[-40, -42], [-24, -56], [-6, -67], [12, -78], [32, -90], [48, -99], [86, -30]]) { yield; const y = H(c, a), h = 9 * HX; b.cyl('p3Pile', c, y - 1, -a, 0.45, 0.3, h + 1, 5, { cap: false }); for (let i = 0; i < 9; i++) { const t = i / 9 * Math.PI * 2, x = Math.cos(t), z = Math.sin(t), W = [-z * 0.55, x * 0.55], q = (r, k, d) => [c + x * r + W[0] * k, y + h + d, -a + z * r + W[1] * k]; quad('p3Palm', [q(0, -0.6, 0.3), q(2.2, -1.4, 1), q(2.2, 1.4, 1), q(0, 0.6, 0.3)]); quad('p3Palm', [q(2.2, -1.4, 1), q(4.2, -0.2, -1.2), q(4.2, 0.2, -1.2), q(2.2, 1.4, 1)]); } b.lathe('p3Palm', c, -a, [[0.9, y + h - 0.8], [1.2, y + h + 0.2], [0, y + h + 0.9]], 5, { cap: false }); }
        } b.pop();
      } });
    // the two marinas and the sea lions' floats: a model of their own, on the water, so that they stay there when the place's block rises under the pier (it has no
    // name of its own, and clears nothing round it); all of it but its first box is drawn only close in
    window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { pier39boats: true });
    X.push({ id: 'pier39boats', lon: WATER[0], lat: WATER[1], ex: 1, ry: 25.5, label: '', flat: true, core: 150, lids: [], mats: mats('p3Deck', 'p3Edge', 'p3Pile', 'p3Trim', 'p3Hull', 'p3Navy', 'p3Glass', 'p3Mast', 'p3Float', 'p3Flag', 'p3Seal', 'p3SealL', 'p3SealD'),
      * build(b) {
        const land = window.M3D.land, o = land.proj(WATER), g0 = window.M3D.groundAt(o[0], o[1]) * land.UNIT_M;
        yield; b.box('p3Pile', 0, -40, 0, 1, 1, 1); window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { pier39boats: b.pos.length / 3 });
        yield; b.push(b.frame(-150.1, -g0, 105.7, 0, 1)); {
          const { R, pick, quad } = tools(b, 41);
          // the lower walk by the water, where the docks begin (left out where the sea lions' floats lie)
          yield; for (const { p, u, l, out, wet } of SEGS) { if (!wet || p[1] < 40 && p[0] < 0 || p[1] > 140 && p[0] < 20 && p[0] > -10 && u[1] > 0) continue; yield; const LW = land.WATER ? 2.4 : 0, Q = (d, h, w) => P(p[0] + u[0] * d + out[0] * w, p[1] + u[1] * d + out[1] * w, h && h - LW), D3 = [out[0] * 400, 0, -out[1] * 400], n = Math.max(1, Math.round(l / 5));
            quad('p3Deck', [Q(-0.8, 6.4, 0.8), Q(l + 0.8, 6.4, 0.8), Q(l + 0.8, 6.4, 5), Q(-0.8, 6.4, 5)]); quad('p3Edge', [Q(-0.8, 6.4, 5), Q(l + 0.8, 6.4, 5), Q(l + 0.8, 5, 5), Q(-0.8, 5, 5)], D3); for (const f of [-400, 400]) quad('p3Trim', [Q(0, 7.7, 4.9), Q(l, 7.7, 4.9), Q(l, 8, 4.9), Q(0, 8, 4.9)], [out[0] * f, 0, -out[1] * f]);
            for (let k = 0; k <= n; k++) { const q = Q(k * l / n, 0, 4.8); b.cyl('p3Pile', q[0], -3, q[2], 0.4, 0.4, 11 - LW, 4, { cap: false }); } }
          // ---- the marinas: fingers off the docks the coast draws (js/map3d/coast.js), a boat in most berths. A dock: its two ends (metres east and south of
          // the first point of the outlines' frame), the berth's width, the fingers' length, the sides
          
          yield; const boat = (c, a, ry, L, sail) => b.place(c, 0, -a, ry, 1, () => { const w = L * (sail ? 0.14 : 0.17), m = R() < 0.82 ? 'p3Hull' : 'p3Navy', ring = (k, y) => [[-L / 2, y, -w * k], [L * 0.12, y, -w * k], [L / 2 * (0.86 + k * 0.14), y, 0], [L * 0.12, y, w * k], [-L / 2, y, w * k]];
            b.loft(m, [ring(0.7, 0.1), ring(1, 4.2)], { flat: true, cap: false }); b.loft('p3Hull', [ring(1.04, 4.2), ring(1, 4.7)], { flat: true });
            if (sail) { b.box('p3Trim', -L * 0.02, 4.6, 0, L * 0.36, w * 1.1, 0.9); b.cyl('p3Mast', L * 0.1, 4.6, 0, 0.17, 0.12, L * 1.25 * HX, 3, { cap: false }); b.beam(R() < 0.75 ? 'p3Flag' : 'p3Trim', [L * 0.08, 6.9, 0], [-L * 0.36, 6.8, 0], 0.7, 0.8, { cap0: false }); }
            else { b.box('p3Glass', -L * 0.04, 4.6, 0, L * 0.42, w * 1.45, 1.5, { cap: false }); b.box('p3Hull', -L * 0.06, 6.1, 0, L * 0.5, w * 1.6, 0.4); if (L > 12) { b.box('p3Glass', -L * 0.06, 6.5, 0, L * 0.24, w * 1.1, 1.1, { cap: false }); b.box('p3Hull', -L * 0.08, 7.6, 0, L * 0.3, w * 1.3, 0.35); } } });
          yield; const dock = function* (x0, z0, x1, z1, s, l, sides, k0 = 0) { const p = FR(x0, z0), q = FR(x1, z1), D = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / D, (q[1] - p[1]) / D], n = Math.floor(D / s), ang = Math.atan2(u[1], u[0]) / D2R;
            for (const sd of sides) { const v = [-u[1] * sd, u[0] * sd], at = (d, w) => [p[0] + u[0] * d + v[0] * w, p[1] + u[1] * d + v[1] * w];
              for (let i = 0; i <= n; i++) { if (i % 4 === 0) yield; const e = at(i * s, 4 + l / 2); b.box('p3Float', e[0], land.WATER ? 0.3 : 1.4, -e[1], 1.1, l, land.WATER ? 1.5 : 2.5, { ry: ang }); if (i % 2 === 0) { const t = at(i * s, 4.4 + l); b.cyl('p3Pile', t[0], -2, -t[1], 0.38, 0.38, 9.5, 4); }
                if (i < n && i >= k0 && R() < 0.88) { const sail = R() < 0.5, L = Math.min(l * 1.02, s * 2.1) * (0.82 + R() * 0.24), m = at((i + 0.5) * s, 5.2 + L / 2); boat(m[0], m[1], ang + 90 * (R() < 0.75 ? -sd : sd), L, sail); } } } };
          yield; yield* dock(8, -260, 122, -240, 7.1, 14, [-1]); yield* dock(8, -206, 124, -186, 7.1, 13.5, [1, -1]); yield* dock(3, -149, 136, -126, 6.3, 12.5, [1, -1]); yield* dock(10, -99, 152, -75, 5.6, 11.5, [1, -1]); yield* dock(36, -52, 170, -28, 5.1, 11, [1, -1]); yield* dock(82, 1, 180, 16, 5.1, 10.5, [1, -1]); { const p = FR(136, 9.3), q = FR(181, 16.2); { const y = land.WATER ? 1.1 : 3.2; b.beam('p3Float', P(...p, y), P(...q, y), 3, 1.4); } }
          yield; yield* dock(-88, -131, -139, -107, 7.2, 14.5, [1, -1]); yield* dock(-66, -78, -99, -62, 6.4, 13, [1, -1]);
          // ---- K-Dock: the floats off the west side where the sea lions lie, piled up, a few with their heads raised; posts between
          yield; const KD = [-48, 201, 15, -53, 201, 21, -44, 201, 6, -40, 201, -1, -37, 201, -2, -33, 201, -6, -29, 201, -12, -29, 208, 9, -32, 208, 9, -36, 207, 7, -40, 207, 12, -44, 207, 7, -48, 207, 10, -51, 208, 4, -52, 215, -14, -46, 214, 17, -43, 214, 8, -39, 214, 0, -35, 215, -1, -31, 214, 0, -28, 215, 6, -27, 222, 11, -31, 222, 6, -35, 222, -2, -39, 222, 6, -42, 222, 4, -46, 222, 1, -39, 229, -16, -36, 230, -17, -30, 230, 4, -24, 231, -5, -18, 232, -2, -14, 232, 2, -9, 233, 11, -10, 225, 3, -10, 218, 0, -13, 218, 0, -14, 210, -4, -10, 209, -6, -18, 209, -4, -18, 202, 7, -14, 202, 3, -9, 201, -6];
          yield; const lion = (x, z, t, L, up, m) => { const u = Math.cos(t), v = Math.sin(t), F = 2.3, ring = (d, y, r, k = 0.8) => Array.from({ length: 5 }, (_, i) => { const q = i / 5 * Math.PI * 2, s = Math.cos(q) * r; return [x + u * d - v * s, y + Math.sin(q) * r * k, z + v * d + u * s]; });
            const r = L * 0.19; b.loft(m, up ? [ring(-L * 0.5, F + 0.1, 0.08), ring(-L * 0.18, F + r * 0.8, r), ring(L * 0.14, F + r * 1.5, r * 0.95), ring(L * 0.26, F + r * 3.6, r * 0.55), ring(L * 0.42, F + r * 4.1, r * 0.3)] : [ring(-L * 0.5, F + 0.1, 0.1), ring(-L * 0.1, F + r * 0.75, r), ring(L * 0.25, F + r * 0.7, r * 0.75), ring(L * 0.5, F + r * 0.6, r * 0.32)]); };
          yield; for (let i = 0; i < KD.length; i += 3) { yield; const [c, a, d] = [KD[i], KD[i + 1], KD[i + 2]], n = R() < 0.1 ? 0 : 2 + Math.floor(R() * 2.3); b.place(c, 0, -a, -d, 1, () => { b.box('p3Float', 0, 0.9, 0, 3, 6.3, 1.4); b.box('p3Pile', 0, 0.2, 0, 2.7, 6, 0.7, { cap: false });
            for (let k = 0; k < n; k++) lion((R() - 0.5) * 1.1, (k + 0.5) / n * 5.6 - 2.8, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.9, 3.1 + R() * 0.9, R() < 0.24, pick(['p3Seal', 'p3Seal', 'p3SealL', 'p3SealD'])); }); }
          yield; for (const [c, a] of [[-55.5, 205], [-55, 218], [-46, 226], [-42, 204.5], [-33.5, 218], [-25, 205], [-24.5, 218], [-24, 226], [-6, 205], [-6, 221], [-15.5, 206], [-20, 226]]) { b.cyl('p3Pile', c, -3, -a, 0.55, 0.5, 11, 6, { cap: false }); b.cyl('p3Trim', c, 8, -a, 0.55, 0.1, 0.5, 6, { cap: false }); }
        } b.pop();
      } });
  }
  if (PIER39_OLD) X.push({ id: 'pier39', lon: -122.4064, lat: 37.8089, ex: 3.3, ry: 5, label: 'Pier 39', mats: mats('sfWood', 'sfR1', 'sfR3', 'sfR5'),
    // Pier 39: two rows of two-storey weathered-timber shops down the pier under brown shingle roofs, flags along the walk, the double-decker carousel near the end, the sea lions hauled out on the K-dock floats in the marina on the west side, the PIER 39 sign at the entrance
    build(b) {
      b.box('sfWood', -0.5, -20, 0, 17, 106, 20.8);
      b.box('lagoon', -6.6, 0.8, -28, 4.6, 46, 0.2);
      for (const z of [-46, -35, -24, -13]) {
        b.box('concrete', -6.6, 1, z, 3.6, 8, 0.4);
        for (const [dx, dz, a] of [[-0.6, -2.4, 0.4], [0.7, 0.2, -0.3], [-0.4, 2.6, 0.1]]) { const p = [-6.6 + dx, 1.9, z + dz]; b.rod('bronzeShade', [p[0] - 1.6 * Math.sin(a), p[1], p[2] - 1.6 * Math.cos(a)], [p[0] + 1.6 * Math.sin(a), p[1] + 0.9, p[2] + 1.6 * Math.cos(a)], 0.9, 0.5, 4); }
      }
      const shop = (x, z, w, l, h) => { b.box('sfWood', x, 0.8, z, w, l, h, { win: [Math.round(l / 3), 2], glow: 0.8 }); gableZ(b, 'bronze', z - l / 2 - 0.3, z + l / 2 + 0.3, h + 0.8, x, w / 2 + 0.5, 2.8); };
      for (const [z, l, h] of [[44, 13, 7.6], [29, 14, 8.4], [14, 13, 7.2], [1, 10, 7.8]]) shop(-4.6, z, 7.6, l, h);
      for (const [z, l, h] of [[-13, 12, 7.2], [-26, 9, 6.8]]) shop(-1.6, z, 3.6, l, h);
      for (const [z, l, h] of [[44, 13, 8], [30, 12, 7.4], [16, 13, 8.4], [2, 12, 7.6], [-12, 12, 7.8], [-25, 10, 7.2]]) shop(4.6, z, 5, l, h);
      // the carousel
      b.cyl('trim', 2, 0.8, -43, 4.8, 4.8, 3.6, 10, { win: [10, 1], glow: 1.3 }); b.lathe('red', 2, -43, [[5.6, 4.4], [3.4, 5.8]], 10, { cap: false });
      b.cyl('trim', 2, 5.6, -43, 3.4, 3.4, 2.4, 10, { win: [10, 1], glow: 1.3 }); b.lathe('red', 2, -43, [[4, 8], [1.2, 9.8], [0, 10.2]], 10, { cap: false });
      b.rod('sfR3', [2, 10, -43], [2, 11.6, -43], 0.35, 0.1, 4);
      b.light([2, 4, -43], 'gold', 1.6);
      // flags down the walk
      ['sfR1', 'sfR5', 'sfR3', 'sfR1', 'sfR5'].forEach((m, i) => { const z = 38 - i * 13; b.rod('dark', [1.3, 0.8, z], [1.3, 13, z], 0.16, 0.12, 4); for (const f of [-1, 1]) panel(b, m, vrect(2.6, 12.1, z + f * 0.03, 1, 0, 2.6, 1.6), [0, 0, f]); });
      // the PIER 39 sign over the entrance
      for (const x of [-3.6, 3.6]) b.box('dark', x, 0.8, 52, 0.5, 0.5, 9.6);
      b.box('sfR5', 0, 8.6, 52, 9.4, 0.6, 2.8);
      [-3.4, -2.3, -1.2, -0.1, 1.6, 2.9].forEach(x => panel(b, 'trim', vrect(x, 10, 52.32, 1, 0, 0.75, 1.8), [0, 0, 1], { lit: 0.9 }));
    } });

  X.push({ id: 'balclutha', lon: -122.4177, lat: 37.8100, ex: 2.6, ry: 45, label: 'Balclutha',
    // Balclutha, 1886, 92 m: a three-masted square-rigged ship, black hull with a white band, masts 44 m with their yards, moored in its slip (shown on the Pier 45 finger of the wharf block: Hyde Street Pier itself is open water in this map, hidden behind the Russian Hill block)
    build(b) {
      const zs = [40, 34, 20, 0, -20, -32, -40, -45], ws = [3.6, 5.2, 6, 6.1, 6, 4.8, 2.4, 0.3], ys = [6.5, 5.4, 5, 5, 5.1, 5.6, 6.4, 7.2];
      b.loft('dark', zs.map((z, i) => { const w = ws[i], y = ys[i]; return [[-w, y, z], [w, y, z], [w * 0.88, -1, z], [w * 0.45, -14, z], [-w * 0.45, -14, z], [-w * 0.88, -1, z]]; }), { flat: true, cap0: true });
      b.loft('white', zs.map((z, i) => { const w = ws[i] + 0.06, y = ys[i] - 1.6; return [[-w, y, z], [w, y, z], [w, y + 0.9, z], [-w, y + 0.9, z]]; }), { flat: true, cap0: true });
      b.loft('sfWood', zs.slice(0, 7).map((z, i) => { const w = ws[i] - 0.4, y = ys[i]; return [[-w, y - 0.2, z], [w, y - 0.2, z], [w, y + 0.15, z], [-w, y + 0.15, z]]; }), { flat: true, cap0: true });
      b.rod('bronze', [0, 6.5, -44], [0, 13, -60], 0.5, 0.2, 5);
      for (const [z, h] of [[-22, 46], [-1, 48], [20, 42]]) {
        b.rod('bronze', [0, 4, z], [0, h, z], 0.55, 0.22, 5);
        [0.27, 0.42, 0.57, 0.72, 0.86].forEach((t, i) => { const yy = lerp(4, h, t), w = lerp(23, 10, i / 4) * (h / 48); b.beam('bronze', [-w / 2, yy, z], [w / 2, yy, z], 0.4, 0.4); });
      }
      b.tube('dark', [[0, 46, -22], [0, 13, -60]], 0.15, 3); b.tube('dark', [[0, 48, -1], [0, 40, -22]], 0.15, 3); b.tube('dark', [[0, 42, 20], [0, 6.5, 40]], 0.15, 3);
      b.box('lagoon', 0, -20, -2, 18, 100, 20.6);
      b.light([0, 49, -1], 'warm', 0.7);
    } });

  X.push({ id: 'wharfsign', lon: -122.4157, lat: 37.8080, ex: 8.5, ry: 9, label: "Fisherman's Wharf sign",
    // the Fisherman's Wharf sign: a wooden ship's wheel with its eight handles round a blue face, the big red crab at the hub with its claws raised, on its post at Jefferson and Taylor
    build(b) {
      b.cyl('stone', 0, -20, 0, 1.6, 1.6, 20.8, 8);
      b.rod('dark', [0, 0.8, 0], [0, 6, 0], 0.5, 0.42, 6);
      b.rod('p0', [0, 9.4, -0.3], [0, 9.4, 0.3], 3.2, 3.2, 16);
      b.tube('sfWood', Array.from({ length: 17 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [Math.cos(a) * 3.45, 9.4 + Math.sin(a) * 3.45, 0]; }), 0.5, 5);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.rod('sfWood', [Math.cos(a) * 3.4, 9.4 + Math.sin(a) * 3.4, 0], [Math.cos(a) * 4.9, 9.4 + Math.sin(a) * 4.9, 0], 0.36, 0.55, 5); }
      // the crab: a wide shell on both faces, two raised claws with open pincers, three legs a side, eyes on stalks
      for (const f of [-1, 1]) {
        b.push(new THREE.Matrix4().compose(new THREE.Vector3(0, 9.2, 0), new THREE.Quaternion(), new THREE.Vector3(1.35, 0.9, 1)));
        axial(b, 'red', [0, 0, f * 0.25], [0, 0, f * 1.6], [[1.75, 0], [1.6, 0.6], [1.05, 1.1], [0, 1.35]], 8, { cap: false });
        b.pop();
      }
      for (const s of [-1, 1]) {
        b.beam('red', [s * 1.9, 9.7, 0.7], [s * 2.6, 11.2, 0.7], 0.6, 0.6);
        b.beam('red', [s * 2.6, 11.2, 0.7], [s * 2.2, 12.6, 0.7], 0.7, 0.55); b.beam('red', [s * 2.6, 11.2, 0.7], [s * 3.4, 12.3, 0.7], 0.6, 0.5);
        for (let k = 0; k < 3; k++) b.beam('red', [s * 2, 9 - k * 0.5, 0.6], [s * 3.1, 8.3 - k * 0.75, 0.6], 0.32, 0.32);
        b.rod('dark', [s * 0.5, 10.1, 1.2], [s * 0.6, 10.8, 1.3], 0.16, 0.24, 4);
      }
      b.light([0, 9.4, 1.8], 'warm', 1);
    } });

  // ---------- Chinatown, North Beach, the Financial District ----------
  X.push({ id: 'dragongate', lon: OLD ? -122.4058 : -122.40559, lat: OLD ? 37.7908 : 37.79066, ex: 6, ry: 9, label: 'Dragon Gate', mats: mats('sfJade', 'sfGold'),
    // the Dragon Gate, Chinatown, 11 m: three openings in a pale stone gate, each under a green-tiled roof with upturned eaves, the middle one higher, facing south down Grant Avenue
    build(b) {
      for (const x of [-8.2, -3.4, 3.4, 8.2]) b.box('stone', x, -20, 0, 1.8, 2.6, Math.abs(x) > 5 ? 26 : 28.5);
      b.box('stone', 0, 5.6, 0, 8.6, 1.8, 3);
      for (const s of [-1, 1]) b.box('stone', s * 5.8, 4.8, 0, 6.4, 1.6, 1.2);
      b.box('sfJade', 0, 6.4, 0.95, 4, 0.2, 1.6, { lit: 0.4 });
      const roof = (x, y, w, d, h) => { b.frustum('sfJade', x, y, 0, w + 1.4, d + 0.8, w, d, 0.5); b.frustum('sfJade', x, y + 0.5, 0, w + 1, d + 0.4, w * 0.62, 0.5, h); b.box('sfGold', x, y + 0.5 + h, 0, w * 0.62, 0.5, 0.4); for (const s of [-1, 1]) b.cyl('sfGold', x + s * w * 0.31, y + 0.5 + h, 0, 0.35, 0.1, 1, 4); };
      roof(0, 8.6, 9.6, 4.2, 2.4);
      for (const s of [-1, 1]) roof(s * 5.8, 6, 5.6, 3.6, 1.8);
      b.light([0, 7, 2], 'warm', 1);
    } });

  if (LM4_OLD) X.push({ id: 'sentinel', lon: -122.4049, lat: 37.7963, ex: 4.4, ry: 9, label: 'Columbus Tower', mats: mats('sfPatina'),
    // Columbus Tower (the Sentinel Building), 1907, 8 floors: a green copper-clad flatiron at the fork of Columbus Avenue and Kearny Street, its round prow capped by a cupola
    build(b) {
      const ring = (y, g) => [[7 + g, y, -18 - g], [7 + g, y, 10], [6.4 + g, y, 12.8 + g * 0.6], [4.6 + g * 0.7, y, 14.6 + g], [2 + g * 0.3, y, 15.2 + g], [-0.4 - g * 0.5, y, 14.2 + g * 0.8], [-1.8 - g, y, 12], [-11 - g, y, -18 - g]];
      b.loft('stone', [ring(-20, 0.3), ring(4.5, 0.3)], { flat: true, win: [2, 1], glow: 0.9 });
      b.loft('sfPatina', [ring(4.5, 0), ring(27, 0)], { flat: true, win: [3, 6], glow: 0.8 });
      b.loft('white', [ring(27, 0.5), ring(28.4, 0.5)], { flat: true });
      b.cyl('sfPatina', 2.4, 28.4, 11.4, 3.4, 3.4, 4.2, 10, { win: [10, 1], glow: 0.9 });
      b.lathe('sfPatina', 2.4, 11.4, [[3.8, 32.6], [3.2, 34.4], [1.8, 35.8], [0, 36.6]], 10, { cap: false });
      b.rod('sfPatina', [2.4, 36.4, 11.4], [2.4, 38.6, 11.4], 0.3, 0.12, 4);
    } });
  else X.push({ id: 'sentinel', lon: -122.40505, lat: 37.79655, ex: 4.4, ry: 0, label: 'Columbus Tower', mats: L4.sentinel,
    // Columbus Tower (the Sentinel Building), 1907, on its own outline (OpenStreetMap: x east, z south, metres), its round prow to the north where Kearny Street meets Columbus Avenue: seven floors of dark sea-green
    // copper bays between walls of white tile, a deep cornice at 27 m, and on the prow a drum, a ribbed dome, a lantern, a gold ball and a spire (the roof 29 m, the dome 34: the laser scan of 2023)
    * build(b) {
      const R = [[-4.1, 7.9], [-6.2, -5.6], [-2.6, -7.2], [11.3, 4.8], [10.7, 5.5]], TX = -4.75, TZ = -6.9, F0 = 4.9, FH = 3.6, Q = L4.quad;
      const ring = (y, g) => R.map((p, i) => { const a = R[(i + 4) % 5], c = R[(i + 1) % 5], u = L4.out(a, p), v = L4.out(p, c), k = g / Math.max(0.45, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] + (u[0] + v[0]) * k, y, p[1] + (u[1] + v[1]) * k]; }), body = (m, y0, y1, g, o) => b.loft(m, [ring(y0, g), ring(y1, g)], Object.assign({ flat: true }, o));
      window.M3D.lmPlan = Object.assign(window.M3D.lmPlan || {}, { sentinel: /[?&]m3d-scale=big(?:&|$)/.test(location.search) ? [[-6, -7, 8, 7], [-34, 15, -26, 23], [-49, -29, -41, -19]] : [[-6, -7, 8, 7]] });   // (it stands for its own outline alone, not for the buildings round it: held at its least size on screen (js/map3d.js LM_MIN), it grows to 3.5 times its own and still touches none of them but the one on its south wall, which stands only while it is at its true size (js/map3d/real.js MATE); with ?m3d-scale=big, 4.4 times and more, it would run into the two over Kearny Street, which are left out there)
      // the street floor, dark, its shop windows lit; the walls of white tile over it
      body('seDeep', -20, F0 - 0.5, 0.05); body('seTrim', F0 - 0.5, F0, 0.35, { cap0: true }); body('seWall', F0, 26.8, 0, { cap: false });
      let k = 3; const lamp = () => (k = (k * 7 + 5) % 13) < 6, late = [];
      // a sash window in the wall at (x, z) facing n: its frame, its pane, and close in the bar across it
      const sash = (x, y, z, n, w, h, f, frame) => { const T = [-n[1], n[0]], P = (u, v, d) => [x + T[0] * u + n[0] * d, y + v, z + T[1] * u + n[1] * d], r = (g, d) => [P(-w / 2 - g, -g, d), P(w / 2 + g, -g, d), P(w / 2 + g, h + g, d), P(-w / 2 - g, h + g, d)], on = lamp(); Q(b, frame, r(f, 0.05), [n[0], 0, n[1]]); Q(b, on ? 'seLamp' : 'seGlass', r(0, 0.1), [n[0], 0, n[1]], on ? 0.4 : 0);
        late.push(() => Q(b, frame, [P(-w / 2, h * 0.5 - 0.06, 0.14), P(w / 2, h * 0.5 - 0.06, 0.14), P(w / 2, h * 0.5 + 0.06, 0.14), P(-w / 2, h * 0.5 + 0.06, 0.14)], [n[0], 0, n[1]])); };
      // the two street fronts: bays of three sides up every floor, plain windows in the white wall between them
      for (const [p, q, bays, plain] of [[[-4.1, 7.9], [-6.05, -4.6], [0.2, 0.64], [0.42]], [R[2], R[3], [0.32, 0.76], [0.13, 0.54, 0.95]]]) { yield;
        const n = L4.out(p, q), L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = (u, d) => [p[0] + t[0] * u + n[0] * d, p[1] + t[1] * u + n[1] * d];
        for (const c of bays) { const u0 = c * L, W = 1.85, D = 1.15, plan = (y, g) => [[-W - g, -0.1], [-W * 0.55 - g * 0.6, D + g], [W * 0.55 + g * 0.6, D + g], [W + g, -0.1]].map(([u, d]) => { const s = at(u0 + u, d); return [s[0], y, s[1]]; });
          b.loft('seCopper', [plan(F0 - 0.3, 0), plan(26.8, 0)], { flat: true, cap0: true, cap: false }); const sl = Math.hypot(W * 0.45, D + 0.1), sn = s => [(n[0] * W * 0.45 + s * t[0] * (D + 0.1)) / sl, (n[1] * W * 0.45 + s * t[1] * (D + 0.1)) / sl];
          for (let f = 0; f < 6; f++) { const y = F0 + f * FH; b.loft('seTrim', [plan(y - 0.05, 0.16), plan(y + 0.62, 0.16)], { flat: true, cap0: true }); const m = at(u0, D); sash(m[0], y + 1.15, m[1], n, 1.25, 1.95, 0.16, 'seTrim'); for (const s of [-1, 1]) { const e = at(u0 + s * W * 0.775, D / 2 - 0.05); sash(e[0], y + 1.15, e[1], sn(s), 0.7, 1.95, 0.12, 'seTrim'); } } }
        for (const c of plain) for (let f = 0; f < 6; f++) { const s = at(c * L, 0); sash(s[0], F0 + f * FH + 1.1, s[1], n, 0.95, 2.05, 0.2, 'seCopper'); }
        for (let i = 0; i < 4; i++) { const s = at((i + 0.5) * L / 4, 0.14); Q(b, 'seLamp', [[-1, 0.7], [1, 0.7], [1, 3.5], [-1, 3.5]].map(([u, y]) => [s[0] + t[0] * u * L / 9.5, y, s[1] + t[1] * u * L / 9.5]), [n[0], 0, n[1]], 0.5); }
      }
      // the prow: a round tower of windows up every floor, a light band at each
      b.cyl('seDeep', TX, -20, TZ, 2.5, 2.5, 24.4, 14, { cap: false }); yield; b.cyl('seCopper', TX, F0 - 0.5, TZ, 2.55, 2.55, 22.5, 14, { cap: false }); b.lathe('seTrim', TX, TZ, [[2.6, F0 - 0.6], [2.95, F0 - 0.4], [2.95, F0]], 14);
      for (let f = 0; f < 6; f++) { const y = F0 + f * FH; if (f) b.lathe('seTrim', TX, TZ, [[2.55, y - 0.15], [2.8, y], [2.8, y + 0.5], [2.6, y + 0.7]], 14, { cap: false });
        for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * Math.PI * 2, n = [Math.cos(a), Math.sin(a)]; if (n[0] * 0.55 + n[1] * 0.83 > 0.3 || (i & 1)) continue; sash(TX + n[0] * 2.5, y + 1.15, TZ + n[1] * 2.5, n, 0.78, 1.95, 0.14, 'seTrim'); } }
      // the cornice right round, wider over the prow; the roof behind its parapet, the stair's little house
      body('seCopper', 26.5, 27.2, 0.45, { cap0: true }); body('seTrim', 27.2, 27.9, 1.0, { cap0: true }); body('seCopper', 27.9, 28.7, 0.3); body('seRoof', 28.7, 28.75, -0.25); b.box('seWall', 2, 28.4, 4.1, 2.6, 2.8, 3.2);
      b.lathe('seCopper', TX, TZ, [[2.55, 26], [2.9, 26.6], [3.6, 27.1]], 16, { cap: false }); b.lathe('seTrim', TX, TZ, [[3.6, 27.1], [3.75, 27.6], [3.5, 28.3], [2.8, 28.6]], 16);
      b.cyl('seCopper', TX, 28.5, TZ, 2.75, 2.7, 1.5, 14, { cap: false }); b.lathe('seTrim', TX, TZ, [[2.7, 29.9], [3.05, 30.1], [3, 30.5], [2.6, 30.6]], 16);
      yield; b.lathe('seDome', TX, TZ, [[2.6, 30.5], [2.55, 31.3], [2.2, 32.4], [1.6, 33.2], [0.95, 33.7]], 16); b.lathe('seCopper', TX, TZ, [[1.25, 33.6], [1.35, 33.9], [0.85, 34.1], [0.85, 34.9], [1.2, 35.1], [0.95, 35.4], [0.5, 35.7]], 10, { cap: false });
      b.lathe('sfGold', TX, TZ, [[0.5, 35.6], [0.78, 36.1], [0.6, 36.6], [0.12, 36.9]], 8, { cap: false }); b.rod('sfGold', [TX, 36.7, TZ], [TX, 39.6, TZ], 0.13, 0.05, 4);
      // close in: the windows' bars, the drum's small panes, the dome's ribs, brackets under the cornice, the iron stair down the Kearny Street side
      window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { sentinel: [b.pos.length / 3, 70] }); late.forEach(f => f());
      yield; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); Q(b, 'seGlass', [[-0.4, 28.9], [0.4, 28.9], [0.4, 29.7], [-0.4, 29.7]].map(([u, y]) => [TX + c * 2.78 - s * u, y, TZ + s * 2.78 + c * u]), [c, 0, s]); b.tube('seTrim', [[2.62, 30.5], [2.57, 31.3], [2.22, 32.4], [1.62, 33.2], [1.0, 33.7]].map(([r, y]) => [TX + c * r, y, TZ + s * r]), 0.09, 3); }
      for (const [p, q, m] of [[R[0], R[1], 9], [R[2], R[3], 13]]) { const n = L4.out(p, q); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m; b.box('seTrim', lerp(p[0], q[0], t) + n[0] * 0.55, 26.35, lerp(p[1], q[1], t) + n[1] * 0.55, 0.42, 0.42, 0.75); } }
      { const n = L4.out(R[0], R[1]), g = (u, d, y) => [lerp(-4.1, -6.05, u) + n[0] * d, y, lerp(7.9, -4.6, u) + n[1] * d]; for (let f = 0; f < 6; f++) { const y = F0 + f * FH + 0.9; Q(b, 'seIron', [g(0.8, 0.05, y), g(0.95, 0.05, y), g(0.95, 0.95, y), g(0.8, 0.95, y)], [0, 1, 0]); b.beam('seIron', g(0.8, 0.95, y + 0.9), g(0.95, 0.95, y + 0.9), 0.09, 0.09, { cap: false, cap0: false }); if (f < 5) b.beam('seIron', g(0.81, 0.6, y), g(0.94, 0.6, y + FH), 0.3, 0.08, { cap: false, cap0: false }); } }
    } });

  X.push({ id: 'ca555', lon: -122.4036, lat: 37.7920, ex: 1.5, ry: 9, label: '555 California Street', mats: mats(...(FIX ? ['sfBrown', 'sfBrownD'] : ['sfGranite', 'sfGraniteD'])),
    // 555 California Street, 237 m: a dark grey-brown granite tower whose walls fold into narrow bay windows on every side, with a stepped, notched top
    build(b) {
      const [GR, GD] = FIX ? ['sfBrown', 'sfBrownD'] : ['sfGranite', 'sfGraniteD'];
      // PL: how many more bays a side has, and how deep a fold runs in, metres: 9 bays by 7 on the shaft, each a sharp fold, so the walls read as pleats (js/map3d.js PLEAT shades them). The ring starts at the middle of a side: loft tells the outside by its first facet, and one by a corner, this steep, looks away from the middle. ?m3d-sffix3=old: 8 by 6, shallow, as they were
      const PL = FIX3 ? [1, 2.5] : [0, 1.8], zig = (y, x0, rx, rz, nx, nz) => { nx += PL[0]; nz += PL[0]; const C = [[x0 - rx, -rz], [x0 + rx, -rz], [x0 + rx, rz], [x0 - rx, rz]], out = []; for (let k = 0; k < 4; k++) { const a = C[k], c = C[(k + 1) % 4], nb = k % 2 ? nz : nx, L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = [(c[1] - a[1]) / L, -(c[0] - a[0]) / L]; for (let i = 0; i < nb; i++) { const t = i / nb, m = (i + 0.5) / nb; out.push([lerp(a[0], c[0], t), y, lerp(a[1], c[1], t)]); out.push([lerp(a[0], c[0], m) - n[0] * PL[1], y, lerp(a[1], c[1], m) - n[1] * PL[1]]); } } return FIX3 ? out.concat(out.splice(0, 2 * (nx >> 1))) : out; };
      // (the laser scan of 2023, js/map3d/scan.js: the whole plan goes up to 225 m, a floor drawn in all round to 231, and two rooms on that to 237.5. Where the scan is not used, the notched top it had: with ?m3d-scan=off, or its list missing or made for other outlines (js/map3d/real.js scanFull); with ?m3d-scan=heights too, which keeps every shape: its 237 m are the scan's)
      if (M3D.real && M3D.real.scanFull && M3D.real.scanFull()) {
        b.loft(GR, [zig(-20, 0, 26.85, 20.85, 8, 6), zig(225, 0, 26.85, 20.85, 8, 6)], { flat: true, win: [1, 60], glow: 0.7, face: 3, run: true });
        b.loft(GD, [zig(218.5, 0, 27, 21, 8, 6), zig(221.1, 0, 27, 21, 8, 6)], { flat: true, cap: false });
        b.loft(GD, [zig(225, 0, 21.5, 15.5, 6, 4), zig(231, 0, 21.5, 15.5, 6, 4)], { flat: true });
        b.box(GR, 7, 231, 0, 19, 22, 6.5); b.box(GR, -12, 231, 0, 11, 13, 6);
        b.light([7, 239, 0], 'red', SFG ? 0.5 : 1.2); return; }   // (a small lamp on the plant room: large, it stood by night as a white-hot disc wider than the roof; ?m3d-sfglitch=old)
      b.loft(GR, [zig(-20, 0, 26.85, 20.85, 8, 6), zig(196, 0, 26.85, 20.85, 8, 6)], { flat: true, win: [1, 52], glow: 0.7, face: 3, run: true });
      b.loft(GR, [zig(196, -6, 20.85, 20.85, 6, 6), zig(218, -6, 20.85, 20.85, 6, 6)], { flat: true, win: [1, 6], glow: 0.7, face: 3, run: true });
      b.loft(GR, [zig(218, -13, 13.85, 14.85, 4, 4), zig(237, -13, 13.85, 14.85, 4, 4)], { flat: true, win: [1, 5], glow: 0.7, face: 3, run: true });
      // the dark plant floors under each step and the top, and the tall colonnade at the street
      for (const [y, x, rx, rz, nx, nz] of [[189, 0, 27, 21, 8, 6], [213, -6, 21, 21, 6, 6], [232.5, -13, 14, 15, 4, 4]]) b.loft(GD, [zig(y, x, rx, rz, nx, nz), zig(y + 2.6, x, rx, rz, nx, nz)], { flat: true, cap: false });
      b.box(GD, -13, 237, 0, 15, 16, 3); b.box(GD, 9, 196, 0, 9, 22, 2.6);
      b.light([-13, 242, 0], 'red', SFG ? 0.5 : 1.2);
    } });

  X.push({ id: 'cupidsspan', lon: OLD ? -122.3909 : -122.39002, lat: OLD ? 37.7910 : 37.79153, ex: 6.2, ry: OLD ? -40 : -75, label: "Cupid's Span", mats: mats('sfLawn', 'sfGold'),
    // Cupid's Span, Rincon Park, 18 m: a giant gold bow sunk to its grip in the lawn, its two thick arms rising to a taut white string, the red arrow driven into the ground with its feathers high (parts thickened so they read from afar)
    build(b) {
      lawn(b, 'sfLawn', 0, 0, 17, 10);
      b.push(new THREE.Matrix4().makeRotationX(-18 * D2R));
      const arm = Array.from({ length: 11 }, (_, i) => { const x = -13 + i * 2.6; return [x, -5 + 22 * Math.pow(x / 13, 2), 0]; });
      b.tube('sfGold', arm, 1.7, 6, { cap: true, cap0: true });
      b.tube('white', [arm[0], arm[10]], 0.5, 4);
      b.rod('red', [0, -3, 0], [0, 24, 0], 1, 1, 6);
      b.beam('red', [0, 17.5, 0], [0, 24.8, 0], 4.4, 0.35); b.beam('red', [0, 17.5, 0], [0, 24.8, 0], 0.35, 4.4);
      b.pop();
      b.light([0, 17, -6], 'warm', 1);
    } });

  // ---------- South of Market, Mission Bay ----------
  X.push({ id: 'sfmoma', lon: -122.4008, lat: 37.7857, ex: 2.6, ry: -45, label: 'SFMOMA', mats: mats('sfRose'),
    // SFMOMA: Botta's stepped red-brick front on Third Street with the striped, sliced cylinder skylight, and the white rippled tower of the 2016 extension behind
    build(b) {
      b.box('rust', 0, -20, 0, 36, 36, 52, { win: [4, 3], glow: 0.6 });
      for (const s of [-1, 1]) { b.box('rust', s * 25, -20, 2, 14, 32, 41, { win: [2, 3], glow: 0.6 }); b.box('rust', s * 37, -20, 4, 10, 28, 34, { win: [2, 2], glow: 0.6 }); }
      for (let i = 0; i < 5; i++) b.cyl(i % 2 ? 'white' : 'dark', 0, 32 + i * 2, 6, 8.5, 8.5, 2, 14, { cap: false });
      b.loft('dark', [b.circ(0, 42, 6, 8.5, 14), b.circ(0, 42, 6, 8.5, 14).map(p => [p[0], 43 + (6 - p[2]) * 0.45, p[2]])], { cap: false });
      b.loft('glassRoof', [b.circ(0, 42, 6, 8.5, 14).map(p => [p[0], 43 + (6 - p[2]) * 0.45, p[2]]), b.circ(0, 42, 6, 8.5, 14).map(p => [p[0], 43.1 + (6 - p[2]) * 0.45, p[2]])], { lit: 0.6 });
      b.loft('white', Array.from({ length: 13 }, (_, i) => { const y = i ? 2 + i * 5.8 : -20, g = i % 2 ? 1.2 : 0; return se(4, y, -42, 37 + g - i * 0.25, 17 + g - i * 0.2, 12, 6); }).concat(SFG ? [[0.4, 1], [2.4, 1.7], [8, 2.3], [14, 2.5]].map(([q, u]) => se(4, 71.6 + u, -42, 34 - q, 14.6 - q, 12, 6)) : []), { win: [1, 1], face: 4, glow: 0 });   // (plain white stone: its few windows are the three long slots below; its roof the same stone, rounded in over the edge: flat, it had none of the white walls' own light, and the shade of the tower next to it lay on it as a dark slab, ?m3d-sfglitch=old)
      for (const y of [17, 34.4, 51.8]) { const i = (y - 2) / 5.8, r = [38.4 - i * 0.25, 18.4 - i * 0.2]; b.loft('glassDark', [se(4, y, -42, ...r, 12, 6), se(4, y + 1.8, -42, ...r, 12, 6)], { win: [26, 1], glow: 0.9 }); }
      b.light([0, 47, 6], 'warm', 1.4);
    } });

  const ORACLE_OLD = /[?&]m3d-oracle=old(?:&|$)/.test(location.search);   // ?m3d-oracle=old: Oracle Park as it was (this first one), to compare
  if (ORACLE_OLD) X.push({ id: 'oraclepark', lon: -122.3898, lat: 37.7790, ex: 1.8, ry: 0, label: 'Oracle Park', mats: mats('sfTurf', 'sfSeat'),
    // Oracle Park: the ballpark on the water, home plate at Third and King and the outfield open to the bay, the brick stands and clock tower, light towers, the big Coke bottle and glove in left field
    build(b) {
      const H = [-92, 0], dir = th => [Math.cos(th * D2R), Math.sin(th * D2R)], at = (th, r, y) => { const d = dir(th); return [H[0] + d[0] * r, y, H[1] + d[1] * r]; };
      const W = [[-45, 103], [-30, 108], [-15, 116], [0, 122], [15, 126], [27, 128], [37, 115], [45, 95]];
      const field = y => [[H[0] - 8, y, 0], ...W.map(([t, r]) => at(t, r, y))];
      b.loft('sfTurf', [field(-20), field(0.8)], { flat: true });
      b.box('sand', H[0] + 19.4, -1, 0, 31, 31, 2.1, { ry: 45 }); b.box('sfTurf', H[0] + 19.4, -1, 0, 21, 21, 2.25, { ry: 45 });
      // the stands: lower and upper decks in one brick bowl from the left-field pole round behind home to the right-field pole
      const path = [];
      for (const t of [106, 75, 45, 18]) path.push([...at(-45, t, 0).filter((_, i) => i !== 1), dir(-135)]);
      for (const a of [-135, -157.5, 180, 157.5, 135]) path.push([...at(a, 14, 0).filter((_, i) => i !== 1), dir(a)]);
      for (const t of [18, 45, 75, 97]) path.push([...at(45, t, 0).filter((_, i) => i !== 1), dir(135)]);
      for (let i = 0; i < path.length; i++) if (i < 4 || i > 8) { const p = path[i], n = p[2]; p[0] += n[0] * 10; p[1] += n[1] * 10; } // along the lines the stands sit back from foul ground
      const Pp = (p, o, y) => [p[0] + p[2][0] * o, y, p[1] + p[2][1] * o];
      b.loft('rust', path.map(p => [Pp(p, 0, -20), Pp(p, 36, -20), Pp(p, 36, 33), Pp(p, 32, 33), Pp(p, 2, 3)]), { flat: true, cap0: true, win: [1, 3], glow: 0.5 });
      b.loft('sfSeat', path.map(p => [Pp(p, 2.4, 3.6), Pp(p, 31.6, 33.5), Pp(p, 31.6, 34.2), Pp(p, 2.4, 4.3)]), { flat: true, cap0: true });
      for (const i of [1, 3, 6, 10, 12]) { const p = path[i], q = Pp(p, 34, 33); b.rod('metal', q, [q[0], 58, q[2]], 0.9, 0.6, 5); b.box('lamp', q[0], 56, q[2], 6, 6, 3.2, { lit: 1.3 }); b.light([q[0], 58, q[2]], 'white', 2.4); }
      // the outfield: the wall, the bleachers in left, the high brick wall on McCovey Cove in right, the scoreboard in right-centre
      for (let i = 0; i < W.length - 1; i++) { const hi = i >= 6; b.beam(hi ? 'rust' : 'sfSeat', at(W[i][0], W[i][1], hi ? 4 : 2), at(W[i + 1][0], W[i + 1][1], hi ? 4 : 2), 1.2, hi ? 9 : 5); }
      const bl = [-45, -30, -15, 0, 8].map(t => { const r = W.find(w => w[0] >= t)[1] + 2, d = dir(t); return [H[0] + d[0] * r, H[1] + d[1] * r, d]; });
      b.loft('rust', bl.map(p => [Pp(p, 0, -20), Pp(p, 18, -20), Pp(p, 18, 11), Pp(p, 0, 3)]), { flat: true, cap0: true });
      b.loft('sfSeat', bl.map(p => [Pp(p, 0.6, 3.5), Pp(p, 17, 11.3), Pp(p, 17, 11.9), Pp(p, 0.6, 4.1)]), { flat: true, cap0: true });
      { const [x, , z] = at(30, 146, 0); b.box('dark', x, -20, z, 3, 34, 46, { ry: -30 }); const [x2, , z2] = at(30, 144.3, 0); b.box('glassDark', x2, 10, z2, 0.6, 30, 14, { ry: -30, lit: 0.8 }); }
      // the Coca-Cola bottle and the old-time glove behind the left-field bleachers
      { const p = at(-33, 140, -2), q = at(-33, 100, 30); axial(b, 'red', p, q, [[0, 0], [3.3, 0.4], [3.7, 4], [3.2, 9], [3, 12], [3.4, 15], [2.9, 18.5], [1.5, 22], [1.2, 25], [1.5, 25.6], [0, 26]], 10, { cap: false }); }
      { const [x, , z] = at(-17, 146, 0); b.lathe('ochreShade', x, z, [[0, 3], [5.5, 4.5], [7, 8], [6.4, 11.5], [4, 14], [0, 15]], 8, { cap: false }); for (let k = 0; k < 4; k++) b.rod('ochreShade', [x - 4.5 + k * 3, 12, z], [x - 5.5 + k * 3.6, 17.5, z - 1], 1.5, 1.3, 5); b.rod('ochreShade', [x + 5, 7, z], [x + 9, 11, z + 1], 1.7, 1.4, 5); }
      // the clock tower over the main gate behind home plate, at Third and King
      { const [x, , z] = at(180, 54, 0); b.box('rust', x, -20, z, 10, 10, 62); for (const [dx, dz] of [[1, 0], [0, 1], [0, -1]]) b.rod('clock', [x + dx * 5, 36, z + dz * 5], [x + dx * 5.5, 36, z + dz * 5.5], 2.8, 2.8, 10, { lit: 1.3 }); b.frustum('roof', x, 42, z, 11, 11, 2, 2, 7); b.rod('metal', [x, 49, z], [x, 56, z], 0.3, 0.1, 4); }
    } });
  // Oracle Park at its true size and on its real outline (OpenStreetMap: js/map3d/buildings.js). Everything is in metres from OP, x east and z south: the
  // foul lines run 45 degrees either side of due east from home plate (HP), so centre field looks east and right field ends at the arcade along
  // McCovey Cove. lmPlan: the two rectangles in which js/map3d.js draws none of the real outlines, the park's own parts (its own square plan would
  // also take the buildings across King Street). ?m3d-oracle=old: the park as it was
  if (!ORACLE_OLD) {
    const OP = [-122.3898, 37.7790], OC = [25, 50], HP = [-25, 69], MX = 111320 * Math.cos(OP[1] * D2R);
    window.M3D.lmPlan = Object.assign(window.M3D.lmPlan || {}, { oraclepark: [[-99, -36, 165, 166], [25, -92, 62, -60]].map(q => q.map((v, i) => v - OC[i % 2])) }); window.M3D.lmReal = Object.assign(window.M3D.lmReal || {}, { oraclepark: true });   // (lmReal: true size among its neighbours from a place's own view in, and drawn as far as it is wide)
    Object.assign(M, {
      opSeat: ['#4a625b', '#2c4a45'], opSeatL: ['#5e776d', '#365850'], opAisle: ['#b3bfae', '#56675f'], opLine: ['#d9d3c2', '#6f7074'], opSteel: ['#3d514c', '#1d332f'], opSteelL: ['#5d736b', '#2b4640'], opRoofG: ['#84938e', '#3b4f51'], opShade: ['#26342f', '#131d20'],
      opBrick: ['#985f52', '#64403a'], opCream: ['#e3d6bb', '#7a7168'], opCreamD: ['#c6b697', '#5e5851'], opPave: ['#b3b1ab', '#4b4d59'], opFan: ['#a07c70', '#5c4141'], opRoofT: ['#96989a', '#434954'],
      opTurfA: ['#567b6d', '#477a4b'], opTurfB: ['#668c7c', '#538a55'], opDirt: ['#ad8a70', '#8d6448'], opTrack: ['#96705f', '#74503f'], opChalk: ['#fbf8ee', '#c9d2cf'], opPole: ['#f0b52f', '#c08a2c'],
      opScreen: ['#1f2a33', '#16212c'], opSign: ['#f08a3c', '#ff9d4a'], opPict: ['#5f9fc0', '#4f9bd0'], opArch: ['#2f4a43', '#ffbd70'], opBottle: ['#83b79c', '#5fa184'], opLabel: ['#c93a31', '#b8362f'], opGlove: ['#a86a3c', '#80522f'], opGloveD: ['#7c4a2b', '#563823'],
      opTrunk: ['#8a7159', '#40373a'], opFrond: ['#5f8a4c', '#2b4a3a'], opPile: ['#8b7866', '#34323c'], opUnder: ['#66646a', '#1b2030'], opBoat: ['#efb23c', '#8a6a35'], opBoatR: ['#d85a44', '#7c3a35'],
    });
    X.push({ id: 'oraclepark', lon: OP[0] + OC[0] / MX, lat: OP[1] - OC[1] / 111320, ex: 1.8, ry: 0, label: 'Oracle Park', core: 118,
      mats: mats('opSeat', 'opSeatL', 'opAisle', 'opLine', 'opSteel', 'opSteelL', 'opRoofG', 'opShade', 'opBrick', 'opCream', 'opCreamD', 'opPave', 'opFan', 'opRoofT', 'opTurfA', 'opTurfB', 'opDirt', 'opTrack', 'opChalk', 'opPole', 'opScreen', 'opSign', 'opPict', 'opArch', 'opBottle', 'opLabel', 'opGlove', 'opGloveD', 'opTrunk', 'opFrond', 'opPile', 'opUnder', 'opBoat', 'opBoatR'),
      * build(b) { yield* b.placed(-OC[0], 0, -OC[1], 0, 1, function* () {
        const UP = [0, 1e3, 0], Z4 = [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], F = 2.3, R2 = Math.SQRT1_2;   // F: the field, just over the ground as drawn
        const quad = (m, a, c, d, e, out, lit = 0) => b.sheet(m, [a, c, d, e], Z4, out, 0, -lit);
        // a flat piece of ground (a fan from its middle)
        const flat = (m, pts, y, lit = 0) => { const n = pts.length, c = [0, 1].map(k => pts.reduce((s, p) => s + p[k], 0) / n), Q = p => [p[0], y, p[1]]; for (let i = 0; i < n; i += 2) quad(m, Q(c), Q(pts[i]), Q(pts[(i + 1) % n]), Q(i + 1 < n ? pts[(i + 2) % n] : pts[(i + 1) % n]), UP, lit); };
        // a solid on a plan from y0 to y1
        const solid = (m, pts, y0, y1, top) => { b.loft(m, [pts.map(p => [p[0], y0, p[1]]), pts.map(p => [p[0], y1, p[1]])], { flat: true, cap: !top }); if (top) flat(top, pts, y1); };
        // a straight wall from p to q: P(s, o, y) is s metres along it, o out from its face (the side n looks to)
        const wall = (p, q, side = 1) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-d[1] * side, d[0] * side], P = (s, o, y) => [p[0] + d[0] * s + n[0] * o, y, p[1] + d[1] * s + n[1] * o]; return { L, d, n, P, out: [n[0] * 1e3, 0, n[1] * 1e3] }; };
        const block = (m, w, s0, s1, o0, o1, y0, y1, o) => b.loft(m, [[w.P(s0, o0, y0), w.P(s1, o0, y0), w.P(s1, o1, y0), w.P(s0, o1, y0)], [w.P(s0, o0, y1), w.P(s1, o0, y1), w.P(s1, o1, y1), w.P(s0, o1, y1)]], Object.assign({ flat: true }, o));
        const pane = (m, w, s0, s1, y0, y1, o, lit = 0) => quad(m, w.P(s0, o, y0), w.P(s1, o, y0), w.P(s1, o, y1), w.P(s0, o, y1), w.out, lit);
        // an arched opening painted on a wall, wd wide, springing at y1, with a half circle on top
        const arch = (m, w, s, wd, y0, y1, o, lit = 0, n = 4) => { pane(m, w, s - wd / 2, s + wd / 2, y0, y1, o, lit); const A = i => { const a = i / n * Math.PI; return w.P(s - Math.cos(a) * wd / 2, o, y1 + Math.sin(a) * wd / 2); }; for (let i = 0; i < n; i += 2) quad(m, w.P(s, o, y1), A(i), A(i + 1), A(i + 2), w.out, lit); };

        // ----- the bowl: a line of stations round it, from past the left-field pole, behind home, to the right-field corner. S(u, r, y): u stations along, r metres
        // back from the foul line (behind home, from home), y up. The two ends draw in towards the field, as the real ones do
        yield; const ST = [], ease = (t, a, c) => { const k = Math.min(1, Math.max(0, (t - a) / (c - a))); return k * k; }, front = t => 17.5 - 15 * ease(t, 22, 104);
        for (const t of [126, 114, 103, 88, 72, 56, 40, 20]) ST.push([HP[0] + t * R2, HP[1] - t * R2, -R2, -R2, t > 103 ? 6 : front(t), -10 * ease(t, 78, 126)]);
        for (let i = 0; i <= 8; i++) { const a = (225 - i * 11.25) * D2R; ST.push([HP[0], HP[1], Math.cos(a), Math.sin(a), 17.5, 0]); }
        for (const t of [20, 40, 56, 70, 79, 87]) ST.push([HP[0] + t * R2, HP[1] + t * R2, -R2, R2, front(t), -8 * ease(t, 58, 87)]);
        const NS = ST.length - 1, S = (u, r, y) => { const i = Math.min(NS - 1, Math.floor(u)), f = u - i, at = s => [s[0] + s[2] * (r + (r > 17.5 ? s[5] : 0)), s[1] + s[3] * (r + (r > 17.5 ? s[5] : 0))], p = at(ST[i]), q = at(ST[i + 1]); return [lerp(p[0], q[0], f), y, lerp(p[1], q[1], f)]; };
        const FR = u => { const i = Math.min(NS - 1, Math.floor(u)); return lerp(ST[i][4], ST[i + 1][4], u - i); };
        // a band of the bowl from (r0, y0) to (r1, y1), all the way round (r0 null: from the front row); face: 1 it looks up, 0 in at the field, -1 out
        const band = (m, r0, y0, r1, y1, face, lit = 0) => { for (let i = 0; i < NS; i++) { const a = r0 == null ? FR(i) : r0, c = r0 == null ? FR(i + 1) : r0, k = face < 0 ? 1e3 : -1e3, out = face > 0 ? UP : [(ST[i][2] + ST[i + 1][2]) * k, 0, (ST[i][3] + ST[i + 1][3]) * k];
          quad(m, S(i, a, y0), S(i + 1, c, y0), S(i + 1, r1 == null ? c : r1, y1), S(i, r1 == null ? a : r1, y1), out, lit); } };
        const LEN = [0]; for (let i = 1; i <= NS; i++) { const p = S(i - 1, 30, 0), q = S(i, 30, 0); LEN.push(LEN[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); }   // (the way round, in metres: the aisles are evenly spaced along it)
        const along = d => { let i = 0; while (i < NS - 1 && LEN[i + 1] < d) i++; return [i + (d - LEN[i]) / (LEN[i + 1] - LEN[i]), 0.6 / (LEN[i + 1] - LEN[i])]; };
        // the three decks: rows of seats in two greens, pale aisles down them, a pale front to each deck and the dark under it
        const DECK = [[null, 3.7, 31, 10.8, 5, 38], [30.2, 14, 37.6, 18.2, 2, 38], [36.6, 21.6, 52, 33.6, 5, 38]];
        band('opSteel', null, F, null, 3.7, 0, 0.05);
        yield; DECK.forEach(([r0, y0, r1, y1, n, aisles], k) => {
          for (let i = 0; i < NS; i++) { const f = u => r0 == null ? FR(u) : r0; for (let j = 0; j < n; j++) { const p = (u, t) => S(u, lerp(f(u), r1, t), lerp(y0, y1, t)); quad((j + k) % 2 ? 'opSeat' : 'opSeatL', p(i, j / n), p(i + 1, j / n), p(i + 1, (j + 1) / n), p(i, (j + 1) / n), UP, 0.07); } }
          for (let a = 1; a < aisles; a++) { const [u, w] = along(a / aisles * LEN[NS]), p = (v, t) => S(v, lerp(r0 == null ? FR(v) : r0, r1, t), lerp(y0, y1, t) + 0.3); quad('opAisle', p(u - w, 0.02), p(u + w, 0.02), p(u + w, 0.98), p(u - w, 0.98), UP, 0.06); }
        });
        yield; band('opPave', 31, 10.8, 34, 10.8, 1); band('opShade', 34, 10.8, 34, 12.4, 0);
        band('opLine', 30.2, 11.9, 30.2, 14, 0, 0.1); band('opShade', 37.6, 18.2, 37.6, 19.2, 0); band('opLine', 36.6, 19, 36.6, 21.6, 0, 0.14); band('opSteel', 36.6, 20, 36.55, 20.7, 0, 0.1);
        // the rim, and the thin roof standing over the last rows
        band('opLine', 52, 33.6, 52, 35, 0, 0.05); band('opSteel', 53.4, 18, 53.4, 35, -1); band('opLine', 52, 35, 53.4, 35, 1);
        band('opRoofG', 44.6, 39.6, 56, 38.2, 1); band('opSteelL', 44.6, 38.4, 44.6, 39.6, 0); band('opSteelL', 56, 36.9, 56, 38.2, -1);
        for (let i = 0; i < NS; i++) quad('opShade', S(i, 44.6, 38.4), S(i + 1, 44.6, 38.4), S(i + 1, 56, 36.9), S(i, 56, 36.9), [0, -1e3, 0]);
        for (let i = 0; i <= NS; i++) if (i < 8 || i > 16 || i % 2 === 0) b.beam('opSteelL', S(i, 53.8, 17), S(i, 53.8, 37), 1.1, 0.9, { cap: false, cap0: false });
        band('opBrick', 53.6, -2, 53.6, 17.4, -1); band('opCream', 53.9, 17.4, 53.9, 18.4, -1); yield; band('opSteelL', 53.6, 26, 53.6, 27, -1);   // (outside: brick below, green steel above)
        // its two open ends
        for (const u of [0, NS]) { const s = ST[u], o = u ? [R2 * 1e3, 0, R2 * 1e3] : [R2 * 1e3, 0, -R2 * 1e3], f = s[4], E = (r, y) => S(u, r, y);
          quad('opSteel', E(f, 0), E(f, 3.7), E(31, 10.8), E(31, 0), o); quad('opSteel', E(31, 0), E(31, 19), E(53.4, 19), E(53.4, 0), o); quad('opSteelL', E(30.2, 11.9), E(30.2, 14), E(37.6, 18.2), E(37.6, 11.9), o); quad('opSteelL', E(36.6, 19), E(36.6, 21.6), E(53.4, 34.6), E(53.4, 19), o); quad('opSteelL', E(44.6, 38.4), E(44.6, 39.6), E(56, 38.2), E(56, 36.9), o); for (const [r0, y] of [[33, 10.8], [38, 18.2], [44, 25.6]]) { const Q = (r, h) => E(r, h).map((v, i) => v + o[i] * 4e-4); quad('opLine', Q(r0, y), Q(r0, y + 0.9), Q(54, y + 0.9), Q(54, y), o); } }

        // ----- the field: a red-brown track all round, mown grass, the dirt of the infield and its grass square, the mound, the lines
        const fair = (u, v) => [HP[0] + (u + v) * R2, HP[1] + (u - v) * R2], LP = fair(0, 103), LC = [96, 52], RC = [94, 110], RP = fair(94, 0);   // the left-field pole, the corners of the wall in left centre and right centre, the right-field pole
        quad('opSeatL', S(NS, FR(NS), 3.7), [RP[0] - 1.5, 3.7, RP[1] + 0.5], [RP[0] - 13, 8.6, RP[1] + 6.6], S(NS, 31, 10.8), UP, 0.07);   // (the last seats, in the corner by the right-field pole)
        const inset = d => { const o = []; for (let i = 2; i <= NS; i++) { const q = S(i, Math.max(0, ST[i][4] - d), 0); o.push([q[0], q[2]]); } return o; }, G = 0.4;
        flat('opTrack', [LP, ...inset(-0.5).slice(1), RP, RC, LC], F, 0.24);
        { const T = [[LP[0] + 1.5, LP[1] + 6.5], ...inset(5.5).slice(1, -1), [RP[0] + 0.5, RP[1] - 5.5], [RC[0] - 5.5, RC[1] - 3], [LC[0] - 5.2, LC[1] + 2]];
          const cut = (P, a, s) => { const o = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], d = (p[1] - a) * s, e = (q[1] - a) * s; if (d >= 0) o.push(p); if (d * e < 0) { const t = d / (d - e); o.push([lerp(p[0], q[0], t), a]); } }); return o; }, z0 = -6, dz = 10.4;   // (mown in stripes that run out from home to centre field)
          for (let i = 0; i < 16; i++) { const P = cut(cut(T, z0 + i * dz - dz / 2, 1), z0 + (i + 1) * dz - dz / 2, -1); if (P.length > 2) flat(i % 2 ? 'opTurfA' : 'opTurfB', P, F + G, 0.3); } }
        { const c = [HP[0] + 18.4, HP[1]], A = Array.from({ length: 13 }, (_, i) => { const a = (-71.6 + i * 143.2 / 12) * D2R; return [c[0] + Math.cos(a) * 29, c[1] + Math.sin(a) * 29]; }), disc = (m, q, r, n, y) => flat(m, Array.from({ length: n }, (_, i) => [q[0] + Math.cos(i / n * Math.PI * 2) * r, q[1] + Math.sin(i / n * Math.PI * 2) * r]), y, 0.26);
          flat('opDirt', [[HP[0] - 1, HP[1]], ...A], F + 2 * G, 0.26); disc('opDirt', HP, 4.6, 12, F + 2 * G + 0.1);
          flat('opTurfB', [fair(3.4, 3.4), fair(24.6, 3.4), fair(24.6, 24.6), fair(3.4, 24.6)], F + 3 * G, 0.3); disc('opDirt', c, 3.4, 10, F + 4 * G); }
        // the walls: green pads in left and centre, and the high brick one in right, at the back of the arcade
        const LW = wall(LP, LC), CW = wall(LC, RC), RW = wall(RP, RC, -1);
        yield; block('opSteel', LW, 0, LW.L, -1, 0.2, 0, F + 2.9); block('opSteel', CW, 0, CW.L, -1, 0.2, 0, F + 3.4);
        for (const [p, h] of [[LP, 23], [RP, 21]]) b.box('opPole', p[0], F, p[1], 0.9, 0.9, h);

        // ----- the bleachers behind the left and centre field walls, the dark batter's eye between them, and the red deck behind
        const rows = (w, s0, s1, dp, y0, y1, n, al) => { for (let j = 0; j < n; j++) { const a = j / n, c = (j + 1) / n; quad(j % 2 ? 'opSeat' : 'opSeatL', w.P(s0, -1 - dp * a, lerp(y0, y1, a)), w.P(s1, -1 - dp * a, lerp(y0, y1, a)), w.P(s1, -1 - dp * c, lerp(y0, y1, c)), w.P(s0, -1 - dp * c, lerp(y0, y1, c)), UP, 0.07); }
          for (let i = 1; i < al; i++) { const s = lerp(s0, s1, i / al); quad('opAisle', w.P(s - 0.6, -1.2, y0 + 0.3), w.P(s + 0.6, -1.2, y0 + 0.3), w.P(s + 0.6, -0.6 - dp, y1 + 0.3), w.P(s - 0.6, -0.6 - dp, y1 + 0.3), UP, 0.06); }
          const e = [w.out[0] * -1, 0, w.out[2] * -1]; quad('opBrick', w.P(s0, -1 - dp, 0), w.P(s1, -1 - dp, 0), w.P(s1, -1 - dp, y1 + 1.2), w.P(s0, -1 - dp, y1 + 1.2), e); for (const [s, k] of [[s0, -1e3], [s1, 1e3]]) quad('opSteel', w.P(s, -1, 0), w.P(s, -1, y0), w.P(s, -1 - dp, y1), w.P(s, -1 - dp, 0), [w.d[0] * k, 0, w.d[1] * k]); };
        rows(LW, 1, LW.L - 1, 19, F + 2.9, 12.6, 6, 8); rows(CW, 1, 15, 18, F + 3.4, 10.5, 4, 2); rows(CW, 33, CW.L - 1, 18, F + 3.4, 10.5, 4, 4);
        block('opSteel', CW, 15.6, 32.4, -9, -1, 0, 13.5); block('opRoofG', CW, 15, 33, -10, -0.4, 13.5, 14.3);
        solid('opFan', [[47, -80], [171, 41], [160, 90], [117, 111], [96, 52], [50, -6], [30, -64]], -3, 2.5);
        for (const [p, q] of [[[52, -76], [171.5, 42]], [[171.5, 42], [160.5, 89]]]) { const w = wall(p, q); block('opBrick', w, 0, w.L, -0.6, 0.6, -4, 6.2); block('opCream', w, 0, w.L, -0.9, 0.9, 6.2, 7); }

        // ----- the arcade on McCovey Cove: a pale arched front on the promenade, a brick band over it, the walk on its roof behind the right-field wall
        const AW = wall([-35, 184], [161, 91]), AL = AW.L, YA = 10.2, N = 25, S0 = 5, PIT = (AL - 10) / N;
        block('opCream', AW, 0, AL, -10.6, 0, -4, 6.6); block('opBrick', AW, 0, AL, -10.4, -0.1, 6.6, YA - 0.6, { cap: false }); block('opCream', AW, 0, AL, -0.7, 0.35, YA - 0.6, YA + 0.5); block('opCreamD', AW, 0, AL, 0, 0.4, 6.3, 6.9);
        quad('opCreamD', AW.P(0, -10.4, YA - 0.6), AW.P(AL, -10.4, YA - 0.6), AW.P(AL, -0.6, YA - 0.6), AW.P(0, -0.6, YA - 0.6), UP, 0.05);
        for (let i = 0; i < N; i++) arch('opArch', AW, S0 + (i + 0.5) * PIT, 5.4, 0.6, 3.3, 0.12, 0.32);
        block('opBrick', RW, 0, RW.L, -1.4, 0, 0, YA + 0.1); block('opCream', RW, 0, RW.L, -1.7, 0.3, YA + 0.1, YA + 0.8); for (let i = 0; i < 4; i++) { const s = RW.L * (i + 0.5) / 4; arch('opShade', RW, s, 6, F + 0.6, F + 2.4, 0.15); }
        // the promenade: a pale deck on piles over the water
        const DECKS = [[-9, 110, 14], [106, AL + 15, 26]];   // [from, to, how wide]: over the shore as drawn, which stands further out past the middle
        for (const [s0, s1, dp] of DECKS) { block('opPave', AW, s0, s1, -12, dp, -2.4, 0.5); block('opCreamD', AW, s0, s1, dp, dp + 0.5, -2.6, 0.9); block('opUnder', AW, s0 + 1, s1 - 1, 0, dp - 3.2, -37, -2.4, { cap: false }); block('opPile', AW, s0 + 1, s1 - 1, dp - 2.2, dp - 0.9, -15, -13.6); for (let i = 0; i <= 13; i++) { const p = AW.P(lerp(s0 + 1, s1 - 1, i / 13), dp - 1, 0); b.box('opPile', p[0], -37, p[2], 1.5, 1.5, 34.8, { cap: false }); } }

        // ----- the street sides: the long brick front on King Street, the gate and its plaza at Third, the office wing by the bridge
        const KW = wall([-94, 57.5], [45, -83.5], -1), KL = KW.L, brick = (w, s0, s1, dp, h, n, wd, y1) => {
          block('opBrick', w, s0, s1, -dp, 0, -4, h, { cap: false }); quad('opRoofT', w.P(s0, -dp, h - 0.4), w.P(s1, -dp, h - 0.4), w.P(s1, 0, h - 0.4), w.P(s0, 0, h - 0.4), UP); block('opCream', w, s0, s1, -0.5, 0.5, h - 1, h + 0.5); block('opCream', w, s0, s1, 0, 0.35, y1 + wd / 2 + 1.3, y1 + wd / 2 + 2.2); block('opCreamD', w, s0, s1, 0, 0.35, -4, 3.6);
          for (let i = 0; i < n; i++) { const s = lerp(s0, s1, (i + 0.5) / n); arch('opArch', w, s, wd, 3.4, y1, 0.42, 0.3); for (const k of [-1, 1]) pane('opArch', w, s + k * wd * 0.27 - wd * 0.17, s + k * wd * 0.27 + wd * 0.17, h - 4.6, h - 1.9, 0.15, 0.22); } };
        yield; brick(KW, 8, KL - 7, 8, 18.4, 18, 5, 8.6);
        solid('opCream', [[-68, 136], [-88, 164], [-62, 175], [-35, 184], [-8, 170], [-14, 150], [-50, 118]], -4, 13, 'opRoofT'); for (const [x, z, sx, sz, ry] of [[-50, 148, 16, 9, -36], [-70, 152, 9, 7, -36], [-28, 160, 8, 8, -36], [-32, 172, 14, 5, 26]]) b.box('opRoofG', x, 13, z, sx, sz, 2.6, { ry }); { const w = wall([-62, 175], [-35, 184]); for (let i = 0; i < 4; i++) arch('opArch', w, (i + 0.5) * w.L / 4, 4.4, 0.6, 3.6, 0.12, 0.3); }
        { const w = wall([-122, 130], [-88, 164]); brick(w, 0, w.L, 30, 17, 5, 5, 8); }
        const GW = wall([-91, 80], [-107, 107]); brick(GW, -4, GW.L + 3, 14, 20, 3, 7.4, 9); pane('opSign', GW, 4, GW.L - 4, 15.6, 18.2, 0.5, 0.5);
        solid('opPave', [[-104, 57], [-124, 78], [-131, 112], [-123, 129], [-106, 107], [-88, 82]], -4, 3.1);
        // the two brick clock towers under green pyramids: at Third and King, and at the far end of King Street
        for (const [x, z, h] of [[-94.5, 67.5, 34], [43.8, -73.4, 31]]) { const O = { ry: 45 }; b.box('opBrick', x, -4, z, 12.6, 12.6, h + 4, O); b.box('opCream', x, h - 10.4, z, 13.4, 13.4, 1, O); b.box('opCream', x, h, z, 14, 14, 1.3, O); b.frustum('opSteelL', x, h + 1.3, z, 13.4, 13.4, 1.2, 1.2, 7.4, O); yield; b.rod('opLine', [x, h + 8, z], [x, h + 15, z], 0.35, 0.15, 4);
          for (let k = 0; k < 4; k++) { const a = k * 90 + 45, dx = Math.cos(a * D2R), dz = Math.sin(a * D2R), c = r => [x + dx * r, h - 4.6, z + dz * r]; b.rod('opCream', c(6.2), c(6.55), 3.7, 3.7, 12); b.rod('clock', c(6.5), c(6.75), 3, 3, 12, { lit: 0.9 }); } }

        // ----- the scoreboard in centre field on its legs, looking back at home plate
        const BW = wall([140, 88], [140, 30], -1), BL = BW.L; for (let i = 0; i < 5; i++) { const s = lerp(3, BL - 3, i / 4); block('opSteel', BW, s - 0.9, s + 0.9, -3.4, -1.6, 0, 38); if (i < 4) { const e = lerp(3, BL - 3, (i + 1) / 4); for (const [y, v] of [[2, 15], [15, 2]]) b.beam('opSteelL', BW.P(s, -2.4, y), BW.P(e, -2.4, v), 0.7, 0.7, { cap: false, cap0: false }); } }
        block('opSteel', BW, 0, BL, -1.6, 0, 14, 41); block('opRoofG', BW, -1, BL + 1, -2.6, 0.8, 41, 42); for (const y of [16, 24, 32, 40]) block('opSteelL', BW, 0, BL, -4, -1.6, y, y + 0.7); pane('opScreen', BW, 1.6, BL - 1.6, 15.4, 39.6, 0.2, 0.3);
        pane('opSign', BW, 3, BL - 3, 36, 38.6, 0.35, 0.55); pane('opPict', BW, 16, BL - 16, 18, 34.6, 0.35, 0.4); quad('opTurfB', BW.P(16, 0.5, 18), BW.P(BL - 16, 0.5, 18), BW.P(BL - 16, 0.5, 23), BW.P(16, 0.5, 25.5), BW.out, 0.4);

        // ----- the light towers: open steel legs and a wide bank of lamps, three behind the stands, three round the scoreboard
        const lights = (p, q, y0, y1, h, legs, k) => { const w = wall(p, q, k), L = w.L, X0 = { cap: false, cap0: false };
          for (let i = 0; i < legs; i++) { const s = lerp(2, L - 2, i / (legs - 1)); b.beam('opSteel', w.P(s, 0, y0), w.P(s, 0, y1 + h), 1.2, 1.2, X0); if (i < legs - 1) { const e = lerp(2, L - 2, (i + 1) / (legs - 1)), n = 2; for (let j = 0; j < n; j++) { const a = lerp(y0, y1, j / n), c = lerp(y0, y1, (j + 1) / n); b.beam('opSteelL', w.P(s, 0, a), w.P(e, 0, c), 0.6, 0.6, X0); b.beam('opSteelL', w.P(e, 0, a), w.P(s, 0, c), 0.6, 0.6, X0); } } }
          block('opSteel', w, 0, L, -0.5, 0.5, y1, y1 + h); const n = Math.round(L / 2.9); for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const s = (i + 0.5) / n * L, y = y1 + h * (r + 0.5) / 2; pane('lamp', w, s - 0.95, s + 0.95, y - h * 0.17, y + h * 0.17, 0.7, 1.2); }
          for (let i = 0, m = Math.max(1, Math.round(L / 16)); i < m; i++) b.light(w.P((i + 0.5) / m * L, 1.5, y1 + h / 2), 'white', 1.3); };
        lights([-52.5, 17.5], [-28.5, -7.5], 18, 51, 5.6, 4, 1); lights([-9.5, -21.5], [19.5, -44.5], 18, 51, 5.6, 4, 1); yield; lights([-42, 127.5], [-3, 156.5], 12, 51, 5.6, 5, -1);
        lights([140, 104], [136, 92], 0, 46, 6.4, 2, -1); lights([139, 27], [131, 15], 0, 46, 6.4, 2, -1); lights([124, 5], [113, -6], 0, 42, 5.6, 2, -1);

        // ----- the giant bottle, leaning over the bleachers with its slides, and the old four-fingered glove beside it
        { const p = [97, 2.4, -15], q = [66, 34, -6]; axial(b, 'opBottle', p, q, [[2.6, 0], [3.9, 0.6], [4.1, 4], [3.3, 8.6]], 10, { cap: false }); axial(b, 'opLabel', p, q, [[3.35, 8.6], [3.6, 11], [4.05, 15.6]], 10, { cap: false }); axial(b, 'opBottle', p, q, [[4.05, 15.6], [3.7, 19], [2.3, 24], [1.5, 28], [1.35, 31]], 10, { cap: false }); axial(b, 'opLine', p, q, [[0, 30.9], [1.85, 31], [1.85, 32.6], [0, 32.7]], 10, { cap: false }); axial(b, 'opLine', p, q, [[3.5, 11.6], [3.95, 11.7], [4.1, 13], [3.7, 13.1]], 10, { cap: false });
          for (const s of [0.25, 0.55]) { const c = [0, 1, 2].map(k => lerp(p[k], q[k], s)); b.beam('opSteel', [c[0], 0, c[2]], [c[0], c[1] - 2, c[2]], 1.2, 1.2, { cap: false, cap0: false }); } }
        yield* b.placed(113, 2.3, 12, -62, 1, function* () {   // (its palm to home plate, +z in its own frame)
          const oval = (y, rx, rz, z = 0) => b.circ(0, y, z, rx, 10, 0, rz); yield; b.loft('opGlove', [oval(0, 3, 1.6), oval(1.6, 5.4, 2.6), oval(5, 6.2, 2.9), oval(8, 5.8, 2.4), oval(9.4, 4.4, 1.6)]);
          b.loft('opGloveD', [b.circ(0.4, 0, 0, 3.6, 10).map(([x, , z]) => [x, 5.2 + z, 2.5]), b.circ(0.4, 0, 0, 2.6, 10).map(([x, , z]) => [x, 5.2 + z, 3])]);
          for (const [x, dx, h] of [[-3.7, -1.5, 14.4], [-0.6, -0.4, 15.8], [2.6, 0.9, 14.8]]) b.loft('opGlove', [[x, 7, 1.75], [x + dx * 0.5, 11, 1.8], [x + dx * 0.9, h - 1, 1.6], [x + dx, h, 0.7]].map(([a, y, r]) => b.circ(a, y, 0, r, 7)));
          b.loft('opGlove', [[5, 3, 1.9], [8, 6.4, 1.9], [9.2, 9.4, 1.6], [9.4, 10.8, 0.7]].map(([a, y, r]) => b.circ(a, y, 0.4, r, 7))); for (const y of [8.2, 9.6]) b.beam('opGloveD', [3.6, y, 0.9], [8.6, y - 0.6, 0.9], 0.7, 0.5); });

        // ----- from here on what is a pixel or less from afar: drawn only close in (js/map3d.js, lmSmall: the vertices up to here are drawn always)
        window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { oraclepark: b.pos.length / 3 });
        // chalk, bases, the rubber, the dugouts and the rows of figures on the board
        const line = (p, q, w, y, m = 'opChalk') => { const l = wall(p, q); quad(m, l.P(0, -w / 2, y), l.P(l.L, -w / 2, y), l.P(l.L, w / 2, y), l.P(0, w / 2, y), UP, 0.4); };
        line(fair(0, 2), fair(0, 102), 0.55, F + 3.4 * G); line(fair(2, 0), fair(93, 0), 0.55, F + 3.4 * G); for (const [u, v] of [[0, 0], [27, 0.6], [27, 27], [0.6, 27]]) { const c = fair(u, v); line([c[0] - 0.8, c[1]], [c[0] + 0.8, c[1]], 1.6, F + 3.7 * G); } line([HP[0] + 18.4, HP[1] - 0.9], [HP[0] + 18.4, HP[1] + 0.9], 0.6, F + 4.5 * G);
        for (const s of [-1, 1]) { const w = wall([HP[0] + 13 * R2, HP[1] + s * 13 * R2], [HP[0] + 35 * R2, HP[1] + s * 35 * R2], s); block('opSteelL', w, 0, w.L, 13.6, 17.8, 3, 4.3); block('opShade', w, 0.4, w.L - 0.4, 13.4, 13.8, F, 3.4); }
        for (let i = 0; i < 9; i++) for (const [a, y] of [[5, 31], [5, 27.4], [BL - 14, 31], [BL - 14, 27.4], [5, 22], [BL - 14, 22]]) if ((i * 7 + y) % 5 > 0.9) pane('opChalk', BW, a + i, a + i + 0.6, y, y + 1.5, 0.5, 0.4);
        // the arcade's piers, one between each two arches, the rail on the promenade, lamps along it
        for (let i = 0; i <= N; i++) { const s = S0 + i * PIT; block('opCreamD', AW, s - 0.7, s + 0.7, 0, 0.4, 0.4, 6.3); }
        for (const [s0, s1, dp] of DECKS) { yield; for (const y of [1.6, 2.2]) quad('opLine', AW.P(s0, dp + 0.2, y), AW.P(s1, dp + 0.2, y), AW.P(s1, dp + 0.2, y + 0.25), AW.P(s0, dp + 0.2, y + 0.25), AW.out); for (let i = 0; i <= 17; i++) { const p = AW.P(lerp(s0, s1, i / 17), dp + 0.1, 0); b.box('opLine', p[0], 0.5, p[2], 0.3, 0.3, 2); } }
        for (let i = 0; i < 12; i++) { const p = AW.P(lerp(4, AL + 6, i / 11), i < 6 ? 10.6 : 20, 0); b.rod('opSteel', [p[0], 0.5, p[2]], [p[0], 6, p[2]], 0.22, 0.16, 4, { cap: false, cap0: false }); b.box('opArch', p[0], 5.8, p[2], 0.8, 0.8, 1, { lit: 1 }); if (i % 2) b.light([p[0], 6.4, p[2]], 'warm', 0.45); }
        // pennants along the roof's edge and the right-field wall, orange, black and cream
        for (let i = 1; i < NS; i++) { const p = S(i, 55, 38.2), t = S(i, 55, 42.6), a = S(i + 0.22, 55, 42.4), c = S(i + 0.22, 55, 40.9), d = S(i, 55, 40.6); b.beam('opLine', p, t, 0.28, 0.28, { cap: false }); const m = ['opSign', 'opShade', 'opChalk'][i % 3], o = [ST[i][2] * 1e3, 0, ST[i][3] * 1e3]; quad(m, t, a, c, d, o); quad(m, t, a, c, d, o.map(v => -v)); }
        // palms: in the plaza at Third and King, and at the corner by the water
        const palm = (x, z, h, y0) => { const X0 = { cap: false, cap0: false }; b.rod('opTrunk', [x, y0, z], [x, y0 + h, z], 0.5, 0.34, 5, X0); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + x, c = Math.cos(a), s = Math.sin(a), A = [x, y0 + h - 0.1, z], B = [x + c * 2.4, y0 + h + 0.8, z + s * 2.4], E = [x + c * 4.4, y0 + h - 1.5, z + s * 4.4], w = 0.85, L = [B[0] - s * w, B[1] - 0.35, B[2] + c * w], R = [B[0] + s * w, B[1] - 0.35, B[2] - c * w]; quad('opFrond', A, L, E, B, UP); quad('opFrond', A, B, E, R, UP); } };
        yield; for (const [x, z] of [[-101, 73], [-107, 67], [-113, 76], [-106, 83], [-118, 86], [-111, 92], [-123, 97], [-116, 103], [-126, 110], [-118, 116]]) palm(x, z, 11 + (x * 7 & 3) * 0.7, 2.6);
        for (const [x, z] of [[164, 88], [168, 78], [170, 67], [173, 56], [177, 70], [174, 82]]) palm(x, z, 10.5 + (z & 3) * 0.7, 0.2);
        yield; for (const [x, z] of [[72, -44], [84, -33], [130, 20], [142, 24]]) palm(x, z, 11, 2);
        for (let i = 0; i < 3; i++) { const p = AW.P(206 + i * 11, 19 - i * 3, 0); palm(p[0], p[2], 10.5 + (i & 1), 0.5); }
        // kayaks waiting in the cove for a home run
        const SEA = -35.1 * (window.M3D.land.lower ? window.M3D.land.lower(...window.M3D.land.proj([OP[0] + OC[0] / MX, OP[1] - OC[1] / 111320])) : 1); for (const [s, o, r, m] of [[118, 42, 20, 'opBoat'], [132, 50, -30, 'opBoatR'], [147, 40, 60, 'opBoat'], [160, 52, 5, 'opChalk'], [94, 40, -50, 'opBoatR'], [178, 42, 35, 'opBoat']]) { const p = AW.P(s, o, 0); b.place(p[0], SEA, p[2], r, 1.5, () => { b.loft(m, [[[-2.6, 0.5, 0], [-2.6, 0.5, 0], [-2.6, 0.5, 0]], [[0, 0.7, -0.6], [0, 0.7, 0.6], [0, -0.4, 0]], [[2.6, 0.5, 0], [2.6, 0.5, 0], [2.6, 0.5, 0]]], { flat: true, cap: false }); b.box('opShade', 0, 0.6, 0, 0.7, 0.8, 1.3); }); }
      }); } });
  }

  // Chase Center at its true size on its real outline, between the streets it stands on: Third (west), Warriors Way (north), Terry Francois Boulevard and
  // the bay (east), 16th (south). lmOpen: only the arena's own outline gives way to it (its point stands in it); the two office towers, the gatehouse and
  // the shops beside it are the map's real ones. The gatehouse here goes round the real outline and hides it. ?m3d-chase=old: the arena as it was
  const CHASE_OLD = /[?&]m3d-chase=old(?:&|$)/.test(location.search), CHASE = [-122.387416, 37.767892];
  if (!CHASE_OLD) {
    window.M3D.lmOpen = Object.assign(window.M3D.lmOpen || {}, { chasecenter: true }); window.M3D.lmReal = Object.assign(window.M3D.lmReal || {}, { chasecenter: true });   // (lmReal: true size among them from a place's own view in)
    Object.assign(M, {
      ccWhite: ['#dddbd8', '#5b6684'], ccBand: ['#b7c0cc', '#505b79'], ccShade: ['#66728a', '#2f3853'], ccSeam: ['#98a2b0', '#414b67'], ccRoofA: ['#d3d6d8', '#4d5876'], ccRoofB: ['#bcc4cd', '#454f6c'], ccGut: ['#8d97a5', '#343d58'],
      ccWood: ['#7a4f3d', '#463440'], ccSoffit: ['#dd8f55', '#e8a865'], ccGlassT: ['#5f9cc9', '#d8b083'], ccGlassM: ['#356f9f', '#e4b67c'], ccGlassL: ['#234d6e', '#f0c78e'], ccMull: ['#a9c3d4', '#4a4456'], ccDark: ['#2f3b48', '#1a2030'],
      ccPave: ['#d8cfc0', '#4b4f66'], ccDeck: ['#cbc3b7', '#474b62'], ccPaveD: ['#b3a99b', '#3b3f55'], ccStep: ['#e4dccd', '#5b5f76'], ccLawn: ['#86ab58', '#2f4e3f'], ccLeaf: ['#5f9448', '#28483a'], ccLeafL: ['#8bb858', '#35593f'], ccTrunk: ['#7d5a45', '#3f3437'],
      ccInk: ['#1f2f49', '#dfe8ff'], ccBlue: ['#1f6fd0', '#5a9bff'], ccScreen: ['#eadff0', '#5c7fe6'], ccScreenB: ['#b9d0f2', '#3f5fd0'], ccLed: ['#f6f3ee', '#cfdcff'], ccName: ['#ffffff', '#f4f7ff'],
      ccMirT: ['#dfeaf3', '#8f9dc4'], ccMirM: ['#7f93a8', '#e0b07a'], ccMirL: ['#b8a890', '#5a5568'], ccPost: ['#33404c', '#171d29'],
    });
  }
  if (!CHASE_OLD) X.push({ id: 'chasecenter', lon: CHASE[0], lat: CHASE[1], ex: 2.1, ry: 0, label: 'Chase Center', core: 92, mats: mats('ccWhite', 'ccBand', 'ccShade', 'ccSeam', 'ccRoofA', 'ccRoofB', 'ccGut', 'ccWood', 'ccSoffit', 'ccGlassT', 'ccGlassM', 'ccGlassL', 'ccMull', 'ccDark', 'ccPave', 'ccDeck', 'ccPaveD', 'ccStep', 'ccLawn', 'ccLeaf', 'ccLeafL', 'ccTrunk', 'ccInk', 'ccBlue', 'ccScreen', 'ccScreenB', 'ccLed', 'ccName', 'ccMirT', 'ccMirM', 'ccMirL', 'ccPost'),
    // a round drum wrapped in swept white bands, each lapping over the one below; out of it two great arms unwind, one along the east side over a leaning glass front to a sharp prow at
    // the south-east corner, one along the north to a prow at the north-east; a shallow white dome behind a rim; on the west the glass front, the big screen, the raised plaza with its steps
    // to Third Street and the round glass gatehouse under its saucer roof; at the south-east corner the five mirrored spheres. (x east, z south, metres, from the arena's middle)
    * build(b) {
      const land = window.M3D.land, hA = window.M3D.groundAt, o = land.proj(CHASE), g0 = hA(o[0], o[1]), G = (x, z) => (hA(o[0] + x / land.UNIT_M, o[1] + z / land.UNIT_M) - g0) * land.UNIT_M / HX;   // the ground as drawn, against that at the middle, in the model's own metres
      yield; const S4 = [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], quad = (m, pts, out = [0, 1, 0], lit = 0) => b.sheet(m, pts, S4, out, 0, -lit), sm = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
      yield; const P = (a, r, y) => [Math.cos(a * D2R) * r, y, Math.sin(a * D2R) * r], tab = (T, a) => { let i = 1; while (i < T.length - 1 && a > T[i][0]) i++; return lerp(T[i - 1][1], T[i][1], (a - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); };
      yield; const steps = (a0, a1, n, f) => Array.from({ length: n + 1 }, (_, i) => f(lerp(a0, a1, i / n), i / n));
      // the plan, from the real outline: the drum's radius all round (degrees from east, towards the south), the east arm's and the north arm's
      yield; const DR = [[0, 72], [53, 73], [76, 76], [99, 80.5], [118, 82.5], [134, 82.5], [153, 81], [174, 79], [187, 76.5], [200, 74.5], [214, 72], [232, 71], [280, 72], [318, 73], [360, 72]], Do = a => tab(DR, ((a % 360) + 360) % 360), Dr = a => { const d = (((a - 322) % 360) + 360) % 360; return Do(a) - (d < 86 ? 7.5 * sm(d / 14) * sm((86 - d) / 9) : 0); };   // (Do: the round itself, which the roof keeps; Dr: the drawn wall, drawn in behind the east arm's glass)
      yield; const ER = [[322, 73.5], [343.5, 74.5], [364, 77.5], [379, 82.6], [394.6, 86.8], [408, 91]], NR = [[226, 71.5], [255.6, 74], [267, 77], [280, 80], [296, 84.5], [317, 90]];
      yield; const TOP = a => 33.4 + 0.8 * Math.cos((a - 215) * D2R), N = 60, ring = (r, y) => Array.from({ length: N }, (_, j) => { const a = j * 360 / N; return P(a, r(a), y(a)); }), O = { cap: false };
      // ---- the drum: a timber base, three swept bands, the rim
      yield; const E = [() => 7.2, a => 7.2 + (TOP(a) - 7.2) * (0.36 + 0.15 * Math.sin((2 * a + 40) * D2R)), a => 7.2 + (TOP(a) - 7.2) * (0.70 + 0.12 * Math.sin((2 * a + 165) * D2R)), TOP], at = (k, s) => a => lerp(E[k](a), E[k + 1](a), s), out = d => a => Dr(a) + d, rim = a => Do(a) - 7.5;
      yield; b.loft('ccWood', [ring(out(0.6), () => -10), ring(out(0.6), () => 7.6)], O); b.loft('ccWhite', [ring(out(1.1), () => 5.4), ring(out(1.1), () => 6.3)], O);
      yield; for (let k = 0; k < 3; k++) {
        b.loft('ccShade', [ring(out(0.2), a => E[k](a) + 0.5), ring(out(3.4), E[k])], O);
        b.loft(k === 1 ? 'ccBand' : 'ccWhite', [ring(out(3.4), E[k]), ring(out(3.5), at(k, 0.28)), ring(out(2.3), at(k, k < 2 ? 0.68 : 0.97))], O);
        b.loft(k < 2 ? 'ccShade' : 'ccWhite', [ring(out(2.3), at(k, k < 2 ? 0.68 : 0.97)), ring(out(k < 2 ? 0.8 : 1.2), at(k, 1))], O);
      }
      yield; b.loft('ccBand', [ring(out(1.2), TOP), ring(out(-2.2), a => TOP(a) + 0.3)], O); b.loft('ccShade', [ring(out(-2.2), a => TOP(a) + 0.3), ring(out(-2.8), () => 31.6)], { cap: false, flat: true });
      // ---- the roof: a grey gutter inside the rim, then the dome in gores of two near whites, its seams in rings, darker towards its foot
      yield; b.loft('ccGut', [ring(out(-2), () => 31.9), ring(a => rim(a) - 1.5, () => 32)], O);
      yield; const dome = t => 32 + 9.6 * (1 - t * t), DO = [1, 0.8, 0.57, 0.33, 0.13];
      yield; b.loft('ccRoofB', [ring(a => rim(a) + 0.5, () => 31.8), ring(rim, () => 33)], { cap: false, flat: true });
      yield; for (let g = 0; g < 20; g++) for (let i = 0; i < 4; i++) { const Q = (a, q) => P(a, rim(a) * DO[q], dome(DO[q]) + 1); for (let h = 0; h < 3; h++) { const a = g * 18 + h * 6; quad((g + (i === 3 ? 1 : 0)) % 2 ? 'ccRoofA' : 'ccRoofB', [Q(a, i), Q(a + 6, i), Q(a + 6, i + 1), Q(a, i + 1)]); } }
      yield; for (const q of [0.8, 0.57, 0.33]) b.loft('ccSeam', [ring(a => rim(a) * q + 0.55, () => dome(q) + 1.1), ring(a => rim(a) * q - 0.55, () => dome(q) + 1.3)], O);
      yield; b.lathe('ccGut', 0, 0, [[9.6, 41], [9.2, 43.6], [8.6, 43.8]], 20); b.lathe('ccRoofA', 0, 0, [[7.6, 43.7], [7, 44.6], [0, 45.2]], 20, O);
      // ---- an arm: a closed section carried round, one per step; and a strip of wall between two edges
      yield; const arm = (m, R, a0, a1, n, sec, o2) => b.loft(m, steps(a0, a1, n, (a, t) => sec(tab(R, a), t, a).map(([r, y]) => P(a, r, y))), Object.assign({ flat: true, cap0: true }, o2));
      yield; const wall = (m, a0, a1, n, lo, hi, lit = 0) => { const L = steps(a0, a1, n, (a, t) => [P(a, ...lo(a, t)), P(a, ...hi(a, t)), a]); for (let i = 0; i < n; i++) quad(m, [L[i][0], L[i + 1][0], L[i + 1][1], L[i][1]], P((L[i][2] + L[i + 1][2]) / 2, 400, 0), lit); };
      yield; const flat = (m, a0, a1, n, p, q, down, lit = 0) => { const L = steps(a0, a1, n, (a, t) => [P(a, ...p(a, t)), P(a, ...q(a, t))]); for (let i = 0; i < n; i++) quad(m, [L[i][0], L[i + 1][0], L[i + 1][1], L[i][1]], [0, down ? -400 : 400, 0], lit); };
      // ---- the east arm: the lobby, the ribbon, the glass leaning out as it climbs, the open gallery under a timber soffit, and over it the great white visor, rising to the prow
      yield; const e0 = 322, e1 = 408, eR = a => tab(ER, a), vT = t => 33.6 + 8.4 * Math.pow(t, 1.35), vB = t => vT(t) - lerp(8.6, 5, t), gT = t => vB(t) - lerp(0.4, 5.6, sm(t)), K = [[9.4, -5], [0, -1.4]];
      yield; const gl = (f, d = 0) => (a, t) => [eR(a) - lerp(5, 1.6, f) + d, lerp(9.4, gT(t), f)];
      yield; arm('ccWhite', ER, e0, e1, 24, (r, t) => [[r + 1.6, vB(t)], [r + 2.6, lerp(vB(t), vT(t), 0.5)], [r + 1.8, vT(t)], [r - 2, vT(t) + 0.5], [lerp(r - 4, 62, sm(t * 3)), lerp(vT(t), 34.3, sm(t * 3))], [66, 31], [r - 8, vB(t) + 1]]);
      yield; flat('ccSoffit', e0, e1, 24, (a, t) => [eR(a) + 1.5, vB(t) - 0.05], (a, t) => [eR(a) - 13, vB(t) - 0.05], true, 0.5);
      yield; wall('ccSoffit', e0, e1, 24, (a, t) => [eR(a) - 9, gT(t) - 1], (a, t) => [eR(a) - 9, vB(t)], 0.42);
      yield; flat('ccBand', e0, e1, 24, (a, t) => [eR(a) - 1.4, gT(t)], (a, t) => [eR(a) - 9.2, gT(t)]);
      yield; wall('ccGlassT', e0, e1, 24, gl(0.7), gl(1), 0.13); wall('ccGlassM', e0, e1, 24, gl(0.3), gl(0.7), 0.15); wall('ccGlassL', e0, e1, 24, gl(0), gl(0.3), 0.2);
      yield; wall('ccBlue', e0, e1, 24, a => [eR(a) - 4.4, 7.6], a => [eR(a) - 4.4, 9.5], 0.5); flat('ccBand', e0, e1, 24, a => [eR(a) - 4.4, 7.6], a => [eR(a) - 9, 7.6], true, 0.2);
      yield; wall('ccGlassL', e0, e1, 24, a => [eR(a) - 8, -8], a => [eR(a) - 8, 7.7], 0.34);
      yield; { const a = e1, R = eR(a), side = (m, r0, r1, y0, y1, lean, lit) => quad(m, [P(a, r0, y0), P(a, r1, y0), P(a, r1 + lean, y1), P(a, r0, y1)], P(a + 90, 400, 0), lit); side('ccGlassL', 70, R - 5, -6, 9.4, 0, 0.3); side('ccGlassM', 70, R - 5, 9.4, 22, 2.1, 0.24); side('ccGlassT', 70, R - 2.9, 22, gT(1), 1.3, 0.22); side('ccBand', 70, R - 9, gT(1), vB(1), 0, 0); }   // (the prow's own side, facing 16th Street)
      // ---- the north arm: a white wall, a ribbon of glass, a terrace under a second visor, opening out to the north-east prow in two decks
      yield; const n0 = 226, n1 = 317, nT = t => 34 + 5 * Math.pow(t, 1.4), wT = t => 14 + 1.5 * t;
      yield; arm('ccWhite', NR, n0, n1, 22, (r, t) => [[r + 0.6, 7.2], [r + 1.6, 9.5], [r + 0.8, wT(t)], [66, wT(t)], [66, 7.2]]);
      yield; wall('ccWood', n0, n1, 22, a => [tab(NR, a) - 1.4, -8], a => [tab(NR, a) - 1.4, 7.3]);
      yield; wall('ccGlassM', n0, n1, 22, (a, t) => [tab(NR, a) - 2.5, wT(t)], a => [tab(NR, a) - 2, 21.4], 0.26);
      yield; arm('ccBand', NR, n0, n1, 22, (r, t) => [[r + 0.4 + 2.6 * t, 21], [r + 0.6 + 2.6 * t, 23.6], [66, 23.6], [66, 21]]);
      yield; wall('ccGlassT', n0, n1, 22, (a, t) => [tab(NR, a) - 2 - 6 * t, 23.4], (a, t) => [tab(NR, a) - 2 - 6 * t, nT(t) - 5], 0.24);
      yield; flat('ccSoffit', n0, n1, 22, (a, t) => [tab(NR, a) + 0.8, nT(t) - 5.05], a => [66, 28], true, 0.4);
      yield; arm('ccWhite', NR, n0, n1, 22, (r, t) => [[r + 0.8, nT(t) - 5], [r + 1.7, nT(t) - 2.4], [r + 1, nT(t)], [r - 2, nT(t) + 0.4], [lerp(r - 4, 63, sm(t * 3)), 34.3], [66, 29.4]]);
      yield; { const a = n1, R = tab(NR, a); quad('ccGlassM', [P(a, 68, wT(1)), P(a, R - 2.5, wT(1)), P(a, R - 2, 21.4), P(a, 68, 21.4)], P(a + 90, 400, 0), 0.26); quad('ccGlassT', [P(a, 68, 23.5), P(a, R - 8, 23.5), P(a, R - 8, nT(1) - 5), P(a, 68, nT(1) - 5)], P(a + 90, 400, 0), 0.24); quad('ccWood', [P(a, 68, -6), P(a, R - 1.4, -6), P(a, R - 1.4, 7.4), P(a, 68, 7.4)], P(a + 90, 400, 0)); }
      // ---- the west front: a tall glass box set into the bands, its south edge cut on a slant, and before it the big screen
      yield; const wA = 154, wB = 203, wR = a => Dr(a) + 5, wY = t => 22.5 - 2.4 * t, DK = 4.6;
      yield; wall('ccGlassL', wA, wB, 12, a => [wR(a), -2], a => [wR(a) + 0.4, 9.5], 0.34); wall('ccGlassM', wA, wB, 12, a => [wR(a) + 0.4, 9.5], (a, t) => [wR(a) + 1.2, wY(t) - 4.5], 0.26); wall('ccGlassT', wA, wB, 12, (a, t) => [wR(a) + 1.2, wY(t) - 4.5], (a, t) => [wR(a) + 1.6, wY(t)], 0.22);
      yield; flat('ccBand', wA, wB, 12, (a, t) => [wR(a) + 2.2, wY(t) + 0.3], (a, t) => [Dr(a) - 1, wY(t) + 0.3]); wall('ccWhite', wA, wB, 12, (a, t) => [wR(a) + 2.2, wY(t) - 0.6], (a, t) => [wR(a) + 2.2, wY(t) + 0.3]);
      yield; for (const [a, s] of [[wA, -90], [wB, 90]]) quad('ccGlassM', [P(a, 70, -2), P(a, wR(a), -2), P(a, wR(a) + 1.6, wY(s > 0 ? 1 : 0)), P(a, 70, wY(s > 0 ? 1 : 0))], P(a + s, 400, 0), 0.24);
      yield; const SX = -89.5, SZ = 9, scr = (u, v, d = 0) => [SX - d - (v - 0.5) * 1.6, lerp(7.2, 23.4, v), SZ + u * (14.6 + 1.2 * v)];   // (u from -1, its north edge, to 1; v from its foot to its top; it leans out a little)
      yield; b.loft('ccWhite', [[scr(-1.05, -0.06, -1.4), scr(1.05, -0.06, -1.4), scr(1.05, 1.06, -1.4), scr(-1.05, 1.06, -1.4)], [scr(-1.05, -0.06), scr(1.05, -0.06), scr(1.05, 1.06), scr(-1.05, 1.06)]], { flat: true, cap0: true });
      yield; quad('ccScreenB', [scr(-1, 0, 0.2), scr(1, 0, 0.2), scr(1, 0.32, 0.2), scr(-1, 0.32, 0.2)], [-400, 0, 0], 0.6); quad('ccScreen', [scr(-1, 0.32, 0.2), scr(1, 0.32, 0.2), scr(1, 1, 0.2), scr(-1, 1, 0.2)], [-400, 0, 0], 0.6);
      yield; for (const u of [-0.8, 0.8]) b.beam('ccPost', [SX + 0.6, DK - 1, SZ + u * 14], [SX + 0.6, 8, SZ + u * 14], 1.1);
      // ---- the ground: the paved block to its kerbs, on the ground as drawn; the raised plaza on the west and north
      yield; const uv = (u, v) => [u * 0.9972 + v * 0.0751 - 25, v * 0.9972 - u * 0.0751 - 12], pt = (u, v, h) => { const [x, z] = uv(u, v); return [x, G(x, z) + h, z]; }, U0 = -115, U1 = 117.5, V0 = -92, V1 = 101, NU = 12, NV = 10;
      yield; for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const u = lerp(U0, U1, i / NU), u1 = lerp(U0, U1, (i + 1) / NU), v = lerp(V0, V1, j / NV), v1 = lerp(V0, V1, (j + 1) / NV); quad('ccPave', [pt(u, v, 0.4), pt(u1, v, 0.4), pt(u1, v1, 0.4), pt(u, v1, 0.4)]); }
      yield; const slab = (m, ps, y, y0 = -8) => b.loft(m, [ps.map(([x, z]) => [x - 25, y0, z - 12]), ps.map(([x, z]) => [x - 25, y, z - 12])], { flat: true });
      yield; slab('ccDeck', [[-104, -36], [-40, -36], [-40, 66], [-62, 62], [-104, 41]], DK); slab('ccDeck', [[-36, -87], [98, -85], [98, -52], [60, -40], [-50, -30], [-50, -48]], DK - 0.04);
      yield; const flight = (x0, x1, z0, z1, n, y0, y1) => { for (let i = 0; i < n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, (i + 1) / n); b.box('ccStep', (x + x1) / 2 - 25, -4, (z0 + z1) / 2 - 12, Math.abs(x1 - x), z1 - z0, 4 + y); const s = Math.sign(x0 - x1), X = x - 25 + s * 0.06; quad('ccPaveD', [[X, y - 0.05, z0 - 12], [X, y - 0.05, z1 - 12], [X, lerp(y0, y1, i / n), z1 - 12], [X, lerp(y0, y1, i / n), z0 - 12]], [s * 400, 0, 0]); } };
      yield; flight(-116, -103.5, -19.5, -8, 7, 1.6, DK); flight(-114.5, -103.5, 25.5, 38, 6, 2, DK); flight(110, 97.5, -76, -57, 8, 0.6, DK);
      // ---- the gatehouse on Third Street: a round glass hall, a white ribbon climbing round it, a saucer roof (it goes round the real outline, 12 m, and hides it)
      yield; const gx = -106.6 - 25, gz = 8 - 12, gR = (k, y, n = 22) => Array.from({ length: n }, (_, j) => { const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [gx + c * 11.5 * k + s * 1.2 * k, y, gz + s * 18.8 * k]; });
      yield; b.loft('ccGlassL', [gR(1.07, -4), gR(1.03, 7)], { cap: false, lit: 0.34 }); b.loft('ccGlassM', [gR(1.03, 7), gR(1.02, 13.9)], { cap: false, lit: 0.28 });
      yield; b.loft('ccShade', [gR(1.0, 13.7), gR(1.26, 15.1)], { cap: false }); b.loft('ccWhite', [gR(1.28, 15.1), gR(1.31, 15.7), gR(1.24, 16.2), gR(0.6, 17), gR(0.01, 17.2)], { cap: false });
      yield; { const n = 20, L = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = (-100 - 190 * t) * D2R, k = lerp(1.22, 1.08, sm(t * 2)), y = 5 + 6 * sm(t * 1.25); return [gx + Math.cos(a) * 11.5 * k + Math.sin(a) * 1.2, y, gz + Math.sin(a) * 18.8 * k]; }); for (let i = 0; i < n; i++) { const p = L[i], q = L[i + 1], up = (r, h) => [r[0], r[1] + h, r[2]]; quad('ccLed', [p, q, up(q, 2), up(p, 2)], [((p[0] + q[0]) / 2 - gx) * 90, 0, ((p[2] + q[2]) / 2 - gz) * 30], 0.4); } }
      // ==== from here on what is a pixel or less from afar: drawn only close in (js/map3d.js, lmSmall: the vertices up to here are drawn always)
      yield; window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { chasecenter: b.pos.length / 3 });
      // the panel joints on the bands, staggered from band to band; the glass fronts' bars; the gallery's columns
      yield; const T3 = (a, r, y, w) => { const c = P(a, r, y), t = [-Math.sin(a * D2R) * w / 2, Math.cos(a * D2R) * w / 2]; return [[c[0] - t[0], y, c[2] - t[1]], [c[0] + t[0], y, c[2] + t[1]]]; }, bar = (m, a, r0, y0, r1, y1, w, lit = 0) => { const p = T3(a, r0, y0, w), q = T3(a, r1, y1, w); quad(m, [p[0], p[1], q[1], q[0]], P(a, 400, 0), lit); };
      yield; for (let k = 0; k < 3; k++) for (let a = 52 + k * 2.3; a < 232; a += 6.9) { if (k < 2 && a > wA - 2 && a < wB + 2 && E[k](a) < 20) continue; bar('ccSeam', a, Dr(a) + 3.5, at(k, 0.03)(a), Dr(a) + 3.6, at(k, 0.28)(a), 0.4); bar('ccSeam', a, Dr(a) + 3.6, at(k, 0.28)(a), Dr(a) + 2.4, at(k, k < 2 ? 0.68 : 0.95)(a), 0.4); }
      yield; for (let a = 325, i = 0; a < 407.5; a += 2.75, i++) { const t = (a - e0) / (e1 - e0), l = gl(0, 0.2)(a, t), h = gl(1, 0.2)(a, t); bar('ccMull', a, ...l, ...h, 0.35); bar('ccMull', a, eR(a) - 7.8, 0, eR(a) - 7.8, 7.6, 0.3); if (i % 4 === 2 && t > 0.15) b.cyl('ccWhite', ...P(a, eR(a) - 3.6, gT(t)), 0.65, 0.65, vB(t) - gT(t), 7, O); if (i % 4 === 0) b.cyl('ccWhite', ...P(a, eR(a) - 5.2, 0), 0.6, 0.6, 7.7, 7, O); }
      yield; for (const f of [0.15, 0.3, 0.5, 0.7, 0.85]) wall('ccMull', e0, e1, 24, (a, t) => { const p = gl(f, 0.18)(a, t); return p; }, (a, t) => { const p = gl(f, 0.18)(a, t); return [p[0], p[1] + 0.3]; });
      yield; for (let a = wA + 3; a < wB; a += 4) { const t = (a - wA) / (wB - wA); bar('ccMull', a, wR(a) + 0.2, DK, wR(a) + 1.75, wY(t), 0.35); } for (const y of [9.4, 14]) wall('ccMull', wA, wB, 12, a => [wR(a) + 0.9, y], a => [wR(a) + 0.95, y + 0.35]);
      yield; for (let a = 230; a < 316; a += 4.5) { const t = (a - n0) / (n1 - n0), r = tab(NR, a); bar('ccMull', a, r - 2.3, wT(t), r - 1.8, 21.2, 0.35); }
      yield; for (let j = 0; j < 22; j++) { const p = gR(1.08, 0)[j], q = gR(1.04, 0)[j], d = [p[0] - gx, p[2] - gz], l = Math.hypot(d[0], d[1]) / 0.18, w = [-d[1] / l, d[0] / l]; quad('ccMull', [[p[0] - w[0], 1, p[2] - w[1]], [p[0] + w[0], 1, p[2] + w[1]], [q[0] + w[0], 13.9, q[2] + w[1]], [q[0] - w[0], 13.9, q[2] - w[1]]], [d[0] * 90, 0, d[1] * 30]); }
      // the name in stroke letters, on the glass over the spheres and on the screen (and on the bands over the screen, ?m3d-sffix=old: there it stood twice on one wall): S(s, y) the point s along and y up
      yield; const F = { ' ': [], C: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0]], H: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 2, 2, 2]], A: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [0, 1.7, 2, 1.7]], S: [[2, 4, 0, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]], E: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0], [0, 2, 1.7, 2]], N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]], T: [[0, 4, 2, 4], [1, 4, 1, 0]], R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.8, 2, 2, 0]] };
      yield; const word = (str, s0, y0, k, S, n, m, lit) => [...str].forEach((ch, i) => F[ch].forEach(([u0, v0, u1, v1]) => { const L = Math.hypot(u1 - u0, v1 - v0), d = [(u1 - u0) / L * 0.4, (v1 - v0) / L * 0.4], e = [-d[1], d[0]], q = (u, v) => S(s0 + (i * 3.1 + u) * k, y0 + v * k); quad(m, [q(u0 - d[0] + e[0], v0 - d[1] + e[1]), q(u0 - d[0] - e[0], v0 - d[1] - e[1]), q(u1 + d[0] - e[0], v1 + d[1] - e[1]), q(u1 + d[0] + e[0], v1 + d[1] + e[1])], n, lit); }));
      yield; const name = (mid, y, k, S, n, m, lit) => word('CHASE CENTER', mid - 18.05 * k, y, k, S, n, m, lit);   // (twelve places 3.1 wide, the last 2: its middle at mid)
      yield; name(0, 16.2, 1.34, (s, y) => { const a = 387 - s / 86 / D2R, t = (a - e0) / (e1 - e0), f = (y - 9.4) / (gT(t) - 9.4); return P(a, gl(f, 0.55)(a, t)[0], y); }, P(387, 400, 0), 'ccName', 1.25);
      yield; if (!FIX) name(0, 25.6, 1.0, (s, y) => { const a = 171 - s / 82 / D2R; return P(a, Dr(a) + 4.3, y); }, [-400, 0, 0], 'ccInk', 0.7);
      yield; name(0, 14.6, 0.62, (s, y) => scr(s / 15.2, (y - 7.2) / 16.2, 0.45), [-400, 0, 0], 'ccInk', 0.8);
      // the plant and the gantries on the roof
      yield; b.loft('ccGut', [ring(a => rim(a) * 0.46, () => dome(0.46) + 2.4), ring(a => rim(a) * 0.46 - 0.7, () => dome(0.46) + 2.4)], O); for (let i = 0; i < 10; i++) { const a = i * 36 + 9, p = P(a, rim(a) * 0.46, 0); b.box('ccGut', p[0], dome(0.46), p[2], 1.6, 1.6, 2.2, { ry: -a }); }
      yield; for (let i = 0; i < 6; i++) { const a = 196 + i * 9, p = P(a, 55, 0); b.box(i % 2 ? 'ccBand' : 'ccGut', p[0], dome(0.8), p[2], 4.2, 5.6, 3.6, { ry: -a }); }
      // paving joints: on the plaza in arcs round the screen's foot, at the south-east corner in rings round the spheres
      yield; const SP = [101 * Math.cos(36 * D2R), 101 * Math.sin(36 * D2R)], hoop = (m, x, z, r0, r1, a0, a1, n, y) => { for (let i = 0; i < n; i++) { const c = (a, r) => { const u = x + Math.cos(a * D2R) * r, v = z + Math.sin(a * D2R) * r; return [u, y == null ? G(u, v) + 0.55 : y, v]; }, p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n); quad(m, [c(p, r0), c(q, r0), c(q, r1), c(p, r1)]); } };
      yield; for (const r of [11, 14.5]) hoop('ccPaveD', SP[0], SP[1], r, r + 0.7, 0, 360, 24); for (const r of [12, 20, 28]) hoop('ccPaveD', SX - 1, SZ - 10, r, r + 0.8, 112, 262, 14, DK + 0.12);
      // the five mirrored spheres, in a ring: the sky in the top of each, a dark horizon, the paving below
      yield; const rr = 3.3; for (let i = 0; i < 5; i++) { const a = (i * 72 + 20) * D2R, x = SP[0] + Math.cos(a) * 7.4, z = SP[1] + Math.sin(a) * 7.4, y = G(x, z) + 0.4, q = f => [rr * Math.sin(f * Math.PI), y + (rr - rr * Math.cos(f * Math.PI)) / HX]; b.lathe('ccMirL', x, z, [q(0.12), q(0.27), q(0.42)], 12, O); b.lathe('ccMirM', x, z, [q(0.42), q(0.56)], 12, { cap: false, lit: 0.12 }); b.lathe('ccMirT', x, z, [q(0.56), q(0.7), q(0.85), q(1)], 12, O); }
      // trees: along 16th Street and the boulevard, in rows on the plaza, and two palms before the gatehouse; lamps and bollards; the planters by the steps
      yield; const tr = (x, z, y, r, h, m = 'ccLeaf') => { b.cyl('ccTrunk', x, y - 0.5, z, 0.3, 0.22, h * 0.45, 4, O); b.lathe(m, x, z, [[r * 0.55, y + h * 0.28], [r, y + h * 0.5], [r * 0.72, y + h * 0.82], [0, y + h]], 6, O); b.lathe('ccLeafL', x + r * 0.3, z + r * 0.25, [[r * 0.6, y + h * 0.56], [r * 0.5, y + h * 0.85], [0, y + h * 1.04]], 6, O); };
      yield; for (let i = 0; i < 11; i++) { const [x, z] = uv(-42 + i * 11.5, 97.5); tr(x, z, G(x, z), 2.4, 7); } for (let i = 0; i < 8; i++) { const [x, z] = uv(114.5, -70 + i * 13); tr(x, z, G(x, z), 2.4, 7); }
      yield; for (const [x, z] of [[-92, -24], [-82, -24], [-72, -24], [-92, -15], [-82, -15], [-92, 32], [-82, 34], [-72, 36]]) { b.box('ccWood', x - 25, DK, z - 12, 5, 5, 0.9); b.box('ccLawn', x - 25, DK + 0.9, z - 12, 4.4, 4.4, 0.15); tr(x - 25, z - 12, DK + 0.8, 2.7, 7.5); }
      yield; for (let i = 0; i < 3; i++) { const x = -114.5 + i * 3.8, y = 2.4 + i * 0.95; b.box('ccWood', x - 25, -4, -36.4, 3.4, 8.4, 4 + y + 0.6); b.box('ccLawn', x - 25, y + 0.6, -36.4, 2.6, 7.8, 0.25); }
      yield; for (const z of [-21, 28]) { const x = -117 - 25, y = G(x, z - 12); b.cyl('ccTrunk', x, y, z - 12, 0.5, 0.36, 10, 6, O); for (let k = 0; k < 7; k++) { const a = k * 51.4 * D2R, c = Math.cos(a), s = Math.sin(a), q = (l, h, w) => [[x + c * l - s * w, y + h, z - 12 + s * l + c * w], [x + c * l + s * w, y + h, z - 12 + s * l - c * w]]; const A = q(0.2, 9.8, 0.3), B = q(2.2, 11, 0.7), C = q(4, 9, 0.15); quad('ccLeaf', [A[0], A[1], B[1], B[0]]); quad('ccLeafL', [B[0], B[1], C[1], C[0]]); } }
      yield; const lampAt = (u, v) => { const [x, z] = uv(u, v), y = G(x, z); b.cyl('ccPost', x, y, z, 0.22, 0.14, 8, 5, O); b.lathe('ccLed', x, z, [[0.2, y + 7.8], [0.65, y + 8.3], [0, y + 9]], 6, { cap: false, lit: 1.1 }); };
      yield; for (const [u, v] of [[-30, 99.5], [4, 99.5], [38, 99.5], [72, 99.5], [102, 99.5], [116, 80], [116, 48], [116, 16], [116, -16]]) lampAt(u, v);
      yield; for (let i = 0; i < 26; i++) { const [u, v] = i < 13 ? [78 + i * 2.8, 100.4] : [116.9, 98 - (i - 13) * 2.8], [x, z] = uv(u, v), y = G(x, z); b.box('ccPost', x, y, z, 0.6, 0.6, 1.5); }
      // the railings: the plaza's edges, the gallery and the north-east decks, the ribbon
      yield; const rail = (pts, h = 1.2) => { for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; b.beam('ccMull', [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], 0.25, 0.25, O); b.beam('ccMull', p, [p[0], p[1] + h, p[2]], 0.2, 0.2, O); } };
      yield; rail(steps(288, 316.5, 8, (a, t) => P(a, tab(NR, a) + 2.4 + 0.6 * t, 23.6))); rail([[-122.8, DK, 29], [-90, DK, 28.8]]); rail([[73, DK, -69], [73, DK, -88]].map(p => p));
      // night: the glass, the soffits, the screen and the name give the light; a few soft pools where people gather
      yield; b.light([SP[0], 5, SP[1]], 'warm', 0.7); b.light([SX - 6, 12, SZ], 'cool', 0.9); b.light([gx - 8, 6, gz], 'warm', 0.8); for (const a of [335, 362, 395]) b.light(P(a, eR(a) + 2, 6), 'warm', 0.8);
    } });
  if (CHASE_OLD) X.push({ id: 'chasecenter', lon: -122.3877, lat: 37.7688, ex: 2.1, ry: 0, label: 'Chase Center', mats: mats('sfTree'),
    // Chase Center, 41 m: a rounded arena wrapped in layered white bands that swoop up and down round its dark glass body and roll over into a low white roof, the tall glass entrance on its plaza to the south-west (set at the north of its site so the higher Potrero block in front does not hide it)
    build(b) {
      const N = 24, ring = (y0, amp, ph, rx, rz) => se(0, 0, 0, rx, rz, N).map(([x, , z], j) => { const a = j / N * Math.PI * 2 + Math.PI / N; return [x, y0 + amp * Math.sin(2 * a + ph), z]; });
      b.loft('concreteLight', [se(-8, -20, 8, 100, 82, 20), se(-8, 0.6, 8, 100, 82, 20)]);
      b.loft('glassDark', [se(0, -20, 0, 74, 59, N), se(0, 39, 0, 72, 57, N)], { win: [36, 6], glow: 1.1, cap: false });
      [[11, 4.4, 0.2], [19.5, 5, 1.5], [28, 4.2, 2.8], [35.5, 2.2, 4]].forEach(([y, amp, ph], k) => {
        const rx = 76 - k * 0.8, rz = 61 - k * 0.8;
        b.loft('white', [ring(y - 2.4, amp, ph, rx, rz), ring(y, amp, ph, rx + 3.8, rz + 3.8), ring(y + 2.4, amp, ph, rx + 0.6, rz + 0.6)], { cap: false });
      });
      b.loft('white', [[38.4, 73, 58], [41, 62, 49], [43, 40, 31], [44, 12, 9]].map(([y, rx, rz]) => se(0, y, 0, rx, rz, N)));
      b.box('glass', -68, -20, 55, 36, 12, 46, { ry: -45, win: [9, 4], glow: 1.3 });
      b.box('white', -69, 26, 56, 42, 17, 1.4, { ry: -45 });
      for (const [x, z] of [[-98, 18], [-80, 76], [-44, 92]]) tree(b, x, z, 5, 12, 0.6);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.light([Math.cos(a) * 84, 18, Math.sin(a) * 68], 'cool', 2.2); }
    } });

  // ---------- the Castro, the Mission ----------
  X.push({ id: 'castrotheatre', lon: OLD ? -122.4349 : -122.43488, lat: 37.7620, ex: 3.8, ry: OLD ? 0 : 184, label: 'Castro Theatre', mats: mats(...(FIX ? ['sfTile'] : []), 'sfStucco', 'sfR3'),
    // the Castro Theatre, 1922: the Spanish Colonial Baroque front on Castro Street (pilasters, the great arched window, an ornate stepped crest with urn finials) on a cream stucco auditorium and stage house, the V-shaped lit marquee over the sidewalk, and the tall vertical CASTRO sign, cream letters on red, standing out over the street and above the crest
    * build(b) {
      const TL = FIX ? 'sfTile' : 'dome';
      b.box('sfStucco', -19, -20, 0, 36, 24, 34);
      b.frustum(TL, -19, 14, 0, 36, 24, 32, 9, 3.4);
      b.box('sfStucco', -33, -20, 0, 9, 26, 40); b.box(TL, -33, 20, 0, 9.4, 26.4, 0.6);
      const half = [[13, -20], [13, 20.6], [12, 21.4], [10.4, 21.4], [9, 21.9], [7, 23.1], [5, 24.4], [3.2, 25], [2.2, 26.9], [1, 27.9], [0, 28.3]];
      const out = [...half, ...half.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
      b.loft('stone', [0, 2.4].map(x => out.map(([z, y]) => [x, y, z])), { flat: true, cap0: true });
      for (const z of [-12, -6.4, 6.4, 12]) b.box('trim', 2.6, 0, z, 0.5, 1.6, Math.abs(z) > 10 ? 21.4 : 22.8);
      for (const z of [-12.2, -7, 7, 12.2]) { const y = Math.abs(z) > 10 ? 21.4 : 23.1; b.lathe('stone', 1.2, z, [[0.8, y], [1, y + 0.9], [0.45, y + 1.9], [0, y + 2.6]], 6, { cap: false }); }
      b.lathe('stone', 1.2, 0, [[1.3, 28], [1.5, 29.1], [0.6, 30.2], [0, 31.4]], 6, { cap: false });
      panel(b, 'trim', archP(2.45, 0, 0, 1, 8.4, 17.4, 4.7), [1, 0, 0]);
      panel(b, 'glassDark', archP(2.5, 0, 0, 1, 9, 17.4, 3.9), [1, 0, 0], { lit: 0.8 });
      b.box('glassDark', 2.5, 0, 0, 0.3, 14, 4.4, { win: [5, 1], glow: 1.2 });
      const V = y => [[2.5, y, -11], [2.5, y, 11], [10, y, 0]];
      b.loft('lamp', [V(4.6), V(7.4)], { flat: true, cap0: true, lit: 1.2 });
      yield; b.loft('red', [V(7.4), V(8.1)].map(r => r.map(p => [p[0] + 0.2, p[1], p[2] * 1.03])), { flat: true, lit: 0.5 });
      // the vertical sign: a cream blade edged in red, CASTRO in red stroke letters down both faces (?m3d-sffix=old); in life a red blade edged in cream, its letters cream
      b.box(FIX ? 'white' : 'red', 5.2, 8.4, 0, 5, 0.7, 26.2, { lit: 0.4 }); b.box(FIX ? 'red' : 'white', 5.2, 8.6, 0, 4.6, 0.9, 25.8);
      const F = { C: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0]], A: [[0, 0, 1, 4], [1, 4, 2, 0], [0.5, 1.6, 1.5, 1.6]], S: [[2, 4, 0, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]], T: [[0, 4, 2, 4], [1, 4, 1, 0]], R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.7, 2, 2, 0]], O: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0]] };
      for (const f of [-1, 1]) [...'CASTRO'].forEach((ch, i) => F[ch].forEach(([u0, v0, u1, v1]) => {
        const P = (u, v) => [5.2 + f * (u - 1) * 1.2, 30.4 - i * 4.15 + v * 0.8, f * 0.47], p = P(u0, v0), q = P(u1, v1), L = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L * 0.3, (q[1] - p[1]) / L * 0.3], n = [-d[1], d[0]];
        panel(b, FIX ? 'white' : 'red', [[p[0] - d[0] + n[0], p[1] - d[1] + n[1], p[2]], [p[0] - d[0] - n[0], p[1] - d[1] - n[1], p[2]], [q[0] + d[0] - n[0], q[1] + d[1] - n[1], p[2]], [q[0] + d[0] + n[0], q[1] + d[1] + n[1], p[2]]], [0, 0, f], { lit: 1.3 });
      }));
      b.lathe('sfR3', 5.2, 0, [[0.9, 34.4], [1.2, 35.2], [0, 36.4]], 6, { cap: false, lit: 0.8 });
      b.light([7, 6, 0], 'warm', 1.6); b.light([6, 26, 0], 'red', 1.2);
    } });

  X.push({ id: 'rainbowflag', lon: -122.4352, lat: 37.7626, ex: 5.5, ry: 0, label: 'Rainbow flag, Harvey Milk Plaza', mats: mats('sfR1', 'sfR2', 'sfR3', 'sfR4', 'sfR5', 'sfR6'),
    // the rainbow flag over Harvey Milk Plaza: a 21 m pole and a 9 by 6 m flag of six stripes, flying east on the ocean wind
    build(b) {
      b.cyl('stone', 0, -20, 0, 3.6, 3.6, 21.2, 8);
      b.cyl('metal', 0, 1, 0, 0.35, 0.2, 21.5, 6);
      const cols = ['sfR1', 'sfR2', 'sfR3', 'sfR4', 'sfR5', 'sfR6'];
      for (let k = 0; k < 6; k++) {
        const y1 = 21.6 - k, y0 = y1 - 1;
        b.loft(cols[k], Array.from({ length: 7 }, (_, i) => { const t = i / 6, x = 0.3 + t * 9, z = Math.sin(t * Math.PI * 1.6) * 0.9 * t; return [[x, y0, z - 0.12], [x, y1, z - 0.12], [x, y1, z + 0.12], [x, y0, z + 0.12]]; }), { flat: true, cap0: true, lit: 0.35 });
      }
      b.light([0, 23, 0], 'white', 0.8);
    } });

  X.push({ id: 'missiondolores', lon: -122.4270, lat: 37.7642, ex: 4.2, ry: 0, label: 'Mission Dolores', mats: mats(...(FIX ? ['sfTile'] : []), 'sfGold', 'sfRose'),
    // Mission Dolores: the small whitewashed adobe mission of 1791 (red tile roof, four thick columns, three bells in its gable) dwarfed by the 1918 basilica beside it to the north, its ornate cream front with rose window and two tall belfry towers under tiled domes; both face Dolores Street
    * build(b) {
      const TL = FIX ? 'sfTile' : 'dome';
      const zm = 16; // the mission
      b.box('white', -17, -20, zm, 34, 10, 27, { win: [6, 1], glow: 0.5 });
      gableX(b, TL, -35, 0.4, 7, zm, 6.3, 3.6);
      const mf = [[6, -20], [6, 7.6], [4.6, 8.6], [2.6, 11.2], [1.2, 12.6], [0, 13]], mo = [...mf, ...mf.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
      b.loft('white', [0, 1.4].map(x => mo.map(([z, y]) => [x, y, zm + z])), { flat: true, cap0: true });
      for (const s of [-1, 1]) b.beam(TL, [0.7, 7.7, zm + s * 6.4], [0.7, 13.3, zm], 2, 0.7);
      for (const dz of [-4.4, -1.5, 1.5, 4.4]) b.cyl('whiteShade', 2.1, 0, zm + dz, 0.7, 0.62, 7.6, 6);
      b.box('white', 1.8, 7.4, zm, 2.6, 12.2, 0.9);
      for (const dz of [-2.4, 0, 2.4]) panel(b, 'dark', archP(1.45, zm + dz, 0, 1, 8.8, 9.9, 0.7, 4), [1, 0, 0]);
      panel(b, 'dark', archP(1.45, zm, 0, 1, 0, 3, 1.2, 4), [1, 0, 0], { lit: 0.5 });
      const zb = -15; // the basilica
      b.box('stone', -24, -20, zb, 46, 24, 37, { win: [8, 2], glow: 0.8 });
      gableX(b, TL, -47, -1, 17, zb, 12.8, 6.5);
      const bf = [[8.8, -20], [8.8, 21], [7, 22], [4.8, 24.6], [2.4, 25.4], [1.2, 27.6], [0, 28]], bo = [...bf, ...bf.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
      b.loft('stone', [-1, 1.4].map(x => bo.map(([z, y]) => [x, y, zb + z])), { flat: true });
      for (const dz of [-6, 6]) b.box('trim', 1.6, 0, zb + dz, 0.5, 1.2, 22);
      panel(b, 'trim', archP(1.45, zb, 0, 1, 0, 6.4, 3.4), [1, 0, 0]); panel(b, 'glassDark', archP(1.5, zb, 0, 1, 0, 6, 2.6), [1, 0, 0], { lit: 0.6 });
      b.rod('sfRose', [1.3, 15.6, zb], [1.9, 15.6, zb], 2.8, 2.8, 10, { lit: 1 });
      for (const s of [-1, 1]) {
        const z = zb + s * 12.4;
        b.box('stone', 0.2, -20, z, 6.8, 6.8, 52, { win: [2, 4], glow: 0.6 });
        b.box('trim', 0.2, 32, z, 7.8, 7.8, 1);
        b.box('stoneShade', 0.2, 33, z, 6, 6, 6, { win: [2, 1], glow: 1.1 });
        b.box('trim', 0.2, 39, z, 7.2, 7.2, 0.8);
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cyl('stone', 0.2 + dx * 3.1, 39.8, z + dz * 3.1, 0.6, 0, 2.4, 4);
        b.cyl('stone', 0.2, 39.8, z, 2.6, 2.6, 2.4, 8, { win: [8, 1], glow: 1 });
        yield; b.lathe(TL, 0.2, z, [[3.3, 42.2], [3.1, 43.8], [2.3, 45.4], [1.1, 46.5], [0, 46.9]], 8, { cap: false });
        b.cyl('stone', 0.2, 46.7, z, 0.7, 0.7, 1.4, 6); b.lathe(TL, 0.2, z, [[0.9, 48.1], [0, 49]], 6, { cap: false });
        b.box('sfGold', 0.2, 48.8, z, 0.35, 0.35, 3); b.box('sfGold', 0.2, 50.4, z, 0.35, 1.6, 0.35);
        b.light([3, 36, z], 'warm', 0.8);
      }
      b.light([4, 8, zm], 'warm', 0.9);
    } });

  // ---------- Golden Gate Park: the Music Concourse ----------
  if (LM4_OLD) X.push({ id: 'deyoung', lon: -122.4686, lat: 37.7715, ex: 1.9, ry: 0, label: 'de Young Museum', mats: mats('sfCopper'),
    // the de Young, tower 44 m: a long, low perforated-copper body of three parallel gallery bars round planted courts, each under a flat roof with deep overhangs and a great canopy over the entrance, and the copper tower that twists (exaggerated here to 65 degrees) as it rises to its glass lookout
    build(b) {
      for (const [x, z, w, d] of [[-8, -33, 124, 17], [4, -3, 136, 19], [-6, 27, 118, 16]]) {
        b.box('sfCopper', x, -20, z, w, d, 30, { win: [30, 2], glow: 0.5 });
        b.box('sfCopper', x, 10, z, w + 6, d + 1.4, 1.3);
      }
      b.box('sfCopper', 78, 10, 8, 26, 44, 1.3);
      for (const [z, d] of [[-18, 9], [12.25, 9.5]]) b.box('sfLawn', -4, -20, z, 112, d, 20.7);
      for (const [x, z] of [[-40, -18], [-6, 12.25], [22, -18]]) tree(b, x, z, 3.6, 9, 0.7);
      const twist = y => -72 * Math.max(0, y) / 54;
      b.loft('sfCopper', [-20, 0, 9, 18, 27, 36, 45, 50].map(y => b.rect(46, y, -30, 30, 13, twist(y))), { flat: true, win: [6, 12], glow: 0.6 });
      b.loft('glass', [50, 54].map(y => b.rect(46, y, -30, 30, 13, twist(y))), { flat: true, win: [8, 1], glow: 1.2 });
      b.box('sfCopper', 46, 54, -30, 31.5, 14.5, 0.8, { ry: twist(54) });
    } });
  else X.push({ id: 'deyoung', lon: -122.46865, lat: 37.771486, ex: 1.9, ry: 41.9, label: 'de Young Museum', mats: L4.deyoung,
    // the de Young, turned as it stands, its long front to the Music Concourse (x north-east along it, z out to the concourse): one low block of dimpled copper going from brown to green, 134 by 80 m, with an entrance
    // court and planted courts cut into it like slits, its roof carried far out over the café terrace at the south-west end; at the north-east corner the tower, 44 m, whose floors slew round as they
    // rise (each floor's plan is OpenStreetMap's) to a glass lookout. The block's outline and courts are from memory of the building, set by the tower's foot, the concourse and the tea garden's fence
    * build(b) {
      // (what it stands on, for the buildings of the City's records round it (js/map3d.js lmRows): its block, its café's roof and its front walk, cut into strips; the small buildings beside and behind it are not it and stand; the two this model draws itself give way to it: ?m3d-sffix=old, where the records' would stand too)
      { const c = Math.cos(41.9 * D2R), s = Math.sin(41.9 * D2R), P = [[-67, -40], [67, -40], [67, 47], [-67, 47], [-87, 35], [-80, 1], [-67, -10]].map(([x, z]) => [x * c + z * s, z * c - x * s]), x0 = Math.min(...P.map(p => p[0])), x1 = Math.max(...P.map(p => p[0])), n = 14;
        window.M3D.lmRows = Object.assign(window.M3D.lmRows || {}, { deyoung: Array.from({ length: n }, (_, i) => { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), Z = []; P.forEach((p, k) => { const q = P[(k + 1) % P.length]; if (p[0] >= a && p[0] <= b) Z.push(p[1]); for (const x of [a, b]) if ((p[0] - x) * (q[0] - x) < 0) Z.push(lerp(p[1], q[1], (x - p[0]) / (q[0] - p[0]))); }); return [a, Math.min(...Z), b, Math.max(...Z)]; }) }); if (PB) for (const [x, z, r] of [[-20.7, -56.6, 4], [-91.6, -21.7, 4.5]]) { const X = x * c + z * s, Z = z * c - x * s; window.M3D.lmRows.deyoung.push([X - r, Z - r, X + r, Z + r]); } }
      const H = 11.2, Q = L4.quad, noise = (u, v) => Math.sin(u * 0.13 + v * 0.31) + Math.sin(u * 0.047 - v * 0.6 + 1.7) + 0.8 * Math.sin(u * 0.29 + 4.1), skin = ['dyDark', 'dyBrown', 'dyBrown', 'dyRust', 'dyGreen'], G = L4.ground([-122.46865, 37.771486], 41.9), late = [];
      const OUT = PB ? [[-67, 40], [67, 40], [67, -6.6], [29, -6.5], [-3.5, -12], [-4, -13], [67, -13.1], [67, -40], [-67, -40], [-67, -18.2], [-27.4, -18.2], [-12.3, -13], [-12.6, -12], [-62, -12], [-67, -14.8]] : [[-67, 40], [67, 40], [67, 4], [27, 5], [25, 0.5], [67, -5], [67, -40], [-67, -40], [-67, -29], [-16, -31], [-17, -26.5], [-67, -20.5]];
      const FERN = PB ? [[-62, 5.1], [-30.9, 10.6], [-62, 16.3]] : [[-47, -8], [30, -20], [31, -15], [-46, 0]], COURT = PB ? [[13.4, 5.2], [28.4, 2.6], [50.9, 10.3], [28.9, 18.9], [13.4, 15.8]] : [[-6, 11], [12, 9], [15, 27], [-3, 29]];   // (its courts are the City's outline's: a wedge cut in from each end, a planted triangle and the entrance court; ?m3d-parkbits=old: from memory)
      // a wall of copper plates from p to q, three courses of them, each plate its own tone; dots: its dimples, larger and smaller as a picture printed in dots, close in
      const out = (p, q) => L4.out(q, p), copper = (p, q, y0, y1, seed, dots) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = out(p, q), N = [n[0], 0, n[1]], m = Math.max(1, Math.round(L / 5.2)), at = (u, y, d) => [lerp(p[0], q[0], u) + n[0] * d, y, lerp(p[1], q[1], u) + n[1] * d];
        Q(b, 'dyDark', [at(0, -20, 0), at(1, -20, 0), at(1, y0, 0), at(0, y0, 0)], N);
        for (let r = 0; r < 3; r++) { const a = lerp(y0, y1, r / 3), c = lerp(y0, y1, (r + 1) / 3), cut = [0]; for (let i = r % 2 ? 0.5 : 1; i < m - 0.01; i++) cut.push(i / m); cut.push(1); for (let i = 0; i + 1 < cut.length; i++) { const v = noise(cut[i] * L + seed, r * 3) + r * 0.25; Q(b, skin[clampI(Math.floor((v + 3) / 1.05), 0, 4)], [at(cut[i], a, 0), at(cut[i + 1], a, 0), at(cut[i + 1], c, 0), at(cut[i], c, 0)], N); } }
        if (dots) late.push(() => { const k = Math.floor(L / 1.7); for (let i = 0; i < k; i++) for (let r = 0; r < 6; r++) { const u = (i + 0.5 + (r % 2) * 0.5) * 1.7, v = noise(u * 1.9 + seed * 3, r * 1.4), s = 0.16 + 0.16 * v; if (s < 0.12 || u > L - 0.6) continue; const y = y0 + 1 + r * (y1 - y0 - 1.8) / 5.4, e = u / L, w = Math.min(0.5, s) / L; Q(b, r > 2 ? 'dyDot' : 'dyDark', [at(e - w, y, 0.06), at(e, y - w * L, 0.06), at(e + w, y, 0.06), at(e, y + w * L, 0.06)], N); } }); };
      const closed = (P, f) => P.forEach((p, i) => f(p, P[(i + 1) % P.length], i));
      yield* window.M3D.each(OUT, 2, (p, i) => copper(p, OUT[(i + 1) % OUT.length], 0.6, H, i * 37, PB ? i < 2 || i > 5 && i < 9 || i > 13 : i < 2 || i > 4 && i < 8 || i > 10)); for (const P of [FERN, COURT]) { yield; closed(P, (p, q, i) => copper(p, q, 0.6, H, i * 23 + 9)); }
      // the roof, one sheet of duller copper with a lighter edge round it and round every court; seams, lights over the galleries
      L4.floor(b, 'dyRoof', OUT, [FERN, COURT], H); for (const P of [OUT, FERN, COURT]) { yield; closed(P, (p, q) => { const n = out(p, q), e = 0.55; Q(b, 'dyEdge', [[p[0], H, p[1]], [q[0], H, q[1]], [q[0], H + e, q[1]], [p[0], H + e, p[1]]], [n[0], 0, n[1]]); Q(b, 'dyEdge', [[p[0], H + e, p[1]], [q[0], H + e, q[1]], [q[0] - n[0] * 1.1, H + e, q[1] - n[1] * 1.1], [p[0] - n[0] * 1.1, H + e, p[1] - n[1] * 1.1]], [0, 1, 0]); Q(b, 'dyDark', [[p[0] - n[0] * 1.1, H, p[1] - n[1] * 1.1], [q[0] - n[0] * 1.1, H, q[1] - n[1] * 1.1], [q[0] - n[0] * 1.1, H + e, q[1] - n[1] * 1.1], [p[0] - n[0] * 1.1, H + e, p[1] - n[1] * 1.1]], [-n[0], 0, -n[1]]); }); }
      const flat = (m, x0, x1, z0, z1, y, lit) => Q(b, m, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], lit); for (const [x0, x1, z0, z1, m] of PB ? [[-20, 4, 22, 30, 'dyRoofG'], [-48, -22, -37, -24, 'dyRoofB'], [40, 62, 22, 30, 'dyRoofB']] : [[-62, -40, 4, 21, 'dyRoofG'], [24, 46, 9, 36, 'dyRoofG'], [-34, -12, 31, 38, 'dyRoofB'], [-12, 22, -38, -27, 'dyRoofB'], [-64, -54, 24, 38, 'dyRoofB'], [36, 56, -20, -10, 'dyRoofG']]) flat(m, x0, x1, z0, z1, H + 0.2);
      for (const [x, z, k] of PB ? [[-56, 33.5, 3], [22, 33, 3], [-52, -5, 3], [40, -26, 1], [2, -35, 3]] : [[-56, 33.5, 3], [22, 33, 3], [-58, 9, 3], [-2, 3, 1], [40, -26, 1], [2, -35, 3]]) for (let i = 0; i < k; i++) { b.box('dyEdge', x + i * 14.5, H, z, 11, 2.4, 0.7); flat('dySky', x + i * 14.5 - 5, x + i * 14.5 + 5, z - 0.8, z + 0.8, H + 0.85, 0.3); }
      // the great roof out over the café terrace, dark under it, and the glass front of the café below
      { const E = (y, g) => [[-66.5, y, 40 - g], [-87, y, 35], [-80, y, 1], [-66.5, y, -10]]; b.loft('dyEdge', [E(H - 0.9, 0), E(H + 0.3, 0)], { flat: true, cap0: true }); L4.floor(b, 'dyRoof', E(0, 0.6).map(p => [p[0], p[2]]), [], H + 0.45); }
      const glass = (p, q, y0, y1, lit) => { const n = out(p, q), at = (t, y) => [lerp(p[0], q[0], t) + n[0] * 0.12, y, lerp(p[1], q[1], t) + n[1] * 0.12], m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4)); for (let i = 0; i < m; i++) Q(b, 'dyGlass', [at((i + 0.06) / m, y0), at((i + 0.94) / m, y0), at((i + 0.94) / m, y1), at((i + 0.06) / m, y1)], [n[0], 0, n[1]], lit); };
      glass([-67, -14], [-67, 38], 0.8, 5, 0.45); glass([-64, 40], [-36, 40], 0.8, 4.2, 0.45); glass([28, 40], [60, 40], 5.2, 6.6, 0.4); glass([40, -40], [-46, -40], 4.6, 6, 0.35);
      // the way in: an opening through the front to the court, its crack-lined paving; the courts' planting
      const DX = PB ? 14 : 0; b.push(new THREE.Matrix4().makeTranslation(DX, 0, 0));
      Q(b, 'dyVoid', [[0, 0.3, 40.14], [13, 0.3, 40.14], [13, 6.4, 40.14], [0, 6.4, 40.14]], [0, 0, 1]); Q(b, 'dyGlass', [[1, 0.3, 40.22], [12, 0.3, 40.22], [12, 5.6, 40.22], [1, 5.6, 40.22]], [0, 0, 1], 0.4); for (const x of [0, 4.3, 8.7, 13]) b.box('dyEdge', x, 0, 40.3, 0.5, 0.5, 6.6); b.pop();
      L4.floor(b, 'ttPath', COURT, [], 1.2); L4.floor(b, 'dyFern', FERN, [], 1.4); for (const P of PB ? [[[29, -6.5], [-3.5, -12], [-4, -13], [70, -13.1], [70, -6.6]], [[-70, -18.2], [-27.4, -18.2], [-12.3, -13], [-12.6, -12], [-62, -12], [-70, -16]]] : [[[27, 5], [25, 0.5], [70, -5.4], [70, 4]], [[-70, -29], [-16, -31], [-17, -26.5], [-70, -20.2]]]) L4.floor(b, 'dyFern', P, [], 1.2);
      for (const [x, z, r, h] of PB ? [[14, -11.2, 1.3, 9], [26, -10.2, 1.8, 11.5], [37, -9.9, 2.3, 12.5], [48, -9.9, 2.3, 11], [60, -9.9, 2.6, 13], [-25, -15, 1.7, 10], [-36, -15.1, 2.3, 12.5], [-47, -15.1, 2.2, 10.5], [-58, -15.1, 2.4, 12.5], [-56, 10.4, 2.7, 12], [-47, 10.7, 1.9, 10], [21, 13.5, 2.2, 10]] : [[-38, -5.4, 2.8, 11], [-24, -7.6, 2.4, 9], [-8, -10, 2.8, 12.5], [10, -13.4, 2.4, 10], [23, -16.4, 2, 9], [37, 2, 2, 10], [49, 1, 2.8, 13], [61, 0, 2.6, 10.5], [-28, -28.2, 2, 9.5], [-44, -26.6, 2.6, 12], [-59, -25.4, 2.8, 11]]) tree(b, x, z, r, h, 0.8, 'dyTree');
      // the tower: its floors' long sides slew round while its ends stay square to the block; plates of copper, the lookout's glass, a thin roof
      const S = y => clampF((y - 13) / 29, 0, 1), PL = y => { const t = S(y), f = 62.2 - 4.7 * t, r = 62.2 + 11.7 * t; return [[f - 4.6, -12.7], [f + 4.6, -12.7], [r + 4.6, -40.4], [r - 4.6, -40.4]]; }, side = (i, u, y) => { const P = PL(y), p = P[i], q = P[(i + 1) % 4]; return [lerp(p[0], q[0], u), y, lerp(p[1], q[1], u)]; }, NR = [[0, 0, 1], [1, 0, 0.2], [0, 0, -1], [-1, 0, -0.2]];
      const TY = [H - 0.6, 15.2, 19.2, 23.2, 27.2, 31.2, 35.2, 39]; for (let i = 0; i < 4; i++) { const m = i % 2 ? 6 : 2; for (let r = 0; r + 1 < TY.length; r++) for (let j = 0; j < m; j++) { const v = noise(j * 4.6 + i * 31 + 5, r * 2.2) + 0.12 * r; Q(b, skin[clampI(Math.floor((v + 2.6) / 1.05), 0, 4)], [side(i, j / m, TY[r]), side(i, (j + 1) / m, TY[r]), side(i, (j + 1) / m, TY[r + 1]), side(i, j / m, TY[r + 1])], NR[i]); }
        for (let j = 0; j < m; j++) Q(b, 'dyGlass', [side(i, (j + 0.03) / m, 39), side(i, (j + 0.97) / m, 39), side(i, (j + 0.97) / m, 42.7), side(i, (j + 0.03) / m, 42.7)], NR[i], 0.6);
        late.push(() => { const k = i % 2 ? 17 : 6; for (let j = 0; j < k; j++) for (let r = 0; r < 14; r++) { const v = noise(j * 2.9 + i * 17, r * 1.1 + 2), s = 0.14 + 0.15 * v; if (s < 0.13) continue; const u = (j + 0.5 + (r % 2) * 0.35) / k, y = 12.6 + r * 1.88, w = Math.min(0.46, s), e = w / (i % 2 ? 28 : 9.2), d = NR[i], P = (a, c) => { const q = side(i, a, c); return [q[0] + d[0] * 0.1, q[1], q[2] + d[2] * 0.1]; }; Q(b, 'dyPin', [P(u - e, y), P(u, y - w), P(u + e, y), P(u, y + w)], d, 0.35); } }); }
      { const grow = (y, g) => PL(y).map(([x, z], i) => [x + (i === 1 || i === 2 ? g : -g), y, z + (i < 2 ? g : -g)]); b.loft('dyEdge', [grow(42.7, 0.5), grow(44, 0.5)], { flat: true, cap0: true }); yield; b.loft('dyDark', [grow(38.9, -0.6), grow(42.8, -0.6)], { flat: true, cap: false }); }
      // the forecourt, following the ground: a broad walk in, one along the front, and the old palms before the wall
      const walk = (x0, x1, z0, z1, n) => { for (let i = 0; i < n; i++) { const c = (x, z) => [x, G(x, z) + 0.32, z], a = lerp(x0, x1, i / n), d = lerp(x0, x1, (i + 1) / n); Q(b, 'ttPath', [c(a, z0), c(d, z0), c(d, z1), c(a, z1)], [0, 1, 0]); } }; walk(-66, 66, 41.5, 46.5, 9); for (const z of [46.5, 53, 59.5]) walk(1 + DX, 12 + DX, z, z + 6.5, 1);
      for (const [x, z, h] of [[-52, 53, 10], [-38, 51, 11.5], [-24, 53, 9.5], [-9, 51, 11], [PB ? 6 : 22, PB ? 53 : 51, 11], [37, 53, 9.5], [52, 51, 11.5]]) L4.palm(b, x, G(x, z), z, h);
      // the two small things beside the museum that the City's outlines have, both clear of its walls: a store 7.4 by 6.2 m and 4.9 m high behind it, and in the garden past its café a drum 6.8 m across and 4.5 m high in a round bank 10.4 m across (the skyspace set in the sculpture garden, by all it looks to be)
      if (PB) part(b, 'the two small buildings by the de Young', () => { const y = G(-20.7, -56.6); b.box('dyPale', -20.7, y - 6, -56.6, 7.4, 6.2, 10.9); b.box('dyPaleS', -20.7, y + 4.9, -56.6, 7.9, 6.7, 0.35); b.box('dyGlass', -22.6, y + 1.9, -56.6, 1.6, 6.3, 1.4); b.box('dyDark', -18.8, y, -56.6, 1.5, 6.34, 2.6);
        const x = -91.6, z = -21.7, g = G(x, z); b.lathe('dyLawn', x, z, [[8.2, g - 1.6], [5.3, g + 1.9], [4.5, g + 2.1], [3.4, g + 2.1]], 18, { cap: false }); b.lathe('dyPale', x, z, [[3.4, g - 1], [3.4, g + 4.2], [3.55, g + 4.2], [3.55, g + 4.5], [1.2, g + 4.7]], 16, { cap: false }); b.cyl('dyVoid', x, g + 4.6, z, 1.2, 1.2, 0.12, 10); });
      window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { deyoung: [b.pos.length / 3, 60] }); yield; late.forEach(f => f());
    } });

  if (LM4_OLD) X.push({ id: 'calacademy', lon: -122.4661, lat: 37.7699, ex: 1.8, ry: 0, label: 'California Academy of Sciences', mats: mats('sfLawn'),
    // the California Academy of Sciences: one flat glass-walled block, 11 m, under a wide canopy whose green living roof swells into seven domes, the planetarium and the rainforest the largest
    build(b) {
      b.box('glass', 0, -20, 0, 136, 100, 30, { win: [26, 2], glow: 1 });
      b.box('glassRoof', 0, 10, 0, 154, 118, 1);
      b.box('sfLawn', 0, 10.6, 0, 140, 104, 0.8);
      b.box('glassRoof', 0, 11, 0, 22, 30, 0.6, { lit: 0.4 });
      const dome = (x, z, R, h, n) => b.lathe('sfLawn', x, z, [[R, 11.2], [R * 0.9, 11.2 + h * 0.45], [R * 0.66, 11.2 + h * 0.8], [R * 0.34, 11.2 + h * 0.97], [0, 11.2 + h]], n, { cap: false });
      dome(-32, -4, 26, 15, 12); dome(32, -4, 26, 15, 12);
      for (const [x, z, R, h] of [[-50, 34, 11, 6], [-18, 34, 12, 6.5], [16, 36, 10, 5.5], [50, 32, 11, 6], [0, -38, 10, 5]]) dome(x, z, R, h, 8);
    } });
  else X.push({ id: 'calacademy', lon: -122.466084, lat: 37.769818, ex: 1.8, ry: 221.9, label: 'California Academy of Sciences', mats: L4.calacademy,
    // the California Academy of Sciences, turned as it stands (z out to the Music Concourse, x to the south-west): glass walls two storeys high under a living roof 140 by 84 m that rolls over seven hills, the
    // two great ones over the planetarium and the rainforest, 21 m, set with round glass portholes; the glass square in its middle, the terrace on the roof, and all round it a wide canopy of solar
    // panels on slim columns. The planted roof's outline, its square and its terrace are OpenStreetMap's; the hills and the walls under them are from memory
    * build(b) {
      const Q = L4.quad, Y = 11.2, HILLS = [[-35, -2, 22.5, 11], [35, -2, 22.5, 11], [-53, 28, 13, 4.8], [-26, 30, 10.5, 3.8], [0, -26, 13.5, 5.2], [56, 29, 12, 4.4], [57, -28.5, 12, 4.2]];
      const hill = (x, z) => { let y = 0; for (const [a, c, R, h] of HILLS) { const s = ((x - a) ** 2 + (z - c) ** 2) / (R * R); if (s < 1) y += h * (1 - s) * (1 - s) * (1 + 1.1 * s); } return y; }, nor = (x, z) => { const e = 0.4, a = (hill(x - e, z) - hill(x + e, z)) / (2 * e), c = (hill(x, z - e) - hill(x, z + e)) / (2 * e), l = Math.hypot(a, 1, c); return [a / l, 1 / l, c / l]; };
      // the walls: glass, white bars, the floor between the storeys; the old African Hall's stone at the concourse's north-east corner
      yield; b.box('caInside', 0, -20, 0, 130, 77, 30.4); b.box('caStone', 0, -20, 0, 131.4, 78.4, 21.1);
      const wall = (p, q, n, m) => { const at = (t, y, d) => [lerp(p[0], q[0], t) + n[0] * d, y, lerp(p[1], q[1], t) + n[1] * d], N = [n[0], 0, n[1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), w = 0.22 / L; for (let i = 0; i < m; i++) { const on = (i * 7 + m) % 5 < 3; Q(b, on ? 'caGlassW' : 'caGlass', [at(i / m, 1.1, 0.25), at((i + 1) / m, 1.1, 0.25), at((i + 1) / m, 10.4, 0.25), at(i / m, 10.4, 0.25)], N, on ? 0.4 : 0.12); }
        for (let i = 0; i <= m; i++) Q(b, 'caFrame', [at(i / m - w, 1, 0.45), at(i / m + w, 1, 0.45), at(i / m + w, 10.4, 0.45), at(i / m - w, 10.4, 0.45)], N); for (const y of [5.4, 9.6]) Q(b, 'caFrame', [at(0, y, 0.42), at(1, y, 0.42), at(1, y + 0.5, 0.42), at(0, y + 0.5, 0.42)], N); };
      wall([-34, 38.5], [65, 38.5], [0, 1], 20); wall([65, -38.5], [-65, -38.5], [0, -1], 24); wall([65, 38.5], [65, -38.5], [1, 0], 14); wall([-65, -38.5], [-65, 12], [-1, 0], 9);
      b.box('caStone', -50, -20, 26, 32.5, 27, 30.4); for (let i = 0; i < 6; i++) { b.box('caStoneL', -63.5 + i * 5.4, 0, 39.6, 1.3, 0.8, 9.4); if (i < 5) Q(b, 'caGlass', [[-62 + i * 5.4, 2.2, 39.62], [-59.6 + i * 5.4, 2.2, 39.62], [-59.6 + i * 5.4, 8.4, 39.62], [-62 + i * 5.4, 8.4, 39.62]], [0, 0, 1], 0.12); }
      // the way in under the roof, its doors lit, and the steps
      Q(b, 'caGlassW', [[-12, 1, 39.2], [12, 1, 39.2], [12, 10.2, 39.2], [-12, 10.2, 39.2]], [0, 0, 1], 0.7); for (const x of [-12, -6, 0, 6, 12]) b.box('caFrame', x, 0, 39.4, 0.5, 0.7, 10.4); b.box('caStoneL', 0, -20, 41.5, 30, 6, 21); b.box('caStoneL', 0, -20, 44.6, 34, 5, 20.5);
      // the canopy: a white-edged plate on slim columns, dark blue panels laid along it
      const EX = 77, EZ = 49, IX = 69.8, IZ = 41.8, plate = (y0, y1, g) => b.loft('caFrame', [b.rect(0, y0, 0, 2 * (EX + g), 2 * (EZ + g)), b.rect(0, y1, 0, 2 * (EX + g), 2 * (EZ + g))], { flat: true, cap0: true }); plate(10.4, 11.05, 0);
      const cell = (x, z, w, d) => Q(b, 'caSolar', [[x - w / 2, 11.2, z - d / 2], [x + w / 2, 11.2, z - d / 2], [x + w / 2, 11.2, z + d / 2], [x - w / 2, 11.2, z + d / 2]], [0, 1, 0]);
      for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const x = -EX + 1 + (i + 0.5) * (2 * EX - 2) / 26; cell(x, s * 45.5, 5.1, 5.2); if (s > 0 && Math.abs(x) < 13) cell(x, 39, 5.1, 5); } for (let i = 0; i < 14; i++) for (const s of [-1, 1]) { const z = -IZ + (i + 0.5) * 2 * IZ / 14, in5 = z > -16 && z < 22.6 ? 65.4 : IX + 0.4; cell(s * (EX - 0.6 + in5) / 2, z, EX - 0.6 - in5, 5.2); }
      const post = (x, z) => b.cyl('caFrame', x, -8, z, 0.34, 0.34, 18.6, 5, { cap: false }); yield; for (let i = 0; i < 15; i++) for (const s of [-1, 1]) post(-74.5 + i * 149 / 14, s * 47); for (let i = 1; i < 9; i++) for (const s of [-1, 1]) post(s * 74.5, -47 + i * 94 / 9);
      // the living roof: one sheet of meadow over the hills, in patches of three greens, a low kerb round it
      const cuts = (l, step) => { const o = []; for (let i = 0; i + 1 < l.length; i++) { const n = Math.max(1, Math.round((l[i + 1] - l[i]) / step)); for (let k = 0; k < n; k++) o.push(lerp(l[i], l[i + 1], k / n)); } o.push(l[l.length - 1]); return o; }, XS = cuts([-69.8, -65, -40, -13.2, -11, 11, 13.2, 18.1, 39.8, 65, 69.8], 4.3), ZS = cuts([-41.7, -15.9, -9.7, 19.6, 22.7, 23.7, 36, 41.8], 4.3);
      const open = (x, z) => (Math.abs(x) < 11 && z > -9.7 && z < 19.6) || (x > 18.1 && x < 39.8 && z > 23.7 && z < 36) || (Math.abs(x) < 13.2 && z > 36) || (Math.abs(x) > 65 && z > -15.9 && z < 22.7), UP = b.X([0, 0, 0]), dir = n => { const p = b.X(n), d = [p[0] - UP[0], p[1] - UP[1], p[2] - UP[2]], l = Math.hypot(...d); return d.map(v => v / l); }, uv = [0, 0];
      yield; const P = XS.map(x => ZS.map(z => [b.X([x, Y + hill(x, z), z]), dir(nor(x, z))])); yield; const G3 = ['caMoss', 'caLawn', 'caMeadow'].map(n => b.id(n)), tone = XS.map(x => ZS.map(z => { const v = Math.sin(x * 0.11 + z * 0.07) + Math.sin(z * 0.17 - x * 0.05 + 2) + 0.5 * Math.sin(x * 0.4 + z * 0.3), s = Math.max(0, 1 - nor(x, z)[1]); return [G3[v > 0.7 ? 2 : v < -0.6 ? 0 : 1], 1 - 0.75 * s - 0.1 * (hill(x, z) < 0.3)]; }));   // (each corner of the sheet its own green, so the patches run into each other; the steep sides a little darker)
      for (let i = 0; i + 1 < XS.length; i++) for (let j = 0; j + 1 < ZS.length; j++) { yield; const x = (XS[i] + XS[i + 1]) / 2, z = (ZS[j] + ZS[j + 1]) / 2; if (open(x, z)) continue; const T = (...l) => { const [p, q, r] = l.map(([a, c]) => P[i + a][j + c]), t = l.map(([a, c]) => tone[i + a][j + c]); b.tri(t[0][0], p[0], q[0], r[0], p[1], q[1], r[1], uv, uv, uv, 0, t[0][1], t[1][1], t[2][1]); b.mat.splice(-2, 2, t[1][0], t[2][0]); };
        if ((i + j) & 1) { T([0, 0], [0, 1], [1, 1]); T([0, 0], [1, 1], [1, 0]); } else { T([0, 0], [0, 1], [1, 0]); T([0, 1], [1, 1], [1, 0]); } }
      const RIM = [[69.8, 41.8], [13.2, 41.8], [13.2, 36], [-13.2, 36], [-13.2, 41.8], [-69.8, 41.8], [-69.8, 22.7], [-65, 22.7], [-65, -15.9], [-69.8, -15.9], [-69.8, -41.7], [69.8, -41.7], [69.8, -15.9], [65, -15.9], [65, 22.7], [69.8, 22.7]]; RIM.forEach((p, i) => { const q = RIM[(i + 1) % RIM.length]; b.beam('caFrame', [p[0], 11.2, p[1]], [q[0], 11.2, q[1]], 0.7, 0.8, { cap: false, cap0: false }); });
      // the square: a net of glass sagging a little over the court (its middle still 25 cm clear of the canopy's white plate, which runs on under it), white bars; the terrace on the roof with its rail
      const dip = (x, z) => Y + 1.1 - 1.0 * (1 - (x / 11) ** 2) * (1 - ((z - 5) / 14.7) ** 2); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const c = (u, v) => { const x = -11 + u * 5.5, z = -9.7 + v * 5.86; return [x, dip(x, z), z]; }; Q(b, 'caGlassW', [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)], [0, 1, 0], 0.3 + 0.1 * ((i * 2 + j) % 3)); }
      for (let i = 0; i <= 4; i++) b.tube('caFrame', [0, 1, 2, 3, 4, 5].map(j => { const x = -11 + i * 5.5, z = -9.7 + j * 5.86; return [x, dip(x, z) + 0.15, z]; }), i % 4 ? 0.2 : 0.42, 3); for (let j = 0; j <= 5; j++) b.tube('caFrame', [0, 1, 2, 3, 4].map(i => { const x = -11 + i * 5.5, z = -9.7 + j * 5.86; return [x, dip(x, z) + 0.15, z]; }), j % 5 ? 0.2 : 0.42, 3);
      Q(b, 'ttPath', [[18.1, Y + 0.1, 23.7], [39.8, Y + 0.1, 23.7], [39.8, Y + 0.1, 36], [18.1, Y + 0.1, 36]], [0, 1, 0]); for (const [p, q] of [[[18.1, 23.7], [39.8, 23.7]], [[39.8, 23.7], [39.8, 36]], [[39.8, 36], [18.1, 36]], [[18.1, 36], [18.1, 23.7]]]) b.beam('caFrame', [p[0], Y + 1.1, p[1]], [q[0], Y + 1.1, q[1]], 0.18, 0.18, { cap: false, cap0: false });
      // the forecourt, following the ground: the drive's pavement along the front and the way in to the steps
      { const G = L4.ground([-122.466084, 37.769818], 221.9), lay = (x0, x1, z0, z1, n, m) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = (u, v) => { const x = lerp(x0, x1, u / n), z = lerp(z0, z1, v / m); return [x, G(x, z) + 0.32, z]; }; Q(b, 'ttPath', [c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1)], [0, 1, 0]); } }; lay(-76, 76, 51, 56.5, 12, 1); lay(-13, 13, 46.5, 51, 3, 1); lay(-7, 7, 56.5, 74, 1, 3); }
      // a porthole on the roof at (x, z): a white curb standing out of the grass, a dark ring, its round of glass
      const port = (x, z, r, lit) => { const n = nor(x, z), y = Y + hill(x, z), s = [n[1], -n[0], 0], l = Math.hypot(s[0], s[1]), u = [s[0] / l, s[1] / l, 0], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], ring = (R, d) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2, c = Math.cos(a) * R, q = Math.sin(a) * R; return [x + u[0] * c + w[0] * q + n[0] * d, y + u[1] * c + w[1] * q + n[1] * d, z + u[2] * c + w[2] * q + n[2] * d]; });
        b.loft('caFrame', [ring(r * 1.16, -0.4), ring(r * 1.16, 0.62)], { flat: true }); panel(b, lit ? 'caPortW' : 'caPort', ring(r * 0.93, 0.7), n, { lit: lit ? 0.6 : 0.2 }); };
      for (const [cx, cz, R] of HILLS.slice(0, 2)) for (const [f, n, o] of [[0.13, 3, 0.4], [0.33, 7, 0], [0.51, 11, 0.3], [0.67, 13, 0.1]]) for (let i = 0; i < n; i++) { yield; const a = o + i / n * Math.PI * 2; port(cx + Math.cos(a) * f * R, cz + Math.sin(a) * f * R, 1.6 - 0.15 * (f > 0.6), (i * 5 + n) % 3 > 0); }
      // close in: the small hills' own portholes, and the lines of stone laid through the planting
      window.M3D.lmSmall = Object.assign(window.M3D.lmSmall || {}, { calacademy: [b.pos.length / 3, 26] });
      for (const [cx, cz, R] of HILLS.slice(2)) for (let i = 0; i < 5; i++) { yield; const a = i / 5 * Math.PI * 2 + cx; port(cx + Math.cos(a) * 0.4 * R, cz + Math.sin(a) * 0.4 * R, 1.0, i & 1); }
      for (const [x0, z0, x1, z1] of [[-15.5, -41, -15.5, 41], [15.5, -41, 15.5, 41], [-64, -21, 64, -21], [-64, 21.5, -12, 21.5], [12, 21.5, 64, 21.5]]) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 4), h = [(z1 - z0) / L * 0.3, (x1 - x0) / L * 0.3], at = (t, s) => { const x = lerp(x0, x1, t) + h[0] * s, z = lerp(z0, z1, t) + h[1] * s; return [x, Y + hill(x, z) + 0.22, z]; }; for (let i = 0; i < n; i++) Q(b, 'caLine', [at(i / n, -1), at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1)], [0, 1, 0]); }
    } });

  X.push({ id: 'teagarden', lon: -122.4703, lat: 37.7701, ex: 4.6, ry: 0, label: 'Japanese Tea Garden', mats: mats('sfLawn', 'sfTree', 'sfHedge'),
    // the Japanese Tea Garden: the five-storey red pagoda, 13 m, and the high arched drum bridge over the pond, among pines
    build(b) {
      b.box('sfHedge', 6, -20, 3, 50, 36, 20.4);
      b.loft('lagoon', [b.circ(14, 0, 8, 12, 12, 0, 7), b.circ(14, 0.7, 8, 12, 12, 0, 7)]);
      b.box('stone', -6, -20, -6, 7, 7, 21.4);
      for (let i = 0; i < 5; i++) { const s = 5.2 - i * 0.6, y = 1.4 + i * 2.25; b.box('red', -6, y, -6, s, s, 1.5); b.frustum('dark', -6, y + 1.5, -6, s + 3, s + 3, s * 0.55, s * 0.55, 0.75); }
      b.rod('sfGold', [-6, 12.6, -6], [-6, 15.5, -6], 0.25, 0.1, 4);
      const arc = Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [14 - Math.cos(a) * 5.5, 0.6 + Math.sin(a) * 3.6]; });
      b.loft('bronze', arc.map(([x, y]) => [[x, y, 6.8], [x, y, 9.2], [x, y + 0.45, 9.2], [x, y + 0.45, 6.8]]), { flat: true, cap0: true });
      for (const z of [6.8, 9.2]) b.tube('red', arc.map(([x, y]) => [x, y + 1.3, z]), 0.12, 3);
      for (const [x, z, r, h] of [[-16, 10, 3.4, 7], [-14, -16, 3, 8], [4, -12, 3.6, 6.5], [26, -6, 3.2, 7.5], [27, 17, 3, 6]]) tree(b, x, z, r, h, 0.4);
    } });

  X.push({ id: 'legion', lon: -122.5008, lat: 37.7845, ex: 2.9, ry: 0, label: 'Legion of Honor',
    // the Legion of Honor: a white Beaux-Arts palace round the open Court of Honor, the six-column portico at its head, deep Ionic colonnades in shadow down both sides of the court, the triumphal-arch gateway with its attic and paired columns on the east, and the glass pyramid in the court
    build(b) {
      b.box('white', -32, -20, 0, 24, 76, 40, { win: [10, 2], glow: 0.6 });
      b.box('whiteShade', -32, 20, 0, 20, 66, 1.4); b.box('white', -33, 21.4, 0, 12, 24, 3.4);
      b.box('stoneShade', -20.4, 1, 0, 0.6, 26, 15);
      for (let i = 0; i < 6; i++) b.cyl('white', -17.8, 1, -11 + i * 4.4, 1.15, 1, 15, 6);
      b.box('white', -18.6, 16, 0, 5, 27, 2.4); b.loft('white', [[[-21, 18.4, -13.5], [-21, 18.4, 13.5], [-21, 23.4, 0]], [[-16.2, 18.4, -13.5], [-16.2, 18.4, 13.5], [-16.2, 23.4, 0]]], { flat: true, cap0: true });
      b.box('concreteLight', 8, -20, 0, 56, 50, 20.5);
      for (const s of [-1, 1]) {
        b.box('white', 8, -20, s * 31, 54, 12, 32, { win: [8, 1], glow: 0.6 });
        b.box('stoneShade', 8, 1, s * 24.7, 52, 0.4, 10);
        for (let i = 0; i < 11; i++) b.cyl('white', -16 + i * 4.8, 1, s * 19.6, 1, 0.9, 10, 6);
        b.box('white', 8, 11, s * 22, 54, 6.6, 1.8); b.box('whiteShade', 8, 12.8, s * 22.2, 54, 6, 0.5);
      }
      b.frustum('glassRoof', 6, 0.5, 0, 9, 9, 0.4, 0.4, 5.5, { lit: 0.5 });
      // the gateway: two piers and the arch block under a cornice and attic, the arch open below its springing, paired columns on the east face
      for (const s of [-1, 1]) b.box('white', 37, -20, s * 10.6, 10, 12.4, 44);
      b.box('white', 37, 10, 0, 10, 8.8, 14);
      for (const f of [-1, 1]) panel(b, 'dark', archP(37 + f * 5.03, 0, 0, 1, 10, 10, 4.4), [f, 0, 0]);
      b.box('whiteShade', 37, 24, 0, 11, 34, 1.2); b.box('white', 37, 25.2, 0, 9, 24, 5.5);
      for (const z of [-13.4, -7.8, 7.8, 13.4]) b.cyl('white', 42.8, 1, z, 1, 0.9, 23, 6);
      b.light([32, 6, 0], 'warm', 1.2);
    } });

  X.push({ id: 'fortpoint', lon: OLD ? -122.4770 : -122.47711, lat: OLD ? 37.81015 : 37.81055, ex: 3.8, ry: OLD ? 0 : 34, label: 'Fort Point', mats: mats('sfRock'),
    // Fort Point, 1861: a hollow four-tier fort under the south end of the Golden Gate Bridge, granite below and brick above, cut square on the landward side, its open courtyard ringed by three tiers of arched casemates, a small lighthouse on the roof, standing on its granite seawall at the water (the block top is about 68 m above the water here)
    * build(b) {
      const O = [[-37, 24], [37, 24], [37, -8], [20, -24], [-20, -24], [-37, -8]], I = [[-27, 14], [27, 14], [27, -4], [15.5, -14], [-15.5, -14], [-27, -4]];
      const at = (P, y) => P.map(([x, z]) => [x, y, z]), mix = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
      b.loft('sfRock', [-80, 0.4].map(y => at(O.map(([x, z]) => [x * 1.06, z * 1.08]), y)), { flat: true });
      b.loft('concreteLight', [at(I, -20), at(I, 0.6)], { flat: true });
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6, q = [O[i], O[j], I[j], I[i]], r = [O[i], O[j], mix(O[j], I[j], 0.14), mix(O[i], I[i], 0.14)];
        b.loft('stoneShade', [at(q, -20), at(q, 5)], { flat: true, win: [7, 1], glow: 0.4 });
        b.loft('rust', [at(q, 5), at(q, 14.5)], { flat: true, win: [7, 2], glow: 0.4 });
        b.loft('stoneShade', [at(r, 14.5), at(r, 16.4)], { flat: true });
        // the casemates on the courtyard side: three tiers of dark arches
        const A = I[i], B2 = I[j], L = Math.hypot(B2[0] - A[0], B2[1] - A[1]), t = [(B2[0] - A[0]) / L, (B2[1] - A[1]) / L], m = [(A[0] + B2[0]) / 2, (A[1] + B2[1]) / 2];
        let n = [-t[1], t[0]]; if (n[0] * -m[0] + n[1] * -m[1] < 0) n = [-n[0], -n[1]];
        const k = Math.max(3, Math.round(L / 5.2));
        for (let tier = 0; tier < 3; tier++) for (let c = 0; c < k; c++) { yield; const s = (c + 0.5) / k * L, y0 = 1 + tier * 4.5; panel(b, 'dark', archP(A[0] + t[0] * s + n[0] * 0.12, A[1] + t[1] * s + n[1] * 0.12, t[0], t[1], y0, y0 + 2.2, 1.45, 3), [n[0], 0, n[1]]); }
      }
      b.cyl('white', 12, 14.5, -19, 1.9, 1.5, 8.5, 6); b.cyl('dark', 12, 23, -19, 2.3, 2.3, 0.6, 6);
      b.cyl('lamp', 12, 23.6, -19, 1.4, 1.4, 1.8, 6, { lit: 2 }); b.cyl('dark', 12, 25.4, -19, 1.9, 0, 1.7, 6);
      b.light([12, 24.5, -19], 'beam', 2);
    } });

  // ---------- the hills, the outer neighbourhoods, the shipyard ----------
  X.push({ id: 'davidsoncross', lon: -122.4538, lat: 37.7381, ex: 4, ry: 9, label: 'Mount Davidson cross', mats: mats('sfTree'),
    // the Mount Davidson cross, 31 m: a plain concrete cross on the city's highest hill, among eucalyptus
    build(b) {
      b.box('concrete', 0, -20, 0, 7, 7, 21);
      b.box('concreteLight', 0, 1, 0, 3, 3, 30.5);
      b.box('concreteLight', 0, 21, 0, 13, 3, 3);
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.4, r = 14 + (i * 5) % 9; tree(b, Math.cos(a) * r, Math.sin(a) * r, 3.2 + (i % 3) * 0.6, 13 + (i * 3) % 6); }
      b.light([0, 18, 5], 'warm', 1.4);
    } });

  X.push({ id: 'haightashbury', lon: -122.4469, lat: 37.7700, ex: 5.4, ry: 9, label: 'Haight & Ashbury', mats: mats('sfJade'),
    // Haight and Ashbury: the crossing with its big green street-sign blades on one post (HAIGHT east-west, ASHBURY north-south), painted Victorians on the corners (Queen Annes with round corner turrets and front gables, Italianates with angled bay windows, white trim and false fronts), and the fishnet-stocking legs in red heels kicking out of an upper window (Piedmont Boutique)
    build(b) {
      const HA = SFG && FIX && !/[?&]m3d-scale=big(?:&|$)/.test(location.search);   // (as the older switches had it: with ?m3d-sffix=old on its pale cross, with ?m3d-scale=big in the clearing of a model as large as from afar)
      if (HA) { const c = Math.cos(9 * D2R), n = Math.sin(9 * D2R), Z = [[9, -34.5, 44, -15], [-28, -34.5, -16, -15], [-29.5, 15, -15, 34.5]].map(([x0, z0, x1, z1]) => { const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [x * c + z * n, z * c - x * n]), X = P.map(p => p[0]), Y = P.map(p => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; });
        window.M3D.lmRows = Object.assign(window.M3D.lmRows || {}, { haightashbury: Z }); window.M3D.lmPlan = Object.assign(window.M3D.lmPlan || {}, { haightashbury: Z }); }   // (the three lots these houses stand on, in metres from the crossing: nothing else of the crossing's is cleared, so its fourth corner has its own houses)
      if (!FIX) { b.box('roadLight', 0, -1, 0, 84, 9, 1.4); b.box('roadLight', 0, -1, 0, 9, 84, 1.41); }   // (a pale cross of road of its own, as it was: it lay over the drawn streets)
      // a Victorian w wide, d deep, eaves at h, its front on z = zf facing s (1 south, -1 north), angled bays at bays[], a white cornice, a front gable or a flat false front
      const vic = (x, zf, s, w, d, h, col, gable, bays) => {
        b.box(col, x, -20, zf - s * d / 2, w, d, h + 20, { win: [3, 3], glow: 0.8 });
        for (const bx of bays) {
          const ring = (y, g) => [[bx - 2 - g, y, zf], [bx - 1.2 - g * 0.6, y, zf + s * (1.3 + g)], [bx + 1.2 + g * 0.6, y, zf + s * (1.3 + g)], [bx + 2 + g, y, zf]];
          b.loft(col, [ring(1.2, 0), ring(h - 1.6, 0)], { flat: true, win: [3, 2], glow: 0.9 });
          b.loft('trim', [ring(h - 1.6, 0.35), ring(h - 0.9, 0.35)], { flat: true });
        }
        b.box('trim', x, h - 0.3, zf + s * 0.4, w + 0.8, 1.2, 1.3);
        if (gable) { gableZ(b, 'roof', zf - s * d, zf + s * 0.2, h + 1, x, w / 2 + 0.4, 5); panel(b, col, [[x - w / 2 + 0.4, h + 1, zf + s * 0.5], [x + w / 2 - 0.4, h + 1, zf + s * 0.5], [x, h + 5.4, zf + s * 0.5]], [0, 0, s]); }
        else b.box('trim', x, h + 1, zf + s * 0.2, w + 0.4, 1, 1.5);
      };
      const turret = (x, z, r, h, col) => { b.cyl(col, x, -20, z, r, r, h + 20, 8, { win: [8, 4], glow: 0.9 }); b.cyl('trim', x, h, z, r + 0.4, r + 0.4, 0.8, 8); b.lathe('roof', x, z, [[r + 0.5, h + 0.8], [r * 0.45, h + 5.4], [0, h + 7.6]], 8, { cap: false }); };
      // (each corner's houses set back onto their own lots, clear of the drawn pavements: with the pale cross under them they stood out in the road)
      // (HA: whole on their lots, behind the pavements as they are drawn now, 15 m from the middle of each street; WX, WZ: the two west of Ashbury Street; PX, PZ: the post, on its corner's pavement)
      const DX = HA ? 5 : FIX ? 2 : 0, DZ = HA ? 11 : FIX ? 3 : 0, WX = HA ? 10 : DX * 1.5, WZ = HA ? 11 : DZ * 1.6, PX = HA ? 2.8 : 0, PZ = HA ? 5.4 : 0, at = (x, z, f) => DX ? b.place(x, 0, z, 0, 1, f) : f();
      at(DX, -DZ, () => {
      vic(12, -5.5, 1, 12, 18, 12.5, 'p5', true, [14.6]); turret(6.9, -6.9, 2.9, 15.5, 'p5');
      vic(21.5, -5.5, 1, 7, 18, 11.5, 'p1', false, [20.4]);
      vic(28.5, -5.5, 1, 7, 18, 12, 'p2', false, [27]);
      vic(35.5, -5.5, 1, 7, 18, 11, 'p6', true, [34]);
      });
      at(-WX, -WZ, () => vic(-12, -5.5, 1, 12, 18, 12, 'p0', false, [-15, -9]));
      at(-WX - (HA ? 1.5 : 0), WZ, () => { vic(-12, 5.5, -1, 12, 18, 12.5, 'p3', true, [-14.6]); turret(-6.9, 6.9, 2.9, 15.5, 'p3'); });
      // the legs: fishnet stockings and red heels kicking out of the upper window of the pink house
      at(DX, -DZ, () => { b.box('trim', 30.5, 6.8, -5.3, 2.8, 0.5, 2.8); panel(b, 'dark', vrect(30.5, 8.2, -5.0, 1, 0, 2.1, 2.2), [0, 0, 1]);
      for (const [dx, k] of [[-0.55, -0.5], [0.6, 0.7]]) { const p = [30.5 + dx, 8, -4.9], q = [30.5 + dx * 1.6 + k, 3.4, -1.1]; b.rod('dark', p, q, 0.62, 0.4, 6); b.beam('red', [q[0], q[1] + 0.2, q[2] - 0.3], [q[0], q[1] - 0.4, q[2] + 1.7], 0.8, 0.65); b.beam('red', [q[0], q[1], q[2] - 0.4], [q[0], q[1] - 1.5, q[2] - 0.5], 0.2, 0.2); } });
      // the signs: one post at the south-east corner, two long green blades with white lettering on both faces
      const G = HA ? -0.4 : 5.4, post = () => {   // (G: the middle of each blade: HA, out over the street from the post, clear of the house on its corner)
      b.rod('dark', [5.4, 0, 5.4], [5.4, 14.2, 5.4], 0.42, 0.34, 6);
      b.box('sfJade', G, 11.6, 5.4, 12.4, 0.44, 2.4, { lit: 0.3 }); b.box('sfJade', 5.4, 8.8, G, 0.44, 12.4, 2.4, { lit: 0.3 });
      for (const f of [-1, 1]) {
        [...'HAIGHT'].forEach((_, i) => { const t = (i - 2.5) * 1.75; panel(b, 'sfSign', vrect(G + f * t, 12.8, 5.4 + f * 0.23, 1, 0, 1.15, 1.45), [0, 0, f], { lit: 1 }); });
        [...'ASHBURY'].forEach((_, i) => { const t = (i - 3) * 1.6; panel(b, 'sfSign', vrect(5.4 + f * 0.23, 10, G - f * t, 0, 1, 1.05, 1.45), [f, 0, 0], { lit: 1 }); });
      }
      };
      if (HA) b.place(PX, 0, PZ, 0, 1, post); else post();
      b.light([5.4 + PX, 14.6, 5.4 + PZ], 'warm', 0.8); b.light([30.5 + DX, 6, -2 - DZ], 'warm', 0.8);
    } });

  X.push({ id: 'bison', lon: -122.4998, lat: 37.7697, ex: 4, ry: 0, label: 'Bison paddock', mats: mats('sfLawn', 'sfTree'),
    // the bison paddock, Golden Gate Park: a fenced meadow with a small herd
    build(b) {
      lawn(b, 'sfLawn', 0, 0, 40, 22);
      b.tube('sfWood', [...se(0, 1.6, 0, 40, 22, 20, 2.4), se(0, 1.6, 0, 40, 22, 20, 2.4)[0]], 0.25, 4);
      for (const [x, z, a] of [[-18, -6, 20], [-8, 4, -30], [4, -8, 60], [14, 6, 10], [24, -2, -70], [-26, 8, 100], [6, 12, 160]]) b.place(x, 0, z, a, 1, () => {
        b.box('bronzeShade', 0, 0.5, 0, 5.4, 2.6, 2.8); b.box('bronzeShade', 1.6, 2.6, 0, 2.6, 2.4, 1.4); b.box('bronzeShade', 3.4, 1.4, 0, 1.4, 1.6, 1.6);
      });
      for (const [x, z] of [[-34, -26], [-10, -28], [22, -27], [38, 24], [-30, 26]]) tree(b, x, z, 4, 10);
    } });

  X.push({ id: 'gantry', lon: -122.3636, lat: 37.7234, ex: 3.2, ry: 0, label: 'Hunters Point gantry crane',
    // the great gantry crane at Hunters Point, 1947, about 60 m: four braced legs straddling the dry dock, the long box girder across their tops with its trolley and machinery house
    build(b) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam('rust', [sx * 24, -20, sz * 12], [sx * 20, 50, sz * 9], 3.4, 3.4);
      for (const sx of [-1, 1]) { b.beam('rust', [sx * 22.5, 12, -11], [sx * 22.5, 12, 11], 1.6, 1.6); b.beam('rust', [sx * 23.5, -2, -11.5], [sx * 21, 40, 10], 1.2, 1.2); b.beam('rust', [sx * 23.5, -2, 11.5], [sx * 21, 40, -10], 1.2, 1.2); }
      b.box('rust', 0, 48, 0, 96, 12, 7);
      b.box('rust', 0, 55, 0, 96, 3, 1.2);
      b.box('metal', -12, 55, 0, 14, 10, 7, { win: [3, 1], glow: 0.8 });
      b.box('dark', 20, 46, 0, 6, 8, 3); b.rod('dark', [20, 46, 0], [20, 22, 0], 0.25, 0.25, 4); b.box('dark', 20, 20.5, 0, 2.4, 2.4, 1.5);
      b.light([-48, 56, 0], 'red', 1.1); b.light([48, 56, 0], 'red', 1.1);
    } });
  // Presidio Tunnel Tops (opened 2022): the park laid over the Presidio Parkway's Main Post tunnels, between the Main Post and
  // Crissy Field, at its true size (drawn 1:1, always: flat). Its frame is the tunnels' own: the middle between the four portals where
  // the data's tunnel stretches of US 101 begin and end (js/map3d/roaddata.js), x along the tunnels (east, 11.6 degrees north of it),
  // z towards the Main Post (south). Its outline is the data's own (js/map3d/parkdata.js, Presidio Tunnel Tops, 5.7 ha), written here in
  // that frame (the model is made before the data loads). The lid over the two bores stands level with the Main Post at its south edge
  // and clear of the roadway; north of the tunnels the bluff steps down in three terraces to the Outpost at the foot. Heights follow the
  // real ground under it (M3D.land.heightAt; flat land: a low mound); what lies below the ground is hidden in it, so where the Main Post
  // rises above the lawn the two meet flush. Each bore's mouth is at its own portal.
  if (!/[?&]m3d-parks=off(?:&|$)/.test(location.search)) {   // (it goes with the parks: ?m3d-parks=off leaves it out, as before the parks came)
    const land = window.M3D.land, S = 1 / land.UNIT_M, O0 = [-122.455857, 37.802935], RY = 11.64;
    // the outline, metres in the frame; the four portals [x, z] (bores A, the southern, eastbound, and B)
    const OL = [[-142.3, -24.5], [-129.9, -26], [-122.3, -4], [-160.7, 1.3], [-161.3, 23.6], [-229.2, 35.1], [-206.9, 59.1], [-169.8, 64.7], [-57.6, 131.7], [14.8, 49.7], [82.3, 89.1], [90.4, 88.7], [160.5, -80.4], [159.9, -96.8], [148.3, -104.3], [-134.8, -114.7]];
    const PORT = [[-164, 11.1, -1], [-128, -11.1, -1], [141.3, 13.8, 1], [150.6, -13.8, 1]];   // [x, z, which end]
    const O = land.proj(O0), cr = Math.cos(RY * D2R), sr = Math.sin(RY * D2R);
    // one set of mouths at each end: the west ones are the park's (the road meets them on the ground); at the east end the road arrives on its
    // structure (js/map3d/roads.js), so with the roads' structure on the road's own portal stands there and the park draws no mouths of its
    // own (lids: the part of the park that covers the road's mouths, map units, for js/map3d.js); with ?m3d-roads=off or flat, all four are the park's
    const RS = !/[?&]m3d-roads=(off|flat)(?:&|$)/.test(location.search), SIDE = (x, z, r) => [O[0] + (x * cr + z * sr) * S, O[1] + (-x * sr + z * cr) * S, r * S];
    X.push({ lids: RS ? [SIDE(-146, 0, 90)] : null, id: 'tunneltops', lon: O0[0], lat: O0[1], ex: 1, ry: RY, label: 'Tunnel Tops', flat: true, mats: mats('ttLawn', 'ttMeadow', 'ttPath', 'ttTile', 'sfTree', 'sfWood', 'sfRock', 'sfStucco', 'sfTurf'),
      * build(b) {
        const hA = land.heightAt, g0 = hA ? hA(O[0], O[1]) : 0, G = (x, z) => hA ? (hA(O[0] + (x * cr + z * sr) * S, O[1] + (-x * sr + z * cr) * S) - g0) / S : (z > -20 ? 4 : 0);   // the real ground at a point, in metres above the ground at the middle
        const over = (x0, x1, z0, z1) => { let m = -Infinity; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 6; j++) m = Math.max(m, G(lerp(x0, x1, i / 8), lerp(z0, z1, j / 6))); return m; };
        const DEEP = -34, ZN = -30, BW = 8.2;                                                                      // the slabs' foot (in the ground), the lid's north edge (the bluff's lip), half a bore's width
        const road = PORT.map(([x, z]) => G(x, z)), Yt = Math.max(lerp(G(-60, 56), G(20, 56), 0.5), Math.max(...road) + 13.5);   // the lawn: level with the Main Post at the south edge, 13.5 m clear of the roadway
        // ---- plan helpers: a polygon cut by a half-plane z >= c (or <= c), and cut into triangles by its ears ----
        const cut = (P, c, up) => { const out = [], ins = p => up ? p[1] >= c : p[1] <= c; for (let i = 0; i < P.length; i++) { const a = P[i], q = P[(i + 1) % P.length]; if (ins(a)) out.push(a); if (ins(a) !== ins(q)) { const t = (c - a[1]) / (q[1] - a[1]); out.push([a[0] + (q[0] - a[0]) * t, c]); } } return out; };
        const ears = P => { const v = P.map((_, i) => i), T = [], X2 = (a, b2, c) => (P[b2][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b2][1] - P[a][1]) * (P[c][0] - P[a][0]); let ar = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; ar += P[i][0] * q[1] - q[0] * P[i][1]; } const sg = ar > 0 ? 1 : -1; let guard = 0;
          while (v.length > 3 && guard++ < 2000) { const n = v.length; let k = -1; for (let i = 0; i < n && k < 0; i++) { const a = v[(i + n - 1) % n], b2 = v[i], c = v[(i + 1) % n]; if (X2(a, b2, c) * sg <= 1e-9) continue; let ok = true; for (const q of v) { if (q === a || q === b2 || q === c) continue; if (X2(a, b2, q) * sg > 0 && X2(b2, c, q) * sg > 0 && X2(c, a, q) * sg > 0) { ok = false; break; } } if (ok) k = i; } if (k < 0) k = 0; T.push([v[(k + n - 1) % n], v[k], v[(k + 1) % n]]); v.splice(k, 1); }
          if (v.length === 3) T.push(v.slice()); return T; };
        const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
        // a triangle facing nd (local), and a slab: the polygon's flat top at y and its walls down to y0, every face turned out
        const tri3 = (m, A, B2, C, nd) => { const a = b.X(A), c2 = b.X(B2), e = b.X(C), u = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]], w = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], o = b.X([A[0] + nd[0], A[1] + nd[1], A[2] + nd[2]]), f = n[0] * (o[0] - a[0]) + n[1] * (o[1] - a[1]) + n[2] * (o[2] - a[2]) < 0, l = Math.hypot(n[0], n[1], n[2]) || 1, N = n.map(v => v / l * (f ? -1 : 1)), z0 = [0, 0], id = b.id(m); if (f) b.tri(id, a, e, c2, N, N, N, z0, z0, z0, 0); else b.tri(id, a, c2, e, N, N, N, z0, z0, z0, 0); };
        const OVER = [[-172, -150, -3, 25, road[0] + 12], [-140, -112, -23, 0.5, road[1] + 12], [100, 160, -30, 44, Math.max(road[2], road[3]) + 12]];   // where the roads run under the lid's sides: [x0, x1, z0, z1, the foot of the side there]
        const slab = (m, P, y, y0 = DEEP, wall = m) => { if (P.length < 3) return; for (const t of ears(P)) tri3(m, [P[t[0]][0], y, P[t[0]][1]], [P[t[1]][0], y, P[t[1]][1]], [P[t[2]][0], y, P[t[2]][1]], [0, 1, 0]);
          for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); if (l < 1e-3) continue; let nx = dz / l, nz = -dx / l; if (inP(P, (p[0] + q[0]) / 2 + nx * 0.05, (p[1] + q[1]) / 2 + nz * 0.05)) { nx = -nx; nz = -nz; } const nd = [nx, 0, nz], ws = [[p, q, y0]];
            // (with js/map3d/tunnels.js: a side that crosses the roads stops over them, clear of the tunnels' insides)
            if (window.M3D.tunnels && y0 === DEEP && Math.abs(dz) > Math.abs(dx)) { ws.length = 0; const at = z => [p[0] + dx * (z - p[1]) / dz, z], zs = [p[1], q[1]]; for (const [, , a, c] of OVER) for (const z of [a, c]) if (z > Math.min(p[1], q[1]) + 0.1 && z < Math.max(p[1], q[1]) - 0.1) zs.push(z); zs.sort((a, c) => (a - c) * Math.sign(dz)); for (let k = 1; k < zs.length; k++) { const u = at(zs[k - 1]), v = at(zs[k]), m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], o = OVER.find(e => m[0] > e[0] && m[0] < e[1] && m[1] > e[2] && m[1] < e[3]); ws.push([u, v, o ? o[4] : y0]); } }
            for (const [u, v, f] of ws) { tri3(wall, [u[0], f, u[1]], [v[0], f, v[1]], [v[0], y, v[1]], nd); tri3(wall, [u[0], f, u[1]], [v[0], y, v[1]], [u[0], y, u[1]], nd); } } };
        const box = (m, x0, x1, z0, z1, y0, y1, o) => b.loft(m, [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]], Object.assign({ flat: true }, o));
        const strip = (m, pts, w, t) => b.loft(m, pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1, nx = -(c[2] - a[2]) / l * w / 2, nz = (c[0] - a[0]) / l * w / 2; return [[p[0] - nx, p[1], p[2] - nz], [p[0] + nx, p[1], p[2] + nz], [p[0] + nx, p[1] + t, p[2] + nz], [p[0] - nx, p[1] + t, p[2] - nz]]; }), { flat: true, cap0: true });
        const oval = (x, z, rx, rz, n, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [x + Math.cos(a) * rx, z + Math.sin(a) * rz]; });
        const span = (P, z) => { const xs = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } xs.sort((a, c) => a - c); return xs; };   // where the line z crosses the outline (pairs: inside between)
        // ---- the lid and the bluff: the outline cut into bands, each a level slab; the terraces never below the ground they stand on ----
        const ZS = [ZN, ZN - 22, ZN - 44, ZN - 66], yFoot = over(-130, 150, -116, ZS[3]) + 0.4, Y = [Yt]; let prev = Yt;
        for (let i = 1; i < 4; i++) { const y = Math.min(prev - 1.2, Math.max(lerp(Yt, yFoot, i / 3.6), over(-130, 150, ZS[i], ZS[i - 1]) + 0.6)); Y.push(y); prev = y; }
        slab('ttLawn', cut(OL, ZS[0], true), Yt);
        yield; for (let i = 1; i < 4; i++) slab(i === 2 ? 'ttMeadow' : 'ttLawn', cut(cut(OL, ZS[i - 1], false), ZS[i], true), Y[i]);
        slab('ttMeadow', cut(OL, ZS[3], false), yFoot, DEEP);
        // stone walls along each lip (the Cliff Walk's at the lid), the Presidio Steps down the middle of the bluff
        for (let i = 0; i < 4; i++) { const xs = span(OL, ZS[i]); for (let k = 0; k + 1 < xs.length; k += 2) box('stoneShade', xs[k], xs[k + 1], ZS[i] - 1.1, ZS[i], DEEP, Y[i] + 1); }
        for (let i = 0; i < 4; i++) { const yA = Y[i], yB = i < 3 ? Y[i + 1] : yFoot; for (let k = 0; k < 5; k++) { const z0 = ZS[i] - 1.1 - (k + 1) * 4, z1 = ZS[i] - 1.1 - k * 4; box('concreteLight', -14, 14, z0, z1, DEEP, lerp(yA, yB, (k + 1) / 5) + 0.2); } }
        for (let i = 1; i < 4; i++) for (const sx of [-1, 1]) { const xs = span(OL, ZS[i] + 9); if (xs.length >= 2) strip('ttPath', [[sx > 0 ? 18 : xs[0] + 8, Y[i], ZS[i] + 9], [sx > 0 ? xs[xs.length - 1] - 8 : -18, Y[i], ZS[i] + 9]], 3, 0.25); }   // a path along each terrace
        // the overlooks: three decks out over the bluff from the Cliff Walk, the western one turned to the Golden Gate
        for (const [x, r] of [[-100, 11], [-48, 9], [70, 10]]) { const ring = oval(x, ZN - 1, r, r * 0.85, 12, Math.PI, Math.PI * 2); b.loft('ttPath', [ring.map(q => [q[0], Yt - 1.4, q[1]]), ring.map(q => [q[0], Yt + 0.3, q[1]])], {}); strip('concreteLight', ring.map(q => [q[0], Yt + 0.3, q[1]]), 0.6, 1.1); }
        // on the lid: the Cliff Walk, a loop round the main lawn with two paths across, the plaza at the Main Post's edge, the campfire circle
        yield; { const xs = span(OL, ZN + 6); if (xs.length >= 2) strip('ttPath', [[xs[0] + 3, Yt, ZN + 6], [xs[xs.length - 1] - 3, Yt, ZN + 6]], 4.4, 0.3); }
        strip('ttPath', oval(-40, 8, 62, 24, 26).map(q => [q[0], Yt, q[1]]), 3.8, 0.3);
        { const r = oval(-40, 8, 54, 17, 22).slice(0, 22); b.loft('sfTurf', [r.map(q => [q[0], Yt - 0.4, q[1]]), r.map(q => [q[0], Yt + 0.2, q[1]])], {}); }
        yield; strip('ttPath', [[-96, Yt, ZN + 6], [-92, Yt, 20], [-120, Yt, 50]], 3.4, 0.3); strip('ttPath', [[22, Yt, ZN + 6], [26, Yt, 18], [-6, Yt, 40]], 3.4, 0.3); strip('ttPath', [[40, Yt, ZN + 6], [70, Yt, 10], [100, Yt, 20]], 3.2, 0.3);
        box('ttPath', -34, 2, 26, 40, Yt - 1, Yt + 0.3);                                                          // the plaza by the Main Post
        for (const x of [-28, -18, -8]) box(x % 4 ? 'sfWood' : 'white', x - 3, x + 3, 30, 34, Yt + 0.3, Yt + 3);  // carts and tables on it
        { const cx = 95, cz = 2; b.cyl('stone', cx, Yt - 0.5, cz, 7.5, 7.5, 1, 14); b.cyl('ttPath', cx, Yt + 0.5, cz, 6, 6, 0.1, 14); b.cyl('sfRock', cx, Yt + 0.5, cz, 1.6, 1.2, 0.9, 8); }
        // trees: a row along the Main Post side, a few at the ends and on the terraces (only where the outline holds them)
        const R = (() => { let s = 20220717; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), T = (x, z, r, h, y) => { if (inP(OL, x, z)) tree(b, x, z, r, h, Math.max(y, G(x, z))); };
        for (let i = 0; i < 16; i++) { const x = -200 + i * 22 + (R() - 0.5) * 8, xs = span(OL, 40); T(x, 44 + R() * 30, 4.5 + R() * 2, 10 + R() * 5, Yt); }
        yield; for (let i = 0; i < 10; i++) T(-150 + R() * 300, ZS[1] + 4 + R() * 12, 4 + R() * 2, 9 + R() * 4, Y[1]);
        for (let i = 0; i < 8; i++) T(-120 + R() * 260, ZS[2] + 4 + R() * 12, 4 + R() * 2, 9 + R() * 4, Y[2]);
        // at the foot of the bluff: the Outpost (logs, boulders, a nest on sand, a mound) and the Field Station beside it
        { const x0 = -118, x1 = -48, z0 = -112, z1 = ZS[3] - 3, y = yFoot, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          b.loft('sand', [se(cx, DEEP, cz, (x1 - x0) / 2, (z1 - z0) / 2, 14, 3), se(cx, y + 0.3, cz, (x1 - x0) / 2, (z1 - z0) / 2, 14, 3)], {});
          yield; b.rod('sfWood', [cx - 24, y + 1.6, cz - 3], [cx - 6, y + 2.1, cz + 3], 1.6, 1.3, 7); b.rod('sfWood', [cx + 6, y + 1.4, cz + 5], [cx + 22, y + 1.4, cz - 2], 1.4, 1.2, 7);
          for (const [dx, dz, r] of [[-18, 6, 2.6], [-2, -5, 3.2], [12, -6, 2.2], [26, 4, 2.8]]) b.lathe('sfRock', cx + dx, cz + dz, [[r, y - 0.5], [r * 0.85, y + r * 0.45], [r * 0.4, y + r * 0.8], [0, y + r * 0.9]], 7, { cap: false });
          b.cyl('sfWood', cx + 2, y, cz + 1, 3.4, 2.9, 5.5, 9); b.cyl('ttTile', cx + 2, y + 5.5, cz + 1, 4.2, 0, 3.4, 9); b.loft('ttLawn', [b.circ(cx - 12, y - 0.5, cz - 1, 5.5, 10), b.circ(cx - 12, y + 2.2, cz - 1, 2.2, 10)], {});
          const fx = 2, fz = cz + 1; box('sfStucco', fx - 15, fx + 15, fz - 6, fz + 6, DEEP, y + 6, { win: [7, 1], glow: 0.7 }); gableX(b, 'ttTile', fx - 16, fx + 16, y + 6, fz, 7, 3.6); }
        // the four mouths, each at its own portal: the bore's dark inside, the headwall over it (to the lawn), wing walls along the roadway, the
        // lid carried out over the bore where the portal lies beyond the park's outline
        // (with js/map3d/tunnels.js all the mouths are its own, their faces up to the lawn: here only the lid carried out to them, over the roads)
        if (window.M3D.tunnels) { for (const [px, pz, e] of PORT) if (e < 0) { const xs = span(OL, pz); box('ttLawn', px + 1.2, (xs.length ? xs[0] : px) + 6, pz - BW - 5, pz + BW + 3, G(px, pz) + 12, Yt); } for (const [z0, z1, x1] of [[-40, -10, 150], [-10, 15, 148], [15, 38, 145.2]]) box('ttLawn', 104, x1, z0, z1, Math.max(road[2], road[3]) + 12, Yt); }   // (behind the face, which stands a little askew to the park)
        else for (const [px, pz, e] of PORT) { if (RS && e > 0) continue;   // (the east mouths: the road's, above)
          const ry2 = G(px, pz), yo = ry2 + 7.5, z0 = pz - BW, z1 = pz + BW, top = Math.max(Yt, yo + 3), xin = px - e * 18;
          box('dark', Math.min(px, xin), Math.max(px, xin), z0, z1, DEEP, yo);                                     // inside: dark
          box('concreteLight', Math.min(px, px + e * 1.4), Math.max(px, px + e * 1.4), z0 - 2.5, z0, DEEP, top + 1); box('concreteLight', Math.min(px, px + e * 1.4), Math.max(px, px + e * 1.4), z1, z1 + 2.5, DEEP, top + 1);
          box('concreteLight', Math.min(px, px + e * 1.4), Math.max(px, px + e * 1.4), z0 - 2.5, z1 + 2.5, yo, top + 1);   // the headwall: two piers, the lintel and its parapet
          const xs = span(OL, pz), edge = e > 0 ? (xs.length ? xs[xs.length - 1] : px) : (xs.length ? xs[0] : px);
          if ((px - edge) * e > 1) box('ttLawn', Math.min(edge, px), Math.max(edge, px), z0 - 2.5, z1 + 2.5, yo, top);       // the lid out to the portal
          for (const sd of [-1, 1]) { const zw = pz + sd * (BW + 1.4), yr = Math.min(yo, G(px + e * 22, zw) + 0.8); b.loft('concreteLight', [[[px, DEEP, zw - 0.7], [px + e * 22, DEEP, zw - 0.7], [px + e * 22, DEEP, zw + 0.7], [px, DEEP, zw + 0.7]], [[px, yo + 2, zw - 0.7], [px + e * 22, yr, zw - 0.7], [px + e * 22, yr, zw + 0.7], [px, yo + 2, zw + 0.7]]], { flat: true }); }   // wing walls that fall away along the roadway
        }
        // on the Main Post, beyond the park: two of the post's white buildings under red roofs (the visitor centre, the transit centre)
        for (const [x, z, w] of [[-118, 118, 22], [50, 96, 18]]) { const y = over(x - w, x + w, z - 8, z + 8) + 0.4; box('white', x - w, x + w, z - 7, z + 7, DEEP, y + 8, { win: [10, 2], glow: 0.7 }); gableX(b, 'ttTile', x - w - 1, x + w + 1, y + 8, z, 8, 4.4); }
      } });
  }
})();
