// Seven by Seven, the 3D map: the mountains round the Las Vegas valley. Asked for by js/map3d.js only once the Las Vegas map is open
// (?m3d-lvhorizon=old: never, and the ring of js/map3d/icons-lv2.js lvSetting as it was, which also stands in until this one is made, and where this file does not load).
// One mesh, one draw, no shadow, no texture. Three rings one behind another, each a crest line at the real bearings, distances and heights, from
// which spurs run down towards the valley with gullies between them: every spur has a side to the sun and a side away from it.
// A camera that looks down a little has the true horizon over the top of its picture, and saw only the mountains' lower slopes, as bands. There the ring stands
// nearer: a point r away is drawn at r / (1 + q r), its height in proportion. That moves every mountain down the picture by one and the same angle (q times the
// camera's height) and changes nothing else: not a bearing, not a shape, not what stands before what; their feet stay on the valley's floor. The sky over them goes
// down by the same angle (js/map3d/paint.js, uDrop) and the camera sees no further than the ring (at, below). q is 0 for a camera that has the horizon in its picture, and for one far off or high up.
// World frame: x = map x, z = map y (south), y = up. Defines window.M3D.lvHorizon.
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const STRIP = [-4.8, -29.8, 18.4, 24.9];   // (the Strip's places, from its middle: west, north, east, south)
  const UNIT_KM = 0.143, TALL = 1.2;   // (TALL: how many times their real height over the valley the mountains are drawn; what is built, 1.25)
  // the rings, the farthest first (it is drawn first): [bearing from the middle of the Strip, kilometres, metres over the valley's floor, which rock]. Closed ones run all the way round.
  // Rock: 0 grey-brown limestone, 1 the red and cream sandstone of Red Rock, 2 dark volcanic rock
  const RINGS = [
    { wide: 9, spur: 5.2, seed: 3, closed: true, P: [
      [2, 60, 2400, 0], [9, 60, 2150, 0], [17, 60, 1750, 0], [27, 60, 1300, 0], [37, 56, 950, 0], [46, 46, 800, 0], [58, 42, 1050, 0], [70, 43, 850, 0], [86, 50, 750, 0], [101, 50, 850, 0], [115, 50, 900, 0], [131, 48, 700, 0], [146, 47, 650, 0],
      [161, 45, 1000, 2], [172, 45, 1380, 2], [180, 45, 1520, 2], [188, 45, 1250, 2], [198, 45, 850, 2], [208, 44, 900, 0], [217, 43, 1250, 0], [224, 42, 1700, 0], [230, 42, 1975, 0], [236, 42, 1500, 0], [243, 44, 1100, 0], [252, 50, 1500, 0], [262, 54, 1950, 0], [272, 56, 2200, 0], [281, 56, 2450, 0],
      [287, 56, 2560, 0], [290.2, 56, 2751, 0], [292.6, 56, 2620, 0], [295.2, 56, 3012, 0], [297.4, 56, 2700, 0], [299.4, 55, 2900, 0], [302.5, 55, 2450, 0], [309, 55, 2050, 0], [317, 56, 1600, 0], [326, 58, 1150, 0], [333, 60, 1050, 0], [340, 61, 1500, 0], [348, 61, 1950, 0], [355, 60, 2250, 0]] },
    { wide: 5, spur: 6, seed: 11, closed: true, P: [
      [5, 33, 1495, 0], [10, 33, 1180, 0], [17, 33, 760, 0], [27, 32, 480, 0], [45, 31, 330, 0], [70, 30, 260, 0], [97, 30, 260, 0], [108, 30, 430, 2], [115, 30, 490, 2], [123, 30, 400, 2], [138, 30, 240, 2], [160, 31, 260, 2], [185, 31, 300, 2], [205, 31, 360, 0], [222, 30, 480, 0], [238, 29, 620, 1], [249, 29, 860, 1],
      [257, 30, 1330, 1], [264, 30, 1480, 1], [271, 30, 1400, 1], [277, 31, 1480, 0.6], [281, 32, 1660, 0], [285, 32, 1860, 0], [290, 32, 1560, 0], [297, 32, 1000, 0], [306, 33, 560, 0], [320, 33, 330, 0], [336, 33, 380, 0], [348, 33, 700, 0], [357, 33, 1150, 0]] },
    { wide: 3, spur: 5.6, seed: 23, P: [[65, 15.5, 0, 0], [69, 16, 250, 0], [73, 16.5, 405, 0], [76.5, 17, 340, 0], [80, 17, 618, 0], [83, 17, 500, 0], [87, 17, 290, 0], [93, 17, 0, 0]] },
    { wide: 3.4, spur: 5.2, seed: 31, P: [[147, 21, 0, 2], [154, 20.5, 380, 2], [160, 20, 780, 2], [165, 20, 928, 2], [169, 20, 760, 2], [176, 20, 460, 2], [185, 21, 210, 2], [194, 22, 0, 2]] }];
  // a colour of each rock in the light, and one of the paler rock laid across it (linear)
  const ROCK = [[[0.50, 0.345, 0.225], [0.62, 0.46, 0.32]], [[0.52, 0.235, 0.135], [0.74, 0.52, 0.35]], [[0.30, 0.185, 0.135], [0.38, 0.25, 0.18]]];

  // (a generator, a step half a millisecond or a little more: js/map3d.js lvhTurn)
  function* shape(THREE, g, mid, low) {
    const P = [], A = [], B = [], T = [], I = [], RAD = Math.PI / 180; let t0 = performance.now(); const late = () => performance.now() - t0 > .5; function* rest() { yield; t0 = performance.now(); }
    const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const at = (R, deg) => { const L = R.P, n = L.length; for (let i = 0; i < (R.closed ? n : n - 1); i++) { const a = L[i], b = L[(i + 1) % n], s = ((b[0] - a[0]) % 360 + 360) % 360, u = (((deg - a[0]) % 360 + 360) % 360) / s; if (u <= 1) { const v = u * u * (3 - 2 * u), w = u + (v - u) * 0.55; return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * w); } } return [L[0][1], 0, L[0][3]]; };
    // the rows from the crest down: how far towards the valley (of the ring's width), then what is left there of the crest's height on a ridge, on a flank and in a gully
    const ROWS = [[-0.35, 0.60, 0.56, 0.50], [0, 1, 1, 1], [0.20, 0.76, 0.66, 0.54], [0.46, 0.47, 0.37, 0.25], [0.75, 0.19, 0.14, 0.08], [1, 0, 0, 0]], NR = ROWS.length, NK = 8;
    // a mountain, across: 0 its summit and the spur that runs down from it, 4 a lesser top and spur, 2 and 6 the gullies between; [the crest's height there, ridge (0), flank (1) or gully (2), how far its foot comes out]
    const ACROSS = [[1, 0, 1], [0.90, 1, 0.94], [0.79, 2, 0.82], [0.80, 1, 0.88], [0.86, 0, 0.94], [0.76, 1, 0.88], [0.71, 2, 0.80], [0.85, 1, 0.92]];
    for (const R of RINGS) {
      const d0 = R.closed ? 0 : R.P[0][0], span = R.closed ? 360 : R.P[R.P.length - 1][0] - d0, NS = Math.round(span / R.spur), NC = NS * NK, n = R.closed ? NC : NC + 1, v0 = P.length / 3, id = j => R.closed ? (j + NC) % NC : clamp(j, 0, NC), cell = span / NC, of = (s, k) => rnd(((s % NS) + NS) % NS, R.seed + k);
      for (let i = 0; i < NR; i++) for (let j = 0; j < n; j++) { if (!(j & 7) && late()) yield* rest();
        const s = Math.floor(j / NK), k = j % NK, t = k / NK, [f, ...left] = ROWS[i], [top, kind, out] = ACROSS[k], both = g => (1 - t) * (of(s, g) - 0.5) + t * (of(s + 1, g) - 0.5);
        // no mountain as wide as the next, nor its spur straight: a ridge wanders as it comes down, and what lies beside it goes with it
        const deg = d0 + j * cell + (R.closed || (j && j < NC) ? both(6) * 3.6 * cell + (of(j, 1) - 0.5) * 0.5 * cell + (i > 1 ? both(12) * 7 * cell * f + both(6 + i) * 1.2 * cell : 0) : 0), [km, m, rock] = at(R, deg);
        const big = kind === 0 ? (k ? 0.88 + 0.26 * of(s, 2) : 0.90 + 0.20 * of(s, 3)) : 0.93 + 0.14 * of(j, 4), up = top * big * left[kind], h = m * up, r = (km - R.wide * f * (f > 0 && i < NR - 1 ? out : 1)) / UNIT_KM, x = Math.sin(deg * RAD), z = -Math.cos(deg * RAD);
        P.push(mid[0] + x * r, low + h / 1000 / UNIT_KM * TALL, mid[1] + z * r);
        A.push(i === NR - 1 ? 0 : clamp(m / 90, 0, 1), km, h / 1000, i === NR - 1 ? 0 : i === 0 ? 1 : up);
        const dark = rock >= 2, a = dark ? 2 : 0, mix = dark ? 0 : clamp(rock, 0, 1); for (let c = 0; c < 3; c++) T.push(ROCK[a][0][c] + (ROCK[1][0][c] - ROCK[a][0][c]) * mix); T.push(mix); for (let c = 0; c < 3; c++) B.push(ROCK[a][1][c] + (ROCK[1][1][c] - ROCK[a][1][c]) * mix);
      }
      for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NC; j++) { const a = v0 + i * n + id(j), b = v0 + i * n + id(j + 1), c = a + n, d = b + n; if (j % 4 > 1) I.push(a, d, b, a, c, d); else I.push(a, c, b, b, c, d); }   // (cut so that a ridge is one clean edge)
      yield* rest();
    }
    // (the normals as three.js makes them, computeVertexNormals: the sum of the faces' at each corner)
    const N = new Float32Array(P.length); for (let t = 0; t < I.length; t += 3) { if (!(t & 127) && late()) yield* rest(); const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = P[c] - P[b], y = P[c + 1] - P[b + 1], z = P[c + 2] - P[b + 2], u = P[a] - P[b], v = P[a + 1] - P[b + 1], w = P[a + 2] - P[b + 2], nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u; for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; } yield* rest(); const F = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); F('position', P, 3); F('aR', A, 4); F('aT', T, 4); F('aB', B, 3); F('normal', N, 3); g.setIndex(I);
  }

  // PT: js/map3d/paint.js, whose shared numbers of the sky's state (night, cloud, rain, fog, the hour's colours) the rock takes, so that every state is followed with nothing asked of js/map3d.js
  function material(THREE, PT, mid, low) {
    const U = Object.assign({ uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, m3dS: { value: PT.state }, uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3(mid[0], low, mid[1]) }, uSnow: { value: 0 }, uHigh: { value: 0 }, uIn: { value: 0 } }, PT.FOGU);   // (uEye: the camera's x and z, and q; uHigh: 1 for a camera high over the whole valley, which sees the ring as a map does: quieter)
    return new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide,
      vertexShader: `uniform vec3 uEye; uniform vec3 uMid; attribute vec4 aR; attribute vec4 aT; attribute vec3 aB; varying vec4 vR; varying vec4 vT; varying vec3 vB; varying vec3 vP; varying vec3 vN;
void main() { vR = aR; vT = aT; vB = aB; vN = normal; vP = position - uMid; vec2 v = position.xz - uEye.xy; float s = 1.0 / (1.0 + uEye.z * length(v));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(uEye.x + v.x * s, uMid.y + vP.y * s, uEye.y + v.y * s, 1.0); }`,
      fragmentShader: `uniform vec3 uSun; uniform vec4 m3dS; uniform float uSnow; uniform float uHigh; uniform float uIn; ${PT.FOGH}varying vec4 vR; varying vec4 vT; varying vec3 vB; varying vec3 vP; varying vec3 vN;
float h2(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() { float night = m3dS.x, day = 1.0 - night, gold = smoothstep(0.0, 0.32, m3d_k3.y) * day, dull = clamp(m3dS.y + m3dS.w, 0.0, 1.0), km = vR.y;
  // the light: from the sun's side along the range, whatever its bearing, or a range that stands towards the sun would be one flat shade
  vec3 F = normalize(cross(dFdx(vP), dFdy(vP))); if (F.y < 0.0) F = -F; vec3 N = normalize(mix(normalize(vN), F, 0.30)); vec2 out2 = normalize(vP.xz), side = vec2(-out2.y, out2.x), sun = normalize(uSun.xz + 1e-4);
  float a = dot(sun, side), l = dot(N, normalize(vec3(side * (a < 0.0 ? -1.0 : 1.0) * smoothstep(0.0, 0.05, abs(a)) * 0.95 - out2 * 0.25, 0.50).xzy)), lit = mix(smoothstep(0.16, 0.56, l), 0.75, 0.7 * uHigh), top = smoothstep(0.56, 0.90, l);
  vec2 wp = vec2(atan(vP.x, -vP.z) * 46.0, vP.y * 0.5); float w = mix(n2(wp), n2(vec2(abs(wp.x), wp.y)), smoothstep(139.5, 144.0, abs(wp.x))), lay = vR.z + 0.10 * (w - 0.5), band = smoothstep(0.62, 0.72, lay) * (1.0 - smoothstep(1.02, 1.12, lay)) + 0.55 * smoothstep(0.30, 0.36, lay) * (1.0 - smoothstep(0.43, 0.49, lay));   // (the pale rock lies across a range in two level bands, a broad one over a narrow one; w: one noise on both sides of due south, where the bearing jumps)
 
  vec3 rock = mix(vT.rgb, vB, band * mix(0.30, 0.62, vT.w)); rock *= 0.80 + 0.30 * lit + 0.14 * top;
  vec3 shade = rock * vec3(0.30, 0.32, 0.46) + vec3(0.030, 0.036, 0.085); vec3 c = mix(shade, rock, lit * (1.0 - 0.55 * dull));
  float sn = uSnow * smoothstep(1.98, 2.12, vR.z + 0.30 * (w - 0.5) + 0.14 * (n2(vec2(wp.x * 3.7, 3.0)) - 0.5) - 0.16 * lit); c = mix(c, mix(vec3(0.42, 0.53, 0.76), vec3(0.95, 0.96, 0.98), lit), sn * 0.92);
  c = mix(c, mix(vec3(0.21, 0.095, 0.17), vec3(0.98, 0.42, 0.20) * (0.72 + 0.30 * top), lit) * (1.0 + 0.25 * sn), 0.72 * gold);
  c = mix(c, mix(vec3(0.008, 0.009, 0.028), vec3(0.021, 0.024, 0.058), lit) * (1.0 + 1.6 * sn), night);
  // the air: bluer and paler ring by ring; at the feet the valley's own dust, into which its floor runs out; under cloud, in rain and in fog the state's haze
  float far = smoothstep(14.0, 62.0, km), foot = 1.0 - smoothstep(0.0, mix(0.20, 0.34, far), vR.w);
  vec3 blue = mix(mix(vec3(0.42, 0.55, 0.76), vec3(0.80, 0.40, 0.38), 0.75 * gold), vec3(0.024, 0.021, 0.054), night), dust = ${PT.LVDUST};
  c = mix(c, blue, mix(0.06, 0.44, far) * (1.0 - 0.25 * night)); c = mix(c, dust, foot * mix(0.55, 0.80, far));
  c = mix(c, mix(m3d_hz, m3d_hz * 0.80, 1.0 - far), dull * mix(0.66, 0.90, far) * mix(1.0, 0.55, night)); c = mix(c, m3d_hz, dull * foot * 0.6);
  gl_FragColor = vec4(c, smoothstep(0.0, 0.85, vR.x) * uIn * (1.0 - 0.35 * uHigh));
  #include <colorspace_fragment>
}` });
  }

  // make(THREE, { PT, mid: [x, z] the middle of the Strip, low: the floor's height }) -> { mesh, at(c, top), U, shape(), free() }
  //   shape(): a generator that makes its geometry, which make leaves empty; free(): that given back (away from Las Vegas)
  //   at(c, top): before each frame. c: the camera (js/map3d.js camOf), top: how high the top of the picture looks, in radians over the level.
  //   Returns how far down the sky goes with the mountains (radians) and how far the camera need see: { drop, far } (far 0: as far as it would)
  function make(THREE, o) {
    const geo = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geo, material(THREE, o.PT, o.mid, o.low)), U = mesh.material.uniforms, R = { drop: 0, far: 0, q: 0 }; mesh.renderOrder = -2; mesh.frustumCulled = false;
    function at(c, top) {
      const want = 1 - smooth(top, -0.035, 0.105), near = Math.max(70, c.d * Math.sin(c.ph) + 35);   // (near: no mountain comes nearer than that, clear of the Strip's far end)
      // (clear: and panned off the Strip's end, no foot comes nearer than 8 units behind its corners. gap: how far behind one the feet stand: 160, but behind the east side 69, Frenchman Mountain, and behind the south 92, Black Mountain)
      let clear = 1; for (const X of [STRIP[0], STRIP[2]]) for (const Z of [STRIP[1], STRIP[3]]) { const x = o.mid[0] + X - c.px, z = o.mid[1] + Z - c.pz, l = Math.hypot(x, z) || 1, gap = 160 - Math.max(91 * smooth(x / l, 0.1, 0.5), 68 * smooth(z / l, 0, 0.4)); clear = Math.min(clear, 1 / (l + 8) - 1 / (l + gap)); }
      const q = want * Math.min(Math.max(0, 1 / near - 1 / 125), clear, 0.075 / Math.max(c.py, 0.5));
      U.uEye.value.set(c.px, c.pz, q); U.uHigh.value = smooth(c.py, 90, 300); R.q = q; R.drop = q * c.py; R.far = q > 1e-5 ? 1 / (q + 1 / (640 + 730 * (1 - smooth(q, 0, 0.0012)))) : 0; return R;
    }
    return { mesh, at, U, shape: () => shape(THREE, geo, o.mid, o.low), free() { geo.dispose(); for (const k of Object.keys(geo.attributes)) geo.deleteAttribute(k); geo.setIndex(null); } };
  }
  M3D.lvHorizon = { make, TALL };
})();
