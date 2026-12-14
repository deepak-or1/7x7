// Seven by Seven video helper: a Cloudflare Worker in front of one R2 bucket. A video is far too big for the log's database (one
// item there is capped at 10 MB), so the file lives here and the log keeps only its picture and a small record (js/photos.js).
//   - it stores and serves video files, nothing else: the type is checked on the way in and fixed on the way out
//   - two values are worked out on the device from the log's secret key, which itself never comes here: the write key
//     (SHA-256 of "sbs-video-w:" + key) and from it the video code (SHA-256 of "sbs-video:" + write key), each 64 hex characters.
//     The code names the log in every address. Only the codes listed in the ALLOW variable are served or accepted: a stranger's
//     log, or a made-up code, gets 403. To let a log in, copy its code from the app's Settings into ALLOW (codes separated by commas).
//   - reading: a video is read by its full address (code/owner/id, all unguessable), which is how a <video> element asks, with
//     byte ranges so a phone can seek and stream. An address that leaks lets its holder watch that video, nothing more:
//   - writing, deleting and asking about a log need the write key in the X-Video-Key header (the code is checked against it), so
//     the code alone, which every address shows, changes nothing. They are also answered only for the app's own site: a browser on
//     another site is refused, though that header alone would stop no one who is not a browser.
//   - limits: 50 MB a video, 5 GiB shared by all logs. VIDEO_BUDGET holds only operation counts and pending byte reservations.
// Bindings: VIDEOS (the R2 bucket), ALLOW (text variable). LOCAL = "1" also answers a local preview (the test stand-in sets it;
// leave it unset when deployed).
//   GET    /<code>                 → 200 { ok, max, used, room }             is this log let in, and how much room it has  (write key)
//   PUT    /<code>/<owner>/<id>    → 201 { size }   body: the file, Content-Type video/mp4 | video/quicktime | video/webm  (write key)
//   GET    /<code>/<owner>/<id>    → 200 | 206 the file (Range honoured)     HEAD the same without the body
//   DELETE /<code>/<owner>/<id>    → 204                                                                                  (write key)
const SITES = ['https://deepak-or1.github.io'], LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/;
const MAX = 50 * 1024 * 1024, CAPACITY = 5 * 1024 * 1024 * 1024, PAGES = 20; // PAGES: listing pages (1000 objects each) read to add up the bucket
const TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const CODE = /^[0-9a-f]{64}$/, NAME = /^[A-Za-z0-9_-]{1,64}$/;

const allowed = (env, code) => CODE.test(code) && String(env.ALLOW || '').split(/[\s,]+/).includes(code);
const sha = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), b => b.toString(16).padStart(2, '0')).join('');
// the caller holds this log's write key: the code in the address is the hash of the key in the header
const holds = async (request, code) => { const w = request.headers.get('X-Video-Key') || ''; return CODE.test(w) && await sha('sbs-video:' + w) === code; };
// One SQLite-backed Durable Object for the whole bucket. All decisions are synchronous in one transaction.
// Count attempts before touching R2, even misses and failures. The two counters reset at UTC midnight.
// Reserve each upload before listing: a concurrent upload is either still reserved or already in the listing.
// A lost release only reduces available space. Never expire a reservation while a PUT might still finish.
const DAILY_A = 10000, DAILY_B = 40000;
export class VideoBudget {
  constructor(ctx) { this.storage = ctx.storage; }
  fetch(request) {
    const [, action, arg] = new URL(request.url).pathname.split('/');
    const kv = this.storage.kv;
    return this.storage.transactionSync(() => {
      const pending = kv.get('pending') ?? 0;
      if (action === 'release') {
        const size = kv.get('hold:' + arg);
        if (size) { kv.delete('hold:' + arg); kv.put('pending', pending - size); }
        return new Response(null, { status: 204 });
      }
      // A PUT reserves its existence check, first list page and write. A GET includes a HEAD.
      const costs = { upload: [2, 1], list: [1, 0], GET: [0, 2], HEAD: [0, 1] };
      const [a, b] = costs[action];
      const day = Math.floor(Date.now() / 86400000);
      const last = kv.get('ops');
      const ops = last && day <= last.day ? last : { day, a: 0, b: 0 };
      if (ops.a + a > DAILY_A || ops.b + b > DAILY_B) return new Response(null, { status: 429 });
      kv.put('ops', { day: ops.day, a: ops.a + a, b: ops.b + b });
      if (action !== 'upload') return Response.json({ pending });
      const size = Number(arg), token = crypto.randomUUID();
      if (!Number.isSafeInteger(size) || size < 1 || size > MAX || pending + size > CAPACITY) return new Response(null, { status: 507 });
      kv.put('hold:' + token, size);
      kv.put('pending', pending + size);
      return Response.json({ pending: pending + size, token });
    });
  }
}

async function reserve(env, action, arg = '') {
  try {
    const stub = env.VIDEO_BUDGET.getByName('all-videos');
    const reply = await stub.fetch('https://budget/' + action + '/' + arg);
    if (reply.status === 429 || reply.status === 507) throw new BudgetError(reply.status);
    if (action === 'release' && reply.status === 204) return;
    if (reply.status === 200) {
      const r = await reply.json();
      if (Number.isSafeInteger(r.pending) && r.pending >= 0 && (action !== 'upload' || (r.token && r.pending >= arg))) return r;
    }
  } catch (e) { if (e instanceof BudgetError) throw e; }
  throw new BudgetError(503);
}
class BudgetError extends Error {
  constructor(status) {
    super(status === 429 ? 'daily video request limit reached' : status === 507 ? 'video storage is full' : 'video limits unavailable');
    this.status = status;
  }
}

// Only report the requesting log's usage. Every object in the private bucket counts against shared space.
async function space(env, code, pending) {
  let total = pending, used = 0, cursor;
  for (let page = 0; page < PAGES; page++) {
    if (page) await reserve(env, 'list');
    const l = await env.VIDEOS.list({ cursor, limit: 1000 });
    for (const o of l.objects) { total += o.size; if (o.key.startsWith(code + '/')) used += o.size; }
    if (!l.truncated) return { used, room: Math.max(0, CAPACITY - total), fits: total <= CAPACITY };
    if (!l.cursor) break;
    cursor = l.cursor;
  }
  return { used, room: 0, fits: false }; // an incomplete count never allows a write
}
// "bytes=a-b" | "bytes=a-" | "bytes=-n" → { offset, length } inside size, null for none or one that cannot be met
function rangeOf(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(h || ''); if (!m || (!m[1] && !m[2])) return null;
  let a, b;
  if (!m[1]) { const n = +m[2]; if (!n) return null; a = Math.max(0, size - n); b = size - 1; } else { a = +m[1]; b = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b || a >= size) return false; // false: not satisfiable
  return { offset: a, length: b - a + 1 };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '', ours = SITES.includes(origin) || (!!env && env.LOCAL === '1' && LOCAL.test(origin)), method = request.method;
    const head = { 'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" };
    if (ours) head['Access-Control-Allow-Origin'] = origin;
    const say = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status, headers: body == null ? head : { ...head, 'Content-Type': 'application/json; charset=utf-8' } });
    if (method === 'OPTIONS') return ours ? new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET, HEAD, PUT, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Video-Key', 'Access-Control-Max-Age': '86400' } }) : say(403, { error: 'not for this site' });
    if (!env || !env.VIDEOS) return say(503, { error: 'no storage bound' });
    const parts = new URL(request.url).pathname.split('/').filter(Boolean), [code, owner, id] = parts;
    if (parts.length !== 1 && parts.length !== 3) return say(404, { error: 'not found' });
    if (!allowed(env, code || '')) return say(403, { error: 'this log is not let in' });
    try {
      if (parts.length === 1) { // the log itself: is it let in, and its room
        if (method !== 'GET') return say(405, { error: 'GET only' });
        if (!ours) return say(403, { error: 'not for this site' });
        if (!await holds(request, code)) return say(401, { error: 'no write key' });
        const { pending } = await reserve(env, 'list');
        const { used, room } = await space(env, code, pending);
        return say(200, { ok: true, max: MAX, used, room });
      }
      if (!NAME.test(owner) || !NAME.test(id)) return say(400, { error: 'bad name' });
      const key = code + '/' + owner + '/' + id;
      if (method === 'GET' || method === 'HEAD') {
        await reserve(env, method);
        const meta = await env.VIDEOS.head(key); if (!meta) return say(404, { error: 'not found' });
        const type = TYPES.includes(meta.httpMetadata && meta.httpMetadata.contentType) ? meta.httpMetadata.contentType : 'video/mp4';
        const h = { ...head, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=2592000, immutable', 'Content-Disposition': 'inline', 'Cross-Origin-Resource-Policy': 'cross-origin' };
        const r = rangeOf(request.headers.get('Range'), meta.size);
        if (r === false) return new Response(null, { status: 416, headers: { ...h, 'Cache-Control': 'no-store', 'Content-Range': `bytes */${meta.size}` } });
        if (r) { h['Content-Range'] = `bytes ${r.offset}-${r.offset + r.length - 1}/${meta.size}`; h['Content-Length'] = String(r.length); } else h['Content-Length'] = String(meta.size);
        if (method === 'HEAD') return new Response(null, { status: r ? 206 : 200, headers: h });
        const obj = await env.VIDEOS.get(key, r ? { range: r } : undefined); if (!obj) return say(404, { error: 'not found' });
        return new Response(obj.body, { status: r ? 206 : 200, headers: h });
      }
      if (!ours) return say(403, { error: 'not for this site' });
      if (method !== 'PUT' && method !== 'DELETE') return say(405, { error: 'not allowed' });
      if (!await holds(request, code)) return say(401, { error: 'no write key' });
      if (method === 'PUT') {
        const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase(), len = +request.headers.get('Content-Length');
        if (!TYPES.includes(type)) return say(415, { error: 'not a video' });
        if (!Number.isInteger(len) || len <= 0) return say(411, { error: 'no length' });
        if (len > MAX) return say(413, { error: 'too big', max: MAX });
        const { token, pending } = await reserve(env, 'upload', len);
        let writing = false;
        try {
          if (await env.VIDEOS.head(key)) return say(409, { error: 'already there' });
          if (!(await space(env, code, pending)).fits) throw new BudgetError(507);
          writing = true;
          const put = await env.VIDEOS.put(key, request.body, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: type } });
          writing = false;
          if (!put) return say(409, { error: 'already there' });
          if (put.size !== len) { await env.VIDEOS.delete(key); return say(put.size > MAX ? 413 : 400, { error: 'the upload did not arrive whole' }); }
          return say(201, { size: put.size });
        } finally {
          // A failed PUT may still commit. Keep its reservation if its outcome is unknown.
          if (!writing) await reserve(env, 'release', token).catch(() => {});
        }
      }
      await env.VIDEOS.delete(key); return new Response(null, { status: 204, headers: head });
    } catch (e) { if (e instanceof BudgetError) return say(e.status, { error: e.message }); return say(502, { error: 'storage did not answer' }); }
  },
};
