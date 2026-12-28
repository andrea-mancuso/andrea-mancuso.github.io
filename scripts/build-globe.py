"""The Atlantic for the collaborations on the Contact page: coasts and city lights, in public/data/atlantic.json.

python3 scripts/build-globe.py land-50m.json cities15000.txt public/data/atlantic.json
  land-50m.json    from the npm package world-atlas 2 (Natural Earth, public domain)
  cities15000.txt  from https://download.geonames.org/export/dump/cities15000.zip (GeoNames, CC BY 4.0)
Output: { "land": [[lon, lat, dlon, dlat, ...], ...], "towns": [lon, lat, size, ...] } in steps of 0.05 degrees; every ring starts from its first point and goes on by differences.
"""
import json, math, sys

LON0, LAT0, STEP = -32, 20, 0.05  # the middle of the picture, see src/scripts/map/together.js


def far(lon, lat):  # degrees from the middle
    a, b, d = math.radians(LAT0), math.radians(lat), math.radians(lon - LON0)
    return math.degrees(math.acos(max(-1, min(1, math.sin(a) * math.sin(b) + math.cos(a) * math.cos(b) * math.cos(d)))))


def simple(p, tol):  # Douglas-Peucker, with the longitudes as wide as they are at that latitude
    keep = [False] * len(p); keep[0] = keep[-1] = True; todo = [(0, len(p) - 1)]
    while todo:
        i, j = todo.pop(); best, at = 0, None; k = math.cos(math.radians((p[i][1] + p[j][1]) / 2)); ax, ay = p[i][0] * k, p[i][1]; dx, dy = p[j][0] * k - ax, p[j][1] - ay; L = dx * dx + dy * dy
        for n in range(i + 1, j):
            x, y = p[n][0] * k - ax, p[n][1] - ay; t = max(0, min(1, (x * dx + y * dy) / L)) if L else 0; d = math.hypot(x - t * dx, y - t * dy)
            if d > best: best, at = d, n
        if best > tol: keep[at] = True; todo += [(i, at), (at, j)]
    return [q for q, k in zip(p, keep) if k]


topo = json.load(open(sys.argv[1])); (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']; arcs = []
for a in topo['arcs']:
    x = y = 0; out = []
    for dx, dy in a: x += dx; y += dy; out.append((x * sx + tx, y * sy + ty))
    arcs.append(out)
rings = []
for g in topo['objects']['land']['geometries']:
    for poly in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]):
        ring = []
        for i in poly[0]: a = arcs[i] if i >= 0 else arcs[~i][::-1]; ring += a[1:] if ring else a
        rings.append(ring)
land, points = [], 0
for r in rings:
    if min(far(*p) for p in r) > 88: continue
    area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:]))) / 2 * math.cos(math.radians(r[0][1]))
    if area < 0.12: continue
    half = len(r) // 2; s = simple(r[:half + 1], 0.09)[:-1] + simple(r[half:], 0.09); q = [(round(x / STEP), round(y / STEP)) for x, y in s]; q = [p for i, p in enumerate(q) if not i or p != q[i - 1]]
    if len(q) < 4: continue
    flat = [*q[0]]; [flat.extend((b[0] - a[0], b[1] - a[1])) for a, b in zip(q, q[1:])]; land.append(flat); points += len(q)
towns = []
for line in open(sys.argv[2], encoding='utf-8'):
    f = line.split('\t'); lat, lon, n = float(f[4]), float(f[5]), int(f[14])
    if n >= 90000 and far(lon, lat) < 72 and lat > 4: towns.append((n, lon, lat))
towns.sort(reverse=True); flat = []
for n, lon, lat in towns[:1500]: flat += [round(lon / STEP), round(lat / STEP), min(9, round(2 * math.log10(n / 30000)) + 1)]
json.dump({'land': land, 'towns': flat}, open(sys.argv[3], 'w'), separators=(',', ':')); print(len(land), 'coasts,', points, 'points,', len(flat) // 3, 'towns')
