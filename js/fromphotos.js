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
// app.js calls row() (the form), view(v) (render), away() (setHead), bar(id) and stars(id) (a spot's page) and placed(xy) (a map tap).
// init({ state, panel, stage, map, sheet, go, render, persist, beforeWrite, needsName, toast, setHead, esc, niceDate, today, isPhone,
// commitSpot, removeSpot, stopPlacing, locate, onMap, ownerKey, KINDS, GUIDE, VERDICT, nameKey, metres, okLL, SAME_M, photosOn, photoOpts })
window.FromPhotos = (() => {
  const VIEW = 'photos', HEAD = 131072, NEAR = 80, CHAIN = 150, ALTS = 250, ALTN = 5, GAP = 1100, TH = 192, POOL = 4, THMAX = 160;
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z"/></svg>';
  const NOPIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11zM4 4l16 16"/></svg>';
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
  const HELP = 'On iPhone, tap Options at the top of the photo picker and turn on Location, then pick the photos again.';
  let A = null, B = null, input = null, pinFor = null, io = null, seq = 0, hold = 0, held = null; // hold: uploads holding off the capture-date hook (held)
  const lanes = new Map(); // owner -> the upload running for it: one upload per spot at a time, so two never pass its cap together
  // B, the batch: { n files, k read, reading, ps: photos with a position on the map, noLoc, offMap, bad, cards, q: lookups waiting,
  // stop: lookups given up, looked: any lookup asked, fold: the in-log list open, scroll, at: the spot opened from the list, t0, t1 }
  // a photo: { f: File, i, lat, lon, t: capture time (ms, local), day 'YYYY-MM-DD' or '', o: EXIF orientation, th: [offset, length] of the
  // JPEG's own small thumbnail, or null }. A card (an outing): { id, ph, lat, lon (the middle), day, hood, state: 'looking' | 'new' |
  // 'log' | 'adding' | 'done' | 'skip', name, kind, src, plat, plon (the place's own position), where, spot (a spot in the log),
  // found (the lookup's places), open (Not this place), typed, sid (the spot Add made), into, np (photos attached), snap }
  const plural = (n, one, many) => n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many || one + 's');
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
  function releaseAll() { for (const i of [...th.keys()]) release(i); thQ.length = 0; }
  function showTh(img, e) { if (!e || !e.u) { img.removeAttribute('src'); return; } if (img.getAttribute('src') !== e.u) img.src = e.u; img.style.transform = e.r ? `rotate(${e.r}deg) scale(1.02)` : ''; }
  function wantTh(img) {
    const i = +img.dataset.fpth, p = B && B.all[i]; if (!p) return;
    const e = th.get(i); if (e) { th.delete(i); th.set(i, e); showTh(img, e); return; } // most recent last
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
  function observe(root) {
    if (io) io.disconnect(); io = null;
    const els = root.querySelectorAll('[data-fpths]'); if (!els.length) return;
    if (!window.IntersectionObserver) { els.forEach(el => { ask(el); el.querySelectorAll('img[data-fpth]').forEach(wantTh); }); return; }
    io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) ask(e.target); e.target.querySelectorAll('img[data-fpth]').forEach(img => { if (e.isIntersecting) wantTh(img); else { img.removeAttribute('src'); if (!document.querySelector(`img[data-fpth="${img.dataset.fpth}"][src]`)) release(+img.dataset.fpth); } }); } }, { root: A.panel, rootMargin: '400px 0px' }); // off screen: let go, unless another row shows the same photo
    els.forEach(el => io.observe(el));
  }
  // a card near the view that waits for its name: its lookup is queued now (an outing never scrolled to is never looked up)
  function ask(el) { const li = el.closest('li.fp-og[data-c]'), c = li && B && card(li.dataset.c); if (!c || c.state !== 'looking' || c.asked) return; c.asked = true; B.q.push(c); pump(B); }
  // up to k squares, the last one "+N" when there are more; src is filled by observe()
  const thumbs = (ps, k, cls) => { const n = Math.min(ps.length, k), more = ps.length - n; let h = ''; for (let j = 0; j < n; j++) h += `<span class="fp-th"><img data-fpth="${ps[j].i}" alt="">${j === n - 1 && more > 0 ? `<b>+${more}</b>` : ''}</span>`; return `<span class="fp-ths${cls ? ' ' + cls : ''}" data-fpths aria-hidden="true">${h}</span>`; };

  // ---------- reading, grouping, matching ----------
  function pick() {
    if (!A.state.canWrite) return;
    if (!input) { input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true }); input.setAttribute('data-fp-file', ''); input.addEventListener('change', () => { const fs = [...input.files]; input.value = ''; if (fs.length) read(fs); }); document.body.appendChild(input); } // one input for the page, outside the panel (iOS loses the picked files of an input that left the page)
    input.click();
  }
  async function read(files) {
    files = [...(files || [])]; if (!files.length) return;
    releaseAll(); const mine = B = { n: files.length, k: 0, reading: true, all: [], ps: [], noLoc: 0, offMap: 0, bad: 0, cards: [], q: [], stop: false, looked: false, fold: false, scroll: 0, at: null, t0: performance.now() };
    open(); let next = 0, painted = 0;
    const tick = () => { if (painted) return; painted = requestAnimationFrame(() => { painted = 0; if (B !== mine) return; const r = A.panel.querySelector('.fp-read'); if (!r) return; const bar = r.querySelector('.bar'); bar.firstElementChild.style.width = (mine.k / mine.n * 100).toFixed(1) + '%'; bar.setAttribute('aria-valuenow', mine.k); bar.setAttribute('aria-valuetext', `${mine.k.toLocaleString('en-US')} of ${mine.n.toLocaleString('en-US')}`); r.querySelector('small b').textContent = mine.k.toLocaleString('en-US'); }); };
    const worker = async () => {
      while (next < files.length && B === mine) {
        const i = next++, f = files[i]; let x = null;
        try { x = await exifOf(f); } catch (e) { x = null; } // a file that cannot be read at all
        if (B !== mine) return;
        if (!x || !x.img) mine.bad++;
        else if (x.lat == null) mine.noLoc++;
        else if (!A.onMap(x.lon, x.lat)) mine.offMap++;
        else { const p = { f, i: mine.all.length, lat: x.lat, lon: x.lon, t: x.t || 0, day: okDay(x.day) ? x.day : '', o: x.o || 1, th: x.th || null }; mine.all.push(p); mine.ps.push(p); }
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
    return (c.alts = out);
  }

  // ---------- the review list ----------
  function open() { pinFor = null; A.go(A.state.loc, { view: VIEW, fly: false, replace: true, sheet: A.isPhone() ? 'full' : undefined }); }
  function back() { if (A.state.draft) A.go(A.state.loc, { view: 'log', fly: false, replace: true }); else A.go(A.state.loc, { replace: true, fly: false }); } // to the form it was opened from
  function head() {
    const n = left().length, cards = B && !B.reading ? B.cards.filter(c => c.state !== 'skip') : [];
    const title = !B ? 'From your photos' : B.reading ? `Reading ${plural(B.n, 'photo')}…` : n ? `${plural(n, 'place')} to log` : cards.some(c => c.state === 'done') ? 'All logged' : B.cards.length ? 'Nothing new to log' : 'No places found';
    A.setHead({ eyebrow: 'Add from photos', title: A.esc(title), onBack: back });
  }
  function cardHtml(c) {
    if (c.state === 'done') return doneHtml(c);
    const looking = c.state === 'looking', busy = c.state === 'adding', w = A.state.canWrite ? '' : ' disabled';
    const where = c.hood || 'this part of the map', title = !c.name ? `Somewhere in <b>${A.esc(where)}</b>` : c.src === 'typed' || c.src === 'pin' ? `<b>${A.esc(c.name)}</b>` : `Looks like <b>${A.esc(c.name)}</b>`; // a name typed here is not a guess
    const meta = [c.name ? c.hood : '', c.day ? dayName(c.day) : 'No date', plural(c.ph.length, 'photo')].filter(Boolean).map(A.esc).join(' · ') + (c.spot ? ' · in your log' : '');
    const alt = c.open ? altHtml(c) : '';
    const main = c.name ? `<button type="button" class="btn primary fp-add" data-fp="add" data-c="${c.id}"${w}${busy ? ' disabled aria-busy="true"' : ''}>${busy ? 'Adding…' : 'Add'}</button>` : `<button type="button" class="btn primary fp-add" data-fp="nameit" data-c="${c.id}"${w}>Name it</button>`;
    const other = c.name ? `<button type="button" class="fp-tl${c.open ? ' on' : ''}" data-fp="alt-open" data-c="${c.id}" aria-expanded="${c.open}">Not this place</button>` : '';
    return `<li class="fp-og" data-c="${c.id}">${thumbs(c.ph, 4)}<p class="fp-gl">${title}</p><p class="fp-gm">${meta}${looking ? '<span class="fp-look"> · Looking up the name…</span>' : ''}</p>${alt}<div class="fp-ga">${main}${other}<button type="button" class="fp-tl fp-skip" data-fp="skip" data-c="${c.id}">Skip</button></div></li>`;
  }
  function altHtml(c) {
    const alts = altsOf(c), on = a => !!c.name && A.nameKey(a.name) === A.nameKey(c.name);
    return `<ul class="fp-alt" aria-label="Places near where these were taken">${alts.map((a, k) => `<li><button type="button" data-fp="alt" data-c="${c.id}" data-a="${k}" aria-pressed="${on(a)}"><span class="fp-rd"></span><span class="fp-an">${A.esc(a.name)}${a.spot ? '<small>in your log</small>' : ''}</span><span class="fp-ad">${far(a.d)}</span></button></li>`).join('')}`
      + `<li><button type="button" data-fp="pin" data-c="${c.id}" aria-pressed="${c.src === 'pin' && !c.name}"><span class="fp-rd"></span><span class="fp-an">Somewhere else: drop a pin</span></button></li>`
      + `<li class="fp-nm"><input type="text" data-fp-name="${c.id}" maxlength="80" placeholder="Or type its name" aria-label="Name of this place" enterkeyhint="done" autocomplete="off" value="${A.esc(c.typed || '')}"><button type="button" class="btn" data-fp="name" data-c="${c.id}">Use</button></li></ul>`;
  }
  function doneHtml(c) {
    const s = own(A.state.spots, c.sid), nm = s ? s.name : c.name, d = A.niceDate(c.day || A.today());
    const ph = c.up ? 'Adding photos…' : c.np != null ? (c.capped ? `${c.np} of ${plural(c.ph.length, 'photo')} (${window.Photos ? Photos.MAX : 8} is the limit for a spot)` : c.np ? plural(c.np, 'photo') : 'No photos attached') : `Photos not attached: ${noPhotos()}`;
    const line = c.into ? `Visit on ${d} added · ${ph}` : `${ph} · ${d}`;
    return `<li class="fp-og fp-done" data-c="${c.id}"><button type="button" class="fp-dl" data-fp="see" data-c="${c.id}"${s ? '' : ' disabled'}><span class="fp-ck">${TICK}</span><span class="fp-dt"><b>${A.esc(nm)}</b> ${c.into ? 'was in your log' : 'added'}<small>${A.esc(line)}</small></span><span class="fp-chev">${CHEV}</span></button>${c.into || !s || c.up ? '' : `<button type="button" class="fp-tl fp-undo" data-fp="undo" data-c="${c.id}">Undo</button>`}</li>`;
  }
  function logHtml(c) { // an outing at a spot in the log: its day as a visit (when it is not one yet) and its photos
    const sp = own(A.state.spots, c.spot); if (!sp) return '';
    const v = visitsOf(sp), has = !c.day || v.includes(c.day), w = A.state.canWrite ? '' : ' disabled';
    const meta = [c.day ? dayName(c.day) : 'No date', plural(c.ph.length, 'photo'), c.day && has ? (c.vdone ? 'visit added' : 'already a visit') : ''].filter(Boolean).join(' · ');
    const acts = (has ? '' : `<button type="button" class="fp-tl" data-fp="visit" data-c="${c.id}"${w}>Add this day as a visit</button>`) + (!canPhoto() ? '' : c.np != null ? `<span class="fp-ok">${A.esc(plural(c.np, 'photo'))} added</span>` : `<button type="button" class="fp-tl" data-fp="photos" data-c="${c.id}"${w}${c.up ? ' disabled' : ''}>${c.up ? 'Adding…' : 'Add these photos'}</button>`);
    return `<li class="fp-lg" data-c="${c.id}">${thumbs(c.ph, 3, 'sm')}<div class="fp-lt"><p class="fp-ln">${A.esc(sp.name)}</p><p class="fp-gm">${A.esc(meta)}</p>${acts ? `<div class="fp-ga sm">${acts}</div>` : ''}</div></li>`;
  }
  function listHtml() {
    const cards = B.cards.filter(c => c.state !== 'skip' && c.state !== 'log'), logs = inLog(), news = B.cards.filter(c => c.state !== 'log').length;
    const total = B.n, sub = [logs.length ? `${new Set(logs.map(c => c.spot)).size} already in your log` : '', B.noLoc ? `${plural(B.noLoc, 'photo')} with no location` : '', B.offMap ? `${B.offMap} off the map` : '', B.bad ? `${B.bad} not readable` : ''].filter(Boolean).join(' · ');
    const help = B.noLoc >= 3 && B.noLoc * 5 >= total; // a fifth or more without a position: likely the picker left it out
    const note = B.q.length || B.looked || B.cards.some(c => c.state === 'looking') ? 'Your photos stay on this phone. To name a place, its position (not the photo) is looked up.' : 'Your photos stay on this phone until you add a place.';
    if (!B.cards.length) return `<div class="fp-empty"><p class="fp-big">${B.noLoc === total ? `None of ${total === 1 ? 'this photo' : 'these ' + plural(total, 'photo')} has a location` : 'No places in these photos'}</p><p>${A.esc(sub || 'Nothing to place.')}</p>${B.noLoc ? `<p class="fp-help">${HELP}</p>` : ''}<div class="fp-foot"><button type="button" class="btn primary" data-fp="again">Choose other photos</button></div></div>`;
    const lg = logs.length ? `<li><button type="button" class="row fp-fold" data-fp="fold" aria-expanded="${B.fold}">${thumbs(logs.slice(0, 3).map(c => c.ph[0]), 3, 'sm')}<span class="nm">${A.esc(foldName(logs))}<small>Add their ${plural(logs.reduce((s, c) => s + c.ph.length, 0), 'photo')} and visit dates</small></span><span class="rt"><span class="chev"></span></span></button></li>${B.fold ? logs.map(logHtml).join('') : ''}` : '';
    const nl = B.noLoc ? `<li><div class="row fp-nl"><span class="fp-ths sm" aria-hidden="true"><span class="fp-th nl">${NOPIN}</span></span><span class="nm">${plural(B.noLoc, 'photo')} with no location<small>${help ? HELP : 'Screenshots and saved photos, most likely. Log those by hand.'}</small></span></div></li>` : '';
    return `<p class="fp-tally"><b>${total.toLocaleString('en-US')}</b> ${total === 1 ? 'photo' : 'photos'}<i>·</i><b>${news}</b> new ${news === 1 ? 'place' : 'places'}</p>${sub ? `<p class="fp-sub">${A.esc(sub)}</p>` : ''}<p class="fp-note">${LOCK}<span>${note}</span></p>`
      + (cards.length ? `<ul class="fp-ogs">${cards.map(cardHtml).join('')}</ul>` : `<p class="empty fp-none">${logs.length ? 'Every place in these photos is in your log already.' : 'Nothing left to log here.'}</p>`)
      + (lg || nl ? `${lg ? `<h3>Already in your log <span class="n">${logs.length}</span></h3>` : '<h3>Not placed</h3>'}<ul class="rows fp-rows">${lg}${nl}</ul>` : '')
      + `<div class="fp-foot"><button type="button" class="fp-tl" data-fp="again">Choose other photos</button></div>`;
  }
  function foldName(logs) { const names = [...new Set(logs.map(c => { const s = own(A.state.spots, c.spot); return s ? s.name : ''; }).filter(Boolean))]; return names.length > 3 ? names.slice(0, 3).join(', ') + ` and ${names.length - 3} more` : names.join(', '); }
  // the panel: painted whole (the scroll and the focus kept), its thumbnails filled for the rows on screen
  function paint() {
    head();
    const p = A.panel, top = p.querySelector('.fp') ? p.scrollTop : B ? B.scroll : 0, a = document.activeElement, key = a && p.contains(a) && a.dataset ? (a.dataset.fpName ? `[data-fp-name="${a.dataset.fpName}"]` : a.dataset.fp ? `[data-fp="${a.dataset.fp}"]${a.dataset.c ? `[data-c="${a.dataset.c}"]` : ''}${a.dataset.a ? `[data-a="${a.dataset.a}"]` : ''}` : null) : null;
    const typed = a && a.dataset && a.dataset.fpName ? [a.selectionStart, a.selectionEnd] : null;
    p.innerHTML = `<div class="fp">${!B ? `<p class="lead">Pick photos from your camera roll: where and when each was taken suggests the places to log.</p><button type="button" class="btn primary" data-fp="again">Choose photos</button>` : B.reading ? `<div class="fp-read"><div class="progress"><div class="bar" role="progressbar" aria-label="Photos read" aria-valuemin="0" aria-valuemax="${B.n}" aria-valuenow="${B.k}" aria-valuetext="${B.k.toLocaleString('en-US')} of ${B.n.toLocaleString('en-US')}"><i style="width:${(B.k / B.n * 100).toFixed(1)}%"></i></div><small><b>${B.k.toLocaleString('en-US')}</b> of ${B.n.toLocaleString('en-US')}</small></div><p class="fp-note">${LOCK}<span>Only where and when each photo was taken is read. Nothing leaves this phone.</span></p></div>` : listHtml()}</div>`;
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
  // (app.js photoTaken, which moves a one-visit spot's date to the photos' day) is held off meanwhile: the list offers that day as a
  // visit itself. Held by a count: with two uploads at once it comes back only when the last one ends (or throws)
  async function attach(owner, files) {
    const ids = []; let rest = files.slice(), miss = 0;
    if (!hold++) { const o = A.photoOpts(); held = (o && o.onTaken) || null; if (held) Photos.init({ onTaken: null }); }
    try {
      while (rest.length) {
        const got = await Photos.add(owner, rest).catch(() => []); ids.push(...got);
        if (got.length >= rest.length) break;
        if (!got.length && ++miss >= 2) break; if (got.length) miss = 0; // two failures in a row on a first file: not the file, the network
        rest = rest.slice(got.length + 1);
      }
    } finally { if (!--hold && held) { Photos.init({ onTaken: held }); held = null; } }
    return ids;
  }
  async function room(owner) { const have = await Photos.list(owner).then(l => l.length, () => 0); return Math.max(0, Photos.MAX - have); }
  // an outing's photos onto a spot, after any upload to that spot still running (one at a time, so two never pass its cap together).
  // fresh: a spot this Add made, all its room free. Its spot gone by the end (deleted meanwhile): what went up comes off again.
  // { got, n: the room there was, capped, gone }
  function upload(sid, ps, fresh) {
    const owner = A.ownerKey.spot(sid), run = async () => {
      const n = fresh ? Photos.MAX : await room(owner), ids = n ? await attach(owner, ps.slice(0, n).map(q => q.f)) : [];
      if (!Object.hasOwn(A.state.spots, sid)) { for (const id of ids) Photos.remove(owner, id).catch(() => {}); return { got: 0, n, capped: false, gone: true }; } // best effort
      return { got: ids.length, n, capped: ps.length > n, gone: false };
    };
    const p = (lanes.get(owner) || Promise.resolve()).then(run), t = p.catch(() => {}); lanes.set(owner, t); t.then(() => { if (lanes.get(owner) === t) lanes.delete(owner); });
    return p;
  }
  async function add(c) { // a new spot: Been on that day, its kind guessed, no rating; then its photos
    if (!A.state.canWrite || c.state === 'adding' || !c.name) return;
    if (c.spot) return toSpot(c);
    if (A.needsName()) { await A.beforeWrite(); if (!A.state.canWrite || !B || !B.cards.includes(c)) return; }
    const p = at(c), w = A.locate(p.lon, p.lat), [x, y] = window.Geom.proj([p.lon, p.lat]), day = okDay(c.day) ? c.day : A.today();
    c.state = 'adding'; update();
    const d = { id: null, name: c.name, kind: Object.hasOwn(A.KINDS, c.kind) ? c.kind : 'other', status: 'been', rating: 0, note: '', at: day, lon: p.lon, lat: p.lat, x, y, hood: w.hood, sub: w.sub, src: c.src === 'look' || c.src === 'guide' ? 'search' : 'photo', where: c.where || '' };
    let r = null; const was = new Set(Object.keys(A.state.spots));
    const sid = await A.commitSpot(d, c.name, { stay: true, say: x => { r = x; } });
    const into = (r ? r.into : was.has(sid)) || [...was].some(id => !Object.hasOwn(A.state.spots, id)); // folded with a spot already there, whichever entry stays: not this Add's own, so no Undo
    const ph = canPhoto() && A.state.canWrite, run = {}; // not canWrite: the save failed and the log went read-only, so no photos for a spot that was not saved
    Object.assign(c, { state: 'done', sid, into, np: null, capped: false, up: ph, run }); B.focus = `[data-fp="see"][data-c="${c.id}"]`; update();
    const name = (own(A.state.spots, sid) || {}).name || c.name, nice = A.niceDate(day);
    if (!ph) { c.snap = snapOf(sid); update(); if (r) say(c, `${name} added · ${nice}. Photos not attached: ${noPhotos()}`, 7000); return; } // no r: a stamp earned or a place explored by this Add, whose toast stays (the done line says the photos part)
    const u = await upload(sid, c.ph, !into);
    if (c.run !== run) return; // the card moved on meanwhile: it is not this Add's to draw (its photos came off if the spot is gone)
    Object.assign(c, { up: false, np: u.got, capped: u.capped });
    c.snap = snapOf(sid); update(); if (u.gone) return;
    say(c, `${name} ${c.into ? 'was in your log: visit added' : 'added'} · ${c.capped ? u.got + ' of ' + plural(c.ph.length, 'photo') : plural(u.got, 'photo')} · ${nice}${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, c.capped ? 7000 : 6000);
  }
  const snapOf = sid => { const s = own(A.state.spots, sid); return s ? snap(s) : null; };
  function say(c, line, ms) { if (c.into) { A.toast(line, ms); return; } A.toast(line, ms, { label: 'Undo', run: () => undo(c) }); }
  async function undo(c) { // the spot and its photos go, unless it changed since (a rating, an edit, a sync) or the log went read-only; never while its photos go up
    if (c.state !== 'done' || c.into || c.up) return;
    const s = own(A.state.spots, c.sid); if (!s) { c.state = 'new'; update(); return; }
    if (!A.state.canWrite || (c.snap && snap(s) !== c.snap)) { A.toast(`${s.name} changed since. Open it to delete it`, 3200); return; }
    const sid = c.sid; Object.assign(c, { state: 'new', sid: null, np: null, run: null }); B.focus = `[data-fp="add"][data-c="${c.id}"]`;
    await A.removeSpot(sid, { stay: true }); // app.js: out of the log, saved, then its photos removed
  }
  async function toSpot(c) { // a name picked from the log (Not this place): the day as a visit and the photos, on that spot
    const sp = own(A.state.spots, c.spot); if (!sp) return;
    c.state = 'adding'; update();
    const added = c.day && !visitsOf(sp).includes(c.day) ? await visit(c, true) : false;
    Object.assign(c, { state: 'done', sid: c.spot, into: true, np: null, up: canPhoto() }); update();
    if (!canPhoto()) { A.toast(`${sp.name}: ${added ? 'visit added' : 'already a visit that day'}. Photos not attached: ${noPhotos()}`, 7000); return; }
    const u = await upload(c.spot, c.ph, false);
    Object.assign(c, { up: false, np: u.got, capped: u.capped }); update();
    A.toast(`${sp.name}: ${added ? 'visit added' : 'already a visit that day'} · ${plural(u.got, 'photo')}${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, 5000);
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
    const u = await upload(c.spot, c.ph, false);
    if (!u.n) { c.up = false; update(); A.toast(`${Photos.MAX} photos is the limit for a spot`, 3000); return; }
    Object.assign(c, { up: false, np: u.got, capped: u.capped }); update();
    A.toast(`${sp.name}: ${c.capped ? u.got + ' of ' + plural(c.ph.length, 'photo') : plural(u.got, 'photo')} added${c.capped ? ` (${Photos.MAX} is the limit for a spot)` : ''}`, 4000);
  }
  // a pin for an outing: the map takes the tap (app.js placePending asks placed() first), then back to the list
  function startPin(c) {
    pinFor = c; const st = A.state; st.placing = true; st.pending = null; A.stage.classList.add('placing'); if (A.isPhone()) A.sheet.set('peek');
    A.setHead({ eyebrow: 'Drop a pin', title: 'Tap the map', onBack: () => { pinFor = null; A.stopPlacing(); open(); }, tools: [] }); A.toast('Tap the map where it is', 3200); A.map.redraw();
  }
  function placed(xy) {
    if (!pinOn()) return false; const c = pinFor; pinFor = null; // a stale one (its pin drop left another way) is dropped, and the tap is the form's
    const [lon, lat] = window.Geom.unproj(xy[0], xy[1]), w = A.locate(lon, lat); A.stopPlacing(); document.getElementById('toast').classList.remove('on'); // the 'tap the map' hint is done
    Object.assign(c, { plat: lat, plon: lon, hood: w.hood || c.hood, sub: w.sub, spot: null, where: '', src: 'pin', open: true });
    if (c.typed && c.typed.trim()) { c.name = c.typed.trim().slice(0, 80); c.open = false; B.focus = `[data-fp="add"][data-c="${c.id}"]`; } else { c.name = ''; B.focus = `[data-fp-name="${c.id}"]`; }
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
    if (k === 'add') add(c);
    else if (k === 'skip') { c.state = 'skip'; c.open = false; const nx = left()[0]; B.focus = nx ? `[data-fp="add"][data-c="${nx.id}"],[data-fp="nameit"][data-c="${nx.id}"]` : '[data-fp="again"]'; paint(); }
    else if (k === 'alt-open') { c.open = !c.open; B.focus = `[data-fp="alt-open"][data-c="${c.id}"]`; promote(c); paint(); }
    else if (k === 'nameit') { c.open = true; B.focus = `[data-fp-name="${c.id}"]`; promote(c); paint(); }
    else if (k === 'alt') { const a = c.alts && c.alts[+b.dataset.a]; if (a) { name(c, a); B.focus = `[data-fp="alt"][data-c="${c.id}"][data-a="${b.dataset.a}"]`; paint(); } }
    else if (k === 'pin') startPin(c);
    else if (k === 'name') named(c);
    else if (k === 'undo') undo(c);
    else if (k === 'see') { if (!own(A.state.spots, c.sid)) return; B.scroll = A.panel.scrollTop; B.at = c.sid; A.go({ spot: c.sid }, { sheet: A.isPhone() ? 'full' : undefined }); A.panel.scrollTop = 0; } // the spot from its top: the bar first
    else if (k === 'visit') visit(c);
    else if (k === 'photos') photosTo(c);
  }
  function promote(c) { if (c.state !== 'looking') return; if (B.q.includes(c)) B.q.splice(B.q.indexOf(c), 1); c.asked = true; B.q.unshift(c); pump(B); } // opened while waiting for its name: it is looked up next
  function named(c) { const el = A.panel.querySelector(`[data-fp-name="${c.id}"]`), v = (el ? el.value : c.typed || '').replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!v) { if (el) el.focus(); return; } const pinned = c.src === 'pin'; Object.assign(c, { name: v, typed: v, kind: 'other', src: pinned ? 'pin' : 'typed', spot: null, where: '', open: false }); if (!pinned) c.plat = c.plon = null; const s = sameSpot(c); if (s) c.spot = s; B.focus = `[data-fp="add"][data-c="${c.id}"]`; paint(); } // a typed name goes at the middle of the outing, or at the pin dropped for it
  function onKey(e) { const t = e.target; if (!t.dataset || !t.dataset.fpName) return; if (e.key === 'Enter') { e.preventDefault(); const c = card(t.dataset.fpName); if (c) named(c); } else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); const c = card(t.dataset.fpName); if (c) { c.open = false; B.focus = `[data-fp="${c.name ? 'alt-open' : 'nameit'}"][data-c="${c.id}"]`; paint(); } } }
  function onInput(e) { const t = e.target; if (t.dataset && t.dataset.fpName) { const c = card(t.dataset.fpName); if (c) c.typed = t.value; } }
  async function rate(id, n) { // the star row on a spot just added: the rating, saved
    const sp = own(A.state.spots, id); if (!sp || !A.state.canWrite || !(n >= 1 && n <= 5)) return;
    if (A.needsName()) { await A.beforeWrite(); if (!own(A.state.spots, id)) return; }
    sp.rating = n; A.render(); A.map.redraw(); A.toast(`${sp.name}: ${A.VERDICT[n]}`, 2000); await A.persist();
  }

  // ---------- hooks for app.js ----------
  // the entry row in the add-a-spot form (a log that can be written only)
  function row() {
    if (!A || !A.state.canWrite) return '';
    const n = B && !B.reading ? left().length : 0;
    return `<button type="button" class="fp-row" data-fp="pick"><span class="fp-fan" aria-hidden="true"><i></i><i></i></span><span class="fp-rt"><b>From your photos</b><small>${n ? `${plural(n, 'place')} left from your last pick` : 'We find the places in them'}</small></span><span class="fp-chev">${CHEV}</span></button>`;
  }
  // at the top of a spot opened from the list: how many are left and the next one, and Next back to the list where it was
  function bar(id) {
    if (!B || B.reading || B.at !== id) return '';
    const l = left(), nx = l[0];
    queueMicrotask(() => { const el = A.panel.querySelector('.fp-next'); if (el) el.querySelectorAll('img[data-fpth]').forEach(wantTh); }); // the thumbnails go in after the paint, so the panel's HTML stays the same
    return `<div class="fp-next">${nx ? thumbs(l.slice(0, 3).map(c => c.ph[0]), 3, 'sm') : ''}<span class="fp-rt"><b>${l.length ? `${plural(l.length, 'more', 'more')} from your photos` : 'That was the last one'}</b><small>${nx ? A.esc(`Next: ${nx.name || 'Somewhere in ' + (nx.hood || 'this part of the map')}${nx.day ? ', ' + A.niceDate(nx.day) : ''}`) : 'Back to the list of your photos'}</small></span><button type="button" class="fp-tl on" data-fp="next">${nx ? 'Next' : 'List'}</button></div>`;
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
