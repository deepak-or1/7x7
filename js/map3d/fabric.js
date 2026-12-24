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
  const CS = 12;                                  // the side of a chunk, in map units
  const CLEAR = 0.2;                              // the least room between a building and the edge of its block's top or a line between sections
  const NB = 12, NT = 7;                          // numbers per building [x, y, z, turn, w, h, d, roof, place, tint, slot, the factor its height came down by (aHx)]; per tree [x, y, z, r, place, tint, slot]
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

  // env: { HOODS, BB, HT, hAt(i, x, z): the ground of place i at a point (without it: HT[i], a flat top), INFO, SUBD, REGS, proj, inTop(i, x, z), avoid: [[x, z, r], ...], strip: [[x, z], ...],
//   solid(x, z, r), dense(x, z): where the real buildings stand, and the part of town where every building is real (js/map3d/real.js; both or neither) }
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
    const hAt = env.hAt || (i => HT[i]);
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
      if (away) Object.assign(P, { bw: 1.8, bh: 2.5, st: 0.4, dp: 0.6, lw0: 0.55, lw1: 1.15, h0: 0.1, h1: 0.26, roof: 0, keep: 0.84, gap: 0.1, green: 0.75, big: 0.22 });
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

    // ---- one chunk ----
    function chunk(ix, iz) {
      const x0 = ix * CS, z0 = iz * CS, x1 = x0 + CS, z1 = z0 + CS, B = [], T = [], styled = env.look === 'b' || env.look === 'c', hs = HOUSE && env.look === 'a' ? HSTEPS : ''; let bays = 0;
      const own = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
      const GT = window.M3D.paint && window.M3D.paint.live && window.M3D.paint.GT || null;   // the painted look's G: more yard and street trees; null: as it is
      const tree = (P, x, z, r, tint, yard) => { if (env.solid && ((yard && env.dense(x, z)) || env.solid(x, z, r * 0.7))) return; if (!env.inTop(P.i, x, z) || !env.inTop(P.i, x + r, z + r * 0.5) || !env.inTop(P.i, x - r, z - r * 0.5) || blocked(x, z, r * 0.6) || (env.road && env.road(x, z, r + 0.12)) || (env.park && env.park(x, z, 0, P.i))) return; T.push(x, hAt(P.i, x, z), z, r, P.i, tint, 0); };
      for (let i = 0; i < HOODS.length; i++) {
        const bb = BB[i]; if (bb[2] < x0 - 3 || bb[0] > x1 + 3 || bb[3] < z0 - 3 || bb[1] > z1 + 3) continue;
        const P = plan(i, hs), c = P.c, s = P.s;
        const inPark = (x, z) => { if (env.park) return env.park(x, z, 0, P.i); for (const p of P.parks) if ((x - p[0]) * (x - p[0]) + (z - p[1]) * (z - p[1]) < p[2] * p[2]) return true; return false; };   // (env.park: the real parks, js/map3d/parks.js, once they are known; until then the clearings named after a park)
        if (P.kind !== 'built') {
          // trees on a loose grid: groves where the noise is high, lawn or open hill between them
          const sp = P.kind === 'park' ? 0.56 : 1.05, f = P.kind === 'park' ? 0.21 : 0.1, cut = P.kind === 'park' ? 0.42 : 0.5;
          for (let gi = Math.floor(x0 / sp); gi * sp < x1; gi++) for (let gj = Math.floor(z0 / sp); gj * sp < z1; gj++) {
            const R = rng(mix32(P.seed, gi, gj)), x = (gi + 0.15 + R() * 0.7) * sp, z = (gj + 0.15 + R() * 0.7) * sp; if (!own(x, z) || x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue;
            const n = noise(x * f, z * f, P.seed) * 0.7 + noise(x * f * 2.7, z * f * 2.7, P.seed + 7) * 0.3; if (n < cut && R() > 0.05) continue;
            tree(P, x, z, (P.kind === 'park' ? 0.2 + R() * 0.14 : 0.3 + R() * 0.2) * (n > cut + 0.1 ? 1.12 : 0.9), R());
          }
          continue;
        }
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
            if (env.solid && (env.dense(x, z) || env.solid(x, z, Math.max(hx, hz) + 0.04))) return;   // real buildings stand here (js/map3d/real.js), or this is the part of town where every building is real
            // clear of the block's edge by a narrow street (CLEAR), and of the lines between the place's sections: the two nearest seeds, the distance to their bisector
            for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (!env.inTop(P.i, x + (p * (hx + CLEAR) * c + q * (hz + CLEAR) * s), z + (-p * (hx + CLEAR) * s + q * (hz + CLEAR) * c))) return;
            if (P.seeds) { let a = -1, b = -1, da = Infinity, db = Infinity; for (let k = 0; k < P.seeds.length; k++) { const d = (x - P.seeds[k][0]) ** 2 + (z - P.seeds[k][1]) ** 2; if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; } }
              if ((db - da) / (2 * Math.hypot(P.seeds[a][0] - P.seeds[b][0], P.seeds[a][1] - P.seeds[b][1]) || 1) < CLEAR + Math.min(hx, hz)) return; }
            // the ridge of a pitched roof runs along the row: the box's long side is turned to lie along local x
            // on a slope it stands on the lowest ground under its corners, and is as tall above the ground at its middle as on the flat
            const gy = hAt(P.i, x, z); let y = gy; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = hAt(P.i, x + (p * hx * c + q * hz * s), z + (-p * hx * s + q * hz * c)); if (g < y) y = g; } hh += gy - y;
            const tint = R(), t2 = (tint * 7919.3) % 1;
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
              const a2 = side * (iw / 2 + P.st * 0.32), lu = rows ? b + (r2 - 0.5) * 0.1 : a2, lv = rows ? a2 : b + (r2 - 0.5) * 0.1; tree(P, P.ox + (uc + lu) * c + (vc + lv) * s, P.oz - (uc + lu) * s + (vc + lv) * c, 0.07 + r3 * 0.05, r3, true); }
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
      // in a seeded random order, so the first half of a chunk is an even half of it (a lighter fabric draws a part of each chunk)
      const shuffle = (A, n) => { const R = rng(mix32(77, ix, iz)), m = A.length / n, tmp = new Array(n); for (let i = m - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); if (i === j) continue; for (let k = 0; k < n; k++) tmp[k] = A[i * n + k]; for (let k = 0; k < n; k++) { A[i * n + k] = A[j * n + k]; A[j * n + k] = tmp[k]; } } return new Float32Array(A); };
      return { ix, iz, b: shuffle(B, NB), nb: B.length / NB, t: shuffle(T, NT), nt: T.length / NT, bays };
    }
    return { chunk, plan, core };
  }

  // ---- drawing ----
  // U: the uniforms js/map3d.js keeps (uPlace: the texture of place colours and lifts, row 0, and of how far each chunk has grown,
  // row 1; uTexW its width; uGrow: how far the fabric stands, 0 to 1; uFocus: x, z of the view's middle, and the distances between
  // which the fabric sinks away; uPale, uRoofK, uWallK: what the buildings are mixed towards and how far; uTree, uTreeK the same
  // for trees; uWin: the colour of lit windows, black by day)
  function gl(THREE, U, look) {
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
    homeLight = mix(.073,step(.59,fract(room*.618))*pane*(1.-.48*sash),detail);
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
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFab; varying vec3 vWin; uniform vec3 uWin;' + (HS ? '\nvarying float vH; varying vec3 vLot;' + (rows ? ' varying vec4 vRow;' : '') : ''))
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vFab;' + HF + (PT && PT.FABF ? '\n' + PT.FABF : '') + (HS ? '\n// m3d-look\n' : ''))
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
${rows && ON('c') ? 'if (vRow.z > .5) totalEmissiveRadiance += uWin*homeLight; else ' : ''}if (uWin.r + uWin.g + uWin.b > 0.0) { vec2 wc = vWin.xy / vec2(.077,.062), wi = floor(wc), wf = wc - wi;
  float lit = step(0.6, fract(sin(dot(wi, vec2(12.9898, 78.233))) * 43758.5453)) * step(0.22, wf.x) * step(wf.x, 0.78) * step(0.3, wf.y) * step(wf.y, 0.74);
  float fw = max(fwidth(wc.x), fwidth(wc.y)); totalEmissiveRadiance += uWin * mix(lit, 0.1, clamp(fw * 1.4 - 0.25, 0.0, 1.0)) * vWin.z; }`);
    };
    const tree = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.95 });
    // what the key light's shadow pass draws: the same shapes
    const depthOf = (pos, key) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => key; m.onBeforeCompile = s => { uni(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', pos); }; return m; };
    const bldDepth = depthOf(B_POS, 'm3d-fab-bd' + (NEW ? '-n' : '')), treeDepth = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
    window.M3D.grove.configure(THREE,tree,treeDepth,HEAD,U,false);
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
    const tg = window.M3D.grove.geometry(THREE,false);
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
    // the two meshes of a chunk (null where it has nothing), growing with the chunk's slot in the texture
    function mesh(c, slot) {
      for (let i = 0; i < c.nb; i++) c.b[i * NB + 10] = slot; for (let i = 0; i < c.nt; i++) c.t[i * NT + 6] = slot;
      let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < c.nb; i++) { const y = c.b[i * NB + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } for (let i = 0; i < c.nt; i++) { const y = c.t[i * NT + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const cx = (c.ix + 0.5) * CS, cz = (c.iz + 0.5) * CS, y = y0 < Infinity ? (y0 + y1) / 2 : 0, up = y0 < Infinity ? (y1 - y0) / 2 : 0;   // (the ground under a chunk is not level)
      return { b: c.nb ? inst(c.bays && bg.bay ? bg.bay : bg, c.b, c.nb, NB, cx, y, cz, up, [['aPos', 4], ['aSize', 4], ['aInfo', 3], ['aHx', 1]], bld, bldDepth) : null, t: c.nt ? inst(tg, c.t, c.nt, NT, cx, y, cz, up, [['aPos', 4], ['aInfo', 3]], tree, treeDepth) : null };
    }
    return { mesh, mats: { bld, tree, bldDepth, treeDepth }, tris: { b: 14, t: tg.index.count / 3, bay: 22 } };
  }

  window.M3D = window.M3D || {};
  // A texel per street corner. Its channels are the four surrounding blocks.
  // Each block only owns one channel at each endpoint, so generation order
  // does not matter and a replacement chunk can remove an old street.
  function streets(THREE) {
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
      try { worker=new Worker('js/map3d/garden-worker.js',{name:MARKS}); }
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
      U.uLaneK.value=grow*(1-THREE.MathUtils.smoothstep(d,far?16:11,far?46:26));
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
        const yards=PAVED.includes(name) ? 0 : P.roof>0 ? .8 : .5;   // how much of its blocks is yards (the sheds of Bayview and downtown: next to none)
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
${FULL?`          // the crossing's bars: one on the middle, evenly out to the kerbs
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
      float strength=(1.-smoothstep(.14,.31,d))*(1.-parkZone)*smoothstep(.0,.04,border)*uCoreK;
      float focus=1.-smoothstep(${far?'14.,46.':'8.,26.'},length(vViewPosition));
      float walk=1.-smoothstep(.008,.051,d);
      vec3 road=mix(vec3(.194,.229,.266),vec3(.058,.07,.127),m3dS.x);
      vec3 paving=mix(vec3(.39,.36,.326),vec3(.15,.18,.27),m3dS.x);
      vec3 pigment=mix(road,paving,walk);
      pigment=mix(mix(vec3(.268,.279,.286),vec3(.064,.08,.133),m3dS.x),pigment,.22+.78*focus);
      pigment*=1.-.16*(1.-smoothstep(0.,.021,d))*focus;
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment,strength*.90);
    }
    // Work in street coordinates on the same ground that carries the houses.
    if(uLaneK>.001 && abs(vBlock.z)>.1 && top>.6) {
      float d, occupied=1.;${MARKS?' vec4 paint=vec4(0.);':''}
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
      float aa=clamp(.52*fwidth(d),.002,.04);
      float pavement=1.-smoothstep(.157-aa,.157+aa,d);
      float lane=1.-smoothstep(.093-aa,.093+aa,d);
      float curb=1.-smoothstep(.005,.005+aa,abs(d-.099));
      float shade=1.-smoothstep(.003,.003+aa,abs(d-.090));
      float visibility=uLaneK*${far?'(1.-smoothstep(14.,44.,length(vViewPosition)))*(1.-smoothstep(.07,.15,fwidth(d)))':'(1.-smoothstep(8.,22.,length(vViewPosition)))'}*(1.-parkZone);
      vec3 walk=mix(vec3(.492,.468,.411),vec3(.19,.215,.32),m3dS.x);
      vec3 street=mix(vec3(.199,.234,.257),vec3(.067,.079,.13),m3dS.x);
      // Soften the edge behind the curb and cool the asphalt in the shade.
      if (vBlock.z<0.) {
        street=mix(street,vec3(.144,.183,.217),.65*(1.-m3dS.x));
        walk*=1.+(vBlock.z< -1.5 ? -.045 : .065)*(1.-m3dS.x);
      }
      vec3 pigment=mix(walk,street,lane);
      pigment*=1.+(.19*curb-.23*shade)*(1.-smoothstep(.006,.028,aa));
${MARKS?'      pigment=mix(pigment,paint.rgb,paint.a*lane*(1.-smoothstep(.074,.084,d)));\n':''}      // Let the paint pick up the changing light on the ground.
      pigment*=mix(1.,clamp(dot(diffuseColor.rgb,vec3(.61,1.19,.22)),.70,1.16),.28*(1.-m3dS.x));
      pigment*=1.-.17*smoothstep(.128,.161,d)*step(.092,d);
      // Lower the contrast of curbs as whole blocks come into view.
      float close=1.-smoothstep(6.,15.,length(vViewPosition));
      pigment=mix(mix(vec3(.278,.296,.297),vec3(.12,.16,.26),m3dS.x),pigment,.32+.68*close);
      float yard=smoothstep(.151,.19,d)*(1.-smoothstep(.20,vBlock.z<0.?.28:.49,d));
      diffuseColor.rgb*=1.-yard*vec3(.16,.14,.083)*visibility*occupied;
      float coverage=pavement;
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment,coverage*visibility*.94);
    }`;
    // The ground's paint (js/map3d/paint.js GROUND) asks for the street before the streets are drawn: gSt, the distance from the middle of the
    // nearest one (9: not known, also until the streets are there: uGdS, js/map3d.js gdStep), and gYd, how much of the blocks is yards (bind; -1: not known: the waterfront, and everywhere outside San Francisco).
    const near = `float gSt=9., gYd=-1.;
${city ? `    { vec2 uvS=(m3dWorld(-vViewPosition).xz-vec2(${city.left}.,${city.top}.))*vec2(${city.scale/city.width},${city.scale/city.height}); bool own=vBlock.z<-.1;
      float s=texture2D(uAvenues,uvS).r*.19*(vBlock.z>-1.5 && own ? 1. : 1.105)*1.5;
      if (own) gYd=vBlock.w;
      if (uGdS>0. && (own || (uvS.x>0. && uvS.y>0. && uvS.x<1. && uvS.y<1.))) gSt=s; }
`:''}`;
    const paved = name => !!(MARKS && city && (city.lots[name] || (avenues && avenues.names.includes(name))) && !(city.open||[]).includes(name));   // (a place whose ground paints its own streets)
    // big(x,z): the road paint has a big street there (null until the worker has answered: whenMarks calls back then); marksOff: the ground's
    // own shader was given up (js/map3d.js pkGroundOff), so nothing paints a street and no ribbon may give way to one
    const big = (x,z) => bigAt ? bigAt(x,z) : null, whenMarks = f => { if (bigAt) f(); else marksHeard.push(f); }, marksOff = () => { marksDead=true; U.uMarksOn.value=0; marksHeard.length=0; };
    const head = MARKS ? 'uniform sampler2D uMarks; uniform sampler2D uKind; uniform float uMarksOn; ' : '';
    return { U, update, ask:(x,z,redraw)=>loadCity(x,z,redraw,true), prepare, bind, mark, shader, near, head, paved, big, whenMarks, marksOff, marks: MARKS };
  }
  window.M3D.fabric = { streets, make, gl, CS, NB, NT };
})();
