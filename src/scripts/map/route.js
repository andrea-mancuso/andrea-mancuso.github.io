// "The route so far", on the home page: the map behind the steps of the career. The ground (streets, hills, sea, coasts) is drawn by scene.js; the
// route is drawn over it: a solid line along the streets of Naples for studies and positions, dashed flights to Cádiz and back for the visits.
// A flight is one single shot: the camera follows the drone, rises with it until both cities are in the picture and comes down with it on the other
// side; the truck moves in the meantime, and the drone meets it where the next step is. A choice in the middle of a flight bends the move, it does
// not cut it. Meanwhile a light runs along the line beside the steps, which stays lit as far as the route has gone.
// It plays by itself, over and over, until the reader chooses a step: then the step opens its card, and closing the card lets the route go on.
import { sceneInSteps, createScene, world, project } from './scene.js';
import { colours, recolour } from './colours.js';
import { clamp, mix, ease, smooth, lens, fit, glide, fade, journey } from './camera.js';
import { panel, flightData, css, setStill } from './stage.js';
import { known, pacer } from './pace.js';

const FOV = 0.62, HALF = Math.tan(FOV / 2), TURN = 1.7, READ = 4.2, REST = 3; // TURN: degrees a second, the slow turn of the camera around a place. Seconds: from a step to the next in the same place, and before a flight
/** The colours of the two themes, over those of colours.js. */
const OWN = { dark: { street: [0.16, 0.22, 0.5], lamp: [0.75, 0.62, 0.48], arc: [0, 0, 0] }, light: { bloom: 0.05, arc: [0, 0, 0] } };

/** The shortest way along the streets between two points of a city (km from its centre). */
function drive(net, a, b) {
  const near = ([x, y]) => { let b = 0, d = Infinity; for (let i = 0; i < net.n; i++) { const e = Math.hypot(net.X[i] - x, net.Y[i] - y); if (e < d && net.adj[i].length) { d = e; b = i; } } return b; }, s = near(a), t = near(b), D = new Float64Array(net.n).fill(Infinity), from = new Array(net.n), open = new Set([s]); D[s] = 0;
  while (open.size) { let u = -1; for (const i of open) if (u < 0 || D[i] < D[u]) u = i; open.delete(u); if (u === t) break; for (const e of net.adj[u]) { const v = e.u === u ? e.v : e.u, c = D[u] + e.L * (e.k <= 1 ? 0.8 : 1.3); if (c < D[v]) { D[v] = c; from[v] = e; open.add(v); } } }
  const out = []; for (let v = t; v !== s && from[v];) { const e = from[v], back = e.u === v, n = e.p.length / 2; for (let i = 0; i < n; i++) { const j = back ? i : n - 1 - i; out.push([e.p[2 * j], e.p[2 * j + 1], e.z[j]]); } v = back ? e.v : e.u; } return out.reverse();
}
/** A flight between two points: at(u) is the place of the drone, u its share of the way. It bends to one side and rises gently. */
function flight(a, b, h, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), H = h * Math.min(1, L / 1500), at = (u) => { const w = 4 * u * (1 - u); return [a[0] + dx * u - dy * side * w, a[1] + dy * u + dx * side * w, mix(a[2], b[2], u) + H * w * w]; };
  const N = 2 * Math.max(1, Math.round(L / 78)) - 1, pts = []; for (let i = 0; i < N; i++) { const end = i === 0 || i === N - 1, m = end ? 24 : 4; for (let k = 0; k < m; k++) { const s = k / m, u = (i + (!end ? s : i ? 1 - (1 - s) ** 3 : s ** 3)) / N; pts.push([...at(u), i % 2 === 0, u]); } } pts.push([...at(1), true, 1]); return { at, pts, a: 0 }; // pts: with the dashes, fixed to the ground
}

export async function create(root, { calm }) {
  const $ = (s) => root.querySelector(s), box = $('.view'), canvas = $('.ground'), over = $('.lines'), ctx = over.getContext('2d'), words = $('.route-words'), play = $('[data-do="play"]'), deck = $('.route-cards');
  const steps = JSON.parse(root.dataset.steps), places = JSON.parse(root.dataset.places), rows = [...root.querySelectorAll('.stop')], buttons = rows.map((r) => r.querySelector('button')), spots = [...root.querySelectorAll('.spots li')], cards = [...root.querySelectorAll('.route-card')], n = steps.length;
  const data = await flightData(root.dataset.flight), C = colours(OWN); let scene;
  const options = () => [canvas, data, C, { bloom: 0.5, fov: FOV, maskSize: innerWidth < 800 ? 1024 : 2048, scale: known(), wide: 0.95, looks: {} }];
  scene = await sceneInSteps(...options()); if (!scene) return null;
  const naples = scene.cities.naples, Z = 1.7, high = (id, q) => { const c = id === 'cadiz' ? scene.cities.cadiz : naples; return c.H.at(q[0] - c.at[0], q[1] - c.at[1]) * Z; }, P = Object.fromEntries(Object.entries(places).map(([k, p]) => { const q = world(p.lat, p.lon); return [k, [...q, high(k, q)]]; }));
  const local = (q) => [q[0] - naples.at[0], q[1] - naples.at[1]], streets = drive(naples.net, local(P.campus), local(P.porto)).map(([x, y, z]) => [x + naples.at[0], y + naples.at[1], z * Z + 0.012, true]);
  const cum = [0]; for (let k = 1; k < streets.length; k++) cum.push(cum[k - 1] + Math.hypot(streets[k][0] - streets[k - 1][0], streets[k][1] - streets[k - 1][1]));
  /** The truck goes along one way through Naples: 0 at the campus, 1 in the old town. */
  const along = (t) => { const s = clamp(t) * cum[cum.length - 1]; let i = 1; while (i < streets.length - 1 && cum[i] < s) i++; const k = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)); return { i, p: [0, 1, 2].map((q) => mix(streets[i - 1][q], streets[i][q], k)) }; };

  // where the truck is at each step: during a visit it goes to the place of the next one. Every visit has a flight out and a flight home
  const homes = steps.map((s, i) => { let k = i; while (k < n - 1 && steps[k].kind === 'visiting') k++; if (steps[k].kind === 'visiting') while (steps[k].kind === 'visiting') k--; return steps[k].at === 'porto' ? 1 : 0; }), ends = [along(0).p, along(1).p], base = (t) => ends[t > 0.5 ? 1 : 0];
  const shape = (v, home) => [[210, 305][v % 2] * (home ? 0.8 : 1), home ? [0.06, 0.13][v % 2] : [0.03, 0.1][v % 2]], visits = steps.flatMap((s, i) => (s.kind === 'visiting' ? [i] : [])).map((i, v) => ({ i, v, out: flight(base(homes[i - 1]), P.cadiz, ...shape(v)), back: flight(P.cadiz, base(homes[i]), ...shape(v, true)) }));

  let W = 1, H = 1, dpr = 1, cam, whole, on = false, run = 0, last = 0, time = 0, mid = 0, low = 0, ink = {}, begun = false, size = '';
  let sel = -1, target = '', fly = null, lamp = null, playing = false, wait = 0, resume = false, quiet = false, shown = -1; // target: what the camera looks at or goes to. shown: the card on the map. quiet: the reader has closed the cards
  let truck = homes[n - 1], drone = null, reach = n, done = 0, old = null, speed = {}, abroad = visits[0], still = calm, hush = -2, beat = 0; // drone: null on the truck, or its place [x, y, height]. reach: the steps done, a number that grows from one step to the next. done: how much of its flight the drone has flown. old: a flight that the reader has cut short. abroad: the visit of the last flight. hush: a card that the reader has closed
  const beside = () => getComputedStyle(root).getPropertyValue('--beside').trim() === '1';
  const VIEW = { campus: { dist: 3.9, pitch: 56, bearing: 40 }, porto: { dist: 3.7, pitch: 55, bearing: -28 }, cadiz: { dist: 9.5, pitch: 52, bearing: -46 } };
  const spot = { campus: ends[0], porto: ends[1], cadiz: P.cadiz }, view = (i) => (i < 0 ? { ...whole } : { x: spot[steps[i].at][0], y: spot[steps[i].at][1], sx: mid, sy: low, ...VIEW[steps[i].at] }); // spot: the truck stands on the street, beside the building
  const paint = () => { ink = { truck: css(root, '--warm'), drone: css(root, '--drone'), line: css(root, '--accent'), paper: css(root, '--paper'), text: css(root, '--ink') }; };
  function layout() {
    const now = [box.clientWidth, box.clientHeight, devicePixelRatio, innerWidth].join(); if (!box.clientWidth || !box.clientHeight) return; if (now === size) return measure(); size = now;
    W = box.clientWidth; H = box.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2); scene.resize(W, H, devicePixelRatio || 1); over.width = W * dpr; over.height = H * dpr;
    const wide = beside(), l = wide ? clamp(words.getBoundingClientRect().right - box.getBoundingClientRect().left, 0, W * 0.62) : 0; mid = l / W; low = wide ? 0.14 : 0.4; paint();
    whole = fit([P.campus, P.cadiz, ...visits.flatMap((v) => [v.out, v.back]).map((f) => f.at(0.5)).map((p) => [p[0], p[1] + p[2] * 0.4])], { l: (l + (wide ? 60 : 40)) / W, r: 1 - (wide ? 150 : 74) / W, t: 0.26, b: 0.7 }, { pitch: 38, bearing: -6, sx: mid, sy: 0 }, HALF, W / H);
    deck.style.setProperty('--x', `${((1 + mid) / 2 * W).toFixed(0)}px`); deck.style.setProperty('--y', `${((1 - low) / 2 * H).toFixed(0)}px`); deck.style.setProperty('--w', `${(W - l).toFixed(0)}px`);
    if (!cam) { for (const i of steps.map((s, i) => i).filter((i) => i === 0 || steps[i].kind === 'visiting').slice(0, 2)) { cam = view(i); picture(); } cam = view(-1); picture(); scene.gl.readPixels(0, 0, 1, 1, scene.gl.RGBA, scene.gl.UNSIGNED_BYTE, new Uint8Array(4)); } // the graphics card gets to know every place now, not in the middle of the first flight
    if (fly) plan(sel); else { const b = cam.bearing; cam = view(sel); if (sel >= 0) cam.bearing = b; } measure(); picture();
  }

  /* ---------------------------------------------------------------- the line beside the steps */
  // Lit as far as the route has gone, with a light at its end while it moves. Its measures are taken once, not at every picture.
  const ol = $('.route'), head = $('.route .head'), ways = rows.map((r) => r.querySelector('.way')), loops = rows.map((r) => r.querySelector('.loop')), lit = new Map(); let G = [];
  function measure() { G = rows.map((r, i) => ({ top: r.offsetTop, y: ways[i].offsetTop, h: ways[i].offsetHeight || 1, l: loops[i] && { top: r.offsetTop + loops[i].offsetTop, y: loops[i].offsetTop, w: loops[i].offsetWidth, h: loops[i].offsetHeight }, c: r.style.getPropertyValue('--c') })); lit.clear(); glow(); }
  const light = (e, v) => { v = Math.round(v * 2000) / 2000; if (e && lit.get(e) !== v) { lit.set(e, v); e.style.setProperty('--f', v); } };
  function glow() {
    const k = Math.min(Math.floor(reach + 1e-6), n - 1), g = clamp(reach - k), { top, y: y0, h, l: back, c } = G[k], out = G[k + 1]?.l; let x = 0, y, tone = c;
    const J = back ? clamp((back.y + back.h - y0) / h) : 1, f = out ? clamp(g / 0.25) : back && J < 1 ? (g < 0.8 ? g / 0.8 * J : mix(J, 1, (g - 0.8) / 0.2)) : g, share = back ? clamp(g / (J < 1 ? 0.8 : 1)) : 0;
    ways.forEach((e, i) => light(e, i < k ? 1 : i > k ? 0 : f)); loops.forEach((e, i) => light(e, i < k ? 1 : i === k ? 0.5 + share / 2 : i === k + 1 ? clamp((g - 0.25) / 0.75) / 2 : 0));
    rows.forEach((r, i) => { const v = i > reach + 0.03; if (lit.get(r) !== v) { lit.set(r, v); r.classList.toggle('ahead', v); } });
    const round = (l, v) => { const r = Math.min(38, l.w, l.h / 2), q = v * l.h, d = Math.min(q, l.h - q); x = d < r ? l.w - r + Math.sqrt(r * r - (r - d) ** 2) : l.w; y = l.top + q; tone = 'var(--drone)'; };
    if (out && g > 0.25) round(out, clamp((g - 0.25) / 0.75) / 2); else if (back && share < 1) round(back, 0.5 + share / 2); else y = top + y0 + f * h;
    head.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (lit.get(head) !== tone) { lit.set(head, tone); head.style.setProperty('--c', tone); }
    const moving = !!(lamp || (fly && fly.s0 !== fly.s1)); if (lit.get(ol) !== moving) { lit.set(ol, moving); ol.classList.toggle('moving', moving); }
  }

  /* ---------------------------------------------------------------- the moves */
  /** Gets the move to a step ready (-1: the whole route), from wherever camera, truck and drone are, and however fast they go. */
  function plan(i) {
    const B = view(i), visit = i >= 0 && steps[i].kind === 'visiting' ? visits.find((v) => v.i === i) : null, d1 = i < 0 ? homes[n - 1] : homes[i], from = drone || along(truck).p, goal = visit ? P.cadiz : base(d1), way = Math.hypot(goal[0] - from[0], goal[1] - from[1]);
    const f = { t: 0, B, visit, d0: truck, d1, s0: reach, s1: i < 0 ? n : i, q0: 0, A: { ...cam }, vel: speed.cam || [0, 0], turn: i < 0 ? 0 : TURN }; B.bearing += 360 * Math.round((cam.bearing - B.bearing) / 360); // the shorter way round
    if (visit ? way > 1 : drone) { // by air: the camera goes with the drone
      const v = abroad = visit || abroad, own = visit ? v.out : v.back, clean = own.pts[0] && Math.hypot(own.pts[0][0] - from[0], own.pts[0][1] - from[1]) < 0.5 && (visit || goal === base(homes[v.i]));
      f.air = { line: clean ? own : flight([...from], goal, ...shape(v.v, !visit)), clean, v: drone ? speed.drone || [0, 0, 0] : [0, 0, 0] }; f.path = journey(cam.dist, B.dist, Math.max(way, 1), { peak: whole.dist * Math.min(1, way / 900), toPeak: i < 0 }); f.T = clamp(f.path.E * 0.44, 2.2, 9.2); if (fly?.air) old = { pts: flown(fly.air.line, done, drone), a: 1 }; drone = [...from]; done = 0;
      f.off = [(cam.x - from[0]) / cam.dist, (cam.y - from[1]) / cam.dist]; f.fade = f.T * (cam.dist > 200 ? 0.6 : 0.4);
    } else { const L = Math.hypot(B.x - cam.x, B.y - cam.y); f.path = journey(cam.dist, B.dist, L); f.T = clamp(f.path.E * 0.5, 1.8, 5); if (Math.abs(f.d1 - f.d0) > 0.01 && cam.dist < 60) f.T = Math.max(f.T, 4); f.off = [0, 0]; f.fade = Math.min(f.T, 1.6); }
    f.zoom = (speed.dist || 0); f.tilt = speed.pitch || 0; f.spin = speed.bearing || 0; f.short = Math.min(f.T, 1.5); fly = f; lamp = null; target = i < 0 ? 'whole' : steps[i].at;
  }
  /** Goes to a step (-1: the whole route). */
  function go(i, quick) {
    if (i === sel && !quick) return; const same = i >= 0 && target === steps[i].at; sel = i;
    if (!same) plan(i); else if (fly) Object.assign(fly, { s0: reach, s1: i, q0: glide(fly.t / fly.T), visit: steps[i].kind === 'visiting' ? (abroad = visits.find((v) => v.i === i)) : null, d1: homes[i] }); else { if (drone) { truck = homes[i]; abroad = visits.find((v) => v.i === i); } lamp = { t: 0, s0: reach, s1: i, T: playing ? READ : 0.9 }; }
    if (still || quick || !on) land(); mark(); if (!run) { picture(); glow(); }
  }
  /** Ends the move at once. */
  function land() {
    if (lamp) { reach = lamp.s1; lamp = null; } if (!fly) return; const f = fly; fly = null; cam = { ...f.B, bearing: f.B.bearing + f.turn * f.T * 0.2 }; truck = f.d1; reach = f.s1; drone = f.visit ? [...P.cadiz] : null;
    if (f.air) { if (f.air.clean) f.air.line.a = 1; else old = { pts: f.air.line.pts, a: 1 }; } speed = { bearing: f.turn };
  }
  /** The move at a moment. */
  function move() {
    const f = fly, s = glide(f.t / f.T), [u, dist, z] = f.path(s), turn = smooth(0, 1, s), up = smooth(Math.log(60), Math.log(whole.dist * 0.8), Math.log(dist)), tail = clamp((f.t / f.T - 0.6) / 0.4); let x, y; // tail: at the end the slow turn around the place begins
    cam = { ...f.B, dist: dist * Math.exp(fade(0, f.zoom, f.t, f.short)), sx: mix(f.A.sx, f.B.sx, turn), sy: mix(mix(f.A.sy, f.B.sy, turn), 0, up), pitch: mix(mix(f.A.pitch, f.B.pitch, turn), whole.pitch, up) + fade(0, f.tilt, f.t, f.short), bearing: mix(f.A.bearing, f.B.bearing, turn) + fade(0, f.spin, f.t, f.short) + f.turn * f.T * 0.4 * (tail ** 3 - tail ** 4 / 2) }; done = u;
    if (f.air) {
      const p = f.air.line.at(u); drone = p.map((v, k) => v + fade(0, f.air.v[k], f.t, f.short)); [x, y] = drone; if (sel < 0) { const m = smooth(-2.4, 1.6, z); x = mix(x, whole.x, m); y = mix(y, whole.y, m); }
      truck = mix(f.d0, f.d1, smooth(0.12, 0.85, s));
    } else { x = mix(f.A.x, f.B.x, u); y = mix(f.A.y, f.B.y, u); truck = mix(f.d0, f.d1, Math.abs(f.A.dist) > 60 ? smooth(0, 0.5, s) : clamp(u)); }
    cam.x = x + cam.dist * fade(f.off[0], f.vel[0], f.t, f.fade); cam.y = y + cam.dist * fade(f.off[1], f.vel[1], f.t, f.fade); reach = mix(f.s0, f.s1, clamp((s - f.q0) / (1 - f.q0)));
  }
  const near = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
  function step(dt) {
    if (dt <= 0) return; time += dt; const a = cam, d = drone, moves = !!(fly || lamp), was = fly;
    if (fly) { fly.t += dt; if (fly.t >= fly.T) { move(); land(); } else move(); } else if (sel >= 0) cam = { ...cam, bearing: cam.bearing + TURN * dt }; const landed = fly !== was;
    if (lamp) { lamp.t += dt; const q = clamp(lamp.t / lamp.T); reach = mix(lamp.s0, lamp.s1, playing ? q : ease(q)); if (q >= 1) lamp = null; }
    if (!landed) speed = { cam: [0, 1].map((k) => { const v = 'xy'[k]; return drone && d ? ((cam[v] - drone[k]) / cam.dist - (a[v] - d[k]) / a.dist) / dt : (cam[v] - a[v]) / dt / cam.dist; }), dist: Math.log(cam.dist / a.dist) / dt, pitch: (cam.pitch - a.pitch) / dt, bearing: fly ? (cam.bearing - a.bearing) / dt : sel >= 0 ? TURN : 0, drone: fly && drone && d ? drone.map((v, k) => (v - d[k]) / dt) : null };
    for (const v of visits) for (const l of [v.out, v.back]) if (l !== fly?.air?.line) l.a = near(l.a, sel < 0 || v.i < sel ? (fly ? 0.4 : 0.8) : v.i === sel && l === v.out && (!fly || drone) ? 1 : 0, dt * 1.6);
    if (old && (old.a -= dt * 1.2) <= 0) old = null;
    if (moves) glow(); if (playing && !fly && !lamp && (wait -= dt) <= 0) next(); mark();
  }
  /** The route plays: one step after the other without stopping, the whole route at the end, and again from the start. */
  function next() { const i = sel < 0 ? 0 : sel + 1; if (i >= n) { go(-1); wait = REST + 1; } else { go(i); const after = steps[i + 1]; wait = after?.at === steps[i].at ? 0 : REST; } }

  /* ---------------------------------------------------------------- cards and choices */
  /** Shows the card of the step where the route is: at once after a choice, on arrival while it plays. */
  function mark() {
    const q = fly ? fly.t / fly.T : 1, i = sel < 0 ? -1 : playing && lamp && reach < sel - 0.03 ? sel - 1 : sel, c = quiet || i === hush || (fly && q < 0.8) ? -1 : i, open = playing && fly && q < 0.8 ? -1 : i;
    if (i !== hush) hush = -2; if (c !== shown) { shown = c; cards.forEach((e, k) => e.classList.toggle('open', k === c)); deck.classList.toggle('some', c >= 0); }
    if (lit.get(rows) !== open) { lit.set(rows, open); rows.forEach((r, k) => { r.classList.toggle('open', k === open); buttons[k].setAttribute('aria-current', k === open ? 'step' : 'false'); }); }
    buttons.forEach((b, k) => { const v = String(k === c); if (lit.get(b) !== v) { lit.set(b, v); b.setAttribute('aria-expanded', v); } });
  }
  const label = () => { root.classList.toggle('playing', playing); play.lastElementChild.textContent = playing ? 'Pause the route' : 'Play the route'; };
  const stop = () => { playing = false; label(); };
  const start = () => {
    begun = true; quiet = resume = false; hush = -2; playing = true; label(); if (document.documentElement.hasAttribute('data-still') && !calm) setStill(false); wait = 0.2; clearInterval(beat);
    beat = setInterval(() => { if (!playing) clearInterval(beat); if (on || !playing || document.hidden) return; const r = box.getBoundingClientRect(); if (r.bottom > 60 && r.top < innerHeight && (wait -= 0.25) <= 0) { next(); wait = 4; } }, 250); // while the animations are paused: from picture to picture
  };
  /** The reader chooses a step, in the list or on the map. keys: with the keyboard, and then the card takes the focus. */
  function choose(i, keys) { begun = true; if (playing) resume = true; stop(); quiet = false; hush = -2; if (i !== sel) go(i); mark(); if (keys) { const c = cards[i]; c.classList.add('open'); setTimeout(() => c.focus({ preventScroll: true }), 30); } }
  function close(back) { const i = shown; if (playing || resume) hush = i; else quiet = true; if (back && i >= 0) buttons[i].focus({ preventScroll: true }); if (resume) { start(); hush = i; wait = 0.5; } mark(); }
  play.addEventListener('click', () => (playing ? (stop(), resume = false) : start()));
  rows.forEach((r, i) => r.addEventListener('click', (e) => choose(i, e.detail === 0)));
  spots.forEach((e) => e.firstElementChild.addEventListener('click', () => { const here = steps.flatMap((s, i) => (s.at === e.dataset.at || (cam.dist > 60 && places[s.at].city === places[e.dataset.at].city) ? [i] : [])), k = here.indexOf(sel); choose(k >= 0 && shown >= 0 ? here[(k + 1) % here.length] : k >= 0 ? sel : here.find((i) => i > sel) ?? here[0]); }));
  cards.forEach((c) => c.querySelector('.x').addEventListener('click', (e) => close(e.detail === 0)));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown >= 0 && !playing) close(true); });

  /* ---------------------------------------------------------------- the picture */
  const hover = () => cam.dist * (0.045 + 0.004 * Math.sin(time * 2)) * smooth(90, 14, cam.dist);
  function line(M, pts, c, a, dashed) {
    if (a < 0.01 || pts.length < 2) return; ctx.beginPath(); let pen = false, X = 0, Y = 0; for (const q of pts) { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2]); if (s[2] <= 0.02 * cam.dist) { pen = false; continue; } X = (s[0] + 1) / 2 * W; Y = (1 - s[1]) / 2 * H; pen ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); pen = !dashed || q[3]; }
    ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = c; for (const [w, b] of dashed ? [[2.2, 1]] : [[10, 0.16], [3.2, 1]]) { ctx.lineWidth = w; ctx.globalAlpha = a * b; ctx.stroke(); } ctx.globalAlpha = 1;
  }
  const put = (M, q) => { const s = project(M, q[0] - cam.x, q[1] - cam.y, q[2]); return [(s[0] + 1) / 2 * W, (1 - s[1]) / 2 * H, s[2]]; };
  function token([x, y, w], air, size = 1) {
    if (w < 0.05 || size < 0.02) return; ctx.save(); ctx.translate(x, y - (air ? 0 : 7)); ctx.scale(size, size); const c = air ? ink.drone : ink.truck; ctx.fillStyle = c; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = c;
    if (air) { ctx.lineCap = 'round'; ctx.beginPath(); for (const [a, b] of [[-5, -5], [5, -5]]) { ctx.moveTo(a, b); ctx.lineTo(-a, -b); } ctx.stroke(); for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { ctx.beginPath(); ctx.arc(a, b, 2.9 + 0.5 * Math.sin(time * 30 + a), 0, 7); ctx.fill(); } } else { ctx.beginPath(); ctx.roundRect(-8.5, -5, 10, 9, 1.5); ctx.roundRect(2.5, -2, 6, 6, 1.5); ctx.fill(); ctx.fillStyle = ink.paper; ctx.strokeStyle = c; ctx.lineWidth = 1.5; for (const a of [-4.5, 4.5]) { ctx.beginPath(); ctx.arc(a, 4.5, 2.2, 0, 7); ctx.fill(); ctx.stroke(); } }
    ctx.restore();
  }
  const flown = (l, u, end) => { let k = l.pts.length; while (k > 1 && l.pts[k - 1][4] > u) k--; return [...l.pts.slice(0, k), [end[0], end[1], end[2], true]]; }; // a flight as far as the drone has got
  let where = null; // the drone in the picture
  function picture() {
    if (!whole) return null; const M = scene.draw({ cam: lens(cam), t: time, front: { naples: 99, cadiz: 99 }, dawn: 0, sunAz: 0, sunEl: 0, arc: 0, route: 0 }); if (!M) return M;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const { p, i } = along(truck), town = 1 - 0.7 * smooth(60, 400, cam.dist), t = put(M, p);
    if (cam.dist < 900) { line(M, streets, ink.truck, 0.28 * town); line(M, sel < 0 && !fly ? streets : [...streets.slice(0, i), p], ink.truck, town); }
    for (const v of visits) for (const l of [v.out, v.back]) if (l !== fly?.air?.line) line(M, l.pts, ink.drone, l.a, true);
    if (old) line(M, old.pts, ink.drone, old.a * 0.8, true); token(t, false); where = null;
    if (drone) { const lift = hover() * (fly ? smooth(0, 1, Math.hypot(drone[0] - p[0], drone[1] - p[1]) / cam.dist * 3) : 1), q = [drone[0], drone[1], drone[2] + lift]; where = put(M, q); if (fly?.air) line(M, flown(fly.air.line, done, q), ink.drone, 1, true); token(where, true, t[2] < 0.05 ? 1 : smooth(3, 40, Math.hypot(where[0] - t[0], where[1] - t[1] + 7))); }
    const far = cam.dist > 60, there = drone && Math.hypot(drone[0] - P.cadiz[0], drone[1] - P.cadiz[1]) < cam.dist * 0.05;
    spots.forEach((e) => { const id = e.dataset.at, [x, y, w] = put(M, P[id]), out = w < 0.05 || x < -20 || x > W + 20 || y < 0 || y > H + 20 || (id === 'porto' && cam.dist > 25), here = id === 'cadiz' ? !!there : id === 'porto' ? truck === 1 : truck === 0 || cam.dist > 25; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; const c = `${out ? 'out ' : ''}${far ? 'far ' : ''}${here ? 'sel' : ''}`; if (e.className !== c) e.className = c; }); return M;
  }
  const lighter = pacer(() => scene, picture, () => scene.resize(W, H, devicePixelRatio || 1)), keep = new URLSearchParams(location.search).has('keep');
  function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; step(dt); picture(); if (!keep && !fly) lighter(); run = on && !scene.gl.isContextLost() ? requestAnimationFrame(frame) : 0; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(run); run = 0; });
  canvas.addEventListener('webglcontextrestored', () => { const s = createScene(...options()); if (!s) return; scene = s; size = ''; layout(); if (on) { last = performance.now(); run ||= requestAnimationFrame(frame); } });
  // the route plays by itself when the reader can see most of the map
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun && !calm && !document.documentElement.hasAttribute('data-still')) setTimeout(() => { if (on && !begun) start(); }, 700); }, { threshold: 0.55 }).observe(box);
  layout();
  return {
    layout, park() { size = ''; scene.park(); }, recolour() { recolour(C, OWN); paint(); if (!run) picture(); },
    show(v) { on = v; if (v) { last = performance.now(); if (!run && !scene.gl.isContextLost()) run = requestAnimationFrame(frame); } else { cancelAnimationFrame(run); run = 0; } }, // the move waits where it is
    /** For the still pictures and the tests: stops the clock, does what is asked (a step, or 'play'), and lets some seconds go by, dt at a time. */
    seek({ select: i, play: p, quick, after = 0, dt = 1 / 60, draw = true } = {}) {
      cancelAnimationFrame(run); run = 0; begun = true; const was = on; on = true; if (p !== undefined) p ? start() : stop(); if (i !== undefined) quick ? (stop(), quiet = false, go(i, true)) : choose(i); if (i === -1) go(-1, quick); on = was; for (let s = 0; s < after - 1e-9; s += dt) step(dt); if (draw) picture(); glow();
      return { sel, shown, reach, truck, drone, cam: { ...cam }, fly: fly && { t: fly.t, T: fly.T, air: !!fly.air }, where, playing, W, H, mid, low };
    }, get selected() { return sel; },
  };
}
panel('route', create);
