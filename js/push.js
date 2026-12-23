// Phone notifications (hosted site only): when one device adds something to a shared log, the other devices that turned them on get
// a Web Push. A static site cannot send one, so a small Cloudflare Worker does, the sender (helper/push-helper.js). Each device that
// turns notifications on keeps its browser's subscription beside the log, at logs/<key>-pu/<device id> = { sub, who, at }
// (js/sync.js push); the device that adds something reads the others' records, hands them to the sender with a short message, and
// deletes the ones the push service says are gone (404, 410). sw.js shows the notification and opens the app on a tap.
// Two values are worked out once on this device from the log's secret key, which never leaves it: the write key (SHA-256 of
// "sbs-push-w:" + key), sent only in a request's body, and the notification code (SHA-256 of "sbs-push:" + write key), which names
// the log in the sender's addresses and is what its owner approves. Neither is ever logged or shown.
// init({ key, store, dev, who }) from app.js (the shared log only): store is Sync.push(key), dev this device's id, who() its name.
// state() → 'off' (no sender, or it does not answer: nothing is shown anywhere), 'no' (it answers, this log is not approved),
// 'needs-install', 'unsupported', 'blocked', 'ready' or 'on'; onChange(fn): the sender's answer changed; enable() and disable(), from
// a tap; refresh() at app start; mine(): they were turned on on this device; code(): the notification code; queue(event): something was added here; combine(events): the
// message a batch of them makes.
window.Push = (() => {
  const LIM = { title: 80, body: 240, tag: 64, hash: 200 }, MAX = 10, BODY = 8192; // the sender's limits: its message, devices a request, bytes a request
  const EP = 1024, NAME = 24, WAIT = 10000, ASK_MS = 10000; // longest endpoint and stored name; longest wait for the service worker, and for the sender
  const QUIET = 6000, CAP = 30000; // a batch goes out when nothing was added for QUIET, or CAP after its first event
  const ID = /^[A-Za-z0-9_-]{1,40}$/;
  const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'], SUFFIXES = ['.push.apple.com', '.notify.windows.com']; // the push services, the sender's own list: any other endpoint could never be delivered
  let key = null, store = null, dev = '', who = () => '', baseV = null, noCrypto = false;
  let ans = 'unknown', vkey = '', asked = null, codeP = null, wkey = '', code = ''; // ans: the sender's answer for this log ('unknown', 'yes', 'no', 'off'); vkey: its public key, which a subscription is made for
  const subs = new Set();
  const own = (o, k) => !!o && typeof o === 'object' && Object.hasOwn(o, k);
  const cut = (s, n) => { let o = ''; for (const ch of s) { if (o.length + ch.length > n) break; o += ch; } return o; }; // by code point, never splitting an emoji, at most n UTF-16 units (what the sender counts)
  const clean = s => s.replace(/[\x00-\x1f\x7f]/g, ''); // control characters: one would cost the sender six bytes of JSON
  const bytes = s => { try { const t = String(s).replace(/=+$/, ''); if (!/^[A-Za-z0-9_-]*$/.test(t)) return null; return Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); } catch (e) { return null; } };
  const point = s => { const b = typeof s === 'string' && s.length <= 100 ? bytes(s) : null; return !!b && b.length === 65 && b[0] === 4; }; // a P-256 public key: the sender's, or a device's p256dh
  const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

  // ---------- where the sender is ----------
  // SYNC_CONFIG.pushURL; on a local preview only, ?push=<address> overrides it, and only with this machine (js/video.js does the same)
  function base() {
    if (baseV !== null) return baseV;
    const local = /^(localhost|127\.0\.0\.1)$/; let u = (window.SYNC_CONFIG && window.SYNC_CONFIG.pushURL) || '', mine = false;
    if (local.test(location.hostname)) { try { const q = new URLSearchParams(location.search).get('push'); if (q) { u = q; mine = true; } } catch (e) {} }
    baseV = '';
    try { const x = new URL(String(u)); if (!x.username && !x.password && !x.search && !x.hash && (mine ? local.test(x.hostname) && /^https?:$/.test(x.protocol) : x.protocol === 'https:')) baseV = x.origin + x.pathname.replace(/\/+$/, ''); } catch (e) {} // a crafted link cannot send the devices' records elsewhere
    return baseV;
  }
  const available = () => !!base() && !!key && !noCrypto;
  const slot = () => 'sbs-push-' + key; // the last good public key for this log, so the switch shows at once the next time
  function init(o) {
    key = typeof o.key === 'string' && o.key ? o.key : null; store = o.store || null;
    dev = typeof o.dev === 'string' && ID.test(o.dev) ? o.dev : ''; who = typeof o.who === 'function' ? o.who : () => '';
    ans = 'unknown'; vkey = ''; asked = null; codeP = null; wkey = ''; code = ''; kept = null;
    if (available()) try { const k = localStorage.getItem(slot()); if (point(k)) { vkey = k; ans = 'yes'; } } catch (e) {}
  }

  // ---------- the code, and the sender's answer ----------
  const sha = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''));
  function codes() { // once per key; no crypto (an http page that is not this machine): notifications are off
    if (!codeP) { const k = key; codeP = Promise.resolve().then(() => sha('sbs-push-w:' + k)).then(w => sha('sbs-push:' + w).then(c => { if (key === k) { wkey = w; code = c; } return true; })).catch(() => { noCrypto = true; return false; }); }
    return codeP;
  }
  // text/plain keeps it a simple request (no preflight), which one sent as the page closes is most likely to survive
  const post = (what, body, o) => fetch(base() + '/' + code + '/' + what, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body, ...o });
  // One question an app start, shared by everyone who asks. No answer at all (no signal, mostly) leaves the last good one standing;
  // an answer that is neither yes nor no turns notifications off until the next start.
  function ask() {
    if (asked) return asked;
    const k = key, was = ans + vkey;
    return asked = codes().then(ok => {
      if (!ok || key !== k) return 'off';
      const ac = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ac && ac.abort(), ASK_MS);
      return post('key', JSON.stringify({ w: wkey }), ac ? { signal: ac.signal } : {})
        .then(r => r.status === 403 ? 'no' : r.status !== 200 ? 'off' : r.json().then(j => own(j, 'ok') && j.ok === true && own(j, 'key') && point(j.key) ? j.key : 'off', () => 'off'), () => '')
        .finally(() => clearTimeout(t));
    }).then(a => {
      if (key !== k) return;
      if (a === '') { if (ans === 'unknown') ans = 'off'; }
      else if (a === 'no' || a === 'off') { ans = a; vkey = ''; if (a === 'no') try { localStorage.removeItem(slot()); } catch (e) {} }
      else { ans = 'yes'; vkey = a; try { localStorage.setItem(slot(), a); } catch (e) {} }
      if (ans + vkey !== was) subs.forEach(fn => { try { fn(); } catch (e) {} });
    });
  }
  const onChange = fn => { subs.add(fn); return () => subs.delete(fn); };

  // ---------- this device ----------
  const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS reports a Mac
  const supported = () => 'serviceWorker' in navigator && typeof PushManager === 'function' && typeof Notification === 'function';
  const sameKey = sub => { const k = sub && sub.options && sub.options.applicationServerKey, want = bytes(vkey); if (!k || !want) return true; const a = new Uint8Array(k); return a.length === want.length && a.every((b, i) => b === want[i]); }; // a subscription made for another sender's key cannot be used
  const current = async () => { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); return sub && sameKey(sub) ? sub : null; };
  async function subscribe(reg) { // the subscription there is, or a new one in place of one made for another key
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }
    return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vkey) });
  }
  const name = () => { try { const n = who(); return typeof n === 'string' ? cut(clean(n).trim(), NAME) : ''; } catch (e) { return ''; } };
  const save = sub => store && dev ? store.put(dev, { sub: sub.toJSON(), who: name(), at: Date.now() }) : Promise.resolve();
  function early() { // the part of state() known at once: everything but whether this device is subscribed
    if (!available() || ans === 'off' || ans === 'unknown') return 'off';
    if (ans === 'no') return 'no';
    if (navigator.standalone === false && ios()) return 'needs-install'; // iPhone and iPad Safari: web push works only for a Home Screen app
    if (!supported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';
    return '';
  }
  async function state() {
    if (!available()) return 'off';
    const p = ask(); if (ans === 'unknown') await p; // a kept answer is used at once; if the sender now says otherwise, onChange tells
    const s = early(); if (s) return s;
    try { return Notification.permission === 'granted' && await current() ? 'on' : 'ready'; } catch (e) { return 'unsupported'; }
  }
  // the choice made on this device, kept apart from the browser's subscription, which can be lost without anyone turning it off
  const MARK = 'sbs-push-on';
  const mine = () => { try { return localStorage.getItem(MARK) === '1'; } catch (e) { return false; } };
  const mark = on => { try { if (on) localStorage.setItem(MARK, '1'); else localStorage.removeItem(MARK); } catch (e) {} };
  let turns = 0; // every enable() and disable(): a refresh() that one of them overtook changes nothing more
  // the first deploy with notifications: the worker in charge may still be the one from before, which shows nothing when a push
  // arrives, so the newer one takes over now (sw.js 'skip'; the page itself reloads only on a tap, js/offline.js)
  function takeOver(reg) {
    const skip = w => { try { w.postMessage({ type: 'skip' }); } catch (e) {} }, w = reg.installing;
    if (reg.waiting) skip(reg.waiting);
    else if (w) w.addEventListener('statechange', function on() { if (w.state === 'installing') return; w.removeEventListener('statechange', on); if (w.state === 'installed') skip(w); });
  }
  async function enable() { // from a tap: the permission prompt is asked before anything is awaited, so Safari still sees the tap
    const s = early(); if (s) return s; turns++;
    try {
      const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'ready';
      const reg = await Promise.race([navigator.serviceWorker.ready, later(WAIT, null)]);
      if (!reg) return 'unsupported';
      takeOver(reg); // (not waited for: the subscription belongs to the registration, whichever worker is in charge)
      const sub = await subscribe(reg); mark(true);
      await save(sub).catch(() => {}); // a failed write is retried by refresh() at the next start
      return 'on';
    } catch (e) { return state(); }
  }
  async function disable() {
    turns++; mark(false); // first: whatever fails below, refresh() finishes it at the next start
    if (!available() || !supported()) return state();
    try { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    if (store && dev) await store.del(dev).catch(() => {});
    return state();
  }
  // At app start: this device's record is kept in step with the browser, never with a prompt. Turned on here but with no subscription
  // the sender can use (the browser dropped it, or the sender's key changed): made again, and when that fails the record stays and
  // the next start tries again. Turned off here: a record left behind is deleted
  async function refresh() {
    try {
      if (!available() || !store || !dev) return;
      const t = turns; await ask(); if (ans !== 'yes') return;
      const all = await store.list(), rec = own(all, dev) ? all[dev] : null; kept = others(all); // (a device that cannot show notifications still sends them)
      if (!supported() || t !== turns) return;
      let sub = null;
      if (Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker.getRegistration(); sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub && !sameKey(sub)) sub = null;
        if (!sub && reg && mine() && t === turns) { sub = await subscribe(reg).catch(() => null); if (sub && !mine()) { await sub.unsubscribe(); return; } } // (turned off meanwhile: it stays off)
      }
      if (t !== turns) return;
      if (sub) { // stored again when the endpoint or either key differs (a browser may renew them), or this device's name
        mark(true);
        const ms = own(rec, 'sub') ? rec.sub : null, mk = own(ms, 'keys') ? ms.keys : null, j = sub.toJSON(), k = (j && j.keys) || {};
        if (!(own(ms, 'endpoint') && ms.endpoint === sub.endpoint && own(mk, 'p256dh') && mk.p256dh === k.p256dh && own(mk, 'auth') && mk.auth === k.auth && (own(rec, 'who') ? rec.who : '') === name())) await save(sub);
      } else if (rec && !mine()) await store.del(dev);
    } catch (e) {}
  }

  // ---------- the other devices ----------
  const okHost = ep => { let u; try { u = new URL(ep); } catch (e) { return false; } if (u.protocol !== 'https:' || u.port || u.username || u.password) return false; const h = u.hostname.toLowerCase(); return HOSTS.includes(h) || SUFFIXES.some(x => h.endsWith(x) && h.length > x.length); };
  // one record from the shared log, or null: data there is written by anyone with the link
  function okSub(rec) {
    if (!own(rec, 'sub')) return null;
    const s = rec.sub;
    if (!own(s, 'endpoint') || !own(s, 'keys') || typeof s.endpoint !== 'string' || s.endpoint.length > EP || !okHost(s.endpoint)) return null;
    const k = s.keys; if (!own(k, 'p256dh') || !own(k, 'auth') || !point(k.p256dh) || typeof k.auth !== 'string' || k.auth.length > 40) return null;
    const a = bytes(k.auth);
    return a && a.length === 16 ? { endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } } : null;
  }
  let kept = null; // the other devices as last read (refresh() reads them at the start)
  const targets = async () => (kept = others(await store.list()));
  function others(all) { // who gets it: [device id, subscription], never this device
    const out = []; if (!all || typeof all !== 'object') return out;
    for (const id of Object.keys(all)) {
      if (id === dev || !ID.test(id) || id === '__proto__') continue;
      const s = okSub(all[id]); if (s) out.push([id, s]);
      if (out.length === MAX) break;
    }
    return out;
  }
  function okMsg(m) {
    const title = cut(clean(m.title).trim(), LIM.title); if (!title) return null;
    const out = { title, body: typeof m.body === 'string' ? cut(clean(m.body), LIM.body) : '' };
    const tag = typeof m.tag === 'string' ? cut(clean(m.tag), LIM.tag) : ''; if (tag) out.tag = tag;
    if (typeof m.hash === 'string' && m.hash[0] === '#' && m.hash.length <= LIM.hash) out.hash = m.hash;
    return out;
  }
  async function send(msg, to) { // (nothing is awaited before the request: it may be the last thing a closing page does)
    to = to.slice(); let body = '';
    const small = () => { body = JSON.stringify({ w: wkey, subs: to.map(t => t[1]), msg }); return new Blob([body]).size <= BODY; };
    while (to.length && !small()) to.pop();
    if (!to.length) return;
    const r = await post('notify', body, { keepalive: true }); if (r.status !== 200) return;
    const out = await r.json(), res = own(out, 'results') && Array.isArray(out.results) ? out.results : [];
    const gone = to.filter((t, i) => { const s = res[i] && res[i].status; return s === 404 || s === 410; }); // only these: -1 and 0 say nothing about the device
    if (!gone.length) return;
    const now = await store.list(); // read again: the other device may have replaced its record since
    for (const [id, s] of gone) { const rec = own(now, id) ? now[id] : null; if (own(rec, 'sub') && own(rec.sub, 'endpoint') && rec.sub.endpoint === s.endpoint) Promise.resolve().then(() => store.del(id)).catch(() => {}); }
  }

  // ---------- one message for a burst ----------
  // Logging a place with three photos is several events within seconds: they go out as one notification. An event is { k, spot, n,
  // line, tag, hash }: its kind, the spot it is about (if any), how many photos, and what the notification would say of it alone.
  // Photos of a spot that was itself logged in the batch join that line; the first line left is the message, the rest are counted.
  function combine(evs) {
    const lines = [], at = new Map(); // at: a spot → its own line
    for (const e of evs) if (e.k === 'spot' || e.k === 'been') { if (e.spot && !at.has(e.spot)) at.set(e.spot, { n: 0 }); }
    for (const e of evs) {
      const a = e.spot ? at.get(e.spot) : null;
      if (e.k === 'photo' && a) { a.n += Math.max(1, e.n | 0); continue; }
      lines.push([e, a && !a.used ? a : null]); if (a) a.used = true;
    }
    if (!lines.length) return null;
    const [e, a] = lines[0], n = a ? a.n : 0, more = lines.length - 1;
    const end = (n ? n === 1 ? ' with a photo' : ` with ${n} photos` : '') + (more ? ` and ${more} more` : '');
    return { title: 'Seven by Seven', body: cut(clean(String(e.line)), LIM.body - end.length) + end, tag: e.tag, hash: e.hash };
  }
  // held: the other devices, read with the first event, so a closing page has only the one request left to make; a page closed before
  // that read is answered uses the list it had (kept). Still best effort: a page closed before the event itself is saved, or before
  // both the sender and the first list have answered, may send nothing
  let batch = [], held = null, quiet = 0, cap = 0;
  function queue(e) { // never throws, never waits
    try {
      if (!available() || !store || ans === 'no' || ans === 'off' || !e || typeof e.line !== 'string') return;
      batch.push(e);
      if (batch.length === 1) { const h = held = { to: null, p: null }; h.p = targets().then(to => (h.to = to), () => null); cap = setTimeout(flush, CAP); }
      clearTimeout(quiet); quiet = setTimeout(flush, QUIET);
      if (document.visibilityState === 'hidden') flush(); // photos that finished saving in the background: a phone may stop the timers
    } catch (x) {}
  }
  function flush() {
    try {
      clearTimeout(quiet); clearTimeout(cap); if (!batch.length) return;
      const h = held, m = combine(batch), msg = m && okMsg(m); batch = []; held = null; if (!msg) return;
      const now = h.to || (kept && kept.length ? kept : null); // (an empty list from before is worth waiting for the new one)
      if (now && ans === 'yes' && code) send(msg, now).catch(() => {});
      else (async () => { const to = await h.p || await targets(); await ask(); if (ans === 'yes') await send(msg, to); })().catch(() => {});
    } catch (x) {}
  }
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  return { available, init, state, onChange, enable, disable, refresh, mine, code: () => code, queue, combine };
})();
