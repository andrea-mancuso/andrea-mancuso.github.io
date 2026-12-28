// The small classifier: two numbers for each parcel, and the chance that the best plan gives it to the drone. No drawing here.
// Trained by scripts/train-drone.mjs on made-up deliveries that were solved exactly.
import { solveTsp } from '../city/engine.js';
/** For each parcel, compared with the average of the problem (1): the minutes the truck saves if it does not go there, and how far its two nearest stops are. */
export function features(D, F) { const n = D.length, whole = solveTsp(D).len, f = []; for (let i = 1; i < n; i++) { const keep = D.map((_, k) => k).filter((k) => k !== i), less = solveTsp(keep.map((a) => keep.map((b) => D[a][b]))).len, [p, q] = keep.map((k) => F[i][k]).sort((a, b) => a - b); f.push([whole - less, p + q]); } const m = [0, 1].map((k) => f.reduce((s, x) => s + x[k], 0) / f.length); return [null, ...f.map((x) => [x[0] / m[0], x[1] / m[1]])]; }
/** The parcels that are sure enough, as the solver wants them: a bit for each one. level: 0.9 means that the chance is at least 90%, for the drone or for the truck. */
export function fix(p, level) { let drone = 0, truck = 0; p.forEach((c, i) => { if (!i) return; if (c >= level) drone |= 1 << (i - 1); else if (c <= 1 - level) truck |= 1 << (i - 1); }); return { drone, truck }; }
export const terms = ([a, b]) => { const x = a - 1, y = b - 1; return [1, x, y, x * x, x * y, y * y]; };
export const chance = (w, f) => 1 / (1 + Math.exp(-terms(f).reduce((s, v, i) => s + v * w[i], 0)));
