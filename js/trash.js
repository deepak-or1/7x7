// Recently deleted: a deleted spot or photo waits 30 days, with an Undo right after the delete and a Restore until then.
//
// Where it lives. On the shared log, beside it at logs/<key>-tr (Sync.trash): s/<spotId> = { spot, at, by? } holds the deleted spot
// whole, and p/<owner>/<photoId> = { at, by? } lists a deleted photo, whose bytes stay where they are, so a restore uploads nothing.
// Not inside the log record: a phone on older code saves the record whole with only the parts it knows, so a part of the record it
// has never heard of would be dropped by its next save, and a mark inside a spot would show the spot to it as live. It never touches
// the sibling. A delete writes the trash entry first and then takes the spot out of the log (a save of that one entry), so a failure
// between the two leaves the spot in both places, and a spot that is live in the log always wins: Recently deleted leaves it out and
// nothing removes it. That is also what happens when a phone on older code that had not heard of the delete saves the spot back.
// A phone on this code that had not heard of it saves only what it changed itself (js/sync.js), so the spot stays deleted there.
// Elsewhere (on this browser only, 'local'; inside the Claude artifact, 'db', this device only) it is kept in localStorage.
// After 30 days a device that may write deletes it for good: the entry, and the spot's photos once the log is read again and the
// spot is still not in it. On the shared log the 30 days count from the later of the entry's date and the day this device first
// saw the entry, so a wrong clock on either phone can only make that later.
// init(o): o = { state, panel, go, render, refresh, persist, setHead, toast, esc, who, cleanName, ownerKey, KINDS, removeSpot }
window.Trash = (() => {
  const DAYS = 30, DAY = 864e5, PMAX = 400;
  const ID = /^[^.$#[\]/\u0000-\u001f\u007f]{1,256}$/; // a name the database takes
  const BAD = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);
  const okId = k => typeof k === 'string' && ID.test(k) && !BAD.has(k);
  const okSpotId = k => okId(k) && !/^[hr]-/.test(k); // h-… and r-… name a place's and a road's photos (js/app.js ownerKey): never a spot, so nothing here can reach them
  const okAt = s => typeof s === 'string' && s.length <= 40 && isFinite(Date.parse(s)) ? s : null;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const dict = () => Object.create(null);
  const name24 = s => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '';

  // ---------- the rules, no page needed (tools/log-save-test.cjs) ----------
  // clean: the node as read (anyone with the link writes it): { s: { id: { spot, at, by } }, p: { owner: { id: { at, by } } } }, maps without a prototype
  function clean(raw) {
    const out = { s: dict(), p: dict() }, r = isObj(raw) ? raw : {};
    const s = isObj(r.s) ? r.s : {}, p = isObj(r.p) ? r.p : {};
    for (const id of Object.keys(s)) { const e = s[id], at = isObj(e) && okAt(e.at); if (!okSpotId(id) || !at || !isObj(e.spot) || typeof e.spot.name !== 'string') continue; const spot = Object.assign({}, e.spot); if ('also' in spot) { const a = Array.isArray(spot.also) ? [...new Set(spot.also.filter(x => okSpotId(x) && x !== id))].slice(0, 50) : []; if (a.length) spot.also = a; else delete spot.also; } out.s[id] = { spot, at, by: name24(e.by) }; }
    for (const o of Object.keys(p)) { if (!okId(o) || !isObj(p[o])) continue; for (const id of Object.keys(p[o])) { const e = p[o][id], at = isObj(e) && okAt(e.at); if (okId(id) && id.length <= 64 && at) (out.p[o] || (out.p[o] = dict()))[id] = { at, by: name24(e.by) }; } }
    return out;
  }
  // the deleted spots Recently deleted shows, newest first: a spot that is live in the log is not deleted, whatever the entry says
  const spotsShown = (node, live) => Object.keys(node.s).filter(id => !Object.hasOwn(live, id)).sort((a, b) => node.s[b].at.localeCompare(node.s[a].at) || (a < b ? -1 : 1));
  const since = (at, seen) => Math.max(Date.parse(at), seen || 0);
  const ripe = (at, seen, now) => now - since(at, seen) > DAYS * DAY;
  const daysLeft = (at, seen, now) => Math.min(DAYS, Math.max(0, Math.ceil((since(at, seen) + DAYS * DAY - now) / DAY)));

  // ---------- where it is kept ----------
  let A = null, api = null, node = { s: dict(), p: dict() }, booted = null;
  const S = () => A.state;
  const where = () => S().store === 'sync' ? (api ? 'sync' : null) : S().store === 'local' || S().store === 'db' ? S().store : null;
  const lsKey = () => where() === 'sync' ? 'sbs-trash-' + api.key : where() === 'db' ? 'sbs-trash-db' : 'sbs-trash';
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(node)); } catch (e) {} };
  const fromLocal = () => { try { node = clean(JSON.parse(localStorage.getItem(lsKey()))); } catch (e) { node = clean(null); } };
  // when this device first saw each entry (shared log only): s:<id>, p:<owner>/<id>
  let seenM = null;
  const seenKey = () => 'sbs-trash-seen-' + api.key;
  function seen(k) {
    if (where() !== 'sync') return 0;
    if (!seenM) { seenM = dict(); try { const r = JSON.parse(localStorage.getItem(seenKey())); if (isObj(r)) for (const x of Object.keys(r)) if (Number.isFinite(r[x])) seenM[x] = r[x]; } catch (e) {} }
    if (!(k in seenM)) { seenM[k] = Date.now(); saveSeen(); }
    return seenM[k];
  }
  function saveSeen() { // only the entries still there
    if (!seenM) return; const now = dict(); for (const id of Object.keys(node.s)) if (seenM['s:' + id]) now['s:' + id] = seenM['s:' + id];
    for (const o of Object.keys(node.p)) for (const id of Object.keys(node.p[o])) { const k = 'p:' + o + '/' + id; if (seenM[k]) now[k] = seenM[k]; }
    seenM = now; try { localStorage.setItem(seenKey(), JSON.stringify(seenM)); } catch (e) {}
  }
  const rec = (at, by) => by ? { at, by } : { at };
  async function putSpot(id, e) { if (where() === 'sync') await api.put(id, Object.assign({ spot: e.spot }, rec(e.at, e.by))); node.s[id] = e; keep(); }
  async function dropSpot(id) { if (where() === 'sync') await api.del(id); delete node.s[id]; keep(); }

  function init(o) { A = o; }
  // the shared log: its trash api, and the photo hooks (a photo deleted from the lightbox waits here too)
  function connect(a) {
    api = a; seenM = null; fromLocal(); // the last copy seen, so a photo in here never flashes before the read lands
    if (window.Photos) Photos.init({ hidden, onDelete: hidePhoto });
  }
  // a record of the log has come in (the shared log, or the artifact's), or the local log is loaded: the first time, the trash is
  // read and the 30-day clean-up runs; later, on the shared log, read again when the record's spots are not the ones they were
  let ids = '', soon = 0;
  function logIn() { clearTimeout(soon); soon = setTimeout(logged, 300); }
  function logged() {
    const w = where(); if (!w) return;
    const now = Object.keys(S().spots).sort().join('\n'), first = booted !== (w === 'sync' ? api.key : w);
    if (first) { booted = w === 'sync' ? api.key : w; if (w !== 'sync') { fromLocal(); shown(); } }
    if (w === 'sync' && (first || now !== ids)) read();
    ids = now;
    if (first) setTimeout(purge, 800); // (on the shared log it reads the trash again itself first)
  }
  function read() {
    if (where() !== 'sync') return Promise.resolve();
    const a = api;
    return a.all().then(raw => { // true once the trash here is the database's
      if (a !== api) return false;
      const was = node; node = clean(raw); keep(); if (seenM) saveSeen();
      for (const o of new Set([...Object.keys(was.p), ...Object.keys(node.p)])) if (JSON.stringify(was.p[o] || {}) !== JSON.stringify(node.p[o] || {})) redrawOwner(o);
      shown(); return true;
    }, e => { console.warn('trash read failed', e); return false; });
  }
  function shown() { // what shows the trash follows it: its page, the Settings button and the photo count there
    if (S().view === 'trash') A.render();
    else if (S().view === 'settings') { // in place: the name field keeps its focus
      const b = A.panel.querySelector('#trash-btn'), n = count(); if (b) { b.hidden = !n; b.textContent = 'Recently deleted' + (n ? ' · ' + n : ''); }
      const p = A.panel.querySelector('#st-photos'); if (p && A.storage) A.storage(p);
    }
  }
  const redrawOwner = o => { if (window.Photos && Photos.refresh) { try { Photos.refresh(o); } catch (e) {} } };

  // ---------- spots ----------
  async function spot(id) { // the spot page's Delete
    const st = S(); if (!Object.hasOwn(st.spots, id) || !st.canWrite) return;
    if (!okSpotId(id) || !where()) return A.removeSpot(id); // a name the trash cannot hold: deleted the old way
    const sp = st.spots[id], { _xy, ...copy } = sp, by = A.who();
    try { await putSpot(id, { spot: JSON.parse(JSON.stringify(copy)), at: new Date().toISOString(), by }); }
    catch (e) { console.warn('trash write failed', e); A.toast('Could not delete it. Try again.', 3000); return; }
    if (!Object.hasOwn(st.spots, id)) return; // gone meanwhile
    delete st.spots[id]; A.go({ hood: sp.hood, sub: sp.sub }, { replace: true, fly: false }); A.refresh();
    await A.persist(); // a save that fails is sent again (js/app.js); until then the spot is live in the shared log and wins there
    A.toast(`${sp.name} removed`, 6000, { label: 'Undo', run: () => restore(id, true) });
  }
  async function restore(id, back) {
    const st = S(), e = node.s[id]; if (!e || !st.canWrite) return;
    if (!Object.hasOwn(st.spots, id)) st.spots[id] = JSON.parse(JSON.stringify(e.spot)); // the same id: its photos come back with it
    if (back) A.go({ spot: id }, { replace: true }); else A.refresh();
    const ok = await A.persist(); if (ok === false) return; // live here, sent again later; the entry stays until the log has it
    try { await dropSpot(id); } catch (err) { console.warn('trash entry not removed', err); } // left behind, it is hidden: the spot is live
    if (!back) shown();
    A.toast(`${e.spot.name} is back`);
  }
  // the entry, then (shared log) its photos and those of the entries folded into it, once the log read now has none of them live
  async function forever(id, quiet) {
    const st = S(), e = node.s[id]; if (!e || !st.canWrite) return;
    try { await dropSpot(id); } catch (err) { if (!quiet) A.toast('Could not delete it. Try again.', 3000); return; }
    if (!quiet) { shown(); A.toast('Deleted for good'); }
    if (where() !== 'sync' || !window.Photos) return;
    const olds = [id].concat(Array.isArray(e.spot.also) ? e.spot.also : []).filter(o => okSpotId(o) && !Object.hasOwn(st.spots, o) && !Object.hasOwn(node.s, o) && !Object.keys(st.spots).some(k => Array.isArray(st.spots[k].also) && st.spots[k].also.includes(o)));
    for (const o of olds) {
      let live; try { live = await api.alive(o); } catch (err) { continue; } // not known: its photos stay (an orphan, never a loss)
      if (live !== null || Object.hasOwn(S().spots, o)) continue;
      const ow = A.ownerKey.spot(o);
      try { await Photos.removeAll(ow); } catch (err) {}
      if (node.p[ow]) { for (const pid of Object.keys(node.p[ow])) await api.delPhoto(ow, pid).catch(() => {}); delete node.p[ow]; keep(); }
    }
  }

  // ---------- photos (shared log only) ----------
  function hidden(o, id) { return where() === 'sync' && typeof o === 'string' && typeof id === 'string' && !!node.p[o] && Object.hasOwn(node.p[o], id); }
  async function hidePhoto(o, id, isV) {
    if (where() !== 'sync' || !S().canWrite || !okId(o) || !okId(id)) throw new Error('not available');
    const at = new Date().toISOString(), by = A.who();
    await api.putPhoto(o, id, rec(at, by));
    (node.p[o] || (node.p[o] = dict()))[id] = { at, by }; keep(); redrawOwner(o);
    A.toast(isV ? 'Video removed' : 'Photo removed', 6000, { label: 'Undo', run: () => restorePhoto(o, id) });
  }
  const unlist = (o, id) => { if (node.p[o]) { delete node.p[o][id]; if (!Object.keys(node.p[o]).length) delete node.p[o]; } keep(); };
  async function restorePhoto(o, id) {
    if (!hidden(o, id) || !S().canWrite) return;
    try { await api.delPhoto(o, id); } catch (e) { A.toast('Could not restore the photo. Try again.', 3000); return; }
    unlist(o, id); redrawOwner(o); shown(); A.toast('Photo is back');
  }
  async function photoForever(o, id, quiet) {
    if (!hidden(o, id) || !S().canWrite || !window.Photos) return;
    try { await Photos.list(o).catch(() => {}); await Photos.remove(o, id); await api.delPhoto(o, id); } // its order known first, so the delete takes it out of the order too
    catch (e) { if (!quiet) A.toast('Could not delete the photo. Try again.', 3000); return; }
    unlist(o, id); if (!quiet) { shown(); A.toast('Deleted for good'); }
  }

  // ---------- the clean-up: older than 30 days, on a device that may write ----------
  let purging = false, purgedAt = 0;
  async function purge() {
    if (purging || !S().canWrite || !where()) return; purging = true; purgedAt = Date.now();
    try {
      // the shared log: only on the trash as the database holds it now, never on the copy this device kept (another phone may have
      // restored an entry and deleted it again since), and each spot's entry is read once more just before it goes
      if (where() === 'sync' && !(await read())) { purging = false; return; }
      const now = Date.now(); let n = 0;
      for (const id of Object.keys(node.s)) if (ripe(node.s[id].at, seen('s:' + id), now)) {
        if (where() === 'sync') { const cur = await api.one(id).catch(() => undefined); if (!isObj(cur) || cur.at !== node.s[id].at) continue; } // restored or deleted again meanwhile: it stays
        if (Object.hasOwn(S().spots, id)) await dropSpot(id).catch(() => {}); else await forever(id, true); n++;
      }
      if (where() === 'sync') for (const o of Object.keys(node.p)) for (const id of Object.keys(node.p[o] || {})) {
        const e = node.p[o] && node.p[o][id]; if (!e || !ripe(e.at, seen('p:' + o + '/' + id), now)) continue;
        const cur = await api.photo(o, id).catch(() => undefined); if (!isObj(cur) || cur.at !== e.at) continue; // restored or changed on another phone meanwhile: it stays
        await photoForever(o, id, true); n++;
      }
      if (n) shown();
    } catch (e) { console.warn('trash clean-up failed', e); }
    purging = false;
  }

  // ---------- the page ----------
  let ask = null; // the item whose "Delete for good" waits for a yes
  const photoCount = () => where() === 'sync' ? Object.keys(node.p).reduce((n, o) => n + Object.keys(node.p[o]).length, 0) : 0; // the photos in here
  const count = () => spotsShown(node, S().spots).length + photoCount();
  const button = () => { const n = count(); return `<button type="button" class="btn sm" id="trash-btn" data-view="trash"${n ? '' : ' hidden'}>Recently deleted${n ? ' · ' + n : ''}</button>`; };
  const left = (at, k) => { const d = daysLeft(at, seen(k), Date.now()); return d <= 1 ? 'goes for good within a day' : d + ' days left'; };
  const by = n => n ? 'removed by ' + n : 'removed';
  function btns(k, what) {
    const e = A.esc(k);
    return ask === k ? `<div class="actions tr-ask"><span>${what}</span><button type="button" class="btn sm tr-yes" data-tr="yes" data-k="${e}">Delete for good</button><button type="button" class="btn sm quiet" data-tr="no" data-k="${e}">Keep</button></div>`
      : `<div class="actions"><button type="button" class="btn sm" data-tr="restore" data-k="${e}">Restore</button><button type="button" class="btn sm quiet tr-bad" data-tr="forever" data-k="${e}">Delete for good</button></div>`;
  }
  function view(v) {
    if (v !== 'trash') return false;
    const st = S(), esc = A.esc, w = st.canWrite, K = A.KINDS;
    A.setHead({ eyebrow: 'Settings', title: 'Recently deleted', onBack: () => { ask = null; A.go(st.loc, { view: 'settings', replace: true, fly: false }); } });
    if (w && Date.now() - purgedAt > 60000) purge();
    const ids = spotsShown(node, st.spots), photos = [];
    if (where() === 'sync') for (const o of Object.keys(node.p)) for (const id of Object.keys(node.p[o])) photos.push({ o, id, at: node.p[o][id].at, by: node.p[o][id].by });
    photos.sort((a, b) => b.at.localeCompare(a.at));
    const of = o => { for (const id of Object.keys(st.spots)) if (A.ownerKey.spot(id) === o) return st.spots[id].name; for (const id of Object.keys(node.s)) if (A.ownerKey.spot(id) === o) return node.s[id].spot.name + ' (removed)'; return ''; };
    A.panel.innerHTML = `<p class="lead">Removed spots${where() === 'sync' ? ' and photos' : ''} wait here for ${DAYS} days, then go for good.</p>`
      + (ids.length ? `<h3>Spots <span class="n">${ids.length}</span></h3><ul class="rows tr-list">${ids.map(id => {
        const e = node.s[id], sp = e.spot, k = Object.hasOwn(K, sp.kind) ? K[sp.kind] : K.other;
        return `<li><div class="row"><span class="ic" style="--c:${k.c}"></span><span class="nm">${esc(sp.name)}<small>${esc([k.label + (sp.status === 'want' ? ', want to go' : ''), sp.sub || sp.hood, by(e.by), left(e.at, 's:' + id)].filter(Boolean).join(' · '))}</small></span></div>${w ? btns('s:' + id, 'Its photos go too, and this cannot be undone.') : ''}</li>`;
      }).join('')}</ul>` : '')
      + (photos.length ? `<h3>Photos <span class="n">${photos.length}</span></h3><ul class="rows tr-list">${photos.slice(0, PMAX).map(x => {
        const nm = of(x.o);
        return `<li><div class="row"><span class="tr-th"><img alt="" data-o="${esc(x.o)}" data-id="${esc(x.id)}"></span><span class="nm">${esc(nm ? 'Photo of ' + nm : 'Photo')}<small>${esc([by(x.by), left(x.at, 'p:' + x.o + '/' + x.id)].join(' · '))}</small></span></div>${w ? btns('p:' + x.o + '/' + x.id, 'The photo goes for good, and this cannot be undone.') : ''}</li>`;
      }).join('')}</ul>` : '')
      + (!ids.length && !photos.length ? '<p class="empty">Nothing here.</p>' : '')
      + (w ? '' : '<p class="empty tr-ro">This log is read-only here.</p>');
    A.panel.querySelectorAll('[data-tr]').forEach(b => b.addEventListener('click', () => act(b.dataset.tr, b.dataset.k)));
    thumbs();
    const f = ask && A.panel.querySelector('.tr-ask [data-tr="no"]'); if (f) f.focus({ preventScroll: true });
    return true;
  }
  function act(a, k) {
    if (a === 'forever') { ask = k; A.render(); return; }
    if (a === 'no') { ask = null; A.render(); return; }
    ask = null;
    const kind = k.slice(0, 2), rest = k.slice(2), j = rest.lastIndexOf('/');
    if (kind === 's:') { if (a === 'restore') restore(rest, false); else if (a === 'yes') forever(rest); }
    else if (kind === 'p:') { const o = rest.slice(0, j), id = rest.slice(j + 1); if (a === 'restore') restorePhoto(o, id); else if (a === 'yes') photoForever(o, id); }
    A.render();
  }
  const thumbCache = new Map();
  function thumbs() { // each removed photo's thumb, read once (an older photo without one: its full copy)
    const pa = A.photoApi && A.photoApi(); if (!pa) return;
    A.panel.querySelectorAll('.tr-th img[data-o]').forEach(img => {
      const k = img.dataset.o + '/' + img.dataset.id, put = d => { if (typeof d === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(d) && img.isConnected) img.src = d; };
      if (!thumbCache.has(k)) thumbCache.set(k, pa.thumb(img.dataset.o, img.dataset.id).then(t => t && t.d ? t : pa.get(img.dataset.o, img.dataset.id)).then(r => r && r.d, () => null));
      thumbCache.get(k).then(put);
    });
  }
  const holds = o => where() === 'sync' && !!node.p[o] && Object.keys(node.p[o]).length > 0; // an owner with photos in here
  return { init, connect, logIn, read, spot, view, button, hidden, holds, photoCount, _: { clean, spotsShown, ripe, daysLeft, DAYS } };
})();
