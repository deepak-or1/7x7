#!/usr/bin/env python3
"""Makes js/map3d/roof.js: the colour of each real building's roof on the 3D map, one of 13 tones, seen in public aerial photos.

    python -I tools/roof3d/roof3d.py sample --data <dir> [--area sf-core]    the photos to one colour a roof (network, packages: README.md)
    python -I tools/roof3d/roof3d.py pack   --data <dir>                     those colours to js/map3d/roof.js (no network, no packages)

--data: a folder outside the repository. sample leaves <area>-roof.json (outline -> [red, green, blue, spread, pixels]) and <area>-roof-palette.json
(outline -> tone, outline -> warnings) there, and what it downloads and works out on the way under <dir>/raw/<area>. A photo already there is not asked
for again. pack reads the two lists of every area and nothing else.

sample, for one area:
  outlines  js/map3d/buildings.js, read as the map reads it
  photos    the blocks of the NAIP photos (0.6 m a pixel) that hold an outline, by range requests, one at a time
  lean      a photo is taken from one side, so a roof stands off its footprint by up to half its height: how far, and which way, is found from how
            well the outlines, moved, land on the picture's own edges (an outline with its neighbours')
  colours   which building is seen at each pixel (walls and roofs drawn at their lean, the highest wins); the middle colour of a roof's own pixels, 1.5 m in from
            its edge, only the lit ones where a neighbour shades it; the nearest of the tones; and a warning where the colour is not to be trusted (FLAGS)
js/map3d/buildings.js must be made first; run both again after it changes (real.js leaves a list made for other outlines unused)."""
import argparse, base64, glob, gzip, json, math, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AREAS = ['sf-core', 'sf', 'oakland', 'vegas']
YEAR = '2024'
SOURCE = "USDA NAIP aerial photos, May 2024 (public domain)"

# the tones, in the order of their numbers (1 to 13; 0: none): the colour a pixel is matched to, as the sun-bleached photo shows it. The colours the map draws are
# its own, in the same order: js/map3d/real.js ROOFC
TONES = [('white membrane', (243, 242, 238)), ('cream', (238, 226, 200)), ('light gravel grey', (206, 206, 202)), ('blue-grey coating', (208, 224, 230)),
         ('mid grey', (168, 167, 163)), ('dark grey', (122, 121, 120)), ('dark tar', (78, 78, 82)), ('solar / navy dark', (84, 98, 122)), ('tan gravel', (203, 184, 155)),
         ('taupe', (158, 142, 124)), ('brown', (152, 116, 100)), ('red tile', (198, 144, 120)), ('green (copper, turf, planted)', (124, 156, 112))]
# the warnings. An outline with any of them, or over TALL metres, or with no pixel of its own, gets no tone and keeps its neighbourhood's colour
FLAGS = {'few': 'under 30 pixels seen', 'shadowed': 'mostly in shade and dark', 'green': 'three tenths of it leaves (a tree over it, or a planted roof)',
         'mixed': 'no one colour: half its pixels are over 20 levels of 255 from the middle one', 'hidden': 'over half of it behind a taller building', 'lean': 'its lean is not sure'}
TALL = 60   # (a taller roof stands about 19 m off its footprint and its walls fill the picture: in the core 6 in 10 of them carry a warning, of the houses 1 in 7)
A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'


def areas_data():
    s = open(os.path.join(ROOT, 'js/map3d/buildings.js'), encoding='utf8').read(); k = 'window.M3D.buildingData = '
    return {a['name']: a for a in json.JSONDecoder().raw_decode(s[s.index(k) + len(k):])[0]['areas']}


def outlines(a):
    b = base64.b64decode(a['data']); i = 0; px = py = 0; out = []; lon, lat = a['origin']; kx = 111320 * math.cos(math.radians(lat))

    def uv():
        nonlocal i
        v, m = 0, 1
        while True:
            c = b[i]; i += 1; v += (c & 127) * m; m *= 128
            if not c & 128: return v

    def sv():
        u = uv(); return -(u + 1) // 2 if u & 1 else u // 2
    while i < len(b):
        h, base, _, n = uv(), uv(), uv(), uv(); x, y = px + sv(), py + sv(); px, py = x, y; p = [(x, y)]
        for _ in range(n - 1): x += sv(); y += sv(); p.append((x, y))
        out.append({'i': len(out), 'h': h, 'base': base, 'll': [[round(lon + x / kx, 7), round(lat + y / 111320, 7)] for x, y in p]})
    if len(out) != a['count']: raise SystemExit(f"{a['name']}: {len(out)} outlines read, {a['count']} expected")
    return out


# ---------- pack ----------
def shipped():
    "the tones in js/map3d/roof.js as it is now, area by area; none where the file is not there"
    f = os.path.join(ROOT, 'js/map3d/roof.js'); k = 'window.M3D.roofData = '
    if not os.path.exists(f): return {}
    s = open(f, encoding='utf8').read(); return {a['name']: a['data'] for a in json.JSONDecoder().raw_decode(s[s.index(k) + len(k):])[0]['areas']}


def pack(data):
    D = areas_data(); was = shipped(); out = []; load = lambda f: json.load(open(os.path.join(data, f), encoding='utf8'))
    for name in AREAS:
        O = outlines(D[name]); roof = load(name + '-roof.json'); pal = load(name + '-roof-palette.json'); snap, flags = pal['snap'], pal['flags']
        if any(not 0 <= int(k) < len(O) for k in roof) or any(type(v) is not int or not 0 <= v < len(TONES) for v in snap.values()): raise SystemExit(f'{name}: the colours are not of these outlines, or not of these tones')
        if list(pal['match']) != [t for t, _ in TONES] or any(f not in FLAGS for l in flags.values() for f in l): raise SystemExit(f'{name}: the tones or the warnings are not the ones known here')
        s = []; n = dict(none=0, tall=0, flag=0)
        for o in O:
            k = str(o['i']); why = 'none' if k not in roof or k not in snap else 'tall' if o['h'] > TALL else 'flag' if flags.get(k) else None
            if why: n[why] += 1
            s.append(A64[0 if why else snap[k] + 1])
        s = ''.join(s); first = D[name].get('first', 0); moved = [i for i in range(first) if name in was and was[name][i:i + 1] != s[i]]
        if moved: raise SystemExit(f"{name}: {len(moved)} of its first {first} outlines, the taller ones, would change their roof's tone (the first: {', '.join(map(str, moved[:8]))}), and js/map3d/roof.js is left as it was. They keep theirs whatever is added after them; if new ones are meant, take js/map3d/roof.js away first")
        out.append({'name': name, 'count': len(O), 'len': len(D[name]['data']), 'data': s})
        print(f"{name}: {len(O)} outlines, {len(O) - s.count('A')} with a colour of their own; kept as they were: {n['none']} not seen, {n['tall']} over {TALL} m, {n['flag']} with a warning")
        print('  ' + ', '.join(f'{t} {s.count(A64[j + 1])}' for j, (t, _) in enumerate(TONES)))
    js = ("// Generated by tools/roof3d/roof3d.py (do not edit by hand): the colour of each real building's roof, for js/map3d/real.js.\n"
          f"// From {SOURCE}, read through Microsoft Planetary Computer; no picture is kept, one tone a roof.\n"
          "// One character an outline of js/map3d/buildings.js, in their order, a number by its place in A-Z: 0 none (its neighbourhood's colour, as every roof had),\n// "
          + ', '.join(f'{j + 1} {t}' for j, (t, _) in enumerate(TONES)) + ".\n"
          "// len: the length of the outlines' own data, so a list made for other outlines is left unused.\n"
          "window.M3D = window.M3D || {}; window.M3D.roofData = " + json.dumps({'areas': out}, separators=(',', ':')) + ';\n').encode()
    with open(os.path.join(ROOT, 'js/map3d/roof.js'), 'wb') as f: f.write(js)
    print(f'js/map3d/roof.js: {len(js)} bytes raw, {len(gzip.compress(js, 9, mtime=0))} gzipped')


# ---------- sample ----------
AGENT = 'map-data-fetch/1.0'
STAC, TOKEN, BLOB = 'https://planetarycomputer.microsoft.com/api/stac/v1/search?', 'https://planetarycomputer.microsoft.com/api/sas/v1/token/naip', 'https://naipeuwest.blob.core.windows.net/naip/'


def photos(raw, O):
    """The 512-pixel blocks round the outlines, one file a photo in raw. What is there already is not asked for."""
    if os.path.exists(raw + 'done') and glob.glob(raw + '*_060_*.tif'): return covered(raw, O)   # (done: written below once every photo is here, so a download cut short goes on where it stopped)
    import urllib.parse, urllib.request
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_USERAGENT=AGENT, CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MULTIRANGE='SERIAL', GDAL_NUM_THREADS='1',
                      CPL_VSIL_CURL_CHUNK_SIZE='524288', GDAL_CACHEMAX='300', GDAL_HTTP_MAX_RETRY='0', CPL_VSIL_CURL_CACHE_SIZE='67108864')
    import rasterio
    from rasterio.warp import transform as wt
    from rasterio.windows import Window
    ask = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': AGENT}), timeout=60))
    L = [q for o in O for q in o['ll']]; X, Y = zip(*L); box = ','.join(f'{v:.4f}' for v in (min(X) - .002, min(Y) - .002, max(X) + .002, max(Y) + .002))
    found = ask(STAC + urllib.parse.urlencode({'collections': 'naip', 'bbox': box, 'datetime': f'{YEAR}-01-01T00:00:00Z/{YEAR}-12-31T23:59:59Z', 'limit': 50}))['features']; token = ask(TOKEN)['token']; total = 0
    for f in sorted(found, key=lambda f: f['id']):
        href, name = f['assets']['image']['href'], os.path.basename(str(f['id']))
        if not href.startswith(BLOB): raise SystemExit('a photo is not where the photos are kept')
        if os.path.exists(raw + name + '.tif'): continue   # (whole: it has this name only once it is written to its end)
        with rasterio.open('/vsicurl/' + href + '?' + token) as d:
            B = d.block_shapes[0][0]; need = set()
            for o in O:
                X, Y = wt('EPSG:4326', d.crs, *zip(*o['ll'])); m = 60 + .6 * o['h']; r0, c0 = d.index(min(X) - m, max(Y) + m); r1, c1 = d.index(max(X) + m, min(Y) - m)
                need |= {(r, c) for r in range(max(0, r0) // B, min(d.height - 1, r1) // B + 1) for c in range(max(0, c0) // B, min(d.width - 1, c1) // B + 1)}
            if not need: continue
            rr, cc = [r for r, _ in need], [c for _, c in need]; w = Window(min(cc) * B, min(rr) * B, (max(cc) - min(cc) + 1) * B, (max(rr) - min(rr) + 1) * B).intersection(Window(0, 0, d.width, d.height))
            p = d.profile; p.update(driver='GTiff', width=int(w.width), height=int(w.height), transform=d.window_transform(w), compress='deflate', tiled=True, blockxsize=512, blockysize=512); p.pop('photometric', None)
            with rasterio.open(raw + name + '.part', 'w', **p) as t:
                for r, c in sorted(need):
                    bw = Window(c * B, r * B, B, B).intersection(w); t.write(d.read(window=bw), window=Window(bw.col_off - w.col_off, bw.row_off - w.row_off, bw.width, bw.height)); total += int(d.get_tag_item(f'BLOCK_SIZE_{c}_{r}', 'TIFF', bidx=1) or 0)
            os.replace(raw + name + '.part', raw + name + '.tif'); print(f'  {name}: {len(need)} blocks', flush=True)
    open(raw + 'done', 'w').close(); print(f'  {total / 1e6:.1f} MB read')


def covered(raw, O):
    """stops at photos that were fetched for other outlines (js/map3d/buildings.js has changed since) and do not show each of these: a photo here has only the blocks round the outlines it was fetched for, the
    rest of it is empty, and a roof there would be left without a colour and nothing said. Shown: its middle and its corners, and as far to every side as its roof can lean"""
    import numpy as np, rasterio
    from rasterio.warp import transform as wt
    left = {o['i']: np.ones(5 * len(o['ll']) + 1, bool) for o in O}
    for f in sorted(glob.glob(raw + '*_060_*.tif')):
        with rasterio.open(f) as d:
            I = d.read().max(0); H, W = I.shape; seen = I[:H // 8 * 8, :W // 8 * 8].reshape(H // 8, 8, W // 8, 8).max((1, 3)) > 0   # (squares of 8 pixels, about 5 m: one with any light in it was fetched)
            for o in O:
                X, Y = map(np.array, wt('EPSG:4326', d.crs, *zip(*o['ll']))); e = .35 * o['h'] + 5; X, Y = np.r_[X, X - e, X + e, X, X, X.mean()], np.r_[Y, Y, Y, Y - e, Y + e, Y.mean()]
                c, r = (np.floor(v).astype(int) // 8 for v in ~d.transform * (X, Y)); k = (r >= 0) & (c >= 0) & (r < seen.shape[0]) & (c < seen.shape[1]); k[k] = seen[r[k], c[k]]; left[o['i']] &= ~k
    bad = [i for i in left if left[i].any()]
    if bad: raise SystemExit(f'{raw}: its photos do not show {len(bad)} of the {len(O)} outlines (the first: {", ".join(map(str, bad[:8]))}): they were fetched for others. Take the photos and the file done out of it, or give another --data, and sample fetches them again')


def sample(name, data):
    raw = os.path.join(data, 'raw', name) + '/'; os.makedirs(raw, exist_ok=True); a = areas_data()[name]; O = outlines(a); print(name, len(O), 'outlines'); photos(raw, O)
    roof, snap, flags = colours(name, raw, O); first = a.get('first', 0)
    if first:   # (the taller outlines of Oakland and Las Vegas, the first of their lists, are looked at among themselves, as before the lower ones were added after them, and keep the colours found then)
        for new, old in zip((roof, snap, flags), colours(name, raw, O[:first])):
            for i in [i for i in new if i < first]: del new[i]
            new.update(old)
        roof, snap, flags = (dict(sorted(d.items())) for d in (roof, snap, flags))
    for f, j in ((name + '-roof.json', roof), (name + '-roof-palette.json', {'match': dict(TONES), 'snap': snap, 'flags': flags})): json.dump(j, open(os.path.join(data, f), 'w'), separators=(',', ':'))
    print(f'  {len(roof)} roofs with a colour, {len(flags)} of them with a warning')


def colours(name, raw, O):
    "every outline's colour, its tone and its warnings, from the photos in raw"
    import numpy as np, rasterio
    from rasterio.features import rasterize
    from rasterio.transform import Affine
    from rasterio.warp import transform as wt
    from scipy import ndimage as nd
    from shapely.affinity import translate
    from shapely.geometry import Polygon
    files = sorted(glob.glob(raw + '*_060_*.tif')); few = len(O) < 200   # (few: an area whose buildings stand far apart, so each is judged more by itself)
    if not files: raise SystemExit(name + ': no photo')
    # which photo an outline is read from: the one it lies deepest in
    best = {}
    for k, f in enumerate(files):
        with rasterio.open(f) as d:
            b = d.bounds; seen = d.read(1, out_shape=(d.height // 8, d.width // 8)) > 0
            for o in O:
                X, Y = wt('EPSG:4326', d.crs, *zip(*o['ll'])); e = .35 * o['h'] + 5; m = min(min(X) - e - b.left, b.right - max(X) - e, min(Y) - e - b.bottom, b.top - max(Y) - e)
                r, c = d.index(np.mean(X), np.mean(Y)); r //= 8; c //= 8
                if 0 <= r < seen.shape[0] and 0 <= c < seen.shape[1] and seen[r, c] and m > best.get(o['i'], (-1e9, 0))[0]: best[o['i']] = (m, k)
    unsure = {i for i in best if best[i][0] < 0}   # (cut by a photo's edge)
    G = np.arange(-.60, .601, .01); UU, VV = np.meshgrid(G, G); rec = {}; suns = []   # (G: the leans tried, metres to the east and to the north a metre of height)
    top = lambda m: (lambda q: (G[q[1]], G[q[0]], m[q]))(np.unravel_index(np.where((np.abs(VV) <= .08) & (np.abs(UU) <= .52), m, -9).argmax(), m.shape))   # (the strips are flown north to south: a roof leans east or west)
    for k, f in enumerate(files):
        ids = [i for i in best if best[i][1] == k]
        if not ids: continue
        with rasterio.open(f) as d: T, crs, I = d.transform, d.crs, d.read()
        HH, WW = I.shape[1:]; xy = {o['i']: np.array(wt('EPSG:4326', crs, *zip(*o['ll']))).T for o in O}
        # ---- the lean: a score for every shift tried, for each outline of 15 m or more
        a = nd.gaussian_filter(I[:3].astype(np.float32).mean(0), 1.0); gx = np.clip(nd.sobel(a, 1) / 8, -15, 15); gy = np.clip(nd.sobel(a, 0) / 8, -15, 15); S, C, H, own = [], [], [], {}
        for i in ids:
            o = O[i]
            if o['h'] < 15 or o['base'] > 0: continue
            p = xy[i]; q = np.roll(p, -1, 0); pts, nrm = [], []
            for A, B, l in zip(p, q, np.hypot(*(q - p).T)):
                if l < 4: continue
                n = max(2, int(l / 1.5)); s = (np.arange(n) + .5) / n; pts.append(A + (B - A) * s[:, None]); nrm += [((B - A)[1] / l, -(B - A)[0] / l)] * n
            if len(nrm) < 12: continue
            P, N = np.vstack(pts), np.array(nrm)
            if len(P) > 400: s = np.linspace(0, len(P) - 1, 400).astype(int); P, N = P[s], N[s]
            cc = np.rint((P[:, 0] - T.c)[:, None] / .6 + (UU.ravel() * o['h'] / .6)[None]).astype(int); rr = np.rint((T.f - P[:, 1])[:, None] / .6 - (VV.ravel() * o['h'] / .6)[None]).astype(int)
            ok = (cc >= 0) & (rr >= 0) & (cc < WW) & (rr < HH); cc[~ok] = 0; rr[~ok] = 0; s = np.abs(gx[rr, cc] * N[:, :1] - gy[rr, cc] * N[:, 1:]).mean(0).reshape(UU.shape)
            own[i] = len(S); S.append(nd.gaussian_filter(((s - s.mean()) / (s.std() + 1e-6)).astype(np.float32), 1)); C.append(p.mean(0)); H.append(o['h'])
        if not S: unsure |= set(ids); print(f'  {os.path.basename(f)}: no lean could be found for its {len(ids)} outlines')
        S = np.array(S); C = np.array(C); H = np.array(H); U = np.zeros((len(O), 2)); P = {}
        for o in O:
            p = Polygon([((x - T.c) / .6, (T.f - y) / .6) for x, y in xy[o['i']]]); p = p if p.is_valid else p.buffer(0); b = p.bounds
            if b[2] > -300 and b[3] > -300 and b[0] < WW + 300 and b[1] < HH + 300: P[o['i']] = p
        for i, p in P.items():
            if not len(S): break
            x, y = T.c + p.centroid.x * .6, T.f - p.centroid.y * .6; m = None
            for sx, sy, wo in ((120, 250, 8 if few else 2.5), (400, 1200, 1)):   # (its neighbours', nearer east to west than along the strip; further off where there are none)
                w = np.exp(-((C[:, 0] - x) / sx) ** 2 / 2 - ((C[:, 1] - y) / sy) ** 2 / 2) * np.minimum(H, 80) / 40
                if i in own: w[own[i]] *= wo
                if w.sum() > .3: m = np.tensordot(w, S, 1) / w.sum(); break
            if m is None: m = S[np.hypot(*(C - [x, y]).T).argmin()]
            U[i] = top(m)[:2]
            if i in own and H[own[i]] >= 25: U[i] = top(np.where((UU - U[i, 0]) ** 2 + (VV - U[i, 1]) ** 2 <= .15 ** 2, m + S[own[i]] - 40 * ((UU - U[i, 0]) ** 2 + (VV - U[i, 1]) ** 2), -9))[:2]   # (then by its own edges, near that)
        if few:   # one that disagrees with the middle of three or more others in its strip is picked again near that
            cx = {i: P[i].centroid.x * .6 for i in ids if i in own}; U0 = U.copy()
            for i in cx:
                l = [U0[j, 0] for j in cx if j != i and abs(cx[j] - cx[i]) < 500]
                if len(l) >= 3 and abs(np.median(l) - U0[i, 0]) > .3 and not 0 <= -U0[i, 0] <= max(0, -np.median(l)): r2 = (UU - np.median(l)) ** 2 + VV ** 2; U[i] = top(np.where(r2 <= .15 ** 2, S[own[i]] - 10 * r2, -9))[:2]
        for i in ids:   # not sure of: its own best is elsewhere by a clear margin, or the pick is at the end of what was tried
            if i in own and H[own[i]] >= 30: s = S[own[i]]; e = top(s); unsure |= {i} if np.hypot(e[0] - U[i, 0], e[1] - U[i, 1]) > .08 and e[2] - s[np.abs(G - U[i, 1]).argmin(), np.abs(G - U[i, 0]).argmin()] > 1 else set()
            if abs(U[i, 0]) >= .52 and O[i]['h'] >= 15: unsure.add(i)

        # ---- who is seen at each pixel: every outline swept up along its lean, the highest kept
        def mask(g, m=1):
            if g.is_empty: return None
            x0, y0, x1, y1 = g.bounds; c0, r0 = max(0, int(x0) - m), max(0, int(y0) - m); c1, r1 = min(WW, int(x1) + m + 2), min(HH, int(y1) + m + 2)
            return None if c1 <= c0 or r1 <= r0 else (rasterize([(g, 1)], (r1 - r0, c1 - c0), transform=Affine(1, 0, c0, 0, 1, r0), dtype='uint8').astype(bool), r0, c0)
        Z = np.full((HH, WW), -1, np.float32); ID = np.full((HH, WW), -1, np.int32); GH = np.zeros((HH, WW), np.float32)
        for i in sorted(P, key=lambda i: O[i]['h']):
            o = O[i]; q = mask(P[i])
            if not q: continue
            M, r0, c0 = q; n, m = M.shape; v = GH[r0:r0 + n, c0:c0 + m]; v[M] = np.maximum(v[M], o['h'])
            for h in np.arange(o['base'], o['h'], max(1.0, .9 / max(np.hypot(*U[i]) / .6, 1e-3))).tolist() + [o['h']]:
                a, b = r0 + round(-U[i, 1] * h / .6), c0 + round(U[i, 0] * h / .6)
                if a < 0 or b < 0 or a + n > HH or b + m > WW: continue
                zz = Z[a:a + n, b:b + m]; kk = M & (zz <= h); zz[kk] = h; ID[a:a + n, b:b + m][kk] = i if h == o['h'] else -2 - i
        # ---- the sun: the direction whose shadows of these heights best explain the dark ground
        F = I.astype(np.float32); lum = F[:3].mean(0); ndv = (F[3] - F[0]) / (F[3] + F[0] + 1); ys, xs = np.nonzero(nd.binary_dilation(GH[::9, ::9] > 0, iterations=20)); ys *= 9; xs *= 9
        kk = (ys < HH) & (xs < WW); ys, xs = ys[kk], xs[kk]; kk = (ID[ys, xs] == -1) & (GH[ys, xs] == 0) & (ndv[ys, xs] < .1) & (lum[ys, xs] > 0); ys, xs = ys[kk], xs[kk]
        if len(ys) > 60000: s = np.random.default_rng(1).permutation(len(ys))[:60000]; ys, xs = ys[s], xs[s]
        q = -np.log(lum[ys, xs] + 5)

        def shade(ys, xs, z, az, el, mx=250):
            e, no, t = np.sin(np.radians(az)), np.cos(np.radians(az)), np.tan(np.radians(el)); s = np.zeros(len(ys), bool)
            for D in np.arange(2, mx / t if t > 1 else mx, 1.5): s |= GH[np.clip(np.rint(ys - no * D / .6).astype(int), 0, HH - 1), np.clip(np.rint(xs + e * D / .6).astype(int), 0, WW - 1)] > z + D * t + 1
            return s

        def fit(L):
            r = []
            for az, el in L:
                s = shade(ys, xs, 0, az, el)
                if 100 < s.sum() < len(s) - 100: r.append((np.corrcoef(s, q)[0, 1], az, el))
            return max(r) if r else None
        if few: sun = (1, 116, 58) if YEAR + '0520' in f else (1, 92, 38)   # (too few shadows to go by: as found in downtown Oakland the same day, and in the fullest photo of the other)
        else:
            sun = fit([(a, e) for a in range(80, 285, 12) for e in (35, 45, 55, 65, 72)]); sun = sun and fit([(a, e) for a in range(sun[1] - 9, sun[1] + 10, 3) for e in range(sun[2] - 9, sun[2] + 10, 3)])
            if not sun or sun[0] < .12: sun = (0,) + (suns[0] if suns else (140, 65))
            else: suns.append(sun[1:])
        print(f'  {os.path.basename(f)}: {len(ids)} outlines, lean east-west {np.round(np.percentile(U[ids, 0], [0, 50, 100]), 2).tolist()}, sun {sun[1]} degrees round, {sun[2]} up', flush=True)
        # ---- the colours
        mid = lambda px: (lambda m: (m, 1.4826 * np.median(np.abs(px - m[:, None]).max(0))))(np.median(px, 1))
        for i in ids:
            o = O[i]; dx, dy = U[i, 0] * o['h'] / .6, -U[i, 1] * o['h'] / .6; q = mask(translate(P[i].buffer(-1.5 / .6), dx, dy), 0)
            if not q: continue
            M, r, c = q; vis = M & (ID[r:r + M.shape[0], c:c + M.shape[1]] == i); px = I[:, r:r + M.shape[0], c:c + M.shape[1]][:, vis]; px = px[:, px.sum(0) > 0]
            if not px.shape[1]: continue
            w = px.astype(np.float32); l = w[:3].mean(0); dark = (l < 75) & (w[2] >= w[0] * 1.03); lit = ~dark; rr, cc = np.nonzero(vis); s = np.random.default_rng(1).permutation(len(rr))[:3000]
            sh = float(shade(np.clip(np.rint(r + rr[s] - dy).astype(int), 0, HH - 1), np.clip(np.rint(c + cc[s] - dx).astype(int), 0, WW - 1), float(o['h']), sun[1], sun[2]).mean())
            use = lit if sh > .1 and dark.mean() > .1 and lit.sum() >= 30 else np.ones(len(l), bool); col, sp = mid(px[:3][:, use])
            rec[i] = dict(rgb=col, sp=float(sp), n=int(use.sum()), sh=sh, veg=float(((w[3] - w[0]) / (w[3] + w[0] + 1) > .15).mean()), seen=px.shape[1] / M.sum())

    # ---- the nearest tone, and the warnings
    def lab(c):
        c = np.atleast_2d(np.asarray(c, float)) / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92); X = c @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / [.9505, 1, 1.089]
        f = np.where(X > .008856, np.cbrt(X), 7.787 * X + 16 / 116); return np.c_[116 * f[:, 1] - 16, 500 * (f[:, 0] - f[:, 1]), 200 * (f[:, 1] - f[:, 2])]
    PL = lab([c for _, c in TONES]); roof, snap, flags = {}, {}, {}
    for i in sorted(rec):
        r = rec[i]; roof[i] = [int(round(float(v))) for v in r['rgb']] + [round(r['sp'], 1), r['n']]; snap[i] = int((((lab(r['rgb']) - PL) * [.5, 1.8, 1.8]) ** 2).sum(1).argmin())   # (a hue counts for more than a shade)
        l = [k for k, v in (('few', r['n'] < 30), ('shadowed', r['sh'] > .5 and np.mean(r['rgb']) < 100), ('green', r['veg'] > .3), ('mixed', r['sp'] > 30), ('hidden', r['seen'] < .5), ('lean', i in unsure)) if v]
        if l: flags[i] = l
    return roof, snap, flags


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='The roofs\' real colours for the 3D map (README.md beside this file).'); ap.add_argument('step', choices=['sample', 'pack']); ap.add_argument('--data', required=True); ap.add_argument('--area', choices=AREAS, action='append')
    a = ap.parse_args(); data = os.path.abspath(a.data)
    if (data + os.sep).startswith(ROOT + os.sep): raise SystemExit('--data: keep it outside the repository')
    if a.step == 'pack': pack(data)
    else:
        for n in a.area or AREAS: sample(n, data)
