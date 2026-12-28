"""makes the two reliefs of the problem windows, and the data that go on them:

    public/images/problems/sierra.webp, sierra-day.webp, public/data/sierra.json         covering tour: Sierra de Grazalema
    public/images/problems/campania.webp, campania-day.webp, public/data/campania.json   blood supply chain: Campania

Each picture has two versions: night for the blue theme, day (-day) for the light one.

    python scripts/build-reliefs.py <folder with sierra.npy, camp.npy> <folder with the answers of Overpass>

Heights: Terrain Tiles. Roads, villages, borders: OpenStreetMap (ODbL). Needs numpy, scipy, Pillow, Shapely.
The picture is seen from the south, from above, without perspective: a point (x east, y north, z up, in km) is at x * K, -(y * SIN + z * COS * HIGH) * K
from the point (0, 0), which is at px, py in the picture. The scenes use the same rule (src/scripts/problems/relief.js), so everything stays in its place.
"""
import heapq, json, math, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DEM, OSM = sys.argv[1:3]
TILT = math.radians(50); SIN, COS = math.sin(TILT), math.cos(TILT)


def relief(name, H, s, w, n, e, K, high, sea=False, inside=None):
    """H: heights in metres on a regular grid, north up. K: pixels for a kilometre."""
    LX, LY = 111.32 * math.cos(math.radians((s + n) / 2)), 110.574; wide, tall = (e - w) * LX, (n - s) * LY; W, R = int(wide * K), int(tall * K * 1.6)
    j, i = np.meshgrid(np.linspace(0, H.shape[1] - 1, W), np.linspace(0, H.shape[0] - 1, R)); Z = map_coordinates(H, [i, j], order=1); water = Z <= 0.5 if sea else np.zeros_like(Z, bool); Z = np.where(water, 0, Z); step = tall / R
    gy, gx = np.gradient(Z / 1000 * high * 1.25, step, wide / W); N = np.dstack([-gx, gy, np.ones_like(Z)]); N /= np.linalg.norm(N, axis=2, keepdims=True)
    sun = np.array([-0.72, -0.2, 0.52]); sun /= np.linalg.norm(sun); sky = np.array([0.35, 0.45, 0.8]); sky /= np.linalg.norm(sky); a, b = np.clip(N @ sun, 0, 1), np.clip(N @ sky, 0, 1)
    hollow = np.clip(1 + (Z - gaussian_filter(Z, 14)) / (90 if name == 'sierra' else 160), 0.55, 1.35); h = np.clip(Z / np.percentile(Z, 99.6), 0, 1)[..., None]
    dark = 0.62 if name == 'sierra' else 1; land = (np.array([17, 26, 58]) * (1 - h) + np.array([62, 76, 132]) * h) * dark; C = land * (0.5 + 0.75 * b[..., None]) * hollow[..., None] + np.array([255, 190, 132]) * (a[..., None] ** 1.35) * (0.13 + 0.34 * h) * dark
    if inside is not None: C = np.where(inside(j / H.shape[1], i / H.shape[0])[..., None], C, C * 0.42 + np.array([7, 11, 24]) * 0.5)
    if sea:
        near = np.clip(gaussian_filter((~water).astype(float), 9) * 2, 0, 1); C = np.where(water[..., None], np.array([9, 16, 40]) + near[..., None] * np.array([22, 38, 80]) * 0.8, C)
    # by day: pale paper, the sun from the west and blue shadows
    lo, hi = (np.array([199, 208, 229]), np.array([240, 242, 248])) if name == 'sierra' else (np.array([205, 213, 233]), np.array([247, 248, 251]))
    lit = np.clip(a / 0.57, 0, 1.7)[..., None]; E = (lo * (1 - h) + hi * h) * (np.array([0.7, 0.75, 0.87] if name == 'sierra' else [0.58, 0.65, 0.81]) * (1 - np.minimum(lit, 1)) + np.minimum(lit, 1)) * (0.45 + 0.55 * np.clip(hollow, 0.6, 1.12))[..., None] + np.array([26, 21, 12]) * np.clip(lit - 1, 0, 1) * (0.5 if name == 'sierra' else 1)
    if name == 'sierra': E = E * 0.62 + np.array([238, 241, 248]) * 0.38  # paler: the villages and the tour come first
    if inside is not None: E = np.where(inside(j / H.shape[1], i / H.shape[0])[..., None], E, E * 0.35 + np.array([240, 243, 249]) * 0.65)
    if sea: E = np.where(water[..., None], np.array([226, 232, 245]) - near[..., None] * np.array([34, 27, 12]), E)
    top = Z.max() / 1000 * high * COS; py = int((tall * SIN + top) * K) + 2; P, Q = (np.full((py + 4, W, 3), np.array(c, float)) for c in ((10, 16, 36), (238, 241, 248))); hor = np.full(W, P.shape[0] - 1.0); cols = np.arange(W)
    for r in range(R - 1, -1, -1):  # from the nearest row to the farthest; what is behind a mountain stays hidden
        y = tall - (r + 0.5) * step; up = py - (y * SIN + Z[r] / 1000 * high * COS) * K
        if r == R - 1: hor = np.minimum(hor, up + 1); low = int(hor.min())
        for _ in range(12):
            m = hor > up
            if not m.any(): break
            P[hor[m].astype(int), cols[m]] = C[r, m]; Q[hor[m].astype(int), cols[m]] = E[r, m]; hor[m] -= 1
    for D, day in ((P, ''), (Q, '-day')):
        file = os.path.join(ROOT, 'public/images/problems', name + day + '.webp'); im = Image.fromarray(np.clip(D[:low - 2], 0, 255).astype('uint8')); im.save(file, quality=62 if day else 74, method=6); print(name + day, im.size, os.path.getsize(file) // 1024, 'KiB')

    def at(lon, lat):
        z = float(map_coordinates(H, [[(n - lat) / (n - s) * (H.shape[0] - 1)], [(lon - w) / (e - w) * (H.shape[1] - 1)]], order=1, mode='nearest')[0]); return (lon - w) * LX, (lat - s) * LY, max(z, 0) / 1000
    return at, {'w': im.size[0], 'h': im.size[1], 'k': K, 'py': py, 'sin': round(SIN, 5), 'cos': round(COS * high, 5)}


SPEED = {'motorway': 100, 'trunk': 80, 'primary': 62, 'secondary': 55, 'tertiary': 42, 'unclassified': 28}


def network(files, keep=lambda t: True):
    """The road graph: junctions are points where two ways share a node."""
    G, pos = {}, {}
    for f in files:
        for e in json.load(open(os.path.join(OSM, f), encoding='utf8'))['elements']:
            if e['type'] != 'way' or not keep(e['tags']): continue
            v = SPEED[e['tags']['highway']]
            for a, b, p, q in zip(e['nodes'], e['nodes'][1:], e['geometry'], e['geometry'][1:]):
                pos[a], pos[b] = (p['lon'], p['lat']), (q['lon'], q['lat']); d = math.hypot((p['lon'] - q['lon']) * 111.32 * math.cos(math.radians(p['lat'])), (p['lat'] - q['lat']) * 110.574); G.setdefault(a, {})[b] = (d, v); G.setdefault(b, {})[a] = (d, v)
    return G, pos


def dijkstra(G, s, cost):
    D, P, h = {s: 0}, {}, [(0, s)]
    while h:
        d, u = heapq.heappop(h)
        if d > D[u]: continue
        for v, x in G[u].items():
            c = d + cost(x)
            if c < D.get(v, 1e18): D[v] = c; P[v] = u; heapq.heappush(h, (c, v))
    return D, P


def nearest(pos, lon, lat, G): return min(G, key=lambda q: (pos[q][0] - lon) ** 2 * 0.62 + (pos[q][1] - lat) ** 2)


def towns(G, pos, P, names, far=2.4, fast=0):
    """Inside the towns the small streets are not in the data: the middle of each town is joined to the roads that end or cross near it."""
    from scipy.spatial import cKDTree
    out, part, Q = [], {}, list(G); tree = cKDTree([(pos[q][0] * 111.32 * 0.8, pos[q][1] * 110.574) for q in Q])
    for q in [q for q in G if len(G[q]) == 1]:  # slip roads and roundabouts are not in the data either: an end is joined to what is within 250 m
        for i in tree.query_ball_point((pos[q][0] * 111.32 * 0.8, pos[q][1] * 110.574), 0.25):
            b = Q[i]; d = math.hypot((pos[q][0] - pos[b][0]) * 89, (pos[q][1] - pos[b][1]) * 110.574)
            if b != q and b not in G[q]: G[q][b] = G[b][q] = (max(d, 0.01), 40)
    kinds = lambda q: {round(v[1]) for v in G[q].values()}
    if fast:  # motorways and highways: where two of them cross there is an interchange, and every town has an exit of each kind of road
        F = [q for q in Q if max(kinds(q), default=0) >= fast]; ft = cKDTree([(pos[q][0] * 111.32 * 0.76, pos[q][1] * 110.574) for q in F]); add = [(F[a], F[b]) for a, b in ft.query_pairs(0.3) if kinds(F[a]) != kinds(F[b]) and F[b] not in G[F[a]]]
        for a, b in add: G[a][b] = G[b][a] = (0.4, 45)
    for s in G:
        if s in part: continue
        part[s] = s; todo = [s]
        while todo:
            for v in G[todo.pop()]:
                if v not in part: part[v] = s; todo.append(v)
    for x in names:
        c = (P[x]['lon'], P[x]['lat']); t = 'town ' + x; km = lambda q: math.hypot((pos[q][0] - c[0]) * 111.32 * math.cos(math.radians(c[1])), (pos[q][1] - c[1]) * 110.574); l = sorted((km(q), q) for q in G if type(q) is int and km(q) < (6.5 if fast else 4))
        ends = l[:1] + [(d, q) for d, q in l if d < far and len(G[q]) == 1]; got = set()
        for d, q in l:  # the nearest point of every piece of road that comes near
            if d < far and part[q] not in got: got.add(part[q]); ends.append((d, q))
        for d, q in l if fast else []:
            for k in kinds(q):
                if ('kind', k) not in got: got.add(('kind', k)); ends.append((d, q))
        pos[t] = c; G[t] = {}; out.append(t)
        for d, q in ends: G[t][q] = G[q][t] = (max(d, 0.05) * 1.2, 32)
    return out


def main_part(G):
    left, best = set(G), set()
    while left:
        s = [left.pop()]; c = set(s)
        while s:
            for v in G[s.pop()]:
                if v not in c: c.add(v); s.append(v)
        left -= c; best = max(best, c, key=len)
    return {u: G[u] for u in best}


def thin(pts, tol):
    from shapely.geometry import LineString
    return list(LineString([(x, y) for x, y, _ in pts]).simplify(tol).coords)


def lines(files, at, classes, box):
    out = []
    for f in files:
        for e in json.load(open(os.path.join(OSM, f), encoding='utf8'))['elements']:
            if e['tags'].get('highway') in classes and len(e['geometry']) > 1 and all(box[1] < q['lon'] < box[3] and box[0] < q['lat'] < box[2] for q in e['geometry']): out.append([e['tags']['highway'], [at(q['lon'], q['lat']) for q in e['geometry']]])
    return out


flat = lambda pts, d=3: [round(v, d) for p in pts for v in p]
if 'sierra' in sys.argv:
    BOX = (36.42, -5.76, 37.08, -4.94); H = np.load(os.path.join(DEM, 'sierra.npy')); at, view = relief('sierra', H, *BOX, 27, 1.7)
    NAMES = ['Ronda', 'Ubrique', 'Olvera', 'Prado del Rey', 'Alcalá del Valle', 'Algodonales', 'Arriate', 'El Bosque', 'Setenil de las Bodegas', 'Grazalema', 'El Gastor', 'Benaoján', 'Zahara de la Sierra', 'Torre Alháquime', 'Benaocaz', 'Montecorto', 'Villaluenga del Rosario', 'Cortes de la Frontera']
    P = {e['tags'].get('name'): e for e in json.load(open(os.path.join(OSM, 'places.json')))['elements']}; G, pos = network(['roads.json']); T = towns(G, pos, P, NAMES); G = main_part(G)
    minutes = lambda x: x[0] / x[1] * 60; E, near = {}, {}
    for t in T:  # the area of each village: a road joins two villages if its shortest way does not enter a third one
        near[t] = {q for q in G if math.hypot((pos[q][0] - pos[t][0]) * 89.2, (pos[q][1] - pos[t][1]) * 110.6) < 0.5}
    for i, s in enumerate(T):
        D, Q = dijkstra(G, s, minutes)
        for k in range(i + 1, len(T)):
            way = [T[k]]
            while way[-1] != s: way.append(Q[way[-1]])
            if any(q in near[o] for o in T if o not in (s, T[k]) for q in way): continue
            E[i, k] = (way[::-1], D[T[k]])
    # a road that is hardly shorter than going through other villages is left out
    n = len(T); M = np.full((n, n), 1e9); np.fill_diagonal(M, 0)
    for (i, k), (_, d) in E.items(): M[i, k] = M[k, i] = d
    keep = {k: v for k, v in E.items() if not any(M[k[0], m] + M[m, k[1]] < v[1] * 1.18 for m in range(n) if m not in k) and v[1] < 33}
    out = {'view': view, 'names': NAMES, 'at': [], 'roads': []}
    for t in T: out['at'].append([round(v, 3) for v in at(*pos[t])])
    for (i, k), (way, d) in keep.items():
        pts = [at(*pos[q]) for q in way]; km = sum(math.hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(pts, pts[1:])); q = thin(pts, 0.05); idx = {(round(x, 6), round(y, 6)): z for x, y, z in pts}
        out['roads'].append([i, k, round(km, 1), round(d, 1), flat([(x, y, idx[round(x, 6), round(y, 6)]) for x, y in q], 2)])
    out['back'] = [flat([(*p, dict(((round(x, 6), round(y, 6)), z) for x, y, z in l)[round(p[0], 6), round(p[1], 6)]) for p in thin(l, 0.09)], 2) for _, l in lines(['roads.json'], at, ('primary', 'secondary', 'tertiary'), BOX)]
    s = json.dumps(out, separators=(',', ':'), ensure_ascii=False); open(os.path.join(ROOT, 'public/data/sierra.json'), 'w').write(s); print(len(s) // 1024, 'KiB', len(keep), 'roads'); [print(NAMES[r[0]], '-', NAMES[r[1]], r[2], 'km', r[3], 'min') for r in out['roads']]
if 'campania' in sys.argv:
    from shapely.geometry import LineString, MultiPolygon, Point
    from shapely.ops import polygonize, unary_union
    from PIL import ImageDraw
    full = (39.93, 13.70, 41.54, 15.87); H = np.load(os.path.join(DEM, 'camp.npy')); rel = json.load(open(os.path.join(OSM, 'border.json')))['elements'][0]
    edge = unary_union(list(polygonize(unary_union([LineString([(q['lon'], q['lat']) for q in m['geometry']]) for m in rel['members'] if m.get('geometry') and m['type'] == 'way' and len(m['geometry']) > 1])))); print('Campania', edge.area, edge.bounds)
    m = Image.new('L', (H.shape[1], H.shape[0])); d = ImageDraw.Draw(m); px = lambda c: [((x - full[1]) / (full[3] - full[1]) * H.shape[1], (full[2] - y) / (full[2] - full[0]) * H.shape[0]) for x, y in c]
    for g in getattr(edge, 'geoms', [edge]): d.polygon(px(g.exterior.coords), fill=255)
    M = np.asarray(m) > 0; at, view = relief('campania', H, *full, 9.4, 4.2, sea=True, inside=lambda x, y: M[np.minimum((y * M.shape[0]).astype(int), M.shape[0] - 1), np.minimum((x * M.shape[1]).astype(int), M.shape[1] - 1)])
    NAMES = ['Napoli', 'Salerno', 'Caserta', 'Benevento', 'Avellino', 'Nola', 'Nocera Inferiore', 'Vallo della Lucania', 'Castellammare di Stabia', 'Pozzuoli', 'Aversa', 'Giugliano in Campania', 'Battipaglia', 'Sapri', 'Sala Consilina', 'Ariano Irpino', 'Sorrento', 'Torre del Greco', 'Sessa Aurunca', 'Agropoli', 'Mondragone', 'Capua', 'Montesarchio', 'Eboli', 'Solofra', 'Afragola', 'Marcianise', 'Teano']
    PL = {}
    for e in json.load(open(os.path.join(OSM, 'places.json')))['elements']:
        if e['tags'].get('name') not in PL: PL[e['tags'].get('name')] = e
    print('missing', [x for x in NAMES if x not in PL]); NAMES = [x for x in NAMES if x in PL]; files = [f for f in ('r1.json', 'r3.json', 'r4.json', 'r5.json')]
    G, pos = network(files); T = towns(G, pos, PL, NAMES, 6.5, 75); G = main_part(G); print('not joined', [x for x, t in zip(NAMES, T) if t not in G])
    minutes = lambda x: x[0] / x[1] * 60; near = {t: {q for q in G if math.hypot((pos[q][0] - pos[t][0]) * 84, (pos[q][1] - pos[t][1]) * 110.6) < 1.2} for t in T}; E = {}
    for i, s in enumerate(T):
        D, Q = dijkstra(G, s, minutes)
        for k in range(i + 1, len(T)):
            way = [T[k]]
            while way[-1] != s: way.append(Q[way[-1]])
            E[i, k] = (way[::-1], D[T[k]])
    n = len(T); M = np.zeros((n, n))
    for (i, k), (_, d) in E.items(): M[i, k] = M[k, i] = d
    keep = {k: v for k, v in E.items() if not any(M[k[0], m] + M[m, k[1]] < v[1] * 1.13 for m in range(n) if m not in k)}
    pop = [int(''.join(c for c in PL[x]['tags'].get('population', '8000') if c.isdigit()) or 8000) for x in NAMES]
    out = {'view': view, 'names': NAMES, 'people': pop, 'at': [[round(v, 2) for v in at(*pos[t])] for t in T], 'roads': []}
    for (i, k), (way, d) in keep.items():
        pts = [at(*pos[q]) for q in way]; idx = {(round(x, 6), round(y, 6)): z for x, y, z in pts}; out['roads'].append([i, k, round(d, 1), flat([(x, y, idx[round(x, 6), round(y, 6)]) for x, y in thin(pts, 0.35)], 2)])
    s = json.dumps(out, separators=(',', ':'), ensure_ascii=False); open(os.path.join(ROOT, 'public/data/campania.json'), 'w').write(s); print(len(s) // 1024, 'KiB', len(keep), 'roads', list(zip(NAMES, pop))); [print(NAMES[r[0]], '-', NAMES[r[1]], r[2]) for r in out['roads'][:24]]
