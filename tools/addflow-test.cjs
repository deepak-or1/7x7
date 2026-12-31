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
const CODE = [line('const ADD_NEW ='), line('const esc ='), line('const bare ='), line('const KINDS ='), line('const TYPES ='), line('const kindOf ='), line('const kindLabel ='), line('const attr ='), line('const VERDICT ='), line('const niceDate ='), line('const WHO_MAX ='), line('const okLL ='), line('const metres ='),
  between('  const ALSO_ID =', '  function saveFolded('), line('const myStars ='), between('  function heroAlt(', '  // a caption saved with its field'), between('  const typeField =', '  // the control in the details that has the focus'), between('  const detLeft =', '  // the long form for a spot:'),
  between('  let rk = null;', '  // only the card changes, in place'), between('  function rankPick(', '  async function rateToo('), line('const editDraft ='), between('  const unstarred =', '  async function toggleBm(')].join('\n');
const STUBS = `const who = () => state.me ?? me, today = () => '${DAY}', needsName = () => false, beforeWrite = async () => {}, persist = async () => { log.saves++; return true; }, rankDraw = () => {}, rankPhotos = () => {}, spotPhoto = id => (state.photos || {})[id] || null, toast = s => log.said.push(s), logEvent = k => log.events.push(k), setSaveState = () => {}, reflag = () => {}, isDone = () => true, recolor = () => {}, ft = String;
  const setHead = o => { log.head = o.title; }, addedBanner = () => '', askStars = () => ''; const go = (l, o) => { state.loc = l; state.view = o && o.view || null; }, render = () => {}, head = { querySelector: () => null }, detPhotos = () => {}, heroSync = () => {}, addedSpot = id => { log.opened = id; }, roadMode = () => false, locateXY = () => ({ hood: 'Mission', sub: null }), subByName = () => null, HOODS = [{ name: 'Mission', cx: 1, cy: 1 }], IDX = { Mission: 0 }, Geom = { unproj: () => [-122.4, 37.7] }, map = { redraw() {}, pop() {}, cam: {} }, stage = { classList: { remove() {} } };
  const panel = state.panel, docRef = state.docRef, streetOK = () => state.street !== false, heroArt = () => 'mission', performance = { now: () => (state.t = (state.t || 0) + 1000) }, sheet = { set() {} }, isPhone = () => true, toastPlace = () => {}, startLog = () => {}; let det = null, needs = 0;
  const Confetti = { burst: () => { log.party = (log.party || 0) + 1; } }, window = { Confetti, StreetMap: { box: () => '<map>' } }, StreetMap = window.StreetMap, ICON = { bookmark: '', pin: '', rank: '' };`;
function load(o = {}) { const state = { spots: {}, canWrite: true, loc: {}, draft: null, store: o.docRef ? 'sync' : 'local', docRef: o.docRef, panel: o.panel || { querySelector: () => null, querySelectorAll: () => [] } }, log = { saves: 0, said: [], events: [], opened: null };
  const T = vm.runInNewContext(`(function (state, me, log, location) { ${STUBS}\n${CODE}\n return { heroAlt, ranking, peersOf, rankText, rankStart, rankCard, rankLine, rankPick, rankAfter, rankOpen, wireRank, renderRank, rkFor, okRks, rankQueue, rankOnce, rankOnceOff, rankAllOpen, rankAllNext, renderRankAll, get ra() { return ra; }, typeOf, kindLabel, detBlock, wireDet, dropDet, get det() { return det; }, set det(v) { det = v; }, commitSpot, saveDraft, saveDet, editDraft, mergeSpots, unrated, starIt, get rk() { return rk; } }; })`, { Date, queueMicrotask, setTimeout: o.setTimeout || setTimeout, clearTimeout, localStorage: o.storage, navigator: o.navigator })(state, o.me ?? 'Ana', log, { search: o.search || '' });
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

// ---- the chip that names the place a photo is from ----
test('the place chip on a photo opens that place\'s page: a button when there is a page to open, the same words as text when there is none', () => {
  const src = between('  function srcChip(', '  function chipTap(', read('js/photos.js'));
  const mk = tag => ({ tagName: tag, className: 'hero-chip hero-src', hidden: true, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, replaceWith(n) { this.to = n; } });
  const run = (p, source, before, from = 'SPAN') => { const c0 = mk(from), c = vm.runInNewContext(`${src}; srcChip(c0, p, before)`, { c0, p, before, source, PIN: '<pin>', GO: '<go>', esc: x => String(x).replace(/</g, '&lt;'), document: { createElement: t => mk(t.toUpperCase()) } }); c.from = c0; return c; };
  const went = [], shut = [], p = { owner: 's1', label: 'Tartine <Bakery>', own: false };
  const b = run(p, o => () => went.push(o), () => shut.push(went.length));
  assert.equal(b.tagName, 'BUTTON'); assert.equal(b.from.to, b, 'the button takes the text\'s place on the page'); assert.equal(b.type, 'button'); assert.equal(b.className, 'hero-chip hero-src'); assert.equal(b.hidden, false); assert.equal(b.innerHTML, '<pin><span>Tartine &lt;Bakery></span><go>'); assert.equal(b.attrs['aria-label'], 'Open Tartine <Bakery>');
  let stopped = 0; b.onclick({ stopPropagation() { stopped++; } }); assert.deepEqual([went, shut, stopped], [['s1'], [0], 1], 'the viewer closes first, then the page opens, and the photo under the chip does not open');
  const t = run(p, () => null); assert.equal(t.tagName, 'SPAN'); assert.equal(t.from, t, 'already text: left in place'); assert.equal(t.onclick, null); assert.equal(t.innerHTML, '<pin><span>Tartine &lt;Bakery></span>', 'no page: text, as before');
  const back = run(p, () => null, null, 'BUTTON'); assert.equal(back.tagName, 'SPAN'); assert.equal(back.from.to, back, 'the next photo has no page: the button gives way to text');
  assert.equal(run(p, null).tagName, 'SPAN', 'no hook (a test, an older caller)'); assert.equal(run(p, () => { throw new Error('x'); }).tagName, 'SPAN', 'a hook that throws draws the text');
  const own = run({ owner: 's1', label: 'A', own: true }, () => () => went.push('own')); assert.equal(own.hidden, true); assert.equal(own.onclick, null, 'the page\'s own photos carry no chip');
  let n = 0; const gone = run(p, () => n++ ? null : () => went.push('late')); gone.onclick({ stopPropagation() {} }); assert.deepEqual(went, ['s1'], 'a place that went away between the drawing and the tap opens nothing');
  const P = read('js/photos.js'); assert.match(P, /srcChip\(el\.querySelector\('\.hero-src'\), p\);/); assert.match(P, /srcChip\(el\.querySelector\('\.lb-src'\), p, \(\) => close\(true\)\);/); assert.match(app, /onTaken: photoTaken, source: srcPage \}/);
});

test('on a hero the chip takes no touch, so a swipe that starts on it still moves the photos: the photo under it hands it the tap', () => {
  const src = between('  function chipTap(', '  function draw(el) {', read('js/photos.js')), css = read('css/app.css');
  const tap = (x, y, chip = true) => { let clicks = 0; const c = { getBoundingClientRect: () => ({ left: 12, top: 178, right: 145, bottom: 208 }), click() { clicks++; } }; const asked = [];
    const hit = vm.runInNewContext(`${src}; chipTap(el, ev)`, { el: { querySelector: q => { asked.push(q); return chip ? c : null; } }, ev: { clientX: x, clientY: y } }); assert.deepEqual(asked, ['button.hero-src:not([hidden])']); return [hit, clicks]; };
  assert.deepEqual(tap(60, 190), [true, 1]); assert.deepEqual(tap(8, 172), [true, 1], 'within a finger of it'); assert.deepEqual(tap(150, 214), [true, 1]);
  assert.deepEqual(tap(195, 370), [false, 0], 'the photo itself: the viewer'); assert.deepEqual(tap(160, 190), [false, 0]); assert.deepEqual(tap(60, 220), [false, 0]);
  assert.deepEqual(tap(0, 0), [false, 0], 'Enter on the photo'); assert.deepEqual(tap(60, 190, false), [false, 0], 'text, or no chip: the viewer, as before');
  assert.match(read('js/photos.js'), /addEventListener\('click', ev => \{ if \(!chipTap\(el, ev\)\) open\(srcs, \+b\.dataset\.i\); \}\)/);
  assert.match(css, /\n\.hero-src \{[^}]*pointer-events: none;/); assert.doesNotMatch(css, /button\.hero-src[^{]*\{[^}]*pointer-events/, 'the button on a hero lets touches through');
});

test('where the chip goes: the spot the photo is of (the entry it is folded into), or the section; nowhere when that page is the one in view', () => {
  const src = between('  const srcPage = owner => {', '  const vibeLook =');
  const world = (loc, view) => { const went = [], asked = [], state = { spots: { s1: { hood: 'Mission', sub: 'Valencia' }, s2: { hood: 'Mission', also: ['old.1'] } }, loc: { spot: null, hood: 'Mission', sub: null, road: null, ...loc }, view: view || null };
    const ctx = { state, ownerKey: { spot: id => id.replace(/\./g, '_'), section: (h, s) => 'h-' + h.toLowerCase() + '--' + s.toLowerCase() }, alsoOf: id => state.spots[id].also || [], subs: h => { asked.push(h); return h === 'Mission' ? [{ name: 'Valencia' }] : []; }, go: (l, o) => went.push([l, o]) };
    return { went, asked, at: o => { const f = vm.runInNewContext(`${src}; srcPage(o)`, { ...ctx, o }); if (f) f(); return !!f; } }; };
  let w = world(); assert.equal(w.at('s1'), true); assert.equal(w.at('old_1'), true); assert.equal(w.at('h-mission--valencia'), true); assert.equal(w.at('h-mission'), false, 'the place itself has no chip to follow'); assert.equal(w.at('nobody'), false);
  assert.deepEqual(plain(w.went), [[{ spot: 's1' }, { tap: true }], [{ spot: 's2' }, { tap: true }], [{ hood: 'Mission', sub: 'Valencia' }, { tap: true }]]); assert.deepEqual(w.asked, ['Mission', 'Mission', 'Mission'], 'only the sections of the place in view, and only for a photo that is no spot\'s');
  w = world({ hood: null }); assert.equal(w.at('h-mission--valencia'), false); assert.deepEqual(w.asked, []);
  w = world({ spot: 's2' }); assert.equal(w.at('old_1'), false, 'a folded entry\'s photo on its own spot\'s page'); assert.equal(w.at('s1'), true);
  w = world({ spot: 's2', hood: 'Castro', sub: 'Stale' }); assert.equal(w.at('old_1'), false, 'the same, when the place in view is a sync behind');
  w = world({ sub: 'Valencia' }); assert.equal(w.at('h-mission--valencia'), false); assert.equal(w.at('s1'), true, 'a spot\'s photo on its section\'s page');
  w = world({ spot: 's1', sub: 'Valencia' }); assert.equal(w.at('s1'), false); assert.equal(w.at('h-mission--valencia'), true, 'a section\'s photo seen from a spot in it'); w = world({ spot: 's1', sub: 'Valencia' }, 'log'); assert.equal(w.at('s1'), true, 'from another view of that spot');
});

// ---- the order ----
test('the order is the picks\', whatever the stars; a spot never picked has no place, and a bookmark or another category is not in it', () => {
  const w = load(); w.put('a', 'four, old'); w.put('b', 'four, new'); w.put('c', 'four, second', { rk: 2 }); w.put('d', 'two, first', { rating: 2, rk: 1 }); w.put('e', 'five', { rating: 5 }); w.put('f', 'no stars', { rating: 0 }); w.put('g', 'bookmark', { status: 'want', rating: 0, rk: 0.5 }); w.put('h', 'coffee', { kind: 'coffee', rk: 9 });
  assert.deepEqual(w.names('food'), ['two, first', 'four, second']); assert.deepEqual(plain(w.T.peersOf('a')), ['d', 'c']);
  assert.equal(w.T.rankText('c'), 'No. 2 of 2 in Food'); assert.equal(w.T.rankText('h'), 'No. 1 of 1 in Coffee');
  for (const k of ['a', 'f']) { assert.match(w.T.rankLine(k), /data-rk="start">Rank it</); assert.match(w.T.rankLine(k), /data-rk="list">See the Food list</); assert.doesNotMatch(w.T.rankLine(k), /No\. /); }
  assert.match(w.T.rankLine('c'), /No\. 2 of 2 in Food.*data-rk="start">Rank again</); assert.doesNotMatch(w.T.rankLine('h'), /Rank again/, 'the only one ranked: nothing to be ranked against');
  assert.equal(w.T.rankCard('g'), ''); assert.equal(w.T.rankLine('g'), '', 'a bookmark has no place, and is not ranked'); assert.equal(w.T.rankOpen('g'), false);
  w.S.canWrite = false; assert.doesNotMatch(w.T.rankLine('a') + w.T.rankLine('c'), /data-rk="start"/, 'a log that is only read');
});

test('ranked against the whole category, whatever the stars: a new spot with three can be No. 1, above fives', async () => {
  const w = load(); for (const [i, r] of [5, 5, 4, 3].entries()) w.put('p' + i, 'P' + i, { rating: r, rk: i + 1 }); const id = await w.T.commitSpot(draft({ rating: 3 }), 'New place'); assert.equal(w.T.rk.mode, 'ask', 'asked by itself');
  assert.equal(await w.answer(id, [id, 'p0', 'p1', 'p2', 'p3']), 3); assert.equal(w.T.rankText(id), 'No. 1 of 5 in Food'); assert.deepEqual(plain(w.T.ranking('food')), [id, 'p0', 'p1', 'p2', 'p3']);
});

test('as few picks as it takes, ceil(log2(n + 1)) at most, and the exact place, for every place there is; the others keep their numbers', async () => {
  for (const n of [1, 2, 3, 7, 8, 20]) { let most = 0; for (let at = 0; at <= n; at++) { const w = load(), order = []; for (let i = 0; i < n; i++) order.push(w.put('p' + i, 'P' + i, { rating: 1 + i % 5, rk: i + 1 })); const others = order.slice(); order.splice(at, 0, w.put('new', 'New')); w.T.rankStart('new');
    const k = await w.answer('new', order); most = Math.max(most, k); assert.deepEqual(plain(w.T.ranking('food')), order, `${n}: place ${at + 1}`); assert.deepEqual(others.map(k => w.S.spots[k].rk), others.map((_, i) => i + 1)); assert.equal(w.T.rankText('new'), `No. ${at + 1} of ${n + 1} in Food`); }
    assert.equal(most, Math.ceil(Math.log2(n + 1)), n + ' ranked'); }
});

test('a pick writes the place and nothing else, and to no spot that has none', async () => {
  const w = load(); for (const [i, k] of ['a', 'b', 'c'].entries()) w.put(k, k, { rk: i + 1 }); w.put('u', 'Not ranked'); w.put('n', 'N'); const was = plain(w.S.spots); w.T.rankStart('n'); await w.answer('n', ['a', 'n', 'b', 'c']); const { rk, ...n } = plain(w.S.spots.n); assert.equal(rk, 1.5); assert.deepEqual({ ...plain(w.S.spots), n }, was);
});

test('the first of a list: Rank it makes it No. 1 with no question, however many are not ranked; it is never done by itself', async () => {
  const w = load(); w.put('a', 'A'); const id = await w.T.commitSpot(draft({ rating: 4 }), 'New place'); assert.equal(w.T.rk, null); assert.equal(w.S.spots[id].rk, undefined); assert.match(w.T.rankLine(id), />Rank it</);
  await w.T.rankStart(id); assert.equal(w.T.rk.n, 0); assert.equal(w.T.rk.mode, 'done'); assert.equal(w.T.rankText(id), 'No. 1 of 1 in Food'); assert.deepEqual(w.names('food'), ['New place']);
});

test('Not now: a spot with no place still has none, and one ranked again keeps the place it had', async () => {
  const stop = { on: {}, dataset: { rk: 'stop' }, addEventListener(k, f) { this.on[k] = f; } }; const w = load({ panel: { querySelector: () => null, querySelectorAll: s => s === '[data-rk]' ? [stop] : [] } }); for (const [i, k] of ['a', 'b', 'c', 'd'].entries()) w.put(k, k, { rk: i + 1 }); w.put('n', 'N');
  for (const [id, place] of [['n', undefined], ['c', 3]]) { delete stop._rk; w.T.wireRank(id); w.T.rankStart(id); assert.ok(!w.T.rk.ids.includes(id), 'not asked about itself'); const m = w.T.rk; await w.T.rankPick(id, 'me'); assert.equal(m.mode, 'ask', 'mid-way'); stop.on.click(); assert.equal(w.T.rk.mode, 'stop'); assert.equal(w.S.spots[id].rk, place); assert.equal(w.log.saves, 0); }
  assert.deepEqual(w.names('food'), ['a', 'b', 'c', 'd']); w.T.rankStart('d'); await w.answer('d', ['d', 'a', 'b', 'c']); assert.deepEqual(w.names('food'), ['d', 'a', 'b', 'c'], 'ranked again');
});

test('a log ranked among equal stars before: ordered by its numbers, more stars first on the same one, and numbered afresh by the next pick', async () => {
  const w = load(); w.put('y', 'four 1', { rk: 1 }); w.put('x', 'five 1', { rating: 5, rk: 1 }); w.put('v', 'four 2', { rk: 2 }); w.put('z', 'five 2', { rating: 5, rk: 2 }); w.put('w', 'five 2 too', { rating: 5, rk: 2 }); const order = ['x', 'y', 'w', 'z', 'v'];
  assert.deepEqual(plain(w.T.ranking('food')), order); w.S.spots = Object.fromEntries(Object.entries(w.S.spots).reverse()); assert.deepEqual(plain(w.T.ranking('food')), order, 'however the log lists them'); assert.equal(w.T.rankText('y'), 'No. 2 of 5 in Food');
  w.put('n', 'N'); order.splice(4, 0, 'n'); w.T.rankStart('n'); await w.answer('n', order); assert.deepEqual(plain(w.T.ranking('food')), order); assert.deepEqual(order.map(k => w.S.spots[k].rk), [1, 2, 3, 4, 5, 6]);
});

test('the list: the ranked ones with their numbers, then Not ranked yet with the others, most stars first, then newest', () => {
  const w = load(); w.put('a', 'Old four'); w.put('b', 'New four'); w.put('c', 'Five', { rating: 5 }); w.put('d', 'Second', { rk: 2 }); w.put('e', 'First', { rating: 2, rk: 1 }); w.put('f', 'Bookmark', { status: 'want' }); w.put('g', 'Bar', { kind: 'drink' });
  const rows = id => { w.T.renderRank(id); return [...w.S.panel.innerHTML.matchAll(/class="rk-n">(\d*)<\/span>(?:<span class="rk-sq"[^>]*><i>[^<]*<\/i><\/span>)?<span class="nm">([^<]*)<|<h3>([^<]*)/g)].map(m => m[3] || m[1] + ' ' + m[2]); };
  assert.deepEqual(rows('b'), ['1 First', '2 Second', 'Not ranked yet', ' Five', ' New four', ' Old four']); assert.equal(w.log.head, 'Food'); assert.deepEqual(rows('g'), ['Not ranked yet', ' Bar']); w.S.spots.g.rk = 1; assert.deepEqual(rows('g'), ['1 Bar']);
});

// ---- an order each ----
const place = (w, id) => (w.T.rankCard(id).match(/No\. \d+/) || [''])[0], says = h => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
test('two people ranking the same spots have an order each: the logger\'s in rk, the other\'s in rks, and neither\'s picks move the other\'s', async () => {
  const w = load(); for (const k of ['a', 'b', 'c']) w.put(k, k.toUpperCase()); w.put('s', 'S', { by: 'Sama' }); const as = async (me, order) => { w.S.me = me; for (const k of order) { w.T.rankStart(k); await w.answer(k, order); } };
  await as('Ana', ['a', 'b', 'c', 's']); assert.deepEqual(plain(w.T.ranking('food')), ['a', 'b', 'c', 's']); assert.deepEqual(plain(w.T.ranking('food', 'Sama')), []); assert.equal(w.S.spots.a.rks, undefined); assert.equal(w.S.spots.s.rk, undefined, 'Sama logged it: not hers to be given'); assert.deepEqual(plain(w.S.spots.s.rks).map(e => e.by), ['Ana']);
  const mine = plain(w.S.spots); w.S.me = 'Sama'; assert.deepEqual(plain(w.T.ranking('food')), []); assert.ok(w.T.rankOpen('a')); await as('sama', ['s', 'c', 'b', 'a']);
  assert.deepEqual(plain(w.T.ranking('food')), ['s', 'c', 'b', 'a']); assert.deepEqual(plain(w.T.ranking('food', 'Ana')), ['a', 'b', 'c', 's'], 'hers as they were'); for (const k of ['a', 'b', 'c']) assert.equal(w.S.spots[k].rk, mine[k].rk); assert.deepEqual(plain(w.S.spots.s.rks), mine.s.rks); assert.equal(typeof w.S.spots.s.rk, 'number'); assert.equal(w.T.rankText('a'), 'No. 4 of 4 in Food');
  w.S.me = 'Ana'; assert.equal(w.T.rankText('a'), 'No. 1 of 4 in Food'); const theirs = plain(w.T.ranking('food', 'Sama')); w.T.rankStart('a'); await w.answer('a', ['b', 'c', 's', 'a']); assert.deepEqual(plain(w.T.ranking('food')), ['b', 'c', 's', 'a']); assert.deepEqual(plain(w.T.ranking('food', 'Sama')), theirs);
});

test('numbering a list afresh writes the viewer\'s own numbers only', async () => {
  const w = load({ me: 'Sama' }); w.put('a', 'A', { rk: 7, rating: 5, rks: [{ by: 'Sama', rk: 1 }, { by: 'Ben', rk: 3 }] }); w.put('b', 'B', { rk: 6, rks: [{ by: 'Sama', rk: 1 }] }); w.put('n', 'N', { rk: 5 }); w.T.rankStart('n'); await w.answer('n', ['a', 'n', 'b']);
  assert.deepEqual(['a', 'n', 'b'].map(k => [w.S.spots[k].rk, w.T.rkFor(w.S.spots[k], 'Sama')]), [[7, 1], [5, 2], [6, 3]]); assert.equal(w.T.rkFor(w.S.spots.a, 'Ben'), 3);
});

test('a place from before there was an order each is the logger\'s; without a name, or a logger, it is the viewer\'s', () => {
  const w = load(); w.put('a', 'A', { rk: 1 }); w.put('b', 'B', { rk: 2, by: 'Sama' }); w.put('c', 'C', { rk: 3, by: undefined }); assert.deepEqual(plain(w.T.ranking('food')), ['a', 'c']); assert.deepEqual(plain(w.T.ranking('food', 'Sama')), ['b', 'c']);
  w.S.me = ''; assert.deepEqual(plain(w.T.ranking('food')), ['a', 'b', 'c']);
});

test('okRks keeps named, unrepeated numbers that are not the logger\'s', () => {
  const { okRks } = load().T; assert.deepEqual(plain(okRks([{ by: 'Sama', rk: 2 }, { by: 'sama', rk: 3 }, { by: 'ana', rk: 1 }, { by: '', rk: 1 }, { by: 'Ben', rk: '4' }, { by: 'Cy', rk: NaN }, null, 7, { by: 'Di', rk: -1.5, x: 1 }], 'Ana')), [{ by: 'Sama', rk: 2 }, { by: 'Di', rk: -1.5 }]);
  assert.deepEqual(plain(okRks([{ by: 'Sama', rk: 2 }], '')), []); assert.deepEqual(plain(okRks({ by: 'Sama', rk: 2 }, 'Ana')), []); assert.equal(okRks(Array.from({ length: 30 }, (_, i) => ({ by: 'P' + i, rk: i })), 'Ana').length, 12);
});

test('the spot\'s page: the viewer\'s place, and under it that of the others in their own order, two at most; not ranked by the viewer, Rank it and theirs', () => {
  const w = load(), r = (rk, sama, ben) => ({ rk, rks: [{ by: 'Sama', rk: sama }, ...(ben ? [{ by: 'Ben <b>', rk: ben }, { by: 'Cy', rk: 1 }] : [])] }); w.put('a', 'A', r(1, 9)); w.put('b', 'B', r(2, 3, 1)); w.put('u', 'U', { rks: [{ by: 'Sama', rk: 4 }] });
  assert.match(says(w.T.rankLine('b')), /^No\. 2 of 2 in Food Rank again Sama: No\. 1 · Ben &lt;b>: No\. 1$/); assert.match(says(w.T.rankLine('a')), /No\. 1 of 2 in Food Rank again Sama: No\. 3$/); assert.match(says(w.T.rankLine('u')), /^Rank it See the Food list Sama: No\. 2$/); w.T.det = { id: 'a' }; assert.match(says(w.T.rankCard('a')), /^No\. 1 of 2 in Food Rank again Sama: No\. 3$/);
  w.S.me = 'Sama'; w.T.det = null; assert.match(says(w.T.rankLine('a')), /^No\. 3 of 3 in Food Rank again Ana: No\. 1$/);
});

test('everyone\'s place stays through an edit by anyone, and all go when the spot leaves the list; a double folded in brings its own', async () => {
  const w = load({ me: 'Sama' }), rks = [{ by: 'Sama', rk: 3 }, { by: 'Ben', rk: 1 }]; w.put('a', 'A', { rk: 2, rks }); await w.T.saveDet('a', { note: 'Words' }, true); await w.T.saveDet('a', { star: 5 }); assert.deepEqual([w.S.spots.a.rk, plain(w.S.spots.a.rks)], [2, rks]);
  await w.T.saveDet('a', { kind: 'coffee' }); assert.deepEqual([w.S.spots.a.rk, w.S.spots.a.rks], [undefined, undefined]);
  const f = load(), at = { lon: -122.4 }, two = (x, y) => { f.S.spots = {}; f.put('s1', 'Same place', { ...at, ...x }); f.put('s2', 'Same place', { ...at, ...y }); f.T.mergeSpots(); const s = f.S.spots.s1; assert.deepEqual(Object.keys(f.S.spots), ['s1']); return [s.rk, s.rks && plain(s.rks)]; };
  assert.deepEqual(two({ rk: 1 }, { by: 'Sama', rk: 4, rks: [{ by: 'Ana', rk: 9 }, { by: 'Ben', rk: 5 }] }), [1, [{ by: 'Sama', rk: 4 }, { by: 'Ben', rk: 5 }]], 'each under its own name, the kept one\'s own first');
  assert.deepEqual(two({}, { by: 'Sama', rk: 4, rks: [{ by: 'Ana', rk: 9 }] }), [9, [{ by: 'Sama', rk: 4 }]], 'the logger\'s own, from the other entry; Sama\'s is not taken for it'); assert.deepEqual(two({ rk: 1, rks: [{ by: 'Sama', rk: 2 }] }, { by: 'Sama', rk: 4 }), [1, [{ by: 'Sama', rk: 2 }]]);
  assert.deepEqual(two({ rk: 1 }, { by: 'Sama', rk: 4, kind: 'coffee' }), [1, undefined], 'another list\'s number means nothing here');
});

// ---- too close to call, Back ----
const ranked = (n, o) => { const w = load(o); for (let i = 0; i < n; i++) w.put('p' + i, 'P' + i, { rk: i + 1 }); w.put('n', 'N'); return w; }, vs = w => (w.T.rankCard(w.T.rk.id).match(/data-rk="it">.*?<b>([^<]*)/) || [])[1];
test('Too close to call asks about another one, the nearest the middle, and never ends it by itself while one is left', async () => {
  const w = ranked(7); w.T.rankStart('n'); const seen = []; for (let i = 0; i < 6; i++) { seen.push(vs(w)); await w.T.rankPick('n', 'skip'); assert.equal(w.T.rk.mode, 'ask'); } assert.deepEqual(seen, ['P3', 'P2', 'P4', 'P1', 'P5', 'P0']); assert.equal(w.log.saves, 0); assert.equal(w.S.spots.n.rk, undefined);
  await w.T.rankPick('n', 'me'); assert.equal(w.T.rk.mode, 'done', 'better than the last one: beside the middle one of those too close to call above it'); assert.deepEqual(plain(w.T.ranking('food')), ['p0', 'p1', 'p2', 'p3', 'n', 'p4', 'p5', 'p6']);
});

test('all of them too close to call: just below the one of them in the middle, saved, and it says beside which', async () => {
  const w = ranked(3); w.T.rankStart('n'); for (let i = 0; i < 3; i++) await w.T.rankPick('n', 'skip'); assert.equal(w.T.rk.mode, 'done'); assert.equal(w.log.saves, 1); assert.deepEqual(plain(w.T.ranking('food')), ['p0', 'p1', 'n', 'p2']); assert.match(says(w.T.rankCard('n')), /Too close to call with P1: placed next to it/);
  const x = ranked(3); x.T.rankStart('n'); await x.T.rankPick('n', 'skip'); assert.equal(vs(x), 'P0'); await x.T.rankPick('n', 'it'); assert.equal(vs(x), 'P2', 'the one skipped is not asked about again'); await x.T.rankPick('n', 'me'); assert.deepEqual(plain(x.T.ranking('food')), ['p0', 'p1', 'n', 'p2']); assert.match(says(x.T.rankCard('n')), /Too close to call with P1/);
  const other = {}, y = ranked(3, { docRef: other }); other.read = async () => { delete y.S.spots.p2; }; y.T.rankStart('n'); for (let i = 0; i < 3; i++) await y.T.rankPick('n', 'skip'); assert.deepEqual(plain(y.T.ranking('food')), ['p0', 'p1', 'n'], 'the lowest was deleted on another phone meanwhile'); assert.match(says(y.T.rankCard('n')), /with P1: placed/);
});

test('Back takes back the last answer or skip, one at a time, and is not there before the first', async () => {
  const back = { on: {}, dataset: { rk: 'back' }, addEventListener(k, f) { this.on[k] = f; } }, w = ranked(7, { panel: { querySelector: () => null, querySelectorAll: s => s === '[data-rk]' ? [back] : [] } }); w.T.wireRank('n'); w.T.rankStart('n'); const hidden = () => /data-rk="back" style="visibility:hidden"/.test(w.T.rankCard('n')), at = () => { const { lo, hi, n, beat, lost, skip } = plain(w.T.rk); return { lo, hi, n, beat, lost, skip }; };
  assert.ok(hidden()); const seen = []; for (const v of ['it', 'skip', 'skip']) { seen.push([at(), vs(w)]); await w.T.rankPick('n', v); assert.ok(!hidden()); } while (seen.length) { back.on.click(); assert.deepEqual([at(), vs(w)], seen.pop()); } assert.ok(hidden()); back.on.click(); assert.equal(w.T.rk.mode, 'ask'); assert.equal(await w.answer('n', ['n', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']), 3); assert.equal(w.T.rankText('n'), 'No. 1 of 8 in Food');
});

test('the question says how many there can be, more only when one was skipped; its keys, and the second tap of a double tap on what is under it', async () => {
  const w = ranked(7), q = () => says(w.T.rankCard('n')).match(/Question (\d+) of up to (\d+)/).slice(1).map(Number); w.T.rankStart('n'); assert.deepEqual(q(), [1, 3]); await w.T.rankPick('n', 'it'); assert.deepEqual(q(), [2, 3]); await w.T.rankPick('n', 'skip'); assert.deepEqual(q(), [3, 4]); let m = 0; while (w.T.rk.mode === 'ask') { const [n, most] = q(); assert.ok(n <= most); await w.T.rankPick('n', m++ ? 'it' : 'me'); }
  const card = { on: {}, addEventListener(k, f) { this.on[k] = f; } }, k = ranked(7, { panel: { querySelector: s => s === '#rk' ? card : null, querySelectorAll: () => [] } }), key = (key, o) => { let kept = true; card.on.keydown({ key, preventDefault() { kept = false; }, stopPropagation() {}, ...o }); return kept; }; k.T.rankStart('n'); k.T.wireRank('n'); const now = () => [k.T.rk.lo, k.T.rk.hi, k.T.rk.skip.length, k.T.rk.mode];
  assert.ok(key('x')); assert.ok(key('s', { metaKey: true })); assert.ok(!key('ArrowRight')); assert.deepEqual(now(), [4, 7, 0, 'ask']); key('s'); assert.deepEqual(now(), [4, 7, 1, 'ask']); k.S.t -= 900; key('s'); assert.deepEqual(now(), [4, 7, 1, 'ask'], '100 ms later: not an answer'); key('ArrowLeft'); assert.deepEqual(now(), [4, 4, 1, 'save']);
  const e = ranked(3, { panel: { querySelector: s => s === '#rk' ? card : null, querySelectorAll: () => [] } }); delete card._rk; e.T.rankStart('n'); e.T.wireRank('n'); key('Escape'); assert.equal(e.T.rk.mode, 'stop'); assert.equal(e.S.spots.n.rk, undefined);
});

test('the result: the place, its neighbours, a party for a new No. 1 of three or more; the first of a list says so', async () => {
  const w = ranked(3); w.T.rankStart('n'); await w.answer('n', ['p0', 'n', 'p1', 'p2']); assert.equal(says(w.T.rankCard('n')), 'No. 2 of 4 in Food 1 P0 2 N 3 P1 See the list Rank again'); assert.equal(w.T.rankLine('n'), '', 'said once'); assert.equal(w.log.party, undefined);
  w.T.rankStart('n'); await w.answer('n', ['n', 'p0', 'p1', 'p2']); assert.equal(says(w.T.rankCard('n')), 'No. 1 of 4 in Food 1 N 2 P0 See the list Rank again'); await w.T.saveDet('n', { star: 2 }); assert.equal(w.T.rankCard('n'), ''); assert.match(w.T.rankLine('n'), /No\. 1 of 4 in Food/, 'after another save, the line again');
  const p = ranked(3); p.S.loc = { spot: 'n' }; p.T.rankStart('n'); await p.answer('n', ['n', 'p0', 'p1', 'p2']); assert.equal(p.log.party, 1); const o = ranked(1); o.S.loc = { spot: 'n' }; o.T.rankStart('n'); await o.answer('n', ['n', 'p0']); assert.equal(o.log.party, undefined, 'one of two'); const f = ranked(0); await f.T.rankStart('n'); assert.match(says(f.T.rankCard('n')), /^No\. 1 First in Food See the list$/);
});

// ---- rank all ----
const store = () => { const m = {}; return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const session = async (w, list, once) => { w.S.view = null; await w.T.rankAllOpen(list, once); w.T.renderRankAll(); return () => [w.log.head, says(w.S.panel.innerHTML)]; };
test('rank all: the list with most to rank first, each in the order it shows them; only what the viewer could rank and has not', () => {
  const w = load(); w.put('c1', 'C1', { kind: 'coffee' }); w.put('f1', 'F1', { rating: 3, too: [{ by: 'Sama', r: 4 }] }); w.put('f2', 'F2', { rating: 5 }); w.put('f3', 'F3', { rk: 1 }); w.put('f4', 'F4', { rks: [{ by: 'Sama', rk: 1 }] }); w.put('b1', 'B1', { kind: 'drink', type: 'bar' }); w.put('b2', 'B2', { kind: 'drink', type: 'bar' }); w.put('w', 'W', { status: 'want' }); w.put('o', 'O', { kind: 'other' });
  assert.deepEqual(plain(w.T.rankQueue()), ['f2', 'f4', 'f1', 'b2', 'b1', 'c1']); assert.deepEqual(plain(w.T.rankQueue('drink:bar')), ['b2', 'b1']); w.S.me = 'Sama'; assert.deepEqual(plain(w.T.rankQueue('food')), ['f1', 'f3', 'f2'], 'by her own stars, not the logger\'s');
});

test('a session: a list\'s first is placed with no question, each is saved as it is placed, Not now goes on to the next, and the end says what was done', async () => {
  const later = [], stop = { on: {}, dataset: { rk: 'stop' }, addEventListener(k, f) { this.on[k] = f; } }, w = load({ setTimeout: (f, ms) => later.push([f, ms]), panel: { querySelector: () => null, querySelectorAll: s => s === '[data-rk]' ? [stop] : [] } }), next = () => { delete stop._rk; const [f, ms] = later.pop(); assert.equal(ms, 1200); f(); w.T.renderRankAll(); };
  w.put('f1', 'F1'); w.put('f2', 'F2'); w.put('f3', 'F3'); w.put('c1', 'C1', { kind: 'coffee' }); const show = await session(w); await null; await null; assert.equal(w.S.view, 'rankall'); w.T.renderRankAll(); assert.equal(w.T.ra.total, 4); assert.deepEqual(show(), ['Food', 'No. 1 First in Food 1 F3 Next']); assert.equal(w.log.saves, 1); assert.ok(w.S.spots.f3.rk != null);
  next(); assert.match(show()[1], /^Food · Question 1 of 1 Which was better\? 🍜 F2 .* or 🍜 F3/); await w.T.rankPick('f2', 'me'); assert.equal(w.log.saves, 2); w.T.renderRankAll(); assert.equal(show()[1], 'No. 1 of 2 in Food 1 F2 2 F3 Next'); assert.match(w.S.panel.innerHTML, /width:50\.0%/);
  next(); assert.match(show()[1], /F1 /); assert.equal(w.T.rk.id, 'f1'); stop.on.click(); assert.equal(w.S.spots.f1.rk, undefined); assert.equal(w.T.rk.id, 'c1', 'the session goes on'); await null; await null; assert.equal(w.log.saves, 3); w.T.renderRankAll(); assert.deepEqual(show(), ['Coffee', 'No. 1 First in Coffee 1 C1 Next']);
  next(); assert.deepEqual(show(), ['3 ranked', 'Food 2 1 F2 2 F3 Coffee 1 1 C1 See your lists']); assert.equal(w.log.party, 1); assert.match(w.S.panel.innerHTML, /data-rk="lists" data-l="food"/); assert.deepEqual(plain(w.T.ranking('food')), ['f2', 'f3']);
  const a = load({ setTimeout: () => 1 }); a.put('x', 'X'); const s = await session(a, 'food'); await null; await null; await a.T.rankAllNext(); a.T.renderRankAll(); assert.equal(s()[0], 'All ranked');
});

test('a session reads the shared log once in 30 s, not before every save, but again before it numbers a list afresh; a spot ranked elsewhere meanwhile is passed over', async () => {
  const other = { reads: 0, read: async () => { other.reads++; } }, w = load({ docRef: other, setTimeout: () => 1 }); for (const k of ['a', 'b', 'c', 'd']) w.put(k, k.toUpperCase()); await session(w); for (let i = 0; i < 9; i++) await null; const one = other.reads; assert.ok(one >= 1 && one <= 2, 'at the start');
  w.T.rankAllNext(); assert.equal(w.T.rk.id, 'c'); assert.equal(w.log.saves, 1); await w.T.rankPick('c', 'me'); assert.equal(w.log.saves, 2); assert.equal(other.reads, one, 'no other read'); w.S.spots.b.rk = 99; w.T.rankAllNext(); assert.equal(w.T.rk.id, 'a');
  w.S.spots.c.rk = w.S.spots.d.rk = 1; w.S.spots.b.rk = 1; w.T.rankStart('a'); await w.answer('a', ['c', 'a', 'b', 'd']); assert.equal(other.reads, one + 1, 'every number of the list is about to be written');
});

test('the card on the first screen: at least three to rank, a log that can be written, and never again once put away or a session from it reached its end', async () => {
  const s = store(), w = load({ storage: s, setTimeout: () => 1 }); w.put('a', 'A'); w.put('b', 'B', { kind: 'coffee' }); w.put('r', 'R', { rk: 1 }); w.put('o', 'O', { kind: 'other' }); assert.equal(w.T.rankOnce(), ''); w.put('c', 'C'); assert.equal(says(w.T.rankOnce()), '🏆 Rank your spots 3 spots in 2 lists. A few taps each; stop any time. Start Not now'); w.S.canWrite = false; assert.equal(w.T.rankOnce(), ''); w.S.canWrite = true;
  w.T.rankOnceOff(); assert.deepEqual(s.m, { 'sbs-rankall': '1' }); assert.equal(w.T.rankOnce(), ''); assert.equal(load({ storage: s }).T.rankOnce(), '');
  for (const once of [true, false]) { const t = store(), x = load({ storage: t, setTimeout: () => 1 }); for (const k of ['a', 'b', 'c']) x.put(k, k, { kind: { a: 'food', b: 'coffee', c: 'park' }[k] }); await session(x, null, once); for (let i = 0; i < 2; i++) { await x.T.rankAllNext(); assert.deepEqual(Object.keys(t.m), once && i ? ['sbs-rankall'] : [], 'not before the last one has its place; then at once, not only at the end screen'); } await x.T.rankAllNext(); assert.equal(x.T.ra.end, true); assert.deepEqual(Object.keys(t.m), once ? ['sbs-rankall'] : []); }
});

test('a read of the shared log that failed is not gone by: the next save in the session reads again', async () => {
  const other = { reads: 0, read: async () => { other.reads++; return false; } }, w = load({ docRef: other, setTimeout: () => 1 }); for (const k of ['a', 'b', 'c', 'd']) w.put(k, k.toUpperCase()); await session(w); for (let i = 0; i < 9; i++) await null; const one = other.reads;
  w.T.rankAllNext(); assert.equal(w.T.rk.id, 'c'); await w.T.rankPick('c', 'me'); assert.equal(w.log.saves, 2); assert.ok(other.reads > one, 'read again before the save');
});
// ---- the list, per person ----
test('the list, whose order: a switch only when someone else ranked spots of it; theirs is read only, and Both compares the places', () => {
  const tabs = {}, w = load({ panel: { querySelector: () => null, querySelectorAll: s => s === '[data-lv]' ? ['me', 'them', 'both'].map(lv => ({ dataset: { lv }, addEventListener(_, f) { tabs[lv] = f; } })) : [] } }); const put = (id, a, b, o) => w.put(id, id.toUpperCase(), { ...(a ? { rk: a } : {}), ...(b ? { rks: [{ by: 'Sama', rk: b }] } : {}), ...o });
  put('a', 1); w.T.renderRank('a'); assert.doesNotMatch(w.S.panel.innerHTML, /data-lv/); put('b', 2, 5); put('c', 3, 2); put('d', 4, 1); put('e', 5, 9); put('f', 0, 3); put('g'); const show = (id = 'b') => { w.T.renderRank(id); return says(w.S.panel.innerHTML); }, foot = ' Your picks make the order. Stars do not change it.', row = /★+ ?|🍜 /g; // (the stars, and a row's square with no photo)
  assert.equal(show().replace(row, ''), "Yours Sama's Both 1 A Mission 2 B Mission 3 C Mission 4 D Mission 5 E Mission Not ranked yet Rank these G Mission F Mission" + foot);
  tabs.them(); assert.equal(show().replace(row, ''), "Yours Sama's Both 1 D Mission 2 C Mission 3 F Mission 4 B Mission 5 E Mission" + foot); assert.doesNotMatch(w.S.panel.innerHTML, /data-rk=/);
  tabs.both(); assert.equal(show(), "Yours Sama's Both You agree on 2 of 4. Furthest apart: D (you No. 4, Sama No. 1). C Mission You 3 · Sama 2 D Mission You 4 · Sama 1 B Mission You 2 · Sama 4 E Mission You 5 · Sama 5" + foot);
  w.S.spots.a.rks = [{ by: 'Sama', rk: 0 }]; assert.match(show(), /You both put A first\. Furthest apart: B \(you No\. 2, Sama No\. 5\)\./); put('k', 1, 0, { kind: 'coffee' }); put('m', 0, 1, { kind: 'coffee' }); assert.match(show('k'), /1 \S+ K Mission/, 'another list: Yours again (its square, then its name)'); tabs.both(); assert.match(show('k'), /Both Nothing you have both ranked yet\./);
  w.S.canWrite = false; tabs.me(); assert.doesNotMatch(show('k'), /Rank these/);
});
test('Both: one of you having ranked more spots is not a disagreement (the same order among those both ranked: agreed)', () => {
  const tabs = {}, w = load({ panel: { querySelector: () => null, querySelectorAll: s => s === '[data-lv]' ? ['me', 'them', 'both'].map(lv => ({ dataset: { lv }, addEventListener(_, f) { tabs[lv] = f; } })) : [] } });
  ['a', 'b', 'c', 'd', 'e', 'f'].forEach((id, i) => w.put(id, id.toUpperCase(), { rk: i + 1, ...(i > 2 ? { rks: [{ by: 'Sama', rk: i - 2 }] } : {}) })); w.T.renderRank('a'); tabs.both(); w.T.renderRank('a'); const t = says(w.S.panel.innerHTML);
  assert.match(t, /Both You agree on 3 of 3\. D Mission You 4 · Sama 1 /); assert.doesNotMatch(t, /Furthest apart/);
});

test('a photo in a card and in a ranked row, when there is one', () => {
  const w = ranked(2); w.S.photos = { p1: { d: 'data:x' }, n: { d: '' } }; w.T.rankStart('n'); assert.match(w.T.rankCard('n'), /data-rph="p1"[^>]*><i>🍜<\/i><img alt="" src="data:x">/); assert.equal(w.T.rankCard('n').match(/<img/g).length, 1); w.T.renderRank('n'); assert.equal(w.S.panel.innerHTML.match(/class="rk-sq"/g).length, 2, 'a square each, so the names line up'); assert.equal(w.S.panel.innerHTML.match(/<img/g).length, 1); assert.match(w.S.panel.innerHTML, /rk-n">2<\/span><span class="rk-sq"[^>]*><i>🍜<\/i><img alt="" src="data:x">/);
});

// ---- types: a category's own lists ----
test('a typed spot is ranked among its own type only: not with the untyped, nor with another type', async () => {
  const w = load(), d = (id, o) => w.put(id, id, { kind: 'drink', ...o }); d('u1', { rk: 1 }); d('u2'); d('b1', { type: 'bar', rk: 1 }); d('w1', { type: 'winery', rk: 1 }); d('w2', { type: 'winery' }); d('odd', { type: 'casino', rk: 2 });
  assert.deepEqual(['w2', 'u2', 'b1'].map(k => plain(w.T.peersOf(k))), [['w1'], ['u1', 'odd'], []]); w.T.rankStart('w2'); assert.match(w.T.rankCard('w2'), />Winery · Question 1 of 1<.*>Which was better\?</s); await w.answer('w2', ['w2', 'w1']); assert.equal(w.T.rankText('w2'), 'No. 1 of 2 in Winery'); assert.equal(w.T.rankText('u1'), 'No. 1 of 2 in Drinks'); w.T.renderRank('w1'); assert.equal(w.log.head, 'Winery');
});

test('a type counts only in its own category; another category takes it off, here and in the long form', async () => {
  const w = load(), t = (kind, type) => w.T.typeOf({ kind, type }); assert.deepEqual([t('drink', 'winery'), t('fun', 'movies'), t('coffee', 'winery'), t('food', 'bar'), t('drink', 'constructor'), t('constructor', 'bar'), t('drink', 7), t('drink'), t('stay', 'movies')], ['winery', 'movies', '', '', '', '', '', '', '']);
  w.put('a', 'A', { kind: 'drink' }); await w.T.saveDet('a', { type: 'winery' }); assert.equal(w.S.spots.a.type, 'winery'); assert.equal(w.T.kindLabel(w.S.spots.a), 'Drinks · Winery'); await w.T.saveDet('a', { note: 'Words' }, true); await w.T.saveDet('a', { star: 2 }); await w.T.commitSpot(Object.assign(w.T.editDraft('a'), { name: 'B' }), 'B'); assert.equal(w.S.spots.a.type, 'winery', 'kept through other edits');
  w.T.det = { id: 'a', note: null, at: null }; assert.match(w.T.detBlock(w.S.spots.a), /data-st="winery" aria-pressed="true"/); assert.doesNotMatch(w.T.detBlock({ kind: 'food', status: 'been' }), /data-st/); await w.T.saveDet('a', { type: '' }); assert.ok(!('type' in w.S.spots.a), 'taken off'); await w.T.saveDet('a', { type: 'bar' }); await w.T.saveDet('a', { kind: 'coffee' }); assert.ok(!('type' in w.S.spots.a)); await w.T.saveDet('a', { kind: 'drink' }); assert.ok(!('type' in w.S.spots.a), 'and it does not come back');
  const btn = o => ({ ...o, on: {}, addEventListener(k, f) { this.on[k] = f; }, setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; } }), box = {}, kinds = ['drink', 'food', 'fun'].map(k => btn({ dataset: { k } })); let pills = []; Object.defineProperty(box, 'innerHTML', { set(h) { pills = [...h.matchAll(/data-st="(\w+)" aria-pressed="(\w+)"/g)].map(m => btn({ dataset: { st: m[1] }, 'aria-pressed': m[2] })); } });
  const d = { kind: 'drink', type: '' }; vm.runInNewContext([line('const bare ='), line('const KINDS ='), line('const TYPES ='), line('const kindOf ='), line('const typeField ='), line('const typeTap ='), line("  panel.querySelectorAll('#lf-kind [data-k]')"), line('  const wireTypes =')].join('\n').replace(/^    const wireTypes/m, 'var wireTypes'), { d, esc: String, panel: { querySelectorAll: s => /lf-kind/.test(s) ? kinds : pills, querySelector: () => box } });
  kinds[0].on.click(); pills[1].on.click(); assert.equal(d.type, 'winery'); assert.equal(pills[1]['aria-pressed'], 'true'); pills[1].on.click(); assert.equal(d.type, ''); pills[1].on.click(); kinds[1].on.click(); assert.deepEqual(plain(d), { kind: 'food', type: '' }); assert.equal(pills.length, 0, 'Food has none'); kinds[2].on.click(); assert.equal(pills.length, 5);
});

test('Stay is a category with one list and no types', async () => {
  const w = load(); w.put('h1', 'Hotel', { kind: 'stay' }); w.T.det = { id: 'h1', note: null, at: null }; w.put('h2', 'Inn', { kind: 'stay', rk: 1, type: 'movies' }); assert.equal(w.T.typeOf(w.S.spots.h2), ''); w.T.rankStart('h1'); assert.match(w.T.rankCard('h1'), />Stay · Question 1 of 1</); await w.answer('h1', ['h1', 'h2']); assert.equal(w.T.rankText('h1'), 'No. 1 of 2 in Stay'); assert.doesNotMatch(w.T.detBlock(w.S.spots.h1), /data-st/);
});

test('a spot added in Other is asked about when it gets a category; one that changes list while it is asked about, or its type, is asked anew there', async () => {
  const w = load(); w.put('f', 'F', { rk: 1 }); w.put('d', 'D', { kind: 'drink', rk: 1 }); w.put('b', 'B', { kind: 'drink', type: 'bar', rk: 1 }); w.put('old', 'Old pin', { kind: 'other' }); const id = await w.T.commitSpot(draft({ kind: 'other', rating: 4 }), 'Pin'); assert.equal(w.T.rk, null); w.T.det = { id, first: true, note: null, at: null };
  await w.T.saveDet(id, { kind: 'food' }); assert.deepEqual([w.T.rk.mode, plain(w.T.rk.ids)], ['ask', ['f']]); await w.T.saveDet(id, { kind: 'drink' }); assert.deepEqual(plain(w.T.rk.ids), ['d']); await w.T.saveDet(id, { type: 'bar' }); assert.deepEqual(plain(w.T.rk.ids), ['b']); await w.T.saveDet(id, { type: 'winery' }); assert.equal(w.T.rk, null, 'nothing there to compare with');
  w.T.det = { id: 'old', first: false, note: null, at: null }; await w.T.saveDet('old', { kind: 'food' }); assert.equal(w.T.rk, null, 'one long in the log: offered, not asked');
});

test('no room left between two places: that group is numbered afresh, in the same order', async () => {
  const w = load(); w.put('a', 'A', { rk: 1 }); w.put('b', 'B', { rk: 1 + 1e-10 }); w.put('n', 'N'); w.T.rankStart('n'); await w.answer('n', ['a', 'n', 'b']); assert.deepEqual(['a', 'n', 'b'].map(k => w.S.spots[k].rk), [1, 2, 3]);
});

test('the category Other has no order: no question, no place and no way into a list; moved into a real category, Rank it is offered', async () => {
  const w = load(); for (const k of ['o1', 'o2']) w.put(k, k, { kind: 'other' }); w.put('v1', 'V', { kind: 'view', rk: 1 }); w.put('odd', 'Odd', { kind: 'nonsense' }); const id = await w.T.commitSpot(draft({ kind: 'other', rating: 4 }), 'Pin');
  assert.equal(w.T.rk, null); for (const k of [id, 'o1', 'odd']) { assert.equal(w.T.rankLine(k), ''); assert.equal(w.T.rankCard(k), ''); assert.equal(w.T.rankOpen(k), false); w.T.det = { id: k }; assert.equal(w.T.rankCard(k), '', 'nor in the details'); }
  w.T.det = { id, note: null, at: null }; await w.T.saveDet(id, { kind: 'view' }); assert.equal(w.T.rankOpen(id), true); assert.match(w.T.rankCard(id), /data-rk="start">Rank it/); assert.match(w.T.rankLine(id), /data-rk="start">Rank it/);
  w.T.rankStart(id); assert.match(w.T.rankCard(id), />View · Question 1 of 1</); await w.T.saveDet(id, { kind: 'other' }); assert.equal(w.T.rk, null, 'back to Other: the question goes');
});

// the shared log as another phone left it: read() lays it over this device's copy, as js/sync.js and adopt() do
const shared = (w, o) => { o.read = async () => { o.reads = (o.reads || 0) + 1; o.change(w.S.spots); }; };
test('a pick on a shared log reads it first: a spot another phone deleted, edited or put in another category is not put back as it was', async () => {
  const other = {}; for (const order of [['a', 'n', 'b', 'c'], ['a', 'b', 'n', 'c']]) { const w = load({ docRef: other }), after = order.indexOf('n') > order.indexOf('b'); shared(w, other); other.reads = 0; for (const [i, k] of ['a', 'b', 'c'].entries()) w.put(k, k.toUpperCase(), { rk: i + 1 }); w.put('n', 'N');
    other.change = S => { delete S.a; S.b = { ...S.b, note: 'From the other phone' }; S.c = { ...S.c, kind: 'coffee' }; delete S.c.rk; }; w.T.rankStart('n'); const q = w.T.rk; await w.answer('n', order); assert.deepEqual(plain(q.beat.concat(q.lost)).sort(), after ? ['b', 'c'] : ['a', 'b'], 'compared with');
    assert.equal(other.reads, 1, 'read once, before the save'); assert.equal(w.S.spots.a, undefined, 'the deleted one stays deleted'); assert.equal(w.S.spots.b.note, 'From the other phone'); assert.deepEqual([w.S.spots.c.kind, w.S.spots.c.rk], ['coffee', undefined], 'no longer in the list'); assert.equal(w.S.spots.n.rk > w.S.spots.b.rk, after, 'the answer that still counts'); }
  const x = load({ docRef: other }); shared(x, other); x.put('a', 'A', { rk: 1 }); x.put('n', 'N'); other.change = S => { delete S.a; S.z = { ...S.n, name: 'Z', lon: -122.2, rk: 7 }; }; x.T.rankStart('n'); await x.T.rankPick('n', 'me'); assert.equal(x.log.saves, 0, 'none of those compared is left, another is ranked now: nothing saved, asked again'); assert.equal(x.S.spots.n.rk, undefined); assert.deepEqual([x.T.rk.mode, plain(x.T.rk.ids)], ['ask', ['z']]);
  other.change = S => { delete S.z; }; await x.T.rankPick('n', 'me'); assert.deepEqual(Object.keys(x.S.spots), ['n']); assert.equal(x.T.rankText('n'), 'No. 1 of 1 in Food', 'nothing else in the list any more');
});

test('the second tap of a double tap is no answer, not even when the question came up long after the star that led to it', async () => {
  const w = load(); w.put('a', 'A', { rk: 1 }); w.put('n', 'N'); w.T.rankStart('n'); w.S.t += 5000; w.T.rankCard('n'); const q = w.T.rk; w.S.t -= 900; await w.T.rankPick('n', 'me'); assert.equal(q.n, 0, '100 ms after it was shown'); await w.T.rankPick('n', 'me'); assert.equal(q.n, 1);
});

test('a place stays through an edit, a rename, a move and other stars, with ?add=old too; another category or type, or a bookmark, takes it away', async () => {
  for (const search of ['', '?add=old']) { const w = load({ search }), edit = async (id, o) => { const d = Object.assign(w.T.editDraft(id), o); await w.T.commitSpot(d, d.name); return w.S.spots[id].rk; };
    for (const o of [{ note: 'Words' }, { name: 'Other name' }, { lon: -122.31, lat: 37.61, hood: 'Mission' }, { at: '2026-05-05' }, { rating: 5 }, { rating: 1 }]) { w.put('a', 'A', { rk: 2.5 }); assert.equal(await edit('a', o), 2.5, JSON.stringify(o)); }
    for (const o of [{ kind: 'coffee' }, { type: 'club' }, { type: '' }, { status: 'want' }]) { w.put('a', 'A', { kind: 'drink', type: 'bar', rk: 2.5 }); assert.equal(await edit('a', o), undefined, JSON.stringify(o)); } }
});

test('a place comes back whole through the shared log, and with the one entry a double is folded into', () => {
  const window = {}; vm.runInNewContext(read('js/sync.js'), { window, JSON, Object, Set, Array, Promise, Error, Math, isFinite }); const w = load(); w.put('a', 'A'); w.put('b', 'B', { rk: 1.5 }); const before = plain({ spots: w.S.spots }), after = plain(before); after.spots.a.rk = 0.25;
  const ch = window.Sync.changes(before, after); assert.deepEqual(Object.keys(ch), ['spots/a']); assert.deepEqual(plain(window.Sync.lay(window.Sync.record(before), ch)).spots, after.spots);
  const f = load(); f.put('s1', 'Same place', { lon: -122.4 }); f.put('s2', 'Same place', { lon: -122.4, rk: 3 }); f.T.mergeSpots(); assert.deepEqual(Object.keys(f.S.spots), ['s1']); assert.equal(f.S.spots.s1.rk, 3);
  f.put('t1', 'Same bar', { kind: 'drink', lon: -122.3, rk: 1 }); f.put('t2', 'Same bar', { kind: 'drink', type: 'bar', lon: -122.3, rk: 4 }); f.T.mergeSpots(); assert.deepEqual([f.S.spots.t1.type, f.S.spots.t1.rk, f.S.spots.t2], ['bar', 4, undefined], 'its type and its place in that list');
});

test('asked when a spot is added with stars or a bookmark becomes a visit, not for a bookmark or with ?add=old; other stars later do not ask again, nor offer anything new', async () => {
  const w = load(); w.put('a', 'A', { rk: 1 }); const id = await w.T.commitSpot(draft({ rating: 4 }), 'New place'); assert.equal(w.T.rk.id, id); assert.equal(w.T.rk.mode, 'ask'); const q = w.T.rk; await w.T.saveDet(id, { star: 2 }); assert.equal(w.T.rk, q, 'the same question, still open'); q.mode = 'stop'; await w.T.saveDet(id, { star: 3 }); assert.equal(w.T.rk, q); assert.equal(q.mode, 'stop');
  w.put('b', 'Bookmark', { status: 'want', rating: 0 }); await w.T.saveDet('b', { star: 4 }); assert.deepEqual([w.T.rk.id, w.T.rk.mode], ['b', 'ask']); w.put('n', 'No stars', { rating: 0 }); await w.T.starIt('n', 4); assert.equal(w.T.rk.id, 'b', 'a visit in the log already: not asked');
  const b = load(); b.put('a', 'A', { rk: 1 }); await b.T.commitSpot(draft({ status: 'want' }), 'New place'); assert.equal(b.T.rk, null); const o = load({ search: '?add=old' }); o.put('a', 'A', { rk: 1 }); await o.T.commitSpot(draft({ rating: 4 }), 'New place'); assert.equal(o.T.rk, null);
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
  await w.T.starIt('c', 4); assert.equal(w.S.spots.c.rating, 4); await w.T.saveDet('a', { note: 'Words' }, true); await w.T.saveDet('a', { kind: 'coffee' }); await w.T.saveDet('a', { kind: 'food' }); w.S.spots.b.rk = 1; w.T.rankStart('c'); await w.answer('c', ['c', 'b']); assert.ok(w.S.spots.c.rk != null); for (const k of ['a', 'b', 'c']) assert.ok(!w.S.spots[k].at, k);
  assert.equal(await w.T.commitSpot(draft({ at: null, rating: 4 }), 'New place').then(id => w.S.spots[id].at), DAY, 'a new one is today\'s');
});

test('the star given on a photo card to an undated spot leaves it only the photos\' day', async () => {
  const L = {}; vm.runInNewContext(read('js/lookback.js'), { window: L, document: { addEventListener() {} }, Date, addEventListener() {}, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null } }); const w = load(); w.put('a', 'A', { rating: 0 }); delete w.S.spots.a.at;
  await w.T.starIt('a', 4); const s = w.S.spots.a; L.Lookback.photoDate(s, '2026-01-02', 'add'); assert.equal(s.at, '2026-01-02'); assert.ok(!s.visits || s.visits.length === 1);
});

test('a spot without coordinates can be edited, starred and ranked, and gets none made up', async () => {
  const w = load(); for (const k of ['a', 'b']) { w.put(k, k.toUpperCase(), { rating: k === 'a' ? 0 : 4 }); delete w.S.spots[k].lon; w.S.spots[k].lat = null; }
  await w.T.saveDet('a', { note: 'Words' }, true); await w.T.starIt('a', 4); w.S.spots.b.rk = 1; w.T.rankStart('a'); await w.answer('a', ['a', 'b']); const s = w.S.spots.a; assert.deepEqual([s.note, s.rating, s.lon ?? null, s.lat ?? null], ['Words', 4, null, null]); assert.ok(s.rk != null);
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

test('place search files a cinema under Fun · Movies, a hotel under Stay and a winery under Drinks · Winery; a bar gets no type', async () => {
  const feat = (name, key, value, i) => ({ properties: { name, osm_key: key, osm_value: value, city: 'San Francisco' }, geometry: { coordinates: [-122.43 + i / 100, 37.78] } });
  const window = { GEO: { bbox: [-123, 37, -121, 38.5] } };
  const fetch = async () => ({ ok: true, json: async () => ({ features: [feat('AMC', 'amenity', 'cinema', 0), feat('Excalibur', 'tourism', 'hotel', 1), feat('Sterling', 'craft', 'winery', 2), feat('Vesuvio', 'amenity', 'bar', 3), feat('de Young', 'tourism', 'museum', 4)] }) });
  vm.runInNewContext(read('js/places.js'), { window, fetch, URL, AbortController, AbortSignal, Object, Array, Math, Set, Promise, setTimeout, clearTimeout });
  const got = Object.fromEntries((await window.Places.search('anything')).map(r => [r.name, r.kind + '/' + r.type]));
  assert.deepEqual(got, { AMC: 'fun/movies', Excalibur: 'stay/', Sterling: 'drink/winery', Vesuvio: 'drink/', 'de Young': 'fun/museum' });
  // every category and type the search can give is one the app has
  const src = read('js/places.js'), kinds = new Set([...src.split('const KIND_BY_OSM = {')[1].split('};')[0].matchAll(/: '([a-z]+)'/g)].map(m => m[1])), types = [...src.split('const TYPE_BY_OSM = {')[1].split('}')[0].matchAll(/([a-z_]+): '([a-z]+)'/g)].map(m => [m[1], m[2]]);
  const K = vm.runInNewContext(`${app.split('\n').find(l => l.includes('const bare ='))}\n${app.split('\n').find(l => l.includes('const KINDS ='))}\n${app.split('\n').find(l => l.includes('const TYPES ='))}\n({ KINDS, TYPES })`);
  for (const k of kinds) assert.ok(Object.hasOwn(K.KINDS, k), k);
  const kindBy = Object.fromEntries([...src.split('const KIND_BY_OSM = {')[1].split('};')[0].matchAll(/([a-z_]+): '([a-z]+)'/g)].map(m => [m[1], m[2]]));
  for (const [osm, t] of types) assert.ok(K.TYPES[kindBy[osm]] && Object.hasOwn(K.TYPES[kindBy[osm]], t), osm + ' → ' + t);
});

test('picking a place for a spot: its own type is taken; a place that names none leaves the type the spot has when the category stays, and takes it off when it changes', () => {
  const pick = (d, r, isNew) => vm.runInNewContext([line('const bare ='), line('const KINDS ='), line('const TYPES ='), line('const kindOf ='), line('function pickPlace('), 'pickPlace(d, r); d'].join('\n'), { d, r, ADD_NEW: true, Geom: { proj: () => [1, 1] }, locateXY: () => ({ hood: 'Mission', sub: null }), Object });
  const r = o => ({ name: 'P', lon: -122.4, lat: 37.7, where: '', kind: null, type: '', ...o });
  assert.equal(pick({ id: 's1', kind: 'drink', type: 'bar' }, r({ kind: 'drink' })).type, 'bar', 'a ranked Bar moved to its real address stays a Bar');
  assert.equal(pick({ id: 's1', kind: 'drink', type: 'bar' }, r({ kind: null })).type, 'bar', 'an address with no category: the spot keeps both');
  assert.equal(pick({ id: 's1', kind: 'drink', type: 'bar' }, r({ kind: 'drink', type: 'winery' })).type, 'winery');
  assert.deepEqual((d => [d.kind, d.type])(pick({ id: 's1', kind: 'drink', type: 'bar' }, r({ kind: 'food' }))), ['food', '']);
  assert.deepEqual((d => [d.kind, d.type])(pick({ id: null, kind: 'other' }, r({ kind: 'fun', type: 'movies' }))), ['fun', 'movies']);
  assert.deepEqual((d => [d.kind, d.type])(pick({ id: null, kind: 'food' }, r({ kind: null }))), ['other', '']);
});

test('offline on a shared log, a pick that would number the whole list afresh is not saved; one that only places the spot is', async () => {
  const other = { read: async () => {}, patch: async () => {}, set: async () => {} };
  const w = load({ docRef: other, navigator: { onLine: false } }); w.put('a', 'A', { rk: 1, rating: 5 }); w.put('b', 'B', { rk: 1, rating: 4 }); w.put('n', 'N'); // an older log: the same number in two tiers of stars
  w.T.rankStart('n'); await w.answer('n', ['a', 'n', 'b']);
  assert.equal(w.S.spots.n.rk, undefined); assert.deepEqual([w.S.spots.a.rk, w.S.spots.b.rk], [1, 1], 'the others are as they were'); assert.equal(w.log.saves, 0); assert.match(w.log.said.join(' '), /Offline/); assert.equal(w.T.rk, null);
  const x = load({ docRef: other, navigator: { onLine: false } }); x.put('a', 'A', { rk: 1 }); x.put('b', 'B', { rk: 2 }); x.put('n', 'N');
  x.T.rankStart('n'); await x.answer('n', ['a', 'n', 'b']); assert.equal(x.S.spots.n.rk, 1.5, 'room between its neighbours: only its own entry is written'); assert.deepEqual([x.S.spots.a.rk, x.S.spots.b.rk], [1, 2]);
  const y = load({ docRef: other, navigator: { onLine: true } }); y.put('a', 'A', { rk: 1, rating: 5 }); y.put('b', 'B', { rk: 1, rating: 4 }); y.put('n', 'N');
  y.T.rankStart('n'); await y.answer('n', ['a', 'n', 'b']); assert.deepEqual(y.names('food'), ['A', 'N', 'B'], 'online, the list is numbered afresh');
});

test('street maps colour every category the app has', () => {
  const K = vm.runInNewContext(`${line('const bare =')}\n${line('const KINDS =')}\nObject.keys(KINDS)`), list = read('js/streetmap.js').match(/for \(const k of \[([^\]]+)\]\) K\[k\]/)[1];
  for (const k of K) assert.ok(list.includes(`'${k}'`), k);
});
