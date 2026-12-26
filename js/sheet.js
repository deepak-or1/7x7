// The phone sheet: translateY only (no layout work), three detents, drag from the handle, the header,
// or the content when it is scrolled to the top; velocity decides where it settles. With something open (opt.canDismiss),
// a deliberate swipe down steps full → half, then from half closes it (opt.onDismiss) instead of parking it at the peek; from the peek it does nothing.
(function () {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  window.Sheet = function (el, opt) {
    const grip = opt.grip, head = opt.head, panel = opt.panel, root = document.documentElement;
    let detent = 'peek', fullPx = 0, vis = 0, dragging = null, kbPx = -1; // kbPx: the keyboard's height (kb() below)
    const isPhone = () => window.innerWidth <= 880;
    // safe-area insets: env() only resolves inside CSS, so a hidden probe carries them as padding we can read
    const probe = document.createElement('div'); probe.id = 'sa-probe';
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
    const insets = () => { const cs = getComputedStyle(probe); return { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 }; };
    function heights() {
      // full clears the Dynamic Island (or, while searching, the pinned top card); peek adds the home-indicator inset as paper under the title
      const H = window.innerHeight, i = insets(), topEl = document.querySelector('.top');
      const searching = root.classList.contains('searching'), pin = searching && topEl ? topEl.getBoundingClientRect().bottom + 8 : 0;
      const top = Math.max(10, i.t + 6, pin), full = H - top - (searching ? Math.max(0, kbPx) : 0); // searching with the keyboard up: the sheet ends at its top edge (css: .searching .sheet sits on --kb), so the list scrolls above it
      const peek = Math.min(full, (grip.offsetHeight || 18) + (head.offsetHeight || 54) + 2 + i.b), half = clamp(Math.round(H * 0.46), peek + 60, full - 40);
      const tall = clamp(Math.round(H * 0.6), half, full - 40); // a taller half, asked for by a view (the pick card): the map still shows above it
      return { peek, half, tall, full, H };
    }
    // --sheet-y and --sheet-vis are set on what uses them, never on the root: there each move of the finger restyled the whole page. The
    // lists are live, so one that comes later (the 3D map's compass, the "Update ready" toast, the form's Save bar) is in from the next
    // move; the value it starts with it inherits (css/app.css, @property) from its parent, which holds it too: app, stage, panel
    const onTop = ['app', 'stage', 'toast', 'addfab', 'lenses', 'm3d-north'].map(c => document.getElementsByClassName(c));
    function place(y, v) {
      for (const e of [el, panel, document.getElementById('lf-actions')]) if (e) e.style.setProperty('--sheet-y', y);
      for (const l of onTop) for (const e of l) e.style.setProperty('--sheet-vis', v);
    }
    function apply(v, animate) {
      vis = v; const y = fullPx - v;
      el.classList.toggle('lifting', !animate);
      place(y.toFixed(1) + 'px', v.toFixed(1) + 'px');
    }
    // how long a settle takes (--sheet-t, css/app.css: the sheet, the toast, the "+" and the form's Save bar ride on it): by the distance
    // travelled, a little quicker after a flick. Unset it is the old .42s
    const settleMs = (px, flick) => Math.round(clamp(220 + .45 * px, 260, 460) * (flick ? .8 : 1));
    function set(d, o = {}) {
      if (!isPhone()) { detent = d; el.classList.add('full'); root.classList.remove('sheet-full'); place('0px', '0px'); el.style.height = ''; if (opt.onChange) opt.onChange(detent, 0, o); return; }
      const h = heights(); fullPx = h.full; el.style.height = fullPx + 'px';
      if (!o.instant) root.style.setProperty('--sheet-t', settleMs(Math.abs(h[d] - vis), o.flick) + 'ms');
      detent = d; apply(h[d], !o.instant);
      el.classList.toggle('full', d === 'full'); root.classList.toggle('sheet-full', d === 'full');
      if (d !== 'full') panel.scrollTop = 0;
      if (opt.onChange) opt.onChange(detent, h[d], o);
    }
    function settle(y, v) { // y: current visible px, v: px/ms upward positive
      const h = heights(), order = detent === 'tall' ? ['peek', 'tall', 'full'] : ['peek', 'half', 'full'], proj = y + v * 180; // from the tall height (the pick card) its middle stop is tall, not the lower half
      let best = order[0], bd = 1e9; for (const d of order) { const dd = Math.abs(h[d] - proj); if (dd < bd) { bd = dd; best = d; } }
      if (Math.abs(v) > 0.9) { const cur = order.indexOf(detent); best = order[clamp(cur + (v > 0 ? 1 : -1), 0, 2)]; }
      set(best, { flick: Math.abs(v) > 0.9 });
    }
    // handle + header: pointer events
    function startDrag(y) { dragging = { y0: y, y: y, v0: vis, t: performance.now(), v: 0, moved: 0, from: detent, h: heights() }; if (opt.onLift) opt.onLift(); } // h: measured once a drag, not on every move (a forced layout each)
    function moveDrag(y) { if (!dragging) return; const t = performance.now(), dt = Math.max(1, t - dragging.t), dy = dragging.y - y; dragging.v = dragging.v * .6 + (dy / dt) * .4; dragging.moved += Math.abs(dy); dragging.y = y; dragging.t = t; const h = dragging.h; let nv = dragging.v0 + (dragging.y0 - y); if (nv > h.full) nv = h.full + (nv - h.full) * .25; if (nv < h.peek) nv = h.peek - (h.peek - nv) * .35; apply(nv, false); }
    // down: px the sheet came down since the drag began. Past 80 px, or a flick, counts; less springs back, so a small drag to see
    // more map never closes anything
    function endDrag(tap) {
      if (!dragging) return; const d = dragging; dragging = null;
      if (d.moved < 6) { if (tap !== false) set(detent === 'peek' ? 'half' : detent === 'half' || detent === 'tall' ? 'full' : 'half'); else set(detent); return; }
      const v = performance.now() - d.t > 80 ? 0 : d.v, down = d.v0 - vis;
      if (down > 0 && opt.canDismiss && opt.canDismiss()) {
        const far = down > 80 || (v < -0.6 && down > 24);
        const fo = { flick: Math.abs(v) > 0.9 };
        if (d.from === 'full') set(far ? 'half' : 'full', fo); else if (far && (d.from === 'half' || d.from === 'tall')) opt.onDismiss(); else set(d.from, fo); // from the peek: nothing to close, it springs back
        return;
      }
      settle(vis, v);
    }
    // a drag that starts on a control in the header (a path crumb, whose target is taller than its line) moves the sheet only once it is clearly vertical, and takes no pointer
    // capture until then, so a tap still lands on the control
    let side = null;
    for (const h of [grip, head]) {
      h.addEventListener('pointerdown', e => {
        if (!isPhone()) return;
        if (e.target.closest('button, a, input')) { side = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
        try { h.setPointerCapture(e.pointerId); } catch (err) {} startDrag(e.clientY);
      });
      h.addEventListener('pointermove', e => {
        if (side && e.pointerId === side.id && !dragging) { if (!e.buttons) { side = null; return; } const dx = e.clientX - side.x, dy = e.clientY - side.y; if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; const s = side; side = null; if (Math.abs(dx) > Math.abs(dy)) return; try { h.setPointerCapture(e.pointerId); } catch (err) {} startDrag(s.y); }
        if (dragging) moveDrag(e.clientY);
      });
      h.addEventListener('pointerup', () => { side = null; endDrag(true); }); h.addEventListener('pointercancel', () => { side = null; endDrag(false); });
    }
    // a mouse released off the header never ends the wait above there: without this, plain hovering over the header later dragged the sheet
    for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { side = null; });
    // content: touch events, so native scrolling keeps working when the sheet is open and scrolled
    // A touch's events go to the node it began on, and when that node has left the page (the panel was drawn again under the finger:
    // a search answer landing, a change from another phone) they no longer reach the panel: the drag never ended, and the sheet stayed
    // where the finger had left it. So the node itself is heard too, only once it is out of the page (in it, the panel hears as before)
    let touch = null, tnode = null;
    const offNode = () => { if (!tnode) return; tnode.removeEventListener('touchmove', gone); tnode.removeEventListener('touchend', goneEnd); tnode.removeEventListener('touchcancel', goneEnd); tnode = null; };
    const gone = e => { if (tnode && !tnode.isConnected) onMove(e); }, goneEnd = () => { const out = tnode && !tnode.isConnected; offNode(); if (out) endTouch(); };
    panel.addEventListener('touchstart', e => { if (!isPhone() || e.touches.length !== 1) return; offNode(); tnode = e.target; tnode.addEventListener('touchmove', gone, { passive: false }); tnode.addEventListener('touchend', goneEnd); tnode.addEventListener('touchcancel', goneEnd); touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, took: false, side: !!e.target.closest('.hero-track, .chips'), vs: e.target.closest('.news-scroll') }; }, { passive: true }); // side: the touch began on a sideways scroller (the photo carousel, a chip row); vs: on an up-and-down one (the open news list)
    const onMove = e => {
      if (!touch || e.touches.length !== 1) return; const y = e.touches[0].clientY, dy = y - touch.y;
      if (!touch.took) { const canScroll = detent === 'full' && !(panel.scrollTop <= 0 && dy > 0); if (canScroll) { touch = null; return; }
        { const v = touch.vs; if (v && detent !== 'peek' && Math.abs(dy) >= 3 && (dy < 0 ? v.scrollTop + v.clientHeight < v.scrollHeight - 1 : v.scrollTop > 0)) { touch = null; return; } } // the news list scrolls itself while it can; at its end the sheet moves
        if (touch.side) { const dx = e.touches[0].clientX - touch.x; if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; if (Math.abs(dx) > Math.abs(dy)) { touch = null; return; } } if (Math.abs(dy) < 3) return; touch.took = true; startDrag(touch.y); } // a sideways swipe there scrolls it, not the sheet
      e.preventDefault(); moveDrag(y);
    };
    panel.addEventListener('touchmove', onMove, { passive: false });
    const endTouch = () => { if (touch && touch.took) endDrag(false); touch = null; };
    panel.addEventListener('touchend', endTouch); panel.addEventListener('touchcancel', endTouch);
    panel.addEventListener('click', e => { if (isPhone() && detent === 'peek' && !e.target.closest('button, a, input, select, textarea, label, summary')) set('half'); });
    panel.addEventListener('scroll', () => el.classList.toggle('scrolled', panel.scrollTop > 2), { passive: true });
    // keyboard: a field opens the sheet to full (half does not scroll) and scrolls into view; --kb (below) pads the panel above the keyboard,
    // except in search, where the sheet itself ends at the keyboard's top edge
    panel.addEventListener('focusin', e => { if (!isPhone() || !e.target.matches('input:not([type=checkbox]):not([type=file]), textarea, select')) return; if (detent !== 'full') set('full'); setTimeout(() => { try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {} }, 450); });
    // --kb: how much of the layout viewport the keyboard covers. Only a focused text field has a keyboard, so with none focused it is 0
    // whatever the visual viewport says: iOS can miss the resize after the keyboard goes, and a stale --kb floated the form's Save bar a
    // keyboard's height up the sheet, over the fields. A pinch zoom also shrinks the visual viewport, and is not a keyboard.
    const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=date]):not([type=time]):not([type=range]):not([type=color]):not([type=button]):not([type=submit]), textarea, [contenteditable="true"]';
    function kb() {
      const vv = window.visualViewport, a = document.activeElement, H = window.innerHeight;
      let v = vv && a && a.matches(TEXT) && vv.scale < 1.05 ? Math.max(0, H - vv.height - vv.offsetTop) : 0;
      if (v < 60) v = 0; v = Math.round(Math.min(v, H * .7)); // under 60px: browser bars, not a keyboard
      if (v === kbPx) return; kbPx = v; root.style.setProperty('--kb', v + 'px'); root.classList.toggle('kb', v > 0);
      if (isPhone() && root.classList.contains('searching')) set(detent, { instant: true, resize: true }); // search: the sheet's height follows the keyboard (heights())
    }
    const kbSoon = () => { kb(); for (const t of [120, 360, 720]) setTimeout(kb, t); }; // the keyboard slides for a few hundred ms
    if (window.visualViewport) { visualViewport.addEventListener('resize', kb); visualViewport.addEventListener('scroll', kb); }
    document.addEventListener('focusin', kbSoon); document.addEventListener('focusout', kbSoon); kb();
    window.addEventListener('resize', () => { kb(); set(detent, { instant: true, resize: true }); });
    return { set, get detent() { return detent; }, get visible() { return isPhone() ? vis : 0; }, get covers() { return isPhone() && detent === 'full' && !dragging; }, heights, isPhone };
  };
})();
