// The mathematics of the figure "Exact methods meet machine learning". No drawing here: it runs in the browser and in Node.
//
// THE PROBLEM. Three decisions x1, x2, x3 (how many trucks, rooms, ...). Each one is a whole number from 0 to its limit u,
// a few rules a.x <= b must hold, and the value c.x should be as large as possible. All data are whole numbers.
//
// THE SOLID. Without "whole number", the points that respect the rules fill a convex solid: one face for each rule. The best
// value is then at one of its corners. A corner is where three faces meet, so vertices() tries every group of three faces and
// keeps the points that respect all the others. Everything is computed with whole numbers (a corner is X/W, with X and W
// whole), so there is no rounding error.
//
// THE CUTS. Take any whole coefficients a. On the solid a.x is at most some number M; for whole decisions a.x is a whole
// number, so it is at most M rounded down. That is a new valid rule (a Chvatal-Gomory cut): it never loses a whole-number
// solution, and nobody has to list the solutions to know it. cut() tries every a with coefficients from 0 to 5 and takes the
// one that goes deepest below the best corner. Cut after cut, the best corner becomes a whole-number solution: the optimum.

export const { abs, atan2, ceil, cos, exp, floor, hypot, max, min, PI, round, sin, sqrt } = Math;
export const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], neg = (a) => a.map((v) => -v);
const gcd = (a, b) => (b ? gcd(b, a % b) : abs(a));

// All the triples of whole numbers from 0 to 6, and among them the coefficients tried for a cut: from 0 to 5, without a common factor.
const GRID = Array.from({ length: 343 }, (_, i) => [floor(i / 49), floor(i / 7) % 7, i % 7]), NORMALS = GRID.filter((a) => max(...a) < 6 && a.reduce(gcd) === 1);

/** Seeded random numbers (mulberry32): the same seed always gives the same problem. */
const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Problem number `seed` of the family: limits u from 3 to 6, values c from 2 to 9, 4 to 6 rules { a, b } with whole coefficients up to 9. */
export function problem(seed) {
  const r = random(seed * 7919 + 13), int = (a, b) => a + floor(r() * (b - a + 1)), three = (f) => [f(), f(), f()], u = three(() => int(3, 6)), c = three(() => int(2, 9)), rows = [];
  for (let m = int(4, 6); rows.length < m;) { const a = three(() => (r() < 0.2 ? 0 : int(1, 9))); if (a.filter(Boolean).length > 1) rows.push({ a, b: round(dot(a, u) * (0.42 + 0.3 * r())) }); }
  return { u, c, rows };
}

/** The two faces of the slice where decision j has the value v. */
const slice = (j, v) => [{ a: AXES[j], b: v, kind: 2 }, { a: neg(AXES[j]), b: -v, kind: 2 }];
/** The faces of the solid: no decision is negative, each one has a limit, the rules. Later also cuts (kind 1) and slices (kind 2). */
export const faces = (p) => [...AXES.map((e) => ({ a: neg(e), b: 0 })), ...AXES.map((a, i) => ({ a, b: p.u[i] })), ...p.rows];

/** All corners of the solid { x : a.x <= b for every face }: { X, W (the point is X/W), x (the same in decimals), on: faces that pass through it }. */
export function vertices(F) {
  const out = new Map();
  F.forEach((f, i) => F.forEach((g, j) => { if (j > i) { const fg = cross(f.a, g.a); F.forEach((h, k) => { let W = k > j && dot(h.a, fg); if (!W) return;
    const gh = cross(g.a, h.a), hf = cross(h.a, f.a), s = W < 0 ? -1 : 1, X = fg.map((v, i) => s * (f.b * gh[i] + g.b * hf[i] + h.b * v)); W *= s; // Cramer's rule
    if (F.some((e) => dot(e.a, X) > e.b * W)) return;
    const d = X.reduce(gcd, W), v = X.map((t) => t / d), w = W / d; out.set(v + '/' + w, { X: v, W: w, x: v.map((t) => t / w), on: F.flatMap((e, i) => (dot(e.a, v) === e.b * w ? i : [])) });
  }); } }));
  return [...out.values()];
}

/** The best corner for the values c, with its value z. If several are equally good, a whole one comes first. (A division of whole numbers is rounded in the same way for equal fractions, so equal values are seen as equal.) */
export const best = (V, c) => V.map((v) => ({ ...v, z: dot(c, v.X) / v.W })).reduce((b, v) => (v.z > b.z || (v.z === b.z && v.W < b.W) ? v : b));

/** The deepest cut below the corner s of a solid with corners V: { a, b, top (largest a.x on the solid), depth }. fixed: a decision that is already fixed. */
export function cut(V, s, fixed) {
  let win;
  for (const a of NORMALS) if (!a[fixed]) {
    const top = max(...V.map((v) => dot(a, v.X) / v.W)), b = floor(top), len = hypot(...a), depth = (dot(a, s.X) / s.W - b) / len;
    if (depth > 1e-9 && (!win || depth > win.depth + 1e-9 || (depth > win.depth - 1e-9 && len < win.len))) win = { a, b, depth, len, top };
  }
  return win;
}

const allowed = (p, x) => x.every((v, i) => v <= p.u[i]) && p.rows.every((r) => dot(r.a, x) <= r.b);
/** Every whole-number solution: the dots inside the solid. */
export const points = (p) => GRID.filter((x) => allowed(p, x));
/** A simple way to a good solution, as solvers do: round the corner s up or down in every possible way and keep the best result that respects the rules. */
export function nearby(p, s) {
  let win; for (const x of GRID) if (x.every((v, i) => abs(v - s.x[i]) < 1) && allowed(p, x)) { const z = dot(p.c, x); if (!(win?.z >= z)) win = { x, z }; }
  return win;
}

/**
 * The whole story of one problem: a list of steps { F (faces), V (corners), s (best corner), inc (best whole-number solution so far), cut }.
 * The last step has no cut: its best corner is a whole-number solution. fix = { j, v } studies the slice where decision j has the value v.
 */
export function solve(p, fix) {
  const F = faces(p), steps = []; let inc; if (fix) F.push(...slice(fix.j, fix.v));
  for (let step; !step || step.cut;) {
    const V = vertices(F); if (!V[0] || steps[39]) return; // no solution: this never happens in the problems shown
    const s = best(V, p.c), h = nearby(p, s); if (h && !(inc?.z >= h.z)) inc = h;
    steps.push(step = { F: [...F], V, s, inc, cut: s.W > 1 && cut(V, s, fix?.j) }); if (step.cut) F.push({ ...step.cut, kind: 1 });
  }
  return steps;
}

/** The best value without whole numbers when decision j has the value v (-1 if that is impossible). */
export const bound = (p, j, v) => { const V = vertices([...faces(p), ...slice(j, v)]); return V[0] ? best(V, p.c).z : -1; };
