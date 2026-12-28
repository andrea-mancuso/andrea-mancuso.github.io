// The centre of Naples, by night or (light theme) as a paper model by day, with its real streets and buildings (OpenStreetMap): the ground of three problems.
import { loadGraph } from '../city/engine.js';
import { clamp, mix, dice, INK, nd, front, poly, tone } from './kit.js';

let city; /** Streets and buildings, loaded once for the whole page. */
export const loadCity = (base) => (city ||= Promise.all([window.naples || fetch(base + 'data/naples.json').then(ok), fetch(base + 'data/buildings.json').then(ok)]).then(([a, b]) => ({ g: loadGraph(a), B: houses(b) })).catch((e) => { city = null; throw e; }));
const ok = (r) => { if (!r.ok) throw new Error(r.status); return r.json(); };
function houses({ b }) {
  const list = []; let x = 0, y = 0; for (let i = 0; i < b.length;) { const h = b[i++], n = b[i++], p = []; let cx = 0, cy = 0; for (let k = 0; k < n; k++) { x += b[i++]; y += b[i++]; p.push([x, y]); cx += x / n; cy += y / n; } x = p[0][0]; y = p[0][1]; list.push({ p, h, x: cx, y: cy, id: list.length }); }
  return list;
}

/** The buildings on the screen, from the farthest to the nearest. */
export function inView(B, cam, W, H) {
  const l = []; for (const b of B) { const q = cam.at(b.x, b.y), r = 70 * q[2]; if (q[0] > -r && q[0] < W + r && q[1] > -r && q[1] < H + r * 1.6) l.push({ b, y: q[1], k: q[2] }); } return l.sort((p, q) => p.y - q.y);
}
const WIDE = [13, 9, 5.5, 4.5, 3, 0, 12];
const BODY = () => nd('46,56,98', '226,231,243');
/** Draws the city once. glowing: how strong the light of the street lamps is; high: how high the buildings are (1 = true). */
export function paintCity(ctx, g, list, cam, W, H, { glowing = 1, high = 1, windows = true, body = BODY() } = {}) {
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, nd('#0a1024', '#eef1f8')); sky.addColorStop(1, nd('#0b1330', '#e2e7f2')); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H); ctx.lineCap = ctx.lineJoin = 'round';
  // streets: asphalt, and the warm light of the lamps on the larger ones
  const L = Array.from({ length: 7 }, () => new Path2D()), k0 = cam.scale; for (let e = 0; e < g.m; e++) { const a = g.PO[e], b = g.PO[e + 1], q = cam.at(g.PX[a], g.PY[a]), z = cam.at(g.PX[b - 1], g.PY[b - 1]); if (Math.max(q[0], z[0]) < -90 || Math.min(q[0], z[0]) > W + 90 || Math.max(q[1], z[1]) < -90 || Math.min(q[1], z[1]) > H + 90) continue; const l = L[g.C[e]]; l.moveTo(q[0], q[1]); for (let i = a + 1; i < b; i++) { const p = cam.at(g.PX[i], g.PY[i]); l.lineTo(p[0], p[1]); } }
  L.forEach((l, c) => { if (!WIDE[c]) return; ctx.strokeStyle = nd('rgba(70,84,140,.55)', 'rgba(255,255,255,.95)'); ctx.lineWidth = Math.max(0.8, WIDE[c] * k0 * nd(1, 1.25)); ctx.stroke(l); });
  if (!INK.day) for (const [c, a] of [[0, 0.2], [6, 0.2], [1, 0.15], [2, 0.06]]) for (const [w, s] of [[2.6, 0.45], [1.1, 1]]) { ctx.strokeStyle = `rgba(255,190,120,${a * s * glowing})`; ctx.lineWidth = Math.max(0.8, WIDE[c] * k0 * w); ctx.stroke(L[c]); }
  for (const line of g.coast) { ctx.beginPath(); line.forEach(([x, y], i) => { const q = cam.at(x, y); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); for (const [w, a] of [[14, 0.05], [5, 0.1], [1.2, 0.6]]) { ctx.strokeStyle = `rgba(${INK.site},${a})`; ctx.lineWidth = w; ctx.stroke(); } }
  // shadows first, then the solids
  for (const { b, k } of list) { const s = b.h * high * 0.42; if (s * k < 1.5) continue; poly(ctx, b.p.map(([x, y]) => cam.at(x + s, y - s * 0.35)), `rgba(${INK.shadow},${nd(0.33, 0.13)})`); }
  for (const { b, y, k } of list) house(ctx, cam, b, k, { high, windows, body, far: clamp(1 - y / H, 0, 1) });
}
export function house(ctx, cam, b, k, { high = 1, windows = true, body = BODY(), far = 0, a = 1 } = {}) {
  const h = b.h * high, n = b.p.length, lo = b.p.map((p) => cam.at(p[0], p[1])), hi = b.p.map((p) => cam.at(p[0], p[1], h)), u = dice(b.id * 13 + 7), base = mix(0.86 + 0.28 * u(), 1, INK.day ? 0.6 : 0), dim = INK.day ? 1 : 1 - 0.4 * far, day = INK.day;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (!front([lo[j], lo[i], hi[i], hi[j]])) continue; const dx = b.p[j][0] - b.p[i][0], dy = b.p[j][1] - b.p[i][1], l = Math.hypot(dx, dy) || 1, lit = base * dim * (day ? 0.87 + 0.13 * ((-0.8 * dy - 0.35 * dx) / l) : 0.72 + 0.3 * ((-0.8 * dy - 0.35 * dx) / l));
    const s = ctx.createLinearGradient(0, Math.min(hi[i][1], hi[j][1]), 0, Math.max(lo[i][1], lo[j][1]) + 0.1); s.addColorStop(0, tone(body, lit * 1.05, a)); s.addColorStop(1, tone(body, lit * (day ? 0.88 : 0.6), a)); poly(ctx, [lo[i], lo[j], hi[j], hi[i]], s);
    if (!windows || k < 0.42 || l < 6) continue; const cols = Math.min(26, Math.floor(l / 4.2)), rows = Math.floor(h / 3.5), wx = (lo[j][0] - lo[i][0]) / cols, wy = (lo[j][1] - lo[i][1]) / cols, up = (hi[i][1] - lo[i][1]) / rows; if (Math.abs(wx) < 1.4) continue;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const on = u(); if (on > 0.34) continue; const x = lo[i][0] + wx * (c + 0.3), y0 = lo[i][1] + wy * (c + 0.3) + up * (r + 0.32), w = wx * 0.42, t = up * 0.46; ctx.fillStyle = day ? `rgba(66,84,150,${0.26 * a})` : on < 0.13 ? `rgba(255,${200 + 30 * u()},150,${0.75 * dim * a})` : `rgba(120,140,210,${0.35 * dim * a})`; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + w, y0 + wy * 0.42); ctx.lineTo(x + w, y0 + wy * 0.42 + t); ctx.lineTo(x, y0 + t); ctx.fill(); }
  }
  poly(ctx, hi, tone(body, base * dim * (day ? 1.12 : 1.38), a), day ? `rgba(84,102,168,${0.42 * a})` : `rgba(150,168,235,${0.28 * dim * a})`, 0.6);
}
