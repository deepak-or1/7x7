// Seven by Seven notification sender: a Cloudflare Worker that sends a Web Push to the other phones on a log. A web page cannot
// send one itself: a push service wants every message encrypted for the phone it goes to and signed with a key the page must not hold.
//   - it sends notifications, nothing else: the page reads the phones' subscriptions from the log and posts them here with a short
//     message. This encrypts the message for each phone (RFC 8291, aes128gcm), signs it (VAPID, RFC 8292, ES256) and passes it to that
//     phone's push service. It keeps no message, no subscription and no list of phones, and it logs nothing about them.
//   - two values are worked out on the device from the log's secret key, which itself never comes here: the write key
//     (SHA-256 of "sbs-push-w:" + key) and from it the notification code (SHA-256 of "sbs-push:" + write key), each 64 hex characters.
//     Only the codes listed in the ALLOW variable are served: a stranger's log, or a made-up code, gets 403. To let a log in, copy
//     its code from the app's Settings into ALLOW (codes separated by commas).
//   - every request proves it holds the log by sending the write key in its body (the code is checked against it). A code that is not
//     let in and a wrong write key get the same answer, so a stranger cannot find out which codes are let in.
//   - requests are answered only for the app's own site: a browser on another site is refused, though that header alone would stop
//     no one who is not a browser. The write key is what protects the log.
//   - the signing key is made here on first use and kept in one Durable Object (PUSH_KEYS). Only its public half is ever sent out.
//     Every phone's subscription is tied to it: if the object is deleted, every phone has to turn notifications on again.
//   - limits: 10 phones and 8192 bytes a request, and only to the push services in HOSTS and SUFFIXES.
// Bindings: PUSH_KEYS (the Durable Object), ALLOW (text variable). LOCAL = "1" also answers a local preview and lets PUSH_HOSTS name
// extra push hosts (exact host[:port], http allowed) for tests; leave both unset when deployed.
//   GET  /health         → 204                      the sender exists (no write key, any caller)
//   POST /<code>/key     → 200 { ok, key }          body { w }: the public signing key a phone subscribes with
//   POST /<code>/notify  → 200 { results: [{ status }] }   body { w, subs: [{ endpoint, keys: { p256dh, auth } }], msg: { title, body, tag?, hash? } }
//        in the order of subs: the push service's HTTP status, 0 when it could not be reached, -1 when the subscription was refused here
// The page posts text/plain, which a browser sends without asking first (no preflight), so a request made as the page closes still
// goes out. The body is read as JSON whatever its type says.
const SITES = ['https://deepak-or1.github.io'], LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/;
const SUBJECT = 'https://deepak-or1.github.io/7x7/'; // who a push service can look up about these messages
const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'], SUFFIXES = ['.push.apple.com', '.notify.windows.com'];
const MAX_BODY = 8192, MAX_PAYLOAD = 2048, MAX_SUBS = 10, MAX_EP = 1024; // MAX_PAYLOAD: bytes of message JSON, well under the 4096 a push service must take once encrypted
const LIM = { title: 80, body: 240, tag: 64, hash: 200 };
const TTL = 86400, TIMEOUT = 10000, RS = 4096, EXP = 12 * 3600; // RS: the aes128gcm record size; EXP: signature lifetime in seconds (push services cap it at 24 h)
const CODE = /^[0-9a-f]{64}$/, EC = { name: 'ECDH', namedCurve: 'P-256' }, ES = { name: 'ECDSA', namedCurve: 'P-256' };

const list = s => String(s || '').split(/[\s,]+/).filter(Boolean);
const allowed = (env, code) => CODE.test(code) && list(env.ALLOW).includes(code);
const te = new TextEncoder();
const sha = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))), b => b.toString(16).padStart(2, '0')).join('');
// the caller holds this log's write key: the code in the address is the hash of the key in the body
const holds = async (w, code) => typeof w === 'string' && CODE.test(w) && await sha('sbs-push:' + w) === code;
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const b64u = {
  enc: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => { // null unless s is base64url (optional = padding)
    if (typeof s !== 'string') return null;
    const t = s.replace(/=+$/, '');
    if (!/^[A-Za-z0-9_-]*$/.test(t) || t.length % 4 === 1) return null;
    try { const bin = atob(t.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(bin, c => c.charCodeAt(0)); } catch (e) { return null; }
  },
};

// One SQLite-backed Durable Object keeps the signing key pair. Only this Worker can call it; nothing outside can reach it.
// Making a key takes a moment, so two first calls can both make one. The transaction looks again before storing: the first
// stored key wins and both calls answer with it.
export class PushKeys {
  constructor(ctx) { this.storage = ctx.storage; }
  async fetch() {
    const kv = this.storage.kv;
    let jwk = kv.get('jwk');
    if (!jwk) {
      const pair = await crypto.subtle.generateKey(ES, true, ['sign', 'verify']);
      const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
      jwk = this.storage.transactionSync(() => {
        const first = kv.get('jwk');
        if (first) return first;
        kv.put('jwk', { kty, crv, x, y, d });
        return { kty, crv, x, y, d };
      });
    }
    return Response.json(jwk);
  }
}
// The signing key, asked for once per isolate: { key: not extractable, pub: the public point as base64url }. Null when the store
// does not answer; that is not remembered, so the next request asks again.
let signer = null;
async function vapidKey(env) {
  if (signer) return signer;
  try {
    const reply = await env.PUSH_KEYS.get(env.PUSH_KEYS.idFromName('keys')).fetch('https://keys/');
    if (reply.status !== 200) return null;
    const { x, y, d } = await reply.json(), px = b64u.dec(x), py = b64u.dec(y);
    if (!px || px.length !== 32 || !py || py.length !== 32) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, ES, false, ['sign']);
    return (signer = { key, pub: b64u.enc(concat(new Uint8Array([4]), px, py)) });
  } catch (e) { return null; }
}
async function vapidHeader(v, aud, now = Date.now()) { // RFC 8292
  const part = o => b64u.enc(te.encode(JSON.stringify(o)));
  const unsigned = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud, exp: Math.floor(now / 1000) + EXP, sub: SUBJECT });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, te.encode(unsigned)); // raw r||s, which is what ES256 wants
  return `vapid t=${unsigned}.${b64u.enc(sig)}, k=${v.pub}`;
}

const hkdf = async (salt, ikm, info, bytes) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), bytes * 8));
// RFC 8291: one aes128gcm record for the subscription's keys. opts.salt (16 bytes) and opts.local ({ privateKey: an ECDH
// CryptoKey, publicRaw: its 65-byte point }) exist so the test can replay the RFC's example; the Worker leaves both fresh.
async function encrypt(plain, keys, opts = {}) {
  const ua = keys.p256dh, auth = keys.auth;
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  let local = opts.local;
  if (!local) { const kp = await crypto.subtle.generateKey(EC, true, ['deriveBits']); local = { privateKey: kp.privateKey, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)) }; }
  const uaKey = await crypto.subtle.importKey('raw', ua, EC, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(te.encode('WebPush: info\0'), ua, local.publicRaw), 32);
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plain, new Uint8Array([2])))); // 0x02: the last (only) record, no padding
  const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, RS); head[20] = local.publicRaw.length;
  return concat(head, local.publicRaw, sealed);
}

// the endpoint is an address this Worker will post to, so only known push services (and a local test's hosts) are allowed
function pushURL(endpoint, env) {
  let u; try { u = new URL(endpoint); } catch (e) { return null; }
  if (u.username || u.password) return null;
  if (env.LOCAL === '1' && list(env.PUSH_HOSTS).includes(u.host)) return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  if (u.protocol !== 'https:' || u.port) return null;
  const h = u.hostname.toLowerCase();
  return HOSTS.includes(h) || SUFFIXES.some(s => h.endsWith(s) && h.length > s.length) ? u : null;
}
// the request, checked; a string is the reason it was refused. Keys of the wrong size are left as null for send to refuse, so
// one phone's broken subscription does not cost the others their message.
function check({ subs, msg }) {
  if (!Array.isArray(subs) || !subs.length) return 'subs must be a non-empty array';
  if (subs.length > MAX_SUBS) return 'too many subscriptions';
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return 'msg must be an object';
  const out = { title: msg.title, body: msg.body === undefined ? '' : msg.body };
  if (typeof out.title !== 'string' || !out.title || out.title.length > LIM.title) return 'bad title';
  if (typeof out.body !== 'string' || out.body.length > LIM.body) return 'bad body';
  if (msg.tag !== undefined) { if (typeof msg.tag !== 'string' || msg.tag.length > LIM.tag) return 'bad tag'; out.tag = msg.tag; }
  if (msg.hash !== undefined) { if (typeof msg.hash !== 'string' || msg.hash.length > LIM.hash || msg.hash[0] !== '#') return 'bad hash'; out.hash = msg.hash; }
  const clean = [];
  for (const s of subs) {
    if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || !s.endpoint || s.endpoint.length > MAX_EP || !s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return 'bad subscription';
    const p256dh = b64u.dec(s.keys.p256dh), auth = b64u.dec(s.keys.auth);
    clean.push({ endpoint: s.endpoint, keys: p256dh && p256dh.length === 65 && p256dh[0] === 4 && auth && auth.length === 16 ? { p256dh, auth } : null });
  }
  return { subs: clean, msg: out };
}
async function send(s, payload, topic, v, env) {
  const u = pushURL(s.endpoint, env);
  if (!u || !s.keys) return -1;
  let body, auth;
  try { body = await encrypt(payload, s.keys); auth = await vapidHeader(v, u.origin); } catch (e) { return -1; } // a p256dh that is not a point on the curve
  const headers = { 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(TTL), Urgency: 'normal', Authorization: auth };
  if (topic) headers.Topic = topic;
  try {
    const r = await fetch(u.href, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    if (r.body) r.body.cancel().catch(() => {});
    return r.status;
  } catch (e) { return 0; }
}
async function readCapped(request) { // the body as text, or null past MAX_BODY bytes
  if (+request.headers.get('Content-Length') > MAX_BODY) return null;
  if (!request.body) return '';
  const reader = request.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MAX_BODY) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  return new TextDecoder().decode(concat(...parts));
}

export default {
  async fetch(request, env) {
    env = env || {};
    const origin = request.headers.get('Origin') || '', ours = SITES.includes(origin) || (env.LOCAL === '1' && LOCAL.test(origin)), method = request.method;
    const head = { 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" };
    if (ours) head['Access-Control-Allow-Origin'] = origin;
    const say = (status, body, more) => new Response(JSON.stringify(body), { status, headers: { ...head, ...more, 'Content-Type': 'application/json; charset=utf-8' } });
    if (method === 'OPTIONS') return ours ? new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } }) : say(403, { error: 'not for this site' });
    const path = new URL(request.url).pathname;
    if (path === '/health') return method === 'GET' ? new Response(null, { status: 204, headers: head }) : say(405, { error: 'GET only' }, { Allow: 'GET, OPTIONS' });
    const [, code, action] = /^\/([^/]+)\/(key|notify)$/.exec(path) || [];
    if (!action) return say(404, { error: 'not found' });
    if (method !== 'POST') return say(405, { error: 'POST only' }, { Allow: 'POST, OPTIONS' });
    if (!ours) return say(403, { error: 'not for this site' });
    // Read the body before looking at the code: a bad body must get the same answer whether or not the code is let in.
    let data;
    try {
      const text = await readCapped(request);
      if (text === null) return say(413, { error: 'too big', max: MAX_BODY });
      data = JSON.parse(text);
    } catch (e) { return say(400, { error: 'body must be JSON' }); }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return say(400, { error: 'body must be an object' });
    const held = await holds(data.w, code);
    if (!held || !allowed(env, code)) return say(403, { error: 'this log is not let in' });
    let req, payload;
    if (action === 'notify') {
      req = check(data);
      if (typeof req === 'string') return say(400, { error: req });
      payload = te.encode(JSON.stringify(req.msg));
      if (payload.length > MAX_PAYLOAD) return say(400, { error: 'message too large' });
    }
    const v = await vapidKey(env);
    if (!v) return say(503, { error: 'signing key unavailable' });
    if (action === 'key') return say(200, { ok: true, key: v.pub });
    const topic = /^[A-Za-z0-9_-]{1,32}$/.test(req.msg.tag || '') ? req.msg.tag : ''; // RFC 8030: at most 32 base64url characters
    const results = await Promise.all(req.subs.map(s => send(s, payload, topic, v, env).catch(() => 0)));
    return say(200, { results: results.map(status => ({ status })) });
  },
};
