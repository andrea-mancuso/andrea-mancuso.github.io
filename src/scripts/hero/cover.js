// Third scene: where to open services so that everybody has one within a fifteen-minute walk, along the real streets. The smallest number of services is
// found by an exact search (branch and bound on the set covering problem). With the pointer the reader opens a service of their own.
import { reach, locate } from '../city/engine.js';
import { clamp, out, dice, dot, ring, box, free } from './map.js';
import { PEN } from './pens.js';

const WALK = 15, EACH = 1.5, STAY = 4.2; // minutes on foot; seconds for each service, and for the finished picture

/** The fewest sets that cover everything. sets[i]: the points that site i covers. Returns the sites and whether no smaller number is possible. */
export function fewest(sets, n, cap = 150000) {
  const has = sets.map((l) => { const b = new Uint8Array(n); for (const i of l) b[i] = 1; return b; }), by = Array.from({ length: n }, (_, i) => sets.flatMap((_, s) => (has[s][i] ? [s] : [])));
  const count = new Uint8Array(n), most = Math.max(...sets.map((l) => l.length)); let best = null, steps = 0;
  const put = (s, d) => { let c = 0; for (const i of sets[s]) { if (d > 0 ? !count[i]++ : !--count[i]) c++; } return c; };
  (function go(picked, left) {
    if (!left) { if (!best || picked.length < best.length) best = [...picked]; return; }
    if (steps++ > cap || (best && picked.length + Math.ceil(left / most) >= best.length)) return;
    let p = -1; for (let i = 0; i < n; i++) if (!count[i] && (p < 0 || by[i].length < by[p].length)) p = i;
    const gain = (s) => sets[s].reduce((c, i) => c + !count[i], 0); for (const [s] of by[p].map((s) => [s, gain(s)]).sort((a, b) => b[1] - a[1])) { picked.push(s); go(picked, left - put(s, 1)); put(s, -1); picked.pop(); }
  })([], n);
  return { sites: best || [], proven: steps <= cap };
}

export function coverScene(g, calm) {
  let v, need = [], open = [], t = 0, proven = true, mine = null, layer = null, baked = 0, sites = [];
  const at = (i) => ({ e: g.eid[g.off[i]], s: g.U[g.eid[g.off[i]]] === i ? 0 : g.L[g.eid[g.off[i]]], x: g.X[i], y: g.Y[i], d: 0 });
  /** The streets within the walk, in bands of half a minute, ready to be drawn. */
  function bands(T, limit = WALK, mineOnly = () => true) {
    const l = Array.from({ length: limit * 2 }, () => new Path2D()), cost = (e) => (g.C[e] === 6 ? 0 : g.C[e] === 4 ? g.L[e] / 40 : g.L[e] / 75);
    for (const u of T.order) if (mineOnly(u)) for (let a = g.off[u]; a < g.off[u + 1]; a++) {
      const e = g.eid[a], w = cost(e); if (!w) continue; const fwd = g.U[e] === u, o = fwd ? g.V[e] : g.U[e]; if (mineOnly(o) && (T.D[o] < T.D[u] || (T.D[o] === T.D[u] && o < u))) continue;
      const n = g.PO[e + 1] - g.PO[e], stop = T.D[u] + w <= limit ? 1 : (limit - T.D[u]) / w, pt = (i) => v.cam.at(g.PX[fwd ? g.PO[e] + i : g.PO[e + 1] - 1 - i], g.PY[fwd ? g.PO[e] + i : g.PO[e + 1] - 1 - i]);
      const p = l[Math.min(l.length - 1, Math.floor((T.D[u] + w * stop / 2) * 2))]; let q = pt(0); p.moveTo(q[0], q[1]); const m = Math.max(1, Math.ceil((n - 1) * stop)); for (let i = 1; i <= m; i++) { q = pt(i); p.lineTo(q[0], q[1]); }
    }
    return l;
  }
  const paint = (ctx, l, front, rgb, a) => { const n = Math.min(l.length, Math.ceil(front * l.length)); for (const [w, b] of v.phone ? [[3.4, 0.13], [1.1, 0.8]] : [[5.5, 0.12], [1.5, 0.8]]) { ctx.lineWidth = w; ctx.lineCap = 'round'; for (let i = 0; i < n; i++) { ctx.strokeStyle = `rgba(${rgb},${(a * b * (1 - 0.55 * i / l.length)).toFixed(3)})`; ctx.stroke(l[i]); } } };

  function prepare() {
    const u = dice(41), ok = []; for (let i = 0; i < g.n; i++) { if (g.off[i + 1] - g.off[i] < 2 || g.C[g.eid[g.off[i]]] === 6) continue; const [x, y] = v.cam.at(g.X[i], g.Y[i]); if (x > v.l && x < v.r && y > v.t && y < v.b) ok.push([i, x, y]); }
    for (let i = ok.length; i > 1;) { const j = Math.floor(u() * i--); [ok[i], ok[j]] = [ok[j], ok[i]]; }
    const spread = (l, gap, max) => { const got = []; for (const c of l) { if (got.length >= max) break; if (got.every((o) => Math.hypot(o[1] - c[1], o[2] - c[2]) > gap)) got.push(c); } return got; };
    sites = spread(ok.filter((c) => free(v, c[1], c[2], 16)), v.phone ? 26 : 44, 70).map(([i, x, y]) => ({ i, x, y, T: reach(g, at(i), WALK) }));
    const all = spread(ok, v.phone ? 11 : 17, 520), near = (i) => sites.flatMap((s, k) => (s.T.D[i] <= WALK ? [k] : [])); need = all.map(([i, x, y]) => ({ i, x, y, near: near(i) })).filter((d) => d.near.length);
    const sets = sites.map(() => []); need.forEach((d, i) => d.near.forEach((k) => sets[k].push(i))); const r = fewest(sets, need.length); proven = r.proven;
    // the one that reaches most people opens first
    const left = new Set(need.keys()), rest = [...r.sites]; open = []; while (rest.length) { rest.sort((a, b) => sets[b].filter((i) => left.has(i)).length - sets[a].filter((i) => left.has(i)).length); const k = rest.shift(), s = sites[k]; sets[k].forEach((i) => left.delete(i)); open.push({ ...s, upto: need.length - left.size }); }
    // every street takes the colour of the service that is nearest on foot
    const near2 = new Int8Array(g.n).fill(-1), D = new Float64Array(g.n).fill(Infinity); open.forEach((s, k) => { for (const u of s.T.order) if (s.T.D[u] < D[u]) { D[u] = s.T.D[u]; near2[u] = k; } }); open.forEach((s, k) => { s.bands = bands(s.T, WALK, (u) => near2[u] === k); });
    need.forEach((d) => { d.when = Math.min(...open.map((s, k) => (s.T.D[d.i] <= WALK ? 1 + EACH * k + 0.2 + s.T.D[d.i] / WALK * 1.1 : Infinity))); d.k = near2[d.i]; }); recolour();
    sites.sort((a, b) => a.y - b.y); layer = null; baked = 0;
  }
  /** Gives each service its colour, and people and streets the colour of theirs. */
  function recolour() { open.forEach((s, k) => { s.rgb = PEN.hues[k % PEN.hues.length]; }); need.forEach((d) => { d.rgb = open[d.k]?.rgb ?? PEN.site; }); layer = null; baked = 0; }
  const last = () => 1 + EACH * open.length + 0.6;
  return {
    id: 'cover', get progress() { return clamp(t / (last() + STAY)); }, get over() { return t >= last() + STAY; },
    layout(view) { v = view; prepare(); if (calm) t = last() + 1; }, start(still = calm) { t = still ? last() + 1 : 0; mine = null; layer = null; baked = 0; }, step(dt) { t += dt; }, recolour,
    get caption() {
      if (mine) return `Your service: ${Math.round(100 * mine.n / need.length)}% within a ${WALK}-minute walk`;
      const k = clamp(Math.floor((t - 1) / EACH) + 1, 0, open.length); if (t >= last()) return `${open.length} services reach everybody${proven ? `, ${open.length - 1} would not` : ''}`;
      return k ? `${k} ${k === 1 ? 'service' : 'services'}: ${Math.floor(100 * open[k - 1].upto / need.length)}% within a ${WALK}-minute walk` : `Where should the services go?`;
    },
    hint: 'Move over the map to try a service of your own', touchHint: 'Touch the map to try a service of your own',
    anchors: () => (open.length ? [...open.map((s) => [s.x, s.y - 6, s.rgb, 6]), ...need.filter((_, i) => i % 9 === 0).map((d) => [d.x, d.y, d.rgb, 2])] : []),
    /** The reader's own service, on the street nearest to the pointer. */
    pointer(x, y) { if (x === null) { mine = null; return; } if (!(x > v.l - 40 && y < v.b + 20)) { mine = null; return; } const p = locate(g, ...v.cam.ground(x, y), 260); if (!p) { mine = null; return; } const T = reach(g, p, WALK), q = v.cam.at(p.x, p.y); mine = { x: q[0], y: q[1], gx: p.x, gy: p.y, k: q[2], T, bands: bands(T), n: need.filter((d) => T.D[d.i] <= WALK).length }; },
    click(x, y) { this.pointer(x, y); return !!mine; },
    draw(ctx, time) {
      // what has already spread is kept in a picture, so that only the last service is drawn line by line
      const n = open.filter((_, k) => t > 1 + EACH * k + 1.5).length, dpr = ctx.getTransform().a, dim = mine ? 0.32 : 1;
      if (n && (!layer || baked < n)) { if (!layer) { layer = document.createElement('canvas'); layer.width = ctx.canvas.width; layer.height = ctx.canvas.height; layer.getContext('2d').scale(dpr, dpr); baked = 0; } const c = layer.getContext('2d'); for (; baked < n; baked++) paint(c, open[baked].bands, 1, open[baked].rgb, 1); }
      if (n && layer) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha *= dim; ctx.drawImage(layer, 0, 0); ctx.restore(); }
      open.forEach((s, k) => { const e = (t - 1 - EACH * k - 0.15) / 1.3; if (k >= n && e > 0) paint(ctx, s.bands, e, s.rgb, dim); });
      if (mine) paint(ctx, mine.bands, 1, PEN.mine, 0.95);
      for (const d of need) { const on = t > d.when, pop = on ? 1 + 1.4 * Math.max(0, 1 - (t - d.when) * 3) : 1, hit = mine && mine.T.D[d.i] <= WALK; dot(ctx, d.x, d.y, (v.phone ? 1.3 : 1.9) * (hit ? 1.4 : pop), hit ? PEN.mine : on ? d.rgb : PEN.idle, (hit ? 1 : on ? 0.95 * (mine ? 0.45 : 1) : 0.5) * clamp(t * 3)); }
      for (const s of sites) { const a = 0.55 * clamp(t * 2 - 0.3) * (1 - clamp((t - last()) / 0.8) * 0.75); if (a > 0) { ctx.strokeStyle = `rgba(${PEN.site},${a})`; ctx.lineWidth = 1; ctx.save(); ctx.translate(s.x, s.y); ctx.scale(1, 0.72); ctx.rotate(Math.PI / 4); ctx.strokeRect(-3, -3, 6, 6); ctx.restore(); } }
      const pin = (x, y, k, rgb, e) => { const m = (v.phone ? 0.75 : 1) / k, h = out(e); ring(ctx, v.cam, x, y, 15 * m, rgb, 0.9 * h, 1.5, 0.2); box(ctx, v.cam, x, y, 0.75, 11 * m, 11 * m, 24 * m * h, rgb); const top = v.cam.at(x, y, 24 * m * h); dot(ctx, top[0], top[1], v.phone ? 2 : 2.6, PEN.lamp, h, 4); };
      open.map((s, k) => [s, k]).sort((a, b) => a[0].y - b[0].y).forEach(([s, k]) => { const e = (t - 1 - EACH * k) / 0.45; if (e > 0) { const q = v.cam.at(g.X[s.i], g.Y[s.i]); pin(g.X[s.i], g.Y[s.i], q[2], s.rgb, e); if (e < 4) ring(ctx, v.cam, g.X[s.i], g.Y[s.i], (12 + e * 16) / q[2], s.rgb, 0.7 * (1 - e / 4), 2); } });
      if (mine) pin(mine.gx, mine.gy, mine.k, PEN.mine, 1);
    },
  };
}
