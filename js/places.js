// Place search for logging spots: Photon (OpenStreetMap data, komoot's free geocoder), limited to one lon/lat
// box: opts.bbox (the area being logged in: the Bay Area, or an away region such as Las Vegas), else the Bay canvas. Falls back silently when the network is blocked; the app then offers "drop a pin" instead.
// A result that is a street carries road: true (the app adds it as a road, js/roads.js).
(function () {
  const G = window.GEO;
  const KIND_BY_OSM = {
    restaurant: 'food', fast_food: 'food', food_court: 'food', bakery: 'food', ice_cream: 'food', deli: 'food', butcher: 'food', greengrocer: 'food', supermarket: 'food', marketplace: 'food',
    bar: 'drink', pub: 'drink', biergarten: 'drink', nightclub: 'drink', wine: 'drink', alcohol: 'drink', brewery: 'drink',
    cafe: 'coffee', coffee: 'coffee', tea: 'coffee',
    viewpoint: 'view', attraction: 'view', monument: 'view', museum: 'view', artwork: 'view', gallery: 'view', theatre: 'view', cinema: 'view', beach: 'view', lighthouse: 'view',
    park: 'park', garden: 'park', nature_reserve: 'park', playground: 'park', dog_park: 'park', wood: 'park', peak: 'park', trailhead: 'park',
    books: 'shop', clothes: 'shop', gift: 'shop', mall: 'shop', department_store: 'shop', boutique: 'shop', second_hand: 'shop', music: 'shop', florist: 'shop', hardware: 'shop', convenience: 'shop',
  };
  // a street, kept as a road (js/roads.js) rather than a place: only the highway kinds js/roads.js can build a road from. Footpaths,
  // steps, trails and the points on a street (a bus stop, a crossing) stay ordinary place rows, so they can still be logged as spots
  const CAR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'];
  const ROAD_KINDS = new Set(CAR.concat(CAR.map(k => k + '_link'), ['pedestrian', 'service', 'track', 'cycleway']));
  const isRoad = (key, value) => key === 'highway' && typeof value === 'string' && ROAD_KINDS.has(value);
  // the map data has one result per stretch of a street: results of one name within 3 km of each other are one row (the first)
  const metres = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180) * 111320, (a.lat - b.lat) * 110540);
  const oneRoad = list => list.filter((r, i) => !r.road || !list.slice(0, i).some(o => o.road && o.name.trim().toLowerCase() === r.name.trim().toLowerCase() && metres(o, r) <= 3000));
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
      return Object.assign({ name, where, lon, lat, kind, osm: (r.type || '').replace(/_/g, ' ') }, isRoad(r.category, r.type) ? { road: true } : null);
    }).filter(Boolean);
    return oneRoad(out);
  }
  async function search(q, bias, opts = {}) {
    if (!q || q.trim().length < 2) return [];
    if (ctrl) ctrl.abort(); ctrl = new AbortController();
    const box = opts.bbox || G.bbox;
    if (opts.explicit && search.photonDown) return nominatim(q, ctrl.signal, box);
    try { return await photon(q, bias, ctrl.signal, box); }
    catch (e) { if (e.name === 'AbortError') throw e; search.photonDown = true; if (opts.explicit) return nominatim(q, ctrl.signal, box); throw e; }
  }
  async function photon(q, bias, signal, [LON0, LAT0, LON1, LAT1]) {
    // a hung connection should not hold up the fallback: give Photon four seconds
    if (typeof AbortSignal !== 'undefined' && AbortSignal.any && AbortSignal.timeout) signal = AbortSignal.any([signal, AbortSignal.timeout(4000)]);
    const u = new URL('https://photon.komoot.io/api/');
    u.searchParams.set('q', q.trim()); u.searchParams.set('limit', '8'); u.searchParams.set('lang', 'en');
    u.searchParams.set('bbox', `${LON0},${LAT0},${LON1},${LAT1}`);
    if (bias) { u.searchParams.set('lon', bias[0].toFixed(5)); u.searchParams.set('lat', bias[1].toFixed(5)); u.searchParams.set('location_bias_scale', '0.4'); u.searchParams.set('zoom', '14'); }
    const res = await fetch(u, { signal });
    if (!res.ok) throw new Error('search failed ' + res.status);
    const data = await res.json();
    return oneRoad((data.features || []).map(f => {
      const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
      if (lon < LON0 || lon > LON1 || lat < LAT0 || lat > LAT1) return null;
      const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.city; if (!name) return null;
      const where = [p.street && !p.name ? null : (p.housenumber ? p.housenumber + ' ' + (p.street || '') : p.street), p.district || p.locality, p.city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
      const osm = p.osm_value || p.osm_key, kind = KIND_BY_OSM[osm] || (p.osm_key === 'shop' ? 'shop' : p.osm_key === 'leisure' ? 'park' : p.osm_key === 'tourism' ? 'view' : null);
      return Object.assign({ name, where, lon, lat, kind, osm: (p.osm_value || '').replace(/_/g, ' ') }, isRoad(p.osm_key, p.osm_value) ? { road: true } : null);
    }).filter(Boolean));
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
          return { name: str(p.name), where, lon: +c[0], lat: +c[1], kind, osm: str(p.osm_value).replace(/_/g, ' ') };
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
    return [{ name: str(r.name), where, lon: +r.lon, lat: +r.lat, kind, osm: str(r.type).replace(/_/g, ' ') }];
  }
  window.Places = { search, reverse, oneRoad }; // oneRoad: app.js applies it again to whatever a search gave (a stand-in in tests)
})();
