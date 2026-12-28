// The 3D map's measuring tools, for a real phone: ?m3d-stats=1 shows a small readout of the frames the engine draws while the map
// moves, and keeps a log of the long ones to copy; ?m3d-bench=1 runs a speed test by itself (about a minute) and ends with a table of results to copy. index.html loads this
// file only with one of those in the address, after the 3D map's own files; it uses the engine's debug members (stats, bench, tune,
// onDraw) and window.__sbs, nothing else. Without the switches it is not loaded, and nothing here runs.
(function () {
  'use strict';
  const QS = location.search, BENCH = /[?&]m3d-bench=1(?:&|$)/.test(QS), STATS = /[?&]m3d-stats=1(?:&|$)/.test(QS);
  if (!BENCH && !STATS) return;
  const now = () => performance.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), frame = () => new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 500); });
  const r1 = v => v == null || !isFinite(v) ? '-' : (+v).toFixed(1);
  const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const pad = (s, n) => { s = String(s); return s.length >= n ? s + ' ' : s + ' '.repeat(n - s.length); };
  const mk = (tag, s, text) => { const el = document.createElement(tag); el.style.cssText = s || ''; if (text != null) el.textContent = text; return el; };
  // the device facts that head the speed test's results and the readout's log
  const facts = () => { const sw = (QS.match(/[?&]m3d-[a-z0-9]+=[^&]*/gi) || []).map(s => s.slice(1)).join(' ');
    return ['switches in the address: ' + sw, 'commit: ' + (window.SBS_COMMIT || document.documentElement.getAttribute('data-commit') || 'not known (the page carries no build stamp)'), 'user agent: ' + navigator.userAgent, `screen ${screen.width}x${screen.height}, window ${innerWidth}x${innerHeight}, device pixel ratio ${window.devicePixelRatio || 1}`]; };
  // the screen's refresh: 60 requestAnimationFrame gaps (at most 6 s), and the line that reports their middle
  const refresh = stop => new Promise(res => { const g = []; let last = 0; const tick = t => { if (last) g.push(t - last); last = t; if (g.length >= 60 || (stop && stop())) return res(g); requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(() => res(g), 6000); });
  const refreshLine = g => { const mid = pct(g, .5); return `refresh rate: ${r1(1000 / mid)} Hz (middle of ${g.length} idle frame gaps: ${r1(mid)} ms)`; };
  // the engine's log of a frame (onDraw's fourth argument, js/map3d.js frameRec): the gap since the frame before at a screen refresh, what
  // moved the map, the time in each part of the draw that ran in it, the rest of the gap (outside the 3D draw: event handlers, timers, layout, paint, the GPU), what happened
  // How many times this page was opened in this tab in the last two minutes (the times kept in the tab's own sessionStorage, nothing else, sent nowhere): a browser short of memory ends
  // the page and opens it again by itself, so three or more says it is doing that. Counted once, when this file loads
  const OPENS = (() => { try { const k = 'sbs-m3d-opens', t = Date.now(), l = JSON.parse(sessionStorage.getItem(k) || '[]').filter(x => typeof x === 'number' && t - x < 120000 && x <= t); l.push(t); sessionStorage.setItem(k, JSON.stringify(l.slice(-20))); return l.length; } catch (e) { return 0; } })();
  // The last page with the readout on in this tab, as its readout last saw it (kept in the tab's own sessionStorage, sent nowhere). A page the browser ends for want of memory says nothing as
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

  // ---- the speed test (?m3d-bench=1) ----
  // (each: its name, what tune sets, whether a frame is drawn as at rest: on a phone sharp at rest, js/map3d.js SP, that is a larger picture than a moving one's; elsewhere the second row is left out)
  const SETTINGS = [
    ['as live at rest', null, true], ['as live while the map moves', null, false], ['pr 3', { pr: 3 }], ['pr 2', { pr: 2 }], ['pr 1.5', { pr: 1.5 }], ['pr 2, no shadows', { pr: 2, shadows: false }],
    ['pr 2, no building shadows', { pr: 2, fabShadow: false }], ['pr 2, half the buildings', { pr: 2, fab: 0.5 }], ['pr 2, no ambient life', { pr: 2, life: false }],
    ['pr 2, old shadow rule', { pr: 2, shadowHold: false }], ['pr 2, plain materials', { pr: 2, plain: true }],
  ];
  const BACK = { pr: 0, shadows: null, fabShadow: null, fab: null, life: null, shadowHold: null, plain: null }; // every tune field back to the normal rule
  const VIEWS = [['the first screen', null], ['Noe Valley', { hood: 'Noe Valley' }], ['Financial District', { hood: 'Financial District' }], ['Center Strip, Las Vegas', { hood: 'Center Strip' }]];

  function panel() {
    const p = mk('div', 'position:fixed;z-index:9001;left:0;right:0;bottom:0;height:50vh;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));background:rgba(12,16,22,.94);color:#f4efe6;font:14px/1.4 system-ui,-apple-system,sans-serif;border-radius:16px 16px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.35);');
    p.className = 'm3d-bench';
    const head = mk('div', 'font-weight:700;font-size:16px;', 'Speed test running, about a minute. Please don\'t touch the screen.'), line = mk('div', 'font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;opacity:.85;', 'Waiting for the 3D map…');
    p.append(head, line); document.body.appendChild(p);
    return { p, head, line };
  }
  // every requestAnimationFrame gap from now until the returned stop() is called
  function recorder() { const g = []; let last = 0, on = true; const tick = t => { if (!on) return; if (last) g.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return () => { on = false; return g; }; }
  const gapLine = g => g.length ? `${g.length} frames, middle ${r1(pct(g, .5))} ms, 95th ${r1(pct(g, .95))}, worst ${r1(Math.max.apply(null, g))}, over 25 ms ${g.filter(x => x > 25).length}, over 50 ms ${g.filter(x => x > 50).length}` : 'no frames recorded';

  async function run() {
    const ui = panel(), out = [], t00 = now(); let hid = '', step = 'waiting for the map', m = null;
    const say = s => { step = s; ui.line.textContent = s + `  (${Math.round((now() - t00) / 1000)} s)`; };
    document.addEventListener('visibilitychange', () => { if (document.hidden && !hid) hid = step; });
    const check = () => { if (hid) throw new Error('interrupted'); };
    out.push('3D map speed test, ' + new Date().toISOString()); out.push(...facts());
    const dpr = window.devicePixelRatio || 1;
    say('Waiting for the 3D map');
    m = await mapReady();
    if (!m) { out.push('', 'The 3D map did not start here (the page shows the flat map), so there is nothing to measure.'); return finish(ui, out, hid); }
    const S = window.__sbs, st = () => m.stats(true);
    // the engine's log of every frame over 25 ms during a flight or the pan (col while one is recorded), listed under it
    let col = null; const prevD = m.onDraw, wrap = (t, mv, only, rec) => { if (prevD) prevD(t, mv, only, rec); if (col && rec && rec.asked && rec.gap > 25 && rec.gap <= 1000) col.push(Object.assign({ t }, rec)); }; m.onDraw = wrap; // (over 1 s: the page hidden or paused, not counted)
    const longs = (L, t0, w) => { w = w ? w + ': ' : ''; if (!L.length) return out.push(`    ${w}no frame over 25 ms in the engine's log`); out.push(`    ${w}${L.length > 1 ? 'the ' + L.length + ' frames' : 'one frame'} over 25 ms (time s from the start; ms):`, '    ' + LONG_HEAD); for (const r of L) out.push('    ' + longLine(r, t0)); };
    // the test leaves the app as it found it: no history entries (push: false), the place, the camera and the saved area put back at the end,
    // after an error or an interruption, and the saved area also if the page is closed mid-run
    let prefs0 = null, cam0 = null, running = true; try { prefs0 = localStorage.getItem('sbs-prefs-v3'); } catch (e) {}
    const loc0 = JSON.parse(JSON.stringify(S.state.loc));
    const putBack = () => { try { if (prefs0 != null) localStorage.setItem('sbs-prefs-v3', prefs0); else localStorage.removeItem('sbs-prefs-v3'); } catch (e) {} };
    window.addEventListener('pagehide', () => { if (running) putBack(); });
    // the flight in progress has ended and the streaming queues are empty (then a breath for the new chunks to grow in), at most ms
    const settle = async ms => { const t0 = now(); while (now() - t0 < ms) { const s = st(); if (!s.moving && !s.fabric.queue && !s.real.queue) { await sleep(700); return true; } await sleep(100); } return false; };
    // a flight by the app's own navigation, every screen refresh recorded from just before it until it ends; the engine's long frames until
    // the settle after it (the buildings made and growing in after arriving): L during the flight, A after it
    const fly = async to => { const stop = recorder(), t0 = now(); col = []; S.go(to, { push: false }); let began = false, end = 0;
      while (now() - t0 < 10000) { await sleep(40); const s = st(); if (s.moving) began = true; else if (began || now() - t0 > 1500) { end = now(); break; } }
      const g = stop(), ms = (end || now()) - t0, ok = end ? await settle(10000 - (now() - t0)) : false, C = col, e = end || now(); col = null;
      return { g, ms, ok, L: C.filter(r => r.t <= e), A: C.filter(r => r.t > e), t0 }; };
    const flyLongs = f => { longs(f.L, f.t0, 'during the flight'); longs(f.A, f.t0, 'after arriving, while the town fills in'); };
    try {
      out.push('GPU: ' + (st().gpu || 'not given'));
      say('Letting the first screen fill in'); const ok0 = await settle(10000); check();
      say('Measuring the screen\'s refresh rate');
      out.push(refreshLine(await refresh(() => hid))); check();
      cam0 = Object.assign({}, m.cam);
      for (const [name, to] of VIEWS) {
        out.push('', `== ${name}`);
        if (!to) { if (!ok0) out.push('  (did not settle within 10 s: measured anyway)'); }
        else { say(`Flying to ${name}`); const f = await fly(to); check(); out.push(`  flight here (${Math.round(f.ms)} ms): ${gapLine(f.g)}`); flyLongs(f); if (!f.ok) out.push('  (did not settle within 10 s: measured anyway)'); }
        const s = st(); out.push(`  at rest: quality ${s.quality}, pixel ratio ${s.pr}, ${s.triangles} triangles, ${s.calls} draw calls`);
        out.push('  cost of one frame (ms, bench(30) after bench(8), each finished on the GPU):', '  ' + pad('setting', 28) + pad('middle', 8) + pad('95th', 8) + 'shadow redraws');
        for (const [label, o, rest] of SETTINGS) {
          if (o && o.pr === 3 && dpr < 3) { out.push('  ' + pad(label, 28) + 'skipped (the screen\'s ratio is below 3)'); continue; }
          if (rest === false && !st().sharp.can) { out.push('  ' + pad(label, 28) + 'skipped (no sharp frames at rest here)'); continue; }
          say(`${name}: ${label}`); m.tune(Object.assign({}, BACK, o || {})); await frame(); await frame(); check();
          m.bench(8, rest); const d0 = st().shadowDraws, b = m.bench(30, rest), d1 = st().shadowDraws;
          out.push('  ' + pad(label, 28) + pad(r1(b.p50), 8) + pad(r1(b.p95), 8) + (d1 - d0));
          m.tune(BACK); await frame();
        }
        // the cost of a resolution switch: one frame drawn straight after the ratio changed, against one at the same ratio
        say(`${name}: a resolution switch`);
        const hi = Math.min(3, dpr), lo = hi >= 3 ? 2 : 1.5;
        if (hi > lo) { const a = [], b = [], c = [];
          for (let k = 0; k < 3; k++) { m.tune({ pr: hi }); m.bench(1); await frame(); let t = now(); m.tune({ pr: lo }); m.bench(1); a.push(now() - t); await frame(); t = now(); m.tune({ pr: hi }); m.bench(1); b.push(now() - t); await frame(); t = now(); m.bench(1); c.push(now() - t); await frame(); check(); }
          out.push(`  resolution switch (middle of 3): to pr ${lo} ${r1(pct(a, .5))} ms, to pr ${hi} ${r1(pct(b, .5))} ms; the same frame with no switch at pr ${hi}: ${r1(pct(c, .5))} ms`); }
        else out.push('  resolution switch: not measured (the screen\'s ratio is ' + dpr + ')');
        m.tune(BACK); await frame();
      }
      // the same four again, everything made on the first visit (as far as it was kept): what a first visit costs is the difference
      out.push('', '== second visit (the same four views again)');
      for (const [name, to] of VIEWS) { say(`Second visit: ${name}`); const f = await fly(to || loc0); check(); const s = st(); out.push(`  to ${name} (${Math.round(f.ms)} ms; then quality ${s.quality}, pixel ratio ${s.pr}): ${gapLine(f.g)}`); flyLongs(f); if (!f.ok) out.push('  (did not settle within 10 s)'); }
      // a finger cannot be scripted: three seconds of a steady pan at the first screen instead, a little further every frame
      out.push('', '== a steady pan at the first screen');
      say('Flying back to the first screen'); const f = await fly(loc0); check(); out.push(`  flight back (${Math.round(f.ms)} ms): ${gapLine(f.g)}`); flyLongs(f);
      say('A steady pan, 3 s');
      const c0 = Object.assign({}, m.cam), stop = recorder(), t0 = now(); col = [];
      await new Promise(res => { const tick = () => { const t = now() - t0; if (t >= 3000 || hid) return res(); m.flyToView({ x: c0.x + c0.w * 0.12 * t / 1000, y: c0.y, w: c0.w }, 120); requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(res, 6000); });
      const g = stop(), L = col; col = null; check(); out.push(`  pan (3 s, the camera moved by the engine's flyToView every frame): ${gapLine(g)}`); longs(L, t0);
      const s = st(); out.push(`  quality at the end ${s.quality} (governor ${JSON.stringify(s.gov)}), shadow redraws since the page opened ${s.shadowDraws}`);
    } catch (e) { if (!hid) out.push('', 'stopped by an error: ' + (e && e.message || e)); }
    col = null; if (m.onDraw === wrap) m.onDraw = prevD; // the engine's listener as it was (unless another was chained on since: then it stays, and ours records nothing)
    try { m.tune(BACK); } catch (e) {}
    try { S.go(loc0, { push: false }); if (cam0) m.flyToView(cam0, 300); } catch (e) {}
    putBack(); running = false;
    out.push('', `run time ${Math.round((now() - t00) / 1000)} s`);
    return finish(ui, out, hid);
  }

  function finish(ui, out, hid) {
    if (hid) out.splice(1, 0, `INTERRUPTED: the page was hidden during "${hid}"; the results stop there.`);
    const text = out.join('\n'); window.__m3dBench = text; console.log(text);
    ui.head.textContent = hid ? 'Speed test interrupted' : 'Speed test done'; ui.line.remove();
    const pre = mk('pre', 'flex:1;min-height:0;margin:0;overflow:auto;-webkit-overflow-scrolling:touch;white-space:pre;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;background:rgba(255,255,255,.06);padding:8px;border-radius:8px;user-select:text;-webkit-user-select:text;', text);
    const row = mk('div', 'display:flex;gap:10px;'), copy = mk('button', 'flex:1;min-height:52px;font:700 17px system-ui,sans-serif;border:0;border-radius:12px;background:#f4efe6;color:#111;', 'Copy results'), close = mk('button', 'min-height:52px;padding:0 20px;font:600 15px system-ui,sans-serif;border:1px solid rgba(255,255,255,.4);border-radius:12px;background:transparent;color:#f4efe6;', 'Close');
    copy.type = close.type = 'button'; row.append(copy, close); ui.p.append(pre, row);
    // the copy inside the tap; where the clipboard refuses, the text in a box, selected, to copy by hand
    const byHand = () => { const ta = mk('textarea', 'flex:1;min-height:0;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;background:#fff;color:#111;border-radius:8px;'); ta.value = text; ta.readOnly = true; (ui.p.contains(pre) ? pre : ui.p.querySelector('textarea')).replaceWith(ta); ta.focus(); ta.select(); try { ta.setSelectionRange(0, text.length); } catch (e) {} copy.textContent = 'Selected: copy it by hand'; };
    copy.addEventListener('click', () => { try { navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copied'; }, byHand); } catch (e) { byHand(); } });
    close.addEventListener('click', () => ui.p.remove());
    return text;
  }

  (async () => {
    if (BENCH) run().catch(e => console.error('3D speed test: ' + (e && e.stack || e)));
    if (STATS) { const m = await mapReady(); if (m) readout(m); }
  })();
})();
