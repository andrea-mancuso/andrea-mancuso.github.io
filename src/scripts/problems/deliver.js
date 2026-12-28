// The best plan for a truck and its drone on the real streets, and where the two are at every moment. Used by the opening of the home page, by its card, and by the
// truck and drone and the machine learning windows. The rule of the pictures: the drone leaves from the roof of the truck and comes back to it, never anywhere else.
import { dijkstra, pathTo, canDrive, solveTsp, solveTruckDrone } from '../city/engine.js';
import { ROUNDS } from './rounds.js';
import { measure, along, dice, clamp, mix, ease } from '../hero/map.js';

export const TRUCK = 22000 / 60, FLY = 1.6, BATTERY = 25, STOP = 1.5, LAUNCH = 1; // metres per minute (22 km/h); the drone: 35 km/h, minutes in the air; minutes for each parcel, and to launch and recover the drone
const roads = (g) => (g.drive ||= (() => { const c = Float32Array.from(g.L, (l, e) => (canDrive(g.C[e]) ? l : Infinity)), car = new Uint8Array(g.n); for (let e = 0; e < g.m; e++) if (c[e] < Infinity) car[g.U[e]] = car[g.V[e]] = 1; return { cost: (e) => c[e], car }; })());

/** Distances between the junctions P (P[0]: the depot), by road and by air, with the time of the stops already inside. */
export function tables(g, P) {
  const { cost } = roads(g), trees = P.map((u) => dijkstra(g, [[u, 0]], cost));
  return { trees, D: trees.map((T) => P.map((u, j) => T.D[u] + (j ? STOP * TRUCK : 0))), F: P.map((a) => P.map((b) => Math.hypot(g.X[a] - g.X[b], g.Y[a] - g.Y[b]) + LAUNCH * TRUCK * FLY / 2)) };
}
/** The best plan, minute by minute: truck (legs along the streets), drone (flights), by (who serves each parcel), when, total; and the best round for a truck alone. */
export function makePlan(g, P, only) {
  const { trees, D, F } = tables(g, P), n = P.length, memo = {};
  const line = (i, j) => (memo[i * 16 + j] ||= (() => { const p = [[g.X[P[i]], g.Y[P[i]]]]; for (const [e, fwd] of pathTo(g, trees[i], P[j])) { const a = g.PO[e], b = g.PO[e + 1] - 1; for (let k = 1; k <= b - a; k++) { const q = fwd ? a + k : b - k; p.push([g.PX[q], g.PY[q]]); } } return { pts: p, cum: measure(p) }; })());
  const one = solveTsp(D), best = solveTruckDrone(D, F, FLY, BATTERY * TRUCK, only), out = { P, D, F, total: best.time / TRUCK, alone: one.len / TRUCK, truck: [], drone: [], by: Array(n).fill('truck'), when: Array(n).fill(0), solo: [], soloWhen: Array(n).fill(0) }; let c = 0;
  for (const { i, k, j } of best.ops) {
    const way = best.stops.slice(i, j + 1).filter((_, q) => q + i !== k); let s = c;
    for (let q = 1; q < way.length; q++) { const d = D[way[q - 1]][way[q]] / TRUCK, go = d - (way[q] ? STOP : 0); out.truck.push({ a: s, b: s + go, ...line(way[q - 1], way[q]), to: way[q] }); s += d; if (way[q]) out.when[way[q]] = s - STOP / 2; }
    let e = s; if (k > 0) { const [a, b, h] = [best.stops[i], best.stops[k], best.stops[j]], z = c + (F[a][b] + F[b][h]) / FLY / TRUCK;
      // The truck is at the meeting point at `come`. A drone that would be there before flies more slowly and lands when the truck arrives; if it is the last, the truck waits for it.
      const come = s - (h ? STOP : 0), land = Math.max(z, come), m = c + F[a][b] / FLY / TRUCK * (land - c) / (z - c); out.drone.push({ a: c, m, b: land, from: P[a], to: P[b], home: P[h], n: b }); out.by[b] = 'drone'; out.when[b] = m; e = Math.max(e, z); } c = e;
  }
  out.end = c; let s = 0; one.tour.forEach((i, q) => { const j = one.tour[(q + 1) % n], d = D[i][j] / TRUCK; out.solo.push({ a: s, b: s + d - (j ? STOP : 0), ...line(i, j), to: j }); s += d; if (j) out.soloWhen[j] = s - STOP / 2; });
  return out;
}
/** Junctions for the depot and n parcels. ok(x, y, gap): is there room on the screen? It returns null if there are too few. */
export function choose(g, cam, n, gap, ok, seed) {
  const u = dice(seed * 7919 + 5), { car, cost } = roads(g), l = []; for (let i = 0; i < g.n; i++) if (car[i]) { const [x, y] = cam.at(g.X[i], g.Y[i]); if (ok(x, y)) l.push([i, x, y]); }
  if (l.length < 25) return null; const start = l[Math.floor(u() * l.length)], T = dijkstra(g, [[start[0], 0]], cost), got = [start]; const back = (i) => dijkstra(g, [[i, 0]], cost).D[start[0]] < Infinity;
  for (let k = 0; k < 1500 && got.length <= n; k++) { const c = l[Math.floor(u() * l.length)]; if (T.D[c[0]] < Infinity && got.every((o) => Math.hypot(o[1] - c[1], o[2] - c[2]) > gap) && back(c[0])) got.push(c); }
  return got.length > n ? got.map((c) => c[0]) : null;
}
/** The nearest junction to a point of the screen that a truck can reach. */
export function nearest(g, cam, x, y, P, max = 46) { const { car, cost } = roads(g), T = dijkstra(g, [[P[0], 0]], cost); let b = -1, d = max; for (let i = 0; i < g.n; i++) if (car[i] && T.D[i] < Infinity && !P.includes(i)) { const q = cam.at(g.X[i], g.Y[i]), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) { d = e; b = i; } } return b; }
/** The path of a flight between two points [x, y, z], in metres: 27 points. */
const arc = (a, b, high, n = 26) => { const h = high(Math.hypot(b[0] - a[0], b[1] - a[1])); return Array.from({ length: n + 1 }, (_, i) => { const e = i / n; return [mix(a[0], b[0], e), mix(a[1], b[1], e), mix(a[2], b[2], e) + 4 * h * e * (1 - e)]; }); };
export const flight = (g, a, b, k = 1) => arc([g.X[a], g.Y[a], 0], [g.X[b], g.Y[b], 0], (l) => (45 + 0.11 * l) * k);
/** Where the truck is at minute t of its legs. The direction is that of a van some metres long, so that it turns the corners instead of jumping. */
export function truckAt(legs, t) {
  let l = legs[0]; for (const q of legs) if (t >= q.a) l = q; else break; const L = l.cum[l.cum.length - 1], s = clamp((t - l.a) / (l.b - l.a || 1)) * L, q = along(l.pts, l.cum, s), a = along(l.pts, l.cum, Math.max(0, s - 11)), b = along(l.pts, l.cum, Math.min(L, s + 11));
  return { ...q, l, s, dir: Math.hypot(b.x - a.x, b.y - a.y) > 3 ? Math.atan2(b.y - a.y, b.x - a.x) : q.dir };
}
/** Gives every flight its two arcs: from the roof of the truck to the parcel, and from there to the roof of the truck where they meet. roof and back: where the drone stands on the truck, metres above the ground and behind the centre. */
export function wings(g, plan, { roof, back = 0, high = (l) => 45 + 0.11 * l }) {
  const deck = (t) => { const q = truckAt(plan.truck, t); return [q.x - Math.cos(q.dir) * back, q.y - Math.sin(q.dir) * back, roof]; }; plan.deck = deck;
  for (const d of plan.drone) { const p = [g.X[d.to], g.Y[d.to], roof * 0.5]; d.out = arc(deck(d.a), p, high); d.in = arc(p, deck(d.b - 1e-7), high); } return plan;
}
const gone = (d, t) => { const go = t < d.m, e = clamp(go ? (t - d.a) / (d.m - d.a || 1) : (t - d.m) / (d.b - d.m || 1)); return { go, e: mix(e, ease(e), 0.6), c: go ? d.out : d.in }; }, on = (c, e) => { const k = e * (c.length - 1), i = Math.min(c.length - 2, Math.floor(k)); return c[i].map((x, n) => mix(x, c[i + 1][n], k - i)); };
/** Where the drone is at minute t: on the truck, or on one of its arcs. */
export function droneAt(plan, t) {
  const d = plan.drone.find((o) => t >= o.a && t < o.b); if (!d) { const [x, y, z] = plan.deck(t); return { x, y, z, aboard: true, load: false, dir: truckAt(plan.truck, t).dir }; }
  const { go, e, c } = gone(d, t), [x, y, z] = on(c, e), n = c.length - 1; return { x, y, z, aboard: false, load: go, dir: Math.atan2(c[n][1] - c[0][1], c[n][0] - c[0][0]), d };
}
/** The part of a flight already done at minute t: one or two lines. */
export function trail(d, t) { if (t <= d.a) return []; if (t >= d.b) return [d.out, d.in]; const { go, e, c } = gone(d, t), k = Math.floor(e * (c.length - 1)), part = [...c.slice(0, k + 1), on(c, e)]; return go ? [part] : [d.out, part]; }
/** How confused the picture of a plan is, 0 = clear: streets driven twice, long ways round, parcels that the truck passes by without serving them, flights that cross, long waits. All the plans are the best for their parcels: this only chooses parcels whose plan is easy to read. */
export function mess(g, plan) {
  const seen = new Set(), near = 0.05 * Math.max(...plan.P.map((u) => Math.hypot(g.X[u] - g.X[plan.P[0]], g.Y[u] - g.Y[plan.P[0]]))) + 25; let all = 0, twice = 0, pass = 0, wait = 0, cross = 0, round = 0;
  for (const l of plan.truck) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], k = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? a + ' ' + b : b + ' ' + a, d = Math.hypot(a[0] - b[0], a[1] - b[1]); all += d; if (seen.has(k)) twice += d; else seen.add(k); }
  plan.P.forEach((u, i) => { if (i && plan.truck.some((l) => l.to !== i && plan.truck[plan.truck.indexOf(l) - 1]?.to !== i && l.pts.some(([x, y]) => Math.hypot(x - g.X[u], y - g.Y[u]) < near))) pass++; });
  const S = plan.drone.flatMap((d) => [[d.from, d.to], [d.to, d.home]]), side = (a, b, c) => Math.sign((g.X[b] - g.X[a]) * (g.Y[c] - g.Y[a]) - (g.Y[b] - g.Y[a]) * (g.X[c] - g.X[a]));
  S.forEach(([a, b], i) => S.slice(i + 1).forEach(([c, d]) => { if (new Set([a, b, c, d]).size === 4 && side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) cross++; }));
  plan.truck.forEach((l, i) => { const n = plan.truck[i + 1]; round += Math.max(0, l.cum[l.cum.length - 1] / (Math.hypot(l.pts[l.pts.length - 1][0] - l.pts[0][0], l.pts[l.pts.length - 1][1] - l.pts[0][1]) + 60) - 1.45); wait += Math.max(0, (n ? n.a : plan.end) - l.b - (l.to ? STOP : 0)); });
  return 5 * twice / all + pass + cross + round + 3 * wait / plan.end;
}
/** How much of the time truck or drone are hidden behind a round picture, from 0 to 1. */
export function hidden(plan, cam, { x, y, r }) { let n = 0; const N = 90, under = (p) => { const q = cam.at(p.x, p.y, p.z || 0); return Math.hypot(q[0] - x, q[1] - y) < r; }; for (let i = 0; i <= N; i++) { const t = plan.end * i / N; if (under(truckAt(plan.truck, t)) || under(droneAt(plan, t))) n++; } return n / (N + 1); }
/** The clearest plan among some choices of parcels. draw(k) gives the k-th choice, or null; it stops at the first one that is clear enough. */
export function clearest(g, draw, tries, good) { let best = null, m = Infinity; for (let k = 0; k < tries; k++) { const P = draw(k); if (!P) continue; const plan = makePlan(g, P); if (best && !good(plan)) continue; const q = mess(g, plan) + (good(plan) ? 0 : 9); if (q < m) { m = q; best = plan; } if (m < 0.55) break; } return best; }
/** The rounds chosen beforehand (scripts/pick-rounds.mjs) that have room in this picture: every stop where ok(x, y) says so, and not nearer than gap pixels to another. Those that fill it best come first. */
export function fits(g, cam, ok, gap, least = 4) {
  return ROUNDS.filter((P) => P.length > least).map((P) => { const q = P.map((i) => cam.at(g.X[i], g.Y[i])), x = q.map((o) => o[0]), y = q.map((o) => o[1]); let near = Infinity; q.forEach((a, i) => q.slice(i + 1).forEach((b) => { near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1])); })); return { P, near, in: q.every((o) => ok(o[0], o[1])), area: (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)) }; }).filter((o) => o.in && o.near > gap).sort((a, b) => b.area - a.area).map((o) => o.P);
}
