// The logo: the initials A and M laid one over the other, as a small graph. The corners of the letters and the two points where they cross
// are the nodes; the two small arcs that hang between the crossings belong to both letters: the bar of the A and the valley of the M.
// With the pointer on it the net gives way like elastic, and a light flows down the A from its top to its feet, and from there up into the M
// and back to the middle; after that the letter nearest to the pointer stays bright. Resting on it opens a larger copy, whose nodes can be dragged.
// By itself the light runs every ten seconds or so, unless the animations are paused or the reader asked for less motion.
// The drawing at rest is RouteMark.astro, the style is in mark.css.

export const BOX = [48, 39], NODES = [[24, 3], [10.5, 36], [37.5, 36], [3, 10], [45, 10], [24, 30.4], [16.05, 22.43], [31.95, 22.43]]; // top of the A, two feet, two peaks of the M, its valley, two crossings
/** The strokes that the light follows, each from where it enters. */
export const STROKES = { a: [[0, 6, 1], [0, 7, 2], [6, 5], [7, 5]], m: [[1, 3, 6, 5], [2, 4, 7, 5]] };
const SAG = 0.95, ARC = { '6,5': -1, '7,5': 1 }; // the arcs hang below the straight line between their ends
export const curve = (ids, at = NODES) => ids.map((i, k) => { const [x, y] = at[i], p = `${x.toFixed(2)} ${y.toFixed(2)}`; if (!k) return `M${p}`; const [u, w] = at[ids[k - 1]], s = ARC[`${ids[k - 1]},${i}`]; if (!s) return `L${p}`; const l = Math.hypot(x - u, y - w) || 1; return `Q${((u + x) / 2 + (s * 2 * SAG * (y - w)) / l).toFixed(2)} ${((w + y) / 2 - (s * 2 * SAG * (x - u)) / l).toFixed(2)} ${p}`; }).join('');
const pairs = (ids) => ids.slice(1).map((b, k) => [ids[k], b]), LETTERS = { a: STROKES.a.flatMap(pairs), m: STROKES.m.flatMap(pairs) }, EDGES = [...pairs([1, 6, 0, 7, 2]), ...LETTERS.m];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), flow = (t) => t * t * t * (t * (6 * t - 15) + 10), far = (a, b) => Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
/** The light goes at the same pace along all the strokes of a letter: how far from its start each of them begins and ends, and when it passes every node. */
const PATHS = Object.entries(STROKES).flatMap(([k, l]) => l.map((ids) => { const from = k === 'a' && ids[0] > 5 ? far(0, 6) : 0; let s = from; const pass = ids.map((i, n) => { if (n) s += far(ids[n - 1], i); return [i, s]; }); return { k, ids, from, len: s - from, pass }; }));
const LONG = { a: far(0, 6) + far(6, 1), m: far(1, 3) + far(3, 6) + far(6, 5) }, SHOW = { a: [0, 2.1], m: [1.75, 4.6] }, END = 5.4, EVERY = 10.5; // seconds
const away = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], q = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y)); return Math.hypot(p[0] - a[0] - x * q, p[1] - a[1] - y * q); };

/** Brings one drawing to life. reach: how far the pointer pulls, in units of the drawing. */
export function graph(svg, { reach = 16, pull = 150 } = {}) {
  const all = (s) => [...svg.querySelectorAll(s)], net = all('.net path'), lit = all('.lit path'), hot = all('.hot path'), dots = all('.dot'), r0 = +dots[0].getAttribute('r'), zero = () => NODES.map(() => 0);
  const d = NODES.map(() => [0, 0]), v = NODES.map(() => [0, 0]), at = NODES.map((p) => [...p]); let on = zero(), beat = zero(), p = null, held = -1, stay = false, t = -1, idle = 0, glow = { a: 0, m: 0 }, raf = 0, last = 0;
  const front = (k) => (t < 0 ? LONG[k] : LONG[k] * flow(clamp((t - SHOW[k][0]) / (SHOW[k][1] - SHOW[k][0])))), begun = (k) => t < 0 || t > SHOW[k][0];
  function step(dt) {
    for (let i = 0; i < 8; i++) {
      if (i === held && p) { d[i] = [p[0] - NODES[i][0], p[1] - NODES[i][1]]; v[i] = [0, 0]; continue; }
      const f = [-42 * d[i][0] - 8 * v[i][0], -42 * d[i][1] - 8 * v[i][1]]; for (const [a, b] of EDGES) { const j = a === i ? b : b === i ? a : -1; if (j >= 0) for (const c of [0, 1]) f[c] += 32 * (d[j][c] - d[i][c]); }
      if (p && held < 0) { const x = p[0] - at[i][0], y = p[1] - at[i][1], q = Math.hypot(x, y); if (q < reach) { const w = pull * (1 - q / reach) ** 2 / Math.max(q, 2); f[0] += x * w; f[1] += y * w; } }
      for (const c of [0, 1]) { v[i][c] += f[c] * dt; d[i][c] += v[i][c] * dt; }
    }
    d.forEach((q, i) => { at[i] = [NODES[i][0] + q[0], NODES[i][1] + q[1]]; });
  }
  function light(dt) {
    let want = { a: 0, m: 0 }, pace = 2.6;
    if (t >= 0) {
      t += dt; idle += dt; want = { a: t < SHOW.m[0] + 0.5 || t > SHOW.m[1] ? 1 : 0, m: t > SHOW.m[0] ? 1 : 0 };
      if (t > END) { if (!p && !stay) t = -1; else if (p) { const near = (l) => Math.min(...LETTERS[l].map(([a, b]) => away(p, at[a], at[b]))), a = near('a'), m = near('m'); if (held < 0 && idle < 3 && Math.abs(a - m) >= 0.4) { want = a < m ? { a: 1, m: 0 } : { a: 0, m: 1 }; pace = 4; } } if (t >= 0 && idle > 9) { t = 0; idle = 0; glow.a = glow.m = 0; } } // nobody moves: it plays again
    }
    for (const l of ['a', 'm']) glow[l] += (want[l] - glow[l]) * (1 - Math.exp(-dt * (t >= 0 && t < 0.6 ? 9 : pace)));
    const lamp = zero(); for (const { k, pass } of PATHS) if (begun(k)) for (const [i, s] of pass) lamp[i] = Math.max(lamp[i], glow[k] * clamp((front(k) - s) / 4 + 0.5)); on = lamp;
    beat = beat.map((b, i) => { let w = 0; if (t >= 0 && t < END) for (const { k, pass } of PATHS) if (t > SHOW[k][0] && t < SHOW[k][1]) for (const [n, s] of pass) if (n === i) w = Math.max(w, Math.exp(-(((front(k) - s) / 3) ** 2))); return b + (w - b) * (1 - Math.exp(-dt * 10)); });
  }
  function draw() {
    net.forEach((e, n) => e.setAttribute('d', curve(NET[n], at)));
    PATHS.forEach(({ k, ids, from, len }, n) => {
      const s = curve(ids, at), q = begun(k) ? clamp((front(k) - from) / len) : 0, tail = 9 / len, moving = t > SHOW[k][0] && t < SHOW[k][1] && q > 0; lit[n].setAttribute('d', s); hot[n].setAttribute('d', s);
      lit[n].style.strokeDashoffset = 1 - q; lit[n].style.opacity = q > 0.002 ? glow[k].toFixed(3) : 0; hot[n].style.strokeDasharray = `${Math.min(tail, q).toFixed(4)} 3`; hot[n].style.strokeDashoffset = -Math.max(0, q - tail); // the bright head of the light
      hot[n].style.opacity = moving ? (clamp((1 - q) * 5) * clamp(q * 5) * 0.9).toFixed(3) : 0;
    });
    dots.forEach((o, i) => { o.setAttribute('cx', at[i][0].toFixed(2)); o.setAttribute('cy', at[i][1].toFixed(2)); o.setAttribute('r', (r0 * (1 + 0.45 * beat[i] + (i === held ? 0.5 : 0))).toFixed(2)); o.style.setProperty('--on', `${Math.round(on[i] * 100)}%`); });
  }
  const rest = () => t < 0 && !p && !stay && glow.a < 0.01 && glow.m < 0.01 && d.every((q, i) => Math.hypot(...q) < 0.02 && Math.hypot(...v[i]) < 0.05);
  function tick(dt) { for (let k = 0; k < 3; k++) step(Math.min(dt, 0.04) / 3); light(dt); if (rest()) { d.forEach((q, i) => { q[0] = q[1] = v[i][0] = v[i][1] = 0; at[i] = [...NODES[i]]; }); on = zero(); beat = zero(); glow = { a: 0, m: 0 }; } draw(); }
  function frame(now) { tick(clamp((now - last) / 1000, 0, 0.25)); /* on a slow device the light keeps its pace */ last = now; raf = rest() ? 0 : requestAnimationFrame(frame); }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, begin = () => { t = 0; idle = 0; glow = { a: 0, m: 0 }; };
  const place = (e) => { const m = svg.getScreenCTM(); return [(e.clientX - m.e) / m.a, (e.clientY - m.f) / m.d]; };
  return {
    play() { if (t < 0 || t > END) begin(); wake(); }, over(e) { p = place(e); idle = 0; if (t < 0) begin(); wake(); }, out() { if (held >= 0) return; p = null; wake(); },
    hold(e) { p = place(e); const q = at.map((o) => Math.hypot(o[0] - p[0], o[1] - p[1])), i = q.indexOf(Math.min(...q)); if (q[i] < 6) held = i; wake(); return held >= 0; }, drop() { held = -1; wake(); }, get held() { return held; },
    stop() { t = -1; wake(); }, // the light goes out
    keep(v) { stay = v; wake(); }, // stay lit without the pointer
    /** For the tests. */
    seek(dt) { cancelAnimationFrame(raf); raf = 0; for (let k = 0; k < dt; k += 1 / 60) tick(1 / 60); return { t, held, glow: { ...glow }, front: { a: front('a'), m: front('m') }, at: at.map((o) => [...o]), rest: rest() }; },
  };
}
/** The lines at rest: the M, and over it the A, whose bar is already there. */
export const NET = [[1, 3, 6, 5], [2, 4, 7, 5], [1, 6, 0, 7, 2]];

/** The logo of the header: small, and the larger copy that opens under it. */
export function start() {
  const brand = document.querySelector('.brand'), small = brand?.querySelector('.mark'), tile = document.querySelector('.mark-tile'), big = tile?.querySelector('.mark'); if (!small || !big || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const g = graph(small), G = graph(big, { reach: 14, pull: 120 }); let timer = 0, open = false; brand.graph = g; tile.graph = G;
  const show = (v) => { clearTimeout(timer); if (open === v) return; open = v; tile.classList.toggle('open', v); G.keep(v); if (v) G.play(); else { G.drop(); G.out(); } }, later = (v, ms) => { clearTimeout(timer); timer = setTimeout(show, ms, v); }, mouse = (f) => (e) => { if (e.pointerType !== 'touch') f(e); };
  brand.addEventListener('pointerenter', mouse(() => { g.play(); later(true, 260); })); brand.addEventListener('pointermove', mouse((e) => g.over(e))); brand.addEventListener('pointerleave', mouse(() => { g.out(); later(false, 220); }));
  tile.addEventListener('pointerenter', mouse(() => clearTimeout(timer))); tile.addEventListener('pointerleave', mouse(() => { G.out(); if (G.held < 0) later(false, 260); }));
  tile.addEventListener('pointermove', mouse((e) => G.over(e))); tile.addEventListener('pointerdown', mouse((e) => { if (G.hold(e)) { tile.setPointerCapture(e.pointerId); tile.classList.add('held'); e.preventDefault(); } }));
  for (const k of ['pointerup', 'pointercancel']) tile.addEventListener(k, (e) => { if (G.held < 0) return; G.drop(); tile.classList.remove('held'); if (!tile.contains(document.elementFromPoint(e.clientX, e.clientY))) { G.out(); later(false, 700); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); }); brand.addEventListener('focus', () => { if (brand.matches(':focus-visible')) g.play(); });
  let off = false; const still = () => off || document.documentElement.hasAttribute('data-still'), run = () => { if (!still() && !document.hidden && !open && !brand.matches(':hover')) g.play(); };
  setTimeout(() => { run(); setInterval(run, EVERY * 1000); }, 700); addEventListener('still', () => { if (still()) g.stop(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') { off = true; g.stop(); } });
}
