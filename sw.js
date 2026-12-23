// Seven by Seven service worker: the app opens with no connection, and a deploy always reaches the phone.
// - Network first, always: the page and every file of the app's own are asked of the network. The saved copy of the page answers
//   only when the network fails, sends a server error, or is still silent after WAIT ms (a phone on one bar). The page's files then
//   follow the page: beside a page the network answered they wait for the network (the saved copy only if it fails), beside a saved
//   page they come from the saved copy at once (the network still asked, to refresh it), so a new page never runs with an older
//   saved script and a phone on one bar waits once, not once a file. A late answer still refreshes the saved
//   copy, and when it differs from what was shown the open page offers "Update ready · Reload".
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
// - Notifications: 'push' shows the one the sender (helper/push-helper.js) sent, and 'notificationclick' opens the app at it: an open
//   window is brought forward and told ({ type: 'sbs-open', hash }, js/app.js), else the app opens at its own address plus the hash.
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
// the name a response is saved under: the page under the scope's URL (never the one it was opened with); a file of the app's own
// under its whole address, its ?v= included, so a page that names a newer copy of a file never gets the older one from here
const keyOf = (url, kind, base = BASE) => { const u = new URL(url); return kind === 'page' ? u.origin + base : u.origin + u.pathname + u.search; };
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
const prune = async (c, key) => { try { const u = new URL(key); for (const r of await c.keys(u.origin + u.pathname, { ignoreSearch: true })) if (r.url !== key) await c.delete(r); } catch (e) {} }; // one saved copy a file: an older ?v= goes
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

// One page, one set of files. A page the network answered in time is today's: its files then wait for the network however slow it is
// (the saved copy answers only if the network fails), so a new page never runs beside an older saved script. A page answered from the
// saved copy (no network, or none within WAIT) takes its files from the saved copy too, at once; the network is still asked, to
// refresh them and to offer Update ready.
const savedPage = new Set(); // the clients whose page came from the saved copy (lost when the worker is stopped: then files wait for the network)
self.addEventListener('fetch', e => {
  const r = e.request, kind = route(r.url, r.method, r.mode);
  if (!kind || r.headers.has('range')) return; // not ours: the browser does what it does without a worker
  const key = keyOf(r.url, kind), late = [], id = e.resultingClientId;
  const p = fresh(r, kind, key, late, kind === 'page' ? 'wait' : savedPage.has(e.clientId) ? 'saved' : 'net', () => { if (kind === 'page' && id) { if (savedPage.size > 40) savedPage.clear(); savedPage.add(id); } });
  const after = () => Promise.all(late);
  e.respondWith(p.catch(() => fetch(r))); // a Cache Storage error (a full disk): the network, as without a worker
  e.waitUntil(p.then(after, after)); // the late network answer is saved (and compared) after the page has its answer
});

async function fresh(req, kind, key, late, how, fromSaved) { // how: 'wait' (the saved copy after WAIT), 'saved' (the saved copy at once), 'net' (the network, however slow)
  const c = await caches.open(CACHE).catch(() => null), saved = c ? c.match(key).catch(() => null) : Promise.resolve(null);
  const net = fetch(req);
  late.push(net.then(async res => { if (good(res) && c) { const copy = res.clone(); await c.put(key, kind === 'page' ? new Response(copy.body, { status: copy.status, statusText: copy.statusText, headers: copy.headers }) : copy).catch(() => {}); if (kind === 'own') await prune(c, key); } }).catch(() => {})); // the page as a new response: a saved one keeps the address it was fetched by, ?log= key and all
  const newer = was => late.push(net.then(async res => { if (good(res) && !(await same(res.clone(), was))) await tell({ type: 'sbs-stale' }); }).catch(() => {})); // shown the saved copy, and the network had another
  if (how === 'saved') { const hit = await saved; if (hit) { newer(hit.clone()); return hit; } }
  let timer;
  const slow = how === 'wait' ? new Promise(res => { timer = setTimeout(res, WAIT, 'slow'); }) : new Promise(() => {});
  const first = await Promise.race([net.catch(() => 'down'), slow]);
  clearTimeout(timer);
  if (first !== 'slow' && first !== 'down' && first.status < 500) return first; // the network, in time: what the page would get without a worker
  const hit = await saved;
  if (!hit) return first === 'down' ? Response.error() : net; // nothing saved: wait for the network as usual
  fromSaved();
  if (first === 'slow') newer(hit.clone());
  return hit;
}

// ---------- notifications ----------
// The payload is { title, body, tag, hash }. A browser requires a visible notification for every push, so one that cannot be read
// still shows something. Of an address, only the hash is ever taken from it: a tap opens this app and nothing else.
{
  const LIM = { title: 80, body: 240, tag: 64, hash: 200 }, ICON = 'icons/icon-192.png';
  const cut = (s, n) => { let o = ''; for (const ch of s) { if (o.length + ch.length > n) break; o += ch; } return o; }; // never splits an emoji
  const okHash = h => (typeof h === 'string' && h[0] === '#' && h.length <= LIM.hash ? h : '');
  const read = data => { try { const m = data ? data.json() : null; return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (e) { return {}; } };
  self.addEventListener('push', e => {
    const m = read(e.data);
    const title = (typeof m.title === 'string' && cut(m.title.trim(), LIM.title)) || 'Seven by Seven';
    const body = (typeof m.body === 'string' && cut(m.body, LIM.body)) || 'Something new in the logbook';
    const tag = typeof m.tag === 'string' ? cut(m.tag, LIM.tag) : '';
    e.waitUntil(self.registration.showNotification(title, { body, tag, renotify: false, icon: ICON, badge: ICON, data: { hash: okHash(m.hash) } }));
  });
  self.addEventListener('notificationclick', e => {
    e.notification.close();
    const d = e.notification.data, hash = okHash(d && d.hash), scope = self.registration.scope;
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const w = list.find(c => c.url.startsWith(scope) && c.focused) || list.find(c => c.url.startsWith(scope));
      if (w) { w.postMessage({ type: 'sbs-open', hash }); return w.focus().catch(() => {}); }
      return self.clients.openWindow(scope + hash);
    }));
  });
}
