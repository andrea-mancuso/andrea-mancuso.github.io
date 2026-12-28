// A small factory: driverless vehicles carry pallets between the stations and go back to the chargers. The plans come from factory-solve.js.
import { days, share, story, RESERVE } from './factory-solve.js';
import { camera, clamp, mix, ease, out, INK, nd, tone, tint, poly, glow, measure, along, dot, ring, prism, block, pool, sheet, vignette, word } from './kit.js';

// The floor, in metres: 30 x 19. Every station has its place along the aisles; `door` is where the vehicles stop.
const AISLES = { x: [3, 10, 17, 24, 27.5], y: [3.6, 9.6, 15.6] };
const PLACES = [
  { name: 'Chargers', door: [27.5, 15.6], at: [27.6, 17.9] }, { name: 'Raw material', door: [3, 15.6], at: [2.6, 18] }, { name: 'Cutting', door: [10, 15.6], at: [10, 18] }, { name: 'Welding', door: [17, 15.6], at: [17, 18] },
  { name: 'Painting', door: [10, 9.6], at: [6.6, 12.6] }, { name: 'Assembly', door: [17, 9.6], at: [13.6, 12.6] }, { name: 'Quality', door: [24, 9.6], at: [20.6, 12.6] }, { name: 'Packing', door: [17, 3.6], at: [13.6, 6.6] }, { name: 'Shipping', door: [27.5, 3.6], at: [22, 6.6] },
];
const TRIPS = [[1, 2], [1, 2], [2, 3], [3, 4], [2, 5], [4, 5], [5, 6], [1, 5], [6, 7], [5, 6], [7, 8], [6, 8]];
const BAY = (i) => (i - 1.5) * 1.85 - 0.9; // each vehicle has its own charger
const SPEED = 8; // metres for each minute of the plan
/** Along the aisles: first across, then up or down (or the other way round, when that is on an aisle). */
const way = (a, b) => { const [p, q] = [PLACES[a].door, PLACES[b].door]; if (p[0] === q[0] || p[1] === q[1]) return [p, q]; return [p, a < b ? [q[0], p[1]] : [p[0], q[1]], q]; };
const HUE = (i) => [INK.truck, INK.drone, INK.site, INK.hues[3]][i];
let memo; /** The best plan for one to four vehicles: found once. */
const plans = () => (memo ||= (() => { const d = PLACES.map((_, i) => PLACES.map((_, j) => (i === j ? 0 : measure(way(i, j)).at(-1) / SPEED))), day = days(d, TRIPS); return [1, 2, 3, 4].map((m) => { const l = share(day, m).map((x) => story(d, TRIPS, x)); return { m, list: l, end: Math.max(...l.map((s) => s.at(-1).b)) }; }); })());
export { plans };

export async function factoryScene({ mini, calm }) {
  await new Promise((r) => setTimeout(r)); const all = plans(); let W, H, v, cam, ground, k = 2, t = 0, time = 0, box; const LONG = () => (mini ? 15 : 24) * (0.5 + 0.5 * all[k].end / all[2].end), STAY = 3.5, end = () => all[k].end, minute = () => clamp(t / LONG()) * end();
  const crate = (ctx, c, x, y, dir, z, s = 1) => { block(ctx, c, x, y, dir, 1.25 * s, 1.05 * s, 0.14 * s, nd('150,112,70', '170,122,72'), { z }); block(ctx, c, x, y, dir, 1.1 * s, 0.92 * s, 0.85 * s, INK.wood, { z: z + 0.14 * s, edge: nd(0.4, 0.8) }); };
  function machine(ctx, c, i) {
    const { at: [x, y] } = PLACES[i], steel = nd('104,120,178', '184,195,222'), dark = nd('58,70,118', '132,146,186'); const B = (dx, dy, l, w, h, rgb, z = 0) => block(ctx, c, x + dx, y + dy, 0, l, w, h, rgb, { z, edge: nd(0.25, 0.5) });
    if (i === 0) for (let q = 0; q < 4; q++) { B(BAY(q), 0.5, 0.8, 0.5, 2, steel); B(BAY(q), 0.22, 0.5, 0.06, 0.6, nd('150,226,140', '70,166,62'), 1.1); }
    if (i === 1) for (let r = 0; r < 3; r++) for (let h = 0; h < 2; h++) crate(ctx, c, x - 1.6 + r * 1.6, y + 0.1, 0, h);
    if (i === 2) { B(-0.6, 0.3, 3.6, 1.7, 1, dark); B(-1.4, 0.3, 1, 1.9, 2.3, steel); B(1.7, 0.3, 1.5, 1.1, 0.8, steel); }
    if (i === 3) { B(0, 0.4, 3.4, 1.6, 0.9, dark); B(-0.5, 0.4, 0.7, 0.7, 1.7, nd('255,150,90', '230,112,44'), 0.9); B(0.3, 0.2, 1.9, 0.35, 0.35, nd('255,150,90', '230,112,44'), 2.5); }
    if (i === 4) { B(0, 0, 4.2, 2, 2.4, steel); B(-0.4, -1.04, 2.4, 0.06, 1.4, nd('197,163,255', '146,104,218'), 0.4); }
    if (i === 5) { B(0, 0, 4.4, 1.2, 0.8, dark); for (const q of [-1.4, 0, 1.4]) B(q, 0.1, 0.7, 0.6, 0.6, INK.wood, 0.8); B(0.8, 0.95, 3, 0.25, 2.3, steel); }
    if (i === 6) { B(0, 0, 3.4, 1.6, 0.9, dark); B(-0.7, 0, 0.35, 1.7, 2.1, steel); B(0.7, 0, 0.35, 1.7, 2.1, steel); B(0, 0, 1.8, 1.7, 0.3, nd('150,215,120', '108,176,68'), 2.1); }
    if (i === 7) { B(0, 0, 3.8, 1.8, 0.8, dark); crate(ctx, c, x - 1, y, 0, 0.8, 0.9); crate(ctx, c, x + 0.5, y, 0, 0.8, 0.9); B(1.6, 0, 0.5, 1.7, 2.2, steel); }
    if (i === 8) { B(1.4, 0, 6.4, 1.9, 2.6, nd('247,243,236', '255,253,249'), 0.5); B(-2.6, 0, 1.6, 1.8, 1.9, INK.truck, 0.4); B(1.4, -0.98, 6.4, 0.04, 0.4, INK.truck, 1.3); }
  }
  function floor(c, cam) {
    const Q = (x, y) => cam.at(x, y); c.fillStyle = `rgb(${INK.ground})`; c.fillRect(0, 0, W, H); poly(c, [Q(0, 0), Q(30, 0), Q(30, 19.4), Q(0, 19.4)], nd('#141d41', '#fafbfd'), nd('', 'rgba(84,102,168,.3)')); for (let x = 0; x <= 30; x += 1.5) glow(c, cam, [[x, 0], [x, 19.4]], nd('150,168,235', INK.line), { w: 0.6, a: 0.1, halo: false }); for (let y = 0; y <= 19.4; y += 1.5) glow(c, cam, [[0, y], [30, y]], nd('150,168,235', INK.line), { w: 0.6, a: 0.1, halo: false });
    for (const y of AISLES.y) poly(c, [Q(1.4, y - 1), Q(29, y - 1), Q(29, y + 1), Q(1.4, y + 1)], nd('rgba(120,140,215,.16)', 'rgba(70,88,170,.09)')); for (const x of AISLES.x) poly(c, [Q(x - 1, 2.6), Q(x + 1, 2.6), Q(x + 1, 16.6), Q(x - 1, 16.6)], nd('rgba(120,140,215,.16)', 'rgba(70,88,170,.09)'));
    for (const y of AISLES.y) for (const e of [-1, 1]) glow(c, cam, [[1.4, y + e], [29, y + e]], nd('255,214,120', '206,140,0'), { w: 1.1, a: nd(0.3, 0.6), dash: [6, 6], halo: false });
    for (const p of PLACES) { const [x, y] = p.door; poly(c, [Q(x - 0.9, y - 0.75), Q(x + 0.9, y - 0.75), Q(x + 0.9, y + 0.75), Q(x - 0.9, y + 0.75)], nd('rgba(255,214,120,.12)', 'rgba(255,196,60,.22)'), nd('rgba(255,214,120,.6)', 'rgba(206,140,0,.8)'), 1.1); pool(c, cam, ...p.at, 5, nd('150,170,255', INK.shadow), nd(0.16, 0.12)); }
    prism(c, cam, [[-0.3, 19.4], [30.3, 19.4], [30.3, 19.7], [-0.3, 19.7]], 0, 2.7, nd('44,56,104', '222,228,241'), { edge: 0.4 }); if (!INK.day) for (let x = 2; x < 30; x += 4) pool(c, cam, x + 1, 17, 5, '255,214,150', 0.12);
    [...PLACES.keys()].sort((a, b) => PLACES[b].at[1] - PLACES[a].at[1]).forEach((i) => machine(c, cam, i));
  }
  const where = (s, m, i) => { const o = s.find((q) => m < q.b) || s.at(-1), e = clamp((m - o.a) / (o.b - o.a || 1)); if (o.from === o.to || m >= s.at(-1).b) return { o, e, x: PLACES[o.to].door[0] + (o.to ? 0 : BAY(i)), y: PLACES[o.to].door[1], dir: 0, bat: mix(o.e0, o.e1, e) }; const p = way(o.from, o.to), c = measure(p), q = along(p, c, ease(e) * 0.4 * c.at(-1) + e * 0.6 * c.at(-1)); return { o, e, ...q, bat: mix(o.e0, o.e1, e) }; };
  function robot(ctx, a, i, m, done) {
    const c = cam, { o, x, y, dir, bat } = a, rgb = HUE(i), off = (i - 1.5) * 0.34, X = x + Math.sin(dir) * off, Y = y + Math.cos(dir) * off; pool(ctx, c, X, Y, 2.8, rgb, 0.45); if (o.kind === 'empty' || o.kind === 'carry') { const f = [Math.cos(dir), Math.sin(dir)], P = (u, w) => c.at(X + f[0] * u - f[1] * w, Y + f[1] * u + f[0] * w, 0.1); poly(ctx, [P(0.9, 0.3), P(3.2, 1.3), P(3.2, -1.3), P(0.9, -0.3)], `rgba(${rgb},.18)`); }
    block(ctx, c, X, Y, dir, 1.75, 1.25, 0.34, nd('26,34,66', '62,74,116'), { z: 0.08 }); block(ctx, c, X, Y, dir, 1.66, 1.16, 0.16, rgb, { z: 0.42, edge: 0.6 }); if (o.kind === 'carry' || (o.kind === 'load' && a.e > 0.5) || (o.kind === 'unload' && a.e < 0.5)) crate(ctx, c, X, Y, dir, 0.6);
    const q = c.at(X, Y, 2.5), w = mini ? 15 : 22, h = mini ? 5 : 7, low = bat < 38; ctx.fillStyle = nd('rgba(7,11,24,.8)', 'rgba(48,58,96,.95)'); ctx.fillRect(q[0] - w / 2 - 1.5, q[1] - h / 2 - 1.5, w + 3, h + 3); ctx.fillStyle = o.kind === 'charge' ? `rgba(150,226,140,${0.75 + 0.25 * Math.sin(time * 7)})` : low ? nd(`rgb(${INK.red})`, '#ff7a7a') : nd('#cdd7f7', '#fff'); ctx.fillRect(q[0] - w / 2, q[1] - h / 2, w * clamp(bat / 100), h); if (!mini && !v.small) word(ctx, `V${i + 1}`, q[0], q[1] - 12, { size: 12, rgb, weight: 600 });
    if (o.kind === 'charge' && !done) { const p = c.at(27.6 + BAY(i), 18.1, 1.4), z = c.at(X, Y, 0.6); ctx.strokeStyle = `rgba(${INK.good},${0.6 + 0.4 * Math.sin(time * 9)})`; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo((p[0] + z[0]) / 2, Math.max(p[1], z[1]) + 10, z[0], z[1]); ctx.stroke(); }
  }
  /** The timetable: one row for each vehicle, the battery as a line. */
  function table(ctx, m) {
    const { x, y, w, h } = box, L = all[k].list, row = h / L.length, X = (q) => x + q / all[0].end * w * (k ? all[0].end / all[1].end : 1) * (k > 1 ? all[1].end / all[2].end * 0.92 : 0.98); ctx.fillStyle = `rgba(${INK.panel},${nd(0.72, 0.9)})`; ctx.fillRect(x - 40, y - 8, w + 48, h + 26);
    for (let q = 0; X(q) < x + w; q += 5) { ctx.fillStyle = nd('rgba(190,203,255,.16)', `rgba(${INK.line},.18)`); ctx.fillRect(X(q), y, 1, h); if (q % 10 === 0) word(ctx, q + ' min', X(q), y + h + 9, { size: 11, rgb: INK.dim, mono: true }); }
    L.forEach((s, i) => { const Y = y + i * row, H = row - 5; word(ctx, `V${i + 1}`, x - 20, Y + H / 2, { size: 12, rgb: HUE(i), weight: 600 }); for (const o of s) { const a = X(o.a), b = X(o.b) - a, past = o.b <= m; if (o.kind === 'charge') { ctx.fillStyle = `rgba(${INK.good},${nd(0.28, 0.16)})`; ctx.fillRect(a, Y, b, H); ctx.strokeStyle = `rgba(${INK.good},.9)`; ctx.strokeRect(a + 0.5, Y + 0.5, b - 1, H - 1); if (b > 46) word(ctx, 'charge', a + b / 2, Y + H / 2, { size: 11, rgb: nd('190,240,180', INK.good) }); } else if (o.kind === 'carry') { ctx.fillStyle = INK.day ? tint(HUE(i), past ? 0 : 0.58) : tone(HUE(i), past ? 0.95 : 0.55); ctx.fillRect(a, Y, b, H); if (b > 17 && H > 11) { ctx.fillStyle = nd('#0b1230', past ? '#fff' : '#141a2e'); ctx.font = "600 11px 'IBM Plex Sans', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.j + 1, a + b / 2, Y + H / 2 + 0.5); } } else { ctx.fillStyle = `rgba(${HUE(i)},.22)`; ctx.fillRect(a, Y + H * 0.38, b, H * 0.24); } } ctx.strokeStyle = nd('rgba(255,255,255,.85)', 'rgba(20,26,46,.75)'); ctx.lineWidth = 1.2; ctx.beginPath(); s.forEach((o, z) => { if (!z) ctx.moveTo(X(o.a), Y + H * (1 - o.e0 / 100)); ctx.lineTo(X(o.b), Y + H * (1 - o.e1 / 100)); }); ctx.stroke(); });
    ctx.fillStyle = `rgb(${INK.truck})`; ctx.fillRect(X(m) - 1, y - 5, 2, h + 8); const e = X(end()); ctx.fillStyle = `rgba(${nd('255,255,255', INK.paper)},.8)`; ctx.fillRect(e, y - 5, 1.5, h + 8);
  }
  return {
    layout(w, h, view, dpr) {
      W = w; H = h; v = view; const tall = mini ? 0 : clamp((v.b - v.t) * 0.27, 92, 150); box = { x: v.l + 44, y: v.b - tall + 8, w: v.r - v.l - 52, h: tall }; const b = mini ? v.b : box.y - 14, s = Math.min((v.r - v.l) / 33, (b - v.t) / 17.5);
      cam = camera({ cx: (v.l + v.r) / 2 - s * 0.6, cy: mix(v.t, b, 0.57), tx: 15, ty: 9.7, scale: s, bearing: mini ? 24 : 20, pitch: 46 }); cam.flat = 0.72; ground = sheet(W, H, dpr); floor(ground.x, cam); vignette(ground.x, W, H, 0.45); if (!mini) for (const p of PLACES) { const q = cam.at(p.at[0], p.at[1] - 1.1, 0); if (!v.small) word(ground.x, p.name, q[0], q[1] + 9, { size: 12.5, rgb: nd('220,227,248', INK.soft) }); } if (calm) t = LONG() * 0.45;
    },
    start(still) { t = still ? LONG() * 0.45 : 0; }, step(dt) { t += dt; time += dt; if (t > LONG() + STAY) t = 0; },
    say: () => `${k + 1} ${k ? 'vehicles finish' : 'vehicle finishes'} in ${Math.round(end())} minutes. ${k < 3 ? (Math.round(all[k + 1].end) < Math.round(end()) ? `One more would save ${Math.round(end()) - Math.round(all[k + 1].end)}.` : 'One more would not help.') : `One fewer would need ${Math.round(all[2].end) - Math.round(end())} more.`}`,
    hint: 'Choose how many vehicles to use, and follow their batteries',
    stats: () => [[k + 1, k ? 'vehicles' : 'vehicle', INK.drone], [Math.round(end()) + ' min', 'last pallet delivered', INK.truck]],
    acts: [{ name: 'Vehicles', group: [0, 1, 2, 3].map((i) => ({ label: String(i + 1), on: () => k === i, do() { k = i; t = calm ? LONG() * 0.45 : 0; } })) }],
    draw(ctx) {
      ctx.drawImage(ground.c, 0, 0, W, H); const m = minute(), L = all[k].list, A = L.map((s, i) => where(s, m, i));
      TRIPS.forEach(([a, b], j) => { const s = L.flat().find((o) => o.kind === 'carry' && o.j === j); if (m < s.a) { const n = TRIPS.slice(0, j).filter((o, i) => o[0] === a && m < L.flat().find((q) => q.kind === 'carry' && q.j === i).a).length, [x, y] = PLACES[a].door; crate(ctx, cam, x - 0.2 + n * 1.4 - 1.3, y + 1.65, 0, 0, 0.8); } });
      A.forEach((a, i) => { if (a.o.kind !== 'charge' && m < L[i].at(-1).b && a.o.from !== a.o.to) glow(ctx, cam, way(a.o.from, a.o.to), HUE(i), { w: mini ? 1.4 : 2, a: 0.6, dash: a.o.kind === 'carry' ? undefined : [3, 5], halo: a.o.kind === 'carry' }); });
      A.map((a, i) => [a, i]).sort((p, q) => q[0].y - p[0].y).forEach(([a, i]) => robot(ctx, a, i, m, m >= L[i].at(-1).b)); if (!mini) table(ctx, m);
    },
  };
}
