#!/usr/bin/env python3
"""Measures the roofs of San Francisco's core, of downtown Oakland or of the Las Vegas Strip in the federal laser scan, for the 3D map: how high each one stands and what shape it is.

    python -I tools/scan/measure.py --data <dir> [--area oakland|vegas]      the scan to one measurement a roof (network, packages: README.md)
    python -I tools/scan/shapes.py  --data <dir>      those measurements to the masses the map draws (no network, the same packages)
    node tools/scan3d.js            --data <dir>      both to js/map3d/scan.js (no network, no packages)

The scans: USGS 3DEP lidar, no use restrictions (SCANS below). San Francisco: project CA_SanFrancisco_B23, flown over the city in April 2023, about 100 points a square metre in tiles
of 500 m. Oakland: project CA_AlamedaCounty_2021_B21, in feet, tiles of 3000: its work unit 2, flown in 2019 (downtown and north), and 3, of 2021 (the south edge), about 40 a square metre in both.
The Las Vegas Strip: project NV_ClarkCounty_B22, its work unit 2, flown July 8 to August 1, 2022, in feet, tiles of 5280 (a mile), about 17 points a square metre.
--data: a folder outside the repository, one for each area. What it keeps there:
  cells/TILE.npz   a tile as half-metre cells (San Francisco's 1000 x 1000, Oakland's 1829 x 1829, the Strip's 3219 x 3219, row 0 = south): the middle first-return height, the middle ground height, the count of
                   points. A tile whose cells are there is not asked for again; the tile itself (about 120 MB; 9.3 GB in all, Oakland 2.1 GB, the Strip 7.1 GB) is deleted once it is in cells
  grids/TILE.npz   the roof picture of every outline finished with that tile (grids() below reads them)
  detail.json      outline -> every measurement
One request at a time; the run stops at the first refusal, and the next one goes on from there. js/map3d/buildings.js must be made first; run all three again
after it changes (real.js leaves measurements of other outlines unused)."""
import argparse, base64, json, math, os, re, subprocess, sys
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'): os.environ.setdefault(k, '1')
import numpy as np, shapely, shapely.affinity, rasterio.warp
from scipy import ndimage as nd
from shapely.geometry import Polygon, box
from shapely.strtree import STRtree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = 'https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/'
LL = '+proj=longlat +ellps=GRS80 +no_defs'
RES = .5              # a cell, metres
RING = 25             # ground is looked for this far outside an outline
NONE, WORKERS = 65535, 8
FT = 1200 / 3937      # the US survey foot, metres
K = 914.5 / 3000      # Oakland's metres a foot: its tiles of 3000 feet (914.4 m) taken as 1829 cells, so their edges fall on cells' edges (1 cm in 100 m)
KV = 1609.5 / 5280    # and the Strip's, whose tiles are a mile (1609.35 m), taken as 3219 cells
# The scans, by the area of js/map3d/buildings.js. tm: the scan's own projection, as its metadata names it, in metres (San Francisco: NAD83(2011) / San Francisco CS13; Oakland: California zone 3, in US survey
# feet, counted here from the corner of w6045n2115; the Strip: Nevada East, in the same feet, from that of 773360_26726480). shift: how far the map's outlines move to sit on the scan, metres east and north: the move that puts the biggest step in height on their edges. side: a
# tile's, metres. url: a tile's. tiles: those that may cover a square of that side (its place counted in sides). at: a tile's corner in the scan's own units, then k: metres of tm in one of them, z: metres in one of
# its heights. name: how its tiles are named; unit: which work unit one is of. skip: tiles that are not asked for, on purpose. far: how far out ground is looked for, one after the other; past RING only for an outline shut in by others (a tower inside its podium's outline).
# low: what the cells' heights are counted from, metres (the Strip's ground is 600 m up); tops: the high points filed as noise are looked through for roofs (tops, below).
# whole: an outline with less of it than that share in the tiles that are used is not measured at all (the Strip's three skipped tiles, 1.8 GB, hold no hotel: low houses at the box's north-east corner, two buildings at its south edge)
SCANS = {
    'sf-core': dict(tm='+proj=tmerc +lat_0=37.75 +lon_0=-122.45 +k=1.000007 +x_0=48000 +y_0=24000 +ellps=GRS80 +units=m +no_defs', shift=(1.0, -.25), side=500, far=(8, RING), k=1, z=1,
                    url=lambda t: BASE + 'CA_SanFrancisco_B23/CA_SanFrancisco_1_B23/LAZ/USGS_LPC_CA_SanFrancisco_B23_' + t + '.laz',
                    tiles=lambda i, j: [f'{i * 5:04d}{j * 5:04d}'], at=lambda t: (int(t[:4]) * 100, int(t[4:]) * 100), zero=(0, 0), name=r'\d{8}', unit=lambda t: '1', low=-50),
    # (two work units with one set of names: where both have a cell, 3, the later, is used. skip: the north-west corner, which only lower outlines reach: js/map3d/scan.js was made without its two tiles,
    # which were never asked for; taken off this list they are, and the outlines there are measured with what they hold)
    'oakland': dict(tm=f'+proj=lcc +lat_1=38.43333333333333 +lat_2=37.06666666666667 +lat_0=36.5 +lon_0=-120.5 +x_0={(6561666.667 - 6045000) * FT:.6f} +y_0={(1640416.667 - 2115000) * FT:.6f} +ellps=GRS80 +to_meter={FT / K:.12f} +no_defs',
                    shift=(1.0, -.5), side=914.5, far=(8, RING, 60, 200), k=K, z=FT, url=lambda t: BASE + f'CA_AlamedaCounty_2021_B21/CA_AlamedaCo_{t[0]}_2021/LAZ/USGS_LPC_CA_AlamedaCounty_2021_B21_{t[2:]}.laz',
                    tiles=lambda i, j: [f'{u}_w{6045 + i * 3}n{2115 + j * 3}' for u in '23'], at=lambda t: (int(t[3:7]) * 1000, int(t[8:]) * 1000), zero=(6045000, 2115000), name=r'[23]_w\d{4}n\d{4}', unit=lambda t: t[0], low=-50, skip=('2_w6045n2124', '3_w6045n2124')),
    'vegas': dict(tm=f'+proj=tmerc +lat_0=34.75 +lon_0=-115.5833333333333 +k=0.9999 +x_0={(656166.6667 - 773360) * FT:.6f} +y_0={(26246666.6667 - 26726480) * FT:.6f} +ellps=GRS80 +to_meter={FT / KV:.12f} +no_defs',
                  shift=(1.0, -.25), side=1609.5, far=(8, RING, 60, 200), k=KV, z=FT, url=lambda t: BASE + f'NV_ClarkCounty_B22/NV_ClarkCo_2_B22/LAZ/USGS_LPC_NV_ClarkCounty_B22_{t}.laz',
                  tiles=lambda i, j: [f'{773360 + i * 5280}_{26726480 + j * 5280}'], at=lambda t: tuple(map(int, t.split('_'))), zero=(773360, 26726480), name=r'\d{6}_\d{8}', unit=lambda t: '2', low=400, tops=True,
                  skip=('773360_26726480', '783920_26742320', '783920_26752880'), whole=.95),
}


def corner(S, t):
    "a tile's south-west corner, in the scan's metres"
    return tuple(round((v - o) * S['k'], 1) for v, o in zip(S['at'](t), S['zero']))


def areas():
    "the areas of js/map3d/buildings.js that there is a scan of, by name"
    s = open(os.path.join(ROOT, 'js/map3d/buildings.js'), encoding='utf8').read(); k = 'window.M3D.buildingData = '
    return {a['name']: a for a in json.JSONDecoder().raw_decode(s[s.index(k) + len(k):])[0]['areas'] if a['name'] in SCANS}


def sum_of(s):
    "the sum of an area's data that js/map3d/real.js, tools/scan3d.js and shapes.py know the outlines by (FNV-1a)"
    h = 0x811c9dc5
    for c in s.encode(): h = (h ^ c) * 0x01000193 & 0xffffffff
    return h


def outlines(a):
    "the outlines as the map reads them: [{ h, base, roof, p: [(metres east, north of the area's origin), ...] }]"
    b = base64.b64decode(a['data']); i = 0; px = py = 0; out = []

    def uv():
        nonlocal i
        v, m = 0, 1
        while True:
            c = b[i]; i += 1; v += (c & 127) * m; m *= 128
            if not c & 128: return v

    def sv():
        u = uv(); return -(u + 1) // 2 if u & 1 else u // 2
    while i < len(b):
        h, base, roof, n = uv(), uv(), uv(), uv(); x, y = px + sv(), py + sv(); px, py = x, y; p = [(x, y)]
        for _ in range(n - 1): x += sv(); y += sv(); p.append((x, y))
        out.append(dict(h=h, base=base, roof=roof, p=p))
    if len(out) != a['count']: raise SystemExit(f'{len(out)} outlines read, {a["count"]} expected')
    return out


def world(a):
    "an area's outlines, their shapes in the scan's metres (moved by its shift) and a tree of them"
    S = SCANS[a['name']]; C = outlines(a); lon, lat = a['origin']; kx = 111320 * math.cos(math.radians(lat)); P = []
    for o in C:
        x, y = rasterio.warp.transform(LL, S['tm'], [round(lon + q[0] / kx, 7) for q in o['p']], [round(lat + q[1] / 111320, 7) for q in o['p']]); p = Polygon(zip(x, y))
        if not p.is_valid: p = p.buffer(0)
        if p.geom_type == 'MultiPolygon': p = max(p.geoms, key=lambda g: g.area)
        P.append(shapely.affinity.translate(p, *S['shift']))
    return C, P, STRtree(P)


def heads(a, w):
    """for each outline of an area's world (world above), the world it is measured in. Where the area says how many of its outlines come first (Oakland's 417 of 15 m or taller, from before it had its lower
    buildings), those are measured among themselves, as if the rest were not there, so that what was found of them, and the lists made by hand from it, stay as they were; every other outline among all"""
    C, P, _ = w; n = a.get('first', 0); h = (C[:n], P[:n], STRtree(P[:n])) if n else w
    return lambda i: h if i < n else w


# ---- a tile to cells ----
def tops(q):
    """which of a tile's points filed as high noise (east, north, up, metres) are a roof all the same: at least 30 of them in the 6 m cube of 2 m boxes round the point's box. A roof has over 100, a bird or a stray echo
    a few. (Clark County's project filed all that stands over about 800 m above the sea, 155 m over the Strip, as noise: the tops of its tallest hotels with it)"""
    b=np.floor(q/2).astype(np.int64)+100000;k=(b[:,0]<<40)|(b[:,1]<<20)|b[:,2];u,inv,n=np.unique(k,return_inverse=True,return_counts=True);s=np.zeros(len(u),np.int64)
    for i in (-1,0,1):
        for j in (-1,0,1):
            for l in (-1,0,1): v=u+(i<<40)+(j<<20)+l;a=np.minimum(np.searchsorted(u,v),len(u)-1);s+=np.where(u[a]==v,n[a],0)
    return (s>=30)[inv]
def cells(path,tile,S):
    "decode in pieces (lazrs, several threads) and take per half-metre cell the same medians as roofs.grid; heights kept in centimetres above the scan's low"
    import laspy
    X0,Y0=S['at'](tile);k0,SIDE,LOW=S['k'],S['side'],S['low'];N=round(SIDE/RES);high=[];first=[];grd=[];cnt=np.zeros(N*N,np.int64);out=0;total=0
    with laspy.open(path,laz_backend=laspy.LazBackend.LazrsParallel) as r:
        h=r.header;sx,sy,sz=h.scales;ox,oy,oz=h.offsets
        if abs(h.mins[0]-X0)*k0>SIDE or abs(h.mins[1]-Y0)*k0>SIDE: raise SystemExit(f'the points are not where the tile name says: {h.mins}')
        for p in r.chunk_iterator(4_000_000):
            c=np.asarray(p['classification']);ok=(c!=7)&(c!=18)&(np.asarray(p['withheld'])==0);total+=len(c)
            if S.get('tops'): w=(c==18)&(np.asarray(p['return_number'])==1);high.append(np.c_[(p['X'][w]*sx+ox-X0)*k0,(p['Y'][w]*sy+oy-Y0)*k0,(p['Z'][w]*sz+oz)*S['z'],p['Z'][w]])   # (its withheld flag is not asked: that survey withheld the high roofs too, and the check would take them away again)
            ix=np.floor((p['X'][ok]*sx+ox-X0)*k0/RES).astype(np.int64);iy=np.floor((p['Y'][ok]*sy+oy-Y0)*k0/RES).astype(np.int64);z=p['Z'][ok].astype(np.int64)
            c=c[ok];rn=np.asarray(p['return_number'])[ok];ins=(ix>=0)&(ix<N)&(iy>=0)&(iy<N);out+=int((~ins).sum())
            k=iy[ins]*N+ix[ins];cnt+=np.bincount(k,minlength=N*N);key=k<<32|(z[ins]+(1<<31));first.append(key[rn[ins]==1]);grd.append(key[c[ins]==2])
        if total!=h.point_count: raise SystemExit(f'{total} points read, header says {h.point_count}')
    if high:
        q=np.concatenate(high);q=q[(q[:,2]>LOW)&(q[:,2]<LOW+600)];q=q[tops(q)] if len(q) else q;ix,iy=np.floor(q[:,0]/RES).astype(np.int64),np.floor(q[:,1]/RES).astype(np.int64)
        ins=(ix>=0)&(ix<N)&(iy>=0)&(iy<N);k=iy[ins]*N+ix[ins];cnt+=np.bincount(k,minlength=N*N);first.append(k<<32|(q[ins,3].astype(np.int64)+(1<<31)))
    def med(L):
        q=np.concatenate(L);L.clear();q.sort();k=q>>32;s=np.flatnonzero(np.r_[True,k[1:]!=k[:-1]]) if len(q) else np.zeros(0,int);n=np.diff(np.r_[s,len(q)])
        v=(((q[s+(n-1)//2]&0xffffffff)+(q[s+n//2]&0xffffffff))/2-(1<<31))*sz+oz;v*=S['z'];a=np.full(N*N,NONE,np.uint16)
        a[k[s]]=np.clip(np.round((v-LOW)*100),0,NONE-1).astype(np.uint16);return a.reshape(N,N)
    return med(first),med(grd),np.minimum(cnt,65535).astype(np.uint16).reshape(N,N),total,out


# ---- one outline ----
def mask(poly,rect,shape):
    "cells of the grid whose centre is inside; returns the crop"
    x0,y0,_,_=rect;a,b,c,d=poly.bounds;H,W=shape
    i0,i1=max(0,int((a-x0)/RES)),min(W,int((c-x0)/RES)+2);j0,j1=max(0,int((b-y0)/RES)),min(H,int((d-y0)/RES)+2)
    if i1<=i0 or j1<=j0: return None
    X,Y=np.meshgrid(x0+(np.arange(i0,i1)+.5)*RES,y0+(np.arange(j0,j1)+.5)*RES)
    return (slice(j0,j1),slice(i0,i1)),shapely.contains_xy(poly,X,Y),X,Y
KY,KX=np.mgrid[-2:3,-2:3]*RES
def planes(Z,M):
    "least-squares plane through each cell's 2.5 m neighbourhood, using only cells inside the outline: slope east, slope north, rms, cells used"
    w=(M&np.isfinite(Z)).astype(float);z0=np.nanmean(Z[w>0]) if w.any() else 0;z=np.where(w>0,Z-z0,0);c=lambda a,k:nd.correlate(a,k,mode='constant')
    o=np.ones((5,5));S=c(w,o);Sx,Sy=c(w,KX),c(w,KY);Sxx,Syy,Sxy=c(w,KX*KX),c(w,KY*KY),c(w,KX*KY);Sz,Sxz,Syz,Szz=c(z,o),c(z,KX),c(z,KY),c(z*z,o)
    A=np.stack([np.stack([S,Sx,Sy],-1),np.stack([Sx,Sxx,Sxy],-1),np.stack([Sy,Sxy,Syy],-1)],-2);B=np.stack([Sz,Sxz,Syz],-1)
    good=(w>0)&(S>=12);A[~good]=np.eye(3);s=np.linalg.solve(A+np.eye(3)*1e-9,B[...,None])[...,0]
    r=np.sqrt(np.maximum(0,Szz-(s*B).sum(-1))/np.maximum(S,1));return s[...,1],s[...,2],r,good
def ground(poly,polys,tree,gnd,rect,fars):
    "scanner's own ground points 1 to 8 m outside (then to 25 m, or as far as fars and the cells at hand go), not inside any other building: median height and spread, or None"
    for far in fars:
        ring=poly.buffer(far).difference(poly.buffer(1));near=[polys[j] for j in tree.query(ring)]
        ring=ring.difference(shapely.union_all(near).buffer(.5));m=mask(ring,rect,gnd.shape) if not ring.is_empty else None
        if m:
            v=gnd[m[0]][m[1]];v=v[np.isfinite(v)]
            if len(v)>=20: return float(np.median(v)),float(np.percentile(v,95)-np.percentile(v,5))
    return None,None
def measure(poly,i,C,polys,tree,dsm,gnd,cnt,rect,fars):
    o=C[i]
    # another outline drawn on top of this one (a tower piece over its podium) owns the roof there
    over=[polys[j] for j in tree.query(poly) if j!=i and (C[j]['h'],-j)>(o['h'],-i) and polys[j].intersection(poly).area>.15*min(polys[j].area,poly.area)]
    free=poly.difference(shapely.union_all(over).buffer(.5)) if over else poly
    if free.is_empty or free.area<.1*poly.area: return dict(cls='unclear',why='covered by a taller outline',n=0)
    ins=free.buffer(-1.0)
    if ins.is_empty or ins.area<.25*free.area: ins=free.buffer(-.5)
    g,gspread=ground(poly,polys,tree,gnd,rect,fars)
    m=mask(ins,rect,dsm.shape) if not ins.is_empty else None
    if not m: return dict(cls='unclear',why='too narrow',n=0)
    s,M,X,Y=m;Z=dsm[s];n=int(cnt[s][M].sum());K=M&np.isfinite(Z);N=int(K.sum())
    if g is None: return dict(cls='unclear',why='no ground nearby',n=n)
    if N<100 or n<150: return dict(cls='unclear',why='too few points',n=n)            # under 25 m2 of usable roof
    H=Z-g;up=K&(H>2);ux=float(up.sum()/N)
    if ux<.5: return dict(cls='unclear',why='mostly at ground level (gone, open or not built)',n=n,h=float(np.median(H[K])))
    a,b,r,ok=planes(Z,up);sl=np.hypot(a,b);deg=np.degrees(np.arctan(sl));T=int(up.sum())
    flat=ok&up&(deg<8)&(r<.12);tilt=ok&up&(deg>=10)&(deg<=60)&(r<.14)
    # clean the labels: a slope has to be a patch (6 m2 or more), not a parapet edge
    lab,k=nd.label(tilt);sz=np.bincount(lab.ravel());tilt=tilt&(sz[lab]>=24)
    fs,ts=float(flat.sum()/T),float(tilt.sum()/T)
    # height levels from flat ground-parallel patches: join heights closer than 0.8 m, count every cell within 0.5 m
    lv=[]
    if flat.sum()>=20:
        q=np.sort(H[flat]);h,e=np.histogram(q,bins=np.arange(q[0]-.25,q[-1]+.75,.25));h=nd.uniform_filter1d(h.astype(float),3)*3
        left=H[up].copy();hh=h.copy()
        while hh.max()>=max(12,.03*T):
            c=(e[hh.argmax()]+e[hh.argmax()+1])/2;c=float(np.median(q[abs(q-c)<.6]));lv.append([c,float((abs(H[up]-c)<.6).sum()/T)]);hh[abs((e[:-1]+e[1:])/2-c)<1.2]=0
            if len(lv)>8: break
    big=sorted([l for l in lv if l[1]>=.15 and l[1]*T*RES*RES>=15],key=lambda l:l[0])
    main=max(lv,key=lambda l:l[1])[0] if lv else float(np.median(H[up]))
    d=dict(n=n,cells=N,ground=round(g,2),gspread=round(gspread,1),flat=round(fs,3),tilt=round(ts,3),levels=[[round(x,2),round(y,3)] for x,y in sorted(lv)],p95=round(float(np.percentile(H[up],95)),2),up=round(ux,3),h=round(main,2),eave=None,ridge=None,area=round(poly.area,1),covered=round(1-free.area/poly.area,2))
    # slopes: which way they face
    if ts>.15:
        dirs=np.degrees(np.arctan2(-a[tilt],-b[tilt]))%360                          # compass bearing the slope faces (downhill)
        hist=nd.uniform_filter1d(np.bincount((dirs//10).astype(int)%36,minlength=36).astype(float),3,mode='wrap')*3/len(dirs);faces=[];hh=hist.copy()
        while hh.max()>.12 and len(faces)<5:
            c=(int(hh.argmax())*10+5)%360;dd=abs((dirs-c+180)%360-180)<=25;off=(dirs[dd]-c+180)%360-180
            faces.append([float((c+np.median(off))%360),float(dd.mean()),float(np.median(deg[tilt][dd]))]);idx=(np.arange(36)*10+5-c+180)%360-180;hh[abs(idx)<=30]=0
        d['faces']=[[round(x,1),round(y,3),round(z,1)] for x,y,z in faces];axis=sum(f[1] for f in faces)
        best=None
        for p in range(len(faces)):
            for q2 in range(p+1,len(faces)):
                if abs(abs((faces[p][0]-faces[q2][0]+180)%360-180)-180)<=20 and (best is None or faces[p][1]+faces[q2][1]>best[0]): best=(faces[p][1]+faces[q2][1],p,q2)
        d['pair']=round(best[0],3) if best else 0
        if best and min(faces[best[1]][1],faces[best[2]][1])>=.15*best[0]:
            f1,f2=faces[best[1]],faces[best[2]];t2=math.radians(2*f1[0])*1;v=(f1[1]*math.sin(math.radians(2*f1[0]))+f2[1]*math.sin(math.radians(2*f2[0])),f1[1]*math.cos(math.radians(2*f1[0]))+f2[1]*math.cos(math.radians(2*f2[0])))
            d['ridge']=round((math.degrees(math.atan2(v[0],v[1]))/2+90)%180,1)
        else: d['ridge']=round((faces[0][0]+90)%180,1) if faces else None
        d['oneway']=round(max((f[1] for f in faces),default=0),3)
        ht=H[tilt];d['eave']=round(float(np.percentile(ht,5)-np.median(sl[tilt])*1.0),2);d['ridgeH']=round(float(np.percentile(ht,97)),2)
        # across the ridge: does the slope flip once (a gable), flip several times (rows of gables), or turn evenly from one side to the other (a barrel vault)?
        d['vault']=0
        if d['ridge'] is not None and d['pair']>=.6:
            t3=math.radians(d['ridge']+90);sel=ok&up&(r<.14);u=X[sel]*math.sin(t3)+Y[sel]*math.cos(t3);sv=a[sel]*math.sin(t3)+b[sel]*math.cos(t3);u0=np.linspace(*np.percentile(u,[5,95]),41);width=float(np.ptp(np.percentile(u,[1,99])))
            q=np.polyfit(u,sv,1);el=float(np.sqrt(np.mean((sv-np.polyval(q,u))**2)));eg=min(float(np.sqrt(np.mean((sv-np.where(u>c0,1,-1)*np.median(sv*np.where(u>c0,1,-1)))**2))) for c0 in u0)
            d['vault']=int(el<.7*eg);rise=max(.1,float(np.percentile(H[tilt],97)-np.percentile(H[tilt],5)));d['ridges']=max(1,int(round(width/2*float(np.median(sl[tilt]))/rise)))
        # dome: slopes face outward from the middle in all directions and get steeper away from it
        cx,cy=X[tilt].mean(),Y[tilt].mean();out=np.degrees(np.arctan2(X[tilt]-cx,Y[tilt]-cy))%360;dv=abs((out-dirs+180)%360-180);d['radial']=round(float((dv<30).mean()),3);d['spread']=round(float((hist>.04).mean()),3)
    # the class
    c,conf='unclear',0.
    # a step must be a storey and a tenth of the building's height, so a machine room on a tower is still a flat roof
    top=max((l[1] for l in lv),default=0);near=min(1,sum(l[1] for l in lv if abs(l[0]-main)<max(2.5,.1*main)))       # share of the roof at, or less than a step from, the main height
    lvsep=len(big)>=2 and big[-1][0]-big[0][0]>=max(2.5,.1*big[-1][0]);d['boxtop']=int(len(big)>=2 and not lvsep and big[-1][0]-big[0][0]>=2.5)
    if ts>=.45 and d.get('radial',0)>=.75 and d.get('spread',0)>=.75 and d['oneway']<.35: c,conf='curved',min(1,ts+.2)
    elif ts>=.35 and ts>fs and d.get('vault') and d['pair']>=.7: c,conf='curved',min(1,.35+.8*ts)
    elif ts>=.4 and ts>1.5*fs:
        if d['ridge'] is not None and d['pair']>=.6 and min(1,d['pair']): c='pitched';conf=min(1,.35+.6*ts+.35*(d['pair']-.6)-.3*fs)
        elif d['oneway']>=.6: c='pitched';d['shed']=1;conf=min(1,.25+.6*ts-.3*fs)
        else: c='pitched';conf=min(.65,.2+.6*ts-.3*fs)
        d['h']=round((d['eave']+d['ridgeH'])/2,2)
    elif lvsep:
        sh=sum(l[1] for l in big);dh=big[-1][0]-big[0][0];second=sorted(l[1] for l in big)[-2];c='stepped';conf=min(1,.3+.45*sh+min(.25,(second-.15)*1.5)+min(.1,(dh-2.5)*.03))
    elif (fs>=.35 or (fs>=.1 and near>=.6)) and fs>2*ts:      # clear flat patches, or most of a cluttered roof at about one height
        c='flat';conf=min(1,.2+.5*min(1,max(fs/.75,top/.95))+.35*min(1,near/.8)-.8*ts)
    else: conf=.3
    if ux<.75: conf*=.8
    if T*RES*RES<40: conf=min(conf,.65)
    d['cls']=c;d['conf']=round(max(0,conf),2);return d


def reach(S,P,W):
    "how far out ground is looked for round each outline: RING, and as far as the scan's far goes for one whose ring is nine tenths or more under others (there is no ground to see there)"
    if S['far'][-1]==RING: return [RING]*len(P)
    out=[]
    for i,p in enumerate(P): _,P,T=W(i);r=p.buffer(RING).difference(p.buffer(1));o=[P[j] for j in T.query(r) if j!=i];out.append(S['far'][-1] if o and r.difference(shapely.union_all(o).buffer(.5)).area<.1*r.area else RING)
    return out
def window(p,ring):
    "the cells an outline needs: its box and the ground ring, on whole 2 m steps"
    a,b,c,d=p.bounds;m=ring+2;return math.floor((a-m)/2)*2,math.floor((b-m)/2)*2,math.ceil((c+m)/2)*2,math.ceil((d+m)/2)*2
def picture(p,dsm,rect,ref):
    "heights above ref in decimetres, 1 m cells (2 m above 4,000 m2), row 0 = south. A cell holds a height that was measured (the upper middle of its half-metre cells inside the outline), never a mix of roof and street"
    c=2 if p.area>4000 else 1;f=int(c/RES);a,b,x1,y1=p.bounds;gx,gy=math.floor(a/c)*c,math.floor(b/c)*c;w,h=math.ceil((x1-gx)/c),math.ceil((y1-gy)/c)
    j,i=int((gy-rect[1])/RES),int((gx-rect[0])/RES);z=dsm[j:j+h*f,i:i+w*f]
    X,Y=np.meshgrid(gx+(np.arange(w*f)+.5)*RES,gy+(np.arange(h*f)+.5)*RES);ins=shapely.contains_xy(p,X,Y)
    bl=lambda a:a.reshape(h,f,w,f).transpose(0,2,1,3).reshape(h,w,f*f)
    v=np.sort(bl(np.where(ins,z,np.nan)),-1);n=np.isfinite(v).sum(-1);inside=bl(ins).sum(-1)>=f*f/2
    q=np.take_along_axis(v,np.minimum(n//2,f*f-1)[...,None],-1)[...,0]
    out=np.full((h,w),-32768,np.int16);out[inside]=-32767;k=inside&(n>0);out[k]=np.clip(np.round((q[k]-ref)*10),-32000,32000);return out,gx,gy,c


def grids(full):
    out={}
    for f in sorted(os.listdir(full+'/grids')):
        if not f.endswith('.npz'): continue
        with np.load(f'{full}/grids/{f}',allow_pickle=False) as q: Q={k:q[k] for k in q.files}
        a=0
        for k,i in enumerate(Q['id']):
            h,w=map(int,Q['shape'][k]);v=Q['data'][a:a+h*w].reshape(h,w);a+=h*w
            out[int(i)]=dict(z=np.where(v>-32700,v/10.,np.nan),inside=v!=-32768,cell=int(Q['cell'][k]),x=int(Q['x'][k]),y=int(Q['y'][k]),lon=float(Q['lon'][k]),lat=float(Q['lat'][k]),ref=float(Q['ref'][k]))
    return out


G = {}


def start(a):
    "each worker's own outlines: made from the ones the run began with, not read again (js/map3d/buildings.js can change while this runs)"
    G['w'] = heads(a, world(a)); G['far'] = SCANS[a['name']]['far']; G['low'] = SCANS[a['name']]['low']


def one(a):
    "one outline: its measurements and its roof picture"
    i, rect, dsm, gnd, cnt = a
    C, P, T = G['w'](i); p = P[i]; dec = lambda q: np.where(q == NONE, np.nan, q / 100 + G['low']); dsm, gnd = dec(dsm), dec(gnd)
    try: d = measure(p, i, C, P, T, dsm, gnd, cnt, rect, G['far'])
    except Exception as e: d = dict(cls='unclear', why=f'error: {type(e).__name__} {e}', n=0)   # (one odd outline does not stop the run)
    g, _ = ground(p, P, T, gnd, rect, G['far']); d['ground'] = None if g is None else round(g, 2)
    X, Y = np.meshgrid(rect[0] + (np.arange(dsm.shape[1]) + .5) * RES, rect[1] + (np.arange(dsm.shape[0]) + .5) * RES); low = dsm[shapely.contains_xy(p, X, Y) & np.isfinite(dsm)]
    ref = d['ground'] if g is not None else round(float(np.percentile(low, 2)), 2) if len(low) else 0.
    return (i, d) + picture(p, dsm, rect, ref) + (ref,)


def ours(data, name, A):
    "stops at a folder that holds another area's tiles or measurements"
    was = None
    if os.path.exists(f'{data}/detail.json'): s = json.load(open(f'{data}/detail.json')).get('sum'); was = next((n for n, a in A.items() if n != name and sum_of(a['data']) == s), None)
    for d in ('cells', 'grids'):
        for f in sorted(os.listdir(f'{data}/{d}')) if os.path.isdir(f'{data}/{d}') else (): was = was or next((n for n, S in SCANS.items() if n != name and re.fullmatch(S['name'] + r'(\.tmp)?\.npz', f)), None)
    if was: raise SystemExit(f'--data {data}: that folder is of {was}, not of {name}: --area {was}, or another folder')


def lost(S, need, none, skip=()):
    "stops where the tiles that are not there (404) cannot be mere gaps in the scan: none of a whole work unit, or none for an outline: then the scan's address is wrong, or it has moved"
    T = set().union(*need.values()); why = [f'none of the {sum(S["unit"](t) == u for t in T)} tiles of work unit {u} is there' for u in sorted(set(map(S['unit'], T))) if all(t in none for t in T if S['unit'](t) == u)]; bare = [i for i in need if need[i] <= none and not need[i] <= set(skip)]   # (all of an outline's tiles skipped on purpose: no wrong address)
    if bare: why.append(f'{len(bare)} outlines have no tile (the first: {", ".join(map(str, bare[:5]))})')
    if why: raise SystemExit('; '.join(why) + ': see that the address in SCANS is right, take none.json out of the folder if it is there, and run it again. Nothing was measured')


def main(data, name):
    from concurrent.futures import ProcessPoolExecutor
    ours(data, name, areas())
    for f in ('cells', 'grids', 'tiles'): os.makedirs(f'{data}/{f}', exist_ok=True)
    A = areas()[name]; S = SCANS[name]; SIDE = S['side']; made = sum_of(A['data']); w = world(A); P = w[1]; need = {i: set() for i in range(len(P))}; near = {}; far = reach(S, P, heads(A, w))
    for i, p in enumerate(P):   # (the tiles its box and the ring round it touch)
        a, b, c, d = p.bounds; r = far[i]
        for x in range(math.floor((a - r) / SIDE), math.floor((c + r) / SIDE) + 1):
            for y in range(math.floor((b - r) / SIDE), math.floor((d + r) / SIDE) + 1):
                if p.distance(box(x * SIDE, y * SIDE, (x + 1) * SIDE, (y + 1) * SIDE)) <= r: need[i].update(S['tiles'](x, y))
    tiles = sorted(set().union(*need.values())); none = set(json.load(open(f'{data}/none.json'))) if os.path.exists(f'{data}/none.json') else set()   # (none: squares of the bay the scan has no tile of, and those only the other work unit has)
    skip = set(S.get('skip', ())) & set(tiles); none -= skip; gone = none | skip   # (gone: what is measured without, whichever the reason)
    for t in sorted(skip): print(f'{t}: skipped on purpose, not asked for (skip in SCANS)', flush=True)
    lost(S, need, gone, skip)
    for t in tiles:
        if t in gone or os.path.exists(f'{data}/cells/{t}.npz'): continue
        dst = f'{data}/tiles/{t}.laz'; r = subprocess.run(['curl', '-q', '-sS', '-f', '--proto', '=https', '-A', 'map-data-fetch/1.0', '-C', '-', '-w', '%{http_code}', '-o', dst, S['url'](t)], capture_output=True, text=True)
        if r.stdout.strip() == '404': none.add(t); gone.add(t); print(f'{t}: no such tile (404)', flush=True); lost(S, need, gone, skip); continue
        if r.returncode: raise SystemExit(f'{t}: refused or cut short (curl {r.returncode}, HTTP {r.stdout.strip()}) {r.stderr.strip()}\nrun it again to go on from here')
        dsm, gnd, cnt, total, _ = cells(dst, t, S); np.savez_compressed(f'{data}/cells/{t}.tmp.npz', dsm=dsm, gnd=gnd, cnt=cnt); os.replace(f'{data}/cells/{t}.tmp.npz', f'{data}/cells/{t}.npz'); os.remove(dst); print(f'{t}: {total} points', flush=True)
    if none: json.dump(sorted(none), open(f'{data}/none.json', 'w'))   # (only now that they are gaps and no wrong address: a run cut short asks for them again)

    def job(i):   # (an outline that crosses a tile's edge gets the cells of all its tiles)
        x0, y0, x1, y1 = r = window(P[i], far[i]); H, W = int((y1 - y0) / RES), int((x1 - x0) / RES); A = [np.full((H, W), NONE, np.uint16), np.full((H, W), NONE, np.uint16), np.zeros((H, W), np.uint16)]
        for t in sorted(need[i] - gone, reverse=True):   # (a later work unit first: an earlier one fills only the cells that are still empty)
            if t not in near:
                with np.load(f'{data}/cells/{t}.npz', allow_pickle=False) as z: near[t] = (z['dsm'], z['gnd'], z['cnt'])
            X, Y = corner(S, t); a, b, c, d = max(x0, X), max(y0, Y), min(x1, X + SIDE), min(y1, Y + SIDE); k = lambda v, o: int((v - o) / RES)
            if a < c and b < d:
                for n, (q, z) in enumerate(zip(A, near[t])): q = q[k(b, y0):k(d, y0), k(a, x0):k(c, x0)]; z = z[k(b, Y):k(d, Y), k(a, X):k(c, X)]; q[:] = np.maximum(q, z) if n == 2 else np.where(q == NONE, z, q)
        return (i, r, *A)
    D = {}; home = {}; hold = shapely.union_all([box(X, Y, X + SIDE, Y + SIDE) for X, Y in (corner(S, t) for t in tiles if t not in gone)]) if S.get('whole') else None
    for i in need:
        if hold is not None and P[i].intersection(hold).area < S['whole'] * P[i].area: D[str(i)] = dict(cls='unclear', why='not in the tiles used', n=0)
        else: home.setdefault(min(need[i] - gone, default=None), []).append(i)
    with ProcessPoolExecutor(WORKERS, initializer=start, initargs=(A,)) as pool:
        for t in sorted(k for k in home if k):
            R = list(pool.map(one, map(job, home[t]), chunksize=4)); D.update({str(r[0]): r[1] for r in R}); cos = [rasterio.warp.transform(S['tm'], LL, [r[3] - S['shift'][0]], [r[4] - S['shift'][1]]) for r in R]
            for k in [k for k in near if k < t]: del near[k]
            np.savez_compressed(f'{data}/grids/{t}.npz', id=np.array([r[0] for r in R], np.int32), shape=np.array([r[2].shape for r in R], np.int32), x=np.array([r[3] for r in R], np.int32), y=np.array([r[4] for r in R], np.int32), cell=np.array([r[5] for r in R], np.uint8),
                                ref=np.array([r[6] for r in R], np.float32), lon=np.array([c[0][0] for c in cos]), lat=np.array([c[1][0] for c in cos]), data=np.concatenate([r[2].ravel() for r in R]))
    json.dump({'sum': made, 'outlines': {k: D[k] for k in sorted(D, key=int)}}, open(f'{data}/detail.json', 'w'), separators=(',', ':'))
    print(f'{len(D)} outlines measured: ' + ', '.join(f'{sum(d["cls"] == c for d in D.values())} {c}' for c in ('flat', 'stepped', 'pitched', 'curved', 'unclear')))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='The roofs of San Francisco\'s core, of downtown Oakland or of the Las Vegas Strip in the federal laser scan (README.md beside this file).'); ap.add_argument('--data', required=True); ap.add_argument('--area', choices=list(SCANS), default='sf-core'); opt = ap.parse_args(); data = os.path.abspath(opt.data)
    if (data + os.sep).startswith(ROOT + os.sep): raise SystemExit('--data: keep it outside the repository')
    main(data, opt.area)
