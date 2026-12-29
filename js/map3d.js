window.SBS_COMMIT = window.SBS_COMMIT || '3d 2026-12-29 night glow las vegas 2';   // the build the speed tools print (js/map3d/bench.js): change it with every change to the 3D map
// The 3D map (beta): a second map engine beside js/map.js, with the same members and the same options, so js/app.js drives either.
// It is inert unless index.html also loaded three.js and js/map3d/{land,models,blocks}.js (it does when the 3D map is asked for):
// window.MapView3D returns null without them, or without WebGL, and the app makes the flat map instead.
// With js/map3d/relief.js and terrain.js the top of every block is the real ground (hAt below), and everything that stands on a
// place, is drawn on it or is tapped on it follows that ground; without them the blocks are the flat-topped plateaus they were.
//
// Everything that is data, not drawing (sections, bounding boxes, landmarks, areas, region boxes) comes from a real MapView made on
// a detached canvas, so it is the flat map's own. The camera the app sees is still the flat rectangle { x, y, w } in map units: the
// north-up ground box the view is centred on, w its width at the centre, k = W / w. What is new is the tilt, which follows the zoom
// (nearly straight down over the whole bay, leaning in as you come closer) plus whatever a two-finger turn or tilt adds; fitView
// solves its box against the real projection, so a fitted place stays inside the insets however the view leans. toMap ray-casts to
// the block tops and walls; toScreen projects a map point at the height of what stands there. Both take a view as a last argument.
//
// Drawn with WebGL on a canvas of its own, under one 2D canvas for names, spots and the quiz's pills (both inside #stage; the flat
// map's canvas stays in the page, hidden). Colours come from setColors and the CSS tokens the flat map reads; the light theme is the
// paper look, the dark theme the night look. Frames are drawn on demand, never in a loop, except while something animates.
//
// On top of the blocks, when their files are loaded too (js/map3d/fabric.js, js/map3d/air.js; without them the map is the plain
// blocks): a city fabric that rises from the block tops as the map comes close, tinted from each block's own colour (and, where
// js/map3d/real.js and buildings.js cover, the real buildings in its place: downtown San Francisco and Oakland, the Strip); a sky and a
// haze behind the lower tilts; water that ripples, with a wash where it meets the land; the light theme's light following the
// hour; a fog bank over the foggy places; ferries, and at night the traffic on the bridges. With js/map3d/roads.js and roaddata.js, the
// highways (flat ribbons from afar, their structure near the camera), which the buildings keep clear of. What moves by itself runs for 20 s
// after the last touch, at 30 frames a second at most, never out of sight and never under reduced motion (AMBIENT below). When
// frames run long the engine gives effects up one at a time, and takes them back when they run well again (the governor).
// How many times its real height everything built is drawn (js/map3d/land.js HX, ?m3d-tall), read by every module through M3D.hx(): this file loads
// first, and a land.js from an older build in the phone's cache, which has no HX, gives the default instead of a height that is not a number
(window.M3D = window.M3D || {}).hx = () => { const l = window.M3D.land, v = l ? +l.HX : NaN; return v > 0 && v < 10 ? v : 1.25; };
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = t => 1 - Math.pow(1 - t, 4), glideOut = t => 1 - Math.pow(1 - Math.pow(t, 1.7), 3), backOut = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const now = () => performance.now();
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const U = 400;                                  // as js/map.js: zoom limits are tuned in map units of the first canvas
  const FOV = 30, F = 1 / Math.tan(FOV * Math.PI / 360);
  // how close the camera may come: ZOOM times closer than the first 3D map's limit (?m3d-zoom=<n>, 1 to 6; 1: that limit, about 700 m across a phone)
  const ZOOM = (() => { const m = /[?&]m3d-zoom=([\d.]+)(?:&|$)/.exec(location.search); return m && +m[1] >= 1 ? Math.min(+m[1], 6) : 2.5; })();
  const D_MIN = 12 / ZOOM, D_NEAR = 110, PH_MIN = 0.03, PH_MAX = 1.45, PH_FIT = 1.27, PH_NEAR = 1.0, PH_FAR = 0.16, PH_ADD = 0.45, CAM_CLEAR = 3.55; // the camera's distance and tilt (radians from straight down): by hand it leans as far as PH_MAX (the sky shows over the skyline), never so low that it would stand inside a hill (CAM_CLEAR above the ground it looks at; closer in than that allows, the zoom's own tilt and no more by hand); a fit leans no further than PH_FIT, so the box it frames stays under the horizon
  const PAN_TILT = 1.05, GLIDE_MS = 150, GLIDE_PX = 32;
  // moving around by hand (NAV; ?m3d-nav=old the way it was, to compare). A drag or a pinch holds the ground it took under the finger at every
  // tilt, out to HOLD_FAR times the camera's distance; past that, up to the horizon and in the sky, the hold eases off and never reaches
  // beyond HOLD_END times it, where a pixel would be kilometres. A tilt by hand is an angle of its own (a state's hp, null: none): zooms leave
  // it alone until the compass is pressed, and without one the zoom tips the view as ever. A step of zoom (the buttons, a double tap) and a
  // flight set off softly instead of at full speed (ZOOM_MS: a step's pace, ZOOM_SOFT: how long it takes to get to it). A tap is told to the app
  // TAP_WAIT ms late, and not at all when a second tap makes it a double tap: that zooms, and opens no place (the quiz, which has no double tap, is told at once)
  const NAV = !/[?&]m3d-nav=old(?:&|$)/.test(location.search), HOLD_FAR = 3, HOLD_END = 4, ZOOM_MS = 100, ZOOM_SOFT = 180, PH_WIDE = 0.9, D_WIDE0 = 250, D_WIDE1 = 800, TAP_WAIT = 250;
  // the lean: closer in than a city's width the zoom's own tilt goes on towards the horizon, so the sky and its clouds stand over the
  // far end of the view without a tilt by hand: none at D_LEAN1 (about 9 km of ground across a phone), all of it from D_LEAN0 (about
  // 2.5 km) in. A fit holds it off (a state's hk, 1: all of it), so an opened place is framed from the angle it always was, whole and
  // not a sliver under the sky; a zoom in by hand gives it back, all of it by LEAN_BACK times closer. A tilt by hand takes from the
  // lean first (down) or gives it back first (up), and what the hand holds off stays off (a state's hs) through zooms and fits, until
  // the hand tilts back up or the compass is pressed. ?m3d-lean=0 the angle it had, 0 to 1 part of the way, to compare
  const LEAN = (() => { const m = /[?&]m3d-lean=([\d.]+)(?:&|$)/.exec(location.search); return m && isFinite(+m[1]) ? Math.min(+m[1], 1) : 1; })();
  const PH_LEAN = 1.42, D_LEAN0 = 45, D_LEAN1 = 160, LEAN_BACK = 1.5;
  const AMBIENT = true, AMB_MS = 20000, AMB_GAP = 1000 / 30; // what moves by itself (water, fog, ferries, traffic): while the map is in sight, for 20 s after the last touch, 30 frames a second at most; never under reduced motion
  const FOG_ON = true;                            // the fog bank over the foggy places: false takes it out
  const FK0 = 5.5, FK1 = 10, FAB_MAX = 420;       // the city fabric rises between these scales (pixels to a map unit at the middle of the view); the most chunks of it kept
  const MARK_MAX = 16;                            // a flag or a bookmark holds its size on screen until it would stand this tall on the map
  const FOCUS_H = 0.30, VEX_FAR = 1.55, VEX_HILLS = 2.3, LIFT = 0.85, LIFT_LOW = 0.25, CAM_OVER = 1.1; // the height the camera looks at; how far heights stretch at the far zoom; how far the selected place rises (LIFT_LOW: over the waterfront at its real height, js/map3d/land.js WATER, a raised tile, no cliff)
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const cssColor = cs => { cs = String(cs).trim(); if (cs.startsWith('var(')) return getComputedStyle(document.documentElement).getPropertyValue(cs.slice(4, -1).trim()).trim(); return cs; };
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } // sRGB to the renderer's linear colours
  const lin = hex => { const c = hex2rgb(hex); return [LIN[c[0]], LIN[c[1]], LIN[c[2]]]; };
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const mixHex = (a, b, t) => { const p = hex2rgb(a), q = hex2rgb(b); return '#' + [0, 1, 2].map(k => Math.round(clamp(lerp(p[k], q[k], t), 0, 255)).toString(16).padStart(2, '0')).join(''); };
  const starPath = (c, x, y, r) => { c.beginPath(); for (let q = 0; q < 10; q++) { const rr = q % 2 ? r * .45 : r, a = -Math.PI / 2 + q * Math.PI / 5; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); };

  // ---- the two looks: what no CSS token says (light, air, the tone of a block's sides, the colours of the models) ----
  const LOOKS = {
    paper: { bg: '#e9e5da', fog: [1.7, 8], shore: 1, lift: '#fdfbf6', liftK: 0.05, side: '#6a4529', sideK: 0.14, bevelK: 0.2, key: { c: '#fff2df', i: 2.15, az: 302, el: 44 }, hemi: { sky: '#f5f6f6', ground: '#dccdb2', i: 1.85 }, shadowR: 2.5,
      tileRough: 0.94, builtRough: 0.82, pane: 0.1, waterRough: 0.78, waterMetal: 0, glow: 0, amb: 0, lights: false, castA: 0.2,
      zenith: '#a9c6de', skyGlow: '#ffd9a6', glowK: 0.1, wave: 0.06, glint: 0.42, wash: '#fbfdfd', washK: 0.85, sand: '#eadcbc', pale: '#fffdf8', roofK: 0.4, wallK: 0.24, tree: '#5f8a4d', treeK: 0.62, win: '#000000', fogC: '#fdfdfc', fogK: 0.22 },
    night: { bg: '#0b1118', fog: [1.6, 7.5], shore: 1.25, lift: '#c9d6e6', liftK: 0.04, side: '#05080c', sideK: 0.32, bevelK: 0.14, key: { c: '#b4c8ff', i: 1.05, az: 300, el: 48 }, hemi: { sky: '#9fb2d4', ground: '#2c2a33', i: 1.75 }, shadowR: 2.5,
      tileRough: 0.9, builtRough: 0.75, pane: 0.3, waterRough: 0.6, waterMetal: 0.1, glow: 0.95, amb: 0.22, lights: true, castA: 0.2,
      zenith: '#05080d', skyGlow: '#4b4a66', glowK: 0.3, wave: 0.05, glint: 0.3, wash: '#8fb4cc', washK: 0.4, sand: '#5d5a52', pale: '#aebcd0', roofK: 0.2, wallK: 0.3, tree: '#35584a', treeK: 0.42, win: '#ffc680', fogC: '#7f91ab', fogK: 0.15 },
  };
  const BUILT = { // colours of everything built, by material name (the Golden Gate, the steel, the flag and the bookmark take the app's tokens instead)
    paper: { whiteCable: '#eef0ee', white: '#f8f4ec', whiteShade: '#e4ddcf', stone: '#ebe4d5', stoneShade: '#cdc4b0', metal: '#dcdcd8', glass: '#b4c5ce', glassTop: '#d6e0e5', glassDark: '#74858f', roof: '#98a2a8', glassRoof: '#c4d3d8', red: '#d4563a', concrete: '#d2cbbb', concreteLight: '#e6e0d2', road: '#6c7075', roadLight: '#b3b0a8', dark: '#3c4a57', rust: '#b3765a', ochre: '#dcae80', ochreShade: '#b98a5e', pfOchre: '#c9a689', pfShade: '#a57c68', pfSand: '#d8c0a6', pfDome: '#efe5d0', pfOrange: '#c58560', swGlass: '#c3c8ca', swCrown: '#e9e9e6', twGlass: '#86b3c6', twFin: '#eef5f6', twCrown: '#cfeaf2', twQuartz: '#fffaf0', twAlu: '#c9d3da', dome: '#cc7a50', lagoon: '#a9c9d2', lamp: '#fff3c4', clock: '#fdf9ee', p0: '#9db8cc', p1: '#e6c97a', p2: '#dd9c90', p3: '#a8c096', p4: '#f1e5ca', p5: '#b8a3c5', p6: '#8cb6b1', lady0: '#a9d0f0', lady1: '#ffdc72', lady2: '#ffab9c', lady3: '#b0e093', lady4: '#fff0c4', lady5: '#d3b4ef', lady6: '#86dccf', trim: '#fdfaf2', sphere: '#394655', bronze: '#8e6d51', bronzeShade: '#70553f', wheel: '#f4f1ea', wheelShade: '#c6c2b8', cabin: '#dfe7ec', luxor: '#3a434e', sand: '#d9bc8e', bldg0: '#f4f0e7', bldg1: '#ece6da', bldg2: '#e2dccf', bldg3: '#d6dee1', resort0: '#f3eee4', resort1: '#dcc48e', resort2: '#e8decb', resort3: '#cfd8dc', resort4: '#c4a575', podium: '#e4ddcd', boulevard: '#fdfbf6', pole: '#4f4a41', poleBase: '#3c4a57', roofTop: '#d6cfbf' },
    night: { whiteCable: '#77828e', white: '#55606d', whiteShade: '#454f5b', stone: '#4d5764', stoneShade: '#3c4651', metal: '#6a7480', glass: '#3c5266', glassTop: '#7fb6d8', glassDark: '#2a3a4a', roof: '#343e4b', glassRoof: '#3d5560', red: '#a3463a', concrete: '#444e5a', concreteLight: '#525c68', road: '#1c242d', roadLight: '#3a444f', dark: '#1a232c', rust: '#7a5140', ochre: '#8a6f55', ochreShade: '#6e573f', pfOchre: '#86695a', pfShade: '#6a5046', pfSand: '#8a7462', pfDome: '#8f836d', pfOrange: '#8f5c44', swGlass: '#2c4252', swCrown: '#a4d2f0', twGlass: '#27475f', twFin: '#61788c', twCrown: '#8fd0ff', twQuartz: '#69707f', twAlu: '#7b8794', dome: '#96583a', lagoon: '#1d3a4a', lamp: '#fff3c4', clock: '#fff4d6', p0: '#55708a', p1: '#8f7c48', p2: '#8b5e58', p3: '#5f7556', p4: '#857d68', p5: '#6f6082', p6: '#4b6f6c', lady0: '#4a6c90', lady1: '#96803f', lady2: '#93594f', lady3: '#5a7a4e', lady4: '#8a7f62', lady5: '#6f5a8c', lady6: '#3f7770', trim: '#7d8690', sphere: '#4f66ff', bronze: '#6b523d', bronzeShade: '#523f2e', wheel: '#6a7480', wheelShade: '#4d5764', cabin: '#b9d8ff', luxor: '#1b222b', sand: '#77664c', bldg0: '#5d6878', bldg1: '#566170', bldg2: '#4f5a68', bldg3: '#55667a', resort0: '#646a74', resort1: '#7d6b44', resort2: '#666159', resort3: '#53616f', resort4: '#6d5a43', podium: '#46505c', boulevard: '#6a5a3a', pole: '#c3ccd4', poleBase: '#8e9ca8', roofTop: '#414a56' },
  };
  // the colours the extra landmarks bring (js/map3d/icons-*.js); a name already here keeps its colour
  const adoptMats = () => (window.M3D.extra || []).forEach(e => e && e.mats && Object.keys(e.mats).forEach(k => { if (!BUILT.paper[k]) { BUILT.paper[k] = e.mats[k][0]; BUILT.night[k] = e.mats[k][1]; } }));
  // ---- richer colour, the light theme of the 3D map only (?m3d-rich=0|1|2|3; 0 the paper look as it was, 1 a notch richer, 2 rich, 3 bold) ----
  // The app's tokens are left as they are (the flat map and the chrome do not change): the place colours, the water and the land are
  // given more colour and a little less light where this map takes them in (richRGB), and the light is set for deeper, cooler shade
  // under a warmer sun, the haze starting further out (its far edge, which taps also read, stays), a bluer sky, greener trees. Only
  // colours and numbers change: no light, pass or texture is added. The night look has its own strengths (NIGHTS below).
  const RICH = (() => { const m = /[?&]m3d-rich=([0-3])(?:&|$)/.exec(location.search); return m ? +m[1] : 3; })();
  // per strength: sat, val: the place colours' saturation (about their own grey) and value; green: more for the greens; water: [towards a fuller blue, sat, val]; land, built,
  // bridge: [sat, val] for the land around the places, the buildings' own colours, the bridges' tokens; deep: how far the open water deepens towards the coast colour; set: the look's
  // own numbers (fog: the haze's near edge from a high view and from a low one, as multiples of the camera's distance; its far edge stays 8)
  const RICHES = [null,
    { sat: 1.16, val: 0.97, green: 0.1, water: [0.12, 1.15, 0.99], deep: 0.5, land: [1.04, 0.99], built: [1.08, 0.99], bridge: [1.08, 1], set: { fog: [2.3, 8, 0.95], key: { c: '#ffefd8', i: 2.5 }, hemi: { sky: '#eef2f6', ground: '#d9c8aa', i: 1.58 }, zenith: '#9cc1e3', castA: 0.26, roofK: 0.45, wallK: 0.3, tree: '#56884a', treeK: 0.66, washK: 0.72, bg: '#e6e6df' } },
    { sat: 1.36, val: 0.93, green: 0.22, water: [0.24, 1.3, 0.97], deep: 0.56, land: [1.08, 0.975], built: [1.18, 0.97], bridge: [1.2, 0.97], set: { fog: [3, 8, 1.2], key: { c: '#ffebd0', i: 2.85 }, hemi: { sky: '#e6eef8', ground: '#d5c09e', i: 1.36 }, zenith: '#8cb9e6', castA: 0.32, roofK: 0.5, wallK: 0.36, tree: '#4c8843', treeK: 0.72, washK: 0.6, bg: '#e1e5e4' } },
    { sat: 1.7, val: 0.88, green: 0.35, water: [0.38, 1.45, 0.94], deep: 0.64, land: [1.14, 0.96], built: [1.35, 0.94], bridge: [1.4, 0.93], set: { fog: [4, 8, 1.5], key: { c: '#ffe5c2', i: 3.2 }, hemi: { sky: '#dde9f9', ground: '#d0b890', i: 1.14 }, zenith: '#78aeea', castA: 0.4, roofK: 0.55, wallK: 0.42, tree: '#3f8a3b', treeK: 0.8, washK: 0.48, bg: '#dae2e7' } }];
  const richRGB = (c, s, v, gr) => { const y = c[0] * .3 + c[1] * .59 + c[2] * .11, k = s + (gr && c[1] > c[0] && c[1] > c[2] ? gr * Math.min(1, (c[1] - Math.max(c[0], c[2])) / 24) : 0); return [0, 1, 2].map(j => clamp((y + (c[j] - y) * k) * v, 0, 255)); }; // more colour about its own grey, then less light
  const richHex = (hex, sv) => '#' + richRGB(hex2rgb(hex), sv[0], sv[1]).map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  function richLook(L, R) { const o = Object.assign({}, L, R.set); o.key = Object.assign({}, L.key, R.set.key); o.hemi = Object.assign({}, L.hemi, R.set.hemi); return o; }
  // ---- richer colour at night, the dark theme of the 3D map only (?m3d-night=0|1|2|3; 0 the night look as it was, 1 a notch richer, 2 rich, 3 bold) ----
  // (any of the four, or old, without js/map3d/far.js's night, which is laid over the strength 2)
  // As the light theme's, on the 3D map's own copies of the tokens: more colour and a little more light (night colours are dark, so they gain light where
  // the day's give it up); the lights keep theirs, so they still stand out. Per strength: sat, val, green as RICHES; built, land, water, bridge: [sat, val];
  // set: the night look's own numbers (hero: [sat, val] for the named buildings' colours, js/map3d/heroes.js tone; roofK, wallK: less of the pale on the
  // buildings, more of their place's colour; tree, treeK: greener trees, enough that a tree on a red or a purple place still reads as green, not grey)
  const NIGHT = (() => { const m = /[?&]m3d-night=([0-3])(?:&|$)/.exec(location.search); return m ? +m[1] : 2; })();
  const NIGHTS = [null,
    { sat: 1.3, val: 1.06, green: 0.1, built: [1.15, 1.05], land: [1.1, 1.04], water: [1.15, 1.05], bridge: [1.08, 1.02], set: { hero: [1.25, 1.03], roofK: 0.185, wallK: 0.28, tree: '#30654a', treeK: 0.62 } },
    { sat: 1.65, val: 1.14, green: 0.2, built: [1.3, 1.1], land: [1.2, 1.08], water: [1.3, 1.1], bridge: [1.15, 1.04], set: { hero: [1.5, 1.05], roofK: 0.17, wallK: 0.26, tree: '#2f7a4c', treeK: 0.85 } },
    { sat: 2.0, val: 1.24, green: 0.3, built: [1.45, 1.16], land: [1.3, 1.12], water: [1.45, 1.16], bridge: [1.25, 1.06], set: { hero: [1.75, 1.08], roofK: 0.15, wallK: 0.24, tree: '#2f8a50', treeK: 0.9 } }];
  const LIGHTS = { warm: '#ffc27a', white: '#eaf2ff', red: '#ff4b3a', cool: '#9fd2ff', gold: '#ffcf6b', pink: '#ff6fb0', violet: '#9b7bff', sphere: '#5a72ff', beam: '#fff1c2' };
  // the CSS tokens read (the flat map's, the quiz's two inks, and the second ink for region names)
  const VARS = { water: '--water', paper: '--paper', ink: '--ink', ink2: '--ink-2', muted: '--muted', land: '--land', landOther: '--land-other', coast: '--coast', steel: '--steel', gg: '--gg', accent: '--accent', want: '--want', label: '--label', labelHalo: '--label-halo', subLine: '--sub-line', face: '--glyph-face', shade: '--glyph-shade', roof: '--glyph-roof', star: '--star', okInk: '--qz-ok-ink', noInk: '--qz-no-ink', road: '--road' };
  const REGION_AT = { sf: [-122.445, 37.757], north: [-122.47, 38.2], east: [-122.06, 37.86], south: [-121.99, 37.265], penin: [-122.3, 37.49], marin: [-122.63, 37.99] }; // where a region's name sits over the whole bay

  window.MapView3D = function (canvas, o) {
    const THREE = window.THREE, M3D = window.M3D || {}, land = M3D.land, MD = M3D.models, FB = M3D.fabric, AIR = M3D.air, RB = M3D.real; // the fabric and the air are extras: without their files the map is the plain blocks
    if (!THREE || !land || !MD || !window.MapView) return null;          // three.js or the 3D files did not load: the flat map
    o = o || {};
    // Houses and trees use the shared sky uniforms. Fall back to the flat map if a required module failed to load.
    const PT = M3D.paint;
    if (!PT || !M3D.grove) return null;
    try { PT.chunks(THREE); PT.live = true; }
    catch (e) { console.warn('3D map paint unavailable', e); return null; }
    // the speed test's switches (js/map3d/bench.js), read once: ?m3d-pr=<1..3> one pixel ratio always, m3d-aa=off, m3d-shadows=off, m3d-q=<0..6> one quality
    // level (the governor and the session's level left out), m3d-shadowhold=off and m3d-pump=old (the rules before the speed fixes), m3d-cap=old (a touch screen's pixel ratio lighter while the map moves, as before), m3d-sharp=off (a touch screen never drawn above ratio 2, as before; SP below), m3d-warm=off (step 3's warm-ups and its cap on what first appears in a frame left out). None in the address: none changes anything
    const qsv = k => { const m = new RegExp('[?&]m3d-' + k + '=([^&]*)').exec(location.search); return m ? m[1] : null; };
    const SW = { pr: +qsv('pr') > 0 ? clamp(+qsv('pr'), 1, 3) : 0, aa: qsv('aa') !== 'off', shadows: qsv('shadows') !== 'off', q: /^[0-6]$/.test(qsv('q') || '') ? +qsv('q') : -1, hold: qsv('shadowhold') !== 'off', pumpOld: qsv('pump') === 'old', capOld: qsv('cap') === 'old', sharp: qsv('sharp') !== 'off', warmOff: qsv('warm') === 'off', phone: qsv('phone') !== 'old', fast: qsv('fast') !== 'old' };   // (phone: the phone's smoothness, 28 Dec; ?m3d-phone=old is the map before it: PH below)
    // the looks of the buildings (js/map3d/real.js, fabric.js): ?m3d-look=a (the default), b or c, three versions to compare; 0: the plain buildings they were.
    // LOOK.v goes back to '0' when a look's shaders cannot be made here (lookGiveUp). ?m3d-roads=off: no roads (js/map3d/roads.js); flat: their ribbons only, on the ground, no structure; ?m3d-streets=off omits the larger San Francisco streets
    const LOOK = { v: /^[0bc]$/.test(qsv('look') || '') ? qsv('look') : 'a' }, ROADS = qsv('roads') !== 'off', RFLAT = qsv('roads') === 'flat', STREETS = qsv('streets') !== 'off', OAKST = !!M3D.street && qsv('street') !== 'off';
    // ?m3d-parks=off: no parks (js/map3d/parks.js); ?m3d-scale=big: every landmark as large as from afar at every distance (the rule before), else (true, the default) each eases to its true size as the camera comes close (LM_D, lmTrue below)
    const PARKS = qsv('parks') !== 'off', SCALE = qsv('scale') === 'big' ? 'big' : 'true';
    // ?m3d-lmkeep=0: a landmark's clearing takes the named buildings (js/map3d/heroes.js) beside it too, and one at the edge of its place's block is left out, as before; else (the default) a named building stands there
    const LMKEEP = qsv('lmkeep') !== '0';
    // ?m3d-coast=off: no real coast (js/map3d/coast.js): the land, the water and the lake as they were; ?m3d-pier=big: only the larger piers; ?m3d-pier=low: the waterfront and its wharves low (not flush with the city); ?m3d-sand=strong: wider sand slopes (only with the beaches as they were, ?m3d-shore=old, a, b); ?m3d-cliff=data: rock faces only where the data marks a cliff (else also where a block's edge stands high over the sea); ?m3d-sink: below
    const COAST = qsv('coast') !== 'off', CS_PIERS = qsv('pier') === 'big' ? 'big' : qsv('pier') === 'low' ? 'low' : 'all', CS_SAND = qsv('sand') === 'strong' ? 'strong' : 'soft', CS_CLIFF = qsv('cliff') === 'data' ? 'data' : 'all', CS_SINK = qsv('sink') === 'shallow' ? 'shallow' : qsv('sink') === 'off' ? 'off' : 'sea', CS_SHORE = /^(old|a|b)$/.test(qsv('shore') || '') ? qsv('shore') : 'c', SANDY = COAST && CS_SHORE === 'c' && CS_SINK !== 'off';   // SANDY: the beaches one surface each, painted by js/map3d/paint.js SAND (?m3d-shore=old, a, b, ?m3d-sink=off: as plates, as before); ?m3d-sink=shallow: a channel cut out of a block lies a little below its banks (else at the sea's level); off: water laid on the block (the prototype); the shore: a quay's face fades into the water below its top third, the natural banks soft, a rim of mud at the water; ?m3d-shore=a the faces whole and the banks brown as before, b the faces faded, the banks as before (js/map3d/coast.js)
    // ?m3d-rows=old: San Francisco's houses as they were, one wide box a lot, and houses on Bayview's industrial blocks too; else rows of narrow houses that touch, and sheds (js/map3d/fabric.js RMAX)
    const SFG = qsv('sfglitch') !== 'old';   // ?m3d-sfglitch=old: the second round of San Francisco's faults as they were, to compare (js/map3d/grove.js, parks.js, paint.js, icons-sf.js and others)
    const GLI = qsv('glitch') !== 'old';   // ?m3d-glitch=old: the faults of San Francisco's ground, shore, roads, water and fog as they were, to compare (js/map3d/fabric.js, paint.js, post.js, air.js, coast.js, roads.js and the models have their parts)
    const GR2 = qsv('ground2') !== 'old';   // ?m3d-ground2=old: San Francisco's shore with its last faults, to compare (the islands' creased slopes, Alcatraz's pale strip, buildings and trees off the ground by the water: js/map3d/coast.js, relief.js, fabric.js and parks.js have their parts)
    const EBF = qsv('ebfix') !== 'old';   // ?m3d-ebfix=old: the faults of the East Bay's shores as they were, to compare (the ends of the Richmond-San Rafael Bridge, the islets beside it, Lake Merritt's path, pier and lamplight, the port's quay, the lights in the water east of Yerba Buena: js/map3d/coast.js, eastbay.js and post.js have their parts)
    const ROWS = qsv('rows') !== 'old';
    // ?m3d-motion=off: none of the four small motions (the map as before them): the first frame fading in (firstFade), the selection's outlines easing in
    // (olFade), a landmark or a skyline rising from the ground (riseStep), a new spot's dot popping in (popSpot). Each ends by itself; none under reduced motion
    const MOTION = qsv('motion') !== 'off'; let firstFade = MOTION;
    const glc = document.createElement('canvas'), lbl = document.createElement('canvas');
    // SHARP: a touch screen of more than two pixels a point, drawn at its full size at rest (SP below). Its canvas has no antialiasing of its own: the last stage's pictures have (js/map3d/post.js).
    // So the canvas's WebGL 2 context is asked for here, last, as three.js would ask (which then gets this same one); refused, the canvas has none yet, and three.js makes its own with antialiasing, as before
    const SHARP = SW.sharp && !SW.capOld && !SW.pr && !!(M3D.post && M3D.post.K.on && window.WebGL2RenderingContext) && (window.devicePixelRatio || 1) > 2 && matchMedia('(pointer: coarse)').matches
      && !!glc.getContext('webgl2', { alpha: true, depth: !SW.phone, stencil: !SW.phone, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
    let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: SW.aa && !SHARP, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return null; } // no WebGL here: the flat map
    if (!renderer.capabilities.isWebGL2) M3D.tunnels = null;   // (the holes in the ground are read with WebGL 2's texelFetch: without it none of js/map3d/tunnels.js, the roads' own plain portals)
    // the last stage of a frame (js/map3d/post.js: contact shade, ink, the miniature's focus, glow, tone; ?m3d-post=off, or no file, or no WebGL 2: none, and
    // every frame goes straight to the screen as before). With it the renderer writes linear colour and the shaders encode for the display themselves, so the
    // two colours three.js would have encoded are handed over encoded (clearTo here, the fog's in applyLook); draw3: one frame, through the stage or not
    let POST = null; try { POST = M3D.post ? M3D.post.make(THREE, renderer, { aa: SW.aa, own: SHARP, lean: SW.phone }) : null; } catch (e) { POST = null; } if (SHARP && SW.phone && !POST) return null;   // (the canvas asked for above has no depth of its own, 10 MB of it, as everything is drawn in the last stage's pictures first; without that stage it can draw no scene: the flat map. ?m3d-phone=old: it has one)
    const clearC = new THREE.Color(), clearTo = hex => { clearC.set(hex); if (POST) POST.enc(clearC); renderer.setClearColor(clearC, 1); };
    // the canvas is opaque: until the scene is ready it shows the theme's water, never black
    try { clearTo(getComputedStyle(document.documentElement).getPropertyValue('--water').trim() || '#888888'); renderer.clear(); } catch (e) {}
    // From here a throw undoes what was done (the catch at the end) and the app makes the flat map; dead stops what was already started
    const ac = new AbortController(), sig = ac.signal; let dead = false, held = false, ro = null, cutBack = null, LGm = null;   // (cutBack: js/map3d/tunnels.js as it was, while this map has its hand in it: rdMakeWay; LGm: LG below, for the end of this function)
    // held: something covers the whole map and has the screen to itself (the year's story, js/lookback.js): as on a hidden page no frame is
    // drawn and no pump takes a turn, so what plays over the map has the main thread; hold(false) asks for the frame that was owed
    const hid = () => document.hidden || held;
    try {
    adoptMats();
    const G = window.GEO, Geom = window.Geom, HOODS = G.hoods, proj = Geom.proj, REGS = window.REGIONS || {}, SHORT = window.SHORT || {}, SUBD = window.SUBAREAS || {};
    const stage = canvas.parentElement, ctx = lbl.getContext('2d'), supportsLS = 'letterSpacing' in ctx, isPhone = () => window.innerWidth <= 880;

    // ---- the flat engine, detached: the data is its own ----
    const base = window.MapView(document.createElement('div').appendChild(document.createElement('canvas')), {});
    const BB = base.bbox, LANDS = base.landmarks, AREAS = base.areas, IDX = Object.fromEntries(HOODS.map((h, i) => [h.name, i]));
    const areaObj = (x, y) => { const id = base.areaAt(x, y); return AREAS.find(a => a.id === id) || AREAS[0]; };
    const DETAIL = HOODS.map((h, i) => Math.round(base.hoodPx(i) / ((BB[i][2] - BB[i][0]) * base.k) * 1e6) / 1e6 || 1); // the flat map's own detail factor per place
    const subsOf = i => base.subs(i);
    const PP = []; window.HP.forEach(h => { const i = IDX[h.name]; if (i != null) PP[i] = h.polys.map(poly => poly.map(ring => ring.map(proj))); }); // place polygons in map units, as js/map.js makes them
    const COV = land.covered(), PPD = PP.map((polys, i) => polys.filter((p, k) => !COV[i].has(k))); // the pieces that carry a block: not the ground a later place also claims (js/map3d/land.js)
    // The land's real shape (js/map3d/relief.js, from js/map3d/terrain.js): the ground of a place at a point. Without it (the
    // files missing or cut short, ?m3d-land=flat, or its meshes failing as they are made: flatLand below) every place is the
    // plateau it was, one height all over. HT: the top of each block (with the relief: its highest ground); AY: the ground at its anchor
    let RL = null; const tRelief = now(); if (!/[?&]m3d-land=flat(?:&|$)/.test(location.search) && M3D.relief) { try { RL = M3D.relief.make(M3D.terrainData, BB); land.heightAt = RL.heightAt; } catch (e) { RL = null; Object.assign(land, land.flat); noTwin(); console.warn('3D map, the land stays flat: ' + (e && e.message || e)); } }
    const HT = HOODS.map(() => 0), AY = HOODS.map(() => 0); let HMAX = 0;
    const hAt = (i, x, z) => RL && RL.has(i) ? RL.h(i, x, z) : HT[i];      // the ground of place i at a point (as it lies, not lifted)
    const lvDown = (l => l.length ? Math.min(...l.map(i => land.plateOf(i) - land.topOf(i))) : 0)(HOODS.map((h, i) => i).filter(i => HOODS[i].cx > land.VEGAS_X));   // (how far the lowest of the Strip's places came down to the valley's floor, js/map3d/land.js VALLEY: what the camera looks at comes down as far, and is as high over the ground as San Francisco's; 0 with ?m3d-valley=old)
    const focusY = (a = area) => a.id === 'bay' ? FOCUS_H - (land.SHIFT || 0) : a.id === 'vegas' ? FOCUS_H - lvDown : FOCUS_H;   // (as high over the low ground as before: the waterfront lowered, js/map3d/land.js WATER, the camera and what it looks at come down with the hills; a: another area than the one shown, for a fit to it)
    const liftOf = i => land.WATER && (land.VALLEY || HOODS[i].cx <= land.VEGAS_X) ? LIFT_LOW : LIFT;   // (how far a place rises when selected)
    const heights = () => { HOODS.forEach((h, i) => { HT[i] = RL && RL.has(i) ? RL.max[i] : land.topOf(i); }); HOODS.forEach((h, i) => { AY[i] = hAt(i, h.cx, h.cy); }); HMAX = Math.max.apply(null, HT) + LIFT; };
    heights();
    const STAR = HOODS.map(h => (SUBD[h.name] || []).some(s => s && s.star));
    const SIZE = HOODS.map((h, i) => Math.sqrt(Math.abs((PP[i] || []).reduce((s, poly) => s + poly.reduce((a, r, k) => a + (k ? -1 : 1) * Math.abs(Geom.area(r)), 0), 0)))); // the side of a square of the place's area
    const SIDE_X = HOODS.map((h, i) => { if (DETAIL[i] <= 1 || !PP[i]) return 0; const band = (BB[i][3] - BB[i][1]) * .2; let x = -Infinity; PP[i].flat().forEach(r => r.forEach(q => { if (Math.abs(q[1] - h.cy) <= band && q[0] > x) x = q[0]; })); return x > -Infinity ? x : BB[i][2]; }); // js/map.js: a detailed place is named beside it
    const LM_ID = Object.fromEntries(LANDS.map((l, j) => [l.id, j])), LM_STOP = new Set(['the', 'and', 'of', 'at', 'to', 'las', 'vegas', 'san', 'francisco', 'street', 'park']); // words a landmark's name may share with a place's and still be named (drawOverlay)
    const REGION_LBL = Object.keys(REGION_AT).filter(r => REGS[r] && G.regions[r]).map(r => ({ id: 'r:' + r, t: (r === 'sf' ? 'San Francisco' : REGS[r].label).toUpperCase(), p: proj(REGION_AT[r]) }));

    // ---- the page: two canvases after the flat map's (hidden), and the button that faces north again ----
    glc.className = 'm3d'; lbl.className = 'm3d m3d-labels'; glc.setAttribute('role', 'img'); glc.setAttribute('aria-label', canvas.getAttribute('aria-label') || 'Map'); lbl.setAttribute('aria-hidden', 'true');
    const north = document.createElement('button'); north.type = 'button'; north.className = 'm3d-north'; north.hidden = true; north.title = 'Face north'; north.setAttribute('aria-label', 'Face north');
    north.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="n" d="M12 3l3.6 9H8.4z"/><path class="s" d="M12 21l-3.6-9h7.2z"/></svg>';
    canvas.hidden = true; canvas.after(glc, lbl, north);

    // ---- state ----
    let W = 1, H = 1, dpr = 1, pr = 1, dFar = 1500, camV = 0;
    let area = AREAS[0];
    const cam = { x: 0, y: 0, w: Geom.NX };                               // what the app reads: the flat rectangle
    const cur = { cx: Geom.NX / 2, cz: Geom.NY / 2, w: Geom.NX, th: 0, off: 0, hk: 0, hs: false, hp: null }, goal = Object.assign({}, cur); // the centre, the width there, the heading, the tilt added by hand, how much of the lean is held off (0 to 1) and whether by the hand (else by a fit); hp: the angle the hand set (NAV), else null
    let mode = 'still', fly = null, vel = { x: 0, z: 0 }, glide = null, softT = 0, raf = 0, lastT = 0, govT = 0, userMoved = false, needs = true, ready = false, moving = false;
    let region = 'all', sel = -1, selSub = -1, hover = -1, hoverSub = -1, hoverSpot = null, quiz = false, press = -1;
    const colNow = HOODS.map(() => [200, 200, 200]), colTo = HOODS.map(() => [200, 200, 200]); let colAnim = false, paintAll = true;
    const alphaNow = new Float32Array(HOODS.length).fill(1), flagNow = new Uint8Array(HOODS.length), liftV = new Float32Array(HOODS.length), liftAnim = new Map();
    const farA = [1], markAnim = {}; let me = null, meT0 = 0, meTimer = 0, drawnSpots = [], lmBox = [], farNames = false;
    const lblA = new Map(), lblLast = new Map(), lmA = LANDS.map(() => 0), measureCache = new Map(), hoodCache = new Map();
    const P = {}; let LK = null, dark = false;                             // the tokens, and the look made from them
    const stat = { t0: now(), firstFrame: 0, build: { relief: now() - tRelief }, blocks: '', frames: 0, lastMs: 0, amb: 0, shadowDraws: 0, shadowAt: 0, busyAt: 0, unit: {}, unitMv: {}, unitN: {}, unitOver: {}, lost: 0 };
    // ---- the phone's smoothness (PH; ?m3d-phone=old: the map before it). Four things, none of which the picture shows:
    // one chain of animation frames (draw asked for the next frame whether or not one was asked for while it ran, so every kick() from inside a frame started another chain
    // that lived until the map came to rest: up to seven draws and seven turns of the pumps for one screen refresh);
    // the real buildings' shapes made in steps (rbBegin and rbAdvance below; js/map3d/real.js making), a building or a slice of the packing at a time, in place of a square in one piece;
    // two lots of lists let go once their meshes are made (js/map3d/models.js Builder.finish, js/map3d/eastbay.js half);
    // and what the coast, the streets, the houses' boxes, the parking lots and the ground things stand on are asked out of is kept in typed arrays, each thing once, not in Maps of lists (M3D.packed, js/map3d/land.js), and let go where only the making of a mesh asked for it.
    // unit(kind, ms): the longest single piece of work of each kind that could not be interrupted, since the page opened, and while the map moved (memory().units; the readout, js/map3d/bench.js)
    const PH = SW.phone, unit = (k, ms) => { worked(); const mv = moving || ptrs.size || fly; if (ms > (stat.unit[k] || 0)) stat.unit[k] = ms; if (mv && ms > (stat.unitMv[k] || 0)) stat.unitMv[k] = ms; stat.unitN[k] = (stat.unitN[k] || 0) + 1; if (ms > (mv ? 4 : 8)) stat.unitOver[k] = (stat.unitOver[k] || 0) + 1; };   // (unitOver: how many were over 4 ms while the map moved or 8 ms at rest, of unitN)
    // what is made, kept apart from what is drawn: the governor judges the drawing alone (govern). worked(): something was made or sent to the graphics card for the first time since the last frame. That is any unit
    // above; half a millisecond or more in a turn of the pumps and the roads (pumpTurn, restTurn, idleTurn) or of the coast (csPump) (workT); a turn of the makers with timers of their own (the start's steps, the close relief,
    // the coast's meshes, the East Bay's, the shaders compiled ahead); a new mesh that joins the scene (addOne), a big buffer sent at rest (upOne), the trees' buffer filled again (pkFill), a tunnel's mouth
    // made (tnStep), a draw outside a screen refresh. wk.now: since the last frame; wk.was: between that one and the one before; wk.n: how many in all (probe, sharpTold)
    const wk = { now: false, was: false, n: 0 }, workT = t0 => { if (now() - t0 >= 0.5) worked(); }; function worked() { wk.now = true; wk.n++; }
    // and the page's own copy of what the graphics card holds is let go (LG: js/map3d/models.js letGo): the arrays of what is made once and stays as it is. What is written again and again (the blocks'
    // heights and colours, the coast, the ribbons' fold, the street life) keeps its arrays. null: all kept, as before
    let held0 = false;   // (held0: the page's own asking to be held, api.hold; held is also set while the graphics card's memory is lost: holdNow)
    // only the part of a big mesh that is in view is sent to the graphics card (js/map3d/cut.js; ?m3d-fast=old: all of it, as before). What may be cut is said where its material is made (CUT.know), with how far its shader moves a point; the
    // page keeps a mesh's arrays until its boxes are worked out (letGo: wait)
    const CUT = SW.fast && M3D.cut && window.WeakRef ? M3D.cut.make(THREE, renderer, { busy: () => moving || ptrs.size > 0 || !!fly, held: a => !LG || LG.holds(a) > 0, did: t0 => workT(t0) }) : null;
    const LG = PH && M3D.letGo ? M3D.letGo.make(THREE, renderer, { busy: () => moving || ptrs.size > 0 || !!fly, wait: () => gov.probing, did: unit }) : null, letGo = (g, how) => { if (LG) LG.let(g, CUT ? Object.assign({}, how, { wait: () => !CUT.waits(g) && (!how || !how.wait || how.wait()) }) : how); }, realGl = (U, v) => { const g = RB.gl(THREE, U, v); if (CUT) CUT.know(g.mats.mat, { up: LIFT * 1.5, low: 0.5, foot: true, tall: () => fabU.uRise.value, moves: false }); if (LG) { const mk = g.mesh; g.mesh = (c, slot) => { const m = mk(c, slot); letGo(m.geometry, { name: 'real' }); return m; }; } return g; };
    // (how a landmark's arrays go: its points kept once each for whoever asks what it stands on, its light worked out before they go. o: what holds its model's names and materials: the landmark itself, or what a late one was made as (lvPart), not yet
    // the landmark's when its arrays go. false: nothing of it is let go: a late one's stand-in, one triangle that is not drawn)
    const lmHow = (ic, g, o = ic) => Object.assign({ name: 'landmark', table: ['normal', 'glow'], ahead: () => nightBuilt ? null : lmLight(ic, g, o), aheadW: 2 }, o.names.includes('lvWater') || o.names.includes('lvSpray') ? { skip: ['position'] } : { weld: ic });
    LGm = LG;
    // (one place's numbers changed, of a mesh that holds them all: only those are sent, not the list again whole. sendAll: all of it, said outright, as a part named in the same frame would else be all that goes)
    const sendAll = a => { if (a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); } a.needsUpdate = true; }, sendPart = (a, v0, v1) => { const R = CUT && a.updateRanges; if (R && !(R.length && R[0].count === a.array.length)) { if (R.length > 23) sendAll(a); else a.addUpdateRange(v0 * a.itemSize, (v1 - v0) * a.itemSize); } a.needsUpdate = true; };
    let ambUntil = 0, ambT = 0, ambLast = 0, ambTimer = 0, ambTick = false, olAnim = true, sunAt = 0, sunKey = '', fogLens = false, skyS = null, skyKey = '', skyDirty = false, skyTm = 0; // ambient motion: until when it runs, its own seconds, the timer of its next frame
    const poke = () => { ambUntil = now() + AMB_MS; };                    // a touch (or a move the app asked for): the ambient motion runs on from here
    const ambOn = () => AMBIENT && ready && Q.life && !RM.matches && !hid() && now() < ambUntil; // the governor's first step gives it up
    const insets = () => o.insets ? o.insets() : { top: 0, right: 0, bottom: 0, left: 0 };
    const kNow = () => W / cur.w;
    const hoodPx = i => (BB[i][2] - BB[i][0]) * kNow() * DETAIL[i];
    const topAt = i => HT[i] + liftV[i], anchY = i => AY[i] + liftV[i], gAt = (i, x, z) => hAt(i, x, z) + liftV[i]; // the highest point of a place as it stands (lifted when selected), the ground at its anchor, the ground at a point of it

    // ---- palette ----
    const spotCol = new Map(), spotColor = c => { let v = spotCol.get(c); if (v === undefined) { v = cssColor(c); spotCol.set(c, v); } return v; }; // a spot's colour, looked up once (again after refreshPalette: the theme or the palette changed)
    let RK = null; const placeCol = c => RK ? (PT.place(richRGB(c, RK.sat, RK.val, RK.green), dark)) : c; // a place's colour as this map paints it (the richer colour: more of it, a little less light by day, a little more at night)
    function refreshPalette() {
      spotCol.clear(); const cs = getComputedStyle(document.documentElement); for (const k in VARS) P[k] = cs.getPropertyValue(VARS[k]).trim() || '#888888';
      const w = hex2rgb(P.water); dark = (w[0] * .3 + w[1] * .59 + w[2] * .11) < 110;
      const R = dark ? null : RICHES[RICH], N = dark ? NIGHTS[NIGHT] : null, L = R ? richLook(LOOKS.paper, R) : N ? richLook(LOOKS.night, N) : LOOKS[dark ? 'night' : 'paper'], pal = Object.assign({}, BUILT[dark ? 'night' : 'paper']); RK = R || N;
      if (N) { for (const k in pal) if (!/^(lamp|clock|trim|boulevard|white\w*|lvNeon\w*|lvLed\w*)$/.test(k)) pal[k] = richHex(pal[k], N.built); P.gg = richHex(P.gg, N.bridge); P.steel = richHex(P.steel, N.bridge); P.water = richHex(P.water, N.water); P.landOther = richHex(P.landOther, N.land); P.land = richHex(P.land, N.land); }
      if (R) { for (const k in pal) if (!/^(lamp|clock|trim|boulevard|white\w*)$/.test(k)) pal[k] = richHex(pal[k], R.built); P.gg = richHex(P.gg, R.bridge); P.steel = richHex(P.steel, R.bridge); P.water = richHex(mixHex(P.water, '#5b8fbd', R.water[0]), R.water.slice(1)); P.landOther = richHex(P.landOther, R.land); P.land = richHex(P.land, R.land); } // (the 3D map's own copies of the tokens: the page's stay as they are)
      Object.assign(pal, { gg: P.gg, ggShade: mixHex(P.gg, '#000000', .1), ggCable: mixHex(P.gg, '#000000', .05), steel: P.steel, steelShade: mixHex(P.steel, '#000000', .14), steelCable: mixHex(P.steel, '#000000', .07), flag: P.accent, ribbon: P.want });
      // the water deepens towards the open sea and lightens at the shore; the land around the places is the flat map's, a little
      // lifted in the dark so it reads against the water under this light
      LK = Object.assign({}, L, { pal, water: P.water, deep: dark ? mixHex(P.water, '#000000', .38) : mixHex(P.water, P.coast, R ? R.deep : .43), shallow: dark ? mixHex(P.water, P.coast, .25) : mixHex(P.water, '#ffffff', .31), rim: dark ? P.coast : null,
        landHex: mixHex(P.landOther, P.land, dark ? 1.7 : .25), land: null, liftC: lin(L.lift), sideC: lin(L.side), accent: lin(P.accent), ink: lin(P.ink), okInk: lin(P.okInk), noInk: lin(P.noInk) });
      LK.land = lin(LK.landHex); LK.haze = L.bg;
      // the Sky appearance (js/app.js, js/sky.js): the real sun and weather at the map's area, laid over the look below (skyLook); null in Light, Dark
      // and System, where nothing here changes (its weather is asked for in applyLook)
      const S = skyS = o.sky ? o.sky(area.id) : null; skyKey = ''; skyArm();
      // the light theme follows the day, gently (js/map3d/air.js sun): the light swings from the east to the west, low and warm at
      // both ends; the hemisphere fills in what a low sun takes from the tops, so the places' colours read the same all day. In Sky, between
      // the real sunrise and sunset of the place (?m3d-hour has no say there: ?sky-at is its clock)
      if (!dark && AIR) {
        const d = new Date(), m = /[?&]m3d-hour=([\d.]+)/.exec(location.search), s = S && S.rise ? AIR.sun((S.at - S.rise) / 36e5, 0, [0, (S.set - S.rise) / 36e5]) : AIR.sun(m ? +m[1] : d.getHours() + d.getMinutes() / 60, Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5));
        const ki = L.key.i * (1 + 0.25 * s.low), top0 = L.key.i * Math.sin(L.key.el * Math.PI / 180);
        LK.key = { c: mixHex(L.key.c, '#ffc98a', s.warm * 0.8), i: ki, az: s.az, el: s.el };
        LK.hemi = { sky: mixHex(L.hemi.sky, '#f7ead6', s.warm * 0.7), ground: L.hemi.ground, i: L.hemi.i + 0.9 * Math.max(0, top0 - ki * Math.sin(s.el * Math.PI / 180)) };
        LK.haze = mixHex(L.bg, '#f3dcc0', s.warm * 0.55); LK.zenith = mixHex(L.zenith, '#b9bfd2', s.warm * 0.6); LK.glowK = L.glowK + s.warm * 0.5;
        sunKey = Math.round(s.az / 3) + '|' + Math.round(s.el / 2) + '|' + Math.round(s.warm * 20);
      }
      const bay = area.id !== 'vegas'; let own = null; if (dark && bay && M3D.far && M3D.far.N) { const L1 = LK; LK = Object.assign({}, L1); PT.look(LK, { lin, mixHex }, S, dark, true); if (S) skyLook(S); PT.after(LK, S, dark, { lin, mixHex }); own = { key: LK.key, hemi: LK.hemi }; LK = L1; }   // (own: the light of the night as it was at this very sky, for a lens and the quiz: farLight)
      PT.look(LK, { lin, mixHex }, S, dark, !bay); LK.own = own; LK.bay = bay;   // (the painted look's own light, air and colours over the theme's)
      if (S) skyLook(S);
      PT.after(LK, S, dark, { lin, mixHex });   // (the painted look's parts following the sky state just laid)
    }
    // ---- the Sky appearance: the real sky (js/sky.js state S) laid over the look just made (LK). Numbers and colours only: no new light, pass or
    // texture. By day, golden hour from 8 degrees of sun down to the horizon: the light and the sky warm, a band low over the sun, while a strong
    // cool fill keeps the places' own colours. By night (the page dark once the sun is a degree under): dusk, or dawn in the morning, cooler and
    // lighter with pink-gold low in the east and dimmer windows, blending into the full night look by 8 degrees under. The band and the warm light
    // sit where the sun really is. Over both: cloud, then rain, then fog, each by how much of it there is. SKY_GOLD..: the targets
    const SKY_GOLD = { key: '#ffb06c', hemiSky: '#cddbf0', hemiGround: '#c2ae98', hemiI: 1.5, haze: '#f6d0b2', zenith: '#76a4de', skyGlow: '#ff9a5c', glowK: 0.6, span: 0.55, band: '#ffb67a', bandK: 0.75 },
      SKY_MORN = { key: '#ffcb9c', hemiSky: '#d4e0f2', hemiGround: '#c4b4a4', hemiI: 1.5, haze: '#f2ddd2', zenith: '#82aee2', skyGlow: '#ffb08c', glowK: 0.4, span: 0.6, band: '#ffc6a4', bandK: 0.55 },
      SKY_DUSK = { haze: '#2c3a6a', zenith: '#0a1a48', band: '#f47a45', bandK: 1.1, span: 0.35, skyGlow: '#4b4a66', glowK: 0.05, key: '#f2aab0', keyI: 0.5, hemiSky: '#8094cc', hemiGround: '#3b3c50', hemiK: 1.3, landK: 1.25, water: '#34558c', deep: 0.1, wash: '#9db6da', fogC: '#7f8fb5', pale: '#b3bfd6', win: 0 },
      SKY_DAWN = { haze: '#7079a6', zenith: '#284a88', band: '#ffb08a', bandK: 1.5, span: 0.45, skyGlow: '#4b4a66', glowK: 0.05, key: '#ffcfb4', keyI: 0.85, hemiSky: '#a9b6dc', hemiGround: '#4a4858', hemiK: 1.75, landK: 1.6, water: '#4a6ea6', deep: 0.04, wash: '#b9cbe6', fogC: '#9aa8c8', pale: '#c3cde0', win: 0.55 };
    const azMix = (a, b, t) => { const d = ((b - a) % 360 + 540) % 360 - 180; return (a + d * t + 360) % 360; };   // (the short way round)
    function skyLook(S) {
      const L = LK, lp = lerp, mx = mixHex, grey = (h, t) => mx(h, '#8f969c', t);
      const reWater = w => { L.water = w; L.deep = dark ? mx(w, '#000000', .38) : mx(w, P.coast, RICHES[RICH] ? RICHES[RICH].deep : .43); L.shallow = dark ? mx(w, P.coast, .25) : mx(w, '#ffffff', .31); };
      const tintLand = (k, tint, t) => { const q = lin(tint); L.land = [0, 1, 2].map(j => lerp(L.land[j], q[j], t) * k); L.landHex = mx(L.landHex, tint, t); };
      L.fogK0 = L.fogK; L.fogAmt = 0; L.fogWide = false; L.band = '#000000'; L.bandK = 0; L.bandAz = S.az; L.span = 1; L.soft = 0;
      if (L.low) { const u0 = Math.min(1, Math.max(S.gold || 0, S.cloud || 0, S.wide ? 1 : 0.25 * (S.fog || 0)) / 0.4), u = u0 * u0 * (3 - 2 * u0); L.key = Object.assign({}, L.key, { i: L.key.i * lp(1, 1 / L.low.i, u), az: azMix(L.key.az, L.low.az, u), el: lp(L.key.el, L.low.el, u) }); L.hemi = Object.assign({}, L.hemi, { i: L.hemi.i * lp(1, 1 / L.low.h, u) }); L.shadowR = lp(L.shadowR, L.low.r, u); L.shadowNB = lp(L.shadowNB, 1, u); }   // (the plain day's low sun, js/map3d/paint.js LOW, is the plain day's only: by four tenths of the golden hour, of the cloud or of the fog's own share of the look (below: all of it when downtown is foggy too, a quarter of the west side's else) all of it is given back, the sun's place and share, the sky's light, the shadow's edge and bias, so those hours and a city in fog are lit exactly as they were)
      if (!dark && S.gold > 0) { // golden hour (the morning's a little cooler and pinker)
        const g = S.gold, T = S.dawn ? SKY_MORN : SKY_GOLD;
        L.key = { c: mx(L.key.c, T.key, g), i: L.key.i * lp(1, 1.12, g), az: azMix(L.key.az, S.az, g), el: lp(L.key.el, 13, g) };
        L.hemi = { sky: mx(L.hemi.sky, T.hemiSky, g), ground: mx(L.hemi.ground, T.hemiGround, g), i: lp(L.hemi.i, T.hemiI, g) };
        L.haze = mx(L.haze, T.haze, g); L.zenith = mx(L.zenith, T.zenith, g); L.skyGlow = mx(L.skyGlow, T.skyGlow, g); L.glowK = lp(L.glowK, T.glowK, g); L.span = lp(1, T.span, g);
        L.band = T.band; L.bandK = T.bandK * g; L.castA = lp(L.castA, 0.42, g); L.glint = lp(L.glint, 1.2, g); L.wash = mx(L.wash, '#fff3e4', g); L.pale = mx(L.pale, '#fffaf2', g);
        L.fog = [lp(L.fog[0], 3.2, g), L.fog[1], lp(L.fog[2] || 0.75, 1.2, g)]; reWater(mx(L.water, '#6c8fbb', 0.12 * g));
        if (RK) RK = Object.assign({}, RK, { sat: RK.sat * lp(1, 1.12, g) });   // (the low warm light greys the places' colours a little: a little more of each, so they stay apart)
      } else if (dark && S.tw < 1) { // dusk or dawn: the night's lights on, the sky still holding light low on the sun's side, fading as the sun sinks
        const k = 1 - S.tw, T = S.dawn ? SKY_DAWN : SKY_DUSK;
        L.haze = mx(L.haze, T.haze, k); L.zenith = mx(L.zenith, T.zenith, k); L.band = T.band; L.bandK = T.bandK * Math.pow(k, 0.7); L.span = lp(1, T.span, k);
        L.skyGlow = mx(L.skyGlow, T.skyGlow, k); L.glowK = lp(L.glowK, T.glowK, k); L.soft = Math.min(1, k * 4);   // (soft: the towns' glow eased in from the horizon, as long as there is dusk; the full night keeps its own look)
        L.key = { c: mx(L.key.c, T.key, k), i: lp(L.key.i, T.keyI, k), az: azMix(L.key.az, S.az, k), el: lp(L.key.el, 16, k) };
        L.hemi = { sky: mx(L.hemi.sky, T.hemiSky, k), ground: mx(L.hemi.ground, T.hemiGround, k), i: L.hemi.i * lp(1, T.hemiK, k) };
        tintLand(lp(1, T.landK, k), '#4b5e8c', 0.25 * k); reWater(mx(L.water, T.water, 0.6 * k)); L.deep = mx(L.deep, mx(L.water, '#000000', T.deep), k);
        L.glint = lp(L.glint, 0.45, k); L.wash = mx(L.wash, T.wash, k); L.fogC = mx(L.fogC, T.fogC, k); L.pale = mx(L.pale, T.pale, k); if (T.win) L.win = mx(L.win, '#000000', T.win * k);
      }
      const c = S.cloud, r = Math.min(1, S.rain / 0.7);   // (moderate rain has the whole rain look; heavier only more streaks)
      if (c > 0) { // overcast: a flat grey-white sky, soft even light, faint shadows, a little cooler and less saturated; at night a closer, duller dark
        if (!dark) {
          L.key = { c: mx(L.key.c, '#f2f4f6', c), i: L.key.i * lp(1, 0.45, c), az: azMix(L.key.az, 300, c), el: lp(L.key.el, 62, c) };
          L.hemi = { sky: mx(L.hemi.sky, '#e8ecef', c), ground: mx(L.hemi.ground, '#a9a69e', c), i: lp(L.hemi.i, 1.75, c) };
          L.haze = mx(L.haze, '#d8dde1', c); L.zenith = mx(L.zenith, '#c5ccd3', c); L.glowK *= 1 - c; L.castA = lp(L.castA, 0.08, c); L.span = lp(L.span, 1, c);
          tintLand(lp(1, 0.95, c), '#9aa3a8', 0.12 * c); L.pale = mx(L.pale, '#eceeef', c); L.wash = mx(L.wash, '#eef2f4', c); L.fogC = mx(L.fogC, '#f4f6f7', c);
          if (RK) RK = Object.assign({}, RK, { sat: RK.sat * lp(1, 0.88, c), val: RK.val * lp(1, 0.95, c) });
        } else { L.haze = mx(L.haze, '#161d27', c); L.zenith = mx(L.zenith, '#0e141c', c); L.glowK = lp(L.glowK, 0.2, c); L.skyGlow = mx(L.skyGlow, '#5a5560', c); L.hemi = Object.assign({}, L.hemi, { i: L.hemi.i * lp(1, 0.9, c) }); }
        reWater(grey(L.water, 0.5 * c)); L.glint = lp(L.glint, 0.1, c); L.bandK *= 1 - 0.85 * c;
      }
      if (r > 0) { // rain: a step darker, the haze closer (the far land fades sooner), the water dull; at night the far shore darker
        if (!dark) {
          L.key = Object.assign({}, L.key, { c: mx(L.key.c, '#e4e9ee', r), i: L.key.i * lp(1, 0.8, r) });
          L.hemi = { sky: mx(L.hemi.sky, '#d9e0e6', r), ground: mx(L.hemi.ground, '#9a9b98', r), i: lp(L.hemi.i, 1.55, r) };
          L.haze = mx(L.haze, '#b0b8bf', r); L.zenith = mx(L.zenith, '#9aa4ae', r); L.castA = lp(L.castA, 0.05, r);
          tintLand(lp(1, 0.905, r), '#9aa3a8', 0); L.pale = mx(L.pale, '#dfe2e4', r); L.wash = mx(L.wash, '#d4dadf', r); L.fogC = mx(L.fogC, '#e4e8eb', r);
          if (RK) RK = Object.assign({}, RK, { sat: RK.sat * lp(1, 0.91, r), val: RK.val * lp(1, 0.926, r) });
        } else L.landHex = mx(L.landHex, '#000000', 0.3 * r);
        reWater(grey(L.water, 0.2 * r)); L.glint = lp(L.glint, 0, r); L.wave = lp(L.wave, 0.03, r);
        L.fog = [lp(L.fog[0], dark ? 0.9 : 1.0, r), lp(L.fog[1], dark ? 4.6 : 4.8, r), lp(L.fog[2] || 0.75, dark ? 0.5 : 0.55, r)];
        const st = smooth(S.rain, 0.75, 1); if (st > 0 && !dark) { L.haze = mx(L.haze, '#959ca4', st * 0.7); L.zenith = mx(L.zenith, '#838c96', st * 0.7); L.key = Object.assign({}, L.key, { i: L.key.i * lp(1, 0.85, st) }); L.hemi = Object.assign({}, L.hemi, { i: L.hemi.i * lp(1, 0.92, st) }); }   // (a storm: a step darker again)
      }
      const fa = Math.max(S.fog, S.wide ? 1 : 0);
      if (fa > 0) { // fog: the bank (updateScene) as foggy as the west side is, wider and thicker when downtown is foggy too; then also the haze closer and whiter, no sun glow
        L.fogAmt = fa; if (S.wide) { L.fogWide = true; L.fogK = dark ? 0.32 : 0.75; }
        const a = S.wide ? 1 : 0.25 * fa;
        if (!dark) { L.haze = mx(L.haze, '#e9ebeb', a); L.zenith = mx(L.zenith, '#dde2e5', a); L.key = Object.assign({}, L.key, { i: L.key.i * lp(1, 0.6, a), c: mx(L.key.c, '#f6f4f0', a) }); L.hemi = Object.assign({}, L.hemi, { i: L.hemi.i * lp(1, 1.2, a), sky: mx(L.hemi.sky, '#f1f3f4', a) }); L.castA = lp(L.castA, 0.1, a); L.fogC = mx(L.fogC, '#ffffff', a); reWater(grey(L.water, 0.25 * a)); }
        L.glowK *= 1 - a; L.glint = lp(L.glint, 0.1, a); L.bandK *= 1 - a; if (S.wide) L.fog = [lp(L.fog[0], 0.9, a), lp(L.fog[1], 4.6, a), lp(L.fog[2] || 0.75, 0.5, a)];
      }
      skyKey = S.key;
    }
    // the look follows the sky while the map rests: once a minute (none while the page is hidden) the state is looked at again and, when its key
    // changed, a frame is asked for (draw makes the new look there, never under a gesture); the weather is asked for again when js/sky.js's is old
    function skyArm() {
      clearTimeout(skyTm); skyTm = 0; if (!skyS || dead || hid()) return;
      skyTm = setTimeout(() => { skyTm = 0; if (dead) return; const S = o.sky ? o.sky(area.id) : null; if (S && window.Sky) Sky.weather(area.id); if (!S || S.key !== skyKey) { skyDirty = true; kick(); } else skyArm(); }, 60000);
    }
    // ---- the rain (the Sky appearance): fine slanted streaks, two depths, over the scene and under the names. It falls only while it rains, the map is in sight (not under the phone's
    // full sheet) and the page is shown; under reduced motion one still picture of it. The scene is never drawn for it, so the map still sleeps at rest.
    // It is laid into the map's own frame, as that frame's last draw call (rainLay: one small tilted rectangle a streak, its soft edges worked out in the shader), so a map that moves in the
    // rain draws what it draws in clear weather and that one call. At rest, with no frame of the map's coming, a small loop of its own lays the finished frame on the canvas again (the last
    // stage keeps it: js/map3d/post.js again) and the streaks over it, 24 times a second at most.
    // Before, and still with ?m3d-rain=old, it was a canvas of its own over the map's, as large as the screen in pixels (rain.cv), cleared and drawn again on a loop of its own and laid over
    // the map by the browser. That is still what is used where the map's canvas is less fine than the screen (rainFit: the governor's lower levels, a phone in Low Power Mode)
    const RAINGL = qsv('rain') !== 'old';
    const rain = { cv: null, g: null, gl: null, k: 0, drops: [], W: 0, H: 0, dpr: 1, raf: 0, last: 0, t: 0, seed: 1234567, mo: null, bad: false };
    const rainRnd = () => (rain.seed = (rain.seed * 48271) % 2147483647) / 2147483647, RAIN_SLANT = 0.2, RAIN_GAP = 1000 / 24, RAIN_STEP = 1000 / 32;
    const rainSeen = () => !dead && !hid() && !(isPhone() && document.documentElement.classList.contains('sheet-full'));
    // can the map's own frame hold it: the last stage draws, and the canvas is as fine as the screen (up to 3). Not so on a phone whose sharp frames at rest are off (SP: a slowed screen as in Low Power
    // Mode, given up, or the graphics memory lost once): its canvas is at ratio 2 then, in the rain as in any weather, and the rain is on a canvas of its own
    const rainFit = () => RAINGL && !rain.bad && !!POST && POST.live() && Q.post !== false && !Q.postOff && (SHARP || dpr <= 2) && pr >= Math.min(3, dpr) - 0.01;
    function rainSet(k) {
      k = clamp(+k || 0, 0, 1);
      if (!k) { if (rain.k) { cancelAnimationFrame(rain.raf); rain.raf = 0; rainLayer(false); rainFree(); if (POST) POST.unkeep(); rain.mo.disconnect(); rain.mo = null; } rain.k = 0; return; }
      if (!rain.mo) { rain.mo = new MutationObserver(rainGo); rain.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); }
      rain.k = k; rainLayer(!rainFit()); rainSize(); rainDraw(0); rainGo();
    }
    function rainLayer(on) { // the canvas of its own, made (and the finished frame kept for the rain in the map's let go) or taken away
      if (on && POST) POST.unkeep();
      if (on && !rain.cv) { rain.cv = document.createElement('canvas'); rain.cv.className = 'm3d m3d-rain'; rain.cv.setAttribute('aria-hidden', 'true'); glc.after(rain.cv); rain.g = rain.cv.getContext('2d'); }
      else if (!on && rain.cv) { rain.cv.remove(); rain.cv.width = rain.cv.height = 0; rain.cv = rain.g = null; }
    }
    function rainSize() { // the drops for the stage's size and the strength: far ones many, short, hair-thin and faint; near ones fewer, longer, a touch wider, faster
      if (!rain.k) return; rain.dpr = Math.min(3, window.devicePixelRatio || 1); rain.W = W; rain.H = H; if (rain.cv) { rain.cv.width = Math.round(W * rain.dpr); rain.cv.height = Math.round(H * rain.dpr); }
      const n = W * H / 1e4 * (0.35 + 0.65 * rain.k); rain.seed = 1234567; rain.drops = []; if (rain.gl) rain.gl.n = -1;
      for (let i = 0; i < n * 4; i++) rain.drops.push({ x: rainRnd() * W, y: rainRnd() * H, len: 7 + rainRnd() * 7, w: 0.55, a: 0.12 + rainRnd() * 0.10, v: 900 + rainRnd() * 250 });
      for (let i = 0; i < n * 0.8; i++) rain.drops.push({ x: rainRnd() * W, y: rainRnd() * H, len: 16 + rainRnd() * 14, w: 0.85, a: 0.14 + rainRnd() * 0.12, v: 1500 + rainRnd() * 400 });
    }
    function rainFall(dt) { for (const d of rain.drops) { d.y += d.v * dt; d.x += d.v * dt * RAIN_SLANT; if (d.y - d.len > rain.H) { d.y -= rain.H + d.len + rainRnd() * 40; d.x = rainRnd() * (rain.W + rain.H * RAIN_SLANT) - rain.H * RAIN_SLANT; } } }
    function rainDraw(dt) { // the drops moved on, and drawn on their own canvas where they have one
      rainFall(dt); if (!rain.cv) return; const g = rain.g, col = dark ? '206,220,240' : '255,255,255', edge = '96,110,124', ak = 0.75 + 0.25 * rain.k;
      g.setTransform(rain.dpr, 0, 0, rain.dpr, 0, 0); g.clearRect(0, 0, rain.W, rain.H); g.lineCap = 'round';
      for (const d of rain.drops) {
        const x1 = d.x, y1 = d.y, x0 = x1 - d.len * RAIN_SLANT, y0 = y1 - d.len, gr = g.createLinearGradient(x0, y0, x1, y1), a = d.a * ak;
        // a streak: clear at its tail, its colour towards the head; by day a hair of darker edge so it reads on the pale ground too
        gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(1, `rgba(${col},${Math.min(0.75, a * (dark ? 1.2 : 2.6)).toFixed(3)})`);
        if (!dark) { g.strokeStyle = `rgba(${edge},${(a * 0.45).toFixed(3)})`; g.lineWidth = d.w + 0.6; g.beginPath(); g.moveTo(x0 + 0.4, y0 + 2); g.lineTo(x1 + 0.4, y1); g.stroke(); }
        g.strokeStyle = gr; g.lineWidth = d.w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
    }
    // in the map's frame: the same streaks, the edge's line and the streak's over it with round ends as above, in points of the screen from the tail; line: how much of a pixel a line covers
    function rainMake() {
      const mat = new THREE.ShaderMaterial({ uniforms: { uSize: { value: new THREE.Vector2() }, uPr: { value: 1 }, uK: { value: new THREE.Vector2() }, uCol: { value: new THREE.Vector3() } },
        vertexShader: `attribute vec2 aAt; attribute vec3 aOf; uniform vec2 uSize; uniform float uPr; varying vec2 vP; varying vec3 vOf;
void main() { vec2 d = vec2(${RAIN_SLANT.toFixed(3)}, 1.0) * aOf.x, u = normalize(d); float m = aOf.y * 0.5 + 0.8 + 1.0 / uPr; vP = u * mix(-m, length(d) + m, position.x) + vec2(u.y, -u.x) * position.y * m; vOf = aOf;
  vec2 p = aAt - d + vP; gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0); }`,
        fragmentShader: `uniform float uPr; uniform vec2 uK; uniform vec3 uCol; varying vec2 vP; varying vec3 vOf;
float line(vec2 p, vec2 a, vec2 b, float r) { vec2 q = b - a; float d = distance(p, a + q * clamp(dot(p - a, q) / dot(q, q), 0.0, 1.0)) * uPr; r *= uPr; return max(0.0, min(r, d + 0.5) - max(-r, d - 0.5)); }
void main() { vec2 d = vec2(${RAIN_SLANT.toFixed(3)}, 1.0) * vOf.x; float r = vOf.y * 0.5, m = line(vP, vec2(0.0), d, r) * min(0.75, vOf.z * uK.x) * clamp(dot(vP, d) / dot(d, d), 0.0, 1.0), e = uK.y > 0.0 ? line(vP, vec2(0.4, 2.0), d + vec2(0.4, 0.0), r + 0.3) * vOf.z * uK.y : 0.0;
  gl_FragColor = vec4(uCol * m + vec3(96.0, 110.0, 124.0) / 255.0 * e * (1.0 - m), m + e * (1.0 - m)); }`,
        depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat), sc = new THREE.Scene(); mesh.frustumCulled = false; sc.add(mesh); return { mat, mesh, sc, at: null, n: -1, cam: new THREE.Camera(), asked: false };
    }
    function rainFree() { if (rain.gl) { rain.gl.mesh.geometry.dispose(); rain.gl.mat.dispose(); rain.gl = null; } }
    function rainLay(more) { // over what the canvas now shows; more: 1, one draw call more of the map's frame (for stats()); 0, over a frame laid again, which counts nothing
      const G = rain.gl || (rain.gl = rainMake()), n = rain.drops.length, u = G.mat.uniforms, ak = 0.75 + 0.25 * rain.k;
      if (G.n !== n) { const g = new THREE.InstancedBufferGeometry(), of = new Float32Array(n * 3); rain.drops.forEach((d, i) => of.set([d.len, d.w, d.a], i * 3)); G.mesh.geometry.dispose(); G.mesh.geometry = g; G.n = g.instanceCount = n; G.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.setAttribute('aAt', G.at); g.setAttribute('aOf', new THREE.InstancedBufferAttribute(of, 3)); }
      const A = G.at.array; for (let i = 0; i < n; i++) { A[i * 2] = rain.drops[i].x; A[i * 2 + 1] = rain.drops[i].y; } G.at.needsUpdate = true;
      u.uSize.value.set(W, H); u.uPr.value = pr; u.uK.value.set(ak * (dark ? 1.2 : 2.6), dark ? 0 : ak * 0.45); if (dark) u.uCol.value.set(206 / 255, 220 / 255, 240 / 255); else u.uCol.value.set(1, 1, 1);
      const ir = renderer.info.render, c = ir.calls, t = ir.triangles, was = renderer.autoClear; renderer.autoClear = false; try { renderer.setRenderTarget(null); renderer.render(G.sc, G.cam); } finally { renderer.autoClear = was; } ir.calls = c + more; ir.triangles = t + n * 2 * more;
      if (!G.asked) { G.asked = true; const p = renderer.properties.get(G.mat).currentProgram; if (p && p.diagnostics && p.diagnostics.runnable === false) throw new Error('its shader'); }
    }
    function rainFail(e) { console.warn('3D map, the rain on a canvas of its own: ' + (e && e.message || e)); rain.bad = true; rainFree(); rainLayer(true); rainSize(); rainDraw(0); rainGo(); }
    // a frame of the map's, just drawn: the rain laid in it, moved on where a thirtieth of a second has gone by. Where such a frame has come not to hold it, or to hold it again: the one way or the other
    function rainFrame() {
      if (!rain.k) return; const fit = rainFit(); if (fit === !!rain.cv) { rainLayer(!fit); if (!fit) { rainSize(); rainDraw(0); rainGo(); } } if (!fit) return;
      const s = rain.t - rain.last; if (s >= RAIN_STEP && !RM.matches && rainSeen()) { rainFall(rain.last ? Math.min(0.05, s / 1000) : 0); rain.last = rain.t; stat.rainFrames = (stat.rainFrames || 0) + 1; }
      try { rainLay(1); } catch (e) { rainFail(e); }
    }
    // a refresh of the screen without the scene drawn: the drops moved on, 24 times a second at most, on their own canvas or over the finished frame laid again. Between the frames of the ambient
    // motion, 30 a second, those hold it and this only waits, unless one comes late. No finished frame there (let go, or none drawn yet with the rain in it): the scene is drawn once more, which keeps one, and moves them on
    function rainStep(t) {
      if (t - rain.last < RAIN_GAP - 2 || (!rain.cv && ambTimer && !gov.probing && t - rain.last < 45)) return;
      if (!rain.cv && !(rainFit() && POST.again())) { if (stat.firstFrame) { needs = true; kick(); } return; }
      const dt = rain.last ? Math.min(0.05, (t - rain.last) / 1000) : 0; rain.last = t; rainDraw(dt); stat.rainFrames = (stat.rainFrames || 0) + 1; if (!rain.cv) try { rainLay(0); } catch (e) { rainFail(e); }
    }
    // a frame of the map's own that has not drawn the scene (names that fade, work the pumps still have, models on their way: draw): the rain in it falls on all the same
    function rainRest(t) { if (rain.k && !rain.cv && !RM.matches && rainSeen()) rainStep(t); }
    // its own loop. On a canvas of its own it always runs; else only while no frame of the map's is asked for: those hold the rain (rainFrame, rainRest), and start this again as they end
    function rainTick(t) { rain.raf = 0; if (!rain.k || RM.matches || !rainSeen() || (!rain.cv && raf)) return; rainStep(t); if (!rain.raf && (rain.cv || !raf)) rain.raf = requestAnimationFrame(rainTick); }
    function rainGo() { if (rain.k && !rain.raf && !RM.matches && rainSeen() && (rain.cv || !raf)) { if (rain.cv) rain.last = 0; rain.raf = requestAnimationFrame(rainTick); } }
    RM.addEventListener('change', () => { if (rain.k) { rainDraw(0); rainGo(); } }, { signal: sig });

    // ---- the camera ----
    const dOf = w => w * F * H / (2 * W);                                 // how far the camera stands for a ground width w at the centre
    const phBase = d => lerp(PH_NEAR, PH_FAR, smooth(Math.log(d), Math.log(D_NEAR), Math.log(dFar)));
    const phAuto = (d, hk) => phBase(d) + (1 - (hk || 0)) * LEAN * (PH_LEAN - PH_NEAR) * (1 - smooth(Math.log(d), Math.log(D_LEAN0), Math.log(D_LEAN1)));   // (the zoom's own tilt: the lean on it, less what a fit holds off)
    const leanBack = (s, w) => { if (s.hk > 0 && !s.hs && w < s.w) s.hk = Math.max(0, s.hk - Math.log(s.w / w) / Math.log(LEAN_BACK)); };   // a zoom in by hand from s.w to w gives back the lean a fit held off
    const phTop = (d, a) => Math.min(PH_MAX, a + PH_ADD, Math.max(a, Math.acos(Math.min(1, CAM_CLEAR / d)))); // (closer in than CAM_CLEAR allows the zoom's own tilt, ZOOM: the view does not tip down as it comes in)
    const phTopH = d => Math.min(lerp(PH_MAX, PH_WIDE, smooth(Math.log(d), Math.log(D_WIDE0), Math.log(D_WIDE1))), Math.max(phAuto(d, 0), Math.acos(Math.min(1, CAM_CLEAR / d))));   // (an angle the hand set: no limit but the ground's from D_WIDE0 (about 14 km of ground across a phone) in; wider than that it is drawn no lower than PH_WIDE allows, all of the way there by D_WIDE1 (about 45 km), so the far edge of the modelled land never stands on the horizon, and it is the hand's again on the way back in)
    const phOf = (w, off, hk, hp) => { const d = dOf(w); if (hp != null) return clamp(hp, PH_MIN, phTopH(d)); const a = phAuto(d, hk); return clamp(a + off, PH_MIN, phTop(d, a)); };
    const vexOf = d => RL ? 1 + (VEX_HILLS - 1) * smooth(Math.log(d), Math.log(220), Math.log(1400)) : 1 + (VEX_FAR - 1) * smooth(Math.log(d), Math.log(240), Math.log(1700)); // heights stretch as the map zooms out, so the hills still stand up when they are a few pixels wide (real ground, which no longer stands at each place's highest point all over, is stretched further)
    // position and axes for a state { cx, cz, w, th, off }
    // (over real ground a low, close camera also keeps clear of the hill it stands over: the tilt comes up until it is CAM_OVER
    // above the ground under it, so a view carried towards a mountain rides up its side instead of entering it; only in the bay:
    // outside the height grids heightAt answers with their edge, which means nothing there)
    // (close in, a low camera also keeps clear of the tall landmarks round it, Salesforce Tower: within CAM_LM of a tower's plan it stands CAM_LM
    // above its top, easing back to its own tilt by three times that, so the view never stands inside one; camTall: the landmarks tall enough to matter)
    let camTall = []; const CAM_LM = 0.3;
    function camOf(s, a = area) {
      const d = dOf(s.w), st = Math.sin(s.th), ct = Math.cos(s.th); let ph = phOf(s.w, s.off, s.hk, s.hp);
      for (let q = 0; q < 2 && camTall.length && d < 60; q++) { const r = d * Math.sin(ph), x = s.cx + r * st, z = s.cz + r * ct, y = focusY(a) + d * Math.cos(ph); let need = -Infinity;
        for (const ic of camTall) { const top = ic.y + ic.h * (ic.sv || ic.tv) + CAM_LM, e = Math.hypot(x - ic.x, z - ic.z) - ic.r * (ic.sh || ic.tk); if (top > y && e < CAM_LM * 3) need = Math.max(need, ic.y + (top - ic.y) * (1 - smooth(e, CAM_LM, CAM_LM * 3))); }
        if (!(need > y)) break; ph = Math.max(PH_MIN, Math.acos(clamp((need - focusY(a)) / d, -1, 1))); }
      if (RL && area.id === 'bay' && ph > 0.8 && focusY(a) + d * Math.cos(ph) < HMAX * VEX_HILLS + CAM_OVER) { const vx = vexOf(d); for (let q = 0; q < 3; q++) { const r = d * Math.sin(ph), x = s.cx + r * st, z = s.cz + r * ct, g = Math.max(RL.heightAt(x, z), RL.heightAt(x + 1.2, z), RL.heightAt(x - 1.2, z), RL.heightAt(x, z + 1.2), RL.heightAt(x, z - 1.2)) * vx + CAM_OVER; if (focusY(a) + d * Math.cos(ph) >= g) break; ph = Math.max(PH_MIN, Math.acos(clamp((g - focusY(a)) / d, -1, 1))); } }
      const sp = Math.sin(ph), cp = Math.cos(ph);
      const fx = -sp * st, fy = -cp, fz = -sp * ct, rl = Math.hypot(fz, fx) || 1, rx = -fz / rl, rz = fx / rl;
      return { d, ph, vex: vexOf(d), px: s.cx + d * sp * st, py: focusY(a) + d * cp, pz: s.cz + d * sp * ct, fx, fy, fz, rx, rz, ux: -rz * fy, uy: rz * fx - rx * fz, uz: rx * fy, g: F * H / 2 };
    }
    // a world point on screen: [x, y, depth along the view]
    function project(c, X, Y, Z) { const vx = X - c.px, vy = Y - c.py, vz = Z - c.pz, zc = vx * c.fx + vy * c.fy + vz * c.fz, s = c.g / (zc > 1e-6 ? zc : 1e-6); return [W / 2 + (vx * c.rx + vz * c.rz) * s, H / 2 - (vx * c.ux + vy * c.uy + vz * c.uz) * s, zc]; }
    // whether the real buildings a model hangs on (M3D.lmTown on: the squares of js/map3d/real.js they stand in, [[ix, iz], ...]) stand, every one of them and at its full height: not without the real buildings (?m3d-real=off, or given up), nor where a lighter picture leaves the lower ones out (Q.fab), nor until each square is made and has risen. roof: it lies on the roof of one (js/map3d/sfpark.js): not on the plain buildings either, which are drawn to another height with all that stands on them
    const townUp = t => !!rb.gen && !(t.roof && (LOOK.v === '0' || M3D.heroes.ok === false)) && Q.fab >= 1 && fabU.uGrow.value >= 0.98 && !!t.on && t.on.length > 0 && t.on.every(([i, j]) => { const ch = rb.chunks.get(i * 65536 + j); return !!ch && !!ch.m && !ch.wait && ch.g >= 1; });
    // a model as long as a neighbourhood (M3D.lmTown: { r, at: [[x, z], ...] }, circles of ground it lies in, from its point): how deep in the view the nearest of them that shows stands, 0 where none does. Its own point may be behind the camera, or in one ball with the view when nothing of it is
    function townZ(t, ic, y, c) { let near = 0; const w = W / 2, h = H / 2, lw = Math.hypot(c.g, w), lh = Math.hypot(c.g, h); for (const [x, z] of t.at) { const vx = ic.x + x - c.px, vy = y - c.py, vz = ic.z + z - c.pz, d = vx * c.fx + vy * c.fy + vz * c.fz; if (d < -t.r || Math.abs(vx * c.rx + vz * c.rz) * c.g - w * d > t.r * lw || Math.abs(vx * c.ux + vy * c.uy + vz * c.uz) * c.g - h * d > t.r * lh) continue; const q = Math.max(d, 0.5); if (!near || q < near) near = q; } return near; }
    function rayOf(c, sx, sy) { const a = (sx - W / 2) / c.g, b = -(sy - H / 2) / c.g; return [c.fx + c.rx * a + c.ux * b, c.fy + c.uy * b, c.fz + c.rz * a + c.uz * b]; }
    // the point of the plane y under a screen point (a view that looks past the horizon there gets a point far off, not none)
    function planeAt(c, sx, sy, y) { const r = rayOf(c, sx, sy), far = c.d * 12, dy = r[1] < -1e-4 ? r[1] : -1e-4; let t = (y - c.py) / dy; const hl = Math.hypot(r[0], r[2]); if (t * hl > far) t = far / hl; return [c.px + r[0] * t, c.pz + r[2] * t]; }
    const groundAt = (s, sx, sy, a = area) => planeAt(camOf(s, a), sx, sy, focusY(a));
    const camNow = () => { const c = camOf(cur); if (ready) c.vex = vex; return c; }; // the view on screen, with the height stretch the scene was last drawn with
    const stateOf = v => ({ cx: v.x + v.w / 2, cz: v.y + v.w * H / W / 2, w: v.w, th: v.th != null ? v.th : goal.th, off: v.off != null ? v.off : goal.off, hk: v.hk != null ? v.hk : goal.hk, hs: v.hs != null ? v.hs : goal.hs, hp: v.hp !== undefined ? v.hp : v.off != null ? null : goal.hp }); // (a view that names its own tilt and no angle by hand has none)
    const viewOf = s => ({ x: s.cx - s.w / 2, y: s.cz - s.w * H / W / 2, w: s.w, th: s.th, off: s.off, hk: s.hk, hs: s.hs, hp: s.hp });
    let lastV = null, lastC = null, lastK = -1;
    const camFor = v => { if (!v) return camNow(); if (v !== lastV || lastK !== camV) { lastV = v; lastK = camV; const s = stateOf(v); lastC = camOf(s, areaObj(s.cx, s.cz)); } return lastC; }; // a view's camera, kept while the same view is asked about
    const maxW = (a = area) => Math.max(a.r[2] - a.r[0], (a.r[3] - a.r[1]) * W / H) * 2.2;
    const SIGN = M3D.lvSign && { ...M3D.lvSign, p: proj(M3D.lvSign.at) };   // (js/map3d/icons-lv2.js: the Welcome sign, small and all in its letters: the camera may come closer to it than elsewhere, by hand with the view's middle by it, less so the further that is from it, so a pan away from it eases back out; a view framed on anything else, fitView, keeps to the usual closest. tight: a finger that stops a flight from it on the way, nearer than the map may be there, is not thrown back: the least width comes back to its own in half a second)
    let tight = null; const tighten = () => { const m = minW(cur); tight = cur.w < m * 0.999 ? { k: cur.w / m, t: now() } : null; }
    const hazeD = c => SIGN ? Math.max(c.d, dOf(minW({ cx: 0, cz: 0, fit: true }))) : c.d;   // the distance the haze is reckoned from, drawn (updateScene) and hit (hitTest): the camera's own; by the Welcome sign, closer than the camera comes elsewhere, it stays as it is at the usual closest: the hotels behind keep their colours
    const minW = (s = cur) => Math.max(U * 0.012 / ZOOM, D_MIN * 2 * W / (F * H)) * (SIGN && !s.fit ? lerp(SIGN.w, 1, smooth(Math.hypot(s.cx - SIGN.p[0], s.cz - SIGN.p[1]), SIGN.r[0], SIGN.r[1])) : 1) * (tight && !s.fit ? lerp(tight.k, 1, smooth(now() - tight.t, 0, 500)) : 1);
    function limit(s, a = area) { s.w = clamp(s.w, minW(s), maxW(a)); const h = s.w * H / W; s.cx = clamp(s.cx, a.r[0] - s.w * .05, a.r[2] + s.w * .05); s.cz = clamp(s.cz, a.r[1] - h * .05, a.r[3] + h * .05); return s; }
    function sync() { cam.x = cur.cx - cur.w / 2; cam.y = cur.cz - cur.w * H / W / 2; cam.w = cur.w; }

    // ---- what stands where ----
    // Geom.inPolys (pieces: an outer ring, then its holes) with the same answer, faster: each set of pieces read once into flat arrays with
    // the box of each piece, kept while the set is the same array of the same length (the places' plans and tops are made once)
    const polysF = new WeakMap(), ringIn = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const flatOf = polys => { let F = polysF.get(polys);
      if (!F || F.n !== polys.length) { F = { n: polys.length, p: polys.map(poly => { const b = [Infinity, Infinity, -Infinity, -Infinity], rs = poly.map((r, k) => { const a = new Float64Array(r.length * 2); r.forEach((q, m) => { a[m * 2] = q[0]; a[m * 2 + 1] = q[1]; if (!k) { if (q[0] < b[0]) b[0] = q[0]; if (q[0] > b[2]) b[2] = q[0]; if (q[1] < b[1]) b[1] = q[1]; if (q[1] > b[3]) b[3] = q[1]; } }); return a; }); return { b, rs }; }) }; polysF.set(polys, F); } return F; };
    const inPolys = (polys, x, y) => { const F = flatOf(polys);
      for (const P of F.p) { const b = P.b; if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || !ringIn(P.rs[0], x, y)) continue; let hole = false; for (let k = 1; k < P.rs.length && !hole; k++) hole = ringIn(P.rs[k], x, y); if (!hole) return true; } return false; };
    const placeAt = (L, x, y) => { for (let i = 0; i < HOODS.length; i++) { const bb = BB[i]; if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue; if (inPolys(L[i], x, y)) return i; } return -1; };
    const hoodAt = (x, y) => placeAt(PPD, x, y);                          // the place whose block stands at a point
    // hoodAt with the same answer, for who asks it hundreds of thousands of times (the freeways' plan, js/map3d/roads.js): a grid of half units, each cell that no edge of a block passes through answered once for all of it (0: not asked yet, 1: an edge in it,
    // asked place by place as ever, else the place + 3), in squares of 32 by 32 made as they are needed. Made when first asked for
    function hoodGrid() {
      const O = 256, N = 512, B = new Array(N * N).fill(null), sq = (i, j) => B[(j >> 5) * N + (i >> 5)] || (B[(j >> 5) * N + (i >> 5)] = new Int16Array(1024));
      const mark = (ax, ay, bx, by) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4)), E = 1e-4; for (let q = 0; q < n; q++) { const x0 = ax + (bx - ax) * q / n, y0 = ay + (by - ay) * q / n, x1 = ax + (bx - ax) * (q + 1) / n, y1 = ay + (by - ay) * (q + 1) / n, i0 = Math.floor((Math.min(x0, x1) - E + O) * 2), i1 = Math.floor((Math.max(x0, x1) + E + O) * 2), j0 = Math.floor((Math.min(y0, y1) - E + O) * 2), j1 = Math.floor((Math.max(y0, y1) + E + O) * 2); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) sq(i, j)[(j & 31) << 5 | i & 31] = 1; } };
      for (let h = 0; h < HOODS.length; h++) { const b = BB[h]; mark(b[0], b[1], b[2], b[1]); mark(b[2], b[1], b[2], b[3]); mark(b[2], b[3], b[0], b[3]); mark(b[0], b[3], b[0], b[1]); for (const poly of PPD[h]) for (const r of poly) for (let a = 0, c = r.length - 1; a < r.length; c = a++) mark(r[c][0], r[c][1], r[a][0], r[a][1]); }
      return (x, y) => { const i = Math.floor((x + O) * 2), j = Math.floor((y + O) * 2); if (!(i >= 0 && j >= 0 && i < N * 32 && j < N * 32)) return hoodAt(x, y); const s = sq(i, j), q = (j & 31) << 5 | i & 31, v = s[q]; if (v > 1) return v - 3; const h = hoodAt(x, y); if (!v) s[q] = h + 3; return h; };
    }
    const firstAt = (x, y) => placeAt(PP, x, y);                          // the place the flat map's hit test gives there: the first in the list
    const hoodOf = (x, y) => { const k = x + ',' + y; let i = hoodCache.get(k); if (i === undefined) { if (hoodCache.size > 4000) hoodCache.clear(); i = hoodAt(x, y); hoodCache.set(k, i); } return i; };
    const ringNear = (r, x, y, d2) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], ay = r[j][1], dx = r[i][0] - ax, dy = r[i][1] - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t - x, qy = ay + dy * t - y; if (qx * qx + qy * qy <= d2) return true; } return false; };
    const polysOff = (polys, x, y) => { let m = Infinity; for (const poly of polys) for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0], ay = r[j][1], dx = r[i][0] - ax, dy = r[i][1] - ay, l2 = dx * dx + dy * dy, t = l2 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0; m = Math.min(m, Math.hypot(ax + dx * t - x, ay + dy * t - y)); } return m; };   // (how far a point is from a set's edges)
    const nearPolys = (polys, x, y, d) => { const F = flatOf(polys); for (let k = 0; k < polys.length; k++) { const b = F.p[k].b; if (x < b[0] - d || x > b[2] + d || y < b[1] - d || y > b[3] + d) continue; if (polys[k].some(r => ringNear(r, x, y, d * d))) return true; } return false; };   // (is a point within d of a set's edges: by each piece's box first, as inPolys)
    // the height of what stands at a map point: the top of the place there (the tallest one within `near` of it: a point on a
    // boundary belongs to the block it edges), else the water
    const sandTop = (x, y) => { const s = csSand(x, y); return s ? s.y + (s.i >= 0 ? liftV[s.i] * s.lw : 0) : -1; };   // (a beach's surface as it stands, risen with its place by its share; -1: none there)
    const standAt = (x, y) => { const s = sandTop(x, y); if (s >= 0) return s; const i = hoodOf(x, y); return i >= 0 ? gAt(i, x, y) : rdOpen(x, y); };   // what a spot's dot or the visitor's own stands on: the sand, else its place's ground
    function surfaceAt(x, y, near) {
      const s = sandTop(x, y); if (s >= 0) return s; let h = -1;
      for (let i = 0; i < HOODS.length; i++) { const bb = BB[i]; if (x < bb[0] - near || x > bb[2] + near || y < bb[1] - near || y > bb[3] + near || topAt(i) <= h) continue; if (inPolys(PPD[i], x, y) || (near > 0 && PPD[i].some(poly => ringNear(poly[0], x, y, near * near)))) h = Math.max(h, gAt(i, x, y)); }
      return h < 0 ? rdOpen(x, y) : h;
    }
    // the first thing a ray from a screen point meets: the top of a block, or its wall, else the water. { i, x, y } in map units
    function pick(c, sx, sy) {
      const r = rayOf(c, sx, sy), dy = r[1] < -1e-4 ? r[1] : -1e-4, tOf = y => (y - c.py) / dy, far = c.d * 12 / (Math.hypot(r[0], r[2]) || 1e-9);
      const t0 = Math.max(0, tOf(HMAX * c.vex)), tg = Math.min(Math.max(t0, tOf(0)), Math.max(far, t0));
      const ax = c.px + r[0] * t0, ay = c.pz + r[2] * t0, gx = c.px + r[0] * tg, gy = c.pz + r[2] * tg;
      const x0 = Math.min(ax, gx), x1 = Math.max(ax, gx), y0 = Math.min(ay, gy), y1 = Math.max(ay, gy);
      let best = -1, bt = tg; const hl = Math.hypot(r[0], r[2]) || 1e-9;
      for (let i = 0; i < HOODS.length; i++) {
        const bb = BB[i]; if (bb[2] < x0 || bb[0] > x1 || bb[3] < y0 || bb[1] > y1) continue;
        const ti = Math.max(0, tOf(topAt(i) * c.vex)); if (ti >= bt) continue;
        if (RL && RL.has(i)) {
          // real ground: the stretches of the ray over the place in plan (between its crossings of the outline); where one begins
          // under the ground it is the wall there; else the ray is walked over the place's ground to where it first goes under
          const ex = gx - ax, ey = gy - ay, us = []; let ins = inPolys(PPD[i], ax, ay);
          for (const poly of PPD[i]) for (const ring of poly) for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const px = ring[b][0], py = ring[b][1], fx = ring[a][0] - px, fy = ring[a][1] - py, den = ex * fy - ey * fx; if (Math.abs(den) < 1e-12) continue; const u = ((px - ax) * fy - (py - ay) * fx) / den, w = ((px - ax) * ey - (py - ay) * ex) / den; if (u > 0 && u <= 1 && w >= 0 && w < 1) us.push(u); }
          us.sort((p, q) => p - q); us.push(1.000001);
          let u0 = 0;
          for (const u of us) {
            if (ins) { let ta = Math.max(ti, t0 + (tg - t0) * u0); const tb = Math.min(bt, t0 + (tg - t0) * Math.min(1, u)); if (ta >= bt) break;
              if (ta < tb) { let hit = RL.ray(i, c.px, c.py, c.pz, r[0], dy, r[2], ta, tb, liftV[i], c.vex); if (hit === ta && u0 > 0 && ta > ti) hit = ta + 1e-4 * (tg - t0);   // (under the ground where the stretch begins: the wall)
                if (hit >= 0 && hit < bt) { best = i; bt = hit; break; } } }
            ins = !ins; u0 = u;
          }
          continue;
        }
        const qx = c.px + r[0] * ti, qy = c.pz + r[2] * ti;
        if (inPolys(PPD[i], qx, qy)) { best = i; bt = ti; continue; }
        // below its top: the ray may come in through the wall. The first crossing of the place's outline between there and the ground
        const ex = gx - qx, ey = gy - qy; let s = Infinity;
        for (const poly of PPD[i]) { const ring = poly[0]; for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) { const px = ring[b][0], py = ring[b][1], fx = ring[a][0] - px, fy = ring[a][1] - py, den = ex * fy - ey * fx; if (Math.abs(den) < 1e-12) continue; const u = ((px - qx) * fy - (py - qy) * fx) / den, w = ((px - qx) * ey - (py - qy) * ex) / den; if (u >= 0 && u <= 1 && w >= 0 && w <= 1 && u < s) s = u; } }
        if (s <= 1) { const t = ti + (tg - ti) * s + 1e-4 * (tg - ti); if (t < bt) { best = i; bt = t; } }
      }
      if (rd.open.length) { const o = t => rdOpen(c.px + r[0] * t, c.pz + r[2] * t) * c.vex, st = 0.2 / Math.max(hl, 0.05); for (let t = t0, n = 0; t < bt && n < 3000; t += st, n++) { const h = o(t); if (h > 0.05 && c.py + dy * t < h) { let a = Math.max(t0, t - st), b = t; for (let q = 0; q < 12; q++) { const m = (a + b) / 2; if (c.py + dy * m < o(m)) b = m; else a = m; } if (b < bt) { best = -1; bt = b; } break; } } }   // (the open country between the places round two tunnels: js/map3d/tunnels.js)
      let x = c.px + r[0] * bt, y = c.pz + r[2] * bt; const h = best < 0 ? rdOpen(x, y) : RL && RL.has(best) ? (c.py + dy * bt) / c.vex : topAt(best); // the height of what was met (a plateau: its top)
      if (best >= 0 && !inPolys(PPD[best], x, y)) { x += r[0] / hl * .03; y += r[2] / hl * .03; } // a wall: a point just inside it
      if (best >= 0 && COV.some(c => c.size)) { const j = firstAt(x, y); if (j >= 0) best = j; } // ground two places claim: the flat map's answer, the first in the list
      return { i: best, x, y, h };
    }

    // ---- framing ----
    // The view that puts a box (grown by pad about its centre, with what stands in it) inside the insets, centred there, at the
    // heading and added tilt in use: the width by bisection on the projected corners, the centre by moving it until the box's middle
    // lands on the insets' middle, a few rounds of both, then a last check against the projection itself. minW: the least width of
    // ground across the insets, as in the flat map.
    function fitView(x0, y0, x1, y1, pad, minWv) {
      const I = insets(), vw = Math.max(80, W - I.left - I.right), vh = Math.max(80, H - I.top - I.bottom), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hx = (x1 - x0) / 2 * pad, hy = (y1 - y0) / 2 * pad;
      const ta = areaObj(mx, my), cut = ta !== area;
      let top = 0; for (let i = 0; i < HOODS.length; i++) { const b = BB[i]; if (b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1) top = Math.max(top, HT[i] + (i === sel ? liftOf(i) : 0)); }
      const gd = dOf(goal.w), keep = !cut && goal.hs && goal.hk > 0, offG = cut ? 0 : goal.off + (keep ? phAuto(gd, goal.hk) - phBase(gd) : 0);   // (the hand's tilt, reckoned from the angle a fit frames from: with it, what is left of a lean the hand took from)
      const s = { cx: mx, cz: my, w: Math.max(hx * 2, 1), th: cut ? 0 : goal.th, off: offG, hk: 1, hs: keep, fit: !(SIGN && Math.hypot(mx - SIGN.p[0], my - SIGN.p[1]) < 0.1) }; // another area is a cut, and a cut faces north; a fit holds the lean off (fit: not on the Welcome sign itself, so no closer than elsewhere: minW)
      const capOff = () => { if (!cut) s.off = Math.min(offG, PH_FIT - phBase(dOf(s.w))); }; // a fit keeps the tilt by hand, and comes back up only where the angle at its own distance would pass PH_FIT
      const ext = () => { capOff(); const c = camOf(s, ta), e = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, bad: false };
        for (const X of [mx - hx, mx + hx]) for (const Z of [my - hy, my + hy]) for (const Y of [0, top]) { const p = project(c, X, Y * c.vex, Z); if (p[2] <= 1e-6) e.bad = true; e.x0 = Math.min(e.x0, p[0]); e.x1 = Math.max(e.x1, p[0]); e.y0 = Math.min(e.y0, p[1]); e.y1 = Math.max(e.y1, p[1]); }
        return e; };
      const centre = () => { const e = ext(), a = groundAt(s, (e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, ta), b = groundAt(s, I.left + vw / 2, I.top + vh / 2, ta); s.cx += a[0] - b[0]; s.cz += a[1] - b[1]; };
      for (let it = 0; it < 5; it++) {
        let lo = 0.5, hi = 60000; for (let k = 0; k < 30; k++) { s.w = Math.sqrt(lo * hi); const e = ext(); if (e.bad || e.x1 - e.x0 > vw || e.y1 - e.y0 > vh) lo = s.w; else hi = s.w; }
        s.w = Math.max(hi, (minWv || 0) * W / vw); centre();
      }
      limit(s, ta);
      for (let n = 0; n < 20 && s.w < maxW(ta); n++) { const e = ext(); if (!e.bad && e.x0 >= I.left - .5 && e.x1 <= I.left + vw + .5 && e.y0 >= I.top - .5 && e.y1 <= I.top + vh + .5) break; s.w *= 1.02; centre(); limit(s, ta); }
      capOff(); return viewOf(s);   // (framed from the angle it always was: a fit gives an angle set by hand back to the zoom, as the compass does)
    }
    const topIn = b => { let top = 0; for (let i = 0; i < HOODS.length; i++) { const q = BB[i]; if (q[2] >= b[0] && q[0] <= b[2] && q[3] >= b[1] && q[1] <= b[3]) top = Math.max(top, HT[i] + (i === sel ? liftOf(i) : 0)); } return top; }; // fitView's height for a box
    // a finger stops a flight, or the zoom that took one over, that was giving the angle set by hand back to the zoom: the rest of the way is an added tilt, not a new angle of the hand's (far out, past what may be added, it stays one)
    function flyCut() { if (cur.hp == null || !(fly ? fly.to.hp == null : mode === 'smooth' && goal.hp == null)) return; const a = phAuto(dOf(cur.w), cur.hk); if (cur.hp - a <= PH_ADD) { cur.off = cur.hp - a; cur.hp = null; } }
    function startFly(v, dur) {
      const to = stateOf(v), ta = areaObj(to.cx, to.cz);
      if (ta !== area) { // another area: cut to a view a little wider than the target, same centre, facing north, and settle in from there
        area = ta; to.th = 0; to.off = 0; to.hp = null; limit(to); Object.assign(cur, to, { w: to.w * 1.45 }); limit(cur); needs = true; shadowDirty = true;
        if (glc.animate && !RM.matches) for (const el of [glc, lbl]) el.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
      }
      const from = Object.assign({}, cur); limit(to);
      const d = Math.hypot(to.cx - from.cx, to.cz - from.cz);
      const wArc = Math.max(from.w, to.w, d * 1.1), bump = Math.max(0, Math.log(wArc) - Math.max(Math.log(from.w), Math.log(to.w))) * .9;
      const ratio = Math.abs(Math.log(to.w / from.w)), dist = d / Math.max(from.w, to.w);
      let dth = (to.th - from.th) % (Math.PI * 2); if (dth > Math.PI) dth -= Math.PI * 2; if (dth < -Math.PI) dth += Math.PI * 2;
      const soft = NAV && !RM.matches, hand = from.hp != null || to.hp != null; // hand: an angle set by hand at either end: the tilt drawn goes straight from one end's to the other's
      fly = { from, to, dth, t0: now(), dur: dur || clamp(380 + ratio * 160 + dist * 260, 380, 900) * (soft ? 1.25 : 1), bump, ease: soft ? glideOut : easeOut, p0: hand ? phOf(from.w, from.off, from.hk, from.hp) : null, p1: hand ? phOf(to.w, to.off, to.hk, to.hp) : null };
      mode = 'fly'; Object.assign(goal, to); kick();
    }
    function stepFly(t) {
      const e = fly.ease(clamp((t - fly.t0) / fly.dur, 0, 1)), f = fly.from, g = fly.to;
      cur.w = Math.exp(lerp(Math.log(f.w), Math.log(g.w), e) + fly.bump * Math.sin(Math.PI * e));
      cur.cx = lerp(f.cx, g.cx, e); cur.cz = lerp(f.cz, g.cz, e); cur.th = f.th + fly.dth * e; cur.off = lerp(f.off, g.off, e); cur.hk = lerp(f.hk, g.hk, e); cur.hs = g.hs; cur.hp = fly.p0 == null ? null : lerp(fly.p0, fly.p1, e);
      if (e >= 1) { Object.assign(cur, g); fly = null; mode = 'still'; }
    }
    // what is under a screen point for a state (the top of a block, or the water) and its height, and the move of the centre that
    // brings it back under that point after the state changed: overhead pans, zooms and pinches hold on to the map itself
    // (a finger in the sky holds the ground just under the horizon)
    const skyEdge = c => H / 2 - c.g / Math.tan(c.ph) + H * 0.05;
    const underSky = (c, sy) => Math.max(sy, skyEdge(c));
    // (NAV: the screen row of the ground k camera distances out, at a height h; and the row a finger holds by: its own up to HOLD_FAR, then
    // easing to HOLD_END's, smoothly, so a drag that crosses the horizon neither jumps nor runs away)
    const rowAt = (c, k, h) => H / 2 - c.g * Math.tan(Math.PI / 2 - c.ph - Math.atan(Math.max(c.py - h, c.d * 0.02) / (k * c.d)));
    const reach = (c, sy, h) => { const a = rowAt(c, HOLD_FAR, h); if (sy >= a) return sy; const b = Math.max(1, a - rowAt(c, HOLD_END, h)); return a - b * (1 - Math.exp((sy - a) / b)); };
    const holdRow = (c, sy, g) => !NAV ? underSky(c, sy) : g.raw ? sy : reach(c, sy, g.h * c.vex);
    function grabAt(s, sx, sy) {
      const c = camOf(s); if (!NAV) { const p = pick(c, sx, underSky(c, sy)); return { x: p.x, z: p.y, h: p.h }; }
      const p = pick(c, sx, sy), top = c.py - (c.py - focusY()) * 0.3, far = ((p.x - c.px) * c.fx + (p.y - c.pz) * c.fz) / Math.sin(c.ph);
      if (p.h * c.vex <= top && far <= HOLD_FAR * c.d) return { x: p.x, z: p.y, h: p.h };
      const h = Math.min(p.h * c.vex, top), q = planeAt(c, sx, reach(c, sy, h), h); return { x: q[0], z: q[1], h: h / c.vex };   // (far off, or a top near the camera's own height, which hardly moves on screen as the map does: the ground at a height it can be held by)
    }
    // (where the camera rides up over a hill the tilt changes with the centre, and the plain move misses: it is made again with the
    // camera that move gives, three times at most, until the point is within half a pixel of the finger. Each time the better of
    // two corrections is kept: the plain one, and one that allows for how the point under the finger moves with the centre there)
    function hold(s, g, sx, sy) {
      const at = (cx, cz) => { const c = camOf({ cx, cz, w: s.w, th: s.th, off: s.off, hk: s.hk, hp: s.hp }), y = holdRow(c, sy, g), p = planeAt(c, sx, y, g.h * c.vex), e = project(c, g.x, g.h * c.vex, g.z); return { f: [p[0] - g.x, p[1] - g.z], px: Math.hypot(e[0] - sx, e[1] - y) }; };
      let r = at(s.cx, s.cz); s.cx -= r.f[0]; s.cz -= r.f[1];
      for (let q = 0; q < 3; q++) {
        r = at(s.cx, s.cz); if (!(r.px >= 0.5)) break;
        const h = s.w * 1e-4, a = at(s.cx + h, s.cz).f, b = at(s.cx, s.cz + h).f, f = r.f, j11 = (a[0] - f[0]) / h, j21 = (a[1] - f[1]) / h, j12 = (b[0] - f[0]) / h, j22 = (b[1] - f[1]) / h, det = j11 * j22 - j12 * j21, steps = [f, [f[0] / 2, f[1] / 2]];
        if (Math.abs(det) > 1e-9) { const nx = (j22 * f[0] - j12 * f[1]) / det, nz = (j11 * f[1] - j21 * f[0]) / det; steps.unshift([nx, nz], [nx / 2, nz / 2]); }
        let best = null, bp = r.px; for (const m of steps) { if (!(Math.hypot(m[0], m[1]) < s.w * (NAV ? 4 : 1))) continue; const t = at(s.cx - m[0], s.cz - m[1]); if (t.px < bp) { bp = t.px; best = m; } }
        if (!best) break; s.cx -= best[0]; s.cz -= best[1];
      }
    }
    // the ground to go on holding after limit() widened a held view (going away from the Welcome sign, minW): g still, held at the new width, or, where that would only
    // carry the view further out and widen it again, and so on until the zoom springs out, the ground now under the finger
    function widened(s, g, sx, sy) { const t = { ...s }; hold(t, g, sx, sy); const q = limit({ ...t }); if (q.w !== t.w || q.cx !== t.cx || q.cz !== t.cz) return grabAt(s, sx, sy); Object.assign(s, t); return g; }
    // NAV: the ground under the fingers stays there; in the upper part of the screen, where the zoom also tips the view far over, it goes where the
    // tipping takes it (held there it would push the camera back from what is being zoomed into). Towards the horizon it eases to a zoom about the centre
    function zoomHold(b, sx, sy, w) {
      const c = camOf(b), g = grabAt(b, sx, sy), nb = { ...b }; leanBack(nb, w); nb.w = w;
      const p0 = phOf(b.w, b.off, b.hk, b.hp), p1 = phOf(w, nb.off, nb.hk, nb.hp), k = smooth(sy, H / 2 - c.g / Math.tan(c.ph), rowAt(c, HOLD_FAR, focusY())), at = e => project(e, g.x, g.h * e.vex, g.z);
      let q = at(c); if (Math.abs(p1 - p0) > 1e-6) { const e = at(camOf({ ...b, hp: p1 })), m = smooth(Math.max(p0, p1), 0.9, 1.25) * (1 - smooth(sy, H * 0.3, H * 0.42)); q = [lerp(q[0], e[0], m), lerp(q[1], e[1], m)]; }
      const x = b.cx, z = b.cz; b.hk = nb.hk; b.w = w; hold(b, { x: g.x, z: g.z, h: g.h, raw: true }, q[0], q[1]);
      if (k < 1) { b.cx = lerp(x, b.cx, k); b.cz = lerp(z, b.cz, k); } limit(b);
    }
    function zoomState(b, sx, sy, w) {
      if (NAV) return zoomHold(b, sx, sy, w);
      let weight = 1, maxShift = Infinity;
      const c = camOf(b), nb = { ...b }; leanBack(nb, w); nb.w = w; const next = camOf(nb);
      if (Math.max(c.ph, next.ph) >= PAN_TILT) {
        // Ease to centre zoom toward the sky, where a ray on the horizon can land several widths away.
        const edge = Math.max(skyEdge(c), skyEdge(next));
        weight = smooth(sy, edge, edge + H * 0.15); maxShift = Math.abs(w - b.w) * 0.5;
      }
      const x = b.cx, z = b.cz, a = weight && grabAt(b, sx, sy); b.hk = nb.hk; b.w = w;
      if (a) {
        hold(b, a, sx, sy);
        const shift = Math.hypot(b.cx - x, b.cz - z);
        if (shift > 0 && (weight < 1 || shift > maxShift)) { const t = weight * Math.min(1, maxShift / shift); b.cx = lerp(x, b.cx, t); b.cz = lerp(z, b.cz, t); }
      }
      limit(b);
    }
    function zoomAt(sx, sy, factor, step) { // step: one step of zoom, not a wheel's stream of them
      zoomState(goal, sx, sy, clamp(goal.w * factor, minW(goal), maxW()));
      if (mode !== 'smooth') { fly = null; mode = 'smooth'; softT = NAV && step && !RM.matches ? now() : 0; }
      userMoved = true; kick();
    }
    // (NAV: the angle itself, s.hp; off, hk and hs are kept beside it as before, for the fits, which frame by them)
    function setTilt(s, d) { const dd = dOf(s.w); if (NAV) { s.hp = clamp(camOf(s).ph + d, PH_MIN, phTopH(dd)); s.hp = camOf(s).ph; } let a = phAuto(dd, s.hk); const A = NAV ? Math.min(s.hp, phTop(dd, phAuto(dd, 0))) : clamp(camOf(s).ph + d, PH_MIN, phTop(dd, phAuto(dd, 0))), full = phAuto(dd, 0) - phBase(dd); if (full > 1e-3 && (A < a || s.hk > 0)) { s.hk = clamp((phBase(dd) + full - A) / full, 0, 1); s.hs = s.hk > 0; a = phAuto(dd, s.hk); } s.off = A - a; if (!NAV) s.off = camOf(s).ph - a; } // from the tilt drawn, and only as far as it is drawn (over a hill, less than asked for): no tilt is stored up there to fall on the view when it leaves the hill

    // ---- the scene ----
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    const coarse = matchMedia('(pointer: coarse)').matches;
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 100, 1000);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10000);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), key = new THREE.DirectionalLight(0xffffff, 1);
    key.castShadow = SW.shadows; key.shadow.mapSize.set(coarse ? 2048 : 4096, coarse ? 2048 : 4096); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.6;
    // (PH: three.js draws the shadows' depth twice, in the graphics card's own depth picture and again as a colour of four bytes, and reads the second. Here the first is read, and the second is one byte that nothing reads:
    // 12.6 MB less of 33.5. The depth written is the very number three.js puts in the colour, not the graphics card's own, which is worked out another way: with that one some forty pixels in a picture, at the
    // edges of shadows, were others. The map's own texture is the colour while it is being drawn and the depth for whoever reads it, the lights among them)
    if (PH && coarse && renderer.capabilities.isWebGL2) { const n = key.shadow.mapSize.x, o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, t = new THREE.WebGLRenderTarget(n, n, Object.assign({ format: THREE.RedFormat }, o)), d = t.depthTexture = Object.assign(new THREE.DepthTexture(n, n, THREE.FloatType), o), c = t.texture;
      Object.defineProperty(t, 'texture', { configurable: true, get: () => renderer.getRenderTarget() === t ? c : d }); key.shadow.map = t; const D = THREE.ShaderLib.depth; D.fragmentShader = D.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );', 'gl_FragColor = vec4( 1.0 ); gl_FragDepth = fragCoordZ;'); THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('unpackRGBAToDepth( texture2D( depths, uv ) )', 'texture2D( depths, uv ).r')
        .replace('uniform sampler2D directionalShadowMap[', 'uniform highp sampler2D directionalShadowMap[').replace('texture2DCompare( sampler2D depths,', 'texture2DCompare( highp sampler2D depths,').replace('getShadow( sampler2D shadowMap,', 'getShadow( highp sampler2D shadowMap,'); }   // (highp: a sampler is lowp where nothing is said, enough for the bytes read before and not for a depth of 32 bits, on a graphics card that makes use of it)
    scene.add(hemi, key, key.target);
    const landG = new THREE.Group(); scene.add(landG);                     // everything that stands on the land: its heights stretch with the zoom
    const secG = new THREE.Group(); landG.add(secG);
    const C3 = new THREE.Color(), col = hex => { C3.set(hex); return [C3.r, C3.g, C3.b]; };
    let tiles = null, tileMesh = null, tilePos = null, tileCol = null, baseY = null, tileS = null, landMesh = null, landS = null, bridges = null, icons = [], cityParts = [], setting = null, lvFloor = null;
    let blockRings = null, cityFoot = [], cityStrip = [], cityWalks = [], farPolys = null;
    let roads = null;                                                     // the roads (js/map3d/roads.js), once their plan is made: { near, over, frames }, or none (the rest of their state: rd, below)
    // the questions the generators ask of the roads and the parks: a throw in one leaves that part out (rdFail, parksGiveUp), not the generator asking
    // (the Richmond bridge's low end lies over the land: the roads' own plan keeps trees and houses off it; with no roads, or their ribbons only, this does)
    const rsNear = (x, z, r) => { const f = bridges && bridges.frames.rich; if (!f) return false; const dx = x - f.A[0], dz = z - f.A[1], U = land.UNIT_M, t = (dx * f.u[0] + dz * f.u[1]) * U, l = (dx * f.n[0] + dz * f.n[1]) * U, m = (r || 0) * U; return t > -40 - m && t < f.L + 40 + m && l > -5.6 * f.wex - m && l < 11.1 * f.wex + m; };
    const rdNear = (x, z, r) => { if ((!roads || RFLAT) && rsNear(x, z, r)) return true; if (!roads) return false; try { return roads.near(x, z, r); } catch (e) { rdFail(e); return false; } }, rdOver = (x, z, r) => { if (!roads || !roads.over) return Infinity; try { return roads.over(x, z, r); } catch (e) { rdFail(e); return Infinity; } };
    const LR0 = []; let LRo = null, lrSprites = LR0, lrPtr = null;         // the log's own roads (js/map3d/logroads.js; the block "the log's own roads" below), or none
    const lrNear = (x, z, r) => { if (!LRo) return false; try { return LRo.near(x, z, r); } catch (e) { lrFail(e); return false; } }, rdNearL = (x, z, r) => rdNear(x, z, r) || lrNear(x, z, r);   // rdNearL: on a highway or on one of the log's roads: what the made-up houses and the trees ask (the real buildings ask rdNear: they stand where they stand)
    const pkIn = (x, z, r, own) => { if (csWet(x, z, r, true)) return true; if (!pk || !pk.P) return false; try { return pk.P.inPark(x, z, r, own); } catch (e) { parksGiveUp(e); return false; } };
    let pk = null;                                                        // the parks (js/map3d/parks.js, parksLoad): { P: make's answer, gl, chunks, queue, ... }, or none
    let fineS = null, fineMesh = null, finePos = null, fineCol = null, fineBaseY = null, fineOn = false, fineBusy = false, tileSplit = 0, rimSplit = 0, rimF = null, rimBase = null, rimFBase = null, scatterY = null; // the full meshes of the places the fine grid covers (the relief), drawn close in instead of their far ones
    // the mountains round the Las Vegas valley (js/map3d/lvhorizon.js; ?m3d-lvhorizon=old: the ring of js/map3d/icons-lv2.js lvSetting, as it was): the file is asked for once the map is over Las Vegas, their shape is made in short steps (lvhTurn), and they
    // come out of the haze in under half a second. Until then, and where they fail, the old ring is drawn (lvRing, setting), never neither; back in the Bay Area their shape is let go (lvAway) and made again on the next visit.
    // lvhStep: before each frame there, how far the camera sees and how far down the sky goes with them (null: neither asked, as ever)
    const LVH = land.VALLEY && qsv('lvhorizon') !== 'old'; let lvh = null, lvhAsked = false, lvhBad = false, lvhGo = null, lvhT = 0; const lvhUp = () => !!lvh && lvh.mesh.visible && lvh.U.uIn.value >= 1;   // (lvhUp: they stand in the ring's place)
    function lvRing() { if (M3D.lvSetting && (LOOK.v !== '0' || land.VALLEY) && PT.lvSetting && !setting) try { const g = M3D.lvSetting(), m = new THREE.Mesh(g, PT.lvSetting(THREE)); m.renderOrder = -2; m.frustumCulled = false; if (TN) TN.hole(m.material, 'vP'); landG.add(m); letGo(g, { name: 'desert' }); setting = m; } catch (e) { console.warn('3D map, the desert round the Strip left out: ' + (e && e.message || e)); } }   // (the desert and the mountains round the Strip: js/map3d/icons-lv2.js)
    // lvhFail: the file did not come, or its shader cannot be made here (onShaderError): the old ring, and the ground as it is with it (lvPull -1)
    function lvhFail(e) { if (dead || lvhBad) return; lvhBad = true; lvhGo = null; if (lvh) { landG.remove(lvh.mesh); lvh.free(); lvh.mesh.material.dispose(); lvh = null; } console.warn('3D map, the mountains round Las Vegas left out, the plainer ones instead: ' + (e && e.message || e)); needs = true; kick(); }
    function lvhAsk() { lvhAsked = true; const go = () => { if (!dead) try { lvh = Object.assign(M3D.lvHorizon.make(THREE, { PT, mid: land.proj([-115.173, 36.112]), low: land.LOW_V }), { made: false }); lvh.mesh.visible = false; landG.add(lvh.mesh); lvhMake(); } catch (e) { lvhFail(e); } };
      if (M3D.lvHorizon) return go(); const s = document.createElement('script'); s.src = 'js/map3d/lvhorizon.js'; s.onload = go; s.onerror = () => lvhFail('js/map3d/lvhorizon.js did not load'); document.head.appendChild(s); }
    function lvhMake() { lvhGo = (function* () { yield; renderer.compile(lvh.mesh, camera, scene); yield; yield* lvh.shape(); const p = renderer.properties.get(lvh.mesh.material).currentProgram; while (p && p.isReady && !p.isReady()) yield 'wait'; })(); clearTimeout(lvhT); lvhT = setTimeout(lvhTurn, 0); }
    function lvhTurn() { lvhT = 0; if (dead || !lvhGo) return; worked(); const stop = now() + (moving ? 1.5 : 3); let gap = 4; try { while (lvhGo && now() < stop) { const r = lvhGo.next(); if (r.done) { lvhGo = null; letGo(lvh.mesh.geometry, { name: 'mountains' }); lvh.made = true; lvh.U.uIn.value = 0; needs = true; kick(); } else if (r.value) { gap = 16; break; } } } catch (e) { return lvhFail(e); } if (lvhGo) lvhT = setTimeout(lvhTurn, gap); }
    function lvhStep(c, dt) { const on = LVH && area.id === 'vegas' && !quiz; if (LVH) PT.lvPull(on || lvhBad ? -1 : 0); if (on && !lvhAsked) lvhAsk(); if (!lvh) return null; if (on && !lvh.made && !lvhGo) lvhMake(); lvh.mesh.visible = on && lvh.made; if (!lvh.mesh.visible) return null; const U = lvh.U; U.uSun.value.copy(lightDir); U.uIn.value = RM.matches ? 1 : Math.min(1, U.uIn.value + Math.max(0, dt || 16) / 400);
      const m = new Date(skyS ? skyS.at : Date.now()).getMonth(); U.uSnow.value = m > 9 || m < 4 ? 1 : 0; const h = lvh.at(c, FOV * Math.PI / 360 + c.ph - Math.PI / 2); PT.lvPull(h.q); if (U.uIn.value < 1) h.far = 0; return h; }   // (snow on the highest summits from November to April; a frame's dt can be a hair under 0 at rest, and must not take the fade back from its end, or each such frame asks for one more; h.far: the ring behind them is seen to its end while they come)
    // the golf courses of the valley (js/map3d/lvground.js lvGolf, their data in js/map3d/lvgrounddata.js; ?m3d-lvgolf=old: each one flat green with a few trees, as before; so it is too with the older looks of the Strip, which had no such ground to lie on, and without the parks): asked for at the first
    // frame there, once the airport is up; made in short turns of their own as the mountains are, shown all at once, and given back with them. gfCut: the parks' own green under them painted again by their real outlines, with the houses' ground inside them left free (js/map3d/parks.js golfCut). A failure anywhere leaves the green and its few trees
    const gf = { g: null, go: null, asked: false, bad: qsv('lvgolf') === 'old' || !land.VALLEY || !PARKS || LOOK.v === '0' || !M3D.lvFix || /[?&]m3d-(?:lvedge|lvfix[345])=old(?:&|$)/.test(location.search), timer: 0, k: 0, cut: 0, plain: false, dots: null, ms: 0, worst: 0, worstAt: '' }; M3D.golfOn = !gf.bad; M3D.golfCut = null;
    // (a file of the Strip's ground's: asked for once, whoever asks first. One that did not come, or came and holds nothing, is taken out again: whoever asks next asks for it anew, and does not wait for one that has already come)
    function lvFile(key, src, ok, no) { if (M3D[key]) return ok(); let s = document.querySelector('script[src="' + src + '"]'); const add = !s; if (add) { s = document.createElement('script'); s.src = src; } s.addEventListener('load', () => { if (!M3D[key]) s.remove(); ok(); }); s.addEventListener('error', () => { s.remove(); no(src + ' did not load'); }); if (add) document.head.appendChild(s); }
    function gfFail(e) { if (dead || gf.bad) return; console.warn('3D map, the golf courses of Las Vegas left out, plain greens instead: ' + (e && e.stack || e)); gf.bad = true; M3D.golfOn = false; gf.go = null; clearTimeout(gf.timer); gf.timer = 0; if (gf.g) { gf.g.dispose(); gf.g = null; } if (pk && pk.chunks) { for (const k of [...pk.chunks.keys()]) if (Math.round(k / 65536) * 6 > land.VEGAS_X) pk.chunks.delete(k); pk.cj = null; pk.key = ''; } if (gf.cut) { gf.cut = 0; M3D.golfCut = null; if (pk && pk.repaint) pk.repaint(); } shadowDirty = needs = true; kick(); }   // (the green cut by the courses' outlines, or half cut, is painted whole again)
    function gfFree(lost) { if (gf.go) { try { gf.go.return(); } catch (e) {} } gf.go = null; clearTimeout(gf.timer); gf.timer = 0; gf.k = 0; if (lost || gf.cut < 2) { gf.cut = 0; M3D.golfCut = null; } gf.dots = null; if (gf.g) gf.g.free(); }   // (lost: the graphics card's memory went, and the green painted again with it. Else the green stays cut, and golfCut with it: the parks may be painted again while the map is away, when the coast comes or fails)
    function gfAsk() { gf.asked = true; let n = 0; const ok = () => { if (dead || ++n < 2) return; if (!M3D.lvGolf || !M3D.lvGroundData || !M3D.lvGroundData.golf) return gfFail('its files hold nothing'); needs = true; kick(); }; lvFile('lvGroundData', 'js/map3d/lvgrounddata.js', ok, gfFail); lvFile('lvGolf', 'js/map3d/lvground.js', ok, gfFail); }
    function* gfPlan() { if (!gf.g) gf.g = M3D.lvGolf.make(THREE, { data: M3D.lvGroundData, renderer, camera, scene, add: m => landG.add(m), place: { uPlace: fabU.uPlace, uTexW: fabU.uTexW }, tops: HOODS.map((h, i) => [i, h]).filter(q => q[1].cx > land.VEGAS_X).map(q => [q[0], tiles[q[0]].tops]), y: land.LOW_V + .003, none: HOODS.length, lean: coarse, solid: (x, z, r) => !!rb.gen && rb.gen.solid(x, z, r), trees: () => pk && pk.ready ? pk.U : null }); yield; yield* gf.g.plan(); }
    // the parks' picture of the Strip painted again round each course, in a little canvas of its own laid over that part of it
    function* gfGreen() { const cs = gf.g.courses, tx = pk.tex[1], b = pk.P.boxes()[1], sx = b.w / (b.box[2] - b.box[0]), sz = b.h / (b.box[3] - b.box[1]), by = new Map(cs.map(c => [c.name, c.out])); M3D.golfCut = n => by.get(n) || null; for (let i = 0; i < cs.length; i++) { const q = cs[i].box, x0 = Math.max(0, Math.floor((q[0] - b.box[0]) * sx / 2) * 2 - 8), z0 = Math.max(0, Math.floor((q[1] - b.box[1]) * sz / 2) * 2 - 8), x1 = Math.min(b.w, Math.ceil((q[2] - b.box[0]) * sx / 2) * 2 + 8), z1 = Math.min(b.h, Math.ceil((q[3] - b.box[1]) * sz / 2) * 2 + 8), cv = document.createElement('canvas');
        const job = pk.P.paint({ name: 'vegas', box: [b.box[0] + x0 / sx, b.box[1] + z0 / sz, b.box[0] + x1 / sx, b.box[1] + z1 / sz], w: x1 - x0, h: z1 - z0, soft: true }, cv); while (!job(1)) yield; const c2 = document.createElement('canvas'); c2.width = cv.width - 8; c2.height = cv.height - 8; c2.getContext('2d').drawImage(cv, -4, -4); yield;   // (its outermost points, softened against nothing, left off)
        const src = new THREE.CanvasTexture(c2); src.flipY = false; const was = tx.generateMipmaps; tx.generateMipmaps = i === cs.length - 1; try { renderer.copyTextureToTexture(new THREE.Vector2(x0 + 4, z0 + 4), src, tx); } finally { tx.generateMipmaps = was; src.dispose(); } yield; } }
    function gfTurn() { gf.timer = 0; if (dead || !gf.go) return; worked(); const stop = now() + (moving ? 1.5 : 3); let gap = 4; try { while (gf.go && now() < stop) { const t1 = now(), at = gf.g ? gf.g.step : '', r = gf.go.next(), ms = now() - t1; gf.ms += ms; if (ms > gf.worst) { gf.worst = ms; gf.worstAt = at || (gf.cut === 1 ? 'green' : 'made'); } if (r.done) { gf.go = null; if (gf.cut === 1) gf.cut = 2; shadowDirty = needs = true; kick(); } else if (r.value) { gap = 16; break; } } } catch (e) { if (renderer.getContext().isContextLost()) return gfFree(true); return gfFail(e); } if (gf.go) gf.timer = setTimeout(gfTurn, gap); }
    function gfStep(c, dt) { if (gf.bad) return false; const on = area.id === 'vegas' && !quiz; if (!on && !gf.g) return false; try {
      if (on && ready && !gf.asked && !lvDue()) gfAsk(); if (on && !gf.go && M3D.lvGolf && M3D.lvGroundData && tiles && !rbWait && !lvDue()) { if (!gf.g || !gf.g.courses) gf.go = gfPlan(); else if (gf.g.ready && !gf.cut && pk && pk.ready && !pk.job && pk.tex[1]) { gf.cut = 1; gf.go = gfGreen(); } if (gf.go && !gf.timer) gf.timer = setTimeout(gfTurn, 0); }
      if (!gf.g) return false; const up = on && gf.g.ready && !pkLens && !pkMood ? 1 : 0, was = gf.k; gf.k = RM.matches ? up : up > gf.k ? Math.min(1, gf.k + Math.max(0, dt || 16) / 400) : Math.max(up, gf.k - Math.max(0, dt || 16) / 250); if (gf.g.view(c, [cur.cx, cur.cz], gf.k, lightDir, Q.fab, Q.fabShadow) || (gf.k !== was && gf.k === up)) { if (moving) lmShade = true; else shadowDirty = true; }   // (the shadows: when other trees stand, and once more when they have all come up or gone; while the map moves, at the next rest)
      const plain = on && !gf.k && (pkLens || pkMood); if (plain !== gf.plain) { gf.plain = plain; if (pk) pk.dirty = needs = true; }   // (under a lens or a filter the courses' ground gives way to the plain greens, and their few trees stand on them again: js/map3d/parks.js chunk)
      if (gf.g.ready && dark && scatter && gf.dots !== scatter.geometry) { const a = scatter.geometry.attributes, p = a.position.array, z = a.size.array; gf.dots = scatter.geometry; for (let i = 0; i < p.length; i += 3) if (p[i] > land.VEGAS_X && gf.g.has(p[i], p[i + 2])) z[i / 3] = 0; a.size.needsUpdate = true; }   // (none of the city's scatter of lights stands on a course)
      return gf.k !== up; } catch (e) { gfFail(e); return false; } }
    // what only Las Vegas needs, given back when the map has been away from it for three seconds: the mountains' shape, the Strip's ground (gnFree), the golf courses
    let awayT = 0; function lvAway() { const go = area.id !== 'vegas' && !!((lvh && (lvh.made || lvhGo)) || gn.net || gn.go || gf.go || (gf.g && gf.g.courses)); if (!go) { if (awayT) { clearTimeout(awayT); awayT = 0; } return; } if (!awayT) awayT = setTimeout(lvLeave, 3000); }
    function lvLeave() { awayT = 0; if (dead || area.id === 'vegas') return; if (moving || ptrs.size || fly) return void (awayT = setTimeout(lvLeave, 500)); if (lvh) { lvhGo = null; lvh.made = false; lvh.mesh.visible = false; lvh.free(); } gnFree(); gfFree(); }
    let rim = null, rimPos = null, flags = null, books = null, waterTex = null, wcv = null, wbox = null, wsc = 1, beam = null, nightBuilt = false, scatter = null, shadowDirty = true, vex = 1, lmScale = 1, lmB = 1, lmT = 1, sh = {}, shT = 0, lightBasis = null;
    const tileMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 }), landMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95 });
    const farMat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95 }), waterMat = new THREE.MeshStandardMaterial({});
    if (land.VALLEY) farMat.defines.M3D_LVSHEET = 1;   // (js/map3d/paint.js: behind the mountains of Las Vegas it goes over into the sky)
    const inlandMat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const markMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.6 });
    const csMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });   // the coast (js/map3d/coast.js): the blocks' material again (the same program), laid a hair over what it lies on
    // The parks' ground (js/map3d/parks.js, loaded after the first frame): the land's three materials read it in their shader from four
    // textures (San Francisco, the Strip, the near bay, the whole bay: the first whose box holds the point), red the lawns, green the deeper
    // greens, blue the paler ones, mixed into the ground's own colour on its tops (not its walls). Made now, with an empty texture and uPkK 0
    // (nothing shows), so that nothing is compiled again when the parks arrive. ?m3d-parks=off: not at all
    // The street field uses a single-channel texture. Keep the regular lots on older GPUs.
    const lanes = PARKS && ROADS && FB && renderer.capabilities.isWebGL2 &&
      renderer.capabilities.maxTextureSize >= 4000 && FB.streets(THREE, ROWS);
    const HAIR_ON = land.WATER ? '(aBlock.x > .5 || (position.y < ' + (land.TOP0 - 0.0005).toFixed(4) + ' && normal.y > .9) || (position.x > ' + land.VEGAS_X + (M3D.lvFix ? '.))' : '. && normal.y < .9))') : M3D.lvFix ? '(aBlock.x > .5 || (position.x > ' + land.VEGAS_X + '. && normal.y > .9))' : 'aBlock.x > .5';
    const HAIR = `#include <project_vertex>
${GLI ? 'bool hOn = ' + HAIR_ON + '; if (uHair.x > 0. && (hOn || !(position.x > 366. && position.x < 468. && position.z > 796. && position.z < 900.)))' : 'if (' + HAIR_ON + ' && uHair.x > 0.)'} { vec3 hN = normalize(transformedNormal);${land.WATER ? ` float hF = .02; if (position.x > ${land.VEGAS_X}. && normal.y < .9) { hN = normalize(normalMatrix * vec3(normal.x, 0., normal.z)); hF = .004; }` : GLI ? ' float hF = .02;' : ''}${GLI ? ' if (!hOn && normal.y < .9) hF = .25;' : ''} float hC = max(abs(dot(hN, mvPosition.xyz)), -${land.WATER || GLI ? 'hF' : '.02'} * mvPosition.z); vec2 hM = abs(projectionMatrix[3][2]) * abs(hN.xy) / (vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * hC * uHair); gl_Position.z += ${GLI ? '(hOn ? 2.4e-7 : -4. * max(hM.x, hM.y))' : '(4. * max(hM.x, hM.y) + 2.4e-7)'} * gl_Position.w; }`;   // (hairU; at the waterfront's real height the low land too, flat and under every block's top: a hair is more than the 3 m between them from far off; and the upright edges of the Strip's lakes: one seen on edge has the steepest of hairs, and showed through the ground at its end as a dark tick; and the Strip's ground the coast laid again round a lake: a hair nearer than the ground beside it, the picture's own outlines drew the seam between the two as a broken line over lots and road, ?m3d-lvfix=old as before)
    const HAIRY = SANDY || (COAST && land.WATER);
    if (lanes) tileMat.defaultAttributeValues = csMat.defaultAttributeValues = {aBlock:[0,0,0,0]};
    function streetReady() { if (!dead) { if (LG && lanes) { LG.picture(lanes.U.uMarks.value, 'road paint'); LG.picture(lanes.U.uPaving.value, 'paving'); } needs=true; kick(); } }
    const pkBlank = new THREE.DataTexture(new Uint8Array(4), 1, 1); pkBlank.needsUpdate = true;
    const pkU = { uPkCam: { value: camera.matrixWorld }, uPkVex: { value: 1 }, uPkK: { value: 0 }, uPkKeep: { value: 0.28 }, uPkF: { value: new THREE.Vector4(1, 1, 1, 1) }, uPkLawn: { value: new THREE.Color() }, uPkDeep: { value: new THREE.Color() }, uPkPale: { value: new THREE.Color() }, uPkWater: { value: new THREE.Color() } };
    for (let q = 0; q < 4; q++) { pkU['uPk' + q] = { value: pkBlank }; pkU['uPkB' + q] = { value: new THREE.Vector4(0, 0, -1, -1) }; }
    // (each of the three its own strength, uPkK, and the far land its own flags of which textures hold a park on it, uPkF: the quiet land and the far
    // land skip the work where they hold none; the blocks carry their place's opacity in their colour's alpha, and whether it holds a park: paintTile)
    // Close in, the ground keeps its place's colour, a step deeper and fuller so the buildings stand out on it, and the haze over it is thinner; by
    // night a third of the blue wash stays. ?m3d-wash=1: the grey-green wash it had by day and the blue one by night, to compare (0 to 1: between)
    const WASH = clamp(parseFloat(qsv('wash')) || 0, 0, 1);
    // The ground between the buildings (js/map3d/paint.js GROUND): ?m3d-ground=old the places' own colours at full strength, as it was; a: the gentler version, the colour held back;
    // b (the default): paving, yards, parking and desert under a tint of the colour. uGdK: 0 while a lens, a filter, the veil or the quiz tells something by the places' colours (gdStep); uGdS: 0 until San Francisco's street field is there, then in over half a second; uGdL: the open land's colour
    const GV = /^(old|a|b)$/.test(qsv('ground') || '') ? qsv('ground') : 'b', gdOn = GV !== 'old' && PARKS, gdU = { uGdK: { value: 1 }, uGdS: { value: 0 }, uGdL: { value: new THREE.Color() } }, spU = SFG ? { uSpLift: { value: 0 } } : {}, spI = SFG ? HOODS.findIndex(h => h.name === 'Presidio') : -1;   // (uSpLift: how far the Presidio is lifted now, for js/map3d/paint.js SPOTS)
    const GDP = gdOn ? PT.GROUND(GV, [[-122.4005, 37.7885, 13], [-122.2712, 37.805, 7], [-121.889, 37.3335, 7], [-122.268, 37.8703, 3], [-122.387, 37.7455, 12], [-122.1617, 37.4447, 2.5]].map(c => proj([c[0], c[1]]).slice(0, 2).concat(c[2])), ROWS && !!lanes) : '';
    function gdStep(dt) { if (!gdOn) return false; gdU.uGdL.value.setRGB(LK.land[0], LK.land[1], LK.land[2]);
      const ease = (u, t) => { if (u.value === t) return false; u.value = RM.matches || Math.abs(t - u.value) < 0.01 ? t : u.value + (t - u.value) * (1 - Math.exp(-dt / 180)); return u.value !== t; };
      const k = ease(gdU.uGdK, pkLens || pkMood || quiz ? 0 : 1), s = ease(gdU.uGdS, lanes && lanes.U.uAvenues.value.image.width > 1 ? 1 : 0); return k || s; }
    const pkUL = Object.assign({}, pkU, { uPkK: { value: 0 } }), pkUF = Object.assign({}, pkU, { uPkK: { value: 0 }, uPkF: { value: new THREE.Vector4(0, 0, 0, 0) } }); let pkGOff = false, pkHas = null, pkLens = false, pkMood = false;
    if (PARKS) for (const [m, UU] of [[tileMat, pkU], [landMat, pkUL], [farMat, pkUF]]) {
      m.defines.PAINT_TERRAIN = 1;
      m.customProgramCacheKey = () => m === tileMat && lanes ? 'm3d-lanes' : m === tileMat && gdOn ? 'm3d-gd' : 'm3d-pk-g'; m.onBeforeCompile = s => { Object.assign(s.uniforms, UU); const gd = gdOn && m === tileMat; if (gd) Object.assign(s.uniforms, gdU, spU);   // (no varying of its own: the point and the slope from the view's own, vViewPosition and vNormal, and the camera; as made: the ground's height stretched by vex)
        let f = 'uniform float uPkK; uniform float uPkKeep; uniform vec4 uPkF; uniform vec3 uPkLawn; uniform vec3 uPkDeep; uniform vec3 uPkPale; uniform vec3 uPkWater; uniform mat4 uPkCam; uniform float uPkVex;\n' + (SFG && gd ? 'uniform float uSpLift;\nfloat spSeg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }\n' : ''), g = 'float parkZone=0.;\nvec3 hillN = normalize((uPkCam * vec4(vNormal, 0.0)).xyz);\nfloat closeMap = 1.0-smoothstep(10.0,70.0,cameraPosition.y);\nfloat luma = dot(diffuseColor.rgb,vec3(0.28,0.58,0.14));\nfloat top = smoothstep(.05,.45,hillN.y);\nvec3 wash = mix(vec3(.79,.83,.91),vec3(.65,1.09,.808),top);\ndiffuseColor.rgb = mix(diffuseColor.rgb,luma * mix(wash,vec3(.26,.42,.74),m3dS.x),closeMap*mix(' + (.89 * WASH).toFixed(3) + ',' + (.3 + .56 * WASH).toFixed(3) + ',m3dS.x));\n{ float popL = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722)); diffuseColor.rgb = mix(diffuseColor.rgb, max(vec3(0.), mix(vec3(popL), diffuseColor.rgb, 1.2)) * .8, closeMap * ' + (1 - WASH).toFixed(3) + '); }\nvec3 gPlc = diffuseColor.rgb;\n' + (gd ? (lanes ? lanes.near : 'float gSt=9., gYd=-1.;' + (GLI ? ' float gPv=0.;' : '')) + (SFG ? (PT.SPOTS || '').replace('SP_COAST', SANDY ? 'uSand > .5' : 'false') : '') + GDP : m === tileMat && GLI ? 'float gSt=9., gPv=0.;' : '') + (m === tileMat && SANDY ? PT.SAND : '') + 'if (uPkK > 0.0) { vec3 pkN = hillN; pkN.y *= uPkVex; vec3 vPkP = vec3((uPkCam * vec4(-vViewPosition, 1.0)).xz, pkN.y / max(length(pkN), 1e-6));\nvec2 q = vPkP.xy, qx = dFdx(q), qy = dFdy(q); vec3 w = vec3(0.0); float pkA = 1.0;\n#ifdef USE_COLOR_ALPHA\npkA = vColor.a >= 0.499 ? smoothstep(0.4, 0.95, vColor.a * 2.0 - 1.0) : 0.0;   // (a place faded by a filter or its region shows no park; one that holds none skips the work: paintTile)\n#endif\nif (pkA > 0.0) {\n';
        for (let k = 0; k < 4; k++) { f += `uniform sampler2D uPk${k}; uniform vec4 uPkB${k};\n`; g += `${k ? 'else ' : ''}if (q.x > uPkB${k}.x && q.y > uPkB${k}.y && q.x < uPkB${k}.z && q.y < uPkB${k}.w) { if (uPkF[${k}] > 0.5) { vec2 e = 1.0 / (uPkB${k}.zw - uPkB${k}.xy); w = textureGrad(uPk${k}, (q - uPkB${k}.xy) * e, qx * e, qy * e).rgb;${k === 1 && M3D.lvFix ? ' float pc = w.r + w.g + w.b, pf = max(length(qx), length(qy)) * 10.; w *= mix(clamp((pc - .5) / clamp(pf * .5, .12, 1.) + .5, 0., 1.) / max(pc, 1e-3), 1., smoothstep(1., 2., pf));' : ''} } }\n`; }   // (the Strip's: a clean edge drawn through the texture's soft one, nearer than about two of its pixels to one of the screen's: js/map3d/parks.js paint; ?m3d-lvfix=old as before)
        g += `float a = min(w.r, min(w.g, w.b));${GLI ? ` float wild = w.b / max(w.r + w.b, .01); wild = smoothstep(.03, .07, wild) * (1. - smoothstep(.16, .24, wild)); w.r += w.b * wild; w.b *= 1. - wild; a = min(a, w.b);   // (wild: open country, no mown park, js/map3d/parks.js)
a *= smoothstep(.45, .62, a);   // (all three alike is a park's water, js/map3d/parks.js; but a garden, red and blue, under its woods, green laid over it, has up to .45 of all three as well, and so has the line where golf meets a wooded park: those showed as pale blue smears, like brooks. They are what they are made of)
` : ''} w -= a; float s = w.r + w.g + w.b, ${GLI ? `cv = min(1.0, s + a); bool inSf = q.x > uPkB0.x && q.y > uPkB0.y && q.x < uPkB0.z && q.y < uPkB0.w && !(q.x < 404. && q.y < 816.)${(o => ` && !(wild > .5 && abs(q.x - ${o[0].toFixed(3)}) < 2.1 && q.y > ${(o[1] - 3).toFixed(3)} && q.y < ${(o[1] + 3.9).toFixed(3)})`)(M3D.twin ? M3D.twin.o : Geom.proj([-122.4472, 37.7533]))}; float cw = clamp(fwidth(cv), 0.04, 0.5); float cr = 0.0; if (inSf) { float c0 = cv${SFG && gd ? ' * (1. - spNo)' : ''}; ${m === tileMat ? 'float cs = c0 + clamp((gSt - .155) * 18., -.45, .45) * (1. - .55 * smoothstep(.255, .285, gSt)) * smoothstep(.02, .12, c0); ' + (SFG && gd ? 'cs = max(cs, max(spLawn - 1., min(spLawn, 1.) * smoothstep(.45, .6, c0))); ' : '') : 'float cs = c0; '}float ce = q.x > 445. && q.y > 797. && q.y < 819. ? .74 : .5; cv = smoothstep(ce - min(cw, .24), ce + min(cw, .24), cs); cr = smoothstep(ce - .17, ce - .17 + cw, cs) * (1.0 - cv) * (1.0 - smoothstep(0.10, 0.30, cw));${m === tileMat ? ' cv = mix(cv, min(1., c0 * 1.7), wild * (1. - gPv) * smoothstep(.2, .26, gSt));' : ''} if (q.x > 426. && q.x < 434. && q.y > 807. && q.y < 815.) { cv = smoothstep(.02, .2, c0); cr = 0.; } }   // (San Francisco, not the Marin headland, all grass: a lawn ends in a line, at the middle of the texture's soft edge: across that edge neither the lawn nor the paving was whole, and the place's own pink showed between. Open country beside yards runs into them softly, as it did. ce: on Treasure Island nearer the lawn, whose lanes are narrower than that soft edge and broke up into spots. cs: beside a street the soft edge gives way to the street's own line, a pavement's width off it; the texture's was in lumps. Not on Twin Peaks, whose own dry grass, js/map3d/paint.js TWIN, fades into the streets below, as the plain hill does with ?m3d-twin=old: a sharp edge there, moved by the streets, cut slabs of pavement out of the hill. The last box is Alcatraz, no street or paving on it: green down to its rocks)
cr *= uPkK * pkA * smoothstep(0.35, 0.75, vPkP.z) * closeMap * ${m === tileMat ? 'max(gPv, 1. - smoothstep(.2, .26, gSt)) * (1. - wild) * (1. - smoothstep(.3, .6, w.g / max(s, 1e-4)))' : '0.'}; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.50,.475,.42), vec3(.16,.18,.27), m3dS.x), .8 * cr);   // (cr: a kerb of pale stone round it, close in, where a street or paving meets it: none between a lawn and the yards beside it, nor round a reserve, a wood or open country)
float c = cv` : 'c = min(1.0, s + a)'} * uPkK * pkA * smoothstep(0.35, 0.75, vPkP.z);   // (all three alike: a park's water)
parkZone=${GLI ? 'inSf ? max(smoothstep(.02,.6,c), cr) : ' : ''}smoothstep(.08,.48,c);
${SFG && gd ? 'if (spLawn > 1. && s + a < .05) { w.r += .05 - s - a; s = .05 - a; }   // (a lawn laid where the texture has none, its pixels being larger than the place: the lawn\'s own green and not nothing, which is black)\n' : ''}if (c > 0.002) { vec3 k = w / max(s, 1e-4), p = uPkLawn * k.r + uPkDeep * k.g + uPkPale * k.b; p = mix(p, vec3(dot(p, vec3(0.3, 0.55, 0.15))), min(k.g, k.b) * 0.9);${land.VALLEY ? ` if (vPkP.x > ${land.VEGAS_X}.) { p = mix(vec3(dot(p, vec3(0.3, 0.55, 0.15))), p, 0.74) * mix(vec3(0.80, 0.76, 0.70), vec3(0.70, 1.23, 1.38), clamp(k.r + k.b, 0.0, 1.0)); gPlc = ${gd ? 'mix(gPlc, p, uGdK)' : 'gPlc'}; c = smoothstep(0.03, 0.10, c) * 0.98; }   // (Las Vegas: a clean edge, not a lime blur; the courses' lawns a fresh green against the tan, the deeper greens dusty)` : ''}
  diffuseColor.rgb = mix(diffuseColor.rgb, (mix(p, gPlc, uPkKeep) * s + uPkWater * a) / max(s + a, 1e-4), c); } } }
  // One continuous hillside wash anchored to relief.
  vec3 hill = (uPkCam * vec4(-vViewPosition, 1.0)).xyz;
  float dayK = closeMap*(1.-m3dS.x)*(1.-.68*m3dS.w);
  float crest = smoothstep(.32,1.37,hill.y/uPkVex${land.WATER ? ` + (hill.x > ${land.VEGAS_X}. ? 0. : ${land.SHIFT.toFixed(4)})` : ''});
  float slope = clamp(.57 + hillN.z*.74 - hillN.x*.84,0.,1.);
  vec3 light = mix(vec3(.48,.76,1.03),vec3(1.34,1.13,.73),slope);
  diffuseColor.rgb *= mix(vec3(1.),light,dayK*top*crest*.82);
  vec3 ledge=mix(vec3(.084,.152,.183),vec3(.357,.297,.24),${land.WATER ? `hill.x > ${land.VEGAS_X}. ? smoothstep(.0,.44,hill.y) : smoothstep(-.012,.44 - ${land.SHIFT.toFixed(4)},hill.y)` : 'smoothstep(.0,.44,hill.y)'});
  diffuseColor.rgb=mix(diffuseColor.rgb,ledge,dayK*(1.-top)*.76);
${m === tileMat && M3D.twin && PT.TWIN ? PT.TWIN(M3D.twin, gd) : ''}  float air = smoothstep(18.,49.,length(vViewPosition))*dayK*top${land.VALLEY ? `*step(hill.x, ${land.VEGAS_X}.)` : ''};
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.57,.63),.22*air*${(.4 + .6 * WASH).toFixed(3)});
` + (gd ? PT.NGROUND.replace('nc.g / max(max(nc.r, nc.b), 1e-4)', 'gPlc.g / max(max(gPlc.r, gPlc.b), 1e-4)') : PT.NGROUND);   // (a green place is told by its own colour, not by the yards the calmer ground gave it; uPkKeep: under a lens other than the first, or a filter, a place mostly park keeps half its own colour, gPlc: the place's, not the calmer ground's between its buildings)
        if (gd) f += 'uniform float uGdK; uniform float uGdS; uniform vec3 uGdL;\n'; if (m === tileMat && M3D.twin && PT.TWIN) f += PT.TWINF; if (m === tileMat && SANDY) { f += 'uniform float uSand; varying float vSnd;\n'; s.uniforms.uSand = { value: 0 }; s.vertexShader = 'varying float vSnd;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnd = 0.0;\n#ifdef USE_COLOR_ALPHA\nif (color.a > 0.004 && color.a < 0.22) vSnd = 1.0;\n#endif'); }
        if (m === tileMat && lanes) {
          Object.assign(s.uniforms,lanes.U);
          s.vertexShader = 'attribute vec4 aBlock; varying vec4 vBlock;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlock=aBlock;');
          if (HAIRY || GLI) { s.uniforms.uHair = { value: new THREE.Vector2() }; s.vertexShader = 'uniform vec2 uHair;\n' + s.vertexShader.replace('#include <project_vertex>', HAIR); }
          f += lanes.head + 'uniform sampler2D uAvenues; uniform sampler2D uCorners; uniform sampler2D uPaving; uniform float uCoreK; uniform float uLaneK; varying vec4 vBlock;\n';
          g += (SFG && gd ? lanes.shader.replace(',gPv)*(1.-parkZone)', ',max(gPv,spPave))*(1.-parkZone)') : lanes.shader).replace('if(uLaneK>.001 &&', 'if((uLaneK>.001 || m3dG.z>.0) &&').replace('float coverage=pavement;', PT.NSTREET + '      float coverage=pavement;'); if (gd && ROWS && GLI && M3D.close) g = M3D.close.ground(g);   // (by night the streets' lamps are laid on the ground from further out than the streets themselves)
          if (SFG && gd) g += 'diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.143, .166, .197), vec3(.060, .071, .118), m3dG.z), spTar);\n';
        }
        if (M3D.far && gd) g += M3D.far.GROUND;   // (js/map3d/far.js)
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + f).replace('#include <color_fragment>', '#include <color_fragment>\n' + g);
        if (SFG && gd && PT.SPOTS) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, spHaze);\n#endif'); };   // (spHaze: js/map3d/paint.js SPOTS)
    }
    // the floor of the Las Vegas valley (land.VALLEY): the far land's own shader, its parks and its night, with the city painted on it (js/map3d/paint.js LVCITY)
    // (pkFar: that shader's own patch, kept here for when pkGroundOff takes it off the others. lvPlain: the floor plain tan ground, where its shader or the parks' cannot be made on this device; the mountains and the Strip stay)
    // (lvBareU: how far each point of it is from the measured buildings that stand on it, js/map3d/real.js bare, so its painted houses and streets keep clear of them; far from any until that is worked out, and with ?m3d-lvedge=old not asked)
    const lvBareU = { tex: { value: null }, box: { value: new THREE.Vector4(0, 0, 1, 1) } }, lvBare = q => { const two = !q || q.data.length > q.w * q.h, t = new THREE.DataTexture(q ? q.data : new Uint8Array([255, 255]), q ? q.w : 1, q ? q.h : 1, two ? THREE.RGFormat : THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; if (lvBareU.tex.value) lvBareU.tex.value.dispose(); lvBareU.tex.value = t; if (q) lvBareU.box.value.set(q.x0, q.z0, 1 / (q.w * q.cell), 1 / (q.h * q.cell)); }; if (land.VALLEY && RB && RB.EDGES) lvBare(null);
    const lvQ = { value: 0 }, pkFar = farMat.onBeforeCompile, lvPlainMat = () => { const m = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95 }); m.color.setRGB(0.53, 0.45, 0.36); m.defines.PAINT_TERRAIN = 1; m.defines.M3D_DUST = 1; if (TN) TN.hole(m); return m; };
    function lvPlain(e) { if (e) console.warn('3D map, the city on the valley\'s floor left out, plain ground instead: ' + (e && e.message || e)); if (dead || !lvFloor || lvFloor.plain) return; lvFloor.plain = true; lvNoPaint(); lvFloor.material.dispose(); lvFloor.material = lvPlainMat(); needs = true; kick(); }
    // ---- what only someone who comes to Las Vegas needs (M3D.lvLate, js/map3d/icons-lv3.js: the airport, the stadium, the airfield's two pictures and the floor's corner) ----
    // One queue of parts, each made a little a frame after the frame is drawn (draw: lvTurn), its buffers and pictures sent to the graphics card in frames of their own; shown all at once when the last is there (lvShow: until then neither model is drawn and the airfield is bare gravel), and given back
    // at the first frame of another area (lvFree), or when the graphics card lost all it had. What asks what stands where (the pumps) waits for the two models (lvHolds). L.held: something of it made or begun; L.whole: shown; L.plain: the floor is plain ground, no pictures wanted
    const ar = { on: !/[?&]m3d-lmlate=old(?:&|$)/.test(location.search), old: false, side: null, parts: [], todo: [], send: [], job: null, again: new Set(), turn: 0, waveT: 0, lent: new Map(), lentT: 0 };   // (the landmarks' models: arDue, below)
    const lvDue = () => !!M3D.lvLate && ready && area.id === 'vegas' && !M3D.lvLate.whole, lvHolds = real => (lvDue() && M3D.lvLate.parts.some(p => p.model && !p.o && !p.done)) || arHolds(real);
    const dyeOf = names => names.map(n => col((dark ? spanNight : spanDay)[n] || LK.pal[n] || '#ff00ff'));   // (as paintBuilt)
    function* lvPart(p) {
      if (!p.model) { if (p.once) while (!lvFloor) yield 1; const t = yield* p.make(lvFloor && lvFloor.geometry); if (p.once) { if (LG && renderer.getContext().isContextLost()) throw new Error('the graphics memory is lost'); lvFloor.geometry.dispose(); lvFloor.geometry = t; letGo(t, { name: 'valley floor' }); } else { yield; renderer.initTexture(t); p.put(t); yield 1; } return; }   // (lost, and the page not told yet: the floor's arrays, let go, read as nothing, and this is made once only. lvTurn begins it again)
      const ic = icons.find(q => q.id === p.id); if (!ic) return; const o = yield* p.make(); if (p.ar) arFit(p, o); const g = o.geometry, n = o.mat.length, a = g.attributes.color.array, cols = dyeOf(o.names); p.ic = ic;
      for (let i = 0; i < n; i++) { const c = cols[o.mat[i]], k = o.shade[i]; a[i * 3] = c[0] * k; a[i * 3 + 1] = c[1] * k; a[i * 3 + 2] = c[2] * k; if (!(i & 4095)) yield; } p.dyed = cols.join();
      if (nightBuilt) yield* lvFlood(ic, o); p.o = o; p.was = { geometry: ic.geometry, mat: ic.mat, names: ic.names, shade: ic.shade, lights: ic.lights }; ic.geometry = g; letGo(g, lmHow(ic, { attributes: Object.assign({}, g.attributes), get boundingBox() { return g.boundingBox; } }, o));   // (from here on the pumps may ask of it. letGo: before the first of it is sent; its arrays may go before it is shown. Its light is worked out from the arrays as they are held here, all of them: they are taken off it below and put back a few a frame, and the frames may stop meanwhile)
      if (p.ar) yield { made: true };
      const m = p.tmp = new THREE.Mesh(g, ic.mesh.material), all = Object.entries(g.attributes); m.visible = false; m.receiveShadow = true; g.setDrawRange(0, 3); for (const [k] of all) g.deleteAttribute(k); landG.add(m);
      for (let by = 0, i = 0; i < all.length; i++) { g.setAttribute(...all[i]); by += all[i][1].array.byteLength; if (i === all.length - 1 || by + all[i + 1][1].array.byteLength > 8e5) { const sent = by; by = 0; fresh.push(m); needs = true; yield { by: sent, last: i === all.length - 1 }; } }   // (drawn once far below the view with a few more of its numbers each time: at most 0.8 MB sent in a frame)
      m.removeFromParent(); p.tmp = null; g.setDrawRange(0, Infinity);
    }
    function* lvFlood(ic, o) { const n = o.mat.length, A = new Int16Array(n * 4), G = o.geometry.attributes, S = 4096, cut = (k, i, w) => ({ array: G[k].array.subarray(i * w, (i + S) * w) }), day = o.names.map(m => BUILT.paper[m] ? lin(BUILT.paper[m]) : null), away = !!(REGS[HOODS[ic.hood] && HOODS[ic.hood].region] || {}).away;   // (icFlood, a piece at a time)
      for (let i = 0; i < n; i += S) { const L = PT.light(ic.id, { attributes: { position: cut('position', i, 3), normal: cut('normal', i, 3), glow: cut('glow', i, 1) }, boundingBox: o.geometry.boundingBox }, o.names, o.mat.subarray(i, i + S), day, lin, away); if (!L) return; A.set(L, i * 4); yield; } o.geometry.setAttribute('flood', new THREE.BufferAttribute(A, 4, true)); }
    function lvTurn(stop) { const L = M3D.lvLate; L.held = true; try { while (now() < stop) { const t1 = now(), p = L.parts.find(q => !q.done && !(q.paint && L.plain)); if (!p) { lvShow(L); return unit('airport shown', now() - t1); } const r = (p.job || (p.job = lvPart(p))).next(); unit('airport', now() - t1); if (r.done) { p.done = true; p.job = null; } else if (r.value) return; } } catch (e) { if (renderer.getContext().isContextLost()) lvFree(); else lvBack(e); } }   // (a throw with the graphics context lost is the loss, not a fault in the airport: begin again, as the restored context does)
    // a model that is made and sent, in the place of its stand-in; whether the look has changed since it was coloured. And taken away again (or what there is of it so far), the stand-in back in its place
    function lvPut(p) { const ic = p.ic, o = p.o, e = built.find(q => q.mesh === ic.mesh); ic.mesh.geometry = o.geometry; for (const q of [ic, e]) Object.assign(q, { mat: o.mat, names: o.names, shade: o.shade }); e.dyed = p.dyed; e.dyedA = o.geometry.attributes.color; if (nightBuilt && !o.geometry.attributes.flood) icFlood(ic); ic.late = false; return p.dyed !== dyeOf(o.names).join(); }
    function lvTake(p) { p.done = false; if (p.free) p.free(); if (p.tmp) { p.tmp.removeFromParent(); p.tmp = null; } if (!p.o) return; const ic = p.ic; Object.assign(ic, p.was); ic.mesh.geometry = ic.geometry; Object.assign(built.find(q => q.mesh === ic.mesh), { mat: ic.mat, names: ic.names, shade: ic.shade, dyedA: null }); ic.late = true; p.o.geometry.dispose(); p.o = p.was = null; }
    function lvShow(L) { let stale = false; for (const p of L.parts) if (p.o) stale = lvPut(p) || stale;
      if (stale) paintBuilt(); L.whole = true; L.show(true); if (LG) LG.lend(null); shadowDirty = needs = true; pumpsGo(); }   // (stale: the look has changed since they were coloured)
    function lvFree() { const L = M3D.lvLate; L.held = L.whole = false; L.show(false); for (const p of L.parts) { p.job = null; if (!p.once) lvTake(p); } worked(); if (area.id !== 'vegas') halfDrop(); }
    const halfDrop = () => { if (rb.job) rb.key = ''; if (st && st.cj) { st.cj = null; st.see = -1; } if (pk && pk.cj) { pk.cj = null; pk.key = ''; } };   // (a shape of real buildings, a square of streets or of trees in the making, a step at a time: it would go on asking what stands by it, and be told that neither model is there; begun again when it is next wanted)
    function lvNoPaint() { const L = M3D.lvLate; if (!L) return; L.plain = true; for (const p of L.parts) if (p.paint) { p.free(); p.done = false; p.job = null; } gn.key = -1; }   // (gn: the Strip's ground, laid round the airfield's corner, laid again without it)
    // (the airfield's newer paint cannot be made here, or a part of it: once, the older one, with what stood on it before; that failing too, lvPlain. ed.uni: that paint's own pictures; ed.city: the text without it, which a road's bank has)
    function lvBack(e) { const L = M3D.lvLate; if (dead || !L) return; console.warn('3D map, the airport and the stadium left as they were before: ' + (e && e.message || e)); lvFree(); M3D.lvLate = null; L.back(icons, rb.boxes || []);
      for (const ic of icons) if (ic.late && !ic.ar) { ic.late = false; ic.gone = true; ic.mesh.geometry.dispose(); ic.mesh.geometry = ic.geometry; ic.mesh.removeFromParent(); const i = built.findIndex(q => q.mesh === ic.mesh); if (i >= 0) built.splice(i, 1); }
      if (lvFloor) { const ed = lvFloor.geometry.userData; ed.uni = null; if (ed.own) lvFloor.geometry.setDrawRange(0, ed.own); if (!lvFloor.plain) { lvFloor.material.dispose(); lvFloor.material = lvFloorMat(ed); if (TN) TN.hole(lvFloor.material); } }
      standAgain(true); }
    // what stands round the landmarks of an area, made again: one of them is not there after all, or not as large as was thought (the real outlines asked again: each keeps to its first answer whether a model stands in its place, js/map3d/real.js open; the trees made again where the models had kept them off; the car parks and the ground between, cut to all of it, planned again; the houses' plan made again, for it keeps the outlines it was made with)
    function standAgain(vegas) { if (rb.gen) { for (const [k, ch] of [...rb.chunks]) rbDrop(k, ch); rbTallDrop(); rb.queue.length = 0; rb.job = null; rb.key = ''; worked(); if (lvBareU.tex.value) lvBare(null); try { rb.gen = rb.make(); } catch (e) { rbGiveUp(e); } } if (fab.gen) try { const g = fab.make(); if (lanes) lanes.prepare(g, HOODS); fab.gen = g; } catch (e) { console.warn('3D map, the houses left to the outlines they had: ' + (e && e.message || e)); } for (const ch of fab.chunks.values()) if ((ch.ix * CS > land.VEGAS_X) === vegas) ch.redo = true; if (!vegas && pk && pk.ready) { pk.chunks.clear(); pk.key = ''; } fab.key = ''; fab.fresh = {}; gnStop(); gn.key = -1; if (lt && lt.net) { if (lt.net.reset) lt.net.reset(); ltPlan(lt); } shadowDirty = needs = true; pumpsGo(); kick();}
    // ---- the landmarks' models, made on arrival (?m3d-lmlate=old: every one of both areas made as the page opens, in one go, and kept) ----
    // As the page opens a landmark is a stand-in: no triangle, only the space its model will take up (js/map3d/lmfacts.js, which tools/landmarks3d.js writes). The models of the area on screen are made after the first frame, the nearest to the
    // middle of the view first, a piece at a time (lvPart: js/map3d/models.js making, its colours, its light by night), then sent to the graphics card in frames of their own, and shown once they are there, a few at a time (arFrame), rising from the ground as any landmark that comes into view
    // (riseStep). Those of the area left are given back at the first frame of the other and made again on return (arSwap). Until every one of the area is made, what is built round them waits (arHolds), but the roads and the coast;
    // only while the map moves do the Bay's real buildings go on: they ask of its landmarks no more than that space. Whoever asks for a model itself before it is made has it made there and then (arNow).
    // ar.parts: one for each landmark but the airport and the stadium, which M3D.lvLate has (they come with the field's pictures and the floor's corner, all four at once): { ic, vegas, make, o: the model made, up: shown, keep: not given back }. ar.job: the one in the making; ar.send: made, being sent; ar.todo: this area's
    // not shown yet. ar.old: one could not be made: the way before for the rest of the session (arBack). ar.again: the areas (as p.vegas) one of whose was not as large as the table has it
    const arSide = () => area.id === 'vegas', arDue = () => ar.on && !ar.old && ready && (ar.side !== arSide() || ar.todo.length > 0), arHolds = real => arDue() && !(real && moving && !arSide()) && (ar.side !== arSide() || ar.todo.some(p => !p.o)), arWork = () => arDue() && ar.side === arSide() && (!!ar.job || ar.todo.some(p => !p.o && !p.job));
    // whose turn it is: at rest the landmarks have three in four, of the frames' and of the turns between them, and the roads and the coast, which are all that goes on beside them, the fourth
    const arMine = () => arWork() && !moving && ++ar.turn % 4 > 0;
    // (the switches that change a landmark's size or what is said of it, for which the table does not hold: with any of them the models are made as the page opens, as before, and only then given back and made again)
    const AR_OTHER = /[?&]m3d-(?:alamo|chase|chinatown|coast|eastbay|eblm|flood|glitch|grid|ground|ladies|land|lm4|lm5|lombard|look|lvedge|lvfix\d?|lvfronts|lvsign|oracle|parkbits|parks|pier39|place|roads|scale|scan|sffix3?|sfglitch|sfpark(?==a)|shore|sink|small|squares|tall|twin|valley|vegas|water)=/.test(location.search);
    const arKnown = () => ar.on && RL && !AR_OTHER && M3D.lmFacts || null;
    function arPlan() { if (!ar.on) return; for (const ic of icons) { if (M3D.lvLate && M3D.lvLate.parts.some(q => q.id === ic.id)) continue; const b = ic.geometry.boundingBox, up = !ic.fact; ic.ar = { ar: true, model: true, id: ic.id, ic, make: ic.make, vegas: ic.x > land.VEGAS_X, keep: (M3D.pits || []).some(q => q.id === ic.id), up, o: null, was: null, job: null, last: false };
        if (up) Object.assign(ic.ar, { o: { geometry: ic.mesh.geometry, mat: ic.mat, names: ic.names, shade: ic.shade, lights: ic.lights }, was: MD.standin([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]) }); ar.parts.push(ic.ar); } }
    function arTake(p) { const ic = p.ic, j = p.job; p.job = null; if (j) try { j.return(); } catch (e) {} lvTake(p); p.up = p.last = p.wave = false; ic.lake = null; if (ic.pts) { ic.pts.removeFromParent(); ic.pts.geometry.dispose(); lightSets.splice(lightSets.indexOf(ic.pts), 1); ic.pts = null; } }
    function arStop() { ar.job = null; ar.send.length = 0; for (const p of ar.parts) if (!p.up && (p.job || p.o)) arTake(p); }   // (what is half made, or made and not yet sent, begun again: another area is on screen, or the graphics card lost what it had)
    function arSwap() { const first = ar.side === null; ar.side = arSide(); ar.waveT = now() + WAVE / 2; arStop(); for (const p of ar.parts) if (p.vegas !== ar.side && p.up && !p.keep) arTake(p); ar.todo = ar.parts.filter(p => p.vegas === ar.side && !p.up && !p.gone); if (!first) { halfDrop(); if (fab.half) fab.fresh = {}; } worked(); shadowDirty = needs = true; }
    // what the table has of a model, against the model as it was made: another size, and it stands and reaches as it is, and what was made round it is made again once all of them are there
    function arFit(p, o) { const ic = p.ic, f = ic.fact, b = o.geometry.boundingBox; if (cs && cs.lakes) csPond(ic, o); if (!f || [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every((v, i) => Math.abs(v - f.box[i]) < 2e-3)) return;
      console.warn('3D map, the landmark ' + ic.id + ' is not as large as js/map3d/lmfacts.js has it (node tools/landmarks3d.js)'); const moved = ic.y; Object.assign(ic, ic.fit(o)); if (ic.hood < 0 || (SCALE === 'true' && (M3D.lmAt || {})[ic.id])) ic.y = moved; ic.fact = null; lmPlans.delete(ic); lmAll = null; const i = icons.indexOf(ic), k = lmClear(ic, 1.12); if (rb.boxes && rb.boxes[i] && !(M3D.lmOpen || {})[ic.id] && !(M3D.lvBox || {})[ic.id] && !(M3D.lmPlan || {})[ic.id]) rb.boxes[i] = [ic.x + b.min.x * k, ic.z + b.min.z * k, ic.x + b.max.x * k, ic.z + b.max.z * k]; if (!lmFeet(ic) && !(M3D.lmBare || {})[ic.id]) for (const a of (pk && pk.av) || []) if (a[3] === ic.id) a[2] = pkClear(ic); ar.again.add(p.vegas); }   // (one moved from the point its own file gives it, M3D.lmAt, or by the coast keeps the height it has there)
    // a turn at making, until stop: one model at a time, for the older parts of some of them keep what they are at in one place
    function arMake(stop) { while (now() < stop) { let p = ar.job; if (!p) { let d = Infinity; for (const q of ar.todo) if (!q.job && !q.o && !arFirst(q)) { const e = q.keep ? -1 : Math.hypot(q.ic.x - cur.cx, q.ic.z - cur.cz); if (e < d) { d = e; p = q; } } if (!p) return; p.job = lvPart(p); ar.job = p; }
        const t1 = now(); let r; try { r = p.job.next(); } catch (e) { if (renderer.getContext().isContextLost()) arStop(); else arBack(e); return; } unit('landmark', now() - t1); if (r.value && r.value.made) { ar.job = null; ar.send.push(p); if (!arHolds()) pumpsGo(); } } }
    // a frame's turn: what the frames before have sent whole is shown, the next is sent (0.8 MB while the map moves, 4 MB at rest), and the time left goes to the making. At rest they are shown in waves, WAVE ms apart, each wave all at once and what
    // has been made since the last: every model sent or rising is a picture drawn again, and drawing would take the time from the making. While the map moves it is drawn anyway: each is shown once it is there
    const WAVE = 500; function arFrame(stop) { if (ar.side !== arSide()) return; const t1 = now(); let by = 0; const most = moving ? 8e5 : 4e6;
      if (moving || (!ar.send.some(p => p.wave) && (t1 >= ar.waveT || !ar.todo.some(p => !p.o)))) for (const p of ar.send) p.wave = true; const wave = ar.send.filter(p => p.wave), there = wave.filter(p => p.last && !fresh.includes(p.tmp)); if (wave.length && (moving || there.length === wave.length)) { for (const p of there) { p.job.next(); arPut(p); } ar.waveT = now() + WAVE; }
      for (const p of wave) while (!p.up && !p.last && by < most) { const r = p.job.next(); by += r.value.by; p.last = r.value.last; }
      if (now() - t1 > 0.05) unit('landmark sent', now() - t1); arMake(stop); }
    function arPut(p) { if (cs && cs.lakes && !p.ic.lake) csPond(p.ic, p.o); const stale = lvPut(p), ic = p.ic; ic.lights = p.o.lights; if (nightBuilt) ic.pts = pointsOf(ic.lights, ic.mesh); p.up = true; p.job = null; p.last = p.wave = false; for (const l of [ar.send, ar.todo]) { const i = l.indexOf(p); if (i >= 0) l.splice(i, 1); } if (p.keep) lmPit(ic.id); if (stale) paintBuilt(); needs = true;
      if (!ar.todo.length && !ar.old) { if (LG) LG.lend(null); if (ar.again.delete(ar.side)) standAgain(ar.side); pumpsGo(); } }
    // the shape of a landmark, for whoever asks what stands by it: ic.geometry, or, before its model is made, the model made there and then, in one go. One of the other area is only lent, and let go LEND ms after the last question: the plan of the roads, worked out over the whole map
    // at once, asks after four of the Strip's (js/map3d/real.js makeWay). M3D.lmAfter: a model that another must be made before
    const LEND = 3000, arKeep = () => { clearTimeout(ar.lentT); ar.lentT = setTimeout(() => ar.lent.clear(), LEND); }, arNow = ic => { const p = ic.ar; if (!p || p.o || ar.old || p.gone) return ic.geometry; stat.arNow = (stat.arNow || 0) + 1; if (p.vegas !== ar.side) arKeep(); if (ar.lent.has(ic)) return ar.lent.get(ic); const t1 = now();
      if (p.vegas !== ar.side) { let g = ic.geometry; try { let r; const j = ic.make(); do r = j.next(); while (!r.done); g = r.value.geometry; } catch (e) {} ar.lent.set(ic, g); unit('landmark lent', now() - t1); return g; }
      if (ar.job) { arTake(ar.job); ar.job = null; } const q = arFirst(p); if (q) arNow(q.ic); p.job = lvPart(p); try { let r; do r = p.job.next(); while (!r.done && !(r.value && r.value.made)); ar.send.push(p); } catch (e) { arBack(e); } unit('landmark at once', now() - t1); return ic.geometry; };
    // those of the other area by a made-up street of the plan (ctx: what makeWay is handed), made for it beforehand, a piece at a time between the plan's own steps, so that arNow finds them there: within NEAR map units, as a real building between the two is asked after of both
    function* arLend(ctx) { const NEAR = 0.5, S = ctx.L.filter(l => !l.dead && l.stub > 0 && l.stub < 4 && !l.tube); for (const p of ar.parts) { const ic = p.ic, B = ic.geometry.boundingBox, k = ic.tk, due = () => !p.o && !p.gone && !ar.old && p.vegas !== ar.side && !ar.lent.has(ic), x0 = ic.x + B.min.x * k - NEAR, x1 = ic.x + B.max.x * k + NEAR, z0 = ic.z + B.min.z * k - NEAR, z1 = ic.z + B.max.z * k + NEAR;
      if (!due() || !S.some(l => { for (let i = 0; i + 1 < l.n; i++) if (Math.max(l.X[i], l.X[i + 1]) > x0 && Math.min(l.X[i], l.X[i + 1]) < x1 && Math.max(l.Z[i], l.Z[i + 1]) > z0 && Math.min(l.Z[i], l.Z[i + 1]) < z1) return true; return false; })) continue;
      const j = ic.make(); try { for (let r; due();) { if (ctx.late()) yield* ctx.pause(); arKeep(); const t1 = now(); r = j.next(); unit('landmark lent', now() - t1); if (r.done) ar.lent.set(ic, r.value.geometry); } } catch (e) { /* (arNow finds the same, and has the space it takes up for it) */ } } }
    const arFirst = p => { const id = (M3D.lmAfter || {})[p.id], q = id && ar.parts.find(o => o.id === id); return q && !q.o && !q.gone ? q : null; };   // (the one it must wait for)
    // one cannot be made: the way before, for the rest of the session. All that are left, of both areas, in one go; one that fails again is left out, with the space it kept clear (its older model, where it has one, was tried before: js/map3d/models.js making)
    function arBack(e) { if (dead || ar.old) return; ar.old = true; console.warn('3D map, the landmarks made in one go, as before: ' + (e && e.message || e)); arStop(); let gone = false;
      for (const p of ar.parts) if (!p.up && !p.gone) try { for (const j = lvPart(p); !j.next().done;); arPut(p); } catch (err) { gone = true; arTake(p); arGone(p, err); } if (LG) LG.lend(null); ar.todo.length = 0; if (gone || ar.again.size) { ar.again.clear(); standAgain(false); standAgain(true); } shadowDirty = needs = true; pumpsGo(); kick(); }
    function arGone(p, err) { const ic = p.ic, far = [1e6, 1e6, 1e6, 1e6], i = icons.indexOf(ic), j = built.findIndex(q => q.mesh === ic.mesh); console.warn('3D map, the landmark ' + ic.id + ' left out: ' + (err && err.message || err)); p.gone = ic.gone = true; ic.late = false; ic.h = ic.r = 0; ic.fact = null; ic.mesh.removeFromParent(); if (j >= 0) built.splice(j, 1); ic.geometry = MD.standin([0, 0, 0, 0, 0, 0]).geometry; for (const a of (pk && pk.av) || []) if (a[3] === ic.id) a[0] = 1e9; for (const k of ['lmRows', 'lmPlan']) delete (M3D[k] || {})[ic.id]; (M3D.lvBox = M3D.lvBox || {})[ic.id] = far; if (rb.boxes && rb.boxes[i]) rb.boxes[i] = far; lmPlans.set(ic, far); lmAll = null; }
    // the ground a model lays its own floor in place of (js/map3d/relief.js pits), taken away as the model is shown
    function lmPit(id) { const ix = tileMesh.geometry.index; for (const t of tiles) for (const [a, e, q] of t.pits || []) if (q === id && (M3D.pits || []).some(o => o.id === id)) { ix.array.fill(ix.array[a], a, e); ix.needsUpdate = true; } }
    function lvFloorMat(ed, bank) { const m = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95, }), put = (s, a, b) => { if (!s.fragmentShader.includes(a)) throw new Error('3D map, the valley: no place for it in the shader'); s.fragmentShader = s.fragmentShader.replace(a, () => b); };
      m.defines.PAINT_TERRAIN = 1; m.defines.M3D_LVFLOOR = 1; if (bank) m.defines.M3D_LVBANK = 1; else if (lvBareU.tex.value) m.defines.M3D_LVBARE = 1; m.customProgramCacheKey = () => bank ? 'm3d-lvbank' : ed.uni ? 'm3d-lvfloor2' : 'm3d-lvfloor'; m.onBeforeCompile = s => { const f0 = s.fragmentShader, v0 = s.vertexShader; try { pkFar(s); s.uniforms.uLvE = { value: ed.edge }; s.uniforms.uLvQ = lvQ; s.uniforms.uLvB = lvBareU.tex; s.uniforms.uLvBb = lvBareU.box; if (!bank) Object.assign(s.uniforms, ed.uni); s.uniforms.uLvZ = { value: new THREE.Vector2(ed.z[0], ed.z[1]) }; put(s, 'void main() {', (bank && ed.city || PT.LVCITY) + '\nvoid main() {'); put(s, 'vec3 gPlc = diffuseColor.rgb;', 'vec3 lvEm = vec3(0.0); diffuseColor.rgb = lvCity((uPkCam * vec4(-vViewPosition, 1.0)).xz, length(vViewPosition), lvEm);\nvec3 gPlc = diffuseColor.rgb;'); put(s, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lvEm;'); put(s, 'gPlc = gPlc;', 'gPlc = p; lvEm *= 1.0 - smoothstep(0.03, 0.10, c);'); put(s, 'c = smoothstep(0.03, 0.10, c) * 0.98;', 'c = smoothstep(0.03, 0.10, c);'); } catch (e) { s.fragmentShader = f0; s.vertexShader = v0; delete m.defines.M3D_LVFLOOR; setTimeout(() => lvPlain(e), 0); } }; return m; }   // (a park on it is grass all through, with none of the city's lots and lamps under it)
    // the coast is drawn a hair nearer than it is (csMat's polygonOffset), over what it lies on; the ground laid again beside a beach lies on nothing and
    // carries roads: there (aBlock.x 1, js/map3d/coast.js blocks) the offset is taken back, worked out as the graphics chip does (twice the steepest change of depth to the next pixel; uHair: the picture's size in pixels, 0: the blocks' own)
    // (GLI: the chip's offset is not used: over San Francisco it cut the coast's coarse triangles through the lawns, and there is none there now; anywhere else HAIR gives it, by the slope of each point's ground, or a road laid under the coast's ground, as by Lake Merritt, came up through it in torn pieces. By the point's own place, not the view's: a shore is the same from everywhere)
    const hairU = { value: new THREE.Vector2() };
    if (PARKS) { csMat.defines.PAINT_TERRAIN = 1; csMat.customProgramCacheKey = tileMat.customProgramCacheKey; csMat.onBeforeCompile = HAIRY || GLI ? s => { tileMat.onBeforeCompile(s); if (SANDY) s.uniforms.uSand = { value: 1 }; if (s.uniforms.uHair) s.uniforms.uHair = hairU; } : tileMat.onBeforeCompile; } if ((land.WATER && !lanes) || (GLI && PARKS && lanes)) csMat.polygonOffsetFactor = 0;   // (uSand: the coast's own, its beaches painted, js/map3d/paint.js SAND)
    // One small texture the fabric's shaders read: row 0, a texel per place, its top's colour as painted (paintTile) and how far it
    // is lifted (setLift); row 1, a texel per chunk of fabric, how far it has grown
    let TW = 512; while (TW < HOODS.length + 1) TW *= 2;   // (a texel more: the real buildings the coast stands beyond every block, js/map3d/coast.js)
    const placeData = new Float32Array(TW * 2 * 4), placeTex = new THREE.DataTexture(placeData, TW, 2, THREE.RGBAFormat, THREE.FloatType); placeTex.magFilter = placeTex.minFilter = THREE.NearestFilter; placeTex.needsUpdate = true;
    const fabU = { uRowDetail: { value: 0 }, uEye: { value: new THREE.Vector4() }, uPlace: { value: placeTex }, uTexW: { value: TW }, uGrow: { value: 0 }, uHeroL: { value: 0 }, uFocus: { value: new THREE.Vector4(0, 0, 1, 2) }, uPale: { value: new THREE.Color() }, uRoofK: { value: 0.5 }, uWallK: { value: 0.3 }, uTree: { value: new THREE.Color() }, uTreeK: { value: 0.5 }, uWin: { value: new THREE.Color(0, 0, 0) }, uRise: { value: 1 }, uGlass: { value: new THREE.Color() }, uMate: { value: 1 } }; // uMate: how far the real building beside the Sentinel Building's model stands (updateScene; js/map3d/real.js MATE). uRise: the real buildings' growth from afar, the landmarks' (updateScene)
    const fab = { gen: null, gl: null, chunks: new Map(), queue: [], slots: Array.from({ length: TW }, (_, i) => TW - 1 - i), timer: 0, live: 0, land: new Map(), key: '', nb: 0, nt: 0 };
    let rbWait = !!RB && !/[?&]m3d-real=off(?:&|$)/.test(location.search);   // (the real buildings' generator still to be made: the parks' trees wait for it, pkStep)
    const OAKMORE = /[?&]m3d-oakland=old(?:&|$)/.test(location.search) ? 0 : 4;   // (Oakland's low buildings stand in three squares its tall ones left empty: room for those, or a view that holds San Francisco and Oakland both would drop its furthest)
    const rb = { gen: null, gl: null, chunks: new Map(), queue: [], slots: fab.slots.splice(0, 72 + OAKMORE), timer: 0, live: 0, key: '', n: 0, tris: 0, tall: [], tallNext: 0, tallTimer: 0, tallGl: null, tallU: null }; // the real buildings (js/map3d/real.js): their chunks, as the fabric's, with slots of their own in the same texture; and the tall ones, in a few shapes of their own made once (tallPump)
    // (PH: rb.job, the one shape of real buildings in the making, a step at a time: rbBegin, rbAdvance. rb.fresh counts the times rb.key was emptied, which every change of what the buildings stand on
    // or keep clear of does (the coast, the roads, the seats, a look given up): a shape begun before the last of them is dropped and begun again from its queue)
    { let k = rb.key; rb.fresh = 0; rb.job = null; Object.defineProperty(rb, 'key', { get: () => k, set: v => { if (v === '') rb.fresh++; k = v; } }); }
    const sky = AIR ? PT.sky(THREE) : null; if (sky) scene.add(sky.mesh);
    const waterU = AIR ? AIR.water(THREE, waterMat) : null; let noise = null, wash = null, fogBank = null, fogWide = null, ferries = [], traffic = null;
    if (M3D.post && M3D.post.mark) for (const m of [waterMat, inlandMat]) M3D.post.mark(m);   // (js/map3d/post.js: what is water, for the lamps' light in it)
    if (PARKS && M3D.post && M3D.post.markSome) { M3D.post.markSome(tileMat, 0); M3D.post.markSome(csMat, 1); }   // (the outlying lakes and rivers, drawn with the coast's ground: js/map3d/coast.js WETK)
    const TN = ROADS && M3D.tunnels || null; if (TN) for (const m of [tileMat, landMat, farMat, csMat, waterMat, inlandMat]) TN.hole(m);   // (the open cuttings that lead to the road tunnels, left out of the ground: js/map3d/tunnels.js)
    function meshOf(S, mat, ca) { // ca: the colour with an alpha, in 16-bit steps (the blocks, with the parks: paintTile)
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(S.nor), 3));
      g.setAttribute('color', ca ? new THREE.BufferAttribute(new Uint16Array(S.pos.length / 3 * 4).fill(65535), 4, true) : new THREE.BufferAttribute(new Float32Array(S.pos.length), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(S.idx), 1));
      g.computeBoundingSphere(); g.computeBoundingBox(); return new THREE.Mesh(g, mat);
    }
    // everything built: one material, vertex colours, windows that glow at night
    const winTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), R = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
      g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
      // lit windows as short runs along a floor (not a checkerboard), most of the building dark, a few cool-white offices
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const r = R(); if (r < 0.62) continue; const v = 140 + Math.floor(R() * 90); g.fillStyle = r > 0.92 ? `rgb(${v},${v},${Math.min(255, v + 25)})` : `rgb(${v},${Math.floor(v * 0.8)},${Math.floor(v * 0.5)})`; g.fillRect(x * 16 + 1, y * 16 + 7, 14, 4); }
      g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); // the first cell: solid light
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const paneTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 8 + 1.5, y * 8 + 2, 5, 4.5); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })();
    const paneU = { uPane: { value: paneTex }, uPaneK: { value: 0.16 }, uAmb: { value: 0 }, uFlood: { value: 0 } };
    // a crisp facade drawn from the wall's own cells, for a model's wall whose glow is 10 k + its glow (js/map3d/models.js, the builder's o.face): k 1 punched windows in stone,
    // 2 a curtain wall under fine silver fins, 3 tall bay windows in granite (4, 5: plain stone and silver beside such walls), 6 the Salesforce crown's pale screen of bars, lit from within by night. Each line goes over to its plain average before it is under a pixel, so nothing shimmers from afar
    // twLit: where in a cell a window may be lit (not the texture's one solid cell, nor what its edge spills on the cells beside it)
    const SWH = !/[?&]m3d-sffix=old(?:&|$)/.test(location.search);   // (the Salesforce Tower's glass and its crown a neutral silver-white; ?m3d-sffix=old: sky blue, as it was)
    // (the folds of 555 California Street's bays, js/map3d/icons-sf.js: counted on from facet to facet, an even one runs in from a bay's edge, an odd one out again; each paler at the edge, in shade down in the fold. Its glass bronze. ?m3d-sffix3=old: neither)
    const PLEAT = /[?&]m3d-sffix3=old(?:&|$)/.test(location.search) ? '' : ' { float in1 = 1.0 - abs(mod(c.x, 2.0) - 1.0), see = 1.0 - smoothstep(0.5, 1.2, w.x); col *= mix(0.95, mix(1.4, 0.48, smoothstep(0.0, 0.9, in1)) * mix(1.18, 0.82, step(1.0, mod(c.x, 2.0))), see); }';
    const TWR_FN = `float twLit(vec2 c) { vec2 f = fract(c), i = mod(floor(c), 8.0); return i.x < 0.5 && i.y > 6.5 ? 0.0 : step(0.05, f.x) * step(f.x, 0.95) * step(0.2, f.y) * step(f.y, 0.8); }
float twB(float f, float a, float b, float w) { float e = min(w, 0.3) + 0.0001; return mix(b - a, smoothstep(a - e, a + e, f) * (1.0 - smoothstep(b - e, b + e, f)), 1.0 - clamp(w * 1.7 - 0.2, 0.0, 1.0)); }
${PT.GLASS}// a line b of a cell wide, from its start: over to its even tone while a cell is still three pixels wide
float twL(float f, float b, float w) { return mix(b, twB(f, 0.0, b, w), 1.0 - smoothstep(0.12, 0.34, w)); }
void twFace(float k, vec2 c, float nx, vec3 N, vec3 V, vec3 L, float wy, inout vec3 col, inout vec3 em) {
  vec2 f = fract(c), w = fwidth(c); float day = 1.0 - m3dS.x, r = fract(sin(dot(floor(c), vec2(12.9898, 78.233))) * 43758.5453), n = 1.0 - smoothstep(0.25, 0.7, max(w.x, w.y)), soft = 1.0 - m3dGk();
  if (k < 1.5) { float x = twB(f.x, 0.2, 0.8, w.x), g = x * twB(f.y, 0.24, 0.76, w.y);
    vec3 pane = mix(vec3(0.075, 0.13, 0.20), vec3(0.17, 0.27, 0.36), r * n); pane = mix(pane, mix(vec3(0.035, 0.085, 0.17), vec3(0.13, 0.31, 0.50), clamp(0.75 * c.y / 46.0 + 0.35 * (r - 0.5) * n, 0.0, 1.0)), 0.9 * soft); col = mix(col, mix(col * 0.3, pane, 0.35 + 0.45 * day), mix(0.78, 0.9, M3DGD) * g); col *= 1.0 + day * n * ((0.10 + 0.10 * soft) * x * twB(f.y, 0.13, 0.24, w.y) - 0.35 * x * twB(f.y, 0.66, 0.76, w.y));
    col *= 1.0 - 0.10 * twB(f.y, 0.0, 0.07, w.y); }
  else if (k < 2.5) { float h = clamp(c.y / 62.0, 0.0, 1.0);${SFG ? ' h = mix(h, 0.42 + 0.58 * h, day);' : ''} vec3 base = col;
    vec3 gl = mix(base * ${SWH ? 'vec3(0.50, 0.55, 0.60)' : 'vec3(0.40, 0.56, 0.70)'}, base * vec3(0.96, 1.0, 1.04), smoothstep(0.0, 0.95, h)); if (M3DGD > 0.99) gl *= 0.90 + 0.2 * r * n; gl = mix(base * 0.8, gl, 0.3 + 0.7 * day);
    float sheen = (1.0 - smoothstep(0.02, 0.34, abs(h - 0.62 - 0.34 * nx))) * (1.0 - M3DRF), fin = twB(f.y, 0.0, 0.20, w.y), mul = twB(f.x, 0.0, 0.13, w.x), sh = twB(f.y, 0.8, 1.0, w.y);
    if (M3DGD > 0.99) { col = gl * (1.0 - 0.28 * sh); col = mix(col, mix(vec3(0.17, 0.23, 0.31), vec3(0.80, 0.90, 0.93), day), clamp(0.60 * fin + 0.24 * mul * (1.0 - fin), 0.0, 1.0)); } else { col = gl; fin = 0.0; }
    em += day * (1.0 - 0.6 * m3dS.y) * (1.0 - fin) * (gl * vec3(0.08, 0.10, 0.14) + sheen * vec3(0.13, 0.17, 0.19));
    if (M3DFM > 0.0) col = m3dForm(col, N, L, wy, h);
    if (M3DRF > 0.0) { vec3 own = ${SWH ? 'mix(vec3(0.38, 0.45, 0.50), vec3(0.72, 0.76, 0.78), smoothstep(0.35, 1.0, h))' : 'mix(vec3(0.17, 0.46, 0.56), vec3(0.40, 0.66, 0.70), smoothstep(0.55, 1.0, h))'}; float sm = smoothstep(0.7, 1.0, c.x / 56.0); vec4 gm = m3dGlass(N, V, L, vec2(c.x * 0.045, h * 4.2), 4.2, 0.55, w.y * 0.0677, own); if (sm > 0.0) gm = mix(gm, m3dGlass(N, V, L, vec2(c.x * 0.045 - 2.52, h * 4.2), 4.2, 0.55, w.y * 0.0677, own), sm);${SWH ? PT.AC ? ' float gy = dot(gm.rgb, vec3(0.3, 0.59, 0.11)), gp = day * (1.0 - m3dFlat()) * (1.0 - smoothstep(0.0, 0.32, m3d_k3.y)); gm.rgb = mix(vec3(gy), gm.rgb, mix(0.35, 0.62, gp)) * mix(1.08, 0.86, gp) + 0.03 * (day - gp);' : ' gm.rgb = mix(vec3(dot(gm.rgb, vec3(0.3, 0.59, 0.11))), gm.rgb, 0.35) * 1.08 + 0.03 * day;' : ''}
      col *= 1.0 - 0.92 * gm.a; em = em * (1.0 - gm.a) + gm.rgb * gm.a * 0.9; }   // (the glass: the sky, js/map3d/paint.js GLASS; its last stretch round the wall eased into its first, so there is no seam; the top pales towards the silver crown)
    // its silver members, in front of the reflection: a hoop at each floor, a firmer one at every fourth, a pale fin up every other bay; each goes over to its even tone while it is still some pixels apart
    if (M3DGD < 0.99) { float G = min(1.0, 1.6 * m3dGk()), l1 = twL(f.y, 0.22, w.y), l4 = twL(fract(c.y * 0.25), 0.09, w.y * 0.25), v2 = twL(fract(c.x * 0.5), 0.13, w.x * 0.5), a = G * clamp(0.17 * l1 + 0.22 * l4 + 0.36 * v2, 0.0, 0.6);
      col = mix(col, mix(vec3(0.17, 0.23, 0.31), ${SWH ? 'vec3(0.88, 0.91, 0.93)' : 'vec3(0.72, 0.85, 0.90)'}, day), a); em *= 1.0 - 0.8 * a; em += day * a * mix(vec3(0.16, 0.20, 0.22), vec3(0.30, 0.17, 0.10), smoothstep(0.0, 0.32, m3d_k3.y)); } }
  else if (k < 3.5) { float x = twB(f.x, 0.14, 0.86, w.x), g = x * twB(f.y, 0.20, 0.84, w.y);${PLEAT} vec3 pane = mix(${PLEAT ? 'vec3(0.060, 0.046, 0.040), vec3(0.22, 0.158, 0.112)' : 'vec3(0.045, 0.055, 0.085), vec3(0.15, 0.20, 0.28)'}, 0.25 + 0.6 * r * n); col = mix(col, mix(col * 0.25, pane, day), 0.88 * g); col *= 1.0 + day * n * (0.22 * twB(f.y, 0.06, 0.20, w.y) - 0.2 * twB(f.y, 0.84, 0.92, w.y)); }
  else if (k > 5.5) { float open = smoothstep(7.6, 8.0, c.y), bar = max(twL(fract(c.x * 0.5), 0.26, w.x * 0.5), twL(f.y, 0.30, w.y)); vec3 pale = mix(col * 0.30, mix(${SWH ? 'vec3(0.86, 0.865, 0.86)' : 'vec3(0.80, 0.84, 0.85)'}, vec3(1.0, 0.74, 0.52), 0.7 * smoothstep(0.0, 0.32, m3d_k3.y)), day);   // (the crown's screen: pale bars over a pale drum; its top fifth stands open, the sky between them)
    col = mix(mix(col * ${SWH ? 'vec3(0.47, 0.48, 0.49)' : 'vec3(0.34, 0.50, 0.55)'}, mix(m3d_sm, col, 0.35), open * day), pale, bar); em += day * col * 0.16; }
  if (M3DFM > 0.0 && (k < 1.5 || k > 2.5)) { float fk = M3DFM * day; vec3 c0 = col; if (k > 2.5 && k < 3.5) col = mix(col, mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.42) * vec3(0.98, 0.88, 0.80), fk);   // (polished red carnelian granite: a dark red-brown, nearly black in shade, darker and duller than the map's old red; its paint is sfBrown, js/map3d/icons-sf.js)
    col = m3dForm(col, N, L, wy, clamp(wy / 4.5, 0.0, 1.0)); if (k < 1.5 || k > 3.5) col = mix(col, c0, 0.6);
    if (k < 1.5 || (k > 3.5 && k < 4.5)) em += c0 * mix(vec3(0.17, 0.215, 0.26), vec3(0.16, 0.14, 0.10), smoothstep(-0.1, 0.4, dot(normalize(N.xz + 1e-5), normalize(L.xz + 1e-5)))) * fk; }   // (white quartz keeps its light in the shade, and the sky's blue with it: white in shade, not grey)
  if (k < 1.5 || k > 3.5) em += col * (k > 4.5 ? ${SWH ? 'vec3(0.24, 0.245, 0.25)' : 'vec3(0.20, 0.25, 0.28)'} : vec3(0.15, 0.145, 0.135)) * day;   // (white stone keeps some light on its shaded sides; 4: plain stone beside such a wall; 5: silver fins)
}`;
    const DECK_FN = `// how much of a pixel w wide at x a line of half width h covers; and of a row of dashes (p: the period, k: the part painted)
float laneLine(float x, float h, float w) { return (clamp(x + .5 * w, -h, h) - clamp(x - .5 * w, -h, h)) / w; }
float laneSum(float x, float k) { return floor(x) * k + min(fract(x), k); }
float laneDash(float s, float p, float k, float w) { return (laneSum((s + .5 * w) / p, k) - laneSum((s - .5 * w) / p, k)) * p / w; }
`, DECK_GLSL = `if (vLane.w > 0.5) {
  float x = vLane.x, hw = vLane.z, n = floor(vLane.w + .5);
  float wx = max(length(vec2(dFdx(x), dFdy(x))), 1e-5), ws = max(length(vec2(dFdx(vLane.y), dFdy(vLane.y))), 1e-5);
  float inset = .0125, lw = 2. * (hw - inset) / n, q = (x + hw - inset) / lw, near = floor(q + .5);
  float mid = near > .5 && near < n - .5 ? laneLine((q - near) * lw, .0034, wx) * laneDash(vLane.y, .2, .45, ws) : 0.;
  float left = laneLine(x - (hw - inset), .0030, wx) * smoothstep(.45, .55, vSide.x), right = laneLine(x + (hw - inset), .0030, wx) * smoothstep(.45, .55, vSide.y);
  mid *= 1. - smoothstep(.006, .011, wx); float fade = 1. - smoothstep(.007, .012, wx);   // (the dashes go first, the edges last; seen from about 2 km across, none)
  vec3 pale = mix(vec3(.80, .765, .66), vec3(.30, .34, .44), m3dS.x), gold = mix(vec3(.80, .56, .20), vec3(.36, .31, .24), m3dS.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, pale, clamp(mid + right + left * (1. - vSide.z), 0., 1.) * fade * DECK_K);
  diffuseColor.rgb = mix(diffuseColor.rgb, gold, clamp(left * vSide.z, 0., 1.) * fade * DECK_K);
}
`.replace(/DECK_K/g, /[?&]m3d-marks=full(?:&|$)/.test(location.search) ? '.9' : '.46');   // (a little faint, as the streets' own paint is, js/map3d/fabric.js; ?m3d-marks=full: at full strength)
    const builtMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0 });
    builtMat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      s.uniforms.uPane = paneU.uPane; s.uniforms.uPaneK = paneU.uPaneK; s.uniforms.uAmb = paneU.uAmb;
      if (PT.FLOOD) { s.uniforms.uFlood = paneU.uFlood; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 flood;\nvarying vec4 vFlood;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlood = flood;'); }   // (a landmark's own light by night: js/map3d/paint.js FLOODS)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform sampler2D uPane;\nuniform float uPaneK;\nuniform float uAmb;\n' + TWR_FN).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow < 0.0 ? -vGlow * vColor.rgb * 2.4 : (twK > 5.5 ? vColor.rgb * 3.4 * mix(0.7, 1.5, clamp(vEmissiveMapUv.y * 0.8, 0.0, 1.0)) * (1.0 - 0.45 * max(twL(fract(vEmissiveMapUv.x * 8.0), 0.34, fwidth(vEmissiveMapUv.x * 8.0)), twL(fract(vEmissiveMapUv.y * 8.0), 0.30, fwidth(vEmissiveMapUv.y * 8.0)))) : vec3(twK > 0.5 ? twG * twLit(vEmissiveMapUv * 8.0) : twG));\ntotalEmissiveRadiance += vColor.rgb * uAmb + twE;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat twK = vGlow > 0.0 ? floor(vGlow / 10.0 + 0.02) : 0.0, twG = vGlow - 10.0 * twK; vec3 twE = vec3(0.0);\nif (twK < 0.5) diffuseColor.rgb *= 1.0 - uPaneK * step(0.01, vGlow) * texture2D(uPane, vEmissiveMapUv).g;\nelse { ' + PT.SUNW + 'twFace(twK, vEmissiveMapUv * 8.0, normalize(vNormal).x, m3dToW(normalize(vNormal)), normalize(m3dToW(vViewPosition)), m3dSl, m3dWorld(-vViewPosition).y, diffuseColor.rgb, twE); }' + (M3D.sqGreen ? '\nm3dLawn = step(4000.0, vEmissiveMapUv.x);' : ''));   // (a lawn of the city's squares: js/map3d/paint.js m3dWash)
      if (PT.FLOOD) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFlood;\nvarying vec4 vFlood;').replace('uAmb + twE;', 'uAmb + twE;\n' + PT.FLOODF);
      if (GLO) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef OPAQUE\nif (vGlow > 0.0) gl_FragColor.a = 1.0 - m3dGlu.y * 0.055;\n#endif');   // (a landmark's rows of windows: marked as windows, js/map3d/glow.js)
      if (PT.WHITEF) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', PT.WHITEF + '\n#include <opaque_fragment>');
    };
    builtMat.defaultAttributeValues = { flood: [0, 0, 0, 0] };   // (what has no light of its own: the bridges, the skylines, the roads)
    // the roads' structure: the same material, with the road paint drawn on the roadway from its own coordinates (js/map3d/roads.js Mesh.lane).
    // Each line is averaged over the ground a pixel covers, so it thins out evenly with the distance and never flickers
    const deckMat = builtMat.clone(); if (land.VALLEY) deckMat.defines = Object.assign({}, deckMat.defines, { M3D_DUST: 1, M3D_LVROAD: 1 }); deckMat.defaultAttributeValues = builtMat.defaultAttributeValues; deckMat.customProgramCacheKey = () => 'm3d-deck'; deckMat.onBeforeCompile = s => { builtMat.onBeforeCompile(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLane;\nattribute vec4 aSide;\nvarying vec4 vLane;\nvarying vec3 vSide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane; vSide = aSide.xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLane;\nvarying vec3 vSide;\n' + DECK_FN).replace('#include <color_fragment>', '#include <color_fragment>\n' + DECK_GLSL).replace('uAmb + twE;', 'uAmb + twE;\ntotalEmissiveRadiance *= 1.0 - 0.8 * m3dG.z;\n' + PT.NROAD('vLane.w > 0.5 ? vLane.x / max(vLane.z, 1e-3) : 3.0', 'm3dWorld(-vViewPosition).xz', '1.0', 'totalEmissiveRadiance')); };
    // the freeways' close look (js/map3d/roads.js NEW, its shader there: FW): the models' material with their asphalt, paint, concrete and signs (uSign: the signs' picture); none under ?m3d-roads=old
    const FWR = M3D.roads && M3D.roads.NEW ? M3D.roads : null, fwU = { uSign: { value: null } }, fwMat = FWR && builtMat.clone(); if (fwMat) { fwMat.defaultAttributeValues = builtMat.defaultAttributeValues; fwMat.customProgramCacheKey = () => 'm3d-fw'; if (land.VALLEY) fwMat.defines = Object.assign({}, fwMat.defines, { M3D_DUST: 1, M3D_LVROAD: 1, M3D_FWROAD: 1 });   // (in the Las Vegas valley its dust and its asphalt, as the plainer decks have them: js/map3d/paint.js)
      fwMat.onBeforeCompile = s => { builtMat.onBeforeCompile(s); s.uniforms.uSign = fwU.uSign;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLane;\nattribute vec4 aSide;\nvarying vec4 vLane;\nvarying vec4 vSide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane; vSide = aSide;').replace('#include <project_vertex>', '#include <project_vertex>\nif (aLane.w > 19.5) { vec4 up = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, 0.016, 0.0), 1.0); gl_Position.z = up.z / up.w * gl_Position.w; }');   // (a ramp's last bit, let down to the street it ends at: drawn before the ground it lies on)
     
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FWR.FW.FN).replace('#include <color_fragment>', '#include <color_fragment>\n' + FWR.FW.COLOR).replace('uAmb + twE;', 'uAmb + twE;\ntotalEmissiveRadiance *= 1.0 - 0.8 * m3dG.z;\n' + PT.NROAD('fwK > 0 && fwK < 4 ? fwX : 3.0', 'm3dWorld(-vViewPosition).xz', '(fwK > 0 && fwK < 4 ? fwA : 0.0)', 'totalEmissiveRadiance', '(fwK > 0 && fwK < 4 ? 1.0 : 0.0)') + FWR.FW.NIGHT); }; }
    const fwFade = fwMat && fwMat.clone(); if (fwFade) { fwFade.defines = Object.assign({}, fwFade.defines, fwMat.defines); fwFade.defaultAttributeValues = fwMat.defaultAttributeValues; fwFade.customProgramCacheKey = fwMat.customProgramCacheKey; fwFade.onBeforeCompile = fwMat.onBeforeCompile; fwFade.transparent = true; fwFade.alphaTest = 0.04; }   // (where a road thins out into the ground; what is all but gone leaves no edge for the ink pass to draw)
    // (PH: the picture is 22 MB on the graphics card, and most views have no freeway close in: SIGNS_MS after the last piece of one was let go, so is the picture. It is sent again a strip at a time, one a turn of the
    // roads' pump, while the next piece is being made (signsAhead), which takes many turns; what is left then goes with the piece itself, as all of it does the first time and whenever a new sign was painted. The same
    // texels either way)
    const SIGNS_MS = 3000, sg = { t: null, on: false, row: 0, tm: 0 }, signsUsed = () => [...rd.chunks.values()].some(c => c.mesh);
    function signsSend(rows) { const t0 = now(); signsPut(rows); unit('signs', now() - t0); }
    function signsPut(rows) { const cv = FWR.signs.canvas(), S = cv.width, N = 8, h = S / N; if (!sg.t) { const t = sg.t = new THREE.FramebufferTexture(S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
      const put = (c, y, last) => { const src = new THREE.CanvasTexture(c); sg.t.generateMipmaps = last; renderer.copyTextureToTexture({ x: 0, y }, src, sg.t, 0); sg.t.generateMipmaps = false; };
      if (rows >= N && !sg.row) put(cv, 0, true); else { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = S; c.height = h; g.globalCompositeOperation = 'copy'; for (; rows > 0 && sg.row < N; rows--, sg.row++) { g.drawImage(cv, 0, -sg.row * h); put(c, S - (sg.row + 1) * h, sg.row === N - 1); } c.width = c.height = 1; if (sg.row < N) return; }
      sg.on = true; sg.row = 0; fwU.uSign.value = sg.t; }
    const signsAhead = () => { if (PH && sg.t && !sg.on && !FWR.signs.dirty) { signsSend(1); signsIdle(); } };   // (signsIdle: the piece may never come, the camera gone elsewhere)
    const signsIdle = () => { if (!PH || !(sg.on || sg.row) || sg.tm || signsUsed()) return; sg.tm = setTimeout(() => { sg.tm = 0; if (dead || !(sg.on || sg.row) || signsUsed()) return; if (rd.queue.length || rd.job) return signsIdle(); worked(); sg.t.dispose(); fwU.uSign.value = null; sg.on = false; sg.row = 0; }, SIGNS_MS); };
    const fwSigns = () => { const c = FWR.signs; if (PH) { if (c.dirty) sg.on = false, sg.row = 0; c.dirty = false; if (!sg.on) signsSend(8); return; } if (!fwU.uSign.value) { const t = new THREE.CanvasTexture(c.canvas()); t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); fwU.uSign.value = t; } if (c.dirty) { c.dirty = false; fwU.uSign.value.needsUpdate = true; } };
    const built = []; // { mesh, mat (material index per vertex), names, shade }
    // the Las Vegas Strip's walls (js/map3d/icons-lv2.js): builtMat's shader, whole, with the Strip's own kinds of wall put in (js/map3d/paint.js LVFACE). A material of its own, so that every other
    // model's shader is the one it was; none under ?m3d-vegas=old
    const lvMat = !(M3D.lvRoad && PT.LVFACE) ? null : builtMat.clone(); if (lvMat) { lvMat.defaultAttributeValues = builtMat.defaultAttributeValues; lvMat.customProgramCacheKey = () => 'm3d-lv'; lvMat.onBeforeCompile = s => { builtMat.onBeforeCompile(s);
      const put = (a, b) => { if (!s.fragmentShader.includes(a)) console.warn('3D map, the Strip\'s walls: not found in the shader: ' + a.slice(0, 40)); s.fragmentShader = s.fragmentShader.replace(a, () => b); };
      put('void main() {', PT.LVFACE + '\nvoid main() {'); put('vec3 twE = vec3(0.0);', 'vec3 twE = vec3(0.0); float twLv = 0.0;');
      put('twFace(twK, vEmissiveMapUv', 'if (twK > 6.5) lvFace(twK, vEmissiveMapUv * 8.0, m3dToW(normalize(vNormal)), normalize(m3dToW(vViewPosition)), m3dSl, m3dWorld(-vViewPosition).y, twG, diffuseColor.rgb, twE, twLv); else twFace(twK, vEmissiveMapUv');
      put('(twK > 5.5 ? vColor.rgb', '(twK > 5.5 && twK < 6.5 ? vColor.rgb'); put('vec3(twK > 0.5 ? twG * twLit', 'vec3(twK > 6.5 ? twLv : twK > 0.5 ? twG * twLit');
      if (GLO) { put('varying float vGlow;', 'varying float vGlowA;\nfloat vGlow, lvSg;'); put('void main() {', `void main() { lvSg = max(0.0, floor(0.5 - vGlowA / ${GLO.STROKE}.0)); vGlow = vGlowA + ${GLO.STROKE}.0 * lvSg;`); put('if (vGlow > 0.0) gl_FragColor.a = 1.0 - m3dGlu.y * 0.055;', GLO.LVMARK); s.vertexShader = s.vertexShader.replace('varying float vGlow;', 'varying float vGlowA;').replace('vGlow = glow;', 'vGlowA = glow;'); }   // (js/map3d/glow.js: a stroke of a name, told by its light; and what is a source here)
      if (PT.WHITEF) put('(twK < 1.5 || twK > 2.5)', '(twK < 1.5 || twK > 2.5 && twK < 6.5 || twK > 7.5 && twK < 12.5)');   // (the ceiling on white: not for glass, spray or a screen)
    }; }
    const lvRoadMark = s => { const R = M3D.glow.LVROAD, put = (k, a, b) => { if (!s[k].includes(a)) console.warn('3D map, the Strip\'s road: not found in the shader: ' + a.slice(0, 40)); s[k] = s[k].replace(a, () => b); };
      put('fragmentShader', DECK_GLSL, DECK_GLSL + R.color); put('fragmentShader', '#include <dithering_fragment>', '#include <dithering_fragment>' + R.mark); for (const k of ['vertexShader', 'fragmentShader']) put(k, ...R.side); put('vertexShader', ...R.sides); };   // (js/map3d/glow.js: a road is no lamp, and may be wet)
    // the Strip's street (its roadway, walks, palms and cars): the same two materials, in front of the painted ground by a hair in depth, as the ground is in front of the land (csMat): from a way off the ground hid the roadway
    const [lvDeck, lvWalk] = (lvMat ? [deckMat, lvMat] : []).map(m => { const c = m.clone(); c.defaultAttributeValues = m.defaultAttributeValues; c.customProgramCacheKey = m.customProgramCacheKey; c.onBeforeCompile = m.onBeforeCompile; if (land.VALLEY) { c.defines.M3D_DUST = 1; delete c.defines.M3D_LVROAD; } c.polygonOffset = true; c.polygonOffsetFactor = c.polygonOffsetUnits = -4;
      if (M3D.glow && m === deckMat) { c.customProgramCacheKey = () => 'm3d-lvdeck'; c.onBeforeCompile = s => { m.onBeforeCompile(s); lvRoadMark(s); }; } return c; });
    // where it leaves the land: the same two again, thinning out over the valley floor (aEnd, js/map3d/icons-lv2.js road), and with less and less of the far haze, whose blue is not the desert's
    if (CUT) { for (const m of [tileMat, deckMat, fwMat, fwFade, lvDeck, lvWalk]) CUT.know(m, { up: LIFT * 1.5, low: LIFT * 1.5, side: 0.5, moves: true }); for (const m of [csMat, landMat, builtMat, lvMat]) CUT.know(m, { low: 0.1 }); }   // (moves: raised with a place, from the page: setLift, rdRaise, rdLiftChunk; low as far as up, for a place that was raised when the boxes were made)
    // (their depth is left by a second copy, unseen, drawn after all that lies on the ground, the logged roads too (js/map3d/logroads.js, order 22): written by the pieces themselves it hid those, even where nothing is left of the pieces to see.
    // It is there because js/map3d/post.js, whose ink is read from the depths, else drew a dark line straight across the street where the solid pieces, which leave theirs, ended: at the start as the solid pieces do, 4 pixels' slope in front,
    // and going down with the fade to the depth of the valley floor behind them, where there is no step left to ink. Worked out at the corners: along the screen a level thing's depth runs straight. uScale: the lamps', the pixels to a thing 1 wide at a distance of 1. ?m3d-lvends=old: none, and the line)
    const lvEnds = land.VALLEY && !/[?&]m3d-lvends=old(?:&|$)/.test(location.search), LV_DEPTH = `
{ float wy = (modelMatrix * vec4(transformed, 1.0)).y, k = cameraPosition.y - wy, h = wy - LOW_Y * uTall; if (k > 1e-3) { float e = h > 0.0 ? 1.0 - smoothstep(0.55, 1.0, aEnd) : 0.0, P = projectionMatrix[3][2];
  gl_Position.z += e * P * (k / (k + h) - 1.0) + mix(4.0, 0.6 + 40.0 * h, e) * P * viewMatrix[1][1] / (uScale * mix(k, k + h, e)) * gl_Position.w; } }`.replace(/LOW_Y/g, land.LOW_V.toFixed(4));   // (uTall: how far heights are stretched, landG.scale.y; 40 h: the kerbs stay in front of the walks they lie on)
    const lvTail = lvDeck ? [lvDeck, lvWalk].map((m, i) => { const c = m.clone(); if (land.VALLEY) c.defines.M3D_DUST = 1; c.defaultAttributeValues = m.defaultAttributeValues; c.customProgramCacheKey = () => 'm3d-lvtail' + i; c.transparent = true; c.depthWrite = false; if (M3D.glow) M3D.glow.over(c); c.onBeforeCompile = s => { m.onBeforeCompile(s); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float aEnd;\nvarying float vEnd;\nvoid main() {\nvEnd = aEnd;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vEnd;\nvoid main() {').replace('#include <fog_fragment>', 'vec3 lvC = gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb = mix(mix(lvC, vec3(dot(lvC, vec3(0.3, 0.59, 0.11))) * vec3(1.10, 1.0, 0.86), 0.5), gl_FragColor.rgb, smoothstep(0.80, 1.0, vEnd)); gl_FragColor.a *= smoothstep(0.0, 0.95, vEnd);'); }; return c; }) : [];
    const lvTailZ = lvEnds ? lvTail.map((m, i) => { const c = m.clone(); c.defaultAttributeValues = m.defaultAttributeValues; c.customProgramCacheKey = () => 'm3d-lvtailz' + i; c.colorWrite = false; c.depthWrite = true; c.polygonOffset = false; c.onBeforeCompile = s => { m.onBeforeCompile(s); s.uniforms.uScale = lightMat.uniforms.uScale; s.uniforms.uTall = pkU.uPkVex;
      s.vertexShader = s.vertexShader.replace('attribute float aEnd;', 'attribute float aEnd;\nuniform float uScale, uTall;').replace('#include <project_vertex>', q => q + LV_DEPTH); s.fragmentShader = 'void main() { gl_FragColor = vec4(0.0); }'; }; return c; }) : [];
    const lvTailOf = (o, i) => { o.material = lvTail[i]; if (lvEnds) { const z = new THREE.Mesh(o.geometry, lvTailZ[i]); z.renderOrder = 23; o.add(z); } };
    const addBuilt = (b, shadow = true, parent = landG, how) => { if (LG && how !== false) LG.let(b.geometry, how || { name: 'model' }); const m = new THREE.Mesh(b.geometry, builtMat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); built.push({ mesh: m, mat: b.mat, names: b.names, shade: b.shade }); return m; };
    // night lights: soft additive points (bridge cables, beacons, the Strip) and a scatter of city lights over the places
    const LIGHT_W = 0.4;    // the widest a light's glow is drawn close in, in map units (about 57 m: its bright middle about half that, a building's width)
    // (FAR: a light of a size below 0 is one seen from afar only: none at all nearer than 1.5 km, whole from 4 km off, and a soft even glow without the hot middle of a lamp)
    const FAR = SFG ? [' varying float vFar;', ' vFar = step(rawSize(), 0.0);', ' vFade *= mix(1.0, smoothstep(10.0, 28.0, d), vFar);', 'mix(1.0, 0.0, vFar) * '] : ['', '', '', ''];
    const GLO = M3D.glow || null;   // (js/map3d/glow.js: the glow of the night's lamps; null: none, no line of a shader changed)
    const lightMat = new THREE.ShaderMaterial({
      // (a glow as big as its light from afar, up to a pixel size; close in never wider than about a building, LIGHT_W, whatever its size; and tested a little
      // in front of where it hangs, so the cable or the beam it sits on does not hide it: the Bay Bridge's lights close in)
      uniforms: { uScale: { value: 1 }, uMin: { value: 1 }, uGain: { value: 1 }, uWorld: { value: LIGHT_W }, uMid: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size;' + (GLO ? ' varying float vDisc; uniform vec4 m3dFv; uniform vec4 m3dGlu; ' + GLO.LAMP.attr : '') + (SFG ? '\nfloat rawSize() { return size; }\n#define size abs(rawSize())\n' : '') + ' attribute vec3 tint; varying vec3 vTint; varying float vFade;' + FAR[0] + ' uniform float uScale; uniform float uMin; uniform float uWorld; uniform float uMid;\nvoid main(){' + FAR[1] + ' vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz); mv.xyz *= 1.0 - min(0.35 * min(size, uWorld), 0.25 * d) / max(d, 0.001); gl_Position = projectionMatrix * mv; float z = max(0.001, -mv.z), px = size * uScale / z; vFade = clamp(px / uMin, 0.12, 1.0) * mix(1.0,.81,smoothstep(5.,15.,px/uMin)) * mix(1.,1.39,smoothstep(.33,.74,size)); px *= 1.0 + 0.4 * uMid; gl_PointSize = clamp(px, uMin * (1.0 + 0.4 * uMid), max(uMin * (16.0 + 6.0 * size), uWorld * uScale / z))' + (GLO ? ' * ' + GLO.LAMP.size : '') + ';' + FAR[2] + (GLO ? GLO.LAMP.row : '') + ' }',
      fragmentShader: 'varying vec3 vTint; varying float vFade;' + (GLO ? ' varying float vDisc; varying float vMark; varying float vCar;\n#ifdef M3D_CAR\nvarying float vLow;\n#endif\n uniform vec4 m3dFv; uniform vec4 m3dGlu;' : '') + FAR[0] + ' uniform float uGain;\nvoid main(){ float r = length(gl_PointCoord - 0.5) * 2.0;' + (GLO ? GLO.LAMP.round : '') + ' float halo = 1.0 - smoothstep(0.0, 1.0, r); float hot = 1.0 - smoothstep(0.0, .355,r); float a = .275 * halo * halo + ' + FAR[3] + '.87 * hot * hot; gl_FragColor = vec4(vTint * a * vFade * uGain, 1.0);' + (GLO ? '\n' + GLO.LAMP.light(FAR[3]) : '') + ' }',
    });
    if (GLO) { lightMat.uniforms.m3dFv = { value: M3D.far.F }; lightMat.uniforms.m3dGlu = { value: GLO.U }; GLO.lamp(lightMat); lightMat.defaultAttributeValues = Object.assign({}, lightMat.defaultAttributeValues, { aRow: GLO.LAMP.none }); }
    else if (M3D.post && M3D.post.clear) M3D.post.clear(lightMat);   // (what is behind a light is still water)
    const carMat = GLO ? lightMat.clone() : lightMat; if (GLO) { carMat.uniforms = lightMat.uniforms; carMat.defines = { M3D_CAR: 1 }; carMat.defaultAttributeValues = lightMat.defaultAttributeValues; }   // (the same for a set with the lamps of the Strip's cars in it: js/map3d/glow.js LAMP.round; at night under a lens, a filter or the quiz those too are drawn by lightMat, or their colours came out rounded another way)
    const lightSets = [], beamMat = new THREE.MeshBasicMaterial({ color: 0xbcd0ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); // (the Luxor's beam: made once, so the warm-up can compile it before the first night in Las Vegas)
    function pointsOf(list, parent) {
      if (list) list = list.filter(l => isFinite(l.x + l.y + l.z));   // (a light at a point not a number is left out: the Antioch bridge's last deck lights, where js/map3d/models.js reads its deck a hair past the end, made the bounds NaN)
      if (!list || !list.length) return null; const g = new THREE.BufferGeometry(), Pp = new Float32Array(list.length * 3), S = new Float32Array(list.length), Tt = new Float32Array(list.length * 3);
      list.forEach((l, i) => { Pp[i * 3] = l.x; Pp[i * 3 + 1] = l.y; Pp[i * 3 + 2] = l.z; S[i] = l.size * 0.34; const c = col(LIGHTS[l.kind] || l.kind); Tt[i * 3] = c[0]; Tt[i * 3 + 1] = c[1]; Tt[i * 3 + 2] = c[2]; });
      g.setAttribute('position', new THREE.BufferAttribute(Pp, 3)); g.setAttribute('size', new THREE.BufferAttribute(S, 1)); g.setAttribute('tint', new THREE.BufferAttribute(Tt, 3)); g.computeBoundingSphere(); if (GLO && list.some(l => l.row || l.car)) g.setAttribute('aRow', new THREE.BufferAttribute(Float32Array.from(list.flatMap(l => l.row ? [l.row[0], l.row[1], 1 + 0.1 * l.row[2]] : l.car ? [l.car[0], l.car[1], 2 + l.car[2]] : [0, 0, 0])), 3));
      const pts = new THREE.Points(g, list.some(l => l.car) ? carMat : lightMat); pts.car = pts.material !== lightMat; pts.visible = !!(LK && LK.lights); pts.renderOrder = 5; (parent || landG).add(pts); lightSets.push(pts); return pts;
    }
    const ground = (x, z) => { const i = hoodAt(x, z); return i >= 0 ? hAt(i, x, z) : land.lowAt(x); };
    // How large a landmark is drawn (?m3d-scale). A model is built at its real size times its own enlargement (ex: js/map3d/models.js,
    // icons-*.js), so that it reads from afar. From the city-wide view (the camera LM_D[1] off or further) it is drawn so, and grows a little
    // more with the zoom as before (lmScale); coming in, it eases to its true size by LM_D[0]: tk takes the model as built to its real plan
    // and tv its heights to the real buildings' scale (RB_V times the real heights: js/map3d/land.js HX, ?m3d-tall), so close in everything stands to one
    // scale (M3D.lmTrue from icons-sf.js and icons-away.js: tk, or [tk, tv] where the model is not its real size times ex; else tk = 1 / ex,
    // tv = tk * RB_V). ?m3d-scale=big: as from afar at every distance (the rule before)
    const LM_D = [50, 210], RB_V = M3D.hx(), LM_MIN = 44, LM_NEAR = 5, LM_AMID = 2;   // LM_AMID: a landmark with a real building of RB.TALL_M or more (the tall ones that stand from the city-wide view) within this many map units is at its true size, in proportion with them, from LM_D[1] in (a place's own view), easing from as built at TALL_D[0] (where they have all risen): from the city-wide view between the two, so the skyline's landmarks still read (lmT)
      // LM_MIN: close in, the least size on screen of a landmark's largest side, in pixels (eased in as it comes to true size), for the landmarks within LM_NEAR map units (about 700 m) of the view's middle (eased out by twice that)   // (the city-wide view stands about 440 off on a phone, 220 on a desktop; the fabric is all up from about 160)
    // (MATED: the Sentinel Building is never held larger than life close in, so the real building on its south wall stands beside it at every zoom the houses stand at. It is drawn, and named, as far off as if it were held (as: how much larger it would be). ?m3d-sffix3=old: held to LM_MIN, that neighbour gone into the ground meanwhile)
    const FIX3 = !/[?&]m3d-sffix3=old(?:&|$)/.test(location.search), MATED = FIX3 && !!(RB && RB.EDGE) && SCALE !== 'big';
    const lmFeet = ic => (M3D.lmFeet || {})[ic.id];   // (M3D.lmFeet, icons-squares.js: a square of the city, whose model is its ground: what stands on it says itself where nobody can stand, and it clears nothing round it)
    const lmTrue = ic => { let t = (M3D.lmTrue || {})[ic.id]; if (!(t > 0) && !Array.isArray(t)) { const e = (M3D.extra || []).find(x => x && x.id === ic.id); t = e && e.ex > 0 ? 1 / e.ex : 1; } return Array.isArray(t) ? t : [t, t * RB_V]; };
    const lmClear = (ic, k) => SCALE === 'big' || (ic.hood >= 0 && REGS[HOODS[ic.hood].region] && REGS[HOODS[ic.hood].region].away) ? k : k * (ic.tk + (1 - ic.tk) * 0.15);   // how far round a model what else is built keeps clear (its plan grown by k): close in, its true plan and a little more; on the Strip its plan as built (a resort's model stands for the whole resort, whose wings and garages the real outlines would draw again)
    const pkClear = ic => ic.flat ? ic.r * 0.95 : ic.r * lmClear(ic, 1.12) + 0.03;   // (as far as the parks' trees keep off it, from its point)

    // a landmark's plan at its true size, of what stands higher than a man on it (its lawns and paving do not count): the houses' rows come right up to it, as in life
    // (M3D.lmRows, icons-sf.js: a model turned to its street or its park, whose square plan would reach over buildings that are not it: rectangles in metres from its point, as M3D.lmPlan has for the real outlines)
    const lmFoot = ic => { const P = arNow(ic).attributes.position, low = 0.02 / (ic.tv || ic.tk); let a = 0, b = 0, c = 0, d = 0, any = false; for (let i = 0; i < P.count; i++) if (P.getY(i) > low) { const x = P.getX(i), z = P.getZ(i); if (!any) { any = true; a = c = x; b = d = z; } else { if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; } } return [a, b, c, d]; }, lmPlan = ic => { const k = ic.tk * 1.04, [a, b, c, d] = ic.fact && ic.fact.foot ? ic.fact.foot.map(Math.fround) : lmFoot(ic); return [ic.x + a * k, ic.z + b * k, ic.x + c * k, ic.z + d * k]; };   // (lmFoot: in its own units, from its point; for a model still to be made js/map3d/lmfacts.js has it)
    const lmPlans = new Map(), lmPlanOf = ic => { let b = lmPlans.get(ic); if (!b) lmPlans.set(ic, b = lmPlan(ic)); return b; };   // (measured once, when the houses are planned)
    // lmOver: whether a box (its middle, the cosine and the sine of its turn, depth and width) comes within some 1.5 m of a landmark's model itself, what of it stands over half a metre, where lmPlan is the square round all of it: a triangle at a time, asked only of the few houses such a square keeps out (js/map3d/fabric.js open)
    let lmAll = null; const lmOver = (x, z, c, s, dp, w) => { const A = dp / 2 + 0.01, B = w / 2 + 0.01, R = Math.hypot(A, B), u = [0, 0, 0], v = [0, 0, 0], tri = (a, b, d, e, f, g) => { a -= x; d -= x; f -= x; b -= z; e -= z; g -= z; if ((a > R && d > R && f > R) || (a < -R && d < -R && f < -R) || (b > R && e > R && g > R) || (b < -R && e < -R && g < -R)) return false;
        u[0] = a * c - b * s; v[0] = a * s + b * c; u[1] = d * c - e * s; v[1] = d * s + e * c; u[2] = f * c - g * s; v[2] = f * s + g * c; if (Math.min(u[0], u[1], u[2]) > A || Math.max(u[0], u[1], u[2]) < -A || Math.min(v[0], v[1], v[2]) > B || Math.max(v[0], v[1], v[2]) < -B) return false;
        for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, l = (k + 2) % 3, nx = v[j] - v[k], nz = u[k] - u[j], m = nx * u[k] + nz * v[k], o = nx * u[l] + nz * v[l] - m, e = Math.abs(nx) * A + Math.abs(nz) * B; if (Math.min(m, m + o) > e || Math.max(m, m + o) < -e) return false; } return true; }, box = q => tri(q[0], q[1], q[2], q[1], q[2], q[3]) || tri(q[0], q[1], q[2], q[3], q[0], q[3]);
      if (!lmAll) { lmAll = Object.values(M3D.lmBare || {}).flatMap(q => q.boxes.map(b => [b, null])); for (const ic of icons) if (ic.hood >= 0 && HOODS[ic.hood].region === 'sf' && !(M3D.lmOpen || {})[ic.id] && !lmFeet(ic)) { const rows = (M3D.lmRows || {})[ic.id]; if (rows) for (const q of rows) lmAll.push([q.map((v, k) => (k % 2 ? ic.z : ic.x) + v / land.UNIT_M), null]); else lmAll.push([lmPlanOf(ic), ic]); } }
      for (const [b, ic] of lmAll) { if (x + R < b[0] || x - R > b[2] || z + R < b[1] || z - R > b[3]) continue; if (!ic) { if (box(b)) return true; continue; } const g = arNow(ic), a = g.attributes.position.array, ix = g.index && g.index.array, m = ix ? ix.length : a.length / 3, k = ic.tk, low = 0.0035 / ic.tv;
        for (let q = 0; q < m; q += 3) { const i = (ix ? ix[q] : q) * 3, j = (ix ? ix[q + 1] : q + 1) * 3, l = (ix ? ix[q + 2] : q + 2) * 3; if (Math.max(a[i + 1], a[j + 1], a[l + 1]) > low && tri(ic.x + a[i] * k, ic.z + a[i + 2] * k, ic.x + a[j] * k, ic.z + a[j + 2] * k, ic.x + a[l] * k, ic.z + a[l + 2] * k)) return true; } } return false; };

    // The scene is built after the constructor has returned, in steps with a breath between them, so the app's first paint does not
    // wait for the map; until the first 3D frame the stage shows its water colour. The camera, the fits and the hit tests need none of it.
    function build() {
      const steps = [
        () => { // the blocks
          const t0 = now(), ol = land.blocks(); let tb = null; stat.blocks = ol.from; blockRings = ol.blocks;
          if (RL) try { tb = RL.buildTiles(ol); } catch (e) { flatLand(e); }                                   // the relief fails as it is made: the plateaus
          if (!tb) tb = land.buildTiles(ol); tiles = tb.tiles; tileS = tb.mesh; tileSplit = tb.split || 0; heights();
          tiles.forEach(t => { if (!t.rim) t.rim = t.edge.map(r => r.map(q => [q[0], t.H, q[1]])); });
          tileMesh = meshOf(tileS, tileMat, PARKS); letGo(tileMesh.geometry, { name: 'blocks', only: ['normal'] }); tileMesh.castShadow = tileMesh.receiveShadow = true; landG.add(tileMesh);
          tilePos = tileMesh.geometry.attributes.position; tileCol = tileMesh.geometry.attributes.color; baseY = new Float32Array(tileS.n); for (let i = 0; i < tileS.n; i++) baseY[i] = tileS.pos[i * 3 + 1];
          tileMesh.geometry.boundingBox.max.y += LIFT; tileMesh.geometry.boundingSphere.radius += LIFT;
          // a hairline in the paper's colour round the top of every block (the flat map's line between places), from the region
          // scale inwards: it keeps the tops apart where the rounded edge is too fine to see
          { const segs = [], hs = [];
            tiles.filter(t => !t.far).concat(tiles.filter(t => t.far)).forEach(t => { if (t.far && !rimSplit) rimSplit = segs.length / 4 * 6; t.r0 = segs.length; rimSegs(t.rim, segs, hs); t.r1 = segs.length; }); // (in the order of the blocks' mesh: the places with a far mesh last)
            rim = new THREE.Mesh(ribbon(segs, 0.006, 1, hs), lineMat(P.paper, .5)); letGo(rim.geometry, { name: 'rims', only: ['aOff', 'index'], wait: () => !COAST || csOff || !!(cs && cs.k >= 9) }); rim.renderOrder = 1; if (CUT) CUT.know(rim.material, { up: LIFT * 1.5, low: LIFT * 1.5, side: () => lineW.value * 4, moves: true }); rim.frustumCulled = false; rimPos = rim.geometry.attributes.position; rimBase = new Float32Array(rimPos.count); for (let k = 0; k < rimPos.count; k++) rimBase[k] = rimPos.array[k * 3 + 1]; secG.add(rim); }
          stat.build.blocks = now() - t0;
        },
        () => { // the bridges, the landmarks, the flag and the bookmark
          const t0 = now(); const off = !(ROADS && M3D.roads && M3D.roads.make); bridges = MD.bridges(ground, off); bridges.off = off; bridges.onSwap = () => { if (moving) lmShade = true; else shadowDirty = needs = true; }; bridges.mesh = addBuilt(bridges);   // (without the roads, the seven bridges where they stood before them; the roads failing later puts them back there: bridgesBack)
          M3D.relieved = !!RL;   // (whether the ground is the relief's, out of which a pit can be taken: js/map3d/icons-squares.js)
          M3D.groundAt = ground;   // (the ground as it is drawn, for a model that lies on it: Lombard Street, icons-sf.js)
          icons = MD.icons(ground, (x, z, x0, z0) => { const i = hoodAt(x0, z0); return i >= 0 && inPolys(tiles[i].tops, x, z) ? hAt(i, x, z) : null; }, arKnown()); icons.forEach(ic => { ic.late = !!ic.fact || (!!M3D.lvLate && M3D.lvLate.parts.some(p => p.id === ic.id)); ic.mesh = addBuilt(ic, true, landG, !ic.late && lmHow(ic, ic.geometry)); if (lvMat && ic.x > 2500) ic.mesh.material = lvMat; ic.hood = hoodAt(ic.x, ic.z); ic.lm = LM_ID[ic.id]; [ic.tk, ic.tv] = lmTrue(ic); const at = SCALE === 'true' && (M3D.lmAt || {})[ic.id]; if (at) { const p = proj(at); ic.x = p[0]; ic.z = p[1]; ic.y = ground(ic.x, ic.z); ic.hood = hoodAt(ic.x, ic.z); } ic.mesh.position.set(ic.x, ic.y, ic.z); if (ic.fact && ic.fact.amid != null) ic.amid = !!ic.fact.amid; }); arPlan(); camTall = icons.filter(ic => !ic.flat && ic.h * ic.tv > 1);   // (M3D.lmAt: a model whose true size would leave the real place it stands for stands on that place: icons-sf.js)
          for (const q of M3D.pits || []) if (!icons.some(ic => ic.id === q.id && ic.late)) lmPit(q.id);   // (the ground a model has laid its own floor in place of, js/map3d/relief.js pits: one that could not be built has taken its pit off the list, and its ground stays)
          const inst = model => { const m = new THREE.InstancedMesh(model.geometry, markMat, HOODS.length); m.count = 0; m.castShadow = true; m.frustumCulled = false; landG.add(m); built.push({ mesh: m, mat: model.mat, names: model.names, shade: model.shade }); return m; };
          flags = inst(MD.flag()); books = inst(MD.bookmark()); stat.build.models = now() - t0;
        },
        () => { // the quiet land, the far land, the inland water, the sea
          const t0 = now(); landS = land.buildLand(); landMesh = meshOf(landS, landMat); landMesh.receiveShadow = true; landG.add(landMesh);
          const ex = land.extent(landS), [x0, z0, x1, z1] = ex.farLand;
          { // far land: the Central Valley east of the counties and the desert around the Strip, one flat sheet; and (the tilted view sees past the flat map's canvas) the land north, north-east and south of the counties, roughed in
            const g = new THREE.BufferGeometry(), yb = land.LAND_TOP - land.FAR_DROP, yv = land.VALLEY ? 0.015 : land.LAND_V - 0.03, xa = 2000, xb = 2400, Pp = [], N = [], I = [];   // (the desert round the Strip keeps its height; between it and the bay the sheet slopes. Under the valley's own floor, land.VALLEY, it lies lower, clear of the lakes' water too)
            const sheets = farPolys = [[[x0, z0], [x0, z1], [x1 + 3000, z1], [x1 + 3000, z0]], [[-262, -4000], [-262, 75], [x0 + 5, 75], [x0 + 5, -4000]], [[780, 75], [780, 440], [x0 + 5, 440], [x0 + 5, 75]],
              [[486, 1373], [560, 1426], [640, 1470], [690, 1482], [750, 1481], [800, 1540], [815, 1600], [790, 1680], [760, 1720], [800, 1800], [900, 2100], [x0 + 5, 2500], [x0 + 5, 1373]]];
            const drawn = !land.WATER ? sheets : [[x0, xa], [xa, xb], [xb, x1 + 3000]].map(([a, b]) => [[a, z0], [a, z1], [b, z1], [b, z0]]).concat(sheets.slice(1));
            for (const poly of drawn) { const k = Pp.length / 3, f = land.tri2(poly, []); for (const p of poly) { Pp.push(p[0], p[0] > xb - 1 ? yv : yb, p[1]); N.push(0, 1, 0); }
              for (const t of f) { const a = poly[t[0]], b2 = poly[t[1]], c = poly[t[2]], cr = (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]); if (cr > 0) I.push(k + t[0], k + t[2], k + t[1]); else I.push(k + t[0], k + t[1], k + t[2]); } }
            g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Pp), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setIndex(I);
            const m = new THREE.Mesh(g, farMat); m.receiveShadow = true; landG.add(m); }
          { const Wt = land.buildInland((x, y, i) => { const j = hoodAt(x, y); return j >= 0 && j !== i; }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Wt.pos), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(Wt.idx), 1)); g.computeVertexNormals(); const m = new THREE.Mesh(g, inlandMat); m.receiveShadow = true; landG.add(m); inlandMesh = m; }
          // the sea: one sheet, textured over the map with a soft depth gradient along every shore
          wbox = [ex.bounds[0] - 70, ex.bounds[1] - 70, ex.bounds[2] + 70, ex.bounds[3] + 70]; wsc = Math.min(1.4, 2048 / (wbox[3] - wbox[1]));
          wcv = document.createElement('canvas'); wcv.width = Math.round((wbox[2] - wbox[0]) * wsc); wcv.height = Math.round((wbox[3] - wbox[1]) * wsc); wcv.shore = ex.shore;
          waterTex = new THREE.CanvasTexture(wcv); waterTex.colorSpace = THREE.SRGBColorSpace; waterTex.anisotropy = 4; waterTex.wrapS = waterTex.wrapT = THREE.ClampToEdgeWrapping; waterMat.map = waterTex;
          { const S = 16000, cx = 500, cz = 750, g = new THREE.BufferGeometry(), Pp = [cx - S, 0, cz - S, cx - S, 0, cz + S, cx + S, 0, cz + S, cx + S, 0, cz - S], uv = [];
            for (let i = 0; i < 4; i++) uv.push((Pp[i * 3] - wbox[0]) / (wbox[2] - wbox[0]), 1 - (Pp[i * 3 + 2] - wbox[1]) / (wbox[3] - wbox[1]));
            g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Pp), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
            const sea = new THREE.Mesh(g, waterMat); sea.receiveShadow = true; scene.add(sea); seaMesh = sea; } // the blocks, the bridges and the towers throw their shadows on it too, close in
          stat.build.land = now() - t0;
        },
        () => { const t0 = now(); applyLook(); try { const q = SW.q >= 0 ? SW.q : PH ? 0 : Math.round(+sessionStorage.getItem('sbs-map3d-q2')); if (q > 0) setQuality(q); } catch (e) {} stat.build.look = now() - t0; ready = true; needs = true; poke(); kick(); }, // (PH: every load starts at the top level and the governor finds what the device can draw. Before, the step it had settled on earlier in this tab was read back, wrong steps too)
        () => { if (PARKS) parksLoad(); if (COAST) csLoad(); },   // after the first frame: the parks' two files asked for (they arrive while the steps below run), and the coast's
        () => { const t0 = now(); if (ROADS && M3D.roads && M3D.roads.make) rdLoad(); stat.build.roads = now() - t0; }, // after the first frame, an extra: the roads (js/map3d/roads.js; ?m3d-roads=off, a file missing, or a failure as they are made: none). Their list is asked for here; the buildings, which keep clear of them, wait for their plan (rd.busy)
        () => { // after the first frame: the real buildings' outlines (js/map3d/real.js, from js/map3d/buildings.js), unpacked and sorted by chunk; their shapes are made as the camera comes near. Without them (the file missing or cut short, ?m3d-real=off) the town is the made-up one it was
          const t0 = now(); if (RB && !/[?&]m3d-real=off(?:&|$)/.test(location.search)) try {
            const boxes = rb.boxes = icons.map(ic => { if ((M3D.lmOpen || {})[ic.id]) return ((M3D.lmTown || {})[ic.id] || {}).roof ? [1e9, 1e9, 1e9, 1e9] : [ic.x, ic.z, ic.x, ic.z]; const q = (M3D.lvBox || {})[ic.id], b = q ? { min: { x: q[0], z: q[1] }, max: { x: q[2], z: q[3] } } : ic.geometry.boundingBox, k = lmClear(ic, 1.12); return [ic.x + b.min.x * k, ic.z + b.min.z * k, ic.x + b.max.x * k, ic.z + b.max.z * k]; }); // a landmark's plan, a little grown: no real outline stands in it but a named building's (LMKEEP); M3D.lmOpen, icons-sf.js: a street, whose houses are the real ones: it clears nothing (nor, where its point is on the very building it lies on, that one: M3D.lmTown roof); M3D.lvBox, icons-lv2.js: a plan of its own
            const away = icons.filter(ic => ic.x > 2500);   // (the Strip's)
            rb.gen = (rb.make = () => RB.make(M3D.buildingData, { inTop: (x, z) => { const i = hoodAt(x, z); if (i >= 0 && inPolys(tiles[i].tops, x, z)) return i; const u = csUp(x, z); return u >= 0 ? u : csLand(x, z, i) ? HOODS.length : -1; }, inTopOf: (i, x, z) => i < HOODS.length ? inPolys(tiles[i].tops, x, z) || csUp(x, z) === i : csLand(x, z, hoodAt(x, z)), clear: b => away.every(ic => { if (ic.ar && !ic.ar.o) { const B = ic.geometry.boundingBox; if (ic.x + B.max.x * ic.tk < b.x0 || ic.x + B.min.x * ic.tk > b.x1 || ic.z + B.max.z * ic.tk < b.z0 || ic.z + B.min.z * ic.tk > b.z1) return true; return RB.clear(Object.assign(Object.create(ic), { geometry: arNow(ic) }), b); } return RB.clear(ic, b); }), nearTop: (i, x, z, d) => i < HOODS.length && nearPolys(tiles[i].tops, x, z, d), by: (x, z, d) => { let m = -1; HOODS.forEach((q, j) => { const b = BB[j]; if (x > b[0] - d && x < b[2] + d && z > b[1] - d && z < b[3] + d) { const e = polysOff(tiles[j].tops, x, z); if (e < d) { d = e; m = j; } } }); return m; },
              at: (x, z) => { const i = hoodAt(x, z); if (i >= 0 && inPolys(tiles[i].tops, x, z)) return i; const u = csUp(x, z); return u >= 0 ? u : i >= 0 ? -2 - i : -1; }, shown: () => !!(cs && cs.shown), low: csDry, inland: (x, z, r) => { if (cs && cs.shown) return true; if (hoodAt(x, z) < 0) return false; let n = 0; for (let k = 0; k < 16 && n < 2; k++) if (hoodAt(x + r * Math.cos(k * Math.PI / 8), z + r * Math.sin(k * Math.PI / 8)) < 0) n++; return n < 2; },   // (inland: with no coast on screen, only well inside the places' own outlines; one point of the ring may fall in a seam between two of them)
              lift: liftOf, hAt: (i, x, z) => i < HOODS.length ? hAt(i, x, z) : RB.EDGES && land.VALLEY && x > land.VEGAS_X ? land.LOW_V : csY(x, z), valley: (x, z) => land.VALLEY && x > land.VEGAS_X, drawn, boxes, named: LMKEEP && ((x, z) => (hoodAt(x, z) >= 0 && !csWet(x, z, 0)) || csDry(x, z)),   // (a real building on a place's built-up waterfront: that place's, rising with it as its ground does; on other real land beyond every block, a pier's shed: on that low land or deck, under the texel after the places': the land's colour, never lifted; csPaint)
              get look() { return LOOK.v; }, road: (x, z, r) => rdNear(x, z, r) || (r > 0 && csWet(x, z, 0)), ways: rdWays, pier: csPier, pierPlace: HOODS.length }))(); rb.gl = realGl(fabU, LOOK.v); if (pk) { pk.chunks.clear(); pk.key = ''; }   // (trees made before: again, clear of them)
            for (const id in M3D.lmPlan || {}) { const j = icons.findIndex(ic => ic.id === id), ic = icons[j]; if (ic) M3D.lmPlan[id].forEach((q, i) => { const r = q.map((v, k) => (k % 2 ? ic.z : ic.x) + v / land.UNIT_M); if (i) boxes.push(r); else boxes[j] = r; }); }   // (M3D.lmPlan, icons-sf.js: a model that stands on its own real outlines, turned to the streets, clears just those: rectangles in metres from its point, in place of its square plan; asked of when a building is first settled, later than this)
            rb.tallU = Object.assign({}, fabU, { uGrow: { value: 0 }, uFocus: { value: new THREE.Vector4(0, 0, 1e6, 2e6) } }); rb.tallGl = realGl(rb.tallU, LOOK.v); // the tall ones: their own rise (from the city-wide view), everywhere in sight
            if (LOOK.v !== '0') { rb.plain = realGl(fabU, '0'); rb.plainTall = realGl(rb.tallU, '0'); }   // (the plain ones, should the look's shaders fail here: lookGiveUp; warmed by warmUp)
            // its two shaders are made now, one a frame, on a building nobody sees (as the fabric's below): not in the first flight in
            const slot = rb.slots.pop(), d = rb.gl.mesh({ ix: 0, iz: 0, n: 3, ...RB.pack([cur.cx, 0, cur.cz, cur.cx + 0.01, 0, cur.cz, cur.cx, 0.01, cur.cz], [0, 1, 0, 0, 1, 0, 0, 1, 0], new Float32Array(12), new Float32Array(12), 3), idx: new Uint16Array([0, 1, 2]), y0: 0, y1: 0.01 }, slot);
            placeData[(TW + slot) * 4] = 0; d.frustumCulled = false; d.castShadow = false;
            const seq = [() => landG.add(d), () => { d.castShadow = true; shadowDirty = true; }, () => { landG.remove(d); d.geometry.dispose(); rb.slots.push(slot); }];
            let q = 0; const go = () => { if (dead) return; if (held || (!SW.warmOff && (ptrs.size || fly))) return void setTimeout(go, 120); const t1 = now(); seq[q++](); needs = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = now(); frame(lastT, true); stat.build['realWarm' + q] = now() - t1; if (q < seq.length) setTimeout(go, 120); }; setTimeout(go, 120);
          } catch (e) { rb.gen = rb.gl = null; RB.whole = {}; console.warn('3D map, the real buildings left out: ' + (e && e.message || e)); }
          rbWait = false; stat.build.real = now() - t0;
        },
        ...(ar.on && M3D.lvPlans ? [() => { if (M3D.lvPlans(now() + 12)) k--; }] : []),   // (the Strip's outlines as its street takes them, a piece at a time, which its resorts had asked for when they were all made first; this step again until all are there)
        () => { // the skylines and the Strip's resorts (by place, so each rises with its block), then the night's lights
          const t0 = now(), strip = {}; HOODS.forEach(h => { if (REGS[h.region] && REGS[h.region].away && SUBD[h.name]) strip[h.name] = SUBD[h.name]; });
          const made = MD.city((x, z) => { const i = hoodAt(x, z); return i >= 0 ? HOODS[i].name : null; }, ground, strip, icons, !!rb.gen); cityFoot = made.foot || []; cityStrip = made.strip || []; cityWalks = (made.walks || []).map(w => [HOODS.findIndex(h => h.name === w[0]), ...w.slice(1)]);
          lvRing();
          if (land.VALLEY && !lvFloor) { let g2 = null, m2 = null; try { g2 = M3D.lvFloor([].concat(...blockRings.filter((b, i) => HOODS[i].cx > land.VEGAS_X).map(b => b.map(r => r[0])))); m2 = pkGOff ? null : lvFloorMat(g2.userData); } catch (e) { console.warn('3D map, the city on the valley\'s floor left out, plain ground instead: ' + (e && e.message || e)); }
            if (!g2) { g2 = new THREE.CircleGeometry(300, 64); g2.rotateX(-Math.PI / 2); g2.translate(4896, 0.03, 2128); }   // (a plain disc with no holes for the Strip's places: a little under them, so that it covers none of their lakes)
            if (m2 && TN) TN.hole(m2); lvFloor = new THREE.Mesh(g2, m2 || lvPlainMat()); lvFloor.plain = !m2; if (!m2) lvNoPaint(); lvFloor.receiveShadow = true; lvFloor.visible = false; landG.add(lvFloor); letGo(g2, { name: 'valley floor' }); }
          cityParts = made.map(part => { part.mesh = addBuilt(part, !part.noShadow, landG, { name: 'resort', weld: part }); if (lvDeck && part.geometry.attributes.aEnd && (part.geometry.attributes.aLane || part.land)) lvTailOf(part.mesh, part.geometry.attributes.aLane ? 0 : 1); else if (part.geometry.attributes.aLane) part.mesh.material = lvDeck || deckMat; else if (lvMat && part.land) part.mesh.material = lvWalk; part.hood = IDX[part.place] != null ? IDX[part.place] : -1; part.pts = dark ? pointsOf(part.lights, part.mesh) : null; if (dark) lvPools(part); return part; });
          paintBuilt(); if (dark) buildNight(); stat.build.city = now() - t0; shadowDirty = true; needs = true; kick();
        },
        // From here on, extras: a step of them that fails says so in the console and is left out; the map stays (extra, below)
        extra('air', () => { // the air (js/map3d/air.js): the water's ripples, the wash round the blocks
          noise = AIR.noiseTex(THREE); waterU.uNoise.value = noise; const rings = []; (blockRings || []).forEach(pieces => pieces.forEach(rs => rs.forEach(r => rings.push(r)))); wash = AIR.wash(THREE, rings); letGo(wash.mesh.geometry, { name: 'wash' }); scene.add(wash.mesh); applyAir();
        }),
        extra('fog', () => { fogBank = buildFog(false); applyAir(); }),
        extra('life', () => { buildLife(); paintBuilt(); applyAir(); }),
        () => { // the relief's full meshes (js/map3d/relief.js): the places the fine grid covers, a place at a time, then one mesh of them all, drawn instead of their far ones when the map is close (setFine)
          if (!RL || !RL.fineList.length) return; const S2 = land.sink(), list = RL.fineList.slice(), t0 = now(); let q = 0, u = 0, spent = 0; fineBusy = true;
          const go = () => {
            if (dead) return; if (held) return void setTimeout(go, 250); const t1 = now(); worked();
            try {
              if (!RL) throw new Error('no relief'); while (q < list.length && now() - t1 < (moving ? 3 : 7)) { const i = list[q++]; tiles[i].fine = RL.buildFine(S2, i, blockRings); }
              while (roads && q === list.length && u < q && now() - t1 < (moving ? 3 : 7)) { if (lipUp(S2, list[u], roads.near) >= 0) u++; } spent += now() - t1; if (q < list.length || (roads && u < q)) return void setTimeout(go, moving ? 24 : 8);
              fineS = S2; fineMesh = meshOf(S2, tileMat, PARKS); fineMesh.castShadow = fineMesh.receiveShadow = true; fineMesh.visible = false; fineMesh.geometry.boundingBox.max.y += LIFT; fineMesh.geometry.boundingSphere.radius += LIFT; landG.add(fineMesh);
              finePos = fineMesh.geometry.attributes.position; fineCol = fineMesh.geometry.attributes.color; fineBaseY = new Float32Array(S2.n); for (let i = 0; i < S2.n; i++) fineBaseY[i] = S2.pos[i * 3 + 1];
              if (lanes) { lanes.bind(fineMesh,fab.gen,HOODS,tiles); csBlocks(); }
              const segs = [], hs = []; list.forEach(i => { const f = tiles[i].fine; f.r0 = segs.length; rimSegs(f.rim, segs, hs, M3D.twin); f.r1 = segs.length; }); const seam = segs.length / 4 * 6; if (M3D.twin) list.forEach(i => { const f = tiles[i].fine; f.s0 = segs.length; rimSegs(f.rim, segs, hs, M3D.twin, true); f.s1 = segs.length; });   // (seam: the hairline along the roads round Twin Peaks, last in the ribbon: drawn only while a lens, a filter or the quiz tells the places apart, or no road is drawn there)
              rimF = new THREE.Mesh(ribbon(segs, 0.006, 1, hs), rim.material); letGo(rimF.geometry, { name: 'rims', only: ['aOff', 'index'], wait: () => !COAST || csOff || !!(cs && cs.k >= 9) }); rimF.renderOrder = 1; rimF.frustumCulled = false; rimF.visible = false; if (M3D.twin) rimF.seam = seam; rimFBase = new Float32Array(rimF.geometry.attributes.position.count); for (let k = 0; k < rimFBase.length; k++) rimFBase[k] = rimF.geometry.attributes.position.array[k * 3 + 1]; secG.add(rimF); if (!SW.warmOff) upQ.push(fineMesh, rimF); // (their buffers sent at the next frame at rest, not when they first show: upOne)
              heights(); list.forEach(i => { tiles[i].H = HT[i]; if (liftV[i]) setLift(i, liftV[i]); }); paintAll = true;
              if (M3D.twin && lanes && lanes.marks) lanes.whenMarks(() => { for (const e of rd.far) rdGive(e.f); });   // (the ribbons round Twin Peaks, made before the ground they give way to)
            } catch (e) { console.warn('3D map, the close relief left out: ' + (e && e.stack || e)); fineMesh = null; noTwin(icons);
              // the far meshes stay what is drawn: from here on taps, spots, lines, names and what stands on those places read their ground
              if (RL && RL.coarse) { RL.coarse(); heights(); list.forEach(i => { tiles[i].fine = null; tiles[i].H = HT[i]; }); for (const m of secMeshes.values()) m.dirty = true; selKey = ''; paintAll = true; } }
            fineBusy = false; seatOff(); if (seatLate) { seatLate = false; seatAgain(); }   // (what was stood on a place before its close ground was there: again, on that)
            stat.build.fine = Math.round(spent); stat.build.fineDone = Math.round(now() - t0); needs = true; kick();
          };
          go();
        },
        () => { // the city fabric (js/map3d/fabric.js): only its plan; its chunks are made as the camera comes near
          const t0 = now(); try { if (FB && FB.gl) {
            fab.make = () => { const avoid = []; fab.rowsOn = LOOK.v === 'a' && FB.HOUSE; for (const ic of icons) if ((M3D.lmBare || {})[ic.id]) avoid.push(...M3D.lmBare[ic.id].tops); else if (!ic.gone && !lmFeet(ic)) avoid.push([ic.x, ic.z, ic.flat ? ic.r * 0.95 : SCALE === 'big' ? ic.r * 1.8 + 0.2 : ic.r * lmClear(ic, 1.3) + 0.06]); for (const f of cityFoot) avoid.push(f); for (const t of (M3D.sqGreen || {}).trees || []) if (t[5]) avoid.push([t[0], t[1], t[2] / land.UNIT_M]); /* (no made-up house in Yerba Buena Island's woods, js/map3d/icons-eb2.js, whose trees keep off the rest themselves, js/map3d/parks.js: without the roads, ?m3d-roads=off, with ?m3d-rows=old and in the plain look some were) */ HOODS.forEach(h => avoid.push([h.cx, h.cy, h.region==='sf' && (window.M3D.garden?.lots[h.name] || (ROWS && fab.rowsOn && window.M3D.avenues?.names.includes(h.name))) ? .12 : .5])); // (landmarks are drawn up to about 1.8 times their size while the fabric shows)
              return FB.make({ rows: ROWS, boxes: !ROWS || !fab.rowsOn ? null : SCALE === 'big' ? (rb.boxes || []).concat(...Object.values(M3D.lmBare || {}).map(q => q.boxes)) : icons.filter(ic => ic.hood >= 0 && HOODS[ic.hood].region === 'sf' && !(M3D.lmOpen || {})[ic.id]).flatMap(ic => (M3D.lmRows || {})[ic.id] ? M3D.lmRows[ic.id].map(q => q.map((v, k) => (k % 2 ? ic.z : ic.x) + v / land.UNIT_M)) : [lmPlanOf(ic)]).concat(...Object.values(M3D.lmBare || {}).map(q => q.boxes)), lanes, HOODS, BB, HT, hAt, stood: csStood, drawn, INFO: window.INFO, SUBD, REGS, proj, inTop: (i, x, z) => inPolys(tiles[i].tops, x, z) || csUp(x, z) === i, avoid, strip: cityStrip, solid: rb.gen ? (x, z, r, first) => !!rb.gen && rb.gen.solid(x, z, r, false, first) : null, built: (x, z, r) => !!rb.gen && rb.gen.solid(x, z, r, true), model: SCALE === 'big' ? null : lmOver, dense: rb.gen ? (x, z) => !!rb.gen && rb.gen.dense(x, z) : null, planted: rb.gen ? (x, z) => !!rb.gen && rb.gen.planted(x, z) : null, paved: (x, z) => (!!rb.gen && rb.gen.paved(x, z)) || (!!lt && !!lt.net && ltHas(x, z, 0.03)), get look() { return LOOK.v; }, isles: (i, j) => lb && lb.up ? lb.net.isles(i, j) : [], road: (x, z, r) => rdNearL(x, z, r) || csWet(x, z, r, true) || (OAKST && M3D.street.oak(x, z, r)) || (!!lb && !!lb.net && lb.net.has(x, z, r)) || (x > land.VEGAS_X && !!M3D.lvOn && M3D.lvOn(x, z, r < 0.295 ? r - 0.09 : r)), ...(/[?&]m3d-parkbits=old(?:&|$)/.test(location.search) ? null : { rowRoad: (x, z, r) => rdNearL(x, z, r) || csWet(x, z, r, 2), lakeAt: csLake }), get park() { return pk && pk.asked ? pkIn : null; } }); }; fab.gen = fab.make(); fab.gl = FB.gl(THREE, fabU, LOOK.v, ROWS); if (LOOK.v !== '0') fab.plain = FB.gl(THREE, fabU, '0'); // (fab.plain: as rb.plain; solid, dense: once the real buildings have given up, rbGiveUp, nothing real stands anywhere)   // (inTop: also the waterfront land the coast builds up to a place's block, js/map3d/coast.js; road: nor in the water, a yard or a marsh, nor on the airfield of Las Vegas, js/map3d/icons-lv3.js lvOn: a tree asks for 17 m round its crown, a street's width, 0.29 in all at most, of which 13 m are taken off here; a house, 0.3 and more, for its own half size, which it gets)
            if (lanes) { lanes.prepare(fab.gen,HOODS); lanes.bind(fineMesh,fab.gen,HOODS,tiles); csBlocks(); }
            // its four shaders are made now, one a frame, on a building and a tree nobody sees: not in the middle of the first flight in
            const d = fab.gl.mesh({ ix: 0, iz: 0, nb: 1, nt: 1, b: new Float32Array([cur.cx, 0, cur.cz, 0, 1, 1, 1, 0, 0, 0, 0]), t: new Float32Array([cur.cx, 0, cur.cz, 1, 0, 0, 0]) }, fab.slots.shift());
            for (const m of [d.b, d.t]) { m.frustumCulled = false; m.castShadow = false; }
            const seq = [() => landG.add(d.b), () => landG.add(d.t), () => { d.b.castShadow = d.t.castShadow = true; shadowDirty = true; }, () => { for (const m of [d.b, d.t]) { landG.remove(m); fabFree(m); } }];
            let q = 0; const go = () => { if (dead) return; if (held || (!SW.warmOff && (ptrs.size || fly))) return void setTimeout(go, 120); const t1 = now(); seq[q++](); needs = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = now(); frame(lastT, true); stat.build['warm' + q] = now() - t1; if (q < seq.length) setTimeout(go, 120); }; setTimeout(go, 120);
          } } catch (e) { fab.gl = null; console.warn('3D map, the city fabric left out: ' + (e && e.stack || e)); }
          stat.build.fabric = now() - t0; needs = true; kick();
        },
        () => { if (!SW.warmOff) warmUp(); }, // step 3: the programs of what can first appear later, compiled now (warmUp)
      ];
      let k = 0;
      function extra(name, fn) { return () => { const t0 = now(); if (AIR) try { fn(); } catch (e) { console.warn('3D map, ' + name + ' left out: ' + (e && e.stack || e)); } stat.build[name] = now() - t0; needs = true; kick(); }; }
      const next = () => {
        if (dead) return; if (held) return void setTimeout(next, 250); worked();
        try { steps[k++](); } catch (e) { giveUp(e); return; }
        if (k < steps.length) setTimeout(next, k === 4 ? 60 : k > 4 ? 30 : 0); // after the first frame: a breath between the steps
      };
      setTimeout(next, 0);
    }
    // the 3D map cannot be made (or its first frame drawn) here: say so once in the console, and come back as the flat map, once:
    // a reload with the session's mark, or where site storage is blocked the same address with ?map=2d (index.html: it refuses the
    // 3D map, so this cannot come round again)
    function giveUp(e) {
      if (dead) return; dead = true; if (LG) LG.stop(); if (CUT) CUT.stop(); if (cutBack) cutBack(); console.error('3D map: ' + (e && e.stack || e));
      try { sessionStorage.setItem('sbs-map3d-off', '1'); } catch (err) { try { const u = new URL(location.href); if (u.searchParams.get('map') !== '2d') { u.searchParams.set('map', '2d'); location.replace(u.href); } } catch (er) {} return; }
      try { location.reload(); } catch (err) {}
    }
    // the relief cannot be made here: say so once, and every place is the plateau it was
    function flatLand(e) { console.warn('3D map, the land stays flat: ' + (e && e.stack || e)); RL = null; land.heightAt = null; Object.assign(land, land.flat); noTwin(icons); heights(); }
    // the ground Twin Peaks is shaped in is not there: the hill's roads, viewpoint and clearing go too, and the roads round it are as everywhere else (js/map3d/relief.js twin)
    function noTwin(icons) { if (!M3D.twin) return; M3D.twin = null; if (M3D.lmBare) delete M3D.lmBare.twinpeaks; M3D.extra = (M3D.extra || []).filter(q => q.id !== 'twinpeaks'); const ic = icons && icons.find(q => q.id === 'twinpeaks'); if (ic) ic.h = ic.r = 0; }   // (a model of no size is not drawn: updateScene)
    // the ground's own shelf under every road that runs along the edge of two blocks on a hillside (js/map3d/relief.js shelves), a place at a time: as the close relief is made, where the roads were planned first, else
    // before those are taken up (rdPump). lipUp: place i's, for LIP_MS at a time (one place's took 35 ms on a slow phone; ?m3d-small=old: each in one go, as it was): -1 while some of it is left; lipsUp: the next one's, in the mesh that is there; true while there may be more
    const LIP_MS = /[?&]m3d-small=old(?:&|$)/.test(location.search) ? Infinity : 3; let lipG = null, lipI = -1;   // (lipG: the work on place lipI, begun and not done)
    function lipUp(S, i, near) { const f = tiles[i].fine, l = f && f.lips, t0 = now(); if (lipI !== i) { if (!l || !l.length) return 0; f.lips = null; lipG = RL.shelves(S, i, l, near); lipI = i; } let n = 1; try { let r; do r = lipG.next(); while (!r.done && now() - t0 < (r.value ? LIP_MS / 6 : LIP_MS)); if (!r.done) n = -1; else n = r.value; } catch (e) { console.warn('3D map, the ground under the roads along ' + HOODS[i].name + ' left as it was: ' + (e && e.stack || e)); } if (n >= 0) { lipG = null; lipI = -1; } stat.build.lips = +((stat.build.lips || 0) + now() - t0).toFixed(1); return n; }
    let lipQ = 0, lipN = 0; function lipsUp(near) { if (!fineMesh || !RL) return false; const L = RL.fineList, g = fineMesh.geometry.attributes, t0 = now();
      while (lipQ < L.length) { if (now() - t0 >= LIP_MS) return true; const i = L[lipQ], f = tiles[i].fine, n = lipUp(fineS, i, near); if (n < 0) return true; lipQ++; if (!n) continue; lipN++;
        for (let v = f.v0; v < f.v1; v++) fineBaseY[v] = fineS.pos[v * 3 + 1]; for (const [a, b] of [[finePos, fineS.pos], [g.normal, fineS.nor]]) for (let k = f.v0 * 3; k < f.v1 * 3; k++) a.array[k] = b[k]; if (liftV[i]) { setLift(i, liftV[i]); if (CUT) CUT.stale(fineMesh.geometry); } return true; }   // (a raised place's new points are sent at once: the boxes over them again, not only when all is laid)
      if (lipN) { lipN = 0; if (CUT) { sendAll(finePos); CUT.stale(fineMesh.geometry); } finePos.needsUpdate = g.normal.needsUpdate = true; paintAll = true; shadowDirty = true; } return false; }
    // lipEnd: the roads failed with a place's shelves half laid (rdFail): the rest of that place's at once, so that no shelf's side lies open, and into the mesh if that is the one drawn (the work holds its own near, and what it throws leaves the place as far as it got)
    function lipEnd() { if (!lipG) return; const i = lipI, f = tiles[i].fine; try { let r; do r = lipG.next(); while (!r.done); } catch (e) { } lipG = null; lipI = -1; if (!fineMesh || !RL || !f) return; const g = fineMesh.geometry.attributes;
      for (let v = f.v0; v < f.v1; v++) fineBaseY[v] = fineS.pos[v * 3 + 1]; for (const [a, b] of [[finePos, fineS.pos], [g.normal, fineS.nor]]) for (let k = f.v0 * 3; k < f.v1 * 3; k++) a.array[k] = b[k]; if (liftV[i]) setLift(i, liftV[i]); if (CUT) { sendAll(finePos); CUT.stale(fineMesh.geometry); } finePos.needsUpdate = g.normal.needsUpdate = true; paintAll = true; shadowDirty = true; }
    // the rim of a block as it lies, as segments for a ribbon and the height at each end
    // (what of it runs over the real water, where the coast has cut a slip or a cove out of the block, left out)
    function dryRim(segs, hs) { if (!cs || !cs.shown) return; const C = cs.C; if (C.cutRim) { try { return C.cutRim(segs, hs); } catch (e) {} } let n = 0; for (let q = 0; q < hs.length; q += 2) { const a = q * 2, x = (segs[a] + segs[a + 2]) / 2, z = (segs[a + 1] + segs[a + 3]) / 2; let w = false; try { w = C.sunk(x, z) || C.wet(x, z, 0); } catch (e) {} if (w) continue; for (let e = 0; e < 4; e++) segs[n * 2 + e] = segs[a + e]; hs[n] = hs[q]; hs[n + 1] = hs[q + 1]; n += 2; } segs.length = n * 2; hs.length = n; }
    function rimSegs(rings, segs, hs, tw, on) { for (const r of rings) for (let a = 0, b = r.length - 1; a < r.length; b = a++) { if (tw && tw.seam((r[a][0] + r[b][0]) / 2, (r[a][2] + r[b][2]) / 2, 0.2) !== !!on) continue;   // (tw: no hairline down the roadway round Twin Peaks, whose ground is one there, js/map3d/relief.js; on: those left out, and only those)
      segs.push(r[b][0], r[b][2], r[a][0], r[a][2]); hs.push(r[b][1], r[a][1]); } }
    // close in, the places the fine grid covers are drawn by their full meshes; from far off by the far ones (the end of the blocks' mesh)
    function setFine(on) {
      fineOn = on; fineMesh.visible = on; if (EVa) EVa.fine = on ? 'on' : 'off'; tileMesh.geometry.setDrawRange(0, on ? tileSplit : Infinity); rim.geometry.setDrawRange(0, on ? rimSplit : Infinity);
      for (const e of edgeMeshes.values()) e.key = '~'; shadowDirty = true; needs = true; // (stale: each kept until its new one is made, updateSections)
    }
    // a landmark's own light (js/map3d/paint.js light), from the arrays of g. With LG it is worked out by day, as the landmark's arrays are let go (js/map3d/models.js how.ahead), so that the first night finds it ready
    const lmLight = (ic, g, o = ic) => PT.light(ic.id, g, o.names, o.mat, o.names.map(n => BUILT.paper[n] ? lin(BUILT.paper[n]) : null), lin, !!(REGS[HOODS[ic.hood] && HOODS[ic.hood].region] || {}).away);
    // that light given to a landmark: the first night (buildNight), or when a late one is shown by night (lvShow). Whoever has asked for the last one says LG.lend(null)
    const icFlood = ic => { const g = ic.mesh.geometry, A = (LG && LG.ahead(g)) || lmLight(ic, LG ? LG.lend(g, ['position', 'normal', 'glow'], { position: 1 }) : g); if (A) { g.setAttribute('flood', new THREE.BufferAttribute(A, 4, true)); letGo(g, { name: 'landmark', only: ['flood'] }); } };
    // the light of the Strip's street lamps on its walks and its roadway (js/map3d/glow.js pools), a round under each, with the lamps of each stretch, so that it rises with its place: one more draw for each stretch in the picture, by night and near only (updateScene)
    const LVP = { x: 0, y: 0, z: 0, get w() { return GLO.U.z; } };
    function lvPools(p) { if (!GLO || !p.land || p.pools) return; const L = (p.lights || []).filter(l => l.kind === 'gold' && isFinite(l.x + l.y + l.z)).map(l => [l.x, l.y, l.z, 0, 0, 1, 0, 9, 9, 0.079]); if (!L.length) return;
      const m = p.pools = GLO.pools(THREE, L, LVP, M3D.far.W, M3D.post && M3D.post.clear, 0.17, 0.45, ' * smoothstep(0.03, 0.14, (cameraPosition.y - (modelMatrix * vec4(position, 1.0)).y) / length(mv.xyz))'); m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -6; m.visible = false; p.mesh.add(m); }   // (in front of the walks, which are drawn 4 in front of the ground; under half as strong as a deck's: the roadway has a warm light painted on it already)
    function buildNight() {
      if (nightBuilt || !ready) return; nightBuilt = true;
      bridges.pts = pointsOf(bridges.lights); icons.forEach(ic => { if (ic.late && ic.ar) return; ic.pts = pointsOf(ic.lights, ic.mesh); icFlood(ic); }); if (LG) LG.lend(null); cityParts.forEach(p => { if (!p.pts) p.pts = pointsOf(p.lights, p.mesh); lvPools(p); }); rdNight(); lifeNight();
      // a scatter of small warm lights over every place, denser where it is busy: on a loose street grid, most crossings dark, so
      // it reads as blocks of lit streets, not as stars
      const R = (() => { let s = 4242; return () => (s = (s * 48271) % 2147483647) / 2147483647; })(), dens = { buzz: 1, sun: 0.55, fog: 0.5, hills: 0.4, water: 0.42, green: 0.07 }, list = [], INFO = window.INFO || {};
      HOODS.forEach((h, t) => {
        const city = DETAIL[t] > 1 || h.region === 'sf', pitch = city ? 0.6 : 2.8, keep = (dens[(INFO[h.name] || {}).vibe] || 0.4) * (city ? 0.22 : 0.12), b = BB[t], ang = h.region === 'sf' ? 0.16 : 0.5, ca = Math.cos(ang), sa = Math.sin(ang);
        const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, rad = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2, n = Math.ceil(rad / pitch), i0 = list.length;
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
          if (R() > keep) continue; const u = (i + (R() - 0.5) * 0.3) * pitch, v = (j + (R() - 0.5) * 0.3) * pitch, x = cx + u * ca - v * sa, z = cz + u * sa + v * ca;
          if (x < b[0] || x > b[2] || z < b[1] || z > b[3] || !inPolys(PPD[t], x, z)) continue;
          const k = R(); list.push({ x, y: hAt(t, x, z) + 0.06, z, kind: k > 0.93 ? '#cfe2ff' : k > 0.55 ? '#ffd39a' : '#ffb866', size: (city ? 0.24 : 0.8) * (0.7 + R() * 0.6) });
        }
        tiles[t].l0 = i0; tiles[t].l1 = list.length;
      });
      scatter = pointsOf(list); scatterY = Float32Array.from(list, l => l.y); if (scatter) HOODS.forEach((h, t) => { if (liftV[t]) liftLights(t); });
      const lux = icons.find(i => i.id === 'luxor'); // the Luxor's sky beam
      if (lux) { const g = new THREE.CylinderGeometry(0.28, 0.05, 30, 10, 1, true); g.translate(0, lux.h + 15, 0); beam = new THREE.Mesh(g, beamMat); lux.mesh.add(beam); }
    }
    // the fog bank: over the places the app calls foggy (data/info.js fog 4 and 5) and the Golden Gate, draped over their tops. wide (the Sky
    // appearance, when downtown is foggy too, made when first needed): wider, over the places a step less foggy too, and thicker over the Golden
    // Gate, Ocean Beach and Lands End, in four sheets
    function buildFog(wide) {
      if (!FOG_ON || !noise) return null; const INFO = window.INFO || {}, places = [], box = [Infinity, Infinity, -Infinity, -Infinity];
      HOODS.forEach((h, i) => { const f = (INFO[h.name] || {}).fog; if (!(f >= (wide ? 3 : 4)) || !PP[i] || areaObj(h.cx, h.cy) !== AREAS[0]) return; places.push({ polys: PP[i], k: f >= 5 ? 1 : f >= 4 ? (wide ? 0.85 : 0.6) : 0.45 }); const b = BB[i]; box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1]); box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3]); });
      if (!places.length) return null; const gg = bridges.frames.gg, mid = gg.P(gg.L / 2, 0, 0);
      box[0] -= 16; box[1] -= 12; box[2] += 12; box[3] += 12;
      const spots = [[mid[0], mid[2], 13, 8, 1], [mid[0] - 14, mid[2] + 1, 18, 12, 0.9]];
      if (wide) { const ob = proj([-122.508, 37.755]), lands = proj([-122.505, 37.785]); spots.push([mid[0], mid[2] + 2, 22, 13, 1], [mid[0] + 6, mid[2] + 6, 16, 9, 0.8], [ob[0] - 4, ob[1], 16, 40, 1], [lands[0] - 2, lands[1], 14, 14, 1]); box[0] -= 10; }
      const f = AIR.fog(THREE, AIR.fogMask(THREE, box, places, spots), box, noise, ground, wide ? [0.35, 0.75, 1.2, 1.7] : [0.45, 0.9, 1.4]); landG.add(f.group); if (LG) f.group.traverse(m => { if (m.geometry) letGo(m.geometry, { name: 'fog' }); }); return f;
    }
    // what moves: three ferries out of the Ferry Building, and at night the traffic on the three great bridges
    const FERRIES = [[[-122.3915, 37.7985], [-122.3990, 37.8125], [-122.4300, 37.8160], [-122.4560, 37.8350], [-122.4745, 37.8545]],
      [[-122.3895, 37.7965], [-122.3790, 37.7895], [-122.3570, 37.7900], [-122.3410, 37.7955]],
      [[-122.3900, 37.7995], [-122.3930, 37.8300], [-122.4060, 37.8720], [-122.4380, 37.9050], [-122.4580, 37.9260]]];
    function buildLife() {
      const wg = AIR.wake(THREE), wm = AIR.wakeMat(THREE);
      FERRIES.forEach((r, k) => { const b = new MD.Builder(); AIR.ferryModel(b); const model = b.finish(), mesh = addBuilt(model, false, scene), wk = new THREE.Mesh(wg, wm); wk.position.y = 0.012; wk.renderOrder = 2; mesh.add(wk);
        ferries.push({ mesh, wake: wk, lights: model.lights, pts: null, path: AIR.ferryPath(r.map(proj)), off: 9 + k * 23, speed: 0.2 + k * 0.03 }); });
      const R = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), cars = [], list = [];
      // (the bridges, and the roads, js/map3d/roads.js: the same cars, on their frames)
      for (const [f, hw] of [[bridges.frames.gg, 6.5], [bridges.frames.bayWest, 4.8], [bridges.frames.bayEast, 17]].concat(roads ? roads.frames.map(f => [f, f.lat]) : [])) for (const dir of [-1, 1]) { const n = Math.max(3, Math.round(f.L / 260)); for (let i = 0; i < n; i++) { cars.push({ f, lat: dir * hw, dir, x0: (i + R() * 0.7) / n * f.L, v: 30 + R() * 8 }); list.push({ x: 0, y: 0, z: 0, kind: dir > 0 ? '#fff0d0' : '#ff5846', size: 0.5 }); } }
      { const f = bridges.frames.rich; if (f) for (const dir of [-1, 1]) for (let i = 0, n = Math.round(f.L / 200); i < n; i++) { cars.push({ f, dir, i, x0: (i + R() * 0.7) / n * f.L, v: 30 + R() * 8 }); list.push({ x: 0, y: 0, z: 0, kind: dir > 0 ? '#fff0d0' : '#ff5846', size: 0.5 }); } }   // (the Richmond bridge's, after all the others: a roadway for each way, one over the other, f.lane)
      traffic = { cars, pts: pointsOf(list) }; if (traffic.pts) traffic.pts.frustumCulled = false;
      if (PT.boats) { boats = PT.boats(THREE, proj); if (boats) scene.add(boats); }   // (the painted look's G: a few sailboats and two ships lying still on the bay, one mesh, js/map3d/paint.js)
      if (nightBuilt) lifeNight(); stepLife();
    }
    function lifeNight() { for (const f of ferries) if (!f.pts) f.pts = pointsOf(f.lights, f.mesh); }
    let boats = null;
    function stepLife() {
      const show = Q.life && !quiz && area === AREAS[0], s = clamp(lmScale * 1.9, 1.9, 4.5); if (boats) boats.visible = !quiz && area === AREAS[0];
      for (const f of ferries) { const p = f.path.at(f.off + ambT * f.speed); f.mesh.visible = show; f.mesh.position.set(p[0], 0.004, p[1]); f.mesh.rotation.y = p[2]; f.mesh.scale.setScalar(s); }
      if (traffic && traffic.pts) { traffic.pts.visible = Q.life && !quiz && !!LK.lights && (!!roads || area === AREAS[0]); if (traffic.pts.visible) { const a = traffic.pts.geometry.attributes.position; traffic.cars.forEach((c, i) => { const x = (((c.x0 + c.dir * ambT * c.v) % c.f.L) + c.f.L) % c.f.L, q = c.f.lane ? c.f.lane(x, c.dir, c.i) : c.f.D(x, c.lat, 2.2); a.array[i * 3] = q[0]; a.array[i * 3 + 1] = q[1]; a.array[i * 3 + 2] = q[2]; }); a.needsUpdate = true; } }
    }
    // the look of the air's own pieces (made after the first look was applied)
    function applyAir() { const L = LK; if (wash) wash.U.uCol.value.set(L.wash); if (fogBank) fogBank.U.uCol.value.set(L.fogC); if (L.fogWide && fogWide === null && fogBank) { try { fogWide = buildFog(true); } catch (e) { fogWide = false; console.warn('3D map, the wide fog bank left out: ' + (e && e.message || e)); } } if (fogWide) fogWide.U.uCol.value.set(L.fogC); for (const f of ferries) f.wake.material.uniforms.uCol.value.set(L.wash); }

    // ---- the city fabric: chunks of it made as the camera comes near, a few milliseconds at a time, kept while they are near ----
    // San Francisco's houses in rows (js/map3d/fabric.js RMAX, rowGL): ch.r, a chunk's terraces as they stand from afar; those nearest the camera, within ROW_R map units of a point a
    // little way in from the bottom of the view, are drawn house by house. Not from the governor's second step down (Q.near), nor where even the bottom of the view is
    // further off than ROW_D's second distance (eased out from the first)
    const ROW_R = 3.5, ROW_D = [9, 16]; let rowId = 0;
    function rowsNear(c, fx, fz, on) {
      const b = H / 2 - 100, dx = c.fx * c.g - c.ux * b, dy = c.fy * c.g - c.uy * b, dz = c.fz * c.g - c.uz * b, hill = RL ? Math.max(RL.heightAt(fx, fz), RL.heightAt((fx + c.px) / 2, (fz + c.pz) / 2)) * c.vex : focusY(), t = dy < -1e-3 ? Math.max(0.5, c.py - Math.max(focusY(), hill)) / -dy : 1, bx = c.px + dx * t, bz = c.pz + dz * t, near = t * Math.hypot(dx, dy, dz);   // (where the bottom of the view meets the ground, and how far off that is)
      const l = Math.hypot(c.fx, c.fz) || 1, hx = c.fx / l, hz = c.fz / l, go = Math.min(ROW_R * 0.76, Math.max(0, (fx + c.fx * 0.9 - bx) * hx + (fz + c.fz * 0.9 - bz) * hz));
      return fab.gl.rows.near(fab.chunks, bx + hx * go, bz + hz * go, on && Q.near ? ROW_R * (1 - smooth(near, ROW_D[0], ROW_D[1])) : 0, Q.fab, landG, Q.fabShadow);
    }
    const CS = FB ? FB.CS : 8, Q = { level: 0, life: true, fabShadow: true, near: true, post: true, shadows: SW.shadows, fab: 1, cap: [2, 3] }; // Q: what the frame rate allows (the governor below)
    const T = {}, TQ = {}; let plainMat = null, onDraw = null, EVa = null; // the speed test's settings (tune below): T the pixel ratio and the rules, TQ what it sets of Q; onDraw: told of every frame drawn; EVa: what happened since the last frame (only with onDraw)
    // a chunk's geometry shares the unit building's and tree's position, normal and uv (js/map3d/fabric.js inst): detached first, so
    // dispose frees only the chunk's own buffer, not the GL buffers the other chunks draw with
    const fabFree = m => { const g = m.geometry; for (const k of ['position','normal','uv','aFir','aFirNormal']) if (g.attributes[k]) g.deleteAttribute(k); if (g.index) g.setIndex(null); g.dispose(); };
    const fabDist = (ch, f) => Math.hypot((ch.ix + 0.5) * CS - f.x, (ch.iz + 0.5) * CS - f.y);
    function fabLand(ix, iz) { const k = ix * 65536 + iz; let v = fab.land.get(k); if (v === undefined) { const x0 = ix * CS, z0 = iz * CS; v = false; for (let i = 0; i < HOODS.length && !v; i++) { const b = BB[i]; v = b[2] > x0 && b[0] < x0 + CS && b[3] > z0 && b[1] < z0 + CS; } fab.land.set(k, v); } return v; }
    // a chunk made while the close freeways' plan was late (FWR) and made again clear of them (redo, rdPumpN): the old one stands (was: of the new one) until the frame the new one joins, in the same slot and so as high
    const swapped = () => { if (moving) rd.shade = true; else shadowDirty = true; }, fabWas = ch => { const o = ch.was; if (!o) return; ch.was = null; for (const m of [o.b, o.t, o.o, o.r]) if (m) { landG.remove(m); fabFree(m); } swapped(); };
    function fabDrop(k, ch) { fabWas(ch); for (const m of [ch.b, ch.t, ch.o, ch.r]) if (m) { landG.remove(m); fabFree(m); } if (ch.slot != null) { placeData[(TW + ch.slot) * 4] = 0; fab.slots.push(ch.slot); fab.live--; fab.nb -= ch.nb; fab.nt -= ch.nt + (ch.no || 0); } fab.chunks.delete(k); }
    // While frames are drawn, for any reason (the map moves, something animates or grows in, the ambient motion), the three pumps below are not run
    // from timers: draw gives them one turn a frame between them, after the render, until end (pumpTurn: 2.5 ms while the map moves or a finger is down, else 4). Only when no frame has been drawn for
    // 100 ms does a timer run them, one pump a turn, at most 4 ms, turns at least 16 ms apart (idleTurn). A frame at rest that drew nothing (the pumps' frames: the roads' plan, the parks made) gives them a second turn of 4 ms, a timer's, before the next frame (moreTurn) (m3d-pump=old: always their own timers, as before)
    let lastDraw = 0, idleT = 0; const byFrame = () => !SW.pumpOld && (moving || now() - lastDraw < 100), pumpT = f => SW.pumpOld ? setTimeout(f, 0) : (armIdle(), 0);
    // the speed test's log (EVa, only with onDraw): a chunk made, and the bytes of its own buffers (a fabric chunk shares the unit building's and tree's); pumpTimers: the ms of the timer turns (at rest)
    const bytesOf = (ms, shared) => { let n = 0; for (const m of ms) if (m) { const g = m.geometry, seen = new Set(); for (const k in g.attributes) { if (shared && (k === 'position' || k === 'normal' || k === 'uv')) continue; const a = g.attributes[k], q = a.isInterleavedBufferAttribute ? a.data : a, b = LG ? q : q.array; if (!seen.has(b)) { seen.add(b); n += LG ? LG.size(q) : b.byteLength; } } if (!shared && g.index) n += LG ? LG.size(g.index) : g.index.array.byteLength; } return n; };
    const evMade = (k, ms, shared, n) => { EVa[k] = (EVa[k] || 0) + 1; EVa.bytes = (EVa.bytes || 0) + (n != null ? n : bytesOf(ms, shared)); };
    // (a chunk's height is sent to the GPU as it is made, placeTex.needsUpdate, as rbPump does: one made again fully grown, csAgain and lrAgain, never grows, so nothing else would send it)
    function fabPump(end) {
      if (!end) fab.timer = 0; if (dead || lvHolds() || !fab.gen || (!end && byFrame())) return; const t0 = now(), budget = moving ? 2.5 : 7, f = fabU.uFocus.value; let made = false;
      while (fab.queue.length && (end ? now() < end : now() - t0 < budget)) {
        const q = fab.queue[0], old = fab.chunks.get(q.k); if ((old && !old.redo) || fabDist(q, f) > f.w + CS * 2) { fab.queue.shift(); continue; }     // made already, or the view has moved on
        // (a chunk of the City's houses takes a few ms: made in steps, and where the turn ends before it is done the next goes on with it. fab.half, the one begun; fab.fresh: what stands round it has changed, so it is begun again)
        let h = fab.half; if (!h || h.k !== q.k || h.gen !== fab.gen || h.fresh !== fab.fresh) h = fab.half = { k: q.k, gen: fab.gen, fresh: fab.fresh, it: fab.gen.making(q.ix, q.iz) };
        let g; try { do g = h.it.next(); while (!g.done && (end ? now() < end : now() - t0 < budget)); } catch (e) { fab.half = null; fab.queue.shift(); if (old) fabDrop(q.k, old); fab.chunks.set(q.k, { ix: q.ix, iz: q.iz }); console.warn('3D map, a part of the houses left out: ' + (e && e.message || e)); continue; }
        if (!g.done) break; fab.half = null; fab.queue.shift(); const c = g.value; if (!c.nb && !c.nt && !c.no && !c.nr) { if (old) fabDrop(q.k, old); fab.chunks.set(q.k, { ix: q.ix, iz: q.iz }); continue; }
        const was = old && old.slot != null ? old : null; if (!was && !fab.slots.length) { fab.queue.length = 0; break; }
        const slot = was ? was.slot : fab.slots.pop(), m = fab.gl.mesh(c, slot), ch = { ix: q.ix, iz: q.iz, slot, b: m.b, t: m.t, o: m.o, r: m.r, rd: c.r, nr: c.nr, td: c.t, bd: c.b, od: c.o, ln: c.ln, id: ++rowId, g: was ? was.g : fab.keep && fab.keep.get(q.k) || 0, nb: c.nb, nt: c.nt, no: c.no, wait: CAP && !was, was }, k = q.k; if (was) { fab.live--; fab.nb -= was.nb; fab.nt -= was.nt + (was.no || 0); for (const o of [was.b, was.t, was.o, was.r]) if (o) o.layers.mask = 1; } if (fab.keep) fab.keep.delete(k); placeData[(TW + slot) * 4] = ch.g ? 1 - Math.pow(1 - ch.g, 3) : 0; placeTex.needsUpdate = true; const ms = [m.b, m.t, m.o, m.r], nB = CAP || EVa ? bytesOf(ms, true) : 0; addLater(ms, () => fab.chunks.get(k) === ch && (fabWas(ch), !(ch.wait = false)), nB);
        fab.chunks.set(q.k, ch); fab.live++; fab.nb += c.nb; fab.nt += c.nt + (c.no || 0); made = true; if (EVa) evMade('fabric', null, true, nB);
      }
      if (made) { needs = true; kick(); } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0;
      if (fab.live > FAB_MAX) { const far = [...fab.chunks].filter(e => e[1].slot != null).map(e => [fabDist(e[1], f), e]).sort((a, b) => b[0] - a[0]); for (let i = 0; i < far.length && fab.live > FAB_MAX * 0.8; i++) fabDrop(far[i][1][0], far[i][1][1]); }
      if (fab.queue.length && !fab.timer && !byFrame()) fab.timer = pumpT(fabPump);
    }
    // the real buildings' chunks: made the same way, a few milliseconds at a time; the furthest dropped when there are many
    const RCS = RB ? RB.CS : 6, RB_MAX = 56 + OAKMORE, TALL_D = [650, 900]; // RB_MAX: under the 60 slots (64 with OAKMORE) the tall groups leave the chunks (72 less 12), so the furthest are dropped before the slots run out; TALL_D: the camera's distances at which the tall real buildings have risen, and from which they start to rise (the first screen is further off)
    const rbDist = (ch, f) => Math.hypot((ch.ix + 0.5) * RCS - f.x, (ch.iz + 0.5) * RCS - f.y);
    // the near form of a chunk or of a tall group (real.js: parapets, what stands on the roofs, awnings): made in the chunks' own turns, a chunk's in four
    // parts, once it is in or close by the view and the camera is within NEAR_D[0] of its box; drawn in place of the far one, all of it at once, until the camera is past NEAR_D[1]; kept
    // hidden after that and let go past NEAR_D[2]. Nothing is near from the governor's second step down (qSet), nor with ?m3d-detail=0 (real.js DETAIL).
    // o: the chunk or the group, whose slot, and so whose rise, both forms share
    const NEAR_D = [17, 20, 34];
    function rbNear(o, box, c) {
      const d = Math.hypot(Math.max(box[0] - c.px, 0, c.px - box[2]), c.py, Math.max(box[1] - c.pz, 0, c.pz - box[3])), n = o.near; let want = Q.near && RB.DETAIL && LOOK.v !== '0' && d < NEAR_D[n && n.on ? 1 : 0];
      if (want && !(n && n.on)) { const l = Math.hypot(c.fx, c.fz) || 1, fx = c.fx / l, fz = c.fz / l, dx = (box[0] + box[2]) / 2 - c.px, dz = (box[1] + box[3]) / 2 - c.pz, go = dx * fx + dz * fz, r = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2; want = go > -r && Math.abs(dx * fz - dz * fx) < r * 1.3 + Math.max(0, go) * W / (H * F); }   // (go: how far ahead of the camera its middle is; r: its half diagonal)
      if (want && (!n || n.q < n.parts) && rb.gen && !rb.queue.some(q => q.near === o)) rb.queue.push({ near: o });
      if (n && (d > NEAR_D[2] || !Q.near)) { nearDrop(o); shadowDirty = true; return false; }
      const on = !!n && want && n.q >= n.parts && !n.wait && n.ms.length > 0; if (n && n.on !== on) { n.on = on; shadowDirty = true; } return on;
    }
    // A big street's ribbon gives way to the road paint (rdFarMat) only where the ground does paint that street under all of it: its middle and
    // both its edges on one block of a place whose ground paints its streets (not the hairline between two places, whose floor paints nothing,
    // though js/map3d/roads.js gives a station there its neighbour's place), and a big street in the paint itself (js/map3d/fabric.js big).
    // 0.56: the mark read by rdFarMat, a hair over the class's own 0.55. Once the worker has answered (whenMarks), as the ribbons may be made first
    // (round Twin Peaks the two blocks' ground is one under the road, js/map3d/relief.js seam: there the edge between two such places does not count)
    const rdGives = (x, z, ox, oz) => { const h = hoodAt(x, z); if (!(h >= 0 && lanes.paved(HOODS[h].name))) return false; const a = hoodAt(x + ox, z + oz), b = hoodAt(x - ox, z - oz);
      if (FWR && a >= 0 && b >= 0 && lanes.paved(HOODS[a].name) && lanes.paved(HOODS[b].name) && (rdStreet(x, z) ?? 9) < 0.055) return true;   // (and with the new roads wherever a painted street runs down its middle, big or not, in one such place or two: a ribbon that came and went along it stood in the asphalt as splinters, Bayshore Boulevard, or as a strip of another tone, Broadway, Geary)
      return (a === h && b === h || !!(M3D.twin && fineMesh && a >= 0 && b >= 0 && M3D.twin.seam(x, z) && lanes.paved(HOODS[a].name) && lanes.paved(HOODS[b].name))) && lanes.big(x, z) === true; };
    // (rdPaints: San Francisco's pieces also by what lies under them all along, four corners a piece: painted by the places it runs over, though it passes from one to the next on the way.
    // By its corners alone the Great Highway's ribbon lay on its own painted street by Ocean Beach, and began on it in a square edge)
    function rdPaints(ax, az, bx, bz, e) { const l = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(l / 0.3)); if (l < 1e-4) return false; const ox = (bz - az) / l * e, oz = -(bx - ax) / l * e, on = (x, z) => { const h = hoodAt(x, z); return h >= 0 && lanes.paved(HOODS[h].name); }; let k = 0;
      for (let q = 0; q < n; q++) { const t = (q + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (on(x, z) && on(x + ox, z + oz) && on(x - ox, z - oz) && lanes.big(x, z) === true) k++; } return k > n * 0.8; }
    function rdGive(f) { const A = f.geometry.attributes, P = A.position.array, O = A.aOff.array, w = A.aW.array; let any = false, lx = NaN, lz = NaN, ok = false, part = false;
      for (let q = 0; q < f.mat.length; q++) { if (f.mat[q] !== 2) continue; const x = P[q * 3], z = P[q * 3 + 2];
        if (x !== lx || z !== lz) { lx = x; lz = z; const e = Math.max((M3D.twin ? f.w0 : w)[q * 2], 0.06) + 0.03, ox = O[q * 2] * e, oz = O[q * 2 + 1] * e; ok = rdGives(x, z, ox, oz); }
        if (GLI && !(q & 3)) { part = x > 366 && x < 468 && z > 796 && z < 900 && rdPaints(x, z, P[q * 3 + 6], P[q * 3 + 8], Math.max((M3D.twin ? f.w0 : w)[q * 2], 0.06) + 0.03); }
        if (ok || (GLI && part)) { f.w0[q * 2 + 1] = 0.56; if (w[q * 2 + 1] || !M3D.twin) w[q * 2 + 1] = 0.56; any = true; } }
      if (any) { if (A.aW.addUpdateRange) A.aW.addUpdateRange(0, w.length); A.aW.needsUpdate = true; needs = true; kick(); } }   // (all of it, said outright: a chunk folded in the same frame, rdFold, names its own part, and only the parts named are sent)
    function nearShow(o, on) { if (o.near) for (const m of o.near.ms) { m.visible = on; m.castShadow = Q.fabShadow; } }
    function nearDrop(o) { const n = o.near; o.near = null; if (n) for (const m of n.ms) { m.removeFromParent(); m.geometry.dispose(); } }
    // the ball a shape of real buildings is left out by when it is off the screen: round the shape itself, with room to grow and rise in; the Strip's by its buildings (c.ball: js/map3d/real.js), with the room they need: as tall again as uRise makes them while they stand
    // (2.6 times for the tall ones, seen from the city-wide view; for the others, which stand from FK0 in, 1.6 on a screen 1440 high and 2.1 on one 2160 high) and what a selected place rises there (liftOf: 0.25, or 0.85 with the switches that raise the Strip on a plate)
    function rbBall(g, c, tall) { if (c.ball) { g.boundingSphere.radius += (c.y1 - c.y0) * (tall ? 1.7 : 1.2) + (land.WATER && land.VALLEY ? LIFT_LOW : LIFT); return; } g.computeBoundingSphere(); g.boundingSphere.radius += (c.y1 - c.y0) * 1.7 + LIFT + 1; }
    function nearMake(o) {
      const tall = o.gi != null; if (!o.m || !(tall ? rb.tall.includes(o) : rb.chunks.get(o.ix * 65536 + o.iz) === o)) return;   // (gone, or made again, since it was asked for)
      const n = o.near || (o.near = { ms: [], q: 0, parts: tall ? 1 : 4, wait: 0, on: false }); if (n.q >= n.parts) return;
      if (PH) { const part = n.q; return void rbBegin('near', () => tall ? rb.gen.tallMaking(o.gi, true) : rb.gen.making(o.ix, o.iz, part), c => { if (!o.m || !(tall ? rb.tall.includes(o) : rb.chunks.get(o.ix * 65536 + o.iz) === o) || o.near !== n || n.q !== part) return; n.q++; if (c) nearJoin(o, n, c, tall); }); }   // (gone, made again or let go while it was in the making: nothing joins)
      const c = tall ? rb.gen.tall(o.gi, true) : rb.gen.chunk(o.ix, o.iz, n.q); n.q++; if (!c) return;
      nearJoin(o, n, c, tall);
    }
    function nearJoin(o, n, c, tall) {
      const m = (tall ? rb.tallGl : rb.gl).mesh(c, o.slot), g = m.geometry; rbBall(g, c, tall); m.visible = false;
      const nB = CAP || EVa ? bytesOf([m]) : 0; n.ms.push(m); n.wait++; addLater([m], () => o.near === n && n.wait-- > 0, nB); if (EVa) evMade('near', [m], false, nB);
    }
    // PH: a shape in steps. rbBegin(tag, mk, done): mk() gives real.js making() or tallMaking(); done(c) joins the finished shape (c null: nothing there). rbAdvance(until): its next steps until that time;
    // true when no shape is in the making (any more), whichever pump began it: rbPump and tallPump both go on with the one in the making before they begin another, so the buildings are placed in
    // one order, as when each shape was made in one piece. Each step and the joining are timed (unit)
    function rbBegin(tag, mk, done) { const t = now(), it = mk(); rb.job = { tag, it, done, fresh: rb.fresh }; unit(tag + ': begun', now() - t); }   // (mk: the shape's first questions, its outlines filed and sorted if they were not)
    function rbAdvance(until) {
      const j = rb.job; if (!j) return true; if (j.fresh !== rb.fresh || !rb.gen) { rb.job = null; return true; }
      for (;;) { const t = now(), r = j.it.next(), t1 = now(); unit(j.tag + ': ' + (r.done ? 'the last step' : rb.gen.STEPS[r.value] || 'a step'), t1 - t); if (r.done) { rb.job = null; j.done(r.value); unit(j.tag + ': joined', now() - t1); return true; } if (t1 >= until) return false; }
    }
    // (rbDone: a square's shape joins, as in rbPump below; what was there is looked up now, not when the shape was begun)
    function rbDone(q, c) {
      const old = rb.chunks.get(q.k), was = old && old.m ? old : null; if (old && !old.redo) return;
      if (!c) { if (old) rbDrop(q.k, old); rb.chunks.set(q.k, { ix: q.ix, iz: q.iz }); return; }
      if (!was && !rb.slots.length) { rb.queue.length = 0; return; }
      const slot = was ? was.slot : rb.slots.pop(), m = rb.gl.mesh(c, slot), ch = { ix: q.ix, iz: q.iz, slot, m, g: was ? was.g : rb.keep && rb.keep.get(q.k) || 0, n: c.count, tris: c.idx.length / 3, half: c.half, quarter: c.quarter, wait: CAP && !was, was }, k = q.k; if (c.ball) rbBall(m.geometry, c, false); if (was) { rb.live--; rb.n -= was.n; rb.tris -= was.tris; } if (rb.keep) rb.keep.delete(k); placeData[(TW + slot) * 4] = ch.g ? 1 - Math.pow(1 - ch.g, 3) : 0; placeTex.needsUpdate = true; const nB = CAP || EVa ? bytesOf([m]) : 0; addLater([m], () => rb.chunks.get(k) === ch && (rbWas(ch), !(ch.wait = false)), nB);
      rb.chunks.set(q.k, ch); rb.live++; rb.n += c.count; rb.tris += c.idx.length / 3; if (EVa) evMade('real', [m], false, nB);
    }
    const rbWas = ch => { const o = ch.was; if (!o) return; ch.was = null; nearDrop(o); landG.remove(o.m); o.m.geometry.dispose(); swapped(); };   // (as fabWas)
    function rbDrop(k, ch) { rbWas(ch); nearDrop(ch); if (ch.m) { landG.remove(ch.m); ch.m.geometry.dispose(); placeData[(TW + ch.slot) * 4] = 0; rb.slots.push(ch.slot); rb.live--; rb.n -= ch.n; rb.tris -= ch.tris; } rb.chunks.delete(k); }
    function rbPump(end) {
      if (!end) rb.timer = 0; if (dead || lvHolds(1) || !rb.gen || (!end && byFrame())) return; const t0 = now(), budget = moving ? 2.5 : 6, f = fabU.uFocus.value; let made = false;
      try {
        while ((rb.queue.length || (PH && rb.job)) && (end ? now() < end : now() - t0 < budget)) {
          if (PH && rb.job) { if (!rbAdvance(end || t0 + budget)) break; made = true; continue; }   // (the shape in the making first, whoever began it)
          const q = rb.queue.shift(); if (q.near) { nearMake(q.near); made = made || !PH; continue; } const old = rb.chunks.get(q.k), was = old && old.m ? old : null; if ((old && !old.redo) || rbDist(q, f) > f.w + RCS * 2 + (rb.gen.wide.get(q.k) || 0)) continue;
          { const r = rb.gen.ready(q.ix, q.iz, end || t0 + budget); if (!r) { rb.queue.unshift(q); break; } if (r > 1) { rb.key = ''; made = true; if (rb.gen.bare && lvBareU.tex.value) lvBare(rb.gen.bare); } }   // (the Strip's buildings are sorted first, over as many turns as it takes; then the list of its squares is made again, as some reach out of theirs)
          if (PH) { rbBegin('real', () => rb.gen.making(q.ix, q.iz), c => rbDone(q, c)); continue; }
          const c = rb.gen.chunk(q.ix, q.iz); if (!c) { if (old) rbDrop(q.k, old); rb.chunks.set(q.k, { ix: q.ix, iz: q.iz }); continue; }
          if (!was && !rb.slots.length) { rb.queue.length = 0; break; }
          const slot = was ? was.slot : rb.slots.pop(), m = rb.gl.mesh(c, slot), ch = { ix: q.ix, iz: q.iz, slot, m, g: was ? was.g : rb.keep && rb.keep.get(q.k) || 0, n: c.count, tris: c.idx.length / 3, half: c.half, quarter: c.quarter, wait: CAP && !was, was }, k = q.k; if (c.ball) rbBall(m.geometry, c, false); if (was) { rb.live--; rb.n -= was.n; rb.tris -= was.tris; } if (rb.keep) rb.keep.delete(k); placeData[(TW + slot) * 4] = ch.g ? 1 - Math.pow(1 - ch.g, 3) : 0; placeTex.needsUpdate = true; const nB = CAP || EVa ? bytesOf([m]) : 0; addLater([m], () => rb.chunks.get(k) === ch && (rbWas(ch), !(ch.wait = false)), nB);
          rb.chunks.set(q.k, ch); rb.live++; rb.n += c.count; rb.tris += c.idx.length / 3; made = true; if (EVa) evMade('real', [m], false, nB);
        }
      } catch (e) { rbGiveUp(e); made = true; }
      if (made) { needs = true; kick(); } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0;
      if (rb.live > RB_MAX) { const far = [...rb.chunks].filter(e => e[1].m).map(e => [rbDist(e[1], f), e]).sort((a, b) => b[0] - a[0]); for (let i = 0; i < far.length && rb.live > RB_MAX * 0.8; i++) rbDrop(far[i][1][0], far[i][1][1]); }
      if ((rb.queue.length || (PH && rb.job)) && !rb.timer && !byFrame()) rb.timer = pumpT(rbPump);
    }
    // the tall real buildings (real.js tall): made once, a group at a time, a few milliseconds a turn, when the map first comes to the city-wide view; then kept
    function tallPump(end) {
      if (!end) rb.tallTimer = 0; if (dead || lvHolds(1) || !rb.gen || !rb.tallGl || (!end && byFrame()) || (end && !rb.tallGo)) return; const t0 = now(), budget = moving ? 2.5 : 6; let made = false;
      if (PH) { const until = end || t0 + budget;   // (the same two loops, each shape in steps: the one in the making first; one group a turn with the cap, as below)
        try { while (now() < until && !(CAP && made)) {
          if (rb.job) { if (!rbAdvance(until)) break; made = true; continue; }
          if (rb.redo) { const t = rb.tall.find(q => q.redo); if (!t) { rb.redo = false; continue; } rbBegin('tall', () => rb.gen.tallMaking(t.gi), c => { if (!rb.tall.includes(t)) return; t.redo = false;
            const tg = c && { m: rb.tallGl.mesh(c, t.slot), slot: t.slot, g: t.g, n: c.count, tris: c.idx.length / 3, wait: false, gi: t.gi }; if (tg) { const g = tg.m.geometry; tg.box = tallBox(g); rbBall(g, c, true); tg.m.visible = t.m.visible; }
            addLater(tg ? [tg.m] : [], () => { const j = rb.tall.indexOf(t); if (j < 0) return false; nearDrop(t); t.m.removeFromParent(); t.m.geometry.dispose(); if (!tg) { rb.tall.splice(j, 1); placeData[(TW + t.slot) * 4] = 0; rb.slots.push(t.slot); placeTex.needsUpdate = true; } else { rb.tall[j] = tg; if (t.redo) { tg.redo = rb.redo = true; } } shadowDirty = true; return true; }, tg && (CAP || EVa) ? bytesOf([tg.m]) : 0); }); continue; }
          if (!(rb.tallNext < rbTalls() && rb.slots.length)) break; const gi = rb.tallNext; if (!rb.gen.tallReady(gi, until)) break;
          rbBegin('tall', () => rb.gen.tallMaking(gi), c => { if (rb.tallNext !== gi) return; rb.tallNext = gi + 1; if (!c) return; if (!rb.slots.length) { rb.tallNext = gi; return; }   // (the groups were dropped while it was in the making: from the first again, rbTallDrop)
            const slot = rb.slots.pop(), m = rb.tallGl.mesh(c, slot), g = m.geometry; placeData[(TW + slot) * 4] = 0; placeTex.needsUpdate = true;
            rbBall(g, c, true); m.visible = false;
            const tg = { m, slot, g: 0, n: c.count, tris: c.idx.length / 3, wait: CAP, gi, box: tallBox(g) }, nB = CAP || EVa ? bytesOf([m]) : 0; addLater([m], () => rb.tall.includes(tg) && !(tg.wait = false), nB); rb.tall.push(tg); if (EVa) evMade('tall', [m], false, nB); });
        } } catch (e) { rbGiveUp(e); return; }
      } else try {
        while (rb.redo && (end ? now() < end : now() - t0 < budget) && !(CAP && made)) { const t = rb.tall.find(q => q.redo); if (!t) { rb.redo = false; break; } t.redo = false;   // (a group made before the coast's questions could be asked, or before it gave up, on a square that holds shore: made again, swapped in for the old one in the frame it joins, at the height it has grown to)
          const c = rb.gen.tall(t.gi), tg = c && { m: rb.tallGl.mesh(c, t.slot), slot: t.slot, g: t.g, n: c.count, tris: c.idx.length / 3, wait: false, gi: t.gi }; if (tg) { const g = tg.m.geometry; tg.box = tallBox(g); rbBall(g, c, true); tg.m.visible = t.m.visible; }
          addLater(tg ? [tg.m] : [], () => { const j = rb.tall.indexOf(t); if (j < 0) return false; nearDrop(t); t.m.removeFromParent(); t.m.geometry.dispose(); if (!tg) { rb.tall.splice(j, 1); placeData[(TW + t.slot) * 4] = 0; rb.slots.push(t.slot); placeTex.needsUpdate = true; } else { rb.tall[j] = tg; if (t.redo) { tg.redo = rb.redo = true; } } shadowDirty = true; return true; }, tg && (CAP || EVa) ? bytesOf([tg.m]) : 0); made = true; }
        while (rb.tallNext < rbTalls() && (end ? now() < end : now() - t0 < budget) && rb.slots.length && !(CAP && made)) { // (with the cap: one group a turn)
          if (!rb.gen.tallReady(rb.tallNext, end || t0 + budget)) break; const c = rb.gen.tall(rb.tallNext++); if (!c) continue;
          const slot = rb.slots.pop(), m = rb.tallGl.mesh(c, slot), g = m.geometry; placeData[(TW + slot) * 4] = 0; placeTex.needsUpdate = true;
          rbBall(g, c, true); m.visible = false; // (it grows from its ground as far as the landmarks do: uRise)
          const tg = { m, slot, g: 0, n: c.count, tris: c.idx.length / 3, wait: CAP, gi: rb.tallNext - 1, box: tallBox(g) }, nB = CAP || EVa ? bytesOf([m]) : 0; addLater([m], () => rb.tall.includes(tg) && !(tg.wait = false), nB); rb.tall.push(tg); made = true; if (EVa) evMade('tall', [m], false, nB);
        }
      } catch (e) { rbGiveUp(e); return; }
      if (made) { needs = true; kick(); } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0;
      if (rb.gen && ((rb.tallNext < rbTalls() && rb.slots.length) || rb.redo) && !rb.tallTimer && !byFrame()) rb.tallTimer = pumpT(tallPump);
    }
    const rdOwn = () => {};   // (the close freeways have a turn of their own after these, rdTurn)
    let pumpI = 0; // the pump that goes first in the next frame's turn
    // (PH, overT: how long a pump ran on after the turn's time was up, which is at most one piece of its work that could not be interrupted: timed by kind, unit. While the map moves, the shape of
    // real buildings in the making has 2 ms of its own after the turn, so it goes on every frame whichever pump was first. late: a frame whose pumps ran past their turn, one piece of work that
    // could not be interrupted, leaves that and the roads' own turn to the next frame, twice running at most (pumpLate), so one long piece does not have a second and a third added to it)
    let pumpLate = 0;
    const P3N = ['fabric', 'real', 'tall', 'parks', 'roads', 'streets'], overT = (k, f, end) => { if (!PH) return f(end); const t = now(); f(end); const t1 = now(); if (t1 > end) unit(k + ' past its turn', t1 - Math.max(t, end)); };
    function pumpTurn() { const t0 = now(), end = t0 + (moving ? 2.5 : 4), P3 = [fabPump, rbPump, tallPump, pkPump, FWR ? rdOwn : rdPump, stPump], r0 = raf, l0 = lastT; for (let q = 0; q < P3.length; q++) { const i = (pumpI + q) % P3.length; overT(P3N[i], P3[i], end); } overT('coast', csPump, end); const late = PH && now() > end + 1 && pumpLate < 2; pumpLate = late ? pumpLate + 1 : 0; if (!late) { if (PH && rb.job && rb.gen && !lvHolds(1) && (moving || ptrs.size || fly)) { try { if (rbAdvance(now() + 2)) { needs = true; kick(); } } catch (e) { rbGiveUp(e); } } rdTurn(); } workT(t0); pumpI = (pumpI + 1) % P3.length; if (raf !== r0) { cancelAnimationFrame(raf); raf = r0; lastT = l0; } } // (a chunk made asks for a frame: draw asks for it itself, once)
    let moreT = 0; function moreTurn() { moreT = 0; if (dead || moving || needs || ptrs.size || fly || !pumpWork()) return; const t0 = now(), P3 = [fabPump, rbPump, tallPump, pkPump, FWR ? rdOwn : rdPump, stPump]; for (let q = 0; q < P3.length; q++) { const i = (pumpI + q) % P3.length; overT(P3N[i], P3[i], t0 + 4); } overT('coast', csPump, t0 + 4); rdTurn(); pumpI = (pumpI + 1) % P3.length; if (EVa) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0; }   // (the next frame is asked for already: draw; not before a frame that draws)
    // PH: at rest the pumps go on in short turns back to back while they have work, a message between two (so a frame, a touch or a timer comes in between), in place of the one extra turn a frame
    // (moreTurn) and of the several chains of frames there were: the pumps' own turn of 4 ms, then the roads' own, in turn. Never while the map moves, a finger is down, or the page is held or hidden
    const restMC = PH && !SW.pumpOld && typeof MessageChannel === 'function' ? new MessageChannel() : null; let restOn = false, restI = 0; if (restMC) restMC.port1.onmessage = () => { restOn = false; restTurn(); };
    const restArm = () => { if (!restMC) return armIdle(16); if (!restOn && !dead) { restOn = true; restMC.port2.postMessage(0); } };
    function restTurn() { if (dead) return; if (moving || ptrs.size || fly || held || hid() || gov.probing || !pumpWork()) { if (pumpDue()) armIdle(); return; }   // (the frames' turns meanwhile, or the probe's six frames, which want the page idle; idleTurn looks again)
      const t0 = now(), P3 = [fabPump, rbPump, tallPump, pkPump, FWR ? rdOwn : rdPump, stPump]; if (arMine()) { arMake(t0 + 8); workT(t0); if (EVa) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0; if (pumpWork()) restArm(); return; }   // (arMine: three turns in four)
      const all = () => { const e = now() + 4; for (let q = 0; q < P3.length; q++) { const i = (pumpI + q) % P3.length; overT(P3N[i], P3[i], e); } overT('coast', csPump, e); pumpI = (pumpI + 1) % P3.length; }, rdW = () => FWR && rdWork(), rdFirst = (restI++ & 1) && rdW();
      if (rdFirst) rdTurn(); else all(); if (now() - t0 < 1) { if (rdFirst) all(); else if (rdW()) rdTurn(); }   // (the one whose turn it was had nothing to do: the other's)
      const spent = now() - t0; workT(t0); if (EVa) EVa.pumpTimers = (EVa.pumpTimers || 0) + spent; if (pumpWork()) { if (spent < 1) armIdle(16); else restArm(); } }   // (a turn in which nothing could be done, a pump waiting for a file or for another: not at once again, or the page would spin)
    const pumpOwn = () => rdWork() || (!lvHolds() && pumpQ()), pumpWork = () => arWork() || pumpOwn(), pumpDue = () => hid() ? pumpOwn() : pumpWork(), pumpQ = () => stWork() || !!((fab.gen && fab.queue.length) || pkBusy() || (rb.gen && (rb.queue.length || (PH && rb.job) || (rb.tallGo && rb.tallGl && ((rb.tallNext < rbTalls() && rb.slots.length) || rb.redo))))); // a queue the pumps can still work on (pumpQ: one that waits for the airport's and the stadium's models, lvHolds, as all but the roads' do: every frame until they are there asks for the next, lvDue in draw, and the pumps' turns go on with those; pumpDue: whether to look again in a while: not for the landmarks' models alone while the page is out of sight, which are made after a frame, and coming back asks for one)
    function pumpsGo() { if (stWork()) armIdle(); if (rdWork() && !rd.timer) rd.timer = pumpT(rdPump); if (fab.queue.length && !fab.timer) fab.timer = pumpT(fabPump); if (pkBusy() && !pk.timer) pk.timer = pumpT(pkPump); if (rb.queue.length && !rb.timer) rb.timer = pumpT(rbPump); if (rb.tallGo && rb.gen && rb.tallNext < rbTalls() && rb.slots.length && !rb.tallTimer) rb.tallTimer = pumpT(tallPump); } // at rest again: the timers of the queues with work
    function armIdle(ms) { if (!idleT && !dead) idleT = setTimeout(idleTurn, ms == null ? 100 : ms); }
    function idleTurn() { // no frame for 100 ms: one pump's turn, the next in line with work, until 4 ms have passed (a chunk made asks for a frame: from then on draw gives the turns)
      idleT = 0; if (dead || !pumpDue()) return; if (held) return armIdle(250); if (PH && gov.probing) return armIdle(50); const since = now() - lastDraw; if (since < 100) return armIdle(101 - since);
      const t0 = now(), P3 = [[fabPump, () => fab.gen && fab.queue.length], [rbPump, () => rb.gen && (rb.queue.length || (PH && rb.job))], [tallPump, () => rb.tallGo && rb.gen && rb.tallGl && ((rb.tallNext < rbTalls() && rb.slots.length) || rb.redo)], [pkPump, pkBusy], [rdPump, rdWork], [stPump, stWork]];
      for (let q = 0; q < P3.length; q++) { const e = P3[(pumpI + q) % P3.length]; if (e[1]() && (e[0] === rdPump || !lvHolds())) { pumpI = (pumpI + q + 1) % P3.length; overT(P3N[(pumpI + P3.length - 1) % P3.length], e[0], t0 + (FWR && e[0] === rdPump ? rd.net.flat ? 12 : 22 : 4)); break; } } workT(t0);
      if (EVa) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0; clearTimeout(idleT); idleT = 0; if (pumpDue()) { if (PH) restArm(); else armIdle(16); } // (the pump's own re-arm asked for the usual 100 ms: the next turn is 16 ms away)
    }
    // Step 3: what first appears, spread out. With the cap a frame adds to the scene one newly made mesh (a chunk of either kind, a tall group), then more
    // while their bytes stay under 512 kB; the rest wait in addQ (made already: this only spreads their uploads), and one added is drawn wherever it stands in its first frame
    // (fresh: not culled, and one not shown yet drawn far below the view), so its buffers go to the GPU then, not when the view first turns to it or it first shows. upQ: big buffers made hidden (the fine ground and
    // its rim, the blocks' rim, the wash), drawn once far below the view at the next frame at rest (upOne; one shown by then is drawn where it stands, untouched). m3d-warm=off: none of this
    const CAP = !SW.warmOff, addQ = [], fresh = [], upQ = [];
    // (LVW: the four programs the first frame at the Strip still made in that frame are made ahead too: the two of the street's ends that fade into the desert, the desert's own, and the ink's, js/map3d/post.js warm. ?m3d-lvfix3=old: as before)
    const LVW = CAP && land.VALLEY && !/[?&]m3d-lv(?:edge|fix3)=old(?:&|$)/.test(location.search);
    const addLater = (ms, ok, n, rest) => { if (!CAP) { for (const m of ms) if (m) landG.add(m); ok(); return; } addQ.push({ ms, ok, n, rest }); }; // (rest: joins only in a frame at rest, the roads' ribbons and lamps)
    function addOne() { let by = 0, k = 0, i = 0; while (i < addQ.length && (!k || by + addQ[i].n < 512000)) { const a = addQ[i]; if (a.rest && moving) { i++; continue; } addQ.splice(i, 1); if (!a.ok()) continue; for (const m of a.ms) if (m) { landG.add(m); fresh.push(m); } by += a.n; k++; needs = true; } if (k) worked(); return by; } // (at least one a frame, then more while the frame's new bytes stay under 512 kB)
    const offView = m => { const k = [m, m.visible, m.frustumCulled, m.castShadow, m.position.y]; if (!m.visible) { m.visible = true; m.castShadow = false; m.position.y = -1e6; } m.frustumCulled = false; return k; }, backView = k => { const m = k[0]; m.visible = k[1]; m.frustumCulled = k[2]; m.castShadow = k[3]; m.position.y = k[4]; }; // drawn this frame wherever it is (one not shown yet: far below the view, where nothing of it reaches the screen)
    let parked = 0; // (how many were drawn far below the view: stats land.parked)
    function upOne() { if (moving || !upQ.length) return null; worked(); const m = upQ.shift(); if (Array.isArray(m)) return upList(m); if (!m || !m.parent) return null; const k = offView(m), t0 = now(); if (k[4] !== m.position.y) parked++; // (one shown this frame is drawn where it stands, as it is: offView)
      return () => { backView(k); stat.build.upFrames = (stat.build.upFrames || 0) + 1; stat.build.upMs = (stat.build.upMs || 0) + now() - t0; }; }
    // a list in upQ: drawn the same way, all in one frame at rest. upAway: the landmarks of the areas away from the one on screen (the Strip's resorts and the city()
    // towers round them, seen from the Bay; the Bay's, seen from the Strip), in lists of about 2 MB: the first flight there sends none of them in its first frame
    const upList = l => { const ks = l.filter(m => m && m.parent).map(offView), t0 = now(); if (!ks.length) return null; for (const k of ks) if (k[4] !== k[0].position.y) parked++; return () => { ks.forEach(backView); stat.build.upFrames = (stat.build.upFrames || 0) + 1; stat.build.upMs = (stat.build.upMs || 0) + now() - t0; }; };
    const upAway = () => { const out = []; let l = [], by = 0; for (const o of icons.concat(cityParts)) { const h = o.hood, x = o.x != null ? o.x : h >= 0 ? HOODS[h].cx : NaN, z = o.z != null ? o.z : h >= 0 ? HOODS[h].cy : NaN; if (!o.mesh || o.late || !isFinite(x) || areaObj(x, z) === area) continue; const n = bytesOf([o.mesh]); if (l.length && by + n > 2e6) { out.push(l); l = []; by = 0; } l.push(o.mesh); by += n; } if (l.length) out.push(l); return out; };
    // the programs of what can first appear while the map is in use (every line and ribbon: one material's two sides; the wash, which shows from
    // close in; the fog; the ferries and their wakes; the night's lights and traffic; the Luxor's beam), compiled after the first frame, one a
    // slice, at rest (a finger down, a flight or a moving map: later); the fabric's and the real buildings' own were warmed by their steps
    function warmUp() {
      const list = [() => rim, () => wash && wash.mesh, () => fogBank && fogBank.group, () => ferries[0] && ferries[0].mesh, () => traffic && traffic.pts, () => { const g = new THREE.CylinderGeometry(0.2, 0.05, 1, 6, 1, true); return Object.assign(new THREE.Mesh(g, beamMat), { done: () => g.dispose() }); },
        () => { if (!ROADS || !M3D.roads) return null; if (!rdMat) rdMat = rdFarMat(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); return Object.assign(new THREE.Mesh(g, rdMat), { renderOrder: -1, done: () => g.dispose() }); },
        () => { if (!ROADS || !M3D.roads || /[?&]m3d-marks=0(?:&|$)/.test(location.search)) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); return Object.assign(new THREE.Mesh(g, fwMat ? (PH ? 0 : fwSigns(), fwMat) : deckMat), { renderOrder: -1, done: () => g.dispose() }); }, () => lvFloor]; // (the roads' ribbons, js/map3d/roads.js, and their structure with its road paint, deckMat; the lamps and the parks' trees use programs made already or warmed by their own steps)
      for (const f of [() => st.gl.kinds.car.mesh, () => st.gl.kinds.mark.mesh, () => st.pts]) list.push(() => { try { return stMake() && f(); } catch (e) { stGiveUp(e); return null; } });   // (the street life's three programs: js/map3d/street.js)
      for (const gp of [() => rb.plain, () => fab.plain]) for (const k of ['mat', 'depth', 'bld', 'bldDepth', 'tree', 'treeDepth']) list.push(() => { const g = gp(), m = g && g.mats[k]; if (!m || LOOK.v === '0') return null; const geo = new THREE.BufferGeometry(); return Object.assign(new THREE.Mesh(geo, m), { done: () => geo.dispose() }); });   // (the plain buildings' programs, should a look's fail: lookGiveUp)
      if (fab.gl && fab.gl.rows) for (const k of Object.keys(fab.gl.rows.mats).concat('treeS', 'treeSDepth')) list.unshift(() => { const m = fab.gl && fab.gl.mats[k]; if (!m) return null; const geo = new THREE.BufferGeometry(), fog = scene.fog, shade = m.isMeshDepthMaterial; if (shade) { m.side = k === 'treeSDepth' ? THREE.DoubleSide : THREE.BackSide; scene.fog = null; } return Object.assign(new THREE.Mesh(geo, m), { done: () => { geo.dispose(); if (shade) scene.fog = fog; } }); });   // (the rows of houses, first: they come with the first chunks; what draws their shadows as the shadow pass asks for it, without fog and with the side it draws: another program otherwise, which nothing would use)
      let q = 0; stat.build.warmPlan = list.length; stat.build.warmAll = 0; upQ.push(rim); if (wash) upQ.push(wash.mesh); upQ.push(...upAway()); if (LVW) { const away = area.id === 'vegas' ? [] : [setting, ...cityParts.filter(o => o.mesh && lvTail.includes(o.mesh.material)).map(o => o.mesh)]; const ahead = [() => { if (POST) POST.warm(false); return null; }, () => { if (!GLO) return null; const g = new THREE.BufferGeometry(); return Object.assign(new THREE.Points(g, carMat), { done: () => g.dispose() }); }, ...away.map(m => () => m)]; if (away.length) list.push(...ahead); else list.unshift(...ahead); /* (seen from the Bay: after all of its own, whose rows of houses come first) */ list.push(() => { if (POST) POST.warm(true); upQ.push(...away); needs = true; kick(); return null; }); stat.build.warmPlan = list.length; } needs = true; kick(); // (the blocks' rim and the wash show only from close in: their buffers now, a frame at rest each; the areas away: upAway)
      const go = () => { if (dead) return; if (ptrs.size || fly || moving || held) return void setTimeout(go, 150); worked(); const t1 = now(), o = list[q++](); if (o) { try { renderer.compile(o, camera, scene); } catch (e) {} if (o.done) o.done(); }
        const ms = now() - t1; stat.build['warmC' + q] = ms; stat.build.warmAll += ms; if (q < list.length) setTimeout(go, 40); else stat.build.warmEnd = Math.round(now() - stat.firstFrame); };
      setTimeout(go, 40);
    }
    // the real buildings fail while they are made: they are all taken away, and the fabric made so far with them (it kept clear of
    // them) is made again, now in their place (its wrappers of solid and dense answer "nothing real here" from now on)
    const tallBox = g => { const a = g.attributes.position, A = a.array, S = a.itemSize; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let k = 0; k < A.length; k += S) { const x = A[k], z = A[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, z0, x1, z1]; };   // (a tall group's plan: csAgain)
    const rbTalls = () => ar.on && !ar.old && !arSide() && rb.gen.tallBay >= 0 ? rb.gen.tallBay : rb.gen.tallCount;   // (how many of the groups are made now: the Strip's, last in the list, ask its landmarks' models, so they wait until someone comes there)
    function rbTallDrop() { for (const t of rb.tall) { nearDrop(t); t.m.removeFromParent(); t.m.geometry.dispose(); placeData[(TW + t.slot) * 4] = 0; rb.slots.push(t.slot); } rb.tall.length = 0; rb.tallNext = 0; placeTex.needsUpdate = true; }   // (made again from the first group: tallPump)
    function rbGiveUp(e) {
      console.warn('3D map, the real buildings stopped: ' + (e && e.stack || e)); rb.queue.length = 0; rb.gen = null; rb.job = null; rb.key = '';
      for (const [k, ch] of [...rb.chunks]) rbDrop(k, ch); for (const t of rb.tall) { nearDrop(t); landG.remove(t.m); t.m.geometry.dispose(); placeData[(TW + t.slot) * 4] = 0; rb.slots.push(t.slot); } rb.tall.length = 0; placeTex.needsUpdate = true;
      for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.queue.length = 0; fab.key = ''; fab.fresh = {}; shadowDirty = true;
    }
    // ---- the parks (js/map3d/parks.js, its data js/map3d/parkdata.js): asked for after the first frame by two script tags, then made in
    // slices: the data unpacked, each texture of the ground painted and sent to the GPU one a turn, then the trees by chunk near the
    // camera (pkPump, the same turns as the fabric's), all in one instanced mesh filled again when the chunks near the camera change.
    // A failure anywhere leaves the parks out (parksGiveUp) and the map as it was ----
    const PK_R = 24, PK_CAP = 3200, PK_COL = { paper: ['#b6cf8f', '#8fb071', '#cddca2', '#6f9658', '#55804a', '#4d7743'], night: ['#4f8460', '#41704f', '#5e8a68', '#2f4c3c', '#243b2f', '#1f3529'] }; // the trees within PK_R map units of the view's middle, at most PK_CAP; the colours [lawn, deep, pale ground; trees light, dark; woods]
    const PK_D = [700, 1700], PK_FAR = 0.3; let pkDark = null;   // PK_D: the camera's distances between which the parks' ground goes from its full green (the city-wide view, about 440 off on a phone) to PK_FAR of it (the whole bay)
    function parksLoad() {
      if (window.M3D.parks && window.M3D.parkData) return void parksMake();
      const add = (src, last) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onerror = () => console.warn('3D map, the parks left out: ' + src + ' did not load'); if (last) s.onload = () => { if (!dead) parksMake(); }; document.head.appendChild(s); };
      add('js/map3d/parkdata.js'); add('js/map3d/parks.js', true);
    }
    let pkOff = false;   // (given up: not made again in this session)
    function parksGiveUp(e) {
      console.warn('3D map, the parks left out: ' + (e && e.stack || e)); pkOff = true; pkU.uPkK.value = pkUL.uPkK.value = pkUF.uPkK.value = 0;
      if (pk) { clearTimeout(pk.timer); if (pk.gl) { pk.gl.mesh.removeFromParent(); pk.gl.mesh.geometry.dispose(); for (const k in pk.gl.mats) pk.gl.mats[k].dispose(); } for (const t of pk.tex) t.dispose(); const was = pk.asked; pk = null; if (was && fab.gen) { for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.queue.length = 0; fab.key = ''; fab.fresh = {}; } }
      for (let q = 0; q < 4; q++) pkU['uPk' + q].value = pkBlank; shadowDirty = true; needs = true; kick();
    }
    // the park ground of a shader that cannot be made here (onShaderError): the land's three materials back to their plain shader, and no parks
    function pkGroundOff() { if (pkGOff) return; pkGOff = true; if (lanes && lanes.marksOff) lanes.marksOff(); for (const m of [tileMat, landMat, farMat, csMat]) { delete m.customProgramCacheKey; m.onBeforeCompile = THREE.Material.prototype.onBeforeCompile; m.needsUpdate = true; } csMat.polygonOffsetFactor = land.WATER ? 0 : -2; delete farMat.defines.M3D_LVSHEET; lvPlain(); parksGiveUp(new Error('the park ground could not be made')); }
    function parksMake() {
      const MP = window.M3D.parks; if (dead || pk || pkOff || !MP || !tiles) return; const t0 = now();
      pk = { P: null, gl: null, U: null, chunks: new Map(), queue: [], want: [], r: PK_R, key: '', timer: 0, n: 0, made: 0, worst: 0, ready: false, tex: [], t0, bornLast: -1e9, dirty: false, slices: 0, slowest: 0, cj: null, job: null, lean: false };
      let bs = null, q = 0, job = null, cv = null, hp = 0, he = 0, hs = 0, pc = null, pf = false, has = null, farF = null, hold = 0;
      // in slices of at most 2.5 ms, each a turn of the shared pumps at rest (pkPump: the frame's turn or the idle timer's; never while a finger is down, a flight runs or the map moves): the generator made, the data
      // read, which places and which textures hold a park (pkHas, uPkF: the ground's work is skipped where none does), each texture painted, then sent (a turn of its own), then the trees' mesh
      const step = (stop, first) => {
        if (dead || !pk) return; const t1 = now(), ms0 = Math.max(0.5, Math.min(2.5, stop - t1)), again = () => { const ms = now() - t1; pk.slices++; if (ms > pk.slowest) { pk.slowest = ms; pk.slowAt = !pk.P ? 'make' : !bs ? 'read' : !farF ? 'places' : 'texture ' + q; } };
        try {
          if (!pk.P) { if (!first) return 'turn';
            const OTHER = (G.other || []).map(p => { const r = p[0].map(proj), b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of r) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return { r, b }; }), FARX = proj([-121.3, 42.5])[0];
            const landAt = (x, z) => x > FARX || OTHER.some(o => x >= o.b[0] && x <= o.b[2] && z >= o.b[1] && z <= o.b[3] && Geom.pip(o.r, x, z));   // the quiet land between the places, or the far land beyond the counties (the Strip's desert)
            pk.P = MP.make(window.M3D.parkData, { HOODS, hoodAt, inTop: (i, x, z) => inPolys(tiles[i].tops, x, z) || csUp(x, z) === i, hAt, stood: csStood, drawn, landAt: (x, z) => (landAt(x, z) && !(land.VALLEY && x > land.VEGAS_X)) || csUp(x, z) >= 0, landY: (x, z) => { const u = csUp(x, z), o = u < 0 ? csIsle(x, z) : null; return u >= 0 ? hAt(u, x, z) : o !== null ? o : x > land.VEGAS_X ? land.LAND_V - 0.03 : x > FARX ? land.LAND_TOP - land.FAR_DROP : rdLow(x, z); }, solid: (x, z, r) => csWet(x, z, r, true) || (!!rb.gen && rb.gen.solid(x, z, r)) || (!!fab.gen && fab.rowsOn && !!fab.gen.stands(x, z, r)), road: rdNearL, over: rdOver, lean: coarse, get noLake() { return !!(cs && cs.on); }, avoid: pk.av = [].concat(...icons.map(ic => (lmFeet(ic) ? [[ic.x, ic.z, -1e3]] : (M3D.lmBare || {})[ic.id] ? M3D.lmBare[ic.id].tops.concat(M3D.lmBare[ic.id].way) : [[ic.x, ic.z, pkClear(ic)]]).map(a => [...a, ic.id]))) });   // (lean: on a touch screen the largest texture smaller; avoid: a landmark's plan as the real buildings keep clear of it, each with its landmark's name last, as csCranes and csShip move theirs by it (avMove), for a landmark may have several; a city square's reaches nothing)
            return again(), 'turn'; }
          if (!bs) { if (!first) return 'turn'; if (pk.P.prep(ms0)) { bs = pk.P.boxes(); has = new Uint8Array(HOODS.length); pk.asked = true; fab.fresh = {}; stat.build.parks = Math.round(now() - t0); if (fab.gen && fab.chunks.size) { for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.queue.length = 0; fab.key = ''; fab.fresh = {}; } } return again(), 'turn'; }   // (a read, and the sorting after it, in a turn of its own; asked: from here on the houses keep clear of the parks (fabric env.park), and those made before are made again, clear of them: here, as soon as they can be asked, not when their textures are done, so that houses just made are not made twice)
          if (!farF) { // which places hold a park (its points, and points along its edges, on them; or their middle in it), and which textures hold one on the far land
            const L = pk.P.parks, end = t1 + ms0, onFar = (x, z) => !!farPolys && farPolys.some(r => Geom.pip(r, x, z)), fb = (farPolys || []).map(r => [Math.min(...r.map(q => q[0])), Math.min(...r.map(q => q[1])), Math.max(...r.map(q => q[0])), Math.max(...r.map(q => q[1]))]), hoodIn = (c, x, z) => { for (const i of c) { const bb = BB[i]; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (inPolys(PPD[i], x, z)) return i; } return -1; };   // (hoodIn: hoodAt over the places whose box meets the park's, pc, in their order: the same answer; pf: a far sheet's box meets it, else onFar is false all along it; a park whose places are all known, and its far texture, is passed over)
            while (hp < L.length && now() < end) { const p = L[hp], st = clamp(Math.min(p.x1 - p.x0, p.z1 - p.z0) / 4, 0.05, 0.3); if (!he) { pc = []; for (let i = 0; i < HOODS.length; i++) { const bb = BB[i]; if (bb[0] <= p.x1 + 0.01 && bb[2] >= p.x0 - 0.01 && bb[1] <= p.z1 + 0.01 && bb[3] >= p.z0 - 0.01) pc.push(i); } pf = fb.some(b => b[0] <= p.x1 + 0.01 && b[2] >= p.x0 - 0.01 && b[1] <= p.z1 + 0.01 && b[3] >= p.z0 - 0.01); }   // (the time looked at along each edge: he, hs, the edge and its point to go on from)
              for (; he < p.n && now() < end; he++) { if ((p.fl != null || !pf) && pc.every(i => has[i])) { he = p.n; hs = 0; break; }   // (nothing left that it could add)
                const a = he, b2 = a ? a - 1 : p.n - 1, ax = p.p[b2 * 2], az = p.p[b2 * 2 + 1], dx = p.p[a * 2] - ax, dz = p.p[a * 2 + 1] - az, m = Math.max(1, Math.ceil(Math.hypot(dx, dz) / st));
                let e = hs; for (; e < m; e++) { if (!(e & 15) && e > hs && now() > end) break; const x = ax + dx * e / m, z = az + dz * e / m, i = hoodIn(pc, x, z); if (i >= 0) has[i] = 1; else if (p.fl == null && pf && onFar(x, z)) p.fl = bs.findIndex(b => x > b.box[0] && z > b.box[1] && x < b.box[2] && z < b.box[3]); } if (e < m) { hs = e; break; } hs = 0; } if (he >= p.n) { hp++; he = 0; } }
            if (hp < L.length) return void again();
            HOODS.forEach((h, i) => { if (!has[i] && pk.P.at(h.cx, h.cy, true)) has[i] = 1; }); farF = [0, 0, 0, 0]; for (const p of L) if (p.fl >= 0) farF[p.fl] = 1;
            pkHas = has; pkUF.uPkF.value.set(farF[0], farF[1], farF[2], farF[3]); paintAll = true; needs = true; kick(); stat.build.parkPlaces = has.reduce((s, v) => s + v, 0); stat.build.parkFar = farF.join(''); return void again(); }
          if (q < bs.length) { const b = bs[q];
            if (!job) { if (!first) return 'turn'; cv = document.createElement('canvas'); job = pk.P.paint(b, cv); return void again(); }   // (the canvas made at the start of a turn)
            if (job !== true) { if (job(ms0)) job = true; return void again(); }
            if (addQ.length && (hold = (hold || 0) + 1) < 12) return again(), 'turn'; if (!first) return 'turn'; hold = 0;   // (sent in a turn of its own, not in a frame that sends new meshes too; but it does not wait for them for more than 12 turns: the trees wait for this)
            let tx = pk.tex[q]; if (tx) { tx.dispose(); tx.image = cv; tx.needsUpdate = true; }   /* (painted again: its GL texture made anew, as its size changed) */ else { tx = new THREE.CanvasTexture(cv); tx.flipY = false; tx.anisotropy = 4; pk.tex.push(tx); pkU['uPk' + q].value = tx; pkU['uPkB' + q].value.set(b.box[0], b.box[1], b.box[2], b.box[3]); }
            renderer.initTexture(tx); if (coarse) { cv.width = cv.height = 1; pk.lean = true; }   // (on a touch screen the canvas is let go once sent: after a lost context they are painted again, pk.repaint)
            q++; job = null; stat.build['parkTex' + q] = Math.round((now() - t1) * 10) / 10; stat.build.parkSent = (stat.build.parkSent || 0) + 1; needs = true; kick(); return again(), 'turn'; }
          if (pk.ready) { pk.job = null; return; }   // (painted again after a lost context: the textures only)
          if (!first) return 'turn';
          pk.U = { uPlace: fabU.uPlace, uTexW: fabU.uTexW, uGrow: fabU.uGrow, uFocus: { value: new THREE.Vector4(0, 0, 1, 2) }, uPkNow: { value: 0 }, uTreeA: { value: new THREE.Color() }, uTreeB: { value: new THREE.Color() }, uPkWood: { value: new THREE.Color() } };
          pk.job = null; pk.gl = MP.gl(THREE, pk.U, PK_CAP); const m = pk.gl.mesh; m.visible = false; m.castShadow = false; landG.add(m); pkDark = null; pk.ready = true; pk.warming = true;   // (hidden, and no shadow, until the warm-up below shows it: its two programs made one a frame)
          // the trees' two shaders made now, one a frame, on a tree of no size nobody sees (as the fabric's): not in the middle of a flight
          const seq = [() => { pk.gl.fill([{ t: new Float32Array(MP.NT), n: 1, born: 0 }]); m.visible = true; m.castShadow = false; }, () => { m.castShadow = true; shadowDirty = true; }, () => { pk.warming = false; pk.key = ''; pk.n = pk.gl.fill([]); }];
          let w = 0; const go = () => { if (dead || !pk) return; if (held || (!SW.warmOff && (ptrs.size || fly))) return void setTimeout(go, 120); try { seq[w++](); } catch (e) { return void parksGiveUp(e); } needs = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = now(); frame(lastT, true); if (w < seq.length) setTimeout(go, 120); }; setTimeout(go, 120);
        } catch (e) { return void parksGiveUp(e); }
        stat.build.parksDone = Math.round(now() - pk.t0); stat.build.parkSlices = pk.slices; stat.build.parkSlowest = Math.round(pk.slowest * 10) / 10; stat.build.parkSlowestAt = pk.slowAt; stat.build.parkLast = Math.round((now() - t1) * 10) / 10; needs = true; kick();
      };
      pk.repaint = () => { q = 0; job = null; stat.build.parkRepaint = (stat.build.parkRepaint || 0) + 1; if (!pk.job) pk.job = step; if (!pk.timer) pk.timer = pumpT(pkPump); };
      pk.job = step; if (!pk.timer) pk.timer = pumpT(pkPump); needs = true; kick();
    }
    const pkBusy = () => !!(pk && ((pk.job && !moving) || (pk.ready && (pk.queue.length || pk.cj))));   // the parks' pump has work it can do now: their making (pk.job, at rest only), or chunks of trees asked for
    // a chunk of trees is made a slice at a time (parks.js chunk, a generator), within the turn's end
    function pkPump(end) {
      if (!pk) return; if (!end) pk.timer = 0; if (dead || lvHolds() || (!end && byFrame())) return;
      if (pk.job) { const tJ = now(); if (!moving && !ptrs.size && !fly) { const stop = end || tJ + 4; for (let first = stop - tJ > 2; pk && pk.job && now() < stop - 0.5; first = false) if (pk.job(stop, first) === 'turn') break; stat.build.parkTurn = Math.max(stat.build.parkTurn || 0, Math.round((now() - tJ) * 10) / 10); } /* (slices until the turn's end; first: the start of its time in this turn, 2 ms left at least, for a step that starts a turn) */ if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - tJ; if (pk && pk.job && !pk.timer && !byFrame()) pk.timer = pumpT(pkPump); return; }   // (at rest only: else the next turn)
      if (!pk.ready) return; const t0 = now(), stop = end || t0 + (moving ? 2.5 : 6); let made = false;
      try {
        while ((pk.cj || pk.queue.length) && now() < stop) {
          if (!pk.cj) { const q = pk.queue.shift(); if (pk.chunks.has(q.k)) continue; pk.cj = { k: q.k, g: pk.P.chunk(q.ix, q.iz) }; }
          const t1 = now(), r = pk.cj.g.next(), ms = now() - t1; if (ms > pk.worst) pk.worst = ms; if (!r.done) continue;
          const c = r.value; c.born = (pk.keep && pk.keep.delete(pk.cj.k)) || (pk.old && pk.old.delete(pk.cj.k)) ? -1e9 : now() - pk.t0; pk.chunks.set(pk.cj.k, c); pk.cj = null; pk.made++; made = true; }
      } catch (e) { return void parksGiveUp(e); }
      if (made) { if (moving) pk.dirty = true; else pkFill(); needs = true; kick(); if (EVa) EVa.parks = (EVa.parks || 0) + 1; } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0;   // (while the map moves the trees' buffer is sent again through the cap on new bytes a frame: draw)
      if ((pk.cj || pk.queue.length) && !pk.timer && !byFrame()) pk.timer = pumpT(pkPump);
    }
    function pkFill() { worked();
      const list = [], near = pk.r * 0.45; let born = -1e9; for (const [k, d] of pk.want) { const c = pk.chunks.get(k) || (pk.old && pk.old.get(k)); if (c && c.n) { c.use = d < near ? c.n : c.nb; if (c.use) list.push(c); if (c.born > born) born = c.born; } if (gf.plain && c && c.old && d < near) list.push(c.old); }   // (old: the few trees of a golf course of Las Vegas, gfStep. Beyond near, a chunk's groves only: a single tree there is a pixel or two)
      pk.n = pk.gl.fill(list); pk.bornLast = born; pk.dirty = false; pk.late = true; if (pk.old && pk.key && !pk.queue.length && !pk.cj) pk.old = null;   // (old: the chunks made before the close freeways' plan, each drawn until it is made again, rdPumpN)
      if (pk.chunks.size > 500) { const keep = new Set(pk.want.map(w => w[0])); for (const k of [...pk.chunks.keys()]) if (!keep.has(k) && pk.chunks.size > 400) pk.chunks.delete(k); }
    }
    // each frame (nothing that loops over the trees): the ground's green fading in (out for the quiz), the trees' colours for the
    // theme, how far they stand (the fabric's rise), and when the view's middle has moved to other chunks, which are wanted (not while the roads' plan or the real
    // buildings are still to come: the trees keep clear of both). A throw here leaves the parks out, not the map (parksGiveUp)
    // the named buildings' colour (js/map3d/heroes.js): a tenth of their place's colour in the plain view, as their pictures were approved; while a lens, the quiz,
    // a selection, a filter or the veil recolours the places (the lines that tell the parks the same, pkLens and pkMood), the share a real building takes, eased
    function heroStep(dt) { const t = pkLens || pkMood || quiz || (sel != null && sel >= 0) ? 1 : 0, u = fabU.uHeroL; if (u.value === t) return false;
      u.value = RM.matches || Math.abs(t - u.value) < 0.01 ? t : u.value + (t - u.value) * (1 - Math.exp(-dt / 180)); return u.value !== t; }
    function pkStep(dt) {
      if (!pk || !pk.ready) return false; try { let anim = false; const U = pk.U, m = pk.gl.mesh;
      if (pkDark !== dark) { pkDark = dark; const C2 = !dark && PT.parks ? PT.parks : PK_COL[dark ? 'night' : 'paper'].map(h => RK ? '#' + richRGB(hex2rgb(h), RK.sat, RK.val, RK.green).map(v => Math.round(v).toString(16).padStart(2, '0')).join('') : h); pkU.uPkWater.value.set(LK.water); pkU.uPkLawn.value.set(C2[0]); pkU.uPkDeep.value.set(C2[1]); pkU.uPkPale.value.set(C2[2]); U.uTreeA.value.set(C2[3]); U.uTreeB.value.set(C2[4]); U.uPkWood.value.set(C2[5]); }   // (the richer colour of ?m3d-rich by day and ?m3d-night at night, as the places take theirs: placeCol)
      const tg = quiz ? 0 : 1, k0 = pk.k0 || 0; if (k0 !== tg) { pk.k0 = RM.matches ? tg : k0 < tg ? Math.min(tg, k0 + dt / 600) : Math.max(tg, k0 - dt / 300); anim = true; }
      const kg = pk.k0 * lerp(1, PK_FAR, smooth(Math.log(C.d), Math.log(PK_D[0]), Math.log(PK_D[1]))); pkU.uPkK.value = pkUL.uPkK.value = pkUF.uPkK.value = kg < 0.05 ? 0 : kg; pkU.uPkKeep.value = pkLens || pkMood ? 0.5 : 0.28;   // (from the whole bay the parks are faint and the places' own colours lead; full from the city-wide view in; below 0.05, none: the work skipped)
      U.uPkNow.value = now() - pk.t0; if (U.uPkNow.value - pk.bornLast < 480) { anim = true; pk.late = true; }
      if (pk.late && !moving) { pk.late = false; shadowDirty = true; }   // (new trees: their shadows drawn at rest, not while the map moves)
      if (pk.warming) return anim; const grow = fabU.uGrow.value; m.visible = grow > 0 && pk.n > 0; m.castShadow = Q.fabShadow;
      if (pk.dirty && !moving) pkFill();
      if (kNow() < FK0 * 0.75 || quiz) return anim;
      const fx = cur.cx, fz = cur.cz, R = Math.min(PK_R, fabU.uFocus.value.w), S = pk.P.CS; U.uFocus.value.set(fx, fz, R * 0.82, R);
      const i0 = Math.floor((fx - R) / S), i1 = Math.floor((fx + R) / S), j0 = Math.floor((fz - R) / S), j1 = Math.floor((fz + R) / S), ex = C.px, ez = C.pz, key = [i0, i1, j0, j1, Math.floor(ex / S), Math.floor(ez / S)].join(',');
      if (key !== pk.key && !rd.busy && !rbWait) { pk.key = key; const want = [], q = [];   // (a chunk's distance: from the middle of the view, or from under the camera where that is less: a low view looks at what is near it, too)
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const cx = (i + 0.5) * S, cz = (j + 0.5) * S, df = Math.hypot(cx - fx, cz - fz), d = Math.min(df, Math.hypot(cx - ex, cz - ez)), kk = i * 65536 + j; if (df > R + S * 0.7 || !pk.P.has(i, j)) continue; want.push([kk, d]); if (!pk.chunks.has(kk)) q.push({ k: kk, ix: i, iz: j, d }); }
        want.sort((a, b) => a[1] - b[1]); pk.want = want; pk.r = R; q.sort((a, b) => a.d - b.d); pk.queue = q; if (moving) pk.dirty = true; else pkFill();
        if (q.length && !pk.timer && !byFrame()) pk.timer = pumpT(pkPump); }
      return anim; } catch (e) { parksGiveUp(e); return false; }
    }
    // ---- life on the streets (js/map3d/street.js; ?m3d-street=off: none, a: the calm version; ?m3d-people=off, ?m3d-wires=off: without the one or the other): cars, crossings, street trees, lamp posts, people, Market Street's
    // tracks and streetcars, the trolleybus and streetcar wires. Nothing of it is asked for until the map first comes within ST_D[2] of the ground; then its plan and its chunks near the camera are
    // made a slice at a time by the shared pumps, and the few instanced meshes filled again when the camera has moved to other chunks. Seen only close in (uStK:
    // all of it within ST_D[0], none beyond ST_D[1], the far ones of it gone before: the shader). Still, so the map sleeps. It goes with the frame's last stage, the
    // first thing given up when frames run long (postDrop), and at the governor's first step. A failure anywhere leaves it out ----
    const ST_D = [10, 13, 40], ST_R = 12; let st = null, stBytes = null, stOff = qsv('street') === 'off' || !M3D.street;
    function stGiveUp(e) { ltDrop(lt); ltDrop(lb); console.warn('3D map, the life on the streets left out: ' + (e && e.stack || e)); stOff = true; const s = st; st = null; if (s) { const ms = [s.pts, s.trees && s.trees.mesh]; if (s.gl) { for (const k in s.gl.kinds) ms.push(s.gl.kinds[k].mesh); for (const k in s.gl.mats) s.gl.mats[k].dispose(); } if (s.trees) for (const k in s.trees.mats) s.trees.mats[k].dispose(); if (s.pts) s.pts.material.dispose(); for (const m of ms) if (m) { m.removeFromParent(); m.geometry.dispose(); } } shadowDirty = true; needs = true; kick(); }
    function stMake() { if (st || stOff) return st; st = { net: null, gl: null, trees: null, pts: null, U: { uPlace: fabU.uPlace, uTexW: fabU.uTexW, uStK: { value: 0 }, uStB: { value: 1 }, uStN: { value: M3D.street.FADE[0] * 0.72 - M3D.street.SOON }, uStCam: { value: new THREE.Vector3() }, uStPx: { value: new THREE.Vector3(1, 1, 1) } }, on: 0, chunks: new Map(), stale: new Set(), redo: null, kerbs: new Map(), queue: [], cj: null, want: [], see: -1, eye: [0, 0, 0, 0, 0, 0, 0, 0], fill: [0, 0, 0, 0, 0, 0, 0, 0], dark: null, state: 0, oak: null, asked: 0, dirty: false, shade: false, at: 0, made: 0, worst: 0, worstAt: '', n: {}, t: {} };
      st.gl = M3D.street.gl(THREE, st.U); for (const k in st.gl.kinds) landG.add(st.gl.kinds[k].mesh);
      const cap = M3D.street.CAPS.glow, g = new THREE.BufferGeometry(), c = col(LIGHTS.warm), T3 = new Float32Array(cap * 3); for (let i = 0; i < cap; i++) T3.set(c, i * 3); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(cap), 1)); g.setAttribute('tint', new THREE.BufferAttribute(T3, 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(cap * 4), 4)); g.setDrawRange(0, 0);
      st.pts = new THREE.Points(g, st.gl.glow(lightMat)); st.pts.frustumCulled = false; st.pts.renderOrder = 5; st.pts.visible = false; landG.add(st.pts); return st; }
    // the San Francisco centrelines, as the road paint's worker holds them: nine bytes a piece, in its text
    function stAsk() { st.asked = 1; const t0 = now(), go = (bytes, wires) => { if (dead || !st || st.net) return; st.marks = !(lanes && lanes.marks); if (!st.marks) lanes.whenMarks(() => { if (st) st.marks = true; needs = true; kick(); }); st.t.load = Math.round(now() - t0); stBytes = bytes; try {
        const flat = new Map(), G2 = 0.02;   // a landmark's plan at its true size: the squares of G2 its walls and floors cover up to 9 m high (a bridge over a street is not in its way)
        let job = null; const plan = (ic, stop) => { let p = flat.get(ic); if (p) return p; if (!job || job.ic !== ic) job = { ic, p: new Set(), q: 0 }; p = job.p; const g = arNow(ic) || ic.mesh.geometry, a = g.attributes.position.array, ix = g.index && g.index.array, m = ix ? ix.length : a.length / 3, k = ic.tk, v = ic.tv; for (let q = job.q; q < m; q += 3) { if (stop && !(q % 48) && now() > stop) { job.q = q; return null; } const [A, B, D] = [0, 1, 2].map(e => (ix ? ix[q + e] : q + e) * 3); if (Math.min(a[A + 1], a[B + 1], a[D + 1]) * v > 0.08 || Math.max(a[A + 1], a[B + 1], a[D + 1]) * v < 0.004) continue; const l = Math.max(Math.hypot(a[A] - a[B], a[A + 2] - a[B + 2]), Math.hypot(a[A] - a[D], a[A + 2] - a[D + 2]), Math.hypot(a[B] - a[D], a[B + 2] - a[D + 2])) * k, s = Math.min(200, Math.max(1, Math.ceil(l / G2 * 1.2))); for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, w = j / s, t = 1 - u - w; p.add(Math.round((a[A] * t + a[B] * u + a[D] * w) * k / G2) * 65536 + Math.round((a[A + 2] * t + a[B + 2] * u + a[D + 2] * w) * k / G2)); } } flat.set(ic, p); job = null; return p; };   // (stop: the time to leave off at, to go on from there when asked again)
        st.plan = plan; st.unplanned = b => icons.find(ic => { const R = ic.r * ic.tk * 1.5 + 0.2; return !flat.has(ic) && !lmFeet(ic) && ic.x + R > b[0] && ic.x - R < b[2] && ic.z + R > b[1] && ic.z - R < b[3]; });   // (a landmark by a box whose plan is not made yet: made a turn each before what stands there is, stPump)
        const lm = (x, z, r) => { for (const ic of icons) { const own = lmFeet(ic); if (own) { if (own(x, z, r)) return true; continue; } const dx = x - ic.x, dz = z - ic.z, R = ic.r * ic.tk * 1.5 + 0.1; if (Math.abs(dx) > R || Math.abs(dz) > R) continue; const p = plan(ic), i = Math.round(dx / G2), j = Math.round(dz / G2), e = Math.ceil(r / G2); for (let a = -e; a <= e; a++) for (let b = -e; b <= e; b++) if (p.has((i + a) * 65536 + j + b)) return true; } return false; };
        const hood = (x, z) => { const i = hoodAt(x, z); if (i >= 0 && inPolys(tiles[i].tops, x, z)) return i; const u = csUp(x, z); return u >= 0 ? u : u === -1 && i >= 0 && !csWet(x, z, 0, true) ? i : -1; };   // (Market Street runs in the gap between two places)
        const rowsUp = () => ROWS && !!fab.gen && !!(fab.gl && fab.gl.rows), house = (x, z, r) => rowsUp() && fab.gen.stands(x, z, r);
        const kerbs = function* (b) { const l = []; if (rowsUp()) for (let i = Math.floor(b[0] / CS); i <= Math.floor(b[2] / CS); i++) for (let j = Math.floor(b[1] / CS); j <= Math.floor(b[3] / CS); j++) { const k = i * 65536 + j; let t = st.kerbs.get(k); if (!t) st.kerbs.set(k, t = yield* fab.gen.kerbs(i, j)); for (let q = 0; q < t.length; q += FB.NT) if (t[q] > b[0] && t[q] < b[2] && t[q + 2] > b[1] && t[q + 2] < b[3]) l.push(t[q], t[q + 2]); } return l; };   // (the rows' street trees in a box, x and z of each; a chunk's are worked out once, and again when what they keep clear of has changed: stClear)
        st.net = M3D.street.make({ bytes, wires, lines: stLines, marks: stMarks, city: { left: 371, top: 804, unit: 600 }, hood, hAt, drawn, ground, strip: cityStrip, walks: cityWalks, get lots() { return (lt && lt.up) || (lb && lb.up) ? ltStreet : null; }, streets: () => roads && rd.net && rd.net.streets ? rd.net.streets() : [], motorways: () => roads && rd.net && rd.net.motorways ? rd.net.motorways() : [], gives: (x, z, ox, oz) => !!(lanes && lanes.marks) && rdGives(x, z, ox, oz),
          solid: (x, z, r) => (!!rb.gen && rb.gen.solid(x, z, r, true)) || house(x, z, r) || !!(M3D.twin && M3D.twin.clear && M3D.twin.clear(x, z, r)), house: ROWS ? house : null, kerbs: ROWS ? kerbs : null, thin: ROWS && FB ? FB.rowThin : null, model: lm, blocked: (x, z, r, trunk) => csWet(x, z, r, true) || (trunk !== 1 && trunk !== true && !!roads && roads.near(x, z, r, trunk || true)) || rdOver(x, z, r) < ground(x, z) + 0.06 || lm(x, z, r) || (!trunk && !!pk && !!pk.asked && pk.P.inPark(x, z, 0, false)) }); st.t.t0 = now(); pumpsGo(); needs = true; kick(); } catch (e) { stGiveUp(e); } };
      const wires = new Promise(ok => { const s = document.createElement('script'); s.src = 'js/map3d/wiredata.js'; s.onload = () => ok(M3D.wireData || null); s.onerror = () => { console.warn('3D map: the wires and tracks were not read'); ok(null); }; document.head.appendChild(s); });
      Promise.all([fetch('js/map3d/garden-worker.js').then(r => r.text()).then(t => { const s = atob(/atob\("([^"]+)"\)/.exec(t)[1]), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return M3D.tunnels ? M3D.tunnels.streets(b) : b; }).catch(e => { console.warn('3D map: the streets were not read: ' + e); return null; }), wires]).then(([b, wd]) => go(b, wd)); }
    const stLines = () => ROADS && (!M3D.roads || rd.dead || rd.far.some(f => f.a === 0)), stMarks = () => !!(st && st.marks && stLines()), stStage = n => (n.ready ? 1 : 0) + (n.out ? 1 : 0) + (n.full ? 1 : 0), stPlan = () => !st.net.ready || (stLines() && (!st.net.out || (!st.net.full && stMarks())));   // San Francisco's streets can be planned: its street paint made, and the ribbons of the big ones (or they failed, and its streets are all in the paint; with ?m3d-roads=off the ground paints none, so nothing stands there)
    const stClear = () => { st.chunks.clear(); st.stale.clear(); st.redo = null; st.kerbs.clear(); st.queue.length = 0; st.cj = null; st.see = -1; };
    // the rows' street trees may have changed where T.touches says (as csAgain's; lrAgain), and what stands on the streets keeps clear of them: the trees of the rows' squares touched are worked out again (stRedo, by the
    // pump), and the squares of the streets that ask after a tree that came or went are made again, each shown as it was until its new one is there (stale). The rest stay. ?m3d-street2=old: all of them, from nothing
    const stRows = T => { const D = ROWS && fab.gl && fab.gl.rows && M3D.rowData; if (!st || !D || !D.at) return; const hit = Object.keys(D.at).map(Number).filter(k => { const i = Math.round(k / 65536), j = k - i * 65536; return T.touches(i * CS, j * CS, (i + 1) * CS, (j + 1) * CS); });
      if (!hit.length) return; if (M3D.street.OLD2) return stClear(); const r = st.redo || { hit: new Set(), moved: [] }; for (const k of hit) if (st.kerbs.has(k)) r.hit.add(k); r.g = stRedo(r); st.redo = r; st.cj = null; st.see = -1; pumpsGo(); };
    function* stRedo(r) { const key = (a, q) => a[q] + ',' + a[q + 2]; for (const k of [...r.hit]) { const i = Math.round(k / 65536), was = st.kerbs.get(k) || [], is = yield* fab.gen.kerbs(i, k - i * 65536), n = FB.NT;
        for (const [a, b] of [[was, is], [is, was]]) { const l = new Set(); for (let q = 0; q < b.length; q += n) l.add(key(b, q)); for (let q = 0; q < a.length; q += n) if (!l.has(key(a, q))) r.moved.push(a[q], a[q + 2]); } st.kerbs.set(k, is); r.hit.delete(k); yield; }
      const seen = new Set(st.want.map(w => w[0])), M = r.moved; for (const k of [...st.chunks.keys()]) { const i = Math.round(k / 65536), b = st.net.box(i, k - i * 65536); let ask = false; if (b) for (let q = 0; q < M.length && !ask; q += 2) ask = M[q] > b[0] - 0.1 && M[q] < b[2] + 0.1 && M[q + 1] > b[1] - 0.1 && M[q + 1] < b[3] + 0.1; if (!ask) continue; if (seen.has(k)) st.stale.add(k); else { st.chunks.delete(k); st.stale.delete(k); } } }   // (the box as kerbs above reads it)
    const stNow = () => (cs && cs.shown ? 1 : 0) | (pk && pk.asked ? 2 : 0) | (roads ? 4 : 0) | (rb.gen ? 8 : 0);   // what the streets keep clear of, as far as it has come
    // ---- the parking lots (js/map3d/lots.js; ?m3d-lots=off: none, a: sparse cars and no lamps or palms, b, the default: fuller): the Las Vegas Strip's (lt; its data js/map3d/lotdata.js) and the Bay Area's (lb; js/map3d/lotdata-bay.js;
    // ?m3d-baylots=old: none of these), each asked for only when the camera is first over its city, near enough for the life on the streets, in whose squares and meshes the cars, the lamps and the trees stand. Cut to what stands there a slice at a
    // time in what a turn of stPump leaves, only while the camera is there, again when that changes (stStep). Then the squares of streets and of made-up houses and trees with a lot on them are made again (paved, road, above), and no others. None with
    // the older Strips (?m3d-vegaslow=old, ?m3d-vegas=old: the Strip's), with ?m3d-street=off, or without the real buildings they are cut to. A failure, also of their shader, leaves the lots out, the streets stay.
    // The Bay Area's are made lot by lot as the camera comes near them and let go again far behind it (lbNear), once the coast is all there, and the roads they are cut to (lbReady) ----
    let lt = null, lb = null, ltOff = qsv('lots') === 'off' || qsv('vegaslow') === 'old' || qsv('vegas') === 'old', lbOff = qsv('lots') === 'off' || qsv('baylots') === 'old'; const ltNow = () => lt && lt.here ? lt : lb && lb.here ? lb : null;   // (ltNow: those the camera is over)
    function ltDrop(l) { if (!l) return; if (l === lb) { lb = null; lbOff = true; } else { lt = null; ltOff = true; } const had = !l.bay && gn.up; if (l.gl) l.gl.dispose(); if (!l.bay) gnStop(true); if (st && st.gl.kinds.parked && !(lt && lt.gl) && !(lb && lb.gl)) { const m = st.gl.kinds.parked.mesh; m.removeFromParent(); m.geometry.dispose(); delete st.gl.kinds.parked; delete st.n.parked; } if (l.up) { const e = l.bay ? 1 : 0; ltTrees(ch => had || l.net.touches(ch.ix * CS - e, ch.iz * CS - e, (ch.ix + 1) * CS + e, (ch.iz + 1) * CS + e), l.bay); ltSquares(l); shadowDirty = true; needs = true; kick(); } }
    function ltGiveUp(e, l) { console.warn('3D map, the parking lots left out: ' + (e && e.stack || e)); ltDrop(l); }
    // the ground round them (js/map3d/lvground.js, its data js/map3d/lvgrounddata.js; ?m3d-lvground=old: none of it): asked for beside the lots, which do not wait for it; planned and baked once the lots are up and what it lies between is known (gnSettled), in the
    // same turns, a short step at a time (gnTurn), and again only if that changes; not before the airport is there, whose airfield goes over a corner of the Strip's southern place (lvCorner); its palms stand in the squares of streets with the lots' own (ltStreet), its shrubs in a mesh of its own, filled with the streets' (stFill). Only where every building it is laid round
    // is drawn (Q.fab: a slow phone leaves out half of them, or three in four), and not with the plain look; given back away from Las Vegas (lvAway, gnFree). A failure, also of its shaders, leaves the plain ground, the lots stay
    const gnOff = qsv('lvground') === 'old' || LOOK.v === '0', gnU = gnOff ? null : { map: { value: null }, size: { value: new THREE.Vector2(1, 1) }, at: { value: new THREE.Vector2() } };   // (gnU: its picture, as the lots read it too)
    const gn = { gl: null, net: null, go: null, up: false, asked: false, files: 0, bad: gnOff, key: -1, t0: 0, wake: 0, ms: 0, worst: 0, worstAt: '', took: 0, end: 0 };   // (gl: its programs and meshes, kept; net: what is planned, while it is; go: the plan being made; key: what stood there when it was)
    const gnHas = (x, z, r) => { try { return gn.up && gn.net.has(x, z, r); } catch (e) { return !!gnFail(e); } }, ltHas = (x, z, r) => lt.net.has(x, z, r) || gnHas(x, z, r), gnCell = (i, j) => { try { return gn.up ? gn.net.cell(i, j) : null; } catch (e) { return gnFail(e); } }, gnBox = (i, j) => { const g = gnCell(i, j); return g ? g.box : null; };
    const gnWant = () => !gn.bad && area.id === 'vegas' && Q.fab >= 1 && !!st, gnSettled = () => ((!COAST || csOff || !!(cs && cs.shown)) && (!ROADS || !M3D.roads || rd.dead || !!roads)) || now() - gn.t0 > 20000, gnBusy = () => !!gn.go && now() >= gn.wake;
    function gnStop(all) { const g = gn.go; gn.go = gn.plan = null; if (g) try { g.return(); } catch (e) {} if (all) { gn.up = false; gn.net = null; gn.key = -1; if (gn.gl) gn.gl.free(); } }
    function gnFree() { if (!gn.net && !gn.go) return; gnStop(true); if (st) { for (const ch of st.chunks.values()) if (ch.lot && ch.lot.grown) ch.lot.grown = null; st.n.shrub = 0; st.dirty = true; } shadowDirty = true; needs = true; }
    function gnDrop(e) { if (gn.bad) return; console.warn('3D map, the ground of the Strip left out: ' + (e && e.stack || e)); const had = gn.up; gn.bad = true; gnStop(true); if (gn.gl) { gn.gl.dispose(); gn.gl = null; } if (had && lt && lt.up) { ltTrees(() => true, false); ltSquares(lt); } if (had && st) st.stale = new Set([...st.stale, ...st.chunks.keys()]); shadowDirty = true; needs = true; kick(); }
    const gnFail = e => { setTimeout(() => gnDrop(e), 0); return null; };
    function gnAsk() { gn.asked = true; gn.t0 = now(); setTimeout(() => { if (!dead && !gn.net) { needs = true; kick(); } }, 20100); const come = () => { if (dead || ++gn.files < 2) return; if (M3D.lvGround && M3D.lvGroundData) { needs = true; kick(); } else gnDrop('its files hold nothing'); };
      for (const [k, src] of [['lvGroundData', 'js/map3d/lvgrounddata.js'], ['lvGround', 'js/map3d/lvground.js']]) lvFile(k, src, come, gnDrop); }   // (each on its own, not in a line with other files: one that hangs holds up nothing else)
    function* gnMake() { if (!gn.gl) { gn.gl = M3D.lvGround.gl(THREE, renderer, st.U, coarse, gnU); landG.add(gn.gl.mesh, gn.gl.shrubs); yield; } yield* gn.gl.warm(camera, scene); const net = gn.plan = M3D.lvGround.make(M3D.lvGroundData, Object.assign({ lots: lt.net.outlines, bake: gn.gl.bake, none: HOODS.length }, lt.env)); yield; yield* net.plan(); const q = yield* net.sheet(); yield; gn.gl.set(net, q); letGo(gn.gl.mesh.geometry, { name: 'strip ground' }); return net; }
    function gnStep() { // each frame of the streets': is there something to begin
      if (!gnWant()) { if (gn.net && area.id === 'vegas') gnFree(); else if (gn.go) gnStop(true); return; } if (!gn.asked && lt) gnAsk(); if (gn.go || gn.files < 2 || !st.over || !lt || !lt.up || lt.go || lvDue()) return; const key = stNow() & 13; if ((gn.net && gn.key === key) || !gnSettled()) return;
      gn.up = false; gn.key = key; gn.wake = gn.ms = gn.worst = 0; gn.t1 = now(); gn.go = gnMake(); pumpsGo(); }
    function gnTurn(stop) { if (gn.go) worked(); try { while (gn.go && now() < stop) { const t1 = now(), r = gn.go.next(), ms = now() - t1; gn.ms += ms; if (ms > gn.worst) { gn.worst = ms; gn.worstAt = gn.plan ? gn.plan.step : 'programs'; } if (r.done) { gn.go = gn.plan = null; gn.net = r.value; gn.up = true; gn.took = Math.round(now() - gn.t1); ltTrees(ch => ltOn(ch, lt), false); ltSquares(lt, ltStreet); gn.end = now() - t1 - ms; shadowDirty = true; needs = true; kick(); }
        else if (r.value) { gn.wake = now() + 12; setTimeout(() => { if (!dead) pumpsGo(); }, 13); break; } } } catch (e) { gn.go = null; if (renderer.getContext().isContextLost()) gnStop(true); else gnDrop(e); } }   // ('wait': the graphics card is not done yet; a lost context: again when it is back)
    const ltFail = (e, l) => { setTimeout(() => { if (l && (l === lt || l === lb)) ltGiveUp(e, l); }, 0); return null; };   // (in a turn of its own: it may come from inside a square being made, or a frame)
    const ltOf = i => { const l = i * M3D.street.CS > land.VEGAS_X ? lt : lb; return l && l.up ? l : null; }, ltStreet = { box: (i, j) => { const l = ltOf(i); try { if (!l) return null; if (l.bay) return l.net.lit(i, j); const a = l.net.box(i, j), b = gnBox(i, j); return a && b ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : a || b; } catch (e) { return ltFail(e, l); } }, owns: (x, z) => !!lb && lb.up && x < land.VEGAS_X && lb.net.owns(x, z), fill: (i, j) => { const l = ltOf(i); let o; try { o = l ? l.net.fill(i, j) : null; } catch (e) { return ltFail(e, l); } if (!l || l.bay) return o; const g = gnCell(i, j); return g && g.palm.length ? Object.assign(o || { lamp: [], palm: [], tree: [], glow: [], pool: [] }, { grown: g.palm }) : o; } };   // (what js/map3d/street.js asks of them)
    // a city's squares of houses and trees that `which` says, made again (as csAgain's: at the height they had grown to); and the squares of its streets with a lot on them, each shown as it was until its new one is there (as stRedo's; the Bay Area's: those the last lots made changed)
    const ltTrees = (which, bay) => { if (!fab.gen) return; for (const [k, ch] of [...fab.chunks]) if ((ch.ix * CS > land.VEGAS_X) !== !!bay && which(ch)) { (fab.keep || (fab.keep = new Map())).set(k, ch.g); fabDrop(k, ch); } fab.key = ''; fab.fresh = {}; };
    // Does a square of these hold something that stands on a lot now: a tree, by as much as it keeps off one when it is made (js/map3d/fabric.js; the Bay Area's a hair less, their lists are rounded); there also a made-up house, a container or a truck behind a shed, and the trees
    // of the lots' own islands that came or went. (In the city the records' own houses stand, and the lots are cut to them)
    const ltOn = (ch, l) => { const has = l.bay ? l.net.has : ltHas, near = (d, n, r) => { if (d) for (let q = 0; q < d.length; q += n) { const e = r(d, q); if (e >= 0 && has(d[q], d[q + 2], e)) return true; } return false; }; if (!l.bay) return near(ch.td, FB.NT, () => 0.03);
      if ((ch.t || ch.o) && ch.ln !== l.net.isles(ch.ix, ch.iz).length) return true; const tree = (d, q) => has(d[q], d[q + 2], 0.0198) && !l.net.isIsle(ch.ix, ch.iz, d[q], d[q + 2]) ? 0.0198 : -1; if (near(ch.td, FB.NT, tree) || near(ch.od, FB.NT, tree) || near(ch.bd, FB.NB, (d, q) => Math.min(0.9, Math.max(d[q + 4], d[q + 6]) / 2 - 0.0002))) return true;
      const d = ch.rd; if (d) for (let q = 0; q < d.length; q += FB.NR) { const k = Math.floor(d[q + 9]) >> 3 & 15; if (k !== 4 && k !== 5) continue; const c = Math.cos(d[q + 3]), e = Math.sin(d[q + 3]), l2 = d[q + 4] / 2; for (const u of [-0.8, 0, 0.8]) if (has(d[q] + u * l2 * c, d[q + 2] - u * l2 * e, d[q + 6] / 2 - 0.0002)) return true; } return false; };
    // the Bay Area's lots made, a turn of it: then the squares of houses the lots that came or went touch (l.wait: by number, true: made again whatever stands there, a lot went) are looked through, each only when no lot asked for is still to come on it, so that it is
    // made again once, not with every few lots. Its value: those to be made again
    function* lbGo(l) { yield* l.net.plan(); const N = l.net, hit = []; for (const [b, went] of N.moved) for (let i = Math.floor((b[0] - 1) / CS); i <= Math.floor((b[2] + 1) / CS); i++) for (let j = Math.floor((b[1] - 1) / CS); j <= Math.floor((b[3] + 1) / CS); j++) { const k = i * 65536 + j; l.wait.set(k, went || !!l.wait.get(k)); }
      for (const [k, went] of [...l.wait]) { yield; const i = Math.round(k / 65536), j = k - i * 65536; if (N.coming([i * CS - 1, j * CS - 1, (i + 1) * CS + 1, (j + 1) * CS + 1])) continue; l.wait.delete(k); const ch = fab.chunks.get(k); if (went || (ch && ltOn(ch, l)) || (fab.half && fab.half.k === k)) hit.push(k); } return hit; }
    const ltSquares = (l, net = l.net) => { if (!st || !st.net) return; const seen = new Set(st.want.map(w => w[0])), on = l.bay && l.up && l === lb ? k => l.net.fresh.has(k) : k => { const i = Math.round(k / 65536); return !!net.box(i, k - i * 65536); }; for (const [k, ch] of [...st.chunks]) if ((ch.ix * M3D.street.CS > land.VEGAS_X) !== !!l.bay && ((ch.lot && !(l === lb && l.up)) || on(k))) { if (seen.has(k)) st.stale.add(k); else { st.chunks.delete(k); st.stale.delete(k); } } if (st.cj && on(st.cj.k)) st.cj = null; st.see = -1; pumpsGo(); };
    function ltAsk(bay) { const l = { bay, net: null, gl: null, go: null, up: false, ms: 0, n: 0, wait: new Map() }, data = bay ? 'lotBay' : 'lotData', make = bay ? lbMake : ltMake, t0 = now(); if (bay) lb = l; else lt = l; if (M3D.lots && M3D[data]) return void make(t0); const add = (src, last) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onerror = () => { if ((l === lt || l === lb) && !dead) ltGiveUp(src + ' did not load', l); }; if (last) s.onload = () => { if (!dead && (l === lt || l === lb) && st) make(t0); }; document.head.appendChild(s); };
      if (!M3D[data]) add(bay ? 'js/map3d/lotdata-bay.js' : 'js/map3d/lotdata.js', !!M3D.lots); if (!M3D.lots) add('js/map3d/lots.js', true); }
    const ltDraw = (l, t0) => { l.gl = M3D.lots.gl(THREE, st.U, l.bay ? null : gnU); landG.add(l.gl.mesh); if (!st.gl.kinds.parked) landG.add(st.gl.parked()); l.t0 = t0; if (!l.bay) ltPlan(l); needs = true; kick(); };
    // the Bay Area's: what the ground is at a point, and what no lot lies on there
    const lbReady = () => !!rb.gen && (!FB || !!fab.gen) && !!st.net && st.net.ready && (!ROADS || stLines()) && (!COAST || csOff || !!(cs && cs.on && cs.k >= 9)) && (!roads || !!(rd.net && rd.net.ready)) && (!PARKS || pkOff || !!(pk && pk.asked));
    function lbMake(t0) { const l = lb; try { const near = icons.filter(ic => ic.x < land.VEGAS_X), feet = near.filter(ic => lmFeet(ic)), stand = near.filter(ic => !lmFeet(ic)), place = (x, z) => { const i = hoodAt(x, z); if (i >= 0 && inPolys(tiles[i].tops, x, z)) return csWet(x, z, 0, true) ? -1 : i; const u = csUp(x, z); return u >= 0 ? u : -1; };
      // San Francisco's painted streets with their sidewalks: a ring round each piece of a centreline, as wide as the ground's paint makes it (js/map3d/garden-worker.js widen, js/map3d/fabric.js streets: .157 / 1.5 from the middle); filed by square
      // (M3D.packed, js/map3d/land.js: the bytes and, by square, which pieces touch it; a piece's ring made when it is asked for. ?m3d-phone=old: every ring kept, in every square's list)
      const PK = M3D.packed, h8 = 1 / Math.cos(Math.PI / 8), D = M3D.rowData || {}, WB = [], WL = PK && PK.lists(), wAt = [0, 0, 0, 0, 0], wBox = [0, 0, 0, 0], NOWAY = 1e8;
      const way = k => { const b = WB[Math.floor(k / NOWAY)], i = k % NOWAY; const ax = 371 + (b[i] | b[i + 1] << 8) / 600, az = 804 + (b[i + 2] | b[i + 3] << 8) / 600, bx = 371 + (b[i + 4] | b[i + 5] << 8) / 600, bz = 804 + (b[i + 6] | b[i + 7] << 8) / 600, c = b[i + 8], w = .1067 + (c === 3 ? .012 : c === 4 ? .006 : 0); wAt[0] = ax; wAt[1] = az; wAt[2] = bx; wAt[3] = bz; wAt[4] = w; wBox[0] = Math.min(ax, bx) - w; wBox[1] = Math.min(az, bz) - w; wBox[2] = Math.max(ax, bx) + w; wBox[3] = Math.max(az, bz) + w; return wBox; };
      const wayRing = k => { way(k); const [ax, az, bx, bz, w] = wAt, a = Math.atan2(bz - az, bx - ax), r = []; for (const [x, z, t] of [[bx, bz, a], [ax, az, a + Math.PI]]) for (const e of [-3, -1, 1, 3]) r.push([x + Math.cos(t + e * Math.PI / 8) * w * h8, z + Math.sin(t + e * Math.PI / 8) * w * h8]); return r; };
      const ways = new Map(), put = PK ? b => { const f = WB.push(b) - 1; for (let i = 0; i + 8 < b.length; i += 9) { const o = way(f * NOWAY + i); if (wAt[0] === wAt[2] && wAt[1] === wAt[3]) continue; for (let x = Math.floor(o[0]); x <= Math.floor(o[2]); x++) for (let z = Math.floor(o[1]); z <= Math.floor(o[3]); z++) WL.add(x * 65536 + z, f * NOWAY + i); } } : b => { for (let i = 0; i + 8 < b.length; i += 9) { const g = q => 371 + (b[i + q] | b[i + q + 1] << 8) / 600, k = q => 804 + (b[i + q] | b[i + q + 1] << 8) / 600, ax = g(0), az = k(2), bx = g(4), bz = k(6), n = Math.hypot(bx - ax, bz - az); if (!n) continue; const c = b[i + 8], w = .1067 + (c === 3 ? .012 : c === 4 ? .006 : 0), a = Math.atan2(bz - az, bx - ax), r = []; for (const [x, z, t] of [[bx, bz, a], [ax, az, a + Math.PI]]) for (const e of [-3, -1, 1, 3]) r.push([x + Math.cos(t + e * Math.PI / 8) * w * h8, z + Math.sin(t + e * Math.PI / 8) * w * h8]);
        const o = { r, b: [Math.min(ax, bx) - w, Math.min(az, bz) - w, Math.max(ax, bx) + w, Math.max(az, bz) + w] }; for (let x = Math.floor(o.b[0]); x <= Math.floor(o.b[2]); x++) for (let z = Math.floor(o.b[1]); z <= Math.floor(o.b[3]); z++) { const q = x * 65536 + z; if (ways.has(q)) ways.get(q).push(o); else ways.set(q, [o]); } } };
      if (stBytes) put(stBytes); if (D.isles) put(Uint8Array.from(atob(D.isles.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); if (WL) for (const _ of WL.pack()); const oak = OAKST ? M3D.street.oakRings() : [];
      const streets = b => { const out = new Set(); for (let x = Math.floor(b[0]); x <= Math.floor(b[2]); x++) for (let z = Math.floor(b[1]); z <= Math.floor(b[3]); z++) if (WL) { for (let e = WL.at(x * 65536 + z); e; e = WL.next(e)) { const k = WL.ref(e); if (out.has(k)) continue; const o = way(k); if (o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]) out.add(k); } } else for (const o of ways.get(x * 65536 + z) || []) if (o.b[0] < b[2] && o.b[2] > b[0] && o.b[1] < b[3] && o.b[3] > b[1]) out.add(o.r); return [...out].map(WL ? wayRing : r => r).concat(oak.filter(r => r.some(p => p[0] > b[0]) && r.some(p => p[0] < b[2]) && r.some(p => p[1] > b[1]) && r.some(p => p[1] < b[3]))); };
      const rem = csOff || !cs ? null : cs.C._made.rem, cuts = rem && { fine: new Set(rem.fine), tile: new Set(rem.tile) }, none = new Set();
      l.net = M3D.lots.make(M3D.lotBay, { tops: [], ways: [], hAt, place, streets, built: b => rb.gen.within(b), homes: function* (b) { return ROWS && fab.gen && fab.gl && fab.gl.rows ? yield* fab.gen.homes(b) : []; }, solid: (x, z, r) => !!rb.gen && rb.gen.solid(x, z, r, true), tris: ltTris(stand),
        land: i => { const f = tiles[i].fine && fineS, S = f || tileS, q = f ? tiles[i].fine : tiles[i]; return S && S.idx && S.kind ? { pos: S.pos, idx: S.idx, kind: S.kind, i0: q.i0, i1: q.i1, cut: cuts ? f ? cuts.fine : cuts.tile : none } : null; },
        shore: () => { const M = !csOff && cs && cs.C._made; return M ? { P: M.P, kind: M.kind, vp: M.vp, parts: M.parts, top: 13, lift: i => liftV[i] || 0, lists: (function* () { const { wide, len2 } = M3D.coast; for (const s of M.squares) if (len2(s.top)) yield Object.assign({ laid: true }, wide(M, s.top)); if (len2(M.mid)) yield wide(M, M.mid); for (const s of M.squares) if (len2(s.idx)) yield wide(M, s.idx); })() } : null; },
        grid: i => { const L = RL && RL.has(i) && RL.lattices[i]; return L ? { S: L.S, x0: L.x0, z0: L.z0 } : null; }, square: CS, quiet: (x, z) => { const i = hoodAt(x, z); return x > 480 || (i >= 0 && HOODS[i].region !== 'sf'); }, raised: (x, z) => csUp(x, z) >= 0 && ![0, 1, 2, 3, 4, 5, 6, 7].some(k => { const p = x + .15 * Math.cos(k * Math.PI / 4), q = z + .15 * Math.sin(k * Math.PI / 4), i = hoodAt(p, q); return i >= 0 && inPolys(tiles[i].tops, p, q); }), paved: (x, z) => cs && cs.shown && cs.C.pavedUp ? cs.C.pavedUp(x, z) : 0, palms: (x, z) => M3D.street.embarcadero(x, z, .75), road: rdNear, wet: (x, z, r) => csWet(x, z, r, true),
        shut: (x, z, r, i) => rdNear(x, z, r) || csWet(x, z, r, true) || rdOver(x, z, r) < Infinity || !!csSand(x, z) || M3D.street.lakeside(x, z, r) || (!!pk && !!pk.asked && pk.P.inPark(x, z, r, i)) || feet.some(ic => lmFeet(ic)(x, z, r)) });
      ltDraw(l, t0); } catch (e) { ltGiveUp(e, l); } }
    // which of the Bay Area's lots are in the picture (drawn, once made) or near it (made next, the nearest first), when the camera has moved or more are made. How far they are made: twice as far as the camera is from the ground it looks at; those made are drawn as far as the houses are, which gave way to them; and those out of the houses' reach by two of their squares are let go
    function lbNear(c) { const e = lb.eye || (lb.eye = []), v = [c.px, c.py, c.pz, c.fx, c.fy, c.fz, W, H, dark && M3D.lots.night2]; if (v.every((q, i) => q === e[i])) return; lb.eye = v; const B = lb.net.lie, far = Math.max(20, c.d * 2), reach = fabU.uFocus.value.w, off = b => Math.hypot(Math.max(0, b[0] - cur.cx, cur.cx - b[2]), Math.max(0, b[1] - cur.cz, cur.cz - b[3])), w = W / 2 / c.g, y = -c.py * c.fy + 0.1, L = [], in1 = new Set(); for (let n = 0; n < B.length; n++) { const b = B[n], x0 = b[0] - c.px, x1 = b[2] - c.px, z0 = b[1] - c.pz, z1 = b[3] - c.pz, d = Math.hypot(Math.max(0, x0, -x1), Math.max(0, z0, -z1)); if (d > far && !(lb.net.made(n) && off(b) < reach)) continue;
        const most = (fx, fz) => Math.max(x0 * fx, x1 * fx) + Math.max(z0 * fz, z1 * fz), seen = most(c.fx, c.fz) + y >= 0 && most(c.fx * w - c.rx, c.fz * w - c.rz) + y * w + 0.1 >= 0 && most(c.fx * w + c.rx, c.fz * w + c.rz) + y * w + 0.1 >= 0; if (seen) in1.add(n); if (d > far) continue; if (seen || Math.hypot((b[0] + b[2]) / 2 - cur.cx, (b[1] + b[3]) / 2 - cur.cz) < 5) L.push([Math.hypot((b[0] + b[2]) / 2 - cur.cx, (b[1] + b[3]) / 2 - cur.cz), n]); }
      L.sort((p, q) => p[0] - q[0]); lb.n = lb.up ? lb.gl.pick(n => in1.has(n), v[8]) : 0; const want = new Set(L.map(q => q[1])), more = lb.net.ask([...want], n => !want.has(n) && off(B[n]) > reach + 2 * CS) || lb.wait.size > 0; if (more && !lb.go) ltPlan(lb); else if (!more && !lb.go) lb.up = true; }
    // the triangles, seen from above, of what these landmarks' models have from the ground to 11 m over it, in a box; a null after every thousand looked at: a turn may end there
    const ltTris = list => { let n = 0; return function* (b) { for (const ic of list) { const g = ic.geometry || ic.mesh.geometry, B = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), k = ic.tk, v = ic.tv; if (ic.x + B.max.x * k < b[0] || ic.x + B.min.x * k > b[2] || ic.z + B.max.z * k < b[1] || ic.z + B.min.z * k > b[3]) continue; const G = arNow(ic) || g, P = G.attributes.position.array, I = G.index && G.index.array, m = I ? I.length : P.length / 3;
      for (let q = 0; q < m; q += 3) { if (!(++n & 1023)) yield null; const A = (I ? I[q] : q) * 3, C = (I ? I[q + 1] : q + 1) * 3, D = (I ? I[q + 2] : q + 2) * 3; if (Math.min(P[A + 1], P[C + 1], P[D + 1]) * v > 0.08 || Math.max(P[A + 1], P[C + 1], P[D + 1]) * v < -0.002) continue; const t = [ic.x + P[A] * k, ic.z + P[A + 2] * k, ic.x + P[C] * k, ic.z + P[C + 2] * k, ic.x + P[D] * k, ic.z + P[D + 2] * k]; if (Math.max(t[0], t[2], t[4]) > b[0] && Math.min(t[0], t[2], t[4]) < b[2] && Math.max(t[1], t[3], t[5]) > b[1] && Math.min(t[1], t[3], t[5]) < b[3]) yield t; } } }; };
    // the same models whole, at every height: put(x, y, z, x, y, z, x, y, z) for each triangle; a turn may end after every 256
    function* ltOver(list, b, put) { let n = 0; for (const ic of list) { yield; const g = ic.geometry || ic.mesh.geometry, B = g.boundingBox || (g.computeBoundingBox(), g.boundingBox), k = ic.tk, v = ic.tv, y = ic.y; if (ic.x + B.max.x * k < b[0] || ic.x + B.min.x * k > b[2] || ic.z + B.max.z * k < b[1] || ic.z + B.min.z * k > b[3]) continue; const G = arNow(ic) || g, P = G.attributes.position.array, I = G.index && G.index.array, m = I ? I.length : P.length / 3;
      for (let q = 0; q < m; q += 3) { if (!(++n & 255)) yield; const A = (I ? I[q] : q) * 3, C = (I ? I[q + 1] : q + 1) * 3, D = (I ? I[q + 2] : q + 2) * 3; put(ic.x + P[A] * k, y + P[A + 1] * v, ic.z + P[A + 2] * k, ic.x + P[C] * k, y + P[C + 1] * v, ic.z + P[C + 2] * k, ic.x + P[D] * k, y + P[D + 1] * v, ic.z + P[D + 2] * k); } } }
    // the piece of airfield laid over the Strip's southern place (js/map3d/icons-lv3.js corner: the last of the floor's triangles, userData.own), as ltTris gives a model's: for the ground's plan it is built on, so none of its gravel, drives, palms and shrubs lie on a runway, a taxiway or an apron there
    function* lvCorner() { const g = M3D.lvLate && lvFloor && !lvFloor.plain && lvFloor.geometry, own = g && g.userData.own; if (!own) return; const P = g.attributes.position.array, I = g.index.array; for (let q = own; q < I.length; q += 3) { yield null; yield [0, 1, 2].flatMap(k => [P[I[q + k] * 3], P[I[q + k] * 3 + 2]]); } }
    function ltMake(t0) { const l = lt; try { const lv = HOODS.map((h, i) => i).filter(i => HOODS[i].cx > land.VEGAS_X), away = icons.filter(ic => ic.x > land.VEGAS_X);
      // the hotels' models (ltTris), and of the Strip's own streets what is not in
      // the lines of ways: the banks they lie on where they climb from one block to the next, the corners where two of them meet
      const ways = M3D.lvWays ? M3D.lvWays() : [], inWay = (x, z) => ways.some(w => w.some((b, i) => { if (!i) return false; const a = w[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < Math.max(a[2], b[2]) + 0.004; }));
      let n = 0; const models = ltTris(away), tris = function* (b) { yield* models(b);
        for (const p of cityParts) { const g = p.geometry, B = g.boundingBox || (g.computeBoundingBox(), g.boundingBox); if (!p.land || p.near || B.max.x < b[0] || B.min.x > b[2] || B.max.z < b[1] || B.min.z > b[3]) continue; const P = g.attributes.position.array, I = g.index && g.index.array, m = I ? I.length : P.length / 3; for (let q = 0; q < m; q += 3) { if (!(++n & 15)) yield null; const A = (I ? I[q] : q) * 3, C = (I ? I[q + 1] : q + 1) * 3, D = (I ? I[q + 2] : q + 2) * 3, t = [P[A], P[A + 2], P[C], P[C + 2], P[D], P[D + 2]]; if (Math.max(t[0], t[2], t[4]) > b[0] && Math.min(t[0], t[2], t[4]) < b[2] && Math.max(t[1], t[3], t[5]) > b[1] && Math.min(t[1], t[3], t[5]) < b[3] && !(inWay(t[0], t[1]) && inWay(t[2], t[3]) && inWay(t[4], t[5]))) yield t; } } };
      const env = { tops: lv.map(i => [i, tiles[i].tops]), hAt, built: b => rb.gen.within(b), solid: (x, z, r) => !!rb.gen && rb.gen.solid(x, z, r, true), tris, ways, road: rdNear, wet: (x, z, r) => csWet(x, z, r, true) }; lt.net = M3D.lots.make(M3D.lotData, env); lt.env = Object.assign({ wall: (x, z, r) => { if (!env.solid(x, z, r)) return 0; let far = r; for (const g of env.built([x - r, z - r, x + r, z + r])) for (const p of g) far = Math.max(far, Math.hypot(p[0] - x, p[1] - z)); return rb.gen.top(x, z, far); }, over: function* (b, put) { yield* ltOver(away, b, put); yield* ltOver(cityParts.filter(p => !p.near && p.geometry.attributes.position).map(p => ({ geometry: p.geometry, x: 0, z: 0, y: 0, tk: 1, tv: 1 })), b, put); } }, env, { tris: function* (b) { yield* tris(b); yield* lvCorner(); } });
      ltDraw(l, t0); } catch (e) { ltGiveUp(e, l); } }
    const ltPlan = l => { l.go = l.bay ? lbGo(l) : l.net.plan(); if (!l.bay) l.ms = 0; pumpsGo(); }, ltBusy = () => { const l = ltNow(); return !!(l && l.go); }, ltDue = () => !!(st && rb.gen && ((st.over && !ltOff && !(lt && lt.up && !lt.go)) || (st.bay && !lbOff && !(lb && lb.up && !lb.go && lb.eye))));   // (ltDue: over a city, and its lots not there yet, or not as they will be)
    function ltTurn(stop) { const l = ltNow(); try { while (l && l.go && now() < stop) { const t1 = now(), r = l.go.next(), ms = now() - t1; l.ms += ms; l.worst = Math.max(l.worst || 0, ms);
        if (r.done) { const was = l.up; l.go = null; l.gl.set(l.net); l.up = true; l.took = Math.round(now() - l.t0); l.eye = null; if (l.bay) { const hit = new Set(r.value); if (!was) for (const [k, ch] of fab.chunks) if ((ch.t || ch.o) && ch.ix * CS < land.VEGAS_X && !l.wait.has(k) && ch.ln !== l.net.isles(ch.ix, ch.iz).length) hit.add(k); if (hit.size) ltTrees(ch => hit.has(ch.ix * 65536 + ch.iz), true); } else ltTrees(ch => ltOn(ch, l), false); ltSquares(l); l.end = Math.max(l.bay && l.end || 0, now() - t1); shadowDirty = true; needs = true; kick(); } } } catch (e) { ltGiveUp(e, l); } }
    const ltSays = l => l ? Object.assign({ up: !!l.up && !l.go, ms: Math.round(l.ms), worstMs: +(l.worst || 0).toFixed(1), endMs: +(l.end || 0).toFixed(1), took: l.took, near: +st.U.uStN.value.toFixed(2) }, l.net && { lots: l.net.lots, traps: l.net.traps, rows: l.net.rows, stalls: l.net.stalls, cars: l.net.cars, lamps: l.net.lamps, palms: l.net.palms }, l.net && l.bay && { trees: l.net.trees, seen: l.n }, !l.bay && gn.net && { ground: Object.assign({ up: gn.up, took: gn.took, ms: Math.round(gn.ms), worstMs: +gn.worst.toFixed(1), worstAt: gn.worstAt, endMs: +gn.end.toFixed(1) }, ...['segs', 'fills', 'palms', 'shrubs', 'waters', 'stubs', 'under', 'crowns', 'mended'].map(k => ({ [k]: gn.net[k] }))) }) : null;
    const stWork = () => !!(st && st.net && ((!moving && (st.oak || stPlan() || ltBusy() || gnBusy())) || (st.net.ready && (st.redo || st.cj || st.queue.length))));
    function stTook(t1, what) { const ms = now() - t1; if (ms > st.worst) { st.worst = ms; st.worstAt = what; } }
    const ST_OAK = [516, 822, 529, 835];   // the box of downtown Oakland's grid (js/map3d/street.js OAK)
    function stPump(end) { if (!stWork() || dead || lvHolds()) return; const stop = end || now() + 4; stTurn(stop); if (st && st.net && !moving) { if (ltBusy()) ltTurn(stop); else if (gnBusy()) gnTurn(stop); } }   // (the lots have what the streets leave of a turn)
    function stTurn(stop) { let made = false; try {
        while ((st.oak || stPlan()) && !moving && now() < stop) { const t1 = now(), was = st.net.ready, stage = stStage(st.net), ic = (!was || st.oak) && st.unplanned(ST_OAK); if (ic) { st.plan(ic, t1 + 1.5); stTook(t1, 'landmark ' + ic.id); continue; }
          if (!was && !st.state) st.state = stNow() | 16; const o = st.oak; if (was && o ? !o.next().done : (st.net.plan.next(), stStage(st.net) === stage)) { stTook(t1, !was || o ? 'oakland' : 'survey'); continue; }   // (16: begun; Oakland's streets are cut by what has come by then, and laid again if more comes: stStep)
          stTook(t1, !was || o ? 'oakland' : 'survey'); if (was && o) st.oak = null; else st.t[st.net.full ? 'full' : 'plan'] = Math.round(now() - st.t.t0); stClear(); needs = true; kick(); return; }
        while (st.redo && now() < stop) { const t1 = now(), done = st.redo.g.next().done; stTook(t1, 'trees'); if (done) { st.redo = null; st.see = -1; needs = true; kick(); } } if (st.redo) return;
        while (st.net.ready && (st.cj || st.queue.length) && now() < stop) { const t1 = now(); if (!st.cj) { const q = st.queue[0], b = st.net.box(q.ix, q.iz), ic = b && st.unplanned(b); if (ic) { st.plan(ic, t1 + 1.5); stTook(t1, 'landmark ' + ic.id); continue; } st.queue.shift(); if (st.chunks.has(q.k) && !st.stale.has(q.k)) continue; st.cj = { k: q.k, g: st.net.chunk(q.ix, q.iz) }; }
          const r = st.cj.g.next(); stTook(t1, 'square'); if (r.done) { st.chunks.set(st.cj.k, r.value); st.stale.delete(st.cj.k); st.cj = null; st.made++; made = true; } } } catch (e) { return void stGiveUp(e); }
      if (made) { st.dirty = st.shade = true; needs = true; kick(); } }
    function stFill(c) { const t0 = now(), P = { car: [], tram: [], lamp: [], palm: [], people: [], mark: [], tree: [] }, roads = [], pools = [], cones = [], wires = [], S = M3D.street, F0 = S.FADE[0] * 0.72, F1 = S.FADE[1], per = k => k === 'mark' ? S.NM : S.NS; let ng = 0; const pa = st.pts.geometry.attributes, cap = S.CAPS.glow, glows = G => { for (let q = 0; q < G.length && ng < cap; q += 8, ng++) { pa.position.setXYZ(ng, G[q], G[q + 1], G[q + 2]); pa.aA.setXYZ(ng, G[q + 3], G[q + 4], G[q + 6]); pa.size.setX(ng, 0.085 * G[q + 5]); } };
      { const B = st.net.beds, l = []; for (let q = 0; q < B.length; q += S.NM) if (Math.hypot(B[q] - c.px, B[q + 2] - c.pz) < S.BED[1] + 2) for (let e = 0; e < S.NM; e++) l.push(B[q + e]); if (l.length) P.mark.push([Float32Array.from(l), l.length / S.NM]); }
      const cars = (m, d, less) => { const lim = (d - ST_MOVE - F0) / (F1 - F0) + less; let a = 0, b = m.length; while (a < b) { const q = (a + b) >> 1; if (m[q] >= lim) a = q + 1; else b = q; } return a; };   // (those of a chunk still drawn at its distance, or after the camera's next ST_MOVE: the first of its list)
      // (of a square's things (of the people by night, not those of the quiet streets), those in the picture or so near its edge that ST_MOVE of a way or ST_TURN of a turn, after which this is done again, could bring them in; and of the cars and the people, those still drawn as far off as they are)
      const w = W / 2 / c.g, h = H / 2 / c.g, ey = c.py / (c.vex || 1), M = ST_MOVE + ST_TURN * F1 + 0.15, Mw = M * Math.hypot(w, 1), Mh = M * Math.hypot(h, 1), seen = (a, i) => { const x = a[i] - c.px, y = a[i + 1] - ey, z = a[i + 2] - c.pz, f = x * c.fx + y * c.fy + z * c.fz, s = x * c.rx + z * c.rz, u = x * c.ux + y * c.uy + z * c.uz; return f > 0 && f * w + Mw > Math.abs(s) && f * h + Mh > Math.abs(u); };
      const near = (a, i) => { if (!seen(a, i)) return false; const p = a[i + 11], f = p - Math.floor(p), e = lerp(F0, F1, Math.min(1, (f >= 0.5 ? f - 0.5 : f) / 0.449)) + ST_MOVE; return (a[i] - c.px) ** 2 + (a[i + 2] - c.pz) ** 2 + (a[i + 1] - ey) ** 2 < e * e; };
      let less = 0; for (; less < 1; less += 0.04) { let n = 0; for (const [k, d] of st.want) { const ch = st.chunks.get(k); if (ch) n += cars(ch.rank, d, less); } if (n <= S.CAPS.car) break; }   // (more than there is room for: fewer everywhere, not none in the last chunks)
      for (const [k, d] of st.want) { const ch = st.chunks.get(k); if (!ch) continue; const n = cars(ch.rank, d, less); if (n) P.car.push([ch.car, n]); if (n && dark && GLO && !st.over) { const b = st.gl.beams(ch.car, n); if (b.length) cones.push([b, b.length / S.NM]); } for (const q of ['tram', 'lamp', 'palm', 'mark']) if (ch[q].length) P[q].push([ch[q], ch[q].length / per(q)]); if (ch.road.length) roads.push([ch.road, ch.road.length / S.NM]); if (d < F1 && ch.people.length) P.people.push([ch.people, ch.people.length / S.NS]); if (d < F1 && ch.wire.length) wires.push([ch.wire, ch.wire.length / S.NM]); if (dark && ch.pool.length) pools.push([ch.pool, ch.pool.length / S.NM]); if (ch.tree.length) { const t = ch.tree, l = new Float32Array(t.length); let m = 0; for (let q = 0; q < t.length; q += S.NT) if (seen(t, q)) { l.set(t.subarray(q, q + S.NT), m); m += S.NT; } if (m) P.tree.push({ t: l.subarray(0, m), n: m / S.NT, born: -1e9 }); }
        if (dark) glows(ch.glow); }
      P.mark.unshift(...roads); P.mark.push(...pools, ...wires, ...cones);
      // (the parking lots' lamps and palms after all of the streets', in what room there is; their cars: stParked)
      if (ltNow() && ltNow().up) for (const [k] of st.want) { const ch = st.chunks.get(k), o = ch && ch.lot; if (!o) continue; for (const q of ['lamp', 'palm']) { const l = dark && q === 'lamp' && o.lampN || o[q]; if (l.length) P[q].push([l, l.length / S.NS]); } if (o.tree.length) { const t = o.tree, l = new Float32Array(t.length); let m = 0; for (let q = 0; q < t.length; q += S.NT) if (seen(t, q)) { l.set(t.subarray(q, q + S.NT), m); m += S.NT; } if (m) P.tree.push({ t: l.subarray(0, m), n: m / S.NT, born: -1e9 }); } if (dark && o.pool.length) P.mark.push([o.pool, o.pool.length / S.NM]); if (dark) glows(o.glow); }
      if (gn.up) for (const [k] of st.want) { const ch = st.chunks.get(k), a = ch && ch.lot && ch.lot.grown; if (a) P.palm.push([a, a.length / S.NS]); }   // (the ground's own palms last of all: where there is not room for all, on a wide screen, it is they that go, not the lots')
      if (gn.up) try { const l = []; for (const [k] of st.want) { const i = Math.round(k / 65536), g = gn.net.cell(i, k - i * 65536); if (g && g.shrub.length) l.push(g.shrub); } st.n.shrub = gn.gl.fill(l, { x: c.px, y: ey, z: c.pz }, seen); } catch (e) { gnFail(e); }   // (the shrubs of the ground round them)
      for (const k in P) if (st.gl.kinds[k]) st.n[k] = st.gl.fill(k, P[k], k === 'mark' ? null : k === 'people' && dark ? (a, i) => a[i + 11] - Math.floor(a[i + 11]) < 0.5 && near(a, i) : near); st.pts.geometry.setDrawRange(0, st.n.glow = ng); pa.position.needsUpdate = pa.aA.needsUpdate = pa.size.needsUpdate = true;   // (a ribbon's asphalt first, whichever square it is in: under the tracks on it; the pools of light over them, the wires over all)
      if (!st.trees && pk && pk.ready && M3D.parks) { st.TU = Object.assign({}, pk.U, { uGrow: st.U.uStK, uFocus: { value: new THREE.Vector4() }, uPkNow: { value: 0 } }); st.trees = M3D.parks.gl(THREE, st.TU, S.CAPS.tree); landG.add(st.trees.mesh); } if (st.trees) st.n.tree = st.trees.fill(P.tree);
      st.dirty = false; st.at = now(); st.fillMs = Math.max(st.fillMs || 0, st.at - t0); stTook(t0, 'fill'); if (st.shade) { st.shade = false; shadowDirty = true; } if (st.chunks.size > 900) { const keep = new Set(st.want.map(w => w[0])); for (const k of [...st.chunks.keys()]) if (!keep.has(k)) st.chunks.delete(k); } }
    // the cars on the parking lots, in a mesh of their own: filled in the very frame that shows it, each time the camera has moved or a place has risen or sunk (stStep), so no margin is kept for a way or a turn to come, and all the
    // room in it goes to cars in the picture, the nearest first. How far off the last of them stands is uStN: any further off are painted on the asphalt instead (here and in both shaders). They come from the lots themselves (js/map3d/lots.js
    // parked), not from the squares of streets, which may be made some frames later: a stall in the picture is never without its car, one kind or the other
    function stParked(lt, c, up) { const S = M3D.street, F = S.FADE[0] * 0.72 - S.SOON, room = S.CAPS.parked, n = S.NS, v = c.vex || 1, w = W / 2 / c.g, h = H / 2 / c.g, Mw = ST_CAR * Math.hypot(w, 1), Mh = ST_CAR * Math.hypot(h, 1), L = []; let m = 0, k = 0, q = 0, R = F * F;
      for (let i = Math.floor((c.px - F) / S.CS); i <= Math.floor((c.px + F) / S.CS); i++) for (let j = Math.floor((c.pz - F) / S.CS); j <= Math.floor((c.pz + F) / S.CS); j++) { const b = lt.net.box(i, j); if (!b || stSeen(i, j, c, b) < 0) continue; const a = lt.net.parked(i, j); if (a.length) { L.push([a, a.length / n]); m += a.length / n; } }
      if (!(st.off && st.off.length >= m)) { st.off = new Float32Array(m + 1000); st.offs = new Float32Array(m + 1000); } const D = st.off, E = st.offs;   // (how far off each is, squared, or Infinity: not in the picture; and those of the ones in it, to sort)
      for (const [a, l] of L) for (let e = 0, i = 0; e < l; e++, i += n, q++) { const x = a[i] - c.px, y = (a[i + 1] + liftV[Math.floor(a[i + 11])]) * v - c.py, z = a[i + 2] - c.pz, o = x * x + y * y + z * z, f = x * c.fx + y * c.fy + z * c.fz; D[q] = Infinity; if (o < F * F && f > 0 && f * w + Mw > Math.abs(x * c.rx + z * c.rz) && f * h + Mh > Math.abs(x * c.ux + y * c.uy + z * c.uz)) D[q] = E[k++] = o; }
      if (k > room) R = E.subarray(0, k).sort()[room]; st.U.uStN.value = Math.sqrt(R); st.up = up; q = 0; st.n.parked = st.gl.fill('parked', L, () => D[q++] < R); }   // (fill asks of them one by one, in this same order)
    // how far a square is from the camera (what stands on its streets: its box), or -1: out of reach (ST_R), behind, or past a side of the screen. The box is taken at
    // the lowest ground, where the view is widest
    const ST_MOVE = 0.5, ST_TURN = 0.03, ST_CAR = 0.03; function stSeen(i, j, c, b = st.net.box(i, j)) { if (!b) return -1; const x0 = b[0] - c.px, x1 = b[2] - c.px, z0 = b[1] - c.pz, z1 = b[3] - c.pz, d = Math.hypot(Math.max(0, x0, -x1), Math.max(0, z0, -z1), Math.max(0, c.py - 1.6)); if (d > ST_R) return -1;
      const w = W / 2 / c.g, y = -c.py * c.fy + 0.1, far = (fx, fz) => Math.max(x0 * fx, x1 * fx) + Math.max(z0 * fz, z1 * fz); return far(c.fx, c.fz) + y < 0 || far(c.fx * w - c.rx, c.fz * w - c.rz) + y * w + 0.1 < 0 || far(c.fx * w + c.rx, c.fz * w + c.rz) + y * w + 0.1 < 0 ? -1 : d; }
    // each frame: how far it stands; and, when the camera has moved, whether other squares are in view (two loops over the few round it, nothing kept): only then, or
    // when it has gone ST_MOVE on, is the list made again and the meshes filled
    function stStep(c, dt) { if (stOff) return false; try { if (!st || !st.asked) { if (c.d > ST_D[2] || !ready || rd.busy || rbWait || (PARKS && !pkOff && !(pk && pk.ready)) || (roads && !rd.far.length)) return false; stMake(); stAsk(); } st.over = c.px > land.VEGAS_X && c.d < ST_D[2]; st.bay = c.px < land.VEGAS_X && c.d < ST_D[2]; if (!st.net || !st.net.ready) return false; if (!rb.gen) { ltDrop(lt); ltDrop(lb); } if (!lt && !ltOff && st.over && rb.gen) ltAsk(false); if (!lb && !lbOff && st.bay && lbReady()) ltAsk(true); if (lt && lt.here !== st.over) { lt.here = st.over; if (lt.here) pumpsGo(); } if (lb && lb.here !== st.bay) { lb.here = st.bay; if (lb.here) pumpsGo(); }   // (made already by the warm-up: still nothing asked for until it is near)
        const go = !quiz && Q.life && !Q.postOff && !T.plain ? 1 : 0; let anim = false; if (st.on !== go) { st.on = RM.matches ? go : go > st.on ? Math.min(1, st.on + dt / 350) : Math.max(0, st.on - dt / 350); anim = true; }
        const S = M3D.street, k = st.on * (1 - smooth(c.d, ST_D[0], ST_D[1])), U = st.U, was = U.uStK.value; U.uStK.value = k; U.uStB.value = 1 - smooth(c.d, S.BED[0], S.BED[1]); U.uStCam.value.set(c.px, c.py / (c.vex || 1), c.pz); U.uStPx.value.set(W * prS(), H * prS(), prS()); if ((k > 0) !== (was > 0)) shadowDirty = true;
        const state = stNow() | 16; if (state !== st.state) { const lots = (state ^ st.state) & ~2; st.state = state; st.oak = st.net.oakland(); stClear(); if (lots) for (const l of [lt, lb]) if (l && l.net) { if (l.net.reset) l.net.reset(); ltPlan(l); } pumpsGo(); }   // (what the streets keep clear of has changed: made again, and Oakland's asphalt cut again; the parks take nothing from a parking lot)
        gnStep(); const show = !quiz && c.d < S.BED[1]; if (show) { const e = st.eye, near = k > 0 ? 1 : 0; const lots = ltNow(); let up = 0, cars = false; if (near && lots && lots.up) { for (let i = 0; i < liftV.length; i++) up += liftV[i] * (i + 1); cars = up !== st.up; }
          if (st.see === -1 || st.dark !== dark || e[0] !== c.px || e[1] !== c.py || e[2] !== c.pz || e[3] !== c.fx || e[4] !== c.fz || e[5] !== W || e[6] !== H || e[7] !== near) { e[0] = c.px; e[1] = c.py; e[2] = c.pz; e[3] = c.fx; e[4] = c.fz; e[5] = W; e[6] = H; e[7] = near; cars = true;
            const i0 = Math.floor((c.px - ST_R) / S.CS) - 1, i1 = Math.floor((c.px + ST_R) / S.CS) + 1, j0 = Math.floor((c.pz - ST_R) / S.CS) - 1, j1 = Math.floor((c.pz + ST_R) / S.CS) + 1, f = st.fill; let see = near; if (near) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (stSeen(i, j, c) >= 0) see = (Math.imul(see, 31) + i * 997 + j) >>> 0;
            const other = see !== st.see; if (other || st.dark !== dark || Math.hypot(c.px - f[0], c.py - f[1], c.pz - f[2]) > (near ? ST_MOVE : 2) || (near && (Math.abs(c.fx - f[3]) + Math.abs(c.fz - f[4]) + Math.abs(c.fy - f[5]) > ST_TURN || f[6] !== W || f[7] !== H))) { st.see = see; st.dark = dark; f[0] = c.px; f[1] = c.py; f[2] = c.pz; f[3] = c.fx; f[4] = c.fz; f[5] = c.fy; f[6] = W; f[7] = H; st.dirty = true; if (other) st.shade = true;
              const want = [], q = []; if (near) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = stSeen(i, j, c); if (d < 0) continue; const kk = i * 65536 + j; want.push([kk, d]); if (!st.chunks.has(kk) || st.stale.has(kk)) q.push({ k: kk, ix: i, iz: j, d }); }
              want.sort((a, b) => a[1] - b[1]); q.sort((a, b) => a.d - b.d); st.want = want; st.queue = q; if (q.length) pumpsGo(); } }
          if (st.dirty && (!moving || now() - st.at > 140)) stFill(c); else if (st.dirty) anim = true;
          if (lots && lots === lb && lb.net) try { lbNear(c); } catch (e) { ltFail(e, lb); }
          if (cars && near && lots && lots.up) try { stParked(lots, c, up); } catch (e) { ltFail(e, lots); } else if (st.n.parked && !(lots && lots.up)) st.n.parked = st.gl.fill('parked', []);   // (over a city without lots, or before they are there: none of the last one's)
          if (st.trees) { const h = Math.max(0, c.py - 1), r1 = Math.sqrt(Math.max(0.01, 121 - h * h)); st.TU.uFocus.value.set(c.px, c.pz, r1 * 0.7, r1); } } else if (st.see !== -1) { st.see = -1; st.queue.length = 0; st.dirty = false; }
        const N = st.gl.kinds, on = show && k > 0; for (const q in N) { const m = N[q].mesh; m.visible = (q === 'mark' ? show : on) && N[q].n > 0; m.castShadow = (q === 'tram' || q === 'palm') && Q.fabShadow; }
        for (const l of [lt, lb]) if (l && l.up) try { l.gl.mesh.visible = show && (l === lt || (l.here && l.n > 0)); l.gl.away(c.d); } catch (e) { ltFail(e, l); } if (gn.gl) try { gn.gl.show(show && gn.up, on, (1 - smooth(c.d, 34, 40)) * gdU.uGdK.value); } catch (e) { gnFail(e); } if (st.trees) { st.trees.mesh.visible = on && st.n.tree > 0; st.trees.mesh.castShadow = Q.fabShadow; } st.pts.visible = on && dark && !!LK.lights && st.n.glow > 0; return anim; } catch (e) { stGiveUp(e); return false; } }
    // ---- the coast (js/map3d/coast.js, its data js/map3d/coastdata.js; ?m3d-coast=off: none of it): asked for after the first frame by two script tags, then
    // made at rest a few milliseconds at a time (csPump: what is left of the pumps' shared turn in a frame, after them; with no frame drawn a turn of its own,
    // at most 3 ms, 4 ms apart (16 doubled the time it takes to appear, 8 left it at six seconds); never while the map moves, a finger is down, a flight runs or the screen's pace is being taken; it keeps no frame coming).
    // Once its questions can be asked the houses, the trees and the real buildings keep out of the water (csWet; those made before on a square that holds
    // shore or water are made again: csAgain). When it is made its meshes (a part of its vertices each) join one a frame at rest (addLater), their normals,
    // colours and indices go to the GPU a frame each at rest (csStep), and then it is turned on a step a frame (csOn). A failure anywhere leaves the coast
    // out and the map as it was (csGiveUp) ----
    let cs = null, csOff = false, csT = 0, inlandMesh = null, seaMesh = null; const csMC = new MessageChannel(); csMC.port1.onmessage = () => { if (csT === -1) { csT = 0; csPump(); } };   // (seaMesh: the coast draws the lakes and the sea in one; csMC: the next turn at once, no timer's 4 ms)
    const csDry = (x, z) => { if (!cs || !cs.shown) return false; try { return cs.C.dry(x, z); } catch (e) { csGiveUp(e); return false; } };
    const csUp = (x, z) => { if (!cs || !cs.shown) return -1; try { return cs.C.up(x, z); } catch (e) { csGiveUp(e); return -1; } };   // the ground the coast built: a place's waterfront land beyond its block, -2 a deck, -1 neither
    const csSand = (x, z) => { if (!cs || !cs.shown || !cs.C.sand) return null; try { return cs.C.sand(x, z); } catch (e) { csGiveUp(e); return null; } };   // a beach's surface at a point, in place of the block's ground (null: none there)
    const csIsle = (x, z) => { if (!cs || !cs.shown) return null; try { return cs.C.isle(x, z); } catch (e) { csGiveUp(e); return null; } };   // the rock of a small island at a point (null: none there)
    const csLand = (x, z, j) => j >= 0 ? !inPolys(tiles[j].tops, x, z) && csUp(x, z) !== -1 : csDry(x, z);   // (a real building off every top: inside a place's outline, in its rounded edge or a gap between two blocks, only on what the coast built there; beyond, on any real land)
    M3D.dbg3d = () => ({ fab, rb, pk, CS, RCS, cs, scene, camera, lb, liftV });   // (for the tests: what stands where, with the coast and without)
    const csY = (x, z) => { if (!cs || !cs.shown) return land.LAND_TOP + land.DRY; try { return cs.C.y(x, z); } catch (e) { csGiveUp(e); return land.LAND_TOP + land.DRY; } };   // the ground of the real land or a pier beyond every block
    const csPier = (x, z) => { if (!cs || !cs.shown) return undefined; try { return cs.C.pier(x, z); } catch (e) { csGiveUp(e); return undefined; } };   // the deck of a San Francisco pier at a point, for the sheds on it (js/map3d/real.js wharf); null: none there; undefined: no such decks (no coast yet, or ?m3d-coast=off)
    const csLake = (x, z) => { if (!cs || !cs.shown) return null; try { return cs.C.lake(x, z); } catch (e) { csGiveUp(e); return null; } };   // the level of a lake the coast draws at a point, or null (js/map3d/fabric.js: a landing stage in one)
    const csWet = (x, z, r, bare) => { if (!cs || !cs.shown) return false; try { return cs.C.wet(x, z, r, bare); } catch (e) { csGiveUp(e); return false; } };   // (all four answer as with no coast until its ground is drawn, csOn 1: nothing stands on ground not yet on screen)
    const csStood = GR2 ? (x, z, y, h) => { if (!cs || !cs.shown || !cs.C.stood) return y; try { return cs.C.stood(x, z, y, h); } catch (e) { csGiveUp(e); return y; } } : null;   // the ground as it is drawn by a shore, y the place's own there, h how tall a tree is; null: buried in a bank (js/map3d/fabric.js, parks.js)
    // ---- the ground of San Francisco as it is drawn (?m3d-seat=old: none of this, and what stands there is stood on its place's height grid, as it was) ----
    // drawn(x, z): how high the ground's own triangles lie at a point, no place lifted: the places' pieces there (js/map3d/relief.js laid), what the coast draws (js/map3d/coast.js drawn) and the roads' earth, the highest of them; null: outside the city, or not made
    // yet. It is not the grid (hAt) at a place's edge, where the grid's cells are cut by its outline and the next place's level lip lies over it. drawn.plain(x, z): whether it is the grid, all round a point (SEAT_R). Asked by squares of a quarter unit, each with what lies in it,
    // found out when something is first stood there, a place's piece filed then too; all of it again once a mesh is another (seatOff)
    const SEAT = qsv('seat') !== 'old' && !!RL && !!M3D.relief.patch, SEATB = [Infinity, Infinity, -Infinity, -Infinity], SEAT_R = 0.15, SEAT_C = 60 / land.UNIT_M, seatPl = new Map(); let seatLate = false, seatSq = null, seatNz = 0;
    if (SEAT) { HOODS.forEach((h, i) => { if (h.region === 'sf') { const b = BB[i]; SEATB[0] = Math.min(SEATB[0], b[0]); SEATB[1] = Math.min(SEATB[1], b[1]); SEATB[2] = Math.max(SEATB[2], b[2]); SEATB[3] = Math.max(SEATB[3], b[3]); } }); SEATB[0] = Math.floor(SEATB[0]) - 1; SEATB[1] = Math.floor(SEATB[1]) - 1; SEATB[2] = Math.ceil(SEATB[2]) + 1; SEATB[3] = Math.ceil(SEATB[3]) + 1; }   // (a street over the City's line too)
    const seatOff = () => { seatPl.clear(); seatSq = null; };
    const seatAgain = () => { seatOff(); if (fab.gen) { for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.key = ''; fab.fresh = {}; } if (rb.gen) { for (const [k, ch] of [...rb.chunks]) rbDrop(k, ch); rb.key = ''; rbTallDrop(); } if (pk) { pk.chunks.clear(); pk.cj = null; pk.key = ''; } if (st) stClear(); shadowDirty = true; needs = true; kick(); };   // (all that stands on it, made again)
    const seatOf = i => { let f = seatPl.get(i); if (f) return f; const t = tiles && tiles[i]; if (!t || !RL || !RL.has(i)) return null; if (fineBusy && RL.fineList.includes(i)) { seatLate = true; return null; }
      const fine = t.fine && fineMesh, S = fine ? fineS : tileS, m = fine ? fineMesh : tileMesh, a = fine ? t.fine : t; f = RL.laid(i, !fine, S.pos, m.geometry.index.array, a.i0, a.i1); seatPl.set(i, f); return f; };
    // what lies in a box: at, the places whose ground does; coast, the square of the shore its middle is in (split: another one is in it too); earth; plain: one place's own whole ground and nothing over it. from: a box round this one, which has all of it
    const seatBox = (xa, za, xb, zb, from) => { const o = { at: [], coast: null, earth: null, plain: true, split: false }, xm = (xa + xb) / 2, zm = (za + zb) / 2, L = from ? from.at : HOODS; let low = -Infinity;
      for (let p = 0; p < L.length; p++) { let f = L[p]; if (!from) { const b = BB[p], e = RL.reach; if (b[0] > xb + e || b[2] < xa - e || b[1] > zb + e || b[3] < za - e) continue; f = seatOf(p); if (!f) { if (seatLate) return null; continue; } } const e = f.any(xa, za, xb, zb), c = f.cells(xa, za, xb, zb); if (e || c) { o.at.push(f); if (e || c !== 2) o.plain = false; } }
      if (o.at.length !== 1) o.plain = false; if (o.plain) { const f = o.at[0]; low = Math.min(f.at(xa, za), f.at(xb, za), f.at(xa, zb), f.at(xb, zb), f.at(xm, zm)) - 0.02; }   // (what the coast draws under a place's own whole ground, the low land, is nothing to it)
      if (cs && cs.shown && cs.C.drawn && (!from || from.coast || from.split)) try { let e = null; for (let p = 0; p < 5; p++) { const c = cs.C.drawn(p ? p & 1 ? xa : xb : xm, p ? p < 3 ? za : zb : zm, SEATB); if (!c || c === e) continue; e = c; if (!c.any(xa, za, xb, zb, low)) continue; o.plain = false; if (p) o.split = true; else o.coast = c; } } catch (e) { csGiveUp(e); return null; }
      if (from ? from.earth : rd.net && rd.net.ready && rd.net.earthAt) { const n = from ? 3 : 7; for (let a = 0; a <= n && !o.earth; a++) for (let b = 0; b <= n && !o.earth; b++) if (rd.net.earthAt(xa + (xb - xa) * a / n, za + (zb - za) * b / n) > -1) { o.earth = rd.net.earthAt; o.plain = false; } }   // (ready: the plan is far enough on that the earth is as it will be, two seconds before its mesh is; asked closer than its own corners lie, 0.2, so no sliver of it is missed)
      return o; };
    const seatIn = (x, z) => { if (!(x > SEATB[0] && x < SEATB[2] && z > SEATB[1] && z < SEATB[3]) || !RL) return null; if (!seatSq) { seatNz = (SEATB[3] - SEATB[1]) * 4; seatSq = new Array((SEATB[2] - SEATB[0]) * 4 * seatNz).fill(null); }
      const i = Math.floor((x - SEATB[0]) * 4), j = Math.floor((z - SEATB[1]) * 4), k = i * seatNz + j, q = seatSq[k]; if (q && !q.whole) return q; const R = SEAT_R; let B = q && q.whole;
      if (!B) { const I = i >> 2, J = j >> 2, x0 = SEATB[0] + I, z0 = SEATB[1] + J; B = seatBox(x0 - R, z0 - R, x0 + 1 + R, z0 + 1 + R, null); if (!B) return null; const v = B.plain ? B : { whole: B }; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) seatSq[(I * 4 + a) * seatNz + J * 4 + b] = v; if (B.plain) return B; }   // (by whole units first: most of them are plain)
      const x0 = SEATB[0] + i / 4, z0 = SEATB[1] + j / 4; return seatSq[k] = seatBox(x0 - R, z0 - R, x0 + 0.25 + R, z0 + 0.25 + R, B); };
    const seatY = (o, x, z) => { let m = -Infinity; const L = o.at; for (let q = 0; q < L.length; q++) { const y = L[q].at(x, z); if (y > m) m = y; } if (o.coast) { const y = o.coast.at(x, z); if (y > m) m = y; } if (o.earth) { const y = o.earth(x, z); if (y > m) m = y; } return m > -1 ? m : null; };
    const drawn = SEAT ? (x, z) => { const o = seatIn(x, z); return o && seatY(o, x, z); } : null;
    if (drawn) { drawn.plain = (x, z) => { const o = seatIn(x, z); return !!o && o.plain; }; drawn.near = seatIn; drawn.on = seatY; drawn.DEEP = SEAT_C; drawn.or = (x, z, y) => { const q = drawn(x, z); return q == null || q < y - SEAT_C ? y : q; }; }   // (near, on: the square a point is in, and the height out of it at any point within SEAT_R of it, unless split: the coast's own squares meet there. or: that ground, or y, the grid's, where there is none or only the bottom of a crack: DEEP or more below the grid, as there is one 7 m wide along the City's line)
    function csLoad() {
      if (window.M3D.coast && window.M3D.coastData) return void csMake();
      const add = (src, last) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onerror = () => csGiveUp(src + ' did not load'); if (last) s.onload = () => { if (!dead) csMake(); }; document.head.appendChild(s); };
      add('js/map3d/coastdata.js'); add('js/map3d/coast.js', true);
    }
    function csAgain(C) { // what stands on a square that holds shore or water: made again (asking the water, or after the coast gave up not asking it)
      try {
        if (fab.gen) { for (const [k, ch] of [...fab.chunks]) if (C.touches(ch.ix * CS, ch.iz * CS, (ch.ix + 1) * CS, (ch.iz + 1) * CS)) { (fab.keep || (fab.keep = new Map())).set(k, ch.g); fabDrop(k, ch); } fab.key = ''; fab.fresh = {}; }   // (made again at the height it had grown to: no second rise)
        if (rb.gen) { rb.gen.resettle(); for (const [k, ch] of [...rb.chunks]) if (C.touches(ch.ix * RCS, ch.iz * RCS, (ch.ix + 1) * RCS, (ch.iz + 1) * RCS)) { (rb.keep || (rb.keep = new Map())).set(k, ch.g); rbDrop(k, ch); } rb.key = ''; for (const t of rb.tall) if (t.box && C.touches(t.box[0], t.box[1], t.box[2], t.box[3])) t.redo = rb.redo = true; if (rb.redo && !rb.tallTimer && !byFrame()) rb.tallTimer = pumpT(tallPump); }   // (the tall groups too: tallPump)
        if (pk && pk.P && pk.P.CS) { const S = pk.P.CS; for (const k of [...pk.chunks.keys()]) { const ix = Math.round(k / 65536), iz = k - ix * 65536; if (C.touches(ix * S, iz * S, (ix + 1) * S, (iz + 1) * S)) { pk.chunks.delete(k); (pk.keep || (pk.keep = new Set())).add(k); } } pk.key = ''; }   // (made again already grown: keep)
      } catch (e) { console.warn('3D map: ' + (e && e.stack || e)); }
      shadowDirty = true; needs = true; kick();
    }
    function csGiveUp(e) {
      if (csOff) return; console.warn('3D map, the coast left out: ' + (e && e.stack || e)); csOff = true; clearTimeout(csT); csT = 0; const c = cs; cs = null; if (c && c.on && pk && pk.repaint) pk.repaint();   // (the lake the parks draw without the coast: painted again, if it was taken away)
      if (!c) return; if (c.back) for (const f of c.back.reverse()) try { f(); } catch (err) {} seatOff();   // (each put back on its own)
      try { if (c.gl) { for (const m of c.gl.meshes) m.removeFromParent(); c.gl.free(); } } catch (err) {}
      if (c.shown) { if (land.WATER) for (const e of edgeMeshes.values()) e.key = '~'; setTimeout(() => { if (!dead) csAgain(c.C); }, 0); } shadowDirty = true; needs = true; kick();   // (in a turn of its own: the give-up may come from inside a chunk being made, which csAgain would settle again under it)
    }
    // a bridge's deck over a point (its height; Infinity: none): the strip each deck of bridges.list runs in, a little wider than its girders and past its ends (the coast gives way to it: no pier of the data in it); pad: metres more all round (what is near a deck end)
    const csDeck = (x, z, pad = 0) => { let y = Infinity; for (const f of (bridges && bridges.list) || []) { if (!f || !f.u || !f.deck) continue; const dx = x - f.A[0], dz = z - f.A[1], t = (dx * f.u[0] + dz * f.u[1]) * land.UNIT_M, l = (dx * f.n[0] + dz * f.n[1]) * land.UNIT_M; if (t > -120 - pad && t < f.L + 120 + pad && Math.abs(l) < 24 * (f.wex || 1) + pad) y = Math.min(y, f.deck(clamp(t, 0, f.L))); } return y; };
    function csMake() {
      const MC = window.M3D.coast; if (dead || cs || csOff || !tiles || !landS) return; if (!MC || !window.M3D.coastData) return void csGiveUp('the coast did not load');
      try { let xe = -Infinity; for (let k = 0; k < landS.pos.length; k += 3) if (landS.pos[k] > xe) xe = landS.pos[k];
        const C = MC.make(window.M3D.coastData, { n: HOODS.length, BB, hoodAt, inTop: (i, x, z) => inPolys(tiles[i].tops, x, z), tops: i => tiles[i].tops, hAt, xe, farY: land.LAND_V - 0.03, piers: CS_PIERS, sand: CS_SAND, cliff: CS_CLIFF, sink: CS_SINK, shore: CS_SHORE, look: LOOK.v, rings: blockRings, deck: csDeck, ends: [].concat(...((bridges && bridges.list) || []).filter(f => f && f.A).map(f => [f.A, f.B])), fineBusy: () => fineBusy || (!!RL && RL.fineList.length > 0 && !fineMesh),
          mesh: name => name === 'tile' ? tileMesh && { idx: tileMesh.geometry.index.array, pos: tileS.pos, nor: tileS.nor, kind: tileS.kind, shade: tileS.shade, range: i => [tiles[i].i0, tiles[i].i1] } : name === 'fine' ? fineMesh && fineS && { idx: fineMesh.geometry.index.array, pos: fineS.pos, nor: fineS.nor, kind: fineS.kind, shade: fineS.shade, range: i => tiles[i].fine ? [tiles[i].fine.i0, tiles[i].fine.i1] : null } : null });   // (mesh: the blocks' triangles the water a block covers is cut out of, csStep)
        cs = { C, job: C.job(), gl: null, back: null, on: false, k: 0, wake: 0, t0: now(), ms: 0, worst: 0, worstAt: '', slices: 0, told: false, joined: false, seen: 0 };
      } catch (e) { return void csGiveUp(e); }
      if (!csT) csT = setTimeout(csPump, 16);
    }
    function csPump(end) {
      if (!end) csT = 0; if (!cs || dead || !cs.job) return; if (!end && hid()) { csT = setTimeout(csPump, 250); return; }   // (a hidden page: nothing made, no frame asked for)
      // (until its questions can be asked, a dozen milliseconds of work in all, its own turns go on beside the frames: what is built meanwhile would be built again;
      // a step that waits, for the close relief, ends the turn and the next comes a tenth of a second later)
      let did = false; if (!(moving || ptrs.size || fly || gov.probing || (!end && byFrame() && cs.C.asked && !(ambOn() && now() - stat.busyAt > 150)) || now() < cs.wake)) {   /* (frames of the ambient motion alone are frames at rest: its own turns go on between them, else it took half a minute to appear) */ const t0 = now(), stop = Math.min(end || Infinity, t0 + (end ? 1.5 : 3));   /* (inside a frame that is drawn, as the ambient motion's: half as much, so it keeps its pace) */
        if (stop - t0 > 0.8) { did = true; try { while (cs && cs.job && now() < stop) { const t1 = now(), r = cs.job.next(), ms = now() - t1; if (ms > cs.worst) { cs.worst = ms; cs.worstAt = cs.C.step; } if (!cs.told && cs.C.asked) { cs.told = true; stat.build.coastAsked = Math.round(now() - cs.t0); } if (r.done) { cs.job = null; const c = cs; setTimeout(() => { if (cs === c && !dead) csDone(); }, 0); break; }   /* (made: drawn in a turn of its own, never inside a frame) */ else if (r.value === 'wait') { cs.wake = now() + 100; break; } } } catch (e) { return void csGiveUp(e); }
          workT(t0); if (cs) { cs.ms += now() - t0; cs.slices++; } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - t0; } }
      if (cs && cs.job && !csT) { const dl = moving || ptrs.size || fly ? 60 : Math.max(did && !end && !pumpWork() && now() - stat.busyAt > 1000 ? 0 : 4, cs.wake - now()); if (dl > 0) csT = setTimeout(csPump, dl); else { csT = -1; csMC.port2.postMessage(0); } }   // (after a turn of work, with the other pumps idle and the map a second at rest, the next at once: a task of its own, so a touch or a frame due goes first; 4 ms gaps left it idle two thirds of the time. While they have work, 4 ms apart as before: the houses and buildings first)
    }
    function csDone() { // made: a mesh per part of its vertices (the land's own program); they join one a frame at rest, their positions sent as each joins (addLater)
      const MC = window.M3D.coast, c = cs, job = MC.glJob(THREE, c.C, csMat, PARKS, waterMat, wbox.concat(10 / wcv.width, 1 - 10 / wcv.height), seaMesh); let a = 0;
      const slice = () => { if (cs !== c || dead) return; if (moving || ptrs.size || fly || hid()) return void setTimeout(slice, hid() ? 250 : 60); const t2 = now(); worked(); try { if (!LK) throw new Error('no look');
        if (!c.gl) { const r = job.next(); stat.build.coastGlMs = Math.max(stat.build.coastGlMs || 0, +(now() - t2).toFixed(1)); if (r.done) c.gl = r.value; return void setTimeout(slice, 4); }   // (its meshes made a step a turn: the longest step's time)
        const k = dark ? 1 : 0, pal = MC.PAL.map((p, q) => p ? lin(RK ? richHex(p[k], RK.land) : p[k]) : q === MC.WATER ? lin(LK.water) : q === MC.SHOAL ? lin(dark ? mixHex(LK.water, '#003048', .35) : mixHex(LK.water, LK.shallow, .1)) : q === MC.LAKEF ? lin(mixHex(LK.water, LK.shallow, .6)) : LK.land); if (!c.gl.paint(pal, a, a += 60000)) { stat.build.coastPaintMs = (stat.build.coastPaintMs || 0) + now() - t2; return void setTimeout(slice, 4); } } catch (e) { return csGiveUp(e); }
        paintAll = true; { const j = HOODS.length * 4; placeData[j] = LK.land[0]; placeData[j + 1] = LK.land[1]; placeData[j + 2] = LK.land[2]; placeData[j + 3] = 0; placeTex.needsUpdate = true; } csMat.roughness = LK.tileRough; stat.build.coast = Math.round(now() - c.t0); stat.build.coastMs = Math.round(c.ms); stat.build.coastWorst = +c.worst.toFixed(1);   // (painted, the places' colours with them, before its colours are sent: in slices of its vertices, a turn each, never in a frame)
        if (csQuiet()) csJoin(); else { c.joinWait = true; csWait(); } };
      setTimeout(slice, 4);
    }
    // the city's streets, painted on its ground, on the ground laid again beside a beach too: a place's numbers as its own ground has them (fabric.js bind)
    function csBlocks() { const a = lanes && cs && cs.gl && fineMesh && fineMesh.geometry.getAttribute('aBlock'); if (!a) return; try { cs.gl.blocks(i => { const f = i >= 0 && tiles[i].fine, o = f ? f.v0 * 4 : 0; return f && a.array[o + 2] ? [a.array[o + 2], a.array[o + 3]] : null; }); } catch (e) { csGiveUp(e); } }
    function csJoin() { const c = cs; c.joinWait = false; csBlocks(); if (cs !== c) return; if (HAIRY || GLI) for (const p of c.gl.parts) for (const m of p.m) m.onBeforeRender = r => { const t = r.getRenderTarget(); if (t) hairU.value.set(t.width, t.height); else r.getDrawingBufferSize(hairU.value); }; let nj = 0; for (const p of c.gl.parts) addLater(p.m, () => { if (cs !== c) return false; c.joined = ++nj === c.gl.parts.length; return true; }, p.bytes, true); needs = true; kick(); }
    // with the governor stepped down (the ambient motion given up: a device at its limit) the coast's turn-on, its uploads and steps and what it makes
    // again, waits until the map has rested CS_QUIET, so it draws no frame soon after a gesture (a timer, no frame, wakes it then); else as at any rest
    const CS_QUIET = 2000, csQuiet = () => !hid() && (Q.life || !!(cs && cs.quiet) || (now() - stat.busyAt > CS_QUIET && (!cs || (cs.quiet = true))));   // (a hidden page: never; what is left waits for it to be shown. Once rested that long it stays so until the next gesture, csStep: the frames its own steps draw are not a gesture, else each step waited the whole time again and it never came on)
    function csWait() { if (!cs || cs.qT) return; cs.qT = setTimeout(() => { if (!cs || dead) return; cs.qT = 0; if (ptrs.size || moving || !csQuiet() || hid()) return csWait(); if (cs.joinWait) csJoin(); needs = true; kick(); }, hid() ? 250 : Math.max(50, CS_QUIET - (now() - stat.busyAt) + 20)); }
    const CS_D = 900;   // the camera's distance from which the coast's squares (all but its land and big flats) are drawn: those within clamp(d * 0.6, 14, 90) of the view's middle, the exact land within clamp(d * 0.5, 10, 60)
    function csPaint() { if (!COAST || !LK) return; { const j = HOODS.length * 4; placeData[j] = LK.land[0]; placeData[j + 1] = LK.land[1]; placeData[j + 2] = LK.land[2]; placeData[j + 3] = 0; placeTex.needsUpdate = true; } if (!cs || !cs.gl) return; try { const k = dark ? 1 : 0, MC = window.M3D.coast, pal = MC.PAL.map((p, q) => p ? lin(RK ? richHex(p[k], RK.land) : p[k]) : q === MC.WATER ? lin(LK.water) : q === MC.SHOAL ? lin(dark ? mixHex(LK.water, '#003048', .35) : mixHex(LK.water, LK.shallow, .1)) : q === MC.LAKEF ? lin(mixHex(LK.water, LK.shallow, .6)) : LK.land); csMat.roughness = LK.tileRough; cs.gl.paint(pal); csLampJoin(); } catch (e) { csGiveUp(e); } }
    // Turned on a step a frame at rest once its parts are sent (csStep), each with how to put it back: 1, 2 the old low land and flat water give up their
    // triangles where the real shore reaches (carve); 3 the blocks' triangles over the water a block covers out of their index (the coast draws the rest of
    // them, and the quay walls); 4 their hairline rims over it taken away; 5 the wash along the real shore; 6 the sea's shallows along it (painted at 8), the
    // lights on the piers and quays, the Port's cranes at the real wharf's edge, a model's own lake under the real one; 7 on: the parks painted without their
    // own Lake Merritt; 8 the sea's texture painted again. What a hidden mesh must send goes to the engine's upload at rest (upQ)
    function csOn() { const t0 = now(), MC = window.M3D.coast, M = cs.C._made, back = cs.back || (cs.back = []), k = cs.k++, hid = m => { if (m && !SW.warmOff && !upQ.includes(m)) upQ.push(m); };
      const bx = cs.C.reach(), inR = (x, z) => bx && x > bx[0] && x < bx[2] && z > bx[1] && z < bx[3];
      if (k === 1 || k === 2) { const m = k === 1 ? landMesh : inlandMesh; if (bx && m) back.push(MC.carve(THREE, m.geometry, bx)); if (k === 1) { seatOff(); cs.gl.show(); csCranes(back); csShip(back); cs.shown = true; if (land.WATER) for (const e of edgeMeshes.values()) e.key = '~'; stat.build.coastShown = Math.round(now() - cs.t0); } }   // (1: its ground drawn in the frame the old one gives way; from now on its questions are answered, and at 7 what stands on a square that holds shore is made again)
      else if (k === 3) { seatOff(); if (SEAT && st) stClear(); if (tileMesh && M.rem.tile.length) back.push(MC.cutOut(tileMesh.geometry, M.rem.tile)); if (fineMesh && M.rem.fine.length) { back.push(MC.cutOut(fineMesh.geometry, M.rem.fine)); hid(fineMesh); } if (tileMesh && cs.gl.far) back.push(cs.gl.far(tileMesh.geometry, fineMesh && fineMesh.geometry)); }   // (and far off, by square near the view: glJob far; stClear: the houses and trees by a shore are made again at 7, the things in the streets here, for some may have been made since 1 on ground not yet cut)
      else if (k === 4) { for (const [m, list] of [[rim, tiles], [rimF, tiles.map(t => t.fine)]]) { if (!m) continue; const a = m.geometry.attributes.position, o = m.geometry.attributes.aOff, A = a.array, saved = []; let F = o.array;
          back.push(() => { if (!saved.length) return; const F = o.array; for (let q = 0; q < saved.length; q += 3) { const k = saved[q], S = saved[q + 1]; for (let v = 0; v < 4; v++) { A[(k + v) * 3] = S[v * 3]; A[(k + v) * 3 + 2] = S[v * 3 + 2]; } F.set(saved[q + 2], k * 3); } a.needsUpdate = o.needsUpdate = true; if (CUT) CUT.stale(m.geometry); });   // (put back, pushed before the edits so a throw midway is undone too: x and z only, the height as the place's lift has it now)
          for (const t of list) { if (!t || t.r0 == null) continue; for (let k = t.r0; k + 3 < t.r1; k += 4) { { const mx = (A[k * 3] + A[k * 3 + 6]) / 2, mz = (A[k * 3 + 2] + A[k * 3 + 8]) / 2; if (!cs.C.sunk(mx, mz) && !cs.C.bare(mx, mz)) continue; } saved.push(k, A.slice(k * 3, k * 3 + 12), F.slice(k * 3, k * 3 + 12)); for (let q = 0; q < 4; q++) { A[(k + q) * 3] = A[k * 3]; A[(k + q) * 3 + 2] = A[k * 3 + 2]; F[(k + q) * 3] = F[(k + q) * 3 + 2] = 0; } } }
          if (saved.length) { a.needsUpdate = o.needsUpdate = true; hid(m); } } }
      else if (k === 5) { if (wash && AIR.washGeo) { const lines = M.wash2.slice();   // the wash: the real shore's (a soft band along the low shore, a thin dark line at a quay's foot), and the blocks' (made with the coast: a soft band outside the data's reach, inside it a dark line where a block's own wall stands in the water)
        for (const r of M.wash) { const p = []; for (let q = 0; q < r.p.length; q += 2) p.push([r.p[q], r.p[q + 1]]); if (r.s < 0) p.reverse(); lines.push({ p, k: r.k }); }
        const g0 = wash.mesh.geometry, g1 = AIR.washGeo(THREE, lines); wash.mesh.geometry = g1; letGo(g1, { name: 'wash' }); hid(wash.mesh); back.push(() => { if (wash.mesh.geometry === g1) { wash.mesh.geometry = g0; g1.dispose(); } });
        const sf = M.surf && MC.surf && MC.surf(THREE, M.surf, wash.U, waterU.uNoise); if (sf) { cs.surf = sf; letGo(sf.geometry, { name: 'surf' }); wash.mesh.add(sf); hid(sf); back.push(() => { wash.mesh.remove(sf); sf.geometry.dispose(); sf.material.dispose(); }); } } }   // (the beaches' surf: shown with the wash)
      else if (k === 6) { if (wcv && M.sea.length) { const old = wcv.shore, lines = [];   // the sea's texture: its shallows along the real shore inside the data's reach
          for (const l of old) { let run = []; for (const p of l) { if (inR(p[0], p[1])) { if (run.length > 1) lines.push(run); run = []; } else run.push(p); } if (run.length > 1) lines.push(run); }
          for (const l of M.sea) l.real = true; wcv.shore = lines.concat(M.sea); wcv.sand = null; back.push(() => { wcv.shore = old; wcv.sand = null; waterKey = ''; if (LK) applyLook(); }); }
        if (M.lamps.length) { cs.lampY = Float32Array.from(M.lamps, q => q[1]); csLampJoin(); }   // (the quay lamps: with the city's scatter of lights, now or once the night has made it)
        cs.lakes = true; back.push(() => { for (const ic of icons) if (ic.lake) { ic.lake(); ic.lake = null; hid(ic.mesh); } }); for (const ic of icons) if (!ic.late && csPond(ic, ic)) hid(ic.mesh); }
      else if (k === 7) { cs.on = true; stat.build.coastOn = Math.round(now() - cs.t0); if (pk && pk.repaint) pk.repaint(); csAgain(cs.C); }
      else if (k === 8 && wcv && LK) paintWater();
      (stat.build.coastSteps || (stat.build.coastSteps = []))[k] = +(now() - t0).toFixed(1); shadowDirty = true;   // (the time of each step: the speed tools)
    }
    // a model's own lake where the coast sets the real one below its banks, Bellagio's: down under it, its fountains with it; which of its points lie over the real lake, at its true plan; the drop, at the least height it is ever drawn at, so it stays under at every zoom. o: what holds the model: the landmark, or what a late one was made as (arFit). ic.lake: puts it back
    function csPond(ic, o) { const W = o.names ? [o.names.indexOf('lvWater'), o.names.indexOf('lvSpray')] : [-1]; if (W[0] < 0) return false; const g = o === ic ? ic.mesh.geometry : o.geometry, a = g.attributes.position, A = a.array, old = A.slice(), qn = ic.mesh.quaternion, P = ic.mesh.position, tk = ic.tk || 1, sy = Math.min(ic.tv || 1, 1) / (RL ? VEX_HILLS : VEX_FAR), u = new THREE.Vector3(); let any = false;
      for (let v = 0; v < o.mat.length; v++) { if (!W.includes(o.mat[v])) continue; u.set(A[v * 3] * tk, 0, A[v * 3 + 2] * tk).applyQuaternion(qn); const lv = cs.C.lake(P.x + u.x, P.z + u.z); if (lv == null) continue; A[v * 3 + 1] -= (ic.y - lv + 0.012) / sy; any = true; }
      if (!any) return false; a.needsUpdate = true; g.computeBoundingSphere(); ic.lake = () => { A.set(old); a.needsUpdate = true; }; return true; }
    // the Port of Oakland's cranes: to the nearest point of the Outer Harbor's wharf face, which the real shore draws, to where they stand, 100 m off; the
    // lists that keep the real buildings and the trees clear of them follow (the houses' is filed once: none stand at the new spot, in the Port's yard, once the coast answers), and what stands round both is made again (csAgain)
    const CS_CRANES = proj([-122.32051, 37.81201]), csCraneIc = () => SCALE === 'true' && icons.find(q => q.id === 'portcranes');
    const avMove = (ic, x, z) => { for (const a of (pk && pk.av) || []) if (a[3] === ic.id) { a[0] = x + (a[0] - ic.x); a[1] = z + (a[1] - ic.z); } };   // (what keeps the trees clear of a landmark, by its name: a landmark may have any number of them)
    function csCranes(back) { const ic = csCraneIc(), j = icons.indexOf(ic); if (!ic) return; const o = [ic.x, ic.z, ic.hood], dx = CS_CRANES[0] - ic.x, dz = CS_CRANES[1] - ic.z, mv = (x, z, h, s) => { avMove(ic, x, z); ic.x = x; ic.z = z; ic.hood = h; ic.amid = undefined; ic.mesh.position.set(ic.x, ic.y, ic.z); ic.mesh.updateMatrix(); const b = rb.boxes && rb.boxes[j]; if (b) { b[0] += dx * s; b[2] += dx * s; b[1] += dz * s; b[3] += dz * s; } shadowDirty = true; };
      mv(CS_CRANES[0], CS_CRANES[1], hoodAt(CS_CRANES[0], CS_CRANES[1]), 1); back.push(() => mv(o[0], o[1], o[2], -1)); }
    // the Balclutha, which stood in a box of water on Pier 45: with that pier a low deck (js/map3d/coast.js lowPier) she is afloat at her real berth, on the city side of Hyde Street Pier
    const CS_SHIP = proj([-122.42172, 37.80976]);
    function csShip(back) { const ic = SCALE === 'true' && icons.find(q => q.id === 'balclutha'), j = icons.indexOf(ic); if (!ic || !cs.C.pier(ic.x, ic.z)) return; const o = [ic.x, ic.z, ic.hood, ic.y], mv = (x, z, h, y) => { const b = rb.boxes && rb.boxes[j], dx = x - ic.x, dz = z - ic.z; avMove(ic, x, z); ic.x = x; ic.z = z; ic.hood = h; ic.y = y; ic.amid = undefined; ic.mesh.position.set(x, y, z); ic.mesh.updateMatrix(); if (b) { b[0] += dx; b[2] += dx; b[1] += dz; b[3] += dz; } shadowDirty = true; };
      mv(CS_SHIP[0], CS_SHIP[1], -1, -0.02); back.push(() => mv(o[0], o[1], o[2], o[3])); }
    function csLift(i, h) { ebLift(i, h); if (!cs || !cs.k) return; try { cs.gl.lift(i, h); const J = cs.lampsIn, M = cs.C._made; if (!J) return; const a = J.sc.geometry.attributes.position; let any = false; M.lamps.forEach((q, k) => { if (q[4] === i) { a.array[(J.n0 + k) * 3 + 1] = cs.lampY[k] + h; any = true; } }); if (any) a.needsUpdate = true; if (any && cs.pools) { const b = cs.pools.geometry.attributes.position; cs.poolsAt.forEach((q, k) => { if (q[4] === i) for (let j = 0; j < 4; j++) b.array[(k * 4 + j) * 3 + 1] = q[1] - q[9] + 0.0022 + h; }); b.needsUpdate = true; } } catch (e) { csGiveUp(e); } }   // (what lies on a lifted place rises with it, its quay lamps too)
    // the quay lamps drawn with the city's scatter of lights (one draw, none of their own): its geometry made again with them after its own points, at rest
    // (csOn 6, or csPaint once the night has made the scatter); put back as it was if the coast gives up
    function csLampJoin() { if (!cs || !cs.lampY || cs.lampsIn || !scatter) return; const sc = scatter, g0 = sc.geometry, L = cs.C._made.lamps, n0 = g0.attributes.position.count, g = new THREE.BufferGeometry(), c = col('#ffd8a0');
      for (const [nm, w] of [['position', 3], ['size', 1], ['tint', 3]]) { const a = new Float32Array((n0 + L.length) * w); a.set(g0.attributes[nm].array); L.forEach((q, k) => { const o = (n0 + k) * w; if (w === 1) a[o] = 0.26 * q[3] * 0.34; else for (let j = 0; j < 3; j++) a[o + j] = nm === 'position' ? q[j] : c[j]; }); g.setAttribute(nm, new THREE.BufferAttribute(a, w)); }
      if (EBF && land.EB) { const p = g.attributes.position.array, s = g.attributes.size.array, t = g.attributes.tint.array; for (let k = 0; k < n0; k++) { const x = p[k * 3], z = p[k * 3 + 2]; if (x > 527 && x < 536 && z > 823 && z < 833 && cs.C.lake(x, z) != null) s[k] = t[k * 3] = t[k * 3 + 1] = t[k * 3 + 2] = 0; } }   // (a light of the scatter that fell in Lake Merritt, over open water, gives none)
      if (GLO) { const F = M3D.far, D = L.filter(q => q.length > 9), m = cs.pools = GLO.pools(THREE, D, F.F, F.W, M3D.post && M3D.post.clear); m.visible = false; landG.add(m); cs.poolsAt = D; cs.back.push(() => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); if (cs && cs.pools === m) cs.pools = null; }); }   // (their light on the decks: one more draw, by night and near only: updateScene)
      g.computeBoundingSphere(); sc.geometry = g; cs.lampsIn = { sc, n0 }; cs.back.push(() => { if (sc.geometry === g) { sc.geometry = g0; g.dispose(); for (let i = 0; i < HOODS.length; i++) liftLights(i); } }); for (let i = 0; i < HOODS.length; i++) if (liftV[i]) { csLift(i, liftV[i]); liftLights(i); } needs = true; }
    // ---- what stands at the Port of Oakland and round Lake Merritt (js/map3d/eastbay.js; ?m3d-eastbay=old: none of it, land.EB null) ----
    // Asked for once the coast is on and the camera is near with the East Bay in the middle of the view (EB_X: east of the city, the Bay Bridge's west span and Treasure Island), made between frames at rest in turns of 3 ms, its
    // meshes made a turn each and sent to the graphics card a few a frame while hidden (addLater), its programs warmed. Until all of it is there the coast draws the yards and the lake as it did without it, then changes over in
    // one frame (ebShow); a failure anywhere, a shader's too, puts that back (ebGiveUp). Hidden in the quiz, as the landmarks are
    let eb = null, ebOff = !land.EB || !COAST; const EB_AT = [507, 828], EB_X = 466, ebHold = new THREE.Group();
    const ebShow = on => { if (land.EB) land.EB.on.x = on ? 1 : 0; if (cs && cs.gl && cs.gl.eb) cs.gl.eb(on); shadowDirty = true; needs = true; kick(); };
    function ebGiveUp(e) { if (ebOff) return; console.warn('3D map, the port and the lake left out: ' + (e && e.stack || e)); const b = eb; eb = null; ebOff = true; if (b) { for (const s of b.sets) { for (const m of s.gl.meshes) { m.removeFromParent(); m.geometry.dispose(); } if (s.pts) { s.pts.removeFromParent(); s.pts.geometry.dispose(); const k = lightSets.indexOf(s.pts); if (k >= 0) lightSets.splice(k, 1); } } if (b.gl) b.gl.dispose(); } ebShow(false); }
    function ebAsk() { eb = { go: null, up: false, on: false, sets: [], wait: 0, ms: 0, worst: 0, t0: now() }; if (M3D.eastbay) return void ebMake(); const s = document.createElement('script'); s.src = 'js/map3d/eastbay.js'; s.async = false; s.onerror = () => { if (eb && !dead) ebGiveUp('js/map3d/eastbay.js did not load'); }; s.onload = () => { if (eb && !dead) ebMake(); }; document.head.appendChild(s); }
    const ebTop = (x, z) => { const i = hoodAt(x, z); return i >= 0 && inPolys(tiles[i].tops, x, z) ? i : HOODS.length; };   // the place whose top a point stands on, to rise with it (HOODS.length: none)
    // is a point on a block at the port, its flat top or the rim round it: BEV wide, and under the relief its lip too (js/map3d/relief.js LIPO)
    function ebRim() { const L = [], W = land.BEV + (land.at === land.flat.at ? 0 : 0.144) - 0.003; tiles.forEach(t => t.edge.forEach(r => { for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = r[j], b = r[k]; if (Math.max(a[0], b[0]) > 476 && Math.min(a[0], b[0]) < 518 && Math.max(a[1], b[1]) > 812 && Math.min(a[1], b[1]) < 840) L.push([a[0], a[1], b[0] - a[0], b[1] - a[1]]); } }));
      return (x, z) => ebTop(x, z) < HOODS.length || L.some(([ax, az, dx, dz]) => { const u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(ax + dx * u - x, az + dz * u - z) < W; }); }
    function ebMake() { try { eb.go = ebAll(eb); setTimeout(ebPump, 16); } catch (e) { ebGiveUp(e); } }
    function* ebAll(b) { const none = HOODS.length, by = cs.C._made.lake.by, lakeOf = (x, z) => { let q = null; for (const l of by) if (!q || Math.hypot(l[6] - x, l[7] - z) < Math.hypot(q[6] - x, q[7] - z)) q = l; return q && q[0] >= 0 ? q[0] : none; };   // (the place a lake's water is filed under: what floats rises with it)
      const made = yield* M3D.eastbay.make({ y: (x, z) => cs.C.yardY(x, z), ground: (x, z) => { const i = ebTop(x, z); return i < none ? hAt(i, x, z) : csY(x, z); }, dry: csDry, wet: (x, z, r) => csWet(x, z, r), lake: (x, z) => cs.C.lake(x, z), lakeOf, solid: (x, z, r) => !!rb.gen && rb.gen.solid(x, z, r, true), place: ebTop, rim: ebRim(), n: none });
      yield; b.n = made.n; b.gl = M3D.eastbay.gl(THREE, { uPlace: fabU.uPlace, uTexW: fabU.uTexW });
      for (const m of b.gl.mats) { yield; const g = new THREE.BufferGeometry(), fog = scene.fog, shade = m.isMeshDepthMaterial; if (shade) { m.side = THREE.BackSide; scene.fog = null; } try { renderer.compile(new THREE.Mesh(g, m), camera, scene); } catch (e) {} if (shade) scene.fog = fog; g.dispose(); }   // (the shadows' as the shadow pass asks for it: warmUp)
      for (const k of ['port', 'lake']) { yield; const S = made[k], s = { k, gl: yield* b.gl.half(S), pts: pointsOf(S.pts, ebHold), y: Float32Array.from(S.pts, q => q.y), at: S.pts.map(q => q.pl != null ? q.pl : ebTop(q.x, q.z)) }; if (s.pts) s.pts.visible = false; b.sets.push(s); s.gl.shadows(Q.fabShadow); for (const m of s.gl.meshes) letGo(m.geometry, { name: 'east bay' }); for (const m of s.gl.meshes.concat(s.pts || [])) { b.wait++; addLater([m], () => eb === b && (b.wait--, true), bytesOf([m]), true); needs = true; kick(); yield; } } }
    function ebPump() { const b = eb; if (!b || !b.go || dead) return; if (moving || ptrs.size || fly || hid() || !cs) return void setTimeout(ebPump, hid() ? 250 : 60); worked();
      try { const stop = now() + 3; while (now() < stop) { const t1 = now(), r = b.go.next(), ms = now() - t1; b.ms += ms; b.worst = Math.max(b.worst, ms); if (eb !== b) return; if (r.done) { b.go = null; b.took = Math.round(now() - b.t0); needs = true; return kick(); } } } catch (e) { return ebGiveUp(e); } setTimeout(ebPump, 4); }
    function ebLift(i, h) { if (!eb || !eb.up) return; for (const s of eb.sets) { if (!s.pts) continue; const a = s.pts.geometry.attributes.position; let any = false; s.at.forEach((p, k) => { if (p === i) { a.array[k * 3 + 1] = s.y[k] + h; any = true; } }); if (any) a.needsUpdate = true; } }   // (its lights rise with the place they stand on, as its meshes do in their shader)
    const ebNear = c => !!c && !!cs && cs.on && area === AREAS[0] && c.d < 160 && cur.cx > EB_X && Math.hypot(cur.cx - EB_AT[0], cur.cz - EB_AT[1]) < 30 + c.d * 0.8, ebDue = () => !ebOff && (eb ? !eb.up : ebNear(C));
    function ebStep(c) { if (ebOff) return; if (csOff) { if (eb) ebGiveUp('no coast'); else ebOff = true; return; } const b = eb; if (!b) { if (ebNear(c) && cs.k >= 9 && !moving && !ptrs.size) ebAsk(); return; }
      if (!b.up) { if (b.go || b.wait || !b.took || moving || ptrs.size) return; b.up = true; for (let i = 0; i < HOODS.length; i++) if (liftV[i]) ebLift(i, liftV[i]); ebShow(true); }   // (its last mesh is on the graphics card: the change-over)
      const on = !quiz && area === AREAS[0] && c.d < CS_D, night = !!(LK && LK.lights); if (on !== b.on) { b.on = on; b.shade = true; for (const s of b.sets) s.gl.show(on); } if (b.cast !== Q.fabShadow) { b.cast = Q.fabShadow; b.shade = true; for (const s of b.sets) s.gl.shadows(b.cast); }
      for (const s of b.sets) { if (s.gl.view(c.px, c.py, c.pz, night)) b.shade = true; if (s.pts) s.pts.visible = on && night; } if (b.shade && !moving) { b.shade = false; shadowDirty = true; needs = true; } }
    function csStep(c) { if (!cs) return; if (moving || ptrs.size) cs.quiet = false; if (!cs.joined) return; try {   // (each frame: one number compared, view; the index filled again when the view's middle has moved to other squares. At rest, a step a frame: the parts' normals and colours, then their indices, stage; then csOn's)
      if (!moving || !cs.viewed || (SANDY && cs.fineWas !== fineOn)) { cs.fineWas = fineOn; if (cs.gl.view(cur.cx, cur.cz, clamp(c.d * 0.6, 14, 90), c.d < CS_D, area === AREAS[0], clamp(c.d * 0.5, 10, 60), !fineOn)) { shadowDirty = true; cs.viewed = true; } }   // (moving: only as the hills' full relief comes or goes, what the beaches cut out of the simple one with it)
      cs.gl.fit(camera, moving || ptrs.size > 0, landG.scale.y, scene.fog.far);
      if (cs.k < 9 && !ptrs.size) { if (csQuiet()) needs = true; else csWait(); } if (cs.k < 9 && !moving && !ptrs.size && !liftAnim.size && csQuiet() && cs.seen++ >= 1) { if (cs.k) csOn(); else if (cs.gl.stage()) { cs.k = 1; for (let i = 0; i < HOODS.length; i++) if (liftV[i]) csLift(i, liftV[i]); shadowDirty = true; } } } catch (e) { csGiveUp(e); } }
    // a look's shaders cannot be made here (a compile error, renderer.debug.onShaderError below): once, the plain buildings instead. What was
    // made with the look is taken away and made again plain (the two generators read LOOK.v), with the plain shaders
    const glFree = g => { if (g && g.mats) for (const k in g.mats) g.mats[k].dispose(); };
    function lookGiveUp() {
      if (LOOK.v === '0' || dead) return; console.warn('3D map, the look of the buildings left out: the plain ones instead'); LOOK.v = '0';
      try {
        if (rb.gen && RB) { for (const [k, ch] of [...rb.chunks]) rbDrop(k, ch); rb.queue.length = 0; rb.key = ''; rbTallDrop();
          glFree(rb.gl); glFree(rb.tallGl); rb.gl = rb.plain || realGl(fabU, '0'); rb.tallGl = rb.plainTall || realGl(rb.tallU, '0'); }   // (the plain ones made and warmed at the start: warmUp)
        if (fab.gl && FB) { for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.queue.length = 0; fab.key = ''; fab.fresh = {}; if (fab.gl.rows) { fab.gl.rows.drop(); fab.gl.woodDrop(); if (st) stClear(); } glFree(fab.gl); fab.gl = fab.plain || FB.gl(THREE, fabU, '0'); }   // (the plain ones have no rows, so no street trees of theirs: stClear)
      } catch (e) { console.warn('3D map: ' + (e && e.stack || e)); }
      placeTex.needsUpdate = true; shadowDirty = true; needs = true; kick();
    }
    // a shader that cannot be made here: what it belongs to, told by its own text, is left out (the parks' ground: the land's plain shader again; a look's: the plain buildings;
    // the parks' trees: the parks; the roads' ribbons: the roads; the port's and the lake's (js/map3d/eastbay.js): both; the mountains' round Las Vegas: the old ring; the parking lots', before the street life's, whose uniforms it reads too: the lots; the city on Las Vegas's floor, before the parks' ground, whose shader it is built on: plain ground there; the tunnels' mouths, before the freeways, whose shader they are built on: the tunnels; the freeways' structure: the ribbons alone); anything else, said once in the console
    renderer.debug.onShaderError = (gl, program, vs, fs) => { let log = '', src = ''; try { log = gl.getProgramInfoLog(program) || ''; src = (fs ? gl.getShaderSource(fs) || '' : '') + '\n' + (vs ? gl.getShaderSource(vs) || '' : ''); } catch (e) {} console.error('3D map, a shader could not be made: ' + log.slice(0, 600));
      if (/\buGf[A-Z]/.test(src)) setTimeout(() => gfFail(new Error('a shader of theirs could not be made')), 0); else if (/\buLg(K|Far|Bake)\b/.test(src)) gnFail(new Error('a shader of it could not be made')); else if (/\bvTn\b/.test(src)) setTimeout(() => tnOff(new Error('their shader could not be made')), 0); else if (/\buSign\b/.test(src)) setTimeout(() => rdFlat(new Error('its shader could not be made')), 0); else if (/\bebLift\b/.test(src)) setTimeout(() => ebGiveUp(new Error('a shader of the port and the lake could not be made')), 0); else if (/\buSnow\b/.test(src)) setTimeout(() => lvhFail(new Error('their shader could not be made')), 0); else if (/\buLtK\b/.test(src)) { const e = new Error('their shader could not be made'), near = /\buLgMap\b/.test(src); if (near) { setTimeout(() => { gnDrop(e); if (lt && lt.gl) { lt.gl.plain(); needs = true; kick(); } }, 0); } else for (const l of [lt, lb]) if (l !== lt || !lt || !lt.gl || !lt.gl.reads()) ltFail(e, l); } else if (/\buLvaS\b/.test(src)) setTimeout(() => lvBack(new Error('the airfield\'s shader could not be made')), 0); else if (/\buLvE\b/.test(src)) setTimeout(() => lvPlain(new Error('its shader could not be made')), 0); else if (/\buPkLawn\b/.test(src)) setTimeout(pkGroundOff, 0); else if (/\bpkGrow\b/.test(src)) setTimeout(() => { const e = new Error('a shader of the trees could not be made'); parksGiveUp(e); if (st && st.trees) stGiveUp(e); }, 0); else if (/m3d-look/.test(src)) { if (LOOK.v !== '0') setTimeout(lookGiveUp, 0); } else if (/\buStK\b/.test(src)) setTimeout(() => stGiveUp(new Error('a shader of the street life could not be made')), 0); else if (/\buInvG\b/.test(src)) setTimeout(() => rdFail(new Error('the shader of the ribbons could not be made')), 0); };
    // ---- the roads (js/map3d/roads.js, from the list in js/map3d/roaddata.js): a plan and the flat ribbons, made once, a few
    // milliseconds at a time; the structure (decks, piers, walls, portals) in chunks near the camera, made and dropped as it moves ----
    const rd = { net: null, earth: null, bits: [], plots: null, bg: null, last: 0, soon: null, open: [], plan: null, busy: false, late: false, off: false, on: false, quiz: false, night: false, shade: false, lampsAsked: false, key: '', want: new Set(), queue: [], todo: [], job: null, chunks: new Map(), far: [], lamps: [], timer: 0, tris: 0, t: {} };
    const rdU = { uInvG: { value: 0.001 } }, RD_MAX = M3D.roads && M3D.roads.NEW ? 6 : 3, rdHold = new THREE.Group(); let rdMat = null;   // RD_MAX: the most chunks of structure asked for at once (one more may stand while the view moves on): each is a draw call; rdHold: what is made waits there, out of the scene, until it joins it (addLater)
    const paintOne = b => { const cols = b.names.map(n => col(LK.pal[n] || '#ff00ff')), a = b.mesh.geometry.attributes.color, A = LG ? LG.fresh(a) : a.array; for (let i = 0; i < b.mat.length; i++) { const c = cols[b.mat[i]]; A[i * 3] = c[0]; A[i * 3 + 1] = c[1]; A[i * 3 + 2] = c[2]; } a.needsUpdate = true; }; // (as paintBuilt, one mesh)
    // the ribbons' material: unlit, in the roads' colours; a ribbon is its real width, and never narrower on screen than its class's hair
    // (aW: [half width, half the least width in pixels]; uInvG: map units to a pixel at a unit's depth); it rises with a selected place
    // (the fabric's texture of lifts); drawn as deep as a point a little above it, so the ground's own triangles never cut it; hazed sooner than the land
    // At night, taper the far ribbons away as the hills enter the horizon haze.
    function rdFarMat() {
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); if (land.VALLEY) m.defines = { M3D_DUST: 1 };
      const give = !!(lanes && lanes.marks);   // (a big street's ribbon gives way to the road paint on the ground under it, below)
      m.onBeforeCompile = s => { s.uniforms.uInvG = rdU.uInvG; s.uniforms.uPlace = fabU.uPlace; s.uniforms.uTexW = fabU.uTexW;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOff;\nattribute vec2 aW;\nuniform float fogNear;\nuniform float fogFar;\nattribute float aHood;\nuniform float uInvG;\nuniform sampler2D uPlace;\nuniform float uTexW;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aHood >= 0.0) transformed.y += texture2D(uPlace, vec2((aHood + 0.5) / uTexW, 0.25)).a;\n{ float d = -(modelViewMatrix * vec4(transformed, 1.0)).z; float farFade = m3dS.x * smoothstep(mix(fogNear, fogFar, 0.15), mix(fogNear, fogFar, 0.47), d); transformed.xz += aOff * max(aW.y * d * uInvG, aW.x) * (1.0 - farFade); }')
          .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 up = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, ' + (FWR ? '(aW.y > 0.545 && aW.y < 0.565 ? mix(0.012, 0.06, smoothstep(24.0, 60.0, -mvPosition.z)) : 0.06)' : '0.06') + ', 0.0), 1.0); gl_Position.z = up.z / up.w * gl_Position.w; }');
        s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear * 0.8, fogNear + (fogFar - fogNear) * 0.45, vFogDepth));\n#endif');
        if (land.VALLEY) s.fragmentShader = s.fragmentShader.replace('gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor,', 'if (m3d_dst.x > 0.5) gl_FragColor.rgb = m3dDust(mix(vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11))), gl_FragColor.rgb, 0.12) * vec3(0.98, 0.92, 0.84), vFogDepth); else gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor,');
        s.uniforms.m3dG = { value: PT.shared }; s.uniforms.m3dBrush = { value: PT.brush };   // (by night, in the middle distances, asphalt with a warm stream of light and not a blue ribbon: js/map3d/paint.js NROAD)
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vNr;').replace('#include <project_vertex>', '#include <project_vertex>\nvNr = vec4(aOff, transformed.xz);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vNr;').replace('#include <color_fragment>', '#include <color_fragment>\n' + PT.NROAD('length(vNr.xy)', 'vNr.zw', '1.0', 'diffuseColor.rgb'));
        if (FWR) {   // (and has the tone of the streets painted beside it, by day; from afar its own)
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPr;').replace('#include <project_vertex>', '#include <project_vertex>\nvPr = aW.y > 0.545 && aW.y < 0.565 ? 1.0 - 0.37 * (1.0 - m3dS.x) * (1.0 - smoothstep(24.0, 60.0, -mvPosition.z)) : 1.0;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPr;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPr;'); }
        if (give) {   // a big street over ground that paints its own streets (aW.y .56): the ribbon is left out close in, so the painted ground shows. (.07: from there the ground fades its streets out, js/map3d/fabric.js visibility)
          s.uniforms.uMarksOn = lanes.U.uMarksOn; s.uniforms.uLaneK = lanes.U.uLaneK;
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vGive;').replace('#include <project_vertex>', '#include <project_vertex>\nvGive = vec4(step(0.555, aW.y) * step(aW.y, 0.565), -mvPosition.z, transformed.xz);');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGive;\nuniform float uMarksOn;\nuniform float uLaneK;').replace('#include <color_fragment>', '#include <color_fragment>\nif (uMarksOn > 0.5 && uLaneK > 0.6 && vGive.x > 0.99 && vGive.y < 15.0 && 1.5 * (length(dFdx(vGive.zw)) + length(dFdy(vGive.zw))) < 0.07) discard;\n');
        } }; if (CUT) CUT.know(m, { up: LIFT * 1.5, low: 0.1, side: 0.6, wide: 0.05 });   // (gone into the haze at half the land's distance: far off the pale land is the haze's own colour, and a ribbon on it would hang in the sky)
      return m;
    }
    // the streets made up at the ramps' ends give way to the real buildings (js/map3d/real.js makeWay), in the roads' plan: just after js/map3d/tunnels.js cut, the one step of it that is handed the roads' lines while they can still be cut. That file's own cut
    // is put back as soon as it is called, or the roads or the map fail before (cutBack), so nothing of this map is held on to. It waits for the buildings (their step comes next after the roads'); without them (rb.gen), or without that file (no WebGL 2), those streets stay as they were
    // The same step keeps the list of those lines for the buildings beside a freeway (rdWays: { L, nodes: where they meet, wet: is a point in the water, earth: the height of the roads' earth where it lies over the ground, else -Infinity }, once the roads are laid; js/map3d/real.js roadside; ?m3d-roadside=old: not kept)
    const rdWays = () => { const N = rd.net; return !roads || !N || !rd.L || !N.earthAt ? null : { L: rd.L, nodes: rd.nodes, wet: (x, z) => csWet(x, z, 0), earth: (x, z) => { try { const e = N.earthAt(x, z), i = hoodAt(x, z); return e > (i >= 0 ? hAt(i, x, z) : rdLow(x, z)) + 0.02 ? e : -Infinity; } catch (e) { rdFail(e); return -Infinity; } } }; };
    function rdMakeWay() { const way = !/[?&]m3d-okback=old(?:&|$)/.test(location.search), side = !!FWR && !/[?&]m3d-roadside=old(?:&|$)/.test(location.search); if (!TN || !TN.cut || !RB || RFLAT || !way && !side) return; const cut = TN.cut, mine = TN.cut = function* (ctx) { if (cutBack) cutBack(); yield* cut(ctx); if (side) { rd.L = ctx.L; rd.nodes = ctx.nodes; } if (!way) return; while (rbWait && !dead) yield 'turn'; if (!rb.gen) return;
        const t0 = now(); try { yield* arLend(ctx); yield* rb.gen.makeWay(ctx); } catch (e) { console.warn('3D map, the streets made up at the ramps\' ends ' + ((ctx.net.gaveWay || {}).begun ? 'make way for the real buildings only in part: ' : 'left as they were: ') + (e && e.stack || e)); } rd.t.way = Math.round(now() - t0); }; cutBack = () => { if (TN.cut === mine) TN.cut = cut; cutBack = null; }; }
    // (what the roads' plan waits for (env.wait), once each road has its height: a very short ramp whose made-up street is gone has kept a word for it till here, or the plan would have left it out as a scrap that leads nowhere; from here on it ends by itself; and San Francisco's painted streets, rdStreetsSoon)
    const rdWait = () => { const g = rd.net && rd.net.gaveWay; if (g) for (const e of g.scraps.splice(0)) e.ref2 = ''; return !!(rd.soon && rd.soon()); };
    // after the first frame: the list is added to the page (it is not in index.html's chain); the buildings wait for the plan, 4 s at most
    function rdLoad() {
      rd.busy = true; const s = document.createElement('script'), t0 = now(); s.src = M3D.roads.DATA; s.async = true;
      s.onload = () => { if (dead || rd.dead) return; rd.t.load = Math.round(now() - t0); try { rd.soon = rdStreetsSoon(); rdMakeWay(); rd.net = M3D.roads.make(M3D.roadData, { hood: FWR ? hoodGrid() : hoodAt, hAt, step: i => RL && RL.has(i) ? RL.step(i) : 0, bridges: bridges.list, valley: land.VALLEY ? (b => [b[0] - 9, b[1] - 9, b[2] + 9, b[3] + 9])(base.regionBBox('vegas')) : null, clips: M3D.roadData.areas.map(a => { const A = AREAS.find(q => q.id === a.name); if (!A || A === AREAS[0] || (land.VALLEY && A.id === 'vegas')) return null; const b = base.regionBBox(A.id); return [b[0] - 9, b[1] - 9, b[2] + 9, b[3] + 9]; }), lids: [].concat(...icons.filter(ic => ic.flat).map(ic => { const e = (M3D.extra || []).find(q => q && q.id === ic.id); return e && e.lids ? e.lids : [[ic.x, ic.z, ic.r * 1.15]]; })), flat: RFLAT, streets: STREETS, street: rdStreet, wait: rdWait }); rd.plan = rd.net.plan; rd.t.t0 = now(); if (!rd.timer) rd.timer = pumpT(rdPump); } catch (e) { rdFail(e); } };
      s.onerror = () => rdFail(new Error(M3D.roads.DATA + ' did not load'));
      document.head.appendChild(s); setTimeout(() => { if (rd.busy) { rd.busy = false; rd.late = true; needs = true; kick(); } }, FWR ? 6000 : 4000);
    }
    // the roads cannot be made: none of them, the rest as it is
    function rdFail(e) { if (cutBack) cutBack(); lipEnd(); const stood = SEAT && !!(rd.net && rd.net.ready && rd.net.earthAt);
      console.warn('3D map, the roads left out: ' + (e && e.stack || e)); for (const k of [...rd.chunks.keys()]) rdDrop(k);
      for (const f of rd.far) { landG.remove(f.mesh); f.mesh.geometry.dispose(); const i = built.indexOf(f.b); if (i >= 0) built.splice(i, 1); }
      for (const l of rd.lamps) if (l) { l.pts.removeFromParent(); l.pts.geometry.dispose(); const i = lightSets.indexOf(l.pts); if (i >= 0) lightSets.splice(i, 1); }
      if (rd.apron) { if (rd.apron.over) rd.apron.over.removeFromParent(); rd.apron.removeFromParent(); rd.apron.geometry.dispose(); rd.apron = null; } if (rd.earth) { rd.earth.mesh.removeFromParent(); rd.earth.mesh.geometry.dispose(); rd.earth = null; } for (const e of rd.open.concat(rd.bits)) { e.mesh.removeFromParent(); e.mesh.geometry.dispose(); } rd.open = []; rd.bits = []; rd.plots = rd.bg = null; rd.far = []; rd.lamps = []; rd.net = rd.plan = rd.job = null; rd.queue.length = rd.todo.length = 0; roads = null; rd.busy = false; rd.dead = true; tnOff(); seatOff(); if (stood) setTimeout(() => { if (!dead) seatAgain(); }, 0); needs = true; kick();   // (what stood on the roads' earth: again, on the ground under it; in a turn of its own, for this may come from inside a chunk being made)
      if (!dead && bridges && !bridges.off) setTimeout(bridgesBack, 0);   // (and the seven bridges where they stood before the roads, their traffic with them)
    }
    // without the roads: the bridges made again where they stood before them (models.js bridges, off), and the night's traffic on the bridges' own frames only
    function bridgesBack() {
      if (dead || !bridges || bridges.off) return; const old = bridges, nb = MD.bridges(ground, true); nb.off = true; nb.onSwap = old.onSwap;
      old.mesh.removeFromParent(); old.mesh.geometry.dispose(); const i = built.findIndex(b => b.mesh === old.mesh); if (i >= 0) built.splice(i, 1);
      if (old.pts) { old.pts.removeFromParent(); old.pts.geometry.dispose(); const j = lightSets.indexOf(old.pts); if (j >= 0) lightSets.splice(j, 1); }
      bridges = nb; nb.mesh = addBuilt(nb); if (nightBuilt) nb.pts = pointsOf(nb.lights); paintBuilt();
      if (traffic) { const to = new Map([[old.frames.gg, nb.frames.gg], [old.frames.bayWest, nb.frames.bayWest], [old.frames.bayEast, nb.frames.bayEast], [old.frames.rich, nb.frames.rich]]); traffic.cars = traffic.cars.filter(c => to.has(c.f)); for (const c of traffic.cars) c.f = to.get(c.f);
        if (traffic.pts) { traffic.pts.removeFromParent(); traffic.pts.geometry.dispose(); const j = lightSets.indexOf(traffic.pts); if (j >= 0) lightSets.splice(j, 1); }
        traffic.pts = pointsOf(traffic.cars.map(c => ({ x: 0, y: 0, z: 0, kind: c.dir > 0 ? '#fff0d0' : '#ff5846', size: 0.5 }))); if (traffic.pts) traffic.pts.frustumCulled = false; stepLife(); }
      if (wcv && LK) paintWater(); shadowDirty = true; needs = true; kick();   // (the decks' shadows painted on the water)
    }
    // their structure cannot be made: the ribbons alone, as with ?m3d-roads=flat
    function rdFlat(e) { console.warn('3D map, the roads\' structure left out: ' + (e && e.stack || e)); rd.off = true; if (!FWR || (rd.job && rd.job.kind === 'chunk')) rd.job = null; rd.queue.length = 0; for (const k of [...rd.chunks.keys()]) rdDrop(k); tnOff(); }
    const rdWork = () => FWR ? !!(rd.net && (rd.plan || rd.job || rd.todo.length || rd.queue.length || rdNext() || (rd.bg && !moving))) : !!(rd.net && (((rd.plan || rd.todo.length) && !moving) || (rd.job && (rd.job.kind === 'chunk' || !moving)) || rd.queue.length));   // (work that can go on now: the plan, the ribbons and the lamps only at rest)
    // a chunk's piece of the ribbons folded away while its structure stands (their widths set to nothing), and back
    function rdFold(k, on) { for (const f of rd.far) { const g = f.groups.get(k); if (!g) continue; const a = f.mesh.geometry.attributes.aW; if (on) a.array.fill(0, g[0] * 2, g[1] * 2); else a.array.set(f.w0.subarray(g[0] * 2, g[1] * 2), g[0] * 2); if (a.addUpdateRange) a.addUpdateRange(g[0] * 2, (g[1] - g[0]) * 2); a.needsUpdate = true; } }
    function rdDrop(k) { const ch = rd.chunks.get(k); if (ch && ch.mesh) { ch.mesh.removeFromParent(); ch.mesh.geometry.dispose(); const i = built.findIndex(b => b.mesh === ch.mesh); if (i >= 0) built.splice(i, 1); rd.tris -= ch.tris; if (ch.earth) { ch.earth.mesh.removeFromParent(); ch.earth.mesh.geometry.dispose(); ch.earth = null; } rdFold(ch.fk, false); if (moving) rd.shade = true; else shadowDirty = true; needs = true; } rd.chunks.delete(k); if (FWR) signsIdle(); }
    // the vertices of a chunk (and the lamps) that stand on place i, raised with it
    function rdLiftChunk(ch, i, h) { const lf = ch.lifts, a = ch.mesh.geometry.attributes.position; let hit = false; for (let q = 0; q < lf.length; q += 3) if (lf[q] === i) { if (!ch.y0) { ch.y0 = new Float32Array(a.count); for (let v = 0; v < a.count; v++) ch.y0[v] = a.array[v * 3 + 1]; } for (let v = lf[q + 1]; v < lf[q + 2]; v++) a.array[v * 3 + 1] = ch.y0[v] + h; hit = true; } if (hit) a.needsUpdate = true; }
    function rdLift(i, h) { try { for (const e of rdEarths()) rdRaise(e, i, h); for (const ch of rd.chunks.values()) if (ch.mesh) rdLiftChunk(ch, i, h); for (const l of rd.lamps) { const r = l && l.runs.get(i); if (!r) continue; const a = l.pts.geometry.attributes.position; for (let k = r[0]; k < r[1]; k++) a.array[k * 3 + 1] = l.y0[k] + h; a.needsUpdate = true; } } catch (e) { rdFail(e); } }
    // the night's lamps along the motorways: asked for when the night look is first on, made after the ribbons
    function rdNight() { rd.night = true; if (!rd.net || rd.plan || rd.lampsAsked) return; rd.lampsAsked = true; const a0 = area === AREAS[0] ? 0 : 1; for (const a of [a0, 1 - a0]) if (a < rd.net.areas) rd.todo.push({ kind: 'lamps', a, g: rd.net.lamps(a) }); if (!rd.timer && !byFrame()) rd.timer = pumpT(rdPump); }
    // the cars of the night's traffic on the roads' frames, when life was made before them (buildLife takes the frames that are there)
    function rdCars() {
      if (!traffic || !roads) return; const have = new Set(traffic.cars.map(c => c.f)), R = (() => { let s = 4711; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), n0 = traffic.cars.length;
      for (const f of roads.frames) if (!have.has(f)) for (const dir of [-1, 1]) { const n = Math.max(3, Math.round(f.L / 260)); for (let i = 0; i < n; i++) traffic.cars.push({ f, lat: dir * f.lat, dir, x0: (i + R() * 0.7) / n * f.L, v: 30 + R() * 8 }); }
      if (traffic.cars.length === n0) return; if (traffic.pts) { landG.remove(traffic.pts); traffic.pts.geometry.dispose(); const i = lightSets.indexOf(traffic.pts); if (i >= 0) lightSets.splice(i, 1); }
      traffic.pts = pointsOf(traffic.cars.map(c => ({ x: 0, y: 0, z: 0, kind: c.dir > 0 ? '#fff0d0' : '#ff5846', size: 0.5 }))); if (traffic.pts) traffic.pts.frustumCulled = false; stepLife();
    }
    // what a job made joins the scene: an area's ribbons, its lamps, a chunk of structure (j: the job, v: what it gave)
    function rdMade(j, v) {
      if (j.kind === 'far') { if (!v.length) return; if (!rdMat) rdMat = rdFarMat();
        for (const f of v) { if (lanes && lanes.marks) lanes.whenMarks(() => rdGive(f));
          const mesh = new THREE.Mesh(f.geometry, rdMat), b = { mesh, mat: f.mat, names: f.names }, e = { mesh, b, f, groups: f.groups, w0: f.w0, tris: f.tris, a: j.a }; letGo(f.geometry, { name: 'ribbons', skip: ['aW'], wait: () => !lanes || !lanes.marks || (rd.paved && lanes.big(0, 0) !== null) }); mesh.visible = !quiz; mesh.renderOrder = -1; mesh.matrixAutoUpdate = false; built.push(b); paintOne(b); rd.far.push(e); addLater([mesh], () => rd.far.includes(e), bytesOf([mesh]), !FWR); }   // (joins the scene in a frame at rest: addOne; the close freeways' at once, or they would not show while the map is moved)
        for (const ch of rd.chunks.values()) if (ch.mesh && ch.mesh.parent === landG) rdFold(ch.fk, true); rd.t['far' + j.a] = Math.round(now() - rd.t.t0); }
      else if (j.kind === 'lamps') { const pts = pointsOf(v, rdHold); if (!pts) return; const runs = new Map(); v.forEach((l, k) => { const r2 = runs.get(l.hood); if (r2) r2[1] = k + 1; else runs.set(l.hood, [k, k + 1]); }); pts.visible = !quiz && !!LK.lights;
        const l = rd.lamps[j.a] = { pts, runs, y0: Float32Array.from(v, q => q.y), n: v.length }; addLater([pts], () => rd.lamps[j.a] === l, bytesOf([pts]), true); for (const [i, r2] of runs) if (i >= 0 && liftV[i]) { const a = pts.geometry.attributes.position; for (let k = r2[0]; k < r2[1]; k++) a.array[k * 3 + 1] = l.y0[k] + liftV[i]; } }
      else if (!rd.want.has(j.k)) { if (v.geometry) v.geometry.dispose(); if (FWR) signsIdle(); }   // (no longer asked for while it was made: not kept)
      else if (!v.tris) rd.chunks.set(j.k, { ix: j.ix, iz: j.iz });
      else { const mesh = addBuilt(v, true, rdHold, { name: 'freeway', skip: v.lifts.length ? ['position'] : null }); if (v.geometry.attributes.aLane) { if (fwMat) fwSigns(); mesh.material = !fwMat ? deckMat : v.geometry.groups.length ? [fwMat, fwFade] : fwMat; } const ch = { ix: j.ix, iz: j.iz, mesh, lifts: v.lifts, tris: v.tris, fk: (j.ix + 2048) * 16384 + (j.iz + 2048), y0: null, earth: v.earth ? rdEarth(v.earth, false) : null }, k = j.k, both = ch.earth ? [mesh, ch.earth.mesh] : [mesh]; paintOne(built[built.length - 1]); mesh.geometry.boundingSphere.radius += 1; mesh.renderOrder = -1; mesh.matrixAutoUpdate = false;   // (drawn before the land: the ground under a road is then not shaded at all)
        rd.chunks.set(j.k, ch); rd.tris += v.tris; addLater(both, () => rd.chunks.get(k) === ch && (rdFold(ch.fk, true), moving ? (rd.shade = true) : (shadowDirty = true), true), bytesOf(both)); for (let q = 0, seen = -1; q < v.lifts.length; q += 3) { const i = v.lifts[q]; if (i !== seen && liftV[i]) rdLiftChunk(ch, i, liftV[i]); seen = i; } if (moving) rd.shade = true; else shadowDirty = true; }   // (while the map moves: into the shadows at the next rest, rdStep, not by a redraw of its own)
    }
    function rdApron(N) { const ag = N.apron && N.apron(); if (ag) { const m = rd.apron = new THREE.Mesh(ag, farMat); m.receiveShadow = true; m.matrixAutoUpdate = false; addLater([m], () => rd.apron === m, bytesOf([m]), true); if (setting) { const sm = PT.lvSetting(THREE); sm.uniforms.uSun = setting.material.uniforms.uSun; sm.polygonOffset = true; sm.polygonOffsetFactor = 0; sm.polygonOffsetUnits = 0; m.onBeforeRender = () => { if (lvhUp()) return; farMat.polygonOffset = true; farMat.polygonOffsetFactor = 0.5; farMat.polygonOffsetUnits = 4; }; m.onAfterRender = () => { farMat.polygonOffset = false; farMat.polygonOffsetFactor = farMat.polygonOffsetUnits = 0; };   // (no factor: from afar a pixel's worth of slope is more than a road stands over the ground, and the pattern lay over the roads. The sand under it is set back instead, or it shows through in shards. With the mountains of js/map3d/lvhorizon.js there is no sand under it)
               m.over = new THREE.Mesh(ag, sm); m.over.renderOrder = -1; m.over.frustumCulled = false; setting.add(m.over); } } }
    // one turn of the roads' work, as the fabric's pumps take theirs (the frame's shared turn while frames are drawn, else the idle
    // timer's, pumpT): the plan first (the buildings are let go as soon as it can say where a road is), then the nearest chunk asked for, else
    // the ribbons, else the lamps; each piece of work is a generator that is run until the time is up. The plan, the ribbons and the lamps
    // are made only at rest; what is made joins the scene through the cap on new bytes a frame (addLater; the ribbons and lamps in a frame at rest)
    function rdPump(end) {
      if (FWR) return rdPumpN(end);
      if (!end) rd.timer = 0; const N = rd.net; if (dead || !N || (!end && byFrame())) return; const still = !moving && !ptrs.size && !fly, stop = end || now() + 2; let made = false, kind = 'plan'; // (still: the plan, the ribbons and the lamps are made only at rest; a chunk of structure in any turn)
      try {
        while (now() < stop) {
          if (rd.plan) { if (!still) break; if (N.ready && !roads && lipsUp(N.near)) continue; const t1 = now(), r = rd.plan.next(); rd.t.planStep = Math.max(rd.t.planStep || 0, +(now() - t1).toFixed(1));
            if (N.ready && !roads && !lipsUp(N.near)) { roads = { near: N.near, over: N.over, frames: N.frames }; rd.busy = false; rd.t.ready = Math.round(now() - rd.t.t0); made = true; seatOff(); if (pk) { pk.chunks.clear(); if (SEAT) pk.cj = null; pk.key = ''; }   // (trees made before the plan: again, clear of the roads; and from here on the earth's height is known, seatBox)
              if (rd.late) { if (rb.gen && rb.gen.resettle) rb.gen.resettle(); for (const [k, ch] of [...rb.chunks]) rbDrop(k, ch); rb.key = ''; rbTallDrop(); for (const [k, ch] of [...fab.chunks]) fabDrop(k, ch); fab.key = ''; fab.fresh = {}; } }   // (the buildings made while the list was late: each placed again, clear of the roads)
            if (r.done) { rd.plan = N.plan = null; rd.key = ''; rd.t.plan = Math.round(now() - rd.t.t0); const a0 = area === AREAS[0] ? 0 : 1; for (const a of [a0, 1 - a0]) if (a < N.areas) rd.todo.push({ kind: 'far', a, g: N.far(a) }); if (rd.night) rdNight(); rdCars(); }   // (rd.key: the chunks asked for again, now with the portals the plan's last steps added)
            else if (r.value === 'turn') break;   // (a big allocation waits for the next turn)
            continue; }
          if (!rd.job) { let q = null; if (!rd.off) while ((q = rd.queue.shift())) if (!rd.chunks.has(q.k) && rd.want.has(q.k)) break;
            if (q) rd.job = { kind: 'chunk', k: q.k, ix: q.ix, iz: q.iz, g: N.chunk(q.ix, q.iz) }; else if (rd.todo.length && still) rd.job = rd.todo.shift(); else break; }
          if (rd.job.kind !== 'chunk' && !still) break; kind = rd.job.kind; const t1 = now(), r = rd.job.g.next(); rd.t[kind + 'Step'] = Math.max(rd.t[kind + 'Step'] || 0, +(now() - t1).toFixed(1)); if (!r.done) { if (r.value === 'turn') break; continue; }
          const j = rd.job, v = r.value; rd.job = null; made = true;
          rdMade(j, v);
        }
      } catch (e) { if (kind === 'chunk') rdFlat(e); else rdFail(e); made = true; }
      if (made) { needs = true; kick(); if (EVa) EVa.roads = (EVa.roads || 0) + 1; } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - stop + 2;
      if (rdWork() && !rd.timer && !byFrame()) rd.timer = pumpT(rdPump);
    }
    // the same for the close freeways (FWR), whose plan is several times as long. The order: the plan up to where the ribbons can be made (it says 'far'), the ribbons, the rest of the plan (short), the chunks of structure asked for, the earth
    // round the middle of the view, a plot at a time, the open country round two tunnels, the lamps; and only when none of that is left, at rest, the whole earth as one mesh, which takes the plots' place (rd.bg). All but that goes on while
    // the map is moved. Its time is its own (rdTurn), not a share of the other pumps'
    function rdPumpN(end) {
      if (!end) rd.timer = 0; const N = rd.net; if (dead || !N || (!end && byFrame())) return; const still = !moving && !ptrs.size && !fly, stop = end || now() + (still ? 7 : 2); let made = false, kind = 'plan'; if (rd.queue.length || (rd.job && rd.job.kind === 'chunk')) signsAhead();
      const step = (k, g) => { kind = k; const t1 = now(), r = g.next(), d = now() - t1; if (d > (rd.t[k + 'Step'] || 0)) rd.t[k + 'Step'] = +d.toFixed(1); return r; }, join = (e, ok) => addLater([e.mesh], ok, bytesOf([e.mesh])), shade = () => { if (moving) rd.shade = true; else shadowDirty = true; return true; };
      try {
        while (now() < stop) { const t0 = now();
          if (!rd.job && rd.plan && !rd.todo.length) { if (N.ready && !roads && lipsUp(N.near)) continue; const r = step('plan', rd.plan);   // (lipsUp: the ground's shelves under the roads first, a place a pass, as in rdPump)
            if (r.value === 'far') { rd.t.flat = Math.round(now() - rd.t.t0); const a0 = area === AREAS[0] ? 0 : 1; for (const a of [a0, 1 - a0]) if (a < N.areas) rd.todo.push({ kind: 'far', a, g: N.far(a) }); continue; }
            if (N.ready && !roads && !lipsUp(N.near)) { roads = { near: N.near, over: N.over, frames: N.frames }; rd.busy = false; rd.t.ready = Math.round(now() - rd.t.t0); made = true; seatOff(); if (pk) { if (pk.chunks.size) pk.old = pk.chunks; pk.chunks = new Map(); pk.cj = null; pk.key = ''; }
              if (rd.late) { if (rb.gen && rb.gen.resettle) rb.gen.resettle(); for (const ch of rb.chunks.values()) ch.redo = true; rb.key = ''; for (const q of rb.tall) q.redo = rb.redo = true; if (rb.redo && !rb.tallTimer && !byFrame()) rb.tallTimer = pumpT(tallPump); for (const ch of fab.chunks.values()) ch.redo = true; fab.key = ''; fab.fresh = {}; } }   // (as in rdPump, but what stands already stands on, each piece until the one that takes its place joins: fabWas, tallPump, pkFill)
            if (r.done) { rd.plan = N.plan = null; rd.key = ''; rd.t.plan = Math.round(now() - rd.t.t0); if (RL && !rd.h0) { const h0 = rd.h0 = RL.heightAt; RL.heightAt = (x, z) => { const h = h0(x, z); if (!rd.net || !rd.net.earthAt) return h; try { return Math.max(h, rd.net.earthAt(x, z)); } catch (e) { rdFail(e); return h; } }; }   // (asked by the camera, outside any other try)
              rd.plots = N.plots(); rd.todo.push({ kind: 'open', g: rdOpenG(N) }); if (rd.night) rdNight(); rdCars(); rdApron(N); rd.bg = rdWhole(N); }
            else if (r.value === 'turn') break;
            continue; }
          if (!rd.job) { let q = null; const f = rd.todo.findIndex(j => j.kind === 'far'); if (f >= 0) rd.job = rd.todo.splice(f, 1)[0];
            else { if (!rd.off && !(rd.soon && rd.soon())) while ((q = rd.queue.shift())) if (!rd.chunks.has(q.k) && rd.want.has(q.k)) break;   // (not while San Francisco's painted streets are on their way: the chunks would be made, dropped and made again, rdStep)
              if (q) rd.job = { kind: 'chunk', k: q.k, ix: q.ix, iz: q.iz, g: N.chunk(q.ix, q.iz) }; else if ((q = rdPlot())) rd.job = { kind: 'earth', q, g: rdPlotG(N, q) }; else if (rd.todo.length) rd.job = rd.todo.shift(); } }
          if (!rd.job) { if (!rd.bg || !still) break; const r = step('whole', rd.bg); if (r.done) { rd.bg = null; made = true; } else if (r.value === 'turn') break; continue; }
          const j = rd.job, r = step(j.kind, j.g); if (!r.done) { if (r.value === 'turn') break; continue; }
          const v = r.value; rd.job = null; made = true;
          if (j.kind === 'far' || j.kind === 'chunk' || j.kind === 'lamps') rdMade(j, v);
          else if (j.kind === 'earth') { if (v && !rd.earth) { rd.bits.push(v); join(v, () => rd.bits.includes(v) && shade()); } }
          else for (const e of v) { rd.open.push(e); rdLay(e); join(e, () => rd.open.includes(e) && shade()); }
          const d = now() - t0; if (d > (rd.t.joinStep || 0)) rd.t.joinStep = +d.toFixed(1);
        }
      } catch (e) { if (kind === 'chunk') rdFlat(e); else rdFail(e); made = true; }
      if (made) { needs = true; kick(); if (EVa) EVa.roads = (EVa.roads || 0) + 1; } if (EVa && !end) EVa.pumpTimers = (EVa.pumpTimers || 0) + now() - stop + 2;
      if (rdWork() && !rd.timer && !byFrame()) rd.timer = pumpT(rdPump);
    }
    // the roads' own time, once a frame, after the other pumps': a share of what has passed since the last (so that a slow device, whose frames are long, gets as far in a second as a fast one's share allows): half at rest, a fifth while the map moves, in turns of 14 ms at most (9); more of it, and 22 ms (12), until the ribbons can be made: till then there is no road at all
    function rdTurn() { if (!FWR || !rdWork() || dead) return; const t = now(), gap = t - rd.last, mv = moving || ptrs.size || fly, first = !rd.net.flat; { const lim = t + (mv ? clamp(gap * (first ? 0.35 : 0.22), 3, first ? 12 : 9) : clamp(gap * (first ? 0.9 : 0.55), first ? 8 : 5, first ? 22 : 14)); rdPumpN(lim); if (PH) { const t1 = now(); if (t1 > lim) unit('roads past its turn', t1 - lim); } } rd.last = now(); }
    // the plot of earth to be made next: the nearest to the middle of the view that has none yet, within RD_EARTH of it; none once the whole stands
    const RD_EARTH = 45; function rdNext() { if (!rd.plots || rd.earth) return null; let best = null, bd = RD_EARTH; for (const q of rd.plots) { if (q.on) continue; const d = Math.hypot(q.x - cur.cx, q.z - cur.cz); if (d < bd) { bd = d; best = q; } } return best; }   // (rdNext: which one; rdPlot: that one taken)
    function rdPlot() { const q = rdNext(); if (q) q.on = true; return q; }
    function* rdPlotG(N, q) { const v = yield* N.earth(q); return v ? yield* rdEarthG(v) : null; }
    function* rdWhole(N) { const v = yield* N.earth(); if (!v) return; const e = yield* rdEarthG(v), m = e.mesh; addLater([m], () => { if (rd.net !== N) return false; for (const b of rd.bits) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); } rd.bits = []; rd.earth = e; try { rdTint(e); rdLay(e); } catch (e2) { rdFail(e2); return false; } shadowDirty = true; return true; }, bytesOf([m]), true); }
    // the open country round two tunnels (js/map3d/tunnels.js): it throws and takes no shadows, and is lit as if its slopes were gentler than they are: a whole north slope stood black at a winter noon
    function* rdOpenG(N) { const out = []; for (const g of yield* N.open()) { const e = yield* rdEarthG(g), nA = e.mesh.geometry.attributes.normal; e.mesh.castShadow = e.mesh.receiveShadow = false; if (nA) { const A = nA.array; for (let i = 0; i < A.length; i += 3) { const y = A[i + 1] + 1.2, l = Math.hypot(A[i], y, A[i + 2]) || 1; A[i] /= l; A[i + 1] = y / l; A[i + 2] /= l; } nA.needsUpdate = true; } out.push(e); yield; } return out; }
    // the road tunnels' mouths (js/map3d/tunnels.js): each a mesh of its own, near the middle of the view; one that can not be made: none of them, the ground whole again
    let tn = null, tnMat = null;
    function tnStep(show) { if (!TN || !TN.all.length || tn === false) return; try {
      if (!tn) { if (!show) return; tnMat = TN.material(fwMat || builtMat); if (fwMat) tnMat.defines = Object.assign({}, tnMat.defines, fwMat.defines); tn = TN.manager({ mouths: TN.all, near: rdNear, lift: i => liftV[i], turf: (i, x, z) => { if (i >= 0) return [placeData[i * 4], placeData[i * 4 + 1], placeData[i * 4 + 2]]; const t = rdTurf(), k = rd.net && rd.net.turf ? rd.net.turf(x, z) : 0; return LK.land.map((v, q) => lerp3(v, t[q], k)); }, changed: () => { shadowDirty = true; needs = true; kick(); }, drop: o => { for (const m of [o.mesh, o.pts]) if (m) { m.removeFromParent(); m.geometry.dispose(); } const i = built.findIndex(b => b.mesh === o.mesh), j = lightSets.indexOf(o.pts); if (i >= 0) built.splice(i, 1); if (j >= 0) lightSets.splice(j, 1); },
        add: v => { const mesh = addBuilt(v), pts = pointsOf(v.lights); mesh.material = tnMat; mesh.matrixAutoUpdate = false; paintOne(built[built.length - 1]); return { mesh, pts, tris: v.tris }; } }); }
      tnMat.roughness = (fwMat || builtMat).roughness; tnMat.emissiveIntensity = builtMat.emissiveIntensity; const t = tn; if (t.step(show, cur.cx, cur.cz)) worked(); if (!tn) t.clear();   // (a question of the roads failed as a mouth was made, rdFail: that one too)
    } catch (e) { tnOff(e); } }
    // no tunnels from here on: what stands is taken away and the ground is whole (e: why, where it is theirs; else the roads went: rdFail, rdFlat)
    function tnOff(e) { if (tn === false) return; if (e) console.warn('3D map, the tunnels left out: ' + (e && e.stack || e)); if (tn) try { tn.clear(); } catch (e2) {} tn = false; if (TN && TN.U.uTnB.value) TN.U.uTnB.value.set(0, 0, 0, 0); shadowDirty = true; needs = true; kick(); }
    // how far a point is from the middle of the nearest street painted on San Francisco's ground (js/map3d/fabric.js uAvenues); null: not known (yet, or there): no bank of a road comes down on one
    const rdStreet = (x, z) => { const g = M3D.garden, m = lanes && g && lanes.U.uAvenues.value.image; if (!m || m.width < 2) return null; const u = Math.floor((x - g.left) * g.scale), v = Math.floor((z - g.top) * g.scale); return u < 0 || v < 0 || u >= m.width || v >= m.height ? null : m.data[v * m.width + u] / 255 * 0.19 * 1.5; };
    // the close freeways (FWR) are planned before a zoom has asked for San Francisco's streets, and where a ramp comes down on one depends on them: they are asked for with the freeways' list, near the city; what it gives says whether they are still on their way (1.5 s at most)
    const rdStreetsSoon = () => { if (!FWR || !lanes || !M3D.garden) return null; const g = M3D.garden, m = 16, x = cur.cx, z = cur.cz, t1 = now() + 1500; if (x < g.left - m || x > g.left + g.width / g.scale + m || z < g.top - m || z > g.top + g.height / g.scale + m) return null; lanes.ask(x, z, streetReady); return () => rdStreet(g.left + 1, g.top + 1) === null && now() < t1; };
    const rdOpen = (x, z) => { const h = rd.open.length ? rdLow(x, z) : 0; return h > land.LAND_TOP + 0.02 ? h : 0; };   // the open country round two tunnels, over the flat land; 0: none there
    const rdLow = (x, z) => { const N = rd.net; return N && N.low && N.ready ? N.low(x, z) : land.lowAt(x); };   // the land outside every place: flat but for the open country round two tunnels (js/map3d/roads.js low0)
    // the earth the roads lie on (js/map3d/roads.js earth, bank): a mesh in the land's own material, each corner in the colour of the ground it stands on (its place's, or the open land's), taken again when that
    // colour changes (rdTint), and raised with its place
    const lerp3 = (a, b, t) => a + (b - a) * t, rdTurf = () => { const a = pkU.uPkLawn.value, b = pkU.uPkDeep.value; return [a.r * 0.55 + b.r * 0.45, a.g * 0.55 + b.g * 0.45, a.b * 0.55 + b.b * 0.45]; };   // (the open country's grass: the parks' own greens)
    const LVSAND = [0.78, 0.74, 0.86];   // (the banks round Las Vegas: the bare land under the valley's own pattern, as the desert beside them is drawn)
    function rdEarth(v, cast = true) { const g = rdEarthG(v, cast); let r; do r = g.next(); while (!r.done); return r.value; }
    function* rdEarthG(v, cast = true) { const mesh = new THREE.Mesh(v.geometry, tileMat), e = { mesh, hood: v.hood, by: new Map(), y0: null, turf: v.turf || null }; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; for (let i = 0; i < v.hood.length; i++) { if ((i & 8191) === 8191) yield; const h = v.hood[i]; let l = e.by.get(h); if (!l) e.by.set(h, l = { at: [], c: '' }); l.at.push(i); } e.lv = !!setting && v.geometry.attributes.position.getX(0) > 2500; yield* rdSoft(e); yield; yield* rdTintG(e); yield; rdLay(e); letGo(v.geometry, { name: 'earth', only: ['normal', 'index', 'aBlock'] }); return e; }
    const rdLay = e => { for (const i of e.by.keys()) if (i >= 0 && (liftV[i] || e.y0)) rdRaise(e, i, liftV[i]); };   // (as high as its places are lifted now)
    const rdTint = e => { const g = rdTintG(e); while (!g.next().done); };
    function* rdTintG(e) { const a = e.mesh.geometry.attributes.color, A = a.array; let any = false; const S = lanes && fineMesh && fineMesh.geometry.getAttribute('aBlock'), B = S && (e.mesh.geometry.getAttribute('aBlock') || (e.mesh.geometry.setAttribute('aBlock', new THREE.BufferAttribute(new Float32Array(a.count * 4), 4)), letGo(e.mesh.geometry, { name: 'earth', only: ['aBlock'] }), e.mesh.geometry.getAttribute('aBlock'))); for (const [h, l] of e.by) { const bo = B && h >= 0 && tiles[h].fine ? tiles[h].fine.v0 * 4 : -1, bz = bo >= 0 ? S.array[bo + 2] : 0; if (bz < 0 && l.bz !== bz) { l.bz = bz; for (const i of l.at) { B.array[i * 4 + 2] = bz; B.array[i * 4 + 3] = S.array[bo + 3]; } B.needsUpdate = needs = true; } const q = h * 4, tf = h < 0 && e.turf ? rdTurf() : null, c = h < 0 ? rdBare(e) : [placeData[q], placeData[q + 1], placeData[q + 2]], al = h < 0 ? 1 : pkHas && !pkHas[h] ? alphaNow[h] * 0.5 : 0.5 + alphaNow[h] * (gdOn ? 0.478 : 0.5), key = c[0] + ',' + c[1] + ',' + c[2] + ',' + al + (tf ? ',' + tf : ''); if (l.c === key) continue; l.c = key; any = true; const v = [c[0], c[1], c[2], al].map(x => Math.round(clamp(x, 0, 1) * 65535)); let n = 0; for (const i of l.at) { if ((++n & 16383) === 0) yield; A[i * 4] = v[0]; A[i * 4 + 1] = v[1]; A[i * 4 + 2] = v[2]; A[i * 4 + 3] = v[3]; if (tf) for (let k = 0; k < 3; k++) A[i * 4 + k] = Math.round(clamp(lerp3(c[k], tf[k], e.turf[i]), 0, 1) * 65535); } } if (any) { yield; yield* rdBlend(e, A); a.needsUpdate = true; needs = true; } }
    // where the earth runs over the edge of a place its colour goes over into the next one's in a band, not tooth by tooth: the corners near such an edge, each with its neighbours
    const rdBare = e => e.lv ? LK.land.map((v, k) => v * LVSAND[k]) : LK.land;
    function* rdSoft(e) { e.soft = null; if (e.by.size < 2) return; const I = e.mesh.geometry.index.array, H = e.hood, n = I.length; let M = new Set(); for (let t = 0; t < n; t += 3) { if (t % 24576 === 24573) yield; if (H[I[t]] !== H[I[t + 1]] || H[I[t]] !== H[I[t + 2]]) { M.add(I[t]); M.add(I[t + 1]); M.add(I[t + 2]); } } if (!M.size) return;
      for (let r = 0; r < 2; r++) { const N = new Set(M); for (let t = 0; t < n; t += 3) { if (t % 24576 === 24573) yield; if (M.has(I[t]) || M.has(I[t + 1]) || M.has(I[t + 2])) { N.add(I[t]); N.add(I[t + 1]); N.add(I[t + 2]); } } M = N; }
      const by = new Map(); for (const i of M) by.set(i, new Set()); yield; for (let t = 0; t < n; t += 3) { if (t % 24576 === 24573) yield; for (let q = 0; q < 3; q++) { const l = by.get(I[t + q]); if (l) { l.add(I[t + (q + 1) % 3]); l.add(I[t + (q + 2) % 3]); } } } yield; e.soft = [...by].map(([i, l]) => [i, ...l]); }
    function* rdBlend(e, A) { if (!e.soft) return; let n = 0; const S = e.soft, O = new Float32Array(S.length * 3); for (const [h, l] of e.by) { const q = h * 4, c = h < 0 ? rdBare(e) : [placeData[q], placeData[q + 1], placeData[q + 2]]; const tf = h < 0 && e.turf ? rdTurf() : null; for (const i of l.at) { if ((++n & 32767) === 0) yield; for (let k = 0; k < 3; k++) A[i * 4 + k] = Math.round(clamp(tf ? lerp3(c[k], tf[k], e.turf[i]) : c[k], 0, 1) * 65535); } }
      for (let it = 0; it < 4; it++) { yield; for (let s = 0; s < S.length; s++) for (let k = 0; k < 3; k++) { let v = 0; const l = S[s]; for (let q = 0; q < l.length; q++) v += A[l[q] * 4 + k]; O[s * 3 + k] = v / l.length; } for (let s = 0; s < S.length; s++) for (let k = 0; k < 3; k++) A[S[s][0] * 4 + k] = O[s * 3 + k]; } }
    function rdRaise(e, i, h) { const l = e.by.get(i); if (!l) return; const a = e.mesh.geometry.attributes.position; if (!e.y0) { e.y0 = new Float32Array(a.count); for (let v = 0; v < a.count; v++) e.y0[v] = a.array[v * 3 + 1]; } for (const v of l.at) a.array[v * 3 + 1] = e.y0[v] + h; a.needsUpdate = true; }
    const rdEarths = () => { const l = rd.earth ? [rd.earth, ...rd.open] : [...rd.bits, ...rd.open]; for (const ch of rd.chunks.values()) if (ch.earth) l.push(ch.earth); return l; };
    // each frame: the ribbons' scale; which chunks of structure the view asks for (from the scale at which a deck's height shows: the
    // RD_MAX nearest to a point a little towards the camera from the middle of the view), looked at again only when that point has
    // moved half a chunk; the others are dropped, but for one (so a view that hovers between two does not make and drop them in turn)
    function rdStep(c) { try {   // (a throw here leaves the roads out, not the map: rdFail)
      const N = rd.net; if (FWR && N) { rdU.uInvG.value = 2 / (F * H); for (const f of rd.far) f.mesh.visible = !quiz; } if (!N || !roads) return; rdU.uInvG.value = 2 / (F * H); if (rd.shade && !moving) { rd.shade = false; shadowDirty = true; }
      if (!rd.paved && rdStreet(lanes && M3D.garden ? M3D.garden.left + 1 : 0, lanes && M3D.garden ? M3D.garden.top + 1 : 0) !== null) { rd.paved = true; if (N.again) N.again(); if (FWR && rd.job && rd.job.kind === 'chunk') rd.job = null; if (FWR && lanes.marks) lanes.whenMarks(() => { for (const e of rd.far) rdGive(e.f); }); for (const k of [...rd.chunks.keys()]) rdDrop(k); rd.key = ''; }   // (the streets are known now: the banks made before them again, and the chunk in the making, half of it worked out without them, from the start)
      for (const e of rdEarths()) { rdTint(e); e.mesh.visible = !quiz; if (e.lv && land.VALLEY && lvFloor && (e.mesh.material === tileMat || (lvFloor.plain && e.mesh.material === rd.bank))) { if (!lvFloor.plain && !rd.bank) { rd.bank = lvFloorMat(lvFloor.geometry.userData, true); if (TN) TN.hole(rd.bank); } e.mesh.material = lvFloor.plain ? lvFloor.material : rd.bank; } }   // (a bank in the Las Vegas valley: the floor's own ground, by day and by night)
      if (rd.quiz !== !!quiz) { rd.quiz = !!quiz; for (const f of rd.far) f.mesh.visible = !quiz; for (const l of rd.lamps) if (l) l.pts.visible = !quiz && !!LK.lights; }   // (the quiz hides the roads, as it hides the landmarks: they are hints)
      if (RFLAT || rd.off) return;
      const on = !quiz && kNow() > (rd.on ? 6 : 7); tnStep(on);
      if (!on) { if (rd.on) { rd.on = false; rd.key = ''; rd.queue.length = 0; for (const k of [...rd.chunks.keys()]) rdDrop(k); } return; }
      rd.on = true; const S = N.CS, sx = (c.px - cur.cx) * 0.35, sz = (c.pz - cur.cz) * 0.35, sl = Math.hypot(sx, sz), sk = sl > 8 ? 8 / sl : 1, fx = cur.cx + sx * sk, fz = cur.cz + sz * sk, key = Math.floor(fx * 2 / S) + ',' + Math.floor(fz * 2 / S);
      if (key !== rd.key) { rd.key = key; const all = [], i0 = Math.floor(fx / S), j0 = Math.floor(fz / S);
        for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) if (N.has(i, j)) all.push({ k: i * 65536 + j, ix: i, iz: j, d: Math.hypot((i + 0.5) * S - fx, (j + 0.5) * S - fz) });
        all.sort((a, b) => a.d - b.d); rd.want = new Set(all.slice(0, RD_MAX).map(q => q.k)); const keep = new Set(all.slice(0, RD_MAX + 1).map(q => q.k));
        rd.queue = all.slice(0, RD_MAX).filter(q => !rd.chunks.has(q.k)); for (const k of [...rd.chunks.keys()]) if (!keep.has(k)) rdDrop(k); }
      if (rdWork() && !rd.timer && !byFrame()) rd.timer = pumpT(rdPump);
    } catch (e) { rdFail(e); } }

    // each frame: how far the fabric stands for the zoom, the circle of ground it stands in (a little ahead of the middle of a
    // tilted view), which chunks that asks for, and each chunk's own rise when it is new
    function fabStep(dt, c) {
      if (RL) lineUp.value = 0.04;                                      // a line laid on the relief is drawn as deep as a point a little above it: the ground's own triangles never cut it
      if ((!fab.gl && !rb.gl) || fineBusy || rd.busy) return false;      // (the fabric waits for the ground it will stand on, and for the plan of the roads it keeps clear of)
      const k = kNow(), tgt = quiz ? 0 : smooth(k, FK0, FK1) * (Q.fab > 0 ? 1 : 0), U = fabU, made = (o, kk) => { const ch = o.chunks.get(kk); return !!ch && !ch.redo; }; let anim = false;
      if (tgt !== U.uGrow.value) { U.uGrow.value = tgt; shadowDirty = true; }
      const R1 = clamp(c.d * (2 + 2.4 * smooth(c.ph, 0.9, 1.4)), 26, 84), fx = cur.cx, fz = cur.cz;
      U.uFocus.value.set(fx, fz, R1 * 0.86, R1); lineUp.value = Math.max(RL ? 0.04 : 0, tgt * Math.min(1, 0.2 / Math.max(0.05, Math.sin(c.ph) * Math.cos(c.ph)))); // a line shows over a house that stands 0.2 or more in front of it (the fabric keeps that street clear), and no further through a wall
      if (k > FK0 * 0.75 && !quiz && Q.fab > 0) {
        const i0 = Math.floor((fx - R1) / CS), i1 = Math.floor((fx + R1) / CS), j0 = Math.floor((fz - R1) / CS), j1 = Math.floor((fz + R1) / CS), key = [i0, i1, j0, j1].join(',');
        if (fab.gl && key !== fab.key) { fab.key = key; const q = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = Math.hypot((i + 0.5) * CS - fx, (j + 0.5) * CS - fz), kk = i * 65536 + j; if (d > R1 + CS * 0.7 || made(fab, kk) || !fabLand(i, j)) continue; q.push({ k: kk, ix: i, iz: j, d }); } q.sort((a, b) => a.d - b.d); fab.queue = q; }
        if (fab.queue.length && !fab.timer && !byFrame()) fab.timer = pumpT(fabPump);
        if (rb.gen) { const a0 = Math.floor((fx - R1) / RCS), a1 = Math.floor((fx + R1) / RCS), b0 = Math.floor((fz - R1) / RCS), b1 = Math.floor((fz + R1) / RCS), rk = [a0, a1, b0, b1].join(',');
          if (rk !== rb.key) { rb.key = rk; const q = []; for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) { const d = Math.hypot((i + 0.5) * RCS - fx, (j + 0.5) * RCS - fz), kk = i * 65536 + j; if (d > R1 + RCS * 0.7 || made(rb, kk) || !rb.gen.has(i, j)) continue; q.push({ k: kk, ix: i, iz: j, d }); }
            for (const [kk, out] of rb.gen.wide) { const i = kk >> 16, j = kk & 65535, d = Math.hypot((i + 0.5) * RCS - fx, (j + 0.5) * RCS - fz); if (d < R1 + RCS * 0.7 + out && !made(rb, kk) && !q.some(o => o.k === kk)) q.push({ k: kk, ix: i, iz: j, d }); }   // (some of the Strip's, whose buildings reach out of their square)
            q.sort((a, b) => a.d - b.d); rb.queue = q; }
          if (rb.queue.length && !rb.timer && !byFrame()) rb.timer = pumpT(rbPump); }
      }
      const f = U.uFocus.value;
      if (lanes) { if (PT.NM.on && dark && c.d < 200 && c.d > 40) lanes.update(fx, fz, 40, tgt, streetReady); lanes.update(fx,fz,c.d,tgt,streetReady); if (GV === 'b' && gdOn && tgt > 0 && c.d < 100) lanes.ask(fx, fz, streetReady); }   // (by night the city's street plan is asked for two zooms earlier, for its lamps; for the ground's paint, one)
      U.uRowDetail.value = 1 - smooth(c.d, 14, 25); U.uEye.value.set(c.px, c.py, c.pz, c.g);
      for (const ch of fab.chunks.values()) {
        if (ch.slot == null) continue;
        if (ch.g < 1 && tgt > 0 && !ch.wait) { ch.g = RM.matches ? 1 : Math.min(1, ch.g + dt / 450); placeData[(TW + ch.slot) * 4] = 1 - Math.pow(1 - ch.g, 3); placeTex.needsUpdate = true; anim = true; shadowDirty = true; }
        const vis = tgt > 0 && fabDist(ch, f) < R1 + CS;
        // Only the nearby blocks need the extra eight triangles for projecting windows.
        // The fade ends at 14 units, plus up to half the diagonal of a block of tiles.
        if (vis && ch.b && ch.b.geometry.userData.plainCount) {
          const g = ch.b.geometry;
          g.setDrawRange(0, U.uRowDetail.value > 0 && fabDist(ch, f) < 14 + CS*.71 ? g.index.count : g.userData.plainCount);
        }
        if (ch.b) { ch.b.visible = vis; ch.b.geometry.instanceCount = Math.ceil(ch.nb * Q.fab); ch.b.castShadow = Q.fabShadow; }
        if (ch.t) { ch.t.visible = vis; let n = ch.nt * Q.fab; const g = ch.t.geometry, yards = g.userData.yards;
          if (yards != null && vis) { const dx = Math.max(ch.ix * CS - c.px, 0, c.px - (ch.ix + 1) * CS), dz = Math.max(ch.iz * CS - c.pz, 0, c.pz - (ch.iz + 1) * CS), fine = c.g / Math.max(0.5, Math.hypot(dx, dz, Math.max(0, c.py - ch.t.userData.box[4]))); if (fine < 40 || Q.fab < 1) n = yards * Q.fab; }   // (pixels to a unit where the chunk is nearest: no street trees from where they have shrunk to nothing: js/map3d/grove.js)
          g.instanceCount = Math.ceil(n); ch.t.castShadow = Q.fabShadow; }
        if (ch.o) { ch.o.visible = vis; ch.o.geometry.instanceCount = Math.ceil(ch.no * Q.fab); ch.o.castShadow = Q.fabShadow; }
        if (ch.r) { ch.r.visible = vis; ch.r.geometry.instanceCount = Math.ceil(ch.nr * Q.fab); ch.r.castShadow = Q.fabShadow; }
      }
      if (fab.gl && fab.gl.rows && rowsNear(c, fx, fz, tgt > 0)) shadowDirty = true;
      if (fab.gl && fab.gl.rows && fab.gl.wood(fab.chunks, U.uEye.value, c, W, H, landG, Q.fabShadow, tgt > 0)) shadowDirty = true;
      for (const ch of rb.chunks.values()) { // the real buildings: the same rise; a lighter picture keeps the tallest half, then quarter, of each chunk
        if (!ch.m) continue;
        if (ch.g < 1 && tgt > 0 && !ch.wait) { ch.g = RM.matches ? 1 : Math.min(1, ch.g + dt / 450); placeData[(TW + ch.slot) * 4] = 1 - Math.pow(1 - ch.g, 3); placeTex.needsUpdate = true; anim = true; shadowDirty = true; }
        const vis = tgt > 0 && rbDist(ch, f) < R1 + RCS + (rb.gen && rb.gen.wide.get(ch.ix * 65536 + ch.iz) || 0), near = vis && rbNear(ch, [ch.ix * RCS, ch.iz * RCS, (ch.ix + 1) * RCS, (ch.iz + 1) * RCS], c);
        if (!vis && ch.near) nearDrop(ch); nearShow(ch, near); ch.m.visible = vis && !near; ch.m.castShadow = Q.fabShadow; ch.m.geometry.setDrawRange(0, Q.fab >= 1 ? Infinity : Q.fab >= 0.5 ? ch.half : ch.quarter);
      }
      // the tall real buildings: from the city-wide view inwards (they rise between these distances), everywhere they are, each group grown in when it is new
      if (rb.tallGl) { const tt = quiz ? 0 : 1 - smooth(Math.log(c.d), Math.log(TALL_D[0]), Math.log(TALL_D[1]));
        if (tt !== rb.tallU.uGrow.value) { rb.tallU.uGrow.value = tt; shadowDirty = true; }
        if (tt > 0 && rb.gen && rb.tallNext < rbTalls()) { rb.tallGo = true; if (!rb.tallTimer && !byFrame()) rb.tallTimer = pumpT(tallPump); }
        for (const t of rb.tall) { if (t.g < 1 && tt > 0 && !t.wait) { t.g = RM.matches ? 1 : Math.min(1, t.g + dt / 450); placeData[(TW + t.slot) * 4] = 1 - Math.pow(1 - t.g, 3); placeTex.needsUpdate = true; anim = true; shadowDirty = true; }
          const near = tt > 0.02 && rbNear(t, t.box, c); if (!(tt > 0.02) && t.near) nearDrop(t);
          nearShow(t, near); t.m.visible = tt > 0.02 && !near; t.m.castShadow = Q.fabShadow; } }
      if (rb.queue.length && !rb.timer && !byFrame()) rb.timer = pumpT(rbPump);   // (the near forms just asked for)
      return anim;
    }

    // The sea's texture: the open ocean deep, lightening towards every shore, the shallows along it, and soft shadows painted on the
    // water (a contact shade on the side away from the light, each bridge deck's shadow moved by its height). The wide soft glow is
    // drawn small and stretched, which blurs it the same in every browser (canvas filters are not in all of them).
    function paintWater() {
      const c = wcv.getContext('2d'), Wp = wcv.width, Hp = wcv.height, L = LK, [bx0, bz0] = wbox;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.fillStyle = L.deep; c.fillRect(0, 0, Wp, Hp);
      const path = new Path2D(), old = new Path2D(); for (const l of wcv.shore) l.forEach((p, k) => { const f = k ? 'lineTo' : 'moveTo'; path[f](p[0], p[1]); if (!l.real) old[f](p[0], p[1]); });   // (old: the shore as the blocks draw it; the real shore, js/map3d/coast.js, has the wash's own line and band close in instead of the rim and the sand)
      { const q = 1 / 18, sm = document.createElement('canvas'); sm.width = Math.ceil(Wp * q); sm.height = Math.ceil(Hp * q); const g = sm.getContext('2d');
        g.setTransform(wsc * q, 0, 0, wsc * q, -bx0 * wsc * q, -bz0 * wsc * q); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = L.water;
        for (const w of [300, 230, 170, 120, 84, 56, 34]) { g.globalAlpha = 0.17; g.lineWidth = w; g.stroke(path); }
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(sm, 0, 0, Wp, Hp); }
      c.setTransform(wsc, 0, 0, wsc, -bx0 * wsc, -bz0 * wsc); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = L.shallow;
      for (const [w, a] of [[44, .05], [30, .07], [19, .1], [11, .14], [6, .2], [2.6, .3]]) { c.globalAlpha = Math.min(1, a * L.shore); c.lineWidth = w; c.stroke(path); }
      if (L.rim) { c.globalAlpha = 0.55; c.strokeStyle = L.rim; c.lineWidth = 1.1; c.stroke(old); }
      // sand along the open ocean: the shore west of a line drawn just inland of the Pacific coast, from Bodega Bay to Pescadero
      { if (!wcv.sand) { const line = [[38.5, -123.02], [38.0, -122.8], [37.9, -122.62], [37.835, -122.5], [37.78, -122.503], [37.7, -122.495], [37.6, -122.488], [37.5, -122.455], [37.2, -122.375]].map(q => { const p = proj([q[1], q[0]]); return [p[1], p[0]]; });
          const west = (x, y) => { for (let i = 1; i < line.length; i++) if (y >= line[i - 1][0] && y <= line[i][0]) return x < lerp(line[i - 1][1], line[i][1], (y - line[i - 1][0]) / (line[i][0] - line[i - 1][0])); return false; };
          wcv.sand = new Path2D(); for (const l of wcv.shore) { if (l.real) continue; let on = false; for (const p of l) { if (west(p[0], p[1])) { if (on) wcv.sand.lineTo(p[0], p[1]); else wcv.sand.moveTo(p[0], p[1]); on = true; } else on = false; } } }
        c.strokeStyle = L.sand; c.globalAlpha = 0.5; c.lineWidth = 3.4; c.stroke(wcv.sand); c.globalAlpha = 0.9; c.lineWidth = 1.9; c.stroke(wcv.sand); }
      { const ky = (L.own || L).key, az = ky.az * Math.PI / 180, el = ky.el * Math.PI / 180, ox = -Math.sin(az) / Math.tan(el), oz = Math.cos(az) / Math.tan(el), soft = 'filter' in c;
        c.save(); if (soft) c.filter = 'blur(1.4px)'; c.strokeStyle = '#1a2430'; c.globalAlpha = L.castA; c.lineWidth = 1.4;
        c.translate(ox * 0.6, oz * 0.6); c.stroke(path); c.translate(-ox * 0.6, -oz * 0.6);
        c.globalAlpha = L.castA * 2.2; c.lineWidth = 0.6; if (soft) c.filter = 'blur(0.8px)';
        for (const f of bridges.list) { c.beginPath(); for (let i = 0; i <= 48; i++) { const q = f.P(f.L * i / 48, 0, f.deck(f.L * i / 48)), y = Math.max(0, q[1]); if (i) c.lineTo(q[0] + ox * y, q[2] + oz * y); else c.moveTo(q[0] + ox * y, q[2] + oz * y); } c.stroke(); }
        c.restore(); }
      // the open sea beyond the map: fade the shore glow out towards the edge of the sheet
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; const m = 120;
      for (const [x0, y0, x1, y1, r] of [[0, 0, 0, m, [0, 0, Wp, m]], [0, Hp, 0, Hp - m, [0, Hp - m, Wp, m]], [0, 0, m, 0, [0, 0, m, Hp]], [Wp, 0, Wp - m, 0, [Wp - m, 0, m, Hp]]]) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, L.deep); g.addColorStop(1, L.deep + '00'); c.fillStyle = g; c.fillRect(r[0], r[1], r[2], r[3]); }
      if (COAST) { c.globalAlpha = 1; c.fillStyle = L.water; c.fillRect(8, 8, 4, 4); c.globalAlpha = 0.6; c.fillStyle = L.shallow; c.fillRect(8, 8, 4, 4); c.globalAlpha = 1; }   // (the lakes' colour, a swatch near the sheet's corner far off the map, js/map3d/coast.js: off its edge, whose texels the clamped sheet draws out to the horizon)
      waterTex.needsUpdate = true;
    }

    // ---- colours ----
    // A place's fill is the app's (setColors), faded towards the land around it by its opacity (alphaFor, and the region fade); its
    // top lightens a little with its height, its rounded edge is lighter, its walls darker and warmer. The selected place takes the
    // accent on its edge and walls; the quiz's answers their green or red; the place under the pointer (or about to be picked) the ink.
    function paintTile(i) {
      const t = tiles[i]; if (t.v1 === t.v0) return;
      const c0 = M3D.far && dark ? M3D.far.turn(HOODS[i].name, placeCol(colNow[i])) : placeCol(colNow[i]), a = alphaNow[i], L = LK, f = flagNow[i], fill = [lerp(L.land[0], LIN[c0[0] | 0], a), lerp(L.land[1], LIN[c0[1] | 0], a), lerp(L.land[2], LIN[c0[2] | 0], a)];
      let top = mix3(fill, L.liftC, clamp((t.H - land.baseAt(HOODS[i].cx)) / 4, 0, 1) * L.liftK * 2.2 + (f & 1 ? 0.1 : 0)), bev = mix3(top, L.liftC, L.bevelK), wall = mix3(fill, L.sideC, L.sideK);
      if (!f && (t.relief || (land.VALLEY && HOODS[i].cx > land.VEGAS_X))) { bev = top; wall = mix3(top, wall, .21); }
      if (f & 1) { bev = mix3(L.accent, L.liftC, 0.15); wall = mix3(L.accent, L.sideC, 0.25); }
      else if (f & 24) { bev = f & 8 ? L.okInk : L.noInk; wall = mix3(bev, L.sideC, 0.2); }
      else if (f & 4) { top = mix3(top, L.ink, 0.2); bev = mix3(L.ink, top, 0.1); }
      else if (f & 2) { top = mix3(top, L.liftC, 0.1); bev = mix3(L.ink, top, 0.3); }
      placeData[i * 4] = top[0]; placeData[i * 4 + 1] = top[1]; placeData[i * 4 + 2] = top[2]; placeTex.needsUpdate = true;
      const K = tileS.kind, S = tileS.shade, A = tileCol.array, N = tileCol.itemSize, Q = N === 4 ? 65535 : 1, np = pkHas && !pkHas[i], lvF = f && gdOn && land.VALLEY && a > 0.99 && HOODS[i].cx > land.VEGAS_X, al0 = Math.round((lvF ? (np ? 0.5004 : 0.981) : np ? a * 0.5 : 0.5 + a * (gdOn ? 0.478 : 0.5)) * 65535), alE = al0 + (np ? 66 : 262);   // (with the parks, 16-bit steps and an alpha: half the place's opacity, a half more where it holds a park: the parks' ground; a hair under the open land's, which has it whole: the ground's paint. lvF: a place of the Strip selected, pointed at or picked, over the desert's tan: two values of its own, its top's and its edge's, js/map3d/paint.js GROUND)
      for (let v = t.v0; v < t.v1; v++) { const k = K[v], c = k === 0 ? top : k === 1 ? bev : wall, s = S[v], al = k && lvF ? alE : al0; A[v * N] = Math.min(Q, c[0] * s * Q); A[v * N + 1] = Math.min(Q, c[1] * s * Q); A[v * N + 2] = Math.min(Q, c[2] * s * Q); if (N === 4) A[v * 4 + 3] = al; }
      if (t.fine && fineMesh) { const f = t.fine, K2 = fineS.kind, S2 = fineS.shade, A2 = fineCol.array; for (let v = f.v0; v < f.v1; v++) { const k = K2[v], c = k === 0 ? top : k === 1 ? bev : wall, s2 = S2[v]; A2[v * N] = Math.min(Q, c[0] * s2 * Q); A2[v * N + 1] = Math.min(Q, c[1] * s2 * Q); A2[v * N + 2] = Math.min(Q, c[2] * s2 * Q); if (N === 4) A2[v * 4 + 3] = al0; } sendPart(fineCol, f.v0, f.v1); }
      if (cs && cs.gl) try { cs.gl.tint(i, top, bev, wall, al0); } catch (e) { csGiveUp(e); }   // (the coast's ground, quay walls and rims built up to this block or laid in its place: js/map3d/coast.js)
    }
    // Bridge-specific paint leaves the city's steel, stone and road palettes alone.
    const spanDay = {
      gateFrame:'#df4527', gateSun:'#fa7341', gateWire:'#d84627', gateShade:'#802f26', gateWeb:'#dc613e',
      bayWeb:'#a0b7c7', bayBeam:'#869fad', bayTrim:'#c1d8de', bayWire:'#708fa6', bayShade:'#637f95', bayDark:'#3b576f', bayWhite:'#e0f0f4',
      bluff:'#8d8172', wetRock:'#536171', surf:'#b2e5db', spanFoot:'#b4bcc0', spanRoad:'#596578', spanStripe:'#ebba6e'
    };
    const spanNight = {
      sfDome:'#e8af72', sfGold:'#ffdc8a', glassTop:'#86c6ff',
      gateFrame:'#af351f', gateSun:'#f0602a', gateWire:'#cc4f21', gateShade:'#672026', gateWeb:'#bd5332',
      bayWeb:'#8aafd1', bayBeam:'#6381a4', bayTrim:'#a4c7e8', bayWire:'#729abc', bayShade:'#516a85', bayDark:'#283952', bayWhite:'#abc6db',
      bluff:'#5c5a6c', wetRock:'#34415b', surf:'#5285a0', spanFoot:'#52657b', spanRoad:'#263751', spanStripe:'#ba8547'
    };
    function paintBuilt() {
      const span = dark ? spanNight : spanDay;
      for (const b of built) {
        const cols = b.names.map(n => col(span[n] || LK.pal[n] || '#ff00ff')), a = b.mesh.geometry.attributes.color;
        if (LVW) { const k = cols.join(); if (b.dyed === k && b.dyedA === a) continue; b.dyed = k; b.dyedA = a; }   // (the colours it has already: neither worked out nor sent to the graphics card again; every arrival in another area asked for all of them)
        const A = LG ? LG.fresh(a) : a.array; for (let i = 0; i < b.mat.length; i++) { const c = cols[b.mat[i]], k = b.shade ? b.shade[i] : 1; A[i * 3] = c[0] * k; A[i * 3 + 1] = c[1] * k; A[i * 3 + 2] = c[2] * k; }
        a.needsUpdate = true;
      }
      if (tn) { for (const o of tn.on.values()) o.tk = ''; needs = true; }   // (the turf over a tunnel's mouth takes the ground's colour again: js/map3d/tunnels.js manager)
    }
    let waterKey = '';
    // js/map3d/far.js's night: its moon, or, as far as it gives way to a lens, a filter or the quiz, the light of the night as it was: its colours, its glint on the water, and (farSun) where it stands, the shadows with it
    const farC = new THREE.Color(); function farLight() { const L = LK, o = L.own, t = M3D.far.F.w, mx = (c, a, b) => c.set(a).lerp(farC.set(b), t); mx(hemi.color, o.hemi.sky, L.hemi.sky); mx(hemi.groundColor, o.hemi.ground, L.hemi.ground); hemi.intensity = lerp(o.hemi.i, L.hemi.i, t); mx(key.color, o.key.c, L.key.c); key.intensity = lerp(o.key.i, L.key.i, t); if (waterU) waterU.uSunC.value.copy(key.color); }
    const farSun = L => { const o = L.own && L.own.key, t = o ? M3D.far.F.w : 1; return t === 1 ? L.key : t === 0 ? o : { az: azMix(o.az, L.key.az, t), el: lerp(o.el, L.key.el, t) }; };
    // before the places are painted (prepare), so that they, the light and the shaders change in one frame
    function farStep(c, dt) { const FR = M3D.far, w0 = FR.F.w, z0 = FR.F.z, d0 = FR.W.z; if (!FR.redraw) FR.redraw = streetReady; const on = FR.step({ dark, bay: area.id !== 'vegas', plain: !!quiz || pkLens || pkMood, tw: skyS ? skyS.tw : 1, dawn: !!(skyS && skyS.dawn), rain: skyS ? skyS.rain / 0.7 : 0, cloud: skyS ? skyS.cloud : 0, fog: skyS ? skyS.fog : 0, gold: skyS ? skyS.gold : 0, px: FR.px(H, FOV, dpr), d: c.d, still: RM.matches }, dt);
      if (FR.F.w !== w0) { paintAll = true; if (EVa) EVa.paint = 1; if (dark && LK.own) farLight(); }   // (the places' colours with it: far.js TURN)
      if (on || FR.F.w !== w0 || FR.F.z !== z0 || FR.W.z !== d0) needs = true; return on; }
    function applyLook() {
      const L = LK; clearTo(L.haze); scene.fog.color.set(L.haze); if (POST) POST.enc(scene.fog.color); paintAll = true;
      if (sky) { sky.U.uHorizon.value.set(L.haze); sky.U.uZenith.value.set(L.zenith); sky.U.uGlow.value.set(L.skyGlow).multiplyScalar(L.glowK); sky.U.uFlat.value = L.lights ? 1 : 0;
        if (sky.U.uBand) { const ba = (L.bandAz || 0) * Math.PI / 180; sky.U.uBand.value.set(L.band || '#000000'); sky.U.uBandK.value = L.bandK || 0; sky.U.uBandDir.value.set(Math.sin(ba), -Math.cos(ba)); sky.U.uSpan.value = L.span || 1; sky.U.uSoft.value = L.soft || 0; sky.U.uDither.value = L.bandK > 0 || (L.span || 1) !== 1 ? 1 : 0; } } // (the Sky appearance's band, span and soft horizon, skyLook; outside it black, 1 and 0: nothing changes)
      if (waterU) { waterU.uSunC.value.set(L.key.c); waterU.uGlint.value = L.glint; }
      fabU.uPale.value.set(L.pale); fabU.uRoofK.value = L.roofK; fabU.uWallK.value = L.wallK; fabU.uTree.value.set(L.tree); fabU.uTreeK.value = L.treeK; fabU.uWin.value.set(L.win); fabU.uGlass.value.set(mixHex(L.pal.glass, L.zenith, dark ? .1 : .35)); // (a glass face: the glass of the models, towards the sky's own colour)
      if (M3D.heroes && M3D.heroes.tone) M3D.heroes.tone(L.hero ? L.hero[0] : 1, L.hero ? L.hero[1] : 1);   // (the named buildings' own colours: richer at night as the rest, ?m3d-night)
      applyAir();
      { const a = landMesh.geometry.attributes.color, c = L.land; for (let v = 0; v < landS.n; v++) { a.array[v * 3] = c[0] * landS.shade[v]; a.array[v * 3 + 1] = c[1] * landS.shade[v]; a.array[v * 3 + 2] = c[2] * landS.shade[v]; } a.needsUpdate = true; }
      farMat.color.set(L.landHex); inlandMat.color.set(L.water); rim.material.color.set(P.paper);
      const wk = [L.water, L.deep, L.shallow, L.rim, L.shore, L.sand, Math.round((L.own || L).key.az / 6), Math.round((L.own || L).key.el / 5)].join('|'); if (wk !== waterKey) { waterKey = wk; paintWater(); }
      tileMat.roughness = L.tileRough; builtMat.roughness = deckMat.roughness = L.builtRough; if (fwMat) { fwMat.roughness = Math.max(.8, L.builtRough); fwMat.emissiveIntensity = L.glow; fwFade.roughness = fwMat.roughness; fwFade.emissiveIntensity = L.glow; } if (lvMat) for (const m of [lvMat, lvDeck, lvWalk, ...lvTail]) { m.roughness = L.builtRough; m.emissiveIntensity = L.glow; } waterMat.roughness = L.waterRough; waterMat.metalness = L.waterMetal; builtMat.emissiveIntensity = deckMat.emissiveIntensity = L.glow; paneU.uPaneK.value = L.pane; paneU.uAmb.value = L.amb; paneU.uFlood.value = L.flood || 0;
      hemi.color.set(L.hemi.sky); hemi.groundColor.set(L.hemi.ground); hemi.intensity = L.hemi.i; key.color.set(L.key.c); key.intensity = L.key.i; key.shadow.radius = L.shadowR; if (L.own) farLight();
      paintBuilt(); for (const m of secMeshes.values()) m.dirty = true; selKey = ''; for (const e of edgeMeshes.values()) e.key = '~'; // (stale: kept until replaced, updateSections)
      if (L.lights) buildNight(); lightSets.forEach(p => { p.visible = L.lights; }); for (const l of rd.lamps) if (l) l.pts.visible = !quiz && !!L.lights; if (eb) for (const s of eb.sets) if (s.pts) s.pts.visible = eb.on && !!L.lights; if (beam) beam.visible = L.lights;   // (the roads' lamps as the roads: hidden in the quiz)
      csPaint(); shadowDirty = true; needs = true;
      rainSet(skyS ? skyS.rain : 0);   // (the Sky appearance's rain, over the scene)
      if (skyS && window.Sky) Sky.weather(area.id);   // (and its weather asked for, for the area the map has settled on: js/sky.js keeps it 20 minutes; an answer that changes it sets skyDirty)
    }

    // ---- lifting the selected place ----
    const rimY = (t, h) => { const a = rimPos.array; for (let k = t.r0; k < t.r1; k++) a[k * 3 + 1] = rimBase[k] + h; rimPos.needsUpdate = true; // 4 vertices to a segment of 4 numbers: the same count
      if (t.fine && rimF) { const f = t.fine, q = rimF.geometry.attributes.position; for (let k = f.r0; k < f.r1; k++) q.array[k * 3 + 1] = rimFBase[k] + h; for (let k = f.s0; k < f.s1; k++) q.array[k * 3 + 1] = rimFBase[k] + h; q.needsUpdate = true; } };
    function liftLights(i) { const t = tiles[i]; if (!scatter || t.l0 == null) return; const a = scatter.geometry.attributes.position; for (let k = t.l0; k < t.l1; k++) a.array[k * 3 + 1] = scatterY[k] + liftV[i]; a.needsUpdate = true; }
    function setLift(i, h) {
      liftV[i] = h; if (i === spI) spU.uSpLift.value = h; placeData[i * 4 + 3] = h; placeTex.needsUpdate = true; const t = tiles[i], K = tileS.kind, A = tilePos.array;
      for (let v = t.v0; v < t.v1; v++) if (K[v] !== 3 && K[v] !== 4) A[v * 3 + 1] = baseY[v] + h;
      if (t.fine && fineMesh) { const f = t.fine, K2 = fineS.kind, A2 = finePos.array; for (let v = f.v0; v < f.v1; v++) if (K2[v] !== 3 && K2[v] !== 4) A2[v * 3 + 1] = fineBaseY[v] + h; sendPart(finePos, f.v0, f.v1); }
      sendPart(tilePos, t.v0, t.v1); rimY(t, h); liftLights(i); shadowDirty = true;
      if (rd.net) rdLift(i, h);                                         // the roads on it rise with it
      csLift(i, h);                                // and the water and the sand that lie on it
    }
    function stepLifts(t) { // the selected place rises with a small overshoot; the one it replaces settles back
      for (let i = 0; i < HOODS.length; i++) { const to = i === sel ? liftOf(i) : 0, a = liftAnim.get(i); if (Math.abs((a ? a.to : liftV[i]) - to) > 1e-4) liftAnim.set(i, { from: liftV[i], to, t0: t }); } // (liftV keeps single floats: LIFT comes back from it a hair off)
      let anim = false;
      for (const [i, a] of liftAnim) { const p = RM.matches ? 1 : clamp((t - a.t0) / (a.to ? 520 : 260), 0, 1); if (p >= 1) { setLift(i, a.to); liftAnim.delete(i); } else { setLift(i, a.to ? a.from + (a.to - a.from) * backOut(p) : a.from * Math.pow(1 - p, 3)); anim = true; } }
      return anim;
    }

    // ---- sections: lines on the flat top of a place, the selected one outlined ----
    // A line is a ribbon lying on the top, as wide on screen as a stroke: each vertex is moved sideways in the shader by a width in
    // pixels times the ground a pixel covers at the centre.
    const lineW = { value: 1 }, lineUp = { value: 0 }, secMeshes = new Map(), edgeMeshes = new Map(); let selKey = '', selMeshes = [], ribN = 0, ribMore = false; // ribN: the places whose ribbons were made this frame (with the cap one; the rest next frame: ribMore)
    // (i: the place it lies on. In Las Vegas under the glow it leaves the mark in the picture's alpha as the ground has it, js/map3d/glow.js over, or a line had a halo; the picture itself is the same)
    function lineMat(hex, opacity, i = -1) {
      const m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); if (GLO && i >= 0 && HOODS[i].cx > land.VEGAS_X) GLO.over(m);
      m.onBeforeCompile = s => { s.uniforms.uW = lineW; s.uniforms.uUp = lineUp; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOff;\nuniform float uW;\nuniform float uUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aOff * uW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 up = projectionMatrix * modelViewMatrix * vec4(transformed + vec3(0.0, uUp, 0.0), 1.0); gl_Position.z = up.z / up.w * gl_Position.w; }'); }; // drawn where it lies, but as deep as a point uUp above it: the low houses do not cut a line, a tower does
      return m;
    }
    function ribbon(segs, y, px, hs) { // segs: [ax, ay, bx, by, ...] in map units; px: the stroke's width; hs: the ground at each end of each segment (y is then above it)
      const n = segs.length / 4, Pp = new Float32Array(n * 12), Of = new Float32Array(n * 12), I = new Uint32Array(n * 6);
      for (let s = 0; s < n; s++) {
        const ax = segs[s * 4], ay = segs[s * 4 + 1], bx = segs[s * 4 + 2], by = segs[s * 4 + 3], l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l * px / 2, dy = (by - ay) / l * px / 2;
        [[ax, ay, -dx + dy, -dy - dx], [ax, ay, -dx - dy, -dy + dx], [bx, by, dx + dy, dy - dx], [bx, by, dx - dy, dy + dx]].forEach((q, k) => { const p = (s * 4 + k) * 3; Pp[p] = q[0]; Pp[p + 1] = hs ? y + hs[s * 2 + (k >> 1)] : y; Pp[p + 2] = q[1]; Of[p] = q[2]; Of[p + 2] = q[3]; });
        I.set([s * 4, s * 4 + 1, s * 4 + 2, s * 4 + 1, s * 4 + 3, s * 4 + 2], s * 6);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Pp, 3)); g.setAttribute('aOff', new THREE.BufferAttribute(Of, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
    }
    const ringSegs = rings => { const s = []; for (const r of rings) for (let a = 0, b = r.length - 1; a < r.length; b = a++) s.push(r[b][0], r[b][1], r[a][0], r[a][1]); return s; };
    const drop = m => { secG.remove(m); m.geometry.dispose(); m.material.dispose(); };
    // a ribbon on place i's ground, y above it: laid over the relief where the place has one, else on its flat top
    const ribbonOn = (i, segs, y, px) => { if (RL && RL.has(i)) { const d = RL.drape(i, segs); return ribbon(d.segs, y, px, d.hs); } return ribbon(segs, HT[i] + y, px); };
    // A place's sections as they lie on its block: the flat map's own cut (Geom.clipHalf between the same seeds, as Geom.cells makes
    // it), made on the outline of the block's top instead of the place's boundary, so no line or tint hangs over the edge. Hits
    // still go through the flat map's subIndexAt: the same seeds, the same partition
    const topCellCache = [];
    function topCells(i) {
      if (topCellCache[i]) return topCellCache[i];
      const seeds = (SUBD[HOODS[i].name] || []).map(q => proj([q.lon, q.lat]));
      return topCellCache[i] = seeds.map((sd, j) => { const out = []; for (const piece of tiles[i].tops) { let ring = piece[0]; for (let q = 0; q < seeds.length && ring.length; q++) { if (q === j) continue; const t = seeds[q]; ring = Geom.clipHalf(ring, (sd[0] + t[0]) / 2, (sd[1] + t[1]) / 2, t[0] - sd[0], t[1] - sd[1]); } if (ring.length >= 3 && Math.abs(Geom.area(ring)) > 1e-4) out.push(ring); } return out; });
    }
    // the lines between a place's sections (the cut edges with the top on both sides: its own outline is the block's edge), and the outlines of its starred ones
    function sectionLines(i) {
      const cells = subsOf(i), tc = topCells(i), tops = tiles[i].tops, segs = [], gold = [], seen = new Set();
      tc.forEach((rings, j) => {
        if (cells[j] && cells[j].star) gold.push(...ringSegs(rings));
        for (const r of rings) for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
          if (!r[a].cut || !r[b].cut) continue;
          const ax = r[b][0], ay = r[b][1], bx = r[a][0], by = r[a][1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); if (l < 1e-4) continue;
          const mx = (ax + bx) / 2, my = (ay + by) / 2, e = Math.min(.05, l / 4), nx = -dy / l * e, ny = dx / l * e;
          if (!inPolys(tops, mx + nx, my + ny) || !inPolys(tops, mx - nx, my - ny)) continue;
          const k = Math.round(mx * 50) + ',' + Math.round(my * 50); if (seen.has(k)) continue; seen.add(k); segs.push(ax, ay, bx, by);
        }
      });
      return { segs, gold };
    }
    // motion: the selection's outlines (the place's edge, the picked section's outline and, on the phone, its tint) ease in over 220 ms (a soft start, so it reads beside the lift) as they first appear: each
    // ribbon's own opacity times the ease (lineMat gives each its own material: no new program). One made again for the same place or section (a width, the theme,
    // the close relief) shows at once; going, they go at once. Ribbons cast no shadow. olStep (updateScene): a frame more while one eases
    const olF = []; let olSS = '', olEdge = null, olEdgeI = -1;
    const olFade = m => { if (MOTION && !RM.matches) { olF.push({ m, o: m.material.opacity, t0: 0 }); m.material.opacity = 0; } };
    function olStep(t) { for (let j = olF.length - 1; j >= 0; j--) { const f = olF[j]; if (!f.t0) f.t0 = t; const p = RM.matches || !f.m.parent ? 1 : (t - f.t0) / 220; if (p >= 1) { f.m.material.opacity = f.o; olF.splice(j, 1); } else f.m.material.opacity = f.o * smooth(p, 0, 1); } return olF.length > 0; }
    function updateSections(subF) {
      ribN = 0; ribMore = false; const can = () => !CAP || ribN < 1;
      // the selected section: outlined in the accent (harder on the phone, and tinted there unless it is starred); the section under the pointer in ink.
      // The selection comes first and outside the cap (its outline, then its place's edge: edge(sel, true)), so it never waits behind the other places' lines
      const ph = isPhone(), cells = sel >= 0 ? subsOf(sel) : null, sp = cells && selSub >= 0 ? cells[selSub] : null, hv = cells && hover === sel && hoverSub >= 0 && hoverSub !== selSub ? cells[hoverSub] : null, tc = sp || hv ? topCells(sel) : null;
      const k = [sel, sp ? selSub : -1, hv ? hoverSub : -1, ph, dark].join('|');
      if (k !== selKey) {
        selKey = k; selMeshes.forEach(drop); selMeshes = [];
        const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; secG.add(m); selMeshes.push(m); if (EVa) EVa.ribbons = (EVa.ribbons || 0) + 1; };
        if (sp) {
          add(ribbonOn(sel, ringSegs(tc[selSub]), 0.016, ph ? 2.8 : 1.8), lineMat(P.accent, 1, sel), 4);
          if (ph && !sp.star) { const Pp = [], I = []; for (const r of tc[selSub]) { const b = Pp.length / 3; if (RL && RL.has(sel)) { let f = null; try { f = RL.fill(sel, r); } catch (e) {} if (f) { for (let q = 0; q < f.pos.length; q += 3) Pp.push(f.pos[q], f.pos[q + 1] + 0.008, f.pos[q + 2]); for (const t of f.idx) I.push(b + t); } continue; }
              let f = []; try { f = land.tri2(r, []); } catch (e) {} for (const p of r) Pp.push(p[0], HT[sel] + 0.008, p[1]); for (const t of f) I.push(b + t[0], b + t[1], b + t[2]); }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Pp), 3)); g.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(Pp.length), 3)); g.setIndex(I); g.computeBoundingSphere(); add(g, lineMat(P.accent, .16, sel), 1); }
        }
        if (MOTION) { const ss = sp ? sel + '|' + selSub : ''; if (ss !== olSS) { olSS = ss; if (ss) selMeshes.forEach(olFade); } }   // (motion: a newly picked section's outline and tint ease in, olFade; not the pointer's, below)
        if (hv) add(ribbonOn(sel, ringSegs(tc[hoverSub]), 0.015, 1.2), lineMat(P.ink, 1, sel), 4);
        if (selMeshes.length) ribN++;
      }
      for (const m of selMeshes) m.position.y = sel >= 0 ? liftV[sel] : 0;
      // a place's own outline, round the edge of its top: the accent on the selected one (thinner on the phone once a section is
      // picked, as in the flat map), the quiz's green or red, the ink under the pointer or a finger about to pick. One whose look changed (or marked
      // stale, '~': setFine, applyLook) stays drawn until its new one is made; free: the selected place's, made at once
      const edge = (i, free) => { const f = flagNow[i], o2 = edgeMeshes.get(i), want = !f ? '' : f & 1 ? P.accent + '|' + (sp && ph ? 1.4 : 2.2) : f & 8 ? P.okInk + '|2.6' : f & 16 ? P.noInk + '|2.6' : f & 4 ? P.ink + '|2.6' : P.ink + '|1.4';
        if (o2 && o2.key !== want && (!want || free || can())) { drop(o2.mesh); edgeMeshes.delete(i); } else if (o2 && o2.key !== want) ribMore = true;
        if (want && !edgeMeshes.has(i) && !free && !can()) ribMore = true; else if (want && !edgeMeshes.has(i)) { ribN++; const [hex, px] = want.split('|'), sg = [], hs = []; rimSegs(fineOn && tiles[i].fine ? tiles[i].fine.rim : tiles[i].rim, sg, hs); if (land.WATER) dryRim(sg, hs); const m = new THREE.Mesh(ribbon(sg, 0.018, +px, hs), lineMat(hex, 1, i)); m.renderOrder = 5; secG.add(m); edgeMeshes.set(i, { mesh: m, key: want }); if (EVa) EVa.ribbons = (EVa.ribbons || 0) + 1; } // (the rim of the mesh that is drawn)
        if (want && edgeMeshes.has(i)) edgeMeshes.get(i).mesh.position.y = liftV[i]; };
      if (sel >= 0) edge(sel, true);
      if (MOTION) { const e = sel >= 0 ? edgeMeshes.get(sel) : null, m = e && e.key.startsWith(P.accent) ? e.mesh : null; if (m !== olEdge) { const f = m && olEdgeI === sel && olEdge ? olF.find(x => x.m === olEdge) : null; if (m && olEdgeI !== sel) olFade(m); else if (f && !RM.matches) { olF.push({ m, o: m.material.opacity, t0: f.t0 }); m.material.opacity = 0; } olEdge = m; olEdgeI = m ? sel : -1; } }   // (motion: the selected place's edge eases in as it first appears, olFade; made again for the same place it shows at once, or, still easing in, carries on from where the one before was: olStep sets it this frame)
      for (const [i, m] of secMeshes) if (!(subF[i] > 0.01)) { m.lines.visible = false; if (m.gold) m.gold.visible = false; }
      const lineK = gdOn ? 1 - smooth(kNow(), 18, 44) : 1;   // (close in, a place's faint section lines are only scratches over its streets and lots: gone from there unless the place is selected; ?m3d-ground=old keeps them)
      for (let i = 0; i < HOODS.length; i++) {
        if (!(subF[i] > 0.01)) continue;
        let m = secMeshes.get(i);
        if ((!m || m.dirty) && !can()) { ribMore = true; if (!m) continue; } else if (!m || m.dirty) { ribN++; if (m) { drop(m.lines); if (m.gold) drop(m.gold); } const s = sectionLines(i); m = { lines: new THREE.Mesh(ribbonOn(i, s.segs, 0.012, 1.4), lineMat(P.subLine, 1, i)), gold: s.gold.length ? new THREE.Mesh(ribbonOn(i, s.gold, 0.014, 2.4), lineMat(P.star, 1, i)) : null }; m.lines.renderOrder = 2; secG.add(m.lines); if (m.gold) { m.gold.renderOrder = 3; secG.add(m.gold); } secMeshes.set(i, m); if (EVa) EVa.ribbons = (EVa.ribbons || 0) + 1; }
        m.lines.visible = true; m.lines.material.opacity = subF[i] * (i === sel ? (dark ? .8 : .9) : (dark ? .17 : .115) * lineK); m.lines.visible = m.lines.material.opacity > .002; m.lines.position.y = liftV[i];
        if (m.gold) { m.gold.visible = true; m.gold.material.opacity = subF[i]; m.gold.position.y = liftV[i]; }
      }
      if (secMeshes.size > 40) for (const [i, m] of secMeshes) if (!(subF[i] > 0.01)) { drop(m.lines); if (m.gold) drop(m.gold); secMeshes.delete(i); }
      for (let i = 0; i < HOODS.length; i++) if (i !== sel) edge(i, false);
    }
    // how strongly a place's sections show, as in the flat map: from 300 px across, or as soon as it is selected and big enough
    function subFactor(i) { if (quiz) return 0; const px = hoodPx(i); let f = smooth(px, 300, 560); if (i === sel) f = Math.max(f, px > (isPhone() ? 110 : 150) ? 1 : 0); return f > 0 && subsOf(i) ? f : 0; }

    // ---- one frame of the scene ----
    const lightDir = new THREE.Vector3(), lightCam = new THREE.OrthographicCamera(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), v3 = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0), xAxis = new THREE.Vector3(1, 0, 0), q2 = new THREE.Quaternion();
    let nMid = 0, nLens = 1, C = null, viewBB = [0, 0, 0, 0], subF = [], lmShade = false;
    // The rows and their trees whose box (js/map3d/fabric.js) lies wholly outside the picture are not drawn, but where the shadows are drawn again: theirs may fall into it. (three.js asks this of the sphere round
    // each chunk, which on a phone lets in as many again.) To the frame that draws, the shadows' needs known; one that joined for this frame is drawn wherever it is (offView), or its buffers would not be sent now
    const eyeF = new THREE.Frustum(), eyeB = new THREE.Box3();
    function inView() {
      if (!ROWS || !fab.chunks.size) return; camera.updateMatrixWorld(); eyeF.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const all = renderer.shadowMap.needsUpdate;
      for (const ch of fab.chunks.values()) for (const m of [ch.r, ch.t, ch.o]) { const b = m && m.userData.box; if (b) m.layers.mask = all || !m.frustumCulled || (eyeB.min.set(b[0], b[1], b[2]), eyeB.max.set(b[3], b[4], b[5]), eyeF.intersectsBox(eyeB.applyMatrix4(landG.matrixWorld))) ? 1 : 0; }
    }
    const lvSkip = () => { if (cs && cs.k >= 9) for (const m of cs.gl.meshes) m.layers.mask = area.id === 'vegas' && !m.geometry.drawRange.count ? 0 : 1; };   // (land.VALLEY: the parts of the coast that hold nothing of Las Vegas are no draw calls there)
    const near3 = CUT ? M3D.cut.order(THREE, renderer, camera, () => !!C && C.d < 30) : null;   // (close in the nearest things are drawn first, the ground last: js/map3d/cut.js)
    const draw3 = () => { if (near3) near3(); inView(); if (land.VALLEY) lvSkip(); if (!POST) return void renderer.render(scene, camera); let f = 1; if (C) { const p = planeAt(C, W / 2, H * 0.56, focusY()); f = Math.hypot(p[0] - C.px, focusY() - C.py, p[1] - C.pz); }
      // (the fog bank, to the stage: how much it hides where it lies thickest, all its layers together; the stage's shade and ink go by that much)
      let bank = 0; for (const F of [fogBank, fogWide]) if (F && F.group.visible) { let open = 1; F.group.children.forEach((m, k) => { open *= 1 - Math.min(1, F.U.uK.value * (1 - k * 0.14)); }); bank = Math.max(bank, 1 - open); }
      POST.fog = [fogBank, fogWide].find(F => F && F.ht && F.group.visible) || null; POST.keep = rain.k > 0 && rainFit(); POST.draw(scene, camera, Q.post !== false && !Q.postOff, f, bank, bigC() ? [Math.floor(W * 2), Math.floor(H * 2)] : null, SP.on); rainFrame(); };   // (what the stage keeps sharp: the ground a little below the middle of the screen, where the eye rests)
    // motion: a landmark's model that comes into sight (its size on screen past the threshold in updateScene, or the quiz over) rises from the ground over 320 ms, its
    // height from 2% of what updateScene gave it; the skylines once, as they join (build step 7), over 450 ms as the chunks grow. Not at the first frame (it fades in:
    // firstFade); going, at once. Transforms only (every model and skyline is a mesh of its own: addBuilt). The shadows are drawn again once, at the end (while the map
    // moves: at the next rest, lmShade); flat ones (parks) stay as they are. A frame more while one rises (updateScene)
    let riseC = null, riseCT = 0, riseSh = false; // riseSh: a rise has ended and the shadows are owed one redraw, asked for once the last one still rising has ended too
    function riseStep(t) { let on = false; const go = !!stat.firstFrame && !RM.matches, done = () => { if (moving) lmShade = true; else shadowDirty = true; };
      for (const ic of icons) { const v = ic.mesh.visible; if (!v) ic.riseT = 0; else if (!ic.shown && go && !ic.flat) ic.riseT = t; ic.shown = v; if (!ic.riseT) continue; const p = RM.matches ? 1 : Math.max(0, (t - ic.riseT) / 320); if (p >= 1) { ic.riseT = 0; riseSh = true; } else { ic.mesh.scale.y *= lerp(.02, 1, easeOut(p)); on = true; } }
      if (cityParts !== riseC) { riseC = cityParts; riseCT = go && cityParts.length ? t : 0; }
      if (riseCT) { const p = RM.matches ? 1 : Math.max(0, (t - riseCT) / 450); if (p >= 1) { riseCT = 0; riseSh = true; } else { const f = lerp(.02, 1, easeOut(p)); for (const q of cityParts) { const s = q.mesh.scale.y, b = q.hood >= 0 ? (q.g0 != null ? q.g0 : HT[q.hood]) : 0; q.mesh.scale.y = s * f; q.mesh.position.y += b * s * (1 - f); } on = true; } } // (scaled about the ground it stands on, as updateScene stretches it)
      if (riseSh && !on) { riseSh = false; done(); }
      return on; }
    function updateScene(t, vx, dt) {
      const c = C, L = LK; if (M3D.lvLate && M3D.lvLate.held && area.id !== 'vegas') lvFree(); if (ar.on && !ar.old && ready && ar.side !== arSide()) arSwap();
      camera.position.set(c.px, c.py, c.pz); camera.up.set(0, 1, 0); camera.lookAt(cur.cx, focusY(), cur.cz);
      const hz = lvhStep(c, dt); lvAway();   // (the mountains round Las Vegas)
      camera.near = Math.max(0.2, c.d * 0.05); camera.far = hz && hz.far ? Math.min(Math.max(hz.far, c.d * 1.5), c.d * 14 + 600) : c.d * 14 + 600; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
      { const low = smooth(c.ph, 1.05, 1.45), fd = hazeD(c); scene.fog.near = fd * lerp(L.fog[0], L.fog[2] || 0.75, low); scene.fog.far = fd * lerp(L.fog[1], L.fog[3] || 3.4, low); } // a low view looks a long way: the haze comes nearer, and the far land fades into it
      // the air: the sky behind a tilted view, the water's ripples (gentler from far off), the wash, the fog, what moves
      if (sky) { sky.set(c, W, H); if (sky.U.uT) sky.U.uT.value = ambT; if (sky.U.uDrop) sky.U.uDrop.value = hz ? hz.drop : 0; }
      if (M3D.far) M3D.far.ratio(prS(), dpr);
      { const nm = dark && !quiz ? PT.NM.at(c.d) : [0, 0], tw = (dark && skyS ? lerp(0.5, 1, clamp(skyS.tw, 0, 1)) : 1) * nLens; nMid = nm[1] * tw; const old = M3D.far ? 1 - M3D.far.F.w : 1; PT.frame(ambT, Q.level, nm[0] * tw * old, nMid * old); if (POST) POST.mid = nMid; lightMat.uniforms.uMid.value = nMid; if (cs && cs.pools) cs.pools.visible = c.d < 16 && M3D.far.F.w > 0; if (GLO) for (const p of cityParts) if (p.pools) p.pools.visible = c.d < 16 && GLO.U.z > 0; if (GLO) { GLO.carRain(carMat); for (const p of cityParts) if (p.pts && p.pts.car) p.pts.material = dark && !GLO.U.z ? lightMat : carMat; } }   // (old: none of it in the shaders under js/map3d/far.js's night. The night's middle distances, js/map3d/paint.js NM; half as deep while dusk or dawn still holds light, and none under a lens or a filter, whose colours are the data: nLens)
         // (the painted look's G: its one shared uniform, the ambient motion's seconds and the governor's level)
      if (waterU) { waterU.uT.value = ambT; waterU.uD.value = c.d; waterU.uWave.value = L.wave * lerp(1, 0.4, smooth(Math.log(c.d), Math.log(150), Math.log(900))); }
      if (wash) { wash.U.uT.value = ambT; wash.U.uK.value = L.washK * smooth(kNow(), 1.2, 5) * (1 - 0.55 * nMid); wash.mesh.visible = wash.U.uK.value > 0.01 && !(land.VALLEY && area.id === 'vegas'); /* (none in the valley: it lies at the sea's height, all under the floor) */ if (cs && cs.surf && wash.mesh.visible) cs.surf.visible = cs.surf.userData.seen(camera); }
      if (fogBank) { const wd = !!(fogWide && L.fogWide && !fogLens), F = wd ? fogWide : fogBank, U = F.U; U.uT.value = ambT; U.uK.value = quiz ? 0 : (fogLens || L.fogAmt == null ? L.fogK0 || L.fogK : L.fogK * L.fogAmt) * (fogLens ? 1.7 : 1) * lerp(0.5, 1, smooth(kNow(), 0.8, 3.5)); U.uHaze.value.set(c.d * 2.4, c.d * 7); F.group.visible = U.uK.value > 0; if (fogWide) (wd ? fogBank : fogWide).group.visible = false; } // (Sky: as foggy as the west side is, the wide bank when downtown is foggy too, skyLook; the Fog lens: as always)
      if (Math.abs(vx - vex) > 0.003) { vex = vx; landG.scale.y = vex; pkU.uPkVex.value = vex; shadowDirty = true; }
      c.vex = vex;
      // the landmarks grow a little as the map zooms out, so the skyline reads from across the bay; each stands on its block
      const k = clamp(Math.pow(c.d / 150, 0.7), 1, 2.6); if (Math.abs(k - lmScale) > 0.004) { lmScale = k; shadowDirty = true; }
      const kb = SCALE === 'big' ? 1 : smooth(Math.log(c.d), Math.log(LM_D[0]), Math.log(LM_D[1])); if (Math.abs(kb - lmB) > 0.003 || (kb !== lmB && (kb === 0 || kb === 1))) { lmB = kb; if (moving) lmShade = true; else shadowDirty = true; } const kt = SCALE === 'big' ? 1 : smooth(Math.log(c.d), Math.log(LM_D[1]), Math.log(TALL_D[0])); if (Math.abs(kt - lmT) > 0.003 || (kt !== lmT && (kt === 0 || kt === 1))) { lmT = kt; if (moving) lmShade = true; else shadowDirty = true; } if (lmShade && !moving) { lmShade = false; shadowDirty = true; }   // (as the size changes, the shadows are drawn again: at the next rest, not while the map moves)
      fabU.uRise.value = lmScale / vex;                                 // the real buildings stand at the landmarks' scale, near or far (js/map3d/real.js V)
      const show = !quiz, gF = SCALE === 'big' ? 0 : smooth(kNow(), FK0, FK1); // the quiz hides the landmarks and the skylines, as the flat map hides its glyphs: they are hints. gF: how far the houses stand (fabStep's rise)
      const LIFE = M3D.lmReal || {}, MID = M3D.lmMid || {};
      for (const ic of icons) { // a model a few pixels tall is not drawn at all (nor its shadow): with some seventy of them that is most of them, most of the time
        const y = ic.y + (ic.hood >= 0 ? liftV[ic.hood] : 0), zc = (ic.x - c.px) * c.fx + (y * vex - c.py) * c.fy + (ic.z - c.pz) * c.fz; if (!ic.flat) { if (ic.amid === undefined && rb.gen && rb.gen.top) ic.amid = !!LIFE[ic.id] || rb.gen.top(ic.x, ic.z, LM_AMID) >= RB.TALL_M; const b = ic.amid && rb.gen ? lmT : lmB; ic.sh = lerp(ic.tk, lmScale, b); ic.sv = lmScale * lerp(ic.tv, 1, b); ic.pxN = b !== lmB && zc > 0 ? ic.h * lmScale * lerp(ic.tv, 1, lmB) * c.g / zc : 0; }   // (amid: real towers stand round it, so it is at its true size, in proportion with them, from a place's own view in: lmT; it is named as from its size before, pxN)   // (not shrunk to the clearing the houses keep at mid zoom: it hid landmarks and their names; follow-up)
        const tw = M3D.lmTown && M3D.lmTown[ic.id], tl = tw || (M3D.lmLies || {})[ic.id], tz = tl ? townZ(tl, ic, y * vex, c) : 0, zd = !tl || (tz > 0 && zc > 1) ? zc : tz;
        ic.px = zd > 0 ? (ic.flat ? Math.max(ic.h, ic.r) : ic.h * ic.sv) * c.g / zd : 0;   // (a flat one, a park: by its width; it keeps its size and its heights stretch as the land's do, so the road that runs in under it still meets it)
        let as = 1; ic.side = ic.px; ic.held = false; if (!ic.flat && lmB < 1 && zc > 0) { const sd = Math.max(ic.h * ic.sv, 2 * ic.r * ic.sh) * c.g / zc, F = LM_MIN * (1 - lmB) * (1 - smooth(Math.hypot(ic.x - cur.cx, ic.z - cur.cz), LM_NEAR, LM_NEAR * 2)); ic.side = sd; if (sd < F && sd > 0) { const lg = Math.min(F / sd, lmScale / Math.max(ic.sh, ic.sv)), mate = MATED && ic.id === 'sentinel', own = LIFE[ic.id] || mate, f = own ? 1 : lg; if (mate) as = lg; if (f > 1 || own) { ic.sh *= f; ic.sv *= f; ic.px *= f; ic.side = sd * f; ic.held = true; } } if (SIGN && ic.id === 'welcome' && F > 0 && lmB === 0) ic.held = true; }   // (held: the floor holds it, and it is named: drawOverlay; the Welcome sign, close in, is named larger than the floor too)   // (close in, never smaller on screen than LM_MIN pixels on its largest side, nor larger than from afar: true size is the rule, the floor keeps a small one findable)
        if (ic.id === 'sentinel' && RB && RB.EDGE) { const k = 1 - smooth(ic.sh / ic.tk, 1.01, 1.13); if (k !== fabU.uMate.value) { fabU.uMate.value = k; if (moving) lmShade = true; else shadowDirty = true; } }   // (the real building on its south wall stands while this one is at its true size, and goes into the ground as it is held larger or grows from afar)
        const wide = LIFE[ic.id] && zc > 0 ? 2 * ic.r * ic.sh * c.g / zc * (1 - lmT) : 0, big = show && Math.max(ic.px * as, wide) >= ((ic.ar ? ic.big !== false : ic.mesh.visible) ? 4 : 5.5) && !(tw && (!townUp(tw) || Math.hypot(ic.x - cur.cx, ic.z - cur.cz) > fabU.uFocus.value.z - 4)), vis = big && !ic.late; ic.big = big; if (ic.mesh.visible !== vis) { ic.mesh.visible = vis; if (moving) lmShade = true; else shadowDirty = true; }
        /* (big: large enough to be drawn, kept for a landmark still to be made too, so that one between the two sizes is drawn once it is there just when it would have been) */
        const few = (M3D.lmSmall || {})[ic.id], fn = few && (few.length ? few[0] : few), fr = few && few[2] || 0, afar = fr > 0 && ic.px < few[3], n0 = afar ? 0 : fr, cnt = afar ? fr : few && ic.px < (few.length ? few[1] : 40) ? fn - n0 : Infinity, gm = ic.mesh.geometry; if (vis && (gm.drawRange.count !== cnt || gm.drawRange.start !== n0)) { gm.setDrawRange(n0, cnt); if (moving) lmShade = true; else shadowDirty = true; }   // (M3D.lmSmall: how many of a model's vertices are drawn from afar, and under how many pixels of height: its small parts, last in it, only close in. With two more numbers, a city square: its first so many vertices are its far form, drawn alone under so many pixels and not at all above)
        const mid = MID[ic.id]; if (mid) { const g = (1 - ic.sh / ic.tk) / land.UNIT_M; ic.mesh.position.x = ic.x + mid[0] * g; ic.mesh.position.z = ic.z + mid[1] * g; }
        if (!ic.flat) ic.mesh.scale.set(ic.sh, ic.sv / vex, ic.sh); else if (tw && tw.roof) ic.mesh.scale.y = lmScale / vex; ic.mesh.position.y = y; }   // (M3D.lmTown, js/map3d/chinatown.js: a model that hangs on the real buildings' walls is drawn only where those stand, all of them and to their full height, and while some of it is in the view: townUp, townZ; one that lies on a roof, roof, grows taller from afar as that building does, uRise. M3D.lmLies, js/map3d/icons-lm5.js: a ground that reaches far from its point, drawn while some of it is in the view, wherever the point is: { at: [[x, z] from it, ...], r: how far round each })  (M3D.lmReal, icons-sf.js: a low, wide model with its real neighbours close round it: true size among them from a place's own view in, never held larger, and drawn there by its width, not its height. M3D.lmMid: [metres east, south, reach] of the middle of a model whose point is elsewhere: that middle stays put as the model grows, and is what a tap is measured from: drawOverlay)
      if (land.VALLEY && PT.desert) PT.desert(area.id === 'vegas'); if (lvFloor) { lvFloor.visible = area.id === 'vegas'; const ed = lvFloor.geometry.userData; if (ed.own) lvFloor.geometry.setDrawRange(0, quiz || pkLens || pkMood || lvFloor.plain || !(M3D.lvLate && M3D.lvLate.whole) ? ed.own : Infinity); }   // (the piece of airfield laid over the Strip's southern place, last in the floor's mesh: not where the places' colours tell something)
      if (setting) { setting.visible = show && area.id === 'vegas' && !lvhUp(); setting.material.uniforms.uSun.value.copy(lightDir); }
      for (const p of cityParts) { const s = p.near && (p.geometry.boundingSphere || (p.geometry.computeBoundingSphere(), p.geometry.boundingSphere)), on = show && !(s && Math.hypot(s.center.x - c.px, c.py, s.center.z - c.pz) - s.radius >= p.near); if (p.near && on !== p.mesh.visible && !p.noShadow) { if (moving) lmShade = true; else shadowDirty = true; } p.mesh.visible = on; const sy = p.land ? 1 : (1 + (lmScale - 1) * 0.6) / vex; p.mesh.scale.y = sy; p.mesh.position.y = p.land ? (p.hood >= 0 ? liftV[p.hood] : 0) : p.hood >= 0 ? (p.g0 != null ? p.g0 : HT[p.hood]) * (1 - sy) + liftV[p.hood] : 0; } // stretched from the ground it stands on (its block's top), not from the water   (near: a stretch of the Strip's palms or cars, drawn only with the camera within so many map units of it)
      // flags and bookmarks hold their size on screen, within limits, and face the reader; seen from above (the far zoom) they lean
      // back, so a pole is never seen end on
      const marks = quiz || !o.marks ? [] : o.marks(); let nf = 0, nb = 0, pop = false; qt.setFromAxisAngle(yAxis, cur.th).multiply(q2.setFromAxisAngle(xAxis, -Math.max(0, Math.PI / 2 - c.ph - 0.6)));
      for (let i = 0; i < HOODS.length; i++) {
        const m = marks[i]; if (!m) continue; const h = HOODS[i], y = anchY(i), zc = (h.cx - c.px) * c.fx + (y * vex - c.py) * c.fy + (h.cy - c.pz) * c.fz; if (zc <= 0) continue;
        let s = clamp((m === 'flag' ? 20 : 17) * zc / c.g, 0.5, MARK_MAX);
        if (markAnim[i]) { const p = (t - markAnim[i]) / 420; if (p < 1) { s *= 1 + Math.sin(p * Math.PI) * .6 * (1 - p); pop = true; } else delete markAnim[i]; }
        m4.compose(ps.set(h.cx, y, h.cy), qt, sc.set(s, s / vex, s)); const im = m === 'flag' ? flags : books, j = m === 'flag' ? nf++ : nb++, ia = im.instanceMatrix.array, me4 = m4.elements; // (sent to the GPU only when a matrix or the count changed)
        for (let k = 0; k < 16; k++) if (ia[j * 16 + k] !== Math.fround(me4[k])) { im.setMatrixAt(j, m4); im.instanceMatrix.needsUpdate = true; break; }
      }
      if (flags.count !== nf || books.count !== nb) { shadowDirty = true; flags.instanceMatrix.needsUpdate = books.instanceMatrix.needsUpdate = true; }
      flags.count = nf; books.count = nb;
      // sections
      if (fineMesh) { const kk = kNow(), want = fineOn ? kk > 2.2 : kk > 2.8; if (want !== fineOn && !(want && moving && upQ.includes(fineMesh))) setFine(want); }   // (not yet sent to the GPU: first shown once the map rests, upOne) the full relief from the scale of the city inwards (with some slack, so it does not flicker between the two)
      lineW.value = 1 / kNow(); updateSections(subF); rim.material.opacity = (dark ? .42 : .48) * smooth(kNow(), 1.5, 6) * (1 - .91 * smooth(kNow(), 8, 24)) * (gdOn ? 1 - smooth(kNow(), 18, 44) : 1) * ((M3D.lvFix || land.VALLEY) && cur.cx > land.VEGAS_X && !quiz && !pkLens && !pkMood ? land.VALLEY ? 0 : 1 - smooth(kNow(), 14, 26) : 1); /* (the line between the Strip's places: gone close in, where it broke over lots and roads, sooner than elsewhere; whole from the region's own view, and always with the quiz, a lens or a filter, which can give two places one colour; ?m3d-lvfix=old as before; over the Las Vegas valley's floor only with those three) */ rim.visible = rim.material.opacity > .01; if (rimF) { rimF.visible = rim.visible && fineOn; if (rimF.seam != null) rimF.geometry.setDrawRange(0, quiz || pkLens || pkMood || !roads ? Infinity : rimF.seam); }
      if (MOTION) { const a = olStep(t), b = riseStep(t); if (a || b) pop = true; }   // motion: the outlines easing in, the landmarks and skylines rising: a frame more while one runs (through pop, as the flags')
      if (hz && lvh.U.uIn.value < 1) pop = true; if (gfStep(c, dt)) pop = true;
      if (ferries.length) stepLife();
      const fabAnim = fabStep(dt || 16, c), pkAnim = pkStep(dt || 16), heroAnim = heroStep(dt || 16), gdAnim = gdStep(dt || 16), stAnim = stStep(c, dt || 16); rdStep(c); csStep(c); ebStep(c); lrTry(L => L.step(c, kNow(), W, H, prS(), [cur.cx, cur.cz]));
      // the key light's shadow box is fitted to what the camera sees (the ground under the screen, out to a few view distances, and
      // the height of the tallest things), in the light's own fixed frame; its size moves in steps and its edges snap to whole shadow
      // texels, so a pan moves the shadows by whole texels (nothing crawls) and a zoom changes them only at a step
      { const ky = farSun(L), az = ky.az * Math.PI / 180, el = ky.el * Math.PI / 180, A = area.r;
        lightDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); if (waterU) waterU.uSun.value.copy(lightDir); if (sky) sky.U.uSun.value.copy(lightDir);
        if (!lightBasis || lightBasis.az !== az || lightBasis.el !== el || lightBasis.A !== A) {
          const ax = (A[0] + A[2]) / 2, az2 = (A[1] + A[3]) / 2;
          key.target.position.set(ax, 0, az2); key.position.set(ax + lightDir.x * 4000, lightDir.y * 4000, az2 + lightDir.z * 4000); key.target.updateMatrixWorld(); key.updateMatrixWorld();
          lightCam.position.copy(key.position); lightCam.up.set(0, 1, 0); lightCam.lookAt(key.target.position); lightCam.updateMatrixWorld(); lightBasis = { az, el, A, inv: lightCam.matrixWorldInverse.clone() }; shadowDirty = true;
        }
        const reach = c.d * 2.4, hTop = Math.max(7, HMAX + (area.id === 'bay' ? 0 : land.SHIFT || 0)) * vex, pts = [];
        for (const [sx, sy] of [[0, 0], [W / 2, 0], [W, 0], [0, H / 2], [W, H / 2], [0, H], [W / 2, H], [W, H]]) {
          let g = planeAt(c, sx, sy, focusY()); const dx = g[0] - cur.cx, dz = g[1] - cur.cz, l = Math.hypot(dx, dz); if (l > reach) g = [cur.cx + dx / l * reach, cur.cz + dz / l * reach];
          pts.push(g);
        }
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const g of pts) for (const y of [0, hTop]) { v3.set(g[0], y, g[1]).applyMatrix4(lightBasis.inv); x0 = Math.min(x0, v3.x); x1 = Math.max(x1, v3.x); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y); z0 = Math.min(z0, v3.z); z1 = Math.max(z1, v3.z); }
        const Wb = Math.pow(1.12, Math.ceil(Math.log(Math.max(x1 - x0, y1 - y0, 4) + 2) / Math.log(1.12))), tx = Wb / key.shadow.mapSize.x;
        const L0 = Math.floor((x0 + x1 - Wb) / 2 / tx) * tx, B0 = Math.floor((y0 + y1 - Wb) / 2 / tx) * tx, N0 = Math.max(1, Math.floor((-z1 - 40) / 50) * 50), F0 = Math.ceil((-z0 + 40) / 50) * 50;
        const box = (l, b, w, n, f, t, loose) => { sh = { l, b, w, n, f, loose }; const sc2 = key.shadow.camera;
          sc2.left = l; sc2.right = l + w; sc2.bottom = b; sc2.top = b + w; sc2.near = n; sc2.far = f; sc2.updateProjectionMatrix();
          key.shadow.normalBias = t * 2.2 * (L.shadowNB || 1); key.shadow.bias = -0.0006; if (M3D.grove && M3D.grove.U) M3D.grove.U.uTrNb.value = key.shadow.normalBias; renderer.shadowMap.needsUpdate = true; shadowDirty = false; shT = stat.shadowAt = now(); stat.shadowDraws++; };
        // while the map moves the box is kept, and the shadows not drawn again, as long as what is needed lies inside it and it is not much too
        // big; else a box 1.3 times as wide (quantised and snapped as above, a step of 50 more each side in depth). What stands in it changing
        // draws them again at most every 100 ms; the first frame at rest fits tightly again (m3d-shadowhold=off, tune shadowHold false: every frame as at rest)
        if (moving && SW.hold && T.shadowHold !== false) {
          if (!(sh.w && x0 >= sh.l && x1 <= sh.l + sh.w && y0 >= sh.b && y1 <= sh.b + sh.w && N0 >= sh.n && F0 <= sh.f && sh.w <= Wb * 1.6)) { const w2 = Math.pow(1.12, Math.ceil(Math.log(Wb * 1.3) / Math.log(1.12))), t2 = w2 / key.shadow.mapSize.x; box(Math.floor((x0 + x1 - w2) / 2 / t2) * t2, Math.floor((y0 + y1 - w2) / 2 / t2) * t2, w2, Math.max(1, N0 - 50), F0 + 50, t2, true); }
          else if (shadowDirty && now() - shT >= 100) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; shT = stat.shadowAt = now(); stat.shadowDraws++; }
        } else if (L0 !== sh.l || B0 !== sh.b || Wb !== sh.w || N0 !== sh.n || F0 !== sh.f || shadowDirty) box(L0, B0, Wb, N0, F0, tx, false);
      }
      lightMat.uniforms.uScale.value = H * prS() / (2 * Math.tan(FOV * Math.PI / 360)); lightMat.uniforms.uMin.value = 1.4 * prS() * (M3D.far ? M3D.far.lamp() : 1);
      return pop || fabAnim || ribMore || pkAnim || heroAnim || gdAnim || stAnim;
    }
    // which places are in sight (their boxes against the ground the screen covers), how strongly their sections show, and what has
    // to be painted again: a place whose opacity, state or colour changed
    const alphaOf = [];   // (how far each place is dimmed by a filter or the veil, this frame)
    function prepare(dt) {
      const c = C; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, anim = false;
      for (const [sx, sy] of [[0, 0], [W, 0], [0, H], [W, H]]) { const g = planeAt(c, sx, sy, 0); x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); y0 = Math.min(y0, g[1]); y1 = Math.max(y1, g[1]); }
      viewBB = [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
      // the region fade follows the camera, as in the flat map: a hand pan or zoom fades it out, the next flight brings it back
      const farOn = !userMoved || !!quiz, f0 = farA[0], tgt = farOn ? 1 : 0;
      if (region === 'all' || RM.matches) farA[0] = tgt; else if (Math.abs(tgt - farA[0]) < 0.01) farA[0] = tgt; else { farA[0] += (tgt - farA[0]) * (1 - Math.exp(-dt / 160)); anim = true; }
      let mood = false; for (let i = 0; i < HOODS.length; i++) if ((alphaOf[i] = o.alphaFor ? o.alphaFor(i) : 1) < 0.999) mood = true;
      pkMood = mood; if (M3D.far && farStep(c, dt || 16)) anim = true;   // (pkMood: a filter or the veil on: the parks' ground keeps more of the places' colours, pkStep)
      const pk = quiz ? (press >= 0 ? press : hover) : -1, okM = new Set(), noM = new Set(), goM = new Set(); if (quiz) for (const m of quiz.marks()) { if (m.dot && !m.name) continue; (m.go ? goM : m.ok ? okM : noM).add(m.i); } // goM: a stamp's places still to go (js/stamps.js), in the selection's accent
      for (let i = 0; i < HOODS.length; i++) {
        const bb = BB[i], vis = bb[2] > viewBB[0] && bb[0] < viewBB[2] && bb[3] > viewBB[1] && bb[1] < viewBB[3];
        const far = region !== 'all' && HOODS[i].region !== region && i !== sel, a = alphaOf[i] * (far ? lerp(1, .32, farA[0]) : 1);
        subF[i] = vis ? subFactor(i) * (far ? 1 - farA[0] : 1) : 0; // a place faded with its region keeps its sections to itself
        const f = (i === sel || goM.has(i) ? 1 : 0) | (i === hover && i !== sel && !quiz ? 2 : 0) | (pk === i && quiz.pick(i) ? 4 : 0) | (okM.has(i) ? 8 : 0) | (noM.has(i) ? 16 : 0);
        if (paintAll || f !== flagNow[i] || Math.abs(a - alphaNow[i]) > 0.002) { flagNow[i] = f; alphaNow[i] = a; if (tiles) { paintTile(i); sendPart(tileCol, tiles[i].v0, tiles[i].v1); } needs = true; }
      }
      if (tiles) paintAll = false;
      return anim || farA[0] !== f0;
    }

    // ---- names, spots and the quiz's pills: the 2D canvas over the scene ----
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { measureCache.clear(); kick(); });
    // widths scale linearly with size for a given face, so measure once at 20px and scale (js/map.js)
    function measure(text, weight, size) { const key = weight + '|' + text; let w = measureCache.get(key); if (w == null) { if (supportsLS) ctx.letterSpacing = '0px'; ctx.font = `${weight} 20px Figtree, system-ui, sans-serif`; w = ctx.measureText(text).width; if (!document.fonts || document.fonts.status !== 'loading') measureCache.set(key, w); } return w * size / 20; }
    function haloText(text, x, y, size, color) { const r = Math.max(1, size * .135); ctx.fillStyle = dark ? '#101a34' : '#fff9eb'; for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3; ctx.fillText(text, x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.fillStyle = color; ctx.fillText(text, x, y); }
    function haloStar(x, y, size) { starPath(ctx, x, y, size * .5); ctx.strokeStyle = P.labelHalo; ctx.lineWidth = Math.max(2, size * .26); ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = P.star; ctx.fill(); }
    const at = (x, y, h) => project(C, x, h * C.vex, y);                 // a map point at a height, on screen
    const bboxOn = i => { const b = BB[i], h = topAt(i); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { const p = at(x, y, h); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } return [x0, y0, x1, y1]; };
    // Names behind a hill: is the anchor of a name (x, z on the map, y the height it stands at) hidden from the eye by real ground
    // between them? The line from the camera to a point OCC_UP above it is walked over the ground of each place it passes over
    // below that place's highest point (relief.js ray; the plateaus of the flat land never hid a name, nor do they now). An answer is
    // kept while the camera and the anchor stay where they are; at most OCC_MS a frame goes on new answers, the rest keep their last
    // one until their turn (a name that goes behind a hill fades out as any name does)
    const OCC_UP = 0.1, OCC_MS = 0.3, occ = new Map(); let occCam = '', occSpent = 0;
    function behind(id, x, z, y) {
      const c = C, key = occCam + '|' + y, e = occ.get(id); if (e && e.k === key) return e.v;
      if (occSpent >= OCC_MS) return e ? e.v : false;
      const t0 = now(), ex = x - c.px, ey = y * c.vex + OCC_UP - c.py, ez = z - c.pz, bx0 = Math.min(c.px, x), bx1 = Math.max(c.px, x), bz0 = Math.min(c.pz, z), bz1 = Math.max(c.pz, z); let v = false;
      for (let j = 0; j < HOODS.length && !v; j++) {
        const b = BB[j]; if (b[2] < bx0 || b[0] > bx1 || b[3] < bz0 || b[1] > bz1 || !RL.has(j)) continue;
        let ta = 0, tb = 1 - 1e-4; const top = HT[j] * c.vex; if (ey < 0) ta = Math.max(ta, (top - c.py) / ey); else if (c.py > top) continue;   // where the line is below the place's highest point
        for (const [o, d, lo, hi] of [[c.px, ex, b[0], b[2]], [c.pz, ez, b[1], b[3]]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) ta = 2; continue; } const u = (lo - o) / d, w = (hi - o) / d; ta = Math.max(ta, Math.min(u, w)); tb = Math.min(tb, Math.max(u, w)); } // and over its box
        if (ta < tb && RL.ray(j, c.px, c.py, c.pz, ex, ey, ez, ta, tb, 0, c.vex) >= 0) v = true;
      }
      occSpent += now() - t0; if (occ.size > 4000) occ.clear(); occ.set(id, { k: key, v }); return v;
    }
    // ---- prints, as the flat map draws them (js/map.js): past k 16 a spot with a photo shows its first photo as a small print (a white
    // edge, a soft shadow, a tilt from its id, the same on both maps) in place of its dot, flat on the screen where the dot stands and
    // upright whatever the view's turn and tilt. o.spotPhoto(id, inView) gives { d, n }: d the photo as a data URL js/photos.js already
    // checked ('' while it loads), n how many photos; inView lets the app ask for the list. A print whose box would overlap one already
    // placed (the open or hovered spot first, then by id) stays a dot, as does one farther off than section names are named (c.d * 1.9);
    // spots just off screen take part, so a pan never reshuffles what is in view. Each photo is decoded once (one Image) into a cropped
    // square, and drawn once into a sprite (at the names' pixel ratio, again only when that grows) that every frame only copies
    const PR_EDGE = 3, PR_HOT = 1.12, PR_GAP = 4, PR_PAPER = '#fdfbf6', DEG = Math.PI / 180, PR_FAR = 1.9;
    const prSide = () => isPhone() ? 42 : 50; // the photo's side, inside its edge
    const isData = d => typeof d === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(d); // what js/photos.js keeps, checked again: never a remote URL
    const tilts = new Map(), tiltOf = id => { let t = tilts.get(id); if (t == null) { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h >>>= 0; t = (h & 1 ? 1 : -1) * (1.5 + (h >>> 1) % 1000 / 999 * 4.5) * DEG; tilts.set(id, t); } return t; }; // 1.5 to 6 degrees either way, from the id: the same every frame, every session and on both maps
    const printA = Object.create(null), prTex = new Map(); let texKey = '', prFrame = 0, hotTex = []; // printA: each print's own fade (a photo arriving, a print winning or losing its room); prTex: spot id -> { d, st: 0 decoding | 1 ready | -1 not an image, sq, spr, hot, used }
    const prFade = (key, target, dt) => { const v = printA[key] || 0; if (RM.matches || Math.abs(target - v) < 0.01) { printA[key] = target; return false; } printA[key] = v + (target - v) * (1 - Math.exp(-dt / 120)); return true; }; // (js/map.js fade, 120 ms; at once with reduced motion, as the names here)
    function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function makePrint(sq, tilt, sc, two, R) { // the print in pixels of ratio R, centred on the canvas; two: a blank print behind it, turned a little further
      const S = prSide() * sc, T = S / 2 + PR_EDGE * sc, back = tilt + Math.sign(tilt) * 6 * DEG, half = T * (Math.abs(Math.cos(back)) + Math.abs(Math.sin(back))) + 13 * sc; // room for the back print's offset and the shadow
      const px = 2 * Math.ceil(half * R), c = document.createElement('canvas'); c.width = c.height = px; c._r = R;
      const g = c.getContext('2d'); g.setTransform(R, 0, 0, R, px / 2, px / 2); g.fillStyle = PR_PAPER;
      if (two) { g.save(); g.translate(2 * sc * Math.sign(tilt), sc); g.rotate(back); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4 * sc * R; g.shadowOffsetY = sc * R; rrect(g, -T, -T, 2 * T, 2 * T, 3 * sc); g.fill(); g.restore(); }
      g.rotate(tilt); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 7 * sc * R; g.shadowOffsetY = 2 * sc * R; rrect(g, -T, -T, 2 * T, 2 * T, 3 * sc); g.fill(); // shadow offsets ignore the rotation: it always falls down
      g.shadowColor = 'transparent'; g.imageSmoothingQuality = 'high'; g.drawImage(sq, -S / 2, -S / 2, S, S);
      return c;
    }
    function printTex(id, p) { // a spot's photo, decoded once into a centre-cropped square (st 1; st 0 while it decodes, then it asks for a frame): null when it is not an image
      const key = prSide() + '|' + dpr; if (key !== texKey) { prTex.clear(); hotTex = []; texKey = key; }
      let t = prTex.get(id);
      if (!t || t.d !== p.d) {
        if (!isData(p.d)) return null;
        const me = t = { d: p.d, st: 0, sq: null, spr: null, two: false, hot: null, hotTwo: false, used: prFrame }, img = new Image(); prTex.set(id, t);
        img.src = p.d;
        (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; })).then(() => {
          if (dead || prTex.get(id) !== me) return; const w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h); if (!m) { me.st = -1; return; }
          const q = Math.ceil(prSide() * PR_HOT * dpr), c = document.createElement('canvas'); c.width = c.height = q; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
          g.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, q, q); me.sq = c; me.st = 1; img.src = ''; olAnim = true; kick(); // (olAnim: the next frame draws the names' canvas, not the scene alone)
        }, () => { me.st = -1; });
        if (prTex.size > 150) { const old = [...prTex].filter(([, v]) => v.used < prFrame).sort((a, b) => a[1].used - b[1].used); for (const [k] of old.slice(0, prTex.size - 100)) prTex.delete(k); } // the least recently drawn go
      }
      t.used = prFrame; return t.st === -1 ? null : t;
    }
    // Each print is its own small canvas (its sprite) in a layer of its own over the names' canvas, at the screen's full pixel ratio
    // whatever the names' canvas has (a touch screen keeps that at 2, or 1.5 at the lowest quality, and the browser stretches it to the
    // screen's 3: a tilted photo goes soft and its edges rough). The layer is scaled by 1 / dpr, so a sprite and its place are whole
    // device pixels (a CSS size of a third of a pixel would be rounded by the layout and the sprite stretched again); it lets every touch
    // through to the scene's canvas (the hit test finds the print), and it is moved in the same frame as the names are drawn. Elements
    // are the sprites themselves, made once per photo as before: a frame only moves, fades, orders or detaches them. ?m3d-prints=old:
    // the prints drawn on the names' canvas at its pixel ratio, as before
    const PR_OLD = qsv('prints') === 'old', prR = () => PR_OLD ? pr : dpr; let prL = null, prLKey = '', prOn = [];
    function layerPut(list) { // list: [sprite, its print] in drawing order, the last on top
      if (lrSprites.length) list = list.concat(lrSprites);                // (the open road's pins, above the spots' prints)
      if (!list.length && !prOn.length) return;
      if (!prL) { prL = document.createElement('div'); prL.className = 'm3d m3d-prints'; prL.setAttribute('aria-hidden', 'true'); Object.assign(prL.style, { position: 'absolute', left: '0', top: '0', overflow: 'hidden', pointerEvents: 'none', transformOrigin: '0 0' }); }
      if (!prL.isConnected) north.after(prL); // above the names' canvas, below the north button and the app's chrome (their z-index)
      const key = W + '|' + H + '|' + dpr; if (key !== prLKey) { prLKey = key; prL.style.width = Math.round(W * dpr) + 'px'; prL.style.height = Math.round(H * dpr) + 'px'; prL.style.transform = `scale(${1 / dpr})`; }
      const on = []; let z = 0;
      for (const [cv, p] of list) {
        const s = cv.style; if (cv.parentNode !== prL) { s.position = 'absolute'; s.left = s.top = '0'; cv._tf = cv._op = cv._z = cv._wh = null; prL.appendChild(cv); }
        const wh = cv.width + 'x' + cv.height; if (cv._wh !== wh) { s.width = cv.width + 'px'; s.height = cv.height + 'px'; cv._wh = wh; } // (one pixel of the canvas to one of the screen)
        const tf = `translate(${Math.round(p.x * dpr - cv.width / 2)}px, ${Math.round(p.y * dpr - cv.height / 2)}px)`, op = Math.round(p.a * 1000) / 1000; z++;
        if (cv._tf !== tf) { s.transform = tf; cv._tf = tf; } if (cv._op !== op) { s.opacity = op; cv._op = op; } if (cv._z !== z) { s.zIndex = z; cv._z = z; }
        cv._f = prFrame; on.push(cv);
      }
      for (const cv of prOn) if (cv._f !== prFrame && cv.parentNode === prL) cv.remove(); prOn = on;
    }
    function layerOff() { if (prL && prL.isConnected) { for (const cv of prOn) cv.remove(); prOn = []; prL.remove(); } } // prints off (zoomed out, the quiz): no element left
    const nameTags = new Map(); // the hovered or open print's name, on the layer above every print (on the names' canvas a print beside it would cover it): spot id -> its canvas, drawn again only when the name or its look changes
    function nameTag(sp, fsz) {
      const key = sp.name + '|' + fsz + '|' + dpr + '|' + P.label + '|' + P.labelHalo + '|' + (document.fonts ? document.fonts.status : ''); let cv = nameTags.get(sp.id); if (cv && cv._k === key) return cv; // (drawn again once the web font has come)
      if (!cv) { if (nameTags.size >= 4) nameTags.delete(nameTags.keys().next().value); cv = document.createElement('canvas'); cv.className = 'm3d-name'; nameTags.set(sp.id, cv); } cv._k = key;
      const g = cv.getContext('2d'), font = `500 ${fsz}px Figtree, system-ui, sans-serif`, r = Math.max(1, fsz * .11); g.font = font; const tw = g.measureText(sp.name).width;
      cv.width = 2 * Math.ceil((tw / 2 + r + 2) * dpr); cv.height = 2 * Math.ceil((fsz * .75 + r + 2) * dpr); // (even: its middle on a whole pixel)
      g.setTransform(dpr, 0, 0, dpr, cv.width / 2, cv.height / 2); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = P.labelHalo; for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3; g.fillText(sp.name, Math.cos(a) * r, Math.sin(a) * r); } g.fillStyle = P.label; g.fillText(sp.name, 0, 0); // (as haloText)
      return cv;
    }
    function spriteOf(t, tilt, two, hot) { // the hovered or open print's larger sprite is kept for the last few only; made again when the sprites' pixel ratio grows past its own
      const R = prR();
      if (!hot) { if (!t.spr || t.two !== two || t.spr._r < R) { t.spr = makePrint(t.sq, tilt, 1, two, R); t.two = two; } return t.spr; }
      if (!t.hot || t.hotTwo !== two || t.hot._r < R) { t.hot = makePrint(t.sq, tilt, PR_HOT, two, R); t.hotTwo = two; hotTex = hotTex.filter(x => x !== t); hotTex.push(t); if (hotTex.length > 4) hotTex.shift().hot = null; }
      return t.hot;
    }
    function placePrints(spots, openSpot, f, placed, dt) { // sets sp._p on each print in view and reserves the box of each that won its room
      const c = C, T = prSide() / 2 + PR_EDGE, m = 2 * (2 * T + PR_GAP) + 20, cand = [], live = new Set(), won = []; let anim = false; prFrame++;
      for (const sp of spots) {
        if (sp.status === 'pending') continue;
        const q = at(sp.x, sp.y, standAt(sp.x, sp.y)), sx = q[0], sy = q[1]; // where its dot stands
        if (q[2] <= 0 || sx < -m || sx > W + m || sy < -m || sy > H + m) continue;
        const far = q[2] > c.d * PR_FAR; if (far && !(printA[sp.id] > 0)) continue; // far off: a dot (one that was a print fades out), and its photos are not asked for
        const near = sx >= -20 && sx <= W + 20 && sy >= -20 && sy <= H + 20; // in view, as the spots pass counts it
        const p = o.spotPhoto(sp.id, near && !far), t = p && p.d ? printTex(sp.id, p) : null; if (!t) continue;
        const tilt = tiltOf(sp.id); cand.push({ sp, sx, sy, t, tilt, e: T * (Math.abs(Math.cos(tilt)) + Math.abs(Math.sin(tilt))), two: p.n > 1, near, far });
      }
      const rank = c => c.sp.id === openSpot ? 0 : c.sp.id === hoverSpot ? 1 : 2;
      cand.sort((a, b) => rank(a) - rank(b) || (a.sp.id < b.sp.id ? -1 : a.sp.id > b.sp.id ? 1 : 0));
      for (const c of cand) {
        const id = c.sp.id, b = [c.sx - c.e, c.sy - c.e, c.sx + c.e, c.sy + c.e]; // the tilted print's bounds
        const ok = !c.far && !won.some(q => b[0] < q[2] + PR_GAP && b[2] > q[0] - PR_GAP && b[1] < q[3] + PR_GAP && b[3] > q[1] - PR_GAP); if (ok) won.push(b);
        live.add(id); const ready = c.t.st === 1; anim = prFade(id, ok && ready ? 1 : 0, dt) || anim; // one still decoding keeps its turn in the order (its room in won) but is not drawn and reserves no label room
        const a = f * printA[id]; if (!ready || !c.near || (a < .01 && !ok)) continue;
        const s = id === openSpot ? PR_HOT : 1, box = [c.sx - c.e * s, c.sy - c.e * s, c.sx + c.e * s, c.sy + c.e * s]; box.own = id; // the open print's box is its larger size; a hovered one's is not, so hovering never moves a name
        const on = ok && a >= .3; // placed (its box reserved, in place of its dot and name) only once it is seen, as hit testing counts it; fainter, it is drawn over a dot that keeps its name
        c.sp._p = { x: c.sx, y: c.sy, tilt: c.tilt, h: T, a, won: on, t: c.t, two: c.two, box, ny: c.sy + c.e * (id === openSpot || id === hoverSpot ? PR_HOT : 1) + 10 }; // ny: the middle of a name under it
        if (on) placed.push(box);
      }
      for (const id in printA) if (!live.has(id)) delete printA[id];
      return anim;
    }
    function drawPrints(spots, openSpot, fsz) { // above every dot; the hovered or open print last and larger, its name under it
      const hot = sp => sp._p.won && (sp.id === hoverSpot || sp.id === openSpot), top = [], list = PR_OLD ? null : [];
      if (!list) ctx.setTransform(1, 0, 0, 1, 0, 0); // sprites land on whole pixels: crisp
      for (let pass = 0; pass < 2; pass++) for (const sp of spots) {
        const p = sp._p; if (!p || !sp._s || hot(sp) !== (pass === 1)) continue; if (pass) top.push(sp);
        const cv = spriteOf(p.t, p.tilt, p.two, pass === 1); if (list) { list.push([cv, p]); continue; } // (the layer's)
        const w = cv.width * pr / cv._r; ctx.globalAlpha = p.a; ctx.drawImage(cv, Math.round(p.x * pr - w / 2), Math.round(p.y * pr - w / 2), w, w); // (a sprite made at a larger ratio than this frame's, while the map moves: drawn smaller)
      }
      if (list) { for (const sp of top) if (sp.name) list.push([nameTag(sp, fsz), { x: sp._p.x, y: sp._p.ny, a: sp._p.a }]); layerPut(list); return; } // (the names' canvas untouched)
      ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.textAlign = 'center'; ctx.font = `500 ${fsz}px Figtree, system-ui, sans-serif`;
      for (const sp of top) if (sp.name) { ctx.globalAlpha = sp._p.a; haloText(sp.name, sp._p.x, sp._p.ny, fsz, P.label); }
      ctx.globalAlpha = 1;
    }
    const spotPop = {}; // motion: a new spot's dot popping in (popSpot, as js/map.js): drawn by the names' canvas alone, the scene not drawn again for it
    function drawOverlay(t, dt) {
      const c = C, k = kNow(), phone = isPhone(), fsz = phone ? 10.5 : 11.5, I = insets(), lmSkip = new Map(), lmPut = new Set(); let anim = false, sec = null;
      meP.n = 0; occCam = c.px + ',' + c.py + ',' + c.pz + ',' + c.vex; occSpent = 0;
      ctx.setTransform(pr, 0, 0, pr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.globalAlpha = 1; if (supportsLS) ctx.letterSpacing = '0px';
      const placed = [], clash = (b, self) => placed.some(q => (q.own == null || q.own !== self) && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      if (o.occluders) for (const b of o.occluders()) placed.push(b);     // floating chrome over the canvas
      if (!north.hidden) { const r = north.getBoundingClientRect(), s = stage.getBoundingClientRect(); placed.push([r.left - s.left - 4, r.top - s.top - 4, r.right - s.left + 4, r.bottom - s.top + 4]); }
      if (ready) lrTry(L => L.place(c, k, W, H, placed, I));               // the open road's pins (js/map3d/logroads.js): clear of the chrome, their boxes reserved before every name
      const marks = quiz || !o.marks ? [] : o.marks(), farOn = !userMoved || !!quiz;
      const want = new Map(), put = (id, rec) => { want.set(id, rec); };
      const cosT = Math.max(.35, Math.cos(c.ph)), inView = b => !phone || (b[0] >= 2 && b[2] <= W - 2 && b[1] >= 0 && b[3] <= H);

      // the landmarks: a model's footprint on screen, or (the ones with no model yet) the flat map's glyph standing at its point.
      // Tappable when the flat map would show them, and never under a name
      const lmK = k * (area.detail > 1 ? 2 : 1), lmF = quiz ? 0 : smooth(lmK, 7, 10.5), lmH = clamp(lmK * 1.7, 16, 44), glyphs = []; lmBox = [];
      const model = {}; for (const ic of icons) if (ic.lm != null) model[ic.lm] = ic;
      LANDS.forEach((l, j) => {
        const hi = IDX[l.hood], far = farOn && region !== 'all' && hi != null && HOODS[hi].region !== region, ic = model[j];
        if (ic) {
          const s = ic.mesh.scale.x, y = ic.mesh.position.y, a = at(ic.x, ic.z, y), b = at(ic.x, ic.z, y + ic.h * (ic.flat ? s / c.vex : ic.mesh.scale.y)); if (a[2] <= 0 || b[2] <= 0) return;
          const hpx = a[1] - b[1], wpx = ic.r * s * c.g / a[2], box = [Math.min(a[0], b[0]) - wpx * .55, b[1] - 2, Math.max(a[0], b[0]) + wpx * .55, a[1] + 2], big = Math.max(hpx, box[2] - box[0]);
          if (big < 8 || box[2] < 0 || box[0] > W || box[3] < 0 || box[1] > H) return;
          if (quiz) return; placed.push(box); if (lmF > .5 && big >= 12 && !far) { const T = (M3D.lmMid || {})[ic.id], q = !T ? box : (() => { const x = ic.x + T[0] / land.UNIT_M, z = ic.z + T[1] / land.UNIT_M, a = at(x, z, y), b = at(x, z, y + ic.h * ic.mesh.scale.y), r = T[2] * s / ic.tk / land.UNIT_M * c.g / a[2] * .55; return a[2] > 0 && b[2] > 0 ? [a[0] - r, b[1] - 2, a[0] + r, a[1] + 2 + (a[1] - b[1]) * .2] : box; })(), mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, hx = Math.max(12, (q[2] - q[0]) / 2), hy = Math.max(12, (q[3] - q[1]) / 2); lmBox[j] = [mx - hx, my - hy, mx + hx, my + hy]; }   // (a tap target at least 24 px each way; M3D.lmMid, a model whose point is not in it: round its middle, and a little below it, to the foot of what stands before it. The names keep clear of the box round its point, as every other's)
          return;
        }
        const h = hi != null ? gAt(hi, l.x, l.y) : 0, p = at(l.x, l.y, h), on = p[2] > 0 && p[0] > -60 && p[0] < W + 60 && p[1] > -60 && p[1] < H + 60;
        const tg = on && !far && ready ? lmF : 0; if (Math.abs(tg - lmA[j]) < .01) lmA[j] = tg; else { lmA[j] += (tg - lmA[j]) * (1 - Math.exp(-dt / 180)); anim = true; }
        if (!(lmA[j] > .01) || !on) return;
        const box = [p[0] - lmH * (l.w || 1) / 2, p[1] - lmH, p[0] + lmH * (l.w || 1) / 2, p[1]]; glyphs.push([l, j, p]);
        if (lmA[j] > .3) placed.push([box[0] - 2, box[1] - 2, box[2] + 2, box[3] + 2]); if (lmA[j] > .5) lmBox[j] = box;
      });
      // flags and bookmarks stand at the anchors: names keep clear of them
      const anchor = HOODS.map((h, i) => { const b = BB[i]; return b[2] > viewBB[0] && b[0] < viewBB[2] && b[3] > viewBB[1] && b[1] < viewBB[3] ? at(h.cx, h.cy, anchY(i)) : null; });
      for (let i = 0; i < HOODS.length; i++) if (marks[i] && anchor[i] && anchor[i][2] > 0) { const p = anchor[i], s = clamp((marks[i] === 'flag' ? 20 : 17) * p[2] / c.g, 0.5, MARK_MAX) * c.g / p[2]; placed.push(marks[i] === 'flag' ? [p[0] - 4, p[1] - s - 2, p[0] + s * .62, p[1] + 3] : [p[0] - s * .25, p[1] - s - 2, p[0] + s * .25, p[1] + 3]); }
      // prints (placePrints), placed before the place names so every name moves out of their way: the spots are read here for them
      const spots = drawnSpots = o.spots && !quiz && ready ? o.spots() : [], pinScale = clamp(k / 12, .75, 1.15), openSpot = o.selectedSpot ? o.selectedSpot() : null, spotBoxes = [];
      const printF = o.spotPhoto && !quiz ? smooth(k, 16, 17.5) : 0; if (printF > 0) anim = placePrints(spots, openSpot, printF, placed, dt) || anim;

      if (!quiz && ready) {
        // far names in capitals, near ones in mixed case; the switch has some slack so names do not flicker between the two
        farNames = area === AREAS[0] && (farNames ? c.d > 330 : c.d > 400);
        const lsz = farNames ? fsz : fsz + (c.ph > 1.32 ? 3 : 1.5), ls = farNames ? .05 : 0;
        const prio = i => (i === sel ? 1e9 : 0) + (i === hover ? 5e8 : 0) + (STAR[i] ? 2e7 : 0) + (marks[i] ? 1e7 : 0) + HOODS[i].cells;
        const order = []; for (let i = 0; i < HOODS.length; i++) if (anchor[i] && anchor[i][2] > 0) order.push(i); order.sort((a, b) => prio(b) - prio(a));
        // the regions, over the whole bay (after the selected place, before the rest)
        const regions = () => { if (farNames && c.d > 700) for (const r of REGION_LBL) { const p = at(r.p[0], r.p[1], .5); if (p[2] <= 0) continue; const size = fsz + 1, tw = measure(r.t, 600, size) + r.t.length * size * .16, b = [p[0] - tw / 2 - 3, p[1] - size * .7, p[0] + tw / 2 + 3, p[1] + size * .7]; if (inView(b) && b[2] > 0 && b[0] < W && !clash(b)) { placed.push(b); put(r.id, { text: r.t, x: p[0], y: p[1], size, ls: .16, color: P.ink2 }); } } };
        let didRegions = false;
        for (const i of order) {
          const h = HOODS[i], hot = i === sel || i === hover; if (!hot && !didRegions) { regions(); didRegions = true; }
          if (!hot && c.ph > 1.32 && anchor[i][2] > c.d * 1.25) continue; if (!hot && anchor[i][2] > c.d * 3.2) continue;                       // far off in a low view: in the haze, unnamed
          if (!hot && RL && behind('h' + i, h.cx, h.cy, anchY(i))) continue;    // behind a hill
          if (farOn && region !== 'all' && h.region !== region && !hot) continue;
          const side = DETAIL[i] > 1; if (!side && subF[i] > .6) continue;       // its sections are named instead
          const name = SHORT[h.name] || h.name, text = farNames ? name.toUpperCase() : name, size = hot ? lsz * 1.1 : lsz, st = STAR[i] ? size * 1.15 : 0;
          const tw = measure(text, 600, size) + text.length * size * ls + st, th = size * 1.2, p = anchor[i], kl = c.g / p[2], px = SIZE[i] * kl * Math.max(.6, cosT), id = 'h' + i + (farNames ? 'F' : ''), on = lblA.get(id) > .5;
          if (!hot && !side && px < ((marks[i] || STAR[i]) ? 22 : Math.max(farNames ? 40 : 30, tw * (on ? .7 : .82)))) continue;
          const cx = side ? at(SIDE_X[i], h.cy, anchY(i))[0] + 12 + tw / 2 : p[0], cy = p[1] + (marks[i] && !side ? size * 1.25 : 0), gx = phone ? 4 : 2, gy = phone ? 1 : 0;
          const boxAt = y => [cx - tw / 2 - gx, y - th / 2 - gy, cx + tw / 2 + gx, y + th / 2 + gy]; let box = boxAt(cy);
          if (clash(box, i)) for (const dy of [th * 1.15, -th * 1.15]) { const alt = boxAt(cy + dy); if (!clash(alt, i)) { box = alt; break; } }
          if (hot || (!clash(box, i) && inView(box))) { box.own = i; placed.push(box); put(id, { text, x: (box[0] + box[2]) / 2 - st / 2, y: (box[1] + box[3]) / 2, size, ls, color: hot ? P.accent : P.label, star: st ? [box[2] - gx - st * .45, size * .85] : null }); }
          else if (STAR[i] && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H) { const sb = [p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9]; if (!clash(sb)) { placed.push(sb); put('s' + i, { text: '', x: p[0], y: p[1], size: lsz, ls: 0, color: P.label, star: [p[0], lsz * 1.1] }); } } // a starred place whose name lost the room still shows its gold star
        }
        if (!didRegions) regions();
      }
      // spots are fixed like flags: their dots and the open spot's name are reserved before section names
      for (const sp of spots) {
        const p = at(sp.x, sp.y, standAt(sp.x, sp.y)); if (p[2] <= 0 || p[0] < -20 || p[0] > W + 20 || p[1] < -20 || p[1] > H + 20) { sp._s = null; continue; }
        sp._s = [p[0], p[1]];
        const pp = sp._p; if (pp && pp.won) { spotBoxes.push(pp.box); if (sp.id === openSpot && sp.name) { const tw = measure(sp.name, 500, fsz), y = pp.ny; spotBoxes.push([p[0] - tw / 2 - 2, y - 7, p[0] + tw / 2 + 2, y + 7]); } continue; } // a print: its box (placed already), and the open spot's name centred under it (js/map.js)
        const r = 6.5 * pinScale * (sp.status === 'pending' && phone ? 1.5 : 1) + 2, b = [p[0] - r, p[1] - r, p[0] + r, p[1] + r]; b.own = 'dot'; spotBoxes.push(b);
        if (sp.id === openSpot && k > 16 && sp.name) { const x0 = p[0] + 6.5 * pinScale + 3; spotBoxes.push([x0, p[1] - 7, x0 + measure(sp.name, 500, fsz) + 4, p[1] + 7]); }
      }
      for (const b of spotBoxes) placed.push(b);
      // section names, on the tops: the selected section first, then starred ones, then the rest
      if (!quiz && ready) {
        const hotL = [], secs = [], plain = [], lmSay = new Set(); for (const ic of icons) if (ic.label && ic.mesh.visible && (ic.px >= 40 || ic.pxN >= 40 || ic.held)) lmSay.add(ic.lc || (ic.lc = ic.label.toLowerCase()));   // (a section named as a landmark whose model is in sight and large enough to be named: the name goes on the model, below, not on the section's middle: the Sphere; lmSkip: it may then stand over or beside the model, as a held one's does, as may a model 120 px or more on screen, close in, whose foot is taken)
        for (let i = 0; i < HOODS.length; i++) if (subF[i] > 0.2 || (i === sel && subF[i] > 0.01)) { const cells = subsOf(i); if (cells) cells.forEach((cell, j) => (i === sel && j === selSub ? hotL : cell.star ? secs : plain).push([i, j, cell])); }
        // (late: a section skipped for a landmark of its name whose own name then found no room, lmSkip: named here after all)
        sec = (i, j, cell, late) => {
          if (c.ph > 1.32 && i !== sel && !cell.star) return; const hot = i === sel && j === selSub, big = hot && phone, ss = big ? fsz * 1.25 : fsz, sw = cell.star ? ss * 1.05 + 3 : 0, wt = big ? 600 : 500;
          const tw = measure(cell.name, wt, ss) + sw, th = ss * 1.2, gy = gAt(i, cell.c[0], cell.c[1]), p = at(cell.c[0], cell.c[1], gy); if (p[2] <= 0 || (!hot && p[2] > c.d * 1.9) || p[0] < -40 || p[0] > W + 40 || p[1] < -20 || p[1] > H + 20) return;
          const lc = cell.lc || (cell.lc = cell.name.toLowerCase()); if (!hot && !late && lmSay.has(lc)) { let l = lmSkip.get(lc); if (!l) lmSkip.set(lc, l = []); l.push([i, j, cell]); return; }
          if (!hot && RL && behind('c' + i + ':' + j, cell.c[0], cell.c[1], gy)) return;
          const kl = c.g / p[2], box = [p[0] - tw / 2 - 2, p[1] - th / 2, p[0] + tw / 2 + 2, p[1] + th / 2];
          const fits = (cell.bbox[2] - cell.bbox[0]) * kl >= tw * .8 && (cell.bbox[3] - cell.bbox[1]) * kl * cosT >= th * 1.1;
          if (!(cell.star || fits || hot) || clash(box) || !(hot || inView(box))) return;
          placed.push(box); put('c' + i + ':' + j, { text: cell.name, lc, x: (box[0] + box[2]) / 2 + sw / 2, y: p[1], size: ss, ls: 0, weight: wt, color: hot && !cell.star ? P.accent : P.label, a: hot ? 1 : smooth(subF[i], .2, .8), star: sw ? [box[0] + 2 + ss * .525, ss * 1.05] : null });
        };
        for (const [i, j, cell] of hotL.concat(secs, plain)) sec(i, j, cell);
      }
      // the landmarks' own names, close in, under each model, only where no place or section name stands, and once: not when a name
      // placed this frame is the same, or within ten map units (at least 160 px) shares a word of four letters or more with it ("Welcome Sign" and the Welcome
      // to Fabulous Las Vegas sign). The names placed are read once a landmark is big enough to be named
      let said = null; const near = Math.max(160, 10 * kNow()), words = t => (String(t || '').toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => !LM_STOP.has(w));
      if (!quiz && ready) for (const ic of icons) {
        if (c.ph > 1.32 && !ic.held && ic.px < 85) continue; if (!ic.label || !(ic.px >= 40 || ic.pxN >= 40 || ic.held) || !ic.mesh.visible) continue; const lq = (M3D.lvLabel || {})[ic.id], a = lq ? at(ic.x + lq[0] * ic.mesh.scale.x, ic.z + lq[2] * ic.mesh.scale.z, ic.mesh.position.y + lq[1] * ic.mesh.scale.y) : at(ic.x, ic.z, ic.mesh.position.y); if (a[2] <= 0 || a[2] > c.d * 2.3) continue;   // (close in, every landmark held at its least size is named)
        if (!said) said = [...want.values()].filter(r => r.text).map(r => ({ x: r.x, y: r.y, t: r.lc || r.text.toLowerCase(), w: new Set(words(r.text)) }));
        const lt = ic.lc || (ic.lc = ic.label.toLowerCase()), lw = ic.lw || (ic.lw = words(ic.label)), nw = Math.min(lmB < 1 ? 2 : 1, lw.length); if (said.some(r => r.t === lt) || (nw && said.some(r => Math.hypot(r.x - a[0], r.y - a[1]) <= near && lw.filter(w => r.w.has(w)).length >= nw))) continue;   // (close in, a name sharing one word with a place's is still a name of its own: the Castro Theatre in the Castro)
        const size = fsz - 0.5, tw = measure(ic.label, 500, size), ok = b => !(b[2] < 0 || b[0] > W || b[3] < 0 || b[1] > H || !inView(b) || clash(b)); let bx = [a[0] - tw / 2 - 3, a[1] + 3, a[0] + tw / 2 + 3, a[1] + 4 + size * 1.25];
        if (!ok(bx)) { if (!ic.held && !lmSkip.has(lt) && !(ic.side >= 120)) continue; const t = at(ic.x, ic.z, ic.mesh.position.y + ic.h * ic.mesh.scale.y), lh = size * 1.25 + 1, my = (a[1] + t[1]) / 2; if (t[2] <= 0) continue;   // (close in, where its own place under it is taken: over its top, a line higher, or beside it)
          bx = [[t[0] - tw / 2 - 3, t[1] - 3 - lh, t[0] + tw / 2 + 3, t[1] - 3], [t[0] - tw / 2 - 3, t[1] - 5 - 2 * lh, t[0] + tw / 2 + 3, t[1] - 5 - lh], [a[0] + 10, my - lh / 2, a[0] + 16 + tw, my + lh / 2], [a[0] - 16 - tw, my - lh / 2, a[0] - 10, my + lh / 2]].find(ok); if (!bx) continue; }
        placed.push(bx); put('L' + ic.id, { text: ic.label, lc: lt, x: (bx[0] + bx[2]) / 2, y: (bx[1] + bx[3]) / 2, size, ls: 0, weight: 500, color: P.ink2 }); lmPut.add(lt);
      }
      if (sec) for (const [lc, l] of lmSkip) if (!lmPut.has(lc)) for (const q of l) sec(q[0], q[1], q[2], true);   // (a landmark that took its section's name and then found no room for its own: the section's name comes back)
      // fade names in and out, then draw: the ones leaving first
      for (const [id, rec] of want) { const a = lblA.get(id) || 0, n = RM.matches ? 1 : Math.min(1, a + dt / 160); lblA.set(id, n); rec.al = n * (rec.a != null ? rec.a : 1); if (n < 1) anim = true; }
      const text = rec => { ctx.globalAlpha = rec.al; if (rec.text) { ctx.font = `${rec.weight || 700} ${rec.size.toFixed(2)}px Figtree, system-ui, sans-serif`; if (supportsLS) ctx.letterSpacing = rec.ls ? rec.ls + 'em' : '0px'; ctx.textAlign = 'center'; haloText(rec.text, rec.x, rec.y, rec.size, rec.color); } if (rec.star) haloStar(rec.star[0], rec.y - rec.size * .05, rec.star[1]); };
      for (const [id, a] of lblA) if (!want.has(id)) { const n = a - dt / 140, rec = lblLast.get(id); if (n <= 0 || !rec || RM.matches) { lblA.delete(id); lblLast.delete(id); } else { lblA.set(id, n); anim = true; rec.al = n * (rec.a != null ? rec.a : 1); text(rec); } }
      for (const [id, rec] of want) { text(rec); lblLast.set(id, rec); }
      ctx.globalAlpha = 1; if (supportsLS) ctx.letterSpacing = '0px';
      // the landmarks with no model
      for (const [l, j, p] of glyphs) { ctx.globalAlpha = lmA[j]; ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(p[0], p[1] + 1, lmH * (l.w || 1) * .42, lmH * .07, 0, 0, Math.PI * 2); ctx.fill(); window.drawGlyph(ctx, l, p[0], p[1], lmH, { ink: P.ink, face: P.face, shade: P.shade, roof: P.roof, accent: P.accent, lw: lmH < 24 ? 1 : 1.25 }); }
      ctx.globalAlpha = 1;
      // spots: a filled dot for been, a ring for want to go, a dashed accent ring for the place being picked (js/map.js)
      ctx.textAlign = 'left'; ctx.font = `500 ${fsz}px Figtree, system-ui, sans-serif`;
      for (const sp of spots) {
        let pop = 1; { const q = sp._s && !(sp._p && sp._p.a > .99) && spotPop[sp.id]; if (q) { if (!q.t0) q.t0 = t; const p = Math.max(0, (t - q.t0) / 320); if (p >= 1) delete spotPop[sp.id]; else { pop = p < .6 ? 1.15 * easeOut(p / .6) : 1.15 - .15 * easeOut((p - .6) / .4); anim = true; } } } // motion: a new spot, 0 to 1.15 to 1 (its clock starts when its dot is first drawn, js/map.js)
        if (!sp._s) continue; const [sx, sy] = sp._s, hot = sp.id === hoverSpot || sp.id === openSpot, r = (hot ? 6.5 : 5) * pinScale * pop;
        const pa = sp._p ? sp._p.a : 0; if (pa > .99) continue; if (pa > 0) ctx.globalAlpha = 1 - pa; // a print covers its dot (and its name): the dot fades out as the print fades in (js/map.js)
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
        if (sp.status === 'pending' && phone) { ctx.beginPath(); ctx.arc(sx, sy, r * 1.5, 0, Math.PI * 2); ctx.globalAlpha = .22; ctx.fillStyle = P.accent; ctx.fill(); ctx.globalAlpha = 1; ctx.setLineDash([3, 2]); ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(sx, sy, r * .45, 0, Math.PI * 2); ctx.fillStyle = P.accent; ctx.fill(); }
        else if (sp.status === 'pending') { ctx.fillStyle = P.paper; ctx.fill(); ctx.setLineDash([2, 1.5]); ctx.strokeStyle = P.accent; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
        else { ctx.fillStyle = P.paper; ctx.fill(); ctx.strokeStyle = hot ? P.ink : 'rgba(0,0,0,.25)'; ctx.lineWidth = hot ? 1.5 : 1; ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, r * .55, 0, Math.PI * 2); const cc = spotColor(sp.c); if (sp.status === 'want') { ctx.strokeStyle = cc; ctx.lineWidth = 1.6; ctx.stroke(); } else { ctx.fillStyle = cc; ctx.fill(); } }
        if (k > 16 && sp.name) { const tw = measure(sp.name, 500, fsz), box = [sx + r + 3, sy - 7, sx + r + 3 + tw + 4, sy + 7]; if (!clash(box, 'dot') || hot) { placed.push(box); haloText(sp.name, sx + r + 5, sy, fsz, P.label); } }
        if (pa > 0) ctx.globalAlpha = 1;
      }
      lrSprites = LR0; if (ready && lrTry(L => { const a = L.draw(ctx, c, k, W, H, placed, t, pr, phone); lrSprites = L.sprites; return a; }, false)) anim = true;   // the roads' names, the pins' stems and dots; their prints join the layer below
      if (printF > 0) drawPrints(spots, openSpot, fsz); else if (lrSprites.length && !PR_OLD) { prFrame++; layerPut([]); } else layerOff();   // (prFrame: what this frame does not put goes, as placePrints counts frames above k 16)
      if (quiz && ready) anim = quizBadges(I, t) || anim;
      if (me && !meP.only) meDot(t);
      return anim;
    }
    // the location dot, last of all on the names' canvas
    function meDot(t) { { const q = at(me[0], me[1], standAt(me[0], me[1])); if (q[2] > 0) { const ph = ((t - meT0) % 1800) / 1800; ctx.globalAlpha = .4 * (1 - ph); ctx.fillStyle = P.want; ctx.beginPath(); ctx.arc(q[0], q[1], 6 + 12 * ph, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = P.paper; ctx.lineWidth = 2; ctx.stroke(); } } }
    // its pulse while the map sleeps: the names are drawn once without it and the piece of them under it is kept (meP); from then on, 20 times a second as before, that piece is laid back and the dot drawn on it, not every name again. Not while the
    // sheet covers the map (o.covered: js/app.js draws the map again as it goes). Any frame of the map's own begins this anew. (?m3d-fast=old: a frame of the map every 33 ms, all its names with it)
    const meP = { only: false, c: null, x: 0, y: 0, n: 0 };
    function mePulse() { meTimer = 0; if (dead || !me || raf || !C || hid()) return; if (o.covered && o.covered()) return;
      const t = now(), q = at(me[0], me[1], standAt(me[0], me[1])); if (!(q[2] > 0) || q[0] < -22 || q[1] < -22 || q[0] > W + 22 || q[1] > H + 22) return;
      if (!meP.n) { meP.only = true; try { drawOverlay(t, 0); } finally { meP.only = false; } const s = meP.n = Math.ceil(44 * pr); if (!meP.c) meP.c = document.createElement('canvas'); meP.c.width = meP.c.height = s; meP.x = Math.floor((q[0] - 22) * pr); meP.y = Math.floor((q[1] - 22) * pr); meP.c.getContext('2d').drawImage(lbl, meP.x, meP.y, s, s, 0, 0, s, s); }
      else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(meP.x, meP.y, meP.n, meP.n); ctx.drawImage(meP.c, meP.x, meP.y); ctx.setTransform(pr, 0, 0, pr, 0, 0); }
      meDot(t); meTimer = setTimeout(mePulse, 50); }
    // The quiz's answer badges, as js/map.js draws them: a named mark is a pill on its place (just below a place too thin or small
    // to hold it), the check or the cross, then the name, white on the deep green or red, kept on screen and below the prompt
    // (quiz.top()); a dot without a name (the end of a round) is a small round check or cross. go: a stamp's place to go, the accent and a ring
    let goKey = '', goText = '#fff'; const goInk = () => { if (goKey !== P.paper) { goKey = P.paper; goText = cssColor('var(--accent-ink)') || '#fff'; } return goText; };
    function quizIcon(ok, x, y, r, col = '#fff') { ctx.beginPath(); if (ok === 'go') ctx.arc(x, y, r * .62, 0, Math.PI * 2); else if (ok) { ctx.moveTo(x - r * .9, y + r * .05); ctx.lineTo(x - r * .25, y + r * .7); ctx.lineTo(x + r, y - r * .65); } else { ctx.moveTo(x - r * .7, y - r * .7); ctx.lineTo(x + r * .7, y + r * .7); ctx.moveTo(x + r * .7, y - r * .7); ctx.lineTo(x - r * .7, y + r * .7); } ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * .42); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
    function pill(x, y, w, h) { const r = h / 2; ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); }
    function quizBadges(I, t) {
      const top = Math.max(I.top, quiz.top ? quiz.top() : 0) + 6, bot = H - I.bottom - 4, fs = isPhone() ? 15 : 15.5, boxes = []; let anim = false;
      const ms = quiz.marks().slice().sort((a, b) => (b.ok ? 1 : 0) - (a.ok ? 1 : 0));
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; if (supportsLS) ctx.letterSpacing = '0px';
      for (const m of ms) {
        const h = HOODS[m.i], colr = m.go ? P.accent : m.ok ? P.okInk : P.noInk, ink = m.go ? goInk() : '#fff', p = at(h.cx, h.cy, anchY(m.i)); if (p[2] <= 0) continue; let sx = p[0], sy = p[1];
        if (m.dot && !m.name) { if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fillStyle = colr; ctx.fill(); ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 2; ctx.stroke(); quizIcon(m.ok, sx, sy, 4.6); continue; }
        const tw = measure(h.name, 700, fs), iw = fs * .95, bw = tw + iw + 30, bh = fs + 16, bb = bboxOn(m.i);
        if (bb[3] - bb[1] < bh * 2.2 || bb[2] - bb[0] < bw * .9) sy = bb[3] + bh / 2 + 6 + bh / 2 <= bot ? bb[3] + bh / 2 + 6 : bb[1] - bh / 2 - 6;
        sx = clamp(sx, I.left + bw / 2 + 6, W - I.right - bw / 2 - 6); sy = clamp(sy, top + bh / 2, Math.max(top + bh / 2, bot - bh / 2));
        let b = [sx - bw / 2, sy - bh / 2, sx + bw / 2, sy + bh / 2];
        for (const dy of [0, bh + 8, -(bh + 8), 2 * (bh + 8), -2 * (bh + 8)]) { const q = [b[0], b[1] + dy, b[2], b[3] + dy]; if (q[1] >= top - 2 && q[3] <= bot + 2 && !boxes.some(z => q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1])) { b = q; break; } }
        boxes.push(b);
        const pp = m.t0 && !RM.matches ? clamp((t - m.t0) / 260, 0, 1) : 1, s = .55 + .45 * easeOut(pp); if (pp < 1) anim = true;
        ctx.save(); ctx.translate((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); ctx.scale(s, s);
        pill(-bw / 2, -bh / 2, bw, bh); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.fillStyle = colr; ctx.fill(); ctx.shadowColor = 'transparent';
        ctx.strokeStyle = P.labelHalo; ctx.lineWidth = 2; ctx.stroke();
        quizIcon(m.go ? 'go' : m.ok, -bw / 2 + 12 + iw / 2, 0, fs * .36, ink);
        ctx.font = `700 ${fs}px Figtree, system-ui, sans-serif`; ctx.fillStyle = ink; ctx.fillText(h.name, -bw / 2 + 18 + iw, 1);
        ctx.restore();
      }
      return anim;
    }

    // ---- the log's own roads (js/map3d/logroads.js, M3D.logRoads): what the flat map does with o.roads(), o.selectedRoad(), o.roadPins(),
    // o.roadPhoto(pid) and o.onPinDrag(pid, phase, x, y), here. The module is made once (it makes nothing of its own until the log holds a
    // road) and driven from five places: the frame (updateScene: L.step), the names' canvas (drawOverlay: L.place before every name, L.draw
    // after them; its prints join the layer of prints, layerPut), the hit test (L.hit), the pointers (lrMove and the lines beside it), and
    // the question the houses and the trees ask (rdNearL above). A throw anywhere in it leaves the roads out, says so once, and the map
    // carries on (lrFail); roadsDrawn (below, the app's wording) is then false ----
    let lrBad = false, lrOther = null; const LR_EDGE = 0.15;
    function lrFail(e) { if (!lrBad) console.warn('3D map, the log\'s roads left out: ' + (e && e.stack || e)); lrBad = true; const L = LRo; LRo = null; lrSprites = LR0; if (lrPtr && lrPtr.on) { try { o.onPinDrag(lrPtr.pid, 'cancel', null, null); } catch (err) {} } lrPtr = null; try { if (L) L.dispose(); } catch (err) {} try { if (o.onRoadsDrawn) o.onRoadsDrawn(false); } catch (err) {} needs = true; kick(); }   // (a drag on: the app told it is let go; the app told the roads are not drawn, for a road's page already on screen)
    function lrTry(f, d) { if (!LRo) return d; try { return f(LRo); } catch (e) { lrFail(e); return d; } }
    // the ground a road lies on at a point: a place's own, the land the coast built up to it, the quiet land between the places, the real land
    // beyond every block; over the water, a raised deck's top where the highways have one there, else the water (a road across one of the map's
    // own bridges is laid on that deck by js/map3d/logroads.js itself, from the frames in decks: the highways' lines stop where a bridge begins)
    const lrLift = i => { if (i >= 0) return liftV[i]; if (i > -2.5) return 0; const e = -3 - i, k = Math.floor(e); return liftV[k] * (1 - e + k); };
    function lrGround(x, z, q) {
      q.w = 0; { const s = csSand(x, z); if (s) { q.i = s.i >= 0 && s.lw > 0.002 ? -3 - s.i - (1 - Math.min(1, s.lw)) : -1; q.h = s.y; return q; } } let i = hoodAt(x, z);   // (w: over the water, for a road that crosses on one of the map's own bridges, js/map3d/logroads.js; i under -2.5: sand that rises with place floor(-3 - i) by a share, one less the rest: lrLift)
      if (i < 0 || nearPolys(PPD[i], x, z, LR_EDGE)) { // at a boundary: the tallest ground of the places that meet there (as surfaceAt, and as far out as toScreen asks it), so a road along a boundary street lies on one block, not now on one and now on the other
        let h = -Infinity, bi = -1; for (let j = 0; j < HOODS.length; j++) { const bb = BB[j]; if (x < bb[0] - LR_EDGE || x > bb[2] + LR_EDGE || z < bb[1] - LR_EDGE || z > bb[3] + LR_EDGE) continue; if (j === i || inPolys(PPD[j], x, z) || nearPolys(PPD[j], x, z, LR_EDGE)) { const v = hAt(j, x, z); if (v > h) { h = v; bi = j; } } }
        if (bi >= 0) { q.i = bi; q.h = h; return q; }
      }
      if (i < 0) { const u = csUp(x, z); if (u >= 0) i = u; } q.i = i; if (i >= 0) { q.h = hAt(i, x, z); return q; }
      if (land.VALLEY && x > land.VEGAS_X) { q.h = land.LOW_V; return q; }   // (Las Vegas outside its places: the valley's floor)
      if (!lrOther) lrOther = (G.other || []).map(p => { const r = p[0].map(proj), b = [Infinity, Infinity, -Infinity, -Infinity]; for (const t of r) { if (t[0] < b[0]) b[0] = t[0]; if (t[1] < b[1]) b[1] = t[1]; if (t[0] > b[2]) b[2] = t[0]; if (t[1] > b[3]) b[3] = t[1]; } return { r, b }; });
      if (lrOther.some(l => x >= l.b[0] && x <= l.b[2] && z >= l.b[1] && z <= l.b[3] && Geom.pip(l.r, x, z))) { q.h = rdLow(x, z); return q; }
      if (csDry(x, z)) { q.h = csY(x, z); return q; }
      const d = rdOver(x, z, 0.02); q.h = d < Infinity ? d + 0.03 * M3D.hx() : 0; q.w = 1; return q;   // (over gives a deck's underside: its top is a deck's thickness higher, js/map3d/roads.js DT)
    }
    // is a point (x, z on the map, y high) behind real ground, seen from camera c? The line from the eye to a point `up` above it, walked over the ground of
    // each place it passes over, below that place's highest point (as behind() above, asked at once), and only inside the place's outline (as pick():
    // a place's lattice covers its whole box, and beyond its outline holds ground that is not drawn), so a block's wall counts and a neighbour's box does not
    function lrHidden(c, x, y, z, up) {
      if (!RL) return false; const ex = x - c.px, ey = y * c.vex + up - c.py, ez = z - c.pz, bx0 = Math.min(c.px, x), bx1 = Math.max(c.px, x), bz0 = Math.min(c.pz, z), bz1 = Math.max(c.pz, z);
      for (let j = 0; j < HOODS.length; j++) {
        const b = BB[j]; if (b[2] < bx0 || b[0] > bx1 || b[3] < bz0 || b[1] > bz1 || !RL.has(j)) continue;
        let ta = 0, tb = 1 - 1e-4; const top = HT[j] * c.vex; if (ey < 0) ta = Math.max(ta, (top - c.py) / ey); else if (c.py > top) continue;
        for (const [o2, d, lo, hi] of [[c.px, ex, b[0], b[2]], [c.pz, ez, b[1], b[3]]]) { if (Math.abs(d) < 1e-9) { if (o2 < lo || o2 > hi) ta = 2; continue; } const u = (lo - o2) / d, w = (hi - o2) / d; ta = Math.max(ta, Math.min(u, w)); tb = Math.min(tb, Math.max(u, w)); }
        if (!(ta < tb)) continue;
        const us = []; let ins = inPolys(PPD[j], c.px + ex * ta, c.pz + ez * ta);
        for (const poly of PPD[j]) for (const ring of poly) for (let p = 0, q = ring.length - 1; p < ring.length; q = p++) { const px = ring[q][0], pz = ring[q][1], fx = ring[p][0] - px, fz = ring[p][1] - pz, den = ex * fz - ez * fx; if (Math.abs(den) < 1e-12) continue; const u = ((px - c.px) * fz - (pz - c.pz) * fx) / den, w = ((px - c.px) * ez - (pz - c.pz) * ex) / den; if (u > ta && u < tb && w >= 0 && w < 1) us.push(u); }
        us.sort((p, q) => p - q); us.push(tb); let u0 = ta;
        for (const u of us) { if (ins && u > u0 && RL.ray(j, c.px, c.py, c.pz, ex, ey, ez, u0, u, 0, c.vex) >= 0) return true; ins = !ins; u0 = u; }
      }
      return false;
    }
    // the made-up houses and the trees on the squares a road now runs through (or no longer does): made again, as the coast does it (csAgain); the real buildings are left
    function lrAgain(T) {
      try {
        if (fab.gen) { for (const [k, ch] of [...fab.chunks]) if (T.touches(ch.ix * CS, ch.iz * CS, (ch.ix + 1) * CS, (ch.iz + 1) * CS)) { (fab.keep || (fab.keep = new Map())).set(k, ch.g); fabDrop(k, ch); } fab.key = ''; fab.fresh = {}; }
        if (pk && pk.P && pk.P.CS) { const S = pk.P.CS; for (const k of [...pk.chunks.keys()]) { const ix = Math.round(k / 65536), iz = k - ix * 65536; if (T.touches(ix * S, iz * S, (ix + 1) * S, (iz + 1) * S)) { pk.chunks.delete(k); (pk.keep || (pk.keep = new Set())).add(k); } } pk.key = ''; }
        stRows(T);
      } catch (e) { console.warn('3D map: ' + (e && e.stack || e)); }
      shadowDirty = true; needs = true; kick();
    }
    try { if (M3D.logRoads && M3D.logRoads.make) LRo = M3D.logRoads.make({ THREE, parent: landG, o, placeU: fabU, ground: lrGround, h: hAt, drape: (i, segs) => RL && RL.has(i) ? RL.drape(i, segs) : null, unit: land.UNIT_M, decks: () => bridges ? bridges.list : null, deckRev: () => (!bridges ? 0 : bridges.off ? 2 : 1) + (cs && cs.shown ? 4 : 0), lift: lrLift, liftSum: () => { let v = 0; for (let i = 0; i < liftV.length; i++) v += liftV[i]; return v; }, hidden: lrHidden,
      colors: () => ({ road: P.road, name: dark ? P.road : mixHex(P.road, '#000000', .2), paper: P.paper, ink: P.ink, accent: P.accent, halo: P.labelHalo, dark }), quiz: () => !!quiz, still: () => ready && !held && !moving && !ptrs.size && !fly, quality: () => Q.level, kick: () => { needs = true; kick(); }, again: lrAgain, fail: lrFail, keep: GLO ? m => { const on = GLO.U.z > 0; if (on !== (m.blending === THREE.CustomBlending)) GLO.over(m, on); } : null,
      measure, printTex, makePrint, prSide, prR, tiltOf, PR_EDGE, PR_HOT, old: PR_OLD, RM }); } catch (e) { lrFail(e); }
    // A press on one of the open road's prints holds the map still; past 4 px (a mouse) or 8 px (a finger) it drags the pin, if the app says so
    // (o.onPinDrag(pid, 'start') not false): 'move' on every move, then 'end' on release, or 'cancel' on a pointer cancel, Escape or a second finger.
    // x, y: the map point under the pointer less where on the print it was picked up (the pin's own point moves with the finger). A press that never
    // passes the threshold is a tap. After any end that finger is spent: no pan, no tap (js/map.js, the same)
    function lrEnd(phase, cx, cy) {
      const pd = lrPtr; if (!pd || !pd.on) { lrPtr = null; return; } lrPtr = { id: pd.id, spent: true };
      let x = null, y = null; if (cx != null) { const r = stage.getBoundingClientRect(), p = lrPick(pd, cx - r.left, cy - r.top); x = p.x; y = p.y; }
      try { o.onPinDrag(pd.pid, phase, x, y); } catch (err) { console.error(err); }
      lrTry(L => L.drag(null)); stage.classList.remove('dragging'); needs = true; kick();
    }
    function lrDown(e, sx, sy, orbit) {
      if (ptrs.size === 1 && !quiz && !orbit && o.onPinDrag && LRo) { const pe = lrTry(L => L.pinAt(sx, sy), null); lrPtr = pe ? { pid: pe.pid, id: e.pointerId, x0: e.clientX, y0: e.clientY, gx: sx - pe.sx, gy: sy - pe.sy, on: false, touch: e.pointerType !== 'mouse', h: pe.deck ? pe.h : null } : null; }   // (h: a pin on a bridge's deck, its height: the drag is measured up there, not on the ground the pointer finds behind it)
      else if (lrPtr) { if (lrPtr.on) lrEnd('cancel'); lrPtr = null; }   // a second finger: the two-finger gesture, never a drag
    }
    // where a dragged pin's point is on the map: the ground under it; on a bridge the open road rides, the point of the roadway there (found in a step or two: the height at the
    // point the ray meets, then the ray again at that height)
    const lrPick = (pd, sx, sy) => { const c = camNow(), x = sx - pd.gx, y = sy - pd.gy; let p = pick(c, x, y), h = pd.h;
      for (let k = 0; k < 3; k++) { if (k || h == null) h = lrTry(L => L.deckTop(p.x, p.y), null); if (h == null) return k ? pick(c, x, y) : p; const q = planeAt(c, x, underSky(c, y), h * c.vex); p = { x: q[0], y: q[1] }; }
      return p; };
    function lrMove(e, r) { // true: the move was the pin's (or a spent finger's), the map holds still
      const pd = lrPtr, sx = e.clientX - r.left, sy = e.clientY - r.top; if (pd.spent) return true;
      if (!pd.on) {
        if (Math.hypot(e.clientX - pd.x0, e.clientY - pd.y0) <= (pd.touch ? 8 : 4)) return true;   // not a drag yet
        const p = lrPick(pd, sx, sy); let ok = false; try { ok = o.onPinDrag(pd.pid, 'start', p.x, p.y) !== false; } catch (err) { console.error(err); }
        if (!ok) { lrPtr = null; if (drag) { drag.grab = null; if (drag.pan) { drag.pan.x = e.clientX; drag.pan.y = e.clientY; } } return false; }   // refused (the log cannot be written): the finger pans as anywhere else, from where it is
        pd.on = true; if (drag) drag.moved = 99; stage.classList.add('dragging'); lrTry(L => L.drag(pd.pid)); if (o.onHover) o.onHover(null);
      }
      const p = lrPick(pd, sx, sy); try { o.onPinDrag(pd.pid, 'move', p.x, p.y); } catch (err) { console.error(err); } needs = true; kick(); return true;
    }
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && lrPtr && lrPtr.on) { e.stopPropagation(); e.preventDefault(); lrEnd('cancel'); } }, { capture: true, signal: sig }); // before the app's Escape (which would close the road)

    // ---- the governor: when frames run long while the map moves, something is given up, in this order: what moves (1), the
    // shadows of the fabric and of the real buildings (2: from there down the small things on their roofs and at the street are gone (rbNear), and the frame's last stage, js/map3d/post.js, is off too; see postDrop), every shadow (3), half the fabric and the lower half of the real
    // buildings in each chunk (4), three quarters of both and a coarser picture (5), a coarser one still (6); when they run well
    // for a while, one step back, and not again to a step that failed twice ----
    const gov = { ts: [], good: 0, at: 0, skip: 0, fresh: false, fails: [], was: false, min: Infinity, idle: 0, probeAt: 0, probing: false, try: null, cap: 0 };
    function setQuality(n) {
      n = clamp(n, 0, 6); if (n === Q.level) return; qSet(n);
      key.castShadow = Q.shadows; setPR(prOf()); shadowDirty = true; needs = true; gov.ts.length = 0; gov.good = 0; gov.skip = 10; gov.at = now();
      if (SW.q < 0 && !PH) try { sessionStorage.setItem('sbs-map3d-q2', String(n)); } catch (e) {}
    }
    function qSet(n) { Q.level = n; lvQ.value = n; Q.life = n < 1; Q.fabShadow = n < 2; Q.near = n < 2; Q.post = n < 2; if (!Q.post && POST) POST.free(); Q.shadows = n < 3 && SW.shadows; Q.fab = n < 4 ? 1 : n < 5 ? 0.5 : 0.25; Q.cap = n < 5 ? [2, 3] : n < 6 ? [1.5, 2] : [1, 1.5]; Object.assign(Q, TQ); }
    // gap: the time since the frame before (draw's own clock, not reset by input), when both were frames of a moving map; judged by
    // the middle one of every 24, against the shortest gap seen: a screen held to 30 frames a second (Low Power Mode) is not a slow
    // device. A step up stays fresh until its first judgement: a slow one counts it as failed. On a touch screen a gap is judged only when the
    // frame before asked for this one itself (asked: in motion by its own animation, or a finger that moved since the frame before that): a frame
    // started by a touch after the finger paused is not a slow frame
    // the screen's own pace: six empty animation frames with the map at rest and nothing drawn (the ambient motion waits; a frame that draws
    // the scene meanwhile voids the probe), the lower middle of their gaps. A phone in Low Power Mode, or one the system has slowed, hands out
    // frames at 30 or 24 a second whatever is drawn: frames at that pace are on time, not a slow device (without this the governor stepped all
    // the way down to pixel ratio 1 on such a phone). Taken with no finger down (the system hands out more frames under a finger: the pace
    // without one is the slower), again at rest every 15 s. PH: the pumps wait for it (pumpTurn, restTurn, idleTurn: a tenth of a second), and a gap in which something else was made is left out, or the
    // work would read as a slow screen and the sharp picture at rest be refused (sharpCan); 30 frames without six such gaps: another time
    function probe() { if (gov.probing || dead || ptrs.size || now() - gov.probeAt < (gov.idle ? 15000 : 2000)) return; gov.probing = true; gov.dirty = false; const g = []; let last = 0, n = 0, k = 0;
      const end = ok => { gov.probing = false; gov.probeAt = now(); if (ok) { g.sort((x, y) => x - y); gov.idle = g[2]; if (SP.off && SP.fails < 2 && gov.idle > SHARP_PACE) SP.off = false; if (SHARP && prOf() !== pr) kick(); if (gov.cap && gov.idle < gov.cap * 0.7) gov.cap = 0; if (gov.try && gov.try.m0 <= gov.idle * 1.3) { const t = gov.try; gov.try = null; gov.fresh = false; setQuality(t.from); kick(); } } }; // (a step down on trial when the map came to rest: the screen's pace explains the frames, so it is taken back at once)
      const tick = t => { if (dead) return; if (ptrs.size || gov.dirty) return end(false); if (last && !(PH && n !== wk.n)) g.push(t - last); n = wk.n; last = t; if (PH && ++k > 30) return end(false); if (g.length < 6) return requestAnimationFrame(tick); end(true); }; requestAnimationFrame(tick); }
    // the frame's last stage (js/map3d/post.js) is the first thing given up (after a phone's sharp frames, SP below), alone and before any step: at the first slow judgement at level 0 or 1 it
    // goes and the level stays; ten good seconds at level 0 bring it back once, and a second slow judgement with it leaves it off for the session.
    // Only a stage that is drawing can be given up (live: one the device refused, or with every dial at 0, costs nothing, and the step is taken
    // instead); giving it up is no failure of the level (fail comes after it), and the screen's pace is asked again soon, as after a step. Its
    // pictures are given back to the GPU when it is off for the session, and from level 2 on (qSet), where it does not draw
    function postDrop() { if (!POST || !POST.live() || Q.postOff || !Q.post) return false; Q.postOff = true; gov.postFails = (gov.postFails || 0) + 1; if (gov.postFails >= 2) POST.free(); needs = true; gov.ts.length = 0; gov.good = 0; gov.skip = 10; gov.at = now(); gov.probeAt = 0; return true; }
    // PH: it judges what a frame costs to DRAW, and nothing else. A gap in which something was made (wk), or that follows one in which something was, says nothing of that: it is left out, neither slow nor
    // fast, for fewer triangles and pixels do not make a building sooner. While something is being made in every frame it judges nothing and changes nothing
    function govern(gap, mv, asked) {
      const made = PH && (wk.now || wk.was); wk.was = wk.now; wk.now = false; if (PH && mv && gov.was && gap <= 100) { if (made) gov.outN = (gov.outN || 0) + 1; else gov.inN = (gov.inN || 0) + 1; }   // (for the readout: how many frames of a moving map it could judge, and how many it left out for what was made)
      const was = gov.was; gov.was = mv; if (!mv || !was || made || gap > 100 || SW.q >= 0 || (coarse && !asked) || !gov.idle) return; if (gap > 4) gov.min = Math.min(gov.min, gap); if (gov.skip > 0) { gov.skip--; return; } // over 100 ms: a finger at rest, not a frame; no judging before the screen's own pace is known (probe)
      const ref = Math.max(Math.min(gov.min, 34), Math.min(gov.idle, 50), gov.cap) * 1.3, down = (m, k) => { if (sharpDrop() || postDrop()) return; fail(); if (!gov.try) { gov.try = { from: Q.level, m0: m, n: 0 }; gov.probeAt = 0; } setQuality(Q.level + (Q.level === 0 ? Math.max(k, 2) : k)); }, fail = () => { if (gov.fresh) gov.fails[Q.level] = (gov.fails[Q.level] || 0) + 1; gov.fresh = false; }; // (no screen runs slower than 30 a second: frames longer than that are slow)
      gov.ts.push(gap); if (gov.ts.length === 8 && Math.min.apply(null, gov.ts) > Math.max(40, ref)) { const m8 = gov.ts.slice().sort((a, b) => a - b)[4]; gov.ts.length = 0; gov.last = 41; return down(m8, 2); } // eight very long frames in a row: two steps at once
      if (gov.ts.length < 24) return; const m = gov.ts.slice().sort((a, b) => a - b)[12]; gov.ts.length = 0; gov.last = +m.toFixed(1);
      if (gov.cap && m < gov.cap * 0.7) gov.cap = 0;                                    // the screen is faster again: the usual judging
      // a step down is on trial: it stays only if it shortened the frames. Two steps with nothing gained, and the pace is the screen's, not ours (a phone
      // slowed in the middle of a gesture, before a probe could be taken): back to the level before, and frames at that pace are on time from now on
      if (gov.try) { const t = gov.try; if (m < t.m0 * 0.85) gov.try = null; else if (++t.n >= 2 || Q.level >= 4) { gov.try = null; gov.cap = t.m0 * 1.3; gov.fresh = false; return setQuality(t.from); } else return setQuality(Q.level + 1); }
      if (m > 21 && m > ref) down(m, 1);
      else if (m < Math.max(18, ref * 0.85) && Q.level > 0) { gov.fresh = false; gov.good += 24; if (gov.good >= 240 && now() - gov.at > 8000 && (gov.fails[Q.level - 1] || 0) < 2) { setQuality(Q.level - 1); gov.fresh = true; } }
      else if (m < Math.max(18, ref * 0.85) && Q.postOff && Q.level === 0 && gov.postFails < 2) { gov.good += 24; if (gov.good >= 240 && now() - gov.at > 10000) { Q.postOff = false; gov.fresh = false; needs = true; gov.ts.length = 0; gov.good = 0; gov.skip = 10; gov.at = now(); } }
      else gov.good = 0;
    }

    // the next frame of ambient motion: a thirtieth of a second after the last frame drawn, whatever drew it
    function ambArm(ms) { ambTimer = setTimeout(() => { ambTimer = 0; if (!ambOn() || dead) return; if (gov.probing) return ambArm(40); const left = AMB_GAP - 5 - (now() - (stat.drawn || 0)); if (left > 3) return ambArm(left); if (SP.f) sharpTold(); ambTick = true; kick(); }, Math.max(0, ms)); }

    // the speed test's log (onDraw set, js/map3d/bench.js): at each frame drawn at a screen refresh, the time since the one before and what was
    // done in it, which is the draw before this one (its parts, with any drawn in a task of their own since: resize, a model added) and what
    // happened meanwhile (EVa, and the shadow redraws, the pixel ratio and the quality level against the frame before; direct: draws folded in); asked: as govern
    // on a touch screen, always on a fine pointer (a mouse drag's frames are drawn by its events, and counted)
    let rafOwn = 0, fAcc = null, fSnap = null;
    function frameRec(gap, direct) {
      if (!EVa) EVa = {}; if (direct) return null; const a = fAcc, e = EVa, s = fSnap; EVa = {}; fAcc = null; fSnap = { sd: stat.shadowDraws, pr, q: Q.level };
      if (!a || !s) return null; if (stat.shadowDraws !== s.sd) e.shadow = stat.shadowDraws - s.sd; if (pr !== s.pr) e.pr = [s.pr, pr]; if (Q.level !== s.q) e.quality = [s.q, Q.level]; if (!e.shadow && a.sh && Math.round(a.t0 - a.sh) < 50) e.shadowBefore = Math.round(a.t0 - a.sh); // (the shadows drawn in an earlier frame, this long before this one's draw began)
      return { gap, mode: a.mode, asked: a.asked, ms: { prep: a.ms[0], scene: a.ms[1], render: a.ms[2], over: a.ms[3], pump: a.ms[4] }, ev: e };
    }

    // ---- the frame loop: drawn on demand ----
    function kick() { if (!raf && !hid()) { lastT = now(); raf = requestAnimationFrame(frame); } }   // (a hidden page: no frame asked for, whatever the pumps make meanwhile; shown again, the listener at the end asks)
    function prOf() { const f = T.pr || SW.pr; return f ? Math.min(dpr, clamp(f, 1, 3)) : Math.min(dpr, coarse && !SW.capOld ? (Q.level >= 6 ? 1.5 : sharpCan() ? 3 : 2) : Q.cap[moving ? 0 : 1]); } // the pixel ratio for the frame: the speed test's when it set one, else the governor's cap (lighter while the map moves; on a touch screen the lighter one always, so a touch resizes no canvas; three where its sharp frames are on: SP)
    // ---- sharp at rest on a phone (SHARP; ?m3d-sharp=off: ratio 2 always, as before) ----
    // The canvas and the names' keep the screen's full size (up to 3) all the while, so a finger down or up resizes nothing. What changes is the scene's own
    // picture in the last stage (js/map3d/post.js): at ratio 2, enlarged onto the canvas, while the map moves or anything in the scene animates (a frame costs
    // what it did and one copy); at the canvas's own size once all has rested SHARP_MS, the ambient motion's frames too, until the map moves again.
    // Only where the phone has room for it (sharpCan): the governor at level 0, the last stage on, the screen's pace known and not a slowed one
    // (Low Power Mode). The first thing given up when frames run long, before the stage (sharpDrop), or when a sharp frame of
    // the ambient motion is not done when the next is due (sharpTold); it comes back once, at rest, 20 s later (sooner where a probe finds the screen itself
    // slowed: then as soon as the screen's pace is back), and given up a second time, for whatever reason, it is off until the page is loaded again. The canvas
    // grows only at rest
    const SHARP_MS = 150, SHARP_PACE = 21, SP = { on: false, off: false, fails: 0, at: 0, tm: 0, anim: false, lost: false, f: null, late: 0, wn: 0 };
    const sharpCan = () => SHARP && !SP.off && !SP.lost && !!POST && POST.live() && POST.sharpOk() && Q.level === 0 && Q.post !== false && !Q.postOff && !(gov.idle > SHARP_PACE || gov.cap > SHARP_PACE) && (pr > 2 || !moving);
    const bigC = () => SHARP && pr > 2 && !T.pr, prS = () => bigC() && !SP.on ? 2 : pr;   // the canvas is larger than a light frame; the pixel ratio the scene is drawn at
    function sharpDrop() { if (!bigC() || SP.off) return false; SP.off = true; SP.on = false; SP.fails++; SP.at = now(); SP.late = 0; POST.freeSharp(); needs = true; gov.ts.length = 0; gov.good = 0; gov.skip = 10; gov.at = now(); gov.probeAt = 0; return true; }
    function sharpArm() { if (SP.tm || SP.on || !bigC() || !sharpCan()) return; SP.tm = setTimeout(() => { SP.tm = 0; if (dead || hid() || SP.on || moving || ptrs.size || fly) return; if (!gov.idle) probe();
      if (raf || gov.probing || !gov.idle || now() - stat.busyAt < SHARP_MS) return sharpArm(); if (!bigC() || !sharpCan()) return; SP.on = true; if (EVa) EVa.sharp = 'on'; needs = true; kick(); }, Math.max(20, SHARP_MS - (now() - stat.busyAt))); }
    // each frame, before the scene is updated: the canvas's size as the rules above have it, and the sharp frames over from the first one with a finger down or anything moving
    function sharpStep(anim) {
      if (SP.off && SP.fails < 2 && !moving && now() - SP.at > 20000) SP.off = false;
      const p = prOf(); if (p !== pr) setPR(p); if (SP.on && (moving || anim || SP.anim || !bigC() || !sharpCan())) { SP.on = false; if (EVa) EVa.sharp = 'off'; }
    }
    // is a sharp frame of the ambient motion too much for the phone? A fence laid after it, looked at when the next one is due (ambArm): the GPU not done with it
    // by then, eight times more often than done, and the sharp frames are given up (PH: not asked where something was made meanwhile, wk)
    function sharpAsk() { const gl = renderer.getContext(); try { if (SP.f) gl.deleteSync(SP.f); SP.f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); SP.wn = wk.n; gl.flush(); } catch (e) { SP.f = null; } }
    function sharpTold() { const gl = renderer.getContext(), f = SP.f; SP.f = null; let late = false; try { late = gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.UNSIGNALED; gl.deleteSync(f); } catch (e) {} if (!SP.on || (PH && SP.wn !== wk.n)) return; SP.late = Math.max(0, SP.late + (late ? 1 : -1)); if (SP.late >= 8) sharpDrop(); }
    function setPR(p) { if (p === pr) return; pr = p; renderer.setPixelRatio(pr); renderer.setSize(W, H, false); lbl.width = Math.round(W * pr); lbl.height = Math.round(H * pr); needs = true; }
    // until a frame has drawn, an error in one is a 3D map that cannot run here: the flat map instead (giveUp); after that, as any error
    function frame(t, direct) { if (dead || (held && !direct) || (LG && LG.S.gone)) { raf = 0; return; } if (stat.firstFrame) return draw(t, direct); try { draw(t, direct); } catch (e) { giveUp(e); } } // direct: drawn in this task (resize, warm-up), not at a screen refresh
    function draw(t, direct) {
      const asked = !direct && !!raf && raf === rafOwn, sawMv = ptrMv, m0 = mode, tm = onDraw ? [now()] : null, rec = tm ? frameRec(t - govT, direct) : null; ptrMv = false; if (direct) worked(); if (tm) tm.sh = stat.shadowAt; // asked: this frame was asked for by the one before (as govern); tm, rec: the speed test's log (frameRec)
      raf = 0; rain.t = t; const gap = t - lastT, dt = Math.min(50, gap || 16), fgap = direct ? Infinity : t - govT; lastT = t; if (!direct) govT = t; let busy = false; // fgap: the time between two screen refreshes that drew, for the governor (kick resets lastT on every touch)
      if (g2 && g2.dirty && ptrs.size >= 2) twoFingers();
      if (tight) { const g = tight; limit(cur); if (mode === 'drag' || mode === 'still') Object.assign(goal, cur); if (now() - g.t >= 500) tight = null; busy = true; }
      if (mode === 'fly' && fly) { stepFly(t); busy = true; }
      else if (mode === 'smooth') { const a = 1 - Math.exp(-dt / (softT ? ZOOM_MS / lerp(0.12, 1, smooth(t - softT, 0, ZOOM_SOFT)) : 90)); let d = 0;
        const w1 = cur.w * Math.exp(Math.log(goal.w / cur.w) * a), ac = NAV && Math.abs(goal.w - cur.w) > 1e-6 * cur.w ? (w1 - cur.w) / (goal.w - cur.w) : a; // the centre goes with the width itself, so what is under the finger stays there all the way, not only at the end
        if (cur.hp != null || goal.hp != null) { const g = phOf(goal.w, goal.off, goal.hk, goal.hp); if (cur.hp == null) cur.hp = phOf(cur.w, cur.off, cur.hk); if (goal.hp != null && Math.abs(cur.hp - goal.hp) < 1e-6) cur.hp = goal.hp; else { d += Math.abs(g - cur.hp); cur.hp += (g - cur.hp) * a; } }   // (the hand's own angle already: nothing left to ease, though wide out or over a hill it is drawn less low than it is kept)
        for (const p of ['cx', 'cz']) { const dd = goal[p] - cur[p]; d += Math.abs(dd) / cur.w; cur[p] += dd * ac; } for (const p of ['th', 'off', 'hk']) { const dd = goal[p] - cur[p]; d += Math.abs(dd); cur[p] += dd * a; } cur.hs = goal.hs; const lw = Math.log(goal.w / cur.w); d += Math.abs(lw); cur.w *= Math.exp(lw * a); if (d < 0.0005) { Object.assign(cur, goal); mode = 'still'; } else busy = true; }
      else if (mode === 'inertia') {
        if (!RM.matches) {
          const p = Math.max(glide.p, easeOut(clamp((t - glide.t) / GLIDE_MS, 0, 1))), d = p - glide.p;
          if (glide.g) hold(cur, glide.g, glide.x + glide.dx * p, glide.y + glide.dy * p); else { cur.cx += glide.x * d; cur.cz += glide.z * d; } const lw = cur.w; limit(cur); if (glide.g && lw !== cur.w) glide.g = widened(cur, glide.g, glide.x + glide.dx * p, glide.y + glide.dy * p); Object.assign(goal, cur);
          glide.p = p; busy = true;
        }
        if (!busy || glide.p >= 1) { mode = 'still'; glide = null; }
      }
      if (colAnim) { const a = 1 - Math.exp(-dt / 140); let left = false; for (let i = 0; i < HOODS.length; i++) { const c = colNow[i], g = colTo[i]; for (let j = 0; j < 3; j++) { const d = g[j] - c[j]; if (Math.abs(d) > 1) { c[j] += d * a; left = true; } else c[j] = g[j]; } } colAnim = left; busy = busy || left; paintAll = true; }
      { const t = pkLens ? 0 : 1; if (nLens !== t) { nLens += (t - nLens) * (1 - Math.exp(-dt / 140)); if (Math.abs(t - nLens) < 0.01) nLens = t; if (dark) busy = true; } }   // (the night's middle distances leave and come back with a lens, at the pace its colours change)
      if (busy) needs = true; sync();
      const turned = Math.abs(cur.th) > 0.02 || Math.abs(cur.off) > 0.02 || (cur.hs && cur.hk > 0.02) || cur.hp != null; if (north.hidden === turned) { north.hidden = !turned; } if (turned) north.firstChild.style.transform = `rotate(${-cur.th * 180 / Math.PI}deg)`;
      if (!ready) { if (busy) raf = requestAnimationFrame(frame); if (busy && o.onMove) o.onMove(); return; }
      const t0 = now(); C = camOf(cur); const vx = C.vex; C.vex = vex; // names and hits use the stretch the scene was last drawn with
      // ambient motion has its own seconds, which stand still when it stops; the light theme's sun is looked up again every few minutes
      if (dark && M3D.far && M3D.far.N && LK.bay !== (area.id !== 'vegas')) { refreshPalette(); applyLook(); }   // (to Las Vegas or back by night: the light of its own night)
      const amb = ambOn(), tick = ambTick; ambTick = false; if (amb) { if (ambLast) ambT += Math.min(0.1, (t - ambLast) / 1000); ambLast = t; } else ambLast = 0;
      if (!busy && !ptrs.size && (skyS ? skyDirty || skyS.area !== area.id || t - sunAt > 240000 : !dark && t - sunAt > 240000)) { sunAt = t; skyDirty = false; const k0 = sunKey + '/' + skyKey; refreshPalette(); if (sunKey + '/' + skyKey !== k0) applyLook(); } // (Sky: in the dark too, and at once when the sky's state changed or the map went to another area)
      if (tm && paintAll && tiles) EVa.paint = 1; let anim = prepare(dt), why = (busy ? 1 : 0) | (anim ? 2 : 0) | (needs ? 4 : 0); if (stepLifts(t)) { anim = true; needs = true; why |= 8; if (EVa) EVa.lift = 1; }
      const mv = busy || ptrs.size > 0; govern(fgap, mv, asked); if (mv !== moving) { moving = mv; setPR(prOf()); if (!mv && (sh.loose || shadowDirty || upQ.length || (SW.hold && T.shadowHold !== false))) needs = true; if (!mv && !SW.pumpOld) pumpsGo(); } // a lighter frame while the map moves, the full one when it rests
      if (SHARP) sharpStep(anim);
      const nB = addQ.length ? addOne() : 0; if (upQ.length && !moving) needs = true; if (pk && pk.dirty && pk.ready && !pk.warming && moving && (!CAP || nB + PK_CAP * 32 <= 512000)) { pkFill(); needs = true; }   // (while the map moves the trees' buffer, PK_CAP trees of 32 bytes, is sent again only within the frame's cap on new bytes) // one newly made mesh joins the scene this frame (CAP); a big buffer made hidden goes to the GPU (upOne)
      const only = tick && amb && !needs && !busy && !anim && !olAnim;      // a frame of ambient motion alone: the scene is drawn, the names stand as they are
      if (tm) tm[1] = tm[2] = tm[3] = now(); if (needs || (tick && amb)) { needs = false; if (gov.probing) gov.dirty = true; if (SP.anim = updateScene(t, vx, dt)) { anim = true; needs = true; why |= 16; } if (tm) tm[2] = now(); const up = upOne(), fr = fresh.length ? fresh.splice(0).map(offView) : null; draw3(); if (up) up(); if (fr) fr.forEach(backView); if (tm) tm[3] = now(); stat.frames++; stat.drawn = now(); if (only) stat.amb++; if (!stat.firstFrame) stat.firstFrame = now(); }
      if (!only) { olAnim = drawOverlay(t, dt); anim = olAnim || anim; if (tm) EVa.names = lblA.size; } if (tm) tm[4] = now(); lastDraw = now(); if (arDue()) arFrame(now() + (moving ? 3.5 : 7)); else if (lvDue()) lvTurn(now() + (moving ? 3.5 : 7)); if (byFrame() && !(PH && gov.probing && !moving && !ptrs.size)) { if (!arMine()) pumpTurn(); if (PH) { if (!direct && !moving && !ptrs.size && !fly && pumpWork()) restArm(); } else if (!direct && !moreT && stat.drawn < t0 && !moving && !needs && !ptrs.size && !fly && pumpWork()) moreT = setTimeout(moreTurn, 0); } if (tm) tm[5] = now(); stat.lastMs = now() - t0; stat.why = why | (olAnim ? 32 : 0) | (me ? 64 : 0) | (tick ? 128 : 0);
      if (firstFade && stat.firstFrame) { firstFade = false; if (glc.animate && !RM.matches) for (const el of [glc, lbl]) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-out', fill: 'backwards' }); } // motion: the first frame fades in from the stage's water, started in the task that drew it (so it never shows at full first); no fill after, so nothing stays faded
      if ((mv || anim) && !only) stat.busyAt = now(); // (restMs)
      if (PH && raf) lastT = t;   // (something in this frame asked for the next already, kick: no second chain below; and the next frame's step in time is counted from this frame, not from the middle of it, where kick set lastT)
      if (!hid() && (busy || anim || needs || addQ.some(a => !a.rest || !moving) || (upQ.length && !moving) || (byFrame() && pumpWork()) || lvDue() || arDue() || (coarse && ptrs.size && sawMv))) { if (!(PH && raf)) raf = requestAnimationFrame(frame); }   // (a finger at rest on the map: the pumps' turns go on while there is work; on a touch screen a finger that moved: the next frame, so the governor judges frames, not the finger's pauses)
      else { probe(); if (SHARP) { if (!SP.on) sharpArm(); else if (only) sharpAsk(); } if (me && !meTimer) meTimer = CUT ? setTimeout(mePulse, 50) : setTimeout(() => { meTimer = 0; if (!dead) kick(); }, 33); if (amb && !ambTimer) ambArm(AMB_GAP - 5); } // the location dot's pulse alone: a frame every 33 ms at most, and the ambient motion goes on
      if (stat.drawn < t0) rainRest(t); if (!raf) rainGo();   // (the scene not drawn in this frame: the rain falls on over the one before; no frame of the map's coming: by itself)
      rafOwn = raf; // (the frame the next one is asked for by)
      if (tm) { const ms = [1, 2, 3, 4, 5].map(k => tm[k] - tm[k - 1]); if (direct && fAcc) { fAcc.ms = fAcc.ms.map((v, k) => v + ms[k]); fAcc.asked = !!raf || !coarse; EVa.direct = (EVa.direct || 0) + 1; } else fAcc = { t0: tm[0], sh: tm.sh, mode: ptrs.size > 1 ? 'pinch' : ptrs.size ? 'drag' : busy && (m0 === 'fly' || m0 === 'smooth' || m0 === 'inertia') ? m0 : only ? 'ambient' : anim || busy ? 'anim' : 'still', asked: !!raf || !coarse, ms }; onDraw(t, mv || !!anim, only, rec); }
      if (busy && o.onMove) o.onMove();
    }

    // ---- hit testing: the same hits, in the same order, as the flat map ----
    function hitTest(sx, sy, touch) {
      const spots = drawnSpots;
      { const h = lrTry(L => L.hit(0, sx, sy), null); if (h) return h; }   // the open road's prints, above everything (js/map.js)
      { // a print, anywhere on it, before any dot: the topmost drawn, the hovered or open one first (js/map.js)
        const open = o.selectedSpot ? o.selectedSpot() : null; let top = null, topHot = false;
        for (const sp of spots) { const p = sp._p; if (!p || !sp._s || p.a < .3) continue; const hot = p.won && (sp.id === hoverSpot || sp.id === open), h = p.h * (hot ? PR_HOT : 1) + 1, dx = sx - p.x, dy = sy - p.y, c = Math.cos(p.tilt), s = Math.sin(p.tilt); if (Math.abs(dx * c + dy * s) <= h && Math.abs(dy * c - dx * s) <= h && (hot || !topHot)) { top = sp; topHot = hot; } } // drawn in list order, the hovered or open one last: the last match is on top
        if (top) return { type: 'spot', id: top.id, hood: top.hood };
      }
      if (touch) { let best = null, bd = 20; for (let q = spots.length - 1; q >= 0; q--) { const sp = spots[q]; if (!sp._s || sp.status === 'pending') continue; const d = Math.hypot(sp._s[0] - sx, sp._s[1] - sy); if (d < bd) { best = sp; bd = d; } } if (best) return { type: 'spot', id: best.id, hood: best.hood }; }
      else for (let q = spots.length - 1; q >= 0; q--) { const sp = spots[q]; if (sp._s && Math.hypot(sp._s[0] - sx, sp._s[1] - sy) < 11 && sp.status !== 'pending') return { type: 'spot', id: sp.id, hood: sp.hood }; }
      { const h = lrTry(L => L.hit(1, sx, sy, touch, camNow(), kNow(), W, H), null); if (h) return h; }   // a road drawn here and in sight, from k 6 (further out a tap belongs to the places)
      for (let j = LANDS.length - 1; j >= 0; j--) { const b = lmBox[j]; if (b && sx >= b[0] - 3 && sx <= b[2] + 3 && sy >= b[1] - 3 && sy <= b[3] + 3) return { type: 'landmark', landmark: LANDS[j], hood: LANDS[j].hood }; }
      const c = camNow(), p = pick(c, sx, sy), fogFar = hazeD(c) * lerp(LK.fog[1], 3.4, smooth(c.ph, 1.05, 1.45)); // as updateScene sets the haze
      if (p.i >= 0 && Math.hypot(p.x - c.px, p.y - c.pz) <= fogFar) { const px = hoodPx(p.i), sub = (px > 300 || p.i === sel) ? base.subIndexAt(p.i, p.x, p.y) : -1; return { type: 'hood', i: p.i, hood: HOODS[p.i].name, sub, x: p.x, y: p.y }; }
      return { type: 'water', x: p.x, y: p.y };
    }

    // ---- gestures: one finger pans, two pinch, turn and tilt; the wheel zooms; a right or ctrl drag turns and tilts ----
    const ptrs = new Map(); let drag = null, g2 = null, lastTap = null, downAt = 0, ptrMv = false; // ptrMv: a pointer on the map moved since the last frame
    // Keep the same pan scale throughout a low-angle gesture, even above the horizon.
    function panBasis(c, x, y) {
      return { x, y, rx: c.rx, rz: c.rz, v: lerp(1.75, 2.5, smooth(c.ph, PAN_TILT, PH_MAX)) };
    }
    function startDrag(x, y, r, orbit = false, pinched = false) {
      const c = !orbit && camOf(cur);
      const pan = !NAV && c && c.ph >= PAN_TILT ? panBasis(c, x, y) : null;
      // Capture the remaining finger here so its first move after a pinch counts.
      const grab = orbit || pan ? null : grabAt(cur,x-r.left,y-r.top);
      return { x, y, y0: y, t: now(), moved: orbit || pinched ? 99 : 0, pinched, orbit, pan, grab };
    }
    function panDrag(s, p, x, y) {
      const scale = s.w / W, dx = (x - p.x) * scale, dy = (y - p.y) * p.v * scale;
      s.cx -= p.rx * dx - p.rz * dy; s.cz -= p.rz * dx + p.rx * dy;
      p.x = x; p.y = y;
    }
    const two = () => { const [a, b] = [...ptrs.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) }; };
    // Two fingers, read once per frame: the browser reports each finger on its own, and one of a pair moved without the other looks
    // like a turn. A spread or a twist is a pinch (zoom about the middle, pan with it, and turn once the twist is clear); both
    // fingers side by side moving up or down together is a tilt.
    // NAV: read by what each finger did since both were down. The two going up or down together, about as far, is a tilt, whatever the
    // slant between them up to 60 degrees (one above the other they slide the map); one that sets off before the other is waited for; a
    // tilt that turns into a wide spread or twist goes on as a pinch. A pinch turns the map only once the twist stands out from the zoom
    const pair = () => { const q = two(); return Object.assign({ mode: null, turn: false, s0: q.s, a0: q.a, cx0: q.cx, cy0: q.cy, p0: [...ptrs.values()].slice(0, 2).map(p => [p.x, p.y]) }, q); };
    function pairMode(q, ds, da) {
      const [a, b] = [...ptrs.values()], m = [[a.x - g2.p0[0][0], a.y - g2.p0[0][1]], [b.x - g2.p0[1][0], b.y - g2.p0[1][1]]], x = (m[0][0] + m[1][0]) / 2, y = (m[0][1] + m[1][1]) / 2, apart = Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]) / 2, flat = Math.abs(Math.sin(g2.a0)) < 0.87;
      if (flat && Math.abs(y) > 10 && Math.abs(y) > 1.5 * Math.abs(x) && apart < 0.5 * Math.abs(y)) return 'tilt';
      const [l, f] = m.map(v => Math.hypot(v[0], v[1])).sort((u, v) => u - v), g = Math.hypot(m[0][0], m[0][1]) > Math.hypot(m[1][0], m[1][1]) ? m[0] : m[1];
      if (flat && Math.abs(g[0]) < 0.5 * Math.abs(g[1]) && (l < 6 ? f < 34 : f < 60 && m[0][1] * m[1][1] > 0)) return null;
      return ds > 0.07 || Math.abs(da) > 0.11 || Math.hypot(x, y) > 18 ? 'pinch' : null;
    }
    function twoFingers() {
      g2.dirty = false; const r = stage.getBoundingClientRect(), q = two(), ds = Math.abs(Math.log(q.s / g2.s0)); let da = q.a - g2.a0; da = Math.atan2(Math.sin(da), Math.cos(da)); const dx = q.cx - g2.cx0, dy = q.cy - g2.cy0;
      if (NAV) { if (!g2.mode) g2.mode = pairMode(q, ds, da); else if (g2.mode === 'tilt' && (ds > 0.3 || Math.abs(da) > 0.45)) { Object.assign(g2, { mode: 'pinch', s0: q.s, a0: q.a }); da = 0; } }
      else if (!g2.mode) { if (ds > 0.07 || Math.abs(da) > 0.11) g2.mode = 'pinch'; else if (Math.abs(dy) > 12 && Math.abs(dy) > 2 * Math.abs(dx) && Math.abs(Math.sin(q.a)) < 0.7) g2.mode = 'tilt'; else if (Math.hypot(dx, dy) > 18) g2.mode = 'pinch'; }
      if (g2.mode === 'tilt') setTilt(cur, -(q.cy - g2.cy) * 0.0065);
      else if (NAV && g2.mode === 'pinch') {
        const w = clamp(cur.w * g2.s / q.s, minW(), maxW()), sx = g2.cx - r.left, sy = g2.cy - r.top; if (w !== cur.w) zoomHold(cur, sx, sy, w);
        const g = grabAt(cur, sx, sy); // then the ground between the fingers goes with them, and turns about them
        if (!g2.turn && Math.abs(da) > 0.13 + 0.5 * Math.min(ds, 0.4)) g2.turn = true; else if (g2.turn) { const d = q.a - g2.a; cur.th += Math.atan2(Math.sin(d), Math.cos(d)); }
        hold(cur, g, q.cx - r.left, q.cy - r.top); limit(cur);
      }
      else if (g2.mode === 'pinch') {
        const w = clamp(cur.w * g2.s / q.s, minW(), maxW()), sx = g2.cx - r.left, sy = g2.cy - r.top;
        const c = camOf(cur);
        const nx = { ...cur }; leanBack(nx, w); nx.w = w;
        const low = c && (c.ph >= PAN_TILT || camOf(nx).ph >= PAN_TILT);
        const before = low ? null : grabAt(cur, sx, sy);
        if (low) zoomState(cur, sx, sy, w);
        else { cur.hk = nx.hk; cur.w = w; }
        if (!g2.turn && Math.abs(da) > 0.13) g2.turn = true; else if (g2.turn) { let d = q.a - g2.a; d = Math.atan2(Math.sin(d), Math.cos(d)); cur.th += d; }
        if (low) panDrag(cur, panBasis(c, g2.cx, g2.cy), q.cx, q.cy);
        else hold(cur, before, q.cx - r.left, q.cy - r.top);
        limit(cur);
      }
      if (g2.mode) { Object.assign(goal, cur); userMoved = true; mode = 'drag'; needs = true; }
      g2.cx = q.cx; g2.cy = q.cy; g2.s = q.s; g2.a = q.a;
    }
    // fingers kept in ptrs that are no longer on the screen (the browser does not always send their pointerup or pointercancel: a system
    // gesture, the app switched, a long press): forgotten, and with end the gesture ended as a release without a tap
    // dropTouches(k): the k oldest of them (all without k); what is left is taken up afresh: one finger a drag, two a pinch, none the gesture's end without a tap
    function dropTouches(k) {
      let n = 0; for (const [id, p] of ptrs) if (p.touch && (k == null || n < k)) { ptrs.delete(id); n++; } if (!n) return;
      g2 = null; drag = null; press = -1;
      if (ptrs.size === 1) { const [q] = [...ptrs.values()], r = stage.getBoundingClientRect(); drag = startDrag(q.x, q.y, r); vel = { x: 0, z: 0 }; }
      else if (ptrs.size === 2) { g2 = pair(); }
      else if (!ptrs.size) { stage.classList.remove('dragging'); if (mode === 'drag') mode = 'still'; needs = true; poke(); kick(); o.onGestureEnd && o.onGestureEnd(); }
      if (lrPtr && !ptrs.has(lrPtr.id)) { if (lrPtr.on) lrEnd('cancel'); lrPtr = null; }   // a pin's finger among them: its drag let go, not saved
    }
    stage.addEventListener('pointerdown', e => {
      if (e.target !== glc && e.target !== stage) return;
      const orbit = e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.ctrlKey));
      if (e.pointerType === 'mouse' && e.button !== 0 && !orbit) return;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      const r = stage.getBoundingClientRect(); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }); downAt = now();
      flyCut(); if (fly) tighten(); fly = glide = null; if (mode === 'fly' || mode === 'smooth') Object.assign(goal, cur); mode = 'drag'; vel = { x: 0, z: 0 };
      if (ptrs.size === 1) drag = startDrag(e.clientX, e.clientY, r, orbit);
      else if (ptrs.size === 2) { g2 = pair(); if (drag) drag.pinched = true; }
      lrDown(e, e.clientX - r.left, e.clientY - r.top, orbit);            // a press on one of the open road's prints (lrMove)
      if (quiz) { const h = ptrs.size === 1 && e.pointerType === 'touch' ? hitTest(e.clientX - r.left, e.clientY - r.top, false) : null; press = h && h.type === 'hood' && quiz.pick(h.i) ? h.i : -1; } // quiz: a finger down shows the place it would pick; the answer is taken on release
      poke(); kick(); o.onGestureStart && o.onGestureStart();
    }, { signal: sig });
    stage.addEventListener('pointermove', e => {
      const r = stage.getBoundingClientRect();
      if (ptrs.has(e.pointerId)) {
        const p = ptrs.get(e.pointerId), px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY; ptrMv = true; poke();
        if (lrPtr && lrPtr.id === e.pointerId && ptrs.size === 1 && lrMove(e, r)) return;   // a pin held or dragged: the map holds still
        if (ptrs.size >= 2 && g2) { press = -1; g2.dirty = true; kick(); // read once per frame (twoFingers), when both fingers have reported
        } else if (drag && ptrs.size === 1) {
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y, t = now(), dt = Math.max(1, t - drag.t);
          drag.moved += Math.abs(dx) + Math.abs(dy);
          if (drag.orbit) { cur.th -= (e.clientX - px) * 0.0055; if (NAV && !drag.tilts) drag.tilts = Math.abs(e.clientY - drag.y0) > 6; else setTilt(cur, -(e.clientY - py) * 0.0045); Object.assign(goal, cur); userMoved = true; stage.classList.add('dragging'); needs = true; kick(); }
          else if (drag.moved > 5) {
            press = -1; stage.classList.add('dragging');
            const x0 = cur.cx, z0 = cur.cz;
            if (drag.pan) panDrag(cur, drag.pan, e.clientX, e.clientY);
            else {
              if (!drag.grab) drag.grab = grabAt(cur, e.clientX - r.left, e.clientY - r.top); // the grab can also be cleared when a pin drag is declined
              hold(cur, drag.grab, e.clientX - r.left, e.clientY - r.top);
            }
            const lx = cur.cx, lz = cur.cz, lw = cur.w; limit(cur); if (drag.grab && lw !== cur.w) drag.grab = widened(cur, drag.grab, e.clientX - r.left, e.clientY - r.top); else if (NAV && (lx !== cur.cx || lz !== cur.cz)) drag.grab = grabAt(cur, e.clientX - r.left, e.clientY - r.top);   // (stopped at the map's edge: taken up afresh, so the way back starts at once)
            Object.assign(goal, cur); userMoved = true;
            if (p.touch && NAV) { const a = .35; vel.x = vel.x * (1 - a) + (dx / dt) * a; vel.z = vel.z * (1 - a) + (dy / dt) * a; }   // (the finger's own speed on screen: the glide carries on from it)
            else if (p.touch) { const a = .35; vel.x = vel.x * (1 - a) + ((cur.cx - x0) / dt) * a; vel.z = vel.z * (1 - a) + ((cur.cz - z0) / dt) * a; }
            if (o.onHover) o.onHover(null); needs = true; kick();
          }
          drag.x = e.clientX; drag.y = e.clientY; drag.t = t;
        }
        return;
      }
      if (e.pointerType !== 'touch') poke();
      if (e.pointerType !== 'touch' && o.onHover) { const h = hitTest(e.clientX - r.left, e.clientY - r.top); lrTry(L => L.hover(h.type === 'roadpin' ? h.pid : null)); o.onHover(h, e.clientX - r.left, e.clientY - r.top); }
    }, { signal: sig });
    const release = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId); poke();
      if (lrPtr && lrPtr.id === e.pointerId) { if (lrPtr.on) lrEnd(e.type === 'pointerup' ? 'end' : 'cancel', e.clientX, e.clientY); lrPtr = null; }   // a dragged pin set down (saved) or let go (not)
      const r = stage.getBoundingClientRect();
      if (ptrs.size === 1 && g2) { g2 = null; const [p] = [...ptrs.values()]; drag = startDrag(p.x, p.y, r, false, true); vel = { x: 0, z: 0 }; mode = 'still'; kick(); return; }
      if (ptrs.size === 0) {
        stage.classList.remove('dragging'); g2 = null;
        if (drag && drag.moved <= 5 && !drag.pinched && e.type === 'pointerup') {
          const sx = e.clientX - r.left, sy = e.clientY - r.top, t = now();
          mode = 'still'; // before the callbacks: a tap may start a fly or a zoom
          if (lastTap && !quiz && t - lastTap.t < 320 && Math.hypot(lastTap.x - sx, lastTap.y - sy) < 28) { const v = lastTap.v; clearTimeout(lastTap.tm); lastTap = null; if (v && v.area === area) Object.assign(goal, v.s); zoomAt(sx, sy, 1 / 1.9, true); }   // (NAV: from the view the first tap was made in: that tap may have set off for the place it opened)
          else { lastTap = { t, x: sx, y: sy, v: NAV ? { s: { ...cur }, area } : null }; const h = hitTest(sx, sy, e.pointerType === 'touch' && !quiz); if (o.onTap && !(quiz && e.pointerType === 'touch' && (h.type === 'hood' ? h.i : -1) !== press)) { if (NAV && !quiz) { const d0 = downAt; lastTap.tm = setTimeout(() => { if (!dead) o.onTap(h, sx, sy, d0); }, TAP_WAIT); } else o.onTap(h, sx, sy, downAt); } }
        } else if (drag && drag.moved > 5 && !drag.orbit) {
          const speed = Math.hypot(vel.x, vel.z) * (NAV && e.pointerType === 'touch' ? 1 : kNow()), t = now();
          mode = 'still';
          if (speed > 0.08 && t - drag.t < 80) {
            if (e.type === 'pointerup' && e.pointerType === 'touch' && !RM.matches) {
              const d = Math.min(GLIDE_MS / 4, GLIDE_PX / speed);
              glide = NAV ? { g: drag.grab, x: drag.x - r.left, y: drag.y - r.top, dx: vel.x * d, dy: vel.z * d, t, p: 0 } : { x: vel.x * d, z: vel.z * d, t, p: 0 }; mode = 'inertia';
            }
          }
        } else mode = 'still';
        drag = null; press = -1; needs = true; kick();
        o.onGestureEnd && o.onGestureEnd();
      }
    };
    stage.addEventListener('pointerup', release, { signal: sig }); stage.addEventListener('pointercancel', release, { signal: sig }); stage.addEventListener('lostpointercapture', e => release(e), { signal: sig });
    // the truth about the fingers is the browser's own list of touches: when a finger comes down (after its pointerdown) and more are kept here than
    // are on the screen, the oldest extra ones were never let go for us (they would turn a one-finger drag into a two-finger turn); when none is left
    // on the screen, none is kept (after the pointerup of that touch, if it comes, has been handled)
    const kept = () => { let n = 0; for (const q of ptrs.values()) if (q.touch) n++; return n; };
    window.addEventListener('touchstart', e => { const n = kept(); if (n > e.touches.length) dropTouches(n - e.touches.length); }, { signal: sig, passive: true, capture: true });
    for (const k of ['touchend', 'touchcancel']) window.addEventListener(k, e => { if (!e.touches.length) setTimeout(() => { if (kept()) dropTouches(); }, 0); }, { signal: sig, passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) dropTouches(); }, { signal: sig }); window.addEventListener('blur', () => dropTouches(), { signal: sig });
    stage.addEventListener('pointerleave', () => { if (!ptrs.size && o.onHover) o.onHover(null); if (!ptrs.size) lrTry(L => L.hover(null)); }, { signal: sig });
    stage.addEventListener('contextmenu', e => e.preventDefault(), { signal: sig });
    stage.addEventListener('wheel', e => {
      e.preventDefault(); poke(); const r = stage.getBoundingClientRect();
      let d = e.deltaY; if (e.deltaMode === 1) d *= 16; else if (e.deltaMode === 2) d *= 120; d = clamp(d, -160, 160);
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(d * (e.ctrlKey ? 0.01 : 0.0028)));
    }, { passive: false, signal: sig });
    north.addEventListener('click', () => { poke(); const to = Object.assign({}, goal, { th: 0, off: 0, hp: null }, goal.hs || goal.hp != null ? { hk: 0, hs: false } : null); let th = cur.th % (Math.PI * 2); if (th > Math.PI) th -= Math.PI * 2; if (th < -Math.PI) th += Math.PI * 2; cur.th = th; startFly(viewOf(to), 600); });
    // out of sight: the ambient motion stops at once; back in sight within its time, it picks up where it stood
    document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(ambTimer); ambTimer = 0; clearTimeout(skyTm); skyTm = 0; } else { if (ambOn()) ambTick = true; if (skyS) skyDirty = true; kick(); } rainGo(); }, { signal: sig }); // (the Sky appearance: its look again on coming back, the rain's loop stopped while hidden)
    if (window.Sky && o.sky) Sky.listen(() => { if (!dead && skyS) { skyDirty = true; kick(); } });   // (a weather answer that changes the sky: the look again at the next frame at rest)
    const holdNow = () => { const on = held0 || !!(LG && LG.S.gone); if (on === held || dead) return; held = on; if (on) { if (raf) { cancelAnimationFrame(raf); raf = 0; } clearTimeout(ambTimer); ambTimer = 0; clearTimeout(skyTm); skyTm = 0; } else { if (ambOn()) ambTick = true; if (skyS) skyDirty = true; needs = true; kick(); } rainGo(); };   // (held: see hid())
    // what was let go cannot be had back: the page loads itself again, at the place it was (the address and the history's state keep the city, the place and the section; the camera is where the app puts it for those), once: a second time within two minutes, or where
    // that cannot be noted, it is the flat map (giveUp)
    function regainFail() { let again = true; try { const K = 'sbs-m3d-again', t = Date.now(); again = t - (+sessionStorage.getItem(K) || 0) < 120000; sessionStorage.setItem(K, String(t)); } catch (e) {} if (again) return giveUp(new Error('the graphics memory was lost, and what the page had let go did not come back')); console.warn('3D map: the graphics memory was lost, and what the page had let go did not come back: the page is loaded again'); try { location.reload(); } catch (e) {} }
    glc.addEventListener('webglcontextlost', e => { e.preventDefault(); stat.lost++; SP.lost = true; SP.on = false; if (POST) POST.free(); gnStop(true); gfFree(true); if (LG) { LG.lose(); holdNow(); } });   // (a phone short of memory, maybe: no sharp frames from here on, and none of the last stage's pictures kept through it: the next frame makes what it needs)
    glc.addEventListener('webglcontextrestored', () => { const go = () => { shadowDirty = true; shT = -1e9; if (pk && pk.lean && pk.repaint) pk.repaint(); gnStop(true); gfFree(true); if (sg.t) { sg.on = false; sg.row = 0; if (signsUsed()) fwSigns(); } worked(); needs = true; kick(); }; if (M3D.lvLate) lvFree(); arStop(); if (!LG) return go(); LG.regain(ok => { if (dead) return; if (!ok) return regainFail(); holdNow(); go(); }); });   // (the parks' textures let go on a touch screen: painted again; the Strip's ground, its picture gone: the plain ground till it is baked again. The airport first, given back to be made again: nothing of it is then asked back from the packed copies)

    // ---- resize ----
    function resize() {
      const r = stage.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), d = Math.min(window.devicePixelRatio || 1, 3);
      if (w === W && h === H && d === dpr) return;
      const first = W <= 1, W0 = W, H0 = H; W = w; H = h; dpr = d; pr = prOf(); camV++;
      renderer.setPixelRatio(pr); renderer.setSize(W, H, false); lbl.width = Math.round(W * pr); lbl.height = Math.round(H * pr);
      // the tilt is nearly straight down from the distance of the first screen (the bay core, as the flat map lands on it)
      const all = base.regionBBox('all'); dFar = Math.max(400, dOf(Math.max(all[2] - all[0], (all[3] - all[1]) * W / H) * 1.06));
      if (!first) { const refit = s => { s.w = s.w * W / W0; return limit(s); }; refit(cur); refit(goal); if (fly) { refit(fly.from); refit(fly.to); } } // keep scale and centre through the new box
      sync(); needs = true; if (rain.k) { rainSize(); rainDraw(0); }
      // the new size has just cleared both canvases: draw them again in this task, not at the next animation frame, so a resize never
      // shows a black stage (before the scene is ready: its water)
      if (ready) { if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = now(); frame(lastT, true); } else { renderer.clear(); kick(); }
    }
    (ro = new ResizeObserver(resize)).observe(stage);
    (function watchDpr() { try { const mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`); mq.addEventListener('change', () => { resize(); watchDpr(); }, { once: true, signal: sig }); } catch (e) {} })();
    refreshPalette(); resize(); build();

    let gpu = null; const gpuName = () => { if (gpu == null) try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || ''); } catch (e) { gpu = ''; } return gpu; }; // for stats(): the GPU's name, where the browser gives it
    return {
      is3d: true, get roadsDrawn() { return !!LRo; }, get logRoads() { return LRo; },   // roadsDrawn: the log's roads are drawn here (false: js/map3d/logroads.js is missing or failed, and the app says so on a road's page); logRoads: for tests and the console
      get cam() { return cam; }, get k() { return kNow(); }, get W() { return W; }, get H() { return H; },
      get userMoved() { return userMoved; }, set userMoved(v) { userMoved = v; },
      hold: on => { held0 = !!on; holdNow(); }, // held: see hid()
      resize, redraw: () => { needs = true; kick(); }, invalidate: () => { paintAll = true; needs = true; kick(); },
      refreshPalette: () => { refreshPalette(); if (ready) applyLook(); needs = true; kick(); },
      fitView, hitTest, hoodBBox: i => BB[i], regionBBox: r => base.regionBBox(r), subs: subsOf, subIndexAt: base.subIndexAt, landmarks: LANDS, bbox: BB,
      // a map point on screen, at the height of what stands there; the map point under a screen point. v: a view from fitView (default: the view on screen)
      // box: at the top of the tallest block in that box instead (as fitView frames it), for the top edge of a place as drawn
      toScreen(x, y, v, box) { const c = camFor(v), p = project(c, x, (box ? topIn(box) : surfaceAt(x, y, .15)) * c.vex, y); return [p[0], p[1]]; },
      toMap(sx, sy, v) { const p = pick(camFor(v), sx, sy); return [p.x, p.y]; },
      flyTo(bb, pad, minWv, dur) { const v = fitView(bb[0], bb[1], bb[2], bb[3], pad, minWv); userMoved = false; poke(); startFly(v, dur); },
      flyToView(v, dur) { userMoved = false; poke(); startFly(v, dur); },
      jumpTo(v) { poke(); const s = stateOf(v), a = areaObj(s.cx, s.cz); if (a !== area) { s.th = 0; s.off = 0; s.hp = null; } area = a; Object.assign(cur, limit(s)); Object.assign(goal, cur); fly = null; mode = 'still'; sync(); shadowDirty = true; needs = true; kick(); },
      get area() { return area.id; }, areaAt: base.areaAt, areas: AREAS,
      zoom(f) { poke(); zoomAt(W / 2, H / 2, f, true); },
      setColors(colors, animate) { fogLens = colors.some(c => /--fog\d/.test(String(c))); pkLens = colors.some(c => /--(fog\d|hill\d|accent|grey-fill)\b/.test(String(c))); colors.forEach((c, i) => { const rgb = hex2rgb(cssColor(c)); colTo[i] = rgb; if (!animate) colNow[i] = rgb.slice(); }); colAnim = !!animate; paintAll = true; needs = true; kick(); },
      setState(s) { if (s.region !== undefined) region = s.region; if (s.sel !== undefined) sel = s.sel; if (s.selSub !== undefined) selSub = s.selSub; if (s.quiz !== undefined) { quiz = s.quiz; press = -1; } needs = true; kick(); },
      setHover(i, sub, spot) { if (i === hover && sub === hoverSub && spot === hoverSpot) return; hover = i; hoverSub = sub; hoverSpot = spot; needs = true; kick(); },
      pop(i) { markAnim[i] = now(); needs = true; kick(); },
      popSpot(id) { if (!MOTION || RM.matches) return; const t = now(); for (const k in spotPop) if (t - spotPop[k].at > 3000) delete spotPop[k]; spotPop[id] = { at: t, t0: 0 }; kick(); }, // motion: a new spot's dot pops in (as js/map.js; ?m3d-motion=off: nothing, as before). Its clock starts the first time its dot is drawn (within 3 s)
      setMe(xy) { me = xy; meT0 = now(); kick(); },
      subsShowing(i) { return subsOf(i) && (hoodPx(i) > 560 || i === sel); },
      hoodPx,
      restMs() { return ptrs.size || fly ? 0 : now() - stat.busyAt; }, // how long the map has rested: no finger, no flight, no frame that moved or animated (ambient motion alone aside); the app waits on it before making the street map
      // for tests and the console: the look of the buildings in use ('0': the plain ones), and what the roads are (null: none)
      get coast() { return cs ? { ready: cs.k >= 9 && !ebDue(), busy: cs.k < 9 || ebDue(), step: cs.C.step, n: cs.C.n, ms: Math.round(cs.ms), slices: cs.slices, worst: +cs.worst.toFixed(1), worstAt: cs.worstAt, tris: cs.gl ? cs.gl.tris() : 0 } : null; },
      get parks() { return pk ? { ready: pk.ready, shapes: pk.P && pk.P.parks ? pk.P.parks.length : 0, textures: pk.tex.length, chunks: pk.chunks.size, made: pk.made, worstMs: +pk.worst.toFixed(2), trees: pk.n, queue: pk.queue.length, busy: !pk.ready || pk.queue.length > 0 || !!pk.cj, lean: pk.lean, ground: +pkU.uPkK.value.toFixed(2) } : null; }, get scale() { return SCALE; }, get sizeBlend() { return +lmB.toFixed(3); },   // (the landmarks' size: 1 as from afar, 0 true)
      get golf() { return gf.g ? { ready: gf.g.ready, busy: !!gf.go || (area.id === 'vegas' && !quiz && (!gf.g.ready || gf.cut < 2)), k: +gf.k.toFixed(2), green: gf.cut === 2, ms: Math.round(gf.ms), worst: +gf.worst.toFixed(1), worstAt: gf.worstAt, bytes: Math.round(gf.g.bytes()), n: gf.g.n } : gf.bad ? null : { ready: false, busy: area.id === 'vegas' }; },   // (the golf courses of Las Vegas)
      get landmarks() { return icons ? icons.filter(ic => ic.mesh.visible).map(ic => ({ id: ic.id, px: Math.round(ic.px), side: Math.round(ic.side || 0), plan: +(ic.sh || 1).toFixed(3), height: +(ic.sv || 0).toFixed(3), named: lblA.has('L' + ic.id), held: !!ic.held })) : []; },   // (for tests: the landmarks drawn, their size on screen and scale, and whether named)
      get landmarksDue() { return arDue() ? Math.max(1, ar.todo.length) : 0; },   // (how many of this area's models are still to be shown)
      get landmarkFacts() { return icons.filter(ic => !ic.late).map(ic => { const b = ic.geometry.boundingBox || ic.mesh.geometry.boundingBox, at = k => (M3D[k] || {})[ic.id], sf = ic.hood >= 0 && HOODS[ic.hood].region === 'sf' && !at('lmOpen') && !at('lmRows'); return { id: ic.key, box: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], foot: sf ? lmFoot(ic) : null, rows: at('lmRows') || null, plan: at('lmPlan') || null, r: at('lvR') || null, amid: ic.amid == null ? null : ic.amid }; }); },   // (what js/map3d/lmfacts.js says of each: tools/landmarks3d.js)
      get street() { return st ? { on: +st.U.uStK.value.toFixed(2), planned: !!(st.net && st.net.full), streets: st.net ? st.net.roads : 0, busy: !!st.asked && (!st.net || !!st.oak || stPlan() || !!st.redo || !!st.cj || st.queue.length > 0 || st.dirty || ltDue() || !!gn.go), chunks: st.chunks.size, made: st.made, lots: ltSays(ltNow() || lt), worstMs: +st.worst.toFixed(2), worstAt: st.worstAt, fillMs: +(st.fillMs || 0).toFixed(2), n: Object.assign({}, st.n), times: st.t } : null; },   // (life on the streets: js/map3d/street.js)
      get look() { return LOOK.v; }, get roads() { const N = rd.net; return roads && N ? { lines: N.lines, metres: Math.round(N.metres), flat: RFLAT, streets: STREETS, structure: !RFLAT && !rd.off, chunks: [...rd.chunks.values()].filter(c => c.mesh).length, triangles: rd.tris, ribbons: rd.far.reduce((s, f) => s + f.tris, 0), ribbonMeshes: rd.far.length, lamps: rd.lamps.map(l => l ? l.n : 0), held: rdHold.children.length, piers: N.piers, portals: N.portals, frames: N.frames.length, busy: rdWork(), slow: +N.slow.toFixed(2), times: rd.t } : null; },
      // for tests and the console: what was built and how long it took, what a frame draws, and the cost of frames along a flight
      // what the map holds, for the readout (js/map3d/bench.js): the bytes of every vertex and index array in the scene (each array once; the graphics card holds as much again) and the most
      // seen at any call (looked at only when asked, so a higher moment between two calls is missed); the render targets' bytes, worked out from their sizes (the frame's stages, js/map3d/post.js bytes, and the shadow map); what is alive by kind; the longest single
      // piece of work by kind, ms, since the page opened and while the map moved (unit above); the contexts lost
      memory() { const seen = new Set(); let geo = 0, js = 0; const add = a => { if (a && a.isInterleavedBufferAttribute) a = a.data; if (LG) { const k = a && LG.key(a); if (k && !seen.has(k)) { seen.add(k); geo += LG.size(a); js += LG.holds(a); } return; } const arr = a && a.array; if (arr && !seen.has(arr)) { seen.add(arr); geo += arr.byteLength; } };
        scene.traverse(q => { const g = q.geometry; if (!g || !g.attributes) return; for (const k in g.attributes) add(g.attributes[k]); add(g.index); });
        const sm = key.shadow && key.shadow.map, shadow = sm ? sm.width * sm.height * (sm.depthTexture ? 5 : 8) : 0, post = POST && POST.bytes ? POST.bytes() : 0; stat.geoPeak = Math.max(stat.geoPeak || 0, geo);
        const r1 = o => { const out = {}; for (const k in o) out[k] = +o[k].toFixed(1); return out; };
        const L = LG && LG.S; return { judged: gov.inN || 0, leftOut: gov.outN || 0, level: Q.level, geometry: geo, geometryPeak: stat.geoPeak, geometryPage: LG ? js : geo, letGo: L ? Object.assign(LG.kept(), { on: L.on, busy: LG.busy(), back: L.back, backBytes: L.backBytes, backMs: +L.backMs.toFixed(1), backBy: Object.assign({}, L.backBy), lost: L.lost }) : null, targets: shadow + post, targetsBy: { shadow, stages: post }, alive: { real: rb.live, tall: rb.tall.length, fabric: fab.live, parks: pk && pk.chunks ? pk.chunks.size : 0, streets: st && st.chunks ? st.chunks.size : 0, roads: [...rd.chunks.values()].filter(c => c.mesh).length, ribbons: rd.far.length, landmarks: icons.filter(ic => !ic.late).length }, units: r1(stat.unit), unitsMoving: r1(stat.unitMv), unitsCount: Object.assign({}, stat.unitN), unitsOver: Object.assign({}, stat.unitOver), lost: stat.lost, phone: PH }; },
      stats(lite) { const info = renderer.info; let tris = 0; const seen = q => { for (let p = q; p; p = p.parent) if (!p.visible) return false; return true; }; if (!lite) scene.traverse(q => { if ((q.isMesh || q.isPoints) && seen(q) && q.geometry) { const g = q.geometry, n = q.isPoints ? 0 : Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count) / 3; tris += n * (q.isInstancedMesh ? q.count : g.isInstancedBufferGeometry ? g.instanceCount : 1); } });
        return { ready, blocks: stat.blocks, build: stat.build, firstFrame: stat.firstFrame ? Math.round(stat.firstFrame - stat.t0) : 0, sinceNav: stat.firstFrame ? Math.round(stat.firstFrame) : 0, frames: stat.frames, lastMs: +stat.lastMs.toFixed(2), sceneTriangles: Math.round(tris), calls: info.render.calls, triangles: info.render.triangles, pr, size: [W, H], dark, area: area.id, tilt: +camOf(cur).ph.toFixed(3), leanHeld: +cur.hk.toFixed(3), quality: Q.level, post: POST ? Object.assign(POST.state(), { dropped: !!Q.postOff, fails: gov.postFails || 0 }) : null, sharp: { able: SHARP, can: sharpCan(), on: SP.on, off: SP.off, fails: SP.fails, late: SP.late, pr: prS() }, gov: { last: gov.last || 0, good: gov.good, fails: gov.fails.slice(), idle: +(gov.idle || 0).toFixed(1), cap: +(gov.cap || 0).toFixed(1), trial: gov.try ? gov.try.from : -1, min: gov.min === Infinity ? 0 : +gov.min.toFixed(1) }, fog: fogBank ? +fogBank.U.uK.value.toFixed(3) : 0, land: { relief: !!RL, close: fineOn, closeReady: !!fineMesh, closeWaits: !!fineMesh && upQ.includes(fineMesh), fineY: fineMesh ? fineMesh.position.y : null, parked, places: RL ? RL.fineList.length : 0 }, outline: { sel, sub: selSub, edge: sel >= 0 && edgeMeshes.has(sel) ? edgeMeshes.get(sel).key.split('|')[0] === P.accent : null, line: selKey.split('|').slice(0, 2).join('|'), lines: selMeshes.length }, real: { on: !!rb.gen, chunks: rb.live, buildings: rb.n, triangles: rb.tris, queue: rb.queue.length + (rb.job ? 1 : 0), tall: { groups: rb.tall.length, of: rb.gen ? rb.gen.tallCount : 0, buildings: rb.tall.reduce((s, t) => s + t.n, 0), triangles: rb.tall.reduce((s, t) => s + t.tris, 0), rise: rb.tallU ? +rb.tallU.uGrow.value.toFixed(2) : 0 } }, fabric: { chunks: fab.live, buildings: fab.nb, trees: fab.nt, grow: +fabU.uGrow.value.toFixed(2), queue: fab.queue.length + addQ.length, waiting: addQ.length }, why: stat.why, ambient: { on: ambOn(), t: +ambT.toFixed(2), frames: stat.amb, left: Math.max(0, Math.round(ambUntil - now())), ferry: ferries[0] ? [+ferries[0].mesh.position.x.toFixed(3), +ferries[0].mesh.position.z.toFixed(3)] : null }, view: Object.assign({ ph: +camOf(cur).ph.toFixed(3) }, cur),
          shadows: Q.shadows, fab: Q.fab, dpr, gpu: gpuName(), moving, shadowDraws: stat.shadowDraws, tune: Object.assign({}, T, TQ), sky: skyS ? skyKey : null, rain: rain.k ? { k: rain.k, own: !!rain.cv, n: rain.drops.length, frames: stat.rainFrames || 0, running: !!rain.raf } : null }; }, // (sky: the Sky appearance's key in use; rain: its strength, whether on a canvas of its own (else in the map's frame), how many streaks, how often they moved on, whether its own loop runs)
      bench(n = 60, sharp) { SP.on = !!sharp && bigC() && sharpCan(); // n frames spread along the flight in progress or, at rest, a small orbit; each forced to finish on the GPU; sharp: at the size of a frame at rest where the phone has it (SP), else as a moving one
        const gl = renderer.getContext(), px = new Uint8Array(4), keep = Object.assign({}, cur), times = [], mv0 = moving; moving = true; // (drawn as moving frames: the shadow rule and the rest as under a finger)
        for (let i = 0; i < n; i++) { cur.th = keep.th + Math.sin(i / n * Math.PI * 2) * 0.12; cur.w = keep.w * (1 + 0.25 * Math.sin(i / n * Math.PI)); cur.cx = keep.cx + Math.sin(i * 0.2) * keep.w * 0.05; const t0 = now(); C = camOf(cur); const vx = C.vex; C.vex = vex; prepare(16); updateScene(t0, vx, 16); draw3(); drawOverlay(t0, 16); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); times.push(now() - t0); }
        SP.on = false; Object.assign(cur, keep); moving = mv0; needs = true; kick(); const list = times.map(x => +x.toFixed(2)); times.sort((a, b) => a - b);
        return { n, avg: +(times.reduce((s, x) => s + x, 0) / n).toFixed(2), p50: +times[n >> 1].toFixed(2), p95: +times[Math.floor(n * .95)].toFixed(2), max: +times[n - 1].toFixed(2), times: list }; },
      // the speed test's settings, until set again: pr (0 or null: the normal rule), shadows, fabShadow, fab, life (as in Q; null: the level's own),
      // shadowHold (false: the shadow rule before the speed fixes), plain (one plain material for everything: the cost without the lighting)
      tune(o) { o = o || {}; if ('pr' in o) T.pr = +o.pr > 0 ? clamp(+o.pr, 1, 3) : 0; for (const k of ['shadowHold', 'plain']) if (k in o) { if (o[k] == null) delete T[k]; else T[k] = !!o[k]; }
        for (const k of ['shadows', 'fabShadow', 'fab', 'life']) if (k in o) { if (o[k] == null) delete TQ[k]; else TQ[k] = k === 'fab' ? clamp(+o[k], 0, 1) : !!o[k]; }
        qSet(Q.level); key.castShadow = Q.shadows; scene.overrideMaterial = T.plain ? plainMat || (plainMat = new THREE.MeshBasicMaterial({ color: 0x9a9a9a })) : null; setPR(prOf()); shadowDirty = true; needs = true; kick(); return Object.assign({}, T, TQ); },
      get onDraw() { return onDraw; }, set onDraw(f) { onDraw = typeof f === 'function' ? f : null; if (!onDraw) { EVa = fAcc = fSnap = null; } }, // (t, moving or animating, a frame of ambient motion alone, the log's record: frameRec) after every frame drawn
    };
    } catch (e) { // the 3D map cannot be made here: the flat canvas back, the 3D canvases, the north button, listeners and renderer gone
      console.error('3D map: ' + (e && e.stack || e)); dead = true; if (cutBack) cutBack(); ac.abort(); if (ro) ro.disconnect(); if (LGm) LGm.stop();
      canvas.hidden = false; const nb = lbl.nextElementSibling; if (nb && nb.classList.contains('m3d-north')) nb.remove(); glc.remove(); lbl.remove();
      try { if (POST) POST.dispose(); renderer.dispose(); } catch (err) {} return null;
    }
  };
})();
