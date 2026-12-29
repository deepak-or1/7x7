// Painted sky, sea, terrain and architecture for the 3D map. The palette is applied in
// refreshPalette, followed by the live sky. Update the shared shader uniforms in after()
// so changes to the light or weather don't require a new material or another render pass.
(function () {
  'use strict';
  window.M3D = window.M3D || {};

  // Lighting, palette and surface controls for the 3D benchmark.
  const qn = (k, d) => { const q = new RegExp('[?&]m3d-p' + k + '=([\\d.]+)').exec(location.search); return q ? +q[1] : d; };
  const HK = {
    sat: qn('hsat', 0.8), shade: qn('hshade', 1.5), wall: qn('hwall', 0.25), band: qn('hband', 0.2),
    lift: qn('hlift', 0.45), roof: qn('hroof', 0.075), sun: qn('hsun', 1.25), bounce: qn('hbounce', 0.7), grade: qn('hgrade', 0.3), glass: Math.min(1, qn('hglass', 1)), tower: qn('htower', qn('gtown', 1) > 0 ? 1 : 0.88)
  };
  // The skyline's pop: towers told apart by light and dark, near ones from far ones, a sky with an edge to it in their glass, a fuller night. ?m3d-pop=strong (the default), soft, or 0 the picture
  // without it, no line of a shader changed. k: how far light and shade are pushed (value alone: a colour's strength is held to what soft has, so strong is deeper and brighter and no more coloured);
  // n: the night's lamps and their glow; ink, tone: the last stage's line and contrast (js/map3d/post.js); cap: how strong a blue a building may show before the last stage's contrast (which adds about a tenth), (max - min) / max
  const PO = (() => { const m = /[?&]m3d-pop=([a-z0-9]*)/.exec(location.search), v = m ? m[1] : ''; return v === '0' ? null : v === 'soft' ? { k: 1, n: 1, ink: 1, tone: 1, cap: 0.84 } : { k: 1.6, n: 1.45, ink: 1.25, tone: 1.35, cap: 0.80 }; })();
  // No pale edge, veil or spill round a building (?m3d-aura=mix, the default; a; b; old: the picture before it, no line of a shader changed). What drew one: the mist the pop laid on the rows behind
  // the near towers (POPB below, 0.85 of the way to the haze's colour at their feet), a second breath of it, the light along the edges and by day the glow (js/map3d/post.js). a: the rows behind stand
  // back by their lights a little lower and cooler, and nothing is made paler. b: they keep all their contrast. Both: the edges have their ink alone, the glow is the night's, and pale glass shows no white
  // sky. San Francisco's towers seen by day from across the water also have back the depth of colour they had, by FV: from, to: the camera's distance to what it looks at, in map units; out0, out1: how far out
  // over the bay it stands from the waterfront at the Ferry Building (towards the north-east), so no view from the land has it; x0, x1: how far east, so not Oakland's; sat, low: how much colour, and (a alone) how much lower the lights.
  // a alone, by day: far buildings stand in the same air as the hills under them (distanceTint below, which gives them less than half of it otherwise), by their depth from the camera and never more than the hills have: air0, air1:
  // from how far to how far, in map units of 143 m (3 to 6.1 km); own: from where the lower lights of a leave it to this air; air, gold: how much of the ground's share, by day and at the golden hour; pale: how far its blue goes to the horizon's own haze; dark, light: how
  // far the darks come up to lo (less so at the golden hour) and the lights down to hi, all colours of a building moved alike, so a hue stays and only light and shade draw together
  // mix stands between a and b, by its own numbers over a's (the line under FV): low: the lights behind lower by half of a's at most; cool: the share of a's cooler tint on those rows; air0, air1: the far air starts later (3.9 km) and
  // is full only at the farthest hills (7.1 km); air, gold, dark, light: about half of a's effect on light and shade; keep: how much of the colour that air would wash out of a house is left in it (0 as a, 1 all of it)
  const AU = (() => { const m = /[?&]m3d-aura=([a-z0-9]*)/.exec(location.search), v = m ? m[1] : ''; return v === 'old' ? 0 : v === 'b' ? 2 : v === 'a' ? 1 : 3; })(), MIX = AU === 3, FV = { from: 15, to: 22, out0: 6, out1: 13, x0: 465, x1: 480, sat: 0.62, low: 0.16, air0: 21, air1: 43, own: 28, air: 0.76, gold: 0.92, dark: 0.80, light: 0.68, lo: 0.47, hi: 0.555, pale: 0.5 };
  if (MIX) Object.assign(FV, { low: 0.08, cool: 0.5, air0: 27, air1: 50, own: 34, air: 0.60, gold: 0.70, dark: 0.42, light: 0.38, keep: 0.7 });
  const AC = /[?&]m3d-look=0(?:&|$)/.test(location.search) ? 0 : AU, AF = AC === 1 || AC === 3;   // (AF: a and mix, which have the lower lights and the far air; the plain buildings of ?m3d-look=0 lose what was laid round them and nothing of their colour changes: AC, AU's part in colour, is 0 there)
  // The plain day's sun, lower and from the south-west (222 degrees round, 40 up), so every building shows a lit side and a shaded
  // one and throws a long shadow across its street; with it a softer shadow edge (r, against 2.5), a wider bias so the grazing light
  // does not stripe the walls (nb), a little less sun, which now meets the walls nearly square on (i), and a good deal more of the sky's
  // light so the long shadows are a pale shade and the streets under them stay bright (h).
  // ?m3d-sun=high: the high southern sun as before (172 round, 46 up). The night keeps its own light, and js/map3d.js skyLook gives
  // all of it back as the golden hour, the cloud or the fog comes in (whole by four tenths of any), so those hours are lit as before
  const LOW = /[?&]m3d-sun=high(?:&|$)/.test(location.search) ? null : { az: 222, el: 40, i: 0.93, h: 1.5, r: 3.4, nb: 2 };
  // Optional detail in the shared terrain, shadow and water shaders.
  const GK = (() => { const full = qn('gfull', 1) > 0, on = k => qn('g' + k, 1) > 0; return { water: on('water'), fix: on('fix'), full, ground: full && on('ground'), shade: full && on('shade'), trees: full && on('trees'), cloud: full && on('cloud'), boats: full && on('boats') }; })();
  // The colour of the shade by day (?m3d-tint=old: as it was). A white or pale wall out of the sun came out lilac: the colour laid over the shade (vt, in after()) was a
  // violet, and the warm light thrown back from the street (the bounce, in chunks()) had too little green to balance the sky's blue, so the two made purple. Both now
  // have their green: a white wall in shade is a cool grey-blue, about as bright as before. The night keeps its own
  const TN = !/[?&]m3d-tint=old(?:&|$)/.test(location.search);
  const SFG = !/[?&]m3d-sfglitch=old(?:&|$)/.test(location.search);   // ?m3d-sfglitch=old: the yards' brown stains and their blue rims, the line over the horizon and City Hall's dim dome, as they were
  const GLI = !/[?&]m3d-glitch=old(?:&|$)/.test(location.search);   // ?m3d-glitch=old: the ground, the water, the fog and the shell of St. Mary's with their faults, as they were (js/map3d.js, coast.js, fabric.js, roads.js and models.js have the rest)
  const DT = !/[?&]m3d-detail=0(?:&|$)/.test(location.search);   // ?m3d-detail=0: the roofs' colours and the street's band as they were, without shopfronts (js/map3d/real.js has the rest)
  const EBL = window.M3D.land && window.M3D.land.EB || null;   // (Lake Merritt's own water; ?m3d-eastbay=old: null, and nothing below changes)
  // The shared uniform (m3dG, in every standard material: x the ambient motion's seconds, y 1 at the governor's best level, 0 below it, where
  // G's new detail is left out first). A plain object, not a THREE.Vector4: THREE.UniformsUtils.clone copies it by reference, so one write reaches all
  // (z and w: the night's middle distances, see NM below)
  const SH = { x: 0, y: 1, z: 0, w: 0 };
  const FR = window.M3D.far || null, FRN = !!FR && FR.N;   // (js/map3d/far.js: the night and the day from afar; null with ?m3d-night=old&m3d-far=old: nothing below changes)
  // The night between the whole city and a few blocks (?m3d-nightmid=0: as it was, to compare). From the whole city the places' colours are the map, so
  // they stand bright; close in the ground is streets and the lit windows lead. Between the two the bright ground stayed while the houses on it were
  // already night: dark blocks on a poster. So the ground's tone now goes with the camera's distance. Two amounts, both 0 by day, in the quiz and with the
  // switch off (js/map3d.js updateScene sets them each frame; m3dG.z and m3dG.w in the shaders):
  //   z: how far the land is taken into the night: 0 from the whole city (d1, the camera's distance), 1 from about a district (d0) and all the way in
  //   w: the same, but gone again close in (from d2 to d3): what is only for views where a window is under a few pixels: the sheen on the water, the pools of light
  // A place's colour keeps its hue and gives up its brightness: every hue is brought to nearly one dark value, so a yellow and a blue are both night and still
  // two colours, and what is bright on the ground is only what is lit: the warm light of the streets, strongest in the middle of a town
  const NM = { on: !/[?&]m3d-nightmid=0(?:&|$)/.test(location.search), d0: qn('nd0', 95), d1: qn('nd1', 262), d2: qn('nd2', 52), d3: qn('nd3', 26),
    at(d) { if (!this.on) return [0, 0]; const f = (a, b) => { const t = Math.max(0, Math.min(1, Math.log(d / a) / Math.log(b / a))); return t * t * (3 - 2 * t); }, z = 1 - Math.pow(1 - f(this.d1, this.d0), 3); return [z, z * f(this.d3, this.d2)]; }   // (the power: half way in brightness as the eye takes it, not in light)
  };
  // sky controls, each on unless its dial says otherwise: paper (?m3d-pgpaper=0 the green overview back), town (?m3d-pgtown=0 the
  // towers as before), heaps (?m3d-pgheaps=1 round one's separate heaps; the big bank by default)
  const SK = { paper: qn('gpaper', 1) > 0, town: qn('gtown', 1) > 0, heaps: qn('gheaps', 0) > 0 };
  // ---- the Las Vegas valley (js/map3d/land.js VALLEY; ?m3d-valley=old none of it) ----
  // dst: x 1 while the map is over Las Vegas (desert, below): the ground's far haze and the sky follow it. m3dDust: the haze of the desert, a pale warm dust, over the ground and the freeways, in place of the bay's blue
  const LVV = !/[?&]m3d-(?:valley=old|vegas=old|look=0|parks=off|ground=old)(?:&|$)/.test(location.search), LVB = !/[?&]m3d-valley=a(?:&|$)/.test(location.search), LVWASH = 0.635;   // (LVWASH: how much of a place's own colour b's ground takes at most, far off)
  // (LVH: with the mountains of js/map3d/lvhorizon.js the sky over them goes down the picture by the angle they do, uDrop, in radians; ?m3d-lvhorizon=old no line of a shader changed.
  // LVDUST: the dust at the mountains' feet (linear), into which the floor runs out too; m3d_dst.y: how much nearer the mountains stand, that file's q; -1: the old ring is drawn, and the ground is as it was with it, LVFOOT)
  const LVH = LVV && !/[?&]m3d-lvhorizon=old(?:&|$)/.test(location.search), LVDUST = 'mix(mix(mix(vec3(0.62, 0.48, 0.34), m3d_hz, 0.12), vec3(0.86, 0.40, 0.25), 0.75 * gold), vec3(0.115, 0.072, 0.066), night)';
  // LVBACK: the ground behind the mountains, as far off as they stand (dst.y), is the sky's own foot, or its end shows over them as a straight edge; lo: from the north-east round to the south-west, where they stand nearer, the ranges are low, and it is so from their crest on (sb: what the sky ends in over it; by night LVSKY's foot, laid on as thinly as there, under skyR's band of city light)
  const LVBACK = `      { vec3 sb = mix(mix(vec3(0.88, 0.79, 0.66), vec3(1.0, 0.50, 0.19), smoothstep(0.0, 0.65, m3d_k3.y)), mix(mix(m3d_hz, vec3(0.24, 0.135, 0.125), 0.70), vec3(0.103, 0.099, 0.205), 0.76 * m3d_k3.x), m3dS.x); vec2 v = (uPkCam * vec4(-vViewPosition, 1.0)).xz - cameraPosition.xz; v = cameraPosition.xz + v / max(1.0 - m3d_dst.y * length(v), 0.1);
        float lo = smoothstep(0.0, 0.0004, m3d_dst.y) * smoothstep(-0.10, 0.12, dot(normalize(v - vec2(4890.5, 2131.6)), vec2(0.783, 0.623))), back = smoothstep(mix(400.0, 315.0, lo), mix(480.0, 365.0, lo), length(v - mix(vec2(4894.0, 2106.0), vec2(4890.5, 2131.6), lo)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(max(mix(sb, m3d_hz, dl), 0.0), vec3(0.4545)), back); }`;
  const LVFOOT = `    { float nt = m3dS.x, gd = smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - nt), R = length((uPkCam * vec4(-vViewPosition, 1.0)).xz - vec2(4894.0, 2128.0)); vec3 a2 = mix(mix(m3d_hz, vec3(0.50, 0.62, 0.78), 0.45 * (1.0 - nt) * (1.0 - gd)), vec3(0.92, 0.50, 0.38), 0.5 * gd); a2 = pow(max(a2, 0.0), vec3(0.4545));
      float dl = clamp(m3dS.y + m3dS.w, 0.0, 1.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, a2, max(mix(0.34, 0.60, max(gd, nt)) * smoothstep(66.0, 112.0, R) * smoothstep(50.0, 130.0, vFogDepth), dl * smoothstep(66.0, 112.0, R) * smoothstep(40.0, 120.0, vFogDepth) * 0.92) * mix(1.0, 0.55, nt)); }   // (at the mountains' feet: the haze of lvSetting, so floor and slope meet in one tone)`;
  // the sky's two shared uniforms, as SH: m3dS (x night, y the cloud deck, z rain, w fog, each 0 to 1) and m3dP, the state's colours and
  // numbers (linear), one vec3 each, named in the shaders by P_ below; set by after() each time the look is made
  const SS = { x: 0, y: 0, z: 0, w: 0 }, P_ = ['inD', 'inW', 'inS', 'w0', 'w1', 'w2', 'w3', 'hz', 'sm', 'zn', 'cr', 'bc', 'bd', 'ft', 'fa', 'vt', 'k1', 'k2', 'gc', 'c0', 'c1', 'c2', 'c3', 'rim', 'warm', 'dk0', 'dk1', 'k3', 'tw', 'tg', 'fsh', 'mD', 'mW', 'mS'].concat(PO ? ['pf'] : [], LVV ? ['dst'] : []), PC = new Float32Array(P_.length * 3);
  const PDEF = P_.map((n, i) => `#define m3d_${n} m3dP[${i}]`).join('\n');
  const rgb = h => { h = h.replace('#', ''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const toLin = c => { c /= 255; return c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const v3 = h => 'vec3(' + rgb(h).map(c => toLin(c).toFixed(4)).join(', ') + ')';   // a colour as the shaders hold it (linear)
  const lumL = h => { const q = rgb(h).map(toLin); return (q[0] * .2126 + q[1] * .7152 + q[2] * .0722).toFixed(4); };   // its luminance, linear
  const s3 = h => 'vec3(' + rgb(h).map(c => (c / 255).toFixed(4)).join(', ') + ')';  // a colour as the screen shows it

  // ---- the colours ----
  const COL0 = {
    haze: '#c2e6f2', zenith: '#115db9', skyMid: '#52afea',                              // the horizon (and what far land fades into), the top of the sky, between
    cloud: ['#fffcf1', '#d4e5fc', '#95afd9', '#758ec8'],                                // a cloud: its lit crown, its half tone, its shade, the deepest of its base
    keyC: '#ffe9b4', keyI: 1.95, keyAz: 172, keyEl: 46, hemiSky: '#c2cbff', hemiGround: '#f0dccd', hemiI: 2.4,  // a pale golden sun; the shade it leaves is the sky's blue-violet, not grey
    side: '#4d4f90', sideK: 0.2,
    water: '#2b7dcb', deep: '#1c4cab', shallow: '#4fc6cd', shore: 1.7, wash: '#ffffff', washK: 1,
    land: '#86b858', tree: '#14855c', treeK: 0.92, pale: '#fff7e8', glass: '#65a8cb',
    parks: ['#8ebe69', '#499066', '#a6c978', '#97bf40', '#0c765c', '#006364'],          // [lawn, deep, pale ground; trees light, dark; woods]
    walls: [['#f8ecd2', 0.34], ['#fdf7ea', 0.56], ['#f4d8bf', 0.68], ['#efe3ae', 0.78], ['#d5e6d6', 0.87], ['#d6e1f0', 0.94], ['#f2cdca', 1]],   // cream, warm white, and a few soft pastels: [colour, up to this share]
    roofs: [['#b86950', .26], ['#ad5948', .38], ['#bd8566', .51], ['#687d88', .67], ['#457774', .76], ['#898e92', .9], ['#d4b798', 1]],
  };
  // the same colours held back towards their own grey (HK.sat, the sun's colour too, or a cream wall in sun turns lemon; the sky's light and the clouds by its square root, so the shade stays violet; the sky by its 0.6th power, so it stays a deep blue)
  const lift = (h, k) => { const c = rgb(h), w = rgb('#f7ecd9'); return '#' + c.map((v, j) => Math.round(v + (w[j] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const hold = (h, k) => { const c = rgb(h), y = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, y + (v - y) * k))).toString(16).padStart(2, '0')).join(''); };
  // G's fixes (fix): the land a calmer green, nearer the parks'; the walls a warm cream (not lemon), a step less bright
  const BASE = GK.fix ? Object.assign({}, COL0, { land: '#7aad5e', walls: [['#f2e4cc', 0.34], ['#f6ede0', 0.56], ['#efd4bd', 0.68], ['#e8d3b6', 0.78], ['#d3e1d2', 0.87], ['#d4ddea', 0.94], ['#eecdca', 1]] }) : COL0;
  const COL = (() => { const k = HK.sat, kl = Math.sqrt(k), ks = Math.pow(k, 0.6), o = {}, LIGHT = /^(hemiSky|hemiGround|side|cloud|wash|pale)$/, SKY = /^(zenith|skyMid|haze)$/;
    for (const n in BASE) { const v = BASE[n], kk = LIGHT.test(n) ? kl : SKY.test(n) ? ks : k; o[n] = typeof v === 'string' ? hold(v, kk) : Array.isArray(v) ? v.map(e => typeof e === 'string' ? hold(e, kk) : Array.isArray(e) ? [hold(e[0], kk), e[1]] : e) : v; }
    o.roofs = COL0.roofs.map(([h, x], j) => [hold(lift(h, HK.roof), j > 2 ? kl : k), x]);   // (the roofs a step lighter too: lit, they read warm and bright beside the walls in shade, not as dark brick; the slate and the teal held less, or they go grey)
    return o; })();
  const tint = (v, k) => 'vec3(' + v.map(x => (1 + (x - 1) * k).toFixed(4)).join(', ') + ')';   // a tint (a colour's multiplier), its pull away from white scaled by k
  const pickOf = (list, x) => list.slice(0, -1).map(([h, k]) => `${x} < ${k.toFixed(2)} ? ${v3(h)} : `).join('') + v3(list[list.length - 1][0]);

  // ---- G's clouds (fix): heaps, one to each cell of 4.5 degrees of the compass (a phone's view is about 9 wide), each at a place, width and
  // height of its own, clear sky between them, about one in eight cells left empty; fit scales them all down when the view is steep, so the
  // highest stays under the top of the screen. P: the names' prefix (the sky's shader and the shared chunk each have their own)
  const CLOUDG = P => `float ${P}h1(float n) { return fract(sin(n * 127.1 + 31.7) * 43758.5453); }
float ${P}top(float A, float fit) { float ic = floor(A / 4.5), best = 0.0, wf = mix(1.45, 1.0, fit);
  for (int k = -1; k <= 1; k++) { float i = ic + float(k), im = mod(i, 80.0), on = step(${qn('gskip', 0.12).toFixed(3)}, ${P}h1(im * 2.31 + 0.7)), hw = 1.15 + 1.0 * ${P}h1(im * 7.7 + 1.3), ht = 1.3 + 4.6 * pow(${P}h1(im * 5.3 + 2.9), 1.3);
    float c = (i + 0.5 + (${P}h1(im * 3.1 + 5.2) - 0.5) * 0.36) * 4.5, d = (A - c) / (hw * wf); if (abs(d) < 1.0) best = max(best, on * ht * pow(1.0 - d * d, 0.55)); }
  return best * fit; }`;

  // ---- the big bank (the sky's default; 5's clouds): how high it stands over its base at a compass bearing (degrees). P: the names' prefix ----
  const CLOUDB = P => `float ${P}h11(float n) { return fract(sin(n * 127.1 + 31.7) * 43758.5453); }
float ${P}n1(float x, float per) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(${P}h11(mod(i, per)), ${P}h11(mod(i + 1.0, per)), f); }
float ${P}bank(float A) { float m = ${P}n1(A / 15.0, 24.0), t = smoothstep(0.3, 0.68, m), w = ${P}n1(A / 4.0 + 3.0, 90.0); return t * (0.3 + 0.7 * w * w) * ${qn('high', 6.2).toFixed(2)} + smoothstep(0.06, 0.3, m) * (0.35 + 1.0 * ${P}n1(A / 2.0, 180.0)); }`;

  // ---- the look's numbers, laid over the light theme's (js/map3d.js refreshPalette) ----
  let MW = null;   // (main's own water, deep to shallow, as this refresh had it before the look: the overview's calm eases towards it)
  function look(L, f, S, dark, was) {   // (was: by night main's own light, for Las Vegas, a lens and the quiz)
    MW = [L.deep, L.water, L.shallow];
    if (dark) { nightLook(L, f); if (FRN && !was) { L.key = Object.assign({}, FR.MOON.key); L.hemi = Object.assign({}, FR.MOON.hemi); } return; }
    const T = { key: L.key, hemi: L.hemi, castA: L.castA }, low = dark ? null : LOW;   // (today's light at this hour, before the look's own)
    L.haze = COL.haze; L.zenith = COL.zenith; L.glowK = 0;
    L.key = { c: COL.keyC, i: COL.keyI, az: dark ? T.key.az : qn('gaz', low ? low.az : COL.keyAz), el: dark ? T.key.el : qn('gel', low ? low.el : COL.keyEl) }; L.hemi = { sky: COL.hemiSky, ground: COL.hemiGround, i: COL.hemiI };   // (by day the look's own sun, in the south, so the faces most views see are the lit ones: main's daytime light comes from the north and leaves them in shade; js/map3d.js skyLook still swings it to the real sun at golden hour and lifts it under cloud. By night main's light. Dials ?m3d-pgaz, ?m3d-pgel)
    {   // the sun and the sky's light at today's strengths (each scaled for its own colour's weight), so the shade is as dark as today's; the hues stay the look's
      const yl = h => { const q = rgb(h).map(toLin); return q[0] * .2126 + q[1] * .7152 + q[2] * .0722; }, s = HK.shade;
      const ki = T.key.i * yl(T.key.c) / yl(COL.keyC), hi = T.hemi.i * (3 * yl(T.hemi.sky) + yl(T.hemi.ground)) / (3 * yl(COL.hemiSky) + yl(COL.hemiGround));   // (the sky's colour weighs most: most of what is seen faces up)
      L.key.i = (COL.keyI + (ki - COL.keyI) * s) * HK.sun * (low ? low.i : 1); L.hemi.i = (COL.hemiI + (hi - COL.hemiI) * s) * (low ? low.h : 1);
      L.low = low ? { r: L.shadowR, i: low.i, h: low.h, az: qn('gaz', COL.keyAz), el: qn('gel', COL.keyEl) } : null; L.shadowNB = 1; if (low) { L.shadowR = low.r; L.shadowNB = low.nb; }   // (L.low: what the low sun changed, as it was before, for skyLook to give back)
    }
    L.side = COL.side; L.sideK = COL.sideK; L.sideC = f.lin(COL.side);
    L.water = COL.water; L.deep = COL.deep; L.shallow = COL.shallow; L.shore = COL.shore; L.wash = COL.wash; L.washK = COL.washK;
    L.wave = 0.025; L.glint = 0; L.waterRough = 0.95; L.castA = T.castA;
    if (!SK.paper) { L.landHex = COL.land; L.land = f.lin(COL.land); }   // (paper: the land outside the places keeps main's paper colour, as main's overview; green where main is green, its parks)
    else { L.landHex = f.mixHex(L.landHex, '#000000', qn('gpd', 0.1)); L.land = f.lin(L.landHex); }   // (a step darker, as the painted sun lights it more than main's: seen from above it then reads as main's tone)
    L.tree = COL.tree; L.treeK = COL.treeK; L.pale = COL.pale; if (!S) L.fogK = 0;            // (no fog bank: a clear day; under the Sky appearance the bank as main has it, skyLook)
    L.fog = [3.84, 8, 1.6, 6.94];
    L.pal = Object.assign({}, L.pal, { glass: COL.glass });
    if (GK.fix) { const d = qn('ggg', 0.085); for (const k of ['gg', 'ggShade', 'ggCable']) if (L.pal[k]) L.pal[k] = f.mixHex(L.pal[k], '#000000', d); }   // (G: the Golden Gate back to today's international orange under the brighter painted sun)
  }
  // ---- sky and weather ----
  // the night's own colours: a deep blue-violet sky with a lighter band at the horizon (what far land fades into), the sea's ramp laid again in
  // night blues, the bank a dim blue mass, its moonlit rim; the rest is main's night (its land, its lit windows, its lights)
  const NCOL = { haze: '#303d62', zenith: '#0b1436', skyMid: '#202f5a', water: ['#091932', '#0b2344', '#0b415c', '#1d555d'], cloud: ['#34477a', '#263666', '#182655', '#151f43'], rim: '#b9c4ea', glow: '#ffb35e' };
  const WDAY = ['#224b86', '#116999', '#0999a8', '#65d6bf'];   // the sea's ramp by day (G's: the open Pacific, the bay, the water near a shore, the shallows)
  function nightLook(L, f) {
    L.haze = NCOL.haze; L.zenith = NCOL.zenith;   // (main's town glow, its skyGlow and glowK, kept: the sky shader draws it)
    if (!SK.paper) { L.landHex = f.mixHex(L.landHex, '#1d3a3c', 0.6); L.land = f.lin(L.landHex); }
    L.wave = 0.025; L.waterRough = 0.95;
  }
  // after main's sky state (js/map3d.js skyLook) has laid its colours over the look: the painted parts follow it. Every number and colour the
  // shaders read for the state is set here (SS, PC), from the look as it now stands and from the state's amounts, so a change of state leaves nothing behind
  function after(L, S, dark, f) {
    const lin = f.lin, mx = f.mixHex, cl = v => Math.max(0, Math.min(1, v)), m3 = (a, b, t) => a.map((x, j) => x + (b[j] - x) * t), lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    const put = (n, v) => { const i = P_.indexOf(n) * 3; PC[i] = v[0]; PC[i + 1] = v[1]; PC[i + 2] = v[2]; };
    const night = dark ? 1 : 0, dusk = dark && S ? 1 - S.tw : 0, gold = S && !dark ? S.gold : 0, deck = S ? S.cloud : 0, rain = S ? cl(S.rain / 0.7) : 0, fog = S ? Math.max(S.fog, S.wide ? 1 : 0) : 0;
    const plain = (1 - night) * (1 - gold) * (1 - deck) * (1 - 0.8 * fog) * (1 - rain);   // (how much of the plain painted day is left)
    if (plain) L.haze=mx(L.haze,'#a3cbd3',plain*.55);
    if (gold) L.haze=mx(L.haze,'#fbb292',gold*.62);
    SS.x = night; SS.y = deck; SS.z = rain; SS.w = fog;
    L.flood = FLOOD ? night * (1 - 0.6 * dusk) * (1 - 0.1 * rain) : 0;   // (the landmarks' own light: in with the dusk, as the lamps' glow on the ground is)
    if (rain > 0) { L.key = Object.assign({}, L.key, { i: L.key.i * (1 - 0.1 * rain) }); L.hemi = Object.assign({}, L.hemi, { i: L.hemi.i * (1 - 0.08 * rain) }); }   // (rain: the world a little darker than main's rain)
    const hz = lin(L.haze), zn = lin(L.zenith), grey = (c, t) => m3(c, [lum(c), lum(c), lum(c)], t);
    // the sea: the ramp the texture was painted with (js/map3d.js paintWater, from this same look), and the ramp laid again
    put('inD', lin(L.deep)); put('inW', lin(L.water)); put('inS', lin(L.shallow)); const mw = MW || [L.deep, L.water, L.shallow]; put('mD', lin(mw[0])); put('mW', lin(mw[1])); put('mS', lin(mw[2]));
    (dark ? NCOL.water : WDAY).forEach((h, j) => { let w = lin(h);
      if (gold) w = m3(w, hz, 0.12 * gold); if (dusk) w = m3(w, lin(L.water), 0.35 * dusk);
      if (deck) w = m3(grey(w, 0.45 * deck), hz, 0.08 * deck); if (rain) w = grey(w.map(x => x * (1 - 0.12 * rain)), 0.15 * rain); if (fog) w = m3(grey(w, 0.25 * fog), hz, 0.12 * fog);
      put('w' + j, w); });
    put('hz', hz); put('zn', zn); put('sm', m3(m3(hz, zn, 0.45), lin(dark ? NCOL.skyMid : COL.skyMid), dark ? 1 - Math.max(deck, fog, dusk) : plain));
    const ba = (L.bandAz || 0) * Math.PI / 180; put('bc', lin(L.band || '#000000')); put('bd', [Math.sin(ba), -Math.cos(ba), L.bandK || 0]);
    // the far land: day's soft blue-green; otherwise a grey taking the haze's hue (by night darker)
    { const ht = hz.map(x => cl(x / Math.max(lum(hz), 1e-3) * 0.5) * 1.6), ftO = m3([0.8, 0.8, 0.8], ht.map(x => x * 0.8), 0.35).map(x => x * (dark ? 0.75 : 1)), faO = hz.map(x => x * (dark ? 0.3 : 0.22));
      put('ft', m3(ftO, [0.63, 0.84, .978], plain)); put('fa', m3(faO, [0.097, 0.164, 0.19], plain)); }
    // the shade's own colour (vt; by day a blue, with TN off a violet): less under a deck or in fog (the light is all shade there), bluer by night
    put('vt', dark ? [0.85, 0.9, 1.5] : rgbTint(TN ? [0.80, 1.05, 1.46] : [0.93, 0.86, 1.8], Math.sqrt(HK.sat)));
    put('k1', [qn('violet', 0.38) * (1 - 0.7 * deck) * (1 - 0.6 * fog) * (dark ? 0.6 : 1), (1 - deck) * (1 - night) * (1 - 0.8 * fog) * (1 - 0.5 * gold), (1 - deck) * (1 - 0.85 * fog) * (1 - rain) * (dark ? 0.3 : 1)]);
    put('k2', [1 + 0.6 * rain, night * (1 - 0.6 * dusk) * (1 - 0.5 * fog) * (1 - 0.3 * rain) * qn('gglow', 0.6), SK.paper ? qn('gcalm', 0.85) : 0]);
    put('gc', lin(NCOL.glow));
    // the bank's tones (crown, half tone, shade, base): the day's; at golden hour the crown takes the sun's colour, the shade a violet-blue; by
    // night dim blues (at dusk and dawn a little lighter, the band's colour on the sun's side); under a deck greys from the haze; in fog paler
    let c = (dark ? NCOL.cloud : COL.cloud).map(lin);
    if (gold) c = [m3(c[0], lin(mx(L.key.c, '#ffffff', 0.25)), 0.4 * gold), m3(c[1], lin('#f2d9c8'), 0.3 * gold), m3(c[2], lin('#9c98cc'), 0.35 * gold), m3(c[3], lin('#8a86bd'), 0.35 * gold)];
    if (dusk) c = c.map((x, j) => m3(x, hz, (0.6 - j * 0.1) * dusk));
    if (deck) { const g = [mx(L.haze, '#ffffff', 0.25), L.haze, mx(L.haze, '#3c4450', 0.16), mx(L.haze, '#3c4450', 0.26)].map(lin); c = c.map((x, j) => m3(x, g[j], deck * (dark ? 0.5 : 1))); }   // (by night half way: the night's blues and their steps kept under the deck)
    if (fog) c = c.map(x => m3(x, hz, 0.5 * fog));
    c.forEach((x, j) => put('c' + j, x)); put('cr', c[1]);
    put('rim', lin(NCOL.rim)); put('warm', lin(dark ? (L.band && L.band !== '#000000' ? L.band : '#f2a070') : mx(L.key.c, L.band && L.band !== '#000000' ? L.band : L.key.c, 0.5)));
    put('dk0', lin(mx(L.zenith, dark ? '#000000' : '#56606c', 0.22))); put('dk1', lin(mx(L.haze, dark ? '#55607a' : '#ffffff', 0.18)));
    put('k3', [night * (1 - dusk) * (1 - dusk) * (1 - deck) * (1 - fog) * 0.9, Math.max(gold * 0.8, dusk * 0.7) * (1 - deck), night * (1 - 0.6 * dusk) * (1 - deck) * (1 - 0.7 * fog) * 0.75]);
    // the town: more of the violet shade on a tower, its glass a soft tint of the sky, a little haze between its rows
    put('tw', SK.town ? [qn('gtv', 0.76) * (1 - 0.6 * deck) * (1 - 0.7 * night), dark ? 0.1 : qn('gtg', 0.54), qn('gth', 0.21) * (dark ? 0.6 : 1)] : [0, 0, 0]); put('tg', lin(mx(L.zenith, L.haze, dark ? 0.6 : 0.4)));
    put('fsh', dark ? [0.8, 0.82, 0.96] : [0.86, 0.87, 1.0]);
    if (PO) {   // (pf: the camera's distance to what it looks at, read back from the haze's two ends, which js/map3d.js sets as shares of it. sun: the light along a tower's edges, js/map3d/post.js)
      const a0 = L.fog[0], a1 = L.fog[1], b0 = (L.fog[2] || 0.75) - a0, b1 = (L.fog[3] || 3.4) - a1, dt = a0 * b1 - a1 * b0; put('pf', Math.abs(dt) > 0.002 ? [b1 / dt, -b0 / dt, 0] : [0, 1 / a1, 0]);
      PO.sun = { az: L.key.az, el: L.key.el, k: dark ? 0.45 * PO.n * (1 - deck) * (1 - fog) : (1 - 0.35 * gold) * (1 - 0.75 * deck) * (1 - 0.9 * fog), c: dark ? [0.50, 0.66, 1.0] : gold > 0.3 ? [1.0, 0.76, 0.44] : [1.0, 0.95, 0.80] }; }
  }
  const rgbTint = (v, k) => v.map(x => 1 + (x - 1) * k);
  // a place's colour in gouache: its own hue, a little chalk in the lights, never neon
  // (held back further with the palette, and only a breath of the chalk, which flattened the tones)
  function place(c, dark) { if (dark) { const y = c[0] * .3 + c[1] * .59 + c[2] * .11, t = [0.96, 0.97, 1.05]; return [0, 1, 2].map(j => Math.min(255, (y + (c[j] - y) * qn('gns', 0.9)) * t[j])); } const y = c[0] * .3 + c[1] * .59 + c[2] * .11, k = 0.84 * Math.sqrt(HK.sat), a = 0.99, b = 3; return [0, 1, 2].map(j => Math.min(255, (y + (c[j] - y) * k) * a + b)); }

  // ---- the shaders every material of the scene shares (THREE.ShaderChunk), changed once before any is made ----
  // The light of the sun in two flat steps (not a smooth fall); soft cloud shadows in a few large patches away from the camera; the ground's
  // colour in broad washes, the greens layered (a deep cool green, a fresh yellow one); far land paler and bluer in three steps.
  function chunks(THREE) {
    const C = THREE.ShaderChunk; if (C.m3dPaint) return; C.m3dPaint = true; const miss = [];
    // A single tiny tile of values, filtered by the GPU. Tiny marks collapse to their mean at distance.
    const pixels = new Uint8Array(128*128*4);
    let seed = 418;
    for(let i=0;i<pixels.length;i++) pixels[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24;
    const brush = new THREE.DataTexture(pixels,128,128,THREE.RGBAFormat);
    brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
    brush.magFilter = THREE.LinearFilter; brush.minFilter = THREE.LinearMipmapLinearFilter;
    brush.generateMipmaps = true; brush.needsUpdate = true;
    for (const id of ['standard','physical']) THREE.ShaderLib[id].uniforms.m3dBrush = {value:brush};
    window.M3D.paint.brush = brush;   // (for the freeways' ribbons, a basic material: js/map3d.js rdFarMat)
    const sub = (name, from, to) => { if (C[name].indexOf(from) < 0) { miss.push(name); return; } C[name] = C[name].replace(from, to); };
    C.common += `
float m3dH(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float m3dN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(m3dH(i), m3dH(i + vec2(1.0, 0.0)), f.x), mix(m3dH(i + vec2(0.0, 1.0)), m3dH(i + vec2(1.0, 1.0)), f.x), f.y); }
float m3dF(vec2 p) { return m3dN(p) * 0.5 + m3dN(p * 2.03 + 7.1) * 0.3 + m3dN(p * 4.1 + 3.7) * 0.2; }
${PO ? 'vec3 m3dPop(vec3 m, float k, float lo) { float y = dot(m, vec3(0.3, 0.59, 0.11)); return m * (max(1.0 + (y - 1.0) * k, lo) / max(y, 1e-3)); }   // (the pop: a tint, its lightness pushed k times as far from 1 and not under lo, its hue kept)\n' : ''}float m3dBand(float x) { return 0.5 * smoothstep(0.04, 0.16, x) + 0.5 * smoothstep(0.32, 0.46, x); }
uniform vec4 m3dS; uniform vec3 m3dP[${P_.length}];   // (the sky: the state, and its colours and numbers, after())
${PDEF}
float m3dTwn = 0.0;   // (the town: how much a fragment is a tower's, set in js/map3d/real.js's walls, read by the shade and the haze below)
${window.M3D.sqGreen ? 'float m3dLawn = 0.0;   // (1 on a lawn of the city\'s squares, js/map3d/icons-squares.js, set in js/map3d.js builtMat: grass, not leaves)\n' : ''}float m3dSoft(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - (1.0 - x) * (1.0 - x); }
uniform sampler2D m3dBrush;
// how much a town a point is, for the night's light on the ground and the water (NM): San Francisco from its downtown out, Oakland and Berkeley, a little everywhere else
float m3dBr(vec2 p) { vec2 i = floor(p), f = fract(p); return texture2D(m3dBrush, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 128.0).r; }   // (one soft value a unit of p, no texel edges)
float m3dTownK(vec2 p) { vec2 a = (p - vec2(440.0, 845.0)) / vec2(17.0, 20.0), b = (p - vec2(522.0, 806.0)) / vec2(16.0, 30.0); return clamp(0.3 + 0.78 * exp(-dot(a, a)) + 0.6 * exp(-dot(b, b)), 0.0, 1.0); }
// where the streets are bright, 0 to about 1.5: large patches of a town's busy and quiet parts, blocks within them, and close enough to see them the lamps' own pools
float m3dPool(vec2 p, float d) { float a = m3dBr(p / 3.1), b = m3dBr(p / 0.95 + 17.0), c = m3dBr(p / 0.3 + 41.0); return smoothstep(0.22, 0.78, a * 0.55 + b * 0.45) * 1.1 * mix(1.0, 0.45 + 1.1 * smoothstep(0.3, 0.8, c), 1.0 - smoothstep(40.0, 110.0, d)) + 0.12; }
vec3 m3dWorld(vec3 vp) { return cameraPosition + (vec4(vp, 0.0) * viewMatrix).xyz; }${LVV ? `
vec3 m3dDust(vec3 c, float d) { float night = m3dS.x, gold = smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - night), dull = clamp(m3dS.y + m3dS.w, 0.0, 1.0);
  vec3 hz = pow(max(m3d_hz, 0.0), vec3(0.4545)), air = mix(mix(mix(vec3(0.70, 0.58, 0.46), m3d_hz, 0.25), vec3(0.86, 0.55, 0.42), 0.62 * gold), hz, dull); air = mix(air, vec3(0.060, 0.052, 0.090), night * (1.0 - 0.5 * dull));
  float k = max(0.62 * smoothstep(12.0, 230.0, d), dull * smoothstep(20.0, 120.0, d) * 0.92); return mix(c, air, k); }` : ''}
${GK.cloud ? `uniform vec4 m3dG;
float m3dCloud(vec3 vp) { if (m3d_k1.y < 0.001 || cameraPosition.y > 400.0) return 1.0; vec3 wp = m3dWorld(vp); vec2 q = wp.xz + 5.3 * 16.0 - m3dG.x * vec2(0.1, 0.04); float d = length(vp); vec2 tile = q / ${qn('gcsize', 8.5).toFixed(1)}; float n = mix(0.65 * texture2D(m3dBrush,tile/128.0).r + 0.35 * texture2D(m3dBrush,(tile * 2.03 + 7.1)/128.0).r, texture2D(m3dBrush,q/5888.0).r, smoothstep(40.0, 160.0, d)); return 1.0 - ${qn('gcdark', 0.42).toFixed(3)} * m3d_k1.y${SK.paper ? ' * (1.0 - smoothstep(120.0, 400.0, cameraPosition.y))' : ''} * smoothstep(0.5, 0.68, n) * smoothstep(4.0, 26.0, length(vp)); }   // (G: two or three large soft patches in a view, drifting very slowly with the ambient motion; in the far overview they grow, as E's, so they stay few; with the sky's paper, gone from high up, so the paper stays even)` : `float m3dCloud(vec3 vp) { vec3 wp = m3dWorld(vp); return 1.0 - ${qn('cloud', 0.4).toFixed(3)} * smoothstep(0.55, 0.66, m3dF(wp.xz / 46.0 + 5.3)) * smoothstep(22.0, 70.0, length(vp)); }`}
#ifdef PAINT_FOLIAGE
uniform sampler2D uLeafMap;
vec3 m3dWash(vec3 c, vec3 vp) {
  c *= mix(vec3(1.0), vec3(${qn('ntr', 0.42)}, ${qn('ntg', 0.44)}, ${qn('ntb', 0.72)}), m3dG.z);   // (the trees as deep as the ground they stand on, NM)
  if(c.r>c.g || m3dG.y<.5)return c;
  vec3 wp=m3dWorld(vp);
  // Two oblique projections keep the pattern glued to the canopy as the camera turns.
  vec2 q=vec2(wp.x*.74-wp.z*.67, wp.x*.54+wp.z*.58-wp.y*1.07);
  vec2 dab=texture2D(uLeafMap,q*2.4).rg;
  vec2 clump=texture2D(uLeafMap,vec2(q.y+.49*wp.y,wp.z+.62*wp.y)*.91).rg;
  float value=.62*dab.r+.38*clump.r;
  float face=smoothstep(.085,.36,c.g);
  float light=smoothstep(.47,.68,value);
  vec3 tone=mix(vec3(.52,.69,1.07),vec3(1.34,1.22,.93),light);
  float rim=smoothstep(.13,.62,dab.g+.22*clump.g)*face;
  vec3 fleck=vec3(.203,.179,.057)*rim;
  return mix(c,c*tone+fleck,(1.-smoothstep(12.,57.,length(vp)))*(1.-.83*m3dS.x));
}
#else
vec3 m3dWash(vec3 c, vec3 vp) {
  vec3 wp = m3dWorld(vp);
${LVV ? '#ifndef PAINT_TERRAIN\n' : ''}  if (wp.x > 2500.0) { float dk = 1.0 - smoothstep(0.03, 0.09, distance(normalize(c + 0.0001), normalize(${v3(COL.land)}))); c = mix(c, ${v3(hold('#dfc48f', HK.sat))} * (dot(c, vec3(0.3, 0.59, 0.11)) / ${(()=>{const q=rgb(COL.land).map(toLin);return (q[0]*.3+q[1]*.59+q[2]*.11).toFixed(4)})()}) , dk); }   // (Las Vegas: the land's own green there is desert)${LVV ? '\n#endif' : ''}
#if defined(PAINT_TERRAIN) || defined(PAINT_BUILDING)
  // Keep the flecks on foliage off the ground and facades.
  return c;
#else
  float ls = log2(max(length(vp), 2.0)), fl = floor(ls), s0 = exp2(fl) * 0.05;
  vec2 tile=wp.xz/(128.0*s0); float n = mix(texture2D(m3dBrush,tile).g,texture2D(m3dBrush,tile*0.5).g,ls-fl), t = smoothstep(0.36, 0.46, n) * 0.5 + smoothstep(0.54, 0.64, n) * 0.5;
  // A little grass and reflected sky in the sunlit ground between buildings.
  float field=smoothstep(.31,.52,c.r)*(1.-smoothstep(.08,.23,abs(c.r-c.g)))*smoothstep(.052,.17,c.g-c.b);
  c=mix(c,c*mix(vec3(.79,.935,.87),vec3(1.01,1.04,.91),t),field*.76*(1.-m3dS.x));
  float mx = max(c.r, max(c.g, c.b)), gk = clamp((c.g - max(c.r, c.b * 1.3)) / max(mx, 0.001) * 5.0, 0.0, 1.0)${window.M3D.sqGreen ? ' * (1.0 - 0.74 * m3dLawn)' : ''};
  // Cool leaf clusters in the shade, with broken yellow-green edges.
  if (gk > 0.05 && cameraPosition.y < 100.0 && m3dG.y > 0.5) {
    vec2 p = vec2(wp.x*0.78-wp.z*0.63, wp.x*0.63+wp.z*0.78-wp.y*0.65);
    float canopy=1.-smoothstep(.185,.39,c.g);
    vec3 marks = texture2D(m3dBrush,p*vec2(.168,.264)).rgb;
    vec2 big = texture2D(m3dBrush,p*vec2(.026,.048)).rg;
    float height = .48*big.x+.37*marks.y+.15*marks.x;
    float leaf = smoothstep(.50,.58,height)+.5*smoothstep(.63,.70,height);
    float grain = smoothstep(.625,.78,marks.z)*smoothstep(.39,.68,big.x);
    float cluster = smoothstep(.46,.55,.55*marks.g+.45*big.y);
    c = mix(c,c*mix(vec3(.56,.77,1.14),vec3(1.32,1.19,.80),cluster)
             +vec3(.174,.146,.036)*grain*cluster, canopy*gk*(1.-m3dS.x)*(1.-smoothstep(17.,44.,length(vp))));
    float amount=.79*gk*(1.0-smoothstep(28.0,82.0,length(vp)))*(1.0-0.82*m3dS.x);
    c *= mix(vec3(1.),mix(vec3(.72,.92,1.1),vec3(1.21,1.10,.84),leaf)+vec3(.39,.30,.075)*grain,amount);
  }
  return mix(c * (0.966 + 0.068 * t), mix(c * ${tint([0.40, 0.71, 1.13], HK.sat)}, c * ${tint(GK.fix ? [1.13, 1.10, 0.81] : [1.24, 1.12, 0.6], HK.sat)}, t), gk);
#endif
}
#endif
`;
    {   // the shared uniform (SH above), a slope read from the water's noise texture faded out before it would shimmer, the clouds' heaps
      for (const id of ['standard', 'physical']) { THREE.ShaderLib[id].uniforms.m3dG = { value: SH }; if (EBL) THREE.ShaderLib[id].uniforms.m3dE = { value: EBL.on }; }
      for (const id in THREE.ShaderLib) { const u = THREE.ShaderLib[id].uniforms; if (u) { u.m3dS = { value: SS }; u.m3dP = { value: PC }; } }   // (a Float32Array and a plain object: cloned by reference, so after() reaches every material)
      C.common += `${GK.cloud ? '' : '\nuniform vec4 m3dG;'}${EBL ? '\nuniform vec4 m3dE;   // (x: Lake Merritt has its own water, js/map3d/land.js EB.on)' : ''}
vec2 m3dWv(sampler2D t, vec2 p, float s, vec2 v, float px) { return (texture2D(t, p / s + v).rg - 0.5) * (1.0 - smoothstep(0.012, 0.045, px / s)); }   // (gone before its smallest waves, a sixth of a tile, are under 8 pixels)
${CLOUDG('m3dG')}${!SK.heaps ? '\n' + CLOUDB('m3dB') : ''}`;
    }
    if (GK.trees) C.common += `
// G: far off, on green ground facing up, loose clusters of trees as dabs (where the fabric's own trees are not made), at a size that follows the
// distance in steps (cross-faded, as the wash), so a dab is always some pixels across and nothing shimmers
vec3 m3dFar(vec3 c, vec3 vp, vec3 n) {
  float d = length(vp), mx = max(c.r, max(c.g, c.b)), gk = clamp((c.g - max(c.r, c.b * 1.3)) / max(mx, 0.001) * 5.0, 0.0, 1.0) * smoothstep(0.75, 0.95, dot(n, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * smoothstep(14.0, 40.0, d) * (1.0 - smoothstep(150.0, 300.0, d))${window.M3D.sqGreen ? ' * (1.0 - m3dLawn)' : ''};   // (none in the far overview, where the land's own colour reads best)
  if (gk < 0.01) return c; vec3 wp = m3dWorld(vp); float ls = log2(max(d, 2.0)), fl = floor(ls), s0 = exp2(fl) * 0.006;
  float cl = smoothstep(0.42, 0.6, m3dN(wp.xz / 9.0 + 11.0)), t = mix(smoothstep(0.6, 0.72, m3dN(wp.xz / s0 + 4.0)), smoothstep(0.6, 0.72, m3dN(wp.xz / (s0 * 2.0) + 4.0)), ls - fl);
  return mix(c, c * ${tint([0.62, 0.74, 0.7], 1)}, t * cl * gk * ${qn('gfar', 0.75).toFixed(3)}); }`;
    sub('lights_physical_fragment', 'PhysicalMaterial material;', NFAR + '\n#ifndef M3D_WATER\ndiffuseColor.rgb = m3dWash(diffuseColor.rgb, -vViewPosition);' + (GK.trees ? '\n#if !defined(PAINT_TERRAIN) && !defined(PAINT_BUILDING)\ndiffuseColor.rgb = m3dFar(diffuseColor.rgb, -vViewPosition, normal);\n#endif' : '') + '\n#endif\nPhysicalMaterial material;');
    // The low sun's shadows, smooth-edged. three's own edge filter reads 17 single texels of the shadow map on a fixed grid, each a plain yes or
    // no: close in, where one texel covers several pixels of the screen, a long shadow's edge shows the texels as a lattice of diamonds (the map
    // lies turned against the view), in steps. In its place, by the low sun's share (the edge radius above the themes' own 2.5 says how much of it
    // there is: 0 at night and by golden hour or under cloud, where three's filter stays as it was), the mean of a square three steps wide, a
    // step ?m3d-pgshs texels (2; 0 leaves three's filter), read at 16 texels and weighted by where the point lies between them, so the shade
    // changes evenly from one texel to the next. No more readings than before (16 for 17); ?m3d-sun=high leaves the shader untouched.
    const SHS = LOW ? qn('gshs', 2) : 0, CL = window.M3D.close || null;   // (CL: San Francisco close up, js/map3d/close.js: a crisper edge there, its place on the map asked of m3dHome)
    if (CL) C.common += CL.HEAD();
    if (SHS > 0) {
      const tap = (i, j) => `texture2DCompare( shadowMap, m3dB + vec2( ${i}.0, ${j}.0 ) * m3dP, shadowCoord.z )`, row = j => `dot( m3dX, vec4( ${[-1, 0, 1, 2].map(i => tap(i, j)).join(', ')} ) )`;
      sub('shadowmap_pars_fragment', 'vec2 texelSize = vec2( 1.0 ) / shadowMapSize;\n\t\t\tfloat dx0 = - texelSize.x * shadowRadius;', `vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
${CL ? CL.TAP.slice(1) + '\n' : ''}			float m3dK = clamp( ( shadowRadius - 2.5 ) / ${(LOW.r - 2.5).toFixed(3)}, 0.0, 1.0 ), m3dSh = 1.0;${CL ? ` m3dK = max( m3dK, m3dHm ); float m3dStp = mix( ${SHS.toFixed(3)}, ${CL.EDGE.toFixed(3)}, m3dHm );` : ''}
			if ( m3dK > 0.0 ) {
				vec2 m3dP = texelSize * ${CL ? 'm3dStp' : SHS.toFixed(3)}, m3dF = fract( shadowCoord.xy / m3dP - ${CL ? '0.5 / m3dStp' : (0.5 / SHS).toFixed(4)} ), m3dB = shadowCoord.xy - m3dF * m3dP;
				vec4 m3dX = vec4( 1.0 - m3dF.x, 1.0, 1.0, m3dF.x );
				m3dSh = ( ( 1.0 - m3dF.y ) * ${row(-1)} + ${row(0)} + ${row(1)} + m3dF.y * ${row(2)} ) * ( 1.0 / 9.0 );
			}
			if ( m3dK < 1.0 ) {
			float dx0 = - texelSize.x * shadowRadius;`);
      sub('shadowmap_pars_fragment', ') * ( 1.0 / 17.0 );', ') * ( 1.0 / 17.0 );\n\t\t\t}\n\t\t\tshadow = mix( shadow, m3dSh, m3dK );');
    }
    sub('lights_physical_pars_fragment', 'vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = ' + `mix(mix(dotNL, m3dSoft(dotNL), ${HK.lift.toFixed(3)}), m3dBand(dotNL), ${HK.band.toFixed(3)})` + ' * m3dCloud(geometryPosition) * directLight.color;');
    // the shade: where the sun does not reach, part of what the sky's light shows is given to one blue of about the same weight (vt, after()), whatever the ground's own colour
    C.lights_fragment_end += `
{ float m3dDl = dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11)), m3dIl = dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11));
  vec3 m3dIc = vec3(m3dIl);${TN ? `
#ifdef PAINT_BUILDING
  m3dIc = mix(m3dIc, reflectedLight.indirectDiffuse, 0.4 * (1.0 - m3dS.x));   // (TN: a building's shade keeps some of the wall's own colour: a brick stays brick; a white wall has none to keep)
#endif` : ''}
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, m3dIc * m3d_vt, m3d_k1.x * (1.0 + m3dTwn * m3d_tw.x) * (1.0 - clamp(m3dDl / max(m3dIl, 0.0001), 0.0, 1.0))); }`;
    // the bounce: by plain day a wall the sun does not face takes the warm light the sunlit ground and the walls across the street throw back, so a view
    // across or towards the sun is not one flat shade (half on a wall side-on to the sun, all on one turned from it; none on flat ground, under a deck
    // or by night; ?m3d-phbounce=0 without)
    if (HK.bounce > 0) C.lights_fragment_end += `
#if NUM_DIR_LIGHTS > 0
{ vec3 m3dUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, m3dLd = directionalLights[0].direction;
  vec3 m3dNh = geometryNormal - m3dUp * dot(geometryNormal, m3dUp), m3dLh = m3dLd - m3dUp * dot(m3dLd, m3dUp); float m3dWl = dot(m3dNh, m3dNh);
  reflectedLight.indirectDiffuse += ${TN ? 'vec3(0.93, 0.92, 0.76)' : 'vec3(1.0, 0.86, 0.7)'} * BRDF_Lambert(material.diffuseColor) * (${HK.bounce.toFixed(3)} * m3d_k1.y * m3dWl * clamp(0.5 - 0.5 * dot(m3dNh, m3dLh) / max(sqrt(m3dWl) * length(m3dLh), 0.001), 0.0, 1.0)); }
#endif`;
    // the pop, by day: the light tells a tower's faces apart. A wall in the sun a little brighter and warmer; one out of it deeper, and the two shaded walls of a corner two tones, one open to the
    // sky, one closed; the ground's own shadows a step deeper. m3dPop pushes a tint's lightness by PO.k and leaves its hue as it is. At the golden hour the shade is the wall's own colour in a
    // neutral slate light, as dark as it was: the sky's blue on the hour's rose had made it violet. The brightest walls are held under white. No light or pass added
    if (PO) C.lights_fragment_end += `
#if NUM_DIR_LIGHTS > 0 && !defined(M3D_WATER)
{ float pO = (1.0 - m3dS.x) * (1.0 - 0.6 * m3dS.y) * (1.0 - 0.8 * m3dS.w);
  if (pO > 0.001) {
  vec3 pU = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, pL = directionalLights[0].direction, W3p = vec3(0.3, 0.59, 0.11);
  float pSun = smoothstep(0.10, 0.75, dot(reflectedLight.directDiffuse, W3p) / max(dot(reflectedLight.indirectDiffuse, W3p), 1e-4));
#if defined(PAINT_TERRAIN) || defined(PAINT_FOLIAGE)
  reflectedLight.indirectDiffuse *= m3dPop(mix(vec3(1.0), mix(vec3(0.74, 0.81, 0.93), vec3(1.0), pSun), pO), ${Math.min(PO.k, 1.3).toFixed(2)}, 0.5);
#else
  vec3 pN = geometryNormal - pU * dot(geometryNormal, pU), pH = normalize(pL - pU * dot(pL, pU)); float pW = clamp(dot(pN, pN), 0.0, 1.0), pT = dot(cross(pU, pH), pN);
  float pG = smoothstep(0.0, 0.32, m3d_k3.y), pK = mix(${PO.k.toFixed(2)}, min(${PO.k.toFixed(2)}, 1.10), pG), pV = smoothstep(-0.50, 0.55, pT);   // (pT: which way the wall turns from the sun, which side of the corner it is)
  { vec3 al = material.diffuseColor; float iy = dot(reflectedLight.indirectDiffuse, W3p); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, al * (iy / max(dot(al, W3p), 1e-3)) * vec3(0.77, 1.07, 1.36), 0.9 * pG * pO * (1.0 - pSun)); }
  vec3 pSh = mix(mix(vec3(0.42, 0.52, 0.72), vec3(0.50, 0.60, 0.70), pG), mix(vec3(1.66, 1.58, 1.42), vec3(1.52, 1.48, 1.42), pG), pV);
  vec3 pI = mix(mix(vec3(0.76, 0.82, 0.93), vec3(1.0), pSun), mix(pSh, vec3(0.86, 0.84, 0.84), pSun), pW), pD = mix(vec3(1.04), mix(vec3(0.92, 0.85, 0.76), vec3(1.16, 1.12, 1.03), smoothstep(-0.5, 0.6, pT)), pW);
  reflectedLight.indirectDiffuse *= m3dPop(mix(vec3(1.0), pI, pO), pK, 0.38); vec3 pF = m3dPop(mix(vec3(1.0), pD, pO), ${PO.k.toFixed(2)}, 0.5); reflectedLight.directDiffuse *= mix(pF, min(pF, vec3(1.0)), smoothstep(0.42, 0.85, dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, W3p)));   // (a wall already near white is not lit further, or its windows go)
  float pY = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, W3p); float pCl = mix(1.0, (0.80 + 0.20 * (1.0 - exp((0.80 - pY) / 0.20))) / max(pY, 1e-3), step(0.80, pY) * pO); reflectedLight.directDiffuse *= pCl; reflectedLight.indirectDiffuse *= pCl;   // (held under white, so a white wall keeps its shading)
#ifdef PAINT_BUILDING
  vec3 pE = mix(mix(vec3(0.44, 0.54, 0.74), vec3(1.12, 1.10, 1.06), pV), mix(vec3(0.94), vec3(1.06, 1.05, 1.03), smoothstep(-0.5, 0.6, pT)), pSun); pE = mix(pE, vec3(dot(pE, W3p)), 0.85 * pG);
  totalEmissiveRadiance *= m3dPop(mix(vec3(1.0), pE, pO * pW), ${PO.k.toFixed(2)}, 0.34);
#endif
#endif
  } }
#endif`;
    if (CL) C.lights_fragment_end += CL.SHADE;
    // A second, shorter depth interval separates headlands at low angles.
    // The existing fog still determines the horizon. Preserve water and the overview.
    // the pop's depth: the skyline in layers. What stands nearer than the middle of the view is crisper; behind it each row of towers goes a step paler towards the hour's haze, most at its foot, as
    // mist lies in the streets, so a near tower's dark top stands against the pale foot of the next. Measured in the camera's own distance to what it looks at, so it holds at every zoom; gone from
    // high up. The contrast is of light alone, its colour kept; and no building's blue is let past PO.cap (shaded glass went electric). A few sums a pixel in the haze's own lines
    const POPB = PO && `
#if !defined(M3D_WATER)
		{ float pr = vFogDepth / max(fogNear * m3d_pf.x + fogFar * m3d_pf.y, 0.01), pk = 1.0 - smoothstep(60.0, 200.0, cameraPosition.y), pn = (1.0 - smoothstep(0.72, 1.20, pr)) * (1.0 - m3dS.w), pb = 0.62 * smoothstep(0.80, 1.65, pr) * (1.0 - 0.9 * smoothstep(1.6, 2.8, pr));
			vec3 pc = clamp(gl_FragColor.rgb, 0.0, 1.0); float py = dot(pc, vec3(0.3, 0.59, 0.11)), pz = mix(py * py * (3.0 - 2.0 * py), py, smoothstep(0.58, 0.84, py)); vec3 ps = ${PO.k > 1 ? 'mix(vec3(pz), pc * (pz / max(py, 1e-3)), 0.96)' : 'mix(vec3(pz), pc * (pz / max(py, 1e-3)), 1.10)'}; pc = mix(pc, clamp(ps, 0.0, 1.0), ${(0.42 * PO.k).toFixed(3)} * (1.0 - 0.6 * m3dS.x) * pn * pk);
#ifdef PAINT_BUILDING
			{ float mx = max(pc.r, max(pc.g, pc.b)), sa = (mx - min(pc.r, min(pc.g, pc.b))) / max(mx, 1e-3), hb = smoothstep(0.02, 0.16, pc.b - max(pc.r, pc.g * 0.92)); if (sa > ${PO.cap.toFixed(2)}) pc = mix(pc, mix(vec3(dot(pc, vec3(0.3, 0.59, 0.11))), pc, ${PO.cap.toFixed(2)} / sa), hb * (1.0 - m3dS.x)); }
#endif
${!AU ? `			float pf = 0.5;
#ifdef STANDARD
			pf = exp(-max(m3dWorld(-vViewPosition).y, 0.0) / 0.9);
#endif
			vec3 pm = mix(mix(fogColor, vec3(0.62, 0.80, 0.93), 0.45 * m3d_k1.y * (1.0 - smoothstep(0.0, 0.32, m3d_k3.y))), vec3(0.20, 0.20, 0.38), m3dS.x);
			pc = mix(pc, mix(vec3(dot(pc, vec3(0.3, 0.59, 0.11))), pc, 0.75), 0.6 * pb * pk * (1.0 - m3dS.x));
			gl_FragColor.rgb = mix(pc, pm, clamp(pb * pk * ${Math.sqrt(PO.k).toFixed(3)} * (0.10 + 0.62 * pf) * (1.0 - 0.35 * m3dS.x), 0.0, 0.85)); }` : !AC ? `			gl_FragColor.rgb = pc; }` : `			float lw = 0.0;
${AF ? `			{ float y0 = dot(pc, vec3(0.3, 0.59, 0.11)), fb = clamp(pb * pk * ${(1.265 * Math.sqrt(PO.k)).toFixed(3)}, 0.0, 1.0); vec3 cl = pc * mix(vec3(0.95, 1.0, 1.05), vec3(0.97, 1.0, 1.04), m3dS.x); cl *= y0 / max(dot(cl, vec3(0.3, 0.59, 0.11)), 1e-3); pc = mix(pc, cl, fb${MIX ? ' * ' + FV.cool.toFixed(2) : ''}); lw = fb * smoothstep(0.25, 0.85, y0); }   // (never lighter than it was)
` : ''}#ifdef PAINT_BUILDING
			{ float fv = m3dTwn * smoothstep(${FV.from.toFixed(1)}, ${FV.to.toFixed(1)}, fogNear * m3d_pf.x + fogFar * m3d_pf.y) * smoothstep(${FV.out0.toFixed(1)}, ${FV.out1.toFixed(1)}, dot(cameraPosition.xz - vec2(447.0, 835.0), vec2(0.77, -0.64))) * (1.0 - smoothstep(${FV.x0.toFixed(1)}, ${FV.x1.toFixed(1)}, m3dWorld(-vViewPosition).x)) * pk * m3d_k1.y * (1.0 - smoothstep(0.05, 0.40, m3d_k3.y)), y1 = dot(pc, vec3(0.3, 0.59, 0.11)), mx = max(pc.r, max(pc.g, pc.b)), sa = (mx - min(pc.r, min(pc.g, pc.b))) / max(mx, 1e-3);
				pc = clamp(vec3(y1) + (pc - y1) * (1.0 + ${FV.sat.toFixed(2)} * fv * (1.0 - 0.9 * smoothstep(1.05, 1.9, pr)) * (1.0 - smoothstep(0.35, 0.80, sa))), 0.0, 1.0);${AF ? ' lw = max(lw, fv * smoothstep(0.30, 0.80, y1));' : ''} }
#endif
${AF ? `#if defined(PAINT_BUILDING) && !defined(PAINT_PORT)
			lw *= 1.0 - smoothstep(${FV.own.toFixed(1)}, ${FV.air1.toFixed(1)}, vFogDepth) * smoothstep(0.95, 1.73, 7.0 * vFogDepth / fogFar) * (1.0 - m3dS.x) * (1.0 - 0.83 * m3dS.w);   // (what the far air has, below, is not darkened too)
#endif
` : ''}			pc *= 1.0 - ${FV.low.toFixed(2)} * lw;   // (lw: the two reasons for a lower light, the greater of them and not both, so never more than FV.low in all)
			gl_FragColor.rgb = pc; }`}
#endif
`;
    const distanceTint = `
#ifndef M3D_WATER
    float air = smoothstep(.95, 1.73, 7.0*vFogDepth/fogFar)
      * (1.-smoothstep(.10,.48,fs)) * (1.-smoothstep(310.,820.,fogFar))
      * (1.-m3dS.x) * (1.-.83*m3dS.w);
    ${PO && AF ? `#if defined(PAINT_BUILDING) && !defined(PAINT_PORT)
      // (fa: the far air, FV above; not a bridge, a crane or a landmark, white against the water)
      float fa = smoothstep(${FV.air0.toFixed(1)}, ${FV.air1.toFixed(1)}, vFogDepth), yf = dot(gl_FragColor.rgb, vec3(.3, .59, .11));
      gl_FragColor.rgb = clamp(gl_FragColor.rgb + (max(${FV.lo.toFixed(3)} - yf, 0.0) * ${FV.dark.toFixed(3)} * (1.0 - 0.4 * smoothstep(0.0, 0.5, m3d_k3.y)) - max(yf - ${FV.hi.toFixed(3)}, 0.0) * ${FV.light.toFixed(3)} * fa) * fa * air, 0.0, 1.0); air *= mix(.43, mix(${FV.air.toFixed(3)}, ${FV.gold.toFixed(3)}, smoothstep(0.0, 0.5, m3d_k3.y)), fa);
    #elif !defined(PAINT_TERRAIN) && !defined(PAINT_FOLIAGE)` : '#if !defined(PAINT_TERRAIN) && !defined(PAINT_FOLIAGE)'}
      air *= .43;
    #endif
    vec3 airTint = mix(vec3(.49,.73,.87), ${PO ? 'vec3(.90,.72,.62)' : 'vec3(.86,.66,.76)'}, m3d_k3.y);${PO ? '   // (the pop: the golden hour\'s far air a warm sand, not a rose, which turned the far glass lilac)' : ''}${PO && AF ? `
    #if defined(PAINT_BUILDING) && !defined(PAINT_PORT)
      airTint = mix(airTint, fogColor, ${FV.pale.toFixed(3)} * fa);
    #endif` : ''}
${MIX && PO && AF ? `    #if defined(PAINT_BUILDING) && !defined(PAINT_PORT)
      // (mix: the far air draws a house's light and dark together and leaves it most of its colour, FV.keep)
      gl_FragColor.rgb = clamp(gl_FragColor.rgb + (gl_FragColor.rgb - dot(gl_FragColor.rgb, vec3(.3, .59, .11))) * ${FV.keep.toFixed(2)} * fa * air * .47 / max(1.0 - air * .47, .1), 0.0, 1.0);
    #endif
` : ''}    gl_FragColor.rgb = mix(gl_FragColor.rgb, airTint, air * .47);
#endif
`;
    sub('fog_fragment', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `{ float f = fogFactor${GK.water ? ' * \n#ifdef M3D_WATER\n' + qn('gwfog', 1.02).toFixed(3) + '\n#else\n1.0\n#endif\n' : ''}, fs = mix(f, (smoothstep(0.08, 0.16, f) + smoothstep(0.36, 0.46, f) + smoothstep(0.66, 0.78, f)) / 3.0, ${qn('step', 0.12).toFixed(3)});
		${HK.grade > 0 ? `{ vec3 m3dGc = clamp(gl_FragColor.rgb, 0.0, 1.0), m3dGs = m3dGc * m3dGc * (3.0 - 2.0 * m3dGc); m3dGs = mix(vec3(dot(m3dGs, vec3(0.3, 0.59, 0.11))), m3dGs, 1.06); gl_FragColor.rgb = mix(gl_FragColor.rgb, m3dGs, ${HK.grade.toFixed(3)} * m3d_k1.y * (1.0 - smoothstep(60.0, 200.0, cameraPosition.y))); }   // (the grade: by plain day, close in, what is near is given a little more contrast, its lights lighter and its shade deeper, before the haze is laid over it, so the near stands off the far; none from high up, where the places' colours lead; ?m3d-phgrade=0 without)
		` : ''}${LVV ? 'vec3 lv0 = gl_FragColor.rgb;\n' : ''}${PO ? POPB : ''}		vec3 c0 = gl_FragColor.rgb, far = mix(vec3(dot(c0, vec3(0.3, 0.59, 0.11))), c0, 0.12) * m3d_ft + m3d_fa;   // (the far land a soft blue-green, its places' colours left behind; the sky: the state's, after())
		gl_FragColor.rgb = mix(mix(c0, far, smoothstep(0.0, 0.42, fs)), fogColor, smoothstep(0.4, 1.0, fs));
		// Ease the distant shore into the same light as the low sky.
    #ifdef STANDARD
    if (m3d_k3.x>.001 && fs>.03) {
      float slope=dot(-vViewPosition,viewMatrix[1].xyz)/max(1.,vFogDepth);
      float onSky=smoothstep(-.088,.015,slope);
      vec3 haze=mix(vec3(.098,.158,.276),vec3(.40,.393,.548),onSky);
      haze=mix(haze,vec3(.200,.212,.402),m3dG.w*(1.-onSky)*smoothstep(12.,30.,cameraPosition.y)*smoothstep(-.62,-.12,slope));   // (from higher up, where the picture ends just under the horizon, the glow over it reaches down into the view, NM)
      gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,m3d_k3.x*smoothstep(.03,.96,fs));
    }
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, m3dTwn * m3d_tw.z * (1.-.55*m3dS.x) * smoothstep(fogNear * 0.08, fogNear * 0.6, vFogDepth));${distanceTint}${LVV ? `
#if defined(PAINT_TERRAIN) || defined(PAINT_FOLIAGE) || defined(M3D_DUST)
    if (m3d_dst.x > 0.5) {
#ifdef M3D_LVROAD
#ifdef M3D_FWROAD
    if (fwK > 0 && fwK < 7) lv0 = mix(lv0, vec3(dot(lv0, vec3(0.3, 0.59, 0.11))) * mix(vec3(1.0, 0.95, 0.87), vec3(1.10, 0.89, 1.32), m3dS.x), smoothstep(-0.10, -0.03, lv0.b - lv0.r));   // (the freeways of js/map3d/roads.js: their roadway and concrete, not their cars and signs; by night too, in the valley's own dusk and not the Bay's blue)
#else
    lv0 = mix(lv0, vec3(dot(lv0, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.95, 0.87), smoothstep(-0.10, -0.03, lv0.b - lv0.r) * (1.0 - m3dS.x));   // (the freeway's deck: asphalt, not slate blue; its paint stays)
#endif
#endif
    gl_FragColor.rgb = m3dDust(lv0, vFogDepth);
#ifdef M3D_LVSHEET
    { float dl = clamp(m3dS.y + m3dS.w, 0.0, 1.0), R = length((uPkCam * vec4(-vViewPosition, 1.0)).xz - vec2(4894.0, 2106.0)); vec3 sk = mix(mix(vec3(0.88, 0.79, 0.66), vec3(1.0, 0.50, 0.19), smoothstep(0.0, 0.65, m3d_k3.y)), vec3(0.24, 0.135, 0.125), m3dS.x);
${LVH ? `      if (m3d_dst.y >= 0.0) { float night = m3dS.x, gold = smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - night); gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(max(mix(${LVDUST}, m3d_hz, dl), 0.0), vec3(0.4545)), mix(0.90, 0.96, dl));   // (between the rings of js/map3d/lvhorizon.js: the same dust as at their feet)
${LVBACK} } else
` : ''}      gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(max(mix(sk, m3d_hz, dl), 0.0), vec3(0.4545)), smoothstep(270.0, 330.0, R)); }   // (behind the mountains: the sky's own foot, LVSKY, so no plain shows over a ridge)
#endif
#ifdef M3D_LVFLOOR
${LVH ? `    if (m3d_dst.y < 0.0)
${LVFOOT}
    else { float night = m3dS.x, gold = smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - night), dl = clamp(m3dS.y + m3dS.w, 0.0, 1.0), R = length((uPkCam * vec4(-vViewPosition, 1.0)).xz - vec2(4894.0, 2128.0)), pull = m3d_dst.y;
      R /= max(1.0 - pull * R, 0.1); float D = vFogDepth / max(1.0 - pull * vFogDepth, 0.1), k = smoothstep(60.0, 205.0, R) * smoothstep(45.0, 205.0, D); vec3 ds = pow(max(mix(${LVDUST}, m3d_hz, dl), 0.0), vec3(0.4545)); gl_FragColor.rgb = mix(gl_FragColor.rgb, ds, k * mix(0.90, 0.96, dl));   // (the floor runs out into the dust at the mountains' feet, evenly, as far off as they stand)
${LVBACK} }` : LVFOOT}
#endif
    }   // (the ground and the freeways of Las Vegas: the desert's haze)
#elif defined(STANDARD) && !defined(M3D_WATER)
    if (m3d_dst.x > 0.5) { float lk = exp(-max(m3dWorld(-vViewPosition).y - 0.07, 0.0) / 0.40) * smoothstep(9.0, 34.0, vFogDepth); vec3 lw = vec3(0.3, 0.59, 0.11), ld = m3dDust(mix(max(lv0, 0.0), mix(vec3(0.72, 0.62, 0.50), vec3(0.80, 0.52, 0.40), smoothstep(0.0, 0.32, m3d_k3.y)) * mix(1.0, 0.0, m3dS.x) + vec3(0.075, 0.060, 0.085) * m3dS.x, 0.30 + 0.25 * smoothstep(20.0, 60.0, vFogDepth)), vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, ld * clamp(dot(gl_FragColor.rgb, lw) / max(dot(ld, lw), 0.02), 1.0, 1.6), 0.85 * lk); }   // (the low buildings some way off, and the feet of the towers: the valley's warm dust, not the bay's blue air, so they sit in the desert, and no darker than that air left them; the towers stand clear of it)
#endif
` : ''}   // (the town: a little more of the haze between the near and the far rows of towers, so the skyline reads in layers)\n }`);   // (G: the sea's haze a little further off than the land's: the far sea a hazy blue up to the horizon, not a pale band)
    if (FR) {   // (the night, and the day from afar: js/map3d/far.js)
      const GLO = FRN && window.M3D.glow || null, LPF = 'lights_physical_fragment', M = 'PhysicalMaterial material;', NB = '#if defined(PAINT_TERRAIN) || defined(M3D_WIN)\n';
      for (const id in THREE.ShaderLib) { const u = THREE.ShaderLib[id].uniforms; if (u) { u.m3dCl = { value: FR.texture(THREE) }; u.m3dFv = { value: FR.F }; u.m3dFw = { value: FR.W }; u.m3dFp = { value: FR.R }; if (FRN) u.m3dSu = { value: SS }; if (GLO) u.m3dGlu = { value: GLO.U }; } }
      C.common += FR.COMMON + (GLO ? GLO.COMMON : ''); if (GLO) C.dithering_fragment = GLO.MARK + C.dithering_fragment; C.project_vertex += '\n#if defined(M3D_WIN) && !defined(m3dPl)\nm3dPl = fpl.rgb;\n#endif\n';
      if (FRN) {   // the paint of the ground and the buildings is worked out as the day's (m3dS.x, here a copy of the shared m3dSu, stands at 0 while it is) and the night is all in the light: a brick wall is a brick wall in the moon
        sub('common', 'uniform vec4 m3dS;', 'uniform vec4 m3dSu; vec4 m3dS;');
        C.uv_vertex = 'm3dS = m3dSu;\n#ifdef M3D_WIN\nm3dS.x *= 1.0 - m3dFv.w;\n#endif\n' + C.uv_vertex;
        C.clipping_planes_fragment = 'm3dS = m3dSu;\n' + NB + 'm3dS.x *= 1.0 - m3dFv.w;\n#endif\n' + C.clipping_planes_fragment;
        C.alphamap_fragment = NB + 'm3dS = m3dSu; totalEmissiveRadiance *= mix(vec3(1.0), ' + FR.GLASS + ', m3dFv.w);\n#endif\n' + C.alphamap_fragment;
        sub(LPF, NFAR, NFAR + FR.NIGHTF);
      }
      if (FR.D) { C.fog_fragment += FR.HAZE; sub(LPF, M, FR.DAYF + M); }
    }
    if (miss.length) throw new Error('3D map, the painted look: no place for it in ' + miss.join(', '));
  }


  const LVSKY = `    float clearK = (1.0-m3dS.y)*(1.0-0.85*m3dS.w), night = m3dS.x, dusk = smoothstep(0.0,0.65,m3d_k3.y) * (1.0-night), bearing = atan(d.x, -d.z)*57.29578 + 41.826, at = bearing + 30.0 + uT * 0.012, ev = (el + .55) / mix(.50,1.,gFit);   // (ev: the height in the picture's own measure, as the bank's)
    vec3 day = mix(vec3(.88,.79,.66),vec3(.47,.69,.84),smoothstep(-.2,2.6,ev)); day = mix(day,vec3(.075,.34,.75),smoothstep(1.7,4.9,ev)); day = mix(day,vec3(.018,.12,.43),smoothstep(4.4,9.0,ev));
    vec3 eve = mix(vec3(1.,.50,.19),vec3(.93,.36,.25),smoothstep(.2,3.2,ev)); eve = mix(eve,vec3(.42,.21,.40),smoothstep(2.6,5.6,ev)); eve = mix(eve,vec3(.085,.11,.33),smoothstep(4.8,9.5,ev));
    vec3 nt = mix(vec3(.24,.135,.125),vec3(.075,.070,.165),smoothstep(-.6,2.6,el)); nt = mix(nt,vec3(.012,.022,.095),smoothstep(1.8,7.0,el)); nt = mix(nt,vec3(.003,.008,.052),smoothstep(6.0,12.0,el));   // (by night the city's own glow, low and warm)
    c = mix(c,mix(mix(day,eve,dusk),nt,night),clearK*(0.95-night*.25));
    vec3 lit = mix(mix(vec3(1.,.985,.94),vec3(1.,.72,.40),dusk),vec3(.115,.125,.235),night), body = mix(mix(vec3(.80,.86,.94),vec3(.93,.40,.27),dusk),vec3(.050,.058,.150),night), foot = mix(mix(vec3(.55,.66,.84),vec3(.50,.24,.35),dusk),vec3(.022,.030,.100),night);
    vec2 orb = vec2(bearing-mix(1.83,95.72,night),el-mix(3.53,3.14,night)); float rad = length(orb), r = mix(.60,.427,night), disk = 1.-smoothstep(r-px,r+px,rad), cut = smoothstep(.398-px,.398+px,length(orb-vec2(.175,.144)));
    c += mix(vec3(.83,.32,.07),vec3(.15,.252,.53),night)*exp(-rad*1.26)*clearK*(night+dusk); c = mix(c,vec3(1.,.93,.73),disk*clearK*(dusk+night*cut));
    float h1 = clamp((ev - 1.2) / 9.5, 0.0, 1.0), wx = fract((at + 17.0) / 90.0), wv = 0.10 + 0.86 * h1, wisp = mix(texture2D(uBank,vec2(wx, wv)).b, texture2D(uBank,vec2(wx + 0.47, wv)).b, smoothstep(0.36,0.47,abs(wx - 0.5))) * smoothstep(1.2,3.0,ev) * (1.0 - smoothstep(8.5,11.0,ev));
    c = mix(c,mix(body,lit,0.7),wisp*clearK*(0.74-0.36*night));
    // the small clouds: the bank's own loose ones, from over its heaps (whose tops are left out by their bearings)
    float u = mod(at * 0.83333 + 6.0, 60.0), v = 4.6 + (ev - 3.0) * 0.86, clear = smoothstep(1.0,2.0,abs(u-27.6)-3.2) * smoothstep(1.0,2.0,abs(u-52.0)-3.0) * step(4.55,v) * step(v,7.6);
    vec3 puff = texture2D(uBank,vec2(u / 60.0, v * .1)).rgb; float l = puff.g / max(.01,puff.r), a = puff.r * clear * clearK; vec3 pc = mix(foot,body,smoothstep(.24,.46,l)); pc = mix(pc,lit,smoothstep(.46,.66,l)); pc += vec3(.6,.27,.08)*exp(-rad*.5)*dusk;
    c = mix(c,mix(pc,c,0.12),a);
`;
  // The cloud bank packs coverage, lighting and wisps into a single repeating texture.
  function skyR(THREE) {
    const bank = new THREE.TextureLoader().load('js/map3d/bank.png');
    bank.wrapS = THREE.RepeatWrapping; bank.generateMipmaps = false; bank.minFilter = THREE.LinearFilter;   // (no smaller copies: the bearing it is read at jumps a whole turn due south, and a smaller copy picked from that jump drew a thin line up the sky there; it is drawn at about its own size)
    const U = { uBank: {value:bank}, uFlat: { value: 0 }, uF: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 },
      uBand: { value: new THREE.Color(0, 0, 0) }, uBandK: { value: 0 }, uBandDir: { value: new THREE.Vector2(-1, 0) }, uDither: { value: 0 }, uSpan: { value: 1 }, uSoft: { value: 0 }, m3dS: { value: SS }, m3dP: { value: PC }, m3dG: { value: SH } }; if (LVH) U.uDrop = { value: 0 }; if (FRN) { U.m3dFv = { value: FR.F }; U.m3dFw = { value: FR.W }; }
    const mat = new THREE.ShaderMaterial({ uniforms: U, depthTest: true, depthWrite: false, fog: false,
      vertexShader: 'uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; varying vec3 vDir;\nvoid main(){ vDir = uF + uR * position.x + uU * position.y; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `uniform sampler2D uBank; uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uGlow; uniform vec3 uSun; uniform vec3 uR; uniform vec3 uF; uniform vec3 uU; uniform float uT; uniform float uFlat; uniform vec3 uBand; uniform float uBandK; uniform vec2 uBandDir; uniform float uDither; uniform float uSpan; uniform float uSoft; varying vec3 vDir;
${LVH ? 'uniform float uDrop;\n' : ''}uniform vec4 m3dS; uniform vec4 m3dG; uniform vec3 m3dP[${P_.length}];
${PDEF}${FRN ? '\nuniform vec4 m3dFv; uniform vec4 m3dFw;' + FR.DOME : ''}
float E0 = -0.2;   // the clouds' base, degrees over the horizon (set in main: further under it in a steep view, as G's)
float h11(float n) { return fract(sin(n * 127.1 + 31.7) * 43758.5453); }
vec2 h22(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float n1(float x, float per) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h11(mod(i, per)), h11(mod(i + 1.0, per)), f); }
float n2(vec2 x, float per) { vec2 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); float a = h22(vec2(mod(i.x, per), i.y)).x, b = h22(vec2(mod(i.x + 1.0, per), i.y)).x, c = h22(vec2(mod(i.x, per), i.y + 1.0)).x, d = h22(vec2(mod(i.x + 1.0, per), i.y + 1.0)).x; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float gFit=1.0;
float gull(vec2 p,float size,float angle,float px) {
  p/=size;
  float a=abs(p.x);
  float y=a*(.74-.58*a)+angle*p.x;
  float edge=abs(p.y-y)-(.085-.076*a);
  return (1.-smoothstep(-px/size,px/size,edge))*(1.-smoothstep(.74,1.,a));
}
void main(){ vec3 d = normalize(vDir);${LVH ? ' if (uDrop > 0.0) d = normalize(d + vec3(0.0, uDrop, 0.0));' : ''} float e = max(d.y, 0.0);
  { vec3 tp = normalize(uF + uU); float et = asin(clamp(tp.y, -1.0, 1.0)) * 57.29578${LVH ? ' + uDrop * 57.29578' : ''}; E0 = mix(${qn('base', -1.6).toFixed(3)}, -0.2, smoothstep(0.35, 0.75, clamp((et - 0.4) / 6.0, 0.0, 1.0))); gFit = clamp((et - E0 - 0.6) / 6.0, 0.25, 1.0); }   // (how high the top of the screen looks; the bank fits under it)
  float hz = mix(0.45, 1.0, gFit);
  vec3 c = mix(uHorizon, m3d_sm, smoothstep(0.0, 0.058 * hz, e)); c = mix(c, uZenith, smoothstep(0.015 * hz, 0.133 * uSpan, e));
  float s = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), 0.0);   // (main's glow: by day on the sun's side a few degrees up, by night the towns' all round from the horizon)
  c += uGlow * mix(pow(s, 4.0) * e * 20.0 * exp(1.0 - e * 20.0), (0.6 + 0.4 * s) * exp(-e * 9.0), uFlat) * mix(1.0, smoothstep(0.0, 0.05, e), uSoft);${FRN ? FR.SKY : ''}
  float sb = max(dot(normalize(d.xz + 1e-5), uBandDir), 0.0), hb = smoothstep(0.0, 0.045, e) * exp(-max(e - 0.045, 0.0) * 13.0);   // (main's twilight band)
  c = mix(c, uBand, clamp(pow(sb, 1.2) * hb * uBandK, 0.0, 1.0));
  float el = asin(clamp(d.y, -1.0, 1.0)) * 57.29578, px = max(length(vec2(dFdx(el), dFdy(el))), 0.0001), A = mod(atan(d.x, -d.z) * 57.29578 + 180.0 + uT * 0.015, 360.0);
  c += vec3(0.027,0.010,0.005) * m3d_k3.x * smoothstep(0.0,1.3,el) * (1.0-smoothstep(1.3,4.0,el));
  if (m3d_k3.x > 0.001 && el > 2.5 && m3dG.y > 0.5) {   // the stars: one at most in a cell of the sky, a few in a view, still; fewer low down
    float As = atan(d.x, -d.z) * 57.29578; vec2 q = vec2(As * cos(el / 57.29578), el) / 0.94, ic = floor(q), hs = h22(ic + 13.0); if (hs.x > 0.72) { vec2 sp = (ic + 0.2 + 0.6 * h22(ic + 51.0)) * 0.94; float r = length((vec2(As * cos(el / 57.29578), el) - sp)) / (px * (1.0 + 1.2 * hs.y));
      c += m3d_rim * m3d_k3.x * 6.8 * (0.35 + 0.65 * hs.y) * (1.0 - smoothstep(0.5, 1.6, r)) * smoothstep(2.0, 9.0, el); } }
  if (m3dS.y > 0.001) {   // the deck: soft uneven patches in three tones, lighter and darker, thinning into the haze at the horizon; below the governor's best level one even tone
    float dn = m3dG.y > 0.5 ? n2(vec2(A / 9.0, el / 3.2) + vec2(uT * 0.002, 0.0), 40.0) * 0.6 + n2(vec2(A / 3.6, el / 1.4) + 7.0, 100.0) * 0.4 : 0.5, t1 = smoothstep(0.4, 0.46, dn), t2 = smoothstep(0.6, 0.66, dn);
    vec3 dc = mix(mix(m3d_dk0, mix(m3d_dk0, m3d_dk1, 0.55), t1), m3d_dk1, t2);
    c = mix(c, mix(uHorizon, dc, smoothstep(E0, E0 + 4.0 * hz, el)), m3dS.y * smoothstep(E0 - 0.5, E0 + 0.4, el)); }
${LVV ? `  if (m3d_dst.x > 0.5) {   // the desert's sky: a hard deep blue over a warm dusty horizon, long high wisps and a few small high clouds, from the same painted bank; none of the bay's heaps
${LVSKY}  }
  else ` : '  '}if (el > -0.8 && el < 10.0) {
    float clearK = (1.0-m3dS.y)*(1.0-0.85*m3dS.w), night=m3dS.x;
    float dusk = smoothstep(0.0,0.65,m3d_k3.y) * (1.0-night);
    float bearing = atan(d.x, -d.z)*57.29578 + 41.826;
    float h = (el + 0.55) / mix(0.50,1.0,gFit);
    float at = bearing + 30.0 + uT * 0.023;
    // One baked relief. Low banks, high cirrus and closer cumulus move at different rates.
    vec3 front = texture2D(uBank,vec2(at/60.0,h*.1)).rgb;
    vec3 back = texture2D(uBank,vec2((at-12.0-uT*.011)/40.0,h*0.245)).rgb;
    vec3 silk = texture2D(uBank,vec2((at+uT*.019)/45.0,h*.1)).rgb;
    float low = smoothstep(-0.1,3.35,el), high=smoothstep(2.6,8.4,el);
    vec3 daylight = mix(vec3(.62,.888,1.),vec3(.068,.367,.758),low);
    daylight = mix(daylight,vec3(.022,.11,.39),high);
    vec3 twilight = mix(vec3(1.,.42,.155),vec3(.90,.33,.245),smoothstep(.3,4.4,el));
    twilight = mix(twilight,vec3(.10,.136,.36),smoothstep(2.,8.8,el));
    vec3 film = mix(mix(daylight,twilight,dusk),mix(vec3(.055,.107,.235),vec3(.003,.009,.064),smoothstep(0.,7.8,el)),night);
    c=mix(c,film,clearK*(0.93-night*.37));
    vec3 sunlit=mix(mix(vec3(1.,.988,.893),vec3(1.,.68,.32),dusk),vec3(.093,.153,.305),night);
    vec3 halfTone=mix(mix(vec3(.762,.872,.995),vec3(.94,.363,.20),dusk),vec3(.036,.065,.171),night);
    vec3 shade=mix(mix(vec3(.406,.582,.826),vec3(.49,.234,.32),dusk),vec3(.016,.032,.104),night);
    vec3 core=mix(mix(vec3(.215,.329,.582),vec3(.212,.133,.28),dusk),vec3(.007,.013,.055),night);
    c=mix(c,sunlit,silk.b*clearK*0.30);
    float b=back.g/max(0.01,back.r);
    c=mix(c,mix(shade,sunlit,smoothstep(.22,.74,b)),back.r*.47*clearK*smoothstep(0.,.7,el));
    // A crescent at night and a warm sun at golden hour. Fixed in world space.
    vec2 orb = vec2(bearing-mix(1.83,95.72,night),el-mix(3.53,3.14,night));
    float rad = length(orb), r=mix(.60,.427,night);
    float disk = 1.-smoothstep(r-px,r+px,rad);
    float cut = smoothstep(.398-px,.398+px,length(orb-vec2(.175,.144)));
    c += mix(vec3(.83,.32,.07),vec3(.15,.252,.53),night)*exp(-rad*1.26)*clearK*(night+dusk);
    c = mix(c,vec3(1.,.93,.73),disk*clearK*(dusk+night*cut));
    float l=front.g/max(.01,front.r);
    float sunward=exp(-rad*.55);
    vec3 cloud=mix(core,shade,smoothstep(.08,.26,l));
    cloud=mix(cloud,halfTone,smoothstep(.29,.49,l));
    cloud=mix(cloud,sunlit,smoothstep(.48,.665,l));
    cloud+=vec3(.78,.36,.10)*sunward*dusk*smoothstep(.23,.66,l);
    cloud+=vec3(.12,.20,.31)*sunward*night*smoothstep(.49,.78,l);
    cloud=mix(cloud,vec3(.54,.73,1.),.23*night*smoothstep(.72,.92,l));
    cloud=mix(cloud,c,0.62*(1.0-smoothstep(.1,2.55,el)));
    c=mix(c,cloud,front.r*clearK*smoothstep(-.15,.53,el));
    if(abs(bearing)<5. && el>2.5 && el<7.5 && night<.1){
      vec2 p=vec2(bearing-.27+.70*sin(uT*.064),el-4.46-.22*sin(uT*.12));
      float birds=gull(p,.39,.14,px)+gull(p+vec2(.91,.26),.25,-.18,px)+gull(p-vec2(.56,.44),.18,-.11,px);
      c=mix(c,vec3(.026,.068,.13),clearK*.88*min(1.,birds));
    }
  }
  // Tint the space between the cloud base and the distant ridges.
  float haze = (1.-m3dS.x)*(1.-m3dS.y)*(1.-m3dS.w);
  vec3 air = mix(uHorizon,vec3(.94,.86,.67),haze*.093*(1.-smoothstep(-.35,.7,el))*smoothstep(-1.7,-.35,el));${LVV ? ' if (m3d_dst.x > 0.5) air = mix(c, uHorizon, clamp(m3dS.y + m3dS.w, 0.0, 1.0));' : ''}
  ${SFG ? `// (the same air as the sea's far end, down to where the clouds' own begins: the sky's warm tint and its film ran on under the horizon and stopped at the end of the sea in a hard level line)
  ${LVV ? 'if (m3d_dst.x > 0.5) c = mix(air,c,smoothstep(-.65,.82,el)); else   // (Las Vegas has no sea: its sky keeps the foot its plain is painted to)\n  ' : ''}{ air = mix(uHorizon, air, max(m3dS.x, smoothstep(-.12, .5, el)));
  c = mix(air,c,smoothstep(mix(-.12,-.65,m3dS.x),mix(1.05,.82,m3dS.x),el)); }` : 'c = mix(air,c,smoothstep(-.65,.82,el));'}
  // Layer the far shoreline under a reflected band of city light.
  float late=m3d_k3.x;
  float veil=(1.-smoothstep(-.3,2.6,el))*smoothstep(-6.,-1.8,el);
  vec3 horizon=vec3(.103,.099,.205);
  c=mix(c,horizon,veil*late*.76);
  c+=vec3(.053,.052,.113)*late*smoothstep(-.45,.18,el)*(1.-smoothstep(.18,1.78,el));
  c*=1.-.22*late*smoothstep(2.3,7.4,el);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += uDither * (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}` });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; mesh.renderOrder = 990; mesh.matrixAutoUpdate = false;
    return { mesh, U, set(c, W, H) { const a = W / 2 / c.g, b = H / 2 / c.g; U.uF.value.set(c.fx, c.fy, c.fz); U.uR.value.set(c.rx * a, 0, c.rz * a); U.uU.value.set(c.ux * b, c.uy * b, c.uz * b); } };
  }

  // ---- the shaders' own lines (js/map3d/fabric.js, real.js, parks.js, air.js take them in where the look is live) ----
  // (the sky, by night: the walls' and the roofs' palettes taken to a dusk blue-violet, as multipliers, so each keeps its own tone)
  const NWALL = tint([qn('gnw0', 0.3), qn('gnw1', 0.32), qn('gnw2', 0.44)], 1), NROOF = tint([0.34, 0.32, 0.42], 1);
  // a house: a wall and a roof of its own from two small palettes, by the house's own number (ft), a breath of its place's colour in both
  const HOUSE = `{ float pa = fract(ft * 43.1), pc = fract(ft * 17.3), pb = clamp(m3dN(aPos.xz * 1.1) * 1.3 - 0.15 + (fract(ft * 71.9) - 0.5) * 0.4, 0.0, 0.999);   // (a roof's colour runs in the street: neighbours alike, not a patchwork)
  vec3 pw = ${pickOf(COL.walls, 'pa')};
  vec3 pf = ${pickOf(COL.roofs, 'pb')};
  pw = mix(pw, pw * ${NWALL}, m3dS.x); pf = mix(pf, pf * ${NROOF}, m3dS.x);   // (the sky, by night: the cream walls and the roofs a dusk blue-violet, the place's own colour more in them)
  pw = mix(pw, mix(vec3(.40,.61,.65),vec3(.88,.58,.46),pc), .43 * (1.-m3dS.x));
  wall = mix(pw, fpl.rgb, mix(0.1, 0.55, m3dS.x)) * (0.95 + 0.1 * pc)${GK.fix ? ' * ' + tint([0.9, 0.86, 0.85], 1) : ''}; roofc = mix(pf, fpl.rgb, mix(0.08, 0.5, m3dS.x)) * (0.92 + 0.16 * pc); }`;
  // a real building: as a house while it is low; a tower keeps the look's pale walls
  const REAL = `{ float pa = fract(ft * 43.1), pb = fract(ft * 71.9), pc = fract(ft * 17.3);
  vec3 pw = ${pickOf(COL.walls, 'pa')};
  vec3 pf = ${pickOf(COL.roofs, 'pb')};
  pw = mix(pw, pw * ${NWALL}, m3dS.x); pf = mix(pf, pf * ${NROOF}, m3dS.x);   // (the sky, by night: as a house's)
  fc = mix(mix(top ? pf : pw${GK.fix ? ' * (top ? vec3(1.0) : ' + tint([0.9, 0.86, 0.85], 1) + ')' : ''}, fpl.rgb, mix(0.09, 0.5, m3dS.x)) * (0.94 + 0.12 * pc), fc, top ? smoothstep(0.0, 0.5, tall) : smoothstep(0.0, 0.45, tall));
  if (!top) fc *= (1.0 + (fract(ft * 5.77) - 0.5) * ${(0.6 * HK.wall).toFixed(3)} * smoothstep(0.0, 0.45, tall)) * mix(1.0, ${HK.tower.toFixed(3)}, smoothstep(0.0, 0.45, tall));   // (a tower keeps today's wall, its tone a little apart from its neighbours')
${SK.town ? `  if (!top) { vec3 tc = mix(${v3('#eee0c6')}, ${v3('#e2dccf')}, fract(ft * 3.91)) * (0.9 + 0.2 * fract(ft * 5.77)); tc = mix(tc, tc * ${NWALL}, m3dS.x);   // (the town: a tower's wall a warm cream, a stone's grey for some, the light then laying the sun and the violet shade on it; by night a dusk tone, its windows the main event; glass keeps most of its own)
    fc = mix(fc, mix(tc, fc, st > 2.5 ? 0.6 : 0.25), smoothstep(0.0, 0.45, tall) * (1.0 - 0.5 * m3dS.x)); }
` : ''} }`;
  // ---- glass and shading: a building's richness from tone and light, not from drawn lines ----
  // Three dials, read once: ?m3d-refl= the sky in the glass; ?m3d-grid= how strongly mullions and floor lines are drawn (1 full lines, 0 none); ?m3d-form= the walls' own shading.
  // At refl 0, grid 1, form 0 none of the three is drawn. No texture, pass or draw call of its own: the brush tile the land's washes use gives the clouds
  const dial = (k, d) => { const q = new RegExp('[?&]m3d-' + k + '=([\\d.]+)').exec(location.search); return q ? Math.max(0, Math.min(1, +q[1])) : d; };
  const GD = { refl: dial('refl', 0.7), grid: dial('grid', 0.5), form: dial('form', 0.7) };
  // The kinds of glass (?m3d-glass=0: one glass for every tower, as it was). A glass wall's type is picked where the building is made (js/map3d/real.js glassOf by its age, js/map3d/heroes.js MAT by
  // name for a tower known by its own) and comes to the shader as a number, 1 for the first of these; 0: the glass as it was. c: its colour, as shares of the look's pale (as the named buildings'
  // materials are), sent with the wall's own colour; m: how much of the sky it shows; t: how far what it shows takes its own colour; p: its frame, 0 an even grid, 1 upright fins, 2 bands of wall
  // between the rows of windows, 3 flush, next to none; f: the frame's tone, 0 near black to 1 white
  const GTY = /[?&]m3d-glass=0(?:&|$)|[?&]m3d-look=[0c](?:&|$)/.test(location.search) ? null : [
    { name: 'sky', c: [0.045, 0.42, 0.76], m: 0.85, t: 0.74, p: 0, f: 0.8 },        // clear sky blue, a fine pale grid (from 2000)
    { name: 'deep', c: [0.012, 0.15, 0.42], m: 1, t: 0.72, p: 3, f: 0.1 },        // a deep blue mirror, flush (the 1980s)
    { name: 'teal', c: [0.03, 0.29, 0.28], m: 0.7, t: 0.8, p: 0, f: 0.55 },       // green to teal
    { name: 'silver', c: [0.33, 0.48, 0.56], m: 1, t: 0.6, p: 3, f: 0.4 },          // a silver-grey mirror, flush
    { name: 'bronze', c: [0.165, 0.066, 0.024], m: 0.75, t: 0.94, p: 1, f: 0.12 },   // bronze, dark fins (the 1970s)
    { name: 'black', c: [0.012, 0.015, 0.022], m: 0.5, t: 0.8, p: 0, f: 0.2 },    // near-black steel and glass (the 1960s and 70s)
    { name: 'pale', c: [0.36, 0.52, 0.58], m: 0.75, t: 0.55, p: 0, f: 1 },          // pale, low in iron (from 2010)
    { name: 'band', c: [0.03, 0.25, 0.4], m: 0.65, t: 0.82, p: 2, f: 0.9 },      // blue-green between pale bands
    { name: 'fin', c: [0.04, 0.29, 0.56], m: 0.7, t: 0.8, p: 1, f: 1 },           // blue behind white fins
    { name: 'gold', c: [0.53, 0.27, 0.045], m: 0.9, t: 0.85, p: 3, f: 0.3 }];     // a gold mirror (the Strip)
  // The pop's glass: the same wall and the same call, shown crisper. The sky's ramp with more between its light and its deep; a bank of cloud with an edge; the roofs across the street cut out against
  // it in two rows; a pair of slanting lights across the face, laid on the wall so they stay put as the camera moves; the sun on the side that looks at it; and each side of a tower its own half
  // of the sky. The kind of glass leads (GTY): its colour takes m3dTk of what it shows, so a bronze or a near-black tower reflects a dark, warm or grey sky and a silver one a bright one.
  // At the golden hour the side towards the sun has one band of gold across it, at a height of its own, over a dusk steel in the glass's own colour; the side turned away is that steel, darker
  // and cooler. Blue meets gold there through grey, not rose, so no glass comes out lilac. Below the governor's best level (m3dG.y): one row of roofs, no small billows, no slanting lights
  const GLASSP = !PO ? '' : `vec4 m3dGlass(vec3 N, vec3 V, vec3 L, vec2 p, float top, float id, float fz, vec3 own) {
  float nv = clamp(dot(N, V), 0.0, 1.0), yf = clamp(p.y / max(top, 0.01), 0.0, 1.0), night = m3dS.x, day = 1.0 - night, dull = m3dFlat(), open = 1.0 - dull;
  vec3 R = reflect(-V, N), W3 = vec3(0.3, 0.59, 0.11); vec2 rh = normalize(R.xz + 1e-5), lh = normalize(L.xz + 1e-5), nh = normalize(N.xz + 1e-5);
  float s = dot(nh, lh), t = nh.x * lh.y - nh.y * lh.x, gk = smoothstep(0.0, 0.32, m3d_k3.y) * day, e = clamp(0.06 + 0.86 * yf + 0.22 * R.y, 0.0, 1.0), oy = dot(own, W3);
  // the sky: pale low, clear in the middle, deep at the top
  vec3 sk = mix(m3d_hz * 0.86, m3d_sm, smoothstep(0.06, 0.44, e)); sk = mix(sk, m3d_zn * 0.92, 0.92 * smoothstep(0.42, 0.98, e));
  float sb = max(dot(rh, m3d_bd.xy), 0.0); sk = mix(sk, m3d_bc, clamp(pow(sb, 1.2) * (1.0 - 0.75 * e) * m3d_bd.z, 0.0, 1.0));
  // the golden hour: gs the share of gold, most on the side that looks at the sun
  float sw = smoothstep(-0.20, 0.55, s), gz = (e - 0.36 - 0.26 * id) / 0.26, gs = gk * open * sw * exp(-gz * gz);
  vec3 gd = mix(vec3(1.0, 0.64, 0.27), vec3(0.98, 0.55, 0.24), smoothstep(-1.2, 0.4, gz));
  sk = mix(sk, mix(mix(vec3(0.27, 0.28, 0.29), vec3(0.10, 0.13, 0.17), smoothstep(0.05, 0.85, e)), mix(vec3(0.62, 0.48, 0.34), vec3(0.32, 0.32, 0.33), smoothstep(0.10, 0.90, e)), sw), 0.96 * gk);
  vec3 ow = mix(vec3(oy), own, 1.05) / 0.40; float tk = min(0.95, ${GTY ? 'm3dTk' : '0.72'} * mix(0.86, 1.11, smoothstep(0.02, 0.20, oy)));   // (a near-black glass keeps a little more of the sky, or it is a hole)
  sk = mix(sk, ow * dot(sk, W3) * mix(1.0, 1.55, gk), tk);
  sk = mix(sk, gd * clamp(0.42 + 1.9 * oy, 0.45, 1.05), 0.82 * gs);
  // the bank of cloud, in round billows of two sizes, its own height on each building
  bool fine = m3dG.y > 0.5; float cx = p.x / 0.23 + id * 23.0; vec3 a = fract(vec3(cx, cx + 0.5, p.x / 0.105 + id * 41.0)) * 2.0 - 1.0; a = sqrt(1.0 - a * a); vec2 ar = vec2(m3dH(vec2(floor(cx), 2.7)), m3dH(vec2(floor(cx + 0.5), 6.1)));
  float bn = m3dV(vec2(p.x * 1.1 + id * 23.0, 3.0)), iy = 0.86 / max(top, 0.5), bl = 0.46 + 0.30 * id + 0.55 * min(iy, 0.6) * (bn - 0.5), bt = bl + iy * (0.115 * max(a.x * (0.35 + 0.65 * ar.x), a.y * (0.35 + 0.65 * ar.y)) + (fine ? 0.032 * a.z : 0.0)), fe = 0.006 + 1.2 * fz * iy;
  float cl = (1.0 - smoothstep(bt - fe, bt + fe, e)) * smoothstep(bl - 0.26 * min(1.0, 1.4 * iy), bl + 0.03, e);
  vec3 cc = mix(m3d_c1 * 0.92, m3d_c0, smoothstep(bl - 0.06, bt - 0.02, e)); cc = mix(cc, mix(vec3(0.36, 0.34, 0.33), vec3(0.88, 0.62, 0.38), sw), 0.9 * gk); cc = mix(cc, ow * dot(cc, W3), 0.52 * tk);
  ${AC ? 'float pg = smoothstep(0.24, 0.44, oy) * day * open * (1.0 - gk); cl *= mix(1.0, smoothstep(bl - 0.10, bl + 0.01, e), pg); cc = mix(cc, min(cc, sk * 1.36 + 0.03), pg);\n  ' : ''}sk = mix(sk, cc * min(1.0, 0.45 + 2.4 * oy), 0.62 * cl * mix(1.0, 0.25, night) * (0.2 + 0.8 * open) * (1.0 - 0.4 * gk));
  // (a flat sky: deep glass with one bright band across it, the clear strip between the roofs and the deck)
  float dz = (e - 0.36 - 0.28 * id) / 0.17; sk = mix(sk, mix(vec3(0.085, 0.16, 0.25), vec3(0.16, 0.25, 0.35), smoothstep(0.3, 1.0, e)) + vec3(0.36, 0.44, 0.48) * exp(-dz * dz) + vec3(0.05, 0.06, 0.07) * m3dS.w, 0.9 * dull * day);
  sk = mix(sk, ow * dot(sk, W3), tk * dull * day);
  // the city across the street: a row of roofs cut out in one tone, a second row paler behind it
  float bx = p.x / 0.31 + id * 9.0, h0 = m3dH(vec2(floor(bx), 4.7)), hm = min(top, 2.8), ed = 0.004 + fz, hb = hm * mix(0.10, 0.40, h0);
  if (fine) { float hc = hm * mix(0.26, 0.56, m3dH(vec2(floor(p.x / 0.44 + id * 5.0), 8.3))); sk *= mix(vec3(1.0), mix(vec3(0.46, 0.56, 0.68), vec3(0.58, 0.57, 0.58), gk), 0.75 * (1.0 - smoothstep(hc - ed, hc + ed, p.y))); }
  sk *= mix(vec3(1.0), mix(vec3(0.37, 0.46, 0.57), vec3(0.47, 0.46, 0.48), gk), 0.85 * (1.0 - smoothstep(hb - ed, hb + ed, p.y)));
  sk *= mix(vec3(1.0), mix(vec3(0.30, 0.38, 0.48), vec3(1.06), smoothstep(-0.04, 0.42, yf)), day * (0.55 + 0.45 * open));
  // each side its own half of the sky
  sk *= m3dPop(mix(vec3(1.0), mix(mix(mix(vec3(0.50, 0.62, 0.82), vec3(0.60, 0.61, 0.64), gk), vec3(0.94, 0.98, 1.02), smoothstep(-0.6, 0.6, t)), vec3(1.12, 1.10, 1.05), smoothstep(0.05, 0.8, s)), day * (0.35 + 0.65 * open)), ${PO.k.toFixed(2)}, 0.3);
  sk *= 1.0 - 0.22 * m3dS.y * day;
  if (fine) { float q = (p.x + 0.55 * p.y + id * 3.0) / 1.7, qf = fract(q), qe = 0.004 + fz, bar = smoothstep(0.30 - qe, 0.30 + qe, qf) * (1.0 - smoothstep(0.46 - qe, 0.46 + qe, qf)) + smoothstep(0.50 - qe, 0.50 + qe, qf) * (1.0 - smoothstep(0.535 - qe, 0.535 + qe, qf));
    sk += mix(vec3(0.62, 0.82, 0.95), vec3(0.95, 0.72, 0.46), gk) * bar * day * open * smoothstep(0.16, 0.6, yf) * mix(0.075, 0.17, sw) * min(1.0, 0.3 + 3.0 * oy) * (1.0 - smoothstep(0.02, 0.08, fz)); }
  sk += mix(m3d_hz, vec3(0.85, 0.66, 0.46), gk) * 0.30 * pow(1.0 - nv, 3.0) * day * open * min(1.0, 0.4 + 2.0 * oy)${AC ? ' * (1.0 - 0.8 * pg)' : ''};
  // the sun in it: a tall soft streak; then the whole held by its brightest part, so a bright gold stays gold
  float g = pow(max(dot(rh, lh), 0.0), 14.0) * exp(-6.0 * (yf - 0.70) * (yf - 0.70)) * m3d_k1.z * day;
  sk = sk + mix(vec3(1.0, 0.92, 0.74), vec3(1.0, 0.62, 0.28), m3d_k3.y) * g * 0.26; sk *= min(1.0, (${AC ? 'mix(0.62, 0.42 + 0.17 * cl, pg)' : '0.62'} + 0.14 * g) / max(sk.r, max(sk.g, sk.b)));${AC ? '\n  sk = mix(sk, dot(sk, W3) * vec3(0.64, 0.69, 0.75), smoothstep(0.24, 0.44, oy) * gk * open * (1.0 - smoothstep(0.35, 0.60, nv)));   // (a pale tower at the golden hour: a side of it seen nearly edge on shows the slate of the sides next to it, not the gold, or its outline had a peach line of a pixel or two)' : ''}
  return vec4(sk, min(0.96, M3DRF * 1.22 * (0.86 + 0.35 * pow(1.0 - nv, 2.0))) * mix(1.0, 0.45, night) * (1.0 - 0.15 * dull + 0.1 * gk)); }
`;
  const GLASS = `${GTY ? `
float m3dTk = 0.72, m3dGh = 0.80;   // (how far what a glass wall shows takes the glass's own colour, and how much of that the golden hour takes back)
vec4 m3dGty(float t) { return ${GTY.map((g, i) => (i < GTY.length - 1 ? `t < ${i + 1}.5 ? ` : '') + `vec4(${[g.m, g.t, g.p, g.f].map(v => v.toFixed(2)).join(',')})`).join(' : ')}; }   // (x: the mirror, y: its tint, z: the frame's kind, w: its tone)` : ''}
const float M3DRF = ${GD.refl.toFixed(3)}, M3DGD = ${GD.grid.toFixed(3)}, M3DFM = ${GD.form.toFixed(3)};
// how flat the sky is (a deck of cloud, or fog): with nothing to reflect a wall leans on its own lines again, so they are drawn stronger (m3dGk: the lines' dial as the weather leaves it)
float m3dFlat() { return clamp(m3dS.y + m3dS.w, 0.0, 1.0); }
float m3dGk() { return mix(M3DGD, 1.0, 0.7 * m3dFlat() * step(0.001, M3DGD)); }
// how strongly a wall's lines are drawn, w: a cell's share of a pixel: gone while a cell is still some pixels wide, so from afar a wall is tone alone
float m3dLw(vec2 w) { return M3DGD > 0.99 ? 1.0 : m3dGk() * (1.0 - smoothstep(0.10, 0.36, max(w.x, w.y))); }
float m3dV(vec2 p) { vec2 i = floor(p), f = fract(p); return texture2D(m3dBrush, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 128.0).r; }
vec3 m3dToW(vec3 v) { return (vec4(v, 0.0) * viewMatrix).xyz; }
// What a glass wall shows: xyz the colour, w how much of it. N, V, L: the wall's normal, towards the camera, towards the sun (world); p: the place on the wall (along, up,
// in map units: the clouds and the city are laid on the wall, so they stay put as the camera pans); top: the wall's height; id: the building's own number;
// fz: map units to a pixel; own: the glass's own colour. The reflection is a light on that colour more than a colour of its own, so a teal tower stays teal and a navy one navy.
// The map looks down on its towers, so a true mirror would show streets: the direction is raised with the height up the wall. From the ground: the city across the way,
// dark; the pale horizon; one bank of cloud, its billowed top at a height of the building's own, melting away downward; the blue over it. Large shapes only, none of them a pane's.
// The sky's colours are the sea's (WATER_R below), set by after() for the hour and the weather.
${PO ? GLASSP : `vec4 m3dGlass(vec3 N, vec3 V, vec3 L, vec2 p, float top, float id, float fz, vec3 own) {
  float nv = clamp(dot(N, V), 0.0, 1.0), yf = clamp(p.y / max(top, 0.01), 0.0, 1.0), night = m3dS.x, day = 1.0 - night, dull = m3dFlat(), open = 1.0 - dull;
  vec3 R = reflect(-V, N), W3 = vec3(0.3, 0.59, 0.11); vec2 rh = normalize(R.xz + 1e-5), lh = normalize(L.xz + 1e-5);
  float e = clamp(0.10 + 0.84 * yf + 0.25 * R.y, 0.0, 1.0);
  vec3 sk = mix(m3d_hz * 1.10, m3d_sm, smoothstep(0.05, 0.50, e)); sk = mix(sk, m3d_zn, 0.85 * smoothstep(0.40, 1.0, e));
  float sb = max(dot(rh, m3d_bd.xy), 0.0); sk = mix(sk, m3d_bc, clamp(pow(sb, 1.2) * (1.0 - 0.75 * e) * m3d_bd.z, 0.0, 1.0));
  float gk = smoothstep(0.0, 0.32, m3d_k3.y) * day; vec3 dusk = mix(vec3(1.0, 0.50, 0.17), vec3(0.88, 0.31, 0.36), smoothstep(0.12, 0.58, e)); dusk = mix(dusk, vec3(0.34, 0.24, 0.58), smoothstep(0.55, 1.05, e));
  sk = mix(sk, dusk * (0.78 + 0.35 * sb), 0.9 * gk);   // (at the golden hour a ramp of its own, orange to rose to violet, as the painted sky's: the blue eased to orange would pass through grey)
  vec2 a = fract(vec2(p.x * 2.3 + id * 23.0, p.x * 5.1 + id * 41.0)) * 2.0 - 1.0; a = sqrt(1.0 - a * a);
  float bn = m3dV(vec2(p.x * 0.9 + id * 23.0, 3.0)), pk = clamp(top / 1.8, 0.2, 1.0), bl = 0.38 + 0.26 * id + 0.34 * pk * (bn - 0.5), bt = bl + pk * ((0.03 + 0.08 * m3dV(vec2(p.x * 1.4 + id * 7.0, 9.0))) * a.x + 0.04 * a.y * (1.0 - smoothstep(0.008, 0.03, fz)));   // (bl: where the bank hangs; bt: its top, in round billows of two sizes)
  float cl = (1.0 - smoothstep(bt - 0.03, bt + 0.035, e)) * smoothstep(bl - 0.34, bl + 0.02, e);
  sk = mix(sk, mix(m3d_c1, m3d_c0, smoothstep(bl - 0.20, bl + 0.06, e)) * mix(vec3(1.0), vec3(1.0, 0.76, 0.58), gk), cl * mix(0.46, 0.26, smoothstep(0.004, 0.012, fz)) * mix(1.0, 0.3, night) * (0.25 + 0.75 * open));
  // (a flat sky: deep glass with one bright band across it, the clear strip between the roofs and the deck, at a height of the building's own; in fog the whole paler)
  float dz = (e - 0.36 - 0.28 * id) / 0.17; sk = mix(sk, mix(vec3(0.085, 0.16, 0.25), vec3(0.16, 0.25, 0.35), smoothstep(0.3, 1.0, e)) + vec3(0.36, 0.44, 0.48) * exp(-dz * dz) + vec3(0.05, 0.06, 0.07) * m3dS.w, 0.9 * dull * day);
  float bx = p.x / 0.36, bi = floor(bx), h0 = m3dH(vec2(bi, 4.7)), h1 = m3dH(vec2(bi + 1.0, 4.7)), hb = min(top, 2.6) * mix(0.10, 0.42, mix(h0, h1, smoothstep(0.90, 1.0, bx - bi)));
  sk *= mix(vec3(1.0), mix(vec3(0.22, 0.30, 0.40), vec3(0.36, 0.44, 0.52), h0), 0.85 * (1.0 - smoothstep(hb - 0.05, hb + 0.06, p.y)));
  sk *= mix(vec3(1.0), mix(mix(vec3(0.07, 0.15, 0.24), vec3(0.30, 0.19, 0.24), gk), vec3(1.05), smoothstep(-0.05, 0.85, yf)), day * (0.55 + 0.45 * open));   // (deep at the street, clear at the top: the weight of the tower)
  float s = dot(normalize(N.xz + 1e-5), lh); sk *= mix(vec3(1.0), mix(vec3(0.72, 0.82, 0.94), vec3(1.12), smoothstep(-0.2, 0.9, s)), day * (0.35 + 0.65 * open));   // (the side turned from the sun shows the deeper half of the sky)
  sk = mix(sk, mix(vec3(dot(own, W3)), own, 0.90) * dot(sk, W3) / 0.42, ${GTY ? 'm3dTk' : '0.72'} * (1.0 - ${GTY ? 'm3dGh' : '0.80'} * gk)); sk *= 1.0 - 0.22 * m3dS.y * day;${GTY ? '\n  if (m3dGh < 0.75) sk *= mix(1.0, clamp(0.35 + 2.2 * dot(own, W3), 0.4, 1.15), 0.8 * gk);   // (at the golden hour the kinds keep apart by how dark they are, more than by their hue: blue and orange would meet in grey)' : ''}
  float g = pow(max(dot(rh, lh), 0.0), 18.0) * exp(-7.0 * (yf - 0.66) * (yf - 0.66)) * m3d_k1.z * day;
  sk = min(sk + mix(vec3(1.0, 0.92, 0.74), vec3(1.0, 0.58, 0.24), m3d_k3.y) * g * 0.55, vec3(0.80));   // (the sun, a soft streak up the wall; held under what the last stage's glow takes for a light, js/map3d/post.js)
  return vec4(sk, M3DRF * (0.80 + 0.45 * pow(1.0 - nv, 2.0)) * mix(1.0, 0.45, night) * (1.0 - 0.15 * dull + 0.3 * gk)); }
`}// The volume of a wall: its two sunlit sides told apart, the shade a cool blue, the light warm; darker towards the street, lighter towards the top, darkest where it meets the ground
vec3 m3dForm(vec3 c, vec3 N, vec3 L, float y, float yf) {
  float k = M3DFM * (1.0 - m3dS.x), s = dot(normalize(N.xz + 1e-5), normalize(L.xz + 1e-5)), open = 1.0 - m3dFlat();
  vec3 side = mix(vec3(0.74, 0.86, 1.12), mix(vec3(0.76, 0.78, 0.92), vec3(1.20, 1.11, 0.97), smoothstep(0.45, 0.86, s)), smoothstep(-0.1, 0.35, s));
  side = mix(vec3(1.0), side, 0.35 + 0.65 * open);${PO ? ' side = mix(side, vec3(dot(side, vec3(0.3, 0.59, 0.11))) * vec3(0.98, 1.0, 1.02), 0.85 * smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - smoothstep(0.1, 0.6, s)));   // (the pop: at the golden hour the shade is a slate, not a blue)\n ' : ''} float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, max(mix(vec3(l), c, 1.14), 0.0), k);
  return c * mix(vec3(1.0), side * mix(0.66, 1.14, smoothstep(0.0, 0.95, yf)) * (1.0 - 0.30 * exp(-max(y, 0.0) / 0.07)), k); }
`;
  // the sun's direction in the world, for the two above (in a standard material's own fragment)
  const SUNW = `
#if NUM_DIR_LIGHTS > 0
vec3 m3dSl = m3dToW(directionalLights[0].direction);
#else
vec3 m3dSl = vec3(0.1, 0.7, 0.7);
#endif
`;
  // a glass wall of a type (GTY): its panes in its own colour, its frame, then the sky in it as much as the type is a mirror. A cell too small to draw goes over to its plain average (m3dBox), so from
  // afar a fin or a band is still in the wall's tone
  const TYPED = `
      vec4 ty = m3dGty(m3dTy); vec3 own0 = diffuseColor.rgb; float wall = smoothstep(.1,.35,hh);
      float hb = hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .105 : .088, top = hh-.012, rows = m3dRw > .5 ? m3dRw : max(1.,floor((top-.012-hb)/.058+.5)), rh = (top-.012-hb)/rows;
      vec2 gc = vec2(vWin.x/.05*(ty.z < .5 ? 2. : ty.z < 1.5 ? 3. : ty.z < 2.5 ? 1. : 2.),(y-hb)/rh), ga = fwidth(gc), gf = fract(gc);
      float body = smoothstep(hb-.002,hb+.002,y)*(1.-smoothstep(top-.002,top+.002,y)), near = 1.-smoothstep(.25,.7,max(ga.x,ga.y)), pr = fract(sin(dot(floor(gc),vec2(41.3,17.9)))*24634.63);
      float fr = ty.z < .5 ? (1.-m3dBox(gf.x,.07,.93,ga.x)*m3dBox(gf.y,.12,1.,ga.y))*mix(.16,.8,near) : ty.z < 1.5 ? 1.-m3dBox(gf.x,.27,1.,ga.x) : ty.z < 2.5 ? 1.-m3dBox(gf.y,.36,1.,ga.y) : (1.-m3dBox(gf.x,.04,.96,ga.x)*m3dBox(gf.y,.05,.95,ga.y))*near*.5;
      fr = mix(1.,fr,body);
      vec3 pane = own0*mix(.62,1.12,smoothstep(0.,.95,yf))*(1.+near*body*.16*(pr-.5)), bar = mix(own0*.4+.008,mix(own0,vec3(.80,.78,.72),.72),ty.w);
      vec3 face = mix(pane,bar,fr);
      ${GD.form > 0 ? 'face = m3dForm(face,m3dNw,m3dSl,y,yf);' : ''}
      face *= 1.-.3*m3dBox(y,top-.012,top,fwidth(y))*(1.-smoothstep(.02,.05,fwidth(y)));
      diffuseColor.rgb = mix(own0,face,day);
      ${GD.refl > 0 ? `m3dTk = ty.y; m3dGh = .7; vec4 gm = m3dGlass(m3dNw,normalize(m3dToW(vViewPosition)),m3dSl,vec2(vWin.x+m3dNw.x*7.3+m3dNw.z*3.1,y),hh,fract(seed*31.7),fy,own0);
      gm.a = min(.92,gm.a*1.25*ty.x)*day*wall*(1.-.8*fr); diffuseColor.rgb *= 1.-gm.a; totalEmissiveRadiance = totalEmissiveRadiance*(1.-.5*gm.a)+gm.rgb*gm.a*.9;` : ''}`;
  // Cool reflections on glass, warm masonry. Stay in the existing material pass.
  const TOWN = `{
    float rise = smoothstep(.28,1.48,hh);
    float day = (1.-m3dS.x) * (1.-.55*m3dS.w);
    float seed = fract(m3dFt*15.37);
    float yf = clamp(y/max(.01,hh),0.,1.);
    m3dTwn = rise;
    if (m3dKd < .5) {
${DT ? `      // five roofs, by building: terracotta, warm tar, slate blue, sage, sand (not over a roof given its real tone: m3dRt, from js/map3d/real.js)
      float rk = floor(seed*5.);
      vec3 stone = rk < 1. ? vec3(.46,.165,.09) : rk < 2. ? vec3(.21,.15,.13) : rk < 3. ? vec3(.13,.20,.27) : rk < 4. ? vec3(.20,.27,.17) : vec3(.52,.36,.22);
      if (m3dRt < .5) diffuseColor.rgb = mix(diffuseColor.rgb,stone,day * (.55+.22*rise) * (1.-.8*m3dOwn));` : `      vec3 stone = mix(vec3(.175,.254,.30),vec3(.56,.421,.33),seed);
      if (m3dRt < .5) diffuseColor.rgb = mix(diffuseColor.rgb,stone,day * (.16+.50*rise));`}
      // Recess the tops and leave a slim cap on the side that catches light.
      float edge = max(.002,fwidth(vWin.x));
      float inset = smoothstep(.01-edge,.01+edge,vWin.x);
      float lip = (1.-smoothstep(.021-edge,.021+edge,vWin.x))*inset;
      diffuseColor.rgb *= 1.+day*(.22*(1.-inset)-.44*lip-.08*inset)*(1.-smoothstep(.018,.05,edge));
    } else if (m3dKd < 1.5) {
      float glass = (st > 2.5 && st < 3.5) ? 1. : 0., m3dPr = .5, m3dGl = 0.; vec3 m3dGc = vec3(.4), m3dNw = m3dToW(normalize(vNormal));${SUNW}${GTY ? `      if (m3dTy > .5) {${TYPED}
      } else {
` : ''}      float china = step(.61,seed)*rise*(1.-glass)*(1.-m3dOwn);   // (a named building keeps the colour of its own stone)
      float heightK = smoothstep(.08,.95,yf);
      float wall = smoothstep(.13,.7,hh);
      // A soft reflection near the top is visible even when the windows are subpixel.
      vec3 n = normalize(vNormal);
      float slope = .52+.23*n.x+.17*seed;
      float shine = 1.-smoothstep(.007,.095,abs(yf-slope));
      vec3 ink = mix(vec3(.065,.41,.59),vec3(.05,.143,.328),seed);
      // By day the glass keeps a deeper blue up the face and the masonry runs from brick to a warm stone, so the two read apart (?m3d-phglass=0 the paler towers).
      ink = mix(ink,mix(vec3(.56,.78,.89),vec3(.36,.64,.90),${HK.glass.toFixed(3)}),heightK*.59+shine*.24);
      vec3 room = mix(mix(vec3(.54,.41,.37),vec3(.60,.40,.32),${HK.glass.toFixed(3)}),mix(vec3(.74,.87,.88),vec3(.84,.80,.70),${HK.glass.toFixed(3)}),seed);
      room = mix(room,vec3(.80,.745,.68),m3dOwn); ink = mix(ink,mix(vec3(.30,.47,.58),vec3(.66,.86,.96),heightK*.75+shine*.25),.55*m3dOwn);
      vec3 facade = mix(room,ink,glass+.49*china);
      float depth = mix(.69,1.,smoothstep(.015,.84,yf));
      // Open the shadows of the lower floors without erasing window contrast.
      vec3 face = diffuseColor.rgb * mix(vec3(.70,.92,1.24),vec3(1.),heightK);
      face *= mix(vec3(1.),facade*vec3(1.31,1.34,1.4),wall);
      face *= mix(1.,depth,wall);
      float trim = (1.-smoothstep(.005,.032,hh-y))*(1.-smoothstep(.015,.048,fy));
      face += vec3(.18,.166,.142)*trim*wall;
      float mid = smoothstep(.045,.082,y)*(1.-trim);
      float frame = m3dBox(fract(vWin.x/.15),.03,.105,fwidth(vWin.x/.15));
      
      face *= 1. - .23*(1.-smoothstep(.043,.06,y))*wall;
      diffuseColor.rgb = mix(diffuseColor.rgb,face,day);
      // Broad panes repeat in groups. Fade their reveals before the narrow bands shimmer.
      vec2 grid = vec2(vWin.x/(st<1.5?.064:.108), y/.066);
      vec2 aa = fwidth(grid);
      float windows = m3dBox(fract(grid.x),.18,.82,aa.x)*m3dBox(fract(grid.y),.23,.86,aa.y);
      float rib = m3dBox(fract(grid.x*.333),.08,.22,aa.x*.333);
      float own = 0.;
      m3dGc = diffuseColor.rgb;
      if (st < 3.5) { // one clean grid, a whole number of bays to a wall: dark glass, a lit sill below, a shadow under its head
        float v = fract(seed*7.3), hb = hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .105 : .088, top = hh-.012;
        float rows = m3dRw > .5 ? m3dRw : max(1.,floor((top-.012-hb)/.058+.5)), rh = (top-.012-hb)/rows; vec2 gc = vec2(vWin.x/.05, (y-hb)/rh), ga = fwidth(gc), gf = fract(gc); vec2 lo, hi;
        if (st < .5) { if (v > .55) { gf.x = fract(gc.x*2.); ga.x *= 2.; lo = vec2(.24,.24); hi = vec2(.76,.82); } else if (v > .25) { lo = vec2(.2,.26); hi = vec2(.8,.8); } else { lo = vec2(.12,.34); hi = vec2(.88,.78); } }
        else if (st < 1.5) { gf.x = fract(gc.x*2.); ga.x *= 2.; lo = vec2(.26,.16); hi = vec2(.74,.92); }
        else if (st < 2.5) { lo = vec2(.04,.32); hi = vec2(.96,.8); }
        else { lo = vec2(.05,.07); hi = vec2(.95,.93); }
        if (m3dOwn > .5) { gf = fract(gc); ga = fwidth(gc);   // (a named building: the same grid, finer, by its kind of wall: pairs of windows; three ribs to a bay; ribbons; a curtain wall of tall panes)
          float m = st < .5 ? 2. : st < 1.5 ? 3. : st < 2.5 ? 2. : 2.; gf.x = fract(gc.x*m); ga.x *= m;
          if (st < .5) { lo = vec2(.2,.24); hi = vec2(.8,.8); } else if (st < 1.5) { lo = vec2(.30,.14); hi = vec2(.90,.93); } else if (st < 2.5) { lo = vec2(.025,.36); hi = vec2(.975,.86); } else { lo = vec2(.06,.05); hi = vec2(.94,.74); } }
        float body = smoothstep(hb-.002,hb+.002,y)*(1.-smoothstep(top-.012,top-.008,y)), near = 1.-smoothstep(.25,.7,max(ga.x,ga.y));
        float wx = m3dBox(gf.x,lo.x,hi.x,ga.x), wn = wx*m3dBox(gf.y,lo.y,hi.y,ga.y), sill = wx*m3dBox(gf.y,lo.y-.1,lo.y,ga.y), head = wx*m3dBox(gf.y,hi.y-.14,hi.y,ga.y);
        vec3 pane = mix(vec3(.10,.17,.25),vec3(.20,.31,.40),heightK*.7+.3*mix(1.,.45,m3dOwn)*fract(sin(dot(floor(gc),vec2(12.9898,78.233)))*43758.5453));
        float lw = m3dLw(ga), pr = fract(sin(dot(floor(gc),vec2(41.3,17.9)))*24634.63), soft = 1.-m3dGk(); m3dPr = mix(.5,pr,near);
        if (soft > .01) { if (glass > .5) wn = mix((hi.x-lo.x)*(hi.y-lo.y),wn,lw); else { pane = mix(pane,mix(vec3(.025,.058,.115),vec3(.075,.18,.30),clamp(.75*heightK+.35*(m3dPr-.5),0.,1.)),min(1.,1.6*soft));
          // (a window set into the stone: the shade its head and the jamb on the sun's side throw across the pane; where a wall faces the sun, here and there a few of its windows flash; each pane dark under its head and clearer at its sill)
          vec2 tn = normalize(vec2(-m3dNw.z,m3dNw.x)+1e-5); float sd = sign(dot(tn,m3dSl.xz)), fs = smoothstep(.2,.8,dot(normalize(m3dNw.xz+1e-5),normalize(m3dSl.xz+1e-5)))*(1.-m3dFlat());
          pane *= 1.-.9*soft*near*(1.-m3dBox(gf.x+.13*sd,lo.x,hi.x,ga.x)); pane *= 1.+soft*near*mix(.55,-.45,clamp((gf.y-lo.y)/(hi.y-lo.y),0.,1.)); pane += soft*near*fs*vec3(1.,.70,.34)*(.4+.6*pr)*smoothstep(.70,.80,m3dV(vec2(vWin.x*2.1+seed*31.,y*1.7+seed*7.))); } }   // (?m3d-grid: a glass wall's frames go over to its even tone; a stone wall's window a soft dark holding some of the sky's blue)
        diffuseColor.rgb = mix(diffuseColor.rgb, glass > .5 ? diffuseColor.rgb*.6 : mix(diffuseColor.rgb*.45,pane,.6+.3*soft), wn*body*day*mix(mix(.72,.88,wall),.96,min(1.,1.6*soft)*near*(1.-glass))*(glass > .5 ? .85 : 1.)); own = wn*body*glass;
        diffuseColor.rgb *= 1.+soft*day*body*glass*(.08*(m3dPr-.5)+.05*sin(6.2832*gc.y/3.)); m3dGl = soft > .01 ? glass*body*lw*(1.-wx*m3dBox(gf.y,lo.y,hi.y,ga.y)) : 0.;   // (each pane a hair lighter or darker, and a soft band every third floor)
        if (m3dOwn > .5) { float lit = day*body;
          if (st > .5 && st < 1.5) diffuseColor.rgb *= 1.-lit*(.52*wx*(1.-m3dBox(gf.y,lo.y,hi.y,ga.y)) - .10*(1.-wx));                    // (ribs: the panel between two windows in shade, so each pier runs unbroken to the top)
          if (glass > .5) { float bar = (1.-wx)+.6*wx*m3dBox(gf.y,.74,.80,ga.y); diffuseColor.rgb = mix(diffuseColor.rgb,mix(diffuseColor.rgb*1.45+.02,vec3(.62,.76,.82),smoothstep(.5,1.,M3DGD)),lit*.55*clamp(bar,0.,1.)*mix(.45,1.,near)*lw); }   // (glass: pale mullions, and a bar at each floor over a deeper spandrel)
          if (st > 1.5 && st < 2.5) diffuseColor.rgb *= 1.+lit*.09*m3dBox(gf.y,.0,.3,ga.y); }
        diffuseColor.rgb *= 1.+day*body*near*(1.-glass)*((.16+.3*soft)*sill-.3*head);
        // the cornice: a pale band under the parapet, a line of shade beneath it; on a tall stone front a second belt a few floors down
        float fyy = fwidth(y), seeC = day*(1.-smoothstep(.02,.05,fyy)), corn = smoothstep(top-fyy,top+fyy,y), under = m3dBox(y,top-.012,top,fyy);
        float belt2 = step(.6,hh)*(1.-glass)*m3dBox(y, hb+rh*floor(rows*.8)-.008, hb+rh*floor(rows*.8)+.008, fyy);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.16,m3dTrim(v),(v<.45?.38:.62)*(1.-glass)*(1.-.75*m3dOwn)), seeC*max(corn,belt2)); diffuseColor.rgb *= 1.-.34*under*seeC;
      }
      // (5: Embarcadero Center, tools/heroes3d.src.js ec: the waffle's square windows, their glass near black under the shade of its head, so that no sun washes it out)
      if (st > 4.5) { vec2 ec = vec2(vWin.x, y/.04133), ea = fwidth(ec), ef = fract(ec); float en = 1.-smoothstep(.3,.9,max(ea.x,ea.y)), eg = m3dBox(ef.x,.16,.84,ea.x)*m3dBox(ef.y,.16,.84,ea.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.050,.075,.105),vec3(.018,.028,.045),smoothstep(.45,.8,ef.y)*en), day*wall*step(.01,y)*eg*mix(.55,.93,en)); }
      ${GD.form > 0 ? 'diffuseColor.rgb = mix(diffuseColor.rgb,m3dForm(diffuseColor.rgb,m3dNw,m3dSl,y,yf),max(wall,.6*m3dOwn));' : ''}
      float clean = 0.;   // (the soft groups of panes gone from every wall)
      diffuseColor.rgb *= 1. - clean * ((.275-.115*glass)*${(1 + 0.5 * HK.glass).toFixed(3)}*windows*vec3(1.,.83,.59)+(.14-.063*glass)*rib);
      float sky = wall * (glass*(1.-min(1.,1.4*M3DRF)) + .56*china) * day * .5;
      diffuseColor.rgb *= 1.-sky;
      totalEmissiveRadiance += sky * ink * mix(.115,.55,heightK) * (1.+.31*n.x);
      totalEmissiveRadiance += sky * vec3(.19,.164,.139)*shine*heightK;
      // A reflected band follows the face as the camera turns.
      float band = smoothstep(.34,.53,yf-.29*n.x+.15*seed);
      totalEmissiveRadiance += sky*vec3(.077,.134,.18)*band*(1.-.78*own);
      totalEmissiveRadiance *= 1.-.42*own*day;
      ${GD.refl > 0 ? `if (glass > .5) {   // (?m3d-refl: the sky, its clouds and the city across the street, in the glass, on a glass of the building's own: teal, sea green, navy, silver, steel, and some of what its place gives it)
        float gp = fract(seed*13.7), dl = max(dot(m3dGc,vec3(.3,.59,.11)),.01); vec3 gt = gp < .62 ? mix(vec3(.10,.47,.53),vec3(.06,.21,.48),seed) : gp < .76 ? vec3(.17,.50,.42) : gp < .90 ? vec3(.34,.52,.62) : vec3(.18,.33,.47);
        gt = mix(gt,min(m3dGc*dot(gt,vec3(.3,.59,.11))/dl,vec3(1.)),mix(.40,.60,m3dOwn)); gt = min(gt*mix(1.,clamp(dl/.20,.75,1.9),.8),vec3(1.));   // (a pale building stays a pale glass)
        vec4 gm = m3dGlass(m3dNw,normalize(m3dToW(vViewPosition)),m3dSl,vec2(vWin.x+m3dNw.x*7.3+m3dNw.z*3.1,y),hh,fract(seed*31.7),fy,gt); gm.a *= day*smoothstep(.1,.35,hh); gm.rgb = mix(gm.rgb,gm.rgb*1.3+vec3(.05,.07,.08),m3dGl);
        diffuseColor.rgb *= (1.-min(.95,1.25*gm.a))*mix(vec3(1.),gt*1.7*mix(.4,1.,smoothstep(0.,.8,yf)),min(1.,1.3*gm.a)); totalEmissiveRadiance = totalEmissiveRadiance*(1.-.5*gm.a) + gm.rgb*gm.a*.9; }` : ''}${GTY ? '\n      }' : ''}
      // the street: a taller ground floor. A plinth, glazed shopfronts between piers (some lit from inside), a door here and there, a painted sign band and a pale belt over it;
      // where the building keeps no shop, a stone base with deep windows
      float hb = hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .105 : .088, by = fwidth(y)+1e-5;
      if (${DT ? 'y < hb+.02 && st < 3.5 && hh > .13' : 'false'}) {
        float s1 = fract(m3dFt*29.3), s2 = fract(m3dFt*53.9), s3 = fract(m3dFt*83.1), shop = step(s1,.66)*(1.-m3dOwn*step(.9,hh)), hall = m3dOwn*step(.9,hh), gx = vWin.x/.05, gi = floor(gx), gf = gx-gi, wx = fwidth(gx), t = y/hb, wt = by/hb;
        float rr = fract(sin(gi*12.7+floor(m3dFt*97.)*3.1)*4375.85), door = step(rr,.2), on = step(.62,rr), see = 1.-smoothstep(.35,.9,wx);
        vec3 pier = s3 < .22 ? vec3(.055,.085,.115) : s3 < .4 ? vec3(.045,.15,.13) : s3 < .56 ? vec3(.33,.085,.055) : s3 < .78 ? vec3(.62,.47,.32) : vec3(.70,.60,.47);
        vec3 stoneb = mix(diffuseColor.rgb*.8,vec3(.50,.37,.26),.5); pier = mix(mix(stoneb,mix(vFab.rgb*.75,vec3(.62,.58,.52),.55),hall),pier,shop); door = mix(door,step(rr,.12),hall);   // (hall: the tall glazed lobby of a named tower, warm inside, between slim piers)
        vec3 pane = mix(vec3(.030,.085,.12),vec3(.07,.17,.21),smoothstep(.1,.7,t)); pane = mix(pane,vec3(.95,.55,.20),max(on*shop,hall*.72)*(.45+.4*smoothstep(.1,.5,t)));
        vec3 sign = ${'m3dPaintOf(16.+floor(s2*6.))'};
        float lo = mix(.13,.02,door), a = mix(mix(.24,.10,shop),.30,door*(1.-shop)); a = mix(a,.11,hall); float win = m3dBox(gf,a,1.-a,wx)*m3dBox(t,mix(lo,.04,hall),mix(.68,.84,hall),wt);
        float mul = max(shop,hall)*m3dBox(gf,.485,.515,wx)*see + m3dBox(t,.53,.55,wt)*see;   // (a mullion and a transom)
        vec3 bc = mix(pier,pane,win); bc = mix(bc,pier*1.3+.03,clamp(mul,0.,1.)*win*.8);
        bc = mix(bc,sign,shop*m3dBox(gf,.03,.97,wx)*m3dBox(t,.70,.88,wt));
        bc = mix(bc,pier*.55,m3dBox(t,-9.,.07,wt)*(1.-door*win));
        bc *= 1.-.3*win*m3dBox(t,.6,.68,wt);
        bc = mix(bc,vec3(.84,.74,.58),m3dBox(t,.92,1.04,wt)); bc *= mix(.8,1.,smoothstep(-.02,.012,y));
        float bm = (1.-smoothstep(hb*1.04-by,hb*1.04+by,y))*day;
        diffuseColor.rgb = mix(mix(diffuseColor.rgb,bc,bm),vFab.rgb,.5*uHeroL*bm); totalEmissiveRadiance *= 1.-bm; totalEmissiveRadiance += vec3(.95,.5,.16)*.30*max(on*shop,hall*.6)*win*bm;
        diffuseColor.rgb *= 1.-.35*day*m3dBox(y,hb*1.04,hb*1.04+.009,by);
      }
    }
  }`;
  // ---- the landmarks' own light by night (?m3d-flood=0: none, as before) and the ceiling on sunlit white (?m3d-white=old: none, as before) ----
  // A floodlit landmark is lit from lamps at its foot: brightest low on its walls, fading up them, faint on its roofs, one side a little stronger so
  // its form reads. No light, pass or draw call: each corner of the model carries the lamps' colour on that wall's own day colour (rgb), and how many
  // fall-off lengths it stands over the lamps (w); js/map3d.js builtMat adds rgb * exp(-w) to what the wall gives off. Made once, on the first night
  // (light() below, from buildNight there); by day its strength is 0 and the shader steps over it.
  // By landmark: [the lamps' colour, their strength, the height over which the light falls to about a third (a share of the model's height), more].
  // more: { material: [colour, strength, fall-off, the lamps' height (a share as well)] }, 0 for one left dark. Glass, roofs, greens, rock and what
  // already gives off light are left out unless named there. A landmark not in the list takes ANY, or on the Strip FLOOD_LV
  const FLOOD = !/[?&]m3d-flood=0(?:&|$)/.test(location.search), WHITE = !/[?&]m3d-white=old(?:&|$)/.test(location.search);
  const FA = '#ffbe78', FG = '#ffb347', FW = '#ffe6c8', FM = '#eef1ff', FC = '#cfe0ff', ANY = [FW, 0.3, 0.45];   // amber, gold, warm white, moon white, cool white
  const NOL = s => Object.fromEntries(s.split(' ').map(q => ['sq' + q, 0]));   // (of a city square's materials, those with no light of their own)
  const FLOODS = {
    // San Francisco, the famous ones
    coit: [FM, 0.5, 0.2, { white: [FM, 0.9, 0.55, 0.18] }],                                 // white, from the roof of its base up the whole shaft
    pyramid: ['#fff0dc', 0.2, 0.75, { twAlu: [FW, 1.3, 9], whiteShade: [FW, 0.5, 1] }],               // its lights are in the spire: the cap bright, the faces below it only faintly
    ferry: [FA, 0.75, 0.5, { white: ['#ffd29a', 0.85, 0.7], glassRoof: ['#ffcf8a', 0.3, 9] }], // the arcade and the clock tower, warm
    palace: ['#ffc676', 0.92, 0.55, { dome: [FA, 1.1, 3], ochreShade: [FG, 0.45, 1.5], pfDome: ['#ffdcae', 0.8, 3], pfShade: [FG, 0.45, 1.5] }],        // amber: the rotunda and the walk behind it
    cityhall: ['#ffdfb2', 0.62, 0.3],                                                      // its walls, under the dome's own light and never over it
    eiffel: [FG, 1, 9, { bronze: ['#ffcc66', 2.1, 2], bronzeShade: ['#ffd98a', 2.6, 9] }],   // the whole tower gold
    gracecathedral: [FW, 0.62, 0.6], legion: ['#ffe0b4', 0.62, 0.9], stmarys: [FM, 0.6, 0.7], conservatory: [FW, 0.3, 0.9, { cfPink: 0, cfPurple: 0 }],
    // San Francisco, the others: softer
    alcatraz: [FA, 0.34, 0.5], ladies: [FW, 0.26, 0.6], missiondolores: [FW, 0.5, 0.6], castrotheatre: ['#ffc9a0', 0.5, 0.7], sentinel: ['#ffe2b0', 0.42, 0.7],
    oraclepark: [FM, 0.34, 0.8, { opPile: 0, opUnder: 0 }], chasecenter: [FC, 0.42, 0.9], deyoung: [FA, 0.45, 0.6, { dyFern: 0, dyPalm: 0, dyPalmD: 0 }], calacademy: [FW, 0.35, 0.8, { glass: ['#ffc070', 0.38, 1.2], caMeadow: 0, caMoss: 0, caLine: 0, caSolar: 0 }], sfmoma: [FW, 0.36, 0.6],
    peacepagoda: [FW, 0.6, 0.7], dragongate: ['#ffcf8a', 0.6, 1], ghirardelli: [FA, 0.45, 0.6], pier39: [FA, 0.4, 0.7, { p3Pile: 0, p3Under: 0, p3Edge: 0 }], cliffhouse: [FW, 0.42, 0.8],
    fortpoint: [FA, 0.45, 0.8], windmill: [FA, 0.5, 0.8, { cfPink: 0, sfR1: 0, sfR3: 0 }], balclutha: [FW, 0.34, 0.5], wharfsign: [FW, 0.4, 1], cupidsspan: ['#ffd9c0', 0.6, 1], cablecar: [FW, 0.3, 1],
    teagarden: [FA, 0.34, 0.8], lombard: [FA, 0.2, 1], haightashbury: [FA, 0.3, 0.7], rainbowflag: [FW, 0.5, 2], gantry: [FC, 0.2, 0.8],
    // the city's squares (js/map3d/icons-squares.js): the monument, the church, the flags and the pavilion; all else on them has the lamps' own light only, as the streets round them have
    unionsquare: ['#ffe2b4', 0.7, 0.9, { sqBronze: ['#ffe6b8', 0.9, 1.2], sqWhite: ['#ffe2b4', 0.22, 1], ...NOL('Stone StoneS Dark Gran GranB GranD Step Red Cream Maroon Blue Orange Teal Steel Gold') }],
    washingtonsquare: ['#ffd9a0', 0.42, 0.9, { sqTrim: ['#ffe2b0', 0.3, 0.9], ...NOL('Stone StoneS Step Bronze White Dark Gran GranB GranD Steel Door') }],
    civiccenterplaza: [FA, 0.25, 1, NOL('Dark Gran GranD Sand Stone Teal Orange CourtB Steel Door Gold')],
    dolorespark: [FA, 0.2, 0.6, NOL('Sand CourtB CourtG CourtO Line Teal Orange Ballast Rail Gran GranB GranD Dark TileD Red Blue RugR RugC RugB RugY RugP RugW RugT Door')],
    portsmouthsquare: [FA, 0.45, 1, { sqTile: [FA, 0.3, 1], ...NOL('Gran GranB GranD Step Stone StoneS Dark Teal Orange Blue Door Bronze') }],
    alamosquare: 0,
    // (the two landmarks' grounds, js/map3d/icons-lm5.js: their stone and bronze alone; the benches, the play frames, the posts, the planting, the parked cars and the steel sculpture have the lamps' own light only)
    huntingtonpark: [FW, 0.3, 0.45, { hpWood: 0, hpPlay: 0, hpRed: 0, hpBlue: 0, hpPost: 0 }], legiongrounds: [FW, 0.3, 0.45, { lgPost: 0, lgRed: 0, lgHeath: 0, lgPane: 0, lgCarW: 0, lgCarK: 0, lgCarB: 0, lgCarR: 0, lgCarG: 0 }],
    chinatown: 0,   // (js/map3d/chinatown.js: its lanterns and signs give their own light)
    sfpark: 0,   // (js/map3d/sfpark.js: its lamps, its domes and its screen give their own light)
    // the park structures of ?m3d-parkbits: the Temple of Music, the Murphy Windmill, McLaren Park's water tower and tanks
    musicconcourse: [FA, 0.2, 1, { sqTemple: ['#ffd9a0', 0.5, 1.4], sqTempleL: ['#ffe2b0', 0.5, 1.4], sqTempleS: ['#ffce90', 0.4, 1.2], ...NOL('Gravel Walk Stone StoneS Dark Door Spray') }], murphywindmill: [FA, 0.45, 0.8, { muPath: 0, muSpar: 0 }], mclarentower: [FC, 0.3, 0.6], mclarentanks: [FW, 0.14, 0.9, { mkPad: 0 }],
    davidsoncross: 0, bison: 0, tunneltops: 0,                                              // dark in life: the cross on its hill, the paddock, the park
    salesforce: [FC, 0.3, 0.12], ca555: [FA, 0.4, 0.12], sutro: [FW, 0.2, 0.3],             // towers: their feet only, so their crowns and red lamps lead
    // the rest of the bay
    campanile: [FW, 0.7, 0.7], tribune: [FA, 0.6, 0.6], okcityhall: ['#ffdfb2', 0.5, 0.3, { ebHallTop: ['#ffe6bd', 0.8, 9] }], oaktemple: [FM, 0.8, 0.8], hoover: [FA, 0.6, 0.7], memchu: [FA, 0.6, 0.7], sjcityhall: [FM, 0.4, 0.5], marincivic: [FA, 0.35, 0.8],
    winchester: [FA, 0.35, 0.7], applepark: [FM, 0.25, 1], levis: [FC, 0.35, 0.8], coliseum: [FC, 0.3, 0.8], portcranes: [FC, 0.4, 0.8], fordcraneway: [FA, 0.35, 0.8], muirwoods: 0,
    // Las Vegas: the resorts have their signs and crowns; a warm wash climbs the foot of their walls, and the older palaces are lit whole
    sphere: 0, luxortw: [FA, 0.16, 0.5], strat: [FM, 0.4, 0.5], strathotel: [FA, 0.2, 0.4], highroller: ['#ff9ad0', 0.4, 9], luxor: [FA, 0.3, 0.5], welcome: [FW, 0.4, 2],
    bellagio: ['#ffd69a', 0.36, 0.45], caesars: ['#fff0dc', 0.5, 0.6], venetian: ['#ffd9a0', 0.5, 0.5], paris: ['#ffd08a', 0.45, 0.5], nyny: [FW, 0.4, 0.6, { lvNyGreen: [FW, 0.4, 0.6], lvRoofGreen: [FW, 0.5, 0.6] }], excalibur: ['#ffe0f0', 0.42, 0.7],
  }, FLOOD_LV = ['#ffcf98', 0.3, 0.3], FLOOD_OUT = /lawn|turf|meadow|field|green|hedge|tree|trunk|rock|path|glass|sheen|sky$|^dark$|roof|terra|mansard|tar|lamp|clock|lagoon|neon|led$|sph\d|road|boulevard|podium|pool|water|lake/i,
    LVO = /[?&]m3d-vegas=old(?:&|$)/.test(location.search), FLOOD_OUTLV = /^lv(PalmA|PalmB|Leaf|LeafB|Bush|Spray|Soil|Walk|Kerb|Dark|BoardRed)$/;   // (the newer Strip's planting, paving, spray and dark steel, by their whole names: js/map3d/icons-lv2.js; ?m3d-vegas=old as before)
  const LVF = !LVO && !/[?&]m3d-lvfix=old(?:&|$)/.test(location.search);   // (the small corrections of the Strip: js/map3d/icons-lv2.js FIX)
  if (LVF) { Object.assign(FLOODS.eiffel[3], { lvEiffel: ['#ffc27a', 0.6, 3], lvEiffelDk: ['#ffb868', 0.5, 3] }); FLOODS.nyny[3].lvStatue = ['#d2ffe8', 1.3, 0.3, 0.06]; FLOODS.bellagio[3] = { lvCupola: ['#fff0d2', 0.22, 0.5, 0.9] }; }
  if (!LVO) Object.assign(FLOODS, { planethw: ['#ffc060', 0.5, 0.6], linq: ['#ffd070', 0.42, 0.7], flamingo: ['#ff8ac8', 0.42, 0.9], horseshoe: ['#7a9cff', 0.4, 1], circus: ['#ffc8a0', 0.4, 0.6], parkmgm: ['#ffe6c0', 0.42, 0.7], sahara: ['#ffe0c0', 0.4, 0.7], fashionshow: ['#c8b8ff', 0.4, 1], mirage: ['#ffe2b8', 0.26, 0.3], tmobile: ['#ffd0a0', 0.4, 0.8], strathotel: ['#ffcf88', 0.42, 0.8] });
  if (LVF) FLOODS.mgm = FLOOD_LV.concat([{ lvLion: ['#ffd692', 1.2, 0.3, 0.1], lvLionDk: ['#ffc878', 1, 0.3, 0.1], lvLionStone: ['#ffe2b0', 0.6, 0.3] }]);
  if (FRN) { /* (the lit landmarks a little fuller beside the lit city) */ FLOODS.pyramid[0] = '#ffe4bd'; FLOODS.pyramid[1] = 0.62; FLOODS.pyramid[2] = 1.3; FLOODS.ferry[1] = 1; FLOODS.cityhall[1] = 0.85; FLOODS.cityhall[2] = 0.5; FLOODS.sutro[1] = 0.4; }
if (window.M3D.land && window.M3D.land.EB) FLOODS.portcranes = ['#ffd08c', 0.62, 0.9];   // (the port's cranes stand in the yard's own warm light)
// the light of landmark id, for its geometry g (names, mat: its materials; day: their day colours, linear; lin: hex to linear): four numbers a corner, or null where it has none
  function light(id, g, names, mat, day, lin, away) {
    const F = FLOODS[id] === undefined ? (away ? FLOOD_LV : ANY) : FLOODS[id]; if (!FLOOD || !F) return null;
    const P = g.attributes.position.array, N = g.attributes.normal.array, G = g.attributes.glow.array, n = mat.length, A = new Int16Array(n * 4), h = Math.max(1e-6, g.boundingBox.max.y), W = 32767 / 32, more = F[3] || {};
    const M = names.map((m, i) => { const o = more[m] !== undefined ? more[m] : FLOOD_OUT.test(m) || !LVO && FLOOD_OUTLV.test(m) ? 0 : F; if (!o || !day[i]) return null; const c = lin(o[0]); return { c: c.map((v, k) => v * o[1] * Math.pow(day[i][k], 0.8)), up: 1 / ((o[2] || F[2]) * h), from: (o === F ? 0 : o[3] || 0) * h, lit: o !== F && !!o[4] }; });
    for (let i = 0; i < n; i++) { const m = M[mat[i]]; if (!m || G[i] < 0 && !m.lit) continue; const j = i * 3, up = Math.min(1, Math.max(0, (N[j + 1] - 0.4) / 0.5));
      const k = (1 - 0.86 * up * up * (3 - 2 * up)) * (0.76 + 0.24 * (N[j] * -0.55 + N[j + 2] * 0.83)), q = i * 4;   // (a roof takes little of a light from below; the south-west side a little more than the north-east)
      for (let a = 0; a < 3; a++) A[q + a] = Math.min(1, m.c[a] * k) * 32767; A[q + 3] = Math.max(-1, Math.min(1, (P[j + 1] - m.from) * m.up / 32)) * 32767; }
    return A;
  }
  // in builtMat (js/map3d.js): the light itself, on the wall as its windows leave it (a pane takes little of it); and, by day, the shoulder on white: what is
  // brighter than about four fifths is eased towards a ceiling just under paper white, by its own brightness, so two sunlit sides of a white wall still differ
  // (with the pop, whose night glow is about four times as strong and starts lower (js/map3d/post.js), the brightest of this light is eased under what that glow takes for a lamp, by its brightness alone: Coit Tower's foot went to blank white)
  if (SFG) FLOODS.cityhall.push({ sfDome: ['#ffcc80', 0.45, 0.3, 0.55, 1], sfGold: ['#ffd27a', 1.6, 3] });   // (the fifth number: also on what has a light of its own, as the dome has; without it that gets none of this; warm gold, from the dome's foot up and weaker towards the lantern, so its ribs still read. City Hall's dome lit as a whole, as it is in life: from across the city it is what the building is known by, and by its few small lamps alone it was a dim spot)
  const FLOODF = !FLOOD ? '' : !PO ? `if (uFlood > 0.0) totalEmissiveRadiance += vFlood.rgb * exp(-max(vFlood.a * 32.0, 0.0)) * uFlood * clamp(diffuseColor.rgb / max(vColor.rgb, vec3(0.01)), 0.0, 1.2);`
    : `if (uFlood > 0.0) { vec3 fl = vFlood.rgb * exp(-max(vFlood.a * 32.0, 0.0)) * uFlood * clamp(diffuseColor.rgb / max(vColor.rgb, vec3(0.01)), 0.0, 1.2); float fy = dot(fl, vec3(0.3, 0.59, 0.11)); if (fy > 0.26) fl *= (0.26 + 0.16 * (1.0 - exp((0.26 - fy) / 0.16))) / fy; totalEmissiveRadiance += fl${FRN ? ' * (1.0 + 1.4 * m3dFv.w * smoothstep(0.012, 0.05, length(vViewPosition) * m3dFv.x))' : ''}; }`;
  const WHITEF = WHITE ? `if (m3dS.x < 0.5 && (twK < 1.5 || twK > 2.5)) { vec3 wo = outgoingLight; float wl = min(wo.r, min(wo.g, wo.b)), wm = smoothstep(0.50, 0.90, wl);
    wo = mix(wo, min(wo, vec3(0.55)) + 0.27 * (1.0 - exp(-max(wo - 0.55, 0.0) / 0.27)), smoothstep(0.35, 0.60, wl));   // (only what is near white: a strong colour, the Golden Gate's orange, and a glass face keep theirs)
#if NUM_DIR_LIGHTS > 0
    wo *= mix(vec3(1.0), mix(vec3(0.66, 0.74, 0.86), vec3(1.0), smoothstep(0.30, 0.95, dot(normal, directionalLights[0].direction))), wm);
#endif
    outgoingLight = wo; }` : '';

  // the paints of what stands on roofs and over shops (real.js, kind 3), in linear light, by number
  const PAINTS = [[.74, .62, .46], [.40, .30, .23], [.66, .50, .36], [.50, .53, .54], [.17, .20, .23], [.12, .12, .13], [.36, .17, .075], [.20, .10, .06], [.13, .25, .07], [.055, .17, .05], [.16, .42, .56], [.028, .07, .20], [.48, .29, .14], [.80, .16, .04], [.85, .47, .06], [.80, .70, .55],
    [.72, .115, .045], [.03, .24, .24], [.82, .40, .045], [.045, .10, .27], [.05, .20, .10], [.42, .05, .07], [.86, .88, .87]];
  // the piers' (js/map3d/real.js wharf), from 23: a shed's wall, its roof grey, red-brown and in solar panels, a bulkhead front of arches (Piers 1 to 5), a pier's great arch, their trim, the number,
  // a clerestory; a front of plain openings (Piers 9 to 35), a Mission one (Piers 24 to 38), its great arch, red tiles, a front's rusticated corner. None with ?m3d-piers=old, nor with another
  // ?m3d-pier or ?m3d-sink or no coast, where there are no low piers to draw them on (js/map3d/coast.js PL): the shader is then as it was
  const PON = !/[?&](?:m3d-piers=old|m3d-coast=off|m3d-pier=(?:big|low)|m3d-sink=(?:shallow|off))(?:&|$)/.test(location.search), PIER0 = PAINTS.length;
  if (PON) PAINTS.push([.74, .66, .52], [.34, .37, .39], [.30, .145, .105], [.30, .33, .36], [.86, .79, .66], [.90, .83, .70], [.92, .86, .73], [.035, .075, .16], [.80, .73, .60], [.86, .79, .66], [.84, .70, .49], [.87, .74, .54], [.37, .125, .065], [.88, .81, .68]);
  // (their places: across a wall's cell 0 to 1, and the height over the deck or the street in map units; a roof's: up its slope, and along it)
  const PIERS = PON ? `if (k > ${PIER0 - 0.5}) { float q = k - ${PIER0}., py = vWin.y, ey = fwidth(py) + 1e-5, hh = vWin.w, id = fract(m3dFt*31.7), glow = 0.;
      if (q < .5) { // a shed's wall: boards, a big door to a bay, a band of panes over them, a pale line under the eaves
        float door = m3dBox(ac,.24,.76,e)*m3dBox(py,-.004,.058,ey), win = m3dBox(ac,.05,.95,e)*m3dBox(py,.070,.087,ey), mul = m3dBox(fract(ac*5.),0.,.16,e*5.);
        c *= 1.-.09*m3dBox(fract(ac*9.),0.,.3,e*9.);
        vec3 dc = id < .4 ? vec3(.055,.15,.20) : id < .7 ? vec3(.10,.19,.13) : vec3(.27,.10,.06);
        c = mix(c,dc*(1.-.3*m3dBox(ac,.485,.515,e)-.18*m3dBox(fract(py/.0145),0.,.2,ey/.0145)),door); c = mix(c,vec3(.10,.22,.31),win*(1.-mul));
        c *= mix(.62,1.,smoothstep(-.016,.012,py)); c = mix(c,vec3(.90,.85,.74),smoothstep(hh-.012-ey,hh-.012+ey,py)); glow = .30*win*(1.-mul)*step(.55,fract(id*7.+floor(ac*5.)*.37));
      } else if (q < 3.5) { // a roof: its sheets, lights let into the slope, a pale ridge; or solar panels
        float t = py/.115, c0 = fract(sin(floor(t)*17.3+id*40.)*437.58);
        c *= .93+.14*c0; c *= 1.-.16*m3dBox(fract(py/.0288),0.,.14,ey/.0288);
        if (q > 2.5) c = mix(c,vec3(.022,.055,.16)*(1.+.9*m3dBox(fract(ac*6.),0.,.12,e*6.)),m3dBox(fract(t),.06,.94,ey/.115)*m3dBox(ac,.08,.90,e));
        else c = mix(c,vec3(.50,.63,.68),.8*m3dBox(fract(t),.32,.68,ey/.115)*m3dBox(ac,.30,.56,e));
        c = mix(c,c*1.35+.05,smoothstep(.95-e,.95+e,ac)); c *= 1.-.22*(1.-smoothstep(.0,.05+e,ac));
      } else if (q < 4.5 || (q > 8.5 && q < 10.5)) { // a bulkhead's wall, two storeys, a bay: below an arched opening (Piers 1 to 5), two tall windows or a rolling door (9 to 35) or a broad window of small panes (the Mission ones); over a belt four small windows, or three
        float A = 1.-step(4.5,q), C = step(9.5,q), n = 4.-C, rn = vWin.w*10.-1., dr = (1.-A-C)*step(rn,.22), ux = (ac-.13)/.74*n, er = max(e*.075,ey);
        vec2 a = vec2((ac-.5)*.075,max(py-.027,0.)*1.6); float r = length(a), at0 = smoothstep(-ey,ey,py);
        float up = m3dBox(ac,.13,.87,e)*m3dBox(fract(ux),.2,.8,e*n*1.35)*m3dBox(py,.0605,.0755,ey);
        float lo = A > .5 ? (1.-smoothstep(.0215-er,.0215+er,r))*at0 : C > .5 ? m3dBox(ac,.14,.86,e)*m3dBox(py,.007,.0445,ey) : mix(max(m3dBox(ac,.13,.38,e),m3dBox(ac,.62,.87,e))*m3dBox(py,.007,.0445,ey),m3dBox(ac,.15,.85,e)*m3dBox(py,-.004,.048,ey),dr);
        float bar = A > .5 ? max(m3dBox(a.x,-.0011,.0011,e*.075),m3dBox(py,.0262,.0286,ey)) : C > .5 ? max(m3dBox(fract(ac*8.33),0.,.13,e*8.33),m3dBox(fract(py/.0092),0.,.12,ey/.0092)) : m3dBox(py,.030,.0322,ey);
        c *= 1.-.13*(1.-C)*m3dBox(fract(py/.0098),0.,.13,ey/.0098)*(A > .5 ? 1. : 1.-m3dBox(ac,.08,.92,e)); c = mix(c,c*1.13+.02,A*at0*(1.-smoothstep(.027-er,.027+er,r))*(1.-lo));
        c = mix(c,mix(vec3(.05,.11,.14),vec3(.13,.27,.33),smoothstep(.0,.05,py)),lo*(1.-.7*bar)*(1.-dr)); c = mix(c,vec3(.30,.33,.31)*(1.-.25*m3dBox(fract(py/.0058),0.,.3,ey/.0058)),lo*dr); c *= 1.-.32*lo*m3dBox(py,A > .5 ? .035 : .040,.048,ey);
        c = mix(c,vec3(.07,.15,.19),up); c *= 1.-.20*m3dBox(py,.0520,.0545,ey); c = mix(c,c*1.12+.02,m3dBox(py,.0545,.0590,ey)); c *= 1.-.26*smoothstep(.081,.088,py); c *= mix(.68,1.,smoothstep(-.012,.010,py));
        glow = .62*lo*(1.-bar)*(1.-dr)*step(.42,rn)+.55*up*step(.52,fract(rn*7.3+floor(ux)*.37));
      } else if (q < 5.5 || (q > 10.5 && q < 11.5)) { // the pier's own great arch: tall doors under a fan of panes, set deep in its ring of stones
        vec2 a = vec2((ac-.5)*.20,py-.0465); float r = a.y < 0. ? abs(a.x) : length(a), er = max(e*.20,ey), in0 = (1.-smoothstep(.0425-er,.0425+er,r))*smoothstep(-ey,ey,py), ring = (1.-smoothstep(.0520-er,.0520+er,r))*smoothstep(-ey,ey,py)-in0, an = atan(a.y,a.x), as = q < 6. ? 1. : .25;
        float fan = step(0.,a.y)*max(m3dBox(fract(an/.6283+.5),.42,.58,fwidth(an/.6283)),m3dBox(r,.0180,.0210,er)), sill = m3dBox(a.y,-.0035,.0025,ey), leaf = step(a.y,0.)*max(m3dBox(a.x,-.0012,.0012,e*.20),m3dBox(fract(py/.0165),0.,.10,ey/.0165));
        vec3 g = a.y > 0. ? vec3(.10,.27,.34) : vec3(.045,.105,.13); c = mix(c,c*1.12+.03,max(ring,0.)); c *= 1.-.22*as*max(ring,0.)*step(0.,a.y)*m3dBox(fract(an/.2417),0.,.13,fwidth(an/.2417)); c *= 1.-.25*m3dBox(r,.0520,.0542,er)*step(0.,py);
        c = mix(c,mix(g,vec3(.80,.74,.62),clamp(fan+sill+.35*leaf,0.,1.)),in0); c *= 1.-.48*in0*m3dBox(r,.0355,.0425,er); c *= mix(.7,1.,smoothstep(-.012,.010,py)); glow = in0*(1.-fan)*(a.y > 0. ? 1.05 : .45);
      } else if (q > 7.5 && q < 8.5) { c = mix(c,vec3(.12,.26,.34),m3dBox(fract(ac*6.),.12,.88,e*6.)*m3dBox(py,.006,.018,ey)); glow = .4*m3dBox(fract(ac*6.),.12,.88,e*6.)*m3dBox(py,.006,.018,ey);
      } else if (q > 11.5 && q < 12.5) { c *= .84+.34*m3dBox(fract(py/.0085),.12,.62,ey/.0085); c *= .94+.12*fract(sin(floor(py/.0085)*17.3)*437.58); c *= 1.-.2*(1.-smoothstep(.0,.07+e,ac));   // (red tiles, in their rows down the slope)
      } else if (q > 12.5) c *= (1.-.17*m3dBox(fract(py/.0125),0.,.13,ey/.0125))*mix(.72,1.,smoothstep(-.012,.010,py));   // (a corner's heavy courses)
      totalEmissiveRadiance += vec3(1.,.60,.24)*glow*m3dS.x*(1.-.6*m3dS.w); }` : '';
  const PAINTF = `vec3 m3dPaintOf(float k) { ${PAINTS.map((c, i) => `if (k < ${i}.5) return vec3(${c.map(v => v.toFixed(3)).join(',')});`).join(' ')} return vec3(.5); }
// a building's trim, its cornice and its parapet's cap: cream, terracotta, sage, slate
vec3 m3dTrim(float v) { return v < .45 ? vec3(.80,.68,.50) : v < .68 ? vec3(.50,.20,.105) : v < .86 ? vec3(.27,.36,.24) : vec3(.20,.29,.36); }`;
  const PROP = `if (m3dKd > 2.5) { float k = floor(vWin.x/2.+.05), ac = max(vWin.x-2.*k,0.); vec3 c = m3dPaintOf(k);
    float e = fwidth(ac);
    if (k > 15.5 && k < 21.5) c = mix(c,vec3(.86,.78,.64),step(.5,fract(m3dFt*61.7))*(1.-smoothstep(.12,.3,e*3.))*m3dBox(fract(ac*3.),.5,1.,e*3.));   // (an awning, striped on some)
    if (k == 6.) c *= .86+.28*step(.5,fract(ac*2.));                                    // (a tank's staves)
    if (k == 3.) c *= 1.-.35*m3dBox(fract(vWin.y/.012),.0,.4,fwidth(vWin.y/.012));      // (a machine's louvres)
    if (k == 11.) c += vec3(.12,.17,.24)*m3dBox(fract(ac*5.),.0,.12,e*5.);              // (a panel's frames)
    if (k == 0.) c = mix(m3dTrim(fract(fract(m3dFt*15.37)*7.3))*1.08,vFab.rgb,.25);
    if (k == 1. || k == 2.) c = mix(c,vFab.rgb,.35+.5*fract(m3dFt*19.7));${PIERS ? '\n    ' + PIERS : ''}
    diffuseColor.rgb = mix(c*mix(vec3(1.),vec3(.13,.13,.24),m3dS.x),vFab.rgb,.5*uHeroL); }`;
  // ---- G's water (water): all in the sea's own material, after its ripples (js/map3d/air.js water): no pass, no target, nothing drawn twice ----
  // The depth: read back from the sea's own texture (js/map3d.js paintWater: the open sea deep, the water's colour within some 20 km of a shore,
  // the shallows' within some 3 km), as how far along deep to water (ga) and water to shallow (gb), and laid again in a clearer ramp: turquoise
  // shallows, a blue bay, the open Pacific (deep in the texture) deeper and bluer; what is off that line (the sand drawn on the texture) kept.
  // The surface: three sizes of the noise texture's slope (a long swell across the wind, wind waves, fine ripples), each faded out before it is
  // under a few pixels, calmer near the shore and on the lakes; drifting with the ambient motion's seconds only (m3dG.x: still at rest, under
  // reduced motion, and once the governor has given up the ambient motion). The sky in it by the view's angle (Schlick's fresnel), with the
  // cloud heaps low on the far water; a soft broken glitter towards the sun. Below the governor's best level (m3dG.y 0): the depth's colours
  // and the sky alone, the surface flat
  const GW = { wave: qn('gwave', 0.24), sky: qn('gwsky', 1), glit: qn('gglit', 1) };   // (the sky's dial in the water is ?m3d-pgwsky: ?m3d-pgsky is the sky's)
  // the sky's water: G's, with every colour from the state (after(): the ramp the sea's texture was painted with, m3d_inD..inS; the ramp laid
  // again, m3d_w0..w3; the sky it shows, m3d_hz, sm, zn, the twilight band and the bank's tone), the swell rougher in rain (m3d_k2.x), the glitter by the
  // state (m3d_k1.z: none under a deck); from high up its colours eased most of the way to main's own (m3d_mD, mW, mS), so the places lead (m3d_k2.z); by night the city's
  // glow on the water near the shore, in soft broken streaks running towards the camera (m3d_k2.y, m3d_gc)
  // FREE: a tiling texture without its rows: two readings at offsets of their own, which one leading picked by a slow noise, so no patch comes back at an even step
  // STK: the lamps' light on the water by night, in short level strokes: each has a place of its own on the water (one in each square of a grid, anywhere in it; two seen from above, where it is no taller for being flat), where it stays as the view turns, and lies
  // level on the screen from every side; about five times as long as it is tall, and a few pixels tall at any distance (two sizes at once, one going as the other comes: no step). p: the point; rt: the
  // camera's right, on the water; pa: how much water a pixel covers, away from the camera; fc: the sine of the look down. Back: how much of a stroke the point is in, a number of the stroke's own, and
  // how far the point is from the stroke's middle, right and up, in pixels: the whole stroke takes one light (js/map3d/post.js)
  const DAB = GLI ? `vec4 m3dStk(vec2 p, vec2 rt, float pa, float fc) {
  float B = 0.6 * min(1.0, 1.0 / (8.0 * fc)), l = log2(max(5.6 * pa / (2.0 * B), 0.016) * 64.0), i = floor(l), f = smoothstep(0.0, 1.0, l - i), up = smoothstep(0.35, 0.6, fc); vec4 o = vec4(0.0, 0.5, 0.0, 0.0); vec2 r = vec2(0.8 * rt.x + 0.6 * rt.y, 0.8 * rt.y - 0.6 * rt.x), u = vec2(r.y, -r.x); p = vec2(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x);
  for (int j = 0; j < 16; j++) { float t = float(j), y2 = floor(t / 8.0), n = mod(floor(t / 4.0), 2.0), m = mod(t, 4.0); if (y2 > 0.5 && up <= 0.0) break; float s = exp2(i + n) / 64.0; vec2 q = p / s + 0.37 * (i + n) + 0.5 * y2, c = floor(q - 0.5) + vec2(mod(m, 2.0), floor(m * 0.5)), k = mod(c + 41.0 * (i + n) + 113.0 * y2, 289.0);
    vec4 h = fract(k.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); h += dot(h, h.wzxy + 33.33); h = fract((h.xxyz + h.yzzw) * h.zywx); vec2 d = q - c - 0.5 - 0.8 * (h.xy - 0.5);
    float A = 0.6 * (0.35 + 0.65 * h.z) * min(1.0, fc / 0.13), b = B * (0.5 + 0.2 * h.z + 0.3 * h.w), x = dot(d, r), y = dot(d, u) - 0.3 * b * sin(3.0 * x / A + 6.3 * h.z), v = (b * (1.0 - x * x / (A * A)) - abs(y)) * s / pa;
    float g = clamp(v + 0.5, 0.0, 1.0) * (n < 0.5 ? 1.0 - f : f) * (y2 > 0.5 ? up : 1.0); if (g > o.x) o = vec4(g, h.w, x * s / (pa * fc), y * s / pa); }
  return o; }
` : '';
  // STN (?m3d-nightwater=old: STK instead, js/map3d/post.js): the same strokes on the same kind of grid, but uneven, from short flecks to long ones, so that the light can choose: back come how deep in the
  // stroke the point is and half its height, in pixels, so a weak light draws it small and a weaker one not at all; its middle, on the water, the same to the last digit for every point of the stroke, so the whole of it takes one light; and in n two numbers of its own
  const STN = GLI ? `vec4 m3dStn(vec2 p, vec2 rt, float pa, float fc, out vec2 n0) {
  float B = 0.6 * min(1.0, 1.0 / (8.0 * fc)), l = log2(max(5.6 * pa / (2.0 * B), 0.016) * 64.0), i = floor(l), f = smoothstep(0.2, 0.8, l - i), up = smoothstep(0.35, 0.6, fc); vec4 o = vec4(-9.0, 1.0, 0.0, 0.0); n0 = vec2(0.5); vec2 r = vec2(0.8 * rt.x + 0.6 * rt.y, 0.8 * rt.y - 0.6 * rt.x), u = vec2(r.y, -r.x); p = vec2(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x);
  for (int j = 0; j < 16; j++) { float t = float(j), y2 = floor(t / 8.0), n = mod(floor(t / 4.0), 2.0), m = mod(t, 4.0); if (y2 > 0.5 && up <= 0.0) break; float w = (n < 0.5 ? 1.0 - f : f) * (y2 > 0.5 ? up : 1.0); if (w < 0.03) continue; float s = exp2(i + n) / 64.0; vec2 q = p / s + 0.37 * (i + n) + 0.5 * y2, c = floor(q - 0.5) + vec2(mod(m, 2.0), floor(m * 0.5)), k = mod(c + 41.0 * (i + n) + 113.0 * y2, 289.0);
    vec4 h = fract(k.xyxy * vec4(0.1031, 0.1030, 0.0973, 0.1099)); h += dot(h, h.wzxy + 33.33); h = fract((h.xxyz + h.yzzw) * h.zywx); vec2 d = q - c - 0.5 - 0.8 * (h.xy - 0.5);
    float A = 0.6 * (0.24 + 0.76 * h.z * h.z) * min(1.0, fc / 0.13), b = B * (0.42 + 0.25 * h.z + 0.33 * h.w), x = dot(d, r), y = dot(d, u) - 0.3 * b * sin(3.0 * x / A + 6.3 * h.z), v = (b * (w - x * x / (A * A)) - abs(y)) * s / pa;
    if (v > o.x) { d = (c + 0.1 + 0.8 * h.xy - 0.37 * (i + n) - 0.5 * y2) * s; o = vec4(v, b * s / pa, 0.8 * d.x - 0.6 * d.y, 0.8 * d.y + 0.6 * d.x); n0 = vec2(h.w, fract(h.z * 7.13 + h.x)); } }
  return o; }
` : '';
  const FREE = GLI ? `uniform float uStk;
#if __VERSION__ >= 300
#define m3dTG(t, u, x, y) textureGrad(t, u, x, y)
#else
#define m3dTG(t, u, x, y) texture2D(t, u)
#endif
vec4 m3dFree(sampler2D t, vec2 u, vec2 v, float ph) { float k = m3dBr(u * vec2(1.9, 1.3) + ph) * 7.0, i = floor(k); vec2 dx = dFdx(u), dy = dFdy(u); vec4 a = m3dTG(t, u + v + sin(vec2(3.0, 7.0) * i + ph), dx, dy), b = m3dTG(t, u + v + sin(vec2(3.0, 7.0) * (i + 1.0) + ph), dx, dy); return mix(a, b, smoothstep(0.3, 0.7, k - i)); }
vec2 m3dWf(sampler2D t, vec2 p, float s, vec2 v, float px) { return (m3dFree(t, p / s, v, 5.0).rg - 0.5) * (1.0 - smoothstep(0.012, 0.045, px / s)); }
` : '';
  const WATER_R = `#define M3D_WATER
{ vec3 gV = cameraPosition - vWp; float gD = length(gV); gV /= gD;
  vec3 c0 = diffuseColor.rgb, dW = m3d_inW - m3d_inD, sW = m3d_inS - m3d_inW;
  float ga = clamp(dot(c0 - m3d_inD, dW) / max(dot(dW, dW), 1e-6), 0.0, 1.0), gb = clamp(dot(c0 - m3d_inW, sW) / max(dot(sW, sW), 1e-6), 0.0, 1.0);
  vec3 gr = m3d_inD + dW * ga + sW * gb; float sand = smoothstep(0.2, 0.45, length(c0 - gr) / (length(gr) + 0.02));
  float sn = smoothstep(0.0, 0.85, gb), op = 1.0 - smoothstep(0.08, 0.72, ga), sh = clamp(dot(c0, vec3(0.3, 0.59, 0.11)) / max(dot(gr, vec3(0.3, 0.59, 0.11)), 1e-4), 0.55, 1.0);
  vec3 wc = mix(m3d_w1, m3d_w0, smoothstep(0.0, 0.9, op)); wc = mix(wc, m3d_w2, smoothstep(0.03, 0.5, sn)); wc = mix(wc, m3d_w3, smoothstep(0.45, 1.0, sn)); wc *= mix(1.0, sh, 1.0 - sand);
  wc = mix(wc, m3d_mD + (m3d_mW - m3d_mD) * ga + (m3d_mS - m3d_mW) * gb, m3d_k2.z * smoothstep(60.0, 400.0, cameraPosition.y) * (1.0 - sand));
  // Ease from the local water into blue at city scale. Keep the sand and near-shore light.
  float chart = smoothstep(26.,152.,cameraPosition.y) * (1.-m3dS.x) * (1.-.78*m3dS.w) * (1.-.5*m3dS.y) * (1.-.55*m3d_k3.y);
  vec3 bayBlue = mix(vec3(.022,.093,.319),vec3(.035,.196,.46),ga);
  bayBlue = mix(bayBlue,vec3(.079,.428,.56),sn);
  wc = mix(wc,bayBlue*sh,chart * (1.-.48*sn) * .83);${EBL ? '\n  float lkM = vWp.x > 527. && vWp.x < 536. && vWp.z > 823. && vWp.z < 833. ? m3dE.x : 0.; wc = mix(wc, mix(vec3(.022, .150, .092), vec3(.003, .016, .012), m3dS.x) * mix(1., .8, m3dS.w), lkM * (.86 + .1 * m3dS.x));   // (Lake Merritt: a darker green than the bay, by night nearly black)' : ''}
  vec2 gp = vWp.xz, gq = vec2(gp.x * 0.8 + gp.y * 0.6, gp.y * 0.8 - gp.x * 0.6); float px = length(fwidth(gp)) + 1e-6, calm = 1.0 - 0.55 * sn, gt = m3dG.x, fk = 0.0;
  vec2 sl = vec2(0.0), fs = vec2(0.0);
  if (m3dG.y > 0.5) {
    vec2 w2 = ${GLI ? 'm3dWf' : 'm3dWv'}(uNoise, gq.yx * vec2(1.0, 1.8) + 3.1, 2.1, -gt * vec2(0.006, 0.0018), px * 1.8), w3 = m3dWv(uNoise, gp * 1.3 + 7.7, 0.45, gt * vec2(0.01, 0.024), px * 1.3);
    sl = m3dWv(uNoise, gq * vec2(1.0, 2.6) + 1.7, 34.0, gt * vec2(0.0003, 0.001), px * 2.6) * 0.6 + m3dWv(uNoise, gq * vec2(1.0, 2.2), 9.0, gt * vec2(0.0012, 0.004), px * 2.2) * 0.7 + w2 * 0.8 + w3 * 0.9;
    fs = sl * 1.6 + w2 * 2.4 + w3 * 3.2;
    fk = 1.0 - smoothstep(0.012, 0.045, px * 1.3 / 0.45);
  }
  sl *= calm * ${GW.wave.toFixed(3)} * m3d_k2.x * .61;
  vec3 gN = normalize(vec3(-sl.x, 1.0, -sl.y)); normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x * 0.5, 1.0, -sl.y * 0.5)), 0.0)).xyz);
  float nv = clamp(dot(gN, gV), 0.0, 1.0), F = min(0.04 + 0.86 * pow(1.0 - nv, 4.0), 0.72) * (1.0 - sand) * (1.0 - 0.6 * m3d_k2.z * smoothstep(60.0, 400.0, cameraPosition.y));
  vec3 gR = reflect(-gV, gN); float ge = max(abs(gR.y), 0.05);
  vec3 sk = mix(m3d_hz, m3d_sm, smoothstep(0.0, 0.035, ge)); sk = mix(sk, m3d_zn, smoothstep(0.015, 0.16, ge));
  // The cloud bank and twilight band both end well below this reflection angle.
  if (ge < 0.22) { vec2 rh = normalize(gR.xz + 1e-5); float sb = max(dot(rh, m3d_bd.xy), 0.0), hb = smoothstep(0.0, 0.045, ge) * exp(-max(ge - 0.045, 0.0) * 13.0); sk = mix(sk, m3d_bc, clamp(pow(sb, 1.2) * hb * m3d_bd.z, 0.0, 1.0));   // (the twilight band, low on the sun's side, as the sky shows it)
    if (ge < 0.16) { float A = mod(atan(gR.x, -gR.z) * 57.29578 + 180.0 + gt * 0.015, 360.0), el = asin(ge) * 57.29578, top = ${SK.heaps ? 'm3dGtop(A, 1.0)' : 'm3dBbank(A)'};
    sk = mix(sk, m3d_cr, 0.35 * (1.0 - smoothstep(top * 0.2, top * 1.1 + 0.01, el)) * step(0.01, top)); } }
${EBL ? '  sk = mix(sk, dot(sk, vec3(.3, .59, .11)) * vec3(.30, .92, .66), .9 * lkM * m3dS.x);\n' : ''}  diffuseColor.rgb = mix(wc, c0, sand) * (1.0 - F);
  totalEmissiveRadiance += mix(sk, vec3(1.0,0.46,0.20), 0.62*m3d_k3.y*(1.0-m3dS.x)*(1.0-smoothstep(0.08,0.38,ge))) * F * 0.85;
  if (m3dG.y > 0.5 && cameraPosition.y < 65.0 && px < 0.25) {
    vec2 eye = normalize(gV.xz + vec2(0.00001)), across = vec2(-eye.y,eye.x);
    float face = clamp(gV.y / max(length(gV.xz),0.1),0.025,2.0);
    // short brush marks, fixed to the water so the scene stays coherent as the camera turns
    ${GLI ? `vec2 brush = m3dFree(uNoise, vec2(dot(gp,vec2(0.75,-0.66))*0.62,dot(gp,vec2(0.66,0.75))*2.4) + sl*0.48, gt * vec2(0.006,0.028), 1.0).ba;` : `vec2 brush = texture2D(uNoise, vec2(dot(gp,vec2(0.75,-0.66))*0.62,dot(gp,vec2(0.66,0.75))*2.4) + sl*0.48 + gt * vec2(0.006,0.028)).ba;`}
    float ripple = dot(sl,eye) + (brush.x-0.5)*0.17;
    float coast = (1.0 - smoothstep(0.065,0.24,px)) * (1.0-sand) * (1.0-smoothstep(18.0,65.0,cameraPosition.y));
    // Spread reflected light into short strokes and leave broad patches of open water.
    float sheen = smoothstep(.021,.072,ripple)*smoothstep(.33,.63,brush.y);
${GLI ? `    float sheen0 = sheen, gust = smoothstep(.30,.66,m3dBr(gp/vec2(5.3,3.9)+9.)*.55+m3dBr(gp/vec2(1.9,1.4)+29.)*.45); sheen *= .25+.9*gust;   // (gusts: broad uneven patches of broken water, calm ones between)
` : ''}    // Reuse the water's own short brush strokes, so the reflections stay put during a pan.
    if (m3d_k2.y>.001) {
      float shoal=smoothstep(.035,.40,sn);
      vec3 pools=texture2D(uNoise,gp*.035+.21).rgb;
      float reflection=smoothstep(.36,.74,pools.r);
      float flecks=smoothstep(.50,.79,brush.y+.49*ripple)*smoothstep(.38,.82,brush.x);
      float glimmer=(.09+.91*shoal)*(.055+.945*reflection)*coast*m3d_k2.y;
      vec3 tint=mix(vec3(.055,.167,.31),m3d_gc,smoothstep(.22,.59,sn));${EBL ? ' tint = mix(tint, vec3(.50, .27, .07), .85 * lkM);' : ''}
      totalEmissiveRadiance+=tint*glimmer*${GLI ? 'mix(.068*sheen0+.39*flecks, .014+.015*smoothstep(.25,.6,brush.y), uStk)' : '(.068*sheen+.39*flecks)'}*(.53+.47*pools.b);${GLI ? '   // (uStk: how much the last stage lays the lamps\' own light in the water this frame, js/map3d/post.js, each under its lamp: then only the shore\'s glow is left here, faint and plain; else as it was)' : ''}
    }
    totalEmissiveRadiance += vec3(.12,.33,.39)*sheen*coast*.29*m3d_k1.z*(1.-m3dS.x);
    float gl = smoothstep(0.058,0.098,ripple) * (0.2 + 0.8 * smoothstep(0.4,0.73,brush.y))${GLI ? ' * (.2+.9*gust)' : ''};
    totalEmissiveRadiance += vec3(1.0,0.96,0.81) * gl * coast * 0.39 * m3d_k1.z * (1.0-m3dS.x);
    vec2 sunRay=vec2(-.641,-.768);
    float track=abs(dot(across,sunRay)+(brush.y-.5)*.018+sl.x*.20);
    float glitter=(1.-smoothstep(.003,.047,track))*step(0.,-dot(eye,sunRay))*smoothstep(.40,.73,brush.x+ripple*2.3)*coast;
    totalEmissiveRadiance += vec3(1.,.47,.105)*glitter*1.28*m3d_k3.y*(1.-m3dS.x);
    if (distance(gp, vec2(395.0,816.0)) < 35.0) {
      vec2 axis = vec2(-0.05587,-0.99844);
      vec2 delta = gp - vec2(395.309,820.618);
      float band = 0.0;
      for(int j=0;j<2;j++){
        vec2 q = delta - axis * (8.967*float(j));
        // Contact at the waterline. Break the outer arcs into small, soft crests.
        float r=length(q*vec2(.75,1.19));
        float edge=r-.042*brush.y-.017*brush.x;
        float wake = (1.-smoothstep(0.,.037,abs(edge-.326)))+.6*(1.-smoothstep(0.,.032,abs(edge-.424)));
        diffuseColor.rgb*=1.-.51*(1.-smoothstep(.226,.47,r))*coast;
        totalEmissiveRadiance+=vec3(.59,.78,.75)*wake*coast*smoothstep(.41,.7,brush.x)*(1.-.91*m3dS.x);
        float reach = dot(q,eye), h = reach*face;
        float w = 0.30+clamp(h,0.0,3.5)*0.16;
        float side = abs(dot(q,across)+(brush.y-0.5)*w*1.45+sl.x*3.5);
        band += (1.0-smoothstep(0.02,w,side))*smoothstep(-0.12,0.07,h)*(1.0-smoothstep(1.3,3.15,h+ripple*4.0));
      }
      float streak = band * (0.07+0.93*smoothstep(0.47,0.72,brush.x+ripple*2.2)) * coast * (1.0-smoothstep(17.0,34.0,length(delta)));
      diffuseColor.rgb *= 1.0-0.40*streak;
      totalEmissiveRadiance = mix(totalEmissiveRadiance,vec3(0.32,0.052,0.018),streak*0.41*(1.0-m3dS.x));
      totalEmissiveRadiance += vec3(0.92,0.30,0.062)*streak*0.92*m3d_k2.y;
    }
  }
  ${FR ? FR.WATER : ''}${FRN ? 'if (m3dG.w + M3DFR > 0.0)' : 'if (m3dG.w > 0.0)'} {   // (NM: from above, with no horizon in the picture, the sea was one flat navy: the moon's sheen on it, in broad soft patches, more the flatter it is seen; and the town's light on the water along its shore)
    float patchy = m3dBr(gp / 14.0 + 3.0) * 0.6 + m3dBr(gp * vec2(1.0, 1.7) / 5.0 + 11.0) * 0.4, flat1 = 1.0 - smoothstep(0.12, 0.85, gV.y);
    totalEmissiveRadiance += ${FRN ? '(m3dG.w + M3DFR)' : 'm3dG.w'} * (1.0 - sand) * (1.0 - 0.7 * m3dS.y) * (vec3(0.012, 0.028, 0.080) * (${qn('nsh', 0.6).toFixed(3)} * (0.12 + 0.95 * flat1) * (0.75 + 0.5 * smoothstep(0.3, 0.7, patchy)))
      + vec3(0.85, 0.36, 0.52) * (${qn('nsg', 0.015).toFixed(4)} * smoothstep(0.25, 1.0, sn) * smoothstep(0.32, 0.85, m3dTownK(gp)))); }
  if (m3dG.y > 0.5) { float sd = max(dot(gR, uSun), 0.0), sg = max(dot(reflect(-gV, normalize(vec3(-fs.x, 1.0, -fs.y))), uSun), 0.0);
    totalEmissiveRadiance += min(uSunC * (pow(sd, 40.0) * 0.07 * clamp(0.5 + 8.0 * dot(sl, vec2(1.0, 0.7)), 0.0, 1.5) + pow(sg, 300.0) * 0.55 * fk), vec3(0.28)) * ${GW.glit.toFixed(3)} * m3d_k1.z * (1.0 - sand);
    if (m3d_k2.y > 0.001) {
      totalEmissiveRadiance+=vec3(.002,.014,.031)*m3d_k3.x*(1.-sand)*(.47+.53*sn);
    }
  }
}`;
  // G's foam: the line along the shore uneven in its strength and a little in its place, a fainter second line just off it, broken
  const FOAM_G = `{ float a1 = a + 0.03 * sin(vE.y * 1.9 + uT * 0.25) + 0.015 * sin(vE.y * 6.3), br = 0.5 + 0.5 * smoothstep(-0.3, 0.6, sin(vE.y * 2.9 + 1.7) * 0.6 + sin(vE.y * 7.7) * 0.4);
  float a2 = a + 0.06 * sin(vE.y * 2.3 - uT * 0.2) + 0.03 * sin(vE.y * 5.1), b2 = smoothstep(0.1, 0.6, sin(vE.y * 1.3 + 0.4) * 0.5 + sin(vE.y * 4.3) * 0.5);
  w = smoothstep(0.75, 0.8, a1) * (0.55 + 0.42 * br) + a * a * 0.14 + smoothstep(0.5, 0.53, a2) * (1.0 - smoothstep(0.57, 0.6, a2)) * 0.34 * b2; }`;

  // the fog bank (the sky, js/map3d/air.js fog): soft white, its thinner and lower parts a faint blue-violet, the upper sheets the whitest
  const FOGH = `uniform vec3 m3dP[${P_.length}];\n${PDEF}\n`, FOGU = { m3dP: { value: PC } };
  const FOG = 'gl_FragColor = vec4(uCol * mix(m3d_fsh, vec3(1.0), smoothstep(0.3, 0.85, n) * (0.5 + 0.5 * uA)), a * 0.67);';

  // a ferry's wake (js/map3d/air.js wakeMat): soft at its sides, a step fainter, so a wake whose boat is off the screen is not a straight pale wedge
  const WAKE = 'float m3dWw = 0.07 + max(0.0, -vP.x - 0.3) / 2.3 * 0.35; gl_FragColor = vec4(uCol, vA * vA * uK * 0.75 * (1.0 - smoothstep(0.3, 1.0, abs(vP.y) / m3dWw)));';

  // ---- G's fuller picture (full) ----
  // the walls' foot (shade): a short darker band where a house's walls meet the ground (fabric.js, its fragment), and a real building's (real.js, in its walls' block)
  const FABF0 = GK.shade ? 'if (vWin.z > 0.5) diffuseColor.rgb *= 0.56 + 0.44 * smoothstep(0.0, 0.065, vWin.y);' : '';
  // ---- the ground between the buildings (?m3d-ground: old, a, b) ----
  // Close in, a place's ground is a city's (paving, yards, parking; desert in Las Vegas) with a tint of the place's colour; with the distance the colour comes back, so the
  // patchwork of places still reads from afar. Only its broad soft washes are made here, from the shared brush, on the ground's own colour: no texture, no mesh and no draw
  // call. a: the place's colour, held back, over warm paving. b: paving by the streets and the buildings, green and earth in the blocks' middles where houses have yards, grey
  // parking on open lots. In js/map3d.js's ground shader, before its parks, its hills and its night. gSt: the distance from the middle of the nearest street, gYd: how much of a place's
  // blocks is yards, -1 where that is not known (js/map3d/fabric.js near); cores: the downtowns, no yards there: [x, z, radius]
  // rows: with the rows of houses (js/map3d/fabric.js) the yards behind them are green, as they are from the air, and stay so from far off, where the place's colour comes back round them
  const FAST = !/[?&]m3d-fast=old(?:&|$)/.test(location.search), GOWN = 'float gOwn = vColor.a > 0.988 ? smoothstep(0.05, 0.2, distance(normalize(vColor.rgb + 1e-4), normalize(uGdL + 1e-4))) : smoothstep(0.4, 0.9, vColor.a < 0.502 ? vColor.a * 2.0 : (vColor.a - 0.5) / 0.478);';   // (FAST: as js/map3d/far.js)
  const GROUND = (v, cores, rows) => v === 'old' ? '' : `
#ifdef USE_COLOR_ALPHA
  if (uGdK > 0.0) {
    vec2 gp = m3dWorld(-vViewPosition).xz; float gd = length(vViewPosition);${FAST ? ` // (not worked out where none of it is laid in the end, this pixel nor the three beside it: open land, a cliff, a place far off whose streets are not known)
    ${GOWN}
    float gq = max(step(2500.0, gp.x), gOwn * top * (step(0.0, gYd) + 1.0 - smoothstep(3.3, 5.3, log(gd + 1.0)))); if (gq + fwidth(gq) > 0.0) {` : ''}
    float g1 = m3dBr(gp / 3.7 + 3.0), g2 = m3dBr(gp / 1.27 + 21.0), g3 = m3dBr(gp / 0.41 + 47.0), gw = g1 * 0.45 + g2 * 0.4 + g3 * 0.15;
    // whose ground: a place's own (its alpha, js/map3d.js paintTile), and by its colour the low land painted towards a place's (js/map3d/coast.js); not sand, stone or the open land
    ${FAST ? '' : GOWN}
    vec3 own = diffuseColor.rgb; float oy = max(dot(own, vec3(0.3, 0.59, 0.11)), 1e-4);
    vec3 hue = clamp(own / oy, 0.0, 2.6), pave = vec3(0.355, 0.37, 0.37), sand = vec3(0.58, 0.515, 0.43);
    float lv = step(2500.0, gp.x), day = 1.0 - m3dS.x;
${v === 'a' ? `    vec3 gc = mix(pave, sand, lv) * (0.72 + 0.56 * gw);
    gc *= mix(vec3(1.0), hue, 0.50);
    float gk = 0.78 * (1.0 - smoothstep(3.3, 5.3, log(gd + 1.0)));` : `    float town = 0.0; ${FAST ? 'if (gYd < 0.0) { ' : ''}${cores.map(c => `{ vec2 t = (gp - vec2(${c[0].toFixed(1)}, ${c[1].toFixed(1)})) / ${c[2].toFixed(1)}; town = max(town, exp(-dot(t, t))); }`).join(' ')}${FAST ? ' }' : ''}
    float yd = gYd >= 0.0 ? gYd : 0.3 * (1.0 - town), mid = mix(gYd >= 0.0 ? 0.42 : 1.0, ${SFG ? 'smoothstep(mix(0.18, 0.150, spHill), mix(0.262, 0.182, spHill), gSt + 0.03 * (1.0 - spHill) * (g3 - 0.5)' : 'smoothstep(0.18, 0.262, gSt + 0.03 * (g3 - 0.5)'}${rows ? ' + 0.055 * smoothstep(2.9, 4.0, log(gd + 1.0)) * step(0.65, gYd)' : ''}), uGdS);
    float yard = mid * smoothstep(0.62 - yd, 0.86 - yd, 0.2 + 0.6 * gw), lot = mid, open = smoothstep(0.235, 0.28, gSt) * step(gSt, 1.0) * step(0.0, gYd) * uGdS * (1.0 - 1.1 * yd);   // (open: as far from a street as a block goes, where the streets are surveyed; mid: about the share of a block, until they are there)
    yard *= 1.0 - lv; lot *= (1.0 - yard) * max(0.85 * open, smoothstep(0.44, 0.60, g2 * 0.6 + g1 * 0.4)) * mix(1.0, 0.7, lv);
${GLI ? `    float lw = clamp(fwidth(gSt), 0.002, 0.03), lk = gPv * smoothstep(0.163 - lw, 0.163 + lw, gSt);   // (a paved place's lot, gPv: js/map3d/fabric.js near: one even sheet of asphalt from the sidewalk's edge in, not a patch by chance)
    yard *= 1.0 - gPv; lot = mix(lot, 1.15 * lk, gPv);
` : ''}    vec3 gc = mix(pave, mix(sand, vec3(0.475, 0.41, 0.33), smoothstep(0.35, 0.7, gw)), lv);
    gc = mix(gc, vec3(0.17, 0.187, 0.205), 0.8 * lot);
${rows ? `    float sf = step(0.0, gYd), gn = g3 * 0.5 + g1 * 0.5;${SFG ? ' gn = mix(gn, max(gn, 0.40), sf * smoothstep(0.24, 0.28, gSt));' : ''}   // (the last: a yard as deep in its block as this, in San Francisco (elsewhere no street is known), is an open lawn, and has none of the dry brown that stood on lawns as a stain; sf: San Francisco's places, where the rows stand)
    gc = mix(gc, mix(mix(vec3(0.28, 0.245, 0.16), vec3(0.185, 0.215, 0.085), sf), mix(vec3(0.12, 0.25, 0.10), vec3(0.070, 0.205, 0.066), sf), smoothstep(0.30 - 0.10 * sf, 0.52 - 0.06 * sf, gn)), yard * (0.92 + 0.03 * sf));${SFG ? ' gc = mix(gc, mix(uPkLawn, uPkDeep, 0.35) * 0.80, 0.85 * spHill * yard);' : ''}` : `    gc = mix(gc, mix(vec3(0.28, 0.245, 0.16), vec3(0.12, 0.25, 0.10), smoothstep(0.30, 0.52, g3 * 0.5 + g1 * 0.5)), yard * 0.92);`}
    gc *= ${GLI ? 'mix(0.90 + 0.22 * g2, 1.0, 0.8 * gPv)' : '0.90 + 0.22 * g2'};
    gc *= mix(vec3(1.0), hue, ${GLI ? '(1.0 - 0.6 * gPv) * ' : ''}mix(mix(0.23, 0.12, max(lot, yard)), 0.15, lv) + 0.34 * ${rows ? '(1.0 - 0.85 * yard * sf) * ' : ''}smoothstep(2.95, 4.0, log(gd + 1.0)));   // (the tint first, a few streets off, then the colour itself)
    float gk = 0.94 * (1.0 - smoothstep(3.3, 5.3, log(gd + 1.0)));${rows ? `
    gk = max(gk, 0.94 * yard * sf * (1.0 - smoothstep(4.5, 6.2, log(gd + 1.0))));   // (the yards hold out to where the whole city is in view)` : ''}`}
    gc *= mix(oy / max(dot(gc, vec3(0.3, 0.59, 0.11)), 1e-4), 1.0, day);   // (by night only the hue is its own: as dark as the place's was)
${LVV ? `    if (lv > 0.5) { gk = 1.0${LVB ? ` - ${LVWASH.toFixed(3)} * smoothstep(2.9, 4.3, log(gd + 1.0))` : ''}; vec3 g0 = mix(sand, vec3(0.475, 0.41, 0.33), smoothstep(0.35, 0.7, gw)); g0 = mix(g0, vec3(0.17, 0.187, 0.205), 0.15 * ${v === 'a' ? '0.0' : 'lot'} * (1.0 - smoothstep(14.0, 40.0, gd))) * (0.90 + 0.22 * g2);${LVB ? ' own *= mix(1.0, dot(g0, vec3(0.3, 0.59, 0.11)) / 0.46, 0.7 * uGdK);' : ''} gc = mix(g0 * vec3(0.105, 0.105, 0.16), g0, day);   // (Las Vegas: the desert's tan from far off too, not the places' colours; a lens or a filter still shows those, uGdK; ?m3d-valley=b: a faint wash of them from afar)
      float fe = vColor.a > 0.9795 && vColor.a < 0.987 ? (vColor.a - 0.981) / 0.004 : vColor.a > 0.5003 && vColor.a < 0.5016 ? (vColor.a - 0.5004) / 0.001 : -1.0; if (fe > -0.5) gk = 0.5 - 0.5 * clamp(fe, 0.0, 1.0); }   // (a place selected, pointed at or picked, js/map3d.js paintTile: half its own colour on its top, all of it on its edge and walls)
` : ''}    ${SFG ? 'gc = mix(gc, vec3(0.60, 0.50, 0.385) * (0.94 + 0.12 * g2), spSand * day); gOwn = mix(gOwn, 1.0, spSand * step(0.02, gOwn));\n    ' : ''}diffuseColor.rgb = mix(own, gc, gk * uGdK * gOwn * top);${FAST ? ' }' : ''}
  }
#endif
`;
  // ---- the beaches (js/map3d/coast.js sheets; ?m3d-shore=old without) ----
  // In js/map3d.js's ground shader, on the coast's mesh alone (uSand): a beach's surface, told by its colour's alpha (0.01 to 0.11 how far inland of the water's edge, to 0.18 how much
  // dune; vSnd: over none where no corner of the triangle is a beach's, as on a bank from a green top to its muddy foot, whose alpha only passes through). Broad soft tones; a dark wet strip along the water with the sky in it, an uneven line where the last wave turned; the dunes' grass, in patches
  const SAND = `
#ifdef USE_COLOR_ALPHA
  if (uSand > 0.5 && vSnd > 0.0 && vColor.a > 0.004 && vColor.a < 0.25) {
    vec3 sw = m3dWorld(-vViewPosition); vec2 sp = sw.xz; float su = min((vColor.a - 0.01) / 0.10, 1.0), sg = clamp((vColor.a - 0.11) / 0.07, 0.0, 1.0);
    float s1 = m3dBr(sp / 2.7 + 5.0), s2 = m3dBr(sp / 0.74 + 13.0), s3 = m3dBr(sp / 0.21 + 31.0), nearK = 1.0 - smoothstep(9.0, 26.0, length(vViewPosition));
    vec3 dry = ${v3('#b8b7b9')} * mix(0.50, 1.0, smoothstep(0.30, 0.42, dot(vColor.rgb, vec3(0.3, 0.59, 0.11))));   // (a grey tan under the sun's own warmth; a dark beach: js/map3d/coast.js SHEETD)
    float day = 1.0 - m3dS.x, oy = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    dry = mix(diffuseColor.rgb, dry, day);
    dry *= 0.84 + 0.32 * (s1 * 0.6 + s2 * 0.4) + (s3 - 0.5) * 0.07 * nearK;
    dry = mix(dry, dry * vec3(1.02, 0.99, 0.95), smoothstep(0.4, 0.7, s2));
    float e = su + (s2 - 0.5) * 0.10 + (s3 - 0.5) * 0.03, wet = 1.0 - smoothstep(0.13, 0.21, e), damp = 1.0 - smoothstep(0.20, 0.42, e);
    dry *= 1.0 - 0.13 * damp; dry *= 1.0 - 0.16 * (smoothstep(0.27, 0.30, e) - smoothstep(0.30, 0.345, e)) * smoothstep(0.35, 0.6, s3) * nearK;   // (the tide's line of weed, broken)
    vec3 wc = dry * vec3(0.60, 0.565, 0.545);
    vec3 sv = normalize(cameraPosition - sw); float gz = pow(1.0 - clamp(sv.y, 0.0, 1.0), 2.5) * wet * (1.0 - smoothstep(0.02, 0.17, e));
    diffuseColor.rgb = mix(dry, wc, wet) * (1.0 - 0.5 * gz); totalEmissiveRadiance += mix(m3d_sm, m3d_zn, 0.35) * gz * 0.42;   // (the sky in the wet sand, the lower it is seen)
    float s4 = mix(0.5, m3dBr(sp / 0.075 + 17.0), nearK), gr = smoothstep(0.62, 0.74, sg * 0.62 + s3 * 0.34 + (s4 - 0.5) * 0.70 + 0.10) * smoothstep(0.10, 0.35, sg);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.155, 0.215, 0.075), vec3(0.33, 0.33, 0.15), smoothstep(0.3, 0.75, s3 * 0.5 + s4 * 0.5)) * mix(oy, 1.0, day), 0.88 * gr);
  }
#endif
`;
  // The surf (js/map3d/coast.js surf), on a see-through sheet over the shallows. vSf: how far out from the water's edge, how far along the shore, how open the sea is (0 the bay, 1 the
  // ocean, 2 a rock's white water). The water pale over the sand; a lacy edge of foam; off an open shore up to three lines of breakers, broken along their length, steep on the
  // land's side and trailing foam behind. uSfT: the ambient motion's seconds: it stands still when that does
  const SURF = `
{ float sd = vSf.x, so = clamp(vSf.z, 0.0, 1.0), rk = step(1.5, vSf.z), t = uSfT;
  vec4 a1 = texture2D(uSfN, vSp / 3.1), a2 = texture2D(uSfN, vSp / 0.92 + 0.37), a3 = texture2D(uSfN, vec2(vSf.y / 5.3, 0.31)), a4 = texture2D(uSfN, vec2(vSf.y / 1.7, 0.73));
  float lace = smoothstep(0.42, 0.60, a2.b * 0.65 + a1.a * 0.35), sw = 0.016 * sin(t * 0.5 + vSf.y * 0.9);
  float e0 = mix(0.035, 0.085, so) + (a4.b - 0.5) * mix(0.08, 0.26, so) + sw, w0 = mix(0.022, 0.045, so);
  float fz = a2.b * 0.55 + texture2D(uSfN, vSp / 0.37 + 0.11).a * 0.45, foam = (1.0 - smoothstep(w0 * 0.3, w0 * 1.25, abs(sd - e0) + (fz - 0.5) * w0)) * mix(0.75, 0.95, so);            // the edge of the last wave
  foam = max(foam, step(sd, e0) * smoothstep(0.47, 0.62, fz) * 0.6 * so);
  if (so > 0.05 && rk < 0.5) { float bend = (texture2D(uSfN, vec2(vSf.y / 11.0, 0.12)).a - 0.5) * 0.45 + (a3.b - 0.5) * 0.16;
    for (int i = 0; i < 3; i++) { float q = float(i);
      vec4 b1 = texture2D(uSfN, vec2(vSf.y / 6.0 + q * 0.29, 0.12 + q * 0.23));
      float c = 0.24 + q * 0.34 + bend + (a4.a - 0.5) * 0.10 - 0.035 * sin(t * 0.33 + q * 2.1), on = smoothstep(0.38 + q * 0.03, 0.56 + q * 0.03, b1.b) * so;
      float wd = (0.30 - 0.05 * q) * (0.35 + 0.65 * on), x = (sd - c) / wd + (fz - 0.5) * 0.22;                          // (0 at its front, towards the land; 1 where its foam ends)
      float front = smoothstep(-0.05, 0.05, x), crest = front * (1.0 - smoothstep(0.10, 0.34, x)), trail = front * (1.0 - smoothstep(0.35, 1.25, x)) * smoothstep(0.36 + 0.16 * x, 0.56 + 0.16 * x, fz);
      foam = max(foam, smoothstep(0.05, 0.45, on) * max(crest, trail * 0.85)); } }
  if (rk > 0.5) foam = max((1.0 - smoothstep(0.02, 0.10, sd + (a2.b - 0.5) * 0.12)), (1.0 - smoothstep(0.0, 0.24, sd)) * lace * 0.8);
  float tint = smoothstep(-0.05, 0.05, sd) * (1.0 - smoothstep(0.0, mix(0.32, 0.95, so), sd)) * mix(0.42, 0.55, so) * (1.0 - rk), day = 1.0 - m3dS.x;
  float al = max(foam, tint);
  diffuseColor.rgb = mix(vec3(0.36, 0.76, 0.72), vec3(0.90, 0.95, 0.95), clamp(foam / max(al, 0.001), 0.0, 1.0) * smoothstep(0.0, 0.5, foam));
  diffuseColor.a = al * smoothstep(-0.004, 0.03, sd + rk) * vSf.w * uSfK * mix(0.75, 1.0, day); if (diffuseColor.a < 0.004) discard; }`;
  // the night's middle distances (NM): the ground of a place, in js/map3d.js's ground shader after its parks and hills (top, parkZone, hill are that shader's)
  // A few places of San Francisco's ground put right by hand, in js/map3d.js's ground shader before the calmer ground and the parks (map units; ?m3d-sfglitch=old without):
  // spHill: the hills from Twin Peaks to Glen Park, whose streets wind and whose houses stand back: their yards begin at the pavement's edge, not after a grey strip that turned
  //   blue in the shade, and are nearer the lawns' green. spLawn: Pioneer Park whole, where the stub of a road's pavement stuck in its lawn. spNo: no lawn: on Rincon Park's walk
  //   along the bay, whose edge was the grass's own torn one, and under the Cliff House. spSand: the strip between the Great Highway and the beach there, sand and not flat green.
  // None of them told by its colour, for a lens or the night paints it anew, nor by a height that a selected place's lift changes.
  // Two scraps of the ground's own mesh that stand in the water are left out: the low skirts on both sides of Fort Point, flat cream slabs with straight sides (a small beach stays between the two bluffs), and a post in the mouth of the Marina's harbor
  const SPOTS = !SFG ? '' : `
float spHill = 0., spLawn = 0., spNo = 0., spSand = 0., spPave = 0., spTar = 0., spHaze = 0.;
{ vec3 sw = m3dWorld(-vViewPosition); vec2 sp = sw.xz; float sy = sw.y / uPkVex;
  if (sp.x > 393. && sp.x < 452. && sp.y > 822. && sp.y < 892.) {
    if (sp.y > 822.9 && sp.y < 826. && (hillN.y > .5 || uSpLift < .01) && (sp.x > 393.4 && sp.x < 395.5 && sy < .075 && (sp.x < 395.05 || sp.y > 823.4) || sp.x > 396.2 && sp.x < 398.5 && sy < .05 && (sp.x > 396.62 || length(sp - vec2(396.705, 823.637)) < .35))) discard;   // (with the Presidio selected, uSpLift, its headland stands .25 higher and keeps its walls down to the water, hillN; the slabs lie where they lay and stay out)
    { vec2 a = sp - vec2(418.238, 825.64), b = vec2(.068, .50); if (length(a - b * clamp(dot(a, b) / dot(b, b), 0., 1.)) < .044 && (sp.y < 826.02 - (sp.x - 418.29) * .14 || SP_COAST && sp.y < 826.08)) discard; }   // (up to the quay's edge, and what of it lies on the quay, the coast's own mesh: SP_COAST, js/map3d.js)
    spHill = smoothstep(409., 411., sp.x) * (1. - smoothstep(425., 427., sp.x)) * smoothstep(867., 869., sp.y) * (1. - smoothstep(888., 890., sp.y));
    spLawn = step(438.9, sp.x) * step(sp.x, 439.6) * step(829.2, sp.y) * step(sp.y, 830.12);
    { vec2 a = sp - vec2(439.062, 829.63), b = vec2(.062, .22); spLawn = max(spLawn, 2. * (1. - smoothstep(.05, .06, length(a - b * clamp(dot(a, b) / dot(b, b), 0., 1.))))); }   // (and the notch between the two pieces of it filled)
    if (sp.x > 440.4 && sp.x < 442.0 && sp.y > 830.0 && sp.y < 832.0 && gYd > 0.) { gYd = 0.; spPave = 1.; }   // (spPave: paving over the whole of it; a lone worm of a yard on the paving below Telegraph Hill)
    if (sp.x > 449.9 && sp.y > 850.6 && sp.y < 851.6) { float l = min(min(spSeg(sp, vec2(450.02, 851.41), vec2(450.267, 851.234)), spSeg(sp, vec2(450.267, 851.234), vec2(450.459, 851.118))), min(spSeg(sp, vec2(450.459, 851.118), vec2(450.600, 850.936)), spSeg(sp, vec2(450.600, 850.936), vec2(450.712, 850.804)))); spTar = 1. - smoothstep(.032, .038, l); }   // (spTar: asphalt as js/map3d/lots.js has it, in the seam of the ballpark's car park, whose two parts lie at two heights)
    if (sp.x > 448.7 && sp.y > 837.3 && sp.y < 839.5) { vec2 a = sp.y < 838.52 ? vec2(449.312, 837.967) : vec2(449.795, 838.52), n = sp.y < 838.52 ? vec2(.731, -.682) : vec2(.918, -.396); spNo = smoothstep(-.008, .008, dot(sp - a, n)); }
  }
  if (sp.x > 372.9 && sp.x < 375. && sp.y > 848.6 && sp.y < 853.5) { float e = sp.y < 850.7 ? min(373.62 + (sp.y - 848.7) * .57, 373.54 + (sp.y - 848.8) * .9) : 374.76; spNo = spSand = (1. - smoothstep(e - .03, e + .03, sp.x)) * smoothstep(848.6, 848.8, sp.y) * (1. - smoothstep(853.2, 853.5, sp.y)); }
  if (sp.x > 505. && sp.x < 534. && sp.y > 718. && sp.y < 742.) { float d = length(vViewPosition);   // (spHaze: the end of a place's block on the hills over El Cerrito: from across the bay, a low look from some 14 km off, its wall stood on the skyline as a dark block with a straight-cut end. There the haze of the horizon takes it, more and more towards its end; nearer or from higher up nothing of it changes)
    spHaze = .9 * smoothstep(507., 527., sp.x) * smoothstep(1.2, 2.6, sy) * smoothstep(80., 125., d) * (1. - smoothstep(.045, .085, (cameraPosition.y - sw.y) / d)); }
}
`;
  const NGROUND = `
  if (m3dG.z > 0.0) {
    vec3 nc = diffuseColor.rgb; float ny = max(dot(nc, vec3(0.3, 0.59, 0.11)), 1e-4); vec3 hue = max(mix(vec3(1.0), nc / ny, ${qn('nsat', 1.15).toFixed(3)}), 0.0);
    float park = max(parkZone, smoothstep(1.12, 1.5, nc.g / max(max(nc.r, nc.b), 1e-4)) * 0.8);
    vec3 deep = hue * (${qn('ngy', 0.016).toFixed(4)} + ${qn('ngk', 0.085).toFixed(3)} * ny) * vec3(0.92, 0.94, 1.40) * mix(1.0, 1.15, park) * mix(0.85, 1.0, top);
    diffuseColor.rgb = mix(nc, deep, m3dG.z);
#ifdef USE_COLOR_ALPHA
    // the light of the streets: on the ground between the houses, warm with something of the place's own colour, a little uneven over a few blocks
    totalEmissiveRadiance += mix(vec3(1.0, 0.45, 0.14), hue * vec3(0.66, 0.60, 0.70), ${PO ? '0.120' : qn('nmix', 0.45).toFixed(3)}) * (${qn('nst', 0.085).toFixed(4)} * (0.45 + 0.75 * smoothstep(0.15, 0.85, m3dBr(hill.xz / 4.2 + 5.0))) * m3dTownK(hill.xz) * (1.0 - park) * top * ${PO ? 'max(m3dG.w, 0.9 * m3dG.z)' : 'm3dG.w'});   // (w, not z: close in the streets are drawn themselves, and keep their own blue under the lit windows)
#endif
  }
`;
  // the same light where the ground knows its streets (js/map3d/fabric.js streets, d: how far from the middle of the nearest): the lamps' pools along them, so a district from
  // above is a lit grid with its yards dark; out as a street comes under a few pixels, and easing out close in, where the streets are drawn themselves
  const NSTREET = `
      float nlit = m3dG.w * smoothstep(8.0, 42.0, length(vViewPosition)) * (1.0 - smoothstep(0.05, 0.16, fwidth(d))) * (1.0 - parkZone) * occupied;
      if (nlit > 0.0) { float npl = m3dPool(hill.xz, length(vViewPosition)); vec2 gl1 = vec2(exp(-d * d * 90.0), exp(-d * d * 16.0));
        totalEmissiveRadiance *= 1.0 - 0.55 * nlit * (1.0 - gl1.y);
        totalEmissiveRadiance += mix(vec3(1.0, 0.46, 0.14), clamp(diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 1e-4), 0.0, 2.5) * 0.55, 0.3 * m3dG.w) * (${qn('nsl', 0.12).toFixed(4)} * nlit * (0.35 + 0.65 * m3dTownK(hill.xz)) * (0.25 + npl) * (0.75 * gl1.x + 0.25 * gl1.y)); }
`;
  // a house (js/map3d/fabric.js, after its own colours): its walls and roof as deep as the ground, a moonlit breath more on the roof; the street's lamps on its foot
  const NHOUSE = `if (m3dG.z > 0.0) { float hy = max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 1e-4), rf = 1.0 - step(0.5, vWin.z);
  vec3 hc = mix(vec3(1.0), diffuseColor.rgb / hy, 0.72) * (0.022 + 0.26 * hy) * mix(vec3(0.80, 0.82, 1.15), vec3(0.84, 0.94, 1.52), rf);
  diffuseColor.rgb = mix(diffuseColor.rgb, hc, m3dG.z);
  totalEmissiveRadiance += vec3(1.0, 0.47, 0.16) * (${qn('nhf', 0.085).toFixed(4)} * (1.0 - rf) * (1.0 - smoothstep(0.0, 0.11, vWin.y)) * m3dG.z); }`;
  // any building, once its colours and its lights are known: from afar its windows are under a pixel, and their mean, a cream wall beside a black roof, was the
  // noise of the view. There the walls are deeper, their light a fuller colour, and whole blocks bright or quiet together as their streets are (m3dPool)
  const NFAR = `
#ifdef PAINT_BUILDING
  if (m3dG.w > 0.0) { float far = m3dG.w * smoothstep(30.0, 70.0, length(vViewPosition)), el = dot(totalEmissiveRadiance, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(${qn('nfd', 0.55).toFixed(3)}) * vec3(0.92, 0.95, 1.15), far);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, max(mix(vec3(el), totalEmissiveRadiance, 1.5), 0.0) * (${qn('nfe', 0.42).toFixed(3)} * (0.35 + m3dPool(m3dWorld(-vViewPosition).xz, 200.0))), far); }
#endif
`;
  // a real building (js/map3d/real.js, after its own colours): from afar its roof is what is seen of it, and a black one is pepper: there it takes its place's hue under the moon, one quiet tone to a block
  const NREAL = `if (m3dG.w > 0.0 && m3dKd < 0.5) { float hy = max(dot(vFab.rgb, vec3(0.3, 0.59, 0.11)), 1e-4), far = m3dG.w * smoothstep(26.0, 64.0, length(vViewPosition));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(1.0), vFab.rgb / hy, 0.85) * vec3(0.92, 1.0, 1.65) * (${qn('nrf', 0.075).toFixed(4)} * (0.75 + 0.5 * fract(m3dFt * 37.43))), ${qn('nrk', 0.8).toFixed(3)} * far); }`;
  // the freeways, their flat ribbons (x: across, -1 to 1) and their decks: asphalt, not blue, with one soft warm stream of lamps and traffic down the middle, uneven along the way
  // (kf: where the ribbon is under js/map3d/far.js's night, whose stream also runs where the road thins out)
  const NROAD = (x, p, k, out, kf) => (FRN ? FR.NROAD(x, p, kf || k, out) : '') + `if (m3dG.z > 0.0) { float rx = ${x}; vec2 rp = ${p}; float rn = m3dBr(rp / 1.5) * 0.6 + m3dBr(rp / 0.5 + 9.0) * 0.4;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.026, 0.024, 0.046), m3dG.z * ${k}); ${out} += vec3(1.0, 0.46, 0.15) * (${qn('nrd', 0.14).toFixed(3)} * m3dG.z * ${k} * (0.35 + 1.0 * smoothstep(0.32, 0.68, rn)) * exp(-rx * rx * 3.2)); }
`;
  // ---- the walls of the Las Vegas Strip (js/map3d/icons-lv2.js; ?m3d-vegas=old none of it is asked for) ----
  // More kinds of wall for js/map3d.js's builtMat, as its twFace: k 7 glass under floor lines and mullions, its own colour kept (a black one stays black); 8 rows of
  // punched windows in stone; 9 tall windows with round heads, a cell the height of the row; 10 an arcade, a cell an arch; 11 piers with deep bays between; 12 a low
  // hall's wall, a cell its height: a lit shopfront under pilasters and a cornice; 13 spray, white in any light; 14 gold glass between broad pale piers; 15 a screen; 16 glass under level lines; 17 the Sphere's lamps; 18 glass in a white grid; 19 rows of round studs.
  // c: the wall's own cells; lit: what is left of the window texture's light (none: the lit windows are made here). Every line goes over to its even tone before it is under a pixel
  const LVG = FRN && window.M3D.glow || null, LVFACE = `
float lvB(float f, float a, float b, float w) { float e = min(w, 0.3) + 0.0001; return mix(b - a, smoothstep(a - e, a + e, f) * (1.0 - smoothstep(b - e, b + e, f)), 1.0 - clamp(w * 1.7 - 0.2, 0.0, 1.0)); }
float lvArch(vec2 f, vec2 w, float a, float y0, float y1, float ar) { float sp = y1 - a / ar, e = max(w.x, w.y * ar) * 0.7 + 1e-4, dx = abs(f.x - 0.5), d = f.y > sp ? length(vec2(dx, (f.y - sp) * ar)) - a : dx - a;
  return mix((1.0 - smoothstep(-e, e, d)) * smoothstep(y0 - w.y, y0 + w.y, f.y), 2.0 * a * (y1 - y0 - 0.2 * a / ar), smoothstep(0.35, 0.9, w.x)); }
void lvFace(float k, vec2 c, vec3 N, vec3 V, vec3 L, float wy, float gl, inout vec3 col, inout vec3 em, inout float lit) {
  vec2 f = fract(c), w = fwidth(c); float night = m3dS.x, day = 1.0 - night, n = 1.0 - smoothstep(0.25, 0.8, max(w.x, w.y)), s = dot(normalize(N.xz + 1e-5), normalize(L.xz + 1e-5)), y = wy - 0.7, yf = clamp(y / 1.9, 0.0, 1.0), lum = dot(col, vec3(0.3, 0.59, 0.11));
  vec3 base = col, glow = vec3(0.0); float win = 0.0, on = 0.42; vec2 id = floor(c); lit = 0.0;
  vec3 pane = mix(vec3(0.045, 0.085, 0.14), vec3(0.15, 0.25, 0.36), clamp(0.25 + 0.5 * m3dH(id + 3.0) * n + 0.35 * yf, 0.0, 1.0)); pane = mix(pane, vec3(0.40, 0.24, 0.17), 0.45 * smoothstep(0.0, 0.32, m3d_k3.y) * clamp(0.5 + 0.5 * s, 0.0, 1.0));
  if (k < 7.5) {
    vec4 g = m3dGlass(N, V, L, vec2(c.x * 0.045, y), 2.0, 0.55, w.y * 0.035, base); float dark = 1.0 - smoothstep(0.02, 0.10, lum);
    col = base * mix(0.62, 1.06, yf) * (1.0 + 0.26 * (m3dH(id) - 0.5) * n); col = mix(col, g.rgb, g.a * mix(0.62, 0.30, dark) * (0.35 + 0.65 * day));
    float fl = lvB(f.y, 0.0, 0.17, w.y), mu = lvB(f.x, 0.0, 0.10, w.x); vec3 bar = mix(base * 0.42, vec3(0.50, 0.53, 0.56) * (0.35 + 0.65 * day), dark * 0.75);
    col = mix(col, bar, clamp(mix(0.62, 0.36, dark) * max(fl, 0.75 * mu), 0.0, 1.0)); win = lvB(f.x, 0.14, 0.94, w.x) * lvB(f.y, 0.28, 0.88, w.y); on = 0.40; em += day * col * 0.10; }
  else if (k < 8.5) { float x = lvB(f.x, 0.22, 0.78, w.x), g = x * lvB(f.y, 0.22, 0.76, w.y), bay = lvB(fract(c.x / 4.0), 0.0, 0.10, w.x / 4.0); win = g;
    col = mix(base, mix(base * 0.35, pane, 0.4 + 0.6 * day), 0.86 * g); col *= 1.0 + day * n * (0.16 * x * lvB(f.y, 0.10, 0.22, w.y) - 0.30 * x * lvB(f.y, 0.66, 0.76, w.y)); col = mix(col, base * 1.10, 0.75 * bay); win *= 1.0 - bay; }
  else if (k < 9.5) { win = lvArch(f, w, 0.27, 0.05, 0.93, 6.0); float fl = lvB(fract(f.y * 9.0), 0.0, 0.20, w.y * 9.0), rim = lvArch(f, w, 0.35, 0.02, 0.96, 6.0) - win; pane = mix(vec3(0.03, 0.09, 0.20), vec3(0.10, 0.27, 0.46), 0.3 + 0.7 * yf);
    col = mix(base, mix(base, vec3(0.86, 0.84, 0.80) * (0.3 + 0.7 * day), 0.75), clamp(rim, 0.0, 1.0)); col = mix(col, mix(pane, base * 0.75, 0.55 * fl), win * (0.4 + 0.6 * day) + win * night * 0.5); id.y = id.y * 9.0 + floor(f.y * 9.0); win *= 1.0 - fl; on = 0.5; }
  else if (k < 10.5) { win = lvArch(f, w, 0.31, 0.04, 0.80, 1.7); float rim = lvArch(f, w, 0.40, 0.0, 0.90, 1.7) - win; col = mix(base, base * 1.12, clamp(rim, 0.0, 1.0)); col = mix(col, mix(pane, base * 0.35, 0.45), win * 0.88); col *= 1.0 - 0.18 * lvB(f.y, 0.90, 0.95, w.y); on = 0.95; }
  else if (k < 11.5) { float bay = lvB(f.x, 0.30, 0.92, w.x), fl = lvB(f.y, 0.0, 0.26, w.y); win = bay * (1.0 - fl); col = mix(base, mix(mix(base * 0.30, pane, 0.75), base * 0.72, 0.62 * fl), 0.86 * bay); col *= 1.0 - 0.22 * day * lvB(f.x, 0.24, 0.32, w.x); }
  else if (k < 12.5) { float below = step(c.y, 0.0); f.y = c.y; float pil = lvB(f.x, 0.0, 0.16, w.x), glass = (1.0 - pil) * (1.0 - below) * (1.0 - smoothstep(0.36, 0.38, f.y)) * smoothstep(0.02, 0.04, f.y), head = smoothstep(0.86, 0.88, f.y), sh = lvB(f.y, 0.80, 0.87, w.y), aw = (1.0 - pil) * lvB(f.y, 0.38, 0.45, w.y);
    col = base * (0.94 + 0.10 * pil + 0.10 * head); col *= 1.0 - 0.28 * sh - 0.16 * (1.0 - pil) * smoothstep(0.45, 0.5, f.y) * (1.0 - smoothstep(0.72, 0.78, f.y)); col = mix(col, pane, 0.80 * glass); col = mix(col, base * vec3(0.62, 0.46, 0.38), 0.65 * aw); win = glass; id.y = 1.0; on = 0.85; }
  else if (k < 13.5) {   // spray: white, thinning to drops at its edge and its top (drops: cells of its own surface, so they stand still)
    float hh = clamp(c.y / 5.0, 0.0, 1.0), id1 = floor(c.x), fx = abs(f.x - 0.5) * 2.0, top = 0.74 + 0.26 * m3dH(vec2(id1, 5.0)), jet = (1.0 - smoothstep(0.30, 0.75, fx)) * (1.0 - smoothstep(top - 0.16, top, hh)), mist = 0.88 * (1.0 - smoothstep(0.10, 1.0, hh));
    float dn = max(jet * (1.0 - 0.35 * hh), mist), dr = m3dH(floor(vec2(c.x * 7.0, c.y * 11.0)) + 7.0); if (dr > dn + 0.10) discard;
    float st = 0.35 + 0.65 * jet; col = mix(vec3(0.52, 0.66, 0.76), vec3(0.70, 0.76, 0.80), st); em += vec3(0.78, 0.90, 0.98) * day * (0.42 + 0.10 * st); glow = mix(vec3(0.26, 0.50, 0.86), vec3(0.86, 0.94, 1.0), clamp(0.15 + 0.5 * st + 0.5 * hh, 0.0, 1.0)); em += glow * night * gl * (0.55 + 0.45 * st); }
  else if (k < 14.5) { float pier = lvB(f.x, 0.0, 0.26, w.x), fl = lvB(f.y, 0.0, 0.22, w.y); vec4 g = m3dGlass(N, V, L, vec2(c.x * 0.045, y), 2.0, 0.55, w.y * 0.035, base);
    col = base * mix(0.60, 1.08, yf); col = mix(col, g.rgb, g.a * 0.34 * day); col = mix(col, base * 0.45, 0.5 * fl); col = mix(col, vec3(0.80, 0.70, 0.50) * (0.22 + 0.78 * day), 0.85 * pier); win = (1.0 - pier) * (1.0 - fl); em += day * col * 0.10; }
  else if (k > 18.5) { vec2 q = c; float od = mod(floor(q.y), 2.0); q.x += 0.5 * od; vec2 g = fract(q) - 0.5; float ww = max(w.x, w.y), d = length(g), e = max(ww, 0.02), disc = mix(1.0 - smoothstep(0.40 - e, 0.40 + e, d), 0.50, smoothstep(0.2, 0.6, ww)), near = 1.0 - smoothstep(0.15, 0.5, ww);   // round studs of polished metal in rows, a light over each by night, in the wall's own night colour
    vec3 st = mix(vec3(0.62, 0.66, 0.72), vec3(0.86, 0.88, 0.90), clamp(0.5 + (g.y * 1.4 - g.x * 0.5) * near, 0.0, 1.0)); col = mix(base * 0.62, st * (0.25 + 0.75 * day), disc); em += night * gl * base * (0.35 + 1.5 * disc); em += day * col * 0.06; }
  else if (k > 17.5) {   // glass in a pale frame: a white upright and a white floor line round every pane, the glass its own colour, as deep as it is
    float fr = 1.0 - (1.0 - lvB(f.x, 0.0, 0.17, w.x)) * (1.0 - lvB(f.y, 0.0, 0.22, w.y)); vec4 g = m3dGlass(N, V, L, vec2(c.x * 0.045, y), 2.0, 0.55, w.y * 0.035, base);
    col = base * mix(0.62, 1.10, yf) * (1.0 + 0.22 * (m3dH(id) - 0.5) * n); col = mix(col, g.rgb, g.a * 0.42 * (0.35 + 0.65 * day)); em += day * col * 0.08 * (1.0 - fr); col = mix(col, vec3(0.80, 0.78, 0.74) * (0.24 + 0.76 * day), 0.92 * fr); win = 1.0 - fr; on = 0.42; }
  else if (k > 16.5) {   // the Sphere's skin: its own colours on a lattice of triangles, in rows of round lamps (they melt together with the distance)
    float t1 = lvB(fract((c.x + c.y) * 0.5), 0.0, 0.07, (w.x + w.y) * 0.5), t2 = lvB(fract((c.x - c.y) * 0.5), 0.0, 0.07, (w.x + w.y) * 0.5), rw = lvB(f.y, 0.0, 0.10, w.y), lat = clamp(max(max(t1, t2), 0.7 * rw), 0.0, 1.0);
    vec2 d2 = abs(fract(c * vec2(5.0, 5.0)) - 0.5); float dt = mix(1.0 - smoothstep(0.20, 0.42, length(d2)), 0.55, smoothstep(0.12, 0.45, max(w.x, w.y) * 5.0)); vec3 p = base;
    col = mix(p * 0.62, vec3(0.16, 0.18, 0.22), 0.45 * lat + 0.10); em += p * (0.62 + 0.70 * dt) * (1.0 - 0.45 * lat) * (0.42 * day + 1.15 * night);${LVF ? ' em += day * col * (0.34 + 0.62 * clamp(0.5 + 0.6 * dot(N, normalize(L)), 0.0, 1.0)); col *= 0.04;' : ''} }   // (a lit screen shows no shadow that falls on it: its light is its own, with a soft form; ?m3d-lvfix=old as before)
  else if (k > 15.5) {   // glass under level lines: pale ones on bronze and on silver, green ones on the green (which glow by night)
    float ln = lvB(f.y, 0.0, 0.17, w.y), mu = lvB(f.x, 0.0, 0.08, w.x), gr = step(max(base.r, base.b) * 1.2, base.g), wm = smoothstep(0.015, 0.09, base.r - base.b); vec4 g = m3dGlass(N, V, L, vec2(c.x * 0.045, y), 2.0, 0.55, w.y * 0.035, base);
    col = base * mix(0.55, 1.12, yf) * (1.0 + 0.16 * (m3dH(id) - 0.5) * n); col = mix(col, g.rgb, g.a * 0.46 * (0.35 + 0.65 * day)); col *= 1.0 - 0.22 * mu;
    vec3 lc = mix(mix(vec3(0.72, 0.75, 0.78), vec3(0.74, 0.62, 0.44), wm), base * 1.75 + 0.02, gr); col = mix(col, lc * (0.20 + 0.80 * day), mix(0.72, 0.80, wm) * ln); em += day * col * 0.08;
    em += night * gl * ln * mix(mix(vec3(0.05, 0.06, 0.08), vec3(0.20, 0.11, 0.04), wm), vec3(0.02, 0.62, 0.24), gr) + night * gl * gr * (1.0 - ln) * vec3(0.004, 0.10, 0.04); win = (1.0 - ln) * lvB(f.x, 0.10, 0.94, w.x); on = mix(0.30, 0.07, gr); }   // (the green: floodlit by night, few rooms showing)
  else { vec2 q = c * vec2(1.0, 1.0); float a = m3dBr(q * 0.55 + 5.0), b = m3dBr(q.yx * 0.8 + 31.0); vec3 p = mix(mix(vec3(0.90, 0.10, 0.34), vec3(0.98, 0.56, 0.10), smoothstep(0.35, 0.6, a)), mix(vec3(0.10, 0.28, 0.86), vec3(0.08, 0.72, 0.78), smoothstep(0.4, 0.6, a)), smoothstep(0.42, 0.55, b));
    col = p * 0.62; em += p * (0.30 * day + 1.5 * night * gl); }
  if (k < 12.5 || k > 13.5 && k < 16.5 || k > 17.5 && k < 18.5) { if (k < 14.5 || k > 15.5) { float hs = m3dH(id * 1.37 + 11.0), h2 = m3dH(id * 2.11 + 5.0), lv = mix(on * 0.52, step(1.0 - on, hs) * mix(0.30, 1.0, h2), n);
    ${LVG ? LVG.LVPANE : 'em += (h2 > 0.84 ? vec3(0.80, 0.88, 1.0) : vec3(1.0, 0.60, 0.24)) * (win * lv * gl * night * 0.80);'} }
    col = mix(col, m3dForm(col, N, L, y, clamp(yf * 1.3, 0.0, 1.0)), k < 7.5 || k > 13.5 ? 0.45 : 1.0); if (k > 7.5 && k < 13.5) em += base * day * mix(0.10, 0.03, smoothstep(0.0, 0.5, s)); }
}`;
  // the city on the valley's floor (js/map3d/icons-lv2.js lvFloor; js/map3d.js lvFloorMat): the valley's real mile grid of big streets, so Tropicana, Flamingo and Sahara run on where the Strip's own stop; half way
  // between them the lesser ones; in each quarter mile rows of houses or larger pale roofs with their yards, trees, lots and shade; the airport's apron; and out by the mountains the open desert. Every edge is averaged over the
  // ground a pixel covers, along the grid's two ways each for itself, and what is finer than that goes over to its mean and to a loose fleck of roofs and trees a few pixels wide: no stripes and no patchwork from afar
  // M3D_LVBARE: the measured buildings that stand on this floor itself have bare ground round them, no made-up house, lot or street up to their walls (lvNear, by the lot's own middle: a lot is there whole or not at all)
  // LV3: a yard's edge by such a wall follows the wall's line, softly, and only the houses are there whole or not at all (lots cut whole left square steps); and no lamp's dot lies over that ground (?m3d-lvfix3=old: as they were)
  const LV3 = !/[?&]m3d-lv(edge|fix3)=old(?:&|$)/.test(location.search);
  // LV4: what is left of a yard cut short by such a wall's ground is that bare ground too where it is narrow: up to 23 m between the lot's own lines and the streets (a row of stalls and its lane), or under 7 m deep behind the cut (the walls' distance is known only to 64 m). It was a strip of asphalt with no car on it, north of the Fashion Show mall (?m3d-lvfix4=old: as it was)
  const LV4 = LV3 && !/[?&]m3d-lvfix4=old(?:&|$)/.test(location.search);
  // LV5: inside the airfield none of the city's lamps shows but its own by night (lvRwy), the ground round the terminals has a soft round edge and a runway fades out at its ends; round the football stadium lies its own car park, no houses and no shops (LVPK: its middle, half its size); and where the painted
  // lots of the shops begin, by the Strip or by a measured building, a lot goes over into the sand over some 15 to 30 m, unevenly, where it was cut off in a straight line (?m3d-lvfix5=old, js/map3d/real.js too: as they were)
  const LV5 = LV4 && !/[?&]m3d-lvfix5=old(?:&|$)/.test(location.search), LVPK = 'vec2(4883.92, 2147.88), vec2(1.62, 2.02)';
  const LVCITY = `
uniform vec2 uLvE[32]; uniform vec2 uLvZ; uniform float uLvQ;   // (uLvQ: the map's quality level, js/map3d.js qSet: from 1 the units, the cars and the trees go, from 2 the roofs' shade and half the fleck, from 3 the blocks themselves)
float lvOut(vec2 w) { float t = clamp((w.y - uLvZ.x) / (uLvZ.y - uLvZ.x), 0.0, 1.0) * 31.0; int i = int(min(floor(t), 30.0)); vec2 e;
#if __VERSION__ >= 300
  e = mix(uLvE[i], uLvE[i + 1], t - float(i));
#else
  for (int k = 0; k < 31; k++) if (k == i) e = mix(uLvE[k], uLvE[k + 1], t - float(i));
#endif
  vec2 d = vec2(max(e.x - w.x, w.x - e.y), max(uLvZ.x - w.y, w.y - uLvZ.y)); return max(d.x, d.y); }   // (how far out from the Strip's places)
#ifdef M3D_LVBARE
uniform sampler2D uLvB; uniform vec4 uLvBb; float lvNear(vec2 w) { return texture2D(uLvB, (w - uLvBb.xy) * uLvBb.zw).r * ${(64 / window.Geom.UNIT_M).toFixed(4)}; }${LV3 ? ` float lvWall(vec2 w) { return texture2D(uLvB, (w - uLvBb.xy) * uLvBb.zw).g * ${(64 / window.Geom.UNIT_M).toFixed(4)}; }` : ''}   // (how far from the walls of the measured buildings on the floor, up to 64 m: js/map3d/real.js bare)
#endif
float lvCov(float x, float w, float px) { return clamp((w - abs(x)) / max(px, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / max(px, 1e-4)); }
float lvBox(vec2 q, vec2 h, vec2 px) { return lvCov(q.x, h.x, px.x) * lvCov(q.y, h.y, px.y); }
${LV5 ? `// a row of lamps, one every s along a, d off the row: a small round dot each, never under two pixels or so, and from afar every second one, every fourth, so that they stay apart
float lvRow(float a, float d, float s, float pg) { float ls = max(log2(pg * 11.0 / s), 0.0), s0 = s * exp2(floor(ls)), r = max(0.024, 1.7 * pg); vec2 e = vec2((fract(a / s0 + 0.5) - 0.5) * s0, (fract(a / (2.0 * s0) + 0.5) - 0.5) * 2.0 * s0);
  return mix(1.0 - smoothstep(0.3 * r, r, length(vec2(e.x, d))), 1.0 - smoothstep(0.3 * r, r, length(vec2(e.y, d))), fract(ls)); }
// the lamps of a runway: q along and across it from its middle, h: half its length between the end lamps, half its width; white down both sides, a green row where the planes come in (the end s is on) and a red one at the other end
vec3 lvRwy(vec2 q, vec2 h, float s, float pg) { float al = step(abs(q.x), h.x + 0.05), ac = 1.0 - smoothstep(h.y, h.y + 0.02, abs(q.y)); return vec3(1.0, 0.93, 0.78) * lvRow(q.x, abs(q.y) - h.y, 0.42, pg) * al * 0.75 + (q.x * s > 0.0 ? vec3(0.10, 1.0, 0.35) : vec3(1.0, 0.10, 0.06)) * lvRow(q.y, abs(q.x) - h.x - 0.10, h.y * 0.5, pg) * ac; }
float lvEnd(float a, float h) { return 1.0 - smoothstep(h - 1.1, h, abs(a)); }   // (a runway's end: it goes over into the ground round it in its last 160 m)
float lvRnd(vec2 w, vec2 m, vec2 h, float r) { vec2 d = abs(w - m) - h + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }   // (how far out of a box with round corners)
float lvWob(vec2 w) { return 0.30 * smoothstep(0.30, 0.80, m3dN(w / 0.47 + 31.0)); }   // (how far a lot's edge on the sand draws in, so that a row of them does not end in one straight line)
float lvPark(vec2 w, float r) { return lvRnd(w, ${LVPK}, r); }
// whether a lot of the shops lies at w (by its own middle, as lvCity below has it): 1, or 0 where there is none; 1 too where the block is houses, whose yards are nearly the sand's colour. (The lots end along one uneven line, so that none is left alone on the sand)
float lvLot(vec2 w) { vec2 mile = vec2(10.9, 11.0), g = (w - vec2(4880.3, 2140.1)) / mile, mf = (fract(g + 0.5) - 0.5) * mile, q = floor(g * 4.0), l = (fract(g * 4.0) - 0.5) * mile * 0.25; if (abs(g.x - 1.0) < 0.25) mf.x = 2.6;
  float t = m3dH(q + 3.0), core = 1.0 - smoothstep(9.0, 22.0, abs(w.x - 4893.0)); if (t < mix(0.80, 0.34, core) && min(abs(mf.x), abs(mf.y)) > 0.62) return 1.0; if (t > 0.965 - 0.05 * core) return 0.0;
  vec2 id = floor(l / 0.68 + 0.5), m = w - l + id * 0.68; float on = step(0.40 + 1.5 * m3dN(m / 1.9 + 53.0), lvOut(m)) * step(0.0, lvPark(m, 0.3)); vec2 f = abs(m - vec2(4908.5, 2155.5)) - vec2(10.2, 7.0); on *= step(0.35, max(max(f.x, f.y), 0.72 * (f.x + f.y) + 2.2));
#ifdef M3D_LVBARE
  on *= step(0.30, lvNear(m));
#endif
  return on; }
` : ''}vec3 lvCity(vec2 w, float vd, inout vec3 em) {
  vec2 px = max(fwidth(w), vec2(1e-4)); float pm = max(px.x, px.y), pg = sqrt(px.x * px.y), night = m3dS.x;
  float g1 = m3dBr(w / 3.7 + 3.0), g2 = m3dBr(w / 1.27 + 21.0), g3 = m3dBr(w / 0.41 + 47.0), b1 = m3dN(w / 31.0 + 5.0), b2 = m3dN(w / 9.0 + 2.0);
  vec3 sand = mix(vec3(0.58, 0.515, 0.43), vec3(0.475, 0.41, 0.33), smoothstep(0.35, 0.7, g1 * 0.45 + g2 * 0.4 + g3 * 0.15)) * (0.90 + 0.22 * g2);
  vec3 wild = mix(vec3(0.56, 0.45, 0.33), vec3(0.47, 0.37, 0.27), b2) * (0.94 + 0.12 * g1);

#ifdef M3D_LVBANK
  em += night * vec3(1.0, 0.50, 0.17) * 0.018; sand *= mix(vec3(1.0), vec3(0.93, 1.0, 1.13), smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - night)); return mix(sand, sand * vec3(0.105, 0.105, 0.16), night);   // (a road's bank there, js/map3d.js rdEarth: the floor's bare sand)
#endif
  vec2 rr = (w - vec2(4890.0, 2118.0)) / vec2(w.x > 4890.0 ? 78.0 : 104.0, w.y > 2118.0 ? 118.0 : 112.0); float edge = length(rr) + 0.30 * (b1 - 0.5) + 0.12 * (b2 - 0.5), town = 1.0 - smoothstep(0.78, 0.96, edge);
  vec2 air = abs(w - vec2(4908.5, 2155.5)) - vec2(10.2, 7.0); float port = 1.0 - smoothstep(-0.05, 0.05 + pm, max(max(air.x, air.y), 0.72 * (air.x + air.y) + 2.2) + 1.6 * (b2 - 0.5));
  vec3 c = wild;
  if (town > 0.0) {
    vec2 mile = vec2(10.9, 11.0), g = (w - vec2(4880.3, 2140.1)) / mile, hf = (fract(g * 2.0 + 0.5) - 0.5) * mile * 0.5, mf = (fract(g + 0.5) - 0.5) * mile; if (abs(g.x - 1.0) < 0.25) mf.x = hf.x = 2.6;   // (the Strip itself runs there)
   
    float farK = 1.0 - smoothstep(0.5, 2.6, pm), big = max(lvCov(mf.x, 0.13, px.x), lvCov(mf.y, 0.13, px.y)), mid = max(lvCov(hf.x, 0.075, px.x), lvCov(hf.y, 0.075, px.y)), rim = max(lvCov(mf.x, 0.20, px.x), lvCov(mf.y, 0.20, px.y)), open = 1.0;
#ifdef M3D_LVBARE
    float nr = lvNear(w)${LV3 ? ', nw = lvWall(w)' : ''}; vec2 lc = w; open = smoothstep(0.07, 0.24, ${LV3 ? 'nw' : 'nr'}); big *= open; mid *= open; rim *= open;
#endif
    vec2 q = floor(g * 4.0), l = (fract(g * 4.0) - 0.5) * mile * 0.25; float t = m3dH(q + 3.0), t2 = m3dH(q + 71.0), near = min(abs(mf.x), abs(mf.y)), core = 1.0 - smoothstep(9.0, 22.0, abs(w.x - 4893.0));
    float homes = step(t, mix(0.80, 0.34, core)) * step(0.62, near), bare = step(0.965 - 0.05 * core, t);
    // the two kinds of block: how large a lot is, how large its roof, and the street between
    vec2 o = t2 < 0.5 ? l : l.yx, po = t2 < 0.5 ? px : px.yx, lot = homes > 0.5 ? vec2(0.128, 0.17) : vec2(0.68, 0.68), id; float st = 0.0, out0 = lvOut(w), k1 = uLvQ > 2.5 ? 0.0 : 1.0 - smoothstep(0.30, 0.85, max(po.x / lot.x, po.y / lot.y));${LV3 ? ' float lt = 0.0, wh = 1.0, oM = out0;' : ''}
    vec3 mean = homes > 0.5 ? vec3(0.47, 0.385, 0.29) : vec3(0.485, 0.42, 0.345), blk = mean;
    if (k1 > 0.0) {   // (where a pixel is wider than a lot, only the mean: nothing of this is worked out)
    if (homes > 0.5) { float r = (o.y + 1.3625) / 0.4542, k = fract(r) * 0.4542; st = max(lvCov(k - 0.2271, 0.0, po.y), lvCov(k, 0.036, po.y)); st = max(st, lvCov(k - 0.4542, 0.036, po.y)); o.y = (k - 0.2271);
#ifdef M3D_LVBARE
      vec2 lq = vec2((fract(o.x / lot.x) - 0.5) * lot.x, o.y - 0.10 * (o.y < 0.0 ? -1.0 : 1.0)); lc = w - (t2 < 0.5 ? lq : lq.yx);
#endif
      id = vec2(floor(o.x / lot.x), floor(r) * 2.0 + step(0.0, o.y)); o.y = abs(o.y) - 0.10; o.x = (fract(o.x / lot.x) - 0.5) * lot.x; }
    else { id = floor(l / lot + 0.5); o = l - id * lot; po = px;
#ifdef M3D_LVBARE
      lc = w - o;
#endif
    }
    id += q * 17.0; float h1 = m3dH(id), kp = smoothstep(-0.05, 0.05 + pm, out0 - 0.12 - 1.5 * m3dH(id + 53.0)), h3 = m3dH(id + 37.0), h4 = m3dH(id + 91.0); vec2 hs = homes > 0.5 ? vec2(0.044 + 0.008 * h3, 0.050 + 0.012 * h4) : vec2(0.13 + 0.14 * h3, 0.12 + 0.15 * h4) * step(0.14, h1);
    vec3 roof = homes > 0.5 ? (h1 < 0.38 ? vec3(0.50, 0.335, 0.235) : h1 < 0.68 ? vec3(0.56, 0.46, 0.35) : h1 < 0.86 ? vec3(0.42, 0.37, 0.32) : vec3(0.66, 0.60, 0.52)) : (h1 < 0.60 ? vec3(0.72, 0.68, 0.60) : h1 < 0.80 ? vec3(0.62, 0.55, 0.45) : vec3(0.50, 0.46, 0.41));
${LV5 ? `    float fa = 1.0; vec2 fd = vec2(9.0), fs = vec2(0.0);   // (fa: how much of a lot's own ground is there; fd, fs: how far it is to its edge across x and across z where no lot lies beyond that, and which way)
    if (homes < 0.5) { kp = lvLot(w); if (kp > 0.5 && (out0 < 3.2 || lvPark(w, 0.3) < 0.8 || port > 0.0 || max(max(air.x, air.y), 0.72 * (air.x + air.y) + 2.2) < 1.2
#ifdef M3D_LVBARE
      || nr < 0.44
#endif
      )) { vec2 hi = min(lot * 0.5 - o, mile * 0.125 - l), lo = min(lot * 0.5 + o, mile * 0.125 + l); fs = vec2(hi.x < lo.x ? 1.0 : -1.0, hi.y < lo.y ? 1.0 : -1.0); vec2 e = min(hi, lo);
      fd = e + 9.0 * vec2(lvLot(w + vec2(fs.x * (e.x + 0.03), 0.0)), lvLot(w + vec2(0.0, fs.y * (e.y + 0.03)))); kp = step(0.5, lvLot(w + vec2(0.68, 0.0)) + lvLot(w - vec2(0.68, 0.0)) + lvLot(w + vec2(0.0, 0.68)) + lvLot(w - vec2(0.0, 0.68)));   // (none alone on the sand)
      vec2 fr = smoothstep(0.0, 0.10, fd - 0.08 * m3dBr(w / 0.19 + 13.0) - lvWob(w)); fa = fr.x * fr.y; } }
` : ''}    vec3 yard = homes > 0.5 ? mix(vec3(0.50, 0.43, 0.33), vec3(0.42, 0.39, 0.27), h4) : mix(vec3(0.265, 0.255, 0.24), sand * 0.86, smoothstep(0.45, 0.75, h4));
#ifdef M3D_LVBARE
${LV3 ? `    st *= smoothstep(0.07, 0.24, nr); lt = homes > 0.5 ? 0.17 : 0.40; wh = step(lt, lvNear(lc)); float ya = smoothstep(-0.004 - 0.6 * pm, 0.004 + 0.6 * pm, nr - lt); hs *= wh; kp *= step(lt - (homes > 0.5 ? 0.20 : 0.10), lvNear(lc));
${LV4 ? `    if (homes < 0.5 && wh < 0.5 && nr > lt - 0.05) { vec2 rw = vec2(0.075) + 0.125 * step(abs(abs(mf) - abs(hf)), vec2(0.01)), dr = abs(hf) - rw, hi = min(lot * 0.5 - o, mile * 0.125 - l), lo = min(lot * 0.5 + o, mile * 0.125 + l);   // (hi, lo: from here to the lot's edges, or to the street's where that is nearer; rw: half as wide as the street is)
      hi = mix(hi, min(hi, dr), step(hf, vec2(0.0))); lo = mix(lo, min(lo, dr), step(vec2(0.0), hf)); vec2 wd = hi + lo; float far = max(max(lvNear(w + vec2(hi.x, 0.0)), lvNear(w - vec2(lo.x, 0.0))), max(lvNear(w + vec2(0.0, hi.y)), lvNear(w - vec2(0.0, lo.y))));
      kp *= step(0.165, min(wd.x, wd.y)) * step(0.046, far - lt); }
` : ''}` : `    st *= open; kp *= step(homes > 0.5 ? 0.17 : 0.40, lvNear(lc));
`}#endif
    if (homes < 0.5 && pm < 0.045 && uLvQ < 0.5) { float dk = 1.0 - smoothstep(0.012, 0.045, pm);   // (close by: the units on the large roofs and their parapets, the cars in the yards)
      float ed = min(hs.x - abs(o.x), hs.y - abs(o.y)); roof = mix(roof, roof * 1.16, dk * lvCov(ed - 0.005, 0.005, pm)); vec2 uc = o / 0.075, ui = floor(uc); float uh = m3dH(ui + id * 3.0); vec2 up = (fract(uc) - 0.5) * 0.075; if (uh > 0.74 && ed > 0.03) { vec2 us = vec2(0.012 + 0.010 * fract(uh * 31.0), 0.010); roof = mix(roof, roof * 0.55, dk * lvBox(up - vec2(0.005, -0.008), us, px)); roof = mix(roof, vec3(0.60, 0.60, 0.58), dk * lvBox(up, us, px)); }
      vec2 cc = o / vec2(0.024, 0.070), ci = floor(cc), cp = (fract(cc) - 0.5) * vec2(0.024, 0.070); float ch = m3dH(ci + id * 7.0);${LV3 ? ` float cr = 1.0;
#ifdef M3D_LVBARE
      cr = wh * step(lt + 0.03, lvNear(w - cp));   // (a car: whole or not at all, and only in a lot that is there whole)
#endif
${LV5 ? `      cr *= step(0.13 + lvWob(w - cp), min(fd.x + fs.x * cp.x, fd.y + fs.y * cp.y));   // (nor on its soft edge)
` : ''}      ` : ' '}if (h4 < 0.62 && ch > 0.45) yard = mix(yard, ch > 0.80 ? vec3(0.70, 0.70, 0.68) : ch > 0.66 ? vec3(0.13, 0.14, 0.17) : ch > 0.58 ? vec3(0.42, 0.10, 0.08) : vec3(0.36, 0.38, 0.41), dk * lvBox(cp, vec2(0.0075, 0.016), px)${LV3 ? ' * cr' : ''});${LV3 ? `
#ifdef M3D_LVBARE
      yard = mix(yard, vec3(0.70, 0.665, 0.60), dk * (1.0 - smoothstep(0.45, ${LV5 ? '0.55' : '0.75'}, h4)) * lvCov(nr - lt - 0.008, 0.007, pm)${LV5 ? ' * smoothstep(0.8, 1.0, fa)' : ''} * (1.0 - max(rim, mid)));
#endif
    ` : ' '}}
    vec2 sh = (t2 < 0.5 || homes < 0.5 ? vec2(0.55, -0.83) : vec2(-0.83, 0.55)) * (homes > 0.5 ? 0.024 : 0.050); float rf = lvBox(o, hs, po), sd = uLvQ > 1.5 ? 0.0 : lvBox(o - sh, hs, po) * (1.0 - rf) * (1.0 - night);
    blk = mix(yard, yard * vec3(0.52, 0.53, 0.62), 0.85 * sd); blk = mix(blk, roof * (homes > 0.5 ? 0.90 + 0.20 * step(0.0, o.y) : 1.0), rf);
    // the trees: a dusty crown and its shade in some of the lots
    if (pm < 0.10 && uLvQ < 0.5) { vec2 tc = w / 0.105, ti = floor(tc); float th = m3dH(ti + 7.0); vec2 tp = (tc - ti - 0.3 - 0.4 * vec2(th, m3dH(ti + 19.0))) * 0.105; float tr = 0.017 + 0.016 * fract(th * 13.0), on = step(1.0 - (homes > 0.5 ? 0.34 : 0.16), th) * (1.0 - smoothstep(0.03, 0.10, pm)) * (1.0 - 0.8 * rf);${LV3 ? `
#ifdef M3D_LVBARE
      on *= step(lt + 0.04, lvNear(w - tp));
#endif` : ''}
      blk = mix(blk, blk * 0.55, on * (1.0 - smoothstep(-0.006, 0.006 + pm, length(tp - vec2(0.012, -0.018)) - tr)) * (1.0 - night)); blk = mix(blk, mix(vec3(0.20, 0.235, 0.115), vec3(0.31, 0.32, 0.17), smoothstep(-0.02, 0.02, tp.y - tp.x)), on * (1.0 - smoothstep(-0.004, 0.004 + pm, length(tp) - tr))); }
    blk = mix(blk, vec3(0.285, 0.27, 0.25), 0.88 * st);
${LV5 ? `#ifndef M3D_LVBARE
    vec2 lc = w;
#endif
    if (homes > 0.5) kp *= step(0.10, lvPark(lc, 0.3)); else kp *= mix(fa, 1.0, max(rf, sd));
` : ''}${LV3 ? `#ifdef M3D_LVBARE
    kp *= mix(ya, 1.0, max(rf, sd));
#endif
` : ''}    blk = mix(mean, mix(sand, blk, kp), k1);
    }
#ifdef M3D_LVBARE
    ${LV3 ? 'oM = min(out0, 5.0 * nw); ' : ''}out0 = min(out0, 5.0 * nr);
#endif
    blk = mix(blk, sand, max(bare, (1.0 - smoothstep(0.1, 1.6, out0)) * (1.0 - k1))); c = mix(blk, sand, 0.10);
    // the fleck: pale roofs and dark trees a few pixels wide, at a size that follows the pixel's in steps, each going over into the next
    float fk = smoothstep(0.3, 1.8, out0) * (1.0 - k1 * 0.92) * (1.0 - 0.75 * smoothstep(60.0, 190.0, vd));
    if (fk > 0.0) { float ls = log2(max(pg, 0.012) * 7.0), fl = floor(ls), s0 = exp2(fl), n1, n2; if (uLvQ > 1.5) { s0 *= 1.5; n1 = m3dN(w / s0 + 9.0); n2 = m3dN(w / (s0 * 1.3) + 57.0); } else { n1 = mix(m3dN(w / s0 + 9.0), m3dN(w / (2.0 * s0) + 9.0), ls - fl); n2 = mix(m3dN(w / (s0 * 1.3) + 57.0), m3dN(w / (s0 * 2.6) + 57.0), ls - fl); }
      c = mix(c, vec3(0.75, 0.66, 0.555), 0.60 * fk * smoothstep(0.60, 0.80, n1)); c = mix(c, vec3(0.30, 0.268, 0.185), 0.55 * fk * smoothstep(0.58, 0.80, n2)); }
    float thin = smoothstep(0.2, 2.2, out0); c *= mix(1.0, 0.93 + 0.14 * b2, thin); mid *= smoothstep(0.3, 1.2, ${LV3 ? 'oM' : 'out0'});
    c = mix(c, sand * 0.95, 0.55 * rim * farK * (1.0 - big)); float road = max(big, mid * 0.9) * farK; c = mix(c, vec3(0.215, 0.205, 0.19), 0.90 * road); c = mix(c, vec3(0.62, 0.58, 0.48), 0.6 * open * max(lvCov(mf.x, 0.008, px.x), lvCov(mf.y, 0.008, px.y)) * farK);
${LV5 ? `    // the stadium's car park: asphalt with rows of cars, a pale way between every few rows and a ring of paving round its walls
    float pk = lvPark(w, 0.7); if (pk < 0.03 + pm) { vec2 pw = w - ${LVPK.split(', vec2(1')[0]}, pc = pw / vec2(0.024, 0.070), pi = floor(pc), pp = (fract(pc) - 0.5) * vec2(0.024, 0.070); vec3 as = mix(vec3(0.265, 0.255, 0.24), vec3(0.30, 0.285, 0.26), g2); float dk = 1.0 - smoothstep(0.012, 0.045, pm), ph = m3dH(pi + 131.0);
      float way = max(lvCov((fract(pw.x / 0.81 + 0.5) - 0.5) * 0.81, 0.030, px.x), lvCov((fract(pw.y / 1.01) - 0.5) * 1.01, 0.022, px.y)), ring = 9.0;
#ifdef M3D_LVBARE
      ring = nr - 0.20;
#endif
      vec2 pm2 = w - pp, pq = pm2 - ${LVPK.split(', vec2(1')[0]}; float whole = step(0.045, abs((fract(pq.x / 0.81 + 0.5) - 0.5) * 0.81)) * step(0.060, abs((fract(pq.y / 1.01) - 0.5) * 1.01)) * step(lvPark(pm2, 0.7), -0.06);
#ifdef M3D_LVBARE
      whole *= step(0.24, lvNear(pm2));
#endif
      as = mix(as, vec3(0.335, 0.32, 0.30), 0.55 * (1.0 - dk)); if (uLvQ < 0.5 && ph > 0.36) as = mix(as, ph > 0.76 ? vec3(0.70, 0.70, 0.68) : ph > 0.60 ? vec3(0.13, 0.14, 0.17) : ph > 0.52 ? vec3(0.42, 0.10, 0.08) : vec3(0.36, 0.38, 0.41), dk * whole * lvBox(pp, vec2(0.0075, 0.016), px));
      as = mix(as, vec3(0.50, 0.45, 0.375), 0.75 * way * farK); c = mix(c, as, (1.0 - smoothstep(-0.02 - pm, 0.02 + pm, pk)) * smoothstep(-0.01 - pm, 0.01 + pm, ring) * (1.0 - max(rim, mid))); }
` : ''}    if (port > 0.0) { float t1 = 1.0;
#ifdef M3D_LVBARE
    t1 = step(0.01, lvNear(vec2(4905.0, 2151.5)));   // (the first terminal: not where the measured one stands)
#endif
    vec3 ap = mix(vec3(0.53, 0.50, 0.45), vec3(0.47, 0.44, 0.39), g1) * (0.95 + 0.1 * g3); float rw = max(lvBox(w - vec2(4908.2, 2158.6), vec2(9.3, 0.17), px)${LV5 ? ' * lvEnd(w.x - 4908.2, 9.3)' : ''}, lvBox(w - vec2(4908.2, 2160.8), vec2(9.0, 0.17), px)${LV5 ? ' * lvEnd(w.x - 4908.2, 9.0)' : ''}); vec2 v = w - vec2(4900.6, 2153.6); v.x += v.y * 0.13; rw = max(rw, max(lvBox(v, vec2(0.15, 4.4), px), lvBox(v - vec2(1.6, 0.0), vec2(0.15, 4.4), px))${LV5 ? ' * lvEnd(v.y, 4.4)' : ''});
    float tw = max(max(lvBox(w - vec2(4908.2, 2157.5), vec2(9.0, 0.08), px), lvBox(w - vec2(4908.2, 2159.7), vec2(9.0, 0.08), px))${LV5 ? ' * lvEnd(w.x - 4908.2, 9.0)' : ''}, lvBox(v - vec2(0.8, 0.0), vec2(0.08, 4.2), px)${LV5 ? ' * lvEnd(v.y, 4.2)' : ''}), ck = ${LV5 ? '1.0 - smoothstep(-0.55, 0.45, min(lvRnd(w, vec2(4905.2, 2153.0), vec2(2.9, 2.1), 1.3), lvRnd(w, vec2(4912.6, 2151.2), vec2(2.7, 1.4), 1.0)) + 0.9 * (g2 - 0.5))' : 'max(lvBox(w - vec2(4905.2, 2153.0), vec2(2.7, 1.9), px), lvBox(w - vec2(4912.6, 2151.2), vec2(2.6, 1.3), px))'}, tb = max(max(t1 * lvBox(w - vec2(4903.8, 2151.9), vec2(1.1, 0.32), px), lvBox(w - vec2(4912.6, 2150.7), vec2(1.9, 0.30), px)), max(lvBox(w - vec2(4906.1, 2153.4), vec2(1.2, 0.16), px), lvBox(w - vec2(4906.1, 2153.4), vec2(0.16, 1.1), px)));
    vec2 ws = w - vec2(0.09, -0.13); float ts = max(max(t1 * lvBox(ws - vec2(4903.8, 2151.9), vec2(1.1, 0.32), px), lvBox(ws - vec2(4912.6, 2150.7), vec2(1.9, 0.30), px)), max(lvBox(ws - vec2(4906.1, 2153.4), vec2(1.2, 0.16), px), lvBox(ws - vec2(4906.1, 2153.4), vec2(0.16, 1.1), px)));
    tb *= open; ts *= open; tw *= open; rw *= open; ap = mix(ap, vec3(0.38, 0.365, 0.34), 0.85 * max(ck, tw)); ap = mix(ap, ap * 0.5, ts * (1.0 - night)); ap = mix(ap, vec3(0.60, 0.565, 0.50), tb); ap = mix(ap, vec3(0.22, 0.215, 0.21), 0.88 * rw); c = mix(c, ap, port);
${LV5 ? `    if (night > 0.0) { vec3 fl = lvRwy(w - vec2(4908.2, 2158.6), vec2(8.5, 0.19), 1.0, pg) + lvRwy(w - vec2(4908.2, 2160.8), vec2(7.4, 0.19), 1.0, pg) + lvRwy(v.yx, vec2(3.7, 0.17), -1.0, pg) + lvRwy(v.yx - vec2(0.0, 1.6), vec2(3.7, 0.17), -1.0, pg);   // (the airfield by night)
      float tx = max(lvRow(w.x - 4908.2, abs(w.y - 2157.5) - 0.10, 0.42, pg), lvRow(w.x - 4908.2, abs(w.y - 2159.7) - 0.10, 0.42, pg)) * step(abs(w.x - 4908.2), 7.4); tx = max(tx, lvRow(v.y, abs(v.x - 0.8) - 0.10, 0.42, pg) * step(abs(v.y), 3.6)); fl += vec3(0.16, 0.36, 1.0) * 0.8 * tx;
      float lit = ck * (0.55 + 0.45 * g2);
#ifdef M3D_LVBARE
      lit *= 1.0 + 1.3 * (1.0 - smoothstep(0.0, 0.40, nw));   // (most by the walls)
#endif
      em += night * town * port * (fl * open * 0.8 + vec3(1.0, 0.66, 0.34) * 0.042 * lit); }
` : ''}    }
    // by night: the big streets' lamps in a line, the small ones' and the porches as loose warm points, thinner far out
    if (night > 0.0) { float pool = 0.45 + 0.75 * m3dBr(w / 0.55 + 7.0), pt; { float ls = log2(max(pg, 0.012) * 5.0), fl = floor(ls), s0 = exp2(fl); vec2 a = floor(w / s0), b = floor(w / (2.0 * s0)); float la = 1.0, lb = 1.0;${LV3 ? `
#ifdef M3D_LVBARE
      la = step(min(0.12 + 0.5 * s0, 0.44), lvNear((a + 0.5) * s0)); lb = step(min(0.12 + s0, 0.44), lvNear((b + 0.5) * 2.0 * s0));   // (a dot's own middle, its radius clear of the ground round the walls: a dot is there whole or not at all)
#endif
      ` : ' '}float ra = length(fract(w / s0) - 0.5), rb = length(fract(w / (2.0 * s0)) - 0.5); pt = mix(la * step(0.80, m3dH(a + 5.0)) * (1.0 - smoothstep(0.08, 0.50, ra)), lb * step(0.80, m3dH(b + 5.0)) * (1.0 - smoothstep(0.08, 0.50, rb)), ls - fl); }
${LV5 ? '      pt *= (0.30 + 0.70 * smoothstep(0.0, 0.35, lvPark(w, 0.7))) * smoothstep(0.1, 1.6, out0 + 0.7 * (g1 - 0.5));   // (over the stadium\'s car park only a few faint ones; and they come in little by little where the painted city begins)\n#ifdef M3D_LVBARE\n      pt *= smoothstep(0.0, 0.10, nw);   // (none where a street was left out; a dot near a wall is 0.12 clear of it already, above)\n#endif\n' : ''}      float wm = m3dH(floor(w / 0.7)); vec3 lamp = mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.76, 0.46), step(0.72, wm));
      em += night * town * ${LV5 ? 'mix(vec3(1.0, 0.50, 0.17) * 0.0045, ' : '(1.0 - 0.75 * port) * ('}lamp * pt * (0.42 - 0.20 * bare) * (0.55 + 0.45 * b2) + vec3(1.0, 0.50, 0.17) * (0.24 * big * pool * farK + 0.09 * mid * pool * farK + 0.018)${LV5 ? ', smoothstep(-0.3, 1.1, max(max(air.x, air.y), 0.72 * (air.x + air.y) + 2.2) + 1.6 * (b2 - 0.5) + 1.2 * (g1 - 0.5))' : ''}); }
    c = mix(wild, c, town);
  }
  c *= mix(vec3(1.0), vec3(0.93, 1.0, 1.13), smoothstep(0.0, 0.32, m3d_k3.y) * (1.0 - night)); c = mix(c, c * vec3(0.105, 0.105, 0.16), night); return c;
}
`;
  // the setting of the Las Vegas Strip: the valley floor round it, tan desert under a mile grid of streets and roofs, and the mountains that ring it (their shape: js/map3d/icons-lv2.js
  // lvSetting). One mesh, one draw, no shadow; a: how much of it covers what lies under it (0 beside the Strip, so its own ground and shadows show), hill: 1 on a mountain, up: how far up
  // it. It takes the state's own colours (m3dS, m3dP), so golden hour, night, cloud and fog need nothing more
  const lvSetting = THREE => new THREE.ShaderMaterial({ uniforms: Object.assign({ uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, m3dS: { value: SS } }, FOGU), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 aSet; varying vec3 vSet; varying vec3 vP; varying vec3 vNm; varying float vD;\nvoid main(){ vSet = aSet; vNm = normal; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uSun; uniform vec4 m3dS; ${FOGH}varying vec3 vSet; varying vec3 vP; varying vec3 vNm; varying float vD;
float h2(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){ float night = m3dS.x, day = 1.0 - night, gold = smoothstep(0.0, 0.32, m3d_k3.y) * day, dull = clamp(m3dS.y + m3dS.w, 0.0, 1.0); vec2 p = vP.xz - vec2(4894.0, 2128.0); vec3 c;
  vec3 sand = mix(vec3(0.60, 0.44, 0.27), vec3(0.50, 0.34, 0.20), n2(p / 9.0));
  if (vSet.y < 0.5) {   // the floor: a mile (11.3 units) between the big streets, blocks of roofs, trees and bare lots between, each going over to its even tone with the distance
    float px = max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y))));
    vec2 q = p / 11.27 + 0.5, a = abs(fract(q) - 0.5) * 11.27, bi = floor(p / 1.41), b = fract(p / 1.41); float big = 5.635 - max(a.x, a.y), st = (1.0 - smoothstep(0.10, 0.16 + px, big)) * min(1.0, 0.2 / max(px, 0.2));
    float r = h2(bi), t = h2(bi + 40.0), town = smoothstep(0.30, 0.62, n2(p / 26.0 + 9.0) + 0.12), k = 1.0 - smoothstep(0.35, 1.3, px);
    vec3 lot = r < 0.34 ? vec3(0.58, 0.45, 0.32) : r < 0.60 ? vec3(0.50, 0.41, 0.31) : r < 0.78 ? vec3(0.37, 0.36, 0.24) : r < 0.88 ? vec3(0.54, 0.37, 0.26) : vec3(0.42, 0.39, 0.35);
    float rows = smoothstep(0.35, 0.5, abs(fract(b.y * 4.0) - 0.5) * 2.0) * (1.0 - smoothstep(0.05, 0.3, px)); lot *= 0.92 + 0.16 * t - 0.14 * rows; lot = mix(vec3(0.49, 0.41, 0.31), lot, 0.25 + 0.75 * k);
    c = mix(sand, lot, 0.72 * town); c = mix(c, vec3(0.33, 0.32, 0.33), 0.6 * st * town);
    vec3 dk = c * vec3(0.045, 0.055, 0.12) + vec3(0.004, 0.006, 0.018); float lp = step(0.45, t) * town * (0.35 + 0.65 * k) * (1.0 - smoothstep(0.0, 0.5, length(b - 0.5)));
    dk += vec3(1.0, 0.52, 0.18) * (0.10 * st * town + 0.10 * lp + 0.022 * town); c = mix(c, dk, night); }
  else {   // a mountain: bare rock, its faces lit or in a blue shade, bands of paler rock across it, bluer with the distance
    vec3 F = normalize(cross(dFdx(vP), dFdy(vP))); if (F.y < 0.0) F = -F; vec3 Nm = normalize(vNm); if (Nm.y < 0.0) Nm = -Nm; vec3 N = normalize(vec3(3.2, 1.0, 3.2) * mix(Nm, F, 0.14)), S = normalize(vec3(uSun.x, 0.55 * uSun.y, uSun.z)); float l = dot(N, S), lit = smoothstep(-0.05, 0.62, l), up = vSet.z;   // (steeper than they are to the light, or a slope this low shows no form)
    vec3 rock = mix(vec3(0.50, 0.29, 0.17), vec3(0.60, 0.36, 0.24), smoothstep(0.2, 0.9, up + 0.25 * n2(p / 7.0))); rock *= 0.92 + 0.16 * step(0.5, fract(up * 5.0 + 0.6 * n2(p / 12.0)));
    vec3 sh = mix(vec3(0.22, 0.20, 0.34), vec3(0.30, 0.22, 0.30), 0.4 * lit); c = mix(sh, rock * 1.12, lit * (1.0 - 0.6 * dull)); c = mix(c, vec3(0.80, 0.36, 0.22) * (0.5 + 0.7 * lit), 0.55 * gold);
    c = mix(c, mix(vec3(0.011, 0.014, 0.042), vec3(0.022, 0.028, 0.075), lit), night); }
  float hz = mix(smoothstep(45.0, 300.0, vD) * 0.50, 0.12 + 0.10 * smoothstep(150.0, 230.0, vD) + 0.38 * (1.0 - smoothstep(0.0, 0.5, vSet.z)), step(0.5, vSet.y)); hz = max(hz, dull * smoothstep(20.0, 120.0, vD) * 0.92);
  vec3 air = mix(mix(m3d_hz, vec3(0.50, 0.62, 0.78), 0.45 * day * (1.0 - gold)), vec3(0.92, 0.50, 0.38), 0.5 * gold); c = mix(c, air, hz * mix(1.0, 0.55, night));
  gl_FragColor = vec4(c, vSet.x);
  #include <colorspace_fragment>
}` });
  const FABF = FABF0 + '\n' + NHOUSE;
  const REALF = GK.shade ? 'if (m3dKd > 0.5) diffuseColor.rgb *= 0.51 + 0.49 * smoothstep(0.0, 0.095, y);' : '';
  // the trees (trees): a few more yard trees and some street trees in the house neighbourhoods (fabric.js make; 1.15 times the yard trees, from 1.3, for the speed budget)
  const GT = GK.trees ? { yard: qn('gyard', 1.15), add: 0.04, street: qn('gstreet', 0.2) } : null;

  // the boats (boats): a few small sailboats near the marinas and along the city's front, two container ships in the bay's lanes, lying still;
  // one mesh of plain shapes in a material of its own (one draw, no shadow), made once (js/map3d.js buildLife); proj: [lon, lat] to the map's x, y
  function boats(THREE, proj) {
    if (!(GK.boats)) return null;
    const P = [], N = [], C = [], col = h => rgb(h).map(toLin);
    let ox = 0, oz = 0, ca = 1, sa = 0; const at = (x, y, z) => [ox + x * ca - z * sa, y, oz + x * sa + z * ca];
    const tri = (a, b, c, k) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
      for (const p of [a, b, c]) { P.push(p[0], p[1], p[2]); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(k[0], k[1], k[2]); } };
    const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
    const box = (x0, x1, y0, y1, z0, z1, k, kt) => { const p = (x, y, z) => at(x, y, z);   // (no floor)
      quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), kt || k); quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), k); quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), k);
      quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), k); quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), k); };
    const place = (lon, lat, deg) => { const q = proj([lon, lat]); ox = q[0]; oz = q[1]; ca = Math.cos(deg * Math.PI / 180); sa = Math.sin(deg * Math.PI / 180); };
    const white = col('#f4f1ea'), cream = col('#efe8da'), hullS = col('#dcd6ca');
    const sail = (lon, lat, deg, s, tack) => { place(lon, lat, deg); const L = 0.1 * s, W = 0.032 * s, H = 0.014 * s, p = (x, y, z) => at(x, y, z);
      quad(p(-L / 2, H, W / 2), p(L * 0.25, H, W / 2), p(L * 0.25, H, -W / 2), p(-L / 2, H, -W / 2), cream); tri(p(L * 0.25, H, W / 2), p(L / 2, H, 0), p(L * 0.25, H, -W / 2), cream);   // the deck and its bow
      quad(p(-L / 2, 0, W / 2), p(L * 0.25, 0, W / 2), p(L * 0.25, H, W / 2), p(-L / 2, H, W / 2), hullS); quad(p(L * 0.25, 0, -W / 2), p(-L / 2, 0, -W / 2), p(-L / 2, H, -W / 2), p(L * 0.25, H, -W / 2), hullS);
      tri(p(L * 0.25, 0, W / 2), p(L / 2, 0, 0), p(L / 2, H, 0), hullS); tri(p(L * 0.25, 0, W / 2), p(L / 2, H, 0), p(L * 0.25, H, W / 2), hullS); tri(p(L / 2, 0, 0), p(L * 0.25, 0, -W / 2), p(L * 0.25, H, -W / 2), hullS); tri(p(L / 2, 0, 0), p(L * 0.25, H, -W / 2), p(L / 2, H, 0), hullS);
      const m = p(L * 0.1, H, 0), top = p(L * 0.1, H + 0.11 * s, 0), foot = p(-L * 0.42, H + 0.008 * s, tack * W * 0.6), jib = p(L * 0.48, H + 0.006 * s, 0);   // the mainsail and the jib, each both ways round
      tri(m, top, foot, white); tri(m, foot, top, white); tri(m, jib, top, cream); tri(m, top, jib, cream); };
    const ship = (lon, lat, deg, s, K) => { place(lon, lat, deg); const L = 1.7 * s, W = 0.24 * s, H = 0.07 * s;
      box(-L / 2, L * 0.38, 0, H, -W / 2, W / 2, col('#5b3a36'), col('#6d6a66')); const p = (x, y, z) => at(x, y, z);   // the hull, its bow a wedge
      quad(p(L * 0.38, 0, W / 2), p(L / 2, 0, 0), p(L / 2, H, 0), p(L * 0.38, H, W / 2), col('#5b3a36')); quad(p(L / 2, 0, 0), p(L * 0.38, 0, -W / 2), p(L * 0.38, H, -W / 2), p(L / 2, H, 0), col('#5b3a36')); tri(p(L * 0.38, H, W / 2), p(L / 2, H, 0), p(L * 0.38, H, -W / 2), col('#6d6a66'));
      box(-L / 2 + 0.02 * s, -L * 0.36, H, H + 0.12 * s, -W * 0.42, W * 0.42, white);   // the bridge
      for (let i = 0; i < 6; i++) { const x = -L * 0.33 + i * L * 0.115; box(x, x + L * 0.105, H, H + (0.045 + 0.025 * ((i * 7) % 3)) * s, -W * 0.44, W * 0.44, col(K[i % K.length])); } };   // the containers, in rows
    // [lon, lat, heading (degrees, from east towards the south), size, the sail's side]: near the Marina and the St. Francis, off Aquatic Park and Pier 39, South Beach, Sausalito, Berkeley, Raccoon Strait
    for (const [lon, lat, d, s, t] of [[-122.4703, 37.8149, 147, 1.22, 1], [-122.4601, 37.8183, 194, 0.88, -1], [-122.4728, 37.8183, 23, 0.82, 1], [-122.4425, 37.8095, 200, 1, 1], [-122.4372, 37.8102, 192, 0.9, 1], [-122.4475, 37.8112, 205, 1.1, -1], [-122.4318, 37.8118, 170, 0.9, 1], [-122.4205, 37.8122, 186, 1, -1], [-122.4128, 37.8128, 196, 0.95, 1],
      [-122.3835, 37.7832, 150, 1, 1], [-122.3795, 37.7868, 165, 0.9, -1], [-122.4765, 37.8555, 230, 1, 1], [-122.4712, 37.8522, 215, 0.9, -1], [-122.3245, 37.8642, 120, 1, 1], [-122.3292, 37.8608, 140, 0.95, -1], [-122.4455, 37.8565, 250, 1, 1], [-122.4012, 37.8118, 182, 1, -1], [-122.3858, 37.8032, 160, 1, 1], [-122.3772, 37.7978, 175, 0.9, -1]]) sail(lon, lat, d, s * 2, t);
    ship(-122.3655, 37.8135, 155, 1, ['#a4553e', '#4f7c8a', '#c09a52', '#6b6f8a']); ship(-122.4235, 37.8235, 182, 0.9, ['#5f8a74', '#b36a4a', '#7a7f86', '#c4a160']);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.8 })); mesh.position.y = 0.004; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.castShadow = mesh.receiveShadow = false; return mesh;
  }


  // the open top of Twin Peaks (js/map3d/relief.js twin), in js/map3d.js's ground shader after its parks and hills: dry gold grass with green scrub in the hollows and on the shaded
  // flanks, bare reddish rock and worn earth on the two tops, only where the ground is the park (parkZone); and the
  // ground inside the viewpoint's loop, which the parks' map leaves out, as the park round it (th). Under a lens, a filter or the quiz the hill takes the place's colour as the other parks do (gd: the calmer
  // ground is on, whose uGdK tells it; else uPkKeep). t: the tops and the viewpoint; plain numbers, no texture. TWINF: its noise
  const TWINF = `float twH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9137.31); }
float twN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(twH(i), twH(i + vec2(1., 0.)), f.x), mix(twH(i + vec2(0., 1.)), twH(i + vec2(1., 1.)), f.x), f.y); }
`;
  const TWIN = (t, gd) => { const v = q => `vec2(${q[0].toFixed(3)}, ${q[1].toFixed(3)})`; return `  { vec2 tq = hill.xz - ${v(t.o)}; float th = uPkK * smoothstep(-.27, -.21, tq.x) * (1. - smoothstep(.57, .63, tq.x)) * smoothstep(-1.46, -1.40, tq.y) * (1. - smoothstep(-.54, -.48, tq.y)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(uPkLawn, gPlc, uPkKeep), th * (1. - parkZone)); parkZone = max(parkZone, th);
    float px = length(fwidth(tq)), tk = ${gd ? 'uGdK' : 'clamp((.5 - uPkKeep) / .22, 0., 1.)'} * parkZone * (1. - smoothstep(1.9, 2.1, abs(tq.x))) * smoothstep(-3.0, -2.8, tq.y) * (1. - smoothstep(3.7, 3.9, tq.y));
    if (tk > .001) { float fine = 1. - smoothstep(.012, .05, px), day = 1. - m3dS.x;
      float n1 = twN(tq * 2.3 + 7.), n2 = twN(tq * 6.7 + 3.), n3 = twN(tq * 21.), n4 = twN(tq * vec2(70., 52.));
      float d1 = length(hill.xz - ${v(t.c[0])}), d2 = length(hill.xz - ${v(t.c[1])}), dt = min(d1, d2), sun = clamp(.55 + hillN.z * .72 - hillN.x * .62, 0., 1.);
      vec3 g = mix(vec3(.335, .285, .108), vec3(.52, .44, .205), n1 * .6 + n3 * .4 * fine + .2 * (1. - fine));
      float scrub = smoothstep(.50, .66, n2 * .62 + n1 * .30 + .20 * smoothstep(.3, 1.1, dt) - .30 * sun + .16 + (n3 - .5) * .24 * fine);
      g = mix(g, mix(vec3(.105, .150, .045), vec3(.215, .235, .075), n3), scrub * .84);
      g *= 1. + (n4 - .5) * .34 * fine + (twN(tq * vec2(300., 170.)) - .5) * .42 * (1. - smoothstep(.002, .008, px));
      float rock = (1. - smoothstep(.10, .36, dt + (n2 - .5) * .22)) * smoothstep(.40, .62, n3 * .6 + n2 * .4 + .12);
      g = mix(g, mix(vec3(.33, .215, .135), vec3(.50, .37, .245), n4), rock * .6);
      g *= mix(vec3(1.56, 1.64, 1.22), vec3(1.05, 1.01, .94), smoothstep(.0, .75, sun)) * mix(1., .93, m3dS.y);
      vec3 ng = dot(g, vec3(.3, .55, .15)) * vec3(.17, .37, .23);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(ng, g, day), tk); } }
`; };

  window.M3D.paint = {
    TWIN, TWINF, live: false, PO, AU, AC, AF, state: SS, look, place, chunks, sky: skyR, after, HOUSE, REAL, FABF, GT,
    TOWER: REALF + (SK.town ? '\n  ' + TOWN : ''), NGROUND, NSTREET, NROAD, GROUND, SPOTS, SAND, SURF, NM, light, FLOOD, FLOODF, WHITEF, shared: SH, PROP: PROP + '\n  ' + NREAL, PAINTF, GLASS, GTY, SUNW, GD, LVCITY: LVV ? LVCITY : '', LVDUST, lvPull: q => { PC[P_.indexOf('dst') * 3 + 1] = q; }, desert: LVV ? on => { PC[P_.indexOf('dst') * 3] = on ? 1 : 0; } : null, PIER0: PON ? PIER0 : 0, LVFACE, lvSetting,
    WATER: WATER_R, FREE, DAB, STN, FOAM: FOAM_G, FOG, FOGH, FOGU, WAKE,
    parks: COL.parks, winK: 1.38, boats: GK.boats ? boats : null,
    frame(t, quality, land, mid) { SH.x = t; SH.y = quality > 0 ? 0 : 1; SH.z = land || 0; SH.w = mid || 0; }
  };
})();
