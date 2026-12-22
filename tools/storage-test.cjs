'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const plain = v => JSON.parse(JSON.stringify(v)), MB = 1024 ** 2, GB = 1024 ** 3;
const script = (name, env) => { const window = env.window || {}; vm.runInNewContext(readFileSync(__dirname + '/../js/' + name + '.js', 'utf8'), { ...env, window }); return window; };
const room = script('video', {}).Video.room;

// js/sync.js's photos of the log 'k', with a stand-in for fetch that notes every request
function photos(answer) {
  const calls = [];
  const fetch = async (url, o = {}) => { calls.push({ url, method: o.method || 'GET', body: o.body ? JSON.parse(o.body) : undefined, signal: o.signal }); return answer(url, o); };
  const { Sync } = script('sync', { window: { SYNC_CONFIG: { databaseURL: 'https://example.invalid' } }, fetch, AbortController, setTimeout, clearTimeout });
  return { api: Sync.photos('k'), calls };
}

test('storage: the words for a share change at each boundary', () => {
  const words = [[0, 'hardly any'], [.02, 'about a twentieth'], [.075, 'about a tenth'], [.15, 'about a fifth'], [.225, 'about a quarter'], [.29, 'about a third'], [.42, 'about half'], [.58, 'about two thirds'], [.71, 'about three quarters'], [.85, 'nearly all'], [.97, 'all']];
  words.forEach(([from, w], i) => {
    assert.equal(room.share(from), w + ' of the room');
    if (i) assert.equal(room.share(from - 1e-9), words[i - 1][1] + ' of the room');
  });
  assert.equal(room.share(1.4), 'all of the room');
});

test('storage: bytes in MB under a gigabyte, with one decimal above', () => {
  assert.equal(room.bytes(0), '0 MB');
  assert.equal(room.bytes(400067), 'under 1 MB');
  assert.equal(room.bytes(MB), '1 MB');
  assert.equal(room.bytes(248.4 * MB), '248 MB');
  assert.equal(room.bytes(GB - 1), '1.0 GB'); // never "1024 MB"
  assert.equal(room.bytes(1.26 * GB), '1.3 GB');
});

test('storage: the photo line says about only for a sum with estimates in it', () => {
  assert.equal(room.photosSay(248 * MB, false, GB), '248 MB, about a quarter of the room');
  assert.equal(room.photosSay(248 * MB, true, GB), 'about 248 MB, about a quarter of the room');
  assert.equal(room.photosSay(5000, true, GB), 'under 1 MB, hardly any of the room');
});

test('storage: the video line', () => {
  assert.equal(room.videoSay({ used: 1288490188, room: 4080218931 }), '<b>1.2</b> of 5 GB of video');
  assert.equal(room.videoSay({ used: 340 * MB, room: 5 * GB - 340 * MB }), '<b>340 MB</b> of 5 GB of video');
  assert.equal(room.videoSay({ used: 0, room: 4.5 * GB }), '<b>0</b> of 4.5 GB of video');
});

test('storage: known sizes are summed, the ones missing count as their average', () => {
  const t = room.tally({ a: { p1: true, p2: true }, b: { p3: true, p4: true } }, { a: { p1: 100, p2: 300 } });
  assert.deepEqual(plain(t), { sum: 400, known: 2, miss: [['b', 'p3'], ['b', 'p4']], stale: [] });
  assert.deepEqual(plain(room.estimate(t.sum, t.known, t.miss.length)), { bytes: 800, about: true });
  assert.deepEqual(plain(room.estimate(400, 2, 0)), { bytes: 400, about: false });
  assert.equal(room.estimate(0, 0, 3), null);
});

test('storage: a size whose photo is gone is left out of the sum, and one that is no size counts as missing', () => {
  const t = room.tally({ a: { p1: true, p2: true, p3: true, p4: true } }, { a: { p1: 100, gone: 9000, p2: 'big', p3: -5, p4: 1e12 }, old: { x: 7000 }, junk: 3 });
  assert.equal(t.sum, 100);
  assert.deepEqual(plain(t.miss), [['a', 'p2'], ['a', 'p3'], ['a', 'p4']]);
  assert.deepEqual(plain(t.stale), [['a', 'gone'], ['old', 'x']]);
});

test('storage: setSizes is one patch that names each size by its path, a null to remove it', async () => {
  const { api, calls } = photos(async () => ({ ok: true, status: 200 }));
  await api.setSizes([['spot-1', 'p1', 400067], ['h-noe', 'p2', null], ['spot-3']]);
  await api.setSizes([]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url, 'https://example.invalid/logs/k-pz.json');
  assert.deepEqual(calls[0].body, { 'spot-1/p1': 400067, 'h-noe/p2': null, 'spot-3': null });
});

test('storage: measure reads the length alone and drops the request; anything else is null', async () => {
  const say = (ok, len) => async () => ({ ok, headers: { get: () => len }, json() { throw new Error('the body was read'); }, text() { throw new Error('the body was read'); } });
  const m = async answer => { const { api, calls } = photos(answer), n = await api.measure('o', 'p'); assert.equal(calls[0].signal.aborted, true); return n; };
  assert.equal(await m(say(true, '400067')), 400067);
  assert.equal(await m(say(true, null)), null);
  assert.equal(await m(say(true, '4')), null); // the word null: the photo is gone
  assert.equal(await m(say(false, '90')), null);
  assert.equal(await m(async () => { throw new Error('offline'); }), null);
});

// js/video.js with a helper that answers what `reply` says
function video(reply) {
  let now = 1e6, asks = 0; class Clock extends Date { static now() { return now; } }
  const { Video } = script('video', { window: { SYNC_CONFIG: { videoURL: 'https://video.invalid' } }, location: { hostname: 'x.test', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, crypto, TextEncoder, URL, AbortController, setTimeout, clearTimeout, Date: Clock, console,
    fetch: async () => { asks++; return reply(); } });
  Video.init({ key: 'k' });
  return { Video, asks: () => asks, later: ms => { now += ms; } };
}

test('storage: the video figures come with check()\'s own request, and are asked again only after a minute', async () => {
  let up = true;
  const v = video(async () => up ? { ok: true, status: 200, json: async () => ({ ok: true, used: 5, room: 10 }) } : { ok: false, status: 502 });
  const [s, u] = await Promise.all([v.Video.check(), v.Video.usage()]);
  assert.equal(s, 'on'); assert.deepEqual(plain(u), { used: 5, room: 10 });
  await v.Video.usage(); assert.equal(v.asks(), 1);
  v.later(61000); up = false;
  assert.equal(await v.Video.usage(), null); assert.equal(v.asks(), 2);
  assert.equal(v.Video.state(), 'on'); // one answer missed does not turn videos off
  await v.Video.usage(); assert.equal(v.asks(), 2);
});

test('storage: no video figures when the log is not let in, or the answer has none', async () => {
  assert.equal(await video(async () => ({ ok: false, status: 403 })).Video.usage(), null);
  const v = video(async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }));
  assert.equal(await v.Video.usage(), null);
  assert.equal(v.Video.state(), 'on');
});
