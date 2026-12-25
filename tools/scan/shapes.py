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
from measure import NONE, ROOT, area_core, grids, sum_of, world
CONF = .6                 # the least confidence a height is taken at (gables: PITCH)
PITCH = .7
RISE = 2.2                # what stands less than this over the roof about it is part of that roof, metres
ROOM = 12                 # the smallest thing on a roof that is drawn, square metres
MOST = 6                  # and the most of them on one building
GAIN, SHARE = 1., .6      # the second rule: the drawn roof is this much nearer the scan than the height the map had, in metres and as a share of what that is off
COURT = 60                # the smallest court in the middle of a building that is left open, square metres (and at least 5 m deep)
SUM = 3439256213          # the sum (measure.py sum_of) of the outlines HAND was written for: its numbers are places in that list

# Roofs of a few clear shapes the rules cannot find (domes, crossed gables, spires), read by hand off the scan's own cells: outline -> (where the walls stop, its parts, each [what it stands on (0 the
# walls), its eave, its middle along and across the longest wall in metres from the outline's own, half its size each way (a round's: its radius, twice), the kind of its top, how far that rises]).
# Kinds: 0 flat, 1 a gable along that wall, 2 across it, 3 to a point, 4 a dome, 5 an eight-sided cone
HAND = {
    14: (22.6, [[0, 23.6, 0, -4.6, 31, 31, 5, 9.4], [1, 34.4, 0, -4.6, 5.5, 5.5, 5, 2.2]]),    # Bill Graham Civic Auditorium
    195: (10, [[0, 16, 0, .5, 6.5, 24, 2, 3.6], [0, 16.5, 0, -5.7, 18, 7, 1, 3.3], [0, 25, -9.3, 21.3, 3.7, 3.7, 0, 0], [3, 26.4, -9.3, 21.3, 3.3, 3.3, 4, 8.2], [0, 25, 8.7, 21.3, 3.7, 3.7, 0, 0], [5, 26.4, 8.7, 21.3, 3.3, 3.3, 4, 8.2]]),    # St. Joseph's, Howard Street
    2820: (18, [[0, 21, 0, 0, 12, 12, 4, 9.6]]),    # the bank at 1 Grant Avenue
    5639: (51, [[0, 68.5, -17, 5.5, 9.5, 9.5, 0, 0], [1, 69.5, -17, 5.5, 8.5, 8.5, 4, 9], [0, 57.6, 32.5, -.5, 5, 4.5, 0, 0]]),    # a domed corner tower by the Hilton
    6442: (112, [[0, 116.5, 0, 3, 15.5, 15.5, 3, 11.5]]),    # 123 Mission Street
    3091: (14.5, [[0, 21.4, .5, -.8, 22.5, 6.8, 1, 3.5], [0, 22, -3, 9.5, 6.2, 7, 2, 3], [2, 36, -1.7, 12.5, 2.9, 2.9, 3, 6.5]]),    # St. Boniface
}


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


def inset(q, w):
    "a ring with every side moved in by w, corner by corner as js/map3d/real.js does it, or None where a side would vanish or turn"
    n = len(q); q = np.array(q); q = q[::-1] if Polygon(q).exterior.is_ccw is False else q; d = np.roll(q, -1, 0) - q; l = np.hypot(d[:, 0], d[:, 1])
    if l.min() < .05: return None
    N = np.c_[-d[:, 1], d[:, 0]] / l[:, None]; P = np.roll(N, 1, 0); k = 1 + (N * P).sum(1)
    if k.min() < .3: return None
    r = q + (N + P) / k[:, None] * w; e = np.roll(r, -1, 0) - r; g = Polygon(r); return g if (e * d).sum(1).min() > 0 and g.is_valid else None


class Roof:
    "one outline's roof picture, turned to its longest wall and filled out past its edges (the scan's cells on the edge itself see walls)"
    def __init__(s, p, q, up, ang):
        s.c = c = q['cell']; s.a = math.radians(ang); s.o = p.centroid.coords[0]; s.P = s.turn(p, -1); a, b, x1, y1 = s.P.bounds; s.x0, s.y0 = a - 3 * c, b - 3 * c; w, h = int((x1 - a) / c) + 7, int((y1 - b) / c) + 7
        U, V = np.meshgrid(s.x0 + (np.arange(w) + .5) * c, s.y0 + (np.arange(h) + .5) * c); s.U, s.V = U, V; C, S = math.cos(s.a), math.sin(s.a); X, Y = s.o[0] + U * C - V * S, s.o[1] + U * S + V * C
        i, j = np.floor((X - q['x']) / c).astype(int), np.floor((Y - q['y']) / c).astype(int); H, W = q['z'].shape; ok = (i >= 0) & (i < W) & (j >= 0) & (j < H); z = np.full(U.shape, np.nan); z[ok] = q['z'][j[ok], i[ok]]
        s.in_ = shapely.contains_xy(s.P, U, V); s.core = shapely.contains_xy(s.P.buffer(-1.), U, V) & np.isfinite(z); s.ok = s.core.sum() * c * c >= 25
        if not s.ok: return
        s.wide = shapely.contains_xy(s.P.buffer(1.6 * c), U, V); s.band = s.wide & ~shapely.contains_xy(s.P.buffer(-1.7), U, V); s.Z = nd.median_filter(z[tuple(nd.distance_transform_edt(~s.core, return_distances=False, return_indices=True))], 3) + up; s.A = p.area
        e = np.diff(np.array(s.P.exterior.coords), axis=0); l = np.hypot(e[:, 0], e[:, 1]); s.even = float(l[np.abs(e).min(1) < .2 * l].sum() > .6 * l.sum())   # (whether most of its walls are square to each other)

    def turn(s, g, way): return shapely.affinity.translate(shapely.affinity.rotate(g, math.degrees(-s.a), origin=s.o), -s.o[0], -s.o[1]) if way < 0 else shapely.affinity.rotate(shapely.affinity.translate(g, *s.o), math.degrees(s.a), origin=s.o)

    def low(s, main):
        "the height of a wing or a yard well under the main roof and open to its edge, or of a court in its middle, or None: the walls stop there and the main roof is a mass on it"
        c = s.c; n = max(3, int(4.5 / c)); lo = nd.binary_opening(s.wide & (s.Z < main - 3), np.ones((n, n))); lab, k = nd.label(lo); best = None
        for j in range(1, k + 1):
            m = lab == j; ar = (m & s.in_).sum() * c * c
            if ar < max(40, .07 * s.A) if (m & ~s.in_).any() else not s.court(m, main): continue
            v = s.Z[m & s.core]; L = [q[0] for q in modes(v) if q[1] >= .3]
            lev = L[0] if L else float(np.median(v)) if ar >= .1 * s.A and len(v) else None
            if lev is not None and (best is None or lev < best): best = lev
        return best and max(best, 3.)

    def court(s, m, lev):
        "whether a low place inside a roof at height lev is a court, open to the sky: large and deep enough to be seen, and not a slot"
        c = s.c; n = max(2, int(5 / c)); return (m & s.in_).sum() * c * c >= max(COURT, .03 * s.A) and float(np.median(s.Z[m])) < lev - 5 and bool(nd.binary_opening(m, np.ones((n, n))).any())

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
                raw = lab == k; m = nd.binary_fill_holes(raw); ar = (m & s.in_).sum() * c * c
                if ar < max(ROOM, .012 * s.A): continue
                n0 = max(2, round(3.4 / c)); fat = nd.binary_opening(np.pad(m, 5), np.ones((n0, n0)))[5:-5, 5:-5] & m
                if fat.sum() < .5 * m.sum(): continue   # (a screen, a sign, a parapet, the edge of the building next door: a fin, not a mass)
                core = nd.binary_erosion(m) & s.core; v = s.Z[core if core.sum() >= 6 else m & s.in_]
                if len(v) < 5: continue
                L = [q for q in modes(v) if q[1] >= .15 and q[0] > level + RISE * .8]; mid = float(np.median(v)); lev = max((q for q in L if q[0] < L[0][0] + RISE), key=lambda q: q[1])[0] if L else mid if (abs(v - mid) < 1.).mean() >= .55 or ar >= .15 * s.A and (abs(v - mid) < 2.5).mean() >= .5 else None   # (rough all over: a tree, a mast, pipes)
                if lev is None or lev - level < RISE * .9: continue
                if lev > 1.5 * level + 6 and s.spill(m, lev): continue
                hl, hn = nd.label(m & ~raw)
                for j in range(1, hn + 1):
                    if s.court(hl == j, lev): m = m & ~(hl == j)
                if not depth and ar >= .92 * s.A and not (m != nd.binary_fill_holes(m)).any(): body = lev; out.clear(); on(m, lev, 0, 1); return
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

    def square(s, r, tol, most):
        "a ring of cells' edges with every jog shorter than tol taken out, then the shortest until no more than most corners are left; its sides stay along the outline's walls"
        p = [tuple(q) for q in r]; k = 0
        while k < len(p) and len(p) > 4:   # (points in the middle of a side)
            a, b, d = p[k - 1], p[k], p[(k + 1) % len(p)]
            if a[0] == b[0] == d[0] or a[1] == b[1] == d[1]: p.pop(k); k = max(0, k - 1)
            else: k += 1
        while len(p) > 4:
            n = len(p); L = [abs(p[(k + 1) % n][0] - p[k][0]) + abs(p[(k + 1) % n][1] - p[k][1]) for k in range(n)]; k = min(range(n), key=L.__getitem__)
            if L[k] >= tol and n <= most: break
            i0, i1, i2, i3 = (k - 1) % n, k, (k + 1) % n, (k + 2) % n; ax = 0 if p[i0][0] == p[i1][0] else 1   # (the sides before and after it lie at one x, or at one y)
            u, v = p[i0], p[i3]; same = (p[i1][1 - ax] - u[1 - ax]) * (v[1 - ax] - p[i2][1 - ax]) > 0; la, lb = L[i0], L[i2]
            if same: w = (p[i1][ax] * la + p[i2][ax] * lb) / (la + lb)   # a jog: the two sides become one, between them
            else: w = p[i1][ax] if la > lb else p[i2][ax]                # a spur or a notch: it goes back to the shorter of its sides
            q = list(p)
            if same: q[i0] = (w, u[1]) if ax == 0 else (u[0], w); q[i3] = (w, v[1]) if ax == 0 else (v[0], w); drop = {i1, i2}
            elif la > lb: e = v[1 - ax]; q[i1] = (p[i1][0], e) if ax == 0 else (e, p[i1][1]); drop = {i2, i3}
            else: e = u[1 - ax]; q[i2] = (p[i2][0], e) if ax == 0 else (e, p[i2][1]); drop = {i0, i1}
            p = [x for j, x in enumerate(q) if j not in drop]
            k = 0
            while k < len(p) and len(p) > 4:
                a, b, d = p[k - 1], p[k], p[(k + 1) % len(p)]
                if abs(a[0] - b[0]) + abs(a[1] - b[1]) < 1e-9 or a[0] == b[0] == d[0] or a[1] == b[1] == d[1]: p.pop(k); k = max(0, k - 1)
                else: k += 1
        return p

    def ring(s, m, under, lev):
        """a mask as an oblong ('r', middle, half sizes) or a ring of a few points ('p', ...), inside the shape it stands on; in the turned frame. Its sides run along the outline's walls where that
        fits the mask about as well as any other few points would; a court in it is joined to its edge by a cut of no width, so it stays one ring. lev: the height of its top"""
        c = s.c
        if m.sum() * c * c > 100: m = m | nd.binary_dilation(m, np.ones((3, 3)), iterations=max(1, round(1.6 / c))) & s.band   # (a step within a pace of the outline is meant to stand on it)
        full = nd.binary_fill_holes(m); lab, k = nd.label(full & ~m); holes = [lab == j for j in range(1, k + 1) if (lab == j).sum() * c * c >= COURT * .7]; m = full
        for size in (6.5, 4.5, 3) if m.sum() * c * c > 100 else ():   # (its nooks and spurs left out: its corners stay square)
            e = np.ones((max(3, round(size / c)),) * 2); w = nd.binary_opening(nd.binary_closing(np.pad(m, 9), e), e)[9:-9, 9:-9]
            if (w & m).sum() >= .9 * m.sum() and w.sum() <= 1.1 * m.sum(): m = w; break
        cells = lambda m: max((Polygon(shape(a).exterior) for a, v in rasterio.features.shapes(m.astype(np.uint8), mask=m, transform=Affine(c, 0, s.x0, 0, c, s.y0)) if v), key=lambda g: g.area)
        g = cells(m); a, b, x1, y1 = g.bounds; B = (x1 - a) * (y1 - b); f = g.area / B
        side = (m & ~s.in_).sum() > 2   # (it reaches the outline's edge: there the outline itself is its edge, and nothing is trimmed)
        if f >= (.9 if side else .8):   # nearly an oblong: one of its area
            k = 0 if side else ((x1 - a) + (y1 - b) - math.sqrt(((x1 - a) + (y1 - b)) ** 2 - 4 * (B - g.area))) / 4; r = box(a + k, b + k, x1 - k, y1 - k)
            if not side and not holes and r.intersection(under).area >= .96 * r.area: a, b, x1, y1 = r.bounds; return ['r', (a + x1) / 2, (b + y1) / 2, (x1 - a) / 2, (y1 - b) / 2], r
            g = r
        if f < (.9 if side else .8):
            most = 8 + (g.area > 400) * 4 + (g.area > 2500) * 4
            fit = lambda r: (shapely.contains_xy(r, s.U, s.V) & m).sum() / max(1, (shapely.contains_xy(r, s.U, s.V) | m).sum())   # (the share of the two that is in both)
            q = Polygon(s.square(list(g.exterior.coords)[:-1], min(6., max(2.5 * c, .12 * math.sqrt(g.area))), most))
            for tol in (.8 * c, 1.2 * c, 1.8 * c, 2.6 * c, 4 * c):
                r = Polygon(g.exterior).simplify(tol).buffer(0); r = max(getattr(r, 'geoms', [r]), key=lambda g: g.area)
                if len(r.exterior.coords) <= 9 + (r.area > 600) * 4: break
            g = q if q.is_valid and q.area > 8 and fit(q) >= fit(r) - (.07 if g.area < 500 else .04) * s.even else r
        one = lambda r: max((p for p in getattr(r, 'geoms', [r]) if p.geom_type == 'Polygon'), key=lambda p: p.area, default=None)
        r = one(g.buffer(0).intersection(under))
        if r is None or r.area < 8: return None
        # a ledge under 1.8 m wide between it and the edge of what it stands on is the scan's unsure edge, not a ledge
        rest = under.difference(r); wide = rest.buffer(-.9).buffer(.95, join_style='mitre'); r = one(r.union(rest.difference(wide)).buffer(.06, join_style='mitre').buffer(-.06, join_style='mitre').intersection(under))
        w = r and one(r.buffer(-1, join_style='mitre').buffer(1, join_style='mitre').intersection(under)); r = w if w is not None and w.area > .8 * r.area else r   # (and a strip of its own that thin is none either)
        if r is None: return None
        r = Polygon(r.exterior).simplify(.4)
        for tol in (.7, 1, 2, 3, 4):
            if len(r.exterior.coords) > 17: r = r.simplify(tol)
        if not r.is_valid or r.geom_type != 'Polygon' or r.area < 8: return None
        if r.area < 500 and not side and not holes:   # a room of slanting sides is a cell's stairs smoothed over, or a tree at its side: an oblong of its size, along the walls unless it clearly is not
            e = np.diff(np.array(r.exterior.coords), axis=0); t = np.degrees(np.arctan2(e[:, 1], e[:, 0])) % 90; w = np.hypot(e[:, 0], e[:, 1])
            if (w * (np.minimum(t, 90 - t) > 12)).sum() > .15 * w.sum():
                b = r.minimum_rotated_rectangle; e = np.diff(np.array(b.exterior.coords), axis=0)[0]; t = math.degrees(math.atan2(e[1], e[0])) % 90; own = 15 < t < 75 and r.area > .7 * b.area
                if not own: x0, y0, x1, y1 = r.bounds; b = box(x0, y0, x1, y1)
                f = r.area / b.area
                if f >= .5:
                    b = shapely.affinity.scale(b, math.sqrt(f), math.sqrt(f)) if not own else shapely.affinity.scale(shapely.affinity.rotate(b, -t), math.sqrt(f), math.sqrt(f)); b = shapely.affinity.rotate(b, t) if own else b
                    if b.intersection(under).area >= .96 * b.area:
                        if not own: x0, y0, x1, y1 = b.bounds; return ['r', (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2], b
                        r = b
        pts = [tuple(q) for q in shapely.geometry.polygon.orient(r).exterior.coords[:-1]]
        for h in holes:
            w = cells(h); a, b, x1, y1 = w.bounds; w = box(a, b, x1, y1) if w.area >= .85 * (x1 - a) * (y1 - b) else Polygon(s.square(list(w.exterior.coords)[:-1], max(3., 2 * c), 8))
            if not w.is_valid or not r.buffer(-1.5).contains(w): continue
            inn = shapely.contains_xy(w, s.U, s.V)   # (what is left of it with its sides made straight: a court still, by the rule of court above, 1 m of its width left to the cells' edges)
            if w.area < COURT or w.buffer(-1.95).is_empty or not inn.any() or float(np.median(s.Z[inn])) >= lev - 5: continue
            q = [tuple(v) for v in shapely.geometry.polygon.orient(w, -1.).exterior.coords[:-1]]; i, j = min(((i, j) for i in range(len(pts)) for j in range(len(q))), key=lambda t: math.dist(pts[t[0]], q[t[1]]))
            pts = pts[:i + 1] + q[j:] + q[:j + 1] + pts[i:]; r = r.difference(w)
        return ['p'] + [v for x in pts for v in x], r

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

    def hip(s, p):
        "a roof that slopes up from every side of the outline to a smaller one like it (a hipped roof, a pyramid with its tip off, a vault): [2, eave, rise, how far in the slope ends], when that explains the heights far better than a flat one"
        n = len(p.exterior.coords) - 1; d = shapely.distance(shapely.points(s.U, s.V), s.P.exterior)[s.core]; z = s.Z[s.core]; flat = np.sqrt(np.mean(np.minimum(abs(z - np.median(z)), 3) ** 2)); best = None
        if n > 12 or p.area < .9 * p.convex_hull.area: return None
        for w in np.arange(1.5, d.max(), .5):
            r = inset(list(p.exterior.coords)[:-1], w)
            if r is None or r.area < 2: break
            A = np.c_[np.ones(len(z)), np.minimum(1, d / w)]; q = np.linalg.lstsq(A, z, rcond=None)[0]; k = np.ones(len(z))
            for _ in range(5): q = np.linalg.lstsq(A * k[:, None], z * k, rcond=None)[0]; k = 1 / np.maximum(1, abs(A @ q - z) / .5)
            e = np.sqrt(np.mean(np.minimum(abs(A @ q - z), 3) ** 2))
            if q[1] >= 1. and q[0] > 2 and q[1] / w < 3 and (best is None or e < best[0]): best = (e, [2, float(q[0]), float(q[1]), float(w)])
        return best[1] if best and best[0] < .7 * flat else None

    def hand(s, i):
        "a roof of HAND: its parts as r['m'] has them, in the turned frame, and the heights it stands at, cell by cell"
        body, L = HAND[i]; z = np.full(s.Z.shape, float(body)); c = s.P.centroid
        for _, eave, u, v, hu, hv, kind, rise in L:
            x, y = abs(s.U - c.x - u), abs(s.V - c.y - v); r = np.hypot(x, y) / hu; k = r < 1 if kind > 3 else (x < hu) & (y < hv); t = {0: 0 * r, 1: 1 - y / hv, 2: 1 - x / hu, 3: 1 - np.maximum(x / hu, y / hv), 4: np.interp(r, (0, .35, .7, 1), (1, .85, .5, 0)), 5: 1 - r}[kind]; z = np.where(k, np.maximum(z, eave + rise * t), z)
        d = abs(z - s.Z)[s.core]; return body, [[q[0], q[1], 'r', c.x + q[2], c.y + q[3]] + q[4:] for q in L], (round(float(d.mean()), 2), round(float((d > 2).mean()), 3))

    def error(s, h, body=None, sh=(), g=None):
        "how far a drawn roof is from the scan's, the middle of the roof cell by cell, metres: (mean, share of the roof more than 2 m off)"
        z = np.full(s.Z.shape, float(h if body is None else body))
        for top, poly in sh: z[shapely.contains_xy(poly, s.U, s.V)] = top
        if g and g[0] == 2: z = g[1] + g[2] * np.minimum(1, shapely.distance(shapely.points(s.U, s.V), s.P.exterior) / g[3])
        elif g: a, b, x1, y1 = s.P.bounds; t = abs(s.U - (a + x1) / 2) / ((x1 - a) / 2) if g[0] else abs(s.V - (b + y1) / 2) / ((y1 - b) / 2); z = g[1] + g[2] * (1 - np.minimum(1, t))
        d = abs(z - s.Z)[s.core]; return round(float(d.mean()), 2), round(float((d > 2).mean()), 3)


def second(p, o, r):
    """whether an outline the first rule leaves out (many levels, none of them most of the roof; or not sure enough) is taken all the same: the roof as it would be drawn is far nearer the scan,
    cell by cell, than the height the map had, and near it; the building stands clear of the ground and of other outlines; and it is not a strip of a few metres, where the scan sees walls"""
    old, new, share = r['e'][0][0], *r['e'][2]; top = r.get('top', r['h'])
    return old - new >= GAIN and new <= SHARE * old and (new <= 2.5 and share <= .3 or new <= .15 * top and new <= .4 * old) and min(top, r.get('g', [0, top])[1]) >= o['base'] + 3 and p.area / (p.length / 2) >= 5


def main(data):
    warnings.simplefilter('ignore'); J = json.load(open(data + '/detail.json')); D = J['outlines']; a = area_core(); C, P, _ = world(a)
    if J.get('sum') != sum_of(a['data']): raise SystemExit('detail.json was measured for other outlines than js/map3d/buildings.js has now: run measure.py again')
    if J['sum'] != SUM: raise SystemExit(f'HAND was written for other outlines (their sum {SUM}, now {J["sum"]}): find each of its buildings again in js/map3d/buildings.js, then set SUM')
    Q = grids(data); G, X, Y = ground_grid(data); out = {}
    # from the scan's metres back to the map's: a scale each way and the small turn between the two (left out, it put a roof's parts up to 2 m off their walls at the far corners of the area)
    same = [(np.array(p.exterior.coords[:-1]), o['p']) for o, p in zip(C, P) if len(p.exterior.coords) == len(o['p']) + 1]; ends = np.concatenate([q for q, _ in same]); mid = ends.mean(0)
    M = np.linalg.lstsq(np.c_[ends - mid, np.ones(len(ends))], np.concatenate([q for _, q in same]), rcond=None)[0]
    home = lambda xs: [round(float(v) * 2) / 2 for x, y in zip(xs[::2], xs[1::2]) for v in np.array([x - mid[0], y - mid[1], 1]) @ M]
    for i, (o, p) in enumerate(zip(C, P)):
        d = D[str(i)]; r = out[i] = dict(cls=d['cls'], conf=d.get('conf', 0)); cls = d['cls']
        if d.get('h') is None or cls == 'unclear' and not d.get('levels') and d.get('why'):
            if i in HAND: raise SystemExit(f'HAND {i}: left out, the scan gives it no height')
            r.update(ok=0, why=d.get('why', 'unclear')); continue
        g = ground_mid(p, G, X, Y); up = d['ground'] - g if g is not None and abs(d['ground'] - g) < 12 else 0.; r['h'] = round(d['h'] + up, 1); r['up'] = round(up, 2)
        why = 'unclear' if cls == 'unclear' else 'low confidence' if d['conf'] < (PITCH if cls == 'pitched' else CONF) else 'mostly under another outline' if d['covered'] > .5 else 'not above where it starts' if r['h'] < o['base'] + 2.5 else None
        r['ok'] = int(not why)
        if why: r['why'] = why
        R = Roof(p, Q[i], up, frame(p)) if i in Q else None; clear = R and R.ok and d['covered'] <= .05
        if i in HAND and (not clear or why and why not in ('unclear', 'low confidence')): raise SystemExit(f'HAND {i}: left out, ' + (why or ('covered by another outline' if d['covered'] > .05 else 'the scan has too little of it')))
        if not clear: continue
        e0 = R.error(o['h']); r['e'] = [e0, R.error(r['h'])]
        if why and why not in ('unclear', 'low confidence'): r['e'][1] = e0; continue   # (these two are worked out all the same, for a look at them: tools/scan3d.js TAKE)
        r['a'] = frame(p)
        if i in HAND:
            body, L, e = R.hand(i); r['e'].append(e); r['body'] = body; r['m'] = [q[:3] + home(R.turn(shapely.Point(*q[3:5]), 1).coords[0]) + q[5:] for q in L]; r['h'] = max([body] + [q[1] for q in L if q[5] * q[6] > .08 * p.area]); r['top'] = max(q[1] for q in L if q[5] * q[6] > .1 * p.area or q is L[0]); r['ok'] = 3; r.pop('why', None); continue
        sh = []; body = r['h']; g = None
        if cls == 'pitched':
            g = min((v for v in (R.gable(), R.hip(p)) if v), key=lambda v: R.error(0, g=v)[0], default=None)
        elif cls == 'curved': g = R.hip(p)
        if g and g[1] < o['base'] + 1: g = None
        if cls in ('flat', 'stepped', 'unclear'):
            if cls != 'flat': body = min([l[0] for l in d['levels'] if l[1] >= .15 and l[1] * d['cells'] * d['up'] * .25 >= 15] or [d['h']]) + up
            low = R.low(body); body = body if low is None else min(body, low)
            tries = []
            for start in (max(body, 2.5), r['h']):   # (again from the main roof up, when that was not one of the masses that could be drawn: at its height there is nothing, or small parts only, and then the nearer of the two is taken)
                sh = []; body, L = R.masses(start); num = {0: 0}; polys = {0: R.P}; r['m'] = []; r['ar'] = []
                for k, (par, top, m, ar) in enumerate(L, 1):
                    q = R.ring(m, polys[par], top) if par in polys else None
                    if not q: continue
                    polys[k] = q[1]; num[k] = len(r['m']) + 1; sh.append((top, q[1])); v = q[0]; f = lambda x, y: R.turn(shapely.Point(x, y), 1).coords[0]
                    pts = home(f(*v[1:3])) + [max(1, round(v[3] * 2) / 2), max(1, round(v[4] * 2) / 2)] if v[0] == 'r' else [w for j in range(1, len(v), 2) for w in home(f(v[j], v[j + 1]))]
                    r['m'].append([num[par], round(top, 1), v[0]] + pts); r['ar'].append(round(q[1].area))
                tops = lambda least: max([body] + [q[1] for q, a in zip(r['m'], r['ar']) if a >= least]); tries.append((tops(0) < r['h'] - 1, R.error(0, body, sh)[0], len(tries), body, sh, r['m'], r['ar']))
                if tops(max(25, min(.12 * p.area, 150))) >= r['h'] - 1: break
            body, sh, r['m'], r['ar'] = min(tries, key=lambda t: t[:3])[3:]
            if not r['m']: del r['m'], r['ar']
        if abs(body - r['h']) > .05: r['body'] = round(body, 1)
        if g: r['g'] = [g[0]] + [round(v, 1) for v in g[1:]]
        big = [q[1] for q, a in zip(r.get('m', []), r.get('ar', [])) if a >= min(.12 * p.area, 150) and a >= 25 or abs(q[1] - r['h']) < 1]; r['top'] = round(max([body] + big), 1)
        r['e'].append(R.error(0, body, sh, g))
        if why and second(p, o, r): r['ok'] = 2; del r['why']
    json.dump(dict(sum=J['sum'], outlines=out), open(data + '/shapes.json', 'w'), separators=(',', ':')); T = [r for r in out.values() if r['ok']]
    print(f'{len(out)} outlines: {len(T)} heights to be trusted ({sum(r["ok"] == 2 for r in T)} by the second rule), {sum("m" in r for r in T)} with something on the roof ({sum(len(r["m"]) for r in T if "m" in r)} masses), {sum("g" in r for r in T)} gables')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='The measured roofs as what the 3D map draws (README.md beside this file).'); ap.add_argument('--data', required=True); data = os.path.abspath(ap.parse_args().data)
    if (data + os.sep).startswith(ROOT + os.sep): raise SystemExit('--data: keep it outside the repository')
    main(data)
