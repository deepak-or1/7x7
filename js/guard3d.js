// The 3D map's safety net on a phone. A browser short of memory ends the whole page, with no code of it run; it opens the page again by itself, and when that one ends too
// it stops for good ("A problem repeatedly occurred"). So a page with the 3D map keeps a note of how it stands, and the next load reads it (index.html, before it asks for the 3D map):
// one that was ended while the map was still opening is followed by the flat map, with a line that says so and the way back; one ended later opens the 3D map again, but two of
// those within PAIR do as well. ?m3d-guard=off: no note, and none read. The phone check (?m3d-bench=1, js/map3d/bench.js) likewise: it measures the 3D map, whatever became of the last.
//
// The note is in the tab's own sessionStorage: the browser keeps that outside the page's process, so it is there when the tab loads again, and it goes with the tab. (localStorage would
// outlive a tab that was closed without a word, as another app's built-in browser closes one, and the next visit would read a crash that was none.) A page that leaves in the
// ordinary way (pagehide) or is out of sight (the phone clears those away as it likes) says so in its note; only one that said neither was ended.
(() => {
  const KEY = 'sbs-m3d-guard', MIN = 60000, OLD = 10 * MIN, PAIR = 5 * MIN, UP = 45000, LONG = 120000, TICK = 5000;
  // what a load does, from the note the page before it left (null: none) and the time. The note: t, when it was last written, at most TICK before the end; on: on screen and not leaving;
  // up: the map had long been open; ends: when pages before that one were ended with theirs open
  function decide(n, now) {
    const no = { flat: false, ends: [] }; if (!n || typeof n !== 'object' || !Number.isFinite(n.t) || n.t > now + TICK || now - n.t > OLD) return no;
    const at = n.on === true ? n.t : now, ends = (Array.isArray(n.ends) ? n.ends : []).filter(e => Number.isFinite(e) && e <= at && at - e <= PAIR);
    if (n.on !== true) return { flat: false, ends };
    if (n.up !== true) return { flat: true, ends };
    ends.push(n.t); return { flat: ends.length > 1, ends };
  }
  // the clock of an opening, asked with each stretch the page was on screen and whether all of the first view is made: true once it is open no more, UP in all and the view made at some time by then,
  // or LONG whatever is still in the making (a map that is moved about has always something)
  function clock() { let all = 0, done = false; return (ms, made) => { all += ms; done = done || made; return (done && all >= UP) || all >= LONG; }; }

  const off = /[?&]m3d-(?:guard=off|bench=1)(?:&|$)/.test(location.search);
  let note = null, made = null, timer = 0, left = false;
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const save = () => { if (!note) return; note.t = Date.now(); note.on = !left && !document.hidden; try { sessionStorage.setItem(KEY, JSON.stringify(note)); } catch (e) {} };
  const clear = () => { try { sessionStorage.removeItem(KEY); } catch (e) {} };
  function start(ends) {
    note = { t: 0, on: true, up: false, ends }; save(); const clk = clock(); let last = performance.now();
    timer = setInterval(() => { const t = performance.now(), ms = Math.min(t - last, 2 * TICK); last = t; if (document.hidden || left) return; if (made && !note.up) note.up = clk(ms, made()); save(); }, TICK);
    addEventListener('pagehide', () => { left = true; save(); });
    addEventListener('pageshow', e => { if (e.persisted) { left = false; save(); } });   // (kept by the browser and shown again)
    document.addEventListener('visibilitychange', save);
  }
  // the line over the flat map: the app's toast as an element of its own, as "Update ready" is (js/offline.js, css/app.css .upd). It stays until its button or its words are tapped
  function tell() {
    const t = document.getElementById('toast'); if (!t) return; const el = document.createElement('div'), s = document.createElement('span'), b = document.createElement('button');
    el.className = 'toast act upd'; el.id = 'guard3d'; el.setAttribute('role', 'status'); s.textContent = 'The 3D map was closed by this phone while opening, so this is the flat map.'; b.type = 'button'; b.textContent = 'Try 3D again';
    b.addEventListener('click', () => { b.disabled = true; clear(); location.reload(); }); s.addEventListener('click', () => el.classList.remove('on'));
    el.replaceChildren(s, b); t.after(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  }
  window.Guard3D = { decide, clock, clear,
    open() { if (off) return true; const d = decide(read(), Date.now()); if (d.flat) { tell(); return false; } start(d.ends); return true; },   // (index.html, when the 3D map is asked for: whether to open it. The note is left as it is beside the flat map, so a reload of that is flat too until it is OLD)
    up(f) { made = f; },                                          // (js/map3d.js: the map is there; f: whether all of its first view is made)
    stop() { if (note) { clearInterval(timer); note = null; clear(); } } };   // (js/app.js: this page has the flat map after all; the note of a page before it stays)
})();
