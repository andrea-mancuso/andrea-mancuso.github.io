// What the scenes of the problems share: solid things drawn with light and shade (truck, drone, houses), on top of the camera of ../hero/map.js.
// Every scene is an object { layout(W, H, small), step(dt), draw(ctx, time), ... }: see windows.js for the pop-ups and cards.js for the home page.
import { clamp, mix, ease, out, dice, camera, glow, measure, along, dot, ring } from '../hero/map.js';
import { INK, nd, reink } from './ink.js';
export { clamp, mix, ease, out, dice, INK, nd, reink, camera, glow, measure, along, dot, ring };

const hex = (rgb, m, a = 1) => { const [r, g, b] = rgb.split(',').map((v) => Math.round(clamp(v * m, 0, 255))); return `rgba(${r},${g},${b},${a})`; };
export const tone = hex;
/** The same colour mixed with white: k = 0 the colour, 1 white. */
export const tint = (rgb, k, a = 1) => { const [r, g, b] = rgb.split(',').map((v) => Math.round(mix(+v, 255, k))); return `rgba(${r},${g},${b},${a})`; };
export const poly = (ctx, P, fill, stroke, w = 1) => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); } };
/** Is the polygon seen from its front? (corners in order, on the screen) */
export const front = (q) => { let A = 0; q.forEach((p, i) => { const n = q[(i + 1) % q.length]; A += p[0] * n[1] - n[0] * p[1]; }); return A > 0; };

/** A solid with a flat roof: pts are corners of the ground, anticlockwise; z0, z1 its heights. side(i): what to draw on wall i, given its four points. */
export function prism(ctx, cam, pts, z0, z1, rgb, { a = 1, top = 1.12, low = 0.55, edge = 0, wall } = {}) {
  low = mix(low, 1, INK.lift); const lo = pts.map((p) => cam.at(p[0], p[1], z0)), hi = pts.map((p) => cam.at(p[0], p[1], z1)), n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, q = [lo[i], lo[j], hi[j], hi[i]]; if (!front([lo[j], lo[i], hi[i], hi[j]])) continue;
    const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], l = Math.hypot(dx, dy) || 1, lit = mix(0.66 + 0.26 * ((dy * -0.8 + dx * -0.35) / l), 1, INK.lift); // the light comes from the west
    const s = ctx.createLinearGradient(0, Math.min(hi[i][1], hi[j][1]), 0, Math.max(lo[i][1], lo[j][1]) + 0.01); s.addColorStop(0, hex(rgb, lit, a)); s.addColorStop(1, hex(rgb, lit * low, a)); poly(ctx, q, s); wall?.(ctx, q, l, i);
  }
  poly(ctx, hi, hex(rgb, top, a), edge ? hex(rgb, nd(1.5, 0.62), edge) : null, 0.7);
}
/** A box l long (along dir), w wide and h high, its middle at (x, y). */
export function block(ctx, cam, x, y, dir, l, w, h, rgb, o = {}) { const c = Math.cos(dir), s = Math.sin(dir), z = o.z || 0; prism(ctx, cam, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * l * c - j * w * s) / 2, y + (i * l * s + j * w * c) / 2]), z, z + h, rgb, o); }
/** A soft pool of light, or of shadow, on the ground. */
export function pool(ctx, cam, x, y, r, rgb, a) { const [sx, sy, k] = cam.at(x, y), R = r * k; if (R < 0.5) return; ctx.save(); ctx.translate(sx, sy); ctx.scale(1, cam.flat ?? 0.72); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill(); ctx.restore(); }

/** A delivery van; m: metres of the ground for each metre of the van (it is drawn larger than true). */
export function van(ctx, cam, x, y, dir, m, { rgb = nd('247,243,236', '255,253,249'), trim = INK.truck, beam = !INK.day } = {}) {
  const c = Math.cos(dir), s = Math.sin(dir), P = (u, v, z = 0) => cam.at(x + (u * c - v * s) * m, y + (u * s + v * c) * m, z * m), k = cam.at(x, y)[2] * m;
  if (beam) { const g0 = P(3.2, 0, 0.6), a = P(13, 4.6), b = P(13, -4.6), g = ctx.createLinearGradient(g0[0], g0[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.addColorStop(0, 'rgba(255,226,170,.5)'); g.addColorStop(1, 'rgba(255,226,170,0)'); poly(ctx, [P(3.1, 0.9, 0.5), a, b, P(3.1, -0.9, 0.5)], g); }
  pool(ctx, cam, x, y, 7.5 * m, INK.truck, 0.3); poly(ctx, [P(-3.4, -1.5), P(3.5, -1.5), P(3.5, 1.5), P(-3.4, 1.5)], `rgba(${INK.shadow},${nd(0.6, 0.35)})`);
  const box = (u0, u1, w, z0, z1, col, o) => prism(ctx, cam, [[u0, -w], [u1, -w], [u1, w], [u0, w]].map(([u, v]) => [x + (u * c - v * s) * m, y + (u * s + v * c) * m]), z0 * m, z1 * m, col, o);
  const wheels = () => { for (const u of [-2.1, 2.2]) for (const v of [-1.12, 1.12]) { const q = P(u, v, 0.45); ctx.fillStyle = nd('#0a0d18', '#232a40'); ctx.beginPath(); ctx.ellipse(q[0], q[1], 0.52 * k, 0.5 * k, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7d869d'; ctx.beginPath(); ctx.arc(q[0], q[1], 0.2 * k, 0, 7); ctx.fill(); } };
  wheels(); const cab = () => { box(1.75, 3.25, 1.08, 0.45, 1.5, trim); box(1.75, 2.75, 1.02, 1.5, 2.35, '64,78,118', { top: 1.6 }); }, load = () => box(-3.2, 1.65, 1.2, 0.5, 2.95, rgb, { edge: nd(0.5, 0.9), wall: (_, q, l) => { if (l > 3 * m) { const t = (u, v) => [mix(mix(q[0][0], q[1][0], u), mix(q[3][0], q[2][0], u), v), mix(mix(q[0][1], q[1][1], u), mix(q[3][1], q[2][1], u), v)]; poly(ctx, [t(0, 0.3), t(1, 0.3), t(1, 0.46), t(0, 0.46)], hex(trim, 1)); } } });
  (P(3, 0)[1] > P(-3, 0)[1] ? [load, cab] : [cab, load]).forEach((f) => f());
  for (const v of [-0.75, 0.75]) { const q = P(3.28, v, 0.85), r = P(-3.25, v, 0.8); if (Math.sin(dir) * 0 === 0 && P(3, 0)[1] > P(-3, 0)[1]) dot(ctx, q[0], q[1], 0.24 * k, nd('255,244,214', '255,206,90'), 1, nd(3.4, 0)); else dot(ctx, r[0], r[1], 0.2 * k, '255,84,70', 1, nd(3, 0)); }
}
/** A quadcopter at height z, with its shadow; m as for the van. */
export function quad(ctx, cam, x, y, z, m, { load = false, time = 0, rgb = INK.drone, dir = 0.5, line = true } = {}) {
  const g = cam.at(x, y), k = cam.at(x, y, z)[2] * m, P = (u, v, w = 0) => cam.at(x + (u * Math.cos(dir) - v * Math.sin(dir)) * m, y + (u * Math.sin(dir) + v * Math.cos(dir)) * m, z + w * m);
  pool(ctx, cam, x, y, 2.6 * m, nd('0,0,0', INK.shadow), nd(0.55, 0.42)); const q = P(0, 0); if (line && z > 6 * m) { ctx.strokeStyle = `rgba(${rgb},${nd(0.3, 0.5)})`; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(g[0], g[1]); ctx.stroke(); ctx.setLineDash([]); }
  dot(ctx, q[0], q[1], 3.4 * k, rgb, 0.16); if (load) block(ctx, cam, x, y, dir, 1.15 * m, 1.15 * m, 0.95 * m, INK.wood, { z: z - 1.35 * m, edge: nd(0, 0.6) });
  ctx.lineCap = 'round'; const arms = [[1.35, 1.35], [1.35, -1.35], [-1.35, -1.35], [-1.35, 1.35]]; ctx.strokeStyle = nd('#dfe8f5', '#0b4f4c'); ctx.lineWidth = Math.max(1.2, 0.26 * k); for (const [u, v] of arms) { const e = P(u, v); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
  block(ctx, cam, x, y, dir, 1.5 * m, 0.95 * m, 0.5 * m, nd('236,241,250', '14,98,94'), { z: z - 0.15 * m });
  for (const [u, v] of arms) { ctx.beginPath(); for (let i = 0; i <= 16; i++) { const e = P(u + 0.95 * Math.cos(i / 8 * Math.PI), v + 0.95 * Math.sin(i / 8 * Math.PI), 0.22); i ? ctx.lineTo(e[0], e[1]) : ctx.moveTo(e[0], e[1]); } ctx.fillStyle = `rgba(${rgb},${0.28 + 0.1 * Math.sin(time * 40 + u * 5)})`; ctx.fill(); ctx.strokeStyle = `rgba(${rgb},.9)`; ctx.lineWidth = Math.max(0.8, 0.1 * k); ctx.stroke(); const a = time * 31 + u + v * 2, e = P(u + 0.9 * Math.cos(a), v + 0.9 * Math.sin(a), 0.22), f = P(u - 0.9 * Math.cos(a), v - 0.9 * Math.sin(a), 0.22); ctx.strokeStyle = nd('rgba(255,255,255,.7)', 'rgba(11,79,76,.55)'); ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(f[0], f[1]); ctx.stroke(); }
  const nose = P(0.8, 0, 0.1); dot(ctx, nose[0], nose[1], 0.18 * k, Math.sin(time * 6) > 0 ? '255,120,110' : '255,255,255', 1, 3);
}
/** A parcel on the ground, or a sign of what was delivered there. */
export function parcel(ctx, cam, x, y, m, rgb, { h = 1, done = 0 } = {}) { ring(ctx, cam, x, y, 2.6 * m, rgb, 0.85, 1.5, 0.18 + 0.2 * done); if (h > 0.02) block(ctx, cam, x, y, 0.5, 2 * m, 2 * m, 1.7 * m * h, INK.wood, { edge: nd(0.4, 0.8), wall: (c, q) => { const t = (u, v) => [mix(mix(q[0][0], q[1][0], u), mix(q[3][0], q[2][0], u), v), mix(mix(q[0][1], q[1][1], u), mix(q[3][1], q[2][1], u), v)]; poly(c, [t(0.42, 0), t(0.58, 0), t(0.58, 1), t(0.42, 1)], 'rgba(120,80,40,.55)'); } }); }

/** Words on the picture, with a halo of the colour of the ground so that they can be read on anything. */
export function word(ctx, s, x, y, { size = 12, rgb = INK.paper, a = 1, align = 'center', weight = 500, mono = false } = {}) { ctx.font = `${weight} ${size}px ${mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', sans-serif"}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(${INK.night},${0.85 * a})`; ctx.lineWidth = 3.5; ctx.strokeText(s, x, y); ctx.fillStyle = `rgba(${rgb},${a})`; ctx.fillText(s, x, y); }
/** A canvas of the same size, kept aside for what does not move. */
export function sheet(W, H, dpr) { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return { c, x }; }
/** The night around the picture: darker towards the edges. By day a light haze, the colour of the page. */
export function vignette(ctx, W, H, a = 0.55) { if (INK.day) a *= 0.8; const g = ctx.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.35, W / 2, H * 0.52, Math.hypot(W, H) * 0.6); g.addColorStop(0, `rgba(${INK.night},0)`); g.addColorStop(1, `rgba(${INK.night},${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
