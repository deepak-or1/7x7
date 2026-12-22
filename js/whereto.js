// "Where to?": the bookmarked (want to go) spots as a way to decide where to go. Filters (type, area, near me with walking times) and a
// walk of 2 to 6 chosen stops put in order. It reads the log and never writes it; its choices, the location from Near me included, live
// in this page's memory only (nothing in the log, nothing on the device). Distances are straight lines (app.js metres()), so they say "about".
// The way in is a row in a first screen's actions (app.js renderHome, act()), the view is state.view 'whereto' (app.js render() asks view()).
// init({ state, panel, map, sheet, Geom, U, KINDS, REGIONS, HOODS, IDX, AWAY, ICON, esc, setHead, render, go, locate, surprise, okLL,
//   metres, isBm, isPhone, spotQuery, extBtn, APPLE, areaAt, areaKey }) from app.js. areaAt(lon, lat): the map area a point is on, or null.
window.WhereTo = (() => {
  const WALK = 80, MI = 1609.344, MAX = 6; // metres walked in a minute; metres in a mile; the most stops a walk takes
  const RADIUS = { 15: 15, 30: 30, any: Infinity }, RLABEL = { 15: '15 min walk', 30: '30 min walk', any: 'Anywhere' };
  const SIGN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V3"/><path class="as" d="M12 5h6l2.5 2.5L18 10h-6"/><path d="M12 12H6l-2.5 2.5L6 17h6"/></svg>';
  let A = null, shown = false, was = null, live = null, dragging = false; // was: the sheet's height when the view opened (back to it on leaving)
  // this session's choices: they survive leaving the view and coming back, not a reload. pos: { lon, lat }, never stored
  const S = { kind: null, region: null, hood: null, fav: false, near: false, radius: 'any', pos: null, locErr: false, retryErr: false, locating: false, mode: 'list', sel: [], route: null, manual: false, shown: null, seen: new Set(), seenKey: '', round: 1, last: null }; // seen, round, last: Pick for us
  const own = (o, k) => !!o && typeof o === 'object' && typeof k === 'string' && Object.hasOwn(o, k);
  const spots = () => A.state.spots;
  // the map in play: an away map's own area, else the Bay's
  const area = () => A.areaKey(A.state.loc.region);
  // the log is anyone's to write: a spot needs real coordinates on the map in play to be listed; every field is checked before use
  const okSpot = sp => !!sp && typeof sp === 'object' && A.okLL(sp.lat, sp.lon) && A.areaAt(sp.lon, sp.lat) === area();
  const rating = sp => Math.max(0, Math.min(5, Math.floor(+sp.rating) || 0));
  const isFav = sp => (sp.status || 'been') === 'been' && rating(sp) >= 4;
  const inBase = sp => A.isBm(sp) || (S.fav && isFav(sp));
  const has = id => own(spots(), id) && okSpot(spots()[id]) && inBase(spots()[id]);
  const kindOf = sp => own(A.KINDS, sp.kind) ? sp.kind : 'other';
  const hoodOf = sp => own(A.IDX, sp.hood) ? sp.hood : null;
  const regionOf = sp => { const h = hoodOf(sp); return h ? A.HOODS[A.IDX[h]].region : null; };
  const nameOf = sp => typeof sp.name === 'string' && sp.name.trim() ? sp.name.slice(0, 80) : 'A spot';
  const areaOf = sp => (typeof sp.sub === 'string' && sp.sub) || hoodOf(sp) || '';
  const nearOn = () => S.near && !!S.pos;
  const dist = (a, b) => A.metres(a, b);
  // walking words: whole minutes up to half an hour, then miles; "about", as every distance here is a straight line
  const mins = m => Math.max(1, Math.round(m / WALK)), walk = m => 'about ' + (mins(m) <= 30 ? mins(m) + ' min walk' : (m / MI).toFixed(1) + ' mi');
  const SAME = 10, step = m => m < SAME ? 'same spot' : walk(m); // metres under which two stops are one place; a leg's words

  // the bookmarked spots on the map in play (with the switch on, also been spots rated 4 or 5)
  function base() { const out = []; for (const id of Object.keys(spots())) { const sp = spots()[id]; if (okSpot(sp) && inBase(sp)) out.push(id); } return out; }
  // a Bay region's screen (not the whole Bay, not an away map): its own region, when it holds any of them
  const here = () => { const r = A.state.loc.region; return r && r !== 'all' && !A.AWAY.includes(r) && own(A.REGIONS, r) && base().some(id => regionOf(spots()[id]) === r) ? r : null; };
  // the list as filtered now: [{ id, sp, d }], nearest first with a location (d in metres), else newest first
  function filtered(ids = base()) {
    let out = ids.map(id => ({ id, sp: spots()[id], d: null }));
    if (S.kind) out = out.filter(x => kindOf(x.sp) === S.kind);
    if (S.region) out = out.filter(x => regionOf(x.sp) === S.region);
    if (S.hood) out = out.filter(x => hoodOf(x.sp) === S.hood);
    if (nearOn()) { out.forEach(x => { x.d = dist(S.pos, x.sp); }); out = out.filter(x => mins(x.d) <= RADIUS[S.radius]).sort((a, b) => a.d - b.d); }
    else out.sort((a, b) => String(b.sp.at || '').localeCompare(String(a.sp.at || '')));
    return out;
  }
  // app.js spotList(): the dots the map draws while the view is open (every one when it is not)
  const onMap = id => !shown || A.state.view !== 'whereto' || !!A.state.query || !!A.state.quiz || !S.shown || S.shown.has(id); // only while this view is the one in the panel: Settings, a search or the quiz over it show every dot

  // ---------- the list ----------
  const chip = (attrs, label, on) => `<button type="button" ${attrs} aria-pressed="${!!on}">${A.esc(label)}</button>`;
  const dot = (sp, k) => `<span class="ic" style="--c:${k.c};${sp.status === 'want' ? 'background:transparent;box-shadow:0 0 0 2px ' + k.c + ' inset' : ''}"></span>`;
  function row(x, selecting) {
    const sp = x.sp, k = A.KINDS[kindOf(sp)], e = A.esc;
    const rt = x.d != null ? walk(x.d) : sp.status === 'want' ? '' : '★'.repeat(rating(sp));
    const body = `${dot(sp, k)}<span class="nm">${e(nameOf(sp))}<small>${e([k.label, areaOf(sp)].filter(Boolean).join(' · '))}</small></span><span class="rt">${e(rt)}</span>`;
    if (!selecting) return `<li><button type="button" class="row" data-wt-go="${e(x.id)}">${body}</button></li>`;
    const on = S.sel.includes(x.id), off = !on && S.sel.length >= MAX;
    return `<li><label class="row wt-sel${off ? ' off' : ''}"><input type="checkbox" data-wt-sel="${e(x.id)}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''} aria-label="${e(nameOf(sp))}">${body}</label></li>`;
  }
  function locLine() {
    if (S.locating) return '<p class="wt-loc" role="status">Finding where you are…</p>';
    if (S.locErr) return '<p class="wt-loc" role="status">Could not find where you are, so the list is not sorted by distance.</p>';
    if (nearOn()) return `<p class="wt-loc"${S.retryErr ? ' role="status"' : ''}>${S.retryErr ? 'Could not find where you are. Distances are still from where you were found before.' : 'Nearest first. Distances are straight lines, so they are about.'} <button type="button" class="act" id="wt-relocate">Find me again</button></p>`;
    return '';
  }
  function emptyLine(all) {
    if (!all.length) return `<p class="empty">${S.fav ? 'No bookmarked spots and no 4 or 5 star favorites on this map yet.' : 'No bookmarked spots on this map yet.'} Bookmark a spot and it shows up here. Until then, the app can suggest a place.</p><div class="actions"><button type="button" class="btn sm" id="wt-suggest">Suggest a place</button></div>`;
    const what = S.kind ? `“${A.KINDS[S.kind].label}”` : 'anything', where = S.hood || (S.region ? A.REGIONS[S.region].label : ''), near = nearOn() && S.radius !== 'any' ? ` within a ${RLABEL[S.radius]} of you` : '';
    return `<p class="empty">Nothing for ${A.esc(what)}${where ? ' in ' + A.esc(where) : ''}${near}.</p><div class="actions"><button type="button" class="btn sm" id="wt-clear2">Clear filters</button></div>`;
  }
  // the match count for screen readers: one status element beside the panel, kept across renders and changed by its text only
  function say(text) {
    if (!live) { live = document.createElement('p'); live.id = 'wt-status'; live.className = 'sr'; live.setAttribute('role', 'status'); }
    if (!live.isConnected) A.panel.after(live);
    if (live.textContent !== text) live.textContent = text;
  }

  // ---------- the view (app.js render(): state.view 'whereto') ----------
  // a redraw (the view's own changes, a sync) keeps the keyboard focus on the same control and the chip rows' sideways scroll, redraws
  // the map's dots, and waits while a stop is dragged
  function view(v) {
    if (v !== 'whereto') { if (shown) leave(); return false; }
    if (!shown) enter();
    if (dragging) return true;
    const a = document.activeElement, sel = a && A.panel.contains(a) ? (a.id ? '#' + a.id : ['wt', 'wtHood', 'wtSel', 'wtUp', 'wtDown', 'wtGo'].map(k => a.dataset[k] != null ? `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(a.dataset[k])}"]` : '').find(Boolean)) : null;
    const on = r => { const b = r.querySelector('[aria-pressed="true"]'); return b ? b.textContent : ''; }, rows = {};
    A.panel.querySelectorAll('.wt-chips').forEach(r => { rows[r.getAttribute('aria-label')] = { x: r.scrollLeft, on: on(r) }; });
    if (S.mode === 'route' && S.route) renderRoute(); else renderList();
    A.panel.querySelectorAll('.wt-chips').forEach(r => { const o = rows[r.getAttribute('aria-label')]; if (o && o.on === on(r)) r.scrollLeft = o.x; });
    if (sel) { const b = A.panel.querySelector(sel); if (b && !b.disabled) b.focus({ preventScroll: true }); }
    A.map.redraw(); // the dots follow the list
    return true;
  }
  // opened (the row on a first screen): from a region's screen that holds some, that region; a walk planned before opens again as it was left
  function enter() {
    shown = true; dragging = false; was = A.isPhone() ? A.sheet.detent : null;
    const r = here(); if (r && S.region !== r) { S.region = r; S.hood = null; }
    if (S.region && A.areaKey(S.region) !== area()) { S.region = S.hood = null; } // a region of another map
    if (!(S.mode === 'route' && Array.isArray(S.route) && S.route.filter(has).length >= 2)) S.mode = 'list';
    queueMicrotask(() => { if (shown) frame(); }); // once go() has settled the sheet
  }
  // left (Back, Escape, the X, a spot opened): the status line empties; the focus, when it was in the view, goes back to the row that opened it
  // ---------- Pick for us ----------
  // one at random from the list as filtered now, never the same twice until every one was shown (then round 2, 3, ..., which does
  // not start with the last one shown). A change of filters counts from round 1 again, and the spots shown already that are still
  // listed stay shown
  function pick() {
    const ids = filtered().map(x => x.id); if (!ids.length) { const d = document.getElementById('wt-pick-dlg'); if (d && d.open) d.close(); return; } // every one went meanwhile (another phone)
    const key = ids.slice().sort().join('\n'); if (key !== S.seenKey) { S.seenKey = key; S.seen = new Set(ids.filter(id => S.seen.has(id))); S.round = 1; }
    let pool = ids.filter(id => !S.seen.has(id)), fresh = false;
    if (!pool.length) { S.seen = new Set(); S.round++; fresh = true; pool = ids.length > 1 ? ids.filter(id => id !== S.last) : ids; }
    const id = pool[Math.floor(Math.random() * pool.length)]; S.seen.add(id); S.last = id;
    showPick(id, ids.length, fresh);
  }
  function showPick(id, n, fresh) {
    const sp = spots()[id], k = A.KINDS[kindOf(sp)], x = filtered().find(y => y.id === id), e = A.esc, r = rating(sp);
    let dlg = document.getElementById('wt-pick-dlg');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'wt-pick-dlg'; dlg.className = 'who wt-card'; dlg.setAttribute('aria-labelledby', 'wt-pick-t');
      dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); }); // a tap on the backdrop closes it
      dlg.addEventListener('close', () => { const b = A.panel.querySelector('#wt-pick'); if (b && A.state.view === 'whereto') b.focus({ preventScroll: true }); });
      document.body.appendChild(dlg);
    }
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const meta = [k.label, areaOf(sp), x && x.d != null ? walk(x.d) : ''].filter(Boolean).join(' · ');
    const stamp = sp.status === 'want' ? '<span class="pstamp want">Want to go</span>' : `<span class="vstars" role="img" aria-label="${r} of 5 stars"><span aria-hidden="true">${'★'.repeat(r)}<i>${'★'.repeat(5 - r)}</i></span></span><span class="pstamp been">Been</span>`;
    const note = typeof sp.note === 'string' && sp.note.trim() ? `<p class="wt-note">${e(sp.note.slice(0, 160))}</p>` : '';
    dlg.innerHTML = `<div class="wt-pc${still ? '' : ' deal'}">
      ${window.Photos ? Photos.cover({ c: k.c, e: k.e }) : ''}
      <button type="button" class="wt-x" id="wt-x" aria-label="Close">${A.ICON.close}</button>
      <p class="eyebrow">${fresh ? `All ${n} shown · round ${S.round}` : `${S.round > 1 ? 'Round ' + S.round : 'Our pick'} · ${S.seen.size} of ${n}`}</p>
      <h2 id="wt-pick-t">${e(nameOf(sp))}</h2>
      <p class="wt-meta">${e(meta)}</p>
      <div class="vrow">${stamp}</div>${note}
      <div class="actions wt-pick-acts"><button type="button" class="btn" id="wt-again" ${n > 1 ? '' : 'disabled'}>Not this one</button><button type="button" class="btn primary" id="wt-go">Let’s go</button></div>
    </div>`;
    dlg.querySelector('#wt-x').addEventListener('click', () => dlg.close());
    dlg.querySelector('#wt-again').addEventListener('click', pick);
    dlg.querySelector('#wt-go').addEventListener('click', () => { dlg.close(); if (own(spots(), id)) open(id); else A.toast('That is no longer in the log', 3000); });
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(n > 1 ? '#wt-again' : '#wt-go').focus();
  }

  function leave() {
    const dlg = document.getElementById('wt-pick-dlg'); if (dlg && dlg.open) dlg.close();
    shown = false; dragging = false; if (live) live.textContent = '';
    const a = document.activeElement, lost = !a || a === document.body || !a.isConnected || A.panel.contains(a) || !!(a.closest && a.closest('#head'));
    if (lost) queueMicrotask(() => { const b = document.getElementById('whereto'); if (b && A.state.view !== 'whereto') b.focus({ preventScroll: true }); });
  }
  // one step back, as the header's Back, Escape and the phone's swipe down do (app.js up()): the walk to its choice, the choice to the
  // list, the list out of the view to the screen it was opened on, framed as that screen frames itself
  const stepsBack = () => shown && (S.mode === 'select' || (S.mode === 'route' && !!S.route));
  function up() {
    if (S.mode === 'route' && S.route) { S.mode = 'select'; changed(); return true; }
    if (S.mode === 'select') { S.mode = 'list'; changed(); return true; }
    A.go(A.state.loc, { replace: true, sheet: was && was !== 'full' ? was : undefined });
    return true;
  }
  const changed = () => { A.render(); frame(); };
  function renderList() {
    if (S.mode !== 'select') S.mode = 'list';
    const all = base(), list = filtered(all), selecting = S.mode === 'select', e = A.esc;
    if (selecting) S.sel = S.sel.filter(has);
    const ids = new Set(list.map(x => x.id)), hidden = selecting ? S.sel.filter(id => !ids.has(id)) : []; // chosen, but out of the list as filtered now
    S.shown = new Set([...ids].concat(hidden));
    // the chips offer what the list holds, and keep the one chosen so it can be undone
    const sps = all.map(id => spots()[id]);
    const kinds = Object.keys(A.KINDS).filter(k => k === S.kind || sps.some(sp => kindOf(sp) === k));
    const regions = Object.keys(A.REGIONS).filter(r => r !== 'all' && (r === S.region || sps.some(sp => regionOf(sp) === r)));
    const hoods = S.region ? [...new Set(sps.map(hoodOf).filter(h => h && A.HOODS[A.IDX[h]].region === S.region).concat(S.hood ? [S.hood] : []))].sort((a, b) => a.localeCompare(b)) : [];
    const filters = !!(S.kind || S.region || S.hood || (nearOn() && S.radius !== 'any')), n = `${list.length} ${list.length === 1 ? 'spot' : 'spots'}`;
    A.setHead(selecting ? { eyebrow: 'Make a day of it', title: `Choose 2 to ${MAX} spots`, onBack: up, tools: [] }
      : { eyebrow: S.fav ? 'Bookmarked and favorites' : 'Bookmarked', title: 'Where to?', onBack: up, tools: [] });
    A.panel.innerHTML = `
      <label class="switch wt-fav"><span>Favorites to revisit<small>Spots you have been to and rated 4 or 5</small></span><input type="checkbox" id="wt-fav" ${S.fav ? 'checked' : ''}></label>
      <div class="textlinks chips wt-chips" role="group" aria-label="Type">${chip('data-wt="kind:"', 'Any type', !S.kind)}${kinds.map(k => chip(`data-wt="kind:${k}"`, A.KINDS[k].label, S.kind === k)).join('')}</div>
      ${regions.length ? `<div class="textlinks chips wt-chips" role="group" aria-label="Area">${chip('data-wt="region:"', 'Anywhere', !S.region)}${regions.map(r => chip(`data-wt="region:${r}"`, A.REGIONS[r].label, S.region === r)).join('')}</div>` : ''}
      ${S.region && hoods.length ? `<div class="textlinks chips wt-chips" role="group" aria-label="Neighborhood in ${e(A.REGIONS[S.region].label)}">${chip('data-wt="hood:"', 'All', !S.hood)}${hoods.map(h => chip(`data-wt-hood="${e(h)}"`, h, S.hood === h)).join('')}</div>` : ''}
      <div class="textlinks chips wt-chips" role="group" aria-label="Distance">${chip('id="wt-near"', 'Near me', S.near)}${nearOn() ? Object.keys(RADIUS).map(r => chip(`data-wt="radius:${r}"`, RLABEL[r], S.radius === r)).join('') : ''}</div>
      ${locLine()}
      <h3 class="wt-count"><span>${n}</span>${filters ? '<button type="button" class="act" id="wt-clear">Clear filters</button>' : ''}</h3>
      ${selecting || !list.length ? '' : `<div class="actions wt-acts"><button type="button" class="btn primary" id="wt-pick">Pick for us</button><button type="button" class="btn" id="wt-day" ${list.length >= 2 ? '' : 'disabled'}>Make a day of it</button></div>`}
      ${list.length ? `<ul class="rows wt-list">${list.map(x => row(x, selecting)).join('')}</ul>` : emptyLine(all)}
      ${selecting ? `<div class="wt-bar">${hidden.length ? `<p class="wt-hid">+${hidden.length} chosen under other filters <button type="button" class="act" id="wt-unhide">Clear</button></p>` : ''}<span><b>${S.sel.length}</b> of ${MAX} chosen${S.sel.length < 2 ? ' · choose at least 2' : ''}</span><button type="button" class="btn quiet" id="wt-cancel">Cancel</button><button type="button" class="btn primary" id="wt-plan" ${S.sel.length >= 2 ? '' : 'disabled'}>Plan the walk</button></div>` : ''}`;
    say(n);
    wire(ids);
  }
  function set(k, v) {
    if (k === 'kind') S.kind = own(A.KINDS, v) ? v : null;
    else if (k === 'region') { S.region = own(A.REGIONS, v) && v !== 'all' ? v : null; S.hood = null; }
    else if (k === 'hood') S.hood = own(A.IDX, v) && A.HOODS[A.IDX[v]].region === S.region ? v : null;
    else if (k === 'radius') S.radius = own(RADIUS, v) ? v : 'any';
    changed();
  }
  function clear() { S.kind = S.region = S.hood = null; S.radius = 'any'; changed(); const c = A.panel.querySelector('[data-wt="kind:"]'); if (c) c.focus({ preventScroll: true }); }
  // a spot opened from the list or the walk: the spot's own page, as any list opens it
  const open = id => { if (own(spots(), id)) A.go({ spot: id }, { tap: true }); };
  function wire(ids) {
    const p = A.panel, on = (s, fn) => { const el = p.querySelector(s); if (el) el.addEventListener('click', fn); };
    p.querySelector('#wt-fav').addEventListener('change', ev => { S.fav = ev.target.checked; changed(); });
    p.querySelectorAll('[data-wt]').forEach(b => b.addEventListener('click', () => { const [k, v] = b.dataset.wt.split(':'); set(k, v || null); }));
    p.querySelectorAll('[data-wt-hood]').forEach(b => b.addEventListener('click', () => set('hood', b.dataset.wtHood)));
    p.querySelectorAll('[data-wt-go]').forEach(b => b.addEventListener('click', () => open(b.dataset.wtGo)));
    on('#wt-near', () => { if (S.locating) return; if (S.near) { S.near = false; S.pos = null; S.retryErr = false; S.radius = 'any'; changed(); } else findMe(); });
    on('#wt-relocate', findMe); on('#wt-clear', clear); on('#wt-clear2', clear);
    on('#wt-suggest', () => A.surprise());
    on('#wt-pick', pick);
    on('#wt-day', () => { S.mode = 'select'; A.render(); const c = p.querySelector('[data-wt-sel]'); if (c) c.focus({ preventScroll: true }); });
    on('#wt-cancel', () => { S.mode = 'list'; changed(); });
    on('#wt-unhide', () => { S.sel = S.sel.filter(id => ids.has(id)); A.render(); const b = p.querySelector('#wt-plan:not([disabled])') || p.querySelector('#wt-cancel'); if (b) b.focus({ preventScroll: true }); });
    on('#wt-plan', plan);
    p.querySelectorAll('[data-wt-sel]').forEach(c => c.addEventListener('change', () => { const id = c.dataset.wtSel; S.sel = S.sel.filter(x => x !== id); if (c.checked && S.sel.length < MAX) S.sel.push(id); A.render(); }));
  }
  // Near me: asks for the location only on this tap, through app.js locate() (the locate button's path: it also puts you on the map, and
  // keeps the place found for Suggest a place). Refused or failed: a plain line and the list as it was; a retry that fails keeps the place found before
  function findMe() {
    S.near = true; S.locating = true; S.locErr = false; S.retryErr = false; A.render();
    const here = () => A.state.view === 'whereto';
    A.locate(pos => { S.locating = false; if (!S.near) return; S.pos = { lon: pos[0], lat: pos[1] }; if (here()) changed(); }, { quiet: true, fail: () => {
      S.locating = false;
      if (S.near && S.pos) S.retryErr = true; else { S.near = false; S.pos = null; S.locErr = true; }
      if (here()) A.render();
    } });
  }
  // the map frames what the view lists (and you, with Near me). Phone with the sheet full: the map is covered, so it frames when the
  // sheet comes down (app.js flyToLoc asks reframe() while the view is open)
  function frame(dur) {
    if (!A || !shown || !S.shown) return false;
    const pts = [...S.shown].filter(has).map(id => A.Geom.proj([spots()[id].lon, spots()[id].lat]));
    if (nearOn()) pts.push(A.Geom.proj([S.pos.lon, S.pos.lat]));
    if (!pts.length) return false;
    if (A.isPhone() && A.sheet.detent === 'full') { A.map.userMoved = false; return true; }
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    A.map.flyTo([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 1.3, A.U * 0.04, dur);
    return true;
  }

  // ---------- Make a day of it ----------
  const startAt = () => nearOn() ? S.pos : null; // the walk starts where you are when Near me knows it, else at the first stop
  // nearest neighbour from the start (your location, else the first spot chosen), then 2-opt on the open path; the start stays put
  function order(ids, from) {
    const P = id => spots()[id], rest = ids.slice(), path = [];
    let cur = from; if (!cur) { path.push(rest.shift()); cur = P(path[0]); }
    while (rest.length) { let bi = 0, bd = Infinity; rest.forEach((id, i) => { const d = dist(cur, P(id)); if (d < bd) { bd = d; bi = i; } }); const id = rest.splice(bi, 1)[0]; path.push(id); cur = P(id); }
    const pts = (from ? [from] : []).concat(path.map(P)), ord = (from ? [null] : []).concat(path); // index 0 is fixed
    const flip = (a, i, j) => { while (i < j) { [a[i], a[j]] = [a[j], a[i]]; i++; j--; } };
    for (let better = true, n = 0; better && n < 50; n++) {
      better = false;
      for (let i = 1; i < pts.length - 1; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i - 1], b = pts[i], c = pts[j], d = pts[j + 1]; // d undefined: the open end
        if (dist(a, c) + (d ? dist(b, d) : 0) < dist(a, b) + (d ? dist(c, d) : 0) - 0.5) { flip(pts, i, j); flip(ord, i, j); better = true; }
      }
    }
    return from ? ord.slice(1) : ord;
  }
  // a walk put in order by hand keeps that order while the same spots are chosen; other spots, or no hand order, are put in order again
  function plan() {
    const ids = S.sel.filter(has); if (ids.length < 2) return;
    const kept = Array.isArray(S.route) ? S.route.filter(has) : [];
    if (!(S.manual && kept.length === ids.length && ids.every(id => kept.includes(id)))) { S.route = order(ids, startAt()); S.manual = false; } else S.route = kept;
    S.mode = 'route'; A.render(); A.panel.scrollTop = 0; frame(); const h = A.panel.querySelector('.wt-route'); if (h) h.focus({ preventScroll: true });
  }
  // each leg in metres: the first from your location (null when the walk starts at the first stop)
  function legs() { let prev = startAt(); return S.route.map(id => { const p = spots()[id], d = prev ? dist(prev, p) : null; prev = p; return d; }); }
  // Google Maps: the documented multi-stop form (origin, destination, waypoints split by |, travelmode=walking); a link the user taps, no request from here
  function gmaps() {
    const q = S.route.map(id => String(A.spotQuery(spots()[id])).replace(/\|/g, ' ')), from = startAt(), enc = encodeURIComponent; // | splits Google's waypoints
    const origin = from ? `${+from.lat.toFixed(5)},${+from.lon.toFixed(5)}` : q[0], stops = from ? q : q.slice(1), dest = stops[stops.length - 1], way = stops.slice(0, -1);
    return 'https://www.google.com/maps/dir/?api=1&origin=' + enc(origin) + '&destination=' + enc(dest) + (way.length ? '&waypoints=' + way.map(enc).join('%7C') : '') + '&travelmode=walking';
  }
  function renderRoute() {
    S.route = S.route.filter(has);
    if (S.route.length < 2) { S.mode = 'list'; S.route = null; S.manual = false; return renderList(); }
    S.shown = new Set(S.route);
    const L = legs(), total = L.reduce((s, d) => s + (d || 0), 0), from = startAt(), n = S.route.length, e = A.esc;
    A.setHead({ eyebrow: 'Make a day of it', title: 'Your walk', onBack: up, tools: [] });
    A.panel.innerHTML = `
      <p class="lead">${from ? 'Starting from where you are.' : `Starting at ${e(nameOf(spots()[S.route[0]]))}. With Near me on, the walk starts where you are.`} Drag a stop, or use the arrows, to change the order.</p>
      <p class="wt-total">${total < SAME ? `<b>Same spot</b> · ${n} stops` : `<b>About ${(total / MI).toFixed(1)} mi</b> · ${mins(total)} min walk in straight lines, ${n} stops`}</p>
      <ol class="rows wt-route" tabindex="-1" aria-label="Stops in walking order">${S.route.map((id, i) => {
        const sp = spots()[id], k = A.KINDS[kindOf(sp)], nm = nameOf(sp), leg = i === 0 ? (from ? 'from you · ' + step(L[0]) : 'start') : step(L[i]);
        return `<li><div class="row wt-stop"><span class="wt-grab" title="Drag to reorder" aria-hidden="true"></span><span class="wt-n" style="--c:${k.c}">${i + 1}</span><span class="nm"><button type="button" class="wt-name" data-wt-go="${e(id)}">${e(nm)}</button><small>${e([k.label, areaOf(sp)].filter(Boolean).join(' · '))}</small></span><span class="rt">${e(leg)}</span><span class="wt-mv"><button type="button" data-wt-up="${i}" aria-label="Move ${e(nm)} earlier" ${i ? '' : 'disabled'}>↑</button><button type="button" data-wt-down="${i}" aria-label="Move ${e(nm)} later" ${i < n - 1 ? '' : 'disabled'}>↓</button></span></div></li>`;
      }).join('')}</ol>
      <div class="actions"><button type="button" class="btn sm" id="wt-best">Shortest order again</button></div>
      <div class="mapbtns wt-maps">${A.extBtn(gmaps(), 'Google Maps: all stops')}</div>
      <p class="wt-fine">Google Maps gets every stop, in this order. ${n > 4 ? 'Google Maps in a phone browser, without its app, may show only 3 stops between the start and the end. ' : ''}Your location is never saved; it goes only into the Maps link you tap.</p>
      <div class="actions"><button type="button" class="btn quiet" id="wt-change">Change spots</button><button type="button" class="btn quiet" id="wt-done">Back to the list</button></div>`;
    const p = A.panel, on = (s, fn) => { const el = p.querySelector(s); if (el) el.addEventListener('click', fn); };
    const move = (i, j) => { if (j < 0 || j >= S.route.length || i === j) return; const [id] = S.route.splice(i, 1); S.route.splice(j, 0, id); S.manual = true; };
    p.querySelectorAll('[data-wt-go]').forEach(b => b.addEventListener('click', () => open(b.dataset.wtGo)));
    p.querySelectorAll('[data-wt-up]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.wtUp; move(i, i - 1); A.render(); focusMove('up', i - 1); }));
    p.querySelectorAll('[data-wt-down]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.wtDown; move(i, i + 1); A.render(); focusMove('down', i + 1); }));
    on('#wt-best', () => { S.route = order(S.route, startAt()); S.manual = false; changed(); });
    on('#wt-change', () => { S.sel = S.route.slice(); S.mode = 'select'; changed(); });
    on('#wt-done', () => { S.mode = 'list'; changed(); });
    drag(p.querySelector('.wt-route'), move);
  }
  function focusMove(dir, i) { const b = A.panel.querySelector(`[data-wt-${dir}="${i}"]`) || A.panel.querySelector(`[data-wt-${dir === 'up' ? 'down' : 'up'}="${i}"]`); if (b && !b.disabled) b.focus({ preventScroll: true }); else if (b) { const o = b.parentNode.querySelector('button:not([disabled])'); if (o) o.focus({ preventScroll: true }); } }
  // drag a stop by its handle: the others make room as it passes; dropped, the order is kept for this session and the legs redrawn
  function drag(ol, move) {
    if (!ol) return;
    ol.querySelectorAll('.wt-grab').forEach(h => {
      h.addEventListener('touchstart', ev => ev.stopPropagation(), { passive: true }); // the sheet must not take this drag (js/sheet.js listens on the panel)
      h.addEventListener('pointerdown', ev => {
        if (ev.button > 0) return; ev.preventDefault();
        const li = h.closest('li'), items = [...ol.children], from = items.indexOf(li), hgt = li.getBoundingClientRect().height, y0 = ev.clientY; let to = from;
        try { h.setPointerCapture(ev.pointerId); } catch (x) {}
        li.classList.add('lift'); ol.classList.add('dragging'); dragging = true; let done = false;
        const mv = m => { const dy = m.clientY - y0; to = Math.max(0, Math.min(items.length - 1, from + Math.round(dy / hgt))); li.style.transform = `translateY(${dy}px)`; items.forEach((o, k) => { if (o === li) return; const s = from < to && k > from && k <= to ? -hgt : from > to && k < from && k >= to ? hgt : 0; o.style.transform = s ? `translateY(${s}px)` : ''; }); };
        // dropped: the order is kept and the panel drawn again (with anything a sync brought meanwhile)
        const end = u => { if (done) return; done = true; dragging = false; h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end); h.removeEventListener('lostpointercapture', end); if (u.type !== 'pointerup') to = from; move(from, to); changed(); };
        h.addEventListener('pointermove', mv); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end); h.addEventListener('lostpointercapture', end);
      });
    });
  }

  // the row in a first screen's actions (app.js renderHome): [icon key, attributes, title, line], or null with nothing to list
  function act() { if (!A) return null; const r = here(), n = r ? base().filter(id => regionOf(spots()[id]) === r).length : base().length; return n ? ['whereto', 'id="whereto" data-view="whereto"', 'Where to?', `${n} bookmarked ${n === 1 ? 'spot' : 'spots'}`] : null; }
  function init(o) { A = o; A.ICON.whereto = SIGN; }
  const reframe = () => frame();
  return { init, view, act, up, stepsBack, onMap, reframe, debug: { S, filtered, order, legs: () => S.route ? legs() : null, gmaps: () => S.route ? gmaps() : null, walk } };
})();
