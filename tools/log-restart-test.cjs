'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// The log across restarts of the app (js/app.js: persist, adopt, loadLocal, syncKey, switchLog, connectSync): what a device changed and could not send is still there and still sent after the app was
// closed, and the copy one device keeps of one log never reaches another. The app's own lines are run here, cut out of the file by the lines they begin and end with, with js/sync.js's own working out
// of what changed; the page, the map and the database round them are stood in for. Each open() is a fresh load of the page on the same localStorage.
const app = readFileSync(__dirname + '/../js/app.js', 'utf8'), sync = readFileSync(__dirname + '/../js/sync.js', 'utf8');
const cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); assert.ok(i >= 0 && j > i, 'js/app.js holds the lines from "' + a + '"'); assert.equal(app.indexOf(a, i + 1), -1, 'once: ' + a); return app.slice(i, j); }, line = a => cut(a, '\n');
const SRC = [line('  const bare = '), line('  const slug = '), line('  const okLL = '), line('  const metres = '), line('  let beenHoods = '), line('  const isBm = '), line('  function reflag() '),
  cut('  let docRef = null, writing', '  async function toggleDone('), cut('  let local = null', '  // ---------- hosted site'), cut('  const KEY_RE = ', '  function shareLink()'), cut('  function switchLog(k)', '  // joining another log'),
  cut('  function connectSync() {', '  async function exportLog()'), cut('  // every photo of these [from, to, only] pairs', '  // ---- a road: its photos'), line('  async function removeSpot(')].join('\n');
const K1 = 'made-up-key-one-0001', K2 = 'made-up-key-two-0002', COPY = 'sbs-explored', OF = 'sbs-explored-key', SEEN = 'sbs-explored-seen', ASIDE = 'sbs-explored-aside';
const plain = v => JSON.parse(JSON.stringify(v)), ids = o => Object.keys(o || {}).sort(), settle = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); };
let far = 0; // each spot well away from the others, so that no two are one place
const spot = (name, extra) => ({ name, lat: 37 + ++far * 0.01, lon: -122.43, kind: 'food', hood: 'Noe Valley', status: 'been', at: '2026-12-20', note: '', rating: 0, ...extra });
const log = spots => ({ hoods: { 'noe-valley': { at: '2026-12-01', note: '' } }, want: {}, spots, updatedAt: '2026-12-20T10:00:00.000Z' }), unwalked = spots => ({ ...log(spots), hoods: {} }); // unwalked: no place in it was flagged by hand

// one phone: its localStorage. full: a function of the item's name, true when a write of it finds no room
function phone(items = {}) {
  const m = new Map(Object.entries(items).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])), p = { m, full: () => false, json: k => JSON.parse(m.get(k) ?? 'null') };
  p.storage = { getItem: k => m.has(k) ? m.get(k) : null, setItem(k, v) { if (p.full(k)) throw new Error('QuotaExceededError'); m.set(k, String(v)); }, removeItem: k => { m.delete(k); } };
  return p;
}
// the database: whole records by log key, and every patch sent. fail: saves fail as on a phone with no signal, or with the code it names; hold: they are taken, but the answer waits for release(); deaf: a read the app asks for gets no answer
const database = (records = {}) => ({ records: plain(records), sent: [], fail: false, hold: false, waiting: [], release() { this.hold = false; this.waiting.splice(0).forEach(f => f()); } });

function open(ph, db, { search = '', ready = true, section = null } = {}) {
  const window = { SYNC_CONFIG: { databaseURL: 'https://example.invalid' }, addEventListener: (k, f) => { win[k] = f; } }, win = { shown: [], timers: [], section, toasts: [], owed: false, hide: null }, document = { hidden: false, addEventListener: (k, f) => { if (k === 'visibilitychange') win.hide = () => { document.hidden = true; f(); document.hidden = false; }; } };
  vm.runInNewContext(sync, { window, EventSource: class {}, fetch: () => { throw new Error('no request leaves a test'); }, setTimeout, encodeURIComponent, JSON, Object, Set, Array, Promise, Error, Math });
  const { record, same, changes, lay, named } = window.Sync, get = key => plain(db.records[key] ?? null); let onData = null, live = null;
  window.Sync = { record, same, changes, lay, named, ready: () => ready, connect(key, f) {
    live = key; onData = f;
    return { read: () => { if (!db.deaf) onData(get(key)); }, patch: async fields => {
      if (db.fail) throw Object.assign(new Error('not saved'), { code: db.fail === true ? 'unavailable' : db.fail });
      const body = plain(fields), rec = db.records[key] = db.records[key] || {}; db.sent.push({ key, body });
      for (const path of Object.keys(body)) { const [a, b] = path.split('/'); if (b === undefined) rec[a] = body[a]; else if (body[path] === null) delete (rec[a] || {})[b]; else (rec[a] = rec[a] || {})[b] = body[path]; }
      if (db.hold) await new Promise(r => db.waiting.push(r));
    } };
  } };
  const location = { search, href: 'https://map.example/' + search, pathname: '/' }, history = { state: null, replaceState(s, t, u) { location.search = new URL(u, 'https://map.example').search; } };
  const T = new Function('window', 'Sync', 'localStorage', 'location', 'history', 'win', 'setTimeout', 'console', 'document', `
    const state = { loc: {}, bootLoc: null, lens: 'vibe', done: Object.create(null), want: Object.create(null), spots: Object.create(null), canWrite: true, store: 'none' }, IDX = { 'Noe Valley': 0 }, subs = () => [{ name: win.section }], Geom = { proj: q => q };
    const map = { subIndexAt: () => win.section ? 0 : -1, redraw() {} }, $ = () => null, render = () => win.shown.push(Object.keys(state.spots)), go = render, recolor = () => {}, toast = (say, ms, o) => win.toasts.push({ say, ...o }), normalize = l => l, who = () => '', cleanName = s => typeof s === 'string' ? s : '';
    const pvHere = () => false, visitsFromPhotos = async () => {}, readFeed = () => {}, feedSoon = () => {}, roadBootCheck = () => {}, pushLeave = () => null; let feed = null, feedKey = null, photoOpts = null, roadApi = null, roadUnwatch = null;
    // round a move to a road: the road r1 is in the log, a spot's one photo copies there and back
    state.roads = { r1: { id: 'r1', name: 'Oak Street', st: 'been', at: '2026-12-01', note: 'n', pins: {} } }; let mv = null; const Photos = { copy: async () => ({ ids: ['p1'], nv: 0 }), remove: async () => {}, list: async () => [], owed: () => win.owed }, Roads = { snap: () => ({ d: 0, m: 5 }) }, ownerKey = { spot: q => q, road: q => q };
    const roadsOn = () => true, realDay = d => d, today = () => '2026-12-28', NEAR_M = 60, PIN_MAX = 24, roadNote = n => n, roadFields = () => null, roadWrite = async () => true, logEvent = () => {}, roadMediaCount = () => '', shortRoad = n => n, removeRoad = async () => true, needsName = () => false, drawMove = () => {}, canMove = () => true;
    ${SRC}
    return { state, persist, switchLog, moveToRoad: id => { mv = { id }; return moveToRoad(id, { id: 'r1', name: 'Oak Street' }); }, start() { loadLocal(); connectStore(); } };`)(window, window.Sync, ph.storage, location, history, win, (f, ms) => win.timers.push(f), { warn() {} }, document);
  T.start();
  return { T, win, location, get key() { return live; }, get spots() { return T.state.spots; }, ids: () => ids(T.state.spots),
    async answer() { onData(get(live)); await settle(); }, // the database's record arrives
    async add(id, sp) { T.state.spots[id] = plain(sp); const ok = await T.persist(); await settle(); return ok; },
    async edit(id, f) { Object.assign(T.state.spots[id], f); const ok = await T.persist(); await settle(); return ok; },
    async del(id) { delete T.state.spots[id]; const ok = await T.persist(); await settle(); return ok; } };
}
const own = (rec, k = K1) => ({ 'sbs-log-key': k, [COPY]: rec }); // the storage as the code before this left it: the copy, and nothing about it
const named = db => [...new Set(db.sent.flatMap(s => Object.keys(s.body)))].filter(k => k !== 'updatedAt').sort(); // every entry any save named
// a phone that has had log K1 open: the record read, the app closed
async function used(rec) { const ph = phone({ 'sbs-log-key': K1 }), db = database({ [K1]: rec }), a = open(ph, db); await a.answer(); assert.deepEqual(db.sent, []); return { ph, db }; }

test('restart: a spot added with no signal is there after the app was closed, and is sent', async () => {
  for (const other of [false, true]) {
    const A = spot('Alpha'), S = spot('Sierra'), Q = spot('Tango'), { ph, db } = await used(log({ a: A })); let a = open(ph, db); await a.answer();
    db.fail = true; assert.equal(await a.add('s', S), false); db.fail = false; assert.deepEqual(db.sent, []);
    if (other) db.records[K1].spots.t = Q; // another device's new spot meanwhile
    a = open(ph, db); assert.deepEqual(a.ids(), ['a', 's'], 'shown before the database answers'); await a.answer();
    assert.deepEqual(a.ids(), other ? ['a', 's', 't'] : ['a', 's']); assert.deepEqual(named(db), ['spots/s'], 'the new spot and nothing else'); assert.deepEqual(db.records[K1].spots.s, S); assert.deepEqual(ids(db.records[K1].spots), a.ids());
    db.sent.length = 0; a = open(ph, db); await a.answer(); assert.deepEqual(db.sent, [], 'sent once');
  }
});

test('restart: with no signal at the next start either, and closed again, the spot is still sent in the end', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); db.fail = true; let a = open(ph, db); await a.add('s', spot('Sierra')); // (added before any record was read)
  a = open(ph, db); await a.add('u', spot('Uniform')); a = open(ph, db); assert.deepEqual(a.ids(), ['a', 's', 'u']); db.fail = false; a.win.online(); await settle(); assert.deepEqual(db.sent, [], 'not before the record is read: another device may have changed them'); await a.answer();
  assert.deepEqual(named(db), ['spots/s', 'spots/u']); assert.deepEqual(ids(db.records[K1].spots), ['a', 's', 'u']);
});

test('restart: an edit made with no signal is kept and sent, over a record with another device\'s new spot', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.edit('a', { note: 'the corner table' }); db.fail = false;
  db.records[K1].spots.t = spot('Tango'); db.records[K1].spots.b.note = 'theirs'; a = open(ph, db); await a.answer();
  assert.equal(a.spots.a.note, 'the corner table'); assert.equal(a.spots.b.note, 'theirs'); assert.deepEqual(a.ids(), ['a', 'b', 't']);
  assert.deepEqual(named(db), ['spots/a']); assert.equal(db.records[K1].spots.a.note, 'the corner table'); assert.equal(db.records[K1].spots.b.note, 'theirs');
});

test('restart: a delete made with no signal is kept and sent, over a record with another device\'s new spot', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.del('b'); db.fail = false;
  db.records[K1].spots.t = spot('Tango'); a = open(ph, db); assert.deepEqual(a.ids(), ['a']); await a.answer();
  assert.deepEqual(a.ids(), ['a', 't']); assert.deepEqual(plain(db.sent.map(s => s.body['spots/b'])), [null]); assert.deepEqual(named(db), ['spots/b']); assert.deepEqual(ids(db.records[K1].spots), ['a', 't']);
});

test('restart: with nothing unsent, another device\'s edit is taken and nothing is sent', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); await a.edit('a', { note: 'mine, saved' }); assert.equal(db.sent.length, 1); db.sent.length = 0;
  db.records[K1].spots.a.note = 'theirs, later'; a = open(ph, db); await a.answer(); assert.equal(a.spots.a.note, 'theirs, later'); assert.deepEqual(db.sent, []);
});

test('restart: a record only read, never saved here, is on the device after a restart and nothing of it is sent', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); await a.edit('a', { note: 'one' }); db.sent.length = 0;
  db.records[K1].spots.a.note = 'two'; db.records[K1].spots.t = spot('Tango'); await a.answer(); // read while the app is open: no save here follows it
  a = open(ph, db); assert.equal(a.spots.a.note, 'two'); assert.deepEqual(a.ids(), ['a', 't'], 'the copy is as new as the last record read'); await a.answer(); assert.deepEqual(db.sent, []);
  db.records[K1].spots.a.note = 'three'; delete db.records[K1].spots.t; a = open(ph, db); await a.answer(); assert.equal(a.spots.a.note, 'three'); assert.deepEqual(a.ids(), ['a']); assert.deepEqual(db.sent, []);
});

test('restart: the copy and what the database is known to hold are of one moment, whatever came last', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })), pair = (what, unsent) => { const c = ph.json(COPY), s = ph.json(SEEN); assert.equal(s.at, c.updatedAt, what); assert.equal(ph.json(OF).at, c.updatedAt, what); assert.deepEqual([s.k, ph.json(OF).k], [K1, K1]);
    assert.deepEqual(ids(c), ['hoods', 'spots', 'updatedAt', 'want'], 'the copy is as it always was'); assert.deepEqual([...new Set([...ids(c.spots), ...ids(s.r.spots)])].filter(id => JSON.stringify(c.spots[id]) !== JSON.stringify(s.r.spots[id])).sort(), unsent, what); };
  const a = open(ph, db); pair('opened', []); await a.answer(); pair('read', []); await a.add('s', spot('Sierra')); pair('saved', []); db.fail = true; await a.add('u', spot('Uniform')); await a.del('a'); pair('two not saved', ['a', 'u']);
  db.records[K1].spots.t = spot('Tango'); await a.answer(); pair('a record read over them', ['a', 'u']); db.fail = false; a.win.online(); await settle(); pair('and sent', []);
  // a save answered after another device's record came in: it was taken, and is not sent again over the later word
  db.hold = true; a.spots.s.note = 'mine'; a.T.persist(); await settle(); pair('on its way', ['s']); db.records[K1].spots.s.note = 'theirs, later'; await a.answer(); db.release(); await settle(); pair('answered', []); assert.equal(a.spots.s.note, 'theirs, later');
  db.sent.length = 0; const b = open(ph, db); await b.answer(); assert.equal(b.spots.s.note, 'theirs, later'); assert.deepEqual(db.sent, []);
  // the same, and the app closed before the record it then asks for came
  db.hold = db.deaf = true; b.spots.s.note = 'mine again'; b.T.persist(); await settle(); db.records[K1].spots.s.note = 'theirs, last'; await b.answer(); db.release(); await settle(); pair('answered, not read again', []);
  db.sent.length = 0; const c = open(ph, db); await c.answer(); assert.equal(c.spots.s.note, 'theirs, last'); assert.deepEqual(db.sent, []);
});

test('restart: in a newer version that reads a spot another way (its section), what that adds is no change of this device\'s', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); db.records[K1].spots.a.note = 'theirs'; const a = open(ph, db, { section: 'East' }); assert.equal(a.spots.a.sub, 'East'); await a.answer(); assert.equal(a.spots.a.note, 'theirs'); assert.deepEqual(db.sent, []);
  // nor one of another device's: an edit made with no signal before the new version came is still sent
  const p = await used(log({ a: spot('Alpha') })); let b = open(p.ph, p.db); await b.answer(); p.db.fail = true; await b.edit('a', { note: 'mine' }); p.db.fail = false; b = open(p.ph, p.db, { section: 'East' }); await b.answer(); assert.equal(b.spots.a.note, 'mine'); assert.deepEqual(named(p.db), ['spots/a']);
});

test('undone: a move to a road whose delete was not saved puts the spot back, and a restart deletes it for no one', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.T.moveToRoad('a'); await settle();
  assert.match(a.win.toasts.at(-1).say, /Nothing was moved/); assert.deepEqual(a.ids(), ['a', 'b']); db.fail = false; a = open(ph, db); assert.deepEqual(a.ids(), ['a', 'b']); await a.answer(); assert.deepEqual(a.ids(), ['a', 'b']); assert.deepEqual(db.sent, []);
});

test('undone: a move\'s Undo that was not saved, tried again and stopped, leaves the spot off the log after a restart too', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); await a.T.moveToRoad('a'); await settle(); assert.deepEqual(ids(db.records[K1].spots), ['b']); db.sent.length = 0;
  db.fail = true; a.win.toasts.at(-1).run(); await settle(); assert.match(a.win.toasts.at(-1).say, /Could not put it back/); a.win.owed = true; a.win.toasts.at(-1).run(); await settle(); assert.deepEqual(a.ids(), ['b']); db.fail = false;
  a = open(ph, db); assert.deepEqual(a.ids(), ['b']); await a.answer(); assert.deepEqual(a.ids(), ['b']); assert.deepEqual(db.sent, []);
});

test('put away: the copy is the log as last shown, whatever changed it, and is written only when something did', async () => {
  for (const how of ['hide', 'pagehide']) {
    const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); a.spots.a.note = 'typed, not saved yet'; a.win[how](); assert.equal(ph.json(COPY).spots.a.note, 'typed, not saved yet', how);
    const other = { ...ph.json(COPY), updatedAt: 'by another tab' }; ph.m.set(COPY, JSON.stringify(other)); a.win[how](); assert.equal(ph.json(COPY).updatedAt, 'by another tab'); // nothing changed here since
  }
  const { ph, db } = await used(log({ a: spot('Alpha') })), a = open(ph, db); await a.answer(); a.T.switchLog(K2); a.spots.a.note = 'x'; a.win.pagehide(); assert.equal(ph.m.has(COPY), false, 'a log left by Switch logs is not written again as the page goes');
});

test('newer elsewhere: a save that arrived and was never answered is not sent again over what another device did next', async () => {
  const S1 = spot('Sierra', { by: 'Sam' }), { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); db.hold = true; a.spots.s = plain(S1); a.T.persist(); await settle(); assert.deepEqual(named(db), ['spots/s']); // and the app is ended here
  db.hold = false; db.sent.length = 0; db.records[K1].spots.s.too = [{ by: 'Ria', r: 4 }]; a = open(ph, db); a.win.online(); await settle(); assert.deepEqual(db.sent, [], 'nor before the record is read'); await a.answer(); assert.deepEqual(plain(a.spots.s.too), [{ by: 'Ria', r: 4 }]); assert.deepEqual(db.sent, []); assert.deepEqual(plain(db.records[K1].spots.s.too), [{ by: 'Ria', r: 4 }]);
});

test('newer elsewhere: an edit with no signal gives way to another device\'s edit of the same spot, and the rest is sent', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.edit('a', { note: 'mine' }); await a.edit('b', { note: 'mine too' }); await a.add('s', spot('Sierra')); db.fail = false;
  db.records[K1].spots.a.note = 'theirs'; a = open(ph, db); await a.answer(); assert.equal(a.spots.a.note, 'theirs'); assert.equal(a.spots.b.note, 'mine too'); assert.deepEqual(named(db), ['spots/b', 'spots/s']); assert.equal(db.records[K1].spots.a.note, 'theirs');
});

test('newer elsewhere: a delete with no signal gives way to another device\'s edit of that spot', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.del('a'); db.fail = false; db.records[K1].spots.a.note = 'theirs';
  a = open(ph, db); await a.answer(); assert.deepEqual(a.ids(), ['a', 'b']); assert.equal(a.spots.a.note, 'theirs'); assert.deepEqual(db.sent, []);
});

test('newer elsewhere: a record that differs only by what the app fills in as it reads it is no change of another device\'s', async () => {
  const bare = (({ status, ...rest }) => rest)(spot('Alpha')), { ph, db } = await used(log({ a: bare, b: spot('Bravo') })); let a = open(ph, db, { section: 'East' }); await a.answer(); assert.deepEqual([a.spots.a.status, a.spots.a.sub], ['been', 'East']); db.fail = true; await a.edit('a', { note: 'mine' }); await a.del('b'); db.fail = false;
  a = open(ph, db, { section: 'East' }); await a.answer(); assert.equal(a.spots.a.note, 'mine'); assert.deepEqual(a.ids(), ['a']); assert.deepEqual(named(db), ['spots/a', 'spots/b']); assert.equal(db.records[K1].spots.a.note, 'mine');
});

test('newer elsewhere: what is done in this visit before the record is read is sent as ever, and what waited is judged when it comes', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo'), c: spot('Charlie') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.edit('a', { note: 'mine' }); await a.edit('b', { note: 'mine' }); db.fail = false; db.records[K1].spots.a.note = 'theirs'; db.records[K1].spots.b.note = 'theirs';
  a = open(ph, db); await a.edit('c', { note: 'now' }); assert.deepEqual(named(db), ['spots/c']); await a.edit('b', { note: 'now too' }); assert.deepEqual(named(db), ['spots/b', 'spots/c']); await a.answer();
  assert.deepEqual([a.spots.a.note, a.spots.b.note, a.spots.c.note], ['theirs', 'now too', 'now']); assert.deepEqual(named(db), ['spots/b', 'spots/c']); assert.equal(db.records[K1].spots.a.note, 'theirs');
  // an owed entry changed again in this visit, and that save failed too: this visit's word, as while the app stays open
  db.fail = true; await a.edit('a', { note: 'mine' }); db.records[K1].spots.a.note = 'theirs, later'; a = open(ph, db); await a.edit('a', { note: 'mine, now' }); db.fail = false; await a.answer(); assert.equal(a.spots.a.note, 'mine, now'); assert.equal(db.records[K1].spots.a.note, 'mine, now');
});

test('newer elsewhere: a spot folded into one that gives way is not deleted', async () => {
  const at = { lat: 30, lon: -122 }, { ph, db } = await used(log({ s1: spot('Alpha', at), s2: spot('Beta', { ...at, note: 'only here' }) })); let a = open(ph, db); await a.answer(); db.fail = true;
  delete a.spots.s2; await a.edit('s1', { also: ['s2'], note: 'only here' }); db.fail = false; db.records[K1].spots.s1.note = 'theirs'; a = open(ph, db); await a.answer(); assert.deepEqual(a.ids(), ['s1', 's2']); assert.equal(a.spots.s1.note, 'theirs'); assert.equal(a.spots.s2.note, 'only here'); assert.deepEqual(db.sent, []);
});

test('refused: a save the database will never take is dropped by a restart, and a later one that is taken brings the stored record back', async () => {
  for (const code of ['refused', 'invalid_argument']) {
    const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); db.fail = code; assert.equal(await a.add('x', spot('X-ray')), false); assert.equal(a.T.state.canWrite, code === 'refused'); assert.equal(a.win.timers.length > 1, code === 'refused', 'tried again in this visit, as before'); assert.equal(ph.m.has(SEEN), false);
    db.records[K1].spots.t = spot('Tango'); await a.answer(); assert.equal(ph.m.has(SEEN), false, 'nor written with the next record'); assert.deepEqual(a.ids(), ['a', 't', 'x']);
    db.fail = false; const b = open(phone(Object.fromEntries(ph.m)), db); await b.answer(); assert.deepEqual(b.ids(), ['a', 't'], code); assert.deepEqual(db.sent, []);
    if (code === 'refused') { await a.del('x'); await a.add('y', spot('Yankee')); assert.equal(ph.json(SEEN).at, ph.json(COPY).updatedAt); assert.deepEqual(ids(ph.json(SEEN).r.spots), ['a', 't', 'y']); }
  }
});

test('first use: a new log whose one spot was added with no signal, and no place walked, is sent when it is opened again', async () => {
  const ph = phone({ 'sbs-log-key': K1 }), db = database(); let a = open(ph, db); db.fail = true; await a.add('s', spot('Sierra')); db.fail = false; assert.deepEqual(ph.json(COPY).hoods, {});
  a = open(ph, db); assert.deepEqual(a.ids(), ['s']); await a.answer(); assert.deepEqual(named(db), ['spots/s']); assert.deepEqual(ids(db.records[K1].spots), ['s']); db.sent.length = 0; a = open(ph, db); await a.answer(); assert.deepEqual(db.sent, []);
  const old = phone(own(unwalked({ a: spot('Alpha') }))), db2 = database(); a = open(old, db2); await a.answer(); assert.deepEqual(ids(db2.records[K1].spots), ['a'], 'a copy older code left, the same');
});

test('set aside: a look at another log with a record keeps the first one\'s log and what was unsent of it', async () => {
  for (const never of [false, true]) { // (never: K1 has not reached the database at all)
    const A = spot('Alpha'), U = spot('Uniform'), db = database(never ? {} : { [K1]: unwalked({ a: A }) }), ph = phone({ 'sbs-log-key': K1 }); let a = open(ph, db); if (!never) await a.answer(); db.fail = true; if (never) await a.add('a', A); await a.add('u', U); db.fail = false;
    db.records[K2] = log({ z: spot('Zulu') }); const was = plain(db.records[K2]);
    for (let visit = 0; visit < 2; visit++) { a = open(ph, db, { search: '?log=' + K2 }); assert.deepEqual(a.ids(), visit ? ['z'] : []); await a.answer(); assert.deepEqual(a.ids(), ['z']); assert.equal(ph.json(OF).k, K2); assert.equal(ph.json(ASIDE).k, K1); }
    assert.deepEqual(db.sent, []); assert.deepEqual(db.records[K2], was);
    a = open(ph, db, { search: '?log=' + K1 }); assert.deepEqual(a.ids(), ['a', 'u']); await a.answer(); assert.deepEqual(a.ids(), ['a', 'u']); assert.deepEqual(named(db), never ? ['spots/a', 'spots/u'] : ['spots/u']); assert.ok(db.sent.every(s => s.key === K1)); assert.deepEqual(ids(db.records[K1].spots), ['a', 'u']); assert.deepEqual(db.records[K2], was);
    assert.equal(ph.json(ASIDE).k, K2, 'and now the other one waits');
  }
});

test('set aside: with no room for it the copy stays under its key, and nothing of it reaches the other log', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.add('u', spot('Uniform')); db.fail = false; ph.full = k => k === ASIDE;
  for (let visit = 0; visit < 2; visit++) { a = open(ph, db, { search: '?log=' + K2 }); assert.deepEqual(a.ids(), []); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(db.sent, []); }
  a = open(ph, db, { search: '?log=' + K1 }); await a.answer(); assert.deepEqual(a.ids(), ['a', 'u']); assert.deepEqual(named(db), ['spots/u']);
  // nor when the log being opened is the one set aside: it cannot take the place of the copy that stays
  ph.full = () => false; db.records[K2] = log({ z: spot('Zulu') }); a = open(ph, db, { search: '?log=' + K2 }); await a.answer(); a = open(ph, db, { search: '?log=' + K1 }); await a.answer(); db.fail = true; await a.add('v', spot('Victor')); db.fail = false; assert.equal(ph.json(ASIDE).k, K2);
  ph.full = k => k === ASIDE; a = open(ph, db, { search: '?log=' + K2 }); assert.deepEqual(a.ids(), []); assert.equal(ph.json(OF).k, K1); assert.ok(ph.json(COPY).spots.v); assert.equal(ph.json(ASIDE).k, K2);
});

test('set aside: Switch logs leaves it alone', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); db.records[K2] = log({ z: spot('Zulu') }); const a = open(ph, db, { search: '?log=' + K2 }); await a.answer(); a.T.switchLog(K1); assert.deepEqual([COPY, OF, SEEN].filter(k => ph.m.has(k)), []); assert.equal(ph.json(ASIDE).k, K1);
  const b = open(ph, db, { search: '?log=' + K1 }); assert.deepEqual(b.ids(), ['a']); await b.answer(); assert.deepEqual(db.sent, []);
});

test('whose copy: one that older code wrote over another log\'s is of neither for certain, and is left out', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); ph.m.set(COPY, JSON.stringify({ ...ph.json(COPY), updatedAt: '2026-12-28T09:00:00.000Z' })); ph.m.set('sbs-log-key', K2);
  for (const search of ['', '?log=' + K2]) { const a = open(ph, db, { search }); assert.deepEqual(a.ids(), []); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(db.sent, []); assert.equal(ph.m.has(ASIDE), false); }
});

test('another log: a link to one with no record shows nothing of this device\'s log and sends nothing of it', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.add('u', spot('Unsent')); db.fail = false;
  a = open(ph, db, { search: '?log=' + K2 }); assert.equal(a.key, K2); assert.deepEqual(a.ids(), []); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(plain(a.T.state.done), {}); assert.deepEqual(db.sent, []); assert.equal(db.records[K2], undefined);
  a = open(ph, db, { search: '?log=' + K2 }); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(db.sent, [], 'nor at the second visit, with the link\'s key now the stored one');
  await a.add('n', spot('November')); assert.deepEqual(named(db), ['spots/n']); assert.deepEqual(ids(db.records[K2].spots), ['n']); assert.deepEqual(db.records[K2].hoods, undefined); assert.deepEqual(ids(db.records[K1].spots), ['a']);
});

test('another log: back in the first one before anything was kept of the other, what was unsent there is still sent', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })); let a = open(ph, db); await a.answer(); db.fail = true; await a.add('u', spot('Uniform')); db.fail = false;
  a = open(ph, db, { search: '?log=' + K2 }); await a.answer(); a = open(ph, db, { search: '?log=' + K1 }); await a.answer(); assert.deepEqual(a.ids(), ['a', 'u']); assert.deepEqual(db.sent.map(s => s.key), [K1]); assert.deepEqual(named(db), ['spots/u']);
});

test('another log: a link to one with a record shows that record alone, and nothing is merged or sent', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha'), same: spot('Same', { note: 'mine' }) })); let a = open(ph, db); await a.answer(); db.fail = true; await a.add('u', spot('Unsent')); await a.edit('same', { note: 'mine, unsent' }); await a.del('a'); db.fail = false;
  db.records[K2] = log({ a: spot('Other alpha'), same: spot('Same', { note: 'theirs' }), z: spot('Zulu') }); const was = plain(db.records[K2]);
  a = open(ph, db, { search: '?log=' + K2 }); assert.deepEqual(a.ids(), []); await a.answer(); assert.deepEqual(a.ids(), ['a', 'same', 'z']); assert.equal(a.spots.same.note, 'theirs'); assert.deepEqual(db.sent, []); assert.deepEqual(db.records[K2], was);
  assert.equal(ph.json(OF).k, K2); assert.equal(ph.json(SEEN).k, K2); a = open(ph, db); assert.deepEqual(a.ids(), ['a', 'same', 'z']); await a.answer(); assert.deepEqual(db.sent, []);
});

test('another log: Switch logs clears the copy and both items beside it', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha') })), a = open(ph, db); await a.answer(); assert.ok(ph.m.has(COPY)); a.T.switchLog(K2); assert.deepEqual([COPY, OF, SEEN].filter(k => ph.m.has(k)), []); assert.equal(ph.m.get('sbs-log-key'), K2); assert.equal(a.location.href, '/?log=' + K2);
});

test('first use: a log kept on this device goes up to its own key when the database has no record', async () => {
  for (const key of [K1, null]) { // (null: a device that never had a shared log)
    const ph = phone(key ? own(log({ a: spot('Alpha') })) : { [COPY]: log({ a: spot('Alpha') }) }), db = database(); let a = open(ph, db); assert.deepEqual(a.ids(), ['a']); await a.answer();
    assert.equal(db.sent.length, 1); assert.deepEqual(ids(db.records[a.key].spots), ['a']); assert.deepEqual(ids(db.records[a.key].hoods), ['noe-valley']); if (key) assert.equal(a.key, key);
    db.sent.length = 0; const k = a.key; a = open(ph, db); assert.equal(a.key, k); await a.answer(); assert.deepEqual(a.ids(), ['a']); assert.deepEqual(db.sent, []);
  }
});

test('older storage: the same log opens as before, the database\'s copy taken and nothing sent', async () => {
  for (const search of ['', '?log=' + K1]) { const A = spot('Alpha'), ph = phone(own(log({ a: A, x: spot('X-ray') }))), db = database({ [K1]: log({ a: { ...A, note: 'theirs' } }) }), a = open(ph, db, { search }); assert.deepEqual(a.ids(), ['a', 'x']); await a.answer(); assert.deepEqual(a.ids(), ['a']); assert.equal(a.spots.a.note, 'theirs'); assert.deepEqual(db.sent, []); }
});

test('older storage: a link to another log does not take it up, at the first visit or the next', async () => {
  for (const first of [own(log({ a: spot('Alpha') })), { [COPY]: log({ a: spot('Alpha') }) }]) { // (the second: no key was stored, so it is of no shared log)
    const ph = phone(first), db = database(); for (let visit = 0; visit < 3; visit++) { const a = open(ph, db, { search: '?log=' + K2 }); assert.deepEqual(a.ids(), []); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(db.sent, []); }
    assert.deepEqual(ids(JSON.parse(ph.json(ASIDE).copy).spots), ['a'], 'left on the device'); assert.equal(ph.json(ASIDE).k, first['sbs-log-key'] || null);
  }
});

test('older storage: a copy that older code wrote since is not measured against what this code kept', async () => {
  const { ph, db } = await used(log({ a: spot('Alpha', { note: 'old' }) })); // then a tab on older code read another device's edit and saved: the copy alone moved on
  db.records[K1].spots.a.note = 'newer'; ph.m.set(COPY, JSON.stringify({ ...db.records[K1], updatedAt: '2026-12-27T09:00:00.000Z' })); db.records[K1].spots.a.note = 'newest';
  let a = open(ph, db); await a.answer(); assert.equal(a.spots.a.note, 'newest'); assert.deepEqual(db.sent, []);
  // and a spot that tab read and another device has deleted since does not come back from it
  ph.m.set(COPY, JSON.stringify({ ...db.records[K1], spots: { ...db.records[K1].spots, t: spot('Tango') }, updatedAt: '2026-12-27T10:00:00.000Z' })); a = open(ph, db); await a.answer(); assert.deepEqual(a.ids(), ['a']); assert.deepEqual(db.sent, []);
});

test('no room: a write that fails throws nothing, leaves no half of the pair, and the app goes on as before', async () => {
  for (const [what, full] of [['everything', () => true], ['the copy', k => k === COPY], ['its key', k => k === OF], ['what the database holds', k => k === SEEN]]) {
    const { ph, db } = await used(log({ a: spot('Alpha', { note: 'old' }) })); let a = open(ph, db); await a.answer(); ph.full = full;
    assert.equal(await a.add('s', spot('Sierra')), true, what); assert.deepEqual(ids(db.records[K1].spots), ['a', 's']); assert.equal(ph.m.has(SEEN), false, what + ': none is left');
    db.fail = true; assert.equal(await a.add('u', spot('Uniform')), false); db.fail = false; db.records[K1].spots.a.note = 'theirs'; await a.answer(); assert.deepEqual(a.ids(), ['a', 's', 'u']); assert.equal(a.spots.a.note, 'theirs'); assert.equal(ph.m.has(SEEN), false);
    db.records[K1].spots.a.note = 'theirs, later'; db.sent.length = 0; a = open(ph, db); await a.answer(); assert.equal(a.spots.a.note, 'theirs, later', what + ': nothing old is sent over it'); assert.deepEqual(db.sent, []); assert.deepEqual(a.ids(), ['a', 's', 'u']);
  }
});

test('no room: an older copy that cannot be given its key is not left for the link\'s log to take', async () => {
  const ph = phone(own(log({ a: spot('Alpha') }))), db = database(); ph.full = k => k === OF || k === ASIDE; for (let visit = 0; visit < 2; visit++) { const a = open(ph, db, { search: '?log=' + K2 }); await a.answer(); assert.deepEqual(a.ids(), []); assert.deepEqual(db.sent, []); }
});

test('a copy that is gone or cannot be read is never taken for a log with everything deleted', async () => {
  for (const bad of [null, '{"hoods":', '{}']) { const { ph, db } = await used(log({ a: spot('Alpha'), b: spot('Bravo') })); if (bad === null) ph.m.delete(COPY); else ph.m.set(COPY, bad); const a = open(ph, db); await a.answer(); assert.deepEqual(a.ids(), ['a', 'b']); assert.deepEqual(db.sent, []); }
});

test('no shared log here (Sync.ready() false): the copy is read and kept as before, and nothing else is written', async () => {
  const ph = phone(own(log({ a: spot('Alpha') }))), db = database(), a = open(ph, db, { search: '?log=' + K2, ready: false }); assert.equal(a.T.state.store, 'local'); assert.deepEqual(a.ids(), ['a']); assert.deepEqual(ids(Object.fromEntries(ph.m)), [COPY, 'sbs-log-key']);
  await a.add('s', spot('Sierra')); assert.deepEqual(ids(ph.json(COPY).spots), ['a', 's']); assert.deepEqual(ids(Object.fromEntries(ph.m)), [COPY, 'sbs-log-key']); const was = ph.m.get(COPY); a.spots.s.note = 'x'; a.win.hide(); a.win.pagehide(); assert.equal(ph.m.get(COPY), was); assert.deepEqual(ids(Object.fromEntries(ph.m)), [COPY, 'sbs-log-key']); assert.equal(ph.m.get('sbs-log-key'), K1);
});
