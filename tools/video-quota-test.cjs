'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { bucket, budget } = require('./video-dev.js');

const CAPACITY = 5 * 1024 ** 3;
const ORIGIN = 'http://127.0.0.1:8788';
const BODY = 'abcdef';
const TYPE = 'video/mp4';
const logs = ['a', 'b'].map(letter => {
  const key = letter.repeat(64);
  const code = createHash('sha256').update('sbs-video:' + key).digest('hex');
  return { key, code };
});

async function setup() {
  const worker = (await import('../helper/video-helper.js')).default;
  return {
    worker,
    env: { LOCAL: '1', ALLOW: logs.map(log => log.code).join(','), VIDEOS: bucket() },
  };
}

function send({ worker, env }, method, log, file, { auth = true, range } = {}) {
  const headers = { Origin: ORIGIN };
  if (auth) headers['X-Video-Key'] = log.key;
  if (range) headers.Range = range;
  const body = method === 'PUT' ? BODY : undefined;
  if (body) {
    headers['Content-Type'] = TYPE;
    headers['Content-Length'] = String(Buffer.byteLength(body));
  }
  const pathname = file ? log.code + '/owner/' + file : log.code;
  return worker.fetch(new Request(ORIGIN + '/' + pathname, { method, headers, body }), env);
}

test('concurrent uploads share global room across logs and deletion restores it', async () => {
  const app = await setup();
  app.env.VIDEO_BUDGET = await budget();
  // A synthetic R2 listing entry models a mostly full bucket without allocating gigabytes.
  const baseline = CAPACITY - 8;
  app.env.VIDEOS._m.set(logs[0].code + '/owner/existing', {
    buf: { length: baseline }, httpMetadata: { contentType: TYPE },
  });

  const responses = await Promise.all(logs.map(log => send(app, 'PUT', log, 'new')));
  const statuses = responses.map(response => response.status);
  assert.deepEqual([...statuses].sort((a, b) => a - b), [201, 507]);
  const winner = statuses.indexOf(201);
  const loser = statuses.indexOf(507);
  assert.equal(app.env.VIDEOS._m.has(logs[winner].code + '/owner/new'), true);
  assert.equal(app.env.VIDEOS._m.has(logs[loser].code + '/owner/new'), false);

  const info = async log => {
    const response = await send(app, 'GET', log);
    assert.equal(response.status, 200);
    const { used, room } = await response.json();
    return { used, room };
  };
  assert.deepEqual(await Promise.all(logs.map(info)), [
    { used: baseline + (winner === 0 ? BODY.length : 0), room: 2 },
    { used: winner === 1 ? BODY.length : 0, room: 2 },
  ]);

  assert.equal((await send(app, 'DELETE', logs[winner], 'new')).status, 204);
  assert.deepEqual(await Promise.all(logs.map(info)), [
    { used: baseline, room: 8 },
    { used: 0, room: 8 },
  ]);
  assert.equal((await send(app, 'PUT', logs[loser], 'new')).status, 201);
});

for (const state of ['missing', 'broken']) {
  test(state + ' budget rejects requests before R2 and leaves deletion available', async () => {
    const app = await setup();
    if (state === 'broken') {
      app.env.VIDEO_BUDGET = new Proxy({}, {
        get() { throw new Error('budget unavailable'); },
      });
    }
    const [log] = logs;
    const calls = [];
    const storage = app.env.VIDEOS;
    for (const method of ['head', 'get', 'put', 'list', 'delete']) {
      const original = storage[method];
      storage[method] = (...args) => {
        calls.push(method);
        return original.apply(storage, args);
      };
    }
    const stored = log.code + '/owner/existing';
    storage._m.set(stored, { buf: Buffer.from(BODY), httpMetadata: { contentType: TYPE } });

    assert.equal((await send(app, 'GET', log)).status, 503);
    assert.equal((await send(app, 'GET', log, 'existing', { auth: false })).status, 503);
    assert.equal((await send(app, 'HEAD', log, 'existing', { auth: false })).status, 503);
    assert.equal((await send(app, 'PUT', log, 'new')).status, 503);
    assert.deepEqual(calls, []);

    assert.equal((await send(app, 'DELETE', log, 'existing')).status, 204);
    assert.deepEqual(calls, ['delete']);
    assert.equal(storage._m.has(stored), false);
  });
}

test('public playback serves GET, HEAD and byte ranges', async () => {
  const app = await setup();
  app.env.VIDEO_BUDGET = await budget();
  const [log] = logs;
  assert.equal((await send(app, 'PUT', log, 'playback')).status, 201);

  for (const method of ['GET', 'HEAD']) {
    for (const range of [undefined, 'bytes=1-3']) {
      const response = await send(app, method, log, 'playback', { auth: false, range });
      assert.equal(response.status, range ? 206 : 200);
      assert.equal(response.headers.get('Content-Type'), TYPE);
      assert.equal(response.headers.get('Content-Length'), range ? '3' : String(BODY.length));
      assert.equal(response.headers.get('Content-Range'), range ? 'bytes 1-3/6' : null);
      assert.equal(await response.text(), method === 'HEAD' ? '' : range ? 'bcd' : BODY);
    }
  }
});

const today = () => Math.floor(Date.now() / 86400000);
async function limited(a, b, day = today()) {
  const app = await setup();
  app.data = new Map([['ops', { day, a, b }]]);
  app.env.VIDEO_BUDGET = await budget(app.data);
  return app;
}

test('the last read slots are shared, even for misses and after a restart', async () => {
  const app = await limited(0, 39997);
  assert.equal((await send(app, 'GET', logs[0], 'missing')).status, 404);
  app.env.VIDEO_BUDGET = await budget(app.data);
  const pair = await Promise.all(logs.map(log => send(app, 'HEAD', log, 'missing')));
  assert.deepEqual(pair.map(r => r.status).sort(), [404, 429]);
  assert.equal((await send(app, 'PUT', logs[1], 'blocked')).status, 429);
  assert.equal(app.env.VIDEOS._m.size, 0);
  assert.equal((await send(app, 'GET', logs[1])).status, 200);
  assert.equal((await send(app, 'DELETE', logs[1], 'missing')).status, 204);
});

test('uploads and every listing page spend Class A units, with no write on denial', async () => {
  const app = await limited(9996, 0);
  assert.equal((await send(app, 'PUT', logs[0], 'one')).status, 201);
  assert.deepEqual(app.data.get('ops'), { day: today(), a: 9998, b: 1 });
  let lists = 0;
  app.env.VIDEOS.list = async () => { lists++; return { objects: [], truncated: true, cursor: 'next' }; };
  assert.equal((await send(app, 'PUT', logs[1], 'two')).status, 429);
  assert.equal(lists, 1);
  assert.equal(app.env.VIDEOS._m.size, 1);
  assert.equal(app.data.get('pending'), 0);
  assert.equal((await send(app, 'GET', logs[1])).status, 429);
  assert.equal(lists, 1);
  assert.equal((await send(app, 'GET', logs[0], 'one')).status, 200);
});

test('UTC rollover resets operations but preserves space held for unresolved uploads', async () => {
  const app = await limited(10000, 40000, today() - 1);
  app.data.set('pending', CAPACITY - 1);
  assert.equal((await send(app, 'PUT', logs[0], 'too-big')).status, 507);
  const room = await (await send(app, 'GET', logs[1])).json();
  assert.equal(room.room, 1);
  assert.deepEqual(app.data.get('ops'), { day: today(), a: 3, b: 1 });
});

test('rejected credentials spend nothing, uncertain writes keep their reservations', async () => {
  const app = await limited(0, 0);
  assert.equal((await send(app, 'PUT', logs[0], 'bad', { auth: false })).status, 401);
  assert.deepEqual(app.data.get('ops'), { day: today(), a: 0, b: 0 });
  app.env.VIDEOS.put = async () => { throw Error('lost R2 reply'); };
  assert.equal((await send(app, 'PUT', logs[0], 'lost')).status, 502);
  assert.equal((await (await send(app, 'GET', logs[1])).json()).room, CAPACITY - BODY.length);
});
