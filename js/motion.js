// Motion: the small animations that are played from script (css/app.css, section "Motion", holds how each one looks).
// A screen's entrance is a class on the nodes that navigation itself drew: a refresh draws new nodes, so it never plays one again.
// The classes go on animationend, else by a timer. Everything here is skipped under prefers-reduced-motion, state applied at once.
(function () {
  const mq = matchMedia('(prefers-reduced-motion: reduce)'), reduced = () => mq.matches;
  const $ = id => document.getElementById(id);
  // a duration token from css/app.css (--t-fast ...), in ms: one source for the CSS and the script
  const ms = (name, d) => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return isFinite(v) ? v : d; };
  const DIR = { down: 'm-dn', up: 'm-up', same: 'm-sm' }, ENTER = ['m-e', 'm-h', 'm-dn', 'm-up', 'm-sm', 'm-fo'];
  const ours = el => el.classList.contains('m-e') || el.classList.contains('m-h') || el.classList.contains('m-bar');
  const drop = el => el.classList.remove(...ENTER, 'm-bar');
  const live = el => !!el.getAnimations && el.getAnimations().some(a => a.playState === 'running' && /^m-/.test(a.animationName || ''));
  let armed = null, tm = 0, wired = false;
  // ---- M1 a screen change: the panel's top-level children and the header's title and small line (M11: progress bars grow) ----
  function sweep(force) { // the timer's half of the clean-up: whatever never sent animationend (hidden, cut short) loses its class
    tm = 0; let left = false;
    for (const el of document.querySelectorAll('#panel .m-e, #panel .m-bar, #head .m-h')) { if (!force && live(el)) left = true; else drop(el); }
    if (left) tm = setTimeout(() => sweep(true), 240);
  }
  function play(dir) {
    const panel = $('panel'), head = $('head'); if (!panel || !head) return;
    if (!wired) { wired = true; for (const r of [panel, head]) r.addEventListener('animationend', e => { if (ours(e.target) && /^m-/.test(e.animationName)) drop(e.target); }); }
    for (const el of document.querySelectorAll('#panel .m-e, #panel .m-bar, #head .m-h')) drop(el); // a fast second step: the old ones go first
    clearTimeout(tm); tm = 0; if (reduced()) return;
    const d = DIR[dir] || DIR.same;
    for (const el of panel.children) { if (el.hidden) continue; el.classList.add('m-e', d); if (el.id === 'lf-actions' || el.querySelector('#lf-actions')) el.classList.add('m-fo'); } // the form's fixed Save bar: no transform above it, or the sheet stops being its containing block
    for (const el of head.querySelectorAll('.eyebrow, h2:not(.sr)')) { el.classList.add('m-h', d); if (el.querySelector('.hact')) el.classList.add('m-fo'); } // the title's own button does not move
    panel.querySelectorAll('.bar i').forEach(el => el.classList.add('m-bar'));
    tm = setTimeout(sweep, ms('--t-page', 240) + 100); // (the last child starts 90ms in: by then only a progress bar, M11, is still growing)
  }
  // navigation arms the next render, which takes it after painting (fresh false: the panel was left as it was, so nothing plays)
  const arm = dir => { armed = dir; };
  const take = fresh => { const d = armed; armed = null; if (d && fresh !== false) play(d); };
  // ---- M13, M8, M12 a small swap: the new content fades in (no travel), and M4 a reveal rises 4px as it fades ----
  function swap(els, token) {
    if (reduced()) return; const t = ms(token || '--t-fast', 160);
    for (const el of els instanceof Element ? [els] : [...els]) if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: t, easing: 'ease-out' });
  }
  function reveal(el) { if (!el || reduced() || !el.animate) return; el.animate([{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: ms('--t-fast', 160), easing: 'cubic-bezier(.22, 1, .36, 1)' }); }
  // ---- M9 the first paint: index.html starts #app with m-boot (everything held at opacity 0 by a 2 s CSS animation that ends by
  // itself, so a script that never runs leaves nothing hidden); this swaps it for the entrance. map: the canvas fades in too
  function boot(o) {
    const app = $('app'); if (!app) return;
    if (reduced() || performance.now() > 1800) { app.classList.remove('m-boot'); return; } // a slow load: the 2 s hold is about to end or has, so no entrance over a page already showing
    app.classList.add('m-enter'); if (o && o.map) app.classList.add('m-enter-map'); app.classList.remove('m-boot');
    let t = 0; const done = () => { clearTimeout(t); app.classList.remove('m-enter', 'm-enter-map'); app.removeEventListener('animationend', end); };
    const end = e => { if (/^m-b-/.test(e.animationName) && !document.getAnimations().some(a => /^m-b-/.test(a.animationName || '') && a.playState === 'running')) done(); };
    app.addEventListener('animationend', end); t = setTimeout(done, 1500);
  }
  // ---- M14 the theme: the page cross-fades (a view transition) where the browser has one and motion is allowed ----
  function theme(fn) { if (reduced() || !document.startViewTransition) { fn(); return; } try { document.startViewTransition(fn); } catch (e) { fn(); } }
  window.Motion = { reduced, ms, arm, take, play, swap, reveal, boot, theme };
})();
