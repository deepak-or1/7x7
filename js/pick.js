// "Suggest a place": one pick for now, as a card in the panel. The pick is one thing to do from the guide (data/guide.js), with a cover,
// the guide's own line, up to three "why this, why now" lines (each built from a real signal: the log, the clock, the sun, the distance
// from you when it is known, the weather there when the weather service answers), and Go / Not this / Bookmark. The map frames the
// place and marks the thing to do with the log form's pending dot. Mood words under the card ("More like") narrow the picks; on touch
// the card swipes (left: the next pick, right: the one before), and the arrow keys do the same.
// Nothing runs at load: the guide is read, and the weather asked for, only once the card is opened.
// init({ state, panel, go, render, setHead, toast, esc, KINDS, GUIDE_K, IDX, HOODS, INFO, GUIDE, REGIONS, AWAY, Geom, map, sheet,
//   isPhone, inPlay, isDone, isBm, guideMatch, nameKey, okLL, metres, niceDate, commitSpot, toggleBm, removeSpot, spotSnap,
//   needsName, beforeWrite, locateXY, locate, spotPhoto, spotQuery, spotApple, mapsLink, APPLE, nextStamp, today, ICON }) from app.js.
// nextStamp(hood): { label, left } when exploring that place moves the next stamp (left: places to go), else null.
window.Pick = (() => {
  // ---------- the mood words: what you feel like, each a test on a thing to do (c) with what is known now (X) ----------
  // c: { kind, k (the guide's label), t, d, hood, region, icon (on the ICONIC list), quiet (its place is tagged quiet), lon, lat, i }
  // X: { wxOf(c): the weather at its place or null, dist(c): metres from you or Infinity, ref(c): metres from you, else from downtown SF,
  //      here: your region or 'sf', isDone(i), away: an away map is in play }. need: 'wx' hides the word without weather; 'here' asks for
  //      your location when it is turned on. Words that match nothing on the map in play are not shown.
  const TXT = c => c.t + ' ' + c.d;
  const MOODS = [
    { id: 'hungry', word: 'Hungry', test: c => c.kind === 'food' || c.k === 'eat' },
    { id: 'drink', word: 'A drink', test: c => c.kind !== 'coffee' && (c.kind === 'drink' || c.k === 'drink' || /\b(bars?|beers?|wine|wineries|tastings?|cocktails?|saloon|pub|brewery|taproom|tavern|pints?)\b/i.test(TXT(c))) },
    { id: 'coffee', word: 'Coffee', test: c => c.kind === 'coffee' || /coffee|caf[eé]s?\b|espresso|bakery|bakeries|pastr/i.test(TXT(c)) },
    { id: 'outside', word: 'Outside', test: c => c.kind === 'park' || c.k === 'walk' || /\bbeach/i.test(c.t) },
    { id: 'view', word: 'A view', test: c => c.kind === 'view' || /\bviews?\b|overlook|lookout|vista|panoram/i.test(c.d) },
    { id: 'iconic', word: 'Iconic', test: c => c.icon },
    { id: 'gem', word: 'Hidden gem', test: c => !c.icon && c.quiet },
    { id: 'sunny', word: 'Sunny now', need: 'wx', test: (c, X) => { const w = X.wxOf(c); return !!w && w.day && w.code <= 1; } },
    { id: 'near', word: 'Close by', need: 'here', test: (c, X) => X.dist(c) <= 3000 },
    { id: 'trip', word: 'Day trip', test: (c, X) => !X.away && c.region !== 'sf' && (X.ref(c) >= 20000 || c.region !== X.here) },
    { id: 'new', word: 'Somewhere new', test: (c, X) => !X.isDone(c.i) },
  ];
  // ---------- iconic: what a visitor guidebook would lead with (guide keys: place|title, as written in data/guide.js) ----------
  const ICONIC = [
    // San Francisco
    'Chinatown|The Dragon Gate', 'Chinatown|Fortune cookies on Ross Alley', 'Downtown/Civic Center|Inside City Hall', 'Downtown/Civic Center|Union Square and the cable cars',
    'Financial District|The Ferry Building', 'Financial District|The Transamerica Pyramid', 'Financial District|SFMOMA', 'Financial District|Salesforce Park',
    'Golden Gate Park|The de Young and the Academy', 'Golden Gate Park|The Japanese Tea Garden', 'Golden Gate Park|A boat on Stow Lake', 'Golden Gate Park|The Conservatory of Flowers', 'Golden Gate Park|The bison paddock',
    'Haight Ashbury|Haight Street', 'Haight Ashbury|Amoeba Music', 'Castro/Upper Market|The Castro Theatre', 'Inner Sunset|The tiled steps to Grandview Park',
    'Marina|The Palace of Fine Arts', 'Marina|The Wave Organ', 'Mission|A Mission burrito', 'Mission|The mural alleys', 'Mission|An afternoon in Dolores Park', 'Mission|Mission Dolores',
    'Nob Hill|Grace Cathedral and its labyrinth', 'Nob Hill|Oysters at Swan Oyster Depot', 'North Beach|Coit Tower', 'North Beach|Down the Filbert Steps', 'North Beach|City Lights Bookstore',
    'North Beach|Espresso at Caffe Trieste', 'North Beach|The sea lions at Pier 39', 'Pacific Heights|Down the Lyon Street Steps', 'Presidio|Along Crissy Field', 'Presidio|Fort Point', 'Presidio|Baker Beach',
    'Presidio|Presidio Tunnel Tops', 'Russian Hill|Lombard’s crooked block', 'Russian Hill|The Powell and Hyde cable car', 'Seacliff|The Legion of Honor', 'Seacliff|The Lands End Coastal Trail',
    'Seacliff|The Sutro Baths ruins', 'Outer Sunset|A walk on Ocean Beach', 'Twin Peaks|The view from Christmas Tree Point', 'Western Addition|The Painted Ladies from Alamo Square',
    'South of Market|A game at Oracle Park', 'Alcatraz|The cellhouse audio tour', 'Bernal Heights|The loop around Bernal Hill',
    // the rest of the Bay Area
    'Sausalito|Bridgeway along the water', 'Sausalito|The ferry to San Francisco', 'Marin Headlands|Battery Spencer', 'Marin Headlands|Hawk Hill', 'Marin Headlands|Point Bonita Lighthouse',
    'Mount Tam & Muir Woods|The redwoods of Muir Woods', 'Mount Tam & Muir Woods|The top of East Peak', 'Muir Beach|A pint at the Pelican Inn', 'Stinson Beach|A day on the beach', 'Tiburon|The ferry to Angel Island',
    'Angel Island|Up Mount Livermore', 'Oakland|The loop around Lake Merritt', 'Oakland|A show at the Paramount', 'Berkeley|Up the Campanile', 'Berkeley|Pizza at the Cheese Board', 'Berkeley|Indian Rock at sunset',
    'Alameda|The USS Hornet', 'Stanford|Memorial Church and the Main Quad', 'Stanford|The Dish loop', 'Palo Alto|The HP Garage', 'Mountain View|The Computer History Museum', 'San Jose|The Winchester Mystery House',
    'Half Moon Bay|The Coastside Trail', 'Pacifica|The loop at Mori Point', 'Fremont|Up Mission Peak', 'Napa|Oxbow Public Market', 'Napa|The Napa Valley Wine Train', 'Sonoma|Sonoma Plaza', 'Calistoga|A mud bath',
    'Point Reyes Station|Bovine Bakery', 'Martinez|John Muir’s house', 'Santa Rosa|The Charles M. Schulz Museum', 'Bodega Bay|Bodega Head',
    // the Las Vegas Strip
    'North Strip|The STRAT observation deck', 'North Strip|A late drink at the Peppermill', 'Wynn & Venetian|Sphere lit up at night', 'Wynn & Venetian|The Grand Canal Shoppes', 'Center Strip|The Fountains of Bellagio',
    'Center Strip|The Bellagio Conservatory', 'Center Strip|A ride on the High Roller', 'Center Strip|The Eiffel Tower deck at Paris', 'South Strip|The Welcome to Las Vegas sign',
  ];
  const SEEN_KEY = 'sbs-pick-seen', SEEN_N = 20, TRAIL_N = 10; // this device: the last 20 picks shown are not shown again soon; the last 10 can be swiped back to
  const WX_MS = 30 * 60000, WX_FAIL_MS = 2 * 60000, WX_WAIT = 2500; // the weather: kept 30 minutes per place, a failure 2, and given up on after 2.5 s
  const SF = { lon: -122.4075, lat: 37.788 }; // downtown San Francisco (Union Square): where a day trip is measured from when your position is not known
  const GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19L19 5M9 5h10v10"/></svg>';
  const NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/></svg>';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let A = null, items = null, byKey = null, cur = null, ahead = null, trail = [], at = -1, moods = new Set(), made = null, busy = false, shown = false, nowFn = null, live = null, asking = '';
  const now = () => nowFn ? nowFn() : new Date();
  const RAD = Math.PI / 180;

  // ---------- the things to do, read from the guide on the first open ----------
  function prep() {
    if (items) return; items = []; byKey = new Map(); const icon = new Set(ICONIC);
    for (const hood in A.GUIDE) {
      const g = A.GUIDE[hood], i = A.IDX[hood]; if (i == null || !g || !Array.isArray(g.todo)) continue;
      const info = A.INFO[hood], quiet = !!(info && Array.isArray(info.tags) && info.tags.includes('quiet')), region = A.HOODS[i].region;
      g.todo.forEach(it => {
        if (!it || typeof it !== 'object' || typeof it.t !== 'string' || typeof it.pin !== 'string' || !A.okLL(it.lat, it.lon)) return;
        const key = hood + '|' + it.t; if (byKey.has(key)) return;
        const c = { key, hood, i, region, it, kind: A.KINDS[it.kind] ? it.kind : 'other', k: it.k, t: it.t, d: typeof it.d === 'string' ? it.d : '', lon: it.lon, lat: it.lat, icon: icon.has(key), quiet, nk: A.nameKey(it.pin) };
        items.push(c); byKey.set(key, c);
      });
    }
  }
  // the spots in the log by name (as the guide matches them: the same name, in the place or within 150 m), made once per roll
  function spotIndex() { const ix = new Map(); for (const id in A.state.spots) { const sp = A.state.spots[id]; if (!sp || typeof sp.name !== 'string') continue; const k = A.nameKey(sp.name); if (!ix.has(k)) ix.set(k, []); ix.get(k).push(id); } return ix; }
  function matchOf(ix, c) { const ids = ix.get(c.nk); if (!ids) return null; let best = null, bs = Infinity; for (const id of ids) { const sp = A.state.spots[id], m = A.okLL(sp.lat, sp.lon) ? A.metres(sp, c) : Infinity, here = sp.hood === c.hood; if (!here && !(m <= 150)) continue; const sc = (here ? 0 : 1e7) + (isFinite(m) ? m : 1e6); if (sc < bs) { bs = sc; best = id; } } return best; }
  const bmNear = c => { let best = null, bm = 300; for (const id in A.state.spots) { const sp = A.state.spots[id]; if (!A.isBm(sp) || !A.okLL(sp.lat, sp.lon)) continue; const m = A.metres(sp, c); if (m < bm) { bm = m; best = id; } } return best; };

  // ---------- what is known now ----------
  const here = () => { const h = A.state.here; return Array.isArray(h) && A.okLL(h[1], h[0]) ? { lon: h[0], lat: h[1] } : null; }; // the last position the locate button (or the log form) found, this session
  const dist = c => { const h = here(); return h ? A.metres(h, c) : Infinity; };
  const hereRegion = () => { const h = here(); if (!h) return 'sf'; const [x, y] = A.Geom.proj([h.lon, h.lat]), w = A.locateXY(x, y); return w.hood && A.IDX[w.hood] != null ? A.HOODS[A.IDX[w.hood]].region : 'sf'; };
  const awayMap = () => A.AWAY.includes(A.state.loc.region);
  function ctx() { const hr = hereRegion(); return { wxOf: c => wxNow(c.hood), dist, ref: c => { const h = here(); return A.metres(h || SF, c); }, here: hr, isDone: A.isDone, away: awayMap() }; }

  // the sun: sunset at a place on a day, from the date and its latitude/longitude (the standard sunrise equation; no service). A Date, or null (no sunset)
  function sunset(day, lat, lon) {
    const y = day.getFullYear(), m = day.getMonth(), d = day.getDate(), N = Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 864e5), lh = lon / 15, t = N + (18 - lh) / 24, M = .9856 * t - 3.289;
    let L = (M + 1.916 * Math.sin(M * RAD) + .02 * Math.sin(2 * M * RAD) + 282.634) % 360; if (L < 0) L += 360;
    let RA = ((Math.atan(.91764 * Math.tan(L * RAD)) / RAD) % 360 + 360) % 360; RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
    const sd = .39782 * Math.sin(L * RAD), cd = Math.cos(Math.asin(sd)), ch = (Math.cos(90.833 * RAD) - sd * Math.sin(lat * RAD)) / (cd * Math.cos(lat * RAD)); if (ch < -1 || ch > 1) return null;
    const UT = (((Math.acos(ch) / RAD / 15 + RA - .06571 * t - 6.622) - lh) % 24 + 24) % 24, noon = new Date(y, m, d, 12).getTime(); let ts = Date.UTC(y, m, d) + UT * 36e5;
    while (ts < noon) ts += 864e5; while (ts > noon + 864e5) ts -= 864e5; return new Date(ts); // sunset is always in the afternoon or evening of that day
  }
  const hm = d => { const h = d.getHours() % 12 || 12; return h + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const clock = d => hm(d) + (d.getHours() < 12 ? ' am' : ' pm');
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const outdoor = c => c.kind === 'park' || c.kind === 'view' || c.k === 'walk';
  const isCoffee = c => MOODS[2].test(c), isDrink = c => MOODS[1].test(c), isFood = c => MOODS[0].test(c);
  // how the clock suits a thing to do: { s: score, line: [glyph, text, small] when it is a real fit worth saying }
  function timeFit(c, t) {
    const h = t.getHours() + t.getMinutes() / 60, day = DAYS[t.getDay()], wk = t.getDay() === 0 || t.getDay() === 6, ss = sunset(t, c.lat, c.lon), dark = !ss || t >= ss || h < 7;
    if (isCoffee(c) && h >= 6 && h < 11) return { s: .8, line: ['☕', `${day} morning`, '· a coffee hour'] };
    if (isDrink(c)) { if (h >= 17 || h < 1) return { s: .8, line: ['🍸', h < 1 ? `${DAYS[(t.getDay() + 6) % 7]} night` : `${day} evening`, '· ' + clock(t)] }; if (h < 12) return { s: -.8 }; } // (after midnight it is still the night before)
    if (isFood(c)) { if (wk && h >= 9 && h < 12) return { s: .8, line: ['🍳', 'Weekend brunch hours', `· ${day} ${clock(t)}`] }; if (h >= 11.5 && h < 14) return { s: .8, line: ['🕛', 'Lunch time', `· ${clock(t)} on ${day}`] }; if (h >= 17.5 && h < 21) return { s: .8, line: ['🍽️', 'Dinner time', `· ${clock(t)} on ${day}`] }; }
    if (outdoor(c)) return { s: dark ? -1 : ss - t < 2 * 36e5 && c.kind === 'view' ? .6 : .4 };
    if (c.kind === 'other' || c.kind === 'shop') return { s: h >= 10 && h < 18 ? .2 : -.3 };
    return { s: 0 };
  }

  // ---------- the weather at a place (Open-Meteo: free, no key; only the place's coordinates are sent) ----------
  const WX = new Map(); // place -> { at, v: { code, temp, day } | null (failed), p: the request while in flight }
  let wxSeen = false; // the service answered at least once this session: the Sunny now word may show
  const wxNow = hood => { const e = WX.get(hood); return e && e.v && Date.now() - e.at < WX_MS ? e.v : null; };
  const wxFresh = hood => { const e = WX.get(hood); return !!e && (e.p || Date.now() - e.at < (e.v ? WX_MS : WX_FAIL_MS)); };
  const wxRead = j => j && typeof j === 'object' && j.current && typeof j.current === 'object' && isFinite(+j.current.weather_code) ? { code: +j.current.weather_code, temp: isFinite(+j.current.temperature_2m) ? Math.round(+j.current.temperature_2m) : null, day: j.current.is_day !== 0 } : null;
  function wxAsk(pts) { // pts: [[hood, lat, lon]] not cached: one GET for all of them; resolves when it answers, fails or times out
    pts = pts.filter(p => !wxFresh(p[0])); if (!pts.length || typeof fetch !== 'function') return Promise.resolve();
    const ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(() => { if (ctl) ctl.abort(); }, WX_WAIT);
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + pts.map(p => (+p[1]).toFixed(3)).join(',') + '&longitude=' + pts.map(p => (+p[2]).toFixed(3)).join(',') + '&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit&timezone=auto';
    const p = Promise.race([window.fetch(url, { signal: ctl ? ctl.signal : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => r.ok ? r.json() : null), new Promise(res => setTimeout(() => res(null), WX_WAIT + 50))])
      .catch(() => null).then(j => { clearTimeout(tm); const list = Array.isArray(j) ? j : j ? [j] : []; const t = Date.now(); pts.forEach((pt, n) => { const v = wxRead(list[n]); if (v) wxSeen = true; WX.set(pt[0], { at: t, v }); }); });
    pts.forEach(pt => WX.set(pt[0], { at: Date.now(), v: null, p })); return p;
  }
  const WXW = c => c === 0 ? 'Clear' : c === 1 ? 'Mostly clear' : c === 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c === 45 || c === 48 ? 'Foggy' : c >= 51 && c <= 57 ? 'Drizzle' : (c >= 61 && c <= 67) || (c >= 80 && c <= 82) ? 'Rain' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'Snow' : c >= 95 ? 'Thunderstorms' : '';
  const WXG = (c, day) => c <= 1 ? (day ? '☀️' : '🌙') : c === 2 ? '⛅' : c === 3 ? '☁️' : c === 45 || c === 48 ? '🌫️' : c >= 95 ? '⛈️' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? '❄️' : '🌧️';

  // ---------- the pick ----------
  const seenList = () => { try { const a = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(a) ? a.filter(s => typeof s === 'string').slice(-SEEN_N) : []; } catch (e) { return []; } };
  const remember = key => { try { const a = seenList().filter(s => s !== key); a.push(key); localStorage.setItem(SEEN_KEY, JSON.stringify(a.slice(-SEEN_N))); } catch (e) {} };
  // every thing to do on the map in play that fits the moods and is not done yet (done: its spot in the log is been to)
  function pool(X) {
    const ix = spotIndex(), on = MOODS.filter(m => moods.has(m.id)), out = [];
    for (const c of items) {
      if (!A.inPlay(c.i)) continue; const m = matchOf(ix, c), sp = m && A.state.spots[m]; if (sp && (sp.status || 'been') === 'been') continue;
      if (on.some(md => !md.test(c, X))) continue; out.push({ c, sp: sp || null });
    }
    return out;
  }
  // the best of the pool for now: new places first, then iconic, your bookmarks, the clock, the stamp, the distance and the sky, with a
  // little chance on top so the same one does not lead every time. skip: keys not to pick (the one on screen, the last 20 shown)
  function choose(skip) {
    const X = ctx(), t = now(), all = pool(X), seen = new Set(seenList()); if (!all.length) return null;
    let cand = all.filter(o => !skip.has(o.c.key) && !seen.has(o.c.key)); if (!cand.length) cand = all.filter(o => !skip.has(o.c.key)); if (!cand.length) return null;
    let best = null, bs = -Infinity;
    for (const o of cand) {
      const c = o.c, w = wxNow(c.hood), d = X.dist(c); let s = Math.random() * 1.3;
      if (!A.isDone(c.i)) s += 1.2; if (c.icon) s += .5; if (o.sp && A.isBm(o.sp)) s += 1; s += timeFit(c, t).s;
      if (isFinite(d)) s += .6 * Math.max(0, 1 - d / 15000);
      if (w && outdoor(c)) s += w.code <= 1 ? .4 : w.code >= 51 ? -.6 : 0;
      if (s > bs) { bs = s; best = c; }
    }
    return best;
  }
  // the lines under the guide's own: [glyph, text, small], at most three, each from one signal (sky, bookmark, mood, log, iconic, time, distance)
  function reasons(c) {
    const t = now(), out = [], w = wxNow(c.hood), ss = sunset(t, c.lat, c.lon), light = ss && t < ss && t.getHours() >= 7, m = A.guideMatch(c.hood, c.it), sp = m && A.state.spots[m];
    const sun = ss && light && (outdoor(c) || ss - t < 90 * 60000) ? `sunset ${hm(ss)}` : '';
    if (w && WXW(w.code)) out.push([WXG(w.code, w.day), `${WXW(w.code)} there now${w.temp != null ? ' · ' + w.temp + '°' : ''}`, sun ? '· ' + sun : '', 'wx']);
    else if (sun) out.push(['🌇', 'Sunset at ' + hm(ss), ss - t < 90 * 60000 ? `· in ${Math.max(1, Math.round((ss - t) / 60000))} min` : '', 'sun']);
    if (sp && A.isBm(sp)) { const by = bmBy(sp), nd = sp.status === 'want' ? A.niceDate(sp.at) : ''; out.push(['🔖', by === 'You' ? (nd ? 'You bookmarked it ' + nd : 'On your bookmarks') : (by ? by + ' bookmarked it' : 'Bookmarked') + (nd ? ' ' + nd : ''), sp.note ? `· “${String(sp.note).slice(0, 40)}”` : '', 'log']); }
    else { const b = bmNear(c), by = b && bmBy(A.state.spots[b]); if (b) out.push(['🔖', 'Near ' + (by === 'You' ? 'your bookmark' : by ? by + '’s bookmark' : 'a bookmark'), '· ' + String(A.state.spots[b].name).slice(0, 40), 'log']); }
    if (moods.has('near') && isFinite(dist(c))) out.push(['📍', far(dist(c)) + ' away', '· straight line', 'dist']);
    if (moods.has('trip')) out.push(['🚗', 'A day trip', '· ' + far(here() ? dist(c) : A.metres(SF, c)) + (here() ? ' from you' : ' from downtown SF'), 'dist']);
    if (moods.has('gem') && !c.icon && c.quiet) out.push(['🍃', 'A quiet place', '· not on the iconic list', 'tag']);
    if (!A.isDone(c.i)) { const st = A.nextStamp ? A.nextStamp(c.hood) : null; out.push(['✦', 'New neighborhood for you', st && st.left <= 5 ? `· ${st.left} away from ${st.label}` : '', 'log']); } // a stamp only when it is close
    else { const f = A.flagOf(c.hood), nd = f && A.niceDate(f.at); out.push(['✓', `You have been to ${c.hood}`, nd ? '· first ' + nd : '', 'log']); }
    if (c.icon) out.push(['⭐', 'An icon you have not done', '', 'tag']);
    const tf = timeFit(c, t); if (tf.line) out.push(tf.line.concat('clock'));
    if (!moods.has('near') && isFinite(dist(c))) out.push(['📍', far(dist(c)) + ' away', '· straight line', 'dist']);
    return out.slice(0, 3);
  }
  // whose bookmark it is, as far as the log says: 'You' (logged under your name, or a log on this device only), someone else's name, or '' (a shared log that does not say)
  const bmBy = sp => { const by = A.cleanName(sp.by); return by && by !== A.who() ? by : by || !/^(sync|db)$/.test(A.state.store) ? 'You' : ''; };
  const far = m => { const mi = m / 1609.34; return mi < .1 ? 'Under 0.1 mi' : (mi < 10 ? mi.toFixed(1) : Math.round(mi)) + ' mi'; }; // miles, as the app gives heights in feet

  // ---------- the card ----------
  const kindOf = c => A.KINDS[c.kind] || A.KINDS.other;
  function cover(c) {
    const k = kindOf(c), m = A.guideMatch(c.hood, c.it), ph = m && A.spotPhoto ? A.spotPhoto(m, true) : null; // your own photo of the spot, when it has one
    const art = ph && ph.d ? `<img alt="" src="${A.esc(ph.d)}">` : window.Photos ? Photos.cover({ c: k.c, e: k.e }) : `<div class="hero cover deco" style="--hc:${k.c}" data-e="${A.esc(k.e)}" aria-hidden="true"><span class="hero-e">${A.esc(k.e)}</span></div>`;
    const lab = Object.hasOwn(A.GUIDE_K, c.k) ? A.GUIDE_K[c.k] : k.label;
    return `<div class="pk-cover${ph && ph.d ? ' photo' : ''}">${art}${A.isDone(c.i) ? '' : '<span class="pstamp">New place</span>'}<span class="pk-kind" style="--c:${k.c}"><i></i>${A.esc(lab)} · ${A.esc(c.it.pin)}</span></div>`;
  }
  const whyList = c => reasons(c).map(([g, a, b, src]) => `<li data-src="${src}"><span class="g" aria-hidden="true">${g}</span><span>${A.esc(a)}${b ? ` <small>${A.esc(b)}</small>` : ''}</span></li>`).join('');
  const goHref = (c, apple) => { const sp = { name: c.it.pin.trim(), src: 'search', where: '', hood: c.hood, lat: c.lat, lon: c.lon }; return apple ? A.spotApple(sp) : A.mapsLink(A.spotQuery(sp)); }; // as the spot its bookmark saves would link
  function card(c, under) {
    const m = A.guideMatch(c.hood, c.it), sp = m && A.state.spots[m], bm = A.state.canWrite, on = !!sp && A.isBm(sp), dis = under ? ' tabindex="-1"' : '';
    return `<article class="pk-card ${under ? 'pk-under' : 'pk-top'}"${under ? ' aria-hidden="true" inert' : ` aria-label="${A.esc(c.t)}"`}>${cover(c)}
      <p class="pk-desc">${A.esc(c.d)}</p><ul class="pk-why">${whyList(c)}</ul>
      <div class="pk-acts${bm ? '' : ' two'}"><a class="btn primary" data-pk="go" href="${A.esc(goHref(c, A.APPLE))}" target="_blank" rel="noopener" aria-label="Go: ${A.esc(c.it.pin)} in Maps"${dis}>${GO}Go</a><button type="button" class="btn" data-pk="next"${dis}>${NEXT}Not this</button>${bm ? `<button type="button" class="btn pk-bm" data-pk="bm" aria-pressed="${on}" aria-label="${on ? 'Remove bookmark' : 'Bookmark ' + A.esc(c.it.pin)}"${dis}>${A.ICON.bookmark}</button>` : ''}</div></article>`;
  }
  function words() {
    const X = ctx(), inPlay = items.filter(c => A.inPlay(c.i));
    return MOODS.filter(m => moods.has(m.id) || (m.need === 'wx' ? wxSeen && sunUp() : m.need === 'here' ? true : inPlay.some(c => m.test(c, X))))
      .map(m => `<button type="button" data-mood="${m.id}" aria-pressed="${moods.has(m.id)}">${m.word}</button>`).join('');
  }
  const sunUp = () => { const c = cur || items[0], t = now(), ss = c && sunset(t, c.lat, c.lon); return !!ss && t < ss && t.getHours() >= 7; }; // Sunny now is a daytime word
  const moreRow = () => `<div class="pk-more"><span id="pk-ml">More like</span><div class="pk-words" role="group" aria-labelledby="pk-ml">${words()}</div></div>`;

  // ---------- the view (app.js render(): the pick is state.view 'pick') ----------
  function view(v) {
    if (v !== 'pick') { if (shown) leave(); return false; }
    shown = true; const a = document.activeElement, keep = a && a.dataset && a.dataset.pk ? a.dataset.pk : a && a.dataset && a.dataset.mood ? 'mood:' + a.dataset.mood : '';
    if (!cur) { paintNone(); return true; }
    const c = cur, onBack = back;
    A.setHead({ eyebrow: `<span class="pk-eb">Pick for now</span><span>· ${A.esc(c.hood)}</span>`, title: A.esc(c.t), onBack, tools: [] });
    ahead = nextOf(1);
    A.panel.innerHTML = `<div class="pk"><div class="pk-stack">${card(c, false)}</div>${moreRow()}</div>`;
    wire(); mark(c);
    if (keep) { const b = keep.startsWith('mood:') ? A.panel.querySelector(`[data-mood="${keep.slice(5)}"]`) : A.panel.querySelector(`[data-pk="${keep}"]`); if (b) b.focus({ preventScroll: true }); }
    return true;
  }
  function paintNone() {
    A.setHead({ eyebrow: '<span class="pk-eb">Pick for now</span>', title: 'Nothing fits', onBack: back, tools: [] });
    const names = MOODS.filter(m => moods.has(m.id)).map(m => m.word);
    A.panel.innerHTML = `<div class="pk"><p class="pk-none">${moods.size ? `Nothing on this map is ${A.esc(names.join(' and '))} right now. <button type="button" data-pk="clear">Clear the moods</button>` : 'Nothing left to suggest on this map.'}</p>${moods.size ? moreRow() : ''}</div>`;
    wire(); A.state.pending = null; A.map.setState({ sel: -1 }); A.map.redraw();
  }
  // the map: the place outlined, the thing to do marked with the pending dot, both framed above the sheet
  function mark(c) {
    const [x, y] = A.Geom.proj([c.lon, c.lat]); A.state.pending = { x, y }; A.map.setState({ sel: c.i }); A.map.redraw();
  }
  function frame(c) {
    const [x, y] = A.Geom.proj([c.lon, c.lat]), b = A.map.hoodBBox(c.i), w = b ? Math.max(b[2] - b[0], b[3] - b[1]) : 0, e = Math.max(w * .15, .004);
    const bb = b ? [Math.min(b[0], x - e), Math.min(b[1], y - e), Math.max(b[2], x + e), Math.max(b[3], y + e)] : [x - .01, y - .01, x + .01, y + .01];
    A.map.flyTo(bb, A.isPhone() ? 1.3 : 1.5, 20); // (at least 20 map units wide: a place's own framing is 24 to 32)
  }
  // off the card: the sheet leaves the card's tall height (on a desktop too, where a window narrowed from a phone kept it), and the focus,
  // when it was on the card or nowhere, goes back to Suggest a place once the screen under it is drawn
  function leave() {
    shown = false; if (A.sheet.detent === 'tall') { const l = A.state.loc; A.sheet.set(l.hood || l.spot ? 'half' : 'peek', { quiet: true }); }
    const a = document.activeElement, lost = !a || a === document.body || A.panel.contains(a) || !!(a.closest && a.closest('#head'));
    if (lost) queueMicrotask(backTo);
  }
  const backTo = () => { const b = document.getElementById('surprise'); if (b && A.state.view !== 'pick') b.focus({ preventScroll: true }); };
  // closing the card (its back arrow, the X, Escape, the sheet's swipe down): while the card's own history entry is on top, Back is
  // pressed for it, so no dead entry is left behind; then(): what to do once that Back has landed (the X from a region: its first screen)
  let closing = null;
  function close(then) {
    if (closing) return true; if (!(history.state && history.state.pick)) return false; // (a second tap while the first Back is on its way: one Back)
    const c = closing = { then: then || null, t: setTimeout(() => { if (closing !== c) return; closing = null; if (A.state.view === 'pick') A.go(A.state.loc, { replace: true }); if (c.then) c.then(); }, 800) }; // a Back that never answers: closed in place
    history.back(); return true;
  }
  function popped() { const c = closing; if (!c) return; closing = null; clearTimeout(c.t); if (c.then) { c.then(); const a = document.activeElement; if (!a || a === document.body) backTo(); } } // (after app.js has moved to the entry under the card's)
  function back() { if (!close()) A.go(A.state.loc, { replace: true }); }

  // the pick the card would show next (dir 1) or the one before (dir -1)
  function nextOf(dir) {
    if (dir < 0) return at > 0 ? byKey.get(trail[at - 1]) || null : null;
    if (at < trail.length - 1) return byKey.get(trail[at + 1]) || null;
    return choose(new Set(cur ? [cur.key] : []));
  }
  function show(c, o = {}) {
    if (!c) { cur = null; A.render(); return; }
    if (o.push !== false) { trail = trail.slice(0, at + 1); trail.push(c.key); if (trail.length > TRAIL_N) trail = trail.slice(-TRAIL_N); at = trail.length - 1; }
    cur = c; remember(c.key); made = null;
    A.render(); frame(c); weather(c); say(c);
  }
  function step(dir) {
    if (!cur) return; const c = dir > 0 ? ahead || nextOf(1) : nextOf(-1);
    if (!c) { nudge(dir); return; }
    if (dir > 0 && at < trail.length - 1) { at++; show(c, { push: false }); } else if (dir < 0) { at--; show(c, { push: false }); } else show(c);
  }
  // a pick changes by button or key: the card flies out the way a swipe would throw it (not with reduced motion: just the change)
  function fly(dir) {
    const top = A.panel.querySelector('.pk-top'), c = dir > 0 ? ahead || nextOf(1) : nextOf(-1);
    if (!top || !c) { step(dir); return; }
    if (reduceMotion) { step(dir); return; }
    if (moving) return; moving = true; under(dir); const W = top.offsetWidth; top.style.transition = 'transform .22s cubic-bezier(.3,.7,.4,1)'; top.style.transform = `translateX(${-dir * W * 1.15}px) rotate(${-dir * 7}deg)`;
    const u = A.panel.querySelector('.pk-under'); if (u) { void u.offsetWidth; u.style.transition = 'transform .22s, opacity .22s'; u.style.transform = 'none'; u.style.opacity = '1'; }
    setTimeout(() => { moving = false; if (A.state.view === 'pick') step(dir); }, 220);
  }
  let moving = false; // a card is flying out: another step waits for it (two quick taps on Not this, a held arrow key) and is dropped
  function nudge(dir) { const top = A.panel.querySelector('.pk-top'); if (!top || reduceMotion) return; top.animate([{ transform: 'none' }, { transform: `translateX(${-dir * 14}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); } // nothing that way
  function under(dir) { // the card under the top one, for a drag or a throw that way
    const st = A.panel.querySelector('.pk-stack'), c = dir > 0 ? ahead || nextOf(1) : nextOf(-1); let u = st && st.querySelector('.pk-under');
    if (!st) return null; if (u && u.dataset.key === (c && c.key)) return u; if (u) u.remove(); if (!c) return null;
    st.insertAdjacentHTML('afterbegin', card(c, true)); u = st.querySelector('.pk-under'); u.dataset.key = c.key; return u;
  }
  // a screen reader hears the new pick (the panel is redrawn under the focus)
  function say(c) { if (!live) { live = document.createElement('p'); live.className = 'sr'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); document.body.appendChild(live); } live.textContent = 'Pick for now: ' + c.t + ', ' + c.hood; }

  // the weather line arrives on its own: the card is drawn without it and only its lines are redrawn when (if) it comes
  function weather(c) {
    if (wxNow(c.hood)) return; wxAsk([[c.hood, c.lat, c.lon]]).then(() => {
      if (A.state.view !== 'pick' || cur !== c) return;
      const ul = A.panel.querySelector('.pk-top .pk-why'); if (ul) ul.innerHTML = whyList(c);
      const ws = A.panel.querySelector('.pk-words'); if (ws && !ws.querySelector('[data-mood="sunny"]') && wxSeen) { const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.mood : null; ws.innerHTML = words(); if (f) { const b = ws.querySelector(`[data-mood="${f}"]`); if (b) b.focus({ preventScroll: true }); } }
    });
  }
  // a mood word on or off: the pick rolls again to fit. Close by first finds you (the locate button's path); Sunny now first asks the sky
  // over every place on the map in play (one request)
  async function toggle(id) {
    const on = !moods.has(id); if (asking) return;
    if (on && id === 'near' && !here()) {
      asking = id; setPressed(id, true);
      const ok = await new Promise(res => { setTimeout(() => res(null), 10000); A.locate(() => res(true), { quiet: true, fail: () => res(false) }); }); asking = ''; // null: no answer in 10 s (a location prompt left open)
      if (!ok) { setPressed(id, false); A.toast(ok === null ? 'No location' : 'Could not find where you are', 2600); return; }
    }
    if (on && id === 'sunny') {
      asking = id; setPressed(id, true);
      const pts = A.HOODS.map((h, i) => i).filter(i => A.inPlay(i)).map(i => { const [lon, lat] = A.Geom.unproj(A.HOODS[i].cx, A.HOODS[i].cy); return [A.HOODS[i].name, lat, lon]; });
      await wxAsk(pts); asking = '';
      if (!pts.some(p => wxNow(p[0]))) { setPressed(id, false); A.toast('The weather is not available right now', 2600); return; }
    }
    if (A.state.view !== 'pick') return;
    on ? moods.add(id) : moods.delete(id);
    const c = choose(new Set(cur ? [cur.key] : [])) || choose(new Set()); show(c, c && c === cur ? { push: false } : {}); // the card on screen stays when it is the only thing that fits
  }
  const setPressed = (id, on) => { const b = A.panel.querySelector(`[data-mood="${id}"]`); if (b) b.setAttribute('aria-pressed', String(on)); };

  // the bookmark: saved as the guide's own bookmark saves it (commitSpot, a want-to-go spot at the guide's pin); a second tap takes back
  // the one this card made, as the guide's Undo does (unless it changed since), and otherwise unbookmarks the spot
  let bmAt = -Infinity;
  async function bmTap() {
    const c = cur, t = performance.now(); if (!c || !A.state.canWrite || busy || t - bmAt < 700) return; busy = true; bmAt = t; // a double tap is one tap, as on the guide's own bookmark
    try {
      const m = A.guideMatch(c.hood, c.it), sp = m && A.state.spots[m];
      if (sp) { if (made && made.sid === m && A.spotSnap(sp) === made.snap) { made = null; await A.removeSpot(m, { stay: true }); } else await A.toggleBm(m); return; }
      if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite || A.state.view !== 'pick' || cur !== c) return; const m2 = A.guideMatch(c.hood, c.it); if (m2) { if (!A.isBm(A.state.spots[m2])) await A.toggleBm(m2); else A.render(); return; } }
      const [x, y] = A.Geom.proj([c.lon, c.lat]), w = A.locateXY(x, y), name = c.it.pin.trim();
      const d = { id: null, name, kind: c.kind, status: 'want', rating: 0, note: '', at: A.today(), lon: c.lon, lat: c.lat, x, y, hood: c.hood, sub: w.hood === c.hood ? w.sub : null, src: 'search', where: '' };
      await A.commitSpot(d, name, { stay: true, say: r => { if (!r.into && A.state.spots[r.sid]) made = { sid: r.sid, snap: A.spotSnap(A.state.spots[r.sid]) }; A.toast(r.into ? r.line : `Bookmarked ${name}`); } });
    } finally { busy = false; }
  }

  // ---------- touch: the card follows a sideways drag; up and down stay the sheet's ----------
  function wire() {
    const p = A.panel;
    p.querySelectorAll('[data-pk="next"]').forEach(b => b.addEventListener('click', () => fly(1)));
    p.querySelectorAll('[data-pk="bm"]').forEach(b => b.addEventListener('click', bmTap));
    p.querySelectorAll('[data-pk="clear"]').forEach(b => b.addEventListener('click', () => { moods.clear(); show(choose(new Set())); }));
    const ws = p.querySelector('.pk-words'); if (ws) { const on = ws.querySelector('[aria-pressed="true"]'); if (on && on.offsetLeft + on.offsetWidth > ws.clientWidth - 24) ws.scrollLeft = on.offsetLeft - 4; // a word that is on shows
      ws.addEventListener('click', e => { const b = e.target.closest('[data-mood]'); if (b) toggle(b.dataset.mood); }); side(ws); } // on the row, whose words are redrawn when the weather comes
    const top = p.querySelector('.pk-top'); if (top) swipe(top);
  }
  // the mood row scrolls sideways by itself: a sideways move there is kept from the sheet
  function side(el) {
    let t = null;
    el.addEventListener('touchstart', e => { const q = e.touches[0]; t = e.touches.length === 1 ? { x: q.clientX, y: q.clientY, lock: 0 } : null; }, { passive: true });
    el.addEventListener('touchmove', e => { if (!t) return; const q = e.touches[0], dx = q.clientX - t.x, dy = q.clientY - t.y; if (!t.lock && Math.max(Math.abs(dx), Math.abs(dy)) >= 3) t.lock = Math.abs(dx) > Math.abs(dy) ? 1 : -1; if (t.lock > 0 || (!t.lock && Math.abs(dx) > Math.abs(dy))) e.stopPropagation(); }, { passive: true });
  }
  // direction is read from the first moves: mostly sideways (decided by 10 px) and the card is dragged, and the sheet never sees the move;
  // mostly up or down (3 px, the sheet's own threshold) and it is the sheet's. Past 35% of the width, or a flick, throws the card; else it springs back
  function swipe(top) {
    let t = null;
    top.addEventListener('touchstart', e => { if (e.touches.length !== 1) { t = null; return; } const q = e.touches[0]; t = { x: q.clientX, y: q.clientY, lock: 0, dx: 0, v: 0, lx: q.clientX, lt: performance.now(), dir: 0 }; }, { passive: true });
    top.addEventListener('touchmove', e => {
      if (!t || e.touches.length !== 1) return; const q = e.touches[0], dx = q.clientX - t.x, dy = q.clientY - t.y;
      if (t.lock === 0) {
        if (Math.abs(dy) >= Math.abs(dx)) { if (Math.abs(dy) >= 3) t.lock = -1; return; }
        e.stopPropagation(); if (Math.abs(dx) < 10) return; t.lock = 1; top.classList.add('drag'); top.style.transition = 'none'; // the page's own scroll is only cancelled once the drag is sideways
      }
      if (t.lock < 0) return; e.stopPropagation(); if (e.cancelable) e.preventDefault();
      const tn = performance.now(), dt = Math.max(1, tn - t.lt); t.v = t.v * .4 + ((q.clientX - t.lx) / dt) * .6; t.lx = q.clientX; t.lt = tn; t.dx = dx;
      const dir = dx < 0 ? 1 : -1, u = dir !== t.dir ? under(dir) : A.panel.querySelector('.pk-under'); t.dir = dir;
      const W = top.offsetWidth, has = !!u, eff = has ? dx : dx * .25, f = Math.min(1, Math.abs(eff) / (W * .35));
      top.style.transform = `translateX(${eff}px) rotate(${eff / W * 6}deg)`;
      if (u) { u.style.transition = 'none'; u.style.transform = `scale(${.94 + .06 * f})`; u.style.opacity = String(.55 + .45 * f); }
    }, { passive: false });
    const end = () => {
      if (!t) return; const d = t; t = null; if (d.lock !== 1) return; top.classList.remove('drag');
      const W = top.offsetWidth, dir = d.dx < 0 ? 1 : -1, u = A.panel.querySelector('.pk-under'), flick = Math.abs(d.v) > .5 && Math.abs(d.dx) > 30 && Math.sign(d.v) === Math.sign(d.dx);
      if (u && (Math.abs(d.dx) > W * .35 || flick)) {
        if (reduceMotion) { step(dir); return; }
        moving = true; top.style.transition = 'transform .2s ease-out'; top.style.transform = `translateX(${-dir * W * 1.2}px) rotate(${-dir * 8}deg)`; u.style.transition = 'transform .2s, opacity .2s'; u.style.transform = 'none'; u.style.opacity = '1';
        setTimeout(() => { moving = false; if (A.state.view === 'pick') step(dir); }, 200); return;
      }
      top.style.transition = reduceMotion ? 'none' : 'transform .28s cubic-bezier(.3,1.4,.5,1)'; top.style.transform = '';
      if (u) { u.style.transition = reduceMotion ? 'none' : 'transform .28s, opacity .28s'; u.style.transform = ''; u.style.opacity = ''; setTimeout(() => { if (!t && u.isConnected) u.remove(); }, reduceMotion ? 0 : 300); }
    };
    top.addEventListener('touchend', end); top.addEventListener('touchcancel', end);
  }

  // ---------- open (the "Suggest a place" link on a first screen) ----------
  function open() {
    prep(); const c = choose(new Set());
    trail = c ? [c.key] : []; at = c ? 0 : -1; if (c) remember(c.key); // a fresh trail each time: swiping back never reaches a pick from another map
    cur = c; made = null;
    A.go(A.state.loc, { view: 'pick', fly: false, replace: true, sheet: A.isPhone() ? 'tall' : undefined });
    try { const s = history.state || {}; history.pushState(Object.assign({}, s, { n: (s.n | 0) + 1, pick: true }), '', location.href); } catch (e) {} // its own history entry: Back closes the card
    if (c) { frame(c); weather(c); say(c); } focusNext();
  }
  // Back or Forward onto the card's entry (app.js popstate): the card again, with the pick it had when it is still on that map, else a new one
  function restore(l) {
    if (!A) return false; prep(); A.go(l, { push: false, fly: false });
    if (!cur || !A.inPlay(cur.i)) { const c = choose(new Set()); trail = c ? [c.key] : []; at = c ? 0 : -1; if (c) remember(c.key); cur = c; made = null; }
    A.go(A.state.loc, { view: 'pick', push: false, fly: false, sheet: A.isPhone() ? 'tall' : undefined });
    if (cur) { frame(cur); weather(cur); } focusNext(); return true;
  }
  const focusNext = () => { const b = A.panel.querySelector('[data-pk="next"]'); if (b) b.focus({ preventScroll: true }); };
  function init(o) {
    A = o; window.addEventListener('popstate', popped); // (added after app.js's own popstate listener, so it runs after it)
    document.addEventListener('keydown', e => { // Right arrow: the next pick (as Not this); Left arrow: the one before
      if (A.state.view !== 'pick' || A.state.query || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || (e.target.matches && e.target.matches('input, textarea, select'))) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); if (!e.repeat) fly(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) fly(-1); } // a held key: one step
    });
  }
  const reframe = () => { if (!cur || !shown) return false; frame(cur); return true; };
  return { init, open, view, close, restore, reframe, debug: {
    get cur() { return cur && cur.key; }, get ahead() { return ahead && ahead.key; }, get trail() { return trail.slice(); }, get at() { return at; }, get moods() { return [...moods]; },
    setNow(d) { nowFn = d ? () => new Date(d) : null; }, sunset, reasons: () => cur ? reasons(cur) : [], links: () => cur ? { apple: goHref(cur, true), other: goHref(cur, false) } : null,
    counts() { prep(); const X = ctx(); return Object.fromEntries(MOODS.map(m => [m.word, { bay: items.filter(c => !A.AWAY.includes(c.region) && m.test(c, X)).length, away: items.filter(c => A.AWAY.includes(c.region) && m.test(c, X)).length }])); },
    fits(id) { const m = MOODS.find(x => x.id === id); return !!(cur && m && m.test(cur, ctx())); },
    badIcons() { prep(); return ICONIC.filter(k => !byKey.has(k)); }, pick(key) { const c = byKey && byKey.get(key); if (c) show(c); return !!c; }, iconic: ICONIC.slice(), wx: WX, clearSeen() { try { localStorage.removeItem(SEEN_KEY); } catch (e) {} },
  } };
})();
