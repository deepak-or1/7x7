'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// Adding a spot, the top of its page and its place in its category: the lines of js/app.js and js/fromphotos.js themselves, cut out of the files and run on stubs of the app round them
const read = f => readFileSync(__dirname + '/../' + f, 'utf8'), app = read('js/app.js'), photos = read('js/fromphotos.js');
const line = (s, src = app) => { const l = src.split('\n').filter(q => q.startsWith('  ' + s)); assert.equal(l.length, 1, s); return l[0]; };
const between = (a, b, src = app) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); assert.equal(src.indexOf(a, i + 1), -1, 'once: ' + a); return src.slice(i, j); };
const plain = v => JSON.parse(JSON.stringify(v)), DAY = '2026-12-28';
const CODE = [line('const ADD_NEW ='), line('const esc ='), line('const bare ='), line('const KINDS ='), line('const VERDICT ='), line('const WHO_MAX ='), line('const okLL ='), line('const metres ='),
  between('  const ALSO_ID =', '  function saveFolded('), line('const myStars ='), between('  function heroAlt(', '  // a caption saved with its field'), between('  const detLeft =', '  // the long form for a spot:'),
  between('  let rk = null;', '  // only the card changes, in place'), between('  function rankPick(', '  // the whole category in order'), line('const editDraft ='), between('  const unstarred =', '  async function toggleBm(')].join('\n');
const STUBS = `const who = () => me, today = () => '${DAY}', needsName = () => false, beforeWrite = async () => {}, persist = async () => { log.saves++; return true; }, rankDraw = () => {}, toast = s => log.said.push(s), logEvent = k => log.events.push(k), setSaveState = () => {}, reflag = () => {}, isDone = () => true, recolor = () => {}, ft = String;
  const go = l => { state.loc = l; }, render = () => {}, head = { querySelector: () => null }, detPhotos = () => {}, heroSync = () => {}, addedSpot = id => { log.opened = id; }, roadMode = () => false, locateXY = () => ({ hood: 'Mission', sub: null }), subByName = () => null, HOODS = [{ name: 'Mission', cx: 1, cy: 1 }], IDX = { Mission: 0 }, Geom = { unproj: () => [-122.4, 37.7] }, map = { redraw() {}, pop() {}, cam: {} }, stage = { classList: { remove() {} } };
  const panel = state.panel, docRef = state.docRef, streetOK = () => state.street !== false, heroArt = () => 'mission', performance = { now: () => (state.t = (state.t || 0) + 1000) }, sheet = { set() {} }, isPhone = () => true, toastPlace = () => {}, startLog = () => {}; let det = null, needs = 0;
  const window = { StreetMap: { box: () => '<map>' } }, StreetMap = window.StreetMap, ICON = { bookmark: '', pin: '', rank: '' };`;
function load(o = {}) { const state = { spots: {}, canWrite: true, loc: {}, draft: null, store: o.docRef ? 'sync' : 'local', docRef: o.docRef, panel: o.panel || { querySelector: () => null, querySelectorAll: () => [] } }, log = { saves: 0, said: [], events: [], opened: null };
  const T = vm.runInNewContext(`(function (state, me, log, location) { ${STUBS}\n${CODE}\n return { heroAlt, ranking, peersOf, rankText, rankStart, rankCard, rankLine, rankPick, rankAfter, rankOpen, wireDet, dropDet, get det() { return det; }, set det(v) { det = v; }, commitSpot, saveDraft, saveDet, editDraft, mergeSpots, unrated, starIt, get rk() { return rk; } }; })`, { Date, queueMicrotask, setTimeout })(state, o.me ?? 'Ana', log, { search: o.search || '' });
  let n = 0; const put = (id, name, extra) => { n++; state.spots[id] = { by: 'Ana', name, kind: 'food', status: 'been', rating: 4, note: '', lon: +(-122.4 + n / 100).toFixed(5), lat: 37.7, hood: 'Mission', sub: null, at: '2026-01-' + String(n).padStart(2, '0'), where: '', src: 'search', ...extra }; return id; };
  // the questions about id answered by a true order (best first), through the app's own pick; how many were asked
  const answer = async (id, order) => { let k = 0; while (T.rk && T.rk.mode === 'ask') { assert.ok(++k < 20, 'it ends'); const q = T.rk, other = q.ids[(q.lo + q.hi) >> 1]; await T.rankPick(id, order.indexOf(id) < order.indexOf(other) ? 'me' : 'it'); } return k; };
  return { T, S: state, log, put, answer, names: k => plain(T.ranking(k)).map(id => state.spots[id].name) }; }
const draft = o => ({ id: null, name: 'New place', kind: 'food', status: 'been', rating: 0, note: '', at: DAY, lon: -122.3, lat: 37.6, hood: 'Mission', sub: null, src: 'search', where: '', ...o });

// ---- the top of a spot's page, when it has no photos (js/photos.js shows its photos and videos first, and asks for this only without them) ----
test('the top of a spot with no photos: the map for a pin, a position or a bookmark, else the caption, else the drawing', () => {
  const { T } = load(), top = o => { const a = T.heroAlt({ lon: -122.4, lat: 37.7, status: 'been', src: 'search', note: '', hood: 'Mission', ...o }, {}); return a && a.cls; };
  assert.equal(top({ src: 'pin' }), 'h-map'); assert.equal(top({ src: 'gps' }), 'h-map'); assert.equal(top({ status: 'want' }), 'h-map h-want'); assert.equal(top({ src: 'pin', note: 'Words' }), 'h-map');
  assert.equal(top({ note: 'Get the corn ravioli' }), 'h-quote'); assert.equal(top({ note: '   ' }), null); assert.equal(top({}), null);
  assert.equal(top({ src: 'pin', lat: null }), null, 'no position, no map'); assert.equal(top({ src: 'pin', lat: null, note: 'Words' }), 'h-quote');
  assert.match(T.heroAlt({ lon: 1, lat: 1, status: 'want', where: '5 Main St · Oakland' }, {}).html, /Want to go.*5 Main St/s); assert.doesNotMatch(T.heroAlt({ lon: 1, lat: 1, status: 'been', src: 'gps', where: 'Your location' }, {}).html, /Your location/);
  assert.match(T.heroAlt({ note: '<b>&' }, {}).html, /&lt;b>&amp;/, 'the caption is text');
});

test('where the street map cannot be drawn, a pin falls back to its caption; ?add=old changes no top at all', () => {
  const a = load(); a.S.street = false; assert.equal(a.T.heroAlt({ lon: 1, lat: 1, src: 'pin', note: '' }, {}), null); assert.equal(a.T.heroAlt({ lon: 1, lat: 1, src: 'pin', note: 'Words' }, {}).cls, 'h-quote');
  for (const search of ['?add=old', '?log=k&add=old&x=1']) for (const o of [{ src: 'pin' }, { status: 'want' }, { note: 'Words' }]) assert.equal(load({ search }).T.heroAlt({ lon: 1, lat: 1, ...o }, {}), null); assert.ok(load({ search: '?add=older' }).T.heroAlt({ note: 'Words' }, {}));
});

test('photos and videos come before all of these: the other top is drawn only once it is known that there are none', () => {
  const src = between('  function draw(el) {', '  // a photo not shown yet this visit', read('js/photos.js'));
  const top = (ids, alt) => { const el = { dataset: { owner: 'spot--a', w: '0', e: 'E', ...(alt ? { alt: 'h-quote', alth: '<p>Words</p>' } : {}) }, classList: [], contains: () => false, querySelector: () => null, querySelectorAll: () => [], dispatchEvent() {} };
    vm.runInNewContext(`${src}; draw(el)`, { el, api: {}, V: () => null, vsub: true, sourcesOf: () => [{ owner: 'spot--a', label: 'A' }], entry: () => ({ ids, busy: 0 }), combined: () => (ids || []).map(id => ({ owner: 'spot--a', id, label: 'A', own: true, d: 'data:x', q: 1, v: /^v/.test(id) ? { dur: 3 } : null })), capOf: () => 20, count: () => (ids || []).length, canWrite: () => true, watch() {}, fill() {}, fadeIn() {}, slideAt: () => 0, clock: String, esc: String, TRI: '', DOTS: 8, CHEV: String, artImg: () => '<img art>', artOf: () => '', artCls: () => '', pv: null, document: { activeElement: null }, CustomEvent: class {} });
    return [el.className, /Words/.test(el.innerHTML), /hero-slide/.test(el.innerHTML), /No photos yet/.test(el.innerHTML)]; };
  for (const ids of [['p1'], ['v1'], ['p1', 'v1']]) assert.deepEqual(top(ids, true), ['hero has', false, true, false], ids.join()); assert.deepEqual(top(null, true), ['hero cover loading', false, false, false], 'not known yet');
  assert.deepEqual(top([], true), ['hero h-quote', true, false, false]); assert.deepEqual(top([], false), ['hero cover', false, false, true], 'the drawing, as before');
});

// ---- the order ----
test('the order: stars first, then the picks, then the ones never picked, newest first; bookmarks and other categories are not in it', () => {
  const w = load(); w.put('a', 'four, old'); w.put('b', 'four, new'); w.put('c', 'four, second', { rk: 2 }); w.put('d', 'four, first', { rk: 1 }); w.put('e', 'five', { rating: 5 }); w.put('f', 'no stars', { rating: 0 }); w.put('g', 'bookmark', { status: 'want', rating: 0 }); w.put('h', 'coffee', { kind: 'coffee' });
  assert.deepEqual(w.names('food'), ['five', 'four, first', 'four, second', 'four, new', 'four, old', 'no stars']);
  assert.equal(w.T.rankText('c'), 'No. 3 of 6 in Food'); assert.equal(w.T.rankText('h'), 'No. 1 of 1 in Coffee'); assert.deepEqual(plain(w.T.peersOf('c')), ['d', 'b', 'a']);
  assert.equal(w.T.rankCard('g'), ''); assert.equal(w.T.rankLine('g'), '', 'a bookmark has no place'); assert.equal(w.T.rankLine('f'), '', 'nor has a visit without stars');
});

test('a place found by picks: right against every spot it was compared with, at most three of them, and no other spot is written to', async () => {
  const w = load(), order = []; for (let i = 0; i < 24; i++) order.splice((i * 7) % (order.length + 1), 0, 'x' + i); const said = []; let most = 0;
  for (let i = 0; i < 24; i++) w.put('x' + i, 'X' + i); // none of them has a place yet
  for (let i = 0; i < 24; i++) { const id = 'x' + i, was = plain(w.S.spots); if (was[id].rk != null) continue; w.T.rankStart(id); const n = await w.answer(id, order), said1 = plain(w.T.rk.beat.concat(w.T.rk.lost)); assert.ok(n > 0 && n <= 3, n + ' picks'); assert.equal(new Set(said1).size, n, 'none asked about twice'); most = Math.max(most, n);
    for (const o of said1) said.push(order.indexOf(id) < order.indexOf(o) ? [id, o] : [o, id]);
    for (const k in was) if (k !== id && JSON.stringify(plain(w.S.spots[k])) !== JSON.stringify(was[k])) assert.ok(said1.includes(k), k + ' was compared'); for (const k in was) { const { rk, ...now } = plain(w.S.spots[k]), { rk: r0, ...then } = was[k]; assert.deepEqual(now, then, 'a pick writes the place and nothing else'); } }
  const at = plain(w.T.ranking('food')); for (const [a, b] of said) assert.ok(at.indexOf(a) < at.indexOf(b), 'every answer still stands'); assert.ok(said.length > 25); assert.equal(most, 3);
});

test('up to seven spots with as many stars: three picks give the exact place', async () => {
  for (let at = 0; at <= 7; at++) { const w = load(), order = []; for (let i = 0; i < 7; i++) order.push(w.put('p' + i, 'P' + i, { rk: i + 1 })); order.splice(at, 0, w.put('new', 'New')); w.T.rankStart('new'); assert.ok(await w.answer('new', order) <= 3); assert.deepEqual(plain(w.T.ranking('food')), order); assert.deepEqual(order.filter(k => k !== 'new').map(k => w.S.spots[k].rk), [1, 2, 3, 4, 5, 6, 7], 'the others keep their numbers'); }
});

test('no room left between two places: that group is numbered afresh, in the same order', async () => {
  const w = load(); w.put('a', 'A', { rk: 1 }); w.put('b', 'B', { rk: 1 + 1e-10 }); w.put('n', 'N'); w.T.rankStart('n'); await w.answer('n', ['a', 'n', 'b']); assert.deepEqual(['a', 'n', 'b'].map(k => w.S.spots[k].rk), [1, 2, 3]);
});

test('the category Other has no order: no question, no place and no way into a list; moved into a real category, Rank it is offered', async () => {
  const w = load(); for (const k of ['o1', 'o2']) w.put(k, k, { kind: 'other' }); w.put('v1', 'V', { kind: 'view' }); w.put('odd', 'Odd', { kind: 'nonsense' }); const id = await w.T.commitSpot(draft({ kind: 'other', rating: 4 }), 'Pin');
  assert.equal(w.T.rk, null); for (const k of [id, 'o1', 'odd']) { assert.equal(w.T.rankLine(k), ''); assert.equal(w.T.rankCard(k), ''); assert.equal(w.T.rankOpen(k), false); w.T.det = { id: k }; assert.equal(w.T.rankCard(k), '', 'nor in the details'); }
  w.T.det = { id, note: null, at: null }; await w.T.saveDet(id, { kind: 'view' }); assert.equal(w.T.rankOpen(id), true); assert.match(w.T.rankCard(id), /data-rk="start">Rank it/); assert.match(w.T.rankLine(id), /No\. \d of 2 in View/);
  w.T.rankStart(id); assert.match(w.T.rankCard(id), /Which View spot was better/); await w.T.saveDet(id, { kind: 'other' }); assert.equal(w.T.rk, null, 'back to Other: the question goes');
});

// the shared log as another phone left it: read() lays it over this device's copy, as js/sync.js and adopt() do
const shared = (w, o) => { o.read = async () => { o.reads = (o.reads || 0) + 1; o.change(w.S.spots); }; };
test('a pick on a shared log reads it first: a spot another phone deleted, edited or gave other stars is not put back as it was', async () => {
  const other = {}; for (const order of [['a', 'n', 'b', 'c'], ['a', 'b', 'n', 'c']]) { const w = load({ docRef: other }), after = order.indexOf('n') > order.indexOf('b'); shared(w, other); other.reads = 0; for (const [i, k] of ['a', 'b', 'c'].entries()) w.put(k, k.toUpperCase(), { at: `2026-01-0${9 - i}` }); w.put('n', 'N');
    other.change = S => { delete S.a; S.b = { ...S.b, note: 'From the other phone' }; S.c = { ...S.c, rating: 2 }; }; w.T.rankStart('n'); const q = w.T.rk; await w.answer('n', order); assert.deepEqual(plain(q.beat.concat(q.lost)).sort(), after ? ['b', 'c'] : ['a', 'b'], 'compared with');
    assert.equal(other.reads, 1, 'read once, before the save'); assert.equal(w.S.spots.a, undefined, 'the deleted one stays deleted'); assert.equal(w.S.spots.b.note, 'From the other phone'); assert.deepEqual([w.S.spots.c.rating, w.S.spots.c.rk], [2, undefined], 'no longer a peer'); assert.equal(w.S.spots.n.rk > w.S.spots.b.rk, after, 'the answer that still counts'); }
  const x = load({ docRef: other }); shared(x, other); x.put('a', 'A'); x.put('b', 'B'); x.put('n', 'N'); other.change = S => { delete S.a; delete S.b; }; x.T.rankStart('n'); const q = x.T.rk; await x.T.rankPick('n', 'me'); if (x.T.rk === q) await x.T.rankPick('n', 'me'); assert.equal(x.log.saves, 0, 'nothing left to be placed against: nothing saved'); assert.equal(x.S.spots.n.rk, undefined); assert.equal(x.T.rk.mode, 'none');
});

test('the second tap of a double tap is no answer, not even when the question came up long after the star that led to it', async () => {
  const w = load(); w.put('a', 'A'); w.put('n', 'N'); w.T.rankStart('n'); w.S.t += 5000; w.T.rankCard('n'); const q = w.T.rk; w.S.t -= 900; await w.T.rankPick('n', 'me'); assert.equal(q.n, 0, '100 ms after it was shown'); await w.T.rankPick('n', 'me'); assert.equal(q.n, 1);
});

test('a place stays through an edit, a rename and a move, with ?add=old too; other stars, another category or a bookmark take it away', async () => {
  for (const search of ['', '?add=old']) { const w = load({ search }), edit = async (id, o) => { const d = Object.assign(w.T.editDraft(id), o); await w.T.commitSpot(d, d.name); return w.S.spots[id].rk; };
    for (const o of [{ note: 'Words' }, { name: 'Other name' }, { lon: -122.31, lat: 37.61, hood: 'Mission' }, { at: '2026-05-05' }]) { w.put('a', 'A', { rk: 2.5 }); assert.equal(await edit('a', o), 2.5, JSON.stringify(o)); }
    for (const o of [{ rating: 5 }, { kind: 'coffee' }, { status: 'want' }]) { w.put('a', 'A', { rk: 2.5 }); assert.equal(await edit('a', o), undefined, JSON.stringify(o)); } }
});

test('a place comes back whole through the shared log, and with the one entry a double is folded into', () => {
  const window = {}; vm.runInNewContext(read('js/sync.js'), { window, JSON, Object, Set, Array, Promise, Error, Math, isFinite }); const w = load(); w.put('a', 'A'); w.put('b', 'B', { rk: 1.5 }); const before = plain({ spots: w.S.spots }), after = plain(before); after.spots.a.rk = 0.25;
  const ch = window.Sync.changes(before, after); assert.deepEqual(Object.keys(ch), ['spots/a']); assert.deepEqual(plain(window.Sync.lay(window.Sync.record(before), ch)).spots, after.spots);
  const f = load(); f.put('s1', 'Same place', { lon: -122.4 }); f.put('s2', 'Same place', { lon: -122.4, rk: 3 }); f.T.mergeSpots(); assert.deepEqual(Object.keys(f.S.spots), ['s1']); assert.equal(f.S.spots.s1.rk, 3);
});

test('asked after the first stars, not after a bookmark or with ?add=old; other stars later offer it again without asking', async () => {
  const w = load(); w.put('a', 'A'); const id = await w.T.commitSpot(draft({ rating: 4 }), 'New place'); assert.equal(w.T.rk.id, id); assert.equal(w.T.rk.mode, 'ask'); w.T.rk.mode = 'skip'; await w.T.saveDet(id, { star: 3 }); assert.equal(w.T.rk, null);
  const b = load(); b.put('a', 'A'); await b.T.commitSpot(draft({ status: 'want' }), 'New place'); assert.equal(b.T.rk, null); const o = load({ search: '?add=old' }); o.put('a', 'A'); await o.T.commitSpot(draft({ rating: 4 }), 'New place'); assert.equal(o.T.rk, null);
});

// ---- no visit without stars ----
const save = async (w, d) => { w.S.draft = d; await w.T.saveDraft(); return Object.values(w.S.spots); };
const LEFT = ['How was it? Tap a star'];
test('a new visit is not saved without stars, wherever its place came from; with a star, or as a bookmark, it is', async () => {
  for (const o of [{}, { src: 'pin' }, { src: 'gps' }, { src: 'link', where: 'Main St' }, { lon: null, lat: null, src: null }]) { const w = load(), d = draft(o); assert.deepEqual(await save(w, d), [], JSON.stringify(o)); assert.equal(w.S.draft, d, 'the form stays'); assert.deepEqual(w.log.said, LEFT);
    d.rating = 2; const [s] = await save(w, d); assert.deepEqual([s.rating, s.status, s.src, s.where], [2, 'been', o.lon === null ? 'approx' : o.src || 'search', o.where || ''], 'the same form with a star'); assert.ok(w.log.opened, 'on to its page'); }
  let w = load(), [s] = await save(w, draft({ status: 'want' })); assert.equal(s.status, 'want'); assert.equal(s.rating, 0);
  w = load({ search: '?add=old' }); [s] = await save(w, draft()); assert.equal(s.rating, 0, '?add=old saves as before'); assert.equal(w.log.opened, null);
});

test('however the short form is sent: Enter in it saves nothing, a star adds a visit, Want to go a bookmark; the long form asks for the stars', async () => {
  const src = [line("  panel.querySelectorAll('#lf-actions [data-as]')"), line("  form.addEventListener('submit', e => { e.preventDefault(); if (short)")].join('\n'), btn = o => Object.assign({ on: {}, addEventListener(k, f) { this.on[k] = f; } }, o);
  const sent = async (short, how) => { const w = load(), d = w.S.draft = draft(), form = btn({ querySelectorAll: () => [] }), stars = [1, 2, 3, 4, 5].map(k => btn({ dataset: { as: String(k) } })); let done;
    vm.runInNewContext(src, { form, short, d, state: w.S, litStars() {}, panel: { querySelectorAll: () => short ? stars : [] }, saveDraft: () => (done = w.T.saveDraft()) }); how({ stars, submit: submitter => form.on.submit({ preventDefault() {}, submitter }) }); await done; const s = Object.values(w.S.spots)[0]; return [s ? s.status : null, s ? s.rating : null, w.log.said.includes(LEFT[0])]; };
  assert.deepEqual(await sent(true, f => f.submit(null)), [null, null, false], 'Enter, or the phone\'s Go'); assert.deepEqual(await sent(true, f => f.submit({ id: '' })), [null, null, false], 'any other button'); assert.deepEqual(await sent(true, f => f.submit({ id: 'lf-want' })), ['want', 0, false]);
  assert.deepEqual(await sent(true, f => f.stars[2].on.click()), ['been', 3, false]); assert.deepEqual(await sent(false, f => f.submit(null)), [null, null, true]);
});

test('the long form takes no stars off a visit and makes none of a bookmark without them; a visit that had none is left alone', async () => {
  const w = load(); w.put('a', 'Rated'); w.put('b', 'Bookmark', { status: 'want', rating: 0 }); w.put('c', 'Never rated', { rating: 0 }); const form = async (id, o) => { await save(w, Object.assign(w.T.editDraft(id), o)); return w.S.spots[id]; };
  assert.equal((await form('a', { rating: 0, name: 'Renamed' })).name, 'Rated'); assert.equal((await form('b', { status: 'been' })).status, 'want'); assert.equal((await form('c', { name: 'Renamed' })).name, 'Renamed'); assert.equal((await form('b', { status: 'been', rating: 5 })).rating, 5); assert.equal((await form('a', { status: 'want' })).status, 'want');
});

test('on the spot\'s page a star turns a bookmark into a visit of today; the same star again takes nothing off', async () => {
  const w = load(); w.put('b', 'Bookmark', { status: 'want', rating: 0 }); await w.T.saveDet('b', { star: 4 }); const s = w.S.spots.b; assert.deepEqual([s.status, s.rating, s.at], ['been', 4, DAY]); await w.T.saveDet('b', { star: 4 }); assert.equal(w.S.spots.b.rating, 4);
});

test('someone else\'s visit: a star is the viewer\'s own, beside the logger\'s', async () => {
  const w = load({ me: 'Ben' }); w.put('a', 'Not rated', { rating: 0 }); w.put('b', 'Rated'); assert.ok(w.T.unrated('a')); assert.ok(!w.T.unrated('b')); await w.T.starIt('a', 5); assert.equal(w.S.spots.a.rating, 0); assert.deepEqual(plain(w.S.spots.a.too), [{ by: 'Ben', r: 5 }]); assert.ok(!w.T.unrated('a')); await w.T.starIt('b', 1); assert.equal(w.S.spots.b.too, undefined, 'only where nobody gave any');
});

test('a bookmark someone else saved: the first star is the spot\'s own rating, since the visit is this viewer\'s; who saved it stays', async () => {
  const w = load({ me: 'Ben' }), row = k => { const s = w.S.spots[k]; return [s.by, s.status, s.rating, s.too && plain(s.too)]; };
  w.put('b', 'Bookmark', { status: 'want', rating: 0 }); w.T.det = { id: 'b', note: null, at: null }; await w.T.saveDet('b', { star: 4 }); assert.deepEqual(row('b'), ['Ana', 'been', 4, undefined]); await w.T.saveDet('b', { star: 5 }); await w.T.saveDet('b', { note: 'Words' }, true); assert.deepEqual(row('b'), ['Ana', 'been', 5, undefined], 'put right in the same details'); assert.equal(w.S.spots.b.note, 'Words');
  w.T.det = null; w.put('c', 'Bookmark too', { status: 'want', rating: 0 }); await w.T.saveDet('c', { star: 4 }); assert.deepEqual(row('c'), ['Ana', 'been', 4, undefined], 'from the page itself'); w.put('d', 'In the long form', { status: 'want', rating: 0 }); await save(w, Object.assign(w.T.editDraft('d'), { status: 'been', rating: 3 })); assert.deepEqual(row('d'), ['Ana', 'been', 3, undefined]);
  const o = load({ me: 'Ben', search: '?add=old' }); o.put('d', 'As before', { status: 'want', rating: 0 }); await save(o, Object.assign(o.T.editDraft('d'), { status: 'been', rating: 3 })); assert.deepEqual([o.S.spots.d.rating, plain(o.S.spots.d.too)], [0, [{ by: 'Ben', r: 3 }]]);
});

test('a spot without a date keeps none through a star, a caption, a category and a place in the order', async () => {
  const w = load(); for (const k of ['a', 'b', 'c']) { w.put(k, k.toUpperCase(), { rating: k === 'c' ? 0 : 4 }); delete w.S.spots[k].at; }
  await w.T.starIt('c', 4); assert.equal(w.S.spots.c.rating, 4); await w.T.saveDet('a', { note: 'Words' }, true); await w.T.saveDet('a', { kind: 'coffee' }); await w.T.saveDet('a', { kind: 'food' }); w.T.rankStart('c'); await w.answer('c', ['c', 'a', 'b']); assert.ok(w.S.spots.c.rk != null); for (const k of ['a', 'b', 'c']) assert.ok(!w.S.spots[k].at, k);
  assert.equal(await w.T.commitSpot(draft({ at: null, rating: 4 }), 'New place').then(id => w.S.spots[id].at), DAY, 'a new one is today\'s');
});

test('the star given on a photo card to an undated spot leaves it only the photos\' day', async () => {
  const L = {}; vm.runInNewContext(read('js/lookback.js'), { window: L, document: { addEventListener() {} }, Date, addEventListener() {}, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null } }); const w = load(); w.put('a', 'A', { rating: 0 }); delete w.S.spots.a.at;
  await w.T.starIt('a', 4); const s = w.S.spots.a; L.Lookback.photoDate(s, '2026-01-02', 'add'); assert.equal(s.at, '2026-01-02'); assert.ok(!s.visits || s.visits.length === 1);
});

test('a spot without coordinates can be edited, starred and ranked, and gets none made up', async () => {
  const w = load(); for (const k of ['a', 'b']) { w.put(k, k.toUpperCase(), { rating: k === 'a' ? 0 : 4 }); delete w.S.spots[k].lon; w.S.spots[k].lat = null; }
  await w.T.saveDet('a', { note: 'Words' }, true); await w.T.starIt('a', 4); w.T.rankStart('a'); await w.answer('a', ['a', 'b']); const s = w.S.spots.a; assert.deepEqual([s.note, s.rating, s.lon ?? null, s.lat ?? null], ['Words', 4, null, null]); assert.ok(s.rk != null);
});

// ---- the details on the page ----
const details = () => { const el = () => ({ on: {}, value: '', addEventListener(k, f) { this.on[k] = f; }, focus() {} }), els = { '#sd-note': el(), '#sd-date': el(), '#sd-more': el(), '#sd-done': el() }, w = load({ panel: { querySelector: s => els[s] || null, querySelectorAll: () => [] } }); w.put('a', 'A', { at: '2026-12-28' }); w.S.loc = { spot: 'a' }; w.T.det = { id: 'a', note: null, at: null }; w.T.wireDet('a');
  w.type = (...days) => { for (const d of days) { els['#sd-date'].value = d; els['#sd-date'].on.change(); } }; w.els = els; w.at = () => w.S.spots.a.at; return w; };
test('the caption box is as tall as its text: at first, and as it is typed; past its limit it scrolls; a box not laid out yet is left alone', () => {
  const w = details(), ta = w.els['#sd-note'], lines = n => { ta.value = Array(n).fill('x').join('\n'); }; Object.defineProperty(ta, 'scrollHeight', { get() { return this.shown === false ? 0 : 22 + 22 * this.value.split('\n').length; } }); ta.style = {};
  lines(3); w.T.wireDet('a'); assert.equal(ta.style.height, '90px', 'three lines, whole, when the details open'); lines(5); ta.on.input(); assert.equal(ta.style.height, '134px', 'and as it is typed'); lines(1); ta.on.input(); assert.equal(ta.style.height, '46px', 'shorter again (its css min-height holds it)');
  lines(40); ta.on.input(); assert.equal(ta.style.height, '220px', 'no taller than this: it scrolls'); ta.shown = false; ta.style = {}; ta.on.input(); assert.equal(ta.style.height, 'auto', 'not laid out: no height forced on it');
});
test('the date typed digit by digit is saved once, when it is done: the field left, Done, another control, or the page left', async () => {
  const ways = { left: w => w.els['#sd-date'].on.blur(), done: w => w.els['#sd-done'].on.click(), page: async w => { w.T.dropDet(); await null; }, control: w => w.T.saveDet('a', { kind: 'coffee' }) };
  for (const k in ways) { const w = details(); w.type('2026-01-28', '2026-10-28'); assert.deepEqual([w.at(), w.log.saves], ['2026-12-28', 0], k + ': nothing yet'); await ways[k](w); assert.deepEqual([w.at(), w.log.saves], ['2026-10-28', 1], k); }
  const w = details(); w.type('0002-10-28'); w.els['#sd-date'].on.blur(); assert.deepEqual([w.at(), w.log.saves, w.els['#sd-date'].value], ['2026-12-28', 0, '2026-12-28'], 'a year half typed is no date'); w.type('2026-10-28'); w.els['#sd-date'].value = w.at(); w.T.wireDet('a'); assert.equal(w.els['#sd-date'].value, '2026-10-28', 'put back after a redraw'); w.els['#sd-date'].on.blur(); assert.equal(w.at(), '2026-10-28');
  const v = details(); v.type('2026-10-28'); v.els['#sd-date'].on.blur(); v.S.spots.a.at = '2026-11-05'; v.els['#sd-note'].on.input(); await v.T.saveDet('a', { note: 'Words' }, true); assert.equal(v.els['#sd-date'].value, '2026-11-05', 'the field is the latest visit once saved');
});

test('a spot folded away or deleted by a sync while it was saved: its page opens without an error', () => {
  const src = between('  function addedSpot(', '  function addedPhotos('), run = spots => vm.runInNewContext(`let det = null; ${src}; addedSpot('s1', '', { replace: true }); [log, det]`, { log, state: { spots }, go: l => log.push(l.spot), isPhone: () => true, panel: {}, toastPlace() {}, window: { Confetti: {} }, Confetti: { burst: () => log.push('party') } }), log = [];
  assert.equal(run({})[1], null); assert.deepEqual(log.splice(0), ['s1'], 'the page of the entry that has it now, or the first screen'); assert.equal(run({ s1: { status: 'been' } })[1].id, 's1'); assert.deepEqual(log, ['s1', 'party']);
});

// ---- the photo list ----
test('the photo list: a repaint gives the focus back to the same star, Undo goes back over the spot\'s place, and Back to the small add sheet at its own height', async () => {
  const p = between('  function paint() {', '\n  }\n', photos) + '\n  }', got = [], a = { dataset: { fp: 'add', c: 'c1', r: '4' } };
  vm.runInNewContext(p + '; paint()', { head() {}, observe() {}, B: null, LOCK: '', document: { activeElement: a }, A: { panel: { contains: () => true, querySelector: s => { got.push(s); return null; } } } }); assert.ok(got.includes('[data-fp="add"][data-c="c1"][data-r="4"]'), got.join(' '));
  const nav = [line('function open(', photos), line('function back(', photos), between('  async function undo(', '  // an outing onto a road:', photos)].join('\n'), went = [], A = { state: { canWrite: true, draft: {}, loc: { region: 'marin', hood: 'H', sub: 'S', spot: 's1' }, spots: { s1: { hood: 'H', sub: 'S' } } }, isPhone: () => true, go: (l, o) => went.push([l, o.view, o.sheet]), addedSpot() {}, addDetent: () => 'half', removeSpot: async () => {} };
  const T = vm.runInNewContext(`let pinFor; const VIEW = 'photos'; ${nav}; ({ undo, back })`, { A, B: {}, own: (o, k) => o[k], snap: () => '', update() {}, say() {} }); await T.undo({ id: 'c1', sid: 's1', state: 'done' }); assert.deepEqual(plain(went), [[{ region: 'marin', hood: 'H', sub: 'S' }, 'photos', 'full']]);
  A.state.loc = {}; T.back(); assert.deepEqual(plain(went[1]), [{}, 'log', 'half']); delete A.addDetent; T.back(); assert.equal(went[2][2], undefined, '?add=old as before');
});

test('from photos: a new place, or one in the log without stars, is asked for them on its card; nothing is added without', async () => {
  const src = [between('  const asks =', '  function cardHtml(', photos), between('  async function add(c, n = 0)', '  const snapOf =', photos)].join('\n'), got = { saved: [], log: [] };
  const run = isNew => vm.runInNewContext(`(function (A, got) { const B = { cards: [] }, own = (o, k) => o[k], at = c => c, okDay = () => true, window = { Geom: { proj: p => p } }, update = () => {}, canPhoto = () => false, shown = () => false, snapOf = () => '', say = () => {}, noPhotos = () => '', undo = () => {}, undoOk = () => {}, kinds = () => '', tooBig = () => false, phLine = () => '', toSpot = (c, n) => got.log.push([c.spot, n]); ${src} return { asks, add }; })`)(
    { state: { canWrite: true, spots: {} }, needsName: () => false, locate: () => ({}), today: () => DAY, KINDS: {}, niceDate: String, commitSpot: async d => { got.saved.push(plain(d)); return 's1'; }, ...(isNew ? { askStars: () => '', unrated: id => id === 'bare' } : {}) }, got);
  const { asks, add } = run(true), card = o => ({ id: 'c1', name: 'Tartine', state: 'new', kind: 'food', lon: 1, lat: 1, day: DAY, ph: [], ...o });
  assert.ok(asks(card())); assert.ok(asks(card({ spot: 'bare' }))); assert.ok(!asks(card({ spot: 'rated' })));
  await add(card()); await add(card({ spot: 'bare' })); assert.deepEqual(got, { saved: [], log: [] }); await add(card(), 4); assert.equal(got.saved[0].rating, 4); assert.equal(got.saved[0].status, 'been'); await add(card({ spot: 'bare' }), 2); await add(card({ spot: 'rated' })); assert.deepEqual(plain(got.log), [['bare', 2], ['rated', 0]]);
  const old = run(false); assert.ok(!old.asks(card())); await old.add(card()); assert.equal(got.saved[1].rating, 0, '?add=old adds without');
});
