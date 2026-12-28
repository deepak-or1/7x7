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
// theirs the same way); a spire or a mast may stand above it. Where the laser scan (js/map3d/scan.js) differs from that, SCAN below gives its height instead, and an outline with a wall
// and no shape of its own takes the scan's height and steps as its neighbours do (?m3d-scan=off, heights: neither). Drawn as real.js draws every height: times the factor it hands over (put's s). Shapes: from memory of each building, no survey.
// Defines window.M3D.heroes.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, Geom = window.Geom; if (!Geom || !Geom.UNIT_M) return;
  const park = () => !!(M3D.lmTown && M3D.lmTown.sfpark);   // (js/map3d/sfpark.js: is there a model of Salesforce Park to lie on the Transit Center. Asked as the outlines are matched and drawn: yes from when that file is read, before the model is made; not with ?m3d-sfpark=old, nor should the file be missing, nor once its model has failed, after which the outlines are matched again: js/map3d.js arGone, standAgain)
  const LM4_OLD = /[?&]m3d-lm4=old(?:&|$)/.test(location.search);   // ?m3d-lm4=old: the Marriott Marquis as it was (with the three landmarks made again beside it, js/map3d/icons-sf.js)
  const LM5_OLD = /[?&]m3d-lm5=old(?:&|$)/.test(location.search);   // ?m3d-lm5=old: the San Francisco Federal Building as it was (with the Legion of Honor and Grace Cathedral, js/map3d/icons-lm5.js)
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
    // Agw: warm grey precast (575 and 455 Market, 150 California); Awb: bands of bright white metal (One Front); Abl: blue-grey bands (353 Sacramento); Apk: pink-brown granite bands (the Federal Reserve Bank);
    // two towers of dark glass behind close uprights (?m3d-glass=0: walls of ribs, as the one glass is lifted by the sky): Abz, smoky bronze (333 Market); Abk, near black (50 Beale)
    Agw: [0.86, 0.79, 0.71, 0], Awb: [1.14, 1.15, 1.14, 2], Abl: [0.36, 0.53, 0.62, 2, 'band', [0.1, 0.32, 0.5]], Apk: [0.84, 0.62, 0.52, 2], Abz: [0.26, 0.22, 0.19, 1, 'bronze', [0.06, 0.036, 0.022]], Abk: [0.13, 0.12, 0.11, 1, 'bronze', [0.022, 0.017, 0.013]],
    // [A end]
    // [B materials]
    // (dark red-brown granite: 100 Spear. Glass, each tower's own: slate grey-blue, 301 Howard, One Steuart Lane and Solaire's corners; sky blue, 399 Fremont; teal, 340 Fremont; blue-black, Jasper's dark half; grey-green window bands, 33 Tehama)
    Bbr: [0.54, 0.35, 0.29, 0], Bsl: [0.42, 0.46, 0.5, 3, 'sky', [0.1, 0.18, 0.25]], Bsk: [0.3, 0.62, 0.9, 3, 'sky'], Btl: [0.2, 0.68, 0.72, 3, 'teal', [0.02, 0.3, 0.4]], Bnb: [0.05, 0.09, 0.14, 3, 'black', [0.006, 0.016, 0.045]], Bgn: [0.56, 0.7, 0.58, 2, 'band', [0.15, 0.24, 0.17]],
    // [B end]
    // [C materials]
    // (C: a white waffle, 650 California; bands of grey-tan concrete, 601 and 400 California and the Hilton; dark blue-green mirror glass, 425 California; golden buff stone and terra cotta, Hunter-Dulin and the Omni's foot; glass: pale blue-grey, 350 Bush; steel grey-green, 600 California)
    Cwf: [1.14, 1.13, 1.09, 4], Cbd: [0.76, 0.7, 0.61, 2], Cdg: [0.12, 0.2, 0.24, 3, 'gold', [0.012, 0.055, 0.055]], Cbf: [0.98, 0.85, 0.64, 0], Cgp: [0.98, 0.98, 0.94, 3, 'pale', [0.4, 0.5, 0.54]], Cgs: [0.5, 0.54, 0.46, 3, 'teal', [0.15, 0.2, 0.165]],
    // [C end]
    // [D materials]
    // (560 Mission's near-black green, 535 Mission's bright sky mirror, 706 Mission's silver upright strips, 222 Second's black-grey, 680 Folsom's pale sea green, 55 Second's stone and green glass in upright strips)
    Djp: [0.09, 0.22, 0.15, 3, 'black', [0.01, 0.032, 0.022]], Dsk: [0.62, 0.88, 1.12, 3, 'silver', [0.18, 0.54, 0.84]], Dsv: [0.64, 0.76, 0.9, 1, 'fin', [0.26, 0.42, 0.56]], Dbk: [0.2, 0.19, 0.17, 3, 'gold', [0.045, 0.045, 0.044]], Dpg: [0.58, 0.88, 0.77, 3, 'band', [0.25, 0.5, 0.42]], Dgs: [0.7, 0.8, 0.66, 1, 'fin', [0.17, 0.34, 0.27]],
    // [D end]
    // [E materials]
    // Eic: pale sea-green glass (InterContinental); Env: deep navy glass (415 Natoma); Etr: the greenish glass in Trinity Place's pale grid; Ebf: grey-buff brick (Marines' Memorial);
    // Ebg: warm grey stone (450 Sutter, Hotel Nikko); Ebb: beige concrete in bands (Grand Hyatt, the Marriott on Sutter)
    Eic: [0.4, 0.92, 0.72, 3, 'teal', [0.18, 0.5, 0.46]], Env: [0.1, 0.2, 0.42, 3, 'deep', [0.008, 0.035, 0.11]], Etr: [0.5, 0.84, 0.6, 3, 'pale', [0.24, 0.46, 0.34]], Ebf: [0.74, 0.63, 0.48, 0], Ebg: [0.8, 0.73, 0.63, 0], Ebb: [0.8, 0.72, 0.58, 2],
    // [E end]
    // [F materials]
    // (Fnm: NEMA's dark grey-green glass; Fch: 30 Otis's grey-blue glass; Fbg: 1455 Market's beige concrete. The one glass of ?m3d-glass=0 has blue thrown on it, so for that the two are given warmer than they come out; their real colours are the last three)
    Fnm: [0.5, 0.46, 0.2, 3, 'gold', [0.13, 0.19, 0.18]], Fch: [0.54, 0.48, 0.36, 3, 'band', [0.17, 0.28, 0.35]], Fbg: [0.88, 0.81, 0.7, 2],
    // [F end]
    // [G materials]
    // Gsm: brown-beige concrete (The Summit's shaft); Gsv: its window bands, silvery grey glass between warm grey slabs; Gcr: pale pink-cream stucco (Bellaire Tower); Ggn: dark green
    // glazed tile, a band of windows to each storey (Verde); Grd: deep red-brown concrete (The Canyon)
    Gsm: [0.36, 0.29, 0.23, 0], Gsv: [0.56, 0.64, 0.65, 2, 'band', [0.35, 0.41, 0.4]], Gcr: [0.98, 0.72, 0.58, 0], Ggn: [0.16, 0.35, 0.25, 2], Grd: [0.52, 0.22, 0.15, 0],
    // [G end]
    // (glass of one tower's own, where the kinds of glass told apart what shared a material: 181 Fremont, Millennium Tower, the Avery (with MIRA, Blu and the St. Regis's cap), One Bush Plaza, 45 Fremont;
    // of: One Front's long walls; fo: 500 Folsom; mw: 655 Montgomery's corner bays; be: 388 Beale. A kind is taken for its frame and its mirror: 'gold' above is a flush mirror that keeps most of its own colour, here grey or near-black)
    fm: [0.66, 0.86, 1.04, 3, 'fin', [0.09, 0.49, 0.52]], ml: [0.4, 0.62, 0.92, 3, 'fin', [0.03, 0.1, 0.19]], av: [0.66, 0.86, 1.04, 3, 'pale'], ob: [0.44, 0.78, 0.86, 3, 'teal'], fd: [0.22, 0.16, 0.12, 3, 'black'],
    of: [0.13, 0.24, 0.42, 3, 'deep', [0.008, 0.035, 0.1]], fo: [0.3, 0.7, 0.6, 3, 'fin', [0.2, 0.36, 0.28]], mw: [0.52, 0.53, 0.53, 2, 'band', [0.015, 0.03, 0.055]], be: [0.8, 0.86, 0.92, 2, 'pale', [0.36, 0.46, 0.52]],
    // (the Marriott Marquis: its pale stone, the mirror glass of its caps and of the strips down its walls. Last, so that no other material's number moves)
    mp: [1.0, 0.92, 0.8, 0], mj: [0.36, 0.62, 0.82, 3, 'pale', [0.2, 0.42, 0.58]],
  };
  // ?m3d-sffix=old: Embarcadero Center in its close pale ribs and the Maritime Museum at Aquatic Park as the brick outline it was. ec: pale concrete with rows of dark square windows set deep in it, 5, the waffle's with its glass dark in any light, js/map3d/paint.js TOWER (the last two numbers: metres to a window across the wall and up it: begin below); mu: the museum's white, its windows in ribbons
  // (at the list's end: a material's number is its place in it)
  const FIX = !/[?&]m3d-sffix=old(?:&|$)/.test(location.search); if (FIX) Object.assign(MAT, { ec: [0.9, 0.885, 0.85, 5, null, null, [5.2, 4.2]], mu: [1.14, 1.14, 1.12, 2] });
  // (the San Francisco Federal Building: its perforated steel by day a mid grey, in two tones, and the dark of its slits; the green glass of its north-west face and the frosted fins before it; its grey concrete; the canopy's
  // pale mesh; the teal glass of the low annex; paving. At the list's end too)
  if (!LM5_OLD) Object.assign(MAT, { Vsa: [0.56, 0.6, 0.645, 0], Vsb: [0.47, 0.51, 0.56, 0], Vsc: [0.38, 0.415, 0.46, 0], Vdk: [0.2, 0.225, 0.25, 0], Vgn: [0.3, 0.6, 0.5, 3, 'teal', [0.09, 0.36, 0.3]], Vfn: [0.6, 0.84, 0.74, 0], Vcc: [0.86, 0.85, 0.82, 0], Vte: [0.24, 0.46, 0.5, 3, 'teal', [0.03, 0.17, 0.2]], Vcn: [0.9, 0.93, 0.93, 0], Vpv: [0.8, 0.78, 0.74, 0], Vgd: [0.36, 0.56, 0.3, 0] });
  const GTY = M3D.paint && M3D.paint.GTY, MI = {}, PAL = []; Object.keys(MAT).forEach((k, i) => { MI[k] = i; const m = MAT[k], t = GTY && m[4] ? GTY.findIndex(g => g.name === m[4]) + 1 : 0, c = t ? m[5] || GTY[t - 1].c : m; PAL.push(c[0], c[1], c[2], t ? 3 + 8 * t : m[3]); });   // (the kind of glass above the kind of wall, in eights)
  if (!GTY) Object.assign(MI, { fm: MI.gs, ml: MI.gb, av: MI.gs, ob: MI.gl, fd: MI.gz, of: MI.gd, fo: MI.tq, mw: MI.gt, be: MI.sv });   // (as it was, to the pixel: a material's number shares a float with the building's own, so another number moves the clouds in its glass)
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
  let b, vert, idx, ears, g, gc, sc, ring, u0, bot, px, bw = BW;   // (bw: this building's bay; its own where its material has one, MAT's last two numbers: then its walls are told to the look in whole bays and whole floors of the waffle's)
  const Y = m => gc + m * sc;
  function begin(rec, v, ix, er, gr, gm, s, H) { const W = !Array.isArray(rec.hero) && MAT[rec.hero.m] && MAT[rec.hero.m][6], wf = W ? ST / 2 / W[1] : 1; bw = W ? W[0] * K : BW; b = rec; vert = W ? (x, y, z, nx, ny, nz, gr, q, u, h, kind, hh) => kind === 1 ? v(x, y, z, nx, ny, nz, gr, q, u / bw, h * wf, kind, hh * wf) : v(x, y, z, nx, ny, nz, gr, q, u, h, kind, hh) : v; idx = ix; ears = er; g = gr; gc = gm; sc = s; ring = []; for (let k = 0; k < b.n; k++) ring.push([b.p[k * 2], b.p[k * 2 + 1]]); u0 = Math.floor(b.tint * 180) * bw; bot = (g - 0.02 - gc) / sc; px = []; B.ring = ring; B.H = H; B.bot = bot; return B; }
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
    if (n > 8 && sum / n < BW * 1.1) { const f = Math.max(1, Math.round(sum / bw)) * bw / (sum || 1); return L.map(l => l * f); } return L.map(l => (l > bw * 0.4 ? Math.max(1, Math.round(l / bw)) : 0) * bw); }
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
  // the top of a tower: the wall carried up as a parapet with a chamfered cap round a sunk roof, and on a roof with room for it a louvred screen with the plant inside. Answers how far its upright wall goes up over m (0: no parapet
  // could be drawn there, a plain roof); o.in: all but that wall, which the caller draws
  function crown(r, m, mat, o) { o = o || {}; const up = o.up || (B.H > 60 ? 2.6 : 1.3), q = inset(r, (B.H > 60 ? 1.7 : 1.1) * K), ar = area(r) / (K * K), full = ar / (area(hull(r)) / (K * K));
    if (q.length !== r.length || !(area(q) > 0)) { lid(r, m, o.r || 'rf'); return 0; }
    if (o.open) { const c0 = m + up, c1 = c0 + 0.5, n = r.length, mt = M(mat), L = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; lid(r, m, o.r || 'rf', { plain: 1 });   // (o.open: none of it where a wall stands close behind: js/map3d/real.js gaps)
      for (let k = 0; k < n; k++) { const j = (k + 1) % n, ex = r[j][0] - r[k][0], ez = r[j][1] - r[k][1], ends = [M3D.real.stops(o.open, k, 0), M3D.real.stops(o.open, k, 1)]; for (const [t0, t1, on] of o.open[k]) { if (!on) continue; const a = L(r[k], r[j], t0), c = L(r[k], r[j], t1), i = L(q[k], q[j], t0), e = L(q[k], q[j], t1), put = (A, ya, C, yb, C2, yc, A2, yd, x, y, z) => quad(A[0], Y(ya), A[1], C[0], Y(yb), C[1], C2[0], Y(yc), C2[1], A2[0], Y(yd), A2[1], x, y, z, mt, 2, m * sc, 0, 0);
        put(a, c0, c, c0, e, c1, i, c1, ez, 0.01, -ex); put(i, m, e, m, e, c1, i, c1, -ez, 0, ex); for (const [t, u, v, d] of [[t0, a, i, -1], [t1, c, e, 1]]) if (t > 0 && t < 1 || ends[t]) put(u, m, v, m, v, c1, u, c0, ex * d, 0, ez * d); } } return up; }
    if (!o.in) wall(r, m, m + up, mat, { kind: 1, hh: m }); wall(r, m + up, m + up + 0.5, mat, { top: q, kind: 2 }); wall(q.slice().reverse(), m, m + up + 0.5, mat, { kind: 2 }); lid(q, m, o.r || 'rf', { plain: 1 });
    if (o.bare || !(ar > 330) || full < 0.8) return up; const h = o.scr || (B.H > 60 ? 6.5 : 3.2), s = hull(scl(r, 0.62));
    if (B.H > 60) { block(s, m, m + h, 3, 4, mat); const f = fr(r, cen(r)); block(box(f, -f.l * 0.12, 0, Math.min(5, f.l * 0.11), 3.4), m + h, m + h + 2.6, 0, 5, mat); block(box(f, f.l * 0.1, 0, 2.6, 2.6), m + h, m + h + 1.6, 3, 5, mat); }
    else { const f = fr(r, cen(r)); block(box(f, 0, 0, Math.min(6, f.l * 0.14), 3.6), m, m + h, 2, 1, mat); if (f.l > 34) for (const e of [-0.24, 0.24]) block(box(f, f.l * e, 0, 2.6, 2.2), m, m + 1.9, 3, 4, mat); } return up; }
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
  // a skin with the roof the scan has of it (S: js/map3d/real.js scanned): the walls to where they stop, a parapet round them, and each part that stands on them: storeys of the tower (over one storey up, and no
  // small share of its ground) in its own walls with a parapet of their own, the rest as the rooms on the tops above: painted, a large one louvred, with machines on it. A side of a part
  // on the outline, or flush with the part it stands on, goes on from the wall under it: from the top of that one's parapet, its windows in line with it (js/map3d/real.js onto; tops: the walls that stand already)
  function roofs(o, S, H) { const l = S.m.filter(q => q[5] || ringOf(q[2]).ar >= 30), m0 = b.base > 0 && b.base < S.body ? b.base : bot, all = area(ring) / (K * K), open = q => new Set(q.map(p => p[0] + ' ' + p[1])).size === q.length; wall(ring, m0, S.body, o.m, { hh: H }); const tall = (h, a) => a >= 60 && (h >= 4.5 && (a >= 0.08 * all || h >= 9) || a >= 0.45 * all), open_ = S.w ? null : M3D.real.gaps(ring.flat(), ring.length, S.m.filter(q => !q[4] && !q[5] && tall(q[1] - q[0], ringOf(q[2]).ar)).map(q => q[2])), T0 = S.w ? S.body : S.body + crown(ring, S.body, o.m, { up: o.up, r: o.r, bare: 1, in: 1, open: open_ }), LB = bays(ring), tops = [], para = []; let u = u0;   // (para: the parapets' upright walls, drawn last: a stretch that a wall of the tower goes on up from, cuts, has windows as that one)
    const rail = (w, y0, y1, hh) => { w[7] = { w, y0, y1, hh, cuts: [] }; para.push(w[7]); };
    ring.forEach((a, k) => { const c = ring[(k + 1) % ring.length], dx = c[0] - a[0], dz = c[1] - a[1]; for (const [t0, t1, on] of T0 > S.body && open_ ? open_[k] : [[0, 1, T0 > S.body]]) { const w = [a[0] + dx * t0, a[1] + dz * t0, dx * (t1 - t0), dz * (t1 - t0), u + LB[k] * t0, LB[k] * (t1 - t0), on ? T0 : S.body]; tops.push(w); if (on) rail(w, S.body, T0, S.body); } u += LB[k]; });
    const up4 = (ax, az, cx, cz, y0, y1, q, kind, hh, ua, ub) => { const l = Math.hypot(cx - ax, cz - az) || 1; if (y1 > y0 + 1e-3) quad(ax, Y(y0), az, cx, Y(y0), cz, cx, Y(y1), cz, ax, Y(y1), az, (cz - az) / l, 0, (ax - cx) / l, q, kind, hh, ua, ub); };
    const sides = (q, y0, hi, put) => { let acc = u0; const n = q.length, made = []; for (let k = 0; k < n; k++) { const a = q[k], c = q[(k + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-6 || q.some((v, j) => v[0] === c[0] && v[1] === c[1] && q[(j + 1) % n][0] === a[0] && q[(j + 1) % n][1] === a[1])) continue;   // (none along the cut to a court)
        for (const [t0, t1, s0, s1, lo, on] of M3D.real.onto(tops, a[0], a[1], c[0], c[1], y0)) { const ua = s0 == null ? acc : s0, ub = s0 == null ? acc += Math.round(l * (t1 - t0) / bw) * bw : s1, w = [a[0] + dx * t0, a[1] + dz * t0, dx * (t1 - t0), dz * (t1 - t0), ua, ub - ua, Math.max(lo, hi)]; made.push(...put(w[0], w[1], w[0] + w[2], w[1] + w[3], lo, ua, ub, t0, t1, w, on && on[2][7]) || [w]); } }
      tops.push(...made); };
    const own = (q, y0, y1, up, kids) => { const p = M(o.m); sides(q, y0, y1 + up, (ax, az, cx, cz, lo, ua, ub, t0, t1, w, under) => { let cut = null; up4(ax, az, cx, cz, lo, y1, p, o.bl ? 2 : 1, H * sc, ua, ub); if (y1 + up > Math.max(lo, y1)) { const gp = kids && kids.length && M3D.real.gaps([ax, az, cx, cz], 2, kids); if (!gp) rail(w, Math.max(lo, y1), y1 + up, y1);
        else cut = gp[0].map(([s0, s1, on]) => { const v = [w[0] + w[2] * s0, w[1] + w[3] * s0, w[2] * (s1 - s0), w[3] * (s1 - s0), ua + (ub - ua) * s0, (ub - ua) * (s1 - s0), on ? w[6] : Math.max(lo, y1)]; if (on) rail(v, Math.max(lo, y1), y1 + up, y1); return v; }); }
      if (under && y1 > lo) { const v = under.w, l = v[2] * v[2] + v[3] * v[3], at = (x, z) => ((x - v[0]) * v[2] + (z - v[1]) * v[3]) / l; under.cuts.push([at(ax, az), at(cx, cz)]); } return cut; }); };   // (in the tower's walls, up: their parapet)
    for (const e_ of l) { const [y0, y1, P, , , cap] = e_, me = S.m.indexOf(e_) + 1, kids = S.m.filter(t => t[4] === me && !t[5] && tall(t[1] - t[0], ringOf(t[2]).ar)).map(t => t[2]); const q = ringOf(P), n = q.length, h = y1 - y0, up = tall(h, q.ar), big = q.ar >= 180;
      if (cap) { own(q, y0, y1, 0); for (const [c, w, end] of M3D.real.capOf(P, Y(y1), cap, sc)) face(c, w, end ? o.m : o.cap || o.r || 'rf', end ? 2 : 0, y1 * sc, c.map(() => end ? 0 : 9)); continue; }
      if (up) { let e = 0; if (open(q)) e = crown(q, y1, o.m, { up: o.up, r: o.r, bare: 1, in: 1, open: kids.length ? M3D.real.gaps(q.flat(), q.length, kids) : null }); else lid(q, y1, o.r || 'rf'); own(q, y0, y1, e, kids); continue; }
      const pt0 = big ? 6 : 4, p3 = M(o.m); sides(q, y0, y1, (ax, az, cx, cz, lo, ua, ub, t0, t1) => up4(ax, az, cx, cz, lo, y1, p3, 3, H3, pt0 + t0, pt0 + t1)); const tri = [], pt = big && H > 60 ? 8.5 : 2.5, Q = k => [q[tri[k]][0], Y(y1), q[tri[k]][1]]; ears(q.flat(), n, tri); for (let k = 0; k + 2 < tri.length; k += 3) face([Q(k), Q(k + 1), Q(k + 2)], UP, o.m, 3, H3, [pt, pt, pt]);
      if (n === 4) { const f = fr(q, cen(q)), w = q.ar / f.l; for (const t of f.l > 22 ? [-0.3, 0.02, 0.3] : f.l > 11 ? [-0.2, 0.2] : [0.12]) block(box(f, f.l * t, 0, Math.min(2.2, f.l * 0.16), Math.min(1.9, w * 0.2)), y1, y1 + 1.1, 5, 4, o.m); } }
    // small machines on a large roof the scan has nothing of a room's size on
    if (!l.length && !S.w && all > 330) { const f = fr(ring, cen(ring)); for (const [e, w, h, a, c, t] of [[-0.24, 0.08, 1.2, 2.6, 1.9, 5], [0.05, -0.1, 1.4, 1.9, 1.9, 3], [0.27, 0.06, 1.1, 2.8, 1.6, 5]]) { const q = box(f, f.l * e, all / f.l * w, Math.min(a, f.l * 0.1), c); if (q.every(v => ring.reduce((n, a, k) => { const c = ring[(k + 1) % ring.length]; return (a[1] > v[1]) !== (c[1] > v[1]) && v[0] < (c[0] - a[0]) * (v[1] - a[1]) / (c[1] - a[1]) + a[0] ? !n : n; }, false))) block(q, S.body, S.body + h, t, 4, o.m); } }
    // its wings under roofs of their own: their walls, windowed, up to the eaves and the gables, and their slopes (js/map3d/real.js winged)
    if (S.w) { lid(ring, S.body, o.r || 'rf'); for (const w of S.w) { for (const P of w.P) { const q = ringOf(P); sides(q, w.y0, w.y0, (ax, az, cx, cz, lo, ua, ub) => { for (const [a, c, ya, yc] of M3D.real.under(w, Y(w.y1), sc, ax, az, cx, cz, Y(lo))) { const l = Math.hypot(cx - ax, cz - az) || 1, X = t => ax + (cx - ax) * t, Z = t => az + (cz - az) * t; quad(X(a), Y(lo), Z(a), X(c), Y(lo), Z(c), X(c), yc, Z(c), X(a), ya, Z(a), (cz - az) / l, 0, (ax - cx) / l, M(o.m), w.y1 + w.rise - w.y0 > 3.4 ? 1 : 2, H * sc, ua + (ub - ua) * a, ua + (ub - ua) * c); } }); }
      for (const [c, n] of M3D.real.slopes(w, Y(w.y1), sc)) { const tri = []; ears(c.flatMap(v => [v[0], v[2]]), c.length, tri); for (let k = 0; k + 2 < tri.length; k += 3) face([c[tri[k]], c[tri[k + 1]], c[tri[k + 2]]], n, o.r || 'rf', 0, w.y1 * sc, [9, 9, 9]); } } }
    for (const { w, y0, y1, hh, cuts } of para) { const T = [0, 1]; for (const c of cuts) for (const t of c) if (t > 1e-4 && t < 1 - 1e-4) T.push(t); T.sort((a, b) => a - b);
      for (let i = 0; i + 1 < T.length; i++) { const a = T[i], c = T[i + 1], m = (a + c) / 2; if (c - a > 1e-5) up4(w[0] + w[2] * a, w[1] + w[3] * a, w[0] + w[2] * c, w[1] + w[3] * c, y0, y1, M(o.m), 1, (cuts.some(q => q[0] < m && q[1] > m) ? H : hh) * sc, w[4] + w[5] * a, w[4] + w[5] * c); } } }
  const ringOf = P => { const r = []; for (let k = 0; k < P.length; k += 2) r.push([P[k], P[k + 1]]); r.ar = area(r) / (K * K); return r; };
  const B = { ring: null, H: 0, bot: 0, Y, face, wall, lid, ext, fr, at, box, ngon, beam, fan, skin, crown, skirt, block, pier, corners };

  // ---- the shapes that are more than a skin: f(B, r: the outline, H: its height in the data, o: the entry's options) ----
  // the frame of the San Francisco Federal Building's three outlines: points [a, c, m] (sfb, below), q: how much taller than in life its heights are asked for. Q: a flat face; pane: one with windows, w metres of them; glow: a pane with a lamp behind it by night (the paint of js/map3d/real.js that is lit); poly: a face of
  // many corners round a point inside it; line: a flat bar on a face that looks along n; box: a block; ground: the drawn ground's height there
  function sfbOf(B, q) { const f = { m: Geom.proj([-122.412654, 37.779193]), u: [0.70711, -0.70711], w: [0.70711, 0.70711], l: 0 }, at = (a, c) => B.at(f, a, c), P = ([a, c, m]) => { const p = at(a, c); return [p[0], B.Y(m * q), p[1]]; }, dir = (a, y, c) => [f.u[0] * a + f.w[0] * c, y, f.u[1] * a + f.w[1] * c], hh = B.Y(B.H) - B.Y(0), y0 = B.Y(0), y1 = B.Y(1);
    const Q = (l, d, mat) => B.face(l.map(P), d, mat, 2, hh), pane = (l, d, mat, w, k) => { const n = Math.max(1, Math.round(w * K / BW)) * BW; B.face(l.map(P), d, mat, k || 1, hh, l.length === 4 ? [0, n, n, 0] : null); }, poly = (l, d, mat, o) => l.forEach((p, i) => Q([o, p, l[(i + 1) % l.length]], d, mat)), line = (a, c, w, n, mat) => B.beam(P(a), P(c), w, dir(...n), mat), glow = (l, d, mat) => B.face(l.map(P), d, mat, 3, hh, l.map(() => 20.5));
    const box = (a0, a1, c0, c1, m0, m1, mat) => { const r = B.box(f, (a0 + a1) / 2, (c0 + c1) / 2, (a1 - a0) / 2, (c1 - c0) / 2); B.wall(r, m0 * q, m1 * q, mat, { kind: 2 }); B.lid(r, m1 * q, mat, { plain: 1 }); };
    return { Q, pane, glow, poly, line, box, dir, at, k: m => m * q, lo: B.bot / q, ground: (a, c) => { const p = at(a, c), y = M3D.groundAt ? M3D.groundAt(p[0], p[1]) : y0; return (y - y0) / (y1 - y0) / q; } }; }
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
    // the Marriott Marquis, the "jukebox": a slab along Fourth Street's block with a wing to Fourth Street, stepping down at both ends, every step and every face of its tall middle ending in a half-round window of
    // mirror glass, a fan of panes under a stone arch, with a strip of the same glass hanging from it; the shoulders and the top in mirror glass over pale stone. Its plan and the height of each step are the laser
    // scan's (2023: 125.5 m, shoulders at 101, 94 and 88, steps at 57, 51, 45 and 39, the wing 58); the fans by photographs. a: metres south-east along the slab from the middle of its tall part, c: south-west across it.
    // ?m3d-lm4=old: as it was, below
    marriott(B, r, H, o) { if (LM4_OLD) return F.marriottOld(B, r, H, o); const f = { m: Geom.proj([-122.404294, 37.785386]), u: [0.6945, 0.7195], w: [-0.7195, 0.6945], l: 0 }, q = H / 126;
      const ex = (a0, a1, c0, c1, m0, m1, mat) => B.ext(B.box(f, (a0 + a1) / 2, (c0 + c1) / 2, (a1 - a0) / 2, (c1 - c0) / 2), m0 === null ? B.bot : m0 * q, m1 * q, mat);
      // a fan at (a, c) on a wall that faces along the slab (ax 0) or across it (ax 1), sg its way; R: its radius, m: the middle of its half circle; back: how far its round vault runs in behind; drop, w: the strip under it
      const fan = (a, c, ax, sg, R, m, back, drop, w) => { const n = ax ? f.w : f.u, t = ax ? f.u : f.w, N = [n[0] * sg, 0, n[1] * sg], p0 = B.at(f, a, c), yk = m * q, P = (s, y, d) => [p0[0] + (t[0] * s + N[0] * d) * K, B.Y(yk + y), p0[1] + (t[1] * s + N[2] * d) * K], S = R > 6 ? 12 : 8, hh = B.Y(H) - B.Y(0), g = i => { const e = i / S * Math.PI; return [Math.cos(e), Math.sin(e)]; }, rim = R + Math.max(0.55, R * 0.1), rd = (x, y) => [t[0] * x, y, t[1] * x];
        const at = (k, rr, d) => P(k[0] * rr, k[1] * rr, d), U = k => 0.4 + k[0] * R * K;
        for (let i = 0; i < S; i++) { const k = g(i), e = g(i + 1), mid = [(k[0] + e[0]) / 2, (k[1] + e[1]) / 2];
          B.face([at(k, R * 0.56, 0.55), at(e, R * 0.56, 0.55), at(e, R, 0.55), at(k, R, 0.55)], N, 'mg', 1, hh, [U(k), U(e), U(e), U(k)]);                                    // the outer panes
          B.face([P(0, 0, 0.6), at(k, R * 0.56, 0.6 + R * 0.2), at(e, R * 0.56, 0.6 + R * 0.2)], N, i & 1 ? 'mg' : 'mj', 2, hh);                                                   // the shell inside them, each pane turned its own way
          B.face([at(k, R * 0.56, 0.55), at(e, R * 0.56, 0.55), at(e, R * 0.56, 0.6 + R * 0.2), at(k, R * 0.56, 0.6 + R * 0.2)], rd(mid[0], mid[1]), 'wh', 2, hh);
          B.face([at(k, R, 0.95), at(e, R, 0.95), at(e, rim, 0.95), at(k, rim, 0.95)], N, 'wh', 2, hh);                                                                             // the arch
          B.face([at(k, rim, 0.95), at(e, rim, 0.95), at(e, rim, -back), at(k, rim, -back)], rd(mid[0], mid[1]), 'wh', 2, hh); }                                                   // the vault behind it
        B.face([...Array(S + 1).keys()].map(i => at(g(i), rim, -back)), [-N[0], 0, -N[2]], 'mp', 2, hh);
        for (let i = 1; i < 6; i++) { const e = i / 6 * Math.PI, k = [Math.cos(e), Math.sin(e)]; B.beam(at(k, R * 0.56, 0.2), at(k, R, 0.2), R * 0.05 + 0.08, N, 'wh'); }
        if (drop) { const d = 0.9, box = ax ? [a, c + sg * d / 2, w / 2, d / 2] : [a + sg * d / 2, c, d / 2, w / 2]; B.ext(B.box(f, ...box), yk - drop * q, yk, 'mj'); } };
      // the wing to Fourth Street
      ex(-2.7, 11, 9, 37, null, 57, 'mp'); ex(-15.4, 10.9, 36.6, 53.9, null, 58, 'mp'); ex(-19, 13.4, 38.5, 52, 22, 52, 'mp'); for (const [a, c, sg] of [[13.4, 45, 1], [-19, 45, -1]]) fan(a, c, 0, sg, 3.6, 49.4, 3, 20, 3); fan(-2.3, 53.9, 1, 1, 5.4, 53, 5, 24, 4); for (const a of [-11.8, 7.3]) ex(a - 3.4, a + 3.4, 53, 54.2, 44, 58.6, 'mj');
      // the slab: its shoulders, each lower towards the ends, their corners in mirror glass; then the steps, each with a stone bay that ends in a fan
      for (const s of [{ c0: 1.4, c1: 17.7, g: 1, in: 0, a: 33.5, b: 39.2, e: 42.6, st: [[46.2, 57, 62], [50.2, 51, 56], [53.7, 45, 50], [58.9, 39, 43.6]] }, { c0: -20.9, c1: -0.7, g: -1, in: 0.4, a: 30, b: 36.4, e: 39.6, st: [[43, 51, 56.4], [46, 45, 50.4], [49.4, 39, 44.6], [52.2, 33, 38.4]] }]) {
        const A = (a0, a1, ...l) => s.g > 0 ? ex(a0, a1, ...l) : ex(-a1, -a0, ...l), cm = (s.c0 + s.c1) / 2, w = 3.5; A(-s.in, s.a, s.c0, s.c1, null, 92, 'mp'); A(-s.in, s.a, s.c0 + 0.3, s.c1 - 0.3, 92, 101, 'mj'); A(s.a, s.b, s.c0, s.c1, null, 85, 'mp'); A(s.a, s.b, s.c0 + 0.3, s.c1 - 0.3, 85, 94, 'mj'); A(s.b, s.e, s.c0, s.c1, null, 79, 'mp'); A(s.b, s.e, s.c0 + 0.3, s.c1 - 0.3, 79, 88, 'mj');
        A(s.a - 3, s.e + 0.9, cm - 4.4, cm + 4.4, null, 95, 'mp'); fan(s.g * (s.e + 0.9), cm, 0, s.g, 4.2, 95, 9, 34, 3.4); let p = s.e; for (const [a, m, t] of s.st) { A(p, a, s.c0, s.c1, null, m, 'mp'); A(p - 0.5, a + 0.5, cm - w, cm + w, null, t - 3.4, 'mp'); fan(s.g * (a + 0.5), cm, 0, s.g, 3, t - 3.4, a - p + 1, 0); p = a; }
        // strips of mirror glass down its long walls
        const cw = s.g > 0 ? s.c1 : s.c0; for (const a of [12, 24]) A(a - 1.1, a + 1.1, cw - (s.g < 0 ? 0.5 : 0), cw + (s.g > 0 ? 0.5 : 0), 27, 94, 'mj'); }
      // the tall middle: stone to 104, mirror glass over it, notched at its corners and stepping in to the roof; a great fan on each long face, one on each end
      ex(-17, 18.4, -10, 10, null, 104, 'mp'); ex(-17, 18.4, -9.7, 9.7, 104, 112, 'mj'); ex(-14.3, 15.7, -9.7, 9.7, 112, 120, 'mj'); ex(-16.7, 18.1, -7, 7, 112, 119.6, 'mj'); ex(-11.5, 13, -8, 8, 119.6, 126, 'mj');
      for (const sg of [1, -1]) { fan(0.7, sg * 10, 1, sg, 9.4, 110, 4, 34, 7); fan(sg > 0 ? 18.4 : -17, 0, 0, sg, 6, 114, 4, 13, 4.4); for (const a of [-12.6, 14]) ex(a - 1.2, a + 1.2, sg > 0 ? 10 : -10.5, sg > 0 ? 10.5 : -10, 30, 104.6, 'mj'); } },
    // the San Francisco Federal Building (Morphosis, 2007), three outlines of the data: the slab, the low annex and the plaza with its canopy. a: metres north-east along the slab, to Seventh Street; c: south-east across it, towards Mission
    // Street; m: above the ground, as the laser scan of 2023 has them (at H 87.8, the roof's highest corner): the roof from 82 m in the south-west to 87.8 in the north-east, a fold of steel falling from it to an edge at 83 to 75 and, past the
    // seam, 69, the skirt over the plaza from 21.5 out to 6.4, the canopy's folds, the annex 18.5 m. The slits, the white strip with its three square bays, the sky garden (three storeys high, from the eleventh) and the seam are by a photograph.
    // ?m3d-lm5=old: three plain outlines, as they were
    sfb(B, r, H) { const V = sfbOf(B, H / 87.8), { Q, pane, glow, dir, line } = V, SE = dir(0, 0.05, 1), NW = dir(0, 0, -1), NE = dir(1, 0, 0), SW = dir(-1, 0, 0), UP1 = [0, 1, 0], mix = (l, a) => { let i = 0; while (i < l.length - 2 && a > l[i + 1][0]) i++; const [p, q] = [l[i], l[i + 1]]; return p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0]); }, b0 = V.lo;
      const A0 = -17.6, A1 = 93, S = 62.5, R = a => 82 + (Math.max(a, -14) + 14) / 107 * 5.8, T = a => mix([[-18, 83], [29, 78.6], [45, 77.2], [S, 75.8]], a), cs = m => 17 - 1.7 * (Math.max(m, 20) - 20) / 60, sc = (a, m, d = 0) => [a, cs(m) + d, m];
      // the north-west face: green glass, every storey's windows; before it, held off it, the fins of frosted glass on their walks
      pane([[-14, -8, b0], [92.5, -8, b0], [92.5, -8, 79], [-14, -8, 79]], NW, 'Vgn', 106); Q([[-14, -12.9, 79], [92.5, -12.9, 79], [92.5, -8.9, 77.6], [-14, -8.9, 77.6]], UP1, 'Vsa'); Q([[-14, -13, 75.6], [92.5, -13, 75.6], [92.5, -13, 79], [-14, -13, 79]], NW, 'Vsa');
      for (let i = 0; i <= 30; i++) { const a = -13.8 + i * 3.53; for (const e of [1, -1]) Q([[a, -8.6, 7], [a, -12.8, 7], [a, -12.8, 76], [a, -8.6, 76]], dir(e, 0, 0), 'Vfn'); Q([[a - 0.22, -12.85, 7], [a + 0.22, -12.85, 7], [a + 0.22, -12.85, 76], [a - 0.22, -12.85, 76]], NW, 'Vsa'); }
      for (let i = 0; i < 6; i++) { const m = 7 + i * 12.2; Q([[-14, -12.95, m], [92.5, -12.95, m], [92.5, -12.95, m + 0.7], [-14, -12.95, m + 0.7]], NW, 'Vsb'); Q([[-14, -12.95, m + 0.7], [92.5, -12.95, m + 0.7], [92.5, -8.1, m + 0.7], [-14, -8.1, m + 0.7]], UP1, 'Vsb'); }
      // the roof: up from the north-west edge, flat, its machines in a sunk well; then the fold of steel down to the valley behind the screen's top edge, and out to that edge
      const W5 = [A0 + 3.6, 20, 45, S], W6 = [S, A1], valley = [[-14, 8, 80.4], [0, 8.6, 79.6], [20, 9.2, 77.6], [45, 9.9, 75.4], [S, 10.8, 74]], vc = a => a <= S ? mix(valley.map(v => [v[0], v[1]]), a) : 12, vm = a => a <= S ? mix(valley.map(v => [v[0], v[2]]), a) : 69.3;
      Q([[-14, -8, 79], [92.5, -8, 79], [92.5, -4, R(92.5) - 2.4], [-14, -4, R(-14)]], UP1, 'Vsb'); Q([[-14, -4, R(-14)], [92.5, -4, R(92.5) - 2.4], [92.5, -2.2, R(92.5)], [-14, -2.2, R(-14)]], UP1, 'Vsa'); Q([[-14, -2.2, R(-14)], [92.5, -2.2, R(92.5)], [92.5, 5.6, R(92.5)], [-14, 5.6, R(-14)]], UP1, 'Vsb');
      Q([[2, 0, R(2) + 0.25], [38, 0, R(38) + 0.25], [38, 4.4, R(38) + 0.25], [2, 4.4, R(2) + 0.25]], UP1, 'Vdk'); for (let i = 0; i < 7; i++) V.box(3.4 + i * 5, 6.8 + i * 5, 0.5, 3.9, R(4 + i * 5) - 1, R(4 + i * 5) + 0.7, 'Vsc');
      for (const l of [W5, W6]) for (let i = 0; i + 1 < l.length; i++) { const a = l[i], e = l[i + 1], t = a >= S ? () => 69 : T, z = a >= S ? S + 0.01 : a, y = e;
        Q([[a, vc(z), vm(z)], [y, vc(y), vm(y)], [y, 5.6, R(y)], [a, 5.6, R(a)]], dir(0, 0.35, 1), 'Vsb'); Q([[a, vc(z), vm(z)], [y, vc(y), vm(y)], [y, cs(t(y)), t(y)], [a, cs(t(a)), t(a)]], UP1, 'Vsc');
        const n = Math.max(1, Math.round((e - a) / 7.5)); for (let k = 0; k < n; k++) { const x = a + (e - a) * (k + 0.5) / n; line([x, vc(x) - 0.12, vm(x)], [x, 5.5, R(x)], 0.2, [0, 0.35, 1], 'Vsc'); } for (const g of [0.36, 0.7]) line([a, vc(z) + (5.6 - vc(z)) * g + 0.12, vm(z) + (R(a) - vm(z)) * g], [e, vc(y) + (5.6 - vc(y)) * g + 0.12, vm(y) + (R(e) - vm(y)) * g], 0.24, [0, 0.35, 1], 'Vsc'); }
      Q([[S, 10.8, 74], [S, cs(T(S)), T(S)], [S, cs(69), 69], [S, 12, 69.3]], NE, 'Vdk');
      // the south-east screen, in its panels: the left, the white strip, over and under the sky garden, the right; a slit to a storey, each its own length; the joints between the sheets
      const O0 = 45.8, O1 = 60.5, OM = [41.5, 54.6], scr = (a0, a1, m0, m1, mat, d = 0) => Q([sc(a0, m0, d), sc(a1, m0, d), sc(a1, typeof m1 === 'function' ? m1(a1) : m1, d), sc(a0, typeof m1 === 'function' ? m1(a0) : m1, d)], SE, mat);
      scr(A0 + 5, 29.4, 18, T, 'Vsa'); scr(A0, A0 + 5, 66, T, 'Vsa'); scr(29.4, O0, 18, T, 'wh', 0.35); scr(O0, S, 18, OM[0], 'Vsa'); scr(O0, O1, OM[1], T, 'Vsa'); Q([sc(O1, OM[0]), sc(S - 0.6, OM[0]), sc(S, 69), sc(S, T(S)), sc(O1, T(O1))], SE, 'Vsa'); scr(S, A1, 18, 69, 'Vsa', 0.1);
      pane([[A0, 13, b0], [A0 + 5, 13, b0], [A0 + 5, 13, 66], [A0, 13, 66]], SE, 'Vgn', 5); Q([[A0 + 5, 13, b0], [A0 + 5, 17, b0], [A0 + 5, cs(66), 66], [A0 + 5, 13, 66]], SW, 'Vsc'); Q([[A0, 13, 66], [A0 + 5, 13, 66], [A0 + 5, cs(66), 66], [A0, cs(66), 66]], [0, -1, 0], 'Vsc'); scr(A0 + 5, -5.5, b0, 18, 'Vsa');
      let run = 0; const slit = (a0, a1, m, d = 0) => { const n = Math.max(1, Math.round((a1 - a0) / 3.6)); for (let i = 0; i < n; i++) { const x = a0 + (a1 - a0) * i / n, y = a0 + (a1 - a0) * (i + 1) / n, on = (Math.sin(++run * 12.9898 + Math.floor(run / 3) * 4.1) * 43758.5453) % 1; if (Math.abs(on) < 0.42) glow([sc(x, m + 0.3, 0.18 + d), sc(y, m + 0.3, 0.18 + d), sc(y, m + 0.85, 0.18 + d), sc(x, m + 0.85, 0.18 + d)], SE, 'Vdk'); } Q([sc(a0, m, 0.14 + d), sc(a1, m, 0.14 + d), sc(a1, m + 1.15, 0.14 + d), sc(a0, m + 1.15, 0.14 + d)], SE, 'Vdk'); scr(a0 - 0.3, a1 + 0.3, m + 1.15, m + 1.75, 'wh', 0.3 + d); };
      for (let k = 0; k < 13; k++) { const m = 22.4 + k * 4.05, j = (k * 5) % 7, h = (k * 3) % 5; if (m < 72) { const e = 28.4 - j * 0.5; if (k % 4 === 2) { slit(-11, 4 + j, m); slit(6.6 + j, e, m); } else slit(-11 + h * 0.8, e, m); }
        if (m + 2 < OM[0] || m > OM[1] && m < 70) slit(O0 + 1 + h * 0.4, (m > OM[1] ? O1 : S) - 0.8 - j * 0.3, m); if (m < 67) { const a = S + 1.6 + (m > OM[1] ? 0 : 0.6); if (k % 3 === 1) { slit(a, 73 + j, m, 0.1); slit(75.4 + j, 91.6, m, 0.1); } else slit(a + h * 0.7, 91.6 - j * 0.6, m, 0.1); } }
      for (const a of [-3, 7, 17, 53, 70, 78, 86]) { const m0 = a === 53 ? OM[1] : 22; line(sc(a, m0, 0.4), sc(a, a > S ? 69 : T(a), 0.4), 0.18, [0, 0, 1], 'Vsb'); }
      line(sc(S, OM[0] - 1, 0.5), sc(S, T(S), 0.5), 1.1, [0, 0, 1], 'Vdk'); line(sc(S, 69.2, 0.6), sc(S + 9, 69.9, 0.2), 0.9, [0, 0, 1], 'wh'); for (const a of [33.4, 37.4, 41.6]) line(sc(a, 22, 0.55), sc(a, T(a), 0.55), 0.14, [0, 0, 1], 'Vsa');
      // the three square bays of the strip, each in its white frame
      for (const m of [60.6, 46.4, 32.2]) { const a = 38.6, w = 2.9, c = cs(m) + 0.3; V.box(a - w, a + w, c - 0.5, c + 1.7, m - w, m + w, 'wh'); Q([[a - 2.1, c + 1.8, m - 2.1], [a + 2.1, c + 1.8, m - 2.1], [a + 2.1, c + 1.8, m + 2.1], [a - 2.1, c + 1.8, m + 2.1]], SE, 'Vdk'); glow([[a - 1.7, c + 1.9, m - 1.7], [a + 1.7, c + 1.9, m - 1.7], [a + 1.7, c + 1.9, m + 1.7], [a - 1.7, c + 1.9, m + 1.7]], SE, 'Vte'); }
      // the sky garden: a room open to the city, glass at its back, planting along its edge
      { const [m0, m1] = OM, k0 = 5, k1 = 16.2; Q([[O0, k0, m0], [O1 + 1.4, k0, m0], [O1 + 1.4, k1, m0], [O0, k1, m0]], UP1, 'Vsb'); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) { const w = (O1 + 1.4 - O0) / 4, h = (m1 - m0) / 3, a = O0 + i * w, m = m0 + k * h; ((i * 3 + k) % 4 < 2 ? glow : Q)([[a, k0, m], [a + w, k0, m], [a + w, k0, m + h], [a, k0, m + h]], SE, 'Vte'); } for (let i = 0; i < 5; i++) line([O0 + 0.2 + i * 3.9, k0 + 0.2, m0], [O0 + 0.2 + i * 3.9, k0 + 0.2, m1], 0.3, [0, 0, 1], 'wh'); for (const k of [1, 2]) V.box(O0, O1 + 1, k0, k0 + 2.6, m0 + k * 4.37, m0 + k * 4.37 + 0.4, 'Vcc'); Q([[O0, k0, m0], [O0, k1, m0], [O0, k1, m1], [O0, k0, m1]], NE, 'Vsc'); Q([[O1 + 1.4, k0, m0], [O1 + 1.4, k1, m0], [O1 + 0.6, k1, m1], [O1 + 0.6, k0, m1]], SW, 'Vsc'); Q([[O0, k0, m1], [O1 + 1, k0, m1], [O1 + 1, k1, m1], [O0, k1, m1]], [0, -1, 0], 'Vsc');
        for (const [a, c, h, w] of [[47.6, 13.6, 2.6, 1.3], [50.8, 13, 3.6, 1.5], [54.4, 13.8, 2.4, 1.3], [58, 13.2, 3.8, 1.5]]) { V.box(a - w, a + w, c - 1, c + 1, m0, m0 + 0.8, 'Vcc'); B.ext(B.ngon(V.at(a, c), w, 5), V.k(m0 + 0.8), V.k(m0 + 0.8 + h), 'Vgd', { s: 0.55, kind: 2, r: 'Vgd' }); } line([O0, 16.5, m0 + 1.1], [O1 + 1.4, 16.5, m0 + 1.1], 0.25, [0, 0, 1], 'wh'); }
      // the skirt: a great sheet of the screen lifted out over the plaza on its trusses, seen from both sides; the glass of the hall behind it
      pane([[-5.5, 13, b0], [A1, 13, b0], [A1, 13, 21.5], [-5.5, 13, 21.5]], SE, 'Vte', 98); for (let i = 0; i < 14; i++) if (i % 5 !== 2) glow([[31 + i * 4.4, 13.1, 1.2], [34.6 + i * 4.4, 13.1, 1.2], [34.6 + i * 4.4, 13.1, 5.4], [31 + i * 4.4, 13.1, 5.4]], SE, 'Vte'); { const a0 = 30, a1 = 91.5, t = [17, 21.6], e = [20.6, 6.4], g = f => [t[0] + (e[0] - t[0]) * f, t[1] + (e[1] - t[1]) * f]; for (const d of [dir(0, 0.3, 1), dir(0, -0.3, -1)]) Q([[a0, ...t], [a1, ...t], [a1 + 1, ...e], [a0 - 1.6, ...e]], d, 'Vsb'); scr(29.4, A1, 17.8, 21.8, 'Vsc');
        for (let i = 0; i <= 14; i++) { const a = a0 + (a1 - a0) * i / 14; line([a, t[0] + 0.15, t[1]], [a + (i / 14 - 0.6) * 2.4, e[0] + 0.15, e[1]], 0.2, [0, 0.3, 1], 'Vsa'); } for (const f of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const [c, m] = g(f); line([a0 - 1.6 * f, c + 0.16, m], [a1 + f, c + 0.16, m], f % 1 ? 0.2 : 0.6, [0, 0.3, 1], 'wh'); }
        for (let i = 0; i < 10; i++) { const a = 33 + i * 6.2; for (const s of [-2.4, 2.4]) line([a, 13.4, 1.5], [a + s, e[0] - 0.4, e[1]], 0.42, [0, 0, 1], 'Vsc'); } }
      // the ends: concrete, a strip of glass up the stair, a gallery to a storey on Seventh Street's side
      for (const [a, d, l] of [[92.6, NE, [[-8, 79], [-4, R(92.5) - 2.4], [-2.2, R(92.5)], [5.6, R(92.5)], [12, 69.3], [cs(69), 69], [17, 20], [17, b0], [-8, b0]]], [-14, SW, [[-8, 79], [-4, 82], [5.6, 82], [8, 80.4], [8, b0], [-8, b0]]]]) { V.poly(l.map(([c, m]) => [a, c, m]), d, 'Vcc', [a, 0, 30]); const g = a > 0 ? 0.12 : -0.12; pane([[a + g, -6.4, b0], [a + g, -1.6, b0], [a + g, -1.6, 76], [a + g, -6.4, 76]], d, 'Vgn', 5); if (a > 0) for (let k = 0; k < 17; k++) V.box(a, a + 2.6, 2, 13.4, 5.4 + k * 4.05, 5.4 + k * 4.05 + 0.5, 'Vsa'); else for (const c of [2, 5.4]) pane([[a + g, c, 6], [a + g, c + 1.8, 6], [a + g, c + 1.8, 76], [a + g, c, 76]], d, 'Vte', 2.6); }
      pane([[95.2, 1.6, 4], [95.2, 13.6, 4], [95.2, 13.6, 68], [95.2, 1.6, 68]], NE, 'Vgn', 12); for (const [c, d] of [[1.6, NW], [13.6, SE]]) Q([[92.6, c, 4], [95.2, c, 4], [95.2, c, 68], [92.6, c, 68]], d, 'Vsc'); Q([[92.6, 1.6, 68], [95.2, 1.6, 68], [95.2, 13.6, 68], [92.6, 13.6, 68]], UP1, 'Vsa');
      Q([[A0, 13, 66], [A0, cs(66), 66], [A0, cs(83), 83], [A0, 8, 80.4], [A0, 8, 66]], SW, 'Vsb'); pane([[A0, 8, b0], [A0, 13, b0], [A0, 13, 66], [A0, 8, 66]], SW, 'Vgn', 5); Q([[A0, 8, b0], [-14, 8, b0], [-14, 8, 80.4], [A0, 8, 80.4]], NW, 'Vcc'); Q([[A0, 8, 80.4], [-14, 8, 80.4], [-14, cs(82.6), 82.6], [A0, cs(83), 83]], UP1, 'Vsc'); },
    // its annex, four storeys along the plaza to Mission Street: teal glass to the plaza under a pale edge, slabs of concrete to the street with their green fins
    sfbAnnex(B, r, H, o) { const V = sfbOf(B, H / 18.5), { Q, pane, glow, dir } = V, b0 = V.lo, NE = dir(1, 0, 0), SE = dir(0, 0, 1), SW = dir(-1, 0, 0), a0 = -6, a1 = 28.6, c0 = 17, c1 = 90.5;
      pane([[a1, c0, b0], [a1, c1 - 1, b0], [a1, c1 - 1, 16.6], [a1, c0, 16.6]], NE, 'Vte', 72); V.box(a1 - 0.6, a1 + 0.5, c0, c1, 16.6, 19.2, 'Vcc'); for (let i = 0; i <= 12; i++) { const c = c0 + 1 + i * 5.96; V.box(a1, a1 + 0.45, c - 0.2, c + 0.2, b0, 16.8, 'Vsa'); } for (const m of [4.4, 8.5, 12.6]) V.box(a1, a1 + 0.3, c0, c1 - 1, m, m + 0.5, 'Vsa');
      for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) if ((i * 5 + k * 7) % 9 < 4) { const c = c0 + 1.5 + i * 5.96, m = [0.8, 5.1, 9.2, 13.3][k]; glow([[a1 + 0.08, c, m], [a1 + 0.08, c + 5, m], [a1 + 0.08, c + 5, m + 3], [a1 + 0.08, c, m + 3]], NE, 'Vte'); }
      pane([[a0, c0, b0], [a0, c1, b0], [a0, c1, 17], [a0, c0, 17]], SW, 'Vcc', 73); V.box(a0 - 0.4, a0 + 0.8, c0, c1, 17, 19.2, 'Vcc'); Q([[a0, c0, 18.5], [a1, c0, 18.5], [a1, c1, 18.5], [a0, c1, 18.5]], UP, 'Vsa');
      Q([[a0, c1, b0], [a1 + 0.5, c1, b0], [a1 + 0.5, c1 + 0.9, 20.4], [a0, c1, 18.8]], SE, 'Vcc'); Q([[a0, c1, 18.8], [a1 + 0.5, c1 + 0.9, 20.4], [a1 + 0.5, c1 - 0.6, 19], [a0, c1 - 0.6, 18.5]], UP, 'Vcc'); Q([[a1 + 0.5, c1 + 0.9, 20.4], [a1 + 0.5, c1, b0], [a1 + 0.5, c1 - 1.2, b0], [a1 + 0.5, c1 - 1.2, 19.2]], NE, 'Vcc');
      for (const [a, m, w, h] of [[-1.6, 6, 1.7, 8], [5.4, 4.2, 1.7, 7], [12.2, 8, 1.7, 7.6], [23.4, 5, 2, 10]]) V.box(a, a + w * 2, c1 + 0.2, c1 + 1.5, m, m + h, 'Vfn'); pane([[a0 + 1, c1 + 0.12, 0.6], [a1 - 6, c1 + 0.12, 0.6], [a1 - 6, c1 + 0.12, 3.4], [a0 + 1, c1 + 0.12, 3.4]], SE, 'Vte', 27);
      for (const [c, e] of [[24, 39], [48, 61.6]]) { V.box(3, 15, c, e, 18, 22, 'Vsb'); for (let i = 0; i < 4; i++) { const k = c + 1.2 + i * (e - c - 1) / 4; Q([[4, k, 22.15], [14, k, 22.15], [14, k + 2.2, 22.15], [4, k + 2.2, 22.15]], UP, 'Vte'); } } for (const [a, c] of [[20, 22], [20, 34], [20, 66], [6, 70], [6, 80]]) V.box(a, a + 3.4, c, c + 5, 18, 20, 'Vsc'); },
    // the plaza at Seventh and Mission: its paving, the canopy of steel mesh in long folds from the skirt out over it on slim posts and along the annex to its door, the cafe's low concrete house on the corner, three tall lamp masts
    sfbPlaza(B, r, H, o) { const V = sfbOf(B, 1), { Q, glow, dir, line } = V, b0 = V.lo, SE = dir(0, 0, 1), NE = dir(1, 0, 0), UP1 = [0, 1, 0], DN = [0, -1, 0];
      for (let i = 0; i < 11; i++) for (let k = 0; k < 11; k++) { const a = 29 + i * 6.1, c = 18 + k * 6.55; if (a > 73.5 && a < 95 && c > 65) continue; const y = [[a, c], [a + 6.1, c], [a + 6.1, c + 6.55], [a, c + 6.55]].map(([x, z]) => [x, z, V.ground(x, z) + 0.45]); Q(y, UP1, (i + k) % 2 ? 'Vpv' : 'Vcc'); }
      const F0 = [[20.6, 6.4], [28.4, 8.6], [34, 7.7], [49.6, 3.6], [55, 4.3]], a0 = 37.6, a1 = 88; F0.forEach(([c, m], i) => { if (!i) return; const [e, h] = F0[i - 1]; for (const d of [UP1, DN]) Q([[a0, e, h], [a1, e, h], [a1, c, m], [a0 + (c > 45 ? 2.4 : 0), c, m]], d, i % 2 ? 'Vcn' : 'Vsa'); for (let k = 0; k <= 9; k++) { const a = a0 + (a1 - a0) * k / 9; line([a, e, h + 0.14], [a, c, m + 0.14], 0.24, [0, 1, 0], 'Vsc'); } line([a0, c, m + 0.16], [a1, c, m + 0.16], 0.4, [0, 1, 0], 'wh'); for (let g = 1; g < 3; g++) line([a0, e + (c - e) * g / 3, h + (m - h) * g / 3 + 0.14], [a1, e + (c - e) * g / 3, h + (m - h) * g / 3 + 0.14], 0.18, [0, 1, 0], 'Vsc'); });
      for (const d of [UP1, DN]) { Q([[a0 + 2.4, 55, 4.3], [a1, 55, 4.3], [36, 62, 5]], d, 'Vcn'); Q([[29.2, 50, 5], [37, 50, 4], [37, 88, 6.6], [29.2, 88, 7.6]], d, 'Vsa'); } line([a0, 62, 5.1], [a1, 55, 4.4], 0.5, [0, 1, 0], 'wh'); line([a0, 62, 4.9], [a1, 55, 4.2], 0.8, [0, 0, 1], 'Vsa'); line([a0, 20.8, 6.5], [a0 + 2.4, 55, 4.4], 0.5, [0, 1, 0], 'wh'); line([a1, 20.8, 6.5], [a1, 55, 4.4], 0.5, [0, 1, 0], 'wh'); for (let k = 0; k <= 7; k++) line([29.2, 50 + k * 5.4, 5.15 + k * 0.37], [37, 50 + k * 5.4, 4.15 + k * 0.37], 0.24, [0, 1, 0], 'Vsc');
      for (const a of [42, 53, 64, 75, 86]) for (const [c, m] of [[33, 7.6], [52, 3.7]]) V.box(a - 0.22, a + 0.22, c - 0.22, c + 0.22, b0, m, 'Vsa'); for (const c of [64, 76, 87]) V.box(36, 36.4, c, c + 0.4, b0, 5, 'Vsa');
      V.box(74.4, 95.4, 66.4, 90, b0, 5.7, 'Vcc'); Q([[74, 66, 5.8], [95.8, 66, 5.8], [95.8, 90.6, 7.8], [74, 90.6, 7.8]], UP1, 'Vsa'); Q([[74, 90.6, 5.6], [95.8, 90.6, 5.6], [95.8, 90.6, 7.8], [74, 90.6, 7.8]], SE, 'wh'); for (const [a, d] of [[95.8, NE], [74, dir(-1, 0, 0)]]) Q([[a, 66, 5.4], [a, 90.6, 5.6], [a, 90.6, 7.8], [a, 66, 5.8]], d, 'wh'); glow([[76, 90.12, 0.8], [88, 90.12, 0.8], [88, 90.12, 4.6], [76, 90.12, 4.6]], SE, 'Vte'); glow([[74.28, 69, 0.8], [74.28, 86, 0.8], [74.28, 86, 4.6], [74.28, 69, 4.6]], dir(-1, 0, 0), 'Vte');
      for (const [a, c] of [[45, 70], [50, 72.4], [55, 74.8]]) V.box(a - 0.4, a + 0.4, c - 0.4, c + 0.4, b0, 19, 'Vsa'); for (const [a, c] of [[42, 80], [52, 82], [62, 80], [66, 70]]) V.box(a - 3, a + 3, c - 0.5, c + 0.5, b0, 1.1, 'Vcc'); },
    marriottOld(B, r, H) { const f = B.fr(r, cen(r)); B.ext(r, B.bot, H * 0.6, 'mm');
      const tier = (hu, hw, m0, m1, R) => { B.ext(B.box(f, 0, 0, hu, hw), m0, m1, 'mm'); for (const sg of [1, -1]) B.fan(f, 0, sg * (hw + 0.4), m1 - R - 2, R, sg, 'mg'); };
      tier(27, 15, H * 0.6, H * 0.84, 11); tier(17, 11, H * 0.84, H, 9); },
    // 140 New Montgomery: the L of its floors, and over the middle of its long front the tower stepping in three times
    pacbell(B, r, H) { const f = B.fr(r); B.ext(r, B.bot, H * 0.74, 'pb'); B.ext(B.box(f, 0, 8, 12, 7), H * 0.74, H * 0.89, 'pb'); B.ext(B.box(f, 0, 8, 9, 5.5), H * 0.89, H * 0.97, 'pb'); B.ext(B.box(f, 0, 8, 5.5, 4), H * 0.97, H, 'pb');
      // the Art Deco top: a stout corner block with a low point on every step, a pale coping, and tall piers up the middle of the front
      const pin = (rr, m, w, h) => { for (const p of rr) { const q = B.ngon(p, w, 4, 0.785); B.block(q, m - 7, m + h, 0, 15, 'pb'); B.wall(scl(q, 0.72), m + h, m + h + w, 'pb', { s: 0.3, kind: 2 }); B.lid(scl(q, 0.22), m + h + w, 'pb', { plain: 1 }); } }; pin(B.box(f, 0, 8, 11, 6), H * 0.89, 1.9, 0.5); pin(B.box(f, 0, 8, 8.1, 4.6), H * 0.97, 1.6, 0.5); pin(B.box(f, 0, 8, 4.7, 3.2), H, 1.4, 0.7);
      B.skirt(scl(r, 1.012), H * 0.74 - 1.4, H * 0.74 + 1.2, 15, 'pb'); for (let i = -3; i <= 3; i++) B.pier(B.at(f, i * 3.6, 0), [-f.w[0], -f.w[1]], 1.1, 0.8, B.bot, H * (0.74 + 0.02 * (3 - Math.abs(i))) + 2, 'pb', 15); },
    // the Salesforce Transit Center: the white skin round its sides, the park on its roof and the park's trees. With js/map3d/sfpark.js, which lays the park and its screen over it, only a body a hand smaller all round, with a few
    // low mounds of a darker green on it, all under the park's own ground: what is left of the park where that is not drawn (from far off, while the buildings rise). Without that model: as it was
    deck(B, r, H) { const f = B.fr(r, cen(r)), n = Math.floor(f.l / 26); if (park()) { const q = inset(r, 1.5 * K), c = cen(r), a = 44.904 * Math.PI / 180, g = { m: c, u: [Math.cos(a), -Math.sin(a)], w: [Math.sin(a), Math.cos(a)] }; B.wall(q, 5.2, H - 1.5, 'wh', { kind: 2 }); B.lid(q, H - 1.5, 'gn');
        for (const [u, v] of [[-144, -8], [-106, -14], [-51, -9], [-19, -12], [5, -10], [26, -8], [12, 9], [37, 11], [61, -8], [61, 10], [88, 11], [113, -8], [114, 9], [156, -8], [155, 11], [189, -9], [189, 11], [209, -17], [209, 17]]) B.wall(B.ngon(B.at(g, u, v), 3, 5, u), H - 1.5, H - 0.3, 'tg', { s: 0.1, kind: 2 }); return; }
      B.wall(r, 4, H, 'wh', { kind: 2 }); B.lid(r, H, 'gn');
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
    spear(B, r, H, o) { const RL = SC && FULL, sc = B.Y(1) - B.Y(0), hh = H * sc, TW = BAY * Math.SQRT2, FL = 72.6 / 18, kd = RL ? 1 + 32 * Math.round(H / FL) : 1;   // (the scan: its 18 floors, 4.03 m each, sent with the wall as the records' floors are, js/map3d/real.js)
      const wq = (p0, p1, m0, m1, out, u0, u1) => B.face([[p0[0], B.Y(m0), p0[1]], [p1[0], B.Y(m0), p1[1]], [p1[0], B.Y(m1), p1[1]], [p0[0], B.Y(m1), p0[1]]], [out[0], 0, out[1]], 'rs', kd, hh, [u0, u1, u1, u0]);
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
        const by = q => tq(q) < t0 + (t1 - t0) * 0.45, q = r.map(v => { const d = tq(v) - t0 + TW / 2 * K; return by(v) ? [v[0] - u[0] * d, v[1] - u[1] * d] : v; }), h = RL ? H : Math.round(H / (ST / 2)) * ST / 2, ring = [];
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
      const ht = i => i < n - SE ? H : RL ? H - FL : H - ST;   // (the scan: the last bays 67.9 m, the roof 72.6)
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
        if (h === H && i1 > i0) { const s0 = (i0 + (i1 + 1 - i0) * 0.15) / n, s1 = (i0 + (i1 + 1 - i0) * 0.85) / n, bx = cham(fix([P(s0, 1 / 3), P(s1, 1 / 3), P(s1, 2 / 3), P(s0, 2 / 3)]), 3 * K); const up = RL ? 5.6 : 4.5; B.wall(bx, H, H + up, 'gy', { kind: 2 }); B.lid(bx, H + up, 'gy', { plain: 1 }); }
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
    // a shaft whose windows stop at o.t (a share of its height) under a plain band. o.p: [metres between them, width, how far out, paint (or its own stone)]: uprights up every side, twice as wide at
    // the corners; o.comb: the plain band open between the uprights, a dark recess behind them; o.eave: a thin flat slab standing out this far round the roof;
    // o.bay: [[lon, lat], radius, how far it rises past the roof, material]: an eight-sided bay up one corner
    Ashaft(B, r, H, o) { const T = H * o.t, p = o.p; B.wall(r, B.bot, T, o.m);
      if (o.comb) { B.lid(r, T, o.m, { plain: 1 }); B.skirt(move(r, 1.6), T, H, 4, o.m); B.wall(r, H - 1.2, H, o.m, { kind: 2 }); } else B.wall(r, T, H, o.m, { kind: 2 });
      if (p) for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), n = Math.round(l / K / p[0]); for (let i = 0; i <= n && n; i++) B.pier([a[0] + (d[0] - a[0]) * i / n, a[1] + (d[1] - a[1]) * i / n], [(d[1] - a[1]) / l, -(d[0] - a[0]) / l], i % n ? p[1] : p[1] * 2, p[2], o.comb ? T : B.bot, H + 1, o.m, p[3]); }
      B.crown(r, H, o.m, { r: o.r }); if (o.eave) { const q = move(r, -o.eave); B.wall(q, H + 2, H + 2.8, o.m, { kind: 2 }); B.wall(q, H + 2.8, H + 3.2, o.m, { top: r, kind: 2 }); }
      if (o.bay) B.ext(B.ngon(Geom.proj(o.bay[0]), o.bay[1], 8, 0.39), B.bot, H + o.bay[2], o.bay[3]); },
    // One Front: its side to Market Street (south-east) in five rounded ripples of white and black bands, the long walls behind them dark glass, the ripples ending below the top in a planted terrace
    Awave(B, r, H) { const s = Math.SQRT1_2, t = q => (q[0] + q[1]) * s; let hi = -Infinity; for (const q of r) hi = Math.max(hi, t(q)); const lim = hi - 7.5 * K, T = H * 0.94;
      const up = (r, m0, m1) => { let u = 0; for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), n = [(d[1] - a[1]) / l, 0, -(d[0] - a[0]) / l], glass = l > 22 * K && (n[0] + n[2]) * s < 0.8, v = u + (l > 6 * K ? Math.round(l / BW) * BW : l);
        if (l > 1e-6) B.face([[a[0], B.Y(m0), a[1]], [d[0], B.Y(m0), d[1]], [d[0], B.Y(m1), d[1]], [a[0], B.Y(m1), a[1]]], n, glass ? 'of' : 'Awb', 1, m1 * sc, [u, v, v, u]); u = v; } };
      const w = []; round(r, 5, 3).forEach((q, i) => { const p = r[i >> 2]; if (t(p) > lim) w.push(q); else if (i % 4 === 0) w.push(p); });   // (a back corner stays sharp)
      const top = plain(r.map(q => { const e = Math.max(0, t(q) - lim) * s; return [q[0] - e, q[1] - e]; }), 4); up(w, B.bot, T); B.lid(w, T, 'tg', { plain: 1 }); up(top, T, H); B.crown(top, H, 'Awb'); },
    // the 1920s fronts of Market Street: a row of tall arched windows (o.a: from, to, shares of its height) under a deep cornice; o.up: the storeys over the cornice, drawn in by this;
    // without it the cornice's edge is of green tile, with a little lookout house over the middle of the front
    Aarch(B, r, H, o) { const a0 = H * o.a[0], a1 = H * o.a[1], E = a1 + 3.2, q = move(r, -1.5), g = move(r, -0.6); B.wall(r, B.bot, a0, o.m); B.wall(g, a0 - 1, a0, o.m, { kind: 2 }); B.wall(g, a0, a0 + 0.5, o.m, { top: r, kind: 2 }); B.wall(r, a0, E, o.m, { kind: 2 }); B.wall(q, E - 1.4, E, o.m, { kind: 2 });
      for (let k = 0; k < r.length; k++) { const a = r[k], d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), n = Math.round((l / K - 2) / 5), u = [(d[0] - a[0]) / l, (d[1] - a[1]) / l]; if (n < 2) continue;
        const e = (l / K - 2) / n, w = e * 0.33; for (let i = 0; i < n; i++) { const P = (s, m) => [a[0] + (u[0] * (1 + e * (i + 0.5) + s) + u[1] * 0.25) * K, B.Y(m), a[1] + (u[1] * (1 + e * (i + 0.5) + s) - u[0] * 0.25) * K], pts = [P(-w, a0 + 1.2), P(w, a0 + 1.2)]; for (let j = 0; j <= 6; j++) pts.push(P(Math.cos(j / 6 * Math.PI) * w, a1 - w + Math.sin(j / 6 * Math.PI) * w)); B.face(pts, [u[1], 0, -u[0]], o.m, 3, H3, pts.map(() => 8.5)); } }
      if (o.up) { B.lid(q, E, o.m, { plain: 1 }); const t = move(r, o.up); B.wall(t, E, H, o.m); B.crown(t, H, o.m); return; }
      const t = move(r, 1.2), f = B.fr(r), c = B.box(f, 0, 7, 6, 4); B.wall(q, E, E + 1.4, 'cu', { top: t, kind: 2 }); B.lid(t, E + 1.4, 'rf', { plain: 1 }); B.wall(c, E + 1.4, E + 6.4, o.m); B.wall(move(c, -0.8), E + 6.4, E + 8.4, 'tl', { s: 0.2, kind: 2 }); },
    // [A end]
    // [B shapes]
    // 388 Market: over the teardrop of its walls a roof of its shape, drawn in from the edge and o.up metres high, with a round well (o.at: metres east and north of the outline's middle, and its radius) sunk in the round end
    Bdrop(B, r, H, o) { B.wall(r, B.bot, H, o.m); B.crown(r, H, o.m, { up: 1.2, bare: 1 }); const c = cen(r), p = [c[0] + o.at[0] * K, c[1] - o.at[1] * K], q = inset(r, 3.4 * K), n = (s, up) => B.ngon(p, o.at[2] + s, 20).map(v => up == null ? v : [v[0], Y(up), v[1]]);
      B.skirt(q, H, H + o.up, 3, o.m); B.face(q.map(v => [v[0], Y(H + o.up), v[1]]), UP, o.m, 3, 1, q.map(() => 8.5)); B.skirt(n(1.2), H + o.up, H + o.up + 1.1, 2, o.m); B.skirt(n(0).reverse(), H + o.up, H + o.up + 1.1, 2, o.m);
      const a = n(1.2, H + o.up + 1.1), d = n(0, H + o.up + 1.1); a.forEach((v, k) => { const j = (k + 1) % a.length; B.face([v, a[j], d[j], d[k]], UP, o.m, 3, 1, [2.5, 2.5, 2.5, 2.5]); }); B.face(n(0, H + o.up + 0.05), UP, o.m, 3, 1, d.map(() => 10.5)); },
    // a skin (o as skin's; o.h: the share of H it stops at; o.rd: its corners rounded, metres back from each) with parts standing out of it: o.add: [[the part's corners, metres east and north of the outline's middle, or [e, n, radius] for a
    // round bay], from and to (shares of H; from 0: the ground), material, its roof's (left out: the same)], ...]; o.pins: [metres apart, width, from (share of H), metres above the skin, material]: piers round its top
    Badd(B, r, H, o) { const T = H * (o.h || 1), c = cen(r), at = q => [c[0] + q[0] * K, c[1] - q[1] * K], n = o.pins; if (o.rd) r = round(r, o.rd, 3); B.skin(o, r, T);
      for (const [p, a, d, m, t] of o.add || []) { const q = typeof p[0] === 'number' ? B.ngon(at(p), p[2], 12) : fix(p.map(at)); B.wall(q, a > 0 ? H * a : B.bot, H * d, m); B.lid(q, H * d, t || m, { plain: 1 }); }
      if (n) r.forEach((a, k) => { const d = r[(k + 1) % r.length], dx = d[0] - a[0], dz = d[1] - a[1], l = Math.hypot(dx, dz), w = Math.round(l / K / n[0]); for (let i = 0; i < w; i++) { const t = (i + 0.5) / w; B.pier([a[0] + dx * t, a[1] + dz * t], [dz / l, -dx / l], n[1], 0.7, H * n[2], T + n[3], n[4]); } }); },
    // boxes one on another (o.n), each slipped o.d metres past the last, a pale belt (o.w, o.b metres) round its foot and its top; o.gap: a dark storey drawn in over each; o.p: pale uprights so far
    // apart; o.slot: a paint: a dark upright slot in each side, changing place from box to box; o.top: the last box ends in an open frame that many metres high
    Bstack(B, r, H, o) { const h = H / o.n, f = B.fr(r), g = o.gap || 0; for (let i = 0; i < o.n; i++) { const e = (i & 1 ? 0.5 : -0.5) * o.d * K, q = r.map(p => [p[0] + (f.u[0] + f.w[0]) * e, p[1] + (f.u[1] + f.w[1]) * e]), x = move(q, -0.35), m0 = i ? h * i : B.bot, end = i === o.n - 1, m1 = h * (i + 1) - (end ? 0 : g), mt = m1 - (end && o.top || 0);
        B.wall(q, m0, mt, o.m, { hh: H }); if (i) B.wall(x, m0, m0 + o.b, o.w, { kind: 2 }); B.wall(x, m1 - o.b, m1, o.w, { kind: 2 });
        if (end) { const y = move(q, 0.8); B.wall(x, m1, m1 + 0.3, o.w, { top: y, kind: 2 }); B.wall(y.slice().reverse(), m1 - o.b, m1 + 0.3, o.w, { kind: 2 }); B.lid(q, mt, 'gr', { plain: 1 }); if (!o.top) B.crown(move(q, 3), m1, o.m, { scr: 4 }); else B.block(B.box(B.fr(r, cen(q)), 0, 0, 8, 6), mt, m1 - 1.5, 3, 4, o.w); } else { B.lid(x, m1, o.w, { plain: 1 }); if (g) B.wall(move(q, 2.4), m1, m1 + g, 'gz', { kind: 2 }); }
        for (let k = 0; k < q.length; k++) { const a = q[k], d = q[(k + 1) % q.length], dx = d[0] - a[0], dz = d[1] - a[1], l = Math.hypot(dx, dz), P = t => [a[0] + dx * t, a[1] + dz * t], nr = [dz / l, -dx / l], w = o.p ? Math.round(l / K / o.p) : 0;
          for (let j = 0; j < w; j++) B.pier(P(j / w), nr, 0.8, 0.3, m0, m1, o.w); if (o.slot != null) B.pier(P(i + k & 1 ? 0.14 : 0.66), nr, 3.4, 0.45, m0 + (i ? o.b : 0), mt - o.b, o.m, o.slot); } } },
    // MIRA: white three-sided bays in bands of two storeys, each band's a step further round than those below, so they wind up the tower; a plain white room on the roof
    Bmira(B, r, H) { const T = H * 0.945, n = 19, L = [0]; r.forEach((a, k) => { const d = r[(k + 1) % r.length]; L.push(L[k] + Math.hypot(d[0] - a[0], d[1] - a[1])); }); const P = L[r.length], N = Math.round(P / K / 8.6), C = cen(r);
      const at = s => { s = (s % P + P) % P; let k = 0; while (k < r.length - 1 && L[k + 1] < s) k++; const a = r[k], d = r[(k + 1) % r.length], t = (s - L[k]) / (L[k + 1] - L[k]); return [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]; };
      for (let i = 0; i < n; i++) { const q = []; for (let j = 0; j < N; j++) { const s = (j + i * 0.17) * P / N, a = at(s), l = Math.hypot(a[0] - C[0], a[1] - C[1]), e = 1 - 2.1 * K / l; q.push([C[0] + (a[0] - C[0]) * e, C[1] + (a[1] - C[1]) * e], at(s + 0.5 * P / N)); }
        const m0 = i ? T * i / n : B.bot, m1 = T * (i + 1) / n; B.wall(q, m0, m1 - 2.4, 'av', { hh: H }); B.wall(q, m1 - 2.4, m1, 'ws', { kind: 2 }); B.lid(q, m1, 'ws', { plain: 1 }); }
      const d = round(move(r, 6), 6, 3); B.wall(d, T, H, 'ws', { kind: 2 }); B.lid(d, H, 'ws', { plain: 1 }); },
    // [B end]
    // [C shapes]
    // a tower in tiers with what stands on its walls (650, 601 and 580 California, 505 Montgomery, the Hilton, the Omni ...). Places on the outline are [metres east, metres north] of its middle;
    // heights along it are shares of H. o.t: the tiers from the lowest: [its top, metres out from the outline (under 0: in), material, metres it leans in by its top, 1: no windows];
    // o.cut: [east, north, metres]: the corner there cut back; o.p: what stands on the wall nearest a place: [east, north, width, metres out, teeth (0 a flat pier, over 0 so many points,
    // under 0 so many round bays), from, to, material, 1: a flat one with windows]; o.u: [to a bay of 7 m, width, out, paint, from, to, metres out from the outline it stands]: uprights along every wall;
    // o.g: [to a wall, from, to, out]: white figures standing before it; o.z: [the point's height in metres, its radius]: a spire; o.f: a waffle's floor in metres; the rest: crown's own
    Ctier(B, r, H, o) { if (o.hull) r = hull(r); const C0 = cen(r), pt = v => [C0[0] + v[0] * K, C0[1] - v[1] * K], dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (o.cut) { const p = pt(o.cut); let i = 0; r.forEach((q, k) => { if (dist(q, p) < dist(r[i], p)) i = k; }); const q = r[i], to = v => { const l = dist(v, q), e = Math.min(o.cut[2] * K, l * 0.45) / l; return [q[0] + (v[0] - q[0]) * e, q[1] + (v[1] - q[1]) * e]; }; r = r.slice(); r.splice(i, 1, to(r[(i + r.length - 1) % r.length]), to(r[(i + 1) % r.length])); }
      const each = (a, f) => a.forEach((p, k) => { const c = a[(k + 1) % a.length], l = dist(p, c); if (l > 1e-6) f(p, c, l, [(c[0] - p[0]) / l, (c[1] - p[1]) / l], [(c[1] - p[1]) / l, -(c[0] - p[0]) / l]); });
      let m = B.bot, top = r, mat; for (const [h, d, mt, lean, bare] of o.t) { const a = d ? move(r, -d) : r, e = H * h; top = lean ? move(a, lean) : a; mat = mt;
        if (MAT[mt][3] === 4 && !bare) { const q = M(mt), s = ST / 2 / (e / Math.round(e / o.f)); let u = 0;   // (a waffle: whole bays to a wall, whole floors to its height, whatever the real floor is)
          each(a, (p, c, l, w, nr) => { const n = Math.max(1, Math.round(l / K / BAY)), v = (x, z, y, b) => vert(x, B.Y(y), z, nr[0], 0, nr[1], g, q, b, y * s * sc, 1, H * s * sc), i0 = v(p[0], p[1], m, u), i1 = v(c[0], c[1], m, u + n), i2 = v(c[0], c[1], e, u + n), i3 = v(p[0], p[1], e, u); idx.push(i0, i2, i1, i0, i3, i2); u += n; }); }
        else B.wall(a, m, e, mt, { top, kind: bare ? 2 : 1, hh: H }); if (h < 1) B.lid(top, e, mt, { plain: 1 }); m = e; }
      B.crown(top, H, mat, o);
      for (const [x, n, w, out, teeth, h0, h1, mt, win] of o.p || []) { const p = pt([x, n]); let best = null; each(r, (a, c, l, u, nr) => { const s = Math.max(0, Math.min(l, (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1])), q = [a[0] + u[0] * s, a[1] + u[1] * s], d = dist(q, p); if (!best || d < best.d) best = { d, q, u, nr }; });
        const at = (s, z) => [best.q[0] + (best.u[0] * s + best.nr[0] * z) * K, best.q[1] + (best.u[1] * s + best.nr[1] * z) * K], N = Math.abs(teeth), ring = [at(-w / 2, -0.4)], step = teeth > 0 ? [[0, 0], [0.5, 1]] : teeth < 0 ? [[0.03, 0], [0.2, 0.78], [0.38, 1], [0.62, 1], [0.8, 0.78], [0.97, 0]] : [[0, 1], [1, 1]];
        for (let i = 0; i < Math.max(1, N); i++) for (const [s, z] of step) ring.push(at((i + s) * w / Math.max(1, N) - w / 2, z * out)); if (teeth > 0) ring.push(at(w / 2, 0)); ring.push(at(w / 2, -0.4)); const rg = fix(ring);
        B.wall(rg, h0 ? H * h0 : B.bot, H * h1, mt, { kind: teeth || win ? 1 : 2, hh: H }); B.lid(rg, H * h1, mt, { plain: 1 }); }
      if (o.u) { const [n, w, out, paint, h0, h1, d] = o.u; each(d ? move(r, -d) : r, (a, c, l, u, nr) => { const N = Math.max(1, Math.round(l / BW)) * n; for (let i = 0; i < N; i++) B.pier([a[0] + (c[0] - a[0]) * i / N, a[1] + (c[1] - a[1]) * i / N], nr, w, out, h0 ? H * h0 : B.bot, H * h1, 'wh', paint); }); }
      if (o.g) { const [n, h0, h1, d] = o.g; each(move(r, -d), (a, c, l) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 0.6 + 0.2, q = B.ngon([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], 1.3, 5); B.skirt(q, H * h0, H * h1, 22, 'wh', scl(q, 0.35)); } }); }
      if (o.z) { const c = cen(top); B.wall(B.ngon(c, o.z[1], 6), H, o.z[0], 'gk', { s: 0.08, kind: 2 }); } },
    // [C end]
    // [D shapes]
    // a tower in tiers, o.st: [[up to this share of H, drawn in by m, its corners notched by m, material], ...] from the lowest; o.eave: a dark roof standing out over each tier; o.pole: a flagpole, m
    Dtier(B, r, H, o) { let m = B.bot; o.st.forEach(([h, d, n, mat], i) => { const p = inset(r, d * K), q = []; p.forEach((v, k) => { const a = p[(k + p.length - 1) % p.length], c = p[(k + 1) % p.length], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lc = Math.hypot(c[0] - v[0], c[1] - v[1]), e = n * K; if (!n || la < 3 * e || lc < 3 * e) { q.push(v); return; }
        const A = [(a[0] - v[0]) * e / la, (a[1] - v[1]) * e / la], C = [(c[0] - v[0]) * e / lc, (c[1] - v[1]) * e / lc]; q.push([v[0] + A[0], v[1] + A[1]], [v[0] + A[0] + C[0], v[1] + A[1] + C[1]], [v[0] + C[0], v[1] + C[1]]); });
      const t = H * h, over = move(q, -1.3); if (i + 1 < o.st.length) B.ext(q, m, t, mat); else { B.wall(q, m, t, mat); if (o.eave) B.ext(inset(q, 5 * K), t, t + 3.4, mat, { r: 'rf' }); else B.crown(q, t, mat); } if (o.eave && i > 0) { B.wall(over, t - 0.6, t + 0.9, o.eave, { kind: 2 }); B.lid(over, t + 0.9, o.eave, { plain: 1 }); } m = t; });
      if (o.pole) B.block(B.ngon(cen(r), 0.45, 5), H, H + o.pole, 22, 22, 'wh'); },
    // a glass shaft with creased corners: each cut o.c[0] m at the foot and o.c[1] at the top, every other one the other way about (o.same: all alike); o.foot: [m, material]: a block it stands on; o.in: m it leans in by
    Dcrease(B, r, H, o) { r = plain(hull(r), 25); let m = B.bot; if (o.foot) { B.ext(r, m, o.foot[0], o.foot[1]); m = o.foot[0]; r = inset(r, 1.2 * K); } const cut = (q, up) => q.flatMap((p, k) => [k + q.length - 1, k + 1].map(j => { const a = q[j % q.length], l = Math.hypot(a[0] - p[0], a[1] - p[1]), d = o.c[(k & 1 && !o.same) ? 1 - up : up] * K / l; return [p[0] + (a[0] - p[0]) * d, p[1] + (a[1] - p[1]) * d]; }));
      const t = cut(inset(r, (o.in || 0) * K), 1); B.wall(cut(r, 0), m, H, o.m, { top: t }); B.crown(t, H, o.m, { bare: 1 }); },
    // a plain shaft and what marks it. o.foot: [m, material]: a block round its foot; o.faces: [[east, north, material], ...]: the sides that look that way in another wall; o.edge: piers up its corners;
    // o.wings: [share of H, m out]: lower wings at the ends of its long sides; o.slab: a flat roof that stands out by m; o.frame: an open frame of m round a sunk roof; o.drum: [lon, lat, radius]: a round corner of dark glass with pale belts, and a ring for its crown
    Dmark(B, r, H, o) { const c = cen(r), f = B.fr(r, c), top = o.frame ? H - o.frame : H; B.wall(r, B.bot, top, o.m); if (o.slab || o.frame) B.lid(r, top, 'rf'); else B.crown(r, top, o.m, o); if (o.foot) B.ext(move(r, -1), B.bot, o.foot[0], o.foot[1]);
      for (const [e, n, mat] of o.faces || []) r.forEach((a, k) => { const d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), u = [(d[0] - a[0]) / l, (d[1] - a[1]) / l]; if (l < 5 * K || (u[1] * e + u[0] * n) / Math.hypot(e, n) < 0.9) return; B.ext(B.box({ m: [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], u, w: [-u[1], u[0]] }, 0, 0.8, l / K / 2 - 0.8, 1.2), B.bot, H + 3.4, mat, { r: mat }); });
      if (o.edge) B.corners(r, 2.4, 0.7, B.bot, H + 2.6, o.edge, 22);
      if (o.wings) { let hc = 0; for (const p of r) hc = Math.max(hc, Math.abs((p[0] - c[0]) * f.w[0] + (p[1] - c[1]) * f.w[1]) / K); for (const e of [-1, 1]) B.ext(B.box(f, e * (f.l / 2 - 5), 0, 5 + o.wings[1], hc + o.wings[1]), B.bot, H * o.wings[0], o.m); }
      if (o.slab) { const e = move(r, -o.slab); B.wall(e, H + 1.5, H + 3.2, o.m, { kind: 2 }); B.lid(e, H + 3.2, o.m, { plain: 1 }); B.wall(r, H, H + 1.5, o.m, { kind: 2 }); }
      if (o.frame) { const s = B.box(f, 0, 0, f.l * 0.3, f.l * 0.2); B.block(s, top, top + 3.4, 3, 4, o.m); for (const [a, h] of [[0, 0.8], [o.frame * 0.45, 0.7], [o.frame - 0.8, 0.8]]) { const e = move(r, -0.7); B.wall(e, top + a, top + a + h, o.m, { kind: 2 }); B.wall(e.slice().reverse(), top + a, top + a + h, o.m, { kind: 2 }); }
        r.forEach((a, k) => { const d = r[(k + 1) % r.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]), n = Math.round(l / K / 5); for (let i = 0; i < n; i++) B.pier([a[0] + (d[0] - a[0]) * i / n, a[1] + (d[1] - a[1]) * i / n], [(d[1] - a[1]) / l, -(d[0] - a[0]) / l], 0.7, 0.6, top, H, o.m); }); }
      if (o.drum) { const p = Geom.proj(o.drum), R = o.drum[2], w = B.ngon(p, R, 16), h = B.ngon(p, R + 1.8, 16); B.ext(w, B.bot, H + 7, 'gz', { r: 'gy' }); for (let m = 9; m < H + 5; m += 6) B.wall(B.ngon(p, R + 0.35, 16), m, m + 3, o.m, { kind: 2 }); B.wall(h, H + 4.4, H + 6.2, o.m, { kind: 2 }); B.lid(h, H + 6.2, o.m, { plain: 1 }); } },
    // [D end]
    // [E shapes]
    // a building in blocks and folded walls. o.t: its tiers from the lowest, [share of H it rises to, metres drawn in, [[compass degrees, metres], ...]: cut off square that far from the middle on
    // that side, material]; o.p: [width, how far out, n]: every wall folded into bays of about that width, flat-faced (n 0) or bowed in n pieces; o.e: a blank pier this wide at each end of a wall;
    // o.f: [metres between, width, how far out, paint or material]: uprights; o.b: [metres between, height, material]: belts; on the roof o.g: [width, rise]: a row of pointed gables; o.cap: [metres drawn in, rise, material, paint of the
    // finial]; o.eave: a thin slab standing out this far; o.q: [[compass degrees], half its width, share of H, material]: a glass bay up the corner on that side
    Etier(B, r, H, o) { const C = cen(r), way = d => [Math.sin(d * Math.PI / 180), -Math.cos(d * Math.PI / 180)], dot = (q, n) => ((q[0] - C[0]) * n[0] + (q[1] - C[1]) * n[1]) / K;
      const cut = (q, [deg, m]) => { const n = way(deg), out = []; q.forEach((a, i) => { const c = q[(i + 1) % q.length], x = dot(a, n) - m, y = dot(c, n) - m; if (x <= 0) out.push(a); if (x * y < 0) { const t = x / (x - y); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } }); return out; };
      const side = (q, k) => { const a = q[k], c = q[(k + 1) % q.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-9, u = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], n = [u[1], -u[0]]; return { l: l / K, n, at: (s, d) => [a[0] + (u[0] * s + n[0] * d) * K, a[1] + (u[1] * s + n[1] * d) * K] }; };
      const [w, d, n] = o.p || [0, 0, 0];
      // the walls of one tier: its folded ring, each piece's stretch of windows (whole ones to a bay) or none, and the faces
      const walls = (q, m0, m1, mat) => { const P = [], push = (p, u, kind) => P.push([p, u * BW, kind]);
        for (let k = 0; k < q.length; k++) { const S = side(q, k), e = o.e && S.l > 3 * o.e ? o.e : 0, L = S.l - 2 * e; if (S.l < 0.2) continue; if (e) push(S.at(0, 0.8), 0, 2), push(S.at(e, 0.8), 0, 2);
          if (!w || L < w * 0.8) push(S.at(e, 0), S.l < 3 ? 0 : Math.max(1, Math.round(L / 3.575)) / 2, S.l < 3 ? 2 : 1);
          else { const b = Math.round(L / w), z = L / b, uu = Math.max(1, Math.round(z / 3.6)) / 2; for (let j = 0; j < b; j++) if (n) for (let i = 0; i < n; i++) push(S.at(e + (j + i / n) * z, d * Math.sin(i / n * Math.PI)), uu / n, 1); else { push(S.at(e + j * z, 0), uu * 0.14, 1); push(S.at(e + (j + 0.22) * z, d), uu * 0.72, 1); push(S.at(e + (j + 0.78) * z, d), uu * 0.14, 1); } }
          if (e) push(S.at(S.l - e, 0), 0, 2), push(S.at(S.l - e, 0.8), 0, 2); push(S.at(S.l, e ? 0.8 : 0), 0, 2); }
        let u = u0; P.forEach(([a, l, kind], i) => { const c = P[(i + 1) % P.length][0], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L > 1e-6) B.face([[a[0], Y(m0), a[1]], [c[0], Y(m0), c[1]], [c[0], Y(m1), c[1]], [a[0], Y(m1), a[1]]], [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L], kind > 1 && o.e ? o.m : mat, kind, m1 * sc, [u, u + l, u + l, u]); u += l; });
        B.lid(P.map(v => v[0]).filter((p, i, A) => Math.hypot(p[0] - A[(i + 1) % A.length][0], p[1] - A[(i + 1) % A.length][1]) > 1e-6), m1, o.r || 'rf', { plain: 1 });
        if (o.f) for (let k = 0; k < q.length; k++) { const S = side(q, k), b = Math.round(S.l / o.f[0]); for (let i = 0; i <= b && b; i++) B.pier(S.at(S.l * i / b, 0), S.n, o.f[1], o.f[2], m0, m1 + 0.6, o.f[3] >= 0 ? mat : o.f[3], o.f[3] >= 0 ? o.f[3] : null); } };
      const belts = (q, m0, m1) => { const b = Math.round((m1 - m0) / o.b[0]), v = move(q, -0.35); for (let i = 1; i <= b; i++) { const y = m0 + (m1 - m0) * i / b; B.wall(v, y - o.b[1], y, o.b[2], { kind: 2 }); } };
      let m = B.bot, q = r; for (const [s, i, c, mat] of o.t || [[1, 0]]) { q = i ? inset(r, i * K) : r; for (const x of c || []) q = cut(q, x); walls(q, m, H * s, mat || o.m); if (o.b) belts(q, Math.max(m, 7), H * s); m = H * s; }
      if (o.q) { const nn = way(o.q[0]); let p = r[0]; for (const v of r) if (dot(v, nn) > dot(p, nn)) p = v; const S = side(r, r.indexOf(p)), h = o.q[1], f = { m: p, u: [-S.n[1], S.n[0]], w: [-S.n[0], -S.n[1]] }; B.ext(B.box(f, h - 1, h - 1, h, h), B.bot, H * o.q[2], o.q[3]); }
      if (o.g) for (let k = 0; k < q.length; k++) { const S = side(q, k), b = Math.floor(S.l / o.g[0]), z = S.l / b, h = m + o.g[1]; for (let j = 0; j < b; j++) { const G = (s, v, y) => { const p = S.at((j + s) * z, v); return [p[0], Y(y), p[1]]; }, N = S.n; B.face([G(0, 0.3, m), G(1, 0.3, m), G(0.5, 0.3, h)], [N[0], 0, N[1]], o.m, 2, 0); B.face([G(0, -1.2, m), G(1, -1.2, m), G(0.5, -1.2, h)], [-N[0], 0, -N[1]], o.m, 2, 0); for (const s of [0, 1]) B.face([G(s, 0.3, m), G(0.5, 0.3, h), G(0.5, -1.2, h), G(s, -1.2, m)], [0, 1, 0], o.m, 2, 0); } }
      if (o.eave) { const e = plain(q, 40), v = move(e, -o.eave); B.wall(v, m + 2.8, m + 3.6, o.m, { kind: 2 }); B.lid(v, m + 3.6, o.r || 'rf'); B.wall(move(e, 1.5), m, m + 2.8, o.m, { kind: 2 }); }
      else if (o.cap) { const v = inset(q, o.cap[0] * K), c = cen(v); B.wall(v, m, m + o.cap[1], o.cap[2], { s: 0.06, kind: 2 }); if (o.cap[3]) B.block(B.ngon(c, 1.3, 6), m + o.cap[1] - 0.5, m + o.cap[1] + 4, o.cap[3], o.cap[3], o.m); }
      else B.crown(inset(q, 0.6 * K), m, o.m, { r: o.r, bare: o.bare }); },
    // a plain block of many corners with a low parapet, and a glass dome standing on its roof at o.at, o.R across half of it, o.up high (San Francisco Centre: the Emporium's old dome)
    Edome(B, r, H, o) { const p = Geom.proj(o.at), q = move(r, 1.2), g = t => B.ngon(p, Math.cos(t) * o.R, 20), h = t => H + 4 + Math.sin(t) * o.up; B.wall(r, B.bot, H, o.m); B.wall(r, H, H + 1.8, o.m, { kind: 2 }); B.wall(r, H + 1.8, H + 2.1, o.m, { top: q, kind: 2 }); B.wall(q.slice().reverse(), H, H + 2.1, o.m, { kind: 2 }); B.lid(q, H, o.r, { plain: 1 });
      const f = B.fr(r, p); for (const [a, c, l] of [[-46, 16, 9], [44, 30, 11], [30, 62, 7], [-20, 48, 8]]) B.block(B.box(f, a, c, l, 6), H, H + 4, 3, 4, o.m);
      B.block(B.ngon(p, o.R + 1.2, 20), H, H + 4, 15, 15, o.m); for (let i = 0; i < 4; i++) { const a = i * 0.36, c = a + 0.36; B.wall(g(a), h(a), h(c), o.g, { top: g(c), kind: 2 }); B.skirt(scl(g(a), 1.015), h(a) - 0.2, h(a) + 0.4, 22, o.g); if (i === 3) B.lid(g(c), h(c), 'wh', { plain: 1 }); } },
    // [E end]
    // [F shapes]
    // Fifteen Fifty and NEMA: a tower whose one narrow side (the one furthest south, o.n -1 north) is folded in o.d metres, o.w metres of each long wall beside it going with it, glass of its own (o.e);
    // the walls on either side of the fold run up to points over the roof (o.up: metres, spent o.f metres along the wall; o.c: the second point's share of that). o.g: a lattice over the walls but the fold: [metres along, metres up, a bar's width, material]; o.bk: the walls' backs over the roof
    Ffold(B, r, H, o) { const n0 = r.length, D = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) / K, to = (p, q, m) => { const l = D(p, q); return [p[0] + (q[0] - p[0]) * m / l, p[1] + (q[1] - p[1]) * m / l]; }; let k0 = 0, best = -Infinity;
      for (let k = 0; k < n0; k++) { const a = r[k], c = r[(k + 1) % n0], z = (a[1] + c[1]) / 2 * o.n; if (D(a, c) < 16 && z > best) { best = z; k0 = k; } }
      const a = to(r[k0], r[(k0 + n0 - 1) % n0], o.w), c = to(r[(k0 + 1) % n0], r[(k0 + 2) % n0], o.w), l = D(a, c), md = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], v = [md[0] - (c[1] - a[1]) / l * o.d, md[1] + (c[0] - a[0]) / l * o.d];
      const q = [a, v, c]; for (let i = 2; i < n0; i++) q.push(r[(k0 + i) % n0]);
      const R = H - o.up, up = p => R + 1.5 + (o.up - 1.5) * Math.max(0, 1 - D(p, a) / o.f, o.c * (1 - D(p, c) / o.f)), n = q.length; let acc = u0;
      for (let k = 0; k < n; k++) { const s = q[k], e = q[(k + 1) % n], L = D(s, e); if (L < 0.3) continue; const fold = k < 2, m = fold ? o.e : o.m, U = Math.max(1, Math.round(L * K / BW)) * BW, x = acc, h0 = fold ? R + 1.5 : up(s), h1 = fold ? R + 1.5 : up(e), out = [e[1] - s[1], 0, s[0] - e[0]]; acc += U;
        face([[s[0], Y(B.bot), s[1]], [e[0], Y(B.bot), e[1]], [e[0], Y(h1), e[1]], [s[0], Y(h0), s[1]]], out, m, 1, Math.max(h0, h1) * sc, [x, x + U, x + U, x]);
        face([[s[0], Y(R), s[1]], [e[0], Y(R), e[1]], [e[0], Y(h1), e[1]], [s[0], Y(h0), s[1]]], [-out[0], 0, -out[2]], o.bk, 2, 0);
        if (!o.g || fold) continue; const [ga, gu, gw, gm] = o.g, nr = [out[0] / L / K, 0, out[2] / L / K], P = (t, m) => [s[0] + (e[0] - s[0]) * t, Y(m), s[1] + (e[1] - s[1]) * t], nv = Math.max(1, Math.round(L / ga));
        for (let i = 0; i <= nv; i++) B.beam(P(i / nv, 5), P(i / nv, h0 + (h1 - h0) * i / nv), gw, nr, gm); for (let m = 6; m < R; m += gu) B.beam(P(0, m), P(1, m), gw, nr, gm); B.beam(P(0, h0), P(1, h1), gw, nr, gm); }
      B.lid(q, R, 'gy', { plain: 1 }); const g = B.fr(q, cen(q)); B.block(B.box(g, 0, 0, g.l * 0.22, 5), R, R + 3.5, 3, 4, o.m); },
    // 1455 Market: ribbons of windows on the long sides, the cut corners (sides under o.l metres) and a deep band under the roof blank
    Fcut(B, r, H, o) { const T = H * 0.92, n = r.length; for (let k = 0; k < n; k++) { const a = r[k], c = r[(k + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]), nr = [(c[1] - a[1]) / l, 0, (a[0] - c[0]) / l], L = Math.max(1, Math.round(l / BW)) * BW;
        face([[a[0], Y(B.bot), a[1]], [c[0], Y(B.bot), c[1]], [c[0], Y(T), c[1]], [a[0], Y(T), a[1]]], nr, o.m, l / K < o.l ? 2 : 1, H * sc, [u0, u0 + L, u0 + L, u0]); }
      B.wall(r, T, H, o.m, { kind: 2 }); B.crown(r, H, o.m, { r: 'cp' }); },
    // glass behind stone: piers o.p wide about every o.w metres (the federal building), or a pale edge to every floor, o.b metres of height each (30 Otis); o.lo: it stands on a lower block this high
    Fbars(B, r, H, o) { const lo = o.lo || B.bot; B.wall(r, lo, H, o.m, { hh: H }); const top = H - (o.t || 0);
      if (o.b) for (let m = lo + o.b; m < top - 1; m += o.b) B.wall(move(r, -0.35), m, m + o.b * 0.3, o.e, { kind: 2 });
      if (o.w) for (let k = 0; k < r.length; k++) { const a = r[k], c = r[(k + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / K / o.w)); for (let i = 0; i <= n; i++) B.pier([a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n], [(c[1] - a[1]) / l, (a[0] - c[0]) / l], o.p, 0.6, lo, top, o.e); }
      if (o.t) B.wall(move(r, -0.6), top, H, o.e, { kind: 2 }); B.crown(o.t ? move(r, -0.6) : r, H, o.e); },
    // [F end]
    // [G shapes]
    // The Summit: bands of window either side of a blank shaft in the middle of its south side, the shaft over the roof with its shoulders cut and dark slots up it, and a pale roof slab standing out past the walls
    Gsum(B, r, H) { r = hull(r); const R = H * 0.93, m = 'Gsm', w = 'Gsv'; B.wall(r, B.bot, R - 5, w); B.wall(r, R - 5, R - 2.6, w, { top: move(r, -1.6), kind: 2 }); const e = move(r, -1.6); B.wall(e, R - 2.6, R, 'ps', { kind: 2 }); B.lid(e, R, 'rf', { plain: 1 });
      const q = plain(r, 1e9); let k = 0, z = -Infinity; for (let i = 0; i < 4; i++) { const v = q[i][1] + q[(i + 1) % 4][1]; if (v > z) { z = v; k = i; } }
      const f = B.fr([q[k], q[(k + 1) % 4]]), s = B.box(f, 0, 5, 5.6, 7), t = B.box(f, 0, 5, 4, 5.4), out = [-f.w[0], -f.w[1]]; B.wall(s, B.bot, H - 2.4, m, { kind: 2 }); B.wall(s, H - 2.4, H, m, { top: t, kind: 2 }); B.lid(t, H, m, { plain: 1 });
      for (const [a, c] of [[0.05, 0.2], [0.23, 0.55], [0.58, 0.9], [0.93, 0.965]]) B.pier(B.at(f, 0, -2), out, 2.8, 0.25, H * a, H * c, m, 4); },
    // Bellaire Tower: the block with its four corners stopping short, thin flutes up its walls that run a little over the parapet, and a small fluted turret
    Gdec(B, r, H) { const q = plain(r, 1e9), S = H * 0.77, P = H * 0.925, m = 'Gcr', c = 3.4 * K, x = []; B.ext(q, B.bot, S, m, { r: m });
      q.forEach((p, k) => { const a = q[(k + 3) % 4], d = q[(k + 1) % 4], la = Math.hypot(a[0] - p[0], a[1] - p[1]), ld = Math.hypot(d[0] - p[0], d[1] - p[1]), u = [(a[0] - p[0]) / la * c, (a[1] - p[1]) / la * c], v = [(d[0] - p[0]) / ld * c, (d[1] - p[1]) / ld * c]; x.push([p[0] + u[0], p[1] + u[1]], [p[0] + u[0] + v[0], p[1] + u[1] + v[1]], [p[0] + v[0], p[1] + v[1]]); });
      B.ext(x, S, P, m); const f = B.fr(q, cen(q)), tur = B.box(f, 0, 0, 5.4, 3.8); B.ext(tur, P, H - 0.8, m); B.corners(tur, 1.3, 0.4, P, H + 0.6, m);
      // (a flute between one window and the next: up the block's own walls, then up the taller part's, whose windows are counted along its shorter sides)
      for (let k = 0; k < 4; k++) { const a = q[k], d = q[(k + 1) % 4], l = Math.hypot(d[0] - a[0], d[1] - a[1]), nr = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l]; for (const [e, m0, m1, i0] of [[0, H * 0.05, S, 1], [c, S, P + 1, 0]]) { const n = Math.max(1, Math.round((l - 2 * e) / BW)); for (let i = i0; i <= n - i0; i++) { const t = (e + (l - 2 * e) * (i0 ? i / n : 0.04 + 0.92 * i / n)) / l; B.pier([a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t], nr, 1, 0.45, m0, m1 + (i > 0 && i < n && !i0 ? 0.9 : 0), m); } } } },
    // the towers of Mission Rock, floors in groups that stand out or in. o.t: from the lowest, [up to this share of H, its north, east, south and west sides out by so many metres (in: under 0), and for a
    // broken east side the metres each of its bays stands out from the outline, from the south]; o.open: an open frame this high round the roof
    Gter(B, r, H, o) { const q = plain(hull(r), 1e9), E = q.map((a, k) => { const d = q[(k + 1) % 4], l = Math.hypot(d[0] - a[0], d[1] - a[1]), n = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l]; return { n, s: Math.abs(n[0]) > Math.abs(n[1]) ? (n[0] > 0 ? 1 : 3) : n[1] < 0 ? 0 : 2 }; });
      const mix = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], T = H - (o.open || 0); let m = B.bot, g;
      o.t.forEach(([h, d, jag], i) => { g = q.map((p, k) => { const a = E[(k + 3) % 4], c = E[k], x = d[a.s] * K, y = d[c.s] * K, D = a.n[0] * c.n[1] - a.n[1] * c.n[0]; return [p[0] + (x * c.n[1] - y * a.n[1]) / D, p[1] + (y * a.n[0] - x * c.n[0]) / D]; });
        if (jag) { const k = E.findIndex(e => e.s === 1), a = g[k], c = g[(k + 1) % 4], sw = g[(k + 3) % 4], nw = g[(k + 2) % 4], n = jag.length, b = [], fl = a[1] < c[1];   // (fl: the side runs from the north)
          for (let j = 0; j < n; j++) { const e = mix(a, c, (j + 0.5) / n), w = mix(sw, nw, (j + 0.5) / n), l = Math.hypot(e[0] - w[0], e[1] - w[1]), s = 1 + jag[fl ? n - 1 - j : j] * K / l; for (const t of [j / n, (j + 1) / n]) { const p = mix(sw, nw, t); b.push([p[0] + (e[0] - w[0]) * s, p[1] + (e[1] - w[1]) * s]); } }
          g = b.concat([nw, sw]); }
        const top = i + 1 < o.t.length ? H * h : T; if (i + 1 < o.t.length || o.open) B.ext(g, m, top, o.m, { r: o.r }); else { B.wall(g, m, top, o.m); B.crown(g, top, o.m, o); } m = top; });
      if (o.open) { const p = move(g, 0.8), n = move(g, 2); for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), w = Math.max(1, Math.round(l / K / 6)); for (let i = 0; i < w; i++) B.pier(mix(a, c, i / w), [(c[1] - a[1]) / l, -(c[0] - a[0]) / l], 1.1, 0.4, T, H - 1, o.m); }
        B.wall(p, H - 1.4, H, o.m, { kind: 2 }); B.wall(p, H, H + 0.3, o.m, { top: n, kind: 2 }); B.wall(n.slice().reverse(), H - 1.4, H + 0.3, o.m, { kind: 2 }); B.block(B.box(B.fr(g, cen(g)), 0, 0, 7, 4), T, T + 2.6, 3, 4, o.m); } },
    // [G end]
  };

  // ---- the table: [name, the outline or outlines that take the shape, the shape (a skin's options, or [a shape of F, options], or 0: not
  // drawn), and what else goes with it: [[outline or outlines, shape], ...], and (one entry has it) a question: the entry counts only where the answer is yes] ----
  const T101 = [-122.39798, 37.79289], T201 = [-122.392046, 37.791294];
  const TABLE = [
    ['181 Fremont', [-122.395376, 37.789748, 244, 6, 1288], ['f181']],
    ...(FIX ? [['the Maritime Museum, Aquatic Park', [-122.423608, 37.806444, 10, 10, 1225], { m: 'mu' }]] : []),
    ['Millennium Tower', [-122.396171, 37.790395, 197, 8, 1498], ['mill', { m: 'ml' }], [[[-122.395836, 37.790687, 44, 6, 2760], { m: 'ml' }]]],
    ['One Rincon Hill', [[-122.392171, 37.785773, 195, 10, 607], [-122.392023, 37.786420, 165, 7, 605]], ['slant', { m: 'gd', d: 0.09 }]],
    ['One Embarcadero Center', [[-122.399410, 37.794514, 173, 8, 671], [-122.399370, 37.794595, 134, 4, 363], [-122.399893, 37.794577, 112, 4, 232], [-122.399262, 37.794460, 134, 4, 453], [-122.399773, 37.794343, 112, 4, 204]], { m: FIX ? 'ec' : 'cc' }],
    ['Two Embarcadero Center', [[-122.398256, 37.795026, 130, 6, 952], [-122.398705, 37.794860, 93, 6, 740], [-122.398160, 37.795143, 93, 6, 808]], { m: FIX ? 'ec' : 'cc' }],
    ['Three Embarcadero Center', [[-122.397097, 37.795057, 93, 7, 997], [-122.397739, 37.795192, 93, 6, 697], [-122.397091, 37.795179, 130, 6, 903]], { m: FIX ? 'ec' : 'cc' }],
    ['Four Embarcadero Center', [[-122.395961, 37.795336, 144, 6, 713], [-122.396387, 37.795363, 134, 4, 416], [-122.396194, 37.795165, 128, 4, 410], [-122.396216, 37.795444, 128, 4, 314], [-122.395927, 37.795260, 134, 4, 393]], { m: FIX ? 'ec' : 'cc', H: 174 }],   // (the data: 144 m; in life 571 ft)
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
    ['Marriott Marquis', [-122.404256, 37.785329, 137, 16, 3144], ['marriott'], LM4_OLD ? [] : [[[[-122.404711, 37.785414, 19, 8, 1969], [-122.404353, 37.784974, 19, 8, 1694], [-122.403756, 37.785140, 19, 6, 788]], { m: 'mp' }]]],   // (and the lower blocks round its foot, in its stone)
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
    ['what stands on the park over the Transit Center (js/map3d/sfpark.js has its own)', [[-122.398620, 37.787736, 13, 4, 84], [-122.398171, 37.788105, 16, 7, 647], [-122.397540, 37.788590, 13, 7, 165], [-122.397012, 37.789007, 13, 4, 78], [-122.396944, 37.789057, 13, 4, 240]], 0, [], park],
    ['One Maritime Plaza', [-122.399279, 37.795763, 121, 4, 2098], ['xbrace'], [[[-122.399273, 37.795722, 121, 4, 558], 0]]],
    ['388 Market', [-122.398228, 37.792214, 118, 9, 1336], { m: 'rg' }],
    ['One Bush Plaza', [-122.400103, 37.790993, 99, 12, 1729], { m: 'ob' }],
    ['555 Mission', [-122.398574, 37.788536, 148, 8, 2004], { m: 'gp' }],
    ['Hilton Union Square', [-122.410949, 37.785315, 150, 4, 875], { m: 'cc' }, [[[[-122.411063, 37.785859, 106, 7, 1666], [-122.410642, 37.785630, 31, 6, 2859]], { m: 'cp' }]]],
    ['Westin St. Francis', [-122.408659, 37.788060, 60, 24, 3304], { m: 'st' }, [[[-122.409341, 37.787786, 120, 10, 1700], { m: 'dk' }]]],
    ['Flood Building', [-122.407398, 37.785050, 49, 9, 3180], { m: 'st' }],
    ['Palace Hotel', [-122.402046, 37.788293, 37, 8, 4452], { m: 'tn' }],
    ['Old Mint', [-122.407245, 37.782719, 16, 24, 3207], { m: 'st' }],
    ['Federal Building (7th and Mission)', [-122.412654, 37.779193, 58, 7, 3011], LM5_OLD ? { m: 'sv', H: 71 } : ['sfb', { H: 87.8 }], LM5_OLD ? [] : [[[-122.412307, 37.779068, 16, 4, 2636], ['sfbAnnex', { H: 18.5 }]], [[-122.411892, 37.779355, 3, 6, 2201], ['sfbPlaza', { H: 9 }]]]],   // (the data: 58 m; in life 18 storeys, 234 ft to its roof, 288 to the top of the steel over it, by the scan)
    ['Market Square (1355 Market)', [[-122.416824, 37.776530, 45, 6, 7446], [-122.416921, 37.776534, 45, 4, 624]], { m: 'ad' }],
    ['Fox Plaza', [-122.417716, 37.777311, 126, 12, 1753], { m: 'fx', H: 117 }],   // (the data: 126 m; in life 384 ft)
    ['100 Van Ness', [-122.419188, 37.776696, 122, 4, 1351], { m: 'gb' }],
    ['War Memorial Opera House and Veterans Building', [[-122.420688, 37.778605, 44, 20, 5947], [-122.420898, 37.779562, 28, 16, 4406]], { m: 'st' }],
    ['Davies Symphony Hall', [-122.420489, 37.777666, 27, 10, 2838], { m: 'cp' }],
    ['Asian Art Museum and the Main Library', [[-122.416233, 37.780249, 46, 10, 4915], [-122.416046, 37.779095, 46, 4, 6081], [-122.415960, 37.779072, 46, 4, 313]], { m: 'st', cap: 'mg' }],
    ['Bill Graham Civic Auditorium', [-122.417097, 37.778079, 37, 30, 9385], { m: 'st' }],
    ['Moscone West', [-122.404029, 37.783114, 50, 22, 16985], { m: 'mg' }],
    ['Metreon', [-122.403552, 37.784502, 50, 15, 9735], { m: 'sv' }],
    ['Rincon Center towers', [[-122.392455, 37.791716, 93, 9, 883], [-122.392131, 37.791967, 93, 9, 803]], { m: 'mm' }],
    ['Hills Plaza', [[-122.390109, 37.790072, 16, 28, 7158], [-122.389921, 37.790135, 19, 4, 336], [-122.390126, 37.789735, 19, 12, 1014], [-122.390126, 37.789735, 22, 4, 577]], { m: 'bk' }, [[[-122.390563, 37.790076, 48, 4, 841], ['pyr', { m: 'bk', r: 'cu', up: 14 }]]]],
    // the tall buildings matched by hand, by a description of each from pictures (the batches)
    // [A rows]
    ['575 Market', [-122.400438, 37.789591, 175, 4, 1318], ['Ashaft', { m: 'Agw', t: 0.97 }]],
    ['One Front (444 Market)', [-122.398847, 37.791846, 171, 13, 1954], ['Awave']],
    ['525 Market', [-122.399194, 37.790481, 169, 4, 2829], ['Ashaft', { m: 'cc', t: 0.93 }]],
    ['455 Market', [-122.398245, 37.790669, 160, 8, 1371], { m: 'Agw', H: 97, st: [[0.8, 3], [0.91, 3]] }],   // (the data: 160 m; in life 97 m)
    ['425 Market', [-122.398239, 37.791271, 156, 4, 2357], ['Ashaft', { m: 'ps', t: 0.93 }]],
    ['77 Beale', [-122.395819, 37.791729, 154, 10, 2375], ['Ashaft', { m: 'cp', t: 0.945, comb: 1, p: [3.8, 1.5, 0.3] }], [[[-122.395921, 37.792030, 151, 4, 384], { m: 'gr', H: 11 }]]],   // (with it the low building beside it, its look not known: the data gives it 151 m, OpenStreetMap three storeys)
    ['333 Market', [-122.397410, 37.791936, 149, 5, 1857], ['Ashaft', { m: 'Abz', t: 0.985, p: [4.6, 0.7, 0.7, 22] }]],
    ['555 Market', [-122.399989, 37.789955, 104, 4, 1140], ['Ashaft', { m: 'gr', t: 0.92, H: 95 }]],   // (the data: 104 m; in life 95 m)
    ['595 Market', [-122.400796, 37.789156, 125, 6, 1298], ['Ashaft', { m: 'cb', t: 0.95 }]],
    ['50 Beale', [-122.396614, 37.791356, 105, 4, 2778], { m: 'Abk' }],
    ['Stevenson Place', [-122.399750, 37.789362, 103, 9, 1651], { m: 'rg' }],
    ['50 California', [-122.397415, 37.793948, 159, 4, 1949], ['Ashaft', { m: 'mk', t: 0.96 }]],
    ['One California', [-122.397182, 37.793229, 140, 8, 1849], ['Ashaft', { m: 'cc', t: 0.93 }]],
    ['100 Pine', [-122.399018, 37.792610, 145, 12, 1198], ['Ashaft', { m: 'cb', t: 0.965 }]],
    ['275 Battery', [-122.400466, 37.793858, 123, 4, 1482], { m: 'cc', st: [[0.87, 2], [0.92, 2.5], [0.965, 3]] }],
    ['150 California', [-122.398398, 37.793593, 101, 4, 348], ['Ashaft', { m: 'Agw', t: 0.97, eave: 2.5, bay: [[-122.398513, 37.79355], 5.2, 7, 'gb'] }], [[[-122.398512, 37.793548, 74, 7, 208], { m: 'Agw' }]]],   // (the bay of blue glass at its California Street corner, by a picture)
    ['Matson Building', [-122.396512, 37.792803, 83, 6, 1155], ['Aarch', { m: 'ps', a: [0.78, 0.9] }]],
    ['PG&E Building', [-122.397040, 37.792390, 83, 6, 902], ['Aarch', { m: 'ps', a: [0.73, 0.85], up: 3.5 }], [[[-122.396705, 37.792111, 83, 5, 696], { m: 'ps' }]]],
    ['Federal Reserve Bank', [-122.395830, 37.793077, 66, 4, 3090], { m: 'gr', st: [[0.17, 5, 'Apk'], [0.6, 1.2, 'Apk']] }],
    ['353 Sacramento', [[-122.399625, 37.793962, 90, 4, 339], [-122.399847, 37.793953, 74, 10, 694]], { m: 'Abl' }],
    // [A end]
    // [B rows]
    // batch 3: Mission and Spear, the waterfront
    ['201 Mission', [-122.395023, 37.791208, 138, 8, 1415], ['Badd', { m: 'pb', H: 127, pins: [4.2, 1.6, 0.9, 4.6, 'pb'] }]],   // (the data: 138 m; in life 127 m)
    ['123 Mission', [-122.394472, 37.791842, 133, 8, 1346], { m: 'pk' }],
    ['135 Main', [-122.394148, 37.791581, 104, 4, 1296], { m: 'cb' }],
    ['100 Spear', [-122.394086, 37.792205, 94, 8, 1048], { m: 'Bbr', H: 83 }],   // (the data: 94 m; in life 83 m)
    ['MIRA', [-122.391540, 37.790103, 129, 4, 1904], ['Bmira']],
    ['One Steuart Lane', [-122.391717, 37.791545, 67, 4, 1912], ['Bstack', { m: 'Bsl', w: 'cp', n: 5, d: 1.6, gap: 2.4, b: 1.1, p: 4.6, slot: 4, top: 6 }]],
    ['60 Spear', [-122.394614, 37.792592, 60, 4, 1283], ['Badd', { m: 'wh', h: 0.84, bare: 1, pins: [3.2, 1.7, 0.72, 3.4, 'wh'], add: [[[[-26.3, 3.3], [3.3, -26.3], [25.9, -2.7], [-2.7, 25.9]], 0, 0.1, 'gz'], [[[-17, 3], [3, -17], [17, -3], [-3, 17]], 0.84, 0.95, 'gz', 'bz'], [[[3.7, 20.5], [-2.4, 26.7], [-9.6, 19.5], [-3.5, 13.3]], 0, 1.03, 'bk', 'rf']] }]],
    ['301 Howard', [-122.394296, 37.789515, 97, 6, 1348], ['Badd', { m: 'Bsl', h: 0.8, bare: 1, add: [[[[-6.5, -20.8], [5.5, -20.8], [26.5, 0.2], [13.2, 13.5], [-12.2, 13.5], [-26.5, -0.8]], 0.79, 0.87, 'Bsl', 'rf'], [[[-6.5, -20.8], [5.5, -20.8], [26.5, 0.2], [19.7, 7], [-18.7, 7], [-26.5, -0.8]], 0.86, 0.93, 'Bsl', 'rf'], [[[-6.5, -20.8], [5.5, -20.8], [26.5, 0.2], [-25.5, 0.2], [-26.5, -0.8]], 0.92, 0.98, 'Bsl', 'rf'], [[0, 5.5, 11.5], 0.79, 1.03, 'gs', 'rf']] }]],
    ['199 Fremont', [-122.394932, 37.790054, 115, 11, 2050], ['Badd', { m: 'gr', h: 0.93, bare: 1, pins: [7, 1.4, 0.86, 3.8, 'gr'], add: [[[[8, -29], [30, -7], [12.5, 11.5], [-13, -8]], 0.92, 1.01, 'gr', 'rf'], [[[4.4, -26.7], [8.6, -31.8], [13.6, -28.2], [7, -20]], 0.05, 1.05, 'mg', 'gr']] }]],
    // batch 4: Rincon Hill
    ['399 Fremont', [-122.392114, 37.787152, 134, 6, 879], ['Badd', { m: 'Bsk', H: 122, rd: 9, add: [[[[-7.9, 16.1], [-9.7, 14.2], [-7.9, 12.6], [-6.1, 14.5]], 0, 0.95, 'sv'], [[[-8, -12.8], [-6, -14.8], [-4.3, -13.1], [-6.4, -11.1]], 0, 0.95, 'sv']] }]],   // (the data: 134 m; in life 122 m)
    ['340 Fremont', [-122.392779, 37.787000, 134, 6, 816], ['Badd', { m: 'Btl', H: 122, add: [[[[1.4, -22.6], [20.4, -3.6], [16.3, 0.5], [-2.7, -18.5]], 0, 1.045, 'wh']] }]],   // (the data: 134 m; in life 122 m)
    ['500 Folsom', [-122.395074, 37.787242, 134, 4, 975], ['Bstack', { m: 'fo', w: 'wh', n: 4, d: 3, b: 1, p: 3.2, slot: 6 }]],
    ['Jasper', [-122.393824, 37.785922, 131, 4, 1355], ['Badd', { m: 'wh', h: 0.97, add: [[[[4.7, -27.2], [27.6, -5.3], [19.5, 3.1], [-3.3, -18.8]], 0, 1.02, 'Bnb'], [[[-20.3, -1.7], [-16, -6.1], [-14.3, -4.4], [-18.7, -0.1]], 0, 0.95, 'cb'], [[[-11.6, -10.4], [-7.3, -14.7], [-5.7, -13.1], [-10, -8.8]], 0, 0.95, 'cb'], [[[14.1, 7.7], [9.6, 12.2], [8, 10.6], [12.5, 6.1]], 0, 0.95, 'cb'], [[[5.2, 16.7], [0.7, 21.2], [-1, 19.5], [3.5, 15]], 0, 0.95, 'cb']] }]],
    ['33 Tehama', [-122.396501, 37.787103, 109, 4, 1925], ['Badd', { m: 'Bgn', h: 0.96, add: [[[[0.5, 18.8], [-7.2, 11.1], [-4, 7.9], [3.7, 15.6]], 0, 0.85, 'wh'], [[[-0.5, 18.1], [-6.5, 12.1], [-3.1, 8.7], [2.9, 14.7]], 0, 0.84, 'dk'], [[[-17.6, 0.6], [-25.9, -7.6], [-22.7, -10.8], [-14.4, -2.6]], 0, 0.97, 'wh'], [[[-18.6, 0], [-25.2, -6.6], [-21.8, -10], [-15.2, -3.4]], 0, 0.95, 'dk'], [[[-25.9, -7.6], [-37.2, -18.9], [-19.4, -36.7], [-8.1, -25.4]], 0, 1.03, 'Bgn', 'gt']] }]],
    ['The Metropolitan', [[-122.393461, 37.786887, 102, 9, 1087]], ['Badd', { m: 'cp', add: [[[1.3, 18.6, 4.6], 0.07, 1.035, 'gp', 'gk'], [[-20.4, 0.5, 4.6], 0.07, 1.035, 'gp', 'gk'], [[-2.0, -18.4, 4.6], 0.07, 1.035, 'gp', 'gk'], [[19.6, 1.3, 4.6], 0.07, 1.035, 'gp', 'gk']] }], [[[-122.393921, 37.787152, 81, 16, 1000], ['Badd', { m: 'cp', add: [[[-11.6, 20.0, 4.6], 0.08, 1.04, 'gp', 'gk'], [[-21.9, 9.0, 4.6], 0.08, 1.04, 'gp', 'gk'], [[7.4, -19.4, 4.6], 0.08, 1.04, 'gp', 'gk'], [[20.4, -1.3, 4.6], 0.08, 1.04, 'gp', 'gk']] }]]]],
    ['BridgeView', [-122.391080, 37.787058, 85, 12, 1790], { m: 'cp', H: 101, st: [[0.87, 2.5], [0.94, 5.5]] }],   // (the data: 85 m; in life 333 ft)
    ['388 Beale', [-122.392086, 37.787754, 75, 26, 2769], { m: 'be' }],
    ['Solaire', [-122.393717, 37.788419, 91, 5, 1037], ['Badd', { m: 'sv', add: [[[[-19.6, 7.4], [-23.8, 3.2], [-19.9, -0.7], [-15.7, 3.5]], 0, 1.02, 'Bsl'], [[[-1.4, -18.7], [3.7, -23.6], [7.5, -19.7], [2.4, -14.7]], 0, 1.02, 'Bsl'], [[[-24.7, 2.5], [3.4, -24.5], [6.4, -21.4], [-21.7, 5.7]], 1.02, 1.035, 'wh']] }]],
    // [B end]
    // [C rows]
    // (Montgomery and California, uphill)
    ['650 California (the Hartford Building)', [-122.405216, 37.792866, 142, 4, 1480], ['Ctier', { f: 4.4, t: [[0.93, 0, 'Cwf'], [0.972, -1.6, 'gz', 0, 1], [1, 0, 'wh', 0, 1]], u: [2, 1.2, 0.1, 22, 0.93, 0.972, -0.6] }]],
    ['601 California (the International Building)', [-122.404728, 37.792345, 122, 4, 1214], ['Ctier', { H: 107, cut: [16, 19, 4], t: [[0.03, 1, 'gz', 0, 1], [0.06, 5, 'Cbd', 0, 1], [0.08, 2.5, 'gz', 0, 1], [0.11, 4.2, 'Cbd', 0, 1], [0.13, 1.8, 'gz', 0, 1], [0.16, 3.4, 'Cbd', 0, 1], [0.19, -1.5, 'gz', 0, 1], [0.98, 0, 'Cbd'], [1, 1.6, 'Cbd', 0, 1]], p: [[16, 19, 4, 0.5, 0, 0.19, 0.98, 'dk']], up: 0.5 }]],   // (the data: 122 m; in life 107)
    ['456 Montgomery Plaza', [-122.402637, 37.793593, 114, 6, 1071], ['Ctier', { t: [[0.12, 2.2, 'gr'], [0.135, 3, 'ps', 0, 1], [0.17, -1.5, 'gz', 0, 1], [1, 0, 'mk']] }]],
    ['425 California', [-122.401370, 37.792812, 109, 4, 626], ['Ctier', { t: [[1, 0, 'Cdg']], u: [2, 1, 0.4, 5, 0, 1] }]],
    ['505 Montgomery', [-122.403347, 37.793975, 100, 4, 1463], ['Ctier', { t: [[0.82, 0, 'ws'], [0.88, -1.6, 'ws'], [0.96, -1.8, 'gk', 5, 1], [1, -8, 'ws', 0, 1]], z: [129, 1.1] }]],   // (the data: 100 m, its roof; the spire: 129 m in life)
    ['655 Montgomery (the Montgomery-Washington Tower)', [-122.403614, 37.795233, 103, 4, 1458], ['Ctier', { cut: [16, 22, 15], t: [[0.95, 0, 'ws'], [1, -2.5, 'ws']], p: [[12, 15, 20, 3, 3, 0.09, 0.94, 'mw']] }]],
    ['580 California', [-122.404148, 37.792982, 98, 4, 1486], ['Ctier', { H: 107, t: [[0.895, 0, 'wh'], [0.91, 0.7, 'wh', 0, 1], [1, -0.8, 'Cdg', 4, 1]], p: [[0, -19, 22, 1.7, -4, 0.06, 0.88, 'cb'], [0, 19, 22, 1.7, -4, 0.06, 0.88, 'cb'], [19, 0, 22, 1.7, -4, 0.06, 0.88, 'cb'], [-19, 0, 22, 1.7, -4, 0.06, 0.88, 'cb']], g: [3, 0.91, 0.965, 0.1] }]],   // (the data: 98 m; in life 107)
    ['the Bank of California tower, 400 California', [-122.401813, 37.793288, 89, 9, 1132], ['Ctier', { t: [[1, 0, 'Cbd']], p: [[10, -18, 7, 2, 0, 0, 1.06, 'Cbd']] }]],
    ['the Commercial Union Assurance Building, 315 Montgomery', [-122.402887, 37.792228, 101, 8, 1458], ['Ctier', { t: [[0.17, 0.3, 'ps'], [0.18, 0.9, 'ps', 0, 1], [0.8, 0, 'mb'], [0.95, 0.3, 'cc'], [0.975, 1.6, 'wh', 0, 1], [1, 0.4, 'wh', 0, 1]], up: 0.8, scr: 3 }]],
    ['the Hilton at Kearny Street', [-122.404284, 37.795147, 111, 14, 2212], ['Ctier', { hull: 1, t: [[0.05, 8, 'Cbd', 3.5, 1], [0.11, 4.5, 'Cbd', 2.2, 1], [0.2, 2.3, 'Cbd', 2.3, 1], [1, 0, 'Cbd']], p: [[-31, 5, 13, 1.6, 0, 0.17, 1.02, 'Cbd'], [-29, -12, 13, 1.6, 0, 0.17, 1.08, 'Cbd'], [32, -4, 15, 1.4, 0, 0.17, 1.05, 'Cbd'], [29, 14, 15, 1.4, 0, 0.17, 1.02, 'Cbd']] }]],
    ['600 California', [-122.404841, 37.793229, 74, 4, 1920], ['Ctier', { t: [[0.95, 0, 'pm'], [1, -2, 'pm']], p: [[0, -35, 12, 1.8, -1, 0.1, 0.92, 'Cgs'], [0, 35, 12, 1.8, -1, 0.1, 0.92, 'Cgs'], [13, 2, 56, 1.8, -4, 0.1, 0.92, 'Cgs'], [-13, -2, 56, 1.8, -4, 0.1, 0.92, 'Cgs']] }]],   // (seen at the edge of a picture of 650 California)
    // (Sansome, Pine and Bush)
    ['235 Pine', [-122.400302, 37.791913, 95, 4, 923], ['Ctier', { t: [[0.97, 0, 'pm'], [1, -1.5, 'pm']], p: [[-3, 20, 12, 1.6, 4, 0.2, 1.03, 'mm'], [3, -20, 12, 1.6, 4, 0.2, 1.03, 'mm']] }]],
    ['the Merchants Exchange, 465 California', [-122.402154, 37.792614, 61, 4, 1626], ['Ctier', { t: [[0.2, 0.4, 'ps'], [0.215, 1, 'ps', 0, 1], [0.83, 0, 'st'], [0.95, 0.3, 'pb'], [0.975, 1.8, 'ps', 0, 1], [1, 0.4, 'ps', 0, 1]], up: 0.8, scr: 3 }]],
    ['the Omni Hotel, 500 California', [-122.403091, 37.793059, 62, 10, 1322], ['Ctier', { t: [[0.27, 0.4, 'Cbf'], [0.29, 1, 'Cbf', 0, 1], [0.84, 0, 'bk'], [0.95, 0.4, 'Cbf'], [0.975, 1.4, 'Cbf', 0, 1], [1, 0.4, 'Cbf', 0, 1]], up: 0.8, scr: 3 }]],
    ['350 Bush', [-122.403358, 37.791365, 61, 6, 1737], { m: 'Cgp', st: [[0.95, 2.5]] }],
    ['the Alexander Building, 155 Montgomery', [-122.402569, 37.790750, 60, 4, 383], ['Ctier', { t: [[0.17, 0.2, 'tn'], [0.182, 0.6, 'Cbf', 0, 1], [0.78, 0, 'tn'], [0.793, 0.5, 'Cbf', 0, 1], [0.95, 0, 'tn'], [0.975, 0.9, 'Cbf', 0, 1], [1, 0.2, 'tn', 0, 1]], bare: 1, up: 0.6 }]],
    ['the Hunter-Dulin Building, 111 Sutter', [-122.402705, 37.789753, 94, 8, 1406], ['Ctier', { t: [[0.78, 0, 'Cbf'], [0.795, 0.7, 'Cbf', 0, 1], [0.87, -0.5, 'Cbf'], [1, -0.2, 'tl', 5.6, 1]], p: [[4, -3, 9, 1.2, 0, 0, 0.97, 'Cbf', 1]], bare: 1, up: 0.6 }]],
    ['the Jay Hotel, 433 Clay', [-122.401143, 37.794658, 81, 7, 1998], ['Ctier', { t: [[1, 0, 'gt']], p: [[-13, -17, 42, 2.8, 7, 0.08, 0.99, 'gt'], [-1, 14, 64, 2.8, 10, 0.08, 0.99, 'gt'], [29, -5, 23, 2.8, 4, 0.08, 0.99, 'gt'], [13, -13.5, 7, 3.4, 0, 0, 1.06, 'gk']] }]],
    // [C end]
    // [D rows]
    ['JPMorgan Chase Building (560 Mission)', [-122.399552, 37.788837, 128, 4, 2029], ['Dmark', { m: 'Djp', frame: 6 }]],
    ['535 Mission', [-122.398228, 37.788931, 115, 6, 1290], ['Dcrease', { m: 'Dsk', c: [1, 9] }]],
    ['55 Second', [-122.400330, 37.788814, 100, 4, 1873], ['Dtier', { st: [[0.42, 0, 0, 'st'], [0.7, 3, 3, 'Dgs'], [0.86, 5, 6, 'Dgs'], [1, 7, 9, 'Dgs']] }]],
    // (four outlines: the lens-shaped middle and the strip on its north-east glass, their ends on Mission Street and the south-west side stone. Which part is which: from the one photograph and the outlines' shapes)
    ['101 Second', [-122.399086, 37.788163, 108, 7, 884], ['Dmark', { m: 'tq', faces: [[-1, 1, 'st'], [1, -1, 'st']] }], [[[-122.399103, 37.788338, 99, 6, 344], { m: 'tq' }], [[[-122.399313, 37.788069, 99, 7, 858], [-122.399500, 37.788001, 99, 4, 285]], { m: 'st' }]]],
    ['88 Kearny', [-122.403353, 37.788715, 97, 9, 1120], ['Dmark', { m: 'cp', drum: [-122.403495, 37.788788, 7] }]],
    ['690 Market (the old Chronicle Building)', [-122.403239, 37.788271, 66, 8, 1085], ['Dtier', { H: 95, eave: 'gz', st: [[0.46, 0, 0, 'bk'], [0.68, 1.5, 0, 'ad'], [0.86, 3, 0, 'ad'], [1, 5, 0, 'ad']] }]],   // (the data: 66 m; in life 95 m)
    ['Central Tower (703 Market)', [-122.403591, 37.787184, 91, 4, 527], ['Dtier', { st: [[0.7, 0, 0, 'tc'], [0.94, 1, 2.6, 'tc'], [1, 3, 3.4, 'tc']], pole: 12 }]],
    ['Four Seasons Residences (706 Mission)', [-122.402819, 37.786034, 160, 6, 1290], ['Dmark', { m: 'Dsv', H: 146, foot: [17, 'gt'], faces: [[1, -1, 'gb'], [1, 1, 'gb']] }]],   // (the data: 160 m; in life 146 m)
    ['St. Regis Museum Tower', [-122.401336, 37.786357, 148, 4, 823], { m: 'cp', st: [[0.94, 2.2, 'av']] }, [[[-122.401336, 37.786317, 89, 6, 2084], { m: 'cp' }]]],
    ['The Paramount', [-122.401887, 37.786793, 127, 4, 870], ['Dmark', { m: 'cp', wings: [0.78, 2.5], slab: 3.4 }], [[[-122.402114, 37.786847, 54, 10, 1460], { m: 'cp' }]]],
    ['Hyatt Regency SOMA (50 Third)', [-122.403285, 37.786654, 129, 6, 971], { m: 'pk', H: 114 }, [[[[-122.403444, 37.786604, 42, 3, 81], [-122.402739, 37.786604, 42, 3, 81]], { m: 'pk' }]]],   // (the data: 129 m; in life 114 m)
    ['W San Francisco', [-122.400347, 37.785464, 96, 8, 892], { m: 'rf', st: [[0.74, 1.8], [0.88, 4]] }],
    ['222 Second', [-122.398262, 37.786357, 106, 6, 2182], ['Dcrease', { m: 'Dbk', foot: [24, 'Dbk'], c: [0.6, 5], in: 2.4, same: 1 }]],
    ['631 Howard', [-122.398751, 37.786101, 93, 4, 1050], { m: 'ps', H: 16 }],   // (the data: 93 m, the height of One Hawthorne behind it; in life 4 storeys. Its look is not known: a placeholder)
    ['One Hawthorne', [-122.399057, 37.785868, 93, 6, 1174], { m: 'ps', st: [[0.33, 0.6]] }],
    ['680 Folsom', [-122.398705, 37.784493, 70, 6, 2954], { m: 'Dpg', up: 4.5 }],
    ['Blu (631 Folsom)', [-122.396841, 37.784776, 82, 12, 929], ['Dmark', { m: 'av', edge: 'wh' }]],
    // [D end]
    // [E rows]
    ['Parc 55', [-122.408949, 37.785127, 125, 13, 3618], ['Etier', { m: 'mm', H: 107, p: [5, 1.1, 0], t: [[0.46, 0], [0.64, 0, [[170, 34]]], [0.8, 0, [[170, 20], [260, 14]]], [0.92, 0, [[170, 6], [260, 14], [350, 34]]], [1, 0, [[170, -8], [260, 8], [350, 26]]]] }]],   // (the data: 125 m; in life 350 ft)
    ['Hotel Nikko', [-122.409273, 37.785998, 90, 6, 1686], ['Etier', { m: 'Ebg', p: [4.2, 0.6, 0], e: 3.5, bare: 1, g: [9, 4.5], q: [305, 4.5, 0.93, 'gv'], t: [[0.84, 0], [0.92, 0, [[80, 11], [170, 13]]], [1, 0, [[80, 5], [170, 7]]]] }], [[[-122.409318, 37.785706, 75, 4, 1064], { m: 'Ebg' }]]],
    ['450 Sutter', [-122.407847, 37.789524, 105, 8, 1118], ['Etier', { m: 'Ebg', p: [4.6, 1.6, 0] }]],
    ['San Francisco Marriott Union Square', [-122.408216, 37.789474, 95, 4, 896], ['Etier', { m: 'Ebb', p: [5.2, 1.2, 0], e: 3 }]],
    ['Grand Hyatt', [-122.407239, 37.789124, 94, 4, 1172], ['Etier', { m: 'Ebb', H: 108, e: 5, t: [[0.93, 0], [0.97, 0, null, 'dk'], [1, 0]] }]],   // (the data: 94 m; in life 108 m)
    ['JW Marriott Union Square', [-122.410483, 37.788316, 73, 4, 1729], ['Etier', { m: 'bk', t: [[0.17, 0, null, 'cp'], [1, 0]], f: [8, 0.45, 0.25, 15], b: [8, 0.45, 'cp'] }]],
    ['Marines\' Memorial Club', [-122.410421, 37.788644, 64, 6, 972], ['Etier', { m: 'Ebf', b: [28, 1.3, 'Ebf'] }]],
    ['Beacon Grand (Sir Francis Drake)', [-122.408148, 37.788891, 62, 6, 472], ['Etier', { m: 'sp', H: 96, t: [[0.86, 0], [1, 1.6]], g: [6, 5], cap: [2.5, 8, 'tl', 14] }], [[[-122.408375, 37.789070, 62, 6, 1010], { m: 'sp' }]]],   // (2808 the tower; the data stands both at 62 m; in life the tower 96 m)
    ['San Francisco Centre', [-122.406495, 37.784273, 62, 10, 24296], ['Edome', { m: 'st', at: [-122.40673, 37.78415], R: 15.5, up: 13, g: 'mg', r: 'rf' }]],
    ['InterContinental', [-122.404802, 37.781929, 104, 4, 1176], ['Etier', { m: 'Eic', p: [19.6, 3, 6], f: [19.6, 1.8, 0.7, 'wh'] }]],
    ['415 Natoma', [-122.405677, 37.781403, 80, 6, 3596], ['Etier', { m: 'Env', H: 132, f: [5, 0.8, 0.5, 11], t: [[0.33, 0], [0.48, 0, [[225, 26]]], [1, 0, [[225, 12], [315, 12]]]] }]],   // (the data: 80 m; in life 132 m)
    ['100 McAllister', [-122.413977, 37.781098, 114, 4, 509], { m: 'sp', H: 94, st: [[0.74, 1.6], [0.88, 3.6], [0.95, 5.2]] }, [[[[-122.414205, 37.781039, 45, 4, 320], [-122.413983, 37.781291, 45, 4, 310]], { m: 'sp' }]]],   // (the data: 114 m; in life 94 m)
    ['SoMa Grand', [-122.412608, 37.778636, 74, 14, 1699], ['Etier', { m: 'cp', eave: 2, q: [135, 3.5, 1, 'tq'] }]],
    ['Trinity Place, 1188 and 1190 Mission', [[-122.412637, 37.778169, 87, 4, 1323], [-122.413171, 37.777783, 62, 4, 1258]], ['Etier', { m: 'Etr', f: [4.4, 1.3, 0.5, 'cp'], b: [4.4, 1.2, 'cp'] }]],
    // [E end]
    // [F rows]
    ['Fifteen Fifty (1550 Mission)', [-122.418375, 37.773750, 121, 9, 1522], ['Ffold', { m: 'gs', e: 'gb', bk: 'wh', n: 1, w: 4, d: 8, up: 15, f: 26, c: 1, g: [4.5, 5, 1.3, 'wh'] }]],
    ['1455 Market', [-122.417875, 37.775465, 112, 8, 2300], ['Fcut', { m: 'Fbg', l: 18, H: 96 }]],   // (the data: 112 m; in life 96 m)
    ['NEMA (1401 Market)', [-122.417364, 37.776009, 106, 8, 1044], ['Ffold', { m: 'Fnm', e: 'gz', bk: 'gy', n: -1, w: 0, d: 3.5, up: 11, f: 18, c: 0.35 }], [[[-122.416972, 37.775519, 73, 4, 928], { m: 'Fnm', H: 67, st: [[0.98, 0, 'gk']] }]]],   // (the south tower: the data 73 m, in life 67 m)
    ['Dolby Laboratories (1275 Market)', [-122.415682, 37.777473, 95, 10, 2976], { m: 'fx' }],
    ['Chorus (30 Otis)', [-122.419114, 37.773125, 76, 6, 955], ['Fbars', { m: 'Fch', e: 'gr', b: 3, lo: 32 }]],
    ['Phillip Burton Federal Building (450 Golden Gate)', [-122.417847, 37.781978, 95, 4, 5861], ['Fbars', { m: 'bz', e: 'mk', w: 8.2, p: 2.6, t: 5 }]],
    ['Mark Hopkins Hotel', [-122.410358, 37.791554, 93, 6, 514], { m: 'tn', st: [[0.86, 0.6, 'st'], [0.93, 2.5, 'gs'], [0.965, 3.2, 'st']], bare: 1 }, [[[[-122.410449, 37.791352, 66, 6, 425], [-122.410137, 37.791680, 66, 6, 484]], { m: 'tn', st: [[0.88, 0.5, 'st']], bare: 1 }]]],
    ['Cathedral Apartments (1201 California)', [-122.414347, 37.791127, 73, 4, 656], { m: 'cp', st: [[0.8, 1.8], [0.9, 4.5]] }],
    // [F end]
    // [G rows]
    ['The Summit (999 Green)', [-122.415227, 37.798485, 80, 13, 1323], ['Gsum', { H: 96 }]],   // (the data: 80 m; in life 96 m)
    ['Bellaire Tower (1101 Green)', [-122.417392, 37.798242, 70, 4, 431], ['Gdec']],
    ['Verde (1070 Bridgeview Way)', [-122.388461, 37.775227, 73, 4, 1134], ['Gter', { m: 'Ggn', r: 'Ggn', open: 4.6, t: [[0.13, [0, 0, 0, 0]], [0.24, [0, 0, 0, 2]], [0.44, [-2, -1, -2, -1]], [0.6, [-1, -2.2, -0.8, -2]], [0.78, [-2.4, -0.8, -2, -0.8]], [1, [-1.2, -2, -0.8, -2.4]]] }], [[[-122.388773, 37.775115, 6, 6, 1264], { m: 'Ggn', r: 'gn' }]]],   // (with the low part at its foot)
    ['The Canyon (1023 Third Street)', [-122.389648, 37.775587, 73, 10, 993], ['Gter', { m: 'Grd', r: 'Grd', t: [[0.14, [0, 0, 0, 0], [0, 3, 1, 5, 3]], [0.28, [0, 0, 0, 0], [0, 1, 4, 2, 4]], [0.42, [0, 0, 0, 0], [0, 2, 0, 3, 1]], [0.56, [0, 0, 0, 0], [0, 0, 2, 0, 2]], [0.7, [0, 0, 0, 0], [0, 1, -1, 1, -2]], [0.84, [0, 0, 0, 0], [0, -1, 0, -2, -4]], [0.93, [-7, 0, 0, 0], [0, -1, -2, -4]], [1, [-15, 0, 0, 0], [0, 0, -2]]] }], [[[[-122.389364, 37.775555, 16, 4, 402], [-122.389705, 37.775897, 16, 15, 730], [-122.389353, 37.775982, 16, 10, 843], [-122.389421, 37.775694, 6, 22, 916]], { m: 'Grd' }]]],   // (with the low blocks of the same red round its passage)
    ['Visa headquarters (300 Toni Stone Crossing)', [-122.388694, 37.775771, 64, 4, 2995], ['Gter', { m: 'wh', t: [[0.42, [0, 0, 0, 0]], [1, [-3, -15, -2.5, -2]]] }]],
    ['the three-storey building at 1200 Van Ness', [-122.421216, 37.786932, 68, 4, 2697], { m: 'cp', H: 15 }],   // (the data: 68 m; three storeys by OpenStreetMap; its look not found: a plain pale wall)
    // [G end]
  ];

  // ---- heights by the laser scan of 2023 (js/map3d/scan.js, tools/scan; ?m3d-scan=off: none of this) ----
  // A building of the table that is only a skin takes its scan's height, steps and rooftop rooms by itself, where the scan is to be trusted (put, below: S). One with a shape of its own keeps the shape and is
  // drawn to the height here, metres above the ground at its middle: [outline, height, a shape in place of the table's (optional; not with ?m3d-scan=heights, which keeps every shape)]. Here are the ones the table had over 8% from the scan, its own height (H, or
  // the data's) after each: by the main roof where the shape ends flat, by the top twentieth of the roof where it ends in a crown. The rest of the table is within that
  // (SC: also not when real.js finds the scan's list was made for other outlines and leaves it: match, below)
  let SC = !/[?&]m3d-scan=off(?:&|$)/.test(location.search) && !!(M3D.scanData && Array.isArray(M3D.scanData.areas));
  const FULL = !/[?&]m3d-scan=heights(?:&|$)/.test(location.search);
  const SCAN = !SC ? [] : [
    [[-122.392171, 37.785773, 195, 10, 607], 180], [[-122.392023, 37.786420, 165, 7, 605], 156],   // One Rincon Hill (195 and 165)
    [[-122.400574, 37.792592, 154, 4, 73], 187.8], [[-122.400381, 37.792614, 154, 4, 79], 187.8],   // 345 California Center: where its spires start (154)
    [[-122.396006, 37.794038, 83, 4, 933], 74.7],   // the Hyatt Regency's tallest part (83), the drum over it
    [[-122.392046, 37.791294, 81, 5, 1148], 72.6], [[-122.391864, 37.791029, 16, 5, 192], 21.4],   // 201 Spear (81 and 21): its end strip 67.9, a storey under the roof; the plant room to 78.2
    [[-122.404256, 37.785329, 137, 16, 3144], 126],   // Marriott Marquis (137)
    [[-122.397597, 37.789304, 136, 10, 991], 117],   // 100 First Plaza (136)
    [[-122.396876, 37.789120, 13, 4, 19630], 21],   // Salesforce Transit Center: the park (13)
    [[-122.390563, 37.790076, 48, 4, 841], 53],   // Hills Plaza's tower: where its pointed roof starts, the point 67 (48 and 62)
    [[-122.402887, 37.792228, 101, 8, 1458], 84.5], [[-122.403358, 37.791365, 61, 6, 1737], 82], [[-122.404284, 37.795147, 111, 14, 2212], 88],   // 315 Montgomery (101), 350 Bush (61), the Hilton at Kearny Street (111)
    [[-122.399057, 37.785868, 93, 6, 1174], 77], [[-122.396841, 37.784776, 82, 12, 929], 66], [[-122.391080, 37.787058, 85, 12, 1790], 77],   // One Hawthorne (93), Blu (82), BridgeView (101)
    [[-122.393461, 37.786887, 102, 9, 1087], 80.4], [[-122.393921, 37.787152, 81, 16, 1000], 64.5],   // The Metropolitan (102 and 81)
    [[-122.401336, 37.786317, 89, 6, 2084], 18, { m: 'cp' }],   // the low wing beside the St. Regis (89: the tower's)
    [[-122.396716, 37.790867, 129, 4, 1457], 0, { m: 'gb' }],   // Salesforce East: as the scan has it, its roof sunk in a glass screen (its set-back crown stands without the scan)
    [[-122.397415, 37.793948, 159, 4, 1949], 0, { m: 'mk', bl: 1 }],   // 50 California: as the scan has it, its roof sunk inside a blank band (the shape above it had stands without the scan)
    [[-122.407239, 37.789124, 94, 4, 1172], 130],   // Grand Hyatt (108)
    [[-122.408148, 37.788891, 62, 6, 472], 21.3, { m: 'sp' }, 1], [[-122.408375, 37.789070, 62, 6, 1010], 83, ['Etier', { m: 'sp', t: [[0.7, 0], [0.915, 0, [[82, 3.6]]], [1, 0, [[82, 3.6], [352, 11], [172, 15.5]]]], g: [6, 5], cap: [2.5, 8, 'tl', 14] }], 1],   // Beacon Grand: 2809 is the hotel (62), its tower over the west wing, the point of its roof at 91; 2808 is the low building beside it (96). (The 1: with ?m3d-scan=heights too, since the shape it had put the tower on the wrong one of the two)
    [[-122.406495, 37.784273, 62, 10, 24296], 38], [[-122.405677, 37.781403, 80, 6, 3596], 118],   // San Francisco Centre (62), 415 Natoma (132)
    [[-122.412637, 37.778169, 87, 4, 1323], 67],   // 1188 Mission (87)
    [[-122.398228, 37.792214, 118, 9, 1336], 108.9, ['Bdrop', { m: 'rg', up: 4, at: [-11.4, -4.3, 6.4] }]],   // 388 Market (118): the walls' top; its roof within them to 114
    [[-122.410358, 37.791554, 93, 6, 514], 80], [[-122.415227, 37.798485, 80, 13, 1323], 88],   // Mark Hopkins Hotel (93), The Summit (96)
  ];

  // ---- the tops lit by night in life (with the skyline's pop: js/map3d/paint.js PO; ?m3d-pop=0 none): only these, no top by chance. To add one, give it a line. ----
  // name: its name in TABLE; of: the outline or outlines of it that are lit (left out: all); from, to: the light begins and is whole at these heights (metres over the ground); mat: the material
  // that is lit (left out: every one), the others then taking wash of it; c: the light's colour (linear); k: how bright; up: it falls to two fifths over this many metres more (light thrown up from below); rows: a dark bar at every so many metres. How sure each is, as its line says.
  // Not here: Salesforce Tower, whose crown has its own light (js/map3d/models.js); the landmarks' floodlights (theirs too); Embarcadero Center One to Four, edged in white lights from late November to early
  // January in life: the corners of a wall are not known to the wall's shader, so it would take piers of their own
  const LIT = !(M3D.paint && M3D.paint.PO) ? [] : [
    { name: 'One Rincon Hill', of: [-122.392171, 37.785773, 195, 10, 607], from: 172, to: 178, scan: { from: 157.5, to: 163.5 }, mat: 'wh', wash: 0.16, c: [1.0, 0.56, 0.18], k: 0.9 },   // (sure: the band round the crown of the south tower, amber as it stands on a night with no change of weather)
    { name: '345 California Center', of: [[-122.400574, 37.792592, 154, 4, 73], [-122.400381, 37.792614, 154, 4, 79]], from: 146, to: 158, mat: 'wh', wash: 0.5, up: 52, scan: { from: 180, to: 190, up: 22 }, c: [1.0, 0.72, 0.40], k: 0.52 },   // (fairly sure: the twin spires)
    { name: 'Marriott Marquis', from: 0, to: 1, mat: 'mg', wash: 0, rows: 3.6, c: [1.0, 0.68, 0.34], k: LM4_OLD ? 0.55 : 0.9 },   // (fairly sure: the fan windows of its top, lit from inside)
    { name: '181 Fremont', from: 203, to: 216, mat: 'wh', wash: 0.45, up: 40, c: [0.86, 0.93, 1.0], k: 0.52 },   // (moderately sure: the folded top and the spire, softly)
  ];
  if (SC) for (const l of LIT) if (l.scan) { l.data = { from: l.from, to: l.to, up: l.up }; Object.assign(l, l.scan); }   // (scan: where the light is on the scan's heights)
  // what a lit building's walls carry over their own number (M, above): twice its line's place in LIT, one less where the material is the lit one; and the same as a line of js/map3d/real.js's shader. hk: real.js's heights to a map unit's
  const litOf = (b, mat) => { const l = b.lit > 0 && LIT[b.lit - 1]; return !l ? 0 : !l.mat || l.mat === mat ? 2 * b.lit - 1 : l.wash > 0 ? 2 * b.lit : 0; };
  const lit = hk => !ON || !LIT.length ? '' : 'if (uWin.r + uWin.g + uWin.b > 0.0 && m3dLt > 0.5) { float lf = 0.62 + 0.38 * clamp(0.5 + 0.9 * normalize(vNormal).x, 0.0, 1.0); ' + LIT.map((l, i) => `${i < LIT.length - 1 ? `if (m3dLt < ${2 * i + 2}.5) ` : ''}totalEmissiveRadiance += vec3(${l.c.map(v => (v * l.k).toFixed(3)).join(', ')}) * (smoothstep(${(l.from * K * hk).toFixed(4)}, ${(l.to * K * hk).toFixed(4)}, vWin.y)${l.up ? ` * mix(1.0, 0.4, smoothstep(${(l.to * K * hk).toFixed(4)}, ${((l.to + l.up) * K * hk).toFixed(4)}, vWin.y))` : ''} * lf${l.rows ? ` * (1.0 - 0.55 * m3dBox(fract(vWin.y / ${(l.rows * K * hk).toFixed(4)}), 0.0, 0.14, fwidth(vWin.y) / ${(l.rows * K * hk).toFixed(4)}))` : ''} * (m3dLt < ${2 * i + 1}.5 ? 1.0 : ${(l.wash || 0).toFixed(2)}));`).join(' else ') + ' }';

  // ---- the three calls of js/map3d/real.js ----
  const found = []; let ok = null;   // ok: whether the look's vertex shader can read the table (shade), null until it has been asked: no building is made here before it is true
  // the shape of an entry's own outlines: with its height in life (H), its options also carry the share (k) its outlines are drawn taller by, from the tallest of them
  const own = e => { const sh = e[2], o = Array.isArray(sh) ? sh[1] : sh; if (!o || !(o.H > 0)) return sh; const ks = typeof e[1][0] === 'number' ? [e[1]] : e[1], k = o.H / Math.max(...ks.map(q => q[2]));
    return Array.isArray(sh) ? [sh[0], Object.assign({}, o, { k })] : Object.assign({}, o, { k }); };
  // match(grid, ck): once, as real.js has sorted the outlines; grid.get(ck(x, z)): the outlines about a point. Each outline of the table gets its shape (b.hero).
  // scan: false when the scan's list is not used there: the table's own heights then. Should it fail as a whole (not one entry: that entry alone is left out), no outline keeps a shape
  function match(grid, ck, scan) { found.length = 0; if (SC && scan === false) { SC = false; for (const l of LIT) if (l.data) Object.assign(l, l.data); } if (!ON) return; const find = (x, z) => grid.get(ck(x, z)); for (const l of grid.values()) for (const b of l) { b.hero = undefined; if (LIT.length) b.lit = 0; }   // (every record gets the member, so they all stay of one kind for the engine)
    const inRing = (p, n, x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
    const one = (k, shape, row) => { const p = Geom.proj(k), l = find(p[0], p[1]) || []; let best = null, bd = 0.12; row.want++;
      for (const b of l) { if (b.h !== k[2] || b.n !== k[3] || b.hero !== undefined || !inRing(b.p, b.n, p[0], p[1])) continue; const d = Math.abs(b.area / (K * K) / k[4] - 1); if (d < bd) { bd = d; best = b; } }
      if (best) { const sc = SC && SCAN.find(q => q[0][0] === k[0] && q[0][1] === k[1]); best.hero = sc && (FULL || sc[3]) && sc[2] || shape; if (SC) best.heroH = sc ? sc[1] : 0; row.got++; const i = LIT.findIndex(l => l.name === row.name && (!l.of || (typeof l.of[0] === 'number' ? [l.of] : l.of).some(q => q[0] === k[0] && q[1] === k[1]))); if (i >= 0) { best.lit = i + 1; row.lit = (row.lit || 0) + 1; } } };
    const all = (ks, shape, row) => { if (typeof ks[0] === 'number') one(ks, shape, row); else for (const k of ks) one(k, shape, row); };
    try { for (const e of TABLE) { if (e[4] && !e[4]()) continue; const row = { name: e[0], want: 0, got: 0 }; try { all(e[1], own(e), row); for (const x of e[3] || []) all(x[0], own([0, x[0], x[1]]), row); } catch (err) { row.err = String(err && err.message || err); } found.push(row); } }
    catch (e) { ok = false; for (const l of grid.values()) for (const b of l) b.hero = undefined; console.warn('3D map, the named buildings left out: ' + (e && e.message || e)); }
  }
  // put(b, …): as real.js makes the shape of outline b (b.hero set): true when the building is made here (or is not drawn), false to have the outline as the look
  // makes it; a shape that fails throws, into real.js's own catch (b.hero null: real.js makes it as the look makes an outline).
  // vert, idx, ears: real.js's own; g: the ground it grows from; gc: the ground at its middle; s: map units of height per metre (real.js's K times its factor)
  // the scan's roof of a building that is only a skin (one that hangs from its base, b.base, over the walls' top: its main roof alone)
  const scanOf = b => { const h = b.hero, s = b.scan; return !(SC && s && h && !b.heroH && !Array.isArray(h) && Object.keys(h).every(k => k === 'm' || k === 'r' || k === 'H' || k === 'k' || k === 'up' || k === 'bare' || k === 'cap' || k === 'bl')) ? null : b.base > 0 && s.body <= b.base ? { h: s.h, top: s.h, body: s.h, one: s.h, m: [], a: s.a } : s; };
  // how high a named building is, metres above the ground at its middle: as put draws it; main: as one height for the whole of it, where it is drawn without its shape (the plain look, or a shape that failed: js/map3d/real.js)
  function high(b, main) { const h = b.hero, o = (Array.isArray(h) ? h[1] : h) || {}, S = scanOf(b), s = b.scan; if (b.heroH) return b.heroH; if (S) return FULL && !main ? S.top : S.one; return s && SC && (main || h === 0) ? (b.base > 0 && s.one <= b.base ? s.h : s.one) : b.h * (o.k || 1); }
  function put(b, vert, idx, ears, g, gc, s) { const h = b.hero; if (!ON || ok !== true || h == null) return false; if (h === 0) return true;
    const o = Array.isArray(h) ? h[1] || {} : h, S = scanOf(b), H = high(b);
    try { begin(b, vert, idx, ears, g, gc, s, H); if (Array.isArray(h)) F[h[0]](B, B.ring, H, o); else if (S && FULL) roofs(h, S, H); else B.skin(h); return true; }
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

  M3D.heroes = { on: ON, match, high, put, shade, tone, found, TABLE, MAT, F, LIT, lit, pal: U, get ok() { return ok; } };
})();
