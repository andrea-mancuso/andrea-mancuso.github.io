// The blood supply chain: which centres stay open in a region (Campania, real roads and towns, made-up costs). Every choice is tried in blood-solve.js.
import { CANDIDATES, times, price, solve } from './blood-solve.js';
import { loadRelief, points, frame, on } from './relief.js';
import { clamp, ease, INK, nd, glow, measure, dot, ring, pool, block, word } from './kit.js';

const FIXED = [4, 8, 16], NAME = ['Low', 'Medium', 'High'], HUE = (k) => INK.hues[k === 0 ? 1 : k === 1 ? 0 : k];
const n1 = (v) => Math.round(v);
export async function bloodScene({ base, mini, calm }) {
  const R = await loadRelief(base, 'campania'), D = R.d, n = D.names.length, roads = D.roads.map(([a, b, min, l]) => ({ a, b, min, pts: points(l) })), C = CANDIDATES.map((x) => D.names.indexOf(x)), { d, next } = times(n, D.roads);
  let W, H, v, cam, ground, f = 1, res, now, was, time = 0, since = 9, chart, over = -1;
  const road = (a, b) => roads.filter((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)).sort((p, q) => p.min - q.min)[0], cache = new Map();
  const path = (i, j) => { const k = i * 100 + j; if (!cache.has(k)) { const l = []; let a = i; while (a !== j) { const b = next[a][j], r = road(a, b), p = r.a === a ? r.pts : [...r.pts].reverse(); l.push(...(l.length ? p.slice(1) : p)); a = b; } cache.set(k, { pts: l, cum: measure(l) }); } return cache.get(k); };
  const cost = (s) => price(s, C, d, D.people, FIXED[f]), set = (s) => { was = now; now = cost(s); since = 0; }, tune = (k) => { f = k; res = solve(C, d, D.people, FIXED[f]); }; tune(1); set(res.best.set); was = null; since = 9;
  const best = () => now.set === res.best.set, size = (i) => 0.62 + Math.sqrt(D.people[i] / 1e6) * 1.5;
  return {
    ink: () => R.ink(), layout(w, h, view, dpr) {
      W = w; H = h; v = view; chart = mini ? null : v.small ? null : { w: clamp((v.r - v.l) * 0.27, 190, 270), h: clamp((v.b - v.t) * 0.24, 96, 150) }; if (chart) { chart.x = v.r - chart.w - 6; chart.y = v.t - 34; }
      ({ cam, ground } = frame(R, D.at, v, W, H, dpr, v.small ? [0.06, 0.05, 0.08, 0.06] : [0.05, 0.02, 0.09, 0.05])); for (const r of roads) glow(ground.x, cam, r.pts, nd('190,200,240', INK.line), { w: 0.8, a: nd(0.26, 0.4), halo: false });
    },
    start() { since = 9; }, step(dt) { time += dt; since += dt; },
    say: () => (now.far ? `With ${now.n === 1 ? 'this centre' : 'these centres'} open, ${now.far} ${now.far === 1 ? 'town is' : 'towns are'} more than two hours away.` : best() ? `${now.n} centres are the best choice when a centre has a ${NAME[f].toLowerCase()} cost.` : `This plan costs ${n1(now.cost)}. The best one costs ${n1(res.best.cost)}, with ${res.best.n} centres.`),
    hint: 'Click a building to open or close a centre',
    stats: () => [[now.n, now.n === 1 ? 'centre open' : 'centres open', INK.drone], [n1(now.centres), 'cost of the centres', INK.paper], [n1(now.cost) - n1(now.centres), 'cost of the trips', INK.red]],
    acts: [{ name: 'Cost of a centre', group: [0, 1, 2].map((k) => ({ label: NAME[k], on: () => f === k, do() { tune(k); set(res.best.set); } })) }, { label: 'Best plan', off: best, do: () => set(res.best.set) }],
    pointer(x, y) { over = -1; if (x == null) return; let b = 30; C.forEach((i, k) => { const p = cam.at(...D.at[i]), e = Math.hypot(p[0] - x, p[1] - 8 - y); if (e < b) { b = e; over = k; } }); },
    click(x, y) { let k = -1, b = 34; C.forEach((i, q) => { const p = cam.at(...D.at[i]), e = Math.hypot(p[0] - x, p[1] - 8 - y); if (e < b) { b = e; k = q; } }); if (k < 0) return false; const s = now.set ^ (1 << k); if (!s) return true; set(s); return true; },
    draw(ctx) {
      ctx.drawImage(ground.c, 0, 0, W, H); const s = mini ? 0.6 : v.small ? 0.62 : clamp(cam.scale / 5.2, 0.7, 1.2), px = 1 / cam.scale, e = ease(clamp(since / 0.9)), hue = (j) => HUE(C.indexOf(j));
      now.to.forEach((j, i) => { if (i === j) return; const l = path(i, j), a = was && was.to[i] !== j ? e : 1, bad = d[i][j] > 120, q = on(l.pts, l.cum, l.cum.at(-1) * a); glow(ctx, cam, a < 1 ? [...l.pts.slice(0, q.i), q.p] : l.pts, bad ? INK.red : hue(j), { w: 2.1 * s, a: 0.75, dash: bad ? [2, 5] : undefined, halo: !bad }); });
      // blood goes to the centre in red, and comes back ready for the hospitals in white
      now.to.forEach((j, i) => { if (i === j) return; const l = path(i, j), L = l.cum.at(-1), k = Math.max(1, Math.round(L / 26)); for (let q = 0; q < k; q++) for (const back of [0, 1]) { const u = (time * 7 / L + q / k + i * 0.17 + back * 0.5 / k) % 1, p = cam.at(...on(l.pts, l.cum, (back ? 1 - u : u) * L).p), a = Math.min(1, u * 8, (1 - u) * 8) * e; dot(ctx, p[0], p[1] - 1, (back ? 1.7 : 2.6) * s, back ? nd('255,250,240', '255,255,255') : INK.red, a, back ? 2.5 : 3.4); } });
      const spots = D.at.map((p, i) => ({ i, p, y: cam.at(...p)[1] })).sort((a, b) => a.y - b.y);
      for (const { i, p } of spots) {
        const c = cam.lift(p[2]), k = C.indexOf(i), open = k >= 0 && now.set >> k & 1, rgb = now.to[i] >= 0 && !(d[i][now.to[i]] > 120) ? hue(now.to[i]) : INK.red, m = 11 * s * px; if (k < 0) { ring(ctx, c, p[0], p[1], size(i) * m * 0.62, rgb, 0.95, 1.4 * s, 0.35); const q = c.at(p[0], p[1]); dot(ctx, q[0], q[1], 1.8 * s, INK.paper, 0.9, 2); continue; }
        if (open) { pool(ctx, c, p[0], p[1], 4.4 * m, rgb, 0.55); ring(ctx, c, p[0], p[1], 2 * m, rgb, 1, 1.8 * s, 0.3); if (!mini) { const w = (time * 0.4 + k * 0.13) % 1; ring(ctx, c, p[0], p[1], (2 + w * 1.6) * m, rgb, 0.5 * (1 - w), 1.2 * s, 0); } } else ring(ctx, c, p[0], p[1], 1.7 * m, nd('190,203,255', INK.dim), over === k ? 1 : 0.55, 1.3 * s, 0.12, [3, 3]);
        const g = open ? nd('244,240,232', '255,253,249') : nd('92,104,150', '172,182,210'), u = 1.15 * m; block(ctx, c, p[0] + 0.5 * u, p[1] + 0.35 * u, 0.32, 1.5 * u, 1.1 * u, (open ? 0.62 : 0.34) * u, g, { edge: 0.3 }); block(ctx, c, p[0] - 0.75 * u, p[1] - 0.2 * u, 0.32, 1.15 * u, 1 * u, (open ? 0.38 : 0.24) * u, g, { edge: 0.3 });
        if (open) { const q = c.at(p[0] + 0.5 * u, p[1] + 0.35 * u, 0.98 * u), z = 5 * s; ctx.fillStyle = `rgb(${INK.red})`; ctx.beginPath(); ctx.moveTo(q[0], q[1] - z * 1.5); ctx.bezierCurveTo(q[0] + z * 0.4, q[1] - z * 0.7, q[0] + z, q[1] - z * 0.3, q[0] + z, q[1] + z * 0.35); ctx.arc(q[0], q[1] + z * 0.35, z, 0, Math.PI); ctx.bezierCurveTo(q[0] - z, q[1] - z * 0.3, q[0] - z * 0.4, q[1] - z * 0.7, q[0], q[1] - z * 1.5); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(q[0] - z * 0.35, q[1] + z * 0.4, z * 0.22, 0, 7); ctx.fill(); }
      }
      if (mini) return; for (const { i, p } of spots) { const k = C.indexOf(i), q = cam.at(...p), open = k >= 0 && now.set >> k & 1; if (k < 0 || (v.small && !open)) continue; word(ctx, D.names[i], q[0], q[1] + 22 * s + 7, { size: v.small ? 10.5 : 12, rgb: open ? INK.paper : nd('176,188,226', INK.dim), weight: open ? 600 : 500 }); }
      if (chart) curve(ctx);
    },
  };
  /** What the best plan costs with one, two, three ... centres: the price of the buildings goes up, the price of the trips goes down. */
  function curve(ctx) {
    const { x, y, w, h } = chart, list = res.by.map((p, k) => p && [k, p]).filter(Boolean).slice(0, 10), top = Math.max(...list.map(([, p]) => p.cost), now.far ? 0 : now.cost), bw = w / list.length, S = (h - 34) / top; ctx.fillStyle = `rgba(${INK.panel},${nd(0.66, 0.86)})`; ctx.fillRect(x - 12, y - 10, w + 22, h + 30); word(ctx, 'Best cost with this many centres', x + w / 2, y + 5, { size: 12, rgb: INK.soft });
    for (const [k, p] of list) { const X = x + (k - 1) * bw + 3, is = p.set === res.best.set, a = k === now.n ? 1 : 0.55, B = p.centres * S, T = p.trips * S; ctx.fillStyle = `rgba(${nd('214,222,250', '88,104,168')},${a * 0.85})`; ctx.fillRect(X, y + h - B, bw - 6, B); ctx.fillStyle = `rgba(${INK.red},${a * 0.9})`; ctx.fillRect(X, y + h - B - T, bw - 6, T); if (is) { ctx.strokeStyle = `rgb(${INK.truck})`; ctx.lineWidth = 2; ctx.strokeRect(X - 2, y + h - B - T - 2, bw - 2, B + T + 3); } word(ctx, k, X + bw / 2 - 3, y + h + 10, { size: 11, rgb: k === now.n ? INK.paper : INK.dim, mono: true }); }
  }
}
