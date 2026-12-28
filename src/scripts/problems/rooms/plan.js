// The plan of the operating rooms: in which room, and in which order, to do the surgeries that have not started yet.
// Only the model and the methods, no drawing: the same file runs in the page, in its worker and in the tests with Node.
//
// THE MODEL. An emergency has to start within 20 minutes, and no room is kept empty for it: it takes the first room that
// becomes free. So at every moment of the day some room must be free, or about to be (the literature calls these the
// "break-in moments"). The plan gets this with one rule:
//     a surgery starts only when another room is free, or is expected to be free within WINDOW minutes.
// Until then its room waits. WINDOW is shorter than 20 because the surgeries going on may still run a little late.
// Under this rule a plan is just a list of surgeries for each room, and the starting times follow. Among all the lists we want
//     1. little overtime. Every minute that a room works after 18:00 costs 2, and between 17:00 and 18:00, which is the reserve
//        for the next emergency, it costs 1;
//     2. few changes with respect to the previous plan. Every surgery that goes to another room, or changes order, costs MOVE:
//        as much as ten minutes in the reserve, so nobody is moved for a small gain;
//     3. all else being equal, early starts. Every minute that a start is later costs EARLY.
//
// THE METHODS. With at most EXACT surgeries left, branch and bound looks at every plan that could still be the best one: the
// result is optimal for this model (unless it has to stop after CAP steps, which happens now and then with 7 surgeries: then
// it is the best plan found so far). With more surgeries, a local search moves and swaps them: good plans in a few
// milliseconds, but with no proof. The page never calls "optimal" what comes out of here.

export const CLOSE = 600, RESERVE = 540, LIMIT = 20, WINDOW = 15, EXACT = 7, CAP = 60000; // minutes from 8:00: 18:00 and 17:00
const MOVE = 10, EARLY = 0.05;
const { max, min, imul } = Math, ints = (n) => new Int8Array(n), late = (x) => max(0, x - CLOSE) + max(0, x - RESERVE); // the cost of a room that works until minute x

/** free[r]: minute in which room r should be free; busy[r]: is a surgery going on there?; d[j]: expected minutes of each surgery
 *  left; prev[r]: the previous plan of room r (list of j), or prev = null; tries: how long to search; gap: another WINDOW, for the test.
 *  It returns the list of each room, the start of each surgery, the cost, and the steps of branch and bound (0: not used). */
export function solve({ free, busy, d, prev, tries = 6, gap = WINDOW }) {
  const R = free.length, n = d.length, L = n + R - 1, inf = 1e9, was = ints(n).fill(-1), rank = ints(n), at = new Float64Array(n);
  prev?.forEach((l, r) => l.forEach((j, i) => { was[j] = r; rank[j] = i; }));
  const f = new Float64Array(R), g = new Float64Array(R), a = ints(R), z = ints(R), run = ints(n + 1);
  // f[r]: from when room r is free; g[r]: from when it counts as "about to be free"
  const reset = () => { for (let r = 0; r < R; r++) { f[r] = free[r]; g[r] = busy[r] ? free[r] - gap : -inf; } };

  // How many surgeries of the list l[from..to) of room r changed place: all but the longest part that kept room and order.
  const changes = (l, from, to, r) => {
    let kept = 0;
    for (let i = from; i < to; i++) { const j = l[i]; let k = 0; if (was[j] === r) { k = 1; for (let h = from; h < i; h++) if (run[h - from] >= k && rank[l[h]] < rank[j]) k = run[h - from] + 1; } run[i - from] = k; if (k > kept) kept = k; }
    return to - from - kept;
  };

  /* -------- the timetable of a plan, and its cost. A plan is one row of numbers: the surgeries of room 1, a -1, those of room 2, a -1... */
  const row = (lists, p) => { let i = 0; lists.forEach((l, r) => { if (r) p[i++] = -1; for (const j of l) p[i++] = j; }); };
  function cost(p) {
    let r = 0, sum = 0, moved = 0; a[0] = 0;
    for (let i = 0; i < L; i++) if (p[i] < 0) { z[r++] = i; a[r] = i + 1; } z[r] = L;
    reset(); if (prev) for (r = 0; r < R; r++) moved += changes(p, a[r], z[r], r);
    for (let k = 0; k < n; k++) {
      // the next surgery to start is the one that can start first
      let g1 = inf, g2 = inf, q = -1; for (r = 0; r < R; r++) if (g[r] < g1) { g2 = g1; g1 = g[r]; q = r; } else if (g[r] < g2) g2 = g[r];
      let s = inf, b = -1; for (r = 0; r < R; r++) if (a[r] < z[r]) { const w = r === q ? g2 : g1, t = f[r] > w ? f[r] : w; if (t < s) { s = t; b = r; } }
      const j = p[a[b]++]; at[j] = s; sum += s; f[b] = s + d[j]; g[b] = f[b] - gap;
    }
    let c = MOVE * moved + EARLY * sum; for (r = 0; r < R; r++) c += late(f[r]);
    return c;
  }

  /* -------- local search: move one item, or swap two, as long as the plan improves; then shake the best plan and try again */
  const best = ints(L), cur = ints(L), next = ints(L), t = ints(L); let top, x = 7;
  const dice = (k) => { x = (imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >>> 8) % k; };
  const move = (i, k) => { const v = cur[i]; t.set(cur); if (k > i) t.copyWithin(i, i + 1, k + 1); else t.copyWithin(k + 1, k, i); t[k] = v; };
  function search() {
    // from the previous plan or, in the morning, from a simple one: longest first, each to the room with the least work
    const l = prev ? prev.map((q) => [...q]) : free.map(() => []), h = [...free];
    if (!prev) [...d.keys()].sort((p, q) => d[q] - d[p] || p - q).forEach((j) => { const r = h.indexOf(min(...h)); l[r].push(j); h[r] += d[j]; });
    row(l, cur); let c = top = cost(cur); best.set(cur);
    for (let n = 0; n < tries; n++) {
      for (let on = true; on;) {
        on = false; const look = () => { const v = cost(t); if (v < c - 1e-6) { c = v; next.set(t); on = true; } };
        for (let i = 0; i < L; i++) for (let k = 0; k < L; k++) if (k !== i && (cur[i] >= 0 || cur[k] >= 0)) {
          if (k !== i - 1) { move(i, k); look(); }
          if (k > i + 1) { t.set(cur); t[i] = cur[k]; t[k] = cur[i]; look(); }
        }
        if (on) cur.set(next);
      }
      if (c < top - 1e-6) { top = c; best.set(cur); }
      cur.set(best); for (let q = 0; q < 3; q++) { move(dice(L), dice(L)); cur.set(t); } c = cost(cur);
    }
  }

  /* -------- branch and bound: decide who starts next, in order of time. A room left behind by a later start gets no more surgeries. */
  let nodes = 0; const list = free.map(() => ints(n)), len = ints(R), used = ints(n);
  function branch(left, work, shut, spent) { // left: surgeries still to place; work: their minutes; shut: rooms already closed (bits); spent: cost of the starts
    if (++nodes > CAP) return;
    let c = spent, r, q = -1, g1 = inf, g2 = inf, room = 0, room2 = 0;
    for (r = 0; r < R; r++) { c += late(f[r]) + (prev ? MOVE * changes(list[r], 0, len[r], r) : 0); if (g[r] < g1) { g2 = g1; g1 = g[r]; q = r; } else if (g[r] < g2) g2 = g[r]; if (!(shut >> r & 1)) { room += max(0, CLOSE - f[r]); room2 += max(0, RESERVE - f[r]); } }
    if (!left) { if (c < top - 1e-6) { top = c; row(list.map((l, r) => l.subarray(0, len[r])), best); } return; }
    // the work left does not fit in the free time left: this much overtime cannot be avoided
    if (c + max(0, work - room) + max(0, work - room2) >= top - 1e-6) return;
    const s = [], order = []; for (r = 0; r < R; r++) if (!(shut >> r & 1)) { s[r] = max(f[r], r === q ? g2 : g1); order.push(r); } order.sort((p, k) => s[p] - s[k] || p - k);
    for (const r of order) {
      if (c + EARLY * s[r] * left >= top - 1e-6) return;
      const f0 = f[r], g0 = g[r];
      for (let j = 0; j < n; j++) if (!used[j]) { used[j] = 1; list[r][len[r]++] = j; f[r] = s[r] + d[j]; g[r] = f[r] - gap; branch(left - 1, work - d[j], shut, spent + EARLY * s[r]); f[r] = f0; g[r] = g0; len[r]--; used[j] = 0; }
      shut |= 1 << r;
    }
  }

  search();
  if (n <= EXACT) { reset(); branch(n, d.reduce((p, q) => p + q, 0), 0, 0); }
  cost(best); const rooms = [[]]; for (const j of best) if (j < 0) rooms.push([]); else rooms[rooms.length - 1].push(j);
  return { rooms, start: [...at], cost: top, nodes };
}
