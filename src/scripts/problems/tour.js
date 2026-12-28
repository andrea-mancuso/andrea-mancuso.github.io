// The covering tour problem with better roads: a mobile clinic in the Sierra de Grazalema. The best tours for each budget come from scripts/solve-tour.mjs;
// when the reader improves a road by hand, the same exact method runs here.
import { ways, tours, cover, FASTER, REACH } from './tour-solve.js';
import { loadRelief, points, frame, on } from './relief.js';
import { clamp, dice, ease, out, INK, nd, glow, measure, dot, ring, pool, block, van, word } from './kit.js';

const DRIVE = 20, STAY = 3;
export async function tourScene({ base, mini, calm }) {
  const R = await loadRelief(base, 'sierra'), D = R.d, n = D.names.length, at = D.at, roads = D.roads.map(([a, b, km, min, l]) => ({ a, b, km, min, pts: points(l) })), back = D.back.map(points);
  let W, H, v, cam, ground, plan, better = [], own = false, t = 0, time = 0, since = 9, T, km0 = D.best[0].km, all; const byKm = ways(n, D.roads, (r) => r[2]);
  /** The points from village i to village j, following the villages in between. */
  const path = (N, i, j, m) => { const l = []; while (i !== j) { const k = N[i][j], cand = roads.filter((r) => (r.a === i && r.b === k) || (r.b === i && r.a === k)).sort((p, q) => m(p) - m(q))[0], p = cand.a === i ? cand.pts : [...cand.pts].reverse(); l.push(...(l.length ? p.slice(1) : p)); i = k; } return l; };
  function set(b) {
    better = b.better; const time = ways(n, D.roads, (r, k) => r[3] * (better.includes(k) ? FASTER : 1)), order = b.tour; let s = 0; const legs = order.map((i, k) => { const pts = path(byKm.next, i, order[(k + 1) % order.length], (r) => r.km), cum = measure(pts), o = { pts, cum, from: s, len: cum.at(-1), to: order[(k + 1) % order.length] }; s += o.len; return o; });
    plan = { km: b.km, order, legs, sum: s, walk: b.by.flatMap((j, i) => { if (i === j || !i && !j) return []; const pts = path(time.next, i, j, (r) => r.min * (better.includes(roads.indexOf(r)) ? FASTER : 1)); return [{ i, j, pts, cum: measure(pts), min: Math.round(time.d[i][j]) }]; }) }; t = 0; since = 0;
  }
  const u = dice(4), homes = at.map((_, i) => Array.from({ length: i ? 7 : 13 }, (_, k) => { const r = (i ? 0.62 : 0.95) * Math.sqrt((k + 0.4) / (i ? 7 : 13)), a = k * 2.4; return [r * Math.cos(a), r * Math.sin(a) * 0.9, 0.2 + 0.14 * u(), 0.16 + 0.12 * u(), 0.14 + 0.12 * u() + (k ? 0 : 0.22), u() * 3]; }).sort((p, q) => q[1] - p[1]));
  set(D.best[0]);
  return {
    ink: () => R.ink(), layout(w, h, view, dpr) { W = w; H = h; v = view; ({ cam, ground } = frame(R, at, v, W, H, dpr, v.small ? [0.1, 0.06, 0.12, 0.08] : [0.05, 0.06, 0.07, 0.05])); const x = ground.x; for (const l of back) glow(x, cam, l, nd('190,200,240', INK.line), { w: mini ? 0.5 : 0.8, a: nd(0.2, 0.34), halo: false }); if (calm) t = DRIVE * 0.62; },
    start(still) { t = still ? DRIVE * 0.62 : 0; since = still ? 9 : 0; }, step(dt) { t += dt; time += dt; since += dt; if (t > DRIVE + STAY) { t = 0; if (mini) { all = ((all | 0) + 1) % 4; set(D.best[all]); } } },
    say: () => (better.length ? `With ${better.length} better ${better.length === 1 ? 'road' : 'roads'} the clinic drives ${Math.round(plan.km)} km instead of ${Math.round(km0)}, and nobody is left out.` : `The clinic stops in ${plan.order.length} places out of ${n}. The others can reach one in ${REACH} minutes.`),
    get hint() { return own ? 'Click a road to improve it, or again to undo' : 'Choose a budget, or click a road to improve it yourself'; },
    stats: () => [[Math.round(plan.km) + ' km', 'tour of the clinic', INK.truck], [`${plan.order.length} of ${n}`, 'places visited', INK.paper], [better.length, better.length === 1 ? 'better road' : 'better roads', INK.good]],
    acts: [{ name: 'Roads to improve', group: [0, 1, 2, 3].map((k) => ({ label: String(k), on: () => !own && better.length === k, do() { own = false; set(D.best[k]); if (calm) t = DRIVE * 0.62; } })) }],
    click(x, y) {
      let b = -1, d = 26; roads.forEach((r, k) => { for (let i = 1; i < r.pts.length; i++) { const p = cam.at(...r.pts[i - 1]), q = cam.at(...r.pts[i]), l = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 || 1, s = clamp(((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / l), e = Math.hypot(p[0] + s * (q[0] - p[0]) - x, p[1] + s * (q[1] - p[1]) - y); if (e < d) { d = e; b = k; } } });
      if (b < 0) return false; T ||= tours(n, byKm.d); const l = own ? [...better] : []; if (l.includes(b)) l.splice(l.indexOf(b), 1); else l.push(b); if (l.length > 3) l.shift(); own = true; const c = cover(n, D.roads, T, l); set({ km: c.km, tour: c.tour, better: l, by: c.by }); if (calm) t = DRIVE * 0.62; return true;
    },
    draw(ctx) {
      ctx.drawImage(ground.c, 0, 0, W, H); const s = mini ? 0.62 : v.small ? 0.66 : clamp(cam.scale / 22, 0.7, 1.25), go = clamp(t / DRIVE) * plan.sum, px = 1 / cam.scale;
      roads.forEach((r, k) => { if (!better.includes(k)) glow(ctx, cam, r.pts, nd('214,222,250', '52,68,156'), { w: 1.3 * s, a: nd(0.36, 0.6), dash: [2, 4], halo: false }); });
      for (const k of better) { const r = roads[k], c = measure(r.pts), e = ease(clamp(since / 1.1)), q = on(r.pts, c, c.at(-1) * e); glow(ctx, cam, e < 1 ? [...r.pts.slice(0, q.i), q.p] : r.pts, INK.good, { w: 3.6 * s, a: 0.95 }); }
      for (const l of plan.legs) glow(ctx, cam, l.pts, INK.truck, { w: 1.8 * s, a: 0.5, halo: false });
      const leg = [...plan.legs].reverse().find((l) => go >= l.from) || plan.legs[0], q = on(leg.pts, leg.cum, go - leg.from); for (const l of plan.legs) { if (l.from >= go) break; glow(ctx, cam, l === leg ? [...l.pts.slice(0, q.i), q.p] : l.pts, INK.truck, { w: 2.8 * s, a: 0.95 }); }
      // who does not have the clinic at home goes to the nearest stop
      const been = (i) => !i || plan.legs.some((l) => l.to === i && l.from + l.len <= go + 1e-6);
      for (const w of plan.walk) { glow(ctx, cam, w.pts, INK.drone, { w: 1.4 * s, a: 0.55, dash: [1.5, 5], halo: false }); if (been(w.j) || mini) for (let k = 0; k < 3; k++) { const e = (time * 0.16 + k / 3 + w.i * 0.13) % 1, p = on(w.pts, w.cum, e * w.cum.at(-1)).p, c = cam.at(...p); dot(ctx, c[0], c[1], 2.1 * s, INK.drone, Math.sin(e * Math.PI), 3); } }
      const spots = at.map((p, i) => ({ i, p, y: cam.at(...p)[1] })).sort((a, b) => a.y - b.y), stop = new Set(plan.order);
      for (const { i, p } of spots) { // the white villages
        const c = cam.lift(p[2]), rgb = stop.has(i) ? INK.truck : INK.drone, on1 = been(i) || plan.walk.some((w) => w.i === i && been(w.j)), m = 17 * s * px; pool(ctx, c, p[0], p[1], 2.1 * m, rgb, on1 ? 0.5 : 0.22); ring(ctx, c, p[0], p[1], 1.28 * m, rgb, on1 ? 1 : 0.6, 1.5 * s, on1 ? 0.28 : 0.1);
        for (const [a, b, l, w, h, r] of homes[i]) block(ctx, c, p[0] + a * m, p[1] + b * m, r, l * m * 1.5, w * m * 1.7, h * m * 1.9, on1 ? nd('236,232,224', '255,252,246') : nd('150,156,184', '206,212,228'), { top: nd(0.92, 1), low: 0.7, edge: nd(0, 0.5) });
      }
      const c = cam.lift(q.p[2]); van(ctx, c, q.p[0], q.p[1], q.dir, 3.1 * s * px, { trim: nd('232,84,84', '214,52,52') });
      if (!mini) for (const { i, p } of spots) { const e = cam.at(...p), big = !i || !v.small, w = plan.walk.find((o) => o.i === i), k = 23 * s + 6; if (big) word(ctx, D.names[i].replace(' de las Bodegas', '').replace(' del Rosario', '').replace(' de la Sierra', '').replace(' de la Frontera', ''), e[0], e[1] + k, { size: v.small ? 10.5 : 12, rgb: i ? INK.paper : nd('255,214,160', '150,66,8'), weight: i ? 500 : 600 }); if (w && !v.small) word(ctx, `${w.min} min`, e[0], e[1] + k + 14, { size: 11, rgb: INK.drone, mono: true }); }
    },
  };
}
