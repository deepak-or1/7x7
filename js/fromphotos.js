// From your photos: pick many photos at once and get the places in them that are not in the log yet. The entry is a row in the
// add-a-spot form; the review list is a panel view ('photos'). Everything is read on this device: only the head of each file (EXIF:
// where and when it was taken), never the image, until a place is added; thumbnails are made for the rows on screen and let go when
// they leave. Photos with a position are grouped into outings (the same day, within 150 m, chained). Each outing is matched, in this
// order, to a spot in the log (80 m, or the same name within 150 m: app.js's rule for one spot), a guide pin (80 m), or the place
// search's reverse lookup (js/places.js: only the position goes out, to about 11 m; one request an outing, and only for the outings
// whose cards come near the view while the list is shown; one a second, given up quietly on failure).
// Add saves the spot through app.js's commitSpot and its photos through js/photos.js add(), so the size limits, the per-spot cap and
// the upload are the app's own. The batch lives in memory until the page is reloaded; nothing about the picked photos is stored.
// Everything shown is escaped: names come from the log, the guide or the lookup; file names and EXIF text are never shown.
// Videos (js/video.js) come along like photos: where and when from the file's own boxes (Video.meta: a few small reads, never the
// media), a still frame for the thumbnail made one at a time and only for rows near the view, and onto the spot through the same
// add(), which uploads the file when video storage is on for this log and otherwise adds the still as a picture.
// Roads (js/roads.js, on the shared log only): each outing card also offers the roads it may have been taken on, nearest first: the
// roads in the log whose line passes within 150 m of its middle (Roads.snap, nothing asked), and the named roads within 150 m
// (Roads.nearby, map tiles: asked once a card, when it comes near the view, two at a time). Its photos go onto the road through the
// same add(), so app.js pins each one where it was taken (photoAdded -> pinNew); a road not in the log is added first (app.js addRoad,
// explored on the outing's day). Only the position goes out, to the map tiles' server, as for the street map.
// A place the lookup did not offer: the field under "Not this place" finds it. Text typed there is searched for near the outing (the
// place search, js/places.js: the text and the outing's position go out, as for the app's own search), and an Apple or Google Maps
// link pasted there is read for its place (js/link.js: a short link through the link helper; the link itself never goes to the place
// search, only a name or a street address it gave, when it gave no position). A row picked
// names the outing and puts its spot at that place's own position; Use still keeps the text as a name, at the middle of the outing.
// app.js calls row() (the form), view(v) (render), away() (setHead), bar(id) and stars(id) (a spot's page) and placed(xy) (a map tap).
// init({ state, panel, stage, map, sheet, go, render, persist, beforeWrite, needsName, toast, setHead, esc, niceDate, today, isPhone,
// commitSpot, removeSpot, stopPlacing, locate, onMap, ownerKey, KINDS, GUIDE, VERDICT, nameKey, metres, okLL, SAME_M, photosOn, photoOpts,
// addedSpot, addedPhotos, askStars, unrated, starIt (none of the five with ?add=old), roadsOn, roads, addRoad, savedRoad, areaOf, boxOf, roadNameKey, ROAD_NEAR, roadIcon(row): a road row's icon, its route shield when it has one })
window.FromPhotos = (() => {
  const VIEW = 'photos', HEAD = 131072, NEAR = 80, CHAIN = 150, ALTS = 250, ALTN = 5, GAP = 1100, TH = 192, POOL = 4, THMAX = 160;
  const RD_NEAR = 150, RD_N = 3, RD_POOL = 2, ROAD_CAP = 24; // roads: within 150 m of the outing's middle, three at most, two lookups at a time; ROAD_CAP: a road's photos (js/photos.js capOf, which it does not export)
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z"/></svg>';
  const NOPIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11zM4 4l16 16"/></svg>';
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
  const HELP = 'On iPhone, tap Options at the top of the photo picker and turn on Location, then pick the photos again.';
  const TRI = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z"/></svg>'; // a video's play mark (js/photos.js's)
  let A = null, B = null, input = null, pinFor = null, io = null, seq = 0, hold = 0, held = null; // hold: uploads holding off the capture-date hook (held)
  const lanes = new Map(); // owner -> the upload running for it: one upload per spot at a time, so two never pass its cap together
  // B, the batch: { n files, k read, reading, ps: photos with a position on the map, noLoc, offMap, bad, cards, q: lookups waiting,
  // stop: lookups given up, looked: any lookup asked, sought: the field searched or read a link, fold: the in-log list open, scroll, at: the spot opened from the list, t0, t1 }
  // a photo: { f: File, i, lat, lon, t: capture time (ms, local), day 'YYYY-MM-DD' or '', o: EXIF orientation, th: [offset, length] of the
  // JPEG's own small thumbnail, or null; a video also v: true, dur: its length in seconds (0 until known); its t is Video.meta's
  // capture time, read as this device's clock time like a photo's, so the two sort together }. B also: nv videos picked, vNoLoc of them with no location.
  // A card (an outing): { id, ph, lat, lon (the middle), day, hood, state: 'looking' | 'new' |
  // 'log' | 'adding' | 'done' | 'skip', name, kind, src, plat, plon (the place's own position), where, spot (a spot in the log),
  // found (the lookup's places), open (Not this place), typed, sr (what the field found: findSoon), sid (the spot Add made), into, np (photos attached), nv (of them videos),
  // big / unread / vdown (videos left off: over 50 MB, not readable here, the video storage did not answer), vfail (videos whose upload
  // failed), up / prog (attaching; a video's upload 0..1), snap }
  const plural = (n, one, many) => n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many || one + 's');
  const words = (np, nv, sep) => [np || !nv ? plural(np, 'photo') : '', nv ? plural(nv, 'video') : ''].filter(Boolean).join(sep); // '4 photos · 1 video', '2 videos'
  const kinds = (ps, sep) => { const nv = ps.filter(p => p.v).length; return words(ps.length - nv, nv, sep); };
  const clock = d => { const t = Math.round(d), m = Math.floor(t / 60), h = Math.floor(m / 60); return (h ? h + ':' + pad(m % 60) : m) + ':' + pad(t % 60); }; // 0:14 (js/photos.js's)
  const isV = f => !!(window.Video && Video.is(f));
  const tooBig = p => !!p.v && p.f.size > Video.MAX; // js/photos.js refuses these: left off before Add, and the card says so
  const vOff = () => { const s = window.Video ? Video.state() : 'off'; return s === 'no' || s === 'off' ? 'pic' : s === 'down' ? 'down' : ''; }; // how videos will go on: as pictures (not set up), left off (no answer), or as videos ('on', or 'unknown': still asking)
  const own = (o, k) => o && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');
  const okDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s <= A.today();
  const dayName = s => { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)), o = { weekday: 'short', month: 'short', day: 'numeric' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleDateString('en-US', o); }; // 'Sat, Oct 24'
  const far = m => m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + ' m' : (m / 1000).toFixed(1) + ' km';
  const at = c => ({ lat: c.plat != null ? c.plat : c.lat, lon: c.plon != null ? c.plon : c.lon }); // where the spot goes: the place picked, else the middle of the outing
  const left = () => B ? B.cards.filter(c => c.state === 'new' || c.state === 'looking' || c.state === 'adding') : [];
  const inLog = () => B ? B.cards.filter(c => c.state === 'log') : [];
  const canPhoto = () => !!(window.Photos && A.photosOn());
  const visitsOf = sp => window.Lookback ? Lookback.visitsOf(sp) : typeof sp.at === 'string' ? [sp.at] : [];
  const snap = s => JSON.stringify(Object.keys(s).sort().filter(k => k !== '_xy' && s[k] != null).map(k => [k, s[k]])); // the spot as it was saved (as app.js's spotSnap)
  const noPhotos = () => A.state.store === 'local' ? 'this log is kept in this browser only' : !A.state.canWrite ? 'this log cannot be changed now' : 'photos are not available here';
  const shown = () => A.state.view === VIEW && !A.state.query && !A.state.quiz && !!A.panel.querySelector('.fp'); // the list is what the panel shows
  // a pin for an outing, only while the list's own pin drop is on: left any other way (the phone's Back, the quiz, a go()), it is dropped
  const pinOn = () => { if (pinFor && !(A.state.placing && A.state.view === VIEW && B && B.cards.includes(pinFor))) pinFor = null; return !!pinFor; };

  // ---------- EXIF: where and when, from the head of the file (the add-faster branch's GPS reader, beside js/photos.js takenOf) ----------
  // JPEG: the APP1 Exif segment; HEIC: its Exif item. Anything odd (a truncated file, an offset past the end) throws a RangeError out
  // of the DataView and is no position. img: the file starts like an image (a file that does not is skipped and counted)
  async function exifOf(file) {
    const v = new DataView(await file.slice(0, HEAD).arrayBuffer()), out = { img: false };
    if (v.byteLength < 12) return out;
    const b0 = v.getUint32(0), b8 = v.getUint32(8);
    if ((b0 >>> 8) === 0xFFD8FF) { out.img = true; try { jpegExif(v, out); } catch (e) {} return out; }
    if (v.getUint32(4) === 0x66747970) { // 'ftyp': HEIC, HEIF or AVIF by its brand
      out.img = /^(heic|heix|heim|heis|hevc|hevx|mif1|msf1|avif|avis)$/.test(String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)));
      if (out.img) { try { const x = await heicExif(file, v); if (x) tiff(x, 4 + x.getUint32(0), x.byteLength, out, false); } catch (e) {} }
      return out;
    }
    out.img = b0 === 0x89504E47 || (b0 >>> 8) === 0x474946 || (b0 === 0x52494646 && b8 === 0x57454250); // PNG, GIF, WebP: images with no EXIF read
    return out;
  }
  function jpegExif(v, out) {
    for (let p = 2; p + 4 <= v.byteLength;) {
      if (v.getUint8(p) !== 0xFF) return; const m = v.getUint8(p + 1);
      if (m === 0xFF) { p++; continue; } if (m === 0x01 || (m >= 0xD0 && m <= 0xD8)) { p += 2; continue; } if (m === 0xDA || m === 0xD9) return;
      const len = v.getUint16(p + 2);
      if (m === 0xE1 && len > 16 && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) return tiff(v, p + 10, Math.min(v.byteLength, p + 2 + len), out, true); // 'Exif\0\0'
      p += 2 + len;
    }
  }
  // the TIFF block at t (both byte orders): the orientation and the small thumbnail (IFD0, IFD1), DateTimeOriginal (the Exif IFD, else
  // IFD0's DateTime) and the GPS position (the GPS IFD). abs: offsets are file offsets (a JPEG), so the thumbnail can be cut from the file
  function tiff(v, t, end, out, abs) {
    const bo = v.getUint16(t); if (bo !== 0x4949 && bo !== 0x4D4D) return;
    const le = bo === 0x4949, lim = end - t, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
    if (u16(2) !== 42) return;
    const tag = (ifd, want) => { if (ifd < 8 || ifd + 2 > lim) return -1; const n = Math.min(u16(ifd), 400); for (let k = 0; k < n; k++) { const a = ifd + 2 + k * 12; if (a + 12 > lim) return -1; if (u16(a) === want) return a; } return -1; };
    const num = a => u16(a + 2) === 3 ? u16(a + 8) : u32(a + 8); // SHORT or LONG, inline
    // a real date only: EXIF's "no date" (0000:00:00), month 00 or 13, day 00 or 31 June are none, and the next date tag is read
    const when = a => { if (a < 0 || u16(a + 2) !== 2 || u32(a + 4) < 10) return null; const off = u32(a + 8); if (off + 10 > lim) return null; let s = ''; for (let k = 0; k < 19 && off + k < lim; k++) s += String.fromCharCode(v.getUint8(t + off + k)); const r = /^(\d{4}):(\d\d):(\d\d)(?: (\d\d):(\d\d):(\d\d))?/.exec(s); if (!r || +r[1] < 1900 || +r[2] < 1 || +r[2] > 12 || +r[3] < 1) return null; const d = new Date(+r[1], +r[2] - 1, +r[3], +(r[4] || 12), +(r[5] || 0), +(r[6] || 0)); return isNaN(d) || d.getMonth() !== +r[2] - 1 || d.getDate() !== +r[3] ? null : d; };
    const i0 = u32(4), o = tag(i0, 0x0112); if (o >= 0) out.o = u16(o + 8);
    const ex = tag(i0, 0x8769); let d = ex >= 0 ? when(tag(u32(ex + 8), 0x9003)) : null; if (!d) d = when(tag(i0, 0x0132));
    if (d) { out.t = d.getTime(); out.day = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    const gp = tag(i0, 0x8825);
    if (gp >= 0) {
      const g = u32(gp + 8); // the GPS IFD: three RATIONALs (degrees, minutes, seconds) for each of latitude and longitude, and their N/S, E/W
      const deg = k => { const a = tag(g, k); if (a < 0 || u16(a + 2) !== 5 || u32(a + 4) !== 3) return NaN; const off = u32(a + 8); if (off + 24 > lim) return NaN; let s = 0; for (let i = 0; i < 3; i++) { const dd = u32(off + i * 8 + 4); if (!dd) return i ? s : NaN; s += u32(off + i * 8) / dd / 60 ** i; } return s; };
      const ref = k => { const a = tag(g, k); return a < 0 ? '' : String.fromCharCode(v.getUint8(t + a + 8)); };
      let lat = deg(2), lon = deg(4); if (ref(1) === 'S') lat = -lat; if (ref(3) === 'W') lon = -lon;
      if (A.okLL(lat, lon)) { out.lat = lat; out.lon = lon; }
    }
    if (abs) { // IFD1, after IFD0: JPEGInterchangeFormat and its length, a small JPEG inside this segment
      const n0 = Math.min(u16(i0), 400), i1 = i0 + 2 + n0 * 12 + 4 <= lim ? u32(i0 + 2 + n0 * 12) : 0, a = tag(i1, 0x0201), b = tag(i1, 0x0202);
      if (a >= 0 && b >= 0) { const off = t + num(a), len = num(b); if (len > 100 && off + len <= t + lim && v.getUint16(off) === 0xFFD8) out.th = [off, len]; }
    }
  }
  async function heicExif(file, v) { // ISO BMFF: meta > iinf names the 'Exif' item, meta > iloc says where its bytes are
    const n64 = o => Number(v.getBigUint64(o)), int = (o, sz) => sz === 4 ? v.getUint32(o) : sz === 8 ? n64(o) : sz === 2 ? v.getUint16(o) : 0;
    const boxes = (s, e, fn) => { for (let p = s; p + 8 <= e;) { let n = v.getUint32(p), h = 8; if (n === 1) { n = n64(p + 8); h = 16; } else if (n === 0) n = e - p; if (n < h || p + n > e) return; fn(v.getUint32(p + 4), p + h, p + n); p += n; } };
    let meta = null, iinf = null, iloc = null, item = -1;
    boxes(0, v.byteLength, (ty, s, e) => { if (ty === 0x6D657461 && !meta) meta = [s + 4, e]; }); if (!meta) return null;
    boxes(meta[0], meta[1], (ty, s, e) => { if (ty === 0x69696E66) iinf = [s, e]; else if (ty === 0x696C6F63) iloc = [s, e]; }); if (!iinf || !iloc) return null;
    boxes(iinf[0] + (v.getUint8(iinf[0]) ? 8 : 6), iinf[1], (ty, s) => { if (ty !== 0x696E6665 || item >= 0) return; const fv = v.getUint8(s); if (fv < 2) return; const id = fv === 2 ? v.getUint16(s + 4) : v.getUint32(s + 4); if (v.getUint32(s + (fv === 2 ? 8 : 10)) === 0x45786966) item = id; });
    if (item < 0) return null;
    const lv = v.getUint8(iloc[0]), sizes = v.getUint8(iloc[0] + 4), more = v.getUint8(iloc[0] + 5), os = sizes >> 4, ls = sizes & 15, bs = more >> 4, xs = lv ? more & 15 : 0;
    let p = iloc[0] + 6; const count = lv < 2 ? v.getUint16(p) : v.getUint32(p); p += lv < 2 ? 2 : 4;
    for (let k = 0; k < count && p < iloc[1]; k++) {
      const id = lv < 2 ? v.getUint16(p) : v.getUint32(p); p += lv < 2 ? 2 : 4;
      let method = 0; if (lv) { method = v.getUint16(p) & 15; p += 2; }
      p += 2; const base = int(p, bs); p += bs; const ext = v.getUint16(p); p += 2;
      if (id !== item) { p += ext * (xs + os + ls); continue; }
      if (method !== 0 || !ext) return null;
      p += xs; const off = base + int(p, os); p += os; const len = int(p, ls) || 65536;
      return new DataView(await file.slice(off, off + Math.min(len, 65536)).arrayBuffer());
    }
    return null;
  }

  // ---------- thumbnails: made for the rows on screen, let go when they leave ----------
  // A JPEG's own small thumbnail is cut from the file (no decode at all); anything else is decoded one at a time, drawn into a small
  // square and kept as a little JPEG. th: photo index -> { u: blob URL, r: degrees the embedded thumbnail turns (its EXIF orientation) }
  const th = new Map(), thQ = []; let thBusy = false;
  const ROT = { 3: 180, 6: 90, 8: 270 };
  function release(i) { const e = th.get(i); if (!e) return; th.delete(i); if (e.u) URL.revokeObjectURL(e.u); }
  function releaseAll() { for (const i of [...th.keys()]) release(i); thQ.length = 0; vQ.length = 0; }
  function showTh(img, e) { if (!e || !e.u) { img.removeAttribute('src'); return; } if (img.getAttribute('src') !== e.u) img.src = e.u; img.style.transform = e.r ? `rotate(${e.r}deg) scale(1.02)` : ''; }
  function wantTh(img) {
    const i = +img.dataset.fpth, p = B && B.all[i]; if (!p) return;
    const e = th.get(i); if (e) { th.delete(i); th.set(i, e); showTh(img, e); return; } // most recent last
    if (p.v) { if (p.nth || !window.Video) return; if (!vQ.includes(i)) vQ.push(i); pumpV(); return; } // a video: its still frame, one at a time
    if (p.th) { const u = URL.createObjectURL(p.f.slice(p.th[0], p.th[0] + p.th[1], 'image/jpeg')), x = { u, r: ROT[p.o] || 0 }; th.set(i, x); trim(); img.onerror = () => { img.onerror = null; release(i); p.th = null; wantTh(img); }; showTh(img, x); return; } // a broken embedded thumbnail: decode instead
    if (p.nth) return; // could not be decoded here (a HEIC outside Safari): the plain square stays
    if (!thQ.includes(i)) thQ.push(i); pumpTh();
  }
  function trim() { if (th.size <= THMAX) return; for (const i of th.keys()) { if (th.size <= THMAX) break; if (!document.querySelector(`img[data-fpth="${i}"][src]`)) release(i); } } // a hard cap: the oldest that no row shows go first
  async function pumpTh() {
    if (thBusy) return; thBusy = true;
    while (thQ.length) {
      const i = thQ.shift(), p = B && B.all[i]; if (!p || th.has(i) || !document.querySelector(`img[data-fpth="${i}"]`)) continue; // scrolled away before its turn
      let src = null, url = null;
      try {
        try { src = await createImageBitmap(p.f, { imageOrientation: 'from-image', resizeWidth: TH * 2, resizeQuality: 'medium' }); } catch (e) { src = null; }
        if (!src) { url = URL.createObjectURL(p.f); const im = new Image(); im.src = url; await im.decode(); src = im; }
        const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, s = Math.min(W, H), c = document.createElement('canvas'); c.width = c.height = TH;
        c.getContext('2d').drawImage(src, (W - s) / 2, (H - s) / 2, s, s, 0, 0, TH, TH);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8)); c.width = c.height = 0;
        if (blob && B && B.all[i] === p) { const x = { u: URL.createObjectURL(blob), r: 0 }; th.set(i, x); trim(); document.querySelectorAll(`img[data-fpth="${i}"]`).forEach(img => showTh(img, x)); }
      } catch (e) { p.nth = true; }
      finally { if (src && src.close) src.close(); if (url) URL.revokeObjectURL(url); }
      await sleep(0); // the page stays responsive between decodes
    }
    thBusy = false;
  }
  // A video's thumbnail is its still frame (Video.still loads the whole video element): ONE at a time, only for a row still near the view
  // when its turn comes, and dropped if the row left while it was made. One the browser cannot read (an iPhone HEVC .mov without that
  // decoder) stays the plain square with its play mark. vQ: video indexes waiting
  const vQ = []; let vBusy = false;
  const nearOf = i => { const r = A.panel.getBoundingClientRect(); return [...document.querySelectorAll(`img[data-fpth="${i}"]`)].some(img => { const b = img.getBoundingClientRect(); return b.width > 0 && b.bottom >= r.top - 400 && b.top <= r.bottom + 400; }); }; // as observe()'s margin
  async function pumpV() {
    if (vBusy) return; vBusy = true;
    while (vQ.length) {
      const i = vQ.shift(), p = B && B.all[i]; if (!p || th.has(i) || p.nth || !nearOf(i)) continue;
      let c = null;
      try {
        const s = await Video.still(p.f); if (!p.dur && s.dur > 0) { p.dur = s.dur; document.querySelectorAll(`[data-fplen="${i}"]`).forEach(el => { el.textContent = clock(p.dur); }); }
        const m = Math.min(s.w, s.h); c = document.createElement('canvas'); c.width = c.height = TH; c.getContext('2d').drawImage(s.canvas, (s.w - m) / 2, (s.h - m) / 2, m, m, 0, 0, TH, TH); s.canvas.width = s.canvas.height = 0;
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
        if (blob && B && B.all[i] === p && !th.has(i) && nearOf(i)) { const x = { u: URL.createObjectURL(blob), r: 0 }; th.set(i, x); trim(); document.querySelectorAll(`img[data-fpth="${i}"]`).forEach(img => showTh(img, x)); }
      } catch (e) { p.nth = true; }
      finally { if (c) c.width = c.height = 0; }
      await sleep(0);
    }
    vBusy = false;
  }
  function observe(root) {
    if (io) io.disconnect(); io = null;
    const els = root.querySelectorAll('[data-fpths]'); if (!els.length) return;
    if (!window.IntersectionObserver) { els.forEach(el => { ask(el); el.querySelectorAll('img[data-fpth]').forEach(wantTh); }); return; }
    io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) ask(e.target); e.target.querySelectorAll('img[data-fpth]').forEach(img => { if (e.isIntersecting) wantTh(img); else { img.removeAttribute('src'); if (!document.querySelector(`img[data-fpth="${img.dataset.fpth}"][src]`)) release(+img.dataset.fpth); const k = vQ.indexOf(+img.dataset.fpth); if (k >= 0 && !nearOf(vQ[k])) vQ.splice(k, 1); } }); } }, { root: A.panel, rootMargin: '400px 0px' }); // off screen: let go, unless another row shows the same photo
    els.forEach(el => io.observe(el));
  }
  // a card near the view that waits for its name: its lookup is queued now (an outing never scrolled to is never looked up)
  function ask(el) { const li = el.closest('li.fp-og[data-c]'), c = li && B && card(li.dataset.c); if (!c) return; askRoads(c); if (c.state !== 'looking' || c.asked) return; c.asked = true; B.q.push(c); pump(B); }
  // the roads near an outing: asked once, when its card comes near the view; a different service from the names' (map tiles, as the
  // street map reads them), so no wait between them, but two at most in flight. A failure shows nothing (the log's roads still do)
  const roadsWanted = () => !!(A.roadsOn && A.roadsOn() && A.state.canWrite && window.Roads);
  function askRoads(c) { if (!roadsWanted() || c.rds !== undefined || c.state === 'done' || c.state === 'skip' || c.state === 'log' || typeof Roads.nearby !== 'function') return; c.rds = null; (B.rq = B.rq || []).push(c); pumpRoads(B); }
  function pumpRoads(mine) {
    while (B === mine && (mine.rin || 0) < RD_POOL && mine.rq.length) {
      const c = mine.rq.shift(); if (c.state === 'done' || c.state === 'skip') { c.rds = undefined; continue; } // (asked again if it comes back)
      mine.rin = (mine.rin || 0) + 1;
      Roads.nearby(c.lon, c.lat, { radius: RD_NEAR, limit: RD_N }).then(rows => { c.rds = Array.isArray(rows) ? rows : []; }, () => { c.rds = []; })
        .then(() => { mine.rin--; if (B !== mine) return; redraw(c); pumpRoads(mine); });
    }
  }
  // the roads offered on a card, nearest first, three at most: the log's own whose line passes within 150 m of the outing's middle,
  // then the lookup's (one a name: a road in the log by that name is that road)
  function roadsOf(c) {
    if (!roadsWanted()) return [];
    const rs = A.roads(), out = [], keys = new Set(), pad = RD_NEAR / 111000, cos = Math.cos(c.lat * Math.PI / 180) || 1;
    for (const id in rs) {
      const r = rs[id]; if (!r || !Array.isArray(r.box) || c.lon < r.box[0] - pad / cos || c.lon > r.box[2] + pad / cos || c.lat < r.box[1] - pad || c.lat > r.box[3] + pad) continue; // (the box first: no measuring a road that cannot be near)
      const s = Roads.snap(r, c.lon, c.lat); if (s.d <= RD_NEAR) { out.push({ id, name: r.name, d: s.d }); keys.add(A.roadNameKey(r.name)); }
    }
    for (const r of Array.isArray(c.rds) ? c.rds : []) {
      if (!r || typeof r.name !== 'string' || !A.okLL(r.lat, r.lon)) continue; const k = A.roadNameKey(r.name); if (keys.has(k)) continue; keys.add(k);
      const have = A.savedRoad(r); out.push(have && own(rs, have) ? { id: have, name: rs[have].name, d: r.d } : { r, name: r.name, d: r.d });
    }
    return (c.rdRows = out.sort((a, b) => a.d - b.d).slice(0, RD_N));
  }
  const finding = () => !!B && B.cards.some(x => x.finding);
  function roadsHtml(c) {
    const rows = roadsOf(c); if (!rows.length) return '';
    const off = finding() || c.state === 'adding' ? ' disabled' : ''; // one road is looked up at a time (app.js addRoad stops the one before)
    return `<div class="pin-roads fp-rds"><h3>Taken on a road?</h3><ul class="rows">${rows.map((x, k) => `<li><button type="button" class="row rdrow" data-fp="road" data-c="${c.id}" data-r="${k}"${off}>${typeof A.roadIcon === 'function' ? A.roadIcon(x) : '<span class="ic rd"></span>'}<span class="nm">${A.esc(x.name)}<small>${A.esc(far(x.d) + ' away' + (x.id ? ' · in your log' : ''))}</small></span><span class="rt pin-action">${x.id ? 'Add to road' : 'Add road'}</span></button></li>`).join('')}</ul>${c.finding ? `<p class="fp-gm fp-look" role="status">Finding ${A.esc(c.finding)}…</p>` : ''}</div>`;
  }
  // up to k squares, the last one "+N" when there are more; src is filled by observe()
  // (a video's square carries the play mark and its length, filled in once known)
  const thumbs = (ps, k, cls) => { const n = Math.min(ps.length, k), more = ps.length - n; let h = ''; for (let j = 0; j < n; j++) { const p = ps[j]; h += `<span class="fp-th"><img data-fpth="${p.i}" alt="">${p.v ? `<span class="vd-b">${TRI}<span data-fplen="${p.i}">${p.dur ? clock(p.dur) : ''}</span></span>` : ''}${j === n - 1 && more > 0 ? `<b>+${more}</b>` : ''}</span>`; } return `<span class="fp-ths${cls ? ' ' + cls : ''}" data-fpths aria-hidden="true">${h}</span>`; };

  // ---------- reading, grouping, matching ----------
  function pick() {
    if (!A.state.canWrite) return;
    if (!input) { input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,video/*', multiple: true, hidden: true }); input.setAttribute('data-fp-file', ''); input.addEventListener('change', () => { const fs = [...input.files]; input.value = ''; if (fs.length) read(fs); }); document.body.appendChild(input); } // one input for the page, outside the panel (iOS loses the picked files of an input that left the page)
    input.click();
  }
  async function read(files) {
    files = [...(files || [])]; if (!files.length) return;
    releaseAll(); const mine = B = { n: files.length, nv: files.filter(isV).length, vNoLoc: 0, k: 0, reading: true, all: [], ps: [], noLoc: 0, offMap: 0, bad: 0, cards: [], q: [], stop: false, looked: false, fold: false, scroll: 0, at: null, t0: performance.now() };
    open(); let next = 0, painted = 0;
    if (mine.nv && canPhoto()) Video.check().then(() => { if (B === mine && !mine.reading) update(); }); // asked once, when a batch with videos opens: the cards say how they will go on
    const tick = () => { if (painted) return; painted = requestAnimationFrame(() => { painted = 0; if (B !== mine) return; const r = A.panel.querySelector('.fp-read'); if (!r) return; const bar = r.querySelector('.bar'); bar.firstElementChild.style.width = (mine.k / mine.n * 100).toFixed(1) + '%'; bar.setAttribute('aria-valuenow', mine.k); bar.setAttribute('aria-valuetext', `${mine.k.toLocaleString('en-US')} of ${mine.n.toLocaleString('en-US')}`); r.querySelector('small b').textContent = mine.k.toLocaleString('en-US'); }); };
    const worker = async () => {
      while (next < files.length && B === mine) {
        const i = next++, f = files[i], vid = isV(f); let x = null;
        if (vid) { x = Video.typeOf(f) === 'video/webm' ? { img: true } : await Video.meta(f).catch(() => null); if (x) x.img = true; } // a WebM has no place to read: no location; an MP4 or MOV whose boxes do not add up: not readable
        else try { x = await exifOf(f); } catch (e) { x = null; } // a file that cannot be read at all
        if (B !== mine) return;
        if (!x || !x.img) mine.bad++;
        else if (x.lat == null) { mine.noLoc++; if (vid) mine.vNoLoc++; }
        else if (!A.onMap(x.lon, x.lat)) mine.offMap++;
        else { const p = { f, i: mine.all.length, lat: x.lat, lon: x.lon, t: x.t || 0, day: okDay(x.day) ? x.day : '', o: x.o || 1, th: x.th || null }; if (vid) { p.v = true; p.dur = x.dur > 0 ? x.dur : 0; } mine.all.push(p); mine.ps.push(p); }
        mine.k++; tick();
      }
    };
    await Promise.all(Array.from({ length: POOL }, worker)); // a few reads in flight; each read is its own task, so taps and scrolls get through between them
    if (B !== mine) return;
    mine.cards = group(mine.ps); mine.pins = pins();
    for (const c of mine.cards) match(c);
    mine.reading = false; mine.t1 = performance.now();
    if (A.state.view === VIEW) A.render();
    pump(mine);
  }
  function group(ps) { // outings: the same day, within 150 m, chained (A near B near C is one); newest first
    const days = new Map(); for (const p of ps) { if (!days.has(p.day)) days.set(p.day, []); days.get(p.day).push(p); }
    const out = [];
    for (const [day, list] of days) {
      list.sort((a, b) => a.lat - b.lat); const up = list.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].lat - list[i].lat <= CHAIN / 110000; j++) if (A.metres(list[i], list[j]) <= CHAIN) up[root(i)] = root(j);
      const g = new Map(); list.forEach((p, i) => { const r = root(i); if (!g.has(r)) g.set(r, []); g.get(r).push(p); });
      for (const ph of g.values()) { ph.sort((a, b) => a.t - b.t || a.i - b.i); const lat = ph.reduce((s, p) => s + p.lat, 0) / ph.length, lon = ph.reduce((s, p) => s + p.lon, 0) / ph.length, w = A.locate(lon, lat); out.push({ id: 'c' + (++seq), ph, lat, lon, day, t: ph[0].t, hood: w.hood, sub: w.sub, state: 'new', name: '', kind: 'other', src: null, plat: null, plon: null, where: '', spot: null, found: null, open: false }); }
    }
    return out.sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.t - a.t);
  }
  function pins() { const out = []; for (const hood in A.GUIDE) { const g = A.GUIDE[hood]; if (!g || !Array.isArray(g.todo)) continue; for (const it of g.todo) if (it && typeof it.pin === 'string' && A.nameKey(it.pin) && A.okLL(it.lat, it.lon)) out.push({ name: it.pin.trim().slice(0, 80), lat: it.lat, lon: it.lon, kind: Object.hasOwn(A.KINDS, it.kind) ? it.kind : 'other', src: 'guide' }); } return out; }
  function nearSpot(c, m) { let best = null, bd = m; for (const id in A.state.spots) { const sp = A.state.spots[id]; if (!sp || !A.okLL(sp.lat, sp.lon)) continue; const d = A.metres(sp, c); if (d <= bd) { bd = d; best = id; } } return best; }
  function sameSpot(c) { const k = A.nameKey(c.name), p = at(c); if (!k) return null; for (const id in A.state.spots) { const sp = A.state.spots[id]; if (sp && A.nameKey(sp.name) === k && A.okLL(sp.lat, sp.lon) && A.metres(sp, p) <= A.SAME_M) return id; } return null; }
  function match(c) { // a spot in the log within 80 m, else a guide pin within 80 m, else the lookup; a name then found in the log within 150 m is that spot
    const s = nearSpot(c, NEAR); if (s) { c.state = 'log'; c.spot = s; return; }
    let g = null, gd = NEAR; for (const p of B.pins) { const d = A.metres(p, c); if (d <= gd) { gd = d; g = p; } }
    if (g) { name(c, g); const s2 = sameSpot(c); if (s2) { c.state = 'log'; c.spot = s2; } return; }
    c.state = 'looking'; // looked up once its card comes near the view (ask)
  }
  function name(c, a) { Object.assign(c, { name: a.name, kind: a.kind && Object.hasOwn(A.KINDS, a.kind) ? a.kind : 'other', src: a.src || 'look', plat: a.lat, plon: a.lon, where: a.where || '', spot: a.spot || null }); }
  // the lookups, one outing at a time, a little more than a second apart (the services' usage rules); two failures in a row: given up.
  // Only while the list is shown: left, the queue waits, and view() starts it again
  async function pump(mine) {
    if (mine.pumping) return; mine.pumping = true;
    while (B === mine && mine.q.length && !mine.stop && shown()) {
      if (mine.q[0].state !== 'looking') { mine.q.shift(); continue; } // skipped meanwhile: no lookup, no wait
      const wait = (mine.last || 0) + (api.gap != null ? api.gap : GAP) - performance.now(); if (wait > 0) await sleep(wait);
      if (B !== mine || !shown()) break; const c = mine.q.shift(); if (!c || c.state !== 'looking') continue; // (a card opened meanwhile may have gone first)
      mine.last = performance.now(); mine.looked = true; let res = null;
      try { res = window.Places && Places.reverse ? await Places.reverse(c.lon, c.lat) : []; mine.fails = 0; } catch (e) { if ((mine.fails = (mine.fails || 0) + 1) >= 2) mine.stop = true; }
      if (B !== mine) break;
      found(c, res); redraw(c);
    }
    if (B === mine && mine.stop) { for (const c of mine.cards) if (c.state === 'looking') c.state = 'new'; if (A.state.view === VIEW) update(); }
    mine.pumping = false;
  }
  function found(c, res) {
    if (c.state !== 'looking') return; c.state = 'new';
    c.found = (Array.isArray(res) ? res : []).filter(r => r && typeof r.name === 'string' && r.name.trim() && A.okLL(r.lat, r.lon)).map(r => ({ name: r.name.trim().slice(0, 80), lat: r.lat, lon: r.lon, kind: Object.hasOwn(A.KINDS, r.kind) ? r.kind : null, where: typeof r.where === 'string' ? r.where.slice(0, 120) : '', src: 'look', d: A.metres(r, c) })).filter(r => r.d <= ALTS).sort((a, b) => a.d - b.d);
    const top = c.found[0]; if (top && top.d <= CHAIN && !c.name && c.src !== 'pin' && c.src !== 'typed') { name(c, top); const s = sameSpot(c); if (s) { c.state = 'log'; c.spot = s; } } // never over a pin dropped or a name typed meanwhile
  }
  // Not this place: the nearest names (the lookup's, the guide's, the log's) with how far each is
  function altsOf(c) {
    const p = { lat: c.lat, lon: c.lon }, seen = new Set(), out = [];
    const push = a => { const k = A.nameKey(a.name); if (!k || seen.has(k) || out.length >= ALTN) return; seen.add(k); out.push(Object.assign({ d: A.metres(a, p) }, a)); };
    const more = (c.found || []).slice(); if (c.name) more.push({ name: c.name, lat: at(c).lat, lon: at(c).lon, kind: c.kind, where: c.where, spot: c.spot, src: c.src }); // the guess among the others: the rows keep their order when another is picked
    for (const g of B.pins) if (A.metres(g, p) <= ALTS) more.push(g);
    for (const id in A.state.spots) { const sp = A.state.spots[id]; if (sp && typeof sp.name === 'string' && A.okLL(sp.lat, sp.lon) && A.metres(sp, p) <= ALTS) more.push({ name: sp.name.slice(0, 80), lat: sp.lat, lon: sp.lon, kind: sp.kind, spot: id }); }
    more.map(a => Object.assign({ d: A.metres(a, p) }, a)).sort((a, b) => a.d - b.d).forEach(push);
    if (c.name && c.src === 'find' && !out.some(a => A.nameKey(a.name) === A.nameKey(c.name))) { if (out.length >= ALTN) out.pop(); out.push({ name: c.name, lat: at(c).lat, lon: at(c).lon, kind: c.kind, where: c.where, spot: c.spot, src: c.src, d: A.metres(at(c), p) }); } // a place found farther off than the five nearest is still the row picked
    return (c.alts = out);
  }

  // ---------- the review list ----------
  function open(l) { pinFor = null; A.go(l || A.state.loc, { view: VIEW, fly: false, replace: true, sheet: A.isPhone() ? 'full' : undefined }); }
  function back() { if (A.state.draft) A.go(A.state.loc, { view: 'log', fly: false, replace: true, sheet: A.addDetent && A.isPhone() ? A.addDetent() : undefined }); else A.go(A.state.loc, { replace: true, fly: false }); } // to the form it was opened from
  function head() {
    const n = left().length, cards = B && !B.reading ? B.cards.filter(c => c.state !== 'skip') : [];
    const title = !B ? 'From your photos' : B.reading ? `Reading ${words(B.n - B.nv, B.nv, ' and ')}…` : n ? `${plural(n, 'place')} to log` : cards.some(c => c.state === 'done') ? 'All logged' : B.cards.length ? 'Nothing new to log' : 'No places found';
    A.setHead({ eyebrow: 'Add from photos', title: A.esc(title), onBack: back });
  }
  const asks = c => !!A.askStars && (!c.spot || A.unrated(c.spot)); // a visit is saved with its stars: asked for on the card, unless the spot is in the log and has them (or is a bookmark, and stays one)
  const starRow = (c, k, off) => A.askStars('Tap a star to add it', n => `data-fp="${k}" data-c="${c.id}" data-r="${n}"${off}`, 'Add');
  function cardHtml(c) {
    if (c.state === 'done') return doneHtml(c);
    const looking = c.state === 'looking', busy = c.state === 'adding', w = A.state.canWrite ? '' : ' disabled';
    const where = c.hood || 'this part of the map', title = !c.name ? `Somewhere in <b>${A.esc(where)}</b>` : c.src === 'typed' || c.src === 'pin' || c.src === 'find' ? `<b>${A.esc(c.name)}</b>` : `Looks like <b>${A.esc(c.name)}</b>`; // a name typed or a place found here is not a guess
    const meta = [c.name ? c.hood : '', c.day ? dayName(c.day) : 'No date', kinds(c.ph, ' · ')].filter(Boolean).map(A.esc).join(' · ') + (c.spot ? ' · in your log' : '');
    const alt = c.open ? altHtml(c) : '';
    const stars = asks(c) && c.name && !busy; // five stars add it, in place of Add
    const main = stars ? '' : c.name ? `<button type="button" class="btn primary fp-add" data-fp="add" data-c="${c.id}"${w}${busy ? ' disabled aria-busy="true"' : ''}${c.finding ? ' disabled' : ''}>${busy ? 'Adding…' : 'Add'}</button>` : `<button type="button" class="btn primary fp-add" data-fp="nameit" data-c="${c.id}"${w}>Name it</button>`;
    const other = c.name ? `<button type="button" class="fp-tl${c.open ? ' on' : ''}" data-fp="alt-open" data-c="${c.id}" aria-expanded="${c.open}">Not this place</button>` : '';
    return `<li class="fp-og" data-c="${c.id}">${thumbs(c.ph, 4)}<p class="fp-gl">${title}</p><p class="fp-gm">${meta}${looking ? '<span class="fp-look"> · Looking up the name…</span>' : ''}</p>${vNotes(c)}${alt}${roadsHtml(c)}${stars ? starRow(c, 'add', w || (c.finding ? ' disabled' : '')) : ''}<div class="fp-ga">${main}${other}<button type="button" class="fp-tl fp-skip" data-fp="skip" data-c="${c.id}"${c.finding ? ' disabled' : ''}>Skip</button></div></li>`; // (while its road is looked up the card waits: the road is saved when the lookup lands)
  }
  function altHtml(c) {
    const alts = altsOf(c), on = a => !!c.name && A.nameKey(a.name) === A.nameKey(c.name);
    return `<ul class="fp-alt" aria-label="Places near where these were taken">${alts.map((a, k) => `<li><button type="button" data-fp="alt" data-c="${c.id}" data-a="${k}" aria-pressed="${on(a)}"><span class="fp-rd"></span><span class="fp-an">${A.esc(a.name)}${a.spot ? '<small>in your log</small>' : ''}</span><span class="fp-ad">${far(a.d)}</span></button></li>`).join('')}`
      + `<li><button type="button" data-fp="pin" data-c="${c.id}" aria-pressed="${c.src === 'pin' && !c.name}"><span class="fp-rd"></span><span class="fp-an">Somewhere else: drop a pin</span></button></li>`
      + `<li class="fp-nm"><input type="text" data-fp-name="${c.id}" maxlength="${FIND_MAX}" placeholder="${pinned(c) ? 'Name this place' : 'Search, or paste a Maps link'}" aria-label="${pinned(c) ? 'Name of this place' : 'Search for this place, type its name, or paste a Maps link'}" enterkeyhint="done" autocomplete="off" value="${A.esc(c.typed || '')}"><button type="button" class="btn" data-fp="name" data-c="${c.id}">Use</button></li>${findHtml(c)}</ul>`;
  }
  // ---------- the field finds a place: text is searched near the outing, a Maps link is read ----------
  // c.sr: null, or { st: 'busy' | 'done' | 'msg', rows: [{ name ('' for a link's pin without one), lat, lon, kind, where, line, d }], msg,
  // term (a link's name, when it gave no position) }. One search at a time (find.n: a newer one, or other photos, drops an older
  // answer). The rows go in under the field in place: nothing else is drawn again, so the typing, the caret and the keyboard stay
  const FIND_MAX = 600, FIND_WAIT = 350, FIND_N = 4, find = { n: 0, timer: 0, ac: null, c: null }; // c: the card whose search is waiting or in flight
  const pinned = c => c.src === 'pin' && !c.name; // a pin waiting for its name: the field is only that
  const isLink = t => /https?:\/\//i.test(t);
  function stopFind() { // the card left waiting is not left saying "Searching…": its line goes
    clearTimeout(find.timer); find.n++; if (find.ac) find.ac.abort(); find.ac = null;
    const c = find.c; find.c = null; if (c && c.sr && c.sr.st === 'busy') { c.sr = null; drawFind(c); }
  }
  function findHtml(c) {
    const r = c.sr; if (!r) return '';
    if (r.st === 'busy') return `<li class="fp-sr fp-sm"><p class="fp-gm fp-look" role="status">${r.link ? 'Reading the link…' : 'Searching…'}</p></li>`;
    if (r.st === 'msg') return `<li class="fp-sr fp-sm"><p class="fp-gm" role="status">${A.esc(r.msg)}</p></li>`;
    return r.rows.map((x, k) => `<li class="fp-sr"><button type="button" data-fp="sr" data-c="${c.id}" data-k="${k}"><span class="fp-rd"></span><span class="fp-an">${A.esc(x.name || 'Pin from your link')}${x.line ? `<small>${A.esc(x.line)}</small>` : ''}</span><span class="fp-ad">${far(x.d)}</span></button></li>`).join('');
  }
  function drawFind(c) {
    if (!shown()) return; const ul = A.panel.querySelector(`li.fp-og[data-c="${c.id}"] .fp-alt`); if (!ul) return;
    ul.querySelectorAll('.fp-sr').forEach(x => x.remove()); ul.insertAdjacentHTML('beforeend', findHtml(c));
  }
  const say1 = (c, msg, term) => { c.sr = { st: 'msg', msg, term: term || '' }; drawFind(c); };
  function findSoon(c) {
    stopFind(); const text = (c.typed || '').trim(), lk = window.Link ? Link.parse(text) : { t: 'other' }, my = find.n;
    if (pinned(c)) { c.sr = null; drawFind(c); return; } // naming a pin: no search
    if (lk.t === 'other' && isLink(text)) return say1(c, 'That is not a Maps link.');
    if (lk.t === 'other' && text.length < 3) { c.sr = null; drawFind(c); return; }
    c.sr = { st: 'busy', link: lk.t !== 'other' }; find.c = c; drawFind(c);
    find.timer = setTimeout(() => runFind(c, text, lk, my), lk.t === 'other' ? FIND_WAIT : 0);
  }
  async function runFind(c, text, lk, my) {
    const mine = B, live = () => B === mine && my === find.n && mine.cards.includes(c), mid = { lat: c.lat, lon: c.lon }; let term = text;
    if (!live()) return; if (!shown()) return stopFind(); // the list was left meanwhile (the app's own search, a spot): nothing is asked
    mine.sought = true; // (the list's small print says so from its next paint)
    if (lk.t !== 'other') { // a Maps link: its place, read as app.js's search reads one
      const ac = find.ac = new AbortController(); let got = lk;
      if (lk.t === 'short') got = await Link.read(lk.url, ac.signal).catch(() => null);
      if (got && got.t === 'name' && got.addr && window.Places && Places.locate) { const ll = await Places.locate(got.addr, ac.signal).catch(() => null); if (ll) got = { t: 'place', name: got.name, lat: ll.lat, lon: ll.lon, where: got.where || '' }; }
      if (!live()) return;
      if (got && got.t === 'place') {
        if (!A.okLL(got.lat, got.lon) || !A.onMap(got.lon, got.lat)) return say1(c, 'That place is outside your maps.');
        const w = A.locate(got.lon, got.lat), nm = typeof got.name === 'string' ? got.name.trim().slice(0, 80) : '';
        c.sr = { st: 'done', rows: [{ name: nm, lat: got.lat, lon: got.lon, kind: null, where: typeof got.where === 'string' ? got.where.slice(0, 120) : '', line: ['From your link', w.sub || w.hood].filter(Boolean).join(' · '), d: A.metres(got, mid) }] }; drawFind(c); return;
      }
      if (!(got && got.t === 'name' && got.name)) return say1(c, 'Could not read that link. Open it, then copy the full link from the address bar and paste that.');
      term = String(got.name).trim().slice(0, 80); if (term.length < 2) return say1(c, 'Could not read that link. Open it, then copy the full link from the address bar and paste that.'); // a name and no position: the name, searched
    }
    let res = null; const keeps = lk.t !== 'other' ? `Use keeps the name “${term}”.` : 'Use keeps the name as typed.';
    try { if (!window.Places) throw new Error('no place search'); res = await Places.search(term, [c.lon, c.lat], { bbox: A.boxOf(c.lon, c.lat) }); }
    catch (e) { if (!live()) return; if (e && e.name === 'AbortError') { c.sr = null; drawFind(c); return; } return say1(c, `The place search is not answering. ${keeps}`, lk.t !== 'other' ? term : ''); } // (aborted: the app's own search took its turn)
    if (!live()) return;
    const rows = (Array.isArray(res) ? res : []).filter(r => r && !r.road && typeof r.name === 'string' && r.name.trim() && A.okLL(r.lat, r.lon) && A.onMap(r.lon, r.lat))
      .map(r => ({ name: r.name.trim().slice(0, 80), lat: r.lat, lon: r.lon, kind: Object.hasOwn(A.KINDS, r.kind) ? r.kind : null, where: typeof r.where === 'string' ? r.where.slice(0, 120) : '', line: [typeof r.osm === 'string' && r.osm ? r.osm[0].toUpperCase() + r.osm.slice(1, 40) : '', typeof r.where === 'string' ? r.where.split(' · ')[0].slice(0, 60) : ''].filter(Boolean).join(' · '), d: A.metres(r, mid) }))
      .sort((a, b) => a.d - b.d).slice(0, FIND_N); // nearest the photos first
    if (!rows.length) return say1(c, `Nothing called “${term}” in the map data. ${keeps}`, lk.t !== 'other' ? term : '');
    c.sr = { st: 'done', rows, term: lk.t !== 'other' ? term : '' }; drawFind(c);
  }
  // a row picked: the outing is that place, at the place's own position (a spot in the log by that name there is that spot). A link's
  // pin without a name is a pin dropped: its name is asked for next
  function pickFind(c, k) {
    const r = c.sr && c.sr.rows && c.sr.rows[k]; if (!r || c.state === 'adding' || c.state === 'done' || c.finding) return; stopFind(); c.sr = null; c.typed = ''; // (not under a save or a road lookup in flight)
    if (!r.name) { const w = A.locate(r.lon, r.lat); Object.assign(c, { plat: r.lat, plon: r.lon, hood: w.hood || c.hood, sub: w.sub, spot: null, where: '', src: 'pin', open: true, name: '' }); B.focus = `[data-fp-name="${c.id}"]`; paint(); return; }
    name(c, { name: r.name, kind: r.kind, lat: r.lat, lon: r.lon, where: r.where, src: 'find' }); const s = sameSpot(c); if (s) c.spot = s;
    c.open = false; B.focus = `[data-fp="add"][data-c="${c.id}"]`; paint();
  }
  // an outing with videos, before Add (photos attached here only): the ones over 50 MB that will be left off, and, when this log's video
  // storage is known not to take them, that they go on as pictures
  function vNotes(c) {
    if (!c.ph.some(p => p.v) || !canPhoto()) return ''; const big = c.ph.filter(tooBig).length;
    const off = big < c.ph.filter(p => p.v).length ? vOff() : '';
    return (big ? `<p class="fp-vn">${big === 1 ? '1 video is' : big + ' videos are'} over 50 MB and will be left off</p>` : '') + (off === 'pic' ? '<p class="fp-vn">Videos are added as pictures: video storage is not set up for this log</p>' : off === 'down' ? '<p class="fp-vn">Video storage did not answer: videos will be left off for now</p>' : '');
  }
  // what went onto the spot: '4 photos, 1 video', '8 of 10 photos (8 is the limit for a spot)'; bigTail: the videos left off (over 50 MB,
  // or a kind this browser cannot read, such as an iPhone HEVC video in a browser without that decoder; the video storage did not answer),
  // and the ones whose upload failed
  // (lim: the limit said after a capped count)
  const bigTail = c => (c.big ? ` · ${plural(c.big, 'video')} over 50 MB left off` : '') + (c.unread ? ` · ${plural(c.unread, 'video')} this browser cannot read left off` : '') + (c.vdown ? ` · ${plural(c.vdown, 'video')} left off: video storage did not answer` : '') + (c.vfail ? ` · ${plural(c.vfail, 'video')} could not be uploaded` : '');
  function gotLine(c, lim) {
    const n = c.ph.length - (c.big || 0), vs = c.ph.some(p => p.v);
    return (c.capped ? `${c.np} of ${vs ? plural(n, 'photo and video', 'photos and videos') : plural(n, 'photo')}${lim ? ` (${limit(c)})` : ''}` : words(c.np - (c.nv || 0), c.nv || 0, ', '));
  }
  const limit = c => c.rid ? `${ROAD_CAP} is the limit for a road` : `${window.Photos ? Photos.MAX : 8} is the limit for a spot`;
  const upLine = c => c.prog != null ? `Adding the video · ${Math.round(c.prog * 100)}%` : c.ph.some(p => p.v) ? 'Adding photos and videos…' : 'Adding photos…';
  const phLine = c => c.np != null ? ((c.np || c.capped ? gotLine(c, true) : 'No photos attached') + bigTail(c)) : `${c.ph.some(p => p.v) ? 'Photos and videos' : 'Photos'} not attached: ${noPhotos()}`;
  function doneLine(c) {
    const d = A.niceDate(c.day || A.today());
    const ph = c.up ? upLine(c) : phLine(c);
    return c.into ? `Visit on ${d} added · ${ph}` : `${ph} · ${d}`;
  }
  // a road's done line: what went on and how many of them were pinned where they were taken
  function roadLine(c) {
    const d = A.niceDate(c.day || A.today()); if (c.up) return upLine(c);
    if (c.np == null) return `${c.ph.some(p => p.v) ? 'Photos and videos' : 'Photos'} not attached: ${noPhotos()} · ${d}`;
    const all = c.np || c.capped ? gotLine(c, true) : 'No photos attached', k = c.pinned || 0;
    return (k && k === c.np && !c.capped ? `${words(c.np - (c.nv || 0), c.nv || 0, ', ')} pinned along it` : k ? `${all} · ${k} pinned along it` : all) + bigTail(c) + ' · ' + d;
  }
  function doneHtml(c) {
    if (c.rid) { const r = own(A.roads(), c.rid), nm = r ? r.name : c.rname || ''; return `<li class="fp-og fp-done" data-c="${c.id}"><button type="button" class="fp-dl" data-fp="see-road" data-c="${c.id}"${r ? '' : ' disabled'}><span class="fp-ck">${TICK}</span><span class="fp-dt"><b>${A.esc(nm)}</b> ${c.into ? 'was in your log' : 'added'}<small data-fpl="${c.id}">${A.esc(roadLine(c))}</small></span><span class="fp-chev">${CHEV}</span></button>${r ? `<button type="button" class="fp-tl fp-undo" data-fp="see-road" data-c="${c.id}">See road</button>` : ''}</li>`; }
    const s = own(A.state.spots, c.sid), nm = s ? s.name : c.name, line = doneLine(c);
    return `<li class="fp-og fp-done" data-c="${c.id}"><button type="button" class="fp-dl" data-fp="see" data-c="${c.id}"${s ? '' : ' disabled'}><span class="fp-ck">${TICK}</span><span class="fp-dt"><b>${A.esc(nm)}</b> ${c.into ? 'was in your log' : 'added'}<small data-fpl="${c.id}">${A.esc(line)}</small></span><span class="fp-chev">${CHEV}</span></button>${c.into || !s || c.up ? '' : `<button type="button" class="fp-tl fp-undo" data-fp="undo" data-c="${c.id}">Undo</button>`}</li>`;
  }
  function logHtml(c) { // an outing at a spot in the log: its day as a visit (when it is not one yet) and its photos
    const sp = own(A.state.spots, c.spot); if (!sp) return '';
    const v = visitsOf(sp), has = !c.day || v.includes(c.day), w = A.state.canWrite ? '' : ' disabled';
    const meta = [c.day ? dayName(c.day) : 'No date', kinds(c.ph, ' · '), c.day && has ? (c.vdone ? 'visit added' : 'already a visit') : ''].filter(Boolean).join(' · ');
    const nv = c.ph.filter(p => p.v).length, these = !nv ? 'Add these photos' : nv === c.ph.length ? 'Add these videos' : 'Add these photos and videos';
    const acts = asks(c) && !c.up && (!has || canPhoto() && c.np == null) ? starRow(c, 'star', w) : (has ? '' : `<button type="button" class="fp-tl" data-fp="visit" data-c="${c.id}"${w}>Add this day as a visit</button>`) + (!canPhoto() ? '' : c.np != null ? `<span class="fp-ok">${A.esc(words(c.np - (c.nv || 0), c.nv || 0, ', '))} added${A.esc(bigTail(c))}</span>` : `<button type="button" class="fp-tl" data-fp="photos" data-c="${c.id}"${w}${c.up ? ' disabled' : ''}>${c.up ? (c.prog != null ? upLine(c) : 'Adding…') : these}</button>`);
    return `<li class="fp-lg" data-c="${c.id}">${thumbs(c.ph, 3, 'sm')}<div class="fp-lt"><p class="fp-ln">${A.esc(sp.name)}</p><p class="fp-gm">${A.esc(meta)}</p>${c.np == null ? vNotes(c) : ''}${acts ? `<div class="fp-ga sm">${acts}</div>` : ''}</div></li>`;
  }
  function listHtml() {
    const cards = B.cards.filter(c => c.state !== 'skip' && c.state !== 'log'), logs = inLog(), news = B.cards.filter(c => c.state !== 'log').length;
    const total = B.n, noLoc = B.vNoLoc ? plural(B.noLoc, 'photo and video', 'photos and videos') : plural(B.noLoc, 'photo'), sub = [logs.length ? `${new Set(logs.map(c => c.spot)).size} already in your log` : '', B.noLoc ? `${noLoc} with no location` : '', B.offMap ? `${B.offMap} off the map` : '', B.bad ? `${B.bad} not readable` : ''].filter(Boolean).join(' · ');
    const help = B.noLoc >= 3 && B.noLoc * 5 >= total; // a fifth or more without a position: likely the picker left it out
    const note = B.nv && canPhoto() && Video.state() === 'on' ? 'Adding a video shares the original file, which may include its location. Place names are looked up by position.' : B.sought ? 'A place is looked up by its position, or by what you search for. Files stay here until you add them.' : B.q.length || B.looked || B.cards.some(c => c.state === 'looking') ? 'Only the position is looked up to name a place. Files stay here until you add them.' : 'Your photos and videos stay on this device until you add them.';
    const these = !B.nv ? plural(total, 'photo') : B.nv === total ? plural(total, 'video') : plural(total, 'photo and video', 'photos and videos'); // the empty state's words
    if (!B.cards.length) return `<div class="fp-empty"><p class="fp-big">${B.noLoc === total ? `None of ${total === 1 ? 'this ' + (B.nv ? 'video' : 'photo') : 'these ' + these} has a location` : B.nv ? 'No places in these photos and videos' : 'No places in these photos'}</p><p>${A.esc(sub || 'Nothing to place.')}</p>${B.noLoc ? `<p class="fp-help">${HELP}</p>` : ''}<div class="fp-foot"><button type="button" class="btn primary" data-fp="again">Choose other photos</button></div></div>`;
    const lg = logs.length ? `<li><button type="button" class="row fp-fold" data-fp="fold" aria-expanded="${B.fold}">${thumbs(logs.slice(0, 3).map(c => c.ph[0]), 3, 'sm')}<span class="nm">${A.esc(foldName(logs))}<small>Add their ${kinds(logs.flatMap(c => c.ph), ', ')} and visit dates</small></span><span class="rt"><span class="chev"></span></span></button></li>${B.fold ? logs.map(logHtml).join('') : ''}` : '';
    const nl = B.noLoc ? `<li><div class="row fp-nl"><span class="fp-ths sm" aria-hidden="true"><span class="fp-th nl">${NOPIN}</span></span><span class="nm">${noLoc} with no location<small>${help ? HELP : 'Screenshots and saved photos, most likely. Log those by hand.'}</small></span></div></li>` : '';
    const np = total - B.nv, tv = B.nv ? `${np ? `<b>${np.toLocaleString('en-US')}</b> ${np === 1 ? 'photo' : 'photos'}<i>·</i>` : ''}<b>${B.nv.toLocaleString('en-US')}</b> ${B.nv === 1 ? 'video' : 'videos'}` : `<b>${total.toLocaleString('en-US')}</b> ${total === 1 ? 'photo' : 'photos'}`; // '54 photos · 4 videos'
    return `<p class="fp-tally">${tv}<i>·</i><b>${news}</b> new ${news === 1 ? 'place' : 'places'}</p>${sub ? `<p class="fp-sub">${A.esc(sub)}</p>` : ''}<p class="fp-note">${LOCK}<span>${note}</span></p>`
      + (cards.length ? `<ul class="fp-ogs">${cards.map(cardHtml).join('')}</ul>` : `<p class="empty fp-none">${logs.length ? 'Every place in these photos is in your log already.' : 'Nothing left to log here.'}</p>`)
      + (lg || nl ? `${lg ? `<h3>Already in your log <span class="n">${logs.length}</span></h3>` : '<h3>Not placed</h3>'}<ul class="rows fp-rows">${lg}${nl}</ul>` : '')
      + `<div class="fp-foot"><button type="button" class="fp-tl" data-fp="again">Choose other photos</button></div>`;
  }
  function foldName(logs) { const names = [...new Set(logs.map(c => { const s = own(A.state.spots, c.spot); return s ? s.name : ''; }).filter(Boolean))]; return names.length > 3 ? names.slice(0, 3).join(', ') + ` and ${names.length - 3} more` : names.join(', '); }
  // the panel: painted whole (the scroll and the focus kept), its thumbnails filled for the rows on screen
  function paint() {
    head();
    const p = A.panel, top = p.querySelector('.fp') ? p.scrollTop : B ? B.scroll : 0, a = document.activeElement, key = a && p.contains(a) && a.dataset ? (a.dataset.fpName ? `[data-fp-name="${a.dataset.fpName}"]` : a.dataset.fp ? `[data-fp="${a.dataset.fp}"]${a.dataset.c ? `[data-c="${a.dataset.c}"]` : ''}${a.dataset.a ? `[data-a="${a.dataset.a}"]` : ''}${a.dataset.r ? `[data-r="${a.dataset.r}"]` : ''}` : null) : null;
    const typed = a && a.dataset && a.dataset.fpName ? [a.selectionStart, a.selectionEnd] : null;
    p.innerHTML = `<div class="fp">${!B ? `<p class="lead">Pick photos from your camera roll: where and when each was taken suggests the places to log.</p><button type="button" class="btn primary" data-fp="again">Choose photos</button>` : B.reading ? `<div class="fp-read"><div class="progress"><div class="bar" role="progressbar" aria-label="Photos read" aria-valuemin="0" aria-valuemax="${B.n}" aria-valuenow="${B.k}" aria-valuetext="${B.k.toLocaleString('en-US')} of ${B.n.toLocaleString('en-US')}"><i style="width:${(B.k / B.n * 100).toFixed(1)}%"></i></div><small><b>${B.k.toLocaleString('en-US')}</b> of ${B.n.toLocaleString('en-US')}</small></div><p class="fp-note">${LOCK}<span>Only where and when each ${B.nv ? 'photo or video' : 'photo'} was taken is read. Nothing leaves this phone.</span></p></div>` : listHtml()}</div>`;
    p.scrollTop = top;
    const f = (B && B.focus) || key; if (B) B.focus = null;
    if (f) { const el = p.querySelector(f); if (el && !el.disabled) { el.focus({ preventScroll: true }); if (typed && el.setSelectionRange) try { el.setSelectionRange(typed[0], typed[1]); } catch (e) {} } }
    observe(p);
  }
  // one card's row drawn again in place (a lookup's answer), its thumbnails kept: the rest of the list, a screen reader's place and a
  // tap on another row stay as they are. A card that moved (to the fold) or holds the focus: the whole list
  function redraw(c) {
    if (!shown() || pinOn()) return;
    const li = A.panel.querySelector(`li.fp-og[data-c="${c.id}"]`), a = document.activeElement;
    if (!li || c.state === 'log' || c.state === 'skip' || (a && li.contains(a))) { update(); return; }
    const t = document.createElement('template'); t.innerHTML = cardHtml(c); const nu = t.content.firstElementChild, old = li.querySelector('[data-fpths]'), nt = nu.querySelector('[data-fpths]');
    if (old && nt) nt.replaceWith(old); li.replaceWith(nu);
  }
  function update() { if (A.state.view !== VIEW || A.state.query || A.state.quiz || pinOn()) return; const a = document.activeElement; if (a && a.dataset && a.dataset.fpName && A.panel.contains(a)) { B.dirty = true; return; } paint(); } // not under someone typing a name: once they leave the field
  // app.js render(): draws the list while it is the view, and lets go of its observer otherwise
  function view(v) {
    if (v !== VIEW) { away(); return false; }
    if (pinOn()) return true; // a pin drop is on: its header stays
    if (B) B.at = null; paint(); if (B && !B.reading) pump(B); return true; // shown again: the lookups waiting go on
  }
  // app.js setHead() (every screen sets its header): any screen but the list lets go of its observer and its thumbnails (the bar on a
  // spot opened from the list makes its own three again), and a pin for an outing left behind is dropped
  function away() {
    if (!A || (A.state.view === VIEW && !A.state.query && !A.state.quiz)) return; // the list (or the list about to be drawn)
    if (io) { io.disconnect(); io = null; } if (th.size) releaseAll(); pinOn();
  }

  // ---------- actions ----------
  const card = id => B && B.cards.find(c => c.id === id);
  // js/photos.js add(), the app's own path; a file it cannot read is skipped and the rest go on; the ids added. Its capture-date hook
  // (app.js photoTaken, which makes each of the photos' days a visit at once) is held off meanwhile: the list offers that day as a
  // visit itself. Held by a count: with two uploads at once it comes back only when the last one ends (or throws).
  // add() names each file it is done with (onFile), so the one it stopped on is known even after a video it skipped; onProgress: a
  // video going up (0..1, null when it ends)
  async function attach(owner, files, onProgress, skipped, went) { // skipped(file, why): one left off or failed (add()'s why: said on the card); went(file): one that went on
    const ids = []; let rest = files.slice(), miss = 0;
    if (!hold++) { const o = A.photoOpts(); held = (o && o.onTaken) || null; if (held) Photos.init({ onTaken: null }); }
    try {
      while (rest.length) {
        const done = new Set(); let failed = false, gone = false;
        const got = await Photos.add(owner, rest, undefined, { onProgress, onFile: (f, id, why) => { done.add(f); if (id) { if (went) went(f); return; } if (why === 'gone') gone = true; else { if (why === 'failed') failed = true; if (skipped) skipped(f, why); } } }).catch(() => []); ids.push(...got);
        const left = rest.filter(f => !done.has(f)); if (gone || got.length >= rest.length || !left.length) break; // gone: the spot was deleted meanwhile
        if (!got.length && ++miss >= 2) break; if (got.length) miss = 0; // two failures in a row on a first file: not the file, the network
        rest = failed ? left : left.slice(1); // past the file it stopped on (named already when it failed)
      }
    } finally { if (!--hold && held) { Photos.init({ onTaken: held }); held = null; } }
    return ids;
  }
  async function room(owner, cap) { const have = await Photos.list(owner).then(l => l.length, () => 0); return Math.max(0, (cap || Photos.MAX) - have); }
  // an outing's photos onto a spot, after any upload to that spot still running (one at a time, so two never pass its cap together).
  // fresh: a spot this Add made, all its room free. Its spot gone by the end (deleted meanwhile): what went up comes off again (a video's
  // file too: Photos.remove deletes it). Videos over 50 MB are left off first (c.big), so the room goes to the rest, in capture order.
  // c: the card, which shows a video's upload progress. { got, nv: of them videos, n: the room there was, capped, gone }
  // rid: a road's id instead (its owner key, its cap of 24); went: the photos that went on (a road's are pinned by where they were taken)
  function upload(sid, c, fresh, rid) {
    const owner = rid ? A.ownerKey.road(rid) : A.ownerKey.spot(sid), there = () => rid ? !!own(A.roads(), rid) : Object.hasOwn(A.state.spots, sid), ps = c.ph.filter(p => !tooBig(p)), went = [], run = async () => {
      c.big = c.ph.length - ps.length; c.unread = c.vdown = c.vfail = 0;
      const n = fresh ? Photos.MAX : await room(owner, rid ? ROAD_CAP : 0), ids = n ? await attach(owner, ps.slice(0, n).map(q => q.f), progress(c), (f, why) => { if (why === 'down') c.vdown++; else if (why === 'failed') { if (isV(f)) c.vfail++; } else if (why) c.unread++; }, f => { const p = ps.find(q => q.f === f); if (p) went.push(p); }) : []; // a failed video: said on the card, the rest of the outing still goes on
      const nv = ids.length && c.ph.some(p => p.v) ? (await Photos.list(owner).catch(() => [])).filter(p => p.v && ids.includes(p.id)).length : 0; // went on as videos (not as their pictures)
      if (!there()) { for (const id of ids) Photos.remove(owner, id).catch(() => {}); return { got: 0, nv: 0, n, capped: false, gone: true, went: [] }; } // best effort
      return { got: ids.length, nv, n, capped: ps.length > n, gone: false, went };
    };
    const p = (lanes.get(owner) || Promise.resolve()).then(run), t = p.catch(() => {}); lanes.set(owner, t); t.then(() => { if (lanes.get(owner) === t) lanes.delete(owner); });
    return p;
  }
  // a video's upload on the card, in words, without drawing the list again (the done line, or the in-log row's button)
  const progress = c => x => {
    c.prog = x; if (c.pr) return;
    c.pr = requestAnimationFrame(() => { c.pr = 0; if (!shown()) return; const l = A.panel.querySelector(`[data-fpl="${c.id}"]`); if (l && c.up) l.textContent = c.rid ? roadLine(c) : doneLine(c); const b = A.panel.querySelector(`[data-fp="photos"][data-c="${c.id}"]`); if (b && c.up) b.textContent = c.prog != null ? upLine(c) : 'Adding…'; });
  };
  async function add(c, n = 0) { // a new spot: Been on that day, its kind guessed, n: its stars (none with ?add=old: the spot's page asks); then its photos
    if (!A.state.canWrite || c.state === 'adding' || c.finding || !c.name || !n && asks(c)) return;
    if (c.spot) return toSpot(c, n);
    if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite || !B || !B.cards.includes(c)) return; }
    const p = at(c), w = A.locate(p.lon, p.lat), [x, y] = window.Geom.proj([p.lon, p.lat]), day = okDay(c.day) ? c.day : A.today();
    c.state = 'adding'; update();
    const d = { id: null, name: c.name, kind: Object.hasOwn(A.KINDS, c.kind) ? c.kind : 'other', status: 'been', rating: n, note: '', at: day, lon: p.lon, lat: p.lat, x, y, hood: w.hood, sub: w.sub, src: c.src === 'look' || c.src === 'guide' || c.src === 'find' ? 'search' : 'photo', where: c.where || '' };
    let r = null; const was = new Set(Object.keys(A.state.spots));
    const sid = await A.commitSpot(d, c.name, { stay: true, say: x => { r = x; } });
    const into = (r ? r.into : was.has(sid)) || [...was].some(id => !Object.hasOwn(A.state.spots, id)); // folded with a spot already there, whichever entry stays: not this Add's own, so no Undo
    const ph = canPhoto() && A.state.canWrite, run = {}; // not canWrite: the save failed and the log went read-only, so no photos for a spot that was not saved
    Object.assign(c, { state: 'done', sid, into, np: null, capped: false, up: ph, run }); B.focus = `[data-fp="see"][data-c="${c.id}"]`; update();
    if (A.addedSpot && !into && shown()) { B.scroll = A.panel.scrollTop; B.at = sid; A.addedSpot(sid, ph ? kinds(c.ph.filter(p => !tooBig(p)), ', ') : '', null, { run: () => undo(c, true), ok: undoOk(c, sid) }); } // on to the spot itself, its details open; the bar at its top leads back to the next one
    const told = () => !!A.addedPhotos && A.addedPhotos(sid, phLine(c)); // the banner is on screen and says how the photos went, with Undo, so no toast over the details
    const name = (own(A.state.spots, sid) || {}).name || c.name, nice = A.niceDate(day);
    if (!ph) { c.snap = snapOf(sid); update(); if (!told() && r) say(c, `${name} added · ${nice}. Photos not attached: ${noPhotos()}`, 7000); return; } // no r: a stamp earned or a place explored by this Add, whose toast stays (the done line says the photos part)
    const u = await upload(sid, c, !into);
    if (c.run !== run) return; // the card moved on meanwhile: it is not this Add's to draw (its photos came off if the spot is gone)
    Object.assign(c, { up: false, prog: null, np: u.got, nv: u.nv, capped: u.capped });
    c.snap = snapOf(sid); update(); if (u.gone || told()) return;
    say(c, `${name} ${c.into ? 'was in your log: visit added' : 'added'} · ${gotLine(c, false)}${bigTail(c)} · ${nice}${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, c.capped || c.big || c.unread || c.vdown || c.vfail ? 7000 : 6000);
  }
  const snapOf = sid => { const s = own(A.state.spots, sid); return s ? snap(s) : null; };
  function say(c, line, ms) { if (c.into) { A.toast(line, ms); return; } A.toast(line, ms, { label: 'Undo', run: () => undo(c) }); }
  // whether the banner's Undo can still take the Add back: the spot is as this Add saved it, nothing changed since
  function undoOk(c, sid) { const was = snapOf(sid); return () => A.state.canWrite && c.sid === sid && !!was && snapOf(sid) === was; }
  async function undo(c, sure) { // the spot and its photos go, unless it changed since (a rating, an edit, a sync) or the log went read-only; never while its photos go up
    if (c.state !== 'done' || c.into || c.up) return;
    const s = own(A.state.spots, c.sid); if (!s) { c.state = 'new'; update(); return; }
    if (!A.state.canWrite || (!sure && c.snap && snap(s) !== c.snap)) { A.toast(`${s.name} changed since. Open it to delete it`, 3200); return; }
    const sid = c.sid; Object.assign(c, { state: 'new', sid: null, np: null, run: null }); B.focus = `[data-fp="add"][data-c="${c.id}"]`;
    if (A.addedSpot && A.state.loc.spot === sid) open({ region: A.state.loc.region, hood: s.hood, sub: s.sub }); // undone from the spot's own page: back to the list first, over the place it was in
    await A.removeSpot(sid, { stay: true }); // app.js: out of the log, saved, then its photos removed
  }
  // an outing onto a road: one in the log as it is; one not yet is added first (explored on the outing's day; the lookup of its shape
  // can take a while, the card stays usable meanwhile and is left as it was when it fails: app.js toasts why). Then its photos, through
  // add(), so app.js pins each one where it was taken; the done line counts them by the same rule (within its ROAD_NEAR of the line)
  async function toRoad(c, k) {
    const x = c.rdRows && c.rdRows[k]; if (!x || finding() || c.state === 'adding' || c.state === 'done' || !A.state.canWrite) return;
    if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite || !B || !B.cards.includes(c)) return; }
    let rid = x.id || null, fresh = false;
    if (!rid) {
      const mine = B, was = new Set(Object.keys(A.roads())); c.finding = x.name; update(); // the whole list: every card's road rows wait, and this card's Add and Skip
      rid = await A.addRoad(x.r, A.areaOf(x.r.lon, x.r.lat), { st: 'been', at: okDay(c.day) ? c.day : A.today(), quiet: true });
      c.finding = null; fresh = !!rid && !was.has(rid); // (a road of that name added meanwhile is the log's own: 'was in your log')
      if (B !== mine || !B.cards.includes(c)) { const r = fresh && own(A.roads(), rid); if (r) A.toast(`${r.name} added to your log`, 5000); if (B) update(); return; } // other photos were picked meanwhile: the road is in the log all the same, and said
      if (!rid || !own(A.roads(), rid)) { update(); return; } // failed (said by app.js)
    }
    const r = own(A.roads(), rid); if (!r) return;
    const ph = canPhoto() && A.state.canWrite, run = {};
    Object.assign(c, { state: 'done', rid, rname: r.name, sid: null, into: !fresh, open: false, np: null, capped: false, pinned: 0, up: ph, run }); B.focus = `[data-fp="see-road"][data-c="${c.id}"]`; update();
    if (!ph) return;
    const u = await upload(null, c, false, rid);
    if (c.run !== run) return;
    const rd = own(A.roads(), rid), near = A.ROAD_NEAR || RD_NEAR;
    Object.assign(c, { up: false, prog: null, np: u.got, nv: u.nv, capped: u.capped, pinned: rd ? u.went.filter(p => Roads.snap(rd, p.lon, p.lat).d <= near).length : 0 }); update();
  }
  async function toSpot(c, n) { // a name picked from the log (Not this place): the day as a visit and the photos, on that spot. n: its stars, when it had none
    if (!own(A.state.spots, c.spot)) return; c.state = 'adding'; update(); if (n) await A.starIt(c.spot, n);
    const sp = own(A.state.spots, c.spot); if (!sp) { c.state = 'new'; update(); return; }
    const added = c.day && !visitsOf(sp).includes(c.day) ? await visit(c, true) : false;
    Object.assign(c, { state: 'done', sid: c.spot, into: true, np: null, up: canPhoto() }); update();
    if (!canPhoto()) { A.toast(`${sp.name}: ${added ? 'visit added' : 'already a visit that day'}. ${c.ph.some(p => p.v) ? 'Photos and videos' : 'Photos'} not attached: ${noPhotos()}`, 7000); return; }
    const u = await upload(c.spot, c, false);
    Object.assign(c, { up: false, prog: null, np: u.got, nv: u.nv, capped: u.capped }); update();
    A.toast(`${sp.name}: ${added ? 'visit added' : 'already a visit that day'} · ${words(u.got - u.nv, u.nv, ', ')}${bigTail(c)}${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, 5000);
  }
  async function starred(c, n) { // a star on an outing at a spot in the log that had none: the star, the day as a visit, the photos
    if (!A.state.canWrite || c.up) return; await A.starIt(c.spot, n); if (A.unrated(c.spot)) return; // (a tap while the name was asked for and not given)
    const ph = canPhoto() && c.np == null; await visit(c, ph); if (ph) await photosTo(c); else update();
  }
  async function visit(c, quiet) { // this outing's day as one more visit on the spot in the log
    if (!A.state.canWrite) return false; if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite) return false; }
    const sp = own(A.state.spots, c.spot); if (!sp || !okDay(c.day) || visitsOf(sp).includes(c.day)) return false;
    const was = { at: sp.at, visits: Array.isArray(sp.visits) ? sp.visits.slice() : null }, sn = s => JSON.stringify([s.at, s.visits || null]);
    const said = window.Lookback ? Lookback.photoDate(sp, c.day, 'add') : (sp.at = sp.at && sp.at > c.day ? sp.at : c.day, ''); if (said === null) return false;
    c.vdone = true; const now = sn(sp); A.render(); A.map.redraw(); A.persist();
    if (!quiet) A.toast(said || `${sp.name}: ${A.niceDate(c.day)} added as a visit`, 9000, { label: 'Undo', run: async () => { const s = own(A.state.spots, c.spot); if (!s || !A.state.canWrite || sn(s) !== now) return; s.at = was.at; if (was.visits) s.visits = was.visits; else delete s.visits; c.vdone = false; A.render(); A.map.redraw(); await A.persist(); } });
    return true;
  }
  async function photosTo(c) { // this outing's photos on the spot in the log, through the normal photo path
    const sp = own(A.state.spots, c.spot); if (!sp || !canPhoto() || c.up || !A.state.canWrite) return;
    if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite) return; }
    c.up = true; update();
    const u = await upload(c.spot, c, false);
    if (!u.n) { c.up = false; update(); A.toast(`${Photos.MAX} photos is the limit for a spot`, 3000); return; }
    Object.assign(c, { up: false, prog: null, np: u.got, nv: u.nv, capped: u.capped }); update();
    A.toast(`${sp.name}: ${gotLine(c, false)} added${bigTail(c)}${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, 4000);
  }
  // a pin for an outing: the map takes the tap (app.js placePending asks placed() first), then back to the list
  function startPin(c) {
    pinFor = c; stopFind(); c.sr = null; const st = A.state; st.placing = true; st.pending = null; A.stage.classList.add('placing'); if (A.isPhone()) A.sheet.set('peek');
    A.setHead({ eyebrow: 'Drop a pin', title: 'Tap the map', onBack: () => { pinFor = null; A.stopPlacing(); open(); }, tools: [] }); A.toast('Tap the map where it is', 3200); A.map.redraw();
  }
  function placed(xy) {
    if (!pinOn()) return false; const c = pinFor; pinFor = null; // a stale one (its pin drop left another way) is dropped, and the tap is the form's
    const [lon, lat] = window.Geom.unproj(xy[0], xy[1]), w = A.locate(lon, lat); A.stopPlacing(); document.getElementById('toast').classList.remove('on'); // the 'tap the map' hint is done
    Object.assign(c, { plat: lat, plon: lon, hood: w.hood || c.hood, sub: w.sub, spot: null, where: '', src: 'pin', open: true });
    if (c.typed && c.typed.trim() && !isLink(c.typed)) { c.name = c.typed.trim().slice(0, 80); c.open = false; B.focus = `[data-fp="add"][data-c="${c.id}"]`; } else { c.name = ''; B.focus = `[data-fp-name="${c.id}"]`; }
    open(); const el = A.panel.querySelector(`[data-c="${c.id}"]`); if (el) el.scrollIntoView({ block: 'center' });
    return true;
  }
  function onClick(e) {
    const b = e.target.closest('[data-fp]'); if (!b || !A.panel.contains(b) || b.disabled) return;
    const k = b.dataset.fp, c = card(b.dataset.c);
    if (k === 'pick') { if (B && !B.reading && left().length) open(); else pick(); return; }
    if (k === 'again') { pick(); return; }
    if (k === 'next') { open(); return; }
    if (k === 'rate') { rate(b.dataset.s, +b.dataset.r); return; }
    if (k === 'fold') { B.fold = !B.fold; B.focus = '[data-fp="fold"]'; paint(); return; }
    if (!c) return;
    if (k === 'add') add(c, b.dataset.r | 0); else if (k === 'star') starred(c, b.dataset.r | 0);
    else if (k === 'skip') { if (c.finding) return; c.state = 'skip'; c.open = false; const nx = left()[0]; B.focus = nx ? `[data-fp="add"][data-c="${nx.id}"],[data-fp="nameit"][data-c="${nx.id}"]` : '[data-fp="again"]'; paint(); }
    else if (k === 'alt-open') { c.open = !c.open; B.focus = `[data-fp="alt-open"][data-c="${c.id}"]`; promote(c); paint(); }
    else if (k === 'nameit') { c.open = true; B.focus = `[data-fp-name="${c.id}"]`; promote(c); paint(); }
    else if (k === 'alt') { const a = c.alts && c.alts[+b.dataset.a]; if (a) { name(c, a); B.focus = `[data-fp="alt"][data-c="${c.id}"][data-a="${b.dataset.a}"]`; paint(); } }
    else if (k === 'pin') startPin(c);
    else if (k === 'sr') pickFind(c, +b.dataset.k);
    else if (k === 'name') named(c);
    else if (k === 'undo') undo(c);
    else if (k === 'see') { if (!own(A.state.spots, c.sid)) return; B.scroll = A.panel.scrollTop; B.at = c.sid; A.go({ spot: c.sid }, { sheet: A.isPhone() ? 'full' : undefined }); A.panel.scrollTop = 0; } // the spot from its top: the bar first
    else if (k === 'visit') visit(c);
    else if (k === 'photos') photosTo(c);
    else if (k === 'road') toRoad(c, +b.dataset.r);
    else if (k === 'see-road') { if (!own(A.roads(), c.rid)) return; B.scroll = A.panel.scrollTop; A.go({ road: c.rid }, { sheet: A.isPhone() ? 'full' : undefined }); A.panel.scrollTop = 0; }
  }
  function promote(c) { if (c.state !== 'looking') return; if (B.q.includes(c)) B.q.splice(B.q.indexOf(c), 1); c.asked = true; B.q.unshift(c); pump(B); } // opened while waiting for its name: it is looked up next
  function named(c) {
    const el = A.panel.querySelector(`[data-fp-name="${c.id}"]`), raw = (el ? el.value : c.typed || '').replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim(); let v = raw.slice(0, 80);
    if (isLink(raw)) { const r = c.sr; if (r && r.st === 'done' && r.rows.length === 1) return pickFind(c, 0); if (r && r.term && r.st !== 'busy') v = r.term; else { if (el) el.focus(); return; } } // a link is never a name: its one place, or the name it gave; still being read, it waits
    if (!v) { if (el) el.focus(); return; } stopFind(); c.sr = null; const pinned = c.src === 'pin'; Object.assign(c, { name: v, typed: v, kind: 'other', src: pinned ? 'pin' : 'typed', spot: null, where: '', open: false }); if (!pinned) c.plat = c.plon = null; const s = sameSpot(c); if (s) c.spot = s; B.focus = `[data-fp="add"][data-c="${c.id}"]`; paint(); // a typed name goes at the middle of the outing, or at the pin dropped for it
  }
  function onKey(e) { const t = e.target; if (!t.dataset || !t.dataset.fpName) return; if (e.key === 'Enter') { e.preventDefault(); const c = card(t.dataset.fpName); if (c) named(c); } else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); const c = card(t.dataset.fpName); if (c) { c.open = false; B.focus = `[data-fp="${c.name ? 'alt-open' : 'nameit'}"][data-c="${c.id}"]`; paint(); } } }
  function onInput(e) { const t = e.target; if (t.dataset && t.dataset.fpName) { const c = card(t.dataset.fpName); if (c) { c.typed = t.value; findSoon(c); } } }
  async function rate(id, n) { // the star row on a spot just added: the rating, saved
    const sp = own(A.state.spots, id); if (!sp || !A.state.canWrite || !(n >= 1 && n <= 5)) return;
    if (A.needsName()) { await A.beforeWrite(); if (!own(A.state.spots, id)) return; }
    sp.rating = n; A.render(); A.map.redraw(); A.toast(`${sp.name}: ${A.VERDICT[n]}`, 2000); await A.persist();
  }

  // ---------- hooks for app.js ----------
  // the entry row in the add-a-spot form (a log that can be written only)
  function row(o) { // o.road: the + sheet's Road mode (only the small line changes)
    if (!A || !A.state.canWrite) return '';
    const n = B && !B.reading ? left().length : 0;
    return `<button type="button" class="fp-row" data-fp="pick"><span class="fp-fan" aria-hidden="true"><i></i><i></i></span><span class="fp-rt"><b>From your photos and videos</b><small>${n ? `${plural(n, 'place')} left from your last pick` : o && o.road ? 'We find the roads they were taken on' : 'We find the places in them'}</small></span><span class="fp-chev">${CHEV}</span></button>`;
  }
  // at the top of a spot opened from the list: how many are left and the next one, and Next back to the list where it was
  function bar(id) {
    if (!B || B.reading || B.at !== id) return '';
    const l = left(), nx = l[0];
    queueMicrotask(() => { const el = A.panel.querySelector('.fp-next'); if (el) el.querySelectorAll('img[data-fpth]').forEach(wantTh); }); // the thumbnails go in after the paint, so the panel's HTML stays the same
    const yours = B.nv ? 'your photos and videos' : 'your photos';
    return `<div class="fp-next">${nx ? thumbs(l.slice(0, 3).map(c => c.ph[0]), 3, 'sm') : ''}<span class="fp-rt"><b>${l.length ? `${plural(l.length, 'more', 'more')} from ${yours}` : 'That was the last one'}</b><small>${nx ? A.esc(`Next: ${nx.name || 'Somewhere in ' + (nx.hood || 'this part of the map')}${nx.day ? ', ' + A.niceDate(nx.day) : ''}`) : `Back to the list of ${yours}`}</small></span><button type="button" class="fp-tl on" data-fp="next">${nx ? 'Next' : 'List'}</button></div>`;
  }
  // under the stamp of a spot added from the list, until it is rated
  function stars(id) {
    const sp = own(A.state.spots, id); if (!B || !sp || sp.status !== 'been' || (sp.rating | 0) > 0 || !A.state.canWrite || !B.cards.some(c => c.sid === id && c.state === 'done' && !c.into)) return '';
    return `<div class="fp-rate" role="group" aria-label="How was it?"><span>How was it?</span><span class="fp-stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-fp="rate" data-s="${A.esc(id)}" data-r="${n}" aria-label="${n} star${n > 1 ? 's' : ''}: ${A.VERDICT[n]}">★</button>`).join('')}</span></div>`;
  }
  function init(o) {
    A = o;
    A.panel.addEventListener('click', onClick);
    A.panel.addEventListener('keydown', onKey);
    A.panel.addEventListener('input', onInput);
    A.panel.addEventListener('focusout', () => setTimeout(() => { if (B && B.dirty && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fpName)) { B.dirty = false; update(); } }, 0));
    A.panel.addEventListener('scroll', () => { if (B && A.state.view === VIEW && A.panel.querySelector('.fp')) B.scroll = A.panel.scrollTop; }, { passive: true });
  }
  // read(files): the picker's entry point (tests call it with File objects); debug: the batch as it stands, for tests
  const api = { init, row, view, away, bar, stars, placed, read, pick, gap: null, debug: { get batch() { return B; }, exifOf, thumbs: () => th.size, observing: () => !!io, get pin() { return pinFor; } } };
  return api;
})();
