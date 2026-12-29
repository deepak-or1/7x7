// Seven by Seven, the 3D map: the glow of the Bay Area's night. Loaded before js/map3d/far.js, whose night it belongs to (without that night, or with ?m3d-glow=old, M3D.glow is null and no line of a shader is changed).
// What was a flat square of colour is a light: brighter in its middle, softer at its edge, and some of it lies on what is round it.
//   the windows (ROOM, WIN, HOUSE): a warm middle that falls off to the frame, blinds, curtains, rooms lit from one side; a little of their light on the wall round them;
//   the lamps (LAMP; js/map3d/street.js, coast.js): a small warm core and a soft disc; their light in pools on the street, on the piers' decks (pools) and before the cars (beams);
//   the halo (LAMPS, HALO; js/map3d/post.js): what is a source of light, blurred at a quarter of the size and less, laid over the finished picture;
//   the reflections (STREAKS): the same blurred lights read again up the screen, drawn out on the bay and, in rain, on the streets.
// Only a source has a halo. The picture's alpha says what a point is, while the halo is drawn (U.y; MARK below): 1 a thing that is told by its brightness (a landmark's floodlights, a sign, a car's lamps), 0.9 a wall or the ground, which has none,
//   0.9 to 0.97 a lit window, by how bright its middle is (a small halo, never the wide one: a whole lit wall under the wide one went milky), 0.62 a wet street, 0 water. A lamp raises what is under its core by its own share (lamp): a wall and a wet street become a source, water stays water however many lamps lie over one another on it.
// Nothing is to burn out: every window's light and every lamp's bends over before white (m3dHeat, LAMP), and the finished picture's last tenth is pressed together by its brightest colour, so a light keeps its hue (KNEE).
// Nothing is to be a field of dots: how wide a lamp's disc is, how much its pools stand out and what a shop lays on the sidewalk all ease back with the distance to the even light of js/map3d/far.js (NEAR), which is whole from about 1 km.
// Neither in Las Vegas nor while a lens, a filter or the quiz is on: all of it goes by m3dFv.w (js/map3d/far.js F.w), at 0 the night before it.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, look = location.search;
  if (/[?&]m3d-(?:glow=old|night=(?:old|[0-3])|look=0|ground=old|parks=off)(?:&|$)/.test(look)) { M3D.glow = null; return; }
  // win: how bright a window; spill: its light on the wall; pool: how much the lamps' pools stand out; disc: how much wider a lamp's disc is close by; air: how strong its outer part; halo: the blurred light over the picture; wet: the reflections
  const K = /[?&]m3d-glow=c(?:&|$)/.test(look) ? { win: 0.95, spill: 0.4, pool: 0.7, disc: 1.5, air: 0.12, halo: 0.6, wet: 0.8 } : { win: 1, spill: 0.5, pool: 1, disc: 1.9, air: 0.17, halo: 0.88, wet: 1.2 };   // (?m3d-glow=c: quieter, to compare)
  const n = v => v.toFixed(3), U = { x: 0, y: 0, z: 0, w: 0 };   // (U, as js/map3d/far.js F, read by every material. x: the rain, 0 to 1; y: how much of the marks in the alpha is written, 0 where the picture goes to the screen as it is)
  const NEAR = px => `(1.0 - smoothstep(0.0030, 0.0110, ${px}))`;   // (px: the ground a pixel of ratio 2 covers: whole within about 300 m across the screen, none from about 1 km)

  const COMMON = `
uniform vec4 m3dGlu;
#ifdef STANDARD
float m3dGs = 0.0, m3dWs = 0.0;   // (how much of a source of light this point is, how much of a wet street)
#endif
// a lamp's light by how bright it is there: it bends over, more than half of it each colour by itself, so it is the lamp's own where it is weak and paler in its middle, as light is, an amber to gold, a cool white to white (all of it so, and a wall of ambers went to lemon); none reaches white
vec3 m3dHeat(vec3 l, float i) { return 0.93 * mix(l * (1.0 - exp(-1.6 * i)), 1.0 - exp(l * (-1.6 * i)), 0.6); }
// the inside of a window: q across and up it, 0 to 1; h its own number; o how much of an office; d how much of it can be seen (0: from afar, its light alone). x: how bright, y: a screen's blue
vec2 m3dRoom(vec2 q, float h, float o, float d) {
  vec4 r = fract(h * vec4(13.7, 47.3, 91.9, 173.1)); vec2 c = mix(vec2(0.22 + 0.56 * r.x, 0.40 + 0.3 * r.y), vec2(0.5, 0.86), o), e = (q - c) * mix(vec2(1.0, 0.85), vec2(0.55, 0.95), o);
  float g = dot(e, e), i = 0.36 + 1.30 * exp(-g * 5.0), hem = mix(0.35 + 0.5 * r.y, 0.62 + 0.3 * r.y, o), blind = step(r.z, 0.46);
  i = mix(i, 0.52 + 0.25 * exp(-g * 3.0), blind * smoothstep(hem - 0.03, hem + 0.03, q.y)); i *= 1.0 - 0.5 * blind * (1.0 - smoothstep(0.0, 0.05, abs(q.y - hem)));   // (a blind drawn part of the way: an even, quieter light, and its hem)
  i *= 1.0 - 0.55 * step(0.62, r.z) * (1.0 - o) * smoothstep(0.20, 0.32, abs(q.x - 0.5));                                                                             // (curtains at the two sides)
  i *= mix(1.0, smoothstep(-0.25, 0.85, r.x < 0.5 ? q.x : 1.0 - q.x), step(0.80, r.w)); i *= 1.0 - 0.45 * o * (1.0 - smoothstep(0.10, 0.26, q.y));                    // (lit from one side, by a door left open; an office's desks)
  vec2 b = abs(q - 0.5) * 2.0; i *= 1.0 - 0.42 * smoothstep(0.55, 1.0, max(b.x, b.y)); return vec2(mix(0.80 - 0.175 * dot(b, b), i, d), step(0.955, r.w) * (1.0 - o)); }
// a terrace house's and a plain house's window (js/map3d/fabric.js): q across and up it from its middle, -1 to 1 at its edges. x: how bright the pane, y: how much of its light lies on the wall there
vec2 m3dHouse(vec2 q, float h, float d) { vec2 e = max(abs(q) - 1.0, 0.0) * vec2(0.8, 1.0); return vec2(m3dRoom(clamp(q * 0.5 + 0.5, 0.0, 1.0), h, 0.0, d).x * ${n(1.25 * K.win)}, exp(-dot(e, e) * 3.2 - 1.2 * length(e)) * (q.y < 0.0 ? 1.0 : 0.75)); }
`;
  // at the very end of every solid wall's and ground's shader (what is see-through keeps its alpha; the water, js/map3d/post.js mark, writes its own after it)
  const MARK = `
#if defined(OPAQUE) && defined(STANDARD) && !defined(M3D_WATER) && (defined(M3D_WIN) || defined(PAINT_TERRAIN))
if (m3dGlu.y > 0.0) gl_FragColor.a = 1.0 - m3dGlu.y * mix(0.1 - 0.07 * clamp(m3dGs, 0.0, 1.0), 0.38, m3dWs);
#endif
`;

  // a real building's windows (js/map3d/real.js, after js/map3d/far.js WIN and with its names): the light of the point's own window, and on the wall that of the four windows nearest, each worked out from its own number
  const WIN = `
  vec3 gwL = vec3(0.0); if (m3dFv.w > 0.0 && panes > 0.02 && mid > 0.0) { float nw = step(st, 3.5), ofc = step(0.5, office), two = nw * max(step(st, 1.5), 1.0 - ofc), own = floor(m3dFt * 64.0), lh = 0.5 * (hi.y - lo.y); if (nw > 0.5 && two < 0.5) on = step(1.0 - mix(0.24, 0.92, fract(row * 7.31 + id * 5.0) * (0.55 + 0.7 * id)), fract(room * 3.7));
    vec2 S = vec2(1.0 + two, 1.0), L = wc * S, hf = vec2(mix(0.5 * (hi.x - lo.x), 0.33, two), lh), ce = vec2(mix(0.5 * (lo.x + hi.x), 0.5, two), 0.5 * (lo.y + hi.y)), px = wa * S, q = (fract(L) - ce) / (2.0 * hf) + 0.5, wn = floor(L), aq = max(px * 0.6, vec2(0.045, 0.06));
    float hr = fract(sin(dot(wn + own, vec2(39.346, 11.135))) * 43758.5453), det = 1.0 - smoothstep(0.10, 0.30, max(px.x, px.y)); mask = m3dBox(fract(L.x), ce.x - hf.x, ce.x + hf.x, aq.x) * m3dBox(fract(L.y), ce.y - hf.y, ce.y + hf.y, aq.y);
    if (on * mask > 0.0) { vec2 ro = m3dRoom(clamp(q, 0.0, 1.0), hr, ofc, det); float v = fract(hr * 7.3), br = nw > 0.5 ? 0.95 * m3dFw.y * mix(0.42, 1.25, v * v) * (1.0 + 0.35 * step(0.9, fract(hr * 31.0))) : brightness, i = ro.x * br * ${n(1.5 * K.win)};
      gwL = m3dHeat(mix(light, vec3(0.42, 0.66, 1.0), ro.y), i) * mask; m3dGs = mask * panes * smoothstep(0.35, 1.5, i); }
    // (the wall: each of the four nearest windows that is lit, by how far its edge is; more under it than over it)
    if (mask < 1.0) { vec2 i0 = floor(L - ce); vec3 sp = vec3(0.0); for (int k = 0; k < 4; k++) { vec2 i = i0 + vec2(k == 1 || k == 3 ? 1.0 : 0.0, k > 1 ? 1.0 : 0.0), v = L - ce - i, d = max(abs(v) - hf, 0.0) * vec2(cw / S.x, 0.058), t = 1.0 - smoothstep(vec2(0.55), vec2(1.0), abs(v));
      float w = t.x * t.y * exp(-length(d) * mix(140.0, 84.0, step(v.y, 0.0))); if (w < 0.02) continue; float a = on; vec3 c = light;
      if (nw > 0.5) { vec2 wj = vec2(floor(i.x / S.x), i.y); float h2 = two * mod(i.x, 2.0) + (1.0 - two) * step(0.5, wf.x), rr = fract(sin(dot(vec2(wj.x * 2.0 + h2, wj.y) + own, vec2(12.9898, 78.233))) * 43758.5453), lv = wj.y + floor(m3dFt * 128.0), rw = fract(lv * (lv * .0317 + .417)), f2 = fract(rw * 7.31 + id * 5.0);
        vec2 hj = vec2(st > 2.5 ? floor(wj.x / 2.0) : st > 1.5 ? floor(wj.x / 3.0) : st > 0.5 ? floor(wj.x / 2.0) : wj.x, wj.y); float rm = fract(sin(dot(hj + own, vec2(12.9898, 78.233))) * 43758.5453);
        a = mix(step(1.0 - mix(0.30, 0.52, id), rr), step(1.0 - mix(0.24, 0.92, f2 * (0.55 + 0.7 * id)), fract(rm * 3.7)) * step(0.10 * two, rr), ofc); if (a > 0.0) c = m3dTone(mix(fract(rr * 57.31), fract(rw * 13.7 + id), ofc), step(mix(0.93, 0.80, ofc), mix(fract(rr * 57.31), palette, ofc))); }
      else a *= step(abs(v.x), 0.5) * step(abs(v.y), 0.5);
      sp += c * (a * w); }
    gwL += sp / (1.0 + 1.1 * sp.r) * (diffuseColor.rgb * 0.9 + 0.02) * ((1.0 - mask) * smoothstep(0.02, 0.5, panes) * (0.45 + 0.55 * det) * ${n(0.84 * K.spill)}); } }
`;

  // a lamp (js/map3d/map3d.js lightMat). Its disc drawn wider close by, by K.disc, a big one (a floodlit top's) by less; in the disc a small core, warmer than white, and light that falls away by the square of the distance, deeper in colour outwards. The alpha marks its core as a source (lamp)
  const LAMP = { size: `(vDisc = mix(1.0, mix(${n(K.disc)}, 1.35, smoothstep(0.09, 0.22, size)), m3dFv.w * (1.0 - smoothstep(9.0, 26.0, d))))`,
    light: hot => `{ float R = r * vDisc, e = 1.0 - r * r, h2 = 1.0 - smoothstep(0.0, .34, R), sk = e * e / (1.0 + 7.0 * R * R), w = m3dFv.w; vec3 g = r < 1.0 ? mix(vTint, vec3(1.0, 0.90, 0.74), 0.5 * h2) * (${hot}.80 * h2 * h2) + mix(vTint * vTint, vTint, 0.45 + 0.4 * sk) * (sk * (0.28 + ${n(K.air)} * smoothstep(1.35, ${n(K.disc)}, vDisc))) : vec3(0.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, g * vFade * uGain, w); gl_FragColor.a = m3dGlu.y * clamp(4.0 * h2 * vFade, 0.0, 1.0); }` };

  // ---- the halo (js/map3d/post.js) ----
  // what is a source, from the whole picture into one of a quarter (nine readings, uPx apart, so nothing is stepped over in a sharp frame either; uBox: the part of the picture that was drawn, and its last pixel's middle, js/map3d/post.js plain): its light as light adds up (squared), and in the alpha how much of it is no window's, for the wide halo
  const LAMPS = `
uniform sampler2D tC; uniform vec2 uPx; uniform vec4 uBox; varying vec2 vUv;
vec4 lm(vec2 v) { vec4 t = texture2D(tC, min(v * uBox.xy, uBox.zw)); vec3 c = t.rgb; float m = max(c.r, max(c.g, c.b)), warm = smoothstep(0.10, 0.34, c.r - c.b), s = t.a < 0.35 ? 1.0 : clamp((t.a - 0.9) * 10.0, 0.0, 1.0); if (s <= 0.0) return vec4(0.0);
  vec3 l = c * c * mix(vec3(1.0), c / max(m, 1e-3), 0.55) * (s * smoothstep(mix(0.72, 0.52, warm), mix(0.95, 0.88, warm), m)); l.g *= 1.0 - 0.13 * warm * step(l.g, l.r); return vec4(l, max(l.r, max(l.g, l.b)) * smoothstep(0.74, 0.97, s)); }   // (warm: a cream or a gold leans to amber, over the blue of the night it would come out green)
void main() { vec4 s = vec4(0.0); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) s += lm(vUv + uPx * vec2(float(i), float(j))); gl_FragColor = s / 9.0; }`;
  // the three blurred pictures laid over c (0 to 1): a light's own small halo from any source, the two wide ones from what is no window, and less of all where much light is together already. uGw: x how strong
  const HALO = `uniform sampler2D tN1, tN2, tN3; uniform vec4 uGw;
vec3 soft(vec3 l, float k) { float m = max(l.r, max(l.g, l.b)); return m > 1e-4 ? l * ((1.0 - exp(-k * m / (1.0 + 1.2 * m))) / m) : vec3(0.0); }   // (bends over by its brightest colour, so a strong gold stays gold: each colour by itself went to a green yellow)
vec3 halo(vec3 c, vec2 v) { vec4 a = texture2D(tN1, v), b = texture2D(tN2, v), w = texture2D(tN3, v); float kb = b.a / max(max(b.r, max(b.g, b.b)), 1e-3), kw = w.a / max(max(w.r, max(w.g, w.b)), 1e-3);
  float full = 1.0 / (1.0 + 14.0 * max(w.r, max(w.g, w.b)) * (1.0 - kw));   // (a wall full of lit windows: less from each, so the wall between them stays dark)
  vec3 l = a.rgb * (0.95 * mix(full, 1.0, kb)) + b.rgb * (0.95 * mix(0.35 * full, 1.0, kb)) + w.rgb * (0.90 * mix(0.10, 1.0, kw)); return c + (1.0 - c) * soft(l, uGw.x) * (1.0 - 0.82 * smoothstep(0.30, 0.88, max(c.r, max(c.g, c.b)))) * (1.0 - 0.85 * smoothstep(0.22, 0.50, max(a.r, max(a.g, a.b)))); }   // (what is bright itself takes little, and so does what is dark inside something broad and bright: a dome keeps its ribs, a clock its hands)
float rn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 q = mod(vec4(i, i + 1.0), 289.0), h = fract(sin(vec4(dot(q.xy, vec2(12.9898, 78.233)), dot(q.zy, vec2(12.9898, 78.233)), dot(q.xw, vec2(12.9898, 78.233)), dot(q.zw, vec2(12.9898, 78.233)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }   // (a soft noise that comes round without a seam)
vec3 knee(vec3 c) { float m = max(c.r, max(c.g, c.b)); return m > 0.84 ? c * ((0.84 + 0.13 * (1.0 - exp((0.84 - m) / 0.13))) / m) : c; }
`;
  // the lights drawn out under themselves (in js/map3d/post.js FS_OUT: c, z0, scene, clear its own): ten readings up the screen, more broken by ripples the nearer the water (a street's run towards the eye, as light does on wet ground). On the bay; and on a wet street, whose ground leaves its mark in the alpha
  const STREAKS = `if (scene > 0.5 && uGw.y > 0.0) { float a4 = texture2D(tC, vUv).a; vec3 Pw = (uV * vec4(pAt(vUv, z0), 1.0)).xyz; float bay = (1.0 - smoothstep(uW.y, uW.y * 1.6, abs(Pw.y))) * (1.0 - smoothstep(0.3, 0.42, a4)), street = uGw.z * smoothstep(0.42, 0.60, a4) * (1.0 - smoothstep(0.64, 0.84, a4)), wt = max(bay, street);
      if (wt > 0.0) { float pw = z0 * uCam.w * uPx.y * 2.0; vec2 rx = normalize(uV[0].xz), wq = vec2(dot(Pw.xz, rx), dot(Pw.xz, vec2(-rx.y, rx.x))); float on = step(1e-4, street), fine = 1.0 - smoothstep(0.004, 0.016, pw), rp = mix(0.5, 0.6 * rn(wq * mix(vec2(16.0, 34.0), vec2(74.0, 9.0), on)) + 0.4 * rn(wq * mix(vec2(41.0, 95.0), vec2(170.0, 26.0), on) + 7.0), fine), R = min(0.34, mix(2.4, 0.75, street) / pw * uPx.y); vec3 rs = vec3(0.0); float n = 0.0;
        for (int i = 0; i < 10; i++) { float t = (float(i) + 0.15 + 0.7 * rp) / 10.0, w = (1.0 - t) * (1.0 - t) + 0.12; vec2 v = vUv + vec2((rp - 0.5) * 0.010 * (0.3 + t), R * t); if (v.y < 1.0) rs += w * (texture2D(tN1, v).rgb * 1.2 + texture2D(tN2, v).rgb * 0.6); n += w; }
        rs /= n; float rm = max(rs.r, max(rs.g, rs.b)); rs *= mix(rm / (rm + 0.03), 1.0, street);   // (a faint light leaves nothing on the bay: its patches only looked like dirt)
        if (street > 0.0) { float pud = smoothstep(0.30, 0.70, rn(wq * vec2(11.0, 6.0) + 3.0)), lum = max(c.r, c.g); c *= mix(1.0, mix(0.84, 0.68, pud) + (0.18 + 0.50 * pud) * smoothstep(0.30, 0.80, rp) * smoothstep(0.12, 0.45, lum), street * min(1.0, uGw.y * 0.8)); }   // (the street's own lamp light broken up into a sheen, darker where the water stands)
        c += (1.0 - c) * soft(rs, uGw.y * mix(6.5, 7.5, street) * mix(0.12 + 1.5 * smoothstep(0.42, 0.68, rp), 0.55 + 0.6 * smoothstep(0.35, 0.80, rp), street)) * wt * clear; } }
`;

  // ---- the light of the piers' and quays' lamps on their decks: one mesh, a square of light under each, cut off at the deck's edge ----
  // L: js/map3d/coast.js lamps, [x, y, z, size, place, the way out to the water (2), how far off the edge is that way and the other, how high the lamp hangs]
  const RP = 0.115;
  function pools(THREE, L, F, D, clear) {
    const P = new Float32Array(L.length * 12), Q = new Float32Array(L.length * 16), I = new Uint32Array(L.length * 6);
    L.forEach((q, k) => { const [x, y, z, , , nx, nz, out, inn, up] = q; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], j) => { const o = k * 4 + j; P.set([x + (nx * a - nz * b) * RP, y - up + 0.0022, z + (nz * a + nx * b) * RP], o * 3); Q.set([a, b, out / RP, inn / RP], o * 4); }); I.set([0, 2, 1, 0, 3, 2].map(i => i + k * 4), k * 6); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(Q, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({ uniforms: { m3dFv: { value: F }, m3dFw: { value: D } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute vec4 aQ; varying vec4 vQ; varying float vK; uniform vec4 m3dFv;\nvoid main() { vQ = aQ; vec4 mv = modelViewMatrix * vec4(position, 1.0); vK = m3dFv.w * (1.0 - smoothstep(9.0, 16.0, length(mv.xyz))); gl_Position = vK > 0.0 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0); }',
      fragmentShader: `varying vec4 vQ; varying float vK; uniform vec4 m3dFw;\nvoid main() { float r2 = dot(vQ.xy, vQ.xy), e = fwidth(vQ.x) + 0.01; if (r2 >= 1.0) discard; float q = (1.0 / (1.0 + 7.0 * r2) - 0.125) / 0.875 * (1.0 - smoothstep(0.7, 1.0, r2)) * (1.0 - smoothstep(vQ.z - e, vQ.z, vQ.x)) * smoothstep(-vQ.w, -vQ.w + e, vQ.x);\n  gl_FragColor = vec4(mix(vec3(1.0, 0.52, 0.20), vec3(1.0, 0.74, 0.44), q) * (q * vK * m3dFw.x * ${n(0.36 + 0.14 * K.pool)}), 1.0); }` });
    if (clear) clear(m); else m.blending = THREE.AdditiveBlending; const o = new THREE.Mesh(g, m); o.renderOrder = 4; return o;
  }
  // a lamp's light is added to the picture; its mark (LAMP) multiplies the picture's alpha, a -> a (1 + mark), held at 1. So a lamp's core wins over a wall (0.9) and a wet street (0.62), both then 1, a source; and water, 0, is 0 under any
  //   number of them. (Added, as it was, one lamp made 0.72 of a wet street, still a wet street; and four to nine cores over one another on the water made 0.4 to 0.9 of it, neither water nor a source: the more lamps, the less halo)
  function lamp(m) { const T = window.THREE; m.blending = T.CustomBlending; m.blendSrc = m.blendDst = m.blendDstAlpha = T.OneFactor; m.blendSrcAlpha = T.DstAlphaFactor; }
  M3D.glow = { lamp, K, U, NEAR, COMMON, MARK, WIN, LAMP, LAMPS, HALO, STREAKS, pools };
})();
