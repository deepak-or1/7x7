// Seven by Seven, the 3D map: the last stage of a frame. Loaded only when the 3D map is wanted (index.html), after three.js;
// js/map3d.js stands without it (no file, an old browser, ?m3d-post=off: the scene is drawn straight to the screen as before).
// With it the scene is drawn into a picture of its own, with its depths beside it, and one pass over the whole screen lays on it
// what no single building's shader can know:
//   contact shade (?m3d-ao=0 none): where a wall meets the ground or another wall, a soft violet shade, read from the depths at two
//     sizes (about 10 m, and 40 m or more as the view widens), so a house stands on its street and is not laid on it;
//   ink (?m3d-ink=0 none): a thin dark line along an outline (where the next thing is farther off) and along a sharp fold, fading
//     with distance, so far roofs do not turn to scribble;
//   focus (?m3d-focus=0 none): the miniature. What lies at the middle of the view stays sharp; what lies well in front of it or far
//     behind it softens a little, as in a photograph of a model (never so much that a skyline or the nearest house is lost). The sky
//     is never blurred;
//   glow (?m3d-glow=0 none): the brightest things spill a little light around them (a white wall in the sun, a window at night);
//   tone (?m3d-tone=0 none): a little more contrast and colour, warm lights and cool shade, the corners a touch darker.
// With the skyline's pop (?m3d-pop, js/map3d/paint.js PO; ?m3d-pop=0 none of these, no line of a shader changed) the same passes also carry:
//   the light along a tower's edges on the sun's side (by night the moon's), read with the ink; a breath of haze behind a near tower, by
//     how much farther off a thing lies than what stands round it (that distance rides in the glow's alpha, which its blur carries anyway);
//   the lit front in the water by night: a point of the water shows the lights of what stands above it on the screen, drawn down in columns
//     and broken by ripples that lie still on the water, so each column has the place and the colour of the towers over it. Each light is weighed by where it is, read from the
//     depths: how far off (a high one reaches farther), and whether water that rocks a little can turn it to the eye, and what is only pale, with no glow about it, is no light; a quay behind which we look lights the water before it a short way out
//     (?m3d-nightwater=old: neither, by its place on the screen alone).
// With no halo (?m3d-aura=mix the default, a or b, js/map3d/paint.js AU; ?m3d-aura=old none of this, no line of a shader changed) nothing here is laid along an outline or
//   round it but the ink: no light along the edges (an edge that stands out at us is still not inked), no haze behind a near tower, the glow only as the lamps come on (by
//   day its passes are not drawn at all), and what is soft with distance goes sharp within a few pixels of a nearer thing that is not, or the soft picture carried
//   that thing's own colour out past its edge: a pale fringe round a pale tower.
// By night in the Bay Area (js/map3d/glow.js; ?m3d-glow=old none of this, no line of a shader changed) the stage also lays a halo round every source of light and draws the lights out on the bay and on wet streets. The halo is worked out from the
//   scene's own picture at a quarter of the size, an eighth and a sixteenth, not from the stage's other passes, so it stays when the stage is given up (plain below): the frame is then the scene and its halo, laid on by the copy that puts it on the canvas.
// Each dial is a strength (1 as designed, 0 off, up to 2). Every zoom keeps what reads at it and loses what would be noise there:
//   close in (a street, a few blocks): all five as designed;
//   a district or the city from its edge: the ink has faded with distance (none on anything more than 40 map units off: thousands
//     of small boxes outlined are scribble), the contact shade has widened with the view (its larger ring is never less than a
//     fiftieth of the distance in focus, so it shades between towers and blocks, then between hills), and the focus does the most:
//     the far field softens, the middle of the view stays sharp and takes the eye;
//   the wide overview (the camera between 60 and 200 map units up, the heights over which the look's own contrast leaves,
//     js/map3d/paint.js): no ink and no focus (the map under the place names stays sharp), the shade at six tenths as relief, the
//     glow at six tenths, the tone at seven tenths.
// Under the fog bank the glow and the tone leave by the bank's strength, as the shade and the ink do: a city in fog keeps its cool grey.
// It runs at the governor's levels 0 and 1 only (js/map3d.js qSet) and is the first thing given up (after a phone's sharp frames), alone, before any step down
// (postDrop there: at the first slow judgement it goes and the level stays; ten good seconds bring it back once). It needs WebGL 2
// (a multisampled picture with a depth texture), and a device that cannot make that picture, or a shader of it, draws as before
// for the rest of the session.
// The picture holds the very bytes the screen would: three.js writes linear colour into a render target and display colour to the
// screen, and compiles a second set of every program for it. To have one set, and the same blending of the clouds and the haze in
// both, the renderer is told its output is linear and the one chunk that ends every shader (colorspace_fragment) does the display
// encoding itself; js/map3d.js then hands the two colours three.js would have encoded (the clear colour, the fog's) already encoded
// (enc below). Nothing of this happens when the stage is not made.
// On a touch screen of more than two pixels a point the canvas keeps the screen's full size and the scene's picture has two sizes (js/map3d.js SP): a light
// one while the map moves, every pass at that size and one more that enlarges the result onto the canvas, and a sharp one at the canvas's own size once the
// map rests. Each keeps its pictures, so going from one to the other makes nothing anew. The canvas is then made without antialiasing of its own (four
// samples a pixel of a full-size canvas are about 95 MB on such a phone, and nothing but a finished picture is laid on it); a frame without the stage is
// antialiased in a picture instead, and looks as it did (plain below).
// Defines window.M3D.post.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {};
  const qsv = k => { const m = new RegExp('[?&]m3d-' + k + '=([^&]*)').exec(location.search); return m ? m[1] : null; };
  const qn = (k, d) => { const v = qsv(k); return v != null && v !== '' && isFinite(+v) ? Math.min(2, Math.max(0, +v)) : d; };
  const K = { on: qsv('post') !== 'off', ao: qn('ao', 1), ink: qn('ink', 1), focus: qn('focus', 1), glow: qn('glow', 1), tone: qn('tone', 1) };
  const SFG = qsv('sfglitch') !== 'old';   // ?m3d-sfglitch=old: the dotted line where a sheet of the fog cuts a tree, as it was (FS_FOG)
  const GLI = qsv('glitch') !== 'old';   // ?m3d-glitch=old: the lights in the water as they were, of the ballpark's grass too, in scribbles
  const NWT = GLI && qsv('nightwater') !== 'old';   // ?m3d-nightwater=old: strokes of light all over the open water, even in size, and none by the ballpark's floodlights nor along the port's quay, as they were
  const N2 = NWT && qsv('night2') !== 'old';   // ?m3d-night2=old: those strokes also on low dry land, as they were
  const GLO = M3D.glow || null;
  const STREAK = { value: 0 };   // (while the scene is drawn: how much of the lamps' light in the water this stage will lay on it, 0 none, 1 whole; the water's own, js/map3d/paint.js WATER_R, gives way to it by as much)
  const VS = 'varying vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // what every pass that reads the depths shares: uCam = the camera's near and far, and the tangents of half its view across and up
  const DEPTH = `
uniform sampler2D tD; uniform vec4 uCam;
float zOf(float d) { return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }           // the distance along the view, in map units
float zAt(vec2 uv) { return zOf(texture2D(tD, uv).x); }
vec3 pAt(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uCam.zw * z, -z); }             // the point seen there, in the camera's frame
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 mid(vec2 uv, vec2 px) { return (floor(uv / px) + 0.5) * px; }   // the middle of the depth's pixel there: a depth belongs to the ray through that middle, and on ground seen nearly edge on half a pixel aside is a long way off`;
  // half size: the picture made smaller, and beside it (in alpha) the contact shade. For each point the surface's facing is read from
  // its four neighbours (on each axis the side that lies nearer in depth, so an outline does not bend it), then six points around it
  // at each of the two sizes: one that stands in front of the surface, and near enough, shades it. Every point is taken at the middle
  // of a pixel of the depths (mid above): read between pixels, flat water far off came out in stripes of shade
  const FS_HALF = `
uniform sampler2D tC; uniform vec2 uPx; uniform vec4 uAo; uniform vec3 uR;   // uPx: one pixel of the full picture; uAo: strength, pixels per (map unit / distance), the widest ring in pixels, a sharp frame's pixels for one of a light one's (1 else: a ring too small to show leaves at the same distance in both); uR: the two rings, in map units, and the distance in focus
varying vec2 vUv;${DEPTH}
float ring(vec2 uc, vec3 P, vec3 n, float r, float seed) {
  float px = r * uAo.y / max(-P.z, 0.01), k0 = smoothstep(1.0, 3.0, px / uAo.w), occ = 0.0; if (k0 <= 0.0) return 0.0; px = min(px, uAo.z);
  for (int i = 0; i < 6; i++) {
    float a = 6.2831853 * (float(i) + seed) / 6.0, k = 0.25 + 0.75 * (float(i) + 0.5) / 6.0; vec2 uv = mid(uc + vec2(cos(a), sin(a)) * px * k * uPx, uPx);
    vec3 v = pAt(uv, zAt(uv)) - P; float l = length(v) + 1e-6;
    occ += clamp((dot(n, v) - 0.12 * r) / l - 0.2, 0.0, 1.0) * (1.0 - smoothstep(r, r * 2.5, l));   // (it must stand clear of the surface, by an eighth of the ring: two layers laid almost on one another, the water and its wash, shade nothing)
  }
  return occ * k0 / 6.0;
}
void main() {
  vec3 c = 0.25 * (texture2D(tC, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tC, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tC, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tC, vUv + uPx * vec2(1.0, 1.0)).rgb);
  vec2 uc = mid(vUv + uPx * 0.25, uPx); float occ = 0.0, d0 = texture2D(tD, uc).x;
  if (uAo.x > 0.0 && d0 < 0.99999) {
    float z0 = zOf(d0); vec3 P = pAt(uc, z0); vec2 ox = vec2(uPx.x * 2.0, 0.0), oy = vec2(0.0, uPx.y * 2.0);
    float zl = zAt(uc - ox), zr = zAt(uc + ox), zd = zAt(uc - oy), zu = zAt(uc + oy);
    vec3 dx = abs(zr - z0) < abs(z0 - zl) ? pAt(uc + ox, zr) - P : P - pAt(uc - ox, zl), dy = abs(zu - z0) < abs(z0 - zd) ? pAt(uc + oy, zu) - P : P - pAt(uc - oy, zd);
    vec3 n = normalize(cross(dx, dy)); if (dot(n, P) > 0.0) n = -n;
    // (none far beyond the focus, nor on a surface seen nearly edge on, the far water toward the horizon above all: there the depths
    // are too coarse to tell which way it faces, and the shade came out in stripes)
    float s = ign(gl_FragCoord.xy), w = (1.0 - smoothstep(5.0, 10.0, z0 / uR.z)) * smoothstep(0.03, 0.12, dot(n, -normalize(P)));
    if (w > 0.0) occ = w * clamp(2.2 * ring(uc, P, n, uR.x, s) + 1.6 * ring(uc, P, n, uR.y, s + 0.5), 0.0, 1.0);
  }
  gl_FragColor = vec4(c, occ);
}`;
  // a blur along one axis (uDir: one step of it, in the source's own pixels; five readings stand for nine, each taken between two pixels)
  const FS_BLUR = `
uniform sampler2D tC; uniform vec2 uDir; varying vec2 vUv;
void main() { gl_FragColor = texture2D(tC, vUv) * 0.22702703 + (texture2D(tC, vUv + uDir * 1.38461538) + texture2D(tC, vUv - uDir * 1.38461538)) * 0.31621622 + (texture2D(tC, vUv + uDir * 3.23076923) + texture2D(tC, vUv - uDir * 3.23076923)) * 0.07027027; }`;
  // a narrower one (three readings for five): the half-size picture's, which is also the contact shade's own softening
  const FS_BLUR5 = `
uniform sampler2D tC; uniform vec2 uDir; varying vec2 vUv;
void main() { gl_FragColor = texture2D(tC, vUv) * 0.29411765 + (texture2D(tC, vUv + uDir * 1.33333333) + texture2D(tC, vUv - uDir * 1.33333333)) * 0.35294118; }`;
  // what glows: the brightest of the picture (before its blur, so a small window counts), the sky's own brightness mostly left out
  const FS_BRIGHT = P => `
uniform sampler2D tC; uniform vec2 uPx; uniform float uMid;${P ? ' uniform float uFd;' : ''} varying vec2 vUv;${DEPTH}
void main() {
  vec3 c = 0.25 * (texture2D(tC, vUv + uPx * vec2(-1.0, -1.0)).rgb + texture2D(tC, vUv + uPx * vec2(1.0, -1.0)).rgb + texture2D(tC, vUv + uPx * vec2(-1.0, 1.0)).rgb + texture2D(tC, vUv + uPx * vec2(1.0, 1.0)).rgb);
  gl_FragColor = vec4(c * smoothstep(mix(0.88, 0.40, uMid), mix(1.0, 0.85, uMid), dot(c, vec3(0.3, 0.59, 0.11))) * (texture2D(tD, vUv).x < 0.99999 ? 1.0 : 0.15), ${P ? 'clamp(log2(zAt(vUv) / uFd) * 0.25 + 0.375, 0.0, 1.0)' : '1.0'});
}`;
  // the ink, at the picture's full size: eight readings on a ring, each that lies clearly farther off counting toward an outline, so
  // the line is drawn on the nearer thing, fading inward, and the sky is never drawn on; a fold is where the surface turns sharply
  // between opposite readings. uInk: the ring in pixels, the picture's scale (see uT below; a sharp frame's: the light one's). It fades with distance
  // (the pop, P: with it, in green, the light along a tower's edges: on an outline where it looks towards the sun, all round where the sun stands behind, and on a fold that stands out at us, which is
  // then lit and not inked. uSun: the sun's way on the screen, how far it stands behind, 1 with any)
  const FS_INK = (P, A) => `
uniform vec2 uPx, uInk;${P ? ' uniform vec4 uSun;' : ''} varying vec2 vUv;${DEPTH}
float far(vec2 uv, float iz) { return smoothstep(0.035, 0.09, zAt(uv) * iz - 1.0); }
void main() {
  float d0 = texture2D(tD, vUv).x, ink = 0.0${P ? ', rim = 0.0, cv = 0.0' : ''};
  if (d0 < 0.99999) {
    float z0 = zOf(d0), iz = 1.0 / z0; vec2 ox = vec2(uPx.x * uInk.x, 0.0), oy = vec2(0.0, uPx.y * uInk.x), dg = uPx * uInk.x * 0.7071;
    float zl = zAt(vUv - ox), zr = zAt(vUv + ox), zd = zAt(vUv - oy), zu = zAt(vUv + oy);
    float n = smoothstep(0.035, 0.09, zl * iz - 1.0) + smoothstep(0.035, 0.09, zr * iz - 1.0) + smoothstep(0.035, 0.09, zd * iz - 1.0) + smoothstep(0.035, 0.09, zu * iz - 1.0)
      + far(vUv + dg, iz) + far(vUv - dg, iz) + far(vUv + dg * vec2(1.0, -1.0), iz) + far(vUv + dg * vec2(-1.0, 1.0), iz);
    float back = 1.0 - min(min(zl, zr), min(zd, zu)) * iz;
    vec3 P = pAt(vUv, z0), a = normalize(P - pAt(vUv - ox, zl)), b = normalize(pAt(vUv + ox, zr) - P), e = normalize(P - pAt(vUv - oy, zd)), f = normalize(pAt(vUv + oy, zu) - P);
    float fold = max(1.0 - dot(a, b), 1.0 - dot(e, f));
${P && A ? `    { float ah = 1.0 - dot(a, b), av = 1.0 - dot(e, f), near = 1.0 - smoothstep(0.02, 0.06, max(max(zl, zr), max(zd, zu)) * iz - 1.0); vec3 m = ah > av ? 0.5 * (pAt(vUv - ox, zl) + pAt(vUv + ox, zr)) : 0.5 * (pAt(vUv - oy, zd) + pAt(vUv + oy, zu));
      cv = step(length(P), length(m)) * smoothstep(0.25, 0.7, fold) * near; }
` : P ? `    if (uSun.w > 0.0) { float fade = 1.0 - smoothstep(9.0, 46.0, z0 / uInk.y), ur = far(vUv + dg, iz), dl = far(vUv - dg, iz), dr = far(vUv + dg * vec2(1.0, -1.0), iz), ul = far(vUv + dg * vec2(-1.0, 1.0), iz);
      vec2 g = vec2(far(vUv + ox, iz) - far(vUv - ox, iz), far(vUv + oy, iz) - far(vUv - oy, iz)) + 0.7071 * vec2(ur - dl + dr - ul, ur - dl - dr + ul); float gl = length(g);
      if (gl > 0.05) rim = min(1.0, gl / 2.0) * clamp(max(0.0, dot(g / gl, uSun.xy)) + 0.45 * uSun.z * smoothstep(-0.5, 0.3, g.y / gl), 0.0, 1.0);
      float ah = 1.0 - dot(a, b), av = 1.0 - dot(e, f), near = 1.0 - smoothstep(0.02, 0.06, max(max(zl, zr), max(zd, zu)) * iz - 1.0); vec3 m = ah > av ? 0.5 * (pAt(vUv - ox, zl) + pAt(vUv + ox, zr)) : 0.5 * (pAt(vUv - oy, zd) + pAt(vUv + oy, zu));
      cv = step(length(P), length(m)) * smoothstep(0.25, 0.7, fold) * near; rim = max(rim, 0.42 * cv) * fade; }
` : ''}    ink = max(min(1.0, n / 3.0), 0.6 * smoothstep(0.3, 0.8, fold) * (1.0 - smoothstep(0.02, 0.05, back)) * (1.0 - min(1.0, n))) * (1.0 - smoothstep(6.0, 40.0, z0 / uInk.y));${P ? ' ink *= 1.0 - cv;' : ''}
  }
  gl_FragColor = vec4(ink, ${P ? 'rim, 0.0' : 'ink, ink'}, 1.0);
}`;
  // the screen. uK: the strengths of shade, ink, focus, glow; uT: tone, the distance in focus, a sharp frame's pixels for one of a light one's (1 else), the picture's scale (its height
  // against a phone's 1688, so a line's width and fading hold on every screen); uF: the scene's haze, where it begins and where it is
  // whole, and what the fog bank leaves (1 with none). The shade and the ink are laid on the finished picture, haze and all, so each
  // is given only as much as the haze leaves of the thing itself: what the haze has taken is neither outlined nor shaded, and under
  // the bank (drawn without depths: where it lies cannot be told here) both go by its strength
  // (the pop, P: uRim: the edge light's colour, how strong; uHz: the haze's, how much; uW: how strong the lights stand in the water, the height under which a point is water; uV: from the camera's frame to the world)
  // The fog bank's sheets (js/map3d/air.js fog) are cut by whatever stands through them, and the cut was a hard level line: here, where the depths are known, what stands just over a
  // sheet keeps as much of that sheet's fog as it has at the cut, less and less up to the next sheet, so the bank thins upwards; seen from under a sheet it is what hangs just below it, for
  // what is over it is seen through the sheet and has its fog already. uFgH: the sheets' height; uFgY: how high each lies over it (its share of uK is 1 - 0.14 k); uFgS: the camera's side of
  // each, 1 above, -1 below; uFgP: seconds, strength (0: no part of the bank in the view, or none), the haze's two ends; uFgV: how far heights are stretched, the camera
  const FOGCUT = `
uniform sampler2D uFgM, uFgN, uFgH; uniform vec4 uFgB, uFgQ, uFgY, uFgP, uFgV, uFgS; uniform vec3 uFgC;
${SFG ? 'float fgSeam = 0.0;\n' : ''}vec4 fogCut(vec3 w, float ft, float px) {   // (the fog to lay over the point, and how much of the point's own colour is left; ft: how much height the pixel spans, for where a sheet covers only a part of it; px: how much ground, for the level the noise is read at: its own guess, between two pixels, is wrong along every outline)
  vec4 c = vec4(0.0, 0.0, 0.0, 1.0);
  vec2 p = w.xz, u = (p - uFgB.xy) * uFgB.zw; if (u.x <= 0.0 || u.y <= 0.0 || u.x >= 1.0 || u.y >= 1.0) return c;
  float m = textureLod(uFgM, u, 0.0).r, l = log2(max(px, 1e-5) * 256.0); if (m < 0.01) return c;
  vec2 g = (p - uFgQ.xy) * uFgQ.zw, f = fract(g); ivec2 i = ivec2(floor(g)); float hb = texelFetch(uFgH, i + ivec2(1, 0), 0).r, hc = texelFetch(uFgH, i + ivec2(0, 1), 0).r;   // (on the sheet's own triangles)
  float h = w.y / uFgV.x - (f.x + f.y < 1.0 ? hb * f.x + hc * f.y + texelFetch(uFgH, i, 0).r * (1.0 - f.x - f.y) : hc * (1.0 - f.x) + hb * (1.0 - f.y) + texelFetch(uFgH, i + 1, 0).r * (f.x + f.y - 1.0));
  for (int k = 0; k < 4; k++) { float y = uFgY[k], sd = uFgS[k] < 0.0 ? -1.0 : 1.0, up = sd < 0.0 ? (k > 0 ? y - uFgY[k - 1] : y) : k < 3 && uFgY[k + 1] > y ? uFgY[k + 1] - y : 0.5, d = sd * (h - y) / max(up, 0.05), cv = clamp(0.62 + sd * (h - y) / ft, 0.0, 1.0);${SFG ? ' bool out0 = cv <= 0.0 || d >= 1.0; if (y < 0.0 || out0 && abs(h - y) >= 1.4 * ft) continue;' : ' if (y < 0.0 || cv <= 0.0 || d >= 1.0) continue;'}
    vec2 o = vec2(float(k) * 0.37, float(k) * 0.61); float uA = 1.0 - float(k) * 0.14, uT = uFgP.x;
    float n = textureLod(uFgN, p * 0.0125 + o - uT * vec2(0.0105, 0.003), l - 6.3).b * 0.62 + textureLod(uFgN, p * 0.034 + o.yx - uT * vec2(0.021, 0.011), l - 4.9).a * 0.38;
    float a = smoothstep(0.46, 0.92, m * (0.14 + n * 1.36)) * uFgP.y * uA * (1.0 - smoothstep(uFgP.z, uFgP.w, distance(uFgV.yzw, w))) * abs(uFgS[k]);${SFG ? ' if (abs(h - y) < 1.4 * ft) fgSeam = max(fgSeam, smoothstep(0.02, 0.12, a)); if (out0) continue;   // (the seam only as far as there is fog on it: none where the sheet is clear)' : ''}
    vec3 fc = sRGBTransferOETF(vec4(uFgC * mix(m3d_fsh, vec3(1.0), smoothstep(0.3, 0.85, n) * (0.5 + 0.5 * uA)), 1.0)).rgb;
    float t = clamp(a * 0.67, 0.0, 1.0) * (1.0 - max(d, 0.0)) * cv; c = vec4(mix(c.rgb, fc, t), c.a * (1.0 - t)); }
  return c;
}`;
  // the picture with that fog laid on, before anything else is read from it (its blurs above all: laid after them the cut stood sharp on a soft tree). Drawn only where some of the bank is in the view
  const FS_FOG = () => `
uniform sampler2D tC; uniform vec2 uPx; uniform mat4 uV; varying vec2 vUv;${DEPTH}
${M3D.paint.FOGH}${FOGCUT}
void main() {
  vec4 c = texture2D(tC, vUv); float d0 = texture2D(tD, vUv).x, z0 = zOf(d0); gl_FragColor = c; if (d0 >= 0.99999) return;
  vec3 w = (uV * vec4(pAt(vUv, z0), 1.0)).xyz, wn = w; vec2 fu = abs((w.xz - uFgB.xy) * uFgB.zw - 0.5); if (max(fu.x, fu.y) >= 0.5) return;
  vec2 q = vec2(1e9), e = vec2(0.0); float tz = 0.02 * z0, far = tz, fp = z0 * uCam.w * uPx.y * 2.0;
  for (int i = 0; i < 4; i++) { vec2 o = uPx * vec2(i == 0 ? 1.0 : i == 1 ? -1.0 : 0.0, i == 2 ? 1.0 : i == 3 ? -1.0 : 0.0); float z = zAt(vUv + o), dz = abs(z - z0); vec3 n = (uV * vec4(pAt(vUv + o, z), 1.0)).xyz; if (dz <= tz) { if (i < 2) q.x = min(q.x, abs(n.y - w.y)); else q.y = min(q.y, abs(n.y - w.y)); } if (dz > far) { far = dz; e = o; wn = n; } }
  float ft = clamp((q.x < 1e8 ? q.x : 0.0) + (q.y < 1e8 ? q.y : 0.0), 0.5 * fp, 16.0 * fp) / uFgV.x; vec4 fg = fogCut(w, ft, fp);${SFG ? ' float seam = fgSeam;' : ''}
  // a pixel on an outline holds the colours of two things and the depth of one: how much of the other is in it is read from the colours on either side, and it takes the fog of both by their shares, or outlines came out dotted
  if (e != vec2(0.0)) { vec3 a = texture2D(tC, vUv - e).rgb, b = texture2D(tC, vUv + e).rgb - a; fg = mix(fg, fogCut(wn, ft, fp), clamp(dot(c.rgb - a, b) / max(dot(b, b), 1e-4), 0.0, 1.0)); }
  gl_FragColor.rgb = c.rgb * fg.a + fg.rgb;${SFG ? `
  // (on the cut itself how much of the pixel the sheet covers is only guessed, and the guess left a dotted line, light on one side of a tree and dark on the other: there the picture just over the cut and just under it, half and half)
  if (seam > 0.0) { vec2 g = vec2((uV * vec4(pAt(vUv + uPx * vec2(1.0, 0.0), zAt(vUv + uPx * vec2(1.0, 0.0))), 1.0)).y - (uV * vec4(pAt(vUv - uPx * vec2(1.0, 0.0), zAt(vUv - uPx * vec2(1.0, 0.0))), 1.0)).y, (uV * vec4(pAt(vUv + uPx * vec2(0.0, 1.0), zAt(vUv + uPx * vec2(0.0, 1.0))), 1.0)).y - (uV * vec4(pAt(vUv - uPx * vec2(0.0, 1.0), zAt(vUv - uPx * vec2(0.0, 1.0))), 1.0)).y);
    float gl = length(g), n = 0.0; vec3 s = vec3(0.0); if (gl > 1e-7) { g *= 2.0 / gl; for (int i = 0; i < 2; i++) { vec2 v = vUv + uPx * g * (i == 0 ? 1.0 : -1.0); float z = zAt(v); if (abs(z - z0) > 2.0 * tz) continue; vec4 f = fogCut((uV * vec4(pAt(v, z), 1.0)).xyz, ft, fp); s += texture2D(tC, v).rgb * f.a + f.rgb; n += 1.0; } if (n > 1.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, s * 0.5, seam); } }` : ''}
}`;
  // whether any part of the bank stands in the view, near enough for its sheets to show (js/map3d/air.js tiles: its ground in squares, each with its lowest and highest), and the camera's side of
  // each sheet, told from the sheets' height under it (over their edge: at the nearest)
  function fogSeen(THREE, F, camera, vex, S) { const Z = F.seen || (F.seen = { f: new THREE.Frustum(), m: new THREE.Matrix4(), b: new THREE.Box3() }), e = camera.matrixWorld.elements, end = F.U.uHaze.value.y, top = Math.max.apply(null, F.offsets) + 0.5;
    Z.f.setFromProjectionMatrix(Z.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let on = false;
    for (const t of F.tiles) { Z.b.min.set(t[0], t[4] * vex, t[1]); Z.b.max.set(t[2], (t[5] + top) * vex, t[3]); if (Math.hypot(Math.max(t[0] - e[12], 0, e[12] - t[2]), Math.max(t[1] - e[14], 0, e[14] - t[3])) < end && Z.f.intersectsBox(Z.b)) { on = true; break; } }
    if (!on) return false; const I = F.ht.image, gx = Math.min(I.width - 1.001, Math.max(0, (e[12] - F.hb.x) * F.hb.z)), gz = Math.min(I.height - 1.001, Math.max(0, (e[14] - F.hb.y) * F.hb.w)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, H = I.data, k = j * I.width + i, b = H[k + 1], c = H[k + I.width];
    const h = e[13] / vex - (u + v < 1 ? b * u + c * v + H[k] * (1 - u - v) : c * (1 - u) + b * (1 - v) + H[k + I.width + 1] * (u + v - 1)); S.fromArray([0, 1, 2, 3].map(q => q < F.offsets.length ? Math.min(1, Math.max(-1, (h - F.offsets[q]) / 0.1)) : 1)); return true; }
  // Two finer things of the lights in the water (none of them with ?m3d-night2=old). From afar (fa) each of the six readings up the screen but the lowest takes the brightest of three places (four in the cove), the others a little further up and to one side, or a row of lamps high over the water, as
  // along the Bay Bridge's cables by its tower, fell between the readings and left the water under it dark; and where that light is a white lamp's, its distance is the nearest thing's just over or under it, the lamp on its cable and not the city behind: a thing that stands clear of the water, not the water itself, and no nearer to us than the stroke. A lamp that is nearer, on a bridge we look over at the water beyond, gives that water no more than the first place alone did (e0). In the ballpark's cove (cv), where the whole
  // quay is so bright that every stroke was drawn whole, the strokes gather (there alone: not in the harbour behind the breakwater, nor in the creek behind the bridge): cn is how much the point has a lamp over it, by the glow in its column (pk) and how far off it stands for its height, the floodlights by a stronger glow than the promenade's lamps
  const COL2 = [`if (col) { float b = -1.0, t0 = t; int nk = cv > 0.0 ? 4 : fa > 0.0 && i > 0 ? 3 : 1; for (int k = 0; k < nk; k++) { float s = t0 + float(k) / (6.0 * float(nk)); vec2 v = vec2(clamp(m.x + (k > 0 ? 0.08 * fa * (fract(n0.x * 5.3 + float(i * 3 + k) * 0.618) - 0.5) : 0.0), 0.0, 1.0), m.y + 0.004 + R * (0.3 * s + 0.7 * s * s)); if (v.y > 1.0) break; vec3 g1 = texture2D(tE, v).rgb, g2 = g1; if (cv > 0.0) g2 += cv * texture2D(tG, v).rgb; float e = dot(g2, vec3(1.0)); if (k > 0) e *= max(fa, cv); if (k == 0) e0 = e; if (e > b) { b = e + 0.02; u = v; t = s; ge = g1; } } pk = (b - 0.02) * 0.155 * ls; e0 = min(1.0, e0 / max(b - 0.02, 1e-3)); if (b < 0.0) continue; }`,
    `if (col && fa > 0.0 && gl.b > 0.03 && gl.b > gl.r - 0.01) { float z1 = zl, ds = distance(S, uV[3].xz); bool nr = false; for (int k = -1; k < 2; k++) { vec2 v = u + vec2(0.0, float(k) * 0.009); float z = k == 0 ? zl : zAt(v); vec3 W = (uV * vec4(pAt(v, z), 1.0)).xyz; if (z <= z1 && W.y > 2.0 * uW.y + 0.02) { if (distance(W.xz, uV[3].xz) > ds) z1 = z; else nr = true; } } zl = mix(zl, z1, fa); if (nr) { float h = mix(1.0, e0, fa); gl *= h; lt *= h; } } `,
    ` if (cv > 0.0) { float rc = 0.6 + 4.0 * y; cn = max(cn, mix(smoothstep(0.12, 0.3, pk), smoothstep(0.12, 0.6, pk), smoothstep(0.08, 0.2, y)) * exp(-dd / (rc * rc))); }`];
  // Round the Bay Bridge's east tower, whose two cables of white lamps hang low and close together, every stroke for hundreds of metres met several of them (wn) and was drawn whole: a field of white flakes. East of Yerba Buena a cold light counts for
  // much less, so that strokes stand under the lamps in short broken columns, blue as they are along the west span (S: the stroke's middle; map units). ?m3d-ebfix=old: as it was
  const EBW = M3D.land && M3D.land.EB && !/[?&]m3d-ebfix=old(?:&|$)/.test(location.search) ? '\n        { float eb = smoothstep(464.0, 467.5, S.x) * (1.0 - smoothstep(492.0, 498.0, S.x)) * smoothstep(804.0, 809.0, S.y) * (1.0 - smoothstep(828.0, 833.0, S.y)) * smoothstep(-0.05, 0.1, (w.b - w.r) / max(max(w.r, w.b), 1e-4)); w *= mix(vec3(1.0), vec3(0.15, 0.19, 0.235), eb); }' : '';
  const FS_OUT = (P, A) => `
uniform sampler2D tC, tH, tQ, tG, tE, tK; uniform vec2 uPx; uniform vec4 uK, uT; uniform vec3 uF;${P ? `
uniform vec4 uRim, uHz; uniform vec2 uW; uniform mat4 uV;${GLO ? '\n' + GLO.HALO : ''}${M3D.tunnels ? '\n' + M3D.tunnels.HOLE : ''}${M3D.land && M3D.land.EB ? ' uniform vec4 uEb;' : ''}${NWT ? '\n' + M3D.paint.STN : GLI ? '\n' + M3D.paint.DAB : ''}
float wh(vec2 p) { vec2 i = floor(p), f = p - i; i = mod(i, 289.0); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9898, 78.233)), dot(i + vec2(1.0, 0.0), vec2(12.9898, 78.233)), dot(i + vec2(0.0, 1.0), vec2(12.9898, 78.233)), dot(i + vec2(1.0, 1.0), vec2(12.9898, 78.233)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }` : ''}
varying vec2 vUv;${DEPTH}
void main() {
  ${N2 ? 'vec4 c4 = texture2D(tC, vUv); vec3 c = c4.rgb;' : 'vec3 c = texture2D(tC, vUv).rgb;'} float d0 = texture2D(tD, vUv).x, scene = d0 < 0.99999 ? 1.0 : 0.0, z0 = zOf(d0), clear = (1.0 - smoothstep(uF.x, uF.y, z0)) * uF.z;
  if (uK.y > 0.0) {   // (the ink, read a little wide so its line is as smooth as the picture's own edges)
    vec2 o = uPx * 0.75; float ink = 0.25 * (texture2D(tK, vUv + o).r + texture2D(tK, vUv - o).r + texture2D(tK, vUv + o * vec2(1.0, -1.0)).r + texture2D(tK, vUv + o * vec2(-1.0, 1.0)).r);
${P && !A ? `    float rm = min(0.92, 0.25 * (texture2D(tK, vUv + o).g + texture2D(tK, vUv - o).g + texture2D(tK, vUv + o * vec2(1.0, -1.0)).g + texture2D(tK, vUv + o * vec2(-1.0, 1.0)).g) * uRim.w * clear); ink *= 1.0 - rm;
` : ''}    c *= 1.0 - 0.6 * uK.y * ink * clear * (1.0 - vec3(0.22, 0.2, 0.34));${P && !A ? ' c = mix(c, max(c, uRim.rgb), rm);' : ''}
  }
  vec4 h = texture2D(tH, vUv);
  if (uK.z > 0.0) {
    // (how far out of focus, in doublings of the distance; never more than gently, so a far skyline is soft but whole and the nearest
    // house is still a house: two blurs of the picture, about 2.5 and 5 pixels of a phone's screen wide, one faded into the next)
    float ${A ? 'zq = z0; if (z0 > uT.y * 1.6 && scene > 0.5) { vec2 r = uPx * uT.z * 8.0, s = uPx * uT.z * 4.5; float n1 = min(min(zAt(vUv + s), zAt(vUv - s)), min(zAt(vUv + s * vec2(1.0, -1.0)), zAt(vUv + s * vec2(-1.0, 1.0)))), n2 = min(min(zAt(vUv + vec2(r.x, 0.0)), zAt(vUv - vec2(r.x, 0.0))), min(zAt(vUv + vec2(0.0, r.y)), zAt(vUv - vec2(0.0, r.y))));\n      zq = max(uT.y, min(min(z0, n1), sqrt(z0 * min(z0, max(uT.y, n2))))); }   // (as soft as the nearest thing within the blur\'s reach, half way to it in the outer part of that reach, so the ground goes from soft to sharp in two steps. The reach is a fixed number of a light frame\'s pixels, uT.z, as the blur itself is: not a share of the screen\'s height)\n    float lg = log2(zq / uT.y)' : 'lg = log2(z0 / uT.y)'}, t = 2.0 * (lg > 0.0 ? 0.55 * smoothstep(0.7, 3.0, lg) : 0.65 * smoothstep(0.7, 2.6, -lg)) * scene * uK.z;
    c = t < 1.0 ? mix(c, h.rgb, t) : mix(h.rgb, texture2D(tQ, vUv).rgb, t - 1.0);
  }
  c *= 1.0 - 0.7 * uK.x * h.a * scene * clear * (1.0 - vec3(0.40, 0.36, 0.60));
  if (uK.w > 0.0) c += uK.w * (0.12 * texture2D(tG, vUv).rgb + 0.10 * texture2D(tE, vUv).rgb);
${P ? `${A ? '' : `  if (scene > 0.5 && uHz.w > 0.0) { float lz = clamp(log2(z0 / uT.y) * 0.25 + 0.375, 0.0, 1.0), nb = 0.45 * texture2D(tG, vUv).a + 0.55 * texture2D(tE, vUv).a; c += clamp((uHz.rgb - c) * uHz.w * smoothstep(0.004, 0.085, lz - nb) * (1.0 - 0.85 * smoothstep(1.6, 2.8, z0 / uT.y)) * uF.z, -0.13, 0.13); }
`}  if (uW.x > 0.0) { vec3 P = (uV * vec4(pAt(vUv, z0), 1.0)).xyz; float wet = scene > 0.5 ? (1.0 - smoothstep(uW.y, uW.y * 1.6, abs(P.y))) * (1.0 - smoothstep(0.15, 0.4, fwidth(P.y) / max(z0 * uCam.w * uPx.y * 2.0, 1e-5))) : 0.0;   // (flat and at the water's height: not the foot of a pier)${M3D.tunnels ? '\n    if (wet > 0.0 && tnHole(P)) wet = 0.0;   // (nor a road that goes down through that height into a tube: js/map3d/tunnels.js)' : ''}
${N2 ? `    if (wet > 0.0) wet *= 1.0 - smoothstep(${GLO ? '0.8 - 0.38 * uGw.w, 1.0 - 0.40 * uGw.w' : '0.8, 1.0'}, c4.a);   // (and water: low land lies as level, a few metres up, which from afar is the same height; the water leaves its mark in the picture's alpha, mark below)
` : ''}    if (wet > 0.0) {   // (the lights in the water: the softened picture, less the night's own blue and nothing of the sky, read at six heights over the point, each band of ripples at a height a little of its own, so a window is drawn out and not repeated)
${NWT ? `      vec3 e = P - uV[3].xyz; float fc = clamp(abs(e.y) / length(e), 0.03, 1.0), pc = z0 * uCam.w * uPx.y * 2.0 * uT.z; vec2 n0; vec4 st = m3dStn(uV[3].xz + e.xz * uV[3].y / max(-e.y, 1e-3), normalize(uV[0].xz), pc / fc, fc, n0);   // (pc: how much of the world a pixel covers, a light frame's pixel in a sharp one too; fc: the sine of the look down. The strokes lie where the ray meets the water's own level, not at the depth drawn there: Oakland's water is drawn a little nearer than it is, by the view, and its strokes slid a pixel or three as the map moved)
      vec2 S = st.zw; float ls = length(vec3(S.x - uV[3].x, uV[3].y, S.y - uV[3].z)), fa = smoothstep(11.0, 17.0, ls), gu = mix(0.18, 0.5, fa) + mix(1.82, 1.5, fa) * smoothstep(0.36 - 0.11 * fa, 0.64 - 0.11 * fa, 0.6 * wh(S * vec2(1.7, 2.1)) + 0.4 * wh(S * 5.3 + 5.0));   // (S: the stroke's middle, on the water; ls: how far off it is; gu: patches of broken water and calm ones, the calm ones filled in from afar, where they would only thin a lit front's light; a point no light could reach goes no further)
      if (st.x - (1.0 - smoothstep(0.0, 0.45, gu - 0.08 - 0.36 * n0.x)) * st.y > -0.5) { vec3 sv = (vec3(S.x, 0.0, S.y) - uV[3].xyz) * mat3(uV); vec2 m = 0.5 - 0.5 * sv.xy / (sv.z * uCam.zw); pc = -sv.z * uCam.w * uPx.y * 2.0 * uT.z; fc = clamp(uV[3].y / ls, 0.03, 1.0); vec3 V = normalize(vec3(uV[3].x - S.x, uV[3].y, uV[3].z - S.y)), w = vec3(0.0), q = vec3(0.0), g = vec3(0.0)${N2 ? ', ge = vec3(0.0)' : ''}; float R = min(0.5, (5.5 * fc + 1.7 * sqrt(1.0 - fc * fc)) / pc * uPx.y * uT.z), ks = clamp(ls / 14.0, 0.62, 1.4), sd = 1.0, wn = 0.0, gn = 0.0${N2 ? ', cn = 0.0, pk = 0.0, e0 = 0.0, cv = (1.0 - smoothstep(1.3, 1.9, distance(S, vec2(450.0, 849.3)))) * step(848.42, S.y) * step(0.0, dot(S - vec2(448.933, 849.473), vec2(0.845, -0.535))) * (1.0 - fa)' : ''};   // (ks: how far the quay's light goes, less from near by, where a few steps are half the picture)
        for (int i = 0; i < 9; i++) { bool col = i < 6; vec2 u; float t = (float(i) + n0.y) / 6.0;
          ${N2 ? COL2[0] : 'if (col) u = vec2(clamp(m.x, 0.0, 1.0), m.y + 0.004 + R * (0.3 * t + 0.7 * t * t));'} else { if (i == 6) { vec3 o = w + q; sd = 1.0 - smoothstep(0.15, 0.45, max(max(o.r, o.g), o.b)); if (sd <= 0.0) break; } float a = -3.1416 * fract(n0.x + float(i) / 3.0), j = float(i - 6) + n0.y; u = m + vec2(cos(a), sin(a) * max(fc, 0.12)) * ks * (0.04 + 0.2 * j * j) / pc * uPx * uT.z; }   // (six readings up the screen, for the lights that stand behind the water, at the screen's side when a stroke cut by it has its middle beyond; three beside and below, for a lit quay we look over, and none where the column has light enough)
          if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) continue; ${N2 ? 'if (!col) ge = texture2D(tE, u).rgb; ' : ''}vec3 lp = texture2D(tQ, u).rgb, gl = 1.25 * ${N2 ? 'ge' : 'texture2D(tE, u).rgb'};
          vec3 lt = max(max(lp - vec3(0.23, 0.23, 0.32), 0.0) * mix(0.12 + 0.88 * smoothstep(0.02, 0.1, gl.g), 1.0, smoothstep(-0.02, 0.06, max(lp.r, lp.g) - lp.b)) + gl, 8.0 * clamp(min(lp.r - 0.95 * lp.b + 0.03, 0.7 * lp.g - 0.1), 0.0, 0.05) * vec3(1.0, 0.58, 0.24)); lt += max(lt.g - max(lt.r, lt.b), 0.0) * vec3(3.0, 1.6, 2.6); lt.r = min(lt.r, 0.04 + 2.4 * lt.g); lt.b = min(lt.b, max(1.25 * lt.g - max(lt.r - lt.g, 0.0), 0.0)); float lm = max(max(lt.r, lt.g), lt.b); if (lm < 0.02) continue; lt /= 1.0 + 2.4 * lm;   // (its light: the softened picture less the night's own blue, and the glow; a thing that is only pale and blue, with no glow about it, is no lamp: a white hull, a bridge's steel; a floodlit lawn's green as pale light, a street's pink and a beacon's red held back, a bright lamp held in so that no stroke is lit by one alone; the depth is not read where there is none)
          float zl = zAt(u); ${N2 ? COL2[1] : ''}if (zl > 0.9 * uCam.y) continue; vec3 L = (uV * vec4(pAt(u, zl), 1.0)).xyz; L.xz -= S; float dd = dot(L.xz, L.xz), y = clamp(L.y, 0.0, 1.2), wr = smoothstep(-0.02, 0.06, lt.r - lt.b), r, f;   // (L: what stands there, seen from the stroke; wr: how warm its light is)
          if (col) { gl.g = min(gl.g, 0.5 * (gl.r + gl.b) + 0.02); q += gl * (12.6 * (1.0 - t) * (1.0 - t) / (1.0 + 4.0 * max(gl.r, gl.b))); vec3 H = V + normalize(vec3(L.x, max(L.y, 0.0), L.z) + 1e-4); r = min(1.5 + fa + (20.0 + 4.0 * fa) * y, 6.6) * mix(0.45, 1.0, wr); r *= r; f = exp(-3.5 * dot(H.xz, H.xz) / (H.y * H.y + 1e-4) - dd * dd / (r * r)); wn += f; w += f * lt;${N2 ? COL2[2] : ''} }
          else { r = ks * (1.2 + 3.5 * y); f = exp(-dd / (r * r)); gn += f; g += f * sd * min(1.0, 0.3 + 0.7 * wr + 2.0 * gl.b) * (0.4 * lt + 0.8 * max(lt.r, lt.b) * mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.62, 0.28), wr)); } }   // (q: a lamp's glow by its place on the screen, soon spent, for behind a thin lamp the depth is another's; w: the rest by how far the water must tilt to show it, and how far off it is for its height, whole within its reach and soon nothing past it, a cold light's reach half a warm one's; g: the quay's)
        w = w * min(4.0, 0.8 + 3.4 * wn) + q + g * gn * gn * 3.0;   // (wn, gn: in how many of the readings there was a light: a stroke that met one lamp far off by chance stays dark; else such strokes stand alone in the open water)${M3D.land && M3D.land.EB ? '\n        if (uEb.x > .5 && P.x > 527. && P.x < 536. && P.z > 823. && P.z < 833.) w = mix(w, dot(w, vec3(.45)) * vec3(1., .62, .26), .8) * .4;   // (Lake Merritt: the lamps round its shore, gold and quiet)' : ''}${EBW}
        float wm = max(max(w.r, w.g), w.b), wa = 1.0 - exp(-2.0 * wm * uW.x), on = wa * (0.55 + 0.45 * wa) * gu${N2 ? ' * mix(1.0, 0.2 + 1.1 * cn, cv)' : ''}, k = smoothstep(0.0, 0.45, on - 0.08 - 0.36 * n0.x); w /= max(wm, 1e-4); w.g = clamp(w.g, 0.42 * w.r, 0.5 * (w.r + w.b) + 0.04);   // (on: how much of the stroke is drawn, none under a level of its own: many and long under a lamp, none far off)
        c = mix(c, mix(w, sqrt(w), 0.65 * wa), clamp(st.x - (1.0 - k) * st.y + 0.5, 0.0, 1.0) * min(1.0, 1.5 * wa) * 0.9 * step(0.01, k) * wet * uF.z * clear); }
    } }` : GLI ? `      vec3 e = P - uV[3].xyz; float fc = clamp(abs(e.y) / length(e), 0.03, 1.0), px = z0 * uCam.w * uPx.y * 2.0 * uT.z / fc, R = mix(0.55, 0.32, smoothstep(0.15, 0.8, fc));   // (px: how much of the water a pixel covers, away from us, a light frame's pixel in a sharp one too, so the strokes are the same at rest as moving; fc: the sine of the look down; R: how far down the screen a light reaches)
      vec4 st = m3dStk(P.xz, normalize(uV[0].xz), px, fc); vec3 w = vec3(0.0); float k = 1.0;   // (the lights in the water: the softened picture and its glow, less the night's own blue, a lit lawn's green as pale light, and nothing of the sky, read at six heights over the middle of the stroke, each stroke at heights a little of its own: so a lamp stands in a column of strokes, some lit and some not, brightest near it)
      vec2 m = vUv - st.zw * uPx * uT.z;
      for (int i = 0; i < 6; i++) { float h = (float(i) + st.y) / 6.0; vec2 u = vec2(m.x, m.y + 0.006 + R * (0.2 * h + 0.8 * h * h)); if (u.y < 1.0) { vec4 gl = texture2D(tG, u); vec3 lp = 0.5 * (texture2D(tQ, u - vec2(0.006, 0.0)).rgb + texture2D(tQ, u + vec2(0.006, 0.0)).rgb), lt = max(max(lp - vec3(0.23, 0.23, 0.32), 0.0) + 0.6 * gl.rgb, 13.0 * clamp(min(lp.r - 0.95 * lp.b + 0.03, 0.7 * lp.g - 0.1), 0.0, 0.05) * vec3(1.0, 0.58, 0.24)); float gr = max(lt.g - max(lt.r, lt.b), 0.0); lt += gr * vec3(1.2, 0.1, 0.92); w += k * (1.0 - smoothstep(0.60, 0.85, gl.a)) * lt; } k *= 0.64; }${M3D.land && M3D.land.EB ? '\n      if (uEb.x > .5 && P.x > 527. && P.x < 536. && P.z > 823. && P.z < 833.) w = mix(w, dot(w, vec3(.45)) * vec3(1., .62, .26), .8) * .4;   // (Lake Merritt: the lamps round its shore, gold and quiet)' : ''}
      float wm = max(max(w.r, w.g), w.b), wa = 1.0 - exp(-2.0 * wm * uW.x); w /= max(wm, 1e-4); c = mix(c, mix(w, sqrt(w), wa), wa * 0.9 * wet * uF.z * clear * (0.06 + 0.94 * st.x) * (0.3 + 0.7 * smoothstep(0.25, 0.6, 0.6 * wh(P.xz * vec2(0.8, 1.1)) + 0.4 * wh(P.xz * 2.3 + 5.0))));   // (the light's own colour, over the water's: added to its blue a lamp's gold came out white)
    } }` : `      float far = max(length(P.xz - uV[3].xz), 0.01), px = z0 * uCam.w * uPx.y * 2.0 * uT.z * far / max(abs(uV[3].y), 0.01), fine = 1.0 - smoothstep(0.012, 0.045, px);   // (px: how much of the water a pixel covers, away from us, a light frame's pixel in a sharp one too, so the ripples are the same at rest as moving; they even out before one is under a pixel)
      vec2 q = vec2(dot(P.xz, vec2(0.64, 0.77)), dot(P.xz, vec2(0.77, -0.64)));   // (the waves run along the city's front on the bay, fixed to the water: long that way, short across)
      float r = mix(0.5, 0.45 * wh(q / vec2(0.62, 0.075)) + 0.55 * wh(q / vec2(0.27, 0.036) + 7.0), fine); vec3 w = vec3(0.0); float k = 1.0;
      for (int i = 0; i < 6; i++) { float h = (float(i) + 0.35 + 0.7 * (r - 0.5)) / 6.0; vec2 u = vec2(vUv.x, vUv.y + 0.03 + 0.5 * h * h + 0.12 * h); if (u.y < 1.0) w += k * (1.0 - smoothstep(0.60, 0.85, texture2D(tG, u).a)) * max(0.5 * (texture2D(tQ, u - vec2(0.006, 0.0)).rgb + texture2D(tQ, u + vec2(0.006, 0.0)).rgb) - vec3(0.23, 0.23, 0.32), 0.0); k *= 0.78; }${M3D.land && M3D.land.EB ? '\n      if (uEb.x > .5 && P.x > 527. && P.x < 536. && P.z > 823. && P.z < 833.) w = mix(w, dot(w, vec3(.45)) * vec3(1., .62, .26), .8) * .4;   // (Lake Merritt: the lamps round its shore, gold and quiet)' : ''}
      c += (1.0 - exp(-w * uW.x)) * 0.85 * wet * uF.z * clear * mix(0.5, 0.12 + 0.88 * smoothstep(0.42, 0.60, r), fine) * (1.0 - c); } }`}
` : ''}  c = clamp(c, 0.0, 1.0);
${P && GLO ? `  if (uGw.x > 0.0) { ${GLO.STREAKS}    c = mix(halo(c, vUv), c, letter(texture2D(tC, vUv).a)); }
` : ''}  if (uT.x > 0.0) {
    c += 0.22 * ${P ? 'mix(' + P.tone.toFixed(2) + ', 0.6, smoothstep(0.70, 0.95, dot(c, vec3(0.3, 0.59, 0.11)))) * ' : ''}uT.x * (c * c * (3.0 - 2.0 * c) - c); float y = dot(c, vec3(0.3, 0.59, 0.11)); c = y + (c - y) * (1.0 + 0.14 * uT.x);
    c *= 1.0 + 0.05 * uT.x * (y - 0.5) * vec3(1.0, 0.2, -1.0);
    vec2 q = (vUv - vec2(0.5, 0.55)) / 0.75; c *= 1.0 - 0.2 * uT.x * smoothstep(0.35, 1.1, dot(q, q));
  }${P && GLO ? '\n  if (uGw.x > 0.0) c = mix(c, knee(c), min(1.0, 2.0 * uGw.w));' : ''}
  gl_FragColor = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

  // make(THREE, renderer, { aa, own }) (own: the canvas has no antialiasing, see above): null where the stage cannot be (the switch, no WebGL 2), else
  //   { enc(color): a colour three.js would have encoded for the screen, encoded here (see the head of this file),
  //     draw(scene, camera, on, focus, bank): one frame; on false (the governor) or every dial at 0: straight to the screen;
  //       bank: the fog bank's strength, 0 with none; light: [w, h], a frame drawn at that size and enlarged onto the canvas (none: at the canvas's
  //       own size); sharp: this one at the canvas's size all the same, in pictures of its own,
  //     mid: set before a frame, how much of the night's middle distances it is (js/map3d/paint.js NM; 0 else): the lit city is then small and
  //       under what counts as bright by day, so the glow takes from a lower brightness,
  //     live(): would a frame go through the stage (the device took it, and some dial is above 0)?
  //     free(): its pictures given back to the GPU, for when it will not draw for a while (the next frame through it makes them again); freeSharp(): the
  //       sharp ones alone; sharpOk(): false once the device could not make those (that frame was then drawn light),
  //     keep: set before a frame, true: its finished picture is kept, and again() lays it on the canvas once more without the scene (true if it did): the rain moving over a map at rest; unkeep(): no longer, and the picture made for it given back,
  //     state(): for stats(), dispose() }
  function make(THREE, renderer, o) {
    if (!K.on || !renderer.capabilities.isWebGL2) return null;
    const aa = !o || o.aa !== false, own = !!o && !!o.own, lean = !!o && !!o.lean, SHARP_AA = 2, sz = new THREE.Vector2(), V2 = (x, y) => new THREE.Vector2(x, y);
    const PT = M3D.paint, P = PT && PT.live && PT.PO || null, AU = PT && PT.live && PT.AU || 0;   // (the pop's numbers, null: none; AU: no halo, js/map3d/paint.js)
    let ok = true, tried = false, T = null, TL = null, TS = null, TP = null, plainNo = false, plainTried = false, sharpNo = false, sharpTried = false, last = false, frames = 0, np = 0, kept = null;   // (kept: the picture the canvas now shows, whole, where one was asked for: stage.keep)
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null); tri.frustumCulled = false;
    const quad = new THREE.Scene(), cam = new THREE.Camera(); quad.add(tri); quad.matrixAutoUpdate = false; quad.matrixWorldAutoUpdate = false;
    const U = { cam: { value: new THREE.Vector4() }, D: { value: null } };
    const mat = (fs, u) => new THREE.ShaderMaterial({ uniforms: Object.assign({ tD: U.D, uCam: U.cam }, u), vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    const half = mat(FS_HALF, { tC: { value: null }, uPx: { value: V2(1, 1) }, uR: { value: new THREE.Vector3(0.07, 0.28, 1) }, uAo: { value: new THREE.Vector4() } });
    const blur = mat(FS_BLUR, { tC: { value: null }, uDir: { value: V2(0, 0) } }), blur5 = mat(FS_BLUR5, { tC: { value: null }, uDir: { value: V2(0, 0) } });
    const inkM = mat(FS_INK(P, AU), { uPx: { value: V2(1, 1) }, uInk: { value: V2(2, 1) } });
    const bright = mat(FS_BRIGHT(P), { tC: { value: null }, uMid: { value: 0 }, uPx: { value: V2(1, 1) } });
    const out = mat(FS_OUT(P, AU), { tC: { value: null }, tH: { value: null }, tQ: { value: null }, tG: { value: null }, tE: { value: null }, tK: { value: null }, uPx: { value: V2(1, 1) }, uK: { value: new THREE.Vector4() }, uT: { value: new THREE.Vector4() }, uF: { value: new THREE.Vector3(1e9, 2e9, 1) } });
    if (P) { const V4 = () => ({ value: new THREE.Vector4() }); bright.uniforms.uFd = { value: 1 }; inkM.uniforms.uSun = V4(); Object.assign(out.uniforms, { uRim: V4(), uHz: V4(), uW: { value: V2(0, 0.02) }, uV: { value: new THREE.Matrix4() } }, M3D.tunnels && M3D.tunnels.holes()); if (M3D.land && M3D.land.EB) out.uniforms.uEb = { value: M3D.land.EB.on }; }
    const GW = P && GLO ? { tN1: { value: null }, tN2: { value: null }, tN3: { value: null }, tNc: { value: null }, uGw: { value: new THREE.Vector4() }, uSg: { value: 0 } } : null; if (GW) Object.assign(out.uniforms, GW);
    const BOX = { value: new THREE.Vector4(1, 1, 1, 1) };   // (the part of the picture the halo is read from that was drawn, and the middle of its last pixel: all of it but in plain, below)
    const lampM = GW ? mat(GLO.LAMPS, { tC: { value: null }, uPx: { value: V2(1, 1) }, uBox: BOX, uSg: GW.uSg }) : null, carsM = GW ? mat(GLO.CARS, lampM.uniforms) : null, copyG = GW ? mat('uniform sampler2D tC; uniform vec4 uBox; varying vec2 vUv;' + GLO.HALO + 'void main() { vec4 t = texture2D(tC, vUv * uBox.xy); vec3 c = t.rgb; gl_FragColor = vec4(mix(c, knee(mix(halo(c, vUv), c, letter(t.a))), min(1.0, 2.0 * uGw.w)), 1.0); }', Object.assign({ tC: { value: null }, uBox: BOX }, GW)) : null;   // (copyG: a frame without the stage, its halo laid on by the copy)
    let HN = null, HC = null;   // (the halo's pictures, two of each size; in rain in Las Vegas one more, an eighth: its cars' lamps alone)
    const copy = mat('uniform sampler2D tC; varying vec2 vUv;\nvoid main() { gl_FragColor = vec4(texture2D(tC, vUv).rgb, 1.0); }', { tC: { value: null } });   // a finished picture onto the canvas (a light frame: enlarged)
    const V4 = () => ({ value: new THREE.Vector4() }), fogM = P && GLI ? mat(FS_FOG(), Object.assign({ tC: { value: null }, uPx: { value: V2(1, 1) }, uV: { value: new THREE.Matrix4() }, uFgM: { value: null }, uFgN: { value: null }, uFgH: { value: null }, uFgB: V4(), uFgQ: V4(), uFgY: V4(), uFgP: V4(), uFgV: V4(), uFgS: V4(), uFgC: { value: new THREE.Color() } }, PT.FOGU)) : null; let fogNo = false;
    const sv = new THREE.Vector3(), mats = [half, blur, blur5, bright, inkM, out, copy].concat(fogM || [], GW ? [lampM, carsM, copyG] : []);
    const target = (w, h, main, n = 4, format = THREE.RGBAFormat) => { const t = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format, type: THREE.UnsignedByteType, depthBuffer: !!main, stencilBuffer: false, generateMipmaps: false, samples: main && aa ? n : 0 });
      if (main === true) { const d = t.depthTexture = new THREE.DepthTexture(w, h); d.type = THREE.UnsignedIntType; d.minFilter = d.magFilter = THREE.NearestFilter; } return t; };
    const drop = S => { const O = S === TS ? TL : TS; if (S) for (const k in S) if (S[k] && S[k].isWebGLRenderTarget && !(O && O[k] === S[k])) { if (S[k] === kept) kept = null; if (S[k].depthTexture) S[k].depthTexture.dispose(); S[k].dispose(); } };
    const freeSharp = () => { drop(TS); if (T === TS) T = null; TS = null; }, freeStage = () => { freeSharp(); drop(TL); TL = T = null; }, freePlain = () => { if (TP) TP.dispose(); TP = null; }, free = () => { freeStage(); freePlain(); freeHalo(); };   // (freeStage: the stage's own pictures; free: every picture there is, whatever the next frame then needs is made anew)
    // the pictures at the canvas's size in pixels (or the light one): the scene's own and the ink's, two halves, two quarters and the glow's two, two eighths;
    // o: a light frame finished, before it is enlarged. T: the set this frame is drawn in: TS the sharp one, TL the other. The sharp set's halves, quarters
    // and eighths are the light one's in size (like), so that the soft things (focus, shade, glow) are as wide on the screen at rest as moving. Each new sharp
    // set is asked about once more (sharpTried): one made after a turn of the phone may find no memory where the first did
    function fit(light, sharp, like) {
      freePlain(); renderer.getDrawingBufferSize(sz); const w = light ? light[0] : sz.x, h = light ? light[1] : sz.y, S = sharp ? TS : TL;
      if (S && S.w === w && S.h === h) { T = S; if (light) { T.lt = true; if (!T.o) T.o = target(w, h); } return; } drop(S);
      const [lw, lh] = like || [w, h], d = n => [Math.max(1, Math.ceil(lw / n)), Math.max(1, Math.ceil(lh / n))];
      // (lean, the phone's: the two sets' halves, quarters and eighths are one and the same pictures where they are of one size, as nothing in them lasts from a frame to the next; and the ink's picture has
      // only what is read of it: the ink, and the edges' light beside it where that is drawn. The same picture on the screen, to the pixel)
      const O = lean ? sharp ? TL : TS : null, one = (k, n) => { const [a, b] = d(n), q = O && O[k]; return q && q.width === a && q.height === b ? q : target(a, b); }, ink = lean ? P && !AU ? THREE.RGFormat : THREE.RedFormat : THREE.RGBAFormat;
      T = { w, h, lt: !!light, s: target(w, h, true, sharp ? SHARP_AA : 4), o: light ? target(w, h) : null, k: target(w, h, false, 4, ink), h1: one('h1', 2), h2: one('h2', 2), q1: one('q1', 4), q2: one('q2', 4), g1: one('g1', 4), g2: one('g2', 4), e1: one('e1', 8), e2: one('e2', 8) }; if (sharp) { TS = T; sharpTried = false; } else TL = T;
    }
    const pass = (m, to) => { tri.material = m; renderer.setRenderTarget(to); renderer.render(quad, cam); np++; };
    const run = (m, from, to, dx, dy) => { m.uniforms.tC.value = from.texture; m.uniforms.uDir.value.set(dx / from.width, dy / from.height); pass(m, to); };
    // the halo's three pictures from pic, the scene as drawn; w, h: a light frame's size, which theirs go by (so a halo is as wide on the screen at rest as moving); k: how much of this night there is, fair: what the fog leaves of it. What the last pass, or the copy, then lays on is in GW
    const night = () => GW && K.glow > 0 && M3D.far ? PT.state.x * Math.max(M3D.far.F.w, GLO.U.z) : 0;   // (round the bay, or in Las Vegas: one of the two is 0)
    function halo(pic, w, h, k, fair, g, drawn) {   // (drawn: with the lights drawn out under themselves, which the stage alone does)
      const at = n => [Math.max(1, Math.ceil(w / n)), Math.max(1, Math.ceil(h / n))], [a, b] = at(4); if (!HN || HN[0].width !== a || HN[0].height !== b) { freeHalo(); HN = [4, 4, 8, 8, 16, 16].map(n => target(...at(n))); }
      GW.uSg.value = GLO.U.z; lampM.uniforms.tC.value = pic; lampM.uniforms.uPx.value.set(1 / (3 * a), 1 / (3 * b));
      if (drawn && GLO.U.z > 0 && GLO.U.x > 0) { if (!HC) HC = target(...at(8)); pass(carsM, HN[0]); run(blur, HN[0], HN[1], 1, 0); run(blur, HN[1], HN[0], 0, 1); run(blur, HN[0], HN[3], 2, 0); run(blur, HN[3], HC, 0, 1); GW.tNc.value = HC.texture; } else freeCars();   // (as HN[2] is made below, in its pictures: how much of what stands there is a car's)
      pass(lampM, HN[0]); run(blur, HN[0], HN[1], 1, 0); run(blur, HN[1], HN[0], 0, 1); run(blur, HN[0], HN[3], 2, 0); run(blur, HN[3], HN[2], 0, 1); run(blur, HN[2], HN[5], 2, 0); run(blur, HN[5], HN[4], 0, 1);
      GW.tN1.value = HN[0].texture; GW.tN2.value = HN[2].texture; GW.tN3.value = HN[4].texture; GW.uGw.value.set(2.2 * GLO.K.halo * (GLO.U.z > 0 ? GLO.K.lv : 1) * K.glow * k * fair * (1 - 0.35 * g), GLO.U.z > 0 && !(GLO.U.x > 0) ? 0 : GLO.K.wet * k * fair * (1 - g), GLO.U.x, k);   // (the lights drawn out on the water go with the height, as the water's mark does, which is written only while the stage has lights to lay on it, STREAK: none from 200 up; and in Las Vegas on its wet roads alone, so none when it is dry)
    }
    function freeCars() { if (HC) HC.dispose(); HC = GW.tNc.value = null; }
    // no halo: its pictures given back, and nothing left that points to them
    function freeHalo() { if (!GW) return; GW.uGw.value.set(0, 0, 0, 0); freeCars(); if (!HN) return; for (const t of HN) t.dispose(); HN = GW.tN1.value = GW.tN2.value = GW.tN3.value = lampM.uniforms.tC.value = copyG.uniforms.tC.value = null; }
    // did the graphics card take these programs? Asked once of each, after it was first drawn with (the halo's and its copy's by night only: a page opened by day has not run them yet). A lost context says nothing
    const asked = new Set(), lost = () => { const gl = renderer.getContext(); return !!gl.isContextLost && gl.isContextLost(); }, broken = l => { let bad = false; for (const m of l) { const p = asked.has(m) || lost() ? null : renderer.properties.get(m).currentProgram; if (!p) continue; asked.add(m); if (p.diagnostics && p.diagnostics.runnable === false) bad = true; } return bad; };
    function fail(why) { ok = false; free(); try { console.warn('3D map: the last stage is left out (' + why + ')'); } catch (e) {} }
    const live = () => ok && K.ao + K.ink + K.focus + K.glow + K.tone > 0.004;
    // a frame without the stage: straight to the canvas, or (own) antialiased in a picture of the canvas's size and copied onto it
    // (lean: that canvas has no depth of its own, so where the antialiased picture can not be had it is a plain one, never the canvas itself)
    // (hk: how much of the night's halo to lay on, js/map3d/glow.js: the picture is then drawn into one of the stage's own wherever it can be, for the halo to be read from)
    // (such a picture is as large as all of the stage's: where the canvas is antialiased itself it is made only for the halo, never beside the stage's own, and given back as soon as there is none to lay on)
    function plain(scene, camera, hk = 0, fair = 1, g = 0) {
      if (!(hk > 0)) freeHalo();
      if (GLO) GLO.U.y = 0; const lay = pic => { if (!(hk > 0)) { copy.uniforms.tC.value = pic; return pass(copy, null); } halo(pic, TP.width, TP.height, hk, fair, g); copyG.uniforms.tC.value = pic; pass(copyG, null); if (broken([lampM, blur, copyG])) { fail('a shader'); plain(scene, camera); } };
      if (own && lean && (!aa || plainNo)) { renderer.getDrawingBufferSize(sz); if (!TP || TP.width !== sz.x || TP.height !== sz.y || TP.samples) { freePlain(); TP = target(sz.x, sz.y, 'depth', 0); }
        if (GLO) GLO.U.y = hk; renderer.setRenderTarget(TP); renderer.render(scene, camera); const ir = renderer.info.render, c0 = ir.calls, t0 = ir.triangles; np = 0; lay(TP.texture); ir.calls = c0 + np; ir.triangles = t0 + np; return; }
      if ((own || hk > 0) && aa && !plainNo) try {
        const gl = renderer.getContext(); if (!plainTried) gl.getError(); if (!own) freeStage(); plainFit();
        if (GLO) GLO.U.y = hk; renderer.setRenderTarget(TP); renderer.render(scene, camera); const ir = renderer.info.render, c0 = ir.calls, t0 = ir.triangles; np = 0; lay(TP.texture); ir.calls = c0 + np; ir.triangles = t0 + np;
        if (plainTried || !gl.getError()) { plainTried = true; return; } plainNo = true; freePlain();
      } catch (e) { plainNo = true; freePlain(); }
      if (own && lean) return plain(scene, camera, hk, fair, g);
      freePlain(); freeHalo(); if (GLO) GLO.U.y = 0; renderer.setRenderTarget(null); renderer.render(scene, camera);
    }
    // that picture, at the canvas's size. Where the canvas has a size for a moving map and a larger one for a map at rest (js/map3d.js Q.cap; own: never) it is kept at the larger and a moving frame drawn into a corner of it (BOX),
    // or it would be made anew each time the map starts and stops; much too large (the window made small), it is made again
    function plainFit() { renderer.getDrawingBufferSize(sz); const w = sz.x, h = sz.y, fits = TP && (own ? TP.width === w && TP.height === h : TP.width >= w && TP.height >= h && TP.width * TP.height <= 2.5 * w * h);
      if (!fits) { freePlain(); TP = target(w, h, 'depth'); } if (own) return; const a = TP.width, b = TP.height, all = a === w && b === h; TP.viewport.set(0, 0, w, h); TP.scissor.set(0, 0, w, h); TP.scissorTest = !all; if (all) BOX.value.set(1, 1, 1, 1); else BOX.value.set(w / a, h / b, (w - 0.5) / a, (h - 0.5) / b); }
    // stage.keep: a frame is finished in a picture of the stage's own (o, which a light frame has anyway) and copied onto the canvas; again: that copy once more, and no other pass. False where
    // there is no such picture: no frame drawn through the stage yet, or its pictures let go
    function again() { if (!kept || !live()) return false; const ir = renderer.info.render, c0 = ir.calls, t0 = ir.triangles; copy.uniforms.tC.value = kept.texture; pass(copy, null); ir.calls = c0; ir.triangles = t0; return true; }
    // (lt, a set that light frames are drawn in: its picture stays, with or without the rain)
    function unkeep() { stage.keep = false; kept = null; for (const S of [TS, TL]) if (S && S.o && !S.lt) { S.o.dispose(); S.o = null; } }
    function draw(scene, camera, on, focus, bank, lightSize, wantSharp) {
      kept = null;
      const hi = Math.min(1, Math.max(0, (camera.position.y - 60) / 140)), g = hi * hi * (3 - 2 * hi), fd = Math.max(0.05, focus || 1);   // (g: 0 close in, 1 at the wide overview)
      const fair = 1 - Math.min(1, Math.max(0, bank || 0));   // (under the fog bank the glow and the tone go with the shade and the ink: fog is pale all over, so the glow would spread over the whole picture and the tone warm it, and a foggy city is to stay the cool grey it was)
      const nt = P ? PT.state.x : 0, deck = P ? PT.state.y : 0;   // (the pop: how much of a night it is, how much of a deck of cloud)
      const ao = K.ao * (P ? 1.25 : 1) * (1 - 0.4 * g), foc = K.focus * (1 - g) * (window.M3D.far ? window.M3D.far.blur() : 1), glow = K.glow * (1 - 0.4 * g) * fair * (P ? 1 + 1.9 * nt * P.n : 1) * (AU ? Math.min(1, 2 * PT.state.x) : 1), tone = K.tone * (1 - 0.3 * g) * fair;
      const wetK = P && !(M3D.land && M3D.land.VALLEY && camera.position.x > M3D.land.VEGAS_X) && glow > 0 && nt > 0 && foc > 0 ? 2.0 * nt * (1 - g) * fair * (1 - 0.4 * deck) * Math.sqrt(P.n) : 0; STREAK.value = 0; if (GLI && stage.fog) for (const m of stage.fog.group.children) m.material.uniforms.uSd.value = 1;   // (the lights in the water: how strong; none over the valley of Las Vegas, js/map3d/land.js VALLEY, whose floor lies at the water's height)
      const hk = night(); if (!on || !live()) { last = false; plain(scene, camera, ok ? hk : 0, fair, g); return; }
      const sharp = !!wantSharp && !sharpNo, light = sharp ? null : lightSize || null;
      if (!(hk > 0)) freeHalo(); BOX.value.set(1, 1, 1, 1);
      try {   // (whatever goes wrong in the stage's own passes leaves the stage out, not the map: the frame is then drawn as before)
      const like = sharp ? lightSize : null; fit(light, sharp, like); if (stage.keep && !T.o) { T.o = target(T.w, T.h); if (sharp) sharpTried = false; }
      const th = Math.tan(camera.fov * Math.PI / 360), k = T.h / 1688, kl = like ? like[1] / 1688 : k, ink = camera.position.y > 44 * kl ? 0 : K.ink * (P ? P.ink : 1);   // (from that high nothing is near enough to be inked: the pass is left out. kl: the light frame's scale, by which a sharp one is inked as far off as it is)
      const askN = hk > 0 && (!asked.has(lampM) || (GLO.U.z > 0 && GLO.U.x > 0 && !asked.has(carsM))); if (!tried || askN || (sharp && !sharpTried)) try { renderer.getContext().getError(); } catch (e) {}   // (an error left from before the stage is not the stage's)
      U.cam.value.set(camera.near, camera.far, th * camera.aspect, th); U.D.value = T.s.depthTexture;
      STREAK.value = Math.min(1, wetK); let fogOn = false; const FB = fogM && !fogNo && stage.fog;   // (the bank: is any of it in the view, and which sheets are over the camera; one it is just going through fades out for that while)
      if (FB && FB.U.uK.value > 0) { FB.group.updateWorldMatrix(true, false); camera.updateMatrixWorld(); const S = fogM.uniforms.uFgS.value; fogOn = FB.group.matrixWorld.elements[5] > 0 && fogSeen(THREE, FB, camera, FB.group.matrixWorld.elements[5], S); FB.group.children.forEach((m, k) => { m.material.uniforms.uSd.value = fogOn ? Math.abs(S.getComponent(k)) : 1; }); }
      if (GLO) GLO.U.y = hk; renderer.setRenderTarget(T.s); renderer.render(scene, camera); STREAK.value = 0; const ir = renderer.info.render, c0 = ir.calls, t0 = ir.triangles; np = 0; let pic = T.s.texture;
      if (fogOn) { const O = fogM.uniforms, F = FB, e = camera.matrixWorld.elements; O.tC.value = pic; O.uPx.value.set(1 / T.w, 1 / T.h); O.uV.value.copy(camera.matrixWorld); O.uFgM.value = F.U.uMask.value; O.uFgN.value = F.U.uNoise.value; O.uFgH.value = F.ht; O.uFgB.value.copy(F.U.uBox.value); O.uFgQ.value.copy(F.hb);
        O.uFgY.value.fromArray([0, 1, 2, 3].map(q => q < F.offsets.length ? F.offsets[q] : -1)); O.uFgP.value.set(F.U.uT.value, F.U.uK.value, F.U.uHaze.value.x, F.U.uHaze.value.y); O.uFgV.value.set(F.group.matrixWorld.elements[5], e[12], e[13], e[14]); O.uFgC.value.copy(F.U.uCol.value);
        if (!T.f) T.f = target(T.w, T.h); pass(fogM, T.f); const p = renderer.properties.get(fogM).currentProgram; if (p && p.diagnostics && p.diagnostics.runnable === false) fogNo = true; else pic = T.f.texture; }
      if (ao > 0 || foc > 0 || glow > 0) {
        half.uniforms.tC.value = pic; half.uniforms.uPx.value.set(1 / T.w, 1 / T.h); half.uniforms.uAo.value.set(ao, T.h / 2 / th, 70 * k, k / kl); half.uniforms.uR.value.set(0.07, Math.max(0.28, fd * 0.02), fd); pass(half, T.h1);
        if (glow > 0) { if (P) bright.uniforms.uFd.value = fd; bright.uniforms.uMid.value = Math.max(stage.mid, 0.72 * nt); bright.uniforms.tC.value = T.h1.texture; bright.uniforms.uPx.value.set(1 / T.h1.width, 1 / T.h1.height); pass(bright, T.g1); run(blur, T.g1, T.g2, 1, 0); run(blur, T.g2, T.g1, 0, 1); run(blur, T.g1, T.e2, 2, 0); run(blur, T.e2, T.e1, 0, 1); }
        if (ao > 0 || foc > 0) { run(blur5, T.h1, T.h2, 1, 0); run(blur5, T.h2, T.h1, 0, 1); }
        if (foc > 0) { run(blur5, T.h1, T.q2, 2, 0); run(blur5, T.q2, T.q1, 0, 1); }
      }
      if (hk > 0) halo(pic, ...(like || [T.w, T.h]), hk, fair, g, true);
      if (P) {   // (the haze behind the near towers, the edges' light, the lights in the water; no such haze over Las Vegas, x > 2500: its sky's blue made a pale glow round every tower against the tan ground, ?m3d-lvfix=old as before)
        const O = out.uniforms, f = scene.fog && scene.fog.color, q = PT.PO.sun; let w = 0;
        if (f) { if (nt > 0.5) O.uHz.value.set(0.20, 0.21, 0.40, 0); else O.uHz.value.set(f.r, f.g, f.b, 0); O.uHz.value.w = glow > 0 && !AU && !(M3D.lvFix && camera.matrixWorld.elements[12] > 2500) ? 0.42 * Math.sqrt(P.k) * (1 - g) * (1 - 0.35 * nt) * (1 - 0.45 * deck) : 0; }
        if (q && !AU && ink > 0 && q.k > 0) { w = 1.15 * q.k * fair; const A = q.az * Math.PI / 180, E = q.el * Math.PI / 180; sv.set(Math.sin(A) * Math.cos(E), Math.sin(E), -Math.cos(A) * Math.cos(E)).transformDirection(camera.matrixWorldInverse); const m = Math.hypot(sv.x, sv.y) || 1; inkM.uniforms.uSun.value.set(sv.x / m, sv.y / m, Math.max(0, -sv.z), 1); } else inkM.uniforms.uSun.value.w = 0;
        O.uRim.value.set(q ? q.c[0] : 0, q ? q.c[1] : 0, q ? q.c[2] : 0, w); O.uV.value.copy(camera.matrixWorld);
        O.uW.value.set(wetK, 0.012 + fd * 0.0006); }
      if (ink > 0) { inkM.uniforms.uPx.value.set(1 / T.w, 1 / T.h); inkM.uniforms.uInk.value.set(Math.max(1, Math.round(2 * k)), kl); pass(inkM, T.k); }   // (the ring a whole number of pixels: its readings fall on the middles of pixels)
      const u = out.uniforms; u.tK.value = T.k.texture; u.tC.value = pic; u.tH.value = T.h1.texture; u.tQ.value = T.q1.texture; u.tG.value = T.g1.texture; u.tE.value = T.e1.texture; u.uPx.value.set(1 / T.w, 1 / T.h);
      u.uK.value.set(ao, ink, M3D.close ? foc * M3D.close.focus(camera.matrixWorld.elements, fd) : foc, glow); u.uT.value.set(tone, fd, k / kl, k); const fg = scene.fog; if (fg && fg.isFog) u.uF.value.set(fg.near, Math.max(fg.far, fg.near + 1e-3), 1 - Math.min(1, Math.max(0, bank || 0))); else u.uF.value.set(1e9, 2e9, 1);
      if (light || stage.keep) { pass(out, T.o); copy.uniforms.tC.value = T.o.texture; pass(copy, null); if (stage.keep) kept = T.o; } else pass(out, null); last = true; frames++; ir.calls = c0 + np; ir.triangles = t0 + np;   // (the renderer counts its last draw only: the frame's count is the scene's and one for each pass, for stats())
      // the first frame through the stage: did the device take it? (one question of the GPU, once: a picture it could not make, or a shader
      // it could not build, and every later frame is drawn as before)
      // (and once more at the first frame with the halo, whose programs and pictures a day's frame has not)
      if (!tried || (askN && !lost())) { tried = true; try { const gl = renderer.getContext(), err = gl.getError(), bad = broken(mats);
        if (err || bad) { fail(err ? 'GL error ' + err : 'a shader'); plain(scene, camera); last = false; } } catch (e) { fail(String(e)); } }
      // the sharp pictures, asked once as well: a device without the memory for them keeps to the light ones
      if (sharp && !sharpTried) { sharpTried = true; if (renderer.getContext().getError()) { sharpNo = true; freeSharp(); draw(scene, camera, on, focus, bank, lightSize, false); } }
      } catch (e) { fail(String(e)); last = false; plain(scene, camera); }
    }
    // (last, when nothing above can fail any more: a stage that could not be made leaves three.js as it was)
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; THREE.ShaderChunk.colorspace_fragment = 'gl_FragColor = sRGBTransferOETF( gl_FragColor );';
    // warm: the ink's program made ahead, then (use) its pass run once into its own picture, which nothing reads until the pass has run again: else it first runs when the map first comes close in, in a frame with much else to do (js/map3d.js warmUp)
    const warm = use => { if (!live() || !(K.ink > 0) || !T) return; const m = tri.material; tri.material = inkM; try { if (use) { renderer.setRenderTarget(T.k); renderer.render(quad, cam); renderer.setRenderTarget(null); } else renderer.compile(quad, cam); } catch (e) {} tri.material = m; };
    // (bytes: what its pictures hold in the graphics card, worked out from their sizes: 4 bytes a pixel for the colour, as many for a depth picture, and for one drawn with several samples
    // the colour and the depth again for each sample. For the readout, js/map3d.js memory)
    const bytesOf = t => { if (!t || !t.isWebGLRenderTarget) return 0; const px = t.width * t.height * 4, n = t.samples || 0, f = t.texture.format; if (f === THREE.RedFormat || f === THREE.RGFormat) return px / (f === THREE.RedFormat ? 4 : 2); return px + n * px + (t.depthBuffer ? n * px + (t.depthTexture || !n ? px : 0) : 0); };
    const bytes = () => { let n = bytesOf(TP); const all = new Set(); for (const S of [TS, TL]) if (S) for (const k in S) all.add(S[k]); for (const t of all) n += bytesOf(t); if (HN) for (const t of HN) n += bytesOf(t); return n + bytesOf(HC); };
    const stage = { mid: 0, fog: null, keep: false, again, unkeep, enc: c => c.convertLinearToSRGB(), draw, warm, live, free, freeSharp, bytes, sharpOk: () => !sharpNo, state: () => ({ ok, last, frames, k: out.uniforms.uK.value.toArray().map(v => +v.toFixed(2)), tone: +out.uniforms.uT.value.x.toFixed(2), focus: +out.uniforms.uT.value.y.toFixed(2), size: T ? [T.w, T.h] : null, light: TL ? [TL.w, TL.h] : null, sharp: TS ? [TS.w, TS.h] : null, plain: TP ? [TP.width, TP.height] : null, dials: K, halo: HN && GW.uGw.value.x > 0 ? HN.map(t => [t.width, t.height]) : null }),
      dispose() { free(); freePlain(); freeHalo(); for (const m of mats) m.dispose(); tri.geometry.dispose(); } };
    return stage;
  }
  // a material of the water's: while the lamps' light is laid in it, it leaves nothing in the picture's alpha, where all else leaves 1 (what is see-through over it, a part), so that the last pass can tell it from land (none of it with ?m3d-night2=old)
  function mark(m) { const f = m.onBeforeCompile, k = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : () => f.toString(); m.customProgramCacheKey = () => k.call(m) + '|wet';
    m.onBeforeCompile = function (s, r) { f.call(m, s, r); s.uniforms.uStk = STREAK; if (!s.fragmentShader.includes('uniform float uStk;')) s.fragmentShader = 'uniform float uStk;\n' + s.fragmentShader; s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (uStk > 0.0) gl_FragColor.a = 0.0;'); }; }
  // the coast's ground, whose vertices are partly water (js/map3d/coast.js: the outlying lakes and rivers, told by their colour's alpha, 1 of 65535): the same for those alone, and only where it is that all round (wtD): between ground of 0 and of 1 it is passed too, on the seam of a quay. coast 0: the blocks' own ground, which shares its program and has none
  function markSome(m, coast) { const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.customProgramCacheKey = () => k.call(m) + '|wet2';
    m.onBeforeCompile = function (s, r) { f.call(m, s, r); s.uniforms.uStk = STREAK; s.uniforms.uWtr = { value: coast }; if (!s.fragmentShader.includes('uniform float uWtr;')) s.fragmentShader = 'uniform float uWtr;\n' + (s.fragmentShader.includes('uniform float uStk;') ? '' : 'uniform float uStk;\n') + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef USE_COLOR_ALPHA\nfloat wtA = vColor.a * 65535.0, wtD = fwidth(wtA); if (uStk > 0.0 && uWtr > 0.5 && abs(wtA - 1.0) < 0.5 && wtD < 0.5) gl_FragColor.a = 0.0;\n#endif'); }; }
  // a light laid over the picture (added to it: three.js adds its alpha too, 1 over its whole square, dark corners and all, and the water behind it was water no more): its colour as before, the alpha under it left as it is
  function clear(m) { const T = window.THREE; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; }
  M3D.post = { make, K, streak: STREAK, night2: N2, mark: N2 ? mark : null, markSome: N2 ? markSome : null, clear: N2 ? clear : null };
})();
