// The top of the Collaborations page: a part of the globe with the Atlantic in the middle, and a drone that flies from Naples to the
// cities of the people I work with, there and back. Coasts and city lights are in public/data/atlantic.json (scripts/build-globe.py); the cities come from the page, home first.
import { panel, css } from './stage.js';
import { RAD, clamp, mix, ease, smooth } from './camera.js';

const STEP = 0.05, LAT = 20, LON = -32, STAY = 1.5, HOME = 0.9, REST = 3, ground = (lon, lat) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];

export async function create(root, { calm }) {
  const $ = (s) => root.querySelector(s), box = $('.view'), canvas = $('canvas'), ctx = canvas.getContext('2d'), words = $('.together-words'), names = [...root.querySelectorAll('.cities li')], rows = [...root.querySelectorAll('.partners li')];
  const r = await fetch(root.dataset.src); if (!r.ok) throw new Error(r.status); const data = await r.json(), stops = JSON.parse(root.dataset.stops).map((s) => ({ ...s, v: ground(s.lon, s.lat) }));
  const rings = data.land.map((q) => { const out = new Float32Array(q.length / 2 * 3); let x = 0, y = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; out.set(ground(x * STEP, y * STEP), i / 2 * 3); } return out; });
  const towns = []; for (let i = 0; i < data.towns.length; i += 3) towns.push([...ground(data.towns[i] * STEP, data.towns[i + 1] * STEP), data.towns[i + 2]]);
  const net = []; for (let lon = -180; lon < 180; lon += 15) net.push(Array.from({ length: 33 }, (_, i) => ground(lon, -80 + i * 5))); for (let lat = -30; lat <= 75; lat += 15) net.push(Array.from({ length: 73 }, (_, i) => ground(-180 + i * 5, lat)));
  /** A flight from home to one of the cities: along the great circle, and low, so that a long one does not seem to call at a city that it passes. The way back is the same. */
  const legs = stops.slice(1).map((b) => { const a = stops[0], w = Math.acos(clamp(a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2], -1, 1)), top = 0.085 + 0.015 * w; const at = (t) => { const p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w), h = 1 + top * 4 * t * (1 - t); return [h * (p * a.v[0] + q * b.v[0]), h * (p * a.v[1] + q * b.v[1]), h * (p * a.v[2] + q * b.v[2])]; }; return { at, line: Array.from({ length: 61 }, (_, k) => at(k / 60)), T: clamp(w * 6.2, 2.4, 6.5) }; });

  let W = 1, H = 1, dpr = 1, R = 1, cx = 0, cy = 0, lon = LON, m = [], ink = {}, on = false, run = 0, last = 0, time = 0, k = 0, back = false, u = 0, wait = 1.2; // the drone is on its way to city k, or back from there
  const glow = legs.map(() => 0), share = () => (back ? 1 - ease(u) : ease(u)); // how bright each line is; how far from home the drone is
  const turn = () => { const a = lon * RAD, b = LAT * RAD; m = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; };
  /** Where a point falls: x, y in the picture, and how much it faces us (below 0: behind the globe). */
  const put = (x, y, z) => { const X = x * m[0] - z * m[1], Z = x * m[1] + z * m[0]; return [cx + X * R, cy - (y * m[2] - Z * m[3]) * R, y * m[3] + Z * m[2]]; };
  const paint = () => { const dark = document.documentElement.getAttribute('data-theme') !== 'light'; ink = { dark, drone: css(root, '--drone'), warm: css(root, '--warm'), paper: css(root, '--paper'), text: css(root, '--ink'), ...(dark ? { sea: ['#0f1838', '#0b1126'], land: '#25316f', coast: 'rgba(140,160,255,.55)', net: 'rgba(130,150,255,.09)', town: '214,224,255', air: '110,140,255' } : { sea: ['#ffffff', '#eef1fa'], land: '#dde3f5', coast: 'rgba(60,80,180,.42)', net: 'rgba(40,60,160,.08)', town: '44,62,170', air: '120,140,230' }) }; };
  function layout() {
    W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = W * dpr; canvas.height = H * dpr; paint();
    const beside = getComputedStyle(root).getPropertyValue('--beside').trim() === '1' && matchMedia('(min-width: 56.01rem)').matches, l = beside ? words.getBoundingClientRect().right - box.getBoundingClientRect().left + 40 : 34, e = beside ? 70 : 34;
    R = Math.min((W - l - e) / 1.24, H * (beside ? 1.05 : 1.12)); cx = l + (W - l - e) / 2 + 0.01 * R; cy = (H - 0.7 * R) / 2 + (beside ? 0.97 : 1.02) * R; picture();
  }
  function step(dt) {
    time += dt; if (wait > 0) wait -= dt; else { u += dt / legs[k].T; if (u >= 1) { u = 0; if (!back) { back = true; glow[k] = 1; wait = STAY; } else { back = false; k = (k + 1) % legs.length; wait = k ? HOME : REST; } } }
    const over = !k && !back && !u && wait < REST - 1.4; legs.forEach((_, i) => { const to = i === k && back ? 1 : over || (i >= k && (k || back || u || wait <= 0)) ? 0 : 0.5; glow[i] += ((glow[i] ? to : 0) - glow[i]) * Math.min(1, dt * 2.6); if (glow[i] < 0.004) glow[i] = 0; }); // a line stays lit until the end of the round
    const p = legs[k].at(share()), to = LON + clamp((Math.atan2(p[0], p[2]) / RAD - LON) * 0.13, -8, 8); lon += (to - lon) * Math.min(1, dt * 1.2); // the globe turns a little after the drone
  }
  const trace = (pts, a, b) => { ctx.beginPath(); let pen = false; for (let i = a; i < b; i++) { const [x, y, z] = put(...pts[i]); if (z < -0.02) { pen = false; continue; } pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y); pen = true; } };
  function picture() {
    if (W < 2) return; turn(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const air = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.12); air.addColorStop(0, `rgba(${ink.air},${ink.dark ? 0.5 : 0.3})`); air.addColorStop(0.18, `rgba(${ink.air},${ink.dark ? 0.2 : 0.13})`); air.addColorStop(1, `rgba(${ink.air},0)`); ctx.fillStyle = air; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, 7); ctx.fill();
    const sea = ctx.createRadialGradient(cx, cy - R * 0.45, R * 0.1, cx, cy - R * 0.2, R); sea.addColorStop(0, ink.sea[0]); sea.addColorStop(1, ink.sea[1]); ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = ink.net; for (const l of net) { trace(l, 0, l.length); ctx.stroke(); }
    ctx.beginPath(); for (const q of rings) for (let i = 0, first = true, seen = false; i < q.length; i += 3) { let [x, y, z] = put(q[i], q[i + 1], q[i + 2]); if (z < 0) { const d = Math.hypot(x - cx, y - cy) || 1; x = cx + (x - cx) / d * R; y = cy + (y - cy) / d * R; } else seen = true; first ? ctx.moveTo(x, y) : ctx.lineTo(x, y); first = false; }
    ctx.fillStyle = ink.land; ctx.fill(); ctx.strokeStyle = ink.coast; ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke();
    for (const [x, y, z, s] of towns) { const [a, b, f] = put(x, y, z); if (f < 0.06 || a < 0 || a > W || b < 0 || b > H) continue; const q = 0.55 + s * 0.21 * clamp(R / 520, 0.7, 1.25); ctx.fillStyle = `rgba(${ink.town},${((ink.dark ? 0.32 : 0.24) + s * 0.065) * smooth(0.06, 0.4, f)})`; ctx.fillRect(a - q / 2, b - q / 2, q, q); }
    const edge = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); edge.addColorStop(0, `rgba(${ink.air},0)`); edge.addColorStop(1, `rgba(${ink.air},${ink.dark ? 0.22 : 0.16})`); ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    // the lines from home, and those that the drone has flown
    const e = share(), flying = u > 0, light = (pts, f) => { for (const [w, a] of [[9, 0.14], [2.6, 1]]) { trace(pts, 0, pts.length); ctx.lineWidth = w; ctx.globalAlpha = a * f; ctx.stroke(); } }; ctx.lineCap = 'round'; legs.forEach((l, i) => { trace(l.line, 0, 61); ctx.setLineDash([4, 7]); ctx.strokeStyle = ink.drone; ctx.lineWidth = 1.6; ctx.globalAlpha = calm ? 0.9 : 0.42; ctx.stroke(); ctx.setLineDash([]); if (glow[i]) light(l.line, glow[i]); else if (i === k && flying) light([...l.line.slice(0, Math.floor(e * 60) + 1), l.at(e)], 1); }); ctx.globalAlpha = 1;
    const here = flying ? -1 : back ? k + 1 : 0;
    stops.forEach((s, i) => { const [x, y] = put(...s.v), c = i ? ink.drone : ink.warm, beat = i === here ? (time * 0.55) % 1 : 0; if (beat && !calm) { ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.globalAlpha = 1 - beat; ctx.beginPath(); ctx.arc(x, y, 14 + beat * 24, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; } ctx.fillStyle = ink.paper; ctx.beginPath(); ctx.arc(x, y, 7.5, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); names[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; });
    const p = legs[k].at(e), [x, y] = put(...p), g = Math.hypot(...p), [sx, sy] = put(p[0] / g, p[1] / g, p[2] / g); if (flying) { ctx.fillStyle = ink.dark ? 'rgba(0,0,0,.45)' : 'rgba(30,40,100,.2)'; ctx.beginPath(); ctx.ellipse(sx, sy, 7, 3.4, 0, 0, 7); ctx.fill(); } // its shadow on the ground
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = ctx.strokeStyle = ink.drone; ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(0, 0, 21, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = ink.paper; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = ink.drone; ctx.beginPath(); for (const a of [-5, 5]) { ctx.moveTo(a, -5); ctx.lineTo(-a, 5); } ctx.stroke(); for (const a of [-5, 5]) for (const b of [-5, 5]) { ctx.beginPath(); ctx.arc(a, b, 2.8 + (flying ? 0.5 * Math.sin(time * 30 + a) : 0), 0, 7); ctx.fill(); } ctx.restore();
    rows.forEach((q) => q.classList.toggle('here', !calm && (back || flying) && q.dataset.city === stops[k + 1].city));
  }
  function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; step(dt); picture(); run = on ? requestAnimationFrame(frame) : 0; }
  layout();
  return { layout, recolour() { paint(); picture(); }, show(v) { on = v; if (v) { last = performance.now(); run ||= requestAnimationFrame(frame); } else { cancelAnimationFrame(run); run = 0; } },
    /** For the tests: the picture after some seconds. */
    seek(s) { cancelAnimationFrame(run); run = 0; for (let i = 0; i < s; i += 0.05) step(0.05); picture(); return [k, back, u, lon]; } };
}
panel('together', create);
