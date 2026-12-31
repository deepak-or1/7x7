// Shared logbook for the hosted site. One JSON record per secret key at logs/<key> in a Firebase Realtime
// Database, read live over its REST streaming endpoint (EventSource) and written with PUT. No SDK: the
// database rules allow reads and writes only below a key, never a listing, and the key is a long random
// string carried in the link people bookmark. Photos: Sync.photos(key), see js/photos.js. The feed: Sync.events(key).
// Roads: Sync.roads(key), see js/roads.js. Notifications: Sync.push(key), see js/push.js. Config: js/sync-config.js.
window.Sync = (() => {
  const base = ((window.SYNC_CONFIG && window.SYNC_CONFIG.databaseURL) || '').replace(/\/+$/, '');
  const url = key => `${base}/logs/${encodeURIComponent(key)}.json`;
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  // why a save was not taken: no right to write here; refused, as it would be again (any other 4xx but a timeout and too many requests); or not now
  const notSaved = n => n === 401 || n === 403 ? 'invalid_argument' : n >= 400 && n < 500 && n !== 408 && n !== 429 ? 'refused' : 'unavailable';
  function ready() { return /^https:\/\//.test(base) && typeof EventSource === 'function'; }
  // onData(record | null) fires with the whole record on connect and after every change made anywhere.
  function connect(key, onData, onError) {
    let es = null, closed = false, retry = 0, asked = 0, shown = 0;
    // every change another device saves is a patch, and each one is answered by reading the record again: a read that comes back
    // after a later one has been shown is dropped, so the log never steps back to an older copy
    const show = (n, data) => { if (n < shown) return; shown = n; onData(data); };
    const refetch = () => { const n = ++asked; return fetch(url(key)).then(r => r.ok ? r.json() : Promise.reject(err(r.status === 401 ? 'invalid_argument' : 'unavailable'))).then(d => { show(n, d); return true; }, e => { if (onError) onError(e); return false; }); }; // true when it was read
    function open() {
      if (closed) return;
      es = new EventSource(url(key));
      es.addEventListener('put', e => { retry = 0; try { const m = JSON.parse(e.data); if (m.path === '/') show(++asked, m.data); else refetch(); } catch (x) {} });
      es.addEventListener('patch', () => refetch());
      es.addEventListener('auth_revoked', () => { es.close(); onError && onError(err('invalid_argument', 'access revoked')); });
      es.addEventListener('cancel', () => { es.close(); onError && onError(err('invalid_argument', 'permission denied')); });
      es.onerror = () => { // the browser reconnects on its own for transient drops; a closed stream (rules, offline for long) is reopened here with backoff
        if (es.readyState === EventSource.CLOSED && !closed) { es = null; setTimeout(open, Math.min(30000, 1000 * 2 ** retry++)); }
      };
    }
    open();
    return {
      set: payload => fetch(url(key), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(r => { if (!r.ok) throw err(notSaved(r.status), 'save failed ' + r.status); }),
      // only these parts of the record (see changes): { 'spots/<id>': spot | null, 'hoods/<slug>': …, updatedAt }; a null removes its part,
      // and whatever the patch does not name stays as the database has it
      patch: fields => fetch(url(key), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) })
        .then(r => { if (!r.ok) throw err(notSaved(r.status), 'save failed ' + r.status); }),
      read: refetch, // the record once more, shown like any other
      close: () => { closed = true; if (es) es.close(); },
    };
  }
  // ---- saving only what changed. The log is one record, { hoods, want, spots, pv, updatedAt }, and a device that saved all of it
  // put back its own copy of everything: a phone that had missed the other's last change (a stream that dropped, a tab left open)
  // erased it with its next save. So a save names only the entries this device changed since the record it last read:
  // changes(read, now) is that list, as the paths of a patch, and lay(record, changes) makes the same changes to a copy.
  const PARTS = ['hoods', 'want', 'spots'], KEY = /^[^.$#[\]/\u0000-\u001f\u007f]{1,256}$/; // KEY: a name the database takes (an entry under any other is left out of a save, which it would fail whole)
  // a value as text, the way the database keeps it: names in order, and nothing for a null, an empty list or an empty object
  function text(v) {
    if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return ''; // (a number that is no number is saved as a null)
    if (Array.isArray(v)) { const a = v.map(text); while (a.length && !a[a.length - 1]) a.pop(); return a.length ? '[' + a.map(t => t || 'null').join(',') + ']' : ''; }
    if (typeof v === 'object') { const a = []; for (const k of Object.keys(v).sort()) { const t = text(v[k]); if (t) a.push(JSON.stringify(k) + ':' + t); } return a.length ? '{' + a.join(',') + '}' : ''; }
    const t = JSON.stringify(v); return t === undefined ? '' : t;
  }
  const part = o => { const out = Object.create(null); if (o && typeof o === 'object') for (const k of Object.keys(o)) out[k] = o[k]; return out; };
  // the three lists and the pv mark of a record as read or about to be saved, and nothing else of it (updatedAt changes with every save)
  // (record is a copy of its own, all the way down: the log's own objects go on changing under the app's hands, and a record must not change with them)
  const view = o => { const out = {}; for (const p of PARTS) out[p] = part(o && o[p]); if (o && o.pv === 1) out.pv = 1; return out; };
  const copy = v => JSON.parse(JSON.stringify(v));
  function record(o) { const out = view(o); for (const p of PARTS) out[p] = part(copy(out[p])); return out; }
  const same = (a, b) => text(view(a)) === text(view(b));
  function changes(a, b) {
    const out = {};
    for (const p of PARTS) { const x = part(a && a[p]), y = part(b && b[p]); for (const k of new Set(Object.keys(x).concat(Object.keys(y)))) { if (!KEY.test(k)) continue; const t = text(y[k]); if (text(x[k]) !== t) out[p + '/' + k] = t ? copy(y[k]) : null; } }
    if ((!!a && a.pv === 1) !== (!!b && b.pv === 1)) out.pv = b && b.pv === 1 ? 1 : null;
    return out;
  }
  function lay(rec, ch) {
    for (const path of Object.keys(ch)) {
      const i = path.indexOf('/'), v = ch[path];
      if (i < 0) { if (path === 'pv') { if (v === 1) rec.pv = 1; else delete rec.pv; } continue; } // (updatedAt is no part of a record here)
      const p = path.slice(0, i), k = path.slice(i + 1); if (!PARTS.includes(p)) continue;
      if (!rec[p] || Object.getPrototypeOf(rec[p]) !== null) rec[p] = part(rec[p]);
      if (v === null || v === undefined) delete rec[p][k]; else rec[p][k] = copy(v);
    }
    return rec;
  }
  // Photos sit in sibling records, so the log's live stream never carries them: logs/<key>-ph/<owner>/<photoId> is the
  // full photo (the source of truth) and logs/<key>-pt/<owner>/<photoId> its small thumb. A shallow read lists an
  // owner's ids ({id: true}) without their bytes.
  function photos(key) { // and logs/<key>-po/<owner> = { ids: [...] }, the order a writer chose; and logs/<key>-pz = { <owner>: { <photoId>: bytes } }, how big each full photo is (the database reports no size), for the Storage line in Settings: a size may be missing, or left behind by a photo that is gone
    const at = node => (...p) => `${base}/logs/${[key + node, ...p].map(encodeURIComponent).join('/')}.json`, ph = at('-ph'), pt = at('-pt'), po = at('-po'), pz = at('-pz');
    const req = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'invalid_argument' : 'unavailable', 'photos request failed ' + r.status); return r; });
    const get = u => req(u).then(r => r.json()), obj = d => (d && typeof d === 'object' ? d : {});
    const put = (u, rec) => req(u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) }).then(() => {});
    const del = u => req(u, { method: 'DELETE' });
    return {
      key,
      ids: owner => get(ph(owner) + '?shallow=true').then(d => Object.fromEntries(Object.keys(obj(d)).filter(k => d[k] != null).map(k => [k, true]))), // whatever shape comes back (an array for number-like ids), {id: true}
      thumbs: owner => get(pt(owner)).then(obj),
      thumbsAll: () => get(pt()).then(obj), // every owner's thumbs in one answer ({ owner: { id: thumb } }): the ids that have one, for the Storage count, which may not ask once an owner (the database refuses requests that come too fast)
      owners: () => get(ph() + '?shallow=true').then(obj), // every owner that has a photo ({owner: true}), without the photos
      taken: (owner, id) => get(ph(owner, id, 'taken')), // one photo's capture day and nothing else of it; null when it has none
      get: (owner, id) => get(ph(owner, id)), // null once deleted
      thumb: (owner, id) => get(pt(owner, id)),
      put: (owner, id, rec) => put(ph(owner, id), rec),
      putThumb: (owner, id, rec) => put(pt(owner, id), rec),
      order: owner => get(po(owner)), // null when no order was chosen
      putOrder: (owner, rec) => put(po(owner), rec), // null removes it
      del: (owner, id) => del(ph(owner, id)).then(() => del(pt(owner, id)).catch(() => {})).then(() => {}), // the thumb after the photo: a thumb left behind is ignored, a photo left without one gets a new one
      sizes: () => get(pz()).then(obj), // every size, in one read
      // list: [owner, id, bytes], or [owner, id, null] to remove that one, or [owner] to remove all of an owner's. One patch, so the sizes it does not name stay
      setSizes: list => list.length ? req(pz(), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(list.map(([o, id, n]) => [id === undefined ? o : o + '/' + id, n === undefined ? null : n]))) }).then(() => {}) : Promise.resolve(),
      // one photo's size without the photo: the answer's Content-Length, and the request is dropped before its body is read (the database refuses HEAD). null when it is not known
      measure: (owner, id) => {
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 5000);
        return fetch(ph(owner, id), { cache: 'no-store', signal: ac.signal }).then(r => { const n = r.ok ? Number(r.headers.get('content-length')) : 0; return Number.isSafeInteger(n) && n > 4 ? n : null; }).catch(() => null).finally(() => { clearTimeout(t); ac.abort(); }); // (4: the word null, a photo that is gone)
      },
      delAll: owner => Promise.all([del(ph(owner)), del(pt(owner)).catch(() => {}), del(po(owner)).catch(() => {})]).then(() => {}),
    };
  }
  // Each tab keeps its primary log stream. Release the two secondary streams in hidden tabs so
  // the browser still has connections for media. Firebase sends a fresh snapshot on reopening.
  function watchVisible(address, onChange) {
    let es = null, timer = 0, retry = 0;
    function pause() {
      clearTimeout(timer);
      if (es) es.close();
      es = null;
    }
    function stop() { pause(); document.removeEventListener('visibilitychange', update); }
    function update() {
      if (document.hidden) { pause(); return; }
      if (es) return;
      clearTimeout(timer);
      const stream = es = new EventSource(address);
      const changed = () => { if (stream === es) { retry = 0; onChange(); } };
      const denied = () => { if (stream === es) stop(); };
      stream.addEventListener('put', changed);
      stream.addEventListener('patch', changed);
      stream.addEventListener('auth_revoked', denied);
      stream.addEventListener('cancel', denied);
      stream.onerror = () => {
        if (stream !== es || stream.readyState !== EventSource.CLOSED) return;
        es = null;
        timer = setTimeout(update, Math.min(30000, 1000 * 2 ** retry++));
      };
    }
    document.addEventListener('visibilitychange', update);
    update();
    return stop;
  }
  // The activity feed, another sibling: logs/<key>-ev/<eventId> = { t, by, d, k, id, name, hood, n }. push POSTs, so the database
  // makes the id (time-ordered by its clock); recent reads the last few by id; watch streams the newest one, so onChange() fires
  // when any device adds an event (photos included, which never touch the log). Anyone with the link can write it: app.js checks
  // every field it reads.
  function events(key) {
    const u = `${base}/logs/${encodeURIComponent(key + '-ev')}.json`, last = n => `?orderBy=${encodeURIComponent('"$key"')}&limitToLast=${n}`;
    const req = (q, o) => fetch(u + q, o).then(r => { if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'invalid_argument' : 'unavailable', 'feed request failed ' + r.status); return r.json(); });
    const watch = onChange => watchVisible(u + last(1), onChange);
    return {
      push: ev => req('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ev) }).then(r => (r && typeof r.name === 'string' ? r.name : null)), // the new id
      recent: (limit = 30) => req(last(Math.max(1, Math.min(100, limit | 0)))).then(d => (d && typeof d === 'object' ? d : {})), // { id: event }, unordered
      before: (id, limit = 30) => req(last(Math.max(1, Math.min(100, limit | 0))) + '&endAt=' + encodeURIComponent(JSON.stringify(String(id)))).then(d => (d && typeof d === 'object' ? d : {})), // the page that ends at id (id itself included): older history
      watch,
    };
  }
  // Roads, a third sibling: logs/<key>-rd/<roadId> = { name, l, st, at, by, note, hood, lon, lat, pins: { <photoId>: metres } }
  // (js/roads.js packs l). all reads the whole node; watch streams it, so onChange() fires when any device changes a road, and
  // the app reads all again. Anyone with the link can write it: app.js checks every field it reads.
  function roads(key) {
    const at = (...p) => `${base}/logs/${[key + '-rd', ...p].map(encodeURIComponent).join('/')}.json`;
    const req = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'invalid_argument' : 'unavailable', 'roads request failed ' + r.status); return r; });
    const put = (u, rec) => req(u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) }).then(() => {});
    const del = u => req(u, { method: 'DELETE' }).then(() => {});
    const watch = onChange => watchVisible(at(), onChange);
    return {
      key,
      all: () => req(at()).then(r => r.json()).then(d => (d && typeof d === 'object' ? d : {})),
      put: (id, rec) => put(at(id), rec), // the whole record: a new road's first save
      patch: (id, fields) => req(at(id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) }).then(() => {}), // only these fields (a null removes one), so a pin another phone just wrote stays
      del: id => del(at(id)),
      pin: (id, photoId, m) => m === null ? del(at(id, 'pins', photoId)) : put(at(id, 'pins', photoId), m), // null removes that pin
      watch,
    };
  }
  // Recently deleted, a fourth sibling (js/trash.js): logs/<key>-tr/s/<spotId> = { spot, at, by? } is a deleted spot, whole, and
  // logs/<key>-tr/p/<owner>/<photoId> = { at, by? } a deleted photo, whose bytes stay where they are (-ph, -pt, -po) until it goes
  // for good. Beside the log, not in it: a phone on older code saves the log whole with only the parts it knows, which would drop a
  // part of the record it has never heard of, and it never touches this. Every write names one entry, so two phones never overwrite
  // each other's. all reads the whole node once; alive(id) reads one spot of the log itself (null when it is not live there).
  function trash(key) {
    const at = (...p) => `${base}/logs/${[key + '-tr', ...p].map(encodeURIComponent).join('/')}.json`;
    const req = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'invalid_argument' : 'unavailable', 'trash request failed ' + r.status); return r; });
    const put = (u, rec) => req(u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) }).then(() => {});
    const del = u => req(u, { method: 'DELETE' }).then(() => {});
    return {
      key,
      all: () => req(at()).then(r => r.json()).then(d => (d && typeof d === 'object' ? d : {})),
      put: (id, rec) => put(at('s', id), rec),
      del: id => del(at('s', id)),
      one: id => req(at('s', id)).then(r => r.json()), // null once restored or gone
      putPhoto: (owner, id, rec) => put(at('p', owner, id), rec),
      delPhoto: (owner, id) => del(at('p', owner, id)),
      photo: (owner, id) => req(at('p', owner, id)).then(r => r.json()), // null once restored or gone
      alive: id => req(`${base}/logs/${encodeURIComponent(key)}/spots/${encodeURIComponent(id)}.json`).then(r => r.json()),
    };
  }
  // Phone notifications, a fifth sibling: logs/<key>-pu/<device id> = { sub, who, at }, one child per device that turned them on
  // (js/push.js). Anyone with the link can write it: push.js checks every record before using it.
  function push(key) {
    const at = (...p) => `${base}/logs/${[key + '-pu', ...p].map(encodeURIComponent).join('/')}.json`;
    const req = (u, o) => fetch(u, o).then(r => { if (!r.ok) throw err(r.status === 401 || r.status === 403 ? 'invalid_argument' : 'unavailable', 'push request failed ' + r.status); return r; });
    const dev = id => (typeof id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(id) ? Promise.resolve(id) : Promise.reject(err('invalid_argument', 'bad device id')));
    return {
      list: () => req(at()).then(r => r.json()).then(d => (d && typeof d === 'object' ? d : {})), // { <device id>: record }
      put: (id, rec) => dev(id).then(id => req(at(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) })).then(() => {}),
      del: id => dev(id).then(id => req(at(id), { method: 'DELETE', keepalive: true })).then(() => {}), // (keepalive: a device leaving the log deletes its record as the page goes)
    };
  }
  return { ready, connect, url, photos, events, roads, trash, push, record, same, changes, lay, named: k => KEY.test(k) };
})();
