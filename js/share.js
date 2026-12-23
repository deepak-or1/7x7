// A single public pin. Never build this link from location.href (the private log key) or serialize a spot.
(function () {
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9H4v12h16V9h-4M12 15V2m-5 5 5-5 5 5"/></svg>';
  const picture = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m4 18 6-6 3 3 3-3 5 5"/><circle cx="9" cy="8" r="1.5"/></svg>';
  const clean = (s, n) => Array.from(String(s || '').replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ').trim()).slice(0, n).join('').trim();

  // Check only the service, without sending any spot information, while the card is being drawn.
  async function linkFor({ n, a, k, p, r }) {
    // The public page has a fixed set of categories. A road or a house uses its generic location pin.
    const place = { n, a, k: k === 'Road' || k === 'House' ? 'Other' : k, p, r };
    const host = window.SYNC_CONFIG && SYNC_CONFIG.shareURL;
    if (host) {
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch(host + '/health', { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (res.status === 204) return host + '/place?' + new URLSearchParams(place);
      } catch (e) {} finally { clearTimeout(timer); }
    }
    return 'https://maps.apple.com/?' + new URLSearchParams({ ll: place.p, q: place.n });
  }

  function draw(canvas, place, image) {
    const ctx = canvas.getContext('2d'), cream = '#fff2cf';
    ctx.fillStyle = '#153637'; ctx.fillRect(0, 0, 1080, 1080);
    if (image) {
      const scale = Math.max(1080 / image.naturalWidth, 567 / image.naturalHeight);
      const w = 1080 / scale, h = 567 / scale;
      ctx.drawImage(image, (image.naturalWidth - w) / 2, (image.naturalHeight - h) / 2, w, h, 0, 0, 1080, 567);
    }
    const font = (size, weight = 700) => { ctx.font = weight + ' ' + size + 'px "Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif'; };
    function label(s, x, y, size, color = cream, weight = 700) {
      font(size, weight); ctx.fillStyle = color; ctx.fillText(s, x, y, 956);
    }
    const [lat, lon] = place.p.split(',').map(Number);
    const coords = Math.abs(lat) + '° ' + (lat < 0 ? 'S' : 'N') + '   ' + Math.abs(lon) + '° ' + (lon < 0 ? 'W' : 'E');
    if (!image) { ctx.textAlign = 'center'; label('⚑', 540, 430, 360, '#ff682e'); ctx.textAlign = 'left'; }
    label((place.k === 'Other' ? 'Local spot' : place.k).toUpperCase().split('').join(' '), 62, 674, 36, '#ffd285');
    // Fit a long name on two lines, breaking at a space if possible.
    let size = 132, lines = [place.n];
    for (; size >= 56; size -= 4) {
      font(size);
      if (ctx.measureText(place.n).width <= 956) { lines = [place.n]; break; }
      if (size > 88) continue;
      const chars = Array.from(place.n);
      let i = chars.length;
      while (i > 1 && ctx.measureText(chars.slice(0, i).join('')).width > 956) i--;
      const split = chars.lastIndexOf(' ', i);
      if (split > i / 2) i = split;
      lines = [chars.slice(0, i).join(''), chars.slice(i).join('').trim()];
      if (ctx.measureText(lines[1]).width <= 956) break;
    }
    if (size < 56) {
      size = 56; const rest = Array.from(lines[1]);
      while (rest.length && ctx.measureText(rest.join('') + '…').width > 956) rest.pop();
      lines[1] = rest.join('') + '…';
    }
    lines.forEach((line, i) => label(line, 58, 775 + (i - (lines.length - 1) / 2) * size * 1.04 + size * .34, size));
    label(place.a, 62, 922, 55, cream, 500);
    ctx.fillStyle = '#ffffff44'; ctx.fillRect(62, 968, 956, 2);
    label('Seven by Seven', 108, 1037, 40);
    ctx.fillStyle = '#ff682e'; ctx.fillRect(65, 1002, 5, 39); ctx.fillRect(69, 1002, 24, 18);
    ctx.textAlign = 'right'; label(coords, 1018, 1035, 34, cream, 500); ctx.textAlign = 'left';
  }

  function open({ name, area, kind, pin, art: artwork }, panel, icons) {
    const place = { n: clean(name, 120) || 'Map pin', a: clean(area, 100), k: kind, p: pin, r: artwork };
    const road = kind === 'Road';
    const track = panel.querySelector('.hero-track');
    const slide = track && track.children[Math.round(track.scrollLeft / track.clientWidth)];
    const video = slide && slide.classList.contains('vd');
    const photo = slide && slide.querySelector('img[src^="data:image/"]');
    const d = document.createElement('dialog');
    d.className = 'share-spot'; d.setAttribute('aria-labelledby', 'share-heading');
    d.innerHTML = `<header><h2 id="share-heading" tabindex="-1" autofocus>Share ${road ? 'road' : 'spot'}</h2><button aria-label="Close">${icons.x}</button></header>
      <canvas width="1080" height="1080" role="img"></canvas>
      <label hidden><input type="checkbox">${video ? 'Use a video frame on the card only' : 'Use current photo on card only'}</label>
      <p>${road ? 'The link shows the road name and a pin at its midpoint. It doesn’t include your log or videos.' : 'Anyone with the link can see the spot and its map pin. Your logbook stays private.'}</p>
      <div><button class="btn primary" disabled>${icon}<span>Preparing…</span></button><button class="btn" disabled>${picture}<span>Save card</span></button></div>
      <small role="status"></small>`;
    const [close, link, card] = d.querySelectorAll('button'), canvas = d.querySelector('canvas'), status = d.querySelector('small'), toggle = d.querySelector('input');
    canvas.setAttribute('aria-label', [place.n, kind === 'Other' ? '' : kind, place.a, pin].filter(Boolean).join(', '));
    close.onclick = () => d.close();
    d.onclose = () => d.remove();
    d.onclick = e => {
      if (e.target !== d) return;
      const b = d.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close();
    };
    document.body.append(d); d.showModal();

    linkFor(place).then(url => {
      link.disabled = false;
      const maps = url.startsWith('https://maps.apple.com/');
      link.querySelector('span').textContent = (navigator.share ? 'Share ' : 'Copy ') + (maps ? 'Maps pin' : 'link');
      link.onclick = async () => {
        if (navigator.share) {
          try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; }
        }
        try { await navigator.clipboard.writeText(url); status.textContent = 'Link copied'; }
        catch (e) { prompt('Copy this link', url); }
      };
    });

    // Encode ahead of the tap, so the native share sheet still has the user's gesture on iOS.
    let revision = 0;
    function prepare(art) {
      const current = ++revision;
      card.disabled = true;
      draw(canvas, place, toggle.checked ? photo : art);
      canvas.toBlob(blob => {
        if (current !== revision || !d.open) return;
        if (!blob) { status.textContent = 'Couldn’t create the image.'; return; }
        const files = [new File([blob], 'seven-by-seven.png', { type: blob.type })];
        let share = false;
        try { share = navigator.share && navigator.canShare && navigator.canShare({ files }); } catch (e) {}
        card.querySelector('span').textContent = share ? 'Share card' : 'Save card';
        card.disabled = false;
        card.onclick = async () => {
          if (share) {
            try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; }
          }
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = files[0].name; a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        };
      }, 'image/png');
    }
    const art = new Image();
    art.referrerPolicy = 'no-referrer';
    art.onload = art.onerror = () => {
      if (!d.open) return;
      const update = () => {
        const ready = photo && photo.naturalWidth && !(video && window.Photos?.isVideoCover?.(photo));
        toggle.parentElement.hidden = !ready;
      };
      update();
      if (video && photo && toggle.parentElement.hidden) {
        photo.addEventListener('load', update);
        d.addEventListener('close', () => photo.removeEventListener('load', update), { once: true });
      }
      toggle.onchange = () => prepare(art.naturalWidth ? art : null);
      toggle.onchange();
    };
    art.src = 'icons/share-' + artwork + '.jpg';
  }
  window.SpotShare = { open, icon };
})();
