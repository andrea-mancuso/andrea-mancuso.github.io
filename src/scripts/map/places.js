// "Where research has taken me", on the home page: the map of Europe, the shortest tour through the places, and a small drone that
// flies along it. A click on a place: the map comes closer, the drone goes there, and its card opens.
// Drawn by scene.js; places and words are in Places.astro, the tour is computed in src/lib/tour.ts.
import { createScene, sceneInSteps, world, project } from './scene.js';
import { colours, recolour } from './colours.js';
import { clamp, mix, ease, lens, fit, path, onScreen } from './camera.js';
import { panel, flightData } from './stage.js';
import { known, pacer } from './pace.js';

const FOV = 0.62, HALF = Math.tan(FOV / 2);
const DRAW = 5; // seconds to draw the tour
const STAY = 4.4; // how long the played tour rests in a place
const LAP = 75; // seconds for the drone to fly around the whole tour

export async function create(root, { calm }) {
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const box = $('.view'), canvas = $('canvas'), words = $('.atlas-words'), cardBox = $('.cards'), flyer = $('.flyer'), shade = $('.flyer b');
  const stops = JSON.parse(root.dataset.stops), P = stops.map((s) => world(s.lat, s.lon)), TOUR = stops.filter((s) => !s.online).length;
  const marks = $$('.stops > li'), names = marks.map((m) => m.firstElementChild), cards = $$('.place');
  const tourButton = $('[data-do="tour"]'), closeButton = $('[data-do="close"]'), count = $('.count'), told = $('.card-nav [role="status"]');
  const data = await flightData(root.dataset.flight), C = colours();
  let scene, route;
  const build = (made) => { scene = made; if (scene) route = scene.setRoute([...P.slice(0, TOUR), P[0]], 0.075); return scene; };
  const options = () => [canvas, data, C, { only: 'europe', bloom: 0.4, fov: FOV, maskSize: innerWidth < 800 ? 1536 : 2048, scale: known() }];
  if (!build(await sceneInSteps(...options()))) return null;

  let W = 1, H = 1, tags = [], whole, cam, fly = null, sel = -1, on = false, run = 0, last = 0;
  let drawn = calm ? 1.02 : 0, time = 0; // drawn: how much of the tour is on the map
  let touring = 0; // seconds before the next place while the tour plays, 0: it does not play
  let mid = 0; // the middle of the free part of the picture, from -1 (left edge) to 1 (right edge)

  /* ---------------------------------------------------------------- views */
  const wide = () => getComputedStyle(root).getPropertyValue('--beside').trim() === '1'; // words beside the map, or above it on a phone
  const close = (i) => ({ x: P[i][0], y: P[i][1], dist: clamp(whole.dist * 0.26, 430, 820), pitch: 40, bearing: 0, sx: mid, sy: 0 });
  function layout() {
    W = box.clientWidth; H = box.clientHeight; if (!W || !H) return;
    scene.resize(W, H, devicePixelRatio || 1);
    const o = box.getBoundingClientRect(), beside = wide(), l = beside ? clamp(words.getBoundingClientRect().right - o.left, 0, W * 0.6) : 0;
    mid = l / W;
    const top = beside ? 54 : 30, bottom = beside ? 74 : 40;
    whole = fit(P.slice(0, TOUR), { l: (l + (beside ? 10 : 52)) / W, r: 1 - (beside ? clamp(W * 0.07, 60, 150) : 34) / W, t: top / H, b: 1 - bottom / H }, { pitch: 22, bearing: 0, sx: mid, sy: 0 }, HALF, W / H);
    cam = sel < 0 || stops[sel].beyond ? whole : close(sel); fly = null;
    box.classList.toggle('small', W < 600); marks.forEach((m) => m.classList.remove('cut'));
    tags = names.map((b) => { const o = b.getBoundingClientRect(), r = b.querySelector('span').getBoundingClientRect(), x = o.left + o.width / 2, y = o.top + o.height / 2; return [r.left - x, r.right - x, r.top - y, r.bottom - y]; });
    picture();
  }

  /* ---------------------------------------------------------------- the drone */
  // It flies along the tour; when a place is chosen it goes there in a straight line, and later it takes the tour again from there.
  const drone = { s: 0, x: P[0][0], y: P[0][1], z: 0, from: null, to: null, t: 1, T: 1, dir: 0 };
  function sendDrone(i) {
    if (i >= 0 && stops[i].beyond) return;
    const to = i >= 0 ? P[i] : null; if (!to) { if (drone.at !== undefined) { drone.s = route.marks[drone.at] ?? drone.s; drone.at = undefined; } return; }
    drone.from = [drone.x, drone.y, drone.z]; drone.to = to; drone.t = 0; drone.T = clamp(Math.hypot(to[0] - drone.x, to[1] - drone.y) / 900, 0.9, 2.1); drone.at = i < TOUR ? i : undefined;
  }
  function moveDrone(dt) {
    const x = drone.x, y = drone.y;
    if (drone.t < 1) {
      drone.t = clamp(drone.t + dt / drone.T); const e = ease(drone.t), [a, b, h] = drone.from;
      drone.x = mix(a, drone.to[0], e); drone.y = mix(b, drone.to[1], e); drone.z = mix(h, 0, e) + Math.hypot(drone.to[0] - a, drone.to[1] - b) * 0.3 * e * (1 - e);
    } else if (sel < 0) { drone.s = (drone.s + dt / LAP) % 1; [drone.x, drone.y, drone.z] = route.at(drone.s); } else drone.z = 0;
    if (Math.hypot(drone.x - x, drone.y - y) > 1e-3) drone.dir = Math.atan2(drone.x - x, drone.y - y);
  }
  function placeDrone(M) {
    const a = project(M, drone.x - cam.x, drone.y - cam.y, drone.z), g = project(M, drone.x - cam.x, drone.y - cam.y, 0), X = (v) => (v[0] + 1) / 2 * W, Y = (v) => (1 - v[1]) / 2 * H;
    const hover = sel >= 0 ? 16 : 9, x = X(a), y = Y(a) - hover - 2 * Math.sin(time * 2.2);
    flyer.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; shade.style.transform = `translate(${(X(g) - x).toFixed(1)}px,${(Y(g) - y).toFixed(1)}px)`;
    flyer.style.setProperty('--dir', `${(drone.dir * 180 / Math.PI).toFixed(1)}deg`); flyer.classList.toggle('off', drawn < 1 || x < 0 || x > W || y < 0 || y > H);
  }

  /* ---------------------------------------------------------------- the card */
  const longer = (c) => c.classList.toggle('longer', c.scrollHeight - c.clientHeight - c.scrollTop > 8); // more below its lower edge
  cards.forEach((c) => c.addEventListener('scroll', () => longer(c), { passive: true }));
  function select(i, quick) {
    if (i >= 0) drawn = 1.02; // a choice while the tour is still being drawn: all the places are there at once
    if (i === sel) return;
    sel = i; const B = i < 0 || stops[i].beyond ? whole : close(i);
    if (calm || quick || !on) { cam = B; fly = null; if (i >= 0 && !stops[i].beyond) { [drone.x, drone.y] = P[i]; drone.z = 0; drone.t = 1; drone.at = i < TOUR ? i : undefined; } } else { const way = path(cam, B, { rho: 1.15 }); fly = { t: 0, way, T: clamp(way.S * 0.9, 0.9, 2.2), to: B }; sendDrone(i); }
    root.classList.toggle('chosen', i >= 0);
    names.forEach((b, k) => b.setAttribute('aria-expanded', String(k === i)));
    marks.forEach((m, k) => m.classList.toggle('sel', k === i)); cards.forEach((c, k) => c.classList.toggle('open', k === i));
    if (i >= 0) { count.textContent = `${i + 1} / ${stops.length}`; cards[i].scrollTop = 0; longer(cards[i]); }
    if (!run) picture();
  }
  let beat = 0;
  const stopTour = () => { if (!touring) return; touring = 0; clearInterval(beat); root.classList.remove('touring'); closeButton.textContent = 'Whole map'; };
  /** The page moves only as much as it must to show the card, and never so far that the chosen place goes under the header. */
  function follow() {
    const c = cardBox.getBoundingClientRect(), v = box.getBoundingClientRect(), top = document.querySelector('.site-header').offsetHeight + 8;
    if (wide()) { if (v.top > top + 40 || v.bottom < innerHeight * 0.75) scrollBy({ top: v.top - top, behavior: calm ? 'auto' : 'smooth' }); return; }
    const place = v.top + v.height / 2 - 80 - top; let d = clamp(c.bottom + 12 - innerHeight, 0, Math.max(0, v.top - top, Math.min(place, c.top + 200 - innerHeight)));
    if (place < d) d = place; if (c.top - d < top) d = c.top - top;
    if (Math.abs(d) > 4) scrollBy({ top: d, behavior: calm ? 'auto' : 'smooth' });
  }
  const open = (i, focus) => { stopTour(); select(i); if (focus) cards[i].querySelector('h3').focus({ preventScroll: true }); follow(); };
  const shut = (focus) => { const i = sel; stopTour(); select(-1); if (!focus || i < 0) return; names[i].focus({ preventScroll: true }); if (document.activeElement !== names[i]) tourButton.focus({ preventScroll: true }); };
  const turn = (d) => { let i = sel; do i = (i + d + stops.length) % stops.length; while (marks[i].classList.contains('dim')); open(i); told.textContent = `${stops[sel].name}, ${sel + 1} of ${stops.length}`; };
  $('[data-do="prev"]').addEventListener('click', () => turn(-1)); $('[data-do="next"]').addEventListener('click', () => turn(1));
  closeButton.addEventListener('click', () => (touring ? stopTour() : shut(true))); // after the tour the card stays, to be read
  /** The tour rests in a place, then it goes to the next one. */
  const rest = (dt) => { if (!touring || (touring -= dt) > 0) return; touring = STAY; if (sel + 1 < TOUR) select(sel + 1); else shut(cardBox.contains(document.activeElement)); };
  tourButton.addEventListener('click', () => {
    show(null); root.classList.add('touring'); closeButton.textContent = 'Stop the tour'; select(0); touring = STAY; closeButton.focus({ preventScroll: true }); follow();
    clearInterval(beat); beat = setInterval(() => { if (on) return; const r = box.getBoundingClientRect(); if (document.hidden || r.bottom < 60 || r.top > innerHeight) stopTour(); else rest(0.25); }, 250); // while the animations are paused: from picture to picture
  });

  /* ---------------------------------------------------------------- the legend: one kind of place at a time */
  const kinds = $$('.kinds button'); let shown = null;
  function show(kind) { if (kind) drawn = 1.02; shown = kind; kinds.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind))); marks.forEach((m, i) => m.classList.toggle('dim', !!kind && !stops[i].kinds.includes(kind))); root.classList.toggle('some', !!kind); if (!run) picture(); }
  kinds.forEach((b) => b.addEventListener('click', () => { if (sel >= 0) shut(); show(shown === b.dataset.kind ? null : b.dataset.kind); }));

  /* ---------------------------------------------------------------- one step, one picture */
  let faint = 1;
  function step(dt) {
    time += dt; drawn = Math.min(1.02, drawn + dt / DRAW); faint = mix(faint, shown ? 0.25 : 1, 1 - Math.exp(-dt * 6));
    if (fly) { fly.t = clamp(fly.t + dt / fly.T); cam = fly.way(ease(fly.t)); if (fly.t >= 1) { cam = fly.to; fly = null; } }
    if (drawn >= 1) moveDrone(dt); rest(dt);
  }
  /** The names follow their places; one that the edge of the map would cover in part is left out. */
  function picture() {
    const M = scene.draw({ cam: lens(cam), t: time, front: {}, dawn: 0, sunAz: 0, sunEl: 0, arc: 0, route: drawn, routeGain: run ? faint : shown ? 0.25 : 1 }); if (!M) return M;
    marks.forEach((m, i) => {
      const s = stops[i]; let [x, y] = onScreen(cam, P[i], HALF, W / H);
      if (s.beyond) { const here = cam.dist > whole.dist * 0.8; m.classList.toggle('out', !here); x = 1 - (W < 600 ? 74 : 96) / W; y = W < 600 ? 0.6 : 0.46; }
      const out = x < -0.02 || x > 1.02 || y < -0.02 || y > 1.02, T = tags[i];
      m.style.transform = `translate(${(x * W).toFixed(1)}px,${(y * H).toFixed(1)}px)`; if (!s.beyond) m.classList.toggle('out', out);
      m.classList.toggle('cut', !s.beyond && (x * W + T[0] < 2 || x * W + T[1] > W - 2 || y * H + T[2] < 0 || y * H + T[3] > H));
      m.classList.toggle('on', drawn >= (i < TOUR ? route.marks[i] ?? 1 : 1) - 0.001);
    });
    box.classList.toggle('near', cam.dist < whole.dist * 0.55); placeDrone(M); return M;
  }

  /* ---------------------------------------------------------------- pointer and keyboard: a click opens the nearest place */
  const spot = (at, d) => {
    const r = box.getBoundingClientRect(), x = at.clientX - r.left, y = at.clientY - r.top; let b = -1;
    P.forEach((p, i) => { if (stops[i].beyond || marks[i].classList.contains('dim')) return; const [a, e] = onScreen(cam, p, HALF, W / H), q = Math.hypot(a * W - x, e * H - y); if (q < d) { d = q; b = i; } });
    return b;
  };
  let finger; box.addEventListener('touchend', (e) => { finger = e; }, { passive: true }); // after a touch Safari moves the click to a button nearby: the place of the finger counts
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.stops button'); if (e.detail === 0 && b) { open(+b.dataset.i, true); return; }
    const at = finger && e.timeStamp - finger.timeStamp < 900 ? finger.changedTouches[0] : e, name = document.elementFromPoint(at.clientX, at.clientY)?.closest('.stops span, .stops .beyond button');
    const i = name ? +name.closest('button').dataset.i : spot(at, at === e && e.pointerType === 'mouse' ? 40 : 52);
    if (i >= 0) open(i); else if (sel >= 0) shut();
  });
  let near = -1; const mark = (i) => { if (i === near) return; marks[near]?.classList.remove('near'); near = i; marks[i]?.classList.add('near'); box.style.cursor = i >= 0 ? 'pointer' : ''; };
  box.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const b = e.target.closest('.stops button'); mark(b && e.target.closest('span, .beyond') ? +b.dataset.i : spot(e, 40)); } });
  box.addEventListener('pointerleave', () => mark(-1));
  cardBox.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-do="close"]')) stopTour(); });
  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || sel < 0) return;
    if (e.key === 'Escape') shut(true);
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && cardBox.contains(document.activeElement)) { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); cards[sel].querySelector('h3').focus({ preventScroll: true }); }
  });

  /* ---------------------------------------------------------------- the clock */
  const lighter = pacer(() => scene, picture, () => scene.resize(W, H, devicePixelRatio || 1)), keep = new URLSearchParams(location.search).has('keep');
  function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; step(dt); picture(); if (!keep) lighter(); run = on && !scene.gl.isContextLost() ? requestAnimationFrame(frame) : 0; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(run); run = 0; });
  canvas.addEventListener('webglcontextrestored', () => { if (!build(createScene(...options()))) return; layout(); if (on) { last = performance.now(); run ||= requestAnimationFrame(frame); } });
  layout();
  return {
    layout, park: () => scene.park(), rest() { if (drawn < 1) { drawn = 1.02; picture(); } }, // paused: all the places are on the map
    recolour() { recolour(C); if (!run) picture(); },
    show(v) { on = v; if (v) { last = performance.now(); if (!run && !scene.gl.isContextLost()) run = requestAnimationFrame(frame); } else { cancelAnimationFrame(run); run = 0; if (touring) stopTour(); if (fly) { cam = fly.to; fly = null; picture(); } } },
    /** For the still pictures and the tests: sets the state and draws once. */
    seek({ select: i, drawn: d, t, drone: s }) { cancelAnimationFrame(run); run = 0; if (t !== undefined) time = t; if (d !== undefined) drawn = d; if (s !== undefined) { drone.s = s; [drone.x, drone.y, drone.z] = route.at(s); } if (i !== undefined) { sel = -2; select(i, true); } picture(); scene.gl.finish(); },
    get selected() { return sel; }, spot,
  };
}
panel('places', create);
