// "The route so far", on the home page: the map behind the steps of the career. The ground (streets, hills, sea, coasts) is drawn by scene.js; the
// route is drawn over it: a solid line along the streets of Naples for studies and positions, dashed flights to Cádiz and back for the visits.
import { sceneInSteps, createScene, world, project } from './scene.js';
import { colours, recolour, isDark } from './colours.js';
import { clamp, mix, ease, smooth, lens, fit, path, onScreen } from './camera.js';
import { panel, flightData, css } from './stage.js';
import { known, pacer } from './pace.js';

const FOV = 0.62, HALF = Math.tan(FOV / 2), STAY = 5; // STAY: seconds on each step while the route plays
/** The colours of the two themes, over those of colours.js. */
const OWN = { dark: { street: [0.16, 0.22, 0.5], lamp: [0.75, 0.62, 0.48], arc: [0, 0, 0] }, light: { bloom: 0.05, arc: [0, 0, 0] } };

/** The shortest way along the streets between two points of a city (km from its centre). */
function drive(net, a, b) {
  const near = ([x, y]) => { let b = 0, d = Infinity; for (let i = 0; i < net.n; i++) { const e = Math.hypot(net.X[i] - x, net.Y[i] - y); if (e < d && net.adj[i].length) { d = e; b = i; } } return b; }, s = near(a), t = near(b), D = new Float64Array(net.n).fill(Infinity), from = new Array(net.n), open = new Set([s]); D[s] = 0;
  while (open.size) { let u = -1; for (const i of open) if (u < 0 || D[i] < D[u]) u = i; open.delete(u); if (u === t) break; for (const e of net.adj[u]) { const v = e.u === u ? e.v : e.u, c = D[u] + e.L * (e.k <= 1 ? 0.8 : 1.3); if (c < D[v]) { D[v] = c; from[v] = e; open.add(v); } } }
  const out = []; for (let v = t; v !== s && from[v];) { const e = from[v], back = e.u === v, n = e.p.length / 2; for (let i = 0; i < n; i++) { const j = back ? i : n - 1 - i; out.push([e.p[2 * j], e.p[2 * j + 1], e.z[j]]); } v = back ? e.v : e.u; } return out.reverse();
}

export async function create(root, { calm }) {
  const $ = (s) => root.querySelector(s), box = $('.view'), canvas = $('.ground'), over = $('.lines'), ctx = over.getContext('2d'), words = $('.route-words'), play = $('[data-do="play"]');
  const steps = JSON.parse(root.dataset.steps), places = JSON.parse(root.dataset.places), rows = [...root.querySelectorAll('.stop')], spots = [...root.querySelectorAll('.spots li')];
  const data = await flightData(root.dataset.flight), C = colours(OWN); let scene;
  const options = () => [canvas, data, C, { bloom: 0.5, fov: FOV, maskSize: innerWidth < 800 ? 1024 : 2048, scale: known(), wide: 0.95, looks: {} }];
  scene = await sceneInSteps(...options()); if (!scene) return null;
  const naples = scene.cities.naples, P = Object.fromEntries(Object.entries(places).map(([k, p]) => [k, world(p.lat, p.lon)])), Z = 1.7, high = (id, q) => { const c = id === 'cadiz' ? scene.cities.cadiz : naples; return c.H.at(q[0] - c.at[0], q[1] - c.at[1]) * Z; };
  const local = (q) => [q[0] - naples.at[0], q[1] - naples.at[1]], streets = drive(naples.net, local(P.campus), local(P.porto)).map(([x, y, z]) => [x + naples.at[0], y + naples.at[1], z * Z + 0.012]);
  const flight = (a, b, h, side) => { const n = 90, dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1]; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = 4 * t * (1 - t); return [P[a][0] + dx * t - dy * side * w, P[a][1] + dy * t + dx * side * w, h * w + mix(high(a, P[a]), high(b, P[b]), t)]; }); };

  // the legs of the route: from the place of each step to the place of the next one
  const legs = []; let base = 'campus'; steps.forEach((s, i) => { if (s.kind === 'visiting') { const out = flight(base, 'cadiz', 230 + 90 * legs.filter((l) => l.fly).length, legs.some((l) => l.fly) ? 0.05 : -0.03); legs.push({ i, pts: out, fly: true }); } else if (s.at !== base) { legs.push({ i, pts: s.at === 'porto' ? streets : [...streets].reverse(), fly: false }); base = s.at; } });
  for (const l of legs) { l.cum = [0]; for (let k = 1; k < l.pts.length; k++) l.cum.push(l.cum[k - 1] + Math.hypot(l.pts[k][0] - l.pts[k - 1][0], l.pts[k][1] - l.pts[k - 1][1])); l.len = l.cum[l.cum.length - 1]; }
  const at = (l, t) => { const s = clamp(t) * l.len; let i = 1; while (i < l.pts.length - 1 && l.cum[i] < s) i++; const k = clamp((s - l.cum[i - 1]) / (l.cum[i] - l.cum[i - 1] || 1)); return { p: l.pts[i - 1].map((v, q) => mix(v, l.pts[i][q], k)), i }; };

  let W = 1, H = 1, dpr = 1, cam, whole, fly = null, sel = -1, on = false, run = 0, last = 0, time = 0, playing = 0, mid = 0, low = 0, turn = 0, ink = {}, begun = false;
  const beside = () => getComputedStyle(root).getPropertyValue('--beside').trim() === '1';
  const VIEW = { campus: { dist: 3.9, pitch: 56, bearing: 52 }, porto: { dist: 3.7, pitch: 55, bearing: -28 }, cadiz: { dist: 9.5, pitch: 52, bearing: -52 } };
  const view = (i) => (i < 0 ? whole : { x: P[steps[i].at][0], y: P[steps[i].at][1], sx: mid, sy: low, ...VIEW[steps[i].at], bearing: VIEW[steps[i].at].bearing + (steps.slice(0, i).filter((s) => s.at === steps[i].at).length % 4) * 16 });
  const paint = () => { ink = { truck: css(root, '--warm'), drone: css(root, '--drone'), line: css(root, '--accent'), paper: css(root, '--paper'), text: css(root, '--ink') }; };
  function layout() {
    W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; dpr = Math.min(devicePixelRatio || 1, 2); scene.resize(W, H, devicePixelRatio || 1); over.width = W * dpr; over.height = H * dpr;
    const l = beside() ? clamp(words.getBoundingClientRect().right - box.getBoundingClientRect().left, 0, W * 0.62) : 0; mid = l / W; low = beside() ? 0 : -0.1; paint();
    whole = fit([P.campus, P.cadiz, ...legs.filter((q) => q.fly).map((q) => q.pts[45]).map((p) => [p[0], p[1] + p[2] * 0.4])], { l: (l + (beside() ? 60 : 40)) / W, r: 1 - (beside() ? 150 : 74) / W, t: 0.26, b: 0.7 }, { pitch: 38, bearing: -6, sx: mid, sy: 0 }, HALF, W / H);
    cam = view(sel); fly = null; picture();
  }
  /** Goes to a step: the camera flies there, and the truck or the drone with it. */
  function go(i, quick) {
    if (i === sel) return; const before = sel; sel = i; const B = view(i); turn = 0;
    if (calm || quick || !on) { cam = B; fly = null; } else { const w = path(cam, B, { rho: 1.25 }), leg = legs.find((l) => l.i === i && i === before + 1); fly = { t: 0, way: w, T: clamp(w.S * 0.62, 1.4, 4.6), leg, to: B, turn: 0 }; }
    rows.forEach((r, k) => { r.classList.toggle('open', k === i); r.classList.toggle('past', i >= 0 && k <= i); r.querySelector('button').setAttribute('aria-current', k === i ? 'step' : 'false'); }); root.classList.toggle('chosen', i >= 0);
    spots.forEach((s) => s.classList.toggle('sel', i >= 0 && s.dataset.at === steps[i].at)); if (!run) picture();
  }
  const stop = () => { playing = 0; root.classList.remove('playing'); play.lastElementChild.textContent = 'Play the route'; };
  const begin = () => { begun = true; playing = STAY; root.classList.add('playing'); play.lastElementChild.textContent = 'Stop'; go(-1, !on); go(0); };
  play.addEventListener('click', () => (playing ? stop() : begin()));
  rows.forEach((r, i) => { r.addEventListener('click', () => { begun = true; stop(); go(i); }); });

  function step(dt) {
    time += dt; if (fly) { fly.t = clamp(fly.t + dt / fly.T); cam = fly.way(ease(fly.t)); if (fly.t >= 1) { cam = { ...fly.to }; fly = null; } } else if (sel >= 0) cam.bearing += dt * 1.1; // a slow turn around the place
    if (playing && !fly && (playing -= dt) <= 0) { if (sel + 1 < steps.length) { playing = STAY; go(sel + 1); } else { stop(); go(-1); } }
  }
  function line(l, M, upto, a) {
    const { p, i } = at(l, upto), pts = [...l.pts.slice(0, i), p]; ctx.beginPath(); let pen = false; for (const q of pts) { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2]); if (s[2] <= 0.05) { pen = false; continue; } const x = (s[0] + 1) / 2 * W, y = (1 - s[1]) / 2 * H; pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; }
    ctx.lineJoin = ctx.lineCap = 'round'; const c = l.fly ? ink.drone : ink.truck; ctx.strokeStyle = c; for (const [w, b] of l.fly ? [[7, 0.12], [2.2, 1]] : [[10, 0.16], [3.2, 1]]) { ctx.setLineDash(l.fly && w < 5 ? [5, 6] : []); ctx.lineWidth = w; ctx.globalAlpha = a * b; ctx.stroke(); } ctx.setLineDash([]); ctx.globalAlpha = 1; return p;
  }
  const put = (M, q) => { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2]); return [(s[0] + 1) / 2 * W, (1 - s[1]) / 2 * H, s[2]]; };
  function token(M, q, drone) {
    const [x, y, w] = put(M, q); if (w < 0.05) return; ctx.save(); ctx.translate(x, y - (drone ? 0 : 7)); const c = drone ? ink.drone : ink.truck; ctx.fillStyle = c; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = c;
    if (drone) { ctx.lineCap = 'round'; ctx.beginPath(); for (const [a, b] of [[-5, -5], [5, -5]]) { ctx.moveTo(a, b); ctx.lineTo(-a, -b); } ctx.stroke(); for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { ctx.beginPath(); ctx.arc(a, b, 2.9 + 0.5 * Math.sin(time * 30 + a), 0, 7); ctx.fill(); } } else { ctx.beginPath(); ctx.roundRect(-8.5, -5, 10, 9, 1.5); ctx.roundRect(2.5, -2, 6, 6, 1.5); ctx.fill(); ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 1.5; for (const a of [-4.5, 4.5]) { ctx.beginPath(); ctx.arc(a, 4.5, 2.2, 0, 7); ctx.fill(); ctx.stroke(); } }
    ctx.restore();
  }
  function picture() {
    if (!whole) return null; const far = smooth(30, 500, cam.dist), M = scene.draw({ cam: lens(cam), t: time, front: { naples: 99, cadiz: 99 }, dawn: 0, sunAz: 0, sunEl: 0, arc: 0, route: 0 }); if (!M) return M;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const moving = fly?.leg;
    for (const l of legs) { const done = sel < 0 || l.i < sel || (l.i === sel && !moving), now = moving === l; if (l.fly && !done && !now) continue; line(l, M, now ? ease(clamp(fly.t * 1.05)) : 1, now ? 1 : done ? (l.fly ? mix(0.75, 1, far) : 1) : 0.28); }
    if (sel >= 0) { if (moving) token(M, at(moving, ease(clamp(fly.t * 1.05))).p, moving.fly); else { const s = steps[sel], q = P[s.at], visit = s.kind === 'visiting'; token(M, [q[0], q[1], high(s.at, q) + (visit ? cam.dist * (0.045 + 0.004 * Math.sin(time * 2)) : 0.012)], visit); } }
    spots.forEach((e) => { const id = e.dataset.at, [x, y, w] = put(M, [...P[id], high(id, P[id])]), away = id === 'porto' && cam.dist > 60, out = w < 0.05 || x < -20 || x > W + 20 || y < 0 || y > H + 20 || away; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.classList.toggle('out', out); e.classList.toggle('far', cam.dist > 60); }); return M;
  }
  const lighter = pacer(() => scene, picture, () => scene.resize(W, H, devicePixelRatio || 1)), keep = new URLSearchParams(location.search).has('keep');
  function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; step(dt); picture(); if (!keep) lighter(); run = on && !scene.gl.isContextLost() ? requestAnimationFrame(frame) : 0; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(run); run = 0; });
  canvas.addEventListener('webglcontextrestored', () => { const s = createScene(...options()); if (!s) return; scene = s; layout(); if (on) { last = performance.now(); run ||= requestAnimationFrame(frame); } });
  // the route plays by itself once, when the reader can see most of the map
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun && !calm && !document.documentElement.hasAttribute('data-still')) setTimeout(() => { if (on && !begun) begin(); }, 700); }, { threshold: 0.55 }).observe(box);
  layout();
  return {
    layout, park: () => scene.park(), recolour() { recolour(C, OWN); paint(); if (!run) picture(); }, rest() { if (playing) stop(); },
    show(v) { on = v; if (v) { last = performance.now(); if (!run && !scene.gl.isContextLost()) run = requestAnimationFrame(frame); } else { cancelAnimationFrame(run); run = 0; if (fly) { cam = { ...fly.to }; fly = null; picture(); } } },
    /** For the still pictures and the tests. */
    seek({ select: i, t }) { cancelAnimationFrame(run); run = 0; begun = true; if (t !== undefined) time = t; if (i !== undefined) { sel = -2; go(i, true); } picture(); scene.gl.finish(); }, get selected() { return sel; },
  };
}
panel('route', create);
