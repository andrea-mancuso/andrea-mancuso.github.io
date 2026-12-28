// The opening of the home page: two problems from the research take turns behind the photo, on the real streets of Naples.
//   truck.js   a truck and a drone deliver parcels     cover.js   where to open services so that everybody has one near
// This file loads the streets, says where there is room for the scenes, passes from one to the next and listens to the reader.
// Nothing here is needed to read the page. With reduced motion, or when paused, each scene shows one still picture.
import { loadGraph } from '../city/engine.js';
import { setStill } from '../map/stage.js';
import { camera, paintStreets, clamp, mix, ease, dice, dot } from './map.js';
import { PEN, repen } from './pens.js';
import { truckScene } from './truck.js';
import { coverScene } from './cover.js';

const root = document.querySelector('.hero-x'), $ = (s) => root.querySelector(s), html = document.documentElement;
const streets = $('.hero-streets'), live = $('.hero-live'), photo = $('.hero-x-photo'), text = $('.hero-x-text'), ui = $('.hero-switch');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, paused = () => html.hasAttribute('data-still'), ctx = live.getContext('2d');
const tabs = [...root.querySelectorAll('[data-scene]')], cap = $('.hero-cap span'), hint = $('.hero-hint'), hold = $('[data-do="hold"]');
const CROSS = 1.15; // seconds from one scene to the next

let g, scenes = [], now = 0, W = 0, H = 0, dpr = 1, v, raf = 0, last = 0, time = 0, seen = true, swap = null, cars = [], coarse = matchMedia('(pointer: coarse)').matches;

function layout() {
  const o = root.getBoundingClientRect(), p = photo.getBoundingClientRect(), u = ui.getBoundingClientRect(), x = text.getBoundingClientRect(); W = Math.round(o.width); H = Math.round(o.height); if (!W || !H) return;
  const phone = getComputedStyle(root).getPropertyValue('--phone').trim() === '1'; dpr = Math.min(devicePixelRatio || 1, 2);
  v = { W, H, phone, photo: { x: p.left - o.left + p.width / 2, y: p.top - o.top + p.height / 2, r: p.width / 2 }, l: phone ? 10 : x.right - o.left + 26, r: W - (phone ? 10 : 24), t: phone ? 12 : 22, b: u.top - o.top - (phone ? 8 : 16) };
  const cy = phone ? (v.t + v.b) / 2 + 20 : mix(v.t, v.b, 0.6); v.cam = camera({ cx: phone ? W / 2 : (v.l + v.r) / 2, cy, tx: 620, ty: 330, scale: phone ? 0.15 : clamp((v.r - v.l) / 2500, 0.2, 0.34), bearing: -16, pitch: 47 });
  for (const c of [live, streets]) { c.width = W * dpr; c.height = H * dpr; }
  ground(); scenes.forEach((s) => s.layout(v));
}
function ground() { const s = streets.getContext('2d'); s.setTransform(dpr, 0, 0, dpr, 0, 0); paintStreets(s, g, v.cam, W, H, v.phone); }

/* ---------------------------------------------------------------- a little traffic on the main streets */
function traffic() {
  const u = dice(9), main = []; for (let e = 0; e < g.m; e++) if (g.C[e] < 2 || g.C[e] === 6) { const q = v.cam.at(g.X[g.U[e]], g.Y[g.U[e]]); if (q[0] > -80 && q[0] < W + 80 && q[1] > -40 && q[1] < H + 60) main.push(e); }
  cars = main.length ? Array.from({ length: v.phone ? 22 : 54 }, () => ({ e: main[Math.floor(u() * main.length)], s: 0, fwd: u() > 0.5, v: 90 + 120 * u(), red: u() > 0.6 })) : [];
}
function drive(dt) {
  for (const c of cars) {
    c.s += c.v * dt; if (c.s > g.L[c.e]) { const n = c.fwd ? g.V[c.e] : g.U[c.e], next = []; for (let a = g.off[n]; a < g.off[n + 1]; a++) if (g.eid[a] !== c.e && (g.C[g.eid[a]] < 2 || g.C[g.eid[a]] === 6)) next.push(g.eid[a]); c.s = 0; if (next.length) { c.e = next[Math.floor(Math.random() * next.length)]; c.fwd = g.U[c.e] === n; } else c.fwd = !c.fwd; }
    let s = c.fwd ? c.s : g.L[c.e] - c.s, i = g.PO[c.e]; const z = g.PO[c.e + 1] - 1; let l = 0; for (; i < z - 1 && s > (l = Math.hypot(g.PX[i + 1] - g.PX[i], g.PY[i + 1] - g.PY[i])); i++) s -= l; l = Math.hypot(g.PX[i + 1] - g.PX[i], g.PY[i + 1] - g.PY[i]) || 1;
    const q = v.cam.at(mix(g.PX[i], g.PX[i + 1], clamp(s / l)), mix(g.PY[i], g.PY[i + 1], clamp(s / l))); if (q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H) dot(ctx, q[0], q[1], v.phone ? 0.9 : 1.3, c.red ? PEN.car2 : PEN.car, 0.5 * clamp(q[1] / H + 0.25) * (PEN.paper ? (v.phone ? clamp((v.b - q[1]) / 60) : clamp((q[0] - v.l + 40) / 120)) : 1), 3); // on paper, no traffic behind the words
  }
}

/* ---------------------------------------------------------------- pictures */
const level = (s) => (s.id === 'cover' ? 0.75 : 1); // how bright the streets are under each scene
function picture(dt = 0) {
  if (!v) return; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); const s = scenes[now]; let a = 1;
  if (swap) { const k = clamp(swap.t / CROSS); a = ease((k - 0.35) / 0.65); const b = 1 - ease(k / 0.5), o = swap.from; if (b > 0) { ctx.globalAlpha = b; o.draw(ctx, time); } streets.style.opacity = mix(level(o), level(s), ease(k)); if (k >= 1) swap = null; } else streets.style.opacity = level(s);
  ctx.globalAlpha = 1; drive(dt); ctx.globalAlpha = a; s.draw(ctx, time); ctx.globalAlpha = 1;
  if (swap) { const k = swap.t / CROSS; swap.dots.forEach((d) => { const e = ease((k - d.wait) / 0.72), x = mix(d.a[0], d.b[0], e), y = mix(d.a[1], d.b[1], e) - Math.sin(e * Math.PI) * d.up; dot(ctx, x, y, mix(d.a[3], d.b[3], e) * 0.8, e < 0.5 ? d.a[2] : d.b[2], Math.sin(clamp(k * 1.04) * Math.PI) ** 0.6, 3); }); }
  words();
}
let said = '';
function words() {
  const s = scenes[now], t = s.caption; if (t !== said) cap.textContent = said = t;
  tabs.forEach((b) => { const on = b.dataset.scene === s.id; if ((b.getAttribute('aria-pressed') === 'true') !== on) b.setAttribute('aria-pressed', String(on)); b.style.setProperty('--p', on ? s.progress.toFixed(3) : 0); });
  const h = (coarse && s.touchHint) || (coarse ? s.hint.replace('Click', 'Touch') : s.hint); if (hint.textContent !== h) hint.textContent = h;
}
function go(i, by) {
  if (i === now && !by) return; const from = scenes[now], next = scenes[i], quiet = calm || paused();
  const a = from.anchors(); from.pointer?.(null); now = i; next.start(quiet); if (quiet) { swap = null; picture(); return; }
  const b = next.anchors(), u = dice(i + 3), n = a.length && b.length && from !== next ? (v.phone ? 34 : 70) : 0; swap = from === next ? null : { from, t: 0, dots: Array.from({ length: n }, (_, k) => ({ a: a[k % a.length], b: b[(k * 7) % b.length], wait: u() * 0.24, up: 20 + 70 * u() })) };
}

/* ---------------------------------------------------------------- the clock */
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; time += dt; if (swap) swap.t += dt; const s = scenes[now]; if (!swap || swap.t > CROSS * 0.35) s.step(dt);
  picture(dt); if (s.over && !swap) go((now + 1) % scenes.length); raf = running() ? requestAnimationFrame(frame) : 0;
}
const running = () => scenes.length && seen && !document.hidden && !paused();
function sync() { hold.setAttribute('aria-label', paused() ? 'Play the animations' : 'Pause the animations'); root.classList.toggle('held', paused()); if (running() && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!running() && raf) { cancelAnimationFrame(raf); raf = 0; } }

/* ---------------------------------------------------------------- the reader */
const spot = (e) => { const o = root.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; }, idle = (t) => !t.closest('a, button, .hero-switch, .hero-x-photo, .quick-links');
root.addEventListener('pointermove', (e) => { if (!v || e.pointerType === 'touch') return; const [x, y] = spot(e); const s = scenes[now]; if (!s?.pointer) return; if (idle(e.target)) s.pointer(x, y); else s.pointer(null); if (!raf) picture(); });
root.addEventListener('pointerleave', () => { scenes[now]?.pointer?.(null); if (!raf && v) picture(); });
root.addEventListener('click', (e) => { if (!v || !scenes.length || !idle(e.target)) return; const [x, y] = spot(e); if (!v.phone && x < v.l - 30) return; if (scenes[now].click(x, y) && !raf) picture(); });
tabs.forEach((b) => b.addEventListener('click', () => { const i = scenes.findIndex((s) => s.id === b.dataset.scene); if (i >= 0) go(i, true); }));
hold.addEventListener('click', () => setStill(!paused())); addEventListener('still', () => { sync(); picture(); });
document.addEventListener('visibilitychange', sync); new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { rootMargin: '-60px 0px 0px' }).observe(root);

/* ---------------------------------------------------------------- the button of the theme: other colours, the same moment of the scene */
new MutationObserver(() => { repen(); if (!v) return; ground(); scenes.forEach((s) => s.recolour?.()); if (swap) swap.dots = []; if (!raf) picture(); }).observe(html, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------------------------------------------------------------- the beginning: after the words and the photo */
async function begin() {
  try { const r = window.naples || (await fetch(root.dataset.streets).then((q) => { if (!q.ok) throw new Error(q.status); return q.json(); })); g = loadGraph(r); } catch (e) { console.warn('The streets are not available:', e); ui.hidden = true; return; }
  await new Promise((r) => setTimeout(r)); const paper = matchMedia('print'); if (paper.matches) await new Promise((r) => paper.addEventListener('change', r, { once: true })); // a page that is being printed has no room for the rounds
  repen(); scenes = [truckScene(g, calm), coverScene(g, calm)]; layout(); if (!v) return; traffic(); if (calm) setStill(true); scenes[0].start(calm || paused()); picture(); root.classList.add('ready'); root.hero = { scenes, go, picture, get now() { return now; }, get v() { return v; } }; sync();
  let w = W, h = H, t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { const o = root.getBoundingClientRect(); if (Math.abs(o.width - w) < 1 && Math.abs(o.height - h) < 2) return; w = o.width; h = o.height; layout(); traffic(); if (!raf) picture(); }, 140); }).observe(root);
}
const soon = window.requestIdleCallback || ((f) => setTimeout(f, 60)); if (document.readyState === 'complete') soon(begin); else addEventListener('load', () => soon(begin), { once: true });
