// Views of the map and the ways from one view to another, shared by the two cities and by the map of the places.
// A view: { x, y: the point it looks at (km, see world() in scene.js), dist: how far the eye is (km), pitch (0: straight down),
// bearing (0: north up, 90: east up), sx, sy: moves the picture inside its frame, wide: the lens, if it changes }. half: tan of half the
// vertical angle of the lens.
import { zoomPath } from './scene.js';

export const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
/** A view as scene.js wants it. */
export const lens = (c) => ({ x: c.x, y: c.y, dist: c.dist, pitch: c.pitch * RAD, bearing: c.bearing * RAD, shiftX: c.sx, shiftY: c.sy });

/** Where a point of the map falls in the picture (0..1), and how far it is. ratio: width / height. */
export function onScreen(c, q, half, ratio) {
  const b = c.bearing * RAD, p = c.pitch * RAD, dx = q[0] - c.x, dy = q[1] - c.y, r = dx * Math.cos(b) - dy * Math.sin(b), f = dx * Math.sin(b) + dy * Math.cos(b), w = c.dist + f * Math.sin(p);
  return [0.5 + (r / w / half / ratio + c.sx) / 2, 0.5 - (f * Math.cos(p) / w / half + c.sy) / 2, w];
}
/** The view that shows all the points inside a rectangle of the picture (0..1). */
export function fit(points, r, base, half, ratio) {
  const c = { ...base, x: 0, y: 0, dist: 3000 }; c.x = points.reduce((s, p) => s + p[0], 0) / points.length; c.y = points.reduce((s, p) => s + p[1], 0) / points.length;
  for (let i = 0; i < 40; i++) {
    const s = points.map((p) => onScreen(c, p, half, ratio)), x0 = Math.min(...s.map((v) => v[0])), x1 = Math.max(...s.map((v) => v[0])), y0 = Math.min(...s.map((v) => v[1])), y1 = Math.max(...s.map((v) => v[1]));
    const k = Math.max((x1 - x0) / (r.r - r.l), (y1 - y0) / (r.b - r.t)); c.dist *= mix(1, k, 0.7); const px = 2 * half * c.dist, mx = (x0 + x1 - r.l - r.r) / 2, my = (y0 + y1 - r.t - r.b) / 2, b = c.bearing * RAD, e = mx * px * ratio * 0.8, n = -my * px / Math.cos(c.pitch * RAD) * 0.8;
    c.x += e * Math.cos(b) + n * Math.sin(b); c.y += -e * Math.sin(b) + n * Math.cos(b);
  }
  return c;
}
/** The way from view A to view B; S: its length. */
export function path(A, B, { rho = 1.5 } = {}) {
  const p = zoomPath([A.x, A.y, A.dist], [B.x, B.y, B.dist], rho);
  const f = (t) => { const [x, y, dist] = p(t), s = smooth(0.12, 0.88, t), c = { x, y, dist }; for (const k in A) if (!(k in c)) c[k] = mix(A[k], B[k], s); return c; };
  f.S = p.S; return f;
}

/** From 0 to 1 at a steady speed, with a soft start and a soft stop. a: the share of each of them. */
export const glide = (t, a = 0.3) => { t = clamp(t); const up = (x) => a * (x * x * x - x * x * x * x / 2); return (t < a ? up(t / a) : t > 1 - a ? 1 - a - up((1 - t) / a) : t - a / 2) / (1 - a); };
/** What is left of an old movement while a new one takes over: a place (p) and a speed (v, per second) that fade away in T seconds. */
export const fade = (p, v, t, T) => { const s = clamp(t / T), r = 1 - s; return p * (1 - ease(s)) + v * T * s * r * r * r * (1 + 3 * s); };
/** One single move over a distance L (km), from the height w0 to the height w1: up, along and down again, never faster on the screen than it needs
 *  (van Wijk and Nuij's path), and slower at the top, where there is something to see. peak: how high, for a long way. toPeak: ends up there.
 *  way(q), q from 0 to 1: [share of the distance, height, z: below 0 on the way up, above 0 on the way down]. way.E: how much work it is, for its time. */
export function journey(w0, w1, L, { peak, toPeak = false, calm = 2.5 } = {}) {
  if (L < 1e-3) { const way = (q) => [q, w0 * (w1 / w0) ** q, 0]; way.E = Math.abs(Math.log(w1 / w0)); return way; }
  const r2 = peak ? 2 * peak / L : 1.6, R = r2 * r2 * L * L, z0 = -Math.asinh((w1 * w1 - w0 * w0 + R) / (2 * w0 * r2 * L)), z1 = toPeak ? 2.6 : -Math.asinh((w1 * w1 - w0 * w0 - R) / (2 * w1 * r2 * L)), top = w0 * Math.cosh(z0);
  const c = peak ? calm : 0, work = (z) => z + c * 1.2 * Math.tanh(z / 1.2), e0 = work(z0), e1 = work(z1), a = Math.tanh(z0), b = Math.tanh(z1);
  const way = (q) => { const e = mix(e0, e1, clamp(q)); let lo = z0, hi = z1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; work(m) < e ? lo = m : hi = m; } let z = (lo + hi) / 2; for (let i = 0; i < 3; i++) z -= (work(z) - e) / (1 + c / Math.cosh(z / 1.2) ** 2); return [clamp((Math.tanh(z) - a) / (b - a)), toPeak && z > 0 ? mix(top, w1, smooth(0, z1, z)) : top / Math.cosh(z), z]; };
  way.E = e1 - e0; way.top = top; return way;
}
