// Looking back: repeat visits on a spot, the timeline (everything with a date, newest first, month by month), "on this day" on the
// first screen, and the recap of a month or a year: a page, the year also as a story of cards, and a picture to share.
// Dates are local calendar dates kept as 'YYYY-MM-DD' strings and compared as strings. A Date is only ever built from numbers
// (new Date(y, m - 1, d)), never parsed from one of those strings, so no time zone moves a day.
// The log: spot.visits = ['YYYY-MM-DD', ...] (sorted, unique, at most 60) beside spot.at. While the spot's status is been, `at` equals
// the latest visit; while it is want to go the list stays stored as it was (not shown, not counted in the timeline or the recap), and
// going back to been shows it again with `at` set to the latest. A spot with `at` and no `visits` is one visit and is left as it is
// until a visit is added or changed. Another device on older code that saves a spot through its log form rebuilds the spot and drops
// `visits`; `at` survives, so the spot then reads as one visit on its latest date. Older code that moves `at` in place (a photo's
// capture date) moves the latest visit.
// Future dates: a date entered on this device (the add input, the date editor, the log form's date) must be today or earlier. A date
// read from the log is shown up to tomorrow (another time zone's today, or older code's UTC date in the evening), and a stored date
// later than that is not shown but is carried through every save untouched: this device never deletes it for being in the future.
// Everything read from the log is untrusted: dates are checked one by one, lookups use own keys, strings are escaped.
// init({ state, panel, go, render, persist, beforeWrite, toast, setHead, esc, attr, KINDS, IDX, BY_SLUG, ownerKey, cleanName, niceDate,
// isPhone, look, VERDICT, REGION_N, regionOf, explored }) from app.js.
window.Lookback = (() => {
  const VMAX = 60, SCAN = 2000; // VMAX: visits kept on a spot (the latest); SCAN: entries of a visits list looked at, at most
  const LIM = 4, IMGN = 24; // LIM: photo lists loading at once; IMGN: places and spots whose photos the image may use
  const CAP = 'Only the latest 60 visits are kept';
  const DISMISS = 'sbs-otd-off'; // this device: the day the on-this-day card was put away
  const YEAR_OFF = 'sbs-year-off'; // this device: the year whose year card was put away
  const W = 1080, H = 1350; // the shared image
  const LIGHT = { paper: '#fdfbf6', paper2: '#f4efe4', paper3: '#ebe4d6', ink: '#15202b', ink2: '#3c4a57', muted: '#6b6559', line: '#e8e1d2', line2: '#d2c9b6', accent: '#e85a1f', star: '#b07d0a' }; // css/app.css :root: the image is always drawn light
  let A = null;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  // the local calendar day. Dates written by older code may be the UTC date (a day ahead in the evening here), which is why dates
  // read from the log are accepted up to tomorrow
  const today = () => ymd(new Date());
  const tomorrow = () => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)); };
  const dim = (y, m) => new Date(y, m, 0).getDate(); // days in month m (1-12) of year y
  const ymdOf = s => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
  const real = s => { if (typeof s !== 'string' || s.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y, m, d] = ymdOf(s); return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m); }; // a well-formed real day, any day
  const okDay = (s, t) => real(s) && s <= (t || today()); // entered on this device: up to today
  const okRead = (s, t) => real(s) && s <= (t || tomorrow()); // read from the log: up to tomorrow
  const own = (o, k) => o && typeof o === 'object' && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined;
  const str = v => typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : '';
  const isBeen = sp => !!sp && typeof sp === 'object' && (sp.status == null || sp.status === 'been');
  const dayOf = (s, o) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1).toLocaleDateString(undefined, o);
  const short = s => dayOf(s, { month: 'short', day: 'numeric' }); // 'Nov 10'
  const shortY = s => s.slice(0, 4) === today().slice(0, 4) ? short(s) : dayOf(s, { month: 'short', day: 'numeric', year: 'numeric' }); // 'Nov 10', or 'Nov 18, 2025' in another year
  const monthName = k => dayOf(k + '-01', { month: 'long', year: 'numeric' }); // 'November 2026'
  const periodName = p => p.length === 4 ? p : monthName(p);
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  // ---------- visits ----------
  function clean(a, t1 = tomorrow()) { // a visits list from the log, as shown: the real dates up to tomorrow, sorted, unique, the latest 60
    if (!Array.isArray(a)) return [];
    const out = new Set(); for (let i = 0; i < a.length && i < SCAN; i++) if (okRead(a[i], t1)) out.add(a[i]);
    return [...out].sort().slice(-VMAX);
  }
  const kept = a => Array.isArray(a) ? [...new Set(a.slice(0, SCAN).filter(real))].sort().slice(-VMAX) : []; // a want-to-go spot's stored list
  function ahead(sp) { // stored dates that fail only the future check: carried through every save as they are
    const t1 = tomorrow(), out = [];
    if (Array.isArray(sp.visits)) for (let i = 0; i < sp.visits.length && i < SCAN; i++) if (real(sp.visits[i]) && sp.visits[i] > t1) out.push(sp.visits[i]);
    if (real(sp.at) && sp.at > t1) out.push(sp.at);
    return out;
  }
  // every visit of a been spot, as shown; `at` is the latest one (older code may have moved it: then it replaces the latest)
  function visitsOf(sp) {
    if (!isBeen(sp)) return [];
    const t1 = tomorrow(), v = clean(sp.visits, t1), at = okRead(sp.at, t1) ? sp.at : null;
    if (!v.length) return at ? [at] : [];
    if (at && at !== v[v.length - 1]) { v[v.length - 1] = at; return [...new Set(v)].sort(); }
    return v;
  }
  // the dates a list would keep: false when `d` itself would fall off the cap, else the number of dates the cap would drop
  function fits(from, list, d) { const all = [...new Set(list.concat(ahead(from)))].sort(), cut = all.length - VMAX; return cut > 0 && d && all.indexOf(d) < cut ? false : Math.max(0, cut); }
  // save a shown list (plus the stored future dates of `from`) on sp; `at` becomes the latest. Returns false for an empty list
  function write(sp, list, from = sp) {
    if (!list.length) return false;
    const v = [...new Set(list.concat(ahead(from)))].sort().slice(-VMAX);
    sp.visits = v; sp.at = v[v.length - 1]; return true;
  }
  // the stamp on a spot page: one visit reads as before ('Been · Nov 10'); more: 'Been 3 times · last Nov 10'
  function stamp(sp) {
    const v = visitsOf(sp);
    if (v.length < 2) { const d = A.niceDate(v.length ? v[0] : sp && sp.at ? str(sp.at) : ''); return 'Been' + (d ? ' · ' + d : ''); }
    return `Been ${v.length === 2 ? 'twice' : v.length + ' times'} · last ${shortY(v[v.length - 1])}`;
  }
  // the log form saved a spot (app.js rebuilt it from the form, without `visits`). Returns a line for the toast, or ''.
  // Been to been: the date edits the latest visit; a date that is already another visit leaves the list as it is. Want to go: the list
  // stays stored. Want to go back to been: the list comes back, and a new date is one more visit. A spot that had no list is left alone
  function carry(prev, next) {
    if (!prev || !next || !Array.isArray(prev.visits)) return '';
    if (!isBeen(next)) { const k = kept(prev.visits); if (k.length) next.visits = k; return ''; }
    const back = !isBeen(prev), v = back ? clean(prev.visits) : visitsOf(prev); if (!v.length) return '';
    const d = next.at; let said = '';
    if (d !== v[v.length - 1]) {
      if (v.includes(d)) said = 'That day is already a visit';
      else if (okDay(d)) { if (back) v.push(d); else v[v.length - 1] = d; }
    }
    write(next, v, prev); return said;
  }
  // app.js folded several entries of one spot into sp (now been): every been entry's visits, with their stored future dates, kept as
  // write() keeps them. One visit, on a spot that had no list, stays a plain `at`, as on a spot logged once
  function join(sp, all) {
    const been = all.filter(isBeen), v = [...new Set(been.flatMap(visitsOf))].sort(), fut = been.flatMap(ahead);
    if (!isBeen(sp)) delete sp.visits; // a want-to-go entry's own stored list is not a visit
    if (v.length < 2 && !fut.length && !Array.isArray(sp.visits)) { if (v.length) sp.at = v[0]; return; }
    write(sp, v.concat(fut), {});
  }
  // 'Mark as been' on a want-to-go spot (app.js has set the status): today is one more visit on a list kept through want to go
  function markBeen(sp, d) { if (!Array.isArray(sp.visits)) { sp.at = d; return; } const v = clean(sp.visits); if (!v.includes(d)) v.push(d); write(sp, v); }
  // older-code paths that set `at` in place: the latest visit moves with it
  function setLatest(sp, date) {
    if (!Array.isArray(sp.visits) || !okDay(date)) { sp.at = date; return; }
    const v = visitsOf(sp); v[v.length - 1] = date; if (!write(sp, v)) sp.at = date;
  }
  // a photo's capture date on a been spot (app.js photoTaken): null, no offer (already a visit); 'set' (the spot takes the photo's
  // day: it has no date yet, or its one visit is today and the photo is older, which is a spot logged today whose date was only the
  // form's default; the photo says when the visit was); 'add' (any other day, earlier or later, is one more visit: a visit's date
  // is not moved by a photo)
  function photoOffer(sp, d) { const v = visitsOf(sp); return v.includes(d) ? null : !v.length || (v.length === 1 && v[0] === today() && d < v[0]) ? 'set' : 'add'; }
  // the offer taken: null when the date was not kept (said here), else a toast line ('' for app.js's own)
  function photoDate(sp, d, how) {
    if (how !== 'add') { setLatest(sp, d); return ''; }
    const v = visitsOf(sp); if (v.includes(d)) return '';
    const f = fits(sp, v.concat(d), d); if (f === false) { A.toast(CAP, 3200); return null; }
    write(sp, v.concat(d)); return f ? `${str(sp.name) || 'Spot'}: visited ${shortY(d)}. ${CAP}` : '';
  }
  let datesOpen = null; // the spot whose list of visits is open: it stays open through the re-render after an edit
  function spotBlock(id) {
    const sp = own(A.state.spots, id); if (!isBeen(sp)) return '';
    const v = visitsOf(sp), t = today(), w = !!A.state.canWrite, open = datesOpen === id;
    const ctl = w ? `<span class="lk-ctl"><button type="button" class="lk-ag" data-lk="again">Been again</button><button type="button" class="lk-od" data-lk="other" aria-expanded="false" aria-controls="lk-add">another day</button></span>` : '';
    const sum = v.length > 1 ? `<button type="button" class="lk-dsum" data-lk="dates" aria-expanded="${open}" aria-controls="lk-dates">All ${v.length} visits</button>` : '';
    if (!ctl && !sum) return ''; // a read-only log, one visit: nothing
    const row = d => w ? `<li><span class="lk-dv"><label class="sr" for="lk-d-${d}">Visit on ${A.esc(shortY(d))}</label><input type="date" id="lk-d-${d}" value="${d}" max="${t}" data-lk-day="${d}" enterkeyhint="done"><button type="button" class="act" data-lk-rm="${d}">Remove</button></span><span class="lk-rmq" hidden><span>Remove the visit on ${A.esc(shortY(d))}?</span><button type="button" class="btn sm" data-lk-yes="${d}">Remove</button><button type="button" class="btn sm quiet" data-lk-no>Keep</button></span></li>` : `<li><span class="lk-dv">${A.esc(shortY(d))}</span></li>`;
    return `<div class="lk-again"><div class="lk-bar">${sum}${ctl}</div>
      ${w ? `<div class="lk-add" id="lk-add" hidden><label class="sr" for="lk-day">Date of the visit</label><input type="date" id="lk-day" max="${t}" value="${t}" enterkeyhint="done"><button type="button" class="btn sm primary" data-lk="add">Add visit</button><button type="button" class="btn sm quiet" data-lk="cancel">Cancel</button></div>` : ''}
      ${sum ? `<ul class="rows lk-dates" id="lk-dates"${open ? '' : ' hidden'}>${v.slice().reverse().map(row).join('')}</ul>` : ''}
    </div>`;
  }
  // a re-render after an edit: focus goes back where it was (the same control), else to the list when it is open, else to Been again.
  // prefer: the control to focus instead (the date just typed). Focus outside the panel is left alone
  function refocus(paint, prefer) {
    const P = A.panel, a = document.activeElement, mine = !!a && a !== document.body && P.contains(a), loose = !a || a === document.body;
    const key = prefer || (mine ? (a.dataset.lk ? `[data-lk="${a.dataset.lk}"]` : a.dataset.lkDay ? `[data-lk-day="${a.dataset.lkDay}"]` : a.id ? '#' + CSS.escape(a.id) : null) : null);
    paint();
    if (!mine && !loose) return;
    const seen = el => el && !el.disabled && el.getClientRects().length ? el : null;
    const el = seen(key && P.querySelector(key)) || (datesOpen === A.state.loc.spot && seen(P.querySelector('[data-lk="dates"]'))) || seen(P.querySelector('[data-lk="again"]'));
    if (el) el.focus({ preventScroll: true });
  }
  // one change to a spot's visits: fn(visits) returns the new list (or nothing); d: the date it adds or moves to. Saved, then undoable
  async function editVisits(id, fn, msg, d, prefer) {
    if (!A.state.canWrite) return;
    await A.beforeWrite();
    const sp = own(A.state.spots, id); if (!isBeen(sp)) return;
    const before = { had: Object.hasOwn(sp, 'visits'), visits: sp.visits, at: sp.at }, next = fn(visitsOf(sp));
    if (!next || !next.length) return;
    const f = fits(sp, next, d); if (f === false) { A.toast(CAP, 3200); return; } // the date itself would not be kept: nothing changes
    write(sp, next);
    const mine = JSON.stringify(sp.visits); refocus(A.render, prefer); const ok = await A.persist();
    if (ok === false) return;
    A.toast(msg(sp) + (f ? '. ' + CAP : ''), 6000, { label: 'Undo', run: async () => { const s = own(A.state.spots, id); if (!s || JSON.stringify(s.visits) !== mine) return; if (before.had) s.visits = before.visits; else delete s.visits; s.at = before.at; refocus(A.render); await A.persist(); } }); // only while the list is still the one written here
  }
  const addVisit = (id, d) => { if (!okDay(d)) { A.toast('Pick a day up to today', 2600); return; } const sp = own(A.state.spots, id); if (sp && visitsOf(sp).includes(d)) { A.toast(`Already a visit on ${shortY(d)}`, 2600); return; } editVisits(id, v => v.concat(d), s => `${str(s.name) || 'Spot'}: been ${shortY(d)}`, d); };
  const changeVisit = (id, from, to, viaKey) => editVisits(id, v => { const i = v.indexOf(from); if (i < 0) return null; v[i] = to; return v; }, () => `Visit moved to ${shortY(to)}`, to, viaKey ? `[data-lk-day="${to}"]` : null);
  const removeVisit = (id, d) => editVisits(id, v => v.length > 1 ? v.filter(x => x !== d) : null, () => `Visit on ${shortY(d)} removed`);
  // the date editor commits once, on Enter or when the field is left; typing in between saves nothing
  function commitDay(inp, viaKey) {
    if (inp.dataset.lkDone || !inp.isConnected) return;
    const from = inp.dataset.lkDay, to = inp.value, id = A.state.loc.spot, sp = own(A.state.spots, id);
    if (to === from) return;
    if (!okDay(to)) { inp.value = from; if (to) A.toast('Pick a day up to today', 2600); return; }
    if (sp && visitsOf(sp).includes(to)) { inp.value = from; A.toast(`Already a visit on ${shortY(to)}`, 2600); return; }
    inp.dataset.lkDone = '1'; changeVisit(id, from, to, viaKey);
  }

  // ---------- entries: every dated thing in the log ----------
  // places walked (their walked date) and each visit to a been spot; want-to-go has no date that means anything
  function entries() {
    const S = A.state, t1 = tomorrow(), out = [];
    for (const k of Object.keys(S.done || {})) {
      const e = S.done[k]; if (!Object.hasOwn(A.BY_SLUG, k) || !e || typeof e !== 'object' || !okRead(e.at, t1)) continue;
      const hood = A.BY_SLUG[k]; out.push({ t: 'place', key: 'p:' + k, date: e.at, name: hood, hood, owner: A.ownerKey.place(hood), loc: { hood }, by: A.cleanName(e.by) });
    }
    for (const id of Object.keys(S.spots || {})) {
      if (id in Object.prototype) continue; // '__proto__', 'constructor': app.js and js/photos.js look these up in plain objects, so such a spot is never offered
      const sp = S.spots[id], v = visitsOf(sp); if (!v.length) continue;
      const kind = Object.hasOwn(A.KINDS, sp.kind) ? sp.kind : 'other', hood = str(sp.hood), sub = str(sp.sub), rating = Math.max(0, Math.min(5, sp.rating | 0));
      v.forEach((d, i) => out.push({ t: 'spot', key: 's:' + id + ':' + d, date: d, id, name: str(sp.name).slice(0, 80) || 'A spot', kind, hood, sub, rating, n: i, of: v.length, owner: A.ownerKey.spot(id), loc: { spot: id }, by: i ? '' : A.cleanName(sp.by) }));
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || (a.t === b.t ? a.name.localeCompare(b.name) : a.t === 'place' ? -1 : 1));
  }
  const look = e => e.t === 'place' ? A.look(e.hood) : { c: A.KINDS[e.kind].c, e: A.KINDS[e.kind].e };

  // ---------- photos, thumbnails only (js/photos.js); a log without shared photos has none ----------
  // Photo lists load at most LIM at a time (an uncached list is several requests and all its thumbs); what has loaded this session is
  // `known`, and the counts on screen use only that, filling in as lists land
  const photosOn = () => !!window.Photos && A.state.store === 'sync';
  const known = new Map(), loading = new Map(), waiting = []; let busy = 0;
  function pump() {
    while (busy < LIM && waiting.length) {
      const [owner, res] = waiting.shift(); busy++;
      Photos.list(owner).then(l => Array.isArray(l) ? l : [], () => []).then(l => { busy--; loading.delete(owner); known.set(owner, l); res(l); heard(owner); pump(); });
    }
  }
  function listOf(owner) {
    if (!photosOn() || typeof owner !== 'string' || owner in Object.prototype) return Promise.resolve([]);
    if (loading.has(owner)) return loading.get(owner);
    const p = new Promise(res => waiting.push([owner, res])); loading.set(owner, p); pump(); return p;
  }
  const idDay = id => { const m = /^p([0-9a-z]{6,10})[0-9a-z]{2}$/.exec(id); if (!m) return null; const ms = parseInt(m[1], 36); return ms > 1.5e12 && ms < Date.now() + 864e5 ? ymd(new Date(ms)) : null; }; // a photo id starts with its upload time
  const photoDay = p => p.taken || idDay(p.id); // the capture date, else the day it was added
  const thumbFrom = (list, date) => { const l = list.filter(p => p.t); return (l.find(p => p.taken === date) || l[0] || {}).t || ''; }; // a photo from that day, else the cover
  // photos dated in the period on these owners (each photo once), from the lists known so far: { n, all: every list is known }
  function counted(owners, p) { let n = 0, all = true; for (const o of owners) { const l = known.get(o); if (!l) { all = false; continue; } n += l.filter(x => (photoDay(x) || '').startsWith(p)).length; } return { n, all }; }
  const ownersOf = ents => [...new Set(ents.map(e => e.owner))];
  const phNum = (os, p) => { if (!photosOn()) return '0'; const c = counted(os, p); return c.all ? String(c.n) : c.n ? c.n + '+' : '…'; }; // the recap's number
  const phText = (os, p) => { const n = phNum(os, p); return n + (n === '1' ? ' photo' : ' photos'); }; // the recap page's line
  let tlOwn = null, recapOwners = null; // what is on screen: the timeline's owners (owner -> the days whose cards use it), the recap's owners
  function heard(owner) { // a list landed: the cards and counts on screen that use it
    if (PR) PR.heard++;
    const ds = tlOwn && tlOwn.get(owner); if (ds) for (const d of ds) fill(d);
    if (recapOwners && recapOwners.has(owner)) { const b = A.panel.querySelector('[data-lk-phn]'); if (b) b.textContent = phText(recapOwners, period); }
  }
  const addImg = (el, t) => { if (!t || !el.isConnected || el.querySelector('img')) return; const img = new Image(); img.alt = ''; img.decoding = 'async'; img.onload = () => el.classList.add('has'); img.src = t; el.appendChild(img); };
  let io = null;
  function lazy(root) { // thumbs as their rows come into view (each row's list through the queue above)
    if (io) io.disconnect(); io = null; if (!photosOn()) return;
    const go = el => listOf(el.dataset.lkTh).then(l => addImg(el, thumbFrom(l, el.dataset.date)));
    const els = root.querySelectorAll('[data-lk-th]');
    if (!('IntersectionObserver' in window)) { els.forEach(go); return; }
    io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { io.unobserve(x.target); go(x.target); } }), { rootMargin: '120px 0px' });
    els.forEach(el => io.observe(el));
  }

  // ---------- the timeline ----------
  // The year at the top: twelve small month calendars (weeks Monday to Sunday, a dot a day; a day out is filled, bigger and darker with
  // more entries), the year's counts and two facts. Then each month, newest first: its name, counts, Recap and a small map of where it
  // happened, and each day out as one card: photos, the date, the day's stops, the best note, stamps for the places first explored.
  // The log keeps a day, not an hour: a day's stops are in the order their spots were made (the time in a spot id, else the stored
  // order), and no clock time is ever shown. A stop's photos are those taken (else added) that day; with none, a spot visited once
  // shows its cover, and a repeat visit shows nothing (never another day's photos). Cards draw at once with the kind covers; a card's
  // lists load through the queue above as it nears the screen, and its photos fade in once they are all in. Maps draw as they near too.
  const SHORT = { 'Castro/Upper Market': 'Castro', 'Downtown/Civic Center': 'Civic Center', 'Financial District': 'FiDi', 'Haight Ashbury': 'Haight' }; // names on the stamps
  const hoodShort = h => Object.hasOwn(SHORT, h) ? SHORT[h] : h;
  const madeAt = id => { const m = /^s([0-9a-z]{6,10})$/.exec(id); if (!m) return null; const ms = parseInt(m[1], 36); return ms > 1.5e12 && ms < Date.now() + 864e5 ? ms : null; }; // a spot id is 's' and the time it was made
  const dayNo = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5; // a day as a whole number
  const mon = k => dayOf(k + '-01', { month: 'long' }), mon3 = k => dayOf(k + '-01', { month: 'short' });
  const eyebrow = d => (dayOf(d, { weekday: 'short' }) + ' · ' + short(d)).toUpperCase(); // 'SUN · NOV 15'
  const num = (n, one, many) => `<span><b>${n}</b> ${n === 1 ? one : many}</span>`;
  const starsOf = r => r ? `<span class="lk-st" role="img" aria-label="${r} of 5 stars">${'★'.repeat(r)}</span>` : '';
  let year = null, shown = null, keepYear = null; // shown: the view drawn last (from the first screen the timeline opens on this year); keepYear: the year to open on, back from a screen opened from it
  let tlDays = null, tlMonths = null; // what is drawn: date -> day, month key -> month
  // the year's days out, newest first: { date, stops (spot visits in the order made), walked (places marked that day), fresh (places
  // first explored that day: their first entry of any kind, as the recap counts them), owners (the stops' photo owners) }
  function yearDays(list, first) {
    const at = new Map(Object.keys(A.state.spots || {}).map((id, i) => [id, i])), out = [], by = new Map();
    const order = (a, b) => { const ta = madeAt(a.id), tb = madeAt(b.id); return ta != null && tb != null ? ta - tb || at.get(a.id) - at.get(b.id) : ta != null ? -1 : tb != null ? 1 : at.get(a.id) - at.get(b.id); };
    for (const e of list) { let d = by.get(e.date); if (!d) { d = { date: e.date, stops: [], walked: [], fresh: [], owners: [], done: false }; by.set(e.date, d); out.push(d); } (e.t === 'spot' ? d.stops : d.walked).push(e); }
    for (const d of out) {
      d.stops.sort(order);
      d.fresh = [...new Set(d.stops.concat(d.walked).map(e => e.hood).filter(h => first.get(h) === d.date))];
      d.owners = [...new Set(d.stops.map(e => e.owner))];
    }
    return out;
  }
  // weekends in a row with a day out (a Saturday or a Sunday): the longest run
  function weekends(days) {
    const sat = new Set(); for (const d of days) { const w = new Date(+d.date.slice(0, 4), +d.date.slice(5, 7) - 1, +d.date.slice(8, 10)).getDay(); if (w === 6) sat.add(dayNo(d.date)); else if (w === 0) sat.add(dayNo(d.date) - 1); }
    let best = 0; for (const s of sat) if (!sat.has(s - 7)) { let n = 1; while (sat.has(s + 7 * n)) n++; best = Math.max(best, n); }
    return best;
  }
  // the spot with the most visits in the year (more than one), the latest visited and then by name on a tie
  function mostVisited(days) {
    const c = new Map(); for (const d of days) for (const e of d.stops) { const o = c.get(e.id); if (o) o.n++; else c.set(e.id, { e, n: 1 }); } // newest first: e is the latest visit
    return [...c.values()].filter(o => o.n > 1).sort((a, b) => b.n - a.n || (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : 0) || a.e.name.localeCompare(b.e.name))[0] || null;
  }
  // the best-rated note of the day's stops. A spot has one note, not one per visit: it shows on the spot's latest visit only
  function quoteOf(d) {
    let best = null;
    for (const e of d.stops) { const sp = own(A.state.spots, e.id), note = sp ? str(sp.note).trim() : ''; if (!note || e.n !== e.of - 1) continue; if (!best || e.rating > best.e.rating) best = { e, note: note.slice(0, 400), by: A.cleanName(sp.by) }; }
    return best;
  }
  // a stop's photos from the lists known so far (null while its list is out): those of its day, else a spot visited once shows its cover
  function shotsOf(e) {
    const l = known.get(e.owner); if (!l) return null;
    const ok = l.filter(p => p && p.t), mine = ok.filter(p => photoDay(p) === e.date);
    return mine.length ? mine : e.of === 1 && ok.length ? [ok[0]] : [];
  }
  function shots(d) { if (!photosOn()) return []; const out = []; for (const e of d.stops) { const s = shotsOf(e); if (!s) return null; for (const p of s) out.push(p); } return out; } // null: not every list is in
  const cover = (lk, cls) => `<span class="lk-cv${cls || ''}" style="--c:${lk.c}" aria-hidden="true"><i>${lk.e}</i></span>`; // the app's kind (or place) colour and emoji
  // one large photo and up to three small, '+N' on the last. Thumbnails only, and no image data in the page: each <img> gets its src as
  // its card nears the screen and loses it again far off (pics), so a long year holds only the photos near the view
  const collage = ph => { const n = Math.min(ph.length, 4), more = ph.length - 4; return `<div class="lk-col n${n}" aria-hidden="true">${ph.slice(0, 4).map((p, i) => `<span class="lk-ph"><img alt="" decoding="async">${i === 3 && more > 0 ? `<em>+${more}</em>` : ''}</span>`).join('')}</div>`; };
  function pics(el, on) { // a card's photos in (near the screen) or out (far off): each fades in as it decodes
    const imgs = el.querySelectorAll('.lk-ph img');
    if (!on) { imgs.forEach(img => { drop(img); if (img.hasAttribute('src')) { img.removeAttribute('src'); img.parentNode.classList.remove('has'); } }); return; }
    const d = tlDays && tlDays.get(el.dataset.lkCard), ph = d && shots(d); if (!ph) return;
    imgs.forEach((img, i) => { const t = ph[i] && ph[i].t; if (!t || img.hasAttribute('src')) return; img.onload = () => { if (img.parentNode) img.parentNode.classList.add('has'); }; img.src = t; });
  }
  // A card's large photo is stretched past its thumbnail on a sharp screen: once the card has stayed in view (not only near it) SHMS,
  // its full photo comes by js/photos.js's own path (the copy on the device, else the server), one at a time, the top card first. It is
  // decoded once, drawn as large as the tile needs on this screen (the whole photo, so it frames as its thumbnail does: crops and turns
  // are in the photo itself), kept as a small JPEG (a blob URL) and the full copy is let go. At most SHMAX stay sharp, the oldest goes
  // back to its thumbnail; far off, a redraw or leaving lets them go. Anything that fails leaves the thumbnail, silently
  const SHMS = 400, SHMAX = 8, SHW = 1200, SHL = 1600, SHT = 15000; // SHW: widest copy; SHL: its longest side; SHT: a fetch slower than this is given up on (this session)
  const sharp = new Map(), sTimers = new Map(), sSkip = new Set(); let vis = null, sq = [], sBusy = false, sGen = 0; // sharp: <img> -> its blob URL, oldest first
  const sharpOn = () => photosOn() && typeof Photos.sharp === 'function' && typeof URL.createObjectURL === 'function' && 'IntersectionObserver' in window;
  function drop(img) { const u = sharp.get(img); if (!u) return; sharp.delete(img); if (img.isConnected && img.getAttribute('src') === u && img._th) img.src = img._th; URL.revokeObjectURL(u); } // back to its thumbnail
  function sharpOff() { sGen++; sharp.forEach(u => URL.revokeObjectURL(u)); sharp.clear(); sTimers.forEach(t => clearTimeout(t)); sTimers.clear(); sq = []; if (vis) vis.disconnect(); vis = null; }
  function seen(el, on) { // a card came into view (or left it): queued once it has stayed SHMS
    clearTimeout(sTimers.get(el)); sTimers.delete(el);
    if (!on) { sq = sq.filter(x => x !== el); return; }
    sTimers.set(el, setTimeout(() => { sTimers.delete(el); if (!sq.includes(el)) sq.push(el); sNext(); }, SHMS));
  }
  function sNext() {
    if (sBusy || !vis) return; sq = sq.filter(el => el.isConnected); if (!sq.length) return;
    sq.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top); const el = sq.shift(), g = sGen;
    sBusy = true; upgrade(el, g).catch(() => {}).then(() => { sBusy = false; sNext(); });
  }
  function firstOf(d) { for (const e of d.stops) { const s = shotsOf(e); if (!s) return null; if (s.length) return { owner: e.owner, p: s[0] }; } return null; } // the large photo (shots()'s first) and whose it is
  async function upgrade(el, g) {
    const img = el.querySelector('.lk-ph:first-child img'), d = tlDays && tlDays.get(el.dataset.lkCard), f = d && firstOf(d); if (!img || !f || sharp.has(img)) return;
    const t = img.getAttribute('src'), k = f.owner + '/' + f.p.id; if (!t || t !== f.p.t || sSkip.has(k)) return;
    const r = img.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, tw = img.naturalWidth || f.p.w, th = img.naturalHeight || f.p.h; if (!r.width || !r.height || !tw || !th) return;
    const cap = Math.min(1, SHW / (r.width * dpr)), rw = r.width * dpr * cap, rh = r.height * dpr * cap; // the tile on this screen, at most SHW wide
    if (Math.max(rw / tw, rh / th) < 1.15) return; // the thumbnail already covers it
    let timer = 0; const full = await Promise.race([Photos.sharp(f.owner, f.p.id), new Promise((res, no) => { timer = setTimeout(() => { sSkip.add(k); no(new Error('slow')); }, SHT); })]).finally(() => clearTimeout(timer));
    const live = () => g === sGen && img.isConnected && img.getAttribute('src') === t; if (!live() || !full || !full.d) return;
    const src = new Image(); src.src = full.d; await src.decode(); const W = src.naturalWidth, H = src.naturalHeight; if (!W || !H) return;
    const s = Math.min(1, Math.max(rw / W, rh / H), SHL / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s)); // covers the tile, as object-fit: cover shows it
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); src.removeAttribute('src');
    const b = await new Promise(res => c.toBlob(res, 'image/jpeg', .85)); c.width = c.height = 0; if (!b || !live()) return;
    const u = URL.createObjectURL(b), n = new Image(); n.src = u;
    try { await n.decode(); } catch (e) { URL.revokeObjectURL(u); return; }
    if (!live()) { URL.revokeObjectURL(u); return; }
    img._th = t; img.src = u; sharp.set(img, u);
    while (sharp.size > SHMAX) drop(sharp.keys().next().value);
  }
  const route = d => d.stops.map(e => `<button type="button" data-lk-go='${A.attr(e.loc)}'>${A.esc(e.name)}</button>`).join(' <i aria-hidden="true">→</i> ');
  const quoteHtml = (q, multi) => { const who = [q.by, multi ? 'at ' + q.e.name : ''].filter(Boolean).join(' '), cite = [starsOf(q.e.rating), A.esc(who.charAt(0).toUpperCase() + who.slice(1))].filter(Boolean).join(' '); return `<blockquote class="lk-q"><p>${A.esc(q.note)}</p>${cite ? `<cite>${cite}</cite>` : ''}</blockquote>`; };
  // stamps: the places first explored that day (New) and any other place marked walked that day; three or more fold into one stamp
  function flagsOf(d) {
    const hs = d.fresh.concat(d.walked.map(e => e.hood).filter(h => !d.fresh.includes(h))); if (!hs.length) return '';
    const go = h => `data-lk-go='${A.attr({ hood: h })}'`;
    if (hs.length < 3) return `<div class="lk-flags">${hs.map(h => `<button type="button" class="lk-flag" ${go(h)}><span class="lk-stamp">${d.fresh.includes(h) ? 'New' : 'Walked'} · ${A.esc(hoodShort(h))}</span></button>`).join('')}</div>`;
    return `<div class="lk-flags many"><span class="lk-stamp">${hs.length} ${hs.every(h => d.fresh.includes(h)) ? 'new places' : 'places'}</span><span class="lk-fl">${hs.map(h => `<button type="button" ${go(h)}>${A.esc(hoodShort(h))}</button>`).join(', ')}</span></div>`;
  }
  const kindL = e => A.KINDS[e.kind].label;
  // a day card. Before its photo lists are in (data-lk-wait) it shows the covers; a day with only places walked is a small card per place
  function dayHtml(d) {
    if (!d.stops.length) return d.walked.map(e => `<article class="lk-day solo lk-place">${cover(look(e), ' lk-solo')}<div><div class="lk-eb"><span>${A.esc(eyebrow(d.date))}</span><span class="lk-dn">Place${e.by ? ' · ' + A.esc(e.by) : ''}</span></div><h4 class="lk-route"><button type="button" data-lk-go='${A.attr(e.loc)}'>${A.esc(e.name)}</button></h4><div class="lk-flags"><span class="lk-stamp">${d.fresh.includes(e.hood) ? 'New' : 'Walked'}</span></div></div></article>`).join(''); // New: first explored that day; Walked: explored before (through a spot, on an earlier day)
    const ph = shots(d), q = quoteOf(d), multi = d.stops.length > 1, fl = flagsOf(d);
    const att = ` data-lk-card="${d.date}"${ph === null ? ' data-lk-wait' : ph.length ? ' data-lk-pics' : ''}`;
    const meta = `<div class="lk-eb"><span>${A.esc(eyebrow(d.date))}</span><span class="lk-dn">${A.esc((multi ? plural(d.stops.length, 'spot') : kindL(d.stops[0])) + (ph && ph.length ? ' · ' + plural(ph.length, 'photo') : ''))}</span></div><h4 class="lk-route">${route(d)}</h4>`;
    if (ph && ph.length) return `<article class="lk-day"${att}>${collage(ph)}${meta}${q ? quoteHtml(q, multi) : ''}${fl}</article>`;
    if (!multi) return `<article class="lk-day solo"${att}>${cover(look(d.stops[0]), ' lk-solo')}<div>${meta}${q ? `<p class="lk-sq">“${A.esc(q.note)}”${q.e.rating ? ' ' + starsOf(q.e.rating) : ''}</p>` : ''}${fl}</div></article>`;
    return `<article class="lk-day"${att}><div class="lk-tiles" aria-hidden="true">${d.stops.slice(0, 4).map(e => cover(look(e))).join('')}</div>${meta}${q ? quoteHtml(q, multi) : ''}${fl}</article>`;
  }
  // the twelve months of a year: counts: date -> entries that day; to: the months a tap can scroll to
  function calHtml(y, counts, to) {
    const t = today(), cur = t.slice(0, 7); let html = '';
    for (let m = 1; m <= 12; m++) {
      const k = y + '-' + pad(m), n = dim(+y, m); let cells = '<i class="e"></i>'.repeat((new Date(+y, m - 1, 1).getDay() + 6) % 7), out = 0;
      for (let d = 1; d <= n; d++) { const s = k + '-' + pad(d), c = counts.get(s) || 0; if (c) out++; cells += c ? `<i class="on c${Math.min(c, 3)}"></i>` : s > t ? '<i class="f"></i>' : '<i></i>'; }
      html += `<button type="button" class="lk-cm${k === cur ? ' now' : ''}${out ? '' : ' none'}" data-lk-jump="${k}"${to.has(k) ? '' : ' aria-disabled="true"'}${k === cur ? ' aria-current="date"' : ''} aria-label="${A.esc(mon(k))}: ${out ? plural(out, 'day') + ' out' : 'nothing logged'}"><span class="lk-cml" aria-hidden="true">${A.esc(mon3(k))}<small>${out || ''}</small></span><span class="lk-cg" aria-hidden="true">${cells}</span></button>`;
    }
    return `<div class="lk-cal" role="group" aria-label="Months of ${y}">${html}</div>`;
  }
  function monthHtml(m) {
    const nm = A.esc(mon(m.k));
    return `<section class="lk-mo" data-lk-month="${m.k}" aria-labelledby="lk-m-${m.k}"><header class="lk-moh"><div><h3 id="lk-m-${m.k}" tabindex="-1">${nm}</h3><p>${num(m.days.length, 'day out', 'days out')}${m.spots ? num(m.spots, 'spot', 'spots') : ''}${m.fresh.length ? num(m.fresh.length, 'new place', 'new places') : ''}</p><button type="button" class="lk-morc" data-lk-recap="${m.k}">${nm} recap</button></div>${m.geo ? `<canvas class="lk-map" data-lk-map="${m.k}" aria-hidden="true"></canvas>` : ''}</header>${m.days.map(dayHtml).join('')}</section>`;
  }
  const quiet = k => `<div class="lk-quiet" data-lk-month="${k}"><span tabindex="-1">${A.esc(mon(k))}</span><i></i><small>Nothing logged</small></div>`;
  const prevMonth = k => { const y = +k.slice(0, 4), m = +k.slice(5, 7); return m > 1 ? y + '-' + pad(m - 1) : null; };
  function renderTimeline() {
    const P = A.panel, all = entries(), years = [...new Set(all.map(e => e.date.slice(0, 4)))], now = today().slice(0, 4);
    if (!years.includes(year)) year = years.includes(now) ? now : years[0] || null;
    A.setHead({ eyebrow: 'Logbook', title: 'Timeline', onBack: () => A.go(A.state.loc, { replace: true, fly: false }), tools: [] });
    tlOwn = null; tlDays = null; tlMonths = null;
    if (!all.length) { P.innerHTML = calHtml(now, new Map(), new Set()) + '<p class="empty lk-empty">Nothing with a date yet. Mark a place as been, or log a spot you have been to, and the year fills in here, a dot a day, with a card for each day out.</p>'; watch(P); return; }
    const first = new Map(); for (const e of all) { if (!Object.hasOwn(A.IDX, e.hood)) continue; if (!first.has(e.hood) || e.date < first.get(e.hood)) first.set(e.hood, e.date); } // every place's first entry of any kind: the day it was explored
    const days = yearDays(all.filter(e => e.date.startsWith(year)), first), months = [], counts = new Map(), maps = canMap();
    for (const d of days) { const k = d.date.slice(0, 7); if (!months.length || months[months.length - 1].k !== k) months.push({ k, days: [] }); months[months.length - 1].days.push(d); counts.set(d.date, d.stops.length + d.walked.length); }
    const fresh = [...first].filter(([, d]) => d.startsWith(year)).map(([h]) => h);
    for (const m of months) {
      m.spots = new Set(m.days.flatMap(d => d.stops.map(e => e.id))).size; m.fresh = fresh.filter(h => first.get(h).startsWith(m.k));
      m.before = [...first].filter(([, d]) => d < m.k + '-01').map(([h]) => h);
      m.pts = []; for (let i = m.days.length - 1; i >= 0; i--) for (const e of m.days[i].stops) { const sp = own(A.state.spots, e.id); if (sp && typeof sp.lon === 'number' && typeof sp.lat === 'number' && isFinite(sp.lon) && isFinite(sp.lat)) m.pts.push([sp.lon, sp.lat]); } // oldest first, each day in its order
      m.geo = maps && (m.pts.length > 0 || m.fresh.some(h => window.HP.some(x => x.name === h)));
    }
    tlDays = new Map(days.map(d => [d.date, d])); tlMonths = new Map(months.map(m => [m.k, m]));
    if (photosOn()) { tlOwn = new Map(); for (const d of days) for (const o of d.owners) { if (!tlOwn.has(o)) tlOwn.set(o, new Set()); tlOwn.get(o).add(d.date); } }
    const to = new Set(months.map(m => m.k)); let body = '';
    months.forEach((m, i) => { if (i) for (let g = prevMonth(months[i - 1].k); g && g > m.k; g = prevMonth(g)) { body += quiet(g); to.add(g); } body += monthHtml(m); }); // the months between with nothing logged: one quiet line each
    const ids = new Set(days.flatMap(d => d.stops.map(e => e.id))), run = weekends(days), mv = mostVisited(days);
    const facts = (run > 1 ? `<span>Longest run <b>${run} weekends</b></span>` : '') + (mv ? `<span>Most visited <b>${A.esc(mv.e.name)}</b></span>` : '');
    P.innerHTML = (years.length > 1 ? `<div class="lk-tabs" role="group" aria-label="Year">${years.map(y => `<button type="button" data-lk-year="${y}" aria-pressed="${y === year}">${y}</button>`).join('')}</div>` : '')
      + calHtml(year, counts, to)
      + `<div class="lk-ys"><p class="lk-yn">${num(days.length, 'day out', 'days out')}${num(fresh.length, 'new place', 'new places')}${num(ids.size, 'spot', 'spots')}</p>${facts ? `<p class="lk-facts">${facts}</p>` : ''}<button type="button" class="lk-yrgo" data-lk-recap="${year}">${year === now ? 'The year so far' : 'The whole year'}, as a picture<span class="chev" aria-hidden="true"></span></button></div>`
      + body;
    watch(P);
  }
  // the month maps, the cards' photo lists and their photos, as they come within about a screen of view (the panel is what scrolls); a
  // card's photos go again when it is more than about three screens off (far)
  let tio = null, far = null, tlRoot = null, mo = null, scrollT = 0;
  function watch(root) {
    if (tio) tio.disconnect(); if (far) far.disconnect(); tio = far = null; sharpOff(); stay(root);
    const els = root.querySelectorAll('[data-lk-map], [data-lk-wait], [data-lk-pics]'); if (!els.length) return;
    if (!('IntersectionObserver' in window)) { els.forEach(near); return; }
    tio = new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) return; if (!x.target.hasAttribute('data-lk-pics')) tio.unobserve(x.target); near(x.target); }), { root: A.panel, rootMargin: '600px 0px' });
    far = new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) pics(x.target, false); }), { root: A.panel, rootMargin: '300% 0px' });
    if (sharpOn()) vis = new IntersectionObserver(es => es.forEach(x => seen(x.target, x.isIntersecting)), { root: A.panel }); // in view itself: the sharp copies
    els.forEach(el => { tio.observe(el); if (el.hasAttribute('data-lk-pics')) { far.observe(el); if (vis) vis.observe(el); } });
  }
  const near = el => { if (el.dataset.lkMap) drawMap(el); else if (el.hasAttribute('data-lk-wait')) wake(el.dataset.lkCard); else pics(el, true); };
  // the timeline is drawn: the panel's own scroll anchoring off (fill corrects the scroll itself), the mark kept up to date as it
  // scrolls, and everything let go once the panel shows anything else (Settings, search and the add form are drawn by app.js without
  // asking here, so the panel's children are watched: no subtree, only while the timeline is drawn)
  function stay(root) {
    tlRoot = root.querySelector('.lk-cal'); A.panel.style.overflowAnchor = 'none'; A.panel.addEventListener('scroll', onScroll, { passive: true });
    if (!mo && typeof MutationObserver === 'function') { mo = new MutationObserver(() => { if (!tlRoot || !tlRoot.isConnected) leave(); }); mo.observe(A.panel, { childList: true }); }
  }
  function leave() {
    if (!tlRoot && !mo && !tio) return; // not drawn: nothing to let go (every other screen's render passes here)
    if (mo) mo.disconnect(); if (tio) tio.disconnect(); if (far) far.disconnect(); sharpOff(); mo = tio = far = tlRoot = null; tlOwn = tlDays = tlMonths = null;
    A.panel.style.overflowAnchor = ''; A.panel.removeEventListener('scroll', onScroll); clearTimeout(scrollT);
  }
  const onScroll = () => { clearTimeout(scrollT); scrollT = setTimeout(remember, 300); };
  function wake(date) { const d = tlDays && tlDays.get(date); if (!d) return; for (const o of d.owners) if (!known.has(o)) listOf(o); fill(date); }
  // a card's lists are all in: with photos it is drawn again in place (the focus stays on the same control), else it keeps its covers.
  // A card that starts above the top of the panel grows upward: the scroll moves with it, so what is on screen stays where it is (the
  // timeline turns the browser's own scroll anchoring off, which not every browser has, so this is the one correction)
  function fill(date) {
    const d = tlDays && tlDays.get(date); if (!d || d.done || !d.stops.length || A.state.view !== 'timeline') return;
    const ph = shots(d); if (ph === null) return; d.done = true;
    const el = A.panel.querySelector(`[data-lk-card="${date}"]`); if (!el) return;
    if (!ph.length) { el.removeAttribute('data-lk-wait'); return; }
    const a = document.activeElement, at = el.contains(a) ? [...el.querySelectorAll('button')].indexOf(a) : -1, P = A.panel, up = el.getBoundingClientRect().top < P.getBoundingClientRect().top, h = el.offsetHeight;
    el.insertAdjacentHTML('afterend', dayHtml(d)); const nu = el.nextElementSibling; el.remove();
    if (tio) { tio.unobserve(el); tio.observe(nu); far.observe(nu); if (vis) { vis.unobserve(el); vis.observe(nu); } } else pics(nu, true); // its photos as it is near the screen
    if (up) P.scrollTop += nu.offsetHeight - h;
    if (at >= 0) { const b = nu.querySelectorAll('button')[at]; if (b) b.focus({ preventScroll: true }); }
  }
  // a tap on a month in the calendar: its section is put at the top at once (a smooth scroll would wake every card it passes, and their
  // photos would move the target), and the focus moves to its name
  function jump(k) {
    const P = A.panel, el = P.querySelector(`[data-lk-month="${k}"]`); if (!el) return;
    P.scrollTop += el.getBoundingClientRect().top - P.getBoundingClientRect().top - 8;
    const f = el.querySelector('[tabindex="-1"]'); if (f) f.focus({ preventScroll: true });
  }
  // a spot or a place opened from the timeline: the timeline's history entry is marked with the year and the scroll (lk, kept up to
  // date while the timeline shows), and the entry pushed for the screen opened from it is marked too (lkb). Back (the browser's, the
  // phone's swipe down, or the header's arrow on a marked screen, after Forward too) lands on the timeline again where it was
  const LOAD = Math.random().toString(36).slice(2); // marks made by this page load only (history keeps them through a reload)
  const isMark = st => !!st && typeof st === 'object' && !!st.loc && !!st.lk && typeof st.lk === 'object' && st.lk.t === LOAD;
  const mark = st => { try { history.replaceState(Object.assign({}, st, { lk: { y: Math.round(A.panel.scrollTop), year, t: LOAD } }), ''); } catch (e) {} };
  function remember() { const st = history.state; if (A.state.view === 'timeline' && tlRoot && isMark(st)) mark(st); } // the year or the scroll changed
  let leaving = 0; // the header's arrow went back to the timeline: until then (at most 2 s, and 300 ms after it is drawn) more taps on it do nothing
  function openFrom(l) {
    const st = history.state; if (st && typeof st === 'object' && st.loc) mark(st);
    A.go(l, { tap: true });
    const now = history.state; if (st && st.loc && now && typeof now === 'object' && now.s === st.s && now.n === (st.n | 0) + 1) { try { history.replaceState(Object.assign({}, now, { lkb: LOAD }), ''); } catch (e) {} }
  }
  const onFrom = () => { const h = history.state; return !A.state.view && !!h && typeof h === 'object' && h.lkb === LOAD; };
  function backTo(st) { // the marked entry came back: the timeline, on its year and scroll
    const y = +st.lk.y || 0; keepYear = typeof st.lk.year === 'string' ? st.lk.year : null;
    A.go(st.loc, { push: false, view: 'timeline', fly: false, sheet: A.isPhone() ? 'full' : undefined });
    A.panel.scrollTop = y; requestAnimationFrame(() => { A.panel.scrollTop = y; });
    if (leaving) leaving = Math.min(leaving, Date.now() + 300);
  }
  // app.js's popstate, after its own swipe-down step: true when the entry is the timeline's (drawn here)
  function popped(st) { if (!isMark(st)) return false; backTo(st); return true; }

  // ---------- a month's map: the places first explored that month filled in the accent, the month's stops as dots joined in order ----------
  // Drawn once per month, from the app's own geometry (window.GEO and HP through Geom.proj, as js/map.js draws the map); the land,
  // water, coast and place outlines are made into paths at the first map and kept
  const canMap = () => !!(window.Geom && window.GEO && window.HP && GEO.other && GEO.outline && typeof Path2D === 'function');
  let geoP = null;
  function geo() {
    if (geoP) return geoP;
    const proj = Geom.proj, coast = new Path2D();
    GEO.outline.flat().forEach(l => l.forEach((p, k) => { const q = proj(p); if (k) coast.lineTo(q[0], q[1]); else coast.moveTo(q[0], q[1]); }));
    const hoods = new Map(window.HP.map(h => { const rings = h.polys.flat().map(r => r.map(proj)); return [h.name, { path: Geom.pathOf(rings), bb: Geom.bboxOf(rings) }]; }));
    return geoP = { other: Geom.pathOf(GEO.other.flat().map(r => r.map(proj))), water: Geom.pathOf((GEO.water || []).flat().map(r => r.map(proj))), coast, hoods };
  }
  const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? `rgb(${x.map((v, i) => Math.round(v * t + y[i] * (1 - t))).join(',')})` : t > .3 ? a : b; }; // t of a, the rest b
  function drawMap(cv) {
    const m = tlMonths && tlMonths.get(cv.dataset.lkMap); if (!m || !cv.isConnected || !canMap()) return;
    const Wc = cv.clientWidth, Hc = cv.clientHeight; if (!Wc || !Hc) return;
    const g = geo(), cs = getComputedStyle(cv), css = n => cs.getPropertyValue(n).trim(), dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    let pts = m.pts.map(p => Geom.proj(p));
    if (pts.length > 2) { const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1], mx = med(pts.map(p => p[0])), my = med(pts.map(p => p[1])), r = 30000 / Geom.UNIT_M, near = pts.filter(p => Math.hypot(p[0] - mx, p[1] - my) < r); if (near.length) pts = near; } // spots in another region that month: the main cluster
    let bb = null; if (pts.length) bb = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
    else for (const h of m.fresh) { const x = g.hoods.get(h); if (x) bb = bb ? [Math.min(bb[0], x.bb[0]), Math.min(bb[1], x.bb[1]), Math.max(bb[2], x.bb[2]), Math.max(bb[3], x.bb[3])] : x.bb.slice(); } // only places that month: around them
    if (!bb) return;
    cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr); cv.dataset.lkDrawn = '1'; // drawn again when the theme flips
    const c = cv.getContext('2d'), bw = Wc * .86, bh = Hc * .78, minW = 6000 / Geom.UNIT_M; // at least ~6 km across
    const k = Math.min(bw / Math.max(bb[2] - bb[0], minW), bh / Math.max(bb[3] - bb[1], minW * bh / bw)), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    const vx0 = cx - Wc / 2 / k, vx1 = cx + Wc / 2 / k, vy0 = cy - Hc / 2 / k, vy1 = cy + Hc / 2 / k, inView = b => b[0] < vx1 && b[2] > vx0 && b[1] < vy1 && b[3] > vy0;
    const accent = css('--accent'), land = css('--land'), paper = css('--paper'), now = new Set(m.fresh), before = new Set(m.before);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = css('--water'); c.fillRect(0, 0, Wc, Hc);
    c.setTransform(k * dpr, 0, 0, k * dpr, (Wc / 2 - cx * k) * dpr, (Hc / 2 - cy * k) * dpr);
    c.fillStyle = css('--land-other'); c.fill(g.other); c.fillStyle = css('--water'); c.fill(g.water);
    const seen = [...g.hoods].filter(([, h]) => inView(h.bb)), cNow = mix(accent, land, .5), cBefore = mix(accent, land, .09);
    for (const [name, h] of seen) { c.fillStyle = now.has(name) ? cNow : before.has(name) ? cBefore : land; c.fill(h.path); }
    c.lineWidth = .9 / k; c.strokeStyle = paper; for (const [, h] of seen) c.stroke(h.path);
    c.lineWidth = 1.6 / k; c.strokeStyle = accent; for (const [name, h] of seen) if (now.has(name)) c.stroke(h.path);
    c.lineWidth = 1 / k; c.strokeStyle = css('--coast'); c.stroke(g.coast);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = pts.map(([x, y]) => [(x - cx) * k + Wc / 2, (y - cy) * k + Hc / 2]);
    if (S.length > 1) { c.setLineDash([3, 4]); c.lineWidth = 1.3; c.strokeStyle = css('--ink-2'); c.globalAlpha = .75; c.beginPath(); S.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    S.forEach((p, i) => { c.fillStyle = paper; c.beginPath(); c.arc(p[0], p[1], 4.2, 0, 7); c.fill(); c.fillStyle = i === S.length - 1 ? accent : css('--ink'); c.beginPath(); c.arc(p[0], p[1], 2.7, 0, 7); c.fill(); }); // the latest in the accent
  }

  // ---------- on this day ----------
  // today's month and day in an earlier year (an entry on Feb 29 shows on Feb 28 in a year without one), or exactly 1, 3 or 6
  // months ago (none when that day does not exist in that month)
  function matches(all) {
    const t = today(), [y, m, d] = ymdOf(t), leap = dim(y, 2) === 29, out = [];
    const ago = [6, 3, 1].map(n => { let ty = y, tm = m - n; if (tm < 1) { tm += 12; ty--; } return [n, d <= dim(ty, tm) ? `${ty}-${pad(tm)}-${pad(d)}` : null]; });
    for (const e of all) {
      const [ey, em, ed] = ymdOf(e.date);
      if (ey < y && em === m && (ed === d || (!leap && m === 2 && d === 28 && ed === 29))) { out.push({ e, years: y - ey }); continue; }
      const a = ago.find(([, s]) => s === e.date); if (a) out.push({ e, months: a[0] });
    }
    return out;
  }
  const otdLine = c => c.years ? (c.years === 1 ? 'A year ago today' : `${c.years} years ago today`) : c.months === 1 ? 'A month ago today' : `${c.months} months ago today`;
  const offToday = () => { try { return localStorage.getItem(DISMISS) === today(); } catch (e) { return false; } };
  // one card, chosen from the log alone so it is in the first paint: years before months, then the longer ago, then spots before
  // places (a spot is the more particular memory), then by name
  const pick = cs => cs.slice().sort((a, b) => (!!b.years - !!a.years) || ((b.years || b.months) - (a.years || a.months)) || (a.e.t === b.e.t ? a.e.name.localeCompare(b.e.name) : a.e.t === 'place' ? 1 : -1))[0];
  function cardHtml(c, th) {
    const e = c.e, l = look(e), what = e.t === 'place' ? 'Walked' : [A.KINDS[e.kind].label, e.sub || e.hood].filter(Boolean).join(' · ');
    return `<div class="lk-otd" id="lk-otd"><button type="button" class="lk-otd-go" data-lk-go='${A.attr(e.loc)}'><span class="lk-th${th ? ' has' : ''}" style="--c:${l.c}" aria-hidden="true"><i>${l.e}</i>${th ? `<img alt="" src="${A.esc(th)}">` : ''}</span><span class="lk-otd-t"><small>${otdLine(c)}</small><b>${A.esc(e.name)}</b><span>${A.esc(what)}</span></span></button><button type="button" class="lk-otd-x" data-lk="otd-off" aria-label="Hide until tomorrow"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  }
  // the first screen asks for the card on every render: the choice is kept for the day and these entries; the thumbnail is asked for
  // once and slipped into the card in place (a fixed-size square: the card keeps its height)
  let otd = { sig: null };
  function card() { return yearCard() + otdCard(); } // the year card first
  function otdCard() {
    if (offToday()) return '';
    const cs = matches(entries()); if (!cs.length) return '';
    const sig = today() + '|' + A.state.store + '|' + cs.map(c => c.e.key).join(',');
    if (otd.sig !== sig) otd = { sig, c: pick(cs), th: '', asked: false };
    const o = otd;
    if (!o.asked && photosOn()) { o.asked = true; Promise.resolve().then(() => listOf(o.c.e.owner)).then(l => { o.th = thumbFrom(l, o.c.e.date); const el = otd === o && document.querySelector('#lk-otd .lk-th'); if (el) addImg(el, o.th); }); }
    return cardHtml(o.c, o.th);
  }

  // ---------- the year card ----------
  // from 1 December to 31 January, on the first screen: the year ending or just ended, when its recap holds at least 5 entries (visits
  // and places walked); its counts are the recap's own. Put away on this device for that year only
  const YMIN = 5;
  function yearCard() {
    const [y, m] = ymdOf(today()), yr = m === 12 ? String(y) : m === 1 ? String(y - 1) : null; if (!yr) return '';
    try { if (localStorage.getItem(YEAR_OFF) === yr) return ''; } catch (e) {}
    const s = stats(yr); if (s.visits + s.places < YMIN) return '';
    const n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
    const hoods = new Set(s.ents.filter(e => e.t === 'spot' && e.n === 0 && Object.hasOwn(A.IDX, e.hood)).map(e => e.hood)).size; // the neighborhoods the year's new spots are in
    const line = s.spots ? `${n(s.spots, 'spot', 'spots')} in ${n(hoods, 'neighborhood', 'neighborhoods')}` : [s.visits && n(s.visits, 'visit', 'visits'), s.places && n(s.places, 'place walked', 'places walked')].filter(Boolean).join(' · '); // "10 spots in 6 neighborhoods"; a year of revisits and walks alone says those
    return `<div class="lk-otd" id="lk-yr"><button type="button" class="lk-otd-go" data-lk-recap="${yr}"><span class="lk-th" style="--c:var(--accent)" aria-hidden="true"><i>🗓️</i></span><span class="lk-otd-t"><small>Your ${yr}</small><b>${line}</b><span>See the year and share it</span></span></button><button type="button" class="lk-otd-x" data-lk="yr-off" data-lk-y="${yr}" aria-label="Hide the ${yr} card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  }

  // ---------- the recap ----------
  // A month or a year as one page: a map of where it happened, a sentence in place of a table of numbers, the months of a year, the
  // favorites, the mix of kinds, a few records, the best note, the places first explored and the picture to share. A section with
  // nothing to say is left out. A year also plays as a story (below). Everything is worked out from the log at each draw
  let period = null, upTo = null, recapR = null; // upTo: the year page (and its scroll) a month's recap was opened from, where Back returns; recapR: what the page on screen was drawn from
  function stats(p) {
    const all = entries(), ents = all.filter(e => e.date.startsWith(p)), visits = ents.filter(e => e.t === 'spot');
    const latest = new Map(); for (const e of visits) if (!latest.has(e.id)) latest.set(e.id, e); // newest first: each spot's last visit in the period
    const top = [...latest.values()].filter(e => e.rating > 0).sort((a, b) => b.rating - a.rating || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || a.name.localeCompare(b.name)).slice(0, 3);
    const first = new Map(); for (const e of all) { if (!Object.hasOwn(A.IDX, e.hood)) continue; if (!first.has(e.hood) || e.date < first.get(e.hood)) first.set(e.hood, e.date); } // every place's first entry of any kind
    const hoods = [...first.keys()].filter(h => first.get(h).startsWith(p)).sort((a, b) => a.localeCompare(b));
    const placeBy = new Map(); for (const e of all) if (e.t === 'place') placeBy.set(e.hood, e.by); // each place's own "explored by"
    return { ents, places: ents.filter(e => e.t === 'place').length, spots: visits.filter(e => e.n === 0).length, visits: visits.length, top, hoods, first, placeBy };
  }
  const stars = r => '★'.repeat(r);
  const NOUN = { food: 'food', drink: 'drinks', coffee: 'coffee', view: 'views', shop: 'shops', park: 'parks', house: 'houses', other: 'other' }; // the kinds, as the mix names them
  const AREA = { sf: 'the City', marin: 'Marin', east: 'the East Bay', penin: 'the Peninsula', south: 'the South Bay', north: 'the North Bay' }; // a region in a sentence; an away region reads by its own label
  const noun = k => own(NOUN, k) || 'other', cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const wday = d => dayOf(d, { weekday: 'short', month: 'short', day: 'numeric' }); // 'Sat, Dec 5'
  const dayWhere = d => plural(d.es.length, 'spot') + (d.hoods.length > 2 ? ` across ${d.hoods.length} neighborhoods` : d.hoods.length ? ' in ' + d.hoods.join(' and ') : ''); // '4 spots in Mission and Noe Valley'
  const newer = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  // among spots of one level (level(e): its stars and its photos) the kinds, then the neighborhoods, take turns: of the spots left, the
  // one whose kind has come least so far, then whose neighborhood has, then the best ranked (so the first of a level is always its best)
  function turns(list, level) {
    const out = [], kinds = new Map(), hoods = new Map(), n = (m, k) => m.get(k) || 0;
    for (let i = 0, j; i < list.length; i = j) {
      for (j = i; j < list.length && level(list[j]) === level(list[i]);) j++;
      const tier = list.slice(i, j);
      for (let first = 1; tier.length; first = 0) { let b = 0; if (!first) for (let k = 1; k < tier.length; k++) { const a = tier[b], c = tier[k], d = n(kinds, c.kind) - n(kinds, a.kind) || n(hoods, c.hood) - n(hoods, a.hood); if (d < 0) b = k; } const e = tier.splice(b, 1)[0]; out.push(e); kinds.set(e.kind, n(kinds, e.kind) + 1); hoods.set(e.hood, n(hoods, e.hood) + 1); }
    }
    return out;
  }
  // The order of a period's rated spots, kept from the first time it is asked for until the recap is opened again (openRecap) or
  // what it was made from (of: a spot's stars, visits, note and photos) changes: the page, the story and the picture name the same spots
  const pin = new Map(); // period -> { key, ids }
  function pinned(p, list, of) {
    const key = p + '|' + JSON.stringify(list.map(of).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const was = pin.get(p); if (was && was.key === key) { const at = new Map(was.ids.map((id, i) => [id, i])); return list.slice().sort((a, b) => at.get(a.id) - at.get(b.id)); }
    pin.set(p, { key, ids: list.map(e => e.id) }); return list;
  }
  // everything the page, the story and the picture say about a period, beside stats()
  function recap(p) {
    const s = stats(p), yr = p.length === 4, vis = s.ents.filter(e => e.t === 'spot'), end = p + (yr ? '-12-31' : '-31');
    const days = [...new Set(s.ents.map(e => e.date))].sort(), byDay = new Map(), cnt = new Map();
    for (const e of vis) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); const o = cnt.get(e.id); if (o) o.n++; else cnt.set(e.id, { e, n: 1 }); } // newest first: e is a spot's latest visit in the period
    // the best spots of the period, for the page, the story and the picture. Stars first; five levels leave many spots level, and among
    // those what was done says more than what came last: the spot with more photos from the period (of the photo lists known so far;
    // the page and the story rank again once every list is in), then the one gone back to more, then one with a note, and only then
    // the latest visit. turns() then lets the kinds and the neighborhoods take turns among spots level on stars and photos, and
    // pinned() keeps the order still while nothing it was made from changes
    const noted = e => { const sp = own(A.state.spots, e.id); return sp && str(sp.note).trim() ? 1 : 0; }, shot = e => { const l = photosOn() && known.get(e.owner); return l ? l.filter(x => x.t && (photoDay(x) || '').startsWith(p)).length : 0; };
    const uniq = [...cnt.values()].map(o => o.e), sc = new Map(uniq.map(e => [e, [cnt.get(e.id).n, noted(e), shot(e)]]));
    const rated = pinned(p, turns(uniq.filter(e => e.rating > 0).sort((a, b) => { const x = sc.get(a), y = sc.get(b); return b.rating - a.rating || y[2] - x[2] || y[0] - x[0] || y[1] - x[1] || newer(a, b) || a.name.localeCompare(b.name); }), e => e.rating + '|' + sc.get(e)[2]), e => [e.id, e.rating, ...sc.get(e)]), five = rated.filter(e => e.rating === 5).length;
    // the mix: the kinds of the period's new spots (of the spots visited, in a period with no new one)
    const fresh = vis.filter(e => e.n === 0), kinds = new Map(); for (const e of fresh.length ? fresh : uniq) kinds.set(e.kind, (kinds.get(e.kind) || 0) + 1);
    const mixed = [...kinds].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), nmix = mixed.reduce((t, x) => t + x[1], 0); let line = '';
    if (nmix > 1) { const [a, b] = mixed; if (a[0] !== 'other' && !(b && b[0] === 'other')) line = !b ? `All ${noun(a[0])}.` : b[1] >= a[1] * .8 ? `${cap(noun(a[0]))} first, ${noun(b[0])} a close second.` : `Mostly ${noun(a[0])}, with ${noun(b[0])} on the side.`; } // no sentence about "other"
    // the records: each only when it is one
    const recs = [], reg = [...cnt.values()].filter(o => o.n > 1).sort((a, b) => b.n - a.n || newer(a.e, b.e) || a.e.name.localeCompare(b.e.name))[0];
    if (reg) recs.push({ k: 'The regular', v: reg.e.name, d: `${reg.n} visits this ${yr ? 'year' : 'month'}`, loc: reg.e.loc });
    // the visits oldest first (a day's in the order the spots were made), each with its spot's position if it has one
    const stops = vis.slice().sort((a, b) => -newer(a, b) || (madeAt(a.id) || 0) - (madeAt(b.id) || 0)).map(e => { const sp = own(A.state.spots, e.id); return { e, q: sp && typeof sp.lon === 'number' && typeof sp.lat === 'number' && isFinite(sp.lon) && isFinite(sp.lat) ? [sp.lon, sp.lat] : null }; });
    // the biggest day, one rule for the page, the story and the picture: the most spots; of several, the best rated in all, then the latest. None with fewer than two spots
    const sumOf = es => es.reduce((t, e) => t + e.rating, 0), big = [...byDay].sort((a, b) => b[1].length - a[1].length || sumOf(b[1]) - sumOf(a[1]) || (a[0] < b[0] ? 1 : -1))[0];
    const day = big && big[1].length > 1 ? { date: big[0], es: stops.filter(x => x.e.date === big[0]).map(x => x.e), at: stops.filter(x => x.e.date === big[0]).map(x => x.q), hoods: [...new Set(big[1].map(e => e.hood).filter(Boolean))] } : null;
    if (day) recs.push({ id: 'day', k: 'Biggest day', v: wday(day.date), d: dayWhere(day) });
    const run = weekends(days.map(date => ({ date }))); if (run > 1) recs.push({ k: 'Longest run', v: run + ' weekends', d: 'in a row with a day out' });
    const months = []; let peak = null;
    if (yr) {
      for (let m = 1; m <= 12; m++) { const k = p + '-' + pad(m); months.push({ k, d: days.filter(x => x.startsWith(k)).length, s: new Set(vis.filter(e => e.date.startsWith(k)).map(e => e.id)).size }); }
      const on = months.filter(m => m.d).sort((a, b) => b.d - a.d || b.s - a.s || (a.k < b.k ? 1 : -1)); peak = on.length === 1 || (on.length && (on[0].d > on[1].d || on[0].s > on[1].s)) ? on[0] : null; // months that tie have no busiest
      if (on.length > 1 && peak) recs.push({ k: 'Busiest month', v: mon(peak.k), d: `${plural(peak.d, 'day')} out` + (peak.s ? ', ' + plural(peak.s, 'spot') : '') });
    } else if (days.length > 1) { const ns = s.ents.filter(e => e.date === days[0]).map(e => e.name); recs.push({ k: 'First outing', v: wday(days[0]), d: ns.slice(0, 2).join(', ') + (ns.length > 2 ? ` and ${ns.length - 2} more` : '') }); }
    // the best-rated note (a spot has one note, not one per visit), the latest visited on a tie
    let q = null; for (const e of uniq) { const sp = own(A.state.spots, e.id), note = sp ? str(sp.note).trim() : ''; if (note && (!q || e.rating > q.e.rating)) q = { e, note: note.slice(0, 400), by: A.cleanName(sp.by) }; }
    // "25 of 38 in the City explored": the region most of the period's entries are in, and its places explored by the period's end (a
    // place explored with no date at all counts: it is explored, only not known when)
    const rc = new Map(); for (const e of s.ents) { const r = A.regionOf(e.hood); if (r) rc.set(r, (rc.get(r) || 0) + 1); }
    const r = ([...rc].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || [])[0], total = r ? own(A.REGION_N, r) | 0 : 0, rl = r && (own(AREA, r) || str((own(window.REGIONS, r) || {}).label)); let expl = null;
    if (total && rl) { let n = 0; for (const h of Object.keys(A.IDX)) { if (A.regionOf(h) !== r) continue; const f = s.first.get(h); if (f ? f <= end : A.explored(h)) n++; } expl = { n, total, left: total - n, text: `${n} of ${total} in ${rl} explored` }; }
    // the map: the visits each place took, and the spots' positions, oldest first
    const per = new Map(); for (const e of vis) if (e.hood) per.set(e.hood, (per.get(e.hood) || 0) + 1);
    const pts = stops.filter(x => x.q).map(x => x.q);
    return { p, yr, s, vis, days, uniq, rated, five, mixed, nmix, line, recs, months, peak, q, expl, per, pts, stops, day, now: new Set(s.hoods), before: new Set([...s.first].filter(([, d]) => d < p).map(([h]) => h)) };
  }
  // the sentence: only the parts that are not zero ("28 days out, 52 new spots and 23 new neighborhoods."); visits when no spot was new
  function ledeParts(R) {
    const s = R.s, o = [], add = (n, one, many, key) => { if (n) o.push([n, n === 1 ? one : many, key]); }; // key: what the number counts (the story's cover counts each up)
    add(R.days.length, 'day out', 'days out', 'days'); if (s.spots) add(s.spots, 'new spot', 'new spots', 'spots'); else add(s.visits, 'visit', 'visits', 'visits'); add(s.hoods.length, 'new neighborhood', 'new neighborhoods', 'hoods');
    return o;
  }
  const ledeHtml = parts => parts.map(([n, t], i) => `${i ? (i === parts.length - 1 ? ' and ' : ', ') : ''}<b>${n}</b> ${t}`).join('') + '.';

  // ---------- the recap's map: the page's, the story's and the picture's ----------
  // The places first explored in the period in the accent, deeper the more visits they took (pal.lo for one, pal.hi from five), the
  // places explored before it lightly tinted, a dot a spot visited and, in a month, the dashed line through them in order. Fitted to
  // the period's new places and spots; when those lie far apart, to the main cluster (within 30 km of the middle one), as a month's map
  const NIGHT = { water: '#0f1820', other: '#1b2733', land: '#243342', hot: '#e85a1f', lo: .5, hi: 1, before: '#4d3d37', seam: '#15202b', edge: '#ff8a55', coast: '#3a4c5e', route: '#fdfbf6', ring: '#15202b', dot: '#fdfbf6', flash: '#ffd0b0' }; // the story's dark cards: the same in both themes (flash: a place as it lights up on the cover)
  const PRINT = { water: '#c8d5dc', other: '#e3dccb', land: '#ebe5d6', hot: LIGHT.accent, lo: .36, hi: .86, before: mix(LIGHT.accent, '#ebe5d6', .16), seam: LIGHT.paper, edge: LIGHT.accent, coast: '#7d99ad', route: LIGHT.ink2, ring: LIGHT.paper, dot: LIGHT.ink }; // the picture: css/app.css :root, always light
  const themed = el => { const cs = getComputedStyle(el), v = n => cs.getPropertyValue(n).trim(); return { water: v('--water'), other: v('--land-other'), land: v('--land'), hot: v('--accent'), lo: .36, hi: .86, before: mix(v('--accent'), v('--land'), .14), seam: v('--paper'), edge: v('--accent'), coast: v('--coast'), route: v('--ink-2'), ring: v('--paper'), dot: v('--ink') }; }; // the page: the theme's own colours
  function mapFit(R) { // the box to show and the dots in it; null with nothing to fit
    if (!canMap()) return null;
    const g = geo(), box = q => [q[0], q[1], q[0], q[1]], P = R.pts.map(q => Geom.proj(q)).filter(q => isFinite(q[0]) && isFinite(q[1]));
    const all = P.map(q => ({ c: q, bb: box(q) })); for (const h of R.now) { const x = g.hoods.get(h); if (x) all.push({ c: [(x.bb[0] + x.bb[2]) / 2, (x.bb[1] + x.bb[3]) / 2], bb: x.bb }); }
    if (!all.length) return null;
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], mx = med(all.map(o => o.c[0])), my = med(all.map(o => o.c[1])), r = 30000 / Geom.UNIT_M, close = q => Math.hypot(q[0] - mx, q[1] - my) < r;
    let near = all.filter(o => close(o.c)); const none = !near.length; if (none) near = all; // none: two far ends and nothing near their middle; then all of it
    return { bb: near.reduce((b, o) => [Math.min(b[0], o.bb[0]), Math.min(b[1], o.bb[1]), Math.max(b[2], o.bb[2]), Math.max(b[3], o.bb[3])], near[0].bb.slice()), pts: none ? P : P.filter(close), ok: none ? () => true : close }; // ok: whether a projected point is one of pts
  }
  // drawn on c, Wc x Hc CSS px at dpr. o: ax (where across the middle of the fit sits, .5), mw and mh (the share of the width and the
  // height the fit may take), dot (a spot's radius), route (the dashed line). Returns false when there is nothing to draw
  const inSight = (k, cx, cy, Wc, Hc) => { const x0 = cx - Wc / 2 / k, x1 = cx + Wc / 2 / k, y0 = cy - Hc / 2 / k, y1 = cy + Hc / 2 / k; return [...geo().hoods].filter(([, h]) => h.bb[0] < x1 && h.bb[2] > x0 && h.bb[1] < y1 && h.bb[3] > y0); }; // the places a view shows
  function mapView(R, Wc, Hc, o = {}) { // the fit placed in Wc x Hc: k px a map unit, (cx, cy) the map point in the middle, seen the places in sight, f the fit
    const f = mapFit(R); if (!f) return null;
    const bb = f.bb, minW = 6000 / Geom.UNIT_M, bw = Wc * (o.mw || .86), bh = Hc * (o.mh || .82); // at least ~6 km across
    const k = Math.min(bw / Math.max(bb[2] - bb[0], minW), bh / Math.max(bb[3] - bb[1], minW * bh / bw)), cx = (bb[0] + bb[2]) / 2 + (.5 - (o.ax || .5)) * Wc / k, cy = (bb[1] + bb[3]) / 2;
    return { f, k, cx, cy, seen: inSight(k, cx, cy, Wc, Hc) };
  }
  function paintMap(c, Wc, Hc, dpr, R, pal, o = {}) {
    const v = mapView(R, Wc, Hc, o); if (!v) return false;
    const g = geo(), { f, k, cx, cy, seen } = v;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = pal.water; c.fillRect(0, 0, Wc, Hc);
    c.setTransform(k * dpr, 0, 0, k * dpr, (Wc / 2 - cx * k) * dpr, (Hc / 2 - cy * k) * dpr);
    c.fillStyle = pal.other; c.fill(g.other); c.fillStyle = pal.water; c.fill(g.water);
    for (const [name, h] of seen) { c.fillStyle = R.now.has(name) ? mix(pal.hot, pal.land, pal.lo + (pal.hi - pal.lo) * Math.min(1, ((R.per.get(name) || 1) - 1) / 4)) : R.before.has(name) ? pal.before : pal.land; c.fill(h.path); }
    c.lineWidth = (o.dot > 4 ? 2 : .9) / k; c.strokeStyle = pal.seam; for (const [, h] of seen) c.stroke(h.path);
    c.lineWidth = (o.dot > 4 ? 3 : 1.5) / k; c.strokeStyle = pal.edge; for (const [name, h] of seen) if (R.now.has(name)) c.stroke(h.path);
    c.lineWidth = (o.dot > 4 ? 2 : 1) / k; c.strokeStyle = pal.coast; c.stroke(g.coast);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = f.pts.map(([x, y]) => [(x - cx) * k + Wc / 2, (y - cy) * k + Hc / 2]), rad = o.dot || 2.7;
    if (o.route && S.length > 1) { c.setLineDash([3, 4]); c.lineWidth = 1.3; c.strokeStyle = pal.route; c.globalAlpha = .7; c.beginPath(); S.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    for (const q of S) { c.fillStyle = pal.ring; c.beginPath(); c.arc(q[0], q[1], rad * 1.55, 0, 7); c.fill(); c.fillStyle = pal.dot; c.beginPath(); c.arc(q[0], q[1], rad, 0, 7); c.fill(); }
    return true;
  }
  // a map canvas in the page or the story, at its size on screen (data-lk-pal="night": the story's dark cards)
  function drawOn(cv, R, o) {
    const Wc = cv.clientWidth, Hc = cv.clientHeight; if (!cv.isConnected || !Wc || !Hc) return;
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1)); cv.width = Math.round(Wc * dpr); cv.height = Math.round(Hc * dpr);
    paintMap(cv.getContext('2d'), Wc, Hc, dpr, R, cv.dataset.lkPal === 'night' ? NIGHT : themed(cv), o);
  }
  function retint() { if (tlRoot) A.panel.querySelectorAll('canvas[data-lk-drawn]').forEach(drawMap); remap(); } // the theme flipped: the maps on screen take the new colours
  function remap() { // the recap's own maps again: new colours, or a new size (they stretch with their page or card)
    const cv = recapR && A.state.view === 'recap' && A.panel.querySelector('canvas[data-lk-hero]'); if (cv) drawOn(cv, recapR, { route: !recapR.yr });
    if (sy) { stopPlay(true); sy.el.querySelectorAll('canvas.lk-symap').forEach(c => drawOn(c, sy.R, { mh: .88 })); playDay(sy.el.querySelector('.lk-syb'), sy.R, true); } // a map that was playing takes its end state
  }

  // ---------- the recap's page ----------
  // a print's picture: the kind's cover, and over it a photo of that visit's day (else the spot's cover photo) once its list is in
  const picOf = e => { const l = look(e); return `<span class="lk-pp" style="--c:${l.c}" aria-hidden="true"${photosOn() ? ` data-lk-th="${A.esc(e.owner)}" data-date="${e.date}"` : ''}><i>${l.e}</i></span>`; };
  const whereOf = e => [A.KINDS[e.kind].label, e.sub || e.hood].filter(Boolean).join(' · ');
  const noteOf = e => { const sp = own(A.state.spots, e.id); return sp ? str(sp.note).trim().slice(0, 200) : ''; };
  const starsHtml = e => `<em role="img" aria-label="${e.rating} of 5 stars">${stars(e.rating)}</em>`;
  const barsHtml = (R, tap) => { // the twelve months: days out as bars, the busiest in the accent; on the page a month with entries opens its recap
    const max = Math.max(1, ...R.months.map(m => m.d)), h = m => m.d ? `calc(10% + ${(m.d / max * 64).toFixed(1)}%)` : '3px';
    return R.months.map((m, i) => { const cls = (m === R.peak ? ' pk' : '') + (m.d ? '' : ' none'), body = `<b>${m.d || ''}</b><i style="height:${h(m)};--i:${i}"></i><span>${A.esc(dayOf(m.k + '-01', { month: 'narrow' }))}</span>`; return tap && m.d ? `<button type="button" class="lk-bm${cls}" data-lk-recap="${m.k}" aria-label="${A.esc(mon(m.k))}: ${plural(m.d, 'day')} out. Open its recap">${body}</button>` : `<span class="lk-bm${cls}" aria-hidden="true">${body}</span>`; }).join('');
  };
  const mixLabel = R => R.mixed.map(([k, n]) => `${cap(noun(k))} ${n}`).join(', ');
  const recHtml = r => { const body = `<small>${A.esc(r.k)}</small><b>${A.esc(r.v)}</b><span>${A.esc(r.d)}</span>`; return r.loc ? `<button type="button" class="lk-rec" data-lk-go='${A.attr(r.loc)}'>${body}</button>` : `<div class="lk-rec">${body}</div>`; };
  function renderRecap() {
    const P = A.panel, p = period, R = recap(p), s = R.s, yr = R.yr, name = periodName(p);
    A.setHead({ eyebrow: yr ? 'Recap · the year' : 'Recap · the month', title: A.esc(name), onBack: backFromRecap, tools: [] });
    recapOwners = photosOn() ? new Set(ownersOf(s.ents)) : null; recapR = R;
    if (hold) { if (io) { io.disconnect(); io = null; } recapOwners = null; P.innerHTML = '<div class="lk-rc"></div>'; return; } // its story is opening over it: the page waits (closeStory draws it)
    if (!s.ents.length) { if (io) { io.disconnect(); io = null; } P.innerHTML = `<p class="empty lk-empty">Nothing with a date in ${A.esc(name)}.</p>`; return; }
    const stamp = yr ? name : dayOf(p + '-01', { month: 'short' }) + ' ' + p.slice(0, 4), when = yr ? 'year' : 'month';
    const sub = [s.visits && plural(s.visits, 'visit'), s.places && plural(s.places, 'place walked', 'places walked'), recapOwners && `<span data-lk-phn>${phText(recapOwners, p)}</span>`, R.expl && A.esc(R.expl.text)].filter(Boolean).join(' · ');
    const favsHtml = l => l.map(e => { const n = noteOf(e); return `<button type="button" class="lk-fav" data-lk-go='${A.attr(e.loc)}'>${picOf(e)}<b>${A.esc(e.name)}</b><span>${A.esc(whereOf(e))}</span>${starsHtml(e)}${n ? `<q>${A.esc(n)}</q>` : ''}</button>`; }).join('');
    const favs = R.rated.slice(0, 6);
    P.innerHTML = `<div class="lk-rc">
      ${mapFit(R) ? `<div class="lk-hero"><canvas data-lk-hero aria-hidden="true"></canvas><span class="lk-stamp">Recap ${A.esc(stamp)}</span><p class="lk-key" aria-hidden="true"><span><i class="k1"></i>New this ${when}</span><span><i class="k2"></i>Been before</span><span><i class="k3"></i>A spot</span></p></div>` : ''}
      <p class="lk-lede">${ledeHtml(ledeParts(R))}</p>
      ${sub ? `<p class="lk-sub">${sub}</p>` : ''}
      ${yr && R.days.length ? `<h3>Month by month</h3><div class="lk-bars" role="group" aria-label="Days out in each month of ${A.esc(name)}">${barsHtml(R, true)}</div><p class="lk-cap">Days out each month. Tap a month for its own recap.</p>` : ''}
      ${favs.length ? `<h3>${R.five ? 'Favorites' : 'Top rated'}${R.five ? ` <span class="n">${R.five} five-star ${R.five === 1 ? 'spot' : 'spots'}</span>` : ''}</h3><div class="lk-favs" data-lk-favs="${A.esc(favs.map(e => e.id).join(' '))}">${favsHtml(favs)}</div>` : ''}
      ${R.nmix > 1 ? `<h3>Your mix</h3>${R.line ? `<p class="lk-mixl">${A.esc(R.line)}</p>` : ''}<div class="lk-mixb" role="img" aria-label="${A.esc(mixLabel(R))}">${R.mixed.map(([k, n]) => `<i style="flex:${n};background:${A.KINDS[k].c}"></i>`).join('')}</div><div class="lk-mixk" aria-hidden="true">${R.mixed.map(([k, n]) => `<span><i style="background:${A.KINDS[k].c}"></i>${A.KINDS[k].e} ${cap(noun(k))} <b>${n}</b></span>`).join('')}</div>` : ''}
      ${R.recs.length ? `<h3>For the record</h3><div class="lk-recs">${R.recs.map(recHtml).join('')}</div>` : ''}
      ${R.q ? `<div class="lk-rcq">${quoteHtml(R.q, true)}</div>` : ''}
      ${s.hoods.length ? `<h3>New neighborhoods <span class="n">${s.hoods.length}</span></h3><div class="lk-flags lk-news">${s.hoods.map(h => `<button type="button" class="lk-flag" data-lk-go='${A.attr({ hood: h })}'><span class="lk-stamp">${A.esc(hoodShort(h))}</span></button>`).join('')}</div>` : ''}
      <div class="lk-take"><span class="lk-pv" data-lk-pv aria-hidden="true"></span><div><b>Take it with you</b><span>The ${when} as a picture, ready for a message or a story.</span><div class="actions lk-share"><button type="button" class="btn primary" data-lk="share">Share as image</button>${yr ? `<button type="button" class="btn" data-lk="story">Play the year</button>` : ''}</div></div></div>
      <div class="lk-out" id="lk-out" hidden></div>
    </div>`;
    const cv = P.querySelector('canvas[data-lk-hero]'); if (cv) drawOn(cv, R, { route: !yr });
    lazy(P);
    prepare(p); shareBtn(); // the image first (its lists go out first), then every list for the count; with the count complete the image is drawn again
    if (recapOwners) Promise.all([...recapOwners].map(listOf)).then(() => {
      if (period !== p || A.state.view !== 'recap') return;
      const now = recap(p), six = now.rated.slice(0, 6), box = P.querySelector('[data-lk-favs]'), ids = six.map(e => e.id).join(' '); recapR = now; // every photo list is in: the photos have their say in the order
      if (box && box.dataset.lkFavs !== ids) { box.dataset.lkFavs = ids; box.innerHTML = favsHtml(six); lazy(P); }
      prepare(p); shareBtn();
    });
  }
  let tlY = 0; // where the timeline was scrolled to when a recap opened
  // from the timeline, or the year card on the first screen (then Back goes to the timeline's top); a month opened from its year's page keeps that page to go back to
  function openRecap(p) {
    const up = A.state.view === 'recap' && period && period.length === 4 && p.length === 7 && p.startsWith(period); pin.clear(); // a recap opened: its best spots are ranked afresh
    if (up) upTo = { p: period, y: A.panel.scrollTop }; else { upTo = null; tlY = A.state.view === 'timeline' ? A.panel.scrollTop : 0; }
    period = p; A.go(A.state.loc, { view: 'recap', fly: false, replace: true, sheet: A.isPhone() ? 'full' : undefined }); A.panel.scrollTop = 0;
  }
  function backToTimeline() { const y = tlY; upTo = null; A.go(A.state.loc, { view: 'timeline', fly: false, replace: true }); requestAnimationFrame(() => { A.panel.scrollTop = y; }); }
  function backFromRecap() { // a month opened from its year: that year's page, where it was; else the timeline
    if (!upTo) { backToTimeline(); return; }
    const u = upTo; upTo = null; period = u.p; A.go(A.state.loc, { view: 'recap', fly: false, replace: true }); A.panel.scrollTop = u.y; requestAnimationFrame(() => { A.panel.scrollTop = u.y; });
  }

  // ---------- the year as a story ----------
  // The year's recap again, a card at a time over the whole screen: the cover (its map plays the year), the new ground, the mix, the
  // best spots, the day to remember, the two of you, the records, the year in photos, the best note, the picture to share. A card
  // with nothing to say is left out. It never moves on by itself: a tap on the right two
  // thirds (or the arrow keys, or its buttons) goes on, the left third goes back, Escape or its Close button closes it onto the year's page. It adds no entry to the history: Back leaves it and the page under it, as Back leaves the recap's page
  let sy = null; // the open story: { el, R, p, cards, i, back: the control that opened it }
  // The year card on a phone opens the year's page and its story in one tap. The page's own work (its map, its photo lists, the picture
  // to share) would land on the cover as it plays, and the story hides the page anyway: so the page is left empty until the story closes
  let hold = false;
  const X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', GO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const hasPhoto = e => { const l = known.get(e.owner); return !!(l && l.some(x => x.t)); };
  const printHtml = (e, i) => `<figure class="lk-print p${i}">${picOf(e)}<figcaption><b>${A.esc(e.name)}</b><span>${A.esc(whereOf(e))}</span>${starsHtml(e)}</figcaption></figure>`;
  const reduced = () => window.Motion ? Motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the two of you: only when the year's new spots carry exactly two names. For each: the new spots they added, the average rating of
  // the rated ones among them (the log keeps one rating a spot, not one a person: these are "Sam's finds", not Sam's ratings), the
  // new neighborhoods that carry their name as the one who explored them, and their best-rated find (one with a photo first, then the better placed among the period's best)
  function duoOf(R) {
    const at = new Map(R.rated.map((e, i) => [e.id, i])), who = new Map(), pick = (e, b) => !b || e.rating > b.rating || (e.rating === b.rating && (hasPhoto(e) - hasPhoto(b) || at.get(b.id) - at.get(e.id)) > 0); // of equal stars: one with a photo, then the better placed among the period's best (rated)
    const low = s => str(s).toLowerCase(); // one person, however the name was typed (the app compares names without case)
    for (const { e } of R.stops) { if (e.n || !e.by) continue; let o = who.get(low(e.by)); if (!o) who.set(low(e.by), o = { name: e.by, spots: 0, rated: 0, sum: 0, hoods: 0, best: null }); o.spots++; if (e.rating > 0) { o.rated++; o.sum += e.rating; if (pick(e, o.best)) o.best = e; } }
    if (who.size !== 2) return null;
    for (const h of R.s.hoods) { const o = who.get(low(R.s.placeBy.get(h))); if (o) o.hoods++; }
    return [...who.values()].sort((a, b) => b.spots - a.spots || a.name.localeCompare(b.name));
  }
  // the year's photos, oldest first: those taken (else added) in the year on the year's spots and places, from the lists known so far
  function yearPhotos(R) {
    if (!photosOn()) return []; const out = [];
    for (const o of ownersOf(R.s.ents)) for (const x of known.get(o) || []) { const day = photoDay(x) || ''; if (x.t && day.startsWith(R.p)) out.push({ t: x.t, day, id: str(x.id) }); }
    return out.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }
  function wallIn(body, show) { // each photo is decoded before it goes into its box (the boxes are the grid's, so nothing moves when one lands)
    body.querySelectorAll('.lk-wall figure').forEach((f, i) => { const x = show[i]; if (!x) return; const img = new Image(), put = () => { if (f.isConnected) f.prepend(img); }; img.alt = ''; img.decoding = 'async'; img.src = x.t; if (img.decode) img.decode().then(put, () => {}); else img.onload = put; });
  }
  function storyCards(R) { // a card: { id, pal (its colours), html, enter (what it plays once it is on screen) }
    const s = R.s, name = A.esc(periodName(R.p)), parts = ledeParts(R), map = !!mapFit(R), out = [], add = (id, pal, html, enter) => out.push({ id, pal, html, enter });
    // the cover: the camera flies the year over its map and its numbers count along (flyYear), so a screen reader gets the sentence once, still
    add('cover', 'night', `<p class="lk-syeb">Your year on the map</p><h2 class="lk-syyr">${name}</h2>${map ? `<div class="lk-syplay"><canvas class="lk-symap" data-lk-pal="night" data-lk-play aria-hidden="true"></canvas><span class="lk-symon" aria-hidden="true"></span></div><div class="lk-syrule" aria-hidden="true">${R.months.map(m => `<i class="on">${A.esc(dayOf(m.k + '-01', { month: 'narrow' }))}</i>`).join('')}</div>` : ''}<p class="sr">${parts.map(([n, t]) => `${n} ${t}.`).join(' ')}</p><p class="lk-syld" aria-hidden="true">${parts.map(([n, t, k]) => `<b data-lk-n="${k}">${n}</b> ${t}.`).join(' ')}</p>`, map ? b => flyYear(b, R) : null);
    if (s.hoods.length) add('ground', 'paper', `<p class="lk-syeb">New ground</p><h2 class="lk-sybig"><b>${s.hoods.length}</b><span>new<br>${s.hoods.length === 1 ? 'neighborhood' : 'neighborhoods'}</span></h2>${map ? `<canvas class="lk-symap framed" data-lk-pal="paper" aria-hidden="true"></canvas>` : ''}${R.expl ? `<div class="lk-syprog"><div class="bar" aria-hidden="true"><i style="width:${(R.expl.n / R.expl.total * 100).toFixed(0)}%"></i></div><p><b>${R.expl.n} of ${R.expl.total}</b>${A.esc(R.expl.text.slice(String(R.expl.n + ' of ' + R.expl.total).length))}.${R.expl.left ? ` ${R.expl.left} to go.` : ''}</p></div>` : ''}<div class="lk-systamps">${s.hoods.slice(0, 5).map(h => `<span class="lk-stamp">${A.esc(hoodShort(h))}</span>`).join('')}${s.hoods.length > 5 ? `<small>+${s.hoods.length - 5} more</small>` : ''}</div>`);
    if (R.nmix > 1) { const max = R.mixed[0][1]; add('mix', 'hot', `<p class="lk-syeb">Your kind of year</p><h2 class="lk-syh2">${A.esc(R.line || plural(R.nmix, 'spot') + ', by kind.')}</h2><div class="lk-symix"><div>${R.mixed.slice(0, 7).map(([k, n], i) => `<p><i aria-hidden="true">${A.KINDS[k].e}</i><span>${cap(noun(k))}</span><u style="width:${(n / max * 100).toFixed(0)}%;--i:${i}"><b>${n}</b></u></p>`).join('')}</div></div><p class="lk-syfoot">${[s.spots && plural(s.spots, 'new spot'), s.visits && plural(s.visits, 'visit') + ' in all'].filter(Boolean).join(', ')}.</p>`); }
    if (R.rated.length) { const pool = R.five ? R.rated.filter(e => e.rating === 5) : R.rated, pick = pool.filter(hasPhoto).concat(pool.filter(e => !hasPhoto(e))).slice(0, 3); add('five', 'sand', `<p class="lk-syeb">${R.five ? 'The five-stars' : 'Top rated'}</p><h2 class="lk-syh2">${R.five ? `<b>${R.five}</b> ${R.five === 1 ? 'spot' : 'spots'} got all five.` : 'The best of the year.'}</h2><div class="lk-syprints n${pick.length}">${pick.map(printHtml).join('')}</div>`); } // the spots whose photo is known to be there first
    // the day to remember: the biggest day as a route (playDay), then its spots in the order they were made
    if (R.day) { const d = R.day, es = d.es.slice(0, 4), mapped = canMap() && d.at.some(Boolean);
      add('day', 'paper', `<p class="lk-syeb">The day to remember</p><h2 class="lk-syh2 lk-sydayh">${A.esc(dayOf(d.date, { weekday: 'long' }))},<br><b>${A.esc(dayOf(d.date, { month: 'long', day: 'numeric' }))}</b></h2><p class="lk-sydays">${A.esc(dayWhere(d))}</p>${mapped ? `<canvas class="lk-sydaymap" aria-hidden="true"></canvas>` : ''}<ol class="lk-stops">${es.map((e, i) => { const n = noteOf(e); return `<li style="--i:${i}"><span class="n" aria-hidden="true">${i + 1}</span>${picOf(e)}<div><b>${A.esc(e.name)}</b><span>${A.esc(whereOf(e))}${e.rating ? ' · ' + starsHtml(e) : ''}</span>${n ? `<q>${A.esc(n)}</q>` : ''}</div></li>`; }).join('')}</ol>${d.es.length > 4 ? `<p class="lk-symore">and ${d.es.length - 4} more</p>` : ''}`, mapped ? b => playDay(b, R) : null); }
    const duo = duoOf(R);
    if (duo) { const [a, b] = duo, avg = o => (o.sum / o.rated).toFixed(1), one = n => A.esc([...n][0].toUpperCase()), lead = (x, y, more, even) => x === y ? even : more(A.esc((x > y ? a : b).name));
      const split = (x, y) => `<div class="lk-split"><i class="a" style="flex:${Math.max(x, .0001)}"><span>${A.esc(a.name)}</span><b>${x}</b></i><i class="b" style="flex:${Math.max(y, .0001)}"><b>${y}</b><span>${A.esc(b.name)}</span></i></div>`;
      const rows = [['New spots found', split(a.spots, b.spots), lead(a.spots, b.spots, n => `${n} spotted the most.`, 'Dead even.')]];
      if (a.rated && b.rated) rows.push(['How their finds rated', `<div class="lk-avg">${[a, b].map(o => `<span><b>${avg(o)}</b><em aria-hidden="true">★</em> ${A.esc(o.name)}’s finds</span>`).join('')}</div>`, lead(+avg(a), +avg(b), n => `${n}’s finds rated highest.`, 'Rated the same, to the decimal.')]);
      if (a.hoods + b.hoods) rows.push(['First into a new neighborhood', split(a.hoods, b.hoods), lead(a.hoods, b.hoods, n => `${n} led the way more often.`, 'Shared evenly.')]);
      const finds = a.best && b.best ? `<div class="lk-finds" style="--i:${rows.length}">${[a, b].map(o => `<figure class="lk-print">${picOf(o.best)}<figcaption><small>${A.esc(o.name)}’s find of the year</small><b>${A.esc(o.best.name)}</b>${starsHtml(o.best)}</figcaption></figure>`).join('')}</div>` : '';
      add('two', 'night', `<p class="lk-syeb">The two of you</p><div class="lk-duo" aria-hidden="true"><span class="a">${one(a.name)}</span><span class="b">${one(b.name)}</span></div><h2 class="lk-syh2">${A.esc(a.name)} &amp; ${A.esc(b.name)}</h2><div class="lk-duor">${rows.map((r, i) => `<div style="--i:${i}"><small>${r[0]}</small>${r[1]}<p>${r[2]}</p></div>`).join('')}</div>${finds}<p class="lk-syfoot lk-syend">${plural(R.days.length, 'day out', 'days out')} between you.</p>`); }
    const recs = R.recs.filter(r => r.id !== 'day'); // the biggest day has its own card
    if (recs.length) add('records', 'night', `<p class="lk-syeb">For the record</p><div class="lk-syrecs">${recs.map((r, i) => `<div style="--i:${i}"><small>${A.esc(r.k)}</small><b>${A.esc(r.v)}</b><span>${A.esc(r.d)}</span></div>`).join('')}</div><div class="lk-sybars" aria-hidden="true">${barsHtml(R, false)}</div><p class="lk-sycap" aria-hidden="true">Days out, month by month</p>`);
    // the year in photos: four or more, at most 18 (12 on a short screen), spread over the year, across the rows in date order
    const ph = yearPhotos(R);
    if (ph.length >= 4) { const n = Math.min(window.innerHeight < 740 ? 12 : 18, ph.length), show = Array.from({ length: n }, (x, i) => ph[Math.floor(i * ph.length / n)]), cols = n <= 4 ? 2 : 3, rest = n % cols, months = new Set(ph.map(x => x.day.slice(0, 7))); let lastM = '';
      add('wall', 'night', `<p class="lk-syeb">The year in photos</p><h2 class="lk-syh2"><b>${ph.length}</b> photos, ${plural(months.size, 'month')}.</h2><div class="lk-wall c${cols}" aria-hidden="true">${show.map((x, i) => { const m = x.day.slice(0, 7), chip = m !== lastM ? `<span>${A.esc(mon3(m))}</span>` : ''; lastM = m; return `<figure style="--i:${i}${rest && i === n - 1 ? `;grid-column:span ${cols - rest + 1}` : ''}">${chip}</figure>`; }).join('')}</div>${ph.length > n ? `<p class="lk-syfoot lk-syend">and ${ph.length - n} more</p>` : ''}`, b => wallIn(b, show)); }
    if (R.q) add('quote', 'paper', `<p class="lk-syeb">In your words</p><blockquote class="lk-syq${R.q.note.length > 110 ? ' long' : ''}"><p>${A.esc(R.q.note)}</p><cite>${R.q.e.rating ? starsHtml(R.q.e) + ' ' : ''}${A.esc(R.q.e.name)} · ${A.esc(short(R.q.e.date))}</cite></blockquote><div class="lk-syqp"><figure class="lk-print">${picOf(R.q.e)}</figure></div>`);
    add('share', 'sand', `<p class="lk-syeb">That was ${name}</p><div class="lk-sypic"><span data-lk-pv data-lk-alt="The recap of ${name} as a picture"></span></div><div class="lk-out" data-lk-slim hidden></div><div class="lk-syacts"><button type="button" class="btn primary" data-lk="share">Share as image</button><button type="button" class="btn" data-sy="again">Watch again</button></div><button type="button" class="lk-sylink" data-sy="days">See it day by day <span aria-hidden="true">›</span></button>`);
    return out;
  }
  function openStory(p, back) {
    if (sy || !p || p.length !== 4 || period !== p) return; const t0 = pnow(), pre = tapAt && t0 - tapAt < 2000 ? t0 - tapAt : 0; tapAt = 0; const R = recap(p); if (!R.s.ents.length) return;
    const name = A.esc(periodName(p)), el = document.createElement('div'); el.className = 'lk-sy'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', periodName(p) + ' recap');
    el.innerHTML = `<div class="lk-syc" tabindex="-1"><div class="lk-syt" aria-hidden="true"></div><div class="lk-syh"><b>Seven by Seven<em>.</em></b><span>${name} recap</span><button type="button" data-sy="close" aria-label="Close the recap">${X_SVG}</button></div><div class="lk-syb" aria-live="polite"></div><div class="lk-syn"><button type="button" data-sy="prev" aria-label="Previous card">${GO_SVG}</button><span class="lk-syno"></span><button type="button" data-sy="next" aria-label="Next card"><span></span>${GO_SVG}</button></div></div>`;
    document.body.appendChild(el); const app = document.getElementById('app'); if (app) app.inert = true; // the app under it: out of the tab order and of a screen reader's reach
    const me = sy = { el, R, p, cards: storyCards(R), i: 0, back: back && back.isConnected ? back : null, need: photosOn() && ownersOf(R.s.ents).some(o => !known.has(o)) }; // need: its cards are made without some photo list
    delete PFS.cover; delete PFS.day; flyErr = ''; me.pf = { pre, open: 0, first: 0 }; requestAnimationFrame(() => requestAnimationFrame(() => { me.pf.first = pnow() - t0; })); // (pfShow; asked for before the first card, so the cover's map is not in it)
    el.addEventListener('click', syClick); showCard(0); el.firstChild.focus({ preventScroll: true });
    me.pf.open = pnow() - t0;
    if (A.mapHold) A.mapHold(true); // the 3D map draws nothing and builds nothing while the story has the screen (closeStory lets it go); last, so a story that failed to open holds nothing
    me.tm = setTimeout(syLists, 12000); // the photo lists the later cards use: once the cover has played (flyYear), with the second card (showCard), or by this timer at the latest; not on top of the play
  }
  function marks() { // the bars along the top, the count and the two arrows, for the card on show
    const el = sy.el, i = sy.i, n = sy.cards.length, q = s => el.querySelector(s);
    q('.lk-syt').innerHTML = sy.cards.map((x, j) => `<i${j <= i ? ' class="on"' : ''}></i>`).join(''); q('.lk-syno').textContent = `${i + 1} of ${n}`;
    const prev = q('[data-sy="prev"]'), next = q('[data-sy="next"]'); prev.disabled = !i; next.disabled = i === n - 1; next.firstChild.textContent = i ? '' : 'Tap to start';
    if ((prev.disabled && document.activeElement === prev) || (next.disabled && document.activeElement === next) || !el.contains(document.activeElement)) el.firstChild.focus({ preventScroll: true }); // a button that just went, or one on the card before: the focus stays in the story
  }
  function showCard(i) {
    if (!sy) return; i = Math.max(0, Math.min(sy.cards.length - 1, i)); if (i === sy.i && sy.drawn) return; stopPlay(); sy.i = i; sy.drawn = true; // a tap past either end draws nothing again (the last card may be showing how to save the picture)
    const el = sy.el, card = sy.cards[i], body = el.querySelector('.lk-syb'), pf = el.querySelector('.lk-pf'); if (pf) pf.remove();
    el.firstChild.className = 'lk-syc ' + card.pal; body.innerHTML = card.html; sy.html = card.html; marks();
    body.querySelectorAll('canvas.lk-symap:not([data-lk-play])').forEach(cv => drawOn(cv, sy.R, { mh: .88 }));
    body.querySelectorAll('[data-lk-th]').forEach(t => listOf(t.dataset.lkTh).then(l => addImg(t, thumbFrom(l, t.dataset.date))));
    if (card.enter) card.enter(body);
    if (i) syLists();
    if (body.querySelector('[data-lk-pv]')) { prepare(sy.p); shareBtn(); }
  }
  function syLists() {
    const me = sy; if (!me || me.asked) return; me.asked = true; clearTimeout(me.tm);
    if (me.need) Promise.all(ownersOf(me.R.s.ents).map(listOf)).then(() => { // (the page may have fetched them meanwhile: the cards are made again all the same)
      if (sy !== me) return; me.R = recap(me.p); reCard(); const cur = me.cards[me.i];
      if (cur.id === 'five' && cur.html !== me.html) { me.drawn = false; showCard(me.i); } // the best spots on show were picked without the photos: the card again
      if (me.el.querySelector('[data-lk-pv]')) { prepare(me.p); shareBtn(); } // the picture on the last card: with the order the photos give
    });
  }
  function reCard() { // every photo list is in: the cards again (the photos may add their card, a print may change its spot), the one on show left as it is
    if (!sy) return; const cur = sy.cards[sy.i], next = storyCards(sy.R), at = next.findIndex(c => c.id === cur.id); if (at < 0) return;
    sy.cards = next; sy.i = at; marks(); // (the card on show keeps what is drawn: showCard draws only on a change of card)
  }
  function closeStory() {
    if (!sy) return; stopPlay(); clearTimeout(sy.tm); const back = sy.back; sy.el.remove(); sy = null; const app = document.getElementById('app'); if (app) app.inert = false; if (A.mapHold) A.mapHold(false);
    if (hold) { hold = false; if (shown === 'recap' && period) renderRecap(); } // the page that waited under it
    const to = back && back.isConnected ? back : A.panel.querySelector('[data-lk="story"]'); if (to) to.focus({ preventScroll: true });
  }

  // ---------- the story's two maps that move ----------
  // Smooth before all else. A map's ground is drawn once, off screen; a frame copies that picture and draws only what is moving, reads
  // nothing from the page, and writes to it only when a month or a number changes. One requestAnimationFrame loop at a time (play),
  // gone when it has drawn its last frame, the card changes or the story closes. Both canvases are 2 px a CSS px, whatever the screen
  const PLAY = 3600, FLASH = 760, RISE = .34, DROP = 300, DEEP = 110; // the year in ms; a place's lighting up, and the share of it spent rising to its glow; a dot's drop; how fast a place's colour follows its visits (ms to cover about two thirds of the way)
  const backOut = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }, easeOut = t => 1 - Math.pow(1 - t, 3), smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  let play = null; // { raf, end(still) }
  function stopPlay(still) { const p = play; if (!p) return; play = null; cancelAnimationFrame(p.raf); p.end(!!still); } // still: the card stays (a resize, the theme), so it takes its end state
  // frame(ms played) returns false once it has drawn its last. The play has its own clock, which a frame moves on by the time since the
  // frame before and never by more than STEP: when the page stalls (the 3D map still drawing under the story, a slow phone) the
  // picture waits where it was and goes on from there, so nothing of it passes unseen.
  // The clock starts once two frames in a row came in time (the tap's own work is over), or after WAIT ms at the latest
  const STEP = 34, WAIT = 900;
  // What a play cost on this device, kept as numbers only and shown by three quick taps on the story's top line (pfShow): the gaps
  // between frames, the time this file's own code took in each, a timer's heartbeat (in a long gap: was the main thread held, or
  // only the screen late), and what else went on meanwhile. It is there to find why a phone lags, and is no part of the recap
  const pnow = () => performance.now(), PFS = {}, PFV = 'recap15'; let PR = null, pfKind = '', pfSetup = 0, pfNote = '', flyErr = '', tapAt = 0, pfTaps = 0, pfTapT = 0;
  const pfq = (a, q) => { if (!a.length) return 0; const l = a.slice().sort((x, y) => x - y); return l[Math.min(l.length - 1, Math.floor(l.length * q))]; }, r1 = x => Math.round(x * 10) / 10;
  function pfEnd(r, how) {
    if (r.done) return; r.done = true; if (PR === r) PR = null;
    const pl = r.f.filter(x => x.go), w = r.f.filter(x => !x.go), g = pl.map(x => x.gap), o = r.own.slice(0, 3000); if (!pl.length && w.length) r.wait = w[w.length - 1].t - (w[0].t - w[0].gap); const sum = a => a.reduce((x, y) => x + y, 0);
    const stall = x => { let m = 0, prev = x.t - x.gap; for (const h of r.hb) { if (h <= prev) continue; if (h > x.t) break; m = Math.max(m, h - prev); prev = h; } return Math.max(m, x.t - prev); }; // the longest the timer went unheard inside a gap
    const worst = l => l.filter(x => x.gap > 34).sort((a, b) => b.gap - a.gap).slice(0, 4).map(x => `${Math.round(x.gap)}@${r1(x.ms / 1000)}s(own before ${r1(x.own)} timer ${Math.round(stall(x))})`).join(' ');
    if (PFS[r.kind]) return; PFS[r.kind] = [`${r.kind} (its first play): ${how}; clock ${r1((pl.length ? pl[pl.length - 1].ms : 0) / 1000)}s in ${r1((pl.length ? pl[pl.length - 1].t - pl[0].t : 0) / 1000)}s real; ${pl.length} frames; waited ${Math.round(r.wait)}ms (${w.length} frames, max gap ${Math.round(Math.max(0, ...w.map(x => x.gap)))})`,
      `gaps ms: med ${r1(pfq(g, .5))} p95 ${r1(pfq(g, .95))} max ${Math.round(Math.max(0, ...g))}; over 34: ${g.filter(x => x > 34).length}, over 50: ${g.filter(x => x > 50).length}, over 100: ${g.filter(x => x > 100).length}`,
      `own ms a frame: med ${r1(pfq(o, .5))} max ${r1(Math.max(0, ...o))} sum ${Math.round(sum(o))} (state ${Math.round(r.patch)} draw ${Math.round(r.draw)} text ${Math.round(r.text)}); every shape drawn once in ${Math.round(r.setup)}`,
      `worst: ${worst(pl) || 'none over 34'}`, `worst while waiting: ${worst(w) || 'none over 34'}`, `meanwhile: photo lists ${r.heard}, app renders ${r.views}, resizes ${r.resize}`, r.drawn ? `drawing: ${r.drawn} frames drawn, ${r1(r.stamps / r.drawn)} pictures stamped in each, no shape drawn` : '', r.note ? `map: ${r.m1 < 0 ? 'never moves' : `first moves at ${r1(r.m1 / 1000)}s, longest still ${r1(Math.max(r.still, how === 'ran to its end' ? PLAY - r.m0 : 0) / 1000)}s`}; ${r.note}` : ''].filter(Boolean).join('\n');
  }
  function pfShow() {
    if (!sy) return; const old = sy.el.querySelector('.lk-pf'); if (old) { old.remove(); return; }
    const cv = sy.el.querySelector('canvas'), ua = navigator.userAgent, dev = (/iPhone|iPad|Android|Macintosh|Windows|Linux/.exec(ua) || ['?'])[0], ver = (/Version\/([\d.]+)|Chrome\/([\d.]+)/.exec(ua) || []).slice(1).find(Boolean) || '';
    const env = `${dev} ${ver}; dpr ${window.devicePixelRatio}; ${innerWidth}x${innerHeight}; canvas ${cv ? cv.width + 'x' + cv.height : 'none'}; 3D map ${A.mapIs3d ? (A.mapIs3d() ? 'on' : 'off') : '?'}; motion ${reduced() ? 'reduced' : 'full'}; ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'home-screen app' : 'browser tab'}; photos ${photosOn() ? known.size + ' lists' : 'off'}`;
    const o = sy.pf || {}, pre = document.createElement('pre'); pre.className = 'lk-pf';
    pre.style.cssText = 'position:absolute;left:10px;right:10px;bottom:64px;z-index:9;margin:0;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,.88);color:#fff;font:10.5px/1.4 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word;text-align:left;-webkit-user-select:text;user-select:text';
    pre.textContent = [`Seven by Seven story timing (${PFV})`, env, `tap to story ${Math.round((o.pre || 0) + (o.open || 0))}ms (page ${Math.round(o.pre || 0)}, story ${Math.round(o.open || 0)}); on screen after ${Math.round(o.first || 0)}ms`, PR ? 'a play is still running: tap three times again once it has ended' : '', flyErr ? `the flight could not be set up (${flyErr}): the earlier play ran` : '', PFS.cover || 'cover: no play recorded', PFS.day || ''].filter(Boolean).join('\n');
    sy.el.firstChild.appendChild(pre);
  }
  function runPlay(frame, end) {
    const r = PR = { kind: pfKind || 'play', f: [], hb: [], own: [], wait: 0, patch: 0, draw: 0, text: 0, setup: pfSetup, heard: 0, views: 0, resize: 0, m0: 0, m1: -1, still: 0, note: pfNote, drawn: 0, stamps: 0 }; pfKind = ''; pfSetup = 0; pfNote = '';
    const p = play = { raf: 0, end: (cut, done) => { pfEnd(r, done ? 'ran to its end' : cut ? 'cut to its end' : 'stopped'); end(cut, done); } }; let last = 0, ms = 0, n = 0, calm = 0, go = false, t1 = 0, own = 0;
    const beat = () => { if (play !== p) return; if (r.hb.length < 4000) r.hb.push(pnow()); setTimeout(beat, 8); }; beat();
    const tick = now => {
      if (play !== p) return; if (!t1) t1 = now; const gap = Math.max(0, now - last), a = pnow(), was = go; // (was: the frame that ends the wait is still of the wait)
      if (go) ms += Math.min(STEP, gap); else if (n > 1 && ((calm = gap <= STEP ? calm + 1 : 0) > 1 || now - t1 > WAIT)) { go = true; r.wait = now - t1; }
      n++; const first = !last; last = now; const more = frame(ms); if (!first && r.f.length < 3000) r.f.push({ t: now, gap, own, ms, go: was }); own = pnow() - a; r.own.push(own); // (own: of the frame before, whose work this gap holds)
      if (more === false) { play = null; p.end(false, true); } else p.raf = requestAnimationFrame(tick);
    };
    p.raf = requestAnimationFrame(tick);
  }
  function soon(fn, end) { const p = play = { raf: 0, end }; p.raf = requestAnimationFrame(() => { p.raf = requestAnimationFrame(() => { if (play !== p) return; play = null; fn(); }); }); } // fn two frames on, unless the play is stopped first (then end, as runPlay's)
  const layerOf = (W, H) => { const x = document.createElement('canvas'); x.width = W; x.height = H; return x; };
  // The cover: the months tick by in PLAY ms, each place lights up on the day it was first explored (a flash that settles), each visit
  // drops a dot and deepens its place, and the sentence's numbers count along. Every shape is drawn once, before the play: `base` (the
  // ground and each place at rest), `coast`, and three small pictures of each new place. A frame stamps those pictures and draws the
  // dots that are dropping, nothing else; stamped at full strength they make the still map (paintMap), which is what the last frame is
  function playYear(body, R) {
    const cv = body.querySelector('canvas.lk-symap'); if (!cv) return;
    const Wc = cv.clientWidth, Hc = cv.clientHeight, v = Wc && Hc && !reduced() ? mapView(R, Wc, Hc, { mh: .88 }) : null; if (!v) { drawOn(cv, R, { mh: .88 }); syLists(); return; }
    const y = +R.p, y0 = Date.UTC(y, 0, 1), span = Date.UTC(y + 1, 0, 1) - y0, cal = d => Math.max(0, Math.min(1, (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) || 1) - y0) / span)); // a date as its share of the year
    // A date's place in the play. By the calendar alone a year whose days out fall in a few months stands still through the empty
    // ones and then does everything at once (logged from October: nothing for three quarters of the play). So the days out are
    // spread evenly, EVEN of the way: each takes the same share of the play, and the empty months run by quickly between them
    const EVEN = .93, ks = [0, ...[...new Set(R.days.map(cal))].filter(f => f > 0).sort((p, q) => p - q), 1]; // (a day out on the first of January is the 0 the list starts with)
    const fr = d => { const f = cal(d); let i = 1; while (i < ks.length - 1 && ks[i] <= f) i++; const a = ks[i - 1], b = ks[i]; return (1 - EVEN) * f + EVEN * (i - 1 + (b > a ? (f - a) / (b - a) : 1)) / (ks.length - 1); };
    // the page's side: the month over the map, the ruler under it, the numbers (each counts the dates that have gone by)
    const chip = body.querySelector('.lk-symon'), ticks = [...body.querySelectorAll('.lk-syrule i')], names = R.months.map(mo => mon(mo.k)), monF = R.months.map(mo => fr(mo.k + '-01')), ld = body.querySelector('.lk-syld');
    const dates = { days: R.days.map(fr), spots: R.stops.filter(x => !x.e.n).map(x => fr(x.e.date)), visits: R.stops.map(x => fr(x.e.date)), hoods: R.s.hoods.map(h => fr(R.s.first.get(h))).sort((p, q) => p - q) };
    const nums = [...body.querySelectorAll('[data-lk-n]')].map(el => ({ el, at: own(dates, el.dataset.lkN) || [], i: 0, shown: 0, last: el.textContent }));
    if (ld) ld.style.minHeight = ld.offsetHeight + 'px'; // the sentence keeps the height it ends with, so the map above it keeps its size while the numbers grow
    nums.forEach(o => { o.el.style.cssText = 'display:inline-block;text-align:right;min-width:' + Math.ceil(o.el.getBoundingClientRect().width * 100) / 100 + 'px'; }); // each number keeps the width it ends with: the words after it stay where they are while it counts
    ticks.forEach(t => t.classList.remove('on')); nums.forEach(o => { o.el.textContent = '0'; });
    const still = () => { nums.forEach(o => { o.el.textContent = o.last; }); ticks.forEach(t => { t.classList.add('on'); t.classList.remove('now'); }); if (chip) chip.classList.add('gone'); }; // the page's side at its end
    // the map itself is made two frames on, once the card is on screen: its ground, its coast and every place in sight are drawn once
    // here, the heaviest step of the play, and the tap that opened the story has enough to do
    soon(() => {
    const s0 = pnow();
    const dpr = 2, pal = NIGHT, g = geo(), { k, cx, cy } = v, W = cv.width = Math.round(Wc * dpr), H = cv.height = Math.round(Hc * dpr), c = cv.getContext('2d', { alpha: false }); // (the map covers all of it)
    const coast = layerOf(W, H), base = layerOf(W, H), bc = base.getContext('2d'), tc = coast.getContext('2d'); // base: the ground and every place at rest, drawn once; coast: what lies over the places, the coast and then each dot once it has landed
    const onMap = (x, ox = 0, oy = 0) => x.setTransform(k * dpr, 0, 0, k * dpr, (Wc / 2 - cx * k) * dpr - ox, (Hc / 2 - cy * k) * dpr - oy), flat = x => x.setTransform(1, 0, 0, 1, 0, 0); // (ox, oy: for a picture whose corner is there on the map)
    const tone = n => pal.lo + (pal.hi - pal.lo) * Math.min(1, ((n || 1) - 1) / 4); // how much of the hot colour a place has after n visits, as paintMap mixes it
    const lean = (o, a) => { const d = tone(o.n) - o.t; if (Math.abs(d) < .004) { o.t = tone(o.n); return false; } o.t += d * a; return true; }; // a place's colour a step nearer the one its visits give it: true while it has not arrived
    // the places in sight: f is when a new one lights up (2: never), n its visits so far, t how hot it is now, set once it has lit up; hot, glow and edge are its three pictures, with their corner at (x, y)
    const places = v.seen.map(([name, h]) => ({ path: h.path, bb: h.bb, f: R.now.has(name) ? fr(R.s.first.get(name)) : 2, rest: R.before.has(name) ? pal.before : pal.land, n: 0, set: false, t: 0, up: 0, g: 0, x: 0, y: 0, hot: null, glow: null, edge: null })), byName = new Map(v.seen.map(([name], i) => [name, places[i]]));
    const news = places.filter(o => o.f <= 1).sort((a, b) => a.f - b.f), px = (x, y) => [((x - cx) * k + Wc / 2) * dpr, ((y - cy) * k + Hc / 2) * dpr], PAD = 16, R1 = 2.7 * 1.55, R2 = 2.7; // a picture is PAD px wider than its place (a mitred corner of the edge reaches up to 15 px out)
    // No shape is drawn while the year plays. Each new place is drawn here, once, as three small pictures (filled with the hot colour, filled
    // with the glow, and its edge), and a frame only stamps those at the strength the moment asks for. Filling and stroking a place's outline
    // in every frame, as this did, kept a phone's drawing behind its frames: each came on time and the picture was still choppy
    for (const o of news) {
      const a = px(o.bb[0], o.bb[1]), b = px(o.bb[2], o.bb[3]), x0 = Math.max(0, Math.floor(a[0]) - PAD), y0 = Math.max(0, Math.floor(a[1]) - PAD), w = Math.min(W, Math.ceil(b[0]) + PAD) - x0, h = Math.min(H, Math.ceil(b[1]) + PAD) - y0;
      o.g = Math.max(.3, .85 - 5 * Math.abs((b[0] - a[0]) * (b[1] - a[1])) / (W * H)); if (w <= 0 || h <= 0) continue; // g: how far towards the glow it goes; a place that takes up much of the picture goes less far
      const pic = paint => { const l = layerOf(w, h), x = l.getContext('2d'); onMap(x, x0, y0); paint(x); return l; }; o.x = x0; o.y = y0;
      const at = places.indexOf(o), over = places.filter((q, j) => j > at && q.bb[0] < o.bb[2] && q.bb[2] > o.bb[0] && q.bb[1] < o.bb[3] && q.bb[3] > o.bb[1]); // the still map fills the places in their order, so one that comes later lies over this one where they overlap (an island that is a place of its own inside a town's outline): cut out of this one's fill
      const fill = col => pic(x => { x.fillStyle = col; x.fill(o.path); x.globalCompositeOperation = 'destination-out'; for (const q of over) x.fill(q.path); });
      o.hot = fill(pal.hot); o.glow = fill(pal.flash); o.edge = pic(x => { x.lineWidth = 1.5 / k; x.strokeStyle = pal.edge; x.stroke(o.path); });
    }
    const drops = R.stops.map(x => { const o = byName.get(x.e.hood), a = x.q && Geom.proj(x.q), on = !!a && isFinite(a[0]) && isFinite(a[1]) && v.f.ok(a); return { f: fr(x.e.date), o: o && o.f <= 1 ? o : null, x: on ? (a[0] - cx) * k + Wc / 2 : NaN, y: on ? (a[1] - cy) * k + Hc / 2 : NaN }; }); // oldest first
    bc.fillStyle = pal.water; bc.fillRect(0, 0, W, H); onMap(bc); bc.fillStyle = pal.other; bc.fill(g.other); bc.fillStyle = pal.water; bc.fill(g.water);
    for (const o of places) { bc.fillStyle = o.rest; bc.fill(o.path); } bc.lineWidth = .9 / k; bc.strokeStyle = pal.seam; for (const o of places) bc.stroke(o.path);
    onMap(tc); tc.lineWidth = 1 / k; tc.strokeStyle = pal.coast; tc.stroke(g.coast); tc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dot = (x, d, s) => { x.fillStyle = pal.ring; x.beginPath(); x.arc(d.x, d.y, R1 * s, 0, 7); x.fill(); x.fillStyle = pal.dot; x.beginPath(); x.arc(d.x, d.y, R2 * s, 0, 7); x.fill(); };
    // the drawing above is only asked for here: reading one pixel of each picture has it done now, before the play starts, and not during its first frames
    const probe = layerOf(1, 1).getContext('2d', { willReadFrequently: true }), done = () => { const t = pnow(); probe.drawImage(cv, 0, 0, 1, 1); probe.getImageData(0, 0, 1, 1); return pnow() - t; };
    flat(c); c.drawImage(base, 0, 0); c.drawImage(coast, 0, 0); for (const o of news) if (o.hot) for (const l of [o.hot, o.glow, o.edge]) probe.drawImage(l, 0, 0, 1, 1); done();
    const flash = [], lit = [], deep = new Set(), named = new Set(R.days.map(d => +d.slice(5, 7) - 1)); let hi = 0, di = 0, dj = 0, mi = -1, over = false, moved = true, pm = 0; // flash: the places lighting up; lit: every place that has begun to, oldest first; deep: the lit ones whose colour is still on its way after a visit; dj: the dots before it have landed and are in coast; named: the months that have a day out
    pfKind = 'cover'; pfSetup = pnow() - s0; pfNote = 'days out by month ' + Array.from({ length: 12 }, (_, i) => R.days.filter(d => +d.slice(5, 7) === i + 1).length).join(' ');
    runPlay(ms => {
      const cur = Math.min(1, ms / PLAY), q0 = pnow(), a = 1 - Math.exp(-(ms - pm) / DEEP); pm = ms;
      while (hi < news.length && news[hi].f <= cur) { const o = news[hi++]; o.t = tone(o.n); flash.push(o); lit.push(o); }
      const d0 = di; while (di < drops.length && drops[di].f <= cur) { const o = drops[di++].o; if (o && o.n++ < 5 && o.set) deep.add(o); } // a visit deepens its place, up to the fifth: its colour goes there over some frames
      let turned = false; for (const o of flash) lean(o, a);
      for (let i = 0; i < flash.length; i++) if (ms - flash[i].f * PLAY >= FLASH) { flash[i].set = true; deep.add(flash[i]); flash.splice(i--, 1); turned = true; }
      for (const o of deep) { if (!lean(o, a)) deep.delete(o); turned = true; }
      while (dj < di && ms - drops[dj].f * PLAY >= DROP) { const d = drops[dj++]; if (d.x === d.x) dot(tc, d, 1); turned = true; } // a dot that has landed goes into coast, once (the dots are oldest first, so they land in their order)
      const moving = !!(di !== d0 || turned || flash.length || dj < di), draw = moving || moved; moved = moving; // (di !== d0: a dot that became due in a long gap between frames is still drawn) nothing lighting up, deepening or dropping, and the frame before drew it at rest: the canvas keeps its picture
      const q1 = pnow();
      if (draw) { // the ground, each lit place's hot picture as strong as its colour asks and its glow over it while it lights up, the edges, the coast and landed dots, the dots still dropping
        flat(c); c.drawImage(base, 0, 0); let n = 2;
        for (const o of lit) { if (!o.hot) continue; let up = 1, gl = 0; if (!o.set) { const u = Math.max(0, (ms - o.f * PLAY) / FLASH); up = smooth(u / RISE); gl = up * (1 - smooth((u - RISE) / (1 - RISE))) * o.g; } o.up = up; const h = (up - gl) * o.t / (1 - gl); if (h > .003) { c.globalAlpha = h; c.drawImage(o.hot, o.x, o.y); n++; } if (gl > .003) { c.globalAlpha = gl; c.drawImage(o.glow, o.x, o.y); n++; } } // (up: how far it has come in over its resting colour; gl: how much of the glow is in it; together they give the colour the eased mix had)
        for (const o of lit) if (o.hot && o.up > .003) { c.globalAlpha = o.up; c.drawImage(o.edge, o.x, o.y); n++; }
        c.globalAlpha = 1; c.drawImage(coast, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (let i = dj; i < di; i++) { const d = drops[i]; if (d.x === d.x) dot(c, d, Math.max(0, backOut(Math.min(1, (ms - d.f * PLAY) / DROP)))); }
        if (PR) { PR.drawn++; PR.stamps += n; } // (the readout)
      }
      const q2 = pnow();
      let mo = mi; while (mo < 11 && monF[mo + 1] <= cur) mo++;
      if (mo !== mi) { for (let i = Math.max(0, mi); i <= mo; i++) if (ticks[i]) ticks[i].classList.add('on'); if (ticks[mi]) ticks[mi].classList.remove('now'); if (ticks[mo]) ticks[mo].classList.add('now'); mi = mo; let nm = mo; while (nm >= 0 && !named.has(nm)) nm--; if (chip && nm >= 0) chip.textContent = names[nm]; } // (the name is of the latest month that has a day out: the empty ones the play runs through light their ticks and are not named, as ten names in half a second flicker)
      for (const o of nums) { while (o.i < o.at.length && o.at[o.i] <= cur) o.i++; if (o.i !== o.shown) { o.shown = o.i; o.el.textContent = o.i; } }
      if (cur >= 1 && !over) { over = true; if (chip) chip.classList.add('gone'); if (ticks[mi]) ticks[mi].classList.remove('now'); }
      if (PR) { PR.patch += q1 - q0; PR.draw += q2 - q1; PR.text += pnow() - q2; if (moving && ms <= PLAY) { if (PR.m1 < 0) PR.m1 = ms; PR.still = Math.max(PR.still, ms - PR.m0); PR.m0 = ms; } }
      return !(over && !flash.length && !deep.size && dj >= di && ms >= PLAY + DROP);
    }, (cut, ran) => { coast.width = base.width = 0; for (const o of news) if (o.hot) o.hot.width = o.glow.width = o.edge.width = 0; if (cut) still(); if (ran) syLists(); }); // cut short with its card still up: the page's side at its end (remap draws the map)
    }, cut => { if (cut) still(); });
  }
  // The cover as a flight. The camera flies the year: from the whole area in to the first outing, on from stop to stop in date order,
  // and back out to the whole year. Nothing is drawn while it plays. Every picture is made once, before the first frame: the ground
  // of the whole view (`base`, FLY.SB times the size it has when the camera is wide), and for each stop a sharp picture of the ground
  // around it at the zoom the camera holds there (`plate`, as it was before the stop) with the same ground after the stop over the
  // places that light up (`after`), plus those places alone at the wide size (`lit`). They are canvases laid in one element, the
  // world; the camera is a transform on the world, and lighting up, the dots, the line flown and the captions are opacities and
  // transforms of small elements. All of them are Web Animations on one clock, so the screen's compositor plays them, not this code:
  // a phone that fell behind drawing shapes in every frame (playYear, which stays as the play where this one cannot run) has none to draw
  const FLY = { SB: 2, DPR: 2, ZMAX: 8, ZMIN: 1.9, M: 1.16, DRIFT: 1.035, RHO: 1.25, NMAX: 6, FAR: 2, NEAR: .6, T0: 300, IN: 900, OUT: 1350, HOLD: 500, VMAX: 40, LEGMIN: 380, LEGMAX: 820, TMAX: 10000, NMIN: 4, PX: 2.6e6, LIT: 380, DROP: 300, TAIL: 300, XF: 320 };
  const bez = (x1, y1, x2, y2) => t => { if (t <= 0) return 0; if (t >= 1) return 1; let u = t; for (let i = 0; i < 8; i++) { const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u - t, dx = 3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2); if (Math.abs(dx) < 1e-6) break; u = Math.max(0, Math.min(1, u - x / dx)); } return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u; };
  // smooth and efficient zooming and panning (van Wijk and Nuij 2003, as d3.interpolateZoom): from one view to another, each [x, y, width]
  function zoomPath(p0, p1, rho) {
    const [x0, y0, w0] = p0, [x1, y1, w1] = p1, dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy, r2 = rho * rho, r4 = r2 * r2;
    if (d2 < 1e-9) { const S = Math.log(w1 / w0) / rho; return { S: Math.abs(S), at: t => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(rho * t * S)] }; }
    const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1), q0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), q1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (q1 - q0) / rho, c0 = Math.cosh(q0), s0 = Math.sinh(q0);
    return { S: Math.abs(S), at: t => { if (t >= 1) return [x1, y1, w1]; const s = t * S, u = w0 / (r2 * d1) * (c0 * Math.tanh(rho * s + q0) - s0); return [x0 + u * dx, y0 + u * dy, w0 * c0 / Math.cosh(rho * s + q0)]; } };
  }
  // The flight's plan: { stops, rest }. A stop is where the camera holds: its entries (its, in date order), the new places that light up
  // there (hoods), its dots, the view the camera takes (c, z) and its caption. rest: the entries of no stop, lit on the way back out.
  // Each day's entries are an outing (two, when they lie far apart), outings a day or two apart in one part of town are one moment,
  // and the stops are the nmax moments that say most (new places, spots, the biggest day) and lie apart in place and date, the first
  // outing always one; no two within FLY.NEAR km, where the camera would have nowhere to fly. They are flown in the order of their first day
  function flyPlan(R, v, Wc, Hc, nmax) {
    const g = geo(), km = Geom.UNIT_M / 1000, k0 = v.k, mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const view = [v.cx - Wc / 2 / k0, v.cy - Hc / 2 / k0, v.cx + Wc / 2 / k0, v.cy + Hc / 2 / k0], inV = p => p[0] > view[0] && p[0] < view[2] && p[1] > view[1] && p[1] < view[3];
    const items = [];
    for (const x of R.stops) { const e = x.e, a = x.q && Geom.proj(x.q), ok = !!a && isFinite(a[0]) && isFinite(a[1]), h = g.hoods.get(e.hood), p = ok ? a : h ? mid(h.bb) : null; items.push({ date: e.date, hood: e.hood, p, dot: ok && v.f.ok(a) && inV(a), fresh: !e.n, spot: true }); }
    for (const e of R.s.ents) if (e.t === 'place') { const h = g.hoods.get(e.hood); items.push({ date: e.date, hood: e.hood, p: h ? mid(h.bb) : null, spot: false, dot: false }); }
    for (const it of items) { it.t = dayNo(it.date); it.on = !!it.p && inV(it.p); }
    const on = items.filter(it => it.on); if (!on.length) return null;
    const cen = its => [its.reduce((t, d) => t + d.p[0], 0) / its.length, its.reduce((t, d) => t + d.p[1], 0) / its.length], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * km;
    const parts = [], days = [...new Set(on.map(it => it.date))].sort();
    for (const d of days) { const left = on.filter(it => it.date === d); while (left.length) { const part = [left.shift()]; for (let grew = true; grew;) { grew = false; for (let i = 0; i < left.length; i++) if (part.some(q => far(q.p, left[i].p) < 9)) { part.push(left.splice(i--, 1)[0]); grew = true; } } parts.push(part); } }
    const moms = []; for (const part of parts) { const c = cen(part), m = moms.slice().reverse().find(m => part[0].t - m.t1 <= 2 && part[0].t - m.t0 <= 3 && far(cen(m.its), c) < 4); if (m) { m.its.push(...part); m.t1 = part[0].t; } else moms.push({ its: part, t0: part[0].t, t1: part[0].t }); }
    for (const m of moms) { const ds = new Set(m.its.map(it => it.date)), hs = new Set(m.its.map(it => it.hood).filter(h => R.now.has(h) && ds.has(R.s.first.get(h)))), spots = new Set(m.its.filter(it => it.dot).map(it => it.p.join())); m.c = cen(m.its); m.w = 1.2 * hs.size + .6 * spots.size + (R.day && ds.has(R.day.date) ? 1.5 : 0) + .4; }
    const picked = [moms[0]], apart = (a, b) => Math.hypot(far(a.c, b.c) / 6, (a.t0 - b.t0) / 14);
    while (picked.length < Math.min(nmax, moms.length)) { let best = null, bs = 0; for (const m of moms) { if (picked.includes(m)) continue; const s = picked.some(q => far(m.c, q.c) < FLY.NEAR) ? 0 : m.w * Math.min(FLY.FAR, Math.min(...picked.map(q => apart(m, q)))); if (s > bs) { bs = s; best = m; } } if (!best) break; picked.push(best); }
    const groups = picked.map(m => m.its);
    const first = l => Math.min(...l.map(it => it.t)); groups.sort((a, b) => first(a) - first(b));
    const litBy = new Set(), dotBy = new Set(), mark = it => { if (R.now.has(it.hood) && !litBy.has(it.hood) && g.hoods.has(it.hood)) { litBy.add(it.hood); it.lights = true; } if (it.dot) { const key = it.p[0].toFixed(1) + ',' + it.p[1].toFixed(1); if (!dotBy.has(key)) { dotBy.add(key); it.drops = true; } } };
    const fmt = ds => { const a = ds[0], b = ds[ds.length - 1]; return ds.length === 1 ? short(a) : a.slice(0, 7) === b.slice(0, 7) ? `${short(a)} ${ds.length === 2 && dayNo(b) - dayNo(a) > 1 ? '&' : '–'} ${+b.slice(8, 10)}` : `${short(a)} – ${short(b)}`; };
    const stops = groups.map(l => {
      const its = l.slice().sort((a, b) => a.t - b.t); its.forEach(mark); const hoods = its.filter(it => it.lights).map(it => it.hood), dots = its.filter(it => it.drops), seen = its.filter(it => it.on);
      // what the camera frames: the stop's spots and the places that light up here, in the part of the frame under the caption
      // (the camera comes in to at least FLY.ZMIN, which may leave part of a wide place out of the frame, but never one of the stop's spots)
      const grow = (o, b) => o ? [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])] : b.slice(); let bb = null, bp = null;
      for (const it of seen) { const b = [it.p[0], it.p[1], it.p[0], it.p[1]]; bp = grow(bp, b); bb = grow(bb, b); }
      for (const h of hoods) { const b = g.hoods.get(h).bb; if (b[0] < view[2] && b[2] > view[0] && b[1] < view[3] && b[3] > view[1]) bb = grow(bb, [Math.max(b[0], view[0]), Math.max(b[1], view[1]), Math.min(b[2], view[2]), Math.min(b[3], view[3])]); }
      const top = 74, side = 34, bot = 34, fit = b => Math.min((Wc - side * 2) / (Math.max(b[2] - b[0], 1e-6) * k0), (Hc - top - bot) / (Math.max(b[3] - b[1], 1e-6) * k0));
      const za = fit(bb), z = Math.max(1, Math.min(FLY.ZMAX, za >= FLY.ZMIN ? za : Math.max(za, Math.min(FLY.ZMIN, fit(bp)))));
      const hw = Wc / 2 / (k0 * z), hh = Hc / 2 / (k0 * z), m = mid(z > za * 1.001 && za < FLY.ZMIN ? bp : bb), cx = Math.max(view[0] + hw, Math.min(view[2] - hw, m[0])), cy = Math.max(view[1] + hh, Math.min(view[3] - hh, m[1] - (top - bot) / 2 / (k0 * z)));
      const per = new Map(); for (const it of seen) per.set(it.hood, (per.get(it.hood) || 0) + 1); const names = [...per].sort((a, b) => hoods.includes(b[0]) - hoods.includes(a[0]) || b[1] - a[1]).map(x => hoodShort(x[0])), // (the caption names the places new here first)
       dates = [...new Set(its.map(it => it.date))].sort();
      const mdl = cen(dots.length ? dots : seen), anchor = dots.length ? dots.reduce((b, d) => far(d.p, mdl) < far(b.p, mdl) ? d : b).p : mdl; // the line flown runs through one of the stop's own dots
      return { its, hoods, dots, c: [cx, cy], z, anchor, dates, date: fmt(dates), names };
    });
    const rest = items.filter(it => !groups.some(l => l.includes(it))).sort((a, b) => a.t - b.t); rest.forEach(mark);
    return { stops, rest };
  }
  function flyYear(body, R) {
    const cv = body.querySelector('canvas.lk-symap'), host = body.querySelector('.lk-syplay'); if (!cv) return;
    const Wc = cv.clientWidth, Hc = cv.clientHeight, v = host && Wc && Hc && !reduced() && typeof cv.animate === 'function' && document.timeline ? mapView(R, Wc, Hc, { mh: .88 }) : null;
    let can = false; try { can = !!(v && flyPlan(R, v, Wc, Hc, FLY.NMAX)); } catch (e) { flyErr = String(e && e.message || e).slice(0, 120); }
    if (!can) { playYear(body, R); return; } // reduced motion (the still map), no Web Animations, or nothing of the year in sight
    const chip = body.querySelector('.lk-symon'), ticks = [...body.querySelectorAll('.lk-syrule i')], ld = body.querySelector('.lk-syld'); if (chip) chip.classList.add('gone');
    const nums = [...body.querySelectorAll('[data-lk-n]')].map(el => ({ el, key: el.dataset.lkN, at: [], shown: -1, last: el.textContent }));
    if (ld) ld.style.minHeight = ld.offsetHeight + 'px';
    nums.forEach(o => { o.el.style.cssText = 'display:inline-block;text-align:right;transform-origin:60% 70%;min-width:' + Math.ceil(o.el.getBoundingClientRect().width * 100) / 100 + 'px'; });
    ticks.forEach(t => t.classList.remove('on')); nums.forEach(o => { o.el.textContent = '0'; });
    const still = () => { nums.forEach(o => { o.el.textContent = o.last; }); ticks.forEach(t => { t.classList.add('on'); t.classList.remove('now'); }); }; // the page's side at its end
    const anims = [], made = []; let fly = null, hbT = 0; // (out here for the way out, should the setup fail)
    const free = () => { clearInterval(hbT); anims.forEach(a => a.cancel()); cv.style.zIndex = ''; if (fly) fly.remove(); made.forEach(x => { x.width = x.height = 0; }); };
    soon(() => { try {
    const s0 = pnow(), F = FLY, pal = NIGHT, g = geo(), k0 = v.k, SB = F.SB, DPR = Math.min(F.DPR, Math.sqrt(F.PX / (Wc * Hc * SB * SB))), hoodsAll = [...g.hoods]; // (DPR: the pictures' px a CSS px; lower on a card so large that the base would pass F.PX px)
    const tint = name => mix(pal.hot, pal.land, pal.lo + (pal.hi - pal.lo) * Math.min(1, ((R.per.get(name) || 1) - 1) / 4));
    const vx0 = v.cx - Wc / 2 / k0, vy0 = v.cy - Hc / 2 / k0, toL = p => [(p[0] - vx0) * k0 * SB, (p[1] - vy0) * k0 * SB]; // a map point in the world's own px (the base's CSS px)
    // ---- the clock: the camera's path. A leg takes as long as keeps what is on screen from moving faster than F.VMAX px a frame;
    // the stops are as many as F.NMAX, fewer when the whole flight would run past F.TMAX ----
    const w0 = Wc / k0, wOf = z => Wc / (k0 * z), wide = [v.cx, v.cy, w0], ease = bez(.37, 0, .5, 1), diag = Math.hypot(Wc, Hc);
    const clock = stops => {
      const segs = []; let t = F.T0;
      const leg = (p0, p1, T, ez) => {
        const zp = zoomPath(p0, p1, F.RHO), dx = p1[0] - p0[0], dy = p1[1] - p0[1], d2 = dx * dx + dy * dy; let T1 = T;
        if (!T1) { let pk = 0, a = zp.at(0); for (let i = 1; i <= 60; i++) { const b = zp.at(ez(i / 60)), z = Wc / (k0 * (a[2] + b[2]) / 2); pk = Math.max(pk, Math.hypot(b[0] - a[0], b[1] - a[1]) * k0 * z + Math.abs(Math.log(b[2] / a[2])) * diag / 2); a = b; } T1 = Math.round(Math.max(F.LEGMIN, Math.min(F.LEGMAX, 1000 * pk / F.VMAX))); } // (pk: its top speed were it to take a second)
        segs.push({ t0: t, t1: t + T1, at: u => zp.at(ez(u)), far: u => d2 > 1e-9 ? Math.max(0, Math.min(1, ((zp.at(ez(u))[0] - p0[0]) * dx + (zp.at(ez(u))[1] - p0[1]) * dy) / d2)) : ez(u) }); t += T1; return segs[segs.length - 1];
      };
      stops.forEach((st, i) => {
        const arrive = [st.c[0], st.c[1], wOf(st.z)], leave = [st.c[0], st.c[1], wOf(st.z * F.DRIFT)], prev = stops[i - 1];
        st.leg = i ? leg([prev.c[0], prev.c[1], wOf(prev.z * F.DRIFT)], arrive, 0, ease) : leg(wide, arrive, F.IN, bez(.6, 0, .2, 1));
        st.ta = t; const hold = F.HOLD + Math.min(110, st.dots.length * 12 + st.hoods.length * 16); segs.push({ t0: t, t1: t + hold, at: u => [st.c[0], st.c[1], arrive[2] + (leave[2] - arrive[2]) * u] }); t += hold; st.tl = t;
      });
      const last = stops[stops.length - 1], out = leg([last.c[0], last.c[1], wOf(last.z * F.DRIFT)], wide, F.OUT, bez(.45, 0, .2, 1)); return { segs, out, tEnd: t, T: t + F.TAIL + F.XF };
    };
    let plan, stops, ck; for (let n = F.NMAX; ; n--) { plan = flyPlan(R, v, Wc, Hc, n); stops = plan.stops; ck = clock(stops); if (ck.T <= F.TMAX || n <= F.NMIN || stops.length < n) break; }
    const { segs, out, tEnd, T } = ck, last = stops[stops.length - 1];
    let bytes = 0; const layer = (W, H, o) => { const x = document.createElement('canvas'); x.width = W; x.height = H; bytes += W * H * 4; made.push(x); return [x, x.getContext('2d', o)]; };
    // s: bitmap px a map unit; (ox, oy): the map point at the bitmap's corner; lw: a CSS px of line in bitmap px. As paintMap draws it, with `lit` for the new places
    const paint = (c, s, ox, oy, W, H, lit, lw) => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = pal.water; c.fillRect(0, 0, W, H); c.setTransform(s, 0, 0, s, -ox * s, -oy * s);
      c.fillStyle = pal.other; c.fill(g.other); c.fillStyle = pal.water; c.fill(g.water);
      const x1 = ox + W / s, y1 = oy + H / s, seen = hoodsAll.filter(([, h]) => h.bb[0] < x1 && h.bb[2] > ox && h.bb[1] < y1 && h.bb[3] > oy);
      for (const [name, h] of seen) { c.fillStyle = lit.has(name) ? tint(name) : R.before.has(name) ? pal.before : pal.land; c.fill(h.path); }
      c.lineWidth = .9 * lw / s; c.strokeStyle = pal.seam; for (const [, h] of seen) c.stroke(h.path);
      c.lineWidth = 1.5 * lw / s; c.strokeStyle = pal.edge; for (const [name, h] of seen) if (lit.has(name)) c.stroke(h.path);
      c.lineWidth = lw / s; c.strokeStyle = pal.coast; c.stroke(g.coast); c.setTransform(1, 0, 0, 1, 0, 0);
    };
    const feather = (c, W, H, f) => { c.globalCompositeOperation = 'destination-in'; for (const horiz of [true, false]) { const L = horiz ? W : H, gr = horiz ? c.createLinearGradient(0, 0, W, 0) : c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(f / L, '#000'); gr.addColorStop(1 - f / L, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, H); } c.globalCompositeOperation = 'source-over'; };
    const world = document.createElement('div'); fly = document.createElement('div'); fly.className = 'lk-fly'; fly.setAttribute('aria-hidden', 'true'); world.className = 'lk-flyw'; fly.appendChild(world); host.appendChild(fly); if (getComputedStyle(fly).position !== 'absolute') throw new Error('its styles are not here'); // (a stylesheet older than this file, kept by the browser for some minutes after an update)
    drawOn(cv, R, { mh: .88 }); // the year as it ends: the still map of today's cover, kept unseen over the flight until it fades in at the end
    const put = (el, L, sc, to = world) => { el.style.transform = `translate(${L[0].toFixed(3)}px,${L[1].toFixed(3)}px)` + (sc && sc !== 1 ? ` scale(${sc.toFixed(6)})` : ''); to.appendChild(el); return el; };
    const size = (x, W, H) => { x.style.width = W / DPR + 'px'; x.style.height = H / DPR + 'px'; return x; };
    // the base: the whole wide view, nothing lit
    const sb = k0 * SB * DPR, BW = Math.round(Wc * SB * DPR), BH = Math.round(Hc * SB * DPR), [base, bc] = layer(BW, BH, { alpha: false }); paint(bc, sb, vx0, vy0, BW, BH, new Set(), SB * DPR); put(size(base, BW, BH), [0, 0]);
    // each stop's pictures, with the places lit so far
    const litSet = new Set(), gz = z => Math.pow(z, .22), GMAX = gz(F.ZMAX);
    const PW = Math.round(Wc * F.M * F.DRIFT * DPR), PH = Math.round(Hc * F.M * F.DRIFT * DPR), [tmp, tc] = layer(PW, PH); bytes -= PW * PH * 4; // (tmp: a canvas to draw on, let go at the end of the setup)
    const litLayer = (names, q = 1) => { // those places alone, lit, at q of the base's size: a stop's lie under every later stop's plate and over its own
      const boxes = names.map(h => g.hoods.get(h).bb); if (!boxes.length) return null; const s = sb * q, pick = new Set(names);
      const bb = boxes.reduce((b, x) => [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])]), x0 = Math.max(0, Math.floor((bb[0] - vx0) * s) - 4), y0 = Math.max(0, Math.floor((bb[1] - vy0) * s) - 4), w = Math.min(Math.ceil(BW * q), Math.ceil((bb[2] - vx0) * s) + 4) - x0, h = Math.min(Math.ceil(BH * q), Math.ceil((bb[3] - vy0) * s) + 4) - y0; if (!(w > 0 && h > 0)) return null;
      const [l, lc] = layer(w, h), wl = SB * DPR; lc.setTransform(s, 0, 0, s, -(vx0 * s + x0), -(vy0 * s + y0));
      // filled in the map's own order of places, as the still map fills them: a place that comes after one of these and lies over it (an island that is a place of its own inside a town's outline) is cut out of this picture, and shows as whatever it is
      let on = false; for (const [n, hd] of hoodsAll) { if (pick.has(n)) { on = true; lc.globalCompositeOperation = 'source-over'; lc.fillStyle = tint(n); lc.fill(hd.path); } else if (on && hd.bb[0] < bb[2] && hd.bb[2] > bb[0] && hd.bb[1] < bb[3] && hd.bb[3] > bb[1]) { lc.globalCompositeOperation = 'destination-out'; lc.fillStyle = '#000'; lc.fill(hd.path); } }
      lc.globalCompositeOperation = 'source-over'; lc.lineWidth = 1.5 * wl / sb; lc.strokeStyle = pal.edge; for (const n of names) lc.stroke(g.hoods.get(n).path);
      lc.globalCompositeOperation = 'source-atop'; lc.lineWidth = wl / sb; lc.strokeStyle = pal.coast; lc.stroke(g.coast); lc.globalCompositeOperation = 'source-over';
      l.style.width = w / (DPR * q) + 'px'; l.style.height = h / (DPR * q) + 'px'; const el = put(l, [x0 / (DPR * q), y0 / (DPR * q)]); el.style.opacity = 0; return el;
    };
    for (const st of stops) {
      const zr = st.z * F.DRIFT, sp = k0 * zr * DPR, ox = st.c[0] - PW / 2 / sp, oy = st.c[1] - PH / 2 / sp, close = zr > SB * 1.05, lw = DPR * gz(zr), boxes = st.hoods.map(h => g.hoods.get(h).bb);
      if (close) { const [p, pc] = layer(PW, PH); paint(pc, sp, ox, oy, PW, PH, litSet, lw); feather(pc, PW, PH, Math.round(PW * .06)); st.plate = put(size(p, PW, PH), toL([ox, oy]), SB / zr); st.plate.style.opacity = 0; }
      for (const h of st.hoods) litSet.add(h);
      st.lit = litLayer(st.hoods);
      if (boxes.length) {
        const bb = boxes.reduce((b, x) => [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])]);
        if (close) { // the ground after the stop, over the box of its new places (wider by what the wide picture's edge takes at this zoom)
          paint(tc, sp, ox, oy, PW, PH, litSet, lw); feather(tc, PW, PH, Math.round(PW * .06));
          const pad = Math.ceil(2.5 * zr * DPR / SB) + 4, x0 = Math.max(0, Math.floor((bb[0] - ox) * sp) - pad), y0 = Math.max(0, Math.floor((bb[1] - oy) * sp) - pad), w = Math.min(PW, Math.ceil((bb[2] - ox) * sp) + pad) - x0, h = Math.min(PH, Math.ceil((bb[3] - oy) * sp) + pad) - y0;
          if (w > 0 && h > 0) { const [a, ac] = layer(w, h); ac.drawImage(tmp, x0, y0, w, h, 0, 0, w, h); st.after = put(size(a, w, h), toL([ox + x0 / sp, oy + y0 / sp]), SB / zr); st.after.style.opacity = 0; }
        }
      }
    }
    tmp.width = 0;
    // the entries of no stop: lit in a few batches, in date order, while the camera comes back out
    const rest = plan.rest, K = Math.min(6, Math.ceil(rest.length / 3)), batches = []; for (let b = 0; b < K; b++) { const its = rest.slice(Math.floor(b * rest.length / K), Math.floor((b + 1) * rest.length / K)); batches.push({ its, lit: litLayer(its.filter(it => it.lights).map(it => it.hood), .5) }); } // (at half the size: they are seen from far, and a batch's places can lie all over the view)
    const s1 = pnow();
    const cam = ms => { let sg = segs[0]; for (const x of segs) if (ms >= x.t0) sg = x; const u = Math.max(0, Math.min(1, (ms - sg.t0) / (sg.t1 - sg.t0))), q = ms < segs[0].t0 ? wide : sg.at(u), z = Math.max(1, Math.min(F.ZMAX * F.DRIFT, Wc / (k0 * q[2]))), hw = Wc / 2 / (k0 * z), hh = Hc / 2 / (k0 * z); return { x: Math.max(vx0 + hw, Math.min(vx0 + w0 - hw, q[0])), y: Math.max(vy0 + hh, Math.min(vy0 + Hc / k0 - hh, q[1])), z, f: sg.far ? sg.far(u) : 1, sg }; };
    const kf = (el, frames) => { const a = el.animate(frames, { duration: T, fill: 'both' }); a.pause(); anims.push(a); return a; };
    const track = (el, prop, pts) => { const fr = []; if (pts[0][0] > 0) fr.push({ [prop]: pts[0][1], offset: 0 }); for (const [ms, val, ez] of pts) fr.push({ [prop]: val, offset: Math.max(0, Math.min(1, ms / T)), easing: ez || 'linear' }); if (pts[pts.length - 1][0] < T) fr.push({ [prop]: pts[pts.length - 1][1], offset: 1 }); return kf(el, fr); };
    // the camera, a frame at a time; the same samples give what keeps its size on screen (the dots, the line) its scale against the world's
    const N = Math.ceil(T / (1000 / 60)), camF = [], camS = [], dotF = [], legF = stops.map(() => []), covF = stops.map(() => []), aftF = stops.map(() => []), sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), litE = bez(.22, 1, .36, 1), R1 = 2.7 * 1.55, R2 = 2.7, D = 2 * R1 * GMAX, LH = 4;
    stops.forEach((st, j) => { if (!j) return; const a = toL(stops[j - 1].anchor), b = toL(st.anchor); st.legLen = Math.hypot(b[0] - a[0], b[1] - a[1]); st.legAt = `translate(${a[0].toFixed(2)}px,${a[1].toFixed(2)}px) rotate(${Math.atan2(b[1] - a[1], b[0] - a[0]).toFixed(5)}rad)`; });
    for (let i = 0; i <= N; i++) {
      const ms = Math.min(T, i * 1000 / 60), c = cam(ms), s = c.z / SB, L = toL([c.x, c.y]), off = ms / T;
      camS.push([+(c.x * k0).toFixed(2), +(c.y * k0).toFixed(2), +c.z.toFixed(4)]);
      camF.push({ transform: `translate(${(Wc / 2 - L[0] * s).toFixed(3)}px,${(Hc / 2 - L[1] * s).toFixed(3)}px) scale(${s.toFixed(6)})`, offset: off });
      dotF.push([gz(c.z) / GMAX / s]);
      const sy = 1.5 * Math.pow(c.z, .25) / (LH * s);
      // a stop's sharp pictures show while they cover what the camera sees: near its zoom, and over it. Under them the base is soft at that zoom
      // (gate: only from the leg that flies to it until the leg that leaves it, so no later stop's picture shows early)
      stops.forEach((st, j) => { if (!st.plate) return; const d = Math.max(Math.abs(c.x - st.c[0]) * k0 * c.z / Wc, Math.abs(c.y - st.c[1]) * k0 * c.z / Hc), nx = stops[j + 1] ? stops[j + 1].leg : out, gate = sm((ms - st.leg.t0) / ((st.leg.t1 - st.leg.t0) * .6)) * (1 - sm((ms - nx.t0 - (nx.t1 - nx.t0) * .4) / ((nx.t1 - nx.t0) * .6))), a = gate * sm((c.z / st.z - .5) / .3) * (1 - sm((d - .2) / .5)); covF[j].push(a); aftF[j].push(a * litE((ms - st.ta - 40) / F.LIT)); });
      stops.forEach((st, j) => { if (!j) return; const done = ms >= st.leg.t1 ? 1 : ms <= st.leg.t0 ? 0 : c.f; legF[j].push([done, sy]); });
    }
    kf(world, camF);
    // A track sampled a frame at a time, kept only where a straight run between two kept frames would be off by more than tol[k] (a
    // share of the value, or with abs the value itself): the fewer keyframes an animation holds, the less it costs to hand over
    const thin = (vals, tol, abs) => { const keep = [0], ok = (a, b) => { for (let i = a + 1; i < b; i++) for (let k = 0; k < tol.length; k++) { const x = vals[a][k] + (vals[b][k] - vals[a][k]) * (i - a) / (b - a), d = Math.abs(x - vals[i][k]); if (d > (abs ? tol[k] : tol[k] * Math.max(1e-6, Math.abs(vals[i][k])))) return false; } return true; }; let a = 0; for (let b = 2; b < vals.length; b++) if (b - a > 40 || !ok(a, b)) { keep.push(b - 1); a = b - 1; } keep.push(vals.length - 1); return keep; };
    const offAt = i => Math.min(T, i * 1000 / 60) / T;
    const sampled = (el, vals) => kf(el, thin(vals.map(x => [x]), [.008], true).map(i => ({ opacity: +vals[i].toFixed(4), offset: offAt(i) })));
    const io = 'cubic-bezier(.4,0,.2,1)', outE = 'cubic-bezier(.22,1,.36,1)', back = 'cubic-bezier(.34,1.56,.64,1)', count = { days: [], spots: [], visits: [], hoods: [] }, seenDay = new Set(), legs = [], caps = [];
    const sched = (its, t0, step, h0, hstep) => { let k = 0; its.forEach((it, j) => { const at = t0 + j * step; it.at = at; if (!seenDay.has(it.date)) { seenDay.add(it.date); count.days.push(at); } if (it.spot) { count.visits.push(at); if (it.fresh) count.spots.push(at); } if (it.lights) count.hoods.push(h0 + k++ * hstep); }); };
    const shade = document.createElement('i'); shade.className = 'lk-flysh'; fly.appendChild(shade); track(shade, 'opacity', [[stops[0].ta - 400, 0, io], [stops[0].ta, 1], [last.tl, 1, io], [last.tl + 300, 0]]);
    stops.forEach((st, i) => {
      const tl = st.ta + 40;
      if (st.plate) sampled(st.plate, covF[i]);
      if (st.lit) track(st.lit, 'opacity', [[tl, 0, outE], [tl + F.LIT, 1]]);
      if (st.after) sampled(st.after, aftF[i]);
      if (i) { const l = document.createElement('i'); l.className = 'lk-flyl'; l.style.width = st.legLen.toFixed(2) + 'px'; world.appendChild(l); kf(l, thin(legF[i], [.0006, .004 * legF[i].reduce((m, x) => Math.max(m, x[1]), 0)], true).map(k => ({ transform: `${st.legAt} scale(${legF[i][k][0].toFixed(5)},${legF[i][k][1].toFixed(5)})`, offset: offAt(k) }))); legs.push(l); }
      // its entries in date order: a dot drops for each spot, and the numbers count them
      sched(st.its, st.ta + 90, Math.min(70, 330 / Math.max(1, st.its.length)), tl + 60, 70);
      const cap = document.createElement('p'); cap.className = 'lk-flycap'; const name = n => `${A.esc(st.names.slice(0, n).join(' & '))}${st.names.length > n ? `<em> +${st.names.length - n}</em>` : ''}`; cap.innerHTML = `<small>${A.esc(st.date)}</small><b>${name(2)}</b>`; fly.appendChild(cap); caps.push(cap);
      const cb = cap.lastChild; if (cb.scrollWidth > cb.clientWidth + 1) cb.innerHTML = name(1); st.cap = cb.textContent; // two names when they fit
      track(cap, 'opacity', [[st.ta - 210, 0, io], [st.ta + 30, 1], [st.tl - 20, 1, io], [st.tl + 170, 0]]); track(cap, 'transform', [[st.ta - 210, 'translateY(7px)', outE], [st.ta + 90, 'translateY(0px)'], [st.tl - 20, 'translateY(0px)', io], [st.tl + 170, 'translateY(-5px)']]);
    });
    // the dots over the line: each keeps its size on screen whatever the zoom, and drops in at its moment
    batches.forEach((bt, b) => { const tb = out.t0 + F.OUT * (.2 + .6 * b / K), span = F.OUT * .6 / K, nl = bt.its.filter(it => it.lights).length; if (bt.lit) track(bt.lit, 'opacity', [[tb, 0, outE], [tb + 340, 1]]); sched(bt.its, tb + 40, span / bt.its.length, tb + 60, Math.min(70, span / Math.max(1, nl))); });
    for (const it of stops.flatMap(st => st.dots).concat(rest.filter(it => it.drops))) {
      const d = document.createElement('i'), L = toL(it.p), vals = dotF.map((x, i) => { const u = (Math.min(T, i * 1000 / 60) - it.at) / F.DROP; return [u <= 0 ? 0 : x[0] * (u >= 1 ? 1 : Math.max(0, backOut(u)))]; });
      d.className = 'lk-flyd'; d.style.cssText = `width:${D.toFixed(2)}px;height:${D.toFixed(2)}px;left:${(L[0] - D / 2).toFixed(2)}px;top:${(L[1] - D / 2).toFixed(2)}px;border-width:${((R1 - R2) * GMAX).toFixed(2)}px`; world.appendChild(d);
      kf(d, thin(vals, [.0015], true).map(i => ({ transform: `scale(${vals[i][0].toFixed(5)})`, offset: offAt(i) }))); // its drop and its size against the world's zoom, in one
    }
    for (const l of legs) track(l, 'opacity', [[tEnd + 40, .5, io], [tEnd + F.TAIL + 40, 0]]);
    cv.style.zIndex = 1; track(fly, 'opacity', [[0, 0, io], [260, 1]]); track(cv, 'opacity', [[T - F.XF, 0, io], [T, 1]]); // the flight fades in over the empty frame; at the end the still map fades in over the flight (one picture's opacity, not the whole flight's)
    // the ruler: the months before the first day out run by on the way in, a month lights at its first stop, the rest on the way out
    const mOf = d => +d.slice(5, 7) - 1, mAt = new Array(12).fill(-1); for (const st of stops) for (const d of st.dates) if (d.startsWith(R.p) && mAt[mOf(d)] < 0) mAt[mOf(d)] = st.ta - 120;
    const m0 = mAt.findIndex(x => x >= 0); let pt = F.T0 + 80;
    ticks.forEach((tk, i) => { let at = i < m0 ? F.T0 + 80 + i * Math.min(70, (F.IN - 300) / Math.max(1, m0)) : mAt[i] >= 0 ? mAt[i] : Math.max(pt + 70, mAt.slice(i).some(x => x >= 0) ? pt + 70 : last.tl + 80); at = Math.max(at, pt + (i ? 50 : 0)); pt = at; const a = tk.animate([{ borderTopColor: '#2a3a4a', color: 'rgba(253,251,246,.38)' }, { borderTopColor: '#e85a1f', color: 'rgba(253,251,246,.7)' }], { delay: at, duration: 260, easing: io, fill: 'both' }); a.pause(); anims.push(a); }); // (colours are not the compositor's: each runs only while it changes, as a running one asks the page for every frame)
    // the numbers: counted from the clock; each lands (a small swell) as the camera comes back out
    for (const o of nums) o.at = (own(count, o.key) || []).slice().sort((a, b) => a - b);
    nums.forEach((o, i) => track(o.el, 'transform', [[tEnd - 260 + i * 120, 'scale(1)', outE], [tEnd - 110 + i * 120, 'scale(1.16)', io], [tEnd + 220 + i * 120, 'scale(1)']]));
    const update = ms => { for (const o of nums) { let n = 0; while (n < o.at.length && o.at[n] <= ms) n++; const txt = ms >= tEnd ? o.last : String(Math.min(n, +o.last || n)); if (txt !== o.shown) { o.shown = txt; o.el.textContent = txt; } } };
    update(0);
    // the readout (pfShow): what the setup made and, once it flies, how long the main thread was held at most (a timer's heartbeat)
    const r = PR = { kind: 'cover', heard: 0, views: 0, resize: 0 }, setup = pnow() - s0, dots = world.querySelectorAll('.lk-flyd').length; let waited = 0, t0 = 0, hold = 0, hbL = 0;
    const report = how => { if (PR === r) PR = null; if (PFS.cover) return; PFS.cover = [`cover, the flight (its first play): ${how}; clock ${r1(T / 1000)}s${t0 ? `, ${r1((pnow() - t0) / 1000)}s flown` : ', never started'}; waited ${Math.round(waited)}ms`,
      `made once in ${Math.round(setup)}ms (drawing ${Math.round(s1 - s0)}): ${made.length - 1} pictures, ${r1(bytes / 1048576)}MB at ${r1(DPR)}x; ${anims.length} animations, ${dots} dots; ${stops.length} stops at zoom ${stops.map(st => r1(st.z)).join(' ')}, ${rest.length} entries lit on the way out`,
      `main thread while it flew: longest hold ${Math.round(hold)}ms; photo lists ${r.heard}, app renders ${r.views}, resizes ${r.resize}`, 'days out by month ' + Array.from({ length: 12 }, (_, i) => R.days.filter(d => +d.slice(5, 7) === i + 1).length).join(' ')].join('\n'); };
    const p = play = { raf: 0, tm: 0, end: cut => { clearTimeout(p.tm); report(cut ? 'cut to its end' : 'stopped'); free(); if (cut) still(); } }; // cut short with its card still up: the still map is in the canvas already
    // The clock starts on a later frame: once two frames in a row came in time (the pictures have reached the screen by then), or
    // after WAIT ms. From there the animations run by themselves
    const master = anims[0]; let n = 0, calm = 0, lastT = 0, t1 = 0;
    const tick = now => {
      if (play !== p) return;
      if (!t1) t1 = now; const gap = now - lastT; lastT = now; if (n++ > 1 && ((calm = gap <= STEP ? calm + 1 : 0) > 1 || now - t1 > WAIT)) { const at = document.timeline.currentTime; anims.forEach(a => { a.startTime = at; }); waited = now - t1; t0 = hbL = pnow(); hbT = setInterval(() => { const x = pnow(); hold = Math.max(hold, x - hbL - 50); hbL = x; }, 50); beat(); return; } p.raf = requestAnimationFrame(tick);
    };
    // once it runs, no frame of it is this code's: a timer wakes at each moment a number changes, reads the clock and writes the number
    const beats = [...new Set(nums.flatMap(o => o.at).concat([tEnd, T]).map(x => Math.ceil(x)))].sort((x, y) => x - y);
    const beat = () => { if (play !== p) return; const ms = master.currentTime == null ? T : master.currentTime; update(ms); if (ms >= T) { play = null; report('ran to its end'); free(); still(); syLists(); return; } const next = beats.find(x => x > ms); p.tm = setTimeout(beat, Math.max(4, (next == null ? T : next) - ms + 2)); };
    p.raf = requestAnimationFrame(tick);
    } catch (e) { // the setup failed (a browser that takes these animations otherwise): the page's side as it was, and the earlier play runs
      if (PR && PR.kind === 'cover') PR = null; free(); still(); if (chip) chip.classList.remove('gone'); flyErr = String(e && e.message || e).slice(0, 120); playYear(body, R);
    } }, cut => { if (cut) still(); });
  }
  // The day to remember: the day's spots that have a position, numbered in the order they were made, the dashed line running from one
  // to the next. The ground (the day's neighborhoods tinted and named) is drawn once; a frame copies it and draws the line and the pins
  function playDay(body, R, still) {
    const cv = body.querySelector('canvas.lk-sydaymap'), d = R.day; if (!cv || !d || !canMap()) return;
    const Wc = cv.clientWidth, Hc = cv.clientHeight, A2 = d.at.map(q => { const a = q && Geom.proj(q); return a && isFinite(a[0]) && isFinite(a[1]) ? a : null; }), ok = A2.filter(Boolean); if (!Wc || !Hc || !ok.length) return;
    const bb = ok.reduce((b, a) => [Math.min(b[0], a[0]), Math.min(b[1], a[1]), Math.max(b[2], a[0]), Math.max(b[3], a[1])], [Infinity, Infinity, -Infinity, -Infinity]), min = 2200 / Geom.UNIT_M, bw = Wc * .5, bh = Hc * .44; // the spots in the middle half, at least ~2 km across
    const k = Math.min(bw / Math.max(bb[2] - bb[0], min), bh / Math.max(bb[3] - bb[1], min * bh / bw)), cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, dpr = 2, pal = themed(cv), g = geo(), seen = inSight(k, cx, cy, Wc, Hc), mine = new Set(d.hoods);
    const W = cv.width = Math.round(Wc * dpr), H = cv.height = Math.round(Hc * dpr), c = cv.getContext('2d'), base = layerOf(W, H), bc = base.getContext('2d'), warm = mix(pal.hot, pal.land, .3);
    const P = []; A2.forEach((a, i) => { if (a) P.push({ x: (a[0] - cx) * k + Wc / 2, y: (a[1] - cy) * k + Hc / 2, n: i + 1 }); });
    bc.setTransform(dpr, 0, 0, dpr, 0, 0); bc.fillStyle = pal.water; bc.fillRect(0, 0, Wc, Hc); bc.setTransform(k * dpr, 0, 0, k * dpr, (Wc / 2 - cx * k) * dpr, (Hc / 2 - cy * k) * dpr);
    bc.fillStyle = pal.other; bc.fill(g.other); bc.fillStyle = pal.water; bc.fill(g.water);
    for (const [name, h] of seen) { bc.fillStyle = mine.has(name) ? warm : pal.land; bc.fill(h.path); }
    bc.lineWidth = .9 / k; bc.strokeStyle = pal.seam; for (const [, h] of seen) bc.stroke(h.path);
    bc.lineWidth = 1.5 / k; bc.strokeStyle = pal.edge; for (const [name, h] of seen) if (mine.has(name)) bc.stroke(h.path);
    bc.lineWidth = 1 / k; bc.strokeStyle = pal.coast; bc.stroke(g.coast); bc.setTransform(dpr, 0, 0, dpr, 0, 0);
    // each of the day's neighborhoods named where the name is clearest of the route (a name is wide: a miss up or down counts double)
    bc.font = '700 10.5px Figtree, "Avenir Next", sans-serif'; bc.textAlign = 'center'; bc.textBaseline = 'middle'; bc.lineJoin = 'round'; bc.lineWidth = 4; bc.strokeStyle = warm; bc.fillStyle = mix(pal.hot, pal.dot, .75); try { bc.letterSpacing = '1.2px'; } catch (e) {}
    const segD = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a.x - dx * t, (y - a.y - dy * t) * 2.2); }, clear = (x, y) => Math.min(...P.map((q, i) => i ? segD(x, y, P[i - 1], q) : Math.hypot(x - q.x, (y - q.y) * 2.2)));
    for (const [name, h] of seen) { if (!mine.has(name)) continue; const text = name.toUpperCase(), w = bc.measureText(text).width / 2, X = t => Math.max(w + 8, Math.min(Wc - w - 8, ((h.bb[0] + (h.bb[2] - h.bb[0]) * t) - cx) * k + Wc / 2)), Y = t => Math.max(14, Math.min(Hc - 14, ((h.bb[1] + (h.bb[3] - h.bb[1]) * t) - cy) * k + Hc / 2));
      const at = [[.5, .5], [.5, .16], [.5, .84], [.5, .3], [.5, .7], [.28, .3], [.72, .3], [.28, .7], [.72, .7], [.3, .16], [.7, .16], [.3, .84], [.7, .84]].map(([a, b]) => [X(a), Y(b)]).map(q => [q, Math.min(clear(q[0] - w, q[1]), clear(q[0], q[1]), clear(q[0] + w, q[1]))]).sort((a, b) => b[1] - a[1])[0][0];
      bc.strokeText(text, at[0], at[1]); bc.fillText(text, at[0], at[1]); }
    try { bc.letterSpacing = '0px'; } catch (e) {}
    const RUN = 1500, POP = 260, seg = P.slice(1).map((q, i) => Math.hypot(q.x - P[i].x, q.y - P[i].y)), total = seg.reduce((a, b) => a + b, 0) || 1, reach = [0]; seg.forEach(s => reach.push(reach[reach.length - 1] + s / total)); const when = reach.map(r => RUN * (1 - Math.cbrt(1 - r))); // how far along the line each spot is, and when the line gets there
    c.font = '800 13px "Bricolage Grotesque", "Avenir Next", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineCap = 'round';
    const frame = ms => {
      const u = ms >= RUN ? 1 : easeOut(ms / RUN), end = ms >= RUN + POP;
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (P.length > 1) { c.setLineDash([5, 6]); c.lineWidth = 2; c.strokeStyle = pal.route; c.beginPath(); c.moveTo(P[0].x, P[0].y);
        for (let i = 1; i < P.length; i++) { if (u >= reach[i]) c.lineTo(P[i].x, P[i].y); else { const f = (u - reach[i - 1]) / (reach[i] - reach[i - 1] || 1); if (f > 0) c.lineTo(P[i - 1].x + (P[i].x - P[i - 1].x) * f, P[i - 1].y + (P[i].y - P[i - 1].y) * f); break; } }
        c.stroke(); c.setLineDash([]); }
      for (let i = 0; i < P.length; i++) { if (u < reach[i]) break; const q = P[i], age = end ? POP : ms - when[i], s = age >= POP ? 1 : Math.max(.05, backOut(age / POP)); c.fillStyle = pal.ring; c.beginPath(); c.arc(q.x, q.y, 14 * s, 0, 7); c.fill(); c.fillStyle = pal.hot; c.beginPath(); c.arc(q.x, q.y, 11.5 * s, 0, 7); c.fill(); if (s > .6) { c.fillStyle = '#fff'; c.fillText(String(q.n), q.x, q.y + .5); } }
      return !end;
    }, free = () => { base.width = 0; };
    if (still || reduced()) { frame(RUN + POP); free(); } else { frame(0); pfKind = 'day'; runPlay(frame, free); }
  }
  function syClick(ev) {
    const b = ev.target.closest('button, a'), k = b && b.dataset.sy; if (b && b.disabled) return;
    if (!b && ev.target.closest('.lk-pf')) { ev.target.closest('.lk-pf').remove(); return; }
    if (!b && ev.target.closest('.lk-syh b')) { const t = pnow(); pfTaps = t - pfTapT < 700 ? pfTaps + 1 : 1; pfTapT = t; if (pfTaps > 2) { pfTaps = 0; pfShow(); } return; } // the app's name on the top line: three quick taps show what the plays cost here
    if (k === 'close') closeStory(); else if (k === 'prev') showCard(sy.i - 1); else if (k === 'next') showCard(sy.i + 1); else if (k === 'again') { showCard(0); sy.el.firstChild.focus({ preventScroll: true }); }
    else if (k === 'days') { closeStory(); backToTimeline(); } else if (b && b.dataset.lk === 'share') share(sy.el);
    else if (!b) { const r = sy.el.firstChild.getBoundingClientRect(); if (ev.clientX < r.left || ev.clientX > r.right) closeStory(); else showCard(sy.i + (ev.clientX - r.left < r.width / 3 ? -1 : 1)); } // beside the card on a wide screen: the backdrop closes it
  }
  function syKey(e) { // on the document, before anything else hears the key
    if (!sy) return false; if (e.altKey || e.ctrlKey || e.metaKey) return false; // the browser's own (Alt and Left is its Back)
    if (e.key === 'Escape') closeStory(); else if (e.key === 'ArrowRight') showCard(sy.i + 1); else if (e.key === 'ArrowLeft') showCard(sy.i - 1);
    else if (e.key === 'Tab') { const f = [...sy.el.querySelectorAll('button:not([disabled]), a[href]')].filter(x => x.getClientRects().length), a = document.activeElement, at = f.indexOf(a); if (!f.length) return true; if (!sy.el.contains(a) || at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return true; } // the focus stays in the story
    else return true;
    e.preventDefault(); return true;
  }

  // ---------- the image: 1080 x 1350, light palette, drawn once the fonts are in ----------
  // The period in large type and a tilted stamp, the map in a frame with up to three prints of the period's photos down its right, the
  // sentence, two records and the top spot, the wordmark. made: the image being drawn or drawn last, for these words and numbers (sk)
  // and this photo count (nph); ready: the last one finished, which the Share tap hands to the share sheet at once (a tap's permission
  // does not survive waiting for a drawing)
  let made = null, ready = null;
  const printOwners = R => R.rated.concat(R.uniq.filter(e => !e.rating)).slice(0, IMGN); // the spots a print may come from: the best-rated first
  function prepare(p) {
    const R = recap(p), s = R.s, sk = p + '|' + JSON.stringify([ledeParts(R), R.recs.map(r => [r.k, r.v, r.d]), R.expl && R.expl.text, printOwners(R).map(e => [e.key, e.name, e.rating]), s.hoods, s.ents.map(e => e.key), R.pts]); // a spot renamed, rated again or moved on the map is another picture
    if (made && made.p === p && made.sk === sk && (made.busy || made.nph === phNum(new Set(ownersOf(s.ents)), p))) return;
    const job = made = { p, sk, busy: true, failed: false, nph: null }, name = `seven-by-seven-${p}.png`;
    printOwners(R).forEach(e => listOf(e.owner)); // the image's lists join the queue first
    draw(p, R, job).then(c => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('no image')), 'image/png'))).then(b => {
      job.busy = false; const r = { file: new File([b], name, { type: 'image/png' }), url: URL.createObjectURL(b), name };
      if (made !== job) { URL.revokeObjectURL(r.url); return; }
      const old = ready; ready = { p, sk, r }; shareBtn(); if (old) setTimeout(() => { if (!document.querySelector(`[src="${old.r.url}"], [href="${old.r.url}"]`)) URL.revokeObjectURL(old.r.url); }, 60000); // shareBtn has moved the previews to the new one; a Save link still on screen keeps the old
    }, e => { job.busy = false; job.failed = true; console.warn('recap image failed', e); shareBtn(); });
  }
  const isReady = () => !!(ready && made && ready.p === period && ready.sk === made.sk);
  function shareBtn() { // 'Preparing the image' (disabled) until an image for these words and numbers is ready; the previews show it
    const ok = isReady(), bad = !ok && made && made.failed;
    for (const root of [A.panel, sy && sy.el]) { if (!root) continue;
      root.querySelectorAll('[data-lk="share"]').forEach(b => { b.disabled = !ok; b.textContent = ok ? 'Share as image' : bad ? 'Could not make the image' : 'Preparing the image'; if (ok || bad) b.removeAttribute('aria-busy'); else b.setAttribute('aria-busy', 'true'); });
      if (ok) root.querySelectorAll('[data-lk-pv]').forEach(el => { if (el.querySelector(`[src="${ready.r.url}"]`)) return; const img = new Image(); img.alt = el.dataset.lkAlt || ''; img.width = W; img.height = H; img.src = ready.r.url; el.replaceChildren(img); });
    }
  }
  async function fonts() {
    if (!document.fonts) return;
    try { await Promise.all(['700 100px "Bricolage Grotesque"', '600 40px "Bricolage Grotesque"', '400 28px Figtree', '500 28px Figtree', '600 28px Figtree', '700 28px Figtree'].map(f => document.fonts.load(f, 'Seven by Seven 0123456789'))); await document.fonts.ready; } catch (e) {}
  }
  const loadImg = src => new Promise(res => { if (!src) { res(null); return; } const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i.naturalWidth ? i : null)); i.onerror = () => res(null); i.src = src; }); // a photo that fails is left out
  async function printsFor(R, p) { // up to three prints: a photo from the period of the best-rated spots that have one, no photo twice (thumbnails)
    if (!photosOn()) return [];
    const es = printOwners(R), lists = await Promise.all(es.map(e => listOf(e.owner))), used = new Set(), out = [];
    for (let i = 0; i < es.length && out.length < 3; i++) { const ph = lists[i].find(x => x.t && (photoDay(x) || '').startsWith(p) && !used.has(x.t)); if (ph) { used.add(ph.t); out.push({ name: es[i].name, t: ph.t }); } }
    const ims = await Promise.all(out.map(o => loadImg(o.t))); return out.map((o, i) => ({ name: o.name, im: ims[i] })).filter(o => o.im);
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fit(g, text, max) { if (g.measureText(text).width <= max) return text; const cs = Array.from(text); while (cs.length > 1 && g.measureText(cs.join('') + '…').width > max) cs.pop(); return cs.join('').trimEnd() + '…'; } // by code point: never half an emoji
  const spaced = (g, px) => { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; };
  function lines(g, text, max, n) { // text in at most n lines of max px, by words; the last line cut with an ellipsis
    const out = []; let line = '';
    for (const w of String(text).split(/\s+/).filter(Boolean)) { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > max) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line); if (out.length > n) out.splice(n - 1, out.length, out.slice(n - 1).join(' '));
    return out.map(l => fit(g, l, max));
  }
  const PRINTS = [[34, -64, 4], [-22, 168, -3], [52, 398, 2.5]]; // a print: in from the map's right edge, down from its top, its tilt in degrees
  async function draw(p, R, job) {
    await fonts();
    const prints = await printsFor(R, p); job.nph = photosOn() ? phNum(new Set(ownersOf(R.s.ents)), p) : '0'; // the photo count as known now ('37+' while lists are still out)
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), L = LIGHT, X = 72, Rt = W - 72, DEEP = '#c9481a', D = '"Bricolage Grotesque", "Avenir Next", "Helvetica Neue", Arial, sans-serif', F = 'Figtree, "Avenir Next", "Helvetica Neue", Arial, sans-serif'; // DEEP: the accent, dark enough for the small labels
    g.fillStyle = L.paper; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    // the passport stamp, then the period beside it: a year at 236 px, a month's name as large as fits
    const st = R.yr ? 'THE YEAR · RECAP' : p.slice(0, 4) + ' · RECAP'; g.font = `700 25px ${D}`; spaced(g, 3); const sw = g.measureText(st).width + 38;
    g.save(); g.translate(Rt - sw / 2 - 6, 116); g.rotate(5 * Math.PI / 180); g.strokeStyle = L.accent; g.fillStyle = L.accent; g.lineWidth = 4; rr(g, -sw / 2, -30, sw, 58, 10); g.stroke(); g.lineWidth = 1.5; g.globalAlpha = .45; rr(g, -sw / 2 + 8, -22, sw - 16, 42, 5); g.stroke(); g.globalAlpha = 1;
    g.textAlign = 'center'; g.fillText(st, 1.5, 9); g.restore(); g.textAlign = 'left';
    const title = R.yr ? p : mon(p), room = Rt - X - sw - 36; let fs = R.yr ? 236 : 150; g.fillStyle = L.ink;
    for (;;) { g.font = `700 ${fs}px ${D}`; spaced(g, -fs * .05); if (fs <= 72 || g.measureText(title).width <= room) break; fs -= 4; }
    g.fillText(fit(g, title, room), X - fs * .04, R.yr ? 232 : 182); spaced(g, 0);
    // the map in its frame: with prints the fit keeps to the left, clear of them
    const mx = X, my = R.yr ? 285 : 252, mw = Rt - X, mh = 889 - my, mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
    const drawn = paintMap(mc.getContext('2d'), mw, mh, 1, R, PRINT, prints.length ? { ax: .36, mw: .62, mh: .9, dot: 6, route: !R.yr } : { mw: .86, mh: .88, dot: 6, route: !R.yr });
    g.save(); rr(g, mx, my, mw, mh, 28); g.clip(); if (drawn) g.drawImage(mc, mx, my); else { g.fillStyle = L.paper2; g.fillRect(mx, my, mw, mh); } g.restore(); mc.width = mc.height = 0;
    g.strokeStyle = L.line2; g.lineWidth = 2; rr(g, mx, my, mw, mh, 28); g.stroke();
    prints.forEach((pr, i) => {
      const [dr, dt, deg] = PRINTS[i], pw = 270, phh = 233, iw = 248, ih = 180, im = pr.im, k = Math.max(iw / im.naturalWidth, ih / im.naturalHeight), sw2 = iw / k, sh2 = ih / k;
      g.save(); g.translate(mx + mw - dr - pw / 2, my + dt + phh / 2); g.rotate(deg * Math.PI / 180);
      g.shadowColor = 'rgba(20, 16, 10, .34)'; g.shadowBlur = 30; g.shadowOffsetY = 16; g.fillStyle = '#fff'; rr(g, -pw / 2, -phh / 2, pw, phh, 5); g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = L.paper3; g.fillRect(-iw / 2, -phh / 2 + 11, iw, ih); g.drawImage(im, (im.naturalWidth - sw2) / 2, (im.naturalHeight - sh2) / 2, sw2, sh2, -iw / 2, -phh / 2 + 11, iw, ih);
      g.fillStyle = L.ink; g.font = `700 21px ${D}`; g.fillText(fit(g, pr.name, iw - 4), -iw / 2 + 2, -phh / 2 + 11 + ih + 28); g.restore();
    });
    // the sentence, its numbers in the accent: on one line, else broken between two of its parts where the lines come out most even
    const parts = ledeParts(R), runs = parts.map(([n, t], i) => [i && i === parts.length - 1 ? 'and ' : '', String(n), ' ' + t + (i === parts.length - 1 ? '.' : i === parts.length - 2 ? '' : ',')]);
    let lf = 50, lay = null;
    for (;;) {
      g.font = `700 ${lf}px ${D}`; spaced(g, -lf * .03); const sp = g.measureText(' ').width, ws = runs.map(r => r.reduce((t, x) => t + g.measureText(x).width, 0)), sum = (a, b) => ws.slice(a, b).reduce((t, x) => t + x, 0) + sp * Math.max(0, b - a - 1);
      if (sum(0, runs.length) <= Rt - X) lay = [[0, runs.length]]; else for (let i = 1; i < runs.length; i++) { const w = Math.max(sum(0, i), sum(i, runs.length)); if (w <= Rt - X && (!lay || w < lay.w)) { lay = [[0, i], [i, runs.length]]; lay.w = w; } }
      if (lay || lf <= 30) break; lf -= 4;
    }
    (lay || [[0, runs.length]]).forEach(([a, b], li, all) => { let x = X; const y = (all.length === 1 ? 1000 : 971) + li * lf * 1.1, sp = g.measureText(' ').width; for (let i = a; i < b; i++) { runs[i].forEach((t, j) => { g.fillStyle = j === 1 ? L.accent : L.ink; g.fillText(t, x, y); x += g.measureText(t).width; }); x += sp; } });
    spaced(g, 0);
    // under a rule: the first two records, then the top spot (a third record with no rated spot)
    g.strokeStyle = L.line2; g.lineWidth = 2; g.beginPath(); g.moveTo(X, 1066); g.lineTo(Rt, 1066); g.stroke();
    const top = R.rated[0], cols = R.recs.filter(r => !(top && r.k === 'The regular' && r.loc && r.loc.spot === top.id)).slice(0, top ? 2 : 3).map(r => [r.k, r.v, r.d]); if (top) cols.push(['Top of the list', top.name, stars(top.rating), 1]); // (the regular is often the top spot too: it is named once)
    if (!cols.length) { if (R.s.visits) cols.push(['Visits', String(R.s.visits), 'to ' + plural(R.uniq.length, 'spot')]); if (R.s.places) cols.push(['Places walked', String(R.s.places), '']); } // a thin period with no record: its plain counts, not an empty band
    const gap = 28, cw = (Rt - X - gap * 2) / 3;
    cols.forEach(([k, v, d, st2], i) => {
      const x = X + i * (cw + gap); g.fillStyle = DEEP; g.font = `700 17px ${D}`; spaced(g, 2); g.fillText(fit(g, k.toUpperCase(), cw), x, 1106); spaced(g, 0);
      g.fillStyle = L.ink; g.font = `700 32px ${D}`; g.fillText(fit(g, v, cw), x, 1144);
      if (st2) { g.fillStyle = L.star; g.font = `400 24px ${F}`; spaced(g, 3); g.fillText(d, x, 1179); spaced(g, 0); } else { g.fillStyle = L.muted; g.font = `400 22px ${F}`; lines(g, d, cw, 2).forEach((l, j) => g.fillText(l, x, 1177 + j * 28)); }
    });
    g.font = `700 30px ${D}`; g.fillStyle = L.ink; g.fillText('Seven by Seven', X, 1288); g.fillStyle = L.accent; g.fillText('.', X + g.measureText('Seven by Seven').width, 1288);
    if (R.expl) { g.font = `500 22px ${F}`; g.fillStyle = L.muted; g.textAlign = 'right'; g.fillText(fit(g, R.expl.text, 560), Rt, 1286); g.textAlign = 'left'; }
    return c;
  }
  // the Share tap, on the page or in the story (root): the ready image goes to the share sheet inside the tap itself (nothing awaited
  // first); no file sharing, or a refusal that is not the user cancelling, shows how to save the picture instead
  function share(root) {
    const p = period; if (!isReady()) return;
    const r = ready.r, files = [r.file]; let can = false; root = root || A.panel;
    try { can = !!(navigator.canShare && navigator.share && navigator.canShare({ files })); } catch (e) {}
    if (!can) { fallback(root, p, r); return; }
    let sh; try { sh = navigator.share({ files, title: 'Seven by Seven · ' + periodName(p) }); } catch (e) { fallback(root, p, r); return; }
    Promise.resolve(sh).catch(e => { if (!(e && e.name === 'AbortError')) fallback(root, p, r); });
  }
  function fallback(root, p, r) { // on the page the picture itself, to press and hold; the story already shows it (data-lk-slim)
    const out = root.isConnected && root.querySelector('.lk-out'); if (!out || period !== p) return; const slim = out.hasAttribute('data-lk-slim');
    out.innerHTML = `${slim ? '' : `<img src="${r.url}" alt="The recap of ${A.esc(periodName(p))} as an image" width="${W}" height="${H}">`}<p class="lk-hold">Press and hold the image to save it</p><div class="actions"><a class="btn sm" href="${r.url}" download="${A.esc(r.name)}">Save image</a></div>`;
    out.hidden = false; if (!slim) out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- events: one delegated listener on the panel for everything this file draws ----------
  function onClick(ev) {
    const b = ev.target.closest('[data-lk], [data-lk-go], [data-lk-year], [data-lk-jump], [data-lk-recap], [data-lk-rm], [data-lk-yes], [data-lk-no]'); if (!b || !A.panel.contains(b) || b.disabled) return;
    const id = A.state.loc.spot, li = b.closest('li');
    if (b.dataset.lkGo) { let l = null; try { l = JSON.parse(b.dataset.lkGo); } catch (e) {} if (l) { if (A.state.view === 'timeline') openFrom(l); else A.go(l, { tap: true }); } return; }
    if (b.dataset.lkYear) { year = b.dataset.lkYear; renderTimeline(); A.panel.scrollTop = 0; remember(); if (window.Motion) Motion.swap(A.panel.children); return; } // the year's months fade in (js/motion.js)
    if (b.dataset.lkJump) { if (b.getAttribute('aria-disabled') !== 'true') jump(b.dataset.lkJump); return; }
    if (b.dataset.lkRecap) { const yc = !!b.closest('#lk-yr'); tapAt = pnow(); hold = yc && A.isPhone(); openRecap(b.dataset.lkRecap); if (yc) openStory(b.dataset.lkRecap); if (hold && !sy) { hold = false; renderRecap(); } return; } // the year card on the first screen: the year's page, and its story over it
    if (b.dataset.lkRm) { li.querySelector('.lk-dv').hidden = true; li.querySelector('.lk-rmq').hidden = false; li.querySelector('[data-lk-no]').focus(); return; }
    if (b.hasAttribute('data-lk-no')) { li.querySelector('.lk-rmq').hidden = true; li.querySelector('.lk-dv').hidden = false; li.querySelector('[data-lk-rm]').focus(); return; }
    if (b.dataset.lkYes) { removeVisit(id, b.dataset.lkYes); return; }
    const k = b.dataset.lk, add = A.panel.querySelector('#lk-add'), other = A.panel.querySelector('[data-lk="other"]');
    if (k === 'again') addVisit(id, today());
    else if (k === 'other' && add) { add.hidden = !add.hidden; other.setAttribute('aria-expanded', String(!add.hidden)); if (!add.hidden) add.querySelector('input').focus(); }
    else if (k === 'cancel' && add) { add.hidden = true; other.setAttribute('aria-expanded', 'false'); other.focus(); }
    else if (k === 'add' && add) addVisit(id, add.querySelector('input').value);
    else if (k === 'dates') { const l = A.panel.querySelector('#lk-dates'); if (!l) return; l.hidden = !l.hidden; datesOpen = l.hidden ? null : id; b.setAttribute('aria-expanded', String(!l.hidden)); if (!l.hidden && window.Motion) Motion.reveal(l); }
    else if (k === 'otd-off') { try { localStorage.setItem(DISMISS, today()); } catch (e) {} const c = A.panel.querySelector('#lk-otd'); if (c) c.remove(); A.toast('Hidden until tomorrow', 2200); }
    else if (k === 'yr-off') { try { localStorage.setItem(YEAR_OFF, b.dataset.lkY); } catch (e) {} const c = A.panel.querySelector('#lk-yr'); if (c) c.remove(); A.toast('Hidden until next December', 2200); }
    else if (k === 'share') share();
    else if (k === 'story') { tapAt = pnow(); openStory(period, b); }
  }
  function onKey(e) {
    const t = e.target;
    if (t.id === 'lk-day') {
      if (e.key === 'Enter') { e.preventDefault(); addVisit(A.state.loc.spot, t.value); }
      else if (e.key === 'Escape') { e.stopPropagation(); const add = A.panel.querySelector('#lk-add'), other = A.panel.querySelector('[data-lk="other"]'); add.hidden = true; other.setAttribute('aria-expanded', 'false'); other.focus(); }
    } else if (t.dataset && t.dataset.lkDay) {
      if (e.key === 'Enter') { e.preventDefault(); commitDay(t, true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); t.value = t.dataset.lkDay; } // the old date back; the field keeps the focus
    }
  }
  function init(o) {
    A = o;
    A.panel.addEventListener('click', onClick);
    A.panel.addEventListener('keydown', onKey);
    A.panel.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.lkDay) commitDay(e.target, false); });
    document.addEventListener('keydown', e => { if (sy) { if (syKey(e)) e.stopImmediatePropagation(); return; } if (e.key === 'Escape' && A.state.view === 'recap' && !document.querySelector('dialog[open]') && !(e.target.matches && e.target.matches('input, textarea, select'))) { e.stopImmediatePropagation(); backFromRecap(); } }, true); // the story's keys first; Escape on a recap: back to the timeline (a month opened from its year: to that year), not the first screen
    window.addEventListener('popstate', closeStory); // Back with the story open: it goes
    document.addEventListener('click', e => { // the header's Back on a screen opened from the timeline: back to it, not up a level, once
      if (!e.target.closest || !e.target.closest('#head .up')) return;
      const wait = leaving > Date.now(); if (!wait) leaving = 0; if (!wait && !onFrom()) return;
      e.stopImmediatePropagation(); e.preventDefault(); if (wait) return;
      leaving = Date.now() + 2000; history.back();
    }, true);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retint); // the maps take the new colours
    let rz = 0, vw = innerWidth, vh = innerHeight; window.addEventListener('resize', () => { if (PR) PR.resize++; clearTimeout(rz); rz = setTimeout(() => { if (innerWidth === vw && innerHeight === vh) return; vw = innerWidth; vh = innerHeight; remap(); }, 200); }); // (a resize event that changed no size, as a phone's browser sends, cuts no play short) // a turned phone, a resized window: the recap's maps at their new size
    if (typeof MutationObserver === 'function') new MutationObserver(retint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); // and when the app's own appearance flips (Settings, or the Sky at dusk)
  }
  // app.js render(), with every view but the log form and the spots list: draws the timeline or the recap, and lets go of them otherwise
  function view(v) {
    const was = shown; shown = v; if (PR) PR.views++;
    if (v !== 'recap' && io) { io.disconnect(); io = null; }
    if (v !== 'timeline') leave(); if (v !== 'recap') { recapOwners = recapR = upTo = null; closeStory(); }
    if (v === 'timeline') { if (was !== 'timeline' && was !== 'recap') year = keepYear; keepYear = null; renderTimeline(); return true; } // from anywhere but the timeline or a recap: this year (or the year it was on, back from a screen opened from it)
    if (v === 'recap' && period) { renderRecap(); return true; }
    return false;
  }
  return { init, view, popped, card, stamp, spotBlock, carry, join, markBeen, setLatest, photoOffer, photoDate, visitsOf, today, debug: { clean, okDay, okRead, entries, matches, stats, recap, prepare, open: openRecap, story: () => sy && { i: sy.i, n: sy.cards.length, ids: sy.cards.map(c => c.id), playing: !!play }, get ready() { return isReady(); }, image: () => isReady() ? ready.r : null, queue: () => ({ busy, waiting: waiting.length, known: known.size }), fit, io: () => !!(io || tio), sharp: () => ({ alive: sharp.size, queued: sq.length, busy: sBusy, on: !!vis }) } };
})();
