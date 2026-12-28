// "The route so far", on the home page: the map behind the steps of the career. The ground (streets, hills, sea, coasts) is drawn by scene.js; the
// route is drawn over it: a solid line along the streets of Naples for studies and positions, dashed flights to Cádiz and back for the visits.
// A visit: the camera rises until both cities are in the picture, the drone leaves the truck and crosses the sea, and only then the camera goes
// down to Cádiz; the same on the way home. Meanwhile a light runs along the line beside the steps, which stays lit as far as the route has gone.
import { sceneInSteps, createScene, world, project } from './scene.js';
import { colours, recolour, isDark } from './colours.js';
import { clamp, mix, ease, smooth, lens, fit, path, onScreen } from './camera.js';
import { panel, flightData, css } from './stage.js';
import { known, pacer } from './pace.js';

const FOV = 0.62, HALF = Math.tan(FOV / 2), STAY = 4.6, FLIGHT = 3.2; // seconds: on each step while the route plays, and over the sea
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
  const flight = (a, b, h, side) => { const n = 120, dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1]; return Array.from({ length: n + 1 }, (_, i) => { const t = (1 - Math.cos(Math.PI * i / n)) / 2, w = 4 * t * (1 - t); return [P[a][0] + dx * t - dy * side * w, P[a][1] + dy * t + dx * side * w, h * w + mix(high(a, P[a]), high(b, P[b]), t)]; }); };

  // the truck goes along one way through Naples (0: campus, 1: porto); every visit has a flight out and a flight home, from the place where the truck is
  const track = (pts, more) => { const l = { pts, cum: [0], a: 1, ...more }; for (let k = 1; k < pts.length; k++) l.cum.push(l.cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); l.len = l.cum[l.cum.length - 1]; return l; };
  const road = track(streets), visits = []; let base = 'campus'; const homes = steps.map((s, i) => { if (s.kind === 'visiting') { const n = visits.length, h = 210 + 95 * n; visits.push({ i, out: track(flight(base, 'cadiz', h, n ? 0.1 : 0.03), { fly: true, i }), back: track(flight('cadiz', base, h * 0.8, n ? 0.13 : 0.06), { fly: true, i, home: true }) }); } else base = s.at; return base === 'porto' ? 1 : 0; });
  const flights = visits.flatMap((v) => [v.out, v.back]);
  const at = (l, t) => { const s = clamp(t) * l.len; let i = 1; while (i < l.pts.length - 1 && l.cum[i] < s) i++; const k = clamp((s - l.cum[i - 1]) / (l.cum[i] - l.cum[i - 1] || 1)); return { p: l.pts[i - 1].map((v, q) => mix(v, l.pts[i][q], k)), i }; };

  let W = 1, H = 1, dpr = 1, cam, whole, fly = null, sel = -1, on = false, run = 0, last = 0, time = 0, playing = 0, mid = 0, low = 0, ink = {}, begun = false, size = '';
  let truck = homes[homes.length - 1], drone = null, reach = steps.length; // where they are now. drone: null on the truck, or { l: a flight, u: how much of it }. reach: the steps done, as a number that grows from one step to the next
  const beside = () => getComputedStyle(root).getPropertyValue('--beside').trim() === '1';
  const VIEW = { campus: { dist: 3.9, pitch: 56, bearing: 52 }, porto: { dist: 3.7, pitch: 55, bearing: -28 }, cadiz: { dist: 9.5, pitch: 52, bearing: -52 } };
  const view = (i) => (i < 0 ? whole : { x: P[steps[i].at][0], y: P[steps[i].at][1], sx: mid, sy: low, ...VIEW[steps[i].at], bearing: VIEW[steps[i].at].bearing + (steps.slice(0, i).filter((s) => s.at === steps[i].at).length % 4) * 16 });
  const paint = () => { ink = { truck: css(root, '--warm'), drone: css(root, '--drone'), line: css(root, '--accent'), paper: css(root, '--paper'), text: css(root, '--ink') }; };
  function layout() {
    const now = [box.clientWidth, box.clientHeight, devicePixelRatio, innerWidth].join(); if (!box.clientWidth || !box.clientHeight) return; if (now === size) return trail(); // only the words have changed: a step has opened, and the move goes on
    size = now; W = box.clientWidth; H = box.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2); scene.resize(W, H, devicePixelRatio || 1); over.width = W * dpr; over.height = H * dpr;
    const l = beside() ? clamp(words.getBoundingClientRect().right - box.getBoundingClientRect().left, 0, W * 0.62) : 0; mid = l / W; low = beside() ? 0 : -0.1; paint();
    whole = fit([P.campus, P.cadiz, ...flights.map((l) => l.pts[60]).map((p) => [p[0], p[1] + p[2] * 0.4])], { l: (l + (beside() ? 60 : 40)) / W, r: 1 - (beside() ? 150 : 74) / W, t: 0.26, b: 0.7 }, { pitch: 38, bearing: -6, sx: mid, sy: 0 }, HALF, W / H);
    land(); cam = view(sel); picture(); trail();
  }
  /** The line beside the steps, lit as far as the route has gone, with a light at its end while it moves. */
  const ol = $('.route'), head = $('.route .head'), ways = rows.map((r) => r.querySelector('.way')), loops = rows.map((r) => r.querySelector('.loop')), lit = new Map();
  const light = (e, v) => { if (e && lit.get(e) !== v) { lit.set(e, v); e.style.setProperty('--f', v.toFixed(4)); } };
  function trail() {
    const n = steps.length, k = Math.min(Math.floor(reach + 1e-6), n - 1), g = clamp(reach - k), out = loops[k + 1], back = loops[k], w = ways[k], y0 = w.offsetTop, h = w.offsetHeight || 1; let x = 0, y, tone;
    const J = back ? clamp((back.offsetTop + back.offsetHeight - y0) / h) : 1, f = out ? clamp(g / 0.25) : back && J < 1 ? (g < 0.8 ? g / 0.8 * J : mix(J, 1, (g - 0.8) / 0.2)) : g, share = back ? clamp(g / (J < 1 ? 0.8 : 1)) : 0;
    ways.forEach((e, i) => light(e, i < k ? 1 : i > k ? 0 : f)); loops.forEach((e, i) => light(e, i < k ? 1 : i === k ? 0.5 + share / 2 : i === k + 1 ? clamp((g - 0.25) / 0.75) / 2 : 0));
    rows.forEach((r, i) => r.classList.toggle('ahead', i > reach + 0.03));
    const round = (e, v) => { const a = e.offsetWidth, b = e.offsetHeight, r = Math.min(38, a, b / 2), q = v * b, d = Math.min(q, b - q); x = d < r ? a - r + Math.sqrt(r * r - (r - d) ** 2) : a; y = e.parentElement.offsetTop + e.offsetTop + q; tone = 'var(--drone)'; };
    if (out && g > 0.25) round(out, clamp((g - 0.25) / 0.75) / 2); else if (back && share < 1) round(back, 0.5 + share / 2); else { y = rows[k].offsetTop + y0 + f * h; tone = rows[k].style.getPropertyValue('--c'); }
    head.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; head.style.setProperty('--c', tone); ol.classList.toggle('moving', !!fly && fly.s0 !== fly.s1);
  }
  const over0 = () => drone && !(drone.l.home ? drone.u >= 1 : drone.u <= 0); // the drone is not on the truck
  /** Goes to a step (-1: the whole route). The truck drives there; to and from a visit the drone flies, whatever the step the reader comes from. */
  function go(i, quick) {
    if (i === sel) return; sel = i; const B = view(i), visit = i >= 0 && visits.find((v) => v.i === i), away = over0(), home = i < 0 ? truck : homes[i], s1 = i < 0 ? steps.length : i;
    let air = null; if (!away) drone = null;
    if (visit) { if (!away) air = { l: visit.out, from: 0, to: 1 }; else if (drone.l.home ? drone.u > 0 : drone.u < 1) air = { l: drone.l, from: drone.u, to: drone.l.home ? 0 : 1 }; }
    else if (away) air = drone.l.home || drone.u < 1 ? { l: drone.l, from: drone.u, to: drone.l.home ? 1 : 0 } : { l: visits.find((v) => v.out === drone.l).back, from: 0, to: 1 };
    fly = { t: 0, s0: reach, s1, to: B, visit, d0: truck, d1: home };
    if (!air) { fly.way = path(cam, B, { rho: 1.25 }); fly.T = clamp(fly.way.S * 0.62, 1.4, 4.6); if (fly.d0 !== fly.d1) fly.T = Math.max(fly.T, 3); fly.t2 = 0; fly.T2 = fly.T; }
    else {
      const up = path(cam, whole, { rho: 1.25 }), T1 = clamp(up.S * 0.4, 0, 2.1), t0 = T1 * 0.8, T = Math.max(0.5, FLIGHT * Math.abs(air.to - air.from)), t2 = t0 + T - 0.25, down = i < 0 ? null : path(whole, B, { rho: 1.25 }), T2 = down ? clamp(down.S * 0.45, 1.8, 2.4) + (home === truck || visit ? 0 : 1) : 0.3;
      Object.assign(fly, { air: { ...air, t0, T }, up, T1, way: down, t2, T2, T: t2 + T2 });
    }
    if (calm || quick || !on) land(); else trail();
    rows.forEach((r, k) => { r.classList.toggle('open', k === i); r.querySelector('button').setAttribute('aria-current', k === i ? 'step' : 'false'); });
    if (!run) { picture(); trail(); }
  }
  const stop = () => { playing = 0; root.classList.remove('playing'); play.lastElementChild.textContent = 'Play the route'; };
  const begin = () => { begun = true; playing = STAY; root.classList.add('playing'); play.lastElementChild.textContent = 'Stop'; if (sel === 0) { land(); reach = 0; trail(); } go(0); };
  play.addEventListener('click', () => (playing ? stop() : begin()));
  rows.forEach((r, i) => { r.addEventListener('click', () => { begun = true; stop(); go(i); }); });

  /** The move at a moment: camera, truck, drone and the light beside the steps. */
  function move() {
    const f = fly, { air } = f, t = f.t, q2 = clamp((t - f.t2) / f.T2); let Q;
    cam = !air ? f.way(ease(q2)) : t < f.T1 ? f.up(ease(t / f.T1)) : f.way && t > f.t2 ? f.way(ease(q2)) : { ...whole };
    if (air) { const u = ease(clamp((t - air.t0) / air.T)); drone = { l: air.l, u: mix(air.from, air.to, u) }; const w = 0.25 * clamp(air.t0 / 0.8); Q = f.visit ? w * clamp(t / (air.t0 || 1e-6)) + (1 - w) * u : f.way ? 0.8 * u + 0.2 * ease(q2) : u; if (f.visit && t >= air.t0) truck = f.d1; } else Q = ease(q2);
    if (!f.visit) truck = mix(f.d0, f.d1, air ? ease(clamp((q2 - 0.25) / 0.75)) : ease(q2)); reach = mix(f.s0, f.s1, Q);
  }
  /** Ends the move at once. */
  function land() { if (!fly) return; const f = fly; fly = null; cam = { ...f.to }; truck = f.d1; reach = f.s1; drone = f.visit ? { l: f.visit.out, u: 1 } : null; for (const l of flights) l.a = seen(l); }
  const seen = (l) => (drone?.l === l ? 1 : sel < 0 || l.i < sel || (l.i === sel && !l.home) ? (fly?.air ? 0.4 : 0.8) : 0); // how clear a flight is
  function step(dt) {
    time += dt; const was = fly; if (fly) { fly.t += dt; if (fly.t >= fly.T) land(); else move(); trail(); } else if (sel >= 0) cam.bearing += dt * 1.1; // a slow turn around the place
    for (const l of flights) { const a = seen(l); l.a = l.a < a ? Math.min(a, l.a + dt * 2.5) : Math.max(a, l.a - dt * 2.5); }
    if (playing && !was && (playing -= dt) <= 0) { if (sel + 1 < steps.length) { playing = steps[sel + 1].kind === 'visiting' || steps[sel]?.kind === 'visiting' ? STAY - 1.2 : STAY; go(sel + 1); } else { stop(); go(-1); } }
  }
  const hover = () => cam.dist * (0.045 + 0.004 * Math.sin(time * 2)) * smooth(90, 14, cam.dist), lift = (l, t) => (l.fly ? hover() * clamp(1 - (l.home ? t : 1 - t) * 40) : 0); // over Cádiz the drone stays in the air
  function line(l, M, upto, a) {
    if (a < 0.01 || upto <= 0) return; const { p, i } = at(l, upto), pts = [...l.pts.slice(0, i), p]; ctx.beginPath(); let pen = false; pts.forEach((q, k) => { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2] + lift(l, k === i ? upto : l.cum[k] / l.len)); if (s[2] <= 0.05) { pen = false; return; } const x = (s[0] + 1) / 2 * W, y = (1 - s[1]) / 2 * H; pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; });
    ctx.lineJoin = ctx.lineCap = 'round'; const c = l.fly ? ink.drone : ink.truck; ctx.strokeStyle = c; for (const [w, b] of l.fly ? [[7, 0.12], [2.2, 1]] : [[10, 0.16], [3.2, 1]]) { ctx.setLineDash(l.fly && w < 5 ? [5, 6] : []); ctx.lineWidth = w; ctx.globalAlpha = a * b; ctx.stroke(); } ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  const put = (M, q) => { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2]); return [(s[0] + 1) / 2 * W, (1 - s[1]) / 2 * H, s[2]]; };
  function token(M, q, drone, size = 1) {
    const [x, y, w] = put(M, q); if (w < 0.05 || size < 0.02) return; ctx.save(); ctx.translate(x, y - (drone ? 0 : 7)); ctx.scale(size, size); const c = drone ? ink.drone : ink.truck; ctx.fillStyle = c; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = c;
    if (drone) { ctx.lineCap = 'round'; ctx.beginPath(); for (const [a, b] of [[-5, -5], [5, -5]]) { ctx.moveTo(a, b); ctx.lineTo(-a, -b); } ctx.stroke(); for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { ctx.beginPath(); ctx.arc(a, b, 2.9 + 0.5 * Math.sin(time * 30 + a), 0, 7); ctx.fill(); } } else { ctx.beginPath(); ctx.roundRect(-8.5, -5, 10, 9, 1.5); ctx.roundRect(2.5, -2, 6, 6, 1.5); ctx.fill(); ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 1.5; for (const a of [-4.5, 4.5]) { ctx.beginPath(); ctx.arc(a, 4.5, 2.2, 0, 7); ctx.fill(); ctx.stroke(); } }
    ctx.restore();
  }
  function picture() {
    if (!whole) return null; const M = scene.draw({ cam: lens(cam), t: time, front: { naples: 99, cadiz: 99 }, dawn: 0, sunAz: 0, sunEl: 0, arc: 0, route: 0 }); if (!M) return M;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const flying = over0(), there = flying && (drone.l.home ? drone.u <= 0 : drone.u >= 1);
    line(road, M, 1, 0.28); line(road, M, sel < 0 && !fly ? 1 : truck, 1); for (const l of flights) line(l, M, drone?.l === l ? drone.u : 1, l.a);
    token(M, at(road, truck).p, false); if (flying) { const { l, u } = drone, { p } = at(l, u); token(M, [p[0], p[1], p[2] + lift(l, u)], true, smooth(0, 0.02, l.home ? 1 - u : u)); }
    spots.forEach((e) => { const p = e.dataset.at; e.classList.toggle('sel', p === 'cadiz' ? !!there : p === 'porto' ? truck === 1 : truck === 0 || cam.dist > 25); });
    spots.forEach((e) => { const id = e.dataset.at, [x, y, w] = put(M, [...P[id], high(id, P[id])]), away = id === 'porto' && cam.dist > 25, out = w < 0.05 || x < -20 || x > W + 20 || y < 0 || y > H + 20 || away; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.classList.toggle('out', out); e.classList.toggle('far', cam.dist > 60); }); return M;
  }
  const lighter = pacer(() => scene, picture, () => scene.resize(W, H, devicePixelRatio || 1)), keep = new URLSearchParams(location.search).has('keep');
  function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; step(dt); picture(); if (!keep) lighter(); run = on && !scene.gl.isContextLost() ? requestAnimationFrame(frame) : 0; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(run); run = 0; });
  canvas.addEventListener('webglcontextrestored', () => { const s = createScene(...options()); if (!s) return; scene = s; size = ''; layout(); if (on) { last = performance.now(); run ||= requestAnimationFrame(frame); } });
  // the route plays by itself once, when the reader can see most of the map
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun && !calm && !document.documentElement.hasAttribute('data-still')) setTimeout(() => { if (on && !begun) begin(); }, 700); }, { threshold: 0.55 }).observe(box);
  layout();
  return {
    layout, park() { size = ''; scene.park(); }, recolour() { recolour(C, OWN); paint(); if (!run) picture(); }, rest() { if (playing) stop(); },
    show(v) { on = v; if (v) { last = performance.now(); if (!run && !scene.gl.isContextLost()) run = requestAnimationFrame(frame); } else { cancelAnimationFrame(run); run = 0; if (fly) { land(); picture(); trail(); } } },
    /** For the still pictures and the tests. */
    seek({ select: i, t, from, after }) { cancelAnimationFrame(run); run = 0; begun = true; stop(); if (t !== undefined) time = t; if (from !== undefined) { sel = -2; go(from, true); }
      if (i !== undefined && after === undefined) { sel = -2; go(i, true); } else if (i !== undefined) { const was = on; on = true; go(i); on = was; for (let s = 0; s < after; s += 0.05) step(0.05); } picture(); trail(); scene.gl.finish(); return [reach, truck, drone && [drone.l.home ? 'home' : 'out', drone.u, drone.l.i], fly && fly.T, sel, cam.dist]; }, get selected() { return sel; },
  };
}
panel('route', create);
