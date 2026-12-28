// The windows of the Research page: one <dialog> for each problem, already in the page with its words. Here they open, their scene starts and stops,
// and the buttons work. The address follows (research/#truck-and-drone), so a window can be shared, and the Back button closes it.
// A scene is loaded only when its window opens. Without JavaScript the same link shows the words in the page (:target in problems.css).
import { INK, reink } from './ink.js';
const LOAD = {
  'truck-and-drone': () => import('./truck.js').then((m) => m.truckScene),
  'driverless-vehicles': () => import('./factory.js').then((m) => m.factoryScene),
  'operating-rooms': () => import('./rooms.js').then((m) => m.roomsScene),
  'blood-supply-chain': () => import('./blood.js').then((m) => m.bloodScene),
  'fifteen-minute-city': () => import('./cover.js').then((m) => m.coverScene),
  'covering-tour': () => import('./tour.js').then((m) => m.tourScene),
  'learning-to-solve': () => import('./learn.js').then((m) => m.learnScene),
  'cutting-planes': () => import('./cuts.js').then((m) => m.cutsScene),
};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, all = [...document.querySelectorAll('dialog.pb')], base = document.querySelector('.pbs')?.dataset.base || '/', html = document.documentElement;
reink(); // the theme that the page has now
const make = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };

/** Everything about one window: its scene, its clock, its buttons. */
function room(d) {
  const $ = (s) => d.querySelector(s), stage = $('.pb-stage'), canvas = $('canvas'), ctx = canvas.getContext('2d'), says = $('.pb-say'), hint = $('.pb-hint'), board = $('.pb-board'), acts = $('.pb-acts'), lanes = $('.pb-lanes'), hold = $('[data-do="hold"]');
  let S, asked, day, raf = 0, last = 0, time = 0, W = 0, H = 0, dpr = 1, held = calm, buttons = [], seen = {};
  const coarse = matchMedia('(pointer: coarse)').matches;
  function layout() {
    const o = stage.getBoundingClientRect(); W = Math.round(o.width); H = Math.round(o.height); if (!W || !H || !S) return; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const small = W < 620, bar = $('.pb-bar').getBoundingClientRect(), top = board.getBoundingClientRect(); S.layout(W, H, { small, l: small ? 6 : 16, r: W - (small ? 6 : 16), t: top.height ? top.bottom - o.top + 4 : 16, b: bar.top - o.top - 6 }, dpr); picture();
  }
  /** The theme has changed: the still parts of the scene take the other colours. */
  async function recolour() { if (!S || day === INK.day) return; day = INK.day; if ((await S.ink?.()) === true) picture(); else layout(); }
  function picture() { if (!S || !W) return; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S.draw(ctx, time); words(); }
  function words() {
    const s = S.say(); if (s !== seen.say) says.textContent = seen.say = s; const h = (coarse ? S.touch || S.hint?.replace('Click', 'Touch').replace('Drag', 'Drag with a finger').replace(' click ', ' touch ') : S.hint) || ''; if (h !== seen.hint) hint.textContent = seen.hint = h;
    const b = S.stats?.() || [], k = JSON.stringify(b); if (k !== seen.board) { seen.board = k; board.replaceChildren(...b.map(([v, l, c]) => { const p = make('p'); p.append(make('b', '', v), make('span', '', l)); if (c) p.style.setProperty('--c', `rgb(${c})`); return p; })); }
    for (const [a, e] of buttons) { if (a.on) { const on = String(!!a.on()); if (e.getAttribute('aria-pressed') !== on) e.setAttribute('aria-pressed', on); } if (a.off) { const o = !!a.off(); if (e.disabled !== o) e.disabled = o; } if (typeof a.label === 'function') { const l = a.label(); if (e.textContent !== l) e.textContent = l; } }
    if (S.lanes) S.lanes().forEach((l, i) => { let e = lanes.children[i]; const key = l.rgb + l.label + l.len.toFixed(4) + l.dots.length + l.dots.map((q) => q[0].toFixed(3)).join(); if (!e) lanes.append(e = make('div', 'pb-lane')); if (e.dataset.k !== key) { e.dataset.k = key; e.style.setProperty('--c', `rgb(${l.rgb})`); const bar = make('span', 'bar'); bar.style.width = l.len * 100 + '%'; bar.append(make('i')); for (const [x, c] of l.dots) { const p = make('em'); p.style.left = x / l.len * 100 + '%'; p.style.setProperty('--c', `rgb(${c})`); bar.append(p); } const track = make('span', 'track'); track.append(bar); e.replaceChildren(make('span', 'name', l.label), track, make('span', 'end', l.text)); } e.querySelector('i').style.width = l.at / l.len * 100 + '%'; e.querySelectorAll('em').forEach((p, j) => p.classList.toggle('on', l.at >= l.dots[j][0])); });
  }
  const button = (a, group) => { const e = make('button', group ? '' : 'pb-act', typeof a.label === 'function' ? a.label() : a.label); e.type = 'button'; if (a.kind) e.classList.add(a.kind); e.addEventListener('click', () => { a.do(); picture(); }); buttons.push([a, e]); return e; };
  const running = () => S && d.open && !held && !document.hidden;
  function frame(t) { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; time += dt; S.step(dt); picture(); raf = running() ? requestAnimationFrame(frame) : 0; }
  function sync() { hold.setAttribute('aria-label', held ? 'Play the animation' : 'Pause the animation'); d.classList.toggle('held', held); if (running() && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!running() && raf) { cancelAnimationFrame(raf); raf = 0; } }
  const spot = (e) => { const o = canvas.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; };
  hold.addEventListener('click', () => { held = !held; sync(); }); document.addEventListener('visibilitychange', sync);
  canvas.addEventListener('click', (e) => { if (S?.click?.(...spot(e))) { picture(); } });
  canvas.addEventListener('pointermove', (e) => { if (S?.pointer && (e.pointerType !== 'touch' || e.pressure)) { S.pointer(...spot(e), e); if (!raf) picture(); } }); canvas.addEventListener('pointerleave', () => { if (S?.pointer) { S.pointer(null); if (!raf) picture(); } });
  canvas.addEventListener('pointerdown', (e) => { if (S?.down?.(...spot(e))) canvas.setPointerCapture(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { S?.up?.(); if (!raf && S) picture(); });
  let w = 0, h = 0, wait; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { const o = stage.getBoundingClientRect(); if (d.open && (Math.abs(o.width - w) > 1 || Math.abs(o.height - h) > 1)) { w = o.width; h = o.height; layout(); } }, 120); }).observe(stage);
  return {
    async open() {
      if (S) { await recolour(); S.start?.(held); layout(); sync(); return; } if (asked) return; asked = true;
      try {
        day = INK.day; const f = await LOAD[d.dataset.problem](), s = await f({ base, calm, root: stage, mini: false, redraw: () => picture() }); S = s; await recolour();
        acts.replaceChildren(...(S.acts || []).map((a) => { if (!a.group) return button(a); const g = make('div', 'pb-group'); g.setAttribute('role', 'group'); g.append(...a.group.map((b) => button(b, true))); if (!a.name) return g; g.setAttribute('aria-label', a.name); const w = make('div', 'pb-named'), s = make('span', '', a.name); s.setAttribute('aria-hidden', 'true'); w.append(s, g); return w; }));
        // the numbers and the words take their place first, so that the scene knows how much room it has
        if (S.before) S.before(); const o = stage.getBoundingClientRect(); w = o.width; h = o.height; layout(); layout(); S.start?.(held); picture(); d.classList.add('ready'); d.scene = S; sync();
      } catch (e) { asked = false; console.warn('This scene is not available:', e); d.classList.add('flat'); }
    },
    close() { sync(); }, picture, recolour: () => d.open && recolour(),
  };
}

const rooms = new Map(all.map((d) => [d.id, d])), live = new Map(); let from = null, leaving = false; // leaving: a window was closed and the page is going back one step
new MutationObserver(() => { if (reink()) for (const r of live.values()) r.recolour(); }).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
const say = (id, how) => { try { history[how]({ pb: id }, '', id ? '#' + id : location.pathname + location.search); } catch { /* a page inside another one may not be allowed to */ } };
function show(id, how) {
  const d = rooms.get(id); if (!d) return; for (const o of all) if (o !== d && o.open) { o.quiet = true; o.close(); } if (how) say(id, how); if (!d.open) d.showModal(); html.classList.add('pb-open'); d.querySelector('.pb-in').scrollTop = 0; if (!live.has(id)) live.set(id, room(d)); live.get(id).open();
}
for (const d of all) {
  d.addEventListener('close', () => { live.get(d.id)?.close(); if (d.quiet) { d.quiet = false; return; } html.classList.remove('pb-open'); if (location.hash === '#' + d.id) { if (history.state?.pb && history.state.pb === d.id && d.pushed) { d.pushed = false; leaving = true; history.back(); } else say('', 'replaceState'); } from?.focus({ preventScroll: true }); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); const was = d.pushed; show(b.dataset.go, 'replaceState'); rooms.get(b.dataset.go).pushed = was; } });
  d.querySelector('[data-do="close"]').addEventListener('click', () => d.close());
}
document.addEventListener('click', (e) => { const a = e.target.closest('a[data-problem]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); from = a; rooms.get(a.dataset.problem).pushed = true; show(a.dataset.problem, 'pushState'); });
addEventListener('popstate', () => { if (leaving) { leaving = false; const o = all.find((q) => q.open); if (o) { o.pushed = true; say(o.id, 'pushState'); } return; } const id = decodeURIComponent(location.hash.slice(1)); if (rooms.has(id)) show(id); else for (const o of all) if (o.open) { o.pushed = false; o.close(); } });
if (rooms.has(location.hash.slice(1))) show(location.hash.slice(1));
document.documentElement.classList.add('pb-js');
