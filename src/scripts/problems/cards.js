// The moving pictures on the research cards of the home page: small versions of the scenes of the Research page (LineScene.astro).
// A picture starts when its card is on the screen and stops when it leaves; the pause buttons of the page and "reduce motion" stop them all.
import { reink } from './ink.js';
const LOAD = {
  'last-mile': () => import('./truck.js').then((m) => m.truckScene), healthcare: () => import('./rooms.js').then((m) => m.roomsScene),
  covering: () => import('./cover.js').then((m) => m.coverScene), methods: () => import('./cuts.js').then((m) => m.cutsScene),
};
const html = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, live = [...document.querySelectorAll('.live')].map((e) => ({ e, c: e.querySelector('canvas'), seen: false, time: 0 }));
const still = () => calm || document.hidden || html.hasAttribute('data-still'); let raf = 0, last = 0;
reink(); // the theme that the page has now
function place(o) { const b = o.e.getBoundingClientRect(), W = Math.round(b.width), H = Math.round(b.height); if (!o.S || !W || (W === o.W && H === o.H)) return; o.W = W; o.H = H; const k = o.k = Math.min(devicePixelRatio || 1, 2); o.c.width = W * k; o.c.height = H * k; o.S.layout(W, H, { small: true, l: 6, r: W - 6, t: 8, b: H - 8 }, k); if (!o.begun) { o.begun = true; o.S.start?.(calm); } paint(o); }
function paint(o) { const x = o.c.getContext('2d'); x.setTransform(o.k, 0, 0, o.k, 0, 0); o.S.draw(x, o.time); }
function frame(t) { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; let any = false; for (const o of live) if (o.S && o.W && o.seen) { any = true; o.time += dt; o.S.step(dt); if (!o.stale) paint(o); } raf = any && !still() ? requestAnimationFrame(frame) : 0; }
function sync() { if (!raf && !still() && live.some((o) => o.S && o.seen)) { last = performance.now(); raf = requestAnimationFrame(frame); } }
async function load(o) { if (o.asked) return; o.asked = true; try { const f = await LOAD[o.e.dataset.scene](); o.S = await f({ base: o.e.dataset.base, mini: true, calm, root: o.e, redraw: () => paint(o) }); o.e.scene = o.S; place(o); o.e.classList.add('ready'); sync(); } catch (e) { console.warn('This picture stays still:', e); } }
const near = new IntersectionObserver((l) => { for (const i of l) if (i.isIntersecting) { near.unobserve(i.target); load(live.find((o) => o.e === i.target)); } }, { rootMargin: '500px 0px' });
const view = new IntersectionObserver((l) => { for (const i of l) live.find((o) => o.e === i.target).seen = i.isIntersecting; sync(); });
const size = new ResizeObserver((l) => { for (const i of l) place(live.find((o) => o.e === i.target)); });
for (const o of live) { near.observe(o.e); view.observe(o.e); size.observe(o.e); } /** The theme has changed: the cards take the other colours one at a time, those on the screen first, so that the page never stops. */
const recolour = (o) => { o.stale = false; if (!o.S || !o.W) return; if (o.S.ink?.()) paint(o); else { o.W = 0; place(o); } };
new MutationObserver(() => { if (!reink()) return; [...live].sort((a, b) => b.seen - a.seen).forEach((o, i) => { if (!o.S) return; o.stale = true; clearTimeout(o.wait); o.wait = setTimeout(recolour, 20 + 70 * i, o); }); }).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
addEventListener('still', sync); document.addEventListener('visibilitychange', sync);
