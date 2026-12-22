// Looking back: repeat visits on a spot, the timeline (everything with a date, newest first, month by month), "on this day" on the
// first screen, and the recap of a month or a year, shareable as an image.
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
// isPhone, look, VERDICT }) from app.js.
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
  let tlOwn = null, recapOwners = null; // what is on screen: the timeline's owners (owner -> the days whose cards use it), the recap's owners
  function heard(owner) { // a list landed: the cards and counts on screen that use it
    const ds = tlOwn && tlOwn.get(owner); if (ds) for (const d of ds) fill(d);
    if (recapOwners && recapOwners.has(owner)) { const b = A.panel.querySelector('[data-lk-phn]'); if (b) b.textContent = phNum(recapOwners, period); }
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
  const thumb = (e, extra) => { const l = look(e); return `<span class="lk-th" style="--c:${l.c}" aria-hidden="true"${photosOn() ? ` data-lk-th="${A.esc(e.owner)}" data-date="${e.date}"` : ''}${extra || ''}><i>${l.e}</i></span>`; };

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
  let period = null;
  function stats(p) {
    const all = entries(), ents = all.filter(e => e.date.startsWith(p)), visits = ents.filter(e => e.t === 'spot');
    const latest = new Map(); for (const e of visits) if (!latest.has(e.id)) latest.set(e.id, e); // newest first: each spot's last visit in the period
    const top = [...latest.values()].filter(e => e.rating > 0).sort((a, b) => b.rating - a.rating || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || a.name.localeCompare(b.name)).slice(0, 3);
    const first = new Map(); for (const e of all) { if (!Object.hasOwn(A.IDX, e.hood)) continue; if (!first.has(e.hood) || e.date < first.get(e.hood)) first.set(e.hood, e.date); } // every place's first entry of any kind
    const hoods = [...first.keys()].filter(h => first.get(h).startsWith(p)).sort((a, b) => a.localeCompare(b));
    return { ents, places: ents.filter(e => e.t === 'place').length, spots: visits.filter(e => e.n === 0).length, visits: visits.length, top, hoods };
  }
  const stars = r => '★'.repeat(r);
  const imgOwners = s => [...new Set(s.top.map(e => e.owner).concat(s.ents.map(e => e.owner)))]; // the top-rated spots first
  function renderRecap() {
    const P = A.panel, p = period, s = stats(p), name = periodName(p);
    A.setHead({ eyebrow: p.length === 4 ? 'Recap · the year' : 'Recap · the month', title: A.esc(name), onBack: backToTimeline, tools: [] });
    recapOwners = photosOn() ? new Set(ownersOf(s.ents)) : null;
    const num = (n, label, extra) => `<div><b${extra || ''}>${n}</b><span>${label}</span></div>`;
    P.innerHTML = `<div class="lk-nums">${num(s.places, s.places === 1 ? 'place walked' : 'places walked')}${num(s.spots, s.spots === 1 ? 'new spot' : 'new spots')}${num(s.visits, s.visits === 1 ? 'visit' : 'visits')}${num(recapOwners ? phNum(recapOwners, p) : 0, 'photos', ' data-lk-phn')}</div>
      ${s.top.length ? `<h3>Top rated</h3><ul class="rows">${s.top.map(e => `<li><button type="button" class="row lk-row" data-lk-go='${A.attr(e.loc)}'>${thumb(e)}<span class="nm">${A.esc(e.name)}<small>${A.esc([A.KINDS[e.kind].label, e.sub || e.hood].filter(Boolean).join(' · '))}</small></span><span class="rt lk-stars" role="img" aria-label="${e.rating} of 5 stars">${stars(e.rating)}</span></button></li>`).join('')}</ul>` : ''}
      ${s.hoods.length ? `<h3>New neighborhoods <span class="n">${s.hoods.length}</span></h3><div class="textlinks">${s.hoods.map(h => `<button type="button" data-lk-go='${A.attr({ hood: h })}'>${A.esc(h)}</button>`).join('')}</div>` : ''}
      <div class="actions lk-share"><button type="button" class="btn primary" data-lk="share">Share as image</button></div>
      <div class="lk-out" id="lk-out" hidden></div>`;
    lazy(P);
    prepare(p); shareBtn(); // the image first (its lists go out first), then every list for the count; with the count complete the image is drawn again
    if (recapOwners) Promise.all([...recapOwners].map(listOf)).then(() => { if (period === p && A.state.view === 'recap') prepare(p); });
  }
  let tlY = 0; // where the timeline was scrolled to when a recap opened
  function openRecap(p) { tlY = A.state.view === 'timeline' ? A.panel.scrollTop : 0; period = p; A.go(A.state.loc, { view: 'recap', fly: false, replace: true, sheet: A.isPhone() ? 'full' : undefined }); } // from the year card on the first screen: the timeline's top
  function backToTimeline() { const y = tlY; A.go(A.state.loc, { view: 'timeline', fly: false, replace: true }); requestAnimationFrame(() => { A.panel.scrollTop = y; }); }

  // ---------- the image: 1080 x 1350, light palette, drawn once the fonts are in ----------
  // made: the image being drawn or drawn last, for these numbers (sk) and this photo count (nph); ready: the last one finished, which the
  // Share tap hands to the share sheet at once (a tap's permission does not survive waiting for a drawing)
  let made = null, ready = null;
  function prepare(p) {
    const s = stats(p), sk = p + '|' + JSON.stringify([s.places, s.spots, s.visits, s.top.map(e => e.key), s.hoods, s.ents.map(e => e.key)]);
    if (made && made.p === p && made.sk === sk && (made.busy || made.nph === phNum(new Set(ownersOf(s.ents)), p))) return;
    const job = made = { p, sk, busy: true, failed: false, nph: null }, name = `seven-by-seven-${p}.png`;
    imgOwners(s).slice(0, IMGN).forEach(listOf); // the image's lists join the queue first
    draw(p, s, job).then(c => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('no image')), 'image/png'))).then(b => {
      job.busy = false; const r = { file: new File([b], name, { type: 'image/png' }), url: URL.createObjectURL(b), name };
      if (made !== job) { URL.revokeObjectURL(r.url); return; }
      const old = ready; ready = { p, sk, r }; if (old) setTimeout(() => { if (!document.querySelector(`#lk-out [src="${old.r.url}"]`)) URL.revokeObjectURL(old.r.url); }, 60000);
      shareBtn();
    }, e => { job.busy = false; job.failed = true; console.warn('recap image failed', e); shareBtn(); });
  }
  const isReady = () => !!(ready && made && ready.p === period && ready.sk === made.sk);
  function shareBtn() { // 'Preparing the image' (disabled) until an image for these numbers is ready
    const b = A.panel.querySelector('[data-lk="share"]'); if (!b) return; const ok = isReady(), bad = !ok && made && made.failed;
    b.disabled = !ok; b.textContent = ok ? 'Share as image' : bad ? 'Could not make the image' : 'Preparing the image';
    if (ok || bad) b.removeAttribute('aria-busy'); else b.setAttribute('aria-busy', 'true');
  }
  async function fonts() {
    if (!document.fonts) return;
    try { await Promise.all(['700 100px "Bricolage Grotesque"', '600 40px "Bricolage Grotesque"', '400 28px Figtree', '500 28px Figtree', '600 28px Figtree', '700 28px Figtree'].map(f => document.fonts.load(f, 'Seven by Seven 0123456789'))); await document.fonts.ready; } catch (e) {}
  }
  const loadImg = src => new Promise(res => { if (!src) { res(null); return; } const i = new Image(); i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i.naturalWidth ? i : null)); i.onerror = () => res(null); i.src = src; }); // a photo that fails is left out
  async function photosFor(s, p) { // up to six thumbs of photos from the period: the top-rated spots first, then the rest, newest first; one per place or spot in turn
    const lists = await Promise.all(imgOwners(s).slice(0, IMGN).map(listOf));
    const per = lists.map(l => l.filter(x => x.t && (photoDay(x) || '').startsWith(p)).map(x => x.t));
    const out = []; for (let r = 0; out.length < 6 && per.some(l => l.length > r); r++) per.forEach(l => { if (out.length < 6 && l[r]) out.push(l[r]); });
    return (await Promise.all(out.map(loadImg))).filter(Boolean);
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fit(g, text, max) { if (g.measureText(text).width <= max) return text; const cs = Array.from(text); while (cs.length > 1 && g.measureText(cs.join('') + '…').width > max) cs.pop(); return cs.join('').trimEnd() + '…'; } // by code point: never half an emoji
  const spaced = (g, px) => { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; };
  async function draw(p, s, job) {
    await fonts();
    const imgs = await photosFor(s, p), nph = job.nph = photosOn() ? phNum(new Set(ownersOf(s.ents)), p) : '0'; // the photo count as known now ('37+' while lists are still out)
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), L = LIGHT, X = 96, R = W - 96, D = '"Bricolage Grotesque", "Avenir Next", "Helvetica Neue", Arial, sans-serif', F = 'Figtree, "Avenir Next", "Helvetica Neue", Arial, sans-serif';
    g.fillStyle = L.paper; g.fillRect(0, 0, W, H);
    g.strokeStyle = L.line2; g.lineWidth = 2; rr(g, 40, 40, W - 80, H - 80, 28); g.stroke(); // the postcard edge
    g.textBaseline = 'alphabetic';
    // the wordmark, and the passport stamp of the period
    g.font = `700 52px ${D}`; g.fillStyle = L.ink; g.fillText('Seven by Seven', X, 146); g.fillStyle = L.accent; g.fillText('.', X + g.measureText('Seven by Seven').width, 146);
    g.save(); g.translate(R - 120, 124); g.rotate(-5 * Math.PI / 180); g.globalAlpha = .86; g.font = `700 26px ${D}`; spaced(g, 3);
    const st = p.length === 4 ? 'RECAP ' + p : 'RECAP ' + dayOf(p + '-01', { month: 'short' }).toUpperCase() + ' ' + p.slice(0, 4), sw = g.measureText(st).width + 36;
    g.strokeStyle = L.accent; g.fillStyle = L.accent; g.lineWidth = 4; rr(g, -sw / 2, -30, sw, 58, 10); g.stroke(); g.lineWidth = 1.5; g.globalAlpha = .4; rr(g, -sw / 2 + 7, -23, sw - 14, 44, 6); g.stroke(); g.globalAlpha = .86;
    g.textAlign = 'center'; g.fillText(st, 0, 9); g.restore(); spaced(g, 0); g.textAlign = 'left';
    // the period
    g.fillStyle = L.ink; g.font = `700 108px ${D}`; g.fillText(fit(g, periodName(p), R - X), X - 4, 292);
    g.fillStyle = L.muted; g.font = `500 32px ${F}`; g.fillText(p.length === 4 ? 'The year in the logbook' : 'The month in the logbook', X, 346);
    // the numbers: each at 96 px, smaller until it fits its column
    const nums = [[s.places, s.places === 1 ? 'PLACE WALKED' : 'PLACES WALKED'], [s.spots, s.spots === 1 ? 'NEW SPOT' : 'NEW SPOTS'], [s.visits, s.visits === 1 ? 'VISIT' : 'VISITS'], [nph, nph === '1' ? 'PHOTO' : 'PHOTOS']], cw = (R - X) / 4;
    g.strokeStyle = L.line2; g.lineWidth = 2; g.beginPath(); g.moveTo(X, 404); g.lineTo(R, 404); g.moveTo(X, 590); g.lineTo(R, 590); g.stroke();
    nums.forEach(([n, l], i) => {
      const x = X + i * cw + (i ? 24 : 0), room = cw - (i ? 24 : 0) - 16, t = String(n); let fs = 96;
      if (i) { g.strokeStyle = L.line; g.beginPath(); g.moveTo(X + i * cw, 432); g.lineTo(X + i * cw, 562); g.stroke(); }
      g.fillStyle = i ? L.ink : L.accent; g.font = `700 ${fs}px ${D}`; while (fs > 32 && g.measureText(t).width > room) { fs -= 4; g.font = `700 ${fs}px ${D}`; }
      g.fillText(t, x, 516); g.fillStyle = L.muted; g.font = `600 18px ${F}`; spaced(g, 1.5); g.fillText(fit(g, l, cw - 28), x, 556); spaced(g, 0);
    });
    let y = 622;
    // up to six photos in a grid
    if (imgs.length) {
      const n = imgs.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = 16, wcell = (R - X - gap * (cols - 1)) / cols, hcell = Math.min(wcell * (cols === 1 ? .56 : cols === 2 ? .62 : .8), n > 3 ? (360 - gap) / 2 : 260); // room left under the grid for the top-rated spots
      imgs.forEach((im, i) => {
        const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), off = (cols - inRow) * (wcell + gap) / 2, x = X + off + (i % cols) * (wcell + gap), yy = y + r * (hcell + gap);
        const k = Math.max(wcell / im.naturalWidth, hcell / im.naturalHeight), sw2 = wcell / k, sh2 = hcell / k;
        g.save(); rr(g, x, yy, wcell, hcell, 18); g.clip(); g.fillStyle = L.paper3; g.fillRect(x, yy, wcell, hcell); g.drawImage(im, (im.naturalWidth - sw2) / 2, (im.naturalHeight - sh2) / 2, sw2, sh2, x, yy, wcell, hcell); g.restore();
      });
      y += rows * hcell + (rows - 1) * gap + 50;
    }
    // the best spots, then the first times
    const head = t => { g.fillStyle = L.muted; g.font = `600 22px ${F}`; spaced(g, 2.5); g.fillText(t, X, y); spaced(g, 0); y += 46; };
    if (s.top.length && y < H - 200) {
      head('TOP RATED');
      for (const e of s.top) { if (y > H - 150) break; g.fillStyle = L.star; g.font = `400 30px ${F}`; const sr = stars(e.rating), w = g.measureText(sr).width; g.fillText(sr, R - w, y); g.fillStyle = L.ink; g.font = `600 36px ${D}`; g.fillText(fit(g, e.name, R - X - w - 30), X, y); y += 54; }
      y += 18;
    }
    if (s.hoods.length && y < H - 170) {
      head(s.hoods.length === 1 ? 'A NEW NEIGHBORHOOD' : s.hoods.length + ' NEW NEIGHBORHOODS');
      const lim = H - 124; // the last baseline clear of the footer (its text sits at H - 84)
      g.fillStyle = L.ink2; g.font = `500 32px ${F}`; let line = '', lines = 0, more = false;
      for (const h of s.hoods) { const t = line ? line + ' · ' + h : h; if (g.measureText(t).width > R - X && line) { if (lines === 2 || y + 44 > lim) { more = true; break; } g.fillText(line, X, y); y += 44; lines++; line = h; } else line = t; }
      if (line && y <= lim) g.fillText(fit(g, more ? line + ' …' : line, R - X), X, y);
    }
    g.fillStyle = L.muted; g.font = `500 22px ${F}`; g.fillText('A trail map of the Bay Area', X, H - 84); g.fillStyle = L.accent; g.beginPath(); g.arc(R - 8, H - 92, 8, 0, Math.PI * 2); g.fill();
    return c;
  }
  // the Share tap: the ready image goes to the share sheet inside the tap itself (nothing awaited first); no file sharing, or a refusal
  // that is not the user cancelling, shows the picture to press and hold instead
  function share() {
    const p = period; if (!isReady()) return;
    const r = ready.r, files = [r.file]; let can = false;
    try { can = !!(navigator.canShare && navigator.share && navigator.canShare({ files })); } catch (e) {}
    if (!can) { fallback(p, r); return; }
    let sh; try { sh = navigator.share({ files, title: 'Seven by Seven · ' + periodName(p) }); } catch (e) { fallback(p, r); return; }
    Promise.resolve(sh).catch(e => { if (!(e && e.name === 'AbortError')) fallback(p, r); });
  }
  function fallback(p, r) {
    const out = A.panel.querySelector('#lk-out'); if (!out || period !== p) return;
    out.innerHTML = `<img src="${r.url}" alt="The recap of ${A.esc(periodName(p))} as an image" width="${W}" height="${H}"><p class="lk-hold">Press and hold the image to save it</p><div class="actions"><a class="btn sm" href="${r.url}" download="${A.esc(r.name)}">Save image</a></div>`;
    out.hidden = false; out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- events: one delegated listener on the panel for everything this file draws ----------
  function onClick(ev) {
    const b = ev.target.closest('[data-lk], [data-lk-go], [data-lk-year], [data-lk-jump], [data-lk-recap], [data-lk-rm], [data-lk-yes], [data-lk-no]'); if (!b || !A.panel.contains(b) || b.disabled) return;
    const id = A.state.loc.spot, li = b.closest('li');
    if (b.dataset.lkGo) { let l = null; try { l = JSON.parse(b.dataset.lkGo); } catch (e) {} if (l) { if (A.state.view === 'timeline') openFrom(l); else A.go(l, { tap: true }); } return; }
    if (b.dataset.lkYear) { year = b.dataset.lkYear; renderTimeline(); A.panel.scrollTop = 0; remember(); if (window.Motion) Motion.swap(A.panel.children); return; } // the year's months fade in (js/motion.js)
    if (b.dataset.lkJump) { if (b.getAttribute('aria-disabled') !== 'true') jump(b.dataset.lkJump); return; }
    if (b.dataset.lkRecap) { openRecap(b.dataset.lkRecap); return; }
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
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && A.state.view === 'recap' && !document.querySelector('dialog[open]') && !(e.target.matches && e.target.matches('input, textarea, select'))) { e.stopImmediatePropagation(); backToTimeline(); } }, true); // Escape on a recap: back to the timeline, not the first screen
    document.addEventListener('click', e => { // the header's Back on a screen opened from the timeline: back to it, not up a level, once
      if (!e.target.closest || !e.target.closest('#head .up')) return;
      const wait = leaving > Date.now(); if (!wait) leaving = 0; if (!wait && !onFrom()) return;
      e.stopImmediatePropagation(); e.preventDefault(); if (wait) return;
      leaving = Date.now() + 2000; history.back();
    }, true);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (tlRoot) A.panel.querySelectorAll('canvas[data-lk-drawn]').forEach(drawMap); }); // the month maps take the new colours
  }
  // app.js render(), with every view but the log form and the spots list: draws the timeline or the recap, and lets go of them otherwise
  function view(v) {
    const was = shown; shown = v;
    if (v !== 'recap' && io) { io.disconnect(); io = null; }
    if (v !== 'timeline') leave(); if (v !== 'recap') recapOwners = null;
    if (v === 'timeline') { if (was !== 'timeline' && was !== 'recap') year = keepYear; keepYear = null; renderTimeline(); return true; } // from anywhere but the timeline or a recap: this year (or the year it was on, back from a screen opened from it)
    if (v === 'recap' && period) { renderRecap(); return true; }
    return false;
  }
  return { init, view, popped, card, stamp, spotBlock, carry, join, markBeen, setLatest, photoOffer, photoDate, visitsOf, today, debug: { clean, okDay, okRead, entries, matches, stats, prepare, open: openRecap, get ready() { return isReady(); }, image: () => isReady() ? ready.r : null, queue: () => ({ busy, waiting: waiting.length, known: known.size }), fit, io: () => !!(io || tio), sharp: () => ({ alive: sharp.size, queued: sq.length, busy: sBusy, on: !!vis }) } };
})();
