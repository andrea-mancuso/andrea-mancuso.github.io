"""makes public/data/buildings.json, the buildings in the centre of Naples of the pop-up scenes, from OpenStreetMap (ODbL: keep the credit).

    python scripts/build-buildings.py <folder>     the folder holds the answers of Overpass: way["building"](south,west,north,east);out geom;

Needs Shapely. What is in the file: for each building its height in metres, the number of corners, and the corners as steps of 1 m from the one
before (the first one from the first corner of the building before). Coordinates as in build-city.py: metres east and north of the origin.
Heights come from the map where it has them; elsewhere they follow the size of the building, between four and seven floors.
"""
import glob, gzip, json, math, os, sys
from shapely.geometry import Polygon
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); LAT0, LON0 = 40.8450, 14.2450; KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574
seen, out = set(), []


def number(t):
    try: return float(str(t).replace('m', '').replace(',', '.').split(';')[0])
    except ValueError: return 0


for f in sorted(glob.glob(os.path.join(sys.argv[1], 'b*.json'))):
    for e in json.load(open(f, encoding='utf8'))['elements']:
        parts = [e.get('geometry')] if e['type'] == 'way' else [m.get('geometry') for m in e.get('members', []) if m.get('role') == 'outer']
        for k, g in enumerate(parts):
            if not g or len(g) < 4 or (e['type'], e['id'], k) in seen: continue
            seen.add((e['type'], e['id'], k)); p = Polygon([((q['lon'] - LON0) * KX, (q['lat'] - LAT0) * KY) for q in g])
            if not p.is_valid: p = p.buffer(0)
            if p.geom_type != 'Polygon' or p.area < 45: continue
            p = p.simplify(1.6); c = list(p.exterior.coords)[:-1]
            if len(c) < 3: continue
            t = e.get('tags', {}); h = number(t.get('height', 0)) or number(t.get('building:levels', 0)) * 3.4 or 12 + 3.3 * min(3, math.log(max(p.area, 60) / 60) / 1.1) + (e['id'] % 7) * .7
            if t.get('building') in ('roof', 'garage', 'shed', 'kiosk'): h = 4
            if Polygon(c).exterior.is_ccw is False: c.reverse()
            out.append((round(min(max(h, 3), 90)), [(round(x), round(y)) for x, y in c]))
out.sort(key=lambda b: (round(b[1][0][1] / 60), b[1][0][0])); d, x, y = [], 0, 0
for h, c in out:
    d += [h, len(c)]
    for i, (a, b) in enumerate(c):
        d += [a - x, b - y]; x, y = a, b
    x, y = c[0]
s = json.dumps({'origin': [LAT0, LON0], 'b': d}, separators=(',', ':')); open(os.path.join(ROOT, 'public', 'data', 'buildings.json'), 'w').write(s)
X = [a for _, c in out for a, _ in c]; Y = [b for _, c in out for _, b in c]; print(len(out), 'buildings', len(s) // 1024, 'KiB', len(gzip.compress(s.encode())) // 1024, 'KiB zipped', min(X), max(X), min(Y), max(Y))
