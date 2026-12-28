// The streets of Naples behind the photo, seen a little from the side: the camera, the drawing of the streets and the small solid things on them.
// Points of the ground are in metres (x east, y north) from the origin of public/data/naples.json; z is the height.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const out = (t) => 1 - (1 - clamp(t)) ** 3;
/** The same numbers at every visit: a small generator with a seed. */
export const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const INK = { truck: '255,179,111', drone: '99,214,202', site: '159,178,255', street: '122,142,226', paper: '236,240,252', night: '7,11,24' };

/** cx, cy: where on the screen the target (tx, ty) is; scale: pixels for a metre there; bearing and pitch in degrees. */
export function camera({ cx, cy, tx, ty, scale, bearing = 0, pitch = 50 }) {
  const b = bearing * Math.PI / 180, p = pitch * Math.PI / 180, cb = Math.cos(b), sb = Math.sin(b), cp = Math.cos(p), sp = Math.sin(p), D = 1500 / scale, f = scale * D;
  /** [screen x, screen y, pixels for a metre there] */
  const at = (x, y, z = 0) => { const X = x - tx, Y = y - ty, u = X * cb - Y * sb, v = X * sb + Y * cb, k = f / Math.max(D * 0.12, D + v * sp - z * cp); return [cx + u * k, cy - (v * cp + z * sp) * k, k]; };
  /** The point of the ground under a point of the screen. */
  const ground = (sx, sy) => { const q = (cy - sy) / f, v = q * D / (cp - q * sp), u = (sx - cx) / f * (D + v * sp); return [tx + u * cb + v * sb, ty - u * sb + v * cb]; };
  return { at, ground, scale };
}

const WIDTH = [1.7, 1.15, 0.85, 0.7, 0.6, 0.6, 1.7], ALPHA = [0.62, 0.46, 0.33, 0.27, 0.22, 0.2, 0.5];
/** Draws the graph once: streets by class, crossings as dots, the coast. It is a still picture, the moving things have a canvas of their own. */
export function paintStreets(ctx, g, cam, W, H, small) {
  ctx.clearRect(0, 0, W, H); ctx.lineJoin = ctx.lineCap = 'round';
  const P = new Float32Array(g.PX.length * 2); for (let i = 0; i < g.PX.length; i++) { const q = cam.at(g.PX[i], g.PY[i]); P[2 * i] = q[0]; P[2 * i + 1] = q[1]; }
  const fog = (y) => clamp((y + H * 0.1) / (H * 0.5), 0.12, 1), BANDS = 6, lines = Array.from({ length: 7 * BANDS }, () => new Path2D());
  for (let e = 0; e < g.m; e++) {
    const a = g.PO[e], b = g.PO[e + 1] - 1, y = P[2 * a + 1]; if (Math.max(P[2 * a], P[2 * b]) < -60 || Math.min(P[2 * a], P[2 * b]) > W + 60 || y < -60 || y > H + 90) continue;
    const l = lines[g.C[e] * BANDS + Math.min(BANDS - 1, Math.floor(fog(y) * BANDS))]; l.moveTo(P[2 * a], y); for (let i = a + 1; i <= b; i++) l.lineTo(P[2 * i], P[2 * i + 1]);
  }
  const s = small ? 0.75 : 1;
  lines.forEach((l, i) => { const c = Math.floor(i / BANDS), f = ((i % BANDS) + 0.7) / BANDS; ctx.strokeStyle = `rgba(${INK.street},${(ALPHA[c] * f).toFixed(3)})`; ctx.lineWidth = WIDTH[c] * s; ctx.stroke(l); });
  for (const e of [0, 1]) for (let i = 0; i < BANDS; i++) { ctx.strokeStyle = `rgba(${INK.street},${(0.07 * (i + 0.7) / BANDS).toFixed(3)})`; ctx.lineWidth = 7 * s; ctx.stroke(lines[e * BANDS + i]); }
  for (let v = 0; v < g.n; v++) { if (g.off[v + 1] - g.off[v] < 3) continue; const [x, y, k] = cam.at(g.X[v], g.Y[v]); if (x < 0 || x > W || y < 0 || y > H) continue; const r = Math.min(1.5, 4.6 * k) * s; ctx.fillStyle = `rgba(190,203,255,${(0.55 * fog(y)).toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  for (const l of g.coast) { ctx.beginPath(); l.forEach(([x, y], i) => { const q = cam.at(x, y); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); for (const [w, a] of [[16, 0.05], [7, 0.08], [1.4, 0.75]]) { ctx.strokeStyle = `rgba(${INK.site},${a})`; ctx.lineWidth = w * s; ctx.stroke(); } }
}

/** A line that glows. pts: points of the ground, or [x, y, z]; upto: how much of it, from 0 to 1. */
export function glow(ctx, cam, pts, rgb, { w = 2, a = 1, dash, halo = true } = {}) {
  if (pts.length < 2) return; ctx.beginPath(); pts.forEach((p, i) => { const q = cam.at(p[0], p[1], p[2] || 0); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
  if (halo) for (const [m, b] of [[5.5, 0.1], [2.8, 0.18]]) { ctx.strokeStyle = `rgba(${rgb},${a * b})`; ctx.lineWidth = w * m; ctx.stroke(); }
  ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w; ctx.stroke(); if (dash) ctx.setLineDash([]);
}
export const measure = (pts) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; };
/** The point at s metres along a line, and its direction. */
export function along(pts, cum, s) { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const t = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)), a = pts[i - 1], b = pts[i]; return { x: mix(a[0], b[0], t), y: mix(a[1], b[1], t), dir: Math.atan2(b[1] - a[1], b[0] - a[0]), i }; }

const shade = (rgb, m) => `rgb(${rgb.split(',').map((v) => Math.round(clamp(v * m, 0, 255))).join()})`;
/** A small solid box on the ground: l long, w wide, h high (metres), turned by dir. */
export function box(ctx, cam, x, y, dir, l, w, h, rgb, { z = 0, a = 1 } = {}) {
  const c = Math.cos(dir), s = Math.sin(dir), P = []; for (const up of [z, z + h]) for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) P.push(cam.at(x + (i * l * c - j * w * s) / 2, y + (i * l * s + j * w * c) / 2, up));
  ctx.globalAlpha *= a; const face = (ids, m) => { const q = ids.map((i) => P[i]); let A = 0; q.forEach((p, i) => { const n = q[(i + 1) % 4]; A += p[0] * n[1] - n[0] * p[1]; }); if (A < 0 && m < 1) return; ctx.fillStyle = shade(rgb, m); ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); };
  face([0, 1, 5, 4], 0.62); face([1, 2, 6, 5], 0.46); face([2, 3, 7, 6], 0.38); face([3, 0, 4, 7], 0.54); face([4, 5, 6, 7], 1.06); ctx.globalAlpha /= a || 1;
}
export function dot(ctx, x, y, r, rgb, a = 1, halo = 0) { if (halo) { ctx.fillStyle = `rgba(${rgb},${a * 0.16})`; ctx.beginPath(); ctx.arc(x, y, r * halo, 0, 7); ctx.fill(); } ctx.fillStyle = `rgba(${rgb},${a})`; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 7); ctx.fill(); }
/** A circle lying on the ground. */
export function ring(ctx, cam, x, y, r, rgb, a, w = 1.5, fill) { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const t = i / 28 * 2 * Math.PI, q = cam.at(x + r * Math.cos(t), y + r * Math.sin(t)); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } if (fill) { ctx.fillStyle = `rgba(${rgb},${a * fill})`; ctx.fill(); } ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w; ctx.stroke(); }

/** Is a point of the screen in the free part of the opening: right of the words, off the photo, above the buttons? */
export const free = (v, x, y, m = 0) => x > v.l + m && x < v.r - m && y > v.t + m && y < v.b - m && Math.hypot(x - v.photo.x, y - v.photo.y) > v.photo.r + 14 + m;
