'use strict';
// The page side of phone notifications (js/push.js), with stand-ins for the browser, the shared log's records and the sender.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const vm = require('node:vm');

const KEY = 'samplelogkeysamplelogkey0001', ME = 'thisdevice0001', SENDER = 'https://sender.invalid';
const hex = s => createHash('sha256').update(s).digest('hex');
const W = hex('sbs-push-w:' + KEY), CODE = hex('sbs-push:' + W);
const subtle = { digest: async (name, b) => { assert.equal(name, 'SHA-256'); return Uint8Array.from(createHash('sha256').update(b).digest()).buffer; } }; // the browser's, without its own threads: a test never waits on them
const point = n => Buffer.concat([Buffer.from([4]), Buffer.alloc(64, n)]).toString('base64url');
const VKEY = point(7), AUTH = Buffer.alloc(16, 1).toString('base64url');
const rec = (n, extra) => ({ sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: point(1), auth: AUTH }, ...extra }, who: 'Alex', at: 1 });
const plain = v => JSON.parse(JSON.stringify(v));
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

// answer: what the sender says, by address: a function (path, body) → { status, json } or null for no answer at all
function load(o = {}) {
  const calls = [], timers = new Map(), on = {}, storage = new Map(Object.entries(o.storage || {})), db = o.db || {}, dbCalls = []; let now = 0, tid = 0;
  const answer = o.answer || (path => path === 'key' ? { status: 200, json: { ok: true, key: VKEY } } : { status: 200, json: { results: [] } });
  const window = { SYNC_CONFIG: { pushURL: o.url === undefined ? SENDER : o.url } };
  const perm = { asked: 0 }, browser = { sub: null, made: [] };
  const mkSub = (k, n) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/me' + n, options: { applicationServerKey: k }, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: point(2), auth: AUTH } }; }, async unsubscribe() { browser.sub = null; return true; } });
  if (o.subKey) browser.sub = mkSub(Uint8Array.from(Buffer.from(o.subKey, 'base64url')).buffer, 0);
  const worker = state => { const w = { state, got: [], on: [], postMessage: m => w.got.push(plain(m)), addEventListener: (t, f) => w.on.push(f), removeEventListener: (t, f) => { w.on = w.on.filter(x => x !== f); }, to(s) { w.state = s; w.on.slice().forEach(f => f()); } }; return w; };
  const reg = { waiting: o.waiting ? worker('installed') : null, installing: o.installing ? worker('installing') : null, active: worker('activated'), pushManager: { getSubscription: async () => browser.sub, subscribe: async a => { if (o.noSub) throw new Error('no push service'); browser.made.push(a); return browser.sub = mkSub(a.applicationServerKey.buffer, browser.made.length); } } };
  const Notification = function () {}; Notification.permission = o.permission || 'default';
  Notification.requestPermission = async () => { perm.asked++; return Notification.permission = o.grant || 'granted'; };
  const navigator = { userAgent: o.ua || 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5, standalone: o.standalone };
  if (!o.noWorker) navigator.serviceWorker = { getRegistration: async () => reg, ready: Promise.resolve(reg) };
  const document = { visibilityState: 'visible', addEventListener: (t, f) => { on[t] = f; } };
  const env = {
    window, document, navigator, Notification, PushManager: function () {}, location: new URL(o.page || 'https://example.github.io/7x7/'), crypto: o.noCrypto ? {} : { subtle },
    localStorage: { getItem: k => storage.has(k) ? storage.get(k) : null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    addEventListener: (t, f) => { on[t] = f; }, console, URL, URLSearchParams, TextEncoder, Blob, AbortController, atob,
    setTimeout: (f, ms) => { timers.set(++tid, { at: now + ms, f }); return tid; }, clearTimeout: id => { timers.delete(id); },
    fetch: async (url, r) => { calls.push({ url, ...r }); const a = answer(url.split('/').pop(), JSON.parse(r.body)); if (!a) throw new TypeError('no answer'); return { status: a.status, ok: a.status === 200, json: async () => a.json }; },
  };
  vm.runInNewContext(readFileSync(__dirname + '/../js/push.js', 'utf8'), env);
  const store = {
    list: async () => { dbCalls.push('list'); if (o.wait && o.wait.now) await o.wait.now; return JSON.parse(o.raw || JSON.stringify(db)); },
    put: async (id, r) => { dbCalls.push('put ' + id); db[id] = plain(r); }, del: async id => { dbCalls.push('del ' + id); delete db[id]; },
  };
  const Push = window.Push, init = () => Push.init({ key: KEY, store, dev: ME, who: () => o.who || 'Sam' }); if (!o.idle) init();
  const pass = async ms => { const end = now + ms; for (;;) { const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; now = next[1].at; timers.delete(next[0]); next[1].f(); await settle(); } now = end; };
  return { Push, init, calls, notes: () => calls.filter(c => c.url.endsWith('/notify')), storage, db, dbCalls, document, on, perm, browser, reg, Notification, pass };
}
const ON = { 'sbs-push-on': '1' }; // turned on on this device
const ev = (line, extra) => ({ k: 'spot', spot: 's1', line, tag: '-Oabcdefghijklmnop01', hash: '#spot--s1', ...extra });
// one event sent through the whole path, and the request it made
async function sent(o, e = ev('Sam logged One')) { const p = load(o); await p.Push.state(); p.Push.queue(e); await settle(); await p.pass(6000); const n = p.notes(); return { p, n, body: n.length ? JSON.parse(n[0].body) : null }; }

test('the write key and the code are the two steps from the log key, which is never sent', async () => {
  const { p, n, body } = await sent({ db: { other: rec(1) } });
  assert.equal(p.Push.code(), CODE);
  assert.deepEqual(p.calls.map(c => c.url), [`${SENDER}/${CODE}/key`, `${SENDER}/${CODE}/notify`]);
  assert.deepEqual(JSON.parse(p.calls[0].body), { w: W });
  assert.equal(body.w, W);
  for (const c of p.calls) { assert.equal(c.method, 'POST'); assert.deepEqual(plain(c.headers), { 'Content-Type': 'text/plain;charset=UTF-8' }); assert.ok(!(c.url + c.body).includes(KEY)); }
  assert.equal(n[0].keepalive, true);
});

test('off: no address, no log, no crypto, or a sender that does not answer yes or no', async () => {
  for (const o of [{ url: '' }, { url: 'http://sender.invalid' }, { idle: true }, { noCrypto: true }]) { const p = load(o); assert.equal(await p.Push.state(), 'off'); assert.equal(await p.Push.enable(), 'off'); p.Push.queue(ev('x')); await p.pass(60000); assert.equal(p.calls.length, 0); assert.equal(p.dbCalls.length, 0); }
  for (const a of [null, { status: 404 }, { status: 500 }, { status: 200, json: null }, { status: 200, json: { ok: true, key: 'short' } }, { status: 200, json: { ok: false, key: VKEY } }]) {
    const p = load({ answer: () => a }); assert.equal(await p.Push.state(), 'off'); await p.Push.refresh(); p.Push.queue(ev('x')); await p.pass(60000);
    assert.equal(p.calls.length, 1); assert.equal(p.dbCalls.length, 0); assert.equal(p.perm.asked, 0);
  }
});

test('an address in the page link is only ever this machine, and only on this machine', async () => {
  const ask = async page => { const p = load({ url: '', page }); await p.Push.state(); return p.calls.map(c => new URL(c.url).origin); };
  assert.deepEqual(await ask('http://127.0.0.1:8000/?push=http://127.0.0.1:9000'), ['http://127.0.0.1:9000']);
  assert.deepEqual(await ask('http://127.0.0.1:8000/?push=https://evil.example'), []);
  assert.deepEqual(await ask('https://example.github.io/7x7/?push=http://127.0.0.1:9000'), []);
});

test('the other states', async () => {
  const st = async o => load(o).Push.state();
  assert.equal(await st({ answer: () => ({ status: 403 }) }), 'no');
  assert.equal(await st({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)', standalone: false }), 'needs-install');
  assert.equal(await st({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)', standalone: true }), 'ready');
  assert.equal(await st({ noWorker: true }), 'unsupported');
  assert.equal(await st({ permission: 'denied' }), 'blocked');
  assert.equal(await st({}), 'ready');
  assert.equal(await st({ permission: 'granted' }), 'ready');
  assert.equal(await st({ permission: 'granted', subKey: VKEY }), 'on');
});

test('the last good answer is used at once, and the sender is asked again once a start', async () => {
  const a = load(); await a.Push.state(); await a.Push.state(); await a.Push.refresh(); await a.Push.state();
  assert.equal(a.calls.length, 1); assert.equal(a.storage.get('sbs-push-' + KEY), VKEY);
  let let_in; const said = new Promise(r => { let_in = r; });
  const b = load({ storage: { ['sbs-push-' + KEY]: VKEY }, answer: () => ({ status: 200, get json() { return said; } }) });
  assert.equal(await b.Push.state(), 'ready'); await settle(); assert.equal(b.calls.length, 1); let_in({ ok: true, key: VKEY });
  const c = load({ storage: { ['sbs-push-' + KEY]: VKEY }, answer: () => null }); await c.Push.state(); await settle(); assert.equal(await c.Push.state(), 'ready', 'no signal: the last answer stands'); assert.equal(c.calls.length, 1);
  const d = load({ storage: { ['sbs-push-' + KEY]: VKEY }, answer: () => ({ status: 403 }) }); let told = 0; d.Push.onChange(() => told++); await d.Push.state(); await settle();
  assert.equal(told, 1); assert.equal(await d.Push.state(), 'no'); assert.equal(d.storage.size, 0);
  const e = load({ storage: { ['sbs-push-' + KEY]: 'junk' }, answer: () => null }); assert.equal(await e.Push.state(), 'off');
});

test('turning on asks before anything is awaited, and keeps this device\'s record; off removes it', async () => {
  const p = load(); await p.Push.state(); const going = p.Push.enable(); assert.equal(p.perm.asked, 1);
  assert.equal(await going, 'on'); assert.equal(Buffer.from(p.browser.made[0].applicationServerKey).toString('base64url'), VKEY); assert.equal(p.browser.made[0].userVisibleOnly, true);
  assert.equal(p.db[ME].who, 'Sam'); assert.equal(p.db[ME].sub.endpoint, p.browser.sub.endpoint); assert.equal(await p.Push.state(), 'on');
  assert.equal(await p.Push.disable(), 'ready'); assert.deepEqual(p.db, {}); assert.equal(p.browser.sub, null);
  const q = load({ grant: 'denied' }); await q.Push.state(); assert.equal(await q.Push.enable(), 'blocked'); assert.deepEqual(q.db, {});
});

test('at start the record follows the browser, without a prompt; a subscription for another key is replaced', async () => {
  const a = load({ permission: 'granted', subKey: VKEY }); await a.Push.refresh(); assert.ok(a.db[ME]); a.dbCalls.length = 0; await a.Push.refresh(); assert.deepEqual(a.dbCalls, ['list'], 'nothing changed: nothing written');
  const b = load({ db: { [ME]: rec(9) } }); await b.Push.refresh(); assert.deepEqual(b.db, {});
  const c = load({ permission: 'granted', subKey: point(9), storage: ON, db: { [ME]: rec(9) } }); assert.equal(await c.Push.state(), 'ready'); await c.Push.refresh();
  assert.equal(c.browser.made.length, 1); assert.equal(c.db[ME].sub.endpoint, c.browser.sub.endpoint); assert.equal(await c.Push.state(), 'on');
  for (const p of [a, b, c]) assert.equal(p.perm.asked, 0);
  const d = load({ permission: 'granted', subKey: VKEY, who: 'Kim', db: {} }); await d.Push.refresh(); d.db[ME].who = 'Sam'; await d.Push.refresh(); assert.equal(d.db[ME].who, 'Kim');
});

test('records are checked, this device is skipped, and only the two known fields go on', async () => {
  const k = { p256dh: point(1), auth: AUTH }, bad = e => ({ sub: { endpoint: e, keys: k } });
  const records = { [ME]: rec('me'), good: { ...rec('good'), extra: 1 }, apple: bad('https://web.push.apple.com/abc'), mozilla: bad('https://updates.push.services.mozilla.com/x'),
    h1: bad('https://evil.example/x'), h2: bad('http://fcm.googleapis.com/x'), h3: bad('https://fcm.googleapis.com.evil.example/x'), h4: bad('https://fcm.googleapis.com:8443/x'), h5: bad('https://a:b@fcm.googleapis.com/x'), h6: bad('https://.push.apple.com/x'), h7: bad('not an address'), h8: bad(7), h9: bad('https://fcm.googleapis.com/' + 'x'.repeat(1100)),
    k1: rec(1, { keys: null }), k2: rec(1, { keys: { p256dh: 'AAAA', auth: AUTH } }), k3: rec(1, { keys: { p256dh: point(1), auth: 'AAAA' } }), k4: rec(1, { keys: { p256dh: '<script>', auth: AUTH } }), k5: rec(1, { keys: { p256dh: point(1), auth: AUTH + '='.repeat(5000) } }),
    n1: null, n2: 'text', n3: [], n4: {}, 'bad id!': rec(2), ['x'.repeat(41)]: rec(3) };
  const raw = JSON.stringify(records).replace(/}$/, `,"__proto__":${JSON.stringify(rec('proto'))},"p1":{"__proto__":${JSON.stringify(rec('inherited'))}}}`);
  const { body } = await sent({ raw });
  assert.deepEqual(body.subs.map(s => s.endpoint), ['https://fcm.googleapis.com/fcm/send/good', 'https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/x']);
  for (const s of body.subs) { assert.deepEqual(Object.keys(s), ['endpoint', 'keys']); assert.deepEqual(Object.keys(s.keys), ['p256dh', 'auth']); }
});

test('at most ten devices and 8192 bytes a request; no other device, no request', async () => {
  const many = (n, len) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['d' + String(i).padStart(2, '0'), rec(i + 'x'.repeat(len))]));
  assert.equal((await sent({ db: many(14, 0) })).body.subs.length, 10);
  const { n, body } = await sent({ db: many(10, 950) }); assert.ok(body.subs.length > 1 && body.subs.length < 10); assert.ok(Buffer.byteLength(n[0].body) <= 8192);
  assert.equal((await sent({ db: { [ME]: rec(1) } })).n.length, 0);
});

test('a record is deleted only on 404 or 410, and only while its endpoint is the one sent', async () => {
  const say = [201, 404, 410, 0, -1, 500, 410], ids = say.map((_, i) => 'd' + i), db = Object.fromEntries(ids.map((id, i) => [id, rec(i)]));
  const { p } = await sent({ db, answer: path => { if (path === 'key') return { status: 200, json: { ok: true, key: VKEY } }; db.d6 = rec('renewed'); return { status: 200, json: { results: say.map(status => ({ status })) } }; } });
  await settle(); assert.deepEqual(Object.keys(p.db), ['d0', 'd3', 'd4', 'd5', 'd6']);
  const q = (await sent({ db: { a: rec(1) }, answer: path => path === 'key' ? { status: 200, json: { ok: true, key: VKEY } } : { status: 500, json: { results: [{ status: 410 }] } } })).p; assert.deepEqual(Object.keys(q.db), ['a']);
});

test('one message for a batch', () => {
  const { combine } = load().Push, say = (...e) => combine(e).body, photo = (n, spot = 's1') => ev(`Alex added ${n} photos to Tartine Bakery`, { k: 'photo', n, spot, tag: 'p', hash: '#p' });
  const one = ev('Alex logged Tartine Bakery');
  assert.deepEqual(plain(combine([one])), { title: 'Seven by Seven', body: 'Alex logged Tartine Bakery', tag: one.tag, hash: '#spot--s1' });
  assert.equal(say(one, photo(3)), 'Alex logged Tartine Bakery with 3 photos');
  assert.equal(say(one, photo(1)), 'Alex logged Tartine Bakery with a photo');
  assert.equal(say(one, photo(1), photo(2)), 'Alex logged Tartine Bakery with 3 photos');
  assert.equal(combine([photo(2), one]).body, 'Alex logged Tartine Bakery with 2 photos'); assert.equal(combine([photo(2), one]).tag, one.tag);
  assert.equal(say({ ...one, k: 'been', line: 'Alex went to Tartine Bakery' }, photo(2)), 'Alex went to Tartine Bakery with 2 photos');
  assert.equal(say(photo(2)), 'Alex added 2 photos to Tartine Bakery');
  assert.equal(say(one, photo(2), photo(4, 's2'), ev('Alex has been to Mission', { k: 'place', spot: '' })), 'Alex logged Tartine Bakery with 2 photos and 2 more');
  assert.equal(say(ev('Alex explored a road', { k: 'road', spot: '' }), photo(2, '')), 'Alex explored a road and 1 more');
  assert.equal(combine([]), null);
  const long = say(ev('🥐'.repeat(200)), photo(2), ev('b', { spot: 's2' })); assert.ok(long.length <= 240); assert.ok(long.endsWith('🥐 with 2 photos and 1 more')); assert.ok(long.isWellFormed());
});

test('what is sent is cut to the sender\'s limits, whole emoji only, no control characters', async () => {
  const { body } = await sent({ db: { a: rec(1) } }, ev('a\n\u0000' + '🥐'.repeat(300), { tag: 't🥐'.repeat(60), hash: '#' + 'x'.repeat(300) }));
  assert.ok(body.msg.body.length <= 240 && body.msg.body.startsWith('a🥐') && body.msg.body.isWellFormed()); assert.ok(body.msg.tag.length <= 64 && body.msg.tag.isWellFormed()); assert.equal('hash' in body.msg, false);
});

test('a batch waits for six quiet seconds, thirty at most', async () => {
  const p = load({ db: { a: rec(1) } }); await p.Push.state(); const bodies = () => p.notes().map(n => JSON.parse(n.body).msg.body);
  p.Push.queue(ev('One')); await p.pass(5000); p.Push.queue(ev('Two', { spot: 's2' })); await p.pass(5900); assert.deepEqual(bodies(), []); await p.pass(200); assert.deepEqual(bodies(), ['One and 1 more']);
  await p.pass(60000); assert.equal(bodies().length, 1);
  for (let i = 0; i < 6; i++) { p.Push.queue(ev('E' + i, { spot: 'x' + i })); await p.pass(5000); if (i < 5) assert.equal(bodies().length, 1); }
  assert.deepEqual(bodies(), ['One and 1 more', 'E0 and 5 more']);
});

test('a page being hidden or closed sends at once, with the one request', async () => {
  for (const how of ['pagehide', 'visibilitychange']) {
    const p = load({ db: { a: rec(1) } }); await p.Push.state(); p.Push.queue(ev('One')); await settle(); assert.equal(p.dbCalls.length, 1, 'the devices are read with the first event');
    if (how === 'visibilitychange') { p.on[how](); assert.equal(p.notes().length, 0, 'still visible'); p.document.visibilityState = 'hidden'; }
    p.on[how](); assert.equal(p.notes().length, 1, 'in the same turn'); assert.equal(p.notes()[0].keepalive, true); assert.equal(p.dbCalls.length, 1);
    p.on.pagehide(); await p.pass(60000); assert.equal(p.notes().length, 1);
  }
});

test('turning on puts a newer worker in charge: the one from before shows nothing', async () => {
  const on = async o => { const p = load(o); await p.Push.state(); assert.equal(await p.Push.enable(), 'on'); return p.reg; }, skip = [{ type: 'skip' }];
  assert.deepEqual((await on({ waiting: true })).waiting.got, skip);
  const a = (await on({ installing: true })).installing; assert.deepEqual(a.got, []); a.to('installed'); a.to('activating'); assert.deepEqual(a.got, skip); assert.equal(a.on.length, 0);
  const b = (await on({ installing: true })).installing; b.to('redundant'); b.to('installed'); assert.deepEqual(b.got, []);
  assert.deepEqual((await on({})).active.got, []);
  const c = load({ waiting: true, grant: 'denied' }); await c.Push.state(); await c.Push.enable(); assert.deepEqual(c.reg.waiting.got, []);
});

test('the choice made on this device is kept: on once turned on or found on, gone once turned off', async () => {
  const p = load(); await p.Push.state(); assert.equal(p.Push.mine(), false); await p.Push.enable(); assert.equal(p.Push.mine(), true); await p.Push.disable(); assert.equal(p.Push.mine(), false); assert.equal(p.storage.has('sbs-push-on'), false);
  const q = load({ permission: 'granted', subKey: VKEY }); await q.Push.refresh(); assert.equal(q.Push.mine(), true);
  for (const o of [{ grant: 'denied' }, { noSub: true }]) { const r = load(o); await r.Push.state(); await r.Push.enable(); assert.equal(r.Push.mine(), false); }
});

test('turned on but with no subscription to use: made again without a prompt; a failure keeps the record; turned off: a record left behind goes', async () => {
  for (const subKey of [undefined, point(9)]) {
    const a = load({ permission: 'granted', subKey, storage: ON, db: { [ME]: rec(9) } }); await a.Push.refresh(); assert.equal(a.browser.made.length, 1); assert.equal(a.db[ME].sub.endpoint, a.browser.sub.endpoint);
    const b = load({ permission: 'granted', subKey, storage: ON, noSub: true, db: { [ME]: rec(9) } }); await b.Push.refresh(); assert.deepEqual(b.db, { [ME]: rec(9) }); assert.equal(b.Push.mine(), true); assert.equal(a.perm.asked + b.perm.asked, 0);
  }
  const c = load({ permission: 'granted', db: { [ME]: rec(9) } }); await c.Push.refresh(); assert.deepEqual(c.db, {}); assert.equal(c.browser.made.length, 0);
  const d = load({ permission: 'granted', subKey: VKEY, storage: ON }); await d.Push.state(); const going = d.Push.refresh(); await d.Push.disable(); await going; assert.deepEqual(d.db, {}); assert.equal(d.browser.sub, null); assert.equal(d.Push.mine(), false, 'turned off while the start was still going: it stays off');
});

test('closed before the devices are read again: the list from the start is used, in the same turn', async () => {
  const wait = {}, hide = async o => { const p = load({ db: { a: rec(1) }, wait, ...o }); if (o.start) { wait.now = null; await p.Push.refresh(); } else await p.Push.state(); let answer; wait.now = new Promise(r => { answer = r; }); p.Push.queue(ev('One')); await settle(); p.on.pagehide(); return { p, answer }; };
  const a = await hide({ start: true }); assert.equal(a.p.notes().length, 1); assert.equal(a.p.notes()[0].keepalive, true); assert.equal(JSON.parse(a.p.notes()[0].body).subs[0].endpoint, rec(1).sub.endpoint); a.answer(); await a.p.pass(60000); assert.equal(a.p.notes().length, 1, 'once');
  for (const o of [{}, { start: true, db: {} }]) { const b = await hide(o); assert.equal(b.p.notes().length, 0); b.p.db.a = rec(1); b.answer(); await settle(); assert.equal(b.p.notes().length, 1, 'no list to use: when the read is answered'); }
  const c = load({ db: { a: rec(1) }, noWorker: true }); await c.Push.refresh(); assert.deepEqual(c.dbCalls, ['list'], 'a device that cannot show them still sends');
});

test('nothing it is given, or that fails, reaches the save', async () => {
  const p = load({ db: { a: rec(1) }, answer: path => path === 'key' ? { status: 200, json: { ok: true, key: VKEY } } : null }); await p.Push.state();
  for (const e of [null, undefined, 3, {}, { line: 4 }, ev('ok')]) assert.equal(p.Push.queue(e), undefined);
  await p.pass(60000); assert.equal(p.notes().length, 1);
});

test('the worker shows every push, and a tap opens only this app', async () => {
  const on = {}, shown = [], opened = [], told = []; let windows = [];
  const scope = 'https://example.github.io/7x7/';
  const self = { registration: { scope, showNotification: async (t, o) => { shown.push([t, plain(o)]); } }, addEventListener: (t, f) => { on[t] = f; }, clients: { matchAll: async () => windows, openWindow: async u => { opened.push(u); } } };
  vm.runInNewContext(readFileSync(__dirname + '/../sw.js', 'utf8'), { self, URL, Set, Promise, setTimeout, clearTimeout });
  const run = async (t, e) => { let p; on[t]({ ...e, waitUntil: x => { p = x; } }); await p; };
  await run('push', { data: { json: () => ({ title: 'Seven by Seven', body: 'Alex logged One', tag: 't', hash: '#spot--s1', url: 'https://evil.example' }) } });
  for (const data of [null, { json() { throw new Error('bad'); } }, { json: () => [1] }, { json: () => ({ title: 5, hash: 'https://evil.example' }) }]) await run('push', { data });
  assert.equal(shown.length, 5); assert.deepEqual(shown[0], ['Seven by Seven', { body: 'Alex logged One', tag: 't', renotify: false, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { hash: '#spot--s1' } }]);
  for (const s of shown.slice(1)) { assert.equal(s[0], 'Seven by Seven'); assert.equal(s[1].body, 'Something new in the logbook'); assert.equal(s[1].data.hash, ''); }
  const tap = hash => run('notificationclick', { notification: { close() {}, data: { hash } } });
  await tap('#spot--s1'); await tap('https://evil.example'); assert.deepEqual(opened, [scope + '#spot--s1', scope]);
  windows = [{ url: 'https://example.github.io/other/' }, { url: scope + '?log=x', postMessage: m => told.push(plain(m)), focus: async () => {} }];
  await tap('#spot--s2'); assert.equal(opened.length, 2); assert.deepEqual(told, [{ type: 'sbs-open', hash: '#spot--s2' }]);
});
