// Place search for logging spots: Photon (OpenStreetMap data, komoot's free geocoder), limited to one lon/lat
// box: opts.bbox (the area being logged in: the Bay Area, or an away region such as Las Vegas), else the Bay canvas. Falls back silently when the network is blocked; the app then offers "drop a pin" instead.
// A result that is a street carries road: true (the app adds it as a road, js/roads.js).
(function () {
  const G = window.GEO;
  const KIND_BY_OSM = {
    restaurant: 'food', fast_food: 'food', food_court: 'food', bakery: 'food', ice_cream: 'food', deli: 'food', butcher: 'food', greengrocer: 'food', supermarket: 'food', marketplace: 'food',
    bar: 'drink', pub: 'drink', biergarten: 'drink', nightclub: 'drink', wine: 'drink', alcohol: 'drink', brewery: 'drink', winery: 'drink',
    cafe: 'coffee', coffee: 'coffee', tea: 'coffee',
    viewpoint: 'view', attraction: 'view', monument: 'view', artwork: 'view', beach: 'view', lighthouse: 'view',
    museum: 'fun', gallery: 'fun', theatre: 'fun', cinema: 'fun', casino: 'fun', arts_centre: 'fun', bowling_alley: 'fun', amusement_arcade: 'fun', theme_park: 'fun', zoo: 'fun', aquarium: 'fun', stadium: 'fun',
    hotel: 'stay', motel: 'stay', hostel: 'stay', guest_house: 'stay', chalet: 'stay', camp_site: 'stay',
    park: 'park', garden: 'park', nature_reserve: 'park', playground: 'park', dog_park: 'park', wood: 'park', peak: 'park', trailhead: 'park',
    books: 'shop', clothes: 'shop', gift: 'shop', mall: 'shop', department_store: 'shop', boutique: 'shop', second_hand: 'shop', music: 'shop', florist: 'shop', hardware: 'shop', convenience: 'shop',
  };
  // and its type within that category, where the map data says it plainly (js/app.js TYPES): a cinema is Fun · Movies. A bar or a cafe gets none
  const TYPE_BY_OSM = { cinema: 'movies', museum: 'museum', gallery: 'museum', theatre: 'show', casino: 'casino', nightclub: 'club', winery: 'winery' };
  // a street, kept as a road (js/roads.js) rather than a place: only the highway kinds js/roads.js can build a road from. Footpaths,
  // steps, trails and the points on a street (a bus stop, a crossing) stay ordinary place rows, so they can still be logged as spots
  const CAR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'];
  const ROAD_KINDS = new Set(CAR.concat(CAR.map(k => k + '_link'), ['pedestrian', 'service', 'track', 'cycleway']));
  const isRoad = (key, value) => key === 'highway' && typeof value === 'string' && ROAD_KINDS.has(value);
  // the map data has one result per stretch of a street: results of one name within 3 km of each other are one row (the first)
  const metres = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180) * 111320, (a.lat - b.lat) * 110540);
  const oneRoad = list => list.filter((r, i) => !r.road || !list.slice(0, i).some(o => o.road && o.name.trim().toLowerCase() === r.name.trim().toLowerCase() && metres(o, r) <= 3000));
  // and one result per place: the map data can hold a place under two of its tags (a brewery that is also a restaurant), and the search
  // then gives it twice, at one point: results of one name within 30 m of each other are one row (the first)
  const onePlace = list => list.filter((r, i) => r.road || !list.slice(0, i).some(o => !o.road && o.name.trim().toLowerCase() === r.name.trim().toLowerCase() && metres(o, r) <= 30));
  let ctrl = null;
  // Fallback for when Photon is unreachable: Nominatim, whose usage policy rules out per-keystroke
  // autocomplete, so it is only called for an explicit search (Enter), never while typing.
  async function nominatim(q, signal, [LON0, LAT0, LON1, LAT1]) {
    const u = new URL('https://nominatim.openstreetmap.org/search');
    u.searchParams.set('q', q.trim()); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('limit', '8'); u.searchParams.set('addressdetails', '1');
    u.searchParams.set('viewbox', `${LON0},${LAT1},${LON1},${LAT0}`); u.searchParams.set('bounded', '1');
    const res = await fetch(u, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('search failed ' + res.status);
    const data = await res.json();
    const out = (data || []).map(r => {
      const lon = +r.lon, lat = +r.lat, a = r.address || {}; if (!(lon >= LON0 && lon <= LON1 && lat >= LAT0 && lat <= LAT1)) return null;
      const name = r.name || (r.display_name || '').split(',')[0]; if (!name) return null;
      const where = [[a.house_number, a.road].filter(Boolean).join(' '), a.neighbourhood || a.suburb, a.city || a.town || a.village].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(' · ');
      const kind = KIND_BY_OSM[r.type] || (r.category === 'shop' ? 'shop' : r.category === 'leisure' ? 'park' : r.category === 'tourism' ? 'view' : null);
      return Object.assign({ name, where, lon, lat, kind, type: TYPE_BY_OSM[r.type] || '', osm: (r.type || '').replace(/_/g, ' ') }, isRoad(r.category, r.type) ? { road: true } : null);
    }).filter(Boolean);
    return oneRoad(onePlace(out));
  }
  // the streets the app adds as roads: the general search's top 8 can be all shops and stops named after a street (the owner's
  // "market st"), so when roads are wanted (opts.roads, with opts.onRoads) Photon is also asked for streets only. Common endings
  // are spelled out when they are the last word ("market st" asks for "market street"), and names are matched the same way
  const FULL = { st: 'street', ave: 'avenue', blvd: 'boulevard', rd: 'road', dr: 'drive', hwy: 'highway', ln: 'lane', pkwy: 'parkway', ct: 'court', pl: 'place' };
  const STREET_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian'];
  const spellOut = s => s.trim().replace(/(^|\s)([A-Za-z]+)\.?$/, (m, sp, w) => Object.hasOwn(FULL, w.toLowerCase()) ? sp + FULL[w.toLowerCase()] : m);
  const words = s => { const w = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ'’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean); if (w.length && Object.hasOwn(FULL, w[w.length - 1])) w[w.length - 1] = FULL[w[w.length - 1]]; return w; };
  const sameRoad = (a, b) => { const x = words(a), y = words(b); return x.length > 0 && x.join(' ') === y.join(' '); }; // "Twin Peaks Blvd" is "twin peaks boulevard"
  // the road rows for a query: one row per street (same name in the same city, or within 3 km: the result nearest the bias, else the
  // first), only names whose words each query word starts, names equal to the query first, then by the street's best class (primary
  // and trunk, secondary, tertiary, the rest), then nearest the bias; three at most
  const CLASS_RANK = { primary: 0, trunk: 0, secondary: 1, tertiary: 2 };
  function roadRows(list, q, bias) {
    const qw = words(q); if (!qw.length) return [];
    const at = bias ? { lon: bias[0], lat: bias[1] } : null, city = r => String(r.where || '').split(' · ').filter(Boolean).pop() || '';
    const groups = [];
    for (const r of list) {
      if (!r || !r.road || typeof r.name !== 'string' || !isFinite(r.lon) || !isFinite(r.lat)) continue;
      const nw = words(r.name); if (!qw.every(w => nw.some(n => n.startsWith(w)))) continue;
      const key = nw.join(' '), g = groups.find(g => g.key === key && g.all.some(o => city(o) === city(r) || metres(o, r) <= 3000));
      if (g) g.all.push(r); else groups.push({ key, all: [r] });
    }
    const rows = groups.map((g, i) => {
      const pick = at ? g.all.reduce((a, b) => metres(b, at) < metres(a, at) ? b : a) : g.all[0];
      return { r: pick, i, eq: g.key === qw.join(' ') ? 0 : 1, cls: Math.min(...g.all.map(o => CLASS_RANK[String(o.osm || '')] ?? 3)), d: at ? metres(pick, at) : 0 };
    });
    rows.sort((a, b) => a.eq - b.eq || a.cls - b.cls || a.d - b.d || a.i - b.i);
    return rows.slice(0, 3).map(x => x.r);
  }
  // the streets-only requests: one with the caller's bias (as the general one), one without (none when there is no bias: it would be
  // the same request); each answer goes to onRoads as it lands, with what came before (biased first). A failure, a timeout or an
  // abort (a newer search) of either adds nothing and changes nothing else
  function streets(q, bias, signal, box, onRoads) {
    const asks = bias ? [bias, null] : [null], got = [null, null]; let ended = 0;
    const send = () => { if (!signal.aborted) onRoads([].concat(got[0] || [], got[1] || []), ended === asks.length); }; // (the second argument: both requests have ended)
    asks.forEach((b, k) => photon(spellOut(q), b, signal, box, { streets: true }).then(list => { got[k] = list.filter(r => r.road && typeof r.name === 'string'); ended++; send(); }, () => { ended++; send(); }));
  }
  async function search(q, bias, opts = {}) {
    if (!q || q.trim().length < 2) return [];
    if (ctrl) ctrl.abort(); ctrl = new AbortController();
    const box = opts.bbox || G.bbox;
    if (opts.roads === true && typeof opts.onRoads === 'function' && !search.photonDown) streets(q, bias, ctrl.signal, box, opts.onRoads); // alongside, never waited for
    if (opts.explicit && search.photonDown) return nominatim(q, ctrl.signal, box);
    try { return await photon(q, bias, ctrl.signal, box); }
    catch (e) { if (e.name === 'AbortError') throw e; search.photonDown = true; if (opts.explicit) return nominatim(q, ctrl.signal, box); throw e; }
  }
  async function photon(q, bias, signal, [LON0, LAT0, LON1, LAT1], o = {}) {
    // a hung connection should not hold up the fallback: give Photon four seconds
    if (typeof AbortSignal !== 'undefined' && AbortSignal.any && AbortSignal.timeout) signal = AbortSignal.any([signal, AbortSignal.timeout(4000)]);
    const u = new URL('https://photon.komoot.io/api/');
    u.searchParams.set('q', q.trim()); u.searchParams.set('limit', o.streets ? '12' : '8'); u.searchParams.set('lang', 'en');
    u.searchParams.set('bbox', `${LON0},${LAT0},${LON1},${LAT1}`);
    if (o.streets) STREET_CLASSES.forEach(c => u.searchParams.append('osm_tag', 'highway:' + c)); // streets only
    if (bias) { u.searchParams.set('lon', bias[0].toFixed(5)); u.searchParams.set('lat', bias[1].toFixed(5)); u.searchParams.set('location_bias_scale', '0.4'); u.searchParams.set('zoom', '14'); }
    const res = await fetch(u, { signal });
    if (!res.ok) throw new Error('search failed ' + res.status);
    const data = await res.json();
    const out = (data.features || []).map(f => {
      const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
      if (lon < LON0 || lon > LON1 || lat < LAT0 || lat > LAT1) return null;
      const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.city; if (!name) return null;
      const where = [p.street && !p.name ? null : (p.housenumber ? p.housenumber + ' ' + (p.street || '') : p.street), p.district || p.locality, p.city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
      const osm = p.osm_value || p.osm_key, kind = KIND_BY_OSM[osm] || (p.osm_key === 'shop' ? 'shop' : p.osm_key === 'leisure' ? 'park' : p.osm_key === 'tourism' ? 'view' : null);
      return Object.assign({ name, where, lon, lat, kind, type: TYPE_BY_OSM[osm] || '', osm: (p.osm_value || '').replace(/_/g, ' ') }, isRoad(p.osm_key, p.osm_value) ? { road: true } : null);
    }).filter(Boolean);
    return o.streets ? out : oneRoad(onePlace(out)); // (streets: every stretch, for roadRows to merge by name and city)
  }
  // what is at a position (js/fromphotos.js names an outing by it): the named places near it, nearest first, never a street or a bare
  // address. Only the position goes out, rounded to 4 decimals (about 11 m). Photon's reverse lookup; after two failures in a row
  // (an error, a malformed reply, or one over 200 KB, which is not read), Nominatim's (one place) for the rest of the session, starting
  // with that call. No retry: it throws on failure, and the caller gives up quietly
  const NOT_A_PLACE = /^(highway|place|boundary|railway|landuse|waterway|route|power)$/, CAP = 204800;
  async function json(res) { // the reply, read no further than CAP bytes
    if (!res.ok) throw new Error('lookup failed ' + res.status);
    if (+res.headers.get('content-length') > CAP) throw new Error('reply too large');
    if (!res.body || !res.body.getReader) { const t = await res.text(); if (t.length > CAP) throw new Error('reply too large'); return JSON.parse(t); }
    const rd = res.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > CAP) { rd.cancel().catch(() => {}); throw new Error('reply too large'); } parts.push(value); }
    const all = new Uint8Array(n); let k = 0; for (const b of parts) { all.set(b, k); k += b.byteLength; }
    return JSON.parse(new TextDecoder().decode(all));
  }
  async function reverse(lon, lat) {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined;
    const str = s => typeof s === 'string' ? s.slice(0, 120) : '', LON = lon.toFixed(4), LAT = lat.toFixed(4);
    if (!reverse.photonDown) {
      try {
        const u = new URL('https://photon.komoot.io/reverse');
        u.searchParams.set('lon', LON); u.searchParams.set('lat', LAT); u.searchParams.set('limit', '8'); u.searchParams.set('lang', 'en'); u.searchParams.set('radius', '0.15');
        const data = await json(await fetch(u, { signal }));
        if (!data || !Array.isArray(data.features)) throw new Error('lookup reply malformed');
        const out = data.features.map(f => {
          const p = (f && f.properties) || {}, c = f && f.geometry && f.geometry.coordinates; if (!str(p.name) || NOT_A_PLACE.test(p.osm_key || '') || !Array.isArray(c)) return null;
          const osm = p.osm_value || p.osm_key, kind = KIND_BY_OSM[osm] || (p.osm_key === 'shop' ? 'shop' : p.osm_key === 'leisure' ? 'park' : p.osm_key === 'tourism' ? 'view' : null);
          const where = [p.housenumber && p.street ? p.housenumber + ' ' + p.street : p.street, p.district || p.locality, p.city].map(str).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
          return { name: str(p.name), where, lon: +c[0], lat: +c[1], kind, type: TYPE_BY_OSM[osm] || '', osm: str(p.osm_value).replace(/_/g, ' ') };
        }).filter(Boolean);
        reverse.fails = 0; return out;
      } catch (e) { if ((reverse.fails = (reverse.fails || 0) + 1) < 2) throw e; reverse.photonDown = true; } // the second in a row: Nominatim, now
    }
    const u = new URL('https://nominatim.openstreetmap.org/reverse');
    u.searchParams.set('lon', LON); u.searchParams.set('lat', LAT); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('zoom', '18'); u.searchParams.set('addressdetails', '1');
    const r = await json(await fetch(u, { signal, headers: { Accept: 'application/json' } })), a = (r && r.address) || {};
    if (!r || r.error || !str(r.name) || NOT_A_PLACE.test(r.category || '')) return [];
    const where = [[a.house_number, a.road].filter(Boolean).join(' '), a.neighbourhood || a.suburb, a.city || a.town || a.village].map(str).filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(' · ');
    const kind = KIND_BY_OSM[r.type] || (r.category === 'shop' ? 'shop' : r.category === 'leisure' ? 'park' : r.category === 'tourism' ? 'view' : null);
    return [{ name: str(r.name), where, lon: +r.lon, lat: +r.lat, kind, type: TYPE_BY_OSM[r.type] || '', osm: str(r.type).replace(/_/g, ' ') }];
  }
  // the town at a position (the search header's "near <town>", js/app.js): the city of the nearest things Photon's reverse lookup
  // knows there (Nominatim's, at town level, once Photon is marked down). One request, six seconds at most, the reply read no further
  // than CAP; the position goes out as given (the caller rounds it). Never throws: the town, or null
  async function town(lon, lat) {
    const str = s => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 60) : '';
    if (!isFinite(lon) || !isFinite(lat)) return null;
    try {
      const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined;
      if (!search.photonDown && !reverse.photonDown) {
        const u = new URL('https://photon.komoot.io/reverse'); u.searchParams.set('lon', String(lon)); u.searchParams.set('lat', String(lat)); u.searchParams.set('limit', '3'); u.searchParams.set('lang', 'en');
        const data = await json(await fetch(u, { signal })), fs = data && Array.isArray(data.features) ? data.features : [];
        for (const f of fs) { const p = (f && f.properties) || {}, t = str(p.city) || (p.osm_key === 'place' && /^(city|town|village)$/.test(p.osm_value || '') ? str(p.name) : ''); if (t) return t; }
        return null;
      }
      const u = new URL('https://nominatim.openstreetmap.org/reverse'); u.searchParams.set('lon', String(lon)); u.searchParams.set('lat', String(lat)); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('zoom', '10'); u.searchParams.set('addressdetails', '1');
      const r = await json(await fetch(u, { signal, headers: { Accept: 'application/json' } })), a = (r && r.address) || {};
      return str(a.city) || str(a.town) || str(a.village) || null;
    } catch (e) { return null; }
  }
  // where a street address is ('1131 Stockton St, San Francisco, CA 94133', from a pasted Maps link that names a place and its
  // address but carries no position: js/app.js): that address's own point, or null. Only a hit on the same house number counts (on
  // the same street and in the same ZIP code, where the hit names them): the middle of a street or a town is not the place. Photon,
  // then Nominatim, which also knows US house numbers Photon lacks; one request each, six seconds each at most, and no box (the app
  // checks the point against its maps). Never throws
  async function locate(addr, signal) {
    const num = (/^\s*(\d{1,6}[A-Za-z]?)\s/.exec(addr) || [])[1], zip = (/[\s,](\d{5})(?:-\d{4})?(?:\s*,\s*(?:USA?|United States(?: of America)?))?\s*$/i.exec(addr) || [])[1];
    if (!num) return null;
    // the street's own word ('stockton' of '1131 Stockton St', '54th' of '254 W 54th St'): a hit on another street is not this address
    const word = (addr.split(',')[0].toLowerCase().match(/[a-z0-9]+/g) || []).slice(1).find(w => w.length > 2 && !/^(north|south|east|west)$/.test(w));
    const sig = () => { const c = new AbortController(), stop = () => c.abort(); setTimeout(stop, 6000); if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); } return c.signal; };
    const same = (hn, pc, st) => String(hn || '').toLowerCase().split(/[^0-9a-z]+/).includes(num.toLowerCase()) && !(zip && pc && String(pc).slice(0, 5) !== zip) && !(word && st && !String(st).toLowerCase().includes(word));
    const at = (lon, lat) => isFinite(lon) && isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lon, lat } : null;
    try {
      const u = new URL('https://photon.komoot.io/api/'); u.searchParams.set('q', addr.trim()); u.searchParams.set('limit', '5'); u.searchParams.set('lang', 'en');
      const data = await json(await fetch(u, { signal: sig() }));
      for (const f of (data && Array.isArray(data.features) ? data.features : [])) {
        const p = (f && f.properties) || {}, c = f && f.geometry && f.geometry.coordinates, ll = same(p.housenumber, p.postcode, p.street) && Array.isArray(c) && at(+c[0], +c[1]);
        if (ll) return ll;
      }
    } catch (e) {}
    if (signal && signal.aborted) return null;
    try {
      const u = new URL('https://nominatim.openstreetmap.org/search'); u.searchParams.set('q', addr.trim()); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('limit', '5'); u.searchParams.set('addressdetails', '1');
      const data = await json(await fetch(u, { signal: sig(), headers: { Accept: 'application/json' } }));
      for (const r of (Array.isArray(data) ? data : [])) { const a = (r && r.address) || {}, ll = same(a.house_number, a.postcode, a.road) && at(+r.lon, +r.lat); if (ll) return ll; }
    } catch (e) {}
    return null;
  }
  window.Places = { search, reverse, town, locate, oneRoad, roadRows, sameRoad }; // town: the search header's; oneRoad: app.js applies it again to whatever a search gave (a stand-in in tests); roadRows, sameRoad: the road rows
})();
