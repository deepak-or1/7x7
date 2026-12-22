// Seven by Seven service worker: the app opens with no connection, and a deploy always reaches the phone.
// - Network first, always: the page and every file of the app's own are asked of the network; the saved copy answers only when the
//   network fails, sends a server error, or is still silent after WAIT ms (a phone on one bar). A late answer still refreshes the
//   saved copy, and when it differs from what was shown the open page offers "Update ready · Reload". Nothing is served from the
//   saved copy while the network answers in time, so no deploy is ever hidden behind it.
// - Saved at install: the page and every same-origin script, stylesheet and icon index.html names (read from the page itself),
//   except the 3D map (js/map3d/, a beta that is off by default): it is never saved, never touched here, network only.
// - One cache per VERSION; activate deletes the others. A new copy of this file installs beside the old one and waits: it takes over
//   only when the person taps Reload (the page sends 'skip'), and the page then reloads once.
// - Never touched: other hosts (the log's database, the Cloudflare workers, search, tiles, fonts), anything but GET, this file
//   itself, and any file URL with log= in it. The page is saved under the scope's own URL, never the one it was opened with, so the
//   ?log= key never reaches Cache Storage.
// - Recovery: the browser fetches this file itself on every visit (registered with updateViaCache 'none'; it never passes through
//   this worker or its cache), so a later deploy always replaces it. A broken copy can be retired at once by deploying one whose
//   install calls self.skipWaiting() (or whose activate calls self.registration.unregister()).
// Bump VERSION when a deploy should offer open apps a Reload; without a bump the next open still gets the new files.
'use strict';
const VERSION = 1, CACHE = 'sbs-v' + VERSION, WAIT = 3000;
const SCOPE = new URL(self.registration.scope), BASE = SCOPE.pathname, PAGE = SCOPE.origin + BASE;

// the routing decision for a request: 'page', 'own' (a file of the app's own, network first) or null (not handled: no respondWith)
function route(url, method, mode, base = BASE, origin = SCOPE.origin) {
  const u = new URL(url);
  if (method !== 'GET' || u.origin !== origin || !u.pathname.startsWith(base)) return null;
  const p = u.pathname.slice(base.length);
  if (mode === 'navigate') return p === '' || p === 'index.html' ? 'page' : null; // saved key-free (keyOf): the ?log= key never reaches the cache
  if (/[?&]log=/.test(u.search) || p === 'sw.js' || /^(?:js\/map3d|proto|helper)\//.test(p)) return null;
  return 'own';
}
// the name a response is saved under: path only (no query, no hash); the page under the scope's URL
const keyOf = (url, kind, base = BASE) => { const u = new URL(url); return kind === 'page' ? u.origin + base : u.origin + u.pathname; };
// the files to save at install, from the page's own text: same-origin <script src> and <link href>, not the 3D map
function coreOf(html, page = PAGE) {
  const at = new URL(page), out = new Set([page]);
  for (const m of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    try { const u = new URL(m[1], page); if (route(u.href, 'GET', 'no-cors', at.pathname, at.origin) === 'own') out.add(u.href); } catch (e) {}
  }
  return [...out];
}
if (typeof module === 'object') module.exports = { route, keyOf, coreOf }; // tools/offline-test.cjs

const good = r => r && r.ok && r.status === 200 && r.type === 'basic' && !r.redirected;
const same = async (a, b) => { const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]); if (x.byteLength !== y.byteLength) return false; const p = new Uint8Array(x), q = new Uint8Array(y); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false; return true; };
const tell = async msg => { for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage(msg); };

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), page = await fetch(PAGE, { cache: 'no-cache' });
    if (!good(page)) throw new Error('page ' + page.status);
    const html = await page.clone().text();
    await c.put(PAGE, page);
    // fetched as the page names them (a ?v= string included), saved by path; any failure fails the install, and the old copy stays
    await Promise.all(coreOf(html).slice(1).map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!good(r)) throw new Error(u + ' ' + r.status); await c.put(keyOf(u, 'own'), r); }));
  })());
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sbs-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data && e.data.type === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request, kind = route(r.url, r.method, r.mode);
  if (!kind || r.headers.has('range')) return; // not ours: the browser does what it does without a worker
  const key = keyOf(r.url, kind), late = [];
  const p = fresh(r, key, late), after = () => Promise.all(late);
  e.respondWith(p.catch(() => fetch(r))); // a Cache Storage error (a full disk): the network, as without a worker
  e.waitUntil(p.then(after, after)); // the late network answer is saved (and compared) after the page has its answer
});

async function fresh(req, key, late) {
  const c = await caches.open(CACHE).catch(() => null), saved = c ? c.match(key).catch(() => null) : Promise.resolve(null);
  const net = fetch(req);
  late.push(net.then(async res => { if (good(res) && c) await c.put(key, res.clone()).catch(() => {}); }).catch(() => {}));
  let timer;
  const slow = new Promise(res => { timer = setTimeout(res, WAIT, 'slow'); });
  const first = await Promise.race([net.catch(() => 'down'), slow]);
  clearTimeout(timer);
  if (first !== 'slow' && first !== 'down' && first.status < 500) return first; // the network, in time: what the page would get without a worker
  const hit = await saved;
  if (!hit) return first === 'down' ? Response.error() : net; // nothing saved: wait for the network as usual
  if (first === 'slow') { const was = hit.clone(); late.push(net.then(async res => { if (good(res) && !(await same(res.clone(), was))) await tell({ type: 'sbs-stale' }); }).catch(() => {})); } // shown the saved copy, and the network had a newer one
  return hit;
}
