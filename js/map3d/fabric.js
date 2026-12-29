// Seven by Seven, the 3D map: the city fabric. Loaded only when the 3D map is wanted (index.html), after js/map3d/land.js.
// What stands on a block's flat top when the map is close: small buildings along a street grid (low houses with pitched roofs
// where people live, bigger and flatter where it is busy, taller towards the three downtowns and along the Strip), trees and open
// lawn in the parks and the wild places, a few trees in the yards. SF uses surveyed street alignments. Otherwise the grid is made from what the app knows
// about a place (data/info.js: its character and tags; data/subareas.js: the sections named after a park), from a seed that is
// the place's name and the block's number on its grid, so it is the same on every load.
// Two halves. make(env) decides what stands where: plain numbers in typed arrays, by square of the map (a chunk), made when the
// camera comes near; no THREE in it. gl(THREE, ...) draws a chunk: one instanced mesh of buildings and one of trees, their colour
// read in the shader from a small texture that holds every place's colour as the app paints it (so a lens, a fade or the quiz
// recolours the fabric for nothing), their height grown from the ground as the map comes close.
// The looks (env.look, the look given to gl; ?m3d-look=a|b|c, '0' or none: the plain houses they were): in the Victorian places a
// house turns its gable to the street and carries a bay on that front; along the avenues the rows are flat-roofed, with the bay;
// every house takes a wall colour of its own from its place's colour, windows by day, an edge to its roof. Those are look b and c now; look a
// (the default) keeps the simple gabled houses and improves them in steps (?m3d-house=1, the default; ?m3d-house=0: the houses exactly as they
// were): HSTEPS below, each its own letter, so the steps can be pictured one by one (?m3d-hsteps=<letters>, for the pictures only).
// World frame: x = map x, z = map y (south), y = up; one unit is one map unit, about 143 m.
(function () {
  'use strict';
  const PACK = window.M3D.packed || null;         // lists in little room (js/map3d/land.js); null with ?m3d-phone=old
  const GLO = window.M3D && window.M3D.glow || null;   // (js/map3d/glow.js: the light in a window and on the wall round it, by night)
  const FARN = !!(window.M3D && window.M3D.far && window.M3D.far.N);   // (js/map3d/far.js, the night: a lit window has a lamp of its own colour)
  const CS = 12;                                  // the side of a chunk, in map units
  const CLEAR = 0.2;                              // the least room between a building and the edge of its block's top or a line between sections
  const NB = 12, NT = 7, NR = 13;                          // numbers per building [x, y, z, turn, w, h, d, roof, place, tint, slot, the factor its height came down by (aHx)]; per tree [x, y, z, r, place, tint, slot]; per terrace (RMAX below): a building's and one more
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const mix32 = (a, b, c) => { let h = (a ^ Math.imul(b | 0, 0x9E3779B1) ^ Math.imul(c | 0, 0x85EBCA77)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; return h >>> 0; };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // smooth value noise on a lattice (the groves and the meadows)
  const lat = (i, j, s) => mix32(s, i, j) / 4294967296;
  function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return lerp(lerp(lat(i, j, s), lat(i + 1, j, s), u), lerp(lat(i, j + 1, s), lat(i + 1, j + 1, s), u), v); }

  // ---- what kind of ground a place is ----
  // park: trees and lawn, nothing built. wild: open country, bigger and fewer trees. The rest is built: how tightly, how tall and
  // how leafy comes from the place's character and tags (below).
  const PARK = ['Golden Gate Park', 'Presidio', 'Angel Island', 'Alcatraz'];
  const WILD = ['Mount Tam & Muir Woods', 'Marin Headlands', 'San Bruno Mountain', 'La Honda', 'Pescadero', 'Muir Beach', 'Stinson Beach', 'Bolinas', 'Inverness', 'Point Reyes Station', 'San Geronimo Valley', 'Lucas Valley', 'Montara & Moss Beach', 'Bodega Bay', 'Guerneville', 'Glen Ellen', 'Woodside', 'Portola Valley', 'Los Altos Hills'];
  // the street grid of a San Francisco place: degrees its streets are turned from east (the downtown grid 9, South of Market 45,
  // the avenues 0), else picked from the name
  const TURN = { 'South of Market': 45, 'Outer Sunset': 0, 'Parkside': 0, 'Inner Sunset': 0, 'Outer Richmond': 0, 'Inner Richmond': 0, 'Lakeshore': 0, 'Seacliff': 0, 'Bayview': 38, 'Excelsior': 32, 'Outer Mission': 32, 'Crocker Amazon': 32, 'Visitacion Valley': 20, 'Potrero Hill': 4, 'Mission': 4, 'Noe Valley': 4, 'Castro/Upper Market': 4, 'Bernal Heights': 12, 'Treasure Island/YBI': 22 };
  // the parks inside a San Francisco place, by the name of the section that is one: the clearing's radius in map units
  const POCKET = { 'Alamo Square': 0.75, 'Buena Vista Park': 1.3, 'Dolores Park': 0.9, 'Washington Square': 0.5, 'Telegraph Hill': 0.8, 'Marina Green': 1.2, 'Fort Mason': 1.1, 'Alta Plaza': 0.8, 'Lafayette Park': 0.8, 'Aquatic Park': 0.7, 'Huntington Park': 0.4, 'Bernal Hill': 1.5, 'Precita Park': 0.5, 'Holly Park': 0.6, 'Balboa Park': 1.2, 'McLaren Park': 3, 'McLaren Park South': 2, 'Crocker Amazon Park': 1.4, 'Bayview Hill & Candlestick': 2, 'Lake Merced': 3, 'Stern Grove': 1.5, 'Fort Funston': 2, 'SF Zoo': 1.6, 'Mount Davidson': 1.5, 'Twin Peaks Summit': 1.6, 'Tank Hill': 0.5, 'Glen Canyon': 1.8, 'Glen Canyon Park': 1.8, 'Lincoln Park': 2.6, 'South Park': 0.35, 'Pine Lake Park': 0.8 };
  // the looks: where the houses are Victorians (a gable and a bay to the street), and where they are the avenues' rows (a flat roof and a bay)
  const VICT = ['Haight Ashbury', 'Castro/Upper Market', 'Noe Valley', 'Mission', 'Western Addition', 'Pacific Heights', 'Presidio Heights', 'Russian Hill', 'Nob Hill', 'North Beach', 'Bernal Heights', 'Potrero Hill', 'Glen Park', 'Inner Richmond'];
  const ROWS = ['Marina', 'Inner Sunset', 'Outer Sunset', 'Outer Richmond', 'Parkside'];
  // the San Francisco places whose blocks are paved from street to street: downtown, and the yards and sheds of the south-east
  const PAVED = ['Financial District', 'Downtown/Civic Center', 'Chinatown', 'South of Market', 'Bayview', 'Treasure Island/YBI'];
  const POCKET_RE = /(Regional|State|Memorial|Shoreline|Community|Central|City) Park|Preserve|Open Space|Wilderness|Golf|Marsh|Arboretum|Redwood|Woods\b|Botanical|Reservoir/;
  // where the buildings stand tall: [lon, lat, radius in map units, strength]; and along the Strip (given by the caller)
  // the houses (look a): ?m3d-house=0 the plain houses as they were; 1 (the default) with the steps kept: a, each house its own tone; b, roofs a shade
  // apart from walls; c, windows and a door band by day; d, rows shoulder to shoulder in the city and detached houses with yards outside it; e, sizes nearer life
  const HOUSE = /[?&]m3d-house=0(?:&|$)/.test(location.search) ? 0 : 1, HSTEPS = (/[?&]m3d-hsteps=([a-e]*)(?:&|$)/.exec(location.search) || [0, 'abcde'])[1];
  // heights against the real buildings' (js/map3d/land.js HX, ?m3d-tall; these were set beside buildings drawn 2.5 times life): the made-up towers of a
  // downtown and the houses' walls come down with them (HXS to the power HE, 1), so a raised road stands over the houses beside it as it does in
  // life; a pitched roof keeps its height (it goes with the house's width), so a wide house still reads as a house. The flat-roofed blocks of the
  // busy places, as wide and with no roof to carry them, come down half as far (the power HE / 2), or they lie as slabs. ?m3d-tall-house=<HE>:
  // another power (0: as tall as they were). The windows, floors and doors are worked out in heights at 2.5 (the shader divides a wall's height by the factor
  // it came down by, aHx: the twelfth number of a building), so a house keeps its real storeys, one or two rows of windows and a door of a door's height
  const HXS = window.M3D.hx() / 2.5, HE = (m => m && +m[1] >= 0 && +m[1] <= 2 ? +m[1] : 1)(/[?&]m3d-tall-house=([0-9.]+)(?:&|$)/.exec(location.search));
  const CORES = [[-122.3995, 37.7915, 9, 1], [-122.2712, 37.805, 6.5, 0.7], [-121.889, 37.3335, 6.5, 0.65], [-122.268, 37.8703, 3.2, 0.35], [-122.1617, 37.4447, 2.6, 0.3], [-122.0308, 37.9063, 2.6, 0.3]];

  // ---- rows of houses (env.rows, gl's last argument; js/map3d.js reads the switch, ?m3d-rows=old: none of this) ----
  // San Francisco's houses stand in rows along the real frontages, sharing their side walls: every one the City's records have, as wide, deep and tall as it is there and of its age
  // (js/map3d/rowdata.js, made by tools/rows3d.js). Without that file: the frontages of garden.js and avenues.js, at the sizes of RHW and RRISE. One
  // instance is a terrace: up to RMAX houses along the street, on ground that may fall along it. What each house is (its height in the terrace's spread, its colour, a bay or none, a gable or a
  // cornice) comes in the shader from the terrace's number and the house's place in it, so an instance costs what one box did. Numbers per
  // terrace, as many as a building's: [x, the ground at its middle, z, turn, depth, height, length, how the ground rises along it, place, houses - 1 + 8 * kind + 128 * how far the heights spread (HV steps) + 1024 * the
  // depths (DV; 3: one small building behind another, always drawn plain) + 4096 * the widths (WV) + tint, slot, how much higher the ground is at its front than at its middle, what the records say besides (EXTRA)]. Kinds: 0 Victorians, tall narrow fronts
  // with bays, cornices and gables; 1 the stucco of the 1920s to 1940s over a garage, a flat pale roof; 2 a house of that time in its own garden; 3 a shed; 4 a container, 5 a truck (in a yard); 8 Edwardians; 9 the
  // plain boxes of the 1950s; 10 the 1960s to 2009; 11 since 2010; 6, 7, 12 to 15 flats, one building of `houses` bays, of the time of 0, 1, 8, 9, 10, 11.
  // EXTRA: the ends that stand on a corner (1 the first, 2 the last) + 4 * what is cut out of each house (1 a light well in its side, 2 a wing behind, 3 both) + 16 where clay tiles belong + 32 * GROUNDS: 1 the
  // Presidio's and Fort Mason's (pale walls, some brick, red gabled roofs), 2 plain houses of an estate (a low dark gable), each one building with its gable to its front and rows of windows on every side; CIVIC and more: a park's public building, its look over CIVIC (tools/rows3d.js cleared)
  const RMAX = 8, RHW = [0.053, 0.055, 0.066], RKH = Math.pow(HXS / 0.5, HE), RRISE = [0.112, 0.082, 0.080].map(h => h * RKH);
  // (San Francisco's rows on a slope: a split row keeps its houses' colours, rows are split as far as it helps, and what foundation is left is a garage storey: set and BASE, below. ?m3d-sffix3=old: as they were)
  const FIX3 = !/[?&]m3d-sffix3=old(?:&|$)/.test(location.search);
  // (a row whose middle and corners lie as they should, but not the ground between them: looked at all round too, and given its garage storey: foot, below. ?m3d-ground3=old: as it was)
  const G3 = !/[?&]m3d-ground3=old(?:&|$)/.test(location.search);
  // (a house of the City's records that the tests above would leave out though there is room for it, on ground too steep for one level, on the rounded edge between two places or beside a road it does not reach: in pieces, each on its own level: stepped, below. ?m3d-steep=old: left out, as it was)
  const STEEP = !/[?&]m3d-steep=old(?:&|$)/.test(location.search);
  const RM = 142.75, HV = 0.14, DV = [0, 0.16, 0.3], WV = 0.2, TREES = 0.62, isFlat = k => k === 6 || k === 7 || k > 11;   // (RM: metres in a map unit; DV 1: only shallower than the row's depth, 2 both ways)
  // the places whose rows are Victorians and Edwardians, and the hills with houses set wider; the rest of the city's houses are the stucco kind
  const ROW_V = ['Haight Ashbury', 'Castro/Upper Market', 'Noe Valley', 'Mission', 'Western Addition', 'Pacific Heights', 'Presidio Heights', 'Russian Hill', 'Nob Hill', 'North Beach', 'Potrero Hill', 'South of Market', 'Chinatown', 'Downtown/Civic Center', 'Financial District'];
  const ROW_MIX = ['Bernal Heights', 'Glen Park', 'Inner Richmond', 'Marina'];   // (some of each, a terrace at a time)
  const TILED = ['Marina', 'Seacliff', 'West of Twin Peaks', 'Outer Sunset', 'Inner Sunset', 'Parkside', 'Outer Richmond', 'Lakeshore', 'Excelsior', 'Crocker Amazon', 'Outer Mission', 'Ocean View', 'Presidio Heights'];   // (where the houses of the 1920s to 1940s have clay tiles over the front)
  const ESTATES = ['Lakeshore', 'Bayview', 'Potrero Hill', 'Visitacion Valley', 'Treasure Island/YBI', 'Mission', 'Western Addition', 'Bernal Heights', 'North Beach'];   // (low buildings in grounds of their own there: garden apartments, the Navy's and the City's housing)
  const HOUSING = [[-122.4850, 37.7125, -122.4728, 37.7222], [-122.4215, 37.7090, -122.4118, 37.7137], [-122.3987, 37.7520, -122.3930, 37.7578]];   // (Parkmerced, Sunnydale, Potrero Terrace and Annex: blocks of low flats of one kind, on their streets too; west, south, east, north)
  const POST = [-122.4601, 37.7994, -122.4578, 37.8022];   // (the Presidio's main post: the five barracks along Montgomery Street are of brick)
  // the street trees: metres of front to each. The old Victorian streets have the most, the Sunset's and the Outer Mission's few
  const AVENUE = { 'Haight Ashbury': 19, 'Castro/Upper Market': 20, 'Noe Valley': 22, 'Western Addition': 22, 'Mission': 23, 'Pacific Heights': 23, 'Presidio Heights': 24, 'Russian Hill': 26, 'Nob Hill': 28, 'North Beach': 32, 'Potrero Hill': 30, 'Bernal Heights': 34, 'Glen Park': 34, 'Inner Richmond': 36, 'Marina': 38, 'Seacliff': 34, 'West of Twin Peaks': 34, 'Twin Peaks': 40, 'Diamond Heights': 34, 'Inner Sunset': 40, 'South of Market': 40, 'Outer Richmond': 60, 'Outer Sunset': 75, 'Parkside': 70, 'Treasure Island/YBI': 40 };
  const ROW_HILL = ['Twin Peaks', 'Diamond Heights', 'West of Twin Peaks', 'Seacliff'];
  // The records' boxes that are no house (js/map3d/rowdata.js clear, held, ladies, civic; tools/rows3d.js cleared): a park's sheds and a landmark's own walls are left out here, so nothing else on the map knows of them either, but that trees
  // still keep off the landmark's; a park's real public buildings are drawn plain (civic). The Painted Ladies' block goes only while its model stands (js/map3d/icons-sf.js postcardblock). ?m3d-sffix=old: all of them stand, as houses
  const ROW_CLEAR = !/[?&]m3d-sffix=old(?:&|$)/.test(location.search), LADIES = !/[?&](?:m3d-ladies=old|m3d-scale=big)(?:&|$)/.test(location.search), CIVIC = 96;
  // rowdata.js read, a chunk at a time, when it is asked for: rowRuns(ix, iz), its boxes { x, z: the middle of the front line, turn: the way the front faces, w: along the street, dp, h: metres high, n: houses,
  // kind: 0 homes, 1 a wider building, 2 a small one behind another, 3 industry, 4 a large building, 5 one that stands on no street, in grounds of its own, age: tools/rows3d.js ageOf, hs: how far heights spread (HV
  // steps), ds: whether depths do, cut: what is cut out of it (1 a light well, 2 a wing behind, 3 both), corner: the ends that stand on a corner (1, 2), lane: where no tree is planted (1 before it, 2 behind it, 3 both), more: the building before it goes on in it }. What can not be read ends the chunk there
  // whether two boxes in plan, each its middle, the cosine and the sine of its turn and half its sides, lie over one another
  const boxMeet = (x, z, c, s, a, b, X, Z, C, S, A, B) => { const dx = x - X, dz = z - Z, u = Math.abs(c * C + s * S), v = Math.abs(s * C - c * S); return Math.abs(dx * c - dz * s) < a + A * u + B * v && Math.abs(dx * s + dz * c) < b + A * v + B * u && Math.abs(dx * C - dz * S) < A + a * u + b * v && Math.abs(dx * S + dz * C) < B + a * v + b * u; };
  const rowsIn = () => { const D = window.M3D.rowData; return !!(D && D.at && Array.isArray(D.size)); };
  const A64 = {}; [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'].forEach((c, i) => { A64[c] = i; });
  // whether piece n of garden-worker.js's streets is one the ground paints narrower (js/map3d/street.js: its cars stand by the kerb there)
  const rowThin = n => rowsIn() && (A64[(window.M3D.rowData.narrow || '')[Math.floor(n / 6)]] >> n % 6 & 1) === 1;
  function rowRuns(ix, iz) {
    const D = window.M3D.rowData, at = rowsIn() && D.at[ix * 65536 + iz], out = []; if (!at) return out; const cx = (ix + 0.5) * CS, cz = (iz + 0.5) * CS; let a = 0, far = 0;
    const read = k => { const s = D[['line', 'turn', 'far', 'fine', 'first', 'back', 'gap', 'what', 'age', 'homeWide', 'homeDeep', 'homeTall', 'wide', 'deep', 'tall', 'vary', 'lane'][k]]; let i = at[k + 1]; return () => A64[s[i++]]; };
    const line = read(0), turnBy = read(1), farBy = read(2), fine = read(3), first = read(4), back = read(5), gap = read(6), what = read(7), age = read(8), home = [read(9), read(10), read(11)], rest = [read(12), read(13), read(14)], vary = read(15), lane = read(16);
    for (let m = at[0]; m > 0; m--) { const head = line(); if (head > 31) { a += turnBy() * 64 + turnBy(); far = 0; } far += farBy(); const t = a * Math.PI / 2048, o0 = (far * 64 + fine()) / 4095 * 18 - 9, nx = Math.cos(t), nz = Math.sin(t), turn = Math.atan2(nz, -nx); let p = -9, set = 0, was = null;
      for (let n = head & 31, i = 0; i < n; i++) { let g = i ? gap() : first() * 64 + first(); if (i && g > 39) g = g < 63 ? (g - 40) * 64 + gap() : gap() * 64 + gap(); p += g * D.step; set += back() - 31; const o = o0 + set * D.set;
        const q = what(), k = q & 15, houses = k < RMAX ? k + 1 : 1, kind = k < RMAX ? 0 : k - 7, S = D.size[kind], e = age(), R = kind ? rest : home; if (!S || !(q >= 0)) return out;
        const w = (S[0][0] + R[0]() * S[0][1]) * houses / RM, dp = (S[1][0] + R[1]() * S[1][1]) / RM, h = S[2][0] + R[2]() * S[2][1], v = houses > 1 ? vary() : 0; p += w / 2; if (!(o + p + w + dp + h + e + v > -99)) return out;
        const b = { x: cx + nx * o + nz * p, z: cz + nz * o - nx * p, turn, w, dp, h, n: houses, kind, age: e & 7, hs: v & 3, ds: v >> 2, cut: q >> 4, corner: e >> 3 & 3, lane: e > 31 ? lane() : 0, more: !!(was && !g && kind && kind !== 2 && was.kind === kind && was.dp === dp && was.h === h && was.age === (e & 7) && w > 0.15) }; out.push(b); was = b; p += w / 2; } }
    return out;
  }

  // boxes: the landmarks' plans at their true size [x0, z0, x1, z1]: the rows of the records come up to them, where the rest keeps out of the avoid circles
  // env: { HOODS, BB, HT, hAt(i, x, z): the ground of place i at a point (without it: HT[i], a flat top), INFO, SUBD, REGS, proj, inTop(i, x, z), avoid: [[x, z, r], ...], strip: [[x, z], ...],
//   solid(x, z, r, first), dense(x, z): where the real buildings stand (first: only those an area's list has first), and the part of town where every building is real (js/map3d/real.js; both or neither);
//   planted(x, z): the part of that which keeps the trees of the made-up blocks, clear of the real buildings by their whole width, though not their houses (the Las Vegas Strip); paved(x, z): where such a tree would stand on a street the map does not draw }
  // Street data is built offline. Index by the block centre so each face is emitted once.
  const avenues = HSTEPS && window.Worker && window.M3D.garden && window.M3D.avenues;
  const city = avenues && window.M3D.garden;
  const byChunk = new Map();
  if (avenues) for (const xy of avenues.quads) {
    const q=xy.slice(0,8).map((n,i)=>n/10000+(i%2?avenues.top:avenues.left));
    q.wide=xy[8]||0;
    const x=(q[0]+q[2]+q[4]+q[6])/4, z=(q[1]+q[3]+q[5]+q[7])/4;
    const key=Math.floor(x/CS)*65536+Math.floor(z/CS);
    if (!byChunk.has(key)) byChunk.set(key,[]);
    byChunk.get(key).push(q);
  }
  function make(env) {
    const { HOODS, BB, HT, proj } = env, INFO = env.INFO || {}, SUBD = env.SUBD || {}, REGS = env.REGS || {};
    const hAt = env.hAt || (i => HT[i]), byAt = env.stood ? (i, x, z) => { const y = hAt(i, x, z), q = env.stood(x, z, y); return q == null ? y : q; } : hAt;   // (byAt: for the records' buildings, on a beach its surface, js/map3d/coast.js stood)
    // San Francisco's ground as it is drawn (js/map3d.js drawn; null without it, ?m3d-seat=old), else y
    const onG = env.drawn ? (x, z, y) => env.drawn.plain(x, z) ? y : env.drawn.or(x, z, y) : (x, z, y) => y;
    // How a house or a terrace lies on it: [the height at its middle, how it rises along the terrace, how much higher it is at its front than at its middle, the most any point of its foot is off that], a plane laid through nine points of the foot, fifteen of a
    // long one, and set at the middle of the highest and the lowest of them, or where its middle is no more than SEAT_M off, or no more than SEAT_F of foundation shows (its walls go on down behind that, however far: gl). y, k, f: as it was reckoned from the
    // grid; it stays so where its middle is within SEAT_0 and no point more than SEAT_S off. lim: how steep a house may stand front to back
    const SEAT_0 = 0.3 / RM, SEAT_S = 1 / RM, SEAT_M = 0.8 / RM, SEAT_F = 1.5 / RM, SEAT_Q = 0.1 / RM, seatE = new Float64Array(15); let shows = Infinity;   // (shows: of a row seat leaves as it was, the most foundation at its middle and its four corners: foot)
    const seat = (i, x, z, c, s, dp, w, y, k, f, lim) => { const D = env.drawn, o = D.near(x, z); shows = Infinity; if (!o) return null; const nb = w > 0.16 ? 5 : 3, A = dp * 0.49, B = w * 0.49, e = w > 0.24 || dp > 0.24 ? Math.max(w, dp) / 2 - 0.1 : 0, ex = w > dp ? s * e : c * e, ez = w > dp ? c * e : -s * e, flat = o.plain && (!e || (D.plain(x + ex, z + ez) && D.plain(x - ex, z - ez)));
      const at = flat ? (X, Z) => hAt(i, X, Z) : e || o.split ? D : (X, Z) => D.on(o, X, Z), mid = at(x, z); if (mid == null || mid < y - D.DEEP) return null;   // (nor down a crack between two places' pieces: js/map3d.js drawn)
      if (Math.abs(mid - y) <= SEAT_0) { let p = 0, m = y - mid; for (; p < 4; p++) { const a = p & 1 ? A : -A, b = p & 2 ? B : -B, g = at(x + a * c + b * s, z - a * s + b * c); if (g == null) return null; const e = g - y - k * b - (p & 1 ? f : -f) * 0.98; if (Math.abs(e) > SEAT_S) break; if (-e > m) m = -e; } if (p === 4) { shows = m; return null; } }   // (most of them: its middle and its four corners lie as they should)
      let n = 0, sa = 0, sb = 0, bb = 0; for (let p = -1; p < 2; p++) for (let q = 0; q < nb; q++) { const a = p * A, b = (q * 2 / (nb - 1) - 1) * B, g = at(x + a * c + b * s, z - a * s + b * c); if (g == null) return null; seatE[n++] = g; sa += p * g; sb += b * g; bb += b * b; }
      const lie = (K, F) => { let lo = Infinity, hi = -Infinity; for (let p = -1, m = 0; p < 2; p++) for (let q = 0; q < nb; q++, m++) { const e = seatE[m] - K * (q * 2 / (nb - 1) - 1) * B - F * p * 0.98; if (e < lo) lo = e; if (e > hi) hi = e; }
        const Y = clamp(Math.min((lo + hi) / 2, lo + SEAT_F), mid - SEAT_M, mid + SEAT_M); return [Y, K, F, Math.max(hi - Y, Y - lo)]; };
      const L = Math.max(Math.abs(f), lim), Q = lie(sb / bb, clamp(sa / (2 * nb * 0.98), -L, L)); if (Q[3] <= SEAT_F) return Q; const O = lie(k, f); O[3] = Math.max(O[3], Q[3]); return O; };   // (no plane lies on it, as where one place's lip stands over the next one's ground: it keeps the slope it had, that of the hill)
    // (FIX3) the same, looked at once more all round its foot, at sixteen points, not nine: [height, along, front, the most it is off, the most foundation that shows, that foundation at its four corners]. Where more shows than SEAT_F it is let down as far as SEAT_M allows, unless that would bury its front.
    // The corners (back and front of its first end, back and front of its last): each 0 to 7 in steps of BASE_S, as one number, every point counted with the corners it is nearest to
    const BASE_S = 0.75 / RM, sitE = [0, 0, 0, 0], sit = (i, x, z, c, s, dp, w, y, k, f, lim) => { const q = seat(i, x, z, c, s, dp, w, y, k, f, lim); if (!q) return null; const mid = env.drawn(x, z); let up = 0, dug = 0; sitE.fill(0);
      for (let p = -2; p < 3; p++) for (let o = -2; o < 3; o++) { if (Math.abs(p) < 2 && Math.abs(o) < 2) continue; const a = p * dp / 4, b = o * w / 4, g = env.drawn(x + a * c + b * s, z - a * s + b * c); if (g == null) continue; const d = q[0] + q[1] * b + q[2] * p / 2 - g; if (d > up) up = d; if (p > 1 && -d > dug) dug = -d;
        for (let e = 0; e < 4; e++) if (p * (e & 1 ? 1 : -1) >= 0 && o * (e & 2 ? 1 : -1) >= 0 && d > sitE[e]) sitE[e] = d; }
      const dn = up > SEAT_F && mid != null ? Math.min(up - SEAT_F, Math.max(0, q[0] - mid + SEAT_M), dug > 2 * SEAT_F ? 1 : Math.max(0, SEAT_F - dug)) : 0;
      return [q[0] - dn, q[1], q[2], Math.max(q[3], up - dn), up - dn, sitE.reduce((m, d, e) => m + clamp(Math.round((d - dn) / BASE_S), 0, 7) * (1 << (3 * e)), 0)]; };
    // (G3) a row that seat leaves as it was: the most foundation that shows at those sixteen points, and its corners' number, as sit has them. Asked only where seat's own five points show more than SEAT_Q: of the city's 61,000 such rows five stand on more than SEAT_F, the least of them with 0.26 m there
    const foot = (x, z, c, s, dp, w, y, k, f) => { let up = 0; sitE.fill(0);
      for (let p = -2; p < 3; p++) for (let o = -2; o < 3; o++) { if (Math.abs(p) < 2 && Math.abs(o) < 2) continue; const a = p * dp / 4, b = o * w / 4, g = env.drawn(x + a * c + b * s, z - a * s + b * c); if (g == null) continue; const d = y + k * b + f * p / 2 - g; if (d > env.drawn.DEEP) continue; if (d > up) up = d;
        for (let e = 0; e < 4; e++) if (p * (e & 1 ? 1 : -1) >= 0 && o * (e & 2 ? 1 : -1) >= 0 && d > sitE[e]) sitE[e] = d; }
      return [up, sitE.reduce((m, d, e) => m + clamp(Math.round(d / BASE_S), 0, 7) * (1 << (3 * e)), 0)]; };
    const cores = CORES.map(c => { const p = proj([c[0], c[1]]); return [p[0], p[1], c[2], c[3]]; }), strip = env.strip || [];
    // how tall things stand at a point: 0 at the edge of town, 1 in the middle of downtown
    function core(x, z) {
      let d = 0; for (const c of cores) { const r = Math.hypot(x - c[0], z - c[1]); if (r < c[2]) { const f = 1 - r / c[2]; d = Math.max(d, f * f * (3 - 2 * f) * c[3]); } }
      for (const p of strip) { const r = Math.hypot(x - p[0], z - p[1]); if (r < 3.4) d = Math.max(d, (1 - r / 3.4) * 0.5); }
      return d;
    }
    // the avoid circles, on a coarse grid
    const AV = new Map(), ak = (i, j) => i * 4096 + j;
    for (const a of env.avoid || []) { const r = a[2]; for (let i = Math.floor((a[0] - r) / 4); i <= Math.floor((a[0] + r) / 4); i++) for (let j = Math.floor((a[1] - r) / 4); j <= Math.floor((a[1] + r) / 4); j++) { const k = ak(i, j); if (!AV.has(k)) AV.set(k, []); AV.get(k).push(a); } }
    const blocked = (x, z, r) => { const l = AV.get(ak(Math.floor(x / 4), Math.floor(z / 4))); if (!l) return false; for (const a of l) { const dx = x - a[0], dz = z - a[1], rr = a[2] + r; if (dx * dx + dz * dz < rr * rr) return true; } return false; };

    // ---- a place's plan, made the first time a chunk needs it ----
    const plans = [], plansH = [];
    function plan(i, hs) {
      hs = hs || ''; const PL = hs ? plansH : plans; if (PL[i]) return PL[i];
      const h = HOODS[i], info = INFO[h.name] || {}, tags = info.tags || [], away = !!(REGS[h.region] && REGS[h.region].away), sf = h.region === 'sf', seed = hash(h.name), R = rng(seed);
      const P = { i, seed, kind: PARK.includes(h.name) ? 'park' : WILD.includes(h.name) ? 'wild' : 'built', parks: [], ox: h.cx, oz: h.cy, y: HT[i] };
      const deg = sf ? (TURN[h.name] != null ? TURN[h.name] : 9) : away ? 0 : [0, 0, 12, -20, 33, 45, -8, 24][Math.floor(R() * 8)], a = deg * Math.PI / 180; P.a = a; P.c = Math.cos(a); P.s = Math.sin(a);
      const city = sf || away, dense = tags.includes('dense') || info.vibe === 'buzz', leafy = info.vibe === 'green' || tags.includes('parks'), hilly = info.vibe === 'hills';
      // the block (bw across its two rows of lots, bh along them), the street, the lots and what stands on them
      if (away) Object.assign(P, { bw: 1.8, bh: 2.5, st: 0.4, dp: 0.6, lw0: 0.55, lw1: 1.15, h0: 0.1, h1: 0.26, roof: 0, keep: 0.84, gap: 0.1, green: 0.75, big: 0.22 }, window.M3D.lvFix ? { yard: 0.42, tr: 0.5 } : null);
      else if (city && dense) Object.assign(P, { bw: 1.3, bh: 2.3, st: 0.3, dp: 0.44, lw0: 0.34, lw1: 0.7, h0: 0.17, h1: 0.34, roof: 0, keep: 0.94, gap: 0.02, green: 0.12, big: 0.1 });
      else if (city) Object.assign(P, { bw: 1.22, bh: 2.3, st: 0.3, dp: 0.36, lw0: 0.3, lw1: 0.52, h0: 0.11, h1: 0.18, roof: 0.4, keep: 0.93, gap: 0.03, green: leafy ? 0.5 : hilly ? 0.35 : 0.22, big: 0.04 });
      else if (dense) Object.assign(P, { bw: 1.9, bh: 3.0, st: 0.42, dp: 0.56, lw0: 0.5, lw1: 1.0, h0: 0.14, h1: 0.3, roof: 0, keep: 0.8, gap: 0.08, green: 0.3, big: 0.12 });
      else Object.assign(P, { bw: 2.0, bh: 3.2, st: 0.44, dp: 0.5, lw0: 0.46, lw1: 0.8, h0: 0.1, h1: 0.16, roof: 0.42, keep: leafy || hilly ? 0.6 : 0.74, gap: 0.12, green: leafy ? 0.8 : hilly ? 0.6 : 0.4, big: 0.04 });
      { const hh = Math.pow(HXS, P.roof > 0 ? HE : HE / 2); P.h0 *= hh; P.h1 *= hh; P.hk = hh; }
      if (R() < 0.5 && TURN[h.name] == null) { const t = P.bw; P.bw = P.bh; P.bh = t; P.flip = true; }   // some grids run the other way
      // the parks inside it: the sections named after one
      for (const s of SUBD[h.name] || []) { const r = sf ? POCKET[s.name] : POCKET_RE.test(s.name) ? 2.4 : 0; if (r) { const p = proj([s.lon, s.lat]); P.parks.push([p[0], p[1], r]); } }
      // its sections' seeds: the lines between sections (drawn on the block's top) run along a street kept clear of buildings
      P.seeds = (SUBD[h.name] || []).map(s => proj([s.lon, s.lat])); if (P.seeds.length < 2) P.seeds = null;
      P.bay = sf && VICT.includes(h.name) ? 1 : sf && ROWS.includes(h.name) ? 2 : 0;
      // the houses' steps (look a): d, the city's houses stand shoulder to shoulder, the gable to the street, and outside it apart in yards; e, a city lot and house nearer life
      if (hs.includes('d')) { if (sf) Object.assign(P, { gap: 0.006, keep: Math.max(P.keep, 0.97), row: 1 }); else if (!city) Object.assign(P, { gap: P.gap + 0.08, keep: P.keep * 0.92, dp: P.dp * 0.82 }); }
      if (hs.includes('e') && sf && !dense) Object.assign(P, { lw0: 0.25, lw1: 0.42, dp: 0.27, yard: 0.7 });
      return PL[i] = P;
    }

    // ---- rows of houses ----
    // One chunk's terraces: out, where they go; free(P, x, z, r, rr), whether a point has room for something r across (rr: and as far from a road); tree, as chunk's; places: the plans of the city's places round this chunk; beside: all places round it
    function rower(out, free, tree, places, beside, everywhere = places, ox = 0, oz = 0, calm = null) {
      const proved0 = rowsIn(), near = [];   // the rows of this chunk as boxes in plan [x, z, cos, sin, half depth, half width]
      const yard = [];   // the containers and trucks put down so far [x, z, their shed]
      let proved = false, loose = false, adrift = false, shut = null; const stood = new Map(), cellsOf = (x, z, r, f) => { for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(z - r); b <= z + r; b++) if (f(a * 65536 + b)) return true; return false; };   // the terraces put down so far, as near's, by the unit squares they reach
      // whether a terrace would run more than some 5 m into one that stands (proved: the records' own rows, looked at when they were packed)
      const into = (x, z, c, s, a, b) => !proved && cellsOf(x, z, Math.hypot(a, b), k => { for (const q of stood.get(k) || []) { const dx = x - q[0], dz = z - q[1], far = a + b + q[4] + q[5]; if (Math.abs(dx) > far || Math.abs(dz) > far) continue; const u = Math.abs(c * q[2] + s * q[3]), v = Math.abs(s * q[2] - c * q[3]), D = 0.035;
        if (Math.abs(dx * c - dz * s) < a + q[4] * u + q[5] * v - D && Math.abs(dx * s + dz * c) < b + q[4] * v + q[5] * u - D && Math.abs(dx * q[2] - dz * q[3]) < q[4] + a * u + b * v - D && Math.abs(dx * q[3] + dz * q[2]) < q[5] + a * v + b * u - D) return true; } return false; });
      // room for a thing that lies behind a row or in a yard: in no row, nor on the pavement before one
      const GN = 28, head = new Int32Array(proved0 ? 14 * 14 : 0).fill(-1); let rest = null, item = null; const clear = (x, z, r, own, f = 0.1) => { if (!proved) { for (const q of near) if (q !== own && inRow(q, x, z, r, f)) return false; return true; }
        const i = Math.floor(x - ox), j = Math.floor(z - oz), at = i < 0 || j < 0 || i >= 14 || j >= 14 ? -1 : head[i * 14 + j]; for (let k = at; k >= 0; k = rest[k]) { const q = near[item[k]], dx = x - q[0], dz = z - q[1], R = q[6] + r + 0.1; if (dx * dx + dz * dz < R * R && q !== own && inRow(q, x, z, r, f)) return false; } return true; };   // (head, rest, item: known's lists of the boxes on each unit square from (ox, oz))
      const inRow = (q, x, z, r, f = 0.1) => { const dx = x - q[0], dz = z - q[1], a = dx * q[2] - dz * q[3], b = dx * q[3] + dz * q[2]; return Math.abs(b) < q[5] + r && a > -q[4] - r && a < q[4] + f + r; };
      // the terrace round (x, z), its front turned to (c, -s): false where the ground is too steep across it
      function put(P, x, z, turn, dp, w, n, kind, rise, tint, l, r, vary = 0, extra = 0) {   // (l, r: the ground at its two ends, where it is known)
        const c = Math.cos(turn), s = Math.sin(turn), i = P.i; let gAt = proved ? byAt : hAt, f = 0;
        for (;;) { if (l === undefined) { l = gAt(i, x - s * w / 2, z - c * w / 2); r = gAt(i, x + s * w / 2, z + c * w / 2); }
          f = (gAt(i, x + c * dp / 2, z - s * dp / 2) - gAt(i, x - c * dp / 2, z + s * dp / 2)) / 2;
          if (!(Math.abs(f) > Math.max(rise * 0.72, 0.05) || (kind > 2 && kind < 6 && (Math.abs(f) > rise * 0.3 || Math.abs(r - l) > rise * 0.7)))) break;
          if (gAt === hAt) return false; gAt = hAt; l = undefined; }   // (too steep on the beach's surface: on the place's own height, as elsewhere)
        const set = (x, z, w, n, y, k, f, tint, extra) => {
          if (env.drawn && HOODS[i].region === 'sf') { const q = seat(i, x, z, c, s, dp, w, y, k, f, Math.max(rise * 0.72, 0.05));
            // (a row, or a long building of flats, that would stand on more foundation than that, or as deep in the ground: in two halves, each on its own level, as the rows beside it step down a hill)
            if (q && q[3] > SEAT_F && n > 1 && (!isFlat(kind) || w >= 0.15)) { const a = n >> 1, h = w / n, u = (n - a) * h / 2, v = a * h / 2; set(x - u * s, z - u * c, a * h, a, y - u * k, k, f, tint, extra & ~2); set(x + v * s, z + v * c, (n - a) * h, n - a, y + v * k, k, f, isFlat(kind) ? tint : (tint + 0.37) % 1, extra & ~1); return; }
            if (q) { y = q[0]; k = q[1]; f = q[2]; } }
          out.push(x, y, z, turn, dp, rise, w, k, i, n - 1 + 8 * kind + 128 * vary + Math.floor(clamp(tint, 0, 0.999) * 1020) / 1024, 0, f, extra); };
        // the same, FIX3. d, va: its depth and what varies in it, where it has been cut across; j0: the number of its first house in the row it was split from, so each house keeps the colour and the looks it had there. Besides a row's halves (as above) the narrow
        // buildings of flats are halved too, and what no such cut brings level is cut across, the front of it on one level and the back on another, where that leaves less foundation (at: how much a piece would stand on; one with no drawn ground under its middle, or a crack, is no better). What still stands on more than SEAT_F says so to the shader (extra: j0 from 256 up, sit's corners from 2048)
        const set3 = (x, z, w, n, y, k, f, extra, d, va, j0) => { let base = 0;
          if (env.drawn && HOODS[i].region === 'sf') { const lim = Math.max(rise * 0.72, 0.05), at = (X, Z, W, D, Y, F) => { const q = sit(i, X, Z, c, s, D, W, Y, k, F, lim); if (q) return q[4]; const g = env.drawn(X, Z); return g == null || g < Y - env.drawn.DEEP ? Infinity : 0; }, q = sit(i, x, z, c, s, d, w, y, k, f, lim);
            if (q && q[3] > SEAT_F) { const one = isFlat(kind), a = n >> 1, h = w / n, u = (n - a) * h / 2, v = a * h / 2, e = d / 4, X = x + e * c, Z = z - e * s, XB = x - e * c, ZB = z + e * s, bad = q[4] > SEAT_F;
              const along = n < 2 ? Infinity : !one || w >= 0.15 ? 0 : bad ? Math.max(at(x - u * s, z - u * c, a * h, d, y - u * k, f), at(x + v * s, z + v * c, (n - a) * h, d, y + v * k, f)) : Infinity, across = along && bad && d === dp && d >= 0.07 && extra < 32 && !(kind > 2 && kind < 6) ? Math.max(at(X, Z, w, d / 2, y + f / 2, f / 2), at(XB, ZB, w, d / 2, y - f / 2, f / 2)) : Infinity, less = Math.min(along, across);
              if (!along || less < q[4] - 0.3 / RM) { if (along <= across) { set3(x - u * s, z - u * c, a * h, a, y - u * k, k, f, extra & ~2, d, va, j0); set3(x + v * s, z + v * c, (n - a) * h, n - a, y + v * k, k, f, extra & ~1, d, va, one ? 0 : j0 + a); }
                else { const dc = va >> 3 & 3; set3(X, Z, w, n, y + f / 2, k, f / 2, extra & ~12, d / 2, dc < 3 ? va - 8 * dc : va, j0); set3(XB, ZB, w, n, y - f / 2, k, f / 2, extra & ~3, d / 2, va, j0); } return; }
              if (bad) base = q[5]; }
            if (q) { y = q[0]; k = q[1]; f = q[2]; } else if (G3 && shows > SEAT_Q) { const u = foot(x, z, c, s, d, w, y, k, f); if (u[0] > SEAT_F) base = u[1]; } }
          out.push(x, y, z, turn, d, rise, w, k, i, n - 1 + 8 * kind + 128 * va + Math.floor(clamp(tint, 0, 0.999) * 1020) / 1024, 0, f, extra + 256 * j0 + 2048 * base); };
        if (FIX3) set3(x, z, w, n, (l + r) / 2, (r - l) / w, f, extra, dp, vary, 0); else set(x, z, w, n, (l + r) / 2, (r - l) / w, f, tint, extra); return true;
      }
      // a house's own ground: its four corners on the place. A corner may stand a few metres out on the rounded edge of the place's top, hardly lower there: a street between
      // two places is where their blocks end, and the rows along it end just there; without this those blocks stood half empty
      const room = (P, x, z, c, s, dp, w) => { const i = P.i, A = dp / 2 - 0.03, B = w / 2 - Math.min(0.02, w * 0.2);
        for (const a of [-A, A]) for (const b of [-B, B]) if (!env.inTop(i, x + a * c + b * s, z - a * s + b * c)) return false;
        return true; };
      // the same, quickly: squares of a unit, or where one is not whole of half a unit, that lie wholly on one place's top (their corners and middle do), worked out where they are asked for. where(x, z): that place's number, -1 where the square is not whole
      const whole = new Int16Array(proved0 ? 14 * 14 : 0).fill(-2), half = new Int16Array(proved0 ? GN * GN : 0).fill(-2); let lastQ = null;   // (-2: not asked yet)
      const wholeAt = (M, n, L, x0, z0) => { const i = Math.floor((x0 - ox) / L), j = Math.floor((z0 - oz) / L); if (i < 0 || j < 0 || i >= n || j >= n) return -1; const k = i * n + j; if (M[k] > -2) return M[k]; const x = ox + (i + 0.5) * L, z = oz + (j + 0.5) * L, h = L / 2, q = lastQ && env.inTop(lastQ.i, x, z) ? lastQ : everywhere().find(q => q !== lastQ && env.inTop(q.i, x, z));
        if (q) lastQ = q; return M[k] = q && env.inTop(q.i, x - h, z - h) && env.inTop(q.i, x + h, z - h) && env.inTop(q.i, x - h, z + h) && env.inTop(q.i, x + h, z + h) ? q.i : -1; };
      const where = (x, z) => { const v = wholeAt(whole, 14, 1, x, z); return v >= 0 ? v : wholeAt(half, GN, 0.5, x, z); };
      const within = (P, x, z, c, s, dp, w) => { for (const a of [-dp / 2, dp / 2]) for (const b of [-w / 2, w / 2]) if (where(x + a * c + b * s, z - a * s + b * c) !== P.i) return null; return P; };
      // at the edge of a place's top, where a street is the line between two places and both tops end short of it: every corner within a step of a top, and another place's top across that street (its outer edge, over the water, has none)
      const by = (X, Z, P) => { const w = proved ? where(X, Z) : -1; return (w >= 0 && !(P && w === P.i)) || (proved ? beside() : places()).some(O => O !== P && X > BB[O.i][0] - 0.2 && X < BB[O.i][2] + 0.2 && Z > BB[O.i][1] - 0.2 && Z < BB[O.i][3] + 0.2 && (env.inTop(O.i, X, Z) || env.inTop(O.i, X + 0.2, Z) || env.inTop(O.i, X - 0.2, Z) || env.inTop(O.i, X, Z + 0.2) || env.inTop(O.i, X, Z - 0.2))); };
      const bridge = (P, x, z, c, s, dp, w) => { for (const a of [-dp / 2, dp / 2]) for (const b of [-w / 2, w / 2]) if (!by(x + a * c + b * s, z - a * s + b * c)) return false;
        return [[dp / 2 + 0.25, 0], [-dp / 2 - 0.25, 0], [0, w / 2 + 0.25], [0, -w / 2 - 0.25]].some(([a, b]) => by(x + a * c + b * s, z - a * s + b * c, P)); };
      const apart = (P, x, z, c, s, dp, w, road) => { const r = Math.min(w, dp) * 0.5, long = proved && w > dp, e = (long ? w : dp) / 2 - r, m = proved ? Math.ceil(e / r - 0.01) : e > r ? 1 : 0;   // (nothing real, no park, landmark or road in it: circles as wide as it is, along it)
        if (!m) { for (const a of [-e, e]) if (!free(P, x + (long ? a * s : a * c), z + (long ? a * c : -a * s), r, road ? 0.02 : r)) return false; return true; }
        for (let k = -m; k <= m; k++) { const a = e * k / m; if (!free(P, x + (long ? a * s : a * c), z + (long ? a * c : -a * s), r, road ? 0.02 : r)) return false; } return true; };
      // A box of the records that stands on a freeway's edge by a corner or a wall, anywhere along it (the map draws the roadway wider than it is): cut back from that side, as little as clears it, a third at most
      const way = (x, z, r) => (proved && env.rowRoad ? env.rowRoad : env.road)(x, z, r);   // (the records' own buildings may stand on a beach's margin, where made-up ones do not: js/map3d/coast.js wet)
      const onRoad = (x, z, c, s, dp, wd, e = -0.0305) => { const a = Math.max(2, Math.ceil(dp / 0.02)), b = Math.max(2, Math.ceil(wd / 0.02)); for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j += i === 0 || i === a ? 1 : b) { const u = (i / a - 0.5) * dp, v = (j / b - 0.5) * wd; if (way(x + u * c + v * s, z - u * s + v * c, e)) return true; } return false; };
      const offRoad = (x, z, c, s, dp, wd) => { if (!env.road || !way(x, z, Math.hypot(dp, wd) / 2) || !onRoad(x, z, c, s, dp, wd)) return null;
        for (let f = 0.04; f < 0.35; f += 0.04) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + a * f * dp / 2 * c + b * f * wd / 2 * s, Z = z - a * f * dp / 2 * s + b * f * wd / 2 * c, D = a ? dp * (1 - f) : dp, L = b ? wd * (1 - f) : wd; if (!onRoad(X, Z, c, s, D, L)) return [X, Z, D, L]; } return null; };
      // (STEEP) How a piece of a house lies on the ground as it is drawn, asked at 25 points of its foot, its rim's among them: [the height at its middle, how it rises along the street, how much higher its front is, the most foundation that shows, how much of its wall the hill hides
      // at its highest corner]. null: no ground there, or none that a plane lies on with no more than LAY_D of ground over the piece's foot and LAY_F of foundation under it
      // (SHUT: three sheds that a motorway's bank of earth lies over, made later than the houses, and four buildings that reach 1 to 2 m over the painted edge of a street, drawn wider than life: neither can be asked for here. Each by the middle of its record's box, before anything is cut off it: shutAt, asked once a record; the third number, how far along a row of several the one house is)
      const SHUT = [[448.133, 861.772], [437.872, 877.974], [437.841, 877.930], [440.408, 883.972], [418.387, 895.923], [394.631, 841.779], [386.151, 859.172, -0.054]], shutAt = b => STEEP && SHUT.find(q => Math.abs(q[0] - b[0]) + Math.abs(q[1] - b[1]) < 0.01), LAY_D = 0.95 / RM, LAY_F = 2.9 / RM, layE = new Float64Array(25), lay = (i, x, z, c, s, dp, w) => { let sa = 0, sb = 0, m = 0, lo = Infinity, hi = -Infinity;
        for (let p = -2, n = 0; p < 3; p++) for (let o = -2; o < 3; o++, n++) { const g = env.drawn(x + p * dp / 4 * c + o * w / 4 * s, z - p * dp / 4 * s + o * w / 4 * c); if (g == null) return null; layE[n] = g; m += g / 25; sa += p * g / 25; sb += o * g / 25; }
        for (let p = -2, n = 0; p < 3; p++) for (let o = -2; o < 3; o++, n++) { const e = layE[n] - (sa * p + sb * o) / 2; if (e < lo) lo = e; if (e > hi) hi = e; }
        if (hi - lo > LAY_D + LAY_F || Math.abs(m - hAt(i, x, z)) > LAY_H) return null; const y = Math.max(Math.min((lo + hi) / 2, lo + SEAT_F), hi - LAY_D); return [y, sb * 2 / w, sa, y - lo, Math.abs(sa) + Math.abs(sb)]; }, LAY_H = 8 / RM;   // (LAY_H: not down in the groove between two places)
      // (KERB: and of the pavement beside a road, 3 m of it more than a house that stands already has; cut back to it: clip, as offRoad does, but only from a side where a third off would clear it, and no more than a third in all with what offRoad took, left being what that left of the house's own share of its record)
      const KERB = -0.01, SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]], clip = (x, z, c, s, dp, w, left) => { const by = (f, [a, b]) => { const X = x + a * f * dp / 2 * c + b * f * w / 2 * s, Z = z - a * f * dp / 2 * s + b * f * w / 2 * c, D = a ? dp * (1 - f) : dp, L = b ? w * (1 - f) : w; return onRoad(X, Z, c, s, D, L, KERB) ? null : [X, Z, D, L, a ? D : L]; };
        const l = SIDES.filter(q => by(0.32, q)); for (let f = 0.04; l.length && left * (1 - f) > 2 / 3; f += 0.04) for (const q of l) { const o = by(f, q); if (o && o[4] >= 0.035) return o; } return null; };
      // whether a box stands clear of all that is drawn: the real buildings, the roadways and the water (their edge has been asked for: here only a pond or a yard inside it), a landmark's own model (not the square round it; the square where the model is drawn larger than it is, ?m3d-scale=big)
      const open = (x, z, c, s, dp, w) => { const a = Math.ceil(dp / 0.014), b = Math.ceil(w / 0.014);
        for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const u = (i / a - 0.5) * dp, v = (j / b - 0.5) * w, X = x + u * c + v * s, Z = z - u * s + v * c; if ((env.built && env.built(X, Z, 0.007)) || (i % 4 === 2 && j % 4 === 2 && way(X, Z, KERB))) return false; } return !(env.model ? env.model(x, z, c, s, dp, w) : (env.boxes || []).some(b => boxMeet(x, z, c, s, dp / 2, w / 2, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 1, 0, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2))); };
      const CUTS = []; for (let a = 1; a < 7; a++) for (let b = 1; b < 9; b++) CUTS.push([a, b]); CUTS.sort((p, q) => p[0] * p[1] - q[0] * q[1] || p[0] - q[0]);   // (front from back, along the street: the fewest pieces first)
      // the house itself, whole or cut front from back (a shed or flats along the street too) into as few pieces as stand well, each under a roof of its own: no more than SEAT_F of foundation and half its wall in the hill; where no cut does that, within lay's limits and the slope any house may stand on. false: not even so (a cliff)
      function stepped(P, x, z, turn, dp, w, n, kind, rise, tint, vary, extra, sure, left) { const c = Math.cos(turn), s = Math.sin(turn), i = P.i, long = isFlat(kind) || kind === 3 ? 8 : 1; if (!env.drawn || (shut && (shut.length < 3 || Math.abs((x - shut[0]) * s + (z - shut[1]) * c - shut[2]) < 0.027))) return false; if (!sure) { if (adrift && env.built && env.built(x, z, 0.007)) return false; if (way(x, z, Math.hypot(dp, w) / 2) && onRoad(x, z, c, s, dp, w, KERB)) { const o = !way(x, z, KERB) && clip(x, z, c, s, dp, w, left); if (!o) return false; [x, z, dp, w] = o; } if (!open(x, z, c, s, dp, w)) return false; } let best = null;
        for (const [a, b] of CUTS) { const D = dp / a, W = w / b; if (b > long || (a > 1 && D < 0.035) || (b > 1 && W < 0.035)) continue; const L = []; let good = true;
          for (let q = 0; q < a * b; q++) { const u = ((Math.floor(q / b) + 0.5) / a - 0.5) * dp, v = ((q % b + 0.5) / b - 0.5) * w, l = lay(i, x + u * c + v * s, z - u * s + v * c, c, s, D, W); if (!l || l[4] > rise * 0.72 || (best && (l[3] > SEAT_F || l[4] > rise * 0.5))) break; if (l[3] > SEAT_F || l[4] > rise * 0.5) good = false; L.push([u, v, l]); }
          if (L.length < a * b) continue; best = { a, b, D, W, L }; if (good) break; }
        if (!best) return false; const { a, b, D, W, L } = best, dc = vary >> 3 & 3, va = a > 1 && dc < 3 ? vary - 8 * dc : vary, m = Math.max(1, Math.round(n / b));
        L.forEach(([u, v, l], q) => { const X = x + u * c + v * s, Z = z - u * s + v * c, base = FIX3 && l[3] > SEAT_F ? foot(X, Z, c, s, D, W, l[0], l[1], l[2])[1] : 0; let e = extra; if (e < CIVIC) { if (Math.floor(q / b) < a - 1) e &= ~3; if (q >= b) e &= ~12; if (q % b) e &= ~1; if (q % b < b - 1) e &= ~2; }   // (a public building's number is its look: every piece in the same paint)
          out.push(X, l[0], Z, turn, D, rise, W, l[1], i, m - 1 + 8 * kind + 128 * va + Math.floor(clamp(tint, 0, 0.999) * 1020) / 1024, 0, l[2], e + 2048 * base); }); return true; }
      // a terrace of n houses, all of them where nothing is in the way; else its halves, down to a house at a time. sure: that nothing real, no park and no road is near is known already
      function stand(P, x, z, turn, dp, wd, n, kind, rise, tint, vary, road, sure, extra = 0, left = 1) {
        const c = Math.cos(turn), s = Math.sin(turn), off = proved && !adrift && !(STEEP && calm && Math.hypot(dp, wd) < 0.48 && calm(x, z)) ? offRoad(x, z, c, s, dp, wd) : null; if (off) { left *= off[2] * off[3] / (dp * wd); [x, z, dp, wd] = off; }   // (calm: no road within reach, asked once for all the houses on a square)
        const gAt = proved ? byAt : hAt, l = gAt(P.i, x - s * wd / 2, z - c * wd / 2), h = gAt(P.i, x + s * wd / 2, z + c * wd / 2), one = n < 2 || (isFlat(kind) && wd < 0.15), hit = !proved && into(x, z, c, s, dp / 2, wd / 2);   // (flats are one building, but where a long one is stopped by something a part of it stands)
        if (!sure && !adrift) { const m = Math.ceil(wd / 0.16), r = Math.hypot(dp, wd / m) / 2, half = Math.hypot(dp, wd) / 2; sure = half < 0.24 && free(P, x, z, half, road && !proved ? 0.02 : half); if (!sure) { if (STEEP && one && proved && env.built && env.built(x, z, 0.007)) return; sure = true; for (let q = 0; q < m && sure; q++) { const u = ((q + 0.5) / m - 0.5) * wd; sure = free(P, x + u * s, z + u * c, r, road ? 0.02 : r); } }
          if (!sure && one) sure = apart(P, x, z, c, s, dp, wd, road);
          if (sure && proved && env.road && (half >= 0.24 || !calm(x, z)) && way(x, z, half)) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (way(x + u * dp / 2 * c + v * wd / 2 * s, z - u * dp / 2 * s + v * wd / 2 * c, -0.034)) { sure = false; break; } }   // (nor a corner or the middle of a wall on a freeway itself: as real.js settle has it)
        const on = !sure || hit || adrift ? null : (proved && within(P, x, z, c, s, dp, wd)) || room(P, x, z, c, s, dp, wd) || bridge(P, x, z, c, s, dp, wd) ? P : one && (proved ? everywhere() : places()).find(q => q !== P && room(q, x, z, c, s, dp, wd)) || null;
        if (on && (one || isFlat(kind) || Math.abs(gAt(on.i, x, z) - (l + h) / 2) < 0.016) && put(on, x, z, turn, dp, wd, n, kind, rise, tint, on === P ? l : undefined, h, vary, extra)) { if (proved) return; const q = [x, z, c, s, dp / 2, wd / 2]; cellsOf(x, z, Math.hypot(dp, wd) / 2, k => { const l = stood.get(k); if (l) l.push(q); else stood.set(k, [q]); }); return; }
        if (one) { if (STEEP && proved && stepped(on || P, x, z, turn, dp, wd, n, kind, rise, tint, vary, extra, sure && !adrift, left)) return;
          if (on && kind !== 3 && !isFlat(kind) && vary < 24 && tint < 0.7 && extra < 32) tree(on, x, z, 0.05 + tint * 0.03, tint, true); return; }   // (a break on the slope)
        const a = n >> 1, w = wd / n; stand(P, x - (n - a) * w / 2 * s, z - (n - a) * w / 2 * c, turn, dp, a * w, a, kind, rise, tint, vary, road, sure, extra & ~2, left); stand(P, x + a * w / 2 * s, z + a * w / 2 * c, turn, dp, (n - a) * w, n - a, kind, rise, isFlat(kind) ? tint : (tint + 0.37) % 1, vary, road, sure, extra & ~1, left);
      }
      // a frontage: from (x, z), its left end at the middle of the depth, length w along (s, c); a row of houses all along it
      function row(P, x, z, turn, dp, w, kind, R, road) {
        const c = Math.cos(turn), s = Math.sin(turn), N = Math.max(1, Math.round(w / RHW[kind])), hw = w / N, seed = R();
        for (let k = 0; k < N;) { const left = N - k, n = left > RMAX ? (left < RMAX * 2 ? Math.ceil(left / 2) : RMAX) : left, t = (k + n / 2) * hw; stand(P, x + t * s, z + t * c, turn, dp, n * hw, n, kind, RRISE[kind] * (0.94 + 0.12 * seed), R(), 0, road); k += n; }
      }
      // One box of the records (rowRuns), as many houses or the one building it is, of its own age
      const UP = 1.25 * RKH / RM, HOMES = [0, 8, 1, 9, 10, 11, 2], FLATS = [6, 12, 7, 13, 14, 15, 7];   // (heights as every building of the map is drawn: 1.25 times life by default, land.js HX)
      const boxed = ([a, b, c, d]) => { const p = proj([a, d]), q = proj([c, b]); return [p[0], p[1], q[0], q[1]]; }, IN = (q, x, z) => x > q[0] && x < q[2] && z > q[1] && z < q[3], housing = HOUSING.map(boxed), post = boxed(POST);
      let last = 0; function real(r, P, R, a = false) { adrift = a; shut = shutAt(r.box);
        if (r.civic >= 0) { const c = Math.cos(r.turn), s = Math.sin(r.turn), along = r.w >= r.dp, X = r.x - r.dp / 2 * c, Z = r.z + r.dp / 2 * s, lake = env.lakeAt ? env.lakeAt(X, Z) : null;
          if (lake != null) { out.push(X, lake, Z, r.turn, r.dp, Math.min(r.h, 1) * UP, r.w, 0, P.i, 8 * 2, 0, 0, CIVIC); return; }   // (a public "building" in a lake: the boathouse's landing stage on Stow Lake, 26 by 11 m, a low deck on the water)
          stand(P, r.x - r.dp / 2 * c, r.z + r.dp / 2 * s, along ? r.turn + Math.PI / 2 : r.turn, along ? r.w : r.dp, along ? r.dp : r.w, 1, 2, r.h * UP, (r.civic + 0.5) / 9, 0, true, false, CIVIC + r.civic); return; }   // (its ridge along its longer side; every piece of one building in the same paint)
        const { x, z, turn, w, dp } = r, name = HOODS[P.i].name, X = x - dp / 2 * Math.cos(turn), Z = z + dp / 2 * Math.sin(turn), big = r.kind === 1 || r.kind === 4, grounds = r.kind === 5 || name === 'Presidio', estate = r.kind < 2 && housing.some(q => IN(q, x, z)); let tint = r.more ? (R(), last) : R(); last = tint;   // (more: the building before goes on in it, in the same paint)
        const look = estate ? (r.h < 13.5 && Math.min(w, dp) < 0.14 ? 2 : 0) : !grounds ? 0 : name === 'Presidio' || (name === 'Marina' && x > 425) ? (r.h < 17 ? 1 : 0) : r.h < 13.5 && Math.min(w, dp) < 0.14 && ESTATES.includes(name) ? 2 : 0, extra = r.corner + 4 * r.cut + (TILED.includes(name) ? 16 : 0) + 32 * look;
        if (look === 1) { const L = Math.max(w, dp) * RM, brick = L > 40 && L < 52 && r.h > 11.5 && IN(post, x, z); tint = (Math.floor(tint * 36) + 1 + (brick ? 0.58 : tint * 36 % 1 < 0.6 ? 0.1 + tint * 36 % 1 * 0.6 : 0.72 + (tint * 36 % 1 - 0.6) * 0.6) - 0.626) / 39.2 * 1024 / 1020 + 0.0005; }   // (its paint, as the shader reads it from the number: rgP, the fourth of them brick)
        if (look) { const along = w >= dp; stand(P, X, Z, along ? turn + Math.PI / 2 : turn, along ? w : dp, along ? dp : w, 1, 2, r.h * UP, tint, 0, true, false, extra); }   // (its gables at its short ends)
        else if (big || r.kind === 5) stand(P, X, Z, turn, dp, w, clamp(Math.round(w / (r.kind === 1 ? 0.045 : 0.06)), 1, RMAX), FLATS[r.age], r.h * UP, tint, 0, true, false, extra);
        else stand(P, X, Z, turn, dp, w, r.n, HOMES[r.age], r.h * UP, tint, r.kind === 2 ? 24 : r.n > 1 ? r.hs + (r.ds ? 16 : 0) + ((r.age < 2 || r.age > 5) && w / r.n < 0.074 ? 32 : 0) : 0, true, false, extra);
      }
      // the boxes of the chunk and of what it reaches (edge: those of the chunks round it that stand close by), before any is placed: they are clear of each other
      function known(runs, edge) { proved = true; near.length = 0; for (const r of runs) near.push(r.box); for (const b of edge) near.push(b); rest = new Int32Array(near.length * 9); item = new Int32Array(near.length * 9); let n = 0;
        for (let q = 0; q < near.length; q++) { const b = near[q], R = b[6] + 0.17, i0 = Math.max(0, Math.floor(b[0] - R - ox)), i1 = Math.min(13, Math.floor(b[0] + R - ox)), j0 = Math.max(0, Math.floor(b[1] - R - oz)), j1 = Math.min(13, Math.floor(b[1] + R - oz)); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 14 + j; rest[n] = head[k]; item[n] = q; head[k] = n++; } } }
      // industrial ground: a row's length in sheds, side by side, with containers and a truck in the yard behind where there is one
      function sheds({ x, z, turn, w, dp, h, lane, box: box0 }, P, R, a = false) { adrift = a; shut = shutAt(box0);   // (lane: a street right behind it: nothing put down there)
        const c = Math.cos(turn), s = Math.sin(turn), n = Math.max(1, Math.round(w / 0.26)), l = w / n;
        const box = (u, a, ln, wd, kind, tint) => { const X = x + u * s + a * c, Z = z + u * c - a * s; if (yard.some(q => Math.hypot(q[0] - X, q[1] - Z) < (q[2] === box0 ? 0.03 : 0.1)) || !clear(X, Z, ln * 0.6, box0) || (ROW_CLEAR && env.park && env.park(X, Z, 0, P.i))) return;
          if (!near.some(q => { const dx = X - q[0], dz = Z - q[1]; if (q[2] * c + q[3] * s > -0.7 || dx * dx + dz * dz > (q[6] + 0.8) * (q[6] + 0.8)) return false; const a = q[4] + dx * q[2] - dz * q[3]; return Math.abs(dx * q[3] + dz * q[2]) < q[5] && a < 0 && a > -0.6; })) return;   // (with another row's back beyond it: no street between)
           loose = true; const ok = apart(P, X, Z, c, s, ln, wd); loose = false; if (ok && room(P, X, Z, c, s, ln, wd) && put(P, X, Z, turn, ln, wd, 1, kind, (kind === 5 ? 0.026 : 0.022) * RKH, tint)) yard.push([X, Z, box0]); };
        for (let k = 0; k < n; k++) { const u = (k + 0.5) * l - w / 2, r3 = R(), tint = R(), wd = l - (n > 1 ? 0.012 : 0), X = x + u * s - dp / 2 * c, Z = z + u * c + dp / 2 * s, high = clamp(h * UP * (0.94 + 0.12 * r3), 0.03 * RKH, 0.2 * RKH); let ok = !proved && room(P, X, Z, c, s, dp, wd); const p1 = Math.ceil(dp / 0.09), q1 = Math.ceil(wd / 0.09);
          for (let p = 0; p < p1 && ok; p++) for (let q = 0; q < q1 && ok; q++) { const a = ((p + 0.5) / p1 - 0.5) * dp, b = ((q + 0.5) / q1 - 0.5) * wd; ok = free(P, X + a * c + b * s, Z - a * s + b * c, 0.045, 0.045); }
          if (ok) put(P, X, Z, turn, dp, wd, 1, 3, high, tint); else if (proved) stand(P, X, Z, turn, dp, wd, 1, 3, high, tint, 0, true, false);
          for (let q = 0; q < 4; q++) { const v = R(), v2 = R(); if (v < 0.45 && lane < 2) box(u + (q - 1.5) * 0.05 + (v2 - 0.5) * 0.012, -dp - 0.075, v < 0.1 ? 0.085 : 0.075, 0.02, v < 0.1 ? 5 : 4, v2); } }
      }
      return { near, row, real, known, sheds, clear, where, get loose() { return loose; } };   // (loose: a container or a truck is being placed, which no record has: it keeps off a beach's margin as all that is made up)
    }
    // a box of the records in plan [x, z, cos, sin, half depth, half width, half its diagonal]; those of a chunk that stand within EDGE of its sides, kept once it has been read: the chunk beside it asks for them; and whether one that
    // stands in grounds of its own is within r of a point (the parks' trees ask, js/map3d/parks.js)
    const boxOf = r => { const c = Math.cos(r.turn), s = Math.sin(r.turn); return [r.x - c * r.dp / 2, r.z + s * r.dp / 2, c, s, r.dp / 2, r.w / 2, Math.hypot(r.dp, r.w) / 2]; }, EDGE = 0.6, rims = new Map(), parkAt = new Map();
    const RD = window.M3D.rowData || {}, listOf = (name, k) => ROW_CLEAR && (RD[name] || {})[k] || [], heldAt = new Map();
    const runsOf = (ix, iz) => { const k = ix * 65536 + iz, held = listOf('held', k), none = new Set([...listOf('clear', k), ...held, ...(LADIES ? listOf('ladies', k) : [])]), plain = listOf('civic', k), all = rowRuns(ix, iz); for (let i = 0; i < plain.length; i += 2) if (all[plain[i]]) all[plain[i]].civic = plain[i + 1];
      if (held.length && !heldAt.has(k)) heldAt.set(k, held.filter(i => all[i]).map(i => boxOf(all[i]))); const l = none.size ? all.filter((r, i) => !none.has(i)) : all; for (const r of l) r.box = boxOf(r); if (!rims.has(k)) { rims.set(k, l.map(r => r.box).filter(b => b[0] < ix * CS + EDGE || b[0] > (ix + 1) * CS - EDGE || b[1] < iz * CS + EDGE || b[1] > (iz + 1) * CS - EDGE)); } return l; };
    const rim = (ix, iz) => { const k = ix * 65536 + iz; if (!rims.has(k)) runsOf(ix, iz); return rims.get(k); };
    function stands(x, z, r) { if (!env.rows || !rowsIn()) return false; const e = r + EDGE, a0 = Math.floor((x - e) / CS), a1 = Math.floor((x + e) / CS), b0 = Math.floor((z - e) / CS), b1 = Math.floor((z + e) / CS); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) if (standsOf(a, b, x, z, r)) return true; return false; }   // (by a chunk's side also those the next chunk holds: a house may reach over it)
    function filed(ix, iz) { const k = ix * 65536 + iz; let G = parkAt.get(k);
      if (!G && PACK) { const l = runsOf(ix, iz).map(q => q.box).concat(heldAt.get(k) || []), B = new Float64Array(l.length * 7), c = []; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; l.forEach((b, n) => { B.set(b, n * 7); const R = Math.hypot(b[4], b[5]), e = [Math.floor(b[0] - R), Math.floor(b[1] - R), Math.floor(b[0] + R), Math.floor(b[1] + R)]; c.push(e); x0 = Math.min(x0, e[0]); z0 = Math.min(z0, e[1]); x1 = Math.max(x1, e[2]); z1 = Math.max(z1, e[3]); });
        const w = l.length ? x1 - x0 + 1 : 0, h = l.length ? z1 - z0 + 1 : 0, S = new Uint32Array(w * h + 1); for (const e of c) for (let i = e[0]; i <= e[2]; i++) for (let j = e[1]; j <= e[3]; j++) S[(i - x0) * h + j - z0 + 1]++; for (let q = 0; q < w * h; q++) S[q + 1] += S[q]; const at = S.slice(), R = new Uint16Array(S[w * h]); c.forEach((e, n) => { for (let i = e[0]; i <= e[2]; i++) for (let j = e[1]; j <= e[3]; j++) R[at[(i - x0) * h + j - z0]++] = n; }); G = { x0, z0, w, h, S, R, B }; parkAt.set(k, G); }   // (PACK: the boxes once, seven numbers each, and by unit square which of them, from S[q] to S[q + 1] in R; ?m3d-phone=old: a Map of lists)
      if (!G) { G = new Map(); parkAt.set(k, G); for (const b of runsOf(ix, iz).map(q => q.box).concat(heldAt.get(k) || [])) { const R = Math.hypot(b[4], b[5]); for (let i = Math.floor(b[0] - R); i <= b[0] + R; i++) for (let j = Math.floor(b[1] - R); j <= b[1] + R; j++) { const e = i * 65536 + j; if (G.has(e)) G.get(e).push(b); else G.set(e, [b]); } } } return G; }   // (a chunk's boxes by the unit squares they reach, kept)
    const sqOf = (G, i, j) => i >= G.x0 && i < G.x0 + G.w && j >= G.z0 && j < G.z0 + G.h ? (i - G.x0) * G.h + j - G.z0 : -1, boxesOf = (G, i, j) => { const q = sqOf(G, i, j), l = []; if (q >= 0) for (let e = G.S[q]; e < G.S[q + 1]; e++) l.push(G.B.subarray(G.R[e] * 7, G.R[e] * 7 + 7)); return l; };   // (PACK: a unit square of a chunk's, -1: none; its boxes, for the seldom asked)
    function standsOf(ix, iz, x, z, r) { const G = filed(ix, iz); if (PACK) { const { S, R, B } = G; for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(z - r); j <= z + r; j++) { const q = sqOf(G, i, j); if (q >= 0) for (let e = S[q]; e < S[q + 1]; e++) { const b = R[e] * 7, dx = x - B[b], dz = z - B[b + 1]; if (Math.abs(dx * B[b + 2] - dz * B[b + 3]) < B[b + 4] + r && Math.abs(dx * B[b + 3] + dz * B[b + 2]) < B[b + 5] + r) return true; } } return false; }
      for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(z - r); j <= z + r; j++) for (const b of G.get(i * 65536 + j) || []) { const dx = x - b[0], dz = z - b[1]; if (Math.abs(dx * b[2] - dz * b[3]) < b[4] + r && Math.abs(dx * b[3] + dz * b[2]) < b[5] + r) return true; } return false; }

    // (STEEP) whether one of them comes within r of a box in plan, all of it, however large
    function meets(x, z, c, s, a, b, r) { const R = Math.hypot(a, b) + r, e = R + EDGE;
      for (let ix = Math.floor((x - e) / CS); ix <= Math.floor((x + e) / CS); ix++) for (let iz = Math.floor((z - e) / CS); iz <= Math.floor((z + e) / CS); iz++) { const G = filed(ix, iz); for (let i = Math.floor(x - R); i <= x + R; i++) for (let j = Math.floor(z - R); j <= z + R; j++) for (const q of PACK ? boxesOf(G, i, j) : G.get(i * 65536 + j) || []) if (boxMeet(x, z, c, s, a, b, q[0], q[1], q[2], q[3], q[4] + r, q[5] + r)) return true; } return false; }

    const rowKind = (name, P, v) => ROW_V.includes(name) ? 0 : ROW_HILL.includes(name) ? 2 : ROW_MIX.includes(name) ? (v < 0.55 ? 0 : 1) : 1;

    // ---- one chunk ----
    // made in steps (js/map3d.js fabPump gives each turn a few milliseconds): next() until it is done, and its value is the chunk; chunk: in one go
    function chunk(ix, iz) { const g = making(ix, iz); let q; do q = g.next(); while (!q.done); return q.value; }
    // (kerbs: only its street trees, seven numbers each, without the rest: the same ones, as each terrace draws its own lots. js/map3d/street.js keeps its things clear of them)
    function* kerbs(ix, iz) { return env.rows && rowsIn() && window.M3D.rowData.at[ix * 65536 + iz] ? yield* making(ix, iz, true) : []; }
    function* making(ix, iz, kerbs) {
      const x0 = ix * CS, z0 = iz * CS, x1 = x0 + CS, z1 = z0 + CS, B = [], T = [], W = [], styled = env.look === 'b' || env.look === 'c', hs = HOUSE && env.look === 'a' ? HSTEPS : ''; let bays = 0;
      const own = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
      const GT = window.M3D.paint && window.M3D.paint.live && window.M3D.paint.GT || null;   // the painted look's G: more yard and street trees; null: as it is
      const real = rowsIn(), ST = [], tree = (P, x, z, r, tint, yard, wide = r + 0.12, into = T) => { if ((!yard || (!rec && atLine(P))) && RW && stands(x, z, r * 0.7)) return; const quick = yard && RW && real && calm(x, z), on = quick && RW.where(x + r, z + r * 0.5) === P.i && RW.where(x - r, z - r * 0.5) === P.i; const kept = !!yard && !!env.solid && !!env.planted && env.planted(x, z); if (env.solid && ((yard && !kept && env.dense(x, z)) || (kept && env.paved(x, z)) || (!quick && env.solid(x, z, kept ? r : r * 0.7)))) return; if ((!on && (!env.inTop(P.i, x, z) || !env.inTop(P.i, x + r, z + r * 0.5) || !env.inTop(P.i, x - r, z - r * 0.5))) || blocked(x, z, r * 0.6) || (!(quick && wide < 0.2) && env.road && env.road(x, z, wide)) || (env.park && env.park(x, z, 0, P.i))) return; into.push(x, HOODS[P.i].region === 'sf' ? onG(x, z, hAt(P.i, x, z)) : hAt(P.i, x, z), z, r, P.i, tint, 0); };
      let line = null; const atLine = P => { if (!STEEP || !RW || !env.drawn || !real || HOODS[P.i].region === 'sf') return false; if (line === null) { line = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (window.M3D.rowData.at[(ix + a) * 65536 + iz + b]) line = true; } return line; };   // (STEEP: whether a made-up block of the next town's is in a chunk the City's records reach: its houses and trees keep off theirs. Not where those are not laid out, in another look or without the drawn ground)
      let around = null, rec = false; const RW = env.rows && hs ? rower(W, (P, x, z, r, rr) => real ? (r < 0.25 && calm(x, z)) || !((marks || (marks = (env.boxes || []).filter(b => b[2] > x0 - 1 && b[0] < x1 + 1 && b[3] > z0 - 1 && b[1] < z1 + 1))).some(b => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) || (!env.boxes && blocked(x, z, r)) || (env.solid && env.solid(x, z, Math.max(0.01, r - 0.012))) || (env.road && (rec && env.rowRoad && !RW.loose ? env.rowRoad : env.road)(x, z, rr))) : !(blocked(x, z, r) || inParkOf(P, x, z) || (env.solid && (env.dense(x, z) || env.solid(x, z, r + 0.008))) || (env.road && env.road(x, z, rr))), tree, places, beside, everywhere, x0 - 1, z0 - 1, (x, z) => calm(x, z)) : null, reach = i => BB[i][2] > x0 - 1 && BB[i][0] < x1 + 1 && BB[i][3] > z0 - 1 && BB[i][1] < z1 + 1; let next = null, all = null, marks = null; const still = new Int8Array(real ? 14 * 14 : 0).fill(-1);
      // whether nothing at all stands, runs or lies within a quarter of a unit of a unit square: asked once for all the houses on it
      const calm = (x, z) => { const i = Math.floor(x) - x0 + 1, j = Math.floor(z) - z0 + 1; if (i < 0 || j < 0 || i > 13 || j > 13) return false; const k = i * 14 + j; let v = still[k]; if (v < 0) { const X = i + x0 - 0.5, Z = j + z0 - 0.5, R = 0.96; v = !!env.boxes && !(env.road && env.road(X, Z, R)) && !(env.solid && env.solid(X, Z, R)) && !env.boxes.some(b => X > b[0] - R && X < b[2] + R && Z > b[1] - R && Z < b[3] + R) ? 1 : 0; still[k] = v; } return v > 0; };   // (a building of the records stands where the records have it, in a park or not: only a landmark, a building of the map's own data, a road or the water keeps it out)
      function places() { return around || (around = HOODS.map((h, i) => h.region === 'sf' && reach(i) ? plan(i, hs) : null).filter(q => q && q.kind === 'built')); }   // (the city's places round this chunk)
      function everywhere() { return all || (all = HOODS.map((h, i) => h.region === 'sf' && reach(i) ? plan(i, hs) : null).filter(q => q)); }   // (and its parks and bases)
      function beside() { return next || (next = HOODS.map((h, i) => ({ i })).filter(q => reach(q.i))); }   // (every place round it, the next town's too: the City's line runs through blocks of houses)
      // (STEEP) the place whose top is nearest a record's box that lies on none, on the edge between two places or past the City's line as the map draws it: Daly City's or Brisbane's too, whose ground it stands on and rises with
      function off(x, z) { for (const d of [0, 0.1, 0.2, 0.4]) for (let k = 0; k < (d ? 16 : 1); k++) { const X = x + d * Math.cos(k * Math.PI / 8), Z = z + d * Math.sin(k * Math.PI / 8), q = beside().find(({ i }) => X > BB[i][0] - 0.3 && X < BB[i][2] + 0.3 && Z > BB[i][1] - 0.3 && Z < BB[i][3] + 0.3 && env.inTop(i, X, Z)); if (q) return plan(q.i, hs); } return null; }
      function inParkOf(P, x, z) { if (env.park) return env.park(x, z, 0, P.i); for (const p of P.parks) if ((x - p[0]) * (x - p[0]) + (z - p[1]) * (z - p[1]) < p[2] * p[2]) return true; return false; }
      for (let i = 0; i < HOODS.length && !kerbs; i++) {
        const bb = BB[i]; if (bb[2] < x0 - 3 || bb[0] > x1 + 3 || bb[3] < z0 - 3 || bb[1] > z1 + 3) continue;
        const P = plan(i, hs), c = P.c, s = P.s;
        const inPark = (x, z) => { if (env.park) return env.park(x, z, 0, P.i); for (const p of P.parks) if ((x - p[0]) * (x - p[0]) + (z - p[1]) * (z - p[1]) < p[2] * p[2]) return true; return false; };   // (env.park: the real parks, js/map3d/parks.js, once they are known; until then the clearings named after a park)
        if (P.kind !== 'built') {
          // trees on a loose grid: groves where the noise is high, lawn or open hill between them
          const sp = P.kind === 'park' ? 0.56 : 1.05, f = P.kind === 'park' ? 0.21 : 0.1, cut = P.kind === 'park' ? 0.42 : 0.5;
          for (let gi = Math.floor(x0 / sp); gi * sp < x1; gi++) for (let gj = Math.floor(z0 / sp); gj * sp < z1; gj++) {
            if ((gi + 0.86) * sp < bb[0] || (gi + 0.14) * sp > bb[2] || (gj + 0.86) * sp < bb[1] || (gj + 0.14) * sp > bb[3]) continue;
            const R = rng(mix32(P.seed, gi, gj)), x = (gi + 0.15 + R() * 0.7) * sp, z = (gj + 0.15 + R() * 0.7) * sp; if (!own(x, z) || x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue;
            const n = noise(x * f, z * f, P.seed) * 0.7 + noise(x * f * 2.7, z * f * 2.7, P.seed + 7) * 0.3; if (n < cut && R() > 0.05) continue;
            tree(P, x, z, (P.kind === 'park' ? 0.2 + R() * 0.14 : 0.3 + R() * 0.2) * (n > cut + 0.1 ? 1.12 : 0.9), R());
          }
          continue;
        }
        if (RW && rowsIn() && (P.fronts || P.avenues)) continue;   // (its houses: the City's own rows, below)
        if (P.fronts && hs) {
          const encoded=P.fronts[ix*65536+iz];
          if (!encoded) continue;
          // Only decode the neighbourhood's lots in this 12-unit tile.
          const buf=atob(encoded), read=j=>buf.charCodeAt(j)|(buf.charCodeAt(j+1)<<8);
          const victorian=P.bay===1, name=HOODS[i].name;
          const hill=['Twin Peaks','Diamond Heights','West of Twin Peaks','Glen Park','Seacliff','Lakeshore'].includes(name);
          const orchard=hill || name==='Bernal Heights' || name==='Castro/Upper Market' || name==='Noe Valley';
          const centre=['Financial District','South of Market','Downtown/Civic Center','Chinatown'].includes(name);
          const port=['Bayview','Treasure Island/YBI'].includes(name);
          if (RW) {
            // (no js/map3d/rowdata.js) The lots that stand side by side on one frontage, joined into one row.
            const L=[]; RW.near.length=0;
            for(let j=0;j<buf.length;j+=9){
              const turn=read(j+4)*Math.PI/32768, q={x:city.left+read(j)/city.unit, z:city.top+read(j+2)/city.unit, turn, c:Math.cos(turn), s:Math.sin(turn), dp:buf.charCodeAt(j+6)/1000, w:buf.charCodeAt(j+7)/500, f:buf.charCodeAt(j+8), key:mix32(P.seed,read(j),read(j+2))};
              q.box=[q.x,q.z,q.c,q.s,q.dp/2,q.w/2]; L.push(q); RW.near.push(q.box);
            }
            for(let k=0;k<L.length;){
              const a=L[k], run=[a]; let lo=-a.w/2, hi=a.w/2, dp=a.dp;
              for(k++;k<L.length;k++){
                const b=L[k], dx=b.x-a.x, dz=b.z-a.z, t=dx*a.s+dz*a.c, o=dx*a.c-dz*a.s, gap=t>0?t-b.w/2-hi:lo-t-b.w/2;
                if (Math.abs(b.turn-a.turn)>.004 || ((a.f^b.f)&2) || Math.abs(b.dp-dp)>.03 || Math.abs(o+(b.dp-a.dp)/2)>.012 || gap>.05 || gap<-.02) break;
                run.push(b); dp=Math.min(dp,b.dp); if (t>0) hi=t+b.w/2; else lo=t-b.w/2;
              }
              const R=rng(a.key), shift=(a.dp-dp)/2, x=a.x+lo*a.s+shift*a.c, z=a.z+lo*a.c-shift*a.s;
              RW.row(P,x,z,a.turn,dp,hi-lo,rowKind(name,P,R()),R,a.f&2);
              // the street's trees as before, and some in the yards behind
              for(const b of run){
                const tint=R(), seed=R(), leafy=R(), front=b.dp/2+.041, back=b.dp/2+.05+.04*seed, side=(tint-.5)*b.w*.8;
                if (!(b.f&2) && leafy<(hill?.39:orchard?.31:centre?.08:.21)) tree(P,b.x+front*b.c+side*b.s,b.z-front*b.s+side*b.c,.05+.016*seed,tint,true);
                else if (leafy>(port?.97:.90) && RW.clear(b.x-back*b.c+side*b.s,b.z+back*b.s+side*b.c,.02,b.box)) tree(P,b.x-back*b.c+side*b.s,b.z+back*b.s+side*b.c,.06+.025*seed,tint,true);
              }
            }
            continue;
          }
          for(let j=0;j<buf.length;j+=9){
            const x=city.left+read(j)/city.unit, z=city.top+read(j+2)/city.unit;
            const turn=read(j+4)*Math.PI/32768, dp=buf.charCodeAt(j+6)/1000, w=buf.charCodeAt(j+7)/500;
            const flags=buf.charCodeAt(j+8), r=.5*Math.max(w,dp);
            if (inPark(x,z) || !env.inTop(i,x,z) || blocked(x,z,r) ||
                (env.solid && (env.dense(x,z) || env.solid(x,z,r+.03))) ||
                (env.road && env.road(x,z,(flags&2)?dp*.6:r))) continue;
            const R=rng(mix32(P.seed,read(j),read(j+2)));
            const tint=R(), seed=R(), leafy=R();
            if ((flags&1) || ((hill && seed<.16) || (orchard && seed<.052))) {
              tree(P,x,z,.088+seed*.035,tint,true);
              continue;
            }
            const c=Math.cos(turn), s=Math.sin(turn), gy=hAt(i,x,z);
            let y=gy,high=gy,inside=true;
            for(const a of [-dp/2,dp/2])for(const b of [-w/2,w/2]){
              const xx=x+a*c+b*s, zz=z-a*s+b*c;
              if (!env.inTop(i,xx,zz)) inside=false;
              const ground=hAt(i,xx,zz);
              y=Math.min(ground,y);
              high=Math.max(ground,high);
            }
            if (!inside) continue;
            if (high-y>.157) {
              if(leafy<.70)tree(P,x,z,.08+tint*.045,seed,true);
              continue;
            }
            const pitch=centre||port?0:victorian?(seed<.57?.336:0):(seed<.45?.30:0);
            const rise=(centre?.182:victorian?.122:hill?.113:.109)+.032*tint+(seed>.83?.031:0);
            B.push(x,y,z,turn,dp,gy-y+rise,w,pitch,i,tint+2,0,P.hk);
            bays++;
            if (!(flags&2) && leafy<(hill?.39:orchard?.31:centre?.08:.21)){
              const side=w*.42, front=dp/2+.041;
              tree(P,x+front*c+side*s,z-front*s+side*c,.056+.018*seed,tint,true);
            }
          }
          continue;
        }
        if (P.avenues && hs) {
          for (const q of byChunk.get(ix*65536+iz)||[]) {
            const [ax,az,bx,bz,cx,cz,dx,dz]=q;
            const mx=(ax+bx+cx+dx)/4, mz=(az+bz+cz+dz)/4;
            if (!env.inTop(i,mx,mz)) continue;
            const R=rng(mix32(P.seed,Math.round(mx*1000),Math.round(mz*1000)));
            const depth=Math.min(.153,Math.min(Math.hypot(cx-bx,cz-bz),Math.hypot(ax-dx,az-dz))*.5-.131);
            const victorian=P.bay===1;
            for (let k=0;k<8;k+=4) {
              // The local x axis points out of the block and z follows the avenue.
              const a=q[k], b=q[k+1], ux=q[k+2]-a, uz=q[k+3]-b;
              const len=Math.hypot(ux,uz), nx=uz/len, nz=-ux/len, turn=Math.atan2(-nz,nx);
              const boulevard=q.wide & (k===0?1:2);
              const margin=.147, run=len-2*margin;
              if (RW) {
                const dp=boulevard?.096:q.wide?Math.min(depth,.131):depth, setback=(boulevard?.207:.128+R()*.011)+dp/2;
                RW.row(P,a-margin*nz-nx*setback,b+margin*nx-nz*setback,turn,dp,run,rowKind(HOODS[i].name,P,R()),R,boulevard);
                for (let t=margin+.1;t<len-margin;t+=.27) {
                  const tint=R(), seed=R(), leafy=R(), u=t+(tint-.5)*.16, fx=a-u*nz, fz=b+u*nx, back=setback+dp/2+.055;
                  if (!boulevard && leafy<.235) tree(P,fx-nx*.092,fz-nz*.092,.05+.016*seed,tint,true);
                  else if (leafy>.92) tree(P,fx-nx*back,fz-nz*back,.05+.02*seed,tint,true);
                }
                continue;
              }
              const n=Math.max(1,Math.round(run/((mx*13%1<.33?.245:.28))));
              const slot=run/n, inset=.128+R()*.011;
              const garden=(n>3 && R()<.70)?1+Math.floor(R()*(n-2)):-1;
              // Vary party walls slightly without letting neighboring lots overlap.
              const offset=j=>j<=0 || j>=n ? 0 : Math.sin(mx*39+mz*11+k+j*7.8)*.023;
              for(let j=0;j<n;j++){
                const lo=margin+j*slot+offset(j), hi=margin+(j+1)*slot+offset(j+1);
                const t=(hi+lo)*.5, fx=a-t*nz, fz=b+t*nx;
                const tint=R(), seed=R(), leafy=R();
                const dp=(boulevard?.096:q.wide?Math.min(depth,.131):depth)*(.89+.11*seed), w=hi-lo-.011;
                const setback=(boulevard?.207:inset)+dp/2;
                const x=fx-nx*setback, z=fz-nz*setback, r=Math.max(w,dp)*.5;
                if (inPark(x,z) || blocked(x,z,r) || !env.inTop(i,x,z) ||
                    (env.solid && (env.dense(x,z) || env.solid(x,z,r+.03)))) continue;
                if (env.road && env.road(x,z,boulevard?dp*.6:r)) {
                  if (leafy<.54) tree(P,x-nx*.035,z-nz*.035,.059+seed*.019,tint,true);
                  continue;
                }
                if (j===garden) {
                  tree(P,x,z,.09+seed*.028,tint,true);
                  continue;
                }
                const gy=hAt(i,x,z);
                let y=gy,inside=true;
                for (const p of [-dp*.5,dp*.5]) for(const v of [-w*.5,w*.5]) {
                  const xx=x+p*nx-v*nz, zz=z+p*nz+v*nx;
                  if (!env.inTop(i,xx,zz)) inside=false;
                  y=Math.min(y,hAt(i,xx,zz));
                }
                if (!inside || gy-y>.095) continue;
                const pitch=victorian?(seed<.63?.37:0):(seed<.37?.269:0);
                const rise=(boulevard?.102:victorian?.139:.106)+.03*tint+(seed>.81?.032:0);
                B.push(x,y,z,turn,dp,gy-y+rise,w,pitch,i,tint+2,0,P.hk);
                bays++;
                if (!boulevard && leafy<.235) tree(P,fx-nx*.092-nz*w*.43,fz-nz*.092+nx*w*.43,.055+.018*seed,tint,true);
              }
            }
          }
          continue;
        }
        // the corners of the chunk on the place's grid: the blocks whose middle is in this chunk
        let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
        for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { const dx = x - P.ox, dz = z - P.oz, u = dx * c - dz * s, v = dx * s + dz * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        const rows = P.flip ? 1 : 0, iw = rows ? P.bh - P.st : P.bw - P.st, ih = rows ? P.bw - P.st : P.bh - P.st;   // iw across the two rows of lots, ih along them; flip: the rows run along u instead of v
        for (let gi = Math.floor(u0 / P.bw); gi <= Math.floor(u1 / P.bw); gi++) for (let gj = Math.floor(v0 / P.bh); gj <= Math.floor(v1 / P.bh); gj++) {
          const uc = (gi + 0.5) * P.bw, vc = (gj + 0.5) * P.bh, bx = P.ox + uc * c + vc * s, bz = P.oz - uc * s + vc * c; if (!own(bx, bz)) continue;
          if (bx < bb[0] - 2 || bx > bb[2] + 2 || bz < bb[1] - 2 || bz > bb[3] + 2) continue;
          const R = rng(mix32(P.seed, gi, gj)), d = core(bx, bz), tall = d > 0.22;
          const firstHouse = B.length;
          // a lot's building: (a, b) on the block, a across the rows, b along them; w along the row, dp deep
          const put = (a, b, w, dp, hh, roof, big, hk = P.hk) => {   // (hk: the factor hh came down by from its height at 2.5, for the shader's windows)
            const lu = rows ? b : a, lv = rows ? a : b, x = P.ox + (uc + lu) * c + (vc + lv) * s, z = P.oz - (uc + lu) * s + (vc + lv) * c;
            const sx = rows ? w : dp, sz = rows ? dp : w, hx = sx / 2, hz = sz / 2;   // sx along the grid's u, sz along its v
            if (inPark(x, z) || blocked(x, z, Math.max(hx, hz)) || !env.inTop(P.i, x, z) || (env.road && env.road(x, z, Math.max(hx, hz)))) return;   // (a road runs here: js/map3d/roads.js)
            const bare = !!env.solid && !!env.planted && env.planted(x, z);   // (no house, but what is drawn by lot below goes on as if there were one, so the block's trees are those it had)
            if (env.solid && ((!bare && env.dense(x, z)) || env.solid(x, z, Math.max(hx, hz) + 0.04, bare))) return;   // real buildings stand here (js/map3d/real.js), or this is the part of town where every building is real
            // clear of the block's edge by a narrow street (CLEAR), and of the lines between the place's sections: the two nearest seeds, the distance to their bisector
            for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (!env.inTop(P.i, x + (p * (hx + CLEAR) * c + q * (hz + CLEAR) * s), z + (-p * (hx + CLEAR) * s + q * (hz + CLEAR) * c))) return;
            if (P.seeds) { let a = -1, b = -1, da = Infinity, db = Infinity; for (let k = 0; k < P.seeds.length; k++) { const d = (x - P.seeds[k][0]) ** 2 + (z - P.seeds[k][1]) ** 2; if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; } }
              if ((db - da) / (2 * Math.hypot(P.seeds[a][0] - P.seeds[b][0], P.seeds[a][1] - P.seeds[b][1]) || 1) < CLEAR + Math.min(hx, hz)) return; }
            // the ridge of a pitched roof runs along the row: the box's long side is turned to lie along local x
            // on a slope it stands on the lowest ground under its corners, and is as tall above the ground at its middle as on the flat
            const gy = hAt(P.i, x, z); let y = gy; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = hAt(P.i, x + (p * hx * c + q * hz * s), z + (-p * hx * s + q * hz * c)); if (g < y) y = g; } hh += gy - y;
            const tint = R(), t2 = (tint * 7919.3) % 1; if (bare) return;
            if (atLine(P) && meets(x, z, c, s, hx, hz, 0.03)) return;   // (a house of the City's records stands there)
            // Skip generated houses that would expose a foundation taller than the house.
            const base = gy - y;
            if (base > Math.max(.095, hh - base)) {
              if (HOODS[P.i].name === 'Treasure Island/YBI' && t2 < .86) tree(P, x, z, .085 + .072 * tint, t2);
              return;
            }
            // Reuse the ridge already in the mesh, with the same slope in the depth pass.
            if (hs && !roof && !big && !tall && P.row && t2 > .65 && Math.min(w,dp)<.48)
              roof = .21 + .24*(t2-.65);
            // the looks: a house of the rows turns its front to the street (its local x points there: the gable's end, the bay on it); its tint, 2 and over, says so
            // Preserve the street grid, the real footprints, and the random stream.
            // The bay is on the street end. Pack its orientation mark above the tint.
            if (hs && P.bay && a && !big && !tall && w <= .452) {
              const turn = rows ? -Math.sign(a) * Math.PI / 2 : a > 0 ? 0 : Math.PI;
              const victorian = P.bay === 1;
              const pitch = victorian ? (t2 < .67 ? .35 + .21*tint : 0) : (t2 < .38 ? .28 : 0);
              const rise = (victorian ? .17 : .139) + .048*tint + (t2 > .77 ? .042 : 0);
              bays++;
              B.push(x, y, z, P.a + turn, dp, base + rise, w,
                pitch, P.i, tint + 2, 0, hk);
              return;
            }
            if (styled && P.bay && a !== 0 && !big && t2 < 0.86) { const sd = a > 0 ? 1 : -1, t3 = (tint * 104729.1) % 1; bays++;
              B.push(x, y, z, rows ? P.a - sd * Math.PI / 2 : P.a + (sd > 0 ? 0 : Math.PI), dp, hh, w, P.bay === 1 && t3 > 0.22 ? 0.36 + 0.2 * t3 : 0, P.i, tint + 2, 0, hk); return; }
            if (P.row && !big && a !== 0 ? rows : sx >= sz) B.push(x, y, z, P.a, sx, hh, sz, roof, P.i, tint, 0, hk); else B.push(x, y, z, P.a + Math.PI / 2, sz, hh, sx, roof, P.i, tint, 0, hk);   // (a row house: its ridge along the street, as its neighbours')
          };
          if (!tall && R() < P.big) { // one big building on the block: a school, a market, a depot
            put(0, 0, ih * (0.5 + R() * 0.3), iw * (0.6 + R() * 0.25), P.h0 * (1.1 + R() * 0.7), 0);
          } else {
            const dp = tall ? iw * 0.45 : Math.min(P.dp, iw * 0.44), k = tall ? 1.7 : 1, keep = tall ? 0.9 : P.keep;
            for (const side of [-1, 1]) {
              let t = -ih / 2;
              while (t < ih / 2 - P.lw0 * k * 0.7) {
                let lw = lerp(P.lw0, P.lw1, R()) * k; if (t + lw > ih / 2 - P.lw0 * k * 0.5) lw = ih / 2 - t;
                const r1 = R(), r2 = R(), r3 = R();
                if (r1 < keep) {
                  const h0 = lerp(P.h0, P.h1, r2), up = tall ? Math.pow(d, 1.5) * (0.35 + 0.95 * r2 * r2) : 0, hh = h0 + up * HXS;   // (a made-up tower: its base as its place's, the rest as the real towers, HXS)
                  put(side * (iw / 2 - dp / 2), t + lw / 2, lw - P.gap, dp, hh, tall || r3 > 0.72 ? 0 : P.roof * (0.75 + r3 * 0.5), tall, hh / (h0 / P.hk + up));
                }
                t += lw;
              }
            }
            // the yards down the middle of the block: a few trees (the painted look's G: a few more, js/map3d/paint.js GT)
            if (!tall) for (let b = -ih / 2 + 0.2; b < ih / 2 - 0.2; b += 0.42) { const r1 = R(), r2 = R(), r3 = R(); if (r1 > (GT ? Math.min(0.85, P.green * GT.yard + GT.add) : P.green)) continue; const lu = rows ? b : (r2 - 0.5) * 0.08, lv = rows ? (r2 - 0.5) * 0.08 : b; tree(P, P.ox + (uc + lu) * c + (vc + lv) * s, P.oz - (uc + lu) * s + (vc + lv) * c, (0.1 + r3 * 0.07) * (P.yard || 1), r3, true); }
            if (GT && !tall && GT.street > 0) for (const side of [-1, 1]) for (let b = -ih / 2 + 0.15; b < ih / 2 - 0.1; b += 0.36) { const r1 = R(), r2 = R(), r3 = R(); if (r1 > GT.street * (0.4 + P.green)) continue;   // (G: street trees just off the block's long edges, in the street)
              const a2 = side * (iw / 2 + P.st * 0.32), lu = rows ? b + (r2 - 0.5) * 0.1 : a2, lv = rows ? a2 : b + (r2 - 0.5) * 0.1; tree(P, P.ox + (uc + lu) * c + (vc + lv) * s, P.oz - (uc + lu) * s + (vc + lv) * c, (0.07 + r3 * 0.05) * (P.tr || 1), r3, true); }
          }
          if (env.lanes && P.bay && hs) env.lanes.mark(P,gi,gj,(B.length-firstHouse)/NB);
        }
        // its parks: trees round a clearing, thicker towards the rim
        for (const p of env.park ? [] : P.parks) {
          if (p[0] + p[2] < x0 || p[0] - p[2] > x1 || p[1] + p[2] < z0 || p[1] - p[2] > z1) continue; const sp = 0.42;
          for (let gi = Math.floor((p[0] - p[2]) / sp); gi * sp < p[0] + p[2]; gi++) for (let gj = Math.floor((p[1] - p[2]) / sp); gj * sp < p[1] + p[2]; gj++) {
            const R = rng(mix32(P.seed ^ 0x51ed, gi, gj)), x = (gi + 0.2 + R() * 0.6) * sp, z = (gj + 0.2 + R() * 0.6) * sp, q = Math.hypot(x - p[0], z - p[1]) / p[2]; if (!own(x, z) || q > 1) continue;
            const n = noise(x * 0.5, z * 0.5, P.seed); if (R() > 0.12 + 0.5 * q * q + (n > 0.55 ? 0.35 : 0)) continue;
            tree(P, x, z, 0.13 + R() * 0.1, R());
          }
        }
      }
      // San Francisco's rows where they really run (js/map3d/rowdata.js), with the street's trees before them and more in the yards behind
      if (RW && rowsIn()) { yield; const runs = runsOf(ix, iz), edge = []; if (runs.length) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) { if (!rims.has((ix + a) * 65536 + iz + b)) yield; for (const q of rim(ix + a, iz + b)) if (q[0] > x0 - EDGE && q[0] < x1 + EDGE && q[1] > z0 - EDGE && q[1] < z1 + EDGE) edge.push(q); }
        yield; RW.known(runs, edge); rec = true; yield; let w8 = 0;
        for (const r of runs) { if (++w8 > 40) { w8 = 0; yield; } const { x, z, turn, w, dp } = r, c = Math.cos(turn), s = Math.sin(turn), at = RW.where(r.box[0], r.box[1]), find = a => { const X = r.box[0] - a * c, Z = r.box[1] + a * s; return everywhere().find(q => X > BB[q.i][0] - 1 && X < BB[q.i][2] + 1 && Z > BB[q.i][1] - 1 && Z < BB[q.i][3] + 1 && env.inTop(q.i, X, Z)); }, P0 = at >= 0 ? plan(at, hs) : find(0) || find(0.1) || find(0.2) || find(-0.25) || everywhere().find(q => [0.15, 0.3].some(d => env.inTop(q.i, r.box[0], r.box[1] - d))), P = P0 || (STEEP && env.drawn ? off(r.box[0], r.box[1]) : null); if (!P) continue;   // (its place: where its houses stand, else behind them, else across the street, else north of it: the City's south line runs through the blocks)
          const name = HOODS[P.i].name, R = rng(mix32(P.seed, Math.round(x * 50), Math.round(z * 50)));
          if (r.kind === 3 && name !== 'Presidio' && !(r.civic >= 0)) { if (!kerbs) RW.sheds(r, P, R, !P0); continue; } if (kerbs) R(); else RW.real(r, P, R, !P0); if (r.kind === 2 || r.civic >= 0 || P.kind !== 'built') continue;
          // (a street tree stands on the pavement, between the kerb and the front, small enough to keep off the roof, one every so many metres of the front (AVENUE) but for a gap here and there; a yard's as large as its ground has room for)
          const green = ROW_HILL.includes(name) ? 1.2 : ['Bernal Heights', 'Castro/Upper Market', 'Noe Valley', 'Glen Park', 'Lakeshore', 'Haight Ashbury'].includes(name) ? 1 : PAVED.includes(name) ? 0.5 : 0.9;
          if (r.kind !== 5 && !(r.lane & 1)) { const n = Math.floor(w * RM / (AVENUE[name] || 60) + R()); for (let k = 0; k < n; k++) { const tint = R(), seed = R(), u = ((k + 0.5 + (R() - 0.5) * 0.4) / n - 0.5) * w, X = x + 0.0135 * c + u * s, Z = z - 0.0135 * s + u * c; if (RW.clear(X, Z, 0.004, r.box, 0)) tree(P, X, Z, 0.0265 + 0.009 * seed, tint, true, 0.02, ST); } }
          if (kerbs) continue; const lo = r.corner & 1 ? 0.03 : 0, hi = r.corner & 2 ? 0.03 : 0;   // (at a corner, not into the street beside it)
          if (r.lane < 2) for (let m = w / 0.27 * TREES * green + R(); m >= 1; m--) { const tint = R(), seed = R(), u = (R() - 0.5) * (w - lo - hi) + (lo - hi) / 2, a = -dp - 0.045 - 0.085 * R(), X = x + a * c + u * s, Z = z - a * s + u * c; for (const q of [0.042 + 0.030 * seed, 0.036]) if (RW.clear(X, Z, q * 0.72, r.box)) { tree(P, X, Z, q, tint, true, 0.02); break; } } } }
      if (kerbs) return ST;
      // in a seeded random order, so the first half of a chunk is an even half of it (a lighter fabric draws a part of each chunk)
      const shuffle = (A, n) => { const R = rng(mix32(77, ix, iz)), m = A.length / n, tmp = new Array(n); for (let i = m - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); if (i === j) continue; for (let k = 0; k < n; k++) tmp[k] = A[i * n + k]; for (let k = 0; k < n; k++) { A[i * n + k] = A[j * n + k]; A[j * n + k] = tmp[k]; } } return new Float32Array(A); };
      const join = (a, b) => { if (!b.length) return a; const l = new Float32Array(a.length + b.length); l.set(a); l.set(b, a.length); return l; };   // (the street trees last: from far off they are too small to draw)
      const isles = env.isles ? env.isles(ix, iz) : []; if (T.length) for (const t of isles) T.push(...t, 0);   // (the trees of the parking lots' islands, js/map3d/lots.js: only where trees are drawn already, no mesh for them alone)
      if (W.length) yield; const mine = W.length ? [] : T, others = []; if (W.length) for (let q = 0; q < T.length; q += NT) { const l = env.HOODS[T[q + 4]].region === 'sf' ? mine : others; for (let k = 0; k < NT; k++) l.push(T[q + k]); }   // (others: by the county line a chunk with rows has trees of the towns next door too, which stay the trees they are everywhere else)
      const made = { ix, iz, b: shuffle(B, NB), nb: B.length / NB, t: join(shuffle(mine, NT), shuffle(ST, NT)), nt: (mine.length + ST.length) / NT, ny: mine.length / NT, o: shuffle(others, NT), no: others.length / NT, bays, r: shuffle(W, NR), nr: W.length / NR, ln: isles.length }; return made;
    }
    // (homes: those houses in a box [x0, z0, x1, z1], a ring of [x, z] each, for the parking lots, js/map3d/lots.js: a generator, a chunk's houses a step)
    function* homes(q) { const out = new Set(), seen = new Map(), e = 0.05;   // (seen: PACK, the boxes of each chunk looked at, a box lying in several squares)
      if (env.rows && rowsIn()) for (let i = Math.floor((q[0] - EDGE) / CS); i <= Math.floor((q[2] + EDGE) / CS); i++) for (let j = Math.floor((q[1] - EDGE) / CS); j <= Math.floor((q[3] + EDGE) / CS); j++) { const G = filed(i, j); yield; for (let x = Math.floor(q[0] - e); x <= q[2] + e; x++) for (let z = Math.floor(q[1] - e); z <= q[3] + e; z++) for (const b of PACK ? boxesOf(G, x, z).filter(b => { const n = b.byteOffset, s = seen.get(G) || new Set(), had = s.has(n); s.add(n); seen.set(G, s); return !had; }) : G.get(x * 65536 + z) || []) if (b[0] + b[6] > q[0] && b[0] - b[6] < q[2] && b[1] + b[6] > q[1] && b[1] - b[6] < q[3]) out.add(b); }
      return [...out].map(([x, z, c, s, a, w]) => [[-a, -w], [a, -w], [a, w], [-a, w]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c])); }
    return { chunk, making, plan, core, stands, homes, kerbs };
  }

  // ---- drawing ----
  // U: the uniforms js/map3d.js keeps (uPlace: the texture of place colours and lifts, row 0, and of how far each chunk has grown,
  // row 1; uTexW its width; uGrow: how far the fabric stands, 0 to 1; uFocus: x, z of the view's middle, and the distances between
  // which the fabric sinks away; uPale, uRoofK, uWallK: what the buildings are mixed towards and how far; uTree, uTreeK the same
  // for trees; uWin: the colour of lit windows, black by day)
  function gl(THREE, U, look, rowsOn) {
    const HS = HOUSE && look === 'a' ? HSTEPS : '', NEW = look === 'b' || look === 'c', ON = k => HS.includes(k);
    const PT = window.M3D.paint && window.M3D.paint.live ? window.M3D.paint : null;   // the painted look; null: everything as it is   // HS: the houses' steps (look a); NEW: round one's looks
    const HEAD = `
attribute vec4 aPos; attribute vec4 aSize; attribute vec3 aInfo;
uniform sampler2D uPlace; uniform float uTexW; uniform float uGrow; uniform vec4 uFocus; uniform float uRowDetail;
vec4 fabPlace() { return texture2D(uPlace, vec2((aInfo.x + 0.5) / uTexW, 0.25)); }
float fabGrow(vec2 at) { float g = texture2D(uPlace, vec2((aInfo.z + 0.5) / uTexW, 0.75)).r; return uGrow * g * (1.0 - smoothstep(uFocus.z, uFocus.w, distance(at, uFocus.xy))); }
vec3 fabTurn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }`;
    // a building: the unit box under a ridge (uv.y marks the ridge's two points; uv.x the two slopes of the roof, by sign)
    // (the looks: uv.y 2 marks a bay's points, on the unit building that has one: out from the front wall by a fixed depth, to one side of
    // the front by the house's tint; on a house without a bay, tint under 2, they all lie at its foot and draw nothing)
    const rows = HS;
    const B_POS = NEW || rows ? `
float fg = fabGrow(aPos.xz); vec4 fpl = fabPlace(); float fr = aSize.w * aSize.z * 0.5, bay = step(1.5, uv.y), rdg = uv.y - 2.0 * bay, bx = bay * step(0.75, position.x);
${rows ? `float nearRow = uRowDetail*(1.-smoothstep(8.,14.,distance(aPos.xz,uFocus.xy)));
if (aInfo.y > 1.5) fr *= .68+.32*nearRow;` : ''}
vec3 fl = vec3((position.x - bx) * aSize.x + bx * min(0.06, 0.22 * aSize.x)${rows ? ' * nearRow' : ''}, (position.y * aSize.y + rdg * fr) * fg, (position.z + bay * (fract(aInfo.y * 3.7) > 0.5 ? 0.2 : -0.2)) * aSize.z) * (1.0 - bay * (1.0 - step(1.5, aInfo.y)${rows ? ' * step(.01,nearRow)' : ''}));
vec3 transformed = fabTurn(fl, aPos.w) * step(0.02, fg) + vec3(aPos.x, aPos.y + fpl.a, aPos.z);` : `
float fg = fabGrow(aPos.xz); vec4 fpl = fabPlace(); float fr = aSize.w * aSize.z * 0.5;
vec3 transformed = fabTurn(vec3(position.x * aSize.x, (position.y * aSize.y + uv.y * fr) * fg, position.z * aSize.z), aPos.w) * step(0.02, fg) + vec3(aPos.x, aPos.y + fpl.a, aPos.z);`;
    const B_NOR = `
vec3 objectNormal = uv.x != 0.0 ? normalize(vec3(0.0, 0.5 * aSize.z, uv.x * aSize.w * aSize.z * ${NEW ? '0.18' : '0.5'})) : vec3(normal); objectNormal = fabTurn(objectNormal, aPos.w);`;   // (the looks: a roof's two slopes are lit a little more alike than they lie, so a steep roof keeps its place's colour on both)
    const uni = s => { for (const k in U) s.uniforms[k] = U[k]; };
    const bld = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.86 });
    if (PT) bld.defines.PAINT_BUILDING = 1;
    if (window.M3D.far) bld.defines.M3D_WIN = 1;
    bld.customProgramCacheKey = () => 'm3d-fab-b' + (NEW ? '-' + look : HS ? '-h' + HS : '') + (PT ? '-p' : '');
    // the looks. K: how strongly the windows are drawn by day; V: how far a house's wall colour may stand from its place's; P: a pitched roof towards
    // the place's own colour, deeper [how deep, how far]; c keeps the plain colours and takes the shapes and the roofs' edges only
    const LK = { a: { K: 0.75, V: 1, P: [1, 0] }, b: { K: 1.5, V: 1.5, P: [0.62, 0.65] }, c: { K: 0, V: 0, P: [1, 0] } }[look] || {}, fl = v => v.toFixed(3);
    const styled = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + '\nattribute float aHx; uniform vec3 uPale; uniform float uRoofK; uniform float uWallK;\nvarying vec3 vFab; varying vec3 vWin; varying vec4 vHse;')
        .replace('#include <beginnormal_vertex>', B_NOR).replace('#include <begin_vertex>', B_POS + `
bool top = normal.y > 0.5 || uv.x != 0.0, pitched = uv.x != 0.0 && aSize.w > 0.01; float ft = fract(aInfo.y), h1 = fract(ft * 7.31), h2 = fract(ft * 13.7), h3 = fract(ft * 29.3);
// a wall of its own, from its place's colour: paler or deeper than its neighbours, one in ten deep, a breath warmer or cooler
vec3 wall = mix(fpl.rgb, uPale, clamp(uWallK + (h2 - 0.45) * ${fl(0.5 * LK.V)}, 0.0, 0.92)) * (0.9 + 0.2 * h1);
if (h3 > 0.9) wall = mix(wall, fpl.rgb * 0.76, ${fl(Math.min(1, 0.6 * LK.V))});
wall *= vec3(1.0 + ${fl(0.06 * LK.V)} * (h3 - 0.5), 1.0, 1.0 - ${fl(0.06 * LK.V)} * (h3 - 0.5));
vec3 roofc = mix(fpl.rgb, uPale, uRoofK) * (0.9 + 0.2 * h1); if (fract(ft * 3.17) > 0.8) roofc = mix(roofc, fpl.rgb * 0.8, 0.55);
if (pitched) roofc = mix(roofc, fpl.rgb * ${fl(LK.P[0])}, ${fl(LK.P[1])});
vFab = top ? roofc : wall; vWin = vec3((abs(normal.x) > 0.5 ? position.z * aSize.z : position.x * aSize.x) + ft * 9.0, position.y * aSize.y / aHx, top ? 0.0 : 1.0);
// for the roof's edge: how far a point of the top is from its eaves (the two ways), the height of the walls, and where on a pitched roof (0 the eaves, 1 the ridge; -1 a flat roof)
vHse = vec4(bay > 0.5 ? 9.0 : (0.5 - abs(position.x)) * aSize.x, bay > 0.5 ? 9.0 : (0.5 - abs(position.z)) * aSize.z, aSize.y / aHx, pitched ? rdg : -1.0);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vFab; varying vec3 vWin; varying vec4 vHse; uniform vec3 uWin;
float m3dBox(float f, float a, float b, float w) { float e = min(w, 0.3) + 0.0001; return mix(b - a, smoothstep(a - e, a + e, f) * (1.0 - smoothstep(b - e, b + e, f)), 1.0 - clamp(w * 1.7 - 0.2, 0.0, 1.0)); }`)
        .replace('#include <color_fragment>', `diffuseColor.rgb = vFab;
if (vWin.z < 0.5) { float d = min(vHse.x, vHse.y), e = fwidth(d) + 0.00001, see = 1.0 - clamp(e / 0.012 - 0.5, 0.0, 1.0);
  if (vHse.w < -0.5) { float cop = 1.0 - smoothstep(0.012 - e, 0.012 + e, d), ln = (1.0 - cop) * (1.0 - smoothstep(0.021 - e, 0.021 + e, d)); diffuseColor.rgb *= 1.0 + see * (0.06 * cop - 0.13 * ln - 0.035 * (1.0 - cop) * (1.0 - ln)); }   // a flat roof: its coping, the line of shade inside it
  else diffuseColor.rgb *= (1.0 - see * 0.08 * (1.0 - smoothstep(0.011 - e, 0.011 + e, d))) * (0.99 + 0.05 * smoothstep(0.8, 1.0, vHse.w));   // a pitched one: a darker edge at the eaves, lighter along the ridge
} else { float y = vWin.y, fy = fwidth(y) + 0.00001;
  diffuseColor.rgb *= 1.0 - 0.07 * (1.0 - smoothstep(0.02 - fy, 0.02 + fy, y)) * (1.0 - clamp(fy / 0.012 - 0.6, 0.0, 1.0));   // its foot
${LK.K > 0 ? `  vec2 wc = vWin.xy / vec2(0.07, 0.06), wf = fract(wc), fw = vec2(fwidth(wc.x), fwidth(wc.y));
  diffuseColor.rgb *= 1.0 - ${fl(0.31 * LK.K)} * m3dBox(wf.x, 0.26, 0.74, fw.x) * m3dBox(wf.y, 0.32, 0.76, fw.y) * step(y, vHse.z - 0.012) * (1.0 - clamp(max(fw.x, fw.y) * 1.7 - 0.9, 0.0, 1.0));` : ''}
}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uWin.r + uWin.g + uWin.b > 0.0) { vec2 wc = vWin.xy / vec2(${LK.K > 0 ? '0.07' : '0.075'}, 0.06), wi = floor(wc), wf = wc - wi;
  float lit = step(0.6, fract(sin(dot(wi, vec2(12.9898, 78.233))) * 43758.5453)) * step(0.22, wf.x) * step(wf.x, 0.78) * step(0.3, wf.y) * step(wf.y, 0.74);
  float fw = max(fwidth(wc.x), fwidth(wc.y)); totalEmissiveRadiance += uWin * mix(lit, 0.1, clamp(fw * 1.4 - 0.25, 0.0, 1.0)) * vWin.z; }`);
    };
    // the houses' steps (HS): a, a tone of its own (paler or deeper than its neighbours, a breath warmer or cooler); b, a pitched roof deeper and greyer than
    // its walls, a flat one paler; c, by day the windows as faint panes where the night's lit ones are, and a darker band of doors and garages at the foot,
    // both fading to their mean as they come under a few pixels (from afar the houses are a quiet texture)
    const HV = !HS ? '' : `
${ON('a') ? `vec3 wall = mix(fpl.rgb, uPale, clamp(uWallK + (h2 - 0.5) * 0.34, 0.0, 0.9)) * (0.93 + 0.14 * h1); wall *= vec3(1.0 + 0.07 * (h3 - 0.5), 1.0, 1.0 - 0.07 * (h3 - 0.5));` : 'vec3 wall = mix(fpl.rgb, uPale, uWallK) * (0.9 + 0.2 * h1);'}
vec3 roofc = mix(fpl.rgb, uPale, uRoofK) * (0.9 + 0.2 * h1); if (fract(ft * 3.17) > 0.8) roofc = mix(roofc, fpl.rgb * 0.8, 0.55);
${ON('b') ? `if (pitched) roofc = mix(fpl.rgb, uPale, uRoofK * 0.35) * (0.8 + 0.12 * h2); else roofc = mix(wall, uPale, 0.3);` : ''}${PT ? '\n' + PT.HOUSE : ''}
${rows ? `
vRow = vec4(0.);
if (aInfo.y > 1.5) {
  // The roof hue is shared down the block. Give adjoining facades different paint.
  vec3 coat = h1 < .20 ? vec3(.32,.58,.69) : h1 < .38 ? vec3(.87,.46,.35) :
    h1 < .59 ? vec3(.90,.71,.38) : h1 < .78 ? vec3(.39,.66,.56) : vec3(.87,.78,.64);
  wall = mix(wall,coat,.88*(1.-m3dS.x));
  roofc = mix(roofc,roofc*vec3(.75,.78,.83),1.-m3dS.x);
  float side = fract(aInfo.y*3.7) > .5 ? 1. : -1.;
  float face = bay > .5 ? 2. : normal.x > .9 && nearRow > .01 ? 1. : 3.;
  float x = face > 2.5 ? (abs(normal.x)>.9 ? position.z : position.x) : position.z*side;
  vRow = vec4(x, position.y + rdg*fr/aSize.y, top ? 0. : face, abs(normal.x)>.9 ? fr/aSize.y : 0.);
}` : ''}
vFab = top ? roofc : wall; vH = aSize.y / aHx;
vLot = top ? vec3(position.xz*2., (pitched ? 0. : step(.77,h2))) :
  vec3(2.*(abs(normal.x)>.5 ? position.z : position.x),h1,0.);`;
    const HF = !HS || !ON('c') ? '' : `
${rows ? `
float homeLight=0.;
if (vRow.z > .5) {
  float x=vRow.x, y=vRow.y, front=1.-step(1.5,vRow.z);
  float bay=step(1.5,vRow.z)*(1.-step(2.5,vRow.z));
  vec2 fw=fwidth(vRow.xy)+.0001;
  float detail=1.-smoothstep(.025,.11,max(fw.x,fw.y));
  vec3 c=diffuseColor.rgb;
  float top=mix(1.,.85,bay);
  float eave=1.-smoothstep(.019,.019+fw.y,abs(y-top+.02));
  float band=1.-smoothstep(.013,.013+fw.y,abs(y-.465));
  float trim=abs(1.+vRow.w*(1.-2.*abs(x))-y);
  if (vRow.w > .01 && bay < .5 && y>=1.) eave=max(eave,1.-smoothstep(.035,.035+fw.y,trim));
  float corner=smoothstep(.458-fw.x,.46+fw.x,abs(x));
  vec3 ivory=mix(vec3(.95,.84,.67),c,.18+.65*m3dS.x);
  float skirting=1.-smoothstep(.015,.07+fw.y,y);
  c *= .78+.22*smoothstep(.02,.22,y);
  c *= 1.-.23*skirting*detail;
  c *= 1.-.28*smoothstep(top-.15,top-.03,y)*(1.-step(top,y));
  c = mix(c,ivory,detail*max(max(band,eave),corner*.9)*.83);
  // A recessed doorway, two floors of sash windows and a small attic light.
  float dx = abs(x+.225);
  float surround=front*(1.-smoothstep(.112-fw.x,.112+fw.x,dx))*(1.-smoothstep(.422-fw.y,.422+fw.y,y));
  c = mix(c,ivory,surround*detail*.9);
  float door=front*(1.-smoothstep(.084-fw.x,.084+fw.x,dx))*(1.-smoothstep(.38-fw.y,.38+fw.y,y));
  float wx=abs(fract(3.*x+.5)-.5);
  if (front>.5) wx=abs(x+.225)*2.65;
  if (bay>.5) wx=min(abs(x),abs(abs(x)-.159))*6.8;
  float wy=min(abs(y-.252),abs(y-.683));
  float frame=max(wx*4.55,wy*7.4);
  if (front>.5 && y<.46) frame=2.;
  float vent=length(vec2(x*1.28,y-1.-vRow.w*.39))*16.;
  if (vRow.w < .2 || bay > .5) vent=3.;
  frame=min(frame,vent);
  float aa=max(fw.x*6.,fw.y*3.);
  float jamb=1.-smoothstep(.95-aa,1.+aa,frame);
  float pane=1.-smoothstep(.67-aa,.70+aa,frame);
  vec3 glass=mix(vec3(.044,.085,.106),vec3(.21,.33,.41),smoothstep(.63,.78,y));
  c=mix(c,ivory,jamb*detail);
  float sash=(1.-smoothstep(.006,.006+fw.y,wy))*(1.-smoothstep(.013,.039,fw.y));
  c=mix(c,glass,pane*detail*(1.-.64*sash));
  vec3 entry=mix(vec3(.086,.13,.115),vec3(.26,.093,.052),step(.54,vLot.y));
  entry += .14 * smoothstep(.31,.33,y);
  c=mix(c,entry,door*detail);
  if (uWin.r > 0.) {
    float room = floor(x*3.+.5)+step(.46,y)*5.+vLot.y*173.;
${FARN ? '    m3dTn = m3dTone(fract(room*.381+vLot.y*7.), step(.94,fract(room*.77)));\n' : ''}    homeLight = mix(.073,step(.59,fract(room*.618))*pane*(1.-.48*sash),detail);${GLO ? '\n    if (m3dFv.w > 0.) { vec2 gw = m3dHouse(vec2(wx*4.55,wy*7.4)/.68, fract(room*.271), detail); float go = step(.59,fract(room*.618))*detail, gp = pane*(1.-.48*sash); homeGlow = m3dHeat(m3dTn,gw.x)*(go*gp) + m3dTn*(go*.10*(1.-pane)*gw.y) + m3dTn*(.073*(1.-detail)); m3dGs = go*gp*smoothstep(.35,1.5,gw.x); }' : ''}
  }
  diffuseColor.rgb = c;
} else` : ''}
if (vWin.z < .5) {
  // Signed coordinates in roof space. A thin parapet and its shadow disappear at distance.
  vec2 p = vLot.xy;
  float edge = max(abs(p.x),abs(p.y)), aa = fwidth(edge)+.0001;
  float nearRoof = 1.-smoothstep(.045,.20,aa);
  float lip = smoothstep(.918-aa,.918+aa,edge);
  float shade = smoothstep(.83-aa,.83+aa,edge)*(1.-lip);
  float vent = 1.-smoothstep(.16-aa,.16+aa,max(abs(p.x-.41)*.84,abs(p.y+.33)));
  ${rows ? `if(vLot.z < -.5) {
    // Slate and clay ridges. Reserve a parapet for genuinely flat roofs.
    float seam=1.-smoothstep(.021,.025+aa,abs(p.y));
    float fascia=smoothstep(.93-aa,.93+aa,abs(p.x));
    diffuseColor.rgb *= 1.+nearRoof*(.26*seam+.18*fascia-.16*lip);
  } else {` : ''}
  diffuseColor.rgb *= 1.+nearRoof*(.23*lip-.215*shade);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.64,.64,.58),vent*nearRoof*vLot.z*(1.-m3dS.x)*.74);
  ${rows ? '}' : ''}
} else {
  float y=vWin.y, fy=fwidth(y)+.0001;
  float bay=vLot.x, fade=1.-smoothstep(.045,.19,fwidth(bay));
  float full = 1.-smoothstep(.012,.035,fy);
  vec2 grid = vWin.xy / vec2(.077,.062);
  vec2 w = fwidth(grid)+.0001, q=abs(fract(grid)-.5);
  float pane = (1.-smoothstep(.238-w.x*.6,.238+w.x*.6,q.x))*(1.-smoothstep(.268-w.y*.6,.268+w.y*.6,q.y));
  float wall = smoothstep(.015,.028,y)*(1.-smoothstep(vH-.026,vH-.012,y));
  float read = 1.-smoothstep(.18,.68,max(w.x,w.y));
  vec3 c = diffuseColor.rgb;
  float arch = 1.-smoothstep(.135-fwidth(bay),.135+fwidth(bay)+.0001,abs(bay-(vLot.y<.5?-.48:.48)));
  float door = arch * (1.-smoothstep(.066-fy,.066+fy,y))*fade;
  float lintel = full*smoothstep(.06-fy,.06+fy,y)*(1.-smoothstep(.075-fy,.075+fy,y))*arch;
  c *= 1.-vec3(.77,.61,.44)*mix(.238,pane,read)*wall;
  c *= .69+.31*smoothstep(.0,.047,y);
  c *= 1.-.26*full*smoothstep(vH-.032,vH-.009,y);
  c = mix(c,c*vec3(.22,.32,.39),door);
  c += (.105*lintel+.12*full*smoothstep(vH-.012,vH,y))*(1.-m3dS.x);
  diffuseColor.rgb = c;
}
`;
    bld.onBeforeCompile = s => { uni(s);
      if (NEW) { styled(s); s.fragmentShader += '\n// m3d-look\n'; return; }   // (the look's mark: js/map3d.js onShaderError)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + '\nattribute float aHx; uniform vec3 uPale; uniform float uRoofK; uniform float uWallK;\nvarying vec3 vFab; varying vec3 vWin;' + (HS ? '\nvarying float vH; varying vec3 vLot;' + (rows ? ' varying vec4 vRow;' : '') : ''))
        .replace('#include <beginnormal_vertex>', B_NOR).replace('#include <begin_vertex>', B_POS + (HS ? `
bool top = normal.y > 0.5 || uv.x != 0.0, pitched = uv.x != 0.0 && aSize.w > 0.01; float ft = fract(aInfo.y), h1 = fract(ft * 7.31), h2 = fract(ft * 13.7), h3 = fract(ft * 29.3);` + HV + `
vWin = vec3((abs(normal.x) > 0.5 ? position.z * aSize.z : position.x * aSize.x) + ft * 9.0, position.y * aSize.y / aHx, top ? 0.0 : 1.0);${rows ? `
if (vRow.z > .5) vWin.y = vRow.y * .24;
if (pitched && aInfo.y > 1.5) vLot.z = -1.;` : ''}` : `
bool top = normal.y > 0.5 || uv.x != 0.0; float ft = aInfo.y;
vec3 fc = mix(fpl.rgb, uPale, top ? uRoofK : uWallK) * (0.9 + 0.2 * fract(ft * 7.31));
if (top && fract(ft * 3.17) > 0.8) fc = mix(fc, fpl.rgb * 0.8, 0.55);
vFab = fc; vWin = vec3((abs(normal.x) > 0.5 ? position.z * aSize.z : position.x * aSize.x) + ft * 9.0, position.y * aSize.y / aHx, top ? 0.0 : 1.0);`));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFab; varying vec3 vWin; uniform vec3 uWin;' + (GLO ? '\nvec3 homeGlow = vec3(0.0); float rwBx(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }' : '') + (HS ? '\nvarying float vH; varying vec3 vLot;' + (rows ? ' varying vec4 vRow;' : '') : ''))
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vFab;' + HF + (PT && PT.FABF ? '\n' + PT.FABF : '') + (HS ? '\n// m3d-look\n' : ''))
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${rows && ON('c') ? 'if (vRow.z > .5) totalEmissiveRadiance += ' + (FARN ? GLO ? 'mix(uWin*homeLight,homeGlow*(1.05*m3dFw.y),m3dFv.w)' : 'mix(uWin,m3dTn*(1.05*m3dFw.y),m3dFv.w)*homeLight' : 'uWin*homeLight') + '; else ' : ''}if (uWin.r + uWin.g + uWin.b > 0.0) { vec2 wc = vWin.xy / vec2(.077,.062), wi = floor(wc), wf = wc - wi;
  float lit = step(0.6, fract(sin(dot(wi, vec2(12.9898, 78.233))) * 43758.5453)) * step(0.22, wf.x) * step(wf.x, 0.78) * step(0.3, wf.y) * step(wf.y, 0.74);
  float fw = max(fwidth(wc.x), fwidth(wc.y))${GLO ? `, gf = clamp(fw * 1.4 - 0.25, 0.0, 1.0); vec2 ga = max(fwidth(wc) * 0.6, vec2(0.05)); vec3 gl = uWin * mix(lit, 0.1, gf);
  if (m3dFv.w > 0.0) { float gh = fract(sin(dot(wi, vec2(12.9898, 78.233))) * 43758.5453), go = step(0.6, gh), gm = rwBx(wf.x, 0.22, 0.78, ga.x) * rwBx(wf.y, 0.30, 0.74, ga.y), gb = 0.45 + 0.9 * fract(gh * 31.0); vec2 gr = m3dHouse((wf - vec2(0.5, 0.52)) / vec2(0.28, 0.22), fract(gh * 77.0), 1.0 - gf); vec3 gt = m3dTone(fract(gh * 57.0), step(0.94, fract(gh * 17.0))) * m3dFw.y;
    gl = mix(gl, mix((m3dHeat(gt, gr.x * gb * 1.15) * gm + gt * (gb * gr.y * (1.0 - gm)) * (diffuseColor.rgb * 0.7 + 0.02)) * go, gt * 0.1, gf), m3dFv.w); m3dGs = go * gm * (1.0 - gf) * vWin.z * smoothstep(0.35, 1.5, gr.x * gb * 1.15); }
  totalEmissiveRadiance += gl * vWin.z; }` : '; totalEmissiveRadiance += uWin * mix(lit, 0.1, clamp(fw * 1.4 - 0.25, 0.0, 1.0)) * vWin.z; }'}`);
    };
    const tree = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95 });
    // what the key light's shadow pass draws: the same shapes
    const depthOf = (pos, key) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => key; m.onBeforeCompile = s => { uni(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', pos); }; return m; };
    const bldDepth = depthOf(B_POS, 'm3d-fab-bd' + (NEW ? '-n' : '')), treeDepth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
    window.M3D.grove.configure(THREE,tree,treeDepth,HEAD,U,false);
    const treeS = rowsOn ? new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95 }) : null, treeSDepth = rowsOn ? new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}) : null;   // (the trees between the rows)
    if (rowsOn) treeS.shadowSide = THREE.DoubleSide;   // (its crowns are open underneath)
    if (rowsOn) window.M3D.grove.configure(THREE,treeS,treeSDepth,HEAD,U,false,true);
    // the unit building: four walls, two slopes that lie flat when the roof has no pitch, two gable ends
    const bg = (() => {
      const P = [], N = [], V = [], quad = (a, b, c, d, n, uv) => { for (const q of [a, b, c, a, c, d]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); V.push(uv[0], q[3] || 0); } }, h = 0.5;
      quad([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1], [0]); quad([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1], [0]);
      quad([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0], [0]); quad([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0], [0]);
      quad([-h, 1, h], [h, 1, h], [h, 1, 0, 1], [-h, 1, 0, 1], [0, 1, 0], [1]); quad([h, 1, -h], [-h, 1, -h], [-h, 1, 0, 1], [h, 1, 0, 1], [0, 1, 0], [-1]);
      for (const [x, n] of [[h, 1], [-h, -1]]) for (const q of n > 0 ? [[x, 1, h], [x, 1, -h], [x, 1, 0, 1]] : [[x, 1, -h], [x, 1, h], [x, 1, 0, 1]]) { P.push(q[0], q[1], q[2]); N.push(n, 0, 0); V.push(0, q[3] || 0); }
      const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(V), 2)); return g; };
      if (!NEW && !rows) return geo();
      // the looks: the same shapes with each point kept once and an index (30 points a building for 42: less for every house to work out), and
      // the same with a bay on the front wall (x = 0.5; x 1.5 its face, set out by the shader): two sides that lean in, a face, a top that slopes back to the wall
      const once = () => { const at = new Map(), p = [], n = [], v = [], ix = []; for (let k = 0; k < P.length / 3; k++) { const key = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2], N[k * 3], N[k * 3 + 1], N[k * 3 + 2], V[k * 2], V[k * 2 + 1]].join(','); let i = at.get(key); if (i === undefined) { i = p.length / 3; at.set(key, i); p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); n.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); v.push(V[k * 2], V[k * 2 + 1]); } ix.push(i); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); return g; };
      const plain = once();
      const zw = 0.2, zf = 0.12, yf = 0.84, yw = 0.94, bq = (a, b, c, d, n) => { for (const q of [a, b, c, a, c, d]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); V.push(0, 2); } };
      bq([1.5, 0, zf], [1.5, 0, -zf], [1.5, yf, -zf], [1.5, yf, zf], [1, 0, 0]); bq([h, 0, zw], [1.5, 0, zf], [1.5, yf, zf], [h, yw, zw], [0.5, 0, 0.87]);
      bq([1.5, 0, -zf], [h, 0, -zw], [h, yw, -zw], [1.5, yf, -zf], [0.5, 0, -0.87]); bq([1.5, yf, zf], [1.5, yf, -zf], [h, yw, -zw], [h, yw, zw], [0.2, 0.98, 0]);
      plain.bay = once(); return plain;
    })();
    const tg = window.M3D.grove.geometry(THREE,false), tgs = rowsOn ? window.M3D.grove.geometry(THREE,false,true) : null;   // (tgs: the smaller trees between the rows, of half the triangles: there are twice as many)
    function inst(base, data, n, per, cx, cy, cz, up, sizes, mat, depth) {
      const g = new THREE.InstancedBufferGeometry(); for (const k of ['position','normal','uv','aFir','aFirNormal']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]); if (base.index) g.setIndex(base.index);
      if (rows && base === bg.bay) g.userData.plainCount = bg.index.count;
      const ib = new THREE.InstancedInterleavedBuffer(data, per); let o = 0; for (const [name, sz] of sizes) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(ib, sz, o)); o += sz; }
      g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), CS * 0.75 + 3 + up);
      // The old sphere includes an entire 12-unit tile plus a fixed margin even
      // for a single row. Bound the actual instances, including the selected
      // neighborhood lift, bay projections, roof ridges and moving tree crowns.
      if (city && cx>city.left-CS && cx<city.left+city.width/city.scale+CS &&
          cz>city.top-CS && cz<city.top+city.height/city.scale+CS) {
        const centre=g.boundingSphere.center;
        centre.y+=.48;
        let max2=0;
        for(let j=0; j<n*per; j+=per){
          const tree=per===NT;
          const dx=data[j]-cx, dz=data[j+2]-cz;
          const dy=data[j+1]-centre.y;
          const half=tree ? 2*data[j+3] : (data[j+4]+data[j+6])*.5+.061;
          const height=tree ? 4*data[j+3] : data[j+5]+.5*data[j+6]*data[j+7];
          const vertical=Math.max(Math.abs(dy-(tree?.5*data[j+3]:0)),Math.abs(dy+height+.9));
          max2=Math.max(max2,(Math.sqrt(dx*dx+dz*dz)+half)**2+vertical*vertical);
        }
        g.boundingSphere.radius=Math.sqrt(max2)+.03;
      }
      const m = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.n = n; return m;
    }
    // (its trees; between the rows the shape they have from far off, those of the yards first, then those of the streets)
    function trees(c, cx, y, cz, up) {
      if (!c.nt) return null; const few = c.nr && tgs, m = inst(few ? tgs : tg, c.t, c.nt, NT, cx, y, cz, up, [['aPos', 4], ['aInfo', 3]], few ? treeS : tree, few ? treeSDepth : treeDepth);
      if (few) { const near = tgs.userData.near; m.geometry.setDrawRange(near, tgs.index.count - near); m.geometry.userData.yards = c.ny; }
      return m;
    }
    // The trees between the rows that are near enough to be more than a green spot (a unit is 170 pixels and more there: js/map3d/grove.js), of all the chunks in one mesh, in their fuller shape: those in the picture, and PADT
    // round it. Filled again when the eye e (x, y, z, pixels to a unit one unit from it; c: the map's camera, W by H pixels) has moved or turned by half of that; true when it was. A chunk: td its trees, tn how many of them are drawn
    const PADT = 0.8, WD = { mesh: null, cap: 0, e: [1e9, 0, 0, 0, 0, 0, 0], key: 0, b: null };
    function wood(chunks, e, c, W, H, parent, shadow, on) {
      if (!tgs) return false; const R = e.w / 170, near = []; let k = 0;
      if (on) for (const ch of chunks.values()) { if (!ch.t || ch.t.geometry.userData.yards == null || ch.wait || !ch.t.visible) continue; const dx = Math.max(ch.ix * CS - e.x, 0, e.x - (ch.ix + 1) * CS), dz = Math.max(ch.iz * CS - e.z, 0, e.z - (ch.iz + 1) * CS), dy = Math.max(0, e.y - ch.t.userData.box[4]); if (dx * dx + dz * dz + dy * dy < (R + PADT) ** 2) { near.push(ch); k = (Math.imul(k, 31) + ch.id * 7 + ch.t.geometry.instanceCount) | 0; } }
      if (!near.length) { if (WD.mesh) WD.mesh.visible = false; WD.key = 0; return false; }
      let made = false; if (k !== WD.key || Math.hypot(e.x - WD.e[0], e.y - WD.e[1], e.z - WD.e[2]) + Math.abs(R - WD.e[3]) + Math.hypot(c.fx - WD.e[4], c.fy - WD.e[5], c.fz - WD.e[6]) * R > PADT / 2) {
        made = true; WD.key = k; WD.e = [e.x, e.y, e.z, R, c.fx, c.fy, c.fz]; const kx = W / 2 / e.w, ky = H / 2 / e.w; const R2 = (R + PADT) ** 2, at = []; for (const ch of near) { const d = ch.td, n = ch.t.geometry.instanceCount; for (let o = 0; o < n * NT; o += NT) { const x = d[o] - e.x, y = d[o + 1] - e.y, z = d[o + 2] - e.z; if (x * x + y * y + z * z > R2) continue; const f = Math.max(0, x * c.fx + y * c.fy + z * c.fz); if (Math.abs(x * c.rx + z * c.rz) < f * kx + PADT && Math.abs(x * c.ux + y * c.uy + z * c.uz) < f * ky + PADT) at.push(d, o); } }
        const n = at.length / 2; if (n > WD.cap || !WD.mesh) { woodDrop(); WD.key = k; WD.cap = Math.ceil(n * 1.3) + 256; const m = WD.mesh = inst(tgs, new Float32Array(WD.cap * NT), 0, NT, 0, 0, 0, 0, [['aPos', 4], ['aInfo', 3]], treeS, treeSDepth); m.geometry.setDrawRange(0, tgs.userData.near); m.frustumCulled = false; WD.b = m.geometry.attributes.aPos.data; WD.b.setUsage(THREE.DynamicDrawUsage); parent.add(m); }
        const a = WD.b.array; for (let i = 0; i < n; i++) { const d = at[2 * i], o = at[2 * i + 1]; for (let q = 0; q < NT; q++) a[i * NT + q] = d[o + q]; } WD.b.needsUpdate = true; WD.mesh.geometry.instanceCount = n; }
      WD.mesh.visible = WD.mesh.geometry.instanceCount > 0; WD.mesh.castShadow = shadow; return made;
    }
    function woodDrop() { if (WD.mesh) { const g = WD.mesh.geometry; WD.mesh.removeFromParent(); g.index = null; for (const k of ['position', 'normal', 'aFir', 'aFirNormal']) g.deleteAttribute(k); g.dispose(); } WD.mesh = WD.b = null; WD.cap = WD.key = 0; }   // (its own buffer alone: the shape is the chunks' too)
    // the two meshes of a chunk (null where it has nothing), growing with the chunk's slot in the texture
    function mesh(c, slot) {
      for (let i = 0; i < c.nb; i++) c.b[i * NB + 10] = slot; for (let i = 0; i < c.nt; i++) c.t[i * NT + 6] = slot; for (let i = 0; i < c.no; i++) c.o[i * NT + 6] = slot;
      let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < c.nb; i++) { const y = c.b[i * NB + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } for (let i = 0; i < c.nt; i++) { const y = c.t[i * NT + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } for (let i = 0; i < c.no; i++) { const y = c.o[i * NT + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const cx = (c.ix + 0.5) * CS, cz = (c.iz + 0.5) * CS, y = y0 < Infinity ? (y0 + y1) / 2 : 0, up = y0 < Infinity ? (y1 - y0) / 2 : 0;   // (the ground under a chunk is not level)
      if (c.nr) for (let i = 0; i < c.nr; i++) { c.r[i * NR + 10] = slot; const y = c.r[i * NR + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const out = { r: c.nr && RG ? RG.far(c.r, c.nr, cx, y0 < Infinity ? (y0 + y1) / 2 : 0, cz, y0 < Infinity ? (y1 - y0) / 2 : 0) : null, b: c.nb ? inst(c.bays && bg.bay ? bg.bay : bg, c.b, c.nb, NB, cx, y, cz, up, [['aPos', 4], ['aSize', 4], ['aInfo', 3], ['aHx', 1]], bld, bldDepth) : null, t: trees(c, cx, y, cz, up), o: c.no ? inst(tg, c.o, c.no, NT, cx, y, cz, up, [['aPos', 4], ['aInfo', 3]], tree, treeDepth) : null };
      // (what its rows and trees fill, each a box, with room for a place that lifts: js/map3d.js inView)
      const fill = (m, d, n, per, wide, tall) => { if (!m || !c.nr) return; const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let o = 0; o < n * per; o += per) { const h = wide(d, o); for (const [k, v, lo, hi] of [[0, d[o], h, h], [1, d[o + 1], 0.2, tall(d, o) + 1.1], [2, d[o + 2], h, h]]) { b[k] = Math.min(b[k], v - lo); b[k + 3] = Math.max(b[k + 3], v + hi); } } m.userData.box = b; };
      fill(out.r, c.r, c.nr, NR, (d, o) => (d[o + 4] + d[o + 6]) / 2 + 0.07, (d, o) => d[o + 5] + d[o + 6] * 0.5); for (const [m, d, n] of [[out.t, c.t, c.nt], [out.o, c.o, c.no]]) fill(m, d, n, NT, (d, o) => d[o + 3] * 2.5, (d, o) => d[o + 3] * 5);
      return out;
    }
    const RG = rowsOn && HS ? rowGL(THREE, U, PT, HEAD, uni, inst) : null;
    return { mesh, wood, woodDrop, rows: RG, mats: Object.assign({ bld, tree, bldDepth, treeDepth }, treeS ? { treeS, treeSDepth } : {}, RG ? RG.mats : {}), tris: { b: 14, t: tg.index.count / 3, bay: 22 } };
  }

  // ---- drawing the rows (RMAX and what follows it, above) ----
  // Two shapes for one terrace. From afar a box with no floor (10 triangles), its houses, their windows and their roofs told apart by the shader alone. Within
  // uNear of a point a little ahead of the middle of the view every house has its own height, steps down the hill, a gable or a cornice, a bay, front steps or a drive (32
  // triangles, 28 without the steps): two meshes, filled again as the view moves (near), so it costs two draws. The two never show together: both ask how far the terrace's
  // middle is. The near form sinks into the far one towards the edge of its circle (nk), so nothing jumps.
  function rowGL(THREE, U, PT, HEAD, uni, inst) {
    const uNear = { value: new THREE.Vector3(0, 0, -1) }, C = new THREE.Color(), lin = h => { C.set(h); return `vec3(${C.r.toFixed(4)},${C.g.toFixed(4)},${C.b.toFixed(4)})`; }, pal = a => `vec3[${a.length}](${a.map(lin).join(',')})`;
    // a number of house j of a terrace, 0 to 1, for the property k: from a house to the next it moves by about two fifths, so neighbours are never alike
    const HASH = `${FIX3 ? 'float rJ = 0.0; ' : ''}float rowN(float sd, float j, float k) { return fract(sd * (17.0 + k * 3.7) + ${FIX3 ? '(j + rJ)' : 'j'} * (0.365 + 0.065 * fract(k * 0.618)) + k * 0.271); }`;
    // what the house is: gable, bay, which side its door is on
    // (lk: whose looks it has, a building of flats those of the houses of its time; ks: the family those are of, 0 tall narrow fronts with bays, 1 stucco over a garage, 2 in a garden). One house's line from the next: the walls between houses, moved a little where the widths spread
    const WHAT = `
float rowLook(float k) { return k < 5.5 ? k : k < 7.5 ? k - 6.0 : k < 11.5 ? k : k - 4.0; }
#define ROWK(k) (k > 8.5 ? 1.0 : k > 7.5 ? 0.0 : k)
float rowEdge(float sd, float q, float cnt, float wv) { return q + (q > 0.5 && q < cnt - 0.5 ? wv * (rowN(sd, q, 10.0) - 0.5) : 0.0); }
float rowGable(float sd, float j, float lk) { return step(rowN(sd, j, 1.0), lk < 0.5 ? 0.36 : lk > 1.5 && lk < 2.5 ? 0.72 : lk > 7.5 && lk < 8.5 ? 0.12 : -1.0); }
float rowBay(float sd, float j, float lk) { return step(rowN(sd, j, 2.0), lk < 0.5 ? 0.8 : lk < 1.5 ? 0.62 : lk < 2.5 ? 0.35 : lk < 7.5 ? -1.0 : lk < 8.5 ? 0.74 : lk < 9.5 ? 0.18 : lk < 10.5 ? 0.24 : 0.42); }
float rowRed(float sd, float j, float lk, float ex) { return lk > 0.5 && lk < 2.5 && ex < 31.5 ? step(rowN(sd, j, 12.0), lk < 1.5 ? 0.13 : 0.34) * mod(floor(ex / 16.0), 2.0) : 0.0; }   // (a whole roof of clay tiles)
float rowTile(float sd, float j, float lk, float ex) { return lk > 0.5 && lk < 1.5 && ex < 31.5 ? step(rowN(sd, j, 3.0), 0.38) * mod(floor(ex / 16.0), 2.0) : 0.0; }
// whether house j is the one on a corner, and which: -1 the first of the row, 1 the last, 0 no; and whether it has a round bay there (Victorians and Edwardians)
float rowEnd(float ex, float j, float cnt) { float q = ex > 31.5 ? 0.0 : mod(ex, 4.0); return j < 0.5 && mod(q, 2.0) > 0.5 ? -1.0 : j > cnt - 1.5 && j < cnt - 0.5 && q > 1.5 ? 1.0 : 0.0; }
float rowTurret(float sd, float lk) { return lk < 0.5 || (lk > 7.5 && lk < 8.5) ? step(fract(sd * 41.0), 0.55) : 0.0; }
float rowSide(float sd, float j) { return fract(sd * 5.3) < 0.5 ? 1.0 : -1.0; }`;
    // The unit shapes. position: the point (its meaning is the part's own); normal: three numbers more for the part; uv: the house (-1: the whole terrace's box), the part:
    // 0 the front, 1 the back, 2 the wall between two houses, 3 the roof, 4 the gables, 5 the bay, 6 the cornice, 7 the front steps or the drive, 8 an end of the box, 9 behind a wall between two
    let lite = 0; const STEPS = 2.8;   // (lite: how much of the near shape is drawn further than STEPS from the middle: no front steps)
    const geo = near => {
      const at = new Map(), p = [], n = [], v = [], ix = [], h = 0.5;
      const pt = (q, j, part) => { const key = q.join() + ',' + j + ',' + part; let i = at.get(key); if (i === undefined) { i = v.length / 2; at.set(key, i); p.push(q[0], q[1], q[2]); n.push(q[3] || 0, q[4] || 0, q[5] || 0); v.push(j, part); } return i; };
      const tri = (j, part, a, b, c) => ix.push(pt(a, j, part), pt(b, j, part), pt(c, j, part)), quad = (j, part, a, b, c, d) => { tri(j, part, a, b, c); tri(j, part, a, c, d); };
      const shell = (j, flat) => {
        quad(j, 0, [h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h]); quad(j, 1, [-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h]);
        if (flat) { quad(j, 3, [-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h]); return; }
        quad(j, 3, [-h, 1, h, 1], [h, 1, h, 1], [h, 1, 0, 1], [-h, 1, 0, 1]); quad(j, 3, [h, 1, -h, -1], [-h, 1, -h, -1], [-h, 1, 0, -1], [h, 1, 0, -1]);
        tri(j, 4, [h, 1, h, 1], [h, 1, -h, 1], [h, 1, 0, 1]); tri(j, 4, [-h, 1, -h, -1], [-h, 1, h, -1], [-h, 1, 0, -1]); };
      if (!near) { shell(-1, true); quad(-1, 8, [-h, 0, h, 1], [h, 0, h, 1], [h, 1, h, 1], [-h, 1, h, 1]); quad(-1, 8, [h, 0, -h, -1], [-h, 0, -h, -1], [-h, 1, -h, -1], [h, 1, -h, -1]); }
      else {
        // (one house, and the wall between it and the one before it: from the one's top to the other's, so it turns to face the lower of them by itself; house 1 here: the wall after the last one)
        // (and, part 9, the piece of the deeper one's wall that stands out behind the other)
        for (const j of [0, 1]) quad(j, 2, [h, 0, 0], [-h, 0, 0], [-h, 1, 0], [h, 1, 0]); shell(0);
        quad(0, 5, [h, 0, 1, 1, 0], [h, 0, -1, 1, 0], [h, 1, -1, 1, 0], [h, 1, 1, 1, 0]); quad(0, 5, [h, 0, 1, 0, 1], [h, 0, 1, 1, 1], [h, 1, 1, 1, 1], [h, 1, 1, 0, 1]); quad(0, 5, [h, 0, -1, 1, -1], [h, 0, -1, 0, -1], [h, 1, -1, 0, -1], [h, 1, -1, 1, -1]);
        quad(0, 6, [h, 1, h, 1, 0], [h, 1, -h, 1, 0], [h, 1, -h, 0, 0], [h, 1, h, 0, 0]); quad(0, 6, [h, 0, h, 1, 1], [h, 0, -h, 1, 1], [h, 1, -h, 1, 1], [h, 1, h, 1, 1]); quad(0, 9, [h, 0, 0], [-h, 0, 0], [-h, 1, 0], [h, 1, 0]); lite = ix.length;
        quad(0, 7, [h, 0, 1, 1, 0], [h, 0, -1, 1, 0], [h, 1, -1, 0, 0], [h, 1, 1, 0, 0]); tri(0, 7, [h, 0, 1, 0, 1], [h, 0, 1, 1, 1], [h, 1, 1, 0, 1]); tri(0, 7, [h, 0, -1, 1, -1], [h, 0, -1, 0, -1], [h, 1, -1, 0, -1]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); return g;
    };
    const farG = geo(false), nearG = geo(true);
    const K = RKH.toFixed(4);
    // where a point stands (rp, in the terrace's own frame, from the ground at its middle), which way it faces (rn), and what the fragments are told
    // (FIX3: aX holds the row's extra number under 256, then the number of its first house in the row it was split from, rJ, and from 2048 the foundation at its corners: set3)
    const EXA = FIX3 ? 'rJ = mod(floor(aX / 256.0), 8.0); ' : '', EX = FIX3 ? 'mod(aX, 256.0)' : 'aX';
    const CALC = `
${EXA}float fg = fabGrow(aPos.xz); vec4 fpl = fabPlace(); float rq = floor(aInfo.y), sd = aInfo.y - rq, cnt = mod(rq, 8.0) + 1.0, k0 = mod(floor(rq / 8.0), 16.0), lk = rowLook(k0), ks = ROWK(lk), one = k0 > 11.5 || (k0 > 5.5 && k0 < 7.5) ? 1.0 : 0.0;
float hv = mod(floor(rq / 128.0), 8.0) * ${HV.toFixed(3)}, dc = mod(floor(rq / 1024.0), 4.0), wv = floor(rq / 4096.0) * ${WV.toFixed(3)}, dv = dc < 0.5 ? 0.0 : dc < 1.5 ? ${DV[1].toFixed(3)} : ${DV[2].toFixed(3)};
float dp = aSize.x, rise = aSize.y, W = aSize.z, sl = aSize.w, ff = aHx, j = uv.x + aJ, part = uv.y, e0 = rowEdge(sd, j, cnt, wv), e1 = rowEdge(sd, j + 1.0, cnt, wv), hw = W / cnt * max(e1 - e0, 0.05);
float dF = distance(aPos.xz, uNear.xy), nk = 1.0 - smoothstep(uNear.z * 0.8, uNear.z * 0.99, dF);
float on = step(dF, uNear.z) * step(uv.x * (cnt - 0.5), j) * step(part > 8.5 ? 0.02 : -1.0, nk * dv * step(0.5, aJ));   // (the wall at the terrace's far end: its last house's)
float drop = abs(ff) + abs(sl) * hw * 0.5 + 0.09, side = rowSide(sd, j);
#define ROWH(q) (rise * (1.0 + nk * hv * (rowN(sd, q, 5.0) - 0.5)))
#define ROWD(q) (dp * (1.0 + nk * dv * (dc < 1.5 ? -rowN(sd, q, 11.0) : rowN(sd, q, 11.0) - 0.5)))
#define ROWC(q) ((0.5 * (rowEdge(sd, q, cnt, wv) + rowEdge(sd, q + 1.0, cnt, wv)) / cnt - 0.5) * W)
float ex = ${EX}, grd = step(31.5, ex),${ROW_CLEAR ? ' civ = step(95.5, ex), hip = step(98.5, ex),' : ''} end = rowEnd(ex, j, cnt), tur = abs(end) * rowTurret(sd, lk) * step(0.02, nk);
float gab = (grd > 0.5 ? ${ROW_CLEAR ? '1.0 - civ + hip' : '1.0'} : rowGable(sd, j, lk) * (1.0 - tur)) * nk * (1.0 - one), pitch = ks < 0.5 ? 0.92 : 0.42, rid = gab * hw * 0.5 * pitch;
float cj = ROWC(j), z = cj + position.z * hw, H = ROWH(j), dj = ROWD(j), bx = mix(dp * 0.5 - dj, dp * 0.5, position.x + 0.5);
float gz = sl * mix(z, cj, nk);
float bay = max(rowBay(sd, j, lk) * (1.0 - grd), tur), tile = rowTile(sd, j, lk, ex), corn = (1.0 - rowGable(sd, j, lk) * (1.0 - one) * (1.0 - tur)) * (ks < 0.5 ? 1.0 : tile) * nk, pH = corn * 0.006 * ${K}, bo = (ks < 0.5 ? 0.0135 : 0.0085) * bay * nk;
vec3 rp = vec3(bx, 0.0, z), rn = vec3(0.0, 1.0, 0.0); float kd = 0.0, ax = j + 0.5 + position.z * 0.996, hv0 = 0.0, hv1 = H, rx = bx;
if (part < 1.5) { float g0 = part < 0.5 ? ff : -ff; rp.y = gz + mix(-drop, H + (part < 0.5 ? pH : 0.0), position.y); rn = vec3(part < 0.5 ? 1.0 : -1.0, 0.0, 0.0); hv0 = gz + g0; hv1 = gz + H; kd = part < 0.5 ? 1.0 : 2.0; }
else if (part < 2.5) { float zb = (e0 / cnt - 0.5) * W, jl = j - 1.0;
  float ta = j < 0.5 ? sl * zb - drop : sl * mix(zb, ROWC(jl), nk) + ROWH(jl), tb = j > cnt - 0.5 ? sl * zb - drop : sl * mix(zb, cj, nk) + ROWH(j);
  float up = step(ta, tb); rx = mix(dp * 0.5 - (up > 0.5 ? ROWD(j) : ROWD(jl)), dp * 0.5, position.x + 0.5); rp = vec3(rx, mix(ta, tb, position.y), zb); rn = vec3(0.0, 0.0, up > 0.5 ? -1.0 : 1.0); hv0 = sl * zb; hv1 = max(ta, tb); kd = 3.0; ax = up > 0.5 ? j + 0.01 : j - 0.01; }
else if (part < 3.5 && tur > 0.5) { if (normal.x > 0.0) { z = cj + (position.z > 0.1 ? 0.5 : -0.5) * hw; ax = j + 0.5 + (position.z > 0.1 ? 0.498 : -0.498); rp = vec3(bx, sl * mix(z, cj, nk) + H, z); }   // (one flat piece; the other is the pointed roof of the corner's round bay, four slopes)
  else { bool sx = position.x > 0.0, lo = position.z < -0.1; float a = min(0.022, hw * 0.5), b = 0.0125, hat = mix(0.004, 0.030 * ${K}, step(0.45, fract(sd * 97.0)) * step(lk, 0.5)); vec2 q = lo ? (sx ? vec2(-a) : end > 0.0 ? vec2(-a, b) : vec2(b, -a)) : sx ? (end > 0.0 ? vec2(b, -a) : vec2(-a, b)) : vec2(-0.5 * (a - b));
    if (hat < 0.005) { a = min(0.021, hw * 0.48); q = lo == (sx == end > 0.0) ? (lo ? vec2(0.0, -a) : vec2(-0.0065, 0.0105)) : lo ? vec2(-a, 0.0) : vec2(0.0105, -0.0065); }   // (flat: what the bay's three faces stand round, no more)
    hv1 = gz + H; rp = vec3(dp * 0.5 + q.x * nk, gz + H + pH + (!lo && !sx ? hat : 0.001) * nk, cj + (0.5 * hw + q.y * nk) * end); rn = hat > 0.005 ? normalize(vec3(q.x * 40.0, 0.8, q.y * 40.0 * end)) : vec3(0.0, 1.0, 0.0); kd = 11.0; rx = hat > 0.005 ? 1.0 : 0.0; } }
else if (part < 3.5) { float r0 = 1.0 - 2.0 * abs(position.z); rp.y = gz + H + r0 * rid; rn = normalize(vec3(0.0, 1.0, normal.x * gab * pitch)); kd = 0.0;${ROW_CLEAR ? ' rp.x = rx = bx - r0 * hip * sign(position.x) * min(hw * 0.5, dp * 0.45);' : ''} }
else if (part < 4.5) { rp.y = gz + H + (1.0 - 2.0 * abs(position.z)) * rid; rn = vec3(normal.x, 0.0, 0.0); hv0 = gz + ff * normal.x; hv1 = gz + H; kd = normal.x > 0.0 ? 4.0 : 2.0;${ROW_CLEAR ? ' if (civ > 0.5) { rp.x = rx = bx - (1.0 - 2.0 * abs(position.z)) * hip * normal.x * min(hw * 0.5, dp * 0.45); rn = normalize(vec3(normal.x * pitch, 1.0, 0.0)); kd = 0.0; }' : ''} }   // (a public building's: hipped, its ends sloping as its sides do)
else if (part < 5.5 && tur > 0.5) { float s1 = position.z * end, a = min(0.021, hw * 0.48), zc = cj + 0.5 * end * hw; vec2 q = normal.x > 0.5 ? (s1 > 0.0 ? vec2(-0.0065, 0.0105) : vec2(0.0105, -0.0065)) : s1 > 0.0 ? vec2(-a, 0.0) : vec2(0.0, -a);   // (the round bay of a corner: three faces from the front round to the side)
  hv0 = gz + ff; hv1 = gz + H; rp = vec3(dp * 0.5 + q.x * nk, mix(gz - drop, hv1 + pH, position.y), zc + q.y * end * nk);
  rn = normal.y == 0.0 ? normalize(vec3(1.0, 0.0, end)) : normal.y * end > 0.0 ? normalize(vec3(0.42, 0.0, end)) : normalize(vec3(1.0, 0.0, end * 0.42)); kd = normal.y == 0.0 ? 5.0 : 6.0; ax = j + 0.5 + side * (0.17 + (normal.y == 0.0 ? position.z * 0.095 : normal.y * mix(0.215, 0.095, normal.x))); }
else if (part < 5.5) { float sq = ks < 0.5 ? step(0.72, rowN(sd, j, 4.0)) : 0.6, zc = side * (ks < 0.5 ? 0.17 : 0.14), zz = zc + position.z * mix(0.27, mix(0.165, 0.27, sq), normal.x); on *= bay * step(0.02, nk);
  hv0 = gz + ff; hv1 = gz + H; rp = vec3(dp * 0.5 + normal.x * bo, mix(ks < 0.5 ? gz - drop : mix(hv0, hv1, 0.47), mix(hv0, hv1, ks < 0.5 ? 0.985 : 0.9), position.y), cj + zz * hw);
  rn = normal.y == 0.0 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(bo * 1.6, 0.0, normal.y * mix(0.105, 0.0001, sq) * hw + normal.y * 0.004)); rn = normal.y == 0.0 ? rn : normalize(vec3(mix(0.62, 0.05, sq), 0.0, normal.y * 0.8)); kd = normal.y == 0.0 ? 5.0 : 6.0; ax = j + 0.5 + zz; }
else if (part < 6.5) { on *= step(0.02, corn); float tl = tile, o = tl > 0.5 ? 0.011 + bo : bo + 0.0055; float yo = tl > 0.5 ? -0.011 : 0.0; hv0 = gz + ff; hv1 = gz + H;
  rp = vec3(dp * 0.5 + mix(-0.006, o * nk, normal.x), gz + H + pH + (normal.x > 0.5 ? yo * ${K} : tl * 0.004) - (normal.y > 0.5 ? (1.0 - position.y) * (tl > 0.5 ? 0.0025 : 0.0125) * ${K} : 0.0), z);
  rn = normal.y > 0.5 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(tl * 0.65, 1.0, 0.0)); kd = tl > 0.5 ? 8.0 : 7.0; rx = normal.y; }
else if (part < 7.5) { float ns = nk * (1.0 - smoothstep(${(STEPS * 0.8).toFixed(2)}, ${STEPS.toFixed(2)}, dF)); on *= step(0.02, ns) * step(ks, 2.5) * (1.0 - grd) * step(abs(ff), 0.045); float st = step(ks, 0.5), zz = (st > 0.5 ? -side * 0.29 : side * 0.14) + position.z * (st > 0.5 ? 0.125 : 0.235), o = (st > 0.5 ? 0.0125 : 0.0145) * ns;
  hv0 = gz + ff; hv1 = gz + H; float gs = ff / (dp * 0.5) * o * normal.x + sl * zz * hw * nk;
  rp = vec3(dp * 0.5 + normal.x * o, hv0 + gs + mix(0.0015, st > 0.5 ? 0.021 * ${K} : 0.0045, position.y) * ns, cj + zz * hw); rn = normal.y == 0.0 ? normalize(vec3(st * 0.5, 1.0, 0.0)) : vec3(0.0, 0.0, normal.y); kd = st > 0.5 ? 9.0 : 10.0; rx = normal.x; ax = j + 0.5 + zz; }
else { float zb = (e0 / cnt - 0.5) * W, jl = j - 1.0, da = ROWD(jl), db = ROWD(j), up = step(da, db), jd = up > 0.5 ? j : jl, g = sl * mix(zb, ROWC(jd), nk), t = g + ROWH(jd);
  rx = dp * 0.5 - (position.x > 0.0 ? da : db); rp = vec3(rx, mix(g - drop, t, position.y), zb); rn = vec3(0.0, 0.0, up > 0.5 ? -1.0 : 1.0); hv0 = sl * zb; hv1 = t; kd = 3.0; ax = up > 0.5 ? j + 0.01 : j - 0.01; }
float rv = (rp.y - hv0) / max(hv1 - hv0, 0.01);`;
    // the far form's: a box with the terrace's middle height, its flat top lying as the ground does
    const FARC = `
${EXA}float fg = fabGrow(aPos.xz); vec4 fpl = fabPlace(); float rq = floor(aInfo.y), sd = aInfo.y - rq, cnt = mod(rq, 8.0) + 1.0, k0 = mod(floor(rq / 8.0), 16.0), lk = rowLook(k0), ks = ROWK(lk), one = k0 > 11.5 || (k0 > 5.5 && k0 < 7.5) ? 1.0 : 0.0, small = step(2.5, mod(floor(rq / 1024.0), 4.0)), hv = mod(floor(rq / 128.0), 8.0) * ${HV.toFixed(3)}, wv = floor(rq / 4096.0) * ${WV.toFixed(3)}, rise = aSize.y, ex = ${EX};
float dp = aSize.x, dj = dp, H = aSize.y, W = aSize.z, part = uv.y, hw = W / cnt, on = max(small, step(2.5, ks)) > 0.5 ? 1.0 : 1.0 - step(distance(aPos.xz, uNear.xy), uNear.z);
float z = position.z * W, gz = aSize.w * z, g0 = part < 0.5 ? aHx : part < 1.5 ? -aHx : 0.0;
vec3 rp = vec3(position.x * dp, gz + mix(-abs(aHx) - 0.09, H, position.y), z), rn = part < 0.5 ? vec3(1.0, 0.0, 0.0) : part < 1.5 ? vec3(-1.0, 0.0, 0.0) : part < 3.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, normal.x);
float kd = part < 0.5 ? 1.0 : part < 1.5 ? 2.0 : part < 3.5 ? 0.0 : 3.0, ax = part > 4.5 ? (normal.x > 0.0 ? cnt - 0.01 : 0.01) : (position.z + 0.5) * cnt, rx = position.x * dp, hv0 = gz + g0, hv1 = gz + H;
float rv = (rp.y - hv0) / max(hv1 - hv0, 0.01);`;
    const POS = `vec3 transformed = fabTurn(vec3(rp.x, rp.y * fg, rp.z) * on, aPos.w) * step(0.02, fg) + vec3(aPos.x, aPos.y + fpl.a, aPos.z);`;
    const VARY = `varying vec4 vRow; varying vec4 vRg; flat varying vec4 vRs; flat varying vec4 vRh; flat varying vec3 vPl; flat varying vec3 vZv; varying vec3 vWin; varying vec4 vVd;`;
    const matOf = (CALC, key) => { const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.86 }); if (PT) mat.defines.PAINT_BUILDING = 1; if (window.M3D.far) { mat.defines.M3D_WIN = 1; mat.defines.m3dPl = 'vPl'; } if (key === 'f') mat.defines.ROW_FAR = 1;
    mat.customProgramCacheKey = () => 'm3d-row' + key + (PT ? '-p' : '');
    mat.onBeforeCompile = s => { uni(s); s.uniforms.uNear = uNear;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + `\nattribute float aHx; attribute float aX; ${key === 'n' ? 'attribute float aJ;' : ''} uniform vec3 uNear; ${VARY}\n${HASH}\n${WHAT}`)
        .replace('#include <beginnormal_vertex>', CALC + '\nvec3 objectNormal = fabTurn(rn, aPos.w);')
        .replace('#include <begin_vertex>', POS + `
vRow = vec4(ax, rv, kd, hv1 - hv0); vRg = vec4(rx, dp, hw, rp.x); vRs = vec4(sd, cnt, ks, one + 2.0 * lk); vRh = vec4(rise * ${(RM / 1.25 / RKH).toFixed(3)}, hv, wv, ${FIX3 ? 'aX' : 'ex'}); vPl = fpl.rgb; vZv = normalMatrix * fabTurn(vec3(0.0, 0.0, 1.0), aPos.w); vVd = vec4(fabTurn((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition, -aPos.w), dj);   // (vZv: along the terrace, as the eye sees it; vVd: the way the eye looks, as the terrace lies, and how deep the house is)
vWin = vec3(ax, ks < 2.5 ? max(rv, 0.0) * 0.24 : max(rp.y - hv0, 0.0) / 0.5, kd < 0.5 || kd > 6.5 ? 0.0 : 1.0);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${VARY} uniform vec3 uWin; uniform vec3 uPale; uniform float uRoofK;\n${HASH}\n${WHAT}
const vec3 rwV[12] = ${pal(['#5f8db3', '#b56a5a', '#dcab4c', '#7fa076', '#a088ac', '#dd9880', '#438886', '#cc919c', '#f0e4c8', '#90bbd0', '#56729a', '#ead59c'])};
const vec3 rwE[11] = ${pal(['#e8d2a2', '#86a69c', '#c79a80', '#9fb9cd', '#d9b8a4', '#7992ac', '#f0e6cd', '#b4b88a', '#d09c9a', '#dcbe78', '#cbd6cd'])};
const vec3 rwP[7] = ${pal(['#efe3c6', '#cbd9bd', '#e8c79a', '#b9d3de', '#f5eee0', '#e2b59c', '#d9d4e0'])};
const vec3 rwN[8] = ${pal(['#d8bd8c', '#b98f66', '#e6dcc8', '#a8785a', '#b9c3c0', '#ecdcc0', '#8fa3a6', '#c98f6c'])};
const vec3 rwM[8] = ${pal(['#f1f0ea', '#6f7a84', '#c1854c', '#dfe1dd', '#8d9aa3', '#cdb596', '#505a66', '#a5523c'])};
const vec3 rwS[11] = ${pal(['#f8c79e', '#b6e0c4', '#9fcdec', '#f8dc7c', '#f4aea8', '#c9bdea', '#faedd0', '#f3b181', '#93d2cc', '#fcf4e2', '#f6d0c4'])};
const vec3 rwH[8] = ${pal(['#e6cd9a', '#c08a58', '#8fa57e', '#f1e6cf', '#9bb6c6', '#d29c66', '#e2b295', '#7f97a6'])};
const vec3 rrV[10] = ${pal(['#666b75', '#4f545d', '#7e848d', '#ccd2d7', '#595d66', '#756a63', '#959ba2', '#50555f', '#dadfe1', '#b4bbc1'])};
const vec3 rrG[7] = ${pal(['#6b5248', '#50565f', '#5c4a43', '#4d5a5c', '#735c4c', '#444a54', '#64564f'])};
const vec3 rrS[9] = ${pal(['#727882', '#d0d6da', '#575c66', '#989ea6', '#877c72', '#bfc7cd', '#636974', '#d9dee0', '#858b94'])};
const vec3 rrT[3] = ${pal(['#a25440', '#8f4837', '#b0664e'])};
const vec3 rrI[5] = ${pal(['#d9dbd8', '#bfc5c7', '#eceae2', '#a7b0b4', '#bcb2a2'])};
const vec3 rgP[6] = ${pal(['#f7f3e8', '#f3ecd8', '#fbf8f0', '#b8654a', '#eee3c8', '#f5f0e2'])};
const vec3 rgE[6] = ${pal(['#ecd9b4', '#d9b98c', '#c4d0c2', '#e8c7a4', '#b9c8d2', '#f0e6cf'])};
${ROW_CLEAR ? `const vec3 rcW[3] = ${pal(['#e2d6bd', '#efe3c8', '#d6cdbd'])};
const vec3 rcR[3] = ${pal(['#b9b8b0', '#7f858a', '#9a5a48'])};
` : ''}const vec3 rwI[6] = ${pal(['#d6cfbf', '#a9b7bb', '#e6decc', '#8fa3a8', '#c5a886', '#b9beb8'])};
const vec3 rwC[6] = ${pal(['#b4493a', '#3b6d95', '#3f8768', '#d8822c', '#8b9398', '#e0d9cb'])};
#define FLH(h, k) clamp(floor(((h) - ((k) < 0.5 ? 1.3 : 0.0)) / 3.15 + 0.5), 1.0, 7.0)
float rwB(vec2 p, vec2 c, vec2 h, vec2 a) { vec2 q = 1.0 - smoothstep(h - a, h + a, abs(p - c)); return q.x * q.y; }`)
        .replace('#include <color_fragment>', FRAG + (PT && PT.FABF ? '\n' + PT.FABF : '') + '\n// m3d-look\n')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (rwSl != 0.0) normal = normalize(normal + vZv * rwSl);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += ' + (FARN ? 'mix(uWin, m3dTn * (1.1 * m3dFw.y), m3dFv.w)' : 'uWin') + ' * rwLit;' + (GLO ? '\nif (m3dFv.w > 0.0) { totalEmissiveRadiance += m3dTn * (rwHa * m3dFv.w * m3dFw.y) * (diffuseColor.rgb * 0.75 + 0.02); m3dGs = rwGs; }' : ''));
    }; return mat; };
    // what shows of a foundation of more than SEAT_F (FIX3): a storey of its own under the house, darker than its walls, a string course over it. To the street a garage door as wide as the house's own, with a row of windows over it where the drop is more than a storey; on the other sides, and all round a building in its own grounds, a
    // small window to every 3.4 m, as many rows of them as there are storeys. bE: how deep it goes at the row's corners, and bd how far down this point is, both in metres of the house
    const BASE = `  if (vRh.w > 2047.5 && kd > 0.5 && kd < 6.5 && v < 0.0) { float bq = floor(vRh.w / 2048.0), M = ${(RM / 1.25 / RKH).toFixed(3)}, bd = -v * H * M; vec4 bE = vec4(mod(bq, 8.0), mod(floor(bq / 8.0), 8.0), mod(floor(bq / 64.0), 8.0), floor(bq / 512.0)) * ${(0.75 / 1.25 / RKH).toFixed(4)};
    float fr = kd < 1.5 || kd > 4.5 ? 1.0 - grd : 0.0, ay = fw.y * H * M, dt = 1.0 - smoothstep(0.35, 1.3, ay), st = floor(bd / 3.0), sy = bd - 3.0 * st; vec3 b = wall * 0.46; b = mix(b, mix(wall, ivory, 0.5) * 0.9, 1.0 - smoothstep(0.22 - ay, 0.22 + ay, bd));
    if (fr > 0.5) { vec2 e = mix(bE.yx, bE.wz, one > 0.5 ? (j + 0.5) / cnt : clamp((j + 0.5) / cnt, 0.0, 1.0)); float top = e.x > 4.3 ? 3.2 : 0.42, g = (1.0 - smoothstep(0.27 - fw.x, 0.27 + fw.x, abs(u - 0.12))) * smoothstep(top - ay, top + ay, bd), gi = (1.0 - smoothstep(0.235 - fw.x, 0.235 + fw.x, abs(u - 0.12))) * smoothstep(top + 0.16 - ay, top + 0.16 + ay, bd) * step(1.2, e.x);
      vec3 dc = a2 < 0.45 ? ivory * 0.92 : a2 < 0.7 ? ${lin('#9b7350')} : mix(wall, ivory, 0.35) * 0.82; dc *= mix(0.3, 1.0, S) * (1.0 - 0.20 * step(0.80, fract(bd / 0.55)) * (1.0 - smoothstep(0.08, 0.25, ay)));
      b = mix(b, ivory * mix(0.3, 1.0, S), 0.75 * g * dt * step(1.2, e.x)); b = mix(b, dc, gi); if (top > 1.0) { float w0 = rwB(vec2(abs(u) - 0.22, bd), vec2(0.0, 1.55), vec2(0.115, 0.72), vec2(fw.x, ay)), w1 = rwB(vec2(abs(u) - 0.22, bd), vec2(0.0, 1.55), vec2(0.085, 0.58), vec2(fw.x, ay)); b = mix(b, mix(ivory * mix(0.3, 1.0, S), vec3(0.07, 0.11, 0.14), w1), w0 * dt); } }
    else { float sd3 = step(2.5, kd), al = sd3 > 0.5 ? vRg.w : (vRow.x - 0.5 * cnt) * hw, L = sd3 > 0.5 ? dp : cnt * hw, n = max(1.0, floor(L / 0.024)), g = (al / L + 0.5) * n, gi = clamp(floor(g), 0.0, n - 1.0), f0 = (gi + 0.5) / n, e = sd3 > 0.5 ? mix(mix(bE.x, bE.y, f0), mix(bE.z, bE.w, f0), step(0.5, vRow.x / cnt)) : mix(bE.x, bE.z, f0); vec2 aq = vec2((sd3 > 0.5 ? fD : fA * hw) * 0.6 * n / L + 1e-4, ay), q = vec2(g - gi - 0.5, sy); dt *= 1.0 - smoothstep(0.2, 0.5, aq.x);
      float on = step(2.0 + 3.0 * st, e), w0 = on * rwB(q, vec2(0.0, 1.35), vec2(0.22, 0.62), aq), w1 = on * rwB(q, vec2(0.0, 1.35), vec2(0.15, 0.48), aq); b = mix(b, mix(ivory * mix(0.3, 1.0, S), vec3(0.07, 0.11, 0.14), w1), w0 * dt); }
    c = b * (kd == 2.0 || kd == 3.0 ? 0.95 : 1.0); rwLit = 0.0; }
`;
    const FRAG = `
float rwLit = 0.0, rwSl = 0.0;${GLO ? ' float rwHa = 0.0, rwGs = 0.0;' : ''}${FIX3 ? ' rJ = mod(floor(vRh.w / 256.0), 8.0);' : ''}
{ float kd = floor(vRow.z + 0.5), sd = vRs.x, cnt = vRs.y, ks = vRs.z, lk = floor(vRs.w * 0.5 + 0.01), one = vRs.w - 2.0 * lk, hw = vRg.z, H = vRow.w, dp = vRg.y, S = 1.0 - m3dS.x, ex = ${FIX3 ? 'mod(vRh.w, 256.0)' : 'vRh.w'}, grd = step(31.5, ex);${ROW_CLEAR ? ' bool civ = ex > 95.5; float hip = step(98.5, ex);' : ''}
  float j = clamp(floor(vRow.x), 0.0, cnt - 1.0), uh = vRow.x - j - 0.5;
#ifdef ROW_FAR
  if (vRh.z > 0.01) { float q = floor(vRow.x + 0.5); j = clamp(vRow.x < rowEdge(sd, q, cnt, vRh.z) ? q - 1.0 : q, 0.0, cnt - 1.0); float l = rowEdge(sd, j, cnt, vRh.z), w = rowEdge(sd, j + 1.0, cnt, vRh.z) - l; uh = (vRow.x - l) / w - 0.5; hw *= w; }   // (the houses' own widths, painted on)
#endif
  float u = uh * rowSide(sd, j), v = vRow.y, jc = one > 0.5 ? 0.0 : j, hm = vRh.x * (one > 0.5 ? 1.0 : 1.0 + vRh.y * (rowN(sd, j, 5.0) - 0.5));   // (u over the front: the bay's side is +, the door's -)
  float fA = fwidth(vRow.x), fX = fwidth(vRg.x), fD = fwidth(vRg.w); vec2 fw = vec2(fA, fwidth(v)) * 0.6 + 1e-4;
  float a1 = rowN(sd, jc, 6.0), a2 = rowN(sd, jc, 7.0), a3 = rowN(sd, jc, 8.0), a4 = rowN(sd, jc, 9.0);
  vec3 coat = ${ROW_CLEAR ? 'civ ? rcW[int(mod(ex, 3.0) + 0.5)] : ' : ''}ex > 63.5 ? rgE[int(a1 * 5.99)] : ex > 31.5 ? rgP[int(a1 * 5.99)] : lk < 0.5 ? rwV[int(a1 * 11.99)] : lk > 10.5 ? rwM[int(a1 * 7.99)] : lk > 9.5 ? rwN[int(a1 * 7.99)] : lk > 8.5 ? rwP[int(a1 * 6.99)] : lk > 7.5 ? rwE[int(a1 * 10.99)] : ks < 1.5 ? rwS[int(a1 * 10.99)] : ks < 2.5 ? rwH[int(a1 * 7.99)] : ks < 3.5 ? rwI[int(sd * 5.99)] : ks < 4.5 ? rwC[int(sd * 5.99)] : ${lin('#e9e6dd')};
  coat *= 0.93 + 0.12 * a2;
  vec3 night = vec3(0.30, 0.34, 0.50), ivory = ks < 0.5 ? ${lin('#f6ecd8')} : ${lin('#f7f1e4')};
  vec3 wall = mix(mix(coat * night, vPl, 0.5), mix(coat, vPl, 0.07), S); if (lk > 10.5) ivory = vec3(0.13, 0.14, 0.155); ivory = mix(mix(ivory * night, wall, 0.4), ivory, S);   // (since 2010: dark frames)
  vec3 c = wall;
  if (kd < 0.5) {   // a roof, from above
    float gb = grd > 0.5 ? ${ROW_CLEAR ? '(civ ? hip : 1.0)' : '1.0'} : ks > 2.5 || one > 0.5 ? 0.0 : rowGable(sd, j, lk) * (1.0 - abs(rowEnd(ex, j, cnt)) * rowTurret(sd, lk)), un = one > 0.5 ? j : 0.0, b1 = fract(a1 + un * 0.618), b2 = fract(a2 + un * 0.382), b3 = fract(a3 + un * 0.471), b4 = fract(a4 + un * 0.293);   // (b1 to b4: this house's own, or this bay's of a building of flats)
#ifdef ROW_FAR
    if (gb > 0.5) rwSl = (uh > 0.0 ? 0.55 : -0.55) * (ks < 0.5 ? 1.0 : 0.6);   // (the two slopes, lit as they lie: the box is flat)
#endif
    vec3 r = ${ROW_CLEAR ? 'civ ? rcR[hip < 0.5 ? 0 : ex > 101.5 ? 2 : 1] : ' : ''}ex > 63.5 ? rrG[int(a3 * 6.99)] : grd > 0.5 ? mix(${lin('#b3533a')}, ${lin('#9c4a38')}, a3) : ks < 0.5 ? (gb > 0.5 ? rrG[int(a3 * 6.99)] : rrV[int(a3 * 9.99)]) : ks < 1.5 ? rrS[int(a3 * 8.99)] : ks < 2.5 ? (gb > 0.5 ? rrG[int(a3 * 6.99)] : rrS[int(a3 * 8.99)]) : ks < 3.5 ? rrI[int(sd * 4.99)] : coat;
    float red = one > 0.5 ? 0.0 : rowRed(sd, j, lk, ex); if (red > 0.5) r = rrT[int(a3 * 2.99)];
    r = mix(mix(r * night, vPl, 0.45), mix(r, vPl, 0.05), S) * (0.95 + 0.1 * a4);
    if (ks < 2.5) {
      float back = dp * 0.5 - vVd.w, eu = one > 0.5 ? (0.5 * cnt - abs(vRow.x - 0.5 * cnt)) * hw : (0.5 - abs(u)) * hw, ea = min(dp * 0.5 - vRg.x, vRg.x - back), e = min(eu, ea), px = max(fA * hw, fX) + 1e-5, near = 1.0 - smoothstep(0.004, 0.016, px); vec3 plain = r;
      if (near > 0.0) { float pat = 1.0 - smoothstep(0.0028 - px * 0.6, 0.0028 + px * 0.6, e);
      if (gb < 0.5) {   // a flat one: tar and gravel in strips, the parapet and its shadow, a stair hut, roof lights, a vent, solar panels on some
        vec2 q = vec2(u * hw, vRg.x - (dp * 0.5 + back) * 0.5), aq = vec2(px * 0.7), so = vec2(-0.0035, -0.0025), lim = vec2(0.5 * hw, vVd.w * 0.5) - 0.0045;
#if NUM_DIR_LIGHTS > 0
        { vec3 l = directionalLights[0].direction, y = normalize(vNormal), z = normalize(vZv); so = -vec2(dot(l, z) * rowSide(sd, j), dot(l, cross(y, z))) / max(dot(l, y), 0.35); so *= min(1.0, 0.9 / max(length(so), 0.01)); }   // (the way shadows fall on it)
#endif
        r *= 1.0 - 0.07 * near * step(0.5, fract(vRg.x / 0.026 + b3)) * (1.0 - smoothstep(0.004, 0.010, px));
        r = mix(r, mix(r, ivory, 0.6) * 1.05, pat * near);
        float sh = (1.0 - pat) * near * max(max(1.0 - smoothstep(-px, px, eu - 0.0028 - 0.006 * max(0.0, -so.x * sign(u) * -1.0) - 0.0008), 0.0), 1.0 - smoothstep(-px, px, ea - 0.0028 - 0.005 * max(0.0, so.y * sign(q.y) * -1.0) - 0.0008)); r *= 1.0 - 0.30 * sh;
        vec2 hs = vec2(min(0.0085, 0.2 * hw), 0.0105), hc = clamp(vec2((b1 - 0.5) * 0.5 * hw, (b2 - 0.35) * vVd.w * 0.5), hs - lim, lim - hs); float hut = near * (1.0 - red) * step(b4, one > 0.5 ? 0.5 : lk < 0.5 ? 0.28 : 0.42);
        vec2 lc = clamp(vec2((b3 - 0.5) * 0.7 * hw, (b1 - 0.5) * vVd.w * 0.8), vec2(0.006) - lim, lim - 0.006); float sky = near * step(0.25, b3); if (all(lessThan(abs(lc - hc), hs + 0.007)) && hut > 0.0) sky = 0.0;
        r = mix(r, r * 0.8 + 0.05, sky * rwB(q, lc, vec2(0.0062, 0.0082), aq)); r = mix(r, vec3(0.32, 0.50, 0.60) * (0.35 + 0.65 * S), sky * rwB(q, lc, vec2(0.0046, 0.0066), aq));
        vec2 pc = vec2(0.0, (b4 - 0.5) * vVd.w * 0.5), ps = vec2(0.30 * hw, 0.011); if (red < 0.5 && (lk > 9.5 ? b3 > 0.62 : b3 > 0.93)) { vec2 cell = abs(fract((q - pc) / vec2(0.0065, 0.0105)) - 0.5); r = mix(r, vec3(0.055, 0.085, 0.145) * (0.4 + 0.6 * S) * (1.0 + 0.8 * step(0.44, max(cell.x, cell.y)) * (1.0 - smoothstep(0.0010, 0.0022, px))), near * (1.0 - hut) * rwB(q, pc, ps, aq)); }
        r = mix(r, r * 0.5, near * step(0.3, b1) * rwB(q, clamp(vec2(0.28 * hw, (b4 - 0.45) * vVd.w * 0.7), -lim, lim) + so * 0.003, vec2(0.0024), aq)); r = mix(r, ivory * 0.85, near * step(0.3, b1) * rwB(q, clamp(vec2(0.28 * hw, (b4 - 0.45) * vVd.w * 0.7), -lim, lim), vec2(0.0018), aq));
        r = mix(r, r * 0.58, hut * rwB(q, hc + so * 0.007, hs + abs(so) * 0.004, aq)); vec3 hl = mix(wall, ivory, 0.35); r = mix(r, hl * 0.86, hut * rwB(q, hc, hs, aq)); r = mix(r, hl * 1.06, hut * rwB(q, hc, hs - 0.0016, aq)); }
      else { float rd = abs(u) * hw; r *= 1.0 + near * (0.22 * (1.0 - smoothstep(0.002, 0.002 + px * 1.4, rd)) - 0.12 * pat); r *= 1.0 - 0.07 * near * step(0.5, fract(abs(u) * hw * 190.0)) * (1.0 - smoothstep(0.0012, 0.003, px)); } }
      plain = mix(plain, ivory, gb > 0.5 ? 0.0 : 0.05);   // (from afar: what the parapet, the roof lights and the rest come to)
#ifdef ROW_FAR
      if (gb < 0.5 && red < 0.5 && rowTile(sd, j, lk, ex) > 0.5) { float tl = smoothstep(dp * 0.5 - 0.016 - 0.6 * fX, dp * 0.5 - 0.016 + 0.6 * fX, vRg.x); vec3 tc = mix(rrT[0] * night, rrT[0], S); plain = mix(plain, tc, tl); r = mix(r, tc, tl); }   // (the strip of tiles over the front, which is a shape of its own close in)
#endif
      r = mix(plain, r, near);
    } else { float along = vRow.x * hw, px = fA * hw + fX + 1e-5, near = 1.0 - smoothstep(0.004, 0.02, px); float rb = ks < 3.5 ? vRg.x : vRg.x * 2.0;
      r *= 1.0 - 0.13 * near * smoothstep(0.30, 0.42, abs(fract(rb / 0.022) - 0.5));
      if (ks < 3.5) { float uu = vRow.x - 0.5; r = mix(r, mix(r, vec3(0.72, 0.80, 0.80) * (0.25 + 0.75 * S), 0.75), step(0.4, a2) * near * (1.0 - smoothstep(0.05, 0.05 + 2.0 * fA, abs(abs(uu) - 0.24))) * step(0.3, fract(rb / 0.075)) * step(abs(vRg.x), dp * 0.42));   // roof lights in strips
        r *= 1.0 + near * 0.16 * (1.0 - smoothstep(0.003, 0.003 + px, abs(uu) * hw));
        r = mix(r, r * 0.55, near * rwB(vec2(uu * hw, vRg.x), vec2(0.11 * hw, dp * (a3 - 0.5) * 0.6), vec2(0.010, 0.010), vec2(px))); } }
    c = r;
  } else if (ks > 2.5) {   // a shed, a container, a truck
    float along = kd < 1.5 || kd == 4.0 ? (vRow.x - 0.5) * hw : vRg.w, px = (kd < 1.5 || kd == 4.0 ? fA * hw : fD) + 1e-5, near = 1.0 - smoothstep(0.004, 0.018, px);
    c *= 1.0 - 0.16 * near * smoothstep(0.25, 0.42, abs(fract(along / (ks < 3.5 ? 0.013 : 0.0065)) - 0.5)) * (1.0 - smoothstep(0.002, 0.005, px));
    if (ks < 3.5) { float n = max(1.0, floor((kd < 1.5 ? hw : dp) / 0.075)), L = kd < 1.5 ? hw : dp, g = (along / L + 0.5) * n, gi = floor(g), gu = (g - gi - 0.5) * L / n; vec2 pp = vec2(gu, v), pa = vec2(px * 0.7, fw.y);
      if (kd != 4.0) {
      float dr = (kd < 1.5 ? 1.0 : 0.0) * step(0.18, fract(sd * 31.0 + gi * 0.618)); vec3 dc = fract(sd * 13.0 + gi * 0.38) < 0.55 ? ${lin('#e9e4d8')} : fract(sd * 9.0) < 0.5 ? ${lin('#4f7f9c')} : ${lin('#a9563f')};
      dc = mix(dc * night, dc, S) * (1.0 - 0.22 * step(0.5, fract(v * 26.0)) * near);
      c = mix(c, c * 0.45, dr * near * rwB(pp, vec2(0.0, 0.26), vec2(0.0245, 0.29), pa)); c = mix(c, dc, dr * near * rwB(pp, vec2(0.0, 0.25), vec2(0.0215, 0.26), pa));
      float gl = rwB(pp, vec2(0.0, 0.76), vec2(L / n * 0.40, 0.085), pa); vec3 gs = mix(vec3(0.10, 0.17, 0.21), vec3(0.30, 0.42, 0.48), smoothstep(0.68, 0.84, v));
      c = mix(c, gs * (0.3 + 0.7 * S), gl * mix(0.45, 0.9, near)); rwLit = mix(0.05, gl * step(0.66, fract(sd * 57.0 + gi * 0.618)), near) * 0.8; }
      c *= 1.0 - 0.18 * near * smoothstep(0.95, 1.0, v) * (kd == 4.0 ? 0.0 : 1.0); }
    else if (ks > 4.5) { float q = kd == 3.0 ? vRg.w / dp : vRg.x / dp, cab = kd == 1.0 ? 1.0 : smoothstep(0.27, 0.275, q); vec3 cc = rwC[int(fract(sd * 7.0) * 5.99)]; c = mix(c, mix(cc * night, cc, S), cab); if (kd > 0.5) { c = mix(c, vec3(0.05, 0.09, 0.12), cab * step(0.5, v) * step(v, 0.86)); c *= 1.0 - 0.75 * step(v, 0.2) ; } c *= 1.0 - 0.7 * near * (1.0 - smoothstep(0.012, 0.018, abs(q - 0.262))); }
  } else if (kd > 6.5) {   // the cornice; a strip of tiles; the front steps; the drive
    if (kd < 7.5) { c = mix(wall, ivory, 0.72) * (vRg.x > 0.5 ? 0.92 - 0.30 * (1.0 - smoothstep(0.2, 0.2 + fA * 9.0, abs(fract(vRow.x * 9.0) - 0.5))) * (1.0 - smoothstep(0.02, 0.05, fw.x)) : 1.0); if (a4 > 0.78) c = mix(c, wall * 0.7, 0.6); }
    else if (kd < 8.5) { vec3 t = mix(rrT[0], rrT[1], a4); c = mix(t * night, t, S) * (0.93 + 0.10 * smoothstep(0.2, 0.4, abs(fract(vRow.x * 11.0) - 0.5)) * (1.0 - smoothstep(0.02, 0.05, fw.x))); }
    else if (kd > 10.5) { vec3 t = vRg.x < 0.5 ? mix(wall, ivory, 0.72) : a3 < 0.6 ? ${lin('#4f5d6d')} : ${lin('#5d4f4a')}; c = vRg.x < 0.5 ? t : mix(t * night, t, S); }
    else { vec3 t = ${lin('#d8cfbf')}; c = mix(t * night, t, S) * (kd < 9.5 ? 0.72 + 0.28 * step(0.45, fract(vRg.x * 5.0)) : 0.93); }
  } else if (max(fw.x, fw.y * 1.1) > 0.6 * (S > 0.99 ? 0.26 : 0.5)) {   // so far off that a wall is a pixel or two: its paint alone, as dark as its windows make it (what the rest of this comes to there)
    float front = kd < 1.5 || kd == 5.0 || kd == 6.0 ? 1.0 : 0.0;
    if (kd == 4.0) c *= 0.93; else { if (grd < 0.5) { if (kd == 3.0) c *= (vRow.x < 0.5 ? -rowEnd(ex, 0.0, cnt) : vRow.x > cnt - 0.5 ? (cnt > 1.5 ? rowEnd(ex, cnt - 1.0, cnt) : step(1.5, mod(ex, 4.0))) : 0.0) > 0.5 ? 0.94 / 0.96 : 0.94; else if (front < 0.5) c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.25) * 0.95; else if (ks < 0.5) c *= 1.0 - 0.20 * (1.0 - smoothstep(0.13 - fw.y, 0.13 + fw.y, v)); }
      c *= mix(1.0, 0.88, front) * (0.80 + 0.20 * smoothstep(0.0, 0.16, v)); c *= 1.0 - 0.16 * front * smoothstep(0.80, 0.93, v) * (1.0 - smoothstep(0.93, 0.95, v)); rwLit = 0.88 * (ks < 0.5 ? 0.034 : 0.048); }
  } else {
    float det = 1.0 - smoothstep(0.085, 0.26, max(fw.x, fw.y * 1.1) / 0.6), front = kd < 1.5 || kd == 5.0 || kd == 6.0 ? 1.0 : 0.0, m = 0.0, pane = 0.0, room = 0.0, dark = 0.0, glow = 0.0; vec2 p = vec2(u, v);${GLO ? ' vec2 rwQ = vec2(9.0);   // (where in its window the point is, -1 to 1 across and up it: each kind of wall sets it for its own)' : ''}
    vec3 dcol = vec3(0.0); float dr = 0.0;
    float FL = ks < 0.5 ? clamp(floor((hm - 1.3) / 3.2 + 0.5), 1.0, 7.0) : clamp(floor(hm / 3.1 + 0.5), 1.0, 7.0),   // (floors of a real house's height)
      b0 = ks < 0.5 ? 0.13 : 0.0, fy = (v - b0) / (0.93 - b0) * FL, fi = floor(fy), ft = fy - fi, afy = fw.y * FL / (0.93 - b0);
    ${ROW_CLEAR ? 'if (civ) { FL = clamp(floor(hm / 4.6 + 0.5), 1.0, 4.0); fy = v / 0.93 * FL; fi = floor(fy); ft = fy - fi; afy = fw.y * FL / 0.93; } ' : ''}if (grd > 0.5 && kd != 4.0) {   // a building in its own grounds: rows of sash windows on every side, a door in the long ones, a porch's line between the floors
      float L = kd > 2.5 ? dp : hw, q = kd > 2.5 ? vRg.w / dp : uh, aq = (kd > 2.5 ? fD : fA * hw) / L * 0.6 + 1e-4, n = ${ROW_CLEAR ? 'civ ? clamp(floor(L / 0.044), 2.0, 16.0) : ' : ''}clamp(floor(L / 0.024), 2.0, 24.0), odd = mod(n, 2.0), gx = q * n - 0.5 * (1.0 - odd), gi = floor(gx + 0.5), wx = (gx - gi) / n, in0 = step(0.0, fi) * step(fi, FL - 0.5) * step(abs(gi + 0.5 * (1.0 - odd)), n * 0.5 - 0.4);
      det *= 1.0 - smoothstep(0.15, 0.45, aq * n); m = rwB(vec2(wx, ft), vec2(0.0, 0.5), vec2(0.25 / n, 0.30), vec2(aq, afy)) * in0; pane = rwB(vec2(wx, ft), vec2(0.0, 0.5), vec2(0.17 / n, 0.24), vec2(aq, afy)) * in0; glow = m; room = gi * 3.0 + fi;${GLO ? ' if (in0 > 0.5) rwQ = vec2(wx * n / 0.17, (ft - 0.5) / 0.24);' : ''}
      if (kd > 2.5 && fi < 0.5 && ${ROW_CLEAR ? '(civ ? abs(gi) : mod(gi + floor(sd * 7.0), 4.0))' : 'mod(gi + floor(sd * 7.0), 4.0)'} < 0.5) { dr = rwB(vec2(wx, ft), vec2(0.0, 0.36), vec2(0.2 / n, 0.38), vec2(aq, afy)) * in0; dcol = ex > 63.5 ? ${lin('#5b6f7c')} : ${lin('#4d5a4c')}; pane *= 1.0 - dr; }
      m = max(m, max(smoothstep(0.93 - fw.y, 0.93 + fw.y, v), ex > 63.5 ? 0.0 : 0.8 * step(0.5, fi) * (1.0 - smoothstep(0.05, 0.05 + afy * 1.5, ft)))); if (ex < 63.5) c *= 1.0 - 0.07 * det * step(0.5, fract(v * 30.0)) * (1.0 - smoothstep(0.010, 0.022, fw.y));
    } else if (kd == 4.0) {   // the gable over the front: shingles, a vent, a board along its edge
      float sp = (H > 0.0 ? (v - 1.0) * H : 0.0) / (0.5 * hw * (ks < 0.5 ? 0.92 : 0.42)), edge = 1.0 - 2.0 * abs(u) - sp; c *= 0.93; c *= 1.0 - 0.12 * det * step(0.5, fract(v * 34.0)); c = mix(c, ivory, det * (1.0 - smoothstep(0.16, 0.16 + fw.x * 3.0, edge)));
      if (ks < 0.5) { float w0 = rwB(vec2(u, sp), vec2(0.0, 0.36), vec2(0.085, 0.17), vec2(fw.x, fw.x * 2.4)); c = mix(c, ivory, det * w0); float w1 = rwB(vec2(u, sp), vec2(0.0, 0.36), vec2(0.055, 0.12), vec2(fw.x, fw.x * 2.4)); c = mix(c, vec3(0.05, 0.09, 0.12), det * w1); }
    } else if (kd == 3.0) {   // a side wall, where it shows over a lower neighbour or at the end of the row
      c *= 0.94; float q = vRg.w / dp, aq = fD / dp * 0.6 + 1e-4, cor = vRow.x < 0.5 ? -rowEnd(ex, 0.0, cnt) : vRow.x > cnt - 0.5 ? (cnt > 1.5 ? rowEnd(ex, cnt - 1.0, cnt) : step(1.5, mod(ex, 4.0))) : 0.0, lng = step(0.17, dp), n = cor > 0.5 ? clamp(floor(dp / 0.026), 3.0, 14.0) : lng > 0.5 ? clamp(floor(dp / 0.042), 5.0, 16.0) : 5.0, evn = 0.5 * (1.0 - mod(n, 2.0)); det *= 1.0 - smoothstep(0.15, 0.45, aq * n); float gx = q * n - evn, gi = floor(gx + 0.5), wx = (gx - gi) / n;   // (cor: it stands on a corner, a front in all but the door)
      if (cor > 0.5) { c /= 0.96; m = max(smoothstep(0.935 - fw.y, 0.935 + fw.y, v), ks < 0.5 ? 0.7 * step(0.5, fi) * (1.0 - smoothstep(0.03, 0.03 + afy * 1.5, ft)) : 0.0); }
      if (abs(gi + evn) < (cor + lng > 0.5 ? n * 0.5 - 0.4 : 1.6) && fract(sd * 23.0 + gi * 0.38) < 0.85) { float mw = rwB(vec2(wx, ft), vec2(0.0, 0.5), vec2(0.21 / n, 0.29), vec2(aq, afy)) * step(0.0, fi) * step(fi, FL - 0.5) ; m = max(m, mw); pane = rwB(vec2(wx, ft), vec2(0.0, 0.5), vec2(0.145 / n, 0.235), vec2(aq, afy)) * step(0.5, mw); glow = mw; room = gi * 3.0 + fi;${GLO ? ' if (fi > -0.5 && fi < FL - 0.5) rwQ = vec2(wx * n / 0.145, (ft - 0.5) / 0.235);' : ''} }
    } else if (front < 0.5) {   // the back: sash windows in two columns, a stair of wood
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.25) * 0.95; float wx = abs(u) - 0.22; vec2 q = vec2(wx, ft); m = rwB(q, vec2(0.0, 0.5), vec2(0.115, 0.27), vec2(fw.x, afy)) * step(0.0, fi) * step(fi, FL - 0.5); pane = rwB(q, vec2(0.0, 0.5), vec2(0.085, 0.225), vec2(fw.x, afy)) * step(0.5, m); glow = m; room = step(0.0, u) * 5.0 + fi;${GLO ? ' if (fi > -0.5 && fi < FL - 0.5) rwQ = vec2(wx / 0.085, (ft - 0.5) / 0.225);' : ''}
    } else if (ks < 0.5) {
      // tall and narrow: a stoop, a door under a hood at one side, bays with three sashes a floor at the other, belts of trim between floors
      vec2 af = vec2(fw.x, afy); float in0 = step(0.0, fi) * step(fi, FL - 0.5);
      float w3 = min(abs(u - 0.17), abs(abs(u - 0.17) - 0.155)), mid = step(abs(u - 0.17), 0.09), hx = mix(0.036, 0.066, mid);
      m = rwB(vec2(w3, ft), vec2(0.0, 0.47), vec2(hx + 0.017, 0.32), af) * in0; pane = rwB(vec2(w3, ft), vec2(0.0, 0.47), vec2(hx, 0.285), af) * in0; glow = m; room = fi * 3.0 + mid;${GLO ? ' if (in0 > 0.5) rwQ = vec2(w3 / hx, (ft - 0.47) / 0.285);' : ''}
      if (kd < 1.5) {
        float up = step(0.5, fi); vec2 q = vec2(u + 0.29, ft);
        m = max(m, up * in0 * rwB(q, vec2(0.0, 0.47), vec2(0.105, 0.335), af)); float p2 = up * in0 * rwB(q, vec2(0.0, 0.47), vec2(0.075, 0.285), af); if (p2 > 0.5) ${GLO ? '{ room = 11.0 + fi; rwQ = vec2((u + 0.29) / 0.075, (ft - 0.47) / 0.285); }' : 'room = 11.0 + fi;'} pane = max(pane, p2);
        float hd = (1.0 - up) * step(0.0, v); m = max(m, hd * rwB(vec2(u + 0.29, fy), vec2(0.0, 0.36), vec2(0.155, 0.5), af)); dr = hd * rwB(vec2(u + 0.29, fy), vec2(0.0, 0.30), vec2(0.095, 0.44), af);
        dcol = a2 < 0.35 ? ${lin('#7a3326')} : a2 < 0.7 ? ${lin('#2f4a45')} : ${lin('#4a3326')}; dcol = mix(dcol, vec3(0.55, 0.42, 0.22), 0.5 * step(0.50, fy) * step(abs(u + 0.29), 0.06)); }
      float base = 1.0 - smoothstep(b0 - fw.y, b0 + fw.y, v); c *= 1.0 - 0.20 * base;
      float gr = step(a4, 0.5) * rwB(p, vec2(0.17, 0.045), vec2(0.2, 0.062), fw) * step(kd, 1.5) * (1.0 - rowBay(sd, j, lk)); if (gr > 0.5) { dr = max(dr, gr); dcol = ivory * 0.75; }
      float belt = 1.0 - smoothstep(0.03, 0.03 + afy * 1.5, abs(ft - (ft > 0.5 ? 1.0 : 0.0))); belt *= step(0.02, v) * step(v, 0.95);
      float cor = smoothstep(0.472 - fw.x, 0.472 + fw.x, abs(u)) * step(kd, 1.5), cap = smoothstep(0.935 - fw.y, 0.935 + fw.y, v);
      m = max(m, max(belt * 0.7, max(cor * 0.85, cap)));
      c *= 1.0 - 0.10 * det * step(0.5, fract(v * 30.0)) * (1.0 - smoothstep(0.010, 0.022, fw.y)) ;   // clapboards, only close by
      dark = cap * step(0.94, v) * (1.0 - smoothstep(0.03, 0.10, fw.x)) * (1.0 - smoothstep(0.16, 0.16 + 9.0 * fw.x, abs(fract(u * 9.0) - 0.5))) * step(v, 0.985);
    } else {
      // stucco over a garage, one living floor or more by the height: a wide door, an arched way in beside it, one broad window (on a bay, or not) and a small one above, a plain edge to the roof
      float g = min(0.47, 2.75 / hm), n = max(1.0, floor((hm - 2.75) / 3.0 + 0.35)), yy = (v - g) / (0.945 - g) * n, fk = clamp(floor(yy), 0.0, n - 1.0), up = step(g, v), k = up > 0.5 ? 0.475 * n / (0.945 - g) : 0.47 / g, vv = up > 0.5 ? (v > 0.945 ? v : 0.47 + (yy - fk) * 0.475) : v / g * 0.47; vec2 pf = p; p.y = vv; vec2 fo = fw; fw.y *= k;
      float g1 = rwB(p, vec2(0.14, 0.205), vec2(0.25, 0.195), fw), g0 = rwB(p, vec2(0.14, 0.21), vec2(0.28, 0.225), fw) * step(0.0, v);
      float ar = rwB(p, vec2(-0.31, 0.17), vec2(0.105, 0.20), fw), ac = 1.0 - smoothstep(0.9, 1.0 + fw.x * 8.0, length(vec2((u + 0.31) / 0.105, max(vv - 0.33, 0.0) / 0.085)));
      if (kd < 1.5) { m = g0 * 0.8; dr = g1; dcol = a2 < 0.45 ? ivory * 0.92 : a2 < 0.7 ? ${lin('#9b7350')} : mix(wall, ivory, 0.35) * 0.82; dcol *= 1.0 - 0.20 * step(0.78, fract(vv * 13.0)) * det; float wy = max(ar * step(vv, 0.34), lk > 8.5 ? 0.0 : ac * step(0.33, vv) * step(vv, 0.47)) * step(0.0, v); if (wy > dr) { dr = wy; dcol = vec3(0.10, 0.075, 0.06); } }
      float tw = 0.25, xx = u - 0.14, x3 = abs(xx) < 0.095 ? xx : abs(xx) - 0.175; glow = rwB(vec2(xx, vv), vec2(0.0, 0.70), vec2(tw, 0.155), fw); m = max(m, glow); pane = rwB(vec2(x3, vv), vec2(0.0, 0.70), vec2(abs(xx) < 0.095 ? 0.083 : 0.052, 0.125), fw); room = fk * 11.0;
      if (lk > 8.5) { tw = lk > 10.5 ? 0.33 : 0.29; float th = lk > 10.5 ? 0.17 : 0.135, bar = abs(fract(xx / (tw * 0.66) + 0.5) - 0.5) * tw * 0.66; glow = rwB(vec2(xx, vv), vec2(0.0, 0.70), vec2(tw, th), fw); m = max(m, glow); pane = rwB(vec2(xx, vv), vec2(0.0, 0.70), vec2(tw - 0.018, th - 0.025), fw) * (1.0 - 0.85 * (1.0 - smoothstep(0.008, 0.008 + fw.x * 1.5, bar))); }   // (since the 1950s: one wide window in plain bars)
${GLO ? '      if (up > 0.5) rwQ = vec2(xx / tw, (vv - 0.70) / 0.13);\n' : ''}      if (kd < 1.5) { m = max(m, rwB(p, vec2(-0.31, 0.71), vec2(0.10, 0.135), fw)); float p2 = rwB(p, vec2(-0.31, 0.71), vec2(0.072, 0.105), fw); if (p2 > 0.5) ${GLO ? '{ room = 7.0 + fk * 11.0; rwQ = vec2((u + 0.31) / 0.072, (vv - 0.71) / 0.105); }' : 'room = 7.0 + fk * 11.0;'} pane = max(pane, p2); }
      fw = fo; p = pf; float cap = smoothstep(0.945 - fw.y, 0.945 + fw.y, v), bl = 1.0 - smoothstep(0.012, 0.012 + fw.y, abs(v - g - 0.005)); m = max(m, max(cap, bl * 0.7));
      c = mix(c, c * 0.86, step(kd, 1.5) * step(v, g) * step(0.6, a3) * det);
    }
    if (kd != 4.0) {
      vec3 glass = mix(vec3(0.045, 0.085, 0.11), vec3(0.20, 0.32, 0.40), smoothstep(0.35, 0.85, ks < 0.5 ? ft : v)) * (0.35 + 0.65 * S);
      float sash = ks < 0.5 ? 1.0 - smoothstep(0.018, 0.018 + afy, abs(ft - 0.47)) : 0.0;
      c = mix(c * mix(1.0, 0.88, front), mix(mix(c, ivory, m), mix(glass, ivory, 0.6 * sash), pane), det); c = mix(c, dcol * (kd < 6.5 ? mix(0.3, 1.0, S) : 1.0), dr * det); c *= 1.0 - 0.45 * dark * det;
      c *= 0.80 + 0.20 * smoothstep(0.0, 0.16, v); c *= 1.0 - 0.16 * front * smoothstep(0.80, 0.93, v) * (1.0 - smoothstep(0.93, 0.95, v));
      float lamp = 1.0 - smoothstep(0.17, 0.5, max(fw.x, fw.y * 1.1) / 0.6); if (kd == 3.0) lamp *= 1.0 - smoothstep(0.03, 0.09, fD / dp * 0.6);   // (a lit window is seen from further off than its frame)
      float lt = fract(sd * 173.0 + ${FIX3 ? '(j + rJ)' : 'j'} * 0.618 + room * 0.381); ${FARN ? 'm3dTn = m3dTone(fract(lt * 31.0), step(0.93, fract(lt * 17.0))); ' : ''}rwLit = 0.88 * mix(ks < 0.5 ? 0.034 : 0.048, step(ks < 0.5 ? 0.67 : 0.42, lt) * (0.62 + 0.38 * step(0.84, lt)) * max(pane * (1.0 - 0.35 * sash), 0.6 * glow), lamp);${GLO ? `
      if (m3dFv.w > 0.0) { float go = step(ks < 0.5 ? 0.67 : 0.42, lt), gb = 0.45 + 0.95 * fract(lt * 91.0); vec2 gr = m3dHouse(rwQ, fract(lt * 53.0 + sd * 7.0), 1.0 - smoothstep(0.05, 0.16, max(fw.x, fw.y * 1.1) / 0.6)); float gi = gr.x * gb * 1.1, gp = pane * (1.0 - 0.35 * sash);
        vec3 gc = m3dHeat(m3dTn, gi) * (go * gp) + m3dTn * (0.13 * go * gb * glow * (1.0 - gp)); float gm = max(gc.r, max(gc.g, gc.b)); rwHa = go * gb * gr.y * (1.0 - pane) * lamp * ${(0.75 * GLO.K.spill).toFixed(3)}; rwGs = go * gp * lamp * smoothstep(0.35, 1.5, gi); rwLit = mix(rwLit, 0.95 * mix(ks < 0.5 ? 0.034 : 0.048, gm, lamp), m3dFv.w); m3dTn = mix(m3dTn, gc / max(gm, 1e-3), step(1e-3, gm) * lamp * m3dFv.w); }` : ''} }
  }
${FIX3 ? BASE : ''}  // What the records' outline has cut out of the house: a well in its side for light, or its back narrowed to a wing. The box is whole: here the eye's ray is followed down into the cut, to its walls and its floor
  float cut = grd > 0.5 ? 0.0 : mod(floor(ex / 4.0), 4.0), cw = one > 0.5 ? cnt * hw : hw;
  if (cut > 0.5 && ks < 2.5 && (kd < 0.5 || kd == 2.0) && cw > 0.024 && max(max(fA * hw, fX), fD) < 0.020) {
    float sg = one > 0.5 ? 1.0 : rowSide(sd, j), back = dp * 0.5 - vVd.w, px = max(max(fA * hw, fX), fD) + 1e-5; vec3 D = vVd.xyz; D.z *= sg; D /= max(length(D), 1e-4);
    vec3 P = vec3(vRg.w, kd < 0.5 ? 0.0 : (v - 1.0) * H, one > 0.5 ? (vRow.x - 0.5 * cnt) * hw : u * hw);
    vec4 B = vec4(back - 0.001, back + 0.30 * vVd.w, -0.5 * cw, -0.5 * cw + min(0.44 * cw, 0.045)), Bw = vec4(back + 0.46 * vVd.w, back + 0.66 * vVd.w, -0.5 * cw, -0.5 * cw + min(0.24 * cw, 0.013)); bool lw = cut < 1.5 || (cut > 2.5 && P.x > B.y + 0.004); if (lw) B = Bw;
    float in1 = rwB(P.xz, vec2(B.x + B.y, B.z + B.w) * 0.5, vec2(B.y - B.x, B.w - B.z) * 0.5, vec2(px * 0.6)) * (1.0 - smoothstep(0.006, 0.020, px)); if (kd == 2.0) in1 = lw ? 0.0 : (1.0 - smoothstep(B.w - px * 0.6, B.w + px * 0.6, P.z)) * (1.0 - smoothstep(0.006, 0.020, px)) * step(0.0, v);
    if (in1 > 0.003) { vec3 Q = P; Q.xz = clamp(Q.xz, B.xz + 1e-4, B.yw - 1e-4); float tx = D.x > 0.0 ? (B.y - Q.x) / max(D.x, 1e-4) : (B.x - Q.x) / min(D.x, -1e-4), tz = D.z > 0.0 ? (B.w - Q.z) / max(D.z, 1e-4) : (B.z - Q.z) / min(D.z, -1e-4), ty = D.y < 0.0 ? (-H - Q.y) / min(D.y, -1e-4) : 1e3, t = min(ty, min(tx, tz)); Q += D * t; float dn = clamp(-Q.y / max(H, 0.01), 0.0, 1.0);
      vec3 yd = mix(vPl, ${lin('#8fa06a')}, 0.5), o; if (ty <= t) o = yd * (lw ? 0.30 : 0.62); else if (!lw && tx <= t && D.x < 0.0) o = yd * 0.78; else {
        bool ac = tx <= t; float al = ac ? (Q.z - B.z) / (B.w - B.z) - 0.5 : (Q.x - B.x) / (B.y - B.x) - 0.5, fl = fract((1.0 - dn) * FLH(hm, ks)); o = wall * (lw ? 0.52 : ac ? 0.80 : 0.68) * mix(1.0, lw ? 0.40 : 0.62, sqrt(dn));
        float wn = step(abs(al), ac ? 0.24 : 0.16) * step(abs(fl - 0.5), 0.27) * step(px, 0.004) * ((ac || D.z > 0.0) ? 1.0 : 0.0); o = mix(o, vec3(0.07, 0.11, 0.14), 0.85 * wn); }
      o *= mix(0.45, 1.0, S); c = mix(c, o, in1); rwLit *= 1.0 - in1;${GLO ? ' rwHa *= 1.0 - in1; rwGs *= 1.0 - in1;' : ''} } }
  // (the paint a little fuller and lighter the further off, against the air between: over so long a way that no house is seen to change)
  { float off = S * smoothstep(14.0, 70.0, length(vViewPosition)); c = max(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.0 + 0.34 * off), 0.0) * (1.0 + 0.12 * off); }
  diffuseColor.rgb = c;
}`;
    const depthOf = (CALC, key) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => 'm3d-row-d' + key;
      m.onBeforeCompile = s => { uni(s); s.uniforms.uNear = uNear; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD + `\nattribute float aHx; attribute float aX; ${key === 'n' ? 'attribute float aJ;' : ''} uniform vec3 uNear;\n${HASH}\n${WHAT}`).replace('#include <begin_vertex>', CALC + '\n' + POS); }; return m; };
    const mat = matOf(CALC, 'n'), depth = depthOf(CALC, 'n'), matF = matOf(FARC, 'f'), depthF = depthOf(FARC, 'f');
    const SZ = [['aPos', 4], ['aSize', 4], ['aInfo', 3], ['aHx', 1], ['aX', 1]];
    const far = (data, n, cx, cy, cz, up) => inst(farG, data, n, NR, cx, cy, cz, up, SZ, matF, depthF);
    // the near form: one instance a house, for the terraces round the middle of the view, in two meshes (those nearest have front steps), filled again when the view has moved on or a chunk has come or gone
    const PAD = 0.5, NN = NR + 1, L = [], at = [], M = [0, 1].map(k => ({ k, mesh: null, cap: 0, buf: null, n: 0 })); let key = 0, nx = 1e9, nz = 1e9;
    const free = q => { const g = q.mesh.geometry; g.index = null; for (const k of ['position', 'normal', 'uv']) g.deleteAttribute(k); g.dispose(); };   // (its own buffer alone: the shape is shared)
    function grow(q, n) {
      q.cap = Math.ceil(n * 1.3) + 128; if (q.mesh) free(q);
      const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, nearG.attributes[k]); g.setIndex(nearG.index); if (q.k) g.setDrawRange(0, lite);
      q.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(q.cap * NN), NN); q.buf.setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [k, sz] of [...SZ, ['aJ', 1]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(q.buf, sz, o)); o += sz; }
      g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      if (q.mesh) q.mesh.geometry = g; else { const m = q.mesh = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; }
    }
    // chunks: the map's, by key ({ ix, iz, id, r: drawn, wait: not yet, rd: their terraces, nr }); r: how far round (x, z), 0 or less: none; part: how much of each is drawn; true when it was filled again.
    // Asked every frame, and filled in the frame that asks, not in the pump: it takes under 1 ms and so do the shadows drawn again after it (measured on a laptop)
    function near(chunks, x, z, r, part, parent, shadow) {
      uNear.value.set(x, z, r > 0.3 ? r : -1); if (!(r > 0.3)) { for (const q of M) if (q.mesh) q.mesh.visible = false; key = 0; return false; }
      const rr = Math.ceil(r * 2) / 2; let k = rr * 128 + Math.round(part * 32), m = 0; const reach = r + PAD * 2 + 0.6;
      for (const ch of chunks.values()) { if (!ch.r || ch.wait || !ch.nr) continue; const dx = Math.max(ch.ix * CS - x, 0, x - (ch.ix + 1) * CS), dz = Math.max(ch.iz * CS - z, 0, z - (ch.iz + 1) * CS); if (dx * dx + dz * dz < reach * reach) { L[m++] = ch; k = (Math.imul(k, 31) + ch.id) | 0; } }
      let made = false; if (k !== key || (x - nx) * (x - nx) + (z - nz) * (z - nz) > PAD * PAD) {
        made = true; key = k; nx = x; nz = z; const R2 = (rr + PAD + 0.05) ** 2, S2 = (STEPS + PAD + 0.05) ** 2; L.length = at.length = m; M[0].n = M[1].n = 0;
        for (let q = 0; q < m; q++) { const D = L[q].rd, l = at[q] = [], e = Math.ceil(L[q].nr * part); for (let i = 0; i < e; i++) { const dx = D[i * NR] - x, dz = D[i * NR + 2] - z, d2 = dx * dx + dz * dz; if (d2 >= R2) continue; const c = Math.floor(D[i * NR + 9]), what = (c >> 3) & 15; if ((what > 2 && what < 6) || ((c >> 10) & 3) === 3) continue; const f = d2 < S2 ? 0 : 1; l.push(i * 2 + f); M[f].n += (c & 7) + 1; } }   // (not a shed, nor what stands in its yard, nor a small building behind another)
        for (const q of M) { if (!q.mesh || q.n > q.cap) grow(q, q.n); q.o = 0; q.buf.needsUpdate = true; q.mesh.geometry.instanceCount = q.n; if (q.mesh.parent !== parent) parent.add(q.mesh); }
        for (let q = 0; q < m; q++) { const D = L[q].rd; for (const v of at[q]) { const T = M[v & 1], A = T.buf.array, i = (v >> 1) * NR, n = (Math.floor(D[i + 9]) & 7) + 1; let o = T.o; for (let j = 0; j < n; j++) { for (let e = 0; e < NR; e++) A[o + e] = D[i + e]; A[o + NR] = j; o += NN; } T.o = o; } } }
      for (const q of M) { q.mesh.visible = q.n > 0; q.mesh.castShadow = shadow; } return made;
    }
    const drop = () => { for (const q of M) if (q.mesh) { q.mesh.removeFromParent(); free(q); q.mesh = null; q.cap = q.n = 0; } L.length = at.length = 0; key = 0; };
    return { far, near, drop, mats: { row: mat, rowDepth: depth, rowFar: matF, rowFarDepth: depthF }, tris: { far: farG.index.count / 3, house: nearG.index.count / 3, lite: lite / 3 } };
  }


  window.M3D = window.M3D || {};
  // A texel per street corner. Its channels are the four surrounding blocks.
  // Each block only owns one channel at each endpoint, so generation order
  // does not matter and a replacement chunk can remove an old street.
  function streets(THREE, rowsOn) {   // (rowsOn: the narrow streets are painted narrow, as the rows along them stand: js/map3d/rowdata.js)
    // BORES: the two bores of the Broadway Tunnel between its portals (js/map3d/roads.js): painted, they made one roadway of twice the width with Broadway beside them on the hill, where houses stand (?m3d-edge=old: painted, as it was)
    const BORES = /[?&]m3d-edge=old(?:&|$)/.test(location.search) ? '' : '4694-62-585,4700-62-585';
    // with the road tunnels (js/map3d/tunnels.js) their own list goes in a fourth place and BORES is not sent: that list holds Broadway's bores and every other piece of a centreline that runs in a tunnel (LINES there)
    const cut = window.M3D.tunnels ? window.M3D.tunnels.hash() : '';
    const GLI = !/[?&]m3d-glitch=old(?:&|$)/.test(location.search);   // ?m3d-glitch=old: the lots' blotches, Yerba Buena's wide roads and the smeared edges as they were
    const ISLE_Z = Math.round(window.Geom.proj([-122.3690, 37.8142])[1] * 100) / 100;   // (south of it, on Treasure Island's place, is Yerba Buena Island: its roads are lanes on a hillside, not the flat island's avenues)
    const lean = [...(rowsOn && rowsIn() ? [window.M3D.rowData.narrow || '', window.M3D.rowData.isles || ''] : ['', '']), cut ? '' : BORES, cut].join('.').replace(/\.+$/, ''), spec = lean;
    const names = city ? city.names : VICT.concat(ROWS), stride = 32, width = stride * 5;
    const pixels = new Uint8Array(width * stride * Math.ceil(names.length/5) * 4);
    const mask = new THREE.DataTexture(pixels, width, pixels.length / (4*width));
    mask.needsUpdate = true;
    // A small, optional field of distances to the actual downtown footprints.
    // Only decode it on the first approach. The placeholder has no visual effect.
    const field = new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);
    field.magFilter = field.minFilter = THREE.LinearFilter;
    field.needsUpdate=true;
    const U = { uCorners:{value:mask}, uLaneK:{value:0}, uCoreK:{value:0}, uPaving:{value:field} };
    const blank = new THREE.DataTexture(new Uint8Array([255]),1,1,THREE.RedFormat);
    blank.needsUpdate=true;
    U.uAvenues={value:blank};
    // The road paint (garden-worker.js): the signed distance across the street and a phase along it, and which streets are big ones. ?m3d-marks:
    // 'quiet' (the default) the big streets' yellow middle line and pale lane dashes, a little faint; full: at full strength, with a dash down
    // the small streets and crosswalks at the corners, at four times the texture; 0: no road paint (js/map3d/roads.js the highways' as well)
    const MARKS=(m=>m?m[1]==='0'?'':'full':'quiet')(/[?&]m3d-marks=(0|full)(?:&|$)/.exec(location.search)), FULL=MARKS==='full';
    const bare = new THREE.DataTexture(new Uint8Array([255,0]),1,1,THREE.RGFormat); bare.needsUpdate=true;
    U.uMarks={value:bare}; U.uKind={value:bare}; U.uMarksOn={value:0};
    let bigAt=null, marksDead=false; const marksHeard=[];   // (bigAt: whether the road paint has a big street at a point, once the worker has answered)
    let loading=false;
    function loadCity(x,z,redraw,ask) {   // (ask: before any street is painted, for the ground's paint, near)
      if (!city || loading || !(ask || U.uLaneK.value>0)) return;
      const {left,top,width,height,scale}=city;
      if (x<left-16 || x>left+width/scale+16 || z<top-16 || z>top+height/scale+16) return;
      loading=true;
      // A page may allow the map but block workers. Keep the map interactive in that case.
      let worker;
      try { worker=new Worker('js/map3d/garden-worker.js'+(spec?'#'+spec:''),{name:MARKS}); }
      catch (error) { console.warn('City streets unavailable', error); return; }
      worker.onmessage=({data})=>{
        if (data && data.marks && MARKS) {
          const w=FULL?width:width/2, h=FULL?height:height/2;
          const m=new THREE.DataTexture(data.marks,w,h,THREE.RGFormat);
          m.magFilter=m.minFilter=THREE.LinearFilter; m.needsUpdate=true; U.uMarks.value=m;
          const q=new THREE.DataTexture(data.kind,w/2,h/2,THREE.RedFormat);
          q.needsUpdate=true; U.uKind.value=q;
          const kd=data.kind, kw=w/2, kh=h/2, ux=city.scale/city.width*kw, uz=city.scale/city.height*kh;
          bigAt=(x,z)=>{ const u=Math.floor((x-city.left)*ux), v=Math.floor((z-city.top)*uz); for (let b=v-1;b<=v+1;b++) for (let a=u-1;a<=u+1;a++) if (a>=0&&b>=0&&a<kw&&b<kh&&kd[b*kw+a]>=128) return true; return false; };
          bare.dispose(); if (!marksDead) { U.uMarksOn.value=1; for (const f of marksHeard.splice(0)) f(); } redraw(); return;
        }
        if (!(data instanceof Uint8Array) || data.length!==width*height) return;
        const tex=new THREE.DataTexture(data,width,height,THREE.RedFormat);
        tex.magFilter=tex.minFilter=THREE.LinearFilter;
        tex.needsUpdate=true;
        U.uAvenues.value=tex;
        blank.dispose();
        redraw();
      };
      worker.onerror=()=>console.warn('City streets unavailable');
    }
    // The leaned view sees streets a long way off. Paint them further out, each until it is too thin to draw
    // cleanly (?m3d-lanes=near: near the middle of the view only, as before).
    const far=!/[?&]m3d-lanes=near(?:&|$)/.test(location.search);
    let requested=false;
    function update(x,z,d,grow,redraw) {
      U.uLaneK.value=grow*(1-THREE.MathUtils.smoothstep(d,!far?11:rowsOn?30:16,!far?26:rowsOn?95:46));   // (rowsOn: the streets between the rows are seen from as far as the rows are)
      loadCity(x,z,redraw);
      const core=grow*(1-THREE.MathUtils.smoothstep(d,far?20:14,far?56:36));
      U.uCoreK.value=core;
      if (requested || core<=0 || x<414 || x>468 || z<816 || z>870 || !window.DecompressionStream) return;
      requested=true;
      fetch('js/map3d/pavement.deflate').then(res=>{
        if (!res.ok) throw Error(res.status);
        return new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
      }).then(data=>{
        if(data.byteLength!==1152*1152) throw Error('invalid pavement field');
        const paving=new THREE.DataTexture(new Uint8Array(data),1152,1152,THREE.RedFormat);
        paving.magFilter=paving.minFilter=THREE.LinearFilter;
        paving.needsUpdate=true;
        U.uPaving.value=paving;
        field.dispose();
        redraw();
      }).catch(e=>console.warn('Map paving unavailable',e));
    }
    const offset = id => [stride*(id%5) + 16, stride*Math.floor(id/5) + 16];
    function mark(P, i, j, count) {
      if (!P.bay || P.streetIndex == null || Math.abs(i)>14 || Math.abs(j)>14) return;
      const k = P.streetIndex, n = 4*(k+i+j*width), value = count ? 255 : 0;
      if (pixels[n] === value) return;
      pixels[n] = pixels[n+5] = pixels[n+4*width+6] = pixels[n+4*width+3] = value;
      mask.needsUpdate = true;
    }
    function prepare(gen, hoods) {
      for (const name of names) {
        const index = hoods.findIndex(h=>h.name===name && h.region==='sf');
        if (index<0) continue;
        const P = gen.plan(index,'abcde'), [x,y] = offset(names.indexOf(name));
        P.fronts = city && city.lots[name];
        P.avenues = avenues && avenues.names.includes(name);
        P.streetIndex = x+y*width;
      }
    }
    function bind(mesh, gen, hoods, tiles) {
      if (!mesh) return;
      const g=mesh.geometry, pos=g.getAttribute('position');
      if (!g.hasAttribute('aBlock')) g.setAttribute('aBlock',new THREE.BufferAttribute(new Float32Array(pos.count*4),4));
      if (!gen) return;
      const data=g.getAttribute('aBlock').array;
      for (const [id,name] of names.entries()) {
        const i = hoods.findIndex(h=>h.name===name && h.region==='sf');
        if (i<0 || !tiles[i].fine) continue;
        const P=gen.plan(i,'abcde'), [x,y]=offset(id), range=tiles[i].fine;
        const yards=rowsOn && name==='Treasure Island/YBI' ? .3 : PAVED.includes(name) ? 0 : P.roof>0 ? .8 : .5;   // how much of its blocks is yards (the sheds of Bayview and downtown: next to none)
        for (let k=range.v0; k<range.v1; k++) {
          const u=pos.getX(k)-P.ox, v=pos.getZ(k)-P.oz;
          data[4*k]=x+(u*P.c-v*P.s)/P.bw;
          data[4*k+1]=y+(u*P.s+v*P.c)/P.bh;
          data[4*k+2]=!city ? P.bw : P.avenues ? -1 : P.fronts ? -2 : 0;
          data[4*k+3]=city ? yards : P.bh;   // (with the surveyed streets only the ground's paint reads it: near)
        }
      }
      g.getAttribute('aBlock').needsUpdate = true;
    }
    // The road paint. mk.r: the signed distance across the street, 0 on its middle; mk.g: under .4 the corner (in full a crosswalk at
    // .133 to .24), then .2 to each dash. Each line is averaged over a pixel's ground, and all of it is gone where a pixel is so wide
    // (wx) that the lines would only be a haze of specks: seen from about 2 km across, nothing is left.
    const PAINT = `        if (uMarksOn>.5) {
          vec2 mk=texture2D(uMarks,uvAve).rg;
          float s=(mk.r*255.-128.)/127.*${FULL?'.09':'.13'}, a=abs(s), kd=texture2D(uKind,uvAve).r, big=step(.5,kd), wide=step(.8,kd);
          float wx=clamp(length(vec2(dFdx(s),dFdy(s))),1e-5,.05), wg=clamp(length(vec2(dFdx(mk.g),dFdy(mk.g))),1e-4,.5);
          float run=clamp((mk.g-${FULL?'.385':'.2'})/wg+.5,0.,1.);
          // the dashes: half of each step painted, the half in its middle
          float wp=5.*wg, ph=max(5.*mk.g-2.,0.)-.25, p0=ph+.5*wp, p1=ph-.5*wp;
          float dash=(floor(p0)*.5+min(fract(p0),.5)-floor(p1)*.5-min(fract(p1),.5))/wp;
          float mid=(clamp(s+.5*wx,-.0032,.0032)-clamp(s-.5*wx,-.0032,.0032))/wx;
          float la=a-mix(.034,.048,wide), side=(clamp(la+.5*wx,-.0026,.0026)-clamp(la-.5*wx,-.0026,.0026))/wx;
          // where the nearest street changes from one texel to the next both numbers jump: no paint on the seam
          vec2 gx=dFdx(hill.xz), gz=dFdy(hill.xz); float det=gx.x*gz.y-gx.y*gz.x; det=abs(det)<1e-12?1e-12:det;
          float slS=length(vec2(dFdx(s)*gz.y-dFdy(s)*gx.y,dFdy(s)*gx.x-dFdx(s)*gz.x)/det), slG=length(vec2(dFdx(mk.g)*gz.y-dFdy(mk.g)*gx.y,dFdy(mk.g)*gx.x-dFdx(mk.g)*gz.x)/det);
          float sound=step(.6,slS)*step(slS,1.45)*step(slG,12.);
          dash*=step(slG,3.);
${FULL?'':'          dash*=1.-step(.04,min(min(kd,1.-kd),abs(kd-.627)));   // (a street that winds has none)\n'}          float thin=sound*(1.-smoothstep(${FULL?'.007,.026':'.005,.011'},wx));
          vec3 pale=mix(vec3(.74,.71,.62),vec3(.27,.31,.41),m3dS.x), gold=mix(vec3(.76,.53,.19),vec3(.34,.29,.22),m3dS.x);
          float white=mix(mid*dash,side*dash,big), yellow=mid*run*big;
${GLI?'          if (isle>.5) { white=0.; yellow=mid*sound; thin=1.-smoothstep(.009,.020,wx); }   // (a lane on the island: one yellow line down its middle)\n':''}${FULL?`          // the crossing's bars: one on the middle, evenly out to the kerbs
          float cross=clamp((mk.g-.133)/wg+.5,0.,1.)*clamp((.24-mk.g)/wg+.5,0.,1.)*step(slG,5.);
          float out1=mix(.0495,.0825,wide); cross*=1.-smoothstep(out1-.5*wx,out1+.5*wx,a);
          float bp=.0165, bk=.5, b0=(s+.5*wx)/bp+.5*bk, b1=(s-.5*wx)/bp+.5*bk;
          white=max(white,cross*(floor(b0)*bk+min(fract(b0),bk)-floor(b1)*bk-min(fract(b1),bk))*bp/wx);
`:''}          paint=vec4(mix(pale,gold,yellow/max(white+yellow,1e-4)),clamp(white+yellow,0.,1.)*thin*${FULL?'.88':'.58'});
        }
`;
    const shader = `
    vec2 cityUV=(hill.xz-vec2(425.,827.))/32.;
    if (uCoreK>.001 && top>.6 && all(greaterThan(cityUV,vec2(0.))) && all(lessThan(cityUV,vec2(1.)))) {
      float border=min(min(cityUV.x,1.-cityUV.x),min(cityUV.y,1.-cityUV.y));
      float d=texture2D(uPaving,cityUV).r/3.;
      float strength=${GLI?'max(1.-smoothstep(.215-clamp(fwidth(d),.004,.05),.215+clamp(fwidth(d),.004,.05),d),gPv)':'(1.-smoothstep(.14,.31,d))'}*(1.-parkZone)*smoothstep(.0,.04,border)*uCoreK;
      float focus=1.-smoothstep(${far?'14.,46.':'8.,26.'},length(vViewPosition));
      float walk=1.-smoothstep(.008,.051,d);
${GLI?'      { float lw=clamp(fwidth(gSt),.002,.03); lw=gPv*smoothstep(.163-lw,.163+lw,gSt); walk=mix(walk,.42,lw); d=mix(d,.1,lw); }   // (inside a block one even tone up to the walls: uPaving knows no lot, only how far the buildings are, and its rim was a blur in the middle of each)\n':''}      vec3 road=mix(vec3(.194,.229,.266),vec3(.058,.07,.127),m3dS.x);
      vec3 paving=mix(vec3(.39,.36,.326),vec3(.15,.18,.27),m3dS.x);
      vec3 pigment=mix(road,paving,walk);
      pigment=mix(mix(vec3(.268,.279,.286),vec3(.064,.08,.133),m3dS.x),pigment,.22+.78*focus);
      pigment*=1.-.16*(1.-smoothstep(0.,.021,d))*focus;
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment,strength*.90);
    }
    // Work in street coordinates on the same ground that carries the houses.
    if(uLaneK>.001 && abs(vBlock.z)>.1 && top>.6) {
      float d, occupied=1.;${GLI?' float isle=vBlock.z<-1.5 && vBlock.w>.28 && vBlock.w<.32 && hill.z>'+ISLE_Z.toFixed(2)+' ? 1. : 0.;':''}${MARKS?' vec4 paint=vec4(0.);':''}
      if (vBlock.z<0.) {
        vec2 uvAve=(hill.xz-vec2(${city?city.left:0}.,${city?city.top:0}.))*vec2(${city?city.scale/city.width:1.1},${city?city.scale/city.height:1.1});
        d=texture2D(uAvenues,uvAve).r*.19*(vBlock.z< -1.5 ? 1.105 : 1.)*1.5;
${MARKS?PAINT:''}      } else {
        vec2 key=floor(vBlock.xy+.5);
        vec2 p=(vBlock.xy-key)*vBlock.zw;
        vec4 b=texelFetch(uCorners,ivec2(key),0);
        float xOn=max(b.x,b.w), xBack=max(b.y,b.z);
        float zOn=max(b.x,b.y), zBack=max(b.z,b.w);
        float ex=max(-p.x-(1.4*xBack),p.x-(1.4*xOn));
        float ez=max(-p.y-(1.4*zBack),p.y-(1.4*zOn));
        float dx=length(vec2(max(ex,0.),p.y))+(1.-max(xOn,xBack))*2.;
        float dz=length(vec2(max(ez,0.),p.x))+(1.-max(zOn,zBack))*2.;
        d=min(dx,dz)-.25*pow(max(.064-abs(dx-dz),0.),2.)/.064;
        occupied=p.x>0. ? (p.y>0. ? b.r : b.a) : (p.y>0. ? b.g : b.b);
      }
${GLI?'      d*=1.+1.3*isle;\n':''}      float aa=clamp(.52*fwidth(d),.002,.04);
      float pavement=1.-smoothstep(.157-aa,.157+aa,d);
      float lane=1.-smoothstep(.093-aa,.093+aa,d);
      float curb=1.-smoothstep(.005,.005+aa,abs(d-.099));
      float shade=1.-smoothstep(.003,.003+aa,abs(d-.090));
      float visibility=uLaneK*${far?'(1.-smoothstep('+(rowsOn?'30.,110.':'14.,44.')+',length(vViewPosition)))*(1.-smoothstep('+(rowsOn?'.09,.22':'.07,.15')+',fwidth(d)))':'(1.-smoothstep(8.,22.,length(vViewPosition)))'}*(1.-parkZone);
      vec3 walk=mix(vec3(.492,.468,.411),vec3(.19,.215,.32),m3dS.x);
      vec3 street=mix(vec3(.199,.234,.257),vec3(.067,.079,.13),m3dS.x);
      // Soften the edge behind the curb and cool the asphalt in the shade.
      if (vBlock.z<0.) {
        street=mix(street,vec3(.144,.183,.217),.65*(1.-m3dS.x));
        walk*=1.+(vBlock.z< -1.5 ? -.045 : .065)*(1.-m3dS.x);
      }
      vec3 pigment=mix(walk,street,lane);
      pigment*=1.+(.19*curb-.23*shade)*(1.-smoothstep(.006,.028,aa));
${GLI?'      pigment=mix(pigment,mix(vec3(.62,.47,.16),vec3(.26,.21,.14),m3dS.x),isle*(1.-smoothstep(.016,.016+aa,d))*(1.-smoothstep(.02,.04,aa)));   // (a yellow line down the middle of an island road: the road paint, PAINT, has only the city\'s streets)\n':''}${MARKS?'      pigment=mix(pigment,paint.rgb,paint.a*lane*(1.-smoothstep(.074,.084,d)));\n':''}      // Let the paint pick up the changing light on the ground.
      pigment*=mix(1.,clamp(dot(diffuseColor.rgb,vec3(.61,1.19,.22)),.70,1.16),.28*(1.-m3dS.x));
      pigment*=1.-.17*smoothstep(.128,.161,d)*step(.092,d);
      // Lower the contrast of curbs as whole blocks come into view.
      float close=1.-smoothstep(6.,15.,length(vViewPosition));
      pigment=mix(mix(${rowsOn?'vec3(.215,.235,.252)':'vec3(.278,.296,.297)'},vec3(.12,.16,.26),m3dS.x),pigment,.32+.68*close);
      float yard=smoothstep(.151,.19,d)*(1.-smoothstep(.20,vBlock.z<0.?.28:.49,d))${GLI?'*(1.-gPv)':''};
      diffuseColor.rgb*=1.-yard*vec3(.16,.14,.083)*visibility*occupied;
      float coverage=pavement;
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment,coverage*visibility*.94);
    }`;
    // The ground's paint (js/map3d/paint.js GROUND) asks for the street before the streets are drawn: gSt, the distance from the middle of the
    // nearest one (9: not known, also until the streets are there: uGdS, js/map3d.js gdStep), and gYd, how much of the blocks is yards (bind; -1: not known: the waterfront, and everywhere outside San Francisco).
    const near = `float gSt=9., gYd=-1.;${GLI?' float gPv=0.;':''}
${city ? `    { vec2 uvS=(m3dWorld(-vViewPosition).xz-vec2(${city.left}.,${city.top}.))*vec2(${city.scale/city.width},${city.scale/city.height}); bool own=vBlock.z<-.1;
      float s=texture2D(uAvenues,uvS).r*.19*(vBlock.z>-1.5 && own ? 1. : 1.105)*1.5;
      if (own) gYd=vBlock.w;
${GLI?`      // a place without yards (PAVED: the Financial District, downtown, Chinatown, the blocks South of Market and Mission Bay's lots, Bayview's sheds) is paved to the middle of its blocks, with no guess at a yard on a lot with nothing on it (gPv: a paved place's
      // lot); every other place keeps its green yards, but for the plaza of Saint Mary's Cathedral, paving in life, the bare lots across the streets from it, and the south of Mission Bay, down to Mariposa Street, which the map counts to Potrero Hill. inner: the waterfront beside them, which belongs to no place
      { vec2 tz=m3dWorld(-vViewPosition).xz; float inner=smoothstep(424.,425.5,tz.x)*(1.-smoothstep(457.,459.,tz.x))*smoothstep(819.,820.5,tz.y)*(1.-smoothstep(859.5,861.,tz.y));
        if (own) { gPv=(1.-smoothstep(.04,.25,gYd))*uGdS; if ((tz.x>426. && tz.x<429.4 && tz.y>843.05 && tz.y<844.8) || (tz.x>427.1 && tz.x<428.3 && tz.y>844.7 && tz.y<845.5) || (tz.x>446.2 && tz.y<859.35 && tz.y>855.)) { gPv=uGdS; gYd=0.; } } else { gPv=inner*uGdS;   // (and its quays and piers, but for a deck of boards, as Pier 7's, told by its warm colour)
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        gPv*=1.-smoothstep(.12,.17,vColor.r-vColor.b);
#endif
        }
        if (own && vBlock.w>.28 && vBlock.w<.32 && tz.y>${ISLE_Z.toFixed(2)}) s*=2.3; }   // (Yerba Buena's roads, narrow: as in shader)
`:''}      if (uGdS>0. && (own || (uvS.x>0. && uvS.y>0. && uvS.x<1. && uvS.y<1.))) gSt=s; }
`:''}`;
    const paved = name => !!(MARKS && city && (city.lots[name] || (avenues && avenues.names.includes(name))) && !(city.open||[]).includes(name));   // (a place whose ground paints its own streets)
    // big(x,z): the road paint has a big street there (null until the worker has answered: whenMarks calls back then); marksOff: the ground's
    // own shader was given up (js/map3d.js pkGroundOff), so nothing paints a street and no ribbon may give way to one
    const big = (x,z) => bigAt ? bigAt(x,z) || !!(window.M3D.tunnels && window.M3D.tunnels.way(x,z)) : null, whenMarks = f => { if (bigAt) f(); else marksHeard.push(f); }, marksOff = () => { marksDead=true; U.uMarksOn.value=0; marksHeard.length=0; };
    const head = MARKS ? 'uniform sampler2D uMarks; uniform sampler2D uKind; uniform float uMarksOn; ' : '';
    return { U, update, ask:(x,z,redraw)=>loadCity(x,z,redraw,true), prepare, bind, mark, shader, near, head, paved, big, whenMarks, marksOff, marks: MARKS };
  }
  window.M3D.fabric = { streets, make, gl, rowRuns, rowThin, CS, NB, NT, NR, HOUSE };
})();
