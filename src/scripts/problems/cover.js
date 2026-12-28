// How many services does the centre of Naples need, if every building must have one within a few minutes on foot along the real streets?
// Set covering: solved by branch and bound after the useless rows have been taken away. The reader can also open the services by hand.
import { reach, locate } from '../city/engine.js';
import { fewest } from '../hero/cover.js';
import { loadCity, inView, paintCity, house } from './city.js';
import { camera, clamp, mix, ease, out, dice, INK, dot, ring, prism, pool, sheet, vignette, word } from './kit.js';

const SPREAD = 1.7, STAY = 5; // seconds for the colour to spread, and for the finished picture

export async function coverScene({ base, mini, calm }) {
  const { g, B } = await loadCity(base); let W, H, v, dpr, cam, ground, lit, shown, list = [], minutes = 15, open = [], t = 0, time = 0, proven = true, mine = null, sites = [], whole, done = 0;
  const at = (i) => { const e = g.eid[g.off[i]]; return { e, s: g.U[e] === i ? 0 : g.L[e], x: g.X[i], y: g.Y[i], d: 0 }; }, mean = (s, b) => s.T.to(b.at);
  /** Places where a service could open: street corners far enough from each other. */
  function corners() {
    const u = dice(11), ok = []; for (let i = 0; i < g.n; i++) { if (g.off[i + 1] - g.off[i] < 3 || g.C[g.eid[g.off[i]]] === 6) continue; const [x, y] = cam.at(g.X[i], g.Y[i]); if (x > v.l + 14 && x < v.r - 14 && y > v.t + 10 && y < v.b - 6) ok.push([i, x, y]); }
    for (let i = ok.length; i > 1;) { const j = Math.floor(u() * i--); [ok[i], ok[j]] = [ok[j], ok[i]]; } const got = [], gap = clamp((v.r - v.l) / 15, 22, 62); for (const c of ok) { if (got.length >= 84) break; if (got.every((o) => Math.hypot(o[1] - c[1], o[2] - c[2]) > gap)) got.push(c); } return got.map(([i, x, y]) => ({ i, x: g.X[i], y: g.Y[i], at: at(i) }));
  }
  function solve() {
    sites = corners(); for (const s of sites) s.T = reach(g, s.at, minutes); const near = list.map((o) => sites.flatMap((s, k) => (mean(s, o) <= minutes ? [k] : [])));
    list.forEach((o, i) => { o.out = !near[i].length; }); // too far from every corner of the picture: not asked for
    // two buildings with the same corners near them are one row; and if A has fewer corners than B, and all of them are also near B, then B follows from A
    const rows = [...new Map(near.filter((l) => l.length).map((l) => [l.join(), l])).values()].sort((a, b) => a.length - b.length), keep = []; for (const r of rows) { const s = new Set(r); if (!keep.some((k) => k.every((c) => s.has(c)))) keep.push(r); }
    const sets = sites.map((_, k) => keep.flatMap((r, i) => (r.includes(k) ? [i] : []))), used = sites.map((_, k) => k).filter((k) => sets[k].length), r = fewest(used.map((k) => sets[k]), keep.length, 60000); proven = r.proven;
    place(r.sites.map((k) => sites[used[k]]));
  }
  /** Opens these services: each building takes the colour of the nearest one. */
  function place(l, keep) {
    const N = list.filter((o) => !o.out).length; open = l.map((s) => ({ ...s, T: s.T || reach(g, s.at, minutes) })); list.forEach((o) => { o.k = -1; o.d = Infinity; open.forEach((s, k) => { const d = mean(s, o); if (d <= minutes && d < o.d) { o.d = d; o.k = k; } }); });
    if (!keep) { const n = open.map((_, k) => list.filter((o) => o.k === k).length), order = open.map((_, k) => k).sort((a, b) => n[b] - n[a]), to = []; order.forEach((k, i) => { to[k] = i; }); open = order.map((k) => open[k]); list.forEach((o) => { if (o.k >= 0) o.k = to[o.k]; }); }
    let sum = 0; open.forEach((s, k) => { s.rgb = INK.hues[k % 10]; s.n = list.filter((o) => o.k === k && !o.out).length; sum += s.n; s.upto = sum / N; });
    lit ||= sheet(W, H, dpr); lit.x.clearRect(0, 0, W, H); lit.x.drawImage(ground.raw, 0, 0, W, H); for (const { b, k, y, k0 } of list) house(lit.x, cam, b, k0, k < 0 ? { far: clamp(1 - y / H) } : { body: open[k].rgb.split(',').map((c) => Math.round(INK.day ? mix(+c, 255, 0.4) : c * 0.62)).join(), far: clamp(1 - y / H) * 0.6 }); vignette(lit.x, W, H, 0.55);
    lit.fill = null; if (!keep) wipe();
  }
  const paint = () => { paintCity(ground.x, g, [], cam, W, H); const raw = sheet(W, H, dpr); raw.x.drawImage(ground.c, 0, 0, W, H); ground.raw = raw.c; paintCity(ground.x, g, whole, cam, W, H); vignette(ground.x, W, H, 0.55); };
  function wipe() { shown ||= sheet(W, H, dpr); shown.x.clearRect(0, 0, W, H); done = 0; for (const o of list) o.on = false; t = 0; }
  const each = () => Math.min(1.2, 10 / open.length), start = (k) => 0.7 + each() * k, last = () => start(open.length - 1) + SPREAD;
  /** Lights up the buildings that the walkers have reached: their piece of the lit picture is copied, so that what is in front stays in front. */
  function spread(all) {
    if (!lit.fill) { lit.fill = shown.x.createPattern(lit.c, 'no-repeat'); lit.fill.setTransform(new DOMMatrix([1 / dpr, 0, 0, 1 / dpr, 0, 0])); } const x = shown.x; x.fillStyle = lit.fill;
    for (const o of list) if (!o.on && o.k >= 0 && (all || t > start(o.k) + SPREAD * o.d / minutes)) { o.on = true; done++; const lo = o.b.p.map((p) => cam.at(p[0], p[1])), hi = o.b.p.map((p) => cam.at(p[0], p[1], o.b.h)); x.beginPath(); for (let i = 0; i < lo.length; i++) { const j = (i + 1) % lo.length; x.moveTo(lo[i][0], lo[i][1]); x.lineTo(lo[j][0], lo[j][1]); x.lineTo(hi[j][0], hi[j][1]); x.lineTo(hi[i][0], hi[i][1]); x.closePath(); } hi.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill('nonzero'); }
  }
  const pin = (ctx, s, rgb, e) => { const k = cam.at(s.x, s.y)[2], m = (mini || v.small ? 0.8 : 1) / k, h = out(e); pool(ctx, cam, s.x, s.y, 46 * m, rgb, 0.55 * h); ring(ctx, cam, s.x, s.y, 13 * m, rgb, 0.95 * h, 2, 0.35); const w = 4.6 * m; prism(ctx, cam, [[-w, -w], [w, -w], [w, w], [-w, w]].map(([a, b]) => [s.x + a, s.y + b]), 0, 34 * m * h, rgb, { top: 1.3 }); const q = cam.at(s.x, s.y, 34 * m * h); dot(ctx, q[0], q[1], 6.4 * (mini || v.small ? 0.8 : 1) * h, '255,255,255', 1, 2.6); dot(ctx, q[0], q[1], 3.4 * (mini || v.small ? 0.8 : 1) * h, rgb); };
  const covered = () => { const l = list.filter((o) => !o.out); return l.filter((o) => o.k >= 0).length / (l.length || 1); };
  const pick = (m) => ({ label: String(m), on: () => minutes === m, do() { minutes = m; mine = null; solve(); if (calm) t = 99; } });

  return {
    ink() { const T = t; paint(); lit = null; place(open, true); wipe(); t = T; return true; }, // the theme has changed: the same services, in the other colours
    layout(w, h, view, d) {
      W = w; H = h; v = view; dpr = d; const s = mini ? 0.42 : clamp(Math.min((v.r - v.l) / 2300, (v.b - v.t) / 1250), 0.26, 0.6); cam = camera({ cx: (v.l + v.r) / 2, cy: mix(v.t, v.b, 0.55), tx: mini ? 420 : 640, ty: mini ? 150 : 260, scale: s, bearing: -18, pitch: 48 });
      ground = sheet(W, H, dpr); whole = inView(B, cam, W, H); paint();
      list = whole.map(({ b, y, k }) => ({ b, y, k0: k, at: locate(g, b.x, b.y, 160) })).filter((o) => o.at); lit = shown = null; const own = mine; mine = null; solve(); if (own) { mine = own; place(own, true); wipe(); t = 99; } if (calm) t = 99;
    },
    start(still) { if (!mine) wipe(); if (still) t = 99; }, step(dt) { time += dt; t += dt; if (!mine && t > last() + STAY && t < 90) wipe(); },
    say() {
      if (mine) return mine.length ? `Your ${mine.length} ${mine.length === 1 ? 'service reaches' : 'services reach'} ${Math.floor(100 * covered())}% of the buildings. The best plan needs ${best.n} to reach them all.` : `Can you do it with ${best.n}?`;
      const k = clamp(Math.floor((t - 0.7) / each()) + 1, 0, open.length); if (t >= last()) return `${open.length} services reach every building${proven && open.length > 1 ? `. With ${open.length - 1} it is impossible.` : ', the fewest found so far.'}`; return k ? `${k} ${k === 1 ? 'service reaches' : 'services reach'} ${Math.floor(100 * open[k - 1].upto)}% of the buildings.` : 'Where should the services open?';
    },
    get hint() { return mine ? 'Click the map to open a service, click on one to close it' : 'Change the walking time, or try to place them yourself'; },
    stats: () => [[mine ? mine.length : open.length, `${(mine || open).length === 1 ? 'service' : 'services'} within ${minutes} minutes`, INK.site]],
    acts: [{ name: 'Minutes on foot', group: [pick(5), pick(10), pick(15)] }, { label: () => (mine ? 'Show the best plan' : 'Try it yourself'), do() { if (mine) { mine = null; solve(); } else { best.n = open.length; mine = []; place(mine, true); wipe(); t = 99; } } }],
    click(x, y) {
      if (!mine) { best.n = open.length; mine = []; } const [gx, gy] = cam.ground(x, y), hit = mine.findIndex((s) => { const q = cam.at(s.x, s.y); return Math.hypot(q[0] - x, q[1] - 12 - y) < 24; }); if (hit >= 0) mine.splice(hit, 1); else { const p = locate(g, gx, gy, 200); if (!p) return false; mine.push({ x: p.x, y: p.y, at: p, T: reach(g, p, minutes) }); if (mine.length > 24) mine.shift(); }
      place(mine, true); wipe(); t = 99; return true;
    },
    draw(ctx) {
      ctx.drawImage(ground.c, 0, 0, W, H); spread(t > 90); ctx.drawImage(shown.c, 0, 0, W, H);
      if (!mine) for (const s of sites) { const q = cam.at(s.x, s.y), a = 0.6 * clamp(t * 2) * (1 - clamp((t - last()) / 0.8) * 0.8); if (a > 0.02) { ctx.strokeStyle = `rgba(${INK.paper},${a})`; ctx.lineWidth = 1; ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(1, 0.72); ctx.rotate(Math.PI / 4); ctx.strokeRect(-3, -3, 6, 6); ctx.restore(); } }
      open.map((s, k) => [s, k]).sort((a, b) => b[0].y - a[0].y).forEach(([s, k]) => { const e = mine ? 1 : (t - start(k)) / 0.5; if (e <= 0) return; const w = clamp((t - start(k)) / SPREAD); if (!mine && w < 1) ring(ctx, cam, s.x, s.y, 58 * minutes * w, s.rgb, 0.8 * (1 - w), 2); pin(ctx, s, s.rgb, e); });
    },
  };
}
const best = { n: 0 };
