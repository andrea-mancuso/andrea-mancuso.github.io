"""Makes flight.json: the two cities, the terrain and the town lights used by the opening of the home page.
   python build-flight.py <geo folder> <osm naples> <osm around Vesuvius> <osm cadiz> <out.json>
Sources: OpenStreetMap contributors (ODbL) streets and coastlines; Terrain Tiles (Mapzen/AWS: SRTM, EU-DEM, GMTED, ETOPO1) heights;
GeoNames (CC BY 4.0) towns; Natural Earth coastlines."""
import sys, json, glob, os, math, collections, zipfile, gzip
import numpy as np
from PIL import Image
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union, polygonize
from shapely.prepared import prep
GEO, NAP, VES, CAD, OUT = sys.argv[1:6]
R, F0, L0 = 6371.0088, math.radians(38.7), 4.0
K = R * math.cos(F0)
merc = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
def world(la, lo): return K * math.radians(lo - L0), K * (merc(la) - merc(38.7))     # km, conformal
def inv(x, y): return math.degrees(2 * math.atan(math.exp(y / K + merc(38.7))) - math.pi / 2), math.degrees(x / K) + L0

# ---------------------------------------------------------------- heights
def tiles(folder, z=12):
    T = {}
    for f in glob.glob(f'{folder}/{z}_*.png'):
        _, x, y = os.path.basename(f)[:-4].split('_'); a = np.asarray(Image.open(f).convert('RGB')).astype(np.float64)
        T[int(x), int(y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    def h(la, lo):
        n = 2 ** z * 256; px = (lo + 180) / 360 * n - .5; py = (1 - merc(la) / math.pi) / 2 * n - .5
        x0, y0 = math.floor(px), math.floor(py); s = 0
        for dx in (0, 1):
            for dy in (0, 1):
                X, Y = x0 + dx, y0 + dy; t = T.get((X // 256, Y // 256))
                if t is None: return None
                s += t[Y % 256, X % 256] * (1 - abs(px - X)) * (1 - abs(py - Y))
        return s
    return h

def dp(p, tol, far=0):
    """Douglas-Peucker; with far > 0 the tolerance grows with the distance from the origin"""
    if len(p) < 3: return p
    a, b = np.array(p[0]), np.array(p[-1]); q = np.array(p[1:-1]); L = np.hypot(*(b - a))
    d = np.abs((b[0] - a[0]) * (a[1] - q[:, 1]) - (a[0] - q[:, 0]) * (b[1] - a[1])) / L if L > 1e-9 else np.hypot(*(q - a).T)
    if far: d = d / (1 + far * np.hypot(q[:, 0], q[:, 1]) / 1000)
    k = int(d.argmax())
    return [p[0], p[-1]] if d[k] <= tol else dp(p[:k + 2], tol, far)[:-1] + dp(p[k + 1:], tol, far)
sys.setrecursionlimit(20000)

CLS = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 2, 'pedestrian': 4, 'steps': 4}
def streets(files, bbox, origin, tol, drop, outer=None):
    """streets as chains between junctions; coordinates in units of 2 m from the origin"""
    ox, oy = world(*origin); nodes, ways = {}, {}
    for f in files:
        for e in json.load(open(f, encoding='utf8'))['elements']:
            if e['type'] == 'node': nodes[e['id']] = (e['lat'], e['lon'])
            elif e['type'] == 'way': ways[e['id']] = e
    xy = {}
    def P(n):
        if n not in xy: x, y = world(*nodes[n]); xy[n] = ((x - ox) * 1000, (y - oy) * 1000)
        return xy[n]
    s, w, n, e = bbox; inn = lambda i: i in nodes and s <= nodes[i][0] <= n and w <= nodes[i][1] <= e
    so, wo, no, eo = outer or bbox; out_ = lambda i: i in nodes and so <= nodes[i][0] <= no and wo <= nodes[i][1] <= eo
    adj = collections.defaultdict(dict)
    for wy in ways.values():
        t = wy['tags']
        if t.get('tunnel') == 'yes' or t.get('access') in ('private', 'no'): continue
        c = CLS.get(t['highway'].replace('_link', ''), 3); nd = wy['nodes']; ok = out_ if c < 3 else inn
        for a, b in zip(nd, nd[1:]):
            if a != b and ok(a) and ok(b): adj[a][b] = min(c, adj[a].get(b, 9)); adj[b][a] = adj[a][b]
    # keep components longer than 1.5 km
    seen, keep = set(), set()
    for st in list(adj):
        if st in seen: continue
        comp, q = [], [st]; seen.add(st)
        while q:
            u = q.pop(); comp.append(u)
            for v in adj[u]:
                if v not in seen: seen.add(v); q.append(v)
        if sum(math.dist(P(u), P(v)) for u in comp for v in adj[u]) / 2 > 1500: keep.update(comp)
    key = {a for a in keep if len(adj[a]) != 2 or len(set(adj[a].values())) > 1}
    done, ch = set(), []
    for a in key:
        for b in adj[a]:
            if (a, b) in done: continue
            path = [a, b]
            while path[-1] not in key and path[-1] != a:
                nx = [v for v in adj[path[-1]] if v != path[-2]]
                if not nx: break
                path.append(nx[0])
            done.add((path[0], path[1])); done.add((path[-1], path[-2]))
            pts = [P(i) for i in path]; ln = sum(math.dist(p, q) for p, q in zip(pts, pts[1:])); c = adj[a][b]
            dead = len(adj[path[0]]) == 1 or len(adj[path[-1]]) == 1
            lim = drop if inn(path[0]) and inn(path[-1]) else 260
            if (path[0] == path[-1] and ln < 60) or (dead and ln < lim): continue
            ch.append((path[0], path[-1], c, dp(pts, tol, .35)))
    ids = sorted({i for c in ch for i in c[:2]}, key=lambda i: hil(int(P(i)[0]) + 16384, int(P(i)[1]) + 16384)); ix = {n: k for k, n in enumerate(ids)}
    q = lambda v: int(round(v / 2)); N = [(q(P(i)[0]), q(P(i)[1])) for i in ids]
    rows = []
    for a, b, c, g in ch:
        a, b = ix[a], ix[b]; g = [(q(x), q(y)) for x, y in g[1:-1]]
        if a > b: a, b, g = b, a, g[::-1]
        rows.append((a, b, c, g))
    rows.sort(key=lambda r: (r[0], r[1]))
    nn, px, py = [], 0, 0
    for x, y in N: nn += [x - px, y - py]; px, py = x, y
    F, pu = [], 0
    for a, b, c, g in rows:
        F += [a - pu, b - a, c, len(g)]; pu = a; x, y = N[a]
        for gx, gy in g: F += [gx - x, gy - y]; x, y = gx, gy
    seg = sum(len(r[3]) + 1 for r in rows)
    print('  junctions', len(N), 'streets', len(rows), 'segments', seg, 'km', round(sum(LineString(r[3]).length for r in ch) / 1000))
    return nn, F
def hil(x, y, n=1 << 15):
    x, y = max(0, min(n - 1, x)), max(0, min(n - 1, y)); r = 0; s = n // 2
    while s:
        rx, ry = int((x & s) > 0), int((y & s) > 0); r += s * s * ((3 * rx) ^ ry)
        if ry == 0:
            if rx: x, y = s - 1 - (x & (s - 1)), s - 1 - (y & (s - 1))
            else: x, y = x & (s - 1), y & (s - 1)
            x, y = y, x
        else: x, y = x & (s - 1), y & (s - 1)
        s //= 2
    return r

def land(file, origin, box_, tol, far, small):
    """closed rings of the land inside a box (metres from the origin); water lies on the right of an OSM coastline"""
    ox, oy = world(*origin); L = []
    for e in json.load(open(file, encoding='utf8'))['elements']:
        if e['type'] == 'way' and 'geometry' in e and len(e['geometry']) > 1:
            L.append(LineString([((lambda p: ((p[0] - ox) * 1000, (p[1] - oy) * 1000))(world(g['lat'], g['lon']))) for g in e['geometry']]))
    m = linemerge(L) if len(L) > 1 else L[0]; g = list(m.geoms) if hasattr(m, 'geoms') else [m]
    g = [LineString(dp([tuple(t) for t in l.coords], tol, far)) for l in g if l.length > small]
    b = box(*box_); polys = list(polygonize(unary_union([*g, b.exterior])))
    A = np.concatenate([np.array(l.coords)[:-1] for l in g]); B = np.concatenate([np.array(l.coords)[1:] for l in g]); D = B - A; LL = (D ** 2).sum(1) + 1e-9
    def sea(poly):
        v = 0
        for t in np.linspace(0, 1, 240):
            q = poly.exterior.interpolate(t, normalized=True); q = np.array([q.x, q.y])
            f = np.clip(((q - A) * D).sum(1) / LL, 0, 1); c = A + D * f[:, None]; d = ((c - q) ** 2).sum(1); k = int(d.argmin())
            if d[k] > 4: continue
            n = np.array([-D[k][1], D[k][0]]) / math.sqrt(LL[k]); mid = A[k] + D[k] * .5
            v += int(poly.contains(Point(mid - n * .8))) - int(poly.contains(Point(mid + n * .8)))
        return v > 0
    kinds = [(p, sea(p)) for p in polys]; ld = unary_union([p for p, s_ in kinds if not s_ and p.intersects(b)]).intersection(b)
    rings = []
    for p in (ld.geoms if hasattr(ld, 'geoms') else [ld]):
        if p.geom_type != 'Polygon' or p.area < 4000: continue
        rings += [p.exterior] + [h for h in p.interiors if Polygon(h).area > 6000]
    o = []
    for r in rings:
        l, x, y = [], 0, 0
        for a, b2 in list(r.coords)[:-1]:
            a, b2 = int(round(a / 2)), int(round(b2 / 2))
            if not l or (a, b2) != (x, y): l += [a - x, b2 - y]; x, y = a, b2
        o.append(l)
    print('  land rings', len(o), 'points', sum(len(l) // 2 for l in o), 'land share', round(ld.area / b.area, 2), 'polygons', len(polys), 'sea', sum(k for _, k in kinds))
    return {'box': [round(v / 2) for v in box_], 'rings': o}

def coded(G, unit, sea_at=.8):
    q = [int(round(v / unit)) if v is not None and v > sea_at else 0 for v in G]; o, p = [], 0
    for v in q: o.append(v - p); p = v
    return o

def grid(h, origin, x0, x1, y0, y1, step):
    """heights on a regular grid of the city frame (metres); water is -1"""
    ox, oy = world(*origin); G = []
    for j in range(int((y1 - y0) / step) + 1):
        for i in range(int((x1 - x0) / step) + 1):
            la, lo = inv(ox + (x0 + i * step) / 1000, oy + (y0 + j * step) / 1000); G.append(h(la, lo))
    return int((x1 - x0) / step) + 1, int((y1 - y0) / step) + 1, G

out = {}
# ---------------------------------------------------------------- Naples
NO = (40.8453, 14.2567)   # where the work happens: via Rodinò, the university
print('Naples'); nn, F = streets(sorted(glob.glob(NAP + '/tile*.json')) + sorted(glob.glob(VES + '/tile*.json')), (40.800, 14.150, 40.890, 14.330), NO, 5, 45, (40.60, 14.02, 40.93, 14.56))
ld = land(GEO + '/gulf/coast.json', NO, (-30000, -36600, 30000, 9500), 7, .22, 250)
h = tiles(GEO + '/elev'); grids = []
def add(x0, x1, y0, y1, st, unit, h=h):
    W, H, G = grid(h, NO, x0, x1, y0, y1, st); z = coded(G, unit); grids.append({'x': x0, 'y': y0, 'step': st, 'w': W, 'h': H, 'unit': unit, 'z': z})
    print('  heights', W, H, 'max', max(v for v in G if v is not None), 'missing', sum(v is None for v in G), 'kB', len(gzip.compress(json.dumps(z).encode(), 9)) // 1024)
add(7600, 21600, -9600, 4400, 100, 4)      # Vesuvius
add(-13000, 7600, -5000, 9000, 200, 5)     # the hills of the city and the Phlegraean Fields
add(-7000, 30000, -36600, -11000, 400, 10) # Capri and the Sorrento peninsula
add(-22800, -20000, -16000, -8000, 400, 10) # Procida and the east of Ischia
far = tiles(GEO + '/elev10', 10)
add(21600, 60000, -11000, 45400, 800, 15, far)  # the mountains behind the city
add(-9600, 21600, 10200, 45400, 800, 15, far)
out['naples'] = {'at': NO, 'nodes': nn, 'streets': F, 'land': ld, 'grids': grids}
# ---------------------------------------------------------------- Cádiz
CO = (36.5297, -6.2920)   # the old town
print('Cádiz'); nn, F = streets(sorted(glob.glob(CAD + '/tile*.json')), (36.44, -6.33, 36.560, -6.14), CO, 5, 45)
out['cadiz'] = {'at': CO, 'nodes': nn, 'streets': F, 'land': land(CAD + '/coast.json', CO, (-5800, -12500, 16500, 13500), 7, .22, 150)}
# ---------------------------------------------------------------- town lights, coastlines
rows = [l.split('\t') for l in zipfile.ZipFile(GEO + '/cities/cities5000.zip').read('cities5000.txt').decode('utf8').split('\n') if l]
T = [(float(r[4]), float(r[5]), int(r[14])) for r in rows if r[7] != 'PPLX']; T = [t for t in T if -13 <= t[1] <= 33 and 32.5 <= t[0] <= 61 and t[2] >= (5000 if t[0] < 47 and t[1] < 22 else 9000)]
T = sorted(((round((lo + 13) * 50), round((la - 32) * 50), min(9, max(0, int(round((math.log10(p) - 3.7) * 2.6))))) for la, lo, p in T), key=lambda t: hil(t[0] * 8, t[1] * 8))
o, x, y = [], 0, 0
for a, b2, c in T: o += [a - x, b2 - y, c]; x, y = a, b2
out['towns'] = {'from': [-13, 32], 'per': 50, 'd': o}; print('towns', len(T))
top = json.load(open(GEO + '/ne/package/land-10m.json')); sc, tr = top['transform']['scale'], top['transform']['translate']
arcs = []
for a in top['arcs']:
    x = y = 0; q = []
    for dx, dy in a: x += dx; y += dy; q.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
    arcs.append(q)
view = box(-14, 28, 36, 63); rings = []
def ring(ids):
    r = []
    for i in ids: q = arcs[i] if i >= 0 else arcs[~i][::-1]; r += q if not r else q[1:]
    return r
from shapely.validation import make_valid
polys = []
for geo in top['objects']['land']['geometries']:
    for P_ in (geo['arcs'] if geo['type'] == 'MultiPolygon' else [geo['arcs']]):
        ext = ring(P_[0])
        if max(p[0] for p in ext) < -14 or min(p[0] for p in ext) > 36 or max(p[1] for p in ext) < 28 or min(p[1] for p in ext) > 63: continue
        p = make_valid(Polygon(ext, [ring(h) for h in P_[1:]])).intersection(view); polys += [g for g in (p.geoms if hasattr(p, 'geoms') else [p]) if g.geom_type == 'Polygon' and g.area > .003]
for p in polys:
    for r in [p.exterior, *p.interiors]:
        c = list(r.coords); k = max(range(len(c)), key=lambda i: math.dist(c[0], c[i])); q = dp(c[:k + 1], .011)[:-1] + dp(c[k:], .011); l, x, y = [], 0, 0
        for lo, la in q[:-1]:
            a, b2 = round((lo + 14) * 200), round((la - 28) * 200)
            if not l or (a, b2) != (x, y): l += [a - x, b2 - y]; x, y = a, b2
        if len(l) > 6: rings.append(l)
out['europe'] = {'from': [-14, 28], 'per': 200, 'size': [10000, 7000], 'rings': rings}; print('Europe rings', len(rings), sum(len(l) // 2 for l in rings))
s = json.dumps(out, separators=(',', ':')); open(OUT, 'w').write(s)
def size(o): b = json.dumps(o, separators=(',', ':')).encode(); return f'{len(b) // 1024}/{len(gzip.compress(b, 9)) // 1024}'
for k, v in out.items(): print(k, size(v), 'KiB raw/gzip', {a: size(b) for a, b in v.items()} if k in ('naples', 'cadiz') else '')
print('total', size(out), 'KiB')
