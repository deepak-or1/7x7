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
    if (db.fail) return { ok: false, status: 503, json: async () => null };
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
