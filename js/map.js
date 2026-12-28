// The map: a Canvas 2D renderer with a camera, gestures with inertia, animated colors and labels,
// semantic zoom (neighborhood sections and landmarks appear as you get close), and hit testing.
// Everything is vector, drawn fresh each frame only while something moves, so there is never a blurry
// "settle" repaint. Geometry lives in map units (GEO.nx x GEO.ny); k = pixels per unit.
(function () {
  const G = window.GEO, Geom = window.Geom, NX = Geom.NX, NY = Geom.NY, proj = Geom.proj;
  const U = 400; // zoom-in limit and label growth are tuned in map units, where the first (SF-and-close-Bay) canvas was 400 wide
  const HOODS = G.hoods, IDX = Object.fromEntries(HOODS.map((h, i) => [h.name, i]));
  const SUBD = window.SUBAREAS || {}, LANDS = (window.LANDMARKS || []).map(l => { const [x, y] = proj([l.lon, l.lat]); return Object.assign({ x, y }, l); });
  const now = () => performance.now();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = t => 1 - Math.pow(1 - t, 4);
  const lerp = (a, b, t) => a + (b - a) * t;
  const RM = matchMedia('(prefers-reduced-motion: reduce)');

  // ---- geometry in map units ----
  const PP = [], PATH = [], BB = [];
  window.HP.forEach(h => {
    const i = IDX[h.name]; const polys = h.polys.map(poly => poly.map(ring => ring.map(proj)));
    PP[i] = polys; PATH[i] = Geom.pathOf(polys.flat()); BB[i] = Geom.bboxOf(polys.flat());
  });
  const OTHER = Geom.pathOf(G.other.flat().map(r => r.map(proj)));
  // Areas: the Bay canvas, and each away region (REGIONS[key].away: the Las Vegas Strip) at its true position far outside it, in
  // the same projection. The camera lives in one area at a time: its pan and zoom limits are that area's box, and a move to another
  // area is a cut that settles in, not a flight across 600 km of nothing. The Bay's box is the canvas, as it always was; an away
  // area's is its places plus a margin (at least 40 units, about 6 km: room to pin a spot off the Strip).
  const AREAS = [{ id: 'bay', r: [0, 0, NX, NY] }].concat(Object.keys(window.REGIONS || {}).filter(r => window.REGIONS[r].away && G.regions[r]).map(r => { const b = G.regions[r], m = Math.max(40, Math.max(b[2] - b[0], b[3] - b[1]) * .12); return { id: r, r: [b[0] - m, b[1] - m, b[2] + m, b[3] + m], detail: window.REGIONS[r].detail || 1 }; }));
  // REGIONS[key].detail: the places of that region count as this many times their size on screen (hoodPx), so their sections show
  // and take taps from the region view. The Strip's sections are single resorts: the whole of it is five places on one screen
  const DETAIL = HOODS.map(h => (window.REGIONS && window.REGIONS[h.region] && window.REGIONS[h.region].detail) || 1);
  // such a place is named beside it, to the right of its edge at the height of its anchor: its own ground belongs to its sections' names
  const SIDE_X = HOODS.map((h, i) => { if (DETAIL[i] <= 1 || !PP[i]) return 0; const band = (BB[i][3] - BB[i][1]) * .2; let x = -Infinity; PP[i].flat().forEach(r => r.forEach(q => { if (Math.abs(q[1] - h.cy) <= band && q[0] > x) x = q[0]; })); return x > -Infinity ? x : BB[i][2]; });
  const areaAt = (x, y) => AREAS.find((a, i) => i && x >= a.r[0] && x <= a.r[2] && y >= a.r[1] && y <= a.r[3]) || AREAS[0];
  // the Central Valley and the Sierra east of the county filler: land, so a wide zoomed-out view has no false sea there
  // and around an away area, as far as its camera can see: desert, with no coast to draw
  const FAR_LAND = (() => { const p = new Path2D(), a = proj([-121.3, 42.5]), b = proj([-114, 34.5]); p.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); AREAS.slice(1).forEach(({ r }) => { const m = Math.max(r[2] - r[0], r[3] - r[1]) * 3.2; p.rect(r[0] - m, r[1] - m, r[2] - r[0] + 2 * m, r[3] - r[1] + 2 * m); }); return p; })();
  const WATER = Geom.pathOf((G.water || []).flat().map(r => r.map(proj))); // straits, bays and river mouths inside the county filler
  const SHORE = G.outline.flat().filter(l => l.length > 1).map(l => { const q = l.map(proj); return { p: Float64Array.from(q.flat()), box: Geom.bboxOf([q]) }; }); // shore polylines, each with its box: open, never closed
  const REGION_BB = Object.assign({ all: [0, 0, NX, NY] }, G.regions);
  // landing frames the bay core (SF plus the inner ring of places), not the whole nine counties; zooming out still shows all of it
  const CORE = ['Novato', 'Richmond', 'Oakland', 'Hayward', 'San Mateo', 'Pacifica', 'Bolinas'], CORE_I = HOODS.map((h, i) => BB[i] && (h.region === 'sf' || CORE.includes(h.name)) ? i : -1).filter(i => i >= 0);
  if (CORE_I.length) REGION_BB.all = CORE_I.reduce((b, i) => [Math.min(b[0], BB[i][0]), Math.min(b[1], BB[i][1]), Math.max(b[2], BB[i][2]), Math.max(b[3], BB[i][3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const SUB = [], LEAK = []; // per hood: [{name, line, known, tags, rings, path, bbox, c}] computed lazily; LEAK[i]: some cell edge runs outside the place
  function subsOf(i) {
    if (SUB[i] !== undefined) return SUB[i];
    const def = SUBD[HOODS[i].name]; if (!def || def.length < 2) { SUB[i] = null; return null; }
    const seeds = def.map(s => proj([s.lon, s.lat]));
    const cells = Geom.cells(PP[i], seeds, def.map(s => !!s.star)); // starred sections label at their seed (curated to sit on the thing itself)
    LEAK[i] = cells.some(c => c.leak);
    SUB[i] = cells.map((c, j) => Object.assign({}, def[j], { rings: c.rings, path: Geom.pathOf(c.rings), bbox: c.bbox, c: c.c, area: c.a }));
    return SUB[i];
  }
  // run draw() with the canvas clipped to place i, when its section cells have edges outside it
  const clipTo = (c, i, draw) => { if (!LEAK[i]) return draw(); c.save(); c.clip(PATH[i]); draw(); c.restore(); };
  // starred: a section may carry "star": "<reason>"; a place is starred when any of its sections is
  const STAR = HOODS.map(h => (SUBD[h.name] || []).some(s => s && s.star));
  function starPath(c, x, y, r) { c.beginPath(); for (let q = 0; q < 10; q++) { const rr = q % 2 ? r * .45 : r, a = -Math.PI / 2 + q * Math.PI / 5; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  const subIndexAt = (i, x, y) => { const s = subsOf(i); if (!s) return -1; return s.findIndex(c => c.rings.some(r => Geom.pip(r, x, y))); };

  // ---- bridges: side views laid along their spans (precomputed, strokes sized in px at draw time) ----
  const BRIDGES = [
    { name: 'Golden Gate Bridge', pts: [[-122.4773, 37.8095], [-122.4790, 37.8335]], lbl: [-122.4905, 37.8235], kind: 'suspension', cable: [[0, 0], [.265, 1], [.735, 1], [1, 0]], h: .083, gg: true },
    { name: 'Bay Bridge', pts: [[-122.3886, 37.7870], [-122.3668, 37.8085]], lbl: [-122.3700, 37.7955], kind: 'suspension', cable: [[0, 0], [.15, 1], [.38, 1], [.5, 0], [.62, 1], [.85, 1], [1, 0]], h: .06 },
    { name: '', pts: [[-122.3590, 37.8135], [-122.3200, 37.8230]], kind: 'suspension', cable: [[.06, 0], [.3, 1], [.56, 0]], h: .075 },
    { name: 'Richmond–San Rafael Bridge', pts: [[-122.4800, 37.9405], [-122.3960, 37.9345]], lbl: [-122.4380, 37.9500], kind: 'truss', humps: [.3, .62], w: .09, h: .035 },
    { name: 'San Mateo Bridge', pts: [[-122.2560, 37.5660], [-122.1200, 37.6080]], lbl: [-122.2000, 37.6000], kind: 'truss', humps: [.12], w: .08, h: .028 },
    { name: 'Dumbarton Bridge', pts: [[-122.1290, 37.4980], [-122.1100, 37.5118]], lbl: [-122.1300, 37.5120], kind: 'truss', humps: [.5], w: .1, h: .04 },
    { name: 'Carquinez Bridge', pts: [[-122.2262, 38.0562], [-122.2285, 38.0662]], lbl: [-122.2450, 38.0600], kind: 'suspension', cable: [[0, 0], [.2, 1], [.8, 1], [1, 0]], h: .12 },
    { name: 'Benicia–Martinez Bridge', pts: [[-122.1230, 38.0335], [-122.1265, 38.0470]], lbl: [-122.1350, 38.0380], kind: 'truss', humps: [.5], w: .18, h: .05 },
    { name: 'Antioch Bridge', pts: [[-121.7518, 38.0122], [-121.7495, 38.0345]], lbl: [-121.7750, 38.0250], kind: 'truss', humps: [.45], w: .12, h: .04 },
  ].map(b => {
    const A = proj(b.pts[0]), B = proj(b.pts[1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    let n = [-u[1], u[0]]; if (n[1] > 0.3 || (Math.abs(n[1]) <= 0.3 && n[0] > 0)) n = [-n[0], -n[1]];
    const P = (f, k) => [A[0] + u[0] * f * L + n[0] * k * L, A[1] + u[1] * f * L + n[1] * k * L];
    const path = pts => { const p = new Path2D(); pts.forEach((q, k) => k ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); return p; };
    const out = { a: A, b: B, gg: !!b.gg, deck: path([A, B]), towers: new Path2D(), cable: new Path2D(), hang: new Path2D(), humps: new Path2D(), lbl: b.name ? { text: b.name, p: proj(b.lbl) } : null };
    if (b.kind === 'suspension') {
      const h = b.h, dip = h * 0.18, c = b.cable;
      const heightAt = (f, p, q) => { const s = (f - p[0]) / (q[0] - p[0]); if (p[1] && q[1]) { const ctl = 2 * dip - h; return (1 - s) * (1 - s) * h + 2 * (1 - s) * s * ctl + s * s * h; } return (p[1] ? h : 0) * (1 - s) + (q[1] ? h : 0) * s; };
      c.forEach((node, i) => {
        const y = node[1] ? h : 0, pt = P(node[0], y);
        if (!i) out.cable.moveTo(pt[0], pt[1]);
        else { const prev = c[i - 1]; if (prev[1] && node[1]) { const m = P((prev[0] + node[0]) / 2, 2 * dip - h); out.cable.quadraticCurveTo(m[0], m[1], pt[0], pt[1]); } else out.cable.lineTo(pt[0], pt[1]); }
        if (node[1]) { const a = P(node[0], -h * .06), bb = P(node[0], h); out.towers.moveTo(a[0], a[1]); out.towers.lineTo(bb[0], bb[1]); }
        if (i) { const prev = c[i - 1], step = .042; for (let f = prev[0] + step; f < node[0] - step / 2; f += step) { const a = P(f, 0), bb = P(f, heightAt(f, prev, node)); out.hang.moveTo(a[0], a[1]); out.hang.lineTo(bb[0], bb[1]); } }
      });
    } else b.humps.forEach(f => { const a = P(f - b.w, 0), m = P(f, b.h * 2), bb = P(f + b.w, 0); out.humps.moveTo(a[0], a[1]); out.humps.quadraticCurveTo(m[0], m[1], bb[0], bb[1]); });
    return out;
  });
  // The roads of an away area, drawn over its places: Las Vegas Boulevard down the middle of the Strip's ribbon (main), and the four
  // cross streets everyone steers by, run out a little past each side and named at their west end
  const ROADS = [
    { main: true, pts: [[-115.15383, 36.1505], [-115.15497, 36.1475], [-115.15682, 36.1445], [-115.15878, 36.1415], [-115.16075, 36.1385], [-115.16271, 36.1355], [-115.16467, 36.1325], [-115.16664, 36.1295], [-115.16862, 36.1265], [-115.1705, 36.1235], [-115.17193, 36.1205], [-115.17265, 36.1175], [-115.17287, 36.1145], [-115.17294, 36.1115], [-115.17298, 36.1085], [-115.17297, 36.1055], [-115.17296, 36.1025], [-115.17293, 36.0995], [-115.17291, 36.0965], [-115.17289, 36.0935], [-115.17287, 36.0905], [-115.17285, 36.0875], [-115.17281, 36.0845], [-115.17275, 36.0815], [-115.17273, 36.0795]] },
    { name: 'Sahara', pts: [[-115.1725, 36.1441], [-115.1375, 36.1441]] }, { name: 'Spring Mtn', pts: [[-115.1851, 36.125], [-115.1501, 36.125]] },
    { name: 'Flamingo', pts: [[-115.1884, 36.1147], [-115.1534, 36.1147]] }, { name: 'Tropicana', pts: [[-115.1884, 36.1009], [-115.1534, 36.1009]] },
  ].map(r => { const p = new Path2D(); r.pts.forEach((q, k) => { const [x, y] = proj(q); if (k) p.lineTo(x, y); else p.moveTo(x, y); }); return { main: !!r.main, path: p, name: r.name ? r.name.toUpperCase() : null, lbl: r.name ? proj(r.pts[0]) : null }; });
  const WATER_LBL = [['Pacific Ocean', -122.80, 37.35], ['San Francisco Bay', -122.25, 37.63, .8], ['San Pablo Bay', -122.40, 38.06, .8], ['Suisun Bay', -122.05, 38.08, 1.2], ['Tomales Bay', -122.89, 38.17, 1.2], ['South Bay', -122.06, 37.48, 1.2]].map(([t, lon, lat, kMin]) => ({ t: t.toUpperCase(), p: proj([lon, lat]), kMin: kMin || 0 })); // kMin: the bays are too narrow to name in the whole-Bay view

  // San Francisco's 38 small hoods rarely win a label at Bay Area scale: the city gets one name of its own there
  const SF_LBL = (() => { let w = 0, x = 0, y = 0; HOODS.forEach(h => { if (h.region === 'sf') { w += h.cells; x += h.cx * h.cells; y += h.cy * h.cells; } }); return w ? [x / w, y / w] : null; })();

  // ---- the log's own roads (js/app.js passes them, in map units): the quiet rules, by the map's zoom k (screen px per map unit).
  // "Linear in log k": interpolated on log k between the points, clamped at both ends
  const RD_W = [[0.7, 1.3], [6, 2.2], [20, 3.4], [80, 4.4]], RD_A = [[1, .9], [6, 1]]; // an explored road's width (px) and opacity
  const RD_CASE = [12, 14], RD_ND = [13, 14.5], RD_NAME_K = 14, RD_HIT_K = 6;        // casing fades in over k 12-14; roads not explored yet over 13-14.5; names from 14; taps from 6
  const RD_NAME = 10.5, RD_BEND = .9, RD_GAP = 4, RD_KNOCK = .4, RD_PAD = 2;          // name size, most bend over a name (rad), clearance (px); 40% under names (boxes padded 2)
  const RD_SH = [15, 16], RD_SH_A = .9, RD_SH_ON = 90;                                   // a route shield: its size (phone, desktop px), opacity; only on a road this long on screen (px)
  const byLogK = (pts, k) => { if (!(k > pts[0][0])) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (k <= pts[i][0]) { const a = Math.log(pts[i - 1][0]), t = (Math.log(k) - a) / (Math.log(pts[i][0]) - a); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; } return pts[pts.length - 1][1]; };
  const rampLog = (k, a, b) => k <= a ? 0 : k >= b ? 1 : Math.log(k / a) / Math.log(b / a);
  // a road's lines as one Path2D (map units), each line's points and box, and the whole box: cached by the xy array, which the app
  // keeps while the road's shape is unchanged (a new pin or a rename keeps the drawing)
  const rdGeo = new WeakMap();
  function rdGeoOf(xy) {
    let g = rdGeo.get(xy); if (g) return g;
    const path = new Path2D(), lines = [], box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ln of xy) {
      if (!Array.isArray(ln) || ln.length < 2) continue;
      const p = new Float64Array(ln.length * 2), b = [Infinity, Infinity, -Infinity, -Infinity]; let n = 0;
      for (const q of ln) { const x = q && +q[0], y = q && +q[1]; if (!isFinite(x) || !isFinite(y)) continue; p[n * 2] = x; p[n * 2 + 1] = y; if (n) path.lineTo(x, y); else path.moveTo(x, y); n++; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
      if (n < 2) continue; lines.push({ p, n, box: b }); for (let i = 0; i < 2; i++) { if (b[i] < box[i]) box[i] = b[i]; if (b[i + 2] > box[i + 2]) box[i + 2] = b[i + 2]; }
    }
    g = { path, lines, box }; rdGeo.set(xy, g); return g;
  }
  // the nearest point of segment a-b to p: squared distance
  const segD2 = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + t * dx - px, y = ay + t * dy - py; return x * x + y * y; };
  // does segment a-b touch box b (x0, y0, x1, y1)?
  function segBox(ax, ay, bx, by, x0, y0, x1, y1) {
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return false;
    if ((ax >= x0 && ax <= x1 && ay >= y0 && ay <= y1) || (bx >= x0 && bx <= x1 && by >= y0 && by <= y1)) return true;
    const dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1; // Liang-Barsky
    for (const [pp, qq] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (pp === 0) { if (qq < 0) return false; } else { const r = qq / pp; if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } } }
    return true;
  }

  // ---- palette from CSS variables ----
  const P = {};
  const VARS = { water: '--water', paper: '--paper', dot: '--dot', ink: '--ink', muted: '--muted', land: '--land', landOther: '--land-other', coast: '--coast', wlbl: '--wlbl', steel: '--steel', gg: '--gg', accent: '--accent', want: '--want', label: '--label', labelHalo: '--label-halo', subLine: '--sub-line', face: '--glyph-face', shade: '--glyph-shade', roof: '--glyph-roof', line2: '--line-2', star: '--star', starInk: '--star-ink', road: '--road' };
  function refreshPalette() { const cs = getComputedStyle(document.documentElement); for (const k in VARS) P[k] = cs.getPropertyValue(VARS[k]).trim() || '#888'; }
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbStr = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const mix = (c, t, towards) => c.map((v, i) => v + (towards[i] - v) * t);
  const cssColor = cs => { cs = cs.trim(); if (cs.startsWith('var(')) { const name = cs.slice(4, -1).trim(); return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); } return cs; };

  window.MapView = function (canvas, o) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const stage = canvas.parentElement;
    let W = 1, H = 1, dpr = 1;
    let area = AREAS[0];                           // the area the camera is in (see AREAS)
    const cam = { x: 0, y: 0, w: NX };            // on screen now
    const goal = { x: 0, y: 0, w: NX };           // where smooth zoom is heading
    let mode = 'still';                            // still | smooth | fly | drag | inertia
    let fly = null, vel = { x: 0, y: 0 }, raf = 0, lastT = 0, userMoved = false;
    let lite = false, frameCost = 6;
    const isPhone = () => window.innerWidth <= 880;
    const kNow = () => W / cam.w;
    const supportsLS = 'letterSpacing' in ctx;

    // state from the app
    let region = 'all', sel = -1, selSub = -1, hover = -1, hoverSub = -1, hoverSpot = null, quiz = false, press = -1; // quiz: false, or the app's { pick(i), marks(), top() } (see quizBadges); press: the place a finger is held on
    const colNow = HOODS.map(() => [200, 200, 200]), colTo = HOODS.map(() => [200, 200, 200]); let colAnim = false;
    const lblA = HOODS.map(() => 0), subA = {}, lmA = LANDS.map(() => 0), bridgeLblA = [0], waterLblA = [0], roadLblA = [0], sfA = [0], starA = {};
    const farA = [1]; // how strongly places outside the selected region fade: 1 while the camera is where the app put it, 0 once the user moves it by hand (else the map is grey exactly where they look)
    const markAnim = {}; let me = null, meT0 = 0;
    let hoverPin = null, pinDrag = null, fontRev = 0; // hoverPin: the open road's print under the mouse; pinDrag: a press on one of its prints (see the gestures)
    const selA = {}, spotPop = {}; // selA: how drawn each selection outline is ('h' + place, 's' + place + ':' + section), easing in and out; spotPop: a new spot's dot, popping in
    const measureCache = new Map(); let drawnSpots = [];
    // widths measured before the webfont arrives belong to the fallback face: measure again once it loads
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { measureCache.clear(); fontRev++; dirty = true; kick(); });
    // widths scale linearly with size for a given face, so measure once at 20px and scale
    function measure(text, weight, size) { const key = weight + '|' + text; let w = measureCache.get(key); if (w == null) { ctx.font = `${weight} 20px Figtree, system-ui, sans-serif`; w = ctx.measureText(text).width; if (!document.fonts || document.fonts.status !== 'loading') measureCache.set(key, w); } return w * size / 20; }
    function haloText(text, x, y, size, color) { if (!lite) { const r = Math.max(1, size * .11); ctx.fillStyle = P.labelHalo; for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3; ctx.fillText(text, x + Math.cos(a) * r, y + Math.sin(a) * r); } } ctx.fillStyle = color; ctx.fillText(text, x, y); }
    // the gold star beside a starred label: a vector glyph (same on every platform) with the label halo around it
    function haloStar(x, y, size, halo = true) { const r = size * .5; starPath(ctx, x, y, r); if (halo && !lite) { ctx.strokeStyle = P.labelHalo; ctx.lineWidth = Math.max(2, size * .26); ctx.lineJoin = 'round'; ctx.stroke(); } ctx.fillStyle = P.star; ctx.fill(); }

    // ---- camera helpers ----
    const maxW = (a = area) => Math.max(a.r[2] - a.r[0], (a.r[3] - a.r[1]) * W / H) * 2.2; // zoomed out: the whole area fits either way, with room
    function clampCam(c, a = area) { c.w = clamp(c.w, U * 0.012, maxW(a)); const h = c.w * H / W; c.x = clamp(c.x, a.r[0] - c.w * .55, a.r[2] - c.w * .45); c.y = clamp(c.y, a.r[1] - h * .55, a.r[3] - h * .45); return c; }
    const areaOfView = v => areaAt(v.x + v.w / 2, v.y + v.w * H / W / 2);
    function insets() { return o.insets ? o.insets() : { top: 0, right: 0, bottom: 0, left: 0 }; }
    function fitView(x0, y0, x1, y1, pad, minW) {
      const I = insets(), vw = Math.max(80, W - I.left - I.right), vh = Math.max(80, H - I.top - I.bottom);
      let wVis = Math.max(minW || 0, (x1 - x0) * pad, (y1 - y0) * pad * vw / vh);
      const w = wVis * W / vw, k = W / w, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      return clampCam({ x: cx - (I.left + vw / 2) / k, y: cy - (I.top + vh / 2) / k, w }, areaAt(cx, cy)); // limits of the area the target is in
    }
    function toScreen(x, y) { const k = kNow(); return [(x - cam.x) * k, (y - cam.y) * k]; }
    function toMap(sx, sy) { const k = kNow(); return [cam.x + sx / k, cam.y + sy / k]; }
    function visible(bb, k, m = 0) { return bb[2] > cam.x - m / k && bb[0] < cam.x + (W + m) / k && bb[3] > cam.y - m / k && bb[1] < cam.y + (H + m) / k; }
    function hoodPx(i) { return (BB[i][2] - BB[i][0]) * kNow() * DETAIL[i]; }

    function startFly(to, dur) {
      const ta = areaOfView(to);
      if (ta !== area) { // another area: cut to a view a little wider than the target, same centre, and settle in from there
        area = ta; clampCam(to); const f = 1.45, ar = H / W;
        Object.assign(cam, clampCam({ w: to.w * f, x: to.x - to.w * (f - 1) / 2, y: to.y - to.w * ar * (f - 1) / 2 })); cache.valid = false; dirty = true;
        if (canvas.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) canvas.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
      }
      const from = { x: cam.x, y: cam.y, w: cam.w }; clampCam(to);
      const d = Math.hypot((to.x + to.w / 2) - (from.x + from.w / 2), (to.y + to.w * H / W / 2) - (from.y + from.w * H / W / 2));
      const wArc = Math.max(from.w, to.w, d * 1.1), bump = Math.max(0, Math.log(wArc) - Math.max(Math.log(from.w), Math.log(to.w))) * .9;
      const ratio = Math.abs(Math.log(to.w / from.w)), dist = d / Math.max(from.w, to.w);
      fly = { from, to, t0: now(), dur: dur || clamp(380 + ratio * 160 + dist * 260, 380, 900), bump };
      mode = 'fly'; Object.assign(goal, to); kick();
    }
    function stepFly(t) {
      const e = easeOut(clamp((t - fly.t0) / fly.dur, 0, 1)), f = fly.from, g = fly.to;
      const lw = lerp(Math.log(f.w), Math.log(g.w), e) + fly.bump * Math.sin(Math.PI * e);
      const w = Math.exp(lw), ar = H / W;
      const cx = lerp(f.x + f.w / 2, g.x + g.w / 2, e), cy = lerp(f.y + f.w * ar / 2, g.y + g.w * ar / 2, e);
      cam.x = cx - w / 2; cam.y = cy - w * ar / 2; cam.w = w;
      if (e >= 1) { Object.assign(cam, g); fly = null; mode = 'still'; }
    }
    function zoomAt(sx, sy, factor, instant) { // keep the map point under (sx,sy) fixed
      const base = instant ? cam : goal, k = W / base.w, mx = base.x + sx / k, my = base.y + sy / k;
      const w = clamp(base.w * factor, U * 0.012, maxW()), k2 = W / w; // within the camera's own area
      const n = clampCam({ x: mx - sx / k2, y: my - sy / k2, w });
      if (instant) { Object.assign(cam, n); Object.assign(goal, n); mode = 'drag'; } else { Object.assign(goal, n); if (mode !== 'smooth') { fly = null; mode = 'smooth'; } }
      userMoved = true; kick();
    }
    function panBy(dx, dy) { const k = kNow(); cam.x -= dx / k; cam.y -= dy / k; clampCam(cam); Object.assign(goal, cam); userMoved = true; }

    // ---- the frame loop ----
    let held = false; // the year story has the whole screen (hold, called through the app's mapHold): no frame is drawn or asked for until it lets go
    function kick() { if (!raf && !held) { lastT = now(); raf = requestAnimationFrame(frame); } }
    function frame(t) {
      raf = 0; const dt = Math.min(50, t - lastT || 16); lastT = t;
      let busy = false;
      if (mode === 'fly' && fly) { stepFly(t); busy = true; }
      else if (mode === 'smooth') { const a = 1 - Math.exp(-dt / 90); let d = 0; for (const p of ['x', 'y', 'w']) { const dd = goal[p] - cam[p]; d += Math.abs(dd) / cam.w; cam[p] += dd * a; } if (d < 0.0005) { Object.assign(cam, goal); mode = 'still'; } else busy = true; }
      else if (mode === 'inertia') { const f = Math.exp(-dt / 320); panBy(vel.x * dt, vel.y * dt); vel.x *= f; vel.y *= f; if (Math.hypot(vel.x, vel.y) < 0.02) mode = 'still'; else busy = true; }
      if (colAnim) { const a = 1 - Math.exp(-dt / 140); let left = false; for (let i = 0; i < HOODS.length; i++) { const c = colNow[i], g = colTo[i]; for (let j = 0; j < 3; j++) { const d = g[j] - c[j]; if (Math.abs(d) > 1) { c[j] += d * a; left = true; } else c[j] = g[j]; } } colAnim = left; soft = true; busy = busy || left; }
      const t0 = now();
      const anim = draw(dt);
      const cost = now() - t0; frameCost = frameCost * .8 + cost * .2;
      if (busy) lite = frameCost > 13; else lite = false;
      if (busy || anim || (me && !(o.covered && o.covered()))) raf = requestAnimationFrame(frame); else if (lite) { lite = false; raf = requestAnimationFrame(frame); }
      if (busy && o.onMove) o.onMove();
    }
    // fade a value toward a target; returns true while still moving
    function fade(obj, key, target, dt, ms = 140) { const v = obj[key] || 0; if (Math.abs(target - v) < 0.01) { obj[key] = target; return false; } obj[key] = v + (target - v) * (1 - Math.exp(-dt / ms)); return true; }

    // ---- drawing ----
    const prof = {}; let pt0 = 0; const tick = name => { if (!window.__PROFILE) return; const t = performance.now(); prof[name] = (prof[name] || 0) + (t - pt0); pt0 = t; }; window.__prof = prof;
    // The terrain (land, fills, sections, borders, bridges) is rasterized into an offscreen bitmap a little larger
    // than the viewport. Pans just blit it; zooms re-rasterize when the scale drifts past a small tolerance, and
    // between re-renders the bitmap is scaled, which at ~1% drift is invisible. Labels and markers are always live.
    const tc = document.createElement('canvas'), tctx = tc.getContext('2d', { alpha: false });
    const cache = { valid: false, k: 0, x: 0, y: 0, mw: 0, mh: 0, t: 0, cost: 4 };
    let dirty = true; // something other than the camera changed (colors, selection, region, filters)
    let soft = false; // a fade the terrain draws (the region fade, the colours) has moved since it was drawn: drawn again no more often than a zoom is (minGap), and frames are asked for until its end has been
    const drawnA = new Float64Array(HOODS.length).fill(-1); // each place's o.alphaFor in the terrain as drawn (-1: not in it)
    const alphaMoved = () => !!o.alphaFor && drawnA.some((a, i) => a >= 0 && o.alphaFor(i) !== a); // the app's filters, bookmarks, stamps or explored places now dim another set of places
    function subFactor(i) { if (quiz) return 0; const px = hoodPx(i); let f = smooth(px, 300, 560); if (i === sel) f = Math.max(f, px > (isPhone() ? 110 : 150) ? 1 : 0); return subsOf(i) ? f : 0; }
    let stipKey = '', stipPat = null;
    function stipplePattern(cd) {
      const key = P.dot + '|' + cd; if (key === stipKey && stipPat) return stipPat;
      const t = document.createElement('canvas'), px = Math.max(1, Math.round(5 * cd)); t.width = t.height = px;
      const g = t.getContext('2d'); g.fillStyle = P.dot; g.beginPath(); g.arc(px / 2, px / 2, Math.max(.5, .75 * cd), 0, Math.PI * 2); g.fill();
      stipKey = key; stipPat = tctx.createPattern(t, 'repeat'); return stipPat;
    }
    // the shorelines near a box (map units) as one path: a point nearer than tol to the last one kept is skipped, and so is a segment
    // wholly off one side of the box, so the whole coast costs about what shows of it
    function shore(x0, y0, x1, y1, tol) {
      const path = new Path2D();
      for (const { p, box } of SHORE) {
        if (box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1) continue;
        let ax = p[0], ay = p[1], open = false;
        for (let i = 2, n = p.length; i < n; i += 2) {
          const x = p[i], y = p[i + 1]; if (i < n - 2 && (x - ax) * (x - ax) + (y - ay) * (y - ay) < tol * tol) continue; // (a line's last point always stays)
          if ((ax < x0 && x < x0) || (ax > x1 && x > x1) || (ay < y0 && y < y0) || (ay > y1 && y > y1)) open = false; else { if (!open) path.moveTo(ax, ay); path.lineTo(x, y); open = true; }
          ax = x; ay = y;
        }
      }
      return path;
    }
    function renderTerrain(k) {
      // slow devices get a lower-resolution terrain bitmap (labels stay crisp: they are drawn live)
      const cd = cache.cost > 60 ? Math.min(dpr, 1) : cache.cost > 28 ? Math.min(dpr, 1.5) : dpr;
      const mw = Math.round(Math.min(W * .22, 200)), mh = Math.round(Math.min(H * .22, 200));
      const cw = Math.round((W + 2 * mw) * cd), ch = Math.round((H + 2 * mh) * cd);
      if (tc.width !== cw || tc.height !== ch) { tc.width = cw; tc.height = ch; }
      const x = cam.x - mw / k, y = cam.y - mh / k, c = tctx;
      c.setTransform(cd, 0, 0, cd, 0, 0); c.fillStyle = P.water; c.fillRect(0, 0, W + 2 * mw, H + 2 * mh);
      c.setTransform(k * cd, 0, 0, k * cd, -x * k * cd, -y * k * cd);
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.fillStyle = P.landOther; c.fill(FAR_LAND); c.fill(OTHER);
      // stipple on the land outside the places: a fixed 5 px screen pitch whatever the zoom, like a printed atlas
      c.save(); const stip = new Path2D(); stip.addPath(FAR_LAND); stip.addPath(OTHER); c.clip(stip); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = stipplePattern(cd); c.fillRect(0, 0, tc.width, tc.height); c.restore();
      c.setTransform(k * cd, 0, 0, k * cd, -x * k * cd, -y * k * cd); c.fillStyle = P.water; c.fill(WATER); tick('t-other');
      const x1 = x + (W + 2 * mw) / k, y1 = y + (H + 2 * mh) / k, off = 10 / k;
      c.strokeStyle = P.coast; for (const [wpx, a, tol] of [[14, .05, 2], [8, .08, 1], [3, .16, .5]]) { c.globalAlpha = a; c.lineWidth = wpx / k; c.stroke(shore(x - off, y - off, x1 + off, y1 + off, tol / k)); } c.globalAlpha = 1; tick('t-halo'); // tol (px): the wider and fainter the stroke, the coarser its line may be
      const vis = [], subF = [], gold = hex2rgb(P.star); drawnA.fill(-1);
      for (let i = 0; i < HOODS.length; i++) { const bb = BB[i]; if (bb[2] < x || bb[0] > x1 || bb[3] < y || bb[1] > y1) continue; vis.push(i); subF[i] = subFactor(i); }
      for (const i of vis) {
        const far = region !== 'all' && HOODS[i].region !== region && i !== sel;
        const a = (drawnA[i] = o.alphaFor ? o.alphaFor(i) : 1) * (far ? lerp(1, .32, farA[0]) : 1);
        c.globalAlpha = a; c.fillStyle = rgbStr(colNow[i]); c.fill(PATH[i]);
        if (subF[i] > 0.01) { const cells = subsOf(i), base = colNow[i], white = [255, 255, 255], black = [20, 30, 40]; c.globalAlpha = a * subF[i]; clipTo(c, i, () => cells.forEach((cell, j) => { const m = j % 3; c.fillStyle = rgbStr(cell.star ? mix(base, .12, gold) : m === 0 ? mix(base, .09, white) : m === 1 ? base : mix(base, .07, black)); c.fill(cell.path); })); }
      }
      tick('t-fills'); c.strokeStyle = P.paper; c.lineWidth = 1 / k;
      for (const i of vis) { const far = region !== 'all' && HOODS[i].region !== region; c.globalAlpha = far ? lerp(.9, .35, farA[0]) : .9; c.stroke(PATH[i]); }
      c.strokeStyle = P.subLine; c.lineWidth = .8 / k;
      for (const i of vis) if (subF[i] > 0.01) { c.globalAlpha = subF[i] * .9; clipTo(c, i, () => subsOf(i).forEach(cell => c.stroke(cell.path))); }
      // starred sections: a gold band just inside the cell edge, with a dark-gold rim, so it reads on any base colour
      for (const i of vis) if (STAR[i] && subF[i] > 0.01) { c.globalAlpha = subF[i]; clipTo(c, i, () => subsOf(i).forEach(cell => { if (!cell.star) return; c.save(); c.clip(cell.path); c.strokeStyle = P.star; c.lineWidth = 6 / k; c.stroke(cell.path); c.strokeStyle = P.starInk; c.lineWidth = 2 / k; c.stroke(cell.path); c.restore(); })); }
      for (const r of ROADS) { c.globalAlpha = r.main ? .85 : .4; c.strokeStyle = r.main ? P.paper : P.muted; c.lineWidth = r.main ? Math.min(3 / k, .2) : Math.min(1.2 / k, .1); c.stroke(r.path); } // px widths, never wider than the road itself
      c.globalAlpha = 1; tick('t-borders');
      for (const b of BRIDGES) {
        const col = b.gg ? P.gg : P.steel; c.strokeStyle = col;
        c.lineWidth = 3 / k; c.stroke(b.deck); c.strokeStyle = P.paper; c.lineWidth = 1 / k; c.stroke(b.deck);
        c.strokeStyle = col; c.lineWidth = 2.6 / k; c.stroke(b.towers); c.lineWidth = 1.4 / k; c.stroke(b.cable); c.lineWidth = 1.6 / k; c.stroke(b.humps);
        c.globalAlpha = .55; c.lineWidth = .8 / k; c.stroke(b.hang); c.globalAlpha = 1;
      }
      tick('t-bridges'); Object.assign(cache, { valid: true, k, x, y, mw, mh, cd, t: now() }); dirty = soft = false;
    }
    // ---- prints: past k 16 a spot with a photo shows its first photo as a small print (a white edge, a soft shadow, a tilt from its
    // id) in place of its dot. o.spotPhoto(id, inView) gives { d, n }: d the photo as a data URL js/photos.js already checked ('' while
    // it loads), n how many photos; inView lets the app ask for the list. A print whose box would overlap one already placed (the open
    // or hovered spot first, then by id) stays a dot; spots just off screen take part, so a pan never reshuffles what is in view. Each
    // photo is decoded once (one Image) into a cropped square, and drawn once into a sprite that every frame only copies.
    const PR_EDGE = 3, PR_HOT = 1.12, PR_GAP = 4, PR_PAPER = '#fdfbf6', DEG = Math.PI / 180;
    const prSide = () => isPhone() ? 42 : 50; // the photo's side, inside its edge
    const isData = d => typeof d === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(d); // what js/photos.js keeps, checked again: never a remote URL
    const tilts = new Map(), tiltOf = id => { let t = tilts.get(id); if (t == null) { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h >>>= 0; t = (h & 1 ? 1 : -1) * (1.5 + (h >>> 1) % 1000 / 999 * 4.5) * DEG; tilts.set(id, t); } return t; }; // 1.5 to 6 degrees either way, from the id: the same every frame and every session
    const printA = Object.create(null), tex = new Map(); let texKey = '', prFrame = 0, hotTex = []; // printA: each print's own fade (a photo arriving, a print winning or losing its room); tex: spot id -> { d, st: 0 decoding | 1 ready | -1 not an image, sq, spr, hot, used }
    function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function makePrint(sq, tilt, sc, two) { // the print in device pixels, centred on the canvas; two: a blank print behind it, turned a little further
      const S = prSide() * sc, T = S / 2 + PR_EDGE * sc, back = tilt + Math.sign(tilt) * 6 * DEG, half = T * (Math.abs(Math.cos(back)) + Math.abs(Math.sin(back))) + 13 * sc; // room for the back print's offset and the shadow
      const px = 2 * Math.ceil(half * dpr), c = document.createElement('canvas'); c.width = c.height = px;
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, px / 2, px / 2); g.fillStyle = PR_PAPER;
      if (two) { g.save(); g.translate(2 * sc * Math.sign(tilt), sc); g.rotate(back); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4 * sc * dpr; g.shadowOffsetY = sc * dpr; rrect(g, -T, -T, 2 * T, 2 * T, 3 * sc); g.fill(); g.restore(); }
      g.rotate(tilt); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 7 * sc * dpr; g.shadowOffsetY = 2 * sc * dpr; rrect(g, -T, -T, 2 * T, 2 * T, 3 * sc); g.fill(); // shadow offsets ignore the rotation: it always falls down
      g.shadowColor = 'transparent'; g.imageSmoothingQuality = 'high'; g.drawImage(sq, -S / 2, -S / 2, S, S);
      return c;
    }
    function printTex(id, p) { // a spot's photo, decoded once into a centre-cropped square (st 1; st 0 while it decodes, then it asks for a frame): null when it is not an image
      const key = prSide() + '|' + dpr; if (key !== texKey) { tex.clear(); hotTex = []; texKey = key; }
      let t = tex.get(id);
      if (!t || t.d !== p.d) {
        if (!isData(p.d)) return null;
        const me = t = { d: p.d, st: 0, sq: null, spr: null, two: false, hot: null, hotTwo: false, used: prFrame }, img = new Image(); tex.set(id, t);
        img.src = p.d;
        (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; })).then(() => {
          if (tex.get(id) !== me) return; const w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h); if (!m) { me.st = -1; return; }
          const q = Math.ceil(prSide() * PR_HOT * dpr), c = document.createElement('canvas'); c.width = c.height = q; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
          g.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, q, q); me.sq = c; me.st = 1; img.src = ''; kick();
        }, () => { me.st = -1; });
        if (tex.size > 150) { const old = [...tex].filter(([, v]) => v.used < prFrame).sort((a, b) => a[1].used - b[1].used); for (const [k] of old.slice(0, tex.size - 100)) tex.delete(k); } // the least recently drawn go
      }
      t.used = prFrame; return t.st === -1 ? null : t;
    }
    function spriteOf(t, tilt, two, hot) { // the hovered or open print's larger sprite is kept for the last few only
      if (!hot) { if (!t.spr || t.two !== two) { t.spr = makePrint(t.sq, tilt, 1, two); t.two = two; } return t.spr; }
      if (!t.hot || t.hotTwo !== two) { t.hot = makePrint(t.sq, tilt, PR_HOT, two); t.hotTwo = two; hotTex = hotTex.filter(x => x !== t); hotTex.push(t); if (hotTex.length > 4) hotTex.shift().hot = null; }
      return t.hot;
    }
    function placePrints(spots, openSpot, f, placed, dt) { // sets sp._p on each print in view and reserves the box of each that won its room
      const T = prSide() / 2 + PR_EDGE, m = 2 * (2 * T + PR_GAP) + 20, cand = [], live = new Set(), won = []; let anim = false; prFrame++;
      for (const sp of spots) {
        if (sp.status === 'pending') continue;
        const [sx, sy] = toScreen(sp.x, sp.y); if (sx < -m || sx > W + m || sy < -m || sy > H + m) continue;
        const near = sx >= -20 && sx <= W + 20 && sy >= -20 && sy <= H + 20; // in view, as the spots pass counts it
        const p = o.spotPhoto(sp.id, near), t = p && p.d ? printTex(sp.id, p) : null; if (!t) continue;
        const tilt = tiltOf(sp.id); cand.push({ sp, sx, sy, t, tilt, e: T * (Math.abs(Math.cos(tilt)) + Math.abs(Math.sin(tilt))), two: p.n > 1, near });
      }
      const rank = c => c.sp.id === openSpot ? 0 : c.sp.id === hoverSpot ? 1 : 2;
      cand.sort((a, b) => rank(a) - rank(b) || (a.sp.id < b.sp.id ? -1 : a.sp.id > b.sp.id ? 1 : 0));
      for (const c of cand) {
        const id = c.sp.id, b = [c.sx - c.e, c.sy - c.e, c.sx + c.e, c.sy + c.e]; // the tilted print's bounds
        const ok = !won.some(q => b[0] < q[2] + PR_GAP && b[2] > q[0] - PR_GAP && b[1] < q[3] + PR_GAP && b[3] > q[1] - PR_GAP); if (ok) won.push(b);
        live.add(id); const ready = c.t.st === 1; anim = fade(printA, id, ok && ready ? 1 : 0, dt, 120) || anim; // one still decoding keeps its turn in the order (its room in won) but is not drawn and reserves no label room
        const a = f * printA[id]; if (!ready || !c.near || (a < .01 && !ok)) continue;
        const s = id === openSpot ? PR_HOT : 1, box = [c.sx - c.e * s, c.sy - c.e * s, c.sx + c.e * s, c.sy + c.e * s]; box.own = id; // the open print's box is its larger size; a hovered one's is not, so hovering never moves a label
        const on = ok && a >= .3; // placed (its box reserved, in place of its dot and name) only once it is seen, as hit testing counts it; fainter, it is drawn over a dot that keeps its name
        c.sp._p = { x: c.sx, y: c.sy, tilt: c.tilt, h: T, a, won: on, t: c.t, two: c.two, box, ny: c.sy + c.e * (id === openSpot || id === hoverSpot ? PR_HOT : 1) + 10 }; // ny: the middle of a name under it
        if (on) placed.push(box);
      }
      for (const id in printA) if (!live.has(id)) delete printA[id];
      return anim;
    }
    function drawPrints(spots, openSpot, font, size, tx, ty) { // above every dot; the hovered or open print last and larger, its name under it
      const hot = sp => sp._p.won && (sp.id === hoverSpot || sp.id === openSpot), top = [];
      ctx.setTransform(1, 0, 0, 1, 0, 0); // sprites land on whole device pixels: crisp
      for (let pass = 0; pass < 2; pass++) for (const sp of spots) {
        const p = sp._p; if (!p || !sp._s || hot(sp) !== (pass === 1)) continue; if (pass) top.push(sp);
        const c = spriteOf(p.t, p.tilt, p.two, pass === 1); ctx.globalAlpha = p.a; ctx.drawImage(c, Math.round(p.x * dpr + tx) - c.width / 2, Math.round(p.y * dpr + ty) - c.height / 2);
      }
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty); ctx.textAlign = 'center'; ctx.font = font;
      for (const sp of top) if (sp.name) { ctx.globalAlpha = sp._p.a; haloText(sp.name, sp._p.x, sp._p.ny, size, P.label); }
      ctx.globalAlpha = 1;
    }
    // ---- roads: the log's own (o.roads(): [{ id, xy, been, name, len }], map units; the app keeps the array until a road changes) ----
    // Drawn live in every frame, after the terrain and the live strokes, under every label, flag, landmark, dot and print, with the quiet
    // rules (RD_*): explored roads at every zoom, a hairline far out and fuller close in, a paper casing from k 12; roads not explored
    // yet only from k 13, thinner and lighter; the open road (o.selectedRoad()) always, explored style, bolder, with its casing, above
    // the others. Inside every place, section and SAN FRANCISCO name (the boxes of the frame before, padded) a road shows at 40%: the
    // terrain is drawn again there at 60% over it, then the live strokes. Each road is stroked from a path in screen px (rdScreen).
    const NONE = [], rdSt = new WeakMap(), rdVis = []; let rdSel = null;
    let lblPrev = [], lblNext = [], lblOn = false; // place, section and SAN FRANCISCO name boxes [x0, y0, x1, y1, ...] in screen px: the frame before's, this frame's
    function roadsFrame(k) { // the roads drawn this frame: rdVis (by the zoom rules, on screen), rdSel (the open road); false when none
      rdVis.length = 0; rdSel = null;
      const roads = !quiz && o.roads ? o.roads() : NONE;
      if (roads && roads.length) {
        const sel = o.selectedRoad ? o.selectedRoad() : null, nd = rampLog(k, RD_ND[0], RD_ND[1]);
        for (const r of roads) {
          if (!r || !Array.isArray(r.xy)) continue;
          let v = rdSt.get(r); if (!v) { v = { r, g: rdGeoOf(r.xy), runs: null }; rdSt.set(r, v); }
          if (!v.g.lines.length || !visible(v.g.box, k, 12)) continue;
          if (r.id != null && r.id === sel) rdSel = v; else if (r.been || nd > 0) rdVis.push(v);
        }
      }
      lblOn = rdVis.length > 0 || !!rdSel; return lblOn;
    }
    const rdWidth = (v, k) => { const w = byLogK(RD_W, k); return v === rdSel ? Math.max(2.6, w * 1.25) : v.r.been ? w : w * .6; };
    // a road as drawn this frame, in screen px: a point under RD_TOL px from the last one kept is skipped, and a segment wholly off one
    // side of the screen is left out, so a road of very many points (a stored road holds up to 20,000, all of them 250,000: js/app.js)
    // costs about one segment per pixel it covers on screen. Kept while the camera and the size are the same (frames that only redraw)
    const RD_TOL = .35, RD_OFF = 12;
    function rdScreen(v, k) {
      const c = v.sc; if (c && c.k === k && c.x === cam.x && c.y === cam.y && c.W === W && c.H === H) return c.path;
      const path = new Path2D(), x0 = cam.x, y0 = cam.y, lo = -RD_OFF, hx = W + RD_OFF, hy = H + RD_OFF;
      for (const ln of v.g.lines) {
        if (!visible(ln.box, k, RD_OFF)) continue;
        const p = ln.p, n = ln.n; let open = false, lx = 0, ly = 0, px = 0, py = 0, pc = 0;
        for (let i = 0; i < n; i++) {
          const x = (p[i * 2] - x0) * k, y = (p[i * 2 + 1] - y0) * k, oc = (x < lo ? 1 : x > hx ? 2 : 0) | (y < lo ? 4 : y > hy ? 8 : 0);
          if (i) {
            if (oc & pc) open = false; // off the screen on one side, both ends: left out (the next stretch on screen starts again from its first point)
            else { if (!open) { path.moveTo(px, py); lx = px; ly = py; open = true; } if (i === n - 1 || oc || Math.abs(x - lx) + Math.abs(y - ly) >= RD_TOL) { path.lineTo(x, y); lx = x; ly = y; } }
          }
          px = x; py = y; pc = oc;
        }
      }
      v.sc = { k, x: cam.x, y: cam.y, W, H, path }; return path;
    }
    function strokeRoads(k, mul, tx, ty) { // in screen px (rdScreen); mul: the knock-back
      const w = byLogK(RD_W, k), a = byLogK(RD_A, k), cs = rampLog(k, RD_CASE[0], RD_CASE[1]), nd = rampLog(k, RD_ND[0], RD_ND[1]);
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (let grp = 0; grp < 2; grp++) { // not explored under explored; all casings, then all lines
        const been = grp === 1, lw = been ? w : w * .6, la = been ? a : .6 * nd; let any = false;
        for (const v of rdVis) if (!!v.r.been === been) { any = true; break; }
        if (!any || la <= 0) continue;
        if (cs > 0) { ctx.globalAlpha = mul * cs * (been ? .85 : .6 * nd); ctx.strokeStyle = P.paper; ctx.lineWidth = lw + 2.5; for (const v of rdVis) if (!!v.r.been === been) ctx.stroke(rdScreen(v, k)); }
        ctx.globalAlpha = mul * la; ctx.strokeStyle = P.road; ctx.lineWidth = lw; for (const v of rdVis) if (!!v.r.been === been) ctx.stroke(rdScreen(v, k));
      }
      if (rdSel) { const lw = Math.max(2.6, w * 1.25), sp = rdScreen(rdSel, k); ctx.globalAlpha = mul * .85; ctx.strokeStyle = P.paper; ctx.lineWidth = lw + 2.5; ctx.stroke(sp); ctx.globalAlpha = mul * a; ctx.strokeStyle = P.road; ctx.lineWidth = lw; ctx.stroke(sp); }
      ctx.globalAlpha = 1;
    }
    function drawRoads(k, ox, oy, bw, bh, tx, ty) {
      strokeRoads(k, 1, tx, ty);
      const B = lblPrev; if (!B.length) return;
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, tx, ty); ctx.beginPath(); for (let i = 0; i < B.length; i += 4) ctx.rect(B[i], B[i + 1], B[i + 2] - B[i], B[i + 3] - B[i + 1]); ctx.clip();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1 - RD_KNOCK; ctx.drawImage(tc, ox, oy, bw, bh); ctx.globalAlpha = 1; // the same pixels as the frame's own terrain: the roads there end at 40% exactly
      liveStrokes(k, tx, ty); ctx.restore();
    }
    const lblBox = (b, a, dy = 0) => { if (lblOn && a > .3 && b) lblNext.push(b[0] - RD_PAD, b[1] + dy - RD_PAD, b[2] + RD_PAD, b[3] + dy + RD_PAD); };
    const rnGhost = []; // the big faint watermark names (not reserved: other names may sit on them), which road names keep clear of too
    function lblSettle() { // the boxes this frame's roads used against the ones drawn now: one more frame when they differ, so the picture at rest is right
      let same = lblPrev.length === lblNext.length; for (let i = 0; same && i < lblNext.length; i++) if (Math.abs(lblPrev[i] - lblNext[i]) > .5) same = false;
      const t = lblPrev; lblPrev = lblNext; lblNext = t; lblNext.length = 0; return !same;
    }
    // a road's lines on screen: the runs of consecutive segments that come near the screen, with their lengths ([] when far off)
    function screenRuns(g, k) {
      const runs = [], m = 40, X0 = -m, Y0 = -m, X1 = W + m, Y1 = H + m;
      for (const ln of g.lines) {
        if (!visible(ln.box, k, m)) continue;
        const p = ln.p; let run = null;
        for (let i = 1; i < ln.n; i++) {
          const ax = (p[i * 2 - 2] - cam.x) * k, ay = (p[i * 2 - 1] - cam.y) * k, bx = (p[i * 2] - cam.x) * k, by = (p[i * 2 + 1] - cam.y) * k;
          const near = !(Math.max(ax, bx) < X0 || Math.min(ax, bx) > X1 || Math.max(ay, by) < Y0 || Math.min(ay, by) > Y1);
          if (!near) { run = null; continue; }
          if (!run) { run = { xs: [ax], ys: [ay], on: 0 }; runs.push(run); }
          run.xs.push(bx); run.ys.push(by);
          if (!(Math.max(ax, bx) < 0 || Math.min(ax, bx) > W || Math.max(ay, by) < 0 || Math.min(ay, by) > H)) run.on += Math.hypot(bx - ax, by - ay);
        }
      }
      for (const r of runs) { const n = r.xs.length, c = new Float64Array(n); for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(r.xs[i] - r.xs[i - 1], r.ys[i] - r.ys[i - 1]); r.c = c; r.L = c[n - 1]; }
      return runs;
    }
    const runAt = (r, s, out) => { const c = r.c, n = c.length; s = s < 0 ? 0 : s > r.L ? r.L : s; let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= s) lo = mid; else hi = mid; } const t = c[hi] > c[lo] ? (s - c[lo]) / (c[hi] - c[lo]) : 0; out[0] = r.xs[lo] + (r.xs[hi] - r.xs[lo]) * t; out[1] = r.ys[lo] + (r.ys[hi] - r.ys[lo]) * t; return out; };
    const RA = [0, 0], RB = [0, 0], RC = [0, 0], RD = [0, 0];
    const runAng = (r, s) => { runAt(r, s - 5, RC); runAt(r, s + 5, RD); return Math.atan2(RD[1] - RC[1], RD[0] - RC[0]); };
    const hitBoxes = (x0, y0, x1, y1, list, gap, from = 0) => { for (let i = from; i < list.length; i++) { const q = list[i]; if (x0 < q[2] + gap && x1 > q[0] - gap && y0 < q[3] + gap && y1 > q[1] - gap) return true; } return false; };

    // ---- road names: from k 14, the explored roads' and the open road's, Figtree 600 10.5 px in the road colour on a 3 px paper halo, set
    // along the line on a stretch that bends at most 0.9 rad over the name, upright, 4 px clear of every reserved box (placed) and of the
    // other road names: the road's lines longest on screen first; failing that, level beside the road at the first clear point outward
    // from the middle of its on-screen part, off every road; failing that, no name. Laid out again only when the camera, the roads or the
    // reserved boxes change; each name reserves its glyphs' boxes
    let rnList = NONE, rnFrom = 0; const rnK = [];
    function roadNames(k, placed, tx, ty) {
      rnFrom = placed.length;
      if (k < RD_NAME_K || !lblOn) { rnList = NONE; return; }
      let h = 0; for (const b of placed.concat(rnGhost)) h = (h * 31 + Math.round(b[0] * 2) * 7 + Math.round(b[1] * 2) * 13 + Math.round(b[2] * 2) * 3 + Math.round(b[3] * 2)) % 1000000007;
      const roads = o.roads(), key = [cam.x, cam.y, cam.w, W, H, h, fontRev, rdSel ? rdSel.r : null, roads, rdVis.length, !o.roadShields || o.roadShields()];
      let same = rnK.length === key.length; for (let i = 0; same && i < key.length; i++) if (rnK[i] !== key[i]) same = false;
      if (!same) { rnK.length = 0; rnK.push(...key); rnList = layoutNames(k, placed); }
      for (const rec of rnList) { for (const b of rec.boxes) placed.push(b); if (rec.sh) placed.push(rec.sh.box); }
      if (!rnList.length) return;
      ctx.font = `600 ${RD_NAME}px Figtree, system-ui, sans-serif`; if (supportsLS) ctx.letterSpacing = '0px'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = P.paper; ctx.fillStyle = P.road;
      for (const rec of rnList) {
        if (rec.level) { ctx.setTransform(dpr, 0, 0, dpr, tx, ty); ctx.textAlign = rec.align; ctx.strokeText(rec.text, rec.x, rec.y); ctx.fillText(rec.text, rec.x, rec.y); continue; }
        ctx.textAlign = 'center'; const q = rec.q;
        for (let i = 0; i < rec.ch.length; i++) { const c = Math.cos(q[i * 3 + 2]), s = Math.sin(q[i * 3 + 2]); ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, dpr * q[i * 3] + tx, dpr * q[i * 3 + 1] + ty); ctx.strokeText(rec.ch[i], 0, 0); ctx.fillText(rec.ch[i], 0, 0); }
      }
      for (const rec of rnList) { const sh = rec.sh, spr = sh && shSprite(sh.net, sh.ref, sh.px); if (!spr) continue; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = RD_SH_A; ctx.drawImage(spr, Math.round(sh.x * dpr + tx - spr.width / 2), Math.round(sh.y * dpr + ty - spr.height / 2)); ctx.globalAlpha = 1; }
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty);
    }
    function layoutNames(k, placed) {
      const out = [], nb = [], all = rdSel ? rdVis.concat([rdSel]) : rdVis.slice(), sz = RD_NAME, off = sz * .95, hh = sz * .6, shOn = !o.roadShields || !!o.roadShields();
      for (const v of all) v.runs = screenRuns(v.g, k);
      const named = all.filter(v => (v === rdSel || v.r.been) && typeof v.r.name === 'string' && v.r.name).map(v => ({ v, on: v.runs.reduce((s, r) => s + r.on, 0) })).filter(x => x.on > 40).sort((a, b) => (b.v === rdSel) - (a.v === rdSel) || b.on - a.on);
      const clear = (x0, y0, x1, y1) => x0 >= 2 && y0 >= 2 && x1 <= W - 2 && y1 <= H - 2 && !hitBoxes(x0, y0, x1, y1, placed, RD_GAP) && !hitBoxes(x0, y0, x1, y1, nb, RD_GAP) && !hitBoxes(x0, y0, x1, y1, rnGhost, RD_GAP);
      for (const { v } of named) {
        const text = v.r.name, ch = Array.from(text), cw = ch.map(c => measure(c, 600, sz) + sz * .02), tw = cw.reduce((s, x) => s + x, 0);
        let rec = null, sr = null; // sr: the run the name is set along
        // along the line: the straightest clear stretch of the longest on-screen run that has one. A glyph sits 0.95 of the size off
        // the line (above it as read, else below), turned with it; rev: the stretch runs right to left, so the name is set from its far end
        const glyphs = (r, s, rev, side, emit) => { let acc = 0; for (let i = 0; i < ch.length; i++) { const u = rev ? s + tw - (acc + cw[i] / 2) : s + acc + cw[i] / 2; acc += cw[i]; runAt(r, u, RA); const a = runAng(r, u) + (rev ? Math.PI : 0), sn = Math.sin(a), cs = Math.cos(a), x = RA[0] + sn * off * side, y = RA[1] - cs * off * side, ex = Math.abs(cs) * cw[i] / 2 + Math.abs(sn) * hh, ey = Math.abs(sn) * cw[i] / 2 + Math.abs(cs) * hh; if (emit(i, x, y, a, ex, ey) === false) return false; } return true; };
        for (const r of v.runs.slice().sort((a, b) => b.on - a.on)) {
          if (r.L < tw + 8 || r.on < 40) continue;
          let best = Infinity, bs = -1, brev = false, bside = 1;
          for (let s = 4; s + tw <= r.L - 4; s += 3) {
            runAt(r, s + tw / 2, RA); if (RA[0] < 8 || RA[0] > W - 8 || RA[1] < 8 || RA[1] > H - 8) continue;
            let bend = 0, prev = runAng(r, s); const lim = Math.min(best, RD_BEND);
            for (let u = 6; u <= tw && bend <= lim; u += 6) { const a = runAng(r, s + u); let d = Math.abs(a - prev); if (d > Math.PI) d = 2 * Math.PI - d; bend += d; prev = a; }
            if (bend > RD_BEND || bend >= best) continue;
            runAt(r, s, RA); const xa = RA[0]; runAt(r, s + tw, RB); const rev = RB[0] < xa;
            const side = [1, -1].find(sd => glyphs(r, s, rev, sd, (i, x, y, a, ex, ey) => clear(x - ex, y - ey, x + ex, y + ey))); if (!side) continue;
            best = bend; bs = s; brev = rev; bside = side; if (best < .03) break;
          }
          if (bs < 0) continue;
          const q = new Float64Array(ch.length * 3), boxes = [];
          glyphs(r, bs, brev, bside, (i, x, y, a, ex, ey) => { q[i * 3] = x; q[i * 3 + 1] = y; q[i * 3 + 2] = a; boxes.push([x - ex, y - ey, x + ex, y + ey]); });
          rec = { id: v.r.id, text, ch, q, boxes, level: false, s0: bs, tw }; sr = r; break;
        }
        if (!rec) { // level, beside the road, outward from the middle of its on-screen part, off every road
          const lw = measure(text, 600, sz) + 2, lh = sz * 1.3, pts = [];
          for (const r of v.runs) for (let i = 0; i < r.xs.length; i++) if (r.xs[i] > 20 && r.xs[i] < W - 20 && r.ys[i] > 20 && r.ys[i] < H - 20) pts.push([r.xs[i], r.ys[i]]);
          if (pts.length) {
            const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
            pts.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
            const onRoad = (x0, y0, x1, y1) => { for (const u of all) for (const r of u.runs) for (let i = 1; i < r.xs.length; i++) if (segBox(r.xs[i - 1], r.ys[i - 1], r.xs[i], r.ys[i], x0 - 3, y0 - 3, x1 + 3, y1 + 3)) return true; return false; };
            search: for (let i = 0; i < pts.length; i += 2) { const [x, y] = pts[i]; for (const al of ['left', 'right']) { const bx = al === 'left' ? x + 8 : x - 8, b = al === 'left' ? [bx, y - lh / 2, bx + lw, y + lh / 2] : [bx - lw, y - lh / 2, bx, y + lh / 2]; if (b[0] < 6 || b[2] > W - 6 || !clear(b[0], b[1], b[2], b[3]) || onRoad(b[0], b[1], b[2], b[3])) continue; rec = { id: v.r.id, text, level: true, align: al, x: bx, y, boxes: [b] }; break search; } }
          }
        }
        if (rec) { out.push(rec); for (const b of rec.boxes) nb.push(b); const sh = shOn && v.r.ref ? placeShield(v, rec, sr, clear) : null; if (sh) { rec.sh = sh; nb.push(sh.box); } }
      }
      return out;
    }
    // ---- a named road's route shield (net, ref on o.roads()' entries; js/roads.js shieldArt: the real sign, never its legend here): one
    // small shield on its own line, only with its name and only on a road at least 90 px long on screen: just before the name, else just
    // after it, else a third or two thirds along its longest run on screen, clear of every reserved box, every road name and its own. A
    // three-digit sign is wider than tall, so the box is its own width by its height. It takes no taps (roadAt reads the lines only)
    function placeShield(v, rec, run, clear) {
      if (v.runs.reduce((s, r) => s + r.on, 0) < RD_SH_ON) return null;
      const a = window.Roads && Roads.shieldArt ? Roads.shieldArt(v.r.net, v.r.ref, false) : null; if (!a) return null;
      const px = RD_SH[isPhone() ? 0 : 1], hh = px / 2 + 1, hw = px * a.w / a.h / 2 + 1, r = run || v.runs.slice().sort((a, b) => b.on - a.on)[0]; if (!r) return null;
      const own = (x0, y0, x1, y1) => hitBoxes(x0, y0, x1, y1, rec.boxes, 3);
      const at = run ? [rec.s0 - 10 - hw, rec.s0 + rec.tw + 10 + hw, r.L / 3, r.L * 2 / 3] : [r.L / 3, r.L * 2 / 3, r.L / 2];
      for (const s of at) {
        if (s < hw || s > r.L - hw) continue; runAt(r, s, RA); const x = RA[0], y = RA[1], b = [x - hw, y - hh, x + hw, y + hh];
        if (b[0] < 6 || b[1] < 6 || b[2] > W - 6 || b[3] > H - 6 || own(b[0], b[1], b[2], b[3]) || !clear(b[0], b[1], b[2], b[3])) continue;
        return { net: v.r.net, ref: v.r.ref, px, x, y, box: b };
      }
      return null;
    }
    const shTex = new Map(); // a shield's sprite at its height and the screen's pixel ratio, drawn once: filled paths, no font
    function shSprite(net, ref, px) {
      const a = window.Roads && Roads.shieldArt ? Roads.shieldArt(net, ref, false) : null; if (!a) return null;
      const key = net + ' ' + ref + ' ' + px + ' ' + dpr; let c = shTex.get(key); if (c) return c;
      if (shTex.size > 64) shTex.clear();
      const n = Math.ceil(px * dpr), cw = Math.ceil(n * a.w / a.h), k = n / (a.h + 12), g = (c = document.createElement('canvas')).getContext('2d'); c.width = cw; c.height = n;
      g.translate((cw - (a.w + 12) * k) / 2, 0); g.scale(k, k); g.translate(6, 6); // the sign's box padded by 6 for its edge, as the page's SVG
      for (const p of a.parts) { const path = new Path2D(p.d); g.save(); if (p.t) g.transform(p.t[0], 0, 0, p.t[1], p.t[2], p.t[3]); g.fillStyle = p.fill; g.fill(path, p.rule || 'nonzero'); if (p.edge) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 10; g.stroke(path); } g.restore(); }
      shTex.set(key, c); return c;
    }

    // ---- the open road's photos as pinned prints (o.roadPins(): [{ pid, x, y, placed }], map units; o.roadPhoto(pid): { d }). Once
    // the open road is at least 120 px long on screen (or wholly on screen and at least 60 px long), each pin is the map's small tilted print (printTex and makePrint, as a spot's),
    // held off its point on a stem to an ink dot on the road at the exact point. Each print tries the positions round its point (either
    // side of the road, square to it first) and takes the first that keeps off the road's own lines, the other prints and dots, and the
    // floating chrome (o.occluders()); where every position touches the road it takes the one that touches least, and with no position
    // at all only its dot shows. Prints and dots reserve their boxes before the names. A pin not placed yet (placed false: the middle of
    // the measuring line) has a dashed accent edge and a slow pulse ring at its point. The hovered or dragged print draws last, larger.
    let pinL = NONE; const plK = []; let rdSamp = new Float64Array(512), rdSampN = 0;
    const pinTex = pid => { const p = o.roadPhoto ? o.roadPhoto(pid) : null; return p && p.d ? printTex('r:' + pid, p) : null; };
    const pinHot = e => e.pid === hoverPin || !!(pinDrag && pinDrag.on && pinDrag.pid === e.pid);
    function placePins(k, placed, nOcc, I) {
      const pins = rdSel && o.roadPins ? o.roadPins() : NONE;
      if (!pins || !pins.length) { pinL = NONE; return; }
      let ready = 0; for (const p of pins) { const t = pinTex(p.pid); if (t && t.st === 1) ready++; }
      let oh = 0; for (let i = 0; i < nOcc; i++) oh = (oh * 31 + Math.round(placed[i][0] + placed[i][1] * 3 + placed[i][2] * 5 + placed[i][3] * 7)) % 1000000007;
      const key = [cam.x, cam.y, cam.w, W, H, I.bottom, ready, oh, pins, rdSel.r, pinDrag && pinDrag.on ? pinDrag.pid : null];
      let same = plK.length === key.length; for (let i = 0; same && i < key.length; i++) if (plK[i] !== key[i]) same = false;
      if (!same) { plK.length = 0; plK.push(...key); pinL = layoutPins(k, pins, placed, nOcc, I); }
      for (const e of pinL) { if (e.drawn) placed.push(e.box); if (e.on) placed.push(e.dot); }
    }
    function layoutPins(k, pins, placed, nOcc, I) {
      const g = rdSel.g, x0 = cam.x, y0 = cam.y, x1 = cam.x + W / k, y1 = cam.y + H / k; let onLen = 0;
      for (const ln of g.lines) { const p = ln.p; for (let i = 1; i < ln.n; i++) { const ax = p[i * 2 - 2], ay = p[i * 2 - 1], bx = p[i * 2], by = p[i * 2 + 1]; if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue; onLen += Math.hypot(bx - ax, by - ay) * k; } }
      const whole = g.box[0] >= x0 && g.box[1] >= y0 && g.box[2] <= x1 && g.box[3] <= y1, n = pins.length;
      if (onLen < 120 && !(whole && onLen >= 60)) return NONE; // a short road wholly on screen needs only 60 px
      const side = whole && n > 6 ? Math.max(34, Math.round(prSide() * Math.sqrt(6 / n))) : prSide(), sc = side / prSide(), T = side / 2 + PR_EDGE, D = T + Math.round(20 * side / 42);
      const bot = H - Math.max(0, I.bottom - 12) - 4;
      // the road's own lines, sampled every 4 px on screen (prints keep off them)
      rdSampN = 0;
      for (const ln of g.lines) { if (!visible(ln.box, k, 80)) continue; const p = ln.p; for (let i = 1; i < ln.n; i++) { const ax = (p[i * 2 - 2] - x0) * k, ay = (p[i * 2 - 1] - y0) * k, bx = (p[i * 2] - x0) * k, by = (p[i * 2 + 1] - y0) * k; if (Math.max(ax, bx) < -80 || Math.min(ax, bx) > W + 80 || Math.max(ay, by) < -80 || Math.min(ay, by) > H + 80) continue; const L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(L / 4)); for (let j = 0; j <= m; j++) { if (rdSampN * 2 + 2 > rdSamp.length) { const nn = new Float64Array(rdSamp.length * 2); nn.set(rdSamp); rdSamp = nn; } rdSamp[rdSampN * 2] = ax + (bx - ax) * j / m; rdSamp[rdSampN * 2 + 1] = ay + (by - ay) * j / m; rdSampN++; } } }
      const hits = (b0, b1, b2, b3) => { let c = 0; for (let i = 0; i < rdSampN; i++) { const x = rdSamp[i * 2], y = rdSamp[i * 2 + 1]; if (x > b0 - 3 && x < b2 + 3 && y > b1 - 3 && y < b3 + 3) c++; } return c; };
      const L = pins.map(p => { const sx = (p.x - x0) * k, sy = (p.y - y0) * k; return { pid: p.pid, x0: p.x, y0: p.y, sx, sy, placed: p.placed !== false, on: sx > -10 && sx < W + 10 && sy > -10 && sy < H + 10, drawn: false, dot: [sx - 6, sy - 6, sx + 6, sy + 6] }; });
      const dots = L.filter(e => e.on).map(e => e.dot), won = [], dragged = pinDrag && pinDrag.on ? pinDrag.pid : null;
      const order = dragged ? L.filter(e => e.pid === dragged).concat(L.filter(e => e.pid !== dragged)) : L;
      const l0 = g.lines[0];
      for (const e of order) {
        if (!e.on) continue; const t = pinTex(e.pid); if (!t || t.st !== 1) continue;
        const tilt = tiltOf(e.pid), ex = T * (Math.abs(Math.cos(tilt)) + Math.abs(Math.sin(tilt)));
        let best = null;
        if (e.pid === dragged && pinDrag.angle != null) { const a = pinDrag.angle; best = { a, cx: e.sx + Math.cos(a) * D, cy: e.sy + Math.sin(a) * D }; } // lifted: it keeps the side it was picked up on
        else {
          // the road's direction at the point: the nearest segment of the measuring line
          let bi = 1, bd = Infinity; const p = l0.p; for (let i = 1; i < l0.n; i++) { const d = segD2(e.x0, e.y0, p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1]); if (d < bd) { bd = d; bi = i; } }
          const dx = p[bi * 2] - p[bi * 2 - 2], dy = p[bi * 2 + 1] - p[bi * 2 - 1], an = Math.atan2(dx, -dy); // square to the road
          let fb = null;
          for (const base of [an, an + Math.PI]) for (const da of [0, -30, 30, -55, 55, -80, 80]) {
            const a = base + da * DEG, cx = e.sx + Math.cos(a) * D, cy = e.sy + Math.sin(a) * D, b0 = cx - ex, b1 = cy - ex, b2 = cx + ex, b3 = cy + ex;
            if (b0 < 6 || b2 > W - 6 || b1 < 6 || b3 > bot) continue;
            let bad = false; for (let i = 0; i < nOcc && !bad; i++) { const q = placed[i]; if (b0 < q[2] && b2 > q[0] && b1 < q[3] && b3 > q[1]) bad = true; }
            if (bad || hitBoxes(b0, b1, b2, b3, won, 4) || hitBoxes(b0, b1, b2, b3, dots, 4)) continue;
            const hc = hits(b0, b1, b2, b3); if (!hc) { best = { a, cx, cy }; break; } if (!fb || hc < fb.hc) fb = { a, cx, cy, hc };
          }
          if (!best) best = fb;
        }
        if (!best) continue;
        Object.assign(e, { drawn: true, x: best.cx, y: best.cy, angle: best.a, tilt, T, ex, sc, box: [best.cx - ex, best.cy - ex, best.cx + ex, best.cy + ex] }); won.push(e.box);
      }
      return L;
    }
    function pinSprite(t, tilt, sc, hot) { // the open road's prints at their own size (smaller on a crowded road), and the lifted one
      const s = hot ? sc * PR_HOT : sc;
      if (hot) { if (!t.rh || t.rhS !== s) { t.rh = makePrint(t.sq, tilt, s, false); t.rhS = s; } return t.rh; }
      if (!t.rs || t.rsS !== s) { t.rs = makePrint(t.sq, tilt, s, false); t.rsS = s; } return t.rs;
    }
    const DASH = [5, 4], NODASH = [];
    function drawPins(tx, ty) {
      if (!pinL.length) return false; let anim = false;
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty); ctx.lineCap = 'round';
      ctx.strokeStyle = P.ink; ctx.lineWidth = 1.5; ctx.globalAlpha = .75; ctx.beginPath(); // stems: from the print's nearest edge to its dot
      for (const e of pinL) {
        if (!e.drawn) continue; const T = e.T * (pinHot(e) ? PR_HOT : 1), dx = e.sx - e.x, dy = e.sy - e.y, c = Math.cos(e.tilt), s = Math.sin(e.tilt), m = Math.max(Math.abs(dx * c + dy * s), Math.abs(dy * c - dx * s));
        if (m <= T) continue; ctx.moveTo(e.x + dx * T / m, e.y + dy * T / m); ctx.lineTo(e.sx, e.sy);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
      const ph = RM.matches ? -1 : (now() % 1600) / 1600;
      for (const e of pinL) { // a pin not placed yet: a ring pulses out from its point (a still ring with reduced motion)
        if (!e.on || e.placed) continue; ctx.strokeStyle = P.accent; ctx.lineWidth = 1.5; ctx.beginPath();
        if (ph < 0) { ctx.globalAlpha = .55; ctx.arc(e.sx, e.sy, 11, 0, Math.PI * 2); } else { ctx.globalAlpha = .65 * (1 - ph); ctx.arc(e.sx, e.sy, 6 + 14 * ph, 0, Math.PI * 2); anim = true; }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      for (const e of pinL) { if (!e.on) continue; ctx.fillStyle = P.paper; ctx.beginPath(); ctx.arc(e.sx, e.sy, 5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = e.placed ? P.ink : P.accent; ctx.beginPath(); ctx.arc(e.sx, e.sy, 3.5, 0, Math.PI * 2); ctx.fill(); }
      for (let pass = 0; pass < 2; pass++) for (const e of pinL) {
        if (!e.drawn || pinHot(e) !== (pass === 1)) continue; const t = pinTex(e.pid); if (!t || t.st !== 1) continue;
        const spr = pinSprite(t, e.tilt, e.sc, pass === 1); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(spr, Math.round(e.x * dpr + tx) - spr.width / 2, Math.round(e.y * dpr + ty) - spr.height / 2);
        if (!e.placed) { const T = e.T * (pass ? PR_HOT : 1), c = Math.cos(e.tilt), s = Math.sin(e.tilt); ctx.setTransform(dpr * c, dpr * s, -dpr * s, dpr * c, e.x * dpr + tx, e.y * dpr + ty); ctx.setLineDash(DASH); ctx.strokeStyle = P.accent; ctx.lineWidth = 2; rrect(ctx, -T - 4, -T - 4, 2 * T + 8, 2 * T + 8, 6); ctx.stroke(); ctx.setLineDash(NODASH); }
      }
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty);
      return anim;
    }
    function pinAt(sx, sy) { // the open road's print under a point: the topmost drawn (the hovered or dragged one first)
      let top = null, topHot = false;
      for (const e of pinL) { if (!e.drawn) continue; const hot = pinHot(e), h = e.T * (hot ? PR_HOT : 1) + 1, dx = sx - e.x, dy = sy - e.y, c = Math.cos(e.tilt), s = Math.sin(e.tilt); if (Math.abs(dx * c + dy * s) <= h && Math.abs(dy * c - dx * s) <= h && (hot || !topHot)) { top = e; topHot = hot; } }
      return top;
    }
    function roadAt(sx, sy, touch) { // a road drawn at this zoom within 12 px (a finger) or 6 px (a mouse) of the point, the nearest
      const k = kNow(); if (quiz || k < RD_HIT_K) return null;
      const mx = cam.x + sx / k, my = cam.y + sy / k; let best = null, bd = Infinity;
      for (const v of rdSel ? rdVis.concat([rdSel]) : rdVis) {
        const tol = ((touch ? 12 : 6) + rdWidth(v, k) / 2) / k, b = v.g.box; if (mx < b[0] - tol || mx > b[2] + tol || my < b[1] - tol || my > b[3] + tol) continue;
        for (const ln of v.g.lines) { const lb = ln.box, p = ln.p; if (mx < lb[0] - tol || mx > lb[2] + tol || my < lb[1] - tol || my > lb[3] + tol) continue; for (let i = 1; i < ln.n; i++) { const d = segD2(mx, my, p[i * 2 - 2], p[i * 2 - 1], p[i * 2], p[i * 2 + 1]); if (d <= tol * tol && d < bd) { bd = d; best = v; } } }
      }
      return best;
    }
    // for tests (window.__roadDebug set): what the last frame drew and reserved
    let dbg = null;
    function rdDebug(k, placed) {
      const lbl = []; HOODS.forEach((h, i) => { if (lblA[i] > .5) lbl.push(h.name); }); for (const key in subA) if (subA[key] > .5) { const [i, j] = key.split(':').map(Number), c = subsOf(i); if (c && c[j]) lbl.push(HOODS[i].name + ' / ' + c[j].name); } if (sfA[0] > .5) lbl.push('SAN FRANCISCO');
      dbg = { k, cd: cache.cd, lite, labels: lbl.sort(), reserved: placed.slice(0, rnFrom).map(b => [b[0], b[1], b[2], b[3]]), names: rnList.map(r => ({ id: r.id, text: r.text, level: r.level, boxes: r.boxes.map(b => b.slice()) })),
        roads: rdVis.map(v => v.r.id), sel: rdSel ? rdSel.r.id : null, knock: lblPrev.length / 4, knockBoxes: Array.from({ length: lblPrev.length / 4 }, (_, i) => lblPrev.slice(i * 4, i * 4 + 4)),
        pins: pinL.map(e => ({ pid: e.pid, dot: [e.sx, e.sy], at: e.drawn ? [e.x, e.y] : null, side: e.drawn ? e.T * 2 - 2 * PR_EDGE : 0, hot: pinHot(e), placed: e.placed, angle: e.angle })) };
    }
    // live strokes: hover and selection (drawn again inside the name boxes when roads are knocked back there)
    function liveStrokes(k, tx, ty, dt) {
      let anim = false;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, -cam.x * k * dpr + tx, -cam.y * k * dpr + ty); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (hover >= 0 && hover !== sel && !quiz) { ctx.strokeStyle = P.ink; ctx.lineWidth = 1.4 / k; ctx.stroke(PATH[hover]); }
      if (quiz) { // the place about to be picked (under the pointer, or under a held finger): tinted and outlined. An answer's places: outlined in their colour, the right one pulses
        const qc = quizColors(), pk = press >= 0 ? press : hover;
        if (pk >= 0 && quiz.pick(pk)) { ctx.globalAlpha = .2; ctx.fillStyle = P.ink; ctx.fill(PATH[pk]); ctx.globalAlpha = 1; ctx.strokeStyle = P.ink; ctx.lineWidth = 2.6 / k; ctx.stroke(PATH[pk]); }
        for (const m of quiz.marks()) {
          if (m.dot && !m.name) continue; ctx.strokeStyle = m.go ? qc.goInk : m.ok ? qc.okInk : qc.noInk; ctx.lineWidth = 2.6 / k; ctx.stroke(PATH[m.i]);
          const p = m.ok && m.t0 && !RM.matches ? (now() - m.t0) / 1300 : 1;
          if (p < 1) { const ph = (p * 2) % 1; ctx.globalAlpha = .65 * (1 - ph); ctx.lineWidth = (3 + 18 * ph) / k; ctx.stroke(PATH[m.i]); ctx.globalAlpha = 1; anim = true; }
        }
      }
      { // the selection: the place's outline, and the section's (tinted on the phone), each fading in as it is chosen and out as it is left
        const cells = sel >= 0 ? subsOf(sel) : null, sp = selSub >= 0 && cells ? cells[selSub] : null, ph = isPhone(), hk = sel >= 0 ? 'h' + sel : '', sk = sp ? 's' + sel + ':' + selSub : '';
        if (dt != null) { // the frame's own pass moves the fades; the redraw inside the name boxes (no dt) draws the same state again
          for (const key of [hk, sk]) if (key && !(key in selA)) selA[key] = RM.matches ? 1 : 0;
          for (const key in selA) { const on = key === hk || key === sk; if (RM.matches) { if (on) selA[key] = 1; else delete selA[key]; continue; } anim = fade(selA, key, on ? 1 : 0, dt, 55) || anim; if (!on && selA[key] <= 0.01) delete selA[key]; }
        }
        const drawn = []; for (const key in selA) { const a = selA[key], i = +key.slice(1).split(':')[0], j = key[0] === 's' ? +key.split(':')[1] : -1, c = j >= 0 && subsOf(i) ? subsOf(i)[j] : null; if (a > 0 && (j < 0 || c)) drawn.push({ a, i, c }); }
        for (const o of drawn) if (o.c && ph && !o.c.star) clipTo(ctx, o.i, () => { ctx.globalAlpha = .16 * o.a; ctx.fillStyle = P.accent; ctx.fill(o.c.path); }); // phone: the selected section is tinted and outlined harder than its place (a starred one keeps its gold band instead)
        for (const o of drawn) if (!o.c) { ctx.globalAlpha = o.a; ctx.strokeStyle = P.accent; ctx.lineWidth = (o.i === sel && sp && ph ? 1.4 : 2.2) / k; ctx.stroke(PATH[o.i]); }
        for (const o of drawn) if (o.c) clipTo(ctx, o.i, () => { ctx.globalAlpha = o.a; ctx.strokeStyle = P.accent; ctx.lineWidth = (ph ? 2.8 : 1.8) / k; ctx.stroke(o.c.path); });
        ctx.globalAlpha = 1;
        if (sel >= 0) clipTo(ctx, sel, () => { if (hoverSub >= 0 && hoverSub !== selSub && hover === sel && subsOf(sel)) { ctx.strokeStyle = P.ink; ctx.lineWidth = 1.2 / k; ctx.stroke(subsOf(sel)[hoverSub].path); } });
      }
      return anim;
    }
    function draw(dt) {
      const k = kNow(), I = insets(); let anim = false; pt0 = performance.now(); prof.frames = (prof.frames || 0) + 1;
      // the region fade follows the camera: a hand pan or zoom cross-fades it out, the next fly brings it back (the fills live in the terrain bitmap, so it is re-rendered as the fade goes: soft)
      const farOn = !userMoved || quiz, far0 = farA[0]; // the quiz keeps it: the fade is the only sign of which places are in play
      if (region === 'all') farA[0] = farOn ? 1 : 0; // nothing is faded at the whole Bay: no fade to animate, no terrain redraws for it
      else { anim = fade(farA, 0, farOn ? 1 : 0, dt, 160) || anim; if (farA[0] !== far0) soft = true; }
      // terrain: reuse, scale, or re-render
      const drift = cache.valid ? Math.abs(k / cache.k - 1) : 1;
      const inside = cache.valid && cam.x >= cache.x && cam.y >= cache.y && cam.x + W / k <= cache.x + (W + 2 * cache.mw) / cache.k && cam.y + H / k <= cache.y + (H + 2 * cache.mh) / cache.k;
      const minGap = clamp(cache.cost * 2.2, 32, 400), sinceT = now() - cache.t;
      const need = !cache.valid || dirty || (soft && sinceT >= minGap) || !inside || drift > 0.25 || (drift > 0.004 && sinceT >= minGap) || (drift > 0.0005 && mode === 'still' && sinceT >= 40);
      const t0 = now();
      if (need) renderTerrain(k); else if (soft || (drift > 0.0005 && mode === 'still')) anim = true; // still to be drawn: a fade's step (its last one too), or the settled scale after a render less than 40 ms ago
      const s = k / cache.k, bw = tc.width / cache.cd * s, bh = tc.height / cache.cd * s;
      let ox = (cache.x - cam.x) * k, oy = (cache.y - cam.y) * k, tx = 0, ty = 0;
      if (s === 1 && cache.cd === dpr) { // a 1:1 blit lands on the device grid, or it resamples soft; the remainder shifts the live strokes with it
        const sx = Math.round(ox * dpr) / dpr, sy = Math.round(oy * dpr) / dpr; tx = (sx - ox) * dpr; ty = (sy - oy) * dpr; ox = sx; oy = sy;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (s !== 1 || cache.cd !== dpr) { ctx.fillStyle = P.water; ctx.fillRect(0, 0, W, H); }
      ctx.drawImage(tc, ox, oy, bw, bh);
      if (need) { const cost = now() - t0; cache.cost = cache.cost * .6 + cost * .4; } // includes the flush of the offscreen raster
      tick('terrain');
      // live strokes: hover and selection, then the roads above them
      anim = liveStrokes(k, tx, ty, dt) || anim;
      const rdDraw = roadsFrame(k);
      if (rdDraw) drawRoads(k, ox, oy, bw, bh, tx, ty);
      const vis = [], subF = [];
      for (let i = 0; i < HOODS.length; i++) { if (!visible(BB[i], k, 40)) { subF[i] = 0; continue; } vis.push(i); subF[i] = subFactor(i); }
      tick('live');
      // ---- screen space ----
      ctx.setTransform(dpr, 0, 0, dpr, tx, ty);
      ctx.textBaseline = 'middle';
      // water & bridge names
      anim = fade(waterLblA, 0, k < 5.5 && !quiz ? 1 : 0, dt) || anim;
      const waterBoxes = []; // phone: place labels avoid the water names
      if (waterLblA[0] > 0.01) { ctx.globalAlpha = waterLblA[0]; ctx.fillStyle = P.wlbl; ctx.textAlign = 'center'; const fs = isPhone() ? 9.5 : 10.5; ctx.font = `500 ${fs}px Figtree, system-ui, sans-serif`; if (supportsLS) ctx.letterSpacing = '0.3em'; for (const wl of WATER_LBL) { if (k < wl.kMin) continue; const [sx, sy] = toScreen(wl.p[0], wl.p[1]); if (sx > -200 && sx < W + 200 && sy > -40 && sy < H + 40) { ctx.fillText(wl.t, sx, sy); if (isPhone() && waterLblA[0] > .3) { const ww = (measure(wl.t, 500, fs) + wl.t.length * fs * .3) / 2; waterBoxes.push([sx - ww, sy - fs * .7, sx + ww, sy + fs * .7]); } } } if (supportsLS) ctx.letterSpacing = '0px'; ctx.globalAlpha = 1; }
      anim = fade(bridgeLblA, 0, k > 3.2 && k < 40 && !quiz ? 1 : 0, dt) || anim;
      if (bridgeLblA[0] > 0.01) { ctx.globalAlpha = bridgeLblA[0]; ctx.textAlign = 'center'; ctx.font = `500 ${isPhone() ? 9.5 : 10.5}px Figtree, system-ui, sans-serif`; for (const b of BRIDGES) if (b.lbl) { const [sx, sy] = toScreen(b.lbl.p[0], b.lbl.p[1]); if (sx > -100 && sx < W + 100 && sy > -20 && sy < H + 20 && (!isPhone() || Math.abs(sx - W / 2) + measure(b.lbl.text, 500, 9.5) / 2 < W / 2 - 2)) { ctx.fillStyle = P.water; for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3; ctx.fillText(b.lbl.text, sx + Math.cos(a) * 1.2, sy + Math.sin(a) * 1.2); } ctx.fillStyle = P.muted; ctx.fillText(b.lbl.text, sx, sy); } } ctx.globalAlpha = 1; }

      // cross-street names at the west end of an away area's roads; place labels keep clear of them
      anim = fade(roadLblA, 0, area !== AREAS[0] && k > 3 && k < 60 && !quiz ? 1 : 0, dt) || anim;
      if (roadLblA[0] > 0.01) { const fs = isPhone() ? 9.5 : 10.5; ctx.globalAlpha = roadLblA[0]; ctx.textAlign = 'right'; ctx.font = `500 ${fs}px Figtree, system-ui, sans-serif`; ctx.fillStyle = P.muted; for (const r of ROADS) if (r.lbl) { const [sx, sy] = toScreen(r.lbl[0], r.lbl[1]), tw = measure(r.name, 500, fs); if (sx - tw > 6 && sx < W + 40 && sy > 0 && sy < H) { ctx.fillText(r.name, sx - 6, sy); waterBoxes.push([sx - 8 - tw, sy - fs * .7, sx - 4, sy + fs * .7]); } } ctx.globalAlpha = 1; }
      tick('waterlbl');
      // labels: hoods first (priority order, no overlaps), then sections, then spot names
      const placed = [];
      const clash = (b, self) => placed.some(q => (q.own == null || q.own !== self) && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      if (o.occluders) for (const b of o.occluders()) placed.push(b); // floating chrome over the canvas (phone)
      const nOcc = placed.length; // (the open road's prints keep off these)
      for (const b of waterBoxes) placed.push(b);
      const marks = o.marks && !quiz ? o.marks() : []; // the quiz hides flags and want marks: they are hints
      // landmark glyphs cannot move, so their footprints are reserved first (they are drawn later, above the fills)
      const lmK = k * (area.detail > 1 ? 2 : 1), lmF = quiz ? 0 : smooth(lmK, 7, 10.5), lmH = clamp(lmK * 1.7, 16, 44); // a detailed area shows its landmarks from half the scale
      LANDS.forEach((l, j) => {
        const hi = IDX[l.hood]; const far = farOn && region !== 'all' && hi != null && HOODS[hi].region !== region;
        const [sx, sy] = toScreen(l.x, l.y); const onScreen = sx > -60 && sx < W + 60 && sy > -60 && sy < H + 60;
        anim = fade(lmA, j, onScreen && !far ? lmF : 0, dt, 180) || anim;
        l._s = onScreen ? [sx, sy] : null;
        l._box = (lmA[j] > 0.01 && onScreen) ? [sx - lmH * (l.w || 1) / 2, sy - lmH, sx + lmH * (l.w || 1) / 2, sy] : null;
        if (l._box && lmA[j] > 0.3) placed.push([l._box[0] - 2, l._box[1] - 2, l._box[2] + 2, l._box[3] + 2]);
      });
      // flags and want marks are fixed too: reserve their footprints so neighbouring labels move or hide (a place's own label starts below its mark)
      if (!quiz) for (const i of vis) if (marks[i]) { const [sx, sy] = toScreen(HOODS[i].cx, HOODS[i].cy); placed.push(marks[i] === 'flag' ? [sx - 4, sy - 19, sx + 14, sy + 3] : [sx - 6, sy - 10, sx + 6, sy + 5]); }
      // bridge decks: small boxes along each span, so place names do not sit on a bridge
      if (!quiz) for (const b of BRIDGES) { const [ax, ay] = toScreen(b.a[0], b.a[1]), [bx, by] = toScreen(b.b[0], b.b[1]), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 10)); for (let q = 0; q <= n; q++) { const x = ax + (bx - ax) * q / n, y = ay + (by - ay) * q / n; if (x > -10 && x < W + 10 && y > -10 && y < H + 10) placed.push([x - 4, y - 4, x + 4, y + 4]); } }
      const spots = drawnSpots = o.spots && !quiz ? o.spots() : [], openSpot = o.selectedSpot?.();
      // prints: past k 16 a spot with a photo shows it as a small print in place of its dot (see placePrints), fading in to k 17.5; placed
      // here, before the place names, so every name moves out of their way
      const printF = o.spotPhoto && !quiz ? smooth(k, 16, 17.5) : 0;
      if (printF > 0) anim = placePrints(spots, openSpot, printF, placed, dt) || anim;
      placePins(k, placed, nOcc, I); // the open road's photos, pinned to it: their prints and dots, before every name
      tick('prints');
      // Bay Area view: one name for San Francisco, placed before the per-place labels
      const sfOn = !quiz && region === 'all' && sel < 0 && SF_LBL && (REGION_BB.sf[2] - REGION_BB.sf[0]) * k < 170;
      anim = fade(sfA, 0, sfOn ? 1 : 0, dt, 160) || anim;
      let sfBox = null; const sfSize = Math.round((isPhone() ? 10.5 : 11.5) * 1.1 * 4) / 4;
      if (sfA[0] > 0.01 && SF_LBL) { // on the city if there is room, else just west of it over the ocean, or below
        const [sx, sy] = toScreen(SF_LBL[0], SF_LBL[1]), tw = measure('SAN FRANCISCO', 600, sfSize) + 13 * sfSize * .05, th = sfSize * 1.2;
        sfBox = [[0, 0], [-tw / 2 - 14, 0], [-tw / 2 - 14, th], [0, th * 1.3]].map(([dx, dy]) => [sx + dx - tw / 2 - 2, sy + dy - th / 2, sx + dx + tw / 2 + 2, sy + dy + th / 2]).find(b => !clash(b)) || null;
        if (sfBox && sfOn) placed.push(sfBox); }
      const base = Math.round((isPhone() ? 10.5 : 11.5) * clamp(Math.pow(U / cam.w, 0.22), 1, 1.32) * 4) / 4;
      const prio = i => (i === sel ? 1e9 : 0) + (i === hover ? 5e8 : 0) + (STAR[i] ? 2e7 : 0) + (marks[i] ? 1e7 : 0) + HOODS[i].cells; // starred places outrank marks: the user asked for them to stand out
      const order = vis.slice().sort((a, b) => prio(b) - prio(a));
      const labelFont = s => `600 ${s.toFixed(1)}px Figtree, system-ui, sans-serif`;
      const show = [];
      for (const i of order) {
        const h = HOODS[i], far = farOn && region !== 'all' && h.region !== region && i !== sel && i !== hover;
        let target = 0, box = null, size = base, ghost = false, st = 0;
        if (!quiz && !far) {
          const hot = i === sel || i === hover, text = (window.SHORT[h.name] || h.name).toUpperCase();
          const side = DETAIL[i] > 1;
          ghost = !side && subF[i] > 0.6 && (isPhone() ? i === sel : !hot); // phone: only the selected place becomes a watermark (its sections get the room); neighbours keep normal labels
          size = ghost ? base * 1.55 : hot ? base * 1.15 : base;
          st = STAR[i] ? size * (ghost ? .75 : .85) + size * .3 : 0; // a starred place: a small gold star after its name, inside the label's box
          const tw = measure(text, 600, size) + text.length * size * (ghost ? .14 : .05) + st, th = size * 1.2;
          const [cx0, cy0] = toScreen(h.cx, h.cy), cx = side ? toScreen(SIDE_X[i], 0)[0] + 12 + tw / 2 : cx0; const cy = cy0 + (marks[i] && !ghost && !side ? size * 1.25 : 0);
          const gx = isPhone() ? 4 : 2, gy = isPhone() ? 1 : 0; // phone labels keep wider clearance
          const at = y => [cx - tw / 2 - gx, y - th / 2 - gy, cx + tw / 2 + gx, y + th / 2 + gy];
          box = at(cy);
          const fits = side || ((BB[i][2] - BB[i][0]) * k >= tw * .72 && (BB[i][3] - BB[i][1]) * k >= th);
          const keep = hot || marks[i] || STAR[i] || h.cells < 10;
          const onOwn = b => { if (!isPhone() || side) return true; const [x0, y0] = toScreen(BB[i][0], BB[i][1]), [x1, y1] = toScreen(BB[i][2], BB[i][3]), my = (b[1] + b[3]) / 2; return my >= Math.min(y0, y1) - th * .6 && my <= Math.max(y0, y1) + th * .6; }; // phone: never move a label off its own place; hide it instead
          if (!ghost && (fits || keep) && clash(box, i)) { for (const dy of [th * 1.15, -th * 1.15, th * 2.2]) { const alt = at(cy + dy); if (onOwn(alt) && !clash(alt, i)) { box = alt; break; } } }
          const inView = b => !isPhone() || hot || (b[0] >= 2 && b[2] <= W - 2 && b[1] >= 0 && b[3] <= H); // phone: no labels sliced by the screen edge
          target = ghost ? (i === sel ? .5 : (fits ? .32 : 0)) : (hot || ((fits || keep) && !clash(box, i) && inView(box))) ? 1 : 0;
          if (target && !ghost) placed.push(box);
        }
        anim = fade(lblA, i, target, dt, 160) || anim;
        if (lblA[i] > 0.01 && box) show.push({ i, box, size, ghost, st, gx: isPhone() ? 4 : 2, hot: i === sel || i === hover });
        // a starred place whose name lost the room still shows its gold star, if 18 px are free at its anchor
        if (STAR[i]) { let sb = null; if (!quiz && !far && !target) { const [sx, sy] = toScreen(h.cx, h.cy); sb = (sx < 0 || sx > W || sy < 0 || sy > H) ? null : [[0, 0], [0, 14], [-14, 4], [14, 8]].map(([dx, dy]) => [sx + dx - 9, sy + dy - 9, sx + dx + 9, sy + dy + 9]).find(b => !clash(b)) || null; if (sb) placed.push(sb); } // beside a flag, if the anchor itself is taken
          anim = fade(starA, i, sb ? 1 : 0, dt, 160) || anim; if (sb) starA['b' + i] = sb; }
      }
      // the star after a starred place's name: centred in the room the label box saved for it
      const placeStar = (s, dy = 0) => { if (!s.st) return; const ss = s.size * (s.ghost ? .75 : .85); haloStar(s.box[2] - s.gx - ss / 2, (s.box[1] + s.box[3]) / 2 + dy - s.size * .06, ss, !s.ghost); };
      let wm = null; // phone: the selected place's watermark is placed after its section labels, in a clear spot
      if (sfBox && sfA[0] > 0.01) { ctx.globalAlpha = sfA[0]; ctx.textAlign = 'center'; ctx.font = labelFont(sfSize); if (supportsLS) ctx.letterSpacing = '0.05em'; haloText('SAN FRANCISCO', (sfBox[0] + sfBox[2]) / 2, (sfBox[1] + sfBox[3]) / 2, sfSize, P.label); if (supportsLS) ctx.letterSpacing = '0px'; ctx.globalAlpha = 1; lblBox(sfBox, sfA[0]); }
      for (const key in starA) { if (key[0] === 'b' || starA[key] <= 0.01 || !starA['b' + key]) continue; const b = starA['b' + key]; ctx.globalAlpha = starA[key]; haloStar((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, base * 1.1); ctx.globalAlpha = 1; }
      rnGhost.length = 0;
      for (const s of show) {
        if (s.ghost && lblOn && !(s.i === sel && isPhone())) rnGhost.push(s.box);
        if (s.ghost && s.i === sel && isPhone()) { wm = s; continue; }
        lblBox(s.box, lblA[s.i]);
        const h = HOODS[s.i], text = (window.SHORT[h.name] || h.name).toUpperCase(), cx = (s.box[0] + s.box[2]) / 2 - s.st / 2, cy = (s.box[1] + s.box[3]) / 2;
        ctx.globalAlpha = lblA[s.i]; ctx.textAlign = 'center'; ctx.font = labelFont(s.size);
        if (supportsLS) ctx.letterSpacing = s.ghost ? '0.14em' : '0.05em';
        if (s.ghost) { ctx.fillStyle = s.i === sel ? P.accent : P.label; ctx.fillText(text, cx, cy); } else haloText(text, cx, cy, s.size, s.hot ? P.accent : P.label);
        placeStar(s);
      }
      if (supportsLS) ctx.letterSpacing = '0px';
      ctx.globalAlpha = 1; tick('hoodlbl');
      // spots are fixed like flags: their dots (tagged, so spot names keep their old test) and the open spot's name are reserved before section labels, which move or hide around them
      const pinScale = clamp(k / 12, .75, 1.15), pinSize = isPhone() ? 10.5 : 11.5, spotBoxes = [];
      for (const sp of spots) {
        const [sx, sy] = toScreen(sp.x, sp.y); if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) { sp._s = null; continue; }
        sp._s = [sx, sy];
        const pp = sp._p; if (pp && pp.won) { spotBoxes.push(pp.box); if (sp.id === openSpot && sp.name) { const tw = measure(sp.name, 500, pinSize), y = pp.ny; spotBoxes.push([sx - tw / 2 - 2, y - 7, sx + tw / 2 + 2, y + 7]); } continue; } // a print: its box (placed already), and the open spot's name centred under it
        const r = 6.5 * pinScale * (sp.status === 'pending' && isPhone() ? 1.5 : 1) + 2, b = [sx - r, sy - r, sx + r, sy + r]; b.own = 'dot'; spotBoxes.push(b); // the hot radius for every dot: hovering a spot never reflows section labels
        if (sp.id === openSpot && k > 16 && sp.name && !quiz) { const x0 = sx + 6.5 * pinScale + 3; spotBoxes.push([x0, sy - 7, x0 + measure(sp.name, 500, pinSize) + 4, sy + 7]); }
      }
      for (const b of spotBoxes) placed.push(b);
      const onSpot = b => spotBoxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      // section labels
      const subSize = isPhone() ? 10.5 : 11.5, subFont = `500 ${subSize}px Figtree, system-ui, sans-serif`, sgx = 2;
      const hotSize = subSize * 1.25, hotFont = `600 ${hotSize}px Figtree, system-ui, sans-serif`; // phone: the selected section's name leads
      // the selected section's label claims its room first, then starred sections, then the rest
      const hotL = [], secs = [], plain = [];
      for (const i of vis) { const cells = subsOf(i); if (cells) cells.forEach((c, j) => (i === sel && j === selSub ? hotL : c.star ? secs : plain).push([i, j, c])); }
      for (const [i, j, c] of hotL.concat(secs, plain)) {
          const key = i + ':' + j; let target = 0, box = null, sw = 0;
          if (subF[i] > 0.01) {
            const hot = i === sel && j === selSub, big = hot && isPhone(), ss = big ? hotSize : subSize;
            sw = c.star ? ss * 1.05 + 3 : 0; // the star glyph and its gap, in front of the name
            const tw = measure(c.name, big ? 600 : 500, ss) + sw, th = ss * 1.2, [cx, cy] = toScreen(c.c[0], c.c[1]);
            box = [cx - tw / 2 - sgx, cy - th / 2, cx + tw / 2 + sgx, cy + th / 2];
            const fits = (c.bbox[2] - c.bbox[0]) * k >= tw * .8 && (c.bbox[3] - c.bbox[1]) * k >= th * 1.1;
            // in a starred place, a label that clashes looks for the nearest clear, on-screen spot whose centre stays in its own section; so does any label sitting on a spot, so dots do not empty a dense area of names
            let moved = false;
            if ((STAR[i] && (c.star || fits) && clash(box)) || ((c.star || fits || hot) && onSpot(box))) {
              const inScr = b => { const dx = Math.max(0, 2 - b[0]) + Math.min(0, W - 2 - b[2]); return [b[0] + dx, b[1], b[2] + dx, b[3]]; };
              const inCell = b => { const [mx, my] = toMap((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); return c.rings.some(r => Geom.pip(r, mx, my)); };
              search: for (const dy of [0, th * 1.15, -th * 1.15, th * 2.3, -th * 2.3]) for (const dx of [0, -tw * .5, tw * .5, -tw, tw]) { const alt = inScr([box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy]); if (!clash(alt) && inCell(alt)) { box = alt; moved = true; break search; } }
            }
            if ((c.star && !clash(box)) || ((fits || hot || moved) && !clash(box) && (hot || !isPhone() || (box[0] >= 2 && box[2] <= W - 2 && box[1] >= 0 && box[3] <= H)))) { target = subF[i]; placed.push(box); }
          }
          anim = fade(subA, key, target, dt, 160) || anim;
          if (subA[key] > 0.01 && box) {
            lblBox(box, subA[key]);
            const big = i === sel && j === selSub && isPhone(), ss = big ? hotSize : subSize, my = (box[1] + box[3]) / 2;
            ctx.globalAlpha = subA[key]; ctx.textAlign = 'center'; ctx.font = big ? hotFont : subFont;
            haloText(c.name, (box[0] + box[2]) / 2 + sw / 2, my, ss, (i === sel && j === selSub && !c.star) ? P.accent : P.label); // a selected starred section keeps ink text: accent on its gold reads poorly
            if (sw) haloStar(box[0] + sgx + ss * .525, my - ss * .05, ss * 1.05);
          }
      }
      if (wm) {
        const text = (window.SHORT[HOODS[wm.i].name] || HOODS[wm.i].name).toUpperCase(), th = wm.size * 1.2, b = wm.box;
        const hit = q => placed.some(p => p.own !== 'dot' && q[0] < p[2] && q[2] > p[0] && q[1] < p[3] && q[3] > p[1]); // the watermark sits under the dots, so it does not dodge them
        const dy = [0, th * 1.4, -th * 1.4, th * 2.8, -th * 2.8, th * 4.2, -th * 4.2].find(d => !hit([b[0], b[1] + d, b[2], b[3] + d]));
        if (dy != null) { ctx.globalAlpha = lblA[wm.i]; ctx.textAlign = 'center'; ctx.font = labelFont(wm.size); if (supportsLS) ctx.letterSpacing = '0.14em'; ctx.fillStyle = P.accent; ctx.fillText(text, (b[0] + b[2]) / 2 - wm.st / 2, (b[1] + b[3]) / 2 + dy); if (supportsLS) ctx.letterSpacing = '0px'; placeStar(wm, dy); lblBox(b, lblA[wm.i], dy); if (lblOn) rnGhost.push([b[0], b[1] + dy, b[2], b[3] + dy]); }
      }
      ctx.globalAlpha = 1; tick('sublbl');
      // spot names (past k 16) take their room here, in the order they draw, so the road names after them keep clear of them too
      for (const sp of spots) {
        sp._nm = false; if (!sp._s || !(k > 16 && sp.name && !quiz)) continue; if ((sp._p ? sp._p.a : 0) > .99) continue;
        const hot = sp.id === hoverSpot || sp.id === openSpot, r = (hot ? 6.5 : 5) * pinScale, [sx, sy] = sp._s, tw = measure(sp.name, 500, pinSize), box = [sx + r + 3, sy - 7, sx + r + 3 + tw + 4, sy + 7];
        if (!clash(box, 'dot') || hot) { placed.push(box); sp._nm = true; }
      }
      roadNames(k, placed, tx, ty); tick('roadlbl');

      // flags & stars at centroids
      const t = now();
      for (const i of vis) {
        const m = marks[i]; if (!m) continue;
        const [sx, sy] = toScreen(HOODS[i].cx, HOODS[i].cy);
        let s = 1; if (markAnim[i]) { const p = (t - markAnim[i]) / 420; if (p < 1) { s = 1 + Math.sin(p * Math.PI) * .6 * (1 - p); anim = true; } else delete markAnim[i]; }
        ctx.save(); ctx.translate(sx, sy); ctx.scale(s, s);
        if (m === 'flag') { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 3, 1.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, .5); ctx.lineTo(0, -17); ctx.stroke(); ctx.strokeStyle = P.ink; ctx.lineWidth = 1.7; ctx.stroke(); ctx.fillStyle = P.accent; ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, -13); ctx.lineTo(0, -9); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.fillStyle = P.want; ctx.strokeStyle = P.paper; ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-4.5, -8.5); ctx.lineTo(4.5, -8.5); ctx.lineTo(4.5, 4); ctx.lineTo(0, .5); ctx.lineTo(-4.5, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); } // want to go: a bookmark (the gold star means a friend's pick)
        ctx.restore();
      }
      tick('marks');
      // landmarks
      LANDS.forEach((l, j) => {
        if (!l._box || lmA[j] <= 0.01) return; const [sx, sy] = l._s;
        ctx.globalAlpha = lmA[j];
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(sx, sy + 1, lmH * (l.w || 1) * .42, lmH * .07, 0, 0, Math.PI * 2); ctx.fill();
        window.drawGlyph(ctx, l, sx, sy, lmH, { ink: P.ink, face: P.face, shade: P.shade, roof: P.roof, accent: P.accent, lw: lmH < 24 ? 1 : 1.25 });
      });
      ctx.globalAlpha = 1; tick('landmarks');
      // spots
      const pinFont = `500 ${pinSize}px Figtree, system-ui, sans-serif`;
      for (const sp of spots) {
        if (!sp._s) continue; const [sx, sy] = sp._s; // positioned with the reservations above
        const pa = sp._p ? sp._p.a : 0; if (pa > .99) continue; if (pa > 0) ctx.globalAlpha = 1 - pa; // a print covers its dot (and its name): the dot fades out as the print fades in
        let pop = 1; { const q = spotPop[sp.id]; if (q && !q.t0) q.t0 = t; if (q) { const p = (t - q.t0) / 320; if (p >= 1) delete spotPop[sp.id]; else { pop = p < .6 ? 1.15 * easeOut(p / .6) : 1.15 - .15 * easeOut((p - .6) / .4); anim = true; } } } // a new spot: 0 to 1.15 to 1
        const hot = sp.id === hoverSpot || sp.id === openSpot; const r = (hot ? 6.5 : 5) * pinScale * pop;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
        if (sp.status === 'pending' && isPhone()) { ctx.beginPath(); ctx.arc(sx, sy, r * 1.5, 0, Math.PI * 2); ctx.globalAlpha = .22; ctx.fillStyle = P.accent; ctx.fill(); ctx.globalAlpha = 1; ctx.setLineDash([3, 2]); ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(sx, sy, r * .45, 0, Math.PI * 2); ctx.fillStyle = P.accent; ctx.fill(); } // phone: a dashed accent ring that reads in both themes
        else if (sp.status === 'pending') { ctx.fillStyle = P.paper; ctx.fill(); ctx.setLineDash([2, 1.5]); ctx.strokeStyle = P.accent; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
        else { ctx.fillStyle = P.paper; ctx.fill(); ctx.strokeStyle = hot ? P.ink : 'rgba(0,0,0,.25)'; ctx.lineWidth = hot ? 1.5 : 1; ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, r * .55, 0, Math.PI * 2); const c = cssColor(sp.c); if (sp.status === 'want') { ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.stroke(); } else { ctx.fillStyle = c; ctx.fill(); } }
        if (sp._nm) { ctx.textAlign = 'left'; ctx.font = pinFont; haloText(sp.name, sx + r + 5, sy, pinSize, P.label); } // its room taken above
        if (pa > 0) ctx.globalAlpha = 1;
      }
      if (printF > 0) drawPrints(spots, openSpot, pinFont, pinSize, tx, ty);
      anim = drawPins(tx, ty) || anim; // the open road's prints above every spot
      tick('spots');
      if (quiz) anim = quizBadges() || anim;
      // me
      if (me) { const [sx, sy] = toScreen(me[0], me[1]); const p = ((t - meT0) % 1800) / 1800; ctx.globalAlpha = .4 * (1 - p); ctx.fillStyle = P.want; ctx.beginPath(); ctx.arc(sx, sy, 6 + 12 * p, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.paper; ctx.lineWidth = 2; ctx.stroke(); }
      if (lblOn || lblPrev.length) anim = lblSettle() || anim; // roads under names: the boxes moved since the roads drew, so one more frame
      if (window.__roadDebug) rdDebug(k, placed);
      return anim;
    }

    // ---- the quiz's answer badges ----
    // quiz.marks(): [{ i, ok, name, dot, t0 }]. A named mark is a pill on its place (just below a place too thin or small to hold it):
    // the check or the cross, then the name, white on the deep green or red, kept on screen and below the prompt (quiz.top()); the
    // right place's pill first, a wrong one that would meet it moves up or down. A dot without a name (the end of a round) is a small
    // round check or cross. t0: the pill pops in. go: a third, neutral kind (a stamp's places still to go, js/stamps.js): the accent, a ring
    let qcKey = '', qcVal = null;
    function quizColors() { if (!qcVal || qcKey !== P.paper) { qcKey = P.paper; qcVal = { okInk: cssColor('var(--qz-ok-ink)') || '#1b7340', noInk: cssColor('var(--qz-no-ink)') || '#b3203a', goInk: cssColor('var(--accent)') || '#e85a1f', goText: cssColor('var(--accent-ink)') || '#fff' }; } return qcVal; }
    function quizIcon(ok, x, y, r, col = '#fff') { ctx.beginPath(); if (ok === 'go') ctx.arc(x, y, r * .62, 0, Math.PI * 2); else if (ok) { ctx.moveTo(x - r * .9, y + r * .05); ctx.lineTo(x - r * .25, y + r * .7); ctx.lineTo(x + r, y - r * .65); } else { ctx.moveTo(x - r * .7, y - r * .7); ctx.lineTo(x + r * .7, y + r * .7); ctx.moveTo(x + r * .7, y - r * .7); ctx.lineTo(x - r * .7, y + r * .7); } ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * .42); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
    function pill(x, y, w, h) { const r = h / 2; ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); }
    function quizBadges() {
      const qc = quizColors(), I = insets(), top = Math.max(I.top, quiz.top ? quiz.top() : 0) + 6, bot = H - I.bottom - 4, fs = isPhone() ? 15 : 15.5, t = now(), boxes = []; let anim = false;
      const ms = quiz.marks().slice().sort((a, b) => (b.ok ? 1 : 0) - (a.ok ? 1 : 0));
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (const m of ms) {
        const h = HOODS[m.i], col = m.go ? qc.goInk : m.ok ? qc.okInk : qc.noInk, ink = m.go ? qc.goText : '#fff'; let [sx, sy] = toScreen(h.cx, h.cy);
        if (m.dot && !m.name) { if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 2; ctx.stroke(); quizIcon(m.ok, sx, sy, 4.6); continue; }
        const tw = measure(h.name, 700, fs), iw = fs * .95, bw = tw + iw + 30, bh = fs + 16;
        const [bx0, by0] = toScreen(BB[m.i][0], BB[m.i][1]), [bx1, by1] = toScreen(BB[m.i][2], BB[m.i][3]);
        if (by1 - by0 < bh * 2.2 || bx1 - bx0 < bw * .9) sy = by1 + bh / 2 + 6 + bh / 2 <= bot ? by1 + bh / 2 + 6 : by0 - bh / 2 - 6; // a thin or small place keeps its colour in sight: the pill sits just below it (above, near the bottom)
        sx = clamp(sx, I.left + bw / 2 + 6, W - I.right - bw / 2 - 6); sy = clamp(sy, top + bh / 2, Math.max(top + bh / 2, bot - bh / 2)); // the insets: clear of the desktop side panel and the control capsule
        let b = [sx - bw / 2, sy - bh / 2, sx + bw / 2, sy + bh / 2];
        for (const dy of [0, bh + 8, -(bh + 8), 2 * (bh + 8), -2 * (bh + 8)]) { const c = [b[0], b[1] + dy, b[2], b[3] + dy]; if (c[1] >= top - 2 && c[3] <= bot + 2 && !boxes.some(q => c[0] < q[2] && c[2] > q[0] && c[1] < q[3] && c[3] > q[1])) { b = c; break; } }
        boxes.push(b);
        const p = m.t0 && !RM.matches ? clamp((t - m.t0) / 260, 0, 1) : 1, sc = .55 + .45 * easeOut(p); if (p < 1) anim = true;
        ctx.save(); ctx.translate((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); ctx.scale(sc, sc);
        pill(-bw / 2, -bh / 2, bw, bh); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.fillStyle = col; ctx.fill(); ctx.shadowColor = 'transparent';
        ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 2; ctx.stroke();
        quizIcon(m.go ? 'go' : m.ok, -bw / 2 + 12 + iw / 2, 0, fs * .36, ink);
        ctx.font = `700 ${fs}px Figtree, system-ui, sans-serif`; ctx.fillStyle = ink; ctx.fillText(h.name, -bw / 2 + 18 + iw, 1);
        ctx.restore();
      }
      return anim;
    }

    // ---- hit testing ----
    function hitTest(sx, sy, touch) {
      const spots = drawnSpots; // the objects draw() positioned, not a fresh list
      { const pe = pinAt(sx, sy); if (pe) return { type: 'roadpin', id: rdSel ? rdSel.r.id : null, pid: pe.pid }; } // the open road's prints, above everything
      { // a print, anywhere on it, before any dot: the topmost drawn, the hovered or open one first
        const open = o.selectedSpot?.(); let top = null, topHot = false;
        for (const sp of spots) { const p = sp._p; if (!p || !sp._s || p.a < .3) continue; const hot = p.won && (sp.id === hoverSpot || sp.id === open), h = p.h * (hot ? PR_HOT : 1) + 1, dx = sx - p.x, dy = sy - p.y, c = Math.cos(p.tilt), s = Math.sin(p.tilt); if (Math.abs(dx * c + dy * s) <= h && Math.abs(dy * c - dx * s) <= h && (hot || !topHot)) { top = sp; topHot = hot; } } // drawn in list order, the hovered or open one last: the last match is on top
        if (top) return { type: 'spot', id: top.id, hood: top.hood };
      }
      if (touch) { // a fingertip covers a dot and its neighbours: a wider reach, and the nearest dot inside it (the top one on a tie)
        let best = null, bd = 20; for (let q = spots.length - 1; q >= 0; q--) { const sp = spots[q]; if (!sp._s || sp.status === 'pending') continue; const d = Math.hypot(sp._s[0] - sx, sp._s[1] - sy); if (d < bd) { best = sp; bd = d; } }
        if (best) return { type: 'spot', id: best.id, hood: best.hood };
      } else for (let q = spots.length - 1; q >= 0; q--) { const sp = spots[q]; if (sp._s && Math.hypot(sp._s[0] - sx, sp._s[1] - sy) < 11 && sp.status !== 'pending') return { type: 'spot', id: sp.id, hood: sp.hood }; }
      { const rv = roadAt(sx, sy, touch); if (rv) return { type: 'road', id: rv.r.id }; } // a road drawn here, from k 6 (further out a tap belongs to the places)
      for (let j = LANDS.length - 1; j >= 0; j--) { const b = LANDS[j]._box; if (b && lmA[j] > .5 && sx >= b[0] - 3 && sx <= b[2] + 3 && sy >= b[1] - 3 && sy <= b[3] + 3) return { type: 'landmark', landmark: LANDS[j], hood: LANDS[j].hood }; }
      const [mx, my] = toMap(sx, sy), k = kNow();
      for (let i = 0; i < HOODS.length; i++) {
        const bb = BB[i]; if (mx < bb[0] || mx > bb[2] || my < bb[1] || my > bb[3]) continue;
        if (Geom.inPolys(PP[i], mx, my)) { const px = hoodPx(i); const sub = (px > 300 || i === sel) ? subIndexAt(i, mx, my) : -1; return { type: 'hood', i, hood: HOODS[i].name, sub, x: mx, y: my }; }
      }
      return { type: 'water', x: mx, y: my };
    }

    // ---- gestures ----
    const ptrs = new Map(); let drag = null, pinch = null, lastTap = null, hoverHit = null, downAt = 0; // downAt: the last pointerdown's time (onTap's fourth argument)
    // A press on one of the open road's prints (pinDrag) holds the map still; past 4 px (a mouse) or 8 px (a finger) it drags the pin,
    // if the app says so (o.onPinDrag(pid, 'start') not false): 'move' on every move, then 'end' on release, or 'cancel' on a pointer
    // cancel, Escape or a second finger. x, y: the map position of the pointer less where on the print it was picked up (the pin's own
    // point moves with the finger). A press that never passes the threshold is a tap. After any end the gesture is spent: no pan, no tap
    function endPinDrag(phase, cx, cy) {
      const pd = pinDrag; pinDrag = null; if (!pd || !pd.on) return;
      let x = null, y = null; if (cx != null) { const r = stage.getBoundingClientRect(); [x, y] = toMap(cx - r.left - pd.gx, cy - r.top - pd.gy); }
      try { o.onPinDrag(pd.pid, phase, x, y); } catch (err) { console.error(err); }
      stage.classList.remove('dragging'); if (drag) { drag.moved = 99; drag.dead = true; } kick();
    }
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && pinDrag && pinDrag.on) { e.stopPropagation(); e.preventDefault(); endPinDrag('cancel'); } }, true); // before the app's Escape (which would close the road)
    stage.addEventListener('pointerdown', e => {
      if (e.target !== canvas && e.target !== stage) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); downAt = now();
      fly = null; if (mode === 'fly' || mode === 'smooth') Object.assign(goal, cam); mode = 'drag'; vel = { x: 0, y: 0 };
      if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: now(), moved: 0, pinched: false };
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; if (drag) drag.pinched = true; }
      if (ptrs.size === 1 && !quiz && o.onPinDrag && pinL.length) { const r = stage.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, pe = pinAt(sx, sy); pinDrag = pe ? { pid: pe.pid, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, gx: sx - pe.sx, gy: sy - pe.sy, angle: pe.angle, on: false, touch: e.pointerType !== 'mouse' } : null; }
      else if (ptrs.size > 1 && pinDrag) { if (pinDrag.on) endPinDrag('cancel'); else pinDrag = null; if (drag) drag.dead = false; } // a second finger: a pinch, never a drag
      if (quiz) { const r = stage.getBoundingClientRect(), h = ptrs.size === 1 && e.pointerType === 'touch' ? hitTest(e.clientX - r.left, e.clientY - r.top, false) : null; press = h && h.type === 'hood' && quiz.pick(h.i) ? h.i : -1; kick(); } // quiz: a finger down shows the place it would pick; the answer is taken on release
      o.onGestureStart && o.onGestureStart();
    });
    stage.addEventListener('pointermove', e => {
      if (ptrs.has(e.pointerId)) {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const r = stage.getBoundingClientRect();
        if (pinDrag && pinDrag.pointerId === e.pointerId && ptrs.size === 1) {
          const sx = e.clientX - r.left, sy = e.clientY - r.top;
          if (!pinDrag.on) {
            if (Math.hypot(e.clientX - pinDrag.x0, e.clientY - pinDrag.y0) <= (pinDrag.touch ? 8 : 4)) { if (drag) { drag.x = e.clientX; drag.y = e.clientY; drag.t = now(); } return; } // not a drag yet: the map holds still
            const [mx, my] = toMap(sx - pinDrag.gx, sy - pinDrag.gy); let ok = false; try { ok = o.onPinDrag(pinDrag.pid, 'start', mx, my) !== false; } catch (err) { console.error(err); }
            if (!ok) pinDrag = null; else { pinDrag.on = true; stage.classList.add('dragging'); if (o.onHover) o.onHover(null); } // refused (the log cannot be written): the finger pans as anywhere else
          }
          if (pinDrag) { if (drag) { drag.moved = 99; drag.x = e.clientX; drag.y = e.clientY; drag.t = now(); } const [mx, my] = toMap(sx - pinDrag.gx, sy - pinDrag.gy); try { o.onPinDrag(pinDrag.pid, 'move', mx, my); } catch (err) { console.error(err); } kick(); return; }
        }
        if (ptrs.size >= 2 && pinch) {
          press = -1;
          const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          if (d > 0 && pinch.d > 0) zoomAt(mx - r.left, my - r.top, pinch.d / d, true);
          panBy(mx - pinch.mx, my - pinch.my); pinch = { d, mx, my }; mode = 'drag'; kick();
        } else if (drag && !drag.dead && ptrs.size === 1) {
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y, t = now(), dt = Math.max(1, t - drag.t);
          drag.moved += Math.abs(dx) + Math.abs(dy);
          if (drag.moved > 5) { press = -1; stage.classList.add('dragging'); panBy(dx, dy); const a = .35; vel.x = vel.x * (1 - a) + (dx / dt) * a; vel.y = vel.y * (1 - a) + (dy / dt) * a; if (o.onHover) o.onHover(null); kick(); }
          drag.x = e.clientX; drag.y = e.clientY; drag.t = t;
        }
        return;
      }
      if (e.pointerType !== 'touch' && o.onHover) { const r = stage.getBoundingClientRect(); const h = hitTest(e.clientX - r.left, e.clientY - r.top), hp = h.type === 'roadpin' ? h.pid : null; if (hp !== hoverPin) { hoverPin = hp; kick(); } o.onHover(h, e.clientX - r.left, e.clientY - r.top); }
    });
    const release = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (pinDrag && pinDrag.pointerId === e.pointerId) { if (pinDrag.on) endPinDrag(e.type === 'pointerup' ? 'end' : 'cancel', e.clientX, e.clientY); else pinDrag = null; }
      const r = stage.getBoundingClientRect();
      if (ptrs.size === 1 && pinch) { pinch = null; const [p] = [...ptrs.values()]; drag = { x: p.x, y: p.y, x0: p.x, y0: p.y, t: now(), moved: 99, pinched: true }; mode = 'still'; kick(); return; }
      if (ptrs.size === 0) {
        stage.classList.remove('dragging'); pinch = null;
        if (drag && drag.moved <= 5 && !drag.pinched && e.type === 'pointerup') {
          const sx = e.clientX - r.left, sy = e.clientY - r.top, t = now();
          mode = 'still'; // before the callbacks: a tap may start a fly or a zoom
          if (lastTap && !quiz && t - lastTap.t < 320 && Math.hypot(lastTap.x - sx, lastTap.y - sy) < 28) { lastTap = null; zoomAt(sx, sy, 1 / 1.9); }
          else { lastTap = { t, x: sx, y: sy }; const h = hitTest(sx, sy, e.pointerType === 'touch' && !quiz); if (o.onTap && !(quiz && e.pointerType === 'touch' && (h.type === 'hood' ? h.i : -1) !== press)) o.onTap(h, sx, sy, downAt); } // quiz: a tap answers with the place under the finger, not a nearby dot's; a finger answers only with the place it lit on touch-down (a release across a border answers nothing)
        } else if (drag && drag.moved > 5) {
          const speed = Math.hypot(vel.x, vel.y); if (speed > 0.08 && now() - drag.t < 80) { mode = 'inertia'; kick(); } else mode = 'still';
        } else mode = 'still';
        drag = null; if (press >= 0) { press = -1; kick(); }
        o.onGestureEnd && o.onGestureEnd();
      }
    };
    stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
    stage.addEventListener('pointerleave', e => { if (!ptrs.size && o.onHover) o.onHover(null); if (!ptrs.size && hoverPin) { hoverPin = null; kick(); } });
    stage.addEventListener('contextmenu', e => e.preventDefault());
    stage.addEventListener('wheel', e => {
      e.preventDefault(); const r = stage.getBoundingClientRect();
      let d = e.deltaY; if (e.deltaMode === 1) d *= 16; else if (e.deltaMode === 2) d *= 120; d = clamp(d, -160, 160);
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(d * (e.ctrlKey ? 0.01 : 0.0028)));
    }, { passive: false });

    // ---- resize ----
    function resize() {
      const r = stage.getBoundingClientRect(); const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (w === W && h === H && canvas.width === Math.round(w * dpr)) return;
      const first = W <= 1, W0 = W, H0 = H;
      W = w; H = h; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); dirty = true;
      if (!first) { // keep scale and centre through the new box; a flight in progress is re-aimed the same way
        const refit = c => { const cx = c.x + c.w / 2, cy = c.y + c.w * H0 / W0 / 2, k0 = W0 / c.w; c.w = W / k0; c.x = cx - c.w / 2; c.y = cy - c.w * H / W / 2; return clampCam(c); };
        refit(cam); refit(goal); if (fly) { refit(fly.from); refit(fly.to); }
      }
      kick();
    }
    new ResizeObserver(resize).observe(stage);
    (function watchDpr() { try { const mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`); mq.addEventListener('change', () => { resize(); watchDpr(); }, { once: true }); } catch (e) {} })();
    refreshPalette(); resize();

    return {
      get cam() { return cam; }, get k() { return kNow(); }, get W() { return W; }, get H() { return H; },
      get userMoved() { return userMoved; }, set userMoved(v) { userMoved = v; },
      hold: on => { on = !!on; if (on === held) return; held = on; if (on) { if (raf) { cancelAnimationFrame(raf); raf = 0; } } else kick(); }, // (what changed meanwhile is drawn by the frame the release asks for)
      resize, redraw: kick, invalidate: () => { dirty = true; kick(); }, refreshPalette: () => { refreshPalette(); dirty = true; kick(); },
      fitView, toScreen, toMap, hitTest, roadDebug: () => dbg, get terrainCd() { return cache.cd; }, get lite() { return lite; }, hoodBBox: i => BB[i], regionBBox: r => REGION_BB[r] || REGION_BB.all, subs: subsOf, subIndexAt,
      landmarks: LANDS, bbox: BB,
      flyTo(bb, pad, minW, dur) { const v = fitView(bb[0], bb[1], bb[2], bb[3], pad, minW); userMoved = false; startFly(v, dur); },
      flyToView(v, dur) { userMoved = false; startFly(v, dur); },
      jumpTo(v) { area = areaOfView(v); Object.assign(cam, clampCam(v)); Object.assign(goal, cam); fly = null; mode = 'still'; kick(); },
      get area() { return area.id; }, areaAt: (x, y) => areaAt(x, y).id, areas: AREAS,
      zoom(f) { zoomAt(W / 2, H / 2, f); },
      setColors(colors, animate) { let moved = !!animate || colAnim; colors.forEach((c, i) => { const rgb = hex2rgb(cssColor(c)); colTo[i] = rgb; if (!animate) { moved = moved || rgb.some((v, j) => v !== colNow[i][j]); colNow[i] = rgb.slice(); } }); colAnim = !!animate; if (moved || alphaMoved()) dirty = true; kick(); }, // the same colours again (go() asks on every screen under the Explored lens): the terrain stands
      setState(s) { const r0 = region, s0 = sel, q0 = !!quiz; if (s.region !== undefined) region = s.region; if (s.sel !== undefined) sel = s.sel; if (s.selSub !== undefined) selSub = s.selSub; if (s.quiz !== undefined) { quiz = s.quiz; press = -1; } if (region !== r0 || sel !== s0 || !!quiz !== q0 || alphaMoved()) dirty = true; kick(); }, // only what renderTerrain reads (the section, like every outline, is drawn live): opening a list leaves the terrain as it is
      setHover(i, sub, spot) { if (i === hover && sub === hoverSub && spot === hoverSpot) return; hover = i; hoverSub = sub; hoverSpot = spot; kick(); },
      pop(i) { markAnim[i] = now(); kick(); },
      popSpot(id) { if (RM.matches) return; const t = now(); for (const k in spotPop) if (t - spotPop[k].at > 3000) delete spotPop[k]; spotPop[id] = { at: t, t0: 0 }; kick(); }, // its clock starts the first time its dot is drawn (within 3 s)
      setMe(xy) { me = xy; meT0 = now(); kick(); },
      subsShowing(i) { return subsOf(i) && (hoodPx(i) > 560 || i === sel); },
      hoodPx,
    };
  };
})();
