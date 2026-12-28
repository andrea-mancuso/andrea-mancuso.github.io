// Pure algorithms, no drawing: they run in the browser and, for the tests, in Node (scripts/test-city.mjs).
//
// loadGraph()        compact file -> junctions and streets of Naples (from OpenStreetMap)
// locate(), reach()  nearest street to a point; everything within a given walking time of it (Dijkstra)
// solveTsp()         shortest round trip through all stops, exact (Held-Karp dynamic programming)
// solveTruckDrone()  flying sidekick TSP, exact: dynamic programming over the parcels already delivered, as in
//                    Bouman, Agatz & Schmidt (2018). Every extra parcel makes it about four times slower.
// split()            best division between truck and drone for one given visiting order; used by the checks

// Street classes: 0 main, 1 secondary, 2 local, 3 pedestrian, 4 steps, 6 dual carriageway (cars only)
export const WALK = 75; // metres per minute, about 4.5 km/h; slopes are ignored
const WALK_STEPS = 40;
export const walkSpeed = (c) => (c === 6 ? 0 : c === 4 ? WALK_STEPS : WALK);
export const canDrive = (c) => c <= 2 || c === 6;

export function loadGraph(d) {
  const q = d.q, n = d.nodes.length / 2, X = new Float32Array(n), Y = new Float32Array(n);
  for (let i = 0, x = 0, y = 0; i < n; i++) { x += d.nodes[2 * i]; y += d.nodes[2 * i + 1]; X[i] = x * q; Y[i] = y * q; }
  let m = 0, pts = 0;
  for (let i = 0; i < d.edges.length; i += 5 + 2 * d.edges[i + 4]) { m++; pts += d.edges[i + 4] + 2; }
  const U = new Int32Array(m), V = new Int32Array(m), C = new Uint8Array(m), N = new Uint16Array(m), L = new Float32Array(m);
  // The shape of street e is the points PO[e] .. PO[e + 1] - 1 of (PX, PY), from U[e] to V[e].
  const PO = new Int32Array(m + 1), PX = new Float32Array(pts), PY = new Float32Array(pts);
  for (let e = 0, i = 0, u = 0, p = 0; e < m; e++) {
    u += d.edges[i]; const v = u + d.edges[i + 1], k = d.edges[i + 4];
    U[e] = u; V[e] = v; C[e] = d.edges[i + 2]; N[e] = d.edges[i + 3]; PO[e] = p;
    PX[p] = X[u]; PY[p++] = Y[u];
    let x = X[u] / q, y = Y[u] / q;
    for (let j = 0; j < k; j++) { x += d.edges[i + 5 + 2 * j]; y += d.edges[i + 6 + 2 * j]; PX[p] = x * q; PY[p++] = y * q; }
    PX[p] = X[v]; PY[p++] = Y[v];
    for (let j = PO[e] + 1; j < p; j++) L[e] += Math.hypot(PX[j] - PX[j - 1], PY[j] - PY[j - 1]);
    i += 5 + 2 * k;
  }
  PO[m] = pts;
  const off = new Int32Array(n + 1), eid = new Int32Array(2 * m);
  for (let e = 0; e < m; e++) { off[U[e] + 1]++; off[V[e] + 1]++; }
  for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const pos = off.slice();
  for (let e = 0; e < m; e++) { eid[pos[U[e]]++] = e; eid[pos[V[e]]++] = e; }
  const line = (l) => { const o = []; let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o.push([x * q, y * q]); } return o; };
  const g = { n, m, X, Y, U, V, C, N, L, PO, PX, PY, off, eid, names: d.names, coast: d.coast.map(line), motorway: d.motorway.map(line) };
  g.grid = streetGrid(g);
  g.poi = [];
  for (const kind in d.poi) for (const [x, y] of line(d.poi[kind])) {
    const at = locate(g, x, y, 250);
    if (at) g.poi.push({ kind, x, y, at });
  }
  return g;
}

/** Binary heap of (key, value) pairs stored in typed arrays. */
class Heap {
  constructor(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.s = 0; }
  push(k, v) {
    if (this.s === this.k.length) {
      const k2 = new Float64Array(this.s * 2), v2 = new Int32Array(this.s * 2);
      k2.set(this.k); v2.set(this.v); this.k = k2; this.v = v2;
    }
    let i = this.s++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const v = this.v[0], k = this.k[--this.s], w = this.v[this.s];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1; if (c >= this.s) break;
      if (c + 1 < this.s && this.k[c + 1] < this.k[c]) c++;
      if (this.k[c] >= k) break;
      this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
    }
    this.k[i] = k; this.v[i] = w;
    return v;
  }
}

/**
 * Dijkstra from one or more starting junctions [[junction, cost already spent], ...].
 * cost(street) in any unit, Infinity if the street cannot be used; stops beyond `limit`.
 * Returns the cost D of every junction, the street P used to get there, and the junctions in order of arrival.
 */
export function dijkstra(g, sources, cost, limit = Infinity) {
  const D = new Float64Array(g.n).fill(Infinity), P = new Int32Array(g.n).fill(-1), order = [], done = new Uint8Array(g.n), h = new Heap(1024);
  for (const [s, c] of sources) if (c <= limit && c < D[s]) { D[s] = c; h.push(c, s); }
  while (h.s) {
    const u = h.pop();
    if (done[u]) continue;
    done[u] = 1; order.push(u);
    for (let a = g.off[u]; a < g.off[u + 1]; a++) {
      const e = g.eid[a], v = g.U[e] === u ? g.V[e] : g.U[e], nd = D[u] + cost(e);
      if (nd < D[v] && nd <= limit) { D[v] = nd; P[v] = e; h.push(nd, v); }
    }
  }
  return { D, P, order };
}

/** Streets of the shortest path to junction v, in travel order: [street, travelled from U to V?]. */
export function pathTo(g, t, v) {
  const out = [];
  for (let e; (e = t.P[v]) >= 0;) { const fwd = g.V[e] === v; out.push([e, fwd]); v = fwd ? g.U[e] : g.V[e]; }
  return out.reverse();
}

// ---- nearest street -------------------------------------------------------------------------------------

const CELL = 120;
function streetGrid(g) {
  const x0 = g.X.reduce((a, b) => Math.min(a, b), 0) - CELL, y0 = g.Y.reduce((a, b) => Math.min(a, b), 0) - CELL, cells = new Map();
  for (let e = 0; e < g.m; e++) {
    if (g.C[e] === 6) continue;
    for (let p = g.PO[e]; p < g.PO[e + 1] - 1; p++) {
      const cx = (v) => Math.floor((v - x0) / CELL), cy = (v) => Math.floor((v - y0) / CELL);
      const [a, b] = [cx(g.PX[p]), cx(g.PX[p + 1])].sort((i, j) => i - j), [c, f] = [cy(g.PY[p]), cy(g.PY[p + 1])].sort((i, j) => i - j);
      for (let i = a; i <= b; i++) for (let j = c; j <= f; j++) { const k = i * 4096 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e, p); }
    }
  }
  return { x0, y0, cells };
}

/** Nearest walkable street within `max` metres: { e: street, s: metres from U[e] along it, x, y, d: distance }. */
export function locate(g, x, y, max) {
  const { x0, y0, cells } = g.grid, ci = Math.floor((x - x0) / CELL), cj = Math.floor((y - y0) / CELL);
  let best = null, bd = max;
  for (let r = 0; (r - 1) * CELL <= bd; r++) {
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      const l = cells.get(i * 4096 + j);
      if (l) for (let k = 0; k < l.length; k += 2) {
        const p = l[k + 1], ax = g.PX[p], ay = g.PY[p], bx = g.PX[p + 1] - ax, by = g.PY[p + 1] - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1))), px = ax + t * bx, py = ay + t * by;
        const d = Math.hypot(x - px, y - py);
        if (d < bd) { bd = d; best = { e: l[k], p, t, x: px, y: py, d }; }
      }
    }
  }
  if (best) {
    best.s = 0;
    for (let p = g.PO[best.e]; p < best.p; p++) best.s += Math.hypot(g.PX[p + 1] - g.PX[p], g.PY[p + 1] - g.PY[p]);
    best.s += best.t * Math.hypot(g.PX[best.p + 1] - g.PX[best.p], g.PY[best.p + 1] - g.PY[best.p]);
  }
  return best;
}

/** Walking times in minutes from a point on a street (as returned by locate) to every junction within `limit`. */
export function reach(g, at, limit) {
  const v = walkSpeed(g.C[at.e]);
  const t = dijkstra(g, [[g.U[at.e], at.s / v], [g.V[at.e], (g.L[at.e] - at.s) / v]], (e) => { const w = walkSpeed(g.C[e]); return w ? g.L[e] / w : Infinity; }, limit);
  /** Minutes to another point on a street. */
  t.to = (b) => {
    const w = walkSpeed(g.C[b.e]), along = b.e === at.e ? Math.abs(b.s - at.s) / w : Infinity;
    return Math.min(along, t.D[g.U[b.e]] + b.s / w, t.D[g.V[b.e]] + (g.L[b.e] - b.s) / w) + b.d / WALK;
  };
  return t;
}

// ---- tours ----------------------------------------------------------------------------------------------

/** Shortest closed tour through all points, exact (Held-Karp). Point 0 is the depot; d is symmetric. */
export function solveTsp(d) {
  const n = d.length - 1, S = 1 << n;
  if (n < 1) return { len: 0, tour: [0] };
  const best = new Float64Array(S * n).fill(Infinity), prev = new Int8Array(S * n).fill(-1);
  for (let j = 0; j < n; j++) best[(1 << j) * n + j] = d[0][j + 1];
  for (let s = 1; s < S; s++) for (let j = 0; j < n; j++) {
    const b = best[s * n + j]; if (!(s >> j & 1) || b === Infinity) continue;
    for (let k = 0; k < n; k++) {
      if (s >> k & 1) continue;
      const t = (s | 1 << k) * n + k, c = b + d[j + 1][k + 1];
      if (c < best[t]) { best[t] = c; prev[t] = j; }
    }
  }
  let len = Infinity, j = 0;
  for (let k = 0; k < n; k++) { const c = best[(S - 1) * n + k] + d[k + 1][0]; if (c < len) { len = c; j = k; } }
  const tour = [];
  for (let s = S - 1; j >= 0;) { tour.push(j + 1); const p = prev[s * n + j]; s &= ~(1 << j); j = p; }
  return { len, tour: [0, ...tour.reverse()] };
}

export const tourLength = (d, t) => t.reduce((s, v, i) => s + d[v][t[(i + 1) % t.length]], 0);

/**
 * Best split of a fixed visiting order between truck and drone (dynamic programming, exact).
 * seq: [0, c1, ..., cn], closed on 0. d: road distances, f: flight distances, ratio: drone speed / truck speed.
 * A sortie (i, k, j) leaves the truck at seq[i], serves seq[k] and lands on the truck at seq[j], i < k < j.
 * Whoever arrives first waits; the drone waits in the air, so waiting counts towards the endurance, as in
 * Murray & Chu (2015). Times are in "truck metres": divide them by the speed of the truck.
 */
export function split(seq, d, f, ratio, endurance) {
  const s = [...seq, seq[0]], n = s.length - 1, P = [0];
  for (let i = 1; i <= n; i++) P[i] = P[i - 1] + d[s[i - 1]][s[i]];
  const T = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(null);
  T[0] = 0;
  for (let j = 1; j <= n; j++) {
    T[j] = T[j - 1] + d[s[j - 1]][s[j]]; from[j] = { i: j - 1, k: -1 };
    for (let i = 0; i <= j - 2; i++) for (let k = i + 1; k < j; k++) {
      const fly = (f[s[i]][s[k]] + f[s[k]][s[j]]) / ratio;
      const truck = P[j] - P[i] - d[s[k - 1]][s[k]] - d[s[k]][s[k + 1]] + d[s[k - 1]][s[k + 1]];
      const dt = Math.max(truck, fly);
      if (dt <= endurance && T[i] + dt < T[j] - 1e-9) { T[j] = T[i] + dt; from[j] = { i, k }; }
    }
  }
  const ops = [];
  for (let j = n; j > 0; j = from[j].i) ops.push({ i: from[j].i, k: from[j].k, j });
  return { time: T[n], ops: ops.reverse(), stops: s };
}

/**
 * Truck and drone together: the best plan of all, by dynamic programming over the parcels already delivered.
 * d: road distances, f: distances in flight; stop 0 is the depot. A set of parcels is a number, one bit each.
 * Rules as in split(): the drone carries one parcel at a time, leaves the truck at a stop and meets it at a later one.
 * only: decisions already taken, { drone, truck }: two sets of parcels that must go by drone, or by truck. steps: how many moves it has examined.
 */
export function solveTruckDrone(d, f, ratio, endurance, only = {}) {
  const fly = only.drone | 0, drive = only.truck | 0; let steps = 0;
  const n = d.length - 1, V = n + 1, N = 1 << n, bit = (k) => 1 << (k - 1);
  // road[S,i,j]: shortest way for the truck from i to j through all the parcels in S; before: the last of them
  const road = new Float64Array(N * V * V).fill(Infinity), before = new Int8Array(N * V * V), at = (S, i, j) => (S * V + i) * V + j;
  for (let S = 0; S < N; S++) for (let i = 0; i <= n; i++) {
    if (i && S & bit(i)) continue;
    for (let j = 0; j <= n; j++) {
      if (j && S & bit(j)) continue;
      const here = at(S, i, j);
      if (!S) road[here] = d[i][j];
      else for (let k = 1; k <= n; k++) if (S & bit(k)) { const c = road[at(S ^ bit(k), i, k)] + d[k][j]; if (c < road[here]) { road[here] = c; before[here] = k; } }
    }
  }
  // time[S,i]: earliest moment when the parcels in S are delivered and truck and drone are together at i
  const time = new Float64Array(N * V).fill(Infinity), from = new Array(N * V); let best = Infinity, last = null; time[0] = 0;
  for (let S = 0; S < N; S++) for (let i = 0; i <= n; i++) {
    const t = time[S * V + i], left = (N - 1) & ~S; if (t >= best) continue;
    const reach = (S2, j, c, k, A) => { // truck and drone are together at j at time c; j = 0: home, everything delivered
      if (!j) { if (c < best) { best = c; last = { S, i, j, k, A }; } } else if (c < time[S2 * V + j]) { time[S2 * V + j] = c; from[S2 * V + j] = { S, i, j, k, A }; }
    };
    if (!left) reach(S, 0, t + d[i][0], 0, 0);
    for (let k = 1; k <= n; k++) if (left & bit(k)) {
      if (!(fly & bit(k))) { reach(S | bit(k), k, t + d[i][k], 0, 0); steps++; } // together to k
      if (drive & bit(k)) continue;
      for (let R = left & ~bit(k), A = R; ; A = (A - 1) & R) { // or the drone serves k, while the truck serves the parcels in A
        if (!(A & fly)) for (let j = 0; j <= n; j++) if (j ? R & ~A & ~fly & bit(j) : A === R) {
          steps++;
          const c = Math.max(road[at(A, i, j)], (f[i][k] + f[k][j]) / ratio);
          if (c <= endurance) reach(S | bit(k) | A | (j && bit(j)), j, t + c, k, A);
        }
        if (!A) break;
      }
    }
  }
  // Read the plan backwards. In stops, the parcel of the drone comes right after the place where it takes off.
  const legs = []; for (let l = last; l; l = from[l.S * V + l.i]) legs.unshift(l);
  const stops = [0], ops = legs.map(({ i, j, k, A }) => {
    const a = stops.length - 1, way = []; for (let S = A, q = j; S; S ^= bit(q)) { q = before[at(S, i, q)]; way.unshift(q); }
    if (k) stops.push(k); stops.push(...way, j);
    return { i: a, k: k ? a + 1 : -1, j: stops.length - 1 };
  });
  return { time: best, ops, stops, steps };
}
