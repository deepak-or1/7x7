// Seven by Seven — the app: one place in a hierarchy (the map › region › neighborhood › section › spot; the regions are the
// Bay Area's six and, far outside it, the Las Vegas Strip),
// a logbook that follows it, and a tracker saved per person.
(function () {
  const $ = id => document.getElementById(id);
  // lookup tables and the log's maps have no prototype: a name from a link or from the shared log ('constructor', '__proto__') finds nothing
  const bare = o => { const out = Object.create(null); if (o && typeof o === 'object') for (const k of Object.keys(o)) if (k !== '__proto__') out[k] = o[k]; return out; };
  const G = window.GEO, HOODS = G.hoods, INFO = window.INFO, VIBES = window.VIBES, REGIONS = bare(window.REGIONS), SHORT = window.SHORT, MOODS = window.MOODS, FOG_WORDS = window.FOG_WORDS;
  const GUIDE = bare(window.GUIDE); // the guide per place (data/guide.js): an introduction, things to do, a tip. Empty when the file did not load
  const NX = G.nx, NY = G.ny, Geom = window.Geom, U = 400; // U: zoom limits are tuned in map units, where the first (SF-and-close-Bay) canvas was 400 wide
  const IDX = bare(Object.fromEntries(HOODS.map((h, i) => [h.name, i])));
  const NAMES = HOODS.map(h => h.name).sort((a, b) => a.localeCompare(b));
  const REGION_N = Object.fromEntries(Object.keys(REGIONS).map(r => [r, HOODS.filter(h => r === 'all' || h.region === r).length]));
  const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const BY_SLUG = bare(Object.fromEntries(NAMES.map(n => [slug(n), n])));
  const ft = m => Math.round(m * 3.28084);
  // Areas: the Bay Area, and each away region (REGIONS[key].away: the Las Vegas Strip), which the map draws at its true position,
  // far outside the Bay canvas. areaKey: a region's area; AREA_MAX: the highest point per area (the Hills lens ramps within one area)
  const AWAY = Object.keys(REGIONS).filter(r => REGIONS[r].away && G.regions[r]), areaKey = r => AWAY.includes(r) ? r : 'bay';
  const AREA_MAX = {}; HOODS.forEach(h => { const a = areaKey(h.region); AREA_MAX[a] = Math.max(AREA_MAX[a] || 0, h.max); });
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const attr = o => esc(JSON.stringify(o)); // for data-go='...' (names like Blackie's Pasture)
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }; // the local calendar day (toISOString is UTC: a day off in the evening or the early morning). Dates written by older code may be that UTC date, a day ahead in the evening, which is why js/lookback.js accepts stored dates up to tomorrow
  const niceDate = iso => { if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(iso)) return ''; const d = new Date(iso.slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }; // only a real date: this goes into HTML, and the log's dates are anyone's to write
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KINDS = bare({ food: { label: 'Food', c: 'var(--k-food)', e: '🍜' }, drink: { label: 'Drinks', c: 'var(--k-drink)', e: '🍸' }, coffee: { label: 'Coffee', c: 'var(--k-coffee)', e: '☕' }, view: { label: 'View', c: 'var(--k-view)', e: '🌄' }, shop: { label: 'Shop', c: 'var(--k-shop)', e: '🛍️' }, park: { label: 'Park', c: 'var(--k-park)', e: '🌳' }, house: { label: 'House', c: 'var(--k-house)', e: '🏠' }, fun: { label: 'Fun', c: 'var(--k-fun)', e: '🎟️' }, stay: { label: 'Stay', c: 'var(--k-stay)', e: '🛏️' }, other: { label: 'Other', c: 'var(--k-other)', e: '📍' } });
  // a category's types, where unlike things share one: a spot may carry one (`type`), and is then ranked among its own type only. (`sub` is a section of a place)
  const TYPES = bare({ drink: { bar: 'Bar', winery: 'Winery', club: 'Club' }, coffee: { cafe: 'Coffee shop', dessert: 'Dessert', tea: 'Tea & boba' }, fun: { movies: 'Movies', museum: 'Museum', show: 'Live show', event: 'Event', casino: 'Casino' } });
  const kindOf = s => KINDS[s.kind] ? s.kind : 'other', typeOf = s => { const t = TYPES[kindOf(s)]; return t && typeof s.type === 'string' && Object.hasOwn(t, s.type) ? s.type : ''; }; // '' for none, or one its category does not have
  const kindLabel = s => { const k = kindOf(s), t = typeOf(s); return KINDS[k].label + (t ? ' · ' + TYPES[k][t] : ''); }; // Drinks · Winery
  const VIBE_E = { fog: '🌫️', hills: '⛰️', water: '🌊', sun: '☀️', buzz: '✨', green: '🌿' }; // the cover emoji of a place and its sections
  const VERDICT = ['', 'Skip it', 'Meh', 'Solid', 'Great', 'Loved it']; // a spot's rating, in words
  const LENSES = { vibe: { label: 'Character', sub: 'Six kinds of place' }, fog: { label: 'Fog', sub: 'Sunbelt to permanent cloud' }, elev: { label: 'Hills', sub: 'Sea level to the summits' }, done: { label: 'Explored', sub: 'Where you have been' } };
  const ICON = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>', // the header's X: the old log tool's plus, turned 45 degrees
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h8v12l-4-3.2L4 14z" fill="#fff"/></svg>',
    plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
    rank: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-7M12 20V4M19 20v-11"/></svg>', // a spot's place in its category
    bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>', // want to go: a bookmark (the gold star is a friend's pick)
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
    road: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6 21.4 12 12 21.4 2.6 12Z"/><path d="M10.3 16.6c0-2.4 3.4-2.2 3.4-4.6s-3.4-2.2-3.4-4.6"/></svg>', // a road: a winding-road sign
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13 7l4 4"/></svg>',
    // the first screen's actions: line icons, each with one accent detail (.a filled, .as stroked)
    timeline: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><rect class="a" x="13.6" y="13.2" width="3.4" height="3.4" rx=".8"/></svg>',
    suggest: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path class="a" d="M15.6 8.4l-2.1 5.1-3-3z"/><path d="M8.4 15.6l2.1-5.1 3 3z"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4"/><circle class="a" cx="12" cy="17" r="1.1"/></svg>',
    mood: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path class="as" d="M8.6 14.3c.8 1.2 2 1.9 3.4 1.9s2.6-.7 3.4-1.9"/><circle cx="9" cy="9.8" r=".6" fill="currentColor"/><circle cx="15" cy="9.8" r=".6" fill="currentColor"/></svg>',
  };

  // ---------- state ----------
  const state = { loc: { region: 'all', hood: null, sub: null, spot: null, road: null }, view: null, lens: 'vibe', filters: new Set(), query: '', showAll: true, theme: 'sky', done: bare(), want: bare(), spots: bare(), placing: false, pending: null, draft: null, canWrite: true, store: 'none', quiz: null, hover: -1 };
  try { const s = JSON.parse(localStorage.getItem('sbs-prefs-v3') || localStorage.getItem('sbs-prefs-v2') || '{}'); if (LENSES[s.lens || s.mode]) state.lens = s.lens || s.mode; if (s.showAll === false) state.showAll = false; if (s.theme === 'light' || s.theme === 'dark') state.theme = s.theme; else if (s.theme === 'os') state.theme = 'system'; if (AWAY.includes(s.area)) state.lastArea = s.area; state.map3d = s.map3d === true; state.bmOnly = s.bmOnly === true; } catch (e) {}
  const savePrefs = () => { try { localStorage.setItem('sbs-prefs-v3', JSON.stringify(Object.assign({ lens: state.lens, showAll: state.showAll, theme: state.theme === 'system' ? 'os' : state.theme, area: areaKey(state.loc.region) }, state.map3d ? { map3d: true } : null, state.bmOnly ? { bmOnly: true } : null))); } catch (e) {} }; // area: the app opens in the area it was left in; map3d: the 3D map (beta), kept only while it is on
  // the appearance: Sky (the default: the page is dark while the sun is down at the map's area, js/sky.js), System, Light or Dark. Saved as 'sky',
  // 'os' (System picked: an older 'system' was the default, never a choice, and now opens in Sky), 'light' or 'dark'. Without js/sky.js, Sky is System
  function applyTheme() { const t = state.theme === 'sky' ? (window.Sky ? (Sky.state(skyArea()).dark ? 'dark' : 'light') : 'system') : state.theme; if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); syncThemeColor(); if (window.StreetMap) StreetMap.restyle(); skyArm(); }
  // Sky: the theme turns by itself while the app is open, at the next sunrise or sunset (a light timer set for it, looked at again within 30 minutes
  // whatever the clock did; none while the page is hidden), and is looked at again when the page comes back and when the area changes. The area: the
  // map's once the app has started; before that the link's, else the one it was left in (as index.html's first guess)
  let skyT = 0, booted = false;
  const skyArea = () => booted ? areaKey(state.loc.region) : location.hash.length > 1 ? (location.hash.slice(1) === 'vegas' ? 'vegas' : 'bay') : state.lastArea || 'bay';
  function skyArm() {
    clearTimeout(skyT); skyT = 0; if (state.theme !== 'sky' || !window.Sky || document.hidden) return;
    const A = Sky.areas[skyArea()] || Sky.areas.bay, n = Sky.now(); let next = Infinity;
    for (const d of [0, 1]) { const t = Sky.times(n + d * 864e5, A.at[1], A.at[0], -1); if (t) for (const x of [+t.rise, +t.set]) if (x > n && x - n < next) next = x - n; } // (-1: a degree down, where js/sky.js turns the page dark)
    skyT = setTimeout(skyCheck, Math.max(1000, Math.min(next + 1000, 30 * 60e3)));
  }
  function skyCheck() { // the theme the sun says, cross-faded in (as a pick in Settings) when it changed; not under a finger on the map
    clearTimeout(skyT); skyT = 0; if (state.theme !== 'sky' || !window.Sky) return;
    if (document.documentElement.getAttribute('data-theme') === (Sky.state(skyArea()).dark ? 'dark' : 'light')) { skyArm(); return; }
    if (fingerOn && performance.now() - fingerT < 5000) { skyT = setTimeout(skyCheck, 2000); return; }
    const set = () => { applyTheme(); map.refreshPalette(); recolor(false); if (panel.querySelector('canvas[data-lk-drawn]')) render(); }; if (window.Motion) Motion.theme(set); else set(); // (the Timeline's month maps read their colours as they are drawn: drawn again)
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(skyT); skyT = 0; } else skyCheck(); });
  // the browser / PWA status band follows the theme the page actually shows: the paper tone at the top of the map
  function syncThemeColor() { const c = getComputedStyle(document.documentElement).getPropertyValue('--land-other').trim(); if (c) document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', c)); } // both metas (their media attributes only matter before this runs)
  applyTheme();
  // a place is explored once one of its spots is been (or it was flagged by hand before spots did this). A spot is bookmarked while it
  // is still to visit (status want) unless unbookmarked, or when bookmarked after a visit (bm). reflag() keeps the sets the map reads
  // each frame; it runs on every adopt, persist and render.
  let beenHoods = new Map(), bmHoods = new Set();
  const isBm = sp => !!sp && typeof sp === 'object' && (sp.bm === true || (sp.status === 'want' && sp.bm !== false));
  function reflag() { beenHoods = new Map(); bmHoods = new Set(); for (const id in state.spots) { const sp = state.spots[id]; if (!sp || IDX[sp.hood] == null) continue; if ((sp.status || 'been') === 'been') { const at = String(sp.at || ''), was = beenHoods.get(sp.hood); beenHoods.set(sp.hood, was == null || (at && at < was) ? at : was); } if (isBm(sp)) bmHoods.add(sp.hood); } }
  const isDone = i => !!state.done[slug(HOODS[i].name)] || beenHoods.has(HOODS[i].name);
  const isWant = i => bmHoods.has(HOODS[i].name); // a place with a bookmarked spot (place-level want to go is no longer offered)
  const flagOf = name => state.done[slug(name)] || (beenHoods.has(name) ? { at: beenHoods.get(name), note: '' } : null); // the hand flag, else the first been spot's date
  const inRegion = (i, r = state.loc.region) => r === 'all' || HOODS[i].region === r;
  const isPhone = () => window.innerWidth <= 880;
  // adding a spot: a short sheet asks for the place alone, a star (or Want to go) saves it, and the rest is filled in on the spot's own page
  // (det, below). ?add=old: the one long form before the save, and a spot's page, as they were before
  const ADD_NEW = !/[?&]add=old(?:&|$)/.test(location.search);
  const smallAdd = () => ADD_NEW && isPhone(); // on a phone the sheet is only as tall as what is in it: the size is css/app.css's, from the form's class (.lf-sm)
  const smallOpen = () => isPhone() && !state.placing && !!panel.querySelector('.lf-sm');
  const addDetent = () => smallAdd() ? 'half' : 'full'; // at half, so the map above stays lit, with its controls
  // ---------- who is using this device ----------
  // No accounts (anyone with the link writes the log), so each device may give a name: asked once, before its first write to a
  // shared log, and changed later in Settings. null in storage: never asked; '': skipped. The device id tells this device's
  // feed events from the others' (names can repeat or change).
  const WHO_MAX = 24, cleanName = s => (typeof s === 'string' ? s : '').replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim().slice(0, WHO_MAX);
  const who = () => { try { return cleanName(localStorage.getItem('sbs-who')); } catch (e) { return ''; } };
  let whoSet = false; // asked this session: a browser without the dialog, or storage that will not keep the answer, is not asked again until reload
  const whoAsked = () => { if (whoSet) return true; try { return localStorage.getItem('sbs-who') !== null; } catch (e) { return true; } };
  const setWho = n => { whoSet = true; try { localStorage.setItem('sbs-who', cleanName(n)); } catch (e) {} };
  const deviceId = (() => { let d = null; try { d = localStorage.getItem('sbs-dev'); } catch (e) {} if (!d || !/^[a-z0-9]{8,40}$/.test(d)) { d = (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24); try { localStorage.setItem('sbs-dev', d); } catch (e) {} } return d; })();

  // ---------- map ----------
  const stage = $('stage'), canvas = $('map'), panel = $('panel'), head = $('head'), sheetEl = $('sheet'), tip = $('tip');
  const spotList = () => { const out = []; for (const id in state.spots) { const sp = state.spots[id]; if (state.bmOnly && !isBm(sp) && id !== state.loc.spot) continue; if (window.WhereTo && !WhereTo.onMap(id)) continue; if (!sp._xy) sp._xy = Geom.proj([sp.lon, sp.lat]); out.push({ id, x: sp._xy[0], y: sp._xy[1], c: (KINDS[sp.kind] || KINDS.other).c, name: sp.name, status: sp.status || 'been', hood: sp.hood }); } if (state.pending) out.push({ id: 'pending', x: state.pending.x, y: state.pending.y, c: 'var(--accent)', name: '', status: 'pending' }); return out; };
  // the map's prints (js/map.js, past k 16): a spot's first photo in its page's order, across the entries folded into it, read from the
  // photo cache and kept until the cache changes. A spot in view on the hosted log asks for its photo list once (again 30 s after a failure), four at a time, and
  // one that left the view before its turn is dropped; each list that lands redraws the map.
  const prMemo = new Map(), prWant = new Map(), prQ = []; let prRev = -1, prBusy = 0;
  const prPump = () => { while (prBusy < 4 && prQ.length) { const o = prQ.shift(); if (performance.now() - prWant.get(o) > 1500) { prWant.delete(o); continue; } prWant.set(o, true); prBusy++; Promise.resolve().then(() => Photos.list(o)).catch(() => { prWant.set(o, { retry: performance.now() + 30000 }); }).then(() => { prBusy--; map.redraw(); prPump(); }); } }; // a list that failed is asked for again once 30 s have passed
  const spotPhoto = (id, inView) => {
    if (!window.Photos || !Photos.first || !Object.hasOwn(state.spots, id)) return null;
    if (Photos.rev !== prRev) { prMemo.clear(); prRev = Photos.rev; }
    const al = alsoOf(id).join(','); let m = prMemo.get(id);
    if (!m || m.al !== al) { const owners = spotSrcs(id).map(s => s.owner); m = { al, owners, p: Photos.first(owners) }; prMemo.set(id, m); }
    if (inView && state.store === 'sync') for (const o of m.owners) { const w = prWant.get(o); if (w === true || (w && w.retry > performance.now())) continue; if (w === undefined || w.retry) prQ.push(o); prWant.set(o, performance.now()); }
    if (prQ.length) prPump();
    return m.p;
  };
  const marksFor = () => HOODS.map((h, i) => isDone(i) ? 'flag' : isWant(i) ? 'star' : null);
  const matches = i => { if (!inRegion(i)) return false; const info = INFO[HOODS[i].name]; for (const t of state.filters) if (!info.tags.includes(t)) return false; return true; };
  // the 3D map (beta) when it was asked for (index.html) and can run here (js/map3d.js: three.js loaded, WebGL), else the flat map
  const mapEngine = (c, o) => { let m = null; try { m = window.SBS_MAP3D && window.MapView3D && window.MapView3D(c, o); } catch (e) { console.error('3D map: ' + (e && e.stack || e)); c.hidden = false; c.parentElement.querySelectorAll('.m3d, .m3d-north').forEach(el => el.remove()); } return m || window.MapView(c, o); }; // whatever the 3D map throws, the flat map
  const map3dOff = () => { try { return !!sessionStorage.getItem('sbs-map3d-off'); } catch (e) { return false; } }; // the 3D map failed here this session and came back as the flat map
  const roadsDrawn = () => !map.is3d || map.roadsDrawn === true; // the map in use draws the log's roads: the flat map always; the 3D map unless its roads file is missing or failed (js/map3d.js roadsDrawn)
  const map = mapEngine(canvas, {
    // framing: above the phone sheet; the desktop clear of the search pill (top left) and the control capsule (a column beside the
    // logbook). The phone frames across the full width, and in the column left of its capsule only when the shape would run under
    // it (insetClear, set by frame())
    insets() { const c = document.querySelector('#ctl .stack').getBoundingClientRect(), right = Math.max(0, window.innerWidth - c.left) + 8; if (isPhone()) return { top: sheet && sheet.detent === 'full' ? 0 : Math.max(c.top + 4, insetPill ? $('areas').getBoundingClientRect().bottom + 8 : 0), right: insetClear ? right : 0, bottom: (sheet ? sheet.visible : 0) + 12, left: 0 }; return { top: document.querySelector('.top .search').getBoundingClientRect().bottom + 10, right, bottom: 12, left: 0 }; },
    spots: spotList, marks: marksFor, selectedSpot: () => state.loc.spot, spotPhoto,
    sky: area => state.theme === 'sky' && window.Sky ? Sky.state(area) : null, // the Sky appearance: the real sun and weather at the map's area (js/sky.js; the 3D map builds its look from it), else null
    roads: roadList, selectedRoad: openRoadId, roadPins: roadPinList, roadPhoto, onPinDrag, roadShields: () => !state.placing, // roadShields: the route shields beside the names (none during a pin drop) // the log's roads and the open road's pinned photos (js/map.js; on the 3D map js/map3d/logroads.js)
    onRoadsDrawn() { setTimeout(() => { if (state.loc.road && !state.view && !state.query && !state.quiz) render(); }, 0); }, // the 3D map's roads failed with a road's page on screen: its wording follows at once (roadsDrawn); later, as the map may be mid-frame or not yet made
    alphaFor(i) { if (state.quiz) return 1; const sa = window.Stamps ? Stamps.alpha(i) : null; if (sa != null) return sa; /* a stamp on the map (js/stamps.js): its places bright, the rest dim */ const filtered = (state.filters.size > 0 && !matches(i)) || (state.bmOnly && !isWant(i)) ? .25 : 1; const veil = !state.showAll && state.lens !== 'done' && !isDone(i) ? .35 : 1; return filtered * veil; },
    covered: () => sheet.covers, // the full sheet hides the map: the location dot's pulse waits (sheet's onLift and onChange start it again)
    onTap, onHover, onGestureStart() { fingerOn = true; mapBusyT = fingerT = performance.now(); closeLenses(); openAreas(false); }, onGestureEnd() { fingerOn = false; mapBusyT = performance.now(); }, onMove() { mapBusyT = fingerT = performance.now(); }, // (the map in use: the street map waits, streetGate)
    // the floating chrome (the control capsule; the search field, which on the phone sits in the capsule's top slot; the map chip; the "+") reserves its footprint so map labels avoid it
    occluders() { if (isPhone() && document.documentElement.classList.contains('sheet-full')) return []; return ['.top .search', '#ctl .stack', '#areas', '#addfab'].map(s => document.querySelector(s)).filter(el => el && el.offsetParent !== null && getComputedStyle(el).opacity !== '0').map(el => el.getBoundingClientRect()).filter(b => b.height > 0).map(b => [b.left - 4, b.top - 4, b.right + 4, b.bottom + 4]); },
  });

  // each area's lon/lat box (the Bay canvas; an away area's camera box, which is its places plus a margin), for "am I on the map"
  // and place search
  const BOXES = map.areas.map(a => { if (a.id === 'bay') return { area: 'bay', b: G.bbox }; const sw = Geom.unproj(a.r[0], a.r[3]), ne = Geom.unproj(a.r[2], a.r[1]); return { area: a.id, b: [sw[0], sw[1], ne[0], ne[1]] }; });
  const boxAt = (lon, lat) => BOXES.find(({ b }) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]) || null;

  // the colour a place is drawn in under the Character lens: its kind's, unless it carries a tone of its own (the Strip's stretches)
  const toneOf = name => INFO[name].tone || VIBES[INFO[name].vibe].cls;
  function colorFor(i) {
    const h = HOODS[i], info = INFO[h.name];
    if (state.quiz) return quizFill(h.name);
    if (state.lens === 'vibe') return `var(--${toneOf(h.name)})`;
    if (state.lens === 'fog') return `var(--fog${info.fog})`;
    if (state.lens === 'elev') { const low = REGIONS[h.region].low ? REGIONS[h.region].low.m : 0; return `var(--hill${1 + Math.min(4, Math.floor(Math.sqrt(Math.max(0, h.max - low) / (AREA_MAX[areaKey(h.region)] - low)) * 5))})`; } // from the area's floor (sea level, or an away region's own) to its highest point
    return isDone(i) ? 'var(--accent)' : 'var(--grey-fill)';
  }
  const recolor = animate => map.setColors(HOODS.map((h, i) => colorFor(i)), animate && !reduceMotion);

  // ---------- sheet ----------
  // canDismiss: something is open that a swipe down may close (never the log form, a pin drop, the name or join dialog, search or the quiz)
  const dialogOpen = () => !!document.querySelector('dialog[open]');
  const canDismiss = () => isPhone() && !state.quiz && !state.query && !state.placing && state.view !== 'log' && state.view !== 'roadedit' && !dialogOpen() && (!!state.view || level(state.loc) > 0);
  const sheet = window.Sheet(sheetEl, { grip: $('grip'), head, panel, canDismiss, onDismiss: () => dismiss(), onLift() { if (state.here) map.redraw(); }, onChange(detent, vis, o) { if (state.here) map.redraw(); if (o && (o.resize || o.quiet)) return; const sc = document.documentElement.classList; if (isPhone() && detent !== 'full' && sc.contains('searching')) { q.blur(); endSearch(); if (emptyOn) { emptyOn = false; render(); } } else if (isPhone() && detent === 'full' && state.query && !sc.contains('searching')) { sc.add('searching'); sheet.set('full', { quiet: true }); } if (isPhone() && detent !== 'full' && !map.userMoved && !state.quiz) flyToLoc(); } }); // dragging the sheet down leaves search mode so the controls come back; pulled up again with results still in it, the field comes back over them, the text in it (no focus: no keyboard), so results are never left at full with no field to change or clear

  // ---------- navigation ----------
  const hoodOfSpot = id => state.spots[id] ? state.spots[id].hood : null;
  function normalize(l) {
    const out = { region: 'all', hood: null, sub: null, spot: null, road: null };
    const rd = l.road && roadsOn() && Object.hasOwn(state.roads, l.road) ? state.roads[l.road] : null; // a road no longer there (or no roads here): the place or region given with it
    if (!rd && l.spot && !state.spots[l.spot]) { const k = keptIn(l.spot); if (k) l = { spot: k }; } // a link to an entry folded into another opens that one
    if (rd) { out.road = l.road; out.hood = rd.hood; if (!rd.hood) { const b = boxAt(rd.lon, rd.lat); l = { region: b ? areaRegion(b.area) : 'all' }; } } // a road in no place: the map its middle is on
    else if (l.spot && state.spots[l.spot]) { const sp = state.spots[l.spot]; out.spot = l.spot; out.hood = IDX[sp.hood] != null ? sp.hood : null; out.sub = out.hood && sp.sub || null; } // a hood name the map does not know (the log is anyone's to write) is no hood
    else if (l.hood && IDX[l.hood] != null) { out.hood = l.hood; out.sub = l.sub != null && subByName(l.hood, l.sub) ? l.sub : null; }
    if (out.hood) out.region = HOODS[IDX[out.hood]].region; else out.region = REGIONS[l.region] ? l.region : 'all';
    return out;
  }
  const subs = name => map.subs(IDX[name]) || [];
  const subByName = (hood, sub) => subs(hood).find(s => s.name === sub) || null;
  const subIndex = (hood, sub) => subs(hood).findIndex(s => s.name === sub);
  // starred sections ("star": "<reason>" in the sub-area data); a place is starred when any of its sections is
  const starOf = hood => subs(hood).some(s => s.star);
  let lastBurst = -Infinity;
  function celebrate(s) { // a tap opened a starred section: confetti over everything, and the reason in a toast
    const t = performance.now(); if (t - lastBurst < 1500) return; lastBurst = t;
    if (window.Confetti) window.Confetti.burst();
    toast('★ ' + s.star, 2000);
  }
  const level = l => l.spot || l.road ? 4 : l.sub ? 3 : l.hood ? 2 : l.region !== 'all' ? 1 : 0;
  // hashes use only letters, digits and hyphens; a double hyphen separates the levels
  function hashOf(l) { if (l.road) return '#road--' + l.road; if (l.spot) return '#spot--' + l.spot; if (l.sub) return '#' + slug(l.hood) + '--' + slug(l.sub); if (l.hood) return '#' + slug(l.hood); if (l.region !== 'all') return '#' + l.region; return ''; }
  function parseHash(h) {
    const parts = (h || '').replace(/^#/, '').split(/--|\//).filter(Boolean); if (!parts.length) return { region: 'all' };
    if (parts[0] === 'spot') return { spot: parts[1] };
    if (parts[0] === 'road') return { road: parts[1] };
    if (BY_SLUG[parts[0]]) { const hood = BY_SLUG[parts[0]]; const sub = parts[1] ? (subs(hood).find(s => slug(s.name) === parts[1]) || {}).name : null; return { hood, sub }; }
    if (REGIONS[parts[0]]) return { region: parts[0] };
    return { region: 'all' };
  }
  // history entries this page pushed carry this load's id and their depth, so a swipe down can step back to the screen the person
  // came from, and only when that screen is this app's (a deep link or a reload has nothing of ours behind it: one level up instead)
  const SESSION = Math.random().toString(36).slice(2), hDepth = () => history.state && history.state.s === SESSION ? history.state.n | 0 : 0;
  let goFly = false; // inside go(), before its camera fly: a street map mounts once the fly has landed
  // the way a screen change moves in (js/motion.js): deeper (a level down, a view opened, the quiz) rises from below; back or up (a level
  // up, a view closed, the quiz left) comes down from above; across (another place at the same level, another map) a small rise
  const motionDir = (p, n, pv, o, quiz) => { const nv = o.view || null; if (o.keepQuiz) return 'down'; if (quiz) return 'up'; if (nv !== pv) return !pv || nv === 'recap' ? 'down' : !nv || pv === 'recap' ? 'up' : 'same'; if (hashOf(n) === hashOf(p)) return null; if (areaKey(n.region) !== areaKey(p.region)) return 'same'; const a = level(p), b = level(n); return b > a ? 'down' : b < a ? 'up' : 'same'; };
  let navN = 0; // every go(): a road lookup that ends late checks it (addRoad)
  function go(l, opts = {}) {
    navN++; roadBoot = null; roadTap = false; // a #road-- link still waiting for the roads never overrides where the person has gone since (roadBootCheck clears it before its own go)
    if (window.Stamps) Stamps.onGo(l, opts); // js/stamps.js: closes its card and its map; Back onto a stamp's page opens it again
    const next = normalize(l), prev = state.loc, mdir = window.Motion ? motionDir(prev, next, state.view, opts, !!state.quiz) : null;
    if (state.quiz && !opts.keepQuiz) endQuiz(true);
    if (state.placing && !opts.keepPlacing) stopPlacing();
    if (state.pending && opts.view !== 'log') { state.pending = null; map.redraw(); } // off the log form: its picked place's dot goes too
    state.loc = next; state.view = opts.view || null;
    if (areaKey(next.region) !== areaKey(prev.region)) { savePrefs(); skyCheck(); }
    if (opts.push !== false) { try { const url = location.pathname + location.search + hashOf(next), n = hDepth(), h = history.state; if (opts.replace || level(next) === level(prev) && next.hood === prev.hood && next.sub === prev.sub) history.replaceState({ loc: next, s: SESSION, n, from: h && h.s === SESSION ? h.from : undefined }, '', url); else history.pushState({ loc: next, s: SESSION, n: n + 1, from: prev }, '', url); } catch (e) {} } // from: the screen an entry was opened from (back(), below); an entry that only changes in place keeps its own
    map.setState({ region: next.region, sel: next.hood && !next.road ? IDX[next.hood] : -1, selSub: next.sub ? subIndex(next.hood, next.sub) : -1 }); // an open road is the selection: its place's outline, in the same orange, would read as another road
    if (state.lens === 'done' || state.quiz) recolor(false);
    if (mdir) Motion.arm(mdir); // render() plays it once painted
    goFly = opts.fly !== false; render(); goFly = false;
    // settle the sheet first so the camera frames the place in the space that is left
    if (isPhone()) { const lv = level(next); if (opts.sheet) sheet.set(opts.sheet, { quiet: true }); else if (lv >= 2) { if (!opts.fromMap || sheet.detent === 'peek') sheet.set('half', { quiet: true }); } else if (opts.fromMap || lv < level(prev)) sheet.set('peek', { quiet: true }); } // up to a region or the whole map: back to map-first
    else panel.scrollTop = 0;
    if (opts.fly !== false) flyToLoc(opts.dur);
    // a tap on the map or a list that opens a starred section (never a hash load, back/forward, or a step up)
    if ((opts.fromMap || opts.tap) && !opts.view && next.sub && !next.spot && !(prev.hood === next.hood && prev.sub === next.sub)) { const s = subByName(next.hood, next.sub); if (s && s.star) celebrate(s); }
  }
  function up() { const l = state.loc; if (state.view) { if (state.view === 'pick' && window.Pick && Pick.close()) return; if (state.view === 'whereto' && window.WhereTo && WhereTo.up()) return; if (state.view === 'rankall') { rankAllBack(); return; } go(l, { replace: true, fly: false }); return; } if (l.road) go(l.hood ? { hood: l.hood } : { region: l.region }); else if (l.spot) go({ hood: l.hood, sub: l.sub }); else if (l.sub) go({ hood: l.hood }); else if (l.hood) go({ region: l.region }); else if (l.region !== 'all') go({ region: 'all' }); } // (the pick card has its own history entry: closing it steps back through it, js/pick.js)
  // the phone's swipe down from half: back to the previous screen when it is ours, else one level up. go() then settles the sheet
  // where that screen wants it (the first screen and a region at the peek)
  // (a list opened from the same screen, like all spots, is not a step down: go() leaves the sheet as the drag left it, so it is set here)
  let backing = null; // dismiss() went back and waits for the popstate that answers it
  function dismiss(tap) { // tap: a key or a button (back(), below), which leaves the sheet where it is
    if (state.view) { const wt = state.view === 'whereto' && window.WhereTo && WhereTo.stepsBack(); up(); if (isPhone()) sheet.set(wt || level(state.loc) >= 2 ? 'half' : 'peek', { quiet: true }); return; } // (Where to? steps back inside itself first: js/whereto.js)
    if (hDepth() < 1) { up(); return; }
    const was = state.loc, n = hDepth(), b = backing = { late: false, at: Date.now() }; history.back();
    // the popstate is late (else two navigations, and a history that no longer matches the panel). The history has stepped back
    // already: go where it is now, and the popstate that still comes moves nothing (after 5 s it is not waited for). It has not: only
    // settle the sheet, so it never stays mid-drag, and the popstate navigates when it comes. Either way one navigation.
    b.t = setTimeout(() => {
      if (state.loc !== was) return;
      if (hDepth() < n) { b.late = true; if (!(window.Lookback && Lookback.popped(history.state))) go((history.state && history.state.loc) || parseHash(location.hash), { push: false }); setTimeout(() => { if (backing === b) backing = null; }, 5000); }
      else if (!tap) sheet.set('half', { quiet: true });
    }, 600);
  }
  // Escape (and the X on an away map's first screen): back to the screen this one was opened from when that screen is above it (a spot
  // opened from the Bookmarked list on the first screen goes back to the first screen, not up through its section, its place and its
  // city in turn), by the same step back as the swipe down; else one level up (a deep link, a place reached from one beside or below it).
  // A second press while that step back is on its way does nothing (two steps back could leave the app)
  function back() { if (backing && !backing.late && Date.now() - backing.at < 600) return; const h = history.state, f = !state.view && hDepth() > 0 && h.from; if (f && typeof f === 'object' && level(f) < level(state.loc)) dismiss(true); else up(); }
  // phone: frame the selection across the full width, unless a vertex of its shape (or a corner of the capsule inside the shape)
  // would land under the capsule: then frame it again in the column left of the capsule
  // the same for the area switch (top left): a shape that would land under it is framed below it (insetPill)
  let insetClear = false, insetPill = false;
  function fitClear(bb, pad, minW, polys) {
    const fit = () => map.fitView(bb[0], bb[1], bb[2], bb[3], pad, minW); let v = fit();
    if (isPhone() && polys) {
      const under = el => { if (!el || !el.offsetParent) return false; const c = el.getBoundingClientRect(), k = map.W / v.w, x0 = c.left - 6, y0 = c.top - 6, x1 = c.right + 6, y1 = c.bottom + 6;
        if (map.is3d) return polys.some(poly => poly.some(ring => ring.some(([x, y]) => { const [sx, sy] = map.toScreen(x, y, v); return sx > x0 && sx < x1 && sy > y0 && sy < y1; }))) // the 3D map leans: it projects, and ray-casts, for the view asked about
          || [[x0, y0], [x0, y1], [x1, y0], [x1, y1]].some(([sx, sy]) => { const q = map.toMap(sx, sy, v); return Geom.inPolys(polys, q[0], q[1]); });
        return polys.some(poly => poly.some(ring => ring.some(([x, y]) => { const sx = (x - v.x) * k, sy = (y - v.y) * k; return sx > x0 && sx < x1 && sy > y0 && sy < y1; })))
          || [[x0, y0], [x0, y1], [x1, y0], [x1, y1]].some(([sx, sy]) => Geom.inPolys(polys, v.x + sx / k, v.y + sy / k)); };
      if (under($('areas'))) { insetPill = true; v = fit(); }
      if (under(document.querySelector('#ctl .stack'))) { insetClear = true; v = fit(); }
      insetClear = insetPill = false;
    }
    return v;
  }
  const frame = (bb, pad, minW, dur, polys) => map.flyToView(fitClear(bb, pad, minW, polys), dur);
  const regionPolys = r => AWAY.includes(r) ? HOODS.flatMap((h, i) => h.region === r ? window.HPP[i] : []) : null; // an away region is small enough to frame by its shape
  function flyToLoc(dur) {
    const l = state.loc; if (state.view === 'pick' && window.Pick && Pick.reframe()) return; if (state.view === 'whereto' && window.WhereTo && WhereTo.reframe()) return; // the pick card frames its own pick (a sheet settling at its height re-frames)
    if (l.road && Object.hasOwn(state.roads, l.road)) { const r = state.roads[l.road], ph = isPhone(); frame(r.xbox, ph ? 1.2 : 1.35, U * 0.02, dur, r.xy.map(ln => [ln])); return; } // the whole road, clear of the controls
    if (l.spot && state.spots[l.spot]) { const sp = state.spots[l.spot], [x, y] = sp._xy || Geom.proj([sp.lon, sp.lat]); frame([x - .01, y - .01, x + .01, y + .01], 1, U * 0.028, dur, [[[[x, y]]]]); return; }
    if (l.sub) { const s = subByName(l.hood, l.sub); if (s) { const pb = map.hoodBBox(IDX[l.hood]); frame(s.bbox, isPhone() ? 1.3 : 1.5, Math.max(U * 0.03, (s.bbox[2] - s.bbox[0]) * 3, (pb[2] - pb[0]) * .5), dur, (s.rings || []).map(r => [r])); return; } } // keep the parent place in view around a small section
    if (l.hood) { const ph = isPhone(); frame(map.hoodBBox(IDX[l.hood]), ph ? 1.25 : 1.75, U * (ph ? 0.06 : 0.08), dur, window.HPP[IDX[l.hood]]); return; }
    const rp = regionPolys(l.region); if (rp) { map.userMoved = false; frame(map.regionBBox(l.region), 1.06, 0, dur, rp); return; }
    map.flyTo(map.regionBBox(l.region), 1.06, 0, dur); // 'all' is the bay core box, padded like a region
  }
  window.addEventListener('popstate', e => { const b = backing; backing = null; if (b) { clearTimeout(b.t); if (b.late) return; } if (window.Lookback && Lookback.popped(e.state)) return; const l = (e.state && e.state.loc) || parseHash(location.hash); if (e.state && e.state.pick && window.Pick && Pick.restore(l)) return; go(l, { push: false }); }); // (Back onto the Timeline's own entry is the Timeline's; Back or Forward onto the pick card's entry opens the card)

  // ---------- map callbacks ----------
  // a spot's dot opens the spot only from inside its own place (the place, a section or a spot there open), and always for a spot in
  // no place the map knows; anywhere else it stands for its place, so the tap (and the desktop hover) is the one that place gets there
  function dotHit(hit) {
    if (hit.type !== 'spot') return hit; const sp = state.spots[hit.id], i = sp ? IDX[sp.hood] : null;
    if (i == null || state.loc.hood === sp.hood) return hit;
    return { type: 'hood', i, hood: sp.hood, sub: map.hoodPx(i) > 300 ? subIndex(sp.hood, sp.sub) : -1 }; // a section as the place's own hit gives one (map.js hitTest)
  }
  function onTap(hit, sx, sy, downAt) {
    closeLenses();
    if (smallOpen()) { const d = state.draft; if (!d || !(d.name || '').trim() && d.src !== 'pin') { sheetEl.style.pointerEvents = 'none'; setTimeout(() => { sheetEl.style.pointerEvents = ''; }, 350); cancelLog(); } return; } // beside the small add sheet: it closes while nothing is in it, else it stays (the tap's own click must not land on the first screen's rows, sliding by under the finger)
    if (state.placing) { if (hit.type === 'water' || hit.type === 'hood' || hit.type === 'landmark' || hit.type === 'spot' || hit.type === 'road' || hit.type === 'roadpin') placePending(hit.x != null ? [hit.x, hit.y] : map.toMap(sx, sy)); return; }
    if (state.quiz) { if (hit.type === 'hood' && !(downAt < state.quiz.askedAt)) answer(hit.hood); return; } // a tap that went down before this question was shown is not an answer to it
    if (window.Stamps && Stamps.tap(hit)) return; // a stamp on the map (js/stamps.js): only its own places open
    const l = state.loc; hit = dotHit(hit);
    if (hit.type === 'roadpin') { openPinPhoto(hit.id, hit.pid); return; }
    if (hit.type === 'road') { if (roadsOn() && Object.hasOwn(state.roads, hit.id) && l.road !== hit.id) go({ road: hit.id }, { fromMap: true }); return; } // a road is only hit from k 6, close enough to aim at: it opens at once
    if (hit.type === 'spot') { go({ spot: hit.id }, { fromMap: true }); return; }
    if (hit.type === 'landmark') { toast(hit.landmark.name + ' · ' + hit.landmark.hood, 2600); if (l.hood !== hit.hood) go({ hood: hit.hood }, { fromMap: true, fly: false }); return; }
    if (hit.type === 'hood') {
      // phone, zoomed out: a place too small to aim at opens its region first
      if (isPhone() && !l.hood && map.hoodPx(hit.i) < 44 && l.region !== HOODS[hit.i].region) { go({ region: HOODS[hit.i].region }, { fromMap: true }); return; }
      const name = hit.hood, subName = hit.sub >= 0 ? subs(name)[hit.sub].name : null;
      if (l.hood === name) { if (subName && subName !== l.sub) go({ hood: name, sub: subName }, { fromMap: true }); else if (!subName && l.sub) go({ hood: name }, { fromMap: true }); else if (l.spot || l.road) go({ hood: name, sub: l.sub }, { fromMap: true }); else flyToLoc(); return; }
      go(subName && map.hoodPx(hit.i) > 420 ? { hood: name, sub: subName } : { hood: name }, { fromMap: true }); return;
    }
    if (hit.type === 'water') { if (level(l) > 0) up(); }
  }
  function onHover(hit, sx, sy) {
    if (!hit || isPhone()) { map.setHover(-1, -1, null); tip.classList.remove('on'); stage.classList.remove('pointing'); return; }
    const l = state.loc; if (!state.quiz && !state.placing) hit = dotHit(hit);
    if (hit.type === 'spot') { const sp = state.spots[hit.id]; map.setHover(-1, -1, hit.id); showTip(sx, sy, sp.name, (KINDS[sp.kind] || KINDS.other).label + ' · ' + (sp.sub || sp.hood)); stage.classList.add('pointing'); return; }
    if (hit.type === 'landmark') { map.setHover(-1, -1, null); showTip(sx, sy, hit.landmark.name, hit.landmark.hood); stage.classList.add('pointing'); return; }
    if (hit.type === 'road' && roadsOn() && Object.hasOwn(state.roads, hit.id)) { const r = state.roads[hit.id]; map.setHover(-1, -1, null); showTip(sx, sy, r.name, 'Road · ' + Roads.miles(r.len)); stage.classList.add('pointing'); return; }
    if (hit.type === 'roadpin') { map.setHover(-1, -1, null); tip.classList.remove('on'); stage.classList.add('pointing'); return; }
    if (hit.type === 'hood') {
      const i = hit.i, name = hit.hood, s = hit.sub >= 0 ? subs(name)[hit.sub] : null;
      map.setHover(i, hit.sub, null); stage.classList.add('pointing');
      if (state.quiz) { tip.classList.remove('on'); if (!quizMap.pick(i)) { map.setHover(-1, -1, null); stage.classList.remove('pointing'); } return; } // locked on an answer: nothing to point at (but the green place, which is Next after a miss)
      if (s && (l.hood === name || map.hoodPx(i) > 420)) showTip(sx, sy, s.name, name);
      else showTip(sx, sy, name, isDone(i) ? 'Explored ✓' : isWant(i) ? 'Bookmarked spots' : INFO[name].line);
      return;
    }
    map.setHover(-1, -1, null); tip.classList.remove('on'); stage.classList.remove('pointing');
  }
  function showTip(x, y, main, sub) { tip.innerHTML = `${esc(main)}${sub ? `<small>${esc(sub)}</small>` : ''}`; tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.classList.add('on'); }
  let toastTimer = null;
  // when a spot's open details, or the list from photos, reach the bottom edge, where a toast sits, it goes to the top, off their controls
  // (measured in the panel: the sheet may still be sliding up). Again as the details open: the add's own toast is up by then
  function toastPlace() { const r = isPhone() && (det ? panel.querySelector('#sd') : state.view === 'photos' && panel), b = r && r.getBoundingClientRect(), e = panel.getBoundingClientRect().bottom; $('toast').classList.toggle('hi', !!b && b.top < e && b.bottom > e - 76); }
  // action (optional): { label, run } adds one button; the toast is tappable only while it shows one
  function toast(t, ms = 2200, action) {
    const el = $('toast'); el.textContent = t; el.classList.toggle('act', !!action);
    if (ADD_NEW) toastPlace();
    if (action) { const s = document.createElement('span'), b = document.createElement('button'); s.textContent = t; b.type = 'button'; b.textContent = action.label; b.addEventListener('click', () => { el.classList.remove('on'); clearTimeout(toastTimer); action.run(); }); el.replaceChildren(s, b); } // the text in a span, so a long line shrinks and the button never does
    el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), ms);
  }

  // ---------- chrome: the path, lenses and their legend, search ----------
  // the path to where you are, the current item left out (it is the title under it): each crumb opens its level
  function crumbsOf(l) {
    const c = [{ label: AWAY.includes(l.region) ? 'Home' : 'Bay Area', loc: { region: 'all' } }]; // the first screen: the Bay Area, unless the path leads out of it
    if (l.region !== 'all') c.push({ label: REGIONS[l.region].label, loc: { region: l.region } });
    if (l.hood) c.push({ label: l.hood, loc: { hood: l.hood } });
    if (l.sub) c.push({ label: l.sub, loc: { hood: l.hood, sub: l.sub } });
    if (l.spot && state.spots[l.spot]) c.push({ label: state.spots[l.spot].name, loc: { spot: l.spot } });
    if (l.road && Object.hasOwn(state.roads, l.road)) c.push({ label: state.roads[l.road].name, loc: { road: l.road } });
    return c.slice(0, -1);
  }
  // the header's small line, built to fit by measuring: more than three crumbs keep the first and the last two; the kind tag after
  // the path (a spot's kind, a section's star) moves to the panel's .kbody line when it does not fit; then middle crumbs fold into
  // a '…' crumb (it opens the first level it hides); last, the last crumb ends in an ellipsis. Run after every render and resize.
  function fitHead() {
    const eb = head.querySelector('.eyebrow'), P = head._path; if (!eb || !P) return;
    const cr = P.crumbs, body = panel.querySelector('.kbody'), over = () => eb.scrollWidth > eb.clientWidth + 1;
    let idx = cr.length > 3 ? [0, cr.length - 2, cr.length - 1] : cr.map((c, i) => i), tag = !!P.tag;
    const draw = (fold, squeeze) => {
      eb.innerHTML = `<span class="path${squeeze ? ' squeeze' : ''}">${idx.map((i, j) => (j ? '<span class="sep" aria-hidden="true">›</span>' : '') + (fold && j === 1 ? `<button type="button" class="fold" data-crumb="1" aria-label="${esc(cr[1].label)}"><span>…</span></button>` : `<button type="button" data-crumb="${i}"><span>${esc(cr[i].label)}</span></button>`)).join('')}</span>${tag ? `<span class="ktag"><span class="sep" aria-hidden="true">·</span>${P.tag}</span>` : ''}`;
    };
    draw(false);
    if (over() && tag) { tag = false; draw(false); }
    if (over() && idx.length > 2) { idx = [idx[0], idx[1], idx[idx.length - 1]]; draw(true); } // Bay Area › … › the parent
    if (over()) draw(idx.length > 2, true);
    if (body) body.hidden = tag || !P.tag;
    eb.querySelectorAll('[data-crumb]').forEach(b => b.addEventListener('click', () => go(cr[+b.dataset.crumb].loc, { tap: true })));
  }
  const lensesEl = $('lenses'), lensBtn = $('lens-btn');
  function swatches(lens) { if (lens === 'vibe') return Object.values(VIBES).map(v => `<i style="--c:var(--${v.cls})"></i>`).join(''); if (lens === 'fog') return [1, 2, 3, 4, 5].map(n => `<i style="--c:var(--fog${n})"></i>`).join(''); if (lens === 'elev') return [1, 2, 3, 4, 5].map(n => `<i style="--c:var(--hill${n})"></i>`).join(''); return `<i style="--c:var(--accent)"></i><i style="--c:var(--grey-fill)"></i>`; }
  // the layers menu: the four lenses, and under them the legend of the one in use (the map has no legend of its own)
  function renderLenses() { lensesEl.innerHTML = Object.entries(LENSES).map(([k, v]) => `<button type="button" data-lens="${k}" aria-pressed="${state.lens === k}"><span><b>${v.label}</b><small>${v.sub}</small></span><span class="sw">${swatches(k)}</span></button>`).join('') + '<div class="lgd" id="legend"></div>'
    + `<label class="switch bmonly"><span class="bmi">${ICON.bookmark}</span><span><b>Bookmarked only</b><small>Only bookmarked spots, and the places they are in</small></span><input type="checkbox" id="bm-only" ${state.bmOnly ? 'checked' : ''}></label>`;
    lensesEl.querySelectorAll('[data-lens]').forEach(b => b.addEventListener('click', () => { setLens(b.dataset.lens); closeLenses(); }));
    lensesEl.querySelector('#bm-only').addEventListener('change', e => setBmOnly(e.target.checked)); lensBtn.classList.toggle('filtering', !!state.bmOnly); renderLegend(); }
  // the map filter: only bookmarked spots, the places without one veiled. While on, the layers button carries a dot
  function setBmOnly(on) { state.bmOnly = !!on; savePrefs(); const cb = $('bm-only'); if (cb) cb.checked = state.bmOnly; lensBtn.classList.toggle('filtering', state.bmOnly); map.invalidate(); map.redraw(); if (state.bmOnly && !bmHoods.size) toast('Nothing bookmarked yet. Open a spot and tap the bookmark.', 3600); }
  function setLens(k) { state.lens = k; savePrefs(); renderLenses(); recolor(true); }
  function renderLegend() {
    const el = $('legend'), k = state.lens; if (!el) return;
    if (state.quiz) { el.innerHTML = ''; return; }
    if (k === 'vibe') el.innerHTML = AWAY.includes(state.loc.region) && HOODS.some(h => h.region === state.loc.region && INFO[h.name].tone) ? HOODS.filter(h => h.region === state.loc.region).map(h => `<span><i style="--c:var(--${toneOf(h.name)})"></i>${esc(h.name)}</span>`).join('') // a region of toned places: the legend names them
      : Object.values(VIBES).map(v => `<span><i style="--c:var(--${v.cls})"></i>${v.label}</span>`).join('');
    else if (k === 'fog') el.innerHTML = `<span>Sunny</span><span class="ramp">${swatches('fog')}</span><span>Always foggy</span>`;
    else if (k === 'elev') { const r = state.loc.region, low = REGIONS[r] && REGIONS[r].low; el.innerHTML = `<span>${low ? esc(low.label) : 'Sea level'}</span><span class="ramp">${swatches('elev')}</span><span>${ft(AREA_MAX[areaKey(r)]).toLocaleString()} ft</span>`; }
    else el.innerHTML = `<span><i style="--c:var(--accent)"></i>Explored</span><span><i style="--c:var(--grey-fill)"></i>Everywhere else</span>`;
    el.setAttribute('aria-label', 'Legend: ' + LENSES[k].label);
  }
  function closeLenses() { lensesEl.classList.remove('on'); lensBtn.setAttribute('aria-expanded', 'false'); lensBtn.closest('.ctl').classList.remove('lensing'); }
  lensBtn.addEventListener('click', e => { e.stopPropagation(); const on = !lensesEl.classList.contains('on'); lensesEl.classList.toggle('on', on); lensBtn.setAttribute('aria-expanded', String(on)); lensBtn.closest('.ctl').classList.toggle('lensing', on); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#lenses, #lens-btn')) closeLenses(); if (!e.target.closest('#areas, #areas-menu')) openAreas(false); });
  $('zoom-in').addEventListener('click', () => map.zoom(1 / 1.6)); $('zoom-out').addEventListener('click', () => map.zoom(1.6));
  document.addEventListener('keydown', e => { if (dialogOpen()) return; if (e.key === 'Escape' && areasOpen()) { openAreas(false, true); return; } if (e.target.matches('input, textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; } if (e.key === 'Escape') { if (state.view || level(state.loc) > 0) back(); } else if (e.key === '+' || e.key === '=') map.zoom(1 / 1.6); else if (e.key === '-') map.zoom(1.6); });
  const q = $('q');
  q.addEventListener('input', () => { state.query = q.value.trim().toLowerCase(); q.classList.toggle('has', !!q.value); if (state.query) { $('addfab').hidden = true; renderSearch(); } else { dropMore(); townAsk = ''; if (shownSearch && window.Motion && document.activeElement !== q) Motion.arm('up'); render(); if (isPhone() && document.activeElement !== q) endSearch('peek'); } }); // (results in the panel: the "+" goes, as in render; text deleted with the field still focused: the empty search; cleared by its x with no focus, the field pinned over the results: no blur will come to end search mode)
  // Enter: the first result, as before; with none, the explicit place search (js/places.js: Nominatim when Photon is down), as the
  // log form does. A "More places" row only when nothing local matched (a folded stop is no row)
  q.addEventListener('keydown', e => { if (e.key !== 'Enter' || !state.query) return; const first = panel.querySelector('[data-first]') || panel.querySelector('#more li:not([hidden]) > [data-more]') || panel.querySelector('#more [data-more]'); if (first) first.click(); else if (searchCtx && searchCtx.term.length >= 2 && !searchCtx.only && !searchCtx.link) { askMore(searchCtx, true); fillMore(); } });
  const emptyOk = () => !state.quiz && !state.placing && state.view !== 'log' && state.view !== 'roadedit'; // the empty search may take the panel
  // phone search mode: the card stays pinned and the sheet opens to full right under it, so results sit above the keyboard
  function endSearch(d) { document.documentElement.classList.remove('searching'); if (isPhone()) sheet.set(d || sheet.detent, { quiet: true }); } // (no d: the same detent again, at the heights out of search, e.g. the keyboard's height given back; quiet, so onChange does not come back here)
  q.addEventListener('focus', () => { openAreas(false); if (isPhone()) { document.documentElement.classList.add('searching'); sheet.set('full', { quiet: true }); } if (state.query || emptyOk()) renderSearch(); }); // with no text: the empty search (Bookmarked, Lately), never over the log form, a pin drop, the road editor or the quiz
  // left with no text: search mode ends and the empty search goes, unless the blur came from a press on the panel (a row's tap, whose
  // click is still to come and navigates; a press on its empty paper keeps the list up)
  let emptyOn = false, pressAt = -1e9; // emptyOn: the empty search is in the panel
  panel.addEventListener('pointerdown', () => { pressAt = performance.now(); }, true);
  q.addEventListener('blur', () => { if (q.value) return; setTimeout(() => { if (document.activeElement === q || state.query || performance.now() - pressAt < 800 || panel.contains(document.activeElement)) return; if (isPhone() && document.documentElement.classList.contains('searching')) endSearch('peek'); if (emptyOn) { emptyOn = false; render(); } }, 0); });

  // ---------- head + panel ----------
  // o: { eyebrow (text) or path: { crumbs, tag } (the tappable path, fitted by fitHead), title, tools, back, onBack, badge (news by others: a count beside the title, the only sign of it at the phone's peek), tally (the first
  // screen: [[n, label, spoken]] shown as three counts on the title's row, with no small line above it), compact (the title is for
  // assistive tech only) }
  // The header has one way out and no back arrow: the X that ends its tools. On a place, a spot or a road it goes straight back to the
  // first screen of the map in play (the Bay Area's; an away map's own), and the path above the name is the way to a level between; on
  // a screen that says how it closes (onBack: a list, Settings, a form, search, the quiz, a page opened from another) it closes that
  // screen, back to the one under it; on an away map's first screen it goes back to the Bay Area. x: false: no X (the phone's quiz
  // has its Quit in words); x: 'Cancel': the way out as that word, not an X (search, whose field has an X of its own to clear it)
  const homeOf = l => { if (AWAY.includes(l.region)) return l.region; const sp = !l.hood && (l.spot && state.spots[l.spot] || l.road && state.roads[l.road]), b = sp && boxAt(sp.lon, sp.lat); return b ? areaRegion(b.area) : 'all'; }; // a spot in no place: the map its point is on
  const showX = () => !state.query && !emptyOn && !state.quiz && !state.placing && state.view !== 'log' && state.view !== 'roadedit' && (!!state.view || !!state.loc.hood || !!state.loc.spot || !!state.loc.road || state.loc.region !== homeOf(state.loc));
  const toFirst = () => go({ region: homeOf(state.loc) }, { sheet: isPhone() ? 'peek' : undefined }); // a new history entry: Back returns to where the X was tapped
  function setHead(o) {
    if (window.FromPhotos) FromPhotos.away(); // any screen but its list: js/fromphotos.js lets go of its thumbnails and observer
    head._path = o.path || null;
    const shut = o.x === false ? null : o.onBack ? typeof o.x === 'string' ? { id: 'shut-word', label: o.x, icon: esc(o.x), run: o.onBack } : { id: 'shut', label: 'Close', run: o.onBack } : showX() ? { id: 'home', label: 'Back to the map', run: toFirst } : o.back !== false ? { id: 'shut', label: 'Back', run: back } : null;
    o = Object.assign({}, o, { tools: (o.tools || []).concat(shut ? [Object.assign({ icon: ICON.x }, shut)] : []) });
    const tally = o.tally ? `<div class="tally">${o.tally.map((t, i) => `<button type="button" data-tally="${i}" aria-label="${esc(t[2])}"><b>${t[0].toLocaleString('en-US')}</b><small>${t[1]}</small></button>`).join('')}</div>` : ''; // each count opens its list (t[3])
    head.innerHTML = `<div class="ttl">${o.tally ? '' : `<p class="eyebrow">${o.path ? '' : (o.dot ? `<i style="--c:${o.dot}"></i>` : '') + (o.eyebrow || '')}</p>`}<h2${o.compact ? ' class="sr"' : ''}>${o.title}${o.act ? ` <button type="button" class="hact ${o.act.cls || ''}" data-hact aria-label="${esc(o.act.label)}" title="${esc(o.act.label)}"${o.act.pressed != null ? ` aria-pressed="${!!o.act.pressed}"` : ''}${o.act.off ? ' disabled' : ''}>${o.act.html}</button>` : ''}</h2>${o.badge ? `<span class="newsb"><span aria-hidden="true">${esc(o.badge)}</span><span class="sr">${esc(o.badge)} new</span></span>` : ''}</div>${tally}<div class="tools">${o.tools.map(t => `<button type="button" data-tool="${t.id}" title="${esc(t.label)}" aria-label="${esc(t.label)}">${t.icon}</button>`).join('')}</div>`;
    head.classList.toggle('compact', !!o.compact); head.classList.toggle('first', !!o.tally);
    o.tools.forEach(t => head.querySelector(`[data-tool="${t.id}"]`).addEventListener('click', t.run));
    if (o.tally) head.querySelectorAll('[data-tally]').forEach(b => b.addEventListener('click', o.tally[+b.dataset.tally][3]));
    if (o.act) head.querySelector('[data-hact]').addEventListener('click', o.act.run); // o.act: one action beside the name (Add a spot on a place, the bookmark on a spot)
  }
  let headH = 0;
  // the map chip on the map: the area you are on. A tap opens a menu of every area (the Bay Area, then each away region) with how
  // much of it is walked; a row opens that area's first screen. The menu is #areas-menu, beside the chip, so it is never measured as
  // the chip (insets, label occluders). It closes on a tap outside, Escape (back to the chip), a map drag, search and the full sheet
  const areasEl = $('areas'), amenu = $('areas-menu'), AREAS = ['bay'].concat(AWAY);
  const areaLabel = a => REGIONS[a === 'bay' ? 'all' : a].label, areaRegion = a => a === 'bay' ? 'all' : a;
  const areaWalked = a => HOODS.reduce((s, h, i) => areaKey(h.region) === a ? [s[0] + (isDone(i) ? 1 : 0), s[1] + 1] : s, [0, 0]);
  const areaLine = a => { const [n, t] = areaWalked(a), tag = a !== 'bay' && REGIONS[a].tag; return (tag ? tag + ' · ' : '') + `${n} of ${t} walked`; };
  const areasOpen = () => !!amenu && !amenu.hidden;
  let amenuHtml = '';
  function renderAreas() {
    if (!areasEl || !AWAY.length) return; const cur = areaKey(state.loc.region);
    if (areasEl.dataset.cur !== cur) { areasEl.dataset.cur = cur; areasEl.innerHTML = `<button type="button" aria-haspopup="true" aria-expanded="${areasOpen()}" aria-controls="areas-menu">${esc(areaLabel(cur))}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5l3.5 3.5 3.5-3.5"/></svg></button>`; }
    if (!areasOpen()) return;
    // live counts: a walk elsewhere re-renders, and an unchanged menu is left alone (the focus stays on its row)
    const html = `<ul class="rows">${AREAS.map(a => `<li><button type="button" class="row" data-area="${a}"${a === cur ? ' aria-current="true"' : ''}><span class="ic ${areaWalked(a)[0] ? 'flag' : 'none'}"></span><span class="nm">${esc(areaLabel(a))}<small>${esc(areaLine(a))}</small></span><span class="rt">${a === cur ? '<svg viewBox="0 0 14 14" role="img" aria-label="Current map"><path d="M2.5 7.5l3 3 6-7"/></svg>' : ''}</span></button></li>`).join('')}</ul>`;
    if (html !== amenuHtml) { amenuHtml = html; amenu.innerHTML = html; }
  }
  function openAreas(on, focus) {
    if (!amenu || on === areasOpen()) return; amenu.hidden = !on; const b = areasEl.querySelector('button'); if (b) b.setAttribute('aria-expanded', String(on));
    if (on) renderAreas(); else if (focus && b) b.focus();
  }
  if (areasEl) areasEl.addEventListener('click', e => { if (e.target.closest('button')) openAreas(!areasOpen()); });
  if (amenu) amenu.addEventListener('click', e => { const b = e.target.closest('[data-area]'); if (!b) return; const kb = e.detail === 0; openAreas(false); go({ region: areaRegion(b.dataset.area) }, { tap: true }); if (kb) { const c = areasEl.querySelector('button'); if (c) c.focus(); } }); // chosen by keyboard: the focus goes back to the chip
  new MutationObserver(() => { const c = document.documentElement.classList; if (c.contains('searching') || (isPhone() && c.contains('sheet-full'))) openAreas(false); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); // search or the full sheet hides the chip
  // the "+" on the map: the add-a-spot form with no place chosen (where you stand, a search or a pin)
  $('addfab').addEventListener('click', () => startLog({}));
  function render() {
    addSlide();
    if (det && (state.view || state.loc.spot !== det.id)) dropDet();
    if (ra && state.view !== 'rankall') { clearTimeout(ra.t); ra = rk = null; } // rank all, left
    if (rk && rk.seen && !ra && (state.view || state.loc.spot !== rk.id)) rk = null;
    let fresh = true; reflag(); renderLegend(); renderAreas(); $('settings-btn').setAttribute('aria-pressed', String(state.view === 'settings'));
    // the "+" shows on a map's first screen only (a place has its own Add a spot), never in search, the quiz or the form, and only when the log can be written
    const l0 = state.loc; $('addfab').hidden = !(state.canWrite && !state.query && !state.quiz && !state.view && !state.placing && !l0.hood && !l0.spot && (l0.region === 'all' || AWAY.includes(l0.region)));
    if (state.query || (document.activeElement === q && !q.value.trim() && emptyOk())) { renderSearch(); fresh = false; } // (the results screen's own entrance is searchIn's: a navigation behind it replays nothing; the field focused with no text: the empty search)
    else if (state.quiz) { shownSearch = false; emptyOn = false; renderQuiz(); }
    else {
      const l = state.loc, v = state.view; shownSearch = false; emptyOn = false;
      if (!l.spot && !l.road) stamped = null; // back on this spot later, the stamp lands again
      if (v !== 'log' && logNear) dropLogNear(true); // the form left (its lookup in flight stops; one that landed is kept while its draft is)
      if (v === 'log') renderLogForm(); else if (v === 'roadedit') fresh = renderRoadEdit(); else if (v === 'spots') renderSpots(); else if (v === 'rank' && (l.spot || lv.l) && ADD_NEW) renderRank(l.spot); else if (v === 'rankall' && ADD_NEW) renderRankAll(); else if (v === 'hoods') renderHoods(); else if (v === 'settings') renderSettings(); else if (window.Lookback && Lookback.view(v)) {} else if (window.Pick && Pick.view(v)) {} else if (window.WhereTo && WhereTo.view(v)) {} else if (window.Stamps && Stamps.view(v)) {} else if (window.FromPhotos && FromPhotos.view(v)) {} else if (window.Trash && Trash.view(v)) {} else if (l.road) fresh = renderRoad(l.road); else if (l.spot) fresh = renderSpot(l.spot); else if (l.sub) fresh = renderSub(l.hood, l.sub); else if (l.hood) renderHood(l.hood); else renderHome();
      if (fresh !== false) { wire(panel); if (window.Photos) Photos.mount(panel); } // fresh false: the panel was left as it was, listeners and all
      if (!v && level(l) >= 2) streetSoon();
    }
    streetOff(); fitHead();
    // the peek is the header's height: when that changes (the first screen's one-row header, a two-line title) the peek follows
    const hh = head.offsetHeight; if (hh !== headH) { headH = hh; if (isPhone() && sheet.detent === 'peek') sheet.set('peek', { quiet: true }); }
    if (window.Motion) Motion.take(fresh); // a navigation's entrance (armed by go()), never a refresh's
  }
  function wire(root) {
    root.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(JSON.parse(b.dataset.go), { tap: true })));
    root.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { if (b.hasAttribute('data-bm')) state.spotFilter = { status: 'bm' }; go(state.loc, { view: b.dataset.view, fly: false, replace: true, sheet: isPhone() ? 'full' : undefined }); }));
  }
  const rowSub = (hood, s, j) => { const n = Object.values(state.spots).filter(sp => sp.hood === hood && sp.sub === s.name).length; return `<li><button type="button" class="row" data-go='${attr({ hood, sub: s.name })}'>${s.star ? '<span class="ic starb" aria-label="Starred"></span>' : `<span class="ic sq" style="--c:${colorFor(IDX[hood])};opacity:${[1, .75, .5][j % 3]}"></span>`}<span class="nm">${esc(s.name)}<small>${s.star ? `<span class="why">${esc(s.star)}</span> · ` : ''}${esc(s.line)}</small></span><span class="rt">${n ? n + (n === 1 ? ' spot' : ' spots') : ''}<span class="chev"></span></span></button></li>`; };
  const rowSpot = (id, withPlace) => { const sp = state.spots[id], k = KINDS[sp.kind] || KINDS.other; const meta = [kindLabel(sp), withPlace ? (sp.sub || sp.hood) : sp.sub, sp.note].filter(Boolean).join(' · '); const rt = sp.status === 'want' ? 'not been yet' : (sp.rating > 0 ? '★'.repeat(Math.max(1, Math.min(5, Math.round(sp.rating) || 1))) : niceDate(sp.at)); return `<li><button type="button" class="row" data-go='${attr({ spot: id })}'><span class="ic" style="--c:${k.c};${sp.status === 'want' ? 'background:transparent;box-shadow:0 0 0 2px ' + k.c + ' inset' : ''}"></span><span class="nm">${esc(sp.name)}${isBm(sp) ? '<span class="bmk" role="img" aria-label="Bookmarked"></span>' : ''}<small>${esc(meta)}</small></span><span class="rt">${esc(rt)}</span></button></li>`; };
  const spotsIn = (hood, sub) => Object.keys(state.spots).filter(id => state.spots[id].hood === hood && (!sub || state.spots[id].sub === sub)).sort((a, b) => (state.spots[a].at < state.spots[b].at ? 1 : -1));
  // ---- Google Maps: a text query lands on the real place; a pinned, GPS or approximate spot keeps its coordinates
  // (a made-up name resolves to the wrong place). From place search, `where` is 'street · district · city'; the
  // district is unreliable, so only a street that starts with a number and the last part (the city) are used.
  const isSF = hood => IDX[hood] != null && HOODS[IDX[hood]].region === 'sf';
  // the region a query is about: the place's, or for a spot outside every place, the area its coordinates are in. Its state ends the
  // query; an away region also names the city (its places are stretches of the Strip, which no map service knows as towns)
  const regOf = (hood, sp) => REGIONS[IDX[hood] != null ? HOODS[IDX[hood]].region : sp && okLL(sp.lat, sp.lon) ? (boxAt(sp.lon, sp.lat) || {}).area : null] || {};
  const stOf = (hood, sp) => regOf(hood, sp).st || 'CA';
  const joinQ = parts => parts.filter((p, i, a) => p && a.indexOf(p) === i).join(', ');
  function spotQuery(sp) {
    if (sp.src !== 'search' || !sp.name) return `${sp.lat},${sp.lon}`;
    const parts = String(sp.where || '').split(' · ').map(s => s.trim()).filter(Boolean), sf = isSF(sp.hood);
    const street = /^\d/.test(parts[0] || '') ? parts[0] : null, city = regOf(sp.hood, sp).city || (parts.length > 1 ? parts[parts.length - 1] : sf ? 'San Francisco' : sp.hood);
    return joinQ([sp.name, street || (sf ? sp.hood : null), city, stOf(sp.hood, sp)]);
  }
  const areaQuery = (hood, sub) => { const city = regOf(hood).city; return city ? joinQ([sub || hood, city, stOf(hood)]) : joinQ([sub, hood, isSF(hood) ? 'San Francisco' : null, stOf(hood)]); };
  const mapsLink = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  // Apple Maps, in the legacy URL format every iOS and macOS version opens: q searches near sll; ll with q drops a labelled pin
  const appleLink = (q, o = {}) => 'https://maps.apple.com/?' + (o.ll ? `ll=${o.ll}&q=${encodeURIComponent(q)}` : `q=${encodeURIComponent(q)}${o.sll ? '&sll=' + o.sll : ''}`) + (o.z ? '&z=' + o.z : '');
  const APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent); // iPadOS reports itself as a Mac
  const ll = (lat, lon) => `${+(+lat).toFixed(5)},${+(+lon).toFixed(5)}`;
  const spotApple = sp => sp.src === 'search' && sp.name ? appleLink(spotQuery(sp), { sll: ll(sp.lat, sp.lon), z: 17 }) : appleLink(sp.name || ll(sp.lat, sp.lon), { ll: ll(sp.lat, sp.lon), z: 17 });
  function areaApple(hood, sub) { const s = sub && subByName(hood, sub), h = HOODS[IDX[hood]], c = s ? [s.lon, s.lat] : h ? Geom.unproj(h.cx, h.cy) : null; return appleLink(areaQuery(hood, sub), c ? { sll: ll(c[1], c[0]) } : {}); }
  const tapLink = (q, apple) => APPLE ? apple : mapsLink(q); // where a tap on the phone preview goes
  // the map buttons, a pair under the preview: Apple Maps first on Apple devices, otherwise the one Google button
  const extBtn = (href, label) => `<a class="btn sm" href="${esc(href)}" target="_blank" rel="noopener">${label}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L16 8M9 8h7v7"/></svg></a>`;
  const mapBtns = (q, apple) => `<div class="mapbtns">${APPLE ? extBtn(apple, 'Apple Maps') + extBtn(mapsLink(q), 'Google Maps') : extBtn(mapsLink(q), 'Open in Maps')}</div>`;
  // the street-map preview (js/streetmap.js). Not inside the Claude artifact, whose host blocks third-party content
  const streetOK = () => (state.store === 'sync' || state.store === 'local') && !(window.claude && window.claude.use);
  const streetMap = v => streetOK() && window.StreetMap ? `<h3>Street map</h3>${StreetMap.box(v)}` : '';
  // the street map is made only when its box is on screen (a third of it at least: on the phone the sheet at its low stops does not show
  // it) and the map has rested 500 ms (no finger, no flight, nothing animating: mapBusyT, and the 3D map's own restMs); until then the box
  // shows its land-coloured placeholder with the pin. A gesture or flight meanwhile starts the wait again; leaving the place first never
  // makes it. A re-render with no fly (a sync echo, a save) of the view already drawn mounts at once, so it stays drawn without a blink
  // (fingerOn counts as off once the map itself says it rests, or 5 s after the last move or touch: a finger the map kept by mistake never blocks it for ever)
  let mapBusyT = 0, fingerOn = false, fingerT = 0, streetW = null; const streetOff = () => { if (streetW && !panel.querySelector('.mapprev')) streetW.stop(); }; // (a panel painted without a box: its watcher goes)
  function streetGate(v) {
    if (streetW) streetW.stop(); const el = panel.querySelector('.hero .mapprev') || panel.querySelector('.mapprev'); if (!el || el.dataset.key !== v.key || !window.StreetMap) return;
    if (!goFly && !flyQ.length && StreetMap.shown === v.key) { StreetMap.mount(el, v); return; }
    const t0 = performance.now(); let seen = false, tm = 0, io = null;
    const w = streetW = { stop() { clearTimeout(tm); if (io) io.disconnect(); if (streetW === w) streetW = null; } };
    const check = () => { clearTimeout(tm); if (streetW !== w) return; if (!el.isConnected) return w.stop(); if (!seen) return;
      const fOn = fingerOn && !(map.restMs && map.restMs() >= 500) && performance.now() - fingerT < 5000, rest = fOn ? 0 : Math.min(performance.now() - Math.max(mapBusyT, t0), map.restMs ? map.restMs() : Infinity); if (rest < 500) { tm = setTimeout(check, 520 - rest); return; }
      w.stop(); StreetMap.mount(el, v); };
    if (!window.IntersectionObserver) { seen = true; check(); return; } // (no IntersectionObserver: as if the box were on screen)
    io = new IntersectionObserver(es => { seen = es[es.length - 1].intersectionRatio >= 0.33; check(); }, { threshold: [0, 0.33, 0.66, 1] }); io.observe(el);
  }
  const mountStreet = v => streetGate(v);
  // the camera has been still for three frames (or 2.5 s passed): the fly is over
  const flyQ = [];
  function afterFly(fn) {
    flyQ.push(fn); if (flyQ.length > 1) return;
    let last = '', still = 0; const t0 = performance.now();
    const tick = () => { const c = map.cam, k = c.x + ',' + c.y + ',' + c.w, t = performance.now(); still = k === last ? still + 1 : 0; last = k; if ((still >= 3 && t - t0 > 90) || t - t0 > 2500) flyQ.splice(0).forEach(f => f()); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  // the street-map library (about 376 KB) is not loaded at boot: the first place, section or spot asks for its download (not its parse: that
  // waits for the street map itself, streetGate), once its fly is over, so neither shares the main thread with the camera or a first photo
  let streetAsked = false;
  function streetSoon() { if (streetAsked || !window.StreetMap || !streetOK()) return; streetAsked = true; afterFly(() => StreetMap.preload(true)); }
  const okLL = (lat, lon) => typeof lat === 'number' && typeof lon === 'number' && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180; // a log is anyone's to write: a spot without real coordinates gets no map and no dot
  const spotDots = skip => Object.keys(state.spots).filter(id => id !== skip && okLL(state.spots[id].lat, state.spots[id].lon)).map(id => { const s = state.spots[id]; return [s.lon, s.lat, KINDS[s.kind] ? s.kind : 'other']; });
  // a re-render (sync echo, a save) that would write the same HTML leaves the panel alone, so the street map stays as drawn
  let painted = null;
  // keep: a page with no street map (a road) is left alone the same way, its first element standing in for the map
  function paint(html, keep) { if (painted && painted.html === html && panel.contains(painted.el)) return false; panel.innerHTML = html; const el = panel.querySelector('.mapprev') || (keep ? panel.firstElementChild : null); painted = el ? { html, el } : null; return true; }
  // ---- photos (hosted shared log only): owner keys are Firebase-safe (no . $ # [ ] / or control characters)
  const okey = s => String(s).replace(/[.$#[\]/\x00-\x1f\x7f]/g, '_');
  const ownerKey = { spot: id => okey(id), place: hood => okey('h-' + slug(hood)), section: (hood, sub) => okey('h-' + slug(hood) + '--' + slug(sub)), road: id => okey('r-' + id) }; // a road's photos may number 24 (js/photos.js)
  // the photo hero at the top of a spot, section or place; o: { c, e, badge, extras, art } (see js/photos.js). Without shared photos
  // (a local log, the artifact) it is the same coloured cover with the emoji, purely decorative, so every mode looks alike.
  const hero = (owner, label, o) => !window.Photos ? '' : state.store === 'sync' ? Photos.block(owner, label, state.canWrite, o) : Photos.cover(o);
  const spotSrc = id => ({ owner: ownerKey.spot(id), label: state.spots[id].name });
  const foldSrc = id => alsoOf(id).map(o => ({ owner: ownerKey.spot(o), label: state.spots[id].name })); // the photos of the entries folded into it
  const spotSrcs = id => [spotSrc(id)].concat(foldSrc(id));
  // the page of the place a photo is from, for the chip that names it on a hero and in the viewer (js/photos.js `source`): a spot's (for an entry
  // folded into another, that one's) or a section's. null when there is none, or it is the page in view (a folded entry's photos on its own spot)
  const srcPage = owner => {
    let l = null;
    for (const id in state.spots) if (ownerKey.spot(id) === owner || alsoOf(id).some(o => ownerKey.spot(o) === owner)) { l = { spot: id }; break; }
    const c = state.loc, h = c.hood; // a section's photos show only on its own place's page: no other place's sections are looked through
    if (!l && h) subs(h).some(s => ownerKey.section(h, s.name) === owner && (l = { hood: h, sub: s.name }));
    if (!l) return null;
    const here = !state.view && !c.road && (l.spot ? l.spot === c.spot : !c.spot && l.sub === c.sub); // (by the spot alone: the place in state.loc may be a sync behind)
    return here ? null : () => go(l, { tap: true });
  };
  const vibeLook = hood => { const v = INFO[hood].vibe; return { c: `var(--${toneOf(hood)})`, e: VIBE_E[v] || '📍' }; };
  let stamped = null; // the spot (and status) whose stamp last landed: it thunks once per spot, not on every re-render

  // ---- home: Bay Area or a region ----
  const doneCount = (r = state.loc.region) => HOODS.reduce((s, h, i) => s + (inRegion(i, r) && isDone(i) ? 1 : 0), 0);
  const climbedFt = (r = state.loc.region) => HOODS.reduce((s, h, i) => s + (inRegion(i, r) && isDone(i) ? ft(h.max) : 0), 0);
  const areaPct = (r = state.loc.region) => { let a = 0, t = 0; HOODS.forEach((h, i) => { if (inRegion(i, r)) { t += h.cells; if (isDone(i)) a += h.cells; } }); return t ? a / t : 0; };
  function renderHome() {
    const r = state.loc.region, n = doneCount(), total = REGION_N[r], next = window.Stamps ? Stamps.next(r) : ''; // the stamps (js/stamps.js): the next one for the lead line, the grid at the end
    const news = r === 'all' ? state.news.length : 0;
    const recent = Object.keys(state.spots).filter(id => IDX[state.spots[id].hood] != null && inRegion(IDX[state.spots[id].hood])).sort((a, b) => (state.spots[a].at < state.spots[b].at ? 1 : -1));
    const entries = NAMES.filter(x => inRegion(IDX[x]) && flagOf(x)).sort((a, b) => String(flagOf(b).at ?? '').localeCompare(String(flagOf(a).at ?? '')) || a.localeCompare(b));
    const bmList = recent.filter(id => isBm(state.spots[id]));
    // the first screen of the map in play (the Bay Area's, an away map's own): the title and, on its row, the panel's own three counts:
    // neighborhoods explored (the progress below), spots (the Spots list below) and bookmarked (the Bookmarked spots below)
    if (r === 'all' || AWAY.includes(r)) {
      const w = bmList.length, sp = recent.length;
      setHead({ back: r !== 'all', title: r === 'all' ? 'Seven by Seven<em>.</em>' : esc(REGIONS[r].label), badge: news ? String(news) : '', tally: [[n, 'Neighborhoods', `${n} ${n === 1 ? 'neighborhood' : 'neighborhoods'} explored: see them`, () => openList('hoods')], [sp, 'Spots', `${sp} ${sp === 1 ? 'spot' : 'spots'}: see them`, () => openList('spots', {})], [w, 'Bookmarked', `${w} bookmarked: see them`, () => openList('spots', { status: 'bm' })]] });
    } else setHead({ path: { crumbs: crumbsOf(state.loc) }, title: REGIONS[r].label });
    const active = state.filters.size > 0, hits = active ? NAMES.filter(x => matches(IDX[x])) : [];
    const first = r === 'all' || AWAY.includes(r); // the first screen of a map: its counts open the lists (Neighborhoods, Spots, Bookmarked), so it carries none of its own
    const places = r === 'all'
      ? Object.keys(REGIONS).filter(k => k !== 'all').map(k => `<li><button type="button" class="row" data-go='${attr({ region: k })}'><span class="ic ${doneCount(k) === REGION_N[k] ? 'flag' : doneCount(k) ? 'sq' : 'none'}" style="--c:var(--accent)"></span><span class="nm">${REGIONS[k].label}</span><span class="rt">${doneCount(k)} of ${REGION_N[k]}<span class="chev"></span></span></button></li>`).join('')
      : (REGIONS[r].ordered ? HOODS.filter(h => h.region === r).map(h => h.name) : NAMES.filter(x => inRegion(IDX[x]))).map(x => `<li><button type="button" class="row" data-go='${attr({ hood: x })}'><span class="ic ${isDone(IDX[x]) ? 'flag' : isWant(IDX[x]) ? 'star' : 'none'}"></span><span class="nm">${esc(x)}${starOf(x) ? '<span class="st" role="img" aria-label="Starred"></span>' : ''}</span><span class="rt">${ft(HOODS[IDX[x]].max).toLocaleString()} ft</span></button></li>`).join('');
    // the phone puts the tappable list right under the progress bar, so the half sheet shows rows, not instructions
    const progress = `<div class="progress"><div class="bar"><i style="width:${(n / total * 100).toFixed(1)}%"></i></div><small>${n === 0 ? (state.store === 'sync' && !Object.keys(state.spots).length ? 'Nothing walked yet · <button type="button" class="act" id="join-log-hint">Already have a log? Join it</button>' : 'Nothing walked yet') : `<b>${n}</b> of ${total} walked · ${Math.round(areaPct() * 100)}% by area · ${climbedFt().toLocaleString()} ft climbed`}</small></div>`;
    const lead = `<p class="lead">${n === 0 ? `Tap a place on the map${r === 'all' ? '' : `, or pick one ${isPhone() ? 'above' : 'below'}`}. Log a spot there and it gets a flag.` : n === total ? `All ${total}. You have been all over ${REGIONS[r].the}.` : `${total - n} to go.${next ? ' ' + next : ''}`}</p>`;
    // the actions: icon, title, one muted line and a chevron each (Timeline only on the Bay Area's first screen); Find by mood names the chosen moods
    const acts = [r === 'all' && window.Lookback && ['timeline', 'data-view="timeline"', 'Timeline', 'your year, day by day'], ['suggest', 'id="surprise"', 'Suggest a place', 'one pick for now'], ['quiz', 'id="quiz"', 'Quiz me', 'name ten places'], ['mood', `data-mood-toggle aria-expanded="${active}"`, 'Find by mood', active ? MOODS.filter(t => state.filters.has(t)).join(', ') : 'sunny, quiet, food…'], window.WhereTo && WhereTo.act()].filter(Boolean); // Where to? (js/whereto.js): only with bookmarked spots on this map
    const links = `<ul class="rows qlist acts${acts.length === 3 ? ' three' : ''}">${acts.map(([k, a, t, d]) => `<li><button type="button" class="row${k === 'mood' && active ? ' on' : ''}" ${a}><span class="qi">${ICON[k]}</span><span class="nm">${t}<small>${esc(d)}</small></span><span class="rt">${ICON.chev}</span></button></li>`).join('')}</ul>
      <div id="moods" ${active ? '' : 'hidden'}><h3>Mood</h3><div class="textlinks">${MOODS.map(t => `<button type="button" data-mood="${t}" aria-pressed="${state.filters.has(t)}">${t}</button>`).join('')}</div>
        ${active ? `<h3>${hits.length ? hits.length + ' match' + (hits.length === 1 ? '' : 'es') : 'No matches'}</h3><div class="textlinks">${hits.map(a => `<button type="button" class="${isDone(IDX[a]) ? 'done' : isWant(IDX[a]) ? 'want' : ''}" data-go='${attr({ hood: a })}'>${esc(a)}</button>`).join('')}</div>` : ''}</div>`;
    const list = r === 'all' ? '' : `<h3>${r === 'all' ? 'Regions' : 'Places'} <span class="n">${r === 'all' ? '' : total}</span></h3><ul class="rows ${r === 'all' || REGIONS[r].ordered ? '' : 'cols2'}">${places}</ul>`; // an ordered region (the Strip, north to south) reads down one column
    // the actions first, as a two-column list (Find by mood opens its tags just under it)
    const newsAt = (panel.querySelector('.news-scroll') || {}).scrollTop || 0; // the open news list keeps its place through a redraw
    panel.innerHTML = links + (r === 'all' ? newsBlock() + rankOnce() : '') + (r === 'all' && window.Lookback ? Lookback.card() : '') + progress + (isPhone() ? list + lead : lead + list) + `
      ${first ? '' : `
      ${entries.length ? `<h3>Explored <span class="n">${entries.length}</span></h3><ul class="rows">${entries.map(x => `<li><button type="button" class="row" data-go='${attr({ hood: x })}'><span class="ic flag"></span><span class="nm">${esc(x)}${flagOf(x).note ? `<small>${esc(flagOf(x).note)}</small>` : ''}</span><span class="rt">${niceDate(flagOf(x).at)}</span></button></li>`).join('')}</ul>` : ''}
      ${bmList.length ? `<h3>Bookmarked <span class="n">${bmList.length}</span>${bmList.length > 6 ? `<button type="button" class="act" data-view="spots" data-bm>All ${bmList.length}</button>` : ''}</h3><ul class="rows">${bmList.slice(0, 6).map(id => rowSpot(id, true)).join('')}</ul>` : ''}
      <h3>Spots <span class="n">${recent.length || ''}</span>${recent.length > 6 ? `<button type="button" class="act" data-view="spots">All ${recent.length}</button>` : ''}</h3>
      ${recent.length ? `<ul class="rows">${recent.slice(0, 6).map(id => rowSpot(id, true)).join('')}</ul>` : `<p class="empty">Restaurants, bars, views, shops: search a name or drop a pin, then rate it.</p>`}
      `}
      ${window.Stamps ? Stamps.grid(r) : ''}`;
    panel.querySelector('#surprise').addEventListener('click', surprise);
    panel.querySelector('#quiz').addEventListener('click', startQuiz);
    panel.querySelector('[data-mood-toggle]').addEventListener('click', e => { const m = panel.querySelector('#moods'); m.hidden = !m.hidden; e.currentTarget.setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden && window.Motion) Motion.reveal(m); });
    panel.querySelectorAll('[data-mood]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.mood; state.filters.has(t) ? state.filters.delete(t) : state.filters.add(t); map.invalidate(); render(); panel.querySelector('#moods').hidden = false; panel.querySelector('[data-mood-toggle]').setAttribute('aria-expanded', 'true'); })); // (open after the redraw, its chevron down)
    { const j = panel.querySelector('#join-log-hint'); if (j) j.addEventListener('click', joinLog); }
    wireNews(newsAt); wireRank(null);
  }

  // ---- a place's guide (data/guide.js): things to do, each with a bookmark that pins its spot in the log as want to go ----
  const GUIDE_K = { eat: 'Eat', drink: 'Drink', see: 'See', do: 'Do', walk: 'Walk', shop: 'Shop' }; // the label (k) of a thing to do
  const guideOf = name => { const g = GUIDE[name]; return g && typeof g === 'object' && Array.isArray(g.todo) ? g : null; };
  const todoOf = g => g.todo.filter(it => it && typeof it === 'object' && typeof it.t === 'string');
  const pinOK = it => typeof it.pin === 'string' && !!nameKey(it.pin) && okLL(it.lat, it.lon); // a thing to do with a place to pin
  // the spot already in the log for a thing to do: the same name (nameKey), in this place or within 150 m of it; one in the place first, then the nearest
  function guideMatch(hood, it) {
    const key = nameKey(it.pin); let best = null, bs = Infinity;
    for (const id in state.spots) { const sp = state.spots[id]; if (!sp || nameKey(sp.name) !== key) continue; const m = okLL(sp.lat, sp.lon) ? metres(sp, it) : Infinity, here = sp.hood === hood; if (!here && !(m <= SAME_M)) continue; const sc = (here ? 0 : 1e7) + (isFinite(m) ? m : 1e6); if (sc < bs) { bs = sc; best = id; } }
    return best;
  }
  // a row: the kind's dot, the title, the label in the kind's colour and the line; at the right the bookmark (filled when the spot is
  // bookmarked) or, for a spot been to, a small 'been' that opens it
  function rowGuide(hood, it, j) {
    const k = KINDS[it.kind] || KINDS.other, lab = Object.hasOwn(GUIDE_K, it.k) ? GUIDE_K[it.k] : '', m = pinOK(it) ? guideMatch(hood, it) : null, sp = m && state.spots[m];
    const rt = !pinOK(it) ? '' : sp && sp.status === 'been' ? `<button type="button" class="gbeen" data-gd="${j}" aria-label="Been: open ${esc(it.pin)}">been</button>` : `<button type="button" class="gbm" data-gd="${j}" aria-label="Bookmark ${esc(it.pin)}" aria-pressed="${isBm(sp)}" ${state.canWrite ? '' : 'disabled'}>${ICON.bookmark}</button>`;
    return `<li><div class="row"><span class="ic" style="--c:${k.c}"></span><span class="nm">${esc(it.t)}<small>${lab ? `<em style="--c:${k.c}">${lab}</em>` : ''}${esc(it.d)}</small></span><span class="rt">${rt}</span></div></li>`;
  }
  // the spot as it was saved, to tell whether it changed since (the map's cached position, and empty fields a sync drops, left out)
  const spotSnap = s => JSON.stringify(Object.keys(s).sort().filter(k => k !== '_xy' && s[k] != null).map(k => [k, s[k]]));
  let guiding = false; // a bookmark on its way: a second tap waits
  let guideNew = null; // the bookmark made last ({ hood, j, t })
  // a tap on a thing to do's bookmark: a spot in the log opens (been to, or bookmarked), or takes its bookmark back (unbookmarked);
  // otherwise a new want-to-go spot is saved as the log form saves one, and the panel stays where it is, with Undo in the toast
  async function guideTap(hood, j) {
    const g = guideOf(hood), it = g && todoOf(g)[j]; if (!it || !pinOK(it)) return;
    const a = document.activeElement, refocus = !!(a && a.dataset && a.dataset.gd === String(j)); // the keyboard keeps its place on the redrawn button
    const back = () => { if (!refocus) return; const b = panel.querySelector(`[data-gd="${j}"]`); if (b && b !== document.activeElement) b.focus({ preventScroll: true }); };
    const m = guideMatch(hood, it), sp = m && state.spots[m];
    if (guideNew && guideNew.hood === hood && guideNew.j === j && performance.now() - guideNew.t < 700) return; // the second click of a double click on a bookmark just made
    if (sp && (sp.status === 'been' || isBm(sp))) { go({ spot: m }, { tap: true }); return; }
    if (!state.canWrite || guiding) return;
    guiding = true;
    try {
      if (sp) { const p = toggleBm(m); back(); await p; return; }
      if (needsName()) { await beforeWrite(); const l = state.loc; if (!state.canWrite || l.hood !== hood || l.sub || l.spot || state.view) return; const m2 = guideMatch(hood, it), s2 = m2 && state.spots[m2]; if (s2) { if (s2.status === 'been' || isBm(s2)) render(); else await toggleBm(m2); return; } } // the name first; a sync meanwhile may have brought the spot
      const [x, y] = Geom.proj([it.lon, it.lat]), w = locateXY(x, y), name = it.pin.trim();
      const d = { id: null, name, kind: KINDS[it.kind] ? it.kind : 'other', status: 'want', rating: 0, note: '', at: today(), lon: it.lon, lat: it.lat, x, y, hood, sub: w.hood === hood ? w.sub : null, src: 'search', where: '' };
      const p = commitSpot(d, name, { stay: true, say: r => {
        if (r.into || !state.spots[r.sid]) { toast(r.line); return; }
        const now = spotSnap(state.spots[r.sid]);
        // Undo takes the spot out again, unless it changed since (a visit, an edit, a sync) or the log went read-only
        toast(`Bookmarked ${name}`, 9000, { label: 'Undo', run: () => { const s = state.spots[r.sid]; if (s && state.canWrite && spotSnap(s) === now) removeSpot(r.sid, { stay: state.loc.spot !== r.sid }); } });
      } });
      guiding = false; guideNew = { hood, j, t: performance.now() }; back(); await p; // the spot is in the log already: the next bookmark need not wait for the save
    } finally { guiding = false; if (!panel.contains(document.activeElement)) back(); }
  }

  // ---- a neighborhood ----
  function renderHood(name) {
    const i = IDX[name], info = INFO[name], h = HOODS[i], k = slug(name), done = state.done[k], secs = subs(name), mine = spotsIn(name), beenN = mine.filter(id => (state.spots[id].status || 'been') === 'been').length, bmN = mine.filter(id => isBm(state.spots[id])).length;
    const roof = h.max === Math.max(...HOODS.filter(x => x.region === h.region).map(x => x.max)), dis = state.canWrite ? '' : 'disabled';
    const g = guideOf(name), todo = g ? todoOf(g) : []; // the guide: its introduction stands in for the one-liner, its things to do for Known for
    const rds = roadsIn(name), nTodo = todo.length + rds.length; // the roads in this place lead its things to do
    const keepNote = panel.dataset.name === name && panel.querySelector('#note') ? panel.querySelector('#note').value : null; panel.dataset.name = name;
    setHead({ path: { crumbs: crumbsOf(state.loc) }, title: esc(name) }); // the vibe is the first of the facts
    const extras = mine.flatMap(spotSrcs).concat(secs.slice().sort((a, b) => !!b.star - !!a.star).map(s => ({ owner: ownerKey.section(name, s.name), label: s.name }))); // spots first, newest first (photos mostly live there and the hero caps its sources), then sections in list order
    panel.innerHTML = `
      <div class="pstats" role="group" aria-label="Spots in ${esc(name)}"><span><b>${beenN}</b><small>Been</small></span><span class="bm"><b>${bmN}</b><small>Bookmarked</small></span><button type="button" class="btn" id="add-spot" aria-label="Add a spot in ${esc(name)}" ${dis}>${ICON.plus}Add a spot</button></div>
      ${hero(ownerKey.place(name), name, Object.assign(vibeLook(name), { extras, art: heroArt(name) }))}
      <p class="lead">${esc(g && typeof g.intro === 'string' && g.intro ? g.intro : info.line)}</p>
      ${done && !beenN ? `<p class="handflag">Flagged by hand${niceDate(done.at) ? ' · ' + niceDate(done.at) : ''}${state.canWrite ? ' · <button type="button" id="explore">Remove flag</button>' : ''}</p>` : ''}
      ${done ? `<textarea class="note" id="note" placeholder="What did you eat, see, or climb?" aria-label="Notes for ${esc(name)}">${esc(keepNote ?? done.note ?? '')}</textarea>` : ''}<div class="savestate" id="savestate">${state.canWrite ? '' : 'Sign in to keep a list'}</div>${nTodo ? `<h3>What to do <span class="n">${nTodo}</span></h3><ul class="rows gd">${rds.map(id => rowRoad(id, false)).join('')}${todo.map((it, j) => rowGuide(name, it, j)).join('')}</ul>` : ''}${g && typeof g.tip === 'string' && g.tip ? `<p class="gnote"><b>Good to know.</b> ${esc(g.tip)}</p>` : ''}
      ${secs.length ? `<h3>Sections <span class="n">${secs.length}</span></h3><ul class="rows">${secs.map((s, j) => [s, j]).sort((a, b) => !!b[0].star - !!a[0].star).map(([s, j]) => rowSub(name, s, j)).join('')}</ul>` : ''}
      <div class="facts"><span class="vibe"><i style="--c:var(--${toneOf(name)})"></i><b>${VIBES[info.vibe].label}</b></span><span><b>${ft(h.max).toLocaleString()} ft</b> high point${roof ? ' · ' + REGIONS[h.region].roof : ''}</span><span><b>Fog</b> <span class="dots">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= info.fog ? 'on' : ''}"></i>`).join('')}</span> ${FOG_WORDS[info.fog - 1]}</span></div>
      ${mapBtns(areaQuery(name), areaApple(name))}
      <h3>Spots <span class="n">${mine.length || ''}</span></h3>
      ${mine.length ? `<ul class="rows">${mine.map(id => rowSpot(id, false)).join('')}</ul>` : `<p class="empty">Nothing logged here yet.</p>`}
      ${g ? '' : `<h3>Known for</h3><ul class="plain">${info.known.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}
      <h3>One thing to know</h3><p class="fact">${esc(info.fact)}</p>
      <h3>Next door</h3>${h.adj.length ? `<div class="textlinks">${h.adj.map(a => `<button type="button" class="${isDone(IDX[a]) ? 'done' : isWant(IDX[a]) ? 'want' : ''}" data-go='${attr({ hood: a })}'>${esc(a)}</button>`).join('')}</div>` : '<p class="empty">Nobody. It is an island.</p>'}`;
    { const b = panel.querySelector('#explore'); if (b) b.addEventListener('click', () => toggleDone(name)); }
    panel.querySelector('#add-spot').addEventListener('click', () => startLog({ hood: name }));
    panel.querySelectorAll('[data-gd]').forEach(b => b.addEventListener('click', () => guideTap(name, +b.dataset.gd)));
    const n = panel.querySelector('#note'); if (n) n.addEventListener('input', e => noteInput(name, e.target.value));
  }
  // ---- a section of a neighborhood ----
  function renderSub(hood, subName) {
    const s = subByName(hood, subName), i = IDX[hood], info = INFO[hood], mine = spotsIn(hood, subName), others = subs(hood).filter(x => x.name !== subName);
    setHead({ path: { crumbs: crumbsOf(state.loc), tag: s.star ? '<span class="star"><b>★</b> Starred</span>' : null }, title: esc(subName) }); // the reason for the star is the note at the top of the panel
    const mq = areaQuery(hood, subName), aq = areaApple(hood, subName);
    const sv = { key: 'sub:' + hood + '/' + subName, name: subName, href: tapLink(mq, aq), q: mq, z: 16, seed: [s.lon, s.lat], zoom: 15 };
    if (!paint(`
      ${s.star ? `<p class="starnote"><b aria-hidden="true">★</b><span>${esc(s.star)}</span></p>` : ''}
      ${hero(ownerKey.section(hood, subName), subName, Object.assign(vibeLook(hood), { extras: mine.flatMap(spotSrcs), art: heroArt(hood) }))}
      <p class="lead">${esc(s.line)}</p>
      ${s.tags && s.tags.length ? `<div class="tags">${s.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${streetMap(sv)}${mapBtns(mq, aq)}
      <h3>Spots here <span class="n">${mine.length || ''}</span></h3>
      ${mine.length ? `<ul class="rows">${mine.map(id => rowSpot(id, false)).join('')}</ul>` : `<p class="empty">Nothing logged in ${esc(subName)} yet.</p>`}
      ${s.known && s.known.length ? `<h3>Known for</h3><ul class="plain">${s.known.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h3>Also in ${esc(hood)}</h3><div class="textlinks">${others.map(x => `<button type="button" data-go='${attr({ hood, sub: x.name })}'>${esc(x.name)}</button>`).join('')}</div>`)) return false;
    mountStreet(Object.assign(sv, { rings: (s.rings || []).map(r => r.map(([x, y]) => Geom.unproj(x, y).map(n => +n.toFixed(5)))), dots: spotDots(null) })); // the section's cell, outlined
  }
  // ---- a spot ----
  // The same illustration goes on the image and the linked page (helper/share-helper.mjs).
  // a place's illustration (icons/share-<name>.jpg): its own scene for a City neighborhood, else its region's, Las Vegas's, or the Bay's
  const artOf = (hood, reg) => isSF(hood) ? slug(hood) : hood ? HOODS[IDX[hood]].region : reg && reg.away ? 'vegas' : 'bay';
  // on a place, section or spot with no photos the block shows that illustration (not in the artifact, which carries no image files)
  const heroArt = (hood, sp) => state.store === 'db' ? '' : artOf(IDX[hood] != null ? hood : '', regOf(hood, sp));
  function sharePlace(sp, kind) {
    if (!sp || !okLL(sp.lat, sp.lon)) return;
    const reg = regOf(sp.hood, sp), hood = IDX[sp.hood] != null ? sp.hood : '';
    const area = [hood, isSF(hood) ? 'San Francisco' : reg.city || reg.label].filter(Boolean).join(' · ');
    const art = artOf(hood, reg);
    SpotShare.open({ name: sp.name, area, kind, pin: ll(sp.lat, sp.lon), art }, panel, ICON);
  }
  // ---- what the top of a spot with no photos shows: the street map where the place is all there is to see (a dropped pin, "Use my
  // location", a bookmark), else the caption, else null, the drawing. js/photos.js draws it once it knows there are no photos and says
  // so (hero:drawn); the same thing lower on the page is hidden meanwhile (css .low-map, .pull)
  let heroV = null; // the street map's view of the spot on screen
  function heroAlt(sp, sv) {
    if (!ADD_NEW) return null; const want = sp.status === 'want', note = String(sp.note || '').trim();
    if ((want || sp.src === 'pin' || sp.src === 'gps') && okLL(sp.lat, sp.lon) && streetOK() && window.StreetMap) {
      const at = sp.src === 'gps' ? '' : String(sp.where || '').split(' · ')[0].trim(); // (a position's `where` is only 'Your location')
      return { cls: 'h-map' + (want ? ' h-want' : ''), html: StreetMap.box(sv) + (want ? `<span class="hero-chip h-tag">${ICON.bookmark}<span>Want to go</span></span>` : '') + (at ? `<span class="hero-chip hero-badge">${ICON.pin}<span>${esc(at)}</span></span>` : '') };
    }
    if (!note) return null; const n = [...note].length, art = heroArt(sp.hood, sp);
    return { cls: 'h-quote', html: `${art ? `<img class="hero-art" src="icons/share-${esc(art)}.jpg" alt="" decoding="async">` : ''}<blockquote class="h-q" style="--q:${n <= 45 ? 30 : n <= 90 ? 25 : n <= 140 ? 20 : 17}px"><p>${esc(note)}</p></blockquote>` };
  }
  // a caption saved with its field still in use: the page is not drawn again, only its top
  function heroSync(sp) {
    const el = panel.querySelector('.hero'); if (!el || !heroV) return; const a = heroAlt(sp, heroV);
    if (!el.dataset.owner) { const t = document.createElement('div'); t.innerHTML = spotHero(state.loc.spot, sp, a); if (t.firstChild && (el.dataset.alth || '') !== (a ? a.html : '')) { el.replaceWith(t.firstChild); heroDrawn(); } return; }
    if (a) { el.dataset.alt = a.cls; el.dataset.alth = a.html; } else { delete el.dataset.alt; delete el.dataset.alth; } Photos.mount(panel);
  }
  function heroDrawn() {
    const el = panel.querySelector('.hero[data-alt]'); if (!el || el.classList.contains('loading') || !heroV) return;
    const p = el.querySelector('.h-q p'); el.classList.toggle('h-cut', !!p && p.scrollHeight > p.clientHeight + 2); // cut off at four lines: the whole caption stays lower down
    if (/h-map/.test(el.dataset.alt)) mountStreet(heroV);
  }
  if (ADD_NEW) panel.addEventListener('hero:drawn', heroDrawn);
  const spotHero = (id, sp, alt) => { const k = KINDS[sp.kind] || KINDS.other; return hero(ownerKey.spot(id), sp.name, { c: k.c, e: k.e, badge: { e: k.e, t: kindLabel(sp) }, extras: foldSrc(id), art: heroArt(sp.hood, sp), alt }); };
  function renderSpot(id) {
    const sp = state.spots[id], k = KINDS[sp.kind] || KINDS.other;
    const tools = [];
    if (window.SpotShare && okLL(sp.lat, sp.lon) && !(window.claude && window.claude.use)) tools.push({ id: 'share', label: 'Share spot', icon: SpotShare.icon, run: () => sharePlace(state.spots[id], k.label) });
    if (!ADD_NEW || state.canWrite) tools.push({ id: 'edit', label: 'Edit', icon: ICON.edit, run: () => { const s = state.spots[id]; if (s && ADD_NEW) openDet(id); else if (s) startLog({ hood: s.hood, sub: s.sub, edit: id }); } });
    setHead({ path: { crumbs: crumbsOf(state.loc), tag: `<i style="--c:${k.c}"></i>${esc(kindLabel(sp))}` }, title: esc(sp.name), act: { cls: 'bmb', label: isBm(sp) ? 'Remove bookmark' : 'Bookmark', pressed: isBm(sp), html: ICON.bookmark, off: !state.canWrite, run: () => toggleBm(id) }, tools });
    const mq = spotQuery(sp), aq = spotApple(sp), want = sp.status === 'want', r = want ? 0 : Math.max(0, Math.min(5, sp.rating | 0)), by = cleanName(sp.by), too = want ? [] : okToo(sp.too, by), me = otherWho(sp);
    const dt = det && det.id === id && state.canWrite ? det : null, held = dt && detFocus(); if (dt) dt.drawing = true; // its details open for editing: what they show is left out of the page around them
    const sv = { key: 'spot:' + id + '@' + ll(sp.lat, sp.lon), name: sp.name, href: tapLink(mq, aq), q: mq, z: 17, lat: sp.lat, lon: sp.lon, zoom: 16, pin: { c: k.c, e: k.e } };
    const bar = window.FromPhotos ? FromPhotos.bar(id) : '', alt = heroAlt(sp, sv), top = !!alt && /h-map/.test(alt.cls); if (ADD_NEW) heroV = Object.assign({}, sv, { dots: spotDots(id), over: '.hero-chip' }); // over: the tags on the map's top, which its street names keep clear of
    if (!paint(`${ADD_NEW ? '' : bar}
      ${spotHero(id, sp, alt)}${ADD_NEW ? (dt && dt.first ? addedBanner(sp) : '') + rankCard(id) + bar + (dt ? detBlock(sp) : '') : '' /* the photo first, always; made lower while the details are open (css .sd) */}
      ${sp.where ? `<p class="lead"><span class="kbody" hidden><i style="--c:${k.c}"></i>${esc(kindLabel(sp))} · </span>${esc(sp.where)}</p>` : `<p class="lead kbody" hidden><i style="--c:${k.c}"></i>${esc(kindLabel(sp))}</p>`}
      <div class="vrow${too.length ? ' vtwo' : ''}">${too.length ? voices(by, r, too, me, dt ? !dt.own && me || by : '') : r && (!dt || me && !dt.own) ? `<span class="vstars" role="img" aria-label="${r} of 5 stars"><span aria-hidden="true">${'★'.repeat(r)}<i>${'★'.repeat(5 - r)}</i></span></span><b class="vword">${VERDICT[r]}</b>` : ''}<span class="pstamp ${want ? 'want' : 'been'}">${want ? 'Not been yet' : window.Lookback ? esc(Lookback.stamp(sp)) : `Been${niceDate(sp.at) ? ' · ' + esc(niceDate(sp.at)) : ''}`}</span></div>
      ${ADD_NEW && !dt ? rankLine(id) : ''}${window.FromPhotos && !ADD_NEW ? FromPhotos.stars(id) : ''}${by ? `<p class="vby${too.length || me && !want && state.canWrite ? ' vmore' : ''}">Logged by ${esc(by)}${too.length ? ` · ${esc(andList(too.map(e => e.by)))} too` : ''}${me && !want && state.canWrite && !too.some(e => sameWho(e.by, me)) ? ` <button type="button" class="vtoo" id="me-too" aria-label="I have been here too">Me too</button>` : ''}</p>` : ''}${window.Lookback ? Lookback.spotBlock(id) : ''}
      ${sp.note && !dt ? `<p class="pull">${esc(sp.note)}</p>` : ''}
      ${top ? `<div class="low-map">${streetMap(sv)}</div>` : okLL(sp.lat, sp.lon) ? streetMap(sv) : ''}${mapBtns(mq, aq)}${ADD_NEW && want && !dt && state.canWrite ? beenStars() : ''}
      <div class="actions" style="margin-top:18px">${sp.status === 'want' && !ADD_NEW ? `<button type="button" class="btn primary" id="been-now">Mark as been</button>` : ''}${canMove(sp) ? '<button type="button" class="btn" id="mv-road" aria-expanded="false" aria-controls="mv-roads">Move to a road</button>' : ''}<button type="button" class="btn quiet" id="del" style="color:var(--bad)">Delete</button></div>
      <div class="pin-roads" id="mv-roads" aria-live="polite" hidden></div>
      <div class="actions" id="del-confirm" hidden><span style="font-size:13.5px;align-self:center">Remove ${esc(sp.name)} from your log?</span><button type="button" class="btn sm" id="del-yes" style="color:var(--bad);border-color:var(--bad)">Delete</button><button type="button" class="btn sm quiet" id="del-no">Keep</button></div>`)) { if (dt) { dt.drawing = false; detPhotos(); } return false; }
    if (dt) { dt.drawing = false; wireDet(id, held); } wireRank(id);
    panel.querySelectorAll('[data-bs]').forEach(b => b.addEventListener('click', () => { litStars(b); saveDet(id, { star: +b.dataset.bs }); })); // (a star on a bookmark: been there)
    if (alt && !panel.querySelector('.hero[data-owner]')) heroDrawn(); // (no shared photos here: it is in the page already)
    if (mv && mv.id !== id) dropMove(); // (another spot's list)
    { const b = panel.querySelector('#mv-road'); if (b) { b.addEventListener('click', () => openMove(id)); drawMove(id); } }
    if (!top || !panel.querySelector('.hero[data-owner]')) mountStreet(Object.assign(sv, { dots: spotDots(id) })); // (else once its top is drawn: heroDrawn) the other spots in the log, as small dots
    { const st = panel.querySelector('.pstamp'), key = id + ':' + sp.status; if (st && stamped !== key) { st.classList.add('thunk'); st.addEventListener('animationend', () => st.classList.remove('thunk'), { once: true }); } stamped = key; } // a fresh spot (or a new status): the stamp lands
    // listeners can outlive this render (an identical re-render keeps the panel), so they look the spot up when used
    panel.querySelector('#del').addEventListener('click', () => { panel.querySelector('#del-confirm').hidden = false; panel.querySelector('#del').hidden = true; });
    panel.querySelector('#del-no').addEventListener('click', () => { panel.querySelector('#del-confirm').hidden = true; panel.querySelector('#del').hidden = false; });
    panel.querySelector('#del-yes').addEventListener('click', () => window.Trash ? Trash.spot(id) : removeSpot(id)); // to Recently deleted, with an Undo (js/trash.js)
    { const b = panel.querySelector('#me-too'); if (b) b.addEventListener('click', () => rateToo(id, 0)); panel.querySelectorAll('[data-vr]').forEach(b => b.addEventListener('click', () => rateToo(id, +b.dataset.vr))); }
    const bn = panel.querySelector('#been-now'); if (bn) bn.addEventListener('click', async () => { if (!state.spots[id]) return; await beforeWrite(); const s = state.spots[id]; if (!s || s.status === 'been') return; const hi = IDX[s.hood], fresh = hi != null && !isDone(hi), b0 = window.Stamps ? Stamps.snap() : null; s.status = 'been'; delete s.bm; if (window.Lookback) Lookback.markBeen(s, today()); else s.at = today(); const st = b0 ? Stamps.toastLine(b0) : ''; const ok = await persist(); render(); if (fresh && isDone(hi)) { map.pop(hi); if (state.lens === 'done') recolor(true); } map.redraw(); toast((fresh && isDone(hi) ? `${s.name}: been there. ${s.hood} explored.` : `${s.name}: been there.`) + (st ? ' ' + st : '')); if (ok !== false) logEvent('been', { id, name: s.name, hood: s.hood }); });
  }
  // a rating each (spot.too): one row a person, the logger's first; the viewer's own row is stars to tap, when the log can be written
  const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const starRow = n => `<span class="vstars" role="img" aria-label="${n} of 5 stars"><span aria-hidden="true">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span></span>`;
  function voices(by, r, too, me, skip) { // skip: a name whose row is left out (the viewer's, while their stars are in the open details)
    const row = (n, v, own) => `<span class="vwho">${esc(n)}</span>${own ? `<span class="vstars vmine" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-vr="${k}" class="${k <= v ? 'on' : ''}" aria-pressed="${k === v}" aria-label="${k} star${k > 1 ? 's' : ''}: ${VERDICT[k]}">★</button>`).join('')}</span>` : starRow(v)}<b class="vword${v ? '' : ' vnone'}">${v ? VERDICT[v] : own ? 'Tap to rate' : 'Not rated'}</b>`;
    return `<div class="voices">${skip && sameWho(by, skip) ? '' : row(by, r, false)}${too.filter(e => !skip || !sameWho(e.by, skip)).map(e => row(e.by, e.r || 0, state.canWrite && sameWho(e.by, me))).join('')}</div>`;
  }
  // ---- a spot's details, edited in place on its page (open right after it is added, else from the header's Edit) ----
  // Each control saves by itself through commitSpot, as the edit form does. note and at: the caption and the date as typed, while they
  // are not saved yet: put back after a re-render (a sync), and saved when the field is left, with a tap on another control, or when the
  // page is left. The date not before that: typed digit by digit it is another date after each, and each one saved would move the latest visit to it
  let det = null; // { id, first: just added (the banner over the details), note, at: string | null, photos: the banner's words for them, undo: { run, ok } takes the Add back (from photos) or null, typed: the caption or the date was touched, own: this viewer's star just made the visit of another's bookmark, so the spot's own stars are theirs, up: their upload still running, drawing: the page is being redrawn (Chrome blurs a field it removes: not a field left) }
  const myStars = sp => { const me = otherWho(sp), e = me && okToo(sp.too, sp.by).find(e => sameWho(e.by, me)); return me ? e && e.r || 0 : Math.max(0, Math.min(5, sp.rating | 0)); };
  const addedBanner = sp => { const want = sp.status === 'want'; return `<div class="sd-added${want ? ' want' : ''}" role="status"><span class="fp-ck" aria-hidden="true">${want ? ICON.bookmark : '<svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>'}</span><span class="fp-rt"><b>${want ? `Saved to bookmarks${sp.hood ? ' · ' + esc(sp.hood) : ''}` : sp.hood ? `Added to ${esc(sp.hood)}` : 'Added'}</b><small><span id="sd-day">${want ? 'Not been yet' : esc(niceDate(sp.at))}</span><span id="sd-ph"></span></small></span>${det.undo ? '<button type="button" class="fp-tl fp-undo" id="sd-undo" disabled>Undo</button>' : ''}</div>`; };
  // set after the paint: a count that changes while the photos go up never redraws the page under someone typing. Undo with nothing left to
  // take back is unseen but keeps its room, so the line beside it does not wrap anew under a caption being typed
  function detPhotos() {
    const el = panel.querySelector('#sd-ph'), u = panel.querySelector('#sd-undo'); if (el) el.textContent = det && det.photos ? ` · ${det.photos}` : ''; if (!u) return;
    const ok = !!det && !!det.undo && !det.typed && det.undo.ok(); u.disabled = !ok || det.up; u.style.visibility = ok ? '' : 'hidden';
  }
  // every visit has stars: a question and five of them, each of which does the thing (adds the spot, marks it as been). data(k): a star's own attributes
  const askStars = (sub, data, says) => `<div class="as" role="group" aria-label="How was it?"><span class="as-q"><b>How was it?</b><small>${sub}</small></span><span class="as-st">${[1, 2, 3, 4, 5].map(k => `<button type="button" ${data(k)} aria-label="${says} with ${k} star${k > 1 ? 's' : ''}: ${VERDICT[k]}">★</button>`).join('')}</span></div>`;
  const beenStars = () => askStars('A star marks it as been', k => `data-bs="${k}"`, 'Mark as been');
  const litStars = b => { for (let e = b; e; e = e.previousElementSibling) e.classList.add('on'); }; // up to the one tapped, while it saves
  // the Type field, under the category's: a pill a type, for a category that has types; the one chosen, tapped again, is taken off
  const typeField = s => { const T = TYPES[kindOf(s)]; return T ? `<div class="field"><label>Type</label><div class="sd-kinds sd-types" role="group" aria-label="Type">${Object.keys(T).map(t => `<button type="button" data-st="${t}" aria-pressed="${typeOf(s) === t}">${esc(T[t])}</button>`).join('')}</div></div>` : ''; };
  const typeTap = b => b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.st;
  function detBlock(sp) {
    const been = sp.status !== 'want', n = !been ? 0 : det.own ? sp.rating | 0 : myStars(sp);
    return `<section class="sd" id="sd" aria-label="Details">
      <div class="field"><label for="sd-note">Caption</label><textarea id="sd-note" rows="2" maxlength="${NOTE_MAX}" placeholder="What to order, who to bring, what to skip">${esc(sp.note || '')}</textarea></div>
      <div class="field"><label>Category</label><div class="sd-kinds" role="group" aria-label="Category">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-sk="${k}" aria-pressed="${(KINDS[sp.kind] ? sp.kind : 'other') === k}"><i style="--c:${v.c}"></i>${v.label}</button>`).join('')}</div></div>${typeField(sp)}
      ${been ? `<div class="field"><label>${otherWho(sp) ? 'Your rating' : 'Rating'}</label><div class="sd-stars"><div class="rate" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-sr="${k}" class="${k <= n ? 'on' : ''}" aria-pressed="${k === n}" aria-label="${k} star${k > 1 ? 's' : ''}: ${VERDICT[k]}">★</button>`).join('')}</div><b class="vword">${VERDICT[n]}</b></div></div>
      <div class="field lf-when"><label for="sd-date">When</label><input type="date" id="sd-date" value="${esc(sp.at || today())}"></div>` : beenStars()}
      <div class="actions"><button type="button" class="btn primary" id="sd-done">Done</button><button type="button" class="sd-more" id="sd-more">Rename, move or more</button></div>
    </section>`;
  }
  // the control in the details that has the focus (and the caret in the caption), to give it back after a re-render
  function detFocus() { const a = document.activeElement; if (!a || !a.closest('#sd')) return null; const s = a.id ? '#' + a.id : a.dataset.sk ? `[data-sk="${a.dataset.sk}"]` : a.dataset.st ? `[data-st="${a.dataset.st}"]` : a.dataset.sr || a.dataset.bs ? `[data-sr="${a.dataset.sr || a.dataset.bs}"]` : ''; return s && { s, at: a.id === 'sd-note' ? [a.selectionStart, a.selectionEnd] : null }; }
  const detLeft = d => { const ch = {}; if (d.note != null) ch.note = d.note; if (d.at != null && !(d.at && d.at < '1900')) ch.at = d.at || today(); d.note = d.at = null; return ch; }; // what was typed and is not saved yet, taken to be saved (a year half typed is not a date yet)
  // a caption or note box is as tall as its text, so no line of it is cut off; past GROW_MAX px it scrolls. Never shorter than its css min-height
  const growTa = ta => { if (!ta || !ta.style) return; const y = panel.scrollTop; ta.style.height = 'auto'; const h = ta.scrollHeight; if (h) ta.style.height = Math.min(h + 2, GROW_MAX) + 'px'; if (panel.scrollTop !== y) panel.scrollTop = y; }, GROW_MAX = 220; // + 2: its border (box-sizing: border-box); the page stays where it was scrolled to (measuring makes the box short for a moment)
  function wireDet(id, held) {
    const d = det, ta = panel.querySelector('#sd-note'), di = panel.querySelector('#sd-date'), un = panel.querySelector('#sd-undo'); detPhotos(); if (un) un.addEventListener('click', () => { if (d.undo.ok()) d.undo.run(); else detPhotos(); });
    if (d.note != null) ta.value = d.note; if (di && d.at != null) di.value = d.at; growTa(ta);
    if (held) { const f = panel.querySelector(held.s) || panel.querySelector('#sd [data-sr]'); if (f) { f.focus({ preventScroll: true }); if (held.at && f === ta) f.setSelectionRange(held.at[0], held.at[1]); } }
    ta.addEventListener('input', () => { d.note = ta.value; d.typed = true; growTa(ta); detPhotos(); });
    ta.addEventListener('blur', () => { if (det === d && !d.drawing && d.note != null) saveDet(id, {}, true); });
    panel.querySelectorAll('#sd [data-sk]').forEach(b => b.addEventListener('click', () => saveDet(id, { kind: b.dataset.sk })));
    panel.querySelectorAll('#sd [data-st]').forEach(b => b.addEventListener('click', () => saveDet(id, { type: typeTap(b) })));
    panel.querySelectorAll('#sd [data-sr]').forEach(b => b.addEventListener('click', () => saveDet(id, { star: +b.dataset.sr })));
    panel.querySelector('#sd-more').addEventListener('click', () => longForm(id));
    if (di) { di.addEventListener('change', () => { d.at = di.value; d.typed = true; detPhotos(); }); di.addEventListener('blur', () => { if (det !== d || d.drawing || d.at == null) return; if (di.value && di.value < '1900') di.value = state.spots[id] && state.spots[id].at || today(); saveDet(id, {}, true); }); }
    panel.querySelector('#sd-done').addEventListener('click', () => { det = null; if (rk && rk.mode === 'done') rk = null; leftSave(id, d); redrawSpot(); panel.scrollTop = 0; const b = head.querySelector('[data-tool="edit"]'); if (b) b.focus({ preventScroll: true }); });
  }
  function redrawSpot() { const t = panel.querySelector('.hero-track'), x = t ? t.scrollLeft : 0; render(); const n = x && panel.querySelector('.hero-track'); if (n) n.scrollLeft = x; } // the photo in view stays in view
  function leftSave(id, d) { const ch = detLeft(d); if (Object.keys(ch).length) saveDet(id, ch, true); }
  // still: the page is not drawn again (the caption and the date, saved as their field is left: a redraw between a press and its click
  // would lose the click); the date's stamp and banner are changed in place, and its field is the latest visit again (an earlier day
  // typed over it leaves the visit before as the latest: the next date typed moves that one, so it is the one shown)
  async function saveDet(id, ch, still) {
    if (det && det.id === id) ch = Object.assign(detLeft(det), ch);
    if (needsName()) await beforeWrite();
    const sp = state.spots[id]; if (!sp || !state.canWrite) return;
    const o = det && det.id === id ? det : null, d = editDraft(id); if (o && o.own) d.rating = sp.rating; const was = d.rating | 0; if (ch.kind && ch.kind !== kindOf(d)) { d.kind = ch.kind; d.type = ''; } if (ch.type != null) d.type = ch.type; if (ch.at) d.at = ch.at; if (ch.note != null) d.note = ch.note;
    if (ch.star) { d.rating = ch.star; if (sp.status === 'want') { Object.assign(d, { status: 'been', at: today() }); if (o) o.own = true; } }
    if (d.status === sp.status && d.kind === sp.kind && typeOf(d) === typeOf(sp) && (d.rating | 0) === was && d.at === sp.at && (d.note || '').trim() === (sp.note || '').trim()) return; // nothing changed
    await commitSpot(d, d.name, { stay: true, own: !!o && o.own, say: r => { if (r.line !== 'Saved' || ch.at || ch.note != null) toast(r.line); }, draw: sid => {
      if (sid !== id) { if (det && det.id === id) det.id = sid; if (state.loc.spot === id) go({ spot: sid }, { replace: true, fly: false }); return; } // folded into another entry
      const s = state.spots[id]; if (!still || !det || det.id !== id) { if (state.view !== 'log') redrawSpot(); return; }
      const st = panel.querySelector('.pstamp.been'), b = panel.querySelector('#sd-day'), di = panel.querySelector('#sd-date'); if (di && det.at == null && s.at) di.value = s.at; if (st) st.textContent = window.Lookback ? Lookback.stamp(s) : `Been · ${niceDate(s.at)}`; if (b && s.status !== 'want') b.textContent = niceDate(s.at); detPhotos(); heroSync(s);
    } });
  }
  // an outing's day or photos go onto a visit in the log that nobody gave stars (js/fromphotos.js): its card asks for them first
  const unrated = id => { const s = state.spots[id]; return !!s && s.status === 'been' && !starNum(s) && !myStars(s); };
  async function starIt(id, n) { if (needsName()) await beforeWrite(); if (!state.canWrite || !unrated(id)) return; const d = editDraft(id); d.rating = n; await commitSpot(d, d.name, { stay: true, say: () => {} }); }
  function dropDet() { const d = det; det = null; if (d) queueMicrotask(() => leftSave(d.id, d)); } // the page left mid-caption or mid-date: it is saved all the same
  function openDet(id) {
    if (!det || det.id !== id) { det = { id, first: false, note: null, at: null, photos: '' }; if (rk && rk.mode === 'done') rk = null; redrawSpot(); }
    if (isPhone()) sheet.set('full', { quiet: true }); panel.scrollTop = 0; toastPlace();
  }
  // the long form for a spot: its name, place and the rest. A caption or a date still being typed is saved first
  async function longForm(id) { if (det && det.id === id && (det.note != null || det.at != null)) { if (needsName()) await beforeWrite(); saveDet(id, {}, true); } const s = state.spots[id]; if (s && state.canWrite) startLog({ hood: s.hood, sub: s.sub, edit: id }); }
  // the sheet's height changes at once between the small add sheet and any other screen, so it slides from where its top was
  let sliding = false;
  function addSlide() {
    if (!ADD_NEW || sliding || !isPhone()) return; const was = smallOpen(), top = sheetEl.getBoundingClientRect().top; sliding = true;
    requestAnimationFrame(() => { sliding = false; const now = smallOpen(); if (now === was || matchMedia('(prefers-reduced-motion: reduce)').matches) return; sheetEl.animate([{ transform: `translateY(${top - (window.innerHeight - sheetEl.offsetHeight)}px)` }, {}], { duration: 360, easing: 'cubic-bezier(.2, .8, .2, 1)' }); });
  }
  // the small add sheet is as tall as its content: there is no other height to drag it to
  if (ADD_NEW) for (const t of ['pointerdown', 'touchstart']) sheetEl.addEventListener(t, e => { if (smallOpen()) e.stopPropagation(); }, { capture: true, passive: true });
  // a spot just added: its page from the top, the details open, a small party (none for a bookmark). photos: '3 photos', or ''. undo: from photos only, the
  // banner's Undo (off until they are up, as undo does nothing before). addedPhotos: once they are up; true when the banner says it
  function addedSpot(id, photos, o, undo) {
    if (!Object.hasOwn(state.spots, id)) { go({ spot: id }, o || {}); return; } // folded into another entry, or deleted, by a sync while it was being saved: that entry's page, or the first screen
    det = { id, first: true, note: null, at: null, photos: photos || '', undo: undo || null, up: !!undo }; go({ spot: id }, Object.assign({ sheet: isPhone() ? 'full' : undefined }, o)); panel.scrollTop = 0; toastPlace(); if (window.Confetti && state.spots[id].status !== 'want') Confetti.burst({ count: 60, duration: 1.4 });
  }
  function addedPhotos(id, photos) { if (!det || det.id !== id) return false; det.photos = photos; det.up = false; detPhotos(); return !!panel.querySelector('#sd-undo'); }
  // ---- a spot's place among those of its list: its category, or its type within it (a movie is not ranked against a museum). Only the
  // picks make the order; stars are a separate thing. Each person has an order of their own, kept as the stars are (okToo): `rk`, a
  // number on the spot, lower is better, that counts only within one list, is its logger's (`by`); `rks` = [{ by, rk }] holds every other
  // named person's. `rk` is also the viewer's who gave no name, and anyone's on a spot with no logger. A spot without one has no place yet
  // for that person. commitSpot keeps them through an edit and drops them when the spot leaves the list (its category, type or status
  // changes). A new place is a number between its neighbours', so theirs stay as they are
  let rk = null; // the question on screen: { id, list, ids: the list's other ranked spots, best first, lo, hi: where it can still go, n: picks made, beat, lost: those it was compared with, skip: those too close to call, hist: the same before each answer (Back), tie: the one it was put next to, mode: 'ask' | 'stop' | 'save' | 'done', seen, said: its result was shown, t }
  let rkT = 0, lv = { l: '', tab: 'me' }; const RK_HOLD = 260; // rkT: a pick being shown, RK_HOLD ms, before what comes next is drawn. lv: the list view: its list, and whose order: 'me' | 'them' | 'both'
  let ra = null, raOff = false; // ra: rank all, one spot after another: { ids, i: the one asked about, total, list: that one only, or null, once: from the first screen's card, from: the view under it, done: those ranked, end, t: the timer to the next }. raOff: the card was put away
  const rkNum = v => typeof v === 'number' && isFinite(v) ? v : null, starNum = s => s.status === 'been' ? Math.max(0, Math.min(5, s.rating | 0)) : 0, canRank = s => s.status === 'been' && kindOf(s) !== 'other'; // (Other holds what has nothing in common, and a dropped pin starts there: it has no order)
  const rkFor = (s, name) => { const by = cleanName(s.by), n = !name ? otherWho(s) : by && !sameWho(name, by) ? name : ''; if (!n) return rkNum(s.rk); const e = okRks(s.rks, by).find(e => sameWho(e.by, n)); return e ? e.rk : null; }; // that person's number, or null; no name: the viewer's
  const rkOf = s => rkFor(s, '');
  const rkStars = (s, name) => s.status !== 'been' ? 0 : !name ? myStars(s) : sameWho(name, s.by) ? starNum(s) : (okToo(s.too, s.by).find(e => sameWho(e.by, name)) || {}).r || 0; // the stars beside a place in someone's order are that person's own: the viewer's (no name), or the one named
  function setRk(s, v) { const me = otherWho(s); if (!me) { s.rk = v; return; } const l = okRks(s.rks, s.by), i = l.findIndex(e => sameWho(e.by, me)); l.splice(i >= 0 ? i : l.length, i >= 0 ? 1 : 0, { by: me, rk: v }); s.rks = l; } // the viewer's, and nobody else's
  const listOf = s => { const t = typeOf(s); return kindOf(s) + (t ? ':' + t : ''); }, listLabel = l => { const [k, t] = l.split(':'); return t ? TYPES[k][t] : KINDS[k].label; }; // 'drink' (Drinks), 'drink:winery' (Winery)
  const cmpId = (a, b) => a < b ? -1 : a > b ? 1 : 0, inList = l => Object.keys(state.spots).filter(id => canRank(state.spots[id]) && listOf(state.spots[id]) === l);
  function ranking(l, name) { // the ids of a list's spots the viewer (or the person named) ranked, best first (the same number twice, from an older log or two phones: more of that person's stars first)
    const S = state.spots, at = new Map(inList(l).map(id => [id, rkFor(S[id], name)])); return [...at.keys()].filter(id => at.get(id) != null).sort((a, b) => at.get(a) - at.get(b) || rkStars(S[b], name) - rkStars(S[a], name) || cmpId(a, b));
  }
  function unranked(l) { // and of its others: most of the viewer's own stars first, then newest
    const S = state.spots, day = id => typeof S[id].at === 'string' ? S[id].at : ''; return inList(l).filter(id => rkOf(S[id]) == null).sort((a, b) => myStars(S[b]) - myStars(S[a]) || cmpId(day(b), day(a)) || cmpId(b, a));
  }
  const peersOf = id => ranking(listOf(state.spots[id])).filter(k => k !== id);
  const rankText = id => { const k = listOf(state.spots[id]), l = ranking(k); return `No. ${l.indexOf(id) + 1} of ${l.length} in ${esc(listLabel(k))}`; };
  const rankPlace = s => [s.hood, s.sub].find(x => x && x !== s.name) || ''; // (Dolores Park, in Dolores Park)
  const rankOpen = id => canRank(state.spots[id]) && rkOf(state.spots[id]) == null; // it could be ranked, and is not
  const rankersOf = s => (otherWho(s) && rkNum(s.rk) != null ? [cleanName(s.by)] : []).concat(okRks(s.rks, s.by).map(e => e.by)).filter(n => !sameWho(n, who())); // the others who ranked it
  const rankToo = id => { const l = listOf(state.spots[id]), a = rankersOf(state.spots[id]).slice(0, 2).map(n => `${esc(n)}: No. ${ranking(l, n).indexOf(id) + 1}`); return a.length ? `<p class="rk-too">${a.join(' · ')}</p>` : ''; }; // and its place in theirs, under the viewer's
  function rankOther(l) { const n = new Map(); for (const id of inList(l)) for (const w of rankersOf(state.spots[id])) { const e = n.get(w.toLowerCase()) || { w, c: 0 }; e.c++; n.set(w.toLowerCase(), e); } return ([...n.values()].sort((a, b) => b.c - a.c || cmpId(a.w, b.w))[0] || { w: '' }).w; } // the other person with the most ranked in a list, or ''
  function rankStart(id) { const ids = peersOf(id); clearTimeout(rkT); rkT = 0; rk = { id, list: listOf(state.spots[id]), ids, lo: 0, hi: ids.length, n: 0, beat: [], lost: [], skip: [], hist: [], mode: 'ask', seen: false, t: performance.now() }; if (!ids.length) return rankSave(id); } // (the first of its list is No. 1: nothing to ask)
  // which of the others to ask about: of those it can still go beside and that were not too close to call, the nearest the middle; -1 for none left
  const rankVs = (q, lo = q.lo, hi = q.hi) => { const m = (lo + hi) >> 1; let k = -1; for (let i = lo; i < hi; i++) if (!q.skip.includes(q.ids[i]) && (k < 0 || Math.abs(i - m) < Math.abs(k - m))) k = i; return k; };
  const rankMost = (q, lo, hi) => { const k = rankVs(q, lo, hi); return k < 0 ? 0 : 1 + Math.max(rankMost(q, lo, k), rankMost(q, k + 1, hi)); }; // the most picks there can still be
  // a save put this spot in another list, or in none: the question comes by itself when a spot just added, or just been to, is in a list
  // for the first time (or was being asked about), and has something to be compared with; else Rank it is offered
  function rankAfter(id, prev) {
    const s = state.spots[id], mine = rk && rk.id === id ? rk : null; if (mine && mine.said) rk = null; /* another save: its result was seen */ if (!s || prev && prev.status === s.status && listOf(prev) === listOf(s)) return;
    const open = !!mine && mine.mode === 'ask', first = !mine && (!prev || prev.status !== 'been' || !!det && det.id === id && det.first && rkOf(prev) == null); // (a pin starts in Other, a new bar among the untyped Drinks: asked once it is in a list with something to be compared with)
    if (canRank(s) && (open || first) && peersOf(id).length) rankStart(id); else if (open) rk = null;
  }
  function rankCard(id) {
    const s = state.spots[id]; if (!s || !canRank(s)) return ''; const mine = rk && rk.id === id; if (mine && !rk.seen) { rk.seen = true; rk.t = performance.now(); } // t: from when it is on screen, for a double tap on the star that led here
    if (mine && rk.mode === 'ask' && state.canWrite) {
      const now = peersOf(id); if (rk.list !== listOf(s) || rk.ids.some(k => !now.includes(k))) { if (now.length || ra) { rankStart(id); rk.seen = true; } else rk = null; } // (a sync changed one of them meanwhile)
      if (rk && rk.mode === 'ask') return rankAsk(rk);
    }
    if (mine && rk && rk.mode === 'save') return `<section class="rk rk-wait" id="rk" role="status" tabindex="-1"><p class="rk-1">${ICON.rank}Ranking…</p></section>`;
    if (mine && rk && rk.mode === 'done' && !rankOpen(id)) return rankResult(id);
    if (!det || det.id !== id) return ''; // closed details: rankLine says it
    return rankOpen(id) ? (state.canWrite || rankToo(id) ? `<div class="rk-w" id="rk">${state.canWrite ? `<p class="rk-1">${rankBtn('Rank it')}</p>` : ''}${rankToo(id)}</div>` : '') : `<div class="rk-w" id="rk" role="status" tabindex="-1"><p class="rk-1">${ICON.rank}${rankText(id)}${againBtn(id)}</p>${rankToo(id)}</div>`;
  }
  const rankPic = id => { const k = KINDS[kindOf(state.spots[id])], p = spotPhoto(id, true); return `<span class="rk-ph" style="--c:${k.c}" data-rph="${esc(id)}" aria-hidden="true"><i>${k.e}</i>${p && p.d ? `<img alt="" src="${esc(p.d)}">` : ''}</span>`; }; // its photo, over its category's colour (one still on its way is slipped in by rankPhotos)
  function rankAsk(q) { // the two of them side by side, the one being ranked always on the left
    const n = q.n + q.skip.length + 1, most = Math.max(Math.ceil(Math.log2(q.ids.length + 1)), n - 1 + rankMost(q, q.lo, q.hi)); // (one skipped can take a question more)
    const card = (v, id) => { const s = state.spots[id], r = rkStars(s, ''), p = rankPlace(s), day = niceDate(s.at); return `<button type="button" class="rk-c" data-rk="${v}">${rankPic(id)}<span class="rk-ck" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span><span class="rk-t"><b>${esc(s.name)}</b><small>${p ? `<span>${esc(p)}</span>` : ''}${day ? `<span>${p ? '&nbsp;· ' : ''}${esc(day)}</span>` : ''}</small>${r ? `<span class="rk-st"><span aria-hidden="true">${'★'.repeat(r)}</span><span class="sr">${r} of 5 stars</span></span>` : ''}</span></button>`; };
    return `<section class="rk" id="rk" aria-label="Rank it"><p class="rk-e">${esc(listLabel(q.list))} · Question ${n} of ${most > 1 ? 'up to ' : ''}${most}</p><p class="rk-q" id="rk-q">Which was better?</p>
      <div class="rk-two" role="group" aria-labelledby="rk-q">${card('me', q.id)}<span class="rk-or" aria-hidden="true">or</span>${card('it', q.ids[rankVs(q)])}</div>
      <div class="rk-acts"><button type="button" class="sd-more" data-rk="back"${q.hist.length ? '' : ' style="visibility:hidden"'}>Back</button><button type="button" class="sd-more" data-rk="skip">Too close to call</button><button type="button" class="sd-more" data-rk="stop">Not now</button></div></section>`;
  }
  const rankLad = (l, i, at) => `<li${i === at ? ' class="on"' : ''}><span class="rk-n">${i + 1}</span><span>${esc(state.spots[l[i]].name)}</span></li>`; // a line of the ladder: a place, and who has it
  function rankResult(id) { // the place just given, between its neighbours; until the page is left, or changed by another save
    const k = listOf(state.spots[id]), l = ranking(k), i = l.indexOf(id), tie = rk.tie && l.includes(rk.tie) ? state.spots[rk.tie].name : ''; if (!rk.said) { rk.said = true; rk.t = performance.now(); }
    return `<section class="rk rk-res" id="rk" aria-label="Its place" tabindex="-1"><p class="rk-big" role="status"><b>No. ${i + 1}</b> <span>${l.length > 1 ? `of ${l.length} in` : 'First in'} ${esc(listLabel(k))}</span></p>${tie ? `<p class="rk-too">Too close to call with ${esc(tie)}: placed next to it</p>` : ''}
      ${l.length > 1 || ra ? `<ol class="rk-lad">${[i - 1, i, i + 1].filter(j => l[j]).map(j => rankLad(l, j, i)).join('')}</ol>` : ''}${rankToo(id)}
      <div class="rk-acts">${ra ? '<button type="button" class="sd-more" data-rk="next">Next</button>' : `<button type="button" class="sd-more" data-rk="list">See the list</button>${againBtn(id)}`}</div></section>`;
  }
  const rankBtn = says => `<button type="button" class="sd-more" data-rk="start">${says}</button>`, againBtn = id => state.canWrite && peersOf(id).length ? rankBtn('Rank again') : ''; // (the only one ranked has nothing to be ranked against)
  function rankLine(id) { // on the page itself: its place, or Rank it, and the way into the list
    const s = state.spots[id]; if (!canRank(s) || rk && rk.id === id && (state.canWrite && (rk.mode === 'ask' || rk.mode === 'save') || rk.mode === 'done' && !rankOpen(id))) return '';
    if (!rankOpen(id)) { const text = rankText(id); return `<p class="rk-line"><button type="button" class="rk-pos" data-rk="list" aria-label="${text}: see the list">${ICON.rank}${text}<span class="chev"></span></button>${againBtn(id)}</p>${rankToo(id)}`; }
    return `<p class="rk-line">${state.canWrite ? `<button type="button" class="rk-pos" data-rk="start">${ICON.rank}Rank it</button>` : ''}<button type="button" class="sd-more" data-rk="list">See the ${esc(listLabel(listOf(s)))} list</button></p>${rankToo(id)}`;
  }
  const rankOn = id => ra ? state.view === 'rankall' : state.loc.spot === id && !state.view; // where it is asked about is on screen
  const seeRank = () => go(state.loc, { view: 'rank', fly: false, replace: true, sheet: isPhone() ? 'full' : undefined });
  function wireRank(id) { // id: the spot the panel is about; null on the first screen, in a list and at the end of rank all
    panel.querySelectorAll('[data-rk]').forEach(b => { if (b._rk) return; b._rk = true; b.addEventListener('click', e => {
      const v = b.dataset.rk; if (v === 'all') { rankAllOpen(null, true); return; } if (v === 'later') { rankOnceOff(); render(); return; } if (v === 'these') { rankAllOpen(lv.l); return; }
      if (v === 'lists') { const s = state.spots[state.loc.spot]; lv = { l: b.dataset.l, tab: 'me' }; if (s && listOf(s) !== lv.l) state.loc = { region: 'all' }; seeRank(); panel.scrollTop = 0; return; }
      if (v === 'list') { seeRank(); const c = panel.querySelector('.rk-rows [aria-current]'); panel.scrollTop = 0; if (c) c.scrollIntoView({ block: 'nearest' }); return; }
      if (v === 'next') { if (e) e.stopPropagation(); rankSaid(); return; }
      if (!state.canWrite || !state.spots[id]) return;
      if (v === 'start') { const ask = () => { rankStart(id); if (det && det.id === id) rankDraw(id); else { redrawSpot(); panel.scrollTop = 0; const f = panel.querySelector('#rk [data-rk]'); if (f) f.focus({ preventScroll: true }); } }; if (needsName()) beforeWrite().then(() => { if (state.canWrite && state.spots[id] && rankOn(id)) ask(); }); else ask(); return; } // (whose order it is, before the first question)
      rankAct(id, v);
    }); });
    const c = panel.querySelector('#rk'); if (c && !c._rk) { c._rk = true;
      c.addEventListener('keydown', e => { const v = { ArrowLeft: 'me', ArrowRight: 'it', s: 'skip', S: 'skip', Escape: 'stop' }[e.key]; if (!v || e.metaKey || e.ctrlKey || e.altKey || !rk || rk.id !== id || rk.mode !== 'ask') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) rankAct(id, v); }); // (Escape here is Not now, not a level up)
      if (ra && rk && rk.mode === 'done') c.addEventListener('click', rankSaid); // rank all: a tap anywhere on the result goes on
    }
    rankPhotos();
  }
  function rankAct(id, v) { // an answer to the question on screen, or what is under it
    const q = rk; if (!q || q.id !== id || q.mode !== 'ask' || !state.canWrite || !state.spots[id]) return; if (v === 'me' || v === 'it' || v === 'skip') return rankPick(id, v);
    if (performance.now() - q.t < 350) return; q.t = performance.now();
    if (v === 'back') { if (q.hist.length) { Object.assign(q, q.hist.pop()); rankDraw(id); } } else if (ra) return rankAllNext(); else { q.mode = 'stop'; rankDraw(id); } // Not now: it has the place it had, or none
  }
  // only the card changes, in place: the photo or the map above it is not drawn again. v: the answer just given: the card picked is
  // marked for a moment before what comes next is drawn, and the next one to compare with slides in
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rankDraw(id, v) {
    let el = panel.querySelector('#rk'); const won = el && (v === 'me' || v === 'it') && !calm() && el.querySelector(`.rk-two [data-rk="${v}"]`), held = !!el && el.contains(document.activeElement);
    if (won) { el.classList.add('picked'); won.classList.add('won'); clearTimeout(rkT); rkT = setTimeout(() => { rkT = 0; if (rankOn(id)) rankDraw(id, 'next'); }, RK_HOLD); return; }
    if (rkT) return; // (once the pick was shown)
    const on = rk && rk.id === id && (rk.mode === 'ask' || rk.mode === 'save' || rk.mode === 'done');
    if (ra ? !el || !rk || ra.end || !panel.querySelector('#ra') : !el || !(on || det && det.id === id)) { if (ra) render(); else redrawSpot(); }
    else {
      if (ra) id = rk.id; painted = null; el.outerHTML = rankCard(id); // (the page is no longer as paint() left it)
      if (ra) { rankAllHead(); panel.querySelector('#ra .bar i').style.width = rankAllPct(); } wireRank(id); detPhotos();
    }
    el = panel.querySelector('#rk'); const f = held && el && (el.querySelector('.rk-two button, [data-rk="next"]') || (el.hasAttribute('tabindex') ? el : el.querySelector('button'))); if (f) f.focus({ preventScroll: true });
    const it = (v === 'next' || v === 'skip') && el && !calm() && el.querySelector('.rk-two [data-rk="it"]'); if (it) it.classList.add('in'); if (v && rk && rk.mode === 'ask') rk.t = performance.now();
  }
  // the photos of the cards and the rows on screen that were not in yet: asked for as they come into view (spotPhoto queues them), and
  // looked for a few seconds. A row without a photo keeps none
  let rkIo = null, rkPt = 0;
  function rankPhotos() {
    if (rkIo) { rkIo.disconnect(); rkIo = null; } clearTimeout(rkPt); const els = [...panel.querySelectorAll('[data-rph]')].filter(el => !el.querySelector('img')); if (!els.length || state.store !== 'sync' || typeof IntersectionObserver !== 'function') return;
    const near = new Set(), look = () => { clearTimeout(rkPt); let left = false; for (const el of near) { const p = el.isConnected ? spotPhoto(el.dataset.rph, true) : null; if (p && p.d) { near.delete(el); rkIo && rkIo.unobserve(el); (el.querySelector('.rk-sq') || el).insertAdjacentHTML('beforeend', `<img alt="" src="${esc(p.d)}">`); } else if (!el.isConnected || (el._look = (el._look | 0) + 1) > 20) near.delete(el); else left = true; } if (left) rkPt = setTimeout(look, 400); };
    rkIo = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) near.add(e.target); else near.delete(e.target); look(); }, { root: panel }); els.forEach(el => rkIo.observe(el));
  }
  function rankPick(id, v) { // one answer, 'me', 'it' or 'skip' (too close to call): the next question, or the place it gives
    const q = rk; if (performance.now() - q.t < 350) return; // the second tap of a double tap is not an answer to the next question
    const at = rankVs(q), k = q.ids[at]; if (at < 0) return; q.hist.push({ lo: q.lo, hi: q.hi, n: q.n, beat: q.beat.slice(), lost: q.lost.slice(), skip: q.skip.slice() });
    if (v === 'skip') q.skip.push(k); else { if (v === 'me') { q.beat.push(k); q.hi = at; } else { q.lost.push(k); q.lo = at + 1; } q.n++; } q.t = performance.now();
    if (rankVs(q) >= 0) rankDraw(id, v); else return rankSave(id, v);
  }
  // the place is a number among the others', and may number them afresh, so the shared log is read first: one that another phone ranked,
  // edited or deleted since is not put back as it was here. With no answer in 4 s, or offline, it goes on with the log as it is here
  let readAt = -Infinity; // when it was last read so: rank all does not read it again within RK_READ ms, except before it numbers a list afresh
  const RK_READ = 30000, readLog = () => state.store === 'sync' && docRef && docRef.read ? Promise.race([Promise.resolve(docRef.read()).then(ok => { if (ok !== false) readAt = performance.now(); }), new Promise(r => setTimeout(r, 4000))]) : null; // a read that failed is not one to go by
  async function rankSave(id, v, q = rk, run = ra) { // run: the rank all it is part of, if any
    const show = v => { if (rankOn(id)) rankDraw(id, v); }, drop = () => { if (rk !== q) return; if (run && run === ra) rankAllNext(); else { rk = null; show(); } }; q.mode = 'save'; show(v);
    if (needsName()) await beforeWrite(); const old = !!run && performance.now() - readAt < RK_READ; if (!old) await readLog(); const S = state.spots; if (!state.canWrite || !Object.hasOwn(S, id)) { drop(); return; }
    if (!canRank(S[id]) || listOf(S[id]) !== q.list) { drop(); return; } // it left the list meanwhile
    const ids = peersOf(id), said = q.beat.concat(q.lost, q.skip); // the list as it is now: one that is gone, or in another list meanwhile, does not count
    if (ids.length && !ids.some(k => said.includes(k))) { if (rk === q) { rankStart(id); show(); } return; } // none of those compared is left, but others are: asked again
    const lo = Math.max(...q.lost.map(k => ids.indexOf(k) + 1), 0), hi = Math.min(...q.beat.map(k => ids.indexOf(k)).filter(i => i >= 0), ids.length), mid = (lo + hi) >> 1, tie = q.skip.map(k => ids.indexOf(k)).filter(i => i >= lo && i < hi).reduce((b, i) => b < 0 || Math.abs(i - mid) < Math.abs(b - mid) || Math.abs(i - mid) === Math.abs(b - mid) && i < b ? i : b, -1); // tie: of those too close to call that it can still go beside, the one nearest the middle (all of a list too close: its middle, not its end)
    const at = tie >= 0 ? tie + 1 : lo < hi ? (lo + hi) >> 1 : lo; q.tie = tie >= 0 ? ids[tie] : null; // just below that one (lo < hi with none only when another phone ranked one in between: the middle)
    const a = at ? rkOf(S[ids[at - 1]]) : null, b = at < ids.length ? rkOf(S[ids[at]]) : null, keys = { [id]: a != null && b != null ? (a + b) / 2 : a != null ? a + 1 : b != null ? b - 1 : 1 };
    const seq = ids.slice(0, at).concat(id, ids.slice(at)), val = k => k === id ? keys[id] : rkOf(S[k]); if (seq.some((k, i) => i && !(val(k) - val(seq[i - 1]) > 1e-9))) seq.forEach((k, i) => { keys[k] = i + 1; }); // no room left between two of them (or the same number twice): numbered afresh
    if (Object.keys(keys).length > 1 && state.store === 'sync' && typeof navigator !== 'undefined' && navigator.onLine === false) { drop(); toast('Offline: this list cannot be ranked right now. Try again when you are back online.', 4000); return; } // numbering the others afresh writes them all: not on a log that could not be read (one deleted elsewhere would come back)
    if (Object.keys(keys).length > 1 && old) { readAt = -Infinity; return rankSave(id, '', q, run); }
    q.mode = 'done'; if (run) run.done.push(id); const d = editDraft(id); await commitSpot(d, d.name, { stay: true, rk: keys, say: () => {}, draw: () => {
      show(); if (!rankOn(id) || rk !== q) return; if (at === 0 && seq.length > 2 && window.Confetti) Confetti.burst({ count: 60, duration: 1.4 }); // the new No. 1 of three or more
      if (run && run === ra) { if (run.once && !run.ids.slice(run.i + 1).some(k => Object.hasOwn(state.spots, k) && rankOpen(k))) rankOnceOff(); clearTimeout(run.t); run.t = setTimeout(() => { if (run === ra) rankAllNext(); }, RA_SHOW + (rkT ? RK_HOLD : 0)); }
    } });
  }
  // the whole list in order, opened from a spot's own page or from the end of rank all (no id: lv.l); those without a place yet under it,
  // unnumbered. When someone else ranked spots of it too: whose order, or both side by side
  const rankSq = (x, p) => { const k = KINDS[kindOf(state.spots[x])]; return `<span class="rk-sq" style="--c:${k.c}" aria-hidden="true"><i>${k.e}</i>${p && p.d ? `<img alt="" src="${esc(p.d)}">` : ''}</span>`; }; // its photo over its category's colour, so the names line up with or without one
  function renderRank(id) {
    const l = id ? listOf(state.spots[id]) : lv.l, other = rankOther(l); if (lv.l !== l) lv = { l, tab: 'me' }; const tab = other ? lv.tab : 'me', ids = ranking(l, tab === 'them' ? other : ''), rest = tab === 'me' ? unranked(l) : [];
    const row = (x, n, rt) => { const s = state.spots[x], r = rkStars(s, tab === 'them' ? other : ''), p = n ? spotPhoto(x) : null; return `<li><button type="button" class="row" data-go='${attr({ spot: x })}'${n && !(p && p.d) ? ` data-rph="${esc(x)}"` : ''}${x === id ? ' aria-current="true"' : ''}>${rt ? '' : `<span class="rk-n">${n}</span>${n ? rankSq(x, p) : ''}`}<span class="nm">${esc(s.name)}<small>${esc(rankPlace(s))}</small></span>${rt ? `<span class="rt">${rt}</span>` : `<span class="rt"${r ? ` role="img" aria-label="${r} of 5 stars"` : ''}>${r ? '★'.repeat(r) : tab === 'them' ? '' : 'Not rated'}</span>`}</button></li>`; };
    const seg = other ? `<div class="seg rk-seg" role="group" aria-label="Whose order">${[['me', 'Yours'], ['them', esc(other) + "'s"], ['both', 'Both']].map(([k, t]) => `<button type="button" data-lv="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div>` : '';
    setHead({ eyebrow: 'Ranked', title: esc(listLabel(l)), onBack: () => go(state.loc, { replace: true, fly: false }) });
    panel.innerHTML = `${seg}${tab === 'both' ? rankBoth(ids, ranking(l, other), other, row) : ids.length ? `<ol class="rows rk-rows rk-top">${ids.map((x, i) => row(x, i + 1)).join('')}</ol>` : ''}${rest.length ? `<h3>Not ranked yet${state.canWrite ? '<button type="button" class="act" data-rk="these">Rank these</button>' : ''}</h3><ul class="rows rk-rows">${rest.map(x => row(x, '')).join('')}</ul>` : ''}<p class="empty rk-how">Your picks make the order. Stars do not change it.</p>`;
    panel.querySelectorAll('[data-lv]').forEach(b => b.addEventListener('click', () => { lv.tab = b.dataset.lv; render(); const f = panel.querySelector(`[data-lv="${lv.tab}"]`); if (f) f.focus({ preventScroll: true }); })); wireRank(null);
  }
  function rankBoth(mine, theirs, name, row) { // the spots both ranked, by the mean of their two places (the viewer's first on a tie), and what they say about the two of you
    const at = new Map(theirs.map((x, i) => [x, i + 1])), two = mine.map((x, i) => ({ x, a: i + 1, b: at.get(x) })).filter(e => e.b).sort((p, q) => p.a + p.b - q.a - q.b || p.a - q.a), nm = x => esc(state.spots[x].name); if (!two.length) return '<p class="empty">Nothing you have both ranked yet.</p>';
    [...two].sort((p, q) => p.a - q.a).forEach((e, i) => { e.ra = i + 1; }); [...two].sort((p, q) => p.b - q.b).forEach((e, i) => { e.rb = i + 1; }); // what they say goes by each one's order among these alone: one of you having ranked more spots is not a disagreement
    const gap = e => Math.abs(e.ra - e.rb), wide = e => Math.abs(e.a - e.b), same = two.filter(e => e.ra === e.rb).length, far = two.reduce((m, e) => gap(e) > gap(m) || gap(e) === gap(m) && wide(e) > wide(m) ? e : m), says = [mine[0] === theirs[0] ? `You both put ${nm(mine[0])} first.` : same ? `You agree on ${same} of ${two.length}.` : '', gap(far) >= 2 ? `Furthest apart: ${nm(far.x)} (you No. ${far.a}, ${esc(name)} No. ${far.b}).` : ''].filter(Boolean);
    return `${says.length ? `<p class="rk-says">${says.join(' ')}</p>` : ''}<ol class="rows rk-rows rk-both">${two.map(e => row(e.x, '', `You ${e.a} · ${esc(name)} ${e.b}`)).join('')}</ol>`;
  }
  // ---- rank all: every spot of the viewer's that could be ranked and is not, one after another, the same question each time. Each is saved
  // as it is placed, so it can be stopped anywhere. Offered once, by a card on the first screen; any list's "Not ranked yet" has its own
  const RA_KEY = 'sbs-rankall', RA_SHOW = 1200; // this device: the card was put away, or its session done. RA_SHOW: how long a result stays before the next spot
  function rankQueue(list) { // list by list, the one with most of them first
    const n = new Map(); for (const id in state.spots) if (rankOpen(id)) { const l = listOf(state.spots[id]); if (!list || l === list) n.set(l, (n.get(l) || 0) + 1); } return [...n.keys()].sort((a, b) => n.get(b) - n.get(a) || cmpId(a, b)).flatMap(l => unranked(l));
  }
  const rankOnceOff = () => { raOff = true; try { localStorage.setItem(RA_KEY, '1'); } catch (e) {} };
  function rankOnce() { // the card on the first screen (it looks as js/lookback.js's do)
    if (raOff || !ADD_NEW || !state.canWrite) return ''; try { if (localStorage.getItem(RA_KEY)) return ''; } catch (e) {} const q = rankQueue(), m = new Set(q.map(id => listOf(state.spots[id]))).size; if (q.length < 3) return '';
    return `<section class="lk-otd rk-once" aria-label="Rank your spots"><div class="lk-otd-go"><span class="lk-th" style="--c:var(--accent)" aria-hidden="true"><i>🏆</i></span><span class="lk-otd-t"><b>Rank your spots</b><span>${q.length} spots in ${m} ${m === 1 ? 'list' : 'lists'}. A few taps each; stop any time.</span></span></div><div class="rk-once-a"><button type="button" class="btn accent" data-rk="all">Start</button><button type="button" class="sd-more" data-rk="later">Not now</button></div></section>`;
  }
  const rankAllSet = (list, once) => { const ids = rankQueue(list); rk = null; ra = { ids, i: -1, total: ids.length, list: list || null, once: !!once, from: state.view === 'rankall' ? null : state.view, done: [], end: false, t: 0 }; if (performance.now() - readAt >= RK_READ) readLog(); };
  async function rankAllOpen(list, once) { if (!state.canWrite) return; if (needsName()) await beforeWrite(); if (!state.canWrite) return; rankAllSet(list, once); go(state.loc, { view: 'rankall', fly: false, replace: true, sheet: isPhone() ? 'full' : undefined }); panel.scrollTop = 0; }
  const rankAllBack = () => go(state.loc, { view: ra && ra.from || undefined, replace: true, fly: false }); // where it was opened from
  function rankAllStep() { // on to the next that still has no place (one ranked, deleted or put elsewhere meanwhile is passed over), or the end
    const s = ra, open = id => Object.hasOwn(state.spots, id) && rankOpen(id); clearTimeout(s.t); rk = null; do s.i++; while (s.i < s.total && !open(s.ids[s.i])); if (s.i < s.total && state.canWrite) return rankStart(s.ids[s.i]);
    s.end = true; s.left = s.ids.filter(open).length; if (s.once && s.i >= s.total) rankOnceOff(); if (s.done.length && window.Confetti) Confetti.burst({ count: 60, duration: 1.4 });
  }
  function rankAllNext() { const s = ra; if (!s || s.end) return; const p = rankAllStep(); if (ra === s && state.view === 'rankall') { rankDraw(rk ? rk.id : null); if (s.end) panel.scrollTop = 0; } return p; }
  function rankSaid() { if (ra && rk && rk.mode === 'done' && performance.now() - rk.t >= 350) rankAllNext(); } // the result was tapped (not by the second tap of a double tap on a card)
  const rankAllPct = () => `${((ra.i + (rk && rk.mode === 'done' ? 1 : 0)) / Math.max(1, ra.total) * 100).toFixed(1)}%`;
  const rankAllHead = () => setHead(ra.end ? { eyebrow: 'Rank your spots', title: !ra.done.length ? 'None ranked' : ra.left ? `${ra.done.length} ranked` : 'All ranked', onBack: rankAllBack } : { eyebrow: `${ra.i + 1} of ${ra.total}`, title: esc(listLabel(rk.list)), onBack: rankAllBack });
  function renderRankAll() {
    if (!ra) rankAllSet(null); if (!ra.end && (!rk || !Object.hasOwn(state.spots, rk.id) || !canRank(state.spots[rk.id]) || !state.canWrite && rk.mode === 'ask')) rankAllStep();
    const card = ra.end ? rankAllEnd() : rankCard(rk.id); rankAllHead(); panel.innerHTML = `<div id="ra">${ra.end ? '' : `<div class="progress"><div class="bar"><i style="width:${rankAllPct()}"></i></div></div>`}${card}</div>`; wireRank(ra.end ? null : rk.id);
  }
  function rankAllEnd() { // each list of the session, the longest first, with its best three
    const ls = [...new Set(ra.ids.filter(id => Object.hasOwn(state.spots, id) && canRank(state.spots[id])).map(id => listOf(state.spots[id])))].map(l => [l, ranking(l)]).filter(e => e[1].length).sort((a, b) => b[1].length - a[1].length); if (!ls.length) return '<p class="empty">Your spots wait under "Not ranked yet" in each list.</p>';
    return `${ls.map(([l, r]) => `<h3>${esc(listLabel(l))} <span class="n">${r.length}</span></h3><ol class="rk-lad">${r.slice(0, 3).map((_, i) => rankLad(r, i)).join('')}</ol>`).join('')}<div class="actions rk-end"><button type="button" class="btn primary" data-rk="lists" data-l="${esc(ls[0][0])}">See your lists</button></div>`;
  }
  async function rateToo(id, n) { // Me too (n 0), or the viewer's own stars: their entry in spot.too, never the logger's rating
    const s = state.spots[id], me = s && otherWho(s); if (!me || !state.canWrite || s.status !== 'been') return;
    const too = okToo(s.too, s.by), i = too.findIndex(e => sameWho(e.by, me)), e = n >= 1 && n <= 5 ? { by: me, r: n } : i >= 0 ? too[i] : { by: me };
    if (i >= 0) too[i] = e; else too.push(e); s.too = too;
    const a = document.activeElement, kept = a && panel.contains(a) && a.matches('#me-too, [data-vr]'); render(); if (kept) { const f = panel.querySelector(`[data-vr="${n || 1}"]`); if (f) f.focus(); } toast(n ? `${s.name}: ${VERDICT[n]}` : `${s.name}: you have been too`, 2000); await persist();
  }
  // ---- a spot that is really a road: "Move to a road" on its page, beside Delete (the shared log only, where roads exist) ----
  // The roads offered, nearest first, three at most: the log's own whose line passes within 150 m of the spot, then the named roads
  // the map tiles have within 150 m (Roads.nearby: only the position goes out, as for the street map). A tap moves the spot: a road
  // not in the log is added first (explored on the spot's day when the spot was been, with its note), the spot's photos are copied
  // onto the road (js/photos.js copy: all or nothing; those of the entries folded into it too) and pinned at the spot's point of the
  // road, a road in the log that was not explored becomes explored on that day and takes the note when it has none, and the spot
  // leaves the log (removeSpot: its own photos go once that is saved). Nothing of the spot is lost before its photos are on the road:
  // a road that cannot be found, or photos that cannot be copied, leave the spot as it was. Undo, in the toast: the spot back as it
  // was, its photos copied back and taken off the road, a road this move added removed, another's stamp and note as they were.
  const MV_NEAR = 150, MV_N = 3;
  let mv = null; // { id: the spot, ac, found: null (looking) | false (failed) | [Roads.nearby rows], busy: the road's name while moving }
  const canMove = sp => !!sp && roadsOn() && state.canWrite && okLL(sp.lat, sp.lon) && typeof Roads.nearby === 'function' && !!window.Photos && typeof Photos.copy === 'function' && typeof Photos.owed === 'function';
  function dropMove() { if (!mv || mv.busy) return; mv.ac.abort(); mv = null; } // (a move under way ends by itself)
  function openMove(id) {
    const sp = state.spots[id]; if (!canMove(sp)) return;
    if (mv && mv.id === id) { if (mv.busy) return; if (mv.found !== false) { dropMove(); drawMove(id); return; } dropMove(); } // a second tap closes the list (after a failure: asks again)
    else if (mv) { if (mv.busy) return; dropMove(); }
    const m = mv = { id, ac: new AbortController(), found: null, busy: null };
    Roads.nearby(sp.lon, sp.lat, { signal: m.ac.signal, radius: MV_NEAR, limit: MV_N }).then(rows => Array.isArray(rows) ? rows : [], () => false).then(rows => { if (mv !== m) return; m.found = rows; drawMove(id); });
    drawMove(id);
  }
  function moveRows(sp, found) {
    const out = [], keys = new Set(), pad = MV_NEAR / 111000, cos = Math.cos(sp.lat * Math.PI / 180) || 1;
    for (const rid in state.roads) {
      const r = state.roads[rid]; if (sp.lon < r.box[0] - pad / cos || sp.lon > r.box[2] + pad / cos || sp.lat < r.box[1] - pad || sp.lat > r.box[3] + pad) continue; // (the box first: no measuring a road that cannot be near)
      const d = Roads.snap(r, sp.lon, sp.lat).d; if (d <= MV_NEAR) { out.push({ id: rid, name: r.name, d }); keys.add(roadNameKey(r.name)); }
    }
    for (const r of Array.isArray(found) ? found : []) {
      if (!r || typeof r.name !== 'string' || !okLL(r.lat, r.lon)) continue; const k = roadNameKey(r.name); if (keys.has(k)) continue; keys.add(k);
      const have = savedRoad(r, k); out.push(have ? { id: have, name: state.roads[have].name, d: r.d } : { r, name: r.name, d: r.d }); // a road of that name in the log is that road
    }
    return out.sort((a, b) => a.d - b.d).slice(0, MV_N);
  }
  const awayM = d => d < 1000 ? Math.max(1, Math.round(d)) + ' m away' : (d / 1000).toFixed(1) + ' km away';
  function drawMove(id) {
    const slot = panel.querySelector('#mv-roads'), btn = panel.querySelector('#mv-road'), sp = state.spots[id]; if (!slot || !btn) return;
    const m = mv && mv.id === id && sp ? mv : null; slot.hidden = !m; btn.setAttribute('aria-expanded', String(!!m)); if (!m) { slot.innerHTML = ''; return; }
    if (m.found === null) { slot.innerHTML = '<h3>Which road?</h3><p class="empty">Looking for roads…</p>'; return; }
    const rows = m.rows = moveRows(sp, m.found);
    if (!rows.length && m.found === false) { slot.innerHTML = '<h3>Couldn’t load roads <button type="button" class="act">Retry</button></h3>'; slot.querySelector('button').onclick = () => openMove(id); return; }
    if (!rows.length) { slot.innerHTML = `<h3>Which road?</h3><p class="empty">No named road within ${MV_NEAR} m of this spot.</p>`; return; }
    slot.innerHTML = `<h3>Which road?</h3><ul class="rows">${rows.map((x, i) => `<li><button type="button" class="row rdrow" data-mv="${i}"${m.busy ? ' disabled' : ''}><span class="ic rd">${ICON.road}</span><span class="nm">${esc(x.name)}<small>${esc(awayM(x.d) + (x.id ? ' · in your log' : ''))}</small></span><span class="rt pin-action">Move to road</span></button></li>`).join('')}</ul>`
      + (m.busy ? `<p class="mv-say" role="status">Moving to ${esc(m.busy)}…</p>` : '<p class="mv-say">Moving puts this spot’s photos and its date on the road and takes the spot out of your log. You can undo it.</p>');
    slot.querySelectorAll('[data-mv]').forEach(b => b.addEventListener('click', () => moveToRoad(id, m.rows[+b.dataset.mv])));
  }
  // every photo of these [from, to, only] pairs, or none: what was copied comes off again when a later pair fails
  async function copyAll(pairs) {
    const made = [];
    try { for (const [from, to, only] of pairs) { const g = await Photos.copy(from, to, only); if (g.ids.length) made.push({ from, to, ids: g.ids, nv: g.nv }); } return made; }
    catch (e) { for (const g of made) for (const pid of g.ids) await Photos.remove(g.to, pid).catch(() => {}); throw e; }
  }
  const liveRoad = rid => roadsOn() && Object.hasOwn(state.roads, rid) ? state.roads[rid] : null;
  async function moveToRoad(id, x) {
    const m = mv; if (!m || m.id !== id || m.busy || !x || !canMove(state.spots[id])) return;
    if (needsName()) { await beforeWrite(); if (mv !== m || m.busy || !canMove(state.spots[id])) return; }
    const end = say => { m.busy = null; if (mv === m) { if (state.spots[id]) drawMove(id); else mv = null; } if (say) toast(say, 5000); };
    m.busy = x.name; drawMove(id);
    try { await moveNow(m, id, x, end); } catch (e) { console.warn('move to a road failed', e); end('Could not move it. Try again.'); } // (never left busy: the list would stay shut)
  }
  async function moveNow(m, id, x, end) {
    const sp0 = state.spots[id], been = sp0.status !== 'want', day = realDay(sp0.at) && sp0.at <= today() ? sp0.at : today();
    if (window.Trash && [id].concat(alsoOf(id)).some(o => Trash.holds(ownerKey.spot(o)))) return end('This spot has photos in Recently deleted. Restore them or delete them for good first (Settings), then move it.'); // the move would take them with the spot
    let rid = x.id && liveRoad(x.id) ? x.id : null, fresh = false;
    if (!rid) {
      if (!x.r) return end('');
      const was = new Set(Object.keys(state.roads));
      rid = await addRoad(x.r, (boxAt(x.r.lon, x.r.lat) || {}).area || areaKey(state.loc.region), Object.assign({ quiet: true, note: sp0.note }, been ? { st: 'been', at: day } : null));
      fresh = !!rid && !was.has(rid);
      if (!rid || !liveRoad(rid)) return end(''); // not found, stopped or not saved: addRoad said why, and the spot is as it was
    }
    const sp = state.spots[id]; if (!sp || !state.canWrite) return end(fresh && liveRoad(rid) ? `${state.roads[rid].name} added to your log` : ''); // the spot went meanwhile (another phone): nothing to move
    // the entries folded into it too, but not one that is a live entry again or folded into another spot as well (removeSpot's rule: those keep their photos)
    const to = ownerKey.road(rid), olds = [id].concat(alsoOf(id).filter(o => !Object.hasOwn(state.spots, o) && !Object.keys(state.spots).some(k => k !== id && alsoOf(k).includes(o)))); let made;
    try { made = await copyAll(olds.map(o => [ownerKey.spot(o), to])); }
    catch (e) {
      const nm = liveRoad(rid) ? state.roads[rid].name : x.name; if (fresh && liveRoad(rid)) await removeRoad(rid); // the road was added for this move alone
      return end(e && e.reason === 'room' ? `${nm} has no room for this spot’s photos (a road holds 24). Nothing was moved.` : e && e.reason === 'video' ? 'Could not move the video. Nothing was moved.' : 'Could not move the photos. Nothing was moved.');
    }
    const pids = made.flatMap(g => g.ids), u = { id, sp: null, rid, fresh, made, put: [], prev: null };
    let rd = liveRoad(rid); if (!rd || !state.spots[id] || !state.canWrite) { await offRoad(u); return end(rd && state.spots[id] ? 'Could not move it. Nothing was moved.' : ''); } // the road or the spot went while the photos were on their way
    if (!fresh) u.prev = { st: rd.st, at: rd.at, note: rd.note };
    const sn = Roads.snap(rd, sp.lon, sp.lat), pins = Object.assign(bare(), rd.pins), put = u.put;
    if (sn.d <= NEAR_M) for (const pid of pids) { if (Object.keys(pins).length >= PIN_MAX) break; pins[pid] = Math.round(sn.m); put.push(pid); }
    if (put.length) await roadWrite(rid, Object.assign({}, rd, { pins }), () => Promise.all(put.map(pid => roadApi.pin(rid, pid, pins[pid]))), 'Could not pin the photos on the road. Drag them into place.'); // (not pinned: they wait at the road's middle)
    rd = liveRoad(rid);
    if (rd && !fresh) { // a road already in the log: explored on the spot's day if it was not yet, and the spot's note when it has none
      const note = roadNote(sp.note), next = Object.assign({}, rd, been && rd.st !== 'been' ? { st: 'been', at: day } : null, note && !rd.note ? { note } : null), ch = roadFields(rd, next);
      if (ch && await roadWrite(rid, next, () => roadApi.patch(rid, ch), `Could not save the day on ${rd.name}.`) && next.st !== rd.st) logEvent('roadbeen', { id: rid, name: next.name, hood: next.hood || '' });
    }
    if (!liveRoad(rid) || !state.spots[id]) { await offRoad(u); return end(''); }
    const name = state.roads[rid].name, n = pids.length, what = n ? roadMediaCount(n, made.reduce((k, g) => k + g.nv, 0)) : '', here = state.loc.spot === id; u.sp = clone(state.spots[id]);
    m.busy = null; if (mv === m) mv = null;
    // on its page still: on to the road's; moved on meanwhile (the road's lookup can take a minute): left where they are
    if (!await removeSpot(id, Object.assign({ quiet: true, wait: true }, here ? { to: { road: rid } } : { stay: true }))) {
      // the spot's delete was not saved: it is still in the shared log with its photos, so it is put back here and the copies come off the road
      if (!Object.hasOwn(state.spots, id) && !keptIn(id)) { state.spots[id] = u.sp; reflag(); map.redraw(); keepLog(); } // (kept: the copy on this device still had it deleted)
      await offRoad(u); if (here && Object.hasOwn(state.spots, id)) go({ spot: id }, { replace: true, fly: false }); else render();
      toast('Could not save the move. Nothing was moved.', 5000); return;
    }
    toast(n ? `Moved to ${shortRoad(name)} · ${what}${put.length === n ? ' pinned' : ''}` : `Moved to ${shortRoad(name)}`, 12000, { label: 'Undo', run: () => unmove(u) });
  }
  // a move's copies off the road again (Undo, once they are back on the spot; or a move that could not be finished): a road the move
  // added goes whole, unless it holds other photos by now or its delete fails; otherwise the copies, their pins, and the stamp and note
  // the move set, each only while it still stands
  async function offRoad(u) {
    const to = ownerKey.road(u.rid), pids = u.made.flatMap(g => g.ids); if (!liveRoad(u.rid)) return; // (gone, its photos with it)
    const list = await Photos.list(to).catch(() => null), others = Array.isArray(list) ? list.some(p => !pids.includes(p.id)) : true;
    if (u.fresh && !others && await removeRoad(u.rid)) return;
    for (const pid of pids) await Photos.remove(to, pid).catch(() => {});
    const r1 = liveRoad(u.rid); if (!r1) return;
    const pins = Object.assign(bare(), r1.pins), off = u.put.filter(pid => Object.hasOwn(pins, pid)); off.forEach(pid => { delete pins[pid]; });
    const back = u.prev && r1.st === 'been' && u.prev.st !== 'been' ? { st: u.prev.st, at: u.prev.at } : null, note = u.prev && u.sp && !u.prev.note && r1.note && r1.note === roadNote(u.sp.note) ? { note: '' } : null;
    const next = Object.assign({}, r1, { pins }, back, note), ch = roadFields(r1, next);
    if (off.length || ch) await roadWrite(u.rid, next, () => Promise.all(off.map(pid => roadApi.pin(u.rid, pid, null)).concat(ch ? [roadApi.patch(u.rid, ch)] : [])), `Could not tidy ${r1.name}.`);
  }
  // Undo of a move: the spot back in the log as it was, then its photos back from the road (each to the entry it came from). Only once
  // they are back do they come off the road (offRoad). Not while the delete of the spot's own photos is still owed (js/photos.js
  // owed): the copies coming back would be deleted with them
  async function unmove(u) {
    if (!state.canWrite || Object.hasOwn(state.spots, u.id) || keptIn(u.id)) return;
    if (u.made.some(g => Photos.owed(g.from))) { toast('Cannot undo yet. Try again in a moment.', 12000, { label: 'Undo', run: () => unmove(u) }); return; }
    toast('Putting it back…', 600000);
    state.spots[u.id] = u.sp; reflag(); go({ spot: u.id }, { replace: true, fly: false }); map.redraw();
    if (await persist() === false) { toast('Could not put it back. Try again.', 9000, { label: 'Retry', run: () => { delete state.spots[u.id]; keepLog(); unmove(u); } }); return; }
    const rd = liveRoad(u.rid), to = ownerKey.road(u.rid);
    if (!rd) { toast(`${u.sp.name} is back in your log`, 4200); return; } // the road went meanwhile, its photos with it
    try { await copyAll(u.made.map(g => [to, g.from, g.ids])); }
    catch (e) { toast(`${u.sp.name} is back in your log. Its photos stayed on ${shortRoad(rd.name)}.`, 9000); return; }
    await offRoad(u);
    toast(`${u.sp.name} is back in your log`, 4200);
  }
  // ---- a road: its photos, length and stamp, and the road as one line with each photo where it was taken ----
  const RD_LOOK = { c: 'var(--k-view)', e: '🛣️' }; // the cover: a cool slate under the orange road, the motorway emoji
  const tiltOf = id => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h >>>= 0; return +((h & 1 ? 1 : -1) * (1.5 + (h >>> 1) % 1000 / 999 * 4.5)).toFixed(2); }; // a print's tilt in degrees, the same for a photo every time (as on the map)
  const capWord = s => s.charAt(0).toUpperCase() + s.slice(1);
  const roadMediaCount = (n, nv) => [n > nv || !nv ? `${n - nv} ${n - nv === 1 ? 'photo' : 'photos'}` : '', nv ? `${nv} ${nv === 1 ? 'video' : 'videos'}` : ''].filter(Boolean).join(' and ');
  function renderRoad(id) {
    const r = state.roads[id], owner = ownerKey.road(id), list = roadPhotos(id) || [], been = r.st === 'been', n = list.length, [num, unit] = Roads.miles(r.len).split(' ');
    const nv = list.filter(p => p.v).length, np = n - nv;
    const tools = [];
    if (window.SpotShare && okLL(r.lat, r.lon) && !(window.claude && window.claude.use)) tools.push({ id: 'share', label: 'Share road', icon: SpotShare.icon, run: () => sharePlace(state.roads[id], 'Road') });
    if (state.canWrite) tools.push({ id: 'edit', label: 'Edit', icon: ICON.edit, run: () => editRoad(id) });
    const mk = roadMark(id); refsWant(id); // its route shield before the name (or later, in place, when it is looked up now)
    setHead({ path: { crumbs: crumbsOf(state.loc), tag: `${ICON.road}Road` }, title: `<span class="rtitle" data-rt="${id}">${mk ? shieldSpan(mk, 30, 'rsh') : ''}<span>${esc(r.name)}</span></span>`, tools });
    const mq = joinQ([r.name, regOf(r.hood, r).city || (isSF(r.hood) ? 'San Francisco' : r.hood), stOf(r.hood, r)]), aq = appleLink(r.name, { ll: ll(r.lat, r.lon), z: 15 }); // Apple: a pin at the road's middle, labelled with its name
    if (!paint(`
      ${hero(owner, r.name, { c: RD_LOOK.c, e: RD_LOOK.e, badge: { e: RD_LOOK.e, t: 'Road' } })}
      ${r.note ? `<p class="pull">${esc(r.note)}</p>` : ''}
      <div class="vrow rrow"><span class="rcount"><b>${esc(num)}</b>${esc(unit)}<span class="sep" aria-hidden="true">·</span>${np || !nv ? `<b>${np}</b>${np === 1 ? 'photo' : 'photos'}` : ''}${np && nv ? ', ' : ''}${nv ? `<b>${nv}</b>${nv === 1 ? 'video' : 'videos'}` : ''}</span><span class="pstamp ${been ? 'been' : 'want'}">${been ? `Explored${niceDate(r.at) ? ' · ' + esc(niceDate(r.at)) : ''}` : 'Not explored yet'}</span></div>
      <h3>Along the road <span class="n">${n || ''}</span></h3>
      ${roadsDrawn() ? '' : '<p class="empty rflat">Roads show on the flat map for now.</p>'}
      ${roadLine(r, list)}
      ${mapBtns(mq, aq)}
      ${state.canWrite ? `<div class="actions" style="margin-top:18px">${been ? '' : '<button type="button" class="btn primary" id="rd-been">Explored it</button>'}<button type="button" class="btn quiet" id="rd-del" style="color:var(--bad)">Delete</button></div>
      <div class="actions" id="rd-confirm" hidden><span style="font-size:13.5px;align-self:center">Remove ${esc(r.name)} and its ${nv ? (np ? 'photos and videos' : 'videos') : 'photos'} from your log?</span><button type="button" class="btn sm" id="rd-yes" style="color:var(--bad);border-color:var(--bad)">Delete</button><button type="button" class="btn sm quiet" id="rd-no">Keep</button></div>` : ''}`, true)) return false;
    { const st = panel.querySelector('.pstamp'), key = 'road:' + id + ':' + r.st; if (st && stamped !== key) { st.classList.add('thunk'); st.addEventListener('animationend', () => st.classList.remove('thunk'), { once: true }); } stamped = key; } // the stamp lands on a fresh page, and when the road is explored
    watchHero(id);
    // listeners can outlive this render (an identical re-render keeps the panel), so they look the road up when used
    panel.querySelectorAll('[data-ph]').forEach(b => b.addEventListener('click', () => { const rd = state.roads[id]; if (rd && window.Photos && Photos.open) Photos.open([{ owner, label: rd.name }], +b.dataset.ph); }));
    const q = s => panel.querySelector(s);
    if (q('#rd-been')) q('#rd-been').addEventListener('click', () => exploreRoad(id));
    if (q('#rd-del')) {
      q('#rd-del').addEventListener('click', () => { q('#rd-confirm').hidden = false; q('#rd-del').hidden = true; });
      q('#rd-no').addEventListener('click', () => { q('#rd-confirm').hidden = true; q('#rd-del').hidden = false; });
      q('#rd-yes').addEventListener('click', () => removeRoad(id));
    }
  }
  // the hero redraws when the road's photos change (added, deleted here or elsewhere): the line follows
  let heroObs = null;
  function watchHero(id) {
    if (heroObs) heroObs.disconnect();
    const h = panel.querySelector('.hero[data-owner]'); if (!h || !window.MutationObserver) return;
    const update = () => { if (state.loc.road === id) roadPhotos(id); };
    h.addEventListener('videocover', update);
    heroObs = new MutationObserver(update); heroObs.observe(h, { childList: true });
  }
  // the road straightened: a track with a tick every quarter mile (every mile past 6 mi, every 5 past 30), its two ends named, and
  // above it each placed photo as a small tilted print on a stem over its dot, at m / len across. Prints that would overlap go to a
  // second row or are nudged apart (their stems still end at their own dots), smaller past 8 photos. Positions are fractions of the
  // track (6 px in from either side), so the line fits any width; the panel's width only decides who overlaps
  function roadLine(r, list) {
    const MI = 1609.344, len = r.len || 1, W = Math.max(220, (panel.clientWidth || 380) - 36), T = W - 12, X = f => `calc(6px + ${+f.toFixed(5)} * (100% - 12px))`;
    const marks = list.map((p, i) => ({ p, i, m: Object.hasOwn(r.pins, p.id) ? r.pins[p.id] : null })).filter(k => k.m != null).sort((a, b) => a.m - b.m || a.i - b.i);
    const loose = list.map((p, i) => ({ p, i })).filter(k => !Object.hasOwn(r.pins, k.p.id));
    const s = marks.length > 16 ? 30 : marks.length > 8 ? 36 : 48, gap = 8, lo = s / 2 + 6, hi = W - s / 2 - 6; // (6: room for a tilted print's corner)
    // rows: each print goes in the lower row unless it would touch the one before it there, then the upper; failing both, the row that ends first
    // (a small overlap in the lower row is nudged rather than sent up: a short slant reads better than a long stem)
    const last = [-Infinity, -Infinity], d = s + gap; marks.forEach(k => { k.c = 6 + k.m / len * T; const need = last.map(x => x + d - k.c); const row = need[0] <= s / 2 ? 0 : need[1] <= 0 ? 1 : need[0] <= need[1] ? 0 : 1; k.row = row; last[row] = Math.max(k.c, last[row] + d); });
    const rows = marks.some(k => k.row === 1) ? 2 : marks.length ? 1 : 0;
    for (let row = 0; row < 2; row++) { // nudge apart within a row, inside the line; too many for the row: spread evenly
      const ks = marks.filter(k => k.row === row); if (!ks.length) continue;
      ks.forEach((k, j) => { k.x = Math.max(k.c, lo, j ? ks[j - 1].x + d : -Infinity); });
      for (let j = ks.length - 1; j >= 0; j--) ks[j].x = Math.min(ks[j].x, hi, j < ks.length - 1 ? ks[j + 1].x - d : Infinity);
      if (ks[0].x < lo) ks.forEach((k, j) => { k.x = ks.length > 1 ? lo + (hi - lo) * j / (ks.length - 1) : (lo + hi) / 2; });
    }
    const top = row => rows === 2 && row === 0 ? 4 + s + 10 : 4, ty = rows ? 4 + rows * s + (rows - 1) * 10 + 22 : 12; // ty: the track's middle
    const q = len > 30 * MI ? 5 * MI : len > 6 * MI ? MI : MI / 4, big = q * 4, ticks = [];
    for (let m = q; m < len - q * .15; m += q) ticks.push(`<i class="rtk${Math.abs(m / big - Math.round(m / big)) < 1e-6 ? ' mile' : ''}" style="left:${X(m / len)};top:${ty + 4}px" data-m="${Math.round(m)}"></i>`);
    let lastL = -Infinity, lastW = 0; const labels = marks.map(k => { const c = 6 + k.m / len * T, t = Roads.miles(k.m), lw = t.length * 7 + 4; if (c - lastL < (lw + lastW) / 2 + 8) return ''; lastL = c; lastW = lw; const lx = Math.max(lw / 2, Math.min(W - lw / 2, c)); return `<span class="rdl" style="left:${X((lx - 6) / T)};top:${ty + 10}px">${esc(t)}</span>`; }).join(''); // a label that would touch the one before is left out
    const [e0, e1] = Roads.ends(r), name = r.name, n = list.length;
    const line = `<div class="rline" style="height:${ty + 44}px">
      ${marks.length ? `<svg class="rstem" style="height:${ty}px" aria-hidden="true">${marks.map(k => `<line x1="${+(k.m / len * 100).toFixed(3)}%" y1="${ty}" x2="${+((k.x - 6) / T * 100).toFixed(3)}%" y2="${top(k.row) + s - 2}"/>`).join('')}</svg>` : ''}
      <i class="rtrk" style="top:${ty - 2}px"></i><i class="rcap l" style="top:${ty - 5}px"></i><i class="rcap r" style="top:${ty - 5}px"></i>${ticks.join('')}
      ${marks.map(k => `<i class="rdot" style="left:${X(k.m / len)};top:${ty - 6}px" data-f="${+(k.m / len).toFixed(5)}"></i>`).join('')}${labels}
      ${marks.map(k => `<button type="button" class="rmk" data-ph="${k.i}" style="left:${X((k.x - 6) / T)};top:${top(k.row)}px;--s:${s}px;--t:${tiltOf(k.p.id)}deg" aria-label="${esc(`${k.p.v ? 'Video' : 'Photo'} ${k.i + 1} of ${n}, ${Roads.miles(k.m)} along ${name}`)}">${k.p.t ? `<img src="${esc(k.p.t)}" alt="" decoding="async">` : ''}</button>`).join('')}
      <span class="rend l" style="top:${ty + 26}px">${capWord(e0)} end</span><span class="rend r" style="top:${ty + 26}px">${capWord(e1)} end</span></div>`;
    const none = !n ? '<p class="empty rnone">Add photos and each one lands where you took it.</p>' : '';
    const k = loose.length, nv = loose.filter(x => x.p.v).length;
    const drag = k && roadsDrawn() ? (k === 1 ? ' Drag it on the map to where you took it.' : ' Drag them on the map to where you took them.') : ''; // a 3D map that could not draw the roads: nothing to drag there
    const hint = k ? `<div class="rloose">${loose.map(x => `<button type="button" class="rlp" data-ph="${x.i}" style="--t:${tiltOf(x.p.id)}deg" aria-label="${esc(`${x.p.v ? 'Video' : 'Photo'} ${x.i + 1} of ${n}, not placed on the road yet`)}">${x.p.t ? `<img src="${esc(x.p.t)}" alt="" decoding="async">` : ''}</button>`).join('')}</div>
      <p class="rhint"><i aria-hidden="true"></i><span>${roadMediaCount(k, nv)} ${k === 1 ? 'has' : 'have'} no location.${drag}</span></p>` : '';
    return line + none + hint;
  }
  // Edit (the header's tool): name, note, and explored with its date, in the log form's markup. A rename changes the label only
  let roadDraft = null;
  function editRoad(id) { const r = state.roads[id]; if (!r || !state.canWrite) return; roadDraft = { id, name: r.name, note: r.note, been: r.st === 'been', at: r.st === 'been' && r.at ? r.at : today() }; go({ road: id }, { view: 'roadedit', fly: false, replace: true, sheet: isPhone() ? 'full' : undefined }); }
  function cancelRoadEdit() { roadDraft = null; go({ road: state.loc.road }, { replace: true, fly: false }); }
  function renderRoadEdit() {
    const d = roadDraft, id = state.loc.road, r = id && roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null;
    if (!d || !r || d.id !== id) { roadDraft = null; state.view = null; render(); return false; }
    setHead({ eyebrow: 'Edit road', title: esc(r.name), onBack: cancelRoadEdit, tools: [] });
    { const f = panel.querySelector('#rdform'); if (f && f._d === d) return false; } // open already for this draft (a sync's re-render): left as it is, typing and all
    panel.innerHTML = `<form id="rdform" autocomplete="off">
      <div class="field"><label for="rf-name">Name</label><input id="rf-name" maxlength="80" value="${esc(d.name)}" enterkeyhint="done"></div>
      <div class="field"><label for="rf-note">Note</label><textarea id="rf-note" rows="2" placeholder="When to go, where to stop, what to skip">${esc(d.note)}</textarea></div>
      <label class="switch rf-been"><span>Explored</span><input type="checkbox" id="rf-been" ${d.been ? 'checked' : ''}></label>
      <div class="field rf-when" id="rf-when" style="margin-top:10px" ${d.been ? '' : 'hidden'}><label for="rf-date">When</label><input type="date" id="rf-date" max="${today()}" value="${esc(d.at)}"></div>
      <div class="actions" id="rf-actions"><button type="submit" class="btn primary">Save changes</button><button type="button" class="btn" id="rf-cancel">Cancel</button></div>
    </form>`;
    const f = panel.querySelector('#rdform'), q = s => f.querySelector(s); f._d = d;
    q('#rf-name').addEventListener('input', e => { d.name = e.target.value; });
    growTa(q('#rf-note')); q('#rf-note').addEventListener('input', e => { d.note = e.target.value; growTa(e.target); });
    q('#rf-been').addEventListener('change', e => { d.been = e.target.checked; q('#rf-when').hidden = !d.been; });
    q('#rf-date').addEventListener('change', e => { d.at = e.target.value; });
    q('#rf-cancel').addEventListener('click', cancelRoadEdit);
    f.addEventListener('submit', e => { e.preventDefault(); saveRoadEdit(); });
  }
  async function saveRoadEdit() {
    const d = roadDraft; if (!d || !Object.hasOwn(state.roads, d.id)) { cancelRoadEdit(); return; }
    const ni = panel.querySelector('#rf-name'), di = panel.querySelector('#rf-date'), name = roadName(ni ? ni.value : d.name); if (!name) { if (ni) ni.focus(); return; }
    let at = realDay(di ? di.value : d.at); if (!at || at > today()) at = today(); // (iOS may not have fired change before the tap)
    if (needsName()) { await beforeWrite(); if (roadDraft !== d || !state.canWrite) return; }
    const r = state.roads[d.id]; if (!r) { cancelRoadEdit(); return; }
    const next = Object.assign({}, r, { name, note: roadNote(d.note), st: d.been ? 'been' : 'want', at: d.been ? at : r.at }), fresh = r.st !== 'been' && next.st === 'been', ch = roadFields(r, next);
    if (name !== r.name) refForget(d.id); // a new name: its route is looked up again
    roadDraft = null; go({ road: d.id }, { replace: true, fly: false }); toast('Saved');
    if (!ch) return; // nothing changed: nothing to send
    if (await roadWrite(d.id, next, () => roadApi.patch(d.id, ch), 'Could not save the changes. Try again.') && fresh) logEvent('roadbeen', { id: d.id, name: next.name, hood: next.hood || '' });
  }
  // what an edit changed, as stored (name, note, st, at; a note cleared is null, which removes it), or null when nothing did: sent as a
  // PATCH, so the pins (and anything else) another phone wrote meanwhile stay
  function roadFields(r, next) {
    const b = rawOf(next), out = {}; let n = 0;
    for (const f of ['name', 'note', 'st', 'at']) if ((r[f] || '') !== (next[f] || '')) { out[f] = Object.hasOwn(b, f) ? b[f] : null; n++; }
    return n ? out : null;
  }
  // a count on the first screen opens its list: the neighborhoods explored (hoods), or the spots (all, or the bookmarked: f)
  function openList(view, f) { if (f) state.spotFilter = f; go(state.loc, { view, fly: false, replace: true, sheet: isPhone() ? 'full' : undefined }); }
  // ---- settings: their own page, opened from the gear in the map controls ----
  function renderSettings() {
    setHead({ eyebrow: 'Seven by Seven', title: 'Settings', onBack: () => go(state.loc, { replace: true, fly: false }) });
    panel.innerHTML = `<div class="settings">
        <label class="switch"><span>Color every place, been or not</span><input type="checkbox" id="show-all" ${state.showAll ? 'checked' : ''}></label>
        <label class="switch"><span>3D map (beta)${!window.MapView3D || (window.SBS_MAP3D && !map.is3d) || map3dOff() ? '<small>Not available here</small>' : ''}</span><input type="checkbox" id="map3d" ${state.map3d || window.SBS_MAP3D ? 'checked' : ''} ${window.MapView3D ? '' : 'disabled'}></label>
        <div class="field" style="margin-top:12px"><label>Appearance</label><div class="seg">${['sky', 'system', 'light', 'dark'].map(t => `<button type="button" data-theme-pick="${t}" aria-pressed="${state.theme === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
        ${state.store === 'sync' ? `<div class="field"><label for="who-in">Your name on this device</label><input id="who-in" maxlength="${WHO_MAX}" autocomplete="given-name" enterkeyhint="done" placeholder="Shown on what you add" value="${esc(who())}"></div>` : ''}
        <div class="actions" style="margin-top:4px"><button type="button" class="btn sm" id="export">Export log</button><button type="button" class="btn sm" id="import">Import</button><input type="file" id="import-file" accept="application/json" hidden>${state.store === 'sync' ? '<button type="button" class="btn sm primary" id="share-log">Share this log</button><button type="button" class="btn sm" id="join-log">Join a log</button>' + (prevKeys().length ? '<button type="button" class="btn sm quiet" id="back-log">Back to the previous log</button>' : '') : ''}${window.Trash ? Trash.button() : ''}</div>
        ${state.store === 'sync' && photoOpts ? `<div class="field st-store"><label>Storage</label><div class="st-part" id="st-photos"><div class="bar st-bar"><i></i></div><p class="st-line">Counting photos…</p></div>${window.Video ? Video.line() : ''}</div>` : state.store === 'sync' && window.Video ? Video.line() : ''}
        <p class="fine">${state.store === 'db' ? 'Your log, list, spots and notes are saved with this artifact and shared with everyone it is shared with.' : state.store === 'sync' ? 'This log is shared: everyone who opens your link sees it and adds to it, live. Keep the link private, and bookmark it on each phone. Photos are shared with the log the same way, but Export log does not include them.' : 'Your log is saved in this browser. Export it now and then to keep a copy, or to move it to another device.'}</p>
        <details class="credits"><summary>About and credits</summary><p class="fine">San Francisco boundaries from the SF Planning Department, high points from Mapzen elevation data. Boundaries everywhere else in the Bay Area from the US Census; their high points are approximate. The Las Vegas Strip is drawn between I-15 and Paradise Road, cut at its cross streets. Place search by Photon, © OpenStreetMap contributors. Weather by Open-Meteo.</p>
        ${window.MapView3D ? '<p class="fine m3d-credit">3D map: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data and 3DEP laser scans (San Francisco 2023, Alameda County 2019 and 2021, Clark County 2022) courtesy of the U.S. Geological Survey, simplified. Building ages, floors, uses, house sizes and wall materials from the City and County of San Francisco (<a href="https://datasf.org/opendata/" target="_blank" rel="noopener">DataSF</a> open data), Alameda County, the City of Oakland, the California Energy Commission, the City of Las Vegas and Clark County. Roof colours from USDA NAIP aerial photos.</p>' : ''}</details>
      </div>`;
    panel.querySelectorAll('[data-theme-pick]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.themePick, set = () => { state.theme = t; savePrefs(); applyTheme(); map.refreshPalette(); recolor(false); render(); }; if (window.Motion) Motion.theme(set); else set(); })); // a cross-fade where the browser has one
    panel.querySelector('#show-all').addEventListener('change', e => { state.showAll = e.target.checked; savePrefs(); map.invalidate(); });
    panel.querySelector('#map3d').addEventListener('change', e => { // the other map engine: kept with the prefs, and the page loads again with it (an engine named in the address is dropped, or it would win)
      state.map3d = e.target.checked; savePrefs(); try { sessionStorage.removeItem('sbs-map3d-off'); sessionStorage.removeItem('sbs-map3d-q2'); } catch (err) {}
      const u = new URL(location.href); u.searchParams.delete('map'); if (u.href === location.href) location.reload(); else location.replace(u.href);
    });
    panel.querySelector('#export').addEventListener('click', exportLog);
    panel.querySelector('#import').addEventListener('click', () => panel.querySelector('#import-file').click());
    panel.querySelector('#import-file').addEventListener('change', e => importLog(e.target.files[0]));
    const sh = panel.querySelector('#share-log'); if (sh) sh.addEventListener('click', shareLog);
    { const j = panel.querySelector('#join-log'); if (j) j.addEventListener('click', joinLog); }
    const bl = panel.querySelector('#back-log'); if (bl) bl.addEventListener('click', () => joinLog(true));
    if (window.Video) Video.wire(panel); // the videos line: asks the helper now, fills in when it answers
    photoLine(panel.querySelector('#st-photos'));
    pushPaint(); pushLook(); // the Notifications switch: what is known now, at once, and then as it is
    const wi = panel.querySelector('#who-in'); if (wi) { wi.addEventListener('keydown', e => { if (e.key === 'Enter') wi.blur(); }); wi.addEventListener('change', () => { setWho(wi.value); wi.value = who(); toast(who() ? `You are ${who()} on this device` : 'No name on this device'); }); }
  }
  // ---- phone notifications (js/push.js): the switch in Settings and the line under Latest. Both follow Push.state(), read again
  // each time Settings opens and kept here, so a render draws the row as it was (no jump); nothing shows while it is 'off'
  let pushSt = 'off', pushBusy = '', pushN = 0; // pushBusy: a change under way, as the state it is going to; pushN: a state read before a change never lands after it
  const PUSH_BLOCKED = 'Blocked for this app in the phone\'s settings';
  const PUSH_SAY = bare({ no: 'Not set up for this log', 'needs-install': 'On iPhone, add this app to your Home Screen first', unsupported: 'This browser cannot show notifications', blocked: PUSH_BLOCKED });
  function pushLook() { if (!window.Push || !Push.available() || pushBusy) return; const n = ++pushN; Push.state().then(st => { if (n === pushN) pushSet(st); }, () => {}); }
  function pushSet(st) { pushSt = st; pushPaint(); pushOffer(); }
  function pushPaint() { // the row after the 3D map's switch: made, changed in place, or taken away
    const m = panel.querySelector('.settings #map3d'); if (!m) return;
    let sw = panel.querySelector('#push-sw'), cp = panel.querySelector('#push-code'); const st = pushBusy || pushSt;
    if (st === 'off') { if (sw) sw.closest('label').remove(); if (cp) cp.remove(); return; }
    if (!sw) {
      m.closest('label').insertAdjacentHTML('afterend', '<label class="switch"><span>Notifications<small>When someone else adds to this log</small></span><input type="checkbox" id="push-sw"></label>');
      sw = panel.querySelector('#push-sw'); sw.addEventListener('change', () => pushTurn(sw.checked));
    }
    sw.checked = st === 'on'; sw.disabled = !!pushBusy || (st !== 'on' && st !== 'ready');
    sw.closest('label').querySelector('small').textContent = PUSH_SAY[st] || 'When someone else adds to this log';
    if (st !== 'no') { if (cp) cp.remove(); return; }
    if (cp) return;
    sw.closest('label').insertAdjacentHTML('afterend', '<p class="vd-set" id="push-code"><button type="button" class="vd-copy">Copy notification code</button></p>'); // copied, never shown: the sender's owner adds it to the logs it lets in
    panel.querySelector('#push-code button').addEventListener('click', () => { const c = Push.code(); if (!c || !navigator.clipboard) { toast('Could not copy', 2600); return; } navigator.clipboard.writeText(c).then(() => toast('Copied'), () => toast('Could not copy', 2600)); });
  }
  function pushTurn(on) { // called inside the tap (a phone asks for the permission only from one); → the state it ends in
    if (pushBusy) return Promise.resolve(pushSt);
    const p = on ? Push.enable() : Push.disable(); pushBusy = on ? 'on' : 'ready'; pushN++; pushPaint();
    return p.catch(() => pushSt).then(st => {
      pushBusy = ''; pushSet(st);
      if (on && st === 'ready' && window.Notification && Notification.permission === 'granted') toast('Could not turn notifications on', 3200); // allowed, but the browser made no subscription (no connection, mostly)
      return st;
    });
  }
  // the line under Latest, until notifications are on or it is dismissed on this device. Put in and taken out on its own, never by a render: the list keeps its scroll
  const pushOffered = () => (pushSt === 'ready' || pushSt === 'needs-install') && state.canWrite && (() => { try { return localStorage.getItem('sbs-push-no') !== '1'; } catch (e) { return true; } })();
  function pushOffer() {
    const sec = panel.querySelector('.news'), was = sec && sec.querySelector('.news-offer'), on = pushOffered(); if (!sec || !!was === on) return;
    if (was) { was.remove(); return; }
    sec.insertAdjacentHTML('beforeend', '<p class="news-offer"><button type="button" class="more" id="push-offer">Get these as notifications</button><button type="button" class="act" id="push-offer-no">Not now</button></p>');
    sec.querySelector('#push-offer').addEventListener('click', () => {
      if (pushSt === 'needs-install') { toast('On iPhone, add this app to your Home Screen first: Share, then Add to Home Screen', 6000); return; }
      pushTurn(true).then(st => { if (st === 'on') toast('Notifications on'); else if (PUSH_SAY[st]) toast(PUSH_SAY[st], 3200); });
    });
    sec.querySelector('#push-offer-no').addEventListener('click', () => { try { localStorage.setItem('sbs-push-no', '1'); } catch (e) {} const l = panel.querySelector('.news-offer'); if (l) l.remove(); });
  }
  if (window.Push) { Push.onChange(pushLook); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pushLook(); }); } // back from the phone's settings, where it may have been allowed or blocked
  // leaving a log with notifications on: this device's record there goes first, as far as it can within 1.5 s; the browser stays
  // subscribed, and Push.refresh() writes the record beside the new log. The logs left are kept on this device until their record is
  // known to be gone (sbs-push-left, at most 5), and connectSync tries the rest again: a log left without a signal does not go on notifying
  const pushLeft = () => { try { const a = JSON.parse(localStorage.getItem('sbs-push-left')); return Array.isArray(a) ? a.filter((k, i) => typeof k === 'string' && KEY_RE.test(k) && a.indexOf(k) === i).slice(0, 5) : []; } catch (e) { return []; } };
  function pushMark(k, left) { const a = pushLeft().filter(x => x !== k); if (left) a.unshift(k); try { if (a.length) localStorage.setItem('sbs-push-left', JSON.stringify(a.slice(0, 5))); else localStorage.removeItem('sbs-push-left'); } catch (e) {} }
  const pushDrop = k => Sync.push(k).del(deviceId).then(() => pushMark(k, false), () => {});
  function pushLeave(old, k) { // → what to wait for before going, or null
    if (!old || old === k || !KEY_RE.test(old) || !window.Push || !Push.available() || !Push.mine() || !Sync.push) return null;
    pushMark(old, true); return Promise.race([pushDrop(old), new Promise(r => setTimeout(r, 1500))]);
  }
  // a tap on a notification while the app is open (sw.js): the hash is read like a link's, never over a form or a dialog. What it
  // points at may be newer than the log on this screen (the app was in the background): then the log is read once more first
  const tapBusy = () => state.view === 'log' || state.view === 'roadedit' || !!state.placing || !!document.querySelector('dialog[open]');
  function openTapped(h) {
    if (typeof h !== 'string' || h[0] !== '#' || h.length > 200) return;
    const l = parseHash(h), n = navN, open = () => { if (tapBusy() || level(normalize(l)) === 0) return false; go(l, { tap: true }); return true; };
    if (open() || state.store !== 'sync' || !docRef || !docRef.read) return;
    if (l.road) { if (roadApi && ROAD_ID.test(l.road) && !tapBusy()) { roadBoot = l.road; roadTap = true; readRoads(); } } // opened once the roads are in, like a #road-- link
    else if (l.spot) Promise.resolve(docRef.read()).then(() => { if (n === navN) open(); }, () => {});
  }
  // Storage: how many photos the shared log holds, and the room they take: the sizes kept beside them (js/sync.js sizes), which is
  // also the list of every photo's id; a few of the missing sizes measured each time, the rest taken as the average. Videos are photos with a mark, so they count too (their files are the video
  // bar's, js/video.js). Kept for a minute.
  // PHOTO_ROOM: the database's free allowance, as far as is known. The database reports no cap to the app, and all of it (every log,
  // the thumbs, the logs themselves) shares that room, so the line says "about".
  // The database refuses requests that come fast on a connection kept open (after about twenty, then about one a second: a 429 the
  // page cannot read, so it looks like no answer), and a browser keeps its connections open. So a count may not ask once an owner.
  // It asks three things at most: the owners that have photos, the size list (every id it knows), and, when an owner is missing
  // from that list, the thumbs (every id that has one). A few owners a count are then checked against their real id lists, in
  // turn, so what the size list holds comes right by itself; and a few sizes are measured. All of it one request at a time.
  const PHOTO_ROOM = 1024 ** 3, MEASURE_N = 6, CHECK_N = 3, STALE_N = 50, GAP = 400;
  const photoTurn = {}; let photoN = null, photoJob = null; // photoJob: the count on its way. Settings is drawn again whenever the log changes, and every drawing joins that one count: none starts its own
  function photoLine(el) { // the Storage line (no photo is downloaded)
    const api = photoOpts && photoOpts.api, R = window.Video && Video.room; if (!el || !api) return;
    const why = e => { const m = e && /failed (\d+)/.exec(e.message || ''); return !m ? 'no answer from the database' : m[1] === '401' || m[1] === '403' ? 'the database refused' : m[1] === '429' ? 'the database is busy, try in a minute' : 'the database answered ' + m[1]; };
    const show = (c, e) => { if (!el.isConnected) return; const k = window.Trash ? Trash.photoCount() : 0, vid = window.Video && Video.line(), n = c && c.n, sized = !!(c && c.bytes), bar = el.querySelector('.st-bar'); bar.hidden = !sized; if (sized) R.fill(bar, c.bytes / PHOTO_ROOM, 'Photos: ' + R.share(c.bytes / PHOTO_ROOM)); el.querySelector('.st-line').innerHTML = !c ? `Photos could not be counted just now (${why(e)})` : `${c.miss ? 'At least ' : ''}<b>${n}</b> ${vid ? (n === 1 ? 'photo or video' : 'photos and videos') : n === 1 ? 'photo' : 'photos'}${c.miss ? `, some could not be counted${c.why ? ` (${why(c.why)})` : ' yet'}` : ''}${sized ? ' · ' + R.photosSay(c.bytes, c.about, PHOTO_ROOM) : ''}${k ? ` · ${k} in Recently deleted` : ''}`; };
    if (photoN && photoN.key === api.key && Date.now() - photoN.at < 60000) { show(photoN); return; }
    const pause = ms => new Promise(r => setTimeout(r, ms)), slow = ms => new Promise((_, no) => setTimeout(() => no(new Error('no answer in time')), ms));
    const again = async (f, ms = 10000) => { for (let t = 1; ; t++) { try { return await Promise.race([f(), slow(ms)]); } catch (e) { if (t >= 3) throw e; await pause(1500 * t * t); } } }; // a request that fails, or is silent, is asked twice more, after a wait long enough for a busy database to take it
    const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), keysOf = x => (isObj(x) ? Object.keys(x).filter(k => x[k] != null) : []), setOf = l => Object.fromEntries(l.map(id => [id, true]));
    const ls = (k, v) => { if (v !== undefined) photoTurn[k] = v; try { if (v === undefined) return +localStorage.getItem(k) || photoTurn[k] || 0; localStorage.setItem(k, String(v)); } catch (e) { return photoTurn[k] || 0; } return 0; }; // (photoTurn: where the device keeps nothing)
    const count = async () => {
      let had = {}, hadOk = false; // the sizes before the owners: a photo added in between is then an owner with no size yet, never a size with no owner (which would be taken off)
      if (api.sizes) { try { had = await again(() => api.sizes()); hadOk = true; } catch (e) { console.warn('photo sizes not read', e); } }
      const owners = Object.keys(await again(() => api.owners())).sort();
      // the thumbs, in one request, asked once (it is the large one): when an owner is not in the size list yet (photos from before it, or added by a phone on older code)
      const need = owners.some(o => !keysOf(had[o]).length); let th = null, last = null;
      if (need && api.thumbsAll) { try { th = await Promise.race([api.thumbsAll(), slow(30000)]); } catch (e) { last = e; console.warn('photo thumbs not read', e); } }
      const ids = {}; for (const o of owners) { const l = (th ? keysOf(th[o]) : []).concat(keysOf(had[o])); if (l.length) ids[o] = setOf(l); } // both: a photo whose thumb is not made yet is in the size list, one from before the size list has a thumb
      // a few owners against their real id lists, one at a time: first those nothing is known of, then the others in turn
      const rotK = 'sbs-pz-rot-' + api.key, blank = owners.filter(o => !ids[o]), known = owners.filter(o => ids[o]), at = known.length ? ls(rotK) % known.length : 0;
      const turn = blank.concat(known.slice(at), known.slice(0, at)).slice(0, CHECK_N), sure = new Set(); let checked = 0;
      for (const o of turn) { try { await pause(GAP); ids[o] = setOf(keysOf(await Promise.race([api.ids(o), slow(10000)]))); sure.add(o); if (known.includes(o)) checked++; } catch (e) { last = e; break; } } // one refused: the database is busy, the rest wait for the next count
      if (checked) ls(rotK, at + checked);
      const miss = owners.filter(o => !ids[o]).length; if (miss && miss === owners.length) throw last || new Error('photos request failed 0');
      if (miss) console.warn('photo count: ' + miss + ' of ' + owners.length + ' not listed yet', last);
      return { n: owners.reduce((n, o) => n + (ids[o] ? Object.keys(ids[o]).length : 0), 0), miss, why: last, ids, had, hadOk, owners, sure };
    };
    // then the room they take, and the size list brought up to date in one write: ids it lacked (no size yet: 0), those gone, and the sizes measured now
    const sized = async c => {
      const out = { n: c.n, miss: c.miss, why: c.why }; if (!R || !api.sizes || !c.hadOk) return out;
      const t = R.tally(c.ids, c.had), got = [], put = new Map(); let bad = 0;
      for (const [o, id] of t.miss) if (!(isObj(c.had[o]) && c.had[o][id] === 0)) put.set(o + '/' + id, [o, id, 0]); // known of now, not weighed yet
      for (const [o, id] of t.stale.filter(([o]) => c.sure.has(o) || !c.owners.includes(o)).slice(0, STALE_N)) put.set(o + '/' + id, [o, id, null]); // its photo is gone (only where the real ids were read just now, or the owner has no photo left)
      const m0 = t.miss.length ? Math.floor(Math.random() * t.miss.length) : 0; // from anywhere in the list: one that cannot be measured (its photo went meanwhile) never holds the others up
      for (const [o, id] of t.miss.slice(m0).concat(t.miss.slice(0, m0)).slice(0, MEASURE_N)) { if (bad >= 2) break; await pause(GAP); const b = await api.measure(o, id); if (b) { got.push(b); put.set(o + '/' + id, [o, id, b]); bad = 0; } else bad++; } // a few a count, one at a time
      if (put.size && state.canWrite) api.setSizes([...put.values()]).catch(e => console.warn('photo sizes not kept', e));
      return Object.assign(out, c.miss || !c.n ? null : R.estimate(t.sum + got.reduce((a, b) => a + b, 0), t.known + got.length, t.miss.length - got.length)); // a count with a part missing has no room to tell
    };
    if (!photoJob || photoJob.key !== api.key) { const first = count(), job = photoJob = { key: api.key, first, p: first.then(c => sized(c).catch(e => { console.warn('photo sizes failed', e); return { n: c.n, miss: c.miss, why: c.why }; })) }; job.p.then(c => { if (!c.miss) photoN = Object.assign({ key: api.key, at: Date.now() }, c); }, e => console.warn('photo count failed', e)).then(() => { if (photoJob === job) photoJob = null; }); }
    const job = photoJob; let done = false; job.first.then(c => { if (!done) show({ n: c.n, miss: c.miss, why: c.why }); }, () => {}); job.p.then(c => { done = true; show(c); }, e => { done = true; show(null, e); });
  }
  function toggleSettings() { if (state.view === 'settings') go(state.loc, { replace: true, fly: false }); else go(state.loc, { view: 'settings', fly: false, replace: true, sheet: isPhone() ? 'full' : undefined }); }
  $('settings-btn').addEventListener('click', toggleSettings);
  // ---- neighborhoods explored, region by region (the first screen no longer lists the regions: their counts lead here) ----
  function renderHoods() {
    const r = state.loc.region, regs = r === 'all' ? Object.keys(REGIONS).filter(k => k !== 'all') : [r];
    setHead({ eyebrow: 'Logbook', title: 'Neighborhoods', onBack: () => go(state.loc, { replace: true, fly: false }) });
    panel.innerHTML = regs.map(k => {
      const got = NAMES.filter(x => HOODS[IDX[x]].region === k && isDone(IDX[x])).sort((a, b) => String(flagOf(b).at ?? '').localeCompare(String(flagOf(a).at ?? '')) || a.localeCompare(b));
      return `<h3>${esc(REGIONS[k].label)} <span class="n">${got.length} of ${REGION_N[k]}</span>${r === 'all' ? `<button type="button" class="act" data-go='${attr({ region: k })}'>Open</button>` : ''}</h3>
        <div class="progress mini"><div class="bar"><i style="width:${(got.length / REGION_N[k] * 100).toFixed(1)}%"></i></div></div>
        ${got.length ? `<ul class="rows">${got.map(x => `<li><button type="button" class="row" data-go='${attr({ hood: x })}'><span class="ic flag"></span><span class="nm">${esc(x)}${flagOf(x).note ? `<small>${esc(flagOf(x).note)}</small>` : ''}</span><span class="rt">${niceDate(flagOf(x).at)}</span></button></li>`).join('')}</ul>` : '<p class="empty">None explored yet.</p>'}`;
    }).join('');
  }
  // ---- all spots ----
  function renderSpots() {
    const r = state.loc.region; const f = state.spotFilter || {};
    let ids = Object.keys(state.spots).filter(id => IDX[state.spots[id].hood] != null && inRegion(IDX[state.spots[id].hood], r));
    if (f.kind) ids = ids.filter(id => state.spots[id].kind === f.kind); if (f.status) ids = ids.filter(id => f.status === 'bm' ? isBm(state.spots[id]) : (state.spots[id].status || 'been') === f.status);
    ids.sort((a, b) => (state.spots[a].at < state.spots[b].at ? 1 : -1));
    setHead({ eyebrow: 'Logbook', title: f.status === 'bm' ? 'Bookmarked' : 'Spots', onBack: () => go(state.loc, { replace: true, fly: false }) });
    panel.innerHTML = `<div class="textlinks chips"><button type="button" data-sf="status:" aria-pressed="${!f.status}">All</button><button type="button" data-sf="status:been" aria-pressed="${f.status === 'been'}">Been</button><button type="button" data-sf="status:bm" aria-pressed="${f.status === 'bm'}">Bookmarked</button></div>
      <div class="textlinks chips"><button type="button" data-sf="kind:" aria-pressed="${!f.kind}">Any kind</button>${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-sf="kind:${k}" aria-pressed="${f.kind === k}">${v.label}</button>`).join('')}</div>
      <h3>${ids.length} ${ids.length === 1 ? 'spot' : 'spots'}</h3>${ids.length ? `<ul class="rows">${ids.map(id => rowSpot(id, true)).join('')}</ul>` : '<p class="empty">Nothing matches.</p>'}`;
    panel.querySelectorAll('[data-sf]').forEach(b => b.addEventListener('click', () => { const [k, v] = b.dataset.sf.split(':'); state.spotFilter = Object.assign({}, f, { [k]: v || null }); renderSpots(); wire(panel); }));
  }
  // ---- search ----
  // how well a name matches: 0 it starts with the query, 1 a word in it does, 2 it contains it, 9 not at all
  function rankOf(text, qq) { const t = String(text || '').toLowerCase(); let j = t.indexOf(qq); if (j < 0) return 9; if (j === 0) return 0; for (; j >= 0; j = t.indexOf(qq, j + 1)) if (!/[\p{L}\p{N}]/u.test(t[j - 1])) return 1; return 2; }
  // the matches, best rank first, ties alphabetical; names: the texts that count (an alias, a note: the note only as 'contains'). A synced
  // spot's name is anyone's to write (a number, nothing): the labels compare as strings
  const ranked = (items, names, label, qq = state.query) => items.map(x => [x, Math.min(...names(x).map(([t, floor]) => Math.max(floor || 0, rankOf(t, qq))))]).filter(a => a[1] < 9).sort((a, b) => a[1] - b[1] || String(label(a[0]) ?? '').localeCompare(String(label(b[0]) ?? ''))).map(a => a[0]);
  // a map keyword: the words that name an area (an away region's label, its city, and the label's last word: "vegas"; the Bay's own)
  const AREA_NAMES = AREAS.map(a => [a, a === 'bay' ? ['bay area', 'san francisco', 'sf'] : [REGIONS[a].label, REGIONS[a].city, / /.test(REGIONS[a].label) ? REGIONS[a].label.split(' ').pop() : ''].filter(Boolean).map(s => s.toLowerCase())]);
  const areaNamed = s => (AREA_NAMES.find(([, ns]) => ns.includes(s)) || [])[0] || null;
  // typed text that starts or ends with whole words naming an area, with 2+ characters left: { area, rest, word } (longest name first)
  function mapWord(text) {
    const w = text.split(/[\s,]+/).filter(Boolean);
    for (let k = w.length - 1; k >= 1; k--) for (const [name, rest] of [[w.slice(-k), w.slice(0, -k)], [w.slice(0, k), w.slice(k)]]) { const a = areaNamed(name.join(' ').toLowerCase()), r = rest.join(' '); if (a && r.length >= 2) return { area: a, rest: r, word: name.join(' ') }; }
    return null;
  }
  const spotArea = sp => IDX[sp.hood] != null ? areaKey(HOODS[IDX[sp.hood]].region) : okLL(sp.lat, sp.lon) ? (boxAt(sp.lon, sp.lat) || {}).area || null : null;
  // the four local groups for a query, all areas or one (a: after a map keyword)
  function localHits(qq, a) {
    const inA = hood => !a || (IDX[hood] != null && areaKey(HOODS[IDX[hood]].region) === a);
    const hoods = ranked(NAMES.filter(inA), n => [[n], [SHORT[n]]], n => n, qq);
    const allSecs = []; HOODS.forEach(h => { if (inA(h.name)) subs(h.name).forEach(s => allSecs.push({ hood: h.name, sub: s.name })); });
    const secs = ranked(allSecs, x => [[x.sub]], x => x.sub, qq);
    const spots = ranked(Object.keys(state.spots).filter(id => !a || spotArea(state.spots[id]) === a), id => [[state.spots[id].name], [state.spots[id].note, 2]], id => state.spots[id].name, qq);
    const lms = ranked(map.landmarks.filter(l => inA(l.hood)), l => [[l.name]], l => l.name, qq);
    const roads = roadsOn() ? ranked(Object.keys(state.roads).filter(id => !a || roadArea(state.roads[id]) === a), id => [[state.roads[id].name], [state.roads[id].note, 2]], id => state.roads[id].name, qq) : [];
    return { hoods, secs, spots, lms, roads, n: hoods.length + secs.length + spots.length + lms.length + roads.length };
  }
  // place search beside them (js/places.js, inside the box of the area in play): typing waits 350 ms, a newer query drops an older
  // answer, and the answer fills only its own slot (#more) at the end of the panel: nothing above it is redrawn, so no tap, focus or
  // caret is lost. Unreachable, the group is simply absent
  const more = { key: '', st: '', res: [], timer: 0, n: 0 }; // st: 'busy', 'done' or 'down', for the query `key` (area|text)
  let searchCtx = null;
  function dropMore() { clearTimeout(more.timer); more.n++; more.key = more.st = ''; more.res = []; searchCtx = null; dropLink(); }
  const clearQ = d => { q.value = ''; state.query = ''; q.classList.remove('has'); q.blur(); endSearch(d); dropMore(); townAsk = ''; };
  const metres = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180) * 111320, (a.lat - b.lat) * 110540);
  const isMine = r => Object.values(state.spots).some(sp => okLL(sp.lat, sp.lon) && String(sp.name ?? '').trim().toLowerCase() === r.name.trim().toLowerCase() && metres(sp, r) < 75); // already one of your spots
  function askMore(c, explicit) {
    if (!explicit && more.key === c.key) return; // asked already: it answers into the slot
    clearTimeout(more.timer); const my = ++more.n; more.key = c.key; more.st = 'busy'; more.res = [];
    more.timer = setTimeout(async () => {
      const b = (BOXES.find(x => x.area === c.area) || {}).b, v = Geom.unproj(map.cam.x + map.cam.w / 2, map.cam.y + map.cam.w * map.H / map.W / 2), bias = b && v[0] >= b[0] && v[0] <= b[2] && v[1] >= b[1] && v[1] <= b[3] ? v : null; // the view's centre, when it is in that area
      let res, streets = []; const roads = roadsOn() && !!(window.Places && window.Places.roadRows);
      // with roads: the places (six at most) and up to three road rows (js/places.js roadRows: the streets in the answer and the
      // streets-only answers, which join when they land, without holding up the places)
      const rowKey = r => r.name + '|' + (r.where || '') + '|' + (+r.lon).toFixed(3) + ',' + (+r.lat).toFixed(3); let shown = null, ended = null; const streetsEnded = new Promise(r => { ended = r; });
      const show = () => {
        const all = (window.Places.oneRoad ? window.Places.oneRoad(res || []) : res || []).filter(r => !isMine(r)); // (one row a street, whatever gave the results)
        if (!roads) { more.res = all.slice(0, 6); return; }
        const places = all.filter(r => !r.road).slice(0, 6), rds = window.Places.roadRows(all.filter(r => r.road).concat(streets.filter(r => r && typeof r.name === 'string' && !isMine(r))), c.term, bias);
        if (!shown) { shown = more.res = roadFirst(c.term, rds) ? rds.concat(places) : places.concat(rds); return; }
        // painted already: no row moves (a tap in flight must land on the row it aimed at); road rows that came later join at the end, three roads in all
        const have = new Set(shown.map(rowKey)), room = Math.max(0, 3 - shown.filter(r => r.road).length);
        shown = more.res = shown.concat(rds.filter(r => !have.has(rowKey(r))).slice(0, room));
      };
      const onRoads = (list, done) => { if (my !== more.n) return; streets = list; if (done) ended(); if (more.st === 'done') { const n = more.res.length; show(); if (more.res.length !== n) fillMore(); } };
      try { if (!window.Places) throw new Error('no place search'); res = await window.Places.search(c.term, bias, roads ? { explicit, bbox: b || null, roads: true, onRoads } : { explicit, bbox: b || null }); }
      catch (e) { if (my !== more.n) return; if (e.name === 'AbortError') { more.key = more.st = ''; return; } more.st = 'down'; fillMore(); return; } // aborted by the log form's search: asked again on the next render
      if (my !== more.n) return;
      if (roads && STREET_WORD.test(c.term.trim())) { await Promise.race([streetsEnded, new Promise(r => setTimeout(r, 500))]); if (my !== more.n) return; } // a street was typed: its road rows lead, so the first paint waits for them, half a second at most
      show(); more.st = 'done'; fillMore();
    }, explicit ? 0 : 350);
  }
  // road rows above the places when the text ends in a street word or is a road's whole name (of two words or more: "coffee" is
  // also a road's name, and the cafés come first)
  const STREET_WORD = /(^|\s)(street|st|avenue|ave|boulevard|blvd|road|rd|drive|dr|highway|hwy|way|lane|ln|parkway|pkwy)\.?$/i;
  const roadFirst = (term, rds) => STREET_WORD.test(term.trim()) || rds.some(r => /\S\s+\S/.test(r.name.trim()) && window.Places.sameRoad(r.name, term));
  // ---- the search list (option A, "quiet list"): groups under a small heading with no count (Yours, On the map, then the found Roads
  // and Places), each row a mark for its kind, the name, one line ("what it is · town"; your own things keep their richer line and
  // stars) and the distance from the map's centre at the right. No "+": the whole row is the tap target, with the action it always had
  const centreLL = () => Geom.unproj(map.cam.x + map.cam.w / 2, map.cam.y + map.cam.w * map.H / map.W / 2);
  const MI = 1609.344, distTxt = m => !isFinite(m) ? '' : m < 0.1 * MI ? Math.max(10, Math.round(m * 3.28084 / 10) * 10) + ' ft' : m < 10 * MI ? (m / MI).toFixed(1) + ' mi' : Math.round(m / MI) + ' mi';
  const distTo = (lon, lat, c) => okLL(lat, lon) ? distTxt(metres({ lon: c[0], lat: c[1] }, { lon, lat })) : '';
  const distBB = (b, c) => { if (!b) return ''; const [lon, lat] = Geom.unproj((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); return distTo(lon, lat, c); }; // a place or section: the middle of its box
  const hoodWord = n => { const r = HOODS[IDX[n]].region; return r === 'sf' ? 'neighborhood' : AWAY.includes(r) ? 'place' : 'town'; }; // the Bay outside the City: its places are towns
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const townOf = r => String(r.where || '').split(' · ').filter(Boolean).pop() || ''; // a found place's where ends in its city
  const grp = (h, rows) => rows.length ? `<h3>${h}</h3><ul class="rows">${rows.join('')}</ul>` : '';
  const sRow = o => `<li${o.hide ? ' hidden' : ''}><button type="button" class="row${o.cls ? ' ' + o.cls : ''}" ${o.attrs || ''}>${o.mark}<span class="nm">${esc(o.name)}${o.after || ''}<small>${esc(o.line)}</small></span><span class="rt">${esc(o.d || '')}</span></button></li>`;
  const kindMark = (kind, ring) => { const c = (KINDS[kind] || KINDS.other).c; return `<span class="ic" style="--c:${c}${ring ? `;background:transparent;box-shadow:0 0 0 2px ${c} inset` : ''}"></span>`; }; // (a spot still to visit: its kind's ring, as rowSpot draws it)
  const starsOf = sp => { const n = sp.status !== 'want' && typeof sp.rating === 'number' && sp.rating > 0 ? Math.max(1, Math.min(5, Math.round(sp.rating))) : 0; return n ? `<span class="stz" role="img" aria-label="${n} of 5">${'★'.repeat(n)}</span>` : ''; };
  // how: 'hit' (kind · section · note, and its stars), 'late' (kind · section · date), 'dym' (Your spot · kind · section)
  const spotRowA = (id, how, c, extra = '') => { const sp = state.spots[id], k = KINDS[sp.kind] || KINDS.other, at = sp.sub || sp.hood;
    const line = how === 'dym' ? ['Your spot', k.label, at] : how === 'late' ? [k.label, at, niceDate(sp.at)] : [k.label, at, sp.note];
    return sRow({ mark: kindMark(sp.kind, sp.status === 'want'), name: sp.name, after: (isBm(sp) ? '<span class="bmk" role="img" aria-label="Bookmarked"></span>' : '') + (how === 'hit' ? starsOf(sp) : ''), line: line.filter(Boolean).join(' · '), d: distTo(sp.lon, sp.lat, c), attrs: `${extra} data-go='${attr({ spot: id })}'` }); };
  const hoodRowA = (n, c, extra = '') => { const i = IDX[n], done = isDone(i), want = !done && isWant(i), f = done ? flagOf(n) : null, when = f ? niceDate(f.at) : '';
    const line = done ? ['Your ' + hoodWord(n), 'explored' + (when ? ' ' + when : '')] : want ? ['Your ' + hoodWord(n), 'bookmarked spots'] : [cap1(hoodWord(n)), REGIONS[HOODS[i].region].label];
    return sRow({ mark: `<span class="ic ${done ? 'flag' : want ? 'star' : 'none'}"></span>`, name: n, line: line.join(' · '), d: distBB(map.hoodBBox(i), c), attrs: `${extra} data-go='${attr({ hood: n })}'` }); };
  const secRowA = (x, c, extra = '') => { const s = subByName(x.hood, x.sub); return sRow({ mark: '<span class="ic sq"></span>', name: x.sub, line: 'Section of ' + x.hood, d: distBB(s && s.bbox, c), attrs: `${extra} data-go='${attr(x)}'` }); };
  const lmRowA = (l, c, extra = '') => sRow({ mark: '<span class="ic sq" style="--c:var(--ink)"></span>', name: l.name, line: 'Landmark · ' + l.hood, d: distTo(l.lon, l.lat, c), attrs: `${extra} data-go='${attr({ hood: l.hood })}'` });
  const roadRowA = (id, c, extra = '') => { const r = state.roads[id]; return sRow({ mark: roadIc(roadMark(id)), name: r.name, line: ['Your road', Roads.miles(r.len), r.hood, r.note].filter(Boolean).join(' · '), d: distTo(r.lon, r.lat, c), cls: 'rdrow', attrs: `${extra} data-go='${attr({ road: id })}'` }); };
  // a found result: a street (where roads exist) as a road row; a place with its kind's colour and "what it is · town"
  const foundRow = (r, i, c, hide) => asRoad(r) ? sRow({ mark: roadIc(rowMark(r)), name: r.name, line: ['Road', townOf(r)].filter(Boolean).join(' · '), d: distTo(r.lon, r.lat, c), cls: 'rdrow', attrs: `data-more="${i}"` })
    : sRow({ mark: kindMark(r.kind), name: r.name, line: [cap1(String(r.osm || '')), townOf(r)].filter(Boolean).join(' · '), d: distTo(r.lon, r.lat, c), attrs: `data-more="${i}"`, hide });
  // bus and tram stops and the like are no rows of their own: one quiet line under the places ("1 bus stop not shown · Show") brings them back
  const isStop = r => !asRoad(r) && /^(bus stop|tram stop|platform|stop position|halt)$/.test(String(r.osm || ''));
  const stopsLabel = l => { const k = [...new Set(l.map(r => String(r.osm)))], w = k.length === 1 && /^(bus stop|tram stop|platform)$/.test(k[0]) ? k[0] : 'stop'; return l.length + ' ' + w + (l.length === 1 ? '' : 's'); };
  // the header: "Search · near <town>", the town at the map's centre (js/places.js town: one request per search session, kept per rounded
  // position for the page's life, never holding up the list); not known yet, or the lookup failed: "Search"
  const townC = new Map(); let townAsk = ''; // townAsk: the position this search session asked for ('' once the session ends)
  function townNow() {
    const c = centreLL(); if (!okLL(c[1], c[0])) return ''; const lon = +c[0].toFixed(2), lat = +c[1].toFixed(2), key = lon + ',' + lat;
    if (townC.has(key)) return townC.get(key);
    if (!townAsk && window.Places && Places.town) { townAsk = key; townC.set(key, ''); Places.town(lon, lat).then(t => { if (typeof t !== 'string' || !t) { townC.delete(key); return; } townC.set(key, t); const eb = head.querySelector('.eyebrow'); if (eb && state.query && !emptyOn) eb.textContent = searchEb(); }, () => {}); }
    return '';
  }
  const searchEb = () => { const t = townNow(); return t ? 'Search · near ' + t : 'Search'; };
  // Did you mean (found nothing): up to three of your own names (spots, roads) and the map's neighborhoods within a small edit distance
  // of the text, as a whole or as a run of as many words; worked out here, no request
  function dymHtml(c, cen) {
    const t = nameKey(c.shown), k = t.split(' ').length, max = t.length < 4 ? 0 : t.length < 6 ? 1 : 2; if (!max) return '';
    const lev = (a, b) => { if (Math.abs(a.length - b.length) > max) return 9; let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; } return p[b.length]; };
    const near = name => { const w = nameKey(name).split(' ').filter(Boolean); if (!w.length) return 9; let best = lev(t, w.join(' ')); for (let i = 0; i + k <= w.length; i++) best = Math.min(best, lev(t, w.slice(i, i + k).join(' '))); return best; };
    const cand = [...Object.keys(state.spots).map(id => ({ t: 's', id, name: state.spots[id].name, mine: 0 })), ...(roadsOn() ? Object.keys(state.roads).map(id => ({ t: 'r', id, name: state.roads[id].name, mine: 0 })) : []), ...NAMES.map(n => ({ t: 'h', id: n, name: n, mine: isDone(IDX[n]) || isWant(IDX[n]) ? 0 : 1 }))];
    const hits = cand.map(x => Object.assign(x, { e: near(x.name) })).filter(x => x.e > 0 && x.e <= max).sort((a, b) => a.e - b.e || a.mine - b.mine || String(a.name ?? '').localeCompare(String(b.name ?? ''))).filter((x, i, a) => x.e === a[0].e).slice(0, 3); // the closest only: one letter off is not shown beside two
    return grp('Did you mean', hits.map(x => x.t === 's' ? spotRowA(x.id, 'dym', cen, 'data-dym') : x.t === 'r' ? roadRowA(x.id, cen, 'data-dym') : hoodRowA(x.id, cen, 'data-dym')));
  }
  // the slot: the found places; nothing local and still searching, a quiet line; nothing at all, the miss with Did you mean, Maps and a pin
  function moreHtml(c) {
    if (c.only) return '';
    if (c.link) return c.n ? '' : '<p class="empty">That is not a Maps link.</p>';
    const st = more.key === c.key ? more.st : '', res = st === 'done' ? more.res : [], al = esc(areaLabel(c.area)), cen = centreLL();
    const note = c.kw ? `<p class="fine" style="margin-top:18px">“${esc(c.kw)}” searched the ${al} map.${res.length && state.canWrite ? ' Tap a place to see it on the map and save it as been or want to go.' : ''}</p>` : '';
    if (res.length) {
      // the found rows in their order (road rows lead when a street was typed, else follow the places; a late road row joins at the end),
      // each run of one kind under its heading, so a row once drawn never moves (a later run of roads: "More roads")
      const open = more.stops === c.key, seen = new Set(); let html = '';
      for (let i = 0; i < res.length;) {
        const rd = asRoad(res[i]); let j = i; while (j < res.length && asRoad(res[j]) === rd) j++;
        const run = res.slice(i, j).map((r, n) => [r, i + n]), stops = rd || open ? [] : run.filter(([r]) => isStop(r)).map(([r]) => r), h = rd ? 'Roads' : 'Places';
        html += `<h3>${seen.has(h) ? 'More ' + h.toLowerCase() : h}</h3><ul class="rows">${run.map(([r, n]) => foundRow(r, n, cen, stops.includes(r))).join('')}</ul>`; seen.add(h);
        if (stops.length) html += `<p class="stops">${stopsLabel(stops)} not shown · <button type="button" data-stops>Show</button></p>`;
        i = j;
      }
      return html + note;
    }
    if (c.n) return note;
    if (st === 'busy') return '<p class="empty">Searching…</p>';
    return `<p class="miss">Nothing called “${esc(c.shown)}”${c.kw ? ' in ' + al : ''}.</p>${dymHtml(c, cen)}${missBtns(c.shown, c.area)}${note}`;
  }
  // the miss's ways out, as plain text links: the name in Apple Maps or Google Maps (with the area's city and state), or a pin dropped in that area
  function missBtns(name, area) {
    const ar = REGIONS[areaRegion(area)], mq = joinQ([name, ar.city || 'San Francisco', ar.st || 'CA']), b = (BOXES.find(x => x.area === area) || {}).b;
    return `<div class="textlinks ways"><a href="${esc(appleLink(mq, b ? { sll: ll((b[1] + b[3]) / 2, (b[0] + b[2]) / 2) } : {}))}" target="_blank" rel="noopener">Apple Maps</a><a href="${esc(mapsLink(mq))}" target="_blank" rel="noopener">Google Maps</a><button type="button" data-pin>Drop a pin</button></div>`;
  }
  function fillMore() {
    const c = searchCtx, slot = panel.querySelector('#more'); if (!c || !slot || !state.query) return;
    const html = moreHtml(c); if (slot._html === html) return; slot._html = html; slot.innerHTML = html; wireMore(slot, c); if (window.Motion) Motion.swap(slot); // (the answer lands after the typing: never on a keystroke)
    const eb = head.querySelector('.eyebrow'); if (eb) eb.textContent = searchEb();
  }
  const goFromSearch = b => { clearQ('half'); go(JSON.parse(b.dataset.go), { tap: true }); }; // (go() must see the query cleared)
  function wireMore(slot, c) {
    const res = more.res; slot.querySelectorAll('[data-more]').forEach(b => b.addEventListener('click', () => { const r = res[+b.dataset.more]; if (r) (asRoad(r) ? addRoad(r, c.area) : addFound(r, c.area)); })); // a street: added as a road
    slot.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goFromSearch(b))); // Did you mean
    const s = slot.querySelector('[data-stops]'); if (s) s.addEventListener('click', () => { more.stops = c.key; slot.querySelectorAll('li[hidden]').forEach(li => { li.hidden = false; }); s.closest('.stops').remove(); slot._html = moreHtml(c); });
    const p = slot.querySelector('[data-pin]'); if (p) p.addEventListener('click', () => pinFor(c.shown, c.area));
  }
  // a "More places" row: off to its area, the map flies there, and the log form opens with the place picked exactly as from the form's
  // own suggestions (only been or want to go is left to choose). A log that cannot be written only flies the map there
  function addFound(r, area) {
    clearQ(isPhone() ? 'peek' : null); if (areaKey(state.loc.region) !== area) go({ region: areaRegion(area) }, { tap: true, fly: false });
    const [x, y] = Geom.proj([r.lon, r.lat]);
    if (state.canWrite) { startLog({ place: r }); state.pending = { x, y }; map.redraw(); } else { render(); toast(r.name || PIN_NAME, 2600); }
    map.flyTo([x - .01, y - .01, x + .01, y + .01], 1, U * 0.028);
  }
  // the miss's Drop a pin: the log form's own pin drop, in that area, with the name typed
  function pinFor(name, area) { clearQ(null); if (areaKey(state.loc.region) !== area) go({ region: areaRegion(area) }, { tap: true }); startLog({ name, pin: true }); }
  // a pasted Apple or Google Maps link (js/link.js): "From your link" replaces the usual groups. The link is never sent
  // to the place search. A short link is read by the link helper, once per link (a change of link aborts it); a link that gives a name
  // and its street address but no position (what the Google Maps app shares) has that address looked up, and is then that place under
  // its own name; a link that gives only a name, or an address that is not found, searches the name as if it had been typed
  const PIN_NAME = 'Dropped pin'; // a place from a link without a name: the row's name (the form's name is left for the user to type)
  const lnk = { url: '', st: '', got: null, ac: null }; // the link being read (a short link, or a full one's name and address): st 'busy', 'done' (got: a place or a name) or 'fail'
  function dropLink() { dropPinRoads(); if (lnk.ac) lnk.ac.abort(); lnk.url = lnk.st = ''; lnk.got = lnk.ac = null; }
  const slowLink = lk => lk.t === 'short' ? lk.url : lk.t === 'name' && lk.addr && window.Places && Places.locate ? lk.name + '\n' + lk.addr : ''; // what readLink reads, or '' for a link that needs no reading
  function readLink(key, lk) {
    if (lnk.url === key) return; dropLink(); const ac = lnk.ac = new AbortController(); lnk.url = key; lnk.st = 'busy';
    (async () => {
      let got = lk.t === 'short' ? await Link.read(lk.url, ac.signal) : lk;
      if (got && got.t === 'name' && got.addr && window.Places && Places.locate) { const ll = await Places.locate(got.addr, ac.signal).catch(() => null); if (ll) got = { t: 'place', name: got.name, lat: ll.lat, lon: ll.lon, where: got.where || '', from: got.from }; }
      return got;
    })().catch(() => null).then(got => { if (lnk.ac !== ac) return; lnk.ac = null; lnk.got = got; lnk.st = got ? 'done' : 'fail'; if (state.query) renderSearch(); });
  }
  // Apple Maps pins: keep the exact spot first (including for Enter). Read only nearby street names until someone taps a road.
  // Reuse the lookup when sync or focus redraws the same search. A different query, or leaving search, cancels it.
  let pinRoads = null;
  function dropPinRoads() { if (pinRoads) pinRoads.ac.abort(); pinRoads = null; }
  async function showPinRoads(slot, pl, area) {
    if (!pinRoads) {
      const ac = new AbortController();
      pinRoads = { ac, query: q.value, result: Roads.nearby(pl.lon, pl.lat, { signal: ac.signal }).catch(() => null) };
    }
    const lookup = pinRoads;
    slot.innerHTML = '<h3>Roads at this pin</h3><p class="empty">Looking for roads…</p>';
    const rows = await lookup.result;
    if (lookup !== pinRoads || !slot.isConnected || !state.canWrite || !roadsOn()) return;
    if (!rows) {
      slot.innerHTML = '<h3>Couldn’t load roads <button type="button" class="act">Retry</button></h3>';
      slot.querySelector('button').onclick = () => { dropPinRoads(); showPinRoads(slot, pl, area); };
    } else if (!rows.length) {
      slot.innerHTML = '<p class="empty">No named roads near this pin.</p>';
    } else {
      const eb = head.querySelector('.eyebrow'); if (eb) eb.textContent = `Search · ${rows.length + 1} results`;
      slot.innerHTML = `<h3>Roads at this pin</h3><ul class="rows">${rows.map((r, i) => `<li><button type="button" class="row rdrow" data-pin-road="${i}">${roadIc(rowMark(r))}<span class="nm">${esc(r.name)}</span><span class="rt pin-action">${savedRoad(r) ? 'Open road' : 'Add road'}</span></button></li>`).join('')}</ul>`;
      slot.querySelectorAll('[data-pin-road]').forEach(b => b.addEventListener('click', () => addRoad(rows[+b.dataset.pinRoad], area)));
    }
  }
  function renderLink(lk, got) {
    clearTimeout(more.timer); more.n++; more.key = more.st = ''; searchCtx = null; // no place search for a link
    const pl = got && got.t === 'place' ? { name: got.name || lk.name || '', lat: got.lat, lon: got.lon, where: got.where || '' } : null, box = pl && boxAt(pl.lon, pl.lat), here = areaKey(state.loc.region);
    let body;
    if (pl && box) {
      const [x, y] = Geom.proj([pl.lon, pl.lat]), w = locateXY(x, y), line = [areaLabel(box.area), w.hood, w.sub].filter(Boolean).join(' · ');
      body = `<ul class="rows">${sRow({ mark: '<span class="ic none"></span>', name: pl.name || PIN_NAME, line, d: distTo(pl.lon, pl.lat, centreLL()), attrs: 'data-first data-link' })}</ul>`;
    } else if (pl) body = '<p class="empty">That place is outside your maps.</p>';
    else if (lnk.st === 'busy') body = '<p class="empty">Reading the link…</p>';
    else body = `<p class="empty">Could not read that link. Open it, then copy the full link from the address bar and paste that.</p>${lk.name ? missBtns(lk.name, here) : ''}`;
    setHead({ eyebrow: searchEb(), title: 'Search results', compact: true, onBack: searchOut, x: 'Cancel' });
    panel.innerHTML = `<div class="sx"><h3>From your link</h3>${body}</div>`;
    const b = panel.querySelector('[data-link]'); if (b) b.addEventListener('click', () => addFound(Object.assign(pl, { src: pl.name ? 'search' : 'pin' }), box.area));
    const p = panel.querySelector('[data-pin]'); if (p) p.addEventListener('click', () => pinFor(lk.name, here));
    if (b && got.from === 'apple' && state.canWrite && roadsOn() && typeof Roads.nearby === 'function') {
      const action = b.querySelector('.rt'); action.classList.add('pin-action'); action.textContent = 'Add spot';
      const slot = document.createElement('div'); slot.className = 'pin-roads'; slot.setAttribute('aria-live', 'polite'); panel.appendChild(slot);
      showPinRoads(slot, pl, box.area);
    }
    searchIn();
  }
  // the search results' screen: its first paint after another screen enters as a screen does (a keystroke's repaint does not), and
  // its Back goes up
  let shownSearch = false;
  const searchIn = () => { if (shownSearch) return; shownSearch = true; if (window.Motion) Motion.play('down'); };
  const searchOut = () => { clearQ('peek'); if (window.Motion) Motion.arm('up'); render(); };
  // before any text (the field focused): Bookmarked (your bookmarked spots, nearest the map's centre first) and Lately (your last three
  // been spots), three each, in the same rows. Nothing else; an empty log shows neither
  function renderSearchEmpty() {
    emptyOn = true; if (searchCtx || more.key) dropMore();
    setHead({ eyebrow: 'Search', title: 'Search', compact: true, onBack: searchOut, x: 'Cancel' });
    const cen = centreLL(), ids = Object.keys(state.spots), far = id => { const sp = state.spots[id]; return okLL(sp.lat, sp.lon) ? metres({ lon: cen[0], lat: cen[1] }, sp) : Infinity; };
    const bm = ids.filter(id => isBm(state.spots[id])).sort((a, b) => far(a) - far(b)).slice(0, 3);
    const late = ids.filter(id => (state.spots[id].status || 'been') === 'been').sort((a, b) => String(state.spots[b].at || '').localeCompare(String(state.spots[a].at || ''))).slice(0, 3);
    panel.innerHTML = `<div class="sx">${grp('Bookmarked', bm.map(id => spotRowA(id, 'hit', cen)))}${grp('Lately', late.map(id => spotRowA(id, 'late', cen)))}</div>`;
    panel.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goFromSearch(b)));
    searchIn();
  }
  function renderSearch() {
    if (streetW) streetW.stop(); // (no street map in search: its watcher goes)
    if (!state.query) return renderSearchEmpty();
    emptyOn = false;
    const pasted = q.value.trim(), lk = window.Link ? Link.parse(pasted) : { t: 'other' };
    if (pinRoads && pinRoads.query !== q.value) dropPinRoads();
    const slow = slowLink(lk); if (slow) readLink(slow, lk); else if (lnk.url) dropLink();
    const got = slow ? (lnk.st === 'done' ? lnk.got : null) : lk;
    if (lk.t !== 'other' && !(got && got.t === 'name')) return renderLink(lk, got);
    // as typed first (a link's name: as if typed); with no local match, a map keyword at either end searches the rest in that area
    const typed = got && got.t === 'name' ? got.name : pasted, qq = typed.toLowerCase(); let L = localHits(qq, null), kw = null;
    if (!L.n && (kw = mapWord(typed))) L = localHits(kw.rest.toLowerCase(), kw.area);
    const only = AWAY.length ? areaNamed(qq.replace(/[\s,]+/g, ' ')) : null, maps = only ? [only] : []; // just a map's name: a row that opens it
    const { hoods, secs, spots, lms, roads } = L, area = kw ? kw.area : areaKey(state.loc.region), term = kw ? kw.rest : typed;
    const c = searchCtx = { area, kw: kw && kw.word, term, shown: term, only: !!only, link: /https?:\/\//i.test(typed), n: L.n + maps.length, key: area + '|' + term.toLowerCase() }; // link: a link that is not a Maps link, never sent to place search
    if (!c.only && !c.link && term.length >= 3) askMore(c); else if (more.key !== c.key) { clearTimeout(more.timer); more.n++; more.key = more.st = ''; }
    // the query is already in the field above: the header says where the distances are from, and its heading names the panel for assistive tech
    setHead({ eyebrow: searchEb(), title: 'Search results', compact: true, onBack: searchOut, x: 'Cancel' });
    let first = true; const F = () => { const f = first ? 'data-first' : ''; first = false; return f; };
    const cen = centreLL(), mine = hoods.filter(n => isDone(IDX[n]) || isWant(IDX[n])), others = hoods.filter(n => !mine.includes(n)); // Yours: your places (explored, or with a bookmarked spot), spots and roads; On the map: the rest
    const mapsH = grp('Maps', maps.map(a => sRow({ mark: `<span class="ic ${areaWalked(a)[0] ? 'flag' : 'none'}"></span>`, name: areaLabel(a), line: areaLine(a), attrs: `${F()} data-go='${attr({ region: areaRegion(a) })}'` })));
    const yoursH = grp('Yours', [...mine.map(n => hoodRowA(n, cen, F())), ...spots.map(id => spotRowA(id, 'hit', cen, F())), ...roads.map(id => roadRowA(id, cen, F()))]);
    const mapH = grp('On the map', [...others.map(n => hoodRowA(n, cen, F())), ...secs.map(x => secRowA(x, cen, F())), ...lms.map(l => lmRowA(l, cen, F()))]);
    const slot = moreHtml(c);
    panel.innerHTML = `<div class="sx">${mapsH}${yoursH}${mapH}<div id="more">${slot}</div></div>`;
    const sl = panel.querySelector('#more'); sl._html = slot; wireMore(sl, c);
    panel.querySelectorAll('[data-go]').forEach(b => { if (!b.closest('#more')) b.addEventListener('click', () => goFromSearch(b)); });
    searchIn();
  }

  // ---------- roads (js/roads.js): a whole street, its shape fetched from OpenStreetMap once, when it is added ----------
  // logs/<key>-rd/<id> = { name, l: [encoded polyline, ...], st: 'been' | 'want', at, by?, note?, hood?, lon, lat, pins?: { <photo id>: metres } }.
  // A sibling record like the photos and the feed, never the log itself: every client saves the log whole (persist), so one on older
  // code would drop a key it does not know. lon, lat: the middle of the measuring line; hood: the place there. A photo of the road with
  // no pin is not placed yet. Roads exist on the hosted shared log only (state.store 'sync', as photos do); elsewhere there are none.
  // Every write changes state.roads and the local copy (sbs-roads, for an instant next visit) first, then the database, and puts the
  // old value back when that fails. Everything read (the database, the local copy, an import) goes through okRoad.
  const ROAD_ID = /^r[0-9a-z]{1,12}$/, PHOTO_ID = /^p[0-9a-z]{4,16}$/, ROAD_MAX = 200, PIN_MAX = 64, NEAR_M = 150; // PHOTO_ID: js/photos.js newId(); NEAR_M: a photo taken this close to the road is pinned on it
  const ROAD_PTS = 20000, ROADS_PTS = 250000; // a stored road of more points is dropped; the roads taken stop before their points pass the total (Roads.unpack keeps its own, larger limits)
  // the points in a stored shape, counted without decoding it (each point ends two varints; a varint's last character is below 95):
  // Infinity when it cannot be a road this app keeps (not strings, or more characters than ROAD_PTS points can take, 12 each)
  function roadPts(l) {
    if (!Array.isArray(l)) return Infinity; let c = 0, n = 0;
    for (const s of l) { if (typeof s !== 'string' || (c += s.length) > ROAD_PTS * 12) return Infinity; for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) < 95) n++; }
    return n / 2;
  }
  let roadApi = null, roadKey = null, roadSig = '', roadBoot = null, roadTap = false, roadUnwatch = null, roadTimer = 0, roadVer = 0, roadBusy = 0, roadAgain = false, roadAsk = null;
  state.roads = bare();
  const roadsOn = () => state.store === 'sync' && !!roadApi && !!window.Roads;
  const realDay = s => { if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? s : ''; };
  const roadName = v => typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const roadNote = v => typeof v === 'string' ? v.replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '').trim().slice(0, NOTE_MAX) : '';
  function okRoad(id, raw) { // a clean road, or null; nothing but the fields below is ever copied
    if (typeof id !== 'string' || !ROAD_ID.test(id) || !raw || typeof raw !== 'object' || Array.isArray(raw) || !window.Roads) return null;
    const own = k => Object.hasOwn(raw, k) ? raw[k] : undefined, name = roadName(own('name')), st = own('st'), l = own('l');
    if (!name || (st !== 'been' && st !== 'want') || !Array.isArray(l) || roadPts(l) > ROAD_PTS) return null;
    const sh = Roads.unpack({ l }); if (!sh) return null;
    let lon = own('lon'), lat = own('lat'); if (!okLL(lat, lon)) [lon, lat] = Roads.at(sh, sh.len / 2);
    const h = own('hood'), pr = own('pins'), pins = bare(); let n = 0;
    if (pr && typeof pr === 'object' && !Array.isArray(pr)) for (const k of Object.keys(pr).slice(0, 4 * PIN_MAX)) { const m = pr[k]; if (n < PIN_MAX && PHOTO_ID.test(k) && typeof m === 'number' && isFinite(m) && m >= 0 && m <= sh.len + 1) { pins[k] = Math.min(m, sh.len); n++; } } // (+1: the length is measured again on the stored points)
    const xy = sh.lines.map(ln => ln.map(p => Geom.proj(p))), xbox = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ln of xy) for (const [x, y] of ln) { if (x < xbox[0]) xbox[0] = x; if (y < xbox[1]) xbox[1] = y; if (x > xbox[2]) xbox[2] = x; if (y > xbox[3]) xbox[3] = y; }
    return { id, name, st, at: realDay(own('at')), by: cleanName(own('by')), note: roadNote(own('note')), hood: typeof h === 'string' && IDX[h] != null ? h : null, lon, lat, pins, l: l.slice(), lines: sh.lines, len: sh.len, box: sh.box, xy, xbox }; // xy, xbox: in map units (the map draws these)
  }
  // the record as stored
  const rawOf = r => Object.assign({ name: r.name, l: r.l, st: r.st, at: r.at || today(), lon: +(+r.lon).toFixed(5), lat: +(+r.lat).toFixed(5) }, r.by ? { by: r.by } : null, r.note ? { note: r.note } : null, r.hood ? { hood: r.hood } : null, Object.keys(r.pins).length ? { pins: Object.assign({}, r.pins) } : null);
  const sigOf = rs => JSON.stringify(Object.keys(rs).map(id => { const r = rs[id]; return [id, r.name, r.st, r.at, r.by, r.note, r.hood, r.lon, r.lat, r.pins, r.l.map(s => s.length + s.slice(0, 16) + s.slice(-16))]; })); // cheap: the shapes by their ends and length
  function takeRoads(d) { // the -rd node as read (or the local copy) -> state.roads; true when something changed
    const next = bare(); let n = 0, pts = 0;
    if (d && typeof d === 'object' && !Array.isArray(d)) for (const id of Object.keys(d).sort()) {
      if (n >= ROAD_MAX) break; const raw = d[id], k = raw && typeof raw === 'object' && Object.hasOwn(raw, 'l') ? roadPts(raw.l) : Infinity;
      if (k > ROAD_PTS) continue; if (pts + k > ROADS_PTS) break; // (counted before decoding: a crafted node never costs more than the total)
      const r = okRoad(id, raw); if (r) { next[id] = r; n++; pts += k; }
    }
    const sig = sigOf(next); if (sig === roadSig) return false;
    state.roads = next; roadSig = sig; return true;
  }
  function keepRoads() { try { const r = {}; for (const id in state.roads) r[id] = rawOf(state.roads[id]); localStorage.setItem('sbs-roads', JSON.stringify({ k: roadKey, r })); } catch (e) { try { localStorage.removeItem('sbs-roads'); } catch (x) {} } } // with its log's key: another log's roads never show; a copy that could not be written is removed, so an old one never shows
  function roadsLocal() { let o = null; try { o = JSON.parse(localStorage.getItem('sbs-roads') || 'null'); } catch (e) {} return o && typeof o === 'object' && o.k === roadKey ? o.r : null; }
  function roadsChanged() { // what shows roads follows: the page (a road gone: up to its place), the lists, the map
    const l = state.loc;
    if (l.road && !(roadsOn() && Object.hasOwn(state.roads, l.road))) go(l.hood ? { hood: l.hood } : { region: l.region }, { replace: true, fly: false }); else if (state.view !== 'log') render(); // (the log form shows no roads: left as it is, typing and focus)
    map.redraw(); refsWant(l.road); // a new road's route shield
  }
  // a #road-- link at boot: opened once its road is known; final: the roads are in and it is not one of them (the first screen stays)
  function roadBootCheck(final) {
    if (!roadBoot) return;
    if (roadsOn() && Object.hasOwn(state.roads, roadBoot)) { const id = roadBoot, tap = roadTap; roadBoot = null; roadTap = false; if (!tap) go({ road: id }, { replace: true }); else if (!tapBusy()) go({ road: id }, { tap: true }); return; } // roadTap: asked for by a tapped notification, not the page's link: Back returns to the screen it was tapped over
    if (!final) return; roadBoot = null; roadTap = false;
    try { if (/^#road--/.test(location.hash)) history.replaceState({ loc: state.loc, s: SESSION, n: hDepth() }, '', location.pathname + location.search + hashOf(state.loc)); } catch (e) {}
  }
  // the whole node again (on open, and whenever its stream says something changed). A read that overlaps a write of ours is read again
  // once the writes are done, so an older copy never undoes what was just changed here
  function readRoads() {
    if (!roadApi) return; const api = roadApi, ver = roadVer;
    api.all().then(d => {
      if (api !== roadApi) return;
      if (roadBusy || ver !== roadVer) { roadAgain = true; if (!roadBusy) { roadAgain = false; roadSoon(); } return; }
      if (takeRoads(d)) { keepRoads(); roadsChanged(); }
      roadBootCheck(true);
    }, e => { console.warn('roads unavailable', e); if (api === roadApi) roadBootCheck(true); }); // a #road-- link waiting for them: the first screen stays, its hash corrected
  }
  const roadSoon = () => { clearTimeout(roadTimer); roadTimer = setTimeout(readRoads, 250); }; // one read for a burst of stream messages
  // one write: state.roads and the local copy at once, then send(); when that fails the road as it was comes back (unless it has
  // changed again since) and `failed` is toasted. next null: the road is deleted. Resolves true once saved
  async function roadWrite(id, next, send, failed) {
    const cur = () => Object.hasOwn(state.roads, id) ? state.roads[id] : null, was = cur();
    if (next) state.roads[id] = next; else delete state.roads[id];
    roadSig = sigOf(state.roads); roadVer++; roadBusy++; keepRoads(); roadsChanged();
    try { await send(); return true; }
    catch (e) {
      console.warn('road save failed', e);
      if (cur() === next) { if (was) state.roads[id] = was; else delete state.roads[id]; roadSig = sigOf(state.roads); keepRoads(); }
      if (e && e.code === 'invalid_argument') state.canWrite = false;
      roadsChanged(); toast(failed, 3200); return false;
    } finally { roadBusy--; if (!roadBusy && roadAgain) { roadAgain = false; roadSoon(); } }
  }
  const newRoadId = () => { let t = Date.now(), id; do id = 'r' + (t++).toString(36); while (Object.hasOwn(state.roads, id)); return id; };
  const roadsIn = hood => roadsOn() ? Object.keys(state.roads).filter(id => state.roads[id].hood === hood).sort((a, b) => state.roads[a].name.localeCompare(state.roads[b].name)) : [];
  const roadArea = r => r.hood ? areaKey(HOODS[IDX[r.hood]].region) : (boxAt(r.lon, r.lat) || {}).area || null;
  const asRoad = r => !!(r && r.road) && roadsOn(); // a place-search result that is a street, added as a road (only where roads exist)
  // ---- route shields: each road's route number (js/roads.js refAt) kept on this device only, never in the log (sbs-road-refs-v1: road id ->
  // [net, ref], or 0 for "looked, none"), read as Roads reads the tiles. A road with no entry is looked up in the background, the open road
  // first, two at a time, once a session; a lookup that fails or disagrees waits for the next session. A mark that lands redraws the map and
  // puts the shield into the open road's title in place (the page is never built again for it: its photos would start over). The entries of
  // every log this device has shown are kept (switching logs keeps the first one's): one goes only when its road is deleted or renamed here,
  // or as the oldest once there are more than REF_MAX
  const REF_KEY = 'sbs-road-refs-v1', REF_MAX = 2 * ROAD_MAX; let refs = null, refQ = [], refBusy = 0; const refTried = new Set();
  const markOf = (net, ref) => window.Roads && Roads.shieldMark ? Roads.shieldMark(net, ref) : null; // a clean { net, ref }, or null
  function refsRead() {
    if (refs) return refs; refs = bare(); let o = null; try { o = JSON.parse(localStorage.getItem(REF_KEY) || 'null'); } catch (e) {}
    if (o && typeof o === 'object' && !Array.isArray(o)) for (const id of Object.keys(o).slice(-REF_MAX)) { const v = o[id], m = Array.isArray(v) && v.length === 2 && typeof v[1] === 'string' ? markOf(v[0], v[1]) : null; if (ROAD_ID.test(id) && (v === 0 || (m && m.ref === v[1]))) refs[id] = v === 0 ? 0 : [m.net, m.ref]; }
    return refs;
  }
  function refsKeep() { const ids = Object.keys(refsRead()); for (const id of ids.slice(0, Math.max(0, ids.length - REF_MAX))) delete refs[id]; try { localStorage.setItem(REF_KEY, JSON.stringify(refs)); } catch (e) {} } // the newest REF_MAX (in the order they were set)
  const refPut = (id, v) => { const o = refsRead(); delete o[id]; o[id] = v; }; // set last, so it is the newest
  const roadMark = id => { const v = Object.hasOwn(refsRead(), id) ? refs[id] : null; return Array.isArray(v) ? { net: v[0], ref: v[1] } : null; };
  let refRev = 0;
  function setMark(id, mk) {
    const m = mk ? markOf(mk.net, mk.ref) : null; refPut(id, m ? [m.net, m.ref] : 0); refRev++; refsKeep(); map.redraw();
    const t = m && head.querySelector(`.rtitle[data-rt="${id}"]`); if (t && !t.querySelector('.rsh')) t.insertAdjacentHTML('afterbegin', shieldSpan(m, 30, 'rsh')); // the open road's title, in place
  }
  const refForget = id => { if (Object.hasOwn(refsRead(), id)) { delete refs[id]; refRev++; refsKeep(); } refTried.delete(id); }; // deleted or renamed here (renamed: looked up again)
  function refsWant(first) {
    if (!roadsOn() || typeof Roads.refAt !== 'function') return;
    if (navigator.onLine === false) return;
    const ids = Object.keys(state.roads).filter(id => !Object.hasOwn(refsRead(), id) && !refTried.has(id)); if (!ids.length) return;
    const i = ids.indexOf(first); if (i > 0) ids.unshift(ids.splice(i, 1)[0]);
    refQ = ids; refPump();
  }
  function refPump() {
    while (refBusy < 2 && refQ.length) {
      const id = refQ.shift(); if (!roadsOn() || !Object.hasOwn(state.roads, id) || Object.hasOwn(refsRead(), id) || refTried.has(id)) continue;
      refTried.add(id); refBusy++; refLook(id, state.roads[id]).catch(() => {}).finally(() => { refBusy--; refPump(); });
    }
  }
  // its middle, a quarter and three quarters along, one after the other: kept once two of them agree (a route, or false: the road is
  // there, not numbered); mixed answers or failures (null: no line of its name there, or the lookup failed) keep nothing, so the next session tries again
  async function refLook(id, r) {
    const votes = new Map(), fs = [.5, .25, .75];
    for (let i = 0; i < fs.length; i++) {
      const [lon, lat] = Roads.at(r, r.len * fs[i]); let mk = null; try { mk = await Roads.refAt(r.name, lon, lat); } catch (e) {}
      if (!roadsOn() || !Object.hasOwn(state.roads, id)) return;
      if (state.roads[id].name !== r.name) { refTried.delete(id); setTimeout(() => refsWant(id)); return; } // renamed while it was looked up: asked again under its new name
      const m = mk ? markOf(mk.net, mk.ref) : null, k = m ? m.net + ' ' + m.ref : mk === false ? 'none' : '';
      if (k) { const c = (votes.get(k) || 0) + 1; votes.set(k, c); if (c >= 2) return setMark(id, m); }
      if (Math.max(0, ...votes.values()) + fs.length - 1 - i < 2) return; // two can no longer agree
    }
  }
  // a road's icon in a row: its route shield (title: the route in words) when it has one, else the road sign
  const shieldSpan = (m, px, cls) => { const svg = Roads.shield(m.net, m.ref, px); return svg ? `<span class="${cls}" title="${esc(Roads.shieldLabel(m.net, m.ref))}">${svg}</span>` : ''; }; // '' when the shield art did not load
  const roadIc = mk => { const m = mk ? markOf(mk.net, mk.ref) : null; return (m && shieldSpan(m, 24, 'ic rd sh')) || `<span class="ic rd">${ICON.road}</span>`; };
  const rowMark = r => { if (r && r.ref) return markOf(r.net, r.ref); const id = r && typeof r.name === 'string' && okLL(r.lat, r.lon) ? savedRoad(r) : null; return id ? roadMark(id) : null; }; // a found road (Roads.nearby), else the logged road it is
  // a row: the road sign, the name, "ROAD" and its length (and its note, on one line), "explored" or a chevron at the right
  const rowRoad = (id, withPlace) => { const r = state.roads[id], meta = [Roads.miles(r.len), withPlace ? r.hood : '', r.note].filter(Boolean).join(' · ');
    return `<li><button type="button" class="row rdrow" data-go='${attr({ road: id })}'>${roadIc(roadMark(id))}<span class="nm">${esc(r.name)}<small><em>Road</em>${esc(meta)}</small></span><span class="rt">${r.st === 'been' ? '<span class="gbeen">explored</span>' : '<span class="chev"></span>'}</span></button></li>`; };
  // a road's photos as js/photos.js last listed them (its cache), for the line on the page and pinsOf: null until listed. A change of
  // the photo cache lists them again, and a list that differs redraws the page and the map
  const rdPh = new Map();
  function roadPhotos(id) {
    const o = ownerKey.road(id); let m = rdPh.get(o);
    if (window.Photos && Photos.list && state.store === 'sync' && (!m || m.rev !== Photos.rev)) {
      if (!m) rdPh.set(o, m = { rev: -1, list: null }); m.rev = Photos.rev;
      Promise.resolve().then(() => Photos.list(o)).then(list => {
        const now = list.map(p => ({ id: p.id, t: p.t || (p.q === 'f' ? p.d : ''), v: !!p.v }));
        if (m.list && m.list.length === now.length && now.every((p, i) => p.id === m.list[i].id && p.t === m.list[i].t && p.v === m.list[i].v)) return;
        m.list = now;
        if (state.loc.road === id && !state.view && !state.query && !state.quiz) render(); map.redraw();
      }, () => {});
    }
    return m ? m.list : null;
  }
  const pidMs = pid => parseInt(pid.slice(1, -2), 36); // when a photo was added (js/photos.js ids: 'p' + Date.now() in base 36 + two random characters)
  // pins whose photo is gone: dropped when new photos are pinned (pinNew; never written for their own sake, never on a drag). Only
  // photos missing from `list`, the road's photo list as js/photos.js has just loaded it for the add (it reads the list again before
  // adding when its copy is over a minute old), and added more than five minutes ago, so another phone's photo just added is never
  // taken for a deleted one
  function stalePins(pins, list, keep) {
    if (!Array.isArray(list)) return [];
    const have = new Set(list.map(p => p && p.id).concat(keep));
    return Object.keys(pins).filter(k => !have.has(k) && Date.now() - pidMs(k) > 300000);
  }
  // [{ pid, m, x, y, placed }] for each photo of the road, in map units; one not placed yet sits at the middle of the measuring line
  function pinsOf(id) {
    const r = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!r) return [];
    const list = roadPhotos(id), mid = Geom.proj(Roads.at(r, r.len / 2));
    return (list ? list.map(p => p.id) : Object.keys(r.pins)).map(pid => { const m = Object.hasOwn(r.pins, pid) ? r.pins[pid] : null, [x, y] = m == null ? mid : Geom.proj(Roads.at(r, m)); return { pid, m, x, y, placed: m != null }; });
  }
  // a photo put on the road (m metres along it) or taken off it (m null: not placed). Resolves true once saved
  function setPin(id, pid, m) {
    const r = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null;
    if (!r || !state.canWrite || typeof pid !== 'string' || !PHOTO_ID.test(pid) || (m !== null && !isFinite(m = +m))) return Promise.resolve(false);
    if (m !== null) m = Math.round(Math.max(0, Math.min(r.len, m)));
    const pins = Object.assign(bare(), r.pins); // (only this pin: a drag never removes another photo's pin, which may be another phone's, just written)
    if (m === null) delete pins[pid]; else { if (!Object.hasOwn(pins, pid) && Object.keys(pins).length >= PIN_MAX) return Promise.resolve(false); pins[pid] = m; }
    return roadWrite(id, Object.assign({}, r, { pins }), () => roadApi.pin(id, pid, m), 'Could not save where that photo goes. Try again.');
  }
  // ---- the map's side of roads (js/map.js): the roads in map units, the open road's pins and their thumbs, a pin dragged along its road.
  // Each array is kept until what it is built from changes (roadSig, the open road, its photo list, a drag), so the map caches by identity
  const NO_ROADS = Object.freeze([]), rlEls = new Map(); let rlKey = null, rlRev = -1, rlArr = NO_ROADS;
  function roadList() {
    if (!roadsOn()) return NO_ROADS; if (roadSig === rlKey && refRev === rlRev) return rlArr;
    const out = [];
    for (const id of Object.keys(state.roads)) { const r = state.roads[id], mk = roadMark(id), ms = mk ? mk.net + ' ' + mk.ref : ''; let c = rlEls.get(id); if (!c || c.src !== r || c.ms !== ms) { c = { src: r, ms, el: Object.assign({ id, xy: r.xy, been: r.st === 'been', name: r.name, len: r.len }, mk ? { net: mk.net, ref: mk.ref } : null) }; rlEls.set(id, c); } out.push(c.el); } // net, ref: the route shield the flat map draws beside the name
    for (const id of [...rlEls.keys()]) if (!Object.hasOwn(state.roads, id)) rlEls.delete(id);
    rlKey = roadSig; rlRev = refRev; rlArr = out; return out;
  }
  function openRoadId() { const id = state.loc.road; return id && roadsOn() && Object.hasOwn(state.roads, id) ? id : null; }
  let rpDrag = null, rpRev = 0; const rpC = { id: null, sig: null, list: undefined, rev: -1, arr: NO_ROADS }, rphC = { list: undefined, m: new Map() };
  function roadPinList() {
    const id = openRoadId(); if (!id) return NO_ROADS;
    const list = roadPhotos(id);
    if (rpC.id === id && rpC.sig === roadSig && rpC.list === list && rpC.rev === rpRev) return rpC.arr;
    const d = rpDrag && rpDrag.id === id && rpDrag.xy ? rpDrag : null;
    const arr = pinsOf(id).map(p => d && p.pid === d.pid ? { pid: p.pid, x: d.xy[0], y: d.xy[1], placed: true } : { pid: p.pid, x: p.x, y: p.y, placed: p.placed });
    Object.assign(rpC, { id, sig: roadSig, list, rev: rpRev, arr }); return arr;
  }
  function roadPhoto(pid) { // the thumb of one of the open road's photos (as js/photos.js listed it), or null while it loads
    const id = openRoadId(), list = id ? roadPhotos(id) : null; if (!list) return null;
    if (rphC.list !== list) { rphC.list = list; rphC.m = new Map(list.filter(p => p.t).map(p => [p.id, { d: p.t }])); }
    return rphC.m.get(pid) || null;
  }
  function openPinPhoto(id, pid) { // a pin's print: the lightbox over the road's photos, at that one
    const r = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!r || !window.Photos || !Photos.open) return;
    const i = (roadPhotos(id) || []).findIndex(p => p.id === pid); Photos.open([{ owner: ownerKey.road(id), label: r.name }], Math.max(0, i));
  }
  // a pin dragged along its road: each move is snapped to the road (Roads.snap) and shown on the map only; the release saves it (setPin)
  // with "Moved to 0.9 mi" and Undo (the old value, or not placed again); Escape or a cancel saves nothing
  function onPinDrag(pid, phase, x, y) {
    const id = openRoadId(), r = id ? state.roads[id] : null;
    if (phase === 'start') {
      if (!r || !state.canWrite || state.quiz || state.placing || typeof pid !== 'string' || !PHOTO_ID.test(pid)) return false;
      rpDrag = { id, pid, old: Object.hasOwn(r.pins, pid) ? r.pins[pid] : null, m: null, xy: null }; return true;
    }
    const d = rpDrag; if (!d || d.pid !== pid) return false;
    if (phase === 'move') {
      if (!r || d.id !== id || !isFinite(x) || !isFinite(y)) return false;
      const [lon, lat] = Geom.unproj(x, y), sn = Roads.snap(r, lon, lat); d.m = sn.m; d.xy = Geom.proj([sn.lon, sn.lat]); rpRev++; map.redraw(); return true;
    }
    rpDrag = null; rpRev++; map.redraw();
    if (phase !== 'end' || !r || d.id !== id || d.m == null || !state.canWrite) return true;
    const m = Math.round(Math.max(0, Math.min(r.len, d.m))); if (m === d.old) return true;
    setPin(id, pid, m);
    toast(`Moved to ${Roads.miles(m)}`, 9000, { label: 'Undo', run: () => { const rd = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (rd && rd.pins[pid] === m) setPin(id, pid, d.old); } });
    return true;
  }
  const RD_SHORT = { Boulevard: 'Blvd', Street: 'St', Avenue: 'Ave', Road: 'Rd', Drive: 'Dr', Highway: 'Hwy' };
  const shortRoad = s => s.replace(/\b(Boulevard|Street|Avenue|Road|Drive|Highway)\b/g, w => RD_SHORT[w]); // for a toast only
  // photos just added to a road: each one with a position within 150 m of the road is pinned where it was taken; one toast says how it went
  function pinNew(id, ids, where, nv) {
    const r = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!r) return;
    roadPhotos(id); const got = [];
    for (const pid of ids) { if (typeof pid !== 'string' || !PHOTO_ID.test(pid)) continue; const p = Object.hasOwn(where, pid) ? where[pid] : null; if (!Array.isArray(p) || !okLL(p[1], p[0])) continue; const s = Roads.snap(r, p[0], p[1]); if (s.d <= NEAR_M) got.push([pid, Math.round(s.m)]); }
    const n = ids.length, k = got.length, left = n - k, nm = shortRoad(r.name);
    const kind = nv === n ? (n === 1 ? 'video' : 'videos') : nv ? 'photos or videos' : n === 1 ? 'photo' : 'photos';
    const say = !left ? `${roadMediaCount(n, nv)} pinned on ${nm}` : !k ? (n === 1 ? `No location in this ${kind}. Drag it to where you took it.` : `No location in these ${kind}. Drag them to where you took them.`) : `${k} pinned on ${nm}. ${left} ${left === 1 ? 'has no location: drag it' : 'have no location: drag them'} into place.`;
    const t = $('toast'), first = t.classList.contains('on') && /^First (photo|video) of /.test(t.textContent); // the placement message follows the first upload's toast
    if (first) { const timer = toastTimer; setTimeout(() => { if (toastTimer === timer) toast(say, 4200); }, 2600); } else toast(say, 4200);
    if (!k || !state.canWrite) return;
    const fresh = window.Photos && Photos.list ? Promise.resolve().then(() => Photos.list(ownerKey.road(id))).catch(() => null) : Promise.resolve(null);
    return fresh.then(list => {
      const rd = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!rd || !state.canWrite) return;
      const ok = Array.isArray(list) && ids.every(pid => list.some(p => p && p.id === pid)); // the list after this add (it holds the new photos), else no clean-up
      const pins = Object.assign(bare(), rd.pins), stale = ok ? stalePins(pins, list, got.map(g => g[0])) : []; stale.forEach(q => { delete pins[q]; });
      const put = got.filter(([pid]) => Object.hasOwn(pins, pid) || Object.keys(pins).length < PIN_MAX); put.forEach(([pid, m]) => { pins[pid] = m; });
      return roadWrite(id, Object.assign({}, rd, { pins }), () => Promise.all(put.map(([pid, m]) => roadApi.pin(id, pid, m)).concat(stale.map(q => roadApi.pin(id, q, null)))), nv ? 'Could not save the pin locations. Try again.' : 'Could not pin the photos on the road. Try again.');
    });
  }
  // two names for one road: the same but for case, punctuation and abbreviations (Blvd, St, Ave...)
  const RD_ABBR = bare({ blvd: 'boulevard', st: 'street', ave: 'avenue', av: 'avenue', rd: 'road', dr: 'drive', hwy: 'highway', ln: 'lane', ct: 'court', pl: 'place', pkwy: 'parkway', ter: 'terrace', cir: 'circle', n: 'north', s: 'south', e: 'east', w: 'west' });
  const roadNameKey = s => nameKey(s).split(' ').map(w => Object.hasOwn(RD_ABBR, w) ? RD_ABBR[w] : w).join(' ');
  function savedRoad(r, key = roadNameKey(r.name)) {
    return Object.keys(state.roads).find(id => roadNameKey(state.roads[id].name) === key && Roads.snap(state.roads[id], r.lon, r.lat).d <= 2000);
  }
  // a street from place search or an Apple Maps pin: a road of that name within 2 km is opened; otherwise its shape is looked up (js/roads.js) with the
  // progress in a toast that stays (Cancel stops it), saved as not explored yet, and opened, with Undo in the toast. A second tap on
  // a street while one is being looked up stops the first. o: { st: 'been' saves it explored on o.at (as added, then "Explored it"
  // that day, in one write), note, quiet: no navigation and no Added toast (the photo list says its own) }. Resolves to the road's id
  // (new, or the one in the log), or null. r.near (Roads.nearby: the nearest point on the road itself) is the better seed
  async function addRoad(r, area, o = {}) {
    if (!roadsOn() || !r || typeof r.name !== 'string' || !okLL(r.lat, r.lon)) return null;
    const key = roadNameKey(r.name), have = savedRoad(r, key), q0 = !!o.quiet;
    if (have) { if (!q0) { clearQ(isPhone() ? 'half' : null); go({ road: have }, { tap: true }); } return have; }
    if (!state.canWrite) { if (!q0) addFound(r, area); return null; } // a log that cannot be written: only the map goes there
    if (needsName()) { await beforeWrite(); if (!state.canWrite || !roadsOn()) return null; }
    if (roadAsk) roadAsk.abort();
    const ac = roadAsk = new AbortController(), cancel = { label: 'Cancel', run: () => ac.abort() }, seed = Array.isArray(r.near) && okLL(r.near[1], r.near[0]) ? r.near : [r.lon, r.lat];
    if (!q0) { clearQ(isPhone() ? 'peek' : null); if (areaKey(state.loc.region) !== area) go({ region: areaRegion(area) }, { tap: true, fly: false }); else render(); }
    if (!q0) { const [x, y] = Geom.proj([r.lon, r.lat]); map.flyTo([x - .02, y - .02, x + .02, y + .02], 1, U * 0.06); }
    const n0 = navN, v0 = state.view; // where the person was when they tapped: a lookup that ends after they have moved on does not pull them back
    toast(`Finding ${r.name}…`, 600000, cancel); // stays until the lookup ends (the slow path can take a minute or more)
    let shape = null;
    try { shape = await Roads.find(r.name, seed[0], seed[1], { signal: ac.signal, onTry: n => { if (n > 1 && roadAsk === ac) toast('Still looking, the map service is busy…', 600000, cancel); } }); }
    catch (e) {
      if (roadAsk !== ac) return null; roadAsk = null; const code = e && e.code;
      if (code === 'stopped') { $('toast').classList.remove('on'); clearTimeout(toastTimer); return null; }
      if (code === 'busy') toast('The map service is busy. Try again in a minute.', 9000, { label: 'Retry', run: () => addRoad(r, area, Object.assign({}, o, { quiet: false })) });
      else if (code === 'offline') toast("You're offline.", 3200);
      else toast("Couldn't find that road's shape.", 3200);
      return null;
    }
    if (roadAsk !== ac) return null; roadAsk = null;
    if (!roadsOn() || !state.canWrite) { $('toast').classList.remove('on'); return null; }
    const id = newRoadId(), pk = Roads.pack(shape), mid = Roads.at(shape, shape.len / 2), [mx, my] = Geom.proj(mid), w = locateXY(mx, my), by = who();
    const name = shape.name && roadNameKey(shape.name) !== key ? shape.name : r.name; // the name searched, unless the map's names another road
    const been = o.st === 'been', at = been && realDay(o.at) && o.at <= today() ? o.at : today(), note = roadNote(o.note);
    const raw = Object.assign({ name, l: pk.l, st: been ? 'been' : 'want', at, lon: +mid[0].toFixed(5), lat: +mid[1].toFixed(5) }, by ? { by } : null, note ? { note } : null, w.hood ? { hood: w.hood } : null), road = okRoad(id, raw);
    if (!road) { toast("Couldn't find that road's shape.", 3200); return null; }
    // moved on meanwhile (another place or screen, a form or view, the quiz, a pin drop, a search): saved, and a toast to open it
    const away = navN !== n0 || state.view !== v0 || !!state.quiz || !!state.placing || !!state.query;
    const sm = shape.ref ? markOf(shape.net, shape.ref) : null; if (sm) { refPut(id, [sm.net, sm.ref]); refTried.add(id); refRev++; } // its route shield, from the shape (no lookup for it)
    const p = roadWrite(id, road, () => roadApi.put(id, rawOf(road)), `Could not save ${road.name}. Try again.`); let undone = false; if (sm) refsKeep();
    if (q0) { const t = $('toast'); if (/^(Finding |Still looking)/.test(t.textContent)) { t.classList.remove('on'); clearTimeout(toastTimer); } } // the Finding toast only (another toast shown meanwhile keeps its Undo): the list says what happened
    else if (away) toast(`Added ${road.name}`, 9000, { label: 'View', run: () => { if (roadsOn() && Object.hasOwn(state.roads, id)) { clearQ(isPhone() ? 'half' : null); go({ road: id }, { tap: true }); } } });
    else {
      go({ road: id }, { tap: true });
      toast(been ? 'Added as explored' : 'Added', 9000, { label: 'Undo', run: async () => { undone = true; if (await p && Object.hasOwn(state.roads, id)) removeRoad(id); } }); // once the add is saved (else the delete could land first and the add after it)
    }
    const ok = await p;
    if (ok && !undone && Object.hasOwn(state.roads, id)) { logEvent('road', { id, name: road.name, hood: road.hood || '' }); if (been) logEvent('roadbeen', { id, name: road.name, hood: road.hood || '' }); } // (undone or gone meanwhile: no "added a road"); explored: the feed hears both, as from "Explored it"
    return ok ? id : null;
  }
  async function exploreRoad(id) { // "Explored it": the stamp lands, and the feed hears of it once saved
    if (!roadsOn() || !state.canWrite || !Object.hasOwn(state.roads, id)) return; await beforeWrite();
    const r = Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!r || r.st === 'been' || !state.canWrite) return;
    const next = Object.assign({}, r, { st: 'been', at: today() });
    toast(`${r.name}: explored.`);
    const ch = roadFields(r, next); if (!ch) return;
    if (await roadWrite(id, next, () => roadApi.patch(id, ch), `Could not save. ${r.name} is not explored yet.`)) logEvent('roadbeen', { id, name: next.name, hood: next.hood || '' });
  }
  async function removeRoad(id) { // the road and all its photos (once the delete is saved), then up to its place
    const r = roadsOn() && Object.hasOwn(state.roads, id) ? state.roads[id] : null; if (!r || !state.canWrite) return false;
    if (state.loc.road === id) go(r.hood ? { hood: r.hood } : { region: state.loc.region }, { replace: true, fly: false });
    const ok = await roadWrite(id, null, () => roadApi.del(id), `Could not delete ${r.name}. Try again.`);
    if (ok) { refForget(id); if (window.Photos && Photos.removeAll) { try { Photos.removeAll(ownerKey.road(id)); } catch (e) {} } toast(`${r.name} removed`); }
    return ok;
  }

  // ---------- tracker ----------
  let docRef = null, writing = Promise.resolve(), lastSent = null;
  // The shared log is saved entry by entry (js/sync.js, "saving only what changed"), so a phone that missed the other's last change
  // no longer erases it with its next save. seen: the record as this device last read it, plus what it has saved since; a save sends
  // only where the log here differs from it. read: the same record as the database sent it, to know one that brings nothing new.
  // adopted: the copy adopt() takes of each record it reads, before it folds doubles or lays this device's unsaved changes over it.
  // reads counts the records taken in. A save that was answered after a record came in while it was on its way cannot tell whether
  // that record held it, or held another device's later word on the same entry: its changes wait in landed, counted as saved and
  // not laid over anything, and the record is read once more and believed.
  let seen = null, read = null, adopted = null, again = 0, wait = 5000, reads = 0, landed = null;
  // logKey: the shared log open now (connectSync). owed: what a visit before this one changed and could not send, until the first record
  // is read. barred: the database refused a save, and has taken none since. leaving: Switch logs was tapped. keptAs: the log as keepLog last wrote it
  let logKey = null, owed = null, barred = false, leaving = false, keptAs = '';
  const clone = o => JSON.parse(JSON.stringify(o || {}));
  const snapshot = () => { const spots = {}; for (const id in state.spots) { const { _xy, ...rest } = state.spots[id]; spots[id] = rest; } return { hoods: { ...state.done }, want: { ...state.want }, spots, ...(state.pv ? { pv: 1 } : {}) }; }; // pv: the photos already in the log have been made visits (visitsFromPhotos)
  const held = () => landed ? Sync.lay(Sync.record(seen), landed) : seen; // the log as the database is known to hold it
  const unsaved = () => state.store === 'sync' && seen ? Sync.changes(held(), snapshot()) : {}; // what this device changed and the database has not taken yet
  // the part of it that may go out now. Another device may have changed an owed entry since, and only the record tells: until it is read
  // an owed change waits (connectSync), unless the entry was changed again in this visit
  const still = (ch, k) => Object.hasOwn(ch, k) && JSON.stringify(ch[k]) === JSON.stringify(owed[k]);
  const toSend = () => { const ch = unsaved(); if (owed) for (const k of Object.keys(owed)) if (still(ch, k)) delete ch[k]; return ch; };
  // The log's copy on this device (sbs-explored) is kept with two items beside it. sbs-explored-key = { k, at }: the log it is a copy of,
  // so it is never shown in another log or sent to one. sbs-explored-seen = { k, at, r }: held() at the same moment, so that after a
  // restart the two still differ by this device's unsent changes and nothing else (loadLocal). Hence always written together, at every
  // save, every answer to one and every record read; at is the copy's own updatedAt, and one that does not match (older code wrote the
  // copy since, or the app was ended between two of these lines) says the item is not about this copy. seen goes first and comes back
  // last: when any write fails (storage full) there is none, and a restart takes the copy as the log last read. Nor
  // is there one after a save the database refused (barred): sent again at every start, it would hold up the others for good. No shared
  // log: the copy alone. The copy of a log left by a link to another waits in sbs-explored-aside (loadLocal).
  function keepLog(payload = { ...snapshot(), updatedAt: new Date().toISOString() }) {
    const put = (k, v) => localStorage.setItem(k, JSON.stringify(v)), at = payload.updatedAt, shared = state.store === 'sync' && logKey && seen;
    try {
      if (shared) localStorage.removeItem('sbs-explored-seen');
      put('sbs-explored', payload); if (!shared) return;
      put('sbs-explored-key', { k: logKey, at }); if (!barred) put('sbs-explored-seen', { k: logKey, at, r: held() });
      keptAs = JSON.stringify(snapshot());
    } catch (e) {}
  }
  // the app put away or closed: the copy is the log as last shown, whatever changed it since the last save (and nothing is written when nothing did: another tab may have written since)
  const keepShown = () => { if (state.store === 'sync' && logKey && seen && !leaving && JSON.stringify(snapshot()) !== keptAs) keepLog(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepShown(); }); window.addEventListener('pagehide', keepShown);
  function resave() { // a save that failed, or changes made while a newer record was on its way: sent once more
    if (state.store !== 'sync' || !docRef || !state.canWrite || !Object.keys(toSend()).length) return;
    persist().then(ok => { const el = $('savestate'); if (ok && el && /^Could not save/.test(el.textContent)) el.textContent = 'Saved'; });
  }
  window.addEventListener('online', resave);
  function persist() {
    reflag(); const payload = { ...snapshot(), updatedAt: new Date().toISOString() };
    if (state.store !== 'db') keepLog(payload);
    if (docRef && state.store === 'sync' && seen) {
      writing = writing.then(() => { // worked out when its turn comes, so the saves waiting behind one another send each change once
        const ch = toSend(); if (!Object.keys(ch).length) return true;
        const at = reads;
        return docRef.patch({ ...ch, updatedAt: new Date().toISOString() }).then(() => {
          if (at === reads || Sync.same(Sync.lay(Sync.record(seen), ch), seen)) { Sync.lay(seen, ch); if (read) Sync.lay(read, ch); if (landed) { for (const k of Object.keys(ch)) delete landed[k]; if (!Object.keys(landed).length) landed = null; } } // no record since, or one that holds this save
          else { landed = { ...landed, ...ch }; docRef.read(); }
          barred = false; keepLog(); clearTimeout(again); wait = 5000; return true;
        });
      }).then(ok => ok, e => {
        if (e && (e.code === 'invalid_argument' || e.code === 'refused')) { barred = true; try { localStorage.removeItem('sbs-explored-seen'); } catch (x) {} } // it would be refused again: a restart drops it
        if (e && e.code === 'invalid_argument') { state.canWrite = false; render(); }
        else { clearTimeout(again); again = setTimeout(resave, wait); wait = Math.min(wait * 2, 120000); } // the changes stay unsaved here and are sent again: then, when the phone is back online, or with the next record read
        setSaveState('Could not save. Try again in a moment.'); console.warn('save failed', e); return false;
      });
      return writing;
    }
    if (docRef) { lastSent = payload.updatedAt; writing = writing.then(() => docRef.set(payload)).then(() => true, e => { if (e && e.code === 'invalid_argument') { state.canWrite = false; render(); } setSaveState('Could not save. Try again in a moment.'); console.warn('save failed', e); return false; }); return writing; }
    try { localStorage.setItem('sbs-explored', JSON.stringify(payload)); } catch (e) {}
    return Promise.resolve();
  }
  function setSaveState(t) { const el = $('savestate'); if (el) el.textContent = t; }
  // ---- one entry a spot: two people logging the same place make two entries, and they fold into one, the one logged first. The same
  // spot: the same name (case, spaces, punctuation and accents aside) within 150 m, chained (A near B near C is one). Photos stay under
  // each old id's owner key: the entry's `also` lists those ids, and its hero, links, events and delete follow them. Every device folds
  // the same log the same way, so two devices saving it at once write the same thing.
  const ALSO_ID = /^[A-Za-z0-9_-]{1,40}$/, ALSO_MAX = 20, NOTE_MAX = 1000, SAME_M = 150, SAME_LAT = SAME_M / 110000; // SAME_LAT: a little more than 150 m of latitude, in degrees
  const nameKey = s => typeof s !== 'string' ? '' : s.slice(0, 200).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  const appMs = id => /^s[0-9a-z]{1,10}$/.test(id) ? parseInt(id.slice(1), 36) : NaN; // the app's own ids: 's' + Date.now() in base 36
  const atKey = id => { const t = state.spots[id].at; return typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '~'; }; // no date sorts last
  // the log is anyone's to write: `also` keeps only id-shaped strings, never the entry's own id, a place's or section's owner key ('h-…') or a name every object has ('constructor')
  const okAlso = (a, self) => Array.isArray(a) ? [...new Set(a.slice(0, 200).filter(x => typeof x === 'string' && ALSO_ID.test(x) && x !== self && !x.startsWith('h-') && !(x in Object.prototype)))].slice(0, ALSO_MAX) : [];
  const alsoOf = id => { const sp = Object.hasOwn(state.spots, id) ? state.spots[id] : null; return sp && Array.isArray(sp.also) ? sp.also : []; };
  // a rating each: spot.too = [{ by, r }], the others who have been to a spot its logger (`by`) logged, each with a rating of their own
  // (r, 1 to 5; none until they give one). `rating` stays the logger's, the one number lists, filters, pins, stamps and the share card
  // read. Names are free text, so they are values in a list here, never keys. The log is anyone's to write: okToo keeps a named,
  // unrepeated entry that is not the logger's, and nothing for a spot with no logger
  const TOO_MAX = 12, sameWho = (a, b) => !!a && a.toLowerCase() === String(b || '').toLowerCase();
  const okToo = (a, by) => { const out = [], b = cleanName(by); if (!b || !Array.isArray(a)) return out; for (const e of a.slice(0, 100)) { const n = e && typeof e === 'object' ? cleanName(e.by) : '', r = e ? e.r | 0 : 0; if (!n || sameWho(n, b) || out.some(o => sameWho(o.by, n))) continue; out.push(r >= 1 && r <= 5 ? { by: n, r } : { by: n }); if (out.length >= TOO_MAX) break; } return out; };
  const okRks = (a, by) => { const out = [], b = cleanName(by); if (!b || !Array.isArray(a)) return out; for (const e of a.slice(0, 100)) { const n = e && typeof e === 'object' ? cleanName(e.by) : ''; if (!n || typeof e.rk !== 'number' || !isFinite(e.rk) || sameWho(n, b) || out.some(o => sameWho(o.by, n))) continue; out.push({ by: n, rk: e.rk }); if (out.length >= TOO_MAX) break; } return out; }; // spot.rks, the others' places in their own orders (rank): the same rules
  const otherWho = sp => { const me = who(), b = cleanName(sp && sp.by); return me && b && !sameWho(me, b) ? me : ''; }; // a named viewer who did not log this spot: their rating goes in spot.too
  // the entry an old id was folded into; null for a live id or an unknown one (every lookup by own key only)
  const keptIn = id => { if (typeof id !== 'string' || Object.hasOwn(state.spots, id)) return null; for (const k in state.spots) if (alsoOf(k).includes(id)) return k; return null; };
  function firstLogged(g) { // the group in the order it was logged: by the time in the app's ids when they all have it, else by date, then by id
    const all = g.every(id => isFinite(appMs(id))), cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
    return g.slice().sort((a, b) => all ? appMs(a) - appMs(b) || cmp(a, b) : cmp(atKey(a), atKey(b)) || cmp(a, b));
  }
  function fold(g) { // g: the ids of one spot. The first logged stays and takes in the others
    const [keep, ...rest] = firstLogged(g), sp = state.spots[keep], others = rest.map(id => state.spots[id]), all = [sp].concat(others), been = all.filter(s => s.status === 'been');
    if (been.length) {
      if (window.Lookback) Lookback.join(sp, all); // before the status changes: a want-to-go entry's stored list is not a visit
      else { const ds = [...new Set(been.flatMap(s => (Array.isArray(s.visits) ? s.visits.slice(0, 200) : []).concat(s.at)).filter(t => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t)))].sort(); if (sp.status !== 'been') delete sp.visits; if (ds.length) { sp.at = ds[ds.length - 1]; if (ds.length > 1) sp.visits = ds.slice(-60); } }
      sp.status = 'been';
      if (!((sp.rating | 0) > 0)) sp.rating = Math.max(0, ...others.map(s => Math.min(5, s.rating | 0)));
      if (been.some(s => s.bm === true)) sp.bm = true; else delete sp.bm; // a want-to-go entry's implied bookmark goes, as with Mark as been
    } else if (all.every(s => s.bm === false)) sp.bm = false; else delete sp.bm;
    if (TYPES[kindOf(sp)] && !typeOf(sp)) { const t = others.find(s => typeOf(s) && kindOf(s) === kindOf(sp)); if (t) { sp.type = t.type; delete sp.rk; delete sp.rks; } } // the type one of them was given (its place, if any, was among the untyped)
    { // its places in its list (rank) stay with it. Of each other entry in the same list: the place its logger gave it, and those in its rks, each under its own name (the first's logger's own is `rk`), where that person has none here yet
      const own = [], rks = okRks(sp.rks, sp.by), same = others.filter(s => canRank(sp) && canRank(s) && listOf(s) === listOf(sp));
      for (const s of same) for (const e of [{ by: cleanName(s.by), rk: s.rk }].concat(okRks(s.rks, s.by))) if (rkNum(e.rk) != null) (!e.by || !cleanName(sp.by) || sameWho(e.by, sp.by) ? own : rks).push(e);
      if (rkNum(sp.rk) == null && own.length) sp.rk = own[0].rk; const l = okRks(rks, sp.by); if (l.length) sp.rks = l; else delete sp.rks;
    }
    let note = typeof sp.note === 'string' ? sp.note.trim() : ''; const said = new Set([note]); // a note is left out only when it repeats one word for word
    for (const s of others) { const n = typeof s.note === 'string' ? s.note.trim() : '', who = cleanName(s.by); if (n && !said.has(n)) { said.add(n); note += (note ? ' · ' : '') + (who ? who + ': ' : '') + n; } }
    sp.note = note.slice(0, NOTE_MAX);
    const also = okAlso(alsoOf(keep).concat(...rest.map(id => [id].concat(alsoOf(id)))), keep); if (also.length) sp.also = also; else delete sp.also;
    const too = okToo((Array.isArray(sp.too) ? sp.too : []).concat(...others.map(s => (s.status === 'been' ? [{ by: s.by, r: s.rating }] : []).concat(Array.isArray(s.too) ? s.too : []))), sp.by); if (too.length) sp.too = too; else delete sp.too; // each other entry's logger who has been, with their rating, beside the first's
    for (const id of rest) delete state.spots[id];
    return { keep, gone: rest, name: sp.name, n: g.length };
  }
  function mergeSpots() { // every spot logged more than once, folded: [{ keep, gone, name, n }]
    const byName = new Map();
    for (const id in state.spots) { const sp = state.spots[id], k = nameKey(sp.name); if (!k || !okLL(sp.lat, sp.lon)) continue; if (!byName.has(k)) byName.set(k, []); byName.get(k).push(id); }
    const out = [];
    for (const ids of byName.values()) {
      if (ids.length < 2) continue;
      ids.sort((a, b) => state.spots[a].lat - state.spots[b].lat); // by latitude, so each one is only measured against its near neighbours
      const up = ids.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length && state.spots[ids[j]].lat - state.spots[ids[i]].lat <= SAME_LAT; j++) if (metres(state.spots[ids[i]], state.spots[ids[j]]) <= SAME_M) up[root(i)] = root(j);
      const groups = new Map(); ids.forEach((id, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(id); });
      for (const g of groups.values()) if (g.length > 1) out.push(fold(g));
    }
    return out;
  }
  const foldLine = f => f.length === 1 ? `${f[0].name} was logged ${f[0].n > 2 ? 'more than once' : 'twice'}: now one entry` : `${f.length} double entries merged`;
  function saveFolded(f) { if (!f.length || !state.canWrite) return; persist(); toast(foldLine(f), 3200); } // a log that arrived with doubles: folded here, saved once
  function layMine(ch) { // this device's unsaved changes (Sync.changes), over the record just read
    const to = { hoods: state.done, want: state.want, spots: state.spots };
    if (ch.pv === 1) state.pv = 1;
    for (const path of Object.keys(ch)) { const i = path.indexOf('/'), m = i > 0 ? to[path.slice(0, i)] : null, k = path.slice(i + 1); if (!m || !Object.hasOwn(to, path.slice(0, i)) || k === '__proto__') continue; if (ch[path] === null) delete m[k]; else m[k] = clone(ch[path]); }
  }
  function adopt(body, mine) { // returns the folds made (see mergeSpots). mine: what this device changed and has not saved yet, kept over the record
    state.done = bare(clone(body.hoods)); state.want = bare(clone(body.want)); state.spots = bare(clone(body.spots)); state.pv = body.pv === 1 || pvHere() ? 1 : 0; // (a device on older code saves the log without pv: this one writes it back)
    for (const id in state.spots) { const sp = state.spots[id]; if (!sp || typeof sp !== 'object' || Array.isArray(sp)) { delete state.spots[id]; continue; } if (!sp.status) sp.status = 'been'; if (!sp.sub && IDX[sp.hood] != null) { const [x, y] = Geom.proj([sp.lon, sp.lat]); const j = map.subIndexAt(IDX[sp.hood], x, y); if (j >= 0) sp.sub = subs(sp.hood)[j].name; } if (Object.hasOwn(sp, 'also')) { const a = okAlso(sp.also, id); if (a.length) sp.also = a; else delete sp.also; } if (Object.hasOwn(sp, 'too')) { const t = okToo(sp.too, sp.by); if (t.length) sp.too = t; else delete sp.too; } if (Object.hasOwn(sp, 'rks')) { const r = okRks(sp.rks, sp.by); if (r.length) sp.rks = r; else delete sp.rks; } }
    adopted = snapshot();
    if (mine) layMine(mine);
    const folded = mergeSpots();
    for (const id in state.spots) { const sp = state.spots[id]; if (sp.also) { const a = sp.also.filter(x => !Object.hasOwn(state.spots, x)); if (a.length) sp.also = a; else delete sp.also; } } // an id that is a live entry of its own is not a folded one
    reflag(); return folded;
  }
  async function toggleDone(name) {
    if (!state.canWrite) return;
    const k = slug(name), i = IDX[name];
    if (!state.done[k] && needsName()) { await beforeWrite(); if (state.done[k] || state.loc.hood !== name) return; } // the name first; a sync while asking may have walked it already
    const before = window.Stamps ? Stamps.snap() : null, walking = !state.done[k];
    if (state.done[k]) delete state.done[k]; else { state.done[k] = { at: today(), note: '' }; delete state.want[k]; map.pop(i); }
    if (state.lens === 'done') recolor(true); map.redraw(); render();
    if (state.done[k]) { const newStamp = window.Stamps ? Stamps.toastLine(before) : ''; toast(newStamp || `Been to ${name}. +${ft(HOODS[i].max).toLocaleString()} ft`); }
    setSaveState('Saving…'); const ok = await persist(); if (ok !== false) { setSaveState(state.done[k] ? 'Saved' : ''); if (walking && state.done[k] && !walkedEv.has(k)) { walkedEv.add(k); logEvent('place', { id: k, name, hood: name }); } } // still walked once saved (no undo meanwhile), and one event a place a session however often it is toggled
  }
  const walkedEv = new Set();
  let noteTimer = null;
  function noteInput(name, text) { const k = slug(name); if (!state.done[k]) return; state.done[k].note = text; setSaveState('Saving…'); clearTimeout(noteTimer); noteTimer = setTimeout(async () => { if (await persist() !== false) setSaveState('Saved'); }, 700); }
  // the copy on this device, taken before the record is read: only when it is a copy of the log being opened (keepLog). One with no key
  // of its own, from older code, is of the log this device had open last (sbs-log-key, not yet the link's: syncKey runs later). One whose
  // key was written for an earlier copy, and is not of that log, could be of either: it is left out. A copy of another log is set aside,
  // with what the database held of it: sbs-explored-aside = { k, copy, seen }, the items as they were, one log at a time. It comes back
  // when that log is opened again. kept: the log as the database held it then, read the way the copy is (adopt), so that a rule changed
  // since in a new version is no change of this device's.
  let local = null, kept = null;
  function loadLocal() {
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, parse = t => { try { return JSON.parse(t || 'null'); } catch (e) { return null; } }, put = (k, v) => localStorage.setItem(k, JSON.stringify(v)), drop = k => localStorage.removeItem(k);
    const copy = get('sbs-explored'); local = parse(copy);
    if (!(window.claude && window.claude.use) && window.Sync && Sync.ready()) {
      const last = get('sbs-log-key') || null, open = linkKey() || last, tag = parse(get('sbs-explored-key')), aside = parse(get('sbs-explored-aside')); let seenAs = get('sbs-explored-seen'), free = true, swapped = false;
      if (local) {
        const at = local.updatedAt, tagged = !!tag && tag.at === at, k = tagged ? tag.k : last, known = tagged || !tag || tag.k === last;
        if (known && k !== open) {
          try { put('sbs-explored-aside', { k, copy, seen: seenAs }); swapped = true; for (const x of ['sbs-explored-seen', 'sbs-explored', 'sbs-explored-key']) drop(x); }
          catch (e) { free = swapped; if (!swapped && !tagged) try { put('sbs-explored-key', { k, at }); } catch (x) { try { drop('sbs-explored'); } catch (y) {} } } // no room to set it aside: it stays, under its key (the next visit finds the link's key stored); no room even for that, and it goes
        }
        if (!known || k !== open) local = null;
      }
      if (!local && free && open && aside && aside.k === open && typeof aside.copy === 'string') { // the log being opened was set aside
        local = parse(aside.copy); seenAs = aside.seen;
        try { if (!swapped) drop('sbs-explored-aside'); drop('sbs-explored-seen'); localStorage.setItem('sbs-explored', aside.copy); put('sbs-explored-key', { k: open, at: local && local.updatedAt }); if (typeof seenAs === 'string') localStorage.setItem('sbs-explored-seen', seenAs); } catch (e) {}
      }
      const was = parse(seenAs), at = local && local.updatedAt;
      if (local && local.hoods && open && was && was.k === open && at && was.at === at && was.r && typeof was.r === 'object') { adopt(was.r); kept = Sync.record(adopted); }
    }
    if (local && local.hoods) adopt(local);
  }
  async function connectStore() {
    if (!window.claude || !window.claude.use) { connectSync(); if (!roadApi) roadBootCheck(true); return; } // no roads here (no shared log): a #road-- link ends as the first screen
    roadBootCheck(true); // (roads exist on the hosted shared log only)
    try {
      const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
      const uid = u ? await u.id() : null;
      if (!d || !uid) { state.store = 'local'; return; }
      // One logbook for everyone the artifact is shared with (last write wins). Logs kept under the older
      // per-person path are copied into it the first time the shared one is found empty.
      docRef = d.doc('logbook/shared'); state.store = 'db';
      const mine = d.doc('data/users/' + uid + '/explored');
      let seeded = false;
      docRef.onSnapshot(async snap => {
        if (window.Trash) Trash.logIn();
        const data = snap.exists ? (snap.data() || {}) : null;
        if (data && ((data.updatedAt && data.updatedAt === lastSent) || (snap.metadata && snap.metadata.hasPendingWrites))) return; // our own write coming back: nothing new, and a re-render would take the focus off the note
        if (data) { const f = adopt(data); if (!(snap.metadata && snap.metadata.fromCache)) saveFolded(f); } // doubles folded; saved only from the server's own copy, never from a cached one that may be behind it
        else if (!seeded && !(snap.metadata && snap.metadata.fromCache)) {
          seeded = true;
          let old = null; try { const m = await mine.get(); if (m.exists) old = m.data(); } catch (e) {}
          if (old && old.hoods) { const f = adopt(old); persist(); if (f.length && state.canWrite) toast(foldLine(f), 3200); }
          else if (local && local.hoods && Object.keys(local.hoods).length) persist();
        }
        if (state.lens === 'done') recolor(false); map.redraw();
        const boot = state.bootLoc; state.bootLoc = null;
        if (boot && normalize(boot).spot && !state.loc.spot) go(boot, { replace: true }); // a spot link whose spot has only now arrived
        else if (state.loc.spot && !state.spots[state.loc.spot]) go(normalize(state.loc).spot ? state.loc : { hood: state.loc.hood }, { replace: true }); else render();
      }, e => console.warn('subscription ended', e));
    } catch (e) { state.store = 'local'; console.warn('store unavailable', e); }
  }
  // ---------- hosted site: one shared logbook per secret link ----------
  // The key rides in ?log= so a bookmark or a shared link carries it; a link with a key adopts that log on this device.
  const KEY_RE = /^[A-Za-z0-9_-]{16,80}$/;
  // a log this device leaves is never lost: its key goes to the front of sbs-log-keys-prev (most recent first, distinct, at most 5, never
  // the log open now), whether it is left by Join or by opening a link with another key. The older single slot (sbs-log-key-prev) is
  // read into the list once, then removed. Keys are never shown in the page.
  function prevKeys() {
    let a = null, cur = null, old = null; try { cur = localStorage.getItem('sbs-log-key'); old = localStorage.getItem('sbs-log-key-prev'); a = JSON.parse(localStorage.getItem('sbs-log-keys-prev')); } catch (e) {}
    a = [old, ...(Array.isArray(a) ? a : [])].filter((k, i, s) => typeof k === 'string' && KEY_RE.test(k) && k !== cur && s.indexOf(k) === i).slice(0, 5);
    if (old !== null) try { localStorage.setItem('sbs-log-keys-prev', JSON.stringify(a)); localStorage.removeItem('sbs-log-key-prev'); } catch (e) {}
    return a;
  }
  function keepPrevKey(next) { try { const a = [localStorage.getItem('sbs-log-key'), ...prevKeys()].filter((k, i, s) => k && KEY_RE.test(k) && k !== next && s.indexOf(k) === i).slice(0, 5); localStorage.setItem('sbs-log-keys-prev', JSON.stringify(a)); } catch (e) {} }
  const linkKey = () => { let k = null; try { k = new URLSearchParams(location.search).get('log'); } catch (e) {} return k && KEY_RE.test(k) ? k : null; }; // the key the address names
  function syncKey() {
    let k = linkKey();
    if (k) { keepPrevKey(k); try { localStorage.setItem('sbs-log-key', k); } catch (e) {} return k; }
    try { k = localStorage.getItem('sbs-log-key'); } catch (e) {}
    if (!k) { k = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/-/g, ''); try { localStorage.setItem('sbs-log-key', k); } catch (e) {} }
    try { const u = new URL(location.href); u.searchParams.set('log', k); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
    return k;
  }
  function shareLink() { const u = new URL(location.href); u.hash = ''; return u.toString(); }
  async function shareLog() {
    const link = shareLink();
    try { if (navigator.share) { await navigator.share({ title: 'Seven by Seven', text: 'Our logbook', url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch (e) { prompt('Copy this link', link); }
  }
  const keyOf = raw => { let k = String(raw || '').trim(); try { const u = new URL(k); k = u.searchParams.get('log') || ''; } catch (e) { const m = k.match(/log=([A-Za-z0-9_-]+)/); if (m) k = m[1]; } return KEY_RE.test(k) ? k : null; };
  function switchLog(k) {
    leaving = true; const gone = pushLeave(feedKey, k), next = () => { location.href = location.pathname + '?log=' + k; };
    keepPrevKey(k); try { localStorage.setItem('sbs-log-key', k); for (const x of ['sbs-explored', 'sbs-explored-key', 'sbs-explored-seen']) localStorage.removeItem(x); } catch (e) {}
    if (gone) gone.then(next); else next();
  }
  // joining another log: the link goes in an in-page dialog that says first that this device switches logs, and that the log it
  // leaves keeps its key here (keepPrevKey). Nothing is replaced until Switch logs is tapped. back: the same dialog, without the
  // field, takes this device back to the log it left last (Settings offers it only when there is one)
  function joinLog(back) {
    back = back === true; const to = back ? prevKeys()[0] : null; if (back && !to) return;
    let dlg = $('join');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'join'; dlg.className = 'who'; dlg.setAttribute('aria-labelledby', 'join-t');
      dlg.innerHTML = `<form method="dialog" id="join-form" novalidate><h2 id="join-t">Join another log?</h2><p>This device will switch to that log: you will see and add to it instead of the one open now. Nothing is deleted, and this device keeps the current log's key so it can come back to it.</p>
        <div class="field"><label for="join-in">The shared link, or its key</label><input id="join-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="Paste the link"></div>
        <p class="err" id="join-err" role="alert" hidden></p>
        <div class="actions"><button type="button" class="btn quiet" id="join-cancel">Cancel</button><button type="submit" class="btn primary">Switch logs</button></div></form>`;
      document.body.appendChild(dlg);
    }
    if (typeof dlg.showModal !== 'function') { const k = back ? (confirm('Go back to the previous log?') ? to : null) : keyOf(prompt('Paste the shared link (or just its key)')); if (k) switchLog(k); return; } // a browser without the dialog: the old prompt
    const inp = dlg.querySelector('#join-in'), err = dlg.querySelector('#join-err'), form = dlg.querySelector('#join-form');
    inp.value = ''; err.hidden = true; inp.parentNode.hidden = back;
    dlg.querySelector('#join-t').textContent = back ? 'Back to the previous log?' : 'Join another log?';
    dlg.querySelector('#join-t + p').textContent = back ? 'This device will switch back to the log it used before this one. Nothing is deleted, and this device keeps the current log\'s key so it can come back to it.' : 'This device will switch to that log: you will see and add to it instead of the one open now. Nothing is deleted, and this device keeps the current log\'s key so it can come back to it.';
    form.onsubmit = e => {
      e.preventDefault(); const k = back ? to : keyOf(inp.value);
      if (!k) { err.textContent = 'That is not a Seven by Seven link.'; err.hidden = false; inp.focus(); return; }
      let cur = null; try { cur = localStorage.getItem('sbs-log-key'); } catch (x) {}
      dlg.close(); if (k === cur) { toast('This device already uses that log'); return; }
      switchLog(k);
    };
    dlg.querySelector('#join-cancel').onclick = () => dlg.close();
    dlg.showModal(); if (!back) inp.focus();
  }
  // ---- the name prompt: an in-page dialog. done(name) runs inside the Save / Skip tap, so a file picker it opens counts as tapped
  function askName(done) {
    let dlg = $('who');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'who'; dlg.className = 'who'; dlg.setAttribute('aria-labelledby', 'who-t');
      dlg.innerHTML = `<form method="dialog" id="who-form"><h2 id="who-t">Who is logging?</h2><p>Your name goes on what you add to this log, so the other phone sees who it was. Change it any time in Settings.</p>
        <div class="field"><label for="who-name">Your name</label><input id="who-name" maxlength="${WHO_MAX}" autocomplete="given-name" enterkeyhint="done" placeholder="First name"></div>
        <div class="actions"><button type="button" class="btn quiet" id="who-skip">Skip</button><button type="submit" class="btn primary">Save</button></div></form>`;
      document.body.appendChild(dlg);
    }
    if (typeof dlg.showModal !== 'function') { whoSet = true; done(who()); return; } // no dialog support: write without a name, ask again next visit
    const inp = dlg.querySelector('#who-name'), form = dlg.querySelector('#who-form'), skip = dlg.querySelector('#who-skip');
    inp.value = who();
    const finish = (name, esc) => { form.onsubmit = skip.onclick = dlg.oncancel = null; setWho(name); if (dlg.open) dlg.close(); done(who(), esc); };
    form.onsubmit = e => { e.preventDefault(); finish(inp.value); };
    skip.onclick = () => finish('');
    dlg.oncancel = e => { e.preventDefault(); finish('', true); }; // Escape: a skip, but not a tap (done is told, so it opens no file picker)
    dlg.showModal(); inp.focus();
  }
  // before a write to a shared log: the name, once per device
  const needsName = () => state.store === 'sync' && state.canWrite && !whoAsked();
  const beforeWrite = () => new Promise(r => needsName() ? askName(r) : r(who()));
  // adding a photo: photos.js opens the picker on the tap, so the first tap asks first, then taps the button again for the user. The
  // hero may have redrawn while the dialog was open: then it is that hero's add button now. After Escape there is no tap to open a
  // picker with, so nothing is replayed (the user taps + Photo again).
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ph-add]'); if (!b || b.disabled || !needsName()) return;
    e.preventDefault(); e.stopPropagation(); const h = b.closest('.hero[data-owner]'), owner = h && h.dataset.owner;
    askName((n, esc) => {
      if (esc) return;
      const nb = b.isConnected ? b : [...document.querySelectorAll('.hero[data-owner]')].filter(x => x.dataset.owner === owner).map(x => x.querySelector('[data-ph-add]:not([disabled])')).find(Boolean);
      if (nb && !nb.disabled) nb.click();
    });
  }, true);

  // ---------- what's new: the activity feed beside a shared log ----------
  // logs/<key>-ev/<id> = { t, by, d (device id), k, id, name, hood, n }, written when this device adds a spot, marks one been, walks
  // a place or adds photos, and only once the write itself went through. On open the last 30 are read; the ones by other devices
  // newer than this device's last seen id show at the top of the root panel until Seen. Ids come from the database, so they sort by
  // its clock (no skew between phones). While the app is open the feed's own stream fires on every new event and the feed is read
  // again, and what arrived is toasted.
  // Anyone with the link can write the feed: every field is checked and cut to length, and escaped where it reaches HTML.
  let feed = null, feedKey = null, feedTimer = null, photoOpts = null, feedReq = 0, feedDone = false; const told = new Set(); // told: events already shown this session (block or toast)
  state.news = []; // unseen events by others, newest first
  state.hist = []; // every event read so far (anyone's), newest first: the history the block lists. One array for good: older pages are pushed onto it
  const EV_KINDS = bare({ spot: 1, been: 1, photo: 1, place: 1, road: 1, roadbeen: 1 }); // road: a road added; roadbeen: one explored
  const EV_KEY = /^-[A-Za-z0-9_-]{19}$/; // a database push id only: a hand-written key ('zzzz') would sort after every real one and hide them
  const evStr = (v, n) => typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]/g, '').slice(0, n) : '';
  function cleanEv(key, e) {
    if (!EV_KEY.test(key) || !e || typeof e !== 'object' || !Object.hasOwn(EV_KINDS, e.k)) return null;
    return { key, k: e.k, t: evStr(e.t, 40), by: cleanName(evStr(e.by, 80)), d: evStr(e.d, 40), id: evStr(e.id, 120), name: evStr(e.name, 80).trim(), hood: evStr(e.hood, 80), n: e.k === 'photo' ? Math.max(1, Math.min(99, Math.floor(+e.n) || 1)) : 0 };
  }
  function logEvent(k, o) {
    if (!feed || state.store !== 'sync' || !state.canWrite) return;
    const ev = { t: new Date().toISOString(), by: who(), d: deviceId, k, id: String(o.id || '').slice(0, 120), name: String(o.name || '').slice(0, 80), hood: String(o.hood || '').slice(0, 80) };
    if (k === 'photo') ev.n = Math.max(1, o.n | 0);
    feed.push(ev).then(id => pushEv(ev, id), e => console.warn('event not saved', e));
  }
  function pushEv(ev, id) { // the other devices' notification, once the event is saved (js/push.js puts a burst of them into one)
    if (!window.Push || !Push.available()) return;
    try { const l = evLoc(ev); Push.queue({ k: ev.k, spot: l && l.spot || '', n: ev.n, line: evLine(ev), tag: typeof id === 'string' && EV_KEY.test(id) ? id : ev.t.replace(/[^A-Za-z0-9_-]/g, ''), hash: l ? hashOf(normalize(l)) : '' }); } catch (e) { console.warn('no notification', e); } // one tag per event: never a silent replacement
  }
  const seenId = () => { let s = null; try { s = localStorage.getItem('sbs-seen-' + feedKey); } catch (e) {} return s === '' || EV_KEY.test(s) ? s : null; }; // '': before every event; anything else unknown: never seen
  const setSeen = id => { if (id !== '' && !EV_KEY.test(id)) return; try { localStorage.setItem('sbs-seen-' + feedKey, id); } catch (e) {} };
  function evLine(e) { const by = e.by || 'Someone', nm = e.name || 'a spot'; if (e.k === 'road' || e.k === 'roadbeen') return `${by} ${evWhat(e)}`; return e.k === 'photo' ? `${by} added ${e.n === 1 ? 'a photo' : e.n + ' photos'} to ${nm}` : e.k === 'place' ? `${by} has been to ${nm}` : e.k === 'been' ? `${by} went to ${nm}` : `${by} logged ${nm}`; }
  function ago(t) { const d = Date.parse(t), m = (Date.now() - d) / 60000; if (!isFinite(m) || m < -5) return ''; return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 10080 ? Math.round(m / 1440) + (Math.round(m / 1440) === 1 ? ' day ago' : ' days ago') : niceDate(new Date(d).toISOString().slice(0, 10)); }
  // where a photo owner key points: a spot, a place, or a section
  function ownerLoc(owner) {
    for (const id in state.spots) if (ownerKey.spot(id) === owner) return { spot: id };
    for (const id in state.roads) if (ownerKey.road(id) === owner) return { road: id };
    for (const h of NAMES) { if (ownerKey.place(h) === owner) return { hood: h }; for (const s of subs(h)) if (ownerKey.section(h, s.name) === owner) return { hood: h, sub: s.name }; }
    const k = keptIn(owner); if (k) return { spot: k }; // an entry folded into another: its photos show there (an `also` id is its own owner key)
    return null;
  }
  function evLoc(e) { // every lookup by own key only: an event's id or hood of '__proto__' or 'constructor' finds nothing
    if ((e.k === 'spot' || e.k === 'been') && Object.hasOwn(state.spots, e.id)) return { spot: e.id };
    if (e.k === 'spot' || e.k === 'been') { const k = keptIn(e.id); if (k) return { spot: k }; } // logged before it was folded into another entry
    if (e.k === 'photo') { const l = ownerLoc(e.id); if (l) return l; }
    if (e.k === 'place' && Object.hasOwn(BY_SLUG, e.id)) return { hood: BY_SLUG[e.id] };
    if ((e.k === 'road' || e.k === 'roadbeen') && roadsOn() && Object.hasOwn(state.roads, e.id)) return { road: e.id };
    return Object.hasOwn(IDX, e.hood) ? { hood: e.hood } : null;
  }
  function openEv(e) { const l = evLoc(e); if (l) go(l, { tap: true }); else toast('That is no longer in the log', 2600); }
  const atRoot = () => !state.view && !state.query && !state.quiz && level(state.loc) === 0;
  async function readFeed(live) {
    if (!feed) return; const my = ++feedReq; let d;
    try { d = await feed.recent(30); } catch (e) { console.warn('feed unavailable', e); return; }
    if (my !== feedReq) return; // a later read was asked for: an older answer never replaces it
    if (!feedDone) { feedDone = true; live = false; } // the first answer is the backlog: the block shows it, no toast
    const raw = Object.keys(d && typeof d === 'object' ? d : {}), all = raw.sort().map(k => cleanEv(k, d[k])).filter(Boolean);
    if (!state.hist.length && raw.length < 30) histEnd = true; // a first page that is not full: nothing older
    let seen = seenId();
    if (seen === null) { seen = all.length ? all[all.length - 1].key : ''; setSeen(seen); } // first visit on this device: nothing counts as new
    const news = all.filter(e => e.key > seen && e.d !== deviceId).reverse(), arrived = news.filter(e => !told.has(e.key));
    news.forEach(e => told.add(e.key));
    const topWas = state.hist.length ? state.hist[0].key : '', got = new Set(all.map(e => e.key)), older = state.hist.filter(e => !got.has(e.key));
    state.hist.length = 0; state.hist.push(...all, ...older); state.hist.sort((a, b) => a.key < b.key ? 1 : a.key > b.key ? -1 : 0); // this page joined to the older ones already read
    const changed = news.map(e => e.key).join() !== state.news.map(e => e.key).join() || (state.hist.length ? state.hist[0].key : '') !== topWas; state.news = news;
    const busy = state.view === 'log' || state.view === 'roadedit' || !!($('who') && $('who').open); // a form or the name prompt is open: View would leave it and lose the draft
    if (live && arrived.length) { const e = arrived[0]; toast(evLine(e) + (arrived.length > 1 ? ` and ${arrived.length - 1} more` : ''), 6000, busy ? null : { label: 'View', run: () => openEv(e) }); }
    if (changed && atRoot() && !(document.activeElement && panel.contains(document.activeElement) && document.activeElement.matches('input, textarea'))) render(); // never under someone typing
  }
  const feedSoon = () => { clearTimeout(feedTimer); feedTimer = setTimeout(() => readFeed(true), 250); }; // one read for a burst of stream messages
  // The block is the log's history, newest first: three lines, and "Show more" opens a list that scrolls and reads older pages as its
  // end nears. A dot marks what this device has not seen (by others, after the last "Mark seen"). Seen acts on what the block last
  // drew (newsTop), never on an event read since while it could not redraw
  let newsOpen = false, newsTop = '', histEnd = false, histBusy = false, histCur = ''; // histCur: the oldest key the database has returned, valid event or not: the next older page ends there
  const isNew = (e, seen) => e.key > seen && e.d !== deviceId;
  const newsRow = (e, seen) => `<li><button type="button" class="row" data-news="${esc(e.key)}" title="${esc(evLine(e) + (ago(e.t) ? ', ' + ago(e.t) : ''))}"><span class="ic${isNew(e, seen) ? ' new' : ''}">${isNew(e, seen) ? '<span class="sr">New: </span>' : ''}</span><span class="nm"><b>${esc(e.by || 'Someone')}</b> ${esc(evWhat(e))}</span><time class="rt" datetime="${esc(e.t)}">${esc(agoShort(e.t))}</time></button></li>`;
  const NEWS_END = '<li class="end">The start of the log</li>';
  function markSeen() { if (newsTop && newsTop > (seenId() || '')) setSeen(newsTop); state.news = state.news.filter(e => e.key > newsTop); render(); }
  function newsBlock() {
    const h = state.hist; if (!h.length) { newsOpen = false; return ''; }
    newsTop = h[0].key; const seen = seenId() || '', cut = newsOpen ? h.length : Math.min(3, h.length), unshown = h.slice(cut).filter(e => isNew(e, seen)).length;
    return `<section class="news" aria-label="Latest in the log"><h3>Latest${state.news.length ? '<button type="button" class="act" id="news-seen">Mark seen</button>' : ''}</h3>
      <ul class="rows${newsOpen ? ' news-scroll" tabindex="0' : ''}">${h.slice(0, cut).map(e => newsRow(e, seen)).join('')}${newsOpen && histEnd ? NEWS_END : ''}</ul>${newsOpen ? '<button type="button" class="more" id="news-less">Show less</button>' : h.length > cut || !histEnd ? `<button type="button" class="more" id="news-more">Show more${unshown ? ` · ${unshown} new` : ''}</button>` : ''}</section>`;
  }
  function wireNews(top) {
    const sec = panel.querySelector('.news'); if (!sec) return; pushOffer(); const q = x => sec.querySelector(x);
    sec.addEventListener('click', e => { const b = e.target.closest('[data-news]'), ev = b && state.hist.find(x => x.key === b.dataset.news); if (ev) openEv(ev); }); // one listener: rows of older pages are added later
    if (q('#news-seen')) q('#news-seen').addEventListener('click', markSeen);
    if (q('#news-more')) q('#news-more').addEventListener('click', e => { newsOpen = true; render(); const l = panel.querySelector('#news-less'); if (l && !e.detail) l.focus({ preventScroll: true }); }); // from the keyboard (no click count): the focus follows to the line that took its place
    if (q('#news-less')) q('#news-less').addEventListener('click', e => { newsOpen = false; render(); const m = panel.querySelector('#news-more'); if (m && !e.detail) m.focus({ preventScroll: true }); });
    const ul = q('.news-scroll'); if (!ul) return;
    ul.scrollTop = top || 0; ul.addEventListener('scroll', () => { if (ul.scrollHeight - ul.scrollTop - ul.clientHeight < 160) olderNews(); }, { passive: true });
    if (ul.scrollHeight - ul.clientHeight < 160) olderNews(); // a list too short to scroll yet: the next page now
  }
  async function olderNews() {
    if (!feed || !feed.before || histBusy || histEnd || !state.hist.length) return; histBusy = true;
    const last = histCur || state.hist[state.hist.length - 1].key; let d = null;
    try { d = await feed.before(last, 31); } catch (e) { console.warn('older news unavailable', e); histBusy = false; return; }
    const raw = Object.keys(d && typeof d === 'object' ? d : {}), have = new Set(state.hist.map(e => e.key));
    const more = raw.sort().reverse().map(k => cleanEv(k, d[k])).filter(e => e && e.key < last && !have.has(e.key)), oldest = raw.length ? raw[raw.length - 1] : last;
    if (raw.length < 31 || !(oldest < last)) histEnd = true; else histCur = oldest; // a page that is not full, or holds nothing older: the start of the log. Else the next page ends at the oldest key read, whatever it held: entries that are not events never stall it
    state.hist.push(...more); histBusy = false;
    const ul = panel.querySelector('.news-scroll'); if (!ul) return; // closed or left meanwhile: the rows are drawn when it opens again
    const seen = seenId() || ''; ul.insertAdjacentHTML('beforeend', more.map(e => newsRow(e, seen)).join('') + (histEnd ? NEWS_END : ''));
    if (!histEnd && ul.scrollHeight - ul.scrollTop - ul.clientHeight < 160) olderNews();
  }
  // "12m", "3h", "2d", then the date: the row's short time
  function agoShort(t) { const d = Date.parse(t), m = (Date.now() - d) / 60000; if (!isFinite(m) || m < -5) return ''; return m < 1 ? 'now' : m < 60 ? Math.round(m) + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : m < 10080 ? Math.round(m / 1440) + 'd' : niceDate(new Date(d).toISOString().slice(0, 10)); }
  function evWhat(e) { const nm = e.name || 'a spot'; if (e.k === 'road' || e.k === 'roadbeen') return `${e.k === 'road' ? 'added' : 'explored'} a road${e.name ? ': ' + e.name : ''}`; return e.k === 'photo' ? `added ${e.n === 1 ? 'a photo' : e.n + ' photos'} to ${nm}` : e.k === 'place' ? `explored ${nm}` : e.k === 'been' ? `went to ${nm}` : `logged ${nm}`; }
  // photos.js: who adds a photo, what was added (an event), where photos of a road were taken (pinned on it), and the days the photos
  // added to a been spot were taken on: each day that is not yet a visit becomes one (applied at once; the toast offers Undo)
  function photoAdded(owner, ids, label, where, nv = 0) {
    const n = Array.isArray(ids) ? ids.length : ids && typeof ids === 'object' ? Object.keys(ids).length : 0; if (!n) return;
    const l = ownerLoc(owner), rd = l && l.road ? state.roads[l.road] : null, hood = l ? (l.spot ? state.spots[l.spot].hood : rd ? rd.hood || '' : l.hood) : '';
    logEvent('photo', { id: owner, name: label || (l && l.spot ? state.spots[l.spot].name : rd ? rd.name : l ? l.sub || l.hood : ''), hood, n });
    if (rd) pinNew(l.road, Array.isArray(ids) ? ids : [], where && typeof where === 'object' ? where : {}, nv);
  }
  const photoDays = dates => { const t = today(); return [...new Set([].concat(dates))].filter(d => realDay(d) && d >= '1900' && d <= t).sort(); }; // real days of the calendar ('2026-02-31' is none), 1900 up to today, each once, earliest first
  const PHOTO_NEAR_M = 500, PHOTO_WIDE_M = 2000; // a photo taken farther than this from its spot was taken somewhere else; a park or a view is a large place, so it gets the wider one
  function photoTaken(owner, dates, label, shots) { // shots: [[day, [lon, lat] | null], ...], each dated photo of the batch with where it was taken (js/photos.js)
    const l = ownerLoc(owner), id = l && l.spot, sp = id && state.spots[id]; if (!sp || sp.status !== 'been' || !state.canWrite) return;
    // a photo taken somewhere else (the sandwich, eaten at a friend's) does not say when the visit was: its day is left out. One with no position counts, as before
    const near = sp.kind === 'park' || sp.kind === 'view' ? PHOTO_WIDE_M : PHOTO_NEAR_M;
    if (Array.isArray(shots) && okLL(sp.lat, sp.lon)) dates = shots.filter(s => { const p = s && s[1]; return !(Array.isArray(p) && okLL(p[1], p[0])) || metres({ lon: p[0], lat: p[1] }, sp) <= near; }).map(s => s[0]);
    const days = photoDays(dates); if (!days.length) return;
    const was = { at: sp.at, visits: Array.isArray(sp.visits) ? sp.visits.slice() : null }, snap = s => JSON.stringify([s.at, s.visits || null]);
    const b0 = window.Stamps ? Stamps.snap() : null; // a visit date can earn a stamp (Year round, Weekend streak): js/stamps.js
    // how: js/lookback.js (none when the day is already a visit; 'set' a spot with no date, or one logged today, takes the photo's day; 'add' one more visit). Older code without it moves the date to the earliest day
    const got = []; let said = '';
    for (const d of window.Lookback ? days : days.slice(0, 1)) {
      const how = window.Lookback ? Lookback.photoOffer(sp, d) : sp.at === d ? null : 'set'; if (!how) continue;
      const line = window.Lookback ? Lookback.photoDate(sp, d, how) : (sp.at = d, ''); if (line === null) continue; // not kept (said there)
      got.push([d, how]); if (line) said = line;
    }
    if (!got.length) return;
    const st = b0 ? Stamps.toastLine(b0) : '', [date, how] = got[0];
    const now = snap(sp); stamped = null; render(); map.redraw();
    // Undo puts back the dates as they were, unless they changed again since (an edit, a sync) or the log went read-only
    toast((said || (got.length > 1 ? `${sp.name}: ${got.length} visits added, from the photos` : how === 'add' ? `${sp.name}: ${niceDate(date)} added as a visit` : `${sp.name}: visit date set to ${niceDate(date)}, from the photo`)) + (st ? ' ' + st : ''), 9000, { label: 'Undo', run: async () => { const s = state.spots[id]; if (!s || !state.canWrite || snap(s) !== now) return; s.at = was.at; if (was.visits) s.visits = was.visits; else delete s.visits; stamped = null; render(); map.redraw(); if (await persist() !== false) toast(was.at ? `${s.name}: back to ${niceDate(was.at)}` : `${s.name}: the date is taken off`); } });
    persist();
  }
  // The photos already in the log, once: photoTaken's rule for the photos added before it. On every been spot, each day one of its
  // photos was taken on that is not yet a visit becomes one (a spot with no date takes the first). It runs by itself a few seconds
  // after the shared log arrives, on a log that can be written, and reads no picture: one list of who has photos, each such spot's
  // photo ids, and each photo's capture day. The database refuses list reads (shallow) that come faster than about eight a second,
  // so the id lists are read one at a time with a pause, and a refused read is asked again after a wait. A read that still fails
  // ends it with nothing changed: it starts again a minute later, twice at most, and then the next time the app opens.
  // Done is marked in the log (pv, so no other device repeats it) and on this device (sbs-pv, so a visit taken off by hand never
  // comes back from here). One toast with one Undo for all of it; Undo leaves the marks, so it is not done again.
  const PV_AT_ONCE = 4, PV_MAX = 4000, PV_GAP = 400, PV_WAITS = [1500, 3000, 6000], PV_AGAIN = 60000; // capture days read at once; photos looked at, at most; the pause after a list read; the waits before a refused read is asked again; the wait before a pass that failed starts again
  const pvHere = () => { try { const k = photoOpts && photoOpts.api && photoOpts.api.key; return !!k && localStorage.getItem('sbs-pv') === k; } catch (e) { return false; } };
  let pvBusy = false, pvTries = 0;
  async function visitsFromPhotos() {
    const api = photoOpts && photoOpts.api;
    if (pvBusy || !api || !api.owners || !api.taken || !window.Lookback || !state.canWrite || state.store !== 'sync' || state.pv || pvHere()) return null;
    pvBusy = true;
    const found = {}; // spot id → the days its photos were taken on
    try {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const read = async f => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i >= PV_WAITS.length || (e && e.code === 'invalid_argument')) throw e; await wait(PV_WAITS[i]); } } }; // refused or dropped: asked again, three times (a log that turned read-only is not)
      const have = await read(() => api.owners()), jobs = []; await wait(PV_GAP); // (a list read too)
      for (const id in state.spots) { const sp = state.spots[id]; if (!sp || sp.status !== 'been') continue; for (const o of new Set([id].concat(alsoOf(id)).map(ownerKey.spot))) if (Object.hasOwn(have, o)) jobs.push([id, o]); }
      const pool = async (list, run, atOnce, gap) => { let i = 0, stop = false; await Promise.all(Array.from({ length: Math.min(atOnce, list.length) }, async () => { while (i < list.length && !stop) { try { await run(list[i++]); if (gap && i < list.length) await wait(gap); } catch (e) { stop = true; throw e; } } })); }; // one read fails for good: the others take no more
      const photos = []; await pool(jobs, async ([id, o]) => { for (const pid of Object.keys(await read(() => api.ids(o)))) photos.push([id, o, pid]); }, 1, PV_GAP); // list reads: one at a time, with a pause
      await pool(photos.slice(0, PV_MAX), async ([id, o, pid]) => { const d = await read(() => api.taken(o, pid)); if (typeof d === 'string') (found[id] = found[id] || []).push(d); }, PV_AT_ONCE, 0);
    } catch (e) { console.warn('visits from photos: not read', e); pvBusy = false; if (!(e && e.code === 'invalid_argument') && pvTries++ < 2) setTimeout(() => { visitsFromPhotos().catch(x => console.warn('visits from photos', x)); }, PV_AGAIN); return null; }
    if (!state.canWrite || state.pv) return null; // went read-only, or another device finished first
    const b0 = window.Stamps ? Stamps.snap() : null, snap = s => JSON.stringify([s.at, s.visits || null]), was = {}, now = {}; let n = 0;
    for (const id in found) {
      const sp = Object.hasOwn(state.spots, id) ? state.spots[id] : null; if (!sp || sp.status !== 'been') continue; // the spot as it is now (a sync may have changed it meanwhile)
      const v0 = Lookback.visitsOf(sp), keep = { at: sp.at, visits: Array.isArray(sp.visits) ? sp.visits.slice() : null };
      for (const d of photoDays(found[id])) { const how = Lookback.photoOffer(sp, d); if (how) Lookback.photoDate(sp, d, how); }
      const add = Lookback.visitsOf(sp).filter(d => !v0.includes(d)).length; if (snap(sp) === JSON.stringify([keep.at, keep.visits])) continue;
      was[id] = keep; now[id] = snap(sp); n += add;
    }
    state.pv = 1; try { localStorage.setItem('sbs-pv', api.key); } catch (e) {}
    const ids = Object.keys(was), st = b0 && ids.length ? Stamps.toastLine(b0) : '';
    if (ids.length) {
      stamped = null; render(); map.redraw();
      toast(`${n === 1 ? '1 visit' : n + ' visits'} added from your photos' dates, on ${ids.length === 1 ? state.spots[ids[0]].name : ids.length + ' spots'}` + (st ? ' ' + st : ''), 12000, { label: 'Undo', run: async () => {
        if (!state.canWrite) return; let back = 0;
        for (const id of ids) { const s = Object.hasOwn(state.spots, id) ? state.spots[id] : null; if (!s || snap(s) !== now[id]) continue; s.at = was[id].at; if (was[id].visits) s.visits = was[id].visits; else delete s.visits; back++; } // only the spots not changed again since
        if (!back) return; stamped = null; render(); map.redraw(); if (await persist() !== false) toast('The visits are as they were');
      } });
    }
    persist(); return { spots: ids.length, visits: n };
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && feed) readFeed(true); }); // a home-screen app comes back without reloading

  function connectSync() {
    if (!window.Sync || !Sync.ready()) { state.store = 'local'; return; }
    let left = null; try { left = localStorage.getItem('sbs-log-key'); } catch (e) {} // the log this device had open: a link may name another
    const key = logKey = syncKey(); state.store = 'sync'; seen = kept || Sync.record(snapshot()); // until the record is read: the log as the database was last known to hold it (loadLocal), else as this device last kept it, so a save made before then sends only what was changed
    owed = kept ? unsaved() : null; keptAs = JSON.stringify(snapshot());
    if (Sync.events) { feed = Sync.events(key); feedKey = key; }
    if (window.Photos && Sync.photos) Photos.init(photoOpts = { api: Sync.photos(key), toast, canWrite: () => state.canWrite, who, onAdded: photoAdded, onTaken: photoTaken, source: srcPage });
    if (window.Trash && Sync.trash) Trash.connect(Sync.trash(key)); // Recently deleted, beside the log (js/trash.js); after Photos.init, whose hooks it sets
    if (window.Video) Video.init({ key, toast }); // videos on photos (js/video.js): its code is worked out from this key, never shown
    if (window.Push && Sync.push) { // phone notifications (js/push.js): this device's record beside this log follows the browser
      Push.init({ key, store: Sync.push(key), dev: deviceId, who }); pushLook();
      pushMark(key, false); const again = pushLeft(); // (back in a log it left: the record belongs there again)
      const gone = pushLeave(left, key); again.forEach(k => { if (!gone || k !== left) pushDrop(k); });
      (gone ? gone.then(Push.refresh) : Push.refresh()).then(pushLook);
    }
    { const sp = state.loc.spot || (state.bootLoc && state.bootLoc.spot); if (sp && window.Photos && Photos.preload) Photos.preload(ownerKey.spot(sp)); } // a #spot-- link: its photos set off now, beside the log, not after it
    if (Sync.roads && window.Roads) { // the roads: the local copy at once (a #road-- link opens on it), then the database, then its stream
      roadApi = Sync.roads(key); roadKey = key;
      if (roadBoot && window.Photos && Photos.preload && ROAD_ID.test(roadBoot)) Photos.preload(ownerKey.road(roadBoot));
      takeRoads(roadsLocal()); roadBootCheck(false); readRoads();
      roadUnwatch = roadApi.watch ? roadApi.watch(roadSoon) : null;
    }
    let seeded = false, fed = false, pvAsked = false;
    const unwatch = feed && feed.watch ? feed.watch(feedSoon) : null; // any device's new event (a photo too): read the feed again
    docRef = Sync.connect(key, data => {
      if (window.Trash) Trash.logIn(); // the trash is read with the first record, and again when the spots change
      if (!fed) { fed = true; readFeed(false); } // the first record, even our own write coming back: what is new since last time
      if (data && read && !landed && Sync.same(data, read)) { resave(); return; } // nothing new in it (our own save coming back, mostly): a re-render would take the focus off the note
      if (data && !pvAsked) { pvAsked = true; setTimeout(() => { visitsFromPhotos().catch(e => console.warn('visits from photos', e)); }, 5000); } // the log is in: a few seconds on, the photos already in it, once (see visitsFromPhotos)
      if (data) {
        const mine = unsaved(), first = !read, was = { done: state.done, want: state.want, spots: state.spots }, before = snapshot();
        const asRead = () => { const r = Sync.record(adopted); if (data.pv === 1) r.pv = 1; else delete r.pv; return r; }; // (adopt keeps this device's own pv mark; a record without it gets it back with the next save)
        if (owed) { // the first record since a restart: an entry the database changed after this device last knew it is shown as it is there, and the owed change of it is let go (it may even be the one that was changed: a save that arrived and was never answered)
          adopt(data); const theirs = Sync.changes(seen, asRead());
          for (const k of Object.keys(owed)) if (Object.hasOwn(theirs, k) && still(mine, k)) { const a = mine[k] && mine[k].also; delete mine[k]; if (Array.isArray(a)) for (const x of a) if (mine['spots/' + x] === null) delete mine['spots/' + x]; } // (with it the deletes of the entries folded into it: what they said is nowhere else)
          owed = null;
        }
        const f = adopt(data, mine); reads++; landed = null; // the record, with what this device has not saved yet kept over it
        read = Sync.record(data); seen = asRead();
        keepLog(); // the copy on this device moves on with seen
        if (f.length) saveFolded(f); else resave(); // doubles in the log as it arrived: folded and saved once; changes of this device's own the record lacks: sent again
        if (!first && !state.bootLoc && Sync.same(snapshot(), before)) { state.done = was.done; state.want = was.want; state.spots = was.spots; reflag(); return; } // it changes nothing shown here (another device's save crossing ours): the log's own objects stay, an open form still writes to them, and nothing is drawn again
      } else {
        read = Sync.record(null); seen = Sync.record(null); owed = null; // no record yet: the first save sends all there is
        if (!seeded) { seeded = true; if (local && local.hoods && Object.keys(local.hoods).length) persist(); else resave(); }
      }
      if (state.lens === 'done') recolor(false); map.redraw();
      const boot = state.bootLoc; state.bootLoc = null;
      if (boot && normalize(boot).spot && !state.loc.spot) go(boot, { replace: true });
      else if (state.loc.spot && !state.spots[state.loc.spot]) go(normalize(state.loc).spot ? state.loc : { hood: state.loc.hood }, { replace: true }); else render();
    }, e => { console.warn('sync ended', e); if (e && e.code === 'invalid_argument') { state.canWrite = false; if (unwatch) unwatch(); if (roadUnwatch) roadUnwatch(); render(); } }); // the log stream closed: the feed's and the roads' go too
    render();
  }
  async function exportLog() {
    const payload = { app: 'seven-by-seven', exportedAt: new Date().toISOString(), hoods: state.done, want: state.want, spots: Object.fromEntries(Object.entries(state.spots).map(([id, sp]) => { const { _xy, ...rest } = sp; return [id, rest]; })) };
    if (roadsOn()) payload.roads = Object.fromEntries(Object.keys(state.roads).map(id => [id, rawOf(state.roads[id])])); // as stored
    const text = JSON.stringify(payload, null, 1), filename = `seven-by-seven-${today()}.json`;
    if (window.claude && window.claude.use) { // inside claude.ai the page cannot start a download itself; the viewer offers the save
      try { const dl = await claude.use('downloads'); if (dl) { await dl.save({ filename, data: text }); toast('Exported'); return; } } catch (e) { if (e && e.code !== 'cancelled') toast('Export was not allowed here', 3000); return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function importLog(file) {
    if (!file) return;
    try {
      const body = JSON.parse(await file.text()); if (!body || typeof body !== 'object' || !(body.hoods || body.spots)) throw new Error('not a log');
      const takes = k => state.store !== 'sync' || Sync.named(k); // the shared log saves no entry under a name the database refuses: left out here, so the count is true
      let n = 0; for (const k in body.hoods || {}) if (takes(k) && !state.done[k]) { state.done[k] = body.hoods[k]; n++; } for (const k in body.want || {}) if (takes(k) && !state.want[k] && !state.done[k]) { state.want[k] = body.want[k]; n++; } for (const id in body.spots || {}) if (takes(id) && !state.spots[id]) { state.spots[id] = body.spots[id]; n++; }
      if (body.roads && typeof body.roads === 'object' && roadsOn() && state.canWrite) for (const id of Object.keys(body.roads)) { if (Object.hasOwn(state.roads, id) || Object.keys(state.roads).length >= ROAD_MAX) continue; const r = okRoad(id, body.roads[id]); if (r) { n++; roadWrite(id, r, () => roadApi.put(id, rawOf(r)), `Could not import ${r.name}. Try again.`); } } // each road through the same check as one read from the database
      const f = adopt({ hoods: state.done, want: state.want, spots: state.spots, pv: state.pv }); await persist(); if (state.lens === 'done') recolor(true); map.redraw(); render(); toast(`Imported ${n} ${n === 1 ? 'thing' : 'things'}${f.length && state.canWrite ? '. ' + foldLine(f) : ''}`, f.length ? 3600 : undefined); // the import's own save carries the folds: one save, one toast
    } catch (e) { toast('That file is not a Seven by Seven log', 3000); }
  }

  // ---------- logging a place ----------
  function hoodAt(x, y) { for (let i = 0; i < HOODS.length; i++) { const bb = map.bbox[i]; if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue; if (Geom.inPolys(window.HPP[i], x, y)) return i; } return -1; }
  function locateXY(x, y) { const i = hoodAt(x, y); if (i < 0) return { hood: null, sub: null }; const j = map.subIndexAt(i, x, y); return { hood: HOODS[i].name, sub: j >= 0 ? subs(HOODS[i].name)[j].name : null }; }
  // ctx.place: a place from search's "More places", picked as from the form's suggestions (the phone keeps the map in view: half);
  // ctx.pin with ctx.name: search's Drop a pin, the name typed and the pin drop on at once
  const editDraft = id => { const sp = state.spots[id], d = Object.assign({}, sp, { hood: IDX[sp.hood] != null ? sp.hood : null, sub: IDX[sp.hood] != null ? sp.sub : null, id, x: sp._xy ? sp._xy[0] : null, y: sp._xy ? sp._xy[1] : null }); if (otherWho(sp)) { const e = okToo(sp.too, sp.by).find(e => sameWho(e.by, who())); d.rating = e && e.r || 0; /* their own rating, not the logger's */ } return d; };
  function startLog(ctx) {
    const sp = ctx.edit ? state.spots[ctx.edit] : null, pl = ctx.place || null;
    state.draft = sp ? editDraft(ctx.edit) : { id: null, name: ctx.name || '', kind: ADD_NEW ? 'other' : 'food', status: 'been', rating: 0, note: '', at: today(), hood: pl ? null : ctx.hood || state.loc.hood || null, sub: pl ? null : ctx.sub || (ctx.hood ? null : state.loc.sub) || null, lon: null, lat: null, x: null, y: null, where: '', src: null };
    // no place chosen (the first screen, a region): most likely it is where you stand, so the location lookup starts at once. With no
    // location (refused, unavailable, timed out, off the map) the form simply stays as it is, with no message
    dropLogNear(); const d = state.draft; if (pl) pickPlace(d, pl); if (ctx.pin) d.pinning = true; // pinning: no autofocus (on the phone a focus opens the sheet over the map)
    if (!sp && !d.hood && !pl && !ctx.pin && navigator.geolocation) d.locating = true;
    go(state.loc, { view: 'log', fly: false, replace: true, sheet: isPhone() ? (pl ? 'half' : ctx.pin ? 'peek' : sp ? 'full' : addDetent()) : undefined });
    if (ctx.pin) startPin();
    else if (!sp && !pl && !smallAdd()) { // (the small sheet waits for a tap in the field: the keyboard would cover the map it leaves in view)
      const qi = panel.querySelector('#lf-q'); if (qi) qi.focus({ preventScroll: true }); } // the name first, still inside the tap (iOS opens the keyboard only for a focus in a tap)
    if (d.locating) locate(pos => { d.locating = false; const here = boxAt(pos[0], pos[1]); if (state.draft === d && d.lon == null && here && here.area === areaKey(state.loc.region)) fillGps(d, pos); else gpsIdle(d); }, { quiet: true, fail: () => { d.locating = false; gpsIdle(d); } }); // (a position on another map, home while looking at Las Vegas, is not this spot's: the form stays as it is; Use my location still takes it)
  }
  // a location that lands while the form is open changes the form in place, never by a rebuild: that would take what is being typed,
  // the focus (on iOS, the keyboard), the caret and the open suggestions with it. Once the form is saved or left it does nothing.
  const openForm = d => state.draft === d && state.view === 'log' && panel.querySelector('#logform');
  function gpsIdle(d) { const b = openForm(d) && panel.querySelector('#lf-gps'); if (b) { b.disabled = false; b.removeAttribute('aria-busy'); b.textContent = 'Use my location'; } }
  function fillGps(d, pos) {
    if (state.draft !== d) return; const [x, y] = Geom.proj(pos), w = locateXY(x, y); Object.assign(d, { lon: pos[0], lat: pos[1], x, y, hood: w.hood || d.hood, sub: w.sub, src: 'gps', where: 'Your location' });
    const f = !state.placing && openForm(d); if (!f) return; // a pin drop is on: its Back draws the form from the draft
    const road = roadMode(d), qi = f.querySelector('#lf-q'), lb = f.querySelector('label[for="lf-q"]'); if (lb) lb.textContent = road ? 'Road' : 'Place';
    { const o = f.querySelector('#lf-clear'); if (o) o.parentNode.remove(); } (road && f.querySelector('#lf-rline') || qi).insertAdjacentHTML('afterend', whereLine(d)); f.querySelector('#lf-clear').addEventListener('click', () => clearWhere(d));
    for (const el of [f.querySelector('#lf-gps') && f.querySelector('#lf-gps').parentNode, f.querySelector('#lf-hint'), f.querySelector('#lf-actions span')]) if (el) el.remove(); // what a placed form has not
    if (!d.id && !ADD_NEW) { const h = head.querySelector('h2'); if (h) h.innerHTML = d.hood ? `In ${esc(d.sub || d.hood)}` : 'Somewhere on the map'; }
    if (road) nearRoads(d);
  }
  // the line under the name once the spot has a place: where it is, and 'change' to take the place off again
  const whereLine = d => `<small style="color:var(--muted);font-size:12.5px">${ICON.pin.replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px;fill:none;stroke:currentColor;stroke-width:2"')} ${esc(d.where || '')}${(() => { const w = d.where || ''; const parts = [d.sub, d.hood].filter(x => x && !w.includes(x)); const tail = parts.length ? parts.join(', ') : (w ? '' : 'outside the tracked places'); return (w && tail ? ' · ' : '') + esc(tail); })()} <button type="button" class="act" id="lf-clear" style="border:0;background:none;color:var(--accent-deep, var(--accent));font-weight:600;padding:0 0 0 6px">change</button></small>`;
  function clearWhere(d) { d.lon = d.lat = d.x = d.y = null; d.where = ''; d.src = null; if (ADD_NEW && !d.id) d.kind = 'other'; renderLogForm(); }
  // ---- the + sheet's Road mode (a new log, roads on, a log that can be written): a road picked from street search or from the roads
  // near the form's position (Roads.nearby), added with addRoad as explored or not, its date and note. d.mode 'spot' | 'road'; d.road
  // the road picked; d.rq what was typed; d.rst 'been' | 'want'. Spot mode is the form as it always was, with the switch above it
  const canRoadMode = d => !d.id && roadsOn() && state.canWrite && typeof Roads.nearby === 'function';
  const roadMode = d => canRoadMode(d) && d.mode === 'road';
  const farM = m => m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1) + ' km'; // js/fromphotos.js far()
  const pickedLine = d => `<small id="lf-rline" style="display:block;color:var(--muted);font-size:12.5px">${ICON.road.replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px"')} ${esc(placeLine(Object.assign({}, d.road, { osm: '' })) || 'Road')} <button type="button" class="act" id="lf-rclear" style="border:0;background:none;color:var(--accent-deep, var(--accent));font-weight:600;padding:0 0 0 6px">change</button></small>`;
  // the roads near the form's position: one lookup a position (kept while the form is open, so a redraw or a mode switch asks
  // nothing again), aborted when the position changes or the form is left, and drawn into its own slot, never by a rebuild
  let logNear = null; // { d, key, ac, st: 'busy' | 'done' | 'fail', rows }
  function dropLogNear(keepDone) { if (!logNear || (keepDone && logNear.st !== 'busy' && state.draft === logNear.d)) return; logNear.ac.abort(); logNear = null; }
  function nearRoads(d, again) {
    if (!roadMode(d) || d.lon == null) { if (logNear && (logNear.d !== d || d.lon == null)) dropLogNear(); paintNear(d); return; }
    const key = (+d.lon).toFixed(6) + ',' + (+d.lat).toFixed(6);
    if (again || !logNear || logNear.d !== d || logNear.key !== key) {
      dropLogNear(); const ac = new AbortController(), ln = logNear = { d, key, ac, st: 'busy', rows: null };
      Roads.nearby(d.lon, d.lat, { radius: 250, limit: 5, signal: ac.signal }).then(rows => { if (logNear !== ln) return; ln.st = 'done'; ln.rows = rows; paintNear(d); }, e => { if (logNear !== ln || (e && e.code === 'stopped')) return; ln.st = 'fail'; paintNear(d); });
    }
    paintNear(d);
  }
  function paintNear(d) {
    const slot = openForm(d) && panel.querySelector('#lf-near'); if (!slot) return;
    const ln = logNear && logNear.d === d && d.lon != null ? logNear : null, rows = ln && ln.st === 'done' ? ln.rows : null;
    slot.innerHTML = !ln ? '' : ln.st === 'busy' ? '<h3>Roads near you</h3><p class="empty">Looking for roads…</p>' : ln.st === 'fail' ? '<h3>Couldn’t load roads near you <button type="button" class="act" data-near-retry>Retry</button></h3>' : !rows.length ? '<p class="empty">No named roads near here.</p>'
      : `<h3>Roads near you</h3><ul class="rows">${rows.map((r, i) => { const have = savedRoad(r); return `<li><button type="button" class="row rdrow" data-near-road="${i}">${roadIc(have ? roadMark(have) || rowMark(r) : rowMark(r))}<span class="nm">${esc(r.name)}<small>${esc(farM(r.d) + ' away' + (have ? ' · in your log' : ''))}</small></span><span class="rt pin-action">${have ? 'Open road' : 'Add road'}</span></button></li>`; }).join('')}</ul>`;
    const rt = slot.querySelector('[data-near-retry]'); if (rt) rt.addEventListener('click', () => nearRoads(d, true));
    slot.querySelectorAll('[data-near-road]').forEach(b => b.addEventListener('click', () => { const r = rows && rows[+b.dataset.nearRoad]; if (r) roadFromForm(d, r); }));
  }
  // a road from the form (a nearby row, or Save road): the form is left first (so Back from the road never lands on it), then addRoad
  // opens the road in the log or adds it with the form's status, date and note
  function roadFromForm(d, r) {
    if (state.draft !== d) return; const di = panel.querySelector('#lf-date'); if (di) d.at = di.value || today(); // (iOS may not have fired change before the tap)
    const area = (boxAt(r.lon, r.lat) || {}).area || areaKey(state.loc.region), o = { st: d.rst === 'want' ? 'want' : 'been', at: d.at, note: d.note };
    dropLogNear(); state.draft = null; stopPlacing(); go(state.loc, { replace: true, fly: false });
    return addRoad(r, area, o);
  }
  function saveRoadDraft(d) {
    if (d.road) { const have = savedRoad(d.road), nm = have ? state.roads[have].name : '', p = roadFromForm(d, d.road); if (have) toast(`${nm} is already in your log`, 3200); return p; } // opened as it is: said, since the form's status and note are not applied to it
    const qi = panel.querySelector('#lf-q'); if (qi) qi.focus(); toast('Pick a road: search for one or tap one nearby', 3200);
  }
  // street search for the road field: place search's road rows (as the top search field's, js/places.js roadRows), streets only
  async function suggestRoads(v, sug, qi, explicit) {
    const my = ++sugCtrl, d = state.draft; if (!d) return;
    const hb = d.hood ? (() => { const bb = map.hoodBBox(IDX[d.hood]); return Geom.unproj((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2); })() : null, bias = d.lon != null ? [d.lon, d.lat] : hb;
    const at = bias || Geom.unproj(map.cam.x + map.cam.w / 2, map.cam.y + map.cam.w * map.H / map.W / 2), box = boxAt(at[0], at[1]); let res = [], streets = [], landed = false;
    const live = () => my === sugCtrl && state.draft === d && roadMode(d) && !d.road && !!openForm(d);
    const show = () => {
      if (!live()) return; const all = res.filter(r => r && r.road).concat(streets.filter(r => r && typeof r.name === 'string' && okLL(r.lat, r.lon)));
      const rows = window.Places.roadRows ? window.Places.roadRows(all, v, bias) : all.slice(0, 3); if (!rows.length) { if (landed) sug.hidden = true; return; }
      sug.hidden = false; sug.innerHTML = rows.map((r, i) => `<li><button type="button" data-ri="${i}"><span><b>${esc(r.name)}</b><small>${esc(placeLine(Object.assign({}, r, { osm: '' })))}</small></span><span class="k">Road</span></button></li>`).join('');
      sug.querySelectorAll('[data-ri]').forEach(b => b.addEventListener('click', () => pickRoad(d, rows[+b.dataset.ri])));
    };
    try { res = await window.Places.search(v, bias, { explicit, bbox: box ? box.b : null, roads: true, onRoads: list => { streets = Array.isArray(list) ? list : []; show(); } }); } catch (e) { if (e.name === 'AbortError') return; res = []; }
    landed = true; show();
  }
  function pickRoad(d, r) { if (state.draft !== d || !r) return; d.road = { name: String(r.name).slice(0, 80), lon: r.lon, lat: r.lat, where: typeof r.where === 'string' ? r.where.split(' · ').filter(w => w.trim().toLowerCase() !== String(r.name).trim().toLowerCase()).join(' · ').slice(0, 120) : '' }; d.rq = d.road.name; renderLogForm(); } // (its own name left out of the line under it)
  let sugTimer = null, sugCtrl = 0;
  function renderLogForm() {
    const d = state.draft; if (!d) { state.view = null; render(); return; }
    if (roadMode(d)) return renderRoadForm(d);
    const placed = d.lon != null, short = ADD_NEW && !d.id, small = short && smallAdd(), named = (d.name || '').trim() ? '' : ' disabled'; if (short) addSlide(); // short: the place and the photos only, the rest is asked on the spot's own page
    if (short) setHead({ eyebrow: d.hood ? `In ${esc(d.sub || d.hood)}` : '', title: 'Add a spot', onBack: cancelLog, tools: [] });
    else setHead({ eyebrow: d.id ? 'Edit spot' : 'Log a place', title: d.id ? esc(d.name) : (d.hood ? `In ${esc(d.sub || d.hood)}` : 'Somewhere on the map'), onBack: cancelLog, tools: [] });
    panel.innerHTML = `<form id="logform" autocomplete="off"${small ? ' class="lf-sm"' : ''}>${canRoadMode(d) && !small ? modeSeg(d) : ''}
      <div class="field"><label for="lf-q">${placed ? 'Place' : 'Find the place'}</label><input id="lf-q" placeholder="Search a restaurant, bar, park…" value="${esc(d.name)}" ${placed || d.pinning || small ? '' : 'autofocus'}>
        ${placed ? whereLine(d) : ''}</div>
      <ul class="suggest" id="lf-sug" hidden></ul>
      <p class="empty" id="lf-nosearch" style="font-size:12.5px;margin:-4px 0 10px" ${state.searchDown ? '' : 'hidden'}>Live suggestions are not available here. Press Enter to search, or type the name and drop a pin.</p>
      ${placed ? '' : `<div class="actions" style="margin:0 0 14px"><button type="button" class="btn sm" id="lf-pin">${ICON.pin} Drop a pin on the map</button><button type="button" class="btn sm" id="lf-gps" ${d.locating ? 'disabled aria-busy="true"' : ''}>${d.locating ? 'Finding your location…' : 'Use my location'}</button></div>`}
      ${!d.id && !placed && window.FromPhotos ? FromPhotos.row() : ''}
      ${short ? `<p class="empty" id="lf-next" style="font-size:12.5px;margin-top:14px">Caption and category come next, on the spot itself.</p>` : `<div class="field"><label>Kind</label><div class="seg" id="lf-kind">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${d.kind === k}">${v.label}</button>`).join('')}</div></div>
      <div id="lf-types">${typeField(d)}</div>
      <div class="field"${d.id && state.spots[d.id] && state.spots[d.id].status !== 'want' && otherWho(state.spots[d.id]) ? ' hidden' : ''}><label>Status</label><div class="seg" id="lf-status"><button type="button" data-s="been" aria-pressed="${d.status === 'been'}">Been</button><button type="button" data-s="want" aria-pressed="${d.status === 'want'}">Bookmark for later</button></div></div>
      <div class="two lf-been" id="lf-been" ${d.status === 'been' ? '' : 'hidden'}>
        <div class="field" style="margin:0"><label>${d.id && state.spots[d.id] && otherWho(state.spots[d.id]) ? 'Your rating' : 'Rating'}</label><div class="rate" id="lf-rate">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-r="${n}" class="${n <= d.rating ? 'on' : ''}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div></div>
        <div class="field lf-when" style="margin:0"><label for="lf-date">When</label><input type="date" id="lf-date" value="${esc(d.at || today())}"></div>
      </div>
      <div class="field"><label for="lf-note">Note</label><textarea id="lf-note" rows="2" placeholder="What to order, who to bring, what to skip">${esc(d.note || '')}</textarea></div>`}
      ${d.id || placed || !isPhone() || short && !d.hood ? '' : `<p class="empty" id="lf-hint" style="font-size:12.5px">${d.hood ? `Without a pin it lands in the middle of ${esc(d.sub || d.hood)}.` : 'Pick a result, drop a pin or use your location to place it.'}</p>`}${small && canRoadMode(d) ? '<button type="button" class="sd-more" id="lf-road">Add a road instead</button>' : ''}
      ${short ? `<div class="actions lf-as" id="lf-actions">${askStars('Tap a star to add it', k => `data-as="${k}"${named}`, 'Add')}<button type="submit" class="btn" id="lf-want"${named}>${ICON.bookmark}Want to go</button>` : `<div class="actions" id="lf-actions"><button type="submit" class="btn primary">${d.id ? 'Save changes' : 'Save spot'}</button><button type="button" class="btn" id="lf-cancel">Cancel</button>`}${d.id || placed || isPhone() || short && !d.hood ? '' : `<span style="font-size:12.5px;color:var(--muted);align-self:center">Without a pin it lands in the middle of ${esc(d.sub || d.hood || 'the map')}.</span>`}</div>
    </form>`;
    const form = panel.querySelector('#logform'), qi = panel.querySelector('#lf-q'), sug = panel.querySelector('#lf-sug');
    qi.addEventListener('input', () => { d.name = qi.value; if (short) form.querySelectorAll('#lf-actions [type=submit], #lf-actions [data-as]').forEach(b => { b.disabled = !qi.value.trim(); }); if (placed && d.src === 'search') return; clearTimeout(sugTimer); const v = qi.value.trim(); if (v.length < 2) { sug.hidden = true; return; } sugTimer = setTimeout(() => suggest(v, sug, qi, false), 280); });
    qi.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(sugTimer); const first = sug.querySelector('[data-i]'); if (first && !sug.hidden) first.click(); else if (qi.value.trim().length >= 2 && !(placed && d.src === 'search')) suggest(qi.value.trim(), sug, qi, true); } });
    panel.querySelectorAll('#lf-kind [data-k]').forEach(b => b.addEventListener('click', () => { if (d.kind !== b.dataset.k) d.type = ''; d.kind = b.dataset.k; panel.querySelectorAll('#lf-kind [data-k]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); const t = panel.querySelector('#lf-types'); if (t) { t.innerHTML = typeField(d); wireTypes(); } }));
    const wireTypes = () => panel.querySelectorAll('#lf-types [data-st]').forEach(b => b.addEventListener('click', () => { d.type = typeTap(b); panel.querySelectorAll('#lf-types [data-st]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.st === d.type))); })); wireTypes();
    panel.querySelectorAll('#lf-status [data-s]').forEach(b => b.addEventListener('click', () => { d.status = b.dataset.s; panel.querySelectorAll('#lf-status [data-s]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); const bn = panel.querySelector('#lf-been'), was = bn.hidden; bn.hidden = d.status !== 'been'; if (was && !bn.hidden && window.Motion) Motion.reveal(bn); }));
    panel.querySelectorAll('#lf-rate [data-r]').forEach(b => b.addEventListener('click', () => { d.rating = d.rating === +b.dataset.r ? 0 : +b.dataset.r; panel.querAll = null; panel.querySelectorAll('#lf-rate [data-r]').forEach(x => x.classList.toggle('on', +x.dataset.r <= d.rating)); }));
    if (!short) { panel.querySelector('#lf-date').addEventListener('change', e => d.at = e.target.value || today()); { const n = panel.querySelector('#lf-note'); growTa(n); n.addEventListener('input', e => { d.note = e.target.value; growTa(n); }); } }
    { const c = panel.querySelector('#lf-cancel'), r = panel.querySelector('#lf-road'); if (c) c.addEventListener('click', cancelLog); if (r) r.addEventListener('click', () => { clearTimeout(sugTimer); sugCtrl++; d.mode = 'road'; renderLogForm(); sheet.set('full', { quiet: true }); }); } // (lf-road: as the Road half of the switch, wireMode)
    panel.querySelectorAll('#lf-actions [data-as]').forEach(b => b.addEventListener('click', () => { if (state.draft !== d) return; d.status = 'been'; d.rating = +b.dataset.as; litStars(b); saveDraft().then(() => { if (state.draft === d) form.querySelectorAll('[data-as].on').forEach(e => e.classList.remove('on')); }); })); // (still here: it has no place yet)
    const clr = panel.querySelector('#lf-clear'); if (clr) clr.addEventListener('click', () => clearWhere(d));
    const pin = panel.querySelector('#lf-pin'); if (pin) pin.addEventListener('click', startPin);
    const gps = panel.querySelector('#lf-gps'); if (gps) gps.addEventListener('click', () => locate(pos => { if (state.draft === d) fillGps(d, pos); }));
    form.addEventListener('submit', e => { e.preventDefault(); if (short) { if (!e.submitter || e.submitter.id !== 'lf-want') return; d.status = 'want'; } saveDraft(); }); // (short: only a star adds a visit, above)
    wireMode(d);
  }
  const modeSeg = d => `<div class="field"><div class="seg" id="lf-mode" role="group" aria-label="What to log"><button type="button" data-mode="spot" aria-pressed="${!roadMode(d)}">Spot</button><button type="button" data-mode="road" aria-pressed="${roadMode(d)}">Road</button></div></div>`;
  function wireMode(d) { panel.querySelectorAll('#lf-mode [data-mode]').forEach(b => b.addEventListener('click', () => { if (state.draft !== d || (d.mode || 'spot') === b.dataset.mode) return; clearTimeout(sugTimer); sugCtrl++; d.mode = b.dataset.mode; renderLogForm(); if (smallAdd()) sheet.set(addDetent(), { quiet: true }); })); } // the position, date and note stay; each mode keeps its own typed text
  function renderRoadForm(d) {
    const placed = d.lon != null, st = d.rst === 'want' ? 'want' : 'been';
    setHead({ eyebrow: 'Log a road', title: d.hood ? `In ${esc(d.sub || d.hood)}` : 'Somewhere on the map', onBack: cancelLog, tools: [] });
    panel.innerHTML = `<form id="logform" autocomplete="off">${modeSeg(d)}
      <div class="field"><label for="lf-q">Road</label><input id="lf-q" placeholder="Search a street or highway…" value="${esc(d.road ? d.road.name : d.rq || '')}" ${d.road ? 'readonly' : ''} enterkeyhint="search">
        ${d.road ? pickedLine(d) : ''}${placed ? whereLine(d) : ''}</div>
      <ul class="suggest" id="lf-sug" hidden></ul>
      ${placed ? '' : `<div class="actions" style="margin:0 0 14px"><button type="button" class="btn sm" id="lf-pin">${ICON.pin} Drop a pin on the map</button><button type="button" class="btn sm" id="lf-gps" ${d.locating ? 'disabled aria-busy="true"' : ''}>${d.locating ? 'Finding your location…' : 'Use my location'}</button></div>`}
      <div class="pin-roads lf-near" id="lf-near" aria-live="polite"></div>
      ${window.FromPhotos ? FromPhotos.row({ road: true }) : ''}
      <div class="field"><label>Status</label><div class="seg" id="lf-rst"><button type="button" data-rs="been" aria-pressed="${st === 'been'}">Explored</button><button type="button" data-rs="want" aria-pressed="${st === 'want'}">Want to explore</button></div></div>
      <div class="field lf-when" id="lf-rwhen" ${st === 'been' ? '' : 'hidden'}><label for="lf-date">When</label><input type="date" id="lf-date" max="${today()}" value="${esc(d.at || today())}"></div>
      <div class="field"><label for="lf-note">Note</label><textarea id="lf-note" rows="2" maxlength="${NOTE_MAX}" placeholder="Best stretch, where to pull over, when to go">${esc(d.note || '')}</textarea></div>
      <div class="actions" id="lf-actions"><button type="submit" class="btn primary">Save road</button><button type="button" class="btn" id="lf-cancel">Cancel</button></div>
    </form>`;
    const form = panel.querySelector('#logform'), qi = panel.querySelector('#lf-q'), sug = panel.querySelector('#lf-sug');
    qi.addEventListener('input', () => { if (d.road) return; d.rq = qi.value; clearTimeout(sugTimer); const v = qi.value.trim(); if (v.length < 2) { sugCtrl++; sug.hidden = true; return; } sugTimer = setTimeout(() => suggestRoads(v, sug, qi, false), 280); });
    qi.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(sugTimer); if (d.road) return; const first = sug.querySelector('[data-ri]'); if (first && !sug.hidden) first.click(); else if (qi.value.trim().length >= 2) suggestRoads(qi.value.trim(), sug, qi, true); } });
    panel.querySelectorAll('#lf-rst [data-rs]').forEach(b => b.addEventListener('click', () => { d.rst = b.dataset.rs; panel.querySelectorAll('#lf-rst [data-rs]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); const w = panel.querySelector('#lf-rwhen'), was = w.hidden; w.hidden = d.rst !== 'been'; if (was && !w.hidden && window.Motion) Motion.reveal(w); }));
    panel.querySelector('#lf-date').addEventListener('change', e => d.at = e.target.value || today());
    { const n = panel.querySelector('#lf-note'); growTa(n); n.addEventListener('input', e => { d.note = e.target.value; growTa(n); }); }
    panel.querySelector('#lf-cancel').addEventListener('click', cancelLog);
    const rc = panel.querySelector('#lf-rclear'); if (rc) rc.addEventListener('click', () => { d.road = null; d.rq = ''; renderLogForm(); const q2 = panel.querySelector('#lf-q'); if (q2) q2.focus({ preventScroll: true }); });
    const clr = panel.querySelector('#lf-clear'); if (clr) clr.addEventListener('click', () => clearWhere(d));
    const pin = panel.querySelector('#lf-pin'); if (pin) pin.addEventListener('click', startPin);
    const gps = panel.querySelector('#lf-gps'); if (gps) gps.addEventListener('click', () => locate(pos => { if (state.draft === d) fillGps(d, pos); }));
    form.addEventListener('submit', e => { e.preventDefault(); saveRoadDraft(d); });
    wireMode(d); nearRoads(d);
  }
  function startPin() { addSlide(); state.placing = true; state.pending = null; stage.classList.add('placing'); if (isPhone()) sheet.set('peek'); setHead({ eyebrow: 'Drop a pin', title: 'Tap the map', onBack: () => { stopPlacing(); renderLogForm(); if (isPhone()) sheet.set(state.draft && state.draft.id ? 'full' : addDetent()); }, tools: [] }); toast('Tap the map where it is', 3200); map.redraw(); }
  // a place picked from place search (the form's suggestions, search's "More places"): its name, where and kind, and the place and
  // section it is in. r.src: a pasted link's place without a name is a pin ('pin'); everything else is a search pick
  function pickPlace(d, r) { const [x, y] = Geom.proj([r.lon, r.lat]), w = locateXY(x, y), was = kindOf(d), had = typeOf(d); Object.assign(d, { name: r.name, lon: r.lon, lat: r.lat, x, y, where: r.where, src: r.src || 'search', hood: w.hood || d.hood, sub: w.sub, kind: r.kind || (ADD_NEW && !d.id ? 'other' : d.kind) }); d.type = r.type || (was === kindOf(d) ? had : ''); } // (a cinema is Fun · Movies, js/places.js; a place that says no type leaves the spot's own, if its category stays)
  async function suggest(v, sug, qi, explicit) {
    const my = ++sugCtrl, d = state.draft; let res = []; if (!d) return; // the form was saved or left before the typing pause ended
    const bias = d.hood ? (() => { const bb = map.hoodBBox(IDX[d.hood]); return Geom.unproj((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2); })() : null;
    const at = bias || Geom.unproj(map.cam.x + map.cam.w / 2, map.cam.y + map.cam.w * map.H / map.W / 2), box = boxAt(at[0], at[1]); // search the area of the chosen place, else of the map view
    try { res = await window.Places.search(v, bias, { explicit, bbox: box ? box.b : null }); } catch (e) { if (e.name === 'AbortError') return; sug.hidden = true; if (!state.searchDown) { state.searchDown = true; const n = panel.querySelector('#lf-nosearch'); if (n) n.hidden = false; } return; }
    if (window.Places.search.photonDown && !state.searchDown) { state.searchDown = true; const n = panel.querySelector('#lf-nosearch'); if (n) n.hidden = false; }
    if (my !== sugCtrl || !state.draft || state.view !== 'log') return;
    if (!res.length) { sug.hidden = true; return; }
    sug.hidden = false; sug.innerHTML = res.map((r, i) => `<li><button type="button" data-i="${i}"><span><b>${esc(r.name)}</b><small>${esc(r.where)}</small></span><span class="k">${esc(r.osm)}</span></button></li>`).join('');
    sug.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => { pickPlace(d, res[+b.dataset.i]); renderLogForm(); if (!d.id && smallAdd()) sheet.set(addDetent(), { quiet: true }); }));
  }
  function placePending(xy) {
    if (window.FromPhotos && FromPhotos.placed(xy)) return; // a pin for an outing from your photos (js/fromphotos.js)
    const tEl = $('toast'); tEl.classList.remove('on'); clearTimeout(toastTimer); // the 'tap the map' hint is done
    const [x, y] = xy, [lon, lat] = Geom.unproj(x, y), w = locateXY(x, y), d = state.draft;
    state.placing = false; stage.classList.remove('placing');
    if (!d) { state.draft = { id: null, name: '', kind: ADD_NEW ? 'other' : 'food', status: 'been', rating: 0, note: '', at: today(), lon, lat, x, y, hood: w.hood, sub: w.sub, src: 'pin', where: '' }; }
    else Object.assign(d, { lon, lat, x, y, hood: w.hood || d.hood, sub: w.sub, src: 'pin', where: '' });
    state.pending = { x, y };
    go(state.loc, { view: 'log', fly: false, replace: true, sheet: isPhone() ? 'half' : undefined }); // phone: half, so the pin stays in view above the form
    if (isPhone()) map.flyTo([x - .01, y - .01, x + .01, y + .01], 1, U * 0.028);
  }
  function stopPlacing() { state.placing = false; state.pending = null; stage.classList.remove('placing'); map.redraw(); }
  function cancelLog() { const d = state.draft; state.draft = null; dropLogNear(); stopPlacing(); if (d && d.id) go({ spot: d.id }, { replace: true, fly: false }); else go(state.loc, { replace: true, fly: false, sheet: smallAdd() ? (level(state.loc) >= 2 ? 'half' : 'peek') : undefined }); } // (from the small add sheet: back to the map it left in view)
  // no visit is saved without stars: not a new one, not a bookmark turned into one, and the long form takes none off. One that was in the
  // log without stars before stays as it is, whatever else of it is edited
  const unstarred = d => { const sp = d.id && state.spots[d.id]; return !sp || sp.status === 'want' || myStars(sp) > 0; };
  async function saveDraft() {
    const d = state.draft; if (!d) return; if (roadMode(d)) return saveRoadDraft(d); const name = (d.name || '').trim(); if (!name) { panel.querySelector('#lf-q').focus(); return; }
    const di = panel.querySelector('#lf-date'); if (di) d.at = di.value || today(); // the field as it is now: iOS may not have fired change before the tap
    if (!d.id && d.lon == null && !d.hood) { toast('Where is it? Pick a result, drop a pin or use your location', 4200); const b = panel.querySelector('#lf-pin'); if (b) b.focus(); return; } // no place at all (from the first screen, a region): asked for, never guessed into the middle of the map
    if (ADD_NEW && d.status !== 'want' && !(d.rating | 0) && unstarred(d)) { toast('How was it? Tap a star', 3200); const b = panel.querySelector('#lf-rate button, #lf-actions [data-as]'); if (b) b.focus(); return; }
    if (needsName()) { const sp = d.id && state.spots[d.id]; await beforeWrite(); if (state.draft !== d) return; if (sp && otherWho(sp) && (d.rating | 0) === (sp.rating | 0)) { const e = okToo(sp.too, sp.by).find(e => sameWho(e.by, who())); d.rating = e && e.r || 0; } } // named only now, on a spot another name logged: the stars the form showed were the logger's, so untouched they are not this person's rating
    if (d.lon == null) { // no pin: the centre of the section, or the neighborhood
      let x, y; if (d.hood && d.sub && subByName(d.hood, d.sub)) [x, y] = subByName(d.hood, d.sub).c; else if (d.hood) { const h = HOODS[IDX[d.hood]]; x = h.cx; y = h.cy; } else { const c = map.cam; x = c.x + c.w / 2; y = c.y + c.w * map.H / map.W / 2; }
      x += (Math.random() - .5) * 0.6; y += (Math.random() - .5) * 0.6; const [lon, lat] = Geom.unproj(x, y); const w = locateXY(x, y); Object.assign(d, { lon, lat, x, y, hood: w.hood || d.hood, sub: w.sub || d.sub, src: 'approx' });
    }
    state.draft = null; state.pending = null; state.placing = false; stage.classList.remove('placing');
    if (ADD_NEW && !d.id) { await commitSpot(d, name, { say: r => { if (r.line !== `${name} logged`) toast(r.line, 3200); }, open: (sid, into) => { if (into) return false; addedSpot(sid, '', { replace: true }); return true; } }); return; } // the banner says it was added; one that was in the log already opens as it always did
    await commitSpot(d, name);
  }
  // the save itself, from the log form and from a place's guide (d: a draft with its place and position, name: its name, trimmed).
  // o.stay: the panel stays where it is, redrawn at once rather than after the save, and o.say(r) says what happened in place of the
  // usual toast (r: { sid, into, line }; not for a save that flags a place). Returns the id that stays (sid). o.draw(sid) redraws in place
  // of render() (with o.stay), o.open(sid, into) opens the saved spot itself and returns true, o.rk: { id: place } (the viewer's own places in its list, below), o.own: the
  // spot's own stars are this viewer's, whoever logged it
  async function commitSpot(d, name, o = {}) {
    const id = d.id || ('s' + Date.now().toString(36)), prev = d.id ? state.spots[d.id] : null;
    const by = prev ? cleanName(prev.by) : who(), was = prev ? prev.status : null; // by: who first logged it, kept through every edit
    const before = window.Stamps ? Stamps.snap() : null;
    const bm = prev && typeof prev.bm === 'boolean' && was === (d.status === 'want' ? 'want' : 'been') ? { bm: prev.bm } : {}; // a bookmark set by hand survives an edit, not a change of status
    const me = prev && !(ADD_NEW && (was === 'want' || o.own)) ? otherWho(prev) : '', too = prev ? okToo(prev.too, by) : []; // me: a named viewer who did not log it edits their own rating (spot.too), never the logger's. A bookmark has no visit yet: whoever's star makes it one gives the spot its own rating
    if (me && prev.status !== 'want') d.status = 'been'; // a visit someone else logged is theirs: another name adds a rating of their own, and cannot turn it back into a bookmark (which would drop the logger's stars)
    if (me && d.status === 'been') { const r = d.rating | 0, i = too.findIndex(e => sameWho(e.by, me)); if (i >= 0 || r) too.splice(i >= 0 ? i : too.length, i >= 0 ? 1 : 0, r ? { by: me, r } : { by: me }); }
    state.spots[id] = { ...(by ? { by } : {}), ...bm, ...(prev && Array.isArray(prev.also) ? { also: prev.also } : {}), ...(too.length ? { too } : {}), name: name.slice(0, 80), kind: kindOf(d), ...(typeOf(d) ? { type: d.type } : {}), status: d.status === 'want' ? 'want' : 'been', rating: d.status === 'been' ? (me ? prev.rating | 0 : d.rating | 0) : 0, note: (d.note || '').trim().slice(0, NOTE_MAX), lon: Number.isFinite(d.lon) ? +d.lon.toFixed(5) : prev ? prev.lon : null, lat: Number.isFinite(d.lat) ? +d.lat.toFixed(5) : prev ? prev.lat : null, hood: d.hood, sub: d.sub || null, at: d.at || (prev ? prev.at || '' : today()), where: (d.where || '').slice(0, 120), src: d.src || null };
    { const s = state.spots[id]; if (prev && canRank(prev) && canRank(s) && listOf(prev) === listOf(s)) { const r = okRks(prev.rks, by); if (rkNum(prev.rk) != null) s.rk = prev.rk; if (r.length) s.rks = r; } for (const k in o.rk || {}) if (Object.hasOwn(state.spots, k)) setRk(state.spots[k], o.rk[k]); } // its places in its list (rank), everyone's, kept through any edit that leaves it in that list, its stars too (with ?add=old too)
    const said = window.Lookback ? Lookback.carry(prev, state.spots[id]) : ''; // the date edits the latest visit (js/lookback.js keeps spot.visits)
    // the same spot logged already (or an edit that made it the same as another): one entry, the first logged; sid is the one that stays
    const folded = mergeSpots(), fd = folded.find(f => f.gone.includes(id)), sid = fd ? fd.keep : id, s0 = state.spots[sid], into = sid !== id;
    if (ADD_NEW && !into) rankAfter(id, prev);
    if (!prev && !into && map.popSpot) map.popSpot(sid); // a new dot on the map pops in (the flat map; spots from storage or a sync do not)
    const hood = s0.hood, hi = IDX[hood], fresh = hi != null && !isDone(hi); // fresh: this spot may be the one that flags its place (the flags are still those from before the save)
    reflag(); const flagged = fresh && isDone(hi), stamp = window.Stamps ? Stamps.toastLine(before) : ''; // a save can earn a stamp without flagging a place (Top shelf, Regular)
    if (flagged) { map.pop(hi); if (state.lens === 'done') recolor(true); }
    const line = into ? (s0.status === 'been' && d.status !== 'want' ? `${s0.name} was already in the log: your visit was added` : `${s0.name} is already in the log`) : folded.length ? foldLine(folded) : said || (d.id ? 'Saved' : `${name} logged`);
    if (o.say && !stamp && !flagged) o.say({ sid, into, line }); else toast(stamp ? (flagged ? `${hood} explored. ` : '') + stamp : flagged ? `${hood} explored. +${ft(HOODS[hi].max).toLocaleString()} ft` : line, folded.length ? 3200 : undefined);
    if (o.stay) { map.redraw(); if (o.draw) o.draw(sid); else render(); if (state.bmOnly) map.invalidate(); } // no 'Saving…' line here: it would push the panel down under the finger
    else setSaveState('Saving…');
    const ok = await persist(); if (!o.stay) { if (!(o.open && o.open(sid, into))) go({ spot: sid }, { replace: true }); if (ok !== false) setSaveState('Saved'); }
    if (ok !== false && state.spots[sid]) { const s = state.spots[sid], k = !prev ? 'spot' : was === 'want' && s.status === 'been' ? 'been' : null; if (k) logEvent(k, { id: sid, name: s.name, hood: s.hood }); }
    return sid;
  }
  async function toggleBm(id) {
    if (!state.canWrite || !state.spots[id]) return; if (needsName()) { await beforeWrite(); if (!state.spots[id]) return; }
    const s = state.spots[id], on = !isBm(s); s.bm = on; map.redraw(); render(); if (state.bmOnly) map.invalidate();
    toast(on ? `${s.name} bookmarked` : 'Bookmark removed'); await persist();
  }
  // o.stay: the panel stays where it is (the guide's Undo), redrawn
  async function removeSpot(id, o = {}) { const sp = state.spots[id]; if (!sp) return; const olds = [id].concat(alsoOf(id)); delete state.spots[id]; reflag(); if (o.stay) { render(); if (state.bmOnly) map.invalidate(); } else go(o.to || { hood: sp.hood, sub: sp.sub }, { replace: true, fly: false }); map.redraw(); const ok = await persist(), jobs = []; if (ok !== false && state.store === 'sync' && window.Photos) { for (const o of olds) if (!Object.hasOwn(state.spots, o) && !keptIn(o)) { try { jobs.push(Photos.removeAll(ownerKey.spot(o))); } catch (e) {} } } if (o.wait) await Promise.all(jobs).catch(() => {}); if (!o.quiet) toast(`${sp.name} removed`); return ok !== false; } // its photos go too (and those of the entries folded into it, unless one is a live entry again), best effort, once the delete is saved

  // ---------- where am I ----------
  // o.quiet: no message on failure, o.fail() instead (the log form's own lookup)
  function locate(onPos, o = {}) {
    const btn = $('locate');
    if (!navigator.geolocation) { if (o.quiet) { if (o.fail) o.fail(); } else toast('Location is not available here', 3000); return; }
    btn.classList.add('busy');
    navigator.geolocation.getCurrentPosition(pos => {
      btn.classList.remove('busy'); const lon = pos.coords.longitude, lat = pos.coords.latitude;
      if (!boxAt(lon, lat)) { if (o.quiet) { if (o.fail) o.fail(); } else toast('You are outside the map', 3000); return; }
      const [x, y] = Geom.proj([lon, lat]); map.setMe([x, y]); state.here = [lon, lat]; // the last position found, this session (js/pick.js measures from it)
      if (onPos) { onPos([lon, lat]); return; }
      const w = locateXY(x, y);
      if (w.hood) { toast('You are in ' + (w.sub ? w.sub + ', ' + w.hood : w.hood), 3000); go(w.sub ? { hood: w.hood, sub: w.sub } : { hood: w.hood }, { fromMap: true }); }
      else { toast('You are here', 3000); map.flyTo([x - .01, y - .01, x + .01, y + .01], 1, U * 0.08); }
    }, err => {
      btn.classList.remove('busy'); if (o.quiet) { if (o.fail) o.fail(); return; } const framed = window.top !== window.self;
      if (err.code === 1 && framed) toast('Location is blocked inside this frame. Open the app on its own.', 3600); else toast(err.code === 1 ? 'Location permission was refused' : 'Could not get a location', 3000);
    }, { enableHighAccuracy: true, timeout: o.quiet ? 10000 : 12000, maximumAge: 60000 });
  }
  $('locate').addEventListener('click', () => locate());

  // ---------- suggest & quiz ----------
  // from the first screen both stay in the Bay Area: an away region's places are suggested, and asked, from that region's own screen
  const inPlay = i => inRegion(i) && (state.loc.region !== 'all' || !AWAY.includes(HOODS[i].region));
  function surprise() {
    if (window.Pick) { Pick.open(); return; } // the pick card (js/pick.js); without it, a random place to explore
    let pool = HOODS.map((h, i) => i).filter(i => inPlay(i) && (state.filters.size ? matches(i) : true));
    const fresh = pool.filter(i => !isDone(i)); if (fresh.length) pool = fresh;
    pool = pool.filter(i => HOODS[i].name !== state.loc.hood); if (!pool.length) return;
    go({ hood: HOODS[pool[Math.floor(Math.random() * pool.length)]].name });
  }
  // The quiz: ten places of the region in play, one at a time. The question is pinned on the map (#qz: under the map chip, beside
  // the controls); on the phone the sheet drops to its peek and carries only the hint and Quit. The place about to be picked is
  // tinted (map.js: under the pointer, or under a finger held down; the answer is taken on release). An answer shows at once on the
  // map: the right place green with its name and a check, and after a miss the tapped place red with its own name and a cross, with
  // both brought into view. A right answer moves on by itself; a miss waits for Next (Enter or Space, or a tap on the green place)
  const QZ_NEXT_MS = 1200, QZ_OK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>', QZ_NO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  let qzEl = null;
  const quizMap = { // what map.js asks while state.quiz is set
    pick(i) { const q = state.quiz; return !!q && q.round < q.rounds && (!q.locked || (q.miss && HOODS[i].name === q.order[q.round])); },
    marks() { return state.quiz ? state.quiz.marks : []; },
    top() { return qzEl && !qzEl.hidden ? qzEl.getBoundingClientRect().bottom : 0; },
  };
  function quizFill(name) {
    const q = state.quiz;
    if (q.round >= q.rounds) { const r = q.order.indexOf(name); return r < 0 ? 'var(--grey-fill)' : q.results[r] ? 'var(--qz-ok)' : 'var(--qz-no)'; } // the end: the round, found and missed
    return !q.locked ? 'var(--grey-fill)' : name === q.order[q.round] ? 'var(--qz-ok)' : name === q.picked ? 'var(--qz-no)' : 'var(--grey-fill)';
  }
  // fly to bb with its top clear of the prompt (fit, then fit again with the shortfall added above, in map units)
  function quizFit(bb, pad = 1.08, minW = 0, dur) {
    const b = bb.slice(), need = quizMap.top() + 10; let v;
    for (let n = 0; n < 3; n++) { v = map.fitView(b[0], b[1], b[2], b[3], pad, minW); const k = map.W / v.w, sy = map.is3d ? Math.min(map.toScreen(bb[0], bb[1], v, bb)[1], map.toScreen(bb[2], bb[1], v, bb)[1]) : (bb[1] - v.y) * k; if (sy >= need - 1) break; b[1] -= (need - sy) / k; } // the 3D map: the top corners as it would draw them, at the top of the blocks there
    map.flyToView(v, dur);
  }
  // after a miss: both places on screen, clear of the prompt, the sheet and the edges, and the right one big enough to see; else fly to them
  function quizShow(names) {
    const k = map.k, c = map.cam, top = quizMap.top() + 6, bottom = map.H - (isPhone() ? sheet.visible : 0) - 8, right = isPhone() ? map.W - 4 : sheetEl.getBoundingClientRect().left - 8;
    const bbs = names.map(n => map.hoodBBox(IDX[n])), u = [Math.min(...bbs.map(b => b[0])), Math.min(...bbs.map(b => b[1])), Math.max(...bbs.map(b => b[2])), Math.max(...bbs.map(b => b[3]))];
    const on = b => { if (!map.is3d) return [(b[0] - c.x) * k, (b[1] - c.y) * k, (b[2] - c.x) * k, (b[3] - c.y) * k]; const q = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].flatMap(([x, y]) => [map.toScreen(x, y), map.toScreen(x, y, undefined, b)]); return [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; }; // the 3D map: the box's corners as drawn, on the ground and at the top of the blocks there
    const seen = bbs.every((b, j) => { const [x0, y0, x1, y1] = on(b); return x0 >= 4 && x1 <= right && y0 >= top && y1 <= bottom && (j === 0 || Math.max(x1 - x0, y1 - y0) >= 24); });
    if (!seen) { quizFit(u, 1.3, U * 0.05); state.quiz.moved = true; }
  }
  // the prompt on the map: the question, then the answer; a row of ten dots (green, red, empty) and "3 of 10 · 2 right"
  // answered: right after an answer (the Next button takes the focus, and a miss shakes the card: its class changes only then).
  // The status line is made once and only its content changes, so a screen reader announces each answer
  function quizPrompt(answered) {
    const qz = state.quiz;
    if (!qz || qz.round >= qz.rounds) { if (qzEl) qzEl.hidden = true; return; }
    if (!qzEl) { qzEl = document.createElement('div'); qzEl.className = 'qz'; qzEl.id = 'qz'; qzEl.innerHTML = '<div class="qz-card"><p class="qz-q" role="status" aria-live="polite"></p></div>'; $('app').appendChild(qzEl); }
    const t = qz.order[qz.round], done = qz.round + (qz.locked ? 1 : 0);
    const q = !qz.locked ? `<span class="qz-find">Find</span> <b>${esc(t)}</b>` : !qz.miss ? `<span class="qz-ico ok">${QZ_OK}</span>Yes, <b>${esc(t)}</b>` : `<span class="qz-ico no">${QZ_NO}</span><span class="qz-miss">That was <b class="no">${esc(qz.picked)}</b>. <b class="ok">${esc(t)}</b> is in green.</span>`;
    const dots = qz.order.map((n, r) => `<i class="${r < done ? (qz.results[r] ? 'ok' : 'no') : r === qz.round ? 'now' : ''}"></i>`).join('');
    const shown = !qzEl.hidden; qzEl.hidden = false; // shown: the card was up already (a new question), not entering
    const card = qzEl.firstChild, st = card.firstChild, rest = `<div class="qz-sub"><span class="qz-dots" aria-hidden="true">${dots}</span><span>${qz.round + 1} of ${qz.rounds} · ${qz.score} right</span></div>${qz.miss ? '<button type="button" class="btn primary qz-next" id="next">Next</button>' : ''}`;
    card.className = `qz-card ${!qz.locked ? '' : qz.miss ? 'is-no' : 'is-ok'}`;
    if (st._q !== q) { const was = st._q; st._q = q; st.innerHTML = q; if (shown && was && window.Motion) Motion.swap(st); } // (a card just made, or coming back, enters as a whole)
    if (card._rest !== rest) { card._rest = rest; while (st.nextSibling) st.nextSibling.remove(); st.insertAdjacentHTML('afterend', rest); const nx = qzEl.querySelector('#next'); if (nx) nx.addEventListener('click', nextClick); } // unchanged (a sync's re-render): left alone, focus and all
    const nx = qzEl.querySelector('#next'); if (nx && answered && !isPhone()) nx.focus({ preventScroll: true });
  }
  // Next as a button: not in the first 450 ms after a miss, when the click a phone sends after a tap can land on the Next that just
  // appeared under the finger (a tap near the prompt) and skip the answer before it is seen
  const nextClick = () => { const q = state.quiz; if (q && q.missAt && performance.now() - q.missAt < 450) return; nextRound(); };
  function startQuiz() {
    const pool = NAMES.filter(n => inPlay(IDX[n])), rounds = Math.min(10, pool.length);
    const order = pool.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (state.quiz) clearTimeout(state.quiz.timer);
    state.quiz = { order: order.slice(0, rounds), rounds, round: 0, score: 0, locked: false, miss: false, picked: null, results: [], marks: [], timer: 0, moved: false, region: state.loc.region, askedAt: performance.now() };
    map.setState({ quiz: quizMap, sel: -1, selSub: -1 }); recolor(true); go({ region: state.loc.region }, { keepQuiz: true, replace: true, sheet: isPhone() ? 'peek' : undefined });
    quizFit(map.regionBBox(state.quiz.region));
  }
  function endQuiz(silent) { if (state.quiz) clearTimeout(state.quiz.timer); if (window.Confetti) Confetti.stop(); state.quiz = null; quizPrompt(); map.setState({ quiz: false }); map.setHover(-1, -1, null); recolor(true); if (!silent) { if (window.Motion) Motion.arm('up'); go({ region: state.loc.region }, { replace: true }); } } // (the quiz is over by the time go() looks: its screen comes down as any step back does)
  function renderQuiz(answered) {
    const qz = state.quiz; if (!qz) return; if (streetW) streetW.stop(); // (nor in the quiz)
    quizPrompt(answered); if (state.query) return; // search open: the card keeps up, the panel and header stay the search's (render() rebuilds them when it closes)
    if (qz.round >= qz.rounds) {
      const s = qz.score, away = AWAY.includes(qz.region), rank = s >= 10 ? (away ? 'Pit boss' : 'Muni operator') : s >= 8 ? 'Certified local' : s >= 5 ? 'Transplant, two years in' : s >= 2 ? 'Tourist with a good map' : away ? 'Just landed at Harry Reid' : 'Just landed at SFO';
      const missed = qz.order.filter((n, r) => !qz.results[r]);
      setHead({ eyebrow: 'Where is it?', title: `${s} out of ${qz.rounds}`, onBack: () => endQuiz(), tools: [] });
      panel.innerHTML = `<div class="quiz"><p class="verdict good">${rank}</p><p class="lead">${s === qz.rounds ? (away ? 'Perfect. You could find the exit from any casino floor.' : 'Perfect. You could give the fog directions.') : 'Play again to meet the ones you missed.'}</p>${missed.length ? `<p class="qz-mh">Missed (red on the map)</p><ul class="qz-missed">${missed.map(n => `<li><button type="button" data-qz-miss="${esc(n)}"><span class="qz-ico no">${QZ_NO}</span><b>${esc(n)}</b><small>Show it</small></button></li>`).join('')}</ul>` : ''}<div class="actions"><button type="button" class="btn primary" id="again">Play again</button><button type="button" class="btn" id="done">Back to the map</button></div></div>`;
      panel.querySelector('#again').addEventListener('click', startQuiz); panel.querySelector('#done').addEventListener('click', () => endQuiz());
      panel.querySelectorAll('[data-qz-miss]').forEach(b => b.addEventListener('click', () => { // its name on the map, and the map on it
        const i = IDX[b.dataset.qzMiss]; qz.marks = qz.order.map((n, r) => IDX[n] === i ? { i, ok: false, name: true, t0: performance.now() } : { i: IDX[n], ok: !!qz.results[r], dot: true }); map.redraw(); // the whole round again: only the place shown carries its name
        panel.querySelectorAll('[data-qz-miss]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        const bb = map.hoodBBox(i); quizFit(bb, isPhone() ? 2.2 : 2.6, U * 0.06);
      }));
      return;
    }
    const target = qz.order[qz.round], hint = esc(INFO[target].line), verdict = !qz.locked ? 'Tap it on the map.' : qz.miss ? `No, that was ${esc(qz.picked)}. ${esc(target)} is in green.` : `Yes, that is ${esc(target)}.`;
    if (isPhone()) setHead({ eyebrow: 'Hint', title: `<span class="qz-hint">${hint}</span>`, x: false, tools: [{ id: 'qz-quit', label: 'Quit the quiz', icon: 'Quit', run: () => endQuiz() }] });
    else setHead({ eyebrow: `Where is it? · ${qz.round + 1} of ${qz.rounds}`, title: esc(target), onBack: () => endQuiz(), tools: [] });
    panel.innerHTML = `<div class="quiz"><div class="score">Score ${qz.score}</div><div class="bar"><i style="width:${((qz.round + (qz.locked ? 1 : 0)) / qz.rounds) * 100}%"></i></div><p class="verdict ${!qz.locked ? '' : qz.miss ? 'bad' : 'good'}">${verdict}</p><p style="color:var(--muted);margin:0">Hint: ${hint}</p><div class="actions" style="margin-top:14px">${qz.miss ? '<button type="button" class="btn primary" id="qz-next2">Next</button>' : ''}<button type="button" class="btn quiet" id="quit">Quit</button></div></div>`;
    const nx = panel.querySelector('#qz-next2'); if (nx) nx.addEventListener('click', nextClick); panel.querySelector('#quit').addEventListener('click', () => endQuiz());
    if (isPhone() && sheet.detent === 'peek') sheet.set('peek', { quiet: true }); // the peek is the header's height, and the hint changes it
  }
  function answer(name) {
    const qz = state.quiz; if (!qz || qz.round >= qz.rounds) return; const target = qz.order[qz.round];
    if (qz.locked) { if (qz.miss && name === target) nextRound(); return; } // after a miss the green place is Next too; any other tap waits
    const ok = name === target, t0 = performance.now();
    qz.locked = true; qz.miss = !ok; qz.missAt = ok ? 0 : t0; qz.picked = name; qz.results[qz.round] = ok; if (ok) qz.score++;
    qz.marks = ok ? [{ i: IDX[target], ok: true, name: true, t0 }] : [{ i: IDX[name], ok: false, name: true, t0 }, { i: IDX[target], ok: true, name: true, t0 }];
    recolor(false); map.setHover(-1, -1, null); stage.classList.remove('pointing');
    renderQuiz(true);
    if (ok) { if (window.Confetti) Confetti.burst({ count: 60, duration: 1.4 }); const r = qz.round; qz.timer = setTimeout(() => { if (state.quiz === qz && qz.round === r) nextRound(); }, QZ_NEXT_MS); }
    else quizShow([name, target]);
  }
  function nextRound() {
    const qz = state.quiz; if (!qz || !qz.locked) return; clearTimeout(qz.timer);
    qz.round++; qz.locked = false; qz.miss = false; qz.picked = null; qz.askedAt = performance.now();
    const end = qz.round >= qz.rounds;
    qz.marks = end ? qz.order.map((n, r) => ({ i: IDX[n], ok: !!qz.results[r], dot: true })) : [];
    recolor(false); map.setHover(-1, -1, null); renderQuiz();
    if (end) { if (isPhone()) sheet.set('half', { quiet: true }); quizFit(map.regionBBox(qz.region)); }
    else if (qz.moved) { qz.moved = false; quizFit(map.regionBBox(qz.region)); } // a miss flew to show both places: back to the whole region for the next one
  }
  // keys while the quiz is on: Escape quits (before the global handler, which would also step up a level), or first closes the map
  // chip's menu (the focus back on the chip); Enter or Space is Next after a miss
  window.addEventListener('keydown', e => {
    const el = e.target instanceof Element ? e.target : document.body; if (!state.quiz || dialogOpen() || el.matches('input, textarea, select')) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); if (areasOpen()) openAreas(false, true); else endQuiz(); }
    else if ((e.key === 'Enter' || e.key === ' ') && state.quiz.miss && !el.closest('button, a')) { e.preventDefault(); nextRound(); }
  }, true);

  // ---------- boot ----------
  window.HPP = []; window.HP.forEach(h => { window.HPP[IDX[h.name]] = h.polys.map(poly => poly.map(ring => ring.map(Geom.proj))); });
  function start(saved) {
    renderLenses(); recolor(false);
    const fromHash = (saved && saved.loc) || (!location.hash && state.lastArea ? { region: state.lastArea } : parseHash(location.hash)); // no link to follow: the area the app was left in
    loadLocal(); // spots must be known before a #spot-- link can resolve
    state.loc = normalize(fromHash); state.bootLoc = fromHash.spot && !state.loc.spot ? fromHash : null; booted = true; skyCheck(); // (Sky: the area is known now)
    roadBoot = typeof fromHash.road === 'string' && !state.loc.road ? fromHash.road : null; // a #road-- link: opened once the roads are in (connectSync)
    sheet.set(isPhone() ? (level(state.loc) >= 2 ? 'half' : 'peek') : 'full', { instant: true, quiet: true });
    map.setState({ region: state.loc.region, sel: state.loc.hood && !state.loc.road ? IDX[state.loc.hood] : -1, selSub: state.loc.sub ? subIndex(state.loc.hood, state.loc.sub) : -1 });
    try { if (!state.bootLoc && !roadBoot) history.replaceState({ loc: state.loc, s: SESSION, n: 0 }, '', location.pathname + location.search + hashOf(state.loc)); } catch (e) {}
    goFly = level(state.loc) >= 2; render(); goFly = false; // a deep link flies in below: its street map waits for that
    if (isPhone()) sheet.set(sheet.detent, { instant: true, quiet: true }); // the peek is the header's height, known only now
    { // synchronously, so the very first frame is already the fitted view (or, with motion, 6% wider round the same centre, easing in)
      const l = state.loc; const v = l.hood ? null : fitClear(map.regionBBox(l.region), 1.06, 0, regionPolys(l.region)); const ease = !!v && !l.spot && !map.is3d && !!window.Motion && !Motion.reduced();
      if (v && ease) { const f = 1.06, ar = map.H / map.W; map.jumpTo({ x: v.x - v.w * (f - 1) / 2, y: v.y - v.w * ar * (f - 1) / 2, w: v.w * f }); map.flyToView(v, 700); } // flyToView: not a move by hand (userMoved stays false), and no arc (same centre)
      else if (v) { map.jumpTo(v); } else { const bb = map.regionBBox(l.region); map.jumpTo(map.fitView(bb[0], bb[1], bb[2], bb[3], 1.06, 0)); flyToLoc(900); }
      if (window.Motion) Motion.boot({ map: ease }); else $('app').classList.remove('m-boot'); // the first paint's entrance (css/app.css, Motion M9)
    }
    connectStore(); if (window.Trash && state.store === 'local') Trash.logIn(); // the local log is in: Recently deleted's 30-day clean-up
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { map.redraw(); fitHead(); }); // the path folds by measured width: measure again in the real font
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { syncThemeColor(); map.refreshPalette(); recolor(false); if (window.StreetMap) StreetMap.restyle(); });
  let wasPhone = isPhone();
  if (navigator.serviceWorker) { try { navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'sbs-open') openTapped(e.data.hash); }); navigator.serviceWorker.startMessages?.(); } catch (e) {} } // a tap on a notification (sw.js)
  window.addEventListener('resize', () => { map.resize(); map.redraw(); if (isPhone() !== wasPhone) { wasPhone = isPhone(); if (state.quiz) renderQuiz(); else if (state.placing) fitHead(); else render(); } else fitHead(); }); // across the breakpoint the first screen reorders its panel, and the quiz's header and card change layout (not mid pin-drop, whose header a render replaces) // resize() also catches a devicePixelRatio change (browser zoom)
  if (window.Stamps) Stamps.init({ state, panel, map, sheet, go, render, setHead, toast, esc, attr, niceDate, isPhone, nameKey, metres, cleanName, BY_SLUG, KINDS, IDX, REGIONS, U, owners: id => spotSrcs(id).map(s => s.owner) });
  if (window.Trash) Trash.init({ state, panel, go, render, persist, setHead, toast, esc, who, ownerKey, KINDS, removeSpot, storage: photoLine, photoApi: () => photoOpts && photoOpts.api, refresh: () => { if (state.lens === 'done') recolor(false); map.redraw(); render(); } }); // Recently deleted (js/trash.js)
  if (window.Lookback) Lookback.init({ mapHold: on => { if (map && map.hold) map.hold(on); }, mapIs3d: () => !!(map && map.is3d), state, panel, go, render, persist, beforeWrite, toast, setHead, esc, attr, KINDS, IDX, BY_SLUG, ownerKey, cleanName, niceDate, isPhone, look: vibeLook, VERDICT, REGION_N, regionOf: hood => IDX[hood] != null ? HOODS[IDX[hood]].region : null, explored: hood => IDX[hood] != null && isDone(IDX[hood]) }); // regionOf, REGION_N, explored: the recap's "25 of 38 in the City explored"
  if (window.Pick) Pick.init({ state, panel, go, render, setHead, toast, esc, KINDS, GUIDE_K, IDX, HOODS, INFO, GUIDE, AWAY, Geom, map, sheet, isPhone, inPlay, isDone, isBm, guideMatch, nameKey, okLL, metres, niceDate, flagOf, commitSpot, toggleBm, removeSpot, spotSnap, needsName, beforeWrite, locateXY, locate, spotPhoto, spotQuery, spotApple, mapsLink, APPLE, today, ICON, who, cleanName,
    nextStamp: hood => window.Stamps ? Stamps.nextFor(hood) : null }); // the stamp a first visit to this place brings closest, and how many more it takes (js/stamps.js); null when it moves none
  if (window.FromPhotos) FromPhotos.init({ ...(ADD_NEW ? { addedSpot, addedPhotos, askStars, unrated, starIt, addDetent } : {}), state, panel, stage, map, sheet, go, render, persist, beforeWrite, needsName, toast, setHead, esc, niceDate, today, isPhone, commitSpot, removeSpot, stopPlacing, locate: (lon, lat) => { const [x, y] = Geom.proj([lon, lat]); return locateXY(x, y); }, onMap: (lon, lat) => !!boxAt(lon, lat), ownerKey, KINDS, GUIDE, VERDICT, nameKey, metres, okLL, SAME_M, photosOn: () => state.store === 'sync' && !!photoOpts, photoOpts: () => photoOpts, roadsOn, roads: () => state.roads, addRoad, savedRoad, areaOf: (lon, lat) => (boxAt(lon, lat) || {}).area || areaKey(state.loc.region), boxOf: (lon, lat) => (boxAt(lon, lat) || {}).b || null, roadNameKey, ROAD_NEAR: NEAR_M, roadIcon: x => roadIc(x.id ? roadMark(x.id) : x.r ? rowMark(x.r) : null) }); // roads: the outings' cards offer the roads they were taken on
  if (window.WhereTo) WhereTo.init({ state, panel, map, sheet, toast, Geom, U, KINDS, REGIONS, HOODS, IDX, AWAY, ICON, esc, setHead, render, go, locate, surprise, okLL, metres, isBm, isPhone, spotQuery, extBtn, areaKey, areaAt: (lon, lat) => (boxAt(lon, lat) || {}).area || null });
  window.__sbs = { map, state, go, sheet, maps: { spotQuery, areaQuery, mapsLink, appleLink, spotApple, areaApple }, photos: window.Photos ? Object.assign(Object.create(window.Photos), { ownerKey, srcPage }) : null, get photoOpts() { return photoOpts; }, visitsFromPhotos, roads: { get all() { return state.roads; }, add: r => addRoad(r, (r && okLL(r.lat, r.lon) && boxAt(r.lon, r.lat) || { area: 'bay' }).area), remove: id => removeRoad(id), pinsOf, setPin }, feed: { read: readFeed, get news() { return state.news; }, get hist() { return state.hist; } } }; // for tests and the console
  window.claude?.hot?.snapshot?.(() => ({ loc: state.loc }));
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
})();
