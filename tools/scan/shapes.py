#!/usr/bin/env python3
"""Turns the measured roofs (measure.py) into what the 3D map can draw: one height a building, and the real steps, rooftop rooms and gables of those that have them.

    python -I tools/scan/shapes.py --data <dir>

Reads detail.json, grids/ and cells/ of the folder measure.py filled, and writes shapes.json there: outline -> { h: the main roof, metres above the ground at the
building's middle; ok: whether it is to be trusted, why: if not, why not; and, for a trusted one,
  body: where its walls stop, when that is not h; a: the bearing of its longest wall, degrees north of east, 0 to 89; top: its highest real level
  m: what stands on that, each on the body (parent 0) or on an earlier one (1, 2, ...): [parent, top, 'r', x, y, half length, half width] an oblong along a, or [parent, top, 'p', x, y, ...]
  g: [0 along a or 1 across it, eave, rise] a gable }. x, y: metres east and north of the area's origin, as js/map3d/buildings.js counts them."""
import argparse, json, math, os, sys, warnings
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, shapely, shapely.affinity, rasterio.features
from rasterio.transform import Affine
from scipy import ndimage as nd
from shapely.geometry import Polygon, box, shape
from measure import NONE, ROOT, grids, world
CONF = .6                 # the least confidence a height is taken at (gables: PITCH)
PITCH = .7
RISE = 2.2                # what stands less than this over the roof about it is part of that roof, metres
ROOM = 12                 # the smallest thing on a roof that is drawn, square metres
MOST = 6                  # and the most of them on one building


def ground_grid(data):
    "the scan's own ground points as one 2 m grid of the whole area: (heights, x of its columns, y of its rows)"
    F = sorted(f[:8] for f in os.listdir(data + '/cells') if f.endswith('.npz')); X = [int(f[:4]) * 100 for f in F]; Y = [int(f[4:]) * 100 for f in F]; x0, y0 = min(X), min(Y)
    G = np.full(((max(Y) - y0 + 500) // 2, (max(X) - x0 + 500) // 2), np.nan)
    for f, x, y in zip(F, X, Y):
        with np.load(f'{data}/cells/{f}.npz', allow_pickle=False) as z: g = z['gnd'].astype(float)
        g[g == NONE] = np.nan; g = g.reshape(250, 4, 250, 4).transpose(0, 2, 1, 3).reshape(250, 250, 16); j, i = (y - y0) // 2, (x - x0) // 2; G[j:j + 250, i:i + 250] = np.nanmedian(g, -1) / 100 - 50
    return G, x0 + (np.arange(G.shape[1]) + .5) * 2, y0 + (np.arange(G.shape[0]) + .5) * 2


def ground_mid(p, G, X, Y, far=20):
    """the ground at the building's middle (the mean of its corners: where the map takes the ground from), by a plane through the ground 1 to 20 m round it. On a hill the middle
    height of that ground is not it, as a neighbour hides one side: against the City's own heights of 2010 this halves the difference on the steepest streets"""
    a, b, c, d = p.bounds; i0, i1 = np.searchsorted(X, (a - far, c + far)); j0, j1 = np.searchsorted(Y, (b - far, d + far)); z = G[j0:j1, i0:i1]; x, y = np.meshgrid(X[i0:i1], Y[j0:j1]); k = np.isfinite(z); x, y, z = x[k], y[k], z[k]
    r = shapely.distance(shapely.points(x, y), p); k = (r > 1) & (r < far); x, y, z, r = x[k], y[k], z[k], r[k]
    if len(z) < 12: return None
    cx, cy = np.mean(np.array(p.exterior.coords[:-1]), 0); A = np.c_[np.ones(len(z)), x - cx, y - cy]; w0 = 1 / (1 + r / 6); w = w0
    for _ in range(6): s = np.linalg.lstsq(A * w[:, None], z * w, rcond=None)[0]; w = w0 / np.maximum(1, abs(A @ s - z) / .8)   # (a retaining wall or a car ramp counts for less)
    if len(set(((np.arctan2(y - cy, x - cx) + math.pi) // (math.pi / 4)).astype(int))) < 4 or math.hypot(s[1], s[2]) > .45: return None   # (ground on one side alone does not say how it falls)
    return float(s[0])


def frame(p):
    "the bearing of the outline's longest wall, 0 to 89 degrees north of east"
    q = np.array(p.exterior.coords); d = np.diff(q, axis=0); k = np.hypot(d[:, 0], d[:, 1]).argmax(); return int(round(math.degrees(math.atan2(d[k, 1], d[k, 0])))) % 90


def modes(v):
    "the heights flat parts of a set of heights lie at: [(height, share of the set within 0.6 m), ...], the lowest first"
    if len(v) < 6: return []
    h, e = np.histogram(v, np.arange(v.min() - .25, v.max() + .75, .25)); h = nd.uniform_filter1d(h.astype(float), 3) * 3; out = []
    while h.max() >= max(4, .08 * len(v)) and len(out) < 8:
        c = e[h.argmax()] + .125; c = float(np.median(v[abs(v - c) < .6])) if (abs(v - c) < .6).any() else c; out.append((c, float((abs(v - c) < .6).mean()))); h[abs(e[:-1] + .125 - c) < 1.2] = 0
    return sorted(out)


class Roof:
    "one outline's roof picture, turned to its longest wall and filled out past its edges (the scan's cells on the edge itself see walls)"
    def __init__(s, p, q, up, ang):
        s.c = c = q['cell']; s.a = math.radians(ang); s.o = p.centroid.coords[0]; s.P = s.turn(p, -1); a, b, x1, y1 = s.P.bounds; s.x0, s.y0 = a - 3 * c, b - 3 * c; w, h = int((x1 - a) / c) + 7, int((y1 - b) / c) + 7
        U, V = np.meshgrid(s.x0 + (np.arange(w) + .5) * c, s.y0 + (np.arange(h) + .5) * c); s.U, s.V = U, V; C, S = math.cos(s.a), math.sin(s.a); X, Y = s.o[0] + U * C - V * S, s.o[1] + U * S + V * C
        i, j = np.floor((X - q['x']) / c).astype(int), np.floor((Y - q['y']) / c).astype(int); H, W = q['z'].shape; ok = (i >= 0) & (i < W) & (j >= 0) & (j < H); z = np.full(U.shape, np.nan); z[ok] = q['z'][j[ok], i[ok]]
        s.in_ = shapely.contains_xy(s.P, U, V); s.core = shapely.contains_xy(s.P.buffer(-1.), U, V) & np.isfinite(z); s.ok = s.core.sum() * c * c >= 25
        if not s.ok: return
        s.wide = shapely.contains_xy(s.P.buffer(1.6 * c), U, V); s.band = s.wide & ~shapely.contains_xy(s.P.buffer(-1.7), U, V); s.Z = nd.median_filter(z[tuple(nd.distance_transform_edt(~s.core, return_distances=False, return_indices=True))], 3) + up; s.A = p.area

    def turn(s, g, way): return shapely.affinity.translate(shapely.affinity.rotate(g, math.degrees(-s.a), origin=s.o), -s.o[0], -s.o[1]) if way < 0 else shapely.affinity.rotate(shapely.affinity.translate(g, *s.o), math.degrees(s.a), origin=s.o)

    def low(s, main):
        "the height of a wing or a yard well under the main roof and open to its edge, or None: the walls stop there and the main roof is a mass on it"
        c = s.c; n = max(3, int(4.5 / c)); lo = nd.binary_opening(s.wide & (s.Z < main - 3), np.ones((n, n))); lab, k = nd.label(lo); best = None
        for j in range(1, k + 1):
            m = lab == j; ar = (m & s.in_).sum() * c * c
            if ar < max(40, .07 * s.A) or not (m & ~s.in_).any(): continue
            v = s.Z[m & s.core]; L = [q[0] for q in modes(v) if q[1] >= .3]
            lev = L[0] if L else float(np.median(v)) if ar >= .1 * s.A and len(v) else None
            if lev is not None and (best is None or lev < best): best = lev
        return best and max(best, 3.)

    def spill(s, m, lev):
        "whether a tall thin piece is the edge of the building next door, that the outline runs a little over"
        c = s.c; k = max(1, int(3 / c)); thin = nd.binary_erosion(m, np.ones((3, 3)), iterations=k).sum() * c * c < 10 and not nd.binary_opening(m & s.in_, np.ones((int(7 / c), int(7 / c)))).any()
        return thin and bool((m & ~s.in_).any())

    def masses(s, body):
        "what stands on a roof at height body: [parent, top, mask], ...; and the height the walls really stop at (a mass over nearly all of the roof is the roof)"
        out = []; low = s.wide; c = s.c

        def on(mask, level, parent, depth):
            nonlocal body
            hi = nd.binary_opening(mask & (s.Z > level + RISE), np.ones((3, 3))); lab, n = nd.label(hi)
            for k in range(1, n + 1):
                m = nd.binary_fill_holes(lab == k); ar = (m & s.in_).sum() * c * c
                if ar < max(ROOM, .012 * s.A): continue
                core = nd.binary_erosion(m) & s.core; v = s.Z[core if core.sum() >= 6 else m & s.in_]
                if len(v) < 5: continue
                L = [q for q in modes(v) if q[1] >= .15 and q[0] > level + RISE * .8]; mid = float(np.median(v)); lev = L[0][0] if L else mid if (abs(v - mid) < 1.).mean() >= .55 or ar >= .15 * s.A and (abs(v - mid) < 2.5).mean() >= .5 else None   # (rough all over: a tree, a mast, pipes)
                if lev is None or lev - level < RISE * .9: continue
                if lev > 1.5 * level + 6 and s.spill(m, lev): continue
                if not depth and ar >= .92 * s.A: body = lev; out.clear(); on(m, lev, 0, 1); return
                out.append([parent, lev, m, ar, (lev - level) * ar]); me = len(out)
                if depth < 3: on(m, lev, me, depth + 1)
        on(low, body, 0, 0)
        # the largest few, a mass with what it stands on
        keep = set()
        for k in sorted(range(len(out)), key=lambda k: -out[k][4]):
            need = set(); q = k + 1
            while q: need.add(q); q = out[q - 1][0]
            if len(keep | need) <= MOST: keep |= need
        num = {0: 0}; r = []
        for k in range(1, len(out) + 1):
            if k in keep: num[k] = len(r) + 1; r.append([num[out[k - 1][0]]] + out[k - 1][1:4])
        return body, r

    def ring(s, m, under):
        "a mask as an oblong ('r', middle, half sizes) or a ring of a few points ('p', ...), inside the shape it stands on; in the turned frame"
        c = s.c
        if m.sum() * c * c > 100: m = m | nd.binary_dilation(m, np.ones((3, 3)), iterations=max(1, round(1.6 / c))) & s.band   # (a step within a pace of the outline is meant to stand on it)
        for size in (6.5, 4.5, 3) if m.sum() * c * c > 100 else ():   # (its nooks and spurs left out: its corners stay square)
            e = np.ones((max(3, round(size / c)),) * 2); w = nd.binary_opening(nd.binary_closing(np.pad(m, 9), e), e)[9:-9, 9:-9]
            if (w & m).sum() >= .9 * m.sum() and w.sum() <= 1.1 * m.sum(): m = w; break
        g = max((shape(a) for a, v in rasterio.features.shapes(m.astype(np.uint8), mask=m, transform=Affine(c, 0, s.x0, 0, c, s.y0)) if v), key=lambda g: g.area); a, b, x1, y1 = g.bounds; B = (x1 - a) * (y1 - b); f = g.area / B
        side = (m & ~s.in_).sum() > 2   # (it reaches the outline's edge: there the outline itself is its edge, and nothing is trimmed)
        if f >= (.9 if side else .8):   # nearly an oblong: one of its area
            k = 0 if side else ((x1 - a) + (y1 - b) - math.sqrt(((x1 - a) + (y1 - b)) ** 2 - 4 * (B - g.area))) / 4; g = box(a + k, b + k, x1 - k, y1 - k)
            if not side and g.intersection(under).area >= .96 * g.area: a, b, x1, y1 = g.bounds; return ['r', (a + x1) / 2, (b + y1) / 2, (x1 - a) / 2, (y1 - b) / 2], g
        for tol in (.8 * c, 1.2 * c, 1.8 * c, 2.6 * c, 4 * c):
            r = Polygon(g.exterior).simplify(tol).buffer(0).intersection(under)
            r = max(getattr(r, 'geoms', [r]), key=lambda g: g.area) if not r.is_empty else r
            if r.geom_type != 'Polygon' or r.area < 8: return None
            r = Polygon(r.exterior).simplify(.4)
            if len(r.exterior.coords) <= 9 + (r.area > 600) * 4: break
        for tol in (1, 2, 3, 4):
            if len(r.exterior.coords) > 13: r = r.simplify(tol)
        return (['p'] + [v for x in r.exterior.coords[:-1] for v in x], r) if r.is_valid and r.geom_type == 'Polygon' else None

    def gable(s):
        "a roof of two slopes along the outline or across it, when that explains the heights far better than a flat one: [axis, eave, rise] or None"
        a, b, x1, y1 = s.P.bounds
        if s.P.area < .78 * (x1 - a) * (y1 - b): return None
        z = s.Z[s.core]; flat = np.sqrt(np.mean((z - np.median(z)) ** 2)); best = None
        for ax, t in ((0, abs(s.V - (b + y1) / 2) / ((y1 - b) / 2)), (1, abs(s.U - (a + x1) / 2) / ((x1 - a) / 2))):
            A = np.c_[np.ones(len(z)), 1 - np.minimum(1, t[s.core])]; w = np.ones(len(z))
            for _ in range(5): q = np.linalg.lstsq(A * w[:, None], z * w, rcond=None)[0]; w = 1 / np.maximum(1, abs(A @ q - z) / .5)   # (dormers and chimneys count for less)
            e = np.sqrt(np.mean(np.minimum(abs(A @ q - z), 3) ** 2))
            if q[1] >= 1. and q[0] > 2 and (best is None or e < best[0]): best = (e, [ax, float(q[0]), float(q[1])])
        return best[1] if best and best[0] < .7 * flat else None

    def error(s, h, body=None, sh=(), g=None):
        "how far a drawn roof is from the scan's, the middle of the roof cell by cell, metres: (mean, share of the roof more than 2 m off)"
        z = np.full(s.Z.shape, float(h if body is None else body))
        for top, poly in sh: z[shapely.contains_xy(poly, s.U, s.V)] = top
        if g: a, b, x1, y1 = s.P.bounds; t = abs(s.U - (a + x1) / 2) / ((x1 - a) / 2) if g[0] else abs(s.V - (b + y1) / 2) / ((y1 - b) / 2); z = g[1] + g[2] * (1 - np.minimum(1, t))
        d = abs(z - s.Z)[s.core]; return round(float(d.mean()), 2), round(float((d > 2).mean()), 3)


def main(data):
    warnings.simplefilter('ignore'); D = json.load(open(data + '/detail.json'))['outlines']; C, P, _ = world(); Q = grids(data); G, X, Y = ground_grid(data); out = {}
    # from the scan's metres back to the map's (one scale each way, no turn worth counting over a building)
    M = [np.polyfit(np.concatenate([[p.bounds[0], p.bounds[2]] for p in P]), np.concatenate([[min(q[0] for q in o['p']), max(q[0] for q in o['p'])] for o in C]), 1), np.polyfit(np.concatenate([[p.bounds[1], p.bounds[3]] for p in P]), np.concatenate([[min(q[1] for q in o['p']), max(q[1] for q in o['p'])] for o in C]), 1)]
    home = lambda xs: [round(float(np.polyval(M[k % 2], v)) * 2) / 2 for k, v in enumerate(xs)]
    for i, (o, p) in enumerate(zip(C, P)):
        d = D[str(i)]; r = out[i] = dict(cls=d['cls'], conf=d.get('conf', 0)); cls = d['cls']
        if d.get('h') is None or cls == 'unclear' and not d.get('levels') and d.get('why'): r.update(ok=0, why=d.get('why', 'unclear')); continue
        g = ground_mid(p, G, X, Y); up = d['ground'] - g if g is not None and abs(d['ground'] - g) < 12 else 0.; r['h'] = round(d['h'] + up, 1); r['up'] = round(up, 2)
        why = 'unclear' if cls == 'unclear' else 'low confidence' if d['conf'] < (PITCH if cls == 'pitched' else CONF) else 'mostly under another outline' if d['covered'] > .5 else 'not above where it starts' if r['h'] < o['base'] + 2.5 else None
        r['ok'] = int(not why)
        if why: r['why'] = why
        R = Roof(p, Q[i], up, frame(p)) if i in Q else None
        if not R or not R.ok or d['covered'] > .05: continue
        e0 = R.error(o['h']); r['e'] = [e0, R.error(r['h'])]
        if why and why not in ('unclear', 'low confidence'): r['e'][1] = e0; continue   # (these two are worked out all the same, for a look at them: tools/scan3d.js TAKE)
        r['a'] = frame(p); sh = []; body = r['h']; g = None
        if cls == 'pitched': g = R.gable()
        elif cls in ('flat', 'stepped', 'unclear'):
            if cls != 'flat': body = min([l[0] for l in d['levels'] if l[1] >= .15 and l[1] * d['cells'] * d['up'] * .25 >= 15] or [d['h']]) + up
            low = R.low(body); body = body if low is None else min(body, low)
            body, L = R.masses(max(body, 2.5)); num = {0: 0}; polys = {0: R.P}; r['m'] = []; r['ar'] = []
            for k, (par, top, m, ar) in enumerate(L, 1):
                q = R.ring(m, polys[par]) if par in polys else None
                if not q: continue
                polys[k] = q[1]; num[k] = len(r['m']) + 1; sh.append((top, q[1])); v = q[0]; f = lambda x, y: R.turn(shapely.Point(x, y), 1).coords[0]
                pts = home(f(*v[1:3])) + [max(1, round(v[3] * 2) / 2), max(1, round(v[4] * 2) / 2)] if v[0] == 'r' else [w for j in range(1, len(v), 2) for w in home(f(v[j], v[j + 1]))]
                r['m'].append([num[par], round(top, 1), v[0]] + pts); r['ar'].append(round(q[1].area))
            if not r['m']: del r['m'], r['ar']
        if abs(body - r['h']) > .05: r['body'] = round(body, 1)
        if g: r['g'] = [g[0], round(g[1], 1), round(g[2], 1)]
        big = [q[1] for q, a in zip(r.get('m', []), r.get('ar', [])) if a >= min(.12 * p.area, 150) and a >= 25]; r['top'] = round(max([body] + big), 1)
        r['e'].append(R.error(0, body, sh, g))
    json.dump(out, open(data + '/shapes.json', 'w'), separators=(',', ':')); T = [r for r in out.values() if r['ok']]
    print(f'{len(out)} outlines: {len(T)} heights to be trusted, {sum("m" in r for r in T)} with something on the roof ({sum(len(r["m"]) for r in T if "m" in r)} masses), {sum("g" in r for r in T)} gables')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='The measured roofs as what the 3D map draws (README.md beside this file).'); ap.add_argument('--data', required=True); data = os.path.abspath(ap.parse_args().data)
    if (data + os.sep).startswith(ROOT + os.sep): raise SystemExit('--data: keep it outside the repository')
    main(data)
