// The shortest closed tour through a few dozen places, with a proof that no other tour is shorter.
//
// Held and Karp's bound: a tree that touches every place but the first, plus the two shortest roads from the first one, is never
// longer than the best tour. Prices on the places push it towards a tour (two roads for every place). Where it is not a tour
// yet, branch and bound forces one road in or out and tries again; a branch whose bound is not below the best tour known is closed.
export interface Solution { len: number; tour: number[]; proven: boolean; steps: number }

const FREE = 0, IN = 1, OUT = 2;

/** d: symmetric distances. start: any good tour, the better the faster. */
export function shortestTour(d: number[][], start: number[], cap = 200000): Solution {
  const n = d.length, length = (t: number[]) => t.reduce((s, v, i) => s + d[v][t[(i + 1) % n]], 0);
  let best = { len: length(start), tour: [...start] }, steps = 0;
  if (n < 4) return { ...best, proven: true, steps };

  /** The cheapest 1-tree under the prices p; the roads IN are always in it, those OUT never. null: impossible. */
  function tree(state: Uint8Array, p: Float64Array) {
    const cost = (a: number, b: number) => { const s = state[a * n + b]; return s === OUT ? Infinity : d[a][b] + p[a] + p[b] - (s === IN ? 1e6 : 0); };
    const edges: [number, number][] = [], degree = new Int8Array(n), near = new Float64Array(n).fill(Infinity), from = new Int16Array(n).fill(-1), done = new Uint8Array(n);
    let total = 0; done[1] = 1; for (let v = 2; v < n; v++) { near[v] = cost(1, v); from[v] = 1; }
    const add = (a: number, b: number) => { edges.push([a, b]); degree[a]++; degree[b]++; total += d[a][b] + p[a] + p[b]; };
    for (let k = 2; k < n; k++) {
      let v = -1; for (let u = 2; u < n; u++) if (!done[u] && (v < 0 || near[u] < near[v])) v = u;
      if (near[v] === Infinity) return null; done[v] = 1; add(from[v], v);
      for (let u = 2; u < n; u++) if (!done[u]) { const c = cost(v, u); if (c < near[u]) { near[u] = c; from[u] = v; } }
    }
    let a = -1, b = -1; for (let v = 1; v < n; v++) { const c = cost(0, v); if (a < 0 || c < cost(0, a)) { b = a; a = v; } else if (b < 0 || c < cost(0, b)) b = v; }
    if (cost(0, b) === Infinity) return null; add(0, a); add(0, b);
    return { bound: total - 2 * p.reduce((s, x) => s + x, 0), edges, degree };
  }

  /** What follows from the choices made: a place with two roads IN closes the others, one with only two left needs both, and no short circuit. false: impossible. */
  function follow(state: Uint8Array): boolean {
    const set = (a: number, b: number, v: number) => { state[a * n + b] = state[b * n + a] = v; };
    for (let go = true; go;) {
      go = false;
      for (let a = 0; a < n; a++) {
        let yes = 0, free = 0; for (let b = 0; b < n; b++) if (b !== a) { const s = state[a * n + b]; if (s === IN) yes++; else if (s === FREE) free++; }
        if (yes > 2 || yes + free < 2) return false;
        if (free && (yes === 2 || yes + free === 2)) { for (let b = 0; b < n; b++) if (b !== a && state[a * n + b] === FREE) set(a, b, yes === 2 ? OUT : IN); go = true; }
      }
      // the chains of roads IN: the road that would close one too early is OUT
      const seen = new Uint8Array(n);
      for (let s = 0; s < n; s++) {
        const next = (v: number, w: number) => { for (let b = 0; b < n; b++) if (b !== v && b !== w && state[v * n + b] === IN) return b; return -1; };
        let deg = 0; for (let b = 0; b < n; b++) if (b !== s && state[s * n + b] === IN) deg++; if (deg !== 1 || seen[s]) continue;
        let w = -1, v = s, size = 1; for (let b = next(v, w); b >= 0; b = next(v, w)) { w = v; v = b; size++; } seen[s] = seen[v] = 1;
        if (size > 2 && size < n && state[s * n + v] === FREE) { set(s, v, OUT); go = true; }
      }
    }
    return true;
  }

  function branch(state: Uint8Array, prices: Float64Array): boolean {
    if (++steps > cap) return false; if (!follow(state)) return true;
    const p = prices.slice(); let keep = p.slice(), top: ReturnType<typeof tree> = null, stale = 0, pace = 1;
    for (let i = 0; i < 400; i++) { // climb to the best prices
      const t = tree(state, p); if (!t) return true;
      if (t.degree.every((x) => x === 2)) { // a tour
        const order = [0]; let w = -1, v = 0; do { const e = t.edges.find(([a, b]) => (a === v && b !== w && b !== order[order.length - 2]) || (b === v && a !== w && a !== order[order.length - 2]))!; w = v; v = e[0] === v ? e[1] : e[0]; order.push(v); } while (v !== 0); order.pop();
        if (order.length === n) { const len = length(order); if (len < best.len - 1e-9) best = { len, tour: order }; if (t.bound >= best.len - 1e-6) return true; }
      }
      if (!top || t.bound > top.bound + 1e-7) { top = t; keep = p.slice(); stale = 0; } else if (++stale > 12) { pace *= 0.6; stale = 0; if (pace < 0.003) break; }
      if (top.bound >= best.len - 1e-6) return true;
      const s = t.degree.reduce((q, x) => q + (x - 2) ** 2, 0) || 1, step = (pace * (1.02 * best.len - t.bound)) / s; for (let v = 0; v < n; v++) p[v] += step * (t.degree[v] - 2);
    }
    // branch on a road of the tree, at a place that has too many: first without it, then with it
    let pick: [number, number] | null = null, worst = -Infinity;
    for (const [a, b] of top!.edges) if (state[a * n + b] === FREE && (top!.degree[a] > 2 || top!.degree[b] > 2) && d[a][b] + keep[a] + keep[b] > worst) { worst = d[a][b] + keep[a] + keep[b]; pick = [a, b]; }
    pick ??= top!.edges.find(([a, b]) => state[a * n + b] === FREE) ?? null; if (!pick) return true;
    for (const v of [OUT, IN]) { const s = state.slice(); s[pick[0] * n + pick[1]] = s[pick[1] * n + pick[0]] = v; if (!branch(s, keep)) return false; }
    return true;
  }
  const proven = branch(new Uint8Array(n * n), new Float64Array(n));
  const h = best.tour.indexOf(0); return { len: best.len, tour: [...best.tour.slice(h), ...best.tour.slice(0, h)], proven, steps };
}
