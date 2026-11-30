// Stamps: thirty goals over the log in five groups of six (the Bay Area's), and two on the Las Vegas map's own first screen.
// The rules are exact and read only the log and the app's data (data/geo.js, info.js, guide.js, subareas.js, landmarks.js), except
// Nine counties, which needs the county lookup below (the app has no county field), and Shutterbug and Two of us, which need the
// shared log (photos and who logged a spot live there). The engine (score) takes the log and returns, for every stamp: earned or not,
// its tier (bronze, silver, gold), progress (have of need), what counts so far (with date and who), what is left, and the date it was
// earned (the day the last needed item was logged). It runs once per change of the log, not per redraw: snap() keeps the result for a
// fingerprint of the log (the app keeps no update counter it bumps before a save; the fingerprint is one pass over the spots).
// Also here: the passport-page grid at the bottom of a map's first screen, the card a tapped stamp raises over it, the stamp's own
// page behind "Details" (app.js view 'stamp'), and "Show on the map", which uses only what the map already takes from the app: the
// place dimming (alphaFor), the quiz's labelled marks and its camera fit. Nothing runs at load beyond defining functions.
// init({ state, panel, map, sheet, go, render, setHead, toast, esc, attr, niceDate, isPhone, nameKey, metres, cleanName, BY_SLUG,
// KINDS, IDX, REGIONS, owners, U }) from app.js. Everything read from the log is untrusted: own keys only, strings escaped on output.
window.Stamps = (() => {
  let A = null;
  // ---------- the set ----------
  // the county of each East Bay and North Bay place; every other region is one county (new data: the app has no county field)
  const COUNTY = {
    Alameda: 'Oakland|Berkeley|Emeryville|Alameda|Piedmont|Albany|San Leandro|Hayward|San Lorenzo|Castro Valley|Union City|Newark|Fremont|Dublin|Pleasanton|Livermore',
    'Contra Costa': 'El Cerrito|Kensington|Richmond|Martinez|Pleasant Hill|Concord|Clayton|Walnut Creek|Lafayette|Orinda|Moraga|Danville|Alamo|San Ramon|San Pablo|Pinole|Hercules|Rodeo|Crockett|Antioch|Pittsburg|Oakley|Brentwood',
    Solano: 'Vallejo|Benicia|Fairfield|Suisun City|Vacaville|Dixon|Rio Vista',
    Napa: 'American Canyon|Napa|Yountville|St. Helena|Calistoga',
    Sonoma: 'Petaluma|Rohnert Park|Cotati|Sebastopol|Santa Rosa|Windsor|Healdsburg|Cloverdale|Sonoma|Glen Ellen|Bodega Bay|Guerneville',
  };
  const REGION_COUNTY = { sf: 'San Francisco', marin: 'Marin', penin: 'San Mateo', south: 'Santa Clara' };
  const COUNTIES = ['San Francisco', 'Marin', 'Sonoma', 'Napa', 'Solano', 'Contra Costa', 'Alameda', 'San Mateo', 'Santa Clara'];
  let countyMap = null;
  const countyOf = h => { if (!countyMap) { countyMap = new Map(); for (const c in COUNTY) COUNTY[c].split('|').forEach(n => countyMap.set(n, c)); } return countyMap.get(h.name) || REGION_COUNTY[h.region] || null; };
  // sections: [place, section] (a list: any one of them; '*': anywhere in the place), names exactly as in data/subareas_*.json
  const SEC = {
    hills: [['North Beach', 'Telegraph Hill'], ['Nob Hill', ['Huntington Park', 'Cable Car Barn']], ['Russian Hill', ['Hyde Street', 'Crooked Lombard', 'Macondray Lane']], ['South of Market', 'Rincon Hill'], ['Twin Peaks', 'Twin Peaks Summit'], ['West of Twin Peaks', 'Mount Davidson'], ['Inner Richmond', 'Lone Mountain & USF']],
    shore: [['South of Market', 'South Beach'], ['Financial District', 'Ferry Building'], ['North Beach', "Levi's Plaza"], ['North Beach', 'Pier 39'], ['North Beach', "Fisherman's Wharf"], ['Russian Hill', 'Aquatic Park'], ['Marina', 'Fort Mason'], ['Marina', 'Marina Green'], ['Presidio', 'Crissy Field'], ['Presidio', 'Fort Point']],
    cable: [['Downtown/Civic Center', 'Union Square'], ['Nob Hill', 'Cable Car Barn'], ['Russian Hill', 'Hyde Street'], ['Russian Hill', 'Aquatic Park'], ['North Beach', "Fisherman's Wharf"], ['Financial District', 'Embarcadero Center'], ['Chinatown', 'Grant Avenue'], ['Nob Hill', 'Polk Gulch']],
    ggp: [['Haight Ashbury', 'The Panhandle'], ['Golden Gate Park', 'Conservatory & Hippie Hill'], ['Golden Gate Park', 'Music Concourse'], ['Golden Gate Park', 'Hellman Hollow'], ['Golden Gate Park', 'Stow Lake & Arboretum'], ['Golden Gate Park', 'Polo Fields'], ['Golden Gate Park', 'Windmills & Bison Paddock'], ['Outer Sunset', 'Ocean Beach']],
    peaks: [['Twin Peaks', 'Twin Peaks Summit'], ['West of Twin Peaks', 'Mount Davidson'], ['San Bruno Mountain', 'Summit & Ridge Trail'], ['Mount Tam & Muir Woods', 'East Peak'], ['Angel Island', 'Mount Livermore'], ['Corte Madera', 'Ring Mountain'], ['Novato', 'San Marin & Mount Burdell'], ['Montara & Moss Beach', 'Montara Mountain']],
    ocean: [['Outer Sunset', 'Ocean Beach'], ['Seacliff', 'Lands End'], ['Seacliff', 'Sea Cliff'], ['Presidio', 'Baker Beach'], ['Lakeshore', 'Fort Funston'], ['Outer Richmond', 'La Playa']],
    bay: [['Presidio', 'Crissy Field'], ['Marina', 'Marina Green'], ['Marina', 'Fort Mason'], ['Russian Hill', 'Aquatic Park'], ['North Beach', "Fisherman's Wharf"], ['North Beach', 'Pier 39'], ['North Beach', "Levi's Plaza"], ['Financial District', 'Ferry Building'], ['South of Market', 'South Beach'], ['South of Market', 'Mission Bay'], ['Potrero Hill', 'Pier 70 & Crane Cove'], ['Bayview', 'India Basin'], ['Treasure Island/YBI', '*']],
  };
  const PLACES = {
    hwy1: ['Bodega Bay', 'Point Reyes Station', 'Bolinas', 'Stinson Beach', 'Muir Beach', 'Pacifica', 'Montara & Moss Beach', 'El Granada', 'Half Moon Bay', 'Pescadero'],
    islands: ['Alcatraz', 'Angel Island', 'Treasure Island/YBI', 'Alameda'],
    oceanTowns: ['Stinson Beach', 'Muir Beach', 'Bolinas', 'Pacifica', 'Montara & Moss Beach', 'El Granada', 'Half Moon Bay', 'Pescadero', 'Bodega Bay', 'Marin Headlands'],
    bayTowns: ['Sausalito', 'Tiburon', 'Belvedere', 'Alameda', 'Emeryville', 'Richmond', 'Foster City', 'Angel Island', 'Alcatraz', 'Benicia', 'Vallejo', 'Crockett', 'Martinez'],
  };
  const REG6 = [['sf', 'The City'], ['marin', 'Marin'], ['east', 'East Bay'], ['penin', 'Peninsula'], ['south', 'South Bay'], ['north', 'North Bay']];
  // the set: g group, e emblem, d difficulty, goal (the card and the page), story (the page's short line), tiers [bronze, silver, gold],
  // unit: what the bar on the map counts, more: what a count without a list of names still needs ("2 more five-star spots")
  const SET = [
    { g: 'Crossings', id: 'first', name: 'First flag', e: 'flag', d: 'easy', goal: 'Log a spot anywhere and plant your first flag.', story: 'Every map starts with one flag. Log a spot you have been to and its place gets one.' },
    { g: 'Crossings', id: 'gg', name: 'Over the Golden Gate', e: 'bridge', d: 'easy', goal: 'Cross the Golden Gate and log a spot anywhere in Marin.', story: 'The bridge is the easy part. Sausalito, Mill Valley or the Headlands: one spot anywhere in Marin counts.', unit: 'region' },
    { g: 'Crossings', id: 'bb', name: 'Over the Bay Bridge', e: 'baybridge', d: 'easy', goal: 'Cross the Bay Bridge and log a spot anywhere in the East Bay.', story: 'Over to Oakland, Berkeley or beyond: one spot anywhere in the East Bay counts.', unit: 'region' },
    { g: 'Crossings', id: 'six', name: 'All six regions', e: 'compass', d: 'medium', goal: 'Explore at least one place in each of the Bay Area’s six regions.', story: 'The City, Marin, the East Bay, the Peninsula, the South Bay and the North Bay: one explored place in each.', unit: 'regions' },
    { g: 'Crossings', id: 'nine', name: 'Nine counties', e: 'map', d: 'hard', goal: 'Log a spot in all nine Bay Area counties, Sonoma to Santa Clara.', story: 'San Francisco, Marin, Sonoma, Napa, Solano, Contra Costa, Alameda, San Mateo and Santa Clara: one spot in each.', unit: 'counties' },
    { g: 'Crossings', id: 'islands', name: 'Island hopper', e: 'island', d: 'medium', goal: 'Set foot on all four islands of the Bay: Alcatraz, Angel, Treasure and Alameda.', story: 'Four islands, four boats or bridges. Alameda counts: it has been an island since 1902.', unit: 'islands' },
    { g: 'City classics', id: 'city', name: 'The City', e: 'skyline', d: 'medium', goal: 'Explore the city’s 38 neighborhoods: ten, then half, then every one.', tiers: [10, 19, 38], story: 'From the Marina to the Excelsior. Bronze at ten, silver at half, gold for every one.', unit: 'neighborhoods' },
    { g: 'City classics', id: 'hills', name: 'Seven hills', e: 'hills', d: 'medium', goal: 'Climb the seven hills the city was first said to sit on.', story: 'Telegraph, Nob, Russian and Rincon, then Twin Peaks, Mount Davidson and Lone Mountain. A spot logged on a hill counts for it.', unit: 'hills' },
    { g: 'City classics', id: 'shore', name: 'Ballpark to the Bridge', e: 'wave', d: 'medium', goal: 'Walk the waterfront from the ballpark to Fort Point, under the Golden Gate.', story: 'About seven miles on the flat, along the Embarcadero, past the piers and the Marina, across Crissy Field to the fort under the bridge. Do it in one go or in pieces: any spot you log in a stop counts.', unit: 'stops' },
    { g: 'City classics', id: 'cable', name: 'Every cable car line', e: 'cablecar', d: 'medium', goal: 'Ride all three cable car lines and get off at each end and at the barn.', story: 'Powell-Hyde, Powell-Mason and California Street. Grant Avenue stands in for the California line’s stop in Chinatown.', unit: 'stops' },
    { g: 'City classics', id: 'ggp', name: 'Panhandle to the beach', e: 'windmill', d: 'medium', goal: 'Cross Golden Gate Park end to end, from the Panhandle to Ocean Beach.', story: 'East to west: the Panhandle, the Conservatory, the museums, the lakes, the polo field and the windmills, then the ocean.', unit: 'stops' },
    { g: 'City classics', id: 'postcard', name: 'Postcard skyline', e: 'tower', d: 'hard', goal: 'Stand at every landmark drawn on the map, from Coit Tower to the Campanile.', story: 'Fourteen landmarks the map draws, from the Painted Ladies to Sather Tower in Berkeley. A spot within 300 metres of one counts.', unit: 'landmarks' },
    { g: 'Habits', id: 'weekends', name: 'Weekend streak', e: 'calendar', d: 'medium', goal: 'Log a spot on a Saturday or Sunday, weekend after weekend.', tiers: [4, 8, 12], story: 'The longest run of weekends in a row with a visit. Miss one and a new run starts.', more: 'weekends in a row' },
    { g: 'Habits', id: 'regular', name: 'Regular', e: 'door', d: 'medium', goal: 'Go back to the same spot until they know your order: five visits.', story: 'Five different days at one spot. Each "Been again" on a spot adds a visit.', more: 'visits' },
    { g: 'Habits', id: 'five', name: 'Top shelf', e: 'star', d: 'medium', goal: 'Find five spots you would give five stars.', story: 'Five places you would send a friend to without a second thought. Rate a spot five stars and it counts.', more: 'five-star spots' },
    { g: 'Habits', id: 'year', name: 'Year round', e: 'sun', d: 'hard', goal: 'Log a visit in every month of the year.', story: 'Twelve months, in any years. The winter ones are the hard part.' },
    { g: 'Habits', id: 'photos', name: 'Shutterbug', e: 'camera', d: 'easy', goal: 'Photos on ten of your spots, then twenty-five, then fifty.', tiers: [10, 25, 50], story: 'A spot you have been to with at least one photo counts.', more: 'spots with photos', shared: true },
    { g: 'Habits', id: 'two', name: 'Two of us', e: 'two', d: 'medium', goal: 'Five spots you have both been to, each logged in your own name.', story: 'The same place logged by each of you in your own name, or one entry the app joined from both of yours.', more: 'spots you have both logged', shared: true },
    { g: 'Taste', id: 'coffee', name: 'Coffee crawl', e: 'cup', d: 'easy', goal: 'Coffee in different neighborhoods: five, ten, twenty.', tiers: [5, 10, 20], story: 'One coffee spot per neighborhood counts.', more: 'neighborhoods with coffee' },
    { g: 'Taste', id: 'views', name: 'Viewfinder', e: 'eye', d: 'easy', goal: 'Log the views: three, then ten, then twenty-five.', tiers: [3, 10, 25], story: 'Hilltops, piers and benches with a view: log one as a view and it counts.', more: 'views' },
    { g: 'Taste', id: 'parks', name: 'Park ranger', e: 'tree', d: 'easy', goal: 'A park spot in five, ten, then twenty-five different places.', tiers: [5, 10, 25], story: 'One park spot per place counts.', more: 'places with a park spot' },
    { g: 'Taste', id: 'night', name: 'Night owl', e: 'moon', d: 'medium', goal: 'A drink in five of the sixteen neighborhoods known for nightlife.', story: 'From North Beach and the Mission to Oakland and Guerneville. A drink logged in five of them counts.', unit: 'places' },
    { g: 'Taste', id: 'day', name: 'Breakfast to nightcap', e: 'clock', d: 'medium', goal: 'Coffee, a meal, a view and a drink, all on the same day.', story: 'Four spots of four kinds, all with the same date.' },
    { g: 'Taste', id: 'guide', name: 'By the book', e: 'book', d: 'medium', goal: 'Do everything in one neighborhood’s guide.', tiers: [1, 5, 15], story: 'Each place’s guide has three to six things to do. Log a spot for every one and that guide is done.', more: 'guides done' },
    { g: 'Fog, coast & epics', id: 'micro', name: 'Microclimates', e: 'sunfog', d: 'easy', goal: 'Sun and fog in one day: a sunbelt place and a permanent-cloud place.', story: 'One of the sunniest places and one of the foggiest, logged on the same date.' },
    { g: 'Fog, coast & epics', id: 'ocean', name: 'Ocean to bay', e: 'oceanbay', d: 'medium', goal: 'Touch the Pacific and the Bay on the same day.', story: 'A beach or coast town on the ocean side and a spot on the bay side, logged on the same date.' },
    { g: 'Fog, coast & epics', id: 'karl', name: 'Karl’s country', e: 'fog', d: 'hard', goal: 'Explore all twelve places the fog never leaves.', story: 'Karl is the fog’s local nickname. These twelve places sit in it most of the summer.', unit: 'places' },
    { g: 'Fog, coast & epics', id: 'peaks', name: 'Peak bagger', e: 'peak', d: 'hard', goal: 'Stand on eight summits around the Bay, Twin Peaks to Mount Tam.', story: 'Twin Peaks, Mount Davidson, San Bruno Mountain, Mount Tam’s East Peak, Mount Livermore, Ring Mountain, Mount Burdell and Montara Mountain.', unit: 'summits' },
    { g: 'Fog, coast & epics', id: 'hwy1', name: 'Highway 1', e: 'road', d: 'epic', goal: 'Every coast town on Highway 1, Bodega Bay down to Pescadero.', story: 'About 120 miles of coast road: oyster shacks, cliffs, fog and tiny beach towns. A spot logged in a town counts for it.', unit: 'stops' },
    { g: 'Fog, coast & epics', id: 'bay', name: 'The whole Bay', e: 'infinity', d: 'epic', goal: 'Explore every one of the Bay Area’s 166 places.', story: 'Every town and neighborhood on the Bay Area map.', unit: 'places' },
  ];
  // the Las Vegas map's own two, on its first screen
  const VEGAS = [
    { g: 'Las Vegas', id: 'lv', name: 'Viva Las Vegas', e: 'dice', d: 'easy', goal: 'Log a spot anywhere on the Strip.', story: 'One spot on the Strip, from the North Strip down to the South Strip.', unit: 'region' },
    { g: 'Las Vegas', id: 'strip', name: 'The whole Strip', e: 'spade', d: 'medium', goal: 'Explore all five stretches of the Strip.', story: 'North Strip, Wynn & Venetian, Center Strip, CityCenter & MGM and South Strip: a spot in each.', unit: 'places' },
  ];
  const GROUPS = ['Crossings', 'City classics', 'Habits', 'Taste', 'Fog, coast & epics'];
  const TIER = ['', 'Bronze', 'Silver', 'Gold'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const KIND_TODO = { coffee: 'a coffee', food: 'a meal', view: 'a view', drink: 'a drink' };
  const okDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const str = v => typeof v === 'string' ? v.slice(0, 120) : '';

  // ---------- the engine ----------
  // D: { GEO, INFO, GUIDE, SUBAREAS, LANDMARKS }; log: { hoods: hand flags by slug, spots }; H: { nameKey, metres, cleanName, bySlug,
  // shared (the log is the shared one), photoCount(id) (photos known on a spot), vegas (score the Las Vegas pair instead) }
  function score(D, log, H) {
    const HOODS = D.GEO.hoods, INFO = D.INFO || {}, GUIDE = D.GUIDE || {}, SUB = D.SUBAREAS || {}, LM = D.LANDMARKS || [];
    const own = (o, k) => !!o && typeof o === 'object' && Object.hasOwn(o, k);
    const byName = new Map(HOODS.map(h => [h.name, h])), info = n => own(INFO, n) ? INFO[n] : {};
    const spots = log && log.spots && typeof log.spots === 'object' ? log.spots : {};
    const datesOf = s => H.visitsOf ? H.visitsOf(s) : okDate(s.at) ? [s.at] : []; // the app's own rule (js/lookback.js visitsOf): real dates up to tomorrow, `at` the latest visit
    const dk = d => d || '\uffff', byDate = (a, b) => dk(a) < dk(b) ? -1 : dk(a) > dk(b) ? 1 : 0; // no date sorts last
    // been spots in a place the map knows, earliest first: a target is matched by its earliest spot
    const been = [];
    for (const id of Object.keys(spots)) { const s = spots[id]; if (!s || typeof s !== 'object' || Array.isArray(s) || (s.status || 'been') !== 'been' || typeof s.hood !== 'string' || !byName.has(s.hood)) continue; const ds = datesOf(s); been.push({ id, s, ds, d0: ds[0] || '' }); }
    been.sort((a, b) => byDate(a.d0, b.d0));
    const index = key => { const m = new Map(); for (const b of been) { const k = key(b); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(b); } return m; };
    const inHood = index(b => b.s.hood), inSec = index(b => typeof b.s.sub === 'string' ? b.s.hood + '\u0000' + b.s.sub : null), byKey = index(b => H.nameKey(b.s.name) || null);
    const hasLL = s => typeof s.lat === 'number' && typeof s.lon === 'number' && isFinite(s.lat) && isFinite(s.lon);
    // explored places: a hand flag (log.hoods, by slug) or a been spot; the first date
    const expl = new Map();
    const flags = log && log.hoods && typeof log.hoods === 'object' ? log.hoods : {};
    for (const k of Object.keys(flags)) { const n = own(H.bySlug, k) ? H.bySlug[k] : null; if (n && byName.has(n)) expl.set(n, flags[k] && okDate(flags[k].at) ? flags[k].at : ''); }
    for (const b of been) { const was = expl.get(b.s.hood); if (was === undefined || (b.d0 && (!was || b.d0 < was))) expl.set(b.s.hood, b.d0); }
    const line = b => ({ spot: b.id, label: str(b.s.name), sub: str(b.s.sub), hood: b.s.hood, date: b.d0, by: H.cleanName(b.s.by), kind: str(b.s.kind), rating: b.s.rating === 5 ? 5 : 0 });
    const earliest = lists => { let best = null; for (const l of lists) if (l && l.length && (!best || dk(l[0].d0) < dk(best.d0))) best = l[0]; return best; };
    const fromTargets = (targets, cands, labelOf, where) => { const counted = [], left = []; for (const t of targets) { const m = earliest(cands(t)); if (m) counted.push(Object.assign(line(m), { target: labelOf(t) })); else left.push(Object.assign({ label: labelOf(t) }, where(t))); } return { counted, left, have: counted.length, need: targets.length }; };
    const secList = (h, s) => s === '*' ? [inHood.get(h)] : [].concat(s).map(x => inSec.get(h + '\u0000' + x));
    const secSet = key => fromTargets(SEC[key], t => secList(t[0], t[1]), t => t[1] === '*' || Array.isArray(t[1]) ? t[0] : t[1], t => t[1] === '*' ? { hood: t[0], place: true } : { hood: t[0], subs: [].concat(t[1]) });
    const placeSet = names => fromTargets(names, n => [inHood.get(n)], n => n, n => ({ hood: n, place: true }));
    const placeExplSet = names => { const counted = [], left = []; for (const n of names) { if (expl.has(n)) { const l = inHood.get(n); counted.push(l ? Object.assign(line(l[0]), { target: n }) : { label: n, hood: n, flag: true, date: expl.get(n), by: '', target: n }); } else left.push({ label: n, hood: n, place: true }); } counted.sort((a, b) => byDate(a.date, b.date)); return { counted, left, have: counted.length, need: names.length }; };
    const kindPlaces = (kind, ok) => { const seen = new Map(); for (const b of been) if (b.s.kind === kind && (!ok || ok(b.s.hood)) && !seen.has(b.s.hood)) seen.set(b.s.hood, b); return [...seen.values()].map(line); };
    const days = () => { const m = new Map(); for (const b of been) for (const d of b.ds) { if (!m.has(d)) m.set(d, []); m.get(d).push(b); } return m; };
    const sameDay = (ta, tb) => { const m = days(); for (const d of [...m.keys()].sort()) { const l = m.get(d), a = l.find(ta), b = l.find(tb); if (a && b) return { date: d, spots: [a, b] }; } return null; };
    const nonVegas = n => byName.get(n).region !== 'vegas';
    const set = (H.vegas ? VEGAS : SET).filter(st => !H.only || st.id === H.only), out = []; // only: one stamp (Shutterbug again as photos load)
    for (const st of set) {
      let r = { counted: [], left: [], have: 0, need: 1 };
      const id = st.id;
      if (id === 'first') r = { counted: been.slice(0, 1).map(line), left: been.length ? [] : [{ label: 'any spot you have been to' }], have: been.length ? 1 : 0, need: 1 };
      else if (id === 'gg' || id === 'bb') { const reg = id === 'gg' ? 'marin' : 'east', m = been.find(b => byName.get(b.s.hood).region === reg); r = { counted: m ? [line(m)] : [], left: m ? [] : [{ label: id === 'gg' ? 'a spot anywhere in Marin' : 'a spot anywhere in the East Bay', region: reg }], have: m ? 1 : 0, need: 1 }; }
      else if (id === 'six') r = fromTargets(REG6, t => [been.filter(b => byName.get(b.s.hood).region === t[0])], t => t[1], t => ({ region: t[0] }));
      else if (id === 'nine') r = fromTargets(COUNTIES, c => [been.filter(b => countyOf(byName.get(b.s.hood)) === c)], c => c, c => ({ county: c }));
      else if (id === 'islands') r = placeSet(PLACES.islands);
      else if (id === 'city') r = placeExplSet(HOODS.filter(h => h.region === 'sf').map(h => h.name));
      else if (id === 'hills' || id === 'shore' || id === 'cable' || id === 'ggp' || id === 'peaks') r = secSet(id);
      else if (id === 'postcard') { const L = LM.filter(l => l && byName.has(l.hood) && nonVegas(l.hood)); r = fromTargets(L, l => [been.filter(b => hasLL(b.s) && H.metres(b.s, l) <= 300)], l => l.name, l => ({ hood: l.hood, lon: l.lon, lat: l.lat })); }
      else if (id === 'weekends') { // Saturday and Sunday make one weekend, keyed by its Saturday; the longest run of weekends in a row
        const wk = new Map(); for (const b of been) for (const d of b.ds) { const t = new Date(d + 'T12:00:00Z'), dow = t.getUTCDay(); if (dow !== 0 && dow !== 6) continue; const sat = new Date(t - (dow === 0 ? 864e5 : 0)).toISOString().slice(0, 10); if (!wk.has(sat) || d < wk.get(sat)) wk.set(sat, d); }
        let best = [], cur = []; const reach = []; for (const s of [...wk.keys()].sort()) { if (cur.length && (Date.parse(s) - Date.parse(cur[cur.length - 1])) / 864e5 === 7) cur.push(s); else cur = [s]; if (!reach[cur.length]) reach[cur.length] = wk.get(s); if (cur.length > best.length) best = cur.slice(); } // reach[n]: the day a run first reached n weekends
        r = { counted: best.map(s => ({ week: s, date: wk.get(s) })), left: [], have: best.length, need: 4, reach };
      }
      else if (id === 'regular') { let top = null; for (const b of been) if (!top || b.ds.length > top.ds.length) top = b; for (const b of been) if (b.ds.length >= 5 && (top.ds.length < 5 || b.ds[4] < top.ds[4])) top = b; /* earned: the spot that reached five visits first */ r = top ? { counted: top.ds.map(d => Object.assign(line(top), { date: d })), left: [], have: Math.min(5, top.ds.length), need: 5, spotName: str(top.s.name) } : r; r.need = 5; }
      else if (id === 'five') { const seen = new Set(), m = []; for (const b of been) { if (b.s.rating !== 5) continue; const k = H.nameKey(b.s.name) + '\u0000' + b.s.hood; if (seen.has(k)) continue; seen.add(k); m.push(line(b)); } r = { counted: m, left: [], have: Math.min(5, m.length), need: 5 }; } // the same spot logged by both of you counts once (by name and place: two branches of one café count twice)
      else if (id === 'year') { const mo = new Map(); for (const b of been) for (const d of b.ds) { const k = +d.slice(5, 7); if (!mo.has(k) || d < mo.get(k).date) mo.set(k, Object.assign(line(b), { date: d, target: MONTHS[k - 1] })); } r = { counted: [...mo.keys()].sort((a, b) => a - b).map(k => mo.get(k)), left: MONTHS.filter((n, i) => !mo.has(i + 1)).map(n => ({ label: n })), have: mo.size, need: 12 }; }
      else if (id === 'two') { // one spot: the same name, chained within 150 m (app.js mergeSpots); it counts when two people's names show on it
        if (H.shared) {
          const people = new Set(been.map(b => H.cleanName(b.s.by)).filter(Boolean)); // everyone the log has a spot by
          // a folded entry (spot.also) keeps only the first person's `by`; app.js fold() keeps each other entry's note as "Name: note", the one
          // place the other name survives. Only a name someone logged a spot under counts, so a note that starts "Tip: " is not a person
          const noteNames = s => Array.isArray(s.also) && s.also.length && typeof s.note === 'string' ? s.note.split(' · ').map(x => { const m = /^([^:]{1,24}): /.exec(x); return m ? H.cleanName(m[1]) : ''; }).filter(n => people.has(n)) : [];
          const pairs = [];
          for (const g0 of byKey.values()) {
            const up = g0.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
            for (let i = 0; i < g0.length; i++) for (let j = i + 1; j < g0.length; j++) if (hasLL(g0[i].s) && hasLL(g0[j].s) && H.metres(g0[i].s, g0[j].s) <= 150) up[root(i)] = root(j);
            const groups = new Map(); g0.forEach((b, i) => { const k = root(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); });
            for (const g of groups.values()) {
              const first = new Map(); for (const b of g) { const n = H.cleanName(b.s.by); if (n && (!first.has(n) || dk(b.d0) < dk(first.get(n)))) first.set(n, b.d0); }
              const late = new Map(); for (const b of g) for (const n of noteNames(b.s)) if (!first.has(n)) late.set(n, b.ds[b.ds.length - 1] || ''); // folded in: the date is not kept, the latest visit is an upper bound
              const names = [...first.keys(), ...late.keys()]; if (names.length < 2) continue;
              const ds = [...first.values(), ...late.values()].sort(byDate);
              pairs.push(Object.assign(line(g[0]), { date: ds.length >= 2 && okDate(ds[1]) ? ds[1] : '', by: and(names) }));
            }
          }
          pairs.sort((a, b) => byDate(a.date, b.date)); r = { counted: pairs, left: [], have: Math.min(5, pairs.length), need: 5 };
        }
        else r = { counted: [], left: [], have: 0, need: 5, needsShared: true };
      }
      else if (id === 'photos') { if (H.shared) { const m = been.filter(b => H.photoCount(b.id) > 0).map(line); r = { counted: m, left: [], have: m.length, need: 10 }; } else r = { counted: [], left: [], have: 0, need: 10, needsShared: true }; }
      else if (id === 'coffee') { const m = kindPlaces('coffee'); r = { counted: m, left: [], have: m.length, need: 5 }; }
      else if (id === 'views') { const m = been.filter(b => b.s.kind === 'view').map(line); r = { counted: m, left: [], have: m.length, need: 3 }; }
      else if (id === 'parks') { const m = kindPlaces('park'); r = { counted: m, left: [], have: m.length, need: 5 }; }
      else if (id === 'night') { const ok = n => nonVegas(n) && Array.isArray(info(n).tags) && info(n).tags.includes('nightlife'); const m = kindPlaces('drink', ok), got = new Set(m.map(x => x.hood)); r = { counted: m, left: HOODS.filter(h => ok(h.name) && !got.has(h.name)).map(h => ({ label: h.name, hood: h.name, place: true })), have: Math.min(5, m.length), need: 5 }; }
      else if (id === 'day') { const m = days(), ks = ['coffee', 'food', 'view', 'drink']; let best = null; for (const d of [...m.keys()].sort()) { const got = ks.filter(k => m.get(d).some(b => b.s.kind === k)); if (!best || got.length > best.got.length) best = { d, got }; } r = best ? { counted: best.got.map(k => Object.assign(line(m.get(best.d).find(b => b.s.kind === k)), { date: best.d })), left: ks.filter(k => !best.got.includes(k)).map(k => ({ label: KIND_TODO[k] })), have: best.got.length, need: 4 } : { counted: [], left: ks.map(k => ({ label: KIND_TODO[k] })), have: 0, need: 4 }; }
      else if (id === 'guide') { // the app's guideMatch: a been spot of the same name (nameKey), in the place or within 150 m of the item
        const full = [], part = [];
        for (const p of Object.keys(GUIDE)) { const g = GUIDE[p]; if (!g || !Array.isArray(g.todo) || !byName.has(p)) continue; const todo = g.todo.filter(t => t && typeof t.pin === 'string' && H.nameKey(t.pin) && typeof t.lat === 'number' && typeof t.lon === 'number'); if (!todo.length) continue;
          const hit = todo.map(t => { const c = (byKey.get(H.nameKey(t.pin)) || []).find(b => b.s.hood === p || (hasLL(b.s) && H.metres(b.s, t) <= 150)); return c || null; }), n = hit.filter(Boolean).length;
          if (n === todo.length) full.push({ p, n, date: hit.every(b => b.d0) ? hit.map(b => b.d0).sort().pop() : '' }); else if (n) part.push({ p, todo, hit, n }); }
        full.sort((a, b) => byDate(a.date, b.date)); part.sort((a, b) => b.n / b.todo.length - a.n / a.todo.length || a.p.localeCompare(b.p));
        const pick = part[0]; r = { counted: full.map(f => ({ label: f.p, hood: f.p, date: f.date, target: f.n + ' of ' + f.n })), left: pick ? pick.todo.filter((t, i) => !pick.hit[i]).map(t => ({ label: str(t.pin), hood: pick.p, lon: t.lon, lat: t.lat, guide: pick.p })) : [], have: full.length, need: 1 };
      }
      else if (id === 'micro') { const f = n => info(n).fog; const hit = sameDay(b => nonVegas(b.s.hood) && f(b.s.hood) === 1, b => f(b.s.hood) === 5); r = hit ? { counted: hit.spots.map(b => Object.assign(line(b), { date: hit.date })), left: [], have: 1, need: 1, date: hit.date } : { counted: [], left: [{ label: 'a sunbelt place and a fog-belt place on the same day' }], have: 0, need: 1 }; }
      else if (id === 'ocean') { const inS = (b, list) => list.some(t => b.s.hood === t[0] && (t[1] === '*' || b.s.sub === t[1])); const isO = b => inS(b, SEC.ocean) || PLACES.oceanTowns.includes(b.s.hood), isB = b => inS(b, SEC.bay) || PLACES.bayTowns.includes(b.s.hood); const hit = sameDay(isO, isB); r = hit ? { counted: hit.spots.map(b => Object.assign(line(b), { date: hit.date })), left: [], have: 1, need: 1, date: hit.date } : { counted: [], left: [{ label: 'the ocean side and the bay side on the same day' }], have: 0, need: 1 }; }
      else if (id === 'karl') r = placeExplSet(HOODS.filter(h => h.region !== 'vegas' && info(h.name).fog === 5).map(h => h.name));
      else if (id === 'hwy1') r = placeExplSet(PLACES.hwy1);
      else if (id === 'bay') r = placeExplSet(HOODS.filter(h => h.region !== 'vegas').map(h => h.name));
      else if (id === 'lv') { const m = placeExplSet(HOODS.filter(h => h.region === 'vegas').map(h => h.name)); r = { counted: m.counted.slice(0, 1), left: m.have ? [] : [{ label: 'a spot anywhere on the Strip', region: 'vegas' }], have: m.have ? 1 : 0, need: 1 }; }
      else if (id === 'strip') r = placeExplSet(HOODS.filter(h => h.region === 'vegas').map(h => h.name));
      // tiers: need is the next tier to reach, tier how many are reached; a tiered stamp is earned at bronze
      let tier = 0;
      if (st.tiers) { tier = st.tiers.filter(t => r.have >= t).length; r.need = st.tiers[Math.min(tier, 2)]; }
      const earned = !r.needsShared && (st.tiers ? tier >= 1 : r.have >= r.need);
      // the date earned (of the tier reached): the day the k-th item counted, in date order, was logged
      let on = '';
      if (earned) { const k = st.tiers ? st.tiers[tier - 1] : r.need, ds = r.counted.map(c => c.date).sort(byDate); on = r.reach ? r.reach[k] || '' : r.date || (okDate(ds[k - 1]) ? ds[k - 1] : ''); } // the k-th undated: no date (never a later or an earlier one)
      const who = [...new Set(r.counted.map(c => c.by).filter(Boolean))];
      out.push(Object.assign({}, st, r, { tier, earned, on, who, pct: r.needsShared ? 0 : st.tiers && tier >= 3 ? 1 : Math.min(1, r.have / r.need) }));
    }
    return out;
  }

  // ---------- the result, kept per change of the log ----------
  const HOODS = () => window.GEO.hoods;
  const data = () => ({ GEO: window.GEO, INFO: window.INFO, GUIDE: window.GUIDE, SUBAREAS: window.SUBAREAS, LANDMARKS: window.LANDMARKS });
  // a fingerprint of everything the rules read: each spot's id and fields (every visit date), the hand flags, the kind of log, and the
  // day (a visit dated tomorrow counts from tomorrow on: js/lookback.js visitsOf)
  function sig() {
    const S = A.state, sp = S.spots, parts = [S.store, new Date().toDateString()];
    for (const id in sp) { const s = sp[id]; if (!s || typeof s !== 'object') continue; const v = s.visits; parts.push(id, s.status, s.hood, s.sub, s.kind, s.rating, s.at, Array.isArray(v) ? v.length + ':' + v.join(',') : '', s.by, Array.isArray(s.also) ? s.also.length + ':' + s.note : '', s.lat, s.lon, s.name); } // a folded entry's note: Two of us reads the other name there
    for (const k in S.done) parts.push(k, S.done[k] && S.done[k].at);
    return parts.join('\u0001');
  }
  const helpers = shared => ({ nameKey: A.nameKey, metres: A.metres, cleanName: A.cleanName, bySlug: A.BY_SLUG, shared, photoCount, visitsOf: window.Lookback && Lookback.visitsOf });
  let memo = { k: null, bay: null, vegas: null, ms: 0 }, photoMemo = { rev: -1, k: null, r: null };
  function photoCount(id) { if (!window.Photos || !Photos.first) return 0; const p = Photos.first(A.owners(id)); return p ? p.n : 0; }
  function compute(vegas) {
    const k = sig();
    if (memo.k !== k) memo = { k, bay: null, vegas: null, ms: 0 };
    const slot = vegas ? 'vegas' : 'bay';
    if (!memo[slot]) { const t0 = performance.now(); memo[slot] = score(data(), { hoods: A.state.done, spots: A.state.spots }, Object.assign(helpers(A.state.store === 'sync'), { vegas })); if (!vegas) memo.ms = performance.now() - t0; } // ms: the Bay set's time (debug)
    let res = memo[slot];
    // Shutterbug reads the photo cache, which fills as photos load: only that stamp is scored again when it changed
    if (!vegas && A.state.store === 'sync' && window.Photos) {
      const rev = Photos.rev; if (photoMemo.k !== k || photoMemo.rev !== rev) { const one = score(data(), { hoods: A.state.done, spots: A.state.spots }, Object.assign(helpers(true), { only: 'photos' }))[0]; photoMemo = { k, rev, res: res.map(r => r.id === 'photos' ? one : r), base: res }; }
      if (photoMemo.base === res) res = photoMemo.res;
    }
    return res;
  }
  const bay = () => compute(false), snap = () => bay().concat(compute(true)); // snap: before a change, both sets (a Las Vegas stamp gets its toast and its landing too)
  const byId = id => { const v = VEGAS.find(s => s.id === id); return (v ? compute(true) : bay()).find(r => r.id === id) || null; };
  // stamps earned since a snapshot (or a tier stepped up): the toast line, and each one lands on the grid the next time it is seen
  const landing = new Set();
  function toastLine(before) {
    if (!before) return '';
    const was = new Map(before.map(r => [r.id, r])), news = [];
    for (const r of snap()) { const b = was.get(r.id); if (!b) continue; if (r.earned && !b.earned) news.push({ r, t: 'Stamp earned: ' + r.name }); else if (r.earned && r.tiers && r.tier > b.tier) news.push({ r, t: TIER[r.tier] + ': ' + r.name }); }
    news.forEach(n => landing.add(n.r.id));
    if (!news.length) return '';
    return news.length === 1 ? news[0].t : news[0].t + ' and ' + (news.length - 1) + ' more';
  }

  // ---------- words ----------
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const word = n => n <= 10 ? WORDS[n] : String(n), cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const and = l => l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
  const dateY = (iso, always) => { if (!okDate(iso)) return ''; const d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString(undefined, always || iso.slice(0, 4) !== String(new Date().getFullYear()) ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }); }; // the year only for another year, unless asked
  const labelOf = x => x.week ? 'Weekend of ' + dateY(x.week) : x.label;
  const togo = r => r.needsShared ? 0 : r.need - r.have;
  // what is next, in a few words: "December and January to go", "Six more for silver", "Three more to go"
  function hint(r) {
    if (r.tiers) return cap(word(togo(r))) + ' more for ' + TIER[r.tier + 1].toLowerCase();
    if (r.left.length && r.left.length <= 2 && r.left.length === togo(r)) return cap(and(r.left.map(labelOf))) + ' to go';
    if (r.id === 'regular' && r.spotName) return cap(word(togo(r))) + ' more ' + (togo(r) === 1 ? 'visit' : 'visits') + ' to ' + r.spotName;
    return cap(word(togo(r))) + ' more to go';
  }
  // the next stamp for the first screen's lead line: the closest one not done, never an epic or one that needs a shared log
  function next(region) {
    const vegas = region === 'vegas', all = vegas ? compute(true) : bay();
    const open = all.filter(r => !r.needsShared && (vegas || r.d !== 'epic') && (!r.earned || (r.tiers && r.tier < 3)));
    if (!open.length) return '';
    const n = open.slice().sort((a, b) => b.pct - a.pct)[0];
    return 'Next stamp: <b>' + A.esc(n.name) + '</b>. ' + A.esc(hint(n)) + '.';
  }

  // for the pick card (js/pick.js): of the stamps counted by places explored, the one a first visit to this place brings closest:
  // { label, left } (left: places still needed, for a tiered stamp to its next tier), or null when this place moves none of them
  const BY_PLACE = ['city', 'karl', 'hwy1', 'bay', 'strip'];
  function nextFor(hood) {
    let best = null;
    for (const r of snap()) {
      if (!BY_PLACE.includes(r.id) || r.needsShared || (r.earned && !(r.tiers && r.tier < 3)) || !r.left.some(x => x.place && x.hood === hood)) continue;
      const n = togo(r); if (n > 0 && (!best || n < best.left)) best = { label: r.tiers ? r.name + ' ' + TIER[r.tier + 1].toLowerCase() : r.name, left: n };
    }
    return best;
  }

  // ---------- drawing a stamp ----------
  // emblems: 24x24 line drawings
  const EMB = {
    flag: 'M6 21V3.5M6 4h11l-2.5 4 2.5 4H6',
    bridge: 'M1.5 16h21M7 20.5V4M17 20.5V4M1.5 10.5c2.5 3 4 4.5 5.5 5M7 5.5c2.5 6.5 7.5 6.5 10 0M17 15.5c1.5-.5 3-2 5.5-5',
    baybridge: 'M2 14.5h20M12 3v14M2 14.5Q7 6.5 12 4Q17 6.5 22 14.5M7 14.5V11M17 14.5V11M9.5 14.5V7.5M14.5 14.5V7.5M1.5 19.5c2-1.4 3.5-1.4 5.5 0s3.5 1.4 5.5 0 3.5-1.4 5.5 0 3.5 1.4 4.5 0',
    compass: 'M12 2.8a9.2 9.2 0 1 0 0 18.4a9.2 9.2 0 1 0 0-18.4M15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4zM12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2',
    map: 'M3 6.5l6-2.2 6 2.2 6-2.2v13.2l-6 2.2-6-2.2-6 2.2zM9 4.3v13.2M15 6.5v13.2',
    island: 'M2 18.5c3-1.2 6-1.2 10 0s7 1.2 10 0M5 16.5c1-4 3.8-6 7-6s6 2 7 6M14 10.5V4.2M14 4.2l4 1.6-4 1.6M2 21.5c3-1 6-1 10 0s7 1 10 0',
    dice: 'M4.5 4.5h15v15h-15zM8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01',
    spade: 'M12 3c3 3.6 7.5 6.4 7.5 10a3.6 3.6 0 0 1-6.5 2.1L14 21h-4l1-5.9A3.6 3.6 0 0 1 4.5 13C4.5 9.4 9 6.6 12 3z',
    skyline: 'M2 20.5h20M4 20.5v-7h4v7M9.5 20.5L12 3l2.5 17.5M16 20.5V10h4v10.5M5.5 15.5h1M17.5 12.5h1M17.5 15.5h1',
    hills: 'M1.5 19.5l5-8 3 4.2 4.5-8.2 4 6.2 4.5-3.2M1.5 19.5h21M14 7.5V3.5l3 1.2-3 1.2',
    wave: 'M2 10c2.2-2.4 3.8-2.4 6 0s3.8 2.4 6 0 3.8-2.4 6 0M2 15c2.2-2.4 3.8-2.4 6 0s3.8 2.4 6 0 3.8-2.4 6 0M2 20c2.2-2.4 3.8-2.4 6 0s3.8 2.4 6 0 3.8-2.4 6 0M17 6.5V2.5M20 6.5V2.5M16 4h5',
    cablecar: 'M2 3.5l20 3M12 5v4M4.5 9h15v9h-15zM4.5 13h15M7 10.5v1.5M10.5 10.5v1.5M14 10.5v1.5M17.5 10.5v1.5M7.5 18v2.5M16.5 18v2.5',
    windmill: 'M10.2 21.5l.8-10h2l.8 10M8.5 21.5h7M12 9.5L6 3.5M12 9.5l6-6M12 9.5l-6 6M12 9.5l6 6M6 3.5l1.6-1.4M18 3.5l1.4 1.6',
    tower: 'M9.5 21V8.5h5V21M8.5 8.5h7M10 8.5l.6-3h2.8l.6 3M12 5.5V2.5M7 21h10M11 11.5v2M13 11.5v2',
    calendar: 'M3.5 5.5h17v15h-17zM3.5 10h17M8 3v4M16 3v4M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2',
    door: 'M6 21V3.5h12V21M3.5 21h17M15 12.5v1.2M8.5 6.5h7v3.5h-7z',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    sun: 'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7',
    two: 'M8 11a3.2 3.2 0 1 0 0-6.4a3.2 3.2 0 1 0 0 6.4M16 11a3.2 3.2 0 1 0 0-6.4a3.2 3.2 0 1 0 0 6.4M2.5 20.5c0-3.2 2.4-5.5 5.5-5.5s5.5 2.3 5.5 5.5M13 15.3c.9-.2 1.9-.3 3-.3 3.1 0 5.5 2.3 5.5 5.5',
    cup: 'M4 9.5h12v4.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10.5h1.8a2.6 2.6 0 0 1 0 5.2H16M8 2.5c-1 1.5 1 2.2 0 4.2M12 2.5c-1 1.5 1 2.2 0 4.2M3 21.5h14',
    eye: 'M6.8 19a3.8 3.8 0 1 0 0-7.6a3.8 3.8 0 1 0 0 7.6M17.2 19a3.8 3.8 0 1 0 0-7.6a3.8 3.8 0 1 0 0 7.6M10.6 14.5h2.8M4.5 12l2-7h2.5l1 6M19.5 12l-2-7H15l-1 6',
    tree: 'M12 21.5v-5M12 2.5L6 10.5h3l-4 6h14l-4-6h3z',
    moon: 'M6 3.5h12l-6 7.5zM12 11v7.5M8 21h8M14 6.5h.01M16.5 2.5l-2.5 4.2M19.5 14.5a3 3 0 1 1-2-5.2a2.3 2.3 0 0 0 2 5.2z',
    clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3.5 2.2',
    book: 'M3.5 5c3-1.2 6-1 8.5 1v14c-2.5-2-5.5-2.2-8.5-1zM20.5 5c-3-1.2-6-1-8.5 1v14c2.5-2 5.5-2.2 8.5-1z',
    sunfog: 'M8.5 10a3.6 3.6 0 1 1 6.8-1.6M12 1.8v1.6M5.2 4.6l1.1 1.1M18.8 4.6l-1.1 1.1M3.5 13.5h17M5.5 17h13M8 20.5h8',
    oceanbay: 'M1.5 9c2-2.2 3.5-2.2 5.5 0s3.5 2.2 5.5 0M1.5 13.5c2-2.2 3.5-2.2 5.5 0s3.5 2.2 5.5 0M12.5 18.5h10M15 18.5V8M20 18.5V8M15 9c1.2 3.5 3.8 3.5 5 0M1.5 18c2-2.2 3.5-2.2 5.5 0',
    fog: 'M7 13.5a4 4 0 0 1 .4-8 5.2 5.2 0 0 1 9.8 1.6 3.5 3.5 0 0 1 .3 6.4zM3.5 17h17M5.5 20.5h13',
    peak: 'M1.5 20.5l7.5-13 4 6.5 2.5-3.5 7 10zM9 7.5V2.5l4 1.6-4 1.6M6.5 12l2.5 1.5 2-1.2',
    road: 'M6 3.5h12c0 1.8.9 3 2.3 3.2C20.3 15 16.5 19 12 21.3 7.5 19 3.7 15 3.7 6.7 5.1 6.5 6 5.3 6 3.5z',
    camera: 'M3 7.5h4l1.8-2.5h6.4L17 7.5h4v12H3zM12 10a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2M18 10h.01',
    infinity: 'M7 8.5a3.5 3.5 0 1 0 0 7c2.2 0 3.3-1.6 5-3.5s2.8-3.5 5-3.5a3.5 3.5 0 1 1 0 7c-2.2 0-3.3-1.6-5-3.5S9.2 8.5 7 8.5',
  };
  const emb = (k, x, y, s, col, sw) => `<g transform="translate(${x} ${y}) scale(${(s / 24).toFixed(4)})" fill="none" stroke="${col}" stroke-width="${(sw * 24 / s).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"><path d="${EMB[k] || EMB.flag}"/>${k === 'road' ? `<text x="12" y="16.4" text-anchor="middle" fill="${col}" stroke="none" style="font:800 10.5px var(--display)">1</text>` : ''}</g>`;
  // one ink per group; shapes varied (round, scalloped, square, eight-sided) and a slight tilt each
  const INKS = { 'Crossings': '--ink-a', 'City classics': '--ink-b', 'Habits': '--ink-c', 'Taste': '--ink-d', 'Fog, coast & epics': '--ink-e', 'Las Vegas': '--ink-d' };
  const ROT = [-6, 4, -3, 7, -5, 3, 6, -7, 2, -4, 5, -2];
  const SHAPE = { first: 'rect', gg: 'circle', bb: 'scallop', six: 'oct', nine: 'rect', islands: 'circle', city: 'scallop', hills: 'circle', shore: 'rect', cable: 'circle', ggp: 'oct', postcard: 'scallop', weekends: 'rect', regular: 'circle', five: 'scallop', year: 'oct', photos: 'rect', two: 'circle', coffee: 'circle', views: 'rect', parks: 'scallop', night: 'oct', day: 'circle', guide: 'rect', micro: 'scallop', ocean: 'circle', karl: 'oct', peaks: 'circle', hwy1: 'rect', bay: 'scallop', lv: 'oct', strip: 'scallop' };
  const fitFs = (s, room, max) => Math.min(max, room / (s.length * .72));
  const arc = (r, top) => top ? `M ${60 - r} 60 A ${r} ${r} 0 0 1 ${60 + r} 60` : `M ${60 - r} 60 A ${r} ${r} 0 0 0 ${60 + r} 60`;
  const geo = {}; // the scallop and octagon outlines, made once each
  const scallop = (r, n, a) => geo['s' + r] || (geo['s' + r] = (() => { let d = ''; for (let i = 0; i <= n * 8; i++) { const t = i / (n * 8) * Math.PI * 2, rr = r + a * Math.cos(t * n); d += (i ? 'L' : 'M') + (60 + rr * Math.cos(t)).toFixed(2) + ' ' + (60 + rr * Math.sin(t)).toFixed(2); } return d + 'Z'; })());
  const octo = r => geo['o' + r] || (geo['o' + r] = (() => { let d = ''; for (let i = 0; i < 8; i++) { const t = (i + .5) / 8 * Math.PI * 2; d += (i ? 'L' : 'M') + (60 + r * Math.cos(t)).toFixed(2) + ' ' + (60 + r * Math.sin(t)).toFixed(2); } return d + 'Z'; })());
  // a stamp as SVG. Earned: inked in its group's colour and shape, tilted; the ink's grain is one shared texture (a CSS mask), never a
  // live filter. Not yet: a straight dashed ring with an orange arc for the progress and "6 OF 10". ctx keeps the text-path ids unique
  function stampSvg(r, i, ctx, o = {}) {
    const esc = A.esc, id = 'stp-' + ctx + '-' + r.id, name = r.name.toUpperCase();
    if (!r.earned) {
      const len = 2 * Math.PI * 55, p = Math.max(0, Math.min(1, r.pct)), fs = fitFs(name, 112, 9.6);
      return `<svg class="st slot" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><path id="${id}t" d="${arc(39.5, 1)}"/><path id="${id}b" d="${arc(46.5, 0)}"/></defs>
        <circle cx="60" cy="60" r="55" fill="none" stroke="var(--line)" stroke-width="2"/>${p > 0 ? `<circle cx="60" cy="60" r="55" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="${(len * p).toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}
        <circle cx="60" cy="60" r="48.5" fill="none" stroke="var(--line-2)" stroke-width="1.2" stroke-dasharray="2.5 3.5"/>
        <text style="font:700 ${fs.toFixed(1)}px var(--display);letter-spacing:.1em" fill="var(--ink-2)" opacity=".75"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">${esc(name)}</textPath></text>
        ${emb(r.e, 44, 42, 32, 'var(--line-2)', 1.7)}
        <text style="font:700 9px var(--sans);letter-spacing:.08em" fill="${p > 0 ? 'var(--ink-2)' : 'var(--muted)'}"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">${r.needsShared ? (A.state.store === 'db' ? 'APP LOG ONLY' : 'SHARED LOG') : r.have + ' OF ' + r.need}</textPath></text></svg>`;
    }
    const ink = `var(${INKS[r.g] || '--ink-a'})`, sh = SHAPE[r.id] || 'circle', rot = o.rot != null ? o.rot : ROT[i % ROT.length], bt = [r.tiers ? TIER[r.tier] : '', dateY(r.on, true)].filter(Boolean).join(' · ').toUpperCase();
    const stars = r.tiers ? `<g fill="${ink}" stroke="none">${[0, 1, 2].map(k => `<path transform="translate(${49 + k * 11} ${sh === 'rect' || sh === 'oct' ? 88.5 : 92}) scale(.36)" d="${EMB.star}" ${k < r.tier ? '' : `fill="none" stroke="${ink}" stroke-width="2.6"`}/>`).join('')}</g>` : '';
    let body;
    if (sh === 'rect' || sh === 'oct') {
      const outer = sh === 'rect' ? '<rect x="5" y="15" width="110" height="90" rx="9" stroke-width="3.2"/><rect x="10.5" y="20.5" width="99" height="79" rx="5" stroke-width="1.2"/>' : `<path d="${octo(57)}" stroke-width="3.2"/><path d="${octo(51)}" stroke-width="1.2"/>`;
      const room = sh === 'rect' ? 90 : 76;
      body = `${outer}<line x1="${sh === 'rect' ? 16 : 26}" x2="${sh === 'rect' ? 104 : 94}" y1="41" y2="41" stroke-width="1"/>
        <text x="60" y="36" text-anchor="middle" fill="${ink}" stroke="none" style="font:800 ${fitFs(name, room, 11).toFixed(1)}px var(--display);letter-spacing:.06em">${esc(name)}</text>
        ${emb(r.e, 45, 45, 30, ink, 2.1)}<text x="60" y="${r.tiers ? 84 : 92}" text-anchor="middle" fill="${ink}" stroke="none" style="font:700 ${fitFs(bt, room, 8.6).toFixed(1)}px var(--sans);letter-spacing:.08em">${esc(bt)}</text>${stars}`;
    } else {
      const outer = sh === 'scallop' ? `<path d="${scallop(55, 22, 2.2)}" stroke-width="3"/>` : '<circle cx="60" cy="60" r="55.5" stroke-width="3.2"/>';
      body = `<defs><path id="${id}t" d="${arc(39.5, 1)}"/><path id="${id}b" d="${arc(46.8, 0)}"/></defs>${outer}<circle cx="60" cy="60" r="49.5" stroke-width="1.2"/><circle cx="60" cy="60" r="32.5" stroke-width="1.3"/>
        <text fill="${ink}" stroke="none" style="font:800 ${fitFs(name, 116, 10.4).toFixed(1)}px var(--display);letter-spacing:.1em"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">${esc(name)}</textPath></text>
        ${r.tiers ? '' : `<text fill="${ink}" stroke="none" style="font:700 8.4px var(--sans);letter-spacing:.12em"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">${esc(bt)}</textPath></text>`}
        <circle cx="17" cy="60" r="1.8" fill="${ink}" stroke="none"/><circle cx="103" cy="60" r="1.8" fill="${ink}" stroke="none"/>${emb(r.e, 43, 43, 34, ink, 2.1)}${r.tiers ? `<g transform="translate(0 6)">${stars}</g>` : ''}`;
    }
    return `<svg class="st inked" viewBox="0 0 120 120" style="--r:${rot}deg;--mx:${(i * 37) % 160}px ${(i * 61) % 160}px" aria-hidden="true" focusable="false"><g fill="none" stroke="${ink}">${body}</g></svg>`;
  }
  // the stamp's state in words, for its button
  const said = r => r.name + ': ' + (r.needsShared ? (A.state.store === 'db' ? 'counts only in the app’s log shared by link' : 'needs a shared log') : r.earned ? (r.tiers ? TIER[r.tier] + (r.tier < 3 ? ', ' + r.have + ' of ' + r.need + ' for ' + TIER[r.tier + 1].toLowerCase() : '') : ('earned ' + dateY(r.on, true)).trim()) : 'not yet, ' + r.have + ' of ' + r.need);
  const onWord = r => r.on ? ' ' + A.esc(dateY(r.on, true)) : ''; // the date earned, when there is one

  // ---------- the grid (the bottom of a map's first screen) ----------
  let gridMemo = { res: null, region: null, html: '' };
  function grid(region) {
    const vegas = region === 'vegas', res = vegas ? compute(true) : bay();
    if (gridMemo.res !== res || gridMemo.region !== vegas) {
      const esc = A.esc, got = res.filter(r => r.earned).length; let i = 0;
      let html = `<h3>Stamps <span class="n">${got} of ${res.length}</span></h3>`;
      for (const g of vegas ? ['Las Vegas'] : GROUPS) { const rs = res.filter(r => r.g === g); html += `<p class="stg"><span>${esc(g)}</span><i aria-hidden="true"></i><span class="n">${rs.filter(r => r.earned).length} of ${rs.length}</span></p><div class="stgrid">${rs.map(r => `<button type="button" class="stp" data-stamp="${r.id}" aria-label="${esc(said(r))}" aria-haspopup="dialog">${stampSvg(r, i++, 'g')}</button>`).join('')}</div>`; }
      gridMemo = { res, region: vegas, html: `<div class="stamps">${html}</div>` };
    }
    if (landing.size) requestAnimationFrame(land);
    if (card) refreshCard(); // the log changed under an open card (a sync): its progress follows
    return gridMemo.html;
  }
  // a stamp earned since the grid was last seen lands with the thunk, once, when it scrolls into view
  let io = null;
  function land() {
    const els = [...A.panel.querySelectorAll('.stp')].filter(b => landing.has(b.dataset.stamp)); if (!els.length) return;
    if (io) io.disconnect();
    io = new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) return; io.unobserve(x.target); landing.delete(x.target.dataset.stamp); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const g = x.target.parentElement; g.classList.add('landing'); x.target.classList.add('thunk'); x.target.addEventListener('animationend', () => { x.target.classList.remove('thunk'); if (!g.querySelector('.thunk')) g.classList.remove('landing'); }, { once: true }); } }), { threshold: .6 }); // landing: the grid shows it whole (its paint containment would clip the 1.5x start)
    els.forEach(el => io.observe(el));
  }

  // ---------- what a stamp still needs, for the card and the page ----------
  function leftLine(r) {
    const esc = A.esc;
    if (r.needsShared) return A.state.store === 'db' ? '<b>Counts only in the app’s log shared by link.</b> This log is shared too, but it keeps no photos and no names of who logged a spot.' : '<b>Needs a shared log.</b> Photos and who logged each spot live in the shared log, so this one counts only there.'; // db: the single-file artifact's log (no photos, no names asked)
    if (r.earned && (!r.tiers || r.tier >= 3)) return `<b>Earned${onWord(r)}</b>${r.who.length ? ' with ' + esc(and(r.who)) : ''}.`;
    if (r.tiers && r.earned) return `<b>${TIER[r.tier]}${r.on ? ' since' + onWord(r) : ''}.</b> ${esc(cap(word(togo(r))))} more for ${TIER[r.tier + 1].toLowerCase()}.`;
    if (r.tiers) return `<b>Still to go:</b> ${esc(word(togo(r)))} more for bronze.`;
    if (r.left.length) { const l = r.left.slice(0, 4).map(labelOf), more = r.left.length - l.length; return '<b>Still to go:</b> ' + esc(and(more > 0 ? l.concat(more + ' more') : l)) + '.'; }
    if (r.id === 'regular' && r.spotName) return `<b>Still to go:</b> ${esc(word(togo(r)))} more ${togo(r) === 1 ? 'visit' : 'visits'} to ${esc(r.spotName)}.`;
    return `<b>Still to go:</b> ${esc(word(togo(r)))} more ${esc(r.more || 'to go')}.`;
  }
  const diffLine = r => r.d + (r.tiers ? ' · ' + (r.tier ? TIER[r.tier] : 'bronze at ' + r.tiers[0]) : '');
  const progress = r => `<div class="stprog"><p><b>${r.have}</b> of ${r.need}<span>${r.needsShared ? (A.state.store === 'db' ? 'App log only' : 'Shared log only') : togo(r) <= 0 ? 'Done' : togo(r) + ' to go'}</span></p><div class="bar"><i style="width:${(r.pct * 100).toFixed(1)}%"></i></div></div>`;
  // the places a stamp's map shows: those with something still to go (named on the map), and those with something done
  function targetsOf(r) {
    const H = HOODS(), idx = n => Object.hasOwn(A.IDX, n) ? A.IDX[n] : -1, left = new Set(), done = new Set(), boxes = [];
    for (const x of r.left) {
      let ids = [];
      if (x.region) ids = H.map((h, i) => h.region === x.region ? i : -1).filter(i => i >= 0);
      else if (x.county) ids = H.map((h, i) => h.region !== 'vegas' && countyOf(h) === x.county ? i : -1).filter(i => i >= 0);
      else if (x.hood && idx(x.hood) >= 0) ids = [idx(x.hood)];
      for (const i of ids) {
        left.add(i);
        const secs = x.subs ? (A.map.subs(i) || []).filter(s => x.subs.includes(s.name)) : [];
        if (secs.length) secs.forEach(s => boxes.push(s.bbox));
        else if (typeof x.lon === 'number') { const [px, py] = window.Geom.proj([x.lon, x.lat]); boxes.push([px - .004, py - .004, px + .004, py + .004]); }
        else boxes.push(A.map.hoodBBox(i));
      }
    }
    for (const c of r.counted) { const i = idx(c.hood); if (i >= 0 && !left.has(i)) done.add(i); }
    const bb = boxes.length ? [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))] : null;
    return { left, done, bb };
  }
  const mappable = r => !r.needsShared && r.left.some(x => x.region || x.county || (x.hood && Object.hasOwn(A.IDX, x.hood)));
  const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>';
  const XI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  // ---------- the card over the grid ----------
  let card = null; // { el, scrim, id, from: the stamp's button, off: listeners }
  function cardHtml(r) {
    const esc = A.esc, n = r.counted.length, mp = mappable(r);
    const noun = { year: 'months', weekends: 'weekends', guide: 'guides', six: 'regions', nine: 'counties', regular: 'visits', city: 'places', bay: 'places', karl: 'places', hwy1: 'places', strip: 'places', day: 'spots' }[r.id] || 'spots';
    const act = mp ? `<button type="button" class="btn primary" data-st-act="map">${PIN}Show on the map</button>` : r.earned && n ? `<button type="button" class="btn" data-st-act="spots">${n === 1 ? 'See the ' + noun.replace(/s$/, '') : 'See the ' + n + ' ' + noun}</button>` : '';
    return `<div class="stc-grab" aria-hidden="true"></div><button type="button" class="stc-x" data-st-act="close" aria-label="Close">${XI}</button>
      <div class="stc-top"><div class="stc-art">${stampSvg(r, 0, 'c', { rot: -6 })}</div><div><span class="stdf stdf-${r.d}">${esc(diffLine(r))}</span><h4 id="stc-h">${esc(r.name)}</h4><p>${esc(r.goal)}</p></div></div>
      ${progress(r)}<p class="stc-left">${leftLine(r)}</p>
      <div class="stc-acts${act ? '' : ' solo'}">${act}<button type="button" class="${act ? 'lnk' : 'btn'}" data-st-act="page">Details</button></div>`;
  }
  function openCard(id, from) {
    const r = byId(id); if (!r) return;
    closeCard(false);
    const scrim = document.createElement('div'), el = document.createElement('div');
    scrim.className = 'stc-scrim'; el.className = 'stc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'stc-h'); el.tabIndex = -1;
    const html = cardHtml(r); el.innerHTML = html;
    place(scrim, el);
    document.body.append(scrim, el);
    card = { el, scrim, id, from, html };
    scrim.addEventListener('click', () => closeCard(true));
    el.addEventListener('click', e => { const b = e.target.closest('[data-st-act]'); if (!b) return; const k = b.dataset.stAct; if (k === 'close') closeCard(true); else if (k === 'page') { closeCard(false); openPage(id); } else if (k === 'spots') { closeCard(false); openPage(id, { at: 'counted' }); } else if (k === 'map') { closeCard(false); showOnMap(id, from); } });
    swipe(el);
    requestAnimationFrame(() => { el.classList.add('on'); scrim.classList.add('on'); el.style.touchAction = el.scrollHeight > el.clientHeight + 1 ? 'pan-y' : 'none'; }); // a card that fits takes the swipe down itself
    el.focus({ preventScroll: true });
  }
  // the card again from the log as it is now; the focus stays on the same control
  function refreshCard() {
    const r = byId(card.id); if (!r) return; const html = cardHtml(r); if (html === card.html) return;
    const a = document.activeElement, k = a && card.el.contains(a) && a.dataset.stAct; card.html = html; card.el.innerHTML = html;
    const f = k && card.el.querySelector(`[data-st-act="${k}"]`); if (f) f.focus({ preventScroll: true }); else if (a && card.el.contains(a) || a === card.el) card.el.focus({ preventScroll: true });
  }
  // desktop: over the side panel; phone: across the bottom of the screen
  function place(scrim, el) {
    if (A.isPhone()) { scrim.style.cssText = ''; el.style.cssText = ''; return; }
    const b = document.getElementById('sheet').getBoundingClientRect();
    scrim.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;border-radius:var(--r-lg, 20px)`;
    el.style.cssText = `left:${b.left + 8}px;width:${b.width - 16}px;right:auto;bottom:${innerHeight - b.bottom + 8}px;max-height:${b.height - 16}px`;
  }
  function closeCard(refocus) {
    if (!card) return; const c = card; card = null;
    const gone = () => { c.el.remove(); c.scrim.remove(); };
    c.el.classList.remove('on'); c.scrim.classList.remove('on');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) gone(); else setTimeout(gone, 220);
    if (refocus && c.from && c.from.isConnected) c.from.focus({ preventScroll: true }); else if (refocus) { const b = A.panel.querySelector(`[data-stamp="${c.id}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  // a swipe down closes the card (from anywhere on it while it does not scroll)
  function swipe(el) {
    let d = null;
    el.addEventListener('pointerdown', e => { if (e.button > 0 || e.target.closest('button') || el.scrollTop > 0) return; d = { y: e.clientY, id: e.pointerId, dy: 0 }; });
    el.addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; d.dy = Math.max(0, e.clientY - d.y); if (d.dy > 4) { el.style.transition = 'none'; el.style.transform = `translateY(${d.dy}px)`; } });
    const end = e => { if (!d || e.pointerId !== d.id) return; const dy = d.dy; d = null; el.style.transition = ''; el.style.transform = ''; if (dy > 70) closeCard(true); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  // keys while the card is open: Escape closes it (before the app's own Escape, which would step up a level); Tab stays inside it
  function onKey(e) {
    if (!card) { if (e.key === 'Escape' && show && !document.querySelector('dialog[open]') && !(e.target.matches && e.target.matches('input, textarea, select'))) { e.stopImmediatePropagation(); endShow(true, true); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeCard(true); return; }
    if (e.key === 'Tab') { const f = [...card.el.querySelectorAll('button')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  }

  // ---------- the stamp's page (the app's view 'stamp') ----------
  let cur = null, back = null; // cur: the stamp on the page; back: the first screen's scroll and the stamp to focus when the page closes
  function openPage(id, o = {}) {
    if (!byId(id)) return;
    if (A.state.view !== 'stamp') back = { scroll: A.panel.scrollTop, id };
    cur = id; pageAt = o.at || null; pageNew = true; pageOpen = new Set();
    A.go(A.state.loc, { view: 'stamp', fly: false, replace: true, sheet: A.isPhone() ? o.sheet || 'full' : undefined });
    try { history.replaceState(Object.assign({}, history.state, { stamp: id }), ''); } catch (e) {} // Back from a spot opened here returns to this page (onGo)
  }
  let pageAt = null, pageNew = false, pageOpen = new Set(); // pageNew: opened, not re-rendered (to the top); pageOpen: the lists "+ N more" opened
  function closePage() { A.go(A.state.loc, { replace: true, fly: false }); } // onGo puts back the first screen's scroll and the focus (also for Escape and a swipe down)
  function restoreBack(b) { A.panel.scrollTop = b.scroll; const el = A.panel.querySelector(`[data-stamp="${b.id}"]`); if (el) el.focus({ preventScroll: true }); }
  const KC = k => A.KINDS[k] ? A.KINDS[k].c : 'var(--k-other)';
  function rows(items, n, kind) {
    const esc = A.esc, attr = A.attr, list = items.map(x => {
      if (kind === 'left') { const where = x.subs || x.guide ? x.hood : x.place ? regionLabel(x.hood) : x.county ? (x.county === 'San Francisco' ? 'The City' : x.county + ' County') : x.region ? regionPlaces(x.region) : ''; return `<div class="row"><span class="ic ring"></span><span class="nm">${esc(cap(labelOf(x)))}${where ? `<small>${esc(x.guide ? 'In the guide for ' + where : where)}</small>` : ''}</span><span class="rt"></span></div>`; } // what is left is a list to read (the map shows where)
      const meta = [x.target && x.target !== x.label ? x.target : x.sub && x.sub !== x.label ? x.sub : x.flag ? 'Flagged by hand' : '', dateY(x.date), x.by].filter(Boolean).join(' · ');
      const go = x.spot && Object.hasOwn(A.state.spots, x.spot) ? { spot: x.spot } : x.hood && Object.hasOwn(A.IDX, x.hood) ? { hood: x.hood } : null;
      const body = `<span class="ic" style="--c:${x.spot ? KC(x.kind) : 'var(--accent)'}"></span><span class="nm">${esc(labelOf(x))}${meta ? `<small>${esc(meta)}</small>` : ''}</span><span class="rt">${x.rating === 5 ? '<span class="st5" role="img" aria-label="5 stars">★★★★★</span>' : ''}</span>`;
      return go ? `<button type="button" class="row" data-go='${attr(go)}'>${body}</button>` : `<div class="row">${body}</div>`;
    });
    if (pageOpen.has(kind)) n = list.length;
    return `<ul class="rows">${list.map((h, i) => `<li${i >= n ? ' hidden' : ''}>${h}</li>`).join('')}${list.length > n ? `<li><button type="button" class="row stmore" data-st-more="${kind}" aria-expanded="false"><span class="ic"></span><span class="nm">+ ${list.length - n} more</span></button></li>` : ''}</ul>`;
  }
  const RL = r => A.REGIONS[r] ? A.REGIONS[r].label : '';
  const regionLabel = hood => Object.hasOwn(A.IDX, hood) ? RL(HOODS()[A.IDX[hood]].region) : '';
  const regionPlaces = reg => { const n = HOODS().filter(h => h.region === reg).length; return n + ' places'; };
  function renderPage() {
    const r = byId(cur), esc = A.esc; if (!r) return false;
    A.setHead({ eyebrow: `Stamps<span class="sep" aria-hidden="true"> › </span>${esc(r.g)}`, title: esc(r.name), onBack: closePage });
    const n = r.left.length, mp = mappable(r), y = A.panel.scrollTop; // a re-render (a sync) keeps the place it was scrolled to
    A.panel.innerHTML = `<div class="stpage">
      <div class="stpage-art">${stampSvg(r, 0, 'p', { rot: -6 })}</div>
      <p class="stpage-goal">${esc(r.goal)}</p>
      <p class="stpage-meta"><span class="stdf stdf-${r.d}">${esc(r.d)}</span> · ${esc(r.story)}</p>
      ${r.needsShared ? `<p class="stpage-note">${leftLine(r)}</p>` : r.earned ? `<p class="stpage-earned"><b>${r.tiers ? TIER[r.tier] + (r.on ? ' since' : '') : 'Earned'}${onWord(r)}</b>${r.who.length ? ' · with ' + esc(and(r.who)) : ''}</p>` : ''}
      ${progress(r)}
      ${mp ? `<button type="button" class="btn stpage-map" data-st-map>${PIN}${n === r.need && !r.tiers ? 'Show all ' + n + ' on the map' : 'Show the ' + n + ' left on the map'}</button>` : ''}
      ${n ? `<h3>Still to go <span class="n">${n}</span></h3>${rows(r.left, 6, 'left')}` : ''}
      ${r.counted.length ? `<h3 id="stp-counted">${r.earned ? 'The ones that count' : 'Done so far'} <span class="n">${r.counted.length}</span></h3>${rows(r.counted, 12, 'counted')}` : ''}
      ${!n && !r.counted.length && !r.needsShared ? `<p class="empty">${leftLine(r)}</p>` : ''}
    </div>`;
    if (pageAt) { const el = A.panel.querySelector('#stp-counted'); if (el) A.panel.scrollTop = el.offsetTop - 8; pageAt = null; } else A.panel.scrollTop = pageNew ? 0 : y;
    pageNew = false;
    return true;
  }
  // app.js render(): the stamp's page, or nothing (every other view and screen)
  function view(v) { if (v === 'stamp' && cur && byId(cur)) { renderPage(); return true; } return false; }

  // ---------- Show on the map ----------
  // While it shows: the map's quiz slot carries this stamp's marks (the places still to go named, the ones done a small check), the
  // place dimming leaves the places to go bright, the camera fits them below a small bar, and the bar's X puts back the camera, the
  // dimming and the sheet. Leaving the page (any navigation) ends it the same way.
  let show = null;
  function camNow() { const m = A.map; if (m.is3d && m.stats) { const v = m.stats(true).view; return { x: v.cx - v.w / 2, y: v.cz - v.w * m.H / m.W / 2, w: v.w, th: v.th, off: v.off }; } return { x: m.cam.x, y: m.cam.y, w: m.cam.w }; }
  function showOnMap(id, from) {
    const r = byId(id); if (!r || !mappable(r)) return;
    const was = show; if (was) { if (was.id === id) return; endShow(false); } // pressed again: nothing; another stamp: this one ends, and its X puts back the map as it was before the first
    const map = A.map, sheetWas = was ? was.sheetWas : A.isPhone() ? A.sheet.detent : null, cam = was ? was.cam : camNow(), moved = was ? was.moved : map.userMoved;
    if (A.state.view !== 'stamp' || cur !== id) openPage(id, { sheet: 'peek' }); else if (A.isPhone()) A.sheet.set('peek', { quiet: true });
    const T = targetsOf(r); if (!T.bb) return;
    const t0 = performance.now(), marks = [];
    if (T.left.size <= 12) T.left.forEach(i => marks.push({ i, ok: false, go: true, name: true, t0 })); // go: the map's neutral mark (the accent and a ring), not the quiz's red cross
    if (T.done.size <= 30) T.done.forEach(i => marks.push({ i, ok: true, dot: true }));
    const bar = document.createElement('div'); bar.className = 'stmap'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', r.name + ' on the map');
    const unit = r.unit || 'places', nl = r.left.length;
    bar.innerHTML = `<div class="t"><b>${A.esc(r.name)}</b><small>${nl} ${A.esc(nl === 1 ? unit.replace(/(ies|s)$/, m => m === 'ies' ? 'y' : '') : unit)} left · ${r.counted.length} done</small></div><button type="button" aria-label="Close the stamp’s map">${XI}</button>`;
    document.getElementById('app').appendChild(bar);
    document.documentElement.classList.add('stamp-showing');
    bar.querySelector('button').addEventListener('click', () => endShow(true, true));
    placeBar(bar);
    show = { id, cam, moved, sheetWas, left: T.left, done: T.done, bar, from, marks, slot: { pick: i => !!show && (show.left.has(i) || show.done.has(i)), marks: () => show ? show.marks : [], top: () => show ? show.bar.getBoundingClientRect().bottom : 0 } };
    map.setState({ quiz: show.slot }); map.invalidate();
    fit(T.bb);
    map.userMoved = true; // the fitted view stays while the sheet moves (app.js flies back to the place only for a map nobody moved)
    bar.querySelector('button').focus({ preventScroll: true });
  }
  function placeBar(bar) {
    const top = document.querySelector('.top'), stack = document.querySelector('#ctl .stack'), t = top.getBoundingClientRect(), s = stack.getBoundingClientRect();
    const left = A.isPhone() ? 12 : t.left, right = A.isPhone() ? s.left - 8 : Math.min(s.left - 8, t.left + Math.max(t.width, 340));
    bar.style.cssText = `top:${Math.max(8, A.isPhone() ? s.top : t.top)}px;left:${left}px;width:${Math.max(200, right - left)}px`;
  }
  // the quiz's fit (app.js quizFit): fit the box, then again with the shortfall under the bar added above it
  function fit(bb) {
    const map = A.map, need = show.bar.getBoundingClientRect().bottom + 12, b = bb.slice(); let v;
    for (let n = 0; n < 3; n++) { v = map.fitView(b[0], b[1], b[2], b[3], 1.3, A.U * 0.03); const k = map.W / v.w, sy = map.is3d ? Math.min(map.toScreen(bb[0], bb[1], v, bb)[1], map.toScreen(bb[2], bb[1], v, bb)[1]) : (bb[1] - v.y) * k; if (sy >= need - 1) break; b[1] -= (need - sy) / k; }
    map.flyToView(v);
  }
  function alpha(i) { if (!show) return null; return show.left.has(i) ? 1 : show.done.has(i) ? .55 : .22; }
  // restore: the camera (flown back, or left for the navigation that ends it to fly), the dimming, the marks, the sheet
  function endShow(restore, focus) {
    const s = show; if (!s) return; show = null;
    s.bar.remove(); document.documentElement.classList.remove('stamp-showing');
    const map = A.map; if (!A.state.quiz) map.setState({ quiz: false }); map.invalidate();
    if (restore) { map.flyToView(s.cam); map.userMoved = s.moved; if (s.sheetWas && A.isPhone()) A.sheet.set(s.sheetWas, { quiet: true }); }
    if (focus) { const b = A.panel.querySelector('[data-st-map]'); if (b) b.focus({ preventScroll: true }); }
  }
  // app.js go(), first thing: any navigation closes the card and ends the map's view; a Back that lands on the entry of a stamp's
  // page (history.state.stamp, set by openPage) opens that page again
  function onGo(l, opts) {
    if (card) closeCard(false);
    if (show) endShow(true);
    // the page closed onto the screen it was opened from (back arrow, Escape, swipe down): that screen's scroll and the stamp's focus, once go() is done
    if (A.state.view === 'stamp' && !opts.view && back && !l.hood && !l.spot && (l.region || 'all') === A.state.loc.region) { const b = back; back = null; cur = null; Promise.resolve().then(() => restoreBack(b)); }
    if (opts.push === false && !opts.view) { const h = history.state; if (h && typeof h.stamp === 'string' && byId(h.stamp)) { cur = h.stamp; pageNew = true; opts.view = 'stamp'; if (A.isPhone()) opts.sheet = 'full'; } }
  }
  // app.js onTap, while a stamp shows on the map: true (the tap does nothing) unless it is on one of the stamp's places, which then opens
  function tap(hit) { return !!show && !(hit && hit.type === 'hood' && (show.left.has(hit.i) || show.done.has(hit.i))); }

  // ---------- wiring ----------
  function init(o) {
    A = o;
    A.panel.addEventListener('click', e => {
      const s = e.target.closest('[data-stamp]'); if (s && A.panel.contains(s)) { openCard(s.dataset.stamp, s); return; }
      if (e.target.closest('[data-st-map]')) { showOnMap(cur, e.target.closest('[data-st-map]')); return; }
      const m = e.target.closest('[data-st-more]'); if (m) { pageOpen.add(m.dataset.stMore); const ul = m.closest('ul'), shown = [...ul.querySelectorAll('li[hidden]')]; shown.forEach(li => { li.hidden = false; }); m.closest('li').remove(); const f = shown[0] && shown[0].querySelector('button, .row'); if (f) { if (!f.matches('button')) f.tabIndex = -1; f.focus({ preventScroll: true }); } } // + N more: the rest, and the focus on the first of them
    });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', () => { if (card) place(card.scrim, card.el); if (show) placeBar(show.bar); });
  }
  // for tests and the console: the engine on its own, the timings, and the hand-picked sets
  const debug = { score, SEC, PLACES, COUNTIES, COUNTY, countyOf, get ms() { return memo.ms; }, get showing() { return show ? { id: show.id, left: [...show.left], done: [...show.done], marks: show.marks.length } : null; }, get cam() { return camNow(); }, landing, rerender: () => A.render(), get card() { return card ? { id: card.id, text: card.el.textContent } : null; } };
  return { init, snap, toastLine, next, nextFor, grid, view, onGo, tap, alpha, open: openCard, page: openPage, showOnMap, endShow: () => endShow(true), SET, VEGAS, debug };
})();
