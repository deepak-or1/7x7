// Seven by Seven, the real sky: where the sun stands and what the weather is at the map's area, for the Sky appearance (the default,
// Settings › Appearance). js/app.js sets the page's theme from it (dark while the sun is down); js/map3d.js builds the 3D map's look
// from it (golden hour, dusk, night, dawn; overcast, rain, the fog bank). Loaded first on every page, needs nothing. Defines window.Sky.
//
//   Sky.sun(date, lat, lon)        { el, az, geo } in degrees (el above the horizon as seen, with the air's bending; geo without it,
//                                  as Sky.times and the thresholds below reckon; az clockwise from north)
//   Sky.times(date, lat, lon, h)   { rise, set } as Dates for the place's own day (h: the sun's height that counts, default -0.833,
//                                  the standard sunrise), null in a polar day or night. All from UTC: Las Vegas has its own sky wherever you are
//   Sky.weather(area)              asks Open-Meteo (free, no key, as js/pick.js) for the area's fixed sample points; resolves to the
//                                  weather or null. Kept 20 minutes, a failure tried again after 3; the last good answer is kept in
//                                  localStorage and used at the next start while under 60 minutes old. Nothing else is ever sent: no
//                                  position of the reader, no identifier. Offline, blocked or a malformed answer: null (the clear sky), silently
//   Sky.state(area, at)            what the map reads: { el, az, dark, gold, tw, dawn, rise, set, cloud, rain, fog, fogAt, wide, wx, key }, from the
//                                  sun now (or at `at`, a time in ms) and the weather already known (it never asks for it)
//   Sky.listen(fn)                 fn(area) when a new answer changes an area's weather
//   Sky.now()                      the clock the sky follows
// Test switches, read once from the address: ?sky-at=<ISO date-time> the clock starts there and runs on; ?sky-wx=clear|partly|cloud|
// drizzle|rain|storm|fog the weather everywhere, and no request is made.
(function () {
  'use strict';
  const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // the areas: where the sun is reckoned, and the points whose weather is asked. The Bay's fog is often low cloud over the west side,
  // not a fog code: low cloud of LOW_FOG % or more at the ocean and the Golden Gate counts as fog there (fogAt); downtown's own fog
  // widens the bank (wide). Las Vegas: the Strip
  const AREAS = {
    bay: { at: [-122.42, 37.77], pts: [['ocean', -122.51, 37.76], ['gate', -122.48, 37.81], ['city', -122.41, 37.79], ['east', -122.27, 37.80]], west: ['ocean', 'gate'] },
    vegas: { at: [-115.17, 36.11], pts: [['strip', -115.17, 36.11]], west: [] },
  };
  const LOW_FOG = 80, KEEP = 20 * 60e3, RETRY = 3 * 60e3, STALE = 60 * 60e3, WAIT = 3000, STORE = 'sbs-sky-v1';
  const areaOf = a => Object.prototype.hasOwnProperty.call(AREAS, a) ? a : 'bay';

  // ---- the switches ----
  const qs = k => { const m = new RegExp('[?&]' + k + '=([^&#]*)').exec(location.search); try { return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } };
  const AT0 = (() => { const v = qs('sky-at'), t = v ? Date.parse(v) : NaN; return isFinite(t) ? t : null; })(), T0 = Date.now();
  const WX = (() => { const v = qs('sky-wx'); return /^(clear|partly|cloud|drizzle|rain|storm|fog)$/.test(v || '') ? v : null; })();
  const now = () => AT0 != null ? AT0 + (Date.now() - T0) : Date.now();

  // ---- the sun (NOAA's solar position equations: within about half a degree, and a minute or two of the published times) ----
  function solar(ms) { // the sun's declination (radians) and the equation of time (minutes) at a moment
    const T = (ms / 864e5 + 2440587.5 - 2451545) / 36525, L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T), Mr = M * RAD;
    const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
    const om = (125.04 - 1934.136 * T) * RAD, lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) * RAD;
    const eps = (23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * RAD;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), y = Math.pow(Math.tan(eps / 2), 2), l0 = L0 * RAD;
    const eot = 4 / RAD * (y * Math.sin(2 * l0) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * l0) - 0.5 * y * y * Math.sin(4 * l0) - 1.25 * e * e * Math.sin(2 * Mr));
    return { dec, eot };
  }
  function sun(date, lat, lon) {
    const ms = +date, s = solar(ms), mins = ((ms % 864e5) + 864e5) % 864e5 / 6e4, ha = ((mins + s.eot + 4 * lon) / 4 - 180) * RAD, la = lat * RAD;
    const cz = clamp(Math.sin(la) * Math.sin(s.dec) + Math.cos(la) * Math.cos(s.dec) * Math.cos(ha), -1, 1), h = 90 - Math.acos(cz) / RAD;
    const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(s.dec) * Math.cos(la)) / RAD + 540) % 360;
    const r = h > -1 ? 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60 : 0;   // the air bends the light up a little near the horizon (Saemundsson, degrees)
    return { el: h + r, az, geo: h };
  }
  function times(date, lat, lon, h) {
    h = h == null ? -0.833 : h; const la = lat * RAD, day = Math.floor((+date + lon * 4 * 6e4) / 864e5) * 864e5; // the place's own day: its solar midnight to midnight
    const at = (noon, sign) => { // the moment the sun crosses h, before (-1) or after (+1) noon; worked out at the moment itself, twice
      let t = noon;
      for (let k = 0; k < 3; k++) { const s = solar(t), c = (Math.sin(h * RAD) - Math.sin(la) * Math.sin(s.dec)) / (Math.cos(la) * Math.cos(s.dec)); if (c < -1 || c > 1) return null; t = day + (720 - 4 * lon - s.eot + sign * 4 * Math.acos(c) / RAD) * 6e4; }
      return new Date(Math.round(t));
    };
    const noon = day + (720 - 4 * lon - solar(day + (720 - 4 * lon) * 6e4).eot) * 6e4, rise = at(noon, -1), set = at(noon, 1);
    return rise && set ? { rise, set } : null;
  }

  // ---- the weather ----
  // one point of an answer, every field checked: { code, cloud, low } or null. Codes: WMO, 0 to 99
  const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : null;
  const point = c => { if (!c || typeof c !== 'object') return null; const code = c.weather_code; if (!Number.isInteger(code) || code < 0 || code > 99) return null; return { code, cloud: num(c.cloud_cover, 0, 100), low: num(c.cloud_cover_low, 0, 100) }; };
  // a whole answer for an area: one point per sample point, in order (Open-Meteo answers one object for one point, a list for more)
  function parse(j, area) { const n = AREAS[area].pts.length, list = Array.isArray(j) ? j : n === 1 && j && typeof j === 'object' ? [j] : null; if (!list || list.length !== n) return null; const pts = list.map(x => point(x && x.current)); return pts.every(Boolean) ? pts : null; }
  // what a code means for the look: cloud 0 to 1, rain 0 to 1, fog 0 or 1. 0, 1 clear; 2 partly cloudy (by its cloud cover); 3 overcast;
  // 45, 48 fog; 51 to 57 drizzle; 61 to 67 and 80 to 82 rain; 71 to 77, 85, 86 snow (overcast here); 95 and up storm (the heaviest rain).
  // Any other code: clear
  const RAIN = { 51: 0.25, 53: 0.35, 55: 0.45, 56: 0.3, 57: 0.45, 61: 0.55, 63: 0.7, 65: 0.85, 66: 0.6, 67: 0.8, 80: 0.55, 81: 0.75, 82: 0.9 };
  function meaning(p) {
    const c = p.code;
    if (c >= 95) return { cloud: 1, rain: 1, fog: 0 };
    if (RAIN[c] != null) return { cloud: 1, rain: RAIN[c], fog: 0 };
    if ((c >= 71 && c <= 77) || c === 85 || c === 86 || c === 3) return { cloud: 1, rain: 0, fog: 0 };
    if (c === 45 || c === 48) return { cloud: 0, rain: 0, fog: 1 };
    if (c === 2) return { cloud: p.cloud != null ? clamp(p.cloud / 100, 0.3, 0.7) : 0.5, rain: 0, fog: 0 };
    return { cloud: 0, rain: 0, fog: 0 };
  }
  // the switch's weather, as an answer would give it: the same code at every point
  const FORCED = { clear: 0, partly: 2, cloud: 3, drizzle: 53, rain: 63, storm: 95, fog: 45 };
  const forced = area => AREAS[area].pts.map(() => ({ code: FORCED[WX], cloud: WX === 'partly' ? 50 : WX === 'clear' ? 0 : 100, low: WX === 'fog' ? 100 : 0 }));

  const MEM = {}, subs = new Set();
  const load = area => { try { const s = JSON.parse(localStorage.getItem(STORE) || '{}')[area]; if (s && num(s.t, 0, Date.now() + 6e4) != null && Array.isArray(s.pts) && s.pts.length === AREAS[area].pts.length) { const pts = s.pts.map(point); if (pts.every(Boolean)) return { t: s.t, pts }; } } catch (e) {} return { t: 0, pts: null }; };
  const save = (area, e) => { try { let all = null; try { all = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e1) {} if (!all || typeof all !== 'object' || Array.isArray(all)) all = {}; all[area] = { t: e.t, pts: e.pts.map(p => ({ weather_code: p.code, cloud_cover: p.cloud, cloud_cover_low: p.low })) }; localStorage.setItem(STORE, JSON.stringify(all)); } catch (e2) {} };
  const entry = area => MEM[area] || (MEM[area] = load(area));
  const known = area => { if (WX) return forced(area); const e = entry(area); return e.pts && Date.now() - e.t < STALE ? e.pts : null; }; // the weather in use: under an hour old, else none (clear)
  function weather(area) {
    area = areaOf(area); if (WX) return Promise.resolve(forced(area));
    const e = entry(area), t = Date.now();
    if (e.p) return e.p;
    if ((e.pts && t - e.t < KEEP) || (e.fail && t - e.fail < RETRY) || typeof fetch !== 'function') return Promise.resolve(known(area));
    const A = AREAS[area], ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(() => { if (ctl) ctl.abort(); }, WAIT);
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + A.pts.map(p => p[2].toFixed(2)).join(',') + '&longitude=' + A.pts.map(p => p[1].toFixed(2)).join(',') + '&current=weather_code,cloud_cover,cloud_cover_low,is_day';
    let ask; try { ask = Promise.resolve(window.fetch(url, { signal: ctl ? ctl.signal : undefined, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })).then(r => r && r.ok ? r.json() : null); } catch (err) { ask = Promise.resolve(null); }
    e.p = Promise.race([ask, new Promise(res => setTimeout(() => res(null), WAIT + 50))]).catch(() => null).then(j => {
      clearTimeout(tm); e.p = null; let pts = null; try { pts = parse(j, area); } catch (err) {}
      if (!pts) { e.fail = Date.now(); return known(area); }
      const was = JSON.stringify(known(area)); e.pts = pts; e.t = Date.now(); e.fail = 0; save(area, e);
      if (JSON.stringify(pts) !== was) subs.forEach(fn => { try { fn(area); } catch (err) {} });
      return pts;
    });
    return e.p;
  }

  // ---- the one object the map reads ----
  // el, az: the sun; dark: the sun more than a degree down (the page's theme); gold: golden hour, 0 at 8 degrees up to 1 at the horizon (two thirds of it by 4);
  // tw: through twilight, 0 a degree down (the dusk or dawn look) to 1 eight degrees down (the full night); dawn: the morning's; rise, set: the
  // day's sunrise and sunset (ms, null in a polar day or night);
  // cloud, rain: 0 to 1 over the area; fogAt: per west-side point; fog: the most of them; wide: downtown foggy too; wx: a word for tests;
  // key: changes only when the look should
  function state(area, at) {
    area = areaOf(area); const A = AREAS[area], t = at != null ? +at : now(), s = sun(t, A.at[1], A.at[0]);
    const pts = known(area), fogAt = {}; let cloud = 0, rain = 0, wide = false;
    if (pts) {
      pts.forEach((p, k) => {
        const id = A.pts[k][0], m = meaning(p), west = A.west.includes(id), f = m.fog || (west && p.low != null && p.low >= LOW_FOG && !m.rain) ? 1 : 0;
        if (west || id === 'city') fogAt[id] = f; if (id === 'city' && m.fog) wide = true;
        cloud += (west && f ? 0 : m.cloud) / pts.length; rain += m.rain / pts.length;   // (a point counted as fog shows as the bank, not as overcast)
      });
    }
    const fog = Math.max(0, ...A.west.map(id => fogAt[id] || 0)), dark = s.geo < -1, dawn = s.az < 180;   // (the heights that count are without the air's bending, as Sky.times reckons: the page turns dark when Sky.times(.., -1) says)
    const gold = dark ? 0 : Math.pow(1 - clamp(s.geo / 8, 0, 1), 0.6), tw = dark ? smooth(-s.geo, 1, 8) : 0;
    const wx = WX || (!pts ? 'none' : rain >= 0.9 ? 'storm' : rain >= 0.5 ? 'rain' : rain > 0 ? 'drizzle' : cloud >= 0.75 ? 'cloud' : cloud > 0.15 ? 'partly' : fog ? 'fog' : 'clear');
    const r = v => Math.round(v * 10), low = gold > 0 || (dark && tw < 1);
    const key = [area, dark ? 1 : 0, Math.round(gold * 8), Math.round(tw * 8), low ? (dawn ? 'm' : 'e') + Math.round(s.az / 5) : '', r(cloud), r(rain), fog ? r(fog) : 0, wide ? 1 : 0].join('|');
    const day = times(t, A.at[1], A.at[0]);
    return { area, at: t, el: s.el, az: s.az, dark, gold, tw, dawn, rise: day ? +day.rise : null, set: day ? +day.set : null, cloud: +cloud.toFixed(3), rain: +rain.toFixed(3), fog, fogAt, wide, wx, key };
  }

  window.Sky = { sun, times, weather, state, now, listen: fn => { subs.add(fn); return () => subs.delete(fn); }, areas: AREAS, meaning, parse, forced: WX, at: AT0 };
})();
