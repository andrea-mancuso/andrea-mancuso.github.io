"""makes public/data/naples.json, the street map of the deliveries on the home page, from OpenStreetMap (ODbL: keep the credit on the map).

    python scripts/build-city.py            downloads the area again (a few minutes) and rebuilds the file
    python scripts/build-city.py <folder>   rebuilds from a folder with the files already downloaded

Needs only Python 3. Run `node scripts/test-city.mjs` afterwards to check the result.

What is in the file: junctions, streets with their shape, length class and name, coastline, pharmacies, schools and hospitals.
Coordinates are metres east and north of ORIGIN, in steps of 2 m; differences are stored instead of values, to keep it small.
Street classes: 0 main road, 1 secondary or tertiary, 2 local street, 3 pedestrian street, 4 steps, 5 motorway (drawn only),
6 dual carriageway (cars only).
"""
import collections, glob, gzip, json, math, os, re, sys, tempfile, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'data', 'naples.json')
BOX = (40.800, 14.170, 40.885, 14.320)  # south, west, north, east
SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
ROADS = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|steps|(motorway|trunk|primary|secondary|tertiary)_link'


def fetch(query, path):
    for turn in range(8):
        try:
            req = urllib.request.Request(SERVERS[turn % 2], urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'static-map-builder/1.0'})
            data = urllib.request.urlopen(req, timeout=180).read()
            json.loads(data)
            open(path, 'wb').write(data); print('  ', os.path.basename(path), len(data) // 1024, 'KiB'); return
        except Exception as e:
            print('   server busy, trying again:', e); time.sleep(10 * (turn + 1))
    sys.exit('The OpenStreetMap servers do not answer: try again later.')


def download(folder):
    s, w, n, e = BOX; tiles = 3
    for i in range(tiles):
        for j in range(tiles):
            b = (s + (n - s) * i / tiles, w + (e - w) * j / tiles, s + (n - s) * (i + 1) / tiles, w + (e - w) * (j + 1) / tiles)
            fetch('[out:json][timeout:90][bbox:%f,%f,%f,%f];way["highway"~"^(%s)$"]["area"!="yes"];out body qt;>;out skel qt;' % (*b, ROADS), os.path.join(folder, f'tile{i}{j}.json'))
    fetch('[out:json][timeout:60][bbox:%f,%f,%f,%f];way["natural"="coastline"];out geom qt;(nwr["amenity"="pharmacy"];nwr["amenity"="hospital"];nwr["amenity"="school"];);out center tags qt;' % BOX, os.path.join(folder, 'poi.json'))


if len(sys.argv) > 1:
    src = sys.argv[1]
else:
    src = tempfile.mkdtemp(); print('Downloading to', src); download(src)

LAT0, LON0 = 40.8450, 14.2450
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574

nodes, ways = {}, {}
for f in sorted(glob.glob(os.path.join(src, 'tile*.json'))):
    with open(f, encoding='utf8') as fh:
        for e in json.load(fh)['elements']:
            if e['type'] == 'node':
                nodes[e['id']] = ((e['lon'] - LON0) * KX, (e['lat'] - LAT0) * KY)
            elif e['type'] == 'way':
                ways[e['id']] = e
print('raw ways', len(ways), 'nodes', len(nodes))


def cls(h):
    h = h.replace('_link', '')
    return {'motorway': 5, 'trunk': 6, 'primary': 0, 'secondary': 1, 'tertiary': 1, 'pedestrian': 3, 'steps': 4}.get(h, 2)


adj = collections.defaultdict(dict)  # node -> {neighbour: class}
names = {}
for w in ways.values():
    t = w['tags']
    if t.get('tunnel') == 'yes' and cls(t['highway']) == 5:
        continue
    if t.get('access') in ('private', 'no'):
        continue
    c = cls(t['highway'])
    nd = [n for n in w['nodes'] if n in nodes]
    for a, b in zip(nd, nd[1:]):
        if a != b:
            adj[a][b] = min(c, adj[a].get(b, 9)); adj[b][a] = adj[a][b]
            if t.get('name'):
                names[a, b] = names[b, a] = t['name']

# Walking component (everything except motorways): keep only the largest one, so that every street is reachable.
seen, best = set(), []
for s in adj:
    if s in seen:
        continue
    comp, stack = [], [s]; seen.add(s)
    while stack:
        u = stack.pop(); comp.append(u)
        for v, c in adj[u].items():
            if c != 5 and v not in seen:
                seen.add(v); stack.append(v)
    if len(comp) > len(best):
        best = comp
keep = set(best)
print('largest walking component', len(keep), 'of', len(adj))

key = {n for n in keep if len([v for v, c in adj[n].items() if v in keep and c != 5]) != 2
       or len({c for v, c in adj[n].items() if v in keep and c != 5}) > 1}


def simplify(pts, tol):
    """Douglas-Peucker"""
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    L = math.hypot(x2 - x1, y2 - y1); k, dm = 0, -1
    for i in range(1, len(pts) - 1):
        x, y = pts[i]
        d = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / L if L > 1e-6 else math.hypot(x - x1, y - y1)
        if d > dm:
            k, dm = i, d
    return [pts[0], pts[-1]] if dm <= tol else simplify(pts[:k + 1], tol)[:-1] + simplify(pts[k:], tol)


sys.setrecursionlimit(10000)
idx, order, edges, done = {}, [], [], set()


def nid(n):
    if n not in idx:
        idx[n] = len(order); order.append(n)
    return idx[n]


def walk(a, b):
    c = adj[a][b]; path = [a, b]
    while path[-1] not in key and path[-1] != a:
        u, prev = path[-1], path[-2]
        nxt = [v for v, k in adj[u].items() if v in keep and k != 5 and v != prev]
        if not nxt:
            break
        path.append(nxt[0])
    return path, c


for a in key:
    for b, c in adj[a].items():
        if b not in keep or c == 5 or (a, b) in done:
            continue
        path, c = walk(a, b)
        done.add((path[0], path[1])); done.add((path[-1], path[-2]))
        pts = [nodes[n] for n in path]
        ln = sum(math.dist(p, q) for p, q in zip(pts, pts[1:]))
        if path[0] == path[-1] and ln < 40:
            continue
        tally = collections.Counter()
        for p, q, a1, b1 in zip(pts, pts[1:], path, path[1:]):
            tally[names.get((a1, b1), '')] += math.dist(p, q)
        named = [k for k, _ in tally.most_common() if k]
        edges.append((nid(path[0]), nid(path[-1]), c, ln, simplify(pts, 2.5), named[0] if named else ''))

# Motorways are drawn (they shape the city at night) but are not part of the walking graph.
mot = []
for w in ways.values():
    if cls(w['tags']['highway']) == 5 and w['tags'].get('tunnel') != 'yes':
        mot.append(simplify([nodes[n] for n in w['nodes'] if n in nodes], 6))

R = lambda v: int(round(v))
N = len(order)
xy = [(R(nodes[n][0]), R(nodes[n][1])) for n in order]
print('graph: nodes', N, 'edges', len(edges), 'km', round(sum(e[3] for e in edges) / 1000),
      'names', len({e[5] for e in edges}), 'unnamed edges', sum(not e[5] for e in edges), 'shape points', sum(len(e[4]) - 2 for e in edges), 'motorway lines', len(mot))
print('extent x', min(x for x, _ in xy), max(x for x, _ in xy), 'y', min(y for _, y in xy), max(y for _, y in xy))
print('edges per class', dict(sorted(collections.Counter(e[2] for e in edges).items())))

# ---- services and coastline
poi = json.load(open(os.path.join(src, 'poi.json'), encoding='utf8'))
kinds = {'pharmacy': [], 'school': [], 'hospital': []}; coast = []
seen_poi = []
for e in poi['elements']:
    nm = e.get('tags', {}).get('name', '')
    # emergency entrances and health-district offices are mapped as hospitals: leave them out
    if e.get('tags', {}).get('amenity') == 'hospital' and re.match(r'(Pronto Soccorso|Azienda Sanitaria Locale)', nm):
        continue
    if 'geometry' in e:
        coast.append([((p['lon'] - LON0) * KX, (p['lat'] - LAT0) * KY) for p in e['geometry']]); continue
    k = e.get('tags', {}).get('amenity')
    if k in kinds:
        la = e.get('lat') or e['center']['lat']; lo = e.get('lon') or e['center']['lon']
        p = (R((lo - LON0) * KX), R((la - LAT0) * KY))
        plain = re.sub(r'\W', '', nm).lower()
        if plain and any(k == k2 and plain == n2 and math.dist(p, p2) < 400 for k2, n2, p2 in seen_poi):
            continue  # the same place mapped twice (two buildings, or a building and a point)
        seen_poi.append((k, plain, p)); kinds[k].append(p)
# join coastline pieces end to end
coast = [c for c in coast if len(c) > 1]
merged = True
while merged:
    merged = False
    for i in range(len(coast)):
        for j in range(len(coast)):
            if i != j and math.dist(coast[i][-1], coast[j][0]) < 1:
                coast[i] = coast[i] + coast[j][1:]; del coast[j]; merged = True; break
        if merged:
            break
print('coast pieces', [(len(c), [R(v) for v in c[0]], [R(v) for v in c[-1]]) for c in coast])

# ---- keep what a visitor can see on some screen, plus the length of a 15-minute walk around it, and store it compactly
Q = 2
E = [(u, v, c, R(ln), [(R(x), R(y)) for x, y in g[1:-1]], nm) for u, v, c, ln, g, nm in edges]
d = {'origin': [LAT0, LON0], 'coast': [[[R(x), R(y)] for x, y in simplify(c, 3)] for c in coast], 'motorway': [[[R(x), R(y)] for x, y in g] for g in mot], 'poi': kinds}


def inside(x, y, m=1200):
    ok = False
    for rot, cx, cy, l, r, u, dn in ((62, 227, -1850, 4752, 4752, 4600, 2600), (8, 227, -1850, 2300, 2700, 5200, 1500)):
        a = math.radians(rot); X = (x - cx) * math.cos(a) + (y - cy) * math.sin(a); Y = -(x - cx) * math.sin(a) + (y - cy) * math.cos(a)
        ok |= -l - m <= X <= r + m and -dn - m <= Y <= u + m
    return ok
keep = {i for i, (x, y) in enumerate(xy) if inside(x, y)}
E = [e for e in E if e[0] in keep and e[1] in keep]
adj = collections.defaultdict(list)
for e in E: adj[e[0]].append(e[1]); adj[e[1]].append(e[0])
# largest component again after the cut (dual carriageways do not count for walking)
wadj = collections.defaultdict(list)
for e in E:
    wadj[e[0]].append(e[1]); wadj[e[1]].append(e[0])
seen = set(); best = []
for s in wadj:
    if s in seen: continue
    st = [s]; seen.add(s); comp = []
    while st:
        u = st.pop(); comp.append(u)
        for v in wadj[u]:
            if v not in seen: seen.add(v); st.append(v)
    if len(comp) > len(best): best = comp
best = set(best); E = [e for e in E if e[0] in best]
# order nodes along a Hilbert curve: neighbours get close numbers, which compresses well
def hil(x, y, n=1 << 14):
    r = 0; s = n // 2
    while s:
        rx = int((x & s) > 0); ry = int((y & s) > 0); r += s * s * ((3 * rx) ^ ry)
        if ry == 0:
            if rx: x, y = s - 1 - (x & (s - 1)), s - 1 - (y & (s - 1))
            else: x, y = x & (s - 1), y & (s - 1)
            x, y = y, x
        else: x, y = x & (s - 1), y & (s - 1)
        s //= 2
    return r
order = sorted(best, key=lambda i: hil(xy[i][0] + 8000, xy[i][1] + 8000)); idx = {n: k for k, n in enumerate(order)}
q = lambda v: int(round(v / Q))
P = [(q(xy[i][0]), q(xy[i][1])) for i in order]
N = []; px = py = 0
for x, y in P: N += [x - px, y - py]; px, py = x, y
cnt = collections.Counter(e[5] for e in E if e[5]); names = [''] + [n for n, _ in cnt.most_common()]; ni = {n: k for k, n in enumerate(names)}
rows = []
for u, v, c, ln, g, nm in E:
    a, b = idx[u], idx[v]; g = [(q(x), q(y)) for x, y in g]
    if a > b: a, b, g = b, a, g[::-1]
    rows.append((a, b, c, ln, g, ni.get(nm, 0)))
rows.sort(key=lambda r: (r[0], r[1]))
F = []; pu = 0; err = []
for a, b, c, ln, g, nm in rows:
    F += [a - pu, b - a, c, nm, len(g)]; pu = a; x, y = P[a]
    for gx, gy in g: F += [gx - x, gy - y]; x, y = gx, gy
    pts = [P[a], *g, P[b]]; L2 = sum(math.dist(p, r) for p, r in zip(pts, pts[1:])) * Q; err.append((ln, L2))
def line(l):
    o = []; x = y = 0
    for a, b in l: a, b = q(a), q(b); o += [a - x, b - y]; x, y = a, b
    return o
vis = lambda l: any(inside(x, y, 300) for x, y in l)
out = {'q': Q, 'origin': d['origin'], 'nodes': N, 'edges': F, 'names': names, 'coast': [line(c) for c in d['coast']], 'motorway': [line(l) for l in d['motorway'] if vis(l)],
       'poi': {k: line(sorted([p for p in v if inside(*p)])) for k, v in d['poi'].items()}}
s = json.dumps(out, separators=(',', ':'), ensure_ascii=False); open(OUT, 'w', encoding='utf8').write(s)
print('nodes', len(P), 'edges', len(rows), 'names', len(names), 'poi', {k: len(v) // 2 for k, v in out['poi'].items()})
print('length error', round(100 * (sum(b for _, b in err) / sum(a for a, _ in err) - 1), 2), '% ; worst short', sorted((b - a) for a, b in err)[:3], 'long', sorted((b - a) for a, b in err)[-3:])
for k in out:
    if k not in ('q', 'origin'): print(k, len(json.dumps(out[k])) // 1024, 'KiB', end='  ')
print('\ntotal', len(s.encode()) // 1024, 'KiB, gzip', len(gzip.compress(s.encode(), 9)) // 1024, 'KiB')
