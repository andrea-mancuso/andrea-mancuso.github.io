// From the mathematics to the picture: where the solid of solve.js stands in space.
//
// The value c.x is the height: the better a solution, the higher its dot, and the best corner is the top of the solid.
// The point (0, 0, 0) is the tip it stands on. The other two directions may be stretched and slanted freely (straight lines
// stay straight, faces stay flat, the dots stay a regular lattice), so they are chosen to give every problem a round,
// balanced solid: the middle of its dots is above the tip and its widest part has always the same width.

import { dot, cross, neg, hypot, max, sqrt, AXES } from './solve.js';

export const unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
const RADIUS = 0.66; // half of the largest width, when the height (the first bound) is 1

/** The place of a problem in space (j is the decision that will be predicted): map(x) is the point of the picture for the decisions x, plane(face) the face there: n (normal, outwards), d; a face with the right-hand side b' is at b' / l. */
export function place(p, { V, s }, dots, j) {
  // Two directions x -> A.x and x -> B.x that are zero above the tip, where the middle m of the dots must be.
  const m = AXES.map((_, i) => dots.reduce((t, x) => t + x[i], 0)); let A = cross(m, AXES[0]), B = cross(m, AXES[1]);
  // Stretch and mix them until the corners are spread in the same way in all horizontal directions.
  const sum = (P, Q) => V.reduce((t, { x }) => t + dot(P, x) * dot(Q, x), 0), scale = (P, k) => P.map((v) => v * k);
  A = scale(A, 1 / sqrt(sum(A, A))); const k = sum(A, B); B = B.map((v, i) => v - k * A[i]); B = scale(B, 1 / sqrt(sum(B, B)));
  const R = RADIUS / max(...V.map(({ x }) => hypot(dot(A, x), dot(B, x)))), M = [scale(A, R), scale(p.c, 1 / s.z), scale(B, R)], D = dot(M[0], cross(M[1], M[2])), I = M.map((_, i) => scale(cross(M[(i + 1) % 3], M[(i + 2) % 3]), 1 / D)); // I: the inverse, for the normals
  // Of the two mirror images, take the one where the slices of decision j are seen from their large side when its axis is on the right.
  if (M[0][j] * I[2][j] < M[2][j] * I[0][j]) { M[2] = neg(M[2]); I[2] = neg(I[2]); }
  return { map: (x) => M.map((r) => dot(r, x)), plane: (f) => { const n = I.map((r) => dot(r, f.a)), l = hypot(...n); return { n: scale(n, 1 / l), d: f.b / l, l }; } };
}
