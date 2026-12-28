// A truck and its drone deliver parcels between the real buildings of Naples. The plan is the best one there is (deliver.js), so the minutes are computed.
import { loadCity, inView, paintCity } from './city.js';
import { makePlan, choose, clearest, fits, nearest, truckAt, droneAt, trail, wings } from './deliver.js';
import { camera, clamp, mix, ease, out, INK, nd, glow, dot, ring, van, quad, parcel, pool, block, sheet, vignette, word } from './kit.js';

const PLAY = 22, STAY = 3.2, SMALL = 14; // seconds for a round, for the finished picture, for a round on the card of the home page

export async function truckScene({ base, mini, calm }) {
  const { g, B } = await loadCity(base); let W, H, v, cam, ground, plan, solo = false, t = 0, seed = 3, turn = 0, P = [], time = 0, note = 0;
  const M = () => (mini ? 5.6 : v.small ? 5 : 6.4) * (mini ? 1 : clamp(0.95 / cam.scale, 0.8, 1.4)), long = mini ? SMALL : PLAY;
  const e = mini ? 16 : 26, ok = (x, y) => x > v.l + e && x < v.r - e && y > v.t + e + 4 && y < v.b - e;
  const good = (p) => p.drone.length >= Math.ceil((p.P.length - 1) / 3) && p.total < p.alone * 0.72, ready = (p) => { plan = wings(g, p, { roof: 3.6 * M(), back: 0.8 * M() }); P = [...p.P]; };
  /** The next round: one of those chosen beforehand (rounds.js) that has room here, or else the clearest of some new ones. */
  function fresh() { const n = mini ? 5 : v.small ? 6 : 8, gap = mini ? clamp((v.r - v.l) / 8, 34, 60) : clamp((v.r - v.l) / 7, 48, 100), l = fits(g, cam, ok, gap * 0.8, mini ? 3 : n - 2).filter((q) => !mini || q.length < 8); ready(l.length ? makePlan(g, l[turn++ % l.length]) : clearest(g, (k) => choose(g, cam, Math.max(4, n - Math.floor(k / 6)), gap * (1 - (k % 6) / 14), ok, ++seed), mini ? 10 : 24, good) || plan); t = 0; }
  const legs = () => (solo ? plan.solo : plan.truck), when = (i) => (solo ? plan.soloWhen[i] : plan.when[i]), end = () => (solo ? plan.alone : plan.end), clock = () => plan.alone; // both rounds on the same clock
  const minute = () => clamp(t / long) * clock();

  const paint = () => { ground.x.clearRect(0, 0, W, H); paintCity(ground.x, g, inView(B, cam, W, H), cam, W, H); vignette(ground.x, W, H, 0.7); };

  const S = {
    ink() { paint(); return true; }, // the theme has changed: the round goes on
    layout(w, h, view, dpr) {
      W = w; H = h; v = view; cam = camera({ cx: (v.l + v.r) / 2, cy: mix(v.t, v.b, 0.56), tx: mini ? 60 : 120, ty: mini ? -230 : -240, scale: mini ? clamp((v.r - v.l) / 830, 0.42, 0.66) : clamp(Math.min((v.r - v.l) / 960, (v.b - v.t) / 560), 0.42, 1.15), bearing: -20, pitch: 46 });
      ground = sheet(W, H, dpr); paint(); seed = 3; turn = 0; fresh(); if (calm) t = long * 0.3;
    },
    start(still) { t = still ? long * 0.3 : 0; },
    step(dt) { time += dt; t += dt; note = Math.max(0, note - dt); if (t > long + STAY) { if (mini) fresh(); else t = 0; } },
    say: () => (solo ? `The truck alone needs ${Math.round(plan.alone)} minutes for ${P.length - 1} parcels.` : `${P.length - 1} parcels in ${Math.round(plan.total)} minutes, ${Math.round(plan.alone) - Math.round(plan.total)} fewer than the truck alone.`),
    hint: 'Click the map to add a parcel',
    stats: () => [[Math.round(plan.total) + ' min', 'truck and drone', INK.drone], [Math.round(plan.alone) + ' min', 'truck alone', INK.truck]],
    acts: [{ group: [{ label: 'With the drone', on: () => !solo, do() { solo = false; t = 0; } }, { label: 'Truck alone', on: () => solo, do() { solo = true; t = 0; } }] }, { label: 'New parcels', do: () => fresh() }],
    /** Two rounds on the same clock, for the strip under the picture. */
    lanes: () => [['Truck and drone', plan.end, plan.when.map((w, i) => (i ? [w, plan.by[i] === 'drone' ? INK.drone : INK.truck] : null)).filter(Boolean), INK.drone], ['Truck alone', plan.alone, plan.soloWhen.slice(1).map((w) => [w, INK.truck]), INK.truck]].map(([label, len, dots, rgb]) => ({ label, len: len / plan.alone, dots: dots.map(([w, c]) => [w / plan.alone, c]), rgb, text: Math.round(len) + ' min', at: Math.min(minute(), len) / plan.alone })),
    click(x, y) { const b = nearest(g, cam, x, y, P); if (b < 0) return false; if (P.length > (v.small ? 8 : 10)) P.splice(1, 1); P.push(b); ready(makePlan(g, P)); t = 0; note = 1.4; return true; },
    draw(ctx) {
      ctx.drawImage(ground.c, 0, 0, W, H); const now = minute(), m = M(), w = mini ? 2 : v.small ? 2 : 2.8, L = legs();
      for (const l of L) glow(ctx, cam, l.pts, INK.truck, { w: w * 0.7, a: 0.42, halo: false });
      if (!solo) for (const d of plan.drone) for (const c of [d.out, d.in]) glow(ctx, cam, c, INK.drone, { w: 1.2, a: 0.6, dash: [3, 5], halo: false });
      const q = truckAt(L, Math.min(now, end())), l = q.l;
      for (const o of L) { if (now <= o.a) break; glow(ctx, cam, o === l && now < o.b ? [...o.pts.slice(0, q.i), [q.x, q.y]] : o.pts, INK.truck, { w, a: 0.95 }); }
      if (!solo) for (const d of plan.drone) for (const c of trail(d, now)) glow(ctx, cam, c, INK.drone, { w: w * 0.75, a: 0.9 });
      P.map((u, i) => [cam.at(g.X[u], g.Y[u])[1], u, i]).sort((a, b) => a[0] - b[0]).forEach(([, u, i]) => {
        const x = g.X[u], y = g.Y[u]; if (!i) { ring(ctx, cam, x, y, 4.4 * m, INK.truck, 0.9, 1.6, 0.2); block(ctx, cam, x, y, 0.35, 6 * m, 4.4 * m, 3 * m, nd('96,110,168', '196,206,230'), { edge: 0.5 }); block(ctx, cam, x, y, 0.35, 6.4 * m, 4.8 * m, 0.4 * m, INK.truck, { z: 3 * m }); return; }
        const rgb = !solo && plan.by[i] === 'drone' ? INK.drone : INK.truck, since = (now - when(i)) / clock() * long, done = since > 0; pool(ctx, cam, x, y, 6 * m, rgb, done ? 0.45 : 0.25);
        if (done && since < 1.2) ring(ctx, cam, x, y, (2 + 7 * out(since / 1.2)) * m, rgb, 1 - since / 1.2, 2); parcel(ctx, cam, x, y, m * (i === P.length - 1 && note ? 1 + 0.5 * Math.sin(note * 8) * note : 1), rgb, { h: done ? 1 - ease(since / 0.5) : 1, done: +done });
        if (done) { const c = cam.at(x, y); dot(ctx, c[0], c[1], 1.15 * m * cam.scale, rgb, clamp(since * 2)); ctx.strokeStyle = nd('#07101f', '#fff'); ctx.lineWidth = Math.max(1.2, 0.35 * m * cam.scale); ctx.beginPath(); const r = 0.5 * m * cam.scale; ctx.moveTo(c[0] - r, c[1]); ctx.lineTo(c[0] - r * 0.2, c[1] + r * 0.7); ctx.lineTo(c[0] + r, c[1] - r * 0.7); ctx.stroke(); }
      });
      van(ctx, cam, q.x, q.y, q.dir, m); if (!solo) { const d = droneAt(plan, now); quad(ctx, cam, d.x, d.y, d.z, d.aboard ? m * 0.8 : m, { time, load: d.load, dir: d.dir, line: !d.aboard }); }
      if (!mini && !v.small) { const c = cam.at(g.X[P[0]], g.Y[P[0]]); word(ctx, 'depot', c[0], c[1] + 5.2 * m * cam.scale + 8, { size: 12, rgb: INK.truck }); }
    },
  };
  Object.defineProperty(S, 'seen', { get: () => ({ v, plan, minute, legs }) }); // for the tests
  return S;
}
