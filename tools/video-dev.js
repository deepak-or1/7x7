#!/usr/bin/env node
// A local stand-in for the video helper (helper/video-helper.js), for previews and tests: the same Worker code, run in Node in
// front of a bucket kept in memory. Nothing leaves this machine and nothing is kept after it stops.
//   node tools/video-dev.js [--port 8788] [--allow <code>[,<code>]]      (with no --allow every well-formed code is let in)
// Point the app at it with ?video=http://127.0.0.1:8788 on a local preview (js/video.js reads that only on localhost).
// As a module: const { bucket, serve } = require('./video-dev.js'); the tests use both.
'use strict';
const http = require('http'), path = require('path'), { pathToFileURL } = require('url');

// the part of an R2 bucket the helper uses: head, get (with { range: { offset, length } }), put (a stream or bytes), delete, list
function bucket() {
  const m = new Map();
  const meta = (key, o) => ({ key, size: o.buf.length, httpMetadata: o.httpMetadata });
  return {
    _m: m,
    async head(key) { const o = m.get(key); return o ? meta(key, o) : null; },
    async get(key, opt) {
      const o = m.get(key); if (!o) return null;
      const r = opt && opt.range, buf = r ? o.buf.subarray(r.offset, r.offset + r.length) : o.buf;
      return Object.assign(meta(key, o), { body: new Blob([buf]).stream() });
    },
    async put(key, body, opt) {
      if (opt?.onlyIf?.etagDoesNotMatch === '*' && m.has(key)) return null;
      const buf = Buffer.from(body == null ? new ArrayBuffer(0) : body instanceof ArrayBuffer || ArrayBuffer.isView(body) ? body : await new Response(body).arrayBuffer());
      const o = { buf, httpMetadata: (opt && opt.httpMetadata) || {} }; m.set(key, o); return meta(key, o);
    },
    async delete(key) { m.delete(key); },
    async list({ prefix = '', cursor, limit = 1000 } = {}) {
      const keys = [...m.keys()].filter(k => k.startsWith(prefix)).sort(), from = cursor ? +cursor : 0, page = keys.slice(from, from + limit), end = from + page.length;
      return { objects: page.map(k => meta(k, m.get(k))), truncated: end < keys.length, cursor: end < keys.length ? String(end) : undefined };
    },
  };
}
// Same quota code as the deployed Worker, backed by an in-memory stand-in for SQLite KV.
async function budget(data = new Map()) {
  const { VideoBudget } = await import('../helper/video-helper.js');
  const kv = { get: k => data.get(k), put: (k, v) => data.set(k, v), delete: k => data.delete(k) };
  const obj = new VideoBudget({ storage: { kv, transactionSync: f => f() } });
  return { getByName: () => ({ fetch: url => obj.fetch(new Request(url)) }) };
}
async function serve({ port = 8788, allow = '', log = false } = {}) {
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', 'helper', 'video-helper.js')).href)).default, B = bucket();
  const env = allow ? { VIDEOS: B, ALLOW: allow, LOCAL: '1' } : { VIDEOS: B, LOCAL: '1', get ALLOW() { return this._last || ''; } };
  env.VIDEO_BUDGET = await budget();
  const srv = http.createServer(async (req, res) => {
    try {
      const chunks = []; for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks), url = `http://127.0.0.1:${port}${req.url}`;
      if (!allow) env._last = (req.url.split('/')[1] || '').split('?')[0]; // no list given: whatever well-formed code is asked for
      const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: /^(GET|HEAD|OPTIONS|DELETE)$/.test(req.method) ? undefined : body, duplex: 'half' }), env);
      const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
      res.writeHead(r.status, h); res.end(req.method === 'HEAD' ? undefined : Buffer.from(await r.arrayBuffer()));
      if (log) console.log(req.method, req.url.replace(/\/[0-9a-f]{64}/, '/<code>'), r.status, req.headers.range || '');
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  await new Promise(ok => srv.listen(port, '127.0.0.1', ok));
  return { srv, bucket: B, env, port, close: () => new Promise(ok => srv.close(ok)) };
}
module.exports = { bucket, budget, serve };
if (require.main === module) {
  const a = process.argv.slice(2), arg = k => { const i = a.indexOf(k); return i < 0 ? undefined : a[i + 1]; };
  serve({ port: +(arg('--port') || 8788), allow: arg('--allow') || '', log: true }).then(s => console.log(`video helper stand-in at http://127.0.0.1:${s.port} (memory only)`));
}
