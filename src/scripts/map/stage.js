// What the animated figures of the home page have in common: they get ready when they come near the screen, run only
// while they can be seen, stop with the pause button, and follow the size of their box.
//
// panel(id, make): make(root, { calm }) builds the panel and returns
//   { show(on)      run or stop the drawing: called when the panel enters or leaves the screen, and by the pause button
//     layout()      the size has changed
//     recolour()    the light or dark theme has changed (optional)
//     rest()        the animations are paused: a film that has not begun shows its finished picture (optional)
//     park()        give the graphics memory back: called when the panel has been out of sight for a while (optional; layout() follows)
//     seek(state) } draws one state, for the pictures and the tests (optional)
// A phone can also take the graphics memory back by itself: each panel draws again when the browser returns it.
// calm: the reader prefers less motion. Then draw the finished picture and move only when they ask for it.

export const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
export const rgb = (hex) => { const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 4;

/** Can the reader see most of the picture, and the first words under it? A film begins only then, or its first sentences would be over before
 *  they are read. On a screen too small for both, the picture is enough. Without words: can most of the picture be seen? */
export const shown = (picture, words) => {
  const r = picture.getBoundingClientRect(), u = words?.getBoundingClientRect(), H = innerHeight, need = u ? Math.min(u.height, r.width < 620 ? 200 : 110) : 0;
  return Math.min(r.bottom, H) - Math.max(r.top, 0) > 0.6 * Math.min(r.height, H) && (!u || u.top + need < H || r.height + need + 70 > H); // 70: the header
};

let flight; /** The map data, shared by all the figures (one download). */
export const flightData = (src) => (flight ||= (window.flight || fetch(src)).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }));

const html = document.documentElement, still = () => html.hasAttribute('data-still');
/** Pause or play every animation of the page (WCAG 2.2.2). */
export function setStill(on) { html.toggleAttribute('data-still', on); dispatchEvent(new CustomEvent('still', { detail: on })); }

export function panel(id, make) {
  const root = document.querySelector(`[data-panel="${id}"]`); if (!root) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = root.querySelector('[data-do="hold"]');
  let p, on = false, wanted = false, begun = false, far = 0, parked = false, stale = false, density = devicePixelRatio; // stale: size or theme have changed while the panel was getting ready
  const sync = () => { const v = wanted && !still() && !document.hidden; if (p && v !== on) { on = v; p.show(v); } if (hold) { hold.setAttribute('aria-label', still() ? 'Play the animations' : 'Pause the animations'); root.classList.toggle('held', still()); } };
  const look = () => {
    const r = root.getBoundingClientRect(), vh = innerHeight;
    if (!r.width || !r.height) { wanted = false; sync(); return; } // hidden: nothing to draw
    if (devicePixelRatio !== density) { density = devicePixelRatio; if (!parked) p?.layout(); } // the window has moved to a monitor with other pixels
    if (!begun && r.top < vh * 1.7 && r.bottom > -vh) { begun = true; Promise.resolve().then(() => make(root, { calm })).then((q) => { p = q; if (!p) { root.classList.add('flat'); return; } if (stale) { p.recolour?.(); p.layout(); } root.classList.add('ready'); root.panel = p; requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('drawn'))); if (calm && !html.hasAttribute('data-still-asked')) setCalm(); if (still()) p.rest?.(); look(); sync(); }).catch((e) => { root.classList.add('flat'); console.warn(`Panel ${id}:`, e); }); }
    const close = r.top < vh * 1.5 && r.bottom > -vh * 0.5;
    if (close) { clearTimeout(far); far = 0; if (parked) { parked = false; p?.layout(); } } else if (p?.park && !parked && !far) far = setTimeout(() => { far = 0; parked = true; p?.park(); }, 3000);
    wanted = r.top < vh * 0.92 && r.bottom > vh * 0.08; sync();
  };
  const setCalm = () => { html.setAttribute('data-still-asked', ''); if (!still()) setStill(true); };
  addEventListener('scroll', look, { passive: true }); document.addEventListener('visibilitychange', sync); addEventListener('still', () => { sync(); if (still()) p?.rest?.(); }); hold?.addEventListener('click', () => setStill(!still()));
  let w = root.clientWidth, h = root.clientHeight, t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { if (root.clientWidth !== w || root.clientHeight !== h) { w = root.clientWidth; h = root.clientHeight; if (w && h) { if (p) p.layout(); else stale = true; } } look(); }, 90); }).observe(root);
  new MutationObserver(() => { if (p) p.recolour?.(); else stale = true; }).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
  look();
}
