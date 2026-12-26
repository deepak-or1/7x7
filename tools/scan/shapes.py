#!/usr/bin/env python3
"""Turns the measured roofs (measure.py) into what the 3D map can draw: one height a building, and the real steps, rooftop rooms and gables of those that have them.

    python -I tools/scan/shapes.py --data <dir>

Reads detail.json, grids/ and cells/ of the folder measure.py filled (which area they are of, detail.json says by the sum of its outlines), and writes shapes.json there: outline -> { h: the main roof, metres above the ground at the
building's middle; ok: whether it is to be trusted, why: if not, why not; and, for a trusted one,
  body: where its walls stop, when that is not h; a: the bearing of its longest wall on the map, degrees north of east, a whole number near 0 to 89; top: its highest real level
  m: what stands on that, each on the body (parent 0) or on an earlier one (1, 2, ...): [parent, top, 'r', x, y, half length, half width] an oblong along a, or [parent, top, 'p', x, y, ...]
     or [0, eave, 'w', x, y, half length, half width, kind, rise, way, open, end, end] a wing (Wings), a stretch of the walls with a roof of its own: 6 two slopes, 7 a vault, 8 one slope; way: the quarter
     turns from a to its ridge, or to where its one slope goes up; open: which of its sides are the outline's own; end: how far in from each end the ridge starts, 0 for a gable
  g: [0 along a or 1 across it, eave, rise] a gable }. x, y: metres east and north of the area's origin, as js/map3d/buildings.js counts them."""
import argparse, json, math, multiprocessing, os, sys, warnings
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, shapely, shapely.affinity, rasterio.features
from rasterio.transform import Affine
from scipy import ndimage as nd
from shapely.geometry import Polygon, box, shape
from measure import NONE, ROOT, SCANS, areas, corner, grids, heads, sum_of, world
CONF = .6                 # the least confidence a height is taken at (gables: PITCH)
PITCH = .7
RISES = 1, 2, 3, 4, 6, 7  # the roofs of the data that rise to the middle: js/map3d/real.js draws those as they are
RISE = 2.2                # what stands less than this over the roof about it is part of that roof, metres
ROOM = 12                 # the smallest thing on a roof that is drawn, square metres
MOST = 6                  # and the most of them on one building
NEAR = 1.                 # the third rule: the drawn roof is this near the scan's, metres, cell by cell
GAIN, SHARE = 1., .6      # the second rule: the drawn roof is this much nearer the scan than the height the map had, in metres and as a share of what that is off
COURT = 60                # the smallest court in the middle of a building that is left open, square metres (and at least 5 m deep)
SUM = {'sf-core': 3439256213, 'oakland': 3665655916, 'vegas': 3049007630}   # the sums (measure.py sum_of) of each area's outlines HAND was written for: its numbers are places in those lists

# Roofs of a few clear shapes the rules cannot find (domes, crossed gables, spires), read by hand off the scan's own cells: outline -> (where the walls stop, its parts, each [what it stands on (0 the
# walls), its eave, its middle along and across the longest wall in metres from the outline's own, half its size each way (a round's: its radius, twice), the kind of its top, how far that rises]).
# Kinds: 0 flat, 1 a gable along that wall, 2 across it, 3 to a point, 4 a dome, 5 an eight-sided cone. A flat part of any other shape: [what it stands on, its height, its corners (None: the outline;
# what is outside that is left off), a court in it: its corners, or a round's middle and radius, or how far in from the edge it starts]. No parts: a plain flat roof. A list in place of the two: a roof that
# slopes up from every side (Roof.hip): [its eave, how far it rises, how far in it does]
HAND = {'sf-core': {
    14: (22.6, [[0, 23.6, 0, -4.6, 31, 31, 5, 9.4], [1, 34.4, 0, -4.6, 5.5, 5.5, 5, 2.2]]),    # Bill Graham Civic Auditorium
    195: (10, [[0, 16, 0, .5, 6.5, 24, 2, 3.6], [0, 16.5, 0, -5.7, 18, 7, 1, 3.3], [0, 25, -9.3, 21.3, 3.7, 3.7, 0, 0], [3, 26.4, -9.3, 21.3, 3.3, 3.3, 4, 8.2], [0, 25, 8.7, 21.3, 3.7, 3.7, 0, 0], [5, 26.4, 8.7, 21.3, 3.3, 3.3, 4, 8.2]]),    # St. Joseph's, Howard Street
    2820: (18, [[0, 21, 0, 0, 12, 12, 4, 9.6]]),    # the bank at 1 Grant Avenue
    5639: (51, [[0, 68.5, -17, 5.5, 9.5, 9.5, 0, 0], [1, 69.5, -17, 5.5, 8.5, 8.5, 4, 9], [0, 57.6, 32.5, -.5, 5, 4.5, 0, 0]]),    # a domed corner tower by the Hilton
    6442: (112, [[0, 116.5, 0, 3, 15.5, 15.5, 3, 11.5]]),    # 123 Mission Street
    0: (2.5, [[0, 24.2, [-60, -40, 11, -40, 11, 0, 14, 12.5, 42.5, 12.5, 42.5, 40, -60, 40], [-1.5, 0, 9]], [0, 22.2, -1.5, 0, 9.3, 9.3, 5, 2.6], [1, 28.2, [-30, 3, -15, -12, -7, -4, -23, 10]], [1, 26.4, [-41, -17, -36.5, -17, -36.5, 13.5, 30, 13.5, 30, 17, -41, 17]],
        [0, 27.2, [10.5, -8, 12, -15, 20, -25, 29, -20, 46, -6, 52, 0, 44, 9, 37, 11.5]], [0, 20.3, [13, 0, 34, 0, 34, 13, 13, 13]], [0, 11.2, [42, -17.5, 60, -17.5, 60, 13, 42, 13]], [0, 15.3, [11, -40, 43, -40, 43, -14, 11, -14]]]),    # the Main Library: its round skylight, sunk in the roof, and the wing set askew
    2069: (8.4, [[0, 20.1, None, [-23.5, -25, 22, -25, 22, 28, -23.5, 28]], [1, 22.8, [-33, -38, 60, -38, 60, 38.3, 27, 38.3, 27, 41, -33, 41], [-23.5, -25, 22, -25, 22, 28, -23.5, 28]], [0, 9.6, -2.5, 3, 13, 18, 3, 4.6],
        [2, 28.5, -17.5, 34.5, 2.5, 3, 0, 0], [2, 25, -7, 36, 7, 3, 0, 0], [2, 26, 33, 32, 3.5, 6, 0, 0], [2, 27.3, 33, 10.5, 4, 2, 0, 0], [2, 28.5, -19.5, -31, 3, 3, 0, 0], [2, 25, -7.5, -33, 8.5, 3.5, 0, 0], [2, 26.5, 20, -31.5, 2.5, 3, 0, 0]]),    # the Court of Appeals: the glass roof in its light court
    3166: (17.9, [[0, 19.3, -15.5, 8.5, 4.5, 2.5, 0, 0], [0, 19.3, -15.5, -6, 4.5, 2.5, 0, 0], [0, 20.7, -17.5, .5, 3, 2.5, 0, 0], [0, 19.1, -2, 8, 4, 2.5, 0, 0], [0, 19.1, -2, -6.5, 4, 2, 0, 0], [0, 20.2, 6, 16, 4, 2.5, 0, 0]]),    # 1200 Van Ness Avenue: the machines on it
    6477: (117.2, [[0, 126.1, None, 2.2], [0, 123.4, [-17, -5.5, 8, -5.5, 10, -10.5, 17, -10.5, 17, 6.5, -17, 6.5]], [0, 121, -9.7, 11.5, 3, 3.5, 0, 0], [2, 125.4, 3, 0, 3, 2.5, 0, 0]]),    # 350 Mission Street: a roof sunk in its glass screen
    6628: (56.4, [[0, 56.9, 0, 0, 6.5, 17.5, 2, 3.3], [0, 62.2, 4.8, 0, 3.7, 8.6, 2, 1.8]]),    # the PG&E Building: a ridge down its length, and one room beside it
    6712: (4.4, [[0, 11.5, [-11, -13, 13, -13, 13, 8, -11, 8]], [0, 41, [-16, 3, 8, 3, 18, 14, 18, 60, 2, 60, 2, 38, -16, 20]], [0, 41, [-18, -11, 8, -11, 14, -17, 18, -20, 30, -20, 30, -60, 0, -60, 0, -40, -3, -39, -18, -30]],
        [2, 50, [-14, 11, -10, 5, 3, 5, 17, 19, 17, 32, 13, 32, 13, 60, 3, 60, 3, 38, -9, 26, -14, 19]], [3, 50, [-16, -18, -12, -18, -12, -11, 4, -11, 18, -24, 18, -39, 13, -39, 13, -60, 4, -60, 4, -44, -1, -40, -10, -29, -16, -28]],
        [4, 54, [-10, 10, 1, 10, 5, 17, 12, 23, 12, 33, 3, 33, 1, 29, -6, 22, -10, 20]], [5, 54, [-9, -17, 1, -17, 5, -22, 7, -29, 13, -30, 13, -39, 4, -39, 1, -34, -4, -28, -9, -27]], [6, 57, .5, 22, 5.5, 5, 0, 0], [7, 57.4, 2, -28, 5.5, 5.5, 0, 0]]),    # 388 Beale Street: two towers, each stepping in to a stack of squares
    7102: (6.8, [[0, 10.7, -9.3, -3, 9.7, 22, 2, 3], [0, 10.7, 3, 9.2, 17, 9.5, 1, 3], [0, 11, [-20, -40, -7, -40, 0, -25, -20, -25]]]),    # two wings under a roof with its ridge round the corner
    3091: (14.5, [[0, 21.4, .5, -.8, 22.5, 6.8, 1, 3.5], [0, 22, -3, 9.5, 6.2, 7, 2, 3], [2, 36, -1.7, 12.5, 2.9, 2.9, 3, 6.5]]),    # St. Boniface
}, 'oakland': {
    411: (16, [[0, 23.5, [-11.5, 25.2, -11.5, 9, -8, 9, -8, -21.5, 9, -21.5, 9, 9, 13, 9, 13, 25.2]], [0, 64.3, 2.6, -2.5, 18.4, 11.5, 0, 0], [2, 72.1, 2, -2.7, 11, 6.4, 0, 0], [3, 79.5, 2, -2.6, 7, 5.2, 0, 0], [4, 91, 1.8, -2.5, 5.2, 4.1, 0, 0], [5, 95, 1.8, -2.5, 3.4, 3.4, 4, 3.2]]),    # City Hall: three floors, the office tower, the clock tower stepping in on it
    34: [14, 20.5, 3.5],    # the Cathedral of Christ the Light: glass walls that lean in all round to a roof nearly flat
    74: [24.2, 4, 8.5],    # the pavilion between the towers of the Federal Building
    206: (21.9, [[0, 26.3, [-12, -15.5, -12, 2, 11.5, 2.5, 11.5, -15.5, 23.5, -16, 24, 15.5, -23.5, 15.5, -24, -15.5]], [1, 30.7, [-24, 2.5, -17, 2, -17, 13.5, -23.5, 13.5]]]),    # its own roofs, less a strip of the taller building next door: so the three after it
    207: (9.7, [[0, 12.9, [20, 15, 26, 14.5, 25, 27.5, 6, 27.5, 5.5, -3.5, 20.5, -3.5]]]), 300: (34.3, [[0, 38.7, [1.5, 12.5, 1.5, -7.5, 5, -7.5, 5, -13, 17, -12.5, 16.5, 13]], [0, 37.1, -4.5, 3, 4, 2.5, 0, 0]]), 62: (18.6, []),
    177: (14.6, [[0, 25.2, [-12, -3.7, 12, -3.7, 12, 7, -12, 7]], [1, 27.2, 2, 4.6, 5, 1.8, 0, 0]]),    # the lower building behind it, part of its outline, and its own two levels
    313: (72.9, [[0, 78.6, [-1.5, 2, -5, 2, -5, -6, 2, -6, 2, -18, 14.5, -17.5, 14, 22.5, -.5, 22.5, -.5, 20, -1.5, 20]], [1, 81.7, 2, -2.5, 6, 3.5, 0, 0]]),    # its own roofs, less the crane that built it
    7: (12.3, []), 128: (15.5, []), 145: (7.2, []), 203: (4.8, []), 204: (4.8, []),    # a roof garden (Kaiser Center), a garden and three courts: what stood on them were trees, and the edges of the walls round them
}, 'vegas': {   # (its domes, spires and towers of many levels stand under models of their own, js/map3d/icons-lv2.js)
    413: (19.1, [[0, 25.4, -15.5, 6.3, 3, 5, 0, 0]]), 813: (5.3, []),    # two garages whose top decks are ramps, 2 m from end to end: flat, or they would be given a pitched roof
}}

# what the scan has over a low roof and an air photo shows to be a tree beside it: an outline's place, then the heights of the parts left out
TREES = {'oakland': {
    427: (19.8, 29), 433: (9.8, 13.1), 519: (9.1, 10.2, 12.5), 520: (6.9, 8.1, 13.2), 543: (10.1,), 569: (11.9,), 586: (15.8,), 598: (12.4,), 632: (10.7,), 671: (10.9,), 911: (10.7,), 926: (15.6,), 1057: (16.1,), 1108: (9,), 1140: (10.3, 11.4),
    1159: (14.7,), 1166: (15.5, 17), 1285: (11.4,), 1286: (13,), 1294: (15.8,), 1296: (15.2,), 1312: (16.1,), 1418: (10.6,), 1461: (12,), 2490: (15.9,), 2861: (13.9, 14.1), 2864: (16.7,), 2952: (15.8,), 3009: (9.2, 16.6, 20.4), 3156: (8.5,),
}, 'vegas': {   # (649: a sign on a frame along its edge, not a tree)
    524: (11.5,), 559: (9, 14.2), 560: (10,), 561: (12, 13), 565: (14.4,), 589: (14.8,), 611: (12,), 615: (11.3, 14.9), 621: (10.6, 13.5), 649: (15,), 663: (13.5,), 668: (8.7, 9), 669: (8.8,), 675: (10.7, 11), 682: (9.1,), 707: (10.9,), 721: (7.4,), 743: (10.5,),
    793: (9.2, 10), 838: (9.5, 13.1), 935: (8.5,), 970: (10.8,), 974: (10.3,), 977: (7.4,), 978: (7.3,), 979: (6.9,), 980: (7,), 992: (10.4,), 1016: (7.6,), 1038: (5.2,), 1054: (6,), 1097: (6.2,), 1134: (6.2,), 1140: (9.6,), 1178: (10.4,), 1200: (6.3, 6.8, 7.4), 1267: (5.9,), 1299: (5.9,), 1389: (12.3,), 1390: (8.7,),
}}


def prune(i, r, T):
    "the same roof without its parts at the heights T, and what stands on those"
    out = []; at = {0: 0}
    for k, q in enumerate(r['m'], 1):
        if q[1] not in T and q[0] in at: out.append([at[q[0]]] + q[1:]); at[k] = len(out)
    if {q[1] for q in r['m']} & set(T) != set(T): raise SystemExit(f'TREES {i}: no part at one of the heights {T}: look at it again')
    r['m'] = out; r.pop('ar', None)
    if r['top'] in T: r['top'] = r['h']
    if not out: del r['m']


def ground_grid(data, S):
    "the scan's own ground points as one 2 m grid of the whole area: (heights, x of its columns, y of its rows)"
    F = sorted((f[:-4] for f in os.listdir(data + '/cells') if f.endswith('.npz')), reverse=True); P = [corner(S, f) for f in F]; x0, y0 = (min(p[k] for p in P) for k in (0, 1)); n = round(S['side'] * 2)
    H, W = (-int(-(max(p[k] for p in P) - o + S['side']) // 2) for k, o in ((1, y0), (0, x0))); M = np.full((H * 4, W * 4), NONE, np.uint16); G = np.full((H, W), np.nan)
    for f, (x, y) in zip(F, P):   # (where two work units have a cell: the later one's, as in measure.py)
        with np.load(f'{data}/cells/{f}.npz', allow_pickle=False) as z: g = z['gnd']
        j, i = round((y - y0) * 2), round((x - x0) * 2); q = M[j:j + n, i:i + n]; q[:] = np.where(q == NONE, g, q)
    for j in range(0, H, 250): g = M[j * 4:(j + 250) * 4].astype(float); g[g == NONE] = np.nan; G[j:j + 250] = np.nanmedian(g.reshape(-1, 4, W, 4).transpose(0, 2, 1, 3).reshape(-1, W, 16), -1) / 100 + S['low']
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
    "the bearing of the outline's longest wall in the scan's grid, 0 to 89 degrees from its east"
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

    def hand(s, was):
        "a roof of HAND: its parts as r['m'] has them, in the turned frame, and the heights it stands at, cell by cell"
        body, L = was; z = np.full(s.Z.shape, float(body)); c = s.P.centroid
        out = []; ring = lambda q: Polygon([(c.x + a, c.y + b) for a, b in zip(q[::2], q[1::2])])
        for on, eave, *q in L:
            if len(q) < 6:
                g = s.P if q[0] is None else max(shapely.get_parts(ring(q[0]).intersection(s.P)), key=lambda t: t.area); E = list(shapely.geometry.polygon.orient(g).exterior.coords)[:-1]
                if len(q) > 1:
                    w = s.P.buffer(-q[1], join_style=2) if not isinstance(q[1], list) else shapely.Point(c.x + q[1][0], c.y + q[1][1]).buffer(q[1][2], 4) if len(q[1]) == 3 else ring(q[1]); I = list(shapely.geometry.polygon.orient(w, -1).exterior.coords)[:-1]; g = g.difference(w)
                    a, b = min(((a, b) for a in range(len(E)) for b in range(len(I))), key=lambda t: math.dist(E[t[0]], I[t[1]])); E, I = E[a:] + E[:a], I[b:] + I[:b]; E = E[:1] + I + I[:1] + E
                out.append(([on, eave, 'p'] + [v for t in E for v in t], g.area)); z = np.where(shapely.contains_xy(g, s.U, s.V), np.maximum(z, eave), z); continue
            u, v, hu, hv, kind, rise = q; out.append(([on, eave, 'r', c.x + u, c.y + v, hu, hv, kind, rise], 4 * hu * hv))
            x, y = abs(s.U - c.x - u), abs(s.V - c.y - v); r = np.hypot(x, y) / hu; k = r < 1 if kind > 3 else (x < hu) & (y < hv); t = {0: 0 * r, 1: 1 - y / hv, 2: 1 - x / hu, 3: 1 - np.maximum(x / hu, y / hv), 4: np.interp(r, (0, .35, .7, 1), (1, .85, .5, 0)), 5: 1 - r}[kind]; z = np.where(k, np.maximum(z, eave + rise * t), z)
        d = abs(z - s.Z)[s.core]; return body, out, (round(float(d.mean()), 2), round(float((d > 2).mean()), 3))

    def error(s, h, body=None, sh=(), g=None):
        "how far a drawn roof is from the scan's, the middle of the roof cell by cell, metres: (mean, share of the roof more than 2 m off)"
        z = np.full(s.Z.shape, float(h if body is None else body))
        for top, poly in sh: z[shapely.contains_xy(poly, s.U, s.V)] = top
        if g and g[0] == 2: z = g[1] + g[2] * np.minimum(1, shapely.distance(shapely.points(s.U, s.V), s.P.exterior) / g[3])
        elif g: a, b, x1, y1 = s.P.bounds; t = abs(s.U - (a + x1) / 2) / ((x1 - a) / 2) if g[0] else abs(s.V - (b + y1) / 2) / ((y1 - b) / 2); z = g[1] + g[2] * (1 - np.minimum(1, t))
        d = abs(z - s.Z)[s.core]; return round(float(d.mean()), 2), round(float((d > 2).mean()), 3)

# The profile of a vault, from its eave to its middle: (how far in, how high), shares of its half width and its rise; js/map3d/real.js wingOf draws the same
ARCH = ((0, 0), (.25, .46), (.6, .85), (1, 1))


class Wings:
    """A roof cut into wings along the outline's walls, each flat, of two slopes, a vault or one slope: two bays of a shed side by side, the arms of an L or a cross, a vault behind a flat front. A wing is a dict:
    b its own bounds, r the bounds it was cut to, f: (how far it is from the scan, its kind, the height of its eave, its rise, how far in a slope at its first and its last end goes). Kinds: 'f' flat; 'ga', 'gc' two
    slopes, the ridge along the longest wall or across it; 'va', 'vc' a vault the same way; 's0' to 's3' one slope, up along the wall, across it, back along it, back across it"""
    FORMS = 'ga', 'gc', 'va', 'vc'

    def __init__(s, R):
        k = R.core; n = max(1, int(math.sqrt(k.sum() / 2500) + .5)); m = np.zeros_like(k); m[::n, ::n] = True; k = k & m; s.R = R; s.P = R.P; s.U, s.V, s.Z = R.U[k], R.V[k], R.Z[k]; s.cell = (R.c * n) ** 2

    @staticmethod
    def rise(kind, U, V, b, e0=0, e1=0):
        "the shape of a wing between its eave (0) and its top (1)"
        x, y = (U - b[0]) / (b[2] - b[0]), (V - b[1]) / (b[3] - b[1])
        if kind[0] == 's': return np.clip((x, y, 1 - x, 1 - y)[int(kind[1])], 0, 1)
        t, p, q = (1 - abs(y - .5) * 2, U - b[0], b[2] - U) if kind[1] == 'a' else (1 - abs(x - .5) * 2, V - b[1], b[3] - V)
        if e0 > 0: t = np.minimum(t, p / e0)
        if e1 > 0: t = np.minimum(t, q / e1)
        t = np.clip(t, 0, 1); return np.interp(t, *zip(*ARCH)) if kind[0] == 'v' else t

    @staticmethod
    def line(t, z):
        "z as eave + rise * t, what is far off it counting for less: (eave, rise, the sum of what is left, 3 m a cell at most)"
        w = np.ones(len(z))
        for _ in range(4): W = w.sum(); mt, mz = (w * t).sum() / W, (w * z).sum() / W; v = (w * (t - mt) ** 2).sum(); q = (w * (t - mt) * (z - mz)).sum() / v if v > 1e-9 else 0.; p = mz - q * mt; d = abs(p + q * t - z); w = 1 / np.maximum(1, d / .4)
        return p, q, np.minimum(d, 3).sum()

    def one(s, ix, b, whole=False):
        "the best single wing for the cells ix within b; whole: with slopes at its ends tried too"
        z, U, V = s.Z[ix], s.U[ix], s.V[ix]; m = float(np.median(z)); best = (np.minimum(abs(z - m), 3).sum(), 'f', m, 0., 0., 0.); hu, hv = (b[2] - b[0]) / 2, (b[3] - b[1]) / 2
        if len(z) < 12 or min(hu, hv) < 1.5: return best
        bad = 1 + 1.2 * max(0, .9 - len(z) * s.cell / max(1, (2 * hu - 1.6) * (2 * hv - 1.6)))   # (one roof over the box of an L or a U is not its roof)

        def fit(k, e0=0, e1=0):
            across = 2 * (hu if k in ('s0', 's2') else hv) if k[0] == 's' else hv if k[1] == 'a' else hu; p, q, c = s.line(s.rise(k, U, V, b, e0, e1), z)
            return (c * bad * ((1.02 if k[0] == 'g' else 1.05) + .015 * ((e0 > 0) + (e1 > 0))), k, p, q, e0, e1) if across >= 2 and q >= .7 and q / across < 2.5 and p > 1.5 else (1e9,)
        for k in s.FORMS + ('s0', 's1', 's2', 's3'): best = min(best, fit(k), key=lambda t: t[0])
        for k in s.FORMS if whole else ():
            h, l = ((hv, 2 * hu) if k[1] == 'a' else (hu, 2 * hv)); cur = min((fit(k, min(f * h, l * .49), min(g * h, l * .49)) for f, g in ((0, 0), (1, 1), (1, 0), (0, 1), (.6, .6), (1.6, 1.6), (2.5, 2.5))), key=lambda t: t[0])
            if len(cur) > 1:
                for end in (4, 5):
                    for f in (0, .4, .7, 1, 1.4, 2): e = [cur[4], cur[5]]; e[end - 4] = max(0, min(f * h, l * .98 - e[5 - end])); cur = min(cur, fit(k, *e), key=lambda t: t[0])
                best = min(best, cur, key=lambda t: t[0])
        return best

    def cuts(s, l):
        "the best way to cut a wing across, in two or in a few equal bays: (how much nearer the scan that is, its pieces), or None"
        b, ix, cur, out, n = l['b'], l['ix'], l['f'][0], [], len(s.Z)
        for ax, X in ((0, s.U), (1, s.V)):
            lo, hi = b[ax], b[ax + 2]; w = hi - lo; at = sorted({round(float(v) * 2) / 2 for v in list(np.arange(lo + 2.5, hi - 2.4, max(1., w / 36))) + [p[ax] for p in s.P.exterior.coords if lo + 2.5 < p[ax] < hi - 2.5]})
            for way in [[t] for t in at] + [[lo + w * k / m for k in range(1, m)] for m in range(3, 9) if w / m > 4]:
                E = [lo] + way + [hi]; parts = []; cost = (len(way) - 1) * .03 * n
                for p, q in zip(E, E[1:]):
                    r = list(b); r[ax], r[ax + 2] = p, q; i = ix & (X >= p) & (X < q if q < hi else True); g = s.P.intersection(box(*r))
                    if i.sum() * s.cell < ROOM or g.area < 1: cost = 1e9; break
                    cost += s.one(i, g.bounds)[0] + .012 * n; parts.append((g.bounds, i, r))
                if cost < cur: out.append((cost, parts))
        best = None
        for _, parts in sorted(out, key=lambda t: t[0])[:10]:
            P = [dict(b=b, ix=i, r=r, f=s.one(i, b, True)) for b, i, r in parts]; g = cur - sum(p['f'][0] for p in P)
            if best is None or g - s.toll * (len(P) - 1) > best[0] - s.toll * (len(best[1]) - 1): best = (g, P)
        return best

    def solve(s, most=12, weak=.62):
        "the wings: the roof as one, then cut again wherever that brings it nearest the scan, while a cut is worth its toll"
        n = len(s.Z); full = np.ones(n, bool); b = s.P.bounds; L = [dict(b=b, r=list(b), ix=full, f=s.one(full, b, True))]
        while True:
            s.toll = max(.05 * sum(l['f'][0] for l in L), 10 / s.cell, .018 * n); best = None
            for l in L:
                if 'c' not in l: l['c'] = s.cuts(l) if l['f'][0] > .25 * l['ix'].sum() else None
                if l['c'] and len(L) - 1 + len(l['c'][1]) <= most:
                    g = l['c'][0] - s.toll * (len(l['c'][1]) - 1)
                    if g > 0 and (best is None or g > best[0]): best = (g, l)
            if not best: break
            L = [l for l in L if l is not best[1]] + best[1]['c'][1]
        for l in L:   # (a slope that hardly explains the heights better than a flat roof does is none)
            z = s.Z[l['ix']]; m = float(np.median(z)); c = np.minimum(abs(z - m), 3).sum()
            if l['f'][1] != 'f' and (l['f'][0] > weak * c or len(z) * s.cell < 2 * ROOM): l['f'] = (c, 'f', m, 0., 0., 0.)
        return L

    def parts(s, floor, weak=.62):
        """the wings as they are drawn: (where the walls stop, the flat ones as [top, polygon], the others as dicts: eave, rise, kind and way (the quarter turns from the longest wall to its ridge, or to where its one
        slope goes up), b its bounds, open: the sides (1 first along the wall, 2 first across, 4, 8 the last) that are the outline's own, e: its ends' slopes; and the heights of all that, cell by cell)"""
        R = s.R; B = s.P.bounds; L = s.solve(weak=weak); out = []; area = lambda l: l['ix'].sum() * s.cell; body = min((l['f'][2] for l in L if area(l) >= max(20, .05 * R.A) and l['f'][2] >= floor), default=None)
        if body is None: return None
        flats = []
        for l in L:
            _, k, eave, rise, e0, e1 = l['f']; b, r = list(l['b']), l['r']; open_ = [abs(b[j] - r[j]) > .3 or abs(r[j] - B[j]) < .01 for j in range(4)]
            if k == 'f' or eave + rise < body + .5:
                if eave > body + .4 and area(l) >= ROOM: flats.append([eave, box(*[r[j] + (-3 if j < 2 else 3) * (abs(r[j] - B[j]) < .01) for j in range(4)]).intersection(s.P)])
                continue
            if eave < body: rise -= body - eave; eave = body
            w = dict(eave=eave, rise=rise, kind={'g': 6, 'v': 7, 's': 8}[k[0]], way=int(k[1]) if k[0] == 's' else int(k[1] == 'c'), b=b, open=open_, e=[e0, e1])
            if k[0] != 's':   # an end with no slope of its own against a wing the other way: it goes on to that one's ridge, so the two roofs meet in valleys
                ax = w['way']
                for j, e in ((ax, e0), (ax + 2, e1)):
                    for o in L:
                        c = o['b']
                        if e == 0 and not open_[j] and o is not l and o['f'][1][0] in 'gv' and o['f'][1][1] != k[1] and abs(c[(j + 2) % 4] - b[j]) < 1.5 and min(c[3 - ax], b[3 - ax]) - max(c[1 - ax], b[1 - ax]) > .7 * (b[3 - ax] - b[1 - ax]) and o['f'][2] + o['f'][3] > eave + rise - 1:
                            b[j] = (c[ax] + c[ax + 2]) / 2
            out.append(w)
        flats.sort(key=lambda t: t[0]); join = []
        for z, g in flats:   # (flat ones of one height side by side are one)
            for q in join:
                if abs(q[0] - z) < .6 and q[1].buffer(.1).intersects(g): u = q[1].union(g.buffer(.05)).buffer(-.05); q[:] = [(q[0] * q[1].area + z * g.area) / (q[1].area + g.area), u]; break
            else: join.append([z, g])
        join = [[z, q] for z, g in join for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area >= ROOM]; H = np.full(R.Z.shape, float(body))
        for z, g in join: H[shapely.contains_xy(g, R.U, R.V)] = z
        for w in out:
            b = w['b']; m = np.ones(H.shape, bool)
            for j, X in enumerate((R.U, R.V, R.U, R.V)):
                if not w['open'][j]: m &= X >= b[j] if j < 2 else X <= b[j]
            k = 's%d' % w['way'] if w['kind'] == 8 else ('g' if w['kind'] == 6 else 'v') + 'ac'[w['way']]; H = np.where(m, np.maximum(H, w['eave'] + w['rise'] * s.rise(k, R.U, R.V, b, *w['e'])), H)
        return body, join, out, H



def winged(R, r, o, home, next_door):
    "the roof in wings (Wings), in place of the shape r has, where that is far nearer the scan"
    was = r['e'][2][0]; c = R.c; full = R.core, R.Z, R.wide; mid = float(np.median(R.Z[R.core])); lab, n = nd.label(R.wide & (R.Z > mid + 6)); bad = np.zeros(R.Z.shape, bool)
    for m in (lab == k for k in range(1, n + 1)):   # (the edge of the building next door, that the outline runs a little over: read as the roof beside it)
        if (m & R.in_).sum() * c * c > .25 * R.A or nd.binary_erosion(m, np.ones((3, 3)), iterations=max(1, int(3 / c))).sum() * c * c >= 10: continue
        y, x = np.nonzero(m); g = shapely.box(R.x0 + x * c, R.y0 + y * c, R.x0 + (x + 1) * c, R.y0 + (y + 1) * c)
        if next_door(R.turn(shapely.union_all(g), 1), float(np.median(R.Z[m]))): bad |= nd.binary_dilation(m, np.ones((3, 3)))
    if bad.any() and (R.core & ~bad).sum() > 40:
        N = R.core.sum(); k = R.core & bad; was = max(0, was * N - abs(R.Z[k] - r['h']).sum()) / (N - k.sum()); R.Z = R.Z[tuple(nd.distance_transform_edt(bad | ~R.wide, return_distances=False, return_indices=True))]; R.core = R.core & ~bad
    try: return wings_of(R, r, o, home, was)
    finally: R.core, R.Z, R.wide = full


def wings_of(R, r, o, home, was):
    sure = r['cls'] in ('pitched', 'curved'); W = Wings(R).parts(max(2.5, o['base'] + 1), {'curved': .85, 'pitched': .62}.get(r['cls'], .5))   # (a low vault that dies away at its ends is worth less than a gable, and is there all the same; on a roof that is neither, a slope has to be a clear one)
    if W is None or not W[2] and (sure or len(W[1]) < 2): return
    body, flats, wings, H = W; Z = R.Z; R.Z = Z - H + 50   # (what stands on it all the same: a tower, a lift's house, a dormer of some size)
    rooms = [(top, R.ring(m, R.P, 60), a) for par, _, m, a in R.masses(50.)[1] if not par and (m & R.core).any() for top in [float(np.median(Z[m & R.core]))]] if (R.Z[R.core] > 50 + RISE).mean() < .4 else []; R.Z = Z
    rooms = [(top, q, a) for top, q, a in rooms if q and top > body + RISE]
    for top, q, _ in rooms: H = np.where(shapely.contains_xy(q[1], R.U, R.V), top, H)
    d = abs(H - Z)[R.core]; e = (round(float(d.mean()), 2), round(float((d > 2).mean()), 3))
    # (of the others, only one far nearer the scan that way, and no tower: a slope there is mostly plant, masts and the edge of a screen)
    if not (e[0] <= (.75 if sure else .6) * was and was - e[0] >= (.12 if sure else .25) and (sure or max([body] + [w['eave'] for w in wings] + [t[0] for t in flats]) < 60)): return
    back = lambda pts, k=2: home([v for x, y in pts for v in R.turn(shapely.Point(x, y), 1).coords[0]], k); m = []; big = [body]; least = max(25, min(.12 * R.A, 150))
    for top, g in flats:
        q = list(shapely.geometry.polygon.orient(Polygon(g.exterior).simplify(.4)).exterior.coords)[:-1]; m.append([0, round(top, 1), 'p'] + back(q))
        if g.area >= least: big.append(top)
    for top, q, a in rooms:
        v = q[0]; m.append([0, round(top, 1), v[0]] + (back([v[1:3]]) + [max(1, round(v[3] * 2) / 2), max(1, round(v[4] * 2) / 2)] if v[0] == 'r' else back(list(zip(v[1::2], v[2::2])))))
    for w in wings:
        a, b, c, d = w['b']; m.append([0, round(max(w['eave'], body), 1), 'w'] + back([((a + c) / 2, (b + d) / 2)], 10) + [round((c - a) / 2, 1), round((d - b) / 2, 1), w['kind'], round(w['rise'], 1), w['way'], sum(1 << j for j in range(4) if w['open'][j]), round(w['e'][0], 1), round(w['e'][1], 1)])
        if (c - a) * (d - b) >= least: big.append(w['eave'])
    for k in ('g', 'body', 'ar'): r.pop(k, None)
    r['m'] = m; r['body'] = round(body, 1); r['top'] = round(max(big), 1); r['w'] = len(wings); r['e0'] = [round(was, 2), 0]; r['e'] = [R.error(o['h']), R.error(r['h']), e]   # (all three over the same cells: winged may have left out the edge of the building next door, and second and third compare the first with the last)


def second(p, o, r):
    """whether an outline the first rule leaves out (many levels, none of them most of the roof; or not sure enough) is taken all the same: the roof as it would be drawn is far nearer the scan,
    cell by cell, than the height the map had, and near it; the building stands clear of the ground and of other outlines; and it is not a strip of a few metres, where the scan sees walls"""
    old, new, share = r['e'][0][0], *r['e'][2]; top = r.get('top', r['h'])
    return old - new >= GAIN and new <= SHARE * old and (new <= 2.5 and share <= .3 or new <= .15 * top and new <= .4 * old) and min(top, r.get('g', [0, top])[1]) >= o['base'] + 3 and p.area / (p.length / 2) >= 5


def third(p, o, r):
    """whether an outline both rules leave out is taken because what would be drawn is the roof the scan has, whatever its kind and however mixed its levels: within NEAR of it over the whole roof
    and hardly anywhere off by a floor, and no further from it than the height the map had. (Of the outlines the first two take, those this holds for are as near the City's own heights as the rest)"""
    old, new, share = r['e'][0][0], *r['e'][2]; top = r.get('top', r['h'])
    return new <= NEAR and share <= .12 and new <= old and min(top, r.get('g', [0, top])[1]) >= o['base'] + 3 and p.area / (p.length / 2) >= 5


def work(i):
    "one outline, in a process of its own (WORK: main's outline, which has the grids by then); what stops it is handed back"
    try: return WORK(i)
    except SystemExit as e: return e


def main(data):
    warnings.simplefilter('ignore'); J = json.load(open(data + '/detail.json')); D = J['outlines']; a = next((a for a in areas().values() if sum_of(a['data']) == J.get('sum')), None)
    if a is None: raise SystemExit('detail.json was measured for other outlines than js/map3d/buildings.js has now: run measure.py again')
    name = a['name']; HANDS = HAND[name]; every = world(a); C, P, _ = every; among = heads(a, every); n0 = a.get('first', len(P))
    if J['sum'] != SUM[name]: raise SystemExit(f'HAND was written for other outlines of {name} (their sum {SUM[name]}, now {J["sum"]}): find each of its buildings again in js/map3d/buildings.js, then set SUM')
    Q = grids(data); G, X, Y = ground_grid(data, SCANS[name])
    # from the scan's metres back to the map's: a scale each way and the small turn between the two (left out, it put a roof's parts up to 2 m off their walls at the far corners of the area)
    same = [(np.array(p.exterior.coords[:-1]), o['p']) for o, p in zip(C[:n0], P) if len(p.exterior.coords) == len(o['p']) + 1]; ends = np.concatenate([q for q, _ in same]); mid = ends.mean(0)
    M = np.linalg.lstsq(np.c_[ends - mid, np.ones(len(ends))], np.concatenate([q for _, q in same]), rcond=None)[0]
    turn = round(math.degrees(math.atan2(M[0][1], M[0][0])))   # (the same turn for a bearing: nothing in San Francisco, a degree in Oakland, so far west of the middle of its projection)
    home = lambda xs, k=2: [round(float(v) * k) / k for x, y in zip(xs[::2], xs[1::2]) for v in np.array([x - mid[0], y - mid[1], 1]) @ M]
    def tidy(i, r):
        if i in TREES.get(name, {}): prune(i, r, TREES[name][i])
        return r
    def outline(i):
        C, P, tree = among(i); o, p = C[i], P[i]; d = D[str(i)]; r = dict(cls=d['cls'], conf=d.get('conf', 0)); cls = d['cls']
        if d.get('h') is None or cls == 'unclear' and not d.get('levels') and d.get('why'):
            if i in HANDS: raise SystemExit(f'HAND {i}: left out, the scan gives it no height')
            r.update(ok=0, why=d.get('why', 'unclear')); return r
        g = ground_mid(p, G, X, Y); up = d['ground'] - g if g is not None and abs(d['ground'] - g) < 12 else 0.; r['h'] = round(d['h'] + up, 1); r['up'] = round(up, 2)
        why = 'unclear' if cls == 'unclear' else 'low confidence' if d['conf'] < (PITCH if cls == 'pitched' else CONF) else 'mostly under another outline' if d['covered'] > .5 else 'not above where it starts' if r['h'] < o['base'] + 2.5 else None
        r['ok'] = int(not why)
        if why: r['why'] = why
        R = Roof(p, Q[i], up, frame(p)) if i in Q else None; clear = R and R.ok and d['covered'] <= .05
        if i in HANDS and (not clear or why and why not in ('unclear', 'low confidence')): raise SystemExit(f'HAND {i}: left out, ' + (why or ('covered by another outline' if d['covered'] > .05 else 'the scan has too little of it')))
        if not clear: return r
        e0 = R.error(o['h']); r['e'] = [e0, R.error(r['h'])]
        if why and why not in ('unclear', 'low confidence'): r['e'][1] = e0; return r   # (these two are worked out all the same, for a look at them: tools/scan3d.js TAKE)
        r['a'] = (frame(p) + turn) % 360   # (Roof works in the scan's grid, js/map3d/real.js in the map's)
        if i in HANDS and isinstance(HANDS[i], list): r['g'] = [2] + HANDS[i]; r['e'].append(R.error(0, g=r['g'])); r['top'] = r['h']; r['ok'] = 3; r.pop('why', None); return r
        if i in HANDS:
            body, L, e = R.hand(HANDS[i]); r['e'].append(e); r['body'] = body; r['m'] = [q[:3] + [w for j in range(3, len(q) if q[2] == 'p' else 5, 2) for w in home(R.turn(shapely.Point(*q[j:j + 2]), 1).coords[0])] + ([] if q[2] == 'p' else q[5:]) for q, _ in L]; r['h'] = max([body] + [q[1] for q, ar in L if ar > .25 * p.area]); r['top'] = max([r['h']] + [q[1] for q, ar in L if ar > .4 * p.area or q is L[0][0]]); r['ok'] = 3; r.pop('why', None); return r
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
        if cls != 'flat' and o['roof'] not in RISES and r['e'][2][0] >= .3: winged(R, r, o, home, lambda g, top: any(j != i and max(C[j]['h'], D[str(j)].get('p95') or 0) >= top - 5 and P[j].distance(g) < 2.5 and P[j].intersection(p).area < .5 * P[j].area for j in tree.query(g.buffer(2.5))))   # (next_door: a neighbour as high stands against that part: its edge, that the outline runs over)
        if why and (second(p, o, r) or third(p, o, r)): r['ok'] = 2 if second(p, o, r) else 4; del r['why']
        return r
    global WORK; WORK = lambda i: tidy(i, outline(i))
    with multiprocessing.get_context('fork').Pool() as pool: out = dict(enumerate(pool.imap(work, range(len(C)), 32)))
    for r in out.values():
        if isinstance(r, SystemExit): raise r
    json.dump(dict(sum=J['sum'], outlines=out), open(data + '/shapes.json', 'w'), separators=(',', ':')); T = [r for r in out.values() if r['ok']]
    print(f'{name}: {len(out)} outlines: {len(T)} heights to be trusted ({sum(r["ok"] == 2 for r in T)} by the second rule, {sum(r["ok"] == 4 for r in T)} by the third), {sum("m" in r for r in T)} with something on the roof ({sum(len(r["m"]) for r in T if "m" in r)} masses), {sum("g" in r for r in T)} gables')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='The measured roofs as what the 3D map draws (README.md beside this file).'); ap.add_argument('--data', required=True); data = os.path.abspath(ap.parse_args().data)
    if (data + os.sep).startswith(ROOT + os.sep): raise SystemExit('--data: keep it outside the repository')
    main(data)
