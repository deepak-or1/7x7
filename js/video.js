// Videos on spots, sections and places (hosted site only): everything about a video file that is not on screen. A video is far too
// big for the log's database, so the file goes to the video helper (helper/video-helper.js, a Cloudflare Worker in front of an R2
// bucket) and the log keeps a photo record of its still frame with a mark v: { dur, type, size } (js/photos.js shows it). The file's
// address is made from three things only: this log's video code, the photo's owner and the photo's own id. Nothing stored in a
// record is ever part of an address, since anyone holding the log's link can write records. Two values are worked out once on this
// device from the log's secret key, which never leaves it: the write key (SHA-256 of "sbs-video-w:" + key), sent only in a header
// when uploading, deleting or asking about the log, and the video code (SHA-256 of "sbs-video:" + write key), which names the log
// in every address. So an address that leaks lets its holder watch that video and change nothing. None of the three is ever
// logged or shown.
// Nothing runs at load: the helper is asked (check) only when a photo hero is shown, the picker opens, or Settings is open.
// init({ key, toast }) from app.js beside Photos.init (the shared log only); state(), check(), onChange(fn); url(owner, id) → Promise
// of the address ('' when videos are off), urlNow(owner, id) the same at once once worked out ('' before); is(file), typeOf(file);
// meta(file) → where and when ({ lat, lon, day, t: capture time in ms, dur }) from the file's own boxes; still(file) → one frame as a canvas; upload(owner, id, file, onProgress);
// remove(owner, id); usage() → { used, room } in bytes, or null; line() and wire(root): the Settings lines; room: the words and sums of
// the Storage bars, the photos' too (js/app.js photoLine).
window.Video = (() => {
  const MAX = 50 * 1024 * 1024, PREVIEW = 6; // the helper's limit for one video; the hero's silent loop plays this many seconds
  const MOOV_MAX = 8 * 1024 * 1024, TOP = 32, BOXES = 512; // a moov past this is given up; boxes read at the top level, and inside any one box (the nesting is fixed: moov > udta > meta > ilst > item > data, never followed further)
  const STILL_MS = 10000, ASK_MS = 8000, AGAIN = 60000, STALL = 60000, EDGE = 2560; // a still gives up after this; the helper's answer is waited for this long; a helper that did not answer is asked again after a minute; a still's longest edge
  const TYPES = ['video/mp4', 'video/quicktime', 'video/webm'], NAME = /^[A-Za-z0-9_-]{1,64}$/, EXT = /\.(mp4|m4v|mov|webm)$/i;
  let key = null, toast = () => {}, st = 'unknown', downAt = 0, asked = null, use = null, code = '', wkey = '', codeP = null, noCrypto = false, baseV = null;
  const names = new Map(), subs = new Set(); // names: an owner or id that the helper would refuse → its stand-in

  // ---------- where the helper is ----------
  // SYNC_CONFIG.videoURL; on a local preview only, ?video=<address> overrides it (tests point it at tools/video-dev.js). An https
  // address, or plain http to this machine on a local preview; anything else means videos are off.
  const local = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  function base() {
    if (baseV !== null) return baseV;
    let u = (window.SYNC_CONFIG && window.SYNC_CONFIG.videoURL) || '';
    let asked = false;
    if (local()) { try { const q = new URLSearchParams(location.search).get('video'); if (q) { u = q; asked = true; } } catch (e) {} }
    baseV = '';
    try { const x = new URL(String(u)), here = /^(localhost|127\.0\.0\.1)$/.test(x.hostname); if (!x.username && !x.password && !x.search && !x.hash && (asked ? here && (x.protocol === 'http:' || x.protocol === 'https:') : x.protocol === 'https:')) baseV = x.origin + x.pathname.replace(/\/+$/, ''); } catch (e) {} // an address from the query is only ever this machine: a crafted link cannot send the code or an upload elsewhere
    return baseV;
  }
  function init(o) { // a new key (tests, another log) starts over
    if (o.toast) toast = o.toast;
    if ('key' in o && o.key !== key) { key = typeof o.key === 'string' && o.key ? o.key : null; code = ''; wkey = ''; codeP = null; asked = null; use = null; st = 'unknown'; downAt = 0; names.clear(); }
  }

  // ---------- the video code and names ----------
  const sha = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''));
  function codeOf() { // once per key; no crypto (an http page that is not this machine): videos are off
    if (!key) return Promise.resolve('');
    if (!codeP) { const k = key; codeP = Promise.resolve().then(() => sha('sbs-video-w:' + k)).then(w => sha('sbs-video:' + w).then(c => { if (key === k) { wkey = w; code = c; } return c; })).catch(() => { noCrypto = true; return ''; }); }
    return codeP;
  }
  // an owner (app.js ownerKey: anything but . $ # [ ] /) or a photo id (js/photos.js newId, or anything a record's writer chose) as
  // the helper takes it: itself when it fits, else 'x' + 40 hex of its SHA-256, the same on every device
  const nameNow = s => NAME.test(s) ? s : names.get(s) || '';
  const nameOf = s => NAME.test(s) ? Promise.resolve(s) : names.has(s) ? Promise.resolve(names.get(s)) : sha(s).then(h => { const n = 'x' + h.slice(0, 40); names.set(s, n); return n; });
  async function url(owner, id) {
    if (state() === 'off') return '';
    try { const [c, o, i] = await Promise.all([codeOf(), nameOf(String(owner)), nameOf(String(id))]); return c && base() ? base() + '/' + c + '/' + o + '/' + i : ''; } catch (e) { return ''; }
  }
  function urlNow(owner, id) { const o = nameNow(String(owner)), i = nameNow(String(id)); return state() !== 'off' && code && o && i ? base() + '/' + code + '/' + o + '/' + i : ''; }

  // ---------- state: 'off' | 'unknown' | 'on' | 'no' (not let in yet) | 'down' (no answer) ----------
  const state = () => !base() || !key || noCrypto ? 'off' : st;
  function set(s) { if (s === 'down') downAt = Date.now(); if (s === st) return; st = s; subs.forEach(fn => { try { fn(s); } catch (e) { console.warn('video hook failed', e); } }); }
  function check() { // asks once a session (a 'down' again after a minute); never at load
    if (state() === 'off') return Promise.resolve('off');
    if (st === 'on' || st === 'no' || (st === 'down' && Date.now() - downAt < AGAIN)) { if (st === 'on') retryUndone(); return Promise.resolve(st); } // (each time Settings opens: deletes that failed earlier this session are tried again)
    return ask();
  }
  function ask() { // one request, shared by everyone who asks meanwhile; its answer also says how much room there is, kept in use for usage()
    if (asked) return asked;
    const k = key, was = st; let got = null;
    asked = codeOf().then(c => {
      if (!c) return 'off';
      const ac = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ac && ac.abort(), ASK_MS);
      return fetch(base() + '/' + c, { cache: 'no-store', credentials: 'omit', headers: { 'X-Video-Key': wkey }, signal: ac ? ac.signal : undefined })
        .then(r => r.ok ? r.json().then(j => { if (!j || j.ok !== true) return 'down'; if ([j.used, j.room].every(n => Number.isFinite(n) && n >= 0) && j.used + j.room > 0) got = { used: j.used, room: j.room }; return 'on'; }, () => 'down') : r.status === 403 ? 'no' : 'down', () => 'down')
        .finally(() => clearTimeout(t));
    }).then(s => { if (key !== k) return state(); asked = null; use = { at: Date.now(), v: got }; if (s !== 'off' && !(s === 'down' && was === 'on')) set(s); if (s === 'on') retryUndone(); return state(); }); // (only usage() asks when videos are on already: one answer missed there does not turn them off)
    return asked;
  }
  // this log's bytes and the bytes still free, null when videos are off, not let in or silent. check()'s own answer when it is under a
  // minute old, else asked again (each request costs the helper one listing)
  function usage() {
    return check().then(s => s !== 'on' ? null : use && Date.now() - use.at < AGAIN ? use.v : ask().then(() => use && use.v));
  }
  const onChange = fn => { subs.add(fn); return () => subs.delete(fn); };

  // ---------- the file: is it a video, and which of the helper's types ----------
  const is = f => !!f && typeof f === 'object' && (typeof f.type === 'string' && f.type ? /^video\//i.test(f.type) : EXT.test(String(f.name || '')));
  function typeOf(f) {
    if (!is(f)) return '';
    const t = String(f.type || '').toLowerCase().split(';')[0].trim(), x = (EXT.exec(String(f.name || '')) || [])[1];
    if (t === 'video/mp4' || t === 'video/x-m4v' || (!t && /^(mp4|m4v)$/i.test(x || ''))) return 'video/mp4';
    if (t === 'video/quicktime' || (!t && /^mov$/i.test(x || ''))) return 'video/quicktime';
    if (t === 'video/webm' || (!t && /^webm$/i.test(x || ''))) return 'video/webm';
    return '';
  }

  // ---------- where and when, from the file's own boxes (MP4 and MOV), never the media ----------
  // The top-level boxes are walked by their headers alone (16 bytes each, 32- and 64-bit sizes), so a phone video's moov after a
  // large mdat costs two small reads; only moov is read whole (up to 8 MB). Inside it: mvhd (creation time, duration), udta's ©xyz
  // (ISO 6709 text) and meta's keys + ilst (Apple's location and creation date; meta in moov or in udta, QuickTime's form without
  // a version word or the MP4 form with one). Any box that does not add up (a size under its header, past its parent, 0 inside
  // moov), too many boxes or too deep is a malformed file: null, never a throw. An unknown file type is null too.
  const TOPS = ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot', 'uuid', 'meta'];
  const fourcc = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  const bad = () => { throw new RangeError('malformed'); };
  const pad = n => String(n).padStart(2, '0');
  const okDay = s => typeof s === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && !isNaN(new Date(s + 'T12:00:00')) && new Date(s + 'T12:00:00').getDate() === +s.slice(8) ? s : undefined;
  const okLL = (lat, lon) => typeof lat === 'number' && typeof lon === 'number' && isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0); // the photos' rule
  // When a preview fails, require a video track and media bytes before accepting the original without a frame.
  async function meta(file, verifyVideo = false) {
    try {
      if (!file || typeof file.slice !== 'function' || !(file.size >= 16)) return null;
      const size = file.size; let moov = null, media = false;
      for (let p = 0, k = 0; p + 8 <= size; k++) {
        if (k >= TOP) return null;
        const h = new DataView(await file.slice(p, Math.min(size, p + 16)).arrayBuffer()); if (h.byteLength < 8) return null;
        const ty = fourcc(h, 4); let n = h.getUint32(0), hd = 8;
        if (!k && !TOPS.includes(ty)) return null; // not an MP4 or a MOV
        if (!/^[\x20-\x7e©]{4}$/.test(ty)) return null;
        if (n === 1) { if (h.byteLength < 16) return null; n = Number(h.getBigUint64(8)); hd = 16; } else if (n === 0) n = size - p; // 0: the box runs to the end of the file
        if (!Number.isSafeInteger(n) || n < hd) return null;
        if (ty === 'moov') { if (n > MOOV_MAX || p + n > size) return null; moov = new DataView(await file.slice(p + hd, p + n).arrayBuffer()); if (moov.byteLength !== n - hd) return null; if (!verifyVideo) break; }
        if (p + n > size) return null;
        if (ty === 'mdat' && n > hd) media = true;
        p += n;
      }
      if (!moov || (verifyVideo && !media)) return null;
      const info = inMoov(moov);
      return !verifyVideo || (info.dur > 0 && videoTrack(moov)) ? info : null;
    } catch (e) { return null; }
  }
  // the boxes between s and e of v: fn(type, start of the body, end); a few trailing bytes under a box header (QuickTime's 32-bit
  // zero at the end of udta) end the list
  function boxes(v, s, e, fn) {
    for (let p = s, k = 0; e - p >= 8; k++) {
      if (k >= BOXES) bad();
      let n = v.getUint32(p), hd = 8;
      if (n === 1) { if (p + 16 > e) bad(); n = Number(v.getBigUint64(p + 8)); hd = 16; } else if (n === 0) bad();
      if (!Number.isSafeInteger(n) || n < hd || p + n > e) bad();
      fn(fourcc(v, p + 4), p + hd, p + n, v.getUint32(p + 4)); p += n;
    }
  }
  function videoTrack(v) {
    let found = false;
    boxes(v, 0, v.byteLength, (ty, s, e) => {
      if (ty !== 'trak' || found) return;
      boxes(v, s, e, (kind, a, b) => {
        if (kind !== 'mdia') return;
        boxes(v, a, b, (name, start, end) => {
          if (name === 'hdlr' && start + 12 <= end && fourcc(v, start + 8) === 'vide') found = true;
        });
      });
    });
    return found;
  }
  function inMoov(v) {
    const out = {}; let cdate = '', iso = '', made = 0;
    const text = (s, e) => new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + s, Math.max(0, Math.min(e - s, 200))));
    const metaBox = (s, e) => { // QuickTime's form starts with hdlr's own header; the MP4 form has a version word first
      const at = e - s >= 8 && fourcc(v, s + 4) === 'hdlr' ? s : s + 4; if (at > e) bad();
      let keys = null, ilst = null;
      boxes(v, at, e, (ty, a, b) => { if (ty === 'keys') keys = [a, b]; else if (ty === 'ilst') ilst = [a, b]; });
      const kn = []; // keys' names, 1-based in ilst
      if (keys) { const [a, b] = keys; if (a + 8 > b) bad(); const n = Math.min(v.getUint32(a + 4), BOXES); for (let p = a + 8, i = 0; i < n; i++) { if (p + 8 > b) bad(); const sz = v.getUint32(p); if (sz < 8 || p + sz > b) bad(); kn.push(text(p + 8, p + sz)); p += sz; } }
      if (ilst) boxes(v, ilst[0], ilst[1], (ty, a, b, i) => { // an item's type is its key's number (or, iTunes style, ©xyz itself)
        const name = ty === '©xyz' ? 'xyz' : i >= 1 && i <= kn.length ? kn[i - 1] : ''; if (!name) return;
        boxes(v, a, b, (dt, c, d) => {
          if (dt !== 'data' || c + 8 > d) return; const val = text(c + 8, d);
          if (name === 'com.apple.quicktime.location.ISO6709' || name === 'xyz') iso = iso || val; else if (name === 'com.apple.quicktime.creationdate') cdate = cdate || val;
        });
      });
    };
    boxes(v, 0, v.byteLength, (ty, s, e) => {
      if (ty === 'mvhd') {
        const ver = v.getUint8(s); let ts, du;
        if (ver === 1) { if (s + 32 > e) bad(); made = Number(v.getBigUint64(s + 4)); ts = v.getUint32(s + 20); du = Number(v.getBigUint64(s + 24)); }
        else { if (s + 20 > e) bad(); made = v.getUint32(s + 4); ts = v.getUint32(s + 12); du = v.getUint32(s + 16); if (du === 0xFFFFFFFF) du = 0; }
        const d = ts ? du / ts : 0; if (isFinite(d) && d > 0) out.dur = Math.round(d * 10) / 10;
      } else if (ty === 'udta') boxes(v, s, e, (u, a, b) => {
        if (u === '©xyz') { if (a + 4 > b) bad(); const n = v.getUint16(a); iso = iso || text(a + 4, n ? Math.min(b, a + 4 + n) : b); }
        else if (u === 'meta') metaBox(a, b);
      });
      else if (ty === 'meta') metaBox(s, e);
    });
    const ll = iso6709(iso); if (ll) { out.lat = ll[0]; out.lon = ll[1]; }
    const m = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::(\d\d))?/.exec(cdate); // its own local day and clock time, as written with its zone
    let day = m ? okDay(m[1]) : undefined, t = 0;
    if (day) { const d = new Date(+m[1].slice(0, 4), +m[1].slice(5, 7) - 1, +m[1].slice(8), +m[2], +m[3], +(m[4] || 0)); if (!isNaN(d)) t = d.getTime(); } // the clock time read as this device's, the way a photo's EXIF time is, so the two sort together
    if (!day && made > 0) { const d = new Date((made - 2082844800) * 1000); if (!isNaN(d)) { day = okDay(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())); if (day) t = d.getTime(); } } // seconds since 1904, UTC, as the local day
    if (day) out.day = day; if (t > 0) out.t = t;
    return out;
  }
  // '+37.8029-122.4484+012.000/' (degrees), or degrees and minutes, or degrees, minutes and seconds, by the count of whole digits
  function iso6709(s) {
    const m = /^\s*([+-])(\d+)(\.\d+)?([+-])(\d+)(\.\d+)?/.exec(s || ''); if (!m) return null;
    const part = (sg, w, f, dd) => { const n = w.length, x = f || ''; let r = NaN; if (n <= dd) r = +(w + x); else if (n === dd + 2) r = +w.slice(0, dd) + +(w.slice(dd) + x) / 60; else if (n === dd + 4) r = +w.slice(0, dd) + +w.slice(dd, dd + 2) / 60 + +(w.slice(dd + 2) + x) / 3600; return sg === '-' ? -r : r; };
    const lat = part(m[1], m[2], m[3], 2), lon = part(m[4], m[5], m[6], 3);
    return okLL(lat, lon) ? [lat, lon] : null;
  }

  // ---------- one frame: an off-page muted video, seeked to the smaller of 0.5 s and a third of its length, drawn ----------
  // A recording with no length in its header (a browser's own WebM) is first seeked far past its end, which makes the length known.
  function still(file) {
    return new Promise((res, rej) => {
      let u = '', v = null, done = false, step = 0, dur = 0, t = 0;
      const end = (err, out) => {
        if (done) return; done = true; clearTimeout(t);
        if (v) { v.onloadedmetadata = v.onloadeddata = v.onseeked = v.oncanplay = v.onerror = null; v.removeAttribute('src'); try { v.load(); } catch (e) {} v = null; }
        if (u) URL.revokeObjectURL(u); if (err) rej(err); else res(out);
      };
      try {
        u = URL.createObjectURL(file); v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        const fail = () => end(new Error('the video could not be read'));
        const capture = () => {
          if (done) return;
          try {
            const W = v.videoWidth, H = v.videoHeight; if (!W || !H || v.readyState < 2) { fail(); return; }
            const s = Math.min(1, EDGE / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s)), c = document.createElement('canvas'); c.width = w; c.height = h;
            const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(v, 0, 0, w, h);
            end(null, { canvas: c, w, h, dur: Math.round(dur * 10) / 10 });
          } catch (err) { end(err); }
        };
        const seek = () => {
          dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
          step = 3;
          try { v.currentTime = Math.min(0.5, dur / 3); } catch (err) { capture(); }
        };
        v.onerror = fail;
        // On a phone preload can stop at metadata. Request a frame then, without waiting for loadeddata.
        v.onloadedmetadata = () => { if (!step && isFinite(v.duration) && v.duration > 0) seek(); };
        v.onloadeddata = () => {
          if (step) return;
          if (isFinite(v.duration) && v.duration > 0) { seek(); return; }
          step = 2;
          try { v.currentTime = 1e9; } catch (err) { capture(); }
        };
        v.onseeked = () => { if (step === 2) seek(); else if (step === 3 && v.readyState >= 2) capture(); };
        v.oncanplay = () => { if (step === 3 && !v.seeking) capture(); };
        t = setTimeout(capture, STILL_MS); // use an available frame even if seeked never arrived
        v.src = u;
      } catch (e) { end(e instanceof Error ? e : new Error('the video could not be read')); }
    });
  }

  // ---------- upload and delete: one upload at a time across the app ----------
  let line = Promise.resolve();
  const why = r => Object.assign(new Error(r), { reason: r });
  function upload(owner, id, file, onProgress) {
    if (!file || !(file.size > 0)) return Promise.reject(why('failed'));
    if (file.size > MAX) return Promise.reject(why('big'));
    const type = typeOf(file); if (!type) return Promise.reject(why('type'));
    const run = () => url(owner, id).then(u => new Promise((res, rej) => {
      if (!u) { rej(why('failed')); return; }
      const x = new XMLHttpRequest(), tell = p => { if (typeof onProgress === 'function') { try { onProgress(Math.max(0, Math.min(1, p))); } catch (e) {} } };
      let stall = 0; const alive = () => { clearTimeout(stall); stall = setTimeout(() => x.abort(), STALL); }; // nothing sent for a minute: given up, so the uploads waiting behind it are not held for good
      x.open('PUT', u); x.setRequestHeader('Content-Type', type); x.setRequestHeader('X-Video-Key', wkey);
      x.upload.onprogress = ev => { alive(); if (ev.lengthComputable && ev.total) tell(ev.loaded / ev.total); };
      x.onload = () => { clearTimeout(stall); if (x.status === 201) { tell(1); use = null; res(); return; } if (x.status === 403) set('no'); if (x.status === 409) remove(owner, id); rej(why(x.status === 429 ? 'daily' : x.status === 507 ? 'full' : x.status === 403 ? 'no' : x.status === 413 ? 'big' : x.status === 415 ? 'type' : 'failed')); };
      // no answer at all (the connection dropped, the phone slept, the stall above): the helper may have stored the file before the
      // answer was lost, so it is asked to drop it. The same after "already there" (409): the id was made for this upload alone, so
      // what is there is this upload's own earlier copy, stored when a browser sent the request a second time by itself after a
      // dropped connection. After any other answer nothing was stored
      x.onerror = x.onabort = x.ontimeout = () => { clearTimeout(stall); remove(owner, id); rej(why('failed')); };
      alive(); x.send(file);
    }));
    const p = line.then(run, run); line = p.catch(() => {});
    return p;
  }
  // A delete that fails (offline, the helper down) is remembered on this device and tried again the next time the helper answers:
  // otherwise the file would stay in the bucket with no record, counted against the log's room. UNDONE holds [the start of the
  // code, owner, id] for at most UNDONE_N of them; past that, or on another device, a leftover file can only be cleared in
  // Cloudflare's dashboard.
  const UNDONE = 'sbs-video-undone', UNDONE_N = 200;
  const undone = () => { try { const l = JSON.parse(localStorage.getItem(UNDONE) || '[]'); return Array.isArray(l) ? l.filter(x => Array.isArray(x) && x.length === 3 && x.every(s => typeof s === 'string' && s.length <= 200)).slice(-UNDONE_N) : []; } catch (e) { return []; } };
  const keep = l => { try { if (l.length) localStorage.setItem(UNDONE, JSON.stringify(l.slice(-UNDONE_N))); else localStorage.removeItem(UNDONE); } catch (e) {} };
  const del = (owner, id) => url(owner, id).then(u => { if (!u || !wkey) throw new Error('no address'); return fetch(u, { method: 'DELETE', credentials: 'omit', headers: { 'X-Video-Key': wkey } }); }).then(r => { if (!r.ok && r.status !== 404) throw new Error('delete answered ' + r.status); });
  function remove(owner, id) {
    const s = state(); if (s === 'off' || s === 'no') return Promise.resolve();
    owner = String(owner); id = String(id);
    return del(owner, id).then(() => { use = null; }).catch(err => { console.warn('video file not deleted yet', err && err.message); if (code) { const l = undone().filter(x => !(x[1] === owner && x[2] === id)); l.push([code.slice(0, 12), owner, id]); keep(l); } });
  }
  let retrying = false;
  function retryUndone() { // this log's remembered deletes, one after another; what fails again stays remembered
    if (retrying || !code) return; const mine = undone().filter(x => x[0] === code.slice(0, 12)); if (!mine.length) return;
    retrying = true; const c = code;
    mine.reduce((p, x) => p.then(() => del(x[1], x[2]).then(() => { if (code === c) keep(undone().filter(y => !(y[0] === x[0] && y[1] === x[1] && y[2] === x[2]))); }, () => {})), Promise.resolve()).then(() => { retrying = false; });
  }

  // ---------- Storage in Settings: the sums and the words, no page needed (tools/storage-test.cjs) ----------
  const MB = 1024 ** 2, GB = 1024 ** 3, ONE_MAX = 10 * MB; // ONE_MAX: the most the database takes in one item, so a size past it is not one
  // the share taken, as a percentage: whole numbers, 'under 1%' for anything short of one, and 100% only when it is full
  const share = f => !(f > 0) ? '0%' : f < .01 ? 'under 1%' : f >= 1 ? '100%' : Math.min(99, Math.round(f * 100)) + '%';
  const bytes = b => b > 0 && b < MB ? 'under 1 MB' : Math.round(b / MB) < 1024 ? Math.round(b / MB) + ' MB' : (b / GB).toFixed(1) + ' GB';
  // ids: { owner: { id: true } } as listed, sizes: { owner: { id: bytes } } as read (anyone with the link writes it) → the sum of the
  // sizes known, how many, the ids with none (miss) and the sizes whose photo is gone (stale), both as [owner, id]
  function tally(ids, sizes) {
    const out = { sum: 0, known: 0, miss: [], stale: [] }, own = (o, k) => !!o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined;
    for (const o of Object.keys(ids)) for (const id of Object.keys(ids[o])) { const n = own(own(sizes, o), id); if (Number.isFinite(n) && n > 0 && n <= ONE_MAX) { out.sum += n; out.known++; } else out.miss.push([o, id]); }
    for (const o of Object.keys(sizes || {})) { const l = sizes[o]; if (l && typeof l === 'object') for (const id of Object.keys(l)) if (l[id] != null && !own(own(ids, o), id)) out.stale.push([o, id]); }
    return out;
  }
  const estimate = (sum, known, missing) => known ? { bytes: Math.round(sum + missing * sum / known), about: missing > 0 } : null; // the ones not known count as the average of those that are
  const whole = all => (all < GB ? bytes(all) : (all / GB).toFixed(1).replace(/\.0$/, '') + ' GB'); // what it is measured against: '5 GB', '4.5 GB'
  const photosSay = (b, about, all) => `${about && b >= MB ? 'about ' : ''}${bytes(b)} of ${whole(all)} · ${share(b / all)}`; // 'about 105 MB of 1 GB · 10%'
  function videoSay(u) { // '<b>1.2</b> of 5 GB of video · 24%'; under a gigabyte in MB
    const all = u.used + u.room, n = bytes(u.used);
    return `<b>${!u.used ? '0' : all >= GB ? n.replace(/ GB$/, '') : n}</b> of ${whole(all)} of video · ${share(u.used / all)}`;
  }
  function fill(bar, f, label) { // a bar's filled part, and what it says to a screen reader
    const i = bar.firstElementChild; i.style.width = Math.min(100, Math.max(0, f * 100)).toFixed(1) + '%'; i.classList.toggle('some', f > 0);
    i.setAttribute('role', 'img'); i.setAttribute('aria-label', label);
  }

  // ---------- Settings: the video bar and one quiet line under it, only with a helper address on the shared log ----------
  const settingsLine = () => base() && key ? '<div class="st-part" data-vd-use hidden><div class="bar st-bar"><i></i></div><p class="st-line"></p></div><p class="vd-set" data-vd-set hidden></p>' : '';
  function wire(root) {
    const el = root && root.querySelector('[data-vd-set]'); if (!el) return;
    const bar = root.querySelector('[data-vd-use]');
    if (bar) usage().then(u => { // the same request as check() below
      if (!u || !bar.isConnected) return; const say = videoSay(u), p = bar.querySelector('.st-line');
      p.innerHTML = say; fill(bar.querySelector('.st-bar'), u.used / (u.used + u.room), 'Video: ' + p.textContent); bar.hidden = false;
    });
    check().then(s => {
      if (!el.isConnected || s === 'off' || s === 'unknown') return;
      el.textContent = s === 'on' ? 'Videos: on for this log. Original files may include location data. Anyone with a video link can watch it.' : s === 'no' ? 'Videos: not set up for this log yet' : 'Videos: the video storage did not answer';
      if (s === 'no') { // the code is copied, never shown: the helper's owner pastes it into its ALLOW list
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'vd-copy', textContent: 'Copy video code' }); el.appendChild(b);
        b.addEventListener('click', () => { const c = code; if (!c || !navigator.clipboard) { toast('Could not copy', 2600); return; } navigator.clipboard.writeText(c).then(() => toast('Copied'), () => toast('Could not copy', 2600)); });
      }
      el.hidden = false;
    });
  }

  return { MAX, PREVIEW, TYPES, init, state, check, usage, onChange, url, urlNow, is, typeOf, meta, still, upload, remove, line: settingsLine, wire, room: { share, bytes, tally, estimate, photosSay, videoSay, fill } };
})();
