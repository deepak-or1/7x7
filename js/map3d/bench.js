// The 3D map's measuring tools, for a real phone: ?m3d-stats=1 shows a small readout of the frames the engine draws while the map
// moves, and keeps a log of the long ones to copy; ?m3d-bench=1 is the phone check: opened on a phone it measures the map by itself for about two minutes and sends the result beside the log. index.html loads this
// file only with one of those in the address, after the 3D map's own files and before the app; it uses the engine's debug members (stats, bench, tune, onDraw, memory), window.__sbs and, for the phone check, what
// the map's modules hand the engine (their materials). Without the switches it is not loaded, and nothing here runs.
(function () {
  'use strict';
  const QS = location.search, BENCH = /[?&]m3d-bench=1(?:&|$)/.test(QS), STATS = /[?&]m3d-stats=1(?:&|$)/.test(QS);
  if (!BENCH && !STATS) return;
  const M3D = window.M3D = window.M3D || {};
  const now = () => performance.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 500); });
  const r1 = v => v == null || !isFinite(v) ? '-' : (+v).toFixed(1);
  const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const pad = (s, n) => { s = String(s); return s.length >= n ? s + ' ' : s + ' '.repeat(n - s.length); };
  const mk = (tag, s, text) => { const el = document.createElement(tag); el.style.cssText = s || ''; if (text != null) el.textContent = text; return el; };
  // the device facts that head the phone check's log and the readout's
  const facts = () => { const sw = (QS.match(/[?&]m3d-[a-z0-9]+=[^&]*/gi) || []).map(s => s.slice(1)).join(' ');
    return ['switches in the address: ' + sw, 'commit: ' + (window.SBS_COMMIT || document.documentElement.getAttribute('data-commit') || 'not known (the page carries no build stamp)'), 'user agent: ' + navigator.userAgent, `screen ${screen.width}x${screen.height}, window ${innerWidth}x${innerHeight}, device pixel ratio ${window.devicePixelRatio || 1}`]; };
  // the screen's refresh: 60 requestAnimationFrame gaps (at most 6 s), and the line that reports their middle
  const refresh = stop => new Promise(res => { const g = []; let last = 0; const tick = t => { if (last) g.push(t - last); last = t; if (g.length >= 60 || (stop && stop())) return res(g); requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(() => res(g), 6000); });
  const refreshLine = g => { const mid = pct(g, .5); return `refresh rate: ${r1(1000 / mid)} Hz (middle of ${g.length} idle frame gaps: ${r1(mid)} ms)`; };
  // the engine's log of a frame (onDraw's fourth argument, js/map3d.js frameRec): the gap since the frame before at a screen refresh, what
  // moved the map, the time in each part of the draw that ran in it, the rest of the gap (outside the 3D draw: event handlers, timers, layout, paint, the GPU), what happened
  // How many times this page was opened in this tab in the last two minutes (the times kept in the tab's own sessionStorage, nothing else; sent nowhere except in a phone check's result): a browser short of memory ends
  // the page and opens it again by itself, so three or more says it is doing that. Counted once, when this file loads
  const OPENS = (() => { try { const k = 'sbs-m3d-opens', t = Date.now(), l = JSON.parse(sessionStorage.getItem(k) || '[]').filter(x => typeof x === 'number' && t - x < 120000 && x <= t); l.push(t); sessionStorage.setItem(k, JSON.stringify(l.slice(-20))); return l.length; } catch (e) { return 0; } })();
  // The last page with the readout on in this tab, as its readout last saw it (kept in the tab's own sessionStorage; sent nowhere except in a phone check's result). A page the browser ends for want of memory says nothing as
  // it goes, so this is the only account of it: what it held, how long it had been open, and whether it was ever told it was closing (pagehide: a reload or a move to another page tells it; a
  // browser that ends the page does not). Read once, when this file loads; then this page's own is written at once, without figures (early), so that a page ended before its readout first
  // looked is not passed over for the one before it; with figures each time the readout asks the map what it holds, 2 s apart at least (lastSave), and at pagehide
  const LAST_K = 'sbs-m3d-last', T_OPEN = Math.round((typeof performance === 'object' && performance.timeOrigin) || Date.now()), LAST = (() => { try { const v = JSON.parse(sessionStorage.getItem(LAST_K) || 'null'); return v && typeof v.t === 'number' && typeof v.open === 'number' ? v : null; } catch (e) { return null; } })();
  let lastAt = 0, lastRec = { t: Date.now(), open: T_OPEN, early: true, hid: !!document.hidden, bye: false }; const lastPut = () => { try { sessionStorage.setItem(LAST_K, JSON.stringify(lastRec)); } catch (e) {} }; lastPut();
  // (geo: the scene's vertex and index arrays as the graphics card holds them; page: of those, what the page holds as well, with the landmarks' points it keeps apart; pack: the packed copies of the rest, js/map3d/models.js letGo.
  // With ?m3d-phone=old, or where nothing can be let go, page is geo and pack 0)
  const pageOf = M => M.letGo ? M.geometryPage + M.letGo.points : M.geometry, lastSave = (M, s) => { const t = Date.now(); if (!M || !s || t - lastAt < 2000) return; lastAt = t; lastRec = { t, open: T_OPEN, geo: M.geometry, page: pageOf(M), pack: M.letGo ? M.letGo.packed : 0, tg: M.targets, tris: s.triangles, calls: s.calls, q: s.quality, pr: s.pr, alive: M.alive, lost: M.lost, hid: !!document.hidden, bye: false }; lastPut(); };
  try { window.addEventListener('pagehide', () => { lastRec.bye = true; lastPut(); });   // (a page kept by the browser and shown again goes on: pageshow)
    window.addEventListener('pageshow', e => { if (e.persisted) { lastRec.bye = false; lastRec.hid = !!document.hidden; lastPut(); } });
    document.addEventListener('visibilitychange', () => { if (!lastRec.bye) { lastRec.hid = !!document.hidden; lastPut(); } }); } catch (e) {}   // (after pagehide it is hidden because it is closing: what it was before stands)
  const lastLine = () => { const L = LAST, sec = ms => Math.round(ms / 1000), n = v => typeof v === 'number' && isFinite(v) ? v : '-', m = v => typeof v === 'number' && isFinite(v) ? mb(v) : '-';
    if (!L) return 'the last page with the readout on in this tab: no record (this is the first, or the record could not be kept or read)';
    const end = `${L.hid ? 'hidden' : 'on screen'}; ${L.bye ? 'it was told it was closing (a reload, or a move to another page)' : 'it was never told it was closing (the browser ended it, or the tab was closed)'}`, when = `its record was last written ${sec(T_OPEN - L.t)} s before this page opened, ${sec(L.t - L.open)} s after it had opened itself`;
    if (L.early) return `the last page with the readout on in this tab: ${when}; it ended before its readout first looked at the map, so there are no figures; ${end}`;
    const al = L.alive && typeof L.alive === 'object' ? Object.keys(L.alive).map(k => `${k} ${L.alive[k]}`).join(', ') : '-';
    return `the last page with the readout on in this tab: ${when} (written when the readout asks the map what it holds, not while the map moves); it held geometry ${m(L.geo)} MB on the graphics card${typeof L.page === 'number' ? `, ${m(L.page)} MB of it in the page as well and ${m(L.pack)} MB packed,` : ''} and render targets about ${m(L.tg)} MB, drew ${n(L.tris)} triangles in ${n(L.calls)} draw calls at quality ${n(L.q)}, pixel ratio ${n(L.pr)}; alive: ${al}; lost contexts ${n(L.lost)}; ${end}`; };
  // the map's own account of what it holds (js/map3d.js memory): two lines for the readout, four for the log
  const mb = b => Math.round(b / 1048576), memOf = m => { try { return m.memory ? m.memory() : null; } catch (e) { return null; } };
  const unitsText = M => { const ks = Object.keys(M.units).sort((a, b) => M.units[b] - M.units[a]); return ks.length ? ks.map(k => `${k} ${M.units[k]}` + (M.unitsMoving[k] != null ? ` (${M.unitsMoving[k]})` : '') + (M.unitsOver && M.unitsOver[k] ? ` [${M.unitsOver[k]} of ${M.unitsCount[k]}]` : '')).join(', ') : 'none yet'; };
  const memLines = M => M ? [`memory: geometry alive ${mb(M.geometry)} MB (the highest seen by the readout ${mb(M.geometryPeak)} MB, which looks only with the map at rest and at a copy of this log; the scene's vertex and index arrays, ${M.letGo ? `on the graphics card; ${mb(pageOf(M))} MB of it held by the page as well, and ${mb(M.letGo.packed)} MB packed, for a lost context; read back since the page opened: ${M.letGo.back} arrays, ${mb(M.letGo.backBytes)} MB, ${M.letGo.backMs} ms` : 'held once more by the GPU'}), render targets about ${mb(M.targets)} MB (shadow map ${mb(M.targetsBy.shadow)}, the frame's stages ${mb(M.targetsBy.stages)}; worked out from their sizes)`,
    'alive: ' + Object.keys(M.alive).map(k => `${k} ${M.alive[k]}`).join(', '),
    `longest single piece of work by kind since the page opened, ms (in round brackets: while the map moved; in square brackets: how many were over 4 ms while it moved or 8 ms at rest, of how many; "past its turn": how long a pump ran on after its time was up): ${unitsText(M)}`,
    `quality governor: judged ${M.judged} frames of a moving map and left out ${M.leftOut} in which something was being made; level now ${M.level}`,
    `lost contexts: ${M.lost}; this page was opened ${OPENS || 'an unknown number of'} time${OPENS === 1 ? '' : 's'} in this tab in the last two minutes (3 or more: the browser is ending the page and opening it again)` + (M.phone ? '' : '; m3d-phone=old'), lastLine()] : ['memory: not given by this build'];
  const PARTS = ['prep', 'scene', 'render', 'over', 'pump'], outside = r => r.gap - PARTS.reduce((s, k) => s + r.ms[k], 0);
  const evText = ev => Object.keys(ev || {}).map(k => { const v = ev[k]; return k === 'bytes' ? `${Math.round(v / 1024)} kB` : k === 'pumpTimers' ? `pump timers ${r1(v)} ms` : k === 'shadowBefore' ? `shadow ${v} ms before` : k + (v === 1 && /^(paint|lift|readout)$/.test(k) ? '' : ' ' + (Array.isArray(v) ? v.join('>') : v)); }).join(', ');
  const LONG_KEY = '(gap: since the frame before; prep: before the scene (camera, places, lifts, governor, pixel ratio); scene: the scene updated; render: drawn; over: the names layer; pump: buildings made; outside: the gap less those five, everything outside the 3D draw (the app\'s and the engine\'s event handlers and timers, the browser\'s layout and paint, the GPU), "pump timers" among it: buildings made between frames at rest; bytes: of the buildings made; direct: draws done outside a screen refresh (a resize, the warm-up), their times added in; shadow N ms before: the shadows were last drawn that long before this frame\'s draw began (shadow 1: in it); readout: this readout\'s text was updated in the gap)';
  const LONG_HEAD = pad('time s', 8) + pad('mode', 8) + pad('gap', 7) + PARTS.map(k => pad(k, 7)).join('') + pad('outside', 8) + 'what happened';
  const longLine = (r, t0) => pad(((r.t - t0) / 1000).toFixed(2), 8) + pad(r.mode, 8) + pad(r1(r.gap), 7) + PARTS.map(k => pad(r1(r.ms[k]), 7)).join('') + pad(r1(outside(r)), 8) + evText(r.ev);
  // the hand-copy fallback where the clipboard refuses: the text in a box, selected
  const selectAll = (ta, text) => { ta.focus(); ta.select(); try { ta.setSelectionRange(0, text.length); } catch (e) {} };

  // the map, once the app has made it: the 3D engine when it is ready, or null (the flat map, or no answer within 30 s)
  async function mapReady() {
    const t0 = now();
    while (now() - t0 < 30000) {
      const S = window.__sbs, m = S && S.map;
      if (m && !m.is3d) return null;
      if (m && m.is3d && m.stats && m.stats(true).ready) return m;
      await sleep(200);
    }
    return null;
  }

  // ---- the readout (?m3d-stats=1): the frames drawn while the map moves or animates, over the last two seconds; and a log of the long ones ----
  // A gap counts when the frame before asked for this one at once (rec.asked): a frame started by a touch or a timer after a pause (a finger
  // at rest, the ambient motion's own pace) is not a long frame. Kept: the last 300 gaps over 25 ms, and running totals by what moved the map
  function readout(m) {
    // (the readout and the button in one column, so the button follows the readout without its height being measured)
    const col = mk('div', 'position:fixed;z-index:9000;left:12px;top:60px;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:4px;');
    const box = mk('div', 'pointer-events:none;background:rgba(10,14,20,.72);color:#fff;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;padding:4px 7px;border-radius:6px;white-space:pre;');
    box.className = 'm3d-stats'; box.setAttribute('aria-hidden', 'true');
    const copy = mk('button', 'pointer-events:auto;background:rgba(244,239,230,.92);color:#111;font:600 11px/1 system-ui,-apple-system,sans-serif;padding:6px 10px;border:0;border-radius:6px;', 'Copy log');
    copy.type = 'button'; copy.className = 'm3d-stats-copy'; col.append(box, copy); document.body.appendChild(col);
    const menu = document.getElementById('areas-menu'), hideCopy = () => { copy.style.display = menu && !menu.hidden ? 'none' : ''; }; // (hidden while the areas menu is open: a tap there is the menu's)
    if (menu) new MutationObserver(hideCopy).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
    const place = () => { hideCopy(); const a = document.getElementById('areas'), r = a && a.getBoundingClientRect(); if (r && r.width) { col.style.left = Math.round(r.left) + 'px'; col.style.top = Math.round(r.bottom + 6) + 'px'; } }; // (a layout read: only with the map at rest)
    const gaps = [], LOG = [], TOT = {}, t0 = now(); let over = 0, rate = null, rateBusy = false, upd = false, shownAt = 0; const prev = m.onDraw;
    m.onDraw = (t, mv, only, rec) => { if (prev) prev(t, mv, only, rec); if (rec && upd) { rec.ev.readout = 1; upd = false; } // (the gap in which the readout's text changed says so)
      if (rec && rec.mode !== 'still') { const T = TOT[rec.mode] || (TOT[rec.mode] = { n: 0, g: [], o25: 0, o50: 0, left: 0 });
        if (!rec.asked || rec.gap > 1000) T.left++; // (over 1 s: the page was hidden or paused)
        else { T.n++; T.g.push(rec.gap); if (T.g.length > 60000) T.g.splice(0, 10000); if (rec.gap > 50) T.o50++; if (rec.gap > 25) { T.o25++; over++; LOG.push(Object.assign({ t }, rec)); if (LOG.length > 300) LOG.shift(); }
          if (rec.gap < 250) gaps.push([t, rec.gap]); } }
      while (gaps.length && t - gaps[0][0] > 2000) gaps.shift(); };
    // the text: every half second with the map at rest (and where the areas chip is read again), at most once a second while it moves or animates
    const show = () => {
      const t = now(), s = m.stats(true), busy = s.moving || (m.restMs && m.restMs() < 500); if (busy && t - shownAt < 1000) return; if (busy) shownAt = t; else place(); // (shownAt: the last change while busy)
      const g = gaps.filter(e => t - e[0] <= 2000).map(e => e[1]), sum = g.reduce((a, b) => a + b, 0); upd = true;
      box.textContent = (g.length ? `${r1(g.length / (sum / 1000))} fps  mid ${r1(pct(g, .5))}  worst ${r1(Math.max.apply(null, g))} ms` : 'at rest') + `\n>25 ms: ${over}  q ${s.quality}  pr ${s.pr}\ntris ${s.triangles}  calls ${s.calls}` + memShort(busy, s);
    };
    // (two more lines: the geometry alive and the highest seen by this readout, the render targets; the pages opened in two minutes and the contexts lost. Asked of the map with it at rest only: the last answer while it moves)
    let memS = ''; const memShort = (busy, s) => { if (!busy || !memS) { const M = memOf(m); lastSave(M, s); if (M) memS = `\ngeo ${mb(M.geometry)} MB (highest seen ${mb(M.geometryPeak)}), in page ${mb(pageOf(M))}  targets ${mb(M.targets)} MB\nopens/2 min: ${OPENS}  lost ctx: ${M.lost}`; } return memS; };
    // the log as plain text: the device facts, the totals by what moved the map, the long frames, newest last
    const text = () => { const s = m.stats(true), out = ['3D map frame log, ' + new Date().toISOString()].concat(facts());
      out.push('GPU: ' + (s.gpu || 'not given'), rate && rate.length ? refreshLine(rate) + (rateBusy ? ', measured while the map was busy' : ', measured with the map at rest') : 'refresh rate: not measured yet');
      out.push(`now: quality ${s.quality}, pixel ratio ${s.pr}, ${s.triangles} triangles, ${s.calls} draw calls, shadow redraws since the page opened ${s.shadowDraws}; the readout started ${Math.round((now() - t0) / 1000)} s ago (times below: s since the page opened)`, ...memLines(memOf(m)), '');
      out.push('frames by what moved the map (gap between two frames at a screen refresh, ms; counted when the frame before asked for it at once):', '  ' + pad('mode', 9) + pad('frames', 8) + pad('middle', 8) + pad('95th', 8) + pad('over 25', 9) + pad('over 50', 9) + 'not counted (started by a touch or a timer after a pause, or a gap over 1 s: the page hidden or paused)');
      const ks = Object.keys(TOT); if (!ks.length) out.push('  (none yet: move the map)');
      for (const k of ks) { const T = TOT[k]; out.push('  ' + pad(k, 9) + pad(T.n, 8) + pad(r1(pct(T.g, .5)), 8) + pad(r1(pct(T.g, .95)), 8) + pad(T.o25, 9) + pad(T.o50, 9) + T.left); }
      out.push('', `the long frames (gap over 25 ms), the last ${LOG.length} of ${over}, newest last; ms`, LONG_KEY, '  ' + LONG_HEAD);
      for (const r of LOG) out.push('  ' + longLine(r, 0)); if (!LOG.length) out.push('  (none yet)');
      return out.join('\n'); };
    window.__m3dLog = text;
    // the copy inside the tap; where the clipboard refuses, the text in a box, selected, to copy by hand
    const byHand = t => { document.querySelectorAll('.m3d-log').forEach(e => e.remove()); const p = mk('div', 'position:fixed;z-index:9001;left:0;right:0;bottom:0;height:50vh;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));background:rgba(12,16,22,.94);color:#f4efe6;font:14px/1.4 system-ui,-apple-system,sans-serif;border-radius:16px 16px 0 0;');
      p.className = 'm3d-log'; const ta = mk('textarea', 'flex:1;min-height:0;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;background:#fff;color:#111;border-radius:8px;'), close = mk('button', 'min-height:44px;font:600 15px system-ui,sans-serif;border:1px solid rgba(255,255,255,.4);border-radius:12px;background:transparent;color:#f4efe6;', 'Close');
      ta.value = t; ta.readOnly = true; close.type = 'button'; close.addEventListener('click', () => p.remove()); p.append(mk('div', 'font-weight:700;', 'Selected: copy it by hand'), ta, close); document.body.appendChild(p); selectAll(ta, t); };
    copy.addEventListener('click', () => { const t = text(); try { navigator.clipboard.writeText(t).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy log'; }, 1500); }, () => byHand(t)); } catch (e) { byHand(t); } });
    show(); setInterval(show, 500);
    // the refresh rate, once the map rests and the streaming queues are empty (at most 15 s, then measured anyway)
    (async () => { await sleep(1000); const w0 = now(); rateBusy = true; while (now() - w0 < 15000) { const s = m.stats(true); if (!s.moving && !s.fabric.queue && !s.real.queue) { rateBusy = false; break; } await sleep(250); } rate = await refresh(); })();
  }

  // every requestAnimationFrame gap from now until the returned stop() is called
  function recorder() { const g = []; let last = 0, on = true; const tick = t => { if (!on) return; if (last) g.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return () => { on = false; return g; }; }

  // ---- the phone check (?m3d-bench=1) ----
  // One link, opened on a phone, and nothing asked of whoever holds it: the page runs STEPS by itself in about two minutes, over a few loads of itself, sends what it measured beside the log and says
  // so. Kept from load to load in the tab's own sessionStorage: where the plan is and the results so far (CK), and a mark a second (CB), so that a page the browser ended in the middle of a step is
  // told by the next one, which notes it and goes on; that step is tried once more at the end, and then given up.
  // It leaves nothing behind on the phone: while it runs no write to localStorage is let through (the prefs, the log's copy, its key), and the app has no shared log (window.Sync says it is not ready:
  // no stream, no name asked for, no save). The one thing written is logs/<key>-bn/<run>, and only where the phone had a key before
  const CK = 'sbs-m3d-check', CB = 'sbs-m3d-check-beat', OLD = 'm3d-night=old&m3d-far=old', TRIES = 2, LATE = 115, BUDGET = 200, LOADS = 16, MAX = 95000, LOST = 'the WebGL context was lost', CUT = 'cut at its time limit', NOMAP = 'no 3D map';
  // q: the switches its load has in the address; top: it wants the governor at the top, so a load of its own where that has given something up; last: left till after the others once the run is LATE; s: about how
  // long it takes, for the time left; max: it is cut there, in seconds
  const STEPS = [
    { id: 'open', what: 'opening, and the phone itself', q: '', s: 14, max: 25 },
    { id: 'near', what: 'the cost of a frame close in', q: '', s: 20, max: 45 },
    { id: 'far', what: 'the cost of a frame further out', q: '', s: 13, max: 35 },
    { id: 'parts', what: 'what it is made of, downtown', q: '', s: 26, max: 45 },
    { id: 'partsfar', what: 'what it is made of, half the city', q: '', s: 13, max: 35 },
    { id: 'move', what: 'moving, as it is', q: '', top: true, s: 15, max: 40 },
    { id: 'move3', what: 'moving, always at 3 pixels a point', q: '', top: true, last: true, s: 8, max: 30 },
    { id: 'strip', what: 'the Las Vegas Strip', q: '', last: true, s: 8, max: 36 },
    { id: 'old', what: 'the older night and zoomed-out look', q: OLD, s: 30, max: 45 },
  ];
  const newState = (run, at) => ({ v: 1, run, act: 0, load: 0, now: null, st: {}, done: false, sent: '', rec: { v: 1, run, at: new Date(at).toISOString(), state: 'running', build: '', phone: {}, ended: [], lost: [], hidden: 0, opening: [], cost: [], parts: [], moving: [], memory: [] } });
  const runId = at => new Date(at).toISOString().replace(/[-:]|\.\d+/g, '');   // (20261229T031522Z: a name the database takes)
  const inRun = search => /[?&]m3d-bench-run(?:[=&]|$)/.test(search), runOf = search => (/[?&]m3d-bench-run=([0-9TZ]+)/.exec(search) || [])[1] || '';
  // is what the tab kept the run this page belongs to? By the address, which every load of a run carries; or, where the address names no run (the browser opened the first one again), by a mark less than a minute old
  const mine = (S, beat, search, t) => !!(S && S.v === 1 && S.rec && S.st && (inRun(search) ? runOf(search) === S.run : !S.done && beat && t - beat.t < 60000));
  // what a page does as it opens: 'on' with the run the tab kept; 'new': a fresh link starts one; 'cut': the address names a run the tab knows nothing of (a restored tab, a copied address, a browser that keeps nothing
  // from load to load), and then nothing starts by itself, for the limits on time, loads and tries were kept there too
  const start = (S, beat, search, t) => mine(S, beat, search, t) ? 'on' : inRun(search) ? 'cut' : 'new';
  // a load begins: a step still under way was ended with its page
  function arrive(S, beat, last) {
    S.load++; if (beat && beat.act > S.act) S.act = beat.act; if (!S.now) return null;
    const { id, at } = S.now, e = { step: id, attempt: S.st[id].tries, load: S.load - 1, after: beat && beat.t > at ? Math.round((beat.t - at) / 1000) : 0, told: !!(beat && beat.bye), hidden: !!(beat && beat.hid) };
    if (last && !last.early) Object.assign(e, { geometry: mb(last.geo || 0), targets: mb(last.tg || 0), triangles: last.tris || 0 });   // (what that page held when it was last looked at, in MB)
    S.rec.ended.push(e); S.st[id].end = 'ended'; S.now = null; return e;
  }
  const begin = (S, id, t) => { const s = S.st[id] || (S.st[id] = { tries: 0, end: '', s: 0 }); s.tries++; S.now = { id, at: t }; };
  const finishStep = (S, id, end, s) => { S.st[id].end = end; S.st[id].s = Math.round(s); S.now = null; };
  // how a step that threw ended: the check's own words, or of any other error its name alone (its message could hold anything, an address with a key in it too)
  const endOf = e => [LOST, CUT, NOMAP].includes(e && e.message) ? e.message : String(e && e.name || 'Error').slice(0, 40);
  // a row of measurements goes in; the same one from an earlier try of its step comes out
  const putRow = (S, list, row) => { S.rec[list] = S.rec[list].filter(x => !['look', 'view', 'when', 'as', 'off', 'what', 'ratio'].every(k => x[k] === row[k])).concat(row); };
  // the next step: the first not tried yet (those that can wait after the others, on a slow phone); then one whose page was ended or that lost its WebGL context, once more; none when there is none, or the time or the loads are used up
  const next = S => S.act > BUDGET || S.load > LOADS ? null : STEPS.find(p => !S.st[p.id] && !(p.last && S.act > LATE)) || STEPS.find(p => !S.st[p.id]) || STEPS.find(p => (S.st[p.id].end === 'ended' || S.st[p.id].end === LOST) && S.st[p.id].tries < TRIES) || null;
  const qOf = search => OLD.split('&').every(k => ('&' + search.slice(1) + '&').includes('&' + k + '&')) ? OLD : '';
  // the switches of an address without those a run puts there
  const plainOf = search => search.slice(1).split('&').filter(k => k && !/^m3d-bench-(?:run|load)(?:=|$)/.test(k) && !OLD.split('&').includes(k));
  // the address of a step's load: this one's (its ?log= and any other switch stay), with the step's switches and the run; the load's number makes it another address each time
  const address = (search, p, S) => '?' + plainOf(search).concat(p.q ? p.q.split('&') : [], 'm3d-bench-run=' + S.run, 'm3d-bench-load=' + (S.load + 1)).join('&');
  function timeLeft(S) { const did = STEPS.filter(p => S.st[p.id] && S.st[p.id].end && S.st[p.id].end !== 'ended'), sum = l => l.reduce((a, p) => a + p.s, 0), k = did.length > 1 ? Math.min(2.5, Math.max(0.5, S.act / sum(did))) : 1, s = k * sum(STEPS.filter(p => !did.includes(p)));
    return s > 150 ? 'About three minutes left' : s > 95 ? 'About two minutes left' : s > 40 ? 'About a minute left' : 'Less than a minute left'; }

  // what is sent: the measurements, how each step ended, and the same as text, with the longest frames and the memory; cut to MAX bytes at the end of the text
  const bytes = s => typeof TextEncoder === 'function' ? new TextEncoder().encode(s).length : s.length;
  function record(S) {
    const r = JSON.parse(JSON.stringify(S.rec)); r.steps = STEPS.map(p => { const s = S.st[p.id]; return Object.assign({ step: p.id, end: s ? s.end === 'ended' && s.tries >= TRIES ? 'given up: the page was ended ' + s.tries + ' times' : s.end || 'under way' : 'not reached' }, s ? { tries: s.tries, s: s.s } : null); });
    r.loads = S.load; r.seconds = Math.round(S.act); r.log = logText(r); delete r.phone.facts; for (const w of r.moving) delete w.long; for (const k of r.memory) delete k.said;   // (those are in the text)
    const over = bytes(JSON.stringify(r)) - MAX; if (over > 0) r.log = r.log.slice(0, Math.max(0, r.log.length - over - 200)) + '\n(cut)';
    return r;
  }
  // the frame as it is, just before a row and just after it, more than a quarter and 2 ms apart: something else was going on, and what the row says of the thing changed is not to be trusted
  const apart = r => !!r.was && Math.abs(r.was[0] - r.was[1]) > Math.max(2, 0.25 * Math.min(...r.was));
  // what filled a stretch of the opening ([when it began, how long], ms), from the pieces of work the map told of ([when, how long, what]): the time of each, a piece within another counted for itself, the most first; and how much of it nobody told of
  function whatOf(g, pieces) {
    const n = Math.max(1, Math.round(g[1])), at = new Array(n).fill(null), sum = {}; for (const [t, ms, k] of pieces.slice().sort((a, b) => b[1] - a[1])) for (let i = Math.max(0, Math.round(t - g[0])), e = Math.min(n, Math.round(t - g[0] + ms)); i < e; i++) at[i] = k;
    let rest = 0; for (const k of at) if (k) sum[k] = (sum[k] || 0) + 1; else rest++; const l = Object.keys(sum).sort((a, b) => sum[b] - sum[a]).filter(k => sum[k] >= 10 || sum[k] >= n / 10).slice(0, 3).map(k => `${k} ${sum[k]}`); if (rest >= n / 4 || !l.length) l.push(`not the map's own (the page, the browser) ${rest}`); return l.join(', ');
  }
  function logText(r) {
    const o = ['3D map phone check, ' + r.at + ', ' + r.state], P = r.phone, sec = s => s == null ? '-' : r1(s / 1000);
    if (P.facts) o.push(...P.facts); if (P.refresh) o.push('GPU: ' + (P.gpu || 'not given'), P.refresh + (P.lowPower ? '. About 30 a second with the map at rest: Low Power Mode, most likely' : ''));
    o.push(`seconds used ${r.seconds}, page loads ${r.loads}, times hidden ${r.hidden}, screen kept awake: ${P.wake || '-'}`, 'steps: ' + r.steps.map(s => s.step + ' ' + s.end + (s.s ? ` (${s.s} s)` : '')).join('; '));
    for (const e of r.ended) o.push(`THE PAGE WAS ENDED during step "${e.step}" (try ${e.attempt}), about ${e.after} s into it; ${e.why || (e.told ? 'it was told it was closing' : 'it was never told it was closing: the browser ended it')}${e.hidden ? '; it was hidden' : ''}` + (e.geometry ? `; it last held ${e.geometry} MB of geometry, ${e.targets} MB of render targets, ${e.triangles} triangles` : ''));
    for (const l of r.lost) o.push(`WEBGL CONTEXT LOST during step "${l.step}"${l.back ? ', and given back' : ''}`);
    o.push('', '== opening (seconds since the page was asked for; buildings: how long downtown\'s own took to be there once the check had gone to them)', '  ' + ['load', 'first picture', 'landmarks', 'buildings', 'settled', 'pieces over 50 ms, and of those over 200'].map((h, k) => pad(h, [6, 15, 11, 11, 9, 0][k])).join(''));
    for (const l of r.opening) o.push('  ' + pad(l.load, 6) + pad(sec(l.first), 15) + pad(sec(l.landmarks), 11) + pad(sec(l.buildings), 11) + pad(sec(l.settled), 9) + `${l.over50}, ${l.over200 == null ? '-' : l.over200}` + (l.left ? '; still being made: ' + l.left : ''), ...(l.longest || []).map(g => `      ${pad(g[1] + ' ms', 9)}at ${pad(r1(g[0] / 1000) + ' s', 8)}${g[2] || ''}`));
    const HC = '  ' + pad('view', 24) + pad('when', 7) + pad('drawn as', 10) + pad('middle', 8) + pad('90th', 8) + pad('of it GPU', 10) + pad('frames', 7) + pad('picture', 11) + pad('q', 3) + pad('triangles', 10) + pad('calls', 6) + pad('shadow redraws', 15) + 'filled in after, s';
    const cost = (c, name) => '  ' + pad(name, 24) + pad(c.when, 7) + pad(c.as, 10) + pad(r1(c.ms[0]), 8) + pad(r1(c.ms[1]), 8) + pad(r1(c.wait), 10) + pad(c.n, 7) + pad((c.size || []).join('x'), 11) + pad(c.q, 3) + pad(c.tris, 10) + pad(c.calls, 6) + pad(c.shadow, 15) + (c.was ? `${pad(c.was.map(r1).join(' / '), 20)}${apart(c) ? 'DISTURBED' : (c.ms[0] < (c.was[0] + c.was[1]) / 2 ? '-' : '+') + r1(Math.abs(c.ms[0] - (c.was[0] + c.was[1]) / 2))}` : c.made == null ? '' : sec(c.made)) + (c.left ? ' (still being made: ' + c.left + ')' : '');
    const KEY = 'ms a frame, CPU and GPU together: from the start of the draw until the graphics card has finished it; "of it GPU": the wait for the card once everything was handed to it; "moving" as while a finger moves the map, "rest" as at rest';
    for (const [look, title] of [['new', '== the cost of one frame'], ['old', '== the same with the older night and zoomed-out look (m3d-night=old, m3d-far=old)']]) { const l = r.cost.filter(c => c.look === look); if (l.length) o.push('', title, '  (' + KEY + ')', HC, ...l.map(c => cost(c, c.view))); }
    for (const v of [...new Set(r.parts.map(c => c.view))]) o.push('', `== what a frame is made of: ${v}, one thing changed at a time`, HC.replace('view', 'what').replace('filled in after, s', pad('as it is, before / after', 26) + 'against that, ms (DISTURBED: those two are over a quarter apart)'), ...r.parts.filter(c => c.view === v).map(c => cost(c, c.off)));
    if (r.moving.length) o.push('', '== moving (a finger played by the page; ms between two frames)', '  (ratio: own, as the map chooses it, or held at 3 pixels a point; quality: the governor\'s step at the start and the end, 0 the full look, 6 the least; pixels: the ratio the last frame before and the last frame of it were drawn at, s: the sharp picture of a map at rest)', '  ' + pad('what', 30) + pad('when', 7) + pad('ratio', 7) + pad('fps', 6) + pad('middle', 8) + pad('95th', 7) + pad('worst', 7) + pad('frames', 7) + pad('>25', 5) + pad('>50', 5) + pad('shadows', 8) + pad('quality', 9) + pad('pixels', 9) + 'middle ms of: ' + PARTS.join(', ') + ', outside');
    const gs = g => g ? `${g.pr}${g.sharp ? 's' : ''}` : '-';
    for (const w of r.moving) { o.push('  ' + pad(w.what, 30) + pad(w.when, 7) + pad(w.ratio, 7) + pad(r1(w.fps), 6) + pad(r1(w.gap[0]), 8) + pad(r1(w.gap[1]), 7) + pad(r1(w.gap[2]), 7) + pad(w.n, 7) + pad(w.o25, 5) + pad(w.o50, 5) + pad(w.shadow, 8) + pad(w.start.q + '>' + w.end.q, 9) + pad(gs(w.start) + '>' + gs(w.end), 9) + (w.ms || []).map(r1).join(' ') + (w.end.post ? '; the last stage was given up' : '') + (w.end.sharpOff ? '; sharp at rest was given up' : '')); }
    if (r.moving.some(w => w.long && w.long.length)) { o.push('', 'the longest of those frames', LONG_KEY, '  ' + LONG_HEAD); for (const w of r.moving) if (w.long && w.long.length) o.push('  ' + w.what + ', ' + w.when + ', ' + w.ratio, ...w.long.map(l => '  ' + l)); }
    for (const k of r.memory) o.push('', `== load ${k.load}, after step "${k.step}"`, ...k.said);
    return o.join('\n');
  }

  // where it goes: beside the log, as js/sync.js names its siblings. The key is the one this browser had stored before (js/app.js) and no other: a log= in the address is whoever made the link's, and is not used.
  // A key or a run's name of another shape has no place: an empty one would name every run there is
  // the way back to the map: a log named in the address goes along only where the browser has none of its own, so a link cannot move a phone that has a log into another one
  const backOf = (search, own) => { const k = own ? null : /[?&](log=[^&]*)/.exec(search || ''); return '?map=3d' + (k ? '&' + k[1] : ''); };
  const keyIn = stored => typeof stored === 'string' && /^[A-Za-z0-9_-]{16,80}$/.test(stored) ? stored : null;
  const placeOf = (key, run) => { const base = ((window.SYNC_CONFIG && window.SYNC_CONFIG.databaseURL) || '').replace(/\/+$/, ''); return /^https:\/\//.test(base) && keyIn(key) && /^\d{8}T\d{6}Z$/.test(run) ? `${base}/logs/${[key + '-bn', run].map(encodeURIComponent).join('/')}.json` : null; };
  // 'sent', 'no key', or why not ('no database': no address to send to, or a name of the wrong shape)
  async function send(rec, key) {
    if (!key) return 'no key'; const u = placeOf(key, rec.run); if (!u) return 'no database';
    const ac = typeof AbortController === 'function' ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), 8000);
    try { const r = await fetch(u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec), signal: ac ? ac.signal : undefined }); return r.ok ? 'sent' : 'refused ' + r.status; } catch (e) { return 'no answer'; } finally { clearTimeout(tm); }
  }
  M3D.phoneCheck = { STEPS, OLD, MAX, BUDGET, TRIES, LATE, LOST, newState, runId, mine, start, plainOf, arrive, begin, finishStep, endOf, putRow, next, qOf, address, timeLeft, record, keyIn, placeOf, backOf, send, whatOf, apart };   // (for tools/phone-check-test.cjs)

  if (BENCH) (() => {
    // ---- before the app starts: what this page is, what it may not do, and what it keeps hold of ----
    const SS = (() => { try { sessionStorage.setItem(CB + '-try', '1'); sessionStorage.removeItem(CB + '-try'); return sessionStorage; } catch (e) { return null; } })(), get = k => { try { return JSON.parse(SS.getItem(k)); } catch (e) { return null; } }, put = (k, v) => { try { SS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
    let KEY0 = null; try { KEY0 = localStorage.getItem('sbs-log-key'); } catch (e) {} const KEY = keyIn(KEY0);
    try { const P = Storage.prototype, L = window.localStorage; for (const k of ['setItem', 'removeItem', 'clear']) { const f = P[k]; P[k] = function (...a) { return this === L ? undefined : f.apply(this, a); }; } } catch (e) {}
    { let v0; Object.defineProperty(window, 'Sync', { configurable: true, get: () => v0, set: v => { v0 = v && Object.assign({}, v, { ready: () => false }); } }); }
    let S = get(CK); const beat0 = get(CB), t0 = Date.now(), kept = {}, how = start(S, beat0, QS, t0), cut = how === 'cut';
    if (how !== 'on') { S = newState(runId(t0), t0); S.done = cut; if (!cut && beat0) put(CB, null); }   // (cut: a run already over, so nothing below measures, marks or sends; and nothing of it is kept)
    let flat = false; try { flat = !!sessionStorage.getItem('sbs-map3d-off'); sessionStorage.removeItem('sbs-map3d-off'); } catch (e) {}   // (the 3D map gave up and the page came back as the flat one: the next load tries again)
    const was = S.done ? null : arrive(S, S.load ? beat0 : null, LAST); if (was && flat) was.why = 'the 3D map gave up, and the page came back as the flat map';
    const save = () => !cut && put(CK, S), canReload = save();
    try { const u = new URL(location.href); if (!cut && runOf(QS) !== S.run) { u.searchParams.set('m3d-bench-run', S.run); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } } catch (e) {}   // (a page the browser opens again by itself is then known for this run's)
    // the clock of the run: only what passes while the page is on screen counts, in steps of a second
    let actAt = now(), step = null; const act = () => { const t = now(); if (!document.hidden) S.act += Math.min(5000, t - actAt) / 1000; actAt = t; return S.act; }, mark = bye => { act(); if (!S.done) put(CB, { t: Date.now(), act: S.act, hid: !!document.hidden, bye: !!bye }); };
    mark(); setInterval(mark, 1000); window.addEventListener('pagehide', () => mark(true));
    document.addEventListener('visibilitychange', e => { if (e.isTrusted && document.hidden) S.rec.hidden++; if (e.isTrusted) { mark(); if (!document.hidden && !S.done) wake(); } });
    // the sky at a fixed noon or night, and clear, whatever the hour and the weather (js/sky.js, which it asks nothing of)
    const TIMES = { day: Date.parse('2026-12-20T20:00:00Z'), night: Date.parse('2026-12-21T05:20:00Z') }; let when = 'day';
    if (window.Sky) { const f = Sky.state; Sky.now = () => TIMES[when]; Sky.weather = () => Promise.resolve(null); Sky.state = (area, at) => { const s = f(area, at != null ? at : TIMES[when]); return Object.assign(s, { cloud: 0, rain: 0, fog: 0, fogAt: {}, wide: false, wx: 'clear', key: s.key.split('|').slice(0, -4).join('|') + '|0|0|0|0' }); }; }
    // the materials of the sky, the water and the street life, taken as the engine makes them, so that each can be left out for a moment
    const hold = (o, k, f) => { if (o && typeof o[k] === 'function') { const g = o[k]; o[k] = function (...a) { const r = g.apply(this, a); try { f(r, a); } catch (e) {} return r; }; } }, mats = o => { const l = []; if (o && o.traverse) o.traverse(q => { if (q.material) l.push(...[].concat(q.material)); }); return l; };
    hold(M3D.paint, 'sky', r => { kept.sky = () => mats(r.mesh); }); hold(M3D.air, 'water', (r, a) => { kept.water = () => [a[1]].concat(kept.wash ? mats(kept.wash) : []); }); hold(M3D.air, 'wash', r => { kept.wash = r.mesh; });
    hold(M3D.street, 'gl', r => { const l = []; kept.street = () => l.concat(...Object.keys(r.kinds).map(k => mats(r.kinds[k].mesh)), kept.trees ? mats(kept.trees) : []); hold(r, 'glow', g => l.push(g)); }); hold(M3D.parks, 'gl', (r, a) => { if (M3D.street && a[2] === M3D.street.CAPS.tree) kept.trees = r.mesh; });

    // ---- the panel; and a sheet of glass over the page, so that a finger on it moves nothing ----
    const glass = mk('div', 'position:fixed;inset:0;z-index:9000;touch-action:none;'), box = mk('div', 'position:fixed;z-index:9001;left:16px;right:16px;top:calc(env(safe-area-inset-top,0px) + 72px);margin:0 auto;max-width:420px;box-sizing:border-box;padding:14px 16px;border-radius:14px;background:#0c1016;color:#f4efe6;font:15px/1.45 system-ui,-apple-system,sans-serif;'), say = s => { if (box.firstChild.textContent !== s) box.firstChild.textContent = s; };
    box.className = 'm3d-check'; box.setAttribute('role', 'status'); box.append(mk('div', '', 'Checking the map. Keep this page open.')); document.body.append(glass, box);
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.addEventListener(k, e => { if (box.contains(e.target)) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, { capture: true, passive: false });
    const tell = () => say(`Checking the map. Step ${STEPS.filter(p => S.st[p.id]).length} of ${STEPS.length}. ${timeLeft(S)}. Keep this page open.`);
    let lock = null; async function wake() { let s; try { if (!navigator.wakeLock) s = 'not offered here'; else { lock = await navigator.wakeLock.request('screen'); s = 'yes'; } } catch (e) { s = 'refused (' + (e && e.name) + ')'; } S.rec.phone.wake = s; }
    if (!S.done) wake();

    // ---- the page's own long pieces of work while it opens: the gaps over 50 ms between two screen refreshes ----
    const jank = []; let jankOn = !S.done; { let l = now(); const f = () => { const t = now(); if (t - l > 50) jank.push([Math.round(l), Math.round(t - l)]); l = t; if (jankOn) requestAnimationFrame(f); }; requestAnimationFrame(f); }
    const pieces = []; M3D.onPiece = S.done ? null : (k, at, ms) => { if (!jankOn) M3D.onPiece = null; else if (ms > 4 && pieces.length < 4000) pieces.push([at, ms, k]); };   // (and what the map says each of its own pieces of work was)

    // ---- the map ----
    let m = null, bay = null, broken = false, until = 0; const app = () => window.__sbs, st = () => m.stats(true), over = () => act() > until, shown = async () => { while (document.hidden) await sleep(250); };
    const canvas = () => document.querySelector('#stage canvas.m3d:not(.m3d-labels):not(.m3d-rain)'), names = () => document.querySelector('#stage canvas.m3d-labels'), gl = () => canvas().getContext('webgl2');
    // before each measurement: on screen, in time, and with a WebGL context (a lost one is waited for, then the step ends: what comes after a loss is not the same map)
    const ok = async () => { await shown(); if (over()) throw new Error(CUT); const g = gl(); if (g && g.isContextLost()) { broken = true; const l = { step, back: false }; S.rec.lost.push(l); save(); const t = now(); while (g.isContextLost() && now() - t < 6000) await sleep(100); l.back = !g.isContextLost(); throw new Error(LOST); } };
    // what is still being made for the view on screen
    const left = () => { const s = st(), l = [], b = (k, v) => { if (v) l.push(k); }; b('opening', s.opening); b('moving', s.moving); b('buildings', s.real.queue); b('houses', s.fabric.queue || s.fabric.waiting); b('roads', !m.roads); b('close ground', s.land.close && !s.land.closeReady); b('parks', m.parks && m.parks.busy); b('coast', m.coast && !m.coast.ready); b('landmarks', m.landmarksDue); b('streets', m.street && m.street.busy); b('shaders', s.ahead && s.ahead.out); b('golf', m.golf && m.golf.busy && s.area === 'vegas'); return l.join(', '); };
    // wait for it, ms at most, and for what comes slowly (the coast takes half a minute of rests to make, the streets' small things, shaders for what may come) no longer than slow: { left, made: how long until the view was filled in }
    let noRoads = false;   // (no roads to wait for: they failed, or the address says so)
    const slowOne = k => /^(?:coast|streets|golf|shaders)$/.test(k) || (noRoads && k === 'roads'), settle = async (ms, slow = 1000) => { const t = now(); let n = 0, l = '', made = null; while (now() - t < ms && !over()) { await sleep(80); l = left(); const quick = l.split(', ').filter(k => k && !slowOne(k)); if (quick.length) { n = 0; made = null; continue; } if (made == null) made = Math.round(now() - t); if (++n >= 3 && (!l || now() - t > slow)) break; } if (now() - t >= 12000 && l.split(', ').includes('roads')) noRoads = true; const M = memOf(m); if (M) lastSave(M, st()); return { left: l, made }; };
    // the views, by their middle, width in map units (one is about 140 m) and heading; null: the bay as the app opens on it
    const VIEWS = { downtown: ['downtown, close in', [-122.4015, 37.7905], 3.5, 2.13], street: ['a low street, close in', [-122.4335, 37.7765], 2.5, 0], two: ['about 2 km across', [-122.4100, 37.7880], 14, 0.4], half: ['half the city', [-122.4300, 37.7750], 45, 0], city: ['the whole city', [-122.4400, 37.7650], 95, 0], bay: ['the bay', null], strip: ['the Las Vegas Strip', [-115.1730, 36.1130], 8, 0] };
    async function light(w) { const s = app().state; if (when === w && s.theme === 'sky') return; when = w; s.theme = 'sky'; document.dispatchEvent(new Event('visibilitychange')); const t = now(); while (now() - t < 2000 && st().dark !== (w === 'night')) await sleep(50); await sleep(350); }   // (the app looks at the sky again when the page is shown: its theme and the map's light both follow)
    let filled = false;   // (has this load shown a view with all of it there? Until then a step waits longer: a load of its own, as the older look's, begins with a map hardly made)
    async function go(id, w, ms = id === 'downtown' ? 11000 : 4000) {
      const v = VIEWS[id], a = id === 'strip' ? 'vegas' : 'all'; if ((m.area === 'vegas') !== (id === 'strip')) { app().go({ region: a }, { push: false }); await sleep(300); const t = now(); while (now() - t < 6000 && (st().moving || (m.area === 'vegas') !== (id === 'strip'))) await sleep(100); if (a === 'all' && !bay) bay = Object.assign({}, m.cam); }
      await light(w); if (v[1]) { const p = Geom.proj(v[1]); m.jumpTo({ x: p[0] - v[2] / 2, y: p[1] - v[2] * m.H / m.W / 2, w: v[2], th: v[3], off: 0, hk: 0, hs: false, hp: null }); } else m.jumpTo(bay); await frame(); const l = await settle(filled ? ms : Math.max(ms, 20000)), o = S.rec.opening[S.rec.opening.length - 1]; if (id === 'downtown' && o && o.load === S.load && o.buildings == null) o.buildings = l.made; if (l.made != null) filled = true; return l; }
    // one frame's cost: a few frames thrown away (a fifth of a second at least, for a card that had slowed its clock), then up to n, at most about a second of them, each finished on the graphics card before the clock is read (js/map3d.js bench: the map's own draw, then one pixel read
    // back). The time inside that read is the wait for the card
    let waits = null; const timed = () => { const g = gl(); if (g.sbsTimed) return; const f = g.readPixels; g.sbsTimed = true; g.readPixels = function (...a) { const t = now(), r = f.apply(g, a); if (waits) waits.push(now() - t); return r; }; };
    function frames(rest, n, lead = 200) {
      timed(); waits = []; const w = m.bench(4, rest), more = Math.min(30, Math.ceil(lead / Math.max(1, w.avg)) - 4); if (more > 0) m.bench(more, rest); const k = Math.min(n, Math.max(6, Math.round(1000 / Math.max(1, w.p50)))); waits = []; const d = st().shadowDraws, b = m.bench(k, rest), s = st(), p = s.post || {}, big = !!(rest && p.sharp), W2 = waits; waits = null;
      return { ms: [+pct(b.times, .5).toFixed(1), +pct(b.times, .9).toFixed(1)], avg: b.avg, wait: +pct(W2, .5).toFixed(1), n: k, warm: Math.round(w.max), size: big ? p.sharp : p.last && p.size || [Math.round(s.size[0] * s.pr), Math.round(s.size[1] * s.pr)], q: s.quality, tris: s.triangles, calls: s.calls, shadow: s.shadowDraws - d }; }
    async function cost(ids, w0, look, times) { let w = w0; for (const id of ids) { for (const x of times || [w, w === 'day' ? 'night' : 'day']) { const l = x === w || times ? await go(id, x) : (await light(x), await settle(2000, 300)); for (const rest of [false, true]) { await ok(); if (rest && !st().sharp.can) continue; putRow(S, 'cost', Object.assign({ look, view: VIEWS[id][0], when: x, as: rest ? 'rest' : 'moving' }, frames(rest, rest ? 12 : 20), l.left ? { left: l.left } : null, !rest && x === w ? { made: l.made } : null)); save(); await frame(); } w = x; } } }
    // one thing changed at a time, from the frame of a moving map; that frame itself first and last, as a phone grows slower while it grows warm
    const BACK = { pr: 0, shadows: null, fab: null, shadowHold: null, plain: null }, K = M3D.post && M3D.post.K || {}, K0 = Object.assign({}, K), dial = (...k) => [() => { for (const x of k) K[x] = 0; }, () => Object.assign(K, K0)], tune = o => [() => m.tune(o), () => m.tune(BACK)], hide = k => [() => { if (!kept[k]) return false; for (const q of kept[k]()) if (q.visible !== false) { q.visible = false; hid.push(q); } }, () => { for (const q of hid.splice(0)) q.visible = true; }], hid = [];
    const INK = ['fillText', 'strokeText', 'fill', 'stroke', 'drawImage', 'fillRect'], blank = [() => { const c = names().getContext('2d'); for (const k of INK) c[k] = () => {}; }, () => { const c = names().getContext('2d'); for (const k of INK) delete c[k]; }];
    const PARTS_OFF = [['as it is', [() => {}, () => {}]], ['3 pixels a point', tune({ pr: 3 })], ['2 pixels a point', tune({ pr: 2 })], ['1.5 pixels a point', tune({ pr: 1.5 })], ['no last stage at all', dial('ao', 'ink', 'focus', 'glow', 'tone')], ['no contact shade', dial('ao')], ['no ink lines', dial('ink')], ['no soft distance', dial('focus')], ['no glow', dial('glow')],
      ['shadows drawn every frame', tune({ shadowHold: false })], ['no shadows', tune({ shadows: false })], ['no street life', hide('street')], ['no water', hide('water')], ['no sky', hide('sky')], ['names not drawn', blank], ['half the buildings', tune({ fab: 0.5 })], ['plain grey, no shading', tune({ plain: true })], ['as it is, again', [() => {}, () => {}]]];
    // each measured between two of the frame as it is (was: that one's middle time just before it and just after), so a stretch in which the phone was slowed by something else shows, and is measured once more. The map is held meanwhile (hold), so that nothing is made
    // between two rows; and before that whatever is still being made is waited for, the streets and the coast too, 12 s at most
    async function parts(id, w, only) {
      let l = await go(id, w); if (l.left) l = await settle(12000, 12000); const plainOne = async () => { await ok(); const r = frames(false, 8, 120); await frame(); return r.ms[0]; }; let was = null; m.hold(true);
      try { for (const [off, [on, back]] of PARTS_OFF) { if ((only && !only.includes(off)) || (off === '3 pixels a point' && (window.devicePixelRatio || 1) < 3)) continue; const same = off.startsWith('as it is'); let r = null;
        for (let k = 0; k < 2; k++) { if (!same && was == null) was = await plainOne(); await ok(); r = null; try { if (on() !== false) { await frame(); r = frames(false, 12); } } finally { back(); } await frame(); if (!r) break; if (same) { was = r.ms[0]; break; }
          const after = await plainOne(); r.was = [was, after]; was = after; if (!apart(r)) break; if (!k) await sleep(600); }
        if (r) putRow(S, 'parts', Object.assign({ view: VIEWS[id][0], when: w, as: 'moving', off }, r, l.left ? { left: l.left } : null)); save(); } } finally { m.hold(false); }
    }

    // ---- moving: a finger, or two, played to the map through the events a real one sends, so what answers is the map's own code from the touch on ----
    const touch = (k, id, x, y) => canvas().dispatchEvent(new PointerEvent('pointer' + k, { pointerId: 9000 + id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, button: k === 'move' ? -1 : 0, buttons: k === 'up' ? 0 : 1, width: 24, height: 24, bubbles: true, cancelable: true }));
    const play = (ms, f) => new Promise(res => { const t = now(), tick = () => { const p = Math.min(1, (now() - t) / ms); f(p); if (p < 1 && !document.hidden) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });   // (by the clock: a slow phone gets fewer moves over the same way)
    async function swipes(n, dir) { const r = canvas().getBoundingClientRect(), y = r.top + r.height * 0.42, a = r.left + r.width * (dir < 0 ? 0.85 : 0.15), b = r.left + r.width * (dir < 0 ? 0.15 : 0.85); for (let i = 0; i < n; i++) { touch('down', 1, a, y); await play(480, p => touch('move', 1, a + (b - a) * p, y + 20 * p)); touch('up', 1, b, y + 20); await play(90, () => {}); } }
    async function pinches(to) { const r = canvas().getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.42, out = to > m.cam.w, [a, b] = out ? [150, 32] : [32, 150], both = (k, d) => { touch(k, 1, x - d, y); touch(k, 2, x + d, y); };
      for (let i = 0; i < 6 && (out ? m.cam.w < to : m.cam.w > to); i++) { both('down', a); await play(560, p => both('move', a + (b - a) * p)); both('up', b); await play(90, () => {}); } }
    const govNow = () => { const s = st(); return { q: s.quality, pr: s.sharp.pr, sharp: s.sharp.on, sharpOff: s.sharp.off, post: !!(s.post && s.post.dropped), idle: s.gov.idle, cap: s.gov.cap }; };
    const gaveUp = () => { const g = govNow(); return g.q > 0 || g.sharpOff || g.post; };   // (the governor has stepped down, or let the last stage or the sharp picture go)
    async function ride(what, w, ratio, f) {
      await ok(); await frame(); const start = govNow(), d = st().shadowDraws, rows = [], prev = m.onDraw, wrap = (t, mv, only, rec) => { if (prev) prev(t, mv, only, rec); if (rec && rec.asked && rec.gap <= 1000 && rec.mode !== 'still' && rec.mode !== 'ambient') rows.push(Object.assign({ t }, rec)); }; m.onDraw = wrap;
      const stop = recorder(), t = now(); let g; try { await f(); } finally { g = stop(); if (m.onDraw === wrap) m.onDraw = prev; }
      const mid = k => +pct(rows.map(k), .5).toFixed(1), sum = g.reduce((a, b) => a + b, 0);
      if (g.length) putRow(S, 'moving', { what, when: w, ratio, fps: +(g.length / sum * 1000).toFixed(1), n: g.length, gap: [pct(g, .5), pct(g, .95), Math.max(...g)].map(v => +v.toFixed(1)), o25: g.filter(v => v > 25).length, o50: g.filter(v => v > 50).length, shadow: st().shadowDraws - d, start, end: govNow(), ms: rows.length ? PARTS.map(k => mid(r => r.ms[k])).concat(mid(outside)) : [], long: rows.filter(r => r.gap > 25).sort((a, b) => b.gap - a.gap).slice(0, 5).sort((a, b) => a.t - b.t).map(r => longLine(r, t)) }); save(); }
    async function moving(ratio, all) {
      if (ratio === '3') m.tune({ pr: 3 }); const pace = async () => { const t = now(); while (!st().gov.idle && now() - t < 2000) await sleep(100); };   // (the governor judges nothing before it knows the screen's own pace)
      await go('downtown', all ? 'day' : 'night', 4000); await pace(); if (all) { await ride('drag downtown, new ground', 'day', ratio, () => swipes(3, -1)); await light('night'); await settle(2000, 0); }
      await ride(all ? 'drag downtown, back again' : 'drag downtown', 'night', ratio, () => swipes(3, 1));
      if (all) { const n = names(); n.style.display = 'none'; try { await ride('the same, names layer hidden', 'night', ratio, () => swipes(3, -1)); } finally { n.style.display = ''; } }
      await go('bay', 'night', 2500); await ride('drag across the bay', 'night', ratio, async () => { await swipes(2, -1); await swipes(1, 1); });
      await go('two', 'night', 3000); await ride('pinch out to the whole city', 'night', ratio, () => pinches(95)); if (all) { await settle(1500, 0); await ride('pinch back in', 'night', ratio, () => pinches(8)); } }

    // ---- the steps ----
    async function opening() { // this load's own opening, told once: when the first picture came, when each thing was there, what held the page up
      const o = { load: S.load, first: 0, landmarks: null, buildings: null, settled: null, over50: 0, longest: [] }, T = now(); S.rec.opening.push(o); let l = '', n = 0;
      while (now() - T < (S.load === 1 ? 9000 : 3500) && !over()) { const t = Math.round(now()); if (!o.first) o.first = st().sinceNav; if (o.landmarks == null && !m.landmarksDue && m.landmarksShown.length) o.landmarks = t; l = left(); if (l) n = 0; else if (++n >= 3) { o.settled = t; break; } await sleep(100); }
      jankOn = false; o.over50 = jank.length; o.over200 = jank.filter(g => g[1] > 200).length; o.longest = jank.slice().sort((a, b) => b[1] - a[1]).slice(0, 8).map(g => [...g, whatOf(g, pieces)]); if (l) o.left = l; if (m.area !== 'vegas') bay = Object.assign({}, m.cam); save(); }
    const RUN = {
      async open() { const P = S.rec.phone, s = st(); S.rec.build = window.SBS_COMMIT || ''; m.hold(true); let g; try { g = await refresh(() => document.hidden); } finally { m.hold(false); } const hz = 1000 / pct(g, .5);   // (the map held meanwhile: no frame, and nothing made, which would read as a slow screen)
        Object.assign(P, { facts: facts(), ua: navigator.userAgent, screen: [screen.width, screen.height], window: [innerWidth, innerHeight], dpr: window.devicePixelRatio || 1, gpu: s.gpu || '', hz: +hz.toFixed(1), lowPower: pct(g, .1) > 28, refresh: refreshLine(g), touch: matchMedia('(pointer: coarse)').matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, homeScreen: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, cores: navigator.hardwareConcurrency || 0 }); },
      near: () => cost(['downtown', 'street', 'two'], 'night', 'new'), far: () => cost(['half', 'city', 'bay'], 'night', 'new'),
      parts: () => parts('downtown', 'night'), partsfar: () => parts('half', 'night', ['as it is', '3 pixels a point', '1.5 pixels a point', 'no last stage at all', 'no shadows', 'no water', 'names not drawn', 'half the buildings', 'plain grey, no shading', 'as it is, again']),
      move: () => moving('own', true), move3: async () => { try { await moving('3', false); } finally { m.tune(BACK); } },
      old: () => cost(['downtown', 'half', 'city'], 'night', 'old', ['night']).then(() => cost(['city'], 'day', 'old', ['day'])), strip: () => cost(['strip'], 'night', 'new').then(() => cost(['strip'], 'night', 'again', ['night'])) };   // (night twice: the first while Las Vegas's streets are still being made (its row says left: streets), the second after the day's, as look 'again' so that it does not take the first one's place, to tell the night's own cost from the making's)
    const never = new Promise(() => {}), away = u => { save(); location.replace(u); return never; };
    async function loop() {
      for (let p; (p = next(S));) {
        if (p.q !== qOf(location.search) || (p.top && m && gaveUp()) || broken) { if (!canReload) { begin(S, p.id, Date.now()); finishStep(S, p.id, 'not run: this browser keeps nothing between two loads', 0); continue; } return away(location.pathname + address(location.search, p, S)); }
        step = p.id; begin(S, p.id, Date.now()); save(); mark(); tell(); const a0 = act(); let end = 'done'; until = Infinity;
        try {
          if (!m) { m = await mapReady(); if (!m) { broken = true; throw new Error(NOMAP); } timed(); until = act() + p.max; await opening(); if (m.area === 'vegas' && !bay) await go('bay', 'day'); }
          until = act() + p.max; await RUN[p.id]();
        } catch (e) { end = endOf(e); }
        try { const M = m && memOf(m); if (M) { lastSave(M, st()); S.rec.memory = S.rec.memory.filter(x => x.load !== S.load).concat({ load: S.load, step: p.id, geometry: mb(M.geometry), highest: mb(M.geometryPeak), page: mb(pageOf(M)), targets: mb(M.targets), said: memLines(M).slice(0, -1) }); } } catch (e) {}   // (one a load: the last)
        if (end === NOMAP) { S.rec.ended.push({ step: p.id, attempt: S.st[p.id].tries, load: S.load, after: Math.round(act() - a0), told: false, hidden: !!document.hidden, why: 'the 3D map did not start' }); finishStep(S, p.id, 'ended', act() - a0); } else finishStep(S, p.id, end, act() - a0);
        step = null; save(); mark(); S.sent = await send(record(S), KEY); save();
      }
      S.rec.state = STEPS.every(p => S.st[p.id] && S.st[p.id].end === 'done') ? 'complete' : 'some of it missing';
      const r = record(S); for (let k = 0; k < 3; k++) { S.sent = await send(r, KEY); if (S.sent === 'sent' || S.sent === 'no key') break; await sleep(1500); } S.done = true; save();
    }
    const btn = (t, main) => { const b = mk('button', `flex:1;min-height:48px;font:600 16px system-ui,-apple-system,sans-serif;border-radius:12px;${main ? 'border:0;background:#f4efe6;color:#111;' : 'border:1px solid rgba(255,255,255,.4);background:transparent;color:#f4efe6;'}`, t); b.type = 'button'; return b; }, buttons = (...b) => { const row = mk('div', 'display:flex;gap:10px;margin-top:12px;'); row.append(...b); box.append(row); };
    const toMap = () => { location.href = location.pathname + backOf(location.search, !!KEY); };
    function interrupted() {
      say('The check was interrupted. Nothing is being measured or sent now.'); const again = btn('Run the check again', true), back = btn('Back to the map'); buttons(again, back); back.addEventListener('click', toMap);
      again.addEventListener('click', () => { try { SS.removeItem(CK); SS.removeItem(CB); } catch (e) {} location.replace(location.pathname + '?' + plainOf(QS).join('&')); });
    }
    function theEnd() {
      const r = record(S), text = r.log; window.__m3dBench = text; window.__m3dCheck = r; say(S.sent === 'sent' ? 'Done. The result was sent.' : 'Done. The result was not sent' + (S.sent === 'no key' ? ' (no logbook is saved in this browser)' : '') + '. Tap Copy and paste it in a message.');
      const back = btn('Back to the map', S.sent === 'sent'), copy = btn('Copy', S.sent !== 'sent'); buttons(back, copy); try { if (lock) lock.release(); } catch (e) {}
      back.addEventListener('click', toMap);
      const byHand = () => { let ta = box.querySelector('textarea'); if (!ta) { ta = mk('textarea', 'width:100%;height:30vh;box-sizing:border-box;margin-top:12px;font:11px/1.35 ui-monospace,Menlo,monospace;background:#fff;color:#111;border-radius:8px;'); ta.value = text; ta.readOnly = true; box.append(ta); } selectAll(ta, text); copy.textContent = 'Selected: copy it'; };
      copy.addEventListener('click', () => { try { navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; }, byHand); } catch (e) { byHand(); } });
    }
    (S.done ? Promise.resolve() : loop()).catch(e => { console.error('3D phone check: ' + (e && e.stack || e)); S.done = true; save(); }).then(cut ? interrupted : theEnd);
  })();

  if (STATS && !BENCH) (async () => { const m = await mapReady(); if (m) readout(m); })();
})();
