// Chooses the deliveries of the truck and drone pictures: rounds whose best plan is easy to read (no street driven twice, no parcel passed by, no crossing
// flights, short waits, nothing hidden by the photo), for many sizes of the screen. The result is src/scripts/problems/rounds.js: for each round, the junctions of public/data/naples.json,
// the depot first. Run it again if the streets change:   node scripts/pick-rounds.mjs      (it uses four processes for about a minute)
import fs from 'fs'; import { fork } from 'child_process'; import { fileURLToPath } from 'url';
import { loadGraph } from '../src/scripts/city/engine.js'; import { camera, clamp, mix, free } from '../src/scripts/hero/map.js'; import { makePlan, choose, mess, wings, hidden } from '../src/scripts/problems/deliver.js';

// where, small screen?, left, right, top, bottom of the free room, and for the opening the photo (x, y, radius) and the width of the page
const VIEWS = [
  ["opening", false, 1378, 2536, 22, 681, 1651, 219, 165, 2560],
  ["opening", false, 1058, 1896, 22, 681, 1331, 215, 165, 1920],
  ["opening", false, 938, 1656, 22, 681, 1211, 213, 165, 1680],
  ["opening", false, 866, 1512, 22, 534, 1139, 205, 165, 1536],
  ["opening", false, 818, 1416, 22, 570, 1100, 197, 156, 1440],
  ["opening", false, 781, 1342, 22, 517, 1071, 183, 148, 1366],
  ["opening", false, 738, 1256, 22, 512, 1038, 171, 138, 1280],
  ["opening", false, 674, 1076, 22, 490, 941, 156, 119, 1100],
  ["opening", true, 10, 810, 12, 358, 410, 105, 79, 820],
  ["opening", true, 10, 420, 12, 358, 215, 105, 79, 430],
  ["opening", true, 10, 380, 12, 358, 195, 105, 79, 390],
  ["opening", true, 10, 350, 12, 358, 180, 105, 79, 360],
  ["opening", false, 848, 1476, 22, 519, 1124, 200, 162, 1500],
  ["opening", false, 898, 1576, 22, 570, 1171, 206, 165, 1600],
  ["opening", false, 833, 1446, 22, 520, 1112, 197, 159, 1470],
  ["opening", false, 962, 1704, 22, 670, 1235, 211, 165, 1728],
  ["opening", false, 674, 1000, 22, 477, 873, 146, 111, 1024],
  ["opening", false, 1122, 2024, 22, 681, 1395, 216, 165, 2048],
  ["opening", false, 738, 1256, 22, 530, 1038, 178, 138, 1280],
  ["opening", false, 698, 1176, 22, 499, 1006, 162, 130, 1200],
  ["opening", false, 818, 1416, 22, 516, 1100, 190, 156, 1440],
  ["window", false, 16, 942, 69, 539],
  ["window", false, 16, 916, 69, 491],
  ["window", false, 16, 830, 69, 443],
  ["window", false, 16, 804, 69, 509],
  ["window", false, 16, 650, 69, 523],
  ["window", true, 6, 424, 58, 452],
  ["window", true, 6, 384, 58, 341],
  ["window", true, 6, 354, 58, 264],
  ["card", true, 6, 520, 8, 249],
  ["card", true, 6, 494, 8, 236],
  ["card", true, 6, 388, 8, 184],
  ["card", true, 6, 361, 8, 171],
  ["card", true, 6, 350, 8, 166],
  ["card", true, 6, 320, 8, 151],
];
const SECONDS = 50, PART = 4, KEEP = { opening: 7, window: 6, card: 6 }, here = new URL('../', import.meta.url);

function setting([where, small, l, r, t, b, px, py, pr, W]) {
  if (where === 'opening') { const v = { l, r, t, b, photo: { x: px, y: py, r: pr } }; return { photo: v.photo, n: small ? 6 : 8, gap: small ? 40 : clamp((r - l) / 6.2, 58, 92), ok: (x, y) => free(v, x, y, 16), cam: camera({ cx: small ? W / 2 : (l + r) / 2, cy: small ? (t + b) / 2 + 20 : mix(t, b, 0.6), tx: 620, ty: 330, scale: small ? 0.15 : clamp((r - l) / 2500, 0.2, 0.34), bearing: -16, pitch: 47 }) }; }
  const mini = where === 'card', e = mini ? 18 : 28; return { n: mini ? 5 : small ? 6 : 8, gap: mini ? clamp((r - l) / 8, 34, 60) : clamp((r - l) / 7, 48, 100), ok: (x, y) => x > l + e && x < r - e && y > t + e + 4 && y < b - e, cam: camera({ cx: (l + r) / 2, cy: mix(t, b, 0.56), tx: mini ? 60 : 120, ty: mini ? -230 : -240, scale: mini ? clamp((r - l) / 830, 0.42, 0.66) : clamp(Math.min((r - l) / 960, (b - t) / 560), 0.42, 1.15), bearing: -20, pitch: 46 }) };
}
if (process.send) {
  const g = loadGraph(JSON.parse(fs.readFileSync(new URL('public/data/naples.json', here)))), mine = VIEWS.filter((_, i) => i % PART === +process.argv[2]), out = [];
  for (const view of mine) {
    const { n, gap, ok, cam, photo } = setting(view), end = Date.now() + SECONDS * 1000 / mine.length, got = []; let k = 0;
    for (; Date.now() < end; k++) { // around the photo the parcels are looked for below it, or below and on one side, so that the round does not pass behind it
      const side = !photo ? ok : [(x, y) => ok(x, y) && y > photo.y + photo.r * 0.7, (x, y) => ok(x, y) && (y > photo.y + photo.r || x > photo.x), (x, y) => ok(x, y) && y > photo.y + photo.r * 0.9][k % 3];
      const P = choose(g, cam, photo && !view[1] ? n - (k % 2) : n, gap * (photo ? 0.86 - (k % 5) / 18 : 1 - (k % 5) / 25), side, 5000 + k); if (!P) continue; const p = makePlan(g, P); if (p.drone.length < Math.ceil(n / 3) || p.total > p.alone * 0.68) continue; const h = photo ? hidden(wings(g, p, { roof: 17 / cam.scale, high: (l) => 90 + 0.13 * l }), cam, photo) : 0; if (h > 0.05) continue; got.push([mess(g, p) + 5 * h, P]); }
    got.sort((a, b) => a[0] - b[0]); const keep = []; for (const [m, P] of got) if (keep.length < KEEP[view[0]] && m < 0.9 && keep.every(([, Q]) => P.filter((i) => Q.includes(i)).length < 3)) keep.push([m, P]);
    out.push(...keep.map((q) => q[1])); process.send(`${view.slice(0, 6).join(' ')}: ${k} tried, ${keep.length} kept, from ${keep[0]?.[0].toFixed(2)} to ${keep.at(-1)?.[0].toFixed(2)}`);
  }
  process.send(out); process.disconnect();
} else {
  const all = (await Promise.all([...Array(PART).keys()].map((i) => new Promise((done, no) => { const c = fork(fileURLToPath(import.meta.url), [String(i)]); c.on('message', (m) => (typeof m === 'string' ? console.log(m) : done(m))); c.on('error', no); })))).flat();
  fs.writeFileSync(new URL('src/scripts/problems/rounds.js', here), `// Written by scripts/pick-rounds.mjs: the depot and the parcels of each round, as junctions of public/data/naples.json.\nexport const ROUNDS = [\n${all.map((P) => '  ' + JSON.stringify(P) + ',').join('\n')}\n];\n`); console.log(all.length, 'rounds');
}
