// Seven by Seven, the 3D map: San Francisco close up. Loaded only when the 3D map is wanted (index.html), after js/map3d/walldata.js and before js/map3d/paint.js. It holds the text and the sums; paint.js, fabric.js, post.js and
// real.js ask it for them at one line each and are as they were without it. ?m3d-close=old: window.M3D.close is not there, and no line of any shader and no shape changes.
// Where: only the part of San Francisco whose every building is a real outline (js/map3d/buildings.js sf-core: HOME below). Everywhere else, the made-up houses of the rest of the City with it, the map is as it was.
//   the ground   a light sidewalk with a kerb line, and inside a block warm ground, green where the map has yards, in place of an uneven grey (ground)
//   the shade    a crisper edge and a cooler, lighter tone; no blur at the picture's top and bottom (SHADE, tap, focus)
//   the walls    gaps under GAP metres between neighbours closed and jogs under JOG metres squared up (tidying); windows at the height of a real floor (fine)
//   the roofs    all they had, but the line of shade inside a roof's edge runs at one distance from every side (inset): on a narrow roof it was drawn as a cross
//   materials    each ordinary building's wall in the material the City's records say it is of (js/map3d/walldata.js, tools/walls3d.js): brick, stone, concrete, stucco, loft, panels or glass, each with windows of its own. Where no record says, one by its age, use,
//                height and neighbourhood (guess). The records say nothing of paint: which colour of its material a building has is picked by its number, the same every time. ?m3d-walls=old, or without walldata.js: the walls as they were, the rest new
(function () {
  'use strict';
  const M3D = window.M3D = window.M3D || {}, Q = k => new RegExp('[?&]m3d-' + k + '=old(?:&|$)').test(location.search); if (Q('close')) return;
  const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', f = v => v.toFixed(4);
  const WD = !Q('walls') && M3D.wallData && Array.isArray(M3D.wallData.areas) ? M3D.wallData.areas : null, stat = { buildings: 0, jogged: 0, closed: 0, lined: 0, plain: 0, walls: {}, records: 0 };
  // HOME: the real outlines' part of the City, in degrees [west, south, east, north] (its east and north sides over the water), and how far in from its edge the finish comes in, in map units (some 110 m)
  const HOME = [-122.4255, 37.7645, -122.3790, 37.8135], RIM = 0.8; let box = null;
  const boxOf = () => { if (!box) { const p = window.Geom.proj([HOME[0], HOME[3]]), q = window.Geom.proj([HOME[2], HOME[1]]); box = [p[0], p[1], q[0], q[1]]; } return box; };
  const smooth = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }, near = (x, z, rim) => { const b = boxOf(); return smooth(Math.min(x - b[0], z - b[1], b[2] - x, b[3] - z) / rim); };
  // the same in a shader, of a point of the map: 1 in it, 0 out of it
  const HEAD = () => { const b = boxOf(); return `\nfloat m3dHome(vec2 p) { vec2 q = min(p - vec2(${f(b[0])}, ${f(b[1])}), vec2(${f(b[2])}, ${f(b[3])}) - p); return smoothstep(0.0, ${f(RIM)}, min(q.x, q.y)); }\n`; };

  // ---- the shade ----
  // cooler and a little lighter, on the ground and on walls (after the lights: reflectedLight as js/map3d/paint.js leaves it)
  const SHADE = `
#if NUM_DIR_LIGHTS > 0 && !defined(M3D_WATER) && (defined(PAINT_BUILDING) || defined(PAINT_TERRAIN))
{ float cH = m3dHome(m3dWorld(-vViewPosition).xz) * (1.0 - m3dS.x);
  if (cH > 0.0) {
#ifdef PAINT_TERRAIN
  const vec3 cV = vec3(1.95, 2.10, 2.35);
#else
  const vec3 cV = vec3(1.30, 1.40, 1.55);
#endif
  float cS = 1.0 - smoothstep(0.10, 0.75, dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11)) / max(dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11)), 1e-4)); reflectedLight.indirectDiffuse *= mix(vec3(1.0), cV, cS * cH); }
}
#endif`;
  // the shadow's edge: how many texels wide a step of it is (from w, paint.js SHS), and that filter at every height of the sun (paint.js m3dK)
  const EDGE = 1.15, TAP = `
			float m3dHm = 0.0;
			#ifdef STANDARD
			m3dHm = m3dHome( m3dWorld( - vViewPosition ).xz );
			#endif`;

  // ---- the ground (js/map3d/fabric.js shader and near: gSt, how far the middle of the nearest street is, the kerb at .099 and the lots from .157; gYd, the yards; gPv, a paved place) ----
  // uGdK: 0 while a lens, a filter or the quiz tells something by the places' colours, which are then left as they are
  const ground = s => s + `
    if (gSt<8. && uGdS*uGdK>.001 && top>.6) {
      float gh=m3dHome(m3dWorld(-vViewPosition).xz);
      if (gh>0.) {
      float ge=clamp(.6*fwidth(gSt),.0012,.03), gl=length(vViewPosition), gv=gh*uGdS*uGdK*(1.-parkZone)*(1.-smoothstep(40.,90.,gl))*(1.-smoothstep(.05,.12,fwidth(gSt)));
      float gi=smoothstep(.152-ge,.152+ge,gSt), gw=smoothstep(.099-ge,.099+ge,gSt)*(1.-gi);
      vec3 court=mix(vec3(.47,.40,.30),vec3(.13,.14,.19),m3dS.x), lawn=mix(vec3(.21,.31,.105),vec3(.05,.085,.075),m3dS.x), pave=mix(vec3(.80,.745,.635),vec3(.23,.25,.34),m3dS.x);
      float green=step(.05,gYd)*smoothstep(.198-ge,.198+ge,gSt);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(court,lawn,green*(1.-gPv)),gi*gv*.95);
      diffuseColor.rgb=mix(diffuseColor.rgb,pave,gw*gv*.95);
      float gk=(1.-smoothstep(.0035,.0035+ge,abs(gSt-.0985)))*(1.-smoothstep(.01,.03,ge)); diffuseColor.rgb*=1.-.45*gk*gv; }
    }`;

  // ---- the walls' materials ----
  // A building's material goes with its tint (the attribute aG of js/map3d/real.js), not a byte more: sent as -(tint + its number), read back before anything else asks for the tint (READ), and on to
  // the pixels in a flat varying of its own (js/map3d/real.js m3dWh). 1 to 10: MATERIALS; PLAIN: none told, the wall as it was with its windows at a real floor's height; 0: not an ordinary building of San Francisco, nothing changes
  const PLAIN = 11, MATERIALS = [null, 'red brick', 'brown and buff brick', 'terracotta and stone', 'concrete', 'painted stucco or wood', 'loft', 'modern panels', 'dark glass', 'green glass', 'blue glass'];
  // the colours of each, 1 to 7 (glass has its own: js/map3d/paint.js GTY). Chosen by eye to be in the range of what these streets look like; tools/walls3d.js reads this list too, to find the one nearest a colour OpenStreetMap gives
  const WALLS = [
    ['#7c4538', '#8d5946', '#693c38', '#97654f'],
    ['#5f4a40', '#a58c70', '#74594a', '#9a7e62'],
    ['#d6cfc0', '#cbcac5', '#c6b79c', '#d8d7d2', '#b9afa2'],
    ['#989c9e', '#b1b0ab', '#7c858d', '#9f9b94'],
    ['#d3bb98', '#b98370', '#7f999b', '#d6d2c6', '#9aa58a', '#b59490', '#c2a468', '#8794aa'],
    ['#81503f', '#bab3a5', '#6d7177', '#926a52'],
    ['#cfcdc6', '#626a72', '#a3978a', '#8f968c', '#bdb4a4']];
  // (the panels of a second colour beside each window of modern panels: umber, slate, sand, or the wall's own, darker)
  const PANEL2 = 'v < .35 ? vec3(.170,.135,.108) : v < .6 ? vec3(.105,.118,.132) : v < .8 ? vec3(.300,.255,.190) : wall0*.55';
  const lin = h => 'vec3(' + [1, 3, 5].map(k => { const c = parseInt(h.substr(k, 2), 16) / 255; return f(c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)); }).join(',') + ')';
  const pick = (l, v) => l.slice(0, -1).map((c, i) => `${v} < ${((i + 1) / l.length).toFixed(3)} ? ${lin(c)} : `).join('') + lin(l[l.length - 1]);
  // Where no record says: by its age (e: 1 to 1929, 2 to 1959, 3 to 1984, 4 to 1999, 5 since), its use (3 homes, 5 industry), its height in metres and its neighbourhood; q: its own number, 0 to 1. Each row: shares out of 100 of MATERIALS 1 to 10
  const zone = n => n === 'Financial District' ? 'fi' : n === 'Chinatown' || n === 'North Beach' ? 'nb' : n === 'South of Market' || n === 'Potrero Hill' || n === 'Bayview' || n === 'Mission' ? 'so' : 'dt';
  const MIX = {
    old: { fi: [16, 14, 70, 0, 0, 0, 0, 0, 0, 0], nb: [30, 22, 38, 0, 10, 0, 0, 0, 0, 0], so: [28, 22, 22, 0, 0, 28, 0, 0, 0, 0], dt: [26, 22, 46, 0, 6, 0, 0, 0, 0, 0] },       // to 1929, 20 m or more
    oldlow: { fi: [40, 24, 28, 0, 8, 0, 0, 0, 0, 0], nb: [28, 16, 12, 0, 44, 0, 0, 0, 0, 0], so: [30, 16, 6, 0, 20, 28, 0, 0, 0, 0], dt: [24, 18, 22, 0, 36, 0, 0, 0, 0, 0] },   // to 1929, lower
    mid: { fi: [4, 8, 40, 48, 0, 0, 0, 0, 0, 0], nb: [10, 12, 12, 30, 36, 0, 0, 0, 0, 0], so: [10, 10, 4, 46, 12, 18, 0, 0, 0, 0], dt: [8, 10, 24, 34, 24, 0, 0, 0, 0, 0] },
    late: { fi: [0, 10, 8, 44, 0, 0, 0, 30, 4, 4], nb: [6, 14, 4, 52, 24, 0, 0, 0, 0, 0], so: [4, 10, 0, 62, 12, 6, 0, 6, 0, 0], dt: [6, 16, 8, 56, 11, 0, 0, 3, 0, 0] },
    nine: { fi: [0, 8, 44, 10, 0, 0, 0, 12, 14, 12], nb: [10, 14, 14, 26, 36, 0, 0, 0, 0, 0], so: [4, 8, 10, 30, 14, 10, 6, 4, 8, 6], dt: [6, 10, 30, 22, 16, 0, 4, 4, 4, 4] },
    now: { fi: [0, 0, 6, 6, 0, 0, 22, 8, 22, 36], nb: [6, 8, 4, 12, 30, 0, 40, 0, 0, 0], so: [2, 4, 0, 10, 0, 4, 40, 6, 12, 22], dt: [4, 6, 6, 12, 8, 0, 44, 4, 6, 10] } };
  function guess(b, name, q) {
    const c = b.rec, eu = c ? A64.indexOf(c[0]) : 0, use = eu & 7, h = b.h; let e = eu >> 3;
    if (!e) e = h >= 60 ? (q < 0.3 ? 1 : q < 0.62 ? 3 : q < 0.8 ? 4 : 5) : (q * 7.3) % 1 < 0.7 ? 1 : 2;   // (its age not known either: a tall one of any time, a low one old, as most there are)
    const l = MIX[e === 1 ? (h >= 20 ? 'old' : 'oldlow') : e === 2 ? 'mid' : e === 3 ? 'late' : e === 4 ? 'nine' : 'now'][zone(name)].slice();
    if (h < 25) l[7] = l[8] = l[9] = 0;                         // (no curtain wall on a low building)
    if (h >= 25) l[4] *= 0.25;                                  // (stucco is for the low ones)
    if (use === 5) { l[2] = 0; l[5] += 40; l[0] += 15; }        // (industry)
    if (use === 3 && h < 25 && e < 4) l[4] = l[4] * 1.4 + 8;    // (homes)
    let x = ((q * 613.37) % 1) * l.reduce((x, y) => x + y, 0); for (let i = 0; i < 10; i++) if ((x -= l[i]) < 0) return i + 1;
    return 4;
  }
  // what js/map3d/walldata.js has of an area's outlines (null: nothing, or made for other outlines than these); then of one of them, by its place in the list: its material, and 16 times one more than its colour's place in WALLS where OpenStreetMap has that; 0: no record
  const records = (name, count, len) => { const a = WD && WD.find(q => q && q.name === name); return a && a.count === count && a.len === len && typeof a.data === 'string' && a.data.length === count ? a : null; };
  const record = (a, i) => { const v = A64.indexOf(a.data[i]), p = a.paint && a.paint[i]; return v > 0 && v < 11 ? v + (Number.isInteger(p) && WALLS[v - 1] && p >= 0 && p < WALLS[v - 1].length ? 16 * (p + 1) : 0) : 0; };
  // give: an ordinary building its material, once, after its age is known (js/map3d/real.js shaping): what the other half of real.js is to draw for it with that (the kind of wall its windows are lit by at night and its roof goes by, and which glass)
  const KIND = [0, 1, 1, 2, 3, 1, 1, 3], GLASS = { 8: ['black', 'bronze'], 9: ['teal'], 10: ['deep', 'sky', 'fin'] };
  function give(b, name, own, GTY) {
    if (!WD || !GTY) { b.wh = PLAIN; return; }
    const r = b.wall & 15, c = r || guess(b, name, own), w = (b.wall >> 4) - 1, n = w >= 0 ? WALLS[c - 1].length : 0; b.wh = c; b.tone = 0; if (r) stat.records++; stat.walls[c] = (stat.walls[c] || 0) + 1;
    for (let k = 0, u = b.tint; k < 3000 && n; k++, u = (u + 0.6180339887498949) % 1) if (Math.floor((u * 23.93) % 1 * n) === w) { b.tint = u; break; }   // (a colour that is known: the first number in a fixed walk from its own that picks it)
    if (c > 7) { const g = GLASS[c]; b.kind = 5 + GTY.findIndex(o => o.name === g[Math.floor(((own * 97.7) % 1) * g.length)]); } else b.kind = KIND[c];
  }
  const READ = 'float whC = 0.0; if (aB.z < 0.0) { whC = floor(-aB.z); aB.z = clamp(fract(-aB.z), 0.001, 0.999); } ';
  // (the wall's own colour, a tenth lighter or darker by its number, with a breath of its place's; under a lens or a selection, uEraL, more of that)
  const VERT = WD ? `
if (whC > 0.5 && whC < 7.5 && !top) { float wq = fract(ft * 23.93); vec3 wc = ${WALLS.map((l, i) => (i < WALLS.length - 1 ? `whC < ${i + 1}.5 ? ` : '') + `(${pick(l, 'wq')})`).join(' : ')}; fc = mix(wc * (0.90 + 0.2 * fract(ft * 7.31)), fpl.rgb, max(0.05, 0.6 * uEraL)); }` : '';
  // by night each keeps something of its own colour (js/map3d/real.js, the night's wall)
  const NIGHT = WD ? 'if (m3dWh > .5 && m3dWh < 10.5 && glaze < .5) { float wl=dot(wall,vec3(.3,.59,.11)), tl=max(dot(tint,vec3(.3,.59,.11)),.02); wall=mix(wall,tint*mix(vec3(1.),vec3(.8,.85,1.35),.6)*wl/tl*mix(.75,1.25,smoothstep(.05,.6,tl)),.62); }\n      ' : '';
  // the wall by day, in the terms of js/map3d/paint.js TOWN, whose own wall it is drawn in place of: y the height over the street and hh the wall's (both in heights at 2.5), vWin.x along it in map units, seed the building's number
  const wall = form => `if (m3dWh > .5 && m3dWh < 7.5 && m3dTy < .5) {
      float hb = hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .080 : .066, top = hh-.012, v = fract(seed*7.3), rise1 = smoothstep(.13,.6,hh);
      float rows = m3dRw > .5 ? m3dRw : max(1.,floor((top-.012-hb)/.056+.5)), rh = (top-.012-hb)/rows; vec2 gc = vec2(vWin.x/.05, (y-hb)/rh), ga = fwidth(gc), gf = fract(gc);
      float body = smoothstep(hb-.002,hb+.002,y)*(1.-smoothstep(top-.012,top-.008,y)), near = 1.-smoothstep(.25,.7,max(ga.x,ga.y));
      float pr = fract(sin(dot(floor(gc),vec2(41.3,17.9)))*24634.63), fyy = fwidth(y), seeC = 1.-smoothstep(.02,.05,fyy);
      vec3 wall0 = vFab.rgb, face = wall0, trim = vec3(.78,.74,.64), pane = mix(vec3(.022,.040,.062),vec3(.075,.140,.205),clamp(.55*yf+.5*pr*near,0.,1.));
      float win = 0., up = 0., dn = 0., sash = 0.; float corn = .016, cornK = .75; vec3 cc = trim;
      if (m3dWh < 2.5) {          // brick: two punched windows to a bay, a pale lintel and sill to each, a stone course every fourth floor, a cornice of stone or green copper
        float x = fract(gc.x*3.), ax = ga.x*3.; win = m3dBox(x,.27,.73,ax)*m3dBox(gf.y,.18,.76,ga.y); up = m3dBox(x,.20,.80,ax)*m3dBox(gf.y,.76,.88,ga.y); dn = m3dBox(x,.22,.78,ax)*m3dBox(gf.y,.11,.18,ga.y);
        sash = win*m3dBox(gf.y,.45,.50,ga.y); trim = v < .7 ? vec3(.62,.54,.42) : vec3(.70,.67,.60);
        face *= 1.-.10*near*m3dBox(fract(gc.y*6.),0.,.25,ga.y*6.); if (rows > 4.5) face = mix(face,trim,.8*m3dBox(mod(gc.y+.12,4.),0.,.12,ga.y));
        corn = .022; cc = v < .16 ? vec3(.17,.29,.24) : trim; cornK = .95;
      } else if (m3dWh < 3.5) {   // terracotta and stone: upright piers, tall windows in pairs between them with a sunk panel under each, a darker foot of a storey more, a deep cornice, a belt below the top floors
        float bay = m3dBox(gf.x,.14,.86,ga.x), pairs = m3dBox(gf.x,.17,.47,ga.x)+m3dBox(gf.x,.53,.83,ga.x);
        win = pairs*m3dBox(gf.y,.22,.88,ga.y); face *= 1.-.26*bay; face *= 1.+.10*(1.-bay); sash = win*m3dBox(gf.y,.60,.64,ga.y);
        if (rows > 5.5) { float b1 = smoothstep(1.-ga.y,1.+ga.y,gc.y); face *= mix(.70,1.,b1); face = mix(face,wall0*1.18,.9*m3dBox(gc.y,.96,1.10,ga.y)); float tb = floor(rows*.78); face = mix(face,wall0*1.2,.9*m3dBox(gc.y,tb-.06,tb+.12,ga.y)); face *= 1.-.25*m3dBox(gc.y,tb-.16,tb-.06,ga.y); }
        corn = .028; cc = wall0*1.15+.03; cornK = 1.;
      } else if (m3dWh < 4.5) {   // concrete: windows in ribbons from end to end, plain bands between, a shallow upright every other bay
        win = m3dBox(gf.y,.36,.86,ga.y); float post = m3dBox(fract(gc.x*.5),.0,.05,ga.x*.5), mul = m3dBox(fract(gc.x*3.),0.,.10,ga.x*3.)*near; win *= 1.-post; sash = win*mul;
        face *= 1.+.10*m3dBox(gf.y,.0,.10,ga.y)-.10*m3dBox(gf.y,.26,.36,ga.y); if (v < .4) face = mix(face,mix(wall0,vec3(.10,.17,.19),.55),(1.-m3dBox(gf.y,.36,1.,ga.y))*(1.-post)*.8);
        corn = .008; cc = wall0*.8; cornK = .6;
      } else if (m3dWh < 5.5) {   // stucco: one broad window to a bay in a white surround, a white line under the parapet
        float w2 = step(.5,v), x = fract(gc.x*(2.+w2)), ax = ga.x*(2.+w2); win = m3dBox(x,.25,.75,ax)*m3dBox(gf.y,.24,.78,ga.y); float fr = m3dBox(x,.17,.83,ax)*m3dBox(gf.y,.16,.87,ga.y);
        trim = vec3(.80,.77,.70); face = mix(face,trim,clamp(fr-win,0.,1.)*.9); sash = win*max(m3dBox(gf.y,.49,.54,ga.y),(1.-w2)*m3dBox(x,.48,.52,ax)); corn = .013; cc = trim; cornK = .9;
      } else if (m3dWh < 6.5) {   // a loft: a wide steel window of small panes to each bay between brick or painted piers
        win = m3dBox(gf.x,.12,.88,ga.x)*m3dBox(gf.y,.16,.86,ga.y); sash = win*near*max(m3dBox(fract((gf.x-.12)*6.58),0.,.16,ga.x*6.58),m3dBox(fract((gf.y-.16)*5.7),0.,.16,ga.y*5.7));
        pane = mix(pane,vec3(.12,.19,.22),.5); up = m3dBox(gf.x,.10,.90,ga.x)*m3dBox(gf.y,.86,.93,ga.y); trim = wall0*.62; corn = .012; cc = wall0*.75;
      } else {                    // new panels: tall windows that step sideways from floor to floor, a panel of a second colour beside each
        float x = fract(gc.x+.5*mod(floor(gc.y),2.)*step(.35,v)); win = m3dBox(x,.10,.60,ga.x)*m3dBox(gf.y,.08,.92,ga.y); vec3 c2 = ${PANEL2};
        face = mix(face,c2,m3dBox(x,.62,.84,ga.x)*m3dBox(gf.y,.08,.92,ga.y)*.85); face *= 1.-.12*m3dBox(gf.y,0.,.06,ga.y); corn = .006; cc = vec3(.10,.11,.12); cornK = .8;
      }
      face = mix(face,trim,clamp(up+dn,0.,1.)*body*.85);
      pane *= 1.-.55*near*m3dBox(gf.y,.66,.90,ga.y); { float fs = smoothstep(.2,.8,dot(normalize(m3dNw.xz+1e-5),normalize(m3dSl.xz+1e-5)))*(1.-m3dFlat()); pane += near*fs*vec3(.55,.42,.24)*step(.90,pr); pane = mix(pane,vec3(.20,.33,.44),.55*near*step(pr,.16)); }
      pane = mix(pane,mix(trim,wall0,.3)*.8,clamp(sash,0.,1.)*.75);
      face = mix(face,pane,win*body*.94);
      float cb = smoothstep(top-corn-fyy,top-corn+fyy,y); face = mix(face,cc,cb*cornK*seeC); face *= 1.-.42*m3dBox(y,top-corn-.011,top-corn,fyy)*seeC;
      face *= mix(vec3(.80,.86,.96),vec3(1.05,1.03,1.),smoothstep(0.,.75,yf)*rise1+.4*(1.-rise1));
      ${form ? 'face = mix(face,m3dForm(face,m3dNw,m3dSl,y,yf),.62);' : ''}
      diffuseColor.rgb = mix(mix(diffuseColor.rgb,face,day),vFab.rgb,.5*uHeroL);
    } else `;
  // windows at a real floor's height: a floor 3.2 m, the ground floor 3.8 m (4.6 on a taller building), windows about 1.1 m wide, two or three to seven metres. HB, FL: the street floor's height and a floor's, as js/map3d/paint.js and real.js have them and as
  // they are here, in heights at 2.5; m3dWh tells which holds. hb(b, h), fl(b): the same for js/map3d/real.js's sums
  const HB = '(m3dWh > .5 ? .080 : .105) : (m3dWh > .5 ? .066 : .088)', FL = '(m3dWh > .5 ? .056 : .058)', floors = s => s.split('hh > .3 ? .105 : .088').join('hh > .3 ? ' + HB).split('-hb)/.058+.5').join('-hb)/' + FL + '+.5'), hb = (b, h) => h > 0.9 ? 0.13 : h > 0.3 ? (b.wh ? 0.080 : 0.105) : b.wh ? 0.066 : 0.088, fl = b => b.wh ? 0.056 : 0.058;
  const WIN = 'if (st < .5) { if (v > .55) {', put = (s, a, b) => { if (!s.includes(a)) console.warn('3D map, San Francisco close up: not found in the shader: ' + a.slice(0, 50)); return s.replace(a, () => b); };
  const town = (s, form) => { s = put(floors(s), WIN, 'if (st < .5) { if (m3dWh > .5) { float nb = v > .45 ? 3. : 2.; gf.x = fract(gc.x*nb); ga.x *= nb; lo = vec2(v > .45 ? .27 : .24,.25); hi = vec2(1.-lo.x,.80); } else if (v > .55) {'); return WD ? put(s, 'if (m3dTy > .5) {', wall(form) + 'if (m3dTy > .5) {') : s; };

  // ---- the roofs ----
  // An outline P (the solid on its left, as js/map3d/land.js winds rings) drawn in by w from every side: { q: its points, at: which of them each point of P goes to }, or null where it cannot be. A side too short to be left at that distance goes, its two ends to one point
  function inset(P, n, w) {
    const E = []; for (let k = 0; k < n; k++) { const c = (k + 1) % n, x = P[k * 2], z = P[k * 2 + 1], dx = P[c * 2] - x, dz = P[c * 2 + 1] - z, l = Math.hypot(dx, dz); if (l > 1e-5) E.push({ k, ux: dx / l, uz: dz / l, x: x - dz / l * w, z: z + dx / l * w, l }); }
    let Q; for (;;) { const m = E.length; if (m < 3) return null; Q = [];
      for (let i = 0; i < m; i++) { const a = E[(i + m - 1) % m], b = E[i], D = a.ux * b.uz - a.uz * b.ux; if (Math.abs(D) < 0.02) { if (a.ux * b.ux + a.uz * b.uz < 0 || Math.abs((b.x - a.x) * a.uz - (b.z - a.z) * a.ux) > 1e-3 * w + 1e-6 + Math.abs(D) * (a.l + b.l)) return null; Q.push(b.x, b.z); continue; }
        const t = ((b.x - a.x) * b.uz - (b.z - a.z) * b.ux) / D; Q.push(a.x + a.ux * t, a.z + a.uz * t); }
      let worst = -1, least = 1e-6; for (let i = 0; i < m; i++) { const c = (i + 1) % m, s = (Q[c * 2] - Q[i * 2]) * E[i].ux + (Q[c * 2 + 1] - Q[i * 2 + 1]) * E[i].uz; if (s < least) { least = s; worst = i; } } if (worst < 0) break; E.splice(worst, 1); }
    // (is it so far from every side everywhere? A roof with a neck narrower than twice w has its sides cross there)
    for (let i = 0, m = E.length; i < m; i++) { const c = (i + 1) % m; for (const t of [0, 0.5]) { const x = Q[i * 2] + (Q[c * 2] - Q[i * 2]) * t, z = Q[i * 2 + 1] + (Q[c * 2 + 1] - Q[i * 2 + 1]) * t; let inR = false; for (let k = 0, j = n - 1; k < n; j = k++) { const ax = P[j * 2], az = P[j * 2 + 1], bx = P[k * 2], bz = P[k * 2 + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inR = !inR; let u = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const ex = ax + dx * u - x, ez = az + dz * u - z; if (ex * ex + ez * ez < w * w * 0.9409) return null; } if (!inR) return null; } }
    const at = new Array(n), m = E.length; for (let k = 0; k < n; k++) { let i = E.findIndex(e => e.k >= k); if (i < 0) i = 0; at[k] = i; }   // (a point goes to where the last side before it that stayed meets the first after it)
    return { q: Q, at, m };
  }
  // the roof of three or four sides (most are): cut along the lines that lie as far from one side as from the next, a point or a ridge in the middle, so each piece is told its distance from its own side and no other: { q, u, tri, s }: the points in the middle, how far each is told to be from the
  // sides (s times as far as it is: on a narrow roof the line is that much finer and nearer the edge, LINE in is always past it), and the pieces, by their corners' numbers (P's own first, then q's). null where a corner turns inwards; false where the middle is nearer than LEAST
  const LEAST = 0.0192, LINE = 0.03, fine = r => Math.max(1, LINE / (0.62 * r));
  function hip(P, n) {
    const E = []; for (let k = 0; k < n; k++) { const c = (k + 1) % n, dx = P[c * 2] - P[k * 2], dz = P[c * 2 + 1] - P[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 1e-5) return null; E.push([-dz / l, dx / l, (P[k * 2] * -dz + P[k * 2 + 1] * dx) / l]); }   // (each side: which way is in, and where it lies along that)
    for (let k = 0; k < n; k++) { const a = E[k], b = E[(k + 1) % n]; if (a[0] * b[1] - a[1] * b[0] < 0.02) return null; }
    // the point as far (t) from three sides: a . (x, z) - t = c
    const mid = (a, b, c) => { const p = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], q = [b[0] - c[0], b[1] - c[1], b[2] - c[2]], D = p[0] * q[1] - p[1] * q[0]; if (Math.abs(D) < 1e-9) return null; const x = (p[2] * q[1] - p[1] * q[2]) / D, z = (p[0] * q[2] - p[2] * q[0]) / D; return [x, z, a[0] * x + a[1] * z - a[2]]; };
    if (n === 3) { const m = mid(...E); return !m ? null : m[2] < LEAST ? false : { q: [m[0], m[1]], u: [m[2] * fine(m[2])], tri: [0, 1, 3, 1, 2, 3, 2, 0, 3], s: fine(m[2]) }; }
    const M = [0, 1, 2, 3].map(k => mid(E[(k + 3) % 4], E[k], E[(k + 1) % 4])); let k = -1; for (let i = 0; i < 4; i++) if (M[i] && M[i][2] > 0 && (k < 0 || M[i][2] < M[k][2])) k = i; if (k < 0) return null; const a = M[k], b = M[(k + 2) % 4]; if (!b || !(b[2] >= a[2] - 1e-9)) return null;   // (side k is the first to go as the outline draws in; the one across from it goes last)
    if (a[2] < LEAST) return false; const p = i => (k + i) % 4; return { q: [a[0], a[1], b[0], b[1]], u: [a[2] * fine(a[2]), b[2] * fine(a[2])], s: fine(a[2]), tri: [p(0), p(1), 4, p(1), p(2), 5, p(1), 5, 4, p(2), p(3), 5, p(3), p(0), 4, p(3), 4, 5] };
  }
  // the roof with its line: any other outline has a band along its sides, to w in, and the middle in one piece (mid). w: the widest of LINES it has room for: as wide again as three fifths of it must be left in the middle, or the line would run into the one along the side
  // across. null: too narrow for a line, and the roof is plain
  const LINES = [LINE, 0.024, 0.019, 0.015, 0.012];
  const line = (P, n) => { if (n < 5) { const h = hip(P, n); if (h) { stat.lined++; return h; } if (h === false) { stat.plain++; return null; } }
    for (const w of LINES) if (inset(P, n, w * 1.6)) { const r = inset(P, n, w); if (r) { stat.lined++; const tri = []; for (let k = 0; k < n; k++) { const c = (k + 1) % n, i = n + r.at[k], j = n + r.at[c]; tri.push(k, c, j); if (i !== j) tri.push(k, j, i); } return { q: r.q, u: new Array(r.m).fill(LINE), tri, mid: true, s: LINE / w }; } } stat.plain++; return null; };

  // ---- the street wall ----
  // An outline's jogs under JOG metres squared up (always inwards, so none runs into its neighbour), then every side that has a neighbour's side before it within GAP metres carried over to it. What the scan has on such a roof goes with its edge; what is made up to stand on it is still laid
  // out by the outline as it was (b.lay, and lay of a storey's), so it stays where it was. In steps: it yields after each few buildings
  const JOG = 1.2, GAP = 2.2;
  // how far a point is from the nearest side of an outline it stands in, 9 at most; -1: it does not stand in it
  const deep = (P, x, z) => { let d = 81, inR = false; for (let n = P.length, k = 0, j = n - 2; k < n; j = k, k += 2) { const ax = P[j], az = P[j + 1], bx = P[k], bz = P[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inR = !inR;
      let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - x, ez = az + dz * t - z, q = ex * ex + ez * ez; if (q < d) d = q; } return inR ? Math.sqrt(d) : -1; };
  const area = P => { let a = 0; for (let k = 0, n = P.length, j = n - 2; k < n; j = k, k += 2) a += P[j] * P[k + 1] - P[k] * P[j + 1]; return a / 2; };
  const reach = (P, x, z) => { let d = Infinity, X = x, Z = z, v = -1; for (let n = P.length, k = 0, j = n - 2; k < n; j = k, k += 2) { const ax = P[j], az = P[j + 1], dx = P[k] - ax, dz = P[k + 1] - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0, px = ax + dx * t, pz = az + dz * t, q = Math.hypot(px - x, pz - z); if (q < d) { d = q; X = px; Z = pz; } if (Math.hypot(P[k] - x, P[k + 1] - z) < 0.004) v = k; } return [d, X, Z, v]; };
  const square = (P, J) => { let did = 0; for (let g = 0; g < 40 && P.length > 8; g++) { let hit = false; const n = P.length / 2, at = k => { k = (k + n) % n; return [P[k * 2], P[k * 2 + 1]]; };
      for (let k = 0; k < n && !hit; k++) { const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], l = Math.hypot(c[0] - b[0], c[1] - b[1]); if (l > J) continue; const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - c[0], vz = d[1] - c[1], lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 1e-6 || lv < 1e-6) continue; const co = (ux * vx + uz * vz) / lu / lv, cr = (ux * vz - uz * vx) / lu / lv; let Q = null;
        if (co > 0.96 && Math.min(lu, lv) > l) { const off = ((c[0] - b[0]) * uz - (c[1] - b[1]) * ux) / lu;   // (how far out, off the solid's side, the next side lies: the one further out comes in)
          if (off < 0) { const nx = uz / lu, nz = -ux / lu; Q = [[a[0] + nx * off, a[1] + nz * off], null, null, d]; } else { const nx = vz / lv, nz = -vx / lv; Q = [a, null, null, [d[0] - nx * off, d[1] - nz * off]]; } }
        else if (co > 0.2 && Math.abs(cr) > 0.2 || Math.abs(co) <= 0.2) { if (cr <= 0) continue; const t = ((c[0] - b[0]) * vz - (c[1] - b[1]) * vx) / (ux * vz - uz * vx); if (t > 0 && t * lu < J * 1.5) Q = [a, [b[0] + ux * t, b[1] + uz * t], null, d]; }
        if (!Q) continue; const T = P.slice(), I = [k - 1, k, k + 1, k + 2].map(i => (i + n) % n); I.forEach((i, j) => { if (Q[j]) { T[i * 2] = Q[j][0]; T[i * 2 + 1] = Q[j][1]; } }); const drop = new Set(I.filter((_, j) => !Q[j])), R = []; for (let i = 0; i < n; i++) if (!drop.has(i)) R.push(T[i * 2], T[i * 2 + 1]); const A = area(P), B = area(R); if (R.length < 8 || !(B > A * 0.85 && B < A * 1.1)) continue; P = R; hit = true; did++; }
      if (!hit) break; } return [P, did]; };
  // (kept: the outlines worked out, for a city made again when a landmark's model did not come, js/map3d.js standAgain: taken as they are, in one short go; a building that was not there the first time keeps its own)
  let kept = null; const who = b => b.cx * 1e6 + b.cz;
  function* tidying(grid, CELL, K) {
    const all = new Set(), by2 = new Map(); let i = 0; for (const l of grid.values()) { for (const b of l) if (b.town && b.hero == null && !b.gone && !b.deck && !(b.base > 0) && !(b.real && b.real.w) && b.n <= 60 && b.h > 2.5 && !all.has(b)) { all.add(b); const k = Math.ceil(Math.log2(b.area) * 2), l = by2.get(k); if (l) l.push(b); else by2.set(k, [b]); } if ((++i & 15) === 0) yield; } yield;
    // (the largest first; sorted a size at a time, all at once being a long step on a slow phone)
    let L = []; for (const k of [...by2.keys()].sort((a, b) => b - a)) { L = L.concat(by2.get(k).sort((u, v) => v.area - u.area)); yield; }
    const J = JOG * K, G = GAP * K; stat.buildings = L.length; if (!kept) stat.jogged = stat.closed = 0; yield;
    const poly = new Map(), was = b => Array.from(b.p.subarray(0, b.n * 2)), of = b => { let P = poly.get(b); if (!P) poly.set(b, P = was(b)); return P; };
    if (kept) for (const b of L) { const R = kept.get(who(b)); if (R) poly.set(b, R); }
    else {
    for (const b of L) { if (b.n > 4) { const [P, did] = square(was(b), J); if (did) { stat.jogged++; poly.set(b, P); } } if ((++i & 15) === 0) yield; }
    // the way from a point out along [nx, nz] to the first side of a neighbour
    const ray = (x, z, nx, nz, near) => { let best = Infinity; for (const P of near) for (let n = P.length, k = 0, j = n - 2; k < n; j = k, k += 2) { const dx = P[k] - P[j], dz = P[k + 1] - P[j + 1], D = nx * dz - nz * dx; if (Math.abs(D) < 1e-9) continue; const ax = P[j] - x, az = P[j + 1] - z, t = (ax * dz - az * dx) / D; if (!(t > -0.3 * K && t < best)) continue; const s = (ax * nz - az * nx) / D; if (s >= 0 && s <= 1) best = t; } return best; };
    for (const b of L) { if ((++i & 3) === 0 || b.area > 0.05) yield; const P = of(b), n = P.length / 2, near = new Set(); for (let i = Math.floor((b.x0 - G * 2) / CELL); i <= Math.floor((b.x1 + G * 2) / CELL); i++) for (let j = Math.floor((b.z0 - G * 2) / CELL); j <= Math.floor((b.z1 + G * 2) / CELL); j++) for (const c of grid.get(i * 8192 + j) || []) if (c !== b && !c.gone && c.h > 2.5 && c.x0 < b.x1 + G && c.x1 > b.x0 - G && c.z0 < b.z1 + G && c.z1 > b.z0 - G) near.add(c); if (!near.size) continue;
      const N = [...near].map(c => [of(c), c.x0 - G * 2, c.z0 - G * 2, c.x1 + G * 2, c.z1 + G * 2]), E = [];   // (each neighbour as it is by now, and a box it cannot be outside of)
      let any = 0; for (let k = 0; k < n; k++) { if ((k & 7) === 7) yield; const c = (k + 1) % n, ax = P[k * 2], az = P[k * 2 + 1], dx = P[c * 2] - ax, dz = P[c * 2 + 1] - az, l = Math.hypot(dx, dz) || 1e-9, nx = dz / l, nz = -dx / l; let o0 = 0, o1 = 0;
        const by = l > 2 * K ? N.filter(q => q[1] < Math.max(ax, ax + dx) + Math.max(0, nx * G) && q[3] > Math.min(ax, ax + dx) + Math.min(0, nx * G) && q[2] < Math.max(az, az + dz) + Math.max(0, nz * G) && q[4] > Math.min(az, az + dz) + Math.min(0, nz * G)).map(q => q[0]) : [];
        if (by.length) { const h = [0.08, 0.3, 0.5, 0.7, 0.92].map(t => ray(ax + dx * t, az + dz * t, nx, nz, by)), good = h.filter(v => v <= G); if (good.length >= 3) { const g = v => v <= G ? Math.max(0, v) : Math.max(0, Math.min(...good)); o0 = g(h[0]); o1 = g(h[4]); const over = Math.max(0, ...[1, 2, 3].map(i => h[i] <= G ? o0 + (o1 - o0) * i / 4 - Math.max(0, h[i]) : 0)); o0 = Math.max(0, o0 - over); o1 = Math.max(0, o1 - over); if (Math.max(o0, o1) > 0.05 * K) any++; else o0 = o1 = 0; } }
        E.push([ax + nx * o0, az + nz * o0, P[c * 2] + nx * o1, P[c * 2 + 1] + nz * o1]); }
      if (!any) continue; const R = []; for (let k = 0; k < n; k++) { const u = E[(k + n - 1) % n], v = E[k], x = P[k * 2], z = P[k * 2 + 1], ux = u[2] - u[0], uz = u[3] - u[1], vx = v[2] - v[0], vz = v[3] - v[1], D = ux * vz - uz * vx, m = Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1; let X, Z; if (Math.abs(D) / m > 0.35) { const t = ((v[0] - u[0]) * vz - (v[1] - u[1]) * vx) / D; X = u[0] + ux * t; Z = u[1] + uz * t; } else { X = (u[2] + v[0]) / 2; Z = (u[3] + v[1]) / 2; } if (Math.hypot(X - x, Z - z) > G * 1.6) { X = x; Z = z; } R.push(X, Z); }
      const A = area(P), B = area(R); let fine = B > A * 0.98 && B < A * 1.5; for (let k = 0; k < n && fine; k++) { const c = (k + 1) % n; if ((R[c * 2] - R[k * 2]) * (P[c * 2] - P[k * 2]) + (R[c * 2 + 1] - R[k * 2 + 1]) * (P[c * 2 + 1] - P[k * 2 + 1]) <= 0) fine = false; } if (!fine) continue; stat.closed++; poly.set(b, R); }
    const M = new Map(); for (const b of L) { if ((++i & 63) === 0) yield; const R = poly.get(b); if (R && (R.length !== b.n * 2 || R.some((v, i) => Math.abs(v - b.p[i]) > 1e-6))) M.set(who(b), R); } kept = M; yield;
    const was2 = Object.assign({}, stat); for (const m of [4, 6]) for (const b of L.filter(b => m === 4 ? b.n === 4 : b.n > 5).slice(0, 24)) { line(was(b), b.n); yield; } Object.assign(stat, was2); }   // (the roofs' line gone through a few times, so that the first building made does not wait for the browser to ready it)
    // (then each takes its new outline, all of them after the last is worked out)
    for (const b of L) { if ((++i & 15) === 0) yield; const R = poly.get(b), P0 = b.p; if (!R || R.length === b.n * 2 && !R.some((v, i) => Math.abs(v - P0[i]) > 1e-6)) continue; const lay = P0.length === b.n * 2 ? P0 : P0.slice(0, b.n * 2);
      if (R.real) b.real = R.real; else if (b.real && b.real.m && b.real.m.length) R.real = b.real = Object.assign({}, b.real, { m: b.real.m.map(q => { if (q[5]) return q; const S = Array.from(q[2]), o = q.slice(); let moved = false; for (let k = 0; k < S.length; k += 2) { const [d, , , v] = reach(lay, S[k], S[k + 1]); if (d > 0.35 * K) continue; let e = reach(R, S[k], S[k + 1]);
        if (v >= 0) { let bd = 3.5 * K; for (let i = 0; i < R.length; i += 2) { const h = Math.hypot(R[i] - S[k], R[i + 1] - S[k + 1]); if (h < bd) { bd = h; e = [h, R[i], R[i + 1]]; } } } if (e[0] < 3.5 * K) { moved = true; S[k] = e[1]; S[k + 1] = e[2]; } } if (moved && Math.abs(area(S)) > Math.abs(area(q[2])) * 0.7) { S.lay = q[2]; o[2] = S; } return o; }) });
      b.lay = lay; b.p = Float32Array.from(R); b.n = R.length / 2; b.x0 = b.z0 = Infinity; b.x1 = b.z1 = -Infinity; for (let k = 0; k < R.length; k += 2) { b.x0 = Math.min(b.x0, R[k]); b.x1 = Math.max(b.x1, R[k]); b.z0 = Math.min(b.z0, R[k + 1]); b.z1 = Math.max(b.z1, R[k + 1]); } }
  }

  // focus: what is left of the blur at the picture's top and bottom (js/map3d/post.js), by where the camera looks: none over HOME (e: the camera's matrix; d: how far off the middle of the view is)
  const focus = (e, d) => 1 - near(e[12] - e[8] * d, e[14] - e[10] * d, 4);
  M3D.close = { walls: !!WD, HEAD, SHADE, EDGE, TAP, ground, town, floors, hb, fl, READ, VERT, NIGHT, give, records, record, guess, inset, hip, line, deep, tidying, focus, near, MATERIALS, WALLS, PLAIN, report: () => stat };
})();
