// First scene: a truck and its drone deliver parcels on the real streets of Naples. The plan is the best one there is for these parcels (exact
// method in ../city/engine.js), so the minutes in the caption are computed, not made up. A click on the map adds a parcel and plans again.
// Where truck and drone are at every moment: ../problems/deliver.js, the same as in the window of the Research page.
import { makePlan, choose, clearest, fits, hidden, nearest, truckAt, droneAt, trail, wings } from '../problems/deliver.js';
import { clamp, out, glow, box, dot, ring, free } from './map.js';
import { PEN } from './pens.js';

const SEEK = 1.6, DRIVE = 15, STAY = 2.6; // seconds: the parcels alone, the deliveries, the finished picture

export function truckScene(g, calm) {
  let v, plan, next = null, asked = false, t = 0, turn = 0, spots = []; const idle = window.requestIdleCallback || ((f) => setTimeout(f, 30));
  const good = (p) => p.drone.length >= (v.phone ? 2 : 3) && p.total < p.alone * 0.72;
  const fly = (p) => wings(g, p, { roof: 17 / v.cam.scale, high: (l) => 90 + 0.13 * l }), ready = (p) => { plan = fly(p); spots = p.P.map((i) => v.cam.at(g.X[i], g.Y[i])); };
  /** The next round: one of those chosen beforehand (rounds.js) that has room here and never passes behind the photo, or else the clearest of some new ones. */
  function pick() {
    const n = v.phone ? 6 : 8, gap = v.phone ? 40 : clamp((v.r - v.l) / 6.2, 58, 92), ok = (x, y) => free(v, x, y, 10), l = fits(g, v.cam, ok, gap * 0.55, v.phone ? 5 : 7).filter((P) => P + '' !== plan?.P + ''); let best = null, h = Infinity;
    for (let k = 0; k < Math.min(5, l.length) && h > 0.05; k++) { const p = fly(makePlan(g, l[turn++ % l.length])), q = hidden(p, v.cam, v.photo); if (q < h) { h = q; best = p; } }
    return best || clearest(g, (k) => choose(g, v.cam, Math.max(4, n - Math.floor(k / 5)), gap * (0.86 - (k % 5) / 12), (x, y) => ok(x, y) && (k > 14 || y > v.photo.y + v.photo.r * 0.7), ++turn * 40 + k), 20, good) || plan;
  }
  function fresh() { ready(next || pick()); next = null; }
  const minute = () => clamp((t - SEEK) / DRIVE) * plan.end;

  function drawDrone(ctx, { x, y, z, load, aboard }, time) {
    const [sx, sy, k] = v.cam.at(x, y, z), m = 1 / k, R = (v.phone ? 6 : 8.5) * m; const gnd = v.cam.at(x, y);
    if (!aboard) { dot(ctx, gnd[0], gnd[1], v.phone ? 3 : 4.5, PEN.shadow, PEN.paper ? 0.25 : 0.55); ctx.strokeStyle = `rgba(${PEN.drone},.35)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(gnd[0], gnd[1]); ctx.stroke(); }
    if (load) box(ctx, v.cam, x, y, 0.4, 7 * m, 7 * m, 6 * m, PEN.drone, { z: z - 9 * m });
    if (!PEN.paper || !aboard) dot(ctx, sx, sy, v.phone ? 13 : 19, PEN.drone, 0.14); ctx.strokeStyle = `rgb(${PEN.arms})`; ctx.lineWidth = v.phone ? 1.6 : 2.2; ctx.lineCap = 'round';
    const tip = [0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + i * Math.PI / 2; return [x + R * 1.35 * Math.cos(a), y + R * 1.35 * Math.sin(a)]; });
    for (const [a, b] of [[0, 2], [1, 3]]) { const p = v.cam.at(...tip[a], z), q = v.cam.at(...tip[b], z); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
    for (const [a, b] of tip) { ctx.beginPath(); for (let i = 0; i <= 14; i++) { const q = v.cam.at(a + R * 0.78 * Math.cos(i / 7 * Math.PI), b + R * 0.78 * Math.sin(i / 7 * Math.PI), z); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } ctx.fillStyle = PEN.paper ? `rgba(228,247,244,${0.82 + 0.12 * Math.sin(time * 40 + a)})` : `rgba(${PEN.drone},${0.3 + 0.12 * Math.sin(time * 40 + a)})`; ctx.fill(); ctx.strokeStyle = `rgba(${PEN.drone},.95)`; ctx.lineWidth = 1.2; ctx.stroke(); }
    dot(ctx, sx, sy, v.phone ? 1.8 : 2.6, PEN.hub);
  }
  function drawTruck(ctx, x, y, dir) {
    const [sx, sy, k] = v.cam.at(x, y), m = (v.phone ? 0.72 : 1) / k; dot(ctx, sx, sy, v.phone ? 15 : 22, PEN.truck, 0.16); const c = Math.cos(dir), s = Math.sin(dir), put = (d, l, w, h, rgb) => box(ctx, v.cam, x + d * m * c, y + d * m * s, dir, l * m, w * m, h * m, rgb);
    const parts = [() => put(-3.5, 19, 11, 12, PEN.cargo), () => put(10.5, 7, 10, 8.5, PEN.truck)]; const back = v.cam.at(x - 10 * m * c, y - 10 * m * s)[1], front = v.cam.at(x + 10 * m * c, y + 10 * m * s)[1]; (front > back ? parts : parts.reverse()).forEach((f) => f());
  }

  return {
    id: 'truck', get progress() { return clamp(t / (SEEK + DRIVE + STAY)); }, get over() { return t >= SEEK + DRIVE + STAY; },
    layout(view) { v = view; turn = 0; next = plan = null; fresh(); t = calm ? SEEK + DRIVE * 0.62 : 0; },
    start(still = calm) { if (t) fresh(); t = still ? SEEK + DRIVE * 0.62 : 0; },
    step(dt) { t += dt; if (t > SEEK + 2 && !next && !asked) { asked = true; const w = v; idle(() => { asked = false; if (w === v) next = pick(); }); } }, // the next round is prepared while this one runs
    get caption() { const n = plan.P.length - 1; return t < SEEK ? `${n} parcels: which ones by drone?` : `${n} parcels: ${Math.round(plan.total)} min with the drone, ${Math.round(plan.alone)} min without`; },
    hint: 'Click the map to add a parcel',
    anchors: () => spots.map(([x, y], i) => [x, y - 4, i && plan.by[i] === 'drone' ? PEN.drone : PEN.truck, i ? 4 : 6]),
    /** A new parcel at the nearest crossing; the oldest one leaves when there are too many. */
    click(x, y) { const b = nearest(g, v.cam, x, y, plan.P); if (b < 0) return false; const P = [...plan.P]; if (P.length > (v.phone ? 7 : 9)) P.splice(1, 1); ready(makePlan(g, [...P, b])); t = SEEK * 0.5; return true; },
    draw(ctx, time) {
      const now = minute(), seek = t < SEEK, w = v.phone ? 1.5 : 2.1, show = clamp((t - SEEK) / 0.8), q = truckAt(plan.truck, now);
      if (!seek) {
        for (const l of plan.truck) glow(ctx, v.cam, l.pts, PEN.truck, { w: w * 0.75, a: 0.42 * show, halo: false });
        for (const d of plan.drone) for (const c of [d.out, d.in]) glow(ctx, v.cam, c, PEN.drone, { w: 1.1, a: 0.5 * show, dash: [3, 5], halo: false });
        for (const l of plan.truck) { if (now <= l.a) break; glow(ctx, v.cam, l === q.l && now < l.b ? [...l.pts.slice(0, q.i), [q.x, q.y]] : l.pts, PEN.truck, { w, a: 0.95 }); }
        for (const d of plan.drone) for (const c of trail(d, now)) glow(ctx, v.cam, c, PEN.drone, { w: w * 0.8, a: 0.95 });
      }
      // depot and parcels, from far to near: white until it is decided who brings them
      [...plan.P.keys()].sort((a, b) => spots[a][1] - spots[b][1]).forEach((i) => {
        const x = g.X[plan.P[i]], y = g.Y[plan.P[i]], [sx, sy, k] = spots[i], m = (v.phone ? 0.8 : 1) / k, pop = out(clamp(t * 2.6 - i * 0.12)) || (calm ? 1 : 0); if (!pop) return;
        if (!i) { ring(ctx, v.cam, x, y, 19 * m, PEN.truck, 0.8, 1.4, 0.16); box(ctx, v.cam, x, y, 0.35, 21 * m, 15 * m, 11 * m * pop, PEN.truck); return; }
        const rgb = seek ? PEN.parcel : PEN[plan.by[i]], done = !seek && now >= plan.when[i], since = (now - plan.when[i]) / plan.end * DRIVE;
        if (done && since < 1.1) ring(ctx, v.cam, x, y, (8 + 26 * out(since / 1.1)) * m, rgb, 1 - since / 1.1, 2);
        ring(ctx, v.cam, x, y, 10 * m, rgb, done ? 0.9 : 0.65, 1.4, done ? 0.4 : 0.12); if (done) dot(ctx, sx, sy, v.phone ? 2.2 : 3, rgb); else box(ctx, v.cam, x, y, 0.35, 10 * m * pop, 10 * m * pop, 9 * m * pop, rgb);
      });
      drawTruck(ctx, q.x, q.y, q.dir); drawDrone(ctx, droneAt(plan, now), time);
    },
    get plan() { return plan; }, minute,
  };
}
