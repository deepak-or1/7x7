// Seven by Seven, the 3D map: the Bay Area's night at every distance, and San Francisco's day from afar. Loaded before js/map3d/paint.js, which lays the pieces of shader made here into three's own
// (M3D.far null: neither piece is asked for, and no line of a shader is changed). js/map3d.js calls step() each frame.
// The night (?m3d-night=old: as it was, js/map3d/paint.js NM). The paint of the ground and the buildings is worked out as the day's and the night is all in the light: a cool moon, the street lamps' warm light up the foot
//   of the walls, windows in several lamps' colours, the same light adding up on roofs and streets with the distance. From about 6 km from the eye outwards (1.4 km across on a phone) three more things come in from nothing: a faint tint of each place's
//   own colour (TURN below: neighbours turned apart), a glow in the air over downtown, and brighter gold on the main streets.
// The day from afar (?m3d-far=old: as it was). Close in nothing; from a little over 3 km from the eye on a phone, 3 to 4 km in a computer's window (it goes with the map's height), San Francisco's blocks are one clean ground in the place's colour, its small roofs sit together, its main streets are pale
//   threads, and everywhere round the bay the hills have a light and a shaded side, the sea one clean fall of blue, the far land a light haze, and nothing is blurred at the top.
// Neither in Las Vegas (its own night and day, as they were), nor while a lens, a filter, the veil or the quiz tells something by the places' colours: there both ease out in a third of a second.
// The one picture: js/map3d/citylight.png (tools/citylight3d.js), 512 x 512 over San Francisco's 100 by 100 map units: red how much light a block gives (its floors and its streets), green the streets by their size, blue the
// red spread wide. Until it is there, or if it never comes, the night draws without it (light by a rough guess of where the town is, m3dTownK, no gold main streets) and the far day stays as it was (it needs the streets).
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, N = !/[?&]m3d-(?:night=(?:old|[0-3])|look=0|ground=old|parks=off)(?:&|$)/.test(location.search), D = !/[?&]m3d-(?:far=old|look=0|ground=old|parks=off)(?:&|$)/.test(location.search);   // (the older nights of ?m3d-night=0 to 3 are compared as they were)
  if (!N && !D) { M3D.far = null; return; }
  // (FAST: what is multiplied by nothing in the end is not worked out: the lamps' picture where only a town's own ground takes it, a wall's lamps on a roof, a small light in a cell that has none. The same picture; ?m3d-fast=old: all of it for every pixel, to compare.
  // A test goes by the pixel and the three beside it (k + fwidth(k)), as a texture is read by how far it moves from one to the next)
  const FAST = !/[?&]m3d-fast=old(?:&|$)/.test(location.search);
  const GLO = N && M3D.glow || null;   // (the glow of this night, js/map3d/glow.js; null: none of it, no line of a shader changed)
  const BOX = [371, 804, 100];   // (the picture's corner and side, in map units: tools/citylight3d.js)
  // what the shaders read, plain objects, as js/map3d/paint.js SH, so every material reads these. m3dFv: x a pixel's width at a distance of 1, y the camera's distance to what it looks at, z how far the picture is in,
  // w how much of this night there is (0 by day). m3dFw: x the lamps (dimmer while dusk or dawn holds light), y the lit windows (dimmer at dawn), z how much of the far day there is (0 by night), w how blue its sea is (1 by a clear day, less under cloud, rain and fog and at the golden hour, whose own sea shows)
  // The pixel of m3dFv.x is always that of a picture drawn at ratio 2 (px below: the map's height and nothing else), so how strong the look is goes by the distance alone: a phone draws at ratio 2 under a finger and at 3 at rest, the
  // governor at less, and the city must not change with it. m3dFp has the real one, for the smoothing of edges only: x real pixels to one of those, y how much a small light's edge is drawn in (1 from the screen's own ratio, 2 at most, up; drawn less finely, wider and as much dimmer)
  const F = { x: 0.001, y: 50, z: 0, w: 0 }, W = { x: 1, y: 1, z: 0, w: 1 }, R = { x: 1, y: 1 }, cl = v => Math.max(0, Math.min(1, v));
  const nom = dpr => Math.min(2, Math.max(1, dpr || 2)), px = (H, fov, dpr) => 2 * Math.tan(fov * Math.PI / 360) / (H * nom(dpr)), ratio = (pr, dpr) => { R.x = pr / nom(dpr); R.y = Math.max(0.625, Math.min(1, pr / nom(dpr))); };   // (nom: the screen's own ratio, 2 at most: a screen of ratio 1 shows its buildings as specks from nearer, so the look from afar comes from nearer there, as it did; a phone of ratio 3 goes by 2, at which its moving frames are drawn. It is the screen's, fixed: not the ratio a frame happens to be drawn at)
  let tex = null, k = null, got = false;
  function texture(THREE) { if (tex) return tex; tex = new THREE.Texture(); tex.isTexture = false;   // (as SH: what is no texture to THREE's clone is passed by reference, so the picture reaches every material when it arrives)
    tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    const im = new Image(); im.onload = () => { tex.image = im; tex.needsUpdate = true; got = true; if (M3D.far.redraw) M3D.far.redraw(); }; im.onerror = () => console.warn('3D map: no picture of the city\'s lights; the night draws without it, the far day as it was'); im.src = 'js/map3d/citylight.png'; return tex; }
  // each frame, before the scene is drawn. s: { dark, bay (not Las Vegas), plain (a lens, a filter, the veil or the quiz), tw, dawn, rain, cloud, fog, gold (js/sky.js), px, d, still (reduced motion) }. dt can be a few ms below 0, on the first frame after the map is woken by a touch. True while something eases
  function step(s, dt) {
    const to = s.plain ? 0 : 1, z1 = got ? 1 : 0, first = k === null, by = Math.max(0, dt), go = (v, t, ms) => first || s.still ? t : t > v ? Math.min(t, v + by / ms) : Math.max(t, v - by / ms); k = go(k, to, 320); F.z = go(F.z, z1, 400);
    const e = k * k * (3 - 2 * k), dusk = s.dark ? 1 - cl(s.tw) : 0; F.x = s.px; F.y = s.d; F.w = N && s.dark && s.bay ? e : 0; if (GLO) { GLO.U.x = s.dark ? cl(s.rain) : 0; GLO.U.z = s.dark && !s.bay ? e : 0; }
    W.x = (1 - 0.6 * dusk) * (1 - 0.1 * cl(s.rain)); W.y = s.dawn ? 1 - 0.55 * dusk : 1; W.z = D && !s.dark && s.bay ? e * F.z : 0; W.w = (1 - 0.85 * cl(Math.max(s.cloud || 0, s.rain || 0, 0.7 * (s.fog || 0)))) * (1 - 0.5 * cl(s.gold || 0)); return k !== to || F.z !== z1;
  }

  // ---- by night: neighbours told apart ----
  // A place's colour is its kind's (js/app.js), so neighbours of one kind (the Mission, Potrero Hill and the Bayview; Pacific Heights and Nob Hill; most of the north-east) had one tint, and the lamps' gold drew what was left together. By
  // night each of San Francisco's places has its own hue near its kind's (degrees of OKLCH), a strength and a lightness (shares of its own colour's). Only under this night: a lens, a filter and the quiz keep the kind's
  const TURN = {
    'Mission': [82, 1.0, 1.0], 'Potrero Hill': [115, 1.0, 0.96], 'Bayview': [64, 1.1, 1.0], 'Noe Valley': [112, 1.0, 1.0],
    'Pacific Heights': [88, 1.1, 1.05], 'Nob Hill': [58, 1.0, 1.0], 'Russian Hill': [30, 1.0, 0.98], 'Bernal Heights': [16, 1.2, 0.9], 'Twin Peaks': [64, 1.0, 1.0],
    'Western Addition': [318, 1.1, 0.96], 'Haight Ashbury': [346, 1.1, 1.04], 'Castro/Upper Market': [24, 1.1, 0.95], 'Downtown/Civic Center': [14, 1.0, 1.03], 'South of Market': [344, 1.2, 0.97], 'Chinatown': [328, 1.0, 1.0], 'North Beach': [0, 1.1, 1.02], 'Financial District': [40, 1.0, 1.06],
    'Presidio Heights': [140, 1.0, 1.0], 'Excelsior': [124, 1.0, 1.0], 'Outer Mission': [170, 1.1, 0.95], 'Crocker Amazon': [98, 1.1, 1.04], 'Visitacion Valley': [168, 1.0, 1.0], 'Glen Park': [136, 1.0, 1.05],
    'Inner Richmond': [240, 1.1, 1.0], 'Outer Richmond': [286, 1.25, 1.0], 'Inner Sunset': [272, 1.2, 1.08], 'Outer Sunset': [230, 1.1, 1.0], 'Parkside': [306, 1.25, 0.96], 'West of Twin Peaks': [216, 1.2, 0.97], 'Lakeshore': [256, 1.2, 1.05], 'Ocean View': [302, 1.25, 0.98], 'Diamond Heights': [282, 1.15, 1.05],
  };
  const lin = c => { c /= 255; return c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, enc = c => { c = cl(c); return 255 * (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); };
  const lab = c => { const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
  const rgb = q => { const l = (q[0] + 0.3963377774 * q[1] + 0.2158037573 * q[2]) ** 3, m = (q[0] - 0.1055613458 * q[1] - 0.0638541728 * q[2]) ** 3, s = (q[0] - 0.0894841775 * q[1] - 1.291485548 * q[2]) ** 3; return [enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]; };
  function turn(name, c) { const t = N && Object.prototype.hasOwnProperty.call(TURN, name) ? TURN[name] : null; if (!t || !F.w) return c; const q = lab(c), C = Math.hypot(q[1], q[2]) * t[1], h = t[0] * Math.PI / 180, o = rgb([q[0] * t[2], C * Math.cos(h), C * Math.sin(h)]); return F.w === 1 ? o : c.map((v, j) => v + (o[j] - v) * F.w); }   // (c: 0 to 255, as js/map3d.js placeCol gives it)

  // ---- shared by every material ----
  const AMB = 'vec3(1.0, 0.45, 0.13)', GLD = 'vec3(1.0, 0.63, 0.25)', LUM = 'vec3(0.3, 0.59, 0.11)', AIR = 'vec3(1.0, 0.52, 0.22)';
  const COMMON = `
uniform sampler2D m3dCl; uniform vec4 m3dFv; uniform vec4 m3dFw; uniform vec2 m3dFp;
#if defined(M3D_WIN) && !defined(m3dPl)
flat varying vec3 m3dPl;   // (a building's place's colour; the terraces send it already, js/map3d/fabric.js vPl)
#endif
vec3 m3dCity(vec2 p) { vec2 u = (p - vec2(${BOX[0]}.0, ${BOX[1]}.0)) / ${BOX[2]}.0, e = smoothstep(vec2(0.0), vec2(0.02), u) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - u); float k = e.x * e.y * m3dFv.z;
  vec3 c = texture2D(m3dCl, u).rgb * k; if (k < 0.99) { float t = max(m3dTownK(p) - 0.22, 0.0); if (t > 0.0) { t *= smoothstep(0.30, 0.62, m3dBr(p / 7.0 + 2.0) * 0.6 + m3dBr(p / 2.3) * 0.4); c += (1.0 - k) * vec3(0.75 * t, 0.25 * t, 0.3 * t); } } return c; }
` + (!N ? '' : `
#ifdef STANDARD
vec3 m3dFe = vec3(0.0), m3dGp = vec3(1.0); vec4 m3dFc = vec4(0.0); float m3dPz = 0.0, m3dTw = 0.0, m3dGw = 0.0;   // (what the ground's own shader found: the streets' light, added with the rest in NIGHTF, the place's colour, a park, a town; m3dFc: the city's picture where it stands, w 1 once read)
#endif
// the lit windows' lamps: amber, gold, a warm white, a few red ones, and in offices some cool ones (h: the room's own number, o: how much of an office)
vec3 m3dTn = vec3(1.0);
vec3 m3dTone(float h, float o) { vec3 w = h < 0.36 ? vec3(1.0, 0.47, 0.13) : h < 0.66 ? vec3(1.0, 0.64, 0.27) : h < 0.90 ? vec3(1.0, 0.81, 0.54) : vec3(1.0, 0.37, 0.22); return mix(w, h < 0.5 ? vec3(0.55, 0.80, 1.0) : vec3(0.82, 0.93, 1.0), o); }
#define M3DFR (m3dFv.w * smoothstep(9.0, 30.0, m3dFv.y))
// small lights: a point in some of the cells of a grid that follows the distance in doublings, each at a place of its own in its cell, so a light is always two or three pixels (of ratio 2) and stands still on the ground
float m3dDot1(vec2 a, float keep) { vec2 i = floor(a); float h = m3dH(i + 5.0)${FAST ? '; if (h < 1.0 - keep) return 0.0; float' : ','} h2 = m3dH(i.yx + 19.0); vec2 d = fract(a) - 0.5 - (vec2(fract(h * 57.0), h2) - 0.5) * 0.62; return step(1.0 - keep, h) * (0.35 + 0.65 * h2 * h2) * ${GLO ? '(0.72 * (1.0 - smoothstep(0.03, 0.15, length(d) * m3dFp.y)) + 0.42 * exp(-dot(d, d) * 26.0) * (1.0 - smoothstep(0.12, 0.19, length(d))) + 0.25 * max(0.0, 1.0 - length(d) / 0.19))' : '(1.0 - smoothstep(0.05, 0.19, length(d) * m3dFp.y))'} * (m3dFp.y * m3dFp.y); }
float m3dDots(vec2 w, float px, float keep) { float ls = log2(max(px, 0.0008) * 8.0), fl = floor(ls), s = exp2(fl); return mix(m3dDot1(w / s, keep), m3dDot1(w / (2.0 * s), keep), ls - fl) * 1.5; }
// light in the air over downtown, by how near the line from the eye to p passes a point over the towers: no picture read, no root, no exponential
float m3dGlo(vec3 p) { vec3 d = p - cameraPosition, c = vec3(442.5, 1.2, 838.5) - cameraPosition; vec3 q = d * clamp(dot(c, d) / dot(d, d), 0.0, 1.0) - c; q.y *= 1.7; float n = dot(q, q), a = 1.0 / (1.0 + n / 34.0); return 0.62 * a * a + 0.38 / (1.0 + n / 150.0) * a; }
`) + (!D ? '' : `
vec3 m3dEase(vec3 c, float px) { float a = max(c.r, max(c.g, c.b)), b = min(c.r, min(c.g, c.b)), s = (a - b) / max(a, 1e-3), yl = smoothstep(0.25, 0.45, (min(c.r, c.g) - c.b) / max(a, 1e-3)); return mix(c, vec3(dot(c, ${LUM})), 0.20 * smoothstep(0.45, 0.95, s) + yl * mix(0.36, 0.09, smoothstep(0.030, 0.070, px))); }   // (a place's colour laid whole on its blocks, a strong one held back; the yellows more, most where half the city is seen: laid whole there they came out a third stronger than the ground, roofs and yards they stand for)
`);
  // the sky behind downtown: the same light, seen against it (d: the line of sight)
  const DOME = !N ? '' : `
float m3dDome(vec3 o, vec3 d) { vec3 c = vec3(442.5, 1.2, 838.5) - o; vec3 q = d * max(dot(c, d), 0.0) - c; q.y *= 1.7; float n = dot(q, q), a = 1.0 / (1.0 + n / 34.0); return (0.62 * a * a + 0.38 / (1.0 + n / 150.0) * a) * smoothstep(400.0, 4000.0, dot(c, c)) * 0.7; }
`, SKY = !N ? '' : `\n  if (m3dFv.w > 0.0 && uFlat > 0.5) c += vec3(1.0, 0.50, 0.20) * (0.20 * m3dFv.w * m3dFw.x) * m3dDome(cameraPosition, normalize(vDir));   // (js/map3d/far.js)`;

  // ---- night: a real building's windows (js/map3d/real.js, last: wi, wf the cell, wa its share of a pixel; on, mask, light, brightness, distant to be set) ----
  // two panes to a cell; homes lit here and there, offices floor by floor, some low, some bright
  const WIN = !N ? '' : `
  if (m3dFv.w > 0.0 && st < 3.5) { float hf = step(0.5, wf.x), own = floor(m3dFt * 64.0), r2 = fract(sin(dot(vec2(wi.x * 2.0 + hf, wi.y) + own, vec2(12.9898, 78.233))) * 43758.5453), r3 = fract(r2 * 57.31), ofc = step(0.5, office), fl2 = fract(row * 7.31 + id * 5.0), kn = m3dFv.w;
    float home = step(1.0 - mix(0.30, 0.52, id), r2), desk = step(1.0 - mix(0.24, 0.92, fl2 * (0.55 + 0.7 * id)), fract(room * 3.7)) * step(0.10, r2);
    on = mix(on, mix(home, desk, ofc), kn); if (st < 1.5 || ofc < 0.5) mask = mix(mask, m3dBox(fract(wf.x * 2.0), 0.17, 0.83, wa.x * 1.2) * m3dBox(wf.y, lo.y, hi.y, wa.y * 0.64), kn);
    light = mix(light, m3dTone(mix(r3, fract(row * 13.7 + id), ofc), step(mix(0.93, 0.80, ofc), mix(r3, palette, ofc))), kn);
    brightness = mix(brightness, 0.95 * m3dFw.y * mix(0.30, 1.0, smoothstep(0.15, 0.95, fract(r2 * 23.7))) * (1.0 + 0.5 * step(0.9, fract(r2 * 91.3))), kn);
    distant = mix(distant, 0.475 * m3dFw.y * mix(0.30, 0.42, ofc) * mix(0.26, 0.45, id), kn); }
`;
  // a freeway's ribbon from afar: dark asphalt with a stream of lamps down its middle (x: across, -1 to 1; k: where the ribbon is)
  const NROAD = (x, p, k, out) => !N ? '' : `if (M3DFR > 0.0) { float rx = ${x}; vec2 rp = ${p}; float rn = m3dBr(rp / 1.5) * 0.6 + m3dBr(rp / 0.5 + 9.0) * 0.4;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.026, 0.046), M3DFR * ${k}); ${out} += mix(${AMB}, ${GLD}, 0.4 + 0.5 * rn) * (0.34 * m3dFw.x * M3DFR * ${k} * (0.45 + 0.8 * smoothstep(0.32, 0.68, rn)) * exp(-rx * rx * 3.2)); }
`;
  // ---- the ground (js/map3d.js, the last of its own shader: gSt how far the middle of the nearest street is; parkZone, top, hill, hillN, gPlc that shader's) ----
  // Night: the lamps along the streets, a main street brighter and wider; from afar the ground a deep quiet tint of the place's colour, its streets dark under their own light
  // (GLO, close in: pools with softer hearts and no dark holes between them, the ground under them the lamps' colour, and light from the shops on the sidewalk; NEAR: from about 1 km all of it is the even light it was)
  const POOL = GLO ? `mix(mix(1.0, 0.42 + 1.15 * smoothstep(0.32, 0.70, m3dBr(fq / 0.17 + 3.0)), 0.9 * near), 0.62 + ${(1.02 * GLO.K.pool).toFixed(3)} * smoothstep(0.30, 0.82, 0.65 * m3dBr(fq / 0.17 + 3.0) + 0.35 * m3dBr(fq / 0.31 + 11.0)), gn)` : 'mix(1.0, 0.42 + 1.15 * smoothstep(0.32, 0.70, m3dBr(fq / 0.17 + 3.0)), 0.9 * near)', AWAY = `max(abs(fq.x - ${BOX[0] + BOX[2] / 2}.0), abs(fq.y - ${BOX[1] + BOX[2] / 2}.0))`,
    // (outside San Francisco's square only a town's own ground takes the picture's light, NIGHTF below: on the hills and the open land it is not read)
    TOWNLESS = `float ftw = top * (1.0 - parkZone);
#ifdef USE_COLOR_ALPHA
    ftw *= vColor.a > 0.988 ? 0.0 : smoothstep(0.4, 0.9, vColor.a < 0.502 ? vColor.a * 2.0 : (vColor.a - 0.5) / 0.478);
#endif
    float fnd = ${AWAY} >= ${BOX[2] / 2}.0 && ftw < 0.01 && gSt > 1.0 ? 0.0 : 1.0; vec3 fc = vec3(0.0); if (fnd + fwidth(fnd) > 0.0) fc = m3dCity(fq);`;
  const GROUNDN = !N ? '' : `
  { float fw0 = fwidth(gSt) * m3dFp.x; if (m3dFv.w > 0.0) { vec2 fq = hill.xz; ${FAST ? TOWNLESS : 'vec3 fc = m3dCity(fq);'} vec3 d0 = diffuseColor.rgb; m3dFc = vec4(fc, 1.0); float fpx = length(vViewPosition) * m3dFv.x, known = step(gSt, 1.0), res = known * (1.0 - smoothstep(0.05, 0.15, fw0)), far = smoothstep(0.007, 0.028, fpx), ly = dot(d0, ${LUM});
    float near = 1.0 - smoothstep(0.012, 0.05, fpx), ${GLO ? `gn = ${GLO.NEAR('fpx')}, ` : ''}big = smoothstep(0.30, 0.85, fc.g), side = ${GLO ? '(0.34 + 0.46 * gn)' : '0.34'} + 0.35 * smoothstep(0.1, 0.5, fc.r)${FAST ? '' : `, pool = ${POOL}`};
    float mid1 = exp(-gSt * gSt * 120.0), wide = exp(-gSt * gSt * 26.0); vec3 al = mix(d0, vec3(ly), mix(${GLO ? 'mix(0.65, 0.90, gn)' : '0.65'}, 1.0, far)) * 1.25 + 0.03, warm = mix(${AMB}, ${GLD}, 0.30 + 0.45 * big) * mix(vec3(1.0), vec3(0.96, 1.16, 0.75), far);
    ${FAST ? `{ float rq = res * top; if (rq + fwidth(rq) > 0.0) { float pool = ${POOL}; ` : ''}m3dFe += al * warm * (res * (0.45 * mid1 + 0.75 * wide) * pool * (side + 1.05 * big) * 0.5) * (1.0 - 0.9 * parkZone) * top;${FAST ? ' } }' : ''}${GLO ? `
    if (gn * known > 0.0) { float run = smoothstep(0.42, 0.66, m3dBr(fq / 0.085 + 40.0)), shop = smoothstep(0.26, 0.70, fc.g) * smoothstep(0.052, 0.072, gSt) * (1.0 - smoothstep(0.085, 0.15, gSt)); m3dFe += (al * 1.1 + 0.02) * mix(${GLD}, vec3(1.0, 0.80, 0.52), run) * (gn * known * shop * (0.18 + 0.80 * run) * ${(0.55 * GLO.K.pool).toFixed(3)}) * (1.0 - parkZone) * top; }` : ''}
    vec3 d1 = mix(d0, mix(vec3(ly), d0, 0.34) * mix(vec3(1.0), vec3(0.2208, 0.2352, 0.3168), top), far); m3dPz = parkZone; m3dTw = m3dGw = top * (1.0 - parkZone); m3dGp = gPlc;
#ifdef USE_COLOR_ALPHA
    m3dTw *= vColor.a > 0.988 ? 0.0 : smoothstep(0.4, 0.9, vColor.a < 0.502 ? vColor.a * 2.0 : (vColor.a - 0.5) / 0.478);
#endif
    diffuseColor.rgb = mix(d0, d1 * (1.0 - 0.95 * far * wide * res * top), m3dFv.w);${GLO ? '\n    m3dWs = m3dGlu.x * m3dFv.w * known * (1.0 - smoothstep(0.065, 0.09, gSt)) * near * top * (1.0 - parkZone); diffuseColor.rgb *= 1.0 - 0.35 * m3dWs; m3dGs = max(m3dGs, 0.45 * (1.0 - gn) * known * wide * res * top);   // (a wet street: darker, and its lights drawn out in it, js/map3d/post.js)' : ''}
  } }
`;
  // Day, from afar, in San Francisco (inside the picture, where it knows a street or a floor): the blocks one ground in the place's own colour, main streets pale threads, the parks clean. Everywhere: a hill's shaded side a deeper tone of the
  // same colour, not a greyer one
  const GROUNDD = !D ? '' : `
  if (m3dFw.z > 0.0) { vec2 fq = hill.xz; float fpx = length(vViewPosition) * m3dFv.x, far = smoothstep(0.007, 0.026, fpx) * top * m3dFw.z; if (far > 0.0) { vec3 W3 = ${LUM};${FAST ? ` float fin = ${AWAY} <= ${BOX[2] / 2}.0 ? 1.0 : 0.0; if (fin + fwidth(fin) > 0.0) {` : ''} vec3 fc = m3dCity(fq); vec2 bq = abs(fq - vec2(${BOX[0] + BOX[2] / 2}.0, ${BOX[1] + BOX[2] / 2}.0)); float city = smoothstep(0.02, 0.10, fc.r + fc.b) * step(max(bq.x, bq.y), ${BOX[2] / 2}.0);
    vec3 hue = clamp(gPlc / max(dot(gPlc, W3), 1e-3), 0.0, 2.2), block = m3dEase(gPlc, fpx) * (0.86 + 0.14 * m3dBr(fq / 1.7 + 5.0)); float main1 = smoothstep(0.42, 0.95, fc.g), side1 = smoothstep(0.10, 0.34, fc.g);
    block = mix(block, vec3(0.66, 0.63, 0.57) * mix(vec3(1.0), hue, 0.16), 0.75 * side1 * (1.0 - smoothstep(0.03, 0.09, fpx))); block = mix(block, vec3(0.98, 0.92, 0.79), 0.96 * main1);
    diffuseColor.rgb = mix(diffuseColor.rgb, block, mix(0.66, 0.88, smoothstep(0.030, 0.070, fpx)) * far * city * (1.0 - parkZone)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.215, 0.40, 0.125), 0.6), far * parkZone * city);${FAST ? ' }' : ''}
    float hs = clamp(0.5 + 1.6 * (hillN.z * 0.62 - hillN.x * 0.78), 0.0, 1.0); vec3 c0 = diffuseColor.rgb, c1 = max(mix(vec3(dot(c0, W3)), c0, 1.0 + 0.30 * (1.0 - hs)), 0.0); diffuseColor.rgb = mix(c0, c1 * mix(vec3(0.582, 0.594, 0.648), vec3(1.16, 1.12, 1.02), hs), 0.9 * far); } }
`;
  // ---- night: what every surface takes, just before its light is worked out (js/map3d/paint.js chunks, lights_physical_fragment) ----
  // From further out than about 6 km (m3dFv.y over 40; a uniform branch, so nothing is worked out closer): the tint, the place's own colour laid into the moonlight on its ground and its buildings alike with a breath of it in the
  // shade, less on a tower; and downtown's glow, half as strong on the tall towers, or they go flat
  const NIGHTF = !N ? '' : `
#if defined(STANDARD) && !defined(M3D_WATER)
if (m3dFv.w > 0.0) {
  vec3 fP = m3dWorld(-vViewPosition), fA = diffuseColor.rgb, fE0 = totalEmissiveRadiance, fN = (vec4(normal, 0.0) * viewMatrix).xyz; float fPx = length(vViewPosition) * m3dFv.x, fK = smoothstep(0.007, 0.036, fPx), fU = smoothstep(0.45, 0.85, fN.y);
  vec3 fC = m3dFc.rgb, fE = m3dFe; if (m3dFc.w < 0.5) fC = m3dCity(fP.xz); float fSp = smoothstep(0.010, 0.035, fPx), fBig = smoothstep(0.30, 0.85, fC.g);
#ifdef M3D_WIN
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(fA, ${LUM})), fA, 0.45) * vec3(0.42, 0.44, 0.56), 0.95 * smoothstep(0.0032, 0.022, fPx) * (1.0 - 0.6 * smoothstep(0.4, 1.3, vWin.y) * (1.0 - fU)));   // (from afar the walls a cooler, quieter tone: the light is what is seen)
  { // the street's lamps up the foot of a wall, on the side that looks at a street, stronger on a big one; a little of it goes on up
    float y = max(vWin.y, 0.0);${FAST ? ' float uq = 1.0 - fU; if (uq + fwidth(uq) > 0.0) {   // (a roof has none of it)' : ''}
    float s = m3dCity(fP.xz + fN.xz * 0.10).g, big = smoothstep(0.30, 0.85, s), st = 0.30 + 0.55 * smoothstep(0.03, 0.3, s) + 0.85 * big;
    float foot = (1.0 - fU) * st * (0.92 * exp(-y / 0.075) + 0.30 * exp(-y / 0.26)) * mix(1.0, ${GLO ? `mix(0.72 + 0.56 * m3dBr(fP.xz / 0.19 + 7.0), 0.60 + ${(0.80 * GLO.K.pool).toFixed(3)} * smoothstep(0.32, 0.82, m3dBr((fP.xz + fN.xz * 0.04) / 0.17 + 3.0)), ${GLO.NEAR('fPx')})` : '0.72 + 0.56 * m3dBr(fP.xz / 0.19 + 7.0)'}, 1.0 - fK);
    fE += (fA * 1.1 + 0.02) * mix(${AMB}, ${GLD}, 0.25 + 0.5 * big) * foot * 0.62;
    // the shops at the foot of a building on a busy street: runs of lit glass, cream and gold, a teal or a rose one now and then
    float sk = smoothstep(0.26, 0.70, s) * (1.0 - fU) * (1.0 - smoothstep(0.012, 0.03, fPx)); if (sk > 0.0) { float sx = vWin.x / 0.085, si = floor(sx), sf = sx - si, sr = m3dH(vec2(si, floor(fP.x * 0.7) + 3.0)), e1 = fPx * 0.8 / m3dFp.x + 0.001, ex = e1 / 0.085;
      float lit = smoothstep(0.012 - e1, 0.012 + e1, y) * (1.0 - smoothstep(0.044 - e1, 0.044 + e1, y)) * smoothstep(0.08 - ex, 0.08 + ex, sf) * (1.0 - smoothstep(0.92 - ex, 0.92 + ex, sf)) * step(0.16, sr); vec3 sc = sr < 0.46 ? vec3(1.0, 0.70, 0.36) : sr < 0.80 ? vec3(1.0, 0.84, 0.60) : sr < 0.90 ? vec3(0.40, 0.90, 0.82) : vec3(1.0, 0.42, 0.34);
      ${GLO ? `float gb = sk * step(0.16, sr) * (0.55 + 0.6 * fract(sr * 17.0)), gx = min(abs(sf - 0.5) * 2.0, 1.0), up = clamp((y - 0.012) / 0.032, 0.0, 1.0), goods = 1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.02, fPx)) * step(0.45, m3dH(vec2(floor(sx * 7.0), si))) * (1.0 - smoothstep(0.25, 0.42, up));   // (goods in the window; the light from over them, and a little of it on the wall above)
      fE += m3dHeat(sc, (0.35 + 1.0 * up * up + 0.35 * (1.0 - gx * gx)) * goods * gb * 1.05) * (0.78 * lit); m3dGs = max(m3dGs, 0.6 * gb * lit * up); fE += sc * (fA * 0.8 + 0.05) * (gb * (1.0 - lit) * exp(-max(y - 0.044, 0.0) / 0.026 - max(0.012 - y, 0.0) / 0.01) * ${(0.5 * GLO.K.spill).toFixed(3)}); }` : 'fE += sc * (sk * lit * (0.55 + 0.6 * fract(sr * 17.0)) * 0.46); }'}${FAST ? ' }' : ''}
    // from afar: a block's light on its roofs, by how much of it there is; whole blocks bright or quiet together
    if (fK > 0.0) { float gl = fC.r * (0.35 + 0.65 * fC.r) * (0.72 + 0.56 * m3dBr(fP.xz / 0.9 + 13.0));
    fE += (0.45 * fA + 0.06) * mix(${AMB}, ${GLD}, fC.r) * gl * fK * mix(0.30 + 0.70 * exp(-y / 0.45), 1.0, fU) * mix(0.72, 0.54, fU); } }
#elif defined(PAINT_TERRAIN)
  { vec2 bq = abs(fP.xz - vec2(${BOX[0] + BOX[2] / 2}.0, ${BOX[1] + BOX[2] / 2}.0)); float away = step(${BOX[2] / 2}.0, max(bq.x, bq.y)); if (away > 0.5 && m3dTw < 0.01) fC *= 0.0;   // (outside San Francisco only a town's own ground is lit, not the hills)
    if (m3dTw > 0.0) { float bk = smoothstep(90.0, 260.0, m3dFv.y) * away; if (bk > 0.0) { float clu = m3dN(fP.xz / 11.0 + 2.0) * 0.6 + m3dN(fP.xz / 4.1) * 0.4; fC.r = max(fC.r, m3dTw * bk * (0.25 + 0.55 * smoothstep(0.25, 0.75, clu))); fE += ${AMB} * (m3dTw * bk * fC.r * fC.r * 0.075); } }
    float gr = fC.r * (0.4 + 0.6 * fC.r), th = smoothstep(0.16, 0.95, fC.g) * smoothstep(0.02, 0.07, fPx);
    fE += ((0.5 * fA + 0.06) * ${AMB} * gr * 0.48 * fK + mix(${AMB}, ${GLD}, 0.75 * fBig) * vec3(0.96, 1.14, 0.80) * th * (0.30 + 0.70 * fBig) * (0.20 + 0.24 * smoothstep(80.0, 220.0, m3dFv.y))) * fU; diffuseColor.rgb *= 1.0 - 0.75 * min(th, 1.0) * fU;${GLO ? ' m3dGs = max(m3dGs, 0.3 * th * fBig * fU);' : ''} }
#elif defined(PAINT_FOLIAGE)
  fE += fA * ${GLD} * (0.10 + 0.9 * smoothstep(0.05, 0.5, fC.g)) * clamp(0.75 - 0.5 * fN.y, 0.0, 1.0) * 0.55;
#endif
#if defined(M3D_WIN) || defined(PAINT_TERRAIN)
  if (fSp > 0.0) { float on = clamp(fC.r * 0.75 + 0.18 * fBig, 0.0, 0.85) * (1.0 - 0.94 * m3dPz); ${FAST ? 'if (on + fwidth(on) > 0.0) ' : ''}{ float d = m3dDots(fP.xz + vec2(0.0, 0.7) * fP.y, fPx, on), h = m3dBr(fP.xz / 0.6 + 31.0); vec3 lc = h < 0.42 ? ${AMB} : h < 0.72 ? ${GLD} : vec3(1.0, 0.86, 0.62); fE += lc * d * fSp * (0.35 + 0.65 * fC.r) * 0.42;${GLO ? ' m3dGs = max(m3dGs, 0.8 * clamp(d * fSp, 0.0, 1.0));' : ''} } }
#endif
  fE *= 1.0 + 0.22 * smoothstep(0.030, 0.085, fPx) * (1.0 - smoothstep(0.12, 0.30, fPx)); totalEmissiveRadiance += fE * (1.08 * m3dFw.x) / (1.0 + 0.42 * fE.r);
  if (m3dFv.y > 40.0) { float fT = smoothstep(40.0, 115.0, m3dFv.y) * smoothstep(0.010, 0.030, fPx), fH = smoothstep(40.0, 130.0, m3dFv.y) * m3dFw.x;
#ifdef M3D_WIN
    vec3 pc = m3dPl; float pw = 1.0 - 0.6 * smoothstep(0.6, 2.0, vWin.y); fH *= 1.0 - 0.5 * smoothstep(0.5, 1.8, vWin.y);
#elif defined(PAINT_TERRAIN)
    vec3 pc = m3dGp; float pw = m3dGw;
#else
    vec3 pc = vec3(1.0); float pw = 0.0;
#endif
    vec3 hu = clamp(pc / max(dot(pc, ${LUM}), 1e-3), 0.0, 2.6); diffuseColor.rgb *= mix(vec3(1.0), hu, 0.34 * fT * pw); totalEmissiveRadiance += hu * (0.0085 * fT * pw);
    totalEmissiveRadiance += ${AIR} * (0.12 * fH * m3dGlo(fP) * (0.45 + 0.85 * fC.b)); }
  if (m3dFv.w < 1.0) { diffuseColor.rgb = mix(fA, diffuseColor.rgb, m3dFv.w); totalEmissiveRadiance = mix(fE0, totalEmissiveRadiance, m3dFv.w); }
}
#endif
`;
  // ---- day, from afar: San Francisco's buildings. Roofs from one small palette, their contrast with the ground falling away; walls a step deeper on the shaded side ----
  const DAYF = !D ? '' : `
#if defined(STANDARD) && defined(M3D_WIN)
if (m3dFw.z > 0.0 && length(vViewPosition) * m3dFv.x > 0.007) { vec3 fP = m3dWorld(-vViewPosition), fN = (vec4(normal, 0.0) * viewMatrix).xyz; vec2 bq = abs(fP.xz - vec2(${BOX[0] + BOX[2] / 2}.0, ${BOX[1] + BOX[2] / 2}.0)); float fPx = length(vViewPosition) * m3dFv.x, fK = smoothstep(0.007, 0.030, fPx) * m3dFw.z * step(max(bq.x, bq.y), ${BOX[2] / 2}.0); if (fK > 0.0) {
  float up = smoothstep(0.45, 0.85, fN.y), low = 1.0 - smoothstep(0.30, 0.95, vWin.y), h = m3dH(floor(fP.xz / 0.55)); vec3 fA = diffuseColor.rgb, W3 = ${LUM}, own = m3dEase(m3dPl, fPx), pl = clamp(m3dPl / max(dot(m3dPl, W3), 1e-3), 0.0, 2.6), pa = clamp(fA / max(dot(fA, W3), 1e-3), 0.0, 2.0);
  vec3 roof = h < 0.42 ? vec3(0.66, 0.60, 0.52) : h < 0.70 ? vec3(0.50, 0.46, 0.42) : h < 0.87 ? vec3(0.60, 0.385, 0.285) : vec3(0.42, 0.445, 0.47); roof = mix(roof, vec3(0.57, 0.535, 0.485), 0.15 + 0.55 * smoothstep(0.018, 0.060, fPx)) * (0.88 + 0.24 * m3dBr(fP.xz / 2.6 + 9.0)) * mix(vec3(1.0), pa, 0.30); roof = mix(roof, fA, 0.15);
  roof = mix(roof * 1.12, own * (0.80 + 0.50 * h), mix(0.34, 0.62, smoothstep(0.026, 0.075, fPx))); vec3 wall = mix(mix(fA, vec3(0.55, 0.49, 0.42) * mix(vec3(1.0), pl, 0.25), 0.60), own * 0.95, 0.55);
  diffuseColor.rgb = mix(fA, mix(wall, roof, up), fK * low * 0.9); totalEmissiveRadiance *= 1.0 - 0.7 * fK * low;
  float sd = clamp(0.5 + 0.6 * (fN.z * 0.62 - fN.x * 0.78), 0.0, 1.0); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.50, 0.60, 0.86), vec3(1.22, 1.12, 0.95), sd), fK * (1.0 - up)); diffuseColor.rgb *= 1.0 - 0.22 * fK * (1.0 - up) * (1.0 - low) * exp(-max(vWin.y, 0.0) / 0.9); } }
#endif
`;
  // ---- the bay (js/map3d/paint.js, the water's shader: gp the point, sand, sn, F that shader's): by night downtown's glow over it; by day from afar one clean fall from the shore's green to the deep, the same everywhere ----
  const WATER = (!N ? '' : `
  if (m3dFv.w > 0.0 && m3dFv.y > 40.0) totalEmissiveRadiance += ${AIR} * (0.084 * m3dFv.w * m3dFw.x * smoothstep(40.0, 130.0, m3dFv.y) * m3dGlo(m3dWorld(-vViewPosition)));
`) + (!D ? '' : `
  if (m3dFw.z > 0.0 && m3dFv.y > 16.0) { float fw = smoothstep(16.0, 60.0, m3dFv.y) * (1.0 - sand) * m3dFw.z; vec3 ramp = mix(vec3(0.012, 0.115, 0.300), vec3(0.020, 0.250, 0.430), smoothstep(0.02, 0.40, sn)); ramp = mix(ramp, vec3(0.080, 0.500, 0.540), smoothstep(0.45, 0.95, sn)); diffuseColor.rgb = mix(diffuseColor.rgb, ramp * (1.0 - F), 0.62 * m3dFw.w * fw); }
`);
  // by day from afar a light haze towards the horizon, over land and sea alike
  const HAZE = !D ? '' : `
#if defined(STANDARD) && defined(USE_FOG)
if (m3dFw.z > 0.0 && m3dFv.y > 14.0) { float hd = length(vViewPosition) / max(m3dFv.y, 1.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.62, 0.74, 0.86), vec3(0.93, 0.70, 0.55), 0.75 * smoothstep(0.0, 0.32, m3d_k3.y)), 0.30 * m3dFw.z * smoothstep(1.25, 2.7, hd) * smoothstep(14.0, 45.0, m3dFv.y)); }
#endif
`;
  M3D.far = { N, D, F, W, R, px, ratio, TURN, texture, step, turn, redraw: null, COMMON, GROUND: GROUNDN + GROUNDD, NIGHTF, DAYF, WIN, NROAD, WATER, DOME, SKY, HAZE, GLASS: 'vec3(0.40, 0.47, 0.64)',   // (GLASS: what is left of the sky's shine in a dark window)
    // the night's own light: a cool moon low enough to give every building a lit side, a deep blue-violet sky for the rest
    MOON: { key: { c: '#bccaf0', i: 1.2, az: 292, el: 42 }, hemi: { sky: '#4d5c96', ground: '#80655f', i: 1.35 } },
    blur: () => { const a = Math.max(F.w, W.z); return 1 - a + a * Math.max(0.002, Math.min(1, (42 - F.y) / 22)); },   // (the miniature's focus, js/map3d/post.js: none from afar)
    lamp: () => 1 + 0.45 * F.w * (t => t * t * (3 - 2 * t))(cl((F.y - 20) / 70)) };   // (the least size of a lamp's point: a little larger from afar)
})();
