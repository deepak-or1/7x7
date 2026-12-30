'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// js/sync.js, with a stand-in for the database: one record, written by PUT and PATCH the way the real one takes them.
function load() {
  const db = { record: null, calls: [] };
  const lay = (rec, path, v) => {
    const names = path.split('/'); let at = rec;
    for (const n of names.slice(0, -1)) at = at[n] && typeof at[n] === 'object' ? at[n] : (at[n] = {});
    if (v === null) delete at[names.at(-1)]; else at[names.at(-1)] = v;
  };
  const fetch = async (url, o = {}) => {
    const method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : undefined;
    db.calls.push({ method, body });
    if (db.fail) return { ok: false, status: db.fail === true ? 503 : db.fail, json: async () => null };
    if (method === 'PUT') db.record = body;
    if (method === 'PATCH') { db.record = db.record || {}; for (const k of Object.keys(body)) lay(db.record, k, body[k]); }
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(db.record)) };
  };
  class EventSource { constructor() { this.readyState = 1; } addEventListener() {} close() {} }
  const window = { SYNC_CONFIG: { databaseURL: 'https://example.invalid' } };
  vm.runInNewContext(readFileSync(__dirname + '/../js/sync.js', 'utf8'), { window, fetch, EventSource, setTimeout, encodeURIComponent, JSON, Object, Set, Array, Promise, Error, Math });
  return { Sync: window.Sync, db };
}
const plain = v => JSON.parse(JSON.stringify(v));
const spot = (name, extra) => ({ name, lat: 37.75, lon: -122.43, kind: 'food', hood: 'Noe Valley', status: 'been', at: '2026-12-20', note: '', rating: 0, ...extra });

test('a save names only the entries that changed', () => {
  const { Sync } = load();
  const read = { hoods: { 'noe-valley': { at: '2026-12-01', note: '' } }, want: {}, spots: { s1: spot('One'), s2: spot('Two') }, updatedAt: 'a' };
  const now = plain(read); now.spots.s2.note = 'good'; now.spots.s3 = spot('Three'); delete now.spots.s1; now.want.mission = true; now.updatedAt = 'b';
  assert.deepEqual(plain(Sync.changes(read, now)), { 'want/mission': true, 'spots/s1': null, 'spots/s2': now.spots.s2, 'spots/s3': now.spots.s3 });
  assert.deepEqual(plain(Sync.changes(read, plain(read))), {});
});

test('the order of names, nulls and empty lists are no change', () => {
  const { Sync } = load();
  const a = { spots: { s1: { name: 'One', lat: 1, lon: 2, visits: ['2026-01-01'] } } };
  const b = { hoods: {}, want: null, spots: { s1: { visits: ['2026-01-01'], lon: 2, lat: 1, name: 'One', also: [], bm: null, extra: {} } }, updatedAt: 'later' };
  assert.deepEqual(plain(Sync.changes(a, b)), {});
  assert.equal(Sync.same(a, b), true);
  assert.equal(Sync.same(a, { spots: { s1: { name: 'One', lat: 1, lon: 2, visits: ['2026-01-02'] } } }), false);
});

test('the pv mark is saved once and removed by a null', () => {
  const { Sync } = load();
  assert.deepEqual(plain(Sync.changes({ spots: {} }, { spots: {}, pv: 1 })), { pv: 1 });
  assert.deepEqual(plain(Sync.changes({ pv: 1 }, {})), { pv: null });
  assert.deepEqual(plain(Sync.changes({ pv: 1 }, { pv: 1 })), {});
});

test('an entry under a name the database refuses is left out, and the rest is saved', () => {
  const { Sync } = load();
  const ch = Sync.changes({}, { spots: { 'a/b': spot('Slash'), 'a.b': spot('Dot'), 'a#b': spot('Hash'), ['x'.repeat(257)]: spot('Long'), ok: spot('Fine') } });
  assert.deepEqual(Object.keys(ch), ['spots/ok']);
  assert.equal(Sync.named('ok'), true);
  assert.equal(Sync.named('a/b'), false);
});

test('laying the changes over the record read gives the record saved', () => {
  const { Sync } = load();
  const read = { hoods: { a: true }, want: { b: true }, spots: { s1: spot('One'), s2: spot('Two') }, pv: 1 };
  const now = { hoods: { a: true, c: true }, want: {}, spots: { s2: spot('Two', { rating: 5 }), s3: spot('Three') } };
  const rec = Sync.lay(Sync.record(read), Sync.changes(read, now));
  assert.equal(Sync.same(rec, now), true);
  assert.equal(rec.pv, undefined);
});

test('a number that is no number is no endless change', () => {
  const { Sync } = load();
  const log = { spots: { s1: { name: 'One', lat: NaN, lon: Infinity, visits: [NaN, '2026-01-01'] } } };
  const seen = Sync.lay(Sync.record(null), Sync.changes({}, log)); // as saved: the database keeps nulls there
  assert.deepEqual(plain(Sync.changes(seen, log)), {});
});

test('a record is a copy: a later change to the log does not reach it', () => {
  const { Sync } = load();
  const log = { spots: { s1: spot('One', { visits: ['2026-01-01'] }) } };
  const seen = Sync.record(log);
  log.spots.s1.visits.push('2026-02-02');
  assert.deepEqual(plain(Sync.changes(seen, log)), { 'spots/s1': log.spots.s1 });
  const ch = Sync.changes(seen, log); log.spots.s1.visits.push('2026-03-03');
  assert.equal(ch['spots/s1'].visits.length, 2);
});

test('a name like __proto__ is an entry like any other in a record', () => {
  const { Sync } = load();
  const rec = Sync.lay(Sync.record(null), { 'spots/constructor': spot('C'), 'hoods/toString': true });
  assert.equal(Object.getPrototypeOf(rec.spots), null);
  assert.deepEqual(Object.keys(rec.spots), ['constructor']);
  assert.equal(({}).polluted, undefined);
});

test('two phones: the one that missed a change no longer erases it', async () => {
  const { Sync, db } = load();
  const start = { hoods: {}, want: {}, spots: { s0: spot('Zero') }, updatedAt: 'seed' };
  db.record = plain(start);
  const a = Sync.connect('k', () => {}), b = Sync.connect('k', () => {});
  const seenA = Sync.record(start), seenB = Sync.record(start); // both read the same record
  const logA = plain(start); logA.spots.sA = spot('Alpha');
  await a.patch({ ...Sync.changes(seenA, logA), updatedAt: 'a1' });
  const logB = plain(start); logB.spots.sB = spot('Beta'); // B never heard of sA
  await b.patch({ ...Sync.changes(seenB, logB), updatedAt: 'b1' });
  assert.deepEqual(Object.keys(db.record.spots).sort(), ['s0', 'sA', 'sB']);
  assert.equal(db.record.updatedAt, 'b1');
  // the save it used to make: all of its own copy
  await b.set({ ...logB, updatedAt: 'b2' });
  assert.deepEqual(Object.keys(db.record.spots).sort(), ['s0', 'sB']);
});

test('a refused save is an error the app can act on', async () => {
  const { Sync, db } = load();
  db.fail = true;
  await assert.rejects(Sync.connect('k', () => {}).patch({ 'spots/s1': spot('One') }), e => e.code === 'unavailable');
});

test('a save the database will never take is told from one it could not take now and from a log that cannot be written', async () => {
  const { Sync, db } = load(), log = Sync.connect('k', () => {}), why = { 400: 'refused', 404: 'refused', 413: 'refused', 401: 'invalid_argument', 403: 'invalid_argument', 408: 'unavailable', 429: 'unavailable', 500: 'unavailable', 503: 'unavailable' };
  for (const status of Object.keys(why)) { db.fail = +status; await assert.rejects(log.patch({ 'spots/s1': spot('One') }), e => e.code === why[status], status); await assert.rejects(log.set({}), e => e.code === why[status], status); }
});

test('a rating each: the others\' ratings (spot.too) travel inside their spot, names with any character included', async () => {
  const { Sync, db } = load();
  const read = { hoods: {}, want: {}, spots: { s1: spot('Tartine', { by: 'Sam', rating: 5 }), s2: spot('Other') } };
  db.record = plain(read);
  const now = plain(read); now.spots.s1.too = [{ by: 'Ria' }, { by: 'Dr. J/o #1 $' }]; // names are values, never keys: no character in them can fail a save
  let ch = Sync.changes(read, now);
  assert.deepEqual(plain(ch), { 'spots/s1': now.spots.s1 });
  const seen = Sync.lay(Sync.record(read), ch);
  assert.equal(Sync.same(seen, now), true);
  await Sync.connect('k', () => {}).patch({ ...ch, updatedAt: 'a1' });
  assert.deepEqual(db.record.spots.s1.too, now.spots.s1.too); // read back as saved
  now.spots.s1.too[0].r = 4; // Ria rates it: Sam's rating is untouched
  ch = Sync.changes(seen, now);
  assert.deepEqual(Object.keys(ch), ['spots/s1']);
  assert.equal(ch['spots/s1'].rating, 5);
  assert.deepEqual(ch['spots/s1'].too, [{ by: 'Ria', r: 4 }, { by: 'Dr. J/o #1 $' }]);
  now.spots.s1.too[0].r = 3; assert.equal(ch['spots/s1'].too[0].r, 4); // a copy: a later change does not reach it
  const rec = Sync.record(now); now.spots.s1.too.push({ by: 'Max' }); assert.equal(rec.spots.s1.too.length, 2);
  assert.equal(Sync.same(Sync.lay(Sync.record(seen), Sync.changes(seen, now)), now), true);
  assert.deepEqual(plain(Sync.changes(now, plain(now))), {});
});

// ---- Recently deleted (js/trash.js): a sibling beside the log, logs/<key>-tr, in a stand-in for the database that keeps every path
function loadTree() {
  const db = { root: {} };
  const parts = url => new URL(url).pathname.replace(/\.json$/, '').split('/').filter(Boolean).map(decodeURIComponent); // ['logs', key, ...]
  const at = (names, make) => { let o = db.root; for (const n of names.slice(0, -1)) { if (!o[n] || typeof o[n] !== 'object') { if (!make) return [null]; o[n] = {}; } o = o[n]; } return [o, names.at(-1)]; };
  const set = (names, v) => { const [o, k] = at(names, v !== null); if (!o) return; if (v === null) delete o[k]; else o[k] = JSON.parse(JSON.stringify(v)); };
  const get = names => { const [o, k] = at(names, false); return o && o[k] !== undefined ? JSON.parse(JSON.stringify(o[k])) : null; };
  const fetch = async (url, o = {}) => {
    const method = o.method || 'GET', names = parts(url), body = o.body ? JSON.parse(o.body) : undefined;
    if (method === 'PUT') set(names, body);
    if (method === 'DELETE') set(names, null);
    if (method === 'PATCH') for (const k of Object.keys(body)) set(names.concat(k.split('/')), body[k]);
    return { ok: true, status: 200, json: async () => get(names) };
  };
  class EventSource { constructor() { this.readyState = 1; } addEventListener() {} close() {} }
  const window = { SYNC_CONFIG: { databaseURL: 'https://example.invalid' } };
  const ctx = { window, fetch, EventSource, setTimeout, clearTimeout, encodeURIComponent, URL, JSON, Object, Set, Map, Array, Promise, Error, Math, Date, isFinite, Number, String };
  vm.runInNewContext(readFileSync(__dirname + '/../js/sync.js', 'utf8'), ctx);
  vm.runInNewContext(readFileSync(__dirname + '/../js/trash.js', 'utf8'), ctx);
  return { Sync: window.Sync, T: window.Trash._, db, record: () => get(['logs', 'k']), tr: () => get(['logs', 'k-tr']) };
}
const entry = (sp, at = '2026-12-20T10:00:00.000Z', by = 'Sam') => ({ spot: sp, at, by });

test('trash: phone A deletes, phone B (not yet heard) saves another spot: the spot stays deleted and stays in Recently deleted', async () => {
  const { Sync, T, db, record, tr } = loadTree();
  const start = { hoods: {}, want: {}, spots: { s1: spot('One'), s3: spot('Three', { rating: 4, visits: ['2026-11-02'], note: 'Mint' }) }, updatedAt: 'seed' };
  db.root.logs = { k: plain(start) };
  const a = Sync.connect('k', () => {}), b = Sync.connect('k', () => {}), ta = Sync.trash('k');
  const seenA = Sync.record(start), seenB = Sync.record(start);
  // A: the entry first, then the spot out of the log
  await ta.put('s3', entry(start.spots.s3));
  const logA = plain(start); delete logA.spots.s3;
  await a.patch({ ...Sync.changes(seenA, logA), updatedAt: 'a1' });
  // B never heard of the delete and adds a spot of its own
  const logB = plain(start); logB.spots.s9 = spot('Nine');
  await b.patch({ ...Sync.changes(seenB, logB), updatedAt: 'b1' });
  assert.deepEqual(Object.keys(record().spots).sort(), ['s1', 's9']);
  const node = T.clean(await ta.all());
  assert.deepEqual(T.spotsShown(node, record().spots), ['s3']);
  assert.deepEqual(plain(node.s.s3.spot), start.spots.s3); // whole, for a restore with the same id, rating, visits and note
  assert.equal(tr().s.s3.by, 'Sam');
});

test('trash: a phone on older code that saves the whole log never touches Recently deleted, and a spot it saves back is live', async () => {
  const { Sync, T, db, record, tr } = loadTree();
  const start = { hoods: {}, want: {}, spots: { s1: spot('One'), s3: spot('Three') }, updatedAt: 'seed' };
  db.root.logs = { k: plain(start) };
  const ta = Sync.trash('k'), a = Sync.connect('k', () => {}), old = Sync.connect('k', () => {});
  await ta.put('s3', entry(start.spots.s3));
  const logA = plain(start); delete logA.spots.s3; await a.patch({ ...Sync.changes(Sync.record(start), logA), updatedAt: 'a1' });
  await old.set({ ...plain(start), updatedAt: 'old' }); // its copy of everything, s3 included, and no part it does not know
  assert.ok(tr().s.s3, 'the sibling is still there');
  assert.ok(record().spots.s3, 'the spot is back in the log');
  assert.deepEqual(T.spotsShown(T.clean(tr()), record().spots), [], 'live wins: Recently deleted leaves it out, nothing is lost');
  // the same save over a part kept inside the record would have dropped it
  db.root.logs.k.trash = { s3: entry(start.spots.s3) };
  await old.set({ ...plain(start), updatedAt: 'old2' });
  assert.equal(record().trash, undefined);
});

test('trash: two phones deleting different spots at once keep both entries', async () => {
  const { Sync, T, db, record, tr } = loadTree();
  const start = { hoods: {}, want: {}, spots: { s1: spot('One'), s2: spot('Two'), s3: spot('Three') }, updatedAt: 'seed' };
  db.root.logs = { k: plain(start) };
  const a = Sync.connect('k', () => {}), b = Sync.connect('k', () => {}), ta = Sync.trash('k'), tb = Sync.trash('k');
  await Promise.all([ta.put('s1', entry(start.spots.s1)), tb.put('s2', entry(start.spots.s2, undefined, 'Ria'))]);
  const la = plain(start); delete la.spots.s1; const lb = plain(start); delete lb.spots.s2;
  await Promise.all([a.patch({ ...Sync.changes(Sync.record(start), la), updatedAt: 'a' }), b.patch({ ...Sync.changes(Sync.record(start), lb), updatedAt: 'b' })]);
  assert.deepEqual(Object.keys(record().spots), ['s3']);
  assert.deepEqual(T.spotsShown(T.clean(tr()), record().spots).sort(), ['s1', 's2']);
  // a restore: the spot back in the log, then the entry gone
  const now = plain(record()); now.spots.s1 = T.clean(tr()).s.s1.spot;
  await a.patch({ ...Sync.changes(record(), now), updatedAt: 'r' }); await ta.del('s1');
  assert.deepEqual(plain(record().spots.s1), start.spots.s1);
  assert.deepEqual(T.spotsShown(T.clean(tr()), record().spots), ['s2']);
});

test('trash: what anyone with the link wrote is checked before it is used', () => {
  const { T } = loadTree();
  const node = T.clean({ s: { ok: entry(spot('Fine')), __proto__x: 1, constructor: entry(spot('C')), bad: { spot: spot('B'), at: 'not a date' }, arr: [1], nm: { spot: { lat: 1 }, at: '2026-12-01' } },
    p: { 'spot-1': { p1: { at: '2026-12-01T00:00:00Z', by: 'x'.repeat(80) }, p2: { at: 7 }, 'a/b': { at: '2026-12-01' } }, toString: { p3: { at: '2026-12-01' } } } });
  assert.deepEqual(Object.keys(node.s), ['ok']);
  assert.deepEqual(Object.keys(node.p), ['spot-1']);
  assert.deepEqual(Object.keys(node.p['spot-1']), ['p1']);
  assert.equal(node.p['spot-1'].p1.by.length, 24);
  assert.equal(Object.getPrototypeOf(node.s), null);
  assert.deepEqual(plain(T.clean('junk')), { s: {}, p: {} });
});

test('trash: an entry can never name a place\'s or a road\'s photos, itself or through the spots folded into it', () => {
  const { T } = loadTree();
  const node = T.clean({ s: { 'h-mission': entry(spot('Place')), 'r-abc': entry(spot('Road')),
    s1: entry(Object.assign(spot('Folded'), { also: ['s2', 'h-mission', 'r-abc', 's1', 's2', 7, 'a/b'] })), s3: entry(Object.assign(spot('None left'), { also: ['h-noe-valley'] })) } });
  assert.deepEqual(Object.keys(node.s).sort(), ['s1', 's3']);
  assert.deepEqual(plain(node.s.s1.spot.also), ['s2']);
  assert.equal('also' in node.s.s3.spot, false);
});

test('trash: 30 days, counted from the later of the delete and when this phone first saw it', () => {
  const { T } = loadTree();
  const day = 864e5, now = Date.parse('2026-12-22T12:00:00Z'), ago = d => new Date(now - d * day).toISOString();
  assert.equal(T.ripe(ago(31), 0, now), true);
  assert.equal(T.ripe(ago(29), 0, now), false);
  assert.equal(T.ripe(ago(31), now - 2 * day, now), false); // first seen here two days ago: it waits
  assert.equal(T.ripe(new Date(now + 40 * day).toISOString(), 0, now), false); // a clock ahead on the deleting phone only makes it later
  assert.equal(T.daysLeft(ago(0), 0, now), 30);
  assert.equal(T.daysLeft(ago(29.5), 0, now), 1);
  assert.equal(T.daysLeft(ago(40), 0, now), 0);
});
