// Seven by Seven, the 3D map: the real buildings. Loaded only when the 3D map is wanted (index.html), after js/map3d/land.js and
// js/map3d/buildings.js. In the four areas that file covers (the core of San Francisco, the city's tall buildings, downtown
// Oakland, the Las Vegas Strip) every outline is stood up from its footprint to its height, on the ground where it is, in place
// of what js/map3d/fabric.js and the filler towers of js/map3d/models.js make up there.
// Where js/map3d/era.js has the City's record of a building, its walls are those of its time and use, with as many rows of windows as it has floors (dated below).
// Where js/map3d/roof.js has the colour of its roof, seen from the air, its roof is drawn in that tone (ROOFC below).
// Where js/map3d/scan.js has its roof from the laser scan, it stands to that height, with the steps, rooftop rooms or gable the roof really has in place of made-up ones (scanned below).
// Two halves, as the fabric has. make(data, env) unpacks the outlines, sorts them by square of the map (a chunk) and answers the
// fabric's questions (is a point built on, is it in the part of town where every building is real); chunk(ix, iz) makes one
// square's buildings as one merged shape: plain numbers in typed arrays, no THREE in it. gl(THREE, U) draws a chunk with the
// fabric's own uniforms: a building's colour is read from the texture of place colours (so a lens, a fade or the quiz recolours it
// for nothing), mixed towards the pale of the look, further for a tower; it grows from the ground as the map comes close; its
// windows are lit at night. Heights: metres times V (see below) on a map where one unit is about 143 m.
// The looks (env.look, the look given to gl; ?m3d-look=a|b|c, '0' or none: the plain buildings they were): a flat roof is cut as a
// fan from its middle where the outline allows (every edge seen from the middle), each roof vertex carrying its distance from the
// roof's edge, so the shader draws a coping and an inset top for no triangles; plant rooms on the large roofs, a stepped or a
// chamfered crown and a mast on the tallest; walls of four kinds chosen per building from its tint (punched windows, vertical
// ribs, horizontal bands, a glass face), a base band at the street and a cornice, each lit in its own way at night.
// A chunk is made in two forms: as it stands from afar (the walls, a flat roof, the largest plant room on it), and near, with what only shows
// close in (a parapet, tanks, gardens, vents, panels and skylights on the roofs, awnings and canopies at the street). js/map3d.js draws the
// near form of the chunks by the camera and the far one of the rest (rbNear), so the small things cost nothing where they are under a few pixels.
// World frame: x = map x, z = map y (south), y = up. Defines window.M3D.real.
(function () {
  'use strict';
  const M3D = window.M3D, land = M3D && M3D.land; if (!land) return;
  const Geom = window.Geom, K = 1 / land.UNIT_M;
  const CS = 6;                                   // the side of a chunk, in map units
  const V = M3D.hx();                            // heights are drawn V times the map's scale (js/map3d/land.js HX), as the landmark models' are close in (Salesforce Tower, the Pyramid), so they stand among their real neighbours as in life (and as the models grow from afar, uRise, these grow with them)
  const SV = V / 2.5;                             // V against the 2.5 the looks were drawn for: what stands on a roof is that much lower, and the walls' floors, bands and kinds are read in heights at 2.5 (vert), so a building keeps its real floors and its look
  const TALL = 60;                                // a building this tall (metres) or taller stands from the city-wide view inwards (tall below), the rest arrive by chunk as the camera comes near
  const CELL = 1.5;                               // the grid that answers "is this point built on"
  const RM = 0.034;                               // a little under the margin js/map3d/roads.js keeps round a roadway (near: its half width and 0.035, about 5 m): a corner that far inside the roads' band is on the roadway (settle)
  const STOREY = 4 / land.UNIT_M * V, LIP = land.BEV ? land.BEV * Math.sqrt(1 - Math.max(0, 1 - STOREY / land.BEV) ** 2) : 0;   // a storey of a shop or a hotel's ground floor, 4 m, as the map draws heights; how far out over the rounded edge of a top (a quarter of a circle) the ground is a storey lower: 9.8 m
  const EDGE = land.BEV || 0;                     // a corner on the rounded edge of its place's top (within this of the flat top) counts as on it (settle below)
  const RT = 1.5 * K;                              // pieces of one building this close (1.5 m) touch (kin below)
  const FAR = 300;                                // an outline further than this from its area's origin, in map units (about 43 km), is not a building of that area
  let RX = new Float64Array(66), RZ = new Float64Array(66);   // a ring's points, for the roofs of the looks (shape below)
  const ROADSIDE = !/[?&]m3d-roadside=old(?:&|$)/.test(location.search), WALLR = K, SHOW = 3, FLARE = 0.8, SHOULDER = [[1.8, 3], [1.2, 2.1], [1, 1.8]], TOWN = [[-122.52, 37.705], [-122.376, 37.812]].map(q => Geom.proj(q));   // ?m3d-roadside=old: the real buildings beside a freeway or a ramp left out where its bank or the margin round it touches them, as it was, to compare (settle: roadside); how far such a building's walls stay from the road, its barrier and its lamps (1 m); how far its roof stands over a road's bank at its walls (a storey, 3 m); and of js/map3d/roads.js: how far from a ramp's end its mouth may widen, the shoulders left and right by class in metres, San Francisco's box (inTown)
  const DT = !/[?&]m3d-detail=0(?:&|$)/.test(location.search);   // ?m3d-detail=0: no shopfronts, awnings, parapets or things on the roofs, the plant rooms as they were, to compare
  const EON = !/[?&]m3d-era=0(?:&|$)/.test(location.search) && !!(M3D.eraData && Array.isArray(M3D.eraData.areas));   // ?m3d-era=0, or js/map3d/era.js missing: every building's look is picked by its number alone, as it was
  const RON = !/[?&]m3d-roof=0(?:&|$)/.test(location.search) && !!(M3D.roofData && Array.isArray(M3D.roofData.areas));   // ?m3d-roof=0, or js/map3d/roof.js missing: every roof its neighbourhood's colour, as it was
  const SON = /[?&]m3d-scan=off(?:&|$)/.test(location.search) || !(M3D.scanData && Array.isArray(M3D.scanData.areas)) ? 0 : /[?&]m3d-scan=heights(?:&|$)/.test(location.search) ? 1 : 2;   // ?m3d-scan=off, or js/map3d/scan.js missing: every height and roof as they were; ?m3d-scan=heights: the scan's heights, the roofs as they were
  const FIRSTS = { oakland: /[?&]m3d-oakland=old(?:&|$)/.test(location.search), vegas: /[?&]m3d-vegas(?:low)?=old(?:&|$)/.test(location.search) };   // ?m3d-oakland=old, ?m3d-vegaslow=old (and ?m3d-vegas=old, the older Strip, whose lower buildings were not there either): of that area only the outlines its list says come first (js/map3d/buildings.js first: those of 15 m or taller, on the Strip the very wide ones too), as before it had its lower ones
  // the made-up trees of the Strip (planted, below) that would stand on a street, the Grand Prix track or a hotel's or a lot's driveway: by hand, each looked for in the aerial photo of May 2024 (tools/roof3d), as neither the map nor its data has those
  const PAVED = [[-115.1676, 36.09883], [-115.16186, 36.10937], [-115.16324, 36.11022], [-115.1774, 36.12495], [-115.17271, 36.13208], [-115.17111, 36.13139], [-115.16979, 36.13155], [-115.15516, 36.1302], [-115.15516, 36.13115], [-115.15516, 36.13862], [-115.15068, 36.14068], [-115.15064, 36.14013], [-115.16233, 36.1478], [-115.15065, 36.13685], [-115.15516, 36.13682]].map(q => Geom.proj(q));
  // San Francisco's piers (?m3d-piers=old, or no painted look: any outline there a building like the others; the plain look, should the painted one fail (js/map3d.js lookGiveUp), stands plain boxes on the same low decks): the fronts along the Embarcadero, by hand: the pier's number and a point (lon, lat) on its
  // front, in the middle of its arch. An outline that stands on a pier's deck, or holds one of these points, is drawn by wharf below
  // SHEDS: the sheds on Fort Mason's three piers, which the outlines leave out, by hand from the piers' own plans (drawn only on a low deck)
  const SHEDS = [[[-122.42993, 37.80794], [-122.43034, 37.80788], [-122.43058, 37.80907], [-122.43016, 37.80912]], [[-122.43106, 37.80749], [-122.43134, 37.80745], [-122.43168, 37.80894], [-122.43141, 37.80898]], [[-122.43213, 37.80731], [-122.43230, 37.80729], [-122.43256, 37.80845], [-122.43239, 37.80847]]];
  const PIERS = !/[?&]m3d-piers=old(?:&|$)/.test(location.search) && M3D.paint && M3D.paint.PIER0 ? [['35', -122.40628, 37.80721], ['33', -122.40528, 37.80675], ['31', -122.40415, 37.80618], ['29', -122.40310, 37.80540], ['23', -122.40072, 37.80317], ['19', -122.40000, 37.80235],
    ['17', -122.39917, 37.80157], ['15', -122.39868, 37.80083], ['9', -122.39793, 37.80002], ['5', -122.39640, 37.79840], ['3', -122.39576, 37.79765], ['1', -122.39500, 37.79690],
    ['24', -122.38795, 37.78942], ['26', -122.38775, 37.78885], ['28', -122.38745, 37.78793], ['38', -122.38798, 37.78255]].map(([n, x, y]) => [n, ...Geom.proj([x, y])]) : null;
  const PF = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71222', 8: '75757', 9: '75717', P: '75744', I: '22222', E: '74647', R: '75655' };   // (its letters: five rows of three points, each row a digit's three bits)
  // Outlines of the data that are no building to stand here, found by area, middle, height (metres) and number of points; every other outline is as it was.
  // They still count as built on (solid below: nothing made up stands there) and keep their number, so no other building's look moves. ?m3d-place=old: all drawn, to compare
  const GONE = /[?&]m3d-place=old(?:&|$)/.test(location.search) ? [] : [
    ['sf-core', -122.39005, 37.77772, 70, 4], ['sf-core', -122.38819, 37.77846, 65, 4], ['sf-core', -122.38846, 37.77903, 60, 5],   // Oracle Park: three slim parts of the ballpark (building:part, 60 to 70 m), by their place and shape its light towers and scoreboard
    ['sf-core', -122.40128, 37.78940, 12, 5], ['sf-core', -122.40144, 37.78935, 12, 28], ['sf-core', -122.39681, 37.79292, 12, 13],   // Market Street: Montgomery (its first row is two outlines, one on the other) and Embarcadero stations, underground
    ['sf', -122.46830, 37.77205, 38, 4], ['sf', -122.46830, 37.77206, 43, 4], ['sf', -122.46830, 37.77206, 46, 4], ['sf', -122.46830, 37.77206, 51, 4],   // the de Young's tower, which its model has
  ].concat(M3D.land && M3D.land.EB ? [['oakland', -122.27237, 37.80697, 5, 5], ['oakland', -122.27225, 37.80655, 6, 4]] : []);   // Oakland: two loose wedges on the plaza by City Hall (kiosks; ?m3d-eastbay=old: drawn)
  // San Francisco's outlines that stand between two of its blocks or on a block's edge (astride, below): each stands with the block that holds most of it. ?m3d-edge=old: none of them drawn, as it was
  // INLAND: until the coast is on screen (and with ?m3d-coast=off) none of them with open water or no place's ground this near (60 m round it): what is under it is not known yet
  const ASTR = !/[?&]m3d-edge=old(?:&|$)/.test(location.search), BESIDE = 45 * K, INLAND = 60 * K;
  // the Strip's outlines that cross the edge of one of its blocks, or stand off them all on the valley's floor (level, below). ?m3d-lvedge=old: none of them drawn, as it was
  const LVE = !/[?&]m3d-lvedge=old(?:&|$)/.test(location.search);
  // the leftovers of 27 December 2026: the stadium to its real width (BOWL out), and more ground cleared of paint between the Strip's buildings (bare). ?m3d-lvfix3=old (js/map3d/icons-lv2.js too): as it was
  const LV3 = LVE && !/[?&]m3d-lvfix3=old(?:&|$)/.test(location.search);
  // LV5: no street of the city painted on the valley's floor (js/map3d/paint.js LVCITY) runs through a building or a hotel's model there (unroad, modelled, below), and its houses keep clear of those models too. ?m3d-lvfix5=old (paint.js, coast.js, map3d.js too): as it was
  const LV5 = LV3 && !/[?&]m3d-lvfix[45]=old(?:&|$)/.test(location.search);
  // the one of them on the south wall of the Sentinel Building (js/map3d/icons-sf.js), found as GONE's are: that model is held larger than life from further off and would run through it, so it stands only as far as the model
  // is at its true size, and sinks into the ground as the model grows (U.uMate, js/map3d.js; mark in shape). ?m3d-scale=big, where the model is never at its true size: left out, below
  const BIG = /[?&]m3d-scale=big(?:&|$)/.test(location.search), MATE = [['sf-core', -122.404941, 37.796407, 21, 4]];
  // and those of them that are no building of their own to stand there, found as GONE's are: they stand nowhere, as before, and still count as built on
  const LEFT = [
    ['sf-core', -122.414304, 37.779179, 12, 26], ['sf-core', -122.406599, 37.785149, 12, 45], ['sf-core', -122.406623, 37.786506, 12, 19],   // underground: the stations at Civic Center, Powell Street and, under Stockton Street, Union Square
    ['sf-core', -122.406526, 37.785389, 3, 4], ['sf-core', -122.407458, 37.784359, 3, 4],   // two ways down into Powell Street station, the second in Market Street's roadway
    ['sf-core', -122.404161, 37.792065, 154, 12],   // the west bays of 555 California Street, 7 m by 26, which its model stands for
    ['sf-core', -122.414225, 37.778888, 54, 4], ['sf-core', -122.401725, 37.782227, 12, 4],   // each wholly inside a taller outline that is drawn
  ].concat(BIG ? MATE : [], FIRSTS.vegas ? [] : [['vegas', -115.1730013, 36.1198356, 3, 4]]);   // (the Strip's: a sign by the road, a wall 24 m by 4 and 58 m high of lamps and lettering, no building: as a block of flats it stood in front of Treasure Island. One of the lower outlines, FIRSTS)
  // and the letters of the football stadium's name and its sponsor's mark, twice, 28 outlines of one height round the stadium's roof (69 m in the data): no maker's mark is drawn on this map, they stand nowhere (level). Told by that height and by lying this near the middle of the roof
  // (88 to 118 m off it), not by their place in the list; make warns when there are not so many
  const SIGN = { at: Geom.proj([-115.18325, 36.0907]), h: 67, r: 200 * K, n: 28 };
  // the roof of that stadium (its walls' facing says which outline it is, js/map3d/scan.js): a cushion of clear plastic with silver dots on it, pale silver grey, ribbed along its length: the way that runs (from north, clockwise), its top in metres and how much lower it is 100 m off
  // the middle, as the scan has it (0.4 m off it in the mean), and how far apart the ribs are drawn (in life a third of that)
  // out: its outline is that cushion's alone; the scan has the same curve going on past it as a roof of dark metal, 40 to 45 m further on every side (41.6 in the mean, 250 m by 295 in all), to the top of the walls 45 to 53 m up: the building stands on that wider plan
  const BOWL = { way: 25 * Math.PI / 180, top: 60.6, fall: 6.85, rib: 14, out: 41.6 };
  const spread = (p, n, d) => { const q = Float64Array.from(p.subarray(0, n * 2)), N = (i, j) => { const dx = q[j * 2] - q[i * 2], dz = q[j * 2 + 1] - q[i * 2 + 1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; }; for (let k = 0; k < n; k++) { const u = N((k + n - 1) % n, k), v = N(k, (k + 1) % n), x = u[0] + v[0], z = u[1] + v[1], t = 2 * d / (x * x + z * z || 1); p[k * 2] = q[k * 2] + x * t; p[k * 2 + 1] = q[k * 2 + 1] + z * t; } };   // (a round plan's every side moved out by d)
  const bowled = b => LVE && b.strip && faced(b) === 'dark glass';
  // San Francisco's walls on a slope: where the ground falls away under one, its windows go on down it, storey by storey, and its street floor stands on the ground there, over a plinth (sloped and LOWF, below). ?m3d-sffix3=old: a blank band under the lowest windows, as it was
  const FIX3 = !/[?&]m3d-sffix3=old(?:&|$)/.test(location.search), DN = 0.25;   // (DN: the ground under a wall's corner is sent in steps of this many metres)
  const BAY = 0.05;                               // a bay of a wall, in map units (about 7 m): every wall is given a whole number of them, so windows and shopfronts end at its corners
  const NV = 3, NB = 4, NW = 4;                   // numbers per vertex as made: position; aB [the ground it grows from, place, tint, the chunk's slot]; aW [along the wall, above the ground, 1 wall / 0 roof, the building's height]
  // as sent to the GPU (pack: 44 bytes a vertex, not 56): position (3 floats); normal (4 signed bytes, the last how far the ground lies under the building's own there, in steps of DN: sloped, below); aG [ground, tint] and aV [along, above,
  // height] (floats, as made: a building's tint picks its walls, so it stays exact); aI [place, slot, 1 wall / 0 roof / 2 bare, the building's middle] (16-bit whole numbers; the middle: mid below)
  // (packing: the same in steps, 1024 vertices at a time and the positions last, for a shape that is made over several turns: shaping, below. drain: all the steps at once)
  const drain = it => { let r; do r = it.next(); while (!r.done); return r.value; };
  // the lists a shape is made in (shaping): typed arrays that grow by half as much again and are handed from one shape to the next, so making one leaves nothing behind but what it gave; the last kept SPARE ms for another. Doubles, as made: some are read again while it is made.
  // ?m3d-lists=old (js/map3d/land.js numbers): plain lists, a set for each shape, as before
  const LISTS_OLD = typeof location !== 'undefined' && /[?&]m3d-lists=old(?:&|$)/.test(location.search), SPARE = 4000; let spare = null, spareT = 0;
  const sheets = n => [3, 3, 4, 4, 1].map(w => new Float64Array(n * w)), sheetsOut = () => { const s = spare || sheets(4096); spare = null; return s; }, sheetsMore = l => sheets(Math.ceil(l[4].length * 1.5)).map((a, i) => { a.set(l[i]); return a; });
  const sheetsBack = s => { spare = s; if (typeof setTimeout !== 'function') return; clearTimeout(spareT); spareT = setTimeout(() => { spare = null; }, SPARE); };
  function pack(pos, nor, aB, aW, nv, aC, dn) { return drain(packing(pos, nor, aB, aW, nv, aC, dn)); }
  function* packing(pos, nor, aB, aW, nv, aC, dn) {
    const N = new Int8Array(nv * 4), G = new Float32Array(nv * 2), Vv = new Float32Array(nv * 3), I = new Uint16Array(nv * 4);
    for (let i = 0; i < nv; i++) { N[i * 4] = Math.round(nor[i * 3] * 127); N[i * 4 + 1] = Math.round(nor[i * 3 + 1] * 127); N[i * 4 + 2] = Math.round(nor[i * 3 + 2] * 127); if (dn && dn[i]) N[i * 4 + 3] = dn[i];
      G[i * 2] = aB[i * 4]; G[i * 2 + 1] = aB[i * 4 + 2]; Vv[i * 3] = aW[i * 4]; Vv[i * 3 + 1] = aW[i * 4 + 1]; Vv[i * 3 + 2] = aW[i * 4 + 3]; I[i * 4] = aB[i * 4 + 1]; I[i * 4 + 1] = aB[i * 4 + 3]; I[i * 4 + 2] = aW[i * 4 + 2]; if (aC) I[i * 4 + 3] = aC[i]; if ((i & 1023) === 1023) yield 4; }
    yield 4; let P = pos; if (!(pos instanceof Float32Array)) { P = new Float32Array(pos.length); for (let i = 0, n = pos.length; i < n; i++) { P[i] = pos[i]; if ((i & 8191) === 8191) yield 5; } }
    return { pos: P, nor: N, aG: G, aV: Vv, aI: I };
  }

  // a building's middle as every one of its vertices carries it (aI's fourth number): x and z each to a sixteenth of a map unit within a
  // square of 16, x in the low byte. The shader finds the whole number of squares from the vertex itself (no vertex is 8 units from its
  // building's middle: an outline is no wider than a chunk), so every vertex of a building asks how far it stands (gl: POS) at one
  // and the same point, and the building stands or is gone as one
  const mid = (x, z) => (Math.floor((x % 16 + 16) % 16 * 16) & 255) + 256 * (Math.floor((z % 16 + 16) % 16 * 16) & 255);

  // one area of js/map3d/buildings.js (its header gives the format): [{ h, base, roof, pts: [x, y, ...] metres east and north }];
  // an outline of fewer than 3 or more than 4000 points is read past and left out (out.read counts every outline read)
  function* unpack(area) {   // (in steps, as scanned below: a landmark's model made while the map is on screen asks for them too; atOnce: gone through in one go)
    const bin = atob(area.data); yield; const n = bin.length, s = new Uint8Array(n); for (let k = 0; k < n; k++) s[k] = bin.charCodeAt(k);
    let i = 0, px = 0, py = 0; const out = [];
    const uv = () => { let v = 0, m = 1, b; do { if (i >= n) throw new Error('the building data is cut short'); b = s[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
    const sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };
    let read = 0;
    while (i < n) {
      const h = uv(), base = uv(), roof = uv(), np = uv(); read++; if ((read & 511) === 0) yield;
      if (np * 2 > n - i) throw new Error('the building data is not whole');   // (every point takes two bytes at least: a count past what is left cannot be read past)
      if (!(np >= 3 && np <= 4000)) { if (np >= 1) { px += sv(); py += sv(); for (let k = 1; k < np && i < n; k++) { sv(); sv(); } } continue; }   // (the next outline starts from this one's first point)
      const pts = new Float64Array(np * 2); let x = px + sv(), y = py + sv(); px = x; py = y; pts[0] = x; pts[1] = y;
      for (let k = 1; k < np; k++) { x += sv(); y += sv(); pts[k * 2] = x; pts[k * 2 + 1] = y; }
      out.push({ h, base, roof, pts });
    }
    out.read = read; return out;
  }
  // the roofs of an area's outlines by the laser scan (js/map3d/scan.js; its header gives the format): for each outline null, or { h: the main roof, top: the highest part of any size, body: where
  // the walls stop, all metres above the ground at its middle; m: what stands on that, [[height it stands on, its top, [x, y, ...] metres as the outline's points, an oblong, which one it stands on (0: the walls' top), its own roof's kind and rise or null], ...]; g: [axis, eave, rise] a gable, or
  // [2, eave, rise, metres in] a slope from every side to a smaller outline like it; a: the bearing of the longest wall; wall: what it is faced with, of the few set by hand: 'stone', 'pale glass' or 'dark glass' (dated) }. A part with a court in it is one ring, its edge and the court's joined by a cut there and back (loops, below).
  // Made for other outlines than these (their count, length or sum): not used
  function* scanned(area, list) {
    const s = M3D.scanData.areas.find(q => q && q.name === area.name), n = list.length, all = list.all || n; if (!s || s.count !== all || s.len !== area.data.length || typeof s.heights !== 'string' || s.heights.length !== all * 2) return null;
    let f = 0x811c9dc5; for (let i = 0; i < area.data.length; i++) { f = Math.imul(f ^ area.data.charCodeAt(i), 0x01000193); if ((i & 65535) === 65535) yield; } if (f >>> 0 !== s.sum) return null;
    const out = []; for (let i = 0; i < n; i++) { if ((i & 1023) === 1023) yield; const h = (A64.indexOf(s.heights[i * 2]) * 64 + A64.indexOf(s.heights[i * 2 + 1])) / 10; out.push(h > 0 ? { h, top: h, body: h, one: h, m: [], w: null, g: null, a: 0 } : null); }
    yield; const D = atob(s.shapes), is = ok => { if (!ok) throw new Error('the roofs are not whole'); return true; }; let i = 0; const uv = () => { let v = 0, m = 1, b; do { if (i >= D.length) throw new Error('the roofs are cut short'); b = D.charCodeAt(i++); v += (b & 127) * m; m *= 128; } while (b & 128); return is(v < 1e6) && v; }, sv = () => { const u = uv(); return u & 1 ? -(u + 1) / 2 : u / 2; };   // (is: what no roof has says the list is damaged: all of the area then goes without it)
    for (let at = -1, k = 0; i < D.length;) { if ((++k & 255) === 0) yield; at += uv() + 1; if (at >= n && n < all) break; const o = out[at], q = uv(); if (!o) throw new Error('a roof with no height'); if (q & 2) o.body = uv() / 10; o.top = o.body + (q & 4 ? uv() / 10 : 0); o.a = uv() * Math.PI / 180; if (q & 1) { o.g = [uv(), uv() / 10, uv() / 10]; is(o.g[0] < 3); if (o.g[0] === 2) o.g.push(uv() / 10); }
      let x = list[at].pts[0] * 2, y = list[at].pts[1] * 2; const up = [o.body], B = [Infinity, Infinity, -Infinity, -Infinity], pt = () => { x += sv(); y += sv(); return [x / 2, y / 2]; }; list[at].pts.forEach((v, j) => { B[j & 1] = Math.min(B[j & 1], v - 3); B[2 + (j & 1)] = Math.max(B[2 + (j & 1)], v + 3); });   // (B: the outline's box and 3 m round it: no part stands outside that)
      for (let k = q >> 3; k > 0; k--) { const w = uv(), np = w >> 3, y0 = up[w & 7], y1 = y0 + uv() / 10, P = pt(), stays = () => P.every((v, j) => is(v > B[j & 1] && v < B[2 + (j & 1)])), cap = np === 1 ? [uv(), uv() / 10] : null; is((w & 7) <= o.m.length && (!cap || cap[0] > 0 && cap[0] < 9)); stays(); up.push(y1);
        if (cap && cap[0] > 5) { const x = P[0] + sv() / 10, y = P[1] + sv() / 10, hx = uv() / 10, hy = uv() / 10, q = uv(), sl = cap[0] < 8; (o.w = o.w || []).push({ y0, y1, kind: cap[0], rise: cap[1], x, y, hx, hy, way: q & 3, open: q >> 2, e0: sl ? uv() / 10 : 0, e1: sl ? uv() / 10 : 0 }); continue; }
        if (np > 1) for (let j = 1; j < np; j++) P.push(...pt()); else { const [mx, my] = P.splice(0), c = Math.cos(o.a), d = Math.sin(o.a), hx = uv() / 2, hy = uv() / 2; for (const [e, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push(mx + e * hx * c - v * hy * d, my + e * hx * d + v * hy * c); if (cap && cap[0] > 3) { P.length = 0; const m = cap[0] === 4 ? 14 : 8; for (let j = 0; j < m; j++) { const t = o.a + (j + 0.5) / m * 2 * Math.PI; P.push(mx + hx * Math.cos(t), my + hx * Math.sin(t)); } } } stays(); o.m.push([y0, y1, P, np < 2, w & 7, cap]); }
      o.one = o.top > o.h * 1.6 && o.top > o.h + 12 ? Math.min(Math.max(list[at].h, o.h), o.top) : o.h; }   // (one height for the whole of it: the plain look's and ?m3d-scan=heights'. A tower on a podium wider than itself keeps the one it had, if that is between its main roof and its top)
    if (SON > 1) for (const k in s.walls) if (out[k]) out[k].wall = s.walls[k]; return out;
  }
  // the outlines and the scan's roofs of an area, for make; and whether the scan's roofs are drawn (in full: not with ?m3d-scan=heights), for a landmark's model that has two shapes (555 California: js/map3d/icons-sf.js),
  // which is made before make is called: what was read for that is kept until make asks for it (ahead)
  let ahead = null, fits; const atOnce = g => { let r; do r = g.next(); while (!r.done); return r.value; };
  const outlining = function* (a) { const l = ahead && ahead.a === a ? ahead.list : yield* unpack(a); if (a.count != null && l.read !== a.count) throw new Error('the building data is cut short: ' + l.read + ' of ' + a.count); if (FIRSTS[a.name] && a.first > 0 && a.first < l.length) { l.all = l.length; l.length = a.first; } return l; }, outlines = a => atOnce(outlining(a));   // (all: how many there are, where the list is cut to the first)
  const roofed = (a, l) => atOnce(roofing(a, l)), roofing = function* (a, l) { if (ahead && ahead.a === a) { const s = ahead.s; ahead = null; return s; } if (!SON) return null; try { const s = yield* scanned(a, l); if (fits === undefined && a.name === 'sf-core') fits = SON > 1 && !!s; return s; } catch (e) { console.warn('3D map, the roofs by the laser scan left out: ' + (e && e.message || e)); return null; } };
  const scanFull = () => { if (fits === undefined) { fits = false; if (SON > 1) try { const a = M3D.buildingData.areas.find(q => q.name === 'sf-core'), list = outlines(a), s = roofed(a, list); ahead = { a, list, s }; fits = !!s; } catch (e) { /* (the area cannot be read: make says so) */ } } return fits; };
  // a roof that rises to the middle, by the number the data has for its kind: drawn as it was, from the main roof up, whatever parts the scan has on it (unless the scan has a gable there)
  const RISES = r => r === 1 || r === 2 || r === 3 || r === 4 || r === 6 || r === 7;
  // what is drawn of outline b with the scan's roof s of it (null: none), as take (in make) has it: { h: how high its walls are drawn, whole: the scan's parts and gable are drawn on them }. A named building (js/map3d/heroes.js) has a shape of its own
  // (in the plain look, ?m3d-look=0, every building is one block to one height, whatever the scan has on it: plain, in make; ?m3d-small=old: not reckoned with, as it was)
  const FLAT1 = /[?&]m3d-look=0(?:&|$)/.test(location.search) && !/[?&]m3d-small=old(?:&|$)/.test(location.search);
  const drawnAs = (b, s) => { if (!s) return { h: b.h, whole: false }; if (SON < 2 || FLAT1) return { h: s.one, whole: false }; const flat = (RISES(b.roof) && !s.g) || (b.base > 0 && s.body <= b.base); return { h: flat ? s.h : s.body, whole: !flat }; };
  // the outlines of San Francisco's core and the scan's roofs of them, for a model that dresses the real buildings' own walls and is made before make is called (js/map3d/chinatown.js): { origin, list, scan (null: none, or not used), as: drawnAs }, or null without the area. Asked after make has taken what was read ahead, or with ?m3d-scan=heights, it reads them again
  const rings = function* () { scanFull(); const a = M3D.buildingData && M3D.buildingData.areas.find(q => q.name === 'sf-core'), own = ahead && ahead.a === a; if (!a) return null; const list = own ? ahead.list : yield* outlining(a); let scan = own ? ahead.s : null; if (!own && SON) try { scan = yield* scanned(a, list); } catch (e) { /* (roofed says so) */ } return { origin: a.origin, list, scan, as: drawnAs }; };
  // a part's ring P (a list of numbers, wound as R) laid on the ring R (n points) it stands in or on: a point within 0.7 m of R's edge is put on it (the scan's are to half a metre), and between two such points the part follows R's own
  // corners where those are less than 1.4 m off its side (a parapet is as wide), and from one such point on along a side that leaves R further on, so that its wall and the wall under it are one plane. at: which of its points a ring before this one has (they stay where they are); stiff: no corners put in (a part under a roof of its own). Answers which of its points are on a ring now
  function laid(P, R, n, at, stiff, far) {
    const m = P.length / 2, D = (far || 0.7) * K, on = []; for (let k = 0; k < m; k++) { let bd = D, bs = -1, bx = 0, bz = 0; const x = P[k * 2], z = P[k * 2 + 1], put = !(at && at[k]); if (!put) bd = 1e-4;
      for (let i = 0; i < n; i++) { const d = Math.hypot(R[i * 2] - x, R[i * 2 + 1] - z); if (d < bd) { bd = d; bs = i; bx = R[i * 2]; bz = R[i * 2 + 1]; } }
      if (bs < 0) for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = R[i * 2], az = R[i * 2 + 1], dx = R[j * 2] - ax, dz = R[j * 2 + 1] - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1); if (!(t > 0 && t < 1)) continue; const d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < bd) { bd = d; bs = i + t; bx = ax + dx * t; bz = az + dz * t; } }
      on.push(bs); if (bs >= 0 && put) { P[k * 2] = bx; P[k * 2 + 1] = bz; } }
    const Q = [], is = []; for (let k = 0; k < m; k++) { const c = (k + 1) % m, ax = P[k * 2], az = P[k * 2 + 1], dx = P[c * 2] - ax, dz = P[c * 2 + 1] - az, l = Math.hypot(dx, dz); if (!(l > 1e-6)) continue; Q.push(ax, az); is.push(on[k] >= 0 || !!(at && at[k])); if (stiff || on[k] < 0 && on[c] < 0) continue;
      if (on[k] < 0 || on[c] < 0) { const f = on[k] >= 0 ? 1 : -1, q = []; for (let j = 0, i = f > 0 ? Math.floor(on[k]) + 1 : Math.ceil(on[c]) - 1; j < n; j++, i += f) { const x = R[(i + n) % n * 2] - ax, z = R[(i + n) % n * 2 + 1] - az, t = (x * dx + z * dz) / l; if (Math.abs(x * dz - z * dx) / l > D || !(t > 0.1 * K && t < l - 0.1 * K)) break; q.push([R[(i + n) % n * 2], R[(i + n) % n * 2 + 1]]); }
        if (f < 0) q.reverse(); for (const v of q) { Q.push(...v); is.push(true); } continue; }
      const q = [], e = on[c] > on[k] ? on[c] : on[c] + n; let go = true; for (let i = Math.floor(on[k]) + 1; i < e - 1e-9 && go; i++) { const x = R[i % n * 2] - ax, z = R[i % n * 2 + 1] - az, t = (x * dx + z * dz) / l; if (Math.abs(x * dz - z * dx) / l > 1.4 * K || t < -0.1 * K || t > l + 0.1 * K) go = false; else if (Math.hypot(x, z) > 1e-5 && Math.hypot(x - dx, z - dz) > 1e-5) q.push(R[i % n * 2], R[i % n * 2 + 1]); }
      if (go) for (let i = 0; i < q.length; i += 2) { Q.push(q[i], q[i + 1]); is.push(true); } }
    P.length = 0; P.push(...Q); return is;
  }
  // the same for a storey (60 m² or more): from up to 1.6 m off, as a strip that narrow before its wall is the scan's unsure edge, and the parapet at the strip's edge would hide the foot of its windows; unless that bends it out of its shape
  function flush(P, R, n, at) { if (areaOf(P) >= 60 * K * K) { const Q = P.slice(), is = laid(Q, R, n, at, false, 1.6), m = Q.length / 2, X = (i, j, k) => (Q[j * 2] - Q[i * 2]) * (Q[k * 2 + 1] - Q[i * 2 + 1]) - (Q[j * 2 + 1] - Q[i * 2 + 1]) * (Q[k * 2] - Q[i * 2]); let ok = Math.abs(areaOf(Q) / areaOf(P) - 1) < 0.12;
      for (let i = 0; i < m && ok; i++) for (let j = i + 2; j < m && ok; j++) { const a = (i + 1) % m, b = (j + 1) % m; if (b !== i && X(i, a, j) * X(i, a, b) < -1e-14 && X(j, b, i) * X(j, b, a) < -1e-14) ok = false; } if (ok) { P.length = 0; P.push(...Q); return is; } } return laid(P, R, n, at); }
  // where a storey's wall (l: their rings) stands less than 1.6 m behind the edge P (n points) of the roof under it: no parapet there, it would hide the foot of that wall's windows. For each side of P [[from, to, whether the parapet stands], ...], or null when it stands all round
  function gaps(P, n, l) { let any = false; const out = [], at = (x, z) => l.some(q => inRing(q, q.length / 2, x, z)); for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = P[k * 2], az = P[k * 2 + 1], dx = P[c * 2] - ax, dz = P[c * 2 + 1] - az, L = Math.hypot(dx, dz) || 1, m = Math.max(1, Math.round(L / K)), nx = -dz / L * K, nz = dx / L * K, s = [];
      for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, x = ax + dx * t, z = az + dz * t, g = !at(x + nx * 0.06, z + nz * 0.06) && [0.3, 0.7, 1.1, 1.6].some(d => at(x + nx * d, z + nz * d)), e = s[s.length - 1]; if (e && e[2] === !g) e[1] = (i + 1) / m; else s.push([i / m, (i + 1) / m, !g]); if (g) any = true; } out.push(s); }
    return any ? out : null; }
  // (of that: does the parapet not go on round the corner at the start (e: 0) or the end (1) of side k; and does it stand along the whole of both sides at corner k)
  const stops = (o, k, e) => { const s = o[(k + (e ? 1 : o.length - 1)) % o.length]; return !s[e ? 0 : s.length - 1][2]; }, whole = (o, k) => [o[k], o[(k + o.length - 1) % o.length]].every(s => s.length === 1 && s[0][2]);
  // a side of a part of a roof, from (ax, az) to (cx, cz) and up from y0, over the walls that stand already (W: [x, z, dx, dz, along the wall at its start, how much along it goes, the height of its top], ...): its pieces, [from, to (shares of it),
  // along at each end, where it starts], ...: a piece in the plane of such a wall starts at that one's top (its parapet's) and goes on with its windows; a piece over none starts at y0 (along: null)
  function onto(W, ax, az, cx, cz, y0) {
    const dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz), S = [], T = [0, 1], out = []; for (const w of W) { const ex = w[2], ez = w[3], e = Math.hypot(ex, ez); if (!(e > 1e-6) || !(dx * ex + dz * ez > 0.995 * l * e)) continue;
      const t0 = ((w[0] - ax) * dx + (w[1] - az) * dz) / l / l, t1 = t0 + (ex * dx + ez * dz) / l / l, a = Math.max(0, t0), c = Math.min(1, t1); if ((c - a) * l < 3e-4) continue; const off = t => Math.abs((ax + dx * t - w[0]) * ez - (az + dz * t - w[1]) * ex) / e; if (off(a) > 5e-4 || off(c) > 5e-4) continue; S.push([a, c, w, t0, t1]); T.push(a, c); }
    T.sort((u, v) => u - v); for (let i = 0; i + 1 < T.length; i++) { const a = T[i], c = T[i + 1], h = (a + c) / 2; if ((c - a) * l < 1e-4) continue; let b = null; for (const s of S) if (s[0] < h && s[1] > h && (!b || s[2][6] > b[2][6])) b = s; const p = out[out.length - 1], u = t => b[2][4] + b[2][5] * (t - b[3]) / (b[4] - b[3]);
      if (p && p[5] === b) { p[1] = c; if (b) p[3] = u(c); } else out.push(b ? [a, c, u(a), u(c), Math.max(y0, b[2][6]), b] : [a, c, null, null, y0, b]); }
    return out;
  }
  // a part's own roof over its ring P, from y up (kind: 1 a gable along its first side, 2 across it, 3 to a point, 4 a dome, 5 a cone; its rise in metres; s: a metre's height): [its corners, the way it looks, whether it is a gable's end], ...
  function capOf(P, y, [kind, rise], s) {
    const m = P.length / 2, out = [], X = P.reduce((a, v, k) => k & 1 ? a : a + v / m, 0), Z = P.reduce((a, v, k) => k & 1 ? a + v / m : a, 0), pt = (k, q, h) => [X + (P[k % m * 2] - X) * q, y + rise * s * h, Z + (P[k % m * 2 + 1] - Z) * q], mid = (a, c) => { const u = pt(a, 1, 1), v = pt(c, 1, 1); return [(u[0] + v[0]) / 2, u[1], (u[2] + v[2]) / 2]; };
    const f = (q, wall) => { const [A, B, C] = q, nx = (C[1] - A[1]) * (B[2] - A[2]) - (C[2] - A[2]) * (B[1] - A[1]), ny = (C[2] - A[2]) * (B[0] - A[0]) - (C[0] - A[0]) * (B[2] - A[2]), nz = (C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0]), l = Math.hypot(nx, ny, nz) || 1; out.push([q, [nx / l, ny / l, nz / l], !!wall]); };
    if (kind < 3) { const o = kind - 1, R0 = mid(3 + o, o), R1 = mid(1 + o, 2 + o); f([pt(o, 1, 0), pt(1 + o, 1, 0), R1, R0]); f([pt(2 + o, 1, 0), pt(3 + o, 1, 0), R0, R1]); f([pt(1 + o, 1, 0), pt(2 + o, 1, 0), R1], true); f([pt(3 + o, 1, 0), pt(o, 1, 0), R0], true); return out; }
    const S = kind === 4 ? [[1, 0], [0.7, 0.5], [0.35, 0.85], [0, 1]] : [[1, 0], [0, 1]]; for (let i = 0; i + 1 < S.length; i++) for (let k = 0; k < m; k++) { const [a, h0] = S[i], [c, h1] = S[i + 1]; f(c > 0 ? [pt(k, a, h0), pt(k + 1, a, h0), pt(k + 1, c, h1), pt(k, c, h1)] : [pt(k, a, h0), pt(k + 1, a, h0), pt(k, 0, 1)]); }
    return out;
  }
  // a wing of a roof (scanned: w), laid on the outline R (a list of numbers): the pieces of the outline it covers (P), and the planes its roof is the lowest of, each [a, b, c]: a x + b z + c, 0 at its eave to 1 at its top (L).
  // kind: 6 two slopes, 7 a vault (ARCH: tools/scan/shapes.py has the same), 8 one slope. way: quarter turns from the bearing a (the longest wall's) to its ridge, or to where its one slope goes up; open: its sides that are the outline's own (1 back along the wall, 2 back across it, 4, 8 on); X, Z: its middle
  const ARCH = [[0, 0], [0.25, 0.46], [0.6, 0.85], [1, 1]];
  function winged(w, a, X, Z, R) {
    const to = j => { const t = a + (w.way + j) * Math.PI / 2; return [Math.cos(t), -Math.sin(t)]; }, u = to(0), v = to(1), odd = w.way & 1, ha = (odd ? w.hy : w.hx) * K, hc = (odd ? w.hx : w.hy) * K; let P = [R]; const S = [], L = [];
    for (let j = 0; j < 4; j++) { const n = to(j), d = (j & 1 ? hc : ha) + (w.open >> (w.way + j + 2) % 4 & 1 ? 4 * K : 0); P = [].concat(...P.map(q => halves(q, X + n[0] * d, Z + n[1] * d, n[0], n[1])[1])); }
    const line = (n, len, c) => S.push([n[0] / len, n[1] / len, c - (n[0] * X + n[1] * Z) / len]); if (w.kind === 8) line(u, 2 * ha, 0.5); else { line(v, -hc, 1); line(v, hc, 1); if (w.e0 > 0) line(u, w.e0 * K, ha / (w.e0 * K)); if (w.e1 > 0) line(u, -w.e1 * K, ha / (w.e1 * K)); }
    if (w.kind === 7) for (const q of S) for (let i = 0; i < 3; i++) { const [x0, y0] = ARCH[i], [x1, y1] = ARCH[i + 1], m = (y1 - y0) / (x1 - x0); L.push([q[0] * m, q[1] * m, q[2] * m + y0 - x0 * m]); } else L.push(...S);
    return { y0: w.y0, y1: w.y1, rise: w.rise, L, P: P.filter(q => areaOf(q) > 5e-5) };
  }
  // the faces of a wing's roof over its pieces, from Y up (s: a metre's height): [its corners, the way it looks], ...
  function slopes(w, Y, s) { const out = [], r = w.rise * s; for (const P of w.P) w.L.forEach((a, i) => { let l = [P]; for (let j = 0; j < w.L.length && l.length; j++) { if (j === i) continue; const b = w.L[j], x = b[0] - a[0], z = b[1] - a[1], c = b[2] - a[2], g = Math.hypot(x, z); if (g < 1e-7) { if (c < 0 || c === 0 && j < i) l = []; continue; } l = [].concat(...l.map(q => halves(q, -c * x / g / g, -c * z / g / g, x / g, z / g)[0])); }
    const m = Math.hypot(a[0] * r, 1, a[1] * r); for (const q of l) if (areaOf(q) > 2e-6) { const f = []; for (let k = 0; k < q.length; k += 2) f.push([q[k], Y + r * (a[0] * q[k] + a[1] * q[k + 1] + a[2]), q[k + 1]]); out.push([f, [-a[0] * r / m, 1 / m, -a[1] * r / m]]); } }); return out; }
  // the wall under a wing's roof along a side from (ax, az) to (cx, cz), from lo up: its pieces, [from, to (shares of the side), the height of its top at each], ... (none where the roof is under lo)
  function under(w, Y, s, ax, az, cx, cz, lo) { const f = w.L.map(q => [q[0] * ax + q[1] * az + q[2], q[0] * (cx - ax) + q[1] * (cz - az)]), at = t => Math.min(...f.map(q => q[0] + q[1] * t)), T = [0, 1], out = [], z = (lo - Y) / (w.rise * s); for (let i = 0; i < f.length; i++) { for (let j = 0; j < i; j++) { const t = (f[j][0] - f[i][0]) / (f[i][1] - f[j][1]); if (t > 1e-3 && t < 0.999 && Math.abs(at(t) - f[i][0] - f[i][1] * t) < 1e-6) T.push(t); } const t = (z - f[i][0]) / f[i][1]; if (t > 1e-3 && t < 0.999 && Math.abs(at(t) - z) < 1e-6) T.push(t); }
    T.sort((a, b) => a - b); for (let i = 0; i + 1 < T.length; i++) { const a = T[i], c = T[i + 1], y0 = Y + w.rise * s * at(a), y1 = Y + w.rise * s * at(c); if (c - a > 1e-4 && (y0 + y1) / 2 > lo + 1e-5) out.push([a, c, Math.max(lo, y0), Math.max(lo, y1)]); } return out; }
  // the rings of a part of a roof (a list of numbers): its edge and the edge of each court in it, as lists of the places of their points in it
  function loops(P) {
    const same = (a, b) => P[a * 2] === P[b * 2] && P[a * 2 + 1] === P[b * 2 + 1], cut = l => { const n = l.length; for (let i = 0; i < n; i++) for (let j = i + 5; j < n; j++) if (same(l[i], l[j]) && same(l[i + 1], l[j - 1])) return cut(l.slice(0, i + 1).concat(l.slice(j + 1))).concat(cut(l.slice(i + 1, j - 1))); return [l]; };
    return cut(Array.from({ length: P.length / 2 }, (_, k) => k));
  }
  const inRing = (p, n, x, z) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  // a simple polygon (x, z pairs, counter-clockwise as land.js counts area) cut into triangles by its ears: indices into it
  function ears(p, n, out) {
    const v = []; for (let i = 0; i < n; i++) v.push(i);
    const X = (a, b, c) => (p[b * 2] - p[a * 2]) * (p[c * 2 + 1] - p[b * 2 + 1]) - (p[b * 2 + 1] - p[a * 2 + 1]) * (p[c * 2] - p[b * 2]); let guard = 0;
    while (v.length > 3 && guard++ < 5000) {
      const m = v.length; let cut = -1;
      for (let i = 0; i < m && cut < 0; i++) { const a = v[(i + m - 1) % m], b = v[i], c = v[(i + 1) % m]; if (!(X(a, b, c) > 1e-12)) continue; let ok = true; for (let k = 0; k < m && ok; k++) { const q = v[k]; if (q === a || q === b || q === c) continue; if (X(a, b, q) > 1e-12 && X(b, c, q) > 1e-12 && X(c, a, q) > 1e-12) ok = false; } if (ok) cut = i; }
      if (cut < 0) { let bm = Infinity; for (let i = 0; i < m; i++) { const q = Math.abs(X(v[(i + m - 1) % m], v[i], v[(i + 1) % m])); if (q < bm) { bm = q; cut = i; } } }
      const a = v[(cut + m - 1) % m], b = v[cut], c = v[(cut + 1) % m]; if (X(a, b, c) >= 0) out.push(a, b, c); v.splice(cut, 1);
    }
    if (v.length === 3 && X(v[0], v[1], v[2]) >= 0) out.push(v[0], v[1], v[2]);
  }

  // a simple polygon (x, z pairs) cut by the line through (px, pz) with (nx, nz) across it: [the pieces on the side it points to, the others]
  function halves(P, px, pz, nx, nz) {
    const V = [], X = [], n = P.length / 2; let up = false, dn = false; for (let k = 0; k < n; k++) { const x = P[k * 2], z = P[k * 2 + 1]; let d = (x - px) * nx + (z - pz) * nz; if (Math.abs(d) < 1e-5) d = 1e-5; if (d > 0) up = true; else dn = true; V.push({ x, z, d }); }
    if (!up || !dn) return up ? [[P], []] : [[], [P]]; const L = []; for (let k = 0; k < n; k++) { const a = V[k], b = V[(k + 1) % n]; L.push(a); if ((a.d > 0) !== (b.d > 0)) { const t = a.d / (a.d - b.d), c = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, c: true }; c.t = c.z * nx - c.x * nz; L.push(c); X.push(c); } }
    X.sort((a, b) => a.t - b.t); for (let k = 0; k + 1 < X.length; k += 2) { X[k].o = X[k + 1]; X[k + 1].o = X[k]; } L.forEach((v, k) => { v.k = k; }); const out = [[], []];
    for (const s of L) { if (s.c || s.seen) continue; const q = []; let v = s, g = 0; do { v.seen = true; q.push(v.x, v.z); if (v.c) { v = v.o; if (!v) break; q.push(v.x, v.z); } v = L[(v.k + 1) % L.length]; } while (v !== s && g++ < 500); if (q.length >= 6) out[s.d > 0 ? 0 : 1].push(q); }
    return out;
  }
  const areaOf = P => { let a = 0; for (let k = 0, n = P.length, j = n - 2; k < n; j = k, k += 2) a += P[j] * P[k + 1] - P[k] * P[j + 1]; return a / 2; };
  // a polygon along its longest side: { ux, uz: that way; u0, u1, s0, s1: its reach along it and across; full: how much of that box it fills }
  function boxed(P) { let l = 0, ux = 1, uz = 0; for (let k = 0, n = P.length, j = n - 2; k < n; j = k, k += 2) { const dx = P[k] - P[j], dz = P[k + 1] - P[j + 1], m = Math.hypot(dx, dz); if (m > l) { l = m; ux = dx / m; uz = dz / m; } }
    let u0 = Infinity, u1 = -Infinity, s0 = Infinity, s1 = -Infinity; for (let k = 0; k < P.length; k += 2) { const u = P[k] * ux + P[k + 1] * uz, s = P[k + 1] * ux - P[k] * uz; if (u < u0) u0 = u; if (u > u1) u1 = u; if (s < s0) s0 = s; if (s > s1) s1 = s; }
    if (s1 - s0 > u1 - u0) { const r = [s0, s1, -u1, -u0], q = ux; ux = -uz; uz = q; [u0, u1, s0, s1] = r; } return { ux, uz, u0, u1, s0, s1, full: Math.abs(areaOf(P)) / Math.max(1e-9, (u1 - u0) * (s1 - s0)) }; }
  // a T, an L, a U of sheds in one outline, cut at its inner corners into pieces that are nearly oblongs
  function oblongs(P, d) { const n = P.length / 2, B = boxed(P), A = areaOf(P); if (B.full > 0.86 || n < 5 || d > 4) return [P]; let best = null, bv = B.full + 0.06;
    for (let k = 0; k < n; k++) { const a = (k + n - 1) % n, c = (k + 1) % n, x = P[k * 2], z = P[k * 2 + 1], ax = x - P[a * 2], az = z - P[a * 2 + 1], cx = P[c * 2] - x, cz = P[c * 2 + 1] - z; if ((ax * cz - az * cx) * A >= 0) continue;
      for (const [dx, dz] of [[ax, az], [cx, cz]]) { const l = Math.hypot(dx, dz); if (l < 1e-4) continue; const h = halves(P, x, z, -dz / l, dx / l), all = h[0].concat(h[1]); if (all.length < 2 || all.some(q => Math.abs(areaOf(q)) < Math.abs(A) * 0.05)) continue; let v = 0;   // (no sliver of its own: a slanted end is its shed's)
        for (const q of all) v += Math.abs(areaOf(q) / A) * boxed(q).full; if (v > bv) { bv = v; best = all; } } }
    return best ? [].concat(...best.map(q => oblongs(q, d + 1))) : [P]; }

  // The look of a building the City has a record of (js/map3d/era.js: its age, what it is for, how many floors). Everything about a wall is picked, here and in the
  // look's shaders, from the building's one number (tint): brick or stone, the shape of its windows, its crown. So the record is not a second way of drawing: it
  // moves the building to a number that gives the look of its time (the first in a fixed walk from its own number, so it is always the same one), and neighbours
  // of one time still differ. Three things more are sent with a wall (vert below): its kind, its floors, so the rows of windows are the real ones, and its tone
  // (a family of colours, ERAC below; which of them, by its number).
  //   to 1929   brick, buff and cream stone, punched windows, a cornice
  //   to 1959   plainer and paler, a third of the offices in bands
  //   to 1984   concrete in ribs or bands: sand, pale, slate, granite or bronze; a third of the offices over 60 m a deeper glass
  //   to 1999   over GLASSM metres a third glass, the rest stone and precast: punched windows, bands, some ribs (with ?m3d-glass=0 as the next)
  //   since     over GLASSM metres glass that shows the sky; lower, windows in a wall
  // Which glass a glass wall is: glassOf below.
  const frac = v => v - Math.floor(v), A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', GLASSM = 25;
  const GLI = !/[?&]m3d-glitch=old(?:&|$)/.test(location.search);
  // Before any record: the few faced by hand (faced, of js/map3d/scan.js). Stone: of before 1930, punched windows, a pale grey stone, all pieces of a building one number; pale and dark glass: glassOf
  const faced = b => b.hero == null && b.scan && b.scan.wall || '';
  function dated(b, own) { b.era = 0; const c = b.rec, by = faced(b); if (by === 'pale glass' || by === 'dark glass') { b.era = 5; b.tone = 4; b.kind = 4; return; }
    if (by === 'stone') { b.era = 1; b.tone = 2; b.kind = 1; for (let k = 0, t = own(b); k < 6000; k++, t = frac(t + 0.6180339887498949)) { const sd = frac(t * 15.37), v = frac(sd * 7.3); if (sd < 0.45 || sd > 0.6 || v < 0.25 || v > 0.44 || frac(t * 43.1) > 0.78 || frac(t * 23.93) < 0.81 || frac(t * 29.3) < 0.67) continue; b.tint = t; return; } return; }   // (v to 0.44: a cream trim, paint.js m3dTrim; tone 2 over 0.80: ERAC's cool pale stone; 29.3, over 0.66: no shops at the street, a stone base, js/map3d/paint.js)
    if (!c || b.hero != null) return;   // (a named building keeps its own look)
    let fl = A64.indexOf(c[1]); if (b.real && fl > 1 && !(b.h / fl > 2.3 && b.h / fl < 7)) fl = 0; const eu = A64.indexOf(c[0]), e = GTY ? eu >> 3 : Math.min(4, eu >> 3), use = eu & 7, home = use === 3 || use === 4; if (fl > 1) b.rows = fl - 1;   // (the street's floor is the shopfronts'; floors that do not fit the height the scan gives are not its own)
    if (!e) return; const h = b.strip && b.real && b.h0 < GLASSM ? Math.min(b.h, GLASSM - 1) : b.h, q = frac((e > 3 && GTY && h >= GLASSM ? own(b) : b.tint) * 913.7);   // (own: the building's number, one for all its pieces: kin below. h: on the Strip what stood lower than GLASSM until the scan are garages, halls and casinos, none of them of glass)
    const home1 = GLI && use === 3 && e > 3 && b.h0 != null && b.cx > 366 && b.cx < 468 && b.cz > 796 && b.cz < 900 && (own(b), b.low0 < GLASSM && b.top1 >= GLASSM) && (qo => qo < (e === 4 ? 0.3 : b.top1 > 40 ? 0.85 : 0.25))(GTY ? frac(own(b) * 913.7) : q);   // (San Francisco's homes none of whose pieces has an own height of GLASSM, but one of which the scan's top lifts over it, and to glass: windows in a wall, all of its pieces alike. A seven-storey block by Union Square stood in bright blue glass)
    let st = 0, s0 = 0, s1 = 0.6, v0 = 0, v1 = 1, pa = 1, c0 = 0, c1 = 1, tone = 1, blue = false;   // (st: the kind of wall, 0 windows, 1 ribs, 2 bands, 3 glass; s: the seed, 0 brick to 0.6 warm stone, above that a cool sheen; v: under 0.25 wide windows, over 0.55 pairs; pa: up to 0.78 the creams, 1 the pastels too; c: the crown; blue: the glass's own colour teal to navy)
    if (e === 1) { s0 = use === 5 ? 0 : h > 40 ? 0.26 : use === 3 ? 0.08 : 0.18; if (use === 5) { s1 = 0.3; v1 = 0.3; } else v0 = 0.25; if (use !== 3) pa = 0.78; if (h < 150) c1 = 0.62; }
    else if (e === 2) { tone = 2; s0 = 0.36; if (use !== 3) { pa = 0.78; if (q < 0.34) st = 2; } if (st === 0) v1 = 0.55; c1 = 0.62; }
    else if (e === 3) { tone = 3; pa = 0.78; s0 = 0.36; if (home) st = q < 0.6 ? 2 : 0; else st = q < 0.34 ? 1 : q < 0.65 || h < 60 ? 2 : 3; if (h >= 150) c0 = 0.6; c1 = 0.62; if (st === 3) { tone = 6; s0 = 0; s1 = 0.7; blue = true; } }
    else if (e === 4 && GTY && h >= GLASSM) { st = home1 ? 0 : home ? (q < 0.3 ? 3 : q < 0.72 ? 0 : q < 0.9 ? 2 : 1) : q < 0.35 ? 3 : q < 0.75 ? 0 : q < 0.9 ? 2 : 1; if (st === 3) s1 = 0.75; else { tone = 3; pa = 0.78; s0 = 0.36; if (st === 0) v1 = 0.55; } if (h >= 90) c0 = h >= 150 ? 0.6 : 0.3; }
    else { st = home1 ? 0 : h < GLASSM ? (home ? (q < 0.55 ? 0 : 2) : q < 0.3 ? 1 : q < 0.45 ? 0 : 2) : use === 3 ? (h > 40 ? (q < 0.85 ? 3 : 2) : q < 0.25 ? 3 : q < 0.65 ? 2 : 0) : use === 4 ? (q < 0.6 ? 3 : q < 0.85 ? 2 : 0) : q < 0.9 ? 3 : 1;
      if (st === 3) { tone = 4; s1 = 0.75; blue = frac(b.tint * 377.1) < 0.8; } else { tone = 5; s0 = 0.4; if (st === 0) v1 = 0.55; } if (h >= 90) c0 = h >= 150 ? 0.6 : 0.3; }
    b.era = e; b.tone = tone; b.kind = st + 1;
    for (let k = 0, t = b.tint; k < 6000; k++, t = frac(t + 0.6180339887498949)) { const sd = frac(t * 15.37), v = frac(sd * 7.3), cr = frac(t * 91.7); if (sd < s0 || sd > s1 || v < v0 || v > v1 || (blue && frac(sd * 13.7) > 0.62) || frac(t * 43.1) > pa || cr < c0 || cr > c1) continue; b.tint = t; return; } }

  // The kind of glass of a glass wall (js/map3d/paint.js GTY; ?m3d-glass=0: none), by its age and its building's number (own), so neighbours differ and a building is always the same. How often each is
  // picked: from what stands in the three downtowns; the Strip has its own, as it is bronze and gold as much as blue. No record: any of them
  const GTY = (M3D.paint && M3D.paint.GTY) || null;
  // San Francisco's core close up (js/map3d/close.js; ?m3d-close=old, or without that file: null, and all of it as it was): b.town: an outline of it; b.wall: its wall by the records; b.wh: the wall it is drawn with, 0 as every other building; b.lay: its outline before its street wall was closed up.
  // closeUp: only where the painted look draws it (js/map3d.js lookGiveUp)
  const CLO = M3D.close || null, closeUp = look => CLO && GTY && look === 'a' && M3D.paint.live ? CLO : null;
  const GMIX = {
    town: [{ sky: 15, fin: 12, pale: 12, band: 13, deep: 13, teal: 11, silver: 10, bronze: 7, black: 7 }, null, null,
      { black: 32, bronze: 32, band: 12, deep: 12, silver: 12 },   // to 1984
      { deep: 26, silver: 22, teal: 20, bronze: 12, band: 12, black: 8 },   // to 1999
      { sky: 25, fin: 20, pale: 18, band: 14, teal: 9, silver: 7, deep: 7 }],   // since
    strip: [{ gold: 18, bronze: 20, deep: 14, sky: 14, silver: 14, black: 10, pale: 5, fin: 5 }, null, null,
      { bronze: 38, gold: 24, black: 22, silver: 16 }, { gold: 32, bronze: 24, deep: 16, silver: 16, black: 12 }, { bronze: 20, gold: 16, deep: 18, sky: 16, silver: 14, black: 10, pale: 6 }] };
  const wallOf = (b, h) => { const t0 = Math.max(0, Math.min(1, (h * K * 2.5 - 0.3) / 1.4)), t = t0 * t0 * (3 - 2 * t0), r = (b.tint * 13.37) % 1, g = 0.03 + 0.47 * t, d = 0.12 + 0.16 * t; return r < g ? 4 : r < g + d ? 2 : r < g + d + 0.27 ? 3 : 1; };   // (the kind of wall of a building with none of its own at a height of h, as the shader works it out: gl's st + 1)
  const glassy = b => { if (b.kind) return b.kind >= 4; const t = Math.max(0, Math.min(1, (b.h * K * 2.5 - 0.3) / 1.4)); return (b.tint * 13.37) % 1 < 0.03 + 0.47 * t * t * (3 - 2 * t); };   // (with no kind of its own, as the shader works it out: gl's pg)
  function glassOf(b, own) { const m = GMIX[b.strip ? 'strip' : 'town'], by = b.era && faced(b), w = by === 'pale glass' ? { pale: 1 } : by === 'dark glass' ? { black: 1 } : m[b.age] || m[0]; let s = 0; for (const k in w) s += w[k]; let x = frac(own * 611.3) * s; for (const k in w) if ((x -= w[k]) < 0) return GTY.findIndex(g => g.name === k) + 1; return 0; }

  // The roofs' real colours (js/map3d/roof.js: one of 13 tones an outline, by number from 1; tools/roof3d makes it, and its names are the tones' there). What is drawn is the
  // map's own version of each: the white of a membrane held to a warm ivory, or the sun bleaches the town, and the greys given a hue, so a street of them is calm and not grey.
  const ROOFC = ['#dbd3c5', '#d6c3a4', '#b2b6b2', '#8fb2c4', '#8c979f', '#5f6f7d', '#47505f', '#35507c', '#b39a7a', '#96897d', '#865c4a', '#b5583c', '#6f9a78'].concat(LVE ? ['#b7c3cf'] : []);   // (the last: the stadium's, BOWL; in no data)
  const SLATE = 7;   // (the dark blue grey: the number of its tone, for the ring round the stadium's cushion)
  //                 white      cream      gravel     blue-grey  mid grey   dark grey  tar        solar      tan        taupe      brown      red tile   green

  // env: { inTop(x, z): the place whose block's top holds the point, or -1; inTopOf(i, x, z); hAt(i, x, z): the ground of place i
  // there; boxes: [[x0, z0, x1, z1], ...] the plans of the landmark models (a model wins over the outline at its spot);
  // look: the look of the buildings, read as each shape is made ('0' or none: plain); road(x, z, r): is the circle on a road (optional);
  // nearTop(i, x, z, d): is the point within d of place i's top (optional);
  // for astride (optional: without by, none stands so): by(x, z, d): the place whose top is nearest a point, within d, or -1; at(x, z): the place whose top or built-up waterfront holds the point, or -2 less the place in whose own outline it
  // is off the top (its rounded edge, the groove between two blocks), or -1; lift(i): how far place i rises when it is selected; inland(x, z, r): is what is under and round a point known (INLAND); low(x, z): real land or a pier beyond every block; valley(x, z): the level floor of the Las Vegas valley; shown(): has the coast come;
  // named(x, z): is the point on land; given, a named building (js/map3d/heroes.js) stands in a landmark's plan and at its block's edge (settle; optional) }
  function make(data, env) {
    M3D.real.whole = {}; if (!data || !Array.isArray(data.areas) || !data.areas.length) throw new Error('the building data is not there');
    const chunks = new Map(), grid = new Map(), dens = new Map(), groups = [], talls = [], wholes = [], full = {}, ck = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL); let total = 0, scans = false, named = false, late = 0, lows = 0, signs = 0;   // (late: the outlines after an area's first, the lower ones of Oakland and the Strip, are numbered apart, each area's from a number of its own (32768 for the first such area, 65536 for the next: lows, mine), so every other building keeps its number and with it its look; scans: whether the laser scan's list is one of these outlines, and used, in any area; named: in San Francisco's core, where the named buildings are)
    // an area that cannot be read is left out, the others stand; an outline that is not a building's (its box wider than a chunk, or
    // not near its area at all: a corrupt step) is left out, the rest of its area stands
    let areas = 0;
    for (const a of data.areas) {
      const tallOf = [];
      let list, O;
      try { list = outlines(a);
        if (!a.origin || !isFinite(a.origin[0]) || !isFinite(a.origin[1])) throw new Error('the area has no origin'); O = Geom.proj(a.origin); }
      catch (e) { console.warn('3D map, the real buildings of ' + (a && a.name) + ' left out: ' + (e && e.message || e)); continue; }
      areas++; if (Array.isArray(a.whole) && !list.all) { full[a.name] = true; const p = Geom.proj([a.whole[0], a.whole[1]]), q = Geom.proj([a.whole[2], a.whole[3]]); wholes.push([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), a.name === 'vegas']); }
      const o = a.origin, kx = 1 / (111320 * Math.cos(o[1] * Math.PI / 180)), core = a.name === 'sf-core', er = EON && M3D.eraData.areas.find(q => q && q.name === a.name), all = list.all || list.length, ed = er && er.count === all && er.len === a.data.length && typeof er.data === 'string' && er.data.length === all * 2 ? er.data : null, rr = RON && M3D.roofData.areas.find(q => q && q.name === a.name), rd = rr && rr.count === all && rr.len === a.data.length && typeof rr.data === 'string' && rr.data.length === all ? rr.data : null, sd = roofed(a, list), [gone, left, mate] = [GONE, LEFT, MATE].map(l => l.filter(q => q[0] === a.name).map(q => [...Geom.proj([q[1], q[2]]), q[3], q[4], 0, q])), sf = core || a.name === 'sf', wd = core && CLO ? CLO.records(a.name, all, a.data) : null; let li = -1, mine = a.first > 0 ? 32768 * ++lows : 0; if (sd) { scans = true; if (core) named = true; }   // (ed: the City's records of the area's outlines, two characters each; made for other outlines than these: not used. rd: the tones of their roofs, one character each, in the same way)
      for (const b of list) { li++;
        let ring = [], back = null; for (let k = 0; k < b.pts.length; k += 2) ring.push([o[0] + b.pts[k] * kx, o[1] + b.pts[k + 1] / 111320]); if (a.name === 'vegas' && a.first && li >= a.first && M3D.lvBack) { const q = M3D.lvBack(ring); if (q !== ring) back = M3D.lvBack; ring = q; }   // (the Strip's lower ones: clear of its sidewalks; back: and so what the scan has on such a roof, or it would hang over the wall; a part whose court that would break stays as it was)
        const n = ring.length, p = new Float32Array(n * 2); let ar = 0, cx = 0, cz = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let k = 0; k < n; k++) { const q = Geom.proj(ring[k]); p[k * 2] = q[0]; p[k * 2 + 1] = q[1]; cx += q[0]; cz += q[1]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
        if (!(x1 - x0 <= CS && z1 - z0 <= CS) || !(Math.abs(x0 - O[0]) < FAR && Math.abs(x1 - O[0]) < FAR && Math.abs(z0 - O[1]) < FAR && Math.abs(z1 - O[1]) < FAR)) continue;
        for (let k = 0, j = n - 1; k < n; j = k++) ar += p[j * 2] * p[k * 2 + 1] - p[k * 2] * p[j * 2 + 1];
        if (ar < 0) { for (let k = 0; k < n >> 1; k++) { const j = n - 1 - k, tx = p[k * 2], tz = p[k * 2 + 1]; p[k * 2] = p[j * 2]; p[k * 2 + 1] = p[j * 2 + 1]; p[j * 2] = tx; p[j * 2 + 1] = tz; } ar = -ar; }   // the solid on the left, as land.js winds its rings
        if (!(ar > 1e-5) || !(b.h > 0)) continue;
        let deck = null, core0 = null; if (LV3 && a.name === 'vegas' && sd && sd[li] && sd[li].wall === 'dark glass') { deck = p.slice(); core0 = { p: deck, x0, z0, x1, z1 }; spread(p, n, BOWL.out * K); x0 = z0 = Infinity; x1 = z1 = -Infinity; for (let k = 0; k < n; k++) { x0 = Math.min(x0, p[k * 2]); x1 = Math.max(x1, p[k * 2]); z0 = Math.min(z0, p[k * 2 + 1]); z1 = Math.max(z1, p[k * 2 + 1]); } ar = 2 * Math.abs(areaOf(p)); }   // (the stadium: BOWL)
        const rec = { p, n, deck, core: core0, h: b.h, base: b.base, roof: b.roof, cx: cx / n, cz: cz / n, x0, z0, x1, z1, area: ar / 2, tint: (((a.first && li >= a.first ? (late++, mine++) : total++) * 2654435761) >>> 0) / 4294967296, place: undefined, edge: 0, tint0: 0, own: null, age: 0, rec: ed && ed.substr(li * 2, 2) !== 'AA' ? ed.substr(li * 2, 2) : null, era: -1, tone: 0, rows: 0, kind: 0, code: 0, roofC: rd ? A64.indexOf(rd[li]) : 0, rcode: 0, strip: a.name === 'vegas', sign: a.name === 'vegas' && b.h === SIGN.h && Math.hypot(cx / n - SIGN.at[0], cz / n - SIGN.at[1]) < SIGN.r, h0: b.h, body: 0, plain: 0, drawn: 0, real: null, scan: sd && sd[li] || null, kin: tallOf, late: a.first > 0 && li >= a.first, town: core && !!CLO, li, wall: wd ? CLO.record(wd, li) : 0, wh: 0, lay: null, led: false }; if (rec.scan) { const S = rec.scan; for (const m of S.m) { const P = m[2]; if (back && !m[5]) { const q = []; for (let k = 0; k < P.length; k += 2) q.push([P[k] * kx + o[0], P[k + 1] / 111320 + o[1]]); const r = back(q), courts = loops(P).length; if (r !== q && (courts < 2 || loops(r.flat()).length === courts)) { P.length = 0; for (const [x, y] of r) P.push((x - o[0]) / kx, (y - o[1]) * 111320); } } for (let k = 0; k < P.length; k += 2) { const q = Geom.proj([o[0] + P[k] * kx, o[1] + P[k + 1] / 111320]); P[k] = q[0]; P[k + 1] = q[1]; } if (areaOf(P) < 0) { const q = []; for (let k = P.length - 2; k >= 0; k -= 2) q.push(P[k], P[k + 1]); m[2] = q; }
          if (m[5]) { laid(m[2], p, n, null, true); continue; } m.at = flush(m[2], p, n); if (m[4]) { const o = S.m[m[4] - 1][2]; flush(m[2], o, o.length / 2, m.at); } if (m[2].length !== 8) m[3] = false; }
          if (S.w) S.w = S.w.map(w => { const q = Geom.proj([o[0] + w.x * kx, o[1] + w.y / 111320]); return winged(w, S.a, q[0], q[1], Array.from(p)); }); } rec.tint0 = rec.tint;   // ('AA': no record)
        const row = l => { const q = l.find(q => q[2] === b.h && q[3] === n && Math.hypot(q[0] - rec.cx, q[1] - rec.cz) < 0.02); if (q) q[4]++; return !!q; };   // (within 3 m)
        if (rec.sign) signs++; rec.sf = sf; if (row(gone)) rec.gone = true; rec.left = row(left); rec.mate = row(mate) && !BIG;
        const key = Math.floor(rec.cx / CS) * 65536 + Math.floor(rec.cz / CS); if (b.h >= TALL) { rec.key = key; tallOf.push(rec); } else { let l = chunks.get(key); if (!l) chunks.set(key, l = []); l.push(rec); }
        for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const g = i * 8192 + j; let q = grid.get(g); if (!q) grid.set(g, q = []); q.push(rec); }
        if (core) { const g = ck(rec.cx, rec.cz); dens.set(g, (dens.get(g) || 0) + 1); }
      }
      { const lost = [...gone, ...left, ...mate].filter(q => !q[4]); if (lost.length) console.warn('3D map, the real buildings: no outline of ' + a.name + ' matches ' + [...new Set(lost.map(q => q[5].slice(1).join(' ')))].join('; ') + ' (GONE, LEFT, MATE in js/map3d/real.js)'); }   // (js/map3d/buildings.js made again and one of them changed: tools/real-rows-test.cjs)
      if (LVE && a.name === 'vegas' && signs !== SIGN.n) console.warn('3D map, the real buildings: ' + signs + ' outlines of vegas are taken for the sign on the stadium, not ' + SIGN.n + ' (SIGN in js/map3d/real.js)');
      // the area's tall buildings, by chunk, in groups of about fifty (each group one shape: tall below)
      talls.push(tallOf);
    }
    if (PIERS) for (const l of SHEDS) { const p = new Float32Array(8); let cx = 0, cz = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; l.forEach((q, k) => { const [x, z] = Geom.proj(q); p[k * 2] = x; p[k * 2 + 1] = z; cx += x / 4; cz += z / 4; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      const rec = { p, n: 4, h: 12, base: 0, roof: 0, cx, cz, x0, z0, x1, z1, area: areaOf(p), tint: 0.95, tint0: 0.95, place: undefined, edge: 0, own: null, age: 0, rec: null, era: -1, tone: 0, rows: 0, kind: 0, code: 0, roofC: 11, rcode: 0, strip: false, made: true }, key = Math.floor(cx / CS) * 65536 + Math.floor(cz / CS); let c = chunks.get(key); if (!c) chunks.set(key, c = []); c.push(rec);
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const g = i * 8192 + j; let q = grid.get(g); if (!q) grid.set(g, q = []); q.push(rec); } }
    if (!areas) throw new Error('no area of the building data could be read');
    if (M3D.heroes) try { M3D.heroes.match(grid, ck, named); } catch (e) { console.warn('3D map, the named buildings left out: ' + (e && e.message || e)); }   // the named buildings (js/map3d/heroes.js): each outline of its table is given its shape (b.hero)
    // the heights by the laser scan (a named building's: js/map3d/heroes.js, whose own shape it keeps); one that is tall now, or no longer, changes its list. real: what the scan has of a roof that is drawn from it
    // take(b): b drawn from the scan as any outline. A named building (b.hero) has only its height told here: the one height it has where it is drawn without its shape (b.plain) and the one it is drawn to (b.drawn, for top); should its shape fail, it takes the scan too (chunk)
    const take = b => { const s = b.scan; if (!s) { if (b.plain) b.h = b.plain; return; } const low = b.base > 0 && s.body <= b.base;
      const rises = RISES(b.roof);   // (the data has it under a roof that rises to the middle, which is drawn as it was: from the main roof up)
      b.plain = s.one; if (SON === 1) { b.real = s; b.h = b.plain; } else if (rises && !s.g) { b.real = { h: s.h, m: [], g: null, a: s.a }; b.h = b.body = s.h; }
      else { b.real = low ? { h: s.h, m: [], g: null, a: s.a } : s; b.h = low ? Math.max(s.h, s.top) : s.top; b.body = low ? s.h : s.body; } };
    if (scans) for (const l of new Set(grid.values())) for (const b of l) { if (b.gone || b.real || b.drawn) continue; if (b.hero !== undefined) { if (named) { b.plain = M3D.heroes.high(b, true); b.drawn = M3D.heroes.high(b); } continue; } if (!b.scan) continue; take(b);
      if ((b.h >= TALL) !== (b.h0 >= TALL)) { const key = Math.floor(b.cx / CS) * 65536 + Math.floor(b.cz / CS), t = b.kin, c = chunks.get(key); if (b.h >= TALL) { c.splice(c.indexOf(b), 1); b.key = key; t.push(b); } else { t.splice(t.indexOf(b), 1); if (c) c.push(b); else chunks.set(key, [b]); } } }
    for (const l of talls) { l.sort((u, v) => u.key - v.key); for (let k = 0; k < l.length; k += 50) groups.push(l.slice(k, k + 50)); }
    if (CLO) { CLO.tidy(grid, CELL, K); CLO.undrawn = undrawn; }   // (San Francisco's street walls closed up, js/map3d/close.js)
    // is the circle r round a point built on (by any outline, kept or not: nothing made up stands there either; drawn: not by one that is not drawn, those of GONE and those that stand nowhere, settle below, as the outlines of the Powell and Civic Center stations under Market Street; first: only by one of an area's first outlines)
    function solid(x, z, r, drawn, first) {
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const l = grid.get(i * 8192 + j); if (!l) continue;
        for (const b of l) { if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1 || (first && b.late)) continue; if (drawn) { if (b.place === undefined && !b.gone) settle(b); if (b.gone || b.place < 0) continue; } if (inRing(b.p, b.n, x, z)) return true;
          for (let k = 0, q = b.n - 1; k < b.n; q = k++) { const ax = b.p[q * 2], az = b.p[q * 2 + 1], dx = b.p[k * 2] - ax, dz = b.p[k * 2 + 1] - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - x, ez = az + dz * t - z; if (ex * ex + ez * ez < r * r) return true; } }
      }
      return false;
    }
    // the part of town where every building is real (the core of San Francisco; the boxes of downtown Oakland and of the Strip, to their very edges, where the made-up houses begin): nothing is made up there, built or not
    const dense = (x, z) => (dens.get(ck(x, z)) || 0) >= 2 || wholes.some(q => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
    // and where, though every building is real, the made-up town's trees stay (js/map3d/fabric.js): the Strip's box, whose blocks are too bare without them
    // paved: is a point where one of those trees would stand on a street, a race track or a driveway that the map does not draw (PAVED)
    const planted = (x, z) => wholes.some(q => q[4] && x > q[0] && x < q[2] && z > q[1] && z < q[3]), paved = (x, z) => PAVED.some(q => Math.hypot(q[0] - x, q[1] - z) < 0.07);
    // where a building stands: not under a landmark's plan, not on a road, and on the top of one place
    // (a road: its middle is in the roads' band, a corner or the middle of a wall is on the roadway itself (the band less its margin, RM), or a fifth of
    // its plan is in the band: a corner or a wall in the band's margin beside a raised road or a freeway is a building beside it, as in life (One Rincon
    // Hill, 100 Van Ness); the band, js/map3d/roads.js near: the roadway and a margin round it.
    // On the top: seven in ten of its corners on its place's block, the rounded edge of the top (land.js BEV) counted: a building at the
    // block's edge stands there, its walls taken down past the rounded edge (b.edge; the Avery, LUMINA, the Infinity, Hills Plaza)).
    // A named building (own: it has a row in js/map3d/heroes.js) is cleared only by a landmark whose middle is on it (the model is that building: St. Regis and
    // the W stand beside SFMOMA), and needs its middle on the top and every corner on land, not seven in ten on the top (MIRA))
    // (the stadium, BOWL: placed by the outline the data has, its walls 40 m further out are never what a road or a block's edge takes away, whenever the fine list of the roads comes)
    // for makeWay (below): the outlines whose box meets [x0, z0, x1, z1], those that are no building left out; and whether one of them would stand if the roads were where road(x, z, r) says (roadAt: whom settle asks, env.road but for that), by settle itself, what it had found left as it was
    let roadAt = env.road || null;
    function beside(x0, z0, x1, z1) { const s = new Set(); for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (const b of grid.get(i * 8192 + j) || []) if (!b.gone && b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0) s.add(b); return s; }
    function would(b, road) { const k = ['place', 'edge', 'two', 'wharf', 'lvl', 'open', 'spot'], v = k.map(q => b[q]); roadAt = road; try { settle(b); return b.place >= 0; } finally { roadAt = env.road || null; k.forEach((q, i) => { b[q] = v[i]; }); } }
    function settle(b) { if (!b.deck) return void settled(b); const k = ['p', 'x0', 'z0', 'x1', 'z1'], v = k.map(q => b[q]); Object.assign(b, b.core); try { settled(b); } finally { k.forEach((q, i) => { b[q] = v[i]; }); } }
    function settled(b) {
      b.place = -1; b.edge = 0; b.wharf = null; b.lvl = false; const own = !!env.named && b.hero !== undefined;
      if (PIERS && env.pier && b.x1 > PBOX[0] && b.x0 < PBOX[2] && b.z1 > PBOX[1] && b.z0 < PBOX[3]) { let m = 0, on = 0; const st = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 9;   // (a building on a pier: a third of its plan on the deck, or the pier's number on its front; it stands there whatever the road's margin or the block's edge says)
        for (let x = b.x0 + st / 2; x < b.x1; x += st) for (let z = b.z0 + st / 2; z < b.z1; z += st) if (inRing(b.p, b.n, x, z)) { m++; if (env.pier(x, z)) on++; }
        const nos = PIERS.filter(q => numbered(q) === b); if (on > m * 0.33 || (nos.length && env.pier(b.cx, b.cz) !== undefined && env.inTop(b.cx, b.cz) >= 0)) {
          for (const q of env.boxes || []) { const mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2; if ((b.cx > q[0] && b.cx < q[2] && b.cz > q[1] && b.cz < q[3]) || (mx > b.x0 && mx < b.x1 && mz > b.z0 && mz < b.z1 && inRing(b.p, b.n, mx, mz))) return; }   // (none through a landmark's model, as below)
          b.wharf = { low: on > 0, nos }; b.place = env.pierPlace; return; } }
      if (b.made) return;
      // one of the Strip's lower outlines by the model itself, not by its box: what a resort's model has nothing on (a garage behind it, a wing it leaves out) stands, what touches any part of it (a wall, a pool, a lake, a garden) does not (b.open: asked once, as neither moves; settle comes again after resettle)
      if (b.late && b.strip && env.clear) { if (b.open === undefined) b.open = env.clear(b); if (!b.open) return; }
      else if (underModel(b, own)) return;
      if (roadAt && barred(b) && !(ROADSIDE && roadAt === env.road && roadside(b))) return;
      const i = env.inTop(b.cx, b.cz), lv = LVE && b.strip && env.valley && env.valley(b.cx, b.cz); if (i < 0) return void (lv ? level(b, i) : astride(b)); let on = 0, edge = 0; for (let k = 0; k < b.n; k++) { const x = b.p[k * 2], z = b.p[k * 2 + 1]; if (env.inTopOf(i, x, z)) on++; else if (EDGE > 0 && env.nearTop && env.nearTop(i, x, z, EDGE)) { on++; edge = 1; } }
      // (one of the Strip's lower ones hangs over nothing: each corner on a top no more than a storey off its own ground, or over the rounded edge of its own no more than a storey down (LIP); past that is the wall of the block, and the trench between two blocks is far deeper than a building's foot)
      if (b.late && b.strip && EDGE > 0 && env.nearTop) for (let k = 0; k < b.n; k++) { const x = b.p[k * 2], z = b.p[k * 2 + 1], j = env.inTop(x, z); if (j < 0 ? !env.nearTop(i, x, z, LIP) : j !== i && Math.abs(env.hAt(j, x, z) - env.hAt(i, x, z)) > STOREY) return void (lv && level(b, i)); }
      if (on >= b.n * 0.7) { b.place = i; b.edge = edge; }
      else if (own) { for (let k = 0; k < b.n; k++) if (!env.named(b.p[k * 2], b.p[k * 2 + 1])) return; b.place = i; b.edge = 1; }
      else if (lv) level(b, i); else astride(b);
    }
    // is a landmark's model where it stands
    function underModel(b, own) { for (const q of env.boxes || []) { if (!own && b.cx > q[0] && b.cx < q[2] && b.cz > q[1] && b.cz < q[3]) return true; const mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2; if (mx > b.x0 && mx < b.x1 && mz > b.z0 && mz < b.z1 && inRing(b.p, b.n, mx, mz)) return true; } return false; }
    // the outlines of San Francisco's core that stand nowhere, but for GONE's and those a model stands for, by their place in the list: tools/walls3d.js --check holds its own list of them against this
    function undrawn() { const o = new Set(); for (const l of grid.values()) for (const b of l) { if (!b.town || b.gone || o.has(b.li)) continue; if (b.place === undefined) settle(b); if (!(b.place >= 0) && !underModel(b, !!env.named && b.hero !== undefined)) o.add(b.li); } return [...o].sort((x, y) => x - y); }
    // an outline of the Strip that is on no one block: its blocks and the valley's floor between and round them lie level (js/map3d/land.js VALLEY), so it stands whole, as in life: with the block i that holds its middle, else the
    // one that holds the most of its plan (points about a tenth of its width apart), rising with that or with a second one it reaches over, its walls going on down as it does (b.two, b.edge 2: as astride's); off them all, on the floor (the
    // place after the last: the land's colour, never lifted). Never through a landmark's model: a tall one is asked of the model too here, as only its box was before
    // (b.sign: SIGN; b.left: LEFT)
    function level(b, i) {
      if (b.sign || b.left) return;
      if (b.open === undefined) b.open = !env.clear || env.clear(b); if (!b.open) return;
      const st = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 10, held = new Map(), tell = (x, z) => { const t = env.inTop(x, z); if (t >= 0 && t < env.pierPlace) held.set(t, (held.get(t) || 0) + 1); };
      for (let x = b.x0 + st / 2; x < b.x1; x += st) for (let z = b.z0 + st / 2; z < b.z1; z += st) if (inRing(b.p, b.n, x, z)) tell(x, z); for (let k = 0; k < b.n; k++) tell(b.p[k * 2], b.p[k * 2 + 1]);
      const by = [...held].sort((u, v) => v[1] - u[1]).map(q => q[0]); if (i < 0) i = by.length ? by[0] : env.pierPlace; const j = by.find(t => t !== i); b.place = i; b.edge = i === env.pierPlace ? 0 : 2; b.two = j === undefined ? -1 : j; b.lvl = true;
    }
    // the ball that holds a list of the Strip's buildings, for what is off the screen to be left out by: [x, y, z, radius]; by where they stand, not by their square of the map, which some reach out of (put, below). null: by the square, as everywhere else. (The room they grow and rise in: js/map3d.js rbBall)
    const room = l => l.reduce((r, b) => [Math.min(r[0], b.x0), Math.min(r[1], b.z0), Math.max(r[2], b.x1), Math.max(r[3], b.z1)], [Infinity, Infinity, -Infinity, -Infinity]);
    const ball = (l, y0, y1) => { if (!LVE || !l[0].strip || !isFinite(y0)) return null; const r = room(l); return [(r[0] + r[2]) / 2, (y0 + y1) / 2, (r[1] + r[3]) / 2, Math.hypot((r[2] - r[0]) / 2, (r[3] - r[1]) / 2, (y1 - y0) / 2)]; };
    // The Strip's shapes, once, before the first is made: a building that level (above) has let in goes into the piece of the map (a square's quarter, for the tall ones a group of theirs) that holds others and grows least by it, the more so the more corners
    // stand in it already (all of it is drawn when any of it is on the screen), so there is no shape, and no draw call, more for them (b.quad). Each of the
    // 1,400 outlines is placed for it, which is too much for one turn: in steps, the tall ones by themselves (the view of the whole map asks for those, and someone who never leaves the Bay needs no more), then, when a square of the Strip is asked for, the rest and the bare ground round
    // them (bare, below). ready(ix, iz, until), tallReady(g, until): the steps for that square or group, until that moment: 0 more to do, 1 all done before, 2 done now (the squares' reach, wide, is known: the list of them is asked for again)
    const quarter = (b, ix, iz) => b.quad !== undefined ? b.quad : (b.cx >= (ix + 0.5) * CS ? 1 : 0) + (b.cz >= (iz + 0.5) * CS ? 2 : 0);
    const wide = new Map();   // (a square of the map whose buildings reach out of it, and how far: it is made and shown from that much further off)
    const set = b => { if (b.gone) return false; if (b.place === undefined) settle(b); return b.place >= 0; }, onStrip = l => l.length > 0 && !!l[0].strip, heft = l => l.reduce((n, b) => n + b.n, 0), size = r => Math.hypot(r[2] - r[0], r[3] - r[1]) / 2;
    const both = (r, b) => [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])];
    const put = (T, b) => { let to = null, m = Infinity; for (const t of T) { const g = (size(both(t.r, [b.x0, b.z0, b.x1, b.z1])) - size(t.r)) * (60 + t.w); if (g < m) { m = g; to = t; } } to.r = both(to.r, [b.x0, b.z0, b.x1, b.z1]); to.w += b.n; return to; };
    function* fileTall() { const high = groups.filter(onStrip), T = [];
      for (const g of high) { const l = []; for (const b of g) { if (set(b) && !b.lvl) l.push(b); yield; } if (l.length) T.push({ g, l, r: room(l), w: heft(l) }); }
      if (T.length) for (const g of high) for (const b of g.filter(b => b.lvl)) { g.splice(g.indexOf(b), 1); put(T, b).g.push(b); } }
    function* fileLow() { while (!file('tall', 0)) yield; const parts = [], fresh = [];
      for (const [k, l] of [...chunks]) { if (!onStrip(l)) continue; const Q = [[], [], [], []]; for (const b of l) { if (set(b)) { if (b.lvl) fresh.push([k, b]); else Q[quarter(b, k >> 16, k & 65535)].push(b); } yield; } Q.forEach((v, q) => { if (v.length) parts.push({ k, q, r: room(v), w: heft(v) }); }); }
      if (parts.length) for (const [k, b] of fresh) { const t = put(parts, b), l = chunks.get(k); b.quad = t.q; if (t.k !== k) { l.splice(l.indexOf(b), 1); chunks.get(t.k).push(b); const out = Math.hypot(b.cx - ((t.k >> 16) + 0.5) * CS, b.cz - ((t.k & 65535) + 0.5) * CS) - CS * 0.7; if (out > (wide.get(t.k) || 0)) wide.set(t.k, out); } }
      const held = []; if (LV5) for (const l of [...chunks.values(), ...groups]) { if (!onStrip(l)) continue; for (const b of l) if (modelled(b)) held.push(b); yield; }
      yield* clearing(fresh.map(q => q[1]).concat(held, ...groups.filter(onStrip).map(l => l.filter(b => b.lvl)))); }
    // (LV5: an outline of the Strip not drawn because a hotel's own model stands there, the part of it at least that is on the valley's floor)
    const modelled = b => b.place === -1 && !b.sign && !b.left && (b.open === false || (b.open === undefined && (env.boxes || []).some(q => b.cx > q[0] && b.cx < q[2] && b.cz > q[1] && b.cz < q[3]))) && Array.from({ length: b.n }, (_, k) => env.inTop(b.p[k * 2], b.p[k * 2 + 1])).some(i => i < 0);
    const jobs = {}, filed = { tall: !LVE, low: !LVE }, file = (k, until) => { if (filed[k]) return 1; const job = jobs[k] || (jobs[k] = k === 'tall' ? fileTall() : fileLow()); while (!job.next().done) if (performance.now() >= until) return 0; filed[k] = true; return 2; };
    const ready = (ix, iz, until) => onStrip(chunks.get(ix * 65536 + iz) || []) ? file('low', until) : 1, tallReady = (g, until) => onStrip(groups[g] || []) ? file('tall', until) : 1;
    // the ground round the buildings that level let in, for the city painted on the valley's floor (js/map3d/paint.js LVCITY), whose made-up houses and streets keep clear of them: how far each point is from the nearest wall, 0 inside, 255 for BARE or more, a byte to every 8 m
    // (bare: { x0, z0, w, h, cell, far, data }, null until it is worked out: js/map3d.js lvBare)
    // (and none of it between two of them, a court or a street with walls on two opposite sides 200 m apart at most, by two lines of sight next to each other of the eight tried: 0 there too, and from its open ends the city comes back within some 15 m)
    function* between(data, w, h, cell, far) {
      const bits = new Uint8Array(w * h), F = [new Uint8Array(w * h), new Uint8Array(w * h)], at = [];
      for (let a = 0; a < 8; a++) { const [dx, dz] = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1]][a], most = Math.floor(200 * K / (cell * Math.hypot(dx, dz))) + 1;
        for (const s of [1, -1]) { const T = F[s > 0 ? 0 : 1]; for (let n = 0; n < h; n++) { const j = s > 0 ? n : h - 1 - n, pj = j - s * dz; for (let m = 0; m < w; m++) { const i = s > 0 ? m : w - 1 - m, q = j * w + i, pi = i - s * dx; T[q] = data[q] === 0 ? 0 : pj < 0 || pj >= h || pi < 0 || pi >= w ? 255 : Math.min(255, T[pj * w + pi] + 1); } if (n % 24 === 23) yield; } }
        for (let q = 0; q < bits.length; q++) if (data[q] && F[0][q] + F[1][q] <= most) bits[q] |= 1 << a; yield; }
      for (let q = 0; q < bits.length; q++) if (bits[q] & ((bits[q] << 1) | (bits[q] >> 7))) at.push(q); yield;
      for (const q of at) data[q] = 0; const R = Math.ceil(far / cell); let n = 0;
      for (const q of at) { const i = q % w, j = (q - i) / w; if (i < R || j < R || i >= w - R || j >= h - R || (data[q - 1] | data[q + 1] | data[q - w] | data[q + w]) === 0) continue; if (++n % 40 === 0) yield;
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const p = q + v * w + u, d = Math.min(255, Math.round(Math.max(0, Math.hypot(u, v) * 3 - 1) * cell / far * 255)); if (d < data[p]) data[p] = d; } }
    }
    // The painted streets (LVCITY's own numbers: a big one every mile, a lesser one half way, none where the Strip itself runs) that have LEAST or more of their middle line under the buildings of l: [x0, z0, x1, z1, the way the street runs, 0 along x or 1 along z, how far it fades out beyond the two ends] of
    // what is left out. Of a big one, which is a real street, only what is under them and 20 m to either side (two buildings less than GAP apart as one); a lesser one goes whole, from one crossing to the next, so that it does not end at a wall. Not where the Strip's places or the airfield (onField, as LVCITY has it)
    // lie over them: they end there anyway
    const onField = (x, z) => { const a = Math.abs(x - 4908.5) - 10.2, b = Math.abs(z - 2155.5) - 7; return Math.max(a, b, 0.72 * (a + b) + 2.2) < 0; };
    function unroad(l) {
      const O = [4880.3, 2140.1], S = [5.45, 5.5], STRIP = 2, ST = 2 * K, LEAST = 15 * K, GAP = 70 * K, under = new Map(), out = [];   // (crossings i, j: half miles east and south of O, the odd ones on the lesser streets; ST: the step along a street; under: a street's steps under a building)
      for (const b of l) for (const d of [0, 1]) { const u = d ? 0 : 1, lo = d ? b.x0 : b.z0, hi = d ? b.x1 : b.z1, t0 = d ? b.z0 : b.x0, t1 = d ? b.z1 : b.x1;
        for (let i = Math.ceil((lo - O[u]) / S[u]); i <= (hi - O[u]) / S[u]; i++) { if (d && i === STRIP) continue; const c = O[u] + i * S[u];
          for (let n = Math.ceil(t0 / ST); n * ST < t1; n++) { const t = n * ST, x = d ? c : t, z = d ? t : c; if (!inRing(b.p, b.n, x, z) || env.inTop(x, z) >= 0 || onField(x, z)) continue; const k = d + '/' + i; if (!under.has(k)) under.set(k, new Set()); under.get(k).add(n); } } }
      for (const [k, on] of under) { const [d, i] = k.split('/').map(Number), a = d ? 1 : 0, c = O[1 - a] + i * S[1 - a], add = (t0, t1, W, f) => out.push(d ? [c - W, t0, c + W, t1, 1, f] : [t0, c - W, t1, c + W, 0, f]), runs = [];
        for (const n of [...on].sort((p, q) => p - q)) { const m = i & 1 ? Math.floor((n * ST - O[a]) / S[a]) : 0, r = runs[runs.length - 1]; if (r && r.m === m && (i & 1 || (n - r.b) * ST < GAP)) { r.b = n; r.n++; } else runs.push({ a: n, b: n, n: 1, m }); }
        const half = q => q & 1 ? 0.075 : d === 0 && q === STRIP ? -0.3 : 0.13; for (const r of runs) if (r.n * ST >= LEAST) { if (i & 1) add(O[a] + r.m * S[a] + half(r.m), O[a] + (r.m + 1) * S[a] - half(r.m + 1), 0.3, 0); else add((r.a * ST) - 20 * K, (r.b * ST) + 20 * K, 0.28, 34 * K); } }
      return out; }
    let bare = null; function* clearing(l) { if (!l.length) return; const cell = 8 * K, far = 64 * K, r = room(l), cuts = LV5 ? unroad(l) : []; for (const c of cuts) { r[0] = Math.min(r[0], c[0]); r[1] = Math.min(r[1], c[1]); r[2] = Math.max(r[2], c[2]); r[3] = Math.max(r[3], c[3]); } const x0 = r[0] - far - cell, z0 = r[1] - far - cell, w = Math.ceil((r[2] + far + cell - x0) / cell) + 1, h = Math.ceil((r[3] + far + cell - z0) / cell) + 1; if (!(w * h < 4e6)) return; const data = new Uint8Array(w * h).fill(255);
      for (const b of l) for (let j = Math.floor((b.z0 - far - z0) / cell); j <= (b.z1 + far - z0) / cell; j++) { const z = z0 + (j + 0.5) * cell; for (let i = Math.floor((b.x0 - far - x0) / cell); i <= (b.x1 + far - x0) / cell; i++) { const x = x0 + (i + 0.5) * cell, q = j * w + i; if (!data[q]) continue; let m = far * far;
          for (let k = 0, e = b.n - 1; k < b.n; e = k++) { const ax = b.p[e * 2], az = b.p[e * 2 + 1], dx = b.p[k * 2] - ax, dz = b.p[k * 2 + 1] - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez; if (d < m) m = d; }
          const v = inRing(b.p, b.n, x, z) ? 0 : Math.round(Math.sqrt(m) / far * 255); if (v < data[q]) data[q] = v; } yield; }
      if (LV3) { const two = new Uint8Array(w * h * 2); for (let q = 0; q < data.length; q++) two[q * 2 + 1] = data[q]; for (const [cx0, cz0, cx1, cz1, d, f] of cuts) for (let j = Math.ceil((cz0 - d * f - z0) / cell - 0.5); j <= (cz1 + d * f - z0) / cell - 0.5; j++) for (let i = Math.ceil((cx0 - (1 - d) * f - x0) / cell - 0.5); i <= (cx1 + (1 - d) * f - x0) / cell - 0.5; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, q = (j * w + i) * 2 + 1; if (!onField(x, z)) two[q] = Math.min(two[q], Math.round(Math.max(0, d ? cz0 - z : cx0 - x, d ? z - cz1 : x - cx1) / far * 255)); } yield; yield* between(data, w, h, cell, far); for (let q = 0; q < data.length; q++) two[q * 2] = data[q]; bare = { x0, z0, w, h, cell, far, data: two }; return; }   // (two bytes each: with the ground between two buildings as no ground, for the lots, the houses and the small streets; and the walls alone, for the big streets, which are real ones and run on between them)
      bare = { x0, z0, w, h, cell, far, data }; }
    // an outline of San Francisco whose middle is on no block's top, or with fewer than seven in ten of its corners on it: it stands between two blocks, or on the edge of one. It stands with the block whose top holds the
    // most of its plan (points about a tenth of its width apart), or, where none holds any, the nearest within BESIDE (45 m); and its walls go down past the ground, to the floor of the groove between
    // the blocks, and as far again as a block rises when it is selected (b.edge 2: skirt, in shape), so no part of it hangs over the groove. Where it reaches over a second block too, rounded edge and all, it rises with
    // whichever of the two is selected (b.two; POS in gl), or that one would come up through it. Beyond every block, on land or a pier that the coast built, it stands on that (Hyde Street Pier's). Not Oakland's or the
    // Strip's, nor a named building: as they were. (What it finds is kept until the coast comes or goes: spot)
    function astride(b) {
      if (!ASTR || !env.by || !b.sf || b.left || b.hero !== undefined) return;
      const now = env.shown ? !!env.shown() : true; if (!b.spot || b.spot[2] !== now) b.spot = [...spotOf(b), now]; const [i, j] = b.spot; if (i < 0) return; b.place = i; b.edge = i === env.pierPlace ? 1 : 2; b.two = j;
    }
    function spotOf(b) {
      if (env.inland && !env.inland(b.cx, b.cz, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + INLAND)) return [-1, -1];
      const st = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 10, held = new Map(), off = []; let i = -1, m = 0, j = -1;
      for (let x = b.x0 + st / 2; x < b.x1; x += st) for (let z = b.z0 + st / 2; z < b.z1; z += st) if (inRing(b.p, b.n, x, z)) { const t = env.at(x, z); if (t < -1) off.push([-2 - t, x, z]); if (t < 0) continue; const k = (held.get(t) || 0) + 1; held.set(t, k); if (k > m) { m = k; i = t; } }
      if (i < 0) i = env.by(b.cx, b.cz, BESIDE); if (i < 0) return [env.low && env.low(b.cx, b.cz) ? env.pierPlace : -1, -1];
      for (const [t, x, z] of off) if (t !== i && env.nearTop(t, x, z, EDGE)) held.set(t, (held.get(t) || 0) + 1);
      m = 0; for (const [t, k] of held) if (t !== i && k > m) { m = k; j = t; } return [i, j];
    }
    // the one outline a pier's number belongs to: that which holds its point, else the nearest within 7 m
    const NOB = new Map(), numbered = q => { let o = NOB.get(q); if (o !== undefined) return o; o = null; let bd = 0.05; const [, x, z] = q, seen = new Set(); for (let i = Math.floor((x - bd) / CELL); i <= Math.floor((x + 0.05) / CELL); i++) for (let j = Math.floor((z - 0.05) / CELL); j <= Math.floor((z + 0.05) / CELL); j++) for (const b of grid.get(i * 8192 + j) || []) { if (seen.has(b) || b.gone) continue; seen.add(b);
      let m = inRing(b.p, b.n, x, z) ? -1 : Infinity; for (let k = 0, e = b.n - 1; k < b.n && m > 0; e = k++) { const ax = b.p[e * 2], az = b.p[e * 2 + 1], dx = b.p[k * 2] - ax, dz = b.p[k * 2 + 1] - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z)); } if (m < bd) { bd = m; o = b; } } NOB.set(q, o); return o; };
    const PBOX = (() => { const a = Geom.proj([-122.4340, 37.8125]), c = Geom.proj([-122.3780, 37.7560]); return [a[0], a[1], c[0], c[1]]; })();
    // is an outline on a road, by what roadAt says (settled, above)
    function barred(b) { if (roadAt(b.cx, b.cz, 0.04)) return true; let hit = false;
      for (let k = 0, j = b.n - 1; k < b.n; j = k++) { const x = b.p[k * 2], z = b.p[k * 2 + 1], mx = (x + b.p[j * 2]) / 2, mz = (z + b.p[j * 2 + 1]) / 2; if (roadAt(x, z, -RM) || roadAt(mx, mz, -RM)) return true; if (!hit) hit = roadAt(x, z, 0) || roadAt(mx, mz, 0); }
      return hit && onRoad(b) >= 0.2; }
    // Beside a freeway or a ramp the roads' band is wider than the roadway: a bank of up to 51 m where the road lies over its ground, and the ridge of earth under a high one. That is made-up ground, and a building beside such a road stands in it, as the towers by the Bay Bridge's ramps do; ?m3d-roadside=old:
    // left out, as it was. So one the test above bars is asked again (env.ways: the roads' own lines, once they are laid; before that, and with ?m3d-roads=old, the test stands): does it stand by the freeways and ramps as they are drawn? It does where its middle is on none; its walls are WALLR off each, and off the barrier and
    // the lamps along it (nearer: drawn in from it by as much, drawIn, where that keeps two thirds of its plan, all of it inside its own outline; never a named one); a deck that passes over it clears its roof; and its roof stands clear of the earth (1 m), and SHOW over the road's own bank where that comes to its walls. By a highway that is one of the city's streets (townway: Van Ness, Lombard,
    // 19th Avenue) it stands as by any street, whole, where its walls are off what is drawn of it by as much as settle asks there (BAND less RM); never drawn in. What else bars it still does: a street, a street made up at a ramp's end, a tunnel's mouth, a bridge's end, and always the water.
    // (reach: how far js/map3d/roads.js near has a road reach from its line at step k, bank and all: wide there; 0: a deck up in the air, which it does not count: low there)
    let WL = null, WB = null; const reach = (l, k) => { const c = Math.max(l.C[k], l.C[k + 1]); return l.st === 1 && Math.min(l.C[k], l.C[k + 1]) >= 0.12 * SV ? 0 : l.hw + BAND + (l.prim ? 0.4 * c : Math.min(0.36, 1.4 * c)); };
    const inTown = (x, z) => x > TOWN[0][0] && x < TOWN[1][0] && z < TOWN[0][1] && z > TOWN[1][1], townway = l => l.cls === 2 && l.st === 0 && l.area === 0 && [0, l.n - 1].every(k => inTown(l.X[k], l.Z[k]));
    function roadside(b) { const W = env.ways && env.ways(); if (!W) return false;
      if (WL !== W.L) { WL = W.L; WB = WL.map(l => { if (l.dead || l.st === 2) return null; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let k = 0; k < l.n; k++) { const x = l.X[k], z = l.Z[k]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } const m = l.hw + BAND + 0.36 + MIDDLE; return [x0 - m, z0 - m, x1 + m, z1 + m]; }); }
      const free = [], street = []; WL.forEach((l, i) => { const q = WB[i]; if (!q || q[0] > b.x1 || q[2] < b.x0 || q[1] > b.z1 || q[3] < b.z0) return; const m = l.hw + BAND + 0.36 + MIDDLE; for (let k = 0; k < l.n - 1; k++) if (Math.min(l.X[k], l.X[k + 1]) < b.x1 + m && Math.max(l.X[k], l.X[k + 1]) > b.x0 - m && Math.min(l.Z[k], l.Z[k + 1]) < b.z1 + m && Math.max(l.Z[k], l.Z[k + 1]) > b.z0 - m) (l.prim || l.stub ? street : free).push([l.X[k], l.Z[k], l.X[k + 1], l.Z[k + 1], l, k]); });
      const on = (T, x, z, r) => T.some(q => { const w = reach(q[4], q[5]); return w > 0 && segOff(x, z, q[0], q[1], q[2], q[3]) < w + r; });
      const stays = o => { roadAt = (x, z, r) => W.wet(x, z) || on(street, x, z, r) || env.road(x, z, r) && !on(free, x, z, r) && !(W.earth(x, z) > -Infinity); try { return !barred(o); } finally { roadAt = env.road; } }; if (!stays(b)) return false;
      const S = K * V, i = env.inTop(b.cx, b.cz), j = i < 0 ? env.by(b.cx, b.cz, BESIDE) : i; if (j < 0) return false; const top = env.hAt(j, b.cx, b.cz) + (b.drawn || b.h) * S, clear = (x, z) => !(W.earth(x, z) > top - S), st = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 10;   // (top: its roof, as a height of the map's, as the roads' Y are: the ground under it and under the road are not one)
      for (let k = 0; k < b.n; k++) if (!clear(b.p[k * 2], b.p[k * 2 + 1])) return false; for (let x = b.x0 + st / 2; x < b.x1; x += st) for (let z = b.z0 + st / 2; z < b.z1; z += st) if (inRing(b.p, b.n, x, z) && !clear(x, z)) return false;
      const copy = o => ({ p: o.p.slice(), n: o.n, area: o.area, scan: null }), moves = []; let c = copy(b); for (let go = 0; go < 5; go++) { let need = 0, at = null, bank = -Infinity;   // (c: tried on a copy; need: how much too near it is to the one it is nearest to; bank: the highest a road's own bank stands at its walls)
        for (const q of free) { const [ax, az, bx, bz, l, k] = q, y = Math.min(l.Y[k], l.Y[k + 1]), way = townway(l), room = way ? BAND - RM : WALLR; if (l.DK[k] && y - 3.6 * S > top) continue;   // (a deck over its roof; 3.6 m: how far down the beam on its columns hangs)
          const off = (sx, sz, tx, tz, t0, t1) => { const o = segGap(c, sx, sz, tx, tz), sd = o[1] * l.NX[k] + o[2] * l.NZ[k] > 0 ? 1 : -1, e0 = roadEdge(l, k, sd, W.nodes), e1 = roadEdge(l, k + 1, sd, W.nodes); return [o, Math.max(e0 + (e1 - e0) * t0, e0 + (e1 - e0) * t1), way ? 0 : (l.DK[k] ? 0.55 : 0.8) * K, sd]; };   // (what stands all along the roadway: on a deck its parapet and lamps, to 0.55 m; else the verge and its rail, to 0.8 m)
          const [o, e, by, sd] = off(ax, az, bx, bz, 0, 1), u = Math.max(0, o[0] - e - 0.8 * K); if (!l.DK[k] && !(l.st === 1 && l.C[k] < 7.5 * S && !(W.earth(ax, az) > -Infinity)) && u < 0.36) bank = Math.max(bank, y - 0.1 * S - u / 1.4); if (segOff(b.cx, b.cz, ax, az, bx, bz) < e) return false;   // (js/map3d/roads.js bankRow: from the verge down at 1 in 1.4, for 51 m at most; none by a raised road's low end, which is fill between walls: styleOf)
          if (e + by + room - o[0] > need) for (let m = Math.ceil(Math.hypot(bx - ax, bz - az) / (2 * K)), i = 0; i < m; i++) { const t = i / m, w = (i + 1) / m, [o, e, by] = off(ax + (bx - ax) * t, az + (bz - az) * t, ax + (bx - ax) * w, az + (bz - az) * w, t, w), v = e + by + room - o[0]; if (v > 0 && way) return false; if (v > need) { need = v; at = o; } }   // (again by pieces of 2 m, as the road's edge moves along the step)
          if (!way && !l.DK[k]) for (const [t, r] of posts(l, k)) { const w = sd * (e + K), x = ax + (bx - ax) * t + l.NX[k] * w, z = az + (bz - az) * t + l.NZ[k] * w, o = segGap(c, x, z, x, z), v = room + r - o[0]; if (v > need) { need = v; at = o; } } }   // (and off each lamp and each post of a sign over the road, on the verge)
        if (!(need > 0)) { if (bank > top - SHOW * S || moves.length && !stays(c)) return false; for (const m of moves) drawIn(b, ...m); return true; }
        if (b.hero !== undefined || !(at[0] > 0)) return false; const nx = at[1] / at[0], nz = at[2] / at[0], { ux, uz } = boxed(b.p); let to = null;   // (straight away from the road, or, where a wall that runs aslant to that would go sideways out of the outline, along the way the building lies)
        for (const [x, z] of [[nx, nz], [ux, uz], [-ux, -uz], [-uz, ux], [uz, -ux]]) { const t = x * nx + z * nz, m = [x, z, (need + 1e-3) / t], o = copy(c); if (t < 0.3 || !drawIn(o, ...m) || o.area < b.area * 2 / 3 || !inPlan(o, b)) continue; if (!to || o.area > to.area) { to = o; to.m = m; } }   // (1e-3: 14 cm past what is asked, as an outline's numbers are only good to a centimetre)
        if (!to) return false; c = to; moves.push(to.m); }
      return false; }
    // how far what is drawn of a freeway or a ramp reaches from its line at station k, to its left (sd 1) or its right, as js/map3d/roads.js lays it (lanesAt, sect): its lanes, one that comes or goes eased in over 60 m (e0, e1), and its shoulder, a ramp's as wide as the freeway's where it leaves it. And the 3 m by which its mouth widens
    // where it ends at a street: over which of its last metres that file only knows once the ground's streets are painted, so over all it may be (FLARE)
    function roadEdge(l, k, sd, nodes) { const f = t => { t = Math.max(0, Math.min(1, t)); return 1 - t * t * (3 - 2 * t); }, s0 = l.S[k], s1 = l.len - s0, r = Math.min(60 * K, l.len / 2) || 1, [n0, o0] = l.e0 || [l.lanes, 0], [n1, o1] = l.e1 || [l.lanes, 0], a = f(s0 / r), z = f(s1 / r), n = l.lanes + (n0 - l.lanes) * a + (n1 - l.lanes) * z, o = o0 * a + o1 * z;
      const sh = SHOULDER[l.cls] || SHOULDER[1], q = sd > 0 && !l.two ? 0 : 1, m = l.cls === 1 ? Math.max(l.at0 ? f(s0 / (60 * K)) : 0, l.at1 ? f(s1 / (60 * K)) : 0) : 0, w = sh[q] + (SHOULDER[0][sd > 0 ? 0 : 1] - sh[q]) * m;
      const far = Math.min(FLARE, l.len * 0.6 + 0.1), open = (i, k) => { if (!inTown(l.X[k], l.Z[k])) return false; const E = nodes[i].ends; for (let e = 0; e < E.length; e += 2) { const o = WL[E[e]]; if (o !== l && !o.dead && !o.prim) return false; } return true; }; return (n - sd * o) / 2 * 3.6 * K + (w + (l.cls !== 2 && (s0 < far && open(l.n0, 0) || s1 < far && open(l.n1, l.n - 1)) ? 3 : 0)) * K; }
    // the lamps along step k of a road (one every 57 m of a whole road: js/map3d/roads.js lampsOf) and the posts of a sign over it (gantry): how far along the step each stands, how thick it is
    const posts = (l, k) => { const o = [], a = l.S[k], d = l.S[k + 1] - a || 1; for (let i = Math.ceil((a + l.co - 0.12) / 0.4), t; (t = (i * 0.4 + 0.12 - l.co - a) / d) < 1; i++) o.push([t, 0.3 * K]); for (const g of l.GS || []) if (g.k === k) o.push([g.t, 0.7 * K]); return o; };
    // is an outline drawn in (c) still inside its own (b), to 5 cm, and in none but the squares of the grid that b is filed in (a wall that runs aslant to the way it is moved goes sideways too)
    const inPlan = (c, b) => { for (let k = 0; k < c.n; k++) if (wallOff(b, c.p[k * 2], c.p[k * 2 + 1]) > 0.05 * K) return false; const f = v => Math.floor(v / CELL); return f(c.x0) >= f(b.x0) && f(c.x1) <= f(b.x1) && f(c.z0) >= f(b.z0) && f(c.z1) <= f(b.z1); };
    // how near an outline comes to a step of a road: [how far off (0: it is on it), and the way there from the road]
    function segGap(b, ax, az, bx, bz) { let m = inRing(b.p, b.n, ax, az) ? 0 : Infinity, ux = 0, uz = 0; const p = b.p, tell = (x, z) => { const d = Math.hypot(x, z); if (d < m) { m = d; ux = x; uz = z; } }, foot = (x, z, cx, cz, ex, ez) => { const dx = ex - cx, dz = ez - cz, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / l)) : 0; return [cx + dx * t - x, cz + dz * t - z]; };
      for (let k = 0, j = b.n - 1; k < b.n && m > 0; j = k++) { const cx = p[j * 2], cz = p[j * 2 + 1], ex = p[k * 2], ez = p[k * 2 + 1], X = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); if (X(ax, az, bx, bz, cx, cz) * X(ax, az, bx, bz, ex, ez) < 0 && X(cx, cz, ex, ez, ax, az) * X(cx, cz, ex, ez, bx, bz) < 0) return [0, 0, 0];
        tell(...foot(ax, az, cx, cz, ex, ez)); tell(...foot(bx, bz, cx, cz, ex, ez)); const u = foot(ex, ez, ax, az, bx, bz); tell(-u[0], -u[1]); } return [m, ux, uz]; }
    // an outline drawn in by d from the side that (nx, nz) points away from: its far side stays where it is, all between moves in proportion, and what the scan has on its roof with it (its parts' rings; a wing's pieces and its planes)
    function drawIn(b, nx, nz, d) { let lo = Infinity, hi = -Infinity; for (let k = 0; k < b.n; k++) { const s = b.p[k * 2] * nx + b.p[k * 2 + 1] * nz; lo = Math.min(lo, s); hi = Math.max(hi, s); } if (!(d < (hi - lo) / 3)) return false; const f = d / (hi - lo), g = f / (1 - f), to = P => { for (let k = 0; k < P.length; k += 2) { const s = (hi - P[k] * nx - P[k + 1] * nz) * f; P[k] += nx * s; P[k + 1] += nz * s; } };
      to(b.p); if (b.lay) { to(b.lay); b.led = false; } if (b.scan) { for (const m of b.scan.m) to(m[2]); for (const w of b.scan.w || []) { w.P.forEach(to); for (const q of w.L) { const a = (q[0] * nx + q[1] * nz) * g; q[0] += nx * a; q[1] += nz * a; q[2] -= a * hi; } } }
      b.cx = b.cz = 0; b.x0 = b.z0 = Infinity; b.x1 = b.z1 = -Infinity; for (let k = 0; k < b.n; k++) { const x = b.p[k * 2], z = b.p[k * 2 + 1]; b.cx += x / b.n; b.cz += z / b.n; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); } b.area *= 1 - f; return true; }
    // the share of an outline's plan in the roads' band (points about a tenth of its width apart; asked only of an outline a road touches)
    function onRoad(b) { const st = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 10; let n = 0, on = 0; for (let x = b.x0 + st / 2; x < b.x1; x += st) for (let z = b.z0 + st / 2; z < b.z1; z += st) if (inRing(b.p, b.n, x, z)) { n++; if (roadAt(x, z, 0)) on++; } return n ? on / n : 1; }
    // the number of the building an outline is a piece of: a tower's pieces (one holds the other's middle, or they touch and one of them starts above the ground or both are tall
    // and of one height) take the least of theirs, and the latest of their ages, so all of it is one glass; a piece on its own keeps its own.
    // An area's first outlines ask only one another (late: those after them), so what they are does not hang on the lower ones round them; a lower one that is a piece of theirs is as they are
    const GON = GTY && (env.look === 'a' || env.look === 'b');
    // (all by the outlines as they are recorded, was: two buildings whose gap is closed up, js/map3d/close.js tidy, are two still)
    const was = b => b.lay || b.p, holds = (b, x, z) => inRing(was(b), was(b).length / 2, x, z);
    const touch = (a, c) => { for (const [p, q] of [[a, c], [c, a]]) for (let k = 0, P = was(p), Q = was(q), n = Q.length / 2; k < P.length / 2; k++) { const x = P[k * 2], z = P[k * 2 + 1]; if (x < q.x0 - RT || x > q.x1 + RT || z < q.z0 - RT || z > q.z1 + RT) continue; if (inRing(Q, n, x, z)) return true;
      for (let i = 0, j = n - 1; i < n; j = i++) { const ax = Q[j * 2], az = Q[j * 2 + 1], dx = Q[i * 2] - ax, dz = Q[i * 2 + 1] - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(ax + dx * t - x, az + dz * t - z) < RT) return true; } } return false; };
    function kin(b) { if (b.own != null) return b.own; const set = [b], seen = new Set(set); let m = b.tint0;
      for (let k = 0; k < set.length && set.length < 200; k++) { const a = set[k]; for (let i = Math.floor((a.x0 - RT) / CELL); i <= Math.floor((a.x1 + RT) / CELL); i++) for (let j = Math.floor((a.z0 - RT) / CELL); j <= Math.floor((a.z1 + RT) / CELL); j++) for (const o of grid.get(i * 8192 + j) || []) {
        if (seen.has(o) || o.hero != null || (o.late && !b.late) || o.x0 > a.x1 + RT || o.x1 < a.x0 - RT || o.z0 > a.z1 + RT || o.z1 < a.z0 - RT) continue;
        if (holds(a, o.cx, o.cz) || holds(o, a.cx, a.cz) || ((a.base > 0 || o.base > 0 || (a.h0 >= 25 && Math.abs(a.h0 - o.h0) < 1)) && touch(a, o))) { seen.add(o); set.push(o); if (o.tint0 < m) m = o.tint0; } } }
      if (b.late) { let f = null; for (const o of set) if (!o.late) { kin(o); if (!f || o.own < f.own) f = o; } if (f) { for (const o of set) if (o.late) { o.own = f.own; o.age = f.age; o.low0 = f.low0; o.top1 = f.top1; } return f.own; } }
      let e = 0; if (EON) for (const o of set) if (o.rec) e = Math.max(e, A64.indexOf(o.rec[0]) >> 3); let l0 = 0, t1 = 0; let wl = 0, wa = 0; for (const o of set) { l0 = Math.max(l0, o.h0 || 0); t1 = Math.max(t1, o.h); if (o.wall && o.area > wa) { wa = o.area; wl = o.wall; } } for (const o of set) { if (!o.wall) o.wall = wl; o.own = m; o.age = e; o.low0 = l0; o.top1 = t1; } return m; }
    const has = (ix, iz) => chunks.has(ix * 65536 + iz);
    // one chunk's buildings (the ones under TALL) as one shape, the tallest first (a lighter picture draws the first part of it):
    // null when it has none. tall(g): the same for a group of the tall buildings (tallCount of them). Their near form (with what only shows close in):
    // tall(g, true), and a chunk a quarter of its square at a time, chunk(ix, iz, 0 to 3), as the whole of a dense one takes four times as long to make as from afar
    // The same shapes made in steps (making, tallMaking: what shaping gives back, to be asked for its next step until it is done; its value then is the shape, or null): a step is one
    // outline placed (it yields 1), one dated (2), one building's walls and roof (3), or a slice of the packing (4 the vertices, 5 the positions, 6 the index: STEPS, for the readout). js/map3d.js makes them so, a few milliseconds a turn (rbStep), and begins one again
    // whenever what the buildings stand on or keep clear of has changed since it was begun; chunk and tall are all the steps at once, as before
    const making = (ix, iz, q) => { ready(ix, iz, Infinity); let l = chunks.get(ix * 65536 + iz); if (q != null && l) { l = l.filter(b => quarter(b, ix, iz) === q); if (!l.length) l = null; } return shaping(l, ix, iz, q != null && DT); };
    const tallMaking = (g, near) => { tallReady(g, Infinity); const l = groups[g], on = l && l.length; return shaping(on ? l : null, on ? Math.floor(l[0].cx / CS) : 0, on ? Math.floor(l[0].cz / CS) : 0, near && DT); };
    const chunk = (ix, iz, q) => drain(making(ix, iz, q)), tall = (g, near) => drain(tallMaking(g, near));
    function* shaping(list, ix, iz, near) {
      if (!list) return null;
      const CL = closeUp(env.look), keep = []; for (const b of list) { if (b.gone) continue; if (b.place === undefined) { settle(b); yield 1; } if (b.place >= 0) keep.push(b); } if (!keep.length) return null;
      keep.sort((a, b) => b.h - a.h); if (EON || GON) for (const b of keep) if (b.era < 0) { if (EON) dated(b, kin); else b.era = 0;
        if (!b.era && b.hero == null && b.h0 != null && b.h !== b.h0) { const k = wallOf(b, b.h0); if (k !== wallOf(b, b.h)) b.kind = k; }   // (no record: the kind of wall its number gave it at the outline's old height, whatever height the scan gives it)
        if (GON && b.hero == null && glassy(b)) { b.kind = 4 + glassOf(b, kin(b)); b.tone = 0; } if (CL && b.town && b.hero == null && !b.wharf && !faced(b)) { const o = kin(b); CL.give(b, (window.GEO.hoods[b.place] || {}).name, o, GTY); } b.code = 4 * b.tone + 32 * b.rows + 2048 * b.kind; yield 2; }   // (sent beside a vertex's kind of face: its tone, rows of windows and kind of wall, 0: as its number says; 5 and up: a glass face of that kind of glass, js/map3d/paint.js GTY)
      for (const b of keep) b.rcode = RON ? 32 * (b.hero == null && b.roofC > 0 && b.roofC <= ROOFC.length ? b.roofC : bowled(b) ? ROOFC.length : 0) + 2048 * b.kind : b.code;   // (a roof has no rows of windows: its tone is sent in their place. A named building keeps its own roof)
      let [pos, nor, aB, aW, aC] = LISTS_OLD ? [[], [], [], [], []] : sheetsOut(), room = LISTS_OLD ? Infinity : aC.length; const idx = [], tri = [], cuts = [], dns = []; let nv = 0, y0 = Infinity, y1 = -Infinity, cm = 0;   // (cm: the middle of the building being made, mid above)
      let mark = 0;  // (sent with the place, 256 times it: 1 and up, the place after the one before that, which the building rises with too, b.two; 255: it stands only beside a model at its true size, b.mate)
      let ON = -1;   // (ON: a pier front's own place, the ground it stands on, which it rises with; -1: the building's, wharf)
      const vert = LISTS_OLD ? (x, y, z, nx, ny, nz, g, b, u, v, wall, bh) => { pos.push(x, y, z); nor.push(nx, ny, nz); aB.push(g, ON >= 0 ? ON : b.place + mark, CL && b.wh ? -(b.tint + b.wh) : b.tint, 0); aW.push(u, v / SV, wall === 0 ? b.rcode : b.code && wall < 3 ? wall + b.code : wall, bh / SV); aC.push(cm); if (y < y0) y0 = y; if (y > y1) y1 = y; return nv++; }
        : (x, y, z, nx, ny, nz, g, b, u, v, wall, bh) => { if (nv === room) { [pos, nor, aB, aW, aC] = sheetsMore([pos, nor, aB, aW, aC]); room = aC.length; } const i = nv * 3, q = nv * 4; pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; nor[i] = nx; nor[i + 1] = ny; nor[i + 2] = nz; aB[q] = g; aB[q + 1] = ON >= 0 ? ON : b.place + mark; aB[q + 2] = CL && b.wh ? -(b.tint + b.wh) : b.tint; aB[q + 3] = 0; aW[q] = u; aW[q + 1] = v / SV; aW[q + 2] = wall === 0 ? b.rcode : b.code && wall < 3 ? wall + b.code : wall; aW[q + 3] = bh / SV; aC[nv] = cm; if (y < y0) y0 = y; if (y > y1) y1 = y; return nv++; };
      // the foot of a building between two blocks (b.edge 2): each corner of its walls brought to just under the ground of the block it is on, and under them a bare foundation, down to the floor of the groove and as far again as it
      // rises with a block (under ground that rises with it or holds it, only that far). Its own faces, not the walls drawn longer: no windows, shop light or street light below the ground. None along a side that stands on its own block, where only that one lifts it
      const skirt = (b, bot, gc, soil, v0, vert, g, hh) => { const p = b.p, n = b.n, up = Math.max(env.lift(b.place), b.two >= 0 ? env.lift(b.two) : 0), c = 6 + 0.5, on = (x, z) => env.inTop(x, z), v1 = nv, low = y0;
        for (let v = v0; v < v1; v++) if (pos[v * 3 + 1] === bot) { const y = soil(pos[v * 3], pos[v * 3 + 2]) - 0.02; pos[v * 3 + 1] = y; aW[v * 4 + 1] = (y - gc) / SV; }
        for (let k = 0; k < n; k++) { const j = (k + 1) % n, ax = p[k * 2], az = p[k * 2 + 1], cx = p[j * 2], cz = p[j * 2 + 1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue; const T = [on(ax, az), on(ax + dx / 2, az + dz / 2), on(cx, cz)], firm = T.every(t => t >= 0 && t < env.pierPlace); if (firm && !(b.two >= 0) && T.every(t => t === b.place)) continue;
          const ya = soil(ax, az) - 0.02, yc = soil(cx, cz) - 0.02, y = firm ? Math.min(ya, yc) - up - 0.03 : land.FLOOR - up - 0.02, q = [[ax, y, az], [cx, y, cz], [cx, yc, cz], [ax, ya, az]].map(q => vert(q[0], q[1], q[2], dz / l, 0, -dx / l, g, b, c, q[1] - gc, 3, hh)); idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); } y0 = low; };   // (y0, y1: how tall the piece's buildings stand, which js/map3d.js leaves room for round it as they grow. Nothing grows downwards: with the foundations in it, pieces wholly off the screen were drawn)
      // how far the ground lies under a wall, by its corners, in steps of DN: from the building's own ground, that at its middle (gc), down to the ground as it is drawn at the corner (no lower than its foot goes: lo). Said for all the corners of its walls (sloped), so it runs evenly along each.
      // falls: that of the building being made, null where none lies far enough under it. sunk: how far down the street floor of a wall stands at the middle of a bay, from its two ends' and the bay's share of the way: as the shader has it (m3dSh, below), for what is built on that floor
      let falls = null; const fallsOf = (gc, lo, own) => { const seen = new Map(); return (x, z) => { const k = x + ',' + z; let d = seen.get(k); if (d === undefined) { const q = env.drawn(x, z), y = q == null || q < lo ? own(x, z) : q; seen.set(k, d = Math.min(127, Math.max(0, Math.round((gc - Math.max(y, lo)) / (K * V * DN))))); } return d; }; };
      const sloped = v0 => { for (let v = v0; v < nv; v++) if (aW[v * 4 + 2] % 4 === 1 && Math.abs(nor[v * 3 + 1]) < 0.1) { const d = falls(pos[v * 3], pos[v * 3 + 2]); if (d) dns[v] = d; } };
      const sunk = (b, hh, d0, d1, t) => { const h = hh / SV, hb = CL ? CL.hb(b, h) : h > 0.9 ? 0.13 : h > 0.3 ? 0.105 : 0.088, l = Math.max(0.05, Math.min(0.08, (h - 0.024 - hb) / (b.rows || Math.max(1, Math.floor((h - 0.024 - hb) / (CL ? CL.fl(b) : 0.058) + 0.5))))); return l * Math.floor((d0 + (d1 - d0) * t) * DN * K * V / SV / l + 0.4) * SV; };
      const one = (b, bi) => { if (b.lay && !b.led) { CLO.follow(b, K); b.led = true; }   // (what the scan has on its roof brought to its new edge)
        const p = b.p, n = b.n, i = b.place, gc = env.hAt(i, b.cx, b.cz), soil = (x, z) => { const t = env.inTop(x, z); return env.hAt(t >= 0 && t < env.pierPlace ? t : i, x, z); }; let g = gc; mark = b.mate ? 65280 : b.edge === 2 && b.two >= 0 ? 256 * (b.two + 1) : 0; cm = mid(b.cx, b.cz); for (let k = 0; k < n; k++) { const q = b.edge === 2 ? soil(p[k * 2], p[k * 2 + 1]) : env.hAt(i, p[k * 2], p[k * 2 + 1]); if (q < g) g = q; } const g0 = g, yl = y0; falls = null; if (env.drawn && b.edge !== 2) { const lo = g - 5 * K; for (let k = 0; k < n; k++) { const j = (k + 1) % n; for (const t of [0, 0.5]) { const q = env.drawn(p[k * 2] + (p[j * 2] - p[k * 2]) * t, p[k * 2 + 1] + (p[j * 2 + 1] - p[k * 2 + 1]) * t); if (q != null && q < g && q > lo) g = q; } } }   /* (its foot down to the ground as it is drawn, js/map3d.js drawn, by the corners and the middles of its walls; not to what lies more than 5 m under its own ground, the water by a quay or the foot of a cliff it stands over; and one between two blocks has a foot of its own, skirt) */ const dn = g0 - g; if (b.edge === 1) g -= EDGE;
        if (FIX3 && env.drawn && !b.wharf && !(b.base > 0 && b.base < b.h) && gc - g0 + dn > 1.5 * K * V && env.drawn(b.cx, b.cz) != null) falls = fallsOf(gc, g0 - dn, soil);
        // on a slope it stands on the lowest ground under its outline and is as tall above the ground at its middle as on the flat; a part that starts above the ground (base) hangs from there
        let hh, top, bot; const u0 = b.tint * 9, stand = () => { hh = b.h * K * V; top = gc + (b.body || b.h) * K * V; bot = b.base > 0 && b.base < b.h ? gc + b.base * K * V : g - 0.02; }; stand(); const nv0 = nv;
        const ring = (q, s, y, lift, hh) => { // walls up from a ring (q scaled by s about the middle) from y to y + lift, and a flat lid on them
          let acc = u0; const at = k => [b.cx + (q[k * 2] - b.cx) * s, b.cz + (q[k * 2 + 1] - b.cz) * s];
          for (let k = 0; k < n; k++) { const a = at(k), c = at((k + 1) % n), dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const nx = dz / l, nz = -dx / l;
            const v0 = vert(a[0], y, a[1], nx, 0, nz, g, b, acc, y - gc, 1, hh), v1 = vert(c[0], y, c[1], nx, 0, nz, g, b, acc + l, y - gc, 1, hh), v2 = vert(c[0], y + lift, c[1], nx, 0, nz, g, b, acc + l, y + lift - gc, 1, hh), v3 = vert(a[0], y + lift, a[1], nx, 0, nz, g, b, acc, y + lift - gc, 1, hh);
            idx.push(v0, v2, v1, v0, v3, v2); acc += l; }
          const base = nv; for (let k = 0; k < n; k++) { const a = at(k); vert(a[0], y + lift, a[1], 0, 1, 0, g, b, 0, y + lift - gc, 0, hh); }
          return base;
        };
        const lid = base => { tri.length = 0; ears(p, n, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); };
        const span = Math.sqrt(b.area);
        const plain = () => { const hh = (b.plain || b.h) * K * V, top = gc + hh;   // (one height, its roof flat or as the data has it)
        const base = ring(p, 1, bot, top - bot, hh); let convex = n <= 12; for (let k = 0; k < n && convex; k++) { const a = k, c = (k + 1) % n, d = (k + 2) % n; if ((p[c * 2] - p[a * 2]) * (p[d * 2 + 1] - p[c * 2 + 1]) - (p[c * 2 + 1] - p[a * 2 + 1]) * (p[d * 2] - p[c * 2]) < -1e-9) convex = false; }
        if (b.roof === 1 || b.roof === 2 || b.roof === 3 || b.roof === 4 || b.roof === 6 || b.roof === 7) {
          // a roof that rises to the middle: one tier for a pyramid, a gable or a hip (low), two for a dome
          const round = b.roof === 2 || b.roof === 6 || b.roof === 7, rh = Math.min(round ? 0.5 * span : 0.28 * span, 0.7), tiers = round ? [[0.66, 0.68], [0, 1]] : [[0, 1]]; let ps = 1, py = 0;
          for (const [s, f] of tiers) { for (let k = 0; k < n; k++) { const c = (k + 1) % n, A = [b.cx + (p[k * 2] - b.cx) * ps, top + rh * py, b.cz + (p[k * 2 + 1] - b.cz) * ps], B = [b.cx + (p[c * 2] - b.cx) * ps, top + rh * py, b.cz + (p[c * 2 + 1] - b.cz) * ps], C = [b.cx + (p[c * 2] - b.cx) * s, top + rh * f, b.cz + (p[c * 2 + 1] - b.cz) * s], D = [b.cx + (p[k * 2] - b.cx) * s, top + rh * f, b.cz + (p[k * 2 + 1] - b.cz) * s];
              let nx = (C[1] - A[1]) * (B[2] - A[2]) - (C[2] - A[2]) * (B[1] - A[1]), ny = (C[2] - A[2]) * (B[0] - A[0]) - (C[0] - A[0]) * (B[2] - A[2]), nz = (C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0]); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
              const a0 = vert(A[0], A[1], A[2], nx, ny, nz, g, b, 0, A[1] - gc, 0, hh), b0 = vert(B[0], B[1], B[2], nx, ny, nz, g, b, 0, B[1] - gc, 0, hh), c0 = vert(C[0], C[1], C[2], nx, ny, nz, g, b, 0, C[1] - gc, 0, hh); idx.push(a0, c0, b0);
              if (s > 0) { const d0 = vert(D[0], D[1], D[2], nx, ny, nz, g, b, 0, D[1] - gc, 0, hh); idx.push(a0, d0, c0); } }
            ps = s; py = f; }
        } else {
          lid(base);
          // a tower with a plain flat top gets what stands on such roofs: a set-back storey, and on the tallest a plant room on that
          if (convex && (b.plain || b.h) >= 40 && span > 0.12) { const c1 = ring(p, 0.72, top, Math.min(0.09 * SV, hh * 0.05) + 0.02 * SV * b.tint, hh); lid(c1); if ((b.plain || b.h) >= 110) lid(ring(p, 0.4, top + Math.min(0.09 * SV, hh * 0.05) + 0.02 * SV * b.tint, (0.07 + 0.05 * b.tint) * SV, hh)); }
        }
        };
        // a building on one of San Francisco's piers (settle): its street end, a band of it, a bulkhead: a cream front of arched windows with the pier's own arch and number standing out from it; the
        // rest of it a long low shed, or a few (oblongs): boarded walls with a big door to a bay, a gable along its length, along the ridge a clerestory or a row of vents. The patterns are the paints' own (js/map3d/paint.js PIERS)
        const wharf = () => { const Q0 = M3D.paint.PIER0, gy = (x, z) => { const q = env.pier(x, z); if (q) return q.y; const t = env.inTop(x, z); return t >= 0 ? env.hAt(t, x, z) : null; }, W = b.wharf, P0 = []; for (let k = 0; k < n; k++) P0.push(p[k * 2], p[k * 2 + 1]);
          let lo = Infinity; for (let k = 0; k < n; k++) { const y = gy(p[k * 2], p[k * 2 + 1]); if (y != null && y < lo) lo = y; } { const y = gy(b.cx, b.cz); if (y != null && y < lo) lo = y; } if (!isFinite(lo)) lo = gc; lo -= 0.02;
          // a face of corners [x, y, z, across, height or place along], looking along (hx, hy, hz)
          const F = (q, hx, hy, hz, c, hh2) => { const A = q[0], B = q[1], C = q[2]; let nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; const s = nx * hx + ny * hy + nz * hz < 0 ? -1 / l : 1 / l;
            const v = q.map(P => vert(P[0], P[1], P[2], nx * s, ny * s, nz * s, lo, b, (Q0 + c) * 2 + P[3], P[4] * SV, 3, hh2 * SV)); for (let k = 2; k < q.length; k++) if (s > 0) idx.push(v[0], v[k - 1], v[k]); else idx.push(v[0], v[k], v[k - 1]); };
          // a wall in whole cells about cw wide, from yf up to ya and yb at its ends; heights read over y0
          const wallC = (ax, az, bx, bz, yf, ya, yb, g0, cw, c, h2, rnd) => { let y0 = g0; const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4) return; const m = l < cw * 0.6 ? 1 : Math.max(1, Math.round(l / cw)), c2 = l < cw * 0.6 ? (c > 12 || c === 4 || c === 9 ? 13 : 6) : c; for (let k = 0; k < m; k++) { const s = k / m, t = (k + 1) / m; if (typeof g0 === 'function') y0 = g0(ax + dx * (s + t) / 2, az + dz * (s + t) / 2); const y1 = ya + (yb - ya) * s, y2 = ya + (yb - ya) * t, x1 = ax + dx * s, z1 = az + dz * s, x2 = ax + dx * t, z2 = az + dz * t;
            F([[x1, yf, z1, 0, yf - y0], [x2, yf, z2, 1, yf - y0], [x2, y2, z2, 1, y2 - y0], [x1, y1, z1, 0, y1 - y0]], dz, 0, -dx, c2, rnd ? 0.1 + 0.1 * (((k * 0.618 + ax * 7.3 + b.tint * 13) % 1 + 1) % 1) : h2); } };
          const wind = P => areaOf(P) < 0 ? (() => { const o = []; for (let k = P.length - 2; k >= 0; k -= 2) o.push(P[k], P[k + 1]); return o; })() : P;
          const small = b.area < 0.03, E = (small ? 0.062 : 0.088 + 0.0025 * (Math.max(8, Math.min(14, b.h)) - 8)), rk = b.roofC === 8 ? 3 : b.roofC >= 10 && b.roofC <= 12 ? 2 : b.tint < (b.roofC ? 0.8 : 0.5) ? 1 : 2;
          // a roof of two slopes over a plan, along it (B: boxed), rise high at the ridge, its height across it yOf(s), in the paint c
          const gable = (P, B, rise, yOf, c) => { const { ux, uz } = B, sc = (B.s0 + B.s1) / 2, hw = (B.s1 - B.s0) / 2, HV = halves(P, -uz * sc, ux * sc, -uz, ux); for (const sd of HV) for (let q of sd) { q = wind(q); const m = q.length / 2, t = []; ears(q, m, t); const base = nv, up = sd === HV[0] ? 1 : -1, l = Math.hypot(rise, hw), nx = -uz * up * rise / l, nz = ux * up * rise / l;
            for (let k = 0; k < m; k++) { const x = q[k * 2], z = q[k * 2 + 1], s = z * ux - x * uz; vert(x, yOf(s), z, nx, hw / l, nz, lo, b, (Q0 + c) * 2 + Math.max(0.001, 1 - Math.min(1, Math.abs(s - sc) / hw)), (x * ux + z * uz) * SV, 3, 0.1 * SV); } for (let k = 0; k < t.length; k += 3) idx.push(base + t[k], base + t[k + 2], base + t[k + 1]); } };
          const shed = P => { P = wind(P); const B = boxed(P), { ux, uz } = B, sc = (B.s0 + B.s1) / 2, hw = (B.s1 - B.s0) / 2, L = B.u1 - B.u0; if (hw < 0.004) return; let yd = Infinity, yt = -Infinity; const N = P.length / 2; for (let k = 0; k < N; k++) { const y = gy(P[k * 2], P[k * 2 + 1]); if (y != null) { if (y < yd) yd = y; if (y > yt) yt = y; } } { const y = gy(ux * (B.u0 + B.u1) / 2 - uz * sc, uz * (B.u0 + B.u1) / 2 + ux * sc); if (y != null && y < yd) yd = y; } if (!isFinite(yd)) yd = lo + 0.02; let up = 0, m2 = 0; for (let u = B.u0 + hw / 2; u < B.u1; u += hw / 2) for (const s of [-0.6, 0, 0.6]) { const x = ux * u - uz * (sc + s * hw), z = uz * u + ux * (sc + s * hw), y = inRing(P, N, x, z) ? gy(x, z) : null; if (y != null) { m2++; if (y > yd + 0.035) up++; if (y > yt) yt = y; } } yd = Math.max(yd, Math.min(yt - 0.04, yd + (up > m2 * 0.4 ? 0.12 : 0.035)));   // (where the deck climbs to the street under it: clear of that)

            const rise = Math.min(0.055, hw * 0.34), ye = yd + E, sOf = (x, z) => z * ux - x * uz, uOf = (x, z) => x * ux + z * uz, yOf = s => ye + rise * (1 - Math.min(1, Math.abs(s - sc) / hw)), at0 = (x, z) => { const y = gy(x, z); return y == null ? yd : Math.max(yd - 0.13, Math.min(yd, y)); };   // (its doors stand on the deck, wherever that is under this bay)

            for (let k = 0; k < N; k++) { const c = (k + 1) % N, ax = P[k * 2], az = P[k * 2 + 1], bx = P[c * 2], bz = P[c * 2 + 1], sa = sOf(ax, az) - sc, sb = sOf(bx, bz) - sc, dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4) continue; const along = Math.abs((dx * ux + dz * uz) / l) > 0.9;
              if (sa * sb < 0 && !along) { const t = sa / (sa - sb), mx = ax + dx * t, mz = az + dz * t; wallC(ax, az, mx, mz, lo, yOf(sa + sc), yOf(sc), at0, 0.12, 0, E); wallC(mx, mz, bx, bz, lo, yOf(sc), yOf(sb + sc), at0, 0.12, 0, E); } else wallC(ax, az, bx, bz, lo, yOf(sa + sc), yOf(sb + sc), at0, 0.12, 0, E);
              if (along && l > 0.08) { const nx = dz / l, nz = -dx / l, o = 0.011, ya = yOf(sa + sc), yb = yOf(sb + sc), dr = rise * o / hw; F([[ax, ya + 0.0006, az, 0.06, uOf(ax, az)], [bx, yb + 0.0006, bz, 0.06, uOf(bx, bz)], [bx + nx * o, yb - dr, bz + nz * o, 0, uOf(bx, bz)], [ax + nx * o, ya - dr, az + nz * o, 0, uOf(ax, az)]], 0, 1, 0, rk, 0.1);   // (the eaves, and their pale edge)
                F([[ax + nx * o, ya - dr, az + nz * o, 0.5, 0], [bx + nx * o, yb - dr, bz + nz * o, 0.5, 0], [bx + nx * o, yb - dr - 0.0075, bz + nz * o, 0.5, 0], [ax + nx * o, ya - dr - 0.0075, az + nz * o, 0.5, 0]], nx, 0, nz, 6, 0.1); } }
            gable(P, B, rise, yOf, rk);
            if (B.full < 0.72 || L < 0.3 || L < hw * 2.6) return; const at = (u, s, y) => [ux * u - uz * (sc + s), y, uz * u + ux * (sc + s)], g0 = B.u0 + hw * 0.7 + 0.03, g1 = B.u1 - hw * 0.35 - 0.03;
            if (b.tint % 0.1 < 0.066 || rk === 3) { const w = Math.min(0.05, hw * 0.3), h = 0.021, y0 = yOf(sc + w) - 0.004, y1 = yOf(sc) + h - 0.006, y2 = y1 + 0.007; for (const f of [-1, 1]) { const m = Math.max(1, Math.round((g1 - g0) / 0.2)); for (let k = 0; k < m; k++) { const a = g0 + (g1 - g0) * k / m, c = g0 + (g1 - g0) * (k + 1) / m, q = [[a, 0, 0], [c, 1, 0], [c, 1, 1], [a, 0, 1]].map(([u, ac, up]) => [...at(u, f * w, up ? y1 : y0), ac, up ? y1 - y0 : 0]); F(q, -uz * f, 0, ux * f, 8, 0.1); }
                F([[...at(g0, f * (w + 0.005), y1 - 0.001), 0, 0], [...at(g1, f * (w + 0.005), y1 - 0.001), 0, 0], [...at(g1, 0, y2), 0.9, 0], [...at(g0, 0, y2), 0.9, 0]], -uz * f * 0.2, 1, ux * f * 0.2, rk === 3 ? 1 : rk, 0.1); }
              for (const [u, d] of [[g0, -1], [g1, 1]]) F([[...at(u, -w, y0), 0.5, 0], [...at(u, w, y0), 0.5, 0], [...at(u, w, y1), 0.5, 0], [...at(u, 0, y2), 0.5, 0], [...at(u, -w, y1), 0.5, 0]], ux * d, 0, uz * d, 6, 0.1); }
            else for (let u = g0; u < g1; u += 0.115) { const y = yOf(sc), w = 0.010, h = 0.017, top2 = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (let e = 0; e < 4; e++) { const A = top2[e], C = top2[(e + 1) % 4], ex = (A[0] + C[0]) / 2, es = (A[1] + C[1]) / 2; F([[...at(u + A[0], A[1], y - 0.006), 0.5, 0], [...at(u + C[0], C[1], y - 0.006), 0.5, 0], [...at(u + C[0], C[1], y + h), 0.5, 0], [...at(u + A[0], A[1], y + h), 0.5, 0]], ux * ex - uz * es, 0, uz * ex + ux * es, 6, 0.1); } F(top2.map(c => [...at(u + c[0], c[1], y + h), 0.5, 0]), 0, 1, 0, 1, 0.1); } };
          // the street's side of it: the side its number is on, else its longest side with the city's ground before it
          const land = (x, z) => !env.pier(x, z) && env.inTop(x, z) >= 0; let S = null, sl = 0.07;
          for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = p[k * 2], az = p[k * 2 + 1], dx = p[c * 2] - ax, dz = p[c * 2 + 1] - az, l = Math.hypot(dx, dz); if (l < 0.07) continue; const nx = dz / l, nz = -dx / l, mx = ax + dx / 2, mz = az + dz / 2, e = { ax, az, l, ux: dx / l, uz: dz / l, nx, nz }; if (![0.06, 0.12, 0.18].some(o => land(mx + nx * o, mz + nz * o))) continue;
            const on = W.nos.some(q => { const t = (q[1] - ax) * e.ux + (q[2] - az) * e.uz, o = (q[1] - ax) * nx + (q[2] - az) * nz; return t > 0 && t < l && Math.abs(o) < 0.09; }); if (l + (on ? 10 : 0) > sl) { sl = l + (on ? 10 : 0); S = e; } }
          // (a front only where the numbered ones are: the piers south of Mission Creek, 48 to 54, and Fisherman's Wharf's show the street their sheds' own ends)
          if (!S || small || !(W.nos.length || (W.low && PIERS.some(q => Math.hypot(q[1] - b.cx, q[2] - b.cz) < 1.2)))) { for (const q of oblongs(P0, 0)) shed(q); return; }
          // the front's kind, by its pier's number, or the nearest one's: 0 an arcade (Piers 1 to 5), 1 plain openings (9 to 35), both cream with a great arch between two corner blocks under a low
          // pediment; 2 a Mission one (24 to 38), plaster under red tiles, its great arch in a gable. (As the Historic American Buildings Survey's photographs of Piers 1 to 35 and 38 show them)
          const no0 = +(W.nos[0] || PIERS.reduce((a, q) => Math.hypot(q[1] - b.cx, q[2] - b.cz) < Math.hypot(a[1] - b.cx, a[2] - b.cz) ? q : a))[0], kd = no0 < 7 ? 0 : no0 > 23 && no0 < 29 || no0 === 38 ? 2 : 1, wc = kd === 0 ? 4 : kd === 1 ? 9 : 10;
          // as deep as the street's ground goes under it, to the seawall: that part stands on the ground and rises with its place; what is beyond stands on the deck (a shallow building: in the same dress)
          let deep = 0; for (let k = 0; k < n; k++) deep = Math.max(deep, -((p[k * 2] - S.ax) * S.nx + (p[k * 2 + 1] - S.az) * S.nz));
          let D = 0.2; for (let k = 0; k < 9; k++) { const t = S.l * (k + 0.5) / 9; let d = 0.02; while (d < D && land(S.ax + S.ux * t - S.nx * d, S.az + S.uz * t - S.nz * d)) d += 0.01; D = Math.max(0.045, Math.min(D, d)); }
          const HV = D > deep - 0.02 ? [[P0], []] : halves(P0, S.ax - S.nx * D, S.az - S.nz * D, S.nx, S.nz), mx = S.ax + S.ux * S.l / 2, mz = S.az + S.uz * S.l / 2; let ys = null, pl = -1; for (const o of [0.05, 0.1, 0.16, -0.03]) if (ys == null) { ys = gy(mx + S.nx * o, mz + S.nz * o); if (ys != null) pl = env.inTop(mx + S.nx * o, mz + S.nz * o); } if (ys == null) ys = lo + 0.02; const yF = ys + (kd === 2 ? 0.092 : 0.098);
          const block = q => { q = wind(q); const N = q.length / 2, yb = ON >= 0 ? ys - 0.03 : lo; for (let k = 0; k < N; k++) { const c = (k + 1) % N, ax = q[k * 2], az = q[k * 2 + 1], bx = q[c * 2], bz = q[c * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 1e-4) continue; const nx = (bz - az) / l, nz = -(bx - ax) / l, o = kd === 2 ? 0.012 : 0.007, y1 = kd === 2 ? yF - 0.004 : yF; wallC(ax, az, bx, bz, yb, yF, yF, ys, 0.075, wc, 0.1, true);
              F([[ax, yF, az, 0.5, 0], [bx, yF, bz, 0.5, 0], [bx + nx * o, y1, bz + nz * o, 0.5, 0], [ax + nx * o, y1, az + nz * o, 0.5, 0]], nx * 0.2, 1, nz * 0.2, kd === 2 ? 12 : 6, 0.1); F([[ax + nx * o, y1, az + nz * o, 0.5, 0], [bx + nx * o, y1, bz + nz * o, 0.5, 0], [bx + nx * o, y1 - (kd === 2 ? 0.005 : 0.011), bz + nz * o, 0.5, 0], [ax + nx * o, y1 - (kd === 2 ? 0.005 : 0.011), az + nz * o, 0.5, 0]], nx, 0, nz, kd === 2 ? 12 : 6, 0.1); }
            if (kd === 2) { const B = boxed(q), sc = (B.s0 + B.s1) / 2, hw = (B.s1 - B.s0) / 2, rise = Math.min(0.03, hw * 0.4), yOf = s => yF + rise * (1 - Math.min(1, Math.abs(s - sc) / hw)); gable(q, B, rise, yOf, 12); for (let k = 0; k < N; k++) { const c = (k + 1) % N, ax = q[k * 2], az = q[k * 2 + 1], bx = q[c * 2], bz = q[c * 2 + 1], sa = az * B.ux - ax * B.uz, sb = bz * B.ux - bx * B.uz, l = Math.hypot(bx - ax, bz - az); if (l < 1e-4) continue; const G = (x1, z1, s1, x2, z2, s2) => F([[x1, yF, z1, 0.5, 0], [x2, yF, z2, 0.5, 0], [x2, yOf(s2), z2, 0.5, 0], [x1, yOf(s1), z1, 0.5, 0]], bz - az, 0, ax - bx, 6, 0.1);   // (its gables' plaster)
                if ((sa - sc) * (sb - sc) < 0) { const t = (sa - sc) / (sa - sb), x = ax + (bx - ax) * t, z = az + (bz - az) * t; G(ax, az, sa, x, z, sc); G(x, z, sc, bx, bz, sb); } else if (Math.max(yOf(sa), yOf(sb)) > yF + 1e-4) G(ax, az, sa, bx, bz, sb); } return; }
            const t = []; ears(q, N, t); const base = nv; for (let k = 0; k < N; k++) vert(q[k * 2], yF, q[k * 2 + 1], 0, 1, 0, lo, b, (Q0 + (rk === 3 ? 1 : rk)) * 2 + 0.7, ((q[k * 2] - S.ax) * S.ux + (q[k * 2 + 1] - S.az) * S.uz) * SV, 3, 0.1 * SV); for (let k = 0; k < t.length; k += 3) idx.push(base + t[k], base + t[k + 2], base + t[k + 1]); };
          for (const q of HV[1]) { if (deep < 0.42) block(q); else for (const r of oblongs(q, 0)) shed(r); }
          ON = pl; try { for (const q of HV[0]) block(q);
            // the pier's own arch: a pavilion standing out from the front, its number over the arch, a flagpole on its top
            for (const [no, X, Z] of W.nos) { const w = Math.min(0.1, S.l * 0.42), t = Math.max(w + 0.008, Math.min(S.l - w - 0.008, (X - S.ax) * S.ux + (Z - S.az) * S.uz)), o = 0.014, bk = -Math.min(0.055, D - 0.004), yP = ys + 0.127, y0 = ys - 0.03, at = (e, f, y) => [S.ax + S.ux * (t + e) + S.nx * f, y, S.az + S.uz * (t + e) + S.nz * f], ND = [[S.nx, 0, S.nz], [-S.nx, 0, -S.nz], [S.ux, 0, S.uz], [-S.ux, 0, -S.uz], [0, 1, 0]];
              const q = (A, B, C, D2, h, c) => F([[...A, 0, A[1] - ys], [...B, 1, B[1] - ys], [...C, 1, C[1] - ys], [...D2, 0, D2[1] - ys]], ...h, c, 0.1), box = (e0, e1, f0, f1, ya, yb, c, top) => { q(at(e0, f1, ya), at(e1, f1, ya), at(e1, f1, yb), at(e0, f1, yb), ND[0], c); q(at(e0, f0, ya), at(e1, f0, ya), at(e1, f0, yb), at(e0, f0, yb), ND[1], c); q(at(e1, f0, ya), at(e1, f1, ya), at(e1, f1, yb), at(e1, f0, yb), ND[2], c); q(at(e0, f0, ya), at(e0, f1, ya), at(e0, f1, yb), at(e0, f0, yb), ND[3], c); q(at(e0, f0, yb), at(e1, f0, yb), at(e1, f1, yb), at(e0, f1, yb), ND[4], top == null ? c : top); };
              const gab = (e, ya, yb, f, h, c) => { for (const d of [-1, 1]) F([[...at(e * d, f, ya), 0, 0], [...at(0, f, ya), 0.5, 0], [...at(0, f, yb), 0.5, 0.05]], ...h, c, 0.1); };   // (a gable's face)
              const slope = (e, e2, ya, yb, f0, f1, c) => { for (const d of [-1, 1]) F([[...at(e * d, f0, ya), 0, 0], [...at(e * d, f1, ya), 0, f1 - f0], [...at(e2 * d, f1, yb), 1, f1 - f0], [...at(e2 * d, f0, yb), 1, 0]], S.ux * d * 0.4, 1, S.uz * d * 0.4, c, 0.1); }; let yT;
              if (kd === 2) { const yE = ys + 0.127, yR = ys + 0.163, w1 = w + 0.010, yo = yE - (yR - yE) * 0.010 / w; yT = yR; box(-w, w, bk, o, y0, yE, 11); for (const [f, h] of [[o, ND[0]], [bk, ND[1]]]) gab(w, yE, yR, f, h, 6);
                slope(w1, 0, yo + 0.003, yR + 0.003, bk - 0.01, o + 0.006, 12); for (const d of [-1, 1]) F([[...at(w1 * d, o + 0.006, yo + 0.003), 0, 0], [...at(0, o + 0.006, yR + 0.003), 0, 0], [...at(0, o + 0.006, yR - 0.003), 0, 0], [...at(w1 * d, o + 0.006, yo - 0.003), 0, 0]], ...ND[0], 2, 0.1); }   // (its tiles, their dark edge)
              else { const wi = w * 0.66, yA = yP + 0.020; yT = yA + 0.006; box(-wi, wi, bk, o, y0, yP - 0.006, 5); for (const [f, h] of [[o, ND[0]], [bk, ND[1]]]) { q(at(-wi, f, yP - 0.006), at(wi, f, yP - 0.006), at(wi, f, yP), at(-wi, f, yP), h, 6); gab(wi, yP, yA, f, h, 6); } slope(wi, 0, yP, yA, bk, o, 6); slope(wi, 0, yP + 0.005, yA + 0.005, bk, o + 0.005, 6);
                for (const d of [-1, 1]) F([[...at(wi * d, o + 0.005, yP + 0.005), 0, 0], [...at(0, o + 0.005, yA + 0.005), 0, 0], [...at(0, o + 0.005, yA - 0.001), 0, 0], [...at(wi * d, o + 0.005, yP - 0.001), 0, 0]], ...ND[0], 6, 0.1);   // (the pediment's raking edge)
                for (const d of [-1, 1]) { const e0 = Math.min(wi * d, w * d), e1 = Math.max(wi * d, w * d); box(e0, e1, bk, o + 0.006, y0, yP, 13); box(e0 - 0.003, e1 + 0.003, bk - 0.002, o + 0.009, yP, yP + 0.009, 6); } }   // (the corner blocks and their caps)
              box(-0.0021, 0.0021, -0.012, -0.0078, yT - 0.012, yT + 0.085, 6);
              if (!near && DT) continue; const txt = 'PIER ' + no, d = 0.005, wd = (txt.length * 4 - 1) * d, dir = S.ux * S.nz - S.uz * S.nx < 0 ? -1 : 1; let e0 = -wd / 2; for (const ch of txt) { const g2 = PF[ch]; if (g2) for (let r = 0; r < 5; r++) { let run = -1; for (let c = 0; c <= 3; c++) { const on = c < 3 && (+g2[r] >> (2 - c)) & 1; if (on && run < 0) run = c; if (!on && run >= 0) { const a = (e0 + run * d) * dir, z = (e0 + c * d) * dir, y = ys + 0.1255 - r * d - d; q(at(a, o + 0.0009, y), at(z, o + 0.0009, y), at(z, o + 0.0009, y + d), at(a, o + 0.0009, y + d), ND[0], 7); run = -1; } } } e0 += 4 * d; } }
          } finally { ON = -1; } };
        // the looks: walls, then a roof that reads as one. (C: the middle of the outline's area; star: every edge is seen from it, so
        // the roof is a fan about it and a ring drawn in towards it stays inside; r0: how far the nearest edge is from it)
        const styled = () => {
          let sx = 0, sz = 0, s2 = 0; for (let k = 0, j = n - 1; k < n; j = k++) { const cr = p[j * 2] * p[k * 2 + 1] - p[k * 2] * p[j * 2 + 1]; s2 += cr; sx += (p[j * 2] + p[k * 2]) * cr; sz += (p[j * 2 + 1] + p[k * 2 + 1]) * cr; }
          const Cx = s2 > 1e-9 ? sx / (3 * s2) : b.cx, Cz = s2 > 1e-9 ? sz / (3 * s2) : b.cz; let star = n <= 64, r0 = Infinity, long = 0, lx = 1, lz = 0;
          for (let k = 0; k < n; k++) { const c = (k + 1) % n, dx = p[c * 2] - p[k * 2], dz = p[c * 2 + 1] - p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const he = (dx * (Cz - p[k * 2 + 1]) - dz * (Cx - p[k * 2])) / l; if (!(he > 2e-3)) star = false; if (he < r0) r0 = he; if (l > long) { long = l; lx = dx / l; lz = dz / l; } }
          const TW = CL && b.town, lay = TW && b.lay; if (lay) { long = 0; for (let k = 0; k < lay.length; k += 2) { const c = (k + 2) % lay.length, dx = lay[c] - lay[k], dz = lay[c + 1] - lay[k + 1], l = Math.hypot(dx, dz); if (l > long) { long = l; lx = dx / l; lz = dz / l; } } }   // (what is made up on a roof lies by the outline as it was: CLO)
          // the outline drawn in by s about C, into RX, RZ (kept for the calls that follow)
          const ring = s => { if (RX.length < n + 1) { RX = new Float64Array(n * 2 + 2); RZ = new Float64Array(n * 2 + 2); } for (let k = 0; k < n; k++) { RX[k] = Cx + (p[k * 2] - Cx) * s; RZ[k] = Cz + (p[k * 2 + 1] - Cz) * s; } RX[n] = RX[0]; RZ[n] = RZ[0]; };
          // walls up from that outline, from y to y + lift (kind 1: with windows; 2: bare)
          let open = null;   // (the walls' tops where no parapet stands: gaps)
          const walls = (s, y, lift, kind) => { let acc = Math.floor(b.tint * 180) * BAY; ring(s); if (s === 1) ACC.length = 0;
            for (let k = 0; k < n; k++) { const ax = RX[k], az = RZ[k], cx = RX[k + 1], cz = RZ[k + 1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue; const nx = dz / l, nz = -dx / l;
              const lu = Math.round(l / BAY) * BAY; if (open && s === 1) { for (const [t0, t1, on] of open[k]) { const X = ax + dx * t0, Z = az + dz * t0, ex = dx * (t1 - t0), ez = dz * (t1 - t0), a0 = acc + lu * t0, a1 = acc + lu * t1, yt = on ? y + lift : open.y; ACC.push([X, Z, ex, ez, a0, a1 - a0, yt]); const v = [[X, y, Z, a0], [X + ex, y, Z + ez, a1], [X + ex, yt, Z + ez, a1], [X, yt, Z, a0]].map(q => vert(q[0], q[1], q[2], nx, 0, nz, g, b, q[3], q[1] - gc, kind, hh)); idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } acc += lu; continue; }
              if (s === 1) ACC.push([ax, az, dx, dz, acc, lu, y + lift]); const v0 = vert(ax, y, az, nx, 0, nz, g, b, acc, y - gc, kind, hh), v1 = vert(cx, y, cz, nx, 0, nz, g, b, acc + lu, y - gc, kind, hh), v2 = vert(cx, y + lift, cz, nx, 0, nz, g, b, acc + lu, y + lift - gc, kind, hh), v3 = vert(ax, y + lift, az, nx, 0, nz, g, b, acc, y + lift - gc, kind, hh);
              idx.push(v0, v2, v1, v0, v3, v2); acc += lu; } };
          // a flat roof on that outline at y: the fan (the outline's points, and for each edge a point at the middle that is as far from the edge as it is), else cut by its ears with no edge to draw
          // (TW) lined: a roof with the line of shade inside its edge at one distance from every side (js/map3d/close.js line); one too narrow for a line is plain. From afar the fan, where the line is told from its middle; false: that
          const lined = (P, n, y, r0) => { const R = near ? CL.line(P, n) : null; if (!near && r0 > 0.05) return false; const v0 = nv; for (let k = 0; k < n; k++) vert(P[k * 2], y, P[k * 2 + 1], 0, 1, 0, g, b, R ? 0 : 9, y - gc, 0, hh); tri.length = 0;
            if (!R) { ears(P, n, tri); for (let k = 0; k < tri.length; k += 3) idx.push(v0 + tri[k], v0 + tri[k + 2], v0 + tri[k + 1]); return true; }
            const v1 = v0 + n, m = R.u.length; for (let k = 0; k < m; k++) vert(R.q[k * 2], y, R.q[k * 2 + 1], 0, 1, 0, g, b, R.u[k], y - gc, 0, hh); for (let k = 0; k < R.tri.length; k += 3) idx.push(v0 + R.tri[k], v0 + R.tri[k + 2], v0 + R.tri[k + 1]);
            if (R.mid) ears(R.q, m, tri); for (let k = 0; k < tri.length; k += 3) idx.push(v1 + tri[k], v1 + tri[k + 2], v1 + tri[k + 1]); return true; };
          const flat = (s, y, P = p) => { ring(s); if (P !== p) { for (let k = 0; k < n; k++) { RX[k] = P[k * 2]; RZ[k] = P[k * 2 + 1]; } RX[n] = RX[0]; RZ[n] = RZ[0]; } if (TW) { const q = []; for (let k = 0; k < n; k++) q.push(RX[k], RZ[k]); if (lined(q, n, y, star ? r0 * s : 0)) return; } const base = nv;
            if (star) { for (let k = 0; k < n; k++) vert(RX[k], y, RZ[k], 0, 1, 0, g, b, 0, y - gc, 0, hh);
              for (let k = 0; k < n; k++) { const dx = RX[k + 1] - RX[k], dz = RZ[k + 1] - RZ[k], l = Math.hypot(dx, dz); if (l < 1e-6) continue; idx.push(base + k, vert(Cx, y, Cz, 0, 1, 0, g, b, (dx * (Cz - RZ[k]) - dz * (Cx - RX[k])) / l, y - gc, 0, hh), base + (k + 1) % n); } return; }
            for (let k = 0; k < n; k++) vert(RX[k], y, RZ[k], 0, 1, 0, g, b, 9, y - gc, 0, hh);
            tri.length = 0; ears(P, n, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]);
          };
          // a box on the roof (a plant room, a lift's head), turned to the longest wall: bare walls and a top
          const box = (x, z, hx, hz, y, h) => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, f]) => [x + e * hx * lx - f * hz * lz, z + e * hx * lz + f * hz * lx]);
            for (let k = 0; k < 4; k++) { const a = q[k], c = q[(k + 1) % 4], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
              const v0 = vert(a[0], y, a[1], nx, 0, nz, g, b, 0, y - gc, 2, hh), v1 = vert(c[0], y, c[1], nx, 0, nz, g, b, l, y - gc, 2, hh), v2 = vert(c[0], y + h, c[1], nx, 0, nz, g, b, l, y + h - gc, 2, hh), v3 = vert(a[0], y + h, a[1], nx, 0, nz, g, b, 0, y + h - gc, 2, hh); idx.push(v0, v2, v1, v0, v3, v2); }
            const t = q.map(a => vert(a[0], y + h, a[1], 0, 1, 0, g, b, 9, y + h - gc, 0, hh)); idx.push(t[0], t[2], t[1], t[0], t[3], t[2]); };
          // ---- the streets' and roofs' small things: vertices of kind 3, whose "along the wall" carries a paint's number (PAINTS in js/map3d/paint.js) and a place across the face: paint * 2 + across ----
          // a face of 3 or 4 corners, turned to look along (hx, hy, hz)
          const face = (q, hx, hy, hz, c, ac) => { const A = q[0], B = q[1], C = q[2]; let nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
            const l = Math.hypot(nx, ny, nz) || 1, s = nx * hx + ny * hy + nz * hz < 0 ? -1 / l : 1 / l, v = q.map((P, k) => vert(P[0], P[1], P[2], nx * s, ny * s, nz * s, g, b, c * 2 + (ac ? ac[k] : 0.5), P[1] - gc, 3, hh));
            for (let k = 2; k < q.length; k++) if (s > 0) idx.push(v[0], v[k - 1], v[k]); else idx.push(v[0], v[k], v[k - 1]); };
          const ACR = [0, 1, 1, 0];
          // a point of the roof: e along the longest wall, f across it, from (x, z)
          const at = (x, z, e, f, y) => [x + e * lx - f * lz, y, z + e * lz + f * lx];
          // a painted box; its sides one paint, its top another
          const pbox = (x, z, hx, hz, y, h, cs, ct) => { const q = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]; for (let k = 0; k < 4; k++) { const a = q[k], c = q[(k + 1) % 4], mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2; face([at(x, z, a[0], a[1], y), at(x, z, c[0], c[1], y), at(x, z, c[0], c[1], y + h), at(x, z, a[0], a[1], y + h)], mx * lx - mz * lz, 0, mx * lz + mz * lx, cs, ACR); }
            face(q.map(a => at(x, z, a[0], a[1], y + h)), 0, 1, 0, ct, ACR); };
          // a round of m sides from radius ra at y to rb at y + h (rb 0: a cone)
          const drum = (x, z, m, ra, rb, y, h, c) => { for (let k = 0; k < m; k++) { const t = k / m * 6.28319, w = (k + 1) / m * 6.28319, ct = Math.cos(t), st = Math.sin(t), cw = Math.cos(w), sw = Math.sin(w), q = [[x + ra * ct, y, z + ra * st], [x + ra * cw, y, z + ra * sw], [x + rb * cw, y + h, z + rb * sw]]; if (rb > 0) q.push([x + rb * ct, y + h, z + rb * st]); face(q, ct + cw, 1e-3, st + sw, c, ACR); } };
          // how far a point is inside the outline drawn in by s (below 0: outside)
          const inside = (x, z, s) => { const X = Cx + (x - Cx) / s, Z = Cz + (z - Cz) / s; let c = false, m = Infinity;
            for (let k = 0, j = n - 1; k < n; j = k++) { const ax = p[j * 2], az = p[j * 2 + 1], bx = p[k * 2], bz = p[k * 2 + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; if ((bz > Z) !== (az > Z) && X < (ax - bx) * (Z - bz) / (az - bz) + bx) c = !c;
              let t = l2 ? ((X - ax) * dx + (Z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - X, ez = az + dz * t - Z, d2 = ex * ex + ez * ez; if (d2 < m) m = d2; } return c ? Math.sqrt(m) * s : -1; };
          // the parapet: the walls carried up past the roof, a cap of the building's trim, an inner face. An outline that cannot be drawn in by its width keeps the flat edge
          const rim = (p, n, top, w, ph, open) => { const Q = []; for (let k = 0; k < n; k++) { const a = (k + n - 1) % n, c = (k + 1) % n, x = p[k * 2], z = p[k * 2 + 1]; let ux = x - p[a * 2], uz = z - p[a * 2 + 1], vx = p[c * 2] - x, vz = p[c * 2 + 1] - z; const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 1e-5 || lv < 1e-5) return null; ux /= lu; uz /= lu; vx /= lv; vz /= lv;
              const d = 1 + ux * vx + uz * vz; if (d < 0.25) return null; Q.push(x + (-uz - vz) / d * w, z + (ux + vx) / d * w); }
            for (let k = 0; k < n; k++) { const c = (k + 1) % n; if ((Q[c * 2] - Q[k * 2]) * (p[c * 2] - p[k * 2]) + (Q[c * 2 + 1] - Q[k * 2 + 1]) * (p[c * 2 + 1] - p[k * 2 + 1]) <= 0) return null; }
            for (let k = 0; k < n; k++) { const c = (k + 1) % n, y = top + ph, ax = p[k * 2], az = p[k * 2 + 1], cx = p[c * 2], cz = p[c * 2 + 1], ix = Q[k * 2], iz = Q[k * 2 + 1], jx = Q[c * 2], jz = Q[c * 2 + 1], ends = open && [stops(open, k, 0), stops(open, k, 1)];   // (an end of it is closed where it stops partway along a side, and at a corner it does not go round)
              for (const [t0, t1, on] of open ? open[k] : [[0, 1, true]]) { if (!on) continue; const O = t => [ax + (cx - ax) * t, az + (cz - az) * t], I = t => [ix + (jx - ix) * t, iz + (jz - iz) * t], [a, c, i, j] = [O(t0), O(t1), I(t0), I(t1)];
                face([[a[0], y, a[1]], [c[0], y, c[1]], [j[0], y, j[1]], [i[0], y, i[1]]], 0, 1, 0, 0); face([[i[0], top, i[1]], [j[0], top, j[1]], [j[0], y, j[1]], [i[0], y, i[1]]], -(cz - az), 0, cx - ax, 1); if (open) for (const [t, u, v, d] of [[t0, a, i, -1], [t1, c, j, 1]]) if (t > 0 && t < 1 || ends[t]) face([[u[0], top, u[1]], [v[0], top, v[1]], [v[0], y, v[1]], [u[0], y, u[1]]], (cx - ax) * d, 0, (cz - az) * d, 1); } }
            return Q; }, parapet = (w, ph) => { const Q = rim(p, n, top, w, ph, open); if (!Q) return false; RP = p.map((v, k) => open && !whole(open, k >> 1) ? v : v * 0.45 + Q[k] * 0.55); return true; };   // (the roof itself ends inside the parapet: at the wall's own face its edge showed through in specks. At a corner by a side without one it goes out to that face)
          // a cornice, for a building from before 1930: a ledge of its trim standing out over the street at the top of its walls, none over a neighbour (a party wall has none in life)
          const cornice = (w, y0, y1) => { const Q = []; for (let k = 0; k < n; k++) { const a = (k + n - 1) % n, c = (k + 1) % n, x = p[k * 2], z = p[k * 2 + 1]; let ux = x - p[a * 2], uz = z - p[a * 2 + 1], vx = p[c * 2] - x, vz = p[c * 2 + 1] - z; const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz); if (lu < 1e-5 || lv < 1e-5) return; ux /= lu; uz /= lu; vx /= lv; vz /= lv;
              const d = Math.max(0.6, 1 + ux * vx + uz * vz); Q.push(x + (uz + vz) / d * w, z - (ux + vx) / d * w); }
            for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = p[k * 2], az = p[k * 2 + 1], cx = p[c * 2], cz = p[c * 2 + 1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 0.03 || solid((ax + cx) / 2 + dz / l * 0.03, (az + cz) / 2 - dx / l * 0.03, 0)) continue; const ox = Q[k * 2], oz = Q[k * 2 + 1], qx = Q[c * 2], qz = Q[c * 2 + 1];
              if (open && y1 > open.y) { for (const [t0, t1, on] of open[k]) { if (!on) continue; const O = (t, y) => [ax + dx * t, y, az + dz * t], I = (t, y) => [ox + (qx - ox) * t, y, oz + (qz - oz) * t];   // (none where no parapet stands: the wall ends lower there; closed at the ends it leaves)
                face([I(t0, y0), I(t1, y0), I(t1, y1), I(t0, y1)], dz, 0, -dx, 0); face([O(t0, y1), O(t1, y1), I(t1, y1), I(t0, y1)], 0, 1, 0, 0); for (const [t, s] of [[t0, -1], [t1, 1]]) if (t > 0 && t < 1 || stops(open, k, t)) face([O(t, y0), I(t, y0), I(t, y1), O(t, y1)], dx * s, 0, dz * s, 0); } continue; }
              face([[ox, y0, oz], [qx, y0, qz], [qx, y1, qz], [ox, y1, oz]], dz, 0, -dx, 0); face([[ax, y1, az], [cx, y1, cz], [qx, y1, qz], [ox, y1, oz]], 0, 1, 0, 0); } };
          // what the scan has on a roof (b.real, over the walls' top), each part up from what it stands on. Storeys of the building (over one storey up, and no small share of its ground) and steps of its roof (a quarter of its ground or more): its own walls, windowed from a storey up, going
          // on from the walls below where they stand on the outline, its own roof and a parapet of their own. The rest are rooms: painted as those made up for other roofs (dress), a large one louvred, with machines on it; from afar only the larger
          const capped = (P, y, cap) => { for (const [q, n, wall] of capOf(P, y, cap, K * V)) { const v = q.map(c => vert(c[0], c[1], c[2], n[0], n[1], n[2], g, b, wall ? 0 : 9, c[1] - gc, wall ? 2 : 0, hh)); for (let k = 2; k < v.length; k++) idx.push(v[0], v[k], v[k - 1]); } };
          const storeys = (up, A) => { const f = A / (b.area / (K * K)); return A >= 60 && (up >= 4.5 && (f >= 0.08 || up >= 9) || f >= 0.25); }, ACC = [];
          const part = ([y0, y1, P, ob, on, cap], i, l) => { const A = areaOf(P) / (K * K), m = P.length / 2, up = storeys(y1 - y0, A), wk = y1 - y0 >= 3.4 ? 1 : 2, Y0 = gc + y0 * K * V, Y1 = gc + y1 * K * V; if (A < 1 || !near && A < (cap ? 5 : 40)) return;   // (under 1 m²: what is left of a part that stood on a sidewalk (back), a wall with no roof)
            // its sides from Y0 up to hi, piece by piece (onto): one on the outline, or flush with the part it stands on, goes on from the wall under it: from the top of that one's parapet, its windows in line with it. put(ax, az, cx, cz, nx, nz, from, u0, u1, t0, t1) draws a piece
            let acc = Math.floor(b.tint * 180) * BAY; const sides = (r, hi, put, off) => { for (let k = 0; k < r.length; k++) { const a = r[k] * 2, c = r[(k + 1) % r.length] * 2, x = P[a], z = P[a + 1], dx = P[c] - x, dz = P[c + 1] - z, l = Math.hypot(dx, dz); if (l < 1e-6) continue;
                for (const [t0, t1, s0, s1, lo] of onto(ACC, x, z, P[c], P[c + 1], Y0)) { const u0 = s0 == null ? acc : s0, u1 = s0 == null ? acc += Math.round(l * (t1 - t0) / BAY) * BAY : s1, add = (t0, t1, u0, u1, hi) => { const w = [x + dx * t0, z + dz * t0, dx * (t1 - t0), dz * (t1 - t0), u0, u1 - u0, Math.max(lo, hi)]; made.push(w); if (lo < hi - 1e-6) put(w[0], w[1], w[0] + w[2], w[1] + w[3], dz / l, -dx / l, lo, u0, u1, t0, t1, hi); };
                  if (!off) add(t0, t1, u0, u1, hi); else for (const [s0, s1, on] of off[k]) { const a = Math.max(t0, s0), c = Math.min(t1, s1), u = t => u0 + (u1 - u0) * (t - t0) / (t1 - t0); if (c - a > 1e-6) add(a, c, u(a), u(c), on ? hi : Y1); } } }   // (off: where no parapet stands on it: gaps)
              ACC.push(...made.splice(0)); }, made = [];
            const flat = kind => (ax, az, cx, cz, nx, nz, lo, u0, u1) => { const v = [[ax, lo, az, u0], [cx, lo, cz, u1], [cx, Y1, cz, u1], [ax, Y1, az, u0]].map(([x, y, z, u]) => vert(x, y, z, nx, 0, nz, g, b, kind > 1 ? 0 : u, y - gc, kind, hh)); idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
            if (cap) { sides(P.map((_, k) => k).slice(0, m), Y1, flat(y1 - y0 > 4 && A > 40 ? 1 : 2)); capped(P, Y1, cap); return; }
            const L = ob ? [[0, 1, 2, 3]] : loops(P);
            if (!up) { const big = A >= 180, own = A >= 60 || y1 - y0 >= 4.5, cs = big ? 3 : 2;   // (own: a large room or a lift's shaft: its top in the roof's colour, a shaft's sides in the walls')
              for (const r of L) sides(r, Y1, own && !big && y1 - y0 >= 4.5 ? flat(2) : (ax, az, cx, cz, nx, nz, lo, u0, u1, t0, t1) => face([[ax, lo, az], [cx, lo, cz], [cx, Y1, cz], [ax, Y1, az]], nx, 0, nz, cs, [t0, t1, t1, t0]));
              const at = k => [P[tri[k] * 2], Y1, P[tri[k] * 2 + 1]], base = nv; tri.length = 0; ears(P, m, tri); if (own) { for (let k = 0; k < m; k++) vert(P[k * 2], Y1, P[k * 2 + 1], 0, 1, 0, g, b, 9, Y1 - gc, 0, hh); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); } else for (let k = 0; k < tri.length; k += 3) face([at(k), at(k + 1), at(k + 2)], 0, 1, 0, 1);
              if (near && ob && A >= 30 && !l.some(q => q[4] === i + 1)) { const hx = Math.hypot(P[2] - P[0], P[3] - P[1]) / 2, hz = Math.hypot(P[4] - P[2], P[5] - P[3]) / 2, x = (P[0] + P[4]) / 2, z = (P[1] + P[5]) / 2, al = Math.abs((P[2] - P[0]) * lx + (P[3] - P[1]) * lz) > hx, e = al ? hx : hz, f = al ? hz : hx;   // (a machine or a few on it)
                for (const t of e > 0.09 ? [-0.5, 0.05, 0.55] : e > 0.05 ? [-0.4, 0.4] : [0.3]) pbox(x + lx * e * t, z + lz * e * t, Math.min(0.02, e * 0.3), Math.min(0.018, f * 0.4), Y1, 0.009, 5, 4); }
              return; }
            const kids = near && A > 90 ? l.filter(q => q[4] === i + 1 && !q[5] && storeys(q[1] - q[0], areaOf(q[2]) / (K * K))).map(q => q[2]) : [], ringed = r => r.flatMap(k => [P[k * 2], P[k * 2 + 1]]), offs = L.map(r => kids.length ? gaps(ringed(r), r.length, kids) : null);   // (offs: where a storey on this one stands close behind an edge of it, no parapet before that one's windows)
            const rims = L.length === 1 && near && A > 90 ? [rim(P, m, Y1, PW, PH, offs[0])] : L.map((r, j) => near && A > 90 ? rim(ringed(r), r.length, Y1, PW, PH, offs[j]) : null), R = P.slice();
            L.forEach((r, j) => { const Q = rims[j], off = offs[j], hi = Y1 + (Q ? PH : 0); if (Q) r.forEach((k, t) => { if (off && !whole(off, t)) return; const x = P[k * 2], z = P[k * 2 + 1], u = x * 0.45 + Q[t * 2] * 0.55, w = z * 0.45 + Q[t * 2 + 1] * 0.55; for (let q = 0; q < m; q++) if (P[q * 2] === x && P[q * 2 + 1] === z) { R[q * 2] = u; R[q * 2 + 1] = w; } });
              sides(r, hi, (ax, az, cx, cz, nx, nz, lo, u0, u1, t0, t1, hi) => { const v0 = vert(ax, lo, az, nx, 0, nz, g, b, u0, lo - gc, wk, hh), v1 = vert(cx, lo, cz, nx, 0, nz, g, b, u1, lo - gc, wk, hh), v2 = vert(cx, hi, cz, nx, 0, nz, g, b, u1, hi - gc, wk, hh), v3 = vert(ax, hi, az, nx, 0, nz, g, b, u0, hi - gc, wk, hh); idx.push(v0, v2, v1, v0, v3, v2); }, off); });
            let X = 0, Z = 0; for (let k = 0; k < m; k++) { const c = (k + 1) % m, cr = R[k * 2] * R[c * 2 + 1] - R[c * 2] * R[k * 2 + 1]; X += (R[k * 2] + R[c * 2]) * cr; Z += (R[k * 2 + 1] + R[c * 2 + 1]) * cr; } const A6 = 6 * areaOf(R); X /= A6; Z /= A6;
            const he = []; let fan = L.length === 1 && A > 60; for (let k = 0; k < m && fan; k++) { const c = (k + 1) % m, dx = R[c * 2] - R[k * 2], dz = R[c * 2 + 1] - R[k * 2 + 1], l = Math.hypot(dx, dz) || 1; he.push((dx * (Z - R[k * 2 + 1]) - dz * (X - R[k * 2])) / l); if (!(he[k] > 2e-3)) fan = false; }
            if (TW && L.length === 1 && A > 60 && lined(R, m, Y1, fan ? Math.min(...he) : 0)) return;
            const base = nv; for (let k = 0; k < m; k++) vert(R[k * 2], Y1, R[k * 2 + 1], 0, 1, 0, g, b, fan ? 0 : 9, Y1 - gc, 0, hh);
            if (fan) for (let k = 0; k < m; k++) idx.push(base + k, vert(X, Y1, Z, 0, 1, 0, g, b, he[k], Y1 - gc, 0, hh), base + (k + 1) % m); else { tri.length = 0; ears(R, m, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); } };
          // a wing of a roof (winged): the walls on under it, with their windows, up to its eaves and its gables, and its slopes. Off the outline, a wall over a storey high has windows, a lower one none
          const wing = w => { const Y0 = gc + w.y0 * K * V, Y1 = gc + w.y1 * K * V, s = K * V, hi = Y1 + w.rise * s; let acc = Math.floor(b.tint * 180) * BAY; if (!near && w.P.reduce((a, P) => a + areaOf(P), 0) < 40 * K * K) return;
            for (const P of w.P) for (let k = 0, m = P.length; k < m; k += 2) { const ax = P[k], az = P[k + 1], dx = P[(k + 2) % m] - ax, dz = P[(k + 3) % m] - az, l = Math.hypot(dx, dz); if (l < 1e-5) continue;
              for (const [t0, t1, s0, s1, lo] of onto(ACC, ax, az, ax + dx, az + dz, Y0)) { const x = ax + dx * t0, z = az + dz * t0, ex = dx * (t1 - t0), ez = dz * (t1 - t0), kind = s0 != null || hi - Y0 > 3.4 * s ? 1 : 2, u0 = s0 == null ? acc : s0, u1 = s0 == null ? acc += Math.round(l * (t1 - t0) / BAY) * BAY : s1;
                for (const [a, c, ya, yc] of under(w, Y1, s, x, z, x + ex, z + ez, lo)) { const v = [[a, lo], [c, lo], [c, yc], [a, ya]].map(([t, y]) => vert(x + ex * t, y, z + ez * t, dz / l, 0, -dx / l, g, b, kind > 1 ? 0 : u0 + (u1 - u0) * t, y - gc, kind, hh)); idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } } }
            for (const [q, n] of slopes(w, Y1, s)) { const base = nv; tri.length = 0; for (const c of q) vert(c[0], c[1], c[2], n[0], n[1], n[2], g, b, 9, c[1] - gc, 0, hh); ears(q.flatMap(c => [c[0], c[2]]), q.length, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); } };
          const clear = (d, x, z, l, in0) => { for (const [, , P] of l) { if (!(d > 0)) return d; const m = P.length / 2; if (!in0 && inRing(P, m, x, z)) return -1; for (let k = 0, j = m - 1; k < m; j = k++) { const ax = P[j * 2], az = P[j * 2 + 1], dx = P[k * 2] - ax, dz = P[k * 2 + 1] - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z)); } } return d; };
          // a roof of two slopes, its ridge along the scan's bearing: the walls up to it (a gable at each end), the slopes
          // one that slopes up from every side to a smaller outline like it, w metres in; false: this outline cannot be drawn in so far
          const hipped = ([, eave, rise, w]) => { const e = gc + eave * K * V, y = e + rise * K * V, Q = []; for (let k = 0; k < n; k++) { const a = (k + n - 1) % n, c = (k + 1) % n; let ux = p[k * 2] - p[a * 2], uz = p[k * 2 + 1] - p[a * 2 + 1], vx = p[c * 2] - p[k * 2], vz = p[c * 2 + 1] - p[k * 2 + 1]; const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1; ux /= lu; uz /= lu; vx /= lv; vz /= lv; const d = Math.max(0.3, 1 + ux * vx + uz * vz); Q.push(p[k * 2] + (-uz - vz) / d * w * K, p[k * 2 + 1] + (ux + vx) / d * w * K); }
            for (let k = 0; k < n; k++) { const c = (k + 1) % n; if ((Q[c * 2] - Q[k * 2]) * (p[c * 2] - p[k * 2]) + (Q[c * 2 + 1] - Q[k * 2 + 1]) * (p[c * 2 + 1] - p[k * 2 + 1]) <= 0) return false; }
            walls(1, bot, e - bot, 1); const m = Math.hypot(w * K, y - e), glass = b.era && faced(b) === 'pale glass'; let j = 0;   // (glass: its sides go on as the wall under them, the same panes, leaning)
            for (let k = 0; k < n; k++) { const c = (k + 1) % n, dx = p[c * 2] - p[k * 2], dz = p[c * 2 + 1] - p[k * 2 + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const A = ACC[j++], nx = dz / l * (y - e) / m, nz = -dx / l * (y - e) / m, ny = w * K / m, v = [[p[k * 2], e, p[k * 2 + 1]], [p[c * 2], e, p[c * 2 + 1]], [Q[c * 2], y, Q[c * 2 + 1]], [Q[k * 2], y, Q[k * 2 + 1]]].map(q => vert(q[0], q[1], q[2], nx, ny, nz, g, b, glass ? A[4] + A[5] * ((q[0] - A[0]) * dx + (q[2] - A[1]) * dz) / l / l : 9, q[1] - gc, glass ? 1 : 0, hh)); idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); }
            const base = nv; for (let k = 0; k < n; k++) vert(Q[k * 2], y, Q[k * 2 + 1], 0, 1, 0, g, b, 9, y - gc, 0, hh); tri.length = 0; ears(Q, n, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); return true; };
          const gabled = ([ax, eave, rise]) => { const a = b.real.a + (ax ? Math.PI / 2 : 0), nx = Math.sin(a), nz = Math.cos(a); let lo = Infinity, hi = -Infinity; for (let k = 0; k < n; k++) { const d = p[k * 2] * nx + p[k * 2 + 1] * nz; if (d < lo) lo = d; if (d > hi) hi = d; }   // (the way across the ridge: east and north turned to x and z)
            const c = (lo + hi) / 2, w = (hi - lo) / 2, e = gc + eave * K * V, r = rise * K * V, y = (x, z) => e + r * (1 - Math.min(1, Math.abs(x * nx + z * nz - c) / w)); let acc = Math.floor(b.tint * 180) * BAY;
            for (let k = 0; k < n; k++) { const j = (k + 1) % n, A = [p[k * 2], p[k * 2 + 1]], C = [p[j * 2], p[j * 2 + 1]], dx = C[0] - A[0], dz = C[1] - A[1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const da = A[0] * nx + A[1] * nz - c, dc = C[0] * nx + C[1] * nz - c, lu = Math.round(l / BAY) * BAY, q = [[A, 0]]; if (da * dc < 0) { const t = da / (da - dc); q.push([[A[0] + dx * t, A[1] + dz * t], t]); } q.push([C, 1]);
              for (let i = 0; i + 1 < q.length; i++) { const [[x0, z0], t0] = q[i], [[x1, z1], t1] = q[i + 1], y0 = y(x0, z0), y1 = y(x1, z1), v0 = vert(x0, bot, z0, dz / l, 0, -dx / l, g, b, acc + lu * t0, bot - gc, 1, hh), v1 = vert(x1, bot, z1, dz / l, 0, -dx / l, g, b, acc + lu * t1, bot - gc, 1, hh), v2 = vert(x1, y1, z1, dz / l, 0, -dx / l, g, b, acc + lu * t1, y1 - gc, 1, hh), v3 = vert(x0, y0, z0, dz / l, 0, -dx / l, g, b, acc + lu * t0, y0 - gc, 1, hh); idx.push(v0, v2, v1, v0, v3, v2); } acc += lu; }
            const H = halves(Array.from(p.subarray(0, n * 2)), nx * c, nz * c, nx, nz), m = Math.hypot(r, w) || 1; H.forEach((l, i) => { const s = i ? -1 : 1; for (const P of l) { const base = nv, m2 = P.length / 2; for (let k = 0; k < m2; k++) { const x = P[k * 2], z = P[k * 2 + 1]; vert(x, y(x, z), z, nx * s * r / m, w / m, nz * s * r / m, g, b, 9, y(x, z) - gc, 0, hh); } tri.length = 0; ears(P, m2, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); } }); };
          // what a roof carries: the clearest places of the roof, best first, each given one thing off the building's own list (from afar only the plant room, where it stands near too)
          // On a roof the scan has (off: what stands on it; P: a part's own roof, in place of the outline's): no room is made up, only a stair's head, too small for the scan's list; the rest stay where they were,
          // or go to the next clear place where a real room stands
          const dress = (s, y, most, off, P) => { if (!DT) return; let cx = Cx, cz = Cz, sp = span, ins = inside; if (s === 1 && lay) { P = P ? P.lay || P : lay; if (off) off = off.map(o => o[2].lay ? [o[0], o[1], o[2].lay] : o); } if (P) { const m = P.length / 2, A = areaOf(P); let X = 0, Z = 0; for (let k = 0, j = m - 1; k < m; j = k++) { const cr = P[j * 2] * P[k * 2 + 1] - P[k * 2] * P[j * 2 + 1]; X += (P[j * 2] + P[k * 2]) * cr; Z += (P[j * 2 + 1] + P[k * 2 + 1]) * cr; } cx = X / 6 / A; cz = Z / 6 / A; sp = Math.sqrt(A);
              ins = CL && lay ? (x, z) => CL.deep(P, x, z) : (x, z) => { const d = clear(9, x, z, [[0, 0, P]], true); return inRing(P, m, x, z) ? d : -1; }; }
            if (off && !off.length) most++; const R = k => (b.tint * (k * 173.13 + 61.7)) % 1, got = [], G = 7, L = sp * s * 0.75, hts = []; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const e = ((i + 0.5) / G * 2 - 1) * L, f = ((j + 0.5) / G * 2 - 1) * L, x = cx + e * lx - f * lz, z = cz + e * lz + f * lx, d = ins(x, z, s); if (d > 0.024) hts.push([d * (0.8 + 0.4 * R(i * 7 + j + 3)), d, x, z]); }
            hts.sort((u, v) => v[0] - u[0]); const old = !glassy && b.h < 75 && !(b.era > 2), menu = [];
            if (!(off && off.length) && (b.area > 0.022 || R(6) < 0.45)) menu.push('head'); if (old && b.h > 14 && R(1) < 0.17) menu.unshift('tank'); if (b.h < 60 && R(2) < 0.2) menu.unshift('garden'); if (R(3) < 0.55) menu.push('vents'); if (R(4) < 0.5) menu.push('solar'); if (R(5) < 0.5) menu.push('sky'); if (b.area > 0.05) menu.push('vents', 'vents');
            for (const [, d0, x, z] of hts) { if (got.length >= most) break; const o = menu[got.length]; if (!o) break; const d = off && off.length ? clear(d0, x, z, off) : d0; if (!(d > 0.016)) continue; const r = Math.min(d * 0.72, o === 'garden' ? 0.13 : o === 'head' && off ? 0.022 : 0.062); if (got.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.008)) continue; const m = R(got.length + 9);
              if (o === 'head' && off) { if (near) pbox(x, z, Math.min(0.017, r * 0.8), Math.min(0.012, r * 0.6), y, 0.024, 2, 1); }
              else if (o === 'head') { const ph = Math.min(0.017 + 0.017 * m, r * 1.1); pbox(x, z, r * 0.8, r * 0.52, y, ph, 2, 1); if (!near) break; if (r > 0.028) pbox(x + lx * r * 0.2, z + lz * r * 0.2, r * 0.28, r * 0.26, y + ph, 0.008, 5, 4); }
              else if (!near) { /* (its place is kept, so the plant room does not move) */ }
              else if (o === 'tank') { const q = Math.max(0.014, Math.min(0.02, r * 0.5)); pbox(x, z, q * 0.7, q * 0.7, y, 0.013, 5, 5); drum(x, z, 8, q, q * 0.94, y + 0.013, q * 1.35, 6); drum(x, z, 8, q * 1.12, 0, y + 0.013 + q * 1.35, q * 0.62, 7); }
              else if (o === 'garden') { const u = r * 0.9, w = r * 0.62; pbox(x, z, u, w, y, 0.005, 6, 8); pbox(...at(x, z, u * 0.42, 0, 0).filter((_, k) => k !== 1), u * 0.4, w * 0.72, y + 0.005, 0.001, 6, 12);
                for (let k = 0; k < 3; k++) { const c = at(x, z, u * (-0.75 + 0.36 * k), w * (k % 2 ? 0.5 : -0.45), 0); const w1 = 0.0085 + 0.0045 * R(k + 20); drum(c[0], c[2], 5, w1 * 0.8, w1, y + 0.005, w1 * 0.8, 9); drum(c[0], c[2], 5, w1, 0, y + 0.005 + w1 * 0.8, w1 * 0.75, 8); }
                const c = at(x, z, u * 0.42, 0, 0); if (u > 0.04) { drum(c[0], c[2], 8, Math.min(0.02, u * 0.3), 0, y + 0.016, 0.009, 13 + Math.floor(m * 3)); } }
              else if (o === 'solar') { const rows = Math.max(2, Math.min(4, Math.floor(r / 0.013))); for (let k = 0; k < rows; k++) { const f = (k - (rows - 1) / 2) * 0.022; face([at(x, z, -r * 0.85, f - 0.007, y + 0.003), at(x, z, r * 0.85, f - 0.007, y + 0.003), at(x, z, r * 0.85, f + 0.007, y + 0.012), at(x, z, -r * 0.85, f + 0.007, y + 0.012)], 0, 1, 0, 11, ACR); face([at(x, z, -r * 0.85, f + 0.007, y), at(x, z, r * 0.85, f + 0.007, y), at(x, z, r * 0.85, f + 0.007, y + 0.012), at(x, z, -r * 0.85, f + 0.007, y + 0.012)], -lz, 0, lx, 5); } }
              else if (o === 'sky') { for (const k of [-1, 1]) { const c = at(x, z, k * r * 0.45, 0, 0); pbox(c[0], c[2], r * 0.3, r * 0.42, y, 0.009, 0, 10); } }
              else { for (const k of [-1, 1]) { const c = at(x, z, k * r * 0.48, 0, 0); pbox(c[0], c[2], r * 0.32, r * 0.4, y, 0.014 + 0.007 * m, 3, 4); } }
              got.push([x, z, r]); } };
          // the street: over some shops' windows an awning, over a tall building's door a canopy; only on walls that look on open ground (and no awning whose outer edge would be in what a model stands there: M3D.noAwning, js/map3d/chinatown.js)
          const street = () => { if (!near || hh / SV < 0.13 || bot > gc) return; const hb = (CL ? CL.hb(b, hh / SV) : hh / SV > 0.9 ? 0.13 : hh / SV > 0.3 ? 0.105 : 0.088) * SV, shop = (b.tint * 29.3) % 1 < 0.66, pick = 16 + Math.floor(((b.tint * 53.9) % 1) * 6); let left = 8, door = b.h >= 38;
            const o = []; for (let k = 0; k < n; k++) { const c = (k + 1) % n; o.push([Math.hypot(p[c * 2] - p[k * 2], p[c * 2 + 1] - p[k * 2 + 1]), k]); } o.sort((u, v) => v[0] - u[0]);
            for (const [l, k] of o.slice(0, 6)) { const m = Math.round(l / BAY); if (m < 1) break; const c = (k + 1) % n, ax = p[k * 2], az = p[k * 2 + 1], ex = (p[c * 2] - ax) / l, ez = (p[c * 2 + 1] - az) / l, nx = ez, nz = -ex, qx = ax + ex * l / 2 + nx * 0.035, qz = az + ez * l / 2 + nz * 0.035; if (solid(qx, qz, 0)) continue; const w = l / m, D0 = falls ? falls(ax, az) : 0, D1 = falls ? falls(p[c * 2], p[c * 2 + 1]) : 0, dw = t => D0 || D1 ? sunk(b, hh, D0, D1, t) : 0;
              const P = (e, o, y) => [ax + ex * e + nx * o, y, az + ez * e + nz * o];
              if (door) { door = false; const e0 = l / 2 - 0.035, e1 = l / 2 + 0.035, y = gc + hb * 0.74 - dw((Math.floor(m / 2) + 0.5) / m), d = 0.022, t = 0.006, u = 17 + pick % 4; if (l > 0.1) { face([P(e0, 0, y + t), P(e1, 0, y + t), P(e1, d, y + t), P(e0, d, y + t)], 0, 1, 0, 0); face([P(e0, d, y), P(e1, d, y), P(e1, d, y + t), P(e0, d, y + t)], nx, 0, nz, u); face([P(e0, 0, y), P(e0, d, y), P(e0, d, y + t), P(e0, 0, y + t)], -ex, 0, -ez, u); face([P(e1, 0, y), P(e1, d, y), P(e1, d, y + t), P(e1, 0, y + t)], ex, 0, ez, u); } continue; }
              if (!shop || b.h >= 90) continue;
              for (let i = 0; i < m && left > 0; i++) { if (((i * 0.618 + b.tint * 77.7 + k * 0.31) % 1) > 0.55) continue; left--; const e0 = (i + 0.12) * w, e1 = (i + 0.88) * w, d = 0.015; if (M3D.noAwning && [e0, (e0 + e1) / 2, e1].some(e => M3D.noAwning(ax + ex * e + nx * d, az + ez * e + nz * d))) continue; const y1 = gc + hb * 0.8 - dw((i + 0.5) / m), y2 = y1 - 0.011, y3 = y2 - 0.005;
                face([P(e0, 0.0005, y1), P(e1, 0.0005, y1), P(e1, d, y2), P(e0, d, y2)], nx, 1, nz, pick, ACR); face([P(e0, d, y2), P(e1, d, y2), P(e1, d, y3), P(e0, d, y3)], nx, 0, nz, pick, ACR);
                face([P(e0, 0, y1), P(e0, d, y2), P(e0, 0, y2)], -ex, 0, -ez, pick); face([P(e1, 0, y1), P(e1, d, y2), P(e1, 0, y2)], ex, 0, ez, pick); } } };
          // (the kind of wall, as the shader works it out)
          const tl = Math.max(0, Math.min(1, (hh / SV - 0.3) / 1.4)), glassy = b.kind ? b.kind >= 4 : (b.tint * 13.37) % 1 < 0.03 + 0.47 * tl * tl * (3 - 2 * tl);
          let RP = p;   // (the roof's own outline: drawn in where a parapet stands round it)
          const PW = Math.min(0.0095, span * 0.05), PH = b.h < 9 ? 0.005 : 0.0065 + 0.005 * ((b.tint * 311.3) % 1);
          const r1 = (b.tint * 91.7) % 1, r2 = (b.tint * 517.3) % 1, r3 = (b.tint * 2731.1) % 1, RL = SON > 1 ? b.real : null, tower = !RL && star && b.h >= 40 && span > 0.12 && r0 > 0.05;
          const ledge = y => { if (near && b.era === 1 && b.h >= 9 && b.area > 0.005 && n <= 40) cornice(0.0055 + Math.min(0.0055, b.h * 0.00009), y - Math.min(0.017, 0.007 + b.h * 0.00016) * SV, y); };   // (y: the top of the parapet, its cap and the ledge one surface)
          // the stadium's bowl (BOWL): a dark foot, black glass, a silver band round the top of it, and the roof, one curve in strips along its length; the line of shade by the edge of every roof, asked for at each rib, draws them
          const bowl = () => { const ux = Math.sin(BOWL.way), uz = -Math.cos(BOWL.way), S = K * V, fall = BOWL.fall / (100 * K) ** 2, yOf = (x, z) => gc + (BOWL.top - fall * ((x - Cx) ** 2 + (z - Cz) ** 2)) * S, y1 = Math.min(gc + 9 * S, top), bd = 3.2 * S; let acc = Math.floor(b.tint * 180) * BAY;
            for (let k = 0; k < n; k++) { const c = (k + 1) % n, ax = p[k * 2], az = p[k * 2 + 1], cx = p[c * 2], cz = p[c * 2 + 1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue; const lu = Math.round(l / BAY) * BAY, ya = yOf(ax, az), yc = yOf(cx, cz);
              face([[ax, bot, az], [cx, bot, cz], [cx, y1, cz], [ax, y1, az]], dz, 0, -dx, 4); face([[ax, ya - bd, az], [cx, yc - bd, cz], [cx, yc + 0.15 * S, cz], [ax, ya + 0.15 * S, az]], dz, 0, -dx, 22);
              const v = [[ax, y1, az, acc], [cx, y1, cz, acc + lu], [cx, yc - bd, cz, acc + lu], [ax, ya - bd, az, acc]].map(q => vert(q[0], q[1], q[2], dz / l, 0, -dx / l, g, b, q[3], q[1] - gc, 1, hh)); idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); acc += lu; }
            const P = b.deck || p; if (b.deck) { const own = b.rcode; b.rcode = RON ? 32 * SLATE + 2048 * b.kind : own; const at = (q, k) => { const f = q === p ? 1 : 0.98, x = Cx + (q[k * 2] - Cx) * f, z = Cz + (q[k * 2 + 1] - Cz) * f, s = 2 * fall * S, l = Math.hypot(1, s * (x - Cx), s * (z - Cz)); return vert(x, yOf(x, z) - (f < 1 ? 0.3 * S : 0), z, s * (x - Cx) / l, 1 / l, s * (z - Cz) / l, g, b, q === p ? 0 : BOWL.out * K, yOf(x, z) - gc, 0, hh); };   // (the ring of dark roof round the cushion, its inner edge a hand under it)
              for (let k = 0; k < n; k++) { const c = (k + 1) % n, v = [at(p, k), at(p, c), at(P, c), at(P, k)]; idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } b.rcode = own; }
            const cut = (l, nx, nz, w) => { let lo = Infinity, hi = -Infinity; for (let k = 0; k < n; k++) { const d = (P[k * 2] - Cx) * nx + (P[k * 2 + 1] - Cz) * nz; if (d < lo) lo = d; if (d > hi) hi = d; } const out = []; for (let i = Math.floor(lo / w) + 1; i * w < hi; i++) { const h = l.map(q => halves(q, Cx + nx * i * w, Cz + nz * i * w, nx, nz)); for (const q of h) out.push(...q[1]); l = [].concat(...h.map(q => q[0])); } return out.concat(l); };
            const w = BOWL.rib * K; for (const q of cut(cut([Array.from(P.subarray(0, n * 2))], -uz, ux, w / 2), ux, uz, 36 * K)) { const m = q.length / 2, base = nv; for (let k = 0; k < m; k++) { const x = q[k * 2], z = q[k * 2 + 1], s = 2 * fall * S, l = Math.hypot(1, s * (x - Cx), s * (z - Cz)), a = ((z - Cz) * ux - (x - Cx) * uz) / w; vert(x, yOf(x, z), z, s * (x - Cx) / l, 1 / l, s * (z - Cz) / l, g, b, 0.015 + Math.abs(a - Math.round(a)) * w, yOf(x, z) - gc, 0, hh); }
              tri.length = 0; ears(q, m, tri); for (let k = 0; k < tri.length; k += 3) idx.push(base + tri[k], base + tri[k + 2], base + tri[k + 1]); } };
          if (bowled(b)) bowl();
          else if (RL && RL.g && (RL.g[0] === 2 ? hipped(RL.g) : (gabled(RL.g), true))) street();
          else if (b.roof === 1 || b.roof === 2 || b.roof === 3 || b.roof === 4 || b.roof === 6 || b.roof === 7) {
            // a roof that rises to the middle, as it was (no edge to draw on it)
            walls(1, bot, top - bot, 1); ledge(top);
            const round = b.roof === 2 || b.roof === 6 || b.roof === 7, rh = Math.min(round ? 0.5 * span : 0.28 * span, 0.7), tiers = round ? [[0.66, 0.68], [0, 1]] : [[0, 1]]; let ps = 1, py = 0;
            for (const [s, f] of tiers) { for (let k = 0; k < n; k++) { const c = (k + 1) % n, A = [b.cx + (p[k * 2] - b.cx) * ps, top + rh * py, b.cz + (p[k * 2 + 1] - b.cz) * ps], B = [b.cx + (p[c * 2] - b.cx) * ps, top + rh * py, b.cz + (p[c * 2 + 1] - b.cz) * ps], C = [b.cx + (p[c * 2] - b.cx) * s, top + rh * f, b.cz + (p[c * 2 + 1] - b.cz) * s], D = [b.cx + (p[k * 2] - b.cx) * s, top + rh * f, b.cz + (p[k * 2 + 1] - b.cz) * s];
                let nx = (C[1] - A[1]) * (B[2] - A[2]) - (C[2] - A[2]) * (B[1] - A[1]), ny = (C[2] - A[2]) * (B[0] - A[0]) - (C[0] - A[0]) * (B[2] - A[2]), nz = (C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0]); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
                const a0 = vert(A[0], A[1], A[2], nx, ny, nz, g, b, 9, A[1] - gc, 0, hh), b0 = vert(B[0], B[1], B[2], nx, ny, nz, g, b, 9, B[1] - gc, 0, hh), c0 = vert(C[0], C[1], C[2], nx, ny, nz, g, b, 9, C[1] - gc, 0, hh); idx.push(a0, c0, b0);
                if (s > 0) { const d0 = vert(D[0], D[1], D[2], nx, ny, nz, g, b, 9, D[1] - gc, 0, hh); idx.push(a0, d0, c0); } }
              ps = s; py = f; }
          } else if (tower && b.h >= 150 && r1 < 0.6 && !(b.base > 0)) {
            // one of the tallest: the shaft steps in twice below its top, and some carry a mast
            const hc = Math.min(0.2 * hh, 0.55 * SV), y1 = top - hc, y2 = top - hc * 0.42;
            walls(1, bot, y1 - bot, 1); flat(1, y1); walls(0.8, y1, y2 - y1, 1); flat(0.8, y2); walls(0.58, y2, top - y2, 1); flat(0.58, top); street();
            if (b.h >= 180 && r2 < 0.5) box(Cx, Cz, 0.012, 0.012, top, (0.22 + 0.2 * r3) * SV);
          } else if (tower) {
            const pp = near && parapet(PW, PH); walls(1, bot, top - bot + (pp ? PH : 0), 1); flat(1, top, RP); ledge(top + (pp ? PH : 0)); street(); const st = Math.min(0.09 * SV, hh * 0.05) + 0.02 * SV * b.tint;
            if (b.h >= 90 && r1 > 0.62) { // a chamfered crown: the walls lean in to a smaller top
              const s1 = 0.8, y1 = top + st * 1.5; ring(1);
              for (let k = 0; k < n; k++) { const ax = RX[k], az = RZ[k], cx = RX[k + 1], cz = RZ[k + 1], dx = cx - ax, dz = cz - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue;
                const he = (dx * (Cz - az) - dz * (Cx - ax)) / l * (1 - s1), m = Math.hypot(he, y1 - top) || 1, nx = dz / l * (y1 - top) / m, nz = -dx / l * (y1 - top) / m, ny = he / m, ex = Cx + (ax - Cx) * s1, ez = Cz + (az - Cz) * s1, fx = Cx + (cx - Cx) * s1, fz = Cz + (cz - Cz) * s1;
                const v0 = vert(ax, top, az, nx, ny, nz, g, b, 0, top - gc, 2, hh), v1 = vert(cx, top, cz, nx, ny, nz, g, b, l, top - gc, 2, hh), v2 = vert(fx, y1, fz, nx, ny, nz, g, b, l, y1 - gc, 2, hh), v3 = vert(ex, y1, ez, nx, ny, nz, g, b, 0, y1 - gc, 2, hh); idx.push(v0, v2, v1, v0, v3, v2); }
              flat(s1, y1); dress(s1, y1, 3);
            } else { // a set-back storey, and on the tallest a plant room on that (as the plain towers have)
              walls(0.72, top, st, 1); flat(0.72, top + st); if (b.h >= 110) { const pr = (0.07 + 0.05 * b.tint) * SV; walls(0.4, top + st, pr, 2); flat(0.4, top + st + pr); } else dress(0.72, top + st, 3); }
          } else {
            const WG = RL && RL.w || [], pp = near && !WG.length && !(b.lvl && n > 24) && b.area > 0.0095 && (RL && RL.m.length && (open = gaps(p, n, RL.m.filter(q => !q[4] && !q[5] && storeys(q[1] - q[0], areaOf(q[2]) / (K * K))).map(q => q[2]))) && (open.y = top), parapet(PW, PH)), few = a => b.lvl ? (a > 0.12 ? 2 : 1) : a > 0.12 ? 7 : a > 0.05 ? 5 : a > 0.025 ? 3 : a > 0.014 ? 2 : 1; walls(1, bot, top - bot + (pp ? PH : 0), 1); flat(1, top, RP); ledge(top + (pp ? PH : 0)); street();
            if (RL && (RL.m.length || WG.length)) { RL.m.forEach(part); WG.forEach(wing); const over = [].concat(...WG.map(w => w.P.map(P => [0, 0, P])));
              // the largest roofs of it, bare of what stands on them, carry what a roof does: the walls' own and the storeys'
              const S = [[null, top, b.area, RL.m.filter(q => !q[4]).concat(over)]]; RL.m.forEach((q, i) => { const A = areaOf(q[2]); if (!q[5] && storeys(q[1] - q[0], A / (K * K))) S.push([q[2], gc + q[1] * K * V, A, RL.m.filter(o => o[4] === i + 1)]); });
              for (const q of S) for (const o of q[3]) q[2] -= areaOf(o[2]); S.sort((u, v) => v[2] - u[2]);   // (six metres by the data: a roof the scan has a little lower keeps what it carried)
              if ((b.h >= 6 || RL && b.h0 >= 6 && b.h > 3.5)) for (const [P, y, A, on] of S.slice(0, 3)) if (A > 0.009) dress(1, y, few(A), on, P); }
            else if (b.area > 0.009 && (b.h >= 6 || RL && b.h0 >= 6 && b.h > 3.5)) dress(1, top, few(b.area), RL && RL.m);
            // (?m3d-detail=0) what stood on a large flat roof: one to three plant rooms about its middle
            if (!DT && !RL && star && b.h >= 9 && r0 >= 0.06 && r1 > 0.2) { const nb = r0 > 0.17 ? 3 : r0 > 0.1 ? 2 : 1;
              for (let q = 0; q < nb; q++) { const a = (r2 + q / nb) * 6.2832, d = (nb > 1 ? 0.42 : 0.25 * r3) * r0, hs = Math.min(0.085, (0.2 + 0.1 * ((r3 * (q + 2) * 3.7) % 1)) * r0 * (nb > 1 ? 0.8 : 1.15));
                box(Cx + Math.cos(a) * d, Cz + Math.sin(a) * d, hs, hs * (0.55 + 0.4 * ((r1 * (q + 3) * 5.3) % 1)), top, ((q === 0 ? 0.034 : 0.02) + 0.02 * ((r2 * (q + 1) * 7.9) % 1)) * SV); } }
          }
        };
        const outline = () => { if (named && b.hero !== undefined && !b.real) { take(b); stand(); } styled(); };   // (a named building drawn as the look makes any outline: from the scan, or at its own height)
        if (env.look && env.look !== '0') { const m = [pos.length, nor.length, aB.length, aW.length, idx.length, nv, y0, y1], back = () => { if (LISTS_OLD) { pos.length = m[0]; nor.length = m[1]; aB.length = m[2]; aW.length = m[3]; aC.length = m[5]; } idx.length = m[4]; nv = m[5]; y0 = m[6]; y1 = m[7]; };
          try { if (b.wharf) { try { wharf(); } catch (e) { back(); b.wharf = null; styled(); } } else if (!(b.hero != null && M3D.heroes.put(b, vert, idx, ears, g, gc, K * V))) outline(); } catch (e) { back(); if (b.hero === null) try { outline(); } catch (e2) { back(); plain(); } else plain(); } } // (a building the new roof fails on stands as the plain one; a named one whose shape fails, as the look makes any outline: heroes.js put)
        else plain();
        if (falls) sloped(nv0);
        if (b.edge === 2 && !(b.base > 0 && b.base < b.h)) skirt(b, bot, gc, soil, nv0, vert, g, hh);
        if (dn && y0 < yl && !(b.base > 0 && b.base < b.h)) y0 = Math.min(yl, y0 + dn);   // (how far its foot was taken down is left out of the piece's height, as skirt's is)
        if (bi + 1 === Math.ceil(keep.length * 0.25)) cuts[0] = idx.length; if (bi + 1 === Math.ceil(keep.length * 0.5)) cuts[1] = idx.length;
      };
      for (let bi = 0; bi < keep.length; bi++) { one(keep[bi], bi); yield 3; }
      const packed = yield* packing(LISTS_OLD ? pos : pos.subarray(0, nv * 3), nor, aB, aW, nv, aC, dns); if (!LISTS_OLD) { sheetsBack([pos, nor, aB, aW, aC]); pos = nor = aB = aW = aC = null; } yield 5; const I = nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx); yield 6;
      return Object.assign(packed, { ix, iz, count: keep.length, n: nv, idx: I, quarter: cuts[0] || idx.length, half: cuts[1] || idx.length, y0, y1, ball: ball(keep, y0, y1) });   // (ball: the space they stand in, below)
    }
    // every outline placed again when next made (the roads' list came late: the outlines placed before did not keep clear of them)
    const resettle = () => { for (const l of chunks.values()) for (const b of l) b.place = undefined; for (const l of groups) for (const b of l) b.place = undefined; };
    // the height in metres of the tallest outline with its middle within r of a point, not counting one the point is inside (js/map3d.js: is a landmark among towers)
    function top(x, z, r) { let m = 0; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const l = grid.get(i * 8192 + j); if (l) for (const b of l) { const h = b.drawn || b.h; if (h > m && Math.hypot(b.cx - x, b.cz - z) < r && !inRing(b.p, b.n, x, z)) m = h; } } return m; }
    // the outlines that stand in a box [x0, z0, x1, z1], a ring of [x, z] each (js/map3d/lots.js: what a parking lot is cut to)
    function within(q) { const out = new Set(); for (let i = Math.floor(q[0] / CELL); i <= Math.floor(q[2] / CELL); i++) for (let j = Math.floor(q[1] / CELL); j <= Math.floor(q[3] / CELL); j++) for (const b of grid.get(i * 8192 + j) || []) { if (b.gone || b.x1 < q[0] || b.x0 > q[2] || b.z1 < q[1] || b.z0 > q[3]) continue; if (b.place === undefined) settle(b); if (b.place >= 0) out.add(b); } return [...out].map(b => Array.from({ length: b.n }, (_, k) => [b.p[k * 2], b.p[k * 2 + 1]])); }
    M3D.real.whole = full; return { chunk, has, solid, within, dense, planted, paved, total: total + late, CS, wide, ready, tallReady, get bare() { return bare; }, tall, making, tallMaking, STEPS: [, 'an outline placed', 'an outline dated', 'a building', 'vertices packed', 'positions packed', 'the index'], tallCount: groups.length, tallBay: ((i, l) => i >= 0 && l.slice(i).every(onStrip) ? i : -1)(groups.findIndex(onStrip), groups), TALL, resettle, top, makeWay: ctx => makeWay(ctx, beside, would) };
  }

  // ---- drawing ----
  // U: the fabric's uniforms (js/map3d/fabric.js gl): the texture of place colours and lifts (row 0) and of each chunk's growth
  // (row 1), how far the fabric stands, the circle it stands in, what it is mixed towards, the colour of lit windows; and uRise,
  // how much further than the ground's own stretch heights are drawn (the landmark models' growth from afar)
  function gl(THREE, U, look) {
    const GON = GTY && (look === 'a' || look === 'b');   // (the kinds of glass: only where the look has glass)
    const CL = closeUp(look), floors = s => CL ? CL.floors(s) : s;   // (San Francisco close up: m3dWh, an ordinary building's own material there, 0 everywhere else)
    const HEAD = `
attribute vec2 aG; attribute vec3 aV; attribute vec4 aI;
uniform sampler2D uPlace; uniform float uTexW; uniform float uGrow; uniform vec4 uFocus; uniform float uRise;${ASTR ? ' uniform float uMate;' : ''}`;
    // (ASTR: a building that stands across two places rises with either; the one beside a model held larger than life goes into the ground as that grows: mark, in shape)
    const POS = `${ASTR ? '\nfloat m3dMk = floor(aI.x / 256.0);' : ''}
vec4 aB = vec4(aG.x, aI.x${ASTR ? ' - 256.0 * m3dMk' : ''}, aG.y, aI.y), aW = vec4(aV.x, aV.y, ${EON || RON || GTY ? 'mod(aI.z, 4.0)' : 'aI.z'}, aV.z);   // (as made: see pack)
vec4 fpl = texture2D(uPlace, vec2((aB.y + 0.5) / uTexW, 0.25));${ASTR ? `
if (m3dMk > 0.5 && m3dMk < 254.5) fpl.a = max(fpl.a, texture2D(uPlace, vec2((m3dMk - 0.5) / uTexW, 0.25)).a);` : ''}
// how far it stands is asked at the building's middle (aI.w: mid, above), not at each vertex: asked at each vertex, a building on the edge of the circle
// had some corners standing and the others gone to the origin (the step below), and its walls were drawn as long lines across the map
float m3dQ = floor(aI.w / 256.0); vec2 m3dL = vec2(aI.w - m3dQ * 256.0, m3dQ) * 0.0625, m3dMid = floor((position.xz - m3dL + 8.0) / 16.0) * 16.0 + m3dL;
float fg = uGrow * texture2D(uPlace, vec2((aB.w + 0.5) / uTexW, 0.75)).r * (1.0 - smoothstep(uFocus.z, uFocus.w, distance(m3dMid, uFocus.xy)))${ASTR ? ' * (m3dMk > 254.5 ? uMate : 1.0)' : ''};
vec3 transformed = step(0.02, fg) * vec3(position.x, aB.x + (position.y - aB.x) * fg * uRise + fpl.a, position.z);`;
    const uni = s => { for (const k in U) s.uniforms[k] = U[k]; };
    const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.84 });
    const NEW = look === 'a' || look === 'b' || look === 'c'; if (M3D.far) mat.defines.M3D_WIN = 1; mat.customProgramCacheKey = () => 'm3d-real' + (NEW ? '-' + look : '') + (window.M3D.paint && window.M3D.paint.live ? '-p' : '') + (EON ? '-e' : '') + (RON ? '-r' : '') + (GON ? '-g' : '') + (window.M3D.paint && window.M3D.paint.live && window.M3D.paint.PO ? '-o' : '');
    // the looks. K: how strongly the windows are drawn; G: how far a glass face goes to the glass colour; R: how dark the line
    // inside a roof's coping; c keeps the plain walls' faint floors and takes the roofs only
    const LK = { a: { K: 1, G: 0.5, R: 0.13 }, b: { K: 1.7, G: 0.8, R: 0.2 }, c: { K: 0, G: 0, R: 0.13 } }[look] || {}, fl = v => v.toFixed(3);
    const PT = window.M3D.paint && window.M3D.paint.live ? window.M3D.paint : null; if (PT) mat.defines.PAINT_BUILDING = 1; const PO = PT && PT.PO || null; if (PT && LK.K) LK.K *= PT.winK;   // the painted look: the windows quieter; null: everything as it is. PO: the skyline's pop (js/map3d/paint.js), null: none
    // the waffle (kind 4, a named building's own: js/map3d/heroes.js, whose walls give along the wall in bays): WR rows of windows to a storey of 4.72 m
    // (heroes.js ST), a row's height in heights at 2.5 (WV); each window 0.7 of a bay of 2.95 m (heroes.js BAY) wide and as tall as that is wide as drawn (WG: its share of a row)
    const WR = 2, WV = (2.5 * 4.72 / WR * K).toFixed(5), WG = Math.min(0.9, 0.7 * 2.95 * WR / (4.72 * V)), wg = d => (0.5 + WG * d).toFixed(3),
      WS = EON || RON, WY = WS ? `(m3dRw > .5 ? hh / m3dRw : ${WV})` : WV, wh = d => WS ? `(m3dRw > .5 ? ${(0.5 + 0.52 * d).toFixed(3)} : ${wg(d)})` : wg(d);   // (a waffle sent with its floors, 201 Spear's: a row to each, its windows as tall as wide in life)
    // the records' share of the walls (EON, dated above): the tone of its time, and as many rows of windows as the building has floors.
    // The tones: each time a small family, multiplied into the wall's own colour (so its place's is still in it), one to a building by its number: [red, green, blue, up to this
    // share]. Rich by being unlike one another, none of them bright by itself. A low wall takes six tenths of it, a tower all: from above its walls are half in the blue shade
    const ERAC = [null,
      [[1.12, 0.73, 0.59, 0.21], [1.11, 0.98, 0.82, 0.50], [1.16, 1.08, 0.97, 0.74], [1.00, 0.80, 0.68, 0.88], [0.97, 0.94, 0.86, 1]],   // to 1929: brick, buff, cream, rose brown, grey stone
      [[1.14, 1.06, 0.94, 0.36], [0.89, 1.04, 0.92, 0.56], [1.14, 0.92, 0.76, 0.80], [0.93, 1.00, 1.07, 1]],   // to 1959: cream, sage, salmon, a cool pale stone
      [[1.12, 0.95, 0.72, 0.30], [1.14, 1.08, 0.94, 0.44], [0.50, 0.80, 1.06, 0.66], [0.92, 0.58, 0.46, 0.84], [0.66, 0.47, 0.33, 1]],   // to 1984: sand, pale, slate, red granite, bronze
      [[0.90, 1.05, 1.04, 1]],   // since, glass
      [[1.12, 1.08, 1.00, 0.30], [1.14, 0.75, 0.58, 0.52], [0.55, 0.66, 0.82, 0.72], [0.83, 1.00, 0.86, 0.85], [1.15, 0.92, 0.66, 1]],   // since, windows in a wall: white, terracotta, charcoal, sage, ochre
      [[0.62, 0.78, 0.82, 1]]];   // to 1984, glass: deeper
    const tones = l => l.slice(0, -1).map(c => `eH < ${c[3].toFixed(2)} ? vec3(${c.slice(0, 3).map(v => v.toFixed(2)).join(',')}) : `).join('') + `vec3(${l[l.length - 1].slice(0, 3).map(v => v.toFixed(2)).join(',')})`;
    const ETONE = `
float eT = floor(mod(aI.z, 32.0) / 4.0), eR = floor(mod(aI.z, 2048.0) / 32.0);
if (!top && eT > 0.5) { float eH = fract(ft * 23.93); vec3 ec = ${ERAC.slice(1, -1).map((l, i) => `eT < ${i + 1}.5 ? (${tones(l)}) : `).join('')}${tones(ERAC[ERAC.length - 1])};
  fc *= mix(vec3(1.0), ec, (0.6 + 0.4 * smoothstep(0.0, 0.45, tall)) * (1.0 - 0.6 * uEraL)); }`;
    // the colour of a kind of glass, a named material's formula (js/map3d/heroes.js shade): shares of the look's pale, a breath of the place's colour; each building a little lighter or darker, warmer or cooler
    const GLASST = GTY && `
if (!top && gT > 0.5) { vec3 gc = ${GTY.map((g, i) => (i < GTY.length - 1 ? `gT < ${i + 1}.5 ? ` : '') + `vec3(${g.c.map(v => v.toFixed(3)).join(', ')})`).join(' : ')}; if (aW.z > 1.5) gc = mix(gc, vec3(0.62), 0.55);   // (a bare wall, a crown's or a plant room's: paler metal)
  fc = mix(fpl.rgb, uPale * gc * mix(vec3(0.88, 1.0, 1.1), vec3(1.12, 1.0, 0.9), fract(ft * 57.1)), mix(0.96, uWallK + (0.86 - uWallK) * 0.72 * tall, uEraL)) * (0.86 + 0.28 * fract(ft * 7.31)); }`;
    // (the rows of windows: js/map3d/paint.js's TOWN counts them from the height unless m3dRw, the building's own floors from the records, is given: 0 where there is none, and with ?m3d-era=0)
    // a real roof (RON): its tone in place of the neighbourhood's, with a breath of the place's colour and a shade of its own; from as far as the whole city
    // half the place's colour, or the pale roofs are salt on it; by night taken to the painted look's dusk and half the
    // place's, as every roof is (js/map3d/paint.js NROOF, REAL). The painted look lays one of five made-up roofs over that colour by day: not on a roof with a tone of its own (m3dRt, read by its TOWN)
    const lin = h => [1, 3, 5].map(k => { const c = parseInt(h.substr(k, 2), 16) / 255; return (c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)).toFixed(4); }).join(', ');
    const ROOFT = `${EON ? '' : '\nfloat eR = floor(mod(aI.z, 2048.0) / 32.0);'}
if (top && eR > 0.5) { vec3 rc = ${ROOFC.slice(0, -1).map((h, i) => `eR < ${i + 1}.5 ? vec3(${lin(h)}) : `).join('')}vec3(${lin(ROOFC[ROOFC.length - 1])});
  ${PT ? 'rc = mix(rc, rc * vec3(0.34, 0.32, 0.42), m3dS.x); ' : ''}fc = mix(rc, fpl.rgb, max(0.05 + 0.5 * smoothstep(45.0, 110.0, distance(cameraPosition, vec3(m3dMid.x, 0.0, m3dMid.y))), ${PT ? '0.5 * m3dS.x' : '0.0'})) * (0.93 + 0.14 * fract(ft * 17.3)); }`;
    const LIT = PO && M3D.heroes && M3D.heroes.lit && M3D.heroes.lit(V / SV) || '';   // (the tops lit in life, as a line of shader: js/map3d/heroes.js)
    // Oakland City Hall by night: floodlit from the ground and brightest on its clock tower, as San Francisco's is (js/map3d/paint.js FLOODS); told by its place: the eight
    // pieces it is made of are the only buildings whose middles lie in a small box there, and the vertex shader sends their height as a negative number (vWin.w). Its brighter side is the east one, whichever way the map is turned
    const OHM = m => fl(m * K * V / SV), OHALL = land.EB ? `\nif (vWin.w < 0.0 && uWin.r + uWin.g + uWin.b > 0.0) { float oY = vWin.y; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .80, .28) * (.72 + 1.0 * exp(-oY / ${OHM(16)}) + 1.5 * smoothstep(${OHM(56)}, ${OHM(76)}, oY)) * (m3dKd < .5 ? .3 : 1.) * (.72 + .28 * clamp(.5 + .9 * (normalize(vNormal) * mat3(viewMatrix)).x, 0., 1.)); }` : '';
    // the walls on a slope (FIX3). m3dDn: how far the ground here lies under the building's own, in the heights y is in; m3dSh: how far the wall's street floor stands down from where it would, whole storeys of m3dRl, asked at the middle of a bay, so it steps down between two bays; the
    // storeys it leaves above it have windows as the rest. LOW: the painted look's walls with that in them, their foot's shade with it (a third entry that is true: a line that ?m3d-form=0 leaves out)
    const DNY = (127 * DN * K * V / SV).toFixed(6), low = (s, l) => { if (!FIX3) return s; for (const [a, b, off] of l) { if (!off && !s.includes(a)) console.warn('3D map, the walls on a slope: not found in the shader: ' + a.slice(0, 40)); s = s.split(a).join(b); } return s; };
    const LOWF = !FIX3 ? '' : floors(`
float m3dDn = m3dKd > 0.5 && m3dKd < 1.5 ? vDn : 0.0, m3dRl = 0.058, m3dRu = 0.058, m3dSh = 0.0;
{ vec2 ax = vec2(dFdx(vWin.x), dFdy(vWin.x)), ad = vec2(dFdx(vDn), dFdy(vDn)); if (m3dDn > 0.0) { float hh = m3dHh, hb = hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .105 : .088, rh = (hh-.024-hb)/(m3dRw > .5 ? m3dRw : max(1.,floor((hh-.024-hb)/.058+.5))); m3dRl = clamp(rh, 0.05, 0.08); m3dRu = max(rh, .008);
  float at = m3dDn + dot(ad, ax) / max(dot(ax, ax), 1e-12) * ((floor(vWin.x / 0.05) + 0.5) * 0.05 - vWin.x); m3dSh = m3dRl * floor(max(at, 0.0) / m3dRl + 0.4); } }`);
    const TOWER = PT && low(CL ? CL.town(PT.TOWER, PT.GD && PT.GD.form > 0) : PT.TOWER, [['0.095, y)', '0.095, y + m3dDn)'], ['(y-hb)/rh)', '(y-hb)/(y < hb && m3dDn > 0. ? m3dRl : rh))'], ['smoothstep(hb-.002,hb+.002,y)', 'smoothstep(hb-m3dSh-.002,hb-m3dSh+.002,y)'], ['m3dNw,m3dSl,y,yf)', 'm3dNw,m3dSl,y+m3dDn,yf)', !(PT.GD && PT.GD.form > 0)], ['smoothstep(.043,.06,y)', 'smoothstep(.043,.06,y+m3dSh)'], ['step(.01,y)*eg', 'step(.01+min(.016,m3dDn),y+m3dDn)*eg'],
      ['by = fwidth(y)+1e-5;', 'by = fwidth(vWin.y)+1e-5; y += m3dSh; if (m3dDn > .02 && hh < .1301) diffuseColor.rgb *= 1.-.34*day*(1.-smoothstep(-by,by,y));']]);
    const styled = s => { if (EON || GON) s.uniforms.uEraL = U.uHeroL;   // (a lens, the quiz or a selection recolouring the places takes most of the tone back; under a name of its own, as heroes.js declares uHeroL here only while it is on)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + '\nuniform vec3 uPale; uniform float uRoofK; uniform float uWallK; uniform vec3 uGlass;' + (EON || GON ? ' uniform float uEraL;' : '') + '\nvarying vec4 vFab; varying vec4 vWin;' + (FIX3 ? ' attribute float aDn; varying float vDn;' : '') + (CL ? ' flat varying float vWh;' : ''))
        .replace('#include <begin_vertex>', POS + `
${CL ? CL.READ + 'vWh = whC;\n' : ''}${LIT ? 'float m3dLt = floor(aB.z / 256.0); ' : ''}${FIX3 ? `vDn = aDn * ${DNY}; ` : ''}bool top = aW.z < 0.5; float ft = aB.z${LIT ? ' - 256.0 * m3dLt' : ''}, tall = smoothstep(0.3, 1.7, aW.w), r1 = fract(ft * 13.37);
// the kind of wall, by building: 3 a glass face (the taller the likelier), 1 vertical ribs, 2 horizontal bands, 0 punched windows
float pg = ${LK.G > 0 ? '0.03 + 0.47 * tall' : '0.0'}, pr = 0.12 + 0.16 * tall, st = r1 < pg ? 3.0 : r1 < pg + pr ? 1.0 : r1 < pg + pr + 0.27 ? 2.0 : 0.0;${GON ? ' float gT = 0.0; { float eK = floor(aI.z / 2048.0); if (eK > 0.5) { st = min(eK - 1.0, 3.0); gT = max(eK - 4.0, 0.0); } }   // (gT: the kind of glass)' : EON ? ' { float eK = floor(aI.z / 2048.0); if (eK > 0.5) st = eK - 1.0; }' : ''}
vec3 fc = mix(fpl.rgb, uPale, top ? uRoofK + (0.82 - uRoofK) * 0.7 * tall : uWallK + (0.86 - uWallK) * 0.72 * tall) * (0.9 + 0.2 * fract(ft * 7.31));
if (st > 2.5 && !top) fc = mix(fc, uGlass * (0.92 + 0.16 * fract(ft * 7.31)), ${fl(LK.G)});
if (top && fract(ft * 3.17) > 0.8) fc = mix(fc, fpl.rgb * 0.8, 0.55 * (1.0 - tall));
if (!top) fc *= 0.84 + 0.16 * smoothstep(0.0, ${fl(14.85 * K * V / SV)}, aW.y);${PT ? '\n' + PT.REAL : ''}${EON ? ETONE : ''}${GON ? GLASST : ''}${RON ? ROOFT : ''}${CL ? CL.VERT : ''}
float own = aB.z >= 1.0 ? 32.0 : 0.0;   // (a named building's, told apart: read back as m3dOwn)
vFab = vec4(fc, ft${LIT ? ' + 2.0 * m3dLt' : ''}); vWin = vec4(aW.x, aW.y, aW.z + 4.0 * st + own${EON || RON ? ' + 64.0 * eR' : ''}${GON ? ' + (top ? 0.0 : 4096.0 * gT)' : ''}, aW.w${land.EB ? ' * (m3dMid.x > 521.31 && m3dMid.x < 521.7 && m3dMid.y > 827.25 && m3dMid.y < 827.62 ? -1.0 : 1.0)' : ''});   // (two varyings, not three: the face's kind, the walls' kind and a wall's rows or a roof's tone, and the kind of glass (m3dTy), in z, the height in w, the tint with the colour; read back as m3dKd, m3dSt, m3dHh, m3dFt)`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vFab; varying vec4 vWin; uniform vec3 uWin; uniform float uHeroL;${FIX3 ? ' varying float vDn;' : ''}${CL ? ' flat varying float vWh;' : ''}
// how much of a cell's stretch a to b a pixel covers (f: where in the cell, w: the cell's share of a pixel): soft at its ends, and its plain average once the cell is too small to draw
float m3dBox(float f, float a, float b, float w) { float e = min(w, 0.3) + 0.0001; return mix(b - a, smoothstep(a - e, a + e, f) * (1.0 - smoothstep(b - e, b + e, f)), 1.0 - clamp(w * 1.7 - 0.2, 0.0, 1.0)); }${PT ? '\n' + PT.PAINTF + PT.GLASS : ''}`)
        .replace('#include <color_fragment>', `float ${EON || RON || GON ? (GON ? 'm3dTy = floor((vWin.z + 0.5) / 4096.0), m3dRw = floor((vWin.z - 4096.0 * m3dTy + 0.5) / 64.0), m3dVz = vWin.z - 4096.0 * m3dTy - 64.0 * m3dRw,' : 'm3dRw = floor((vWin.z + 0.5) / 64.0), m3dVz = vWin.z - 64.0 * m3dRw,') + ' m3dOwn = step(31.5, m3dVz), m3dZ = m3dVz - 32.0 * m3dOwn' : 'm3dRw = 0.0, m3dOwn = step(31.5, vWin.z), m3dZ = vWin.z - 32.0 * m3dOwn'}, m3dRt = ${RON ? 'm3dRw' : '0.0'}, m3dSt = floor((m3dZ + 0.5) / 4.0), m3dKd = m3dZ - 4.0 * m3dSt, m3dHh = ${land.EB ? 'abs(vWin.w)' : 'vWin.w'}, m3dTall = smoothstep(0.3, 1.7, m3dHh), ${LIT ? 'm3dLt = floor(vFab.w * 0.5), m3dFt = vFab.w - 2.0 * m3dLt' : 'm3dFt = vFab.w'}${CL ? ', m3dWh = floor(vWh + 0.5)' : ''};${LOWF}
diffuseColor.rgb = vFab.rgb;
{ float st = m3dSt, hh = m3dHh, y = vWin.y, fy = fwidth(y) + 0.00001;
  if (m3dS.x < .5) {
  if (m3dKd < 0.5) { // a roof: the coping round its edge, a line of shade inside it, the top itself a little inset
    float d = vWin.x, e = fwidth(d) + 0.00001, see = 1.0 - clamp(e / 0.011 - 0.5, 0.0, 1.0), cop = 1.0 - smoothstep(0.011 - e, 0.011 + e, d), ln = (1.0 - cop) * (1.0 - smoothstep(0.019 - e, 0.019 + e, d));
    diffuseColor.rgb *= 1.0 + see * (0.18 * cop - 0.32 * ln - 0.035 * (1.0 - cop) * (1.0 - ln));
  }${LK.K > 0 ? ` else if (m3dKd < 1.5 && st > 3.5) { // a waffle: in each bay of each storey a square of blue-grey glass set deep in a thick frame of stone, the frame's shadow over its top; no band, no cornice
    vec2 wc = vec2(vWin.x, y / ${WY}), fw = vec2(fwidth(wc.x), fwidth(wc.y)), wf = fract(wc); float wv = step(0.01, ${FIX3 ? 'y + m3dDn' : 'y'}) * (1.0 - clamp(max(fw.x, fw.y) * 1.7 - 0.9, 0.0, 1.0));
    if (wv > 0.0) { float gx = m3dBox(wf.x, 0.15, 0.85, fw.x), gw = gx * m3dBox(wf.y, ${wh(-0.5)}, ${wh(0.5)}, fw.y), sh = gx * m3dBox(wf.y, ${wh(0.2)}, ${wh(0.5)}, fw.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.3, 0.44), 0.8 * gw * wv) * (1.0 - 0.3 * sh * wv); }
  }` : ''} else if (m3dKd < 1.5) { // a wall: the street's band, the cornice, and between them the windows of its kind
    float big = step(0.2, hh), base = big * (1.0 - smoothstep(0.062 - fy, 0.062 + fy, ${FIX3 ? 'y + m3dSh' : 'y'})), belt = big * (1.0 - base) * (1.0 - smoothstep(0.072 - fy, 0.072 + fy, ${FIX3 ? 'y + m3dSh' : 'y'})), crown = smoothstep(hh - 0.022 - fy, hh - 0.022 + fy, y), mid = (1.0 - base) * (1.0 - belt) * (1.0 - crown);
    float seeY = 1.0 - clamp(fy / 0.012 - 0.6, 0.0, 1.0);
    diffuseColor.rgb *= 1.0 + seeY * (0.05 * belt - 0.1 * base + (st > 2.5 ? -0.06 : 0.045) * crown * step(0.12, hh));
${LK.K > 0 ? `    float cw = st > 0.5 && st < 1.5 ? 0.05 : 0.075; vec2 wc = vec2(vWin.x / cw, y / 0.058), fw = vec2(fwidth(wc.x), fwidth(wc.y)); float wv = mid * (1.0 - clamp(max(fw.x, fw.y) * 1.7 - 0.9, 0.0, 1.0))${PT ? ' * 0.0' : ''};
    if (st > 2.5) diffuseColor.rgb *= 0.93 + 0.14 * clamp(y / max(hh, 0.05), 0.0, 1.0);   // glass: the face lighter towards the sky
    if (wv > 0.0) { vec2 wf = fract(wc); float dk;   // (the windows: none where a cell is under a pixel, or in the base, the belt and the cornice; nothing is worked out there)
    if (st < 0.5) dk = 0.17 * m3dBox(wf.x, 0.24, 0.76, fw.x) * m3dBox(wf.y, 0.3, 0.76, fw.y);
    else if (st < 1.5) dk = 0.2 * m3dBox(wf.x, 0.28, 0.72, fw.x) * (0.55 + 0.45 * m3dBox(wf.y, 0.12, 0.94, fw.y));
    else if (st < 2.5) dk = 0.2 * m3dBox(wf.y, 0.34, 0.78, fw.y) * (0.7 + 0.3 * m3dBox(wf.x, 0.04, 0.96, fw.x));
    else dk = 0.1 * m3dBox(wf.x, 0.06, 0.94, fw.x) * m3dBox(wf.y, 0.07, 0.93, fw.y) - 0.07;   // glass: the frame lighter than the panes
    float wk = ${fl(LK.K)} * (st > 2.5 ? 1.0 : 0.45 + 0.55 * max(m3dTall, step(0.2, hh) * 0.6));   // (fainter on a small building)
    diffuseColor.rgb *= 1.0 - vec3(1.28,1.13,.85) * wk * dk * wv; }` : `    { float fl = y / 0.058, fw = fwidth(fl); diffuseColor.rgb *= 1.0 - 0.085 * smoothstep(0.36, 0.5, abs(fract(fl) - 0.5)) * (1.0 - clamp(fw * 1.7 - 0.2, 0.0, 1.0)) * (0.3 + 0.7 * m3dTall) * mid; }`}
  }${PT ? '\n  ' + TOWER : ''}
  } else {
    m3dTwn=smoothstep(.28,1.48,hh);
    float id=fract(m3dFt*11.71), rnd=fract(m3dFt*37.43);
    float tower=smoothstep(.20,1.36,hh);
    float yf=clamp(y/max(hh,.015),0.,1.);
    float glaze=st>2.5 && st<3.5 ? 1. : .0;
    float moon=(1.-.64*m3dS.w)*(1.-.37*m3dS.y);
    vec3 tint=diffuseColor.rgb;
    if (m3dKd<.5) {
      // Roof values vary separately from the wall, with a parapet and a shallow inset.
      float e=max(.001,fwidth(vWin.x));
      float lip=1.-smoothstep(.012-e,.012+e,vWin.x);
      float inner=(1.-lip)*(1.-smoothstep(.033-e,.033+e,vWin.x));
      vec3 slate=mix(vec3(.024,.054,.122),vec3(.199,.17,.18),smoothstep(.27,.92,id));
      slate=mix(slate,vec3(.08,.22,.34),glaze*.65);
      vec3 roof=mix(slate,tint,.13)*(.27+.55*rnd);
      roof*=1.+(1.34*lip-.54*inner)*(1.-smoothstep(.02,.062,e));
      diffuseColor.rgb=mix(roof,tint,.56*uHeroL);
    } else if(m3dKd<1.5) {
      vec3 n=normalize(vNormal);
      float side=clamp(.5+.52*n.x,0.,1.);
      float heightK=smoothstep(.07,1.,yf);
      float block=fract(6.73*id);
      float cornice=(1.-smoothstep(.004,.023+fy,hh-y))*(1.-smoothstep(.009,.045,fy));
      float fin=m3dBox(fract(vWin.x/.18),.03,.145,fwidth(vWin.x/.18));
      float narrow=step(.5,st)*(1.-step(1.5,st));
      vec3 brick=mix(vec3(.029,.055,.121),vec3(.49,.221,.095),id);
      vec3 lightStone=mix(vec3(.052,.136,.29),vec3(.49,.349,.267),rnd);
      vec3 masonry=mix(brick,lightStone,step(.48,rnd)*.46+tower*.5);
      vec3 blueGlass=mix(vec3(.012,.027,.079),vec3(.023,.11,.161),id);
      vec3 wall=mix(masonry,blueGlass,glaze);
      wall*=mix(.17,1.40,side)*mix(.29,1.10,heightK)*(.54+.66*block);
      wall*=1.-narrow*fin*.46;${GON ? '\n      float dusky=m3dTy>.5 ? mix(.72,1.,smoothstep(.01,.16,dot(tint,vec3(.3,.59,.11)))) : 1.; wall*=dusky;   // (a dark kind of glass a little darker by night)' : ''}
      ${CL ? CL.NIGHT : ''}diffuseColor.rgb=mix(wall,tint,(glaze>.5?.036:.098)+.56*uHeroL);
      // Broad reflections stay visible below window resolution.
      float rake=yf+.25*n.x+.21*rnd;
      float glint=smoothstep(.46,.72,rake)*.58+smoothstep(.80,.865,rake)*.42;
      vec3 ice=mix(vec3(.024,.082,.23),vec3(.034,.162,.207),rnd);
      vec3 reflection=ice*(.08+.92*glint)*(.18+1.13*side)*(.45+.58*id)${GON ? '*dusky' : ''};
      reflection+=vec3(.037,.056,.134)*smoothstep(.60,.99,yf)*side;
      float rail=1.-smoothstep(.004,.014+fy,hh-y);
      float clear=1.-smoothstep(.02,.068,fy);
      totalEmissiveRadiance+=moon*reflection*(glaze*.58+.07+.14*narrow)*(.24+.76*tower)*(1.-fin*.68);
      totalEmissiveRadiance+=mix(vec3(.055,.059,.10),vec3(.066,.154,.197),glaze)*cornice*${PO ? '.62' : '(.26+.74*id)'}*tower*moon;
      // Reflected shop light and a handful of towers with illuminated cornices.
      float base=1.-smoothstep(.01,.165,${FIX3 ? 'y + m3dDn' : 'y'});
      vec3 lamp=vec3(.171,.061,.014);
      totalEmissiveRadiance+=lamp*base*(.19+.81*block)*(.72+.28*side);
${PO ? `// (the pop: no top is lit by chance, only those lit in life, below; the street's lamps climb the foot of every wall)
      totalEmissiveRadiance+=vec3(1.,.44,.13)*(${(0.20 * PO.n).toFixed(3)}*exp(-${land.WATER ? FIX3 ? 'max(y+m3dDn,0.)' : 'max(y,0.)' : 'y'}/.13)*(.55+.45*block))*step(.13,hh)*moon;` : `float peak=step(.71,block)*tower;
      float halo=smoothstep(.79,1.04,yf);
      totalEmissiveRadiance+=peak*mix(vec3(.43,.199,.064),vec3(.133,.296,.35),glaze)*(.245*halo+rail*clear*1.47)*(.43+.57*side);`}
    }
  }${PT ? '\n  ' + PT.PROP : ''} }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uWin.r + uWin.g + uWin.b > 0.0 && m3dKd > 0.5 && m3dKd < 1.5) { float st = ${LK.K > 0 ? 'm3dSt' : '0.0'}, hh = m3dHh, y = vWin.y, cw = ${PT ? '0.05' : 'm3dOwn < 0.5 || (st > 0.5 && st < 1.5) ? 0.05 : 0.075'};${EON ? ' float m3dHb = ' + floors('hh > .9 ? .13 : hh > .3 ? .105 : .088') + ';' : ''}${FIX3 ? `
  float m3dHd = ${floors('hh > .9 ? .13+.05*m3dOwn : hh > .3 ? .105 : .088')}; bool m3dLo = m3dDn > 0. && st < 3.5;   // (m3dLo: a wall the ground falls away under is lit in the rows the day paints on it: m3dRu, and under the lowest, in the storeys the slope adds, m3dRl)` : ''}
  vec2 wc = st > 3.5 ? vec2(vWin.x, y / ${WY}) : vec2(vWin.x / cw, ${EON ? 'm3dRw > .5 ? (y - m3dHb) / max(.008, (hh - .024 - m3dHb) / m3dRw) : y / 0.058' : 'y / 0.058'}), wa = fwidth(wc)${FIX3 ? '; if (m3dLo) { float m3dRy = y < m3dHd ? m3dRl : m3dRu; wc.y = (y - m3dHd) / m3dRy; wa.y = fwidth(y) / m3dRy; } vec2' : ','} wi = floor(wc), wf = wc - wi, lo = vec2(0.22, 0.3), hi = vec2(0.78, 0.74), hk = wi;
  // each kind lit in its own way: single windows; vertical ribs; runs of three bays along a floor; a glass face, a little more of it lit, cooler; the waffle's squares, one by one
  if (st > 3.5) { lo = vec2(0.2, ${wh(-0.4)}); hi = vec2(0.8, ${wh(0.4)}); }
  else if (st > 2.5) { lo = vec2(0.14, 0.28); hi = vec2(0.86, 0.74); hk = vec2(floor(wi.x / 2.0), wi.y); }
  else if (st > 1.5) { lo = vec2(0.1, 0.36); hi = vec2(0.9, 0.7); hk = vec2(floor(wi.x / 3.0), wi.y); }
  else if (st > 0.5) { lo = vec2(0.21, 0.23); hi = vec2(0.79, 0.74); hk = vec2(floor(wi.x/2.),wi.y); }
  float mid = step(0.2, hh) > 0.5 ? step(0.074, ${FIX3 ? 'y + m3dSh' : 'y'}) * step(y, hh - 0.022) : 1.0;${EON ? ' if (m3dRw > .5) mid *= step(m3dHb, y' + (FIX3 ? ' + m3dSh' : '') + ') * step(y, hh - .024);   // (the rows of the records: only where the day has them, over the street\'s band and under the parapet)' : ''}${FIX3 ? '\n  if (m3dLo) mid = step(m3dHd, y + m3dSh) * step(y, hh - .024);' : ''}

  float fw = max(wa.x,wa.y);
  float panes = 1.-smoothstep(.21,.84,fw);
  float id = fract(m3dFt*17.41), palette=fract(m3dFt*6.17);
  float office=smoothstep(.28,1.22,hh);
  float glass = (st>2.5 && st<3.5)?1.:0.;
  // Lit clusters share an office or apartment and leave entire floors dark.
  float level=wi.y+floor(m3dFt*128.);
  float row=fract(level*(level*.0317+.417));
  float room=fract(sin(dot(hk+floor(m3dFt*64.),vec2(12.9898,78.233)))*43758.5453);
  float occ=${PO ? 'mix(.13,.56,id*id)+.06*glass' : 'mix(.107,.346,id)+.053*glass'};
  float on=step(1.-occ+.49*(.54-row),room);
  float mask=m3dBox(wf.x,lo.x,hi.x,wa.x*.6)*m3dBox(wf.y,lo.y,hi.y,wa.y*.64);
  float cool=smoothstep(.44,.94,palette+.14*row)*(.14+.86*office);
  vec3 light=mix(vec3(1.,.538,.179),vec3(.476,.74,1.),cool);
  float brightness=(.20+.96*row)*(.46+.86*fract(11.31*room));
  float distant=.034*occ*(.36+office);${PO ? `
  // (the pop: most rooms warm, in four lamps from amber to a warm white, a cool tower here and there, a floor lit from end to end now and then, and a few rooms brighter than the rest, held under white)
  { float h1=fract(room*57.31), h2=fract(row*91.7+id*13.);
    vec3 warm=h1<.42?vec3(1.,.50,.14):h1<.74?vec3(1.,.66,.28):h1<.93?vec3(1.,.84,.56):vec3(1.,.38,.20), chill=h1<.6?vec3(.52,.78,1.):vec3(.78,.90,1.);
    light=mix(warm,chill,step(.80,palette)*(.4+.6*office));
    float whole=step(.90,h2)*office*step(hh*.12,y); on=max(on,whole*step(.10,room));
    brightness=min(${(1.18 * PO.n).toFixed(3)}*(.34+.80*row)*(.40+.75*h1)*(1.+1.3*step(.88,fract(room*23.7))),1.5);
    distant=.085*occ*(.36+office)*${PO.n.toFixed(3)}; }` : ''}${M3D.far ? M3D.far.WIN : ''}
  float local=on*brightness*mask*mid;
  // Recess the dark windows below the reflected sky. Fade mullions before they alias.
  float reveal=panes*mid*(.28+.72*office);
  float band=m3dBox(wf.y,.18,.82,wa.y*.55);
  float d=clamp(reveal*(mask*.45+band*.115),0.,.86);
  diffuseColor.rgb*=1.-d;
  totalEmissiveRadiance*=1.-.61*d;
  totalEmissiveRadiance+=light*mix(distant,local,panes)*1.35;
  // the street's band glows a little, in runs of shopfronts
  if (${DT ? 'm3dOwn < 0.5 || st < 3.5' : 'false'}) { float sx = vWin.x / 0.05, si = floor(sx), hb = ${floors('hh > .9 ? .13 + .05 * m3dOwn : hh > .3 ? .105 : .088')}, sh = fract(sin(si * 12.7 + floor(m3dFt * 97.) * 3.1) * 4375.85);   // (the shopfronts js/map3d/paint.js draws by day, some lit)
    totalEmissiveRadiance += mix(vec3(1., .52, .17), vec3(1., .72, .42), sh) * .62 * step(.13, hh) * step(.3, sh) * m3dBox(sx - si, .14, .86, fwidth(sx)) * m3dBox(${FIX3 ? '(y + m3dSh)' : 'y'} / hb, .13, .66, fwidth(y / hb)); }
  else { float sb = vWin.x / 0.22, sf = fract(sb); totalEmissiveRadiance += uWin * .38 * step(0.2, hh) * step(0.012, y) * step(y, 0.05) * step(0.12, sf) * step(sf, 0.88) * step(0.45, fract(sin(floor(sb) * 91.7 + m3dFt * 40.0) * 4375.85)) * (1.0 - clamp(fwidth(sb) * 3.0 - 0.3, 0.0, 1.0)); } }
if (uWin.r + uWin.g + uWin.b > 0.0 && m3dKd > 2.5 && floor(vWin.x / 2. + .05) == 10.) totalEmissiveRadiance += vec3(1., .66, .3) * .5;${LIT ? '\n' + LIT : ''}${OHALL}`);
    };
    if (NEW && M3D.heroes) try { const t = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} }; styled(t); M3D.heroes.shade(t); } catch (e) { M3D.heroes.shade(null); }   // (the named buildings told now, on a copy, whether the look's text can read their table: before any is made)
    mat.onBeforeCompile = s => { uni(s);
      if (NEW) { styled(s); if (M3D.heroes) try { M3D.heroes.shade(s); } catch (e) { console.warn('3D map, the named buildings: ' + (e && e.message || e)); } s.fragmentShader += '\n// m3d-look\n'; return; }   // (the look's mark: js/map3d.js onShaderError)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + '\nuniform vec3 uPale; uniform float uRoofK; uniform float uWallK;\nvarying vec3 vFab; varying vec4 vWin;')
        .replace('#include <begin_vertex>', POS + `
bool top = aW.z < 0.5; float ft = aB.z, tall = smoothstep(0.3, 1.7, aW.w);
// the place's colour towards the pale of the look: a house keeps most of its place, a tower stands pale among them
vec3 fc = mix(fpl.rgb, uPale, top ? uRoofK + (0.82 - uRoofK) * 0.7 * tall : uWallK + (0.86 - uWallK) * 0.72 * tall) * (0.9 + 0.2 * fract(ft * 7.31));
if (top && fract(ft * 3.17) > 0.8) fc = mix(fc, fpl.rgb * 0.8, 0.55 * (1.0 - tall));
if (!top) fc *= 0.84 + 0.16 * smoothstep(0.0, 0.26, aW.y);   // a little darker at its foot, where its neighbours stand close
vFab = fc; vWin = vec4(aW.x, aW.y, top ? 0.0 : 1.0, tall);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFab; varying vec4 vWin; uniform vec3 uWin;')
        .replace('#include <color_fragment>', `diffuseColor.rgb = vFab;
{ float fl = vWin.y / 0.058, fw = fwidth(fl); // the floors of a tall building, as faint bands, gone before they could shimmer
  diffuseColor.rgb *= 1.0 - 0.085 * smoothstep(0.36, 0.5, abs(fract(fl) - 0.5)) * (1.0 - clamp(fw * 1.7 - 0.2, 0.0, 1.0)) * vWin.z * (0.3 + 0.7 * vWin.w); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uWin.r + uWin.g + uWin.b > 0.0) { vec2 wc = vWin.xy / vec2(0.075, 0.058), wi = floor(wc), wf = wc - wi;
  float lit = step(0.6 - 0.12 * vWin.w, fract(sin(dot(wi, vec2(12.9898, 78.233))) * 43758.5453)) * step(0.22, wf.x) * step(wf.x, 0.78) * step(0.3, wf.y) * step(wf.y, 0.74);
  float fw = max(fwidth(wc.x), fwidth(wc.y)); totalEmissiveRadiance += uWin * mix(lit, 0.11 + 0.05 * vWin.w, clamp(fw * 1.4 - 0.25, 0.0, 1.0)) * vWin.z; }`);
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.customProgramCacheKey = () => 'm3d-real-d';
    depth.onBeforeCompile = s => { uni(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', POS); };
    // a chunk's mesh, growing with its slot in the texture
    function mesh(c, slot) {
      for (let i = 0; i < c.n; i++) c.aI[i * 4 + 1] = slot;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, NV)); if (FIX3) { const q = new THREE.InterleavedBuffer(c.nor, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(q, 3, 0, true)); g.setAttribute('aDn', new THREE.InterleavedBufferAttribute(q, 1, 3, true)); } else g.setAttribute('normal', new THREE.BufferAttribute(c.nor, 4, true)); g.setAttribute('aG', new THREE.BufferAttribute(c.aG, 2)); g.setAttribute('aV', new THREE.BufferAttribute(c.aV, 3)); g.setAttribute('aI', new THREE.BufferAttribute(c.aI, 4)); g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      const up = isFinite(c.y0) ? (c.y1 - c.y0) / 2 : 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((c.ix + 0.5) * CS, isFinite(c.y0) ? (c.y0 + c.y1) / 2 : 0, (c.iz + 0.5) * CS), CS * 0.75 + 2 + up + 1); if (c.ball) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.ball[0], c.ball[1], c.ball[2]), c.ball[3]);
      const m = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
    }
    return { mesh, mats: { mat, depth } };
  }

  // whether outline b stands clear of all that landmark ic's model has, flat or tall: no triangle of it, seen from above, has a corner in b, crosses its walls or holds it
  const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const s = (px, pz, qx, qz, x, z) => (qx - px) * (z - pz) - (qz - pz) * (x - px); return s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0; };
  function clear(ic, b) {
    const g = ic.geometry || ic.mesh.geometry, B = g.boundingBox || (g.computeBoundingBox(), g.boundingBox); if (ic.x + B.max.x * ic.tk < b.x0 || ic.x + B.min.x * ic.tk > b.x1 || ic.z + B.max.z * ic.tk < b.z0 || ic.z + B.min.z * ic.tk > b.z1) return true;
    const P = g.attributes.position.array, I = g.index && g.index.array, m = I ? I.length : P.length / 3, t = new Float64Array(6), p = b.p;
    for (let i = 0; i < m; i += 3) {
      for (let k = 0; k < 3; k++) { const v = (I ? I[i + k] : i + k) * 3; t[k * 2] = ic.x + P[v] * ic.tk; t[k * 2 + 1] = ic.z + P[v + 2] * ic.tk; }
      if (Math.max(t[0], t[2], t[4]) < b.x0 || Math.min(t[0], t[2], t[4]) > b.x1 || Math.max(t[1], t[3], t[5]) < b.z0 || Math.min(t[1], t[3], t[5]) > b.z1) continue;
      if (inRing(p, b.n, t[0], t[1]) || inRing(p, b.n, t[2], t[3]) || inRing(p, b.n, t[4], t[5]) || inRing(t, 3, p[0], p[1])) return false;
      for (let j = b.n - 1, k = 0; k < b.n; j = k++) for (let e = 0; e < 3; e++) { const f = (e + 1) % 3; if (cross(p[j * 2], p[j * 2 + 1], p[k * 2], p[k * 2 + 1], t[e * 2], t[e * 2 + 1], t[f * 2], t[f * 2 + 1])) return false; }
    }
    // (nor the line a hall of the model stood on before its wall was moved in from it, js/map3d/icons-lv2.js tucked: what shares that line with the model is left out as before)
    for (const q of (M3D.lvPlan || {})[ic.id] || []) { const n = q.length, r = new Float64Array(n * 2); q.forEach((v, k) => { r[k * 2] = ic.x + v[0] * ic.tk; r[k * 2 + 1] = ic.z + v[1] * ic.tk; }); if (inRing(r, n, p[0], p[1])) return false;
      for (let e = n - 1, f = 0; f < n; e = f++) { if (inRing(p, b.n, r[f * 2], r[f * 2 + 1])) return false; for (let j = b.n - 1, k = 0; k < b.n; j = k++) if (cross(p[j * 2], p[j * 2 + 1], p[k * 2], p[k * 2 + 1], r[e * 2], r[e * 2 + 1], r[f * 2], r[f * 2 + 1])) return false; } }
    return true;
  }
  // A real building goes before a made-up street (?m3d-okback=old: as it was, the street first). Where a freeway's ramp ends, js/map3d/roads.js lays a street that is in no data (its stubs: some 250 m each way, thinning out), and those
  // ran through the blocks of downtown Oakland: every building one touched was left out (settle: roadAt), a tower of 102 m by 12th Street and a block of Chinatown among them. makeWay ends such a street short of the buildings that it alone
  // keeps out (settle itself is asked, with the streets and without), in the roads' own plan, just after js/map3d/tunnels.js cut (js/map3d.js rdMakeWay): all that asks where a road is then finds none there, and the street's surface, what keeps off it and the building agree.
  // Never touched: a road of the data, a street the Strip has (stub 4 and up), those the two tubes come up to (tube), a real one known by name (KNOWN).
  // What is left of a street is each piece that a ramp still comes to, thinning out before the building, under a name of its own where there are more than one; the rest is left out, and a ramp with no street left thins out itself, as one does that never had any (ref2).
  // All is worked out before the first line is cut. ctx: what roads.js hands to cut; beside, would: make's. net.gaveWay: how many streets it changed, cut and dropped, and for how many buildings; begun: has it cut any; scraps: the ramps whose street is gone and that are so short that roads.js would take them, with no street, for a scrap (SCRAP) and leave them out: their ref2 is a word that means nothing until the caller clears it, once that is past
  const BAND = 0.035, MIDDLE = 0.04, CLEAR = 1.5 * K, SCRAP = 0.45;   // (the margin round a roadway in js/map3d/roads.js near; how near that a building's middle may be, settle; how far a wall stays from a street that has made way)
  const KNOWN = [[-122.47455, 37.70474]].map(q => Geom.proj(q));   // (John Daly Boulevard, Daly City: js/map3d/roads.js STREETS, laid as those are, by a point on it)
  const segOff = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(ax + dx * t - x, az + dz * t - z); };
  const wallOff = (b, x, z) => { if (inRing(b.p, b.n, x, z)) return 0; let m = Infinity; for (let k = 0, j = b.n - 1; k < b.n; j = k++) m = Math.min(m, segOff(x, z, b.p[j * 2], b.p[j * 2 + 1], b.p[k * 2], b.p[k * 2 + 1])); return m; };
  function* makeWay(ctx, beside, would) {
    const { L, nodes, net, cutLine, drop1, late, pause } = ctx, stat = net.gaveWay = { streets: 0, cut: 0, gone: 0, by: 0, begun: false, scraps: [] };
    const known = l => KNOWN.some(p => { for (let k = 0; k < l.n - 1; k++) if (segOff(p[0], p[1], l.X[k], l.Z[k], l.X[k + 1], l.Z[k + 1]) < l.hw) return true; return false; });
    // the made-up streets, each as points some 2 m apart ([x, z, station, how far on to the next, how far along]; on: is the street still there; J: where its ramps come to it), and the buildings by them
    const R = [], own = new Set(), B = new Map(); for (const l of L) if (!l.dead && l.stub > 0 && l.stub < 4 && !l.tube && !known(l)) { own.add(l); R.push({ l, P: [], on: null, by: [], J: [], runs: null }); } if (!R.length) return;
    for (const r of R) { if (late()) yield* pause(); const { l, P } = r, N = Math.ceil(l.len / 0.014), m = l.hw + BAND + MIDDLE + 0.002; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let q = 0, k = 0; q <= N; q++) { const s = l.len * q / N; while (k < l.n - 2 && l.S[k + 1] < s) k++; const t = Math.min(1, (s - l.S[k]) / (l.S[k + 1] - l.S[k] || 1)), x = l.X[k] + (l.X[k + 1] - l.X[k]) * t, z = l.Z[k] + (l.Z[k + 1] - l.Z[k]) * t; P.push([x, z, k, t, s]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      r.on = new Uint8Array(N + 1).fill(1); for (const b of beside(x0 - m, z0 - m, x1 + m, z1 + m)) if (P.some(p => p[0] > b.x0 - m && p[0] < b.x1 + m && p[1] > b.z0 - m && p[1] < b.z1 + m)) { let v = B.get(b); if (!v) B.set(b, v = []); v.push(r); } }
    if (!B.size) return;
    // the other roads round those buildings, by unit square, each with how far its band reaches
    const S = new Map(), sq = (x, z) => Math.floor(x) * 65536 + Math.floor(z); for (const b of B.keys()) for (let i = Math.floor(b.x0); i <= b.x1; i++) for (let j = Math.floor(b.z0); j <= b.z1; j++) S.set(i * 65536 + j, []);
    for (const l of L) { if (l.dead || l.st === 2 || own.has(l)) continue; if (late()) yield* pause(); const w = l.hw + BAND, m = w + MIDDLE; for (let k = 0; k < l.n - 1; k++) { const ax = l.X[k], az = l.Z[k], bx = l.X[k + 1], bz = l.Z[k + 1]; for (let i = Math.floor(Math.min(ax, bx) - m); i <= Math.max(ax, bx) + m; i++) for (let j = Math.floor(Math.min(az, bz) - m); j <= Math.max(az, bz) + m; j++) { const c = S.get(i * 65536 + j); if (c) c.push([ax, az, bx, bz, w]); } } }
    const real = (x, z, r) => (S.get(sq(x, z)) || []).some(q => segOff(x, z, q[0], q[1], q[2], q[3]) < q[4] + r);
    const all = b => { const v = B.get(b); return (x, z, r) => real(x, z, r) || v.some(({ l, P, on }) => { const w = (l.hw + BAND + r) ** 2; return P.some((p, q) => on[q] && (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z) < w); }); };
    // the buildings those streets alone keep out: they would stand with the other roads, and do not with these
    const out = []; for (const [b, v] of B) { if (late()) yield* pause(); if (would(b, all(b)) || !would(b, real)) continue; out.push({ b, far: false }); for (const r of v) r.by.push(out[out.length - 1]); } if (!out.length) return;
    // where the ramps come to each: at its own end, or across it (e: the ramp; q: the point; w: half its width, which the street has to span)
    const of = new Map(); for (const r of R) if (r.by.length) of.set(r.l.ref, r); for (const e of L) { const r = !e.dead && !e.stub && e.ref2 ? of.get(e.ref2) : null; if (!r) continue; if (late()) yield* pause(); const { l, P } = r, N = P.length - 1; let d = Infinity, q = 0; for (const k of [0, e.n - 1]) P.forEach((p, i) => { const v = Math.hypot(p[0] - e.X[k], p[1] - e.Z[k]); if (v < d) { d = v; q = i; } }); if (d < l.hw + 0.06) r.J.push({ e, q, w: (q === 0 && !(l.stub & 1)) || (q === N && !(l.stub & 2)) ? 0 : e.hw }); }
    // what is left of each: its clear runs that a ramp comes to, 40 m or longer. A building's walls stay CLEAR off the roadway, or off its band too where that is what it takes for it to stand (far: a fifth of its plan in the bands of all the roads round it, settle)
    const plan = r => { const { l, P, on, J } = r, N = P.length - 1, bad = new Uint8Array(N + 1); for (const { b, far } of r.by) { const m = l.hw + BAND + MIDDLE + 0.002, w = l.hw + (far ? BAND + 0.002 : CLEAR); P.forEach((p, q) => { if (!bad[q] && p[0] > b.x0 - m && p[0] < b.x1 + m && p[1] > b.z0 - m && p[1] < b.z1 + m && (Math.hypot(p[0] - b.cx, p[1] - b.cz) < m || wallOff(b, p[0], p[1]) < w)) bad[q] = 1; }); }
      r.runs = null; on.fill(1); if (!bad.includes(1)) return; r.runs = []; on.fill(0); for (let q = 0; q <= N; q++) { if (bad[q]) continue; const a = q; while (q < N && !bad[q + 1]) q++; const js = J.filter(j => P[j.q][4] - j.w >= P[a][4] - 1e-6 && P[j.q][4] + j.w <= P[q][4] + 1e-6); if (js.length && P[q][4] - P[a][4] > 0.28) { r.runs.push({ a, b: q, js }); on.fill(1, a, q + 1); } } };
    for (const r of R) if (r.by.length) { plan(r); yield* pause(); }
    for (let again = true; again;) { again = false; for (const o of out) { if (late()) yield* pause(); if (o.far || would(o.b, all(o.b))) continue; o.far = again = true; for (const r of B.get(o.b)) { plan(r); yield* pause(); } } }
    // and now the lines (thin: over how much of it a street thins out, by how far its end is from its ramp, as js/map3d/roads.js stubs has it)
    const off = l => { l.dead = true; drop1(nodes[l.n0], l.i); drop1(nodes[l.n1], l.i); net.metres -= l.len / K; }, thin = d => Math.min(1.5, Math.max(0.05, d * 0.85)), lead = (e, ref) => { e.ref2 = ref; if (e.src) e.src = Object.assign({}, e.src, { ref2: ref }); };
    stat.by = out.length; for (const { l, P, J, runs } of R) { if (!runs) continue; yield* pause(); stat.begun = true; stat.streets++; const N = P.length - 1, cs = []; for (const r of runs) { if (r.a > 0) cs.push(r.a); if (r.b < N) cs.push(r.b); }
      const ps = runs.length ? cutLine(l, cs.map(q => [P[q][2], Math.min(1 - 1e-6, Math.max(1e-6, P[q][3]))])) : null, to = new Map(); if (ps) stat.cut++; else { off(l); stat.gone++; }   // (not to be cut: it goes)
      if (ps) { let i = 0, q = 0; runs.forEach((r, n) => { if (r.a > q) off(ps[i++]); const p = ps[i++], s = r.js.map(j => P[j.q][4]), t = l.thin || [1.5, 1.5]; p.thin = [r.a > 0 ? thin(Math.min(...s) - P[r.a][4]) : t[0], r.b < N ? thin(P[r.b][4] - Math.max(...s)) : t[1]]; p.stub = (r.a > 0 ? 1 : l.stub & 1) | (r.b < N ? 2 : l.stub & 2); if (n) p.ref = l.ref + '.' + n; p.src = Object.assign({}, p.src, { ref: p.ref, stub: p.stub, thin: p.thin }); q = r.b; for (const j of r.js) to.set(j.e, p.ref); }); while (i < ps.length) off(ps[i++]); }
      for (const { e } of J) if (to.has(e)) lead(e, to.get(e)); else if (e.len <= SCRAP) { lead(e, 'gone'); stat.scraps.push(e); } else lead(e, ''); }
  }
  // whole: the areas that stand with every building they have, by name (make says; js/map3d/street.js: downtown Oakland's streets were read off the gaps between them)
  M3D.real = { whole: {}, make, gl, EDGES: LVE, pack, capOf, onto, gaps, slopes, under, stops, clear, scanFull, rings, CS, V, SV, TALL_M: TALL, DETAIL: DT, EDGE: ASTR };
})();
