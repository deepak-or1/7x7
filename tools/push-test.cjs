'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { afterEach, beforeEach, test } = require('node:test');

const SITE = 'https://deepak-or1.github.io';
const PREVIEW = 'http://127.0.0.1:8123';
const MOCK = 'http://push.example.test:9000'; // never contacted: fetch is replaced for every test
const SOURCE = readFileSync(join(__dirname, '..', 'helper', 'push-helper.js'), 'utf8');
const hash = text => crypto.createHash('sha256').update(text).digest('hex');
const b64 = text => Buffer.from(text, 'base64url');
const logs = ['a', 'b'].map(letter => {
  const w = hash('sbs-push-w:' + letter.repeat(43));
  return { w, code: hash('sbs-push:' + w) };
});
const MSG = { title: 'Ana added Tartine', body: 'Mission · a bakery', tag: 'spot-added', hash: '#spot/tartine' };

// The push service: records what would have been sent, answers by path.
let sent = [];
const realFetch = globalThis.fetch;
beforeEach(() => {
  sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, ...init });
    const { pathname } = new URL(url);
    if (pathname === '/down') throw new TypeError('unreachable');
    const status = { '/gone': 410, '/broken': 500, '/moved': 301 }[pathname] || 201;
    return new Response(status === 301 ? null : 'x', { status, headers: status === 301 ? { Location: MOCK + '/elsewhere' } : {} });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

// The Worker exports only what its runtime expects. A copy with one more export line lets the test reach the inner helpers, and each
// numbered copy starts with empty module state, as a new isolate would.
let copies = 0;
const isolate = () => import('data:text/javascript;base64,' + Buffer.from(SOURCE + '\nexport { encrypt, pushURL }; // ' + ++copies).toString('base64'));

// The Durable Object's own code on an in-memory stand-in for SQLite KV. All calls reach one object, found by name.
async function keyStore(data = new Map()) {
  const { PushKeys } = await isolate();
  const kv = { get: k => structuredClone(data.get(k)), put: (k, v) => { kv.puts++; data.set(k, structuredClone(v)); }, puts: 0 };
  const object = new PushKeys({ storage: { kv, transactionSync: f => f() } });
  const names = [];
  return {
    kv, data, names,
    idFromName: name => { names.push(name); return { name }; },
    get: () => ({ fetch: url => object.fetch(new Request(url)) }),
  };
}
async function setup(extra = {}) {
  return {
    worker: (await isolate()).default,
    env: { LOCAL: '1', PUSH_HOSTS: new URL(MOCK).host, ALLOW: logs[0].code, PUSH_KEYS: await keyStore(), ...extra },
  };
}
function call({ worker, env }, path, body, { method = 'POST', origin = SITE, headers = {} } = {}) {
  const h = { ...headers };
  if (origin) h.Origin = origin;
  if (method === 'POST') h['Content-Type'] ??= 'text/plain;charset=UTF-8';
  const text = method !== 'POST' ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  return worker.fetch(new Request('https://sbs-push.example.test' + path, { method, headers: h, body: text }), env);
}
const askKey = (app, log = logs[0], options) => call(app, '/' + log.code + '/key', { w: log.w }, options);
const notify = (app, subs, msg = MSG, options) => call(app, '/' + logs[0].code + '/notify', { w: logs[0].w, subs, msg }, options);
async function statuses(response) {
  assert.equal(response.status, 200);
  return (await response.json()).results.map(result => result.status);
}

// A phone's side of a subscription, and RFC 8291 decryption on node:crypto rather than on the Worker's own WebCrypto code.
function phone(endpoint) {
  const ecdh = crypto.createECDH('prime256v1');
  const pub = ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { priv: ecdh.getPrivateKey(), pub, auth, sub: { endpoint, keys: { p256dh: pub.toString('base64url'), auth: auth.toString('base64url') } } };
}
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
function decrypt(body, { priv, pub, auth }) {
  body = Buffer.from(body);
  const salt = body.subarray(0, 16);
  assert.equal(body[20], 65, 'the key id is the 65-byte sender key');
  const sender = body.subarray(21, 86);
  const sealed = body.subarray(86);
  assert.ok(sealed.length <= body.readUInt32BE(16), 'one record');
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(priv);
  const ikm = hmac(hmac(auth, ecdh.computeSecret(sender)), Buffer.concat([Buffer.from('WebPush: info\0'), pub, sender, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const key = hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16);
  const nonce = hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12);
  const open = crypto.createDecipheriv('aes-128-gcm', key, nonce);
  open.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
  assert.equal(plain.at(-1), 2, 'last-record delimiter, no padding');
  return plain.subarray(0, -1).toString();
}

test('the real file exports only fetch and the Durable Object, and never logs', async () => {
  const module = await import('../helper/push-helper.js');
  assert.deepEqual(Object.keys(module).sort(), ['PushKeys', 'default']);
  assert.deepEqual(Object.keys(module.default), ['fetch']);
  assert.doesNotMatch(SOURCE, /console\s*[.[]/);
});

test('encryption reproduces the RFC 8291 example byte for byte', async () => {
  const RFC = {
    plain: 'When I grow up, I want to be a watermelon',
    asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    asPub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    uaPriv: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
    uaPub: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  };
  const { encrypt } = await isolate();
  const publicRaw = new Uint8Array(b64(RFC.asPub));
  const jwk = { kty: 'EC', crv: 'P-256', d: RFC.asPriv, x: b64(RFC.asPub).subarray(1, 33).toString('base64url'), y: b64(RFC.asPub).subarray(33).toString('base64url') };
  const privateKey = await globalThis.crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const keys = { p256dh: new Uint8Array(b64(RFC.uaPub)), auth: new Uint8Array(b64(RFC.auth)) };
  const out = await encrypt(new TextEncoder().encode(RFC.plain), keys, { salt: new Uint8Array(b64(RFC.salt)), local: { privateKey, publicRaw } });
  assert.equal(Buffer.from(out).toString('base64url'), RFC.body);
  // and this test's own decryption, which the other tests rely on, opens the RFC's body
  assert.equal(decrypt(b64(RFC.body), { priv: b64(RFC.uaPriv), pub: b64(RFC.uaPub), auth: b64(RFC.auth) }), RFC.plain);
});

test('round trip: the phone can decrypt the message and the signature matches the public key', async () => {
  const app = await setup();
  const answer = await askKey(app);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('access-control-allow-origin'), SITE);
  const { ok, key } = await answer.json();
  assert.equal(ok, true);
  assert.equal(b64(key).length, 65);
  assert.equal(b64(key)[0], 4);

  const to = phone(MOCK + '/ok');
  const response = await notify(app, [to.sub], { ...MSG, extra: 'dropped' });
  assert.equal(response.headers.get('access-control-allow-origin'), SITE);
  assert.deepEqual(await statuses(response), [201]);
  assert.equal(sent.length, 1);
  const [push] = sent;
  assert.equal(push.url, to.sub.endpoint);
  assert.equal(push.method, 'POST');
  assert.equal(push.redirect, 'manual');
  assert.ok(push.signal instanceof AbortSignal);
  const { Authorization, ...headers } = push.headers;
  assert.deepEqual(headers, { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'normal', Topic: MSG.tag });
  assert.equal(decrypt(push.body, to), JSON.stringify(MSG));

  const [, header, claims, signature, k] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(Authorization);
  assert.equal(k, key);
  assert.deepEqual(JSON.parse(b64(header)), { typ: 'JWT', alg: 'ES256' });
  const { aud, exp, sub } = JSON.parse(b64(claims));
  assert.equal(aud, MOCK);
  assert.equal(sub, SITE + '/7x7/');
  const ahead = exp - Date.now() / 1000;
  assert.ok(ahead > 0 && ahead <= 24 * 3600, 'expires within a day');
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(key).subarray(1, 33).toString('base64url'), y: b64(key).subarray(33).toString('base64url') };
  const verifier = { key: crypto.createPublicKey({ format: 'jwk', key: jwk }), dsaEncoding: 'ieee-p1363' };
  assert.equal(crypto.verify('sha256', Buffer.from(header + '.' + claims), verifier, b64(signature)), true);
});

test('every message gets a fresh salt and sender key, and an unusable tag sends no Topic', async () => {
  const app = await setup();
  const to = phone(MOCK + '/ok');
  assert.deepEqual(await statuses(await notify(app, [to.sub, to.sub], { title: 'Hi', tag: 'not a topic!' })), [201, 201]);
  const [one, two] = sent.map(push => Buffer.from(push.body));
  assert.notDeepEqual(one.subarray(0, 16), two.subarray(0, 16));
  assert.notDeepEqual(one.subarray(21, 86), two.subarray(21, 86));
  for (const push of sent) {
    assert.equal('Topic' in push.headers, false);
    assert.deepEqual(JSON.parse(decrypt(push.body, to)), { title: 'Hi', body: '', tag: 'not a topic!' });
  }
  sent = [];
  await notify(app, [to.sub], { title: 'Hi', tag: 't'.repeat(33) });
  assert.equal('Topic' in sent[0].headers, false);
});

test('the body is read as JSON whatever its type says', async () => {
  const app = await setup();
  for (const type of ['text/plain;charset=UTF-8', 'application/json', 'application/octet-stream']) {
    assert.equal((await askKey(app, logs[0], { headers: { 'Content-Type': type } })).status, 200);
  }
});

test('health answers anyone with an empty 204', async () => {
  const app = await setup({ LOCAL: undefined, ALLOW: undefined, PUSH_KEYS: undefined });
  for (const origin of [null, SITE, 'https://evil.example']) {
    const response = await call(app, '/health', null, { method: 'GET', origin });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), '');
    assert.equal(response.headers.get('access-control-allow-origin'), origin === SITE ? SITE : null);
  }
});

test('only the app\'s site is answered, and a local preview only when LOCAL is 1', async () => {
  const app = await setup();
  const previews = [PREVIEW, 'http://localhost', 'http://localhost:8123'];
  const strangers = [null, 'null', 'https://evil.example', SITE + '.evil.example', 'http://deepak-or1.github.io', 'https://localhost:8123', 'http://localhost.evil.example'];
  for (const origin of [SITE, ...previews]) {
    const response = await askKey(app, logs[0], { origin });
    assert.equal(response.status, 200, origin);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
  }
  const refused = async origins => {
    for (const origin of origins) {
      for (const response of [await askKey(app, logs[0], { origin }), await notify(app, [phone(MOCK + '/ok').sub], MSG, { origin })]) {
        assert.equal(response.status, 403, String(origin));
        assert.equal(response.headers.get('access-control-allow-origin'), null);
      }
    }
  };
  await refused(strangers);
  for (const LOCAL of [undefined, '', '0', 'true']) {
    app.env.LOCAL = LOCAL;
    await refused(previews);
  }
  assert.equal(sent.length, 0);
});

test('a code that is not let in and a wrong write key get the same 403, and neither touches the key store', async () => {
  const app = await setup();
  const [log, stranger] = logs;
  const subs = [phone(MOCK + '/ok').sub];
  const answers = [];
  for (const action of ['key', 'notify']) {
    const ask = (code, w) => call(app, '/' + code + '/' + action, { w, subs, msg: MSG });
    answers.push(
      await ask(stranger.code, stranger.w), // proves its log, but the log is not in ALLOW
      await ask(log.code, stranger.w), await ask(log.code, undefined), await ask(log.code, log.code),
      await ask(log.code, log.w.toUpperCase()), await ask(log.code, [log.w]), await ask('made-up', log.w),
    );
  }
  for (const response of answers) {
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'this log is not let in' });
  }
  // a broken body does not tell the two apart either
  for (const { code } of logs) assert.equal((await call(app, '/' + code + '/key', '{nope')).status, 400);
  assert.equal(app.env.PUSH_KEYS.names.length, 0);
  assert.equal(sent.length, 0);

  app.env.ALLOW = undefined;
  assert.equal((await askKey(app)).status, 403);
  app.env.ALLOW = logs.map(l => l.code).join(', ');
  for (const l of logs) assert.equal((await askKey(app, l)).status, 200);
});

test('the signing key is made once and survives a new isolate', async () => {
  const app = await setup();
  const { data, names } = app.env.PUSH_KEYS;
  const { key } = await (await askKey(app)).json();
  const stored = data.get('jwk');
  assert.equal((await (await askKey(app)).json()).key, key);
  assert.deepEqual(names, ['keys'], 'asked for once per isolate, by one name');

  const restarted = await setup({ PUSH_KEYS: await keyStore(data) });
  assert.equal((await (await askKey(restarted)).json()).key, key);
  assert.equal(restarted.env.PUSH_KEYS.kv.puts, 0);
  assert.deepEqual(data.get('jwk'), stored);
});

test('two first calls at once end with one stored key', async () => {
  const PUSH_KEYS = await keyStore();
  const apps = [await setup({ PUSH_KEYS }), await setup({ PUSH_KEYS })];
  // Hold both generated keys back until both exist, so both calls are certain to have found the store empty.
  const subtle = globalThis.crypto.subtle;
  const generate = subtle.generateKey;
  let made = 0, release;
  const both = new Promise(resolve => { release = resolve; });
  subtle.generateKey = async function (...args) {
    const pair = await generate.apply(this, args);
    if (++made === 2) release();
    await both;
    return pair;
  };
  try {
    const keys = await Promise.all(apps.map(async app => (await (await askKey(app)).json()).key));
    assert.equal(made, 2);
    assert.equal(keys[0], keys[1]);
    assert.equal(b64(keys[0]).subarray(1, 33).toString('base64url'), PUSH_KEYS.data.get('jwk').x);
    assert.equal(PUSH_KEYS.kv.puts, 1);
  } finally { delete subtle.generateKey; }
});

test('the private key is in no answer and in nothing sent to a push service', async () => {
  const app = await setup();
  const answers = [
    await askKey(app), await notify(app, [phone(MOCK + '/ok').sub]), await notify(app, []), await askKey(app, logs[1]),
    await call(app, '/health', null, { method: 'GET' }), await call(app, '/', null, { method: 'GET' }), await call(app, '/jwk', null, { method: 'GET' }),
    await call(app, '/' + logs[0].code + '/key', null, { method: 'GET' }), await call(app, '/' + logs[0].code + '/key', null, { method: 'OPTIONS' }),
  ];
  const { d } = app.env.PUSH_KEYS.data.get('jwk');
  assert.equal(b64(d).length, 32);
  for (const response of answers) {
    const all = JSON.stringify([...response.headers]) + await response.text();
    assert.equal(all.includes(d), false);
    assert.doesNotMatch(all, /"d"/);
  }
  assert.equal(JSON.stringify(sent[0].headers).includes(d), false);
});

test('a key store that fails gives 503, sends nothing, and is asked again next time', async () => {
  const app = await setup();
  const working = app.env.PUSH_KEYS;
  const answering = reply => ({ idFromName: () => 'id', get: () => ({ fetch: async () => reply() }) });
  const broken = [undefined, answering(() => { throw new Error('unavailable'); }), answering(() => new Response(null, { status: 500 })), answering(() => Response.json({}))];
  for (const store of broken) {
    app.env.PUSH_KEYS = store;
    assert.equal((await askKey(app)).status, 503);
    assert.equal((await notify(app, [phone(MOCK + '/ok').sub])).status, 503);
  }
  assert.equal(sent.length, 0);
  app.env.PUSH_KEYS = working;
  assert.equal((await askKey(app)).status, 200);
});

test('one bad or failing phone never stops the others', async () => {
  const app = await setup();
  const good = phone(MOCK + '/ok');
  const offCurve = phone(MOCK + '/ok').sub;
  offCurve.keys.p256dh = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
  const short = phone(MOCK + '/ok').sub;
  short.keys.p256dh = b64(short.keys.p256dh).subarray(1).toString('base64url');
  const badAuth = phone(MOCK + '/ok').sub;
  badAuth.keys.auth = crypto.randomBytes(15).toString('base64url');
  const at = path => phone(MOCK + path).sub;
  const subs = [phone('https://evil.example/x').sub, offCurve, short, badAuth, at('/broken'), at('/down'), at('/gone'), at('/moved'), good.sub];
  assert.deepEqual(await statuses(await notify(app, subs)), [-1, -1, -1, -1, 500, 0, 410, 301, 201]);
  // the refused ones were never contacted, and the redirect's target was not either
  assert.deepEqual(sent.map(push => new URL(push.url).pathname).sort(), ['/broken', '/down', '/gone', '/moved', '/ok']);
  assert.ok(sent.every(push => push.redirect === 'manual'));
  assert.equal(decrypt(sent.find(push => push.url === good.sub.endpoint).body, good), JSON.stringify(MSG));
});

test('only known push services are contacted, and test hosts only when LOCAL is 1', async () => {
  const app = await setup();
  const refused = ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'https://web.push.apple.com.evil.example/x', 'https://push.apple.com/x', 'https://notify.windows.com/x', 'https://evilpush.apple.com/x', 'not a url', 'ftp://push.example.test:9000/x', 'http://push.example.test/x'];
  assert.deepEqual(await statuses(await notify(app, refused.map(url => phone(url).sub))), refused.map(() => -1));
  assert.equal(sent.length, 0);

  app.env.LOCAL = undefined;
  const real = ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://web.push.apple.com/abc', 'https://wns2-by3p.notify.windows.com/w/?token=abc'];
  assert.deepEqual(await statuses(await notify(app, [MOCK + '/ok', ...real].map(url => phone(url).sub))), [-1, 201, 201, 201, 201]);
  assert.deepEqual(sent.map(push => push.url).sort(), [...real].sort());
});

test('limits: each value at its limit is sent, one past it is refused', async () => {
  const app = await setup();
  const sub = phone(MOCK + '/ok').sub;
  const full = { title: 't'.repeat(80), body: 'b'.repeat(240), tag: 'g'.repeat(64), hash: '#' + 'h'.repeat(199) };
  const endpoint = MOCK + '/' + 'e'.repeat(1024 - MOCK.length - 1);
  assert.deepEqual(await statuses(await notify(app, Array(10).fill(sub), full)), Array(10).fill(201));
  assert.deepEqual(await statuses(await notify(app, [{ ...sub, endpoint }], full)), [201]);
  sent = [];

  const long = { title: full.title + 't', body: full.body + 'b', tag: full.tag + 'g', hash: full.hash + 'h' };
  const messages = [
    ...Object.entries(long).map(([field, value]) => ({ ...MSG, [field]: value })),
    undefined, null, [], {}, { ...MSG, title: '' }, { ...MSG, title: 7 }, { ...MSG, body: {} }, { ...MSG, tag: 1 }, { ...MSG, hash: '' }, { ...MSG, hash: 'https://evil.example/#x' },
    { title: '\u0001'.repeat(80), body: '\u0001'.repeat(240), tag: '\u0001'.repeat(64) }, // short enough in characters, over 2048 bytes as JSON
  ];
  for (const msg of messages) {
    const response = await call(app, '/' + logs[0].code + '/notify', { w: logs[0].w, subs: [sub], msg });
    assert.equal(response.status, 400, JSON.stringify(msg));
    assert.equal(typeof (await response.json()).error, 'string');
  }
  const lists = [undefined, {}, [], Array(11).fill(sub), [null], [{}], [{ ...sub, endpoint: 5 }], [{ ...sub, endpoint: '' }], [{ ...sub, endpoint: endpoint + 'e' }], [{ endpoint: sub.endpoint }], [{ ...sub, keys: { p256dh: 1, auth: 2 } }]];
  for (const subs of lists) assert.equal((await call(app, '/' + logs[0].code + '/notify', { w: logs[0].w, subs, msg: MSG })).status, 400, JSON.stringify(subs));
  for (const body of ['', '{nope', '[]', 'null', '"text"']) assert.equal((await call(app, '/' + logs[0].code + '/notify', body)).status, 400, body);
  assert.equal(sent.length, 0);
});

test('a body over 8192 bytes is refused, by its stated length or by counting', async () => {
  const app = await setup();
  const path = '/' + logs[0].code + '/key';
  const sized = bytes => { const text = JSON.stringify({ w: logs[0].w }); return text + ' '.repeat(bytes - text.length); };
  assert.equal((await call(app, path, sized(8192))).status, 200);
  assert.equal((await call(app, path, sized(8193))).status, 413);
  assert.equal((await call(app, path, '{}', { headers: { 'Content-Length': '8193' } })).status, 413);
});

test('preflight, wrong methods and unknown paths', async () => {
  const app = await setup();
  const path = '/' + logs[0].code + '/notify';
  for (const origin of [SITE, PREVIEW]) {
    const response = await call(app, path, null, { method: 'OPTIONS', origin });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.match(response.headers.get('access-control-allow-methods'), /POST/);
    assert.match(response.headers.get('access-control-allow-headers'), /Content-Type/i);
  }
  const stranger = await call(app, path, null, { method: 'OPTIONS', origin: 'https://evil.example' });
  assert.equal(stranger.status, 403);
  assert.equal(stranger.headers.get('access-control-allow-origin'), null);
  for (const method of ['GET', 'PUT', 'DELETE']) {
    for (const p of [path, '/' + logs[0].code + '/key']) assert.equal((await call(app, p, null, { method })).status, 405, method);
  }
  assert.equal((await call(app, '/health', {})).status, 405);
  for (const p of ['/', '/notify', '/' + logs[0].code, path + '/', path + '/more', '/' + logs[0].code + '/other']) assert.equal((await call(app, p, {})).status, 404, p);
  assert.equal(sent.length, 0);
});
