// The saved copy of the app (sw.js): opens with no connection, and a new deploy is offered as "Update ready · Reload", never
// applied by itself. Registered only over http(s) on the hosted page: not in the single-file artifact (this file is inlined there),
// not from file://, and on this machine only with ?sw=1 (so local test tools never meet a worker).
(() => {
  const sw = navigator.serviceWorker, local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (!sw || !/^https?:$/.test(location.protocol) || !(document.currentScript && document.currentScript.src)) return;
  if (local && !/[?&]sw=1(?:&|$)/.test(location.search)) { sw.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); return; }
  let reg = null, tapped = false, el = null;
  const show = () => {
    if (el) return;
    el = document.createElement('div'); el.className = 'toast act upd'; el.setAttribute('role', 'status');
    const s = document.createElement('span'), b = document.createElement('button');
    s.textContent = 'Update ready'; b.type = 'button'; b.textContent = 'Reload';
    b.addEventListener('click', () => {
      b.disabled = true; tapped = true;
      if (reg && reg.waiting) reg.waiting.postMessage({ type: 'skip' }); // the new worker takes over; controllerchange reloads
      else location.reload(); // only newer files were saved (sw.js 'sbs-stale'): a plain reload shows them
    });
    el.replaceChildren(s, b);
    const t = document.getElementById('guard3d') || document.getElementById('toast'); (t ? t.after(el) : document.body.append(el)); // beside the app's toast: hidden while that one shows (css). After the 3D map's line (js/guard3d.js) when that is there, so that one shows first, with its way back to the 3D map
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on'))); // after a first frame, so it fades in
  };
  const waiting = () => { if (reg && reg.waiting && sw.controller) show(); }; // no controller: the first install, nothing to update
  let reloaded = false;
  sw.addEventListener('controllerchange', () => { if (tapped && !reloaded) { reloaded = true; location.reload(); } }); // once, and only after a tap
  sw.addEventListener('message', e => { if (e.data && e.data.type === 'sbs-stale') show(); });
  let checked = Date.now();
  addEventListener('load', () => {
    sw.register('sw.js', { scope: './', updateViaCache: 'none' }).then(r => {
      reg = r; waiting();
      r.addEventListener('updatefound', () => { const w = r.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') waiting(); }); });
    }).catch(e => console.warn('offline copy unavailable', e && e.message || e));
  });
  // a phone app is resumed, not reopened: look for a new deploy when it comes back, at most every 10 minutes
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && reg && Date.now() - checked > 6e5) { checked = Date.now(); reg.update().catch(() => {}); } });
})();
